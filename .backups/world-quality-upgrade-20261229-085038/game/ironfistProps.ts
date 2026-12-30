/**
 * Procedural 3D Giant-Scale Outdoor Settlement Props for THE IRONFIST GIANT CAMP.
 *
 * Strictly zero external files (100% procedural BufferGeometry + shared PBR materials),
 * ZERO extra WebGL PointLights (emissive forge embers, additive glow halos, rising smoke).
 */
import * as THREE from 'three';

export interface IronfistPropBundle {
  group: THREE.Group;
  disposableGeos: THREE.BufferGeometry[];
  disposableMats: THREE.Material[];
  disposableTexs: THREE.Texture[];
}

function addHideTent(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  scale: number,
  rotY: number,
  hideMat: THREE.Material,
  darkHideMat: THREE.Material,
  timberMat: THREE.Material,
  geos: THREE.BufferGeometry[]
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  g.scale.setScalar(scale);

  const bodyGeo = new THREE.ConeGeometry(4.2, 5.8, 7);
  const patchGeo = new THREE.ConeGeometry(4.28, 2.2, 7, 1, true);
  const doorGeo = new THREE.BoxGeometry(1.9, 2.7, 0.8);
  const poleGeo = new THREE.CylinderGeometry(0.14, 0.2, 7.2, 6);
  geos.push(bodyGeo, patchGeo, doorGeo, poleGeo);

  const body = new THREE.Mesh(bodyGeo, hideMat);
  body.position.y = 2.9;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const patch = new THREE.Mesh(patchGeo, darkHideMat);
  patch.position.y = 4.4;
  g.add(patch);

  // Dark open tent flap entry
  const door = new THREE.Mesh(doorGeo, darkHideMat);
  door.position.set(0, 1.35, 3.3);
  g.add(door);

  // Crossing timber ridge poles protruding at top
  for (const ang of [0, 1.2, 2.4, 3.6]) {
    const pole = new THREE.Mesh(poleGeo, timberMat);
    pole.position.set(Math.cos(ang) * 0.35, 3.5, Math.sin(ang) * 0.35);
    pole.rotation.z = Math.cos(ang) * 0.24;
    pole.rotation.x = Math.sin(ang) * 0.24;
    g.add(pole);
  }

  parent.add(g);
}

function addWatchtower(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  timberMat: THREE.Material,
  darkWoodMat: THREE.Material,
  bannerMat: THREE.Material,
  geos: THREE.BufferGeometry[]
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const legGeo = new THREE.CylinderGeometry(0.32, 0.42, 9.2, 6);
  const deckGeo = new THREE.BoxGeometry(5.2, 0.65, 5.2);
  const railGeo = new THREE.BoxGeometry(5.4, 1.3, 0.42);
  const roofGeo = new THREE.ConeGeometry(4.4, 2.6, 4);
  const poleGeo = new THREE.CylinderGeometry(0.08, 0.1, 4.6, 6);
  const flagGeo = new THREE.BoxGeometry(0.12, 2.2, 1.4);
  geos.push(legGeo, deckGeo, railGeo, roofGeo, poleGeo, flagGeo);

  for (const lx of [-2.0, 2.0]) {
    for (const lz of [-2.0, 2.0]) {
      const leg = new THREE.Mesh(legGeo, timberMat);
      leg.position.set(lx, 4.6, lz);
      leg.castShadow = true;
      leg.receiveShadow = true;
      g.add(leg);
    }
  }

  const deck = new THREE.Mesh(deckGeo, darkWoodMat);
  deck.position.y = 7.4;
  deck.castShadow = true;
  g.add(deck);

  for (const side of [-1, 1]) {
    const rNS = new THREE.Mesh(railGeo, timberMat);
    rNS.position.set(0, 8.2, side * 2.45);
    g.add(rNS);
    const rEW = new THREE.Mesh(railGeo, timberMat);
    rEW.rotation.y = Math.PI * 0.5;
    rEW.position.set(side * 2.45, 8.2, 0);
    g.add(rEW);
  }

  const roof = new THREE.Mesh(roofGeo, darkWoodMat);
  roof.position.y = 10.6;
  roof.rotation.y = Math.PI * 0.25;
  roof.castShadow = true;
  g.add(roof);

  // War banner rising above parapet
  const pole = new THREE.Mesh(poleGeo, darkWoodMat);
  pole.position.set(2.2, 10.2, 2.2);
  g.add(pole);
  const flag = new THREE.Mesh(flagGeo, bannerMat);
  flag.position.set(2.2, 11.4, 2.95);
  g.add(flag);

  parent.add(g);
}

