import * as THREE from 'three';
import type { ProceduralMaterialLibrary } from './materials';
import type { RealisticRigRefs } from './realisticMonstersBatch1';
import { getRealisticMonsterMaterialPack } from './realisticMonsterTextures';

export const REALISTIC_BATCH_5_IDS = [
  'soot_pick_goblin_sapper',
  'orc_siege_arbalest',
  'minotaur_archer',
  'vampire_spawn',
  'magma_golem',
  'frost_drake',
  'abyssal_fiend',
  'spellweaver_lich',
  'obsidian_dread_knight',
  'aether_orc_warlord',
] as const;

export type RealisticBatch5Id = (typeof REALISTIC_BATCH_5_IDS)[number];

export function isRealisticBatch5MonsterId(id: string): id is RealisticBatch5Id {
  return (REALISTIC_BATCH_5_IDS as readonly string[]).includes(id);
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
 * Purely additive realism pass for Batch 5 (10 monsters: sappers/arbalests/archers/vampires/golems/drakes/hellhounds + 3 high-tier raid bosses).
 * Preserves stats, HP, damage, XP, loot, spawns, hitboxes, saves, and "classic" models 100% untouched.
 */
export function applyRealisticMonsterBatch5Upgrade(
  monsterId: string,
  refs: RealisticRigRefs,
  libs: ProceduralMaterialLibrary,
  detailLevel: 1 | 2 | 3
): THREE.Object3D[] {
  if (!isRealisticBatch5MonsterId(monsterId)) return [];
  const p = getRealisticMonsterMaterialPack(libs);
  const animatedExtras: THREE.Object3D[] = [];
  const torso = refs.torso ?? refs.body;
  const head = refs.head ?? refs.body;

  if (monsterId === 'soot_pick_goblin_sapper') {
    // Iron-banded powder keg satchel strapped to back + ember fuse spark
    const keg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.34, 8), p.rustedIronMat);
    keg.position.set(0, 0.14, -0.26);
    keg.rotation.z = 0.28;
    const fuse = new THREE.Mesh(new THREE.SphereGeometry(0.048, 6, 5), p.amberGlintMat);
    fuse.position.set(0.08, 0.32, -0.26);
    torso.add(keg, fuse);
    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, -0.18, 0.16, 0.2, 3, -0.14);
    }
    // Brass miner headlamp visor & blazing amber eyes
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.08, 6), p.amberGlintMat);
    lamp.position.set(0, 0.22, 0.22);
    lamp.rotation.x = Math.PI * 0.5;
    const eyeGeo = new THREE.SphereGeometry(0.04, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eL.position.set(-0.095, 0.07, 0.23);
    const eR = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eR.position.set(0.095, 0.07, 0.23);
    addScarStreak(head, p.driedWoundMat, 0.1, -0.02, 0.24, 0.16, 0.48);
    head.add(lamp, eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'orc_siege_arbalest') {
    // Riveted siege quiver with protruding iron bolts + asymmetric iron pauldron
    const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.52, 6), p.rustedIronMat);
    quiver.position.set(0.24, 0.18, -0.28);
    quiver.rotation.z = -0.34;
    torso.add(quiver);
    for (let i = -1; i <= 1; i++) {
      const bolt = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.16, 4), p.fangIvoryMat);
      bolt.position.set(0.32 + i * 0.04, 0.46, -0.28);
      bolt.rotation.z = -0.34;
      torso.add(bolt);
    }
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.26, 5), p.rustedIronMat);
    spike.position.set(-0.56, 0.4, 0);
    spike.rotation.z = 0.62;
    torso.add(spike);
    addScarStreak(torso, p.driedWoundMat, -0.1, 0.14, 0.34, 0.38, -0.52);
    // Siege visor strap & amber glinting eyes
    const eyeGeo = new THREE.SphereGeometry(0.044, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eL.position.set(-0.12, 0.08, 0.28);
    const eR = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eR.position.set(0.12, 0.08, 0.28);
    const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.14, 4), p.yellowToothMat);
    tusk.position.set(0.11, -0.14, 0.3);
    head.add(eL, eR, tusk);
    return animatedExtras;
  }

  if (monsterId === 'minotaur_archer') {
    // Bone-tipped war quiver across back + bronze horn band & nose ring
    const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.48, 6), p.scarredHideMat);
    quiver.position.set(-0.22, 0.2, -0.28);
    quiver.rotation.z = 0.36;
    torso.add(quiver);
    for (let i = -1; i <= 1; i++) {
      const shaft = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.15, 4), p.agedBoneMat);
      shaft.position.set(-0.31 + i * 0.038, 0.46, -0.28);
      shaft.rotation.z = 0.36;
      torso.add(shaft);
    }
    addScarStreak(torso, p.driedWoundMat, 0.12, 0.12, 0.3, 0.34, 0.56);
    const noseRing = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.017, 6, 10), p.gildedBronzeMat);
    noseRing.position.set(0, -0.1, 0.33);
    noseRing.rotation.x = 0.3;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.018, 5, 8), p.rustedIronMat);
    band.position.set(-0.26, 0.25, 0.04);
    band.rotation.z = 0.7;
    const eyeGeo = new THREE.SphereGeometry(0.042, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eL.position.set(-0.11, 0.08, 0.28);
    const eR = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eR.position.set(0.11, 0.08, 0.28);
    head.add(noseRing, band, eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'vampire_spawn') {
    // Tattered crimson velvet collar + fluttering blood-stained cloak strip + fangs
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.28, 0.05), p.crimsonVelvetMat);
    collar.position.set(0, 0.38, -0.2);
    collar.rotation.x = -0.24;
    torso.add(collar);
    if (detailLevel >= 2) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.86), p.crimsonVelvetMat);
      strip.position.set(0, 0.04, -0.32);
      strip.rotation.x = 0.2;
      strip.name = 'realisticCloth';
      torso.add(strip);
      animatedExtras.push(strip);
    }
    addScarStreak(torso, p.driedWoundMat, -0.08, 0.14, 0.26, 0.3, -0.5);
    const fangGeo = new THREE.ConeGeometry(0.022, 0.095, 4);
    const fL = new THREE.Mesh(fangGeo, p.fangIvoryMat);
    fL.position.set(-0.058, -0.085, 0.25);
    fL.rotation.x = Math.PI;
    const fR = new THREE.Mesh(fangGeo, p.fangIvoryMat);
    fR.position.set(0.058, -0.085, 0.25);
    fR.rotation.x = Math.PI;
    const eyeGeo = new THREE.SphereGeometry(0.042, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.crimsonGlowMat);
    eL.position.set(-0.095, 0.07, 0.24);
    const eR = new THREE.Mesh(eyeGeo, p.crimsonGlowMat);
    eR.position.set(0.095, 0.07, 0.24);
    head.add(fL, fR, eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'magma_golem') {
    // Cracked obsidian boulder pauldrons + exposed molten lava chest heart + glowing visor cracks
    const chestCore = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), p.obsidianCrackMat);
    chestCore.position.set(0, 0.14, 0.18);
    chestCore.scale.set(1.15, 0.9, 0.65);
    const spireGeo = new THREE.ConeGeometry(0.11, 0.48, 5);
    const spL = new THREE.Mesh(spireGeo, p.obsidianCrackMat);
    spL.position.set(-0.56, 0.48, -0.02);
    spL.rotation.z = 0.52;
    const spR = new THREE.Mesh(spireGeo, p.obsidianCrackMat);
    spR.position.set(0.56, 0.42, -0.04);
    spR.scale.y = 0.78;
    spR.rotation.z = -0.48;
    const lavaHeart = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), p.crimsonGlowMat);
    lavaHeart.position.set(0, 0.12, 0.31);
    torso.add(chestCore, spL, spR, lavaHeart);
    const eyeGeo = new THREE.SphereGeometry(0.048, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.crimsonGlowMat);
    eL.position.set(-0.12, 0.08, 0.29);
    const eR = new THREE.Mesh(eyeGeo, p.crimsonGlowMat);
    eR.position.set(0.12, 0.08, 0.29);
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'frost_drake') {
    // Translucent frost crystal flank plates + icy throat breath core + glacial wing-spar claws
    const plateGeo = new THREE.BoxGeometry(0.18, 0.11, 0.2);
    for (let i = 0; i < 4; i++) {
      for (const sx of [-1, 1]) {
        const plate = new THREE.Mesh(plateGeo, p.frostCrystalMat);
        plate.position.set(sx * 0.26, 0.26 - i * 0.03, 0.24 - i * 0.25);
        plate.rotation.z = -sx * 0.48;
        torso.add(plate);
      }
    }
    const throat = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), p.cyanSoulGlowMat);
    throat.position.set(0, 0.22, 0.66);
    const eyeGeo = new THREE.SphereGeometry(0.048, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eL.position.set(-0.13, 0.38, 0.69);
    const eR = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eR.position.set(0.13, 0.38, 0.69);
    head.add(throat, eL, eR);
    if (refs.wings) {
      const talonGeo = new THREE.ConeGeometry(0.052, 0.26, 4);
      const tL = new THREE.Mesh(talonGeo, p.frostCrystalMat);
      tL.position.set(-1.1, 0.26, 0.04);
      tL.rotation.z = 0.34;
      const tR = new THREE.Mesh(talonGeo, p.frostCrystalMat);
      tR.position.set(1.1, 0.26, 0.04);
      tR.rotation.z = -0.34;
      refs.wings[0].add(tL);
      refs.wings[1].add(tR);
    }
    if (refs.tail) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.32, 4), p.frostCrystalMat);
      spike.position.set(0, 0.14, -1.08);
      spike.rotation.x = -Math.PI * 0.44;
      refs.tail.add(spike);
    }
    return animatedExtras;
  }

  if (monsterId === 'abyssal_fiend') {
    // Cracked obsidian shoulder ribs + spiked iron collar chain + blazing hellhound fangs & eyes
    const ribGeo = new THREE.BoxGeometry(0.16, 0.09, 0.22);
    for (let i = 0; i < 3; i++) {
      for (const sx of [-1, 1]) {
        const plate = new THREE.Mesh(ribGeo, p.obsidianCrackMat);
        plate.position.set(sx * 0.28, 0.14 - i * 0.03, 0.24 - i * 0.24);
        plate.rotation.z = -sx * 0.42;
        torso.add(plate);
      }
    }
    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, 0, -0.02, 0.46, 3, 0);
    }
    const fangGeo = new THREE.ConeGeometry(0.028, 0.13, 4);
    const fL = new THREE.Mesh(fangGeo, p.fangIvoryMat);
    fL.position.set(-0.075, -0.08, 0.4);
    fL.rotation.x = Math.PI + 0.12;
    const fR = new THREE.Mesh(fangGeo, p.fangIvoryMat);
    fR.position.set(0.075, -0.08, 0.4);
    fR.rotation.x = Math.PI + 0.12;
    const eyeGeo = new THREE.SphereGeometry(0.044, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.crimsonGlowMat);
    eL.position.set(-0.11, 0.09, 0.22);
    const eR = new THREE.Mesh(eyeGeo, p.crimsonGlowMat);
    eR.position.set(0.11, 0.09, 0.22);
    addScarStreak(head, p.driedWoundMat, 0.11, 0.04, 0.24, 0.2, 0.42, 0.28);
    head.add(fL, fR, eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'spellweaver_lich') {
    // Rotating astral crown-halo behind skull + exposed gilded ribcage & glowing aether phylactery
    const haloGrp = new THREE.Group();
    haloGrp.position.set(0, 0.24, -0.32);
    haloGrp.name = 'realisticBossHalo';
    haloGrp.userData.spinSpeed = 0.54;
    const hRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.036, 6, 20), p.aetherPlateMat);
    const hGlow = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.63, 20), p.frostAuraMat);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rune = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), p.aetherBlueGlowMat);
      rune.position.set(Math.cos(a) * 0.78, Math.sin(a) * 0.78, 0);
      haloGrp.add(rune);
    }
    haloGrp.add(hRing, hGlow);
    head.add(haloGrp);
    animatedExtras.push(haloGrp);
    const eyeGeo = new THREE.SphereGeometry(0.048, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.aetherBlueGlowMat);
    eL.position.set(-0.1, 0.06, 0.24);
    const eR = new THREE.Mesh(eyeGeo, p.aetherBlueGlowMat);
    eR.position.set(0.1, 0.06, 0.24);
    head.add(eL, eR);
    const ribGeo = new THREE.TorusGeometry(0.24, 0.024, 5, 10, Math.PI * 1.12);
    for (let i = 0; i < 3; i++) {
      const rib = new THREE.Mesh(ribGeo, p.gildedBronzeMat);
      rib.position.set(0, 0.16 - i * 0.11, 0.06);
      rib.rotation.x = Math.PI * 0.5;
      rib.rotation.z = Math.PI * 0.94;
      torso.add(rib);
    }
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), p.aetherBlueGlowMat);
    core.position.set(0, 0.1, 0.24);
    torso.add(core);
    if (detailLevel >= 2) {
      const cloak = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.92), p.aetherPlateMat);
      cloak.position.set(0, 0.06, -0.32);
      cloak.rotation.x = 0.2;
      cloak.name = 'realisticCloth';
      torso.add(cloak);
      animatedExtras.push(cloak);
    }
    const aura = new THREE.Mesh(new THREE.RingGeometry(1.02, 1.5, 22), p.frostAuraMat);
    aura.rotation.x = -Math.PI * 0.5;
    aura.position.y = 0.1;
    aura.name = 'realisticBossAura';
    aura.userData.spinSpeed = -0.48;
    refs.body.add(aura);
    animatedExtras.push(aura);
    return animatedExtras;
  }

  if (monsterId === 'obsidian_dread_knight') {
    // Cracked magma chestplate + spiked obsidian pauldrons + rotating dread halo & blazing ember visor
    const plate = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34, 0), p.obsidianCrackMat);
    plate.position.set(0, 0.16, 0.18);
    plate.scale.set(1.16, 0.92, 0.68);
    const spireGeo = new THREE.ConeGeometry(0.095, 0.44, 5);
    const spL = new THREE.Mesh(spireGeo, p.obsidianCrackMat);
    spL.position.set(-0.62, 0.5, -0.02);
    spL.rotation.z = 0.54;
    const spR = new THREE.Mesh(spireGeo, p.obsidianCrackMat);
    spR.position.set(0.62, 0.5, -0.02);
    spR.rotation.z = -0.54;
    torso.add(plate, spL, spR);
    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, -0.34, 0.18, 0.28, 4, -0.14);
      const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 1.04), p.crimsonVelvetMat);
      cape.position.set(0, 0.1, -0.36);
      cape.rotation.x = 0.2;
      cape.name = 'realisticCloth';
      torso.add(cape);
      animatedExtras.push(cape);
    }
    const haloGrp = new THREE.Group();
    haloGrp.position.set(0, 0.26, -0.34);
    haloGrp.name = 'realisticBossHalo';
    haloGrp.userData.spinSpeed = 0.58;
    const hRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.04, 6, 20), p.obsidianCrackMat);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const shard = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.3, 4), p.crimsonGlowMat);
      shard.position.set(Math.cos(a) * 0.82, Math.sin(a) * 0.82, 0);
      shard.rotation.z = a - Math.PI * 0.5;
      haloGrp.add(shard);
    }
    haloGrp.add(hRing);
    head.add(haloGrp);
    animatedExtras.push(haloGrp);
    const eyeGeo = new THREE.SphereGeometry(0.052, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.crimsonGlowMat);
    eL.position.set(-0.12, 0.08, 0.29);
    const eR = new THREE.Mesh(eyeGeo, p.crimsonGlowMat);
    eR.position.set(0.12, 0.08, 0.29);
    head.add(eL, eR);
    const floorAura = new THREE.Mesh(new THREE.RingGeometry(1.16, 1.68, 24), p.emberAuraMat);
    floorAura.rotation.x = -Math.PI * 0.5;
    floorAura.position.y = 0.11;
    floorAura.name = 'realisticBossAura';
    floorAura.userData.spinSpeed = 0.6;
    refs.body.add(floorAura);
    animatedExtras.push(floorAura);
    return animatedExtras;
  }

  // aether_orc_warlord (Lv.56 Astral Warlord Raid Boss)
  const spikeGeo = new THREE.ConeGeometry(0.082, 0.42, 5);
  for (const sx of [-1, 1]) {
    const sp = new THREE.Mesh(spikeGeo, p.aetherPlateMat);
    sp.position.set(sx * 0.64, 0.5, -0.02);
    sp.rotation.z = -sx * 0.6;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), p.aetherBlueGlowMat);
    gem.position.set(sx * 0.58, 0.38, 0.14);
    torso.add(sp, gem);
  }
  const astralCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), p.aetherBlueGlowMat);
  astralCore.position.set(0, 0.16, 0.32);
  torso.add(astralCore);
  addScarStreak(torso, p.driedWoundMat, -0.14, 0.16, 0.38, 0.44, -0.58);
  if (detailLevel >= 2) {
    addChainLinkStrip(torso, p.gildedBronzeMat, -0.34, 0.16, 0.3, 4, -0.14);
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 1.15), p.aetherPlateMat);
    banner.position.set(0, 0.8, -0.38);
    banner.rotation.x = 0.16;
    banner.name = 'realisticCloth';
    torso.add(banner);
    animatedExtras.push(banner);
  }
  const haloGrp = new THREE.Group();
  haloGrp.position.set(0, 0.28, -0.34);
  haloGrp.name = 'realisticBossHalo';
  haloGrp.userData.spinSpeed = -0.5;
  const hRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.04, 6, 20), p.gildedBronzeMat);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), p.aetherBlueGlowMat);
    shard.position.set(Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0);
    haloGrp.add(shard);
  }
  haloGrp.add(hRing);
  head.add(haloGrp);
  animatedExtras.push(haloGrp);
  const eyeGeo = new THREE.SphereGeometry(0.05, 6, 5);
  const eL = new THREE.Mesh(eyeGeo, p.aetherBlueGlowMat);
  eL.position.set(-0.12, 0.08, 0.3);
  const eR = new THREE.Mesh(eyeGeo, p.aetherBlueGlowMat);
  eR.position.set(0.12, 0.08, 0.3);
  const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.19, 4), p.yellowToothMat);
  tusk.position.set(-0.12, -0.15, 0.32);
  tusk.scale.y = 0.68;
  head.add(eL, eR, tusk);
  const floorAura = new THREE.Mesh(new THREE.RingGeometry(1.12, 1.64, 24), p.frostAuraMat);
  floorAura.rotation.x = -Math.PI * 0.5;
  floorAura.position.y = 0.11;
  floorAura.name = 'realisticBossAura';
  floorAura.userData.spinSpeed = 0.52;
  refs.body.add(floorAura);
  animatedExtras.push(floorAura);

  return animatedExtras;
}
