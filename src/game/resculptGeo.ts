import * as THREE from 'three';
import {
  createBatWingMembraneGeo,
  createCurvedCapeGeo,
  createOrganicLoftGeo,
  createSculptedRockGeo,
  createTaperedTubeGeo,
} from './sculptGeo';
import {
  applyVisualVisionSurfaceToMat,
  type VisualVisionSurfaceId,
} from './visualVisionTextures';

export type ResculptArchetype =
  | 'canine'
  | 'arachnid'
  | 'slime'
  | 'brute'
  | 'reptile'
  | 'kraken'
  | 'dragon'
  | 'bird'
  | 'golem'
  | 'humanoid';

export type ResculptWeapon =
  | 'none'
  | 'greatclub'
  | 'axe'
  | 'cleaver'
  | 'greatsword'
  | 'scimitar'
  | 'twin_blades'
  | 'spear'
  | 'trident'
  | 'scythe'
  | 'staff'
  | 'crossbow'
  | 'hammer'
  | 'shield_sword'
  | 'scales'
  | 'khopesh';

export type ResculptHeadgear =
  | 'none'
  | 'wolf_mane'
  | 'ice_crown'
  | 'horns'
  | 'ram_horns'
  | 'bull_horns'
  | 'jackal_mask'
  | 'nemes'
  | 'crown'
  | 'helm'
  | 'hood'
  | 'turban'
  | 'tricorn'
  | 'halo_crest'
  | 'fin_crest'
  | 'beak_crest'
  | 'cyclops';

export interface MonsterResculptSpec {
  id: string;
  batch: number;
  archetype: ResculptArchetype;
  primary: number;
  secondary: number;
  belly?: number;
  armor?: number;
  accent: number;
  eye: number;
  roughness?: number;
  metalness?: number;
  armorRoughness?: number;
  armorMetalness?: number;
  scaleX?: number;
  scaleY?: number;
  scaleZ?: number;
  weapon?: ResculptWeapon;
  headgear?: ResculptHeadgear;
  wings?: 'none' | 'bat' | 'feather' | 'ice' | 'ember' | 'spectral' | 'elytra';
  cape?: boolean;
  tailStyle?: 'none' | 'bushy' | 'whip' | 'stinger' | 'spade' | 'fin';
  backSpikes?: boolean;
  floating?: boolean;
  emissiveVeins?: boolean;
  heads?: number;
  isBoss?: boolean;
  shield?: boolean;
}

export interface ResculptedRigParts {
  torso: THREE.Group;
  head: THREE.Group;
  leftArm?: THREE.Group;
  rightArm?: THREE.Group;
  leftLeg?: THREE.Group;
  rightLeg?: THREE.Group;
  wings?: [THREE.Group, THREE.Group];
  tail?: THREE.Group;
  hitMaterials: THREE.MeshStandardMaterial[];
  extraAnimated?: THREE.Object3D[];
}

function makeMat(
  color: number,
  roughness = 0.72,
  metalness = 0.08,
  opts?: { emissive?: number; emissiveIntensity?: number; side?: THREE.Side; transparent?: boolean; opacity?: number }
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive: opts?.emissive !== undefined ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    side: opts?.side ?? THREE.FrontSide,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
  });
}

function makeGlow(color: number, intensity = 1.9): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: new THREE.Color(color),
    emissiveIntensity: intensity,
    roughness: 0.2,
    metalness: 0.05,
  });
}

function buildWeaponMesh(
  type: ResculptWeapon,
  metalMat: THREE.Material,
  woodMat: THREE.Material,
  accentMat: THREE.Material
): THREE.Group | null {
  if (type === 'none') return null;
  const g = new THREE.Group();
  switch (type) {
    case 'greatclub': {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.085, 1.35, 8), woodMat);
      shaft.position.y = -0.35;
      const head = new THREE.Mesh(createSculptedRockGeo(0.24, 1, 0.28, 7, [0.95, 1.55, 0.92]), metalMat);
      head.position.y = -0.82;
      g.add(shaft, head);
      break;
    }
    case 'axe':
    case 'cleaver': {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.045, 1.45, 8), woodMat);
      shaft.position.y = -0.32;
      const collarRing = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.14, 8), accentMat);
      collarRing.position.y = -0.78;
      const blade = new THREE.Mesh(
        new THREE.ConeGeometry(type === 'cleaver' ? 0.25 : 0.22, 0.48, 5),
        metalMat
      );
      blade.scale.set(1.0, 1.15, 0.16);
      blade.position.set(0.2, -0.78, 0);
      blade.rotation.z = Math.PI * 0.5;
      const backSpike = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.18, 5), metalMat);
      backSpike.rotation.z = Math.PI * 0.5;
      backSpike.position.set(-0.1, -0.78, 0);
      g.add(shaft, collarRing, blade, backSpike);
      break;
    }
    case 'greatsword':
    case 'scimitar':
    case 'twin_blades':
    case 'khopesh': {
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.28, 7), woodMat);
      hilt.position.y = -0.05;
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.07), accentMat);
      guard.position.y = -0.18;
      const len = type === 'greatsword' ? 1.25 : type === 'khopesh' ? 0.85 : 0.92;
      const blade = new THREE.Mesh(
        new THREE.ConeGeometry(type === 'greatsword' ? 0.095 : 0.072, len, 4),
        metalMat
      );
      blade.scale.set(0.32, 1, 1);
      blade.rotation.x = Math.PI;
      if (type === 'scimitar' || type === 'khopesh') blade.rotation.z = 0.22;
      blade.position.y = -0.18 - len * 0.5;
      g.add(hilt, guard, blade);
      if (type === 'khopesh') {
        const hook = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.026, 6, 10, Math.PI * 1.1), metalMat);
        hook.position.set(0.09, -0.68, 0);
        hook.rotation.y = Math.PI * 0.5;
        g.add(hook);
      }
      break;
    }
    case 'spear':
    case 'trident': {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 1.95, 7), woodMat);
      shaft.position.y = -0.45;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.36, 5), metalMat);
      tip.rotation.x = Math.PI;
      tip.position.y = -1.52;
      g.add(shaft, tip);
      if (type === 'trident') {
        for (const s of [-1, 1]) {
          const prong = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.28, 5), accentMat);
          prong.rotation.set(Math.PI, 0, s * 0.16);
          prong.position.set(s * 0.13, -1.42, 0);
          g.add(prong);
        }
      }
      break;
    }
    case 'scythe': {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.85, 7), woodMat);
      shaft.position.y = -0.42;
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.038, 5, 12, Math.PI * 0.72), metalMat);
      arc.position.set(0, -1.25, 0.3);
      arc.rotation.set(0, Math.PI * 0.5, -Math.PI * 0.18);
      g.add(shaft, arc);
      break;
    }
    case 'staff': {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 1.82, 7), woodMat);
      shaft.position.y = -0.35;
      const cradle = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.024, 6, 12), metalMat);
      cradle.position.y = -1.32;
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 1), accentMat);
      orb.position.y = -1.32;
      g.add(shaft, cradle, orb);
      break;
    }
    case 'crossbow': {
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 0.72), woodMat);
      stock.position.set(0, -0.1, 0.26);
      const limbs = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.028, 6, 12, Math.PI * 0.9), metalMat);
      limbs.rotation.x = Math.PI * 0.5;
      limbs.position.set(0, -0.09, 0.38);
      const bolt = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.45, 5), accentMat);
      bolt.rotation.x = Math.PI * 0.5;
      bolt.position.set(0, -0.05, 0.5);
      g.add(stock, limbs, bolt);
      break;
    }
    case 'hammer': {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.044, 1.48, 8), woodMat);
      shaft.position.y = -0.32;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 0.28), metalMat);
      head.position.y = -0.92;
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.3), accentMat);
      band.position.y = -0.92;
      g.add(shaft, head, band);
      break;
    }
    case 'scales': {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 1.55, 7), metalMat);
      pole.position.y = -0.38;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.04, 0.04), accentMat);
      beam.position.y = -1.12;
      for (const s of [-1, 1]) {
        const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.08, 0.06, 10), accentMat);
        pan.position.set(s * 0.31, -1.36, 0);
        const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.24, 4), metalMat);
        chain.position.set(s * 0.31, -1.24, 0);
        g.add(pan, chain);
      }
      g.add(pole, beam);
      break;
    }
    case 'shield_sword': {
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.24, 6), woodMat);
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.88, 4), metalMat);
      blade.scale.set(0.32, 1, 1);
      blade.rotation.x = Math.PI;
      blade.position.y = -0.56;
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.06), accentMat);
      guard.position.y = -0.14;
      g.add(hilt, guard, blade);
      break;
    }
  }
  return g;
}

function attachPairWings(
  torso: THREE.Group,
  style: NonNullable<MonsterResculptSpec['wings']>,
  bodyMat: THREE.Material,
  boneMat: THREE.Material,
  accentMat: THREE.Material,
  y: number,
  z: number,
  span = 1.45,
  height = 1.05
): [THREE.Group, THREE.Group] | undefined {
  if (style === 'none' || style === 'elytra') return undefined;
  const pair: [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()];
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    const wg = pair[i];
    wg.position.set(s * 0.32, y, z);
    if (style === 'feather') {
      for (let f = 0; f < 5; f++) {
        const feather = new THREE.Mesh(
          new THREE.ConeGeometry(0.11, span * (0.78 - f * 0.08), 5),
          f === 0 ? boneMat : bodyMat
        );
        feather.scale.set(0.32, 1, 1);
        feather.rotation.z = -s * (0.65 + f * 0.18);
        feather.rotation.x = -0.18;
        feather.position.set(s * (0.28 + f * 0.16), 0.12 - f * 0.12, -0.05 * f);
        wg.add(feather);
      }
    } else {
      const memMat =
        style === 'spectral'
          ? makeMat(0x5eead4, 0.35, 0.1, { emissive: 0x0f766e, emissiveIntensity: 0.75, transparent: true, opacity: 0.68, side: THREE.DoubleSide })
          : style === 'ice'
          ? makeMat(0xbae6fd, 0.18, 0.18, { emissive: 0x0284c7, emissiveIntensity: 0.55, transparent: true, opacity: 0.8, side: THREE.DoubleSide })
          : style === 'ember'
          ? makeMat(0x7c2d12, 0.45, 0.12, { emissive: 0xea580c, emissiveIntensity: 0.5, side: THREE.DoubleSide })
          : bodyMat;
      const mem = new THREE.Mesh(createBatWingMembraneGeo(span, height, s), memMat);
      mem.rotation.y = s * -0.16;
      wg.add(mem);
      // Articulated bone wing finger struts
      for (let fi = 0; fi < 3; fi++) {
        const strut = new THREE.Mesh(
          createTaperedTubeGeo(
            [
              [0, 0.18, 0.02],
              [s * span * (0.4 + fi * 0.12), 0.48 - fi * 0.14, 0.04],
              [s * span * (0.85 - fi * 0.12), 0.06 - fi * 0.24, -0.04],
            ],
            0.036,
            0.014,
            5,
            5
          ),
          fi === 0 ? accentMat : boneMat
        );
        wg.add(strut);
      }
    }
    torso.add(wg);
  }
  return pair;
}

