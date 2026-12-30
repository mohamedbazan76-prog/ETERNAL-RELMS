import * as THREE from 'three';
import type { ProceduralMaterialLibrary } from './materials';
import type { RealisticRigRefs } from './realisticMonstersBatch1';
import { getRealisticMonsterMaterialPack } from './realisticMonsterTextures';

export const REALISTIC_BATCH_3_IDS = [
  'marsh_stalker',
  'frost_wolf',
  'orc_shaman',
  'cyclops_titan',
  'ice_golem',
  'dragon_hatchling',
  'broodmother_vileweb',
  'vampire_countess',
  'frostpeak_king',
  'charybdis_kraken',
] as const;

export type RealisticBatch3Id = (typeof REALISTIC_BATCH_3_IDS)[number];

export function isRealisticBatch3MonsterId(id: string): id is RealisticBatch3Id {
  return (REALISTIC_BATCH_3_IDS as readonly string[]).includes(id);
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
 * Purely additive realism pass for Batch 3 (10 monsters: predators, giants/golems, drake + 4 major bosses).
 * Preserves stats, HP, damage, XP, loot, spawns, hitboxes, saves, and "classic" models 100% untouched.
 */
export function applyRealisticMonsterBatch3Upgrade(
  monsterId: string,
  refs: RealisticRigRefs,
  libs: ProceduralMaterialLibrary,
  detailLevel: 1 | 2 | 3
): THREE.Object3D[] {
  if (!isRealisticBatch3MonsterId(monsterId)) return [];
  const p = getRealisticMonsterMaterialPack(libs);
  const animatedExtras: THREE.Object3D[] = [];
  const torso = refs.torso ?? refs.body;
  const head = refs.head ?? refs.body;

  if (monsterId === 'marsh_stalker') {
    // Jagged mossy dorsal fin spines running down the back
    const finGeo = new THREE.ConeGeometry(0.055, 0.28, 4);
    for (let i = 0; i < 4; i++) {
      const sp = new THREE.Mesh(finGeo, p.trollMossMat);
      sp.position.set(0, 0.34 - i * 0.14, -0.24);
      sp.rotation.x = -0.58;
      torso.add(sp);
    }
    addScarStreak(torso, p.driedWoundMat, -0.14, 0.1, 0.28, 0.32, 0.55);
    const drool = new THREE.Mesh(new THREE.SphereGeometry(0.036, 5, 4), p.swampOozeMat);
    drool.position.set(0.08, -0.12, 0.32);
    drool.scale.set(0.8, 1.5, 0.8);
    const eyeGeo = new THREE.SphereGeometry(0.04, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.venomGlowMat);
    eL.position.set(-0.11, 0.08, 0.24);
    const eR = new THREE.Mesh(eyeGeo, p.venomGlowMat);
    eR.position.set(0.11, 0.08, 0.24);
    for (const s of [-1, 1]) {
      const gill = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.22, 4), p.trollMossMat);
      gill.position.set(s * 0.23, 0.03, 0.02);
      gill.rotation.set(-0.3, 0, -s * 1.1);
      head.add(gill);
    }
    head.add(drool, eL, eR);
    if (refs.tail) {
      const ridge = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.22, 4), p.agedBoneMat);
      ridge.position.set(0, 0.12, -0.35);
      ridge.rotation.x = -0.5;
      refs.tail.add(ridge);
    }
    return animatedExtras;
  }

  if (monsterId === 'frost_wolf') {
    // Frost-rimed crystal ruff around the neck + dorsal icicle blades
    const ruffGeo = new THREE.ConeGeometry(0.085, 0.26, 5);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const shard = new THREE.Mesh(ruffGeo, i % 2 === 0 ? p.frostCrystalMat : p.mattedFurMat);
      shard.position.set(Math.cos(a) * 0.22, 0.12 + Math.abs(Math.cos(a)) * 0.08, 0.28 + Math.sin(a) * 0.08);
      shard.rotation.set(-0.62, 0, -Math.cos(a) * 0.45);
      torso.add(shard);
    }
    for (let i = 0; i < 3; i++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 4), p.frostCrystalMat);
      sp.position.set(0, 0.26 - i * 0.02, 0.05 - i * 0.22);
      sp.rotation.x = -0.45;
      torso.add(sp);
    }
    addScarStreak(head, p.driedWoundMat, -0.1, 0.04, 0.25, 0.19, -0.4);
    const fangGeo = new THREE.ConeGeometry(0.026, 0.12, 4);
    const fL = new THREE.Mesh(fangGeo, p.fangIvoryMat);
    fL.position.set(-0.075, -0.07, 0.39);
    fL.rotation.x = Math.PI + 0.12;
    const fR = new THREE.Mesh(fangGeo, p.fangIvoryMat);
    fR.position.set(0.075, -0.07, 0.39);
    fR.rotation.x = Math.PI + 0.12;
    const eyeGeo = new THREE.SphereGeometry(0.038, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eL.position.set(-0.11, 0.09, 0.22);
    const eR = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eR.position.set(0.11, 0.09, 0.22);
    head.add(fL, fR, eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'orc_shaman') {
    // Bone fetish necklace + glowing ember shaman core
    const toothGeo = new THREE.ConeGeometry(0.032, 0.15, 4);
    for (let i = -2; i <= 2; i++) {
      const b = new THREE.Mesh(toothGeo, p.agedBoneMat);
      b.position.set(i * 0.085, 0.26 - Math.abs(i) * 0.02, 0.28);
      b.rotation.set(Math.PI + 0.2, 0, i * 0.14);
      torso.add(b);
    }
    const totem = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), p.amberGlintMat);
    totem.position.set(0, 0.14, 0.32);
    torso.add(totem);
    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, -0.26, 0.18, 0.26, 3, -0.15);
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.86), p.tornBannerMat);
      strip.position.set(0, 0.62, -0.32);
      strip.rotation.x = 0.18;
      strip.name = 'realisticCloth';
      torso.add(strip);
      animatedExtras.push(strip);
    }
    // Crooked antler crown + blazing ember eyes
    const antlerGeo = new THREE.ConeGeometry(0.044, 0.38, 5);
    const aL = new THREE.Mesh(antlerGeo, p.agedBoneMat);
    aL.position.set(-0.22, 0.32, 0);
    aL.rotation.set(-0.18, 0, 0.5);
    const aR = new THREE.Mesh(antlerGeo, p.agedBoneMat);
    aR.position.set(0.22, 0.28, 0);
    aR.scale.y = 0.72;
    aR.rotation.set(-0.2, 0, -0.52);
    const eyeGeo = new THREE.SphereGeometry(0.044, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eL.position.set(-0.12, 0.08, 0.28);
    const eR = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eR.position.set(0.12, 0.08, 0.28);
    head.add(aL, aR, eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'cyclops_titan') {
    // Massive weathered granite shoulder boulders with iron bands
    const rockGeo = new THREE.DodecahedronGeometry(0.28, 0);
    const rL = new THREE.Mesh(rockGeo, p.scarredHideMat);
    rL.position.set(-0.56, 0.42, 0);
    rL.scale.set(1.22, 0.85, 1.0);
    const rR = new THREE.Mesh(rockGeo, p.trollMossMat);
    rR.position.set(0.54, 0.36, -0.04);
    torso.add(rL, rR);
    addScarStreak(torso, p.driedWoundMat, 0.14, 0.16, 0.39, 0.52, 0.62);
    if (refs.leftArm && detailLevel >= 2) {
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.04, 6, 10), p.rustedIronMat);
      cuff.position.set(0, -0.46, 0);
      cuff.rotation.x = Math.PI * 0.5;
      refs.leftArm.add(cuff);
      addChainLinkStrip(refs.leftArm, p.darkChainMat, -0.16, -0.48, 0.05, 4, -0.14);
    }
    // Single huge blazing wet amber eye with heavy stone brow ridge + snaggle tusk
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 6), p.amberGlintMat);
    eye.position.set(0, 0.11, 0.31);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.12), p.scarredHideMat);
    brow.position.set(0, 0.21, 0.3);
    const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.22, 5), p.yellowToothMat);
    tusk.position.set(-0.14, -0.14, 0.34);
    tusk.rotation.set(-0.3, 0, -0.2);
    head.add(eye, brow, tusk);
    return animatedExtras;
  }

  if (monsterId === 'ice_golem') {
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.9, metalness: 0.02 });
    const deepIceMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0369a1,
      emissiveIntensity: 0.38,
      roughness: 0.16,
      metalness: 0.15,
    });
    // Massive sculpted faceted glacier shoulder spires with snow caps
    const spireGeo = new THREE.ConeGeometry(0.18, 0.72, 6);
    for (const s of [-1, 1]) {
      const sp = new THREE.Mesh(spireGeo, p.frostCrystalMat);
      sp.position.set(s * 0.68, 0.56, -0.02);
      sp.scale.y = s < 0 ? 1.05 : 0.88;
      sp.rotation.z = -s * 0.48;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 6), snowMat);
      cap.position.set(s * 0.8, 0.84, -0.02);
      cap.rotation.z = -s * 0.48;
      torso.add(sp, cap);

      const paul = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 1), deepIceMat);
      paul.scale.set(1.18, 0.78, 1.0);
      paul.position.set(s * 0.62, 0.34, 0.04);
      torso.add(paul);
    }
    // Recessed glowing glacial heart core + frosted chest chevron cracks
    const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), p.cyanSoulGlowMat);
    heart.position.set(0, 0.16, 0.35);
    const fissureL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.036, 0.06), p.cyanSoulGlowMat);
    fissureL.position.set(-0.22, 0.26, 0.36);
    fissureL.rotation.z = -0.45;
    const fissureR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.036, 0.06), p.cyanSoulGlowMat);
    fissureR.position.set(0.22, 0.26, 0.36);
    fissureR.rotation.z = 0.45;
    torso.add(heart, fissureL, fissureR);

    // Carved glacial jaw + brow ridge + crystal crown + blazing sapphire eyes
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.18), p.frostCrystalMat);
    brow.position.set(0, 0.18, 0.26);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.22), deepIceMat);
    jaw.position.set(0, -0.08, 0.22);
    head.add(brow, jaw);
    for (const sx of [-1, 0, 1]) {
      const crown = new THREE.Mesh(
        new THREE.ConeGeometry(0.08, sx === 0 ? 0.48 : 0.32, 6),
        p.frostCrystalMat
      );
      crown.position.set(sx * 0.18, 0.36, -0.02);
      crown.rotation.z = -sx * 0.32;
      head.add(crown);
    }
    const eyeGeo = new THREE.SphereGeometry(0.052, 8, 6);
    const eL = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eL.position.set(-0.12, 0.08, 0.3);
    const eR = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eR.position.set(0.12, 0.08, 0.3);
    head.add(eL, eR);

    // Swirling cold frost ground mist aura
    const aura = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.48, 24), p.frostAuraMat);
    aura.rotation.x = -Math.PI * 0.5;
    aura.position.y = 0.08;
    aura.name = 'realisticBossAura';
    aura.userData.spinSpeed = 0.45;
    refs.body.add(aura);
    animatedExtras.push(aura);
    return animatedExtras;
  }

  if (monsterId === 'dragon_hatchling') {
    // Razor juvenile osteoderm ridge plates + fiery ember throat core
    const plateGeo = new THREE.BoxGeometry(0.16, 0.09, 0.18);
    for (let i = 0; i < 3; i++) {
      for (const sx of [-1, 1]) {
        const plate = new THREE.Mesh(plateGeo, p.rustedIronMat);
        plate.position.set(sx * 0.24, 0.26 - i * 0.03, 0.22 - i * 0.24);
        plate.rotation.z = -sx * 0.48;
        torso.add(plate);
      }
    }
    const throat = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), p.crimsonGlowMat);
    throat.position.set(0, 0.22, 0.65);
    const eyeGeo = new THREE.SphereGeometry(0.046, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eL.position.set(-0.13, 0.38, 0.68);
    const eR = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eR.position.set(0.13, 0.38, 0.68);
    head.add(throat, eL, eR);
    if (refs.wings) {
      const talonGeo = new THREE.ConeGeometry(0.045, 0.22, 4);
      const tL = new THREE.Mesh(talonGeo, p.agedBoneMat);
      tL.position.set(-1.08, 0.24, 0.04);
      tL.rotation.z = 0.32;
      const tR = new THREE.Mesh(talonGeo, p.agedBoneMat);
      tR.position.set(1.08, 0.24, 0.04);
      tR.rotation.z = -0.32;
      refs.wings[0].add(tL);
      refs.wings[1].add(tR);
    }
    return animatedExtras;
  }

  if (monsterId === 'broodmother_vileweb') {
    // Armored chitinous dorsal rib arches + glowing venom veins across giant abdomen
    const ribGeo = new THREE.BoxGeometry(0.68, 0.09, 0.22);
    for (let i = 0; i < 3; i++) {
      const plate = new THREE.Mesh(ribGeo, p.glossyChitinMat);
      plate.position.set(0, 0.54 - i * 0.06, -0.34 - i * 0.28);
      plate.scale.x = 1.08 - i * 0.12;
      plate.rotation.x = 0.16 + i * 0.1;
      torso.add(plate);
      const vein = new THREE.Mesh(new THREE.BoxGeometry(0.46 - i * 0.06, 0.032, 0.04), p.venomGlowMat);
      vein.position.set(0, 0.59 - i * 0.06, -0.3 - i * 0.28);
      torso.add(vein);
    }
    // 8 gleaming wet spider eyes + dripping venom fang beads
    const bigEye = new THREE.SphereGeometry(0.056, 6, 5);
    const smallEye = new THREE.SphereGeometry(0.032, 5, 4);
    for (const sx of [-1, 1]) {
      const e1 = new THREE.Mesh(bigEye, p.venomGlowMat);
      e1.position.set(sx * 0.12, 0.12, 0.36);
      const e2 = new THREE.Mesh(smallEye, p.crimsonGlowMat);
      e2.position.set(sx * 0.23, 0.14, 0.3);
      const e3 = new THREE.Mesh(smallEye, p.venomGlowMat);
      e3.position.set(sx * 0.28, 0.06, 0.24);
      const e4 = new THREE.Mesh(smallEye, p.crimsonGlowMat);
      e4.position.set(sx * 0.07, 0.2, 0.33);
      const drip = new THREE.Mesh(new THREE.SphereGeometry(0.052, 6, 5), p.venomSlimeMat);
      drip.position.set(sx * 0.13, -0.28, 0.42);
      drip.scale.set(0.75, 1.55, 0.75);
      head.add(e1, e2, e3, e4, drip);
    }
    const aura = new THREE.Mesh(new THREE.RingGeometry(1.12, 1.56, 20), p.shadowAuraMat);
    aura.rotation.x = -Math.PI * 0.5;
    aura.position.y = 0.09;
    aura.name = 'realisticBossAura';
    aura.userData.spinSpeed = 0.54;
    refs.body.add(aura);
    animatedExtras.push(aura);
    return animatedExtras;
  }

  if (monsterId === 'vampire_countess') {
    // High razor-sharp crimson velvet collar + flowing blood-silk sash
    const collarGeo = new THREE.BoxGeometry(0.68, 0.34, 0.06);
    const collar = new THREE.Mesh(collarGeo, p.crimsonVelvetMat);
    collar.position.set(0, 0.44, -0.2);
    collar.rotation.x = -0.28;
    torso.add(collar);
    if (detailLevel >= 2) {
      const sash = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.96), p.crimsonVelvetMat);
      sash.position.set(0, 0.02, -0.34);
      sash.rotation.x = 0.2;
      sash.name = 'realisticCloth';
      torso.add(sash);
      animatedExtras.push(sash);
    }
    // Ornate gilded crimson halo behind head
    const haloGrp = new THREE.Group();
    haloGrp.position.set(0, 0.24, -0.32);
    haloGrp.name = 'realisticBossHalo';
    haloGrp.userData.spinSpeed = 0.44;
    const hRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.036, 6, 20), p.gildedBronzeMat);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), p.crimsonGlowMat);
      gem.position.set(Math.cos(a) * 0.7, Math.sin(a) * 0.7, 0);
      haloGrp.add(gem);
    }
    haloGrp.add(hRing);
    head.add(haloGrp);
    animatedExtras.push(haloGrp);
    // Gleaming fangs + blazing crimson eyes
    const fangGeo = new THREE.ConeGeometry(0.024, 0.1, 4);
    const fL = new THREE.Mesh(fangGeo, p.fangIvoryMat);
    fL.position.set(-0.06, -0.09, 0.26);
    fL.rotation.x = Math.PI;
    const fR = new THREE.Mesh(fangGeo, p.fangIvoryMat);
    fR.position.set(0.06, -0.09, 0.26);
    fR.rotation.x = Math.PI;
    const eyeGeo = new THREE.SphereGeometry(0.044, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.crimsonGlowMat);
    eL.position.set(-0.1, 0.07, 0.25);
    const eR = new THREE.Mesh(eyeGeo, p.crimsonGlowMat);
    eR.position.set(0.1, 0.07, 0.25);
    head.add(fL, fR, eL, eR);
    const aura = new THREE.Mesh(new THREE.RingGeometry(0.98, 1.44, 20), p.shadowAuraMat);
    aura.rotation.x = -Math.PI * 0.5;
    aura.position.y = 0.09;
    aura.name = 'realisticBossAura';
    aura.userData.spinSpeed = -0.48;
    refs.body.add(aura);
    animatedExtras.push(aura);
    return animatedExtras;
  }

  if (monsterId === 'frostpeak_king') {
    // Towering glacial crystal shoulder crowns + exposed frozen heart core
    const spireGeo = new THREE.ConeGeometry(0.13, 0.62, 5);
    const spL = new THREE.Mesh(spireGeo, p.frostCrystalMat);
    spL.position.set(-0.62, 0.52, -0.04);
    spL.rotation.z = 0.56;
    const spR = new THREE.Mesh(spireGeo, p.frostCrystalMat);
    spR.position.set(0.62, 0.52, -0.04);
    spR.rotation.z = -0.56;
    const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), p.cyanSoulGlowMat);
    heart.position.set(0, 0.16, 0.34);
    torso.add(spL, spR, heart);
    if (detailLevel >= 2) {
      const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 1.05), p.frayedLinenMat);
      cape.position.set(0, 0.12, -0.38);
      cape.rotation.x = 0.18;
      cape.name = 'realisticCloth';
      torso.add(cape);
      animatedExtras.push(cape);
    }
    // Rotating crystalline frost halo behind head
    const haloGrp = new THREE.Group();
    haloGrp.position.set(0, 0.28, -0.34);
    haloGrp.name = 'realisticBossHalo';
    haloGrp.userData.spinSpeed = 0.42;
    const hRing = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.038, 6, 20), p.frostCrystalMat);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const icicle = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.32, 4), p.cyanSoulGlowMat);
      icicle.position.set(Math.cos(a) * 0.84, Math.sin(a) * 0.84, 0);
      icicle.rotation.z = a - Math.PI * 0.5;
      haloGrp.add(icicle);
    }
    haloGrp.add(hRing);
    head.add(haloGrp);
    animatedExtras.push(haloGrp);
    const eyeGeo = new THREE.SphereGeometry(0.05, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eL.position.set(-0.12, 0.08, 0.3);
    const eR = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eR.position.set(0.12, 0.08, 0.3);
    head.add(eL, eR);
    const aura = new THREE.Mesh(new THREE.RingGeometry(1.14, 1.66, 24), p.frostAuraMat);
    aura.rotation.x = -Math.PI * 0.5;
    aura.position.y = 0.1;
    aura.name = 'realisticBossAura';
    aura.userData.spinSpeed = 0.38;
    refs.body.add(aura);
    animatedExtras.push(aura);
    return animatedExtras;
  }

  // charybdis_kraken (Lv.34 Sea Leviathan Raid Boss)
  const barnacleGeo = new THREE.CylinderGeometry(0.06, 0.12, 0.14, 6);
  const barnaclePos: Array<[number, number, number]> = [
    [-0.46, 0.62, 0.34],
    [0.44, 0.48, -0.32],
    [-0.28, 1.05, -0.18],
    [0.32, 0.92, 0.24],
  ];
  for (const [bx, by, bz] of barnaclePos) {
    const bn = new THREE.Mesh(barnacleGeo, p.agedBoneMat);
    bn.position.set(bx, by, bz);
    torso.add(bn);
  }
  // Bioluminescent abyssal veins flanking the giant mantle
  for (const sx of [-1, 1]) {
    const vein = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.96, 0.05), p.cyanSoulGlowMat);
    vein.position.set(sx * 0.52, 0.54, 0.42);
    vein.rotation.z = sx * 0.18;
    torso.add(vein);
  }
  // Wet glossy predator eyes + jagged abyssal crown ridge
  const eyeGeo = new THREE.SphereGeometry(0.078, 8, 6);
  const eL = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
  eL.position.set(-0.27, 0.08, 0.2);
  const eR = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
  eR.position.set(0.27, 0.08, 0.2);
  head.add(eL, eR);
  // Tentacle barbs on front left/right arms
  const barbGeo = new THREE.ConeGeometry(0.07, 0.32, 4);
  if (refs.leftArm) {
    const bL = new THREE.Mesh(barbGeo, p.agedBoneMat);
    bL.position.set(-0.72, -0.42, 0.45);
    bL.rotation.z = 0.65;
    refs.leftArm.add(bL);
  }
  if (refs.rightArm) {
    const bR = new THREE.Mesh(barbGeo, p.agedBoneMat);
    bR.position.set(0.72, -0.42, 0.45);
    bR.rotation.z = -0.65;
    refs.rightArm.add(bR);
  }
  // Deep-sea maelstrom aura ring
  const seaAura = new THREE.Mesh(new THREE.RingGeometry(1.36, 1.98, 24), p.seaDepthAuraMat);
  seaAura.rotation.x = -Math.PI * 0.5;
  seaAura.position.y = 0.12;
  seaAura.name = 'realisticBossAura';
  seaAura.userData.spinSpeed = 0.56;
  refs.body.add(seaAura);
  animatedExtras.push(seaAura);

  return animatedExtras;
}
