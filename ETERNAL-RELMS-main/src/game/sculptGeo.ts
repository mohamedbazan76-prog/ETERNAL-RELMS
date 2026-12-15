import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export interface LoftRing {
  pos: [number, number, number];
  rx: number;
  rz: number;
  /** Optional vertical tilt in radians around X axis (tilts the ring plane). */
  tiltX?: number;
  /** Optional lateral tilt in radians around Z axis. */
  tiltZ?: number;
  /** Extra outward bulge on the +Z (front) side. */
  frontBulge?: number;
  /** Extra outward bulge on the -Z (back) side. */
  backBulge?: number;
  /** Extra vertical ridge on +Y (for animal spines/crests when lofting along Z). */
  topRidge?: number;
  /** Flattens the bottom of the ring (0..0.6). */
  flatBottom?: number;
}

function hash3(x: number, y: number, z: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 19.19) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Smooth 3D pseudo-FBM displacement for organic rock, bark, and foliage sculpting.
 */
function fbm3(x: number, y: number, z: number, seed: number): number {
  let sum = 0;
  let amp = 0.55;
  let freq = 1.0;
  for (let o = 0; o < 3; o++) {
    const s =
      Math.sin(x * freq * 2.1 + seed * 1.7 + Math.cos(z * freq * 1.9)) *
      Math.cos(y * freq * 2.3 - seed * 0.9 + Math.sin(x * freq * 1.6)) *
      Math.sin(z * freq * 2.0 + y * freq * 1.5 + seed * 2.3);
    sum += s * amp;
    freq *= 2.07;
    amp *= 0.48;
  }
  return sum;
}

/**
 * Builds a smooth, anatomical/organic closed BufferGeometry by lofting elliptical
 * cross-section rings along an arbitrary 3D vertical or horizontal spine.
 * Rings are parameterized by (rx, rz) in the local XZ plane (or XY when axis === 'z').
 */
