import * as THREE from 'three';
import type { GraphicsQuality } from '../shared/gameData';
import { FIVE_CITIES_BOUNDS_BY_ID } from '../shared/premiumWorldExpansion';
import { txToX, tzToZ } from '../shared/fiveCities/types';

export interface FiveCitiesPropBundle {
  group: THREE.Group;
  flameEntries: { x: number; y: number; z: number; scale: number }[];
  lanternPools: { x: number; y: number; z: number; radius: number }[];
  disposableGeos: THREE.BufferGeometry[];
  disposableMats: THREE.Material[];
}

/**
 * High-detail procedural 3D architecture, landmarks, natural groves, water features,
 * monuments, and multi-part harbor ships for all Five Premium Cities
 * (Aurelion, Sylvaris, Azrakar, Frosthaven, Dreadmoor).
 * Uses InstancedMesh and shared PBR materials so desktop, Android, and software WebGL stay fast.
 */
export function buildFiveCitiesProps(quality: GraphicsQuality): FiveCitiesPropBundle {
  const group = new THREE.Group();
  group.name = 'fiveCities_surfaceProps';

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const flameEntries: { x: number; y: number; z: number; scale: number }[] = [];
  const lanternPools: { x: number; y: number; z: number; radius: number }[] = [];
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  const density = quality === 'low' ? 0.6 : quality === 'medium' ? 0.85 : 1.0;

  // Shared PBR material palette (distinct roughness/metalness contrast between adjacent parts)
  const marbleMat = new THREE.MeshStandardMaterial({ color: 0xf4eee1, roughness: 0.44, metalness: 0.08 });
  const warmMarbleMat = new THREE.MeshStandardMaterial({ color: 0xe6dac4, roughness: 0.56, metalness: 0.06 });
  const goldTrimMat = new THREE.MeshStandardMaterial({ color: 0xeab308, emissive: 0x78350f, emissiveIntensity: 0.24, roughness: 0.22, metalness: 0.88 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x92643b, roughness: 0.36, metalness: 0.72 });
  const poolWaterMat = new THREE.MeshPhysicalMaterial({ color: 0x1e80a3, roughness: 0.12, metalness: 0.15, clearcoat: 1.0, clearcoatRoughness: 0.06, transparent: true, opacity: 0.86 });
  const foamMat = new THREE.MeshBasicMaterial({ color: 0xe0f7ff, transparent: true, opacity: 0.55, depthWrite: false });
  const cypressMat = new THREE.MeshStandardMaterial({ color: 0x265934, roughness: 0.82, metalness: 0.02 });
  const emeraldTrunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3222, roughness: 0.92, metalness: 0.03 });
  const emeraldLeafMat = new THREE.MeshStandardMaterial({ color: 0x19a36f, emissive: 0x064e3b, emissiveIntensity: 0.18, roughness: 0.68, metalness: 0.04 });
  const mossStoneMat = new THREE.MeshStandardMaterial({ color: 0x4d6b58, roughness: 0.9, metalness: 0.05 });
  const waterfallMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.46, roughness: 0.14, transparent: true, opacity: 0.82 });
  const sandstoneMat = new THREE.MeshStandardMaterial({ color: 0xd6a564, roughness: 0.84, metalness: 0.05 });
  const darkSandstoneMat = new THREE.MeshStandardMaterial({ color: 0x9c6633, roughness: 0.88, metalness: 0.06 });
  const palmLeafMat = new THREE.MeshStandardMaterial({ color: 0x3d7d3f, roughness: 0.78, metalness: 0.02, side: THREE.DoubleSide });
  const frostStoneMat = new THREE.MeshStandardMaterial({ color: 0xe2eef8, roughness: 0.48, metalness: 0.14 });
  const snowPineMat = new THREE.MeshStandardMaterial({ color: 0x2f5f58, roughness: 0.86, metalness: 0.02 });
  const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xf1f7fd, roughness: 0.72, metalness: 0.04 });
  const glacierCrystalMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0369a1, emissiveIntensity: 0.78, roughness: 0.16, metalness: 0.28, transparent: true, opacity: 0.88 });
  const gothicStoneMat = new THREE.MeshStandardMaterial({ color: 0x2c2838, roughness: 0.86, metalness: 0.16 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e1f26, roughness: 0.42, metalness: 0.82 });
  const gothicGlowMat = new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x7e22ce, emissiveIntensity: 1.25, roughness: 0.2 });
  const deadwoodMat = new THREE.MeshStandardMaterial({ color: 0x362d38, roughness: 0.94, metalness: 0.02 });
  const shipHullMat = new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.84, metalness: 0.06 });
  const shipTrimMat = new THREE.MeshStandardMaterial({ color: 0x3d2514, roughness: 0.76, metalness: 0.1 });
  const sailMat = new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.72, side: THREE.DoubleSide });
  const lanternAmberMat = new THREE.MeshStandardMaterial({ color: 0xffefc2, emissive: 0xf59e0b, emissiveIntensity: 1.4, roughness: 0.2 });
  disposableMats.push(
    marbleMat, warmMarbleMat, goldTrimMat, bronzeMat, poolWaterMat, foamMat, cypressMat,
    emeraldTrunkMat, emeraldLeafMat, mossStoneMat, waterfallMat, sandstoneMat, darkSandstoneMat,
    palmLeafMat, frostStoneMat, snowPineMat, snowCapMat, glacierCrystalMat, gothicStoneMat,
    ironMat, gothicGlowMat, deadwoodMat, shipHullMat, shipTrimMat, sailMat, lanternAmberMat
  );

  // ── 1. AURELION: Grand Marble Castle, Gold Domes, Tiered Fountain, Colonnades & Cypresses ──
  const aur = FIVE_CITIES_BOUNDS_BY_ID.aurelion;
  const towerGeo = new THREE.CylinderGeometry(2.05, 2.55, 11.5, 10);
  towerGeo.translate(0, 5.75, 0);
  const parapetGeo = new THREE.CylinderGeometry(2.55, 2.25, 1.1, 10);
  parapetGeo.translate(0, 11.1, 0);
  const domeGeo = new THREE.SphereGeometry(2.35, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  domeGeo.translate(0, 11.4, 0);
  const finialGeo = new THREE.ConeGeometry(0.42, 2.8, 8);
  finialGeo.translate(0, 14.4, 0);
  disposableGeos.push(towerGeo, parapetGeo, domeGeo, finialGeo);

  const aurTowers: [number, number][] = [
    [txToX(398), tzToZ(-239)],
    [txToX(414), tzToZ(-239)],
    [txToX(398), tzToZ(-226)],
    [txToX(414), tzToZ(-226)],
    [txToX(372), tzToZ(-239)],
    [txToX(372), tzToZ(-201)],
  ];
  const aurTowerInst = new THREE.InstancedMesh(towerGeo, marbleMat, aurTowers.length);
  const aurParapetInst = new THREE.InstancedMesh(parapetGeo, warmMarbleMat, aurTowers.length);
  const aurDomeInst = new THREE.InstancedMesh(domeGeo, goldTrimMat, aurTowers.length);
  const aurFinialInst = new THREE.InstancedMesh(finialGeo, goldTrimMat, aurTowers.length);
  aurTowers.forEach(([x, z], i) => {
    const sy = i < 4 ? 1.2 : 0.85;
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, sy, 1);
    dummy.updateMatrix();
    aurTowerInst.setMatrixAt(i, dummy.matrix);
    aurParapetInst.setMatrixAt(i, dummy.matrix);
    aurDomeInst.setMatrixAt(i, dummy.matrix);
    aurFinialInst.setMatrixAt(i, dummy.matrix);
    flameEntries.push({ x, y: i < 4 ? 17.6 : 12.7, z, scale: 0.72 });
  });
  aurTowerInst.computeBoundingSphere();
  aurParapetInst.computeBoundingSphere();
  aurDomeInst.computeBoundingSphere();
  aurFinialInst.computeBoundingSphere();
  group.add(aurTowerInst, aurParapetInst, aurDomeInst, aurFinialInst);

  // Aurelion central tiered marble fountain with clearcoat water basin
  const aurCx = txToX(393);
  const aurCz = tzToZ(-220);
  lanternPools.push({ x: aurCx, y: 0.1, z: aurCz, radius: 19 });
  const fountainBaseGeo = new THREE.CylinderGeometry(3.6, 4.1, 0.85, 16);
  fountainBaseGeo.translate(0, 0.425, 0);
  const fountainWaterGeo = new THREE.CylinderGeometry(3.2, 3.2, 0.12, 16);
  fountainWaterGeo.translate(0, 0.86, 0);
  const fountainTierGeo = new THREE.CylinderGeometry(1.65, 0.9, 1.35, 12);
  fountainTierGeo.translate(0, 1.55, 0);
  const aurSpireGeo = new THREE.ConeGeometry(0.85, 4.4, 8);
  aurSpireGeo.translate(0, 4.1, 0);
  const aurFountain = new THREE.Mesh(fountainBaseGeo, marbleMat);
  aurFountain.position.set(aurCx, 0, aurCz);
  const aurWater = new THREE.Mesh(fountainWaterGeo, poolWaterMat);
  aurWater.position.set(aurCx, 0, aurCz);
  const aurTier = new THREE.Mesh(fountainTierGeo, warmMarbleMat);
  aurTier.position.set(aurCx, 0, aurCz);
  const aurSpire = new THREE.Mesh(aurSpireGeo, goldTrimMat);
  aurSpire.position.set(aurCx, 0, aurCz);
  group.add(aurFountain, aurWater, aurTier, aurSpire);
  disposableGeos.push(fountainBaseGeo, fountainWaterGeo, fountainTierGeo, aurSpireGeo);

  // Aurelion sculpted cypress trees lining the royal approach (multi-part trunk + tapered canopy)
  const cypTrunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 1.8, 6);
  cypTrunkGeo.translate(0, 0.9, 0);
  const cypCrownGeo = new THREE.ConeGeometry(0.95, 5.2, 7);
  cypCrownGeo.translate(0, 4.0, 0);
  disposableGeos.push(cypTrunkGeo, cypCrownGeo);
  const cypressCoords: [number, number][] = [
    [aurCx - 11, aurCz - 10], [aurCx + 11, aurCz - 10],
    [aurCx - 11, aurCz + 10], [aurCx + 11, aurCz + 10],
    [aurCx - 19, aurCz - 5], [aurCx - 19, aurCz + 5],
    [txToX(428), tzToZ(-234)], [txToX(428), tzToZ(-210)],
    [txToX(452), tzToZ(-236)], [txToX(452), tzToZ(-204)],
  ];
  const cypTrunkInst = new THREE.InstancedMesh(cypTrunkGeo, emeraldTrunkMat, cypressCoords.length);
  const cypCrownInst = new THREE.InstancedMesh(cypCrownGeo, cypressMat, cypressCoords.length);
  cypressCoords.forEach(([x, z], i) => {
    const sc = 0.88 + (i % 3) * 0.14;
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, i * 1.1, 0);
    dummy.scale.set(sc, sc * (0.95 + (i % 2) * 0.15), sc);
    dummy.updateMatrix();
    cypTrunkInst.setMatrixAt(i, dummy.matrix);
    cypCrownInst.setMatrixAt(i, dummy.matrix);
    tint.setHex(i % 2 === 0 ? 0x265934 : 0x326e3c);
    cypCrownInst.setColorAt(i, tint);
  });
  cypTrunkInst.computeBoundingSphere();
  cypCrownInst.computeBoundingSphere();
  if (cypCrownInst.instanceColor) cypCrownInst.instanceColor.needsUpdate = true;
  group.add(cypTrunkInst, cypCrownInst);

  // ── 2. SYLVARIS: Multi-Tiered Living Worldtrees, Buttress Roots, Mossy Boulders & Waterfall Pool ──
  const sylRootGeo = new THREE.ConeGeometry(3.6, 3.2, 6);
  sylRootGeo.translate(0, 1.4, 0);
  const sylTrunkGeo = new THREE.CylinderGeometry(1.25, 2.25, 14.5, 9);
  sylTrunkGeo.translate(0, 7.25, 0);
  const sylCanopyLowGeo = new THREE.DodecahedronGeometry(5.6, 1);
  sylCanopyLowGeo.translate(0, 13.8, 0);
  const sylCanopyTopGeo = new THREE.DodecahedronGeometry(4.2, 1);
  sylCanopyTopGeo.translate(0.9, 17.6, -0.6);
  disposableGeos.push(sylRootGeo, sylTrunkGeo, sylCanopyLowGeo, sylCanopyTopGeo);
  const sylTrees: [number, number, number][] = [
    [txToX(543), tzToZ(-198), 1.35],
    [txToX(556), tzToZ(-212), 1.2],
    [txToX(530), tzToZ(-212), 1.1],
    [txToX(588), tzToZ(-168), 1.15],
    [txToX(602), tzToZ(-206), 1.25],
    [txToX(596), tzToZ(-244), 1.05],
    [txToX(570), tzToZ(-162), 0.92],
    [txToX(612), tzToZ(-186), 0.98],
  ];
  const sylRootInst = new THREE.InstancedMesh(sylRootGeo, emeraldTrunkMat, sylTrees.length);
  const sylTrunkInst = new THREE.InstancedMesh(sylTrunkGeo, emeraldTrunkMat, sylTrees.length);
  const sylLeafLowInst = new THREE.InstancedMesh(sylCanopyLowGeo, emeraldLeafMat, sylTrees.length);
  const sylLeafTopInst = new THREE.InstancedMesh(sylCanopyTopGeo, emeraldLeafMat, sylTrees.length);
  sylTrees.forEach(([x, z, sc], i) => {
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, i * 0.9, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    sylRootInst.setMatrixAt(i, dummy.matrix);
    sylTrunkInst.setMatrixAt(i, dummy.matrix);
    sylLeafLowInst.setMatrixAt(i, dummy.matrix);
    sylLeafTopInst.setMatrixAt(i, dummy.matrix);
    tint.setHex(i % 3 === 0 ? 0x10b981 : i % 3 === 1 ? 0x059669 : 0x34d399);
    sylLeafLowInst.setColorAt(i, tint);
    tint.setHex(i % 2 === 0 ? 0x34d399 : 0x6ee7b7);
    sylLeafTopInst.setColorAt(i, tint);
  });
  sylRootInst.computeBoundingSphere();
  sylTrunkInst.computeBoundingSphere();
  sylLeafLowInst.computeBoundingSphere();
  sylLeafTopInst.computeBoundingSphere();
  if (sylLeafLowInst.instanceColor) sylLeafLowInst.instanceColor.needsUpdate = true;
  if (sylLeafTopInst.instanceColor) sylLeafTopInst.instanceColor.needsUpdate = true;
  group.add(sylRootInst, sylTrunkInst, sylLeafLowInst, sylLeafTopInst);
  lanternPools.push({ x: txToX(543), y: 0.1, z: tzToZ(-198), radius: 22 });

  // Mossy druid standing stones around the central Worldtree glade
  const stoneGeo = new THREE.DodecahedronGeometry(1.1, 0);
  stoneGeo.translate(0, 0.7, 0);
  disposableGeos.push(stoneGeo);
  const stoneCount = Math.max(6, Math.round(10 * density));
  const stoneInst = new THREE.InstancedMesh(stoneGeo, mossStoneMat, stoneCount);
  const sylCx = txToX(543);
  const sylCz = tzToZ(-198);
  for (let i = 0; i < stoneCount; i++) {
    const a = (i / stoneCount) * Math.PI * 2;
    const rad = 11.5 + (i % 2) * 1.6;
    dummy.position.set(sylCx + Math.cos(a) * rad, 0, sylCz + Math.sin(a) * rad);
    dummy.rotation.set(0.1, a, 0.08);
    dummy.scale.set(0.95, 1.3 + (i % 3) * 0.45, 0.85);
    dummy.updateMatrix();
    stoneInst.setMatrixAt(i, dummy.matrix);
  }
  stoneInst.computeBoundingSphere();
  group.add(stoneInst);

  // Emerald waterfall ribbon + misty plunge pool & foam spray ring
  const fallX = txToX(575);
  const fallZ = tzToZ(-228);
  const fallGeo = new THREE.BoxGeometry(5.6, 10.2, 0.75);
  fallGeo.translate(0, 5.1, 0);
  const plungeGeo = new THREE.CylinderGeometry(5.2, 5.8, 0.16, 18);
  plungeGeo.translate(0, 0.08, 0);
  const foamRingGeo = new THREE.TorusGeometry(3.4, 0.55, 6, 18);
  foamRingGeo.rotateX(Math.PI / 2);
  foamRingGeo.translate(0, 0.22, 0);
  const fallMesh = new THREE.Mesh(fallGeo, waterfallMat);
  fallMesh.position.set(fallX, 0, fallZ);
  const plungePool = new THREE.Mesh(plungeGeo, poolWaterMat);
  plungePool.position.set(fallX, 0, fallZ + 1.5);
  const foamRing = new THREE.Mesh(foamRingGeo, foamMat);
  foamRing.position.set(fallX, 0, fallZ + 1.2);
  group.add(fallMesh, plungePool, foamRing);
  disposableGeos.push(fallGeo, plungeGeo, foamRingGeo);

  // ── 3. AZRAKAR: Twin Pyramids, Stepped Obelisks, Oasis Pool & Desert Palms ──
  const pyramidGeo = new THREE.ConeGeometry(16.5, 19.5, 4);
  pyramidGeo.rotateY(Math.PI / 4);
  pyramidGeo.translate(0, 9.75, 0);
  disposableGeos.push(pyramidGeo);
  const southPyr = new THREE.Mesh(pyramidGeo, sandstoneMat);
  southPyr.position.set(txToX(722), 0, tzToZ(-150));
  const northPyr = new THREE.Mesh(pyramidGeo, darkSandstoneMat);
  northPyr.position.set(txToX(722), 0, tzToZ(-244));
  const capGeo = new THREE.ConeGeometry(2.9, 3.4, 4);
  capGeo.rotateY(Math.PI / 4);
  capGeo.translate(0, 18.0, 0);
  const sCap = new THREE.Mesh(capGeo, goldTrimMat);
  sCap.position.copy(southPyr.position);
  const nCap = new THREE.Mesh(capGeo, goldTrimMat);
  nCap.position.copy(northPyr.position);
  group.add(southPyr, northPyr, sCap, nCap);
  disposableGeos.push(capGeo);

  const obPlinthGeo = new THREE.BoxGeometry(2.6, 1.3, 2.6);
  obPlinthGeo.translate(0, 0.65, 0);
  const obeliskGeo = new THREE.BoxGeometry(1.45, 10.5, 1.45);
  obeliskGeo.translate(0, 6.0, 0);
  const obeliskCapGeo = new THREE.ConeGeometry(1.03, 2.2, 4);
  obeliskCapGeo.rotateY(Math.PI / 4);
  obeliskCapGeo.translate(0, 12.3, 0);
  disposableGeos.push(obPlinthGeo, obeliskGeo, obeliskCapGeo);
  const obelisks: [number, number][] = [
    [txToX(665), tzToZ(-202)],
    [txToX(673), tzToZ(-202)],
    [txToX(665), tzToZ(-194)],
    [txToX(673), tzToZ(-194)],
    [txToX(704), tzToZ(-198)],
    [txToX(708), tzToZ(-198)],
  ];
  const obPlinthInst = new THREE.InstancedMesh(obPlinthGeo, darkSandstoneMat, obelisks.length);
  const obInst = new THREE.InstancedMesh(obeliskGeo, sandstoneMat, obelisks.length);
  const obCapInst = new THREE.InstancedMesh(obeliskCapGeo, goldTrimMat, obelisks.length);
  obelisks.forEach(([x, z], i) => {
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    obPlinthInst.setMatrixAt(i, dummy.matrix);
    obInst.setMatrixAt(i, dummy.matrix);
    obCapInst.setMatrixAt(i, dummy.matrix);
    if (i < 4) flameEntries.push({ x, y: 1.5, z: z + (i < 2 ? 1.6 : -1.6), scale: 0.65 });
  });
  obPlinthInst.computeBoundingSphere();
  obInst.computeBoundingSphere();
  obCapInst.computeBoundingSphere();
  group.add(obPlinthInst, obInst, obCapInst);
  lanternPools.push({ x: txToX(669), y: 0.1, z: tzToZ(-198), radius: 22 });

  // Desert date palms encircling Azrakar oasis
  const palmTrunkGeo = new THREE.CylinderGeometry(0.22, 0.38, 6.2, 6);
  palmTrunkGeo.translate(0, 3.1, 0);
  const palmCrownGeo = new THREE.ConeGeometry(2.6, 1.35, 6);
  palmCrownGeo.rotateX(Math.PI);
  palmCrownGeo.translate(0, 6.2, 0);
  disposableGeos.push(palmTrunkGeo, palmCrownGeo);
  const palmSpots: [number, number][] = [
    [txToX(658), tzToZ(-186)], [txToX(680), tzToZ(-186)],
    [txToX(658), tzToZ(-210)], [txToX(680), tzToZ(-210)],
    [txToX(698), tzToZ(-178)], [txToX(710), tzToZ(-178)],
    [txToX(698), tzToZ(-218)], [txToX(710), tzToZ(-218)],
  ];
  const palmTrunkInst = new THREE.InstancedMesh(palmTrunkGeo, bronzeMat, palmSpots.length);
  const palmCrownInst = new THREE.InstancedMesh(palmCrownGeo, palmLeafMat, palmSpots.length);
  palmSpots.forEach(([x, z], i) => {
    const sc = 0.85 + (i % 3) * 0.14;
    dummy.position.set(x, 0, z);
    dummy.rotation.set((i % 2 === 0 ? 1 : -1) * 0.08, i * 1.2, 0.05);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    palmTrunkInst.setMatrixAt(i, dummy.matrix);
    palmCrownInst.setMatrixAt(i, dummy.matrix);
  });
  palmTrunkInst.computeBoundingSphere();
  palmCrownInst.computeBoundingSphere();
  group.add(palmTrunkInst, palmCrownInst);

  // ── 4. FROSTHAVEN: Snowy Fortress Spires, Glacial Crystals & Snow-Laden Alpine Pines ──
  const keepBaseGeo = new THREE.CylinderGeometry(3.0, 3.4, 2.2, 6);
  keepBaseGeo.translate(0, 1.1, 0);
  const keepSpireGeo = new THREE.ConeGeometry(2.6, 13.5, 6);
  keepSpireGeo.translate(0, 7.6, 0);
  disposableGeos.push(keepBaseGeo, keepSpireGeo);
  const frhSpires: [number, number][] = [
    [txToX(398), tzToZ(-126)],
    [txToX(410), tzToZ(-126)],
    [txToX(372), tzToZ(-126)],
    [txToX(462), tzToZ(-148)],
  ];
  const frhBaseInst = new THREE.InstancedMesh(keepBaseGeo, frostStoneMat, frhSpires.length);
  const frhInst = new THREE.InstancedMesh(keepSpireGeo, frostStoneMat, frhSpires.length);
  frhSpires.forEach(([x, z], i) => {
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, i * 0.5, 0);
    dummy.scale.set(1, i === 3 ? 1.25 : 1, 1);
    dummy.updateMatrix();
    frhBaseInst.setMatrixAt(i, dummy.matrix);
    frhInst.setMatrixAt(i, dummy.matrix);
  });
  frhBaseInst.computeBoundingSphere();
  frhInst.computeBoundingSphere();
  group.add(frhBaseInst, frhInst);

  const iceCrystalGeo = new THREE.OctahedronGeometry(2.1, 0);
  iceCrystalGeo.translate(0, 2.3, 0);
  disposableGeos.push(iceCrystalGeo);
  const iceCoords: [number, number][] = [
    [txToX(390), tzToZ(-112)],
    [txToX(438), tzToZ(-126)],
    [txToX(438), tzToZ(-92)],
    [txToX(462), tzToZ(-138)],
  ];
  const iceInst = new THREE.InstancedMesh(iceCrystalGeo, glacierCrystalMat, iceCoords.length);
  iceCoords.forEach(([x, z], i) => {
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0.12, i * 0.8, 0.08);
    dummy.scale.set(1, 1.85, 1);
    dummy.updateMatrix();
    iceInst.setMatrixAt(i, dummy.matrix);
  });
  iceInst.computeBoundingSphere();
  group.add(iceInst);
  lanternPools.push({ x: txToX(390), y: 0.1, z: tzToZ(-112), radius: 20 });

  // Snow-laden Nordic alpine pines around Frosthaven outskirts
  const pineTrunkGeo = new THREE.CylinderGeometry(0.24, 0.36, 2.0, 6);
  pineTrunkGeo.translate(0, 1.0, 0);
  const pineLowGeo = new THREE.ConeGeometry(2.1, 3.8, 7);
  pineLowGeo.translate(0, 3.1, 0);
  const pineCapGeo = new THREE.ConeGeometry(1.5, 2.9, 7);
  pineCapGeo.translate(0, 5.2, 0);
  disposableGeos.push(pineTrunkGeo, pineLowGeo, pineCapGeo);
  const pineCoords: [number, number][] = [
    [txToX(416), tzToZ(-102)], [txToX(424), tzToZ(-136)],
    [txToX(444), tzToZ(-110)], [txToX(454), tzToZ(-94)],
    [txToX(468), tzToZ(-118)], [txToX(448), tzToZ(-154)],
    [txToX(380), tzToZ(-86)], [txToX(406), tzToZ(-86)],
  ];
  const pineTrunkInst = new THREE.InstancedMesh(pineTrunkGeo, emeraldTrunkMat, pineCoords.length);
  const pineLowInst = new THREE.InstancedMesh(pineLowGeo, snowPineMat, pineCoords.length);
  const pineCapInst = new THREE.InstancedMesh(pineCapGeo, snowCapMat, pineCoords.length);
  pineCoords.forEach(([x, z], i) => {
    const sc = 0.85 + (i % 3) * 0.16;
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, i * 0.7, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    pineTrunkInst.setMatrixAt(i, dummy.matrix);
    pineLowInst.setMatrixAt(i, dummy.matrix);
    pineCapInst.setMatrixAt(i, dummy.matrix);
  });
  pineTrunkInst.computeBoundingSphere();
  pineLowInst.computeBoundingSphere();
  pineCapInst.computeBoundingSphere();
  group.add(pineTrunkInst, pineLowInst, pineCapInst);

  // ── Multi-part sculpted harbor ships moored outside all 5 Premium city piers ──
  const hullGeo = new THREE.BoxGeometry(3.4, 1.5, 8.8);
  hullGeo.translate(0, 0.75, 0);
  const sternGeo = new THREE.BoxGeometry(3.1, 1.9, 2.8);
  sternGeo.translate(0, 2.0, -3.0);
  const bowGeo = new THREE.ConeGeometry(1.7, 3.2, 4);
  bowGeo.rotateX(Math.PI / 2);
  bowGeo.rotateZ(Math.PI / 4);
  bowGeo.translate(0, 1.1, 5.4);
  const bowspritGeo = new THREE.CylinderGeometry(0.09, 0.14, 3.6, 5);
  bowspritGeo.rotateX(Math.PI / 2.6);
  bowspritGeo.translate(0, 2.2, 5.8);
  const mastGeo = new THREE.CylinderGeometry(0.16, 0.23, 9.2, 7);
  mastGeo.translate(0, 4.9, 0);
  const yardGeo = new THREE.CylinderGeometry(0.08, 0.08, 5.4, 6);
  yardGeo.rotateZ(Math.PI / 2);
  yardGeo.translate(0, 7.6, 0.2);
  const sailGeo = new THREE.PlaneGeometry(4.8, 5.0, 2, 2);
  const sPos = sailGeo.attributes.position as THREE.BufferAttribute;
  for (let vi = 0; vi < sPos.count; vi++) {
    const sx = sPos.getX(vi);
    const sy = sPos.getY(vi);
    const billow = (1 - (sx / 2.4) ** 2) * (1 - (sy / 2.5) ** 2) * 0.65;
    sPos.setZ(vi, billow);
  }
  sailGeo.computeVertexNormals();
  sailGeo.translate(0, 5.2, 0.35);
  const lanternGeo = new THREE.OctahedronGeometry(0.32, 0);
  lanternGeo.translate(0, 3.2, -4.2);
  disposableGeos.push(hullGeo, sternGeo, bowGeo, bowspritGeo, mastGeo, yardGeo, sailGeo, lanternGeo);

  const shipSpots: [number, number][] = [
    [txToX(aur.minTx - 6), tzToZ(-226)],
    [txToX(504 - 6), tzToZ(-204)],
    [txToX(630 - 6), tzToZ(-204)],
    [txToX(358 - 6), tzToZ(-118)],
    [txToX(504 - 6), tzToZ(-31)],
  ];
  shipSpots.forEach(([sx, sz]) => {
    const boat = new THREE.Group();
    boat.position.set(sx, 0, sz);
    boat.add(new THREE.Mesh(hullGeo, shipHullMat));
    boat.add(new THREE.Mesh(sternGeo, shipTrimMat));
    boat.add(new THREE.Mesh(bowGeo, shipTrimMat));
    boat.add(new THREE.Mesh(bowspritGeo, shipTrimMat));
    boat.add(new THREE.Mesh(mastGeo, shipTrimMat));
    boat.add(new THREE.Mesh(yardGeo, shipTrimMat));
    boat.add(new THREE.Mesh(sailGeo, sailMat));
    boat.add(new THREE.Mesh(lanternGeo, lanternAmberMat));
    group.add(boat);
  });

  // ── 5. DREADMOOR: Gothic Spires, Iron Streetlamps, Graveyard Obelisks & Deadwood Oaks ──
  const drmBaseGeo = new THREE.CylinderGeometry(2.7, 3.1, 2.4, 6);
  drmBaseGeo.translate(0, 1.2, 0);
  const drmSpireGeo = new THREE.ConeGeometry(2.35, 18, 6);
  drmSpireGeo.translate(0, 10.2, 0);
  const drmGlowGeo = new THREE.OctahedronGeometry(1.15, 0);
  drmGlowGeo.translate(0, 19.6, 0);
  disposableGeos.push(drmBaseGeo, drmSpireGeo, drmGlowGeo);
  const drmSpires: [number, number][] = [
    [txToX(556), tzToZ(-48)],
    [txToX(530), tzToZ(-48)],
    [txToX(628), tzToZ(-82)],
    [txToX(648), tzToZ(-82)],
    [txToX(638), tzToZ(-64)],
    [txToX(648), tzToZ(12)],
    [txToX(658), tzToZ(24)],
  ];
  const drmBaseInst = new THREE.InstancedMesh(drmBaseGeo, gothicStoneMat, drmSpires.length);
  const drmInst = new THREE.InstancedMesh(drmSpireGeo, gothicStoneMat, drmSpires.length);
  const drmGlowInst = new THREE.InstancedMesh(drmGlowGeo, gothicGlowMat, drmSpires.length);
  drmSpires.forEach(([x, z], i) => {
    const sy = i >= 2 && i <= 4 ? 1.25 : 0.95;
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, i * 0.4, 0);
    dummy.scale.set(1, sy, 1);
    dummy.updateMatrix();
    drmBaseInst.setMatrixAt(i, dummy.matrix);
    drmInst.setMatrixAt(i, dummy.matrix);
    drmGlowInst.setMatrixAt(i, dummy.matrix);
    flameEntries.push({ x, y: i >= 2 && i <= 4 ? 23.6 : 18.4, z, scale: 0.78 });
  });
  drmBaseInst.computeBoundingSphere();
  drmInst.computeBoundingSphere();
  drmGlowInst.computeBoundingSphere();
  group.add(drmBaseInst, drmInst, drmGlowInst);
  lanternPools.push({ x: txToX(543), y: 0.1, z: tzToZ(-25), radius: 24 });

  // Gothic iron streetlamps & gnarled deadwood oaks across Dreadmoor streets
  const lampPostGeo = new THREE.CylinderGeometry(0.1, 0.16, 4.2, 6);
  lampPostGeo.translate(0, 2.1, 0);
  const lampOrbGeo = new THREE.SphereGeometry(0.32, 8, 8);
  lampOrbGeo.translate(0, 4.35, 0);
  disposableGeos.push(lampPostGeo, lampOrbGeo);
  const drmLamps: [number, number][] = [
    [txToX(535), tzToZ(-34)], [txToX(551), tzToZ(-34)],
    [txToX(535), tzToZ(-18)], [txToX(551), tzToZ(-18)],
    [txToX(596), tzToZ(-28)], [txToX(616), tzToZ(-28)],
  ];
  const lampPostInst = new THREE.InstancedMesh(lampPostGeo, ironMat, drmLamps.length);
  const lampOrbInst = new THREE.InstancedMesh(lampOrbGeo, gothicGlowMat, drmLamps.length);
  drmLamps.forEach(([x, z], i) => {
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lampPostInst.setMatrixAt(i, dummy.matrix);
    lampOrbInst.setMatrixAt(i, dummy.matrix);
  });
  lampPostInst.computeBoundingSphere();
  lampOrbInst.computeBoundingSphere();
  group.add(lampPostInst, lampOrbInst);

  const deadTrunkGeo = new THREE.CylinderGeometry(0.28, 0.62, 6.4, 6);
  deadTrunkGeo.translate(0, 3.2, 0);
  const deadBranchGeo = new THREE.CylinderGeometry(0.1, 0.24, 3.4, 5);
  deadBranchGeo.rotateZ(0.65);
  deadBranchGeo.translate(1.1, 5.2, 0);
  disposableGeos.push(deadTrunkGeo, deadBranchGeo);
  const deadSpots: [number, number][] = [
    [txToX(580), tzToZ(-56)], [txToX(602), tzToZ(-64)],
    [txToX(588), tzToZ(-6)], [txToX(618), tzToZ(10)],
    [txToX(638), tzToZ(-12)], [txToX(662), tzToZ(-46)],
  ];
  const deadTrunkInst = new THREE.InstancedMesh(deadTrunkGeo, deadwoodMat, deadSpots.length);
  const deadBranchInst = new THREE.InstancedMesh(deadBranchGeo, deadwoodMat, deadSpots.length);
  deadSpots.forEach(([x, z], i) => {
    const sc = 0.85 + (i % 3) * 0.2;
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, i * 1.4, (i % 2 === 0 ? 1 : -1) * 0.06);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    deadTrunkInst.setMatrixAt(i, dummy.matrix);
    deadBranchInst.setMatrixAt(i, dummy.matrix);
  });
  deadTrunkInst.computeBoundingSphere();
  deadBranchInst.computeBoundingSphere();
  group.add(deadTrunkInst, deadBranchInst);

  return { group, flameEntries, lanternPools, disposableGeos, disposableMats };
}
