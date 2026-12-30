import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  APPEARANCE_PRESETS,
  MONSTER_TEMPLATES,
  VOCATIONS,
  sanitizeAppearance,
  type CharacterAppearance,
  type GraphicsQuality,
  type VocationId,
} from '../shared/gameData';
import {
  applyDamageWeatherShader,
  type DamageWeatherUniformRef,
  type ProceduralMaterialLibrary,
} from './materials';
import { countObjectTriangles, tryHydrateMonsterGltfRig } from './monsterManifest';
import { getResculptSpec } from './resculptCatalog';
import { getEgyptCaveResculptSpec } from './egyptCaveModels';
import { getIceContinentResculptSpec } from './iceContinentModels';
import { getIronfistResculptSpec } from './ironfistModels';
import { getFiveCitiesResculptSpec } from './fiveCitiesModels';
import { buildResculptedMonsterRig } from './resculptGeo';
import { applyVisualVisionSurfaceToMat } from './visualVisionTextures';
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
  createWrappedGripGeo,
  mergeStaticChildrenByMaterial,
} from './sculptGeo';
import {
  attachEquipmentAccessories,
  attachEquipmentBackpack,
  attachEquipmentHeadgear,
  attachEquipmentOffhand,
  attachEquipmentWeapon,
  buildItemModel,
  buildLootOrDroppedItemModel,
  ITEM_RARITY_COLOR,
  type ItemModelOptions,
} from './equipmentModels';
export { buildItemModel, ITEM_RARITY_COLOR, type ItemModelOptions };
import { isRedesigned8MonsterId } from './monsterTextures';
import {
  buildRedesigned8Monster,
  type MonsterLodArchetype,
  type MonsterSpeciesAnim,
} from './redesignedMonsters';
import { buildRemainingRedesignedMonster } from './redesignedMonstersRemaining';
import type { MonsterStyle } from './graphicsSettings';
import { applyRealisticMonsterBatch1Upgrade } from './realisticMonstersBatch1';
import { applyRealisticMonsterBatch2Upgrade } from './realisticMonstersBatch2';
import { applyRealisticMonsterBatch3Upgrade } from './realisticMonstersBatch3';
import { applyRealisticMonsterBatch4Upgrade } from './realisticMonstersBatch4';
import { applyRealisticMonsterBatch5Upgrade } from './realisticMonstersBatch5';
import { applyRealisticMonsterBatch6Upgrade } from './realisticMonstersBatch6';
import { applyRealisticMonsterBatch7Upgrade } from './realisticMonstersBatch7';
import { applyRealisticMonsterBatch8Upgrade } from './realisticMonstersBatch8';
import { applyRealisticMonsterBatch9Upgrade } from './realisticMonstersBatch9';
import { applyRealisticMonsterBatch10Upgrade } from './realisticMonstersBatch10';

export type { MonsterSpeciesAnim, MonsterStyle };

let globalMonsterStyle: MonsterStyle = 'realistic';

export function setGlobalMonsterStyle(style: MonsterStyle): void {
  globalMonsterStyle = style === 'classic' ? 'classic' : 'realistic';
}

export function getGlobalMonsterStyle(): MonsterStyle {
  return globalMonsterStyle;
}

export type ActorMotionType =
  | 'default'
  | 'quadruped'
  | 'arachnid'
  | 'slime'
  | 'hover'
  | 'dragon'
  | 'kraken';

export interface AnimatedActorRig {
  group: THREE.Group;
  body: THREE.Group;
  torso?: THREE.Object3D;
  head?: THREE.Object3D;
  cape?: THREE.Object3D;
  cloakLower?: THREE.Object3D;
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
  bowString?: THREE.Mesh;
  drawnAmmo?: THREE.Group;
  wings?: [THREE.Object3D, THREE.Object3D];
  tail?: THREE.Object3D;
  hitProxy: THREE.Mesh;
  hitMaterials: THREE.MeshStandardMaterial[];
  dynamicMaterials?: THREE.MeshStandardMaterial[];
  damageWeatherUniform?: DamageWeatherUniformRef;
  lod?: THREE.LOD;
  lod1Object?: THREE.Object3D;
  lod2Object?: THREE.Object3D;
  mixer?: THREE.AnimationMixer;
  actions?: Record<string, THREE.AnimationAction>;
  activeActionKey?: string;
  attackAnim: number;
  attackVariant?: number;
  hitAnim: number;
  deathAnim: number;
  spawnAnim?: number;
  moveBlend: number;
  runBlend: number;
  animPhase: number;
  vocation?: VocationId;
  isQuadruped?: boolean;
  motionType?: ActorMotionType;
  speciesAnim?: MonsterSpeciesAnim;
  realisticExtras?: THREE.Object3D[];
  realisticHeadYaw?: number;
  lastHp?: number;
  baseScale: number;
}

export interface CharacterEquipmentVisuals {
  weaponId?: string;
  shieldId?: string;
  armorId?: string;
  headId?: string;
  legsId?: string;
  bootsId?: string;
  amuletId?: string;
  ringId?: string;
  backpackId?: string;
  ammoId?: string;
  appearance?: CharacterAppearance;
  skipContactShadow?: boolean;
  lowDetail?: boolean;
}

const SHARED_SHADOW_GEO = new THREE.PlaneGeometry(2, 2);
const SHARED_HIT_PROXY_GEO = new THREE.CylinderGeometry(1, 1, 1, 8);
const SHARED_HIT_PROXY_MAT = new THREE.MeshBasicMaterial({ visible: false });

function addContactShadow(parent: THREE.Group, radius: number, mat: THREE.MeshBasicMaterial) {
  const mesh = new THREE.Mesh(SHARED_SHADOW_GEO, mat);
  mesh.scale.set(radius, radius, 1);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.03;
  parent.add(mesh);
}

function createHitProxy(
  radius: number,
  height: number,
  userData: Record<string, unknown>
): THREE.Mesh {
  const mesh = new THREE.Mesh(SHARED_HIT_PROXY_GEO, SHARED_HIT_PROXY_MAT);
  mesh.scale.set(radius, height, radius);
  mesh.position.y = height * 0.5;
  mesh.layers.set(1);
  mesh.userData = userData;
  return mesh;
}

/**
 * Merges static decorative child meshes inside each articulated pivot (torso, head, limbs, cape, tail, wings)
 * by material so each character/creature drops from ~35-48 draw calls to ~8-14 draw calls
 * with zero change to visual appearance or skeletal articulation.
 */
function optimizeArticulatedRig(rig: {
  body: THREE.Group;
  torso?: THREE.Object3D;
  head?: THREE.Object3D;
  cape?: THREE.Object3D;
  cloakLower?: THREE.Object3D;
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
  bowString?: THREE.Object3D;
  drawnAmmo?: THREE.Object3D;
  wings?: [THREE.Object3D, THREE.Object3D];
  tail?: THREE.Object3D;
  extraSkip?: THREE.Object3D[];
}) {
  const pivots: THREE.Object3D[] = [rig.body];
  if (rig.torso) pivots.push(rig.torso);
  if (rig.head) pivots.push(rig.head);
  if (rig.cape) pivots.push(rig.cape);
  if (rig.cloakLower) pivots.push(rig.cloakLower);
  if (rig.leftLeg) pivots.push(rig.leftLeg);
  if (rig.rightLeg) pivots.push(rig.rightLeg);
  if (rig.leftKnee) pivots.push(rig.leftKnee);
  if (rig.rightKnee) pivots.push(rig.rightKnee);
  if (rig.leftArm) pivots.push(rig.leftArm);
  if (rig.rightArm) pivots.push(rig.rightArm);
  if (rig.leftElbow) pivots.push(rig.leftElbow);
  if (rig.rightElbow) pivots.push(rig.rightElbow);
  if (rig.leftHand) pivots.push(rig.leftHand);
  if (rig.rightHand) pivots.push(rig.rightHand);
  if (rig.bowString) pivots.push(rig.bowString);
  if (rig.drawnAmmo) pivots.push(rig.drawnAmmo);
  if (rig.wings) {
    pivots.push(rig.wings[0], rig.wings[1]);
  }
  if (rig.tail) pivots.push(rig.tail);

  const skipSet = new Set<THREE.Object3D>(pivots);
  if (rig.extraSkip) {
    for (const ex of rig.extraSkip) skipSet.add(ex);
  }
  for (const p of pivots) {
    mergeStaticChildrenByMaterial(p, skipSet, true);
  }
}

interface CachedMonsterPrototype {
  templateId: string;
  body: THREE.Group;
  lod1Geo: THREE.BufferGeometry;
  lod1Mat: THREE.MeshStandardMaterial;
  lod2Geo: THREE.BufferGeometry;
  lod2Mat: THREE.MeshStandardMaterial;
  partPaths: {
    torso?: number[];
    head?: number[];
    leftLeg?: number[];
    rightLeg?: number[];
    leftKnee?: number[];
    rightKnee?: number[];
    leftArm?: number[];
    rightArm?: number[];
    leftElbow?: number[];
    rightElbow?: number[];
    leftHand?: number[];
    rightHand?: number[];
    wingL?: number[];
    wingR?: number[];
    tail?: number[];
  };
  hitMaterialSet: Set<THREE.Material>;
  baseScale: number;
  isQuadruped?: boolean;
  motionType?: ActorMotionType;
  speciesAnim?: MonsterSpeciesAnim;
}

function paintVertexColor(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo;
  if (nonIndexed !== geo) geo.dispose();
  const count = nonIndexed.attributes.position.count;
  const col = new THREE.Color(hex);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  if (!nonIndexed.attributes.normal) nonIndexed.computeVertexNormals();
  return nonIndexed;
}

