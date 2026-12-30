import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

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

export interface ForgedSwordBladeOptions {
  length: number;
  baseWidth: number;
  tipLength?: number;
  thickness?: number;
  fuller?: boolean;
  fullerLenFrac?: number;
  singleEdgedCurve?: number;
  flambergeWaves?: number;
  slices?: number;
}

/**
 * Parameterized forged blade lofted along +Z with true beveled diamond/hex cross-section,
 * recessed central fuller channel, flared ricasso shoulders, and optional sabre curve or flamberge wave.
 */
export function createForgedSwordBladeGeo(opts: ForgedSwordBladeOptions): THREE.BufferGeometry {
  const {
    length,
    baseWidth,
    tipLength = length * 0.22,
    thickness = 0.016,
    fuller = true,
    fullerLenFrac = 0.68,
    singleEdgedCurve = 0,
    flambergeWaves = 0,
    slices = 14,
  } = opts;

  const bodyLen = Math.max(0.12, length - tipLength);
  // 10-point cross-section loop: right edge -> top-right bevel -> top fuller-lip -> top center -> top-left lip -> top-left bevel -> left edge -> bottom-left bevel -> bottom fuller-lip -> bottom center -> bottom-right lip -> bottom-right bevel
  const ringPts = 12;
  const cols = ringPts + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= slices; i++) {
    const t = i / slices;
    const z = t * length;

    let halfW: number;
    if (z <= bodyLen) {
      const bt = z / bodyLen;
      // Subtle ricasso swell near base then gentle distal taper
      const ricasso = bt < 0.14 ? 1.04 - bt * 0.28 : 1.0 - (bt - 0.14) * 0.22;
      halfW = baseWidth * 0.5 * ricasso;
    } else {
      const tt = (z - bodyLen) / Math.max(0.02, length - bodyLen);
      const rootW = baseWidth * 0.5 * 0.81;
      halfW = Math.max(0.0015, rootW * (1 - Math.pow(tt, 1.35)));
    }

    const waveX =
      flambergeWaves > 0 && t > 0.1 && t < 0.88
        ? Math.sin((t - 0.1) * Math.PI * 2 * flambergeWaves) * (baseWidth * 0.16)
        : 0;
    const curveShiftX = singleEdgedCurve * Math.pow(t, 1.65);

    const halfT = thickness * 0.5 * (1 - t * 0.62);
    const inFuller = fuller && t > 0.06 && t < fullerLenFrac;
    const fullerAmt = inFuller
      ? Math.sin(((t - 0.06) / (fullerLenFrac - 0.06)) * Math.PI)
      : 0;

    const spineT = halfT * (1 - fullerAmt * 0.56);
    const shoulderT = halfT * (inFuller ? 0.96 : 0.72);
    const lipW = halfW * 0.26;
    const bevelW = halfW * 0.58;
    const edgeBackOffset = singleEdgedCurve !== 0 ? -halfW * 0.15 : 0;

    // Cross section vertices (CCW looking down -Z)
    const cx = curveShiftX + waveX;
    const loop: [number, number][] = [
      [cx + halfW + edgeBackOffset, 0], // 0: right cutting edge
      [cx + bevelW, shoulderT],         // 1: top-right bevel
      [cx + lipW, halfT],               // 2: top-right fuller ridge
      [cx, spineT],                     // 3: top center (recessed inside fuller or sharp ridge)
      [cx - lipW, halfT],               // 4: top-left fuller ridge
      [cx - bevelW, shoulderT],         // 5: top-left bevel
      [cx - halfW, 0],                  // 6: left cutting/back edge
      [cx - bevelW, -shoulderT],        // 7: bottom-left bevel
      [cx - lipW, -halfT],              // 8: bottom-left fuller ridge
      [cx, -spineT],                    // 9: bottom center
      [cx + lipW, -halfT],              // 10: bottom-right fuller ridge
      [cx + bevelW, -shoulderT],        // 11: bottom-right bevel
    ];

    for (let k = 0; k <= ringPts; k++) {
      const pt = loop[k % ringPts];
      positions.push(pt[0], pt[1], z);
      uvs.push(k / ringPts, t * 2.2);
    }
  }

  for (let i = 0; i < slices; i++) {
    for (let k = 0; k < ringPts; k++) {
      const a = i * cols + k;
      const b = (i + 1) * cols + k;
      const c = (i + 1) * cols + (k + 1);
      const d = i * cols + (k + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  // Cap hilt root cleanly
  const rootCenter = positions.length / 3;
  positions.push(0, 0, 0);
  uvs.push(0.5, 0);
  for (let k = 0; k < ringPts; k++) {
    indices.push(rootCenter, k, k + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Cord/leather-wrapped ergonomic hilt grip along Z with subtle waisted ribs.
 */
export function createWrappedGripGeo(
  startZ: number,
  endZ: number,
  rx = 0.022,
  rz = 0.024,
  ribs = 7,
  radialSegs = 8
): THREE.BufferGeometry {
  const rings: LoftRing[] = [];
  const total = Math.max(4, ribs * 2 + 1);
  for (let i = 0; i <= total; i++) {
    const t = i / total;
    const z = startZ + (endZ - startZ) * t;
    const waist = 1.0 + Math.sin(t * Math.PI) * 0.14;
    const rib = i % 2 === 1 ? 1.09 : 0.94;
    rings.push({
      pos: [0, 0, z],
      rx: rx * waist * rib,
      rz: rz * waist * rib,
    });
  }
  return createOrganicLoftGeo(rings, radialSegs, 'z', true);
}

/**
 * Multi-faceted jeweler-cut crystal / focus gem (pointed pavilion + girdle + crown bezel + table).
 */
export function createFacetedGemGeo(
  radius = 0.06,
  heightScale = 1.45,
  sides = 8
): THREE.BufferGeometry {
  const h = radius * heightScale;
  const profile = [
    new THREE.Vector2(0.001, -h),
    new THREE.Vector2(radius * 0.96, -h * 0.22),
    new THREE.Vector2(radius * 1.02, h * 0.12),
    new THREE.Vector2(radius * 0.72, h * 0.72),
    new THREE.Vector2(0.001, h),
  ];
  const geo = new THREE.LatheGeometry(profile, sides);
  geo.computeVertexNormals();
  return geo;
}

export interface AnatomicalSkullOptions {
  species: 'human' | 'orc' | 'rat';
  detail?: number;
  width?: number;
  height?: number;
  depth?: number;
}

/**
 * Vertex-sculpted anatomical cranium with brow ridge, recessed orbital sockets, cheekbones,
 * nasal aperture/bridge, and jaw contour. Produces far stronger top/front silhouettes than spheres.
 */
export function createSkullGeo(opts: AnatomicalSkullOptions): THREE.BufferGeometry {
  const { species, detail = 2, width = 0.18, height = 0.21, depth = 0.2 } = opts;
  const sub = detail >= 4 ? 3 : detail >= 2 ? 2 : 1;
  const geo = new THREE.IcosahedronGeometry(1, sub);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    if (species === 'rat') {
      // Elongated narrow rodent skull tapering cleanly to snout (+Z) with wide cheek arches
      const snoutFactor = Math.max(0, z);
      const jawTuck = y < -0.15 ? 0.68 : 1.0;
      x *= width * (1 - snoutFactor * 0.52) * jawTuck;
      y *= height * (1 - snoutFactor * 0.36);
      if (y > 0.04 && z > 0.2) y -= snoutFactor * 0.03;
      z *= depth * (z > 0 ? 1.38 : 0.92);
      // Slight orbital indentation
      if (z > 0.02 && y > -0.02 && Math.abs(x) > width * 0.34) {
        const dEye = Math.hypot(Math.abs(x) - width * 0.45, y - height * 0.18);
        if (dEye < width * 0.32) {
          x *= 0.88;
        }
      }
      pos.setXYZ(i, x, y, z);
      continue;
    }

    const isOrc = species === 'orc';
    // Cranium vault widens above ear line, narrows into jaw below y = -0.1
    const upperVault = y > 0.05 ? 1.0 + Math.sin(Math.min(1, y) * Math.PI) * (isOrc ? 0.08 : 0.14) : 1.0;
    const jawScaleX = y < -0.12 ? (isOrc ? 0.92 : 0.62) : upperVault;
    const jawPushZ = y < -0.12 && z > 0.1 ? (isOrc ? 0.26 : 0.06) : 0;

    let nx = x * width * jawScaleX;
    let ny = y * height;
    let nz = z * depth + jawPushZ * depth;

    if (z > 0.18) {
      // Heavy overhanging supraorbital brow ridge
      if (y > 0.12 && y < 0.36) {
        nz += depth * (isOrc ? 0.24 : 0.13) * Math.cos(((y - 0.24) / 0.14) * Math.PI * 0.5);
      }
      // Deep recessed orbital eye sockets (two pockets at +/- x)
      const eyeCenterX = width * (isOrc ? 0.36 : 0.34);
      const eyeCenterY = height * (isOrc ? 0.04 : 0.02);
      const dEye = Math.hypot((Math.abs(nx) - eyeCenterX) / (width * 0.26), (ny - eyeCenterY) / (height * 0.2));
      if (dEye < 1.0) {
        const carve = (1 - dEye * dEye) * depth * (isOrc ? 0.2 : 0.26);
        nz -= carve;
      }
      // Cheekbone zygomatic flare
      if (y > -0.25 && y < 0.02 && Math.abs(x) > 0.42 && Math.abs(x) < 0.85) {
        nx *= 1.09;
        nz += depth * 0.07;
      }
      // Nasal bridge / recessed nasal cavity
      if (Math.abs(nx) < width * 0.18 && ny < height * 0.08 && ny > -height * 0.22) {
        if (ny > -height * 0.06) {
          nz += depth * (isOrc ? 0.08 : 0.14);
        } else if (!isOrc) {
          nz -= depth * 0.14;
        }
      }
    }

    // Flatten lower jaw chin base cleanly
    if (ny < -height * 0.72) {
      ny = -height * 0.72 + (ny + height * 0.72) * 0.45;
    }

    pos.setXYZ(i, nx, ny, nz);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Anatomical long bone (femur / humerus / tibia) aligned along -Y from joint pivot (0,0,0) to (0,-length,0)
 * with realistic flared condyle knuckles at top & bottom rather than a straight cylinder.
 */
export function createFlangedBoneGeo(
  length: number,
  midRadius = 0.042,
  condyleScale = 1.68,
  radialSegs = 8
): THREE.BufferGeometry {
  const cr = midRadius * condyleScale;
  return createOrganicLoftGeo(
    [
      { pos: [0, 0.015, 0], rx: cr * 0.92, rz: cr * 0.82 },
      { pos: [0, -length * 0.09, 0.008], rx: cr, rz: cr * 0.85 },
      { pos: [0, -length * 0.25, 0.012], rx: midRadius * 1.05, rz: midRadius * 1.02 },
      { pos: [0, -length * 0.52, 0.016], rx: midRadius * 0.92, rz: midRadius * 0.96 },
      { pos: [0, -length * 0.8, 0.008], rx: midRadius * 1.08, rz: midRadius * 1.04 },
      { pos: [0, -length * 0.94, 0], rx: cr * 1.02, rz: cr * 0.86 },
      { pos: [0, -length - 0.01, 0], rx: cr * 0.72, rz: cr * 0.66 },
    ],
    radialSegs,
    'y',
    true
  );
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

// Optional GLTF/GLB Asset Pipeline (lazy dynamic-imported so decoders are only fetched if an optional GLTF asset is loaded)
type GltfLoaderLike = {
  load: (
    url: string,
    onLoad: (gltf: GLTF) => void,
    onProgress?: undefined,
    onError?: (err: unknown) => void
  ) => void;
};

let pendingRenderer: THREE.WebGLRenderer | null = null;
let gltfLoaderPromise: Promise<GltfLoaderLike | null> | null = null;
let dracoLoader: { dispose: () => void } | null = null;
let ktx2Loader: { dispose: () => void } | null = null;
let hasMeshopt = false;
let pipelineConfigured = false;
const gltfCache = new Map<string, Promise<GLTF | null>>();

export interface AssetLoaderCapabilities {
  configured: boolean;
  draco: boolean;
  meshopt: boolean;
  ktx2: boolean;
}

export function configureGltfAssetPipeline(renderer: THREE.WebGLRenderer): AssetLoaderCapabilities {
  pendingRenderer = renderer;
  return getAssetLoaderCapabilities();
}

async function ensureGltfLoader(): Promise<GltfLoaderLike | null> {
  if (gltfLoaderPromise) return gltfLoaderPromise;
  gltfLoaderPromise = (async () => {
    try {
      const [
        { GLTFLoader },
        { DRACOLoader },
        { KTX2Loader },
        { MeshoptDecoder },
      ] = await Promise.all([
        import('three/examples/jsm/loaders/GLTFLoader.js'),
        import('three/examples/jsm/loaders/DRACOLoader.js'),
        import('three/examples/jsm/loaders/KTX2Loader.js'),
        import('three/examples/jsm/libs/meshopt_decoder.module.js'),
      ]);
      const loader = new GLTFLoader();
      pipelineConfigured = true;
      try {
        const draco = new DRACOLoader();
        draco.setDecoderPath('/decoders/draco/');
        loader.setDRACOLoader(draco);
        dracoLoader = draco;
      } catch {
        dracoLoader = null;
      }
      try {
        if (MeshoptDecoder) {
          loader.setMeshoptDecoder(MeshoptDecoder);
          hasMeshopt = true;
        }
      } catch {
        hasMeshopt = false;
      }
      if (pendingRenderer) {
        try {
          const ktx2 = new KTX2Loader();
          ktx2.setTranscoderPath('/decoders/basis/');
          ktx2.detectSupport(pendingRenderer);
          loader.setKTX2Loader(ktx2);
          ktx2Loader = ktx2;
        } catch {
          ktx2Loader = null;
        }
      }
      return loader;
    } catch {
      return null;
    }
  })();
  return gltfLoaderPromise;
}

export function getAssetLoaderCapabilities(): AssetLoaderCapabilities {
  return {
    configured: pipelineConfigured,
    draco: Boolean(dracoLoader),
    meshopt: hasMeshopt,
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
  const promise = ensureGltfLoader().then((loader) => {
    if (!loader) return null;
    return new Promise<GLTF | null>((resolve) => {
      loader.load(
        url,
        (gltf) => resolve(gltf),
        undefined,
        () => resolve(null)
      );
    });
  });
  gltfCache.set(url, promise);
  return promise;
}
