import * as THREE from 'three';
import type { ProceduralMaterialLibrary } from './materials';
import type { RealisticRigRefs } from './realisticMonstersBatch1';
import { getRealisticMonsterMaterialPack } from './realisticMonsterTextures';

export const REALISTIC_BATCH_2_IDS = [
  'rotworm',
  'swamp_slime',
  'sand_crab',
  'goblin_shaman',
  'crypt_ghoul',
  'minotaur_guard',
  'troll_chieftain',
  'necropolis_lich',
  'elder_wyrm',
  'pyre_lord_ignaroth',
] as const;

export type RealisticBatch2Id = (typeof REALISTIC_BATCH_2_IDS)[number];

export function isRealisticBatch2MonsterId(id: string): id is RealisticBatch2Id {
  return (REALISTIC_BATCH_2_IDS as readonly string[]).includes(id);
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
 * Purely additive realism pass for Batch 2 (10 monsters: early burrowers/beasts/undead + 4 iconic bosses).
 * Preserves stats, HP, damage, XP, loot, spawns, hitboxes, saves, and "classic" models 100% untouched.
 */
export function applyRealisticMonsterBatch2Upgrade(
  monsterId: string,
  refs: RealisticRigRefs,
  libs: ProceduralMaterialLibrary,
  detailLevel: 1 | 2 | 3
): THREE.Object3D[] {
  if (!isRealisticBatch2MonsterId(monsterId)) return [];
  const p = getRealisticMonsterMaterialPack(libs);
  const animatedExtras: THREE.Object3D[] = [];
  const torso = refs.torso ?? refs.body;
  const head = refs.head ?? refs.body;

  if (monsterId === 'rotworm') {
    // Segmented chitinous armor bands along the lofted body
    const bandPositions: Array<[number, number, number]> = [
      [0, 0.24, -0.56],
      [0, 0.31, -0.26],
      [0, 0.38, 0.06],
      [0, 0.44, 0.28],
    ];
    for (let i = 0; i < bandPositions.length; i++) {
      const [bx, by, bz] = bandPositions[i];
      const rad = 0.24 + (i === 2 ? 0.12 : i === 3 ? 0.1 : i * 0.04);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(rad, 0.032, 5, detailLevel >= 2 ? 12 : 8),
        p.scarredHideMat
      );
      ring.position.set(bx, by, bz);
      ring.rotation.x = 0.18;
      torso.add(ring);
    }
    // Dorsal sensory spikes along upper spine
    const spineGeo = new THREE.ConeGeometry(0.038, 0.14, 4);
    for (let i = 0; i < 4; i++) {
      const sp = new THREE.Mesh(spineGeo, p.driedWoundMat);
      sp.position.set(0, 0.62 - i * 0.04, 0.22 - i * 0.24);
      sp.rotation.x = -0.45;
      torso.add(sp);
    }
    // Inner secondary ring of jagged yellow teeth + glistening slime drool beads on maw
    const innerToothGeo = new THREE.ConeGeometry(0.028, 0.19, 4);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const t = new THREE.Mesh(innerToothGeo, p.yellowToothMat);
      t.position.set(Math.cos(a) * 0.14, Math.sin(a) * 0.14, 0.18);
      t.rotation.x = Math.PI * 0.48;
      head.add(t);
    }
    for (const sx of [-1, 1]) {
      const drool = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), p.swampOozeMat);
      drool.position.set(sx * 0.16, -0.22, 0.22);
      drool.scale.set(0.75, 1.55, 0.75);
      head.add(drool);
    }
    return animatedExtras;
  }

  if (monsterId === 'swamp_slime') {
    // Partially dissolved rib bones & rusted sword hilt trapped inside the ooze
    const ribGeo = new THREE.TorusGeometry(0.18, 0.024, 5, 8, Math.PI * 1.1);
    for (let i = 0; i < 2; i++) {
      const rib = new THREE.Mesh(ribGeo, p.agedBoneMat);
      rib.position.set(0.14, -0.06 + i * 0.14, -0.04);
      rib.rotation.set(0.6, 0.5, i * 0.4);
      torso.add(rib);
    }
    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.04), p.rustedIronMat);
    hilt.position.set(-0.18, 0.18, 0.08);
    hilt.rotation.set(0.3, -0.4, 0.75);
    torso.add(hilt);
    // Glossy translucent outer ooze bubbles & base dripping skirt blobs
    const bGeo = new THREE.SphereGeometry(0.11, 7, 6);
    const bubbleOffsets: Array<[number, number, number, number]> = [
      [-0.42, -0.22, 0.34, 1.15],
      [0.38, -0.18, 0.32, 0.95],
      [0.24, 0.28, -0.24, 0.85],
      [-0.22, 0.36, 0.16, 0.75],
      [0.04, -0.34, 0.56, 1.25],
    ];
    for (const [bx, by, bz, sc] of bubbleOffsets) {
      const b = new THREE.Mesh(bGeo, p.swampOozeMat);
      b.position.set(bx, by, bz);
      b.scale.setScalar(sc);
      torso.add(b);
    }
    // Glossy predator glints behind the translucent eyes
    const eGeo = new THREE.SphereGeometry(0.044, 6, 5);
    for (const sx of [-1, 1]) {
      const e = new THREE.Mesh(eGeo, p.venomGlowMat);
      e.position.set(sx * 0.18, 0.04, 0.06);
      head.add(e);
    }
    return animatedExtras;
  }

  if (monsterId === 'sand_crab') {
    // Barnacle clusters & serrated ridge spines on carapace
    const ridgeGeo = new THREE.ConeGeometry(0.065, 0.22, 5);
    const barnacleGeo = new THREE.CylinderGeometry(0.036, 0.068, 0.075, 6);
    const backSpikes: Array<[number, number, number]> = [
      [-0.36, 0.22, -0.26],
      [0, 0.24, -0.34],
      [0.36, 0.22, -0.26],
      [-0.18, 0.23, 0.1],
      [0.22, 0.22, 0.08],
    ];
    for (const [sx, sy, sz] of backSpikes) {
      const sp = new THREE.Mesh(ridgeGeo, p.crustaceanShellMat);
      sp.position.set(sx, sy, sz);
      sp.rotation.x = -0.35;
      torso.add(sp);
    }
    const barnacles: Array<[number, number, number]> = [
      [-0.48, 0.18, 0.14],
      [0.42, 0.19, -0.18],
      [-0.12, 0.2, -0.2],
      [0.58, 0.15, 0.18],
    ];
    for (const [bx, by, bz] of barnacles) {
      const bn = new THREE.Mesh(barnacleGeo, p.agedBoneMat);
      bn.position.set(bx, by, bz);
      torso.add(bn);
    }
    // Scar across right shell side & serrated crusher pincer ridge
    addScarStreak(torso, p.driedWoundMat, 0.34, 0.19, 0.18, 0.34, 0.9, 0.4);
    if (refs.rightArm) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.2, 4), p.fangIvoryMat);
      tooth.position.set(-0.08, 0.02, 0.62);
      tooth.rotation.x = Math.PI * 0.46;
      refs.rightArm.add(tooth);
    }
    // Glossy amber glinting tips on the stalk eyes
    const eGeo = new THREE.SphereGeometry(0.04, 6, 5);
    for (const sx of [-1, 1]) {
      const glint = new THREE.Mesh(eGeo, p.amberGlintMat);
      glint.position.set(sx * 0.16, 0.27, 0.11);
      head.add(glint);
    }
    return animatedExtras;
  }

  if (monsterId === 'goblin_shaman') {
    // Bone fetish necklace + glowing emerald shamanic totem beads
    const toothGeo = new THREE.ConeGeometry(0.032, 0.14, 4);
    for (let i = -2; i <= 2; i++) {
      const b = new THREE.Mesh(toothGeo, p.agedBoneMat);
      b.position.set(i * 0.075, 0.24 - Math.abs(i) * 0.02, 0.24);
      b.rotation.set(Math.PI + 0.2, 0, i * 0.14);
      torso.add(b);
    }
    const charm = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), p.venomGlowMat);
    charm.position.set(0, 0.14, 0.29);
    torso.add(charm);
    // Asymmetric bone antler crown on head + dangling ritual strip
    const antlerGeo = new THREE.ConeGeometry(0.038, 0.34, 5);
    const aL = new THREE.Mesh(antlerGeo, p.agedBoneMat);
    aL.position.set(-0.18, 0.28, 0);
    aL.rotation.set(-0.2, 0, 0.48);
    const aR = new THREE.Mesh(antlerGeo, p.agedBoneMat);
    aR.position.set(0.18, 0.24, 0);
    aR.scale.y = 0.78;
    aR.rotation.set(-0.22, 0, -0.52);
    const eyeGeo = new THREE.SphereGeometry(0.044, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.venomGlowMat);
    eL.position.set(-0.1, 0.08, 0.24);
    const eR = new THREE.Mesh(eyeGeo, p.venomGlowMat);
    eR.position.set(0.1, 0.08, 0.24);
    head.add(aL, aR, eL, eR);
    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, -0.22, 0.18, 0.2, 3, -0.18);
    }
    return animatedExtras;
  }

  if (monsterId === 'crypt_ghoul') {
    // Exposed gaunt ribcage arches + protruding dorsal vertebrae
    const ribGeo = new THREE.TorusGeometry(0.22, 0.022, 5, 10, Math.PI * 1.15);
    for (let i = 0; i < 4; i++) {
      const rib = new THREE.Mesh(ribGeo, p.agedBoneMat);
      rib.position.set(0, 0.18 - i * 0.1, 0.03);
      rib.rotation.x = Math.PI * 0.5;
      rib.rotation.z = Math.PI * 0.92;
      torso.add(rib);
    }
    const vertGeo = new THREE.BoxGeometry(0.055, 0.075, 0.08);
    for (let i = 0; i < 3; i++) {
      const v = new THREE.Mesh(vertGeo, p.agedBoneMat);
      v.position.set(0, 0.22 - i * 0.14, -0.22);
      torso.add(v);
    }
    addScarStreak(torso, p.driedWoundMat, 0.1, 0.1, 0.26, 0.34, 0.52);
    // Rusted burial chains on left wrist + tattered shroud strip
    if (refs.leftArm && detailLevel >= 2) {
      addChainLinkStrip(refs.leftArm, p.darkChainMat, 0, -0.44, 0.08, 3, 0.06);
    }
    if (detailLevel >= 2) {
      const shroud = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.68), p.frayedLinenMat);
      shroud.position.set(0.08, 0.04, -0.26);
      shroud.rotation.x = 0.22;
      shroud.name = 'realisticCloth';
      torso.add(shroud);
      animatedExtras.push(shroud);
    }
    // Sickly glowing lime sunken eyes & crooked fang
    const eyeGeo = new THREE.SphereGeometry(0.038, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.venomGlowMat);
    eL.position.set(-0.09, 0.05, 0.22);
    const eR = new THREE.Mesh(eyeGeo, p.venomGlowMat);
    eR.position.set(0.09, 0.05, 0.22);
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'minotaur_guard') {
    // Heavy bronze nose-ring + iron-banded notched horn
    const noseRing = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.018, 6, 10), p.gildedBronzeMat);
    noseRing.position.set(0, -0.1, 0.34);
    noseRing.rotation.x = 0.32;
    const hornBand = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.02, 5, 8), p.rustedIronMat);
    hornBand.position.set(-0.28, 0.26, 0.04);
    hornBand.rotation.z = 0.72;
    const eyeGeo = new THREE.SphereGeometry(0.044, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eL.position.set(-0.12, 0.08, 0.28);
    const eR = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eR.position.set(0.12, 0.08, 0.28);
    head.add(noseRing, hornBand, eL, eR);
    // Studded iron pauldron spikes + deep chest scar + war-chain
    const spikeGeo = new THREE.ConeGeometry(0.055, 0.24, 5);
    const sL = new THREE.Mesh(spikeGeo, p.rustedIronMat);
    sL.position.set(-0.56, 0.38, 0.02);
    sL.rotation.z = 0.62;
    const sR = new THREE.Mesh(spikeGeo, p.rustedIronMat);
    sR.position.set(0.56, 0.38, 0.02);
    sR.rotation.z = -0.62;
    torso.add(sL, sR);
    addScarStreak(torso, p.driedWoundMat, -0.12, 0.14, 0.33, 0.38, -0.58);
    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, 0.3, 0.14, 0.28, 3, 0.14);
    }
    return animatedExtras;
  }

  if (monsterId === 'troll_chieftain') {
    // Massive asymmetric mossy boulder shoulders with trophy bone spikes
    const slabGeo = new THREE.DodecahedronGeometry(0.28, 0);
    const lRock = new THREE.Mesh(slabGeo, p.trollMossMat);
    lRock.position.set(-0.54, 0.42, -0.04);
    lRock.scale.set(1.25, 0.88, 1.0);
    const rRock = new THREE.Mesh(slabGeo, p.scarredHideMat);
    rRock.position.set(0.52, 0.38, -0.05);
    const spikeGeo = new THREE.ConeGeometry(0.058, 0.34, 5);
    const spL = new THREE.Mesh(spikeGeo, p.agedBoneMat);
    spL.position.set(-0.56, 0.68, -0.04);
    spL.rotation.z = 0.48;
    const spR = new THREE.Mesh(spikeGeo, p.rustedIronMat);
    spR.position.set(0.54, 0.62, -0.04);
    spR.rotation.z = -0.52;
    torso.add(lRock, rRock, spL, spR);
    // Heavy war-chief chains, scars & torn crimson banner
    addScarStreak(torso, p.driedWoundMat, -0.14, 0.16, 0.4, 0.48, -0.55);
    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, -0.34, 0.18, 0.32, 4, -0.16);
      addChainLinkStrip(torso, p.darkChainMat, 0.34, 0.18, 0.32, 3, 0.18);
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 1.02), p.tornBannerMat);
      banner.position.set(0, 0.72, -0.38);
      banner.rotation.x = 0.18;
      banner.name = 'realisticCloth';
      torso.add(banner);
      animatedExtras.push(banner);
    }
    // Iron-banded snapped tusk & glowing amber boss eyes
    const tuskGeo = new THREE.ConeGeometry(0.052, 0.22, 5);
    const tL = new THREE.Mesh(tuskGeo, p.yellowToothMat);
    tL.position.set(-0.15, -0.14, 0.36);
    tL.rotation.set(-0.32, 0, -0.2);
    const tR = new THREE.Mesh(tuskGeo, p.yellowToothMat);
    tR.position.set(0.15, -0.15, 0.35);
    tR.scale.y = 0.58;
    const eyeGeo = new THREE.SphereGeometry(0.048, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eL.position.set(-0.12, 0.1, 0.32);
    const eR = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eR.position.set(0.12, 0.1, 0.32);
    head.add(tL, tR, eL, eR);
    // Boss ground aura
    const aura = new THREE.Mesh(new THREE.RingGeometry(1.02, 1.46, 20), p.emberAuraMat);
    aura.rotation.x = -Math.PI * 0.5;
    aura.position.y = 0.1;
    aura.name = 'realisticBossAura';
    aura.userData.spinSpeed = 0.42;
    refs.body.add(aura);
    animatedExtras.push(aura);
    return animatedExtras;
  }

  if (monsterId === 'necropolis_lich') {
    // Rotating necrotic rune halo behind skull
    const haloGrp = new THREE.Group();
    haloGrp.position.set(0, 0.22, -0.32);
    haloGrp.name = 'realisticBossHalo';
    haloGrp.userData.spinSpeed = -0.56;
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.036, 6, 20), p.gildedBronzeMat);
    const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.58, 20), p.violetAuraMat);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), p.arcaneVioletGlowMat);
      shard.position.set(Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0);
      haloGrp.add(shard);
    }
    haloGrp.add(outerRing, innerRing);
    head.add(haloGrp);
    animatedExtras.push(haloGrp);
    // Blazing violet socket eyes
    const eyeGeo = new THREE.SphereGeometry(0.048, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.arcaneVioletGlowMat);
    eL.position.set(-0.1, 0.06, 0.24);
    const eR = new THREE.Mesh(eyeGeo, p.arcaneVioletGlowMat);
    eR.position.set(0.1, 0.06, 0.24);
    head.add(eL, eR);
    // Exposed gilded ribcage framing pulsing violet phylactery core
    const ribGeo = new THREE.TorusGeometry(0.24, 0.024, 5, 10, Math.PI * 1.12);
    for (let i = 0; i < 3; i++) {
      const rib = new THREE.Mesh(ribGeo, p.gildedBronzeMat);
      rib.position.set(0, 0.16 - i * 0.11, 0.06);
      rib.rotation.x = Math.PI * 0.5;
      rib.rotation.z = Math.PI * 0.94;
      torso.add(rib);
    }
    const phylactery = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), p.arcaneVioletGlowMat);
    phylactery.position.set(0, 0.1, 0.24);
    torso.add(phylactery);
    if (detailLevel >= 2) {
      const mantle = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.88), p.frayedLinenMat);
      mantle.position.set(0, 0.06, -0.32);
      mantle.rotation.x = 0.2;
      mantle.name = 'realisticCloth';
      torso.add(mantle);
      animatedExtras.push(mantle);
    }
    const aura = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.42, 20), p.violetAuraMat);
    aura.rotation.x = -Math.PI * 0.5;
    aura.position.y = 0.09;
    aura.name = 'realisticBossAura';
    aura.userData.spinSpeed = 0.52;
    refs.body.add(aura);
    animatedExtras.push(aura);
    return animatedExtras;
  }

  if (monsterId === 'elder_wyrm') {
    // Armored gilded osteoderm dorsal plates flanking the dragon spine
    const plateGeo = new THREE.BoxGeometry(0.22, 0.14, 0.24);
    for (let i = 0; i < 4; i++) {
      for (const sx of [-1, 1]) {
        const plate = new THREE.Mesh(plateGeo, p.wyrmGoldScaleMat);
        plate.position.set(sx * 0.28, 0.28 - i * 0.03, 0.28 - i * 0.26);
        plate.rotation.z = -sx * 0.48;
        torso.add(plate);
      }
    }
    // Swept jagged crown horns (one tip notched) & blazing solar throat core + eyes
    const hornGeo = new THREE.ConeGeometry(0.062, 0.52, 5);
    const hL = new THREE.Mesh(hornGeo, p.wyrmGoldScaleMat);
    hL.position.set(-0.2, 0.64, 0.24);
    hL.rotation.set(-0.85, 0, 0.42);
    const hR = new THREE.Mesh(hornGeo, p.wyrmGoldScaleMat);
    hR.position.set(0.2, 0.6, 0.24);
    hR.scale.y = 0.72; // battle-notched horn
    hR.rotation.set(-0.82, 0, -0.44);
    const eyeGeo = new THREE.SphereGeometry(0.052, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.solarGoldGlowMat);
    eL.position.set(-0.14, 0.38, 0.7);
    const eR = new THREE.Mesh(eyeGeo, p.solarGoldGlowMat);
    eR.position.set(0.14, 0.38, 0.7);
    const throatCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), p.solarGoldGlowMat);
    throatCore.position.set(0, 0.22, 0.68);
    head.add(hL, hR, eL, eR, throatCore);
    // Wing-spar talon hooks for fierce silhouette
    if (refs.wings) {
      const talonGeo = new THREE.ConeGeometry(0.055, 0.28, 4);
      const tL = new THREE.Mesh(talonGeo, p.agedBoneMat);
      tL.position.set(-1.12, 0.28, 0.04);
      tL.rotation.z = 0.35;
      const tR = new THREE.Mesh(talonGeo, p.agedBoneMat);
      tR.position.set(1.12, 0.28, 0.04);
      tR.rotation.z = -0.35;
      refs.wings[0].add(tL);
      refs.wings[1].add(tR);
    }
    // Spiked tail mace
    if (refs.tail) {
      const mace = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), p.wyrmGoldScaleMat);
      mace.position.set(0, 0.14, -1.06);
      refs.tail.add(mace);
    }
    const aura = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.62, 24), p.solarHaloMat);
    aura.rotation.x = -Math.PI * 0.5;
    aura.position.y = 0.1;
    aura.name = 'realisticBossAura';
    aura.userData.spinSpeed = 0.36;
    refs.body.add(aura);
    animatedExtras.push(aura);
    return animatedExtras;
  }

  // pyre_lord_ignaroth (Lv.32 Volcanic Raid Boss)
  const chestCore = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), p.obsidianCrackMat);
  chestCore.position.set(0, 0.14, 0.18);
  chestCore.scale.set(1.18, 0.94, 0.68);
  const spireGeo = new THREE.ConeGeometry(0.1, 0.48, 5);
  const spL = new THREE.Mesh(spireGeo, p.obsidianCrackMat);
  spL.position.set(-0.62, 0.52, -0.02);
  spL.rotation.z = 0.54;
  const spR = new THREE.Mesh(spireGeo, p.obsidianCrackMat);
  spR.position.set(0.62, 0.52, -0.02);
  spR.rotation.z = -0.54;
  torso.add(chestCore, spL, spR);

  // Fiery volcanic halo behind head
  const haloGrp = new THREE.Group();
  haloGrp.position.set(0, 0.26, -0.36);
  haloGrp.name = 'realisticBossHalo';
  haloGrp.userData.spinSpeed = 0.64;
  const hRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.044, 6, 20), p.obsidianCrackMat);
  const hGlow = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.64, 20), p.emberAuraMat);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.3, 4), p.crimsonGlowMat);
    spike.position.set(Math.cos(a) * 0.82, Math.sin(a) * 0.82, 0);
    spike.rotation.z = a - Math.PI * 0.5;
    haloGrp.add(spike);
  }
  haloGrp.add(hRing, hGlow);
  head.add(haloGrp);
  animatedExtras.push(haloGrp);

  // Asymmetric snapped blazing ram horn & molten eyes
  const hornGeo = new THREE.ConeGeometry(0.095, 0.54, 6);
  const hL = new THREE.Mesh(hornGeo, p.obsidianCrackMat);
  hL.position.set(-0.24, 0.34, 0.04);
  hL.rotation.set(0.26, 0, 0.44);
  const hR = new THREE.Mesh(hornGeo, p.obsidianCrackMat);
  hR.position.set(0.24, 0.26, 0.04);
  hR.scale.y = 0.56;
  hR.rotation.set(0.24, 0, -0.4);
  const hMagma = new THREE.Mesh(new THREE.SphereGeometry(0.062, 6, 5), p.crimsonGlowMat);
  hMagma.position.set(0.3, 0.38, 0.06);
  const eyeGeo = new THREE.SphereGeometry(0.056, 6, 5);
  const eL = new THREE.Mesh(eyeGeo, p.crimsonGlowMat);
  eL.position.set(-0.13, 0.08, 0.3);
  const eR = new THREE.Mesh(eyeGeo, p.crimsonGlowMat);
  eR.position.set(0.13, 0.08, 0.3);
  head.add(hL, hR, hMagma, eL, eR);

  if (refs.leftArm && detailLevel >= 2) {
    addChainLinkStrip(refs.leftArm, p.darkChainMat, -0.06, -0.54, 0.08, 4, -0.1);
  }
  if (refs.rightArm && detailLevel >= 2) {
    addChainLinkStrip(refs.rightArm, p.darkChainMat, 0.06, -0.54, 0.08, 4, 0.14);
  }

  const floorAura = new THREE.Mesh(new THREE.RingGeometry(1.18, 1.72, 24), p.emberAuraMat);
  floorAura.rotation.x = -Math.PI * 0.5;
  floorAura.position.y = 0.11;
  floorAura.name = 'realisticBossAura';
  floorAura.userData.spinSpeed = 0.62;
  refs.body.add(floorAura);
  animatedExtras.push(floorAura);

  return animatedExtras;
}