function addForgeStation(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  stoneMat: THREE.Material,
  ironMat: THREE.Material,
  emberMat: THREE.Material,
  glowMat: THREE.Material,
  smokeMat: THREE.Material,
  geos: THREE.BufferGeometry[]
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  // Massive open-air stone forge hearth
  const baseGeo = new THREE.BoxGeometry(7.2, 2.4, 4.6);
  const hoodGeo = new THREE.CylinderGeometry(1.4, 3.6, 5.2, 4);
  const stackGeo = new THREE.CylinderGeometry(1.1, 1.4, 4.8, 6);
  const coalGeo = new THREE.BoxGeometry(4.6, 0.55, 2.4);
  const haloGeo = new THREE.SphereGeometry(3.1, 10, 8);
  const smokeGeo = new THREE.DodecahedronGeometry(1.6, 0);
  geos.push(baseGeo, hoodGeo, stackGeo, coalGeo, haloGeo, smokeGeo);

  const base = new THREE.Mesh(baseGeo, stoneMat);
  base.position.y = 1.2;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const hood = new THREE.Mesh(hoodGeo, ironMat);
  hood.position.set(0, 5.2, -0.6);
  hood.rotation.y = Math.PI * 0.25;
  hood.castShadow = true;
  g.add(hood);

  const stack = new THREE.Mesh(stackGeo, stoneMat);
  stack.position.set(0, 9.6, -0.6);
  stack.castShadow = true;
  g.add(stack);

  const coals = new THREE.Mesh(coalGeo, emberMat);
  coals.position.set(0, 2.52, 0.45);
  g.add(coals);

  const halo = new THREE.Mesh(haloGeo, glowMat);
  halo.position.set(0, 2.9, 0.5);
  g.add(halo);

  // Rising forge smoke puffs (static sculpted translucency — 0 GPU cost!)
  for (let i = 0; i < 4; i++) {
    const puff = new THREE.Mesh(smokeGeo, smokeMat);
    puff.scale.setScalar(0.85 + i * 0.36);
    puff.position.set(i * 0.65, 12.6 + i * 2.1, -0.6 - i * 0.35);
    g.add(puff);
  }

  parent.add(g);
}

function addGiantAnvil(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  rotY: number,
  timberMat: THREE.Material,
  ironMat: THREE.Material,
  geos: THREE.BufferGeometry[]
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;

  const stumpGeo = new THREE.CylinderGeometry(1.15, 1.35, 1.2, 8);
  const bodyGeo = new THREE.BoxGeometry(2.6, 0.9, 1.15);
  const hornGeo = new THREE.ConeGeometry(0.55, 1.4, 6);
  geos.push(stumpGeo, bodyGeo, hornGeo);

  const stump = new THREE.Mesh(stumpGeo, timberMat);
  stump.position.y = 0.6;
  stump.castShadow = true;
  g.add(stump);

  const body = new THREE.Mesh(bodyGeo, ironMat);
  body.position.y = 1.65;
  body.castShadow = true;
  g.add(body);

  const horn = new THREE.Mesh(hornGeo, ironMat);
  horn.rotation.z = -Math.PI * 0.5;
  horn.position.set(1.9, 1.65, 0);
  g.add(horn);

  parent.add(g);
}

function addBonfireCauldron(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  timberMat: THREE.Material,
  ironMat: THREE.Material,
  emberMat: THREE.Material,
  glowMat: THREE.Material,
  geos: THREE.BufferGeometry[]
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const fireGeo = new THREE.ConeGeometry(1.15, 2.2, 7);
  const haloGeo = new THREE.ConeGeometry(1.75, 2.9, 7);
  const potGeo = new THREE.SphereGeometry(1.15, 10, 8, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65);
  const legGeo = new THREE.CylinderGeometry(0.11, 0.14, 4.4, 6);
  geos.push(fireGeo, haloGeo, potGeo, legGeo);

  const fire = new THREE.Mesh(fireGeo, emberMat);
  fire.position.y = 1.1;
  g.add(fire);

  const halo = new THREE.Mesh(haloGeo, glowMat);
  halo.position.y = 1.45;
  g.add(halo);

  const pot = new THREE.Mesh(potGeo, ironMat);
  pot.position.y = 2.5;
  g.add(pot);

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(legGeo, timberMat);
    leg.position.set(Math.cos(a) * 1.15, 2.0, Math.sin(a) * 1.15);
    leg.rotation.z = Math.cos(a) * 0.44;
    leg.rotation.x = -Math.sin(a) * 0.44;
    g.add(leg);
  }

  parent.add(g);
}