function buildMonsterLodGeos(
  body: THREE.Group,
  primaryColor: number,
  secondaryColor: number,
  accentColor: number,
  isQuadruped: boolean,
  lod0Tris = 3000,
  archetype: MonsterLodArchetype = 'default'
): { lod1Geo: THREE.BufferGeometry; lod2Geo: THREE.BufferGeometry } {
  body.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(body);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const sx = Math.max(0.35, size.x);
  const sy = Math.max(0.35, size.y);
  const sz = Math.max(0.35, size.z);
  const minY = Math.max(0, box.min.y);

  // Target ~40% of LOD0 tris for LOD1 and ~10% of LOD0 tris for LOD2 with species-true silhouettes
  const target1 = Math.max(420, Math.round(lod0Tris * 0.4));
  const target2 = Math.max(120, Math.round(lod0Tris * 0.1));
  const radial1 = Math.max(8, Math.min(28, Math.round(target1 / 120)));
  const radial2 = Math.max(5, Math.min(16, Math.round(target2 / 44)));

  const parts1: THREE.BufferGeometry[] = [];
  const parts2: THREE.BufferGeometry[] = [];

  if (archetype === 'rat') {
    const skullDetail1 = target1 > 2100 ? 4 : target1 > 800 ? 2 : 1;
    const skullTris1 = skullDetail1 === 4 ? 320 : skullDetail1 === 2 ? 180 : 80;
    const rem1 = Math.max(320, target1 - skullTris1);
    const rBody1 = Math.max(10, Math.min(46, Math.round(rem1 / 74)));

    const torso1 = createOrganicLoftGeo(
      [
        { pos: [center.x, minY + sy * 0.36, center.z - sz * 0.18], rx: sx * 0.12, rz: sy * 0.12 },
        { pos: [center.x, minY + sy * 0.56, center.z - sz * 0.04], rx: sx * 0.3, rz: sy * 0.32, topRidge: sy * 0.08 },
        { pos: [center.x, minY + sy * 0.52, center.z + sz * 0.12], rx: sx * 0.24, rz: sy * 0.26, topRidge: sy * 0.05 },
        { pos: [center.x, minY + sy * 0.42, center.z + sz * 0.24], rx: sx * 0.17, rz: sy * 0.19 },
        { pos: [center.x, minY + sy * 0.36, center.z + sz * 0.35], rx: sx * 0.09, rz: sy * 0.09 },
      ],
      rBody1,
      'z'
    );
    parts1.push(paintVertexColor(torso1, 0x6f6356));

    const head1 = createSkullGeo({
      species: 'rat',
      detail: skullDetail1,
      width: sx * 0.18,
      height: sy * 0.15,
      depth: sz * 0.22,
    });
    head1.translate(center.x, minY + sy * 0.42, center.z + sz * 0.32);
    parts1.push(paintVertexColor(head1, 0x76695b));

    const tail1 = createTaperedTubeGeo(
      [
        [center.x, minY + sy * 0.36, center.z - sz * 0.16],
        [center.x + sx * 0.08, minY + sy * 0.18, center.z - sz * 0.34],
        [center.x - sx * 0.06, minY + sy * 0.12, center.z - sz * 0.52],
      ],
      sx * 0.06,
      sx * 0.012,
      Math.max(8, Math.round(rBody1 * 0.65)),
      Math.max(6, Math.round(rBody1 * 0.5))
    );
    parts1.push(paintVertexColor(tail1, 0xa8827c));

    for (const s of [-1, 1]) {
      const ear1 = new THREE.SphereGeometry(
        sx * 0.12,
        Math.max(6, Math.round(rBody1 * 0.55)),
        Math.max(5, Math.round(rBody1 * 0.35))
      );
      ear1.scale(0.85, 1.1, 0.42);
      ear1.translate(center.x + s * sx * 0.14, minY + sy * 0.68, center.z + sz * 0.22);
      parts1.push(paintVertexColor(ear1, 0x8d6e68));

      for (const lz of [-0.08, 0.16]) {
        const leg1 = createTaperedTubeGeo(
          [
            [center.x + s * sx * 0.19, minY + sy * 0.34, center.z + lz * sz],
            [center.x + s * sx * 0.19, minY + sy * 0.18, center.z + (lz - 0.02) * sz],
            [center.x + s * sx * 0.19, minY + sy * 0.04, center.z + (lz + 0.04) * sz],
          ],
          sx * 0.07,
          sx * 0.038,
          4,
          Math.max(5, Math.round(rBody1 * 0.45))
        );
        parts1.push(paintVertexColor(leg1, 0x7b6d5e));
      }
    }

    const skullDetail2 = target2 >= 500 ? 2 : 1;
    const skullTris2 = skullDetail2 === 2 ? 180 : 80;
    const rem2 = Math.max(110, target2 - skullTris2);
    const rBody2 = Math.max(6, Math.min(28, Math.round(rem2 / 24)));
    const hull2 = createOrganicLoftGeo(
      [
        { pos: [center.x, minY + sy * 0.3, center.z - sz * 0.22], rx: sx * 0.12, rz: sy * 0.12 },
        { pos: [center.x, minY + sy * 0.48, center.z - sz * 0.04], rx: sx * 0.28, rz: sy * 0.3 },
        { pos: [center.x, minY + sy * 0.45, center.z + sz * 0.2], rx: sx * 0.18, rz: sy * 0.2 },
        { pos: [center.x, minY + sy * 0.36, center.z + sz * 0.34], rx: sx * 0.08, rz: sy * 0.09 },
      ],
      rBody2,
      'z'
    );
    parts2.push(paintVertexColor(hull2, 0x6f6356));
    const head2 = createSkullGeo({
      species: 'rat',
      detail: skullDetail2,
      width: sx * 0.17,
      height: sy * 0.14,
      depth: sz * 0.21,
    });
    head2.translate(center.x, minY + sy * 0.41, center.z + sz * 0.32);
    parts2.push(paintVertexColor(head2, 0x76695b));
    const tail2 = createTaperedTubeGeo(
      [
        [center.x, minY + sy * 0.3, center.z - sz * 0.2],
        [center.x, minY + sy * 0.14, center.z - sz * 0.52],
      ],
      sx * 0.055,
      sx * 0.012,
      Math.max(4, Math.round(rBody2 * 0.45)),
      Math.max(4, Math.round(rBody2 * 0.4))
    );
    parts2.push(paintVertexColor(tail2, 0xa8827c));
    for (const s of [-1, 1]) {
      const ear2 = new THREE.ConeGeometry(sx * 0.09, sy * 0.24, Math.max(4, Math.round(rBody2 * 0.4)));
      ear2.translate(center.x + s * sx * 0.14, minY + sy * 0.68, center.z + sz * 0.22);
      parts2.push(paintVertexColor(ear2, 0x9c7b74));
    }
  } else if (archetype === 'skeleton') {
    const skullDetail1 = target1 > 2100 ? 4 : target1 > 800 ? 2 : 1;
    const skullTris1 = skullDetail1 === 4 ? 320 : skullDetail1 === 2 ? 180 : 80;
    const rem1 = Math.max(320, target1 - skullTris1 - 220);
    const rSkel1 = Math.max(9, Math.min(44, Math.round(rem1 / 78)));

    const ribcage1 = createOrganicLoftGeo(
      [
        { pos: [center.x, minY + sy * 0.42, center.z], rx: sx * 0.18, rz: sz * 0.15 },
        { pos: [center.x, minY + sy * 0.62, center.z + sz * 0.02], rx: sx * 0.24, rz: sz * 0.2 },
        { pos: [center.x, minY + sy * 0.76, center.z], rx: sx * 0.2, rz: sz * 0.17 },
      ],
      rSkel1
    );
    parts1.push(paintVertexColor(ribcage1, 0xcbc2ad));

    const pelvis1 = createOrganicLoftGeo(
      [
        { pos: [center.x, minY + sy * 0.36, center.z], rx: sx * 0.17, rz: sz * 0.12 },
        { pos: [center.x, minY + sy * 0.43, center.z], rx: sx * 0.2, rz: sz * 0.14 },
      ],
      Math.max(6, Math.round(rSkel1 * 0.75))
    );
    parts1.push(paintVertexColor(pelvis1, 0xcbc2ad));

    const skull1 = createSkullGeo({ species: 'human', detail: skullDetail1, width: sx * 0.18, height: sy * 0.12, depth: sz * 0.18 });
    skull1.translate(center.x, minY + sy * 0.9, center.z + sz * 0.03);
    parts1.push(paintVertexColor(skull1, 0xd4cbb5));

    const helm1 = new THREE.SphereGeometry(sx * 0.19, rSkel1, Math.max(5, Math.round(rSkel1 * 0.45)), 0, Math.PI * 2, 0, Math.PI * 0.55);
    helm1.translate(center.x, minY + sy * 0.91, center.z + sz * 0.02);
    parts1.push(paintVertexColor(helm1, 0x4b535e));

    for (const s of [-1, 1]) {
      const leg1 = createFlangedBoneGeo(sy * 0.4, sx * 0.045, 1.5, Math.max(6, Math.round(rSkel1 * 0.55)));
      leg1.translate(center.x + s * sx * 0.15, minY + sy * 0.4, center.z);
      parts1.push(paintVertexColor(leg1, 0xc7bea9));

      const arm1 = createFlangedBoneGeo(sy * 0.34, sx * 0.038, 1.45, Math.max(6, Math.round(rSkel1 * 0.5)));
      arm1.translate(center.x + s * sx * 0.32, minY + sy * 0.74, center.z);
      parts1.push(paintVertexColor(arm1, 0xc7bea9));
    }
    const shield1 = createHeraldicShieldGeo(sx * 0.32, sy * 0.26, sz * 0.04, 'heater');
    shield1.rotateY(-Math.PI * 0.42);
    shield1.translate(center.x - sx * 0.35, minY + sy * 0.56, center.z + sz * 0.14);
    parts1.push(paintVertexColor(shield1, 0x464e59));

    const sword1 = createBeveledSwordBladeGeo(sy * 0.44, sx * 0.06, sz * 0.1, 0.014);
    sword1.translate(center.x + sx * 0.34, minY + sy * 0.44, center.z + sz * 0.2);
    parts1.push(paintVertexColor(sword1, 0x94a3b8));

    // LOD2 Skeleton (~10% tris): ribcage hull + skull + legs + shield + sword
    const skullDetail2 = target2 >= 500 ? 2 : 1;
    const skullTris2 = skullDetail2 === 2 ? 180 : 80;
    const rem2 = Math.max(120, target2 - skullTris2 - 24);
    const rSkel2 = Math.max(6, Math.min(28, Math.round(rem2 / 22)));
    const body2 = createOrganicLoftGeo(
      [
        { pos: [center.x, minY + sy * 0.38, center.z], rx: sx * 0.17, rz: sz * 0.13 },
        { pos: [center.x, minY + sy * 0.62, center.z], rx: sx * 0.23, rz: sz * 0.17 },
        { pos: [center.x, minY + sy * 0.77, center.z], rx: sx * 0.21, rz: sz * 0.16 },
      ],
      rSkel2
    );
    parts2.push(paintVertexColor(body2, 0xc7bea9));
    for (const s of [-1, 1]) {
      const leg2 = createOrganicLoftGeo(
        [
          { pos: [center.x + s * sx * 0.15, minY + sy * 0.02, center.z], rx: sx * 0.055, rz: sz * 0.055 },
          { pos: [center.x + s * sx * 0.15, minY + sy * 0.4, center.z], rx: sx * 0.06, rz: sz * 0.06 },
        ],
        Math.max(5, Math.round(rSkel2 * 0.6))
      );
      parts2.push(paintVertexColor(leg2, 0xc7bea9));
    }
    const head2 = createSkullGeo({ species: 'human', detail: skullDetail2, width: sx * 0.17, height: sy * 0.11, depth: sz * 0.17 });
    head2.translate(center.x, minY + sy * 0.9, center.z + sz * 0.03);
    parts2.push(paintVertexColor(head2, 0xd4cbb5));
    const sw2 = new THREE.BoxGeometry(sx * 0.05, sy * 0.05, sz * 0.52);
    sw2.translate(center.x + sx * 0.34, minY + sy * 0.46, center.z + sz * 0.24);
    parts2.push(paintVertexColor(sw2, 0x94a3b8));
    const sh2 = new THREE.BoxGeometry(sx * 0.06, sy * 0.28, sz * 0.24);
    sh2.translate(center.x - sx * 0.34, minY + sy * 0.54, center.z + sz * 0.1);
    parts2.push(paintVertexColor(sh2, 0x464e59));
  } else if (archetype === 'orc') {
    const skullDetail1 = target1 > 2100 ? 4 : target1 > 800 ? 2 : 1;
    const skullTris1 = skullDetail1 === 4 ? 320 : skullDetail1 === 2 ? 180 : 80;
    const rem1 = Math.max(320, target1 - skullTris1 - 140);
    const rOrc1 = Math.max(10, Math.min(46, Math.round(rem1 / 68)));

    const torso1 = createOrganicLoftGeo(
      [
        { pos: [center.x, minY + sy * 0.38, center.z], rx: sx * 0.24, rz: sz * 0.2 },
        { pos: [center.x, minY + sy * 0.62, center.z + sz * 0.03], rx: sx * 0.34, rz: sz * 0.26 },
        { pos: [center.x, minY + sy * 0.78, center.z], rx: sx * 0.26, rz: sz * 0.21 },
      ],
      rOrc1
    );
    parts1.push(paintVertexColor(torso1, primaryColor));

    const skull1 = createSkullGeo({ species: 'orc', detail: skullDetail1, width: sx * 0.19, height: sy * 0.13, depth: sz * 0.19 });
    skull1.translate(center.x, minY + sy * 0.9, center.z + sz * 0.05);
    parts1.push(paintVertexColor(skull1, primaryColor));

    const pauldron1 = new THREE.SphereGeometry(sx * 0.18, rOrc1, Math.max(5, Math.round(rOrc1 * 0.45)));
    pauldron1.translate(center.x - sx * 0.36, minY + sy * 0.74, center.z);
    parts1.push(paintVertexColor(pauldron1, 0x3b424d));

    for (const s of [-1, 1]) {
      const leg1 = createOrganicLoftGeo(
        [
          { pos: [center.x + s * sx * 0.16, minY + sy * 0.4, center.z], rx: sx * 0.12, rz: sz * 0.12 },
          { pos: [center.x + s * sx * 0.16, minY + sy * 0.22, center.z], rx: sx * 0.11, rz: sz * 0.11 },
          { pos: [center.x + s * sx * 0.16, minY + sy * 0.04, center.z], rx: sx * 0.1, rz: sz * 0.12 },
        ],
        Math.max(6, Math.round(rOrc1 * 0.6))
      );
      parts1.push(paintVertexColor(leg1, secondaryColor));
      const arm1 = createOrganicLoftGeo(
        [
          { pos: [center.x + s * sx * 0.36, minY + sy * 0.72, center.z], rx: sx * 0.11, rz: sz * 0.11 },
          { pos: [center.x + s * sx * 0.36, minY + sy * 0.54, center.z + sz * 0.02], rx: sx * 0.1, rz: sz * 0.1 },
          { pos: [center.x + s * sx * 0.36, minY + sy * 0.38, center.z + sz * 0.04], rx: sx * 0.09, rz: sz * 0.1 },
        ],
        Math.max(6, Math.round(rOrc1 * 0.55))
      );
      parts1.push(paintVertexColor(arm1, primaryColor));
    }
    const buckler1 = new THREE.CylinderGeometry(sx * 0.22, sx * 0.22, sx * 0.05, Math.max(8, Math.round(rOrc1 * 0.7)));
    buckler1.rotateZ(Math.PI / 2);
    buckler1.translate(center.x - sx * 0.44, minY + sy * 0.48, center.z + sz * 0.08);
    parts1.push(paintVertexColor(buckler1, secondaryColor));

    const cleaver1 = createBeveledAxeBladeGeo(sy * 0.34, sx * 0.22, sz * 0.03, false, true);
    cleaver1.translate(center.x + sx * 0.38, minY + sy * 0.42, center.z + sz * 0.34);
    parts1.push(paintVertexColor(cleaver1, 0x94a3b8));

    // LOD2 Orc (~10% tris): muscular torso + legs + pauldron + horned skull + cleaver wedge
    const skullDetail2 = target2 >= 500 ? 2 : 1;
    const skullTris2 = skullDetail2 === 2 ? 180 : 80;
    const rem2 = Math.max(120, target2 - skullTris2 - 36);
    const rOrc2 = Math.max(6, Math.min(28, Math.round(rem2 / 22)));
    const body2 = createOrganicLoftGeo(
      [
        { pos: [center.x, minY + sy * 0.38, center.z], rx: sx * 0.24, rz: sz * 0.2 },
        { pos: [center.x, minY + sy * 0.58, center.z], rx: sx * 0.28, rz: sz * 0.22 },
        { pos: [center.x, minY + sy * 0.76, center.z], rx: sx * 0.34, rz: sz * 0.24 },
      ],
      rOrc2
    );
    parts2.push(paintVertexColor(body2, primaryColor));
    for (const s of [-1, 1]) {
      const leg2 = createOrganicLoftGeo(
        [
          { pos: [center.x + s * sx * 0.16, minY + sy * 0.04, center.z], rx: sx * 0.1, rz: sz * 0.1 },
          { pos: [center.x + s * sx * 0.16, minY + sy * 0.38, center.z], rx: sx * 0.11, rz: sz * 0.11 },
        ],
        Math.max(5, Math.round(rOrc2 * 0.6))
      );
      parts2.push(paintVertexColor(leg2, secondaryColor));
    }
    const head2 = createSkullGeo({ species: 'orc', detail: skullDetail2, width: sx * 0.18, height: sy * 0.12, depth: sz * 0.18 });
    head2.translate(center.x, minY + sy * 0.9, center.z + sz * 0.04);
    parts2.push(paintVertexColor(head2, primaryColor));
    const pauld2 = new THREE.DodecahedronGeometry(sx * 0.16, 0);
    pauld2.translate(center.x - sx * 0.34, minY + sy * 0.74, center.z);
    parts2.push(paintVertexColor(pauld2, 0x3b424d));
    const cl2 = new THREE.BoxGeometry(sx * 0.04, sy * 0.24, sz * 0.28);
    cl2.translate(center.x + sx * 0.38, minY + sy * 0.42, center.z + sz * 0.3);
    parts2.push(paintVertexColor(cl2, 0x94a3b8));
  } else if (archetype === 'spider') {
    const abd1 = new THREE.SphereGeometry(sx * 0.28, Math.max(8, radial1), 7);
    abd1.scale(1.0, 0.85, 1.25);
    abd1.translate(center.x, minY + sy * 0.55, center.z - sz * 0.28);
    parts1.push(paintVertexColor(abd1, 0x1a1523));
    const tho1 = new THREE.SphereGeometry(sx * 0.2, Math.max(7, radial1), 6);
    tho1.translate(center.x, minY + sy * 0.48, center.z + sz * 0.22);
    parts1.push(paintVertexColor(tho1, 0x221b2d));
    const mark1 = new THREE.OctahedronGeometry(sx * 0.12, 0);
    mark1.scale(0.9, 0.3, 1.3);
    mark1.translate(center.x, minY + sy * 0.78, center.z - sz * 0.28);
    parts1.push(paintVertexColor(mark1, 0xe11d48));
    for (let i = 0; i < 4; i++) {
      const lz = (0.28 - i * 0.22) * sz;
      for (const s of [-1, 1]) {
        const leg1 = new THREE.BoxGeometry(sx * 0.48, sy * 0.08, sz * 0.06);
        leg1.rotateZ(s * 0.35);
        leg1.translate(center.x + s * sx * 0.36, minY + sy * 0.32, center.z + lz);
        parts1.push(paintVertexColor(leg1, i % 2 === 0 ? 0x1c1724 : 0x7f1d1d));
      }
    }
    const abd2 = new THREE.OctahedronGeometry(sx * 0.28, 0);
    abd2.scale(1.0, 0.75, 1.3);
    abd2.translate(center.x, minY + sy * 0.48, center.z - sz * 0.2);
    parts2.push(paintVertexColor(abd2, 0x1a1523));
    const xBarA = new THREE.BoxGeometry(sx * 0.92, sy * 0.08, sz * 0.12);
    xBarA.rotateY(0.45);
    xBarA.translate(center.x, minY + sy * 0.24, center.z);
    const xBarB = new THREE.BoxGeometry(sx * 0.92, sy * 0.08, sz * 0.12);
    xBarB.rotateY(-0.45);
    xBarB.translate(center.x, minY + sy * 0.24, center.z);
    parts2.push(paintVertexColor(xBarA, 0x7f1d1d), paintVertexColor(xBarB, 0x181220));
  } else if (archetype === 'wolf') {
    const body1 = createOrganicLoftGeo(
      [
        { pos: [center.x, minY + sy * 0.48, center.z - sz * 0.32], rx: sx * 0.2, rz: sy * 0.2 },
        { pos: [center.x, minY + sy * 0.56, center.z + sz * 0.06], rx: sx * 0.32, rz: sy * 0.3 },
        { pos: [center.x, minY + sy * 0.6, center.z + sz * 0.32], rx: sx * 0.24, rz: sy * 0.24 },
      ],
      radial1,
      'z'
    );
    parts1.push(paintVertexColor(body1, 0x454e59));
    const snout1 = new THREE.ConeGeometry(sx * 0.18, sz * 0.38, 6);
    snout1.rotateX(Math.PI * 0.48);
    snout1.translate(center.x, minY + sy * 0.68, center.z + sz * 0.44);
    parts1.push(paintVertexColor(snout1, 0x7e8994));
    const tail1 = new THREE.ConeGeometry(sx * 0.1, sz * 0.36, 5);
    tail1.rotateX(-Math.PI * 0.45);
    tail1.translate(center.x, minY + sy * 0.52, center.z - sz * 0.52);
    parts1.push(paintVertexColor(tail1, 0x909aa3));
    for (const s of [-1, 1]) {
      const ear1 = new THREE.ConeGeometry(sx * 0.07, sy * 0.2, 4);
      ear1.translate(center.x + s * sx * 0.14, minY + sy * 0.88, center.z + sz * 0.34);
      parts1.push(paintVertexColor(ear1, 0x454e59));
    }
    const qWolf2 = new THREE.BoxGeometry(sx * 0.44, sy * 0.38, sz * 0.78);
    qWolf2.translate(center.x, minY + sy * 0.48, center.z);
    parts2.push(paintVertexColor(qWolf2, 0x454e59));
  } else if (archetype === 'troll') {
    const hull1 = createOrganicLoftGeo(
      [
        { pos: [center.x, minY + sy * 0.05, center.z], rx: sx * 0.28, rz: sz * 0.24 },
        { pos: [center.x, minY + sy * 0.54, center.z], rx: sx * 0.42, rz: sz * 0.32 },
        { pos: [center.x, minY + sy * 0.82, center.z], rx: sx * 0.36, rz: sz * 0.28 },
      ],
      radial1
    );
    parts1.push(paintVertexColor(hull1, 0x594e38));
    const moss1 = new THREE.DodecahedronGeometry(sx * 0.22, 0);
    moss1.translate(center.x, minY + sy * 0.78, center.z - sz * 0.18);
    parts1.push(paintVertexColor(moss1, 0x3e5c29));
    const maul1 = new THREE.DodecahedronGeometry(sx * 0.18, 0);
    maul1.translate(center.x + sx * 0.42, minY + sy * 0.26, center.z + sz * 0.36);
    parts1.push(paintVertexColor(maul1, 0x4f5763));
    const hull2 = new THREE.DodecahedronGeometry(sx * 0.36, 0);
    hull2.scale(1.1, 1.35, 0.9);
    hull2.translate(center.x, minY + sy * 0.52, center.z);
    parts2.push(paintVertexColor(hull2, 0x594e38));
  } else if (archetype === 'mummy') {
    const body1 = createOrganicLoftGeo(
      [
        { pos: [center.x, minY + sy * 0.04, center.z], rx: sx * 0.22, rz: sz * 0.18 },
        { pos: [center.x, minY + sy * 0.54, center.z], rx: sx * 0.28, rz: sz * 0.22 },
        { pos: [center.x, minY + sy * 0.84, center.z], rx: sx * 0.24, rz: sz * 0.22 },
      ],
      radial1
    );
    parts1.push(paintVertexColor(body1, 0xc7b380));
    const crown1 = new THREE.BoxGeometry(sx * 0.48, sy * 0.24, sz * 0.38);
    crown1.translate(center.x, minY + sy * 0.88, center.z);
    parts1.push(paintVertexColor(crown1, 0xca8a28));
    const body2 = new THREE.CylinderGeometry(sx * 0.22, sx * 0.2, sy * 0.88, Math.max(6, radial2));
    body2.translate(center.x, minY + sy * 0.48, center.z);
    parts2.push(paintVertexColor(body2, 0xc7b380));
  } else if (archetype === 'demon') {
    const body1 = createOrganicLoftGeo(
      [
        { pos: [center.x, minY + sy * 0.06, center.z], rx: sx * 0.24, rz: sz * 0.2 },
        { pos: [center.x, minY + sy * 0.58, center.z], rx: sx * 0.36, rz: sz * 0.26 },
        { pos: [center.x, minY + sy * 0.88, center.z], rx: sx * 0.22, rz: sz * 0.2 },
      ],
      radial1
    );
    parts1.push(paintVertexColor(body1, 0x4a1219));
    for (const s of [-1, 1]) {
      const wing1 = new THREE.BoxGeometry(sx * 0.65, sy * 0.42, sz * 0.06);
      wing1.rotateZ(s * 0.24);
      wing1.translate(center.x + s * sx * 0.54, minY + sy * 0.68, center.z - sz * 0.16);
      const horn1 = new THREE.ConeGeometry(sx * 0.07, sy * 0.34, 5);
      horn1.rotateZ(-s * 0.35);
      horn1.translate(center.x + s * sx * 0.2, minY + sy * 1.02, center.z);
      parts1.push(paintVertexColor(wing1, 0x240b12), paintVertexColor(horn1, 0x201d29));
    }
    const core1 = new THREE.BoxGeometry(sx * 0.08, sy * 0.24, sz * 0.08);
    core1.translate(center.x, minY + sy * 0.62, center.z + sz * 0.22);
    parts1.push(paintVertexColor(core1, 0xff5500));
    const d2Body = createOrganicLoftGeo(
      [
        { pos: [center.x, minY + sy * 0.08, center.z], rx: sx * 0.22, rz: sz * 0.18 },
        { pos: [center.x, minY + sy * 0.58, center.z], rx: sx * 0.34, rz: sz * 0.22 },
        { pos: [center.x, minY + sy * 0.88, center.z], rx: sx * 0.2, rz: sz * 0.18 },
      ],
      6
    );
    const d2Head = new THREE.SphereGeometry(sx * 0.17, 6, 5);
    d2Head.translate(center.x, minY + sy * 0.96, center.z);
    parts2.push(paintVertexColor(d2Body, 0x3b1018), paintVertexColor(d2Head, 0x2c0c12));
    for (const s of [-1, 1]) {
      const d2Wing = new THREE.BoxGeometry(sx * 0.62, sy * 0.36, sz * 0.06);
      d2Wing.rotateZ(s * 0.28);
      d2Wing.translate(center.x + s * sx * 0.52, minY + sy * 0.68, center.z - sz * 0.14);
      const d2Horn = new THREE.ConeGeometry(sx * 0.06, sy * 0.28, 4);
      d2Horn.rotateZ(-s * 0.32);
      d2Horn.translate(center.x + s * sx * 0.16, minY + sy * 1.12, center.z);
      parts2.push(paintVertexColor(d2Wing, 0x200a10), paintVertexColor(d2Horn, 0x1a1722));
    }
  } else if (isQuadruped) {
    const torso = createOrganicLoftGeo(
      [
        { pos: [center.x, minY + sy * 0.48, center.z - sz * 0.32], rx: sx * 0.26, rz: sy * 0.26 },
        { pos: [center.x, minY + sy * 0.56, center.z], rx: sx * 0.34, rz: sy * 0.34 },
        { pos: [center.x, minY + sy * 0.54, center.z + sz * 0.3], rx: sx * 0.26, rz: sy * 0.26 },
      ],
      radial1,
      'z'
    );
    parts1.push(paintVertexColor(torso, primaryColor));
    const head = new THREE.ConeGeometry(sx * 0.22, sz * 0.42, Math.max(6, radial1));
    head.rotateX(Math.PI * 0.46);
    head.translate(center.x, minY + sy * 0.62, center.z + sz * 0.4);
    parts1.push(paintVertexColor(head, secondaryColor));
    for (const lx of [-0.26, 0.26]) {
      for (const lz of [-0.24, 0.24]) {
        const leg = createTaperedTubeGeo(
          [
            [center.x + lx * sx, minY + sy * 0.42, center.z + lz * sz],
            [center.x + lx * sx, minY + sy * 0.04, center.z + lz * sz],
          ],
          sx * 0.08,
          sx * 0.05,
          3,
          Math.max(5, Math.round(radial1 * 0.5))
        );
        parts1.push(paintVertexColor(leg, secondaryColor));
      }
    }
    const q2 = createOrganicLoftGeo(
      [
        { pos: [center.x, minY + sy * 0.42, center.z - sz * 0.35], rx: sx * 0.22, rz: sy * 0.22 },
        { pos: [center.x, minY + sy * 0.5, center.z], rx: sx * 0.34, rz: sy * 0.32 },
        { pos: [center.x, minY + sy * 0.48, center.z + sz * 0.36], rx: sx * 0.16, rz: sy * 0.18 },
      ],
      radial2,
      'z'
    );
    parts2.push(paintVertexColor(q2, primaryColor));
  } else {
    const hull = createOrganicLoftGeo(
      [
        { pos: [center.x, minY + sy * 0.04, center.z], rx: sx * 0.24, rz: sz * 0.2 },
        { pos: [center.x, minY + sy * 0.42, center.z], rx: sx * 0.22, rz: sz * 0.18 },
        { pos: [center.x, minY + sy * 0.72, center.z], rx: sx * 0.34, rz: sz * 0.24 },
        { pos: [center.x, minY + sy * 0.92, center.z + sz * 0.02], rx: sx * 0.18, rz: sz * 0.18 },
      ],
      radial1
    );
    parts1.push(paintVertexColor(hull, primaryColor));
    for (const s of [-1, 1]) {
      const arm = createTaperedTubeGeo(
        [
          [center.x + s * sx * 0.34, minY + sy * 0.72, center.z],
          [center.x + s * sx * 0.36, minY + sy * 0.34, center.z + sz * 0.06],
        ],
        sx * 0.09,
        sx * 0.06,
        3,
        Math.max(5, Math.round(radial1 * 0.5))
      );
      parts1.push(paintVertexColor(arm, secondaryColor));
    }

    const hull2 = createOrganicLoftGeo(
      [
        { pos: [center.x, minY + sy * 0.04, center.z], rx: sx * 0.24, rz: sz * 0.18 },
        { pos: [center.x, minY + sy * 0.55, center.z], rx: sx * 0.32, rz: sz * 0.22 },
        { pos: [center.x, minY + sy * 0.9, center.z], rx: sx * 0.16, rz: sz * 0.16 },
      ],
      radial2
    );
    parts2.push(paintVertexColor(hull2, primaryColor));
    const head2 = new THREE.DodecahedronGeometry(Math.min(sx, sy) * 0.18, 0);
    head2.translate(center.x, minY + sy * 0.9, center.z + sz * 0.04);
    parts2.push(paintVertexColor(head2, accentColor));
  }

  const mergedLod1 = mergeGeometries(parts1, false) ?? paintVertexColor(new THREE.BoxGeometry(sx, sy, sz), primaryColor);
  parts1.forEach((g) => g.dispose());
  mergedLod1.computeBoundingSphere();
  mergedLod1.userData = { sharedCached: true };

  const mergedLod2 = mergeGeometries(parts2, false) ?? paintVertexColor(new THREE.OctahedronGeometry(0.5, 0), primaryColor);
  parts2.forEach((g) => g.dispose());
  mergedLod2.computeBoundingSphere();
  mergedLod2.userData = { sharedCached: true };

  return { lod1Geo: mergedLod1, lod2Geo: mergedLod2 };
}

