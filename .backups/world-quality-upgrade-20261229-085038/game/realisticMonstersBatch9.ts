import * as THREE from 'three';
import type { ProceduralMaterialLibrary } from './materials';
import type { RealisticRigRefs } from './realisticMonstersBatch1';
import { getRealisticMonsterMaterialPack } from './realisticMonsterTextures';

export const REALISTIC_BATCH_9_IDS = [
  'sunfire_vulture',
  'mirage_tomb_looter',
  'dune_nomad',
  'mirage_nomad_marauder',
  'desert_jackal',
  'redrock_golem',
  'scorpion_carapace_ravager',
  'sunken_cistern_lurker',
  'mummy_stalker',
  'canyon_dune_ambusher',
] as const;

export type RealisticBatch9Id = (typeof REALISTIC_BATCH_9_IDS)[number];

export function isRealisticBatch9MonsterId(id: string): id is RealisticBatch9Id {
  return (REALISTIC_BATCH_9_IDS as readonly string[]).includes(id);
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
 * Purely additive realism pass for Batch 9 (10 monsters: sunfire vulture, desert raiders/looters, jackal, redrock golem, ravager scorpion, cistern lurker & mummy stalker).
 * Preserves stats, HP, damage, XP, loot, spawns, hitboxes, saves, and "classic" models 100% untouched.
 */
export function applyRealisticMonsterBatch9Upgrade(
  monsterId: string,
  refs: RealisticRigRefs,
  libs: ProceduralMaterialLibrary,
  detailLevel: 1 | 2 | 3
): THREE.Object3D[] {
  if (!isRealisticBatch9MonsterId(monsterId)) return [];
  const p = getRealisticMonsterMaterialPack(libs);
  const animatedExtras: THREE.Object3D[] = [];
  const torso = refs.torso ?? refs.body;
  const head = refs.head ?? refs.body;

  if (monsterId === 'sunfire_vulture') {
    // Crimson feather neck ruff, ash breast plumage, gilded solar beak sheath, blazing wing spurs & amber eyes
    const ruff = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.075, 6, 12), p.crimsonVelvetMat);
    ruff.rotation.x = Math.PI * 0.45;
    ruff.position.set(0, 0.28, 0.14);
    const chestPlume = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), p.mattedFurMat);
    chestPlume.position.set(0, 0.06, 0.38);
    torso.add(ruff, chestPlume);

    for (const [arm, sx] of [
      [refs.leftArm, -1],
      [refs.rightArm, 1],
    ] as const) {
      if (!arm) continue;
      const spur = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.36, 4), p.obsidianCrackMat);
      spur.position.set(sx * 0.92, 0.06, 0.22);
      spur.rotation.z = -sx * 0.9;
      arm.add(spur);
    }

    const beakCap = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.32, 4), p.gildedBronzeMat);
    beakCap.position.set(0, -0.05, 0.3);
    beakCap.rotation.x = Math.PI * 0.62;
    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.056, 6, 5), p.solarGoldGlowMat);
    eL.position.set(-0.15, 0.06, 0.16);
    const eR = new THREE.Mesh(new THREE.SphereGeometry(0.056, 6, 5), p.solarGoldGlowMat);
    eR.position.set(0.15, 0.06, 0.16);
    head.add(beakCap, eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'mirage_tomb_looter') {
    // Stolen tomb gold & lapis breastplates, scavenger chains, battle cut, desert cloak & amber eyes
    const relic = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), p.lapisEnamelMat);
    relic.position.set(0, 0.18, 0.26);
    const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.24), p.gildedBronzeMat);
    pauldron.position.set(0.42, 0.32, 0);
    pauldron.rotation.z = -0.26;
    torso.add(relic, pauldron);
    addScarStreak(torso, p.driedWoundMat, -0.11, 0.12, 0.26, 0.32, -0.46);

    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, 0.22, 0.14, 0.24, 3, 0.14);
      const cloak = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.86), p.frayedLinenMat);
      cloak.position.set(0, 0.04, -0.3);
      cloak.rotation.x = 0.2;
      cloak.name = 'realisticCloth';
      torso.add(cloak);
      animatedExtras.push(cloak);
    }

    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 5), p.amberGlintMat);
    eL.position.set(-0.095, 0.055, 0.23);
    const eR = new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 5), p.amberGlintMat);
    eR.position.set(0.095, 0.055, 0.23);
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'dune_nomad') {
    // Weathered gilded bronze shoulder plate, scarred hide harness, waist chain, desert linen cape & amber eyes
    const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.13, 0.24), p.gildedBronzeMat);
    pauldron.position.set(-0.44, 0.34, 0);
    pauldron.rotation.z = 0.26;
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.1, 0.28), p.scarredHideMat);
    strap.position.set(0, 0.14, 0.02);
    torso.add(pauldron, strap);
    addScarStreak(torso, p.driedWoundMat, 0.12, 0.16, 0.27, 0.32, 0.48);

    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, -0.22, 0.14, 0.24, 3, -0.14);
      const cloak = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.88), p.frayedLinenMat);
      cloak.position.set(0, 0.04, -0.31);
      cloak.rotation.x = 0.2;
      cloak.name = 'realisticCloth';
      torso.add(cloak);
      animatedExtras.push(cloak);
    }

    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 5), p.amberGlintMat);
    eL.position.set(-0.095, 0.06, 0.24);
    const eR = new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 5), p.amberGlintMat);
    eR.position.set(0.095, 0.06, 0.24);
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'mirage_nomad_marauder') {
    // Heavy rusted & gold marauder pauldrons, chest battle gashes, trophy chains, crimson velvet cloak & solar-gold glare
    const pL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.26), p.rustedIronMat);
    pL.position.set(-0.46, 0.35, 0);
    pL.rotation.z = 0.28;
    const pR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.26), p.gildedBronzeMat);
    pR.position.set(0.46, 0.35, 0);
    pR.rotation.z = -0.28;
    torso.add(pL, pR);
    addScarStreak(torso, p.driedWoundMat, -0.12, 0.16, 0.28, 0.36, -0.5);
    addScarStreak(torso, p.driedWoundMat, 0.12, 0.14, 0.28, 0.34, 0.52);

    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, 0.24, 0.14, 0.25, 3, 0.14);
      const cloak = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.9), p.crimsonVelvetMat);
      cloak.position.set(0, 0.04, -0.32);
      cloak.rotation.x = 0.2;
      cloak.name = 'realisticCloth';
      torso.add(cloak);
      animatedExtras.push(cloak);
    }

    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 5), p.solarGoldGlowMat);
    eL.position.set(-0.1, 0.06, 0.24);
    const eR = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 5), p.solarGoldGlowMat);
    eR.position.set(0.1, 0.06, 0.24);
    addScarStreak(head, p.driedWoundMat, 0.09, 0.03, 0.25, 0.22, 0.42);
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'desert_jackal') {
    // Gilded tomb collar torque, jagged bone dorsal spikes, flank scars, amber eyes & snapping ivory fangs
    const torque = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.048, 5, 12), p.gildedBronzeMat);
    torque.position.set(0, 0.16, 0.42);
    torso.add(torque);
    for (let i = 0; i < 4; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 4), p.agedBoneMat);
      spike.position.set(0, 0.38 - i * 0.03, 0.24 - i * 0.2);
      spike.rotation.x = -0.52;
      torso.add(spike);
    }
    addScarStreak(torso, p.driedWoundMat, 0.31, 0.06, -0.04, 0.34, 0.42, Math.PI * 0.5);

    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), p.amberGlintMat);
    eL.position.set(-0.11, 0.07, 0.21);
    const eR = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), p.amberGlintMat);
    eR.position.set(0.11, 0.07, 0.21);
    for (const sx of [-1, 1]) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.14, 4), p.fangIvoryMat);
      fang.position.set(sx * 0.062, -0.09, 0.41);
      fang.rotation.x = Math.PI;
      head.add(fang);
    }
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'redrock_golem') {
    // Jagged sandstone/terracotta boulders across shoulders, glowing molten fissure heart, rock spikes & amber eyes
    const slabGeo = new THREE.DodecahedronGeometry(0.24, 0);
    const sL = new THREE.Mesh(slabGeo, p.crustaceanShellMat);
    sL.position.set(-0.52, 0.38, 0);
    const sR = new THREE.Mesh(slabGeo, p.scarredHideMat);
    sR.position.set(0.52, 0.34, 0);
    const fissure = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), p.obsidianCrackMat);
    fissure.position.set(0, 0.16, 0.28);
    const spireGeo = new THREE.ConeGeometry(0.075, 0.34, 5);
    const sp1 = new THREE.Mesh(spireGeo, p.crustaceanShellMat);
    sp1.position.set(-0.2, 0.44, -0.2);
    sp1.rotation.z = 0.25;
    const sp2 = new THREE.Mesh(spireGeo, p.crustaceanShellMat);
    sp2.position.set(0.22, 0.4, -0.18);
    sp2.rotation.z = -0.28;
    torso.add(sL, sR, fissure, sp1, sp2);

    if (detailLevel >= 2 && refs.rightArm) {
      const fist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), p.crustaceanShellMat);
      fist.position.set(0, -0.58, 0.05);
      refs.rightArm.add(fist);
    }

    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.048, 6, 5), p.amberGlintMat);
    eL.position.set(-0.11, 0.07, 0.26);
    const eR = new THREE.Mesh(new THREE.SphereGeometry(0.048, 6, 5), p.amberGlintMat);
    eR.position.set(0.11, 0.07, 0.26);
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'scorpion_carapace_ravager') {
    // Magma-cracked carapace armor plates, serrated bone pincer teeth, glowing venom sac & stinger barb
    const plateGeo = new THREE.BoxGeometry(0.6, 0.12, 0.22);
    for (let i = 0; i < 3; i++) {
      const r = new THREE.Mesh(plateGeo, i % 2 === 0 ? p.obsidianCrackMat : p.crustaceanShellMat);
      r.position.set(0, 0.2, 0.22 - i * 0.24);
      torso.add(r);
    }
    const barbGeo = new THREE.ConeGeometry(0.05, 0.24, 4);
    for (const [arm, sx] of [
      [refs.leftArm, -1],
      [refs.rightArm, 1],
    ] as const) {
      if (!arm) continue;
      const barb = new THREE.Mesh(barbGeo, p.agedBoneMat);
      barb.position.set(sx * 0.22, 0.08, 0.56);
      barb.rotation.x = Math.PI * 0.45;
      arm.add(barb);
    }
    if (refs.tail) {
      const sac = new THREE.Mesh(new THREE.SphereGeometry(0.14, 7, 5), p.venomSlimeMat);
      sac.position.set(0, 1.06, 0.4);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), p.crimsonGlowMat);
      glow.position.set(0, 0.96, 0.54);
      refs.tail.add(sac, glow);
    }
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.048, 6, 5), p.venomGlowMat);
      eye.position.set(sx * 0.14, 0.09, 0.08);
      head.add(eye);
    }
    return animatedExtras;
  }

  if (monsterId === 'sunken_cistern_lurker') {
    // Reef-scale chest armor, mossy sewer-vault fins, slime fissure, spectral wrap & cyan eyes
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.12), p.reefScaleMat);
    chest.position.set(0, 0.18, 0.25);
    const finGeo = new THREE.ConeGeometry(0.065, 0.34, 4);
    for (let i = 0; i < 3; i++) {
      const dFin = new THREE.Mesh(finGeo, p.trollMossMat);
      dFin.position.set(0, 0.34 - i * 0.15, -0.27);
      dFin.rotation.x = -0.82;
      torso.add(dFin);
    }
    const ooze = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.32, 0.04), p.swampOozeMat);
    ooze.position.set(-0.1, 0.06, 0.27);
    torso.add(chest, ooze);

    if (detailLevel >= 2) {
      const wrap = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.84), p.spectralMistMat);
      wrap.position.set(0, 0.02, -0.31);
      wrap.rotation.x = 0.2;
      wrap.name = 'realisticCloth';
      torso.add(wrap);
      animatedExtras.push(wrap);
    }

    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.044, 6, 5), p.cyanSoulGlowMat);
    eL.position.set(-0.105, 0.07, 0.25);
    const eR = new THREE.Mesh(new THREE.SphereGeometry(0.044, 6, 5), p.cyanSoulGlowMat);
    eR.position.set(0.105, 0.07, 0.25);
    for (const sx of [-1, 1]) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.12, 4), p.fangIvoryMat);
      fang.position.set(sx * 0.08, -0.06, 0.28);
      fang.rotation.x = Math.PI * 0.9;
      head.add(fang);
    }
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'mummy_stalker') {
    // Desiccated bone ribcage beneath frayed tomb linen wrappings, shackle chain, trailing bandage strip & venom eyes
    const ribGeo = new THREE.TorusGeometry(0.21, 0.02, 5, 10, Math.PI * 1.1);
    for (let i = 0; i < 3; i++) {
      const rib = new THREE.Mesh(ribGeo, p.agedBoneMat);
      rib.position.set(0, 0.16 - i * 0.1, 0.05);
      rib.rotation.x = Math.PI * 0.5;
      rib.rotation.z = Math.PI * 0.94;
      torso.add(rib);
    }
    const chestWrap = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.28), p.frayedLinenMat);
    chestWrap.position.set(0, 0.28, 0.02);
    torso.add(chestWrap);

    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, -0.22, 0.14, 0.23, 3, -0.14);
      const bandage = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.88), p.frayedLinenMat);
      bandage.position.set(0, 0.04, -0.3);
      bandage.rotation.x = 0.22;
      bandage.name = 'realisticCloth';
      torso.add(bandage);
      animatedExtras.push(bandage);
    }

    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), p.venomGlowMat);
    eL.position.set(-0.095, 0.06, 0.23);
    const eR = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), p.venomGlowMat);
    eR.position.set(0.095, 0.06, 0.23);
    head.add(eL, eR);
    return animatedExtras;
  }

  // canyon_dune_ambusher — jagged desert-bronze assassin pauldrons, chest scars, crimson cloak & glowing crimson eyes
  const pL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.26), p.crustaceanShellMat);
  pL.position.set(-0.46, 0.35, 0);
  pL.rotation.z = 0.3;
  const pR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.26), p.gildedBronzeMat);
  pR.position.set(0.46, 0.35, 0);
  pR.rotation.z = -0.28;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.06), p.gildedBronzeMat);
  buckle.position.set(0, -0.02, 0.26);
  torso.add(pL, pR, buckle);
  addScarStreak(torso, p.driedWoundMat, -0.11, 0.16, 0.27, 0.34, -0.48);

  if (detailLevel >= 2) {
    addChainLinkStrip(torso, p.darkChainMat, 0.22, 0.14, 0.24, 3, 0.14);
    const cloak = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.88), p.tornBannerMat);
    cloak.position.set(0, 0.04, -0.31);
    cloak.rotation.x = 0.2;
    cloak.name = 'realisticCloth';
    torso.add(cloak);
    animatedExtras.push(cloak);
  }

  const eL = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), p.crimsonGlowMat);
  eL.position.set(-0.1, 0.06, 0.24);
  const eR = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), p.crimsonGlowMat);
  eR.position.set(0.1, 0.06, 0.24);
  addScarStreak(head, p.driedWoundMat, -0.09, 0.03, 0.25, 0.22, -0.42);
  head.add(eL, eR);
  return animatedExtras;
}