export function createOrganicLoftGeo(
  rings: LoftRing[],
  radialSegs = 12,
  axis: 'y' | 'z' = 'y',
  closeEnds = true
): THREE.BufferGeometry {
  // Always normalize ring order along +Y or +Z so normals & front-faces ALWAYS point outward!
  const ordered =
    rings.length >= 2 &&
    ((axis === 'y' && rings[rings.length - 1].pos[1] < rings[0].pos[1]) ||
      (axis === 'z' && rings[rings.length - 1].pos[2] < rings[0].pos[2]))
      ? [...rings].reverse()
      : rings;

  const ringCount = ordered.length;
  const cols = radialSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < ringCount; r++) {
    const ring = ordered[r];
    const v = ringCount > 1 ? r / (ringCount - 1) : 0;
    const [cx, cy, cz] = ring.pos;
    const tiltX = ring.tiltX ?? 0;
    const tiltZ = ring.tiltZ ?? 0;
    const cosTX = Math.cos(tiltX);
    const sinTX = Math.sin(tiltX);
    const cosTZ = Math.cos(tiltZ);
    const sinTZ = Math.sin(tiltZ);

    for (let s = 0; s <= radialSegs; s++) {
      const u = s / radialSegs;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      let lx = cosT * ring.rx;
      let ly = 0;
      let lz = sinT * ring.rz;

      if (axis === 'y') {
        if (ring.frontBulge && sinT > 0) lz += ring.frontBulge * sinT * sinT;
        if (ring.backBulge && sinT < 0) lz -= ring.backBulge * sinT * sinT;
        if (ring.flatBottom && sinT < -0.25) {
          lz *= 1 - ring.flatBottom * (-sinT - 0.25);
        }
      } else {
        // Horizontal spine (quadruped body / snout): rx = width (X), rz = height (Y)
        ly = sinT * ring.rz;
        lz = 0;
        if (ring.topRidge && sinT > 0.35) {
          ly += ring.topRidge * Math.pow((sinT - 0.35) / 0.65, 2);
        }
        if (ring.flatBottom && sinT < 0) {
          ly *= 1 - ring.flatBottom * (-sinT);
        }
      }

      if (tiltX !== 0) {
        const ny = ly * cosTX - lz * sinTX;
        const nz = ly * sinTX + lz * cosTX;
        ly = ny;
        lz = nz;
      }
      if (tiltZ !== 0) {
        const nx = lx * cosTZ - ly * sinTZ;
        const ny = lx * sinTZ + ly * cosTZ;
        lx = nx;
        ly = ny;
      }

      positions.push(cx + lx, cy + ly, cz + lz);
      uvs.push(u, v);
    }
  }

  for (let r = 0; r < ringCount - 1; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * cols + s;
      const b = (r + 1) * cols + s;
      const c = (r + 1) * cols + (s + 1);
      const d = r * cols + (s + 1);
      if (axis === 'y') {
        // Outward normal for +Y loft: (b - a) x (d - a) = (+Y) x (-X) = +Z
        indices.push(a, b, d);
        indices.push(b, c, d);
      } else {
        // Outward normal for +Z loft: (d - a) x (b - a) = (-X) x (+Z) = +Y
        indices.push(a, d, b);
        indices.push(b, d, c);
      }
    }
  }

  if (closeEnds && ringCount >= 2) {
    const first = ordered[0];
    const startCenterIdx = positions.length / 3;
    positions.push(first.pos[0], first.pos[1], first.pos[2]);
    uvs.push(0.5, 0);
    for (let s = 0; s < radialSegs; s++) {
      if (axis === 'y') {
        indices.push(startCenterIdx, s, s + 1);
      } else {
        indices.push(startCenterIdx, s + 1, s);
      }
    }

    const last = ordered[ringCount - 1];
    const endCenterIdx = positions.length / 3;
    const base = (ringCount - 1) * cols;
    positions.push(last.pos[0], last.pos[1], last.pos[2]);
    uvs.push(0.5, 1);
    for (let s = 0; s < radialSegs; s++) {
      if (axis === 'y') {
        indices.push(endCenterIdx, base + s + 1, base + s);
      } else {
        indices.push(endCenterIdx, base + s, base + s + 1);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Reusable chamfered-block geometry for war hammers and crossbow stocks. */
export function createChamferedWeaponBlockGeo(
  width: number,
  height: number,
  depth: number,
  bevel = 0.018
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-width * 0.5 + bevel, -height * 0.5);
  shape.lineTo(width * 0.5 - bevel, -height * 0.5);
  shape.lineTo(width * 0.5, -height * 0.5 + bevel);
  shape.lineTo(width * 0.5, height * 0.5 - bevel);
  shape.lineTo(width * 0.5 - bevel, height * 0.5);
  shape.lineTo(-width * 0.5 + bevel, height * 0.5);
  shape.lineTo(-width * 0.5, height * 0.5 - bevel);
  shape.lineTo(-width * 0.5, -height * 0.5 + bevel);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 4,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/** Reusable leaf-shaped spear head with a fuller ridge and compact socket. */
export function createSpearHeadGeo(length: number, width: number, socketLength = 0.14): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-width * 0.16, -length * 0.5);
  shape.quadraticCurveTo(-width * 0.58, -length * 0.08, -width * 0.5, length * 0.32);
  shape.quadraticCurveTo(-width * 0.18, length * 0.58, 0, length * 0.5);
  shape.quadraticCurveTo(width * 0.18, length * 0.58, width * 0.5, length * 0.32);
  shape.quadraticCurveTo(width * 0.58, -length * 0.08, width * 0.16, -length * 0.5);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width * 0.34,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.translate(0, 0, -width * 0.17);
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0, socketLength);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Open-front sculpted medieval cowl / ranger hood wrapping back, crown, and cheeks
 * while leaving the face (+Z) completely open and clearly visible.
 */
export function createOpenHoodGeo(
  radius = 0.24,
  height = 0.4,
  backTail = 0.22
): THREE.BufferGeometry {
  const rows = 9;
  const cols = 14;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= rows; iy++) {
    const ty = iy / rows; // 0 = neck base, 1 = top peak
    const y = 0.08 + ty * height;
    // Slight cowl peak overhang over forehead at top, tapering to a point in back
    const rScale = Math.sin(ty * Math.PI * 0.82 + 0.25);
    const rx = radius * (0.72 + 0.34 * rScale);
    const rz = radius * (0.78 + 0.36 * rScale);
    // Face opening angle: wide open in front (+Z = PI/2), closes gently over the crown
    const halfOpen = Math.max(0.08, (1 - Math.pow(ty, 1.9)) * 1.05);
    const thetaStart = Math.PI * 0.5 + halfOpen;
    const thetaEnd = Math.PI * 2.5 - halfOpen;
    const zBackPull = -Math.pow(ty, 1.6) * backTail;

    for (let ix = 0; ix <= cols; ix++) {
      const tx = ix / cols;
      const theta = thetaStart + tx * (thetaEnd - thetaStart);
      const x = Math.cos(theta) * rx;
      let z = Math.sin(theta) * rz;
      // Pull rear of hood smoothly into a medieval pointed cowl tail
      if (Math.sin(theta) < 0) {
        z += zBackPull * (-Math.sin(theta));
      } else if (ty > 0.65) {
        // Subtle brow peak overhanging forehead
        z += (ty - 0.65) * 0.16;
      }
      positions.push(x, y, z);
      uvs.push(tx, ty);
    }
  }

  const stride = cols + 1;
  for (let iy = 0; iy < rows; iy++) {
    for (let ix = 0; ix < cols; ix++) {
      const a = iy * stride + ix;
      const b = (iy + 1) * stride + ix;
      const c = (iy + 1) * stride + (ix + 1);
      const d = iy * stride + (ix + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a smooth tapered curved tube along 3D CatmullRom spline points.
 * Ideal for sinuous rat tails, curved orc tusks, antlers, recurve bows, gnarled staves,
 * horsehair helmet plumes, tree branches, and wrought-iron brackets.
 */
export function createTaperedTubeGeo(
  points: [number, number, number][],
  rStart: number,
  rEnd: number,
  tubularSegs = 16,
  radialSegs = 8,
  taperCurve: (t: number) => number = (t) => 1 - t
): THREE.BufferGeometry {
  const vecs = points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  const curve = new THREE.CatmullRomCurve3(vecs);
  const frames = curve.computeFrenetFrames(tubularSegs, false);

  const cols = radialSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, p);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const k = Math.max(0, Math.min(1, taperCurve(t)));
    const radius = Math.max(0.002, rEnd + (rStart - rEnd) * k);

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = -Math.cos(theta);
      n.x = cosT * N.x + sinT * B.x;
      n.y = cosT * N.y + sinT * B.y;
      n.z = cosT * N.z + sinT * B.z;
      positions.push(p.x + radius * n.x, p.y + radius * n.y, p.z + radius * n.z);
      uvs.push(u, t);
    }
  }

  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  // Cap both ends cleanly
  const startCenter = positions.length / 3;
  const p0 = curve.getPointAt(0);
  positions.push(p0.x, p0.y, p0.z);
  uvs.push(0.5, 0);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(startCenter, j + 1, j);
  }

  const endCenter = positions.length / 3;
  const p1 = curve.getPointAt(1);
  const lastBase = tubularSegs * cols;
  positions.push(p1.x, p1.y, p1.z);
  uvs.push(0.5, 1);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(endCenter, lastBase + j, lastBase + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Draped 3D cloth cape or heraldic swallowtail banner with realistic vertical folds,
 * shoulder flare, and natural gravity sweep. Origin is at the top center shoulder line.
 */
export function createCurvedCapeGeo(
  widthTop: number,
  widthBottom: number,
  length: number,
  foldDepth = 0.055,
  segsX = 12,
  segsY = 10,
  swallowtail = false
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const cols = segsX + 1;

  for (let iy = 0; iy <= segsY; iy++) {
    const ty = iy / segsY;
    const w = widthTop + (widthBottom - widthTop) * Math.pow(ty, 0.85);
    const sweepBack = -0.04 - ty * 0.16 - ty * ty * 0.11;

    for (let ix = 0; ix <= segsX; ix++) {
      const tx = ix / segsX;
      const sx = (tx - 0.5) * 2; // -1..1
      let y = -ty * length;
      if (swallowtail && ty > 0.72) {
        const notch = (1 - Math.abs(sx)) * ((ty - 0.72) / 0.28) * (length * 0.22);
        y += notch;
      }

      const x = sx * w * 0.5;
      // Shoulder wrap curvature at top, transitioning into billowing vertical cloth pleats at hem
      const shoulderWrap = (1 - ty) * (sx * sx) * 0.11;
      const pleat = Math.cos(sx * Math.PI * 2.5) * foldDepth * Math.pow(ty, 0.8);
      const z = sweepBack + shoulderWrap + pleat;

      positions.push(x, y, z);
      uvs.push(tx, 1 - ty);
    }
  }

  for (let iy = 0; iy < segsY; iy++) {
    for (let ix = 0; ix < segsX; ix++) {
      const a = iy * cols + ix;
      const b = (iy + 1) * cols + ix;
      const c = (iy + 1) * cols + (ix + 1);
      const d = iy * cols + (ix + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Beveled medieval sword blade aligned along +Z (origin at crossguard root).
 */
export function createBeveledSwordBladeGeo(
  length: number,
  baseWidth: number,
  tipLength: number,
  thickness = 0.022
): THREE.BufferGeometry {
  const hw = baseWidth * 0.5;
  const tw = hw * 0.74;
  const bodyLen = Math.max(0.1, length - tipLength);

  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(-tw, bodyLen);
  shape.lineTo(0, length);
  shape.lineTo(tw, bodyLen);
  shape.lineTo(hw, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.65,
    bevelSize: Math.min(0.018, baseWidth * 0.14),
    bevelSegments: 2,
    curveSegments: 4,
  });
  // Center extrusion thickness and orient blade along +Z with flat edge along X
  geo.translate(0, 0, -thickness * 0.5);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Beveled curved fantasy battleaxe / serrated orc cleaver blade aligned along +Z (haft along Z).
 */
export function createBeveledAxeBladeGeo(
  height: number,
  reach: number,
  thickness = 0.024,
  doubleBit = false,
  serrated = false
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const hh = height * 0.5;
  if (doubleBit) {
    shape.moveTo(-0.04, -hh * 0.35);
    shape.quadraticCurveTo(-reach * 0.72, -hh * 0.72, -reach, -hh);
    shape.quadraticCurveTo(-reach * 1.15, 0, -reach, hh);
    shape.quadraticCurveTo(-reach * 0.72, hh * 0.72, -0.04, hh * 0.35);
    shape.lineTo(0.04, hh * 0.35);
    shape.quadraticCurveTo(reach * 0.72, hh * 0.72, reach, hh);
    shape.quadraticCurveTo(reach * 1.15, 0, reach, -hh);
    shape.quadraticCurveTo(reach * 0.72, -hh * 0.72, 0.04, -hh * 0.35);
    shape.closePath();
  } else {
    shape.moveTo(-0.04, -hh * 0.36);
    shape.lineTo(-0.04, hh * 0.38);
    shape.quadraticCurveTo(reach * 0.55, hh * 0.58, reach * 0.92, hh);
    if (serrated) {
      shape.lineTo(reach * 1.05, hh * 0.45);
      shape.lineTo(reach * 0.86, hh * 0.2);
      shape.lineTo(reach * 1.08, -hh * 0.1);
      shape.lineTo(reach * 0.84, -hh * 0.36);
      shape.lineTo(reach * 0.96, -hh * 0.88);
    } else {
      shape.quadraticCurveTo(reach * 1.14, 0, reach * 0.88, -hh);
    }
    shape.quadraticCurveTo(reach * 0.46, -hh * 0.62, -0.04, -hh * 0.36);
    shape.closePath();
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.55,
    bevelSize: 0.016,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.translate(0, 0, -thickness * 0.5);
  // Rotate so blade extends vertically in Y/Z plane when held forward
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Beveled heraldic shield (heater, kite, or tower silhouette) facing -X (outward from left arm).
 */
export function createHeraldicShieldGeo(
  width: number,
  height: number,
  depth = 0.055,
  style: 'heater' | 'kite' | 'tower' = 'heater'
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const shape = new THREE.Shape();

  if (style === 'tower') {
    shape.moveTo(-hw * 0.92, hh);
    shape.quadraticCurveTo(0, hh * 1.09, hw * 0.92, hh);
    shape.lineTo(hw, hh * 0.72);
    shape.lineTo(hw * 0.9, -hh * 0.58);
    shape.quadraticCurveTo(hw * 0.45, -hh * 0.92, 0, -hh);
    shape.quadraticCurveTo(-hw * 0.45, -hh * 0.92, -hw * 0.9, -hh * 0.58);
    shape.lineTo(-hw, hh * 0.72);
    shape.closePath();
  } else if (style === 'kite') {
    shape.moveTo(-hw * 0.88, hh * 0.82);
    shape.quadraticCurveTo(0, hh * 1.06, hw * 0.88, hh * 0.82);
    shape.quadraticCurveTo(hw * 1.04, hh * 0.25, hw * 0.72, -hh * 0.25);
    shape.quadraticCurveTo(hw * 0.34, -hh * 0.76, 0, -hh);
    shape.quadraticCurveTo(-hw * 0.34, -hh * 0.76, -hw * 0.72, -hh * 0.25);
    shape.quadraticCurveTo(-hw * 1.04, hh * 0.25, -hw * 0.88, hh * 0.82);
    shape.closePath();
  } else {
    shape.moveTo(-hw, hh * 0.92);
    shape.quadraticCurveTo(0, hh * 1.02, hw, hh * 0.92);
    shape.lineTo(hw * 0.96, hh * 0.14);
    shape.quadraticCurveTo(hw * 0.82, -hh * 0.58, 0, -hh);
    shape.quadraticCurveTo(-hw * 0.82, -hh * 0.58, -hw * 0.96, hh * 0.14);
    shape.closePath();
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.024,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.translate(0, 0, -depth * 0.5);
  // Subtle outward horizontal curve so the shield wraps naturally around the forearm
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const bend = -(x * x) * 0.36;
    pos.setZ(i, z + bend);
  }
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted dragon / demon webbed bat-wing membrane using ExtrudeGeometry with scalloped trailing edge.
 */
export function createBatWingMembraneGeo(span: number, chord: number, side: number): THREE.BufferGeometry {
  const s = side >= 0 ? 1 : -1;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(s * span * 0.48, chord * 0.36);
  shape.lineTo(s * span, chord * 0.16);
  // 3 scalloped bat-wing membrane arches along the trailing edge
  shape.quadraticCurveTo(s * span * 0.78, -chord * 0.25, s * span * 0.68, -chord * 0.62);
  shape.quadraticCurveTo(s * span * 0.5, -chord * 0.32, s * span * 0.36, -chord * 0.72);
  shape.quadraticCurveTo(s * span * 0.18, -chord * 0.38, 0, -chord * 0.55);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1,
    curveSegments: 8,
  });
  geo.translate(0, 0, -0.012);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Deterministic faceted craggy boulder or cave formation geometry with stratified shelves.
 */
export function createSculptedRockGeo(
  radius: number,
  detail = 1,
  noiseAmp = 0.28,
  seed = 11,
  scaleVec: [number, number, number] = [1.15, 0.76, 0.96]
): THREE.BufferGeometry {
  const safeDetail = Math.min(2, Math.max(0, Math.floor(detail)));
  const base = new THREE.IcosahedronGeometry(radius, safeDetail);
  const nonIndexed = base.index ? base.toNonIndexed() : base;
  if (nonIndexed !== base) base.dispose();

  const pos = nonIndexed.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = fbm3(v.x * 1.45, v.y * 1.45, v.z * 1.45, seed);
    const strata = Math.sin(v.y * 5.2 + seed) * 0.06;
    const factor = 1 + n * noiseAmp + strata;
    v.multiplyScalar(factor);
    // Flatten underside slightly so boulders seat firmly into the ground
    if (v.y < -radius * 0.32) {
      v.y = -radius * 0.32 + (v.y + radius * 0.32) * 0.25;
    }
    v.set(v.x * scaleVec[0], v.y * scaleVec[1], v.z * scaleVec[2]);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

/**
 * Sculpted stalagmite / jagged rocky spire formation for caves and cliffs.
 */
export function createCaveSpireGeo(baseRadius: number, height: number, seed = 7): THREE.BufferGeometry {
  const rings: LoftRing[] = [];
  const steps = 5;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const taper = Math.pow(1 - t, 1.25);
    const r = Math.max(0.05, baseRadius * (0.14 + 0.86 * taper));
    const jitterX = (hash3(i, 1, 2, seed) - 0.5) * baseRadius * 0.22 * (1 - t);
    const jitterZ = (hash3(i, 3, 4, seed) - 0.5) * baseRadius * 0.22 * (1 - t);
    rings.push({
      pos: [jitterX, t * height, jitterZ],
      rx: r * (0.88 + hash3(i, 5, 6, seed) * 0.28),
      rz: r * (0.88 + hash3(i, 7, 8, seed) * 0.28),
    });
  }
  const loft = createOrganicLoftGeo(rings, 6, 'y', true);
  const faceted = loft.index ? loft.toNonIndexed() : loft;
  if (faceted !== loft) loft.dispose();

  const pos = faceted.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = fbm3(x * 1.7, y * 1.1, z * 1.7, seed + 3);
    pos.setXYZ(i, x * (1 + n * 0.16), y, z * (1 + n * 0.16));
  }
  faceted.computeVertexNormals();
  return faceted;
}

/**
 * Sculpted gnarled tree trunk with flared roots and 3 angled primary branches merged into 1 BufferGeometry.
 */
export function createSculptedTreeTrunkGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Main gnarled trunk with flared root buttress
  const mainTrunk = createOrganicLoftGeo(
    [
      { pos: [0, -0.15, 0], rx: 0.56, rz: 0.54 },
      { pos: [0.02, 0.32, -0.02], rx: 0.36, rz: 0.35 },
      { pos: [0.06, 1.15, 0.03], rx: 0.27, rz: 0.26 },
      { pos: [0.02, 2.05, 0.05], rx: 0.22, rz: 0.21 },
      { pos: [-0.04, 2.85, 0.0], rx: 0.14, rz: 0.14 },
    ],
    7,
    'y',
    true
  );
  parts.push(mainTrunk);

  // 4 organic root buttresses gripping the earth
  const rootAngles = [0.2, 1.75, 3.3, 4.85];
  for (const ang of rootAngles) {
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const root = createTaperedTubeGeo(
      [
        [ca * 0.16, 0.52, sa * 0.16],
        [ca * 0.44, 0.16, sa * 0.44],
        [ca * 0.72, -0.06, sa * 0.72],
      ],
      0.16,
      0.045,
      4,
      5
    );
    parts.push(root);
  }

  // 3 thick angled boughs reaching into the canopy
  const branches: [number, number, number][][] = [
    [
      [0.02, 1.95, 0.02],
      [0.48, 2.45, 0.32],
      [0.95, 2.95, 0.52],
    ],
    [
      [0.0, 2.15, 0.0],
      [-0.52, 2.68, 0.24],
      [-0.92, 3.22, 0.38],
    ],
    [
      [-0.02, 2.25, -0.02],
      [0.14, 2.78, -0.52],
      [0.24, 3.38, -0.92],
    ],
  ];
  for (const pts of branches) {
    parts.push(createTaperedTubeGeo(pts, 0.14, 0.055, 4, 5));
  }

  const normalized = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(normalized, false);
  parts.forEach((g) => g.dispose());
  normalized.forEach((g) => {
    if (!parts.includes(g)) g.dispose();
  });
  if (!merged) throw new Error('Failed to merge sculpted tree trunk');
  merged.computeVertexNormals();
  return merged;
}

/**
 * Multi-lobed sculpted leafy canopy cluster (replaces raw spheres/dodecahedrons).
 * Uses detail=1 (80 tris/lobe) by default for crisp painterly stylized foliage at 4x lower triangle cost.
 */
export function createSculptedFoliageClusterGeo(
  lobes: { pos: [number, number, number]; rx: number; ry: number; rz: number; seed: number }[],
  detail = 1
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const lobe of lobes) {
    const g = new THREE.IcosahedronGeometry(1, detail);
    const nonIdx = g.index ? g.toNonIndexed() : g;
    if (nonIdx !== g) g.dispose();
    const pos = nonIdx.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const n = fbm3(vx * 1.9, vy * 1.9, vz * 1.9, lobe.seed);
      const rMod = 1 + n * 0.22;
      // Flatten canopy underside gently like wind-sculpted oak foliage
      const ySoft = vy < 0 ? vy * 0.72 : vy;
      pos.setXYZ(
        i,
        vx * lobe.rx * rMod + lobe.pos[0],
        ySoft * lobe.ry * rMod + lobe.pos[1],
        vz * lobe.rz * rMod + lobe.pos[2]
      );
    }
    nonIdx.computeVertexNormals();
    parts.push(nonIdx);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  if (!merged) throw new Error('Failed to merge foliage cluster');
  return merged;
}

/**
 * Multi-blade arched grass clump (5 curved tapered blades merged into 1 draw-call geometry).
 */
export function createMultiBladeGrassGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const blades = 5;
  for (let i = 0; i < blades; i++) {
    const ang = (i / blades) * Math.PI * 2 + (i % 2) * 0.34;
    const h = 0.44 + (i % 3) * 0.16;
    const lean = 0.22 + (i % 3) * 0.09;
    const w = 0.062;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const px = -sa * w;
    const pz = ca * w;
    const bx = ca * (0.04 + (i % 2) * 0.05);
    const bz = sa * (0.04 + (i % 2) * 0.05);

    const positions = new Float32Array([
      bx - px, 0, bz - pz,
      bx + px, 0, bz + pz,
      bx + ca * lean * 0.45 - px * 0.65, h * 0.56, bz + sa * lean * 0.45 - pz * 0.65,
      bx + ca * lean * 0.45 + px * 0.65, h * 0.56, bz + sa * lean * 0.45 + pz * 0.65,
      bx + ca * lean, h, bz + sa * lean,
    ]);
    const indices = [0, 1, 2, 1, 3, 2, 2, 3, 4];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setIndex(indices);
    const ni = g.toNonIndexed();
    g.dispose();
    ni.computeVertexNormals();
    parts.push(ni);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  if (!merged) throw new Error('Failed to merge grass tuft');
  return merged;
}

/**
 * Lathed curved oak barrel cask with recessed top/bottom heads.
 */
export function createLathedBarrelGeo(radius = 0.34, height = 0.84): THREE.BufferGeometry {
  const hh = height * 0.5;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, -hh + 0.04),
    new THREE.Vector2(radius * 0.78, -hh + 0.04),
    new THREE.Vector2(radius * 0.84, -hh),
    new THREE.Vector2(radius * 0.96, -hh * 0.55),
    new THREE.Vector2(radius * 1.05, 0),
    new THREE.Vector2(radius * 0.96, hh * 0.55),
    new THREE.Vector2(radius * 0.84, hh),
    new THREE.Vector2(radius * 0.78, hh - 0.04),
    new THREE.Vector2(0.001, hh - 0.04),
  ];
  const geo = new THREE.LatheGeometry(pts, 12);
  geo.translate(0, hh, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Lathed organic body/abdomen/tail-root profile with more segments than a sphere.
 * Use for bulbous rat haunches, spider abdomens, troll bellies, and dragon torsos.
 */
export function createOrganicLatheGeo(
  radiusA: number,
  radiusB: number,
  height: number,
  asymmetry = 0,
  segments = 18
): THREE.BufferGeometry {
  const hh = height * 0.5;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, -hh),
    new THREE.Vector2(radiusA * 0.72, -hh + height * 0.08),
    new THREE.Vector2(radiusA * 0.96, -hh + height * 0.24),
    new THREE.Vector2(radiusB * 1.08, -height * 0.12),
    new THREE.Vector2(radiusB * 1.16 + asymmetry, 0),
    new THREE.Vector2(radiusB * 1.02, height * 0.28),
    new THREE.Vector2(radiusA * 0.82, hh - height * 0.12),
    new THREE.Vector2(radiusA * 0.48, hh),
    new THREE.Vector2(0.001, hh),
  ];
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}

/** TubeGeometry wrapper for continuous sinuous tails, long spider legs, and segmented appendages. */
export function createOrganicTubeGeo(
  points: [number, number, number][],
  radius: number,
  radialSegments = 7
): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    false,
    'centripetal',
    0.5
  );
  const geo = new THREE.TubeGeometry(curve, Math.max(12, points.length * 5), radius, radialSegments, false);
  geo.computeVertexNormals();
  return geo;
}

/** Sharp extruded claw/fang blade with a beveled cutting edge. */
export function createExtrudedClawGeo(
  length: number,
  width: number,
  depth = 0.018,
  curve = 0.12
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-width * 0.5, -length * 0.5);
  shape.quadraticCurveTo(-width * 0.62, 0, -width * 0.24, length * 0.5);
  shape.quadraticCurveTo(0, length * 0.62, width * 0.24, length * 0.5);
  shape.quadraticCurveTo(width * 0.62, 0, width * 0.5, -length * 0.5);
  shape.quadraticCurveTo(curve, -length * 0.58, -width * 0.5, -length * 0.5);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: Math.max(0.006, depth * 0.45),
    bevelSize: Math.max(0.004, width * 0.12),
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Weathered gothic arched gravestone via beveled ExtrudeGeometry.
 */
export function createArchedGravestoneGeo(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.36, 0);
  shape.lineTo(0.36, 0);
  shape.lineTo(0.32, 0.92);
  shape.quadraticCurveTo(0.28, 1.32, 0, 1.44);
  shape.quadraticCurveTo(-0.28, 1.32, -0.32, 0.92);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.03,
    bevelSegments: 1,
    curveSegments: 6,
  });
  geo.translate(0, 0, -0.09);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved sailing ship hull lofted along Z (stern -halfLen to bow +halfLen) with sheer curve and tapered prow.
 */
