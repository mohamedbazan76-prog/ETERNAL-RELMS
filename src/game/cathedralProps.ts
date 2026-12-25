/**
 * Procedural 3D Gothic Architecture & Atmospheric Props for THE FORGOTTEN CATHEDRAL.
 *
 * Strictly zero external assets (100% procedural CanvasTexture + BufferGeometry),
 * ZERO extra WebGL PointLights (emissive stained-glass shafts, additive light cones,
 * and shared PBR stone/iron materials keep Android & weak/software WebGL silky smooth).
 */
import * as THREE from 'three';
import type { FloorId } from '../shared/worldGrid';
import { CATHEDRAL_SEAL_MECHANISMS } from '../shared/forgottenCathedral';
import type { CaveLightNode } from '../shared/caveDecorationPlan';

export interface CathedralPropBundle {
  group: THREE.Group;
  lightNodes: CaveLightNode[];
  disposableGeos: THREE.BufferGeometry[];
  disposableMats: THREE.Material[];
  disposableTexs: THREE.Texture[];
}

function createRoseWindowTexture(tintHex: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Outer stone rim
  const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, size * 0.48);
  grad.addColorStop(0, '#f8fafc');
  grad.addColorStop(0.28, tintHex);
  grad.addColorStop(0.68, '#581c87');
  grad.addColorStop(1, '#09090b');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.46, 0, Math.PI * 2);
  ctx.fill();

  // Geometric lancet petals (original fictional rose motif)
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 6;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * size * 0.45, cy + Math.sin(a) * size * 0.45);
    ctx.stroke();

    // Inner bright stained pane diamond
    const a2 = a + Math.PI / 12;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(244,63,94,0.68)' : 'rgba(192,132,252,0.72)';
    ctx.beginPath();
    ctx.arc(
      cx + Math.cos(a2) * size * 0.28,
      cy + Math.sin(a2) * size * 0.28,
      14,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  // Concentric iron tracery rings
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.45, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addGothicArch(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  span: number,
  height: number,
  rotY: number,
  stoneMat: THREE.Material,
  trimMat: THREE.Material,
  geos: THREE.BufferGeometry[]
) {
  const arch = new THREE.Group();
  arch.position.set(x, y, z);
  arch.rotation.y = rotY;

  const half = span * 0.5;
  const colGeo = new THREE.BoxGeometry(0.95, height, 0.95);
  const plinthGeo = new THREE.BoxGeometry(1.4, 0.65, 1.4);
  const capGeo = new THREE.BoxGeometry(1.35, 0.5, 1.35);
  const ribGeo = new THREE.BoxGeometry(0.75, span * 0.62, 0.75);
  const keyGeo = new THREE.OctahedronGeometry(0.55, 0);
  geos.push(colGeo, plinthGeo, capGeo, ribGeo, keyGeo);

  for (const side of [-1, 1]) {
    const px = side * half;
    const plinth = new THREE.Mesh(plinthGeo, trimMat);
    plinth.position.set(px, 0.325, 0);
    arch.add(plinth);

    const col = new THREE.Mesh(colGeo, stoneMat);
    col.position.set(px, height * 0.5, 0);
    col.castShadow = true;
    col.receiveShadow = true;
    arch.add(col);

    const cap = new THREE.Mesh(capGeo, trimMat);
    cap.position.set(px, height, 0);
    arch.add(cap);

    // Pointed gothic rib leaning inward
    const rib = new THREE.Mesh(ribGeo, stoneMat);
    rib.position.set(px * 0.56, height + span * 0.24, 0);
    rib.rotation.z = side * 0.56;
    arch.add(rib);
  }

  const keystone = new THREE.Mesh(keyGeo, trimMat);
  keystone.position.set(0, height + span * 0.44, 0);
  arch.add(keystone);

  parent.add(arch);
}

function addWeepingStatue(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  rotY: number,
  scale: number,
  stoneMat: THREE.Material,
  darkMat: THREE.Material,
  geos: THREE.BufferGeometry[]
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  g.scale.setScalar(scale);

  const pedGeo = new THREE.BoxGeometry(1.5, 1.0, 1.5);
  const robeGeo = new THREE.CylinderGeometry(0.36, 0.58, 2.2, 8);
  const shoulderGeo = new THREE.BoxGeometry(0.92, 0.42, 0.55);
  const hoodGeo = new THREE.ConeGeometry(0.36, 0.72, 7);
  const faceGeo = new THREE.SphereGeometry(0.22, 8, 8);
  const haloGeo = new THREE.TorusGeometry(0.56, 0.055, 6, 16);
  geos.push(pedGeo, robeGeo, shoulderGeo, hoodGeo, faceGeo, haloGeo);

  const ped = new THREE.Mesh(pedGeo, darkMat);
  ped.position.y = 0.5;
  g.add(ped);

  const robe = new THREE.Mesh(robeGeo, stoneMat);
  robe.position.y = 2.05;
  g.add(robe);

  const shoulders = new THREE.Mesh(shoulderGeo, stoneMat);
  shoulders.position.y = 3.0;
  g.add(shoulders);

  const hood = new THREE.Mesh(hoodGeo, darkMat);
  hood.position.set(0, 3.62, -0.02);
  g.add(hood);

  const face = new THREE.Mesh(faceGeo, stoneMat);
  face.position.set(0, 3.36, 0.14);
  g.add(face);

  const halo = new THREE.Mesh(haloGeo, darkMat);
  halo.position.set(0, 3.44, -0.18);
  g.add(halo);

  parent.add(g);
}

function addCandleBrazier(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  ironMat: THREE.Material,
  flameMat: THREE.Material,
  glowMat: THREE.Material,
  geos: THREE.BufferGeometry[]
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const baseGeo = new THREE.CylinderGeometry(0.28, 0.42, 0.4, 7);
  const stemGeo = new THREE.CylinderGeometry(0.11, 0.14, 1.35, 6);
  const bowlGeo = new THREE.CylinderGeometry(0.46, 0.24, 0.32, 8);
  const flameGeo = new THREE.ConeGeometry(0.24, 0.65, 6);
  const haloGeo = new THREE.SphereGeometry(0.55, 8, 8);
  geos.push(baseGeo, stemGeo, bowlGeo, flameGeo, haloGeo);

  const base = new THREE.Mesh(baseGeo, ironMat);
  base.position.y = 0.2;
  g.add(base);

  const stem = new THREE.Mesh(stemGeo, ironMat);
  stem.position.y = 1.05;
  g.add(stem);

  const bowl = new THREE.Mesh(bowlGeo, ironMat);
  bowl.position.y = 1.82;
  g.add(bowl);

  const flame = new THREE.Mesh(flameGeo, flameMat);
  flame.position.y = 2.24;
  g.add(flame);

  const halo = new THREE.Mesh(haloGeo, glowMat);
  halo.position.y = 2.22;
  g.add(halo);

  parent.add(g);
}

function addSealObelisk(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  order: number,
  obsidianMat: THREE.Material,
  runeMat: THREE.Material,
  haloMat: THREE.Material,
  geos: THREE.BufferGeometry[]
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const baseGeo = new THREE.BoxGeometry(2.2, 0.6, 2.2);
  const shaftGeo = new THREE.CylinderGeometry(0.42, 0.72, 4.4, 6);
  const tipGeo = new THREE.OctahedronGeometry(0.55, 0);
  const ringGeo = new THREE.TorusGeometry(1.15, 0.08, 6, 18);
  const beamGeo = new THREE.CylinderGeometry(0.25, 1.3, 6.2, 8, 1, true);
  geos.push(baseGeo, shaftGeo, tipGeo, ringGeo, beamGeo);

  const base = new THREE.Mesh(baseGeo, obsidianMat);
  base.position.y = 0.3;
  g.add(base);

  const shaft = new THREE.Mesh(shaftGeo, obsidianMat);
  shaft.position.y = 2.8;
  g.add(shaft);

  const tip = new THREE.Mesh(tipGeo, runeMat);
  tip.position.y = 5.4;
  g.add(tip);

  for (let i = 0; i < Math.min(2, order); i++) {
    const ring = new THREE.Mesh(ringGeo, runeMat);
    ring.position.y = 2.0 + i * 1.4;
    ring.rotation.x = Math.PI * 0.5;
    g.add(ring);
  }

  const beam = new THREE.Mesh(beamGeo, haloMat);
  beam.position.y = 3.1;
  g.add(beam);

  parent.add(g);
}

function addRoseWindowPanel(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  rotY: number,
  radius: number,
  roseTex: THREE.CanvasTexture,
  stoneMat: THREE.Material,
  coneColor: number,
  geos: THREE.BufferGeometry[],
  mats: THREE.Material[]
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;

  const rimGeo = new THREE.TorusGeometry(radius, radius * 0.14, 8, 24);
  const paneGeo = new THREE.CircleGeometry(radius * 0.96, 24);
  const shaftGeo = new THREE.ConeGeometry(radius * 1.35, 10.5, 14, 1, true);
  geos.push(rimGeo, paneGeo, shaftGeo);

  const rim = new THREE.Mesh(rimGeo, stoneMat);
  g.add(rim);

  const paneMat = new THREE.MeshBasicMaterial({
    map: roseTex,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
  });
  mats.push(paneMat);

  const pane = new THREE.Mesh(paneGeo, paneMat);
  g.add(pane);

  // Volumetric stained-glass light shaft (zero PointLight cost!)
  const shaftMat = new THREE.MeshBasicMaterial({
    color: coneColor,
    transparent: true,
    opacity: 0.12,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  mats.push(shaftMat);

  const shaft = new THREE.Mesh(shaftGeo, shaftMat);
  shaft.position.set(0, -3.2, 4.4);
  shaft.rotation.x = Math.PI * 0.34;
  g.add(shaft);

  parent.add(g);
}

export function buildCathedralFloorProps(floorId: FloorId): CathedralPropBundle | null {
  const group = new THREE.Group();
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTexs: THREE.Texture[] = [];
  const lightNodes: CaveLightNode[] = [];

  const stoneMat = new THREE.MeshStandardMaterial({
    color: floorId <= -4 ? 0x3b3348 : 0x625d69,
    roughness: 0.88,
    metalness: 0.08,
  });
  const darkStoneMat = new THREE.MeshStandardMaterial({
    color: floorId <= -4 ? 0x1b1426 : 0x2f2b38,
    roughness: 0.72,
    metalness: 0.22,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x27272a,
    roughness: 0.45,
    metalness: 0.78,
  });
  const amberFlameMat = new THREE.MeshBasicMaterial({ color: 0xfb923c });
  const violetFlameMat = new THREE.MeshBasicMaterial({ color: 0xc084fc });
  const crimsonFlameMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
  const amberGlowMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.18,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const violetGlowMat = new THREE.MeshBasicMaterial({
    color: 0xa855f7,
    transparent: true,
    opacity: 0.2,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const crimsonGlowMat = new THREE.MeshBasicMaterial({
    color: 0xe11d48,
    transparent: true,
    opacity: 0.19,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  disposableMats.push(
    stoneMat,
    darkStoneMat,
    ironMat,
    amberFlameMat,
    violetFlameMat,
    crimsonFlameMat,
    amberGlowMat,
    violetGlowMat,
    crimsonGlowMat
  );

  if (floorId === 0) {
    // ── Surface Ruined Cathedral Facade (East of Aetherport, Darkwood Forest) ──
    const roseTex = createRoseWindowTexture('#f43f5e');
    disposableTexs.push(roseTex);

    // Monumental entry gothic arch framing the descending stair at (451, -21)
    addGothicArch(group, 451, 0, -21, 9.2, 8.2, 0, stoneMat, darkStoneMat, disposableGeos);
    addGothicArch(group, 443, 0, -21, 6.2, 5.2, Math.PI * 0.5, stoneMat, darkStoneMat, disposableGeos);
    // Shattered twin bell-tower remnants
    const towerGeo = new THREE.BoxGeometry(3.2, 11.5, 3.2);
    const spireGeo = new THREE.ConeGeometry(2.3, 4.6, 4);
    disposableGeos.push(towerGeo, spireGeo);
    for (const [tx, tz, h] of [
      [441, -33, 11.5],
      [461, -33, 9.2],
      [441, -11, 6.5],
      [461, -11, 5.4],
    ] as const) {
      const t = new THREE.Mesh(towerGeo, stoneMat);
      t.scale.y = h / 11.5;
      t.position.set(tx, h * 0.5, tz);
      t.castShadow = true;
      t.receiveShadow = true;
      group.add(t);
      if (h > 9) {
        const sp = new THREE.Mesh(spireGeo, darkStoneMat);
        sp.position.set(tx, h + 2.1, tz);
        sp.rotation.y = Math.PI * 0.25;
        group.add(sp);
      }
    }
    // High rose window above the northern apse wall
    addRoseWindowPanel(
      group,
      451,
      9.4,
      -32,
      0,
      3.1,
      roseTex,
      darkStoneMat,
      0xf43f5e,
      disposableGeos,
      disposableMats
    );
    // Weeping statues flanking the crypt stair entrance
    addWeepingStatue(group, 445, 0, -24, 0.35, 1.0, stoneMat, darkStoneMat, disposableGeos);
    addWeepingStatue(group, 457, 0, -24, -0.35, 1.0, stoneMat, darkStoneMat, disposableGeos);
    // Braziers lighting the approach road & entrance stair
    for (const [bx, bz] of [
      [438, -23],
      [438, -19],
      [446, -18],
      [456, -18],
      [447, -27],
      [455, -27],
    ] as const) {
      addCandleBrazier(group, bx, 0, bz, ironMat, amberFlameMat, amberGlowMat, disposableGeos);
    }
  } else if (floorId === -1) {
    // ── Floor -1: Upper Ruins ──
    for (const az of [-36, -22, -8, 6]) {
      addGothicArch(group, 451, 0, az, 16, 6.2, 0, stoneMat, darkStoneMat, disposableGeos);
    }
    addWeepingStatue(group, 451, 0, 21, Math.PI, 1.15, stoneMat, darkStoneMat, disposableGeos);
    for (const [bx, bz] of [
      [445, -18], [457, -18], [445, -4], [457, -4],
      [475, -43], [486, -43], [446, 17], [456, 17],
      [448, -62], [454, -62],
    ] as const) {
      addCandleBrazier(group, bx, 0, bz, ironMat, amberFlameMat, amberGlowMat, disposableGeos);
      lightNodes.push({ x: bx, y: 2.35, z: bz, colorHex: 0xffa64d, intensity: 4.1, distance: 21, kind: 'brazier' });
    }
  } else if (floorId === -2) {
    // ── Floor -2: Forgotten Halls ──
    const roseTex = createRoseWindowTexture('#38bdf8');
    disposableTexs.push(roseTex);

    for (const az of [-60, -48, -36]) {
      addGothicArch(group, 445, 0, az, 18, 6.8, 0, stoneMat, darkStoneMat, disposableGeos);
    }
    // Cistern Island statue & rose window reflection
    addWeepingStatue(group, 445, 0, 5, Math.PI, 1.3, stoneMat, darkStoneMat, disposableGeos);
    addRoseWindowPanel(
      group,
      445,
      6.8,
      -68,
      0,
      2.9,
      roseTex,
      darkStoneMat,
      0x38bdf8,
      disposableGeos,
      disposableMats
    );
    for (const [bx, bz] of [
      [436, 5], [454, 5], [445, -10], [445, 20],
      [440, -52], [450, -52], [484, 34], [496, 34],
      [392, -32], [392, 12],
    ] as const) {
      addCandleBrazier(group, bx, 0, bz, ironMat, violetFlameMat, violetGlowMat, disposableGeos);
      lightNodes.push({ x: bx, y: 2.35, z: bz, colorHex: 0x38bdf8, intensity: 4.2, distance: 22, kind: 'brazier' });
    }
  } else if (floorId === -3) {
    // ── Floor -3: Corrupted Sanctuary ──
    const roseTex = createRoseWindowTexture('#e11d48');
    disposableTexs.push(roseTex);

    for (const az of [-52, -34, -16, 4, 24]) {
      addGothicArch(group, 441, 0, az, 18, 7.6, 0, stoneMat, darkStoneMat, disposableGeos);
    }
    // Grand Ruined High Altar Rose Window
    addRoseWindowPanel(
      group,
      441,
      7.4,
      -72,
      0,
      3.8,
      roseTex,
      darkStoneMat,
      0xf43f5e,
      disposableGeos,
      disposableMats
    );
    // Flanking weeping sanctuary statues around the High Altar
    addWeepingStatue(group, 431, 0, -58, 0.3, 1.35, stoneMat, darkStoneMat, disposableGeos);
    addWeepingStatue(group, 451, 0, -58, -0.3, 1.35, stoneMat, darkStoneMat, disposableGeos);
    for (const [bx, bz] of [
      [432, -52], [450, -52], [432, -66], [450, -66],
      [433, -18], [449, -18], [381, -52], [482, -12],
      [401, 20], [401, 30],
    ] as const) {
      addCandleBrazier(group, bx, 0, bz, ironMat, crimsonFlameMat, crimsonGlowMat, disposableGeos);
      lightNodes.push({ x: bx, y: 2.35, z: bz, colorHex: 0xfb7185, intensity: 4.3, distance: 22, kind: 'brazier' });
    }
  } else if (floorId === -4) {
    // ── Floor -4: Ancient Catacombs ──
    addWeepingStatue(group, 441, 0, 5, 0, 1.5, stoneMat, darkStoneMat, disposableGeos);
    addGothicArch(group, 441, 0, -14, 10, 6.8, 0, stoneMat, darkStoneMat, disposableGeos);
    addGothicArch(group, 441, 0, 24, 10, 6.8, 0, stoneMat, darkStoneMat, disposableGeos);
    addGothicArch(group, 422, 0, 5, 10, 6.8, Math.PI * 0.5, stoneMat, darkStoneMat, disposableGeos);
    addGothicArch(group, 460, 0, 5, 10, 6.8, Math.PI * 0.5, stoneMat, darkStoneMat, disposableGeos);
    for (const [bx, bz] of [
      [434, 1], [448, 1], [434, 11], [448, 11],
      [402, -58], [480, -58], [402, 66], [480, 66],
      [496, 60], [386, -34],
    ] as const) {
      addCandleBrazier(group, bx, 0, bz, ironMat, violetFlameMat, violetGlowMat, disposableGeos);
      lightNodes.push({ x: bx, y: 2.35, z: bz, colorHex: 0xc084fc, intensity: 4.2, distance: 22, kind: 'brazier' });
    }
  } else if (floorId === -5) {
    // ── Floor -5: The Sealed Abyss (Boss Floor!) ──
    const roseTex = createRoseWindowTexture('#a855f7');
    disposableTexs.push(roseTex);

    // Monumental Abyss Cathedral Gate Arch framing secret_cathedral_f5_abyss_gate (441, 29)
    addGothicArch(group, 441, 0, 29, 12.5, 9.4, 0, darkStoneMat, stoneMat, disposableGeos);
    // Forbidden Sanctum backdrop rose window
    addRoseWindowPanel(
      group,
      441,
      8.2,
      82,
      Math.PI,
      4.4,
      roseTex,
      darkStoneMat,
      0xc084fc,
      disposableGeos,
      disposableMats
    );
    // Colossal Abyss Honor Statues
    addWeepingStatue(group, 423, 0, 46, 0.55, 1.65, darkStoneMat, stoneMat, disposableGeos);
    addWeepingStatue(group, 459, 0, 46, -0.55, 1.65, darkStoneMat, stoneMat, disposableGeos);
    // Sanctum perimeter obelisks & crimson/violet braziers
    for (const [bx, bz] of [
      [434, 24], [448, 24], [428, 52], [454, 52],
      [428, 66], [454, 66], [437, 2], [445, 2],
      [441, 46],
    ] as const) {
      addCandleBrazier(group, bx, 0, bz, ironMat, crimsonFlameMat, crimsonGlowMat, disposableGeos);
      lightNodes.push({ x: bx, y: 2.35, z: bz, colorHex: 0xf43f5e, intensity: 4.4, distance: 23, kind: 'brazier' });
    }
    // Glowing sanctum ring directly around Vespera's dais
    const daisRingGeo = new THREE.TorusGeometry(13.5, 0.14, 6, 48);
    disposableGeos.push(daisRingGeo);
    const daisRing = new THREE.Mesh(daisRingGeo, violetGlowMat);
    daisRing.rotation.x = Math.PI * 0.5;
    daisRing.position.set(441, 1.05, 59);
    group.add(daisRing);
  }

  // Place glowing Seal Obelisk directly beside any Seal Mechanism on this floor
  for (const seal of CATHEDRAL_SEAL_MECHANISMS) {
    if (seal.floor === floorId) {
      addSealObelisk(
        group,
        seal.x,
        0,
        seal.z,
        seal.order,
        darkStoneMat,
        violetFlameMat,
        violetGlowMat,
        disposableGeos
      );
      lightNodes.push({
        x: seal.x,
        y: 3.1,
        z: seal.z,
        colorHex: 0xc084fc,
        intensity: 4.4,
        distance: 23,
        kind: 'obelisk',
      });
    }
  }

  if (group.children.length === 0) return null;
  return { group, lightNodes, disposableGeos, disposableMats, disposableTexs };
}
