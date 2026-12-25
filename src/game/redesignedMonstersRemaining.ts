import * as THREE from 'three';
import type { MonsterTemplate } from '../shared/gameData';
import type { ProceduralMaterialLibrary } from './materials';
import { getMonsterPixelTextureSet } from './monsterTextures';
import {
  makeEyeGlowMat,
  type BuiltMonsterParts,
  type MonsterLodArchetype,
  type MonsterSpeciesAnim,
} from './redesignedMonsters';
import {
  createBatWingMembraneGeo,
  createBeveledAxeBladeGeo,
  createBeveledSwordBladeGeo,
  createCurvedCapeGeo,
  createFacetedGemGeo,
  createFlangedBoneGeo,
  createForgedSwordBladeGeo,
  createHeraldicShieldGeo,
  createOpenHoodGeo,
  createOrganicLoftGeo,
  createSkullGeo,
  createTaperedTubeGeo,
} from './sculptGeo';

type BipedWeaponType =
  | 'axe'
  | 'greataxe'
  | 'sword'
  | 'greatsword'
  | 'flamesword'
  | 'staff'
  | 'trident'
  | 'halberd'
  | 'club'
  | 'maul'
  | 'khopesh'
  | 'scepter'
  | 'cutlass'
  | 'crossbow'
  | 'claw'
  | 'fist';

type BipedOffhandType = 'none' | 'shield' | 'flail' | 'orb' | 'blade' | 'pistol';

interface BipedSpec {
  skinMat: THREE.MeshStandardMaterial;
  armorMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  weaponMat?: THREE.MeshStandardMaterial;
  eyeColor: number;
  eyeEmissive: number;
  speciesAnim: MonsterSpeciesAnim;
  lodArchetype: MonsterLodArchetype;
  weapon: BipedWeaponType;
  offhand?: BipedOffhandType;
  headStyle:
    | 'orc'
    | 'goblin'
    | 'minotaur'
    | 'cyclops'
    | 'skull'
    | 'lich'
    | 'vampire'
    | 'corsair'
    | 'nomad'
    | 'anubis'
    | 'mummy'
    | 'pharaoh'
    | 'priestess'
    | 'sea'
    | 'dread'
    | 'golem'
    | 'demon'
    | 'lizard';
  shoulderWidth?: number;
  torsoHeight?: number;
  legHeight?: number;
  hunch?: number;
  hornStyle?: 'none' | 'bull' | 'ram' | 'crown' | 'crystal' | 'fin' | 'nemes' | 'hood' | 'sun' | 'spikes';
  cape?: boolean;
  bannerMat?: THREE.MeshStandardMaterial;
  wings?: boolean;
  wingMat?: THREE.MeshStandardMaterial;
  tail?: boolean;
  tailMat?: THREE.MeshStandardMaterial;
  glowCoreColor?: number;
  glowCoreEmissive?: number;
  golemShards?: THREE.MeshStandardMaterial;
}

function attachWeaponToArm(
  arm: THREE.Group,
  weapon: BipedWeaponType,
  armLen: number,
  trimMat: THREE.MeshStandardMaterial,
  bladeMat: THREE.MeshStandardMaterial,
  shaftMat: THREE.MeshStandardMaterial,
  glowMat: THREE.MeshStandardMaterial
) {
  const g = new THREE.Group();
  g.position.set(0, -armLen * 0.88, 0.08);

  if (weapon === 'axe' || weapon === 'greataxe') {
    const sc = weapon === 'greataxe' ? 1.5 : 1.12;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032 * sc, 0.04 * sc, 1.0 * sc, 6), shaftMat);
    shaft.rotation.x = Math.PI * 0.44;
    shaft.position.set(0, 0.04, 0.28 * sc);
    const blade = new THREE.Mesh(createBeveledAxeBladeGeo(0.42 * sc, 0.3 * sc, 0.042 * sc, false, true), bladeMat);
    blade.position.set(0, 0.04, 0.65 * sc);
    const topSpike = new THREE.Mesh(new THREE.ConeGeometry(0.045 * sc, 0.28 * sc, 4), glowMat);
    topSpike.rotation.x = Math.PI * 0.44;
    topSpike.position.set(0, 0.06, 0.88 * sc);
    g.add(shaft, blade, topSpike);
    if (weapon === 'greataxe') {
      const blade2 = new THREE.Mesh(createBeveledAxeBladeGeo(0.38 * sc, 0.26 * sc, 0.042 * sc, false, true), bladeMat);
      blade2.rotation.y = Math.PI;
      blade2.position.set(0, 0.04, 0.65 * sc);
      g.add(blade2);
    }
  } else if (weapon === 'sword' || weapon === 'greatsword' || weapon === 'flamesword' || weapon === 'cutlass') {
    const len = weapon === 'greatsword' || weapon === 'flamesword' ? 1.42 : 0.96;
    const mat = weapon === 'flamesword' ? glowMat : bladeMat;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.075), trimMat);
    guard.position.set(0, 0, 0.14);
    const blade = new THREE.Mesh(
      weapon === 'cutlass'
        ? createBeveledSwordBladeGeo(len, 0.125, 0.028, 0.016)
        : createForgedSwordBladeGeo({
            length: len,
            baseWidth: 0.102,
            tipLength: len * 0.24,
            thickness: 0.018,
          }),
      mat
    );
    blade.rotation.x = Math.PI * 0.45;
    blade.position.set(0, 0.05, 0.16 + len * 0.45);
    g.add(guard, blade);
    if (weapon === 'greatsword' || weapon === 'flamesword') {
      const rune = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.032, len * 0.58), glowMat);
      rune.rotation.x = Math.PI * 0.45;
      rune.position.set(0, 0.06, 0.22 + len * 0.42);
      g.add(rune);
    }
  } else if (weapon === 'staff' || weapon === 'trident' || weapon === 'halberd' || weapon === 'scepter') {
    const poleLen = weapon === 'scepter' ? 1.35 : 1.72;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.038, poleLen, 6), shaftMat);
    pole.rotation.x = Math.PI * 0.42;
    pole.position.set(0, 0.05, 0.42);
    g.add(pole);

    if (weapon === 'staff') {
      const orb = new THREE.Mesh(createFacetedGemGeo(0.18, 0.26), glowMat);
      orb.position.set(0, 0.24, 1.12);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.028, 5, 10), trimMat);
      ring.position.set(0, 0.24, 1.12);
      g.add(orb, ring);
    } else if (weapon === 'trident') {
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.055, 0.055), bladeMat);
      cross.position.set(0, 0.24, 1.04);
      g.add(cross);
      for (const tx of [-0.18, 0, 0.18]) {
        const prong = new THREE.Mesh(new THREE.ConeGeometry(0.038, tx === 0 ? 0.46 : 0.34, 5), tx === 0 ? glowMat : bladeMat);
        prong.rotation.x = Math.PI * 0.45;
        prong.position.set(tx, 0.26, tx === 0 ? 1.26 : 1.18);
        g.add(prong);
      }
    } else if (weapon === 'halberd') {
      const blade = new THREE.Mesh(createBeveledAxeBladeGeo(0.44, 0.28, 0.04, false, true), bladeMat);
      blade.position.set(0, 0.22, 1.04);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.36, 5), glowMat);
      tip.rotation.x = Math.PI * 0.45;
      tip.position.set(0, 0.28, 1.26);
      g.add(blade, tip);
    } else {
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), glowMat);
      orb.position.set(0, 0.22, 1.04);
      const ankh = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.028, 5, 10), trimMat);
      ankh.position.set(0, 0.26, 1.04);
      g.add(orb, ankh);
    }
  } else if (weapon === 'club' || weapon === 'maul') {
    const isMaul = weapon === 'maul';
    const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.055, isMaul ? 1.52 : 1.1, 6), shaftMat);
    haft.rotation.x = Math.PI * 0.44;
    haft.position.set(0, 0.04, isMaul ? 0.5 : 0.36);
    const head = new THREE.Mesh(
      new THREE.DodecahedronGeometry(isMaul ? 0.33 : 0.19, 0),
      isMaul ? bladeMat : shaftMat
    );
    head.scale.set(isMaul ? 1.28 : 0.92, 0.98, 1.18);
    head.position.set(0, 0.08, isMaul ? 1.12 : 0.78);
    g.add(haft, head);
    for (const sx of [-1, 1]) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.042, isMaul ? 0.26 : 0.16, 4), isMaul ? glowMat : trimMat);
      spike.rotation.z = -sx * Math.PI * 0.5;
      spike.position.set(sx * (isMaul ? 0.4 : 0.18), 0.08, isMaul ? 1.12 : 0.78);
      g.add(spike);
    }
  } else if (weapon === 'khopesh') {
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.34, 6), trimMat);
    hilt.rotation.x = Math.PI * 0.45;
    hilt.position.set(0, 0, 0.14);
    const hook = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0, 0.02, 0.24],
          [0, 0.1, 0.58],
          [0, 0.26, 0.86],
          [0, 0.14, 1.06],
        ],
        0.052,
        0.016,
        8,
        5
      ),
      bladeMat
    );
    const edgeGlow = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), glowMat);
    edgeGlow.scale.set(0.42, 0.5, 2.0);
    edgeGlow.position.set(0, 0.22, 0.74);
    g.add(hilt, hook, edgeGlow);
  } else if (weapon === 'crossbow') {
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.78), shaftMat);
    stock.position.set(0, 0.02, 0.34);
    const prod = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.055, 0.09), trimMat);
    prod.position.set(0, 0.04, 0.58);
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.62, 5), glowMat);
    bolt.rotation.x = Math.PI * 0.5;
    bolt.position.set(0, 0.07, 0.5);
    g.add(stock, prod, bolt);
  } else if (weapon === 'claw') {
    for (const cx of [-0.08, 0, 0.08]) {
      const talon = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.38, 4), bladeMat);
      talon.rotation.x = Math.PI * 0.48;
      talon.position.set(cx, -0.02, 0.26);
      g.add(talon);
    }
  }
  arm.add(g);
}

