import * as THREE from 'three';
import type { ProceduralMaterialLibrary } from './materials';
import type { RealisticRigRefs } from './realisticMonstersBatch1';
import { getRealisticMonsterMaterialPack } from './realisticMonsterTextures';

export const REALISTIC_BATCH_7_IDS = [
  'ironforge_orc_cleaver',
  'labyrinth_horn_lancer',
  'brine_golem',
  'mirror_pool_arcanist',
  'brimstone_pyromancer',
  'abyssal_mermidon',
  'dread_executioner',
  'nile_reed_stalker',
  'canyon_sling_raider',
  'sunback_hyena',
] as const;

export type RealisticBatch7Id = (typeof REALISTIC_BATCH_7_IDS)[number];

export function isRealisticBatch7MonsterId(id: string): id is RealisticBatch7Id {
  return (REALISTIC_BATCH_7_IDS as readonly string[]).includes(id);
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
 * Purely additive realism pass for Batch 7 (10 monsters: heavy dungeon brutes, elemental golems/casters, and Egypt canyon/river/hyena hunters).
 * Preserves stats, HP, damage, XP, loot, spawns, hitboxes, saves, and "classic" models 100% untouched.
 */
export function applyRealisticMonsterBatch7Upgrade(
  monsterId: string,
  refs: RealisticRigRefs,
  libs: ProceduralMaterialLibrary,
  detailLevel: 1 | 2 | 3
): THREE.Object3D[] {
  if (!isRealisticBatch7MonsterId(monsterId)) return [];
  const p = getRealisticMonsterMaterialPack(libs);
  const animatedExtras: THREE.Object3D[] = [];
  const torso = refs.torso ?? refs.body;
  const head = refs.head ?? refs.body;

  if (monsterId === 'ironforge_orc_cleaver') {
    // Slag-forged spiked iron pauldrons + glowing furnace chest grate + hanging forge chains + war banner + broken tusk
    const pauldronGeo = new THREE.BoxGeometry(0.32, 0.16, 0.3);
    const pL = new THREE.Mesh(pauldronGeo, p.rustedIronMat);
    pL.position.set(-0.54, 0.36, 0);
    pL.rotation.z = 0.28;
    const pR = new THREE.Mesh(pauldronGeo, p.rustedIronMat);
    pR.position.set(0.54, 0.34, 0);
    pR.rotation.z = -0.25;
    const spikeGeo = new THREE.ConeGeometry(0.06, 0.28, 5);
    const spL = new THREE.Mesh(spikeGeo, p.rustedIronMat);
    spL.position.set(-0.62, 0.48, 0.02);
    spL.rotation.z = 0.52;
    const spR = new THREE.Mesh(spikeGeo, p.obsidianCrackMat);
    spR.position.set(0.62, 0.44, 0.02);
    spR.scale.y = 0.72; // chipped asymmetric iron spike
    spR.rotation.z = -0.48;
    const grate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.07), p.obsidianCrackMat);
    grate.position.set(0, 0.12, 0.27);
    torso.add(pL, pR, spL, spR, grate);
    addScarStreak(torso, p.driedWoundMat, -0.14, 0.18, 0.29, 0.34, -0.52);

    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, 0.28, 0.14, 0.25, 3, 0.14);
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.92), p.tornBannerMat);
      banner.position.set(0, 0.05, -0.32);
      banner.rotation.x = 0.18;
      banner.name = 'realisticCloth';
      torso.add(banner);
      animatedExtras.push(banner);
    }

    const eyeGeo = new THREE.SphereGeometry(0.044, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.crimsonGlowMat);
    eL.position.set(-0.11, 0.07, 0.26);
    const eR = new THREE.Mesh(eyeGeo, p.crimsonGlowMat);
    eR.position.set(0.11, 0.07, 0.26);
    const tuskGeo = new THREE.ConeGeometry(0.036, 0.2, 5);
    const tL = new THREE.Mesh(tuskGeo, p.fangIvoryMat);
    tL.position.set(-0.11, -0.05, 0.27);
    tL.rotation.x = -0.42;
    const tR = new THREE.Mesh(tuskGeo, p.yellowToothMat);
    tR.position.set(0.11, -0.07, 0.26);
    tR.scale.y = 0.58; // snapped right tusk
    tR.rotation.x = -0.38;
    head.add(eL, eR, tL, tR);
    return animatedExtras;
  }

  if (monsterId === 'labyrinth_horn_lancer') {
    // Gilded bronze & lapis breastcollar + notched bull-horn armor + brass nose ring + crimson labyrinth cloak
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.068, 6, 12), p.gildedBronzeMat);
    collar.rotation.x = Math.PI * 0.45;
    collar.position.set(0, 0.34, 0.04);
    const sigil = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), p.lapisEnamelMat);
    sigil.position.set(0, 0.16, 0.29);
    torso.add(collar, sigil);
    addScarStreak(torso, p.driedWoundMat, 0.15, 0.16, 0.29, 0.36, 0.48);

    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, -0.26, 0.12, 0.26, 3, -0.16);
      const cloak = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.94), p.crimsonVelvetMat);
      cloak.position.set(0, 0.04, -0.34);
      cloak.rotation.x = 0.2;
      cloak.name = 'realisticCloth';
      torso.add(cloak);
      animatedExtras.push(cloak);
    }

    const hornGeo = new THREE.ConeGeometry(0.085, 0.48, 6);
    const hL = new THREE.Mesh(hornGeo, p.agedBoneMat);
    hL.position.set(-0.27, 0.24, 0.04);
    hL.rotation.z = 0.72;
    hL.rotation.x = 0.28;
    const hR = new THREE.Mesh(hornGeo, p.agedBoneMat);
    hR.position.set(0.27, 0.22, 0.04);
    hR.scale.y = 0.76; // chipped horn
    hR.rotation.z = -0.7;
    hR.rotation.x = 0.28;
    const noseRing = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.015, 5, 10), p.gildedBronzeMat);
    noseRing.position.set(0, -0.04, 0.32);
    const eyeGeo = new THREE.SphereGeometry(0.044, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eL.position.set(-0.11, 0.08, 0.27);
    const eR = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eR.position.set(0.11, 0.08, 0.27);
    head.add(hL, hR, noseRing, eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'brine_golem') {
    // Barnacle-crusted tidal armor plates + glowing abyssal brine crystal heart + wet slime fissures
    const carapaceGeo = new THREE.BoxGeometry(0.28, 0.16, 0.26);
    const cL = new THREE.Mesh(carapaceGeo, p.crustaceanShellMat);
    cL.position.set(-0.52, 0.38, 0);
    cL.rotation.z = 0.36;
    const cR = new THREE.Mesh(carapaceGeo, p.reefScaleMat);
    cR.position.set(0.52, 0.35, 0);
    cR.rotation.z = -0.34;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), p.cyanSoulGlowMat);
    core.position.set(0, 0.16, 0.29);
    const barnacleGeo = new THREE.ConeGeometry(0.068, 0.26, 5);
    const b1 = new THREE.Mesh(barnacleGeo, p.frostCrystalMat);
    b1.position.set(-0.24, 0.44, 0.16);
    b1.rotation.z = 0.3;
    const b2 = new THREE.Mesh(barnacleGeo, p.frostCrystalMat);
    b2.position.set(0.26, 0.42, -0.14);
    b2.rotation.z = -0.28;
    const brineTrail = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.38, 0.045), p.swampOozeMat);
    brineTrail.position.set(0.12, -0.02, 0.28);
    torso.add(cL, cR, core, b1, b2, brineTrail);

    if (detailLevel >= 2 && refs.rightArm) {
      const fistCrust = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15, 0), p.crustaceanShellMat);
      fistCrust.position.set(0, -0.58, 0.06);
      refs.rightArm.add(fistCrust);
    }

    const eyeGeo = new THREE.SphereGeometry(0.048, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eL.position.set(-0.12, 0.08, 0.27);
    const eR = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eR.position.set(0.12, 0.08, 0.27);
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'mirror_pool_arcanist') {
    // Rotating prism-mirror astral halo + exposed ribcage + shimmering spectral water-silk shroud
    const mirrorHalo = new THREE.Group();
    mirrorHalo.position.set(0, 0.16, 0);
    mirrorHalo.name = 'realisticBossHalo';
    mirrorHalo.userData.spinSpeed = 0.72;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.026, 6, 18), p.frostCrystalMat);
    ring.rotation.x = Math.PI * 0.44;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), p.cyanSoulGlowMat);
      shard.position.set(Math.cos(a) * 0.58, 0, Math.sin(a) * 0.58);
      mirrorHalo.add(shard);
    }
    mirrorHalo.add(ring);
    torso.add(mirrorHalo);
    animatedExtras.push(mirrorHalo);

    const ribGeo = new THREE.TorusGeometry(0.21, 0.02, 5, 10, Math.PI * 1.1);
    for (let i = 0; i < 3; i++) {
      const rib = new THREE.Mesh(ribGeo, p.agedBoneMat);
      rib.position.set(0, 0.17 - i * 0.1, 0.04);
      rib.rotation.x = Math.PI * 0.5;
      rib.rotation.z = Math.PI * 0.95;
      torso.add(rib);
    }
    if (detailLevel >= 2) {
      const veil = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.92), p.spectralMistMat);
      veil.position.set(0, 0.04, -0.32);
      veil.rotation.x = 0.2;
      veil.name = 'realisticCloth';
      torso.add(veil);
      animatedExtras.push(veil);
    }

    const eyeGeo = new THREE.SphereGeometry(0.042, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eL.position.set(-0.095, 0.06, 0.23);
    const eR = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eR.position.set(0.095, 0.06, 0.23);
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'brimstone_pyromancer') {
    // Cracked magma-basalt chest core + obsidian shoulder spires + cinder shroud + blazing brimstone eyes
    const fissure = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), p.obsidianCrackMat);
    fissure.position.set(0, 0.14, 0.27);
    const spireGeo = new THREE.ConeGeometry(0.072, 0.34, 4);
    const sL = new THREE.Mesh(spireGeo, p.obsidianCrackMat);
    sL.position.set(-0.48, 0.36, 0);
    sL.rotation.z = 0.54;
    const sR = new THREE.Mesh(spireGeo, p.obsidianCrackMat);
    sR.position.set(0.48, 0.36, 0);
    sR.rotation.z = -0.54;
    torso.add(fissure, sL, sR);

    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, -0.22, 0.18, 0.24, 3, -0.14);
      const mantle = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.9), p.tornBannerMat);
      mantle.position.set(0, 0.04, -0.31);
      mantle.rotation.x = 0.2;
      mantle.name = 'realisticCloth';
      torso.add(mantle);
      animatedExtras.push(mantle);
    }

    const eyeGeo = new THREE.SphereGeometry(0.045, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.crimsonGlowMat);
    eL.position.set(-0.1, 0.07, 0.25);
    const eR = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eR.position.set(0.1, 0.07, 0.25);
    const crownHorn = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.24, 5), p.obsidianCrackMat);
    crownHorn.position.set(0, 0.32, 0.08);
    crownHorn.rotation.x = 0.22;
    head.add(eL, eR, crownHorn);
    return animatedExtras;
  }

  if (monsterId === 'abyssal_mermidon') {
    // Deep-sea reef-scale breastplate ridges + jagged coral fin spines + dripping ooze + shark fangs
    const chestRidge = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.24, 0.12), p.reefScaleMat);
    chestRidge.position.set(0, 0.18, 0.25);
    const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), p.cyanSoulGlowMat);
    chestCore.position.set(0, 0.19, 0.33);
    chestCore.scale.set(0.9, 1.15, 0.52);
    const collarTrim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.036, 6, 12), p.rustedIronMat);
    collarTrim.rotation.x = Math.PI * 0.46;
    collarTrim.position.set(0, 0.36, 0.02);
    const finGeo = new THREE.ConeGeometry(0.068, 0.34, 4);
    for (let i = 0; i < 3; i++) {
      const dFin = new THREE.Mesh(finGeo, p.crustaceanShellMat);
      dFin.position.set(0, 0.34 - i * 0.16, -0.27);
      dFin.rotation.x = -0.85;
      torso.add(dFin);
    }
    const coralL = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.28, 4), p.frostCrystalMat);
    coralL.position.set(-0.52, 0.36, 0);
    coralL.rotation.z = 0.62;
    const coralR = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.28, 4), p.frostCrystalMat);
    coralR.position.set(0.52, 0.36, 0);
    coralR.rotation.z = -0.62;
    // Layered barnacle clusters along shoulder armor + gill glow strips
    const barnacleGeo = new THREE.CylinderGeometry(0.028, 0.052, 0.065, 6);
    const gillGeo = new THREE.BoxGeometry(0.025, 0.14, 0.08);
    for (const sx of [-1, 1]) {
      const b1 = new THREE.Mesh(barnacleGeo, p.agedBoneMat);
      b1.position.set(sx * 0.42, 0.26, 0.14);
      b1.rotation.set(0.45, 0, -sx * 0.4);
      const gill = new THREE.Mesh(gillGeo, p.cyanSoulGlowMat);
      gill.position.set(sx * 0.24, 0.21, 0.22);
      gill.rotation.z = sx * 0.22;
      torso.add(b1, gill);
    }
    torso.add(chestRidge, chestCore, collarTrim, coralL, coralR);

    if (detailLevel >= 2) {
      const seaWrap = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.84), p.spectralMistMat);
      seaWrap.position.set(0, 0.02, -0.32);
      seaWrap.rotation.x = 0.2;
      seaWrap.name = 'realisticCloth';
      torso.add(seaWrap);
      animatedExtras.push(seaWrap);
    }

    const eyeGeo = new THREE.SphereGeometry(0.044, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eL.position.set(-0.11, 0.08, 0.26);
    const eR = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eR.position.set(0.11, 0.08, 0.26);
    const fangGeo = new THREE.ConeGeometry(0.028, 0.13, 4);
    for (const sx of [-1, 1]) {
      const fang = new THREE.Mesh(fangGeo, p.fangIvoryMat);
      fang.position.set(sx * 0.085, -0.07, 0.3);
      fang.rotation.x = Math.PI * 0.9;
      head.add(fang);
    }
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'dread_executioner') {
    // Spiked black-iron executioner collar + exposed ribcage arches + shackle chains + crimson cloak
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.062, 6, 12), p.rustedIronMat);
    collar.rotation.x = Math.PI * 0.45;
    collar.position.set(0, 0.33, 0.03);
    torso.add(collar);
    const ribGeo = new THREE.TorusGeometry(0.24, 0.024, 5, 10, Math.PI * 1.15);
    for (let i = 0; i < 3; i++) {
      const rib = new THREE.Mesh(ribGeo, p.agedBoneMat);
      rib.position.set(0, 0.16 - i * 0.1, 0.05);
      rib.rotation.x = Math.PI * 0.5;
      rib.rotation.z = Math.PI * 0.92;
      torso.add(rib);
    }
    addScarStreak(torso, p.driedWoundMat, -0.15, 0.16, 0.29, 0.38, -0.5);

    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, -0.28, 0.16, 0.25, 3, -0.12);
      addChainLinkStrip(torso, p.darkChainMat, 0.28, 0.16, 0.25, 3, 0.12);
      const cloak = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.96), p.crimsonVelvetMat);
      cloak.position.set(0, 0.04, -0.33);
      cloak.rotation.x = 0.19;
      cloak.name = 'realisticCloth';
      torso.add(cloak);
      animatedExtras.push(cloak);
    }

    const eyeGeo = new THREE.SphereGeometry(0.044, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.crimsonGlowMat);
    eL.position.set(-0.1, 0.06, 0.25);
    const eR = new THREE.Mesh(eyeGeo, p.crimsonGlowMat);
    eR.position.set(0.1, 0.06, 0.25);
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'nile_reed_stalker') {
    // Distinct Nile swamp ambush anatomy: mossy reed gill-crests, dripping ooze scars, reed shawl & venom eyes
    const crestGeo = new THREE.ConeGeometry(0.065, 0.32, 4);
    for (let i = 0; i < 3; i++) {
      const c = new THREE.Mesh(crestGeo, p.trollMossMat);
      c.position.set(0, 0.36 - i * 0.15, -0.26);
      c.rotation.x = -0.78;
      torso.add(c);
    }
    const gillL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.24), p.reefScaleMat);
    gillL.position.set(-0.44, 0.32, 0.02);
    gillL.rotation.z = 0.32;
    const gillR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.24), p.reefScaleMat);
    gillR.position.set(0.44, 0.32, 0.02);
    gillR.rotation.z = -0.32;
    const ooze = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.34, 0.04), p.swampOozeMat);
    ooze.position.set(-0.1, 0.1, 0.27);
    torso.add(gillL, gillR, ooze);

    if (detailLevel >= 2) {
      const shawl = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.84), p.frayedLinenMat);
      shawl.position.set(0, 0.04, -0.31);
      shawl.rotation.x = 0.2;
      shawl.name = 'realisticCloth';
      torso.add(shawl);
      animatedExtras.push(shawl);
    }

    const headFin = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.32, 4), p.trollMossMat);
    headFin.position.set(0, 0.29, -0.06);
    headFin.rotation.x = -0.45;
    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), p.venomGlowMat);
    eL.position.set(-0.1, 0.06, 0.24);
    const eR = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), p.venomGlowMat);
    eR.position.set(0.1, 0.06, 0.24);
    const fangL = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.13, 4), p.yellowToothMat);
    fangL.position.set(-0.08, -0.06, 0.27);
    fangL.rotation.x = -0.35;
    head.add(headFin, eL, eR, fangL);
    return animatedExtras;
  }

  if (monsterId === 'canyon_sling_raider') {
    // Distinct terracotta canyon bandit: scarred hide shoulder mantle, ammo bandolier, desert headscarf & amber eyes
    const mantle = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.3), p.scarredHideMat);
    mantle.position.set(0, 0.31, 0);
    const pouch = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 0), p.crustaceanShellMat);
    pouch.position.set(0.24, -0.04, 0.25);
    torso.add(mantle, pouch);
    addScarStreak(torso, p.driedWoundMat, -0.11, 0.14, 0.27, 0.34, -0.44);

    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, -0.22, 0.16, 0.24, 3, -0.16);
      const wrap = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.86), p.frayedLinenMat);
      wrap.position.set(0, 0.04, -0.31);
      wrap.rotation.x = 0.2;
      wrap.name = 'realisticCloth';
      torso.add(wrap);
      animatedExtras.push(wrap);
    }

    const browWrap = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 5, 12), p.tornBannerMat);
    browWrap.rotation.x = Math.PI * 0.48;
    browWrap.position.set(0, 0.14, 0);
    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 5), p.amberGlintMat);
    eL.position.set(-0.095, 0.055, 0.23);
    const eR = new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 5), p.amberGlintMat);
    eR.position.set(0.095, 0.055, 0.23);
    addScarStreak(head, p.driedWoundMat, 0.09, 0.02, 0.25, 0.22, 0.42);
    head.add(browWrap, eL, eR);
    return animatedExtras;
  }

  // sunback_hyena — quadruped jackal-hyena with jagged bone-spined dorsal ridge, scarred flank & wet predator fangs
  const maneGeo = new THREE.DodecahedronGeometry(0.18, 0);
  for (let i = 0; i < 4; i++) {
    const tuft = new THREE.Mesh(maneGeo, i % 2 === 0 ? p.mattedFurMat : p.scarredHideMat);
    tuft.scale.set(0.75, 1.15, 0.85);
    tuft.position.set(0, 0.34 - i * 0.03, 0.26 - i * 0.2);
    torso.add(tuft);
    const spine = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.22, 4), p.agedBoneMat);
    spine.position.set(0, 0.44 - i * 0.03, 0.26 - i * 0.2);
    spine.rotation.x = -0.5;
    torso.add(spine);
  }
  addScarStreak(torso, p.driedWoundMat, 0.32, 0.06, -0.04, 0.36, 0.45, Math.PI * 0.5);
  addScarStreak(torso, p.driedWoundMat, -0.32, 0.04, 0.08, 0.32, -0.4, Math.PI * 0.5);

  const eL = new THREE.Mesh(new THREE.SphereGeometry(0.048, 6, 5), p.amberGlintMat);
  eL.position.set(-0.11, 0.07, 0.21);
  const eR = new THREE.Mesh(new THREE.SphereGeometry(0.048, 6, 5), p.amberGlintMat);
  eR.position.set(0.11, 0.07, 0.21);
  const fangGeo = new THREE.ConeGeometry(0.028, 0.14, 4);
  for (const sx of [-1, 1]) {
    const fang = new THREE.Mesh(fangGeo, p.fangIvoryMat);
    fang.position.set(sx * 0.062, -0.09, 0.41);
    fang.rotation.x = Math.PI;
    head.add(fang);
  }
  head.add(eL, eR);
  return animatedExtras;
}
