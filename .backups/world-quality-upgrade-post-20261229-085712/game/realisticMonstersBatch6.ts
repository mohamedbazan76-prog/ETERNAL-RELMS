import * as THREE from 'three';
import type { ProceduralMaterialLibrary } from './materials';
import type { RealisticRigRefs } from './realisticMonstersBatch1';
import { getRealisticMonsterMaterialPack } from './realisticMonsterTextures';

export const REALISTIC_BATCH_6_IDS = [
  'ossuary_acolyte',
  'rune_etched_gargoyle',
  'corsair_marauder',
  'arcane_sentinel',
  'siren_tidecaller',
  'reef_hydra',
  'khepri_tar_crusher',
  'sobek_warden_boss',
  'sun_king_honor_guard',
  'scales_bearer_judge',
] as const;

export type RealisticBatch6Id = (typeof REALISTIC_BATCH_6_IDS)[number];

export function isRealisticBatch6MonsterId(id: string): id is RealisticBatch6Id {
  return (REALISTIC_BATCH_6_IDS as readonly string[]).includes(id);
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
 * Purely additive realism pass for Batch 6 (10 monsters: dungeon casters/gargoyles/corsairs/reef hydra + final 4 high-tier Egypt bosses).
 * Preserves stats, HP, damage, XP, loot, spawns, hitboxes, saves, and "classic" models 100% untouched.
 */
export function applyRealisticMonsterBatch6Upgrade(
  monsterId: string,
  refs: RealisticRigRefs,
  libs: ProceduralMaterialLibrary,
  detailLevel: 1 | 2 | 3
): THREE.Object3D[] {
  if (!isRealisticBatch6MonsterId(monsterId)) return [];
  const p = getRealisticMonsterMaterialPack(libs);
  const animatedExtras: THREE.Object3D[] = [];
  const torso = refs.torso ?? refs.body;
  const head = refs.head ?? refs.body;

  if (monsterId === 'ossuary_acolyte') {
    // Exposed bone ribcage arches + glowing soul lantern chest shard + tattered crypt shroud
    const ribGeo = new THREE.TorusGeometry(0.22, 0.022, 5, 10, Math.PI * 1.12);
    for (let i = 0; i < 3; i++) {
      const rib = new THREE.Mesh(ribGeo, p.agedBoneMat);
      rib.position.set(0, 0.16 - i * 0.1, 0.04);
      rib.rotation.x = Math.PI * 0.5;
      rib.rotation.z = Math.PI * 0.94;
      torso.add(rib);
    }
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), p.cyanSoulGlowMat);
    core.position.set(0, 0.1, 0.24);
    torso.add(core);
    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, -0.22, 0.18, 0.22, 3, -0.14);
      const shroud = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.86), p.frayedLinenMat);
      shroud.position.set(0, 0.04, -0.3);
      shroud.rotation.x = 0.2;
      shroud.name = 'realisticCloth';
      torso.add(shroud);
      animatedExtras.push(shroud);
    }
    const eyeGeo = new THREE.SphereGeometry(0.038, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eL.position.set(-0.09, 0.05, 0.22);
    const eR = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eR.position.set(0.09, 0.05, 0.22);
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'rune_etched_gargoyle') {
    // Cracked granite pauldron spikes + glowing sky-blue rune chest seal + wing stone claws
    const spikeGeo = new THREE.ConeGeometry(0.072, 0.34, 5);
    const sL = new THREE.Mesh(spikeGeo, p.scarredHideMat);
    sL.position.set(-0.56, 0.42, 0);
    sL.rotation.z = 0.56;
    const sR = new THREE.Mesh(spikeGeo, p.scarredHideMat);
    sR.position.set(0.56, 0.36, 0);
    sR.scale.y = 0.72; // chipped asymmetric stone horn
    sR.rotation.z = -0.54;
    const rune = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), p.cyanSoulGlowMat);
    rune.position.set(0, 0.14, 0.28);
    torso.add(sL, sR, rune);
    addScarStreak(torso, p.cyanSoulGlowMat, 0.1, 0.12, 0.29, 0.36, 0.52);
    const eyeGeo = new THREE.SphereGeometry(0.044, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eL.position.set(-0.11, 0.08, 0.26);
    const eR = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eR.position.set(0.11, 0.08, 0.26);
    head.add(eL, eR);
    if (refs.wings) {
      const talonGeo = new THREE.ConeGeometry(0.045, 0.22, 4);
      const tL = new THREE.Mesh(talonGeo, p.scarredHideMat);
      tL.position.set(-0.74, 0.26, 0.02);
      tL.rotation.z = 0.4;
      const tR = new THREE.Mesh(talonGeo, p.scarredHideMat);
      tR.position.set(0.74, 0.26, 0.02);
      tR.rotation.z = -0.4;
      refs.wings[0].add(tL);
      refs.wings[1].add(tR);
    }
    return animatedExtras;
  }

  if (monsterId === 'corsair_marauder') {
    // Gilded bronze captain pauldron trim + bandolier chain + fluttering tattered crimson cape
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.24), p.gildedBronzeMat);
    plate.position.set(-0.5, 0.34, 0);
    plate.rotation.z = 0.24;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.06), p.gildedBronzeMat);
    buckle.position.set(0, -0.04, 0.28);
    torso.add(plate, buckle);
    addScarStreak(torso, p.driedWoundMat, 0.12, 0.14, 0.28, 0.36, 0.56);
    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.darkChainMat, 0.26, 0.14, 0.24, 3, 0.16);
      const cloak = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.88), p.tornBannerMat);
      cloak.position.set(0, 0.04, -0.31);
      cloak.rotation.x = 0.2;
      cloak.name = 'realisticCloth';
      torso.add(cloak);
      animatedExtras.push(cloak);
    }
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.012, 5, 8), p.gildedBronzeMat);
    hoop.position.set(0.28, -0.02, 0.02);
    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 5), p.amberGlintMat);
    eL.position.set(-0.095, 0.06, 0.24);
    const eR = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 5), p.amberGlintMat);
    eR.position.set(0.095, 0.055, 0.24);
    addScarStreak(head, p.driedWoundMat, -0.1, 0.04, 0.26, 0.22, 0.45);
    head.add(hoop, eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'arcane_sentinel') {
    // Rotating floating astral rune ring around core + crystal shoulder spires + blazing cyan visor eyes
    const runeHalo = new THREE.Group();
    runeHalo.position.set(0, 0.16, 0);
    runeHalo.name = 'realisticBossHalo';
    runeHalo.userData.spinSpeed = 0.62;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.032, 6, 20), p.aetherPlateMat);
    ring.rotation.x = Math.PI * 0.42;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), p.aetherBlueGlowMat);
      gem.position.set(Math.cos(a) * 0.66, 0, Math.sin(a) * 0.66);
      runeHalo.add(gem);
    }
    runeHalo.add(ring);
    torso.add(runeHalo);
    animatedExtras.push(runeHalo);
    const spireGeo = new THREE.ConeGeometry(0.09, 0.38, 4);
    const spL = new THREE.Mesh(spireGeo, p.frostCrystalMat);
    spL.position.set(-0.56, 0.44, 0);
    spL.rotation.z = 0.48;
    const spR = new THREE.Mesh(spireGeo, p.frostCrystalMat);
    spR.position.set(0.56, 0.44, 0);
    spR.rotation.z = -0.48;
    torso.add(spL, spR);
    const eyeGeo = new THREE.SphereGeometry(0.048, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.aetherBlueGlowMat);
    eL.position.set(-0.11, 0.08, 0.28);
    const eR = new THREE.Mesh(eyeGeo, p.aetherBlueGlowMat);
    eR.position.set(0.11, 0.08, 0.28);
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'siren_tidecaller') {
    // Abyssal coral fin pauldrons + bioluminescent pearl core + flowing sea-silk sash
    const finGeo = new THREE.ConeGeometry(0.065, 0.36, 4);
    const fL = new THREE.Mesh(finGeo, p.reefScaleMat);
    fL.position.set(-0.48, 0.34, -0.04);
    fL.rotation.z = 0.62;
    const fR = new THREE.Mesh(finGeo, p.reefScaleMat);
    fR.position.set(0.48, 0.34, -0.04);
    fR.rotation.z = -0.62;
    const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 6), p.cyanSoulGlowMat);
    pearl.position.set(0, 0.16, 0.25);
    torso.add(fL, fR, pearl);
    if (detailLevel >= 2) {
      const sash = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.92), p.spectralMistMat);
      sash.position.set(0, 0.04, -0.32);
      sash.rotation.x = 0.2;
      sash.name = 'realisticCloth';
      torso.add(sash);
      animatedExtras.push(sash);
    }
    const eyeGeo = new THREE.SphereGeometry(0.044, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eL.position.set(-0.1, 0.07, 0.24);
    const eR = new THREE.Mesh(eyeGeo, p.cyanSoulGlowMat);
    eR.position.set(0.1, 0.07, 0.24);
    head.add(eL, eR);
    return animatedExtras;
  }

  if (monsterId === 'reef_hydra') {
    // Armored tidal osteoderm plates, barnacle crust & triple sea-serpent eyes/fin crests
    const plateGeo = new THREE.BoxGeometry(0.2, 0.12, 0.22);
    for (let i = 0; i < 4; i++) {
      for (const sx of [-1, 1]) {
        const plate = new THREE.Mesh(plateGeo, p.reefScaleMat);
        plate.position.set(sx * 0.28, 0.26 - i * 0.03, 0.26 - i * 0.26);
        plate.rotation.z = -sx * 0.48;
        torso.add(plate);
      }
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.3, 4), p.frostCrystalMat);
      fin.position.set(0, 0.44 - i * 0.04, 0.22 - i * 0.22);
      fin.rotation.x = -0.38;
      torso.add(fin);
    }
    const headOffsets: Array<[number, number, number]> = [
      [-0.34, 0.28, 0.42],
      [0, 0.44, 0.48],
      [0.34, 0.28, 0.42],
    ];
    for (const [ox, oy, oz] of headOffsets) {
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.046, 6, 5), p.cyanSoulGlowMat);
        eye.position.set(ox + sx * 0.12, oy + 0.06, oz + 0.32);
        head.add(eye);
      }
    }
    if (refs.tail) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.36, 4), p.reefScaleMat);
      fin.position.set(0, 0.14, -1.08);
      fin.rotation.x = -Math.PI * 0.45;
      refs.tail.add(fin);
    }
    const aura = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.58, 22), p.seaDepthAuraMat);
    aura.rotation.x = -Math.PI * 0.5;
    aura.position.y = 0.09;
    aura.name = 'realisticBossAura';
    aura.userData.spinSpeed = 0.46;
    refs.body.add(aura);
    animatedExtras.push(aura);
    return animatedExtras;
  }

  if (monsterId === 'khepri_tar_crusher') {
    // Obsidian scarab carapace chest + gilded bronze shoulder crests + molten tar fissure veins
    const shell = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34, 0), p.glossyChitinMat);
    shell.position.set(0, 0.14, 0.16);
    shell.scale.set(1.16, 0.94, 0.68);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), p.solarGoldGlowMat);
    core.position.set(0, 0.14, 0.31);
    const spikeGeo = new THREE.ConeGeometry(0.088, 0.38, 5);
    const sL = new THREE.Mesh(spikeGeo, p.gildedBronzeMat);
    sL.position.set(-0.62, 0.5, 0);
    sL.rotation.z = 0.56;
    const sR = new THREE.Mesh(spikeGeo, p.gildedBronzeMat);
    sR.position.set(0.62, 0.5, 0);
    sR.rotation.z = -0.56;
    torso.add(shell, core, sL, sR);
    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.gildedBronzeMat, -0.34, 0.16, 0.28, 4, -0.14);
      const sash = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 1.0), p.frayedLinenMat);
      sash.position.set(0, 0.1, -0.36);
      sash.rotation.x = 0.18;
      sash.name = 'realisticCloth';
      torso.add(sash);
      animatedExtras.push(sash);
    }
    const haloGrp = new THREE.Group();
    haloGrp.position.set(0, 0.28, -0.34);
    haloGrp.name = 'realisticBossHalo';
    haloGrp.userData.spinSpeed = 0.46;
    const hRing = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.038, 6, 20), p.gildedBronzeMat);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const ray = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.28, 4), p.solarGoldGlowMat);
      ray.position.set(Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0);
      ray.rotation.z = a - Math.PI * 0.5;
      haloGrp.add(ray);
    }
    haloGrp.add(hRing);
    head.add(haloGrp);
    animatedExtras.push(haloGrp);
    const eyeGeo = new THREE.SphereGeometry(0.048, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eL.position.set(-0.12, 0.08, 0.29);
    const eR = new THREE.Mesh(eyeGeo, p.amberGlintMat);
    eR.position.set(0.12, 0.08, 0.29);
    head.add(eL, eR);
    const aura = new THREE.Mesh(new THREE.RingGeometry(1.12, 1.62, 22), p.emberAuraMat);
    aura.rotation.x = -Math.PI * 0.5;
    aura.position.y = 0.1;
    aura.name = 'realisticBossAura';
    aura.userData.spinSpeed = 0.48;
    refs.body.add(aura);
    animatedExtras.push(aura);
    return animatedExtras;
  }

  if (monsterId === 'sobek_warden_boss') {
    // Sobek-Vane Marsh Warden: elongated armored crocodile snout + serrated golden fangs + gilded warden collar & halo
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.46), p.trollMossMat);
    snout.position.set(0, -0.02, 0.36);
    const toothGeo = new THREE.ConeGeometry(0.026, 0.11, 4);
    for (let i = 0; i < 3; i++) {
      for (const sx of [-1, 1]) {
        const t = new THREE.Mesh(toothGeo, p.fangIvoryMat);
        t.position.set(sx * 0.1, -0.1, 0.26 + i * 0.12);
        t.rotation.x = Math.PI;
        head.add(t);
      }
    }
    const eyeGeo = new THREE.SphereGeometry(0.05, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.venomGlowMat);
    eL.position.set(-0.12, 0.09, 0.29);
    const eR = new THREE.Mesh(eyeGeo, p.venomGlowMat);
    eR.position.set(0.12, 0.09, 0.29);
    head.add(snout, eL, eR);
    // Dorsal crocodile osteoderm scales + gilded bronze warden pauldron spikes
    const scaleGeo = new THREE.ConeGeometry(0.075, 0.32, 4);
    for (let i = 0; i < 4; i++) {
      const sc = new THREE.Mesh(scaleGeo, p.trollMossMat);
      sc.position.set(0, 0.32 - i * 0.14, -0.28);
      sc.rotation.x = -0.58;
      torso.add(sc);
    }
    const pec = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.14), p.gildedBronzeMat);
    pec.position.set(0, 0.24, 0.26);
    torso.add(pec);
    addScarStreak(torso, p.driedWoundMat, -0.12, 0.12, 0.34, 0.38, -0.54);
    // Rotating emerald marsh sun-disc halo & ground aura
    const haloGrp = new THREE.Group();
    haloGrp.position.set(0, 0.26, -0.32);
    haloGrp.name = 'realisticBossHalo';
    haloGrp.userData.spinSpeed = -0.44;
    const hRing = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.038, 6, 20), p.gildedBronzeMat);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), p.venomGlowMat);
      gem.position.set(Math.cos(a) * 0.76, Math.sin(a) * 0.76, 0);
      haloGrp.add(gem);
    }
    haloGrp.add(hRing);
    head.add(haloGrp);
    animatedExtras.push(haloGrp);
    const aura = new THREE.Mesh(new THREE.RingGeometry(1.12, 1.62, 22), p.emeraldAuraMat);
    aura.rotation.x = -Math.PI * 0.5;
    aura.position.y = 0.1;
    aura.name = 'realisticBossAura';
    aura.userData.spinSpeed = 0.44;
    refs.body.add(aura);
    animatedExtras.push(aura);
    return animatedExtras;
  }

  if (monsterId === 'sun_king_honor_guard') {
    // Gleaming gilded sun-disc crest + royal bronze shoulder wings + solar chest core & flowing gold-linen cape
    const crestGeo = new THREE.ConeGeometry(0.088, 0.42, 5);
    const cL = new THREE.Mesh(crestGeo, p.gildedBronzeMat);
    cL.position.set(-0.62, 0.5, 0);
    cL.rotation.z = 0.54;
    const cR = new THREE.Mesh(crestGeo, p.gildedBronzeMat);
    cR.position.set(0.62, 0.5, 0);
    cR.rotation.z = -0.54;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), p.solarGoldGlowMat);
    core.position.set(0, 0.16, 0.31);
    torso.add(cL, cR, core);
    if (detailLevel >= 2) {
      addChainLinkStrip(torso, p.gildedBronzeMat, -0.34, 0.18, 0.28, 4, -0.14);
      const mantle = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 1.08), p.frayedLinenMat);
      mantle.position.set(0, 0.12, -0.38);
      mantle.rotation.x = 0.18;
      mantle.name = 'realisticCloth';
      torso.add(mantle);
      animatedExtras.push(mantle);
    }
    const haloGrp = new THREE.Group();
    haloGrp.position.set(0, 0.28, -0.34);
    haloGrp.name = 'realisticBossHalo';
    haloGrp.userData.spinSpeed = 0.52;
    const hRing = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.04, 6, 20), p.gildedBronzeMat);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const ray = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.3, 4), p.solarGoldGlowMat);
      ray.position.set(Math.cos(a) * 0.84, Math.sin(a) * 0.84, 0);
      ray.rotation.z = a - Math.PI * 0.5;
      haloGrp.add(ray);
    }
    haloGrp.add(hRing);
    head.add(haloGrp);
    animatedExtras.push(haloGrp);
    const eyeGeo = new THREE.SphereGeometry(0.05, 6, 5);
    const eL = new THREE.Mesh(eyeGeo, p.solarGoldGlowMat);
    eL.position.set(-0.12, 0.08, 0.3);
    const eR = new THREE.Mesh(eyeGeo, p.solarGoldGlowMat);
    eR.position.set(0.12, 0.08, 0.3);
    head.add(eL, eR);
    const aura = new THREE.Mesh(new THREE.RingGeometry(1.14, 1.66, 24), p.solarHaloMat);
    aura.rotation.x = -Math.PI * 0.5;
    aura.position.y = 0.11;
    aura.name = 'realisticBossAura';
    aura.userData.spinSpeed = -0.46;
    refs.body.add(aura);
    animatedExtras.push(aura);
    return animatedExtras;
  }

  // scales_bearer_judge (Lv.96 Anubis Scales Judge Raid Boss)
  const scaleLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.08, 0.06, 8), p.gildedBronzeMat);
  scaleLeft.position.set(-0.58, 0.58, 0.18);
  const scaleRight = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.08, 0.06, 8), p.gildedBronzeMat);
  scaleRight.position.set(0.58, 0.52, 0.18);
  const lapisPec = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.22, 0.14), p.lapisEnamelMat);
  lapisPec.position.set(0, 0.22, 0.3);
  const judgeCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), p.aetherBlueGlowMat);
  judgeCore.position.set(0, 0.14, 0.36);
  torso.add(scaleLeft, scaleRight, lapisPec, judgeCore);

  if (detailLevel >= 2) {
    addChainLinkStrip(torso, p.gildedBronzeMat, -0.58, 0.54, 0.18, 3, 0);
    addChainLinkStrip(torso, p.gildedBronzeMat, 0.58, 0.48, 0.18, 3, 0);
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 1.12), p.lapisEnamelMat);
    cape.position.set(0, 0.12, -0.38);
    cape.rotation.x = 0.18;
    cape.name = 'realisticCloth';
    torso.add(cape);
    animatedExtras.push(cape);
  }

  // Rotating Lapis & Solar Judgment Halo behind Jackal-Judge head
  const haloGrp = new THREE.Group();
  haloGrp.position.set(0, 0.28, -0.34);
  haloGrp.name = 'realisticBossHalo';
  haloGrp.userData.spinSpeed = -0.5;
  const hRing = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.042, 6, 20), p.lapisEnamelMat);
  const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.52, 0.66, 20), p.frostAuraMat);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.072, 0), p.aetherBlueGlowMat);
    gem.position.set(Math.cos(a) * 0.84, Math.sin(a) * 0.84, 0);
    haloGrp.add(gem);
  }
  haloGrp.add(hRing, innerRing);
  head.add(haloGrp);
  animatedExtras.push(haloGrp);

  const eyeGeo = new THREE.SphereGeometry(0.052, 6, 5);
  const eL = new THREE.Mesh(eyeGeo, p.aetherBlueGlowMat);
  eL.position.set(-0.12, 0.08, 0.3);
  const eR = new THREE.Mesh(eyeGeo, p.aetherBlueGlowMat);
  eR.position.set(0.12, 0.08, 0.3);
  head.add(eL, eR);

  const floorAura = new THREE.Mesh(new THREE.RingGeometry(1.18, 1.72, 24), p.frostAuraMat);
  floorAura.rotation.x = -Math.PI * 0.5;
  floorAura.position.y = 0.11;
  floorAura.name = 'realisticBossAura';
  floorAura.userData.spinSpeed = 0.48;
  refs.body.add(floorAura);
  animatedExtras.push(floorAura);

  return animatedExtras;
}