function buildCanine(spec: MonsterResculptSpec, body: THREE.Group, detail: 1 | 2 | 3): ResculptedRigParts {
  const seg = detail >= 3 ? 12 : detail === 2 ? 9 : 7;
  const furMat = makeMat(spec.primary, spec.roughness ?? 0.82, spec.metalness ?? 0.04);
  const maneMat = makeMat(spec.secondary, 0.72, 0.06);
  const bellyMat = makeMat(spec.belly ?? spec.secondary, 0.86, 0.02);
  const accentMat = makeGlow(spec.accent, spec.emissiveVeins ? 1.55 : 0.85);
  const eyeMat = makeGlow(spec.eye, 2.2);
  const darkNose = makeMat(0x14171f, 0.24, 0.12);
  const fangMat = makeMat(0xf4efe1, 0.28, 0.08);
  const hitMaterials = [furMat, maneMat];

  const sx = spec.scaleX ?? 1;
  const sy = spec.scaleY ?? 1;
  const sz = spec.scaleZ ?? 1;

  const torso = new THREE.Group();
  torso.position.y = 0.72 * sy;
  body.add(torso);

  // Muscular S-curved arched spine & deep ribcage tapering to narrow waist & haunches
  const bodyMesh = new THREE.Mesh(
    createOrganicLoftGeo(
      [
        { pos: [0, -0.02, -0.66 * sz], rx: 0.21 * sx, rz: 0.2 * sy },
        { pos: [0, 0.04, -0.34 * sz], rx: 0.26 * sx, rz: 0.24 * sy },
        { pos: [0, 0.0, 0.0], rx: 0.22 * sx, rz: 0.22 * sy },
        { pos: [0, 0.09, 0.36 * sz], rx: 0.32 * sx, rz: 0.34 * sy },
        { pos: [0, 0.16, 0.62 * sz], rx: 0.25 * sx, rz: 0.26 * sy },
      ],
      seg,
      'z'
    ),
    furMat
  );
  bodyMesh.castShadow = true;
  torso.add(bodyMesh);

  // Soft pale chest & underbelly contour
  const bellyMesh = new THREE.Mesh(new THREE.SphereGeometry(0.24 * sx, seg, 8), bellyMat);
  bellyMesh.scale.set(0.88, 0.76, 2.05 * sz);
  bellyMesh.position.set(0, -0.1 * sy, 0.04 * sz);
  torso.add(bellyMesh);

  // Layered spiky chest ruff / shoulder mane (sculpted conical fur tufts, zero boxes!)
  const ruffCount = spec.id === 'frost_wolf' || spec.id === 'abyssal_fiend' ? 9 : 7;
  for (let i = 0; i < ruffCount; i++) {
    const a = -1.15 + (i / (ruffCount - 1)) * 2.3;
    const tuft = new THREE.Mesh(
      new THREE.ConeGeometry(0.11 * sx, 0.38 * sy, 6),
      i % 2 === 0 ? maneMat : furMat
    );
    tuft.position.set(Math.sin(a) * 0.29 * sx, 0.2 * sy + Math.cos(a) * 0.1 * sy, 0.44 * sz);
    tuft.rotation.set(-0.58, 0, -a * 0.55);
    torso.add(tuft);
  }

  // Spine shards / dorsal ridge / glowing magma ribs per species
  if (spec.backSpikes || spec.id === 'frost_wolf' || spec.id === 'shadow_wolf' || spec.id === 'sunback_hyena' || spec.id === 'abyssal_fiend') {
    const spikeMat =
      spec.id === 'frost_wolf'
        ? makeMat(0xbae6fd, 0.16, 0.18, { emissive: 0x0284c7, emissiveIntensity: 0.72, transparent: true, opacity: 0.88 })
        : spec.id === 'abyssal_fiend'
        ? accentMat
        : maneMat;
    const cnt = spec.id === 'sunback_hyena' ? 6 : 5;
    for (let i = 0; i < cnt; i++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.068 * sx, (0.28 + (i % 2) * 0.1) * sy, 5), spikeMat);
      sp.position.set(0, 0.34 * sy - i * 0.025, 0.38 * sz - i * 0.22 * sz);
      sp.rotation.x = -0.58;
      torso.add(sp);
    }
  }
  if (spec.id === 'abyssal_fiend') {
    for (const s of [-1, 1]) {
      for (let r = 0; r < 3; r++) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.03), accentMat);
        rib.position.set(s * 0.25 * sx, 0.06, 0.12 - r * 0.16);
        rib.rotation.z = s * 0.26;
        torso.add(rib);
      }
    }
  }

  // Sculpted predatory wolf/jackal/hyena head with angled muzzle, lower jaw, ears & fangs
  const head = new THREE.Group();
  head.position.set(0, 0.26 * sy, 0.68 * sz);
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.24 * sx, seg, 9), furMat);
  cranium.scale.set(0.95, 0.86, 1.12);
  cranium.castShadow = true;
  const muzzle = new THREE.Mesh(
    createOrganicLoftGeo(
      [
        { pos: [0, -0.02, 0.06], rx: 0.14 * sx, rz: 0.12 * sy },
        { pos: [0, -0.03, 0.26], rx: 0.1 * sx, rz: 0.09 * sy },
        { pos: [0, -0.04, 0.42], rx: 0.062 * sx, rz: 0.056 * sy },
      ],
      seg,
      'z'
    ),
    maneMat
  );
  const lowerJaw = new THREE.Mesh(
    new THREE.ConeGeometry(0.08 * sx, 0.34, 6),
    bellyMat
  );
  lowerJaw.rotation.x = Math.PI * 0.56;
  lowerJaw.position.set(0, -0.11, 0.22);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.048 * sx, 8, 6), darkNose);
  nose.scale.set(1.2, 0.8, 0.9);
  nose.position.set(0, -0.015, 0.43);
  head.add(cranium, muzzle, lowerJaw, nose);

  // Ears / horns / sphinx nemes
  const earHeight = spec.id === 'desert_jackal' ? 0.46 : spec.id === 'sunback_hyena' ? 0.24 : 0.32;
  const socketMat = makeMat(0x111522, 0.85, 0.08);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.072 * sx, earHeight * sy, 5), furMat);
    ear.position.set(s * 0.14 * sx, 0.22 * sy, -0.02);
    ear.rotation.set(0.18, 0, -s * 0.22);
    const brow = new THREE.Mesh(new THREE.SphereGeometry(0.056 * sx, 7, 5), maneMat);
    brow.scale.set(1.3, 0.5, 1.0);
    brow.position.set(s * 0.11, 0.08, 0.16);
    brow.rotation.z = -s * 0.28;
    const eyeSocket = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 6), socketMat);
    eyeSocket.scale.set(1.1, 0.85, 0.75);
    eyeSocket.position.set(s * 0.11, 0.048, 0.18);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), eyeMat);
    eye.position.set(s * 0.11, 0.048, 0.198);
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.1, 5), fangMat);
    fang.rotation.x = Math.PI;
    fang.position.set(s * 0.055, -0.085, 0.34);
    head.add(ear, brow, eyeSocket, eye, fang);

    if (spec.id === 'abyssal_fiend') {
      const horn = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [s * 0.12, 0.16, 0.0],
            [s * 0.28, 0.34, -0.14],
            [s * 0.22, 0.52, -0.28],
          ],
          0.055,
          0.015,
          5,
          5
        ),
        darkNose
      );
      head.add(horn);
    }
  }
  if (spec.headgear === 'nemes' || spec.id === 'sphinx_guardian_elite') {
    const nemes = new THREE.Mesh(createCurvedCapeGeo(0.54, 0.68, 0.48, 0.05, 6, 4), makeMat(0xd97706, 0.32, 0.72));
    nemes.position.set(0, 0.02, -0.06);
    const crownBand = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.032, 6, 14), accentMat);
    crownBand.rotation.x = Math.PI * 0.5;
    crownBand.position.y = 0.12;
    head.add(nemes, crownBand);
  }
  torso.add(head);

  // 4 gracefully articulated tapered legs + paws grounded cleanly at y = 0
  const makeLeg = (x: number, z: number, front: boolean) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.0, z);
    const tube = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0, 0.08, 0],
          [0, -0.34 * sy, front ? 0.05 : -0.1],
          [0, -0.68 * sy, 0.03],
        ],
        front ? 0.115 * sx : 0.135 * sx,
        0.068 * sx,
        6,
        7
      ),
      furMat
    );
    tube.castShadow = true;
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.082 * sx, 8, 6), maneMat);
    paw.scale.set(0.95, 0.52, 1.32);
    paw.position.set(0, -0.69 * sy, 0.07);
    leg.add(tube, paw);
    return leg;
  };
  const leftLeg = makeLeg(-0.21 * sx, 0.4 * sz, true);
  const rightLeg = makeLeg(0.21 * sx, 0.4 * sz, true);
  const backL = makeLeg(-0.2 * sx, -0.44 * sz, false);
  const backR = makeLeg(0.2 * sx, -0.44 * sz, false);
  torso.add(leftLeg, rightLeg, backL, backR);

  // Lush sweeping S-curved tail
  const tail = new THREE.Group();
  tail.position.set(0, 0.1 * sy, -0.66 * sz);
  const tailGeo = createTaperedTubeGeo(
    [
      [0, 0, 0],
      [0, 0.14 * sy, -0.34 * sz],
      [0, 0.32 * sy, -0.62 * sz],
    ],
    spec.tailStyle === 'whip' ? 0.055 : 0.13,
    spec.tailStyle === 'whip' ? 0.018 : 0.045,
    7,
    7
  );
  tail.add(new THREE.Mesh(tailGeo, spec.id === 'frost_wolf' ? maneMat : furMat));
  torso.add(tail);

  const wings =
    spec.wings && spec.wings !== 'none'
      ? attachPairWings(torso, spec.wings, maneMat, darkNose, accentMat, 0.25 * sy, 0.16 * sz, 1.32, 0.92)
      : undefined;

  return { torso, head, leftLeg, rightLeg, wings, tail, hitMaterials };
}