export function createCurvedNavalHullGeo(
  length = 12.0,
  beam = 4.2,
  depth = 2.0,
  radialSegs = 14
): THREE.BufferGeometry {
  const hl = length * 0.5;
  const hw = beam * 0.5;
  const hh = depth * 0.5;
  const rings: LoftRing[] = [
    { pos: [0, 0.25, -hl * 1.02], rx: hw * 0.56, rz: hh * 0.68, flatBottom: 0.25 },
    { pos: [0, 0.08, -hl * 0.72], rx: hw * 0.9, rz: hh * 0.92, flatBottom: 0.3 },
    { pos: [0, 0.0, -hl * 0.22], rx: hw * 1.04, rz: hh * 1.0, flatBottom: 0.34 },
    { pos: [0, 0.04, hl * 0.28], rx: hw * 0.98, rz: hh * 0.98, flatBottom: 0.32 },
    { pos: [0, 0.22, hl * 0.72], rx: hw * 0.62, rz: hh * 0.86, flatBottom: 0.22 },
    { pos: [0, 0.52, hl * 1.06], rx: hw * 0.16, rz: hh * 0.52, flatBottom: 0.1 },
    { pos: [0, 0.76, hl * 1.24], rx: 0.04, rz: 0.18, flatBottom: 0.05 },
  ];
  const geo = createOrganicLoftGeo(rings, radialSegs, 'z', true);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Layered alpine pine / spruce canopy built from ruffled overlapping evergreen bough tiers.
 */
export function createPineFoliageGeo(detail = 1): THREE.BufferGeometry {
  const radial = detail >= 1 ? 10 : 7;
  const tiers: [number, number, number][] = [
    [2.05, 1.72, 1.95],
    [3.3, 1.38, 1.85],
    [4.45, 0.98, 1.7],
    [5.45, 0.58, 1.35],
  ];
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < tiers.length; i++) {
    const [cy, rad, h] = tiers[i];
    const cone = new THREE.ConeGeometry(rad, h, radial, 2);
    const pos = cone.attributes.position;
    for (let v = 0; v < pos.count; v++) {
      const vx = pos.getX(v);
      const vy = pos.getY(v);
      const vz = pos.getZ(v);
      const r = Math.hypot(vx, vz);
      if (r > 0.12 && vy < 0) {
        const angle = Math.atan2(vz, vx);
        const scallop = 1 + Math.sin(angle * radial * 0.5 + i * 1.1) * 0.14;
        pos.setX(v, vx * scallop);
        pos.setZ(v, vz * scallop);
        pos.setY(v, vy - Math.abs(Math.sin(angle * 3 + i)) * 0.16);
      }
    }
    cone.translate(0, cy, 0);
    parts.push(cone);
  }
  const merged = mergeGeometryGroup(parts);
  parts.forEach((p) => p.dispose());
  merged.computeVertexNormals();
  return merged;
}