const monsterPrototypeCache = new WeakMap<
  ProceduralMaterialLibrary,
  Map<string, CachedMonsterPrototype>
>();

function getChildPath(root: THREE.Object3D, target: THREE.Object3D | undefined): number[] | undefined {
  if (!target) return undefined;
  const path: number[] = [];
  let cur: THREE.Object3D | null = target;
  while (cur && cur !== root) {
    const parent: THREE.Object3D | null = cur.parent;
    if (!parent) return undefined;
    const idx = parent.children.indexOf(cur);
    if (idx < 0) return undefined;
    path.push(idx);
    cur = parent;
  }
  if (cur !== root) return undefined;
  return path.reverse();
}

function resolveChildPath(root: THREE.Object3D, path: number[] | undefined): THREE.Object3D | undefined {
  if (!path) return undefined;
  let cur: THREE.Object3D = root;
  for (let i = 0; i < path.length; i++) {
    const next = cur.children[path[i]];
    if (!next) return undefined;
    cur = next;
  }
  return cur;
}

let _sharedBossAuraGeo: THREE.RingGeometry | null = null;
let _sharedBossAuraMat: THREE.MeshBasicMaterial | null = null;
let _sharedEliteAuraMat: THREE.MeshBasicMaterial | null = null;

function getSharedBossAuraGeo(): THREE.RingGeometry {
  if (!_sharedBossAuraGeo) {
    _sharedBossAuraGeo = new THREE.RingGeometry(0.72, 1.0, 24);
  }
  return _sharedBossAuraGeo;
}

function getSharedBossAuraMat(): THREE.MeshBasicMaterial {
  if (!_sharedBossAuraMat) {
    _sharedBossAuraMat = new THREE.MeshBasicMaterial({
      color: 0xff451a,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }
  return _sharedBossAuraMat;
}

function getSharedEliteAuraMat(): THREE.MeshBasicMaterial {
  if (!_sharedEliteAuraMat) {
    _sharedEliteAuraMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }
  return _sharedEliteAuraMat;
}

function clonePrototypeMonsterRig(
  proto: CachedMonsterPrototype,
  libs: ProceduralMaterialLibrary,
  entityId: string,
  skipContactShadow = false
): AnimatedActorRig {
  const group = new THREE.Group();
  const body = proto.body.clone(true) as THREE.Group;

  // Per-instance blood/grime/wetness shader uniform ref shared across this monster's cloned materials
  const damageWeatherUniform: DamageWeatherUniformRef = {
    value: new THREE.Vector3(0, 0.14, 0),
  };

  // Clone ONLY hit-flashable materials per instance so each monster flashes red & weathers independently;
  // all geometries and non-flashing shared materials stay 100% shared across instances!
  const clonedHitMap = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  const hitMaterials: THREE.MeshStandardMaterial[] = [];
  const realisticExtras: THREE.Object3D[] = [];

  body.traverse((obj) => {
    if (
      obj.name === 'realisticBossAura' ||
      obj.name === 'realisticBossHalo' ||
      obj.name === 'realisticCloth'
    ) {
      realisticExtras.push(obj);
    }
    if (obj instanceof THREE.Mesh) {
      const m = obj.material;
      if (!Array.isArray(m) && proto.hitMaterialSet.has(m)) {
        let cloned = clonedHitMap.get(m);
        if (!cloned) {
          cloned = (m as THREE.MeshStandardMaterial).clone();
          applyDamageWeatherShader(cloned, damageWeatherUniform);
          clonedHitMap.set(m, cloned);
          hitMaterials.push(cloned);
        }
        obj.material = cloned;
      }
    }
  });

  const torso = resolveChildPath(body, proto.partPaths.torso);
  const head = resolveChildPath(body, proto.partPaths.head);
  const leftLeg = resolveChildPath(body, proto.partPaths.leftLeg);
  const rightLeg = resolveChildPath(body, proto.partPaths.rightLeg);
  const leftKnee = resolveChildPath(body, proto.partPaths.leftKnee);
  const rightKnee = resolveChildPath(body, proto.partPaths.rightKnee);
  const leftArm = resolveChildPath(body, proto.partPaths.leftArm);
  const rightArm = resolveChildPath(body, proto.partPaths.rightArm);
  const leftElbow = resolveChildPath(body, proto.partPaths.leftElbow);
  const rightElbow = resolveChildPath(body, proto.partPaths.rightElbow);
  const leftHand = resolveChildPath(body, proto.partPaths.leftHand);
  const rightHand = resolveChildPath(body, proto.partPaths.rightHand);
  const wingL = resolveChildPath(body, proto.partPaths.wingL);
  const wingR = resolveChildPath(body, proto.partPaths.wingR);
  const wings: [THREE.Object3D, THREE.Object3D] | undefined = wingL && wingR ? [wingL, wingR] : undefined;
  const tail = resolveChildPath(body, proto.partPaths.tail);

  // Build 3-level THREE.LOD (LOD0 articulated 0-18m, LOD1 simplified hull 18-36m, LOD2 low-poly proxy 36m+)
  const lod = new THREE.LOD();
  lod.autoUpdate = false;
  const lod1Object = new THREE.Mesh(proto.lod1Geo, proto.lod1Mat);
  const lod2Object = new THREE.Mesh(proto.lod2Geo, proto.lod2Mat);
  lod.addLevel(body, 0);
  lod.addLevel(lod1Object, 18);
  lod.addLevel(lod2Object, 36);
  group.add(lod);

  if (!skipContactShadow) {
    addContactShadow(group, 0.92 * proto.baseScale, libs.contactShadow);
  }

  // Lightweight glowing aura ring for bosses & elites (visual only, zero per-frame allocations)
  const tplInfo = MONSTER_TEMPLATES[proto.templateId];
  const isBoss = Boolean(tplInfo?.isBoss);
  const isElite = proto.templateId.includes('_elite');
  if (!skipContactShadow && (isBoss || isElite)) {
    const auraGeo = getSharedBossAuraGeo();
    const auraMat = isBoss ? getSharedBossAuraMat() : getSharedEliteAuraMat();
    const auraRing = new THREE.Mesh(auraGeo, auraMat);
    const radiusScale = Math.max(1.15, proto.baseScale * (isBoss ? 1.15 : 0.92));
    auraRing.rotation.x = -Math.PI / 2;
    auraRing.position.y = 0.08;
    auraRing.scale.set(radiusScale, radiusScale, 1);
    auraRing.userData.baseScale = radiusScale;
    auraRing.raycast = () => {};
    group.add(auraRing);
    group.userData.bossAura = auraRing;
  }
  const hitProxy = createHitProxy(1.25 * proto.baseScale, 2.4 * proto.baseScale, {
    entityType: 'monster',
    entityId,
  });
  group.add(hitProxy);

  const rig: AnimatedActorRig = {
    group,
    body,
    lod,
    lod1Object,
    lod2Object,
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
    wings,
    tail,
    hitProxy,
    hitMaterials,
    damageWeatherUniform,
    attackAnim: 0,
    attackVariant: 0,
    hitAnim: 0,
    deathAnim: 0,
    spawnAnim: 1.0,
    moveBlend: 0,
    runBlend: 0,
    animPhase: Math.random() * Math.PI * 2,
    isQuadruped: proto.isQuadruped,
    motionType: proto.motionType,
    speciesAnim: proto.speciesAnim,
    realisticExtras: realisticExtras.length > 0 ? realisticExtras : undefined,
    realisticHeadYaw: 0,
    baseScale: proto.baseScale,
  };

  tryHydrateMonsterGltfRig(proto.templateId, body, (state) => {
    rig.mixer = state.mixer;
    rig.actions = state.actions;
    rig.activeActionKey = state.activeKey;
  });

  return rig;
}

export function disposeActorRig(rig: AnimatedActorRig, libs: ProceduralMaterialLibrary) {
  const sharedMats = new Set<THREE.Material>([
    SHARED_HIT_PROXY_MAT,
    libs.cobblestone,
    libs.stoneWall,
    libs.timber,
    libs.woodFloor,
    libs.roofTile,
    libs.roofSlate,
    libs.ruinSandstone,
    libs.caveObsidian,
    libs.bark,
    libs.grassGround,
    libs.dirtGround,
    libs.sandGround,
    libs.basaltGround,
    libs.stoneStairs,
    libs.rockMat,
    libs.water,
    libs.contactShadow,
    libs.goldMetal,
    libs.steelMetal,
    libs.darkIron,
    libs.furMat,
    libs.trollHideMat,
    libs.orcSkinMat,
    libs.ratSkinMat,
    libs.bladeDamascusMat,
    libs.leatherMat,
    libs.chainmailMat,
    libs.clothMat,
    libs.velvetClothMat,
    libs.skinTemplateMat,
    libs.hairTemplateMat,
    libs.plasterTimberMat,
    libs.litWindowMat,
    libs.leafFoliageMat,
    libs.caveRockMat,
    libs.lanternGlowMat,
    libs.flameGlowMat,
    libs.carvedStoneMat,
    libs.carvedTrimMat,
    libs.bronzeMetal,
    libs.crimsonSteel,
    libs.emeraldScaleMat,
    libs.silverSteel,
    libs.obsidianSteel,
    libs.darkLeatherMat,
    libs.boneMat,
    libs.weatheredBoneMat,
    libs.aetherMarbleMat,
    libs.aetherRoofAzureMat,
    libs.mossBarkMat,
    libs.frostRockMat,
    libs.magmaRockMat,
  ]);
  rig.group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (
        obj.geometry &&
        obj.geometry !== SHARED_SHADOW_GEO &&
        obj.geometry !== SHARED_HIT_PROXY_GEO &&
        !obj.geometry.userData?.sharedCached
      ) {
        obj.geometry.dispose();
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && !sharedMats.has(m) && !m.userData?.sharedCached) {
          m.dispose();
        }
      }
    }
  });
}

function makeClothMat(
  libs: ProceduralMaterialLibrary,
  colorHex: number,
  velvet = false
): THREE.MeshStandardMaterial {
  const m = (velvet ? libs.velvetClothMat : libs.clothMat).clone();
  m.color.setHex(colorHex);
  m.userData = {
    ...m.userData,
    sharedCached: false,
    pbrCached: false,
    origNormalMap: (velvet ? libs.velvetClothMat : libs.clothMat).userData?.origNormalMap ?? m.normalMap,
    origBumpMap: (velvet ? libs.velvetClothMat : libs.clothMat).userData?.origBumpMap ?? m.bumpMap,
    origRoughMap: (velvet ? libs.velvetClothMat : libs.clothMat).userData?.origRoughMap ?? m.roughnessMap,
    origNormalScale: ((velvet ? libs.velvetClothMat : libs.clothMat).userData?.origNormalScale ?? m.normalScale).clone(),
    origEnvIntensity: (velvet ? libs.velvetClothMat : libs.clothMat).userData?.origEnvIntensity ?? m.envMapIntensity,
  };
  libs.applyQualityMapToMaterial(m);
  return m;
}

function makeSkinMat(libs: ProceduralMaterialLibrary, skinHex: number): THREE.MeshStandardMaterial {
  const base = libs.skinTemplateMat;
  const m = base.clone();
  m.color.setHex(skinHex);
  m.userData = {
    ...m.userData,
    sharedCached: false,
    pbrCached: true,
    origNormalMap: base.userData?.origNormalMap ?? m.normalMap,
    origBumpMap: base.userData?.origBumpMap ?? m.bumpMap,
    origRoughMap: base.userData?.origRoughMap ?? m.roughnessMap,
    origNormalScale: (base.userData?.origNormalScale ?? m.normalScale).clone(),
    origEnvIntensity: base.userData?.origEnvIntensity ?? m.envMapIntensity,
  };
  libs.applyQualityMapToMaterial(m);
  return m;
}

function makeHairMat(libs: ProceduralMaterialLibrary, hairHex: number): THREE.MeshStandardMaterial {
  const base = libs.hairTemplateMat;
  const m = base.clone();
  m.color.setHex(hairHex);
  m.userData = {
    ...m.userData,
    sharedCached: false,
    pbrCached: true,
    origNormalMap: base.userData?.origNormalMap ?? m.normalMap,
    origBumpMap: base.userData?.origBumpMap ?? m.bumpMap,
    origRoughMap: base.userData?.origRoughMap ?? m.roughnessMap,
    origNormalScale: (base.userData?.origNormalScale ?? m.normalScale).clone(),
    origEnvIntensity: base.userData?.origEnvIntensity ?? m.envMapIntensity,
  };
  libs.applyQualityMapToMaterial(m);
  return m;
}

/**
 * Realistic Dark-Fantasy MMORPG Player Character (~1.93m adult proportions, 1:7.6 head-to-body ratio):
 * Articulated two-bone shoulders/elbows/wrists/hips/knees, PBR forged metal/leather/cloth/skin/hair,
 * distinct class silhouettes for Knight, Sorcerer (Mage), Druid, and Paladin, and equipment-driven visuals.
 */