function buildArachnid(spec: MonsterResculptSpec, body: THREE.Group, detail: 1 | 2 | 3): ResculptedRigParts {
  const seg = detail >= 3 ? 12 : detail === 2 ? 9 : 7;
  const isScorpion = spec.id.includes('scorpion');
  const isScarab = spec.id.includes('scarab') || spec.id.includes('beetle');
  const shellMat = makeMat(spec.primary, spec.roughness ?? 0.34, spec.metalness ?? 0.28);
  const trimMat = makeMat(spec.secondary, 0.42, 0.22);
  const accentMat = makeGlow(spec.accent, 1.65);
  const eyeMat = makeGlow(spec.eye, 2.3);
  const hitMaterials = [shellMat, trimMat];

  const sx = spec.scaleX ?? 1;
  const sy = spec.scaleY ?? 1;
  const sz = spec.scaleZ ?? 1;

  const torso = new THREE.Group();
  torso.position.y = (isScarab ? 0.36 : 0.56) * sy;
  body.add(torso);

  // Bulbous sculpted segmented abdomen + armored carapace
  const abdomen = new THREE.Mesh(
    new THREE.SphereGeometry((isScarab ? 0.44 : 0.5) * sx, seg, 10),
    shellMat
  );
  abdomen.scale.set(isScarab ? 0.92 : 0.88, isScarab ? 0.62 : 0.78, isScarab ? 1.28 : 1.18 * sz);
  abdomen.position.set(0, 0.08 * sy, isScarab ? -0.1 * sz : -0.46 * sz);
  abdomen.castShadow = true;
  torso.add(abdomen);

  if (isScarab) {
    // Glossy split wing-elytra seam + glowing scarab crest
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.28 * sy, 1.05 * sz), accentMat);
    seam.position.set(0, 0.24 * sy, -0.1 * sz);
    torso.add(seam);
  } else {
    // Dorsal glowing markings on abdomen
    for (let i = 0; i < 3; i++) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.32 * sx * (1 - i * 0.14), 0.036, 5, 12), i === 0 ? accentMat : trimMat);
      band.position.set(0, 0.12 * sy, -0.26 * sz - i * 0.22 * sz);
      band.scale.set(1, 0.72, 1);
      torso.add(band);
    }
  }

  const head = new THREE.Group();
  head.position.set(0, 0.04, 0.36 * sz);
  const cephalo = new THREE.Mesh(new THREE.SphereGeometry(0.28 * sx, seg, 8), trimMat);
  cephalo.scale.set(1.08, 0.74, 1.0);
  head.add(cephalo);

  // Cluster eyes / scarab horn / scorpion pincers
  const eyeCount = isScarab ? 2 : 4;
  for (let i = 0; i < eyeCount; i++) {
    const xOff = eyeCount === 2 ? (i === 0 ? -0.13 : 0.13) : -0.15 + i * 0.1;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(eyeCount === 2 ? 0.045 : 0.036, 7, 6), eyeMat);
    eye.position.set(xOff, 0.09, 0.24);
    head.add(eye);
  }
  if (isScarab) {
    const horn = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0, 0.05, 0.22],
          [0, 0.22, 0.44],
          [0, 0.42, 0.4],
        ],
        0.058,
        0.016,
        6,
        6
      ),
      accentMat
    );
    head.add(horn);
  }
  for (const s of [-1, 1]) {
    if (isScorpion) {
      const clawArm = new THREE.Group();
      clawArm.position.set(s * 0.24 * sx, 0.0, 0.16);
      const armSeg = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [s * 0.28, 0.02, 0.28],
            [s * 0.2, 0.06, 0.62],
          ],
          0.075,
          0.065,
          6,
          6
        ),
        trimMat
      );
      const pincerA = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 6), shellMat);
      pincerA.rotation.set(Math.PI * 0.48, 0, s * 0.35);
      pincerA.position.set(s * 0.24, 0.06, 0.72);
      const pincerB = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 5), accentMat);
      pincerB.rotation.set(Math.PI * 0.48, 0, -s * 0.32);
      pincerB.position.set(s * 0.14, 0.06, 0.72);
      clawArm.add(armSeg, pincerA, pincerB);
      head.add(clawArm);
    } else {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.18, 5), accentMat);
      fang.rotation.set(Math.PI * 0.78, 0, -s * 0.25);
      fang.position.set(s * 0.1, -0.09, 0.26);
      head.add(fang);
    }
  }
  torso.add(head);

  // Sculpted abdominal spinnerets on spiders/scorpions
  if (!isScarab && !isScorpion) {
    for (const s of [-1, 1]) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.055 * sx, 0.22 * sy, 7), trimMat);
      sp.rotation.x = -Math.PI * 0.42;
      sp.position.set(s * 0.1 * sx, 0.02 * sy, -0.96 * sz);
      torso.add(sp);
    }
  }

  // Gracefully curved, radially fanned 3-segment tapered arthropod legs
  const legPairs = isScarab ? 3 : 4;
  const kneeZ4 = [0.56, 0.22, -0.18, -0.56];
  const tipZ4 = [0.96, 0.36, -0.28, -0.92];
  const kneeZ3 = [0.44, 0.0, -0.44];
  const tipZ3 = [0.76, 0.0, -0.74];
  let leftLeg: THREE.Group | undefined;
  let rightLeg: THREE.Group | undefined;
  for (const s of [-1, 1]) {
    const legGrp = new THREE.Group();
    for (let li = 0; li < legPairs; li++) {
      const zRoot = 0.22 - (li / Math.max(1, legPairs - 1)) * 0.56;
      const spread = isScarab ? 0.62 : 1.04;
      const kneeY = isScarab ? 0.14 : 0.56;
      const kz = isScarab ? kneeZ3[li] : kneeZ4[li];
      const tz = isScarab ? tipZ3[li] : tipZ4[li];
      const legGeo = createTaperedTubeGeo(
        [
          [s * 0.18 * sx, 0, zRoot],
          [s * spread * 0.62 * sx, kneeY * sy, kz * sz],
          [s * spread * sx, (isScarab ? -0.34 : -0.54) * sy, tz * sz],
        ],
        (isScarab ? 0.056 : 0.068) * sx,
        0.02 * sx,
        9,
        8
      );
      const lm = new THREE.Mesh(legGeo, li % 2 === 0 ? trimMat : shellMat);
      lm.castShadow = true;
      legGrp.add(lm);
    }
    torso.add(legGrp);
    if (s === -1) leftLeg = legGrp;
    else rightLeg = legGrp;
  }

  let tail: THREE.Group | undefined;
  if (isScorpion) {
    tail = new THREE.Group();
    tail.position.set(0, 0.16 * sy, -0.78 * sz);
    const tailArc = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0, 0, 0],
          [0, 0.42 * sy, -0.28 * sz],
          [0, 0.88 * sy, -0.06 * sz],
          [0, 1.06 * sy, 0.34 * sz],
        ],
        0.13 * sx,
        0.048 * sx,
        8,
        7
      ),
      trimMat
    );
    const stinger = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.26, 6), accentMat);
    stinger.position.set(0, 1.02 * sy, 0.48 * sz);
    stinger.rotation.x = Math.PI * 0.68;
    tail.add(tailArc, stinger);
    torso.add(tail);
  }

  return { torso, head, leftLeg, rightLeg, tail, hitMaterials };
}

function buildSlime(spec: MonsterResculptSpec, body: THREE.Group, detail: 1 | 2 | 3): ResculptedRigParts {
  const seg = detail >= 3 ? 16 : 12;
  const gelMat = makeMat(spec.primary, 0.12, 0.06, { transparent: true, opacity: 0.82 });
  const rimMat = makeMat(spec.secondary, 0.28, 0.04);
  const coreMat = makeGlow(spec.accent, 1.8);
  const eyeMat = makeGlow(spec.eye, 2.2);
  const pupilMat = makeMat(0x0a1410, 0.08, 0.1);
  const hitMaterials = [gelMat];

  const sx = spec.scaleX ?? 1;
  const sy = spec.scaleY ?? 1;

  const torso = new THREE.Group();
  torso.position.y = 0.06;
  body.add(torso);

  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.68 * sx, 0.86 * sx, 0.16, seg), rimMat);
  skirt.position.y = 0.08;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.64 * sx, seg, 12, 0, Math.PI * 2, 0, Math.PI * 0.68), gelMat);
  dome.scale.set(1.06, 1.08 * sy, 1.04);
  dome.position.y = 0.2;
  dome.castShadow = true;
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 1), coreMat);
  core.position.set(0, 0.42 * sy, -0.02);
  torso.add(skirt, dome, core);

  // Floating slime bubbles + creeping pseudopods
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.16 + (i % 2) * 0.06, 8, 6), gelMat);
    lobe.scale.set(1.2, 0.55, 1.3);
    lobe.position.set(Math.cos(a) * 0.58 * sx, 0.14, Math.sin(a) * 0.58 * sx);
    const bub = new THREE.Mesh(new THREE.SphereGeometry(0.06 + (i % 3) * 0.025, 7, 6), coreMat);
    bub.position.set(Math.cos(a + 0.4) * 0.34 * sx, 0.56 * sy + (i % 2) * 0.16, Math.sin(a + 0.4) * 0.34 * sx);
    torso.add(lobe, bub);
  }

  const head = new THREE.Group();
  head.position.set(0, 0.44 * sy, 0.54 * sx);
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.088, 9, 7), eyeMat);
    e.position.set(s * 0.2, 0.06, 0.06);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.044, 7, 6), pupilMat);
    p.position.set(s * 0.2, 0.06, 0.13);
    head.add(e, p);
  }
  torso.add(head);

  return { torso, head, hitMaterials };
}