function addBrokenWagon(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  rotY: number,
  timberMat: THREE.Material,
  darkWoodMat: THREE.Material,
  ironMat: THREE.Material,
  geos: THREE.BufferGeometry[]
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  g.rotation.z = 0.16;

  const bedGeo = new THREE.BoxGeometry(3.8, 0.45, 2.2);
  const sideGeo = new THREE.BoxGeometry(3.8, 0.9, 0.18);
  const wheelGeo = new THREE.TorusGeometry(0.82, 0.14, 6, 12);
  const crateGeo = new THREE.BoxGeometry(1.1, 1.0, 1.0);
  geos.push(bedGeo, sideGeo, wheelGeo, crateGeo);

  const bed = new THREE.Mesh(bedGeo, timberMat);
  bed.position.y = 0.9;
  bed.castShadow = true;
  g.add(bed);

  for (const s of [-1, 1]) {
    const wall = new THREE.Mesh(sideGeo, darkWoodMat);
    wall.position.set(0, 1.45, s * 1.02);
    g.add(wall);
    const wheel = new THREE.Mesh(wheelGeo, ironMat);
    wheel.position.set(s * 1.25, 0.85, 1.18);
    g.add(wheel);
  }

  const crate1 = new THREE.Mesh(crateGeo, darkWoodMat);
  crate1.position.set(-2.5, 0.5, 1.4);
  crate1.rotation.y = 0.45;
  g.add(crate1);

  const crate2 = new THREE.Mesh(crateGeo, timberMat);
  crate2.position.set(0.4, 1.6, -0.2);
  crate2.rotation.y = 0.25;
  g.add(crate2);

  parent.add(g);
}

function addSparringPost(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  timberMat: THREE.Material,
  hideMat: THREE.Material,
  geos: THREE.BufferGeometry[]
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const postGeo = new THREE.CylinderGeometry(0.28, 0.34, 3.6, 6);
  const armGeo = new THREE.BoxGeometry(2.2, 0.32, 0.32);
  const wrapGeo = new THREE.CylinderGeometry(0.36, 0.36, 1.4, 8);
  geos.push(postGeo, armGeo, wrapGeo);

  const post = new THREE.Mesh(postGeo, timberMat);
  post.position.y = 1.8;
  post.castShadow = true;
  g.add(post);

  const arm = new THREE.Mesh(armGeo, timberMat);
  arm.position.y = 2.65;
  g.add(arm);

  const wrap = new THREE.Mesh(wrapGeo, hideMat);
  wrap.position.y = 1.6;
  g.add(wrap);

  parent.add(g);
}