export function createCharacterModel(
  vocation: VocationId,
  libs: ProceduralMaterialLibrary,
  entityId: string,
  isSelf: boolean,
  equipment: CharacterEquipmentVisuals = {}
): AnimatedActorRig {
  const voc = VOCATIONS[vocation];
  const isLowDetail = Boolean(equipment.lowDetail);
  const seg = (n: number, min = 4) => (isLowDetail ? Math.max(min, Math.round(n * 0.5)) : n);
  const resolvedAppearance = sanitizeAppearance(equipment.appearance, vocation);
  const skinHex = APPEARANCE_PRESETS.skinTone[resolvedAppearance.skinTone].num;
  const hairHex = APPEARANCE_PRESETS.hairColor[resolvedAppearance.hairColor].num;
  const cloakPresetHex = APPEARANCE_PRESETS.cloakAccent[resolvedAppearance.cloakAccent].num;
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  if (!equipment.skipContactShadow) {
    addContactShadow(group, 0.78, libs.contactShadow);
  }

  const armorId = equipment.armorId;
  const legsId = equipment.legsId;
  const bootsId = equipment.bootsId;
  const isKnight = vocation === 'knight';
  const isSorcerer = vocation === 'sorcerer';
  const isDruid = vocation === 'druid';
  const isPaladin = vocation === 'paladin';

  // Differentiate base vestments cleanly across Sorcerer vs Druid even when sharing blue_robe
  let armorColor = armorId
    ? isKnight
      ? 0x7e8997
      : voc.armorColor
    : isSorcerer
    ? 0x261d34
    : isDruid
    ? 0x243b30
    : isPaladin
    ? 0x2f3a48
    : 0x3f3731;
  let armorRough = armorId ? 0.58 : 0.88;
  let armorMetal = armorId ? 0.2 : 0.04;
  let cloakColor = equipment.appearance?.cloakAccent
    ? cloakPresetHex
    : isKnight
    ? 0x6c191d
    : voc.cloakColor;

  if (armorId === 'dragon_scale_mail') {
    armorColor = 0x195c3c;
    armorRough = 0.28;
    armorMetal = 0.66;
    cloakColor = equipment.appearance?.cloakAccent ? cloakPresetHex : 0x113827;
  } else if (armorId === 'dragon_armor') {
    armorColor = 0x6f1919;
    armorRough = 0.26;
    armorMetal = 0.78;
    cloakColor = equipment.appearance?.cloakAccent ? cloakPresetHex : 0x4f1010;
  } else if (armorId === 'sovereign_plate') {
    armorColor = 0xd2dbe6;
    armorRough = 0.16;
    armorMetal = 0.95;
    cloakColor = equipment.appearance?.cloakAccent ? cloakPresetHex : 0x7e1616;
  } else if (armorId === 'sunfire_cuirass') {
    armorColor = 0x993815;
    armorRough = 0.2;
    armorMetal = 0.9;
    cloakColor = equipment.appearance?.cloakAccent ? cloakPresetHex : 0x6c2511;
  } else if (armorId === 'shadow_mail') {
    armorColor = 0x22262e;
    armorRough = 0.28;
    armorMetal = 0.9;
    cloakColor = equipment.appearance?.cloakAccent ? cloakPresetHex : 0x29255a;
  } else if (armorId === 'knight_armor') {
    armorColor = 0xc3cedc;
    armorRough = 0.18;
    armorMetal = 0.94;
    cloakColor = equipment.appearance?.cloakAccent ? cloakPresetHex : 0x6b161b;
  } else if (armorId === 'plate_armor') {
    armorColor = 0x8692a2;
    armorRough = 0.25;
    armorMetal = 0.9;
  } else if (armorId === 'celestial_hunter_mail') {
    armorColor = 0xa88139;
    armorRough = 0.26;
    armorMetal = 0.84;
    cloakColor = equipment.appearance?.cloakAccent ? cloakPresetHex : 0x1b3469;
  } else if (armorId === 'ranger_scale_hauberk') {
    armorColor = 0x354f16;
    armorRough = 0.44;
    armorMetal = 0.54;
    cloakColor = equipment.appearance?.cloakAccent ? cloakPresetHex : 0x154025;
  } else if (armorId === 'scale_armor') {
    armorColor = 0x966e3d;
    armorRough = 0.36;
    armorMetal = 0.78;
  } else if (armorId === 'chain_armor') {
    armorColor = 0x636c79;
    armorRough = 0.42;
    armorMetal = 0.78;
  } else if (armorId === 'astral_sovereign_mantle') {
    armorColor = 0x24245e;
    armorRough = 0.68;
    armorMetal = 0.16;
    cloakColor = equipment.appearance?.cloakAccent ? cloakPresetHex : 0x342f87;
  } else if (armorId === 'pyromancer_robe') {
    armorColor = 0x63181b;
    armorRough = 0.72;
    armorMetal = 0.1;
    cloakColor = equipment.appearance?.cloakAccent ? cloakPresetHex : 0x8f1d1d;
  } else if (armorId === 'apprentice_robe') {
    armorColor = 0x4f1a2c;
    armorRough = 0.78;
    armorMetal = 0.06;
    cloakColor = equipment.appearance?.cloakAccent ? cloakPresetHex : 0x751822;
  } else if (armorId === 'elderfang_mantle') {
    armorColor = 0x164429;
    armorRough = 0.74;
    armorMetal = 0.12;
    cloakColor = equipment.appearance?.cloakAccent ? cloakPresetHex : 0x0d4f3a;
  } else if (armorId === 'grovekeeper_vestment') {
    armorColor = 0x1b4d31;
    armorRough = 0.76;
    armorMetal = 0.08;
    cloakColor = equipment.appearance?.cloakAccent ? cloakPresetHex : 0x12543d;
  } else if (armorId === 'mossweave_robe') {
    armorColor = 0x294433;
    armorRough = 0.82;
    armorMetal = 0.04;
    cloakColor = equipment.appearance?.cloakAccent ? cloakPresetHex : 0x1a4732;
  } else if (armorId === 'silkspun_robe') {
    armorColor = 0x28134d;
    armorRough = 0.68;
    armorMetal = 0.12;
    cloakColor = equipment.appearance?.cloakAccent ? cloakPresetHex : 0x471c6b;
  } else if (armorId === 'blue_robe') {
    if (isDruid) {
      armorColor = 0x204232;
      armorRough = 0.82;
      armorMetal = 0.05;
      cloakColor = equipment.appearance?.cloakAccent ? cloakPresetHex : 0x1c4a35;
    } else {
      armorColor = 0x1c284f;
      armorRough = 0.76;
      armorMetal = 0.08;
      cloakColor = equipment.appearance?.cloakAccent ? cloakPresetHex : 0x5c192b;
    }
  } else if (armorId === 'aetherforged_plate') {
    armorColor = 0x263a5c;
    armorRough = 0.2;
    armorMetal = 0.9;
    cloakColor = equipment.appearance?.cloakAccent ? cloakPresetHex : 0x164e63;
  } else if (armorId === 'darkwood_warden_mantle') {
    armorColor = 0x1d3b2d;
    armorRough = 0.68;
    armorMetal = 0.16;
    cloakColor = equipment.appearance?.cloakAccent ? cloakPresetHex : 0x2d1b4e;
  } else if (armorId === 'studded_armor') {
    armorColor = 0x473324;
    armorRough = 0.72;
    armorMetal = 0.18;
  } else if (armorId === 'leather_armor') {
    armorColor = 0x553823;
    armorRough = 0.74;
    armorMetal = 0.08;
  }

  const isHeavyPlate =
    armorId === 'plate_armor' ||
    armorId === 'knight_armor' ||
    armorId === 'dragon_armor' ||
    armorId === 'dragon_scale_mail' ||
    armorId === 'sovereign_plate' ||
    armorId === 'sunfire_cuirass' ||
    armorId === 'shadow_mail' ||
    armorId === 'aetherforged_plate';
  const isMediumMail =
    armorId === 'chain_armor' ||
    armorId === 'scale_armor' ||
    armorId === 'ranger_scale_hauberk' ||
    armorId === 'celestial_hunter_mail';
  const isRobeArmor =
    armorId === 'blue_robe' ||
    armorId === 'apprentice_robe' ||
    armorId === 'pyromancer_robe' ||
    armorId === 'astral_sovereign_mantle' ||
    armorId === 'mossweave_robe' ||
    armorId === 'grovekeeper_vestment' ||
    armorId === 'elderfang_mantle' ||
    armorId === 'silkspun_robe' ||
    armorId === 'darkwood_warden_mantle';
  const isLeatherArmor = armorId === 'leather_armor' || armorId === 'studded_armor';

  const dynamicMaterials: THREE.MeshStandardMaterial[] = [];

  let armorMat: THREE.MeshStandardMaterial;
  if (isHeavyPlate || isMediumMail) {
    const baseMetalTex =
      armorId === 'chain_armor' || armorId === 'shadow_mail' ? libs.chainmailMat : libs.steelMetal;
    armorMat = new THREE.MeshStandardMaterial({
      color: armorColor,
      map: baseMetalTex.map,
      normalMap: baseMetalTex.userData?.origNormalMap ?? baseMetalTex.normalMap,
      normalScale: new THREE.Vector2(
        armorId === 'scale_armor' ||
        armorId === 'dragon_scale_mail' ||
        armorId === 'ranger_scale_hauberk' ||
        armorId === 'celestial_hunter_mail'
          ? 1.05
          : 0.78,
        armorId === 'scale_armor' ||
        armorId === 'dragon_scale_mail' ||
        armorId === 'ranger_scale_hauberk' ||
        armorId === 'celestial_hunter_mail'
          ? 1.05
          : 0.78
      ),
      bumpMap: baseMetalTex.userData?.origBumpMap ?? baseMetalTex.bumpMap,
      bumpScale: 0.055,
      roughnessMap: baseMetalTex.userData?.origRoughMap ?? baseMetalTex.roughnessMap,
      roughness: armorRough,
      metalness: armorMetal,
    });
    libs.applyQualityMapToMaterial(armorMat);
    dynamicMaterials.push(armorMat);
  } else if (isLeatherArmor) {
    const baseLth = libs.leatherMat;
    armorMat = new THREE.MeshStandardMaterial({
      color: armorColor,
      map: baseLth.map,
      normalMap: baseLth.userData?.origNormalMap ?? baseLth.normalMap,
      normalScale: new THREE.Vector2(0.88, 0.88),
      bumpMap: baseLth.userData?.origBumpMap ?? baseLth.bumpMap,
      bumpScale: 0.08,
      roughnessMap: baseLth.userData?.origRoughMap ?? baseLth.roughnessMap,
      roughness: armorRough,
      metalness: armorMetal,
    });
    libs.applyQualityMapToMaterial(armorMat);
    dynamicMaterials.push(armorMat);
  } else {
    armorMat = makeClothMat(libs, armorColor, isSorcerer);
    dynamicMaterials.push(armorMat);
  }

  const makeTrackedCloth = (hex: number, velvet = false) => {
    const m = makeClothMat(libs, hex, velvet);
    dynamicMaterials.push(m);
    return m;
  };

  const tunicMat = isLowDetail
    ? armorMat
    : isHeavyPlate
    ? libs.chainmailMat
    : legsId === 'knight_legs' || legsId === 'sovereign_greaves'
    ? libs.silverSteel
    : legsId === 'plate_legs'
    ? libs.steelMetal
    : legsId === 'hunter_greaves'
    ? libs.bronzeMetal
    : legsId === 'manaweave_legs'
    ? makeTrackedCloth(0x1b2b59, true)
    : legsId === 'grove_legs'
    ? makeTrackedCloth(0x1b4630)
    : legsId === 'leather_legs'
    ? libs.leatherMat
    : isKnight
    ? makeTrackedCloth(0x282c34)
    : isPaladin
    ? makeTrackedCloth(0x2e2a25)
    : makeTrackedCloth(0x222630);

  const legArmorMat = isLowDetail
    ? armorMat
    : legsId === 'knight_legs' || legsId === 'sovereign_greaves'
    ? libs.silverSteel
    : legsId === 'plate_legs'
    ? libs.steelMetal
    : legsId === 'hunter_greaves'
    ? libs.darkLeatherMat
    : legsId === 'manaweave_legs'
    ? makeTrackedCloth(0x1c2c5c, true)
    : legsId === 'grove_legs'
    ? makeTrackedCloth(0x19422c)
    : legsId === 'leather_legs'
    ? libs.leatherMat
    : isKnight
    ? libs.chainmailMat
    : isPaladin
    ? libs.darkLeatherMat
    : makeTrackedCloth(0x21242d);

  const cloakMat = makeTrackedCloth(cloakColor, isSorcerer);
  const skinMat = makeSkinMat(libs, skinHex);
  dynamicMaterials.push(skinMat);

  const isWindstride = bootsId === 'boots_of_haste' || bootsId === 'swiftwind_boots';
  const isSteelBoots = bootsId === 'steel_boots' || bootsId === 'sovereign_sabatons';
  const isLeatherBoots = bootsId === 'leather_boots';
  const bootMat =
    bootsId === 'boots_of_haste'
      ? libs.crimsonSteel
      : bootsId === 'swiftwind_boots'
      ? libs.bronzeMetal
      : bootsId === 'sovereign_sabatons'
      ? libs.silverSteel
      : bootsId === 'astral_boots'
      ? makeTrackedCloth(0x1b3778, true)
      : bootsId === 'grove_boots'
      ? makeTrackedCloth(0x1a5435)
      : isSteelBoots
      ? libs.silverSteel
      : isLeatherBoots
      ? libs.leatherMat
      : isKnight
      ? libs.darkIron
      : libs.darkLeatherMat;

  const hitMaterials: THREE.MeshStandardMaterial[] = [armorMat, cloakMat, skinMat];

  // 1. Two-Bone Articulated Realistic Adult Legs (Hip y=0.98, Knee y=-0.46, Ground=0.00)
  const makeLeg = (xOff: number): { hip: THREE.Group; knee: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(xOff, 0.98, 0);

    const thighGeo = createOrganicLoftGeo(
      [
        { pos: [0, 0.02, 0], rx: 0.104, rz: 0.11 },
        { pos: [0, -0.18, 0.01], rx: 0.094, rz: 0.102, frontBulge: 0.014 },
        { pos: [0, -0.38, 0.004], rx: 0.074, rz: 0.078 },
        { pos: [0, -0.46, 0], rx: 0.066, rz: 0.07 },
      ],
      seg(12, 6)
    );
    const thigh = new THREE.Mesh(thighGeo, legArmorMat);
    thigh.castShadow = true;
    hip.add(thigh);

    // Knee pivot at -0.46 from hip -> world y = 0.52
    const knee = new THREE.Group();
    knee.position.set(0, -0.46, 0);
    hip.add(knee);

    if (legsId || isHeavyPlate || isMediumMail) {
      const kneeGeo = createOrganicLoftGeo(
        [
          { pos: [0, -0.045, 0.015], rx: 0.068, rz: 0.06, frontBulge: 0.022 },
          { pos: [0, 0.005, 0.024], rx: 0.078, rz: 0.07, frontBulge: 0.032 },
          { pos: [0, 0.05, 0.015], rx: 0.068, rz: 0.06, frontBulge: 0.02 },
        ],
        seg(10, 5)
      );
      const kneeMat = isLowDetail
        ? bootMat
        : legsId === 'knight_legs' || legsId === 'sovereign_greaves'
        ? libs.goldMetal
        : legsId === 'plate_legs' || isHeavyPlate
        ? libs.steelMetal
        : legsId === 'hunter_greaves'
        ? libs.bronzeMetal
        : legsId === 'manaweave_legs' || legsId === 'grove_legs'
        ? libs.goldMetal
        : libs.darkLeatherMat;
      const kneeCop = new THREE.Mesh(kneeGeo, kneeMat);
      knee.add(kneeCop);
    }

    // Anatomical calf / greave from knee (y=0) to ankle (y=-0.44)
    const shinGeo = createOrganicLoftGeo(
      [
        { pos: [0, 0.01, 0], rx: 0.07, rz: 0.075 },
        { pos: [0, -0.12, -0.012], rx: 0.068, rz: 0.078, backBulge: 0.018 },
        { pos: [0, -0.32, -0.006], rx: 0.052, rz: 0.056 },
        { pos: [0, -0.44, 0], rx: 0.048, rz: 0.052 },
      ],
      seg(12, 6)
    );
    const shinMat = isLowDetail
      ? bootMat
      : bootsId
      ? bootMat
      : legsId === 'knight_legs' || legsId === 'sovereign_greaves'
      ? libs.silverSteel
      : legsId === 'plate_legs' || isKnight
      ? libs.steelMetal
      : bootMat;
    const shin = new THREE.Mesh(shinGeo, shinMat);
    shin.castShadow = true;
    knee.add(shin);

    // Boot cuff collar & leather straps
    if ((bootsId || isKnight || isPaladin) && !isLowDetail) {
      const cuffMat =
        isWindstride || bootsId === 'sovereign_sabatons' || bootsId === 'astral_boots' || bootsId === 'grove_boots'
          ? libs.goldMetal
          : isSteelBoots || isKnight
          ? libs.darkIron
          : libs.leatherMat;
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.014, 6, 12), cuffMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.08;
      knee.add(cuff);
    }

    // Realistic arched leather boot / steel sabaton (bottom touches ground cleanly at y=-0.52)
    const footGeo = createOrganicLoftGeo(
      [
        { pos: [0, -0.478, -0.068], rx: 0.054, rz: 0.044, flatBottom: 0.58 },
        { pos: [0, -0.476, 0.012], rx: 0.058, rz: 0.048, flatBottom: 0.6 },
        { pos: [0, -0.492, 0.105], rx: 0.054, rz: 0.036, flatBottom: 0.6 },
        { pos: [0, -0.506, 0.172], rx: 0.034, rz: 0.022, flatBottom: 0.55 },
      ],
      seg(10, 5),
      'z'
    );
    const foot = new THREE.Mesh(footGeo, bootMat);
    foot.castShadow = true;
    knee.add(foot);

    if ((isSteelBoots || isKnight) && !isLowDetail) {
      const toeCap = new THREE.Mesh(
        new THREE.BoxGeometry(0.072, 0.03, 0.068),
        bootsId === 'sovereign_sabatons' ? libs.goldMetal : libs.darkIron
      );
      toeCap.position.set(0, -0.492, 0.13);
      knee.add(toeCap);
    }

    if (isWindstride) {
      const wing = new THREE.Mesh(
        createBatWingMembraneGeo(0.18, 0.13, xOff > 0 ? 1 : -1),
        libs.goldMetal
      );
      wing.position.set(xOff > 0 ? 0.06 : -0.06, -0.26, -0.03);
      wing.rotation.y = xOff > 0 ? -0.45 : 0.45;
      knee.add(wing);
    }
    return { hip, knee };
  };
  const leftLegParts = makeLeg(-0.105);
  const rightLegParts = makeLeg(0.105);
  const leftLeg = leftLegParts.hip;
  const rightLeg = rightLegParts.hip;
  const leftKnee = leftLegParts.knee;
  const rightKnee = rightLegParts.knee;
  body.add(leftLeg, rightLeg);

  // 2. Articulated Upper-Body Torso (Realistic Athletic V-Tapered Adult Human Proportions)
  const torso = new THREE.Group();
  torso.position.y = 0.96;
  body.add(torso);

  const chestGeo = createOrganicLoftGeo(
    isKnight
      ? [
          { pos: [0, 0.01, 0], rx: 0.16, rz: 0.122 },
          { pos: [0, 0.14, 0.008], rx: 0.156, rz: 0.12 },
          { pos: [0, 0.32, 0.012], rx: 0.196, rz: 0.142, frontBulge: 0.028, backBulge: 0.018 },
          { pos: [0, 0.49, 0.006], rx: 0.228, rz: 0.148, frontBulge: 0.026, backBulge: 0.022 },
          { pos: [0, 0.59, 0], rx: 0.186, rz: 0.12 },
          { pos: [0, 0.64, 0], rx: 0.072, rz: 0.072 },
        ]
      : [
          { pos: [0, 0.01, 0], rx: 0.15, rz: 0.114 },
          { pos: [0, 0.14, 0.006], rx: 0.146, rz: 0.112 },
          { pos: [0, 0.32, 0.01], rx: 0.184, rz: 0.132, frontBulge: 0.024, backBulge: 0.016 },
          { pos: [0, 0.49, 0.005], rx: 0.212, rz: 0.138, frontBulge: 0.022, backBulge: 0.02 },
          { pos: [0, 0.59, 0], rx: 0.174, rz: 0.114 },
          { pos: [0, 0.64, 0], rx: 0.068, rz: 0.068 },
        ],
    seg(16, 8)
  );
  const chest = new THREE.Mesh(chestGeo, armorMat);
  chest.castShadow = true;
  torso.add(chest);

  // Class-specific armor chestplates, leather brigandines, arcane vestments, and druid wardens
  if (isHeavyPlate) {
    const breastGeo = createOrganicLoftGeo(
      [
        { pos: [0, 0.18, 0.078], rx: 0.125, rz: 0.05, frontBulge: 0.026 },
        { pos: [0, 0.36, 0.092], rx: 0.168, rz: 0.068, frontBulge: 0.042 },
        { pos: [0, 0.52, 0.078], rx: 0.148, rz: 0.056, frontBulge: 0.026 },
      ],
      seg(12, 6)
    );
    const breastMat =
      armorId === 'dragon_scale_mail'
        ? libs.emeraldScaleMat
        : armorId === 'dragon_armor'
        ? libs.crimsonSteel
        : armorId === 'sunfire_cuirass'
        ? libs.goldMetal
        : armorId === 'shadow_mail'
        ? libs.obsidianSteel
        : armorId === 'aetherforged_plate'
        ? libs.aetherRoofAzureMat
        : armorId === 'knight_armor' || armorId === 'sovereign_plate'
        ? libs.silverSteel
        : libs.steelMetal;
    const trimMat = isLowDetail
      ? breastMat
      : armorId === 'dragon_scale_mail' ||
        armorId === 'knight_armor' ||
        armorId === 'sovereign_plate' ||
        armorId === 'sunfire_cuirass' ||
        armorId === 'aetherforged_plate'
      ? libs.goldMetal
      : armorId === 'dragon_armor'
      ? libs.bronzeMetal
      : libs.darkIron;

    const breastplate = new THREE.Mesh(breastGeo, breastMat);
    breastplate.castShadow = true;

    const medialKeel = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.28, 0.024), trimMat);
    medialKeel.position.set(0, 0.37, 0.19);
    const plackart = new THREE.Mesh(new THREE.TorusGeometry(0.156, 0.014, seg(6, 4), seg(16, 8)), trimMat);
    plackart.rotation.x = Math.PI / 2;
    plackart.scale.set(1.06, 0.78, 1);
    plackart.position.set(0, 0.195, 0.01);

    // Flush articulated gorget around collarbone
    const gorget = new THREE.Mesh(new THREE.TorusGeometry(0.096, 0.024, seg(7, 4), seg(16, 8)), breastMat);
    gorget.rotation.x = Math.PI / 2 + 0.16;
    gorget.position.set(0, 0.605, 0.014);
    torso.add(breastplate, medialKeel, plackart, gorget);
    if (!isLowDetail) {
      const gorgetTrim = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.009, 6, 16), libs.goldMetal);
      gorgetTrim.rotation.x = Math.PI / 2 + 0.16;
      gorgetTrim.position.set(0, 0.59, 0.016);
      torso.add(gorgetTrim);
      // Forged brass/steel harness rivets along breastplate waist & collarbone
      const rivetGeo = new THREE.SphereGeometry(0.0095, 5, 4);
      for (const sx of [-1, 1]) {
        const topRivet = new THREE.Mesh(rivetGeo, trimMat);
        topRivet.position.set(sx * 0.105, 0.5, 0.156);
        const lowRivet = new THREE.Mesh(rivetGeo, trimMat);
        lowRivet.position.set(sx * 0.092, 0.215, 0.152);
        torso.add(topRivet, lowRivet);
      }
    }
  } else if (isMediumMail) {
    const bandMat =
      armorId === 'celestial_hunter_mail'
        ? libs.goldMetal
        : armorId === 'scale_armor'
        ? libs.bronzeMetal
        : armorId === 'ranger_scale_hauberk'
        ? libs.darkLeatherMat
        : libs.darkIron;
    for (const yOff of isLowDetail ? [0.24, 0.48] : [0.22, 0.36, 0.5]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.174, 0.012, seg(6, 4), seg(16, 8)), bandMat);
      band.rotation.x = Math.PI / 2;
      band.scale.set(1.08, 0.76, 1);
      band.position.set(0, yOff, 0.01);
      torso.add(band);
    }
    const gorget = new THREE.Mesh(new THREE.TorusGeometry(0.094, 0.018, seg(6, 4), seg(14, 7)), bandMat);
    gorget.rotation.x = Math.PI / 2 + 0.14;
    gorget.position.set(0, 0.582, 0.008);
    torso.add(gorget);
  } else if (isLeatherArmor) {
    // Realistic flush dark-fantasy brigandine jerkin + cross-chest quiver strap
    const jerkinGeo = createOrganicLoftGeo(
      [
        { pos: [0, 0.14, 0.055], rx: 0.125, rz: 0.056, frontBulge: 0.016 },
        { pos: [0, 0.35, 0.068], rx: 0.156, rz: 0.072, frontBulge: 0.022 },
        { pos: [0, 0.52, 0.056], rx: 0.142, rz: 0.056, frontBulge: 0.014 },
      ],
      seg(12, 6)
    );
    const jerkin = new THREE.Mesh(
      jerkinGeo,
      armorId === 'studded_armor' ? libs.darkLeatherMat : libs.leatherMat
    );
    jerkin.castShadow = true;

    const strap = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [-0.125, 0.565, 0.082],
          [-0.018, 0.365, 0.175],
          [0.132, 0.14, 0.118],
        ],
        0.016,
        0.016,
        seg(10, 5),
        seg(6, 4)
      ),
      libs.darkLeatherMat
    );
    const clasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), libs.bronzeMetal);
    clasp.scale.set(0.9, 1.1, 0.45);
    clasp.position.set(-0.032, 0.405, 0.184);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.094, 0.014, seg(6, 4), seg(14, 7)), libs.darkLeatherMat);
    collar.rotation.x = Math.PI / 2 + 0.14;
    collar.position.set(0, 0.58, 0.008);
    torso.add(jerkin, strap, clasp, collar);

    const studCount = armorId === 'studded_armor' ? 3 : 2;
    for (const sx of [-0.072, 0.072]) {
      for (let i = 0; i < studCount; i++) {
        const sy = 0.25 + i * 0.11;
        const stud = new THREE.Mesh(
          new THREE.SphereGeometry(0.011, 6, 5),
          armorId === 'studded_armor' ? libs.steelMetal : libs.bronzeMetal
        );
        stud.position.set(sx, sy, 0.154);
        torso.add(stud);
      }
    }
  } else if (isRobeArmor) {
    if (isDruid) {
      // Druid woodland warden layered leather chest-guard + bronze leaf clasp + collar
      if (!isLowDetail) {
        const mantle = new THREE.Mesh(
          createOrganicLoftGeo(
            [
              { pos: [0, 0.42, 0.006], rx: 0.195, rz: 0.132 },
              { pos: [0, 0.55, 0.004], rx: 0.186, rz: 0.122 },
              { pos: [0, 0.61, 0.0], rx: 0.105, rz: 0.095 },
            ],
            seg(12, 6)
          ),
          libs.leatherMat
        );
        const stole = new THREE.Mesh(
          createOrganicLoftGeo(
            [
              { pos: [0, 0.12, 0.105], rx: 0.056, rz: 0.018 },
              { pos: [0, 0.35, 0.145], rx: 0.068, rz: 0.02 },
              { pos: [0, 0.56, 0.12], rx: 0.074, rz: 0.018 },
            ],
            seg(8, 5)
          ),
          cloakMat
        );
        torso.add(mantle, stole);
      }
      const trimBand = new THREE.Mesh(
        new THREE.TorusGeometry(0.112, 0.014, seg(6, 4), seg(14, 7)),
        isLowDetail ? armorMat : libs.bronzeMetal
      );
      trimBand.rotation.x = Math.PI / 2 + 0.15;
      trimBand.position.set(0, 0.582, 0.008);
      torso.add(trimBand);
      if (!isLowDetail) {
        const leafClasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), libs.bronzeMetal);
        leafClasp.scale.set(0.85, 1.35, 0.42);
        leafClasp.position.set(0, 0.52, 0.152);
        torso.add(leafClasp);
      }
    } else {
      // Sorcerer structured high arcane collar + embroidered gold/crimson lapel stole
      const trimCollarMat = isLowDetail
        ? armorMat
        : armorId === 'silkspun_robe'
        ? libs.silverSteel
        : libs.goldMetal;
      if (!isLowDetail) {
        const highCollar = new THREE.Mesh(
          createOpenHoodGeo(0.106, 0.11, 0.09),
          cloakMat
        );
        highCollar.position.set(0, 0.555, -0.012);
        const frontStole = new THREE.Mesh(
          createOrganicLoftGeo(
            [
              { pos: [0, 0.1, 0.112], rx: 0.058, rz: 0.02 },
              { pos: [0, 0.34, 0.152], rx: 0.072, rz: 0.022 },
              { pos: [0, 0.56, 0.122], rx: 0.082, rz: 0.02 },
            ],
            seg(8, 5)
          ),
          cloakMat
        );
        const brooch = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), trimCollarMat);
        brooch.scale.set(0.9, 1.2, 0.42);
        brooch.position.set(0, 0.525, 0.152);
        torso.add(highCollar, frontStole, brooch);
      }
      const collarTrim = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.013, seg(7, 4), seg(16, 8)), trimCollarMat);
      collarTrim.rotation.x = Math.PI / 2 + 0.15;
      collarTrim.position.set(0, 0.584, 0.008);
      torso.add(collarTrim);
    }
  } else {
    const cord = new THREE.Mesh(
      new THREE.TorusGeometry(0.094, 0.013, seg(6, 4), seg(12, 6)),
      isLowDetail ? armorMat : libs.leatherMat
    );
    cord.rotation.x = Math.PI / 2 + 0.14;
    cord.position.set(0, 0.582, 0.008);
    torso.add(cord);
  }

  // Tailored Waist Belt / Sash & Hip Pouch (replaces giant yellow box!)
  const beltMat = isLowDetail ? armorMat : isSorcerer ? cloakMat : libs.leatherMat;
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.156, 0.024, seg(7, 4), seg(16, 8)), beltMat);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.04, 0.82, 1);
  belt.position.y = 0.095;
  const buckleMat = isLowDetail
    ? beltMat
    : isKnight
    ? armorId
      ? libs.silverSteel
      : libs.darkIron
    : isSorcerer
    ? libs.goldMetal
    : isDruid
    ? libs.bronzeMetal
    : libs.darkIron;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.056, 0.026), buckleMat);
  buckle.position.set(0, 0.095, 0.136);
  torso.add(belt, buckle);
  if (!isLowDetail) {
    const pouch = new THREE.Mesh(
      new THREE.BoxGeometry(0.068, 0.092, 0.082),
      isDruid ? libs.leatherMat : libs.darkLeatherMat
    );
    pouch.position.set(0.158, 0.045, 0.03);
    torso.add(pouch);

    if (isSorcerer) {
      // Arcane grimoire tome / scroll case hung at left hip + sternum arcane focus gem
      const tome = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.115, 0.088), libs.crimsonSteel);
      tome.position.set(-0.165, 0.035, 0.025);
      tome.rotation.z = 0.12;
      const arcCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), libs.goldMetal);
      arcCore.scale.set(0.85, 1.35, 0.45);
      arcCore.position.set(0, 0.43, 0.166);
      torso.add(tome, arcCore);
    } else if (isKnight) {
      // Winged knight heraldic chest chevron insignia
      const badge = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.034, 0),
        armorId === 'dragon_armor' ? libs.bronzeMetal : libs.goldMetal
      );
      badge.scale.set(1.15, 1.45, 0.35);
      badge.position.set(0, 0.43, 0.198);
      torso.add(badge);
    } else if (isDruid) {
      // Woodland emerald chest sigil
      const groveCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), libs.emeraldScaleMat);
      groveCrest.scale.set(0.95, 1.45, 0.42);
      groveCrest.position.set(0, 0.44, 0.168);
      torso.add(groveCrest);
    } else if (isPaladin) {
      // Silver ranger falcon clasp + cross-chest baldric if not wearing leather brigandine
      const falcon = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), libs.silverSteel);
      falcon.scale.set(1.35, 0.9, 0.38);
      falcon.position.set(0, 0.46, 0.168);
      torso.add(falcon);
      if (!isLeatherArmor) {
        const strap = new THREE.Mesh(
          createTaperedTubeGeo(
            [
              [-0.125, 0.565, 0.084],
              [-0.015, 0.365, 0.178],
              [0.132, 0.14, 0.12],
            ],
            0.014,
            0.014,
            8,
            5
          ),
          libs.darkLeatherMat
        );
        torso.add(strap);
      }
    }
  }

  // Tailored Class Lower-Garment Skirts / Side Tassets / Split Coat-Tails
  const tassetMat = isLowDetail
    ? armorMat
    : armorId === 'knight_armor' || armorId === 'sovereign_plate'
    ? libs.silverSteel
    : armorId === 'dragon_armor'
    ? libs.crimsonSteel
    : armorId === 'sunfire_cuirass'
    ? libs.goldMetal
    : armorId === 'shadow_mail'
    ? libs.obsidianSteel
    : armorId === 'dragon_scale_mail'
    ? libs.emeraldScaleMat
    : isHeavyPlate
    ? libs.steelMetal
    : isMediumMail
    ? libs.chainmailMat
    : isPaladin
    ? libs.darkLeatherMat
    : cloakMat;

  if (isKnight) {
    // Knight: short contoured mail skirt & armored steel side tassets when wearing armor/legs
    if (armorId || legsId) {
      for (const sx of [-1, 1]) {
        const sideTasset = new THREE.Mesh(
          createCurvedCapeGeo(0.145, 0.185, 0.28, 0.016, seg(5, 3), seg(4, 2)),
          tassetMat
        );
        sideTasset.position.set(sx * 0.168, 0.085, 0);
        sideTasset.rotation.y = sx * (Math.PI / 2);
        sideTasset.castShadow = true;
        torso.add(sideTasset);
      }
    }
    const frontSurcoat = new THREE.Mesh(
      createCurvedCapeGeo(0.125, 0.155, 0.3, 0.015, seg(5, 3), seg(4, 2)),
      isLowDetail ? armorMat : cloakMat
    );
    frontSurcoat.position.set(0, 0.08, 0.132);
    frontSurcoat.rotation.y = Math.PI;
    frontSurcoat.castShadow = true;
    const backSkirt = new THREE.Mesh(
      createCurvedCapeGeo(0.165, 0.21, 0.28, 0.016, seg(5, 3), seg(4, 2)),
      isLowDetail ? armorMat : libs.chainmailMat
    );
    backSkirt.position.set(0, 0.08, -0.135);
    torso.add(frontSurcoat, backSkirt);
  } else {
    // Sorcerer, Druid, Paladin: split tailored coat-tails framing legs cleanly without boxy apron
    const coatLen = isSorcerer ? 0.52 : isDruid ? 0.44 : 0.34;
    const coatMat = isLowDetail ? armorMat : isSorcerer || isDruid ? armorMat : libs.darkLeatherMat;
    for (const sx of [-1, 1]) {
      const frontLappet = new THREE.Mesh(
        createCurvedCapeGeo(0.085, 0.12, coatLen, 0.014, seg(5, 3), seg(4, 2)),
        coatMat
      );
      frontLappet.position.set(sx * 0.082, 0.08, 0.128);
      frontLappet.rotation.y = Math.PI - sx * 0.22;
      frontLappet.castShadow = true;

      const sideSkirt = new THREE.Mesh(
        createCurvedCapeGeo(0.135, 0.185, coatLen, 0.016, seg(5, 3), seg(4, 2)),
        isLowDetail ? coatMat : isDruid || isSorcerer ? cloakMat : coatMat
      );
      sideSkirt.position.set(sx * 0.158, 0.085, -0.01);
      sideSkirt.rotation.y = sx * (Math.PI / 2);
      sideSkirt.castShadow = true;
      torso.add(frontLappet, sideSkirt);
    }
    const backTail = new THREE.Mesh(
      createCurvedCapeGeo(0.2, 0.28, coatLen + 0.04, 0.02, seg(6, 3), seg(5, 3)),
      coatMat
    );
    backTail.position.set(0, 0.08, -0.128);
    backTail.castShadow = true;
    torso.add(backTail);
  }

  // Contoured Shoulder Pauldrons / Vocation Mantles (visible only when chest armor is equipped)
  if (armorId) {
    const pauldronMat =
      armorId === 'dragon_scale_mail'
        ? libs.emeraldScaleMat
        : armorId === 'dragon_armor'
        ? libs.crimsonSteel
        : armorId === 'sunfire_cuirass'
        ? libs.goldMetal
        : armorId === 'shadow_mail'
        ? libs.obsidianSteel
        : armorId === 'aetherforged_plate'
        ? libs.aetherRoofAzureMat
        : armorId === 'knight_armor' || armorId === 'sovereign_plate'
        ? libs.silverSteel
        : isHeavyPlate
        ? libs.steelMetal
        : armorId === 'scale_armor' || armorId === 'celestial_hunter_mail'
        ? libs.bronzeMetal
        : armorId === 'chain_armor'
        ? libs.chainmailMat
        : isRobeArmor || isSorcerer || isDruid
        ? isDruid || armorId === 'darkwood_warden_mantle'
          ? libs.leatherMat
          : cloakMat
        : isKnight
        ? libs.steelMetal
        : libs.darkLeatherMat;

    const rimMat =
      armorId === 'knight_armor' ||
      armorId === 'sovereign_plate' ||
      armorId === 'dragon_scale_mail' ||
      armorId === 'sunfire_cuirass' ||
      armorId === 'celestial_hunter_mail' ||
      armorId === 'aetherforged_plate' ||
      isSorcerer
        ? libs.goldMetal
        : armorId === 'dragon_armor' || isDruid || armorId === 'darkwood_warden_mantle'
        ? libs.bronzeMetal
        : isKnight
        ? libs.silverSteel
        : libs.darkIron;

    for (const s of [-1, 1]) {
      // Paladin wears an iconic asymmetric bow-arm shoulder guard when unarmored/lightly armored
      if (isPaladin && !armorId && s > 0) continue;

      const pGroup = new THREE.Group();
      pGroup.position.set(s * (isKnight ? 0.228 : 0.214), 0.545, 0);
      pGroup.rotation.z = -s * (isKnight ? 0.3 : isRobeArmor || isSorcerer ? 0.36 : 0.28);

      const hasFullPauldron = Boolean(armorId) || isKnight;
      const upperShell = new THREE.Mesh(
        createOrganicLoftGeo(
          isHeavyPlate || (isKnight && !armorId)
            ? [
                { pos: [0, -0.068, 0], rx: 0.098, rz: 0.112 },
                { pos: [s * 0.012, 0.008, 0], rx: 0.094, rz: 0.106 },
                { pos: [-s * 0.01, 0.062, 0], rx: 0.048, rz: 0.058 },
              ]
            : [
                { pos: [0, -0.056, 0], rx: 0.084, rz: 0.092 },
                { pos: [s * 0.01, 0.006, 0], rx: 0.078, rz: 0.088 },
                { pos: [-s * 0.008, 0.046, 0], rx: 0.044, rz: 0.05 },
              ],
          seg(12, 6)
        ),
        pauldronMat
      );
      upperShell.castShadow = true;
      pGroup.add(upperShell);

      if (hasFullPauldron) {
        const lowerLame = new THREE.Mesh(
          createOrganicLoftGeo(
            [
              { pos: [s * 0.016, -0.115, 0], rx: 0.082, rz: 0.092 },
              { pos: [s * 0.01, -0.056, 0], rx: 0.09, rz: 0.1 },
            ],
            seg(10, 5)
          ),
          isLowDetail ? pauldronMat : isHeavyPlate || isMediumMail || isKnight ? libs.darkIron : libs.darkLeatherMat
        );
        pGroup.add(lowerLame);
      }

      if (!isLowDetail) {
        const rim = new THREE.Mesh(
          new THREE.TorusGeometry(isHeavyPlate ? 0.094 : 0.082, 0.009, 6, 12),
          rimMat
        );
        rim.rotation.x = Math.PI / 2;
        rim.position.y = -0.056;
        pGroup.add(rim);

        if (isSorcerer) {
          // Arcane gold shoulder fin crest
          const wingFin = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.11, 0.068), libs.goldMetal);
          wingFin.position.set(s * 0.025, 0.068, -0.01);
          wingFin.rotation.z = -s * 0.42;
          pGroup.add(wingFin);
        } else if (isDruid) {
          // Carved woodland stag-spur shoulder ornament
          const leafSpur = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.11, 5), libs.bronzeMetal);
          leafSpur.position.set(s * 0.032, 0.065, 0);
          leafSpur.rotation.z = -s * 0.5;
          pGroup.add(leafSpur);
        }
      }

      if (isHeavyPlate || (isKnight && !isLowDetail)) {
        const crestRidge = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.02, 0.022), rimMat);
        crestRidge.position.set(s * 0.008, 0.052, 0);
        crestRidge.rotation.z = -s * 0.35;
        pGroup.add(crestRidge);
      }

      if (armorId === 'dragon_armor' || armorId === 'sovereign_plate' || armorId === 'aetherforged_plate') {
        const horn = new THREE.Mesh(
          new THREE.ConeGeometry(0.024, 0.14, seg(6, 4)),
          armorId === 'sovereign_plate' || armorId === 'aetherforged_plate' ? libs.goldMetal : libs.bronzeMetal
        );
        horn.position.set(s * 0.052, 0.088, 0);
        horn.rotation.z = -s * 0.45;
        pGroup.add(horn);
      }

      torso.add(pGroup);
    }
  }

  // 3. Split Two-Part Draped Cloak (cape upper yoke + articulated cloakLower hem)
  const cape = new THREE.Group();
  cape.position.set(0, 0.58, -0.13);
  const capeUpper = new THREE.Mesh(
    createCurvedCapeGeo(isKnight ? 0.36 : 0.38, 0.48, 0.52, 0.042, seg(12, 5), seg(6, 3)),
    cloakMat
  );
  capeUpper.castShadow = true;
  if ((isKnight || isPaladin) && !isLowDetail) {
    const yoke = new THREE.Mesh(createCurvedCapeGeo(0.37, 0.42, 0.18, 0.032, 10, 3), libs.darkLeatherMat);
    yoke.position.set(0, 0.004, -0.004);
    cape.add(yoke);
  }
  if (!isLowDetail) {
    for (const s of [-1, 1]) {
      const clasp = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.026, 0),
        isDruid ? libs.bronzeMetal : libs.goldMetal
      );
      clasp.position.set(s * 0.145, -0.015, 0.032);
      cape.add(clasp);
    }
  }
  cape.add(capeUpper);

  const cloakLower = new THREE.Group();
  cloakLower.position.set(0, -0.5, -0.042);
  const capeBottom = new THREE.Mesh(
    createCurvedCapeGeo(0.48, 0.62, 0.46, 0.038, seg(12, 5), seg(5, 3)),
    cloakMat
  );
  capeBottom.castShadow = true;
  if (isLowDetail) {
    capeBottom.position.set(0, -0.5, -0.042);
    cape.add(capeBottom);
  } else {
    cloakLower.add(capeBottom);
    const capeHem = new THREE.Mesh(
      createCurvedCapeGeo(0.61, 0.63, 0.04, 0.038, 12, 2),
      isKnight ? libs.darkLeatherMat : isDruid ? libs.leatherMat : libs.goldMetal
    );
    capeHem.position.set(0, -0.43, -0.036);
    cloakLower.add(capeHem);
  }
  cape.add(cloakLower);
  torso.add(cape);

  // 4. Realistic Sculpted Human Head (~0.25m high, natural jawline, nasal bridge, shaded orbital eyes)
  const head = new THREE.Group();
  head.position.y = 0.585;
  torso.add(head);

  const neck = new THREE.Mesh(
    createOrganicLoftGeo(
      [
        { pos: [0, -0.025, 0], rx: 0.074, rz: 0.07 },
        { pos: [0, 0.045, 0.004], rx: 0.062, rz: 0.06 },
        { pos: [0, 0.095, 0.008], rx: 0.06, rz: 0.06 },
      ],
      seg(12, 6)
    ),
    skinMat
  );

  const skull = new THREE.Mesh(
    createOrganicLoftGeo(
      [
        { pos: [0, 0.085, 0.042], rx: 0.056, rz: 0.064, frontBulge: 0.024 },
        { pos: [0, 0.145, 0.018], rx: 0.088, rz: 0.102, frontBulge: 0.02 },
        { pos: [0, 0.195, 0.006], rx: 0.098, rz: 0.112, frontBulge: 0.014 },
        { pos: [0, 0.242, 0.0], rx: 0.1, rz: 0.116, frontBulge: 0.014 },
        { pos: [0, 0.295, -0.008], rx: 0.094, rz: 0.11 },
        { pos: [0, 0.338, -0.01], rx: 0.038, rz: 0.046 },
      ],
      seg(16, 8)
    ),
    skinMat
  );
  skull.castShadow = true;

  // Sculpted nasal bridge loft (replaces cartoon ConeGeometry nose)
  const nose = new THREE.Mesh(
    createOrganicLoftGeo(
      [
        { pos: [0, 0.172, 0.128], rx: 0.011, rz: 0.011 },
        { pos: [0, 0.186, 0.145], rx: 0.015, rz: 0.016 },
        { pos: [0, 0.212, 0.133], rx: 0.011, rz: 0.012 },
        { pos: [0, 0.236, 0.124], rx: 0.012, rz: 0.01 },
      ],
      seg(8, 4)
    ),
    skinMat
  );

  const socketColor = new THREE.Color(skinHex).multiplyScalar(0.66);
  const socketMat = new THREE.MeshStandardMaterial({ color: socketColor, roughness: 0.82 });
  const irisColor = isSorcerer ? 0x1e40af : isDruid ? 0x166534 : 0x293548;
  const eyeCompositeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.18,
  });
  const hairMat = makeHairMat(
    libs,
    equipment.appearance?.hairColor
      ? hairHex
      : isSorcerer
      ? 0xc8d2de
      : isDruid
      ? 0x4f321c
      : 0x362216
  );
  dynamicMaterials.push(socketMat, eyeCompositeMat, hairMat);

  if (!isLowDetail) {
    const lips = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [-0.024, 0.138, 0.114],
          [0, 0.143, 0.127],
          [0.024, 0.138, 0.114],
        ],
        0.0065,
        0.0065,
        8,
        5,
        (t) => 0.45 + Math.sin(t * Math.PI) * 0.55
      ),
      socketMat
    );
    head.add(lips);
  }

  for (const s of [-1, 1]) {
    const eyeParts: THREE.BufferGeometry[] = [];
    const scleraGeo = new THREE.SphereGeometry(0.013, seg(8, 5), seg(6, 4));
    scleraGeo.scale(1.18, 0.68, 0.45);
    scleraGeo.translate(s * 0.037, 0.215, 0.12);
    eyeParts.push(paintVertexColor(scleraGeo, 0xe2e8f0));

    if (!isLowDetail) {
      const irisGeo = new THREE.SphereGeometry(0.0078, 6, 5);
      irisGeo.scale(1.0, 1.0, 0.45);
      irisGeo.translate(s * 0.037, 0.215, 0.125);
      eyeParts.push(paintVertexColor(irisGeo, irisColor));

      const pupilGeo = new THREE.SphereGeometry(0.0042, 5, 4);
      pupilGeo.scale(1.0, 1.0, 0.45);
      pupilGeo.translate(s * 0.037, 0.215, 0.1272);
      eyeParts.push(paintVertexColor(pupilGeo, 0x090d14));
    }

    const mergedEyeGeo =
      eyeParts.length > 1 ? mergeGeometries(eyeParts, false) ?? eyeParts[0] : eyeParts[0];
    if (eyeParts.length > 1) eyeParts.forEach((g) => g.dispose());
    const eyeMesh = new THREE.Mesh(mergedEyeGeo, eyeCompositeMat);

    const brow = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [s * 0.015, 0.237, 0.128],
          [s * 0.039, 0.242, 0.125],
          [s * 0.06, 0.232, 0.112],
        ],
        0.0072,
        0.0044,
        seg(6, 3),
        seg(5, 4)
      ),
      hairMat
    );
    head.add(eyeMesh, brow);

    if (!isLowDetail) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), skinMat);
      ear.scale.set(0.38, 1.18, 0.72);
      ear.position.set(s * 0.098, 0.205, -0.006);

      const orbitalRim = new THREE.Mesh(new THREE.SphereGeometry(0.019, 6, 5), socketMat);
      orbitalRim.scale.set(1.26, 0.76, 0.42);
      orbitalRim.position.set(s * 0.037, 0.215, 0.116);

      const upperLid = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [s * 0.022, 0.222, 0.124],
            [s * 0.037, 0.225, 0.128],
            [s * 0.052, 0.221, 0.119],
          ],
          0.0044,
          0.0036,
          6,
          4
        ),
        socketMat
      );
      head.add(ear, orbitalRim, upperLid);
    }
  }
  head.add(neck, skull, nose);

  // 5. Distinct Equipped Helmets or Realistic Unhelmeted Vocation Headgear
  attachEquipmentHeadgear(equipment.headId, vocation, head, hairMat, cloakMat, libs);

  // 6. Two-Bone Anatomical Arms (Shoulder y=0.545, Elbow y=-0.27, Wrist/Hand y=-0.24)
  const forearmMat =
    armorId === 'knight_armor' || armorId === 'sovereign_plate'
      ? libs.silverSteel
      : armorId === 'dragon_armor'
      ? libs.crimsonSteel
      : armorId === 'sunfire_cuirass'
      ? libs.goldMetal
      : armorId === 'shadow_mail'
      ? libs.obsidianSteel
      : armorId === 'aetherforged_plate'
      ? libs.aetherRoofAzureMat
      : armorId === 'dragon_scale_mail'
      ? libs.emeraldScaleMat
      : isHeavyPlate || isMediumMail
      ? libs.steelMetal
      : isRobeArmor
      ? armorMat
      : armorId
      ? libs.leatherMat
      : skinMat;

  const gauntletMat = isLowDetail
    ? forearmMat
    : isHeavyPlate
    ? libs.darkIron
    : isMediumMail
    ? libs.steelMetal
    : armorId
    ? libs.darkLeatherMat
    : skinMat;

  const buildArm = (xOff: number): { shoulder: THREE.Group; elbow: THREE.Group; hand: THREE.Group } => {
    const shoulder = new THREE.Group();
    shoulder.position.set(xOff, 0.545, 0);

    const upper = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0.01, 0], rx: 0.068, rz: 0.07 },
          { pos: [0, -0.14, 0.006], rx: 0.062, rz: 0.065 },
          { pos: [0, -0.27, 0], rx: 0.052, rz: 0.054 },
        ],
        seg(10, 5)
      ),
      isRobeArmor ? armorMat : armorId ? tunicMat : armorMat
    );
    upper.castShadow = true;
    shoulder.add(upper);

    // Elbow pivot at y = -0.27
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.27, 0);
    shoulder.add(elbow);

    const elbowCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.052, seg(8, 5), seg(6, 4)),
      isLowDetail
        ? forearmMat
        : isHeavyPlate || isMediumMail
        ? libs.steelMetal
        : isRobeArmor
        ? armorMat
        : armorId
        ? libs.leatherMat
        : skinMat
    );
    elbowCap.position.set(0, 0, -0.006);

    const forearm = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0.005, 0], rx: 0.058, rz: 0.06 },
          { pos: [0, -0.12, 0.008], rx: 0.052, rz: 0.055 },
          { pos: [0, -0.24, 0.01], rx: 0.04, rz: 0.043 },
        ],
        seg(10, 5)
      ),
      forearmMat
    );
    forearm.castShadow = true;

    elbow.add(elbowCap, forearm);
    if (!isLowDetail) {
      const wristCuff = new THREE.Mesh(
        new THREE.TorusGeometry(0.044, 0.01, 6, 12),
        isHeavyPlate ? libs.goldMetal : isSorcerer ? cloakMat : libs.darkLeatherMat
      );
      wristCuff.rotation.x = Math.PI / 2;
      wristCuff.position.set(0, -0.215, 0.01);
      elbow.add(wristCuff);
    }

    // Hand pivot at y = -0.24
    const hand = new THREE.Group();
    hand.position.set(0, -0.24, 0.01);
    elbow.add(hand);

    const palm = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0.005, 0], rx: 0.036, rz: 0.042 },
          { pos: [0, -0.045, 0.008], rx: 0.035, rz: 0.044 },
          { pos: [0, -0.082, 0.005], rx: 0.024, rz: 0.03 },
        ],
        seg(8, 4)
      ),
      gauntletMat
    );
    if (isLowDetail) {
      palm.position.set(0, -0.24, 0.01);
      elbow.add(palm);
    } else {
      hand.add(palm);
      const thumb = new THREE.Mesh(
        new THREE.BoxGeometry(0.018, 0.042, 0.02),
        gauntletMat
      );
      thumb.position.set(xOff > 0 ? -0.026 : 0.026, -0.035, 0.028);
      thumb.rotation.x = 0.35;
      hand.add(thumb);
    }

    return { shoulder, elbow, hand };
  };

  const armOffset = isKnight ? 0.238 : 0.222;
  const leftArmParts = buildArm(-armOffset);
  const rightArmParts = buildArm(armOffset);
  const leftArm = leftArmParts.shoulder;
  const rightArm = rightArmParts.shoulder;
  const leftElbow = leftArmParts.elbow;
  const rightElbow = rightArmParts.elbow;
  const leftHand = leftArmParts.hand;
  const rightHand = rightArmParts.hand;

  // Distinct 3D Weapon (hand mount), Shield (forearm mount), Quiver, Backpack, Amulet & Signet Ring
  const { bowString, drawnAmmo } = attachEquipmentWeapon(
    equipment.weaponId,
    leftHand,
    rightHand,
    libs,
    Boolean(equipment?.lowDetail)
  );
  attachEquipmentOffhand(equipment.shieldId, equipment.weaponId, vocation, leftElbow, torso, libs, equipment.ammoId);
  attachEquipmentBackpack(equipment.backpackId, torso, libs);
  attachEquipmentAccessories(equipment.amuletId, equipment.ringId, torso, rightHand, libs);
  torso.add(leftArm, rightArm);

  const hitProxy = createHitProxy(0.85, 2.05, {
    entityType: isSelf ? 'self' : 'player',
    entityId,
  });
  group.add(hitProxy);

  // Batch static sub-meshes per articulated joint while preserving two-bone pivots and animated bow parts
  optimizeArticulatedRig({
    body,
    torso,
    head,
    cape,
    cloakLower,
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
    bowString,
    drawnAmmo,
  });

  // AAA Hero Visual Vision pass: procedural fabric weave on cloak + dual warm/cool Fresnel rim on hero armor/cloak/skin
  applyVisualVisionSurfaceToMat(cloakMat, 'fabric_weave', 0.032);
  if (armorMat.roughness > 0.25) {
    applyVisualVisionSurfaceToMat(armorMat, 'stone_rune', 0.024);
  }
  for (let i = 0; i < hitMaterials.length; i++) {
    const hm = hitMaterials[i];
    if (!(hm instanceof THREE.MeshStandardMaterial) || hm.userData?.heroRimInjected) continue;
    hm.userData = { ...hm.userData, heroRimInjected: true };
    const prevHeroCompile = hm.onBeforeCompile;
    const prevHeroCacheKey = hm.customProgramCacheKey;
    hm.onBeforeCompile = function (shader, renderer) {
      if (prevHeroCompile) prevHeroCompile.call(this, shader, renderer);
      if (
        !shader.fragmentShader.includes('#include <dithering_fragment>') ||
        !shader.fragmentShader.includes('#include <roughnessmap_fragment>')
      ) {
        return;
      }
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `
        // Crisp hero silhouette rim & specular edge pop (keeps player readable in caves and at night)
        float hrUp = clamp(normal.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 hrV = normalize(vViewPosition);
        float hrFres = pow(1.0 - clamp(abs(dot(normalize(normal), hrV)), 0.0, 1.0), 2.1);
        vec3 hrRimCol = mix(vec3(0.42, 0.62, 0.88), vec3(1.0, 0.94, 0.80), hrUp);
        float hrGloss = clamp(1.0 - roughnessFactor, 0.0, 1.0);
        gl_FragColor.rgb += hrRimCol * hrFres * 0.36 + vec3(1.0, 0.97, 0.92) * pow(hrFres, 2.4) * hrGloss * 0.42;
        #include <dithering_fragment>
        `
      );
    };
    hm.customProgramCacheKey = function () {
      const base = prevHeroCacheKey ? prevHeroCacheKey.call(this) : '';
      return base ? `${base}|er_hero_rim_v1` : 'er_hero_rim_v1';
    };
  }

  return {
    group,
    body,
    torso,
    head,
    cape,
    cloakLower,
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
    bowString,
    drawnAmmo,
    hitProxy,
    hitMaterials,
    dynamicMaterials,
    attackAnim: 0,
    hitAnim: 0,
    deathAnim: 0,
    moveBlend: 0,
    runBlend: 0,
    animPhase: 0,
    vocation,
    baseScale: 1,
  };
}