function buildBrute(spec: MonsterResculptSpec, body: THREE.Group, detail: 1 | 2 | 3): ResculptedRigParts {
  const seg = detail >= 3 ? 12 : detail === 2 ? 9 : 7;
  const skinMat = makeMat(spec.primary, spec.roughness ?? 0.78, spec.metalness ?? 0.06);
  const armorMat = makeMat(spec.armor ?? spec.secondary, spec.armorRoughness ?? 0.46, spec.armorMetalness ?? 0.58);
  const hideMat = makeMat(spec.secondary, 0.88, 0.04);
  const accentMat = makeGlow(spec.accent, 1.35);
  const eyeMat = makeGlow(spec.eye, 2.2);
  const woodMat = makeMat(0x523421, 0.86, 0.05);
  const tuskMat = makeMat(0xefe6cf, 0.32, 0.06);
  const hitMaterials = [skinMat, armorMat];

  const sx = spec.scaleX ?? 1;
  const sy = spec.scaleY ?? 1;
  const sz = spec.scaleZ ?? 1;

  const makeLeg = (x: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0.86 * sy, 0);
    const limb = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0, 0.02, 0],
          [0, -0.42 * sy, 0.04],
          [0, -0.78 * sy, 0],
        ],
        0.19 * sx,
        0.13 * sx,
        6,
        seg
      ),
      skinMat
    );
    limb.castShadow = true;
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.14 * sx, 8, 6), armorMat);
    knee.scale.set(1.05, 0.9, 1.15);
    knee.position.set(0, -0.4 * sy, 0.08);
    const boot = new THREE.Mesh(new THREE.SphereGeometry(0.175 * sx, 9, 7), armorMat);
    boot.scale.set(0.95, 0.62, 1.38);
    boot.position.set(0, -0.78 * sy, 0.08);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.145 * sx, 0.036, 6, 12), hideMat);
    cuff.rotation.x = Math.PI * 0.5;
    cuff.position.set(0, -0.64 * sy, 0.02);
    g.add(limb, knee, cuff, boot);
    return g;
  };
  const leftLeg = makeLeg(-0.26 * sx);
  const rightLeg = makeLeg(0.26 * sx);
  body.add(leftLeg, rightLeg);

  const torso = new THREE.Group();
  torso.position.y = 0.84 * sy;
  body.add(torso);

  const chest = new THREE.Mesh(
    createOrganicLoftGeo(
      [
        { pos: [0, 0, 0], rx: 0.34 * sx, rz: 0.25 * sz },
        { pos: [0, 0.36 * sy, 0.03], rx: 0.48 * sx, rz: 0.32 * sz },
        { pos: [0, 0.72 * sy, 0.06], rx: 0.56 * sx, rz: 0.36 * sz },
        { pos: [0, 0.9 * sy, 0.02], rx: 0.36 * sx, rz: 0.24 * sz },
      ],
      seg
    ),
    skinMat
  );
  chest.castShadow = true;
  torso.add(chest);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.36 * sx, 0.075, 7, 16), armorMat);
  belt.rotation.x = Math.PI * 0.5;
  belt.position.y = 0.12 * sy;
  const buckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.11 * sx, 1), accentMat);
  buckle.position.set(0, 0.12 * sy, 0.36 * sz);
  const harness = new THREE.Mesh(new THREE.TorusGeometry(0.45 * sx, 0.048, 6, 14), hideMat);
  harness.position.set(0, 0.48 * sy, 0.03);
  harness.rotation.set(0.16, 0.08, 0.72);
  const harnessB = new THREE.Mesh(new THREE.TorusGeometry(0.45 * sx, 0.048, 6, 14), hideMat);
  harnessB.position.set(0, 0.48 * sy, 0.03);
  harnessB.rotation.set(0.16, -0.08, -0.72);
  const loin = new THREE.Mesh(createCurvedCapeGeo(0.28 * sx, 0.34 * sx, 0.48 * sy, 0.025, 5, 4), hideMat);
  loin.position.set(0, 0.12 * sy, 0.28 * sz);
  loin.rotation.y = Math.PI;
  torso.add(belt, buckle, harness, harnessB, loin);

  // Broad layered flanged pauldrons
  for (const s of [-1, 1]) {
    const pld = new THREE.Mesh(new THREE.SphereGeometry(0.25 * sx, seg, 7, 0, Math.PI * 2, 0, Math.PI * 0.62), armorMat);
    pld.scale.set(1.12, 0.86, 1.16);
    pld.position.set(s * 0.56 * sx, 0.77 * sy, 0.02);
    pld.rotation.z = -s * 0.46;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.23 * sx, 0.032, 6, 12), accentMat);
    rim.rotation.x = Math.PI * 0.5;
    rim.position.set(s * 0.58 * sx, 0.71 * sy, 0.02);
    rim.rotation.y = -s * 0.46;
    torso.add(pld, rim);
    if (spec.backSpikes || spec.isBoss || spec.id.includes('orc')) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.062 * sx, 0.32 * sy, 6), tuskMat);
      sp.position.set(s * 0.64 * sx, 0.96 * sy, 0);
      sp.rotation.z = -s * 0.52;
      torso.add(sp);
    }
  }

  const head = new THREE.Group();
  head.position.set(0, 0.96 * sy, 0.08 * sz);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.27 * sx, seg, 9), skinMat);
  skull.scale.set(1.02, 0.96, 1.06);
  skull.castShadow = true;
  const brow = new THREE.Mesh(new THREE.SphereGeometry(0.18 * sx, 9, 6), skinMat);
  brow.scale.set(1.38, 0.42, 0.9);
  brow.position.set(0, 0.11 * sy, 0.16 * sz);
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.18 * sx, 9, 6), skinMat);
  jaw.scale.set(1.12, 0.62, 1.05);
  jaw.position.set(0, -0.12 * sy, 0.12 * sz);
  head.add(skull, brow, jaw);

  if (spec.id.includes('minotaur')) {
    // Bovine snout + brass nose ring
    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.14 * sx, 9, 7), hideMat);
    snout.scale.set(1.15, 0.85, 1.25);
    snout.position.set(0, -0.04 * sy, 0.27 * sz);
    const noseRing = new THREE.Mesh(new THREE.TorusGeometry(0.068 * sx, 0.015, 6, 12), armorMat);
    noseRing.position.set(0, -0.095 * sy, 0.36 * sz);
    head.add(snout, noseRing);
  }

  const eyeSocketMat = makeMat(0x111118, 0.85, 0.1);
  if (spec.headgear === 'cyclops') {
    const bigSocket = new THREE.Mesh(new THREE.SphereGeometry(0.11 * sx, 10, 8), eyeSocketMat);
    bigSocket.scale.set(1.15, 0.85, 0.65);
    bigSocket.position.set(0, 0.045 * sy, 0.23 * sz);
    const bigEye = new THREE.Mesh(new THREE.SphereGeometry(0.088 * sx, 10, 8), eyeMat);
    bigEye.position.set(0, 0.045 * sy, 0.255 * sz);
    head.add(bigSocket, bigEye);
  } else {
    for (const s of [-1, 1]) {
      const socket = new THREE.Mesh(new THREE.SphereGeometry(0.056 * sx, 7, 6), eyeSocketMat);
      socket.scale.set(1.1, 0.8, 0.65);
      socket.position.set(s * 0.11 * sx, 0.05 * sy, 0.22 * sz);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.042 * sx, 7, 6), eyeMat);
      eye.position.set(s * 0.11 * sx, 0.05 * sy, 0.245 * sz);
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.036 * sx, 0.18 * sy, 5), tuskMat);
      tusk.position.set(s * 0.11 * sx, -0.09 * sy, 0.25 * sz);
      tusk.rotation.set(0.32, 0, -s * 0.18);
      head.add(socket, eye, tusk);
    }
  }
  if (spec.headgear === 'bull_horns' || spec.headgear === 'horns') {
    for (const s of [-1, 1]) {
      const h = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [s * 0.16 * sx, 0.16 * sy, 0.02],
            [s * 0.36 * sx, 0.28 * sy, 0.08],
            [s * 0.42 * sx, 0.52 * sy, 0.18],
          ],
          0.075 * sx,
          0.018 * sx,
          6,
          6
        ),
        tuskMat
      );
      head.add(h);
    }
  } else if (spec.id.includes('goblin')) {
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.08 * sx, 0.36 * sx, 5), skinMat);
      ear.position.set(s * 0.36 * sx, 0.06 * sy, 0);
      ear.rotation.z = -s * 1.18;
      head.add(ear);
    }
  }
  if (spec.headgear === 'helm' || spec.headgear === 'crown') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.285 * sx, seg, 7, 0, Math.PI * 2, 0, Math.PI * 0.52), armorMat);
    cap.position.y = 0.06 * sy;
    head.add(cap);
    if (spec.headgear === 'crown') {
      for (let i = 0; i < 5; i++) {
        const a = -0.9 + (i / 4) * 1.8;
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.2, 4), accentMat);
        sp.position.set(Math.sin(a) * 0.22 * sx, 0.32 * sy, Math.cos(a) * 0.16 * sz);
        head.add(sp);
      }
    }
  }
  torso.add(head);

  const makeArm = (x: number, withWeapon: boolean, withShield: boolean) => {
    const arm = new THREE.Group();
    arm.position.set(x, 0.72 * sy, 0);
    const tube = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0, 0, 0],
          [x * 0.18, -0.34 * sy, 0.06],
          [x * 0.14, -0.68 * sy, 0.14],
        ],
        0.155 * sx,
        0.115 * sx,
        6,
        seg
      ),
      skinMat
    );
    tube.castShadow = true;
    const bracer = new THREE.Mesh(new THREE.CylinderGeometry(0.135 * sx, 0.115 * sx, 0.22 * sy, 9), armorMat);
    bracer.position.set(x * 0.15, -0.58 * sy, 0.12);
    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.125 * sx, 8, 7), skinMat);
    fist.position.set(x * 0.14, -0.71 * sy, 0.16);
    arm.add(tube, bracer, fist);
    if (withWeapon) {
      const wType = spec.weapon ?? 'greatclub';
      const w = buildWeaponMesh(wType, armorMat, woodMat, accentMat);
      if (w) {
        w.position.set(x * 0.14, -0.7 * sy, 0.18);
        // Heroic upward/forward grip pose so blades and staves stay clear of the floor
        if (wType === 'staff' || wType === 'spear' || wType === 'trident' || wType === 'scythe') {
          w.rotation.x = -2.82;
          w.rotation.z = 0.08;
        } else if (wType === 'crossbow') {
          w.rotation.x = 0;
        } else {
          w.rotation.x = -2.18;
          w.rotation.z = -0.18;
        }
        arm.add(w);
      }
    }
    if (withShield) {
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.38 * sx, 0.34 * sx, 0.06, 10), armorMat);
      sh.rotation.z = Math.PI * 0.5;
      sh.position.set(-0.2, -0.54 * sy, 0.18);
      const boss = new THREE.Mesh(new THREE.SphereGeometry(0.11 * sx, 8, 6), accentMat);
      boss.scale.set(0.45, 1, 1);
      boss.position.set(-0.24, -0.54 * sy, 0.18);
      arm.add(sh, boss);
    }
    return arm;
  };
  const leftArm = makeArm(-0.58 * sx, false, Boolean(spec.shield));
  const rightArm = makeArm(0.58 * sx, (spec.weapon ?? 'none') !== 'none', false);
  torso.add(leftArm, rightArm);

  return { torso, head, leftArm, rightArm, leftLeg, rightLeg, hitMaterials };
}

