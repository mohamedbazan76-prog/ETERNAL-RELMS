import * as THREE from 'three';
import type { ProceduralMaterialLibrary } from './materials';
import type { RealisticRigRefs } from './realisticMonstersBatch1';
import { getRealisticMonsterMaterialPack } from './realisticMonsterTextures';

export const REALISTIC_BATCH_10_IDS = [
  'subterranean_mirage_djinn',
  'anubis_guard',
  'sand_wraith',
  'vault_crossbow_construct',
  'sun_priestess',
  'hieroglyph_spellguard',
  'obsidian_scarab_elite',
  'royal_mummy_elite',
  'sphinx_guardian_elite',
] as const;

export type RealisticBatch10Id = (typeof REALISTIC_BATCH_10_IDS)[number];

export function isRealisticBatch10MonsterId(id: string): id is RealisticBatch10Id {
  return (REALISTIC_BATCH_10_IDS as readonly string[]).includes(id);
}

function addChainLinkStrip(
  parent: THREE.Object3D,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  links: number,
  tiltZ = 0.08
): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.z = tiltZ;
  const linkGeo = new THREE.TorusGeometry(0.055, 0.015, 5, 8);
  for (let i = 0; i < links; i++) {
    const link = new THREE.Mesh(linkGeo, mat);
    link.position.y = -i * 0.075;
    link.rotation.y = i % 2 === 0 ? 0 : Math.PI * 0.5;
    g.add(link);
  }
  parent.add(g);
}

function addScarStreak(
  parent: THREE.Object3D,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  len: number,
  rotZ: number,
  rotY = 0
): void {
  const geo = new THREE.BoxGeometry(0.028, len, 0.022);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(0, rotY, rotZ);
  parent.add(mesh);
}

/**
 * Purely additive realism pass for final Batch 10 (9 high-tier Egypt monsters & elites, completing 100% of MONSTER_TEMPLATES).
 * Preserves stats, HP, damage, XP, loot, spawns, hitboxes, saves, and "classic" models 100% untouched.
 */