/**
 * Next-Generation Fantasy Creature Models for all 12 Eternal Realms Monsters:
 * Showcase-grade sculpted anatomy for Rat, Cave Troll, and Orc Warrior, plus cohesive sculpted builds
 * for Forest Wolf, Mireworm, Giant Spider, Dragon Hatchling, Skeleton, Mummy, Goblin, Cyclops, and Shadow Demon.
 * Uses per-template merged geometry prototypes so identical creatures share GPU BufferGeometries!
 */
const MONSTER_ID_ALIAS: Record<string, string> = {
  cave_rat: 'rat',
  wolf: 'forest_wolf',
  spider: 'giant_spider',
  orc: 'orc_warrior',
  skeleton: 'skeleton_warrior',
  demon: 'shadow_demon',
  cyclops: 'cyclops_titan',
  silk_spitter_recluse: 'giant_spider',
  chitin_broodguard: 'giant_spider',
  cinder_scale_drake: 'dragon_hatchling',
  gilded_scarab_hatcher: 'desert_scarab',
  chasm_stalker_scorpion: 'sand_scorpion',
};

const _accentCoreGeo = new THREE.OctahedronGeometry(0.085, 0);
const _accentCrestGeo = new THREE.TorusGeometry(0.32, 0.026, 6, 18);
const _accentSpikeGeo = new THREE.ConeGeometry(0.048, 0.22, 4);
const _accentMatCache = new Map<number, THREE.MeshBasicMaterial>();
const _accentHaloMatCache = new Map<number, THREE.MeshBasicMaterial>();
_accentCoreGeo.userData = { sharedCached: true };
_accentCrestGeo.userData = { sharedCached: true };
_accentSpikeGeo.userData = { sharedCached: true };