function buildReptileOrKraken(spec: MonsterResculptSpec, body: THREE.Group, detail: 1 | 2 | 3): ResculptedRigParts {
  const seg = detail >= 3 ? 12 : 9;
  const scaleMat = makeMat(spec.primary, spec.roughness ?? 0.36, spec.metalness ?? 0.14);
  const bellyMat = makeMat(spec.secondary, 0.54, 0.08);
  const accentMat = makeGlow(spec.accent, 1.55);
  const eyeMat = makeGlow(spec.eye, 2.2);
  const hitMaterials = [scaleMat, bellyMat];

  const sx = spec.scaleX ?? 1;
  const sy = spec.scaleY ?? 1;
  const sz = spec.scaleZ ?? 1;

  const torso = new THREE.Group();
  body.add(torso);

  if (spec.archetype === 'kraken') {
    torso.position.y = 0.72 * sy;
    const mantle = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0, 0], rx: 0.42 * sx, rz: 0.42 * sx },
          { pos: [0, 0.45 * sy, -0.05], rx: 0.62 * sx, rz: 0.58 * sx },
          { pos: [0, 1.05 * sy, -0.1], rx: 0.46 * sx, rz: 0.44 * sx },
          { pos: [0, 1.48 * sy, -0.14], rx: 0.12 * sx, rz: 0.12 * sx },
        ],
        seg
      ),
      scaleMat
    );
    mantle.castShadow = true;
    torso.add(mantle);
    const head = new THREE.Group();
    head.position.set(0, 0.25 * sy, 0.48 * sx);
    const socketMat = makeMat(0x0b1628, 0.72, 0.2);
    for (const s of [-1, 1]) {
      const brow = new THREE.Mesh(new THREE.SphereGeometry(0.115, 8, 6), socketMat);
      brow.scale.set(1.25, 0.85, 0.8);
      brow.position.set(s * 0.24 * sx, 0.14, 0.01);
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.082, 9, 7), eyeMat);
      e.position.set(s * 0.24 * sx, 0.12, 0.06);
      head.add(brow, e);
    }
    torso.add(head);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const tipX = Math.cos(a + 0.38) * 1.18 * sx;
      const tipY = 0.08 * sy + (i % 2) * 0.28;
      const tipZ = Math.sin(a + 0.38) * 1.18 * sx;
      const tMesh = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [Math.cos(a) * 0.34 * sx, 0, Math.sin(a) * 0.34 * sx],
            [Math.cos(a) * 0.88 * sx, -0.34 * sy, Math.sin(a) * 0.88 * sx],
            [tipX, tipY, tipZ],
          ],
          0.11 * sx,
          0.026 * sx,
          8,
          6
        ),
        i % 2 === 0 ? scaleMat : bellyMat
      );
      const tipCap = new THREE.Mesh(new THREE.SphereGeometry(0.032 * sx, 6, 5), accentMat);
      tipCap.position.set(tipX, tipY, tipZ);
      torso.add(tMesh, tipCap);
    }
    return { torso, head, hitMaterials };
  }

  // Reptile / Viper / Croc / Marsh / Reef / Sobek
  const isViper = spec.id.includes('viper');
  const rSeg = detail >= 3 ? 16 : 11;
  torso.position.y = (isViper ? 0.24 : 0.42) * sy;
  const bodyGeo = createOrganicLoftGeo(
    isViper
      ? [
          { pos: [0, 0.04, -1.05 * sz], rx: 0.05, rz: 0.05 },
          { pos: [0.18, 0.08, -0.58 * sz], rx: 0.14, rz: 0.12 },
          { pos: [-0.14, 0.16, -0.1 * sz], rx: 0.19, rz: 0.16 },
          { pos: [0.06, 0.42, 0.28 * sz], rx: 0.22, rz: 0.14 },
          { pos: [0, 0.72, 0.46 * sz], rx: 0.16, rz: 0.14 },
        ]
      : [
          { pos: [0, 0.04, -0.82 * sz], rx: 0.18 * sx, rz: 0.16 * sy },
          { pos: [0, 0.07, -0.5 * sz], rx: 0.29 * sx, rz: 0.23 * sy },
          { pos: [0, 0.09, -0.15 * sz], rx: 0.36 * sx, rz: 0.27 * sy },
          { pos: [0, 0.1, 0.22 * sz], rx: 0.35 * sx, rz: 0.26 * sy },
          { pos: [0, 0.09, 0.5 * sz], rx: 0.29 * sx, rz: 0.23 * sy },
          { pos: [0, 0.08, 0.7 * sz], rx: 0.24 * sx, rz: 0.2 * sy },
        ],
    rSeg,
    'z'
  );
  const bMesh = new THREE.Mesh(bodyGeo, scaleMat);
  bMesh.castShadow = true;
  torso.add(bMesh);

  // Dorsal spine crest + paired lateral osteoderm armor rows
  for (let i = 0; i < 7; i++) {
    const zPos = (0.48 - i * 0.19) * sz;
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.064, 0.27 * sy, 6), i % 2 === 0 ? accentMat : bellyMat);
    fin.position.set(0, (isViper ? 0.44 : 0.32) * sy, zPos);
    fin.rotation.x = -0.5;
    torso.add(fin);
    if (!isViper) {
      for (const s of [-1, 1]) {
        const scute = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.17 * sy, 5), bellyMat);
        scute.position.set(s * 0.18 * sx, 0.25 * sy, zPos + 0.02);
        scute.rotation.set(-0.4, 0, -s * 0.36);
        torso.add(scute);
        const flankPlate = new THREE.Mesh(new THREE.OctahedronGeometry(0.068 * sx, 1), i % 2 === 0 ? bellyMat : scaleMat);
        flankPlate.scale.set(1.2, 0.45, 1.35);
        flankPlate.position.set(s * 0.28 * sx, 0.14 * sy, zPos);
        torso.add(flankPlate);
      }
    }
  }

  const head = new THREE.Group();
  head.position.set(0, (isViper ? 0.78 : 0.18) * sy, (isViper ? 0.54 : 0.78) * sz);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.2 * sx, 10, 8), scaleMat);
  skull.scale.set(1.18, 0.74, 1.12);
  head.add(skull);
  const snout = new THREE.Mesh(
    new THREE.ConeGeometry(0.2 * sx, (isViper ? 0.44 : 0.72) * sz, 8),
    scaleMat
  );
  snout.scale.set(1.06, 1.0, 0.56);
  snout.rotation.x = Math.PI * 0.5;
  snout.position.set(0, 0.02, 0.26 * sz);
  head.add(snout);
  const lowerJaw = new THREE.Mesh(
    new THREE.ConeGeometry(0.16 * sx, (isViper ? 0.36 : 0.6) * sz, 7),
    bellyMat
  );
  lowerJaw.scale.set(1.02, 1.0, 0.42);
  lowerJaw.rotation.x = Math.PI * 0.5 + 0.16;
  lowerJaw.position.set(0, -0.07, 0.22 * sz);
  head.add(lowerJaw);
  for (const s of [-1, 1]) {
    const brow = new THREE.Mesh(new THREE.OctahedronGeometry(0.068 * sx, 1), bellyMat);
    brow.scale.set(1.15, 0.6, 1.5);
    brow.position.set(s * 0.14 * sx, 0.12, 0.08);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 7), eyeMat);
    eye.position.set(s * 0.14 * sx, 0.08, 0.1);
    head.add(brow, eye);
    // Serrated upper fangs along jaw edge
    for (let ti = 0; ti < 3; ti++) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.075, 5), accentMat);
      fang.rotation.x = Math.PI;
      fang.position.set(s * (0.11 - ti * 0.022) * sx, -0.03, (0.2 + ti * 0.14) * sz);
      head.add(fang);
    }
  }
  torso.add(head);

  let leftLeg: THREE.Group | undefined;
  let rightLeg: THREE.Group | undefined;
  if (!isViper) {
    for (const s of [-1, 1]) {
      const lg = new THREE.Group();
      for (const lz of [-0.36, 0.34]) {
        const leg = new THREE.Mesh(
          createTaperedTubeGeo(
            [
              [s * 0.26 * sx, 0.0, lz * sz],
              [s * 0.48 * sx, -0.18 * sy, lz * sz + 0.04],
              [s * 0.5 * sx, -0.4 * sy, lz * sz + 0.08],
            ],
            0.105,
            0.058,
            7,
            8
          ),
          bellyMat
        );
        lg.add(leg);
        // Sculpted clawed foot toes
        for (let ci = -1; ci <= 1; ci++) {
          const claw = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.13, 5), accentMat);
          claw.rotation.x = Math.PI * 0.5 + 0.25;
          claw.rotation.z = ci * 0.22;
          claw.position.set(s * 0.5 * sx + ci * 0.045, -0.4 * sy, lz * sz + 0.17);
          lg.add(claw);
        }
      }
      torso.add(lg);
      if (s === -1) leftLeg = lg;
      else rightLeg = lg;
    }
  }

  const tail = new THREE.Group();
  tail.position.set(0, 0.04, -0.82 * sz);
  tail.add(
    new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0, 0, 0],
          [0.08, -0.04, -0.45 * sz],
          [-0.08, 0.02, -0.92 * sz],
        ],
        0.15,
        0.028,
        10,
        8
      ),
      scaleMat
    )
  );
  for (let i = 0; i < 4; i++) {
    const tFin = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.18 * sy, 5), i % 2 === 0 ? accentMat : bellyMat);
    tFin.position.set(i % 2 === 0 ? 0.02 : -0.02, 0.12 * sy, (-0.18 - i * 0.2) * sz);
    tFin.rotation.x = -0.58;
    tail.add(tFin);
  }
  torso.add(tail);

  return { torso, head, leftLeg, rightLeg, tail, hitMaterials };
}

function buildDragonOrBird(spec: MonsterResculptSpec, body: THREE.Group, detail: 1 | 2 | 3): ResculptedRigParts {
  const seg = detail >= 3 ? 12 : 9;
  const scaleMat = makeMat(spec.primary, spec.roughness ?? 0.42, spec.metalness ?? 0.24);
  const bellyMat = makeMat(spec.secondary, 0.62, 0.08);
  const accentMat = makeGlow(spec.accent, 1.5);
  const eyeMat = makeGlow(spec.eye, 2.2);
  const hornMat = makeMat(0x27272a, 0.48, 0.22);
  const hitMaterials = [scaleMat, bellyMat];

  const sx = spec.scaleX ?? 1;
  const sy = spec.scaleY ?? 1;
  const sz = spec.scaleZ ?? 1;
  const numHeads = spec.heads ?? 1;

  const torso = new THREE.Group();
  torso.position.y = (spec.archetype === 'bird' ? 0.95 : 0.92) * sy;
  body.add(torso);

  const chest = new THREE.Mesh(
    createOrganicLoftGeo(
      [
        { pos: [0, -0.08, -0.68 * sz], rx: 0.26 * sx, rz: 0.24 * sy },
        { pos: [0, 0.04, -0.18 * sz], rx: 0.42 * sx, rz: 0.36 * sy },
        { pos: [0, 0.14, 0.36 * sz], rx: 0.46 * sx, rz: 0.4 * sy },
        { pos: [0, 0.22, 0.66 * sz], rx: 0.28 * sx, rz: 0.26 * sy },
      ],
      detail >= 3 ? 14 : seg,
      'z'
    ),
    scaleMat
  );
  chest.castShadow = true;
  torso.add(chest);
  for (let i = 0; i < 4; i++) {
    const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24 * sy, 6), i % 2 === 0 ? accentMat : hornMat);
    dorsal.position.set(0, (0.44 - i * 0.04) * sy, (0.34 - i * 0.26) * sz);
    dorsal.rotation.x = -0.5;
    torso.add(dorsal);
  }

  const head = new THREE.Group();
  head.position.set(0, 0.52 * sy, 0.72 * sz);
  for (let hi = 0; hi < numHeads; hi++) {
    const spread = numHeads === 1 ? 0 : (hi - (numHeads - 1) * 0.5) * 0.56;
    const neck = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [spread * 0.3, 0.18 * sy, 0.48 * sz],
          [spread * 0.78, 0.42 * sy, 0.68 * sz],
          [spread, 0.56 * sy, 0.88 * sz],
        ],
        0.16 * sx,
        0.11 * sx,
        7,
        8
      ),
      scaleMat
    );
    torso.add(neck);
    const skullG = new THREE.Group();
    skullG.position.set(spread, 0.04, 0.16);
    const sk = new THREE.Mesh(new THREE.SphereGeometry(0.19 * sx, 11, 9), scaleMat);
    sk.scale.set(0.95, 0.82, 1.35);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.12 * sx, 0.38 * sz, 7), bellyMat);
    snout.rotation.x = Math.PI * 0.5;
    snout.position.set(0, -0.02, 0.26 * sz);
    const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.095 * sx, 0.3 * sz, 6), hornMat);
    jaw.rotation.x = Math.PI * 0.5 + 0.22;
    jaw.position.set(0, -0.09, 0.2 * sz);
    skullG.add(sk, snout, jaw);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 7), eyeMat);
      eye.position.set(s * 0.11 * sx, 0.05, 0.12);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.32, 6), hornMat);
      horn.position.set(s * 0.11 * sx, 0.18, -0.08);
      horn.rotation.set(-0.7, 0, -s * 0.28);
      skullG.add(eye, horn);
    }
    head.add(skullG);
  }
  torso.add(head);

  const makeLeg = (x: number) => {
    const lg = new THREE.Group();
    const s = x < 0 ? -1 : 1;
    lg.position.set(x, -0.02 * sy, -0.06 * sz);
    lg.add(
      new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [s * 0.16, -0.44 * sy, -0.06],
            [s * 0.18, -0.82 * sy, 0.08],
          ],
          0.15 * sx,
          0.085 * sx,
          7,
          8
        ),
        scaleMat
      )
    );
    for (let ci = -1; ci <= 1; ci++) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.16, 5), hornMat);
      claw.rotation.x = Math.PI * 0.5 + 0.22;
      claw.rotation.z = ci * 0.2;
      claw.position.set(s * 0.18 + ci * 0.055, -0.82 * sy, 0.17);
      lg.add(claw);
    }
    return lg;
  };
  const leftLeg = makeLeg(-0.28 * sx);
  const rightLeg = makeLeg(0.28 * sx);
  torso.add(leftLeg, rightLeg);

  const tail = new THREE.Group();
  tail.position.set(0, -0.08 * sy, -0.68 * sz);
  tail.add(
    new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0, 0, 0],
          [0.08, -0.18 * sy, -0.58 * sz],
          [-0.08, -0.04 * sy, -1.16 * sz],
        ],
        0.18 * sx,
        0.04 * sx,
        7,
        7
      ),
      scaleMat
    )
  );
  const spade = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.3, 4), accentMat);
  spade.rotation.x = -Math.PI * 0.5;
  spade.position.set(-0.08, -0.04 * sy, -1.24 * sz);
  tail.add(spade);
  torso.add(tail);

  const wings = attachPairWings(
    torso,
    spec.wings ?? (spec.archetype === 'bird' ? 'feather' : 'bat'),
    bellyMat,
    hornMat,
    accentMat,
    0.26 * sy,
    0.04,
    (spec.isBoss ? 1.85 : 1.48) * sx,
    (spec.isBoss ? 1.32 : 1.04) * sy
  );

  return { torso, head, leftLeg, rightLeg, wings, tail, hitMaterials };
}