function buildBipedMonster(
  spec: BipedSpec,
  body: THREE.Group,
  libs: ProceduralMaterialLibrary,
  detailLevel: 1 | 2 | 3
): BuiltMonsterParts {
  const px = getMonsterPixelTextureSet(libs);
  const d = detailLevel;
  const rPart = d === 3 ? 11 : d === 2 ? 8 : 6;

  const skinHit = spec.skinMat.clone();
  const armorHit = spec.armorMat.clone();
  const hitMaterials: THREE.MeshStandardMaterial[] = [skinHit, armorHit];

  const glowMat = makeEyeGlowMat(spec.eyeColor, spec.eyeEmissive, 2.15);
  const shW = spec.shoulderWidth ?? 0.56;
  const torsoH = spec.torsoHeight ?? 0.92;
  const legH = spec.legHeight ?? 0.72;
  const hunch = spec.hunch ?? 0.04;

  // Legs
  const makeLeg = (xOff: number) => {
    const legG = new THREE.Group();
    legG.position.set(xOff, legH, 0);
    const isBone = spec.headStyle === 'skull' || spec.headStyle === 'lich';
    const mesh = new THREE.Mesh(
      isBone
        ? createFlangedBoneGeo(legH * 0.88, 0.065, 1.35, rPart)
        : createOrganicLoftGeo(
            [
              { pos: [0, 0.04, 0], rx: 0.14, rz: 0.15 },
              { pos: [0, -legH * 0.46, 0.02], rx: 0.13, rz: 0.14 },
              { pos: [0, -legH * 0.92, 0], rx: 0.1, rz: 0.12 },
            ],
            rPart
          ),
      isBone ? skinHit : armorHit
    );
    if (isBone) mesh.position.y = -legH * 0.44;
    mesh.castShadow = true;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.3), armorHit);
    boot.position.set(0, -legH + 0.06, 0.05);
    legG.add(mesh, boot);
    return legG;
  };
  const leftLeg = makeLeg(-shW * 0.36);
  const rightLeg = makeLeg(shW * 0.36);
  body.add(leftLeg, rightLeg);

  // Torso
  const torsoG = new THREE.Group();
  torsoG.position.y = legH;
  body.add(torsoG);

  const isRibbed = spec.headStyle === 'skull';
  const torsoMesh = new THREE.Mesh(
    createOrganicLoftGeo(
      [
        { pos: [0, 0.0, 0], rx: shW * 0.56, rz: 0.24 },
        { pos: [0, torsoH * 0.45, hunch * 0.5], rx: shW * 0.68, rz: 0.28, frontBulge: 0.06 },
        { pos: [0, torsoH * 0.88, hunch], rx: shW * 0.88, rz: 0.32, backBulge: hunch * 1.4 },
      ],
      rPart
    ),
    isRibbed ? armorHit : skinHit
  );
  torsoMesh.castShadow = true;
  torsoG.add(torsoMesh);

  // Chest cuirass / collar / core
  const chestPlate = new THREE.Mesh(
    createOrganicLoftGeo(
      [
        { pos: [0, torsoH * 0.32, hunch * 0.4], rx: shW * 0.72, rz: 0.3 },
        { pos: [0, torsoH * 0.84, hunch], rx: shW * 0.92, rz: 0.35 },
      ],
      rPart
    ),
    armorHit
  );
  torsoG.add(chestPlate);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(shW * 0.62, shW * 0.6, 0.14, 10), spec.trimMat);
  belt.position.set(0, 0.12, 0.02);
  const kilt = new THREE.Mesh(new THREE.BoxGeometry(shW * 1.05, legH * 0.52, 0.38), armorHit);
  kilt.position.set(0, -legH * 0.18, 0.02);
  torsoG.add(belt, kilt);

  for (const s of [-1, 1]) {
    const pauldron = new THREE.Mesh(
      new THREE.SphereGeometry(shW * 0.37, Math.max(6, rPart - 2), 6, 0, Math.PI * 2, 0, Math.PI * 0.6),
      armorHit
    );
    pauldron.position.set(s * shW * 0.96, torsoH * 0.85, hunch);
    pauldron.rotation.z = -s * 0.28;
    const pSpike = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.32, 4), spec.golemShards ?? px.obsidianClaw);
    pSpike.position.set(s * shW * 1.06, torsoH * 1.03, hunch);
    pSpike.rotation.z = -s * 0.48;
    torsoG.add(pauldron, pSpike);

    if (spec.golemShards) {
      const crystal = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.54, 5), spec.golemShards);
      crystal.position.set(s * shW * 0.96, torsoH * 1.1, hunch);
      crystal.rotation.z = -s * 0.38;
      torsoG.add(crystal);
    }
  }

  if (spec.glowCoreColor !== undefined) {
    const coreMat = makeEyeGlowMat(spec.glowCoreColor, spec.glowCoreEmissive ?? spec.glowCoreColor, 1.9);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(shW * 0.26, 0), coreMat);
    core.position.set(0, torsoH * 0.62, hunch + 0.3);
    torsoG.add(core);
  }

  if (spec.cape) {
    const capeMesh = new THREE.Mesh(createCurvedCapeGeo(shW * 1.25, shW * 1.45, torsoH * 1.15, 0.04, 6, 4), armorHit);
    capeMesh.position.set(0, torsoH * 0.86, -0.22);
    capeMesh.rotation.x = 0.08;
    torsoG.add(capeMesh);
  }

  let tail: THREE.Object3D | undefined;
  if (spec.bannerMat) {
    const bannerG = new THREE.Group();
    bannerG.position.set(0, torsoH * 0.72, -0.24);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.25, 5), libs.timber);
    pole.position.y = 0.52;
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.03), spec.bannerMat);
    cloth.position.set(0, 0.82, -0.05);
    bannerG.add(pole, cloth);
    torsoG.add(bannerG);
    tail = bannerG;
  } else if (spec.tail) {
    const tailG = new THREE.Group();
    tailG.position.set(0, 0.14, -0.22);
    const tailMesh = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0, 0, 0],
          [0, -0.08, -0.45],
          [0, 0.14, -0.88],
        ],
        0.09,
        0.015,
        8,
        6
      ),
      spec.tailMat ?? skinHit
    );
    tailG.add(tailMesh);
    torsoG.add(tailG);
    tail = tailG;
  }

  let wings: [THREE.Object3D, THREE.Object3D] | undefined;
  if (spec.wings) {
    const wingMat = spec.wingMat ?? armorHit;
    const makeW = (s: number) => {
      const wg = new THREE.Group();
      wg.position.set(s * shW * 0.42, torsoH * 0.78, -0.22);
      const mem = new THREE.Mesh(createBatWingMembraneGeo(1.05, 0.65, s), wingMat);
      mem.position.set(0, 0.08, -0.04);
      mem.rotation.y = -s * 0.25;
      wg.add(mem);
      return wg;
    };
    const wL = makeW(-1);
    const wR = makeW(1);
    torsoG.add(wL, wR);
    wings = [wL, wR];
  }

  // Head
  const headG = new THREE.Group();
  headG.position.set(0, torsoH + 0.16, hunch + 0.04);

  if (spec.headStyle === 'skull' || spec.headStyle === 'lich') {
    const skull = new THREE.Mesh(createSkullGeo({ species: 'human', detail: d, width: 0.22, height: 0.24, depth: 0.22 }), skinHit);
    headG.add(skull);
    if (spec.headStyle === 'lich') {
      const hood = new THREE.Mesh(createOpenHoodGeo(0.28, 0.44, 0.2), armorHit);
      hood.position.set(0, -0.14, -0.02);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.12, 6), spec.trimMat);
      crown.position.set(0, 0.26, 0);
      headG.add(hood, crown);
    }
  } else if (spec.headStyle === 'orc' || spec.headStyle === 'goblin') {
    const isGob = spec.headStyle === 'goblin';
    const skull = new THREE.Mesh(
      createSkullGeo({ species: 'orc', detail: d, width: isGob ? 0.22 : 0.24, height: 0.22, depth: 0.24 }),
      skinHit
    );
    headG.add(skull);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.055, isGob ? 0.36 : 0.2, 4), skinHit);
      ear.rotation.z = -s * 1.15;
      ear.position.set(s * (isGob ? 0.32 : 0.24), 0.04, -0.02);
      headG.add(ear);
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.14, 4), px.toothBone);
      tusk.position.set(s * 0.1, -0.06, 0.24);
      headG.add(tusk);
    }
    if (isGob) {
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.24, 5), skinHit);
      nose.rotation.x = Math.PI * 0.56;
      nose.position.set(0, 0.0, 0.26);
      headG.add(nose);
    }
  } else if (spec.headStyle === 'minotaur' || spec.headStyle === 'anubis') {
    const isAnubis = spec.headStyle === 'anubis';
    const cranium = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.38), skinHit);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(isAnubis ? 0.18 : 0.26, 0.16, 0.32), skinHit);
    snout.position.set(0, -0.05, 0.26);
    headG.add(cranium, snout);
    if (isAnubis) {
      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.44, 4), skinHit);
        ear.position.set(s * 0.13, 0.36, -0.02);
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.32, 0.05), spec.trimMat);
        trim.position.set(s * 0.13, 0.32, 0.02);
        headG.add(ear, trim);
      }
    } else {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 5, 10), spec.trimMat);
      ring.position.set(0, -0.1, 0.43);
      headG.add(ring);
    }
  } else if (spec.headStyle === 'lizard') {
    const snout = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0, -0.14], rx: 0.2, rz: 0.2 },
          { pos: [0, -0.02, 0.12], rx: 0.17, rz: 0.16 },
          { pos: [0, -0.04, 0.36], rx: 0.1, rz: 0.1 },
        ],
        8,
        'z'
      ),
      skinHit
    );
    headG.add(snout);
    for (let i = 0; i < 3; i++) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.2, 4), spec.trimMat);
      fin.rotation.x = -0.35;
      fin.position.set(0, 0.22 - i * 0.04, 0.02 - i * 0.12);
      headG.add(fin);
    }
  } else {
    const headBase = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.36), skinHit);
    headG.add(headBase);
    if (spec.headStyle === 'corsair') {
      const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.12, 3), armorHit);
      hat.position.set(0, 0.22, 0);
      headG.add(hat);
    } else if (spec.headStyle === 'vampire') {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.2, 0.26, 7, 1, true, Math.PI * 0.65, Math.PI * 1.7), armorHit);
      collar.position.set(0, -0.04, -0.05);
      headG.add(collar);
    } else if (spec.headStyle === 'nomad') {
      const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.22, 8), armorHit);
      wrap.position.set(0, 0.14, 0);
      headG.add(wrap);
    }
  }

  // Eyes (or single giant Cyclops eye)
  if (spec.headStyle === 'cyclops') {
    const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 10), px.obsidianClaw);
    socket.rotation.x = Math.PI * 0.5;
    socket.position.set(0, 0.06, 0.19);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), glowMat);
    eye.position.set(0, 0.06, 0.22);
    headG.add(socket, eye);
  } else {
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), glowMat);
      eye.position.set(s * 0.095, 0.05, spec.headStyle === 'minotaur' || spec.headStyle === 'anubis' ? 0.22 : 0.19);
      headG.add(eye);
    }
  }

  // Headgear / Horns / Crowns / Nemes
  const hs = spec.hornStyle ?? 'none';
  if (hs === 'bull' || hs === 'ram') {
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [s * 0.16, 0.12, 0.0],
            [s * 0.44, 0.28, 0.06],
            [s * 0.5, 0.56, hs === 'ram' ? -0.16 : 0.22],
          ],
          0.09,
          0.016,
          7,
          6
        ),
        px.toothBone
      );
      headG.add(horn);
    }
  } else if (hs === 'crown' || hs === 'spikes') {
    for (let i = -2; i <= 2; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.05, hs === 'crown' ? 0.32 : 0.28, 4), i === 0 ? glowMat : spec.trimMat);
      spike.position.set(i * 0.088, 0.31, 0.06 - Math.abs(i) * 0.04);
      headG.add(spike);
    }
  } else if (hs === 'crystal') {
    for (const s of [-1, 0, 1]) {
      const shard = new THREE.Mesh(new THREE.ConeGeometry(0.065, s === 0 ? 0.34 : 0.24, 5), spec.golemShards ?? glowMat);
      shard.position.set(s * 0.14, 0.28, 0);
      shard.rotation.z = -s * 0.3;
      headG.add(shard);
    }
  } else if (hs === 'nemes') {
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.2, 0.44), armorHit);
    top.position.set(0, 0.18, -0.02);
    const uraeus = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.24, 5), spec.trimMat);
    uraeus.position.set(0, 0.34, 0.2);
    headG.add(top, uraeus);
    for (const s of [-1, 1]) {
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 0.24), armorHit);
      flap.position.set(s * 0.25, -0.06, 0);
      headG.add(flap);
    }
    if (spec.headStyle === 'pharaoh') {
      const sunHalo = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.055, 7, 20), glowMat);
      sunHalo.position.set(0, torsoH + 0.34, -0.26);
      torsoG.add(sunHalo);
    }
  } else if (hs === 'sun') {
    const disk = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), glowMat);
    disk.position.set(0, 0.38, 0);
    const horns = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.03, 5, 12, Math.PI), spec.trimMat);
    horns.rotation.z = Math.PI;
    horns.position.set(0, 0.38, 0);
    headG.add(disk, horns);
  } else if (hs === 'fin') {
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.38), spec.trimMat);
    crest.position.set(0, 0.26, -0.04);
    headG.add(crest);
  }

  torsoG.add(headG);

  // Arms + Weapons + Offhands
  const armLen = torsoH * 0.82;
  const makeArm = (s: number) => {
    const armG = new THREE.Group();
    armG.position.set(s * (shW * 0.96), torsoH * 0.8, hunch);
    const limb = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0.02, 0], rx: 0.14, rz: 0.14 },
          { pos: [s * 0.03, -armLen * 0.45, 0.04], rx: 0.12, rz: 0.12 },
          { pos: [s * 0.03, -armLen * 0.88, 0.08], rx: 0.13, rz: 0.13 },
        ],
        rPart
      ),
      skinHit
    );
    limb.castShadow = true;
    armG.add(limb);
    return armG;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  attachWeaponToArm(
    rightArm,
    spec.weapon,
    armLen,
    spec.trimMat,
    spec.weaponMat ?? libs.steelMetal,
    libs.bark,
    glowMat
  );

  const off = spec.offhand ?? 'none';
  if (off === 'shield') {
    const shield = new THREE.Mesh(createHeraldicShieldGeo(0.56, 0.68, 0.06, 'heater'), armorHit);
    shield.rotation.y = -Math.PI * 0.42;
    shield.position.set(-0.18, -armLen * 0.56, 0.14);
    leftArm.add(shield);
  } else if (off === 'flail') {
    const flail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.58, 0.12), glowMat);
    flail.position.set(0, -armLen * 0.95, 0.18);
    leftArm.add(flail);
  } else if (off === 'orb') {
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), glowMat);
    orb.position.set(-0.04, -armLen * 0.86, 0.16);
    leftArm.add(orb);
  } else if (off === 'blade') {
    attachWeaponToArm(
      leftArm,
      'sword',
      armLen,
      spec.trimMat,
      spec.weaponMat ?? libs.steelMetal,
      libs.bark,
      glowMat
    );
  } else if (off === 'pistol') {
    const pistol = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.42), libs.darkIron);
    pistol.position.set(-0.03, -armLen * 0.84, 0.24);
    leftArm.add(pistol);
  }

  torsoG.add(leftArm, rightArm);

  return {
    torso: torsoG,
    head: headG,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    wings,
    tail,
    hitMaterials,
    lodArchetype: spec.lodArchetype,
    speciesAnim: spec.speciesAnim,
  };
}