/**
 * Gently curved coastal palm trunk tapered toward the crown.
 */
export function createPalmTrunkGeo(radial = 7): THREE.BufferGeometry {
  return createTaperedTubeGeo(
    [
      [0, 0, 0],
      [0.14, 1.4, 0.08],
      [0.34, 2.85, 0.18],
      [0.44, 4.15, 0.24],
    ],
    0.26,
    0.13,
    10,
    radial,
    (t) => 1 - t * 0.72
  );
}

/**
 * Radiating arched palm frond crown anchored at the top of createPalmTrunkGeo.
 */
export function createPalmCanopyGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const frondCount = 7;
  for (let i = 0; i < frondCount; i++) {
    const yaw = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.12;
    const frond = createCurvedCapeGeo(0.46, 0.14, 1.85, 0.06, 4, 5, true);
    frond.rotateX(-Math.PI * 0.36 - (i % 2) * 0.1);
    frond.rotateY(yaw);
    frond.translate(0.44, 4.15, 0.24);
    parts.push(frond);
  }
  const merged = mergeGeometryGroup(parts);
  parts.forEach((p) => p.dispose());
  merged.computeVertexNormals();
  return merged;
}

export function normalizeGeometryForMerge(
  src: THREE.BufferGeometry,
  matrix?: THREE.Matrix4
): THREE.BufferGeometry {
  const nonIndexed = src.index ? src.toNonIndexed() : src.clone();
  if (matrix) nonIndexed.applyMatrix4(matrix);
  const pos = nonIndexed.getAttribute('position');
  if (!nonIndexed.getAttribute('normal')) {
    nonIndexed.computeVertexNormals();
  }
  if (!nonIndexed.getAttribute('uv') && pos) {
    const uvs = new Float32Array(pos.count * 2);
    nonIndexed.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  // Keep only consistent standard attributes so mergeGeometries never fails on mismatched extras
  for (const name of Object.keys(nonIndexed.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') {
      nonIndexed.deleteAttribute(name);
    }
  }
  return nonIndexed;
}

export function mergeGeometryGroup(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = geos.map((g) => normalizeGeometryForMerge(g));
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  if (!merged) return geos[0].clone();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Collapses static child meshes inside `root` into material-grouped merged BufferGeometries
 * to drastically cut draw calls without changing visual appearance or breaking animated sub-pivots.
 * Any object in `skipObjects` (and its subtree) is left completely untouched.
 */
export function mergeStaticChildrenByMaterial(
  root: THREE.Object3D,
  skipObjects?: Set<THREE.Object3D>,
  disposeReplacedGeos = true
): THREE.BufferGeometry[] {
  root.updateMatrixWorld(true);
  const invRoot = root.matrixWorld.clone().invert();
  const relMat = new THREE.Matrix4();

  interface Bucket {
    material: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    geos: THREE.BufferGeometry[];
  }
  const buckets = new Map<string, Bucket>();
  const meshesToRemove: THREE.Mesh[] = [];
  const emptyGroups: THREE.Object3D[] = [];

  const collect = (node: THREE.Object3D) => {
    for (const child of [...node.children]) {
      if (skipObjects?.has(child)) continue;
      if ((child as THREE.InstancedMesh).isInstancedMesh) continue;
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        if (Array.isArray(mesh.material) || !mesh.visible) continue;
        // Skip raycast-only hit proxies on non-default layers
        if (mesh.layers.mask !== 1) continue;
        relMat.multiplyMatrices(invRoot, mesh.matrixWorld);
        const key = mesh.material.uuid;
        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = {
            material: mesh.material,
            castShadow: mesh.castShadow,
            receiveShadow: mesh.receiveShadow,
            geos: [],
          };
          buckets.set(key, bucket);
        } else {
          bucket.castShadow = bucket.castShadow || mesh.castShadow;
          bucket.receiveShadow = bucket.receiveShadow || mesh.receiveShadow;
        }
        bucket.geos.push(normalizeGeometryForMerge(mesh.geometry, relMat));
        meshesToRemove.push(mesh);
      } else if (child.children.length > 0) {
        collect(child);
        emptyGroups.push(child);
      }
    }
  };

  collect(root);

  if (meshesToRemove.length <= 1) {
    for (const b of buckets.values()) {
      b.geos.forEach((g) => g.dispose());
    }
    return [];
  }

  const createdGeos: THREE.BufferGeometry[] = [];
  const disposedSrc = new Set<THREE.BufferGeometry>();

  for (const mesh of meshesToRemove) {
    mesh.parent?.remove(mesh);
    if (disposeReplacedGeos && mesh.geometry && !disposedSrc.has(mesh.geometry)) {
      disposedSrc.add(mesh.geometry);
      mesh.geometry.dispose();
    }
  }
  for (const grp of emptyGroups) {
    if (grp.children.length === 0 && !skipObjects?.has(grp)) {
      grp.parent?.remove(grp);
    }
  }

  for (const bucket of buckets.values()) {
    const merged = mergeGeometries(bucket.geos, false);
    bucket.geos.forEach((g) => g.dispose());
    if (!merged) continue;
    merged.computeBoundingSphere();
    const batchMesh = new THREE.Mesh(merged, bucket.material);
    batchMesh.castShadow = bucket.castShadow;
    batchMesh.receiveShadow = bucket.receiveShadow;
    root.add(batchMesh);
    createdGeos.push(merged);
  }

  return createdGeos;
}