export function applyRealisticMonsterBatch10Upgrade(
  monsterId: string,
  refs: RealisticRigRefs,
  libs: ProceduralMaterialLibrary,
  detailLevel: 1 | 2 | 3
): THREE.Object3D[] {
  if (!isRealisticBatch10MonsterId(monsterId)) return [];
  const p = getRealisticMonsterMaterialPack(libs);
  const animatedExtras: THREE.Object3D[] = [];
  const torso = refs.torso ?? refs.body;
  const head = refs.head ?? refs.body;

  if (monsterId === 'subterranean_mirage_djinn') {
    // Rotating astral mirage halo, lapis/gold djinn pauldrons, bound shackle chains, spectral sash & solar eyes
    const djinnHalo = new THREE.Group();
    djinnHalo.position.set(0, 0.2, 0);
    djinnHalo.name = 'realisticBossHalo';
    djinnHalo.userData.spinSpeed = 0.78;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.032, 6, 18), p.gildedBronzeMat);
    ring.rotation.x = Math.PI * 0.42;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), p.aetherBlueGlowMat);
      gem.position.set(Math.cos(a) * 0.64, 0, Math.sin(a) * 0.64);
      djinnHalo.add(gem);
    }
    djinnHalo.add(ring);
    torso.add(djinnHalo);
    animatedExtras.push(djinnHalo);

    const pL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.28), p.lapisEnamelMat);
    pL.position.set(-0.5, 0.36, 0);
    pL.rotation.z = 0.32;
    const pR = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.28), p.gildedBronzeMat);
    pR.position.set(0.5, 0.36, 0);
    pR.rotation.z = -0.32;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), p.aetherBlueGlowMat);
    core.position.set(0, 0.16, 0.27);
    torso.add(pL, pR, core);

    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, -0.24, 0.16, 0.25, 3, -0.14);
      addChainLinkStrip(torso, p.darkChainMat, 0.24, 0.16, 0.25, 3, 0.14);
      const sash = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.94), p.spectralMistMat);
      sash.position.set(0, 0.04, -0.32);
      sash.rotation.x = 0.2;
      sash.name = 'realisticCloth';
      torso.add(sash);
      animatedExtras.push(sash);
    }

    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.046, 6, 5), p.solarGoldGlowMat);
    eL.position.set(-0.1, 0.07, 0.25);
    const eR = new THREE.Mesh(new THREE.SphereGeometry(0.046, 6, 5), p.solarGoldGlowMat);
    eR.position.set(0.1, 0.07, 0.25);
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'anubis_guard') {
    // Regal lapis & gilded bronze collar pectoral, sentinel pauldrons, crimson royal cape & sky-blue jackal eyes
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.06, 6, 14), p.gildedBronzeMat);
    collar.rotation.x = Math.PI * 0.45;
    collar.position.set(0, 0.34, 0.04);
    const lapisPlate = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.08), p.lapisEnamelMat);
    lapisPlate.position.set(0, 0.18, 0.26);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), p.aetherBlueGlowMat);
    gem.position.set(0, 0.18, 0.31);
    torso.add(collar, lapisPlate, gem);

    if (detailLevel >= 2) {
      const cloak = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.92), p.crimsonVelvetMat);
      cloak.position.set(0, 0.04, -0.31);
      cloak.rotation.x = 0.2;
      cloak.name = 'realisticCloth';
      torso.add(cloak);
      animatedExtras.push(cloak);
    }

    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.044, 6, 5), p.aetherBlueGlowMat);
    eL.position.set(-0.105, 0.07, 0.25);
    const eR = new THREE.Mesh(new THREE.SphereGeometry(0.044, 6, 5), p.aetherBlueGlowMat);
    eR.position.set(0.105, 0.07, 0.25);
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'sand_wraith') {
    // Exposed bone ribcage hovering above gilded seal, bound curse chains, spectral shroud & teal eyes
    const ribGeo = new THREE.TorusGeometry(0.22, 0.022, 5, 10, Math.PI * 1.12);
    for (let i = 0; i < 3; i++) {
      const rib = new THREE.Mesh(ribGeo, p.agedBoneMat);
      rib.position.set(0, 0.16 - i * 0.1, 0.05);
      rib.rotation.x = Math.PI * 0.5;
      rib.rotation.z = Math.PI * 0.94;
      torso.add(rib);
    }
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), p.cyanSoulGlowMat);
    core.position.set(0, 0.12, 0.24);
    torso.add(core);

    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, -0.22, 0.16, 0.23, 3, -0.14);
      const shroud = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.92), p.spectralMistMat);
      shroud.position.set(0, 0.04, -0.31);
      shroud.rotation.x = 0.2;
      shroud.name = 'realisticCloth';
      torso.add(shroud);
      animatedExtras.push(shroud);
    }

    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.044, 6, 5), p.cyanSoulGlowMat);
    eL.position.set(-0.095, 0.06, 0.23);
    const eR = new THREE.Mesh(new THREE.SphereGeometry(0.044, 6, 5), p.cyanSoulGlowMat);
    eR.position.set(0.095, 0.06, 0.23);
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'vault_crossbow_construct') {
    // Rotating bronze chronometer gear halo, riveted shoulder plates, sun crystal chest core & solar visor eyes
    const gearHalo = new THREE.Group();
    gearHalo.position.set(0, 0.18, 0);
    gearHalo.name = 'realisticBossHalo';
    gearHalo.userData.spinSpeed = 0.55;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.032, 6, 18), p.gildedBronzeMat);
    ring.rotation.x = Math.PI * 0.44;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const tooth = new THREE.Mesh(new THREE.OctahedronGeometry(0.072, 0), p.solarGoldGlowMat);
      tooth.position.set(Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62);
      gearHalo.add(tooth);
    }
    gearHalo.add(ring);
    torso.add(gearHalo);
    animatedExtras.push(gearHalo);

    const pGeo = new THREE.BoxGeometry(0.32, 0.16, 0.28);
    const pL = new THREE.Mesh(pGeo, p.gildedBronzeMat);
    pL.position.set(-0.52, 0.36, 0);
    const pR = new THREE.Mesh(pGeo, p.gildedBronzeMat);
    pR.position.set(0.52, 0.36, 0);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), p.solarGoldGlowMat);
    core.position.set(0, 0.16, 0.28);
    torso.add(pL, pR, core);

    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.048, 6, 5), p.solarGoldGlowMat);
    eL.position.set(-0.11, 0.08, 0.27);
    const eR = new THREE.Mesh(new THREE.SphereGeometry(0.048, 6, 5), p.solarGoldGlowMat);
    eR.position.set(0.11, 0.08, 0.27);
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'sun_priestess') {
    // Rotating solar oracle halo, gilded & lapis pectoral collar, royal crimson mantle & solar amber eyes
    const sunHalo = new THREE.Group();
    sunHalo.position.set(0, 0.22, -0.06);
    sunHalo.name = 'realisticBossHalo';
    sunHalo.userData.spinSpeed = 0.6;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.028, 6, 18), p.gildedBronzeMat);
    ring.rotation.x = Math.PI * 0.48;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), p.solarGoldGlowMat);
      orb.position.set(Math.cos(a) * 0.56, 0, Math.sin(a) * 0.56);
      sunHalo.add(orb);
    }
    sunHalo.add(ring);
    torso.add(sunHalo);
    animatedExtras.push(sunHalo);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.055, 6, 14), p.gildedBronzeMat);
    collar.rotation.x = Math.PI * 0.46;
    collar.position.set(0, 0.34, 0.04);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), p.lapisEnamelMat);
    gem.position.set(0, 0.18, 0.26);
    torso.add(collar, gem);

    if (detailLevel >= 2) {
      const cloak = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.94), p.crimsonVelvetMat);
      cloak.position.set(0, 0.04, -0.32);
      cloak.rotation.x = 0.2;
      cloak.name = 'realisticCloth';
      torso.add(cloak);
      animatedExtras.push(cloak);
    }

    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.044, 6, 5), p.solarGoldGlowMat);
    eL.position.set(-0.095, 0.06, 0.24);
    const eR = new THREE.Mesh(new THREE.SphereGeometry(0.044, 6, 5), p.solarGoldGlowMat);
    eR.position.set(0.095, 0.06, 0.24);
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'hieroglyph_spellguard') {
    // Spinning lapis-and-gold hieroglyph ring, arcane chest matrix, shoulder trim, royal cape & electric blue eyes
    const glyphHalo = new THREE.Group();
    glyphHalo.position.set(0, 0.18, 0);
    glyphHalo.name = 'realisticBossHalo';
    glyphHalo.userData.spinSpeed = 0.68;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.028, 6, 18), p.lapisEnamelMat);
    ring.rotation.x = Math.PI * 0.44;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const rune = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), p.aetherBlueGlowMat);
      rune.position.set(Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6);
      glyphHalo.add(rune);
    }
    glyphHalo.add(ring);
    torso.add(glyphHalo);
    animatedExtras.push(glyphHalo);

    const chestMatrix = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), p.aetherBlueGlowMat);
    chestMatrix.position.set(0, 0.18, 0.28);
    const pauldronGeo = new THREE.BoxGeometry(0.28, 0.14, 0.26);
    const pL = new THREE.Mesh(pauldronGeo, p.lapisEnamelMat);
    pL.position.set(-0.48, 0.35, 0);
    pL.rotation.z = 0.28;
    const pR = new THREE.Mesh(pauldronGeo, p.gildedBronzeMat);
    pR.position.set(0.48, 0.35, 0);
    pR.rotation.z = -0.28;
    torso.add(chestMatrix, pL, pR);

    if (detailLevel >= 2) {
      const cloak = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.92), p.crimsonVelvetMat);
      cloak.position.set(0, 0.04, -0.32);
      cloak.rotation.x = 0.2;
      cloak.name = 'realisticCloth';
      torso.add(cloak);
      animatedExtras.push(cloak);
    }

    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.046, 6, 5), p.aetherBlueGlowMat);
    eL.position.set(-0.105, 0.07, 0.25);
    const eR = new THREE.Mesh(new THREE.SphereGeometry(0.046, 6, 5), p.aetherBlueGlowMat);
    eR.position.set(0.105, 0.07, 0.25);
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'obsidian_scarab_elite') {
    // Elite magma-cracked obsidian elytra plates, ember aura ring, serrated ivory mandibles & crimson glare eyes
    const plateGeo = new THREE.BoxGeometry(0.3, 0.13, 0.96);
    const elL = new THREE.Mesh(plateGeo, p.obsidianCrackMat);
    elL.position.set(-0.23, 0.34, -0.04);
    elL.rotation.z = 0.26;
    const elR = new THREE.Mesh(plateGeo, p.gildedBronzeMat);
    elR.position.set(0.23, 0.32, -0.04);
    elR.rotation.z = -0.24;
    const crownGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), p.crimsonGlowMat);
    crownGem.position.set(0, 0.45, 0.16);
    torso.add(elL, elR, crownGem);

    const auraRing = new THREE.Mesh(new THREE.RingGeometry(0.82, 1.12, 20), p.emberAuraMat);
    auraRing.rotation.x = -Math.PI * 0.5;
    auraRing.position.y = 0.04;
    auraRing.name = 'realisticBossAura';
    refs.body.add(auraRing);
    animatedExtras.push(auraRing);

    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.056, 6, 5), p.crimsonGlowMat);
      eye.position.set(sx * 0.16, 0.08, 0.17);
      const mand = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.34, 4), p.fangIvoryMat);
      mand.position.set(sx * 0.16, -0.04, 0.32);
      mand.rotation.x = Math.PI * 0.5;
      mand.rotation.z = -sx * 0.24;
      head.add(eye, mand);
    }
    return animatedExtras;
  }

  if (monsterId === 'royal_mummy_elite') {
    // Elite sarcophagus guardian: gilded pharaonic collar & lapis pauldrons over exposed ribs, tomb chains, shroud & gold aura
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.06, 6, 14), p.gildedBronzeMat);
    collar.rotation.x = Math.PI * 0.45;
    collar.position.set(0, 0.34, 0.04);
    const ribGeo = new THREE.TorusGeometry(0.22, 0.022, 5, 10, Math.PI * 1.12);
    for (let i = 0; i < 3; i++) {
      const rib = new THREE.Mesh(ribGeo, p.agedBoneMat);
      rib.position.set(0, 0.16 - i * 0.1, 0.05);
      rib.rotation.x = Math.PI * 0.5;
      rib.rotation.z = Math.PI * 0.94;
      torso.add(rib);
    }
    const pGeo = new THREE.BoxGeometry(0.28, 0.14, 0.26);
    const pL = new THREE.Mesh(pGeo, p.lapisEnamelMat);
    pL.position.set(-0.46, 0.35, 0);
    pL.rotation.z = 0.28;
    const pR = new THREE.Mesh(pGeo, p.gildedBronzeMat);
    pR.position.set(0.46, 0.35, 0);
    pR.rotation.z = -0.28;
    torso.add(collar, pL, pR);

    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, -0.24, 0.16, 0.24, 3, -0.14);
      const bandage = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.94), p.frayedLinenMat);
      bandage.position.set(0, 0.04, -0.32);
      bandage.rotation.x = 0.2;
      bandage.name = 'realisticCloth';
      torso.add(bandage);
      animatedExtras.push(bandage);
    }

    const auraRing = new THREE.Mesh(new THREE.RingGeometry(0.66, 0.92, 18), p.solarHaloMat);
    auraRing.rotation.x = -Math.PI * 0.5;
    auraRing.position.y = 0.04;
    auraRing.name = 'realisticBossAura';
    refs.body.add(auraRing);
    animatedExtras.push(auraRing);

    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.046, 6, 5), p.solarGoldGlowMat);
    eL.position.set(-0.1, 0.06, 0.24);
    const eR = new THREE.Mesh(new THREE.SphereGeometry(0.046, 6, 5), p.solarGoldGlowMat);
    eR.position.set(0.1, 0.06, 0.24);
    head.add(eL, eR);
    return animatedExtras;
  }

  // sphinx_guardian_elite — colossal elite desert sphinx with spinning solar crown halo, golden wing struts, lapis pectoral & ground aura
  const sphinxHalo = new THREE.Group();
  sphinxHalo.position.set(0, 0.62, 0.42);
  sphinxHalo.name = 'realisticBossHalo';
  sphinxHalo.userData.spinSpeed = 0.52;
  const sunRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.036, 6, 20), p.gildedBronzeMat);
  sunRing.rotation.x = Math.PI * 0.48;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), p.solarGoldGlowMat);
    gem.position.set(Math.cos(a) * 0.72, 0, Math.sin(a) * 0.72);
    sphinxHalo.add(gem);
  }
  sphinxHalo.add(sunRing);
  torso.add(sphinxHalo);
  animatedExtras.push(sphinxHalo);

  const lapisBadge = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), p.lapisEnamelMat);
  lapisBadge.position.set(0, 0.38, 0.78);
  torso.add(lapisBadge);
  for (let i = 0; i < 4; i++) {
    const ridge = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.26, 4), p.gildedBronzeMat);
    ridge.position.set(0, 0.44 - i * 0.06, 0.24 - i * 0.24);
    ridge.rotation.x = -0.45;
    torso.add(ridge);
  }
  addScarStreak(torso, p.driedWoundMat, 0.42, 0.08, -0.05, 0.42, 0.42, Math.PI * 0.5);
  addScarStreak(torso, p.driedWoundMat, -0.42, 0.08, -0.05, 0.42, -0.42, Math.PI * 0.5);

  if (refs.wings) {
    const strutGeo = new THREE.BoxGeometry(0.9, 0.075, 0.08);
    const sL = new THREE.Mesh(strutGeo, p.lapisEnamelMat);
    sL.position.set(-0.48, 0.2, 0);
    const sR = new THREE.Mesh(strutGeo, p.lapisEnamelMat);
    sR.position.set(0.48, 0.2, 0);
    refs.wings[0].add(sL);
    refs.wings[1].add(sR);
  }

  const auraRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.32, 22), p.solarHaloMat);
  auraRing.rotation.x = -Math.PI * 0.5;
  auraRing.position.y = 0.04;
  auraRing.name = 'realisticBossAura';
  refs.body.add(auraRing);
  animatedExtras.push(auraRing);

  const eL = new THREE.Mesh(new THREE.SphereGeometry(0.058, 6, 5), p.solarGoldGlowMat);
  eL.position.set(-0.12, 0.06, 0.23);
  const eR = new THREE.Mesh(new THREE.SphereGeometry(0.058, 6, 5), p.solarGoldGlowMat);
  eR.position.set(0.12, 0.06, 0.23);
  head.add(eL, eR);
  return animatedExtras;
}