function buildCanineVariant(
  furMat: THREE.MeshStandardMaterial,
  ruffMat: THREE.MeshStandardMaterial,
  eyeColor: number,
  eyeEmissive: number,
  variant: 'frost' | 'shadow' | 'jackal' | 'hellhound',
  body: THREE.Group,
  libs: ProceduralMaterialLibrary,
  detailLevel: 1 | 2 | 3
): BuiltMonsterParts {
  const px = getMonsterPixelTextureSet(libs);
  const rPart = detailLevel >= 2 ? 10 : 6;
  const furHit = furMat.clone();
  const ruffHit = ruffMat.clone();
  const hitMaterials = [furHit, ruffHit];
  const eyeMat = makeEyeGlowMat(eyeColor, eyeEmissive, 2.15);

  const torsoG = new THREE.Group();
  torsoG.position.y = 0.62;
  body.add(torsoG);

  const bodyLoft = new THREE.Mesh(
    createOrganicLoftGeo(
      [
        { pos: [0, -0.02, -0.58], rx: 0.24, rz: 0.24 },
        { pos: [0, 0.02, -0.22], rx: 0.3, rz: 0.3 },
        { pos: [0, 0.09, 0.22], rx: 0.39, rz: 0.39, topRidge: 0.11 },
        { pos: [0, 0.15, 0.5], rx: 0.3, rz: 0.3 },
      ],
      rPart,
      'z'
    ),
    furHit
  );
  bodyLoft.castShadow = true;
  torsoG.add(bodyLoft);

  const ruff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), ruffHit);
  ruff.scale.set(1.04, 0.94, 0.88);
  ruff.position.set(0, 0.15, 0.34);
  torsoG.add(ruff);

  if (variant === 'frost') {
    for (let i = 0; i < 5; i++) {
      const shard = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.38, 4), px.iceCrystal);
      shard.rotation.x = -0.55;
      shard.position.set(0, 0.36 - i * 0.02, 0.26 - i * 0.19);
      torsoG.add(shard);
    }
  } else if (variant === 'hellhound') {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.052, 5, 12), px.orcPlate);
    collar.position.set(0, 0.15, 0.44);
    torsoG.add(collar);
    for (let i = 0; i < 5; i++) {
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.082, 0.36, 4), eyeMat);
      flame.rotation.x = -0.45;
      flame.position.set(0, 0.4 - i * 0.02, 0.24 - i * 0.19);
      torsoG.add(flame);
    }
  } else if (variant === 'shadow') {
    for (const s of [-1, 1]) {
      const wisp = new THREE.Mesh(new THREE.ConeGeometry(0.082, 0.42, 4), eyeMat);
      wisp.rotation.z = -s * 0.5;
      wisp.rotation.x = -0.4;
      wisp.position.set(s * 0.3, 0.3, 0.12);
      torsoG.add(wisp);
    }
  } else {
    for (let i = 0; i < 4; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 4), px.obsidianClaw);
      spike.rotation.x = -0.55;
      spike.position.set(0, 0.34 - i * 0.02, 0.24 - i * 0.2);
      torsoG.add(spike);
    }
  }

  const headG = new THREE.Group();
  headG.position.set(0, 0.22, 0.56);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.4), furHit);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.15, 0.36), ruffHit);
  snout.position.set(0, -0.02, 0.29);
  const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.32), furHit);
  lowerJaw.position.set(0, -0.14, 0.28);
  lowerJaw.rotation.x = 0.24;
  headG.add(skull, snout, lowerJaw);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(
      new THREE.ConeGeometry(0.075, variant === 'jackal' ? 0.42 : 0.3, 4),
      furHit
    );
    ear.position.set(s * 0.14, 0.28, -0.02);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.052, 6, 5), eyeMat);
    eye.position.set(s * 0.11, 0.07, 0.2);
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.13, 4), px.toothBone);
    fang.rotation.x = Math.PI;
    fang.position.set(s * 0.06, -0.09, 0.4);
    headG.add(ear, eye, fang);
    if (variant === 'hellhound' || variant === 'shadow') {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.44, 5), px.demonHorn);
      horn.rotation.x = -0.45;
      horn.rotation.z = -s * 0.38;
      horn.position.set(s * 0.17, 0.26, -0.08);
      headG.add(horn);
    }
  }
  torsoG.add(headG);

  const tailG = new THREE.Group();
  tailG.position.set(0, 0.05, -0.56);
  const tailM = new THREE.Mesh(
    createTaperedTubeGeo(
      [
        [0, 0, 0],
        [0, 0.08, -0.35],
        [0, variant === 'hellhound' ? 0.28 : 0.04, -0.62],
      ],
      0.085,
      0.018,
      7,
      6
    ),
    variant === 'hellhound' ? eyeMat : ruffHit
  );
  tailG.add(tailM);
  torsoG.add(tailG);

  const makePaw = (x: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0.56, z);
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.16), furHit);
    m.position.y = -0.28;
    g.add(m);
    body.add(g);
    return g;
  };
  const leftLeg = makePaw(-0.24, 0.4);
  const rightLeg = makePaw(0.24, 0.4);
  const leftArm = makePaw(-0.22, -0.4);
  const rightArm = makePaw(0.22, -0.4);

  return {
    torso: torsoG,
    head: headG,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    tail: tailG,
    hitMaterials,
    lodArchetype: 'wolf',
    speciesAnim: 'wolf',
  };
}

function buildDragonOrHydra(
  templateId: string,
  tpl: MonsterTemplate,
  body: THREE.Group,
  libs: ProceduralMaterialLibrary,
  detailLevel: 1 | 2 | 3
): BuiltMonsterParts {
  const px = getMonsterPixelTextureSet(libs);
  const isHydra = templateId === 'venom_hydra' || templateId === 'reef_hydra';
  const isFrost = templateId === 'frost_drake';
  const isElder = templateId === 'elder_wyrm';
  const isReef = templateId === 'reef_hydra';

  const scaleMat = isReef
    ? px.hydraTidal
    : isHydra
    ? px.hydraVenom
    : isFrost
    ? px.dragonFrost
    : isElder
    ? px.dragonElder
    : px.dragonScarlet;
  const trimMat = isFrost ? px.iceCrystal : isReef ? px.sirenScale : px.mummyGold;
  const scaleHit = scaleMat.clone();
  const trimHit = trimMat.clone();
  const hitMaterials = [scaleHit, trimHit];
  const eyeMat = makeEyeGlowMat(tpl.accentColor, tpl.accentColor, 1.9);
  const rPart = detailLevel >= 2 ? 10 : 6;

  const torsoG = new THREE.Group();
  torsoG.position.y = 0.72;
  body.add(torsoG);

  const trunk = new THREE.Mesh(
    createOrganicLoftGeo(
      [
        { pos: [0, -0.06, -0.68], rx: 0.28, rz: 0.26 },
        { pos: [0, 0.04, -0.1], rx: 0.48, rz: 0.42 },
        { pos: [0, 0.16, 0.44], rx: 0.42, rz: 0.38 },
      ],
      rPart,
      'z'
    ),
    scaleHit
  );
  trunk.castShadow = true;
  torsoG.add(trunk);

  const belly = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.96), trimHit);
  belly.position.set(0, -0.2, 0.02);
  torsoG.add(belly);

  // Bigger jagged dorsal spine spikes
  for (let i = 0; i < 6; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.082, 0.42, 4), i % 2 === 0 ? trimHit : eyeMat);
    spike.rotation.x = -0.38;
    spike.position.set(0, 0.56 - i * 0.04, 0.34 - i * 0.19);
    torsoG.add(spike);
  }

  // Head / 3-Headed Hydra cluster
  const headG = new THREE.Group();
  headG.position.set(0, 0.34, 0.48);

  const addDragonHeadAt = (ox: number, oy: number, oz: number, yaw: number) => {
    const neck = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0, -0.12, -0.08],
          [ox * 0.65, oy * 0.45 + 0.14, oz * 0.55 + 0.12],
          [ox, oy, oz],
        ],
        0.175,
        0.12,
        7,
        6
      ),
      scaleHit
    );
    headG.add(neck);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.46), scaleHit);
    skull.position.set(ox, oy, oz + 0.18);
    skull.rotation.y = yaw;
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.4), trimHit);
    jaw.position.set(ox, oy - 0.13, oz + 0.22);
    jaw.rotation.y = yaw;
    const throatGlow = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), eyeMat);
    throatGlow.position.set(ox, oy - 0.06, oz + 0.3);
    headG.add(skull, jaw, throatGlow);
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.46, 4), px.toothBone);
      horn.rotation.x = -0.62;
      horn.rotation.z = -s * 0.32;
      horn.position.set(ox + s * 0.13, oy + 0.24, oz + 0.04);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.048, 6, 5), eyeMat);
      eye.position.set(ox + s * 0.12, oy + 0.06, oz + 0.31);
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.13, 4), px.toothBone);
      fang.rotation.x = Math.PI;
      fang.position.set(ox + s * 0.08, oy - 0.1, oz + 0.36);
      headG.add(horn, eye, fang);
    }
  };

  if (isHydra) {
    addDragonHeadAt(-0.34, 0.28, 0.42, 0.28);
    addDragonHeadAt(0, 0.44, 0.48, 0);
    addDragonHeadAt(0.34, 0.28, 0.42, -0.28);
  } else {
    addDragonHeadAt(0, 0.32, 0.38, 0);
  }
  torsoG.add(headG);

  // Wings (Winged Drakes & Wyrms)
  let wings: [THREE.Object3D, THREE.Object3D] | undefined;
  if (!isHydra) {
    const makeW = (s: number) => {
      const wg = new THREE.Group();
      wg.position.set(s * 0.34, 0.34, 0.08);
      const spar = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.07, 0.08), trimHit);
      spar.position.set(s * 0.56, 0.18, 0);
      spar.rotation.z = s * 0.24;
      const mem = new THREE.Mesh(createBatWingMembraneGeo(1.18, 0.72, s), scaleHit);
      mem.rotation.x = Math.PI * 0.42;
      mem.position.set(0, 0.06, -0.04);
      wg.add(spar, mem);
      return wg;
    };
    const wL = makeW(-1);
    const wR = makeW(1);
    torsoG.add(wL, wR);
    wings = [wL, wR];
  }

  // Tail
  const tailG = new THREE.Group();
  tailG.position.set(0, -0.04, -0.68);
  const tailMesh = new THREE.Mesh(
    createTaperedTubeGeo(
      [
        [0, 0, 0],
        [0, -0.08, -0.52],
        [0, 0.12, -1.04],
      ],
      0.16,
      0.025,
      8,
      6
    ),
    scaleHit
  );
  const tailTip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 4), eyeMat);
  tailTip.rotation.x = -Math.PI * 0.45;
  tailTip.position.set(0, 0.14, -1.14);
  tailG.add(tailMesh, tailTip);
  torsoG.add(tailG);

  const makeLeg = (x: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0.62, z);
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.62, 0.24), scaleHit);
    l.position.y = -0.31;
    g.add(l);
    body.add(g);
    return g;
  };

  return {
    torso: torsoG,
    head: headG,
    leftLeg: makeLeg(-0.34, 0.36),
    rightLeg: makeLeg(0.34, 0.36),
    leftArm: makeLeg(-0.34, -0.36),
    rightArm: makeLeg(0.34, -0.36),
    wings,
    tail: tailG,
    hitMaterials,
    lodArchetype: isHydra ? 'default' : 'demon',
    speciesAnim: 'dragon',
  };
}

/**
 * Builds distinct, unmistakable chunky 3D models with shared nearest-neighbor pixel textures
 * for all 59 remaining monster species beyond the flagship 8.
 */