function buildGolem(spec: MonsterResculptSpec, body: THREE.Group, detail: 1 | 2 | 3): ResculptedRigParts {
  const stoneMat = makeMat(spec.primary, spec.roughness ?? 0.62, spec.metalness ?? 0.28);
  const plateMat = makeMat(spec.armor ?? spec.secondary, 0.38, 0.58);
  const coreMat = makeGlow(spec.accent, 2.0);
  const eyeMat = makeGlow(spec.eye, 2.3);
  const hitMaterials = [stoneMat, plateMat];

  const sx = spec.scaleX ?? 1;
  const sy = spec.scaleY ?? 1;
  const sz = spec.scaleZ ?? 1;

  const makePillarLeg = (x: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0.96 * sy, 0);
    const leg = new THREE.Mesh(createSculptedRockGeo(0.28 * sx, detail >= 3 ? 2 : 1, 0.18, 11, [0.95, 1.9, 1.02]), stoneMat);
    leg.position.y = -0.45 * sy;
    leg.castShadow = true;
    const knee = new THREE.Mesh(new THREE.BoxGeometry(0.32 * sx, 0.24 * sy, 0.34 * sz), plateMat);
    knee.position.set(0, -0.46 * sy, 0.08);
    g.add(leg, knee);
    return g;
  };
  const leftLeg = makePillarLeg(-0.34 * sx);
  const rightLeg = makePillarLeg(0.34 * sx);
  body.add(leftLeg, rightLeg);

  const torso = new THREE.Group();
  torso.position.y = 0.96 * sy;
  body.add(torso);

  const chest = new THREE.Mesh(createSculptedRockGeo(0.66 * sx, detail >= 3 ? 2 : 1, 0.2, 23, [1.22, 1.08, 0.86]), stoneMat);
  chest.position.y = 0.56 * sy;
  chest.castShadow = true;
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.2 * sx, 2), coreMat);
  core.position.set(0, 0.56 * sy, 0.44 * sz);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.34 * sx, 0.055, 8, 16), plateMat);
  collar.rotation.x = Math.PI * 0.5;
  collar.position.set(0, 1.02 * sy, 0.04);
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.48 * sx, 0.06, 8, 16), plateMat);
  belt.rotation.x = Math.PI * 0.5;
  belt.position.set(0, 0.08 * sy, 0);
  const buckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.11 * sx, 1), coreMat);
  buckle.position.set(0, 0.08 * sy, 0.48 * sz);
  torso.add(chest, core, collar, belt, buckle);

  // Sculpted angular floating/bolted monolith shoulder pauldrons
  for (const s of [-1, 1]) {
    const sh = new THREE.Mesh(createSculptedRockGeo(0.32 * sx, 1, 0.22, 19 + s, [1.18, 0.95, 1.05]), plateMat);
    sh.position.set(s * 0.78 * sx, 0.88 * sy, 0.02);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.14 * sx, 0.48 * sy, 7), coreMat);
    spire.position.set(s * 0.84 * sx, 1.18 * sy, 0);
    spire.rotation.z = -s * 0.26;
    const rib = new THREE.Mesh(new THREE.OctahedronGeometry(0.085 * sx, 1), plateMat);
    rib.scale.set(1.2, 0.45, 0.55);
    rib.position.set(s * 0.34 * sx, 0.58 * sy, 0.36 * sz);
    torso.add(sh, spire, rib);
  }

  const head = new THREE.Group();
  head.position.set(0, 1.18 * sy, 0.08 * sz);
  const helm = new THREE.Mesh(createSculptedRockGeo(0.3 * sx, 1, 0.16, 31, [0.98, 1.08, 1.0]), plateMat);
  helm.castShadow = true;
  head.add(helm);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.11 * sx, 0.05 * sy, 0.06), eyeMat);
    eye.position.set(s * 0.11 * sx, 0.04, 0.26 * sz);
    head.add(eye);
  }
  if (spec.headgear === 'crown' || spec.headgear === 'ice_crown' || spec.isBoss) {
    for (let i = -1; i <= 1; i++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.065, i === 0 ? 0.36 : 0.26, 6), coreMat);
      sp.position.set(i * 0.16 * sx, 0.34 * sy, 0.02);
      sp.rotation.z = -i * 0.22;
      head.add(sp);
    }
  }
  torso.add(head);

  const makeArm = (x: number, withWeapon: boolean) => {
    const g = new THREE.Group();
    g.position.set(x, 0.82 * sy, 0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * sx, 0.16 * sx, 0.56 * sy, 10), stoneMat);
    upper.position.y = -0.26 * sy;
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.2 * sx, 0.048, 7, 12), coreMat);
    cuff.rotation.x = Math.PI * 0.5;
    cuff.position.y = -0.48 * sy;
    const fist = new THREE.Mesh(createSculptedRockGeo(0.26 * sx, 1, 0.22, 41, [1.05, 1.15, 1.08]), plateMat);
    fist.position.y = -0.68 * sy;
    fist.castShadow = true;
    g.add(upper, cuff, fist);
    for (let ki = -1; ki <= 1; ki++) {
      const knuckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.065 * sx, 1), coreMat);
      knuckle.position.set(ki * 0.1 * sx, -0.78 * sy, 0.2 * sz);
      g.add(knuckle);
    }
    if (withWeapon) {
      const wType = spec.weapon ?? 'hammer';
      const w = buildWeaponMesh(wType, plateMat, stoneMat, coreMat);
      if (w) {
        w.position.set(0, -0.74 * sy, 0.16);
        w.rotation.x = wType === 'staff' || wType === 'scales' ? -2.75 : -2.25;
        g.add(w);
      }
    }
    return g;
  };
  const leftArm = makeArm(-0.84 * sx, false);
  const rightArm = makeArm(0.84 * sx, (spec.weapon ?? 'none') !== 'none');
  torso.add(leftArm, rightArm);

  return { torso, head, leftArm, rightArm, leftLeg, rightLeg, hitMaterials };
}

