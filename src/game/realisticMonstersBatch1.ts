import * as THREE from 'three';
import type { ProceduralMaterialLibrary } from './materials';
import { getRealisticMonsterMaterialPack } from './realisticMonsterTextures';

export const REALISTIC_BATCH_1_IDS = [
  'rat',
  'cave_troll',
  'forest_wolf',
  'goblin_raider',
  'orc_warrior',
  'skeleton_warrior',
  'giant_spider',
  'mummy_guardian',
  'shadow_demon',
  'pharaoh_akhenor',
] as const;

export type RealisticBatch1Id = (typeof REALISTIC_BATCH_1_IDS)[number];

export function isRealisticBatch1MonsterId(id: string): id is RealisticBatch1Id {
  return (REALISTIC_BATCH_1_IDS as readonly string[]).includes(id);
}

export interface RealisticRigRefs {
  body: THREE.Group;
  torso?: THREE.Object3D;
  head?: THREE.Object3D;
  leftArm?: THREE.Object3D;
  rightArm?: THREE.Object3D;
  leftLeg?: THREE.Object3D;
  rightLeg?: THREE.Object3D;
  wings?: [THREE.Object3D, THREE.Object3D];
  tail?: THREE.Object3D;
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
 * Purely additive realism pass for Batch 1 (10 monsters: common creatures + flagship boss).
 * Layers anatomical ridges, asymmetric battle damage, scars, broken horns/tusks, exposed ribs,
 * chains, rune cracks, glossy glinting eyes, dripping venom, and rotating boss auras
 * onto the existing articulated bone pivots BEFORE geometry merging — preserving zero extra draw calls
 * and keeping stats, hitboxes, spawns, and the "classic" model 100% untouched.
 */
export function applyRealisticMonsterBatch1Upgrade(
  monsterId: string,
  refs: RealisticRigRefs,
  libs: ProceduralMaterialLibrary,
  detailLevel: 1 | 2 | 3
): THREE.Object3D[] {
  if (!isRealisticBatch1MonsterId(monsterId)) return [];
  const p = getRealisticMonsterMaterialPack(libs);
  const animatedExtras: THREE.Object3D[] = [];
  const torso = refs.torso ?? refs.body;
  const head = refs.head ?? refs.body;

  if (monsterId === 'rat') {
    // Spine vertebrae ridges & patchy fur tufts
    const ridgeGeo = new THREE.ConeGeometry(0.055, 0.13, 5);
    for (let i = 0; i < 4; i++) {
      const sp = new THREE.Mesh(ridgeGeo, p.mattedFurMat);
      sp.position.set(0, 0.22 - i * 0.012, -0.22 + i * 0.13);
      sp.rotation.x = -0.35;
      torso.add(sp);
    }
    // Scarred flank & asymmetric notched ear glint
    addScarStreak(torso, p.driedWoundMat, 0.21, 0.08, 0.04, 0.22, 0.55, 0.2);
    // Crooked yellowed incisors & glossy bulging crimson eye glints
    const toothGeo = new THREE.ConeGeometry(0.022, 0.11, 4);
    const tL = new THREE.Mesh(toothGeo, p.yellowToothMat);
    tL.position.set(-0.045, -0.09, 0.34);
    tL.rotation.set(Math.PI + 0.18, 0, -0.14);
    const tR = new THREE.Mesh(toothGeo, p.yellowToothMat);
    tR.position.set(0.048, -0.08, 0.33);
    tR.scale.y = 0.72; // chipped asymmetric tooth
    tR.rotation.set(Math.PI + 0.22, 0, 0.2);
    const eyeGeo = new THREE.SphereGeometry(0.032, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.crimsonGlowMat);
    eL.position.set(-0.1, 0.08, 0.22);
    const eR = new THREE.Mesh(eyeGeo, p.crimsonGlowMat);
    eR.position.set(0.1, 0.085, 0.215);
    head.add(tL, tR, eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'cave_troll') {
    // Asymmetric mossy boulder shoulder ridges & back spines
    const slabGeo = new THREE.DodecahedronGeometry(0.24, 0);
    const leftBoulder = new THREE.Mesh(slabGeo, p.trollMossMat);
    leftBoulder.position.set(-0.46, 0.34, -0.04);
    leftBoulder.scale.set(1.25, 0.85, 1.0);
    const rightBoulder = new THREE.Mesh(slabGeo, p.scarredHideMat);
    rightBoulder.position.set(0.42, 0.28, -0.06);
    rightBoulder.scale.set(0.92, 0.78, 0.9);
    torso.add(leftBoulder, rightBoulder);
    // Deep battle scars & heavy iron wrist chain
    addScarStreak(torso, p.driedWoundMat, -0.12, 0.12, 0.38, 0.42, -0.52);
    addScarStreak(torso, p.driedWoundMat, 0.18, -0.06, 0.37, 0.3, 0.48);
    if (refs.leftArm && detailLevel >= 2) {
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.038, 6, 10), p.rustedIronMat);
      cuff.position.set(0, -0.45, 0);
      cuff.rotation.x = Math.PI * 0.5;
      refs.leftArm.add(cuff);
      addChainLinkStrip(refs.leftArm, p.darkChainMat, -0.14, -0.48, 0.04, detailLevel === 3 ? 4 : 2, -0.15);
    }
    // Broken jagged tusk & glowing amber eyes under brow shelf
    const tuskGeo = new THREE.ConeGeometry(0.045, 0.18, 5);
    const tuskL = new THREE.Mesh(tuskGeo, p.yellowToothMat);
    tuskL.position.set(-0.14, -0.14, 0.34);
    tuskL.rotation.set(-0.35, 0, -0.2);
    const tuskR = new THREE.Mesh(tuskGeo, p.yellowToothMat);
    tuskR.position.set(0.14, -0.16, 0.33);
    tuskR.scale.y = 0.55; // snapped tusk
    const eyeGeo = new THREE.SphereGeometry(0.042, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eL.position.set(-0.11, 0.1, 0.31);
    const eR = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eR.position.set(0.11, 0.1, 0.31);
    head.add(tuskL, tuskR, eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'forest_wolf') {
    // Bristling predator neck hackles / mane
    const ruffGeo = new THREE.ConeGeometry(0.09, 0.24, 5);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const tuft = new THREE.Mesh(ruffGeo, p.mattedFurMat);
      tuft.position.set(Math.cos(ang) * 0.22, 0.12 + Math.abs(Math.cos(ang)) * 0.08, 0.28 + Math.sin(ang) * 0.08);
      tuft.rotation.set(-0.65, 0, -Math.cos(ang) * 0.45);
      torso.add(tuft);
    }
    // Muzzle battle scar, gleaming fangs & piercing amber-gold eyes
    addScarStreak(head, p.driedWoundMat, 0.12, 0.04, 0.26, 0.2, 0.42, 0.3);
    const fangGeo = new THREE.ConeGeometry(0.025, 0.11, 4);
    const fL = new THREE.Mesh(fangGeo, p.fangIvoryMat);
    fL.position.set(-0.075, -0.07, 0.39);
    fL.rotation.x = Math.PI + 0.12;
    const fR = new THREE.Mesh(fangGeo, p.fangIvoryMat);
    fR.position.set(0.075, -0.07, 0.39);
    fR.rotation.x = Math.PI + 0.12;
    const eyeGeo = new THREE.SphereGeometry(0.036, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eL.position.set(-0.11, 0.09, 0.22);
    const eR = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eR.position.set(0.11, 0.09, 0.22);
    head.add(fL, fR, eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'goblin_raider') {
    // Bone fetish necklace & rusted chain strap
    const toothGeo = new THREE.ConeGeometry(0.028, 0.12, 4);
    for (let i = -2; i <= 2; i++) {
      const b = new THREE.Mesh(toothGeo, p.agedBoneMat);
      b.position.set(i * 0.075, 0.24 - Math.abs(i) * 0.02, 0.24);
      b.rotation.set(Math.PI + 0.2, 0, i * 0.12);
      torso.add(b);
    }
    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, 0.18, 0.2, 0.22, 3, 0.24);
    }
    // Layered rusted shoulder guard & brass collar trim for stronger top-down craft
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.17, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.55), p.rustedIronMat);
    pauldron.position.set(-0.33, 0.28, 0);
    pauldron.rotation.z = 0.45;
    torso.add(pauldron);
    // Iron ear hoop on asymmetric ear + bulging feral eyes + sneering tooth
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.012, 5, 8), p.rustedIronMat);
    hoop.position.set(-0.34, 0.04, -0.02);
    const snaggle = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.09, 4), p.yellowToothMat);
    snaggle.position.set(0.075, -0.1, 0.26);
    const eyeGeo = new THREE.SphereGeometry(0.042, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.venomGlowMat);
    eL.position.set(-0.1, 0.08, 0.24);
    const eR = new THREE.Mesh(eyeGeo, p.venomGlowMat);
    eR.position.set(0.1, 0.08, 0.24);
    addScarStreak(head, p.driedWoundMat, -0.1, -0.02, 0.27, 0.16, -0.45);
    head.add(hoop, snaggle, eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'orc_warrior') {
    // Asymmetric spiked iron pauldron (one horn snapped!)
    const spikeGeo = new THREE.ConeGeometry(0.06, 0.28, 5);
    const sL1 = new THREE.Mesh(spikeGeo, p.rustedIronMat);
    sL1.position.set(-0.56, 0.42, 0);
    sL1.rotation.z = 0.65;
    const sL2 = new THREE.Mesh(spikeGeo, p.agedBoneMat);
    sL2.position.set(-0.52, 0.34, 0.14);
    sL2.scale.y = 0.52; // snapped asymmetric spike
    sL2.rotation.set(0.35, 0, 0.58);
    const sR = new THREE.Mesh(spikeGeo, p.rustedIronMat);
    sR.position.set(0.54, 0.38, 0);
    sR.rotation.z = -0.62;
    torso.add(sL1, sL2, sR);
    // Dangling war-chains & torn crimson war banner strip
    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, -0.34, 0.12, 0.28, detailLevel === 3 ? 4 : 2, -0.12);
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.92), p.tornBannerMat);
      banner.position.set(0, 0.66, -0.34);
      banner.rotation.x = 0.16;
      banner.name = 'realisticCloth';
      torso.add(banner);
    }
    addScarStreak(torso, p.driedWoundMat, 0.08, 0.12, 0.34, 0.42, 0.68);
    // Molten crimson glinting eyes & broken lower tusk
    const eyeGeo = new THREE.SphereGeometry(0.044, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.crimsonGlowMat);
    eL.position.set(-0.12, 0.08, 0.28);
    const eR = new THREE.Mesh(eyeGeo, p.crimsonGlowMat);
    eR.position.set(0.12, 0.08, 0.28);
    const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.14, 4), p.yellowToothMat);
    tusk.position.set(-0.11, -0.14, 0.3);
    tusk.scale.y = 0.68;
    addScarStreak(head, p.driedWoundMat, 0.12, 0.06, 0.29, 0.24, -0.45);
    head.add(eL, eR, tusk);
    return animatedExtras;
  }

  if (monsterId === 'skeleton_warrior') {
    // Dark recessed ribcage interior cavity so the ivory ribs read sharply instead of a solid white blob
    const cavity = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.11, 0.46, 8),
      p.darkChainMat
    );
    cavity.position.set(0, 0.52, -0.01);
    torso.add(cavity);
    // Rusted iron breast-strap & dark chain tatters for strong value contrast against ivory bone
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.48, 0.34), p.rustedIronMat);
    strap.position.set(-0.08, 0.54, 0.04);
    strap.rotation.z = 0.48;
    torso.add(strap);
    const sternum = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.06), p.agedBoneMat);
    sternum.position.set(0, 0.54, 0.21);
    torso.add(sternum);
    if (refs.leftArm && detailLevel >= 2) {
      addChainLinkStrip(refs.leftArm, p.darkChainMat, 0, -0.42, 0.08, 3, 0.05);
    }
    // Cracked skull cleave fissure + icy spectral pinpoint glints inside deep dark sockets
    addScarStreak(head, p.darkChainMat, 0.07, 0.26, 0.21, 0.2, -0.32);
    const eyeGeo = new THREE.SphereGeometry(0.036, 7, 5);
    const eL = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eL.position.set(-0.09, 0.22, 0.245);
    const eR = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eR.position.set(0.09, 0.22, 0.245);
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'giant_spider') {
    // Glossy armored dorsal carapace ridge plates + glowing venom chevron veins
    const plateGeo = new THREE.BoxGeometry(0.46, 0.08, 0.22);
    for (let i = 0; i < 3; i++) {
      const plate = new THREE.Mesh(plateGeo, p.glossyChitinMat);
      plate.position.set(0, 0.34 - i * 0.03, -0.26 - i * 0.22);
      plate.scale.x = 1.0 - i * 0.14;
      plate.rotation.x = 0.2 + i * 0.12;
      torso.add(plate);
      const vein = new THREE.Mesh(new THREE.BoxGeometry(0.28 - i * 0.04, 0.025, 0.035), p.venomGlowMat);
      vein.position.set(0, 0.38 - i * 0.03, -0.22 - i * 0.22);
      torso.add(vein);
    }
    // Cluster of 8 gleaming wet eyes + dripping venomous emerald fang beads
    const bigEye = new THREE.SphereGeometry(0.048, 6, 5);
    const smallEye = new THREE.SphereGeometry(0.028, 5, 4);
    for (const sx of [-1, 1]) {
      const e1 = new THREE.Mesh(bigEye, p.crimsonGlowMat);
      e1.position.set(sx * 0.09, 0.08, 0.34);
      const e2 = new THREE.Mesh(smallEye, p.crimsonGlowMat);
      e2.position.set(sx * 0.18, 0.11, 0.3);
      const e3 = new THREE.Mesh(smallEye, p.venomGlowMat);
      e3.position.set(sx * 0.22, 0.04, 0.26);
      const e4 = new THREE.Mesh(smallEye, p.crimsonGlowMat);
      e4.position.set(sx * 0.06, 0.16, 0.31);
      const drip = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), p.venomSlimeMat);
      drip.position.set(sx * 0.12, -0.22, 0.39);
      drip.scale.set(0.75, 1.45, 0.75);
      head.add(e1, e2, e3, e4, drip);
    }
    return animatedExtras;
  }

  if (monsterId === 'mummy_guardian') {
    // Unwinding frayed linen strips hanging asymmetrically + exposed ancient rib glimpse
    const stripGeo = new THREE.PlaneGeometry(0.11, 0.72);
    const stripL = new THREE.Mesh(stripGeo, p.frayedLinenMat);
    stripL.position.set(-0.34, 0.14, 0.12);
    stripL.rotation.set(0.12, 0.4, -0.28);
    const stripR = new THREE.Mesh(stripGeo, p.frayedLinenMat);
    stripR.position.set(0.32, 0.02, -0.18);
    stripR.rotation.set(-0.18, -0.35, 0.22);
    stripR.scale.y = 1.25;
    torso.add(stripL, stripR);
    // Tarnished bronze pectoral + glowing turquoise hieroglyph crack
    const pec = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.12), p.gildedBronzeMat);
    pec.position.set(0, 0.24, 0.24);
    const crack = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.36, 0.04), p.cyanSoulGlowMat);
    crack.position.set(0.04, 0.02, 0.28);
    torso.add(pec, crack);
    // Sunken glowing soul eyes
    const eyeGeo = new THREE.SphereGeometry(0.04, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eL.position.set(-0.1, 0.06, 0.24);
    const eR = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eR.position.set(0.1, 0.06, 0.24);
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'shadow_demon') {
    // Sculpted obsidian pectoral ridges & smoldering magma chest fissures (no flat hexagon/diamond!)
    for (const s of [-1, 1]) {
      const pecRidge = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), p.obsidianCrackMat);
      pecRidge.scale.set(0.95, 0.56, 0.3);
      pecRidge.position.set(s * 0.21, 0.64, 0.41);
      pecRidge.rotation.y = s * 0.22;
      torso.add(pecRidge);

      const pecCrack = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.028, 0.05), p.crimsonGlowMat);
      pecCrack.position.set(s * 0.19, 0.56, 0.485);
      pecCrack.rotation.z = s * 0.24;
      torso.add(pecCrack);

      const abSeam = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.026, 0.05), p.crimsonGlowMat);
      abSeam.position.set(s * 0.12, 0.41, 0.435);
      abSeam.rotation.z = s * 0.18;
      torso.add(abSeam);
    }
    const sternumCrack = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.38, 0.06), p.crimsonGlowMat);
    sternumCrack.position.set(0, 0.52, 0.495);
    torso.add(sternumCrack);

    // Floating smoldering ember shards orbiting near demon shoulders
    const emberGeo = new THREE.OctahedronGeometry(0.048, 0);
    for (let i = 0; i < 4; i++) {
      const emb = new THREE.Mesh(emberGeo, p.emberAuraMat);
      const a = (i / 4) * Math.PI * 2;
      emb.position.set(Math.cos(a) * 0.85, 1.05 + (i % 2) * 0.24, Math.sin(a) * 0.48);
      emb.name = 'realisticEmber';
      emb.userData.spinSpeed = 1.6;
      torso.add(emb);
      animatedExtras.push(emb);
    }

    // Asymmetric jagged snapped right horn with glowing molten core
    const hornGeo = new THREE.ConeGeometry(0.078, 0.42, 7);
    const hR = new THREE.Mesh(hornGeo, p.obsidianCrackMat);
    hR.position.set(0.24, 0.46, 0.06);
    hR.scale.y = 0.58;
    hR.rotation.set(0.25, 0, -0.44);
    const hCore = new THREE.Mesh(new THREE.SphereGeometry(0.048, 7, 5), p.crimsonGlowMat);
    hCore.position.set(0.32, 0.56, 0.08);

    // Fierce molten eyes under dark brow
    const eyeGeo = new THREE.SphereGeometry(0.048, 7, 6);
    const eL = new THREE.Mesh(eyeGeo, p.crimsonGlowMat);
    eL.position.set(-0.12, 0.26, 0.285);
    const eR = new THREE.Mesh(eyeGeo, p.crimsonGlowMat);
    eR.position.set(0.12, 0.26, 0.285);
    head.add(hR, hCore, eL, eR);

    // Broken iron shackles + dangling chains from wrists
    if (refs.leftArm && detailLevel >= 2) {
      const cuffL = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.032, 6, 12), p.rustedIronMat);
      cuffL.rotation.x = Math.PI * 0.5;
      cuffL.position.set(0, -0.66, 0.05);
      refs.leftArm.add(cuffL);
      addChainLinkStrip(refs.leftArm, p.darkChainMat, -0.06, -0.68, 0.08, 4, -0.1);
    }
    if (refs.rightArm && detailLevel >= 2) {
      const cuffR = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.032, 6, 12), p.rustedIronMat);
      cuffR.rotation.x = Math.PI * 0.5;
      cuffR.position.set(0, -0.62, 0.05);
      refs.rightArm.add(cuffR);
      addChainLinkStrip(refs.rightArm, p.darkChainMat, 0.06, -0.64, 0.08, 3, 0.14);
    }
    // Rotating smoky ember ground aura ring (kept separate for live rotation!)
    const aura = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.38, 24), p.shadowAuraMat);
    aura.rotation.x = -Math.PI * 0.5;
    aura.position.y = 0.09;
    aura.name = 'realisticBossAura';
    aura.userData.spinSpeed = 0.72;
    refs.body.add(aura);
    animatedExtras.push(aura);
    return animatedExtras;
  }

  // pharaoh_akhenor (Flagship Lv.100 Boss!)
  const haloGrp = new THREE.Group();
  haloGrp.position.set(0, 0.24, -0.34);
  haloGrp.name = 'realisticBossHalo';
  haloGrp.userData.spinSpeed = 0.48;
  const outerHalo = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.042, 6, 20), p.gildedBronzeMat);
  const innerGlow = new THREE.Mesh(new THREE.RingGeometry(0.54, 0.68, 20), p.solarHaloMat);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const ray = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.28, 4), p.solarGoldGlowMat);
    ray.position.set(Math.cos(a) * 0.86, Math.sin(a) * 0.86, 0);
    ray.rotation.z = a - Math.PI * 0.5;
    haloGrp.add(ray);
  }
  haloGrp.add(outerHalo, innerGlow);
  head.add(haloGrp);
  animatedExtras.push(haloGrp);

  // Gleaming cobra uraeus crest + blazing solar eyes
  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.26, 5), p.gildedBronzeMat);
  crest.position.set(0, 0.28, 0.34);
  crest.rotation.x = 0.22;
  const eyeGeo = new THREE.SphereGeometry(0.048, 6, 5);
  const eL = new THREE.Mesh(eyeGeo, p.solarGoldGlowMat);
  eL.position.set(-0.11, 0.08, 0.29);
  const eR = new THREE.Mesh(eyeGeo, p.solarGoldGlowMat);
  eR.position.set(0.11, 0.08, 0.29);
  head.add(crest, eL, eR);

  // Exposed sun-cracked sarcophagus chest core + tattered royal mantle strips
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), p.solarGoldGlowMat);
  core.position.set(0, 0.14, 0.29);
  core.scale.set(0.85, 1.25, 0.45);
  torso.add(core);
  if (detailLevel >= 2) {
    addChainLinkStrip(torso, p.gildedBronzeMat, -0.34, 0.22, 0.24, 3, -0.18);
    addChainLinkStrip(torso, p.gildedBronzeMat, 0.34, 0.22, 0.24, 3, 0.18);
  }

  // Boss floor aura ring
  const floorAura = new THREE.Mesh(new THREE.RingGeometry(1.18, 1.66, 24), p.solarHaloMat);
  floorAura.rotation.x = -Math.PI * 0.5;
  floorAura.position.y = 0.11;
  floorAura.name = 'realisticBossAura';
  floorAura.userData.spinSpeed = -0.38;
  refs.body.add(floorAura);
  animatedExtras.push(floorAura);

  return animatedExtras;
}