// Optional GLTF/GLB Asset Pipeline (supports Draco, Meshopt, KTX2/Basis drop-in models without 404 console noise)
const gltfLoader = new GLTFLoader();
let dracoLoader: DRACOLoader | null = null;
let ktx2Loader: KTX2Loader | null = null;
let pipelineConfigured = false;
const gltfCache = new Map<string, Promise<GLTF | null>>();

export interface AssetLoaderCapabilities {
  configured: boolean;
  draco: boolean;
  meshopt: boolean;
  ktx2: boolean;
}

export function configureGltfAssetPipeline(renderer: THREE.WebGLRenderer): AssetLoaderCapabilities {
  if (!pipelineConfigured) {
    pipelineConfigured = true;
    try {
      dracoLoader = new DRACOLoader();
      dracoLoader.setDecoderPath('/decoders/draco/');
      gltfLoader.setDRACOLoader(dracoLoader);
    } catch {
      dracoLoader = null;
    }

    try {
      if (MeshoptDecoder) {
        gltfLoader.setMeshoptDecoder(MeshoptDecoder);
      }
    } catch {
      // ignore meshopt init fallback
    }

    try {
      ktx2Loader = new KTX2Loader();
      ktx2Loader.setTranscoderPath('/decoders/basis/');
      ktx2Loader.detectSupport(renderer);
      gltfLoader.setKTX2Loader(ktx2Loader);
    } catch {
      ktx2Loader = null;
    }
  } else if (ktx2Loader) {
    try {
      ktx2Loader.detectSupport(renderer);
    } catch {
      // ignore repeated support check errors
    }
  }
  return getAssetLoaderCapabilities();
}

export function getAssetLoaderCapabilities(): AssetLoaderCapabilities {
  return {
    configured: pipelineConfigured,
    draco: Boolean(dracoLoader),
    meshopt: Boolean(MeshoptDecoder),
    ktx2: Boolean(ktx2Loader),
  };
}

export function disposeGltfAssetPipeline() {
  dracoLoader?.dispose();
  ktx2Loader?.dispose();
}

export function loadOptionalGltfAsset(url: string): Promise<GLTF | null> {
  if (!url) return Promise.resolve(null);
  const cached = gltfCache.get(url);
  if (cached) return cached;
  const promise = new Promise<GLTF | null>((resolve) => {
    gltfLoader.load(
      url,
      (gltf) => resolve(gltf),
      undefined,
      () => resolve(null)
    );
  });
  gltfCache.set(url, promise);
  return promise;
}
