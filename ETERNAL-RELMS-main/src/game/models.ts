import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  APPEARANCE_PRESETS,
  MONSTER_TEMPLATES,
  VOCATIONS,
  sanitizeAppearance,
  type CharacterAppearance,
  type VocationId,
} from '../shared/gameData';
import type { ProceduralMaterialLibrary } from './materials';
import {
  createBatWingMembraneGeo,
  createBeveledAxeBladeGeo,
  createBeveledSwordBladeGeo,
  createCurvedCapeGeo,
  createHeraldicShieldGeo,
  createOpenHoodGeo,
  createOrganicLoftGeo,
  createTaperedTubeGeo,
  createOrganicLatheGeo,
  createOrganicTubeGeo,
  createExtrudedClawGeo,
  mergeStaticChildrenByMaterial,
} from './sculptGeo';
import {
  attachEquipmentAccessories,
  attachEquipmentBackpack,
  attachEquipmentHeadgear,
  attachEquipmentOffhand,
  attachEquipmentWeapon,
  buildLootOrDroppedItemModel,
} from './equipmentModels';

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
  lod?: THREE.LOD;
  lod1Object?: THREE.Object3D;
  lod2Object?: THREE.Object3D;
  animationMixer?: THREE.AnimationMixer;
  animationActions?: Map<string, THREE.AnimationAction>;
  attackAnim: number;
  hitAnim: number;
  deathAnim: number;
  moveBlend: number;
  runBlend: number;
  animPhase: number;
  vocation?: VocationId;
  isQuadruped?: boolean;
  motionType?: ActorMotionType;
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
  for (const p of pivots) {
    mergeStaticChildrenByMaterial(p, skipSet, true);
  }
}