function getSharedAccentMat(hex: number, isHalo = false): THREE.MeshBasicMaterial {
  const cache = isHalo ? _accentHaloMatCache : _accentMatCache;
  let mat = cache.get(hex);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({
      color: hex,
      transparent: isHalo,
      opacity: isHalo ? 0.68 : 1.0,
      blending: isHalo ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: !isHalo,
      toneMapped: false,
    });
    mat.userData = { sharedCached: true };
    cache.set(hex, mat);
  }
  return mat;
}

function resolveMonsterAccentHex(tpl: {
  id: string;
  name: string;
  zone?: string;
  isBoss?: boolean;
  inflictsCondition?: string;
  accentColor: number;
}): number {
  const key = `${tpl.id} ${tpl.name} ${tpl.zone ?? ''}`.toLowerCase();
  if (/frost|ice|glacial|rime|snow|cryo|yeti|winter|blizzard|tundra/.test(key)) return 0x7dd3fc;
  if (/fire|flame|pyre|magma|lava|ember|cinder|inferno|ash|hell|caldera|dragon|wyrm|drake/.test(key)) return 0xff8a2b;
  if (/poison|venom|acid|toxic|plague|mire|swamp|marsh|serpent|spider|scorpion|hydra|rot/.test(key) || tpl.inflictsCondition === 'poison') return 0x4ade80;
  if (/lich|wraith|ghost|specter|shade|shadow|dread|void|necro|vampire|death|abyss|demon|fiend/.test(key)) return 0xc084fc;
  if (/sun|pharaoh|gold|anubis|sobek|scarab|sphinx|temple|priest|paladin|seraph|angel|radiant|holy|scales/.test(key)) return 0xfacc15;
  if (/reef|coral|tide|kraken|siren|abyssal|sea|aqua|pearl|crab|shark|eel|jelly/.test(key)) return 0x2dd4bf;
  if (/storm|thunder|lightning|arc|energy|arcane|sentinel|rune|djinn|mirage/.test(key)) return 0x38bdf8;
  if (tpl.isBoss) return 0xfacc15;
  return tpl.accentColor > 0x111111 ? tpl.accentColor : 0xfbbf24;
}

