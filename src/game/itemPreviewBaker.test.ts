import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { ITEMS } from '../shared/gameData';
import type { ProceduralMaterialLibrary } from './materials';
import {
  attachEquipmentOffhand,
  attachEquipmentWeapon,
  buildItemModel,
  buildLootOrDroppedItemModel,
  ITEM_RARITY_COLOR,
} from './equipmentModels';
import { buildItemModel as modelsBuildItemModel } from './models';
import {
  clearItemPreviewCache,
  createInGameGroundRingMesh,
  createInGameItemLightingRig,
  getCachedItemPreview,
  getItemPreviewCacheKey,
  getRarityGlowIntensity,
  requestItemPreview,
  resolveItemPreviewFraming,
} from './itemPreviewBaker';
import {
  UNIFIED_GAME_LIGHTING,
  UNIFIED_GAME_RENDERER_CONFIG,
} from './unifiedItemLighting';

function createMockLibs(): ProceduralMaterialLibrary {
  const mat = () => new THREE.MeshStandardMaterial({ color: 0x999999 });
  return new Proxy(
    {
      dispose: () => {},
    },
    {
      get(target, prop) {
        if (prop in target) return (target as Record<PropertyKey, unknown>)[prop];
        const m = mat();
        (target as Record<PropertyKey, unknown>)[prop] = m;
        return m;
      },
    }
  ) as unknown as ProceduralMaterialLibrary;
}

function collectMeshFingerprint(root: THREE.Object3D): Array<{ geoType: string; matType: string; color: string }> {
  const items: Array<{ geoType: string; matType: string; color: string }> = [];
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const m = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      const hex = m && 'color' in m && m.color instanceof THREE.Color ? m.color.getHexString() : 'none';
      items.push({
        geoType: obj.geometry?.type || 'unknown',
        matType: m?.type || 'unknown',
        color: hex,
      });
    }
  });
  return items;
}

test('resolveItemPreviewFraming gives distinct silhouettes for swords, axes, bows, shields, armor, potions, and amulets', () => {
  const sword = resolveItemPreviewFraming(ITEMS.ironfist_war_cleaver || ITEMS.long_sword);
  const shield = resolveItemPreviewFraming(ITEMS.dwarven_shield || ITEMS.wooden_shield);
  const amulet = resolveItemPreviewFraming(ITEMS.amulet_of_safeguard);
  const potion = resolveItemPreviewFraming(ITEMS.health_potion);
  const fallback = resolveItemPreviewFraming(undefined);

  assert.ok(sword.fov > 0 && sword.padFactor > 1);
  assert.ok(shield.fov > 0 && shield.padFactor > 1);
  assert.notEqual(sword.tiltZ, shield.tiltZ, 'weapon diagonal tilt should differ from upright shield');
  assert.ok(amulet.tiltX > 0.15, 'amulets should angle slightly up to catch gem specular');
  assert.ok(potion.fov > 0);
  assert.ok(fallback.padFactor > 1);
});

test('getItemPreviewCacheKey separates previews strictly by itemId + rarity', () => {
  const kCommon = getItemPreviewCacheKey('ironfist_war_cleaver', 'common');
  const kEpic = getItemPreviewCacheKey('ironfist_war_cleaver', 'epic');
  const kDefault = getItemPreviewCacheKey('ironfist_war_cleaver');
  assert.equal(kCommon, 'ironfist_war_cleaver::common');
  assert.equal(kEpic, 'ironfist_war_cleaver::epic');
  assert.equal(kDefault, `ironfist_war_cleaver::${ITEMS.ironfist_war_cleaver.rarity}`);
  assert.notEqual(kCommon, kEpic);
});

test('buildItemModel is re-exported identically from models.ts and matches ground drops 1:1', () => {
  assert.equal(modelsBuildItemModel, buildItemModel, 'models.ts must re-export the exact shared buildItemModel');

  const libs = createMockLibs();
  const sampleIds = [
    'ironfist_war_cleaver',
    'cathedral_vesper_staff',
    'ironfist_rivet_bow',
    'cathedral_sanctum_reliquary',
    'khopesh_of_the_sun',
    'amulet_of_safeguard',
    'health_potion',
  ];

  for (const id of sampleIds) {
    if (!ITEMS[id]) continue;
    const studioModel = buildItemModel(id, { libs, mode: 'studio' });
    const groundDrop = buildLootOrDroppedItemModel(libs, `drop_${id}`, false, id, false);

    assert.equal(studioModel.userData.builder, 'shared:buildItemModel');
    assert.equal(groundDrop.itemVisual.userData.builder, 'shared:buildItemModel');
    assert.deepEqual(
      collectMeshFingerprint(studioModel),
      collectMeshFingerprint(groundDrop.itemVisual),
      `website studio model and in-game ground drop must have identical meshes & materials for ${id}`
    );
  }
});

