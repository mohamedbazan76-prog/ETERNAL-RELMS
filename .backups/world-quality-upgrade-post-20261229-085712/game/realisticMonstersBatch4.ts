import * as THREE from 'three';
import type { ProceduralMaterialLibrary } from './materials';
import type { RealisticRigRefs } from './realisticMonstersBatch1';
import { getRealisticMonsterMaterialPack } from './realisticMonsterTextures';

export const REALISTIC_BATCH_4_IDS = [
  'reef_stalker',
  'corsair_deckhand',
  'fire_imp',
  'minotaur_mage',
  'spectral_knight',
  'venom_hydra',
  'ironjaw_champion',
  'orc_warlord',
  'minotaur_overlord',
  'dread_lord_valthor',
] as const;

export type RealisticBatch4Id = (typeof REALISTIC_BATCH_4_IDS)[number];

export function isRealisticBatch4MonsterId(id: string): id is RealisticBatch4Id {
  return (REALISTIC_BATCH_4_IDS as readonly string[]).includes(id);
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
 * Purely additive realism pass for Batch 4 (10 monsters: coastal/pirate/infernal/undead + 3-headed Venom Hydra + 4 warlord/overlord/dread bosses).
 * Preserves stats, HP, damage, XP, loot, spawns, hitboxes, saves, and "classic" models 100% untouched.
 */
export function applyRealisticMonsterBatch4Upgrade(
  monsterId: string,
  refs: RealisticRigRefs,
  libs: ProceduralMaterialLibrary,
  detailLevel: 1 | 2 | 3
): THREE.Object3D[] {
  if (!isRealisticBatch4MonsterId(monsterId)) return [];
  const p = getRealisticMonsterMaterialPack(libs);
  const animatedExtras: THREE.Object3D[] = [];
  const torso = refs.torso ?? refs.body;
  const head = refs.head ?? refs.body;

  if (monsterId === 'reef_stalker') {
    // Barnacle-encrusted wet dorsal fin blades & coral crest
    const finGeo = new THREE.ConeGeometry(0.052, 0.3, 4);
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(finGeo, p.reefScaleMat);
      fin.position.set(0, 0.34 - i * 0.14, -0.24);
      fin.rotation.x = -0.62;
      torso.add(fin);
    }
    const barnacleGeo = new THREE.CylinderGeometry(0.032, 0.058, 0.07, 6);
    for (const [bx, by, bz] of [
      [-0.24, 0.22, -0.1],
      [0.24, 0.12, 0.14],
    ]) {
      const bn = new THREE.Mesh(barnacleGeo, p.agedBoneMat);
      bn.position.set(bx, by, bz);
      torso.add(bn);
    }
    // Sea-foam predator eyes + notched jaw barb
    const eyeGeo = new THREE.SphereGeometry(0.042, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eL.position.set(-0.11, 0.08, 0.25);
    const eR = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eR.position.set(0.11, 0.08, 0.25);
    head.add(eL, eR);
    if (refs.tail) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.26, 4), p.reefScaleMat);
      fin.position.set(0, 0.14, -0.36);
      fin.rotation.x = -0.52;
      refs.tail.add(fin);
    }
    return animatedExtras;
  }

  if (monsterId === 'corsair_deckhand') {
    // Tarnished brass pauldron buckle, scarred torso & tattered sea-shawl
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.06), p.gildedBronzeMat);
    buckle.position.set(0, -0.04, 0.26);
    torso.add(buckle);
    addScarStreak(torso, p.driedWoundMat, -0.1, 0.16, 0.26, 0.34, -0.52);
    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, 0.24, 0.12, 0.22, 3, 0.14);
      const sash = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.72), p.tornBannerMat);
      sash.position.set(-0.14, -0.04, -0.26);
      sash.rotation.x = 0.2;
      sash.name = 'realisticCloth';
      torso.add(sash);
      animatedExtras.push(sash);
    }
    // Iron ear-ring, cutlass cheek scar & amber glinting eye (asymmetric scarred brow)
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.011, 5, 8), p.gildedBronzeMat);
    hoop.position.set(-0.28, -0.02, 0.02);
    addScarStreak(head, p.driedWoundMat, 0.1, 0.04, 0.26, 0.22, -0.45);
    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 5), p.amberGlintMat);
    eL.position.set(-0.095, 0.06, 0.24);
    const eR = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 5), p.amberGlintMat);
    eR.position.set(0.095, 0.055, 0.235);
    head.add(hoop, eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'fire_imp') {
    // Cracked magma ember chest shard, shoulder ember spikes & asymmetric snapped demon horn
    const ember = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), p.crimsonGlowMat);
    ember.position.set(0, 0.12, 0.24);
    for (const s of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), p.amberGlintMat);
      sh.position.set(s * 0.26, 0.22, 0.02);
      torso.add(sh);
    }
    torso.add(ember);
    const hL = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.28, 5), p.obsidianCrackMat);
    hL.position.set(-0.14, 0.26, 0.04);
    hL.rotation.set(0.24, 0, 0.42);
    const hR = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.28, 5), p.obsidianCrackMat);
    hR.position.set(0.14, 0.22, 0.04);
    hR.scale.y = 0.56;
    hR.rotation.set(0.22, 0, -0.38);
    const eyeGeo = new THREE.SphereGeometry(0.04, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eL.position.set(-0.09, 0.06, 0.22);
    const eR = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eR.position.set(0.09, 0.06, 0.22);
    head.add(hL, hR, eL, eR);
    if (refs.wings) {
      const clawGeo = new THREE.ConeGeometry(0.036, 0.18, 4);
      const cL = new THREE.Mesh(clawGeo, p.obsidianCrackMat);
      cL.position.set(-0.42, 0.22, 0.02);
      cL.rotation.z = 0.45;
      const cR = new THREE.Mesh(clawGeo, p.obsidianCrackMat);
      cR.position.set(0.42, 0.22, 0.02);
      cR.rotation.z = -0.45;
      refs.wings[0].add(cL);
      refs.wings[1].add(cR);
    }
    if (refs.tail) {
      const stinger = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 4), p.crimsonGlowMat);
      stinger.position.set(0, 0.06, -0.44);
      stinger.rotation.x = -Math.PI * 0.4;
      refs.tail.add(stinger);
    }
    return animatedExtras;
  }

  if (monsterId === 'minotaur_mage') {
    // Arcane skull-talismans, nose ring & glowing violet spell-core
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), p.arcaneVioletGlowMat);
    crystal.position.set(0, 0.16, 0.29);
    torso.add(crystal);
    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.gildedBronzeMat, -0.26, 0.16, 0.25, 3, -0.15);
      const stole = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.84), p.frayedLinenMat);
      stole.position.set(0, 0.08, -0.3);
      stole.rotation.x = 0.2;
      stole.name = 'realisticCloth';
      torso.add(stole);
      animatedExtras.push(stole);
    }
    const noseRing = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.017, 6, 10), p.gildedBronzeMat);
    noseRing.position.set(0, -0.1, 0.33);
    noseRing.rotation.x = 0.3;
    const runeBand = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 5, 8), p.arcaneVioletGlowMat);
    runeBand.position.set(0.26, 0.25, 0.04);
    runeBand.rotation.z = -0.7;
    const eyeGeo = new THREE.SphereGeometry(0.044, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.arcaneVioletGlowMat);
    eL.position.set(-0.11, 0.08, 0.28);
    const eR = new THREE.Mesh(eyeGeo, p.arcaneVioletGlowMat);
    eR.position.set(0.11, 0.08, 0.28);
    head.add(noseRing, runeBand, eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'spectral_knight') {
    // Exposed ghostly ribcage inside translucent armor + fluttering ectoplasm shroud + teal halo
    const ribGeo = new THREE.TorusGeometry(0.22, 0.02, 5, 10, Math.PI * 1.12);
    for (let i = 0; i < 3; i++) {
      const rib = new THREE.Mesh(ribGeo, p.agedBoneMat);
      rib.position.set(0, 0.16 - i * 0.11, 0.04);
      rib.rotation.x = Math.PI * 0.5;
      rib.rotation.z = Math.PI * 0.94;
      torso.add(rib);
    }
    const soulHeart = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), p.cyanSoulGlowMat);
    soulHeart.position.set(0, 0.1, 0.23);
    torso.add(soulHeart);
    if (detailLevel >= 2) {
      const mist = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.92), p.spectralMistMat);
      mist.position.set(0, 0.04, -0.31);
      mist.rotation.x = 0.22;
      mist.name = 'realisticCloth';
      torso.add(mist);
      animatedExtras.push(mist);
    }
    const eyeGeo = new THREE.SphereGeometry(0.044, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eL.position.set(-0.1, 0.06, 0.25);
    const eR = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eR.position.set(0.1, 0.06, 0.25);
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'venom_hydra') {
    // Armored emerald osteoderm flank plates + glowing venom dorsal sacs + triple-head fangs & dripping venom
    const plateGeo = new THREE.BoxGeometry(0.2, 0.12, 0.22);
    for (let i = 0; i < 4; i++) {
      for (const sx of [-1, 1]) {
        const plate = new THREE.Mesh(plateGeo, p.glossyChitinMat);
        plate.position.set(sx * 0.28, 0.26 - i * 0.03, 0.26 - i * 0.26);
        plate.rotation.z = -sx * 0.48;
        torso.add(plate);
      }
      const sac = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 5), p.venomSlimeMat);
      sac.position.set(0, 0.42 - i * 0.04, 0.22 - i * 0.22);
      torso.add(sac);
    }
    // Three hydra heads at (-0.34, 0.28, 0.42), (0, 0.44, 0.48), (+0.34, 0.28, 0.42)
    const headOffsets: Array<[number, number, number]> = [
      [-0.34, 0.28, 0.42],
      [0, 0.44, 0.48],
      [0.34, 0.28, 0.42],
    ];
    for (const [ox, oy, oz] of headOffsets) {
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.046, 6, 5), p.venomGlowMat);
        eye.position.set(ox + sx * 0.12, oy + 0.06, oz + 0.32);
        const drip = new THREE.Mesh(new THREE.SphereGeometry(0.038, 5, 4), p.venomSlimeMat);
        drip.position.set(ox + sx * 0.09, oy - 0.18, oz + 0.38);
        drip.scale.set(0.75, 1.5, 0.75);
        head.add(eye, drip);
      }
    }
    if (refs.tail) {
      const barb = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.32, 4), p.venomGlowMat);
      barb.position.set(0, 0.14, -1.08);
      barb.rotation.x = -Math.PI * 0.45;
      refs.tail.add(barb);
    }
    return animatedExtras;
  }

  if (monsterId === 'ironjaw_champion') {
    // Riveted dread iron jaw-guard + jagged trophy skull shoulder spikes + arena chains
    const pauldronGeo = new THREE.ConeGeometry(0.075, 0.36, 5);
    const sL = new THREE.Mesh(pauldronGeo, p.rustedIronMat);
    sL.position.set(-0.62, 0.46, 0);
    sL.rotation.z = 0.6;
    const sR1 = new THREE.Mesh(pauldronGeo, p.rustedIronMat);
    sR1.position.set(0.62, 0.44, 0);
    sR1.rotation.z = -0.6;
    const sR2 = new THREE.Mesh(pauldronGeo, p.agedBoneMat);
    sR2.position.set(0.56, 0.36, 0.16);
    sR2.scale.y = 0.62;
    sR2.rotation.set(0.32, 0, -0.54);
    torso.add(sL, sR1, sR2);
    addScarStreak(torso, p.driedWoundMat, 0.12, 0.14, 0.38, 0.46, 0.65);
    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, -0.36, 0.16, 0.3, 4, -0.14);
      addChainLinkStrip(torso, p.darkChainMat, 0.36, 0.16, 0.3, 4, 0.14);
    }
    // Iron jaw plate & blazing amber boss eyes
    const jawGuard = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.18), p.rustedIronMat);
    jawGuard.position.set(0, -0.14, 0.25);
    const eyeGeo = new THREE.SphereGeometry(0.048, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eL.position.set(-0.12, 0.08, 0.3);
    const eR = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eR.position.set(0.12, 0.08, 0.3);
    head.add(jawGuard, eL, eR);
    const aura = new THREE.Mesh(new THREE.RingGeometry(1.04, 1.48, 20), p.emberAuraMat);
    aura.rotation.x = -Math.PI * 0.5;
    aura.position.y = 0.1;
    aura.name = 'realisticBossAura';
    aura.userData.spinSpeed = 0.46;
    refs.body.add(aura);
    animatedExtras.push(aura);
    return animatedExtras;
  }

  if (monsterId === 'orc_warlord') {
    // Massive horned spiked war-pauldrons + dual torn war banners + broken war-tusk & crimson boss eyes
    const spikeGeo = new THREE.ConeGeometry(0.072, 0.38, 5);
    for (const sx of [-1, 1]) {
      const sp = new THREE.Mesh(spikeGeo, p.rustedIronMat);
      sp.position.set(sx * 0.62, 0.48, -0.02);
      sp.rotation.z = -sx * 0.62;
      const trophy = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), p.agedBoneMat);
      trophy.position.set(sx * 0.56, 0.38, 0.14);
      torso.add(sp, trophy);
    }
    addScarStreak(torso, p.driedWoundMat, -0.14, 0.16, 0.38, 0.44, -0.58);
    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, -0.34, 0.16, 0.3, 4, -0.14);
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 1.12), p.tornBannerMat);
      banner.position.set(0, 0.78, -0.38);
      banner.rotation.x = 0.16;
      banner.name = 'realisticCloth';
      torso.add(banner);
      animatedExtras.push(banner);
    }
    const eyeGeo = new THREE.SphereGeometry(0.048, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.crimsonGlowMat);
    eL.position.set(-0.12, 0.08, 0.3);
    const eR = new THREE.Mesh(eyeGeo, p.crimsonGlowMat);
    eR.position.set(0.12, 0.08, 0.3);
    const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.18, 4), p.yellowToothMat);
    tusk.position.set(0.12, -0.15, 0.32);
    tusk.scale.y = 0.7;
    head.add(eL, eR, tusk);
    const aura = new THREE.Mesh(new THREE.RingGeometry(1.06, 1.54, 22), p.shadowAuraMat);
    aura.rotation.x = -Math.PI * 0.5;
    aura.position.y = 0.1;
    aura.name = 'realisticBossAura';
    aura.userData.spinSpeed = 0.5;
    refs.body.add(aura);
    animatedExtras.push(aura);
    return animatedExtras;
  }

  if (monsterId === 'minotaur_overlord') {
    // Ornate gilded bronze shoulder crests, nose ring & bronze-banded colossal bull horns
    const noseRing = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.022, 6, 12), p.gildedBronzeMat);
    noseRing.position.set(0, -0.11, 0.36);
    noseRing.rotation.x = 0.32;
    for (const sx of [-1, 1]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.022, 5, 8), p.gildedBronzeMat);
      band.position.set(sx * 0.3, 0.28, 0.04);
      band.rotation.z = -sx * 0.72;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.048, 6, 5), p.amberGlintMat);
      eye.position.set(sx * 0.12, 0.08, 0.3);
      head.add(band, eye);
    }
    head.add(noseRing);
    const crestGeo = new THREE.ConeGeometry(0.085, 0.38, 5);
    const cL = new THREE.Mesh(crestGeo, p.gildedBronzeMat);
    cL.position.set(-0.64, 0.48, 0);
    cL.rotation.z = 0.58;
    const cR = new THREE.Mesh(crestGeo, p.gildedBronzeMat);
    cR.position.set(0.64, 0.48, 0);
    cR.rotation.z = -0.58;
    torso.add(cL, cR);
    addScarStreak(torso, p.driedWoundMat, 0.14, 0.14, 0.38, 0.48, 0.52);
    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, -0.36, 0.16, 0.3, 4, -0.15);
      const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 1.06), p.crimsonVelvetMat);
      cape.position.set(0, 0.12, -0.38);
      cape.rotation.x = 0.18;
      cape.name = 'realisticCloth';
      torso.add(cape);
      animatedExtras.push(cape);
    }
    const aura = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.6, 22), p.solarHaloMat);
    aura.rotation.x = -Math.PI * 0.5;
    aura.position.y = 0.1;
    aura.name = 'realisticBossAura';
    aura.userData.spinSpeed = -0.42;
    refs.body.add(aura);
    animatedExtras.push(aura);
    return animatedExtras;
  }

  // dread_lord_valthor (Lv.28 Winged Dread Boss)
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), p.arcaneVioletGlowMat);
  core.position.set(0, 0.16, 0.3);
  const spireGeo = new THREE.ConeGeometry(0.09, 0.44, 5);
  const spL = new THREE.Mesh(spireGeo, p.rustedIronMat);
  spL.position.set(-0.6, 0.5, -0.02);
  spL.rotation.z = 0.54;
  const spR = new THREE.Mesh(spireGeo, p.rustedIronMat);
  spR.position.set(0.6, 0.5, -0.02);
  spR.rotation.z = -0.54;
  torso.add(core, spL, spR);

  if (detailLevel >= 2) {
    addChainLinkStrip(torso, p.darkChainMat, -0.34, 0.18, 0.28, 4, -0.14);
    const mantle = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 1.04), p.crimsonVelvetMat);
    mantle.position.set(0, 0.1, -0.36);
    mantle.rotation.x = 0.2;
    mantle.name = 'realisticCloth';
    torso.add(mantle);
    animatedExtras.push(mantle);
  }

  // Rotating violet-obsidian dread halo behind helmeted head
  const haloGrp = new THREE.Group();
  haloGrp.position.set(0, 0.26, -0.34);
  haloGrp.name = 'realisticBossHalo';
  haloGrp.userData.spinSpeed = -0.58;
  const hRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.04, 6, 20), p.gildedBronzeMat);
  const hGlow = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.63, 20), p.violetAuraMat);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const shard = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.3, 4), p.arcaneVioletGlowMat);
    shard.position.set(Math.cos(a) * 0.82, Math.sin(a) * 0.82, 0);
    shard.rotation.z = a - Math.PI * 0.5;
    haloGrp.add(shard);
  }
  haloGrp.add(hRing, hGlow);
  head.add(haloGrp);
  animatedExtras.push(haloGrp);

  const eyeGeo = new THREE.SphereGeometry(0.052, 6, 5);
  const eL = new THREE.Mesh(eyeGeo, p.arcaneVioletGlowMat);
  eL.position.set(-0.12, 0.08, 0.29);
  const eR = new THREE.Mesh(eyeGeo, p.arcaneVioletGlowMat);
  eR.position.set(0.12, 0.08, 0.29);
  head.add(eL, eR);

  if (refs.wings) {
    const clawGeo = new THREE.ConeGeometry(0.052, 0.26, 4);
    const wL = new THREE.Mesh(clawGeo, p.agedBoneMat);
    wL.position.set(-0.78, 0.28, 0.02);
    wL.rotation.z = 0.42;
    const wR = new THREE.Mesh(clawGeo, p.agedBoneMat);
    wR.position.set(0.78, 0.28, 0.02);
    wR.rotation.z = -0.42;
    refs.wings[0].add(wL);
    refs.wings[1].add(wR);
  }

  const floorAura = new THREE.Mesh(new THREE.RingGeometry(1.14, 1.66, 24), p.violetAuraMat);
  floorAura.rotation.x = -Math.PI * 0.5;
  floorAura.position.y = 0.11;
  floorAura.name = 'realisticBossAura';
  floorAura.userData.spinSpeed = 0.58;
  refs.body.add(floorAura);
  animatedExtras.push(floorAura);

  return animatedExtras;
}