function buildHumanoid(spec: MonsterResculptSpec, body: THREE.Group, detail: 1 | 2 | 3): ResculptedRigParts {
  const seg = detail >= 3 ? 12 : 9;
  const bodyMat = makeMat(spec.primary, spec.roughness ?? 0.68, spec.metalness ?? 0.18);
  const armorMat = makeMat(spec.armor ?? spec.secondary, spec.armorRoughness ?? 0.36, spec.armorMetalness ?? 0.68);
  const clothMat = makeMat(spec.secondary, 0.88, 0.04, { side: THREE.DoubleSide });
  const accentMat = makeGlow(spec.accent, 1.45);
  const eyeMat = makeGlow(spec.eye, 2.2);
  const woodMat = makeMat(0x523421, 0.84, 0.06);
  const hitMaterials = [bodyMat, armorMat];

  const sx = spec.scaleX ?? 1;
  const sy = spec.scaleY ?? 1;
  const sz = spec.scaleZ ?? 1;

  const makeLeg = (x: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0.9 * sy, 0);
    if (!spec.floating) {
      const leg = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0, -0.44 * sy, 0.02],
            [0, -0.82 * sy, 0],
          ],
          0.14 * sx,
          0.095 * sx,
          6,
          seg
        ),
        bodyMat
      );
      leg.castShadow = true;
      const boot = new THREE.Mesh(new THREE.SphereGeometry(0.135 * sx, 9, 7), armorMat);
      boot.scale.set(0.95, 0.65, 1.42);
      boot.position.set(0, -0.82 * sy, 0.07);
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.115 * sx, 8, 6), armorMat);
      knee.scale.set(1.0, 0.9, 1.15);
      knee.position.set(0, -0.4 * sy, 0.06);
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.112 * sx, 0.028, 6, 12), clothMat);
      cuff.rotation.x = Math.PI * 0.5;
      cuff.position.set(0, -0.66 * sy, 0.02);
      g.add(leg, knee, cuff, boot);
    }
    return g;
  };
  const leftLeg = makeLeg(-0.19 * sx);
  const rightLeg = makeLeg(0.19 * sx);
  body.add(leftLeg, rightLeg);

  const torso = new THREE.Group();
  torso.position.y = (spec.floating ? 1.05 : 0.88) * sy;
  body.add(torso);

  const chestMat = !spec.floating && spec.id !== 'crypt_ghoul' && spec.id !== 'mummy_guardian' && spec.id !== 'mummy_stalker'
    ? makeMat(spec.secondary, 0.78, 0.14)
    : bodyMat;
  const chest = new THREE.Mesh(
    createOrganicLoftGeo(
      spec.floating
        ? [
            { pos: [0, -0.58 * sy, 0], rx: 0.1 * sx, rz: 0.1 * sz },
            { pos: [0, -0.1 * sy, 0], rx: 0.34 * sx, rz: 0.26 * sz },
            { pos: [0, 0.44 * sy, 0.02], rx: 0.42 * sx, rz: 0.28 * sz },
            { pos: [0, 0.78 * sy, 0.02], rx: 0.44 * sx, rz: 0.28 * sz },
          ]
        : [
            { pos: [0, 0, 0], rx: 0.27 * sx, rz: 0.19 * sz },
            { pos: [0, 0.34 * sy, 0.02], rx: 0.36 * sx, rz: 0.23 * sz },
            { pos: [0, 0.7 * sy, 0.03], rx: 0.43 * sx, rz: 0.27 * sz },
            { pos: [0, 0.86 * sy, 0], rx: 0.23 * sx, rz: 0.17 * sz },
          ],
      seg
    ),
    chestMat
  );
  chest.castShadow = true;
  torso.add(chest);

  // Armored collar, twin sculpted pectoral plates, diagonal baldric strap, waist belt & neat tabard
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.26 * sx, 0.044, 7, 16), armorMat);
  collar.rotation.x = Math.PI * 0.5;
  collar.position.set(0, 0.83 * sy, 0.02);
  for (const s of [-1, 1]) {
    const plate = new THREE.Mesh(new THREE.SphereGeometry(0.18 * sx, seg, 7), armorMat);
    plate.scale.set(1.05, 0.88, 0.42);
    plate.position.set(s * 0.15 * sx, 0.58 * sy, 0.21 * sz);
    plate.rotation.y = s * 0.22;
    torso.add(plate);
  }
  const baldric = new THREE.Mesh(new THREE.TorusGeometry(0.38 * sx, 0.032, 6, 14), clothMat);
  baldric.position.set(0, 0.46 * sy, 0.03);
  baldric.rotation.set(0.18, 0, 0.72);
  const sash = new THREE.Mesh(new THREE.TorusGeometry(0.3 * sx, 0.054, 7, 16), armorMat);
  sash.rotation.x = Math.PI * 0.5;
  sash.position.y = 0.08 * sy;
  const buckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.08 * sx, 1), accentMat);
  buckle.position.set(0, 0.08 * sy, 0.3 * sz);
  torso.add(collar, baldric, sash, buckle);

  if (!spec.floating) {
    const tabard = new THREE.Mesh(createCurvedCapeGeo(0.21 * sx, 0.26 * sx, 0.48 * sy, 0.02, 5, 4), clothMat);
    tabard.position.set(0, 0.08 * sy, 0.22 * sz);
    tabard.rotation.y = Math.PI;
    torso.add(tabard);
  }

  // Distinct sculpted neck so the head reads cleanly above the collar
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.105 * sx, 0.135 * sx, 0.18 * sy, 9), bodyMat);
  neck.position.set(0, 0.89 * sy, 0.02);
  torso.add(neck);

  if (spec.cape !== false) {
    const cape = new THREE.Mesh(createCurvedCapeGeo(0.56 * sx, 0.88 * sx, 1.08 * sy, 0.12, 7, 6), clothMat);
    cape.position.set(0, 0.82 * sy, -0.22 * sz);
    torso.add(cape);
  }

  // Layered flanged pauldrons angled naturally over shoulders
  for (const s of [-1, 1]) {
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.2 * sx, seg, 7, 0, Math.PI * 2, 0, Math.PI * 0.62), armorMat);
    sh.scale.set(1.12, 0.82, 1.15);
    sh.position.set(s * 0.45 * sx, 0.74 * sy, 0);
    sh.rotation.z = -s * 0.5;
    const trim = new THREE.Mesh(new THREE.TorusGeometry(0.185 * sx, 0.024, 6, 12), accentMat);
    trim.rotation.x = Math.PI * 0.5;
    trim.position.set(s * 0.47 * sx, 0.69 * sy, 0);
    trim.rotation.y = -s * 0.5;
    torso.add(sh, trim);
    if (spec.id === 'siren_tidecaller' || spec.id === 'abyssal_mermidon') {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.08 * sx, 0.34 * sy, 4), accentMat);
      fin.scale.set(0.28, 1, 1.5);
      fin.position.set(s * 0.56 * sx, 0.88 * sy, -0.02);
      fin.rotation.z = -s * 0.62;
      torso.add(fin);
    }
  }

  const head = new THREE.Group();
  head.position.set(0, 1.04 * sy, 0.03);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.22 * sx, seg, 9), bodyMat);
  skull.scale.set(0.95, 1.08, 1.0);
  skull.castShadow = true;
  head.add(skull);

  const browMat = makeMat(0x111118, 0.85, 0.1);
  for (const s of [-1, 1]) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.048 * sx, 7, 6), browMat);
    socket.scale.set(1.1, 0.75, 0.6);
    socket.position.set(s * 0.08 * sx, 0.03, 0.19 * sz);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032 * sx, 7, 6), eyeMat);
    eye.position.set(s * 0.08 * sx, 0.03, 0.215 * sz);
    head.add(socket, eye);
  }

  switch (spec.headgear ?? 'helm') {
    case 'jackal_mask': {
      const muzzle = new THREE.Mesh(new THREE.ConeGeometry(0.115 * sx, 0.5, 6), bodyMat);
      muzzle.scale.set(0.95, 1, 0.78);
      muzzle.rotation.x = Math.PI * 0.5;
      muzzle.position.set(0, -0.03, 0.28);
      const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.235 * sx, 0.028, 6, 14), armorMat);
      collarRing.rotation.x = Math.PI * 0.5;
      collarRing.position.y = 0.08;
      head.add(muzzle, collarRing);
      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.062 * sx, 0.5 * sy, 5), armorMat);
        ear.position.set(s * 0.13 * sx, 0.32 * sy, -0.02);
        head.add(ear);
      }
      break;
    }
    case 'nemes': {
      // Wide Egyptian pharaoh winged nemes headdress framing cheeks cleanly above eyes + cobra uraeus + beard
      const crestCap = new THREE.Mesh(new THREE.SphereGeometry(0.255 * sx, seg, 7, 0, Math.PI * 2, 0, Math.PI * 0.52), armorMat);
      crestCap.position.y = 0.075;
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.242 * sx, 0.026, 6, 16), accentMat);
      band.rotation.x = Math.PI * 0.5;
      band.position.y = 0.135;
      const uraeus = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.24, 5), accentMat);
      uraeus.position.set(0, 0.25, 0.2);
      uraeus.rotation.x = 0.2;
      const beard = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.025, 0.26, 6), armorMat);
      beard.position.set(0, -0.24, 0.14);
      head.add(crestCap, band, uraeus, beard);
      for (const s of [-1, 1]) {
        const flap = new THREE.Mesh(new THREE.BoxGeometry(0.18 * sx, 0.46 * sy, 0.1 * sz), clothMat);
        flap.position.set(s * 0.26 * sx, -0.04 * sy, 0.04);
        flap.rotation.z = -s * 0.22;
        const goldStripe = new THREE.Mesh(new THREE.BoxGeometry(0.19 * sx, 0.07 * sy, 0.11 * sz), armorMat);
        goldStripe.position.set(s * 0.27 * sx, 0.05 * sy, 0.045);
        goldStripe.rotation.z = -s * 0.22;
        head.add(flap, goldStripe);
      }
      break;
    }
    case 'hood': {
      const hd = new THREE.Mesh(new THREE.ConeGeometry(0.34 * sx, 0.54 * sy, 8), clothMat);
      hd.position.set(0, 0.12 * sy, -0.06);
      hd.rotation.x = -0.35;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.23 * sx, 0.032, 6, 14), armorMat);
      rim.position.set(0, 0.04, 0.14);
      head.add(hd, rim);
      break;
    }
    case 'turban': {
      const tb = new THREE.Mesh(new THREE.SphereGeometry(0.29 * sx, 12, 8), clothMat);
      tb.scale.set(1.08, 0.78, 1.06);
      tb.position.y = 0.13 * sy;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 1), accentMat);
      gem.position.set(0, 0.18 * sy, 0.26);
      head.add(tb, gem);
      break;
    }
    case 'tricorn': {
      const darkHat = makeMat(0x1f2430, 0.78, 0.18);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.44 * sx, 0.42 * sx, 0.06, 3), darkHat);
      brim.position.y = 0.18 * sy;
      brim.rotation.y = Math.PI;
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * sx, 0.22 * sx, 0.2, 8), darkHat);
      crown.position.y = 0.26 * sy;
      const goldBand = new THREE.Mesh(new THREE.TorusGeometry(0.215 * sx, 0.025, 6, 14), armorMat);
      goldBand.rotation.x = Math.PI * 0.5;
      goldBand.position.y = 0.2 * sy;
      const plume = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.34, 5), makeMat(0xdc2626, 0.7, 0.05));
      plume.position.set(0.18 * sx, 0.36 * sy, -0.06);
      plume.rotation.set(-0.35, 0, -0.45);
      head.add(brim, crown, goldBand, plume);
      break;
    }
    case 'crown':
    case 'horns':
    case 'ram_horns': {
      const hcap = new THREE.Mesh(new THREE.SphereGeometry(0.245 * sx, seg, 7, 0, Math.PI * 2, 0, Math.PI * 0.54), armorMat);
      hcap.position.y = 0.04;
      head.add(hcap);
      for (let i = 0; i < (spec.headgear === 'crown' ? 5 : 2); i++) {
        if (spec.headgear === 'crown') {
          const a = -0.9 + (i / 4) * 1.8;
          const sp = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.24, 5), accentMat);
          sp.position.set(Math.sin(a) * 0.19, 0.29, Math.cos(a) * 0.14);
          head.add(sp);
        } else {
          const s = i === 0 ? -1 : 1;
          const horn = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.42, 6), armorMat);
          horn.position.set(s * 0.23, 0.28, -0.02);
          horn.rotation.z = -s * 0.55;
          head.add(horn);
        }
      }
      break;
    }
    case 'fin_crest': {
      const crest = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.38, 5), accentMat);
      crest.scale.set(0.32, 1, 1.8);
      crest.position.set(0, 0.3, -0.06);
      crest.rotation.x = -0.45;
      head.add(crest);
      break;
    }
    case 'helm': {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.248 * sx, seg, 7, 0, Math.PI * 2, 0, Math.PI * 0.56), armorMat);
      cap.position.y = 0.05;
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32 * sx, 0.06 * sy, 0.12 * sz), armorMat);
      visor.position.set(0, 0.09, 0.2);
      const plume = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.34, 5), accentMat);
      plume.position.set(0, 0.3, -0.08);
      plume.rotation.x = -0.5;
      head.add(cap, visor, plume);
      break;
    }
  }
  torso.add(head);

  const makeArm = (x: number, withWeapon: boolean, withShield: boolean) => {
    const g = new THREE.Group();
    g.position.set(x, 0.72 * sy, 0);
    const tube = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0, 0, 0],
          [x * 0.14, -0.32 * sy, 0.05],
          [x * 0.1, -0.58 * sy, 0.12],
        ],
        0.108 * sx,
        0.078 * sx,
        6,
        seg
      ),
      bodyMat
    );
    tube.castShadow = true;
    const bracer = new THREE.Mesh(new THREE.CylinderGeometry(0.098 * sx, 0.088 * sx, 0.2 * sy, 8), armorMat);
    bracer.position.set(x * 0.11, -0.48 * sy, 0.1);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.09 * sx, 8, 6), bodyMat);
    hand.position.set(x * 0.1, -0.6 * sy, 0.14);
    g.add(tube, bracer, hand);
    if (withWeapon) {
      const wType = spec.weapon ?? 'shield_sword';
      const w = buildWeaponMesh(wType, armorMat, woodMat, accentMat);
      if (w) {
        w.position.set(x * 0.1, -0.6 * sy, 0.16);
        if (wType === 'staff' || wType === 'spear' || wType === 'trident' || wType === 'scythe') {
          w.rotation.x = -2.84;
          w.rotation.z = 0.06;
        } else if (wType === 'crossbow') {
          w.rotation.x = 0;
        } else {
          w.rotation.x = -2.14;
          w.rotation.z = x < 0 ? 0.22 : -0.22;
        }
        g.add(w);
      }
    }
    if (withShield) {
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.34 * sx, 0.3 * sx, 0.055, 10), armorMat);
      sh.rotation.z = Math.PI * 0.5;
      sh.position.set(-0.16, -0.48 * sy, 0.16);
      const boss = new THREE.Mesh(new THREE.SphereGeometry(0.1 * sx, 8, 6), accentMat);
      boss.scale.set(0.42, 1, 1);
      boss.position.set(-0.2, -0.48 * sy, 0.16);
      g.add(sh, boss);
    }
    return g;
  };
  const leftArm = makeArm(-0.46 * sx, spec.weapon === 'twin_blades', Boolean(spec.shield));
  const rightArm = makeArm(0.46 * sx, (spec.weapon ?? 'none') !== 'none', false);
  torso.add(leftArm, rightArm);

  const wings =
    spec.wings && spec.wings !== 'none'
      ? attachPairWings(torso, spec.wings, clothMat, armorMat, accentMat, 0.52 * sy, -0.18, 1.32, 0.96)
      : undefined;

  return { torso, head, leftArm, rightArm, leftLeg, rightLeg, wings, hitMaterials };
}

const EXTRA_AURA_IDS = new Set([
  'khepri_tar_crusher',
  'sobek_warden_boss',
  'sun_king_honor_guard',
  'scales_bearer_judge',
  'obsidian_scarab_elite',
  'royal_mummy_elite',
  'sphinx_guardian_elite',
  'broodmother_vileweb',
  'charybdis_kraken',
  'elder_wyrm',
  'reef_hydra',
  'troll_chieftain',
  'pyre_lord_ignaroth',
  'vampire_countess',
  'frostpeak_king',
  'spellweaver_lich',
  'obsidian_dread_knight',
  'aether_orc_warlord',
  'ironjaw_champion',
  'orc_warlord',
  'minotaur_overlord',
  'dread_lord_valthor',
]);

const EXTRA_HALO_IDS = new Set([
  'arcane_sentinel',
  'mirror_pool_arcanist',
  'khepri_tar_crusher',
  'sobek_warden_boss',
  'sun_king_honor_guard',
  'scales_bearer_judge',
  'subterranean_mirage_djinn',
  'vault_crossbow_construct',
  'sun_priestess',
  'hieroglyph_spellguard',
  'sphinx_guardian_elite',
  'dread_lord_valthor',
]);

const EXTRA_CLOTH_IDS = new Set([
  'orc_warrior',
  'orc_warlord',
  'aether_orc_warlord',
  'troll_chieftain',
  'orc_shaman',
  'crypt_ghoul',
  'vampire_countess',
  'vampire_spawn',
  'frostpeak_king',
  'spellweaver_lich',
  'obsidian_dread_knight',
  'corsair_deckhand',
  'corsair_marauder',
  'minotaur_mage',
  'minotaur_overlord',
  'dread_lord_valthor',
  'spectral_knight',
  'ossuary_acolyte',
  'siren_tidecaller',
  'ironforge_orc_cleaver',
  'labyrinth_horn_lancer',
  'mirror_pool_arcanist',
  'brimstone_pyromancer',
  'abyssal_mermidon',
  'dread_executioner',
  'nile_reed_stalker',
  'canyon_sling_raider',
  'delta_croc_snapper',
  'canyon_brigand',
  'undead_knight',
  'wetland_lotus_mage',
  'mirage_tomb_looter',
  'dune_nomad',
  'mirage_nomad_marauder',
  'sunken_cistern_lurker',
  'mummy_stalker',
  'canyon_dune_ambusher',
]);