export function buildIronfistCampProps(): IronfistPropBundle {
  const group = new THREE.Group();
  group.name = 'ironfistGiantCamp_surfaceProps';
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTexs: THREE.Texture[] = [];

  const timberMat = new THREE.MeshStandardMaterial({
    color: 0x6b4a2f,
    roughness: 0.88,
    metalness: 0.04,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x3b2618,
    roughness: 0.84,
    metalness: 0.06,
  });
  const hideMat = new THREE.MeshStandardMaterial({
    color: 0x9c7248,
    roughness: 0.92,
    metalness: 0.02,
  });
  const darkHideMat = new THREE.MeshStandardMaterial({
    color: 0x4b321e,
    roughness: 0.94,
    metalness: 0.02,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x57534e,
    roughness: 0.9,
    metalness: 0.08,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x27272a,
    roughness: 0.42,
    metalness: 0.78,
  });
  const bannerMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    roughness: 0.78,
    metalness: 0.08,
  });
  const emberMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0xfb923c,
    transparent: true,
    opacity: 0.2,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0x3f3f46,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const hayMat = new THREE.MeshStandardMaterial({
    color: 0xc29b45,
    roughness: 0.95,
    metalness: 0,
  });

  disposableMats.push(
    timberMat,
    darkWoodMat,
    hideMat,
    darkHideMat,
    stoneMat,
    ironMat,
    bannerMat,
    emberMat,
    glowMat,
    smokeMat,
    hayMat
  );

  // ── 1. Entrance Timber Gate Arch & Brazier Posts (x: 543, z: 1) ──
  const postGeo = new THREE.CylinderGeometry(0.45, 0.55, 7.6, 7);
  const beamGeo = new THREE.BoxGeometry(1.1, 0.95, 11.4);
  const spikeGeo = new THREE.ConeGeometry(0.38, 1.5, 5);
  const brazierFlameGeo = new THREE.SphereGeometry(0.45, 6, 6);
  disposableGeos.push(postGeo, beamGeo, spikeGeo, brazierFlameGeo);
  for (const gz of [-5.5, 4.5]) {
    const p = new THREE.Mesh(postGeo, timberMat);
    p.position.set(543, 3.8, gz);
    p.castShadow = true;
    group.add(p);
    const fl = new THREE.Mesh(brazierFlameGeo, emberMat);
    fl.position.set(543, 7.8, gz);
    group.add(fl);
  }
  const topBeam = new THREE.Mesh(beamGeo, darkWoodMat);
  topBeam.position.set(543, 6.8, -0.5);
  topBeam.castShadow = true;
  group.add(topBeam);
  for (let i = -4; i <= 4; i += 2) {
    const sp = new THREE.Mesh(spikeGeo, ironMat);
    sp.position.set(543, 8.0, -0.5 + i);
    group.add(sp);
  }

  // ── 2. Four Defensive Wooden Watchtowers around Central Camp Palisade ──
  for (const [wx, wz] of [
    [587, -27],
    [631, -27],
    [587, 29],
    [631, 29],
  ] as const) {
    addWatchtower(group, wx, 0, wz, timberMat, darkWoodMat, bannerMat, disposableGeos);
  }

  // ── 3. Central Giant Hide Tents + Roaring Bonfire & Cauldron ──
  addHideTent(group, 597, 0, -17, 1.0, 0.45, hideMat, darkHideMat, timberMat, disposableGeos);
  addHideTent(group, 619, 0, -17, 0.96, -0.4, hideMat, darkHideMat, timberMat, disposableGeos);
  addHideTent(group, 597, 0, 17, 0.95, 2.5, hideMat, darkHideMat, timberMat, disposableGeos);
  addHideTent(group, 619, 0, 17, 1.02, -2.5, hideMat, darkHideMat, timberMat, disposableGeos);
  addBonfireCauldron(group, 609, 0, 1, timberMat, ironMat, emberMat, glowMat, disposableGeos);

  // ── 4. Colossal Warlord Chieftain Long-Tent (Far East Raised Dais, y=1.0) ──
  // Placed cleanly behind the Tribute Chest (x:653, z:1) so the chest sits in front of the flap.
  addHideTent(group, 660, 1.0, 1, 1.08, -Math.PI * 0.5, darkHideMat, bannerMat, darkWoodMat, disposableGeos);
  addBonfireCauldron(group, 644, 1.0, -7, darkWoodMat, ironMat, emberMat, glowMat, disposableGeos);
  addBonfireCauldron(group, 644, 1.0, 9, darkWoodMat, ironMat, emberMat, glowMat, disposableGeos);

  // ── 5. Giant Blacksmith Forge Yard (North-East, centered on hearth wall tx:318..322 tz:-37..-35) ──
  addForgeStation(group, 641, 0, -71, stoneMat, ironMat, emberMat, glowMat, smokeMat, disposableGeos);
  addGiantAnvil(group, 626, 0, -61, 0.3, timberMat, ironMat, disposableGeos);
  addGiantAnvil(group, 638, 0, -54, -0.4, timberMat, ironMat, disposableGeos);

  // ── 6. Ruined Caravan Battlefield (South-West, wrecked wagons & crates) ──
  addBrokenWagon(group, 570, 0, 62, 0.55, timberMat, darkWoodMat, ironMat, disposableGeos);
  addBrokenWagon(group, 583, 0, 72, -1.2, darkWoodMat, timberMat, ironMat, disposableGeos);

  // ── 7. Giant Livestock Pen Hay Stacks & Feeding Trough (North-West) ──
  const hayGeo = new THREE.BoxGeometry(2.8, 1.8, 2.2);
  const troughGeo = new THREE.BoxGeometry(4.2, 0.85, 1.2);
  disposableGeos.push(hayGeo, troughGeo);
  for (const [hx, hz, ry] of [
    [560, -74, 0.2],
    [564, -73, -0.4],
    [580, -74, 0.7],
  ] as const) {
    const h = new THREE.Mesh(hayGeo, hayMat);
    h.position.set(hx, 0.9, hz);
    h.rotation.y = ry;
    h.castShadow = true;
    group.add(h);
  }
  const trough = new THREE.Mesh(troughGeo, timberMat);
  trough.position.set(574, 0.42, -52);
  group.add(trough);

  // ── 8. Giant Training Ground Sparring Posts (South-East) ──
  for (const [sx, sz] of [
    [620, 48],
    [634, 48],
    [620, 64],
    [634, 64],
  ] as const) {
    addSparringPost(group, sx, 0, sz, timberMat, hideMat, disposableGeos);
  }

  return { group, disposableGeos, disposableMats, disposableTexs };
}
