import * as THREE from 'three';
import type { MonsterTemplate } from '../shared/gameData';
import type { ProceduralMaterialLibrary } from './materials';
import {
  getMonsterPixelTextureSet,
  type Redesigned8MonsterId,
} from './monsterTextures';
import {
  createBatWingMembraneGeo,
  createBeveledAxeBladeGeo,
  createBeveledSwordBladeGeo,
  createCurvedCapeGeo,
  createFacetedGemGeo,
  createFlangedBoneGeo,
  createForgedSwordBladeGeo,
  createHeraldicShieldGeo,
  createOrganicLoftGeo,
  createSkullGeo,
  createTaperedTubeGeo,
  createWrappedGripGeo,
} from './sculptGeo';

export type MonsterSpeciesAnim =
  | 'rat'
  | 'spider'
  | 'wolf'
  | 'orc'
  | 'troll'
  | 'skeleton'
  | 'mummy'
  | 'demon'
  | 'worm'
  | 'slime'
  | 'lizard'
  | 'goblin'
  | 'caster'
  | 'crab'
  | 'beetle'
  | 'scorpion'
  | 'minotaur'
  | 'giant'
  | 'golem'
  | 'wraith'
  | 'dragon'
  | 'kraken'
  | 'sphinx'
  | 'pharaoh';

export type MonsterLodArchetype =
  | 'rat'
  | 'spider'
  | 'wolf'
  | 'orc'
  | 'troll'
  | 'skeleton'
  | 'mummy'
  | 'demon'
  | 'default';

export interface BuiltMonsterParts {
  torso?: THREE.Object3D;
  head?: THREE.Object3D;
  leftLeg?: THREE.Object3D;
  rightLeg?: THREE.Object3D;
  leftKnee?: THREE.Object3D;
  rightKnee?: THREE.Object3D;
  leftArm?: THREE.Object3D;
  rightArm?: THREE.Object3D;
  leftElbow?: THREE.Object3D;
  rightElbow?: THREE.Object3D;
  leftHand?: THREE.Object3D;
  rightHand?: THREE.Object3D;
  wings?: [THREE.Object3D, THREE.Object3D];
  tail?: THREE.Object3D;
  hitMaterials: THREE.MeshStandardMaterial[];
  lodArchetype: MonsterLodArchetype;
  speciesAnim: MonsterSpeciesAnim;
}

export function makeEyeGlowMat(colorHex: number, emissiveHex: number, intensity = 1.55): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: emissiveHex,
    emissiveIntensity: intensity,
    roughness: 0.16,
    metalness: 0.15,
  });
}

/**
 * Builds the first 8 redesigned classic MMORPG monsters with bold top-down silhouettes,
 * exaggerated species anatomy, shared nearest-neighbor pixel textures, and signature details.
 */