export function buildRemainingRedesignedMonster(
  templateId: string,
  tpl: MonsterTemplate,
  body: THREE.Group,
  libs: ProceduralMaterialLibrary,
  detailLevel: 1 | 2 | 3
): BuiltMonsterParts {
  const px = getMonsterPixelTextureSet(libs);
  const d = detailLevel;
  const rPart = d === 3 ? 12 : d === 2 ? 9 : 6;

  // --------------------------------------------------------------------------
  // 1. BURROWERS, SLIMES & KRAKEN
  // --------------------------------------------------------------------------
  if (templateId === 'rotworm') {
    const hideHit = px.wormHide.clone();
    hideHit.roughness = 0.26;
    hideHit.metalness = 0.08;
    const hitMaterials = [hideHit];
    const bellyMat = new THREE.MeshStandardMaterial({ color: 0xb08b72, roughness: 0.34, metalness: 0.04 });
    const collarMat = new THREE.MeshStandardMaterial({ color: 0x5c261b, roughness: 0.28, metalness: 0.06 });
    const gulletMat = new THREE.MeshStandardMaterial({ color: 0x1e090a, roughness: 0.2 });
    const toothMat = makeEyeGlowMat(0xf5ead2, 0x854d0e, 0.32);

    const torsoG = new THREE.Group();
    torsoG.position.y = 0.26;
    body.add(torsoG);

    // 11 deeply ribbed, glistening undulating body segments along an S-curve
    const segCount = 11;
    const segRadii = [0.22, 0.28, 0.33, 0.36, 0.37, 0.36, 0.34, 0.30, 0.26, 0.21, 0.16];
    for (let i = 0; i < segCount; i++) {
      const t = i / (segCount - 1);
      const z = 0.56 - t * 1.56;
      const x = Math.sin(t * Math.PI * 1.65) * 0.14;
      const y = 0.32 - t * 0.14 + Math.sin(t * Math.PI) * 0.08;
      const r = segRadii[i];
      const seg = new THREE.Mesh(
        new THREE.SphereGeometry(r, 12, 9),
        i % 2 === 0 ? hideHit : collarMat
      );
      seg.scale.set(1.06, 0.88, 0.72);
      seg.position.set(x, y, z);
      seg.castShadow = true;
      torsoG.add(seg);

      // Ribbed fleshy annuli seam & pale wet underside ridge
      const belly = new THREE.Mesh(new THREE.SphereGeometry(r * 0.72, 8, 6), bellyMat);
      belly.scale.set(1.0, 0.45, 0.78);
      belly.position.set(x, y - r * 0.52, z);
      torsoG.add(belly);
    }

    // Distinct flared muscular head collar + gaping dark toothed maw
    const headG = new THREE.Group();
    headG.position.set(0.02, 0.42, 0.68);
    const neckCollar = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.085, 9, 16), collarMat);
    neckCollar.position.z = -0.02;
    const mawRim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.058, 8, 14), hideHit);
    mawRim.position.z = 0.14;
    const gullet = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.13, 0.24, 12), gulletMat);
    gullet.rotation.x = Math.PI * 0.5;
    gullet.position.z = 0.06;
    headG.add(neckCollar, mawRim, gullet);

    // Outer & inner concentric rings of sharp slender inward-curving needle fangs
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.17, 6), toothMat);
      tooth.position.set(Math.cos(a) * 0.19, Math.sin(a) * 0.19, 0.17);
      tooth.rotation.set(Math.PI * 0.62, 0, -a + Math.PI * 0.5);
      headG.add(tooth);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.35;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.12, 5), toothMat);
      tooth.position.set(Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0.15);
      tooth.rotation.set(Math.PI * 0.66, 0, -a + Math.PI * 0.5);
      headG.add(tooth);
    }
    torsoG.add(headG);

    const tailG = new THREE.Group();
    tailG.position.set(-0.08, 0.16, -1.04);
    const tailEnd = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.48, 9), hideHit);
    tailEnd.rotation.x = -Math.PI * 0.5;
    tailEnd.position.z = -0.22;
    tailG.add(tailEnd);
    torsoG.add(tailG);

    return {
      torso: torsoG,
      head: headG,
      tail: tailG,
      hitMaterials,
      lodArchetype: 'default',
      speciesAnim: 'worm',
    };
  }

  if (templateId === 'swamp_slime') {
    const gelHit = px.slimeGel.clone();
    gelHit.roughness = 0.14;
    gelHit.metalness = 0.08;
    const hitMaterials = [gelHit];
    const baseRimMat = new THREE.MeshStandardMaterial({ color: 0x0b3b24, roughness: 0.58 });
    const coreMat = makeEyeGlowMat(0xdcfce7, 0x22c55e, 1.35);
    const eyeMat = makeEyeGlowMat(0xfef9c3, 0x84cc16, 1.85);
    const pupilMat = new THREE.MeshStandardMaterial({ color: 0x091a10, roughness: 0.1 });

    const torsoG = new THREE.Group();
    torsoG.position.y = 0.46;
    body.add(torsoG);

    const dome = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, -0.42, 0], rx: 0.74, rz: 0.74 },
          { pos: [0, -0.08, 0], rx: 0.64, rz: 0.64 },
          { pos: [0, 0.34, 0], rx: 0.42, rz: 0.42 },
          { pos: [0, 0.58, 0], rx: 0.2, rz: 0.2 },
        ],
        rPart
      ),
      gelHit
    );
    dome.castShadow = true;
    const baseRim = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.075, 6, 14), baseRimMat);
    baseRim.rotation.x = Math.PI * 0.5;
    baseRim.position.y = -0.39;
    const innerCore = new THREE.Mesh(new THREE.SphereGeometry(0.24, 7, 6), coreMat);
    innerCore.position.set(0, 0.08, -0.02);
    const innerSkull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), px.skelBone);
    innerSkull.position.set(-0.08, -0.06, -0.08);
    torsoG.add(dome, baseRim, innerCore, innerSkull);

    // Sculpted wet dorsal ridge & suspended toxic bubbles for clearer silhouette read
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.065 + (i % 2) * 0.025, 6, 5), coreMat);
      orb.position.set(Math.cos(a) * 0.42, -0.1 + (i % 3) * 0.14, Math.sin(a) * 0.42);
      torsoG.add(orb);
    }

    const headG = new THREE.Group();
    headG.position.set(0, 0.14, 0.52);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.105, 7, 6), eyeMat);
      eye.position.set(s * 0.21, 0.06, 0.02);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.052, 6, 5), pupilMat);
      pupil.position.set(s * 0.21, 0.06, 0.105);
      const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), coreMat);
      bubble.position.set(s * 0.36, 0.38, -0.32);
      const tendril = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.28, 5), gelHit);
      tendril.position.set(s * 0.32, -0.22, -0.04);
      tendril.rotation.set(0.35, 0, -s * 0.55);
      headG.add(eye, pupil, bubble, tendril);
    }
    torsoG.add(headG);

    return {
      torso: torsoG,
      head: headG,
      hitMaterials,
      lodArchetype: 'default',
      speciesAnim: 'slime',
    };
  }

  if (templateId === 'charybdis_kraken') {
    const mantleHit = px.krakenMantle.clone();
    const hitMaterials = [mantleHit];
    const cyanEye = makeEyeGlowMat(0x38bdf8, 0x0ea5e9, 2.1);

    const torsoG = new THREE.Group();
    torsoG.position.y = 0.85;
    body.add(torsoG);

    const dome = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, -0.32, 0], rx: 0.62, rz: 0.62 },
          { pos: [0, 0.34, 0], rx: 0.78, rz: 0.78 },
          { pos: [0, 1.05, -0.08], rx: 0.52, rz: 0.58 },
          { pos: [0, 1.48, -0.18], rx: 0.18, rz: 0.24 },
        ],
        rPart
      ),
      mantleHit
    );
    dome.castShadow = true;
    torsoG.add(dome);

    const headG = new THREE.Group();
    headG.position.set(0, 0.18, 0.58);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), cyanEye);
      eye.position.set(s * 0.27, 0.08, 0.09);
      const crownFin = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.62, 4), cyanEye);
      crownFin.position.set(s * 0.44, 0.92, -0.08);
      crownFin.rotation.z = -s * 0.42;
      headG.add(eye, crownFin);
    }
    torsoG.add(headG);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.52, -0.25, 0.36);
    const rightArm = new THREE.Group();
    rightArm.position.set(0.52, -0.25, 0.36);

    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const sx = Math.sin(ang);
      const sz = Math.cos(ang);
      const tent = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [sx * 0.35, -0.2, sz * 0.35],
            [sx * 0.95, -0.58, sz * 0.95],
            [sx * 1.45, -0.22, sz * 1.45],
          ],
          0.16,
          0.03,
          8,
          6
        ),
        mantleHit
      );
      tent.castShadow = true;
      if (i === 1 || i === 2) {
        tent.position.set(-0.2, 0.1, -0.1);
        rightArm.add(tent);
      } else if (i === 6 || i === 7) {
        tent.position.set(0.2, 0.1, -0.1);
        leftArm.add(tent);
      } else {
        torsoG.add(tent);
      }
    }
    torsoG.add(leftArm, rightArm);

    return {
      torso: torsoG,
      head: headG,
      leftArm,
      rightArm,
      hitMaterials,
      lodArchetype: 'default',
      speciesAnim: 'kraken',
    };
  }

  // --------------------------------------------------------------------------
  // 2. CANINES & HELLHOUND (Frost Wolf, Shadow Wolf, Desert Jackal, Abyssal Fiend)
  // --------------------------------------------------------------------------
  if (templateId === 'frost_wolf') {
    return buildCanineVariant(px.frostFur, px.iceCrystal, 0x38bdf8, 0x0284c7, 'frost', body, libs, d);
  }
  if (templateId === 'shadow_wolf') {
    return buildCanineVariant(px.shadowFur, px.obsidianClaw, 0xa855f7, 0x7e22ce, 'shadow', body, libs, d);
  }
  if (templateId === 'desert_jackal') {
    return buildCanineVariant(px.jackalFur, px.desertCloth, 0xf59e0b, 0xd97706, 'jackal', body, libs, d);
  }
  if (templateId === 'sunback_hyena') {
    return buildCanineVariant(px.goblinLeather, px.desertCloth, 0xfbbf24, 0xd97706, 'jackal', body, libs, d);
  }
  if (templateId === 'abyssal_fiend') {
    return buildCanineVariant(px.demonHide, px.demonHorn, 0xfbbf24, 0xff4500, 'hellhound', body, libs, d);
  }

  // --------------------------------------------------------------------------
  // 3. ARACHNIDS, CRABS, SCARABS & SCORPIONS
  // --------------------------------------------------------------------------
  if (templateId === 'broodmother_vileweb') {
    const carapaceHit = px.broodChitin.clone();
    const legHit = px.spiderLeg.clone();
    const hitMaterials = [carapaceHit, legHit];
    const venomEye = makeEyeGlowMat(0x10b981, 0x059669, 1.9);

    const torsoG = new THREE.Group();
    torsoG.position.y = 0.56;
    body.add(torsoG);

    const abd = new THREE.Mesh(new THREE.SphereGeometry(0.68, rPart, 8), carapaceHit);
    abd.scale.set(1.08, 0.9, 1.38);
    abd.position.set(0, 0.24, -0.58);
    abd.castShadow = true;
    torsoG.add(abd);

    for (const ex of [-0.36, 0, 0.36]) {
      const egg = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 5), venomEye);
      egg.position.set(ex, 0.56, -0.56 + (ex === 0 ? -0.18 : 0.08));
      torsoG.add(egg);
    }
    for (const s of [-1, 1]) {
      for (const sz of [-0.95, -0.58, -0.22]) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.38, 4), px.obsidianClaw);
        spike.position.set(s * 0.58, 0.5, sz);
        spike.rotation.z = -s * 0.55;
        torsoG.add(spike);
      }
    }

    const headG = new THREE.Group();
    headG.position.set(0, 0.14, 0.44);
    const ceph = new THREE.Mesh(new THREE.DodecahedronGeometry(0.39, 0), carapaceHit);
    headG.add(ceph);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.072, 6, 5), venomEye);
      eye.position.set(s * 0.14, 0.13, 0.31);
      const eye2 = new THREE.Mesh(new THREE.SphereGeometry(0.048, 5, 4), venomEye);
      eye2.position.set(s * 0.26, 0.1, 0.24);
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.42, 4), px.obsidianClaw);
      fang.rotation.x = Math.PI * 0.72;
      fang.position.set(s * 0.13, -0.14, 0.38);
      headG.add(eye, eye2, fang);
    }
    torsoG.add(headG);

    const makeLegs = (s: number) => {
      const grp = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const zOff = 0.32 - i * 0.22;
        const leg = new THREE.Mesh(
          createTaperedTubeGeo(
            [
              [s * 0.24, 0.42, zOff],
              [s * 0.88, 0.82, zOff],
              [s * 1.18, 0.04, zOff],
            ],
            0.07,
            0.025,
            6,
            5
          ),
          legHit
        );
        leg.castShadow = true;
        grp.add(leg);
      }
      body.add(grp);
      return grp;
    };
    const leftLeg = makeLegs(-1);
    const rightLeg = makeLegs(1);

    return {
      torso: torsoG,
      head: headG,
      leftLeg,
      rightLeg,
      hitMaterials,
      lodArchetype: 'spider',
      speciesAnim: 'spider',
    };
  }

  if (templateId === 'sand_crab') {
    // Hero redesign: bold, clean Coral Pinchcrab with clear top-down silhouette,
    // darker underside belly, cream carapace lip, articulated upper/lower crusher claws,
    // tall stalked eyes with glossy dark pupils & golden sclera, and splayed dark-tipped legs.
    const shellHit = px.crabShell.clone();
    shellHit.roughness = 0.28;
    shellHit.metalness = 0.16;
    const hitMaterials = [shellHit];
    const bellyMat = new THREE.MeshStandardMaterial({ color: 0x451414, roughness: 0.72, metalness: 0.06 });
    const creamLipMat = new THREE.MeshStandardMaterial({ color: 0xfbe3c4, roughness: 0.42, metalness: 0.08 });
    const clawTipMat = new THREE.MeshStandardMaterial({ color: 0x2a1414, roughness: 0.24, metalness: 0.26 });
    const eyeScleraMat = makeEyeGlowMat(0xfef08a, 0xeab308, 1.65);
    const pupilMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0f, roughness: 0.06, metalness: 0.12 });
    const barnacleMat = new THREE.MeshStandardMaterial({ color: 0xd9cbb8, roughness: 0.78, metalness: 0.04 });
    const aquaPoreMat = makeEyeGlowMat(0x67e8f9, 0x0891b2, 1.15);

    const torsoG = new THREE.Group();
    torsoG.position.y = 0.38;
    body.add(torsoG);

    // Sculpted domed coral carapace (replaces flat cylinder blob)
    const domeGeo = new THREE.SphereGeometry(0.76, Math.max(10, rPart), 7, 0, Math.PI * 2, 0, Math.PI * 0.54);
    const shell = new THREE.Mesh(domeGeo, shellHit);
    shell.scale.set(1.28, 0.62, 0.92);
    shell.position.y = -0.02;
    shell.castShadow = true;
    torsoG.add(shell);

    // Darker underside belly plate for strong ground contrast & grounded volume
    const belly = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.62, 0.2, 10), bellyMat);
    belly.scale.set(1.22, 1.0, 0.86);
    belly.position.y = -0.12;
    torsoG.add(belly);

    // Crisp ivory/cream rim lip framing the top-down silhouette
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.055, 6, 16), creamLipMat);
    lip.rotation.x = Math.PI * 0.5;
    lip.scale.set(1.27, 0.92, 0.85);
    lip.position.y = -0.02;
    torsoG.add(lip);

    // Layered carapace ridge plate + subtle asymmetric barnacle clusters + reef-glow pores
    const dorsalPlateGeo = new THREE.BoxGeometry(0.46, 0.08, 0.16);
    for (let pi = 0; pi < 2; pi++) {
      const plate = new THREE.Mesh(dorsalPlateGeo, creamLipMat);
      plate.position.set(0, 0.42 - pi * 0.08, -0.04 - pi * 0.22);
      plate.scale.set(1 - pi * 0.22, 1, 1);
      plate.rotation.x = -0.2 - pi * 0.25;
      torsoG.add(plate);
    }
    const barnacleGeo = new THREE.CylinderGeometry(0.036, 0.064, 0.085, 6);
    const barnacleCoords: Array<[number, number, number, number]> = [
      [-0.56, 0.24, -0.24, 1.0],
      [-0.44, 0.31, -0.34, 0.72],
      [0.48, 0.26, -0.18, 0.88],
      [0.62, 0.18, -0.28, 0.65],
    ];
    for (const [bx, by, bz, bs] of barnacleCoords) {
      const b = new THREE.Mesh(barnacleGeo, barnacleMat);
      b.position.set(bx, by, bz);
      b.scale.setScalar(bs);
      b.rotation.set(-0.22, bx * 2, bx > 0 ? -0.34 : 0.34);
      torsoG.add(b);
    }
    const poreGeo = new THREE.SphereGeometry(0.03, 5, 4);
    for (const s of [-1, 1]) {
      const pore = new THREE.Mesh(poreGeo, aquaPoreMat);
      pore.position.set(s * 0.58, 0.22, 0.24);
      torsoG.add(pore);
    }

    // Bold symmetrical lateral shell horns (distinct silhouette from top-down)
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.34, 5), clawTipMat);
      horn.position.set(s * 0.92, 0.08, 0.02);
      horn.rotation.z = -s * 1.15;
      torsoG.add(horn);
      const backHorn = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 4), creamLipMat);
      backHorn.position.set(s * 0.72, 0.08, -0.44);
      backHorn.rotation.set(-0.4, 0, -s * 0.85);
      torsoG.add(backHorn);
    }

    // Tall, unmistakable stalked eyes with bright golden sclera & bold dark pupils
    const headG = new THREE.Group();
    headG.position.set(0, 0.14, 0.56);
    for (const s of [-1, 1]) {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 0.28, 6), creamLipMat);
      stalk.position.set(s * 0.2, 0.14, 0.05);
      stalk.rotation.z = -s * 0.12;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 6), eyeScleraMat);
      eye.position.set(s * 0.22, 0.3, 0.07);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.048, 6, 5), pupilMat);
      pupil.position.set(s * 0.22, 0.31, 0.145);
      headG.add(stalk, eye, pupil);
    }
    // Cute/fierce coral brow ridge between stalks
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.1), bellyMat);
    brow.position.set(0, 0.05, 0.14);
    headG.add(brow);
    torsoG.add(headG);

    // Articulated jointed crusher (right) and cutter (left) pincers with distinct upper/lower jaws
    const makePincer = (s: number) => {
      const p = new THREE.Group();
      p.position.set(s * 0.74, 0.04, 0.38);
      const clawScale = s > 0 ? 1.38 : 1.02;

      const armSeg = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.38, 6), shellHit);
      armSeg.rotation.set(Math.PI * 0.48, 0, -s * 0.35);
      armSeg.position.set(s * 0.12, -0.02, 0.14);
      p.add(armSeg);

      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.2 * clawScale, 8, 6), shellHit);
      palm.scale.set(0.92, 0.72, 1.32);
      palm.position.set(s * 0.16, 0.02, 0.38);
      palm.castShadow = true;
      p.add(palm);

      // Upper & lower curved claw jaws separated by dark inner gap so pincer reads clearly from above
      const upperJaw = new THREE.Mesh(new THREE.ConeGeometry(0.078 * clawScale, 0.36 * clawScale, 5), creamLipMat);
      upperJaw.rotation.set(Math.PI * 0.46, 0, s * 0.18);
      upperJaw.position.set(s * 0.08, 0.09, 0.62 + clawScale * 0.08);
      const lowerJaw = new THREE.Mesh(new THREE.ConeGeometry(0.068 * clawScale, 0.32 * clawScale, 5), clawTipMat);
      lowerJaw.rotation.set(Math.PI * 0.54, 0, -s * 0.12);
      lowerJaw.position.set(s * 0.2, -0.04, 0.6 + clawScale * 0.08);
      p.add(upperJaw, lowerJaw);
      return p;
    };
    const leftArm = makePincer(-1);
    const rightArm = makePincer(1);
    torsoG.add(leftArm, rightArm);

    // 6 wide splayed crab legs with darker tips for crisp silhouette
    const makeCrabLegs = (s: number) => {
      const grp = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const zOff = 0.2 - i * 0.24;
        const leg = new THREE.Mesh(
          createTaperedTubeGeo(
            [
              [s * 0.58, 0.28, zOff],
              [s * 0.98, 0.44, zOff - i * 0.04],
              [s * 1.18, 0.02, zOff - i * 0.08],
            ],
            0.062,
            0.026,
            6,
            5
          ),
          i === 2 ? bellyMat : shellHit
        );
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.12, 4), clawTipMat);
        tip.position.set(s * 1.18, 0.05, zOff - i * 0.08);
        tip.rotation.z = Math.PI;
        grp.add(leg, tip);
      }
      body.add(grp);
      return grp;
    };

    return {
      torso: torsoG,
      head: headG,
      leftLeg: makeCrabLegs(-1),
      rightLeg: makeCrabLegs(1),
      leftArm,
      rightArm,
      hitMaterials,
      lodArchetype: 'spider',
      speciesAnim: 'crab',
    };
  }

  if (templateId === 'desert_scarab' || templateId === 'obsidian_scarab_elite' || templateId === 'dustshell_scarab') {
    const isElite = templateId === 'obsidian_scarab_elite';
    const isDust = templateId === 'dustshell_scarab';
    const shellHit = (isElite ? px.scarabObsidian : isDust ? px.goblinLeather : px.scarabLapis).clone();
    const trimMat = isDust ? px.desertCloth : px.mummyGold;
    const hitMaterials = [shellHit];
    const glowMat = makeEyeGlowMat(tpl.accentColor, tpl.accentColor, 1.9);

    const torsoG = new THREE.Group();
    torsoG.position.y = 0.42;
    body.add(torsoG);

    const carapace = new THREE.Mesh(new THREE.SphereGeometry(0.56, rPart, 8), shellHit);
    carapace.scale.set(1.06, 0.68, 1.38);
    carapace.castShadow = true;
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 1.32), trimMat);
    seam.position.set(0, 0.18, -0.02);
    const sunDisk = new THREE.Mesh(new THREE.OctahedronGeometry(isElite ? 0.3 : 0.2, 0), glowMat);
    sunDisk.position.set(0, 0.44, 0.16);
    torsoG.add(carapace, seam, sunDisk);
    for (const s of [-1, 1]) {
      const flankSpike = new THREE.Mesh(new THREE.ConeGeometry(0.062, isElite ? 0.34 : 0.24, 4), px.obsidianClaw);
      flankSpike.position.set(s * 0.52, 0.16, 0.02);
      flankSpike.rotation.z = -s * 0.85;
      torsoG.add(flankSpike);
    }

    const headG = new THREE.Group();
    headG.position.set(0, 0.04, 0.68);
    const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.26, 0.34), trimMat);
    const rhinoHorn = new THREE.Mesh(new THREE.ConeGeometry(0.095, isElite ? 0.66 : 0.44, 5), px.obsidianClaw);
    rhinoHorn.rotation.x = Math.PI * 0.34;
    rhinoHorn.position.set(0, 0.24, 0.2);
    headG.add(headMesh, rhinoHorn);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.056, 6, 5), glowMat);
      eye.position.set(s * 0.16, 0.07, 0.16);
      const mand = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.32, 4), trimMat);
      mand.rotation.x = Math.PI * 0.52;
      mand.position.set(s * 0.16, -0.04, 0.26);
      headG.add(eye, mand);
    }
    torsoG.add(headG);

    const makeBeetleLegs = (s: number) => {
      const grp = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const leg = new THREE.Mesh(
          createTaperedTubeGeo(
            [
              [s * 0.42, 0.34, 0.32 - i * 0.32],
              [s * 0.82, 0.42, 0.32 - i * 0.32],
              [s * 0.94, 0.02, 0.32 - i * 0.32],
            ],
            0.06,
            0.022,
            5,
            5
          ),
          px.obsidianClaw
        );
        grp.add(leg);
      }
      body.add(grp);
      return grp;
    };

    return {
      torso: torsoG,
      head: headG,
      leftLeg: makeBeetleLegs(-1),
      rightLeg: makeBeetleLegs(1),
      hitMaterials,
      lodArchetype: 'spider',
      speciesAnim: 'beetle',
    };
  }

  if (templateId === 'sandviper_stalker') {
    const scaleHit = px.lizardScale.clone();
    const hoodHit = px.desertCloth.clone();
    const hitMaterials = [scaleHit, hoodHit];
    const eyeMat = makeEyeGlowMat(0x84cc16, 0x4d7c0f, 2.0);
    const torsoG = new THREE.Group();
    torsoG.position.y = 0.25;
    body.add(torsoG);
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.14, 6, 12), scaleHit);
    coil.rotation.x = Math.PI / 2;
    coil.castShadow = true;
    const spine = new THREE.Mesh(
      createTaperedTubeGeo([[0, 0.08, -0.05], [0, 0.65, 0.12], [0, 1.15, 0.24]], 0.17, 0.11, 7, 6),
      scaleHit
    );
    spine.castShadow = true;
    torsoG.add(coil, spine);
    const headG = new THREE.Group();
    headG.position.set(0, 1.18, 0.28);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.58, 0.12), hoodHit);
    hood.position.set(0, -0.06, -0.06);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.48, 5), scaleHit);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 0.02, 0.22);
    headG.add(hood, snout);
    for (const s of [-1, 1]) {
      const hoodSigil = new THREE.Mesh(new THREE.SphereGeometry(0.072, 6, 5), eyeMat);
      hoodSigil.position.set(s * 0.28, 0.04, 0.02);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.062, 6, 5), eyeMat);
      eye.position.set(s * 0.13, 0.11, 0.16);
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.28, 4), px.toothBone);
      fang.rotation.x = Math.PI * 0.9;
      fang.position.set(s * 0.09, -0.1, 0.32);
      headG.add(hoodSigil, eye, fang);
    }
    torsoG.add(headG);
    return { torso: torsoG, head: headG, hitMaterials, lodArchetype: 'spider', speciesAnim: 'slime' };
  }

  if (templateId === 'sunfire_vulture') {
    const featherHit = px.goblinLeather.clone();
    const crestHit = px.vampireCrimson.clone();
    const hitMaterials = [featherHit, crestHit];
    const eyeMat = makeEyeGlowMat(0xfbbf24, 0xf59e0b, 2.25);
    const torsoG = new THREE.Group();
    torsoG.position.y = 1.25;
    body.add(torsoG);
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.45, rPart, 7), featherHit);
    chest.scale.set(0.92, 1.08, 1.28);
    chest.castShadow = true;
    torsoG.add(chest);
    const headG = new THREE.Group();
    headG.position.set(0, 0.36, 0.42);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.26, 7, 6), crestHit);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.44, 4), px.mummyGold);
    beak.rotation.x = Math.PI * 0.62;
    beak.position.set(0, -0.05, 0.28);
    const crownCrest = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.32, 4), eyeMat);
    crownCrest.position.set(0, 0.28, -0.04);
    crownCrest.rotation.x = -0.35;
    headG.add(skull, beak, crownCrest);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.058, 5, 4), eyeMat);
      eye.position.set(s * 0.15, 0.06, 0.15);
      headG.add(eye);
    }
    torsoG.add(headG);
    const makeWing = (s: number) => {
      const wG = new THREE.Group();
      wG.position.set(s * 0.38, 0.12, 0.05);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.09, 0.6), featherHit);
      blade.position.set(s * 0.64, 0, -0.06);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.84, 4), eyeMat);
      tip.rotation.z = -s * Math.PI * 0.5;
      tip.position.set(s * 1.46, 0, -0.14);
      wG.add(blade, tip);
      torsoG.add(wG);
      return wG;
    };
    return {
      torso: torsoG,
      head: headG,
      leftArm: makeWing(-1),
      rightArm: makeWing(1),
      hitMaterials,
      lodArchetype: 'demon',
      speciesAnim: 'wraith',
    };
  }

  if (templateId === 'sand_scorpion' || templateId === 'scorpion_carapace_ravager') {
    const isRavager = templateId === 'scorpion_carapace_ravager';
    const shellHit = (isRavager ? px.magmaBasalt : px.scorpionChitin).clone();
    const hitMaterials = [shellHit];
    const venomMat = makeEyeGlowMat(0x84cc16, 0x65a30d, isRavager ? 2.2 : 1.95);

    const torsoG = new THREE.Group();
    torsoG.position.y = 0.38;
    body.add(torsoG);

    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.28, 0.86), shellHit);
    plate.castShadow = true;
    torsoG.add(plate);

    const headG = new THREE.Group();
    headG.position.set(0, 0.04, 0.44);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), venomMat);
      eye.position.set(s * 0.14, 0.08, 0.06);
      headG.add(eye);
    }
    torsoG.add(headG);

    const makePincerArm = (s: number) => {
      const g = new THREE.Group();
      g.position.set(s * 0.36, 0.04, 0.34);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.46), shellHit);
      arm.position.set(s * 0.12, 0, 0.22);
      const claw = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), shellHit);
      claw.scale.set(0.85, 0.65, 1.5);
      claw.position.set(s * 0.18, 0.02, 0.52);
      g.add(arm, claw);
      return g;
    };
    const leftArm = makePincerArm(-1);
    const rightArm = makePincerArm(1);
    torsoG.add(leftArm, rightArm);

    // Towering arched scorpion stinger tail
    const tailG = new THREE.Group();
    tailG.position.set(0, 0.12, -0.42);
    const arch = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0, 0, 0],
          [0, 0.48, -0.34],
          [0, 1.05, -0.14],
          [0, 1.12, 0.34],
        ],
        0.13,
        0.055,
        10,
        6
      ),
      shellHit
    );
    const stinger = new THREE.Mesh(new THREE.ConeGeometry(0.088, isRavager ? 0.44 : 0.34, 5), venomMat);
    stinger.rotation.x = Math.PI * 0.72;
    stinger.position.set(0, 1.02, 0.5);
    tailG.add(arch, stinger);
    torsoG.add(tailG);
    for (const s of [-1, 1]) {
      const fSpike = new THREE.Mesh(new THREE.ConeGeometry(0.055, isRavager ? 0.32 : 0.22, 4), px.obsidianClaw);
      fSpike.position.set(s * 0.38, 0.16, 0);
      fSpike.rotation.z = -s * 0.9;
      torsoG.add(fSpike);
    }

    const makeScorpLegs = (s: number) => {
      const grp = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const l = new THREE.Mesh(
          createTaperedTubeGeo(
            [
              [s * 0.3, 0.32, 0.2 - i * 0.22],
              [s * 0.76, 0.38, 0.2 - i * 0.22],
              [s * 0.9, 0.02, 0.2 - i * 0.22],
            ],
            0.05,
            0.02,
            5,
            5
          ),
          shellHit
        );
        grp.add(l);
      }
      body.add(grp);
      return grp;
    };

    return {
      torso: torsoG,
      head: headG,
      leftLeg: makeScorpLegs(-1),
      rightLeg: makeScorpLegs(1),
      leftArm,
      rightArm,
      tail: tailG,
      hitMaterials,
      lodArchetype: 'spider',
      speciesAnim: 'scorpion',
    };
  }

  // --------------------------------------------------------------------------
  // 4. DRAGONS & 3-HEADED HYDRAS
  // --------------------------------------------------------------------------
  if (
    templateId === 'dragon_hatchling' ||
    templateId === 'elder_wyrm' ||
    templateId === 'frost_drake' ||
    templateId === 'venom_hydra' ||
    templateId === 'reef_hydra'
  ) {
    return buildDragonOrHydra(templateId, tpl, body, libs, d);
  }

  // --------------------------------------------------------------------------
  // 5. WINGED SPHINX GUARDIAN (Lion body + Nemes + Sun Wings)
  // --------------------------------------------------------------------------
  if (templateId === 'sphinx_guardian_elite') {
    const sandHit = px.sphinxSand.clone();
    const goldHit = px.pharaohGold.clone();
    const hitMaterials = [sandHit, goldHit];
    const goldGlow = makeEyeGlowMat(0xfbbf24, 0xd97706, 1.85);

    const torsoG = new THREE.Group();
    torsoG.position.y = 0.72;
    body.add(torsoG);

    const lionTrunk = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, -0.02, -0.62], rx: 0.34, rz: 0.32 },
          { pos: [0, 0.04, 0], rx: 0.42, rz: 0.38 },
          { pos: [0, 0.14, 0.48], rx: 0.46, rz: 0.44 },
        ],
        rPart,
        'z'
      ),
      sandHit
    );
    lionTrunk.castShadow = true;
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.2, 0.44), goldHit);
    collar.position.set(0, 0.36, 0.52);
    const chestRune = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), goldGlow);
    chestRune.position.set(0, 0.36, 0.76);
    torsoG.add(lionTrunk, collar, chestRune);

    const headG = new THREE.Group();
    headG.position.set(0, 0.56, 0.66);
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.46, 0.42), sandHit);
    const nemes = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.26, 0.52), goldHit);
    nemes.position.set(0, 0.18, -0.04);
    const uraeus = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.38, 5), goldGlow);
    uraeus.position.set(0, 0.42, 0.22);
    headG.add(face, nemes, uraeus);
    for (const s of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.54, 0.3), goldHit);
      side.position.set(s * 0.31, -0.08, -0.04);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.36, 4), goldHit);
      horn.position.set(s * 0.26, 0.4, -0.02);
      horn.rotation.z = -s * 0.42;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.062, 6, 5), goldGlow);
      eye.position.set(s * 0.12, 0.06, 0.22);
      headG.add(side, horn, eye);
    }
    torsoG.add(headG);
    body.scale.multiplyScalar(1.06);

    const makeWing = (s: number) => {
      const wg = new THREE.Group();
      wg.position.set(s * 0.44, 0.34, 0.08);
      const m = new THREE.Mesh(createBatWingMembraneGeo(0.95, 0.56, s), goldHit);
      m.position.set(0, 0.1, -0.04);
      wg.add(m);
      return wg;
    };
    const wL = makeWing(-1);
    const wR = makeWing(1);
    torsoG.add(wL, wR);

    const tailG = new THREE.Group();
    tailG.position.set(0, 0.06, -0.62);
    const tTube = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0, 0, 0],
          [0, -0.1, -0.35],
          [0, 0.12, -0.68],
        ],
        0.075,
        0.025,
        6,
        5
      ),
      sandHit
    );
    tailG.add(tTube);
    torsoG.add(tailG);

    const makePaw = (x: number, z: number) => {
      const g = new THREE.Group();
      g.position.set(x, 0.68, z);
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.68, 0.22), sandHit);
      p.position.y = -0.34;
      g.add(p);
      body.add(g);
      return g;
    };

    return {
      torso: torsoG,
      head: headG,
      leftLeg: makePaw(-0.28, 0.48),
      rightLeg: makePaw(0.28, 0.48),
      leftArm: makePaw(-0.28, -0.46),
      rightArm: makePaw(0.28, -0.46),
      wings: [wL, wR],
      tail: tailG,
      hitMaterials,
      lodArchetype: 'wolf',
      speciesAnim: 'sphinx',
    };
  }

  // --------------------------------------------------------------------------
  // 6. BIPEDAL, HOVERING & BOSS ARCHETYPES (Goblins, Minotaurs, Giants, Golems, Liches, Egypt Elites)
  // --------------------------------------------------------------------------
  const specs: Record<string, BipedSpec> = {
    marsh_stalker: {
      skinMat: px.lizardScale,
      armorMat: px.goblinLeather,
      trimMat: px.trollMoss,
      weaponMat: px.orcPlate,
      eyeColor: 0x4ade80,
      eyeEmissive: 0x16a34a,
      speciesAnim: 'lizard',
      lodArchetype: 'orc',
      weapon: 'trident',
      headStyle: 'lizard',
      tail: true,
      hunch: 0.14,
    },
    troll_chieftain: {
      skinMat: px.trollHide,
      armorMat: px.orcPlate,
      trimMat: px.trollStone,
      weaponMat: px.trollStone,
      eyeColor: 0xfacc15,
      eyeEmissive: 0xeab308,
      speciesAnim: 'troll',
      lodArchetype: 'troll',
      weapon: 'maul',
      headStyle: 'orc',
      hornStyle: 'crown',
      shoulderWidth: 0.78,
      torsoHeight: 1.15,
      legHeight: 0.82,
      hunch: 0.18,
    },
    goblin_raider: {
      skinMat: px.goblinSkin,
      armorMat: px.goblinLeather,
      trimMat: px.skelRust,
      weaponMat: px.skelRust,
      eyeColor: 0xfacc15,
      eyeEmissive: 0xca8a04,
      speciesAnim: 'goblin',
      lodArchetype: 'orc',
      weapon: 'axe',
      offhand: 'shield',
      headStyle: 'goblin',
      shoulderWidth: 0.44,
      torsoHeight: 0.68,
      legHeight: 0.56,
      hunch: 0.12,
    },
    goblin_shaman: {
      skinMat: px.goblinSkin,
      armorMat: px.goblinLeather,
      trimMat: px.toothBone,
      eyeColor: 0xa3e635,
      eyeEmissive: 0x65a30d,
      speciesAnim: 'caster',
      lodArchetype: 'orc',
      weapon: 'staff',
      offhand: 'orb',
      headStyle: 'goblin',
      hornStyle: 'spikes',
      shoulderWidth: 0.44,
      torsoHeight: 0.7,
      legHeight: 0.56,
      hunch: 0.1,
    },
    fire_imp: {
      skinMat: px.demonHide,
      armorMat: px.magmaBasalt,
      trimMat: px.demonHorn,
      weaponMat: px.demonHorn,
      eyeColor: 0xfbbf24,
      eyeEmissive: 0xf97316,
      speciesAnim: 'demon',
      lodArchetype: 'demon',
      weapon: 'trident',
      headStyle: 'orc',
      hornStyle: 'ram',
      wings: true,
      wingMat: px.demonWing,
      tail: true,
      shoulderWidth: 0.42,
      torsoHeight: 0.68,
      legHeight: 0.54,
    },
    orc_shaman: {
      skinMat: px.orcSkin,
      armorMat: px.goblinLeather,
      trimMat: px.toothBone,
      eyeColor: 0xf97316,
      eyeEmissive: 0xea580c,
      speciesAnim: 'caster',
      lodArchetype: 'orc',
      weapon: 'staff',
      offhand: 'orb',
      headStyle: 'orc',
      hornStyle: 'spikes',
      cape: true,
      shoulderWidth: 0.6,
    },
    orc_warlord: {
      skinMat: px.orcSkin,
      armorMat: px.orcPlate,
      trimMat: px.orcBanner,
      weaponMat: px.orcPlate,
      eyeColor: 0xef4444,
      eyeEmissive: 0xdc2626,
      speciesAnim: 'orc',
      lodArchetype: 'orc',
      weapon: 'greataxe',
      offhand: 'shield',
      headStyle: 'orc',
      hornStyle: 'bull',
      bannerMat: px.orcBanner,
      shoulderWidth: 0.74,
      torsoHeight: 1.05,
    },
    aether_orc_warlord: {
      skinMat: px.orcSkin,
      armorMat: px.aetherPlate,
      trimMat: px.mummyGold,
      weaponMat: px.aetherPlate,
      eyeColor: 0x38bdf8,
      eyeEmissive: 0x0284c7,
      speciesAnim: 'orc',
      lodArchetype: 'orc',
      weapon: 'greataxe',
      offhand: 'blade',
      headStyle: 'orc',
      hornStyle: 'crown',
      bannerMat: px.aetherPlate,
      shoulderWidth: 0.78,
      torsoHeight: 1.12,
      glowCoreColor: 0xf59e0b,
    },
    corsair_deckhand: {
      skinMat: px.desertCloth,
      armorMat: px.corsairCloth,
      trimMat: px.mummyGold,
      weaponMat: libs.steelMetal,
      eyeColor: 0xfbbf24,
      eyeEmissive: 0xd97706,
      speciesAnim: 'orc',
      lodArchetype: 'orc',
      weapon: 'cutlass',
      headStyle: 'corsair',
      cape: true,
    },
    corsair_marauder: {
      skinMat: px.desertCloth,
      armorMat: px.corsairCloth,
      trimMat: px.mummyGold,
      weaponMat: libs.steelMetal,
      eyeColor: 0xfef08a,
      eyeEmissive: 0xeab308,
      speciesAnim: 'orc',
      lodArchetype: 'orc',
      weapon: 'cutlass',
      offhand: 'pistol',
      headStyle: 'corsair',
      hornStyle: 'crown',
      cape: true,
      shoulderWidth: 0.62,
    },
    dune_nomad: {
      skinMat: px.desertCloth,
      armorMat: px.goblinLeather,
      trimMat: px.mummyGold,
      weaponMat: libs.steelMetal,
      eyeColor: 0xf59e0b,
      eyeEmissive: 0xd97706,
      speciesAnim: 'orc',
      lodArchetype: 'orc',
      weapon: 'khopesh',
      offhand: 'shield',
      headStyle: 'nomad',
      cape: true,
    },
    canyon_brigand: {
      skinMat: px.goblinLeather,
      armorMat: px.desertCloth,
      trimMat: px.minoBronze,
      weaponMat: libs.steelMetal,
      eyeColor: 0xf59e0b,
      eyeEmissive: 0xb45309,
      speciesAnim: 'orc',
      lodArchetype: 'orc',
      weapon: 'cutlass',
      offhand: 'shield',
      headStyle: 'nomad',
      cape: true,
    },
    mirage_nomad_marauder: {
      skinMat: px.vampireCrimson,
      armorMat: px.goblinLeather,
      trimMat: px.mummyGold,
      weaponMat: libs.steelMetal,
      eyeColor: 0xfde68a,
      eyeEmissive: 0xd97706,
      speciesAnim: 'orc',
      lodArchetype: 'orc',
      weapon: 'khopesh',
      offhand: 'shield',
      headStyle: 'nomad',
      cape: true,
      shoulderWidth: 0.62,
    },
    khepri_tar_crusher: {
      skinMat: px.anubisEbony,
      armorMat: px.scarabObsidian,
      trimMat: px.pharaohGold,
      weaponMat: px.pharaohGold,
      eyeColor: 0xfef08a,
      eyeEmissive: 0xff6b00,
      speciesAnim: 'minotaur',
      lodArchetype: 'orc',
      weapon: 'halberd',
      offhand: 'shield',
      headStyle: 'pharaoh',
      hornStyle: 'ram',
      cape: true,
      glowCoreColor: 0xf59e0b,
      shoulderWidth: 0.78,
      torsoHeight: 1.18,
    },
    minotaur_guard: {
      skinMat: px.minoHide,
      armorMat: px.minoBronze,
      trimMat: px.mummyGold,
      weaponMat: px.orcPlate,
      eyeColor: 0xf59e0b,
      eyeEmissive: 0xd97706,
      speciesAnim: 'minotaur',
      lodArchetype: 'orc',
      weapon: 'halberd',
      offhand: 'shield',
      headStyle: 'minotaur',
      hornStyle: 'bull',
      shoulderWidth: 0.68,
    },
    minotaur_archer: {
      skinMat: px.minoHide,
      armorMat: px.goblinLeather,
      trimMat: px.minoBronze,
      eyeColor: 0xfbbf24,
      eyeEmissive: 0xd97706,
      speciesAnim: 'minotaur',
      lodArchetype: 'orc',
      weapon: 'crossbow',
      headStyle: 'minotaur',
      hornStyle: 'bull',
      shoulderWidth: 0.62,
    },
    minotaur_mage: {
      skinMat: px.minoHide,
      armorMat: px.lichVelvet,
      trimMat: px.mummyGold,
      eyeColor: 0xa855f7,
      eyeEmissive: 0x7e22ce,
      speciesAnim: 'caster',
      lodArchetype: 'orc',
      weapon: 'staff',
      offhand: 'orb',
      headStyle: 'minotaur',
      hornStyle: 'bull',
      cape: true,
      shoulderWidth: 0.62,
    },
    minotaur_overlord: {
      skinMat: px.minoHide,
      armorMat: px.minoBronze,
      trimMat: px.pharaohGold,
      weaponMat: px.pharaohGold,
      eyeColor: 0xf59e0b,
      eyeEmissive: 0xff4500,
      speciesAnim: 'minotaur',
      lodArchetype: 'orc',
      weapon: 'greataxe',
      offhand: 'shield',
      headStyle: 'minotaur',
      hornStyle: 'bull',
      cape: true,
      shoulderWidth: 0.8,
      torsoHeight: 1.12,
    },
    reef_stalker: {
      skinMat: px.sirenScale,
      armorMat: px.brineStone,
      trimMat: px.iceCrystal,
      weaponMat: px.iceCrystal,
      eyeColor: 0x5eead4,
      eyeEmissive: 0x0d9488,
      speciesAnim: 'lizard',
      lodArchetype: 'orc',
      weapon: 'trident',
      headStyle: 'lizard',
      hornStyle: 'fin',
      tail: true,
    },
    abyssal_mermidon: {
      skinMat: px.sirenScale,
      armorMat: px.hydraTidal,
      trimMat: px.iceCrystal,
      weaponMat: px.iceCrystal,
      eyeColor: 0x67e8f9,
      eyeEmissive: 0x0891b2,
      speciesAnim: 'minotaur',
      lodArchetype: 'orc',
      weapon: 'trident',
      offhand: 'shield',
      headStyle: 'lizard',
      hornStyle: 'fin',
      shoulderWidth: 0.68,
    },
    cyclops_titan: {
      skinMat: px.cyclopsGranite,
      armorMat: px.goblinLeather,
      trimMat: px.trollStone,
      weaponMat: px.trollStone,
      eyeColor: 0xf97316,
      eyeEmissive: 0xea580c,
      speciesAnim: 'giant',
      lodArchetype: 'troll',
      weapon: 'club',
      headStyle: 'cyclops',
      shoulderWidth: 0.78,
      torsoHeight: 1.18,
      legHeight: 0.88,
    },
    ironjaw_champion: {
      skinMat: px.orcSkin,
      armorMat: px.dreadPlate,
      trimMat: px.orcPlate,
      weaponMat: px.orcPlate,
      eyeColor: 0xeab308,
      eyeEmissive: 0xca8a04,
      speciesAnim: 'giant',
      lodArchetype: 'orc',
      weapon: 'maul',
      offhand: 'shield',
      headStyle: 'orc',
      hornStyle: 'spikes',
      shoulderWidth: 0.76,
      torsoHeight: 1.1,
    },
    ice_golem: {
      skinMat: px.iceCrystal,
      armorMat: px.aetherPlate,
      trimMat: px.iceCrystal,
      weaponMat: px.iceCrystal,
      eyeColor: 0xe0f2fe,
      eyeEmissive: 0x38bdf8,
      speciesAnim: 'golem',
      lodArchetype: 'troll',
      weapon: 'maul',
      headStyle: 'golem',
      hornStyle: 'crystal',
      golemShards: px.iceCrystal,
      glowCoreColor: 0x38bdf8,
      shoulderWidth: 0.82,
      torsoHeight: 1.12,
    },
    frostpeak_king: {
      skinMat: px.iceCrystal,
      armorMat: px.aetherPlate,
      trimMat: px.iceCrystal,
      weaponMat: px.iceCrystal,
      eyeColor: 0x67e8f9,
      eyeEmissive: 0x06b6d4,
      speciesAnim: 'giant',
      lodArchetype: 'troll',
      weapon: 'greataxe',
      offhand: 'orb',
      headStyle: 'golem',
      hornStyle: 'crown',
      cape: true,
      golemShards: px.iceCrystal,
      glowCoreColor: 0x67e8f9,
      shoulderWidth: 0.84,
      torsoHeight: 1.2,
    },
    magma_golem: {
      skinMat: px.magmaBasalt,
      armorMat: px.demonHide,
      trimMat: px.magmaBasalt,
      weaponMat: px.magmaBasalt,
      eyeColor: 0xf97316,
      eyeEmissive: 0xff4500,
      speciesAnim: 'golem',
      lodArchetype: 'troll',
      weapon: 'maul',
      headStyle: 'golem',
      hornStyle: 'spikes',
      glowCoreColor: 0xff5500,
      shoulderWidth: 0.78,
    },
    brine_golem: {
      skinMat: px.brineStone,
      armorMat: px.crabShell,
      trimMat: px.sirenScale,
      weaponMat: px.brineStone,
      eyeColor: 0x22d3ee,
      eyeEmissive: 0x0891b2,
      speciesAnim: 'golem',
      lodArchetype: 'troll',
      weapon: 'maul',
      headStyle: 'golem',
      hornStyle: 'crystal',
      golemShards: px.crabShell,
      glowCoreColor: 0x22d3ee,
      shoulderWidth: 0.76,
    },
    arcane_sentinel: {
      skinMat: px.arcaneMonolith,
      armorMat: px.aetherPlate,
      trimMat: px.iceCrystal,
      weaponMat: px.iceCrystal,
      eyeColor: 0x38bdf8,
      eyeEmissive: 0x0ea5e9,
      speciesAnim: 'wraith',
      lodArchetype: 'troll',
      weapon: 'halberd',
      headStyle: 'golem',
      hornStyle: 'crown',
      glowCoreColor: 0x38bdf8,
      shoulderWidth: 0.7,
    },
    crypt_ghoul: {
      skinMat: px.ghoulFlesh,
      armorMat: px.skelShroud,
      trimMat: px.skelBone,
      weaponMat: px.obsidianClaw,
      eyeColor: 0x84cc16,
      eyeEmissive: 0x4d7c0f,
      speciesAnim: 'skeleton',
      lodArchetype: 'skeleton',
      weapon: 'claw',
      headStyle: 'skull',
      hunch: 0.16,
    },
    spectral_knight: {
      skinMat: px.spectralCloth,
      armorMat: px.spectralCloth,
      trimMat: px.aetherPlate,
      weaponMat: px.iceCrystal,
      eyeColor: 0x5eead4,
      eyeEmissive: 0xa855f7,
      speciesAnim: 'wraith',
      lodArchetype: 'skeleton',
      weapon: 'sword',
      offhand: 'shield',
      headStyle: 'dread',
      hornStyle: 'crown',
      cape: true,
    },
    dread_executioner: {
      skinMat: px.dreadPlate,
      armorMat: px.dreadPlate,
      trimMat: px.skelRust,
      weaponMat: px.orcPlate,
      eyeColor: 0xef4444,
      eyeEmissive: 0xdc2626,
      speciesAnim: 'skeleton',
      lodArchetype: 'skeleton',
      weapon: 'greatsword',
      headStyle: 'dread',
      hornStyle: 'bull',
      cape: true,
      shoulderWidth: 0.68,
    },
    undead_knight: {
      skinMat: px.skelBone,
      armorMat: px.dreadPlate,
      trimMat: px.vampireCrimson,
      weaponMat: px.aetherPlate,
      eyeColor: 0x38bdf8,
      eyeEmissive: 0x0284c7,
      speciesAnim: 'skeleton',
      lodArchetype: 'skeleton',
      weapon: 'sword',
      offhand: 'shield',
      headStyle: 'dread',
      hornStyle: 'spikes',
      cape: true,
      shoulderWidth: 0.64,
    },
    dread_lord_valthor: {
      skinMat: px.dreadPlate,
      armorMat: px.dreadPlate,
      trimMat: px.pharaohGold,
      weaponMat: px.aetherPlate,
      eyeColor: 0xd946ef,
      eyeEmissive: 0xa21caf,
      speciesAnim: 'demon',
      lodArchetype: 'demon',
      weapon: 'flamesword',
      offhand: 'blade',
      headStyle: 'dread',
      hornStyle: 'ram',
      wings: true,
      wingMat: px.demonWing,
      cape: true,
      shoulderWidth: 0.78,
      torsoHeight: 1.15,
    },
    necropolis_lich: {
      skinMat: px.skelBone,
      armorMat: px.lichVelvet,
      trimMat: px.mummyGold,
      eyeColor: 0xc084fc,
      eyeEmissive: 0x9333ea,
      speciesAnim: 'caster',
      lodArchetype: 'mummy',
      weapon: 'staff',
      offhand: 'orb',
      headStyle: 'lich',
      cape: true,
    },
    spellweaver_lich: {
      skinMat: px.skelBone,
      armorMat: px.aetherPlate,
      trimMat: px.mummyGold,
      eyeColor: 0x22d3ee,
      eyeEmissive: 0x0891b2,
      speciesAnim: 'caster',
      lodArchetype: 'mummy',
      weapon: 'staff',
      offhand: 'orb',
      headStyle: 'lich',
      hornStyle: 'crown',
      cape: true,
      shoulderWidth: 0.64,
    },
    vampire_spawn: {
      skinMat: px.skelBone,
      armorMat: px.vampireCrimson,
      trimMat: px.dreadPlate,
      weaponMat: px.obsidianClaw,
      eyeColor: 0xf43f5e,
      eyeEmissive: 0xe11d48,
      speciesAnim: 'caster',
      lodArchetype: 'demon',
      weapon: 'claw',
      headStyle: 'vampire',
      cape: true,
    },
    vampire_countess: {
      skinMat: px.skelBone,
      armorMat: px.vampireCrimson,
      trimMat: px.pharaohGold,
      weaponMat: libs.steelMetal,
      eyeColor: 0xfda4af,
      eyeEmissive: 0xf43f5e,
      speciesAnim: 'caster',
      lodArchetype: 'demon',
      weapon: 'sword',
      offhand: 'orb',
      headStyle: 'vampire',
      hornStyle: 'crown',
      wings: true,
      wingMat: px.vampireCrimson,
      cape: true,
    },
    siren_tidecaller: {
      skinMat: px.sirenScale,
      armorMat: px.lichVelvet,
      trimMat: px.iceCrystal,
      eyeColor: 0x67e8f9,
      eyeEmissive: 0x06b6d4,
      speciesAnim: 'wraith',
      lodArchetype: 'mummy',
      weapon: 'trident',
      headStyle: 'lizard',
      hornStyle: 'fin',
      cape: true,
    },
    sand_wraith: {
      skinMat: px.sandWraith,
      armorMat: px.sandWraith,
      trimMat: px.pharaohGold,
      eyeColor: 0x2dd4bf,
      eyeEmissive: 0x0d9488,
      speciesAnim: 'wraith',
      lodArchetype: 'mummy',
      weapon: 'khopesh',
      headStyle: 'lich',
      cape: true,
    },
    sun_priestess: {
      skinMat: px.sunSilk,
      armorMat: px.sunSilk,
      trimMat: px.pharaohGold,
      eyeColor: 0xf97316,
      eyeEmissive: 0xea580c,
      speciesAnim: 'caster',
      lodArchetype: 'mummy',
      weapon: 'scepter',
      headStyle: 'priestess',
      hornStyle: 'sun',
      cape: true,
    },
    mummy_stalker: {
      skinMat: px.mummyBandage,
      armorMat: px.goblinLeather,
      trimMat: px.mummyGold,
      weaponMat: libs.steelMetal,
      eyeColor: 0x22c55e,
      eyeEmissive: 0x16a34a,
      speciesAnim: 'mummy',
      lodArchetype: 'mummy',
      weapon: 'khopesh',
      headStyle: 'mummy',
      hunch: 0.1,
    },
    royal_mummy_elite: {
      skinMat: px.mummyBandage,
      armorMat: px.scarabLapis,
      trimMat: px.pharaohGold,
      weaponMat: px.pharaohGold,
      eyeColor: 0xf59e0b,
      eyeEmissive: 0xd97706,
      speciesAnim: 'mummy',
      lodArchetype: 'mummy',
      weapon: 'khopesh',
      offhand: 'shield',
      headStyle: 'mummy',
      hornStyle: 'nemes',
      shoulderWidth: 0.66,
    },
    anubis_guard: {
      skinMat: px.anubisEbony,
      armorMat: px.pharaohGold,
      trimMat: px.pharaohGold,
      weaponMat: px.pharaohGold,
      eyeColor: 0x38bdf8,
      eyeEmissive: 0x0284c7,
      speciesAnim: 'orc',
      lodArchetype: 'mummy',
      weapon: 'halberd',
      headStyle: 'anubis',
      shoulderWidth: 0.66,
      torsoHeight: 1.04,
    },
    pharaoh_akhenor: {
      skinMat: px.mummyBandage,
      armorMat: px.scarabLapis,
      trimMat: px.pharaohGold,
      weaponMat: px.pharaohGold,
      eyeColor: 0xfef08a,
      eyeEmissive: 0xf59e0b,
      speciesAnim: 'pharaoh',
      lodArchetype: 'mummy',
      weapon: 'scepter',
      offhand: 'flail',
      headStyle: 'pharaoh',
      hornStyle: 'nemes',
      cape: true,
      shoulderWidth: 0.74,
      torsoHeight: 1.12,
    },
    pyre_lord_ignaroth: {
      skinMat: px.demonHide,
      armorMat: px.magmaBasalt,
      trimMat: px.demonHorn,
      weaponMat: px.demonHorn,
      eyeColor: 0xff3b00,
      eyeEmissive: 0xff3b00,
      speciesAnim: 'demon',
      lodArchetype: 'demon',
      weapon: 'flamesword',
      headStyle: 'dread',
      hornStyle: 'ram',
      wings: true,
      wingMat: px.demonWing,
      tail: true,
      glowCoreColor: 0xff4500,
      shoulderWidth: 0.84,
      torsoHeight: 1.22,
    },
    soot_pick_goblin_sapper: {
      skinMat: px.goblinSkin,
      armorMat: px.goblinLeather,
      trimMat: px.orcPlate,
      eyeColor: 0xf59e0b,
      eyeEmissive: 0xd97706,
      speciesAnim: 'goblin',
      lodArchetype: 'orc',
      weapon: 'crossbow',
      headStyle: 'goblin',
      hornStyle: 'spikes',
      shoulderWidth: 0.44,
      torsoHeight: 0.72,
      legHeight: 0.56,
      hunch: 0.24,
    },
    orc_siege_arbalest: {
      skinMat: px.orcSkin,
      armorMat: px.orcPlate,
      trimMat: px.minoBronze,
      eyeColor: 0xfbbf24,
      eyeEmissive: 0xd97706,
      speciesAnim: 'orc',
      lodArchetype: 'orc',
      weapon: 'crossbow',
      headStyle: 'orc',
      shoulderWidth: 0.62,
      torsoHeight: 0.94,
    },
    ironforge_orc_cleaver: {
      skinMat: px.orcSkin,
      armorMat: px.dreadPlate,
      trimMat: px.demonHorn,
      weaponMat: px.dreadPlate,
      eyeColor: 0xef4444,
      eyeEmissive: 0xdc2626,
      speciesAnim: 'orc',
      lodArchetype: 'orc',
      weapon: 'greataxe',
      headStyle: 'orc',
      hornStyle: 'spikes',
      cape: true,
      bannerMat: px.orcBanner,
      shoulderWidth: 0.74,
      torsoHeight: 1.06,
    },
    labyrinth_horn_lancer: {
      skinMat: px.minoHide,
      armorMat: px.minoBronze,
      trimMat: px.pharaohGold,
      eyeColor: 0xfbbf24,
      eyeEmissive: 0xd97706,
      speciesAnim: 'minotaur',
      lodArchetype: 'orc',
      weapon: 'halberd',
      offhand: 'shield',
      headStyle: 'minotaur',
      hornStyle: 'bull',
      cape: true,
      shoulderWidth: 0.74,
      torsoHeight: 1.08,
    },
    ossuary_acolyte: {
      skinMat: px.skelBone,
      armorMat: px.skelShroud,
      trimMat: px.spectralCloth,
      eyeColor: 0x38bdf8,
      eyeEmissive: 0x0ea5e9,
      speciesAnim: 'caster',
      lodArchetype: 'skeleton',
      weapon: 'staff',
      offhand: 'orb',
      headStyle: 'lich',
      hornStyle: 'hood',
      cape: true,
      glowCoreColor: 0x38bdf8,
      shoulderWidth: 0.56,
      torsoHeight: 0.98,
    },
    rune_etched_gargoyle: {
      skinMat: px.arcaneMonolith,
      armorMat: px.cyclopsGranite,
      trimMat: px.iceCrystal,
      eyeColor: 0x38bdf8,
      eyeEmissive: 0x0284c7,
      speciesAnim: 'demon',
      lodArchetype: 'demon',
      weapon: 'claw',
      headStyle: 'demon',
      hornStyle: 'crystal',
      wings: true,
      wingMat: px.arcaneMonolith,
      tail: true,
      glowCoreColor: 0x38bdf8,
      shoulderWidth: 0.66,
      torsoHeight: 0.98,
    },
    mirror_pool_arcanist: {
      skinMat: px.spectralCloth,
      armorMat: px.lichVelvet,
      trimMat: px.iceCrystal,
      eyeColor: 0xe0f2fe,
      eyeEmissive: 0x38bdf8,
      speciesAnim: 'caster',
      lodArchetype: 'skeleton',
      weapon: 'scepter',
      offhand: 'orb',
      headStyle: 'lich',
      hornStyle: 'crown',
      cape: true,
      glowCoreColor: 0x7dd3fc,
      shoulderWidth: 0.58,
      torsoHeight: 1.02,
    },
    brimstone_pyromancer: {
      skinMat: px.demonHide,
      armorMat: px.magmaBasalt,
      trimMat: px.demonHorn,
      eyeColor: 0xfb923c,
      eyeEmissive: 0xff4500,
      speciesAnim: 'demon',
      lodArchetype: 'demon',
      weapon: 'staff',
      offhand: 'orb',
      headStyle: 'demon',
      hornStyle: 'ram',
      cape: true,
      glowCoreColor: 0xff4500,
      shoulderWidth: 0.62,
      torsoHeight: 1.02,
    },
    obsidian_dread_knight: {
      skinMat: px.dreadPlate,
      armorMat: px.magmaBasalt,
      trimMat: px.demonHorn,
      weaponMat: px.dreadPlate,
      eyeColor: 0xff4500,
      eyeEmissive: 0xff3b00,
      speciesAnim: 'demon',
      lodArchetype: 'demon',
      weapon: 'flamesword',
      offhand: 'shield',
      headStyle: 'dread',
      hornStyle: 'crown',
      cape: true,
      wings: true,
      wingMat: px.demonWing,
      glowCoreColor: 0xff4500,
      shoulderWidth: 0.8,
      torsoHeight: 1.18,
    },
    mirage_tomb_looter: {
      skinMat: px.desertCloth,
      armorMat: px.goblinLeather,
      trimMat: px.mummyGold,
      eyeColor: 0xfde68a,
      eyeEmissive: 0xd97706,
      speciesAnim: 'goblin',
      lodArchetype: 'default',
      weapon: 'crossbow',
      headStyle: 'nomad',
      hornStyle: 'hood',
      cape: true,
      shoulderWidth: 0.56,
      torsoHeight: 0.94,
    },
    sunken_cistern_lurker: {
      skinMat: px.sirenScale,
      armorMat: px.brineStone,
      trimMat: px.iceCrystal,
      eyeColor: 0x5eead4,
      eyeEmissive: 0x14b8a6,
      speciesAnim: 'lizard',
      lodArchetype: 'default',
      weapon: 'trident',
      headStyle: 'sea',
      hornStyle: 'fin',
      tail: true,
      tailMat: px.sirenScale,
      shoulderWidth: 0.6,
      torsoHeight: 0.96,
    },
    vault_crossbow_construct: {
      skinMat: px.pharaohGold,
      armorMat: px.minoBronze,
      trimMat: px.mummyGold,
      eyeColor: 0xfde047,
      eyeEmissive: 0xeab308,
      speciesAnim: 'golem',
      lodArchetype: 'default',
      weapon: 'crossbow',
      headStyle: 'golem',
      hornStyle: 'sun',
      glowCoreColor: 0xfacc15,
      shoulderWidth: 0.72,
      torsoHeight: 1.04,
    },
    hieroglyph_spellguard: {
      skinMat: px.anubisEbony,
      armorMat: px.scarabLapis,
      trimMat: px.pharaohGold,
      eyeColor: 0x38bdf8,
      eyeEmissive: 0x0ea5e9,
      speciesAnim: 'caster',
      lodArchetype: 'mummy',
      weapon: 'scepter',
      offhand: 'orb',
      headStyle: 'anubis',
      hornStyle: 'nemes',
      cape: true,
      glowCoreColor: 0x38bdf8,
      shoulderWidth: 0.68,
      torsoHeight: 1.06,
    },
    sun_king_honor_guard: {
      skinMat: px.mummyBandage,
      armorMat: px.pharaohGold,
      trimMat: px.mummyGold,
      weaponMat: px.pharaohGold,
      eyeColor: 0xfef08a,
      eyeEmissive: 0xeab308,
      speciesAnim: 'pharaoh',
      lodArchetype: 'mummy',
      weapon: 'khopesh',
      offhand: 'shield',
      headStyle: 'pharaoh',
      hornStyle: 'sun',
      cape: true,
      glowCoreColor: 0xfde047,
      shoulderWidth: 0.76,
      torsoHeight: 1.14,
    },
    scales_bearer_judge: {
      skinMat: px.anubisEbony,
      armorMat: px.pharaohGold,
      trimMat: px.scarabLapis,
      weaponMat: px.pharaohGold,
      eyeColor: 0x38bdf8,
      eyeEmissive: 0x0284c7,
      speciesAnim: 'pharaoh',
      lodArchetype: 'mummy',
      weapon: 'greataxe',
      headStyle: 'anubis',
      hornStyle: 'sun',
      cape: true,
      glowCoreColor: 0x38bdf8,
      shoulderWidth: 0.8,
      torsoHeight: 1.18,
    },
  };

  const spec = specs[templateId] ?? specs.orc_shaman;
  const built = buildBipedMonster(spec, body, libs, d);

  // Subtle imposing visual stature boost for bosses and elites (hitbox & stats unchanged)
  if (tpl.isBoss) {
    body.scale.multiplyScalar(1.12);
  } else if (templateId.includes('_elite')) {
    body.scale.multiplyScalar(1.06);
  }

  return built;
}