function attachGlobalMonsterSilhouetteAccents(
  tpl: { isBoss?: boolean; scale: number; id: string },
  torso: THREE.Object3D | undefined,
  head: THREE.Object3D | undefined,
  body: THREE.Object3D,
  accentHex: number,
  hasBossHalo: boolean
): THREE.Object3D[] {
  const extras: THREE.Object3D[] = [];
  const mat = getSharedAccentMat(accentHex, false);

  // Compact glowing elemental core sigil on the upper-back/shoulder crest so monsters read clearly from top-down
  const coreHost = torso ?? body;
  const coreBox = new THREE.Box3().setFromObject(coreHost);
  if (!coreBox.isEmpty()) {
    const coreSize = new THREE.Vector3();
    const coreCenter = new THREE.Vector3();
    coreBox.getSize(coreSize);
    coreBox.getCenter(coreCenter);
    const localCenter = coreHost.worldToLocal(coreCenter.clone());

    const core = new THREE.Mesh(_accentCoreGeo, mat);
    core.name = 'realisticElementCore';
    const cScale = tpl.isBoss ? 1.55 : 0.92;
    core.scale.set(cScale, cScale * 1.25, cScale * 0.72);
    core.position.set(
      localCenter.x,
      localCenter.y + coreSize.y * 0.24,
      localCenter.z + Math.max(0.14, coreSize.z * 0.48)
    );
    core.castShadow = false;
    core.receiveShadow = false;
    coreHost.add(core);
    extras.push(core);
  }

  // Boss silhouette crown crest & faint additive halo ring (only when not already carrying realisticBossHalo)
  if (tpl.isBoss && !hasBossHalo) {
    const crestHost = head ?? torso ?? body;
    const hBox = new THREE.Box3().setFromObject(crestHost);
    if (!hBox.isEmpty()) {
      const hSize = new THREE.Vector3();
      const hCenter = new THREE.Vector3();
      hBox.getSize(hSize);
      hBox.getCenter(hCenter);
      const localTop = crestHost.worldToLocal(new THREE.Vector3(hCenter.x, hBox.max.y, hCenter.z));

      const halo = new THREE.Mesh(_accentCrestGeo, getSharedAccentMat(accentHex, true));
      halo.name = 'realisticBossHalo';
      halo.rotation.x = Math.PI * 0.42;
      halo.scale.setScalar(Math.max(0.95, Math.min(2.1, hSize.x * 1.1)));
      halo.position.set(localTop.x, localTop.y + 0.16, localTop.z - hSize.z * 0.08);
      halo.castShadow = false;
      halo.receiveShadow = false;
      crestHost.add(halo);
      extras.push(halo);

      // Twin small dorsal/crown spikes for bold boss silhouette pop
      for (const side of [-1, 1]) {
        const sp = new THREE.Mesh(_accentSpikeGeo, mat);
        sp.name = 'realisticBossCrestSpike';
        sp.position.set(localTop.x + side * Math.max(0.12, hSize.x * 0.26), localTop.y + 0.08, localTop.z - 0.04);
        sp.rotation.z = side * -0.45;
        sp.castShadow = false;
        sp.receiveShadow = false;
        crestHost.add(sp);
        extras.push(sp);
      }
    }
  }

  return extras;
}

function getOrCreateMonsterPrototype(
  templateId: string,
  libs: ProceduralMaterialLibrary,
  quality: GraphicsQuality = 'high',
  monsterStyle?: MonsterStyle
): { proto: CachedMonsterPrototype; newlyBuilt: boolean } {
  const canonicalId = MONSTER_ID_ALIAS[templateId] ?? templateId;
  const tpl = MONSTER_TEMPLATES[templateId] || MONSTER_TEMPLATES[canonicalId] || MONSTER_TEMPLATES.rat;
  const detailTier: 'low' | 'med' | 'high' =
    quality === 'low' ? 'low' : quality === 'medium' ? 'med' : 'high';
  const detailLevel: 1 | 2 | 3 = detailTier === 'high' ? 3 : detailTier === 'med' ? 2 : 1;
  const activeStyle: MonsterStyle = monsterStyle ?? globalMonsterStyle;
  const cacheKey = `${templateId}__${detailTier}__${activeStyle}`;
  let libCache = monsterPrototypeCache.get(libs);
  if (!libCache) {
    libCache = new Map<string, CachedMonsterPrototype>();
    monsterPrototypeCache.set(libs, libCache);
  }
  const existingProto = libCache.get(cacheKey);
  if (existingProto) {
    return { proto: existingProto, newlyBuilt: false };
  }

  const body = new THREE.Group();

  // ============================================================================
  // FULL BESTIARY REDESIGN (Bold Silhouettes, Nearest-Neighbor Pixel Art)
  // ============================================================================
  const built = isRedesigned8MonsterId(canonicalId)
    ? buildRedesigned8Monster(canonicalId, tpl, body, libs, detailLevel)
    : buildRemainingRedesignedMonster(canonicalId, tpl, body, libs, detailLevel);

  let torso = built.torso;
  let head = built.head;
  const leftLegBase = built.leftLeg;
  const rightLegBase = built.rightLeg;
  let leftLeg = leftLegBase;
  let rightLeg = rightLegBase;
  let leftKnee = built.leftKnee;
  let rightKnee = built.rightKnee;
  let leftArm = built.leftArm;
  let rightArm = built.rightArm;
  let leftElbow = built.leftElbow;
  let rightElbow = built.rightElbow;
  let leftHand = built.leftHand;
  let rightHand = built.rightHand;
  let wings = built.wings;
  let tail = built.tail;
  const lodArchetype: MonsterLodArchetype = built.lodArchetype;
  const speciesAnim: MonsterSpeciesAnim | undefined = built.speciesAnim;
  const hitMaterials: THREE.MeshStandardMaterial[] = [...built.hitMaterials];

  // Additive Realistic-mode 3D geometry re-sculpt for all 98 remaining monsters (Classic stays 100% untouched!)
  const resculptSpec =
    activeStyle === 'realistic'
      ? getResculptSpec(templateId) ??
        getEgyptCaveResculptSpec(templateId) ??
        getIronfistResculptSpec(templateId) ??
        getIceContinentResculptSpec(templateId) ??
        getFiveCitiesResculptSpec(templateId)
      : getEgyptCaveResculptSpec(templateId) ??
        getIronfistResculptSpec(templateId) ??
        getIceContinentResculptSpec(templateId) ??
        getFiveCitiesResculptSpec(templateId);
  let resculptExtras: THREE.Object3D[] | null = null;
  if (resculptSpec) {
    while (body.children.length > 0) {
      body.remove(body.children[0]);
    }
    const sculpted = buildResculptedMonsterRig(resculptSpec, body, detailLevel);
    torso = sculpted.torso;
    head = sculpted.head;
    leftLeg = sculpted.leftLeg;
    rightLeg = sculpted.rightLeg;
    leftKnee = undefined;
    rightKnee = undefined;
    leftArm = sculpted.leftArm;
    rightArm = sculpted.rightArm;
    leftElbow = undefined;
    rightElbow = undefined;
    leftHand = undefined;
    rightHand = undefined;
    wings = sculpted.wings;
    tail = sculpted.tail;
    hitMaterials.length = 0;
    hitMaterials.push(...sculpted.hitMaterials);
    resculptExtras = sculpted.extraAnimated ?? [];
  }

  // Batch 1–10 additive realism upgrades (applied to the 6 hero sculpted monsters; skipped for newly resculpted rigs so no legacy scar/eye/sphere overlays collide)
  const realisticRefs = {
    body,
    torso,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    wings,
    tail,
  };
  const realisticAnimatedExtras =
    activeStyle === 'realistic'
      ? resculptExtras !== null
        ? resculptExtras
        : [
            ...applyRealisticMonsterBatch1Upgrade(canonicalId, realisticRefs, libs, detailLevel),
            ...applyRealisticMonsterBatch2Upgrade(canonicalId, realisticRefs, libs, detailLevel),
            ...applyRealisticMonsterBatch3Upgrade(canonicalId, realisticRefs, libs, detailLevel),
            ...applyRealisticMonsterBatch4Upgrade(canonicalId, realisticRefs, libs, detailLevel),
            ...applyRealisticMonsterBatch5Upgrade(canonicalId, realisticRefs, libs, detailLevel),
            ...applyRealisticMonsterBatch6Upgrade(canonicalId, realisticRefs, libs, detailLevel),
            ...applyRealisticMonsterBatch7Upgrade(canonicalId, realisticRefs, libs, detailLevel),
            ...applyRealisticMonsterBatch8Upgrade(canonicalId, realisticRefs, libs, detailLevel),
            ...applyRealisticMonsterBatch9Upgrade(canonicalId, realisticRefs, libs, detailLevel),
            ...applyRealisticMonsterBatch10Upgrade(canonicalId, realisticRefs, libs, detailLevel),
          ]
      : [];

  // Worldwide additive stylized-3D emissive accents + boss crest (Realistic mode only; Classic 100% untouched)
  if (activeStyle === 'realistic') {
    const accentHex = resolveMonsterAccentHex(tpl);
    const hasBossHalo = realisticAnimatedExtras.some((o) => o.name === 'realisticBossHalo');
    const accentBundle = attachGlobalMonsterSilhouetteAccents(
      tpl,
      torso,
      head,
      body,
      accentHex,
      hasBossHalo
    );
    for (let i = 0; i < accentBundle.length; i++) {
      realisticAnimatedExtras.push(accentBundle[i]);
    }
  }

  // Also preserve any named cloth strips added inside torso/body for swaying animation
  const extraSkip: THREE.Object3D[] = [...realisticAnimatedExtras];
  if (activeStyle === 'realistic') {
    body.traverse((obj) => {
      if (obj.name === 'realisticCloth' && !extraSkip.includes(obj)) {
        extraSkip.push(obj);
      }
    });
  }

  // Stylized top-down rim light + crisp contrast curve in Realistic mode (preserves Classic untouched!)
  if (activeStyle === 'realistic') {
    for (let i = 0; i < hitMaterials.length; i++) {
      const hm = hitMaterials[i];
      if (!(hm instanceof THREE.MeshStandardMaterial) || hm.userData?.monsterRimInjected) continue;
      hm.userData = { ...hm.userData, monsterRimInjected: true };
      const prevCompile = hm.onBeforeCompile;
      const prevCacheKey = hm.customProgramCacheKey;
      hm.onBeforeCompile = function (shader, renderer) {
        if (prevCompile) prevCompile.call(this, shader, renderer);
        if (
          !shader.fragmentShader.includes('#include <dithering_fragment>') ||
          !shader.fragmentShader.includes('#include <roughnessmap_fragment>')
        ) {
          return;
        }
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <dithering_fragment>',
          `
          // Visual Vision v4: dual warm/cool Fresnel rim + grazing specular pop on metal/ice/wet surfaces
          float erUp = clamp(normal.y * 0.5 + 0.5, 0.0, 1.0);
          float erUnder = mix(0.76, 1.14, erUp);
          vec3 erView = normalize(vViewPosition);
          vec3 erN = normalize(normal);
          float erFres = pow(1.0 - clamp(abs(dot(erN, erView)), 0.0, 1.0), 2.0);
          vec3 erRimCol = mix(vec3(0.38, 0.56, 0.78), vec3(1.0, 0.94, 0.78), erUp);
          float erGloss = clamp(1.0 - roughnessFactor, 0.0, 1.0);
          float erSpec = pow(erFres, 2.2) * erGloss * 0.45;
          gl_FragColor.rgb = gl_FragColor.rgb * erUnder + erRimCol * erFres * 0.42 + vec3(0.95, 0.98, 1.0) * erSpec;
          #include <dithering_fragment>
          `
        );
      };
      hm.customProgramCacheKey = function () {
        const base = prevCacheKey ? prevCacheKey.call(this) : '';
        return base ? `${base}|er_monster_rim_v4` : 'er_monster_rim_v4';
      };
    }
  }

  body.scale.setScalar(tpl.scale);

  // Collapse static sub-meshes inside each articulated pivot (~35 draw calls -> ~8)
  optimizeArticulatedRig({
    body,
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
    wings,
    tail,
    extraSkip,
  });

  // Mark all prototype geometries & non-hit-flash materials as shared so clones reuse them on GPU
  const hitMatSet = new Set<THREE.Material>(hitMaterials);
  body.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry) {
        obj.geometry.userData = { ...obj.geometry.userData, sharedCached: true };
      }
      if (!Array.isArray(obj.material) && !hitMatSet.has(obj.material)) {
        obj.material.userData = { ...obj.material.userData, sharedCached: true };
      }
    }
  });

  const isQuadruped =
    canonicalId === 'rat' ||
    canonicalId === 'forest_wolf' ||
    canonicalId === 'frost_wolf' ||
    canonicalId === 'shadow_wolf' ||
    canonicalId === 'abyssal_fiend' ||
    canonicalId === 'desert_jackal' ||
    canonicalId === 'sunback_hyena' ||
    canonicalId === 'sphinx_guardian_elite';

  const motionType: ActorMotionType =
    canonicalId === 'swamp_slime' || canonicalId === 'rotworm' || canonicalId === 'sandviper_stalker'
      ? 'slime'
      : canonicalId === 'giant_spider' ||
          canonicalId === 'broodmother_vileweb' ||
          canonicalId === 'sand_crab' ||
          canonicalId === 'desert_scarab' ||
          canonicalId === 'dustshell_scarab' ||
          canonicalId === 'obsidian_scarab_elite' ||
          canonicalId === 'sand_scorpion' ||
          canonicalId === 'scorpion_carapace_ravager'
      ? 'arachnid'
      : canonicalId === 'necropolis_lich' ||
        canonicalId === 'spellweaver_lich' ||
        canonicalId === 'siren_tidecaller' ||
        canonicalId === 'spectral_knight' ||
        canonicalId === 'arcane_sentinel' ||
        canonicalId === 'sand_wraith' ||
        canonicalId === 'sunfire_vulture'
      ? 'hover'
      : canonicalId === 'charybdis_kraken'
      ? 'kraken'
      : canonicalId === 'dragon_hatchling' ||
        canonicalId === 'elder_wyrm' ||
        canonicalId === 'frost_drake' ||
        canonicalId === 'venom_hydra' ||
        canonicalId === 'reef_hydra'
      ? 'dragon'
      : isQuadruped
      ? 'quadruped'
      : 'default';

  const lod0Tris = countObjectTriangles(body);
  const { lod1Geo, lod2Geo } = buildMonsterLodGeos(
    body,
    tpl.primaryColor,
    tpl.secondaryColor,
    tpl.accentColor,
    isQuadruped,
    lod0Tris,
    lodArchetype
  );
  const lod1Mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.08,
  });
  lod1Mat.userData = { sharedCached: true };
  const lod2Mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.85,
    metalness: 0.05,
    flatShading: true,
  });
  lod2Mat.userData = { sharedCached: true };

  const proto: CachedMonsterPrototype = {
    templateId,
    body,
    lod1Geo,
    lod1Mat,
    lod2Geo,
    lod2Mat,
    partPaths: {
      torso: getChildPath(body, torso),
      head: getChildPath(body, head),
      leftLeg: getChildPath(body, leftLeg),
      rightLeg: getChildPath(body, rightLeg),
      leftKnee: getChildPath(body, leftKnee),
      rightKnee: getChildPath(body, rightKnee),
      leftArm: getChildPath(body, leftArm),
      rightArm: getChildPath(body, rightArm),
      leftElbow: getChildPath(body, leftElbow),
      rightElbow: getChildPath(body, rightElbow),
      leftHand: getChildPath(body, leftHand),
      rightHand: getChildPath(body, rightHand),
      wingL: wings ? getChildPath(body, wings[0]) : undefined,
      wingR: wings ? getChildPath(body, wings[1]) : undefined,
      tail: getChildPath(body, tail),
    },
    hitMaterialSet: hitMatSet,
    baseScale: tpl.scale,
    isQuadruped,
    motionType,
    speciesAnim,
  };
  libCache.set(cacheKey, proto);

  return { proto, newlyBuilt: true };
}