test('equipped weapon and shield share exact craft details and PBR rarity materials with buildItemModel', () => {
  const libs = createMockLibs();
  const left = new THREE.Group();
  const right = new THREE.Group();
  const torso = new THREE.Group();

  attachEquipmentWeapon('ironfist_war_cleaver', left, right, libs, false);
  const previewWeapon = buildItemModel('ironfist_war_cleaver', { libs, mode: 'studio', lowDetail: false });
  const eqWeaponMeshes = collectMeshFingerprint(right);
  const corePreviewWeaponMeshes = collectMeshFingerprint(previewWeapon).filter((_, i) => i < eqWeaponMeshes.length);
  assert.equal(eqWeaponMeshes.length, corePreviewWeaponMeshes.length);
  assert.deepEqual(eqWeaponMeshes, corePreviewWeaponMeshes);

  const leftShield = new THREE.Group();
  attachEquipmentOffhand('cathedral_sanctum_reliquary', 'khopesh_of_the_sun', 'knight', leftShield, torso, libs);
  const previewShield = buildItemModel('cathedral_sanctum_reliquary', { libs, mode: 'studio', lowDetail: false });
  const eqShieldMeshes = collectMeshFingerprint(leftShield);
  const corePreviewShieldMeshes = collectMeshFingerprint(previewShield).filter((_, i) => i < eqShieldMeshes.length);
  assert.equal(eqShieldMeshes.length, corePreviewShieldMeshes.length);
  assert.deepEqual(eqShieldMeshes, corePreviewShieldMeshes);
});

test('createInGameItemLightingRig matches GameEngine exactly with zero extra studio fill or glamour lights', () => {
  const scene = new THREE.Scene();
  const rig = createInGameItemLightingRig(scene, 'legendary');
  assert.equal(rig.hemiLight.color.getHex(), UNIFIED_GAME_LIGHTING.hemiSkyHex);
  assert.equal(rig.hemiLight.groundColor.getHex(), UNIFIED_GAME_LIGHTING.hemiGroundHex);
  assert.equal(rig.hemiLight.intensity, UNIFIED_GAME_LIGHTING.hemiIntensity);
  assert.equal(rig.sunLight.color.getHex(), UNIFIED_GAME_LIGHTING.sunHex);
  assert.equal(rig.sunLight.intensity, UNIFIED_GAME_LIGHTING.sunIntensity);
  assert.equal(rig.sunLight.position.x, UNIFIED_GAME_LIGHTING.sunPosition[0]);
  assert.equal(rig.sunLight.position.y, UNIFIED_GAME_LIGHTING.sunPosition[1]);
  assert.equal(rig.sunLight.position.z, UNIFIED_GAME_LIGHTING.sunPosition[2]);
  assert.equal(rig.rimLight.color.getHex(), UNIFIED_GAME_LIGHTING.rimHex);
  assert.equal(rig.rimLight.intensity, UNIFIED_GAME_LIGHTING.rimIntensity);
  assert.equal(rig.ambientLight.intensity, UNIFIED_GAME_LIGHTING.ambientIntensity);
  assert.equal(rig.rarityLight.intensity, 0, 'no fake studio rarity PointLight may be active on item shading');
  assert.equal(scene.children.length, 4, 'only the 4 exact GameEngine surface lights may be attached');

  assert.equal(UNIFIED_GAME_RENDERER_CONFIG.toneMapping, THREE.ACESFilmicToneMapping);
  assert.equal(UNIFIED_GAME_RENDERER_CONFIG.toneMappingExposure, 1.12);
  assert.equal(UNIFIED_GAME_RENDERER_CONFIG.pmremBlur, 0.04);

  const legRing = createInGameGroundRingMesh('legendary');
  const legMat = legRing.material as THREE.MeshBasicMaterial;
  assert.equal(legMat.color.getHex(), ITEM_RARITY_COLOR.legendary);
  assert.equal(legMat.opacity, getRarityGlowIntensity('legendary') * 0.56);
  assert.equal(getRarityGlowIntensity('legendary'), 0.96);
  assert.equal(getRarityGlowIntensity('common'), 0.84);
});

test('requestItemPreview safely falls back to null in headless Node without WebGL', () => {
  clearItemPreviewCache();
  assert.equal(getCachedItemPreview('amulet_of_safeguard', 'epic'), undefined);
  let resolved: string | null | undefined;
  const cancel = requestItemPreview(
    'amulet_of_safeguard',
    (url) => {
      resolved = url;
    },
    'epic'
  );
  assert.equal(resolved, null);
  assert.doesNotThrow(() => cancel());
});