export function buildRedesigned8Monster(
  templateId: Redesigned8MonsterId,
  tpl: MonsterTemplate,
  body: THREE.Group,
  libs: ProceduralMaterialLibrary,
  detailLevel: 1 | 2 | 3
): BuiltMonsterParts {
  const px = getMonsterPixelTextureSet(libs);
  const d = detailLevel;
  const hitMaterials: THREE.MeshStandardMaterial[] = [];

  let torso: THREE.Object3D | undefined;
  let head: THREE.Object3D | undefined;
  let leftLeg: THREE.Object3D | undefined;
  let rightLeg: THREE.Object3D | undefined;
  let leftKnee: THREE.Object3D | undefined;
  let rightKnee: THREE.Object3D | undefined;
  let leftArm: THREE.Object3D | undefined;
  let rightArm: THREE.Object3D | undefined;
  let leftElbow: THREE.Object3D | undefined;
  let rightElbow: THREE.Object3D | undefined;
  let leftHand: THREE.Object3D | undefined;
  let rightHand: THREE.Object3D | undefined;
  let wings: [THREE.Object3D, THREE.Object3D] | undefined;
  let tail: THREE.Object3D | undefined;

  // ==========================================================================
  // 1. SEWER RAT: Hunched chunky haunches, oversized whiskered skull, notched ear scar, buck teeth, ringed tail
  // ==========================================================================
  if (templateId === 'rat') {
    const rBody = d === 3 ? 18 : d === 2 ? 14 : 9;
    const rPart = d === 3 ? 12 : d === 2 ? 9 : 6;
    const furHit = px.ratFur.clone();
    const bellyHit = px.ratBelly.clone();
    const tailHit = px.ratTail.clone();
    hitMaterials.push(furHit, bellyHit, tailHit);

    const eyeMat = makeEyeGlowMat(0xff1e2d, 0xdc2626, 2.05);
    const whiskerMat = px.obsidianClaw;

    const torsoG = new THREE.Group();
    torsoG.position.y = 0.42;
    // Slightly larger visual read for small creatures (hitbox/nameplate/stats untouched)
    torsoG.scale.setScalar(1.22);

    // Bold hunched pear-shaped rat silhouette for clear top-down read
    const ratBody = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, -0.04, -0.68], rx: 0.14, rz: 0.13 },
          { pos: [0, 0.08, -0.44], rx: 0.39, rz: 0.36, topRidge: 0.11, flatBottom: 0.15 },
          { pos: [0, 0.14, -0.14], rx: 0.43, rz: 0.39, topRidge: 0.14, flatBottom: 0.2 },
          { pos: [0, 0.09, 0.18], rx: 0.33, rz: 0.3, topRidge: 0.08, flatBottom: 0.22 },
          { pos: [0, 0.03, 0.48], rx: 0.25, rz: 0.23, topRidge: 0.05 },
        ],
        rBody,
        'z'
      ),
      furHit
    );
    ratBody.castShadow = true;
    torsoG.add(ratBody);

    const belly = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, -0.11, -0.42], rx: 0.2, rz: 0.1 },
          { pos: [0, -0.14, -0.12], rx: 0.25, rz: 0.12 },
          { pos: [0, -0.11, 0.24], rx: 0.18, rz: 0.09 },
        ],
        rPart,
        'z'
      ),
      bellyHit
    );
    torsoG.add(belly);

    // Sharper arched dorsal spine bristles for a fiercer silhouette
    const tuftCount = d >= 2 ? 6 : 4;
    for (let i = 0; i < tuftCount; i++) {
      const tz = -0.38 + i * 0.16;
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.24, 4), i % 2 === 0 ? furHit : px.obsidianClaw);
      tuft.position.set(0, 0.39 - Math.abs(tz) * 0.16, tz);
      tuft.rotation.x = -0.52;
      torsoG.add(tuft);
    }

    // Oversized wedge-shaped rodent head (+X/Z exaggeration for top-down clarity)
    const headG = new THREE.Group();
    headG.position.set(0, 0.06, 0.5);

    const cranium = new THREE.Mesh(
      createSkullGeo({
        species: 'rat',
        detail: d >= 2 ? 2 : 1,
        width: 0.27,
        height: 0.21,
        depth: 0.34,
      }),
      furHit
    );
    cranium.position.set(0, 0.04, 0.16);
    cranium.castShadow = true;
    headG.add(cranium);

    const snoutTip = new THREE.Mesh(new THREE.SphereGeometry(0.066, 8, 6), tailHit);
    snoutTip.scale.set(1.15, 0.9, 1.35);
    snoutTip.position.set(0, -0.02, 0.6);
    headG.add(snoutTip);

    // Longer jagged twin curved ivory buck teeth + side snarling fangs
    for (const s of [-1, 1]) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.029, 0.16, 5), px.toothBone);
      tooth.rotation.x = Math.PI * 0.94;
      tooth.position.set(s * 0.034, -0.11, 0.52);
      const sideFang = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.085, 4), px.toothBone);
      sideFang.rotation.x = Math.PI * 0.88;
      sideFang.position.set(s * 0.085, -0.08, 0.44);
      headG.add(tooth, sideFang);
    }

    // Huge cupped ears (Left ear features a jagged notch scar: two asymmetrical lobes + pink scar line!)
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(
        new THREE.SphereGeometry(s < 0 ? 0.165 : 0.175, rPart, 6, 0, Math.PI * 2, 0, Math.PI * 0.65),
        furHit
      );
      ear.scale.set(1.0, 0.42, 1.15);
      ear.rotation.set(-0.45, s * 0.42, -s * 0.36);
      ear.position.set(s * 0.21, 0.22, -0.02);

      const innerEar = new THREE.Mesh(
        new THREE.SphereGeometry(0.125, rPart, 5, 0, Math.PI * 2, 0, Math.PI * 0.55),
        tailHit
      );
      innerEar.scale.set(0.95, 0.32, 1.05);
      innerEar.rotation.copy(ear.rotation);
      innerEar.position.set(s * 0.21, 0.21, 0.0);

      // Fierce glowing blood-red rodent eyes
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.056, 7, 6), eyeMat);
      eye.position.set(s * 0.16, 0.09, 0.26);
      headG.add(ear, innerEar, eye);

      if (s < 0) {
        // Signature notched-ear battle scar
        const scarChunk = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.05), tailHit);
        scarChunk.position.set(-0.27, 0.27, -0.01);
        scarChunk.rotation.z = 0.4;
        headG.add(scarChunk);
      }

      // Chunky swept whiskers readable from top-down camera
      for (const w of [-0.03, 0.02]) {
        const whisker = new THREE.Mesh(
          createTaperedTubeGeo(
            [
              [s * 0.06, w, 0.46],
              [s * 0.24, w - 0.01, 0.38],
              [s * 0.36, w - 0.03, 0.24],
            ],
            0.011,
            0.003,
            4,
            4
          ),
          whiskerMat
        );
        headG.add(whisker);
      }
    }
    torsoG.add(headG);
    head = headG;

    // Long chunky ringed scaly whip-tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, -0.02, -0.64);
    const tailMesh = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0, 0, 0],
          [0.09, -0.1, -0.4],
          [-0.12, -0.2, -0.86],
          [0.08, -0.18, -1.35],
          [0.2, -0.12, -1.72],
        ],
        0.088,
        0.018,
        d >= 2 ? 16 : 10,
        d >= 2 ? 8 : 6
      ),
      tailHit
    );
    tailMesh.castShadow = true;
    tailPivot.add(tailMesh);
    torsoG.add(tailPivot);
    tail = tailPivot;

    body.add(torsoG);
    torso = torsoG;

    const makeLeg = (x: number, z: number, isHind: boolean) => {
      const hip = new THREE.Group();
      const hipY = isHind ? 0.4 : 0.32;
      hip.position.set(x, hipY, z);
      const thigh = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, 0.06, 0], rx: isHind ? 0.11 : 0.08, rz: isHind ? 0.13 : 0.085 },
            { pos: [0, -0.14, isHind ? -0.04 : 0.01], rx: 0.075, rz: 0.08 },
          ],
          rPart
        ),
        furHit
      );
      thigh.castShadow = true;
      hip.add(thigh);

      const hock = new THREE.Group();
      hock.position.set(0, -0.16, isHind ? -0.04 : 0.01);
      hip.add(hock);
      const dy = -(hipY - 0.16);
      const shin = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0, dy + 0.03, isHind ? 0.08 : 0.04],
          ],
          0.052,
          0.032,
          4,
          6
        ),
        tailHit
      );
      const paw = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.05, 0.16), tailHit);
      paw.position.set(0, dy + 0.025, isHind ? 0.11 : 0.06);
      hock.add(shin, paw);
      return { hip, hock };
    };

    const fl = makeLeg(-0.2, 0.28, false);
    const fr = makeLeg(0.2, 0.28, false);
    const bl = makeLeg(-0.27, -0.36, true);
    const br = makeLeg(0.27, -0.36, true);
    body.add(fl.hip, fr.hip, bl.hip, br.hip);
    leftLeg = fl.hip;
    rightLeg = fr.hip;
    leftKnee = fl.hock;
    rightKnee = fr.hock;
    leftArm = br.hip;
    rightArm = bl.hip;
    leftElbow = br.hock;
    rightElbow = bl.hock;

    return {
      torso,
      head,
      leftLeg,
      rightLeg,
      leftKnee,
      rightKnee,
      leftArm,
      rightArm,
      leftElbow,
      rightElbow,
      tail,
      hitMaterials,
      lodArchetype: 'rat',
      speciesAnim: 'rat',
    };
  }

  // ==========================================================================
  // 2. GIANT SPIDER: Bulbous crimson-hourglass abdomen, armored cephalothorax, 4 ruby eyes, 8 crimson-banded legs
  // ==========================================================================
  if (templateId === 'giant_spider') {
    const rSeg = d === 3 ? 14 : d === 2 ? 10 : 7;
    const carapaceHit = px.spiderCarapace.clone();
    const abdomenHit = px.spiderAbdomen.clone();
    const legHit = px.spiderLeg.clone();
    hitMaterials.push(carapaceHit, abdomenHit, legHit);

    const rubyEyeMat = makeEyeGlowMat(0xff2e4c, 0xe11d48, 1.85);
    const hourglassMat = new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      emissive: 0x9f1239,
      emissiveIntensity: 1.15,
      roughness: 0.35,
    });

    const torsoG = new THREE.Group();

    // Chunky forward armored cephalothorax
    const thorax = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0.72, -0.05], rx: 0.38, rz: 0.32 },
          { pos: [0, 0.78, 0.34], rx: 0.52, rz: 0.4, topRidge: 0.08 },
          { pos: [0, 0.72, 0.7], rx: 0.38, rz: 0.28 },
        ],
        rSeg,
        'z'
      ),
      carapaceHit
    );
    thorax.castShadow = true;
    torsoG.add(thorax);

    // Massive bloated striped venom abdomen (high silhouette readability from top-down!)
    const abdomen = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0.86, -1.52], rx: 0.28, rz: 0.24 },
          { pos: [0, 1.02, -1.04], rx: 0.82, rz: 0.68, topRidge: 0.1 },
          { pos: [0, 0.98, -0.52], rx: 0.74, rz: 0.62, topRidge: 0.08 },
          { pos: [0, 0.76, -0.08], rx: 0.34, rz: 0.28 },
        ],
        rSeg,
        'z'
      ),
      abdomenHit
    );
    abdomen.castShadow = true;
    torsoG.add(abdomen);

    // Bold raised crimson venom hourglass emblem + jagged carapace dorsal spikes atop abdomen
    const hgTop = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), hourglassMat);
    hgTop.scale.set(0.95, 0.24, 1.15);
    hgTop.position.set(0, 1.72, -0.96);
    const hgBot = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), hourglassMat);
    hgBot.scale.set(0.95, 0.24, 0.95);
    hgBot.position.set(0, 1.72, -0.66);
    torsoG.add(hgTop, hgBot);

    for (const s of [-1, 1]) {
      for (const sz of [-1.22, -0.82, -0.44]) {
        const bristle = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.32, 4), px.obsidianClaw);
        bristle.position.set(s * 0.56, 1.44, sz);
        bristle.rotation.z = -s * 0.56;
        bristle.rotation.x = -0.3;
        torsoG.add(bristle);
      }
    }

    // Head/Fang pod (chelicerae + 6-eye glowing crimson cluster)
    const headG = new THREE.Group();
    headG.position.set(0, 0.72, 0.64);
    for (const s of [-1, 1]) {
      const fang = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [s * 0.19, -0.02, 0.04],
            [s * 0.24, -0.22, 0.36],
            [s * 0.12, -0.46, 0.26],
          ],
          0.105,
          0.02,
          6,
          6
        ),
        px.obsidianClaw
      );
      const venomTip = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.13, 5), rubyEyeMat);
      venomTip.rotation.x = Math.PI * 0.85;
      venomTip.position.set(s * 0.11, -0.49, 0.24);

      const eyeBig = new THREE.Mesh(new THREE.SphereGeometry(0.088, 7, 6), rubyEyeMat);
      eyeBig.position.set(s * 0.14, 0.13, 0.15);
      const eyeSmall = new THREE.Mesh(new THREE.SphereGeometry(0.058, 6, 5), rubyEyeMat);
      eyeSmall.position.set(s * 0.29, 0.11, 0.06);
      const eyeOuter = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), rubyEyeMat);
      eyeOuter.position.set(s * 0.38, 0.08, -0.04);
      headG.add(fang, venomTip, eyeBig, eyeSmall, eyeOuter);
    }
    torsoG.add(headG);
    head = headG;

    // Front rearing pedipalp claws (animated as leftArm / rightArm!)
    const makePedipalp = (s: number) => {
      const p = new THREE.Group();
      p.position.set(s * 0.36, 0.68, 0.56);
      const seg = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [s * 0.22, 0.14, 0.28],
            [s * 0.14, -0.18, 0.52],
          ],
          0.075,
          0.028,
          6,
          5
        ),
        legHit
      );
      p.add(seg);
      return p;
    };
    leftArm = makePedipalp(-1);
    rightArm = makePedipalp(1);
    torsoG.add(leftArm, rightArm);

    body.add(torsoG);
    torso = torsoG;

    // 8 Bold High-Arched Spider Legs grouped onto Left/Right pivots
    const legL = new THREE.Group();
    const legR = new THREE.Group();
    const legPairs: [number, number, number][] = [
      [0.42, 0.52, 1.48],
      [0.14, 0.12, 1.62],
      [-0.14, -0.34, 1.56],
      [-0.4, -0.78, 1.38],
    ];
    for (const [zBase, spreadZ, reachX] of legPairs) {
      for (const s of [-1, 1]) {
        const legMesh = new THREE.Mesh(
          createTaperedTubeGeo(
            [
              [s * 0.36, 0.72, zBase],
              [s * (reachX * 0.72), 1.42, zBase + spreadZ * 0.5],
              [s * reachX, 0.76, zBase + spreadZ],
              [s * (reachX * 0.96), 0.02, zBase + spreadZ * 1.15],
            ],
            0.095,
            0.024,
            10,
            6
          ),
          legHit
        );
        legMesh.castShadow = true;
        if (s < 0) legL.add(legMesh);
        else legR.add(legMesh);
      }
    }
    body.add(legL, legR);
    leftLeg = legL;
    rightLeg = legR;

    return {
      torso,
      head,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      hitMaterials,
      lodArchetype: 'spider',
      speciesAnim: 'spider',
    };
  }

  // ==========================================================================
  // 3. TIMBER WOLF: Shaggy silver shoulder ruff, muscular slate torso, scarred snout, blazing amber eyes, bushy tail
  // ==========================================================================
  if (templateId === 'forest_wolf') {
    const rSeg = d === 3 ? 14 : d === 2 ? 10 : 7;
    const furHit = px.wolfFur.clone();
    const ruffHit = px.wolfRuff.clone();
    hitMaterials.push(furHit, ruffHit);

    const amberEye = makeEyeGlowMat(0xff451a, 0xd94606, 2.05);
    const scarMat = new THREE.MeshStandardMaterial({ color: 0x9f6b64, roughness: 0.75 });

    const torsoG = new THREE.Group();
    torsoG.position.y = 0.78;

    // Muscular lean torso widening sharply at the shaggy chest/shoulders
    const wolfBody = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0.02, -0.68], rx: 0.17, rz: 0.17 },
          { pos: [0, 0.06, -0.42], rx: 0.32, rz: 0.3 },
          { pos: [0, 0.02, -0.1], rx: 0.27, rz: 0.26 },
          { pos: [0, 0.11, 0.24], rx: 0.42, rz: 0.39, topRidge: 0.11 },
          { pos: [0, 0.19, 0.52], rx: 0.35, rz: 0.32, topRidge: 0.12 },
        ],
        rSeg,
        'z'
      ),
      furHit
    );
    wolfBody.castShadow = true;
    torsoG.add(wolfBody);

    // Bold shaggy silver shoulder ruff + sharper hackle spikes readable from top-down
    const ruff = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0.12, 0.18], rx: 0.46, rz: 0.4, topRidge: 0.14 },
          { pos: [0, 0.19, 0.42], rx: 0.49, rz: 0.43, topRidge: 0.16 },
          { pos: [0, 0.23, 0.6], rx: 0.35, rz: 0.32 },
        ],
        rSeg,
        'z'
      ),
      ruffHit
    );
    torsoG.add(ruff);

    for (let i = 0; i < 6; i++) {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.32, 5), i % 2 === 0 ? ruffHit : px.obsidianClaw);
      tuft.position.set(0, 0.63 - i * 0.04, 0.48 - i * 0.14);
      tuft.rotation.x = -0.6;
      torsoG.add(tuft);
    }

    // Oversized angular lupine head + cheek scar + blazing amber-red eyes + snarling fanged jaws
    const headG = new THREE.Group();
    headG.position.set(0, 0.26, 0.62);

    const skull = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0.04, -0.06], rx: 0.29, rz: 0.26 },
          { pos: [0, 0.05, 0.14], rx: 0.27, rz: 0.24, topRidge: 0.05 },
          { pos: [0, -0.02, 0.36], rx: 0.145, rz: 0.13 },
          { pos: [0, -0.03, 0.57], rx: 0.084, rz: 0.075 },
        ],
        rSeg,
        'z'
      ),
      furHit
    );
    skull.castShadow = true;
    const nose = new THREE.Mesh(new THREE.DodecahedronGeometry(0.068, 0), px.obsidianClaw);
    nose.position.set(0, -0.01, 0.59);
    const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.34), furHit);
    lowerJaw.position.set(0, -0.14, 0.34);
    lowerJaw.rotation.x = 0.22;
    headG.add(skull, nose, lowerJaw);

    // Signature pale battle scar across right muzzle/eye
    const scar = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.19, 0.045), scarMat);
    scar.position.set(0.165, 0.08, 0.23);
    scar.rotation.z = -0.52;
    scar.rotation.y = 0.25;
    headG.add(scar);

    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.34, 5), furHit);
      ear.position.set(s * 0.18, 0.3, -0.02);
      ear.rotation.z = -s * 0.22;
      ear.rotation.x = 0.18;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.058, 7, 6), amberEye);
      eye.position.set(s * 0.145, 0.11, 0.22);
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.029, 0.135, 4), px.toothBone);
      fang.rotation.x = Math.PI;
      fang.position.set(s * 0.062, -0.11, 0.45);
      const lowerFang = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.09, 4), px.toothBone);
      lowerFang.position.set(s * 0.055, -0.1, 0.46);
      headG.add(ear, eye, fang, lowerFang);
    }
    torsoG.add(headG);
    head = headG;

    // Thick bushy wolf tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.08, -0.64);
    const tailMesh = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0, 0, 0],
          [0, -0.08, -0.34],
          [0, -0.12, -0.74],
          [0, 0.04, -1.04],
        ],
        0.15,
        0.042,
        10,
        7
      ),
      ruffHit
    );
    tailMesh.castShadow = true;
    tailPivot.add(tailMesh);
    torsoG.add(tailPivot);
    tail = tailPivot;

    body.add(torsoG);
    torso = torsoG;

    const makeWolfLeg = (x: number, z: number) => {
      const p = new THREE.Group();
      p.position.set(x, 0.72, z);
      const leg = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, 0, 0], rx: 0.12, rz: 0.13 },
            { pos: [0, -0.34, -0.04], rx: 0.085, rz: 0.095 },
            { pos: [0, -0.68, 0.02], rx: 0.068, rz: 0.075 },
          ],
          8
        ),
        furHit
      );
      leg.castShadow = true;
      const paw = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.08, 0.2), ruffHit);
      paw.position.set(0, -0.68, 0.06);
      p.add(leg, paw);
      return p;
    };
    const fl = makeWolfLeg(-0.26, 0.4);
    const fr = makeWolfLeg(0.26, 0.4);
    const bl = makeWolfLeg(-0.25, -0.4);
    const br = makeWolfLeg(0.25, -0.4);
    body.add(fl, fr, bl, br);
    leftLeg = fl;
    rightLeg = fr;
    leftArm = br;
    rightArm = bl;

    return {
      torso,
      head,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      tail,
      hitMaterials,
      lodArchetype: 'wolf',
      speciesAnim: 'wolf',
    };
  }

  // ==========================================================================
  // 4. ORC WARRIOR: Wide V-chest, spiked iron pauldron, crimson war-banner trophy, jagged cleaver, tusks
  // ==========================================================================
  if (templateId === 'orc_warrior') {
    const rBody = d === 3 ? 16 : d === 2 ? 12 : 8;
    const rPart = d === 3 ? 12 : d === 2 ? 8 : 6;
    const skinHit = px.orcSkin.clone();
    hitMaterials.push(skinHit);

    const eyeGlow = makeEyeGlowMat(0xff5232, 0xdc2626, 1.5);
    const scarMat = new THREE.MeshStandardMaterial({ color: 0x843b36, roughness: 0.78 });

    const makeLeg = (xOff: number) => {
      const hip = new THREE.Group();
      hip.position.set(xOff, 0.84, 0);
      const thigh = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, 0.04, 0], rx: 0.19, rz: 0.19 },
            { pos: [0, -0.4, 0.02], rx: 0.15, rz: 0.15 },
          ],
          rPart
        ),
        skinHit
      );
      thigh.castShadow = true;
      hip.add(thigh);
      const knee = new THREE.Group();
      knee.position.set(0, -0.42, 0);
      hip.add(knee);
      const boot = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, 0, 0], rx: 0.155, rz: 0.16 },
            { pos: [0, -0.38, 0.02], rx: 0.14, rz: 0.17 },
          ],
          rPart
        ),
        px.orcPlate
      );
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.34), px.orcPlate);
      foot.position.set(0, -0.37, 0.08);
      knee.add(boot, foot);
      return { hip, knee };
    };
    const lLeg = makeLeg(-0.23);
    const rLeg = makeLeg(0.23);
    leftLeg = lLeg.hip;
    leftKnee = lLeg.knee;
    rightLeg = rLeg.hip;
    rightKnee = rLeg.knee;
    body.add(leftLeg, rightLeg);

    const torsoG = new THREE.Group();
    torsoG.position.y = 0.84;
    body.add(torsoG);
    torso = torsoG;

    // Massive barrel-chested orc torso
    const chest = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0.0, 0], rx: 0.34, rz: 0.27 },
          { pos: [0, 0.28, 0.03], rx: 0.44, rz: 0.33, frontBulge: 0.08 },
          { pos: [0, 0.62, 0.04], rx: 0.54, rz: 0.38, frontBulge: 0.12, backBulge: 0.1 },
          { pos: [0, 0.86, 0.0], rx: 0.36, rz: 0.26 },
        ],
        rBody
      ),
      skinHit
    );
    chest.castShadow = true;
    torsoG.add(chest);

    // Iron studded belt + spiked skull buckle + front loincloth
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.07, 6, rBody), px.orcPlate);
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(1.04, 0.86, 1);
    belt.position.y = 0.1;
    const loin = new THREE.Mesh(createCurvedCapeGeo(0.36, 0.46, 0.48, 0.03, 5, 4), px.orcBanner);
    loin.position.set(0, 0.1, 0.31);
    loin.rotation.y = Math.PI;
    torsoG.add(belt, loin);

    // Asymmetric huge spiked iron left pauldron
    const pauldron = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [-0.54, 0.6, 0], rx: 0.27, rz: 0.28 },
          { pos: [-0.56, 0.78, 0], rx: 0.25, rz: 0.26 },
          { pos: [-0.52, 0.92, 0], rx: 0.14, rz: 0.16 },
        ],
        rPart
      ),
      px.orcPlate
    );
    pauldron.castShadow = true;
    torsoG.add(pauldron);
    for (const sz of [-0.14, 0, 0.14]) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.38, 5), px.skelRust);
      spike.position.set(-0.62, 0.99, sz);
      spike.rotation.z = 0.52;
      torsoG.add(spike);
    }
    // Matching jagged bone war-spikes on right shoulder
    for (const sz of [-0.1, 0.1]) {
      const rSpike = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.32, 5), px.toothBone);
      rSpike.position.set(0.56, 0.92, sz);
      rSpike.rotation.z = -0.58;
      torsoG.add(rSpike);
    }

    // SIGNATURE DETAIL: Tall Crimson War-Banner rising behind Orc's left shoulder + spiked spear finial!
    const bannerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 1.72, 6), px.orcPlate);
    bannerPole.position.set(-0.34, 1.2, -0.34);
    bannerPole.rotation.z = 0.16;
    bannerPole.rotation.x = -0.14;
    const bannerFinial = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.28, 4), px.skelRust);
    bannerFinial.position.set(-0.48, 2.08, -0.48);
    const bannerCross = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.6, 6), px.orcPlate);
    bannerCross.rotation.z = Math.PI / 2 + 0.16;
    bannerCross.position.set(-0.46, 1.88, -0.44);
    torsoG.add(bannerPole, bannerFinial, bannerCross);

    const bannerPivot = new THREE.Group();
    bannerPivot.position.set(-0.46, 1.8, -0.44);
    const bannerCloth = new THREE.Mesh(createCurvedCapeGeo(0.46, 0.36, 0.88, 0.025, 5, 4), px.orcBanner);
    bannerCloth.position.set(0, 0, -0.02);
    bannerCloth.castShadow = true;
    bannerPivot.add(bannerCloth);
    torsoG.add(bannerPivot);
    tail = bannerPivot;

    // Big chunky Orc Head with scarred brow, topknot & giant underbite tusks
    const headG = new THREE.Group();
    headG.position.set(0, 0.86, 0.08);
    const orcSkull = new THREE.Mesh(
      createSkullGeo({ species: 'orc', detail: 2, width: 0.27, height: 0.25, depth: 0.27 }),
      skinHit
    );
    orcSkull.position.set(0, 0.24, 0.04);
    orcSkull.castShadow = true;

    const jaw = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0.02, 0.1], rx: 0.22, rz: 0.19, frontBulge: 0.09 },
          { pos: [0, 0.12, 0.09], rx: 0.24, rz: 0.2, frontBulge: 0.07 },
        ],
        rPart
      ),
      skinHit
    );
    const topknotRing = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.025, 5, 8), px.orcPlate);
    topknotRing.rotation.x = Math.PI / 2;
    topknotRing.position.set(0, 0.5, -0.04);
    const topknot = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.34, 6), px.obsidianClaw);
    topknot.position.set(0, 0.62, -0.1);
    topknot.rotation.x = -0.65;

    // Left eye slash scar
    const scar = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.18, 0.04), scarMat);
    scar.position.set(-0.12, 0.27, 0.31);
    scar.rotation.z = 0.45;
    headG.add(orcSkull, jaw, topknotRing, topknot, scar);

    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.052, 6, 6), eyeGlow);
      eye.position.set(s * 0.115, 0.26, 0.32);
      const tusk = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [s * 0.14, 0.06, 0.29],
            [s * 0.22, 0.22, 0.41],
            [s * 0.18, 0.39, 0.38],
          ],
          0.058,
          0.012,
          6,
          5
        ),
        px.toothBone
      );
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 4), skinHit);
      ear.rotation.z = -s * 1.15;
      ear.position.set(s * 0.32, 0.25, -0.02);
      headG.add(eye, tusk, ear);
    }
    torsoG.add(headG);
    head = headG;

    // Heavy arms + notched iron buckler + giant jagged orc cleaver
    const makeArm = (xOff: number) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(xOff, 0.72, 0.02);
      const upper = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, 0.04, 0], rx: 0.19, rz: 0.19 },
            { pos: [0, -0.34, 0.01], rx: 0.15, rz: 0.15 },
          ],
          rPart
        ),
        skinHit
      );
      upper.castShadow = true;
      shoulder.add(upper);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.35, 0.01);
      shoulder.add(elbow);
      const forearm = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, 0, 0], rx: 0.145, rz: 0.145 },
            { pos: [0, -0.27, 0.02], rx: 0.12, rz: 0.125 },
          ],
          rPart
        ),
        px.orcPlate
      );
      elbow.add(forearm);

      const hand = new THREE.Group();
      hand.position.set(0, -0.3, 0.03);
      elbow.add(hand);
      const fist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), skinHit);
      hand.add(fist);
      return { shoulder, elbow, hand };
    };

    const lArm = makeArm(-0.56);
    const rArm = makeArm(0.56);
    leftArm = lArm.shoulder;
    leftElbow = lArm.elbow;
    leftHand = lArm.hand;
    rightArm = rArm.shoulder;
    rightElbow = rArm.elbow;
    rightHand = rArm.hand;

    // Buckler on left forearm
    const buckler = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.075, rPart), px.orcPlate);
    buckler.rotation.z = Math.PI / 2;
    buckler.position.set(-0.15, -0.15, 0.05);
    const bSpike = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 5), px.skelRust);
    bSpike.rotation.z = Math.PI / 2;
    bSpike.position.set(-0.24, -0.15, 0.05);
    leftElbow.add(buckler, bSpike);

    // Massive Jagged Orc War-Cleaver in right hand
    const cleaverGrp = new THREE.Group();
    const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 1.18, 6), libs.timber);
    haft.rotation.x = Math.PI / 2;
    haft.position.set(0, 0, 0.44);
    const blade = new THREE.Mesh(createBeveledAxeBladeGeo(0.84, 0.48, 0.038, false, true), px.skelRust);
    blade.position.set(0, 0.02, 0.84);
    blade.castShadow = true;
    cleaverGrp.add(haft, blade);
    rightHand.add(cleaverGrp);

    torsoG.add(leftArm, rightArm);

    return {
      torso,
      head,
      leftLeg,
      rightLeg,
      leftKnee,
      rightKnee,
      leftArm,
      rightArm,
      leftElbow,
      rightElbow,
      leftHand,
      rightHand,
      tail,
      hitMaterials,
      lodArchetype: 'orc',
      speciesAnim: 'orc',
    };
  }

  // ==========================================================================
  // 5. CAVE TROLL (Lv.3): Scrappy hunched cave brute, mossy hump, drooping ears, knotted wood-and-bone club
  //    (Visibly humbler than Giant Spider Lv.12 & Gorgul Troll Chieftain Lv.12 Boss)
  // ==========================================================================
  if (templateId === 'cave_troll') {
    const rPart = d === 3 ? 12 : d === 2 ? 9 : 6;
    const hideHit = px.trollHide.clone();
    hitMaterials.push(hideHit);

    const yellowEye = makeEyeGlowMat(0xfef08a, 0xeab308, 1.65);

    const makeTrollLeg = (xOff: number) => {
      const p = new THREE.Group();
      p.position.set(xOff, 0.64, 0);
      const bow = xOff < 0 ? -0.05 : 0.05;
      const leg = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, 0.03, 0], rx: 0.17, rz: 0.17 },
            { pos: [bow, -0.29, 0.02], rx: 0.15, rz: 0.16 },
            { pos: [0, -0.61, 0], rx: 0.13, rz: 0.14 },
          ],
          rPart
        ),
        hideHit
      );
      leg.castShadow = true;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.34), hideHit);
      foot.position.set(0, -0.6, 0.06);
      p.add(leg, foot);
      for (const tx of [-0.08, 0, 0.08]) {
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.1, 4), px.obsidianClaw);
        claw.rotation.x = Math.PI * 0.45;
        claw.position.set(tx, -0.62, 0.25);
        p.add(claw);
      }
      return p;
    };
    leftLeg = makeTrollLeg(-0.23);
    rightLeg = makeTrollLeg(0.23);
    body.add(leftLeg, rightLeg);

    const torsoG = new THREE.Group();
    torsoG.position.y = 0.64;
    body.add(torsoG);
    torso = torsoG;

    // Hunched scrappy cave troll torso (~0.84 stature vs towering Troll Chieftain)
    const trollTorso = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0.0, 0], rx: 0.31, rz: 0.27, frontBulge: 0.06 },
          { pos: [0, 0.28, 0.04], rx: 0.39, rz: 0.33, frontBulge: 0.1, backBulge: 0.11 },
          { pos: [0, 0.6, 0.05], rx: 0.48, rz: 0.35, backBulge: 0.18 },
          { pos: [0, 0.86, -0.03], rx: 0.36, rz: 0.29, backBulge: 0.15 },
        ],
        rPart
      ),
      hideHit
    );
    trollTorso.castShadow = true;
    torsoG.add(trollTorso);

    // SIGNATURE DETAIL: Mossy cavern boulder hump + jagged rock/bone dorsal spikes
    for (let i = 0; i < 3; i++) {
      const hump = new THREE.Mesh(new THREE.DodecahedronGeometry(0.175 - i * 0.02, 0), px.trollMoss);
      hump.scale.set(1.08, 1.18, 0.94);
      hump.position.set(0, 0.84 - i * 0.17, -0.28 - (i === 0 ? 0.07 : 0.02));
      hump.castShadow = true;
      torsoG.add(hump);
      const spine = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.34 - i * 0.04, 4), px.obsidianClaw);
      spine.position.set(0, 1.0 - i * 0.16, -0.32);
      spine.rotation.x = -0.46;
      torsoG.add(spine);
    }
    for (const s of [-1, 1]) {
      const boneHorn = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.3, 5), px.toothBone);
      boneHorn.position.set(s * 0.45, 0.86, 0.02);
      boneHorn.rotation.z = -s * 0.62;
      torsoG.add(boneHorn);
    }

    const loin = new THREE.Mesh(createCurvedCapeGeo(0.3, 0.26, 0.42, 0.025, 5, 4), px.goblinLeather);
    loin.position.set(0, 0.08, 0.31);
    loin.rotation.y = Math.PI;
    torsoG.add(loin);

    // Heavy-jawed goblinoid-troll head hunched forward
    const headG = new THREE.Group();
    headG.position.set(0, 0.72, 0.34);
    const trollSkull = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, -0.1, 0.13], rx: 0.22, rz: 0.2, frontBulge: 0.11 },
          { pos: [0, 0.06, 0.06], rx: 0.23, rz: 0.22, frontBulge: 0.08 },
          { pos: [0, 0.22, 0.01], rx: 0.2, rz: 0.21 },
        ],
        rPart
      ),
      hideHit
    );
    trollSkull.castShadow = true;

    const nose = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1, 0), hideHit);
    nose.scale.set(1.2, 0.85, 1.3);
    nose.position.set(0, 0.06, 0.33);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.09, 0.13), hideHit);
    brow.position.set(0, 0.17, 0.27);
    headG.add(trollSkull, nose, brow);

    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), yellowEye);
      eye.position.set(s * 0.1, 0.11, 0.31);
      const tusk = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [s * 0.11, -0.08, 0.3],
            [s * 0.13, 0.02, 0.38],
            [s * 0.1, 0.11, 0.35],
          ],
          0.038,
          0.008,
          5,
          5
        ),
        px.toothBone
      );
      const ear = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [s * 0.21, 0.16, 0.02],
            [s * 0.4, 0.1, -0.03],
            [s * 0.52, -0.03, -0.08],
          ],
          0.065,
          0.015,
          5,
          5
        ),
        hideHit
      );
      headG.add(eye, tusk, ear);
    }
    torsoG.add(headG);
    head = headG;

    // Gangly knuckle-dragging troll arms + Knotted Cavern Wood-and-Bone Club
    const makeArm = (xOff: number) => {
      const arm = new THREE.Group();
      arm.position.set(xOff, 0.68, 0.08);
      const s = xOff < 0 ? -1 : 1;
      const limb = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, 0.03, 0], rx: 0.17, rz: 0.17 },
            { pos: [s * 0.04, -0.34, 0.06], rx: 0.15, rz: 0.15 },
            { pos: [s * 0.04, -0.76, 0.16], rx: 0.16, rz: 0.17 },
          ],
          rPart
        ),
        hideHit
      );
      limb.castShadow = true;
      const fist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), hideHit);
      fist.position.set(s * 0.04, -0.89, 0.18);
      arm.add(limb, fist);
      return arm;
    };
    leftArm = makeArm(-0.5);
    rightArm = makeArm(0.5);

    const clubGrp = new THREE.Group();
    clubGrp.position.set(0.04, -0.88, 0.2);
    const clubBody = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0, 0, -0.06],
          [0, 0.02, 0.36],
          [0.02, 0.04, 0.84],
        ],
        0.042,
        0.13,
        6,
        7
      ),
      libs.bark ?? px.goblinLeather
    );
    clubBody.castShadow = true;
    const boneSpike = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.26, 5), px.toothBone);
    boneSpike.rotation.x = -Math.PI * 0.5;
    boneSpike.position.set(0.02, 0.18, 0.72);
    const clubNailL = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.22, 4), px.toothBone);
    clubNailL.rotation.z = Math.PI * 0.5;
    clubNailL.position.set(-0.14, 0.05, 0.68);
    const clubNailR = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.22, 4), px.toothBone);
    clubNailR.rotation.z = -Math.PI * 0.5;
    clubNailR.position.set(0.18, 0.03, 0.76);
    clubGrp.add(clubBody, boneSpike, clubNailL, clubNailR);
    rightArm.add(clubGrp);

    torsoG.add(leftArm, rightArm);

    return {
      torso,
      head,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      hitMaterials,
      lodArchetype: 'troll',
      speciesAnim: 'troll',
    };
  }

  // ==========================================================================
  // 6. SKELETON WARRIOR: High-contrast ivory ribcage, corroded half-helm, cyan soul eyes, broadsword + kite shield
  // ==========================================================================
  if (templateId === 'skeleton_warrior') {
    const rBone = d >= 2 ? 9 : 6;
    const rPart = d >= 2 ? 12 : 7;
    const boneHit = px.skelBone.clone();
    hitMaterials.push(boneHit);

    const darkSocket = px.obsidianClaw;
    const cyanEye = makeEyeGlowMat(0x38bdf8, 0x0284c7, 1.85);

    const makeSkelLeg = (xOff: number) => {
      const hip = new THREE.Group();
      hip.position.set(xOff, 0.84, 0);
      const femur = new THREE.Mesh(createFlangedBoneGeo(0.41, 0.048, 1.55, rBone), boneHit);
      femur.castShadow = true;
      hip.add(femur);

      const knee = new THREE.Group();
      knee.position.set(0, -0.41, 0);
      hip.add(knee);
      const tibia = new THREE.Mesh(createFlangedBoneGeo(0.39, 0.04, 1.48, rBone), boneHit);
      tibia.castShadow = true;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.055, 0.24), boneHit);
      foot.position.set(0, -0.41, 0.05);
      knee.add(tibia, foot);
      return { hip, knee };
    };
    const lLeg = makeSkelLeg(-0.18);
    const rLeg = makeSkelLeg(0.18);
    leftLeg = lLeg.hip;
    leftKnee = lLeg.knee;
    rightLeg = rLeg.hip;
    rightKnee = rLeg.knee;
    body.add(leftLeg, rightLeg);

    const torsoG = new THREE.Group();
    torsoG.position.y = 0.84;
    body.add(torsoG);
    torso = torsoG;

    // Pelvis + Tattered Crypt Shroud + Broad Ivory Ribcage
    const pelvis = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0, 0], rx: 0.24, rz: 0.16 },
          { pos: [0, 0.16, 0], rx: 0.27, rz: 0.17 },
        ],
        rPart
      ),
      boneHit
    );
    const shroud = new THREE.Mesh(createCurvedCapeGeo(0.28, 0.36, 0.44, 0.02, 5, 4), px.skelShroud);
    shroud.position.set(0, 0.12, 0.18);
    shroud.rotation.y = Math.PI;
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.72, rBone), boneHit);
    spine.position.set(0, 0.48, -0.08);
    torsoG.add(pelvis, shroud, spine);

    for (let i = 0; i < 4; i++) {
      const yOff = 0.74 - i * 0.12;
      const span = 0.28 - i * 0.02;
      for (const s of [-1, 1]) {
        const rib = new THREE.Mesh(
          createTaperedTubeGeo(
            [
              [s * 0.04, yOff, -0.08],
              [s * (span + 0.05), yOff - 0.02, 0.06],
              [s * 0.05, yOff - 0.04, 0.21],
            ],
            0.032,
            0.022,
            6,
            5
          ),
          boneHit
        );
        torsoG.add(rib);
      }
    }

    // Glowing spectral soul-fire core suspended inside ribcage
    const soulCore = new THREE.Mesh(createFacetedGemGeo(0.11, 1.3, 6), cyanEye);
    soulCore.position.set(0, 0.56, 0.06);
    torsoG.add(soulCore);

    // Corroded iron spiked shoulder guards on both shoulders
    for (const s of [-1, 1]) {
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.19, rBone, 6, 0, Math.PI * 2, 0, Math.PI * 0.6), px.skelRust);
      pauldron.position.set(s * 0.44, 0.73, 0);
      pauldron.rotation.z = -s * 0.35;
      const pSpike = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.26, 4), px.skelRust);
      pSpike.position.set(s * 0.52, 0.9, 0);
      pSpike.rotation.z = -s * 0.45;
      torsoG.add(pauldron, pSpike);
    }

    // Oversized readable Skull + Horned Corroded Iron Crown-Helm + Blazing Cyan Soul Eyes
    const headG = new THREE.Group();
    headG.position.set(0, 0.86, 0.02);

    const skull = new THREE.Mesh(
      createSkullGeo({ species: 'human', detail: d >= 2 ? 2 : 1, width: 0.23, height: 0.23, depth: 0.24 }),
      boneHit
    );
    skull.position.set(0, 0.22, 0.02);
    skull.castShadow = true;

    const jaw = new THREE.Group();
    jaw.position.set(0, 0.08, 0.03);
    const mandible = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [-0.105, 0.04, -0.02],
          [-0.085, -0.02, 0.09],
          [0, -0.035, 0.14],
          [0.085, -0.02, 0.09],
          [0.105, 0.04, -0.02],
        ],
        0.036,
        0.036,
        7,
        6
      ),
      boneHit
    );
    jaw.add(mandible);
    for (let ti = -2; ti <= 2; ti++) {
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.04, 0.018), boneHit);
      tooth.position.set(ti * 0.032, 0.012, 0.138 - Math.abs(ti) * 0.018);
      jaw.add(tooth);
    }

    const halfHelm = new THREE.Mesh(
      new THREE.SphereGeometry(0.25, rPart, 6, 0, Math.PI * 2, 0, Math.PI * 0.5),
      px.skelRust
    );
    halfHelm.position.set(0, 0.25, 0.01);
    const helmSpike = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.26, 5), px.skelRust);
    helmSpike.position.set(0, 0.56, 0.01);
    headG.add(skull, jaw, halfHelm, helmSpike);

    for (const s of [-1, 1]) {
      const crownHorn = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.28, 4), px.skelRust);
      crownHorn.position.set(s * 0.22, 0.46, 0.02);
      crownHorn.rotation.z = -s * 0.62;
      const socket = new THREE.Mesh(new THREE.SphereGeometry(0.068, 6, 5), darkSocket);
      socket.scale.set(1.1, 0.9, 0.6);
      socket.position.set(s * 0.09, 0.22, 0.21);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 5), cyanEye);
      eye.position.set(s * 0.09, 0.22, 0.235);
      headG.add(crownHorn, socket, eye);
    }
    torsoG.add(headG);
    head = headG;

    // 2-Bone Skeletal Arms
    const makeSkelArm = (xOff: number) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(xOff, 0.72, 0);
      const humerus = new THREE.Mesh(createFlangedBoneGeo(0.32, 0.038, 1.48, rBone), boneHit);
      humerus.castShadow = true;
      shoulder.add(humerus);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.32, 0);
      shoulder.add(elbow);
      const radius = new THREE.Mesh(createFlangedBoneGeo(0.29, 0.028, 1.4, rBone), boneHit);
      elbow.add(radius);

      const hand = new THREE.Group();
      hand.position.set(0, -0.31, 0.02);
      elbow.add(hand);
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 0.06), boneHit);
      hand.add(palm);
      return { shoulder, elbow, hand };
    };
    const lArm = makeSkelArm(-0.44);
    const rArm = makeSkelArm(0.44);
    leftArm = lArm.shoulder;
    leftElbow = lArm.elbow;
    leftHand = lArm.hand;
    rightArm = rArm.shoulder;
    rightElbow = rArm.elbow;
    rightHand = rArm.hand;

    // Cracked Heraldic Kite Shield on left forearm
    const shield = new THREE.Mesh(createHeraldicShieldGeo(0.5, 0.7, 0.045, 'kite'), px.skelRust);
    shield.position.set(-0.08, -0.14, 0.05);
    const boss = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.1, 6), px.orcPlate);
    boss.rotation.z = Math.PI / 2;
    boss.position.set(-0.14, -0.12, 0.05);
    leftElbow.add(shield, boss);

    // Notched Crypt Broadsword in right hand
    const swordGrp = new THREE.Group();
    swordGrp.rotation.x = -0.2;
    const grip = new THREE.Mesh(createWrappedGripGeo(-0.09, 0.1, 0.028, 0.03, 6, rBone), px.skelShroud);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.045, 0.055), px.skelRust);
    guard.position.set(0, 0, 0.1);
    const blade = new THREE.Mesh(
      createForgedSwordBladeGeo({ length: 1.08, baseWidth: 0.135, thickness: 0.03, fuller: true, slices: 6 }),
      libs.bladeDamascusMat
    );
    blade.position.set(0, 0, 0.11);
    blade.castShadow = true;
    const runeStrip = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.034, 0.64), cyanEye);
    runeStrip.position.set(0, 0, 0.48);
    swordGrp.add(grip, guard, blade, runeStrip);
    rightHand.add(swordGrp);

    torsoG.add(leftArm, rightArm);

    return {
      torso,
      head,
      leftLeg,
      rightLeg,
      leftKnee,
      rightKnee,
      leftArm,
      rightArm,
      leftElbow,
      rightElbow,
      leftHand,
      rightHand,
      hitMaterials,
      lodArchetype: 'skeleton',
      speciesAnim: 'skeleton',
    };
  }

  // ==========================================================================
  // 7. MUMMY GUARDIAN: Bandaged silhouette, golden nemes crown, amethyst eyes, trailing bandage ribbons & bronze khopesh
  // ==========================================================================
  if (templateId === 'mummy_guardian') {
    const rPart = d >= 2 ? 11 : 7;
    const bandageHit = px.mummyBandage.clone();
    hitMaterials.push(bandageHit);

    const violetEye = makeEyeGlowMat(0xc084fc, 0x9333ea, 1.85);
    const eyeSlitDark = px.obsidianClaw;

    const makeLeg = (xOff: number) => {
      const hip = new THREE.Group();
      hip.position.set(xOff, 0.82, 0);
      const leg = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, 0, 0], rx: 0.145, rz: 0.15 },
            { pos: [0, -0.4, 0.01], rx: 0.12, rz: 0.125 },
            { pos: [0, -0.8, 0.03], rx: 0.11, rz: 0.14 },
          ],
          rPart
        ),
        bandageHit
      );
      leg.castShadow = true;
      hip.add(leg);
      return hip;
    };
    leftLeg = makeLeg(-0.2);
    rightLeg = makeLeg(0.2);
    body.add(leftLeg, rightLeg);

    const torsoG = new THREE.Group();
    torsoG.position.y = 0.82;
    body.add(torsoG);
    torso = torsoG;

    const chest = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0, 0], rx: 0.28, rz: 0.23 },
          { pos: [0, 0.34, 0.02], rx: 0.36, rz: 0.28, frontBulge: 0.05 },
          { pos: [0, 0.72, 0.02], rx: 0.41, rz: 0.3 },
        ],
        rPart
      ),
      bandageHit
    );
    chest.castShadow = true;
    torsoG.add(chest);

    // Gilded lapis pectoral collar
    const collar = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0.62, 0.03], rx: 0.44, rz: 0.33 },
          { pos: [0, 0.78, 0.01], rx: 0.34, rz: 0.26 },
        ],
        rPart
      ),
      px.mummyGold
    );
    const scarabGem = new THREE.Mesh(createFacetedGemGeo(0.085, 1.35, 6), violetEye);
    scarabGem.position.set(0, 0.68, 0.33);
    const waistSash = new THREE.Mesh(createCurvedCapeGeo(0.26, 0.32, 0.6, 0.02, 5, 4), bandageHit);
    waistSash.position.set(0, 0.14, 0.25);
    waistSash.rotation.y = Math.PI;
    torsoG.add(collar, scarabGem, waistSash);

    // Trailing back mummy shroud ribbon (animated on tail!)
    const backRibbon = new THREE.Group();
    backRibbon.position.set(0, 0.62, -0.26);
    const strip = new THREE.Mesh(createCurvedCapeGeo(0.22, 0.16, 0.92, 0.015, 4, 4), bandageHit);
    backRibbon.add(strip);
    torsoG.add(backRibbon);
    tail = backRibbon;

    // Bandaged Skull + Golden Pharaoh Nemes Headdress & Amethyst Eye Slits
    const headG = new THREE.Group();
    headG.position.set(0, 0.86, 0.02);

    const skull = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0.02, 0.04], rx: 0.19, rz: 0.2 },
          { pos: [0, 0.2, 0.02], rx: 0.24, rz: 0.25 },
          { pos: [0, 0.36, 0], rx: 0.21, rz: 0.22 },
        ],
        rPart
      ),
      bandageHit
    );
    skull.castShadow = true;

    const nemesCrown = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0.18, -0.04], rx: 0.28, rz: 0.27 },
          { pos: [0, 0.36, -0.05], rx: 0.32, rz: 0.29 },
          { pos: [0, 0.48, -0.06], rx: 0.16, rz: 0.18 },
        ],
        rPart
      ),
      px.mummyGold
    );
    const cobraCrest = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.34, 5), violetEye);
    cobraCrest.position.set(0, 0.5, 0.22);
    cobraCrest.rotation.x = 0.28;

    const slitBg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.085), eyeSlitDark);
    slitBg.position.set(0, 0.2, 0.21);
    headG.add(skull, nemesCrown, cobraCrest, slitBg);

    for (const s of [-1, 1]) {
      const lappet = new THREE.Mesh(createCurvedCapeGeo(0.16, 0.22, 0.54, 0.022, 4, 4), px.mummyGold);
      lappet.position.set(s * 0.24, 0.36, 0.04);
      lappet.rotation.z = s * 0.24;
      lappet.rotation.y = s * 0.36;
      const crownHorn = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.34, 4), px.mummyGold);
      crownHorn.position.set(s * 0.22, 0.54, -0.02);
      crownHorn.rotation.z = -s * 0.42;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), violetEye);
      eye.position.set(s * 0.09, 0.2, 0.255);
      headG.add(lappet, crownHorn, eye);
    }
    torsoG.add(headG);
    head = headG;

    // Outstretched cursed arms with fluttering dangling bandage strips (wired as wings) + Curved Bronze Khopesh
    const makeMummyArm = (xOff: number) => {
      const arm = new THREE.Group();
      arm.position.set(xOff, 0.72, 0.02);
      const limb = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, 0, 0], rx: 0.125, rz: 0.125 },
            { pos: [0, -0.36, 0.04], rx: 0.105, rz: 0.105 },
            { pos: [0, -0.68, 0.08], rx: 0.095, rz: 0.1 },
          ],
          rPart
        ),
        bandageHit
      );
      limb.castShadow = true;
      arm.add(limb);

      const ribbonPivot = new THREE.Group();
      ribbonPivot.position.set(0, -0.52, 0.04);
      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 0.025), bandageHit);
      ribbon.position.set(0, -0.26, -0.02);
      ribbonPivot.add(ribbon);
      arm.add(ribbonPivot);
      return { arm, ribbonPivot };
    };
    const lM = makeMummyArm(-0.46);
    const rM = makeMummyArm(0.46);
    leftArm = lM.arm;
    rightArm = rM.arm;
    wings = [lM.ribbonPivot, rM.ribbonPivot];

    // Curved Bronze Khopesh Sickle-Blade in right hand
    const khopeshGrp = new THREE.Group();
    khopeshGrp.position.set(0, -0.64, 0.12);
    const khopeshBlade = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0, 0, -0.06],
          [0, 0, 0.24],
          [0, 0.14, 0.58],
          [0, 0.02, 0.88],
        ],
        0.048,
        0.022,
        8,
        6
      ),
      px.mummyGold
    );
    khopeshBlade.castShadow = true;
    const khopeshGuard = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.026, 5, 8, Math.PI), px.mummyGold);
    khopeshGuard.rotation.y = Math.PI / 2;
    khopeshGuard.position.set(0, 0, 0.06);
    const curseEdge = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), violetEye);
    curseEdge.scale.set(0.45, 0.55, 2.2);
    curseEdge.position.set(0, 0.14, 0.6);
    khopeshGrp.add(khopeshBlade, khopeshGuard, curseEdge);
    rightArm.add(khopeshGrp);

    torsoG.add(leftArm, rightArm);

    return {
      torso,
      head,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      wings,
      tail,
      hitMaterials,
      lodArchetype: 'mummy',
      speciesAnim: 'mummy',
    };
  }

  // ==========================================================================
  // 8. SHADOW DEMON: Cracked crimson-obsidian fiend, sweeping ram-horns, burning core, wide bat wings & flaming runeblade
  // ==========================================================================
  const rPart = d >= 2 ? 12 : 8;
  const demonHit = px.demonHide.clone();
  hitMaterials.push(demonHit);

  const emberGlow = makeEyeGlowMat(0xff6b1a, 0xff3d00, 1.95);

  const makeDemonLeg = (xOff: number) => {
    const hip = new THREE.Group();
    hip.position.set(xOff, 0.88, 0);
    const leg = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0, 0], rx: 0.19, rz: 0.2 },
          { pos: [0, -0.4, 0.04], rx: 0.15, rz: 0.16 },
          { pos: [0, -0.82, -0.02], rx: 0.12, rz: 0.14 },
        ],
        rPart
      ),
      demonHit
    );
    leg.castShadow = true;
    const hoof = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.3), px.demonHorn);
    hoof.position.set(0, -0.82, 0.05);
    hip.add(leg, hoof);
    return hip;
  };
  leftLeg = makeDemonLeg(-0.24);
  rightLeg = makeDemonLeg(0.24);
  body.add(leftLeg, rightLeg);

  const torsoG = new THREE.Group();
  torsoG.position.y = 0.88;
  body.add(torsoG);
  torso = torsoG;

  const chest = new THREE.Mesh(
    createOrganicLoftGeo(
      [
        { pos: [0, 0, 0], rx: 0.34, rz: 0.27 },
        { pos: [0, 0.32, 0.03], rx: 0.48, rz: 0.35, frontBulge: 0.08 },
        { pos: [0, 0.68, 0.04], rx: 0.58, rz: 0.4, frontBulge: 0.1 },
        { pos: [0, 0.9, 0], rx: 0.38, rz: 0.28 },
      ],
      rPart
    ),
    demonHit
  );
  chest.castShadow = true;
  torsoG.add(chest);

  // Imposing visual presence for the Shadow Demon fiend (no hitbox/stat change)
  body.scale.multiplyScalar(1.12);

  // Muscular recessed hellfire chest veins + obsidian shoulder spikes (no protruding diamond!)
  const chestCore = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), emberGlow);
  chestCore.scale.set(0.62, 1.35, 0.28);
  chestCore.position.set(0, 0.56, 0.47);
  torsoG.add(chestCore);

  for (const s of [-1, 1]) {
    const shHorn = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.54, 7), px.demonHorn);
    shHorn.position.set(s * 0.58, 0.96, -0.02);
    shHorn.rotation.z = -s * 0.58;
    const emberRib = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.044, 0.06), emberGlow);
    emberRib.position.set(s * 0.22, 0.54, 0.445);
    emberRib.rotation.z = s * 0.28;
    const emberRibLow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.036, 0.05), emberGlow);
    emberRibLow.position.set(s * 0.18, 0.38, 0.415);
    emberRibLow.rotation.z = s * 0.18;
    torsoG.add(shHorn, emberRib, emberRibLow);
  }

  // Head + Giant Curved Obsidian Ram-Horns + Forehead Spike Crown + Molten Eyes
  const headG = new THREE.Group();
  headG.position.set(0, 0.92, 0.04);

  const skull = new THREE.Mesh(
    createSkullGeo({ species: 'orc', detail: 2, width: 0.27, height: 0.26, depth: 0.27 }),
    demonHit
  );
  skull.position.set(0, 0.24, 0.02);
  skull.castShadow = true;
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.075, 0.12), px.demonHorn);
  brow.position.set(0, 0.33, 0.21);
  brow.rotation.x = 0.22;
  const crownSpike = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.28, 6), px.demonHorn);
  crownSpike.position.set(0, 0.52, 0.14);
  crownSpike.rotation.x = 0.28;
  headG.add(skull, brow, crownSpike);

  for (const s of [-1, 1]) {
    const ramHorn = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [s * 0.18, 0.34, 0.02],
          [s * 0.48, 0.72, -0.06],
          [s * 0.42, 1.08, 0.2],
        ],
        0.11,
        0.018,
        10,
        7
      ),
      px.demonHorn
    );
    ramHorn.castShadow = true;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 6), emberGlow);
    eye.position.set(s * 0.12, 0.25, 0.26);
    headG.add(ramHorn, eye);
  }
  torsoG.add(headG);
  head = headG;

  // Wide Jagged Scalloped Bat Wings with 4 articulated bone finger struts
  const makeWing = (s: number) => {
    const w = new THREE.Group();
    w.position.set(s * 0.4, 0.72, -0.24);
    const spar = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0, 0, 0],
          [s * 0.74, 0.56, -0.06],
          [s * 1.56, 0.28, -0.16],
        ],
        0.068,
        0.022,
        8,
        6
      ),
      px.demonHorn
    );
    // Bone finger struts stretching the veined wing membrane
    const struts: Array<Array<[number, number, number]>> = [
      [[s * 0.74, 0.56, -0.06], [s * 0.92, 0.08, -0.12], [s * 0.88, -0.44, -0.18]],
      [[s * 0.74, 0.56, -0.06], [s * 1.24, 0.12, -0.14], [s * 1.38, -0.32, -0.2]],
      [[s * 0.74, 0.56, -0.06], [s * 0.52, -0.08, -0.1], [s * 0.42, -0.52, -0.16]],
    ];
    for (const pts of struts) {
      const boneRib = new THREE.Mesh(createTaperedTubeGeo(pts, 0.032, 0.012, 6, 5), px.demonHorn);
      w.add(boneRib);
    }
    const thumbClaw = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.22, 5), px.obsidianClaw);
    thumbClaw.position.set(s * 0.74, 0.68, -0.02);
    thumbClaw.rotation.set(0.35, 0, -s * 0.25);
    const mem = new THREE.Mesh(createBatWingMembraneGeo(1.58, 1.16, s), px.demonWing);
    mem.castShadow = true;
    w.add(spar, thumbClaw, mem);
    return w;
  };
  const lw = makeWing(-1);
  const rw = makeWing(1);
  torsoG.add(lw, rw);
  wings = [lw, rw];

  // Long Barbed Whip-Tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.08, -0.28);
  const tailShaft = new THREE.Mesh(
    createTaperedTubeGeo(
      [
        [0, 0, 0],
        [0.14, -0.12, -0.45],
        [-0.12, -0.04, -0.95],
        [0.06, 0.22, -1.35],
      ],
      0.085,
      0.022,
      10,
      6
    ),
    demonHit
  );
  const tailBarb = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), emberGlow);
  tailBarb.scale.set(0.8, 0.5, 1.6);
  tailBarb.position.set(0.06, 0.22, -1.4);
  tailPivot.add(tailShaft, tailBarb);
  torsoG.add(tailPivot);
  tail = tailPivot;

  // Demon Arms + Blazing Abyssal Runeblade
  const makeDemonArm = (xOff: number) => {
    const arm = new THREE.Group();
    arm.position.set(xOff, 0.76, 0.02);
    const limb = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0, 0], rx: 0.16, rz: 0.16 },
          { pos: [0, -0.38, 0.04], rx: 0.13, rz: 0.14 },
          { pos: [0, -0.74, 0.06], rx: 0.115, rz: 0.125 },
        ],
        rPart
      ),
      demonHit
    );
    limb.castShadow = true;
    arm.add(limb);
    return arm;
  };
  leftArm = makeDemonArm(-0.56);
  rightArm = makeDemonArm(0.56);

  // Clawed left demon fist
  for (const cx of [-0.06, 0, 0.06]) {
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.16, 4), px.obsidianClaw);
    claw.rotation.x = Math.PI * 0.72;
    claw.position.set(cx, -0.8, 0.12);
    leftArm.add(claw);
  }

  // Blazing Jagged Abyssal Runeblade in right hand
  const runeblade = new THREE.Mesh(createBeveledSwordBladeGeo(1.42, 0.19, 0.3, 0.032), emberGlow);
  runeblade.position.set(0, -0.66, 0.16);
  runeblade.castShadow = true;
  const crossGuard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.09), px.demonHorn);
  crossGuard.position.set(0, -0.66, 0.18);
  rightArm.add(runeblade, crossGuard);

  torsoG.add(leftArm, rightArm);

  return {
    torso,
    head,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    wings,
    tail,
    hitMaterials,
    lodArchetype: 'demon',
    speciesAnim: 'demon',
  };
}