export function createMonsterModel(
  templateId: string,
  libs: ProceduralMaterialLibrary,
  entityId: string,
  skipContactShadow = false,
  quality: GraphicsQuality = 'high',
  monsterStyle?: MonsterStyle
): AnimatedActorRig {
  const { proto } = getOrCreateMonsterPrototype(templateId, libs, quality, monsterStyle);
  return clonePrototypeMonsterRig(proto, libs, entityId, skipContactShadow);
}

/**
 * Ensures a monster prototype exists in the per-library cache and optionally
 * constructs a tiny representative scratch group with damage/weather shader
 * variants so `renderer.compileAsync` can pre-compile all GPU programs cleanly
 * in the background without hitting frame hitches on first sight.
 */
export function prewarmMonsterPrototype(
  templateId: string,
  libs: ProceduralMaterialLibrary,
  quality: GraphicsQuality = 'high',
  monsterStyle?: MonsterStyle
): {
  newlyBuilt: boolean;
  createWarmGroup: () => { group: THREE.Group; ownedMaterials: THREE.Material[] };
} {
  const { proto, newlyBuilt } = getOrCreateMonsterPrototype(templateId, libs, quality, monsterStyle);
  return {
    newlyBuilt,
    createWarmGroup: () => {
      const group = new THREE.Group();
      group.position.set(0, -100, 0);
      const ownedMaterials: THREE.Material[] = [];
      const clonedHitMap = new Map<THREE.Material, THREE.MeshStandardMaterial>();
      const dummyUniform: DamageWeatherUniformRef = { value: new THREE.Vector3(0, 0, 0) };

      proto.body.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
        const m = obj.material;
        if (Array.isArray(m)) return;
        let warmMat: THREE.Material = m;
        if (proto.hitMaterialSet.has(m)) {
          let cloned = clonedHitMap.get(m);
          if (!cloned) {
            cloned = (m as THREE.MeshStandardMaterial).clone();
            applyDamageWeatherShader(cloned, dummyUniform);
            clonedHitMap.set(m, cloned);
            ownedMaterials.push(cloned);
          }
          warmMat = cloned;
        }
        const sampleMesh = new THREE.Mesh(obj.geometry, warmMat);
        sampleMesh.frustumCulled = false;
        group.add(sampleMesh);
      });

      const lod1Sample = new THREE.Mesh(proto.lod1Geo, proto.lod1Mat);
      lod1Sample.frustumCulled = false;
      const lod2Sample = new THREE.Mesh(proto.lod2Geo, proto.lod2Mat);
      lod2Sample.frustumCulled = false;
      group.add(lod1Sample, lod2Sample);

      return { group, ownedMaterials };
    },
  };
}

/**
 * Glowing 3D treasure bag or distinct dropped equipment/item mesh on the ground.
 */
export function createLootBagModel(
  libs: ProceduralMaterialLibrary,
  bagId: string,
  hasRare = false,
  droppedItemId?: string,
  isPlayerCorpse = false
) {
  return buildLootOrDroppedItemModel(libs, bagId, hasRare, droppedItemId, isPlayerCorpse);
}

/**
 * Sculpted Eldoria & Port Solis NPCs (Quest Master, Merchant, Banker, Vaultkeeper, Ship Captain, Trainer).
 */
export type NpcRole = 'quest' | 'merchant' | 'banker' | 'depot' | 'captain' | 'trainer' | 'dummy';

export function createNpcModel(
  role: NpcRole,
  libs: ProceduralMaterialLibrary,
  entityId?: string,
  skipContactShadow = false
): { group: THREE.Group; hitProxy: THREE.Mesh } {
  const group = new THREE.Group();
  if (!skipContactShadow) {
    addContactShadow(group, 0.92, libs.contactShadow);
  }

  if (role === 'dummy') {
    const strawMat = new THREE.MeshStandardMaterial({ color: 0xd4b472, roughness: 0.94, metalness: 0.0 });
    const burlapMat = new THREE.MeshStandardMaterial({ color: 0x9b7a4b, roughness: 0.92, metalness: 0.02 });
    const paintRedMat = new THREE.MeshStandardMaterial({ color: 0xb42318, roughness: 0.72, metalness: 0.04 });
    const paintGoldMat = new THREE.MeshStandardMaterial({ color: 0xe6be5c, roughness: 0.52, metalness: 0.35 });
    const basePlank = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 0.92), libs.timber);
    basePlank.position.y = 0.06;
    const baseCross = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.76), libs.timber);
    baseCross.position.y = 0.14;
    baseCross.rotation.y = Math.PI / 4;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 1.95, 8), libs.timber);
    post.position.y = 1.05;
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.25, 0.82, 12), burlapMat);
    torso.position.y = 1.18;
    const bandTop = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.028, 6, 14), libs.steelMetal);
    bandTop.rotation.x = Math.PI / 2;
    bandTop.position.y = 1.44;
    const bandMid = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.032, 6, 14), libs.leatherMat);
    bandMid.rotation.x = Math.PI / 2;
    bandMid.position.y = 1.06;
    const bandBot = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.026, 6, 14), libs.steelMetal);
    bandBot.rotation.x = Math.PI / 2;
    bandBot.position.y = 0.82;
    const armBar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.24, 8), libs.timber);
    armBar.rotation.z = Math.PI / 2;
    armBar.position.y = 1.42;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), strawMat);
    head.scale.set(0.95, 1.08, 0.92);
    head.position.y = 1.82;
    const helmetRim = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.024, 6, 12), libs.steelMetal);
    helmetRim.rotation.x = Math.PI / 2;
    helmetRim.position.y = 1.89;
    // Front bullseye target plate
    const targetOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 14), paintRedMat);
    targetOuter.rotation.x = Math.PI / 2;
    targetOuter.position.set(0, 1.24, 0.295);
    const targetRing = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.046, 14), strawMat);
    targetRing.rotation.x = Math.PI / 2;
    targetRing.position.set(0, 1.24, 0.302);
    const targetCenter = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.052, 12), paintGoldMat);
    targetCenter.rotation.x = Math.PI / 2;
    targetCenter.position.set(0, 1.24, 0.308);
    // Side training shield pad
    const shieldPad = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.07), libs.timber);
    shieldPad.position.set(-0.56, 1.38, 0.08);
    shieldPad.rotation.y = 0.28;
    const shieldRim = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.02, 6, 10), paintGoldMat);
    shieldRim.position.set(-0.56, 1.38, 0.12);
    shieldRim.rotation.y = 0.28;
    // Subtle floating marker above dummy
    const markerGeo = new THREE.OctahedronGeometry(0.11, 0);
    const markerMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.75,
      roughness: 0.35,
    });
    const marker = new THREE.Mesh(markerGeo, markerMat);
    marker.name = 'npcMarker';
    marker.position.y = 2.48;
    const hitProxy = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 2.2, 8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitProxy.position.y = 1.1;
    hitProxy.userData = { entityType: 'npc', entityId: entityId || 'npc-dummy-eldoria' };
    group.add(
      basePlank,
      baseCross,
      post,
      torso,
      bandTop,
      bandMid,
      bandBot,
      armBar,
      head,
      helmetRim,
      targetOuter,
      targetRing,
      targetCenter,
      shieldPad,
      shieldRim,
      marker,
      hitProxy
    );
    return { group, hitProxy };
  }

  const robeColor =
    role === 'quest'
      ? 0x1d3b66
      : role === 'merchant'
      ? 0x7f2618
      : role === 'banker'
      ? 0x1e3a2f
      : role === 'captain'
      ? 0x0f294a
      : role === 'trainer'
      ? 0x5b1f1f
      : 0x334155;
  const robeMat = makeClothMat(libs, robeColor);
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe3b893, roughness: 0.74 });
  const hairMat = new THREE.MeshStandardMaterial({
    color: role === 'quest' ? 0xdbeafe : role === 'banker' ? 0x6b7280 : role === 'captain' ? 0x3f2e21 : 0x452414,
    roughness: 0.85,
  });

  // Sculpted draped robe / coat body
  const robe = new THREE.Mesh(
    createOrganicLoftGeo(
      [
        { pos: [0, 0.02, 0], rx: 0.44, rz: 0.38 },
        { pos: [0, 0.56, 0], rx: 0.34, rz: 0.28 },
        { pos: [0, 0.96, 0], rx: 0.26, rz: 0.21 },
        { pos: [0, 1.38, 0.01], rx: 0.36, rz: 0.24, frontBulge: 0.04 },
        { pos: [0, 1.54, 0], rx: 0.18, rz: 0.16 },
      ],
      14
    ),
    robeMat
  );
  robe.castShadow = true;

  // Sculpted arms with wide sleeves
  for (const s of [-1, 1]) {
    const sleeve = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [s * 0.36, 1.42, 0], rx: 0.11, rz: 0.11 },
          { pos: [s * 0.42, 1.08, 0.08], rx: 0.13, rz: 0.13 },
          { pos: [s * 0.38, 0.92, 0.14], rx: 0.075, rz: 0.075 },
        ],
        8
      ),
      robeMat
    );
    sleeve.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.065, 7, 6), skinMat);
    hand.position.set(s * 0.38, 0.88, 0.16);
    group.add(sleeve, hand);
  }

  // Ceremonial mantle / apron
  const shawl = new THREE.Mesh(
    createCurvedCapeGeo(0.54, 0.68, 0.44, 0.03, 10, 5),
    role === 'quest' || role === 'banker' || role === 'captain'
      ? libs.goldMetal
      : role === 'depot' || role === 'trainer'
      ? libs.darkIron
      : libs.leatherMat
  );
  shawl.position.set(0, 1.5, -0.14);

  // Sculpted head
  const head = new THREE.Mesh(
    createOrganicLoftGeo(
      [
        { pos: [0, 1.56, 0.03], rx: 0.12, rz: 0.13 },
        { pos: [0, 1.72, 0.01], rx: 0.185, rz: 0.2 },
        { pos: [0, 1.88, 0], rx: 0.16, rz: 0.17 },
        { pos: [0, 1.94, 0], rx: 0.06, rz: 0.06 },
      ],
      12
    ),
    skinMat
  );
  head.castShadow = true;

  if (role === 'quest') {
    const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.026, 6, 14), libs.goldMetal);
    circlet.rotation.x = Math.PI / 2;
    circlet.position.y = 1.84;
    const beard = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0, 1.62, 0.15],
          [0, 1.46, 0.19],
          [0, 1.28, 0.16],
        ],
        0.09,
        0.02,
        8,
        6
      ),
      hairMat
    );
    const staff = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0.42, 0.02, 0.22],
          [0.4, 1.15, 0.24],
          [0.42, 2.05, 0.22],
        ],
        0.036,
        0.028,
        8,
        6
      ),
      libs.goldMetal
    );
    group.add(circlet, beard, staff);
  } else if (role === 'captain') {
    // Naval Captain tricorn hat, gold epaulettes, and brass spyglass
    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.05, 6), libs.darkLeatherMat);
    hatBrim.position.set(0, 1.88, 0.01);
    const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.16, 10), robeMat);
    hatCrown.position.set(0, 1.97, 0.01);
    const hatTrim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.02, 6, 12), libs.goldMetal);
    hatTrim.rotation.x = Math.PI / 2;
    hatTrim.position.set(0, 1.9, 0.01);
    for (const s of [-1, 1]) {
      const epaulette = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.16), libs.goldMetal);
      epaulette.position.set(s * 0.36, 1.46, 0);
      group.add(epaulette);
    }
    const spyglass = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.42, 8), libs.goldMetal);
    spyglass.rotation.x = Math.PI * 0.38;
    spyglass.position.set(0.38, 0.96, 0.26);
    group.add(hatBrim, hatCrown, hatTrim, spyglass);
  } else if (role === 'trainer') {
    // Martial Guild Trainer with plumed steel helm & halberd
    const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.18, 10), libs.steelMetal);
    helm.position.set(0, 1.89, 0);
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.26, 6), libs.crimsonSteel);
    plume.position.set(0, 2.04, -0.02);
    const halberdShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.032, 2.25, 6), libs.timber);
    halberdShaft.position.set(0.42, 1.12, 0.2);
    const halberdBlade = new THREE.Mesh(createBeveledAxeBladeGeo(0.42, 0.22, 0.025, false, true), libs.steelMetal);
    halberdBlade.position.set(0.42, 2.05, 0.2);
    group.add(helm, plume, halberdShaft, halberdBlade);
  } else if (role === 'banker') {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.21, 0.18, 12), robeMat);
    cap.position.set(0, 1.95, 0);
    const trim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.028, 6, 12), libs.goldMetal);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 1.87;
    const ledger = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.08), libs.leatherMat);
    ledger.position.set(-0.34, 1.0, 0.22);
    ledger.rotation.y = 0.35;
    group.add(cap, trim, ledger);
  } else if (role === 'depot') {
    const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.14, 10), libs.steelMetal);
    helm.position.set(0, 1.89, 0);
    const keyRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.024, 6, 12), libs.goldMetal);
    keyRing.position.set(0.32, 0.96, 0.18);
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.048, 6, 12), libs.leatherMat);
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.96;
    group.add(helm, keyRing, belt);
  } else {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 7), hairMat);
    bun.position.set(0, 1.88, -0.14);
    const beret = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.1, 12), robeMat);
    beret.position.set(0, 1.93, 0.01);
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 6, 12), libs.leatherMat);
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.98;
    group.add(bun, beret, belt);
  }

  const beaconHex =
    role === 'quest'
      ? 0xfacc15
      : role === 'merchant'
      ? 0x34d399
      : role === 'banker'
      ? 0xfbbf24
      : role === 'captain'
      ? 0x22d3ee
      : role === 'trainer'
      ? 0xf87171
      : 0x38bdf8;
  const beaconEmissive =
    role === 'quest'
      ? 0xf59e0b
      : role === 'merchant'
      ? 0x10b981
      : role === 'banker'
      ? 0xd97706
      : role === 'captain'
      ? 0x06b6d4
      : role === 'trainer'
      ? 0xdc2626
      : 0x0284c7;

  const beaconMat = new THREE.MeshStandardMaterial({
    color: beaconHex,
    emissive: beaconEmissive,
    emissiveIntensity: 1.65,
    roughness: 0.18,
  });
  const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), beaconMat);
  marker.position.y = 2.52;
  marker.name = 'npcMarker';

  group.add(robe, shawl, head, marker);

  const hitProxy = createHitProxy(1.15, 2.6, {
    entityType: 'npc',
    entityId: entityId || role,
  });
  group.add(hitProxy);

  // Batch static NPC body parts into ~4 draw calls while keeping animated beacon marker & hitProxy separate
  mergeStaticChildrenByMaterial(group, new Set<THREE.Object3D>([marker, hitProxy]), true);

  return { group, hitProxy };
}
