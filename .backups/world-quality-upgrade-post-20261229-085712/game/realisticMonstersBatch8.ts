import * as THREE from 'three';
import type { ProceduralMaterialLibrary } from './materials';
import type { RealisticRigRefs } from './realisticMonstersBatch1';
import { getRealisticMonsterMaterialPack } from './realisticMonsterTextures';

export const REALISTIC_BATCH_8_IDS = [
  'delta_croc_snapper',
  'dustshell_scarab',
  'crystal_tunnel_beetle',
  'sandviper_stalker',
  'shadow_wolf',
  'desert_scarab',
  'canyon_brigand',
  'undead_knight',
  'sand_scorpion',
  'wetland_lotus_mage',
] as const;

export type RealisticBatch8Id = (typeof REALISTIC_BATCH_8_IDS)[number];

export function isRealisticBatch8MonsterId(id: string): id is RealisticBatch8Id {
  return (REALISTIC_BATCH_8_IDS as readonly string[]).includes(id);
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
 * Purely additive realism pass for Batch 8 (10 monsters: Nile delta ambushers, cave crystal beetles, scarabs, desert vipers, shadow wolves, scorpions, brigands & undead knights).
 * Preserves stats, HP, damage, XP, loot, spawns, hitboxes, saves, and "classic" models 100% untouched.
 */
export function applyRealisticMonsterBatch8Upgrade(
  monsterId: string,
  refs: RealisticRigRefs,
  libs: ProceduralMaterialLibrary,
  detailLevel: 1 | 2 | 3
): THREE.Object3D[] {
  if (!isRealisticBatch8MonsterId(monsterId)) return [];
  const p = getRealisticMonsterMaterialPack(libs);
  const animatedExtras: THREE.Object3D[] = [];
  const torso = refs.torso ?? refs.body;
  const head = refs.head ?? refs.body;

  if (monsterId === 'delta_croc_snapper') {
    // Crocodilian scute dorsal armor, swamp moss hide, elongated jaw snout with wet teeth & amber eyes
    const scuteGeo = new THREE.BoxGeometry(0.24, 0.12, 0.18);
    for (let i = 0; i < 3; i++) {
      const scute = new THREE.Mesh(scuteGeo, p.reefScaleMat);
      scute.position.set(0, 0.32 - i * 0.16, -0.25);
      scute.rotation.x = -0.3;
      torso.add(scute);
    }
    const mossL = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), p.trollMossMat);
    mossL.position.set(-0.46, 0.34, 0.02);
    const mossR = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), p.trollMossMat);
    mossR.position.set(0.46, 0.34, 0.02);
    const ooze = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.34, 0.04), p.swampOozeMat);
    ooze.position.set(0.12, 0.08, 0.27);
    torso.add(mossL, mossR, ooze);

    if (detailLevel >= 2) {
      const wrap = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.78), p.frayedLinenMat);
      wrap.position.set(0, 0.02, -0.31);
      wrap.rotation.x = 0.2;
      wrap.name = 'realisticCloth';
      torso.add(wrap);
      animatedExtras.push(wrap);
    }

    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.34), p.reefScaleMat);
    snout.position.set(0, -0.02, 0.28);
    head.add(snout);
    const toothGeo = new THREE.ConeGeometry(0.022, 0.11, 4);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.044, 6, 5), p.amberGlintMat);
      eye.position.set(sx * 0.12, 0.09, 0.22);
      const fang = new THREE.Mesh(toothGeo, p.fangIvoryMat);
      fang.position.set(sx * 0.09, -0.08, 0.4);
      fang.rotation.x = Math.PI;
      head.add(eye, fang);
    }
    return animatedExtras;
  }

  if (monsterId === 'dustshell_scarab') {
    // Asymmetric sandstone-pitted elytra plates, crustacean ridges, bronze mandibles & scarred carapace crack
    const plateGeo = new THREE.BoxGeometry(0.28, 0.12, 0.92);
    const elL = new THREE.Mesh(plateGeo, p.crustaceanShellMat);
    elL.position.set(-0.22, 0.32, -0.04);
    elL.rotation.z = 0.26;
    const elR = new THREE.Mesh(plateGeo, p.scarredHideMat);
    elR.position.set(0.22, 0.3, -0.04);
    elR.rotation.z = -0.24;
    addScarStreak(torso, p.driedWoundMat, 0.2, 0.36, 0.14, 0.42, 0.35, 0.4);
    torso.add(elL, elR);

    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), p.amberGlintMat);
    eL.position.set(-0.16, 0.08, 0.17);
    const eR = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), p.amberGlintMat);
    eR.position.set(0.16, 0.08, 0.17);
    const mandGeo = new THREE.ConeGeometry(0.04, 0.28, 4);
    for (const sx of [-1, 1]) {
      const mand = new THREE.Mesh(mandGeo, p.gildedBronzeMat);
      mand.position.set(sx * 0.15, -0.05, 0.3);
      mand.rotation.x = Math.PI * 0.5;
      mand.rotation.z = -sx * 0.22;
      head.add(mand);
    }
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'crystal_tunnel_beetle') {
    // Subterranean beetle-chitin carapace with glowing cyan crystal spires bursting from shoulders & back
    const carapace = new THREE.Mesh(new THREE.SphereGeometry(0.46, 8, 6), p.glossyChitinMat);
    carapace.scale.set(1.05, 1.15, 0.85);
    carapace.position.set(0, 0.12, -0.14);
    torso.add(carapace);

    const crystalGeo = new THREE.ConeGeometry(0.082, 0.42, 5);
    const spL = new THREE.Mesh(crystalGeo, p.frostCrystalMat);
    spL.position.set(-0.46, 0.4, -0.04);
    spL.rotation.z = 0.52;
    const spR = new THREE.Mesh(crystalGeo, p.frostCrystalMat);
    spR.position.set(0.46, 0.36, -0.04);
    spR.scale.y = 0.78;
    spR.rotation.z = -0.5;
    const dorsalCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), p.cyanSoulGlowMat);
    dorsalCore.position.set(0, 0.24, 0.26);
    torso.add(spL, spR, dorsalCore);

    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.34, 5), p.glossyChitinMat);
    horn.position.set(0, 0.24, 0.18);
    horn.rotation.x = 0.68;
    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), p.cyanSoulGlowMat);
    eL.position.set(-0.11, 0.06, 0.24);
    const eR = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), p.cyanSoulGlowMat);
    eR.position.set(0.11, 0.06, 0.24);
    const mandGeo = new THREE.ConeGeometry(0.032, 0.18, 4);
    for (const sx of [-1, 1]) {
      const m = new THREE.Mesh(mandGeo, p.fangIvoryMat);
      m.position.set(sx * 0.1, -0.06, 0.28);
      m.rotation.x = Math.PI * 0.48;
      head.add(m);
    }
    head.add(horn, eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'sandviper_stalker') {
    // Segmented dorsal cobra ridges, gilded Egyptian hood cowling, glistening venom droplets & eyes
    const scaleGeo = new THREE.BoxGeometry(0.2, 0.14, 0.1);
    for (let i = 0; i < 4; i++) {
      const sc = new THREE.Mesh(scaleGeo, i % 2 === 0 ? p.reefScaleMat : p.glossyChitinMat);
      sc.position.set(0, 0.26 + i * 0.24, 0.04 + i * 0.045);
      torso.add(sc);
    }

    const trimL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 0.14), p.gildedBronzeMat);
    trimL.position.set(-0.42, -0.06, -0.04);
    trimL.rotation.z = 0.14;
    const trimR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 0.14), p.gildedBronzeMat);
    trimR.position.set(0.42, -0.06, -0.04);
    trimR.rotation.z = -0.14;
    head.add(trimL, trimR);

    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.056, 6, 5), p.venomGlowMat);
      eye.position.set(sx * 0.14, 0.11, 0.18);
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.036, 5, 4), p.venomSlimeMat);
      drop.position.set(sx * 0.09, -0.22, 0.34);
      head.add(eye, drop);
    }
    return animatedExtras;
  }

  if (monsterId === 'shadow_wolf') {
    // Void-scarred dark wolf with obsidian fissure ridge, broken shackle collar, violet glare & ivory fangs
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.048, 5, 10), p.darkChainMat);
    collar.position.set(0, 0.16, 0.42);
    torso.add(collar);
    for (let i = 0; i < 4; i++) {
      const ridge = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.28, 4), p.obsidianCrackMat);
      ridge.position.set(0, 0.36 - i * 0.03, 0.24 - i * 0.2);
      ridge.rotation.x = -0.52;
      torso.add(ridge);
    }
    addScarStreak(torso, p.driedWoundMat, 0.31, 0.06, -0.04, 0.34, 0.42, Math.PI * 0.5);

    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.052, 6, 5), p.arcaneVioletGlowMat);
    eL.position.set(-0.11, 0.07, 0.21);
    const eR = new THREE.Mesh(new THREE.SphereGeometry(0.052, 6, 5), p.arcaneVioletGlowMat);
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

  if (monsterId === 'desert_scarab') {
    // Also upgrades alias gilded_scarab_hatcher: lapis & gilded elytra carapace plates, golden sun eyes & serrated mandibles
    const plateGeo = new THREE.BoxGeometry(0.28, 0.12, 0.94);
    const elL = new THREE.Mesh(plateGeo, p.lapisEnamelMat);
    elL.position.set(-0.22, 0.32, -0.04);
    elL.rotation.z = 0.26;
    const elR = new THREE.Mesh(plateGeo, p.gildedBronzeMat);
    elR.position.set(0.22, 0.3, -0.04);
    elR.rotation.z = -0.24;
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), p.solarGoldGlowMat);
    crest.position.set(0, 0.42, 0.16);
    torso.add(elL, elR, crest);

    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.054, 6, 5), p.solarGoldGlowMat);
      eye.position.set(sx * 0.16, 0.08, 0.17);
      const mand = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.3, 4), p.fangIvoryMat);
      mand.position.set(sx * 0.15, -0.04, 0.3);
      mand.rotation.x = Math.PI * 0.5;
      mand.rotation.z = -sx * 0.24;
      head.add(eye, mand);
    }
    return animatedExtras;
  }

  if (monsterId === 'canyon_brigand') {
    // Asymmetrical rusted-iron pauldron, chest slash wounds, trophy chain, fluttering crimson bandit cloak & scarred brow
    const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.26), p.rustedIronMat);
    pauldron.position.set(-0.46, 0.34, 0);
    pauldron.rotation.z = 0.28;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.06), p.gildedBronzeMat);
    buckle.position.set(0, -0.04, 0.26);
    torso.add(pauldron, buckle);
    addScarStreak(torso, p.driedWoundMat, 0.12, 0.14, 0.27, 0.36, 0.52);

    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, 0.24, 0.14, 0.24, 3, 0.14);
      const cloak = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.88), p.tornBannerMat);
      cloak.position.set(0, 0.04, -0.31);
      cloak.rotation.x = 0.2;
      cloak.name = 'realisticCloth';
      torso.add(cloak);
      animatedExtras.push(cloak);
    }

    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 5), p.amberGlintMat);
    eL.position.set(-0.095, 0.06, 0.24);
    const eR = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 5), p.amberGlintMat);
    eR.position.set(0.095, 0.06, 0.24);
    addScarStreak(head, p.driedWoundMat, -0.1, 0.03, 0.25, 0.22, -0.45);
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'undead_knight') {
    // Cracked dread-iron cuirass ribcage arches, shackle chains, crimson velvet cloak & blazing cyan skull eyes
    const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.28), p.rustedIronMat);
    pauldron.position.set(0.48, 0.35, 0);
    pauldron.rotation.z = -0.26;
    const ribGeo = new THREE.TorusGeometry(0.22, 0.022, 5, 10, Math.PI * 1.12);
    for (let i = 0; i < 3; i++) {
      const rib = new THREE.Mesh(ribGeo, p.agedBoneMat);
      rib.position.set(0, 0.16 - i * 0.1, 0.04);
      rib.rotation.x = Math.PI * 0.5;
      rib.rotation.z = Math.PI * 0.94;
      torso.add(rib);
    }
    torso.add(pauldron);
    addScarStreak(torso, p.driedWoundMat, -0.14, 0.14, 0.28, 0.34, -0.5);

    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, -0.24, 0.16, 0.24, 3, -0.14);
      const cloak = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.92), p.crimsonVelvetMat);
      cloak.position.set(0, 0.04, -0.32);
      cloak.rotation.x = 0.2;
      cloak.name = 'realisticCloth';
      torso.add(cloak);
      animatedExtras.push(cloak);
    }

    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.044, 6, 5), p.cyanSoulGlowMat);
    eL.position.set(-0.1, 0.06, 0.25);
    const eR = new THREE.Mesh(new THREE.SphereGeometry(0.044, 6, 5), p.cyanSoulGlowMat);
    eR.position.set(0.1, 0.06, 0.25);
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'sand_scorpion') {
    // Also upgrades alias chasm_stalker_scorpion: layered crustacean back ridges, serrated pincers & venom-dripping stinger
    const ridgeGeo = new THREE.BoxGeometry(0.56, 0.1, 0.2);
    for (let i = 0; i < 3; i++) {
      const r = new THREE.Mesh(ridgeGeo, i % 2 === 0 ? p.crustaceanShellMat : p.glossyChitinMat);
      r.position.set(0, 0.18, 0.22 - i * 0.24);
      torso.add(r);
    }
    const spikeGeo = new THREE.ConeGeometry(0.045, 0.2, 4);
    for (const [arm, sx] of [
      [refs.leftArm, -1],
      [refs.rightArm, 1],
    ] as const) {
      if (!arm) continue;
      const barb = new THREE.Mesh(spikeGeo, p.agedBoneMat);
      barb.position.set(sx * 0.22, 0.08, 0.56);
      barb.rotation.x = Math.PI * 0.45;
      arm.add(barb);
    }
    if (refs.tail) {
      const sac = new THREE.Mesh(new THREE.SphereGeometry(0.12, 7, 5), p.venomSlimeMat);
      sac.position.set(0, 1.06, 0.4);
      const venomEye = new THREE.Mesh(new THREE.SphereGeometry(0.048, 6, 5), p.venomGlowMat);
      venomEye.position.set(0, 0.96, 0.54);
      refs.tail.add(sac, venomEye);
    }
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), p.venomGlowMat);
      eye.position.set(sx * 0.14, 0.09, 0.08);
      head.add(eye);
    }
    return animatedExtras;
  }

  // wetland_lotus_mage — crystalline lotus crown & shoulder petals, glowing lotus heart, moss cuffs & aquatic silk veil
  const petalGeo = new THREE.ConeGeometry(0.085, 0.34, 4);
  const pL = new THREE.Mesh(petalGeo, p.frostCrystalMat);
  pL.position.set(-0.46, 0.36, 0);
  pL.rotation.z = 0.6;
  const pR = new THREE.Mesh(petalGeo, p.frostCrystalMat);
  pR.position.set(0.46, 0.36, 0);
  pR.rotation.z = -0.6;
  const lotusHeart = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), p.cyanSoulGlowMat);
  lotusHeart.position.set(0, 0.16, 0.26);
  const mossTrim = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), p.trollMossMat);
  mossTrim.position.set(0, -0.06, 0.24);
  torso.add(pL, pR, lotusHeart, mossTrim);

  if (detailLevel >= 2) {
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.92), p.spectralMistMat);
    veil.position.set(0, 0.04, -0.32);
    veil.rotation.x = 0.2;
    veil.name = 'realisticCloth';
    torso.add(veil);
    animatedExtras.push(veil);
  }

  for (let i = 0; i < 3; i++) {
    const crownPetal = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 4), p.frostCrystalMat);
    crownPetal.position.set((i - 1) * 0.11, 0.28, 0.04);
    crownPetal.rotation.z = (1 - i) * 0.28;
    head.add(crownPetal);
  }
  const eL = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), p.cyanSoulGlowMat);
  eL.position.set(-0.1, 0.06, 0.24);
  const eR = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), p.cyanSoulGlowMat);
  eR.position.set(0.1, 0.06, 0.24);
  head.add(eL, eR);
  return animatedExtras;
}
