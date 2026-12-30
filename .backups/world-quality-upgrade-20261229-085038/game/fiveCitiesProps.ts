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
 * Procedural 3D architecture, landmarks, monuments, and biome props for all
 * Five Premium Cities (Aurelion, Sylvaris, Azrakar, Frosthaven, Dreadmoor).
 * Uses InstancedMesh and low-draw-call PBR materials so software WebGL & mobile stay smooth.
 */
export function buildFiveCitiesProps(_quality: GraphicsQuality): FiveCitiesPropBundle {
  const group = new THREE.Group();
  group.name = 'fiveCities_surfaceProps';

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const flameEntries: { x: number; y: number; z: number; scale: number }[] = [];
  const lanternPools: { x: number; y: number; z: number; radius: number }[] = [];
  const dummy = new THREE.Object3D();

  // Shared biome PBR materials
  const marbleMat = new THREE.MeshStandardMaterial({ color: 0xf4eee1, roughness: 0.42, metalness: 0.08 });
  const goldTrimMat = new THREE.MeshStandardMaterial({ color: 0xeab308, emissive: 0x78350f, emissiveIntensity: 0.25, roughness: 0.24, metalness: 0.85 });
  const emeraldTrunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3222, roughness: 0.9, metalness: 0.04 });
  const emeraldLeafMat = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x064e3b, emissiveIntensity: 0.22, roughness: 0.65, metalness: 0.06 });
  const waterfallMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.45, roughness: 0.14, transparent: true, opacity: 0.82 });
  const sandstoneMat = new THREE.MeshStandardMaterial({ color: 0xd6a564, roughness: 0.84, metalness: 0.06 });
  const darkSandstoneMat = new THREE.MeshStandardMaterial({ color: 0x9c6633, roughness: 0.88, metalness: 0.08 });
  const frostStoneMat = new THREE.MeshStandardMaterial({ color: 0xe2eef8, roughness: 0.48, metalness: 0.15 });
  const glacierCrystalMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0369a1, emissiveIntensity: 0.85, roughness: 0.18, metalness: 0.28, transparent: true, opacity: 0.88 });
  const gothicStoneMat = new THREE.MeshStandardMaterial({ color: 0x2c2838, roughness: 0.86, metalness: 0.18 });
  const gothicGlowMat = new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x7e22ce, emissiveIntensity: 1.2, roughness: 0.2 });
  const shipHullMat = new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.86, metalness: 0.06 });
  const sailMat = new THREE.MeshStandardMaterial({ color: 0xf1ece1, roughness: 0.72, side: THREE.DoubleSide });
  disposableMats.push(
    marbleMat, goldTrimMat, emeraldTrunkMat, emeraldLeafMat, waterfallMat,
    sandstoneMat, darkSandstoneMat, frostStoneMat, glacierCrystalMat,
    gothicStoneMat, gothicGlowMat, shipHullMat, sailMat
  );

  // ── 1. AURELION: Grand Marble Royal Castle Towers, Gold Domes, Banners & Fountain ──
  const aur = FIVE_CITIES_BOUNDS_BY_ID.aurelion;
  const towerGeo = new THREE.CylinderGeometry(2.1, 2.5, 11.5, 8);
  towerGeo.translate(0, 5.75, 0);
  const domeGeo = new THREE.SphereGeometry(2.35, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  domeGeo.translate(0, 11.2, 0);
  const finialGeo = new THREE.ConeGeometry(0.45, 2.8, 6);
  finialGeo.translate(0, 14.3, 0);
  disposableGeos.push(towerGeo, domeGeo, finialGeo);

  const aurTowers: [number, number][] = [
    [txToX(398), tzToZ(-239)],
    [txToX(414), tzToZ(-239)],
    [txToX(398), tzToZ(-226)],
    [txToX(414), tzToZ(-226)],
    [txToX(372), tzToZ(-239)],
    [txToX(372), tzToZ(-201)],
  ];
  const aurTowerInst = new THREE.InstancedMesh(towerGeo, marbleMat, aurTowers.length);
  const aurDomeInst = new THREE.InstancedMesh(domeGeo, goldTrimMat, aurTowers.length);
  const aurFinialInst = new THREE.InstancedMesh(finialGeo, goldTrimMat, aurTowers.length);
  aurTowers.forEach(([x, z], i) => {
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, i < 4 ? 1.2 : 0.85, 1);
    dummy.updateMatrix();
    aurTowerInst.setMatrixAt(i, dummy.matrix);
    aurDomeInst.setMatrixAt(i, dummy.matrix);
    aurFinialInst.setMatrixAt(i, dummy.matrix);
    flameEntries.push({ x, y: i < 4 ? 17.5 : 12.6, z, scale: 0.7 });
  });
  group.add(aurTowerInst, aurDomeInst, aurFinialInst);

  // Aurelion central marble plaza monument
  const aurCx = txToX(393);
  const aurCz = tzToZ(-220);
  lanternPools.push({ x: aurCx, y: 0.1, z: aurCz, radius: 18 });
  const fountainBaseGeo = new THREE.CylinderGeometry(3.4, 3.8, 0.9, 12);
  fountainBaseGeo.translate(0, 0.45, 0);
  const aurFountain = new THREE.Mesh(fountainBaseGeo, marbleMat);
  aurFountain.position.set(aurCx, 0, aurCz);
  const aurSpireGeo = new THREE.ConeGeometry(0.95, 5.2, 6);
  aurSpireGeo.translate(0, 3.2, 0);
  const aurSpire = new THREE.Mesh(aurSpireGeo, goldTrimMat);
  aurSpire.position.set(aurCx, 0, aurCz);
  group.add(aurFountain, aurSpire);
  disposableGeos.push(fountainBaseGeo, aurSpireGeo);

  // ── 2. SYLVARIS: Giant Living Worldtrees, Canopy Treehouses & Emerald Waterfalls ──
  const sylTrunkGeo = new THREE.CylinderGeometry(1.4, 2.3, 14, 8);
  sylTrunkGeo.translate(0, 7, 0);
  const sylCanopyGeo = new THREE.DodecahedronGeometry(5.6, 1);
  sylCanopyGeo.translate(0, 14.5, 0);
  disposableGeos.push(sylTrunkGeo, sylCanopyGeo);
  const sylTrees: [number, number, number][] = [
    [txToX(543), tzToZ(-198), 1.35],
    [txToX(556), tzToZ(-212), 1.2],
    [txToX(530), tzToZ(-212), 1.1],
    [txToX(588), tzToZ(-168), 1.15],
    [txToX(602), tzToZ(-206), 1.25],
    [txToX(596), tzToZ(-244), 1.05],
  ];
  const sylTrunkInst = new THREE.InstancedMesh(sylTrunkGeo, emeraldTrunkMat, sylTrees.length);
  const sylLeafInst = new THREE.InstancedMesh(sylCanopyGeo, emeraldLeafMat, sylTrees.length);
  sylTrees.forEach(([x, z, sc], i) => {
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, i * 0.9, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    sylTrunkInst.setMatrixAt(i, dummy.matrix);
    sylLeafInst.setMatrixAt(i, dummy.matrix);
  });
  group.add(sylTrunkInst, sylLeafInst);
  lanternPools.push({ x: txToX(543), y: 0.1, z: tzToZ(-198), radius: 20 });

  // Emerald waterfall ribbon pouring across the river gorge
  const fallGeo = new THREE.BoxGeometry(5.5, 9.5, 0.7);
  fallGeo.translate(0, 4.75, 0);
  const fallMesh = new THREE.Mesh(fallGeo, waterfallMat);
  fallMesh.position.set(txToX(575), 0, tzToZ(-228));
  group.add(fallMesh);
  disposableGeos.push(fallGeo);

  // ── 3. AZRAKAR: Twin Pyramids, Giant Obelisks & Sun Temple Gate ──
  const pyramidGeo = new THREE.ConeGeometry(16.5, 19, 4);
  pyramidGeo.rotateY(Math.PI / 4);
  pyramidGeo.translate(0, 9.5, 0);
  disposableGeos.push(pyramidGeo);
  const southPyr = new THREE.Mesh(pyramidGeo, sandstoneMat);
  southPyr.position.set(txToX(722), 0, tzToZ(-150));
  const northPyr = new THREE.Mesh(pyramidGeo, darkSandstoneMat);
  northPyr.position.set(txToX(722), 0, tzToZ(-244));
  const capGeo = new THREE.ConeGeometry(2.8, 3.2, 4);
  capGeo.rotateY(Math.PI / 4);
  capGeo.translate(0, 17.6, 0);
  const sCap = new THREE.Mesh(capGeo, goldTrimMat);
  sCap.position.copy(southPyr.position);
  const nCap = new THREE.Mesh(capGeo, goldTrimMat);
  nCap.position.copy(northPyr.position);
  group.add(southPyr, northPyr, sCap, nCap);
  disposableGeos.push(capGeo);

  const obeliskGeo = new THREE.BoxGeometry(1.5, 10.5, 1.5);
  obeliskGeo.translate(0, 5.25, 0);
  const obeliskCapGeo = new THREE.ConeGeometry(1.06, 2.2, 4);
  obeliskCapGeo.rotateY(Math.PI / 4);
  obeliskCapGeo.translate(0, 11.6, 0);
  disposableGeos.push(obeliskGeo, obeliskCapGeo);
  const obelisks: [number, number][] = [
    [txToX(665), tzToZ(-202)],
    [txToX(673), tzToZ(-202)],
    [txToX(665), tzToZ(-194)],
    [txToX(673), tzToZ(-194)],
    [txToX(704), tzToZ(-198)],
    [txToX(708), tzToZ(-198)],
  ];
  const obInst = new THREE.InstancedMesh(obeliskGeo, sandstoneMat, obelisks.length);
  const obCapInst = new THREE.InstancedMesh(obeliskCapGeo, goldTrimMat, obelisks.length);
  obelisks.forEach(([x, z], i) => {
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    obInst.setMatrixAt(i, dummy.matrix);
    obCapInst.setMatrixAt(i, dummy.matrix);
  });
  group.add(obInst, obCapInst);
  lanternPools.push({ x: txToX(669), y: 0.1, z: tzToZ(-198), radius: 20 });

  // ── 4. FROSTHAVEN: Snowy Fortress Spires, Glacial Crystals & Frozen Harbor Ships ──
  const keepSpireGeo = new THREE.ConeGeometry(2.6, 13.5, 6);
  keepSpireGeo.translate(0, 6.75, 0);
  disposableGeos.push(keepSpireGeo);
  const frhSpires: [number, number][] = [
    [txToX(398), tzToZ(-126)],
    [txToX(410), tzToZ(-126)],
    [txToX(372), tzToZ(-126)],
    [txToX(462), tzToZ(-148)],
  ];
  const frhInst = new THREE.InstancedMesh(keepSpireGeo, frostStoneMat, frhSpires.length);
  frhSpires.forEach(([x, z], i) => {
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, i * 0.5, 0);
    dummy.scale.set(1, i === 3 ? 1.25 : 1, 1);
    dummy.updateMatrix();
    frhInst.setMatrixAt(i, dummy.matrix);
  });
  group.add(frhInst);

  const iceCrystalGeo = new THREE.OctahedronGeometry(2.1, 0);
  iceCrystalGeo.translate(0, 2.2, 0);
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
    dummy.rotation.set(0.1, i * 0.8, 0);
    dummy.scale.set(1, 1.8, 1);
    dummy.updateMatrix();
    iceInst.setMatrixAt(i, dummy.matrix);
  });
  group.add(iceInst);
  lanternPools.push({ x: txToX(390), y: 0.1, z: tzToZ(-112), radius: 18 });

  // Moored Nordic longships outside all 5 harbors (visual continuity!)
  const hullGeo = new THREE.BoxGeometry(3.2, 1.4, 8.8);
  hullGeo.translate(0, 0.7, 0);
  const mastGeo = new THREE.CylinderGeometry(0.18, 0.22, 8.2, 6);
  mastGeo.translate(0, 4.4, 0);
  const sailGeo = new THREE.PlaneGeometry(4.6, 5.2);
  sailGeo.translate(0, 5.4, 0);
  disposableGeos.push(hullGeo, mastGeo, sailGeo);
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
    boat.add(new THREE.Mesh(mastGeo, shipHullMat));
    const s = new THREE.Mesh(sailGeo, sailMat);
    s.rotation.y = Math.PI / 2;
    boat.add(s);
    group.add(boat);
  });

  // ── 5. DREADMOOR: Gothic Spires, Cursed Cathedral Rose Beacon & Ruined Arches ──
  const drmSpireGeo = new THREE.ConeGeometry(2.4, 18, 6);
  drmSpireGeo.translate(0, 9, 0);
  const drmGlowGeo = new THREE.OctahedronGeometry(1.15, 0);
  drmGlowGeo.translate(0, 18.6, 0);
  disposableGeos.push(drmSpireGeo, drmGlowGeo);
  const drmSpires: [number, number][] = [
    [txToX(556), tzToZ(-48)],
    [txToX(530), tzToZ(-48)],
    [txToX(628), tzToZ(-82)],
    [txToX(648), tzToZ(-82)],
    [txToX(638), tzToZ(-64)],
    [txToX(648), tzToZ(12)],
    [txToX(658), tzToZ(24)],
  ];
  const drmInst = new THREE.InstancedMesh(drmSpireGeo, gothicStoneMat, drmSpires.length);
  const drmGlowInst = new THREE.InstancedMesh(drmGlowGeo, gothicGlowMat, drmSpires.length);
  drmSpires.forEach(([x, z], i) => {
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, i * 0.4, 0);
    dummy.scale.set(1, i >= 2 && i <= 4 ? 1.25 : 0.95, 1);
    dummy.updateMatrix();
    drmInst.setMatrixAt(i, dummy.matrix);
    drmGlowInst.setMatrixAt(i, dummy.matrix);
    flameEntries.push({ x, y: i >= 2 && i <= 4 ? 22.8 : 17.6, z, scale: 0.75 });
  });
  group.add(drmInst, drmGlowInst);
  lanternPools.push({ x: txToX(543), y: 0.1, z: tzToZ(-25), radius: 22 });

  return { group, flameEntries, lanternPools, disposableGeos, disposableMats };
}