function attachCleanResculptExtras(spec: MonsterResculptSpec, body: THREE.Group, rig: ResculptedRigParts): THREE.Object3D[] {
  const extras: THREE.Object3D[] = [];
  const accentGlow = new THREE.MeshBasicMaterial({
    color: spec.accent,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  if (spec.isBoss || EXTRA_AURA_IDS.has(spec.id)) {
    const aura = new THREE.Mesh(new THREE.RingGeometry(0.86, 1.16, 28), accentGlow);
    aura.name = 'realisticBossAura';
    aura.rotation.x = -Math.PI * 0.5;
    aura.position.y = 0.04;
    body.add(aura);
    extras.push(aura);
  }

  if (spec.isBoss || EXTRA_HALO_IDS.has(spec.id)) {
    const halo = new THREE.Group();
    halo.name = 'realisticBossHalo';
    halo.position.set(0, (spec.archetype === 'golem' ? 1.15 : spec.archetype === 'dragon' ? 0.65 : 0.96) * (spec.scaleY ?? 1), -0.34);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.036, 8, 28), makeGlow(spec.accent, 1.4));
    halo.add(ring);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 5), makeGlow(spec.eye, 1.7));
      spike.position.set(Math.cos(a) * 0.68, Math.sin(a) * 0.68, 0);
      spike.rotation.z = a - Math.PI * 0.5;
      halo.add(spike);
    }
    rig.torso.add(halo);
    extras.push(halo);
  }

  // Clean swaying war-banner cloth on orc warriors/warlords/chieftains
  if (spec.id === 'orc_warrior' || spec.id === 'orc_warlord' || spec.id === 'aether_orc_warlord' || spec.id === 'troll_chieftain') {
    const std = new THREE.Group();
    std.position.set(-0.32, 0.92, -0.34);
    std.rotation.z = 0.16;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 1.5, 6), makeMat(0x4a2f1c, 0.85, 0.05));
    pole.position.y = 0.4;
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.2, 5), makeMat(spec.armor ?? 0xc29332, 0.3, 0.7));
    finial.position.y = 1.22;
    const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 6), makeMat(0x4a2f1c, 0.85, 0.05));
    cross.rotation.z = Math.PI * 0.5;
    cross.position.y = 1.05;
    const banner = new THREE.Mesh(
      createCurvedCapeGeo(0.36, 0.28, 0.68, 0.06, 4, 4),
      makeMat(0x991b1b, 0.88, 0.04, { side: THREE.DoubleSide })
    );
    banner.name = 'realisticCloth';
    banner.position.set(0, 1.04, -0.02);
    std.add(pole, finial, cross, banner);
    rig.torso.add(std);
    extras.push(banner);
  } else if (EXTRA_CLOTH_IDS.has(spec.id)) {
    // Attach one neat sculpted cloth cape / sash / reed pennant aligned with the torso
    if (spec.archetype === 'reptile') {
      const reed = new THREE.Mesh(
        createCurvedCapeGeo(0.14, 0.08, 0.36, 0.04, 3, 3),
        makeMat(spec.secondary, 0.86, 0.05, { side: THREE.DoubleSide })
      );
      reed.name = 'realisticCloth';
      reed.position.set(0, 0.26, -0.18);
      reed.rotation.x = -0.35;
      rig.torso.add(reed);
      extras.push(reed);
    } else {
      const cape = new THREE.Mesh(
        createCurvedCapeGeo(0.46 * (spec.scaleX ?? 1), 0.68 * (spec.scaleX ?? 1), 0.78 * (spec.scaleY ?? 1), 0.1, 5, 4),
        makeMat(spec.secondary, 0.9, 0.04, { side: THREE.DoubleSide })
      );
      cape.name = 'realisticCloth';
      cape.position.set(0, (spec.archetype === 'golem' ? 0.94 : 0.76) * (spec.scaleY ?? 1), -0.34 * (spec.scaleZ ?? 1));
      rig.torso.add(cape);
      extras.push(cape);
    }
  }

  return extras;
}

export function buildResculptedMonsterRig(spec: MonsterResculptSpec, body: THREE.Group, detail: 1 | 2 | 3): ResculptedRigParts {
  let rig: ResculptedRigParts;
  switch (spec.archetype) {
    case 'canine':
      rig = buildCanine(spec, body, detail);
      break;
    case 'arachnid':
      rig = buildArachnid(spec, body, detail);
      break;
    case 'slime':
      rig = buildSlime(spec, body, detail);
      break;
    case 'brute':
      rig = buildBrute(spec, body, detail);
      break;
    case 'reptile':
    case 'kraken':
      rig = buildReptileOrKraken(spec, body, detail);
      break;
    case 'dragon':
    case 'bird':
      rig = buildDragonOrBird(spec, body, detail);
      break;
    case 'golem':
      rig = buildGolem(spec, body, detail);
      break;
    case 'humanoid':
      rig = buildHumanoid(spec, body, detail);
      break;
  }
  rig.extraAnimated = attachCleanResculptExtras(spec, body, rig);
  applyVisualVisionSculptPass(spec, rig);
  return rig;
}

// Shared cached sculpted shoulder pauldron (beveled ExtrudeGeometry) & curved dorsal horn/spine (TubeGeometry)
let _vvPauldronGeo: THREE.BufferGeometry | null = null;
let _vvCurvedSpineGeo: THREE.BufferGeometry | null = null;

function getSharedVvPauldronGeo(): THREE.BufferGeometry {
  if (_vvPauldronGeo) return _vvPauldronGeo;
  const shape = new THREE.Shape();
  shape.moveTo(-0.16, -0.09);
  shape.quadraticCurveTo(-0.18, 0.14, 0, 0.18);
  shape.quadraticCurveTo(0.18, 0.14, 0.16, -0.09);
  shape.quadraticCurveTo(0, -0.13, -0.16, -0.09);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.02,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.translate(0, 0, -0.027);
  geo.computeVertexNormals();
  _vvPauldronGeo = geo;
  return geo;
}

function getSharedVvCurvedSpineGeo(): THREE.BufferGeometry {
  if (_vvCurvedSpineGeo) return _vvCurvedSpineGeo;
  _vvCurvedSpineGeo = createTaperedTubeGeo(
    [
      [0, 0, 0],
      [0, 0.14, -0.06],
      [0, 0.28, -0.18],
      [0, 0.34, -0.31],
    ],
    0.048,
    0.008,
    8,
    6
  );
  return _vvCurvedSpineGeo;
}

function hashIdSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

function resolveVisualVisionSurface(spec: MonsterResculptSpec): VisualVisionSurfaceId {
  const id = spec.id.toLowerCase();
  if (/ice|frost|glaci|rime|snow|yeti|boreal|winter|tundra|blizzard/.test(id)) return 'ice_frost';
  if (/fire|pyre|magma|infernal|ember|lava|flame|hell|brimstone|demon/.test(id)) return 'magma_vein';
  if (/skeleton|lich|bone|skull|mummy|wraith|ghoul|ossuary|undead|vampire/.test(id)) return 'bone_carved';
  if (/egypt|pharaoh|anubis|sobek|sphinx|vizier|scarab|hieroglyph|sun_king|scales_bearer/.test(id)) return 'hieroglyph';
  if (spec.archetype === 'golem' || /golem|construct|sentinel|stone|obsidian|granite/.test(id)) return 'stone_rune';
  if (spec.archetype === 'dragon' || spec.archetype === 'reptile' || spec.archetype === 'arachnid' || spec.archetype === 'kraken') {
    return 'scale';
  }
  return 'fabric_weave';
}

/**
 * Additive Visual Vision sculpting pass:
 * - Applies procedural PBR bumpMap + roughnessMap per creature material family.
 * - Adds deterministic subtle proportion & silhouette asymmetry per species ID.
 * - Adds beveled armor pauldrons (ExtrudeGeometry) and curved dorsal spine crests (TubeGeometry) on armored/boss creatures.
 */
function applyVisualVisionSculptPass(spec: MonsterResculptSpec, rig: ResculptedRigParts): void {
  const surface = resolveVisualVisionSurface(spec);
  const bumpStrength =
    surface === 'stone_rune' || surface === 'hieroglyph'
      ? 0.055
      : surface === 'scale' || surface === 'magma_vein'
      ? 0.048
      : surface === 'ice_frost'
      ? 0.036
      : 0.028;

  for (let i = 0; i < rig.hitMaterials.length; i++) {
    const m = rig.hitMaterials[i];
    if (m.emissiveIntensity < 0.8) {
      applyVisualVisionSurfaceToMat(m, surface, bumpStrength);
    }
  }

  // Deterministic subtle species asymmetry so adjacent creature archetypes never read identically
  const seed = hashIdSeed(spec.id);
  const asymTilt = (seed - 0.5) * 0.075;
  const asymScale = 0.96 + seed * 0.08;
  rig.head.rotation.z += asymTilt * 0.65;
  rig.torso.scale.set(
    rig.torso.scale.x * (0.98 + ((seed * 3.7) % 1) * 0.06),
    rig.torso.scale.y * asymScale,
    rig.torso.scale.z
  );

  // Add beveled shoulder pauldrons to armored humanoids/brutes/golems
  if (
    (spec.archetype === 'humanoid' || spec.archetype === 'brute' || spec.archetype === 'golem') &&
    (spec.armor !== undefined || spec.isBoss)
  ) {
    const pMat = makeMat(
      spec.armor ?? spec.secondary,
      Math.max(0.22, spec.armorRoughness ?? 0.38),
      Math.min(0.92, spec.armorMetalness ?? 0.68)
    );
    applyVisualVisionSurfaceToMat(pMat, surface === 'ice_frost' ? 'ice_frost' : 'stone_rune', 0.035);
    const pGeo = getSharedVvPauldronGeo();
    const sx = spec.scaleX ?? 1;
    const sy = spec.scaleY ?? 1;
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(pGeo, pMat);
      p.name = 'vvShoulderPauldron';
      p.position.set(side * 0.42 * sx, 0.54 * sy, 0.02);
      p.rotation.y = side * 0.48;
      p.rotation.z = side * -0.26 + asymTilt * 0.5;
      p.scale.setScalar((spec.isBoss ? 1.18 : 0.88) * (side === 1 ? 1.04 : 0.96));
      p.castShadow = true;
      rig.torso.add(p);
    }
  }

  // Add curved TubeGeometry dorsal crest spines on bosses, dragons, and reptiles
  if (spec.isBoss || spec.backSpikes || spec.archetype === 'dragon' || spec.archetype === 'reptile') {
    const spGeo = getSharedVvCurvedSpineGeo();
    const spMat = makeMat(spec.accent, 0.42, 0.35, {
      emissive: spec.accent,
      emissiveIntensity: spec.isBoss ? 0.42 : 0.16,
    });
    const sy = spec.scaleY ?? 1;
    const sz = spec.scaleZ ?? 1;
    const count = spec.isBoss ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const sp = new THREE.Mesh(spGeo, spMat);
      sp.name = 'vvDorsalSpine';
      const frac = i / (count - 1);
      sp.position.set(
        (i === 1 ? 0.02 : -0.015) * (spec.isBoss ? 1 : 0.4),
        (0.56 - frac * 0.22) * sy,
        (-0.18 - frac * 0.18) * sz
      );
      sp.scale.setScalar((spec.isBoss ? 1.12 : 0.78) * (1 - frac * 0.18));
      rig.torso.add(sp);
    }
  }
}