interface CachedMonsterPrototype {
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
    leftArm?: number[];
    rightArm?: number[];
    wingL?: number[];
    wingR?: number[];
    tail?: number[];
  };
  hitMaterialSet: Set<THREE.Material>;
  baseScale: number;
  isQuadruped?: boolean;
  motionType?: ActorMotionType;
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
  isQuadruped: boolean
): { lod1Geo: THREE.BufferGeometry; lod2Geo: THREE.BufferGeometry } {
  body.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(body);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const sx = Math.max(0.35, size.x);
  const sy = Math.max(0.35, size.y);
  const sz = Math.max(0.35, size.z);
  const minY = Math.max(0, box.min.y);

  // LOD1 (~110-150 tris): recognizable silhouette hull in 1 draw call
  const parts1: THREE.BufferGeometry[] = [];
  if (isQuadruped) {
    const torso = new THREE.CylinderGeometry(sx * 0.34, sx * 0.38, sz * 0.72, 6);
    torso.rotateX(Math.PI / 2);
    torso.translate(center.x, minY + sy * 0.52, center.z);
    parts1.push(paintVertexColor(torso, primaryColor));

    const head = new THREE.ConeGeometry(sx * 0.24, sy * 0.45, 5);
    head.rotateX(Math.PI * 0.44);
    head.translate(center.x, minY + sy * 0.62, center.z + sz * 0.36);
    parts1.push(paintVertexColor(head, secondaryColor));

    for (const lx of [-0.26, 0.26]) {
      for (const lz of [-0.24, 0.24]) {
        const leg = new THREE.BoxGeometry(sx * 0.14, sy * 0.42, sz * 0.12);
        leg.translate(center.x + lx * sx, minY + sy * 0.21, center.z + lz * sz);
        parts1.push(paintVertexColor(leg, secondaryColor));
      }
    }
  } else {
    const legs = new THREE.BoxGeometry(sx * 0.44, sy * 0.42, sz * 0.36);
    legs.translate(center.x, minY + sy * 0.21, center.z);
    parts1.push(paintVertexColor(legs, secondaryColor));

    const torso = new THREE.CylinderGeometry(sx * 0.36, sx * 0.26, sy * 0.42, 6);
    torso.translate(center.x, minY + sy * 0.58, center.z);
    parts1.push(paintVertexColor(torso, primaryColor));

    const head = new THREE.DodecahedronGeometry(Math.min(sx, sy) * 0.22, 0);
    head.translate(center.x, minY + sy * 0.86, center.z + sz * 0.04);
    parts1.push(paintVertexColor(head, accentColor));
  }
  const mergedLod1 = mergeGeometries(parts1, false) ?? paintVertexColor(new THREE.BoxGeometry(sx, sy, sz), primaryColor);
  parts1.forEach((g) => g.dispose());
  mergedLod1.computeBoundingSphere();
  mergedLod1.userData = { sharedCached: true };

  // LOD2 (~16 tris): lightweight faceted silhouette diamond/prism proxy
  const rawLod2 = new THREE.OctahedronGeometry(0.5, 0);
  rawLod2.scale(sx * 0.72, sy * 0.96, sz * 0.72);
  rawLod2.translate(center.x, minY + sy * 0.5, center.z);
  const lod2Geo = paintVertexColor(rawLod2, primaryColor);
  lod2Geo.computeBoundingSphere();
  lod2Geo.userData = { sharedCached: true };

  return { lod1Geo: mergedLod1, lod2Geo };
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

function clonePrototypeMonsterRig(
  proto: CachedMonsterPrototype,
  libs: ProceduralMaterialLibrary,
  entityId: string,
  skipContactShadow = false
): AnimatedActorRig {
  const group = new THREE.Group();
  const body = proto.body.clone(true) as THREE.Group;

  // Clone ONLY hit-flashable materials per instance so each monster flashes red independently on hit;
  // all geometries and non-flashing shared materials stay 100% shared across instances!
  const clonedHitMap = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  const hitMaterials: THREE.MeshStandardMaterial[] = [];

  body.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const m = obj.material;
      if (!Array.isArray(m) && proto.hitMaterialSet.has(m)) {
        let cloned = clonedHitMap.get(m);
        if (!cloned) {
          cloned = (m as THREE.MeshStandardMaterial).clone();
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
  const leftArm = resolveChildPath(body, proto.partPaths.leftArm);
  const rightArm = resolveChildPath(body, proto.partPaths.rightArm);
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
  const hitProxy = createHitProxy(1.25 * proto.baseScale, 2.4 * proto.baseScale, {
    entityType: 'monster',
    entityId,
  });
  group.add(hitProxy);

  return {
    group,
    body,
    lod,
    lod1Object,
    lod2Object,
    torso,
    head,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    wings,
    tail,
    hitProxy,
    hitMaterials,
    attackAnim: 0,
    hitAnim: 0,
    deathAnim: 0,
    moveBlend: 0,
    runBlend: 0,
    animPhase: Math.random() * Math.PI * 2,
    isQuadruped: proto.isQuadruped,
    motionType: proto.motionType,
    baseScale: proto.baseScale,
  };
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
    armorColor = 0xcad3df;
    armorRough = 0.2;
    armorMetal = 0.92;
    cloakColor = equipment.appearance?.cloakAccent ? cloakPresetHex : 0x7e1616;
  } else if (armorId === 'sunfire_cuirass') {
    armorColor = 0x8f3414;
    armorRough = 0.24;
    armorMetal = 0.85;
    cloakColor = equipment.appearance?.cloakAccent ? cloakPresetHex : 0x6c2511;
  } else if (armorId === 'shadow_mail') {
    armorColor = 0x23252b;
    armorRough = 0.34;
    armorMetal = 0.84;
    cloakColor = equipment.appearance?.cloakAccent ? cloakPresetHex : 0x29255a;
  } else if (armorId === 'knight_armor') {
    armorColor = 0xb8c3d1;
    armorRough = 0.22;
    armorMetal = 0.9;
    cloakColor = equipment.appearance?.cloakAccent ? cloakPresetHex : 0x6b161b;
  } else if (armorId === 'plate_armor') {
    armorColor = 0x7b8796;
    armorRough = 0.3;
    armorMetal = 0.86;
  } else if (armorId === 'celestial_hunter_mail') {
    armorColor = 0x9e7936;
    armorRough = 0.32;
    armorMetal = 0.76;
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
    // Knight: short contoured mail skirt & armored steel side tassets (no giant cartoon red apron)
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

  // Contoured Shoulder Pauldrons / Vocation Mantles
  if (armorId || !isLowDetail) {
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
  const { bowString, drawnAmmo } = attachEquipmentWeapon(equipment.weaponId, leftHand, rightHand, libs);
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
export function createMonsterModel(
  templateId: string,
  libs: ProceduralMaterialLibrary,
  entityId: string,
  skipContactShadow = false
): AnimatedActorRig {
  const tpl = MONSTER_TEMPLATES[templateId] || MONSTER_TEMPLATES.rat;
  let libCache = monsterPrototypeCache.get(libs);
  if (!libCache) {
    libCache = new Map<string, CachedMonsterPrototype>();
    monsterPrototypeCache.set(libs, libCache);
  }
  const existingProto = libCache.get(templateId);
  if (existingProto) {
    return clonePrototypeMonsterRig(existingProto, libs, entityId, skipContactShadow);
  }

  const body = new THREE.Group();

  const primaryMat = new THREE.MeshStandardMaterial({
    color: tpl.primaryColor,
    roughness: 0.8,
    metalness: 0.08,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: tpl.secondaryColor,
    roughness: 0.65,
    metalness: 0.2,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: tpl.accentColor,
    emissive: tpl.accentColor,
    emissiveIntensity: templateId === 'rat' ? 0.2 : 1.05,
    roughness: 0.26,
    metalness: 0.22,
  });
  const hitMaterials: THREE.MeshStandardMaterial[] = [primaryMat, secondaryMat];

  let torso: THREE.Object3D | undefined;
  let head: THREE.Object3D | undefined;
  let leftLeg: THREE.Object3D | undefined;
  let rightLeg: THREE.Object3D | undefined;
  let leftArm: THREE.Object3D | undefined;
  let rightArm: THREE.Object3D | undefined;
  let wings: [THREE.Object3D, THREE.Object3D] | undefined;
  let tail: THREE.Object3D | undefined;

  // ============================================================================
  // SHOWCASE CREATURE 1: SEWER RAT (Natural Feral Rodent Anatomy, Matted Fur, Sinuous Tail)
  // ============================================================================
  if (templateId === 'rat') {
    const ratFurMat = libs.furMat.clone();
    ratFurMat.color.setHex(0x9a8f82); // Weathered ash-umber sewer pelt (not flat chocolate brown)
    const bellyFurMat = libs.furMat.clone();
    bellyFurMat.color.setHex(0xb8aea0); // Dusty grey-tan underbelly
    const tailLeatherMat = libs.leatherMat.clone();
    tailLeatherMat.color.setHex(0xa88a82); // Muted dusky grey-pink scaly rodent skin
    tailLeatherMat.roughness = 0.68;
    const darkEyeMat = new THREE.MeshStandardMaterial({
      color: 0x110a0a,
      emissive: 0x260808,
      emissiveIntensity: 0.22,
      roughness: 0.14,
      metalness: 0.25,
    });
    const ratLegMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.82,
      metalness: 0.04,
    });
    const toothMat = new THREE.MeshStandardMaterial({ color: 0xded2b2, roughness: 0.42 });
    hitMaterials.push(ratFurMat, bellyFurMat, ratLegMat);

    const torsoGroup = new THREE.Group();
    torsoGroup.position.y = 0.39;

    // Sleek, hunched predatory rodent torso: arched muscular haunches -> tucked waist -> bony shoulders
    const ratBodyGeo = createOrganicLoftGeo(
      [
        { pos: [0, -0.05, -0.66], rx: 0.1, rz: 0.095 },
        { pos: [0, 0.05, -0.46], rx: 0.29, rz: 0.275, topRidge: 0.065, flatBottom: 0.12 },
        { pos: [0, 0.11, -0.18], rx: 0.32, rz: 0.305, topRidge: 0.085, flatBottom: 0.22 },
        { pos: [0, 0.06, 0.14], rx: 0.235, rz: 0.225, topRidge: 0.05, flatBottom: 0.26 },
        { pos: [0, 0.025, 0.38], rx: 0.195, rz: 0.18, topRidge: 0.035 },
        { pos: [0, -0.005, 0.52], rx: 0.135, rz: 0.125 },
      ],
      14,
      'z'
    );
    const ratBody = new THREE.Mesh(ratBodyGeo, ratFurMat);
    ratBody.castShadow = true;
    torsoGroup.add(ratBody);
    const ratLatheBody = new THREE.Mesh(
      createOrganicLatheGeo(0.29, 0.34, 1.12, 0.035, 20),
      ratFurMat
    );
    ratLatheBody.rotation.x = Math.PI / 2;
    ratLatheBody.position.set(0, 0.02, -0.05);
    ratLatheBody.scale.set(1.08, 0.92, 1);
    ratLatheBody.castShadow = true;
    torsoGroup.add(ratLatheBody);

    // Subtle paler underbelly fur sweep
    const bellyMesh = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, -0.11, -0.36], rx: 0.18, rz: 0.08 },
          { pos: [0, -0.13, -0.06], rx: 0.2, rz: 0.09 },
          { pos: [0, -0.1, 0.24], rx: 0.15, rz: 0.075 },
        ],
        10,
        'z'
      ),
      bellyFurMat
    );
    torsoGroup.add(bellyMesh);

    // Scruffy dorsal shoulder hackles along hunched spine
    const hackles = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0.12, 0.08], rx: 0.18, rz: 0.14, topRidge: 0.07 },
          { pos: [0, 0.09, 0.28], rx: 0.16, rz: 0.13, topRidge: 0.055 },
          { pos: [0, 0.04, 0.44], rx: 0.11, rz: 0.09, topRidge: 0.025 },
        ],
        10,
        'z'
      ),
      ratFurMat
    );
    torsoGroup.add(hackles);

    for (let i = 0; i < 9; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const tuft = new THREE.Mesh(
        new THREE.ConeGeometry(0.035 + (i % 3) * 0.006, 0.14 + (i % 4) * 0.018, 5),
        i % 3 === 0 ? bellyFurMat : ratFurMat
      );
      tuft.position.set(
        side * (0.24 + (i % 3) * 0.055),
        0.15 + (i % 4) * 0.035,
        -0.48 + i * 0.09
      );
      tuft.rotation.z = -side * (0.22 + (i % 3) * 0.08);
      tuft.rotation.x = 0.18;
      torsoGroup.add(tuft);
    }

    // Anatomical Rodent Head (sculpted brow, full cheeks, tapered narrow muzzle, cupped ears, fine whiskers)
    const headGroup = new THREE.Group();
    headGroup.position.set(0, -0.01, 0.5);

    const ratHeadGeo = createOrganicLoftGeo(
      [
        { pos: [0, 0.025, -0.06], rx: 0.145, rz: 0.135 },
        { pos: [0, 0.04, 0.07], rx: 0.175, rz: 0.145, topRidge: 0.032, flatBottom: 0.14 },
        { pos: [0, 0.01, 0.23], rx: 0.118, rz: 0.098, topRidge: 0.018 },
        { pos: [0, -0.025, 0.39], rx: 0.062, rz: 0.054 },
        { pos: [0, -0.036, 0.5], rx: 0.03, rz: 0.026 },
      ],
      12,
      'z'
    );
    const ratHeadMesh = new THREE.Mesh(ratHeadGeo, ratFurMat);
    ratHeadMesh.castShadow = true;
    headGroup.add(ratHeadMesh);

    // Subtle lower mandible & chin under muzzle
    const jaw = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, -0.065, 0.12], rx: 0.095, rz: 0.042 },
          { pos: [0, -0.068, 0.32], rx: 0.052, rz: 0.03 },
          { pos: [0, -0.062, 0.42], rx: 0.026, rz: 0.02 },
        ],
        8,
        'z'
      ),
      ratFurMat
    );
    headGroup.add(jaw);

    // Wet dusky-rose rodent nose tip
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), tailLeatherMat);
    nose.scale.set(1.12, 0.85, 1.2);
    nose.position.set(0, -0.034, 0.51);
    headGroup.add(nose);

    for (const s of [-1, 1]) {
      const incisor = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.056, 0.014), toothMat);
      incisor.position.set(s * 0.014, -0.078, 0.425);
      incisor.rotation.x = 0.25;
      headGroup.add(incisor);
    }

    // Cupped folded rodent ears, hooded dark eyes, & splayed whiskers
    for (const s of [-1, 1]) {
      const earGroup = new THREE.Group();
      earGroup.position.set(s * 0.132, 0.128, -0.015);
      earGroup.rotation.set(-0.42, s * 0.58, -s * 0.52);

      const outerEar = new THREE.Mesh(
        new THREE.SphereGeometry(0.088, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.58),
        ratFurMat
      );
      outerEar.scale.set(0.92, 0.42, 1.08);
      outerEar.rotation.x = -Math.PI * 0.48;
      const innerEar = new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.52),
        tailLeatherMat
      );
      innerEar.scale.set(0.86, 0.36, 1.02);
      innerEar.rotation.x = -Math.PI * 0.48;
      innerEar.position.z = 0.008;
      earGroup.add(outerEar, innerEar);
      headGroup.add(earGroup);

      // Subtle brow ridge shading over glossy dark eye
      const brow = new THREE.Mesh(new THREE.SphereGeometry(0.038, 7, 5), ratFurMat);
      brow.scale.set(0.85, 0.45, 1.25);
      brow.position.set(s * 0.118, 0.076, 0.165);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), darkEyeMat);
      eye.position.set(s * 0.122, 0.052, 0.175);
      headGroup.add(brow, eye);

      for (let w = 0; w < 3; w++) {
        const wy = -0.034 + (w - 1) * 0.02;
        const wz = 0.37 + w * 0.024;
        const whisker = new THREE.Mesh(
          createTaperedTubeGeo(
            [
              [s * 0.044, wy, wz],
              [s * 0.15, wy - 0.01, wz + 0.018],
              [s * 0.25, wy - 0.03, wz - 0.032],
            ],
            0.0042,
            0.0016,
            5,
            4
          ),
          darkEyeMat
        );
        headGroup.add(whisker);
      }
    }
    torsoGroup.add(headGroup);
    head = headGroup;

    // Long natural tapered leathery/scaly sewer rat tail trailing low with graceful S-curve
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, -0.045, -0.62);
    const tailMesh = new THREE.Mesh(
      createOrganicTubeGeo(
        [
          [0, 0, 0],
          [0.05, -0.14, -0.34],
          [-0.08, -0.25, -0.74],
          [0.04, -0.27, -1.16],
          [0.14, -0.22, -1.48],
        ],
        0.042,
        8
      ),
      tailLeatherMat
    );
    tailMesh.castShadow = true;
    tailPivot.add(tailMesh);
    torsoGroup.add(tailPivot);
    tail = tailPivot;

    body.add(torsoGroup);
    torso = torsoGroup;

    // 4 Articulated Crouched Digitigrade Rodent Legs (vertex-colored fur haunch + dusky paw = 1 draw call per leg)
    const makeRatLeg = (x: number, z: number, isHind: boolean) => {
      const p = new THREE.Group();
      p.position.set(x, isHind ? 0.37 : 0.31, z);

      const parts: THREE.BufferGeometry[] = [];
      const upperGeo = createOrganicLoftGeo(
        [
          { pos: [0, 0.08, 0], rx: isHind ? 0.118 : 0.088, rz: isHind ? 0.145 : 0.095 },
          { pos: [0, -0.11, isHind ? -0.05 : 0.015], rx: isHind ? 0.085 : 0.06, rz: isHind ? 0.1 : 0.065 },
          { pos: [0, -0.22, isHind ? -0.08 : 0.008], rx: 0.048, rz: 0.052 },
        ],
        8
      );
      parts.push(paintVertexColor(upperGeo, 0x9a8f82));

      const lowerGeo = createTaperedTubeGeo(
        [
          [0, -0.2, isHind ? -0.07 : 0.008],
          [0, isHind ? -0.34 : -0.3, isHind ? 0.02 : 0.035],
        ],
        0.038,
        0.024,
        6,
        6
      );
      parts.push(paintVertexColor(lowerGeo, 0xa88a82));

      const pawY = isHind ? -0.35 : -0.305;
      const pawZ = isHind ? 0.045 : 0.052;
      const pawGeo = new THREE.SphereGeometry(0.04, 7, 5);
      pawGeo.scale(1.02, 0.44, 1.48);
      pawGeo.translate(0, pawY, pawZ);
      parts.push(paintVertexColor(pawGeo, 0xa88a82));

      for (const tx of [-0.024, 0, 0.024]) {
        const toe = new THREE.Mesh(
          createExtrudedClawGeo(0.052, 0.018, 0.012, 0.008),
          tailLeatherMat
        );
        toe.position.set(tx, pawY - 0.005, pawZ + 0.06);
        toe.rotation.x = Math.PI * 0.72;
        p.add(toe);
      }

      const mergedLegGeo = mergeGeometries(parts, false) ?? parts[0];
      parts.forEach((g) => g.dispose());
      const legMesh = new THREE.Mesh(mergedLegGeo, ratLegMat);
      legMesh.castShadow = true;
      p.add(legMesh);
      return p;
    };

    const fl = makeRatLeg(-0.175, 0.26, false);
    const fr = makeRatLeg(0.175, 0.26, false);
    const bl = makeRatLeg(-0.225, -0.35, true);
    const br = makeRatLeg(0.225, -0.35, true);
    body.add(fl, fr, bl, br);
    leftLeg = fl;
    rightLeg = fr;
    leftArm = br;
    rightArm = bl;
  }
  // ============================================================================
  // SHOWCASE CREATURE 2: CAVE TROLL (Hulking Muscular Hunched Brute, Rough Skin, Oversized Arms)
  // ============================================================================
  else if (templateId === 'cave_troll' || templateId === 'troll_chieftain') {
    const isChieftain = templateId === 'troll_chieftain';
    const trollSkin = libs.trollHideMat.clone();
    if (isChieftain) {
      trollSkin.color.setHex(0x65553d);
    }
    const mossMat = new THREE.MeshStandardMaterial({ color: isChieftain ? 0x6b21a8 : 0x3b4d2c, roughness: 0.95 });
    const toothMat = new THREE.MeshStandardMaterial({ color: 0xe6dec5, roughness: 0.42 });
    const eyeGlow = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: isChieftain ? 0xf59e0b : 0xd97706,
      emissiveIntensity: 1.5,
      roughness: 0.15,
    });
    hitMaterials.push(trollSkin);

    // Thick bowed troll legs with heavy flat 3-toed clawed feet (hip y = 0.78)
    const makeTrollLeg = (xOff: number) => {
      const p = new THREE.Group();
      p.position.set(xOff, 0.78, 0);
      const bow = xOff < 0 ? -0.06 : 0.06;

      const legMesh = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, 0.04, 0], rx: 0.22, rz: 0.22 },
            { pos: [bow, -0.22, 0.03], rx: 0.21, rz: 0.22, frontBulge: 0.04 },
            { pos: [bow * 1.15, -0.44, 0.01], rx: 0.17, rz: 0.18 },
            { pos: [bow * 0.6, -0.62, -0.02], rx: 0.18, rz: 0.19, backBulge: 0.04 },
            { pos: [0, -0.74, 0], rx: 0.15, rz: 0.16 },
          ],
          11
        ),
        trollSkin
      );
      legMesh.castShadow = true;

      const foot = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, -0.74, -0.14], rx: 0.15, rz: 0.09, flatBottom: 0.6 },
            { pos: [0, -0.74, 0.06], rx: 0.18, rz: 0.1, flatBottom: 0.6 },
            { pos: [0, -0.75, 0.25], rx: 0.16, rz: 0.07, flatBottom: 0.6 },
          ],
          9,
          'z'
        ),
        trollSkin
      );
      foot.castShadow = true;
      for (const tx of [-0.1, 0, 0.1]) {
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.11, 5), libs.darkIron);
        claw.rotation.x = Math.PI * 0.44;
        claw.position.set(tx, -0.76, 0.31);
        p.add(claw);
      }

      p.add(legMesh, foot);
      return p;
    };
    leftLeg = makeTrollLeg(-0.29);
    rightLeg = makeTrollLeg(0.29);
    body.add(leftLeg, rightLeg);

    // Massive Forward-Hunched Muscular Torso
    const torsoGroup = new THREE.Group();
    torsoGroup.position.y = 0.76;
    body.add(torsoGroup);
    torso = torsoGroup;

    const trollTorsoGeo = createOrganicLoftGeo(
      [
        { pos: [0, 0.0, 0], rx: 0.38, rz: 0.32, frontBulge: 0.08 },
        { pos: [0, 0.22, 0.04], rx: 0.44, rz: 0.38, frontBulge: 0.14, backBulge: 0.05 },
        { pos: [0, 0.52, 0.07], rx: 0.54, rz: 0.42, frontBulge: 0.1, backBulge: 0.12 },
        { pos: [0, 0.82, 0.06], rx: 0.62, rz: 0.44, backBulge: 0.2 },
        { pos: [0, 1.06, -0.02], rx: 0.46, rz: 0.36, backBulge: 0.18 },
        { pos: [0, 1.18, -0.08], rx: 0.22, rz: 0.2 },
      ],
      14
    );
    const trollTorso = new THREE.Mesh(trollTorsoGeo, trollSkin);
    trollTorso.castShadow = true;
    torsoGroup.add(trollTorso);
    const trollBelly = new THREE.Mesh(
      createOrganicLatheGeo(0.46, 0.54, 0.92, 0.06, 18),
      trollSkin
    );
    trollBelly.rotation.x = Math.PI / 2;
    trollBelly.position.set(0, 0.22, 0.34);
    trollBelly.scale.set(1.12, 1, 0.82);
    trollBelly.castShadow = true;
    torsoGroup.add(trollBelly);

    for (let i = 0; i < 6; i++) {
      const bellyPlate = new THREE.Mesh(
        new THREE.SphereGeometry(0.09 - i * 0.004, 7, 5),
        mossMat
      );
      const side = i % 2 === 0 ? -1 : 1;
      bellyPlate.scale.set(1.2, 0.72, 0.45);
      bellyPlate.position.set(side * (0.12 + (i % 3) * 0.07), 0.18 - i * 0.09, 0.34);
      torsoGroup.add(bellyPlate);
    }

    // Jagged mossy dorsal spine bumps & shaggy shoulder moss tufts
    for (let i = 0; i < 4; i++) {
      const hump = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14 - i * 0.015, 0), mossMat);
      hump.scale.set(0.8, 1.25, 0.9);
      hump.position.set(0, 0.98 - i * 0.19, -0.34 - (i < 2 ? 0.08 : 0.02));
      torsoGroup.add(hump);
    }

    if (isChieftain) {
      // Bone & skull shoulder trophy rack for Troll Chieftain
      const bonePauldron = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), libs.boneMat);
      bonePauldron.scale.set(1.2, 0.9, 1.1);
      bonePauldron.position.set(-0.56, 0.94, 0.06);
      const trophyHornL = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.34, 6), toothMat);
      trophyHornL.position.set(-0.66, 1.16, 0.08);
      trophyHornL.rotation.z = 0.45;
      const trophyHornR = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.34, 6), toothMat);
      trophyHornR.position.set(-0.46, 1.16, 0.08);
      trophyHornR.rotation.z = -0.35;
      torsoGroup.add(bonePauldron, trophyHornL, trophyHornR);
    }

    // Ragged leather hide loincloth & rope belt
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.07, 6, 12), libs.leatherMat);
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(1.02, 0.88, 1);
    belt.position.set(0, 0.1, 0.04);
    const loinFront = new THREE.Mesh(createCurvedCapeGeo(0.36, 0.28, 0.46, 0.03, 6, 5), libs.leatherMat);
    loinFront.position.set(0, 0.08, 0.4);
    loinFront.rotation.y = Math.PI;
    const loinBack = new THREE.Mesh(createCurvedCapeGeo(0.4, 0.34, 0.42, 0.03, 6, 5), libs.leatherMat);
    loinBack.position.set(0, 0.08, -0.32);
    torsoGroup.add(belt, loinFront, loinBack);

    // Recognizable Heavy-Jawed Troll Head nestled low in front of hunched trapezius
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.88, 0.38);

    const trollSkull = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, -0.1, 0.14], rx: 0.24, rz: 0.22, frontBulge: 0.12 },
          { pos: [0, 0.04, 0.08], rx: 0.26, rz: 0.25, frontBulge: 0.08 },
          { pos: [0, 0.2, 0.03], rx: 0.25, rz: 0.26, frontBulge: 0.07 },
          { pos: [0, 0.32, -0.02], rx: 0.19, rz: 0.2 },
          { pos: [0, 0.38, -0.04], rx: 0.09, rz: 0.1 },
        ],
        12
      ),
      trollSkin
    );
    trollSkull.castShadow = true;

    // Wide bulbous troll nose + sculpted curved overhanging brow ridge + dark snarl mouth
    const nose = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1, 1), trollSkin);
    nose.scale.set(1.18, 0.85, 1.25);
    nose.position.set(0, 0.075, 0.37);

    const brow = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [-0.22, 0.21, 0.27],
          [0, 0.225, 0.385],
          [0.22, 0.21, 0.27],
        ],
        0.052,
        0.052,
        8,
        6
      ),
      trollSkin
    );
    const socketMat = new THREE.MeshStandardMaterial({ color: 0x1b2119, roughness: 0.92 });
    const mouthDark = new THREE.Mesh(
      new THREE.SphereGeometry(0.135, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0x220f0f, roughness: 0.92 })
    );
    mouthDark.scale.set(1.32, 0.42, 0.72);
    mouthDark.position.set(0, -0.045, 0.355);

    headGroup.add(trollSkull, nose, brow, mouthDark);
    if (isChieftain) {
      const chieftainCrown = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.035, 6, 12), libs.goldMetal);
      chieftainCrown.rotation.x = Math.PI / 2;
      chieftainCrown.position.set(0, 0.32, -0.01);
      const crest = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 5), accentMat);
      crest.position.set(0, 0.44, 0.04);
      headGroup.add(chieftainCrown, crest);
    }

    for (const s of [-1, 1]) {
      // Dark eye socket + fiercely glinting amber eyes set visibly beneath the overhanging brow
      const socket = new THREE.Mesh(new THREE.SphereGeometry(0.068, 7, 6), socketMat);
      socket.scale.set(1.15, 0.85, 0.7);
      socket.position.set(s * 0.11, 0.15, 0.315);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.042, 7, 6), eyeGlow);
      eye.position.set(s * 0.11, 0.15, 0.348);

      // Prominent curved lower underbite tusks protruding cleanly past the jaw
      const fang = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [s * 0.115, -0.08, 0.36],
            [s * 0.135, 0.02, 0.44],
            [s * 0.11, 0.125, 0.41],
          ],
          0.042,
          0.008,
          7,
          6
        ),
        toothMat
      );

      // Prominent drooping pointed troll ears
      const ear = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [s * 0.24, 0.18, 0.04],
            [s * 0.42, 0.14, -0.02],
            [s * 0.56, 0.02, -0.08],
          ],
          0.068,
          0.014,
          7,
          6
        ),
        trollSkin
      );
      headGroup.add(socket, eye, fang, ear);
    }
    torsoGroup.add(headGroup);
    head = headGroup;

    // Oversized Ape-Like Muscular Troll Arms with Rounded Deltoid Caps reaching down near the knees!
    const makeTrollArm = (xOff: number) => {
      const arm = new THREE.Group();
      arm.position.set(xOff, 0.82, 0.08);
      const s = xOff < 0 ? -1 : 1;

      const deltoidCap = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), trollSkin);
      deltoidCap.scale.set(1.05, 0.95, 1.05);
      deltoidCap.position.set(0, 0.04, 0);
      deltoidCap.castShadow = true;

      const armGeo = createOrganicLoftGeo(
        [
          { pos: [0, 0.04, 0], rx: 0.21, rz: 0.21 },
          { pos: [s * 0.06, -0.22, 0.04], rx: 0.19, rz: 0.2 },
          { pos: [s * 0.07, -0.46, 0.08], rx: 0.16, rz: 0.17 },
          { pos: [s * 0.06, -0.74, 0.15], rx: 0.23, rz: 0.24, frontBulge: 0.05 },
          { pos: [s * 0.04, -1.04, 0.2], rx: 0.17, rz: 0.18 },
        ],
        11
      );
      const armMesh = new THREE.Mesh(armGeo, trollSkin);
      armMesh.castShadow = true;

      const fist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 1), trollSkin);
      fist.scale.set(1.0, 1.1, 1.15);
      fist.position.set(s * 0.04, -1.16, 0.22);
      fist.castShadow = true;
      for (let f = -1; f <= 1; f++) {
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.12, 5), libs.darkIron);
        claw.rotation.x = Math.PI * 0.72;
        claw.position.set(s * 0.04 + f * 0.065, -1.28, 0.28);
        arm.add(claw);
      }

      arm.add(deltoidCap, armMesh, fist);
      return arm;
    };

    leftArm = makeTrollArm(-0.62);
    rightArm = makeTrollArm(0.62);

    // Gnarled Spiked Tree-Trunk Warclub gripped in right oversized fist
    const clubGroup = new THREE.Group();
    clubGroup.position.set(0.04, -1.14, 0.26);
    const clubBody = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0, 0, -0.25],
          [0.02, 0.03, 0.25],
          [-0.03, 0.08, 0.78],
          [0.04, 0.14, 1.28],
        ],
        0.075,
        isChieftain ? 0.24 : 0.2,
        12,
        8,
        (t) => 1 - Math.pow(t, 1.35)
      ),
      isChieftain ? libs.darkIron : libs.bark
    );
    clubBody.castShadow = true;
    const ironBand = new THREE.Mesh(
      new THREE.TorusGeometry(isChieftain ? 0.21 : 0.17, 0.032, 6, 10),
      isChieftain ? libs.goldMetal : libs.darkIron
    );
    ironBand.position.set(0.01, 0.11, 1.05);
    clubGroup.add(clubBody, ironBand);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.18, 5), libs.steelMetal);
      spike.position.set(0.02 + Math.cos(a) * 0.17, 0.12 + Math.sin(a) * 0.17, 1.12);
      spike.rotation.z = a - Math.PI / 2;
      clubGroup.add(spike);
    }
    rightArm.add(clubGroup);
    torsoGroup.add(leftArm, rightArm);
  }
  // ============================================================================
  // SHOWCASE CREATURE 3: ORC WARRIOR / SHAMAN / WARLORD / IRONCROWN WARLORD
  // ============================================================================
  else if (
    templateId === 'orc_warrior' ||
    templateId === 'orc_shaman' ||
    templateId === 'orc_warlord' ||
    templateId === 'aether_orc_warlord'
  ) {
    const isOrcShaman = templateId === 'orc_shaman';
    const isAetherWarlord = templateId === 'aether_orc_warlord';
    const isOrcWarlord = templateId === 'orc_warlord' || isAetherWarlord;
    const orcSkin = libs.orcSkinMat.clone();
    if (isAetherWarlord) orcSkin.color.setHex(0x213b1f);
    else if (isOrcWarlord) orcSkin.color.setHex(0x284b26);
    if (isOrcShaman) orcSkin.color.setHex(0x46632b);
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x181513, roughness: 0.92 });
    const tuskMat = new THREE.MeshStandardMaterial({ color: 0xf1e8cf, roughness: 0.36 });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: isAetherWarlord ? 0xff4500 : isOrcShaman ? 0xfb923c : 0xff6b35,
      emissive: isAetherWarlord ? 0xea580c : isOrcShaman ? 0xea580c : 0xdc2626,
      emissiveIntensity: isAetherWarlord ? 2.1 : 1.55,
      roughness: 0.18,
    });
    hitMaterials.push(orcSkin);

    // Muscular Orc Legs with Fur-Trimmed War Boots
    const makeOrcLeg = (xOff: number) => {
      const p = new THREE.Group();
      p.position.set(xOff, 0.84, 0);

      const thigh = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, 0.02, 0], rx: 0.17, rz: 0.175 },
            { pos: [0, -0.22, 0.02], rx: 0.16, rz: 0.168, frontBulge: 0.03 },
            { pos: [0, -0.44, 0], rx: 0.125, rz: 0.13 },
          ],
          10
        ),
        orcSkin
      );
      thigh.castShadow = true;

      const boot = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, -0.42, 0], rx: 0.14, rz: 0.145 },
            { pos: [0, -0.62, -0.01], rx: 0.125, rz: 0.135 },
            { pos: [0, -0.78, 0.01], rx: 0.115, rz: 0.125 },
          ],
          10
        ),
        libs.leatherMat
      );
      boot.castShadow = true;

      const furCuff = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.042, 6, 10), libs.furMat);
      furCuff.rotation.x = Math.PI / 2;
      furCuff.position.y = -0.44;

      const foot = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, -0.78, -0.1], rx: 0.115, rz: 0.08, flatBottom: 0.55 },
            { pos: [0, -0.78, 0.14], rx: 0.125, rz: 0.075, flatBottom: 0.55 },
            { pos: [0, -0.8, 0.24], rx: 0.08, rz: 0.045, flatBottom: 0.55 },
          ],
          9,
          'z'
        ),
        libs.darkIron
      );
      p.add(thigh, boot, furCuff, foot);
      return p;
    };
    leftLeg = makeOrcLeg(-0.21);
    rightLeg = makeOrcLeg(0.21);
    body.add(leftLeg, rightLeg);

    // Broad Muscular V-Tapered Orc Torso
    const torsoGroup = new THREE.Group();
    torsoGroup.position.y = 0.84;
    body.add(torsoGroup);
    torso = torsoGroup;

    const orcChest = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0.0, 0], rx: 0.3, rz: 0.24 },
          { pos: [0, 0.18, 0.02], rx: 0.32, rz: 0.26, frontBulge: 0.05 },
          { pos: [0, 0.44, 0.04], rx: 0.44, rz: 0.32, frontBulge: 0.1, backBulge: 0.06 },
          { pos: [0, 0.68, 0.03], rx: 0.49, rz: 0.34, frontBulge: 0.08, backBulge: 0.09 },
          { pos: [0, 0.84, 0.0], rx: 0.34, rz: 0.25 },
        ],
        14
      ),
      orcSkin
    );
    orcChest.castShadow = true;
    torsoGroup.add(orcChest);

    // Crossed Studded Leather War Harness wrapping cleanly over outer pectorals + Iron Medallion + Belt + War-Kilt
    const strap1 = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [-0.36, 0.78, 0.22],
          [-0.14, 0.6, 0.44],
          [0.02, 0.42, 0.46],
          [0.24, 0.22, 0.35],
          [0.32, 0.12, 0.24],
        ],
        0.054,
        0.054,
        12,
        6
      ),
      libs.leatherMat
    );
    const strap2 = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0.36, 0.78, 0.22],
          [0.14, 0.6, 0.44],
          [-0.02, 0.42, 0.46],
          [-0.24, 0.22, 0.35],
          [-0.32, 0.12, 0.24],
        ],
        0.05,
        0.05,
        12,
        6
      ),
      libs.leatherMat
    );
    const chestMedallion = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.04, 8), libs.darkIron);
    chestMedallion.rotation.x = Math.PI / 2;
    chestMedallion.position.set(0, 0.46, 0.47);
    const chestSpike = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.1, 5), libs.steelMetal);
    chestSpike.rotation.x = Math.PI / 2;
    chestSpike.position.set(0, 0.46, 0.52);

    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.065, 7, 14), libs.leatherMat);
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(1.02, 0.84, 1);
    belt.position.y = 0.1;

    const skullBuckle = new THREE.Mesh(new THREE.DodecahedronGeometry(0.105, 0), libs.goldMetal);
    skullBuckle.scale.set(1, 1.15, 0.55);
    skullBuckle.position.set(0, 0.1, 0.31);

    const kiltFront = new THREE.Mesh(createCurvedCapeGeo(0.32, 0.42, 0.44, 0.03, 6, 5), libs.leatherMat);
    kiltFront.position.set(0, 0.08, 0.29);
    kiltFront.rotation.y = Math.PI;
    const kiltBack = new THREE.Mesh(createCurvedCapeGeo(0.36, 0.46, 0.44, 0.03, 6, 5), libs.leatherMat);
    kiltBack.position.set(0, 0.08, -0.25);

    torsoGroup.add(strap1, strap2, chestMedallion, chestSpike, belt, skullBuckle, kiltFront, kiltBack);

    // Asymmetric Brutal Layered Spiked Iron Pauldron (Left) & Hide Guard (Right)
    const leftPauld = new THREE.Group();
    leftPauld.position.set(-0.5, 0.74, 0);
    leftPauld.rotation.z = 0.28;
    const pPlate = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, -0.14, 0], rx: 0.24, rz: 0.26 },
          { pos: [-0.03, 0.02, 0], rx: 0.22, rz: 0.24 },
          { pos: [0, 0.15, 0], rx: 0.11, rz: 0.13 },
        ],
        10
      ),
      libs.darkIron
    );
    pPlate.castShadow = true;
    leftPauld.add(pPlate);
    for (const sz of [-0.11, 0, 0.11]) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.24, 5), libs.steelMetal);
      sp.position.set(-0.08, 0.18, sz);
      sp.rotation.z = 0.42;
      leftPauld.add(sp);
    }
    const rightGuard = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0.48, 0.62, 0], rx: 0.18, rz: 0.2 },
          { pos: [0.5, 0.74, 0], rx: 0.17, rz: 0.19 },
          { pos: [0.45, 0.82, 0], rx: 0.08, rz: 0.1 },
        ],
        9
      ),
      libs.leatherMat
    );
    torsoGroup.add(leftPauld, rightGuard);

    // Recognizable Fierce Orc Head (square prognathous jaw, curved ivory tusks, brow ridge, topknot, swept ears)
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.84, 0.08);

    const orcSkull = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0.02, 0.08], rx: 0.19, rz: 0.18, frontBulge: 0.1 },
          { pos: [0, 0.14, 0.05], rx: 0.22, rz: 0.21, frontBulge: 0.07 },
          { pos: [0, 0.28, 0.02], rx: 0.23, rz: 0.23, frontBulge: 0.05 },
          { pos: [0, 0.39, 0], rx: 0.18, rz: 0.19 },
          { pos: [0, 0.45, -0.01], rx: 0.08, rz: 0.09 },
        ],
        12
      ),
      orcSkin
    );
    orcSkull.castShadow = true;

    // Sculpted furrowed V-angled orc brow + flat nose + visible snarling mouth cavity
    const browRidge = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [-0.19, 0.295, 0.23],
          [0, 0.275, 0.335],
          [0.19, 0.295, 0.23],
        ],
        0.042,
        0.042,
        8,
        6
      ),
      orcSkin
    );
    const flatNose = new THREE.Mesh(new THREE.DodecahedronGeometry(0.065, 0), orcSkin);
    flatNose.scale.set(1.25, 0.78, 1.0);
    flatNose.position.set(0, 0.19, 0.315);
    const mouthCavity = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0x240e0e, roughness: 0.92 })
    );
    mouthCavity.scale.set(1.28, 0.38, 0.65);
    mouthCavity.position.set(0, 0.09, 0.31);
    const orcSocketMat = new THREE.MeshStandardMaterial({ color: 0x1e2c14, roughness: 0.92 });

    // Iron-ringed braided war-topknot
    const hairRing = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.022, 6, 10), libs.darkIron);
    hairRing.rotation.x = Math.PI / 2;
    hairRing.position.set(0, 0.46, -0.04);
    const topknot = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0, 0.46, -0.04],
          [0, 0.58, -0.12],
          [0, 0.46, -0.28],
          [0, 0.22, -0.34],
        ],
        0.07,
        0.02,
        12,
        6
      ),
      hairMat
    );
    headGroup.add(orcSkull, browRidge, flatNose, mouthCavity, hairRing, topknot);

    for (const s of [-1, 1]) {
      const socket = new THREE.Mesh(new THREE.SphereGeometry(0.056, 7, 6), orcSocketMat);
      socket.scale.set(1.15, 0.8, 0.65);
      socket.position.set(s * 0.1, 0.24, 0.275);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 7, 6), eyeMat);
      eye.position.set(s * 0.1, 0.24, 0.302);

      // Thick curved ivory lower tusks sweeping outward & upward cleanly past the jaw corners
      const tusk = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [s * 0.115, 0.055, 0.29],
            [s * 0.165, 0.12, 0.365],
            [s * 0.145, 0.215, 0.345],
          ],
          0.038,
          0.008,
          8,
          6
        ),
        tuskMat
      );

      const ear = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [s * 0.2, 0.23, 0.0],
            [s * 0.34, 0.28, -0.06],
            [s * 0.42, 0.31, -0.14],
          ],
          0.055,
          0.01,
          6,
          5
        ),
        orcSkin
      );
      headGroup.add(socket, eye, tusk, ear);
    }
    torsoGroup.add(headGroup);
    head = headGroup;

    // Muscular Scarred Orc Arms with Rounded Deltoid Caps & Riveted Iron Vambraces
    const makeOrcArm = (xOff: number) => {
      const arm = new THREE.Group();
      arm.position.set(xOff, 0.72, 0.02);

      const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.175, 10, 8), orcSkin);
      deltoid.position.set(0, 0.02, 0);
      deltoid.castShadow = true;

      const upper = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, 0.02, 0], rx: 0.155, rz: 0.155 },
            { pos: [0, -0.18, 0.01], rx: 0.145, rz: 0.15 },
            { pos: [0, -0.34, 0], rx: 0.115, rz: 0.12 },
          ],
          10
        ),
        orcSkin
      );
      upper.castShadow = true;

      const bracer = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, -0.34, 0], rx: 0.125, rz: 0.13 },
            { pos: [0, -0.56, 0.02], rx: 0.105, rz: 0.11 },
          ],
          10
        ),
        libs.darkIron
      );
      bracer.castShadow = true;

      const fist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.115, 0), orcSkin);
      fist.position.set(0, -0.64, 0.03);
      arm.add(deltoid, upper, bracer, fist);
      return arm;
    };
    leftArm = makeOrcArm(-0.52);
    rightArm = makeOrcArm(0.52);

    if (templateId === 'orc_shaman') {
      // Orc Shaman bone totem staff + bone mask crest
      const shamanMask = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.08), libs.boneMat);
      shamanMask.position.set(0, 0.28, 0.25);
      const featherL = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.26, 4), libs.crimsonSteel);
      featherL.position.set(-0.18, 0.44, 0.08);
      featherL.rotation.z = 0.35;
      const featherR = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.26, 4), libs.crimsonSteel);
      featherR.position.set(0.18, 0.44, 0.08);
      featherR.rotation.z = -0.35;
      headGroup.add(shamanMask, featherL, featherR);

      const totemShaft = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [0, -0.78, -0.18],
            [0, -0.42, 0.24],
            [0, 0.18, 0.72],
          ],
          0.044,
          0.034,
          8,
          6
        ),
        libs.bark
      );
      const skullCap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0), libs.boneMat);
      skullCap.position.set(0, 0.22, 0.76);
      const runeOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), accentMat);
      runeOrb.position.set(0, 0.36, 0.82);
      rightArm.add(totemShaft, skullCap, runeOrb);
    } else if (isOrcWarlord) {
      // Warlord / Ironcrown Warlord spiked helm + crimson pauldron + twin-edge executioner greataxe
      const helm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.27, isAetherWarlord ? 0.24 : 0.2, 10),
        isAetherWarlord ? libs.obsidianSteel : libs.darkIron
      );
      helm.position.set(0, 0.34, 0.01);
      const helmHornL = new THREE.Mesh(
        new THREE.ConeGeometry(0.058, isAetherWarlord ? 0.38 : 0.28, 5),
        isAetherWarlord ? libs.goldMetal : tuskMat
      );
      helmHornL.position.set(-0.27, 0.44, 0.04);
      helmHornL.rotation.z = 0.65;
      const helmHornR = new THREE.Mesh(
        new THREE.ConeGeometry(0.058, isAetherWarlord ? 0.38 : 0.28, 5),
        isAetherWarlord ? libs.goldMetal : tuskMat
      );
      helmHornR.position.set(0.27, 0.44, 0.04);
      helmHornR.rotation.z = -0.65;
      headGroup.add(helm, helmHornL, helmHornR);

      if (isAetherWarlord) {
        // Ironcrown brow crest + twin crimson war-banners mounted behind pauldrons + skull trophies
        const crownBand = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.032, 6, 12), libs.goldMetal);
        crownBand.rotation.x = Math.PI / 2;
        crownBand.position.set(0, 0.42, 0.01);
        const browSpike = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.22, 4), accentMat);
        browSpike.position.set(0, 0.47, 0.22);
        headGroup.add(crownBand, browSpike);

        for (const s of [-1, 1]) {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.35, 6), libs.darkIron);
          pole.position.set(s * 0.36, 1.16, -0.28);
          pole.rotation.z = -s * 0.14;
          const banner = new THREE.Mesh(
            createCurvedCapeGeo(0.28, 0.22, 0.84, 0.025, 5, 4),
            libs.crimsonSteel
          );
          banner.position.set(s * 0.42, 1.76, -0.3);
          banner.rotation.z = -s * 0.14;
          const skullTrophy = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), libs.boneMat);
          skullTrophy.position.set(s * 0.54, 0.94, 0.05);
          torsoGroup.add(pole, banner, skullTrophy);
        }
      }

      const warlordPauldR = new THREE.Mesh(
        new THREE.SphereGeometry(0.25, 8, 6),
        isAetherWarlord ? libs.obsidianSteel : libs.crimsonSteel
      );
      warlordPauldR.scale.set(1.15, 0.9, 1.15);
      warlordPauldR.position.set(0.5, 0.76, 0);
      torsoGroup.add(warlordPauldR);

      const greatHaft = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [0, -0.76, -0.22],
            [0, -0.45, 0.42],
            [0, -0.04, 1.24],
          ],
          0.05,
          0.044,
          8,
          7
        ),
        isAetherWarlord ? libs.obsidianSteel : libs.darkIron
      );
      const bladeMat = isAetherWarlord ? accentMat : libs.crimsonSteel;
      const bladeL = new THREE.Mesh(createBeveledAxeBladeGeo(0.92, 0.5, 0.038, false, true), bladeMat);
      bladeL.position.set(0, -0.06, 1.0);
      const bladeR = new THREE.Mesh(createBeveledAxeBladeGeo(0.92, 0.5, 0.038, false, true), bladeMat);
      bladeR.rotation.z = Math.PI;
      bladeR.position.set(0, -0.06, 1.0);
      rightArm.add(greatHaft, bladeL, bladeR);
    } else {
      // Serrated Orc War-Cleaver / Battleaxe in Right Hand
      const cleaverGroup = new THREE.Group();
      cleaverGroup.position.set(0, -0.62, 0.12);
      const haft = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [0, 0, -0.26],
            [0, 0.02, 0.35],
            [0, -0.02, 1.08],
          ],
          0.044,
          0.038,
          8,
          7
        ),
        libs.timber
      );
      const cleaverBlade = new THREE.Mesh(
        createBeveledAxeBladeGeo(0.72, 0.42, 0.03, false, true),
        libs.steelMetal
      );
      cleaverBlade.position.set(0, 0.02, 0.88);
      cleaverBlade.castShadow = true;
      const ironStrap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 7), libs.darkIron);
      ironStrap.rotation.x = Math.PI / 2;
      ironStrap.position.set(0, 0, 0.88);
      cleaverGroup.add(haft, cleaverBlade, ironStrap);
      rightArm.add(cleaverGroup);
    }

    // Spiked Iron-Banded War Buckler on Left Arm (Warrior & Warlord)
    if (templateId !== 'orc_shaman') {
      const buckler = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.065, 10), libs.timber);
      buckler.rotation.z = Math.PI / 2;
      buckler.position.set(-0.14, -0.48, 0.1);
      buckler.castShadow = true;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.036, 6, 10), libs.darkIron);
      rim.rotation.y = Math.PI / 2;
      rim.position.set(-0.14, -0.48, 0.1);
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 6), libs.steelMetal);
      spike.rotation.z = Math.PI / 2;
      spike.position.set(-0.24, -0.48, 0.1);
      leftArm.add(buckler, rim, spike);
    }

    torsoGroup.add(leftArm, rightArm);
  }
  // ============================================================================
  // FOREST WOLF / FROST WOLF / DARKWOOD SHADOW WOLF
  // ============================================================================
  else if (templateId === 'forest_wolf' || templateId === 'frost_wolf' || templateId === 'shadow_wolf') {
    const isShadowWolf = templateId === 'shadow_wolf';
    const wolfFur = libs.furMat.clone();
    wolfFur.color.setHex(tpl.primaryColor);
    const maneFur = libs.furMat.clone();
    maneFur.color.setHex(tpl.secondaryColor);
    hitMaterials.push(wolfFur, maneFur);

    const torsoGroup = new THREE.Group();
    torsoGroup.position.y = 0.74;

    const wolfBody = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0.0, -0.64], rx: 0.14, rz: 0.14 },
          { pos: [0, 0.04, -0.44], rx: 0.28, rz: 0.27 },
          { pos: [0, 0.02, -0.14], rx: 0.24, rz: 0.23 },
          { pos: [0, 0.08, 0.22], rx: 0.34, rz: 0.34, topRidge: 0.06 },
          { pos: [0, 0.16, 0.48], rx: 0.26, rz: 0.27, topRidge: 0.08 },
        ],
        12,
        'z'
      ),
      wolfFur
    );
    wolfBody.castShadow = true;
    torsoGroup.add(wolfBody);
    const wolfLatheBody = new THREE.Mesh(
      createOrganicLatheGeo(0.27, 0.36, 1.18, 0.025, 18),
      wolfFur
    );
    wolfLatheBody.rotation.x = Math.PI / 2;
    wolfLatheBody.position.set(0, 0.04, -0.08);
    wolfLatheBody.scale.set(1.05, 0.94, 1);
    wolfLatheBody.castShadow = true;
    torsoGroup.add(wolfLatheBody);

    for (let i = 0; i < 7; i++) {
      const mane = new THREE.Mesh(
        new THREE.ConeGeometry(0.075 - i * 0.004, 0.24 - i * 0.012, 5),
        maneFur
      );
      mane.position.set(0, 0.22, 0.28 - i * 0.13);
      mane.rotation.x = -0.48;
      mane.castShadow = true;
      torsoGroup.add(mane);
    }

    if (isShadowWolf) {
      // Razor-sharp obsidian & violet dorsal shadow spines + low spectral mist halo
      for (let i = 0; i < 5; i++) {
        const zOff = 0.4 - i * 0.22;
        const spine = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.28 - i * 0.022, 5), accentMat);
        spine.position.set(0, 0.34 - i * 0.03, zOff);
        spine.rotation.x = -0.38;
        torsoGroup.add(spine);
      }
      const mistHalo = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.035, 5, 16), accentMat);
      mistHalo.rotation.x = Math.PI / 2;
      mistHalo.position.set(0, -0.56, 0.02);
      torsoGroup.add(mistHalo);
    }
    if (!isShadowWolf) {
      for (const s of [-1, 1]) {
        const shoulderRuff = new THREE.Mesh(
          new THREE.ConeGeometry(0.11, 0.42, 6),
          maneFur
        );
        shoulderRuff.position.set(s * 0.22, 0.22, 0.38);
        shoulderRuff.rotation.z = -s * 0.38;
        shoulderRuff.rotation.x = -0.28;
        shoulderRuff.castShadow = true;
        torsoGroup.add(shoulderRuff);
      }
    }

    // Sculpted Lupine Head & Pointed Snout
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.24, 0.56);
    const skull = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0.02, -0.06], rx: 0.2, rz: 0.19 },
          { pos: [0, 0.04, 0.1], rx: 0.21, rz: 0.19 },
          { pos: [0, -0.01, 0.28], rx: 0.115, rz: 0.105 },
          { pos: [0, -0.02, 0.44], rx: 0.065, rz: 0.06 },
        ],
        11,
        'z'
      ),
      maneFur
    );
    skull.castShadow = true;
    headGroup.add(skull);
    const snout = new THREE.Mesh(
      createOrganicLatheGeo(0.075, 0.12, 0.38, 0.012, 12),
      maneFur
    );
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, -0.02, 0.34);
    snout.scale.set(0.9, 1.25, 1);
    snout.castShadow = true;
    headGroup.add(snout);

    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.24, 5), maneFur);
      ear.position.set(s * 0.13, 0.22, 0.02);
      ear.rotation.z = -s * 0.16;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), accentMat);
      eye.position.set(s * 0.11, 0.07, 0.18);
      headGroup.add(ear, eye);
      if (isShadowWolf) {
        const fang = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.09, 4), libs.boneMat);
        fang.position.set(s * 0.042, -0.06, 0.38);
        fang.rotation.x = Math.PI;
        headGroup.add(fang);
      }
    }
    torsoGroup.add(headGroup);
    head = headGroup;

    // Bushy curved wolf tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.04, -0.6);
    const tailMesh = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0, 0, 0],
          [0, -0.1, -0.32],
          [0, -0.16, -0.68],
          [0, -0.06, -0.92],
        ],
        0.11,
        0.025,
        12,
        7
      ),
      maneFur
    );
    tailPivot.add(tailMesh);
    for (let i = 0; i < 7; i++) {
      const tuft = new THREE.Mesh(
        new THREE.ConeGeometry(0.075 - i * 0.006, 0.18, 6),
        i % 2 === 0 ? maneFur : wolfFur
      );
      tuft.position.set(0, -0.07 - i * 0.015, -0.18 - i * 0.11);
      tuft.rotation.x = -0.62;
      tailPivot.add(tuft);
    }
    torsoGroup.add(tailPivot);
    tail = tailPivot;
    body.add(torsoGroup);
    torso = torsoGroup;

    const makeWolfLeg = (x: number, z: number) => {
      const p = new THREE.Group();
      p.position.set(x, 0.68, z);
      const leg = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, 0, 0], rx: 0.1, rz: 0.11 },
            { pos: [0, -0.3, -0.03], rx: 0.072, rz: 0.078 },
            { pos: [0, -0.62, 0.01], rx: 0.055, rz: 0.06 },
          ],
          8
        ),
        wolfFur
      );
      leg.castShadow = true;
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 5), maneFur);
      paw.scale.set(1, 0.55, 1.35);
      paw.position.set(0, -0.64, 0.04);
      p.add(leg, paw);
      for (let c = -1; c <= 1; c++) {
        const claw = new THREE.Mesh(
          createExtrudedClawGeo(0.09, 0.018, 0.012, 0.006),
          libs.boneMat
        );
        claw.position.set(c * 0.035, -0.66, 0.105);
        claw.rotation.x = Math.PI * 0.72;
        p.add(claw);
      }
      return p;
    };
    const fl = makeWolfLeg(-0.22, 0.36);
    const fr = makeWolfLeg(0.22, 0.36);
    const bl = makeWolfLeg(-0.22, -0.36);
    const br = makeWolfLeg(0.22, -0.36);
    body.add(fl, fr, bl, br);
    leftLeg = fl;
    rightLeg = fr;
    leftArm = br;
    rightArm = bl;
  }
  // ============================================================================
  // TOXIC BOG SLIME (Gelatinous Semi-Translucent Ooze Dome, Suspended Bones & Core)
  // ============================================================================
  else if (templateId === 'swamp_slime') {
    const puddle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.05, 0.07, 14),
      secondaryMat
    );
    puddle.position.y = 0.035;
    body.add(puddle);

    const torsoGroup = new THREE.Group();
    torsoGroup.position.y = 0.05;

    const slimeShellMat = new THREE.MeshStandardMaterial({
      color: tpl.primaryColor,
      emissive: tpl.accentColor,
      emissiveIntensity: 0.28,
      roughness: 0.14,
      metalness: 0.05,
      transparent: true,
      opacity: 0.78,
    });
    hitMaterials.push(slimeShellMat);

    const dome = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0.0, 0], rx: 0.78, rz: 0.74 },
          { pos: [0, 0.32, 0], rx: 0.74, rz: 0.7 },
          { pos: [0, 0.68, -0.02], rx: 0.58, rz: 0.55 },
          { pos: [0, 0.94, 0], rx: 0.34, rz: 0.32 },
          { pos: [0, 1.05, 0], rx: 0.1, rz: 0.1 },
        ],
        14
      ),
      slimeShellMat
    );
    dome.castShadow = true;
    torsoGroup.add(dome);

    // Suspended skull trophy & glowing toxic core spheres visible inside ooze
    const innerSkull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), libs.boneMat);
    innerSkull.position.set(0.08, 0.56, 0.06);
    const toxicCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 1), accentMat);
    toxicCore.position.set(-0.14, 0.38, -0.06);
    torsoGroup.add(innerSkull, toxicCore);

    for (const [bx, by, bz, br] of [
      [-0.28, 0.24, 0.32, 0.11],
      [0.3, 0.42, -0.22, 0.095],
      [0.14, 0.76, 0.16, 0.08],
      [-0.18, 0.66, -0.2, 0.085],
    ] as [number, number, number, number][]) {
      const bubble = new THREE.Mesh(new THREE.SphereGeometry(br, 7, 6), accentMat);
      bubble.position.set(bx, by, bz);
      torsoGroup.add(bubble);
    }

    for (const s of [-1, 1]) {
      const pseudopod = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [s * 0.45, 0.28, 0.22],
            [s * 0.78, 0.36, 0.52],
            [s * 0.86, 0.12, 0.68],
          ],
          0.16,
          0.05,
          8,
          6
        ),
        slimeShellMat
      );
      torsoGroup.add(pseudopod);
    }

    body.add(torsoGroup);
    torso = torsoGroup;
  }
  // ============================================================================
  // MIREWORM (Sculpted Segmented Burrower + Serrated Maw)
  // ============================================================================
  else if (templateId === 'rotworm') {
    const mound = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.88, 0.24, 12), libs.dirtGround);
    mound.position.y = 0.12;
    body.add(mound);

    const torsoGroup = new THREE.Group();
    torsoGroup.position.y = 0.2;

    const wormBody = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0.0, -0.22], rx: 0.48, rz: 0.48 },
          { pos: [0, 0.32, -0.1], rx: 0.44, rz: 0.44 },
          { pos: [0, 0.68, 0.08], rx: 0.39, rz: 0.39 },
          { pos: [0, 1.04, 0.26], rx: 0.36, rz: 0.36, tiltX: 0.45 },
          { pos: [0, 1.28, 0.48], rx: 0.38, rz: 0.38, tiltX: 0.72 },
        ],
        14
      ),
      primaryMat
    );
    wormBody.castShadow = true;
    torsoGroup.add(wormBody);

    for (let i = 0; i < 4; i++) {
      const t = i / 3;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42 - t * 0.05, 0.07, 6, 14), secondaryMat);
      ring.position.set(0, 0.26 + t * 0.82, -0.1 + t * 0.42);
      ring.rotation.x = Math.PI / 2 - t * 0.55;
      torsoGroup.add(ring);
    }

    const mawDark = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.18, 0.22, 10),
      new THREE.MeshStandardMaterial({ color: 0x1d0909, roughness: 0.92 })
    );
    mawDark.position.set(0, 1.26, 0.5);
    mawDark.rotation.x = Math.PI / 2 - 0.32;
    torsoGroup.add(mawDark);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.22, 5), accentMat);
      tooth.position.set(Math.cos(a) * 0.24, 1.26 + Math.sin(a) * 0.2, 0.6);
      tooth.rotation.x = Math.PI * 0.44;
      torsoGroup.add(tooth);
    }
    body.add(torsoGroup);
    torso = torsoGroup;

    tail = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0, 0.22, -0.25],
          [0.08, 0.18, -0.68],
          [-0.06, 0.14, -1.06],
        ],
        0.26,
        0.07,
        10,
        8
      ),
      primaryMat
    );
    body.add(tail);
  }
  // ============================================================================
  // MULTI-HEADED VENOM & REEF HYDRAS (3 Sinuous Necks, Fanged Serpent Heads, Reptilian Tail)
  // ============================================================================
  else if (templateId === 'venom_hydra' || templateId === 'reef_hydra') {
    const torsoGroup = new THREE.Group();
    torsoGroup.position.y = 0.72;

    const hydraBody = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, -0.05, -0.62], rx: 0.28, rz: 0.26 },
          { pos: [0, 0.12, -0.15], rx: 0.48, rz: 0.42, topRidge: 0.08 },
          { pos: [0, 0.26, 0.32], rx: 0.46, rz: 0.4, topRidge: 0.1 },
          { pos: [0, 0.36, 0.56], rx: 0.34, rz: 0.32 },
        ],
        12,
        'z'
      ),
      primaryMat
    );
    hydraBody.castShadow = true;
    torsoGroup.add(hydraBody);

    // 3 Diverging Serpentine Necks & Horned Serpent Heads
    const headGroup = new THREE.Group();
    for (const [nx, ny, nz, yaw] of [
      [-0.36, 1.05, 0.84, 0.26],
      [0, 1.24, 0.96, 0],
      [0.36, 1.05, 0.84, -0.26],
    ] as [number, number, number, number][]) {
      const neck = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [nx * 0.32, 0.34, 0.48],
            [nx * 0.85, ny * 0.65, 0.72],
            [nx, ny, nz],
          ],
          0.16,
          0.11,
          10,
          7
        ),
        primaryMat
      );
      neck.castShadow = true;
      torsoGroup.add(neck);

      const hPod = new THREE.Group();
      hPod.position.set(nx, ny, nz);
      hPod.rotation.y = yaw;
      const snout = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, 0, -0.08], rx: 0.16, rz: 0.14 },
            { pos: [0, 0.02, 0.16], rx: 0.14, rz: 0.12, topRidge: 0.04 },
            { pos: [0, -0.01, 0.38], rx: 0.08, rz: 0.07 },
          ],
          8,
          'z'
        ),
        secondaryMat
      );
      for (const s of [-1, 1]) {
        const crest = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.24, 5), accentMat);
        crest.position.set(s * 0.09, 0.12, -0.02);
        crest.rotation.x = -0.5;
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 6), accentMat);
        eye.position.set(s * 0.11, 0.05, 0.18);
        hPod.add(crest, eye);
      }
      hPod.add(snout);
      headGroup.add(hPod);
    }
    torsoGroup.add(headGroup);
    head = headGroup;

    tail = new THREE.Group();
    tail.position.set(0, -0.04, -0.58);
    const tailShaft = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0, 0, 0],
          [0.14, -0.18, -0.54],
          [-0.12, -0.26, -1.12],
          [0.05, -0.18, -1.58],
        ],
        0.22,
        0.04,
        14,
        7
      ),
      secondaryMat
    );
    tail.add(tailShaft);
    torsoGroup.add(tail);
    body.add(torsoGroup);
    torso = torsoGroup;

    const makeHydraLeg = (x: number, z: number) => {
      const p = new THREE.Group();
      p.position.set(x, 0.68, z);
      const leg = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, 0, 0], rx: 0.16, rz: 0.17 },
            { pos: [0, -0.34, 0.02], rx: 0.12, rz: 0.13 },
            { pos: [0, -0.64, 0.06], rx: 0.1, rz: 0.12 },
          ],
          8
        ),
        secondaryMat
      );
      p.add(leg);
      return p;
    };
    leftLeg = makeHydraLeg(-0.34, 0.16);
    rightLeg = makeHydraLeg(0.34, 0.16);
    body.add(leftLeg, rightLeg);
  }
  // ============================================================================
  // SAND CRAB (Spiky Domed Carapace, 6 Jointed Legs, Asymmetric Snapping Claws)
  // ============================================================================
  else if (templateId === 'sand_crab') {
    const torsoGroup = new THREE.Group();
    torsoGroup.position.y = 0.42;

    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.56, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), primaryMat);
    shell.scale.set(1.25, 0.72, 1.0);
    shell.castShadow = true;
    const belly = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.52, 0.16, 12), secondaryMat);
    belly.scale.set(1.2, 1, 0.96);
    belly.position.y = -0.05;
    torsoGroup.add(shell, belly);

    for (const s of [-1, 1]) {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.18, 6), secondaryMat);
      stalk.position.set(s * 0.16, 0.24, 0.46);
      stalk.rotation.x = 0.35;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), accentMat);
      eye.position.set(s * 0.16, 0.33, 0.52);
      torsoGroup.add(stalk, eye);
    }

    const makePincer = (side: number, big: boolean) => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.54, 0.04, 0.36);
      const sc = big ? 1.25 : 0.95;
      const upper = new THREE.Mesh(new THREE.SphereGeometry(0.18 * sc, 8, 6), primaryMat);
      upper.scale.set(1.1, 0.85, 1.5);
      upper.position.set(side * 0.12, 0.04, 0.28);
      const lower = new THREE.Mesh(new THREE.ConeGeometry(0.1 * sc, 0.28 * sc, 6), secondaryMat);
      lower.rotation.x = Math.PI * 0.48;
      lower.position.set(side * 0.12, -0.02, 0.52);
      arm.add(upper, lower);
      return arm;
    };
    leftArm = makePincer(-1, false);
    rightArm = makePincer(1, true);
    torsoGroup.add(leftArm, rightArm);

    const legL = new THREE.Group();
    const legR = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const zOff = 0.24 - i * 0.26;
      for (const s of [-1, 1]) {
        const leg = new THREE.Mesh(
          createTaperedTubeGeo(
            [
              [s * 0.48, 0.02, zOff],
              [s * 0.88, 0.18, zOff - 0.04],
              [s * 1.02, -0.38, zOff - 0.08],
            ],
            0.065,
            0.02,
            8,
            6
          ),
          secondaryMat
        );
        if (s < 0) legL.add(leg);
        else legR.add(leg);
      }
    }
    torsoGroup.add(legL, legR);
    leftLeg = legL;
    rightLeg = legR;
    body.add(torsoGroup);
    torso = torsoGroup;
  }
  // ============================================================================
  // CHARYBDIS THE KRAKEN (Colossal Abyssal Kraken Mantle, 8 Tentacles, Glowing Eyes)
  // ============================================================================
  else if (templateId === 'charybdis_kraken') {
    const torsoGroup = new THREE.Group();
    torsoGroup.position.y = 0.92;

    const mantle = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, -0.25, 0], rx: 0.62, rz: 0.58 },
          { pos: [0, 0.25, 0.04], rx: 0.72, rz: 0.66, frontBulge: 0.1 },
          { pos: [0, 0.82, -0.04], rx: 0.68, rz: 0.72 },
          { pos: [0, 1.32, -0.14], rx: 0.42, rz: 0.52 },
          { pos: [0, 1.62, -0.22], rx: 0.16, rz: 0.2 },
        ],
        14
      ),
      primaryMat
    );
    mantle.castShadow = true;
    const crownRidge = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), secondaryMat);
    crownRidge.scale.set(1.4, 0.65, 1.2);
    crownRidge.position.set(0, 1.15, -0.1);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 6), accentMat);
    beak.rotation.x = Math.PI * 0.65;
    beak.position.set(0, -0.12, 0.56);
    torsoGroup.add(mantle, crownRidge, beak);

    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), accentMat);
      eye.scale.set(0.85, 1.1, 0.8);
      eye.position.set(s * 0.36, 0.28, 0.56);
      const fin = new THREE.Mesh(createBatWingMembraneGeo(0.75, 0.55, s), secondaryMat);
      fin.position.set(s * 0.38, 1.05, -0.16);
      torsoGroup.add(eye, fin);
    }

    const tentL = new THREE.Group();
    const tentR = new THREE.Group();
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const sx = Math.cos(ang);
      const sz = Math.sin(ang);
      const tent = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [sx * 0.42, -0.2, sz * 0.42],
            [sx * 1.08, -0.52, sz * 1.08],
            [sx * 1.56, -0.28, sz * 1.56],
            [sx * 1.85, 0.18, sz * 1.85],
          ],
          0.16,
          0.032,
          14,
          7
        ),
        i % 2 === 0 ? primaryMat : secondaryMat
      );
      tent.castShadow = true;
      if (sx < 0) tentL.add(tent);
      else tentR.add(tent);
    }
    torsoGroup.add(tentL, tentR);
    leftArm = tentL;
    rightArm = tentR;
    body.add(torsoGroup);
    torso = torsoGroup;
  }
  // ============================================================================
  // GIANT SPIDER & BROODMOTHER (Sculpted Chitin Carapace + 8 Curved Tapered Legs)
  // ============================================================================
  else if (templateId === 'giant_spider' || templateId === 'broodmother_vileweb') {
    const torsoGroup = new THREE.Group();
    const thorax = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0.66, 0.0], rx: 0.32, rz: 0.28 },
          { pos: [0, 0.72, 0.34], rx: 0.46, rz: 0.35 },
          { pos: [0, 0.66, 0.68], rx: 0.3, rz: 0.24 },
        ],
        12,
        'z'
      ),
      libs.chitinMat
    );
    thorax.castShadow = true;

    const abdomen = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0.8, -1.35], rx: 0.24, rz: 0.22 },
          { pos: [0, 0.9, -0.92], rx: 0.68, rz: 0.58 },
          { pos: [0, 0.86, -0.45], rx: 0.64, rz: 0.54 },
          { pos: [0, 0.72, -0.05], rx: 0.28, rz: 0.24 },
        ],
        14,
        'z'
      ),
      libs.chitinMat
    );
    abdomen.castShadow = true;
    const abdomenLathe = new THREE.Mesh(
      createOrganicLatheGeo(0.52, 0.68, 1.08, 0.08, 18),
      libs.chitinMat
    );
    abdomenLathe.rotation.x = Math.PI / 2;
    abdomenLathe.position.set(0, 0.86, -0.92);
    abdomenLathe.castShadow = true;
    torsoGroup.add(abdomenLathe);

    for (let i = 0; i < 5; i++) {
      const ridge = new THREE.Mesh(
        new THREE.BoxGeometry(0.9 - i * 0.1, 0.035, 0.055),
        i % 2 === 0 ? accentMat : secondaryMat
      );
      ridge.position.set(0, 1.12 - i * 0.08, -1.12 + i * 0.19);
      ridge.rotation.x = -0.12;
      torsoGroup.add(ridge);
    }

    const hourglass = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), accentMat);
    hourglass.scale.set(0.85, 0.36, 1.45);
    hourglass.position.set(0, 1.44, -0.74);
    torsoGroup.add(thorax, abdomen, hourglass);

    for (const side of [-1, 1]) {
      const fang = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [side * 0.16, 0.62, 0.68],
            [side * 0.14, 0.5, 0.88],
            [side * 0.08, 0.34, 0.82],
          ],
          0.06,
          0.012,
          6,
          5
        ),
        accentMat
      );
      const eye1 = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 6), accentMat);
      eye1.position.set(side * 0.12, 0.76, 0.72);
      const eye2 = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), accentMat);
      eye2.position.set(side * 0.24, 0.74, 0.65);
      torsoGroup.add(fang, eye1, eye2);
    }
    for (let i = 0; i < 4; i++) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(i % 2 === 0 ? 0.038 : 0.032, 7, 6), accentMat);
      eye.position.set((i - 1.5) * 0.085, 0.82 + (i % 2) * 0.018, 0.72);
      torsoGroup.add(eye);
    }
    body.add(torsoGroup);
    torso = torsoGroup;

    const legGroupL = new THREE.Group();
    const legGroupR = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const zOff = 0.44 - i * 0.3;
      const spreadZ = (1.5 - i) * 0.26;
      for (const side of [-1, 1]) {
        const legMesh = new THREE.Mesh(
          createOrganicTubeGeo(
            [
              [side * 0.34, 0.68, zOff],
              [side * 0.92, 1.18, zOff + spreadZ * 0.5],
              [side * 1.24, 0.62, zOff + spreadZ],
              [side * 1.18, 0.02, zOff + spreadZ * 1.1],
            ],
            0.052,
            7
          ),
          libs.chitinMat
        );
        legMesh.castShadow = true;
        const legClaw = new THREE.Mesh(
          new THREE.ConeGeometry(0.035, 0.15, 5),
          accentMat
        );
        legClaw.position.set(side * 1.18, 0.01, zOff + spreadZ * 1.1);
        legClaw.rotation.z = side * 0.42;
        legClaw.rotation.x = Math.PI / 2;
        if (side < 0) legGroupL.add(legMesh, legClaw);
        else legGroupR.add(legMesh, legClaw);
      }
    }
    body.add(legGroupL, legGroupR);
    leftLeg = legGroupL;
    rightLeg = legGroupR;
  }
  // ============================================================================
  // DRAGON HATCHLING & ELDER WYRM (Sculpted Sinuous Wyrm Body, Scalloped Bat Wings, Curved Horns)
  // ============================================================================
  else if (templateId === 'dragon_hatchling' || templateId === 'elder_wyrm' || templateId === 'frost_drake') {
    const torsoGroup = new THREE.Group();
    torsoGroup.position.y = 0.92;

    const drakeBody = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, -0.08, -0.68], rx: 0.24, rz: 0.22 },
          { pos: [0, 0.08, -0.25], rx: 0.44, rz: 0.38, topRidge: 0.08 },
          { pos: [0, 0.22, 0.24], rx: 0.46, rz: 0.42, topRidge: 0.09 },
          { pos: [0, 0.38, 0.58], rx: 0.28, rz: 0.26 },
        ],
        12,
        'z'
      ),
      primaryMat
    );
    drakeBody.castShadow = true;
    torsoGroup.add(drakeBody);

    // Jagged dorsal drake spine crest along back & neck
    const spineMat = templateId === 'frost_drake' ? accentMat : secondaryMat;
    for (const [sy, sz, sh] of [
      [0.64, 0.36, 0.34],
      [0.54, 0.08, 0.36],
      [0.42, -0.22, 0.32],
      [0.24, -0.5, 0.24],
    ] as [number, number, number][]) {
      const ridge = new THREE.Mesh(new THREE.ConeGeometry(0.068, sh, 4), spineMat);
      ridge.position.set(0, sy, sz);
      ridge.rotation.x = -0.35;
      torsoGroup.add(ridge);
    }

    // Sinuous arched dragon neck
    const neck = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [0, 0.36, 0.52],
          [0, 0.72, 0.72],
          [0, 1.04, 0.92],
        ],
        0.24,
        0.16,
        10,
        8
      ),
      primaryMat
    );
    neck.castShadow = true;

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.05, 0.94);
    const snout = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0, -0.14], rx: 0.24, rz: 0.21 },
          { pos: [0, 0.02, 0.14], rx: 0.22, rz: 0.18, topRidge: 0.04 },
          { pos: [0, -0.02, 0.46], rx: 0.13, rz: 0.12 },
        ],
        10,
        'z'
      ),
      primaryMat
    );
    snout.castShadow = true;
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.52), secondaryMat);
    jaw.position.set(0, -0.15, 0.14);
    const mawGlow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.3), accentMat);
    mawGlow.position.set(0, -0.08, 0.26);
    headGroup.add(snout, jaw, mawGlow);

    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [s * 0.16, 0.16, -0.05],
            [s * 0.24, 0.34, -0.26],
            [s * 0.28, 0.46, -0.46],
          ],
          0.068,
          0.012,
          8,
          6
        ),
        secondaryMat
      );
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), accentMat);
      eye.position.set(s * 0.17, 0.07, 0.18);
      headGroup.add(horn, eye);
    }
    torsoGroup.add(neck, headGroup);
    head = headGroup;

    // Scalloped Webbed Dragon Wings
    const buildWing = (side: number) => {
      const w = new THREE.Group();
      w.position.set(side * 0.36, 0.42, 0.12);
      const spar = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [side * 0.72, 0.42, 0.14],
            [side * 1.52, 0.22, 0.02],
          ],
          0.065,
          0.022,
          8,
          6
        ),
        primaryMat
      );
      const mem = new THREE.Mesh(createBatWingMembraneGeo(1.52, 1.18, side), secondaryMat);
      mem.rotation.x = Math.PI * 0.38;
      mem.castShadow = true;
      w.add(spar, mem);
      return w;
    };
    const leftWing = buildWing(-1);
    const rightWing = buildWing(1);
    torsoGroup.add(leftWing, rightWing);
    wings = [leftWing, rightWing];

    for (let i = 0; i < 7; i++) {
      const dorsalScale = new THREE.Mesh(
        new THREE.ConeGeometry(0.075 - i * 0.004, 0.22 - i * 0.012, 5),
        i % 2 === 0 ? accentMat : secondaryMat
      );
      dorsalScale.position.set(0, 0.75 - i * 0.035, -0.5 + i * 0.18);
      dorsalScale.rotation.x = -0.42;
      torsoGroup.add(dorsalScale);
    }

    // Sinuous spaded dragon tail
    tail = new THREE.Group();
    tail.position.set(0, -0.06, -0.65);
    const tailShaft = new THREE.Mesh(
      createOrganicTubeGeo(
        [
          [0, 0, 0],
          [0.08, -0.14, -0.62],
          [-0.08, -0.24, -1.25],
          [0, -0.18, -1.78],
        ],
        0.16,
        8
      ),
      primaryMat
    );
    const spade = new THREE.Mesh(createBeveledSwordBladeGeo(0.42, 0.32, 0.28, 0.03), secondaryMat);
    spade.rotation.y = Math.PI;
    spade.position.set(0, -0.18, -1.72);
    tail.add(tailShaft, spade);
    torsoGroup.add(tail);

    body.add(torsoGroup);
    torso = torsoGroup;

    const makeLeg = (x: number) => {
      const p = new THREE.Group();
      p.position.set(x, 0.85, 0.05);
      const thigh = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, 0, 0], rx: 0.18, rz: 0.2 },
            { pos: [0, -0.38, -0.06], rx: 0.14, rz: 0.15 },
            { pos: [0, -0.78, 0.02], rx: 0.1, rz: 0.11 },
          ],
          9
        ),
        primaryMat
      );
      thigh.castShadow = true;
      const claw = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.34), secondaryMat);
      claw.position.set(0, -0.8, 0.08);
      p.add(thigh, claw);
      return p;
    };
    leftLeg = makeLeg(-0.34);
    rightLeg = makeLeg(0.34);
    body.add(leftLeg, rightLeg);
  }
  // ============================================================================
  // REMAINING HUMANOID CREATURES (Demon, Cyclops, Minotaur, Vampire, Construct, Corsair, Siren, Mermidon, Skeleton, Mummy, Goblin, Lich)
  // ============================================================================
  else {
    const isBossDemon =
      templateId === 'pyre_lord_ignaroth' || templateId === 'dread_lord_valthor';
    const isDemon =
      templateId === 'shadow_demon' ||
      templateId === 'abyssal_fiend' ||
      isBossDemon;
    const isMinotaur =
      templateId === 'minotaur_guard' ||
      templateId === 'minotaur_archer' ||
      templateId === 'minotaur_mage' ||
      templateId === 'minotaur_overlord';
    const isVampire = templateId === 'vampire_spawn' || templateId === 'vampire_countess';
    const isConstruct = templateId === 'arcane_sentinel' || templateId === 'brine_golem';
    const isCorsair = templateId === 'corsair_deckhand' || templateId === 'corsair_marauder';
    const isSeaWarrior = templateId === 'reef_stalker' || templateId === 'abyssal_mermidon';
    const isSiren = templateId === 'siren_tidecaller';
    const isFrostTitan = templateId === 'ice_golem' || templateId === 'frostpeak_king';
    const isMagmaTitan = templateId === 'magma_golem';
    const isHeavyColossus = isFrostTitan || isMagmaTitan || isConstruct;
    const isCyclops =
      templateId === 'cyclops_titan' ||
      templateId === 'ironjaw_champion';
    const isUndeadKnight = templateId === 'undead_knight';
    const isSkeleton =
      templateId === 'skeleton_warrior' ||
      templateId === 'crypt_ghoul' ||
      templateId === 'spectral_knight' ||
      templateId === 'dread_executioner' ||
      isUndeadKnight;
    const isMummy = templateId === 'mummy_guardian';
    const isGoblin =
      templateId === 'goblin_raider' ||
      templateId === 'goblin_shaman' ||
      templateId === 'marsh_stalker' ||
      templateId === 'fire_imp';
    const isLich = templateId === 'necropolis_lich' || templateId === 'spellweaver_lich';

    const skinForCreature = isGoblin
      ? libs.orcSkinMat.clone()
      : isVampire
      ? new THREE.MeshStandardMaterial({ color: 0xddd6e8, roughness: 0.55 })
      : isFrostTitan
      ? libs.frostRockMat
      : isMagmaTitan
      ? libs.magmaRockMat
      : isLich || isCorsair || isSiren
      ? secondaryMat
      : primaryMat;
    if (isGoblin) {
      skinForCreature.color.setHex(templateId === 'goblin_shaman' ? 0x4d7c0f : 0x6b8e3a);
      hitMaterials.push(skinForCreature);
    }
    if (isVampire) {
      hitMaterials.push(skinForCreature);
    }

    const makeSculptedLimb = (x: number, y: number, r: number, h: number, mat: THREE.Material) => {
      const p = new THREE.Group();
      p.position.set(x, y, 0);
      const m = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, 0, 0], rx: r, rz: r * 1.05 },
            { pos: [0, -h * 0.42, 0.02], rx: r * 0.92, rz: r * 0.95 },
            { pos: [0, -h * 0.85, 0], rx: r * 0.72, rz: r * 0.75 },
            { pos: [0, -h, 0.02], rx: r * 0.82, rz: r * 0.9 },
          ],
          9
        ),
        mat
      );
      m.castShadow = true;
      p.add(m);
      return p;
    };

    const isTitanSized = isCyclops || isHeavyColossus;
    leftLeg = makeSculptedLimb(-0.22, 0.82, isSkeleton ? 0.075 : isTitanSized ? 0.21 : 0.145, 0.82, skinForCreature);
    rightLeg = makeSculptedLimb(0.22, 0.82, isSkeleton ? 0.075 : isTitanSized ? 0.21 : 0.145, 0.82, skinForCreature);
    body.add(leftLeg, rightLeg);

    const torsoGroup = new THREE.Group();
    torsoGroup.position.y = 0.82;
    body.add(torsoGroup);
    torso = torsoGroup;

    if (isSkeleton) {
      const pelvis = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, 0.0, 0], rx: 0.24, rz: 0.16 },
            { pos: [0, 0.12, 0.01], rx: 0.27, rz: 0.18 },
          ],
          10
        ),
        primaryMat
      );
      const spine = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [0, 0.1, -0.06],
            [0, 0.44, -0.09],
            [0, 0.82, -0.04],
          ],
          0.065,
          0.055,
          8,
          6
        ),
        primaryMat
      );
      const sternum = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, 0.36, 0.19], rx: 0.06, rz: 0.032 },
            { pos: [0, 0.56, 0.22], rx: 0.075, rz: 0.035 },
            { pos: [0, 0.72, 0.17], rx: 0.088, rz: 0.038 },
          ],
          8
        ),
        primaryMat
      );
      torsoGroup.add(pelvis, spine, sternum);
      for (let i = 0; i < 4; i++) {
        const yOff = 0.72 - i * 0.12;
        const ribSpan = 0.26 - i * 0.025;
        for (const s of [-1, 1]) {
          const rib = new THREE.Mesh(
            createTaperedTubeGeo(
              [
                [s * 0.04, yOff, -0.06],
                [s * (ribSpan + 0.05), yOff - 0.02, 0.06],
                [s * 0.06, yOff - 0.05, 0.21],
              ],
              0.028,
              0.02,
              6,
              5
            ),
            primaryMat
          );
          torsoGroup.add(rib);
        }
      }
      for (const s of [-1, 1]) {
        const clav = new THREE.Mesh(
          createTaperedTubeGeo(
            [
              [0, 0.74, 0.14],
              [s * 0.24, 0.76, 0.08],
              [s * 0.42, 0.72, 0],
            ],
            0.03,
            0.036,
            6,
            5
          ),
          primaryMat
        );
        const pauldron = new THREE.Mesh(
          createOrganicLoftGeo(
            [
              { pos: [s * 0.44, 0.62, 0], rx: isUndeadKnight ? 0.19 : 0.15, rz: isUndeadKnight ? 0.2 : 0.16 },
              { pos: [s * 0.45, 0.74, 0], rx: isUndeadKnight ? 0.18 : 0.14, rz: isUndeadKnight ? 0.19 : 0.15 },
            ],
            8
          ),
          isUndeadKnight ? libs.obsidianSteel : libs.darkIron
        );
        torsoGroup.add(clav, pauldron);
        if (isUndeadKnight) {
          const sp = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.22, 5), libs.goldMetal);
          sp.position.set(s * 0.5, 0.88, 0);
          sp.rotation.z = -s * 0.42;
          torsoGroup.add(sp);
        }
      }
      if (templateId === 'crypt_ghoul') {
        for (let i = 0; i < 3; i++) {
          const tendon = new THREE.Mesh(
            createTaperedTubeGeo(
              [
                [0, 0.68 - i * 0.13, 0.2],
                [0.12, 0.48 - i * 0.11, 0.3],
                [0.08, 0.28 - i * 0.08, 0.24],
              ],
              0.018,
              0.008,
              5,
              4
            ),
            secondaryMat
          );
          tendon.castShadow = true;
          torsoGroup.add(tendon);
        }
      }
      if (isUndeadKnight) {
        // Armored gothic death-knight cuirass frame, glowing cyan soul-core, gilded belt & tattered cape
        const cuirass = new THREE.Mesh(
          createOrganicLoftGeo(
            [
              { pos: [0, 0.24, 0.04], rx: 0.28, rz: 0.18 },
              { pos: [0, 0.52, 0.05], rx: 0.34, rz: 0.22 },
              { pos: [0, 0.72, 0.03], rx: 0.28, rz: 0.19 },
            ],
            10
          ),
          libs.obsidianSteel
        );
        const soulCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), accentMat);
        soulCore.position.set(0, 0.52, 0.26);
        const tatterCape = new THREE.Mesh(createCurvedCapeGeo(0.46, 0.78, 1.05, 0.03, 7, 5), libs.crimsonSteel);
        tatterCape.position.set(0, 0.78, -0.2);
        torsoGroup.add(cuirass, soulCore, tatterCape);
      }
    } else {
      const chestRx = isTitanSized || isDemon ? 0.52 : 0.37;
      const chestMesh = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, 0, 0], rx: chestRx * 0.66, rz: chestRx * 0.54 },
            { pos: [0, 0.26, 0.02], rx: chestRx * 0.82, rz: chestRx * 0.64, frontBulge: 0.06 },
            { pos: [0, 0.58, 0.03], rx: chestRx, rz: chestRx * 0.72, frontBulge: 0.08 },
            { pos: [0, 0.82, 0], rx: chestRx * 0.76, rz: chestRx * 0.56 },
          ],
          12
        ),
        isFrostTitan ? libs.frostRockMat : isMagmaTitan ? libs.magmaRockMat : secondaryMat
      );
      chestMesh.castShadow = true;
      torsoGroup.add(chestMesh);
    }

    if (isMummy) {
      // Crisscrossing ancient linen bandages + Pharaoh pectoral collar
      for (let i = 0; i < 4; i++) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.34 - i * 0.012, 0.038, 5, 10), primaryMat);
        band.rotation.x = Math.PI / 2 + (i % 2 === 0 ? 0.18 : -0.18);
        band.position.y = 0.16 + i * 0.15;
        torsoGroup.add(band);
      }
      const pectoral = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, 0.6, 0.04], rx: 0.36, rz: 0.26 },
            { pos: [0, 0.76, 0.02], rx: 0.28, rz: 0.21 },
          ],
          10
        ),
        libs.goldMetal
      );
      const sash = new THREE.Mesh(createCurvedCapeGeo(0.24, 0.3, 0.58, 0.02, 5, 4), primaryMat);
      sash.position.set(0, 0.12, 0.24);
      sash.rotation.y = Math.PI;
      torsoGroup.add(pectoral, sash);
    }

    if (isGoblin) {
      const ragKilt = new THREE.Mesh(createCurvedCapeGeo(0.32, 0.44, 0.42, 0.025, 6, 4), libs.leatherMat);
      ragKilt.position.set(0, 0.08, 0.22);
      ragKilt.rotation.y = Math.PI;
      const scrapGuard = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [-0.38, 0.62, 0], rx: 0.15, rz: 0.17 },
            { pos: [-0.37, 0.74, 0], rx: 0.14, rz: 0.16 },
          ],
          8
        ),
        libs.darkIron
      );
      torsoGroup.add(ragKilt, scrapGuard);
    }

    if (isCyclops) {
      const boulderGuard = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [-0.52, 0.62, 0], rx: 0.24, rz: 0.26 },
            { pos: [-0.5, 0.8, 0.02], rx: 0.22, rz: 0.24 },
          ],
          8
        ),
        libs.rockMat
      );
      const furKilt = new THREE.Mesh(createCurvedCapeGeo(0.46, 0.58, 0.56, 0.04, 6, 4), libs.furMat);
      furKilt.position.set(0, 0.08, 0.3);
      furKilt.rotation.y = Math.PI;
      torsoGroup.add(boulderGuard, furKilt);
      if (templateId === 'ironjaw_champion') {
        const chestBand = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.055, 6, 12), libs.darkIron);
        chestBand.rotation.x = Math.PI / 2;
        chestBand.position.y = 0.48;
        torsoGroup.add(chestBand);
      }
    }

    if (isFrostTitan) {
      // Jagged crystalline ice-shard shoulders + frost heart core + dorsal ice ridge
      const frostCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), accentMat);
      frostCore.position.set(0, 0.54, 0.4);
      torsoGroup.add(frostCore);
      for (const s of [-1, 1]) {
        const icePauldron = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.52, 5), accentMat);
        icePauldron.position.set(s * 0.54, 0.86, 0);
        icePauldron.rotation.z = -s * 0.48;
        const shard2 = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 4), libs.silverSteel);
        shard2.position.set(s * 0.42, 0.94, -0.14);
        shard2.rotation.z = -s * 0.24;
        shard2.rotation.x = -0.35;
        torsoGroup.add(icePauldron, shard2);
      }
      if (templateId === 'frostpeak_king') {
        const frostCape = new THREE.Mesh(createCurvedCapeGeo(0.62, 0.96, 1.15, 0.04, 8, 5), libs.furMat);
        frostCape.position.set(0, 0.86, -0.26);
        torsoGroup.add(frostCape);
      }
    }

    if (isMagmaTitan) {
      // Glowing molten core fissures + volcanic obsidian shoulder vents
      const magmaCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 1), accentMat);
      magmaCore.position.set(0, 0.52, 0.36);
      torsoGroup.add(magmaCore);
      for (const s of [-1, 1]) {
        const fissure = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.14), accentMat);
        fissure.position.set(s * 0.34, 0.48, 0.28);
        fissure.rotation.z = s * 0.35;
        const vent = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.48, 6), libs.magmaRockMat);
        vent.position.set(s * 0.52, 0.84, 0);
        vent.rotation.z = -s * 0.4;
        torsoGroup.add(fissure, vent);
      }
    }

    if (isDemon) {
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.25, 0), accentMat);
      core.position.set(0, 0.5, 0.38);
      torsoGroup.add(core);
      for (const s of [-1, 1]) {
        const ribFlame = new THREE.Mesh(
          createTaperedTubeGeo(
            [
              [s * 0.1, 0.46, 0.34],
              [s * 0.36, 0.54, 0.22],
              [s * 0.42, 0.48, -0.05],
            ],
            0.036,
            0.018,
            6,
            5
          ),
          accentMat
        );
        const shoulderHorn = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.36, 6), libs.darkIron);
        shoulderHorn.position.set(s * 0.52, 0.86, 0);
        shoulderHorn.rotation.z = -s * 0.48;
        torsoGroup.add(ribFlame, shoulderHorn);
      }
      if (isBossDemon) {
        const bossHalo = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.042, 6, 16), accentMat);
        bossHalo.position.set(0, 1.05, -0.22);
        torsoGroup.add(bossHalo);
      }
      const buildDemonWing = (side: number) => {
        const w = new THREE.Group();
        w.position.set(side * 0.38, 0.68, -0.24);
        const spar = new THREE.Mesh(
          createTaperedTubeGeo(
            [
              [0, 0, 0],
              [side * 0.64, 0.48, -0.05],
              [side * 1.32, 0.25, -0.14],
            ],
            0.055,
            0.018,
            8,
            6
          ),
          libs.darkIron
        );
        const mem = new THREE.Mesh(createBatWingMembraneGeo(1.32, 0.96, side), primaryMat);
        mem.castShadow = true;
        w.add(spar, mem);
        return w;
      };
      const lw = buildDemonWing(-1);
      const rw = buildDemonWing(1);
      torsoGroup.add(lw, rw);
      wings = [lw, rw];
    }

    const headGroup = new THREE.Group();
    headGroup.position.y = 0.86;
    const skullR = isTitanSized ? 0.32 : 0.24;
    const skull = new THREE.Mesh(
      createOrganicLoftGeo(
        [
          { pos: [0, 0.02, 0.05], rx: skullR * 0.68, rz: skullR * 0.78, frontBulge: 0.055 },
          { pos: [0, 0.16, 0.02], rx: skullR, rz: skullR * 1.06 },
          { pos: [0, 0.3, 0], rx: skullR * 0.92, rz: skullR * 0.98 },
          { pos: [0, 0.39, -0.01], rx: skullR * 0.42, rz: skullR * 0.45 },
        ],
        11
      ),
      skinForCreature
    );
    skull.castShadow = true;
    headGroup.add(skull);

    const eyeSocketDarkMat = new THREE.MeshStandardMaterial({ color: 0x090b10, roughness: 0.9 });

    if (isCyclops) {
      const brow = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [-0.24, 0.28, 0.24],
            [0, 0.32, 0.29],
            [0.24, 0.28, 0.24],
          ],
          0.078,
          0.052,
          7,
          6
        ),
        skinForCreature
      );
      const socket = new THREE.Mesh(new THREE.SphereGeometry(0.145, 8, 8), eyeSocketDarkMat);
      socket.scale.set(1.1, 0.9, 0.6);
      socket.position.set(0, 0.21, 0.27);
      const singleEye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), accentMat);
      singleEye.position.set(0, 0.21, 0.295);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.052, 6, 6), eyeSocketDarkMat);
      pupil.scale.set(0.55, 1.1, 0.6);
      pupil.position.set(0, 0.21, 0.385);
      for (const s of [-1, 1]) {
        const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.14, 5), libs.boneMat);
        tusk.position.set(s * 0.11, 0.08, 0.25);
        headGroup.add(tusk);
      }
      if (templateId === 'ironjaw_champion') {
        const ironJaw = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.22), libs.darkIron);
        ironJaw.position.set(0, 0.06, 0.24);
        headGroup.add(ironJaw);
      }
      headGroup.add(brow, socket, singleEye, pupil);
    } else if (isFrostTitan || isMagmaTitan || isConstruct) {
      for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.OctahedronGeometry(0.072, 0), accentMat);
        eye.position.set(side * 0.12, 0.21, 0.29);
        headGroup.add(eye);
      }
      if (templateId === 'frostpeak_king') {
        const iceCrown = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.038, 6, 12), libs.silverSteel);
        iceCrown.rotation.x = Math.PI / 2;
        iceCrown.position.y = 0.38;
        headGroup.add(iceCrown);
        for (let i = 0; i < 5; i++) {
          const a = ((i - 2) / 2.2) * 1.15;
          const spire = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.26, 5), accentMat);
          spire.position.set(Math.sin(a) * 0.27, 0.52, Math.cos(a) * 0.27);
          headGroup.add(spire);
        }
      }
    } else {
      for (const side of [-1, 1]) {
        const socket = new THREE.Mesh(new THREE.SphereGeometry(0.068, 6, 6), eyeSocketDarkMat);
        socket.scale.set(1.1, 0.9, 0.55);
        socket.position.set(side * 0.092, 0.2, 0.205);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.044, 6, 6), accentMat);
        eye.position.set(side * 0.092, 0.2, 0.222);
        headGroup.add(socket, eye);
      }
    }

    if (isSkeleton || isLich) {
      const jaw = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, -0.01, 0.09], rx: 0.125, rz: 0.14, frontBulge: 0.045 },
            { pos: [0, 0.08, 0.07], rx: 0.155, rz: 0.16 },
          ],
          8
        ),
        skinForCreature
      );
      const nasal = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.075, 4), eyeSocketDarkMat);
      nasal.position.set(0, 0.14, 0.245);
      headGroup.add(jaw, nasal);
    }

    if (isMummy) {
      // Layered Pharaoh Nemes headdress crown + sweeping side lappets + uraeus crest
      const crownHood = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [0, 0.12, -0.02], rx: 0.26, rz: 0.26 },
            { pos: [0, 0.34, -0.04], rx: 0.3, rz: 0.28 },
            { pos: [0, 0.44, -0.05], rx: 0.16, rz: 0.18 },
          ],
          10
        ),
        libs.goldMetal
      );
      for (const s of [-1, 1]) {
        const lappet = new THREE.Mesh(createCurvedCapeGeo(0.14, 0.22, 0.44, 0.02, 5, 4), libs.goldMetal);
        lappet.position.set(s * 0.22, 0.32, 0.04);
        lappet.rotation.z = s * 0.22;
        lappet.rotation.y = s * 0.35;
        headGroup.add(lappet);
      }
      const uraeus = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.18, 6), accentMat);
      uraeus.position.set(0, 0.42, 0.21);
      uraeus.rotation.x = 0.25;
      headGroup.add(crownHood, uraeus);
    } else if (isGoblin) {
      const hookNose = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [0, 0.19, 0.22],
            [0, 0.16, 0.33],
            [0, 0.11, 0.35],
          ],
          0.042,
          0.015,
          6,
          5
        ),
        skinForCreature
      );
      headGroup.add(hookNose);
      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(
          createTaperedTubeGeo(
            [
              [s * 0.2, 0.18, 0],
              [s * 0.46, 0.25, -0.08],
            ],
            0.055,
            0.01,
            5,
            5
          ),
          skinForCreature
        );
        const fang = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.08, 4), libs.boneMat);
        fang.position.set(s * 0.075, 0.08, 0.22);
        headGroup.add(ear, fang);
      }
      for (let i = 0; i < 5; i++) {
        const crest = new THREE.Mesh(
          new THREE.ConeGeometry(0.035, 0.14 - i * 0.012, 5),
          templateId === 'goblin_shaman' ? accentMat : secondaryMat
        );
        crest.position.set(0, 0.34 + i * 0.035, -0.02 - i * 0.025);
        crest.rotation.x = -0.18;
        headGroup.add(crest);
      }
      const scrapPauldron = new THREE.Mesh(
        createOrganicLoftGeo(
          [
            { pos: [-0.34, 0.58, 0], rx: 0.16, rz: 0.14 },
            { pos: [-0.42, 0.68, 0.02], rx: 0.12, rz: 0.12 },
          ],
          7
        ),
        libs.darkIron
      );
      torsoGroup.add(scrapPauldron);
    }

    if (isMinotaur) {
      // Heavy bovine snout + brass nose ring + sweeping bull horns + war harness
      const chestLathe = new THREE.Mesh(
        createOrganicLatheGeo(0.42, 0.52, 1.12, 0.08, 16),
        skinForCreature
      );
      chestLathe.rotation.x = Math.PI / 2;
      chestLathe.position.set(0, 0.74, 0.06);
      chestLathe.scale.set(1.18, 1, 0.75);
      chestLathe.castShadow = true;
      torsoGroup.add(chestLathe);
      const snout = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.28), primaryMat);
      snout.position.set(0, 0.1, 0.22);
      const noseRing = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.015, 6, 12), libs.goldMetal);
      noseRing.position.set(0, 0.04, 0.36);
      headGroup.add(snout, noseRing);
      for (const s of [-1, 1]) {
        const horn = new THREE.Mesh(
          createTaperedTubeGeo(
            [
              [s * 0.2, 0.32, 0.02],
              [s * 0.42, 0.46, 0.08],
              [s * 0.34, 0.68, 0.18],
            ],
            0.072,
            0.012,
            8,
            6
          ),
          libs.boneMat
        );
        headGroup.add(horn);
      }
      if (templateId === 'minotaur_overlord') {
        const crown = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.032, 6, 12), libs.goldMetal);
        crown.rotation.x = Math.PI / 2;
        crown.position.y = 0.38;
        headGroup.add(crown);
      }
      const harness = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.042, 6, 12), libs.bronzeMetal);
      harness.rotation.x = Math.PI / 2;
      harness.position.y = 0.62;
      torsoGroup.add(harness);
      for (const s of [-1, 1]) {
        const shoulderPlate = new THREE.Mesh(
          createOrganicLoftGeo(
            [
              { pos: [s * 0.42, 0.62, 0], rx: 0.22, rz: 0.16 },
              { pos: [s * 0.52, 0.76, 0], rx: 0.16, rz: 0.14 },
            ],
            8
          ),
          libs.bronzeMetal
        );
        shoulderPlate.castShadow = true;
        torsoGroup.add(shoulderPlate);
      }
    }

    if (isVampire) {
      // High-collared crimson aristocratic cloak + fangs + bat ears (+ tiara on Countess)
      const collar = new THREE.Mesh(createCurvedCapeGeo(0.54, 0.86, 0.88, 0.035, 8, 5), secondaryMat);
      collar.position.set(0, 0.88, -0.18);
      torsoGroup.add(collar);
      for (const s of [-1, 1]) {
        const batEar = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 4), skinForCreature);
        batEar.position.set(s * 0.24, 0.28, 0);
        batEar.rotation.z = -s * 0.72;
        const fang = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.07, 4), libs.boneMat);
        fang.position.set(s * 0.055, 0.07, 0.23);
        fang.rotation.x = Math.PI;
        headGroup.add(batEar, fang);
      }
      if (templateId === 'vampire_countess') {
        const tiara = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 6, 12), libs.goldMetal);
        tiara.rotation.x = Math.PI / 2;
        tiara.position.y = 0.36;
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), accentMat);
        gem.position.set(0, 0.4, 0.21);
        headGroup.add(tiara, gem);
      }
    }

    if (isCorsair) {
      // Pirate tricorn / bandana + sash
      const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.05, 6), libs.darkLeatherMat);
      hatBrim.position.set(0, 0.36, 0.01);
      const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.16, 8), primaryMat);
      hatCrown.position.set(0, 0.45, 0.01);
      const sash = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.045, 6, 12), secondaryMat);
      sash.rotation.x = Math.PI / 2;
      sash.position.y = 0.18;
      headGroup.add(hatBrim, hatCrown);
      torsoGroup.add(sash);
    }

    if (isSeaWarrior) {
      // Amphibian dorsal sea crest + gill ruffs
      const dorsalFin = new THREE.Mesh(createBatWingMembraneGeo(0.36, 0.56, 1), accentMat);
      dorsalFin.rotation.y = Math.PI / 2;
      dorsalFin.position.set(0, 0.55, -0.28);
      const headFin = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.34, 4), accentMat);
      headFin.position.set(0, 0.44, -0.02);
      headFin.rotation.x = -0.45;
      torsoGroup.add(dorsalFin);
      headGroup.add(headFin);
    }

    if (isSiren) {
      const seaCrown = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.03, 6, 12), accentMat);
      seaCrown.rotation.x = Math.PI / 2;
      seaCrown.position.y = 0.36;
      const seaVeil = new THREE.Mesh(createCurvedCapeGeo(0.46, 0.72, 0.94, 0.03, 8, 5), primaryMat);
      seaVeil.position.set(0, 0.74, -0.18);
      headGroup.add(seaCrown);
      torsoGroup.add(seaVeil);
    }

    if (isConstruct) {
      // Arcane / Brine glowing core crystal + floating shoulder monoliths + halo ring
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), accentMat);
      core.position.set(0, 0.52, 0.38);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.035, 6, 16), accentMat);
      halo.position.set(0, 0.85, -0.22);
      torsoGroup.add(core, halo);
      for (const s of [-1, 1]) {
        const monolith = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), accentMat);
        monolith.scale.set(0.7, 1.45, 0.7);
        monolith.position.set(s * 0.62, 0.9, 0);
        torsoGroup.add(monolith);
      }
    }

    if (isDemon) {
      for (const s of [-1, 1]) {
        const horn = new THREE.Mesh(
          createTaperedTubeGeo(
            [
              [s * 0.16, 0.34, 0.02],
              [s * 0.34, 0.58, -0.04],
              [s * 0.26, 0.82, 0.1],
            ],
            0.078,
            0.012,
            10,
            6
          ),
          accentMat
        );
        headGroup.add(horn);
      }
      if (isBossDemon) {
        const crown = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.03, 6, 12), libs.goldMetal);
        crown.rotation.x = Math.PI / 2;
        crown.position.y = 0.4;
        headGroup.add(crown);
      }
    }
    if (isLich || templateId === 'goblin_shaman') {
      const lichCrown = new THREE.Mesh(
        new THREE.TorusGeometry(0.24, 0.036, 6, 12),
        templateId === 'goblin_shaman' ? libs.boneMat : libs.darkIron
      );
      lichCrown.rotation.x = Math.PI / 2;
      lichCrown.position.y = 0.35;
      headGroup.add(lichCrown);
      for (const s of [-1, 0, 1]) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.26, 5), accentMat);
        spike.position.set(s * 0.15, 0.47, s === 0 ? 0.19 : 0.05);
        headGroup.add(spike);
      }
      if (isLich) {
        const cowl = new THREE.Mesh(
          createCurvedCapeGeo(0.56, 0.94, 0.52, 0.035, 8, 5),
          primaryMat
        );
        cowl.position.set(0, 0.86, -0.2);
        for (const s of [-1, 1]) {
          const lichPauld = new THREE.Mesh(
            createOrganicLoftGeo(
              [
                { pos: [s * 0.46, 0.64, 0], rx: 0.18, rz: 0.2 },
                { pos: [s * 0.48, 0.78, 0], rx: 0.16, rz: 0.18 },
              ],
              8
            ),
            primaryMat
          );
          const boneSpike = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.22, 5), accentMat);
          boneSpike.position.set(s * 0.52, 0.9, 0);
          boneSpike.rotation.z = -s * 0.45;
          torsoGroup.add(lichPauld, boneSpike);
        }
        torsoGroup.add(cowl);
      }
    }

    if (isUndeadKnight) {
      // Horned death-knight barbute helm + crimson plume
      const knightHelm = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.28, 10), libs.obsidianSteel);
      knightHelm.position.set(0, 0.28, 0.01);
      const goldTrim = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.025, 6, 12), libs.goldMetal);
      goldTrim.rotation.x = Math.PI / 2;
      goldTrim.position.set(0, 0.35, 0.01);
      const plume = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [0, 0.44, 0.05],
            [0, 0.52, -0.14],
            [0, 0.32, -0.34],
          ],
          0.075,
          0.018,
          8,
          6
        ),
        libs.crimsonSteel
      );
      headGroup.add(knightHelm, goldTrim, plume);
      for (const s of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.28, 5), libs.goldMetal);
        horn.position.set(s * 0.24, 0.4, 0.03);
        horn.rotation.z = -s * 0.52;
        headGroup.add(horn);
      }
    }

    torsoGroup.add(headGroup);
    head = headGroup;

    leftArm = makeSculptedLimb(-0.48, 0.7, isSkeleton ? 0.065 : isTitanSized ? 0.18 : 0.125, 0.72, skinForCreature);
    rightArm = makeSculptedLimb(0.48, 0.7, isSkeleton ? 0.065 : isTitanSized ? 0.18 : 0.125, 0.72, skinForCreature);

    if (templateId === 'crypt_ghoul') {
      for (const arm of [leftArm, rightArm]) {
        for (let i = -1; i <= 1; i++) {
          const claw = new THREE.Mesh(
            new THREE.ConeGeometry(0.024, 0.18, 5),
            libs.boneMat
          );
          claw.position.set(i * 0.055, -0.68, 0.22);
          claw.rotation.x = Math.PI / 2;
          arm.add(claw);
        }
      }
    }

    if (isUndeadKnight) {
      const towerShield = new THREE.Mesh(
        createHeraldicShieldGeo(0.56, 0.84, 0.05, 'tower'),
        libs.obsidianSteel
      );
      towerShield.position.set(-0.16, -0.46, 0.14);
      const shieldBoss = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), accentMat);
      shieldBoss.position.set(-0.22, -0.44, 0.14);
      leftArm.add(towerShield, shieldBoss);
    } else if (isSkeleton || templateId === 'minotaur_guard') {
      const buckler = new THREE.Mesh(createHeraldicShieldGeo(0.44, 0.56, 0.04, 'heater'), libs.darkIron);
      buckler.position.set(-0.14, -0.45, 0.12);
      leftArm.add(buckler);
    }

    // Distinct Creature Weaponry
    const wepMat = isDemon || isLich || isSiren || isSeaWarrior || isFrostTitan || isMagmaTitan || isConstruct
      ? accentMat
      : isMummy
      ? libs.goldMetal
      : libs.steelMetal;
    if (isUndeadKnight) {
      const runeblade = new THREE.Mesh(
        createBeveledSwordBladeGeo(1.38, 0.15, 0.26, 0.025),
        libs.silverSteel
      );
      runeblade.position.set(0, -0.6, 0.14);
      runeblade.castShadow = true;
      const runeCore = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.92), accentMat);
      runeCore.position.set(0, -0.6, 0.62);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.06), libs.goldMetal);
      guard.position.set(0, -0.6, 0.15);
      rightArm.add(runeblade, runeCore, guard);
    } else if (templateId === 'frostpeak_king' || isFrostTitan) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.045, 1.55, 7), libs.silverSteel);
      pole.rotation.x = Math.PI / 2;
      pole.position.set(0, -0.58, 0.62);
      const iceBlade = new THREE.Mesh(
        createBeveledAxeBladeGeo(templateId === 'frostpeak_king' ? 0.88 : 0.68, 0.42, 0.045, true, true),
        accentMat
      );
      iceBlade.position.set(0, -0.58, 1.18);
      rightArm.add(pole, iceBlade);
    } else if (isMagmaTitan) {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.052, 1.35, 7), libs.darkIron);
      shaft.rotation.x = Math.PI / 2;
      shaft.position.set(0, -0.58, 0.56);
      const maul = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.34, 0.34), libs.magmaRockMat);
      maul.position.set(0, -0.58, 1.12);
      const emberCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), accentMat);
      emberCore.position.set(0, -0.58, 1.12);
      rightArm.add(shaft, maul, emberCore);
    } else if (isConstruct) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.45, 7), libs.goldMetal);
      pole.rotation.x = Math.PI / 2;
      pole.position.set(0, -0.58, 0.58);
      const blade = new THREE.Mesh(createBeveledSwordBladeGeo(0.55, 0.18, 0.38, 0.03), accentMat);
      blade.position.set(0, -0.58, 1.15);
      rightArm.add(pole, blade);
    } else if (isCyclops) {
      const club = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [0, -0.58, -0.1],
            [0, -0.58, 1.32],
          ],
          0.075,
          0.22,
          8,
          7,
          (t) => 1 - t
        ),
        templateId === 'ironjaw_champion' ? libs.darkIron : libs.bark
      );
      const clubBand = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.036, 6, 10), libs.darkIron);
      clubBand.position.set(0, -0.58, 1.05);
      rightArm.add(club, clubBand);
    } else if (isLich || templateId === 'minotaur_mage' || templateId === 'goblin_shaman' || isSiren) {
      const staff = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [0, -0.82, -0.16],
            [0.03, -0.42, 0.24],
            [-0.02, 0.15, 0.78],
          ],
          0.042,
          0.035,
          8,
          6
        ),
        libs.darkIron
      );
      const cradle = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.026, 6, 10), libs.goldMetal);
      cradle.position.set(-0.02, 0.22, 0.84);
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), accentMat);
      orb.position.set(-0.02, 0.22, 0.84);
      rightArm.add(staff, cradle, orb);
    } else if (templateId === 'minotaur_archer') {
      const prod = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.03, 6, 12, Math.PI), libs.darkIron);
      prod.rotation.x = Math.PI / 2;
      prod.position.set(0, -0.58, 0.42);
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.72), libs.timber);
      stock.position.set(0, -0.58, 0.26);
      rightArm.add(prod, stock);
    } else if (isMinotaur) {
      const axeHaft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.3, 6), libs.timber);
      axeHaft.rotation.x = Math.PI / 2;
      axeHaft.position.set(0, -0.58, 0.52);
      const blade = new THREE.Mesh(createBeveledAxeBladeGeo(0.68, 0.36, 0.035, false, true), libs.bronzeMetal);
      blade.position.set(0, -0.58, 0.98);
      rightArm.add(axeHaft, blade);
    } else if (isSeaWarrior) {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.45, 6), libs.bronzeMetal);
      shaft.rotation.x = Math.PI / 2;
      shaft.position.set(0, -0.58, 0.56);
      const prongM = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.28, 5), accentMat);
      prongM.rotation.x = Math.PI / 2;
      prongM.position.set(0, -0.58, 1.38);
      const prongL = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.22, 4), accentMat);
      prongL.rotation.x = Math.PI / 2;
      prongL.position.set(-0.11, -0.58, 1.32);
      const prongR = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.22, 4), accentMat);
      prongR.rotation.x = Math.PI / 2;
      prongR.position.set(0.11, -0.58, 1.32);
      rightArm.add(shaft, prongM, prongL, prongR);
    } else if (isGoblin) {
      const cleaver = new THREE.Mesh(createBeveledAxeBladeGeo(0.46, 0.22, 0.032), libs.steelMetal);
      cleaver.position.set(0, -0.58, 0.42);
      cleaver.rotation.x = Math.PI * 0.5;
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.65, 6), libs.bark);
      hilt.position.set(0, -0.58, 0.22);
      hilt.rotation.x = Math.PI * 0.5;
      rightArm.add(hilt, cleaver);
    } else {
      const blade = new THREE.Mesh(
        createBeveledSwordBladeGeo(isDemon ? 1.34 : isMummy ? 1.02 : 0.92, isDemon ? 0.16 : 0.11, 0.24, 0.026),
        wepMat
      );
      blade.position.set(0, -0.6, 0.14);
      blade.castShadow = true;
      const guard = new THREE.Mesh(
        new THREE.TorusGeometry(0.14, 0.026, 5, 10, Math.PI),
        isMummy || isCorsair ? libs.goldMetal : libs.darkIron
      );
      guard.position.set(0, -0.6, 0.16);
      guard.rotation.y = Math.PI / 2;
      rightArm.add(blade, guard);
    }

    torsoGroup.add(leftArm, rightArm);
  }

  body.scale.setScalar(tpl.scale);

  // Collapse static sub-meshes inside each articulated pivot (~35 draw calls -> ~8)
  optimizeArticulatedRig({
    body,
    torso,
    head,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    wings,
    tail,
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
    templateId === 'rat' ||
    templateId === 'forest_wolf' ||
    templateId === 'frost_wolf' ||
    templateId === 'shadow_wolf' ||
    templateId === 'sand_crab';

  const motionType: ActorMotionType =
    templateId === 'swamp_slime' || templateId === 'rotworm'
      ? 'slime'
      : templateId === 'giant_spider' || templateId === 'broodmother_vileweb' || templateId === 'sand_crab'
      ? 'arachnid'
      : templateId === 'necropolis_lich' ||
        templateId === 'spellweaver_lich' ||
        templateId === 'siren_tidecaller' ||
        templateId === 'spectral_knight' ||
        templateId === 'arcane_sentinel'
      ? 'hover'
      : templateId === 'charybdis_kraken'
      ? 'kraken'
      : templateId === 'dragon_hatchling' ||
        templateId === 'elder_wyrm' ||
        templateId === 'frost_drake' ||
        templateId === 'venom_hydra' ||
        templateId === 'reef_hydra'
      ? 'dragon'
      : isQuadruped
      ? 'quadruped'
      : 'default';

  const { lod1Geo, lod2Geo } = buildMonsterLodGeos(
    body,
    tpl.primaryColor,
    tpl.secondaryColor,
    tpl.accentColor,
    isQuadruped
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
      leftArm: getChildPath(body, leftArm),
      rightArm: getChildPath(body, rightArm),
      wingL: wings ? getChildPath(body, wings[0]) : undefined,
      wingR: wings ? getChildPath(body, wings[1]) : undefined,
      tail: getChildPath(body, tail),
    },
    hitMaterialSet: hitMatSet,
    baseScale: tpl.scale,
    isQuadruped,
    motionType,
  };
  libCache.set(templateId, proto);

  return clonePrototypeMonsterRig(proto, libs, entityId, skipContactShadow);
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
): { group: THREE.Group; hitProxy: THREE.Mesh; ring: THREE.Mesh } {
  return buildLootOrDroppedItemModel(libs, bagId, hasRare, droppedItemId, isPlayerCorpse);
}

/**
 * Sculpted Eldoria & Port Solis NPCs (Quest Master, Merchant, Banker, Vaultkeeper, Ship Captain, Trainer).
 */
export type NpcRole = 'quest' | 'merchant' | 'banker' | 'depot' | 'captain' | 'trainer';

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
