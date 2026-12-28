import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { ITEMS, type ItemRarity } from '../shared/gameData';
import type { ProceduralMaterialLibrary } from './materials';
import {
  attachEquipmentHeadgear,
  buildLootOrDroppedItemModel,
  buildShieldMeshGroup,
  buildWeaponMeshGroup,
} from './equipmentModels';
import {
  drawNameplateOverlay,
  resolveEntityNameColor,
  shouldIncludeNameplate,
  solveNameplateLayout,
  type NameplateItem,
} from './nameplateRenderer';

function makeMockLibs(): ProceduralMaterialLibrary {
  const stdCache = new Map<string, THREE.MeshStandardMaterial>();
  const contactShadow = new THREE.MeshBasicMaterial({ visible: false });
  return new Proxy({ contactShadow } as unknown as ProceduralMaterialLibrary, {
    get(target, prop) {
      if (prop in target) return (target as unknown as Record<string | symbol, unknown>)[prop];
      const key = String(prop);
      let mat = stdCache.get(key);
      if (!mat) {
        mat = new THREE.MeshStandardMaterial({ color: 0x94a3b8 });
        stdCache.set(key, mat);
      }
      return mat;
    },
  });
}

test('all 269 ITEMS build category-specific 3D ground models without falling back to a generic pouch', () => {
  const libs = makeMockLibs();
  const allItems = Object.values(ITEMS);
  assert.ok(allItems.length >= 260, `Expected full item catalog, got ${allItems.length}`);

  for (const item of allItems) {
    const built = buildLootOrDroppedItemModel(libs, `drop_test_${item.id}`, false, item.id, false);
    assert.ok(built.group instanceof THREE.Group, `${item.id} group should exist`);
    assert.ok(built.itemVisual instanceof THREE.Group, `${item.id} itemVisual should exist`);
    assert.ok(built.itemVisual.children.length > 0, `${item.id} itemVisual should have meshes`);
    assert.ok(built.baseVisualY >= 0.08, `${item.id} should have ground clearance >= 0.08`);
    assert.equal(built.beam.visible, true, `${item.id} dropped item beam should be visible`);
    assert.equal(built.hitProxy.userData.entityType, 'loot');
    assert.equal(built.hitProxy.userData.entityId, `drop_test_${item.id}`);

    // Verify no ground item uses the monster corpse loot_pouch_geo
    let usesCorpsePouch = false;
    built.itemVisual.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.geometry.name === 'loot_pouch_geo') {
        usesCorpsePouch = true;
      }
    });
    assert.equal(usesCorpsePouch, false, `${item.id} should never render as corpse pouch`);
  }
});

test('all 5 item rarities use distinct glow ring and vertical beam colors', () => {
  const libs = makeMockLibs();
  const expectedColors: Array<[ItemRarity, number]> = [
    ['common', 0xf8fafc],
    ['uncommon', 0x22c55e],
    ['rare', 0x38bdf8],
    ['epic', 0xc084fc],
    ['legendary', 0xfbbf24],
  ];

  for (const [rarity, expectedHex] of expectedColors) {
    const sample = Object.values(ITEMS).find((it) => it.rarity === rarity);
    assert.ok(sample, `Expected at least one item with rarity ${rarity}`);
    const built = buildLootOrDroppedItemModel(libs, `drop_${rarity}`, false, sample.id, false);
    const ringMat = built.ring.material as THREE.MeshBasicMaterial;
    const beamMat = built.beam.material as THREE.MeshBasicMaterial;
    assert.equal(ringMat.color.getHex(), expectedHex, `${rarity} ring color mismatch`);
    assert.equal(beamMat.color.getHex(), expectedHex, `${rarity} beam color mismatch`);
    assert.equal(beamMat.transparent, true);
    assert.equal(beamMat.depthWrite, false);
  }
});

test('weapon subTypes and missing head/shield IDs build distinct 3D equipment models', () => {
  const libs = makeMockLibs();

  // Previously missing axes, mauls, bows, crossbows, wands/staves, frost ammo
  const axes = ['anubis_waraxe', 'aethersteel_greataxe', 'ironfist_war_cleaver', 'glacier_carver_axe'];
  for (const id of axes) {
    const wep = buildWeaponMeshGroup(id, libs);
    assert.ok(wep.group.children.length >= 3, `${id} axe should have haft/blade/collar`);
  }

  const mauls = ['ra_judgment_maul', 'aethersteel_warmaul', 'ironfist_forge_hammer'];
  for (const id of mauls) {
    const wep = buildWeaponMeshGroup(id, libs);
    assert.ok(wep.group.children.length >= 4, `${id} maul should have haft/head/caps`);
  }

  const bows = ['horus_recurve_bow', 'dune_falcon_bow', 'ironfist_rivet_bow', 'boreal_longbow', 'sovereign_starfrost_bow'];
  for (const id of bows) {
    const wep = buildWeaponMeshGroup(id, libs);
    assert.equal(wep.hand, 'left', `${id} bow should mount in left hand`);
    assert.ok(Boolean(wep.bowString && wep.drawnAmmo), `${id} bow should have string and nocked arrow`);
  }

  const xbows = ['cathedral_abyssal_crossbow', 'cryo_repeat_arbalest'];
  for (const id of xbows) {
    const wep = buildWeaponMeshGroup(id, libs);
    assert.equal(wep.hand, 'right');
    assert.ok(wep.group.children.length >= 6, `${id} crossbow should have stock/prod/string/bolt`);
  }

  const casters = [
    'cryomancer_spellwand',
    'sovereign_aurora_scepter',
    'nile_archstaff',
    'lapis_sun_staff',
    'cathedral_vesper_staff',
    'ironfist_cinder_rod',
    'aurora_druid_rod',
    'elder_rime_staff',
  ];
  for (const id of casters) {
    const wep = buildWeaponMeshGroup(id, libs);
    assert.ok(wep.group.children.length >= 1, `${id} wand/staff should build inner caster staff`);
  }

  const shields = ['sunshield_aegis', 'turquoise_scarab_shield', 'aegis_of_rimepeak', 'cathedral_sanctum_reliquary'];
  for (const id of shields) {
    const sh = buildShieldMeshGroup(id, libs);
    assert.ok(sh.children.length >= 6, `${id} shield should have tower frame/face/core/rivets`);
  }

  const helms = ['pharaoh_crown', 'lapis_sanctum_helm', 'glacial_crown_helm', 'glacial_crown'];
  for (const id of helms) {
    const grp = new THREE.Group();
    attachEquipmentHeadgear(id, 'knight', grp, new THREE.MeshStandardMaterial(), new THREE.MeshStandardMaterial(), libs);
    assert.ok(grp.children.length >= 3, `${id} helm should attach crown/helm geometry instead of bare hair`);
  }

  // frost_shards_ammo should render as ammo quiver instead of weapon sword
  const frostAmmo = buildLootOrDroppedItemModel(libs, 'drop_frost_ammo', false, 'frost_shards_ammo', false);
  assert.equal(frostAmmo.itemVisual.children.length, 2, 'frost_shards_ammo should render cylinder + tip quiver');
});

test('corpse loot pouches preserve non-dropped behavior while rare & player corpses stand out', () => {
  const libs = makeMockLibs();
  const commonBag = buildLootOrDroppedItemModel(libs, 'bag_common', false, undefined, false);
  assert.equal(commonBag.beam.visible, false, 'Common monster corpse bag should stay understated without beam');

  const rareBag = buildLootOrDroppedItemModel(libs, 'bag_rare', true, undefined, false);
  assert.equal(rareBag.beam.visible, true, 'Rare monster corpse bag should display vertical beam');

  const corpseBag = buildLootOrDroppedItemModel(libs, 'bag_corpse', true, undefined, true);
  assert.equal(corpseBag.beam.visible, true, 'Player corpse bag should display vertical beam');
  assert.equal((corpseBag.ring.material as THREE.MeshBasicMaterial).color.getHex(), 0xef4444);
});

test('dropped items use larger static 2.2-2.8x ground scale and face-up resting poses with subtle beam', () => {
  const libs = makeMockLibs();
  const droppedShield = buildLootOrDroppedItemModel(libs, 'drop_aegis', false, 'mastermind_shield', false);
  const shieldGroup = droppedShield.itemVisual.children[0];
  assert.ok(shieldGroup, 'Dropped shield should render inside itemVisual');
  assert.ok(
    shieldGroup.rotation.z < 0,
    `Shield face points along local -X, so ground rotation.z must be negative to face UP (got ${shieldGroup.rotation.z})`
  );
  assert.ok(shieldGroup.scale.x >= 2.2 && shieldGroup.scale.x <= 2.8, `Shield scale ${shieldGroup.scale.x} should be 2.2-2.8x`);
  assert.ok(droppedShield.hitProxy.scale.x >= 1.5, `Shield hitProxy should scale up cleanly (got ${droppedShield.hitProxy.scale.x})`);
  assert.ok((droppedShield.beam.material as THREE.MeshBasicMaterial).opacity <= 0.25, 'Beam should stay subtle so 3D model leads');
  assert.equal(droppedShield.baseScale, 1.0);

  const droppedWeapon = buildLootOrDroppedItemModel(libs, 'drop_sword', false, 'spike_sword', false);
  const wepGroup = droppedWeapon.itemVisual.children[0];
  assert.ok(wepGroup, 'Dropped weapon should render inside itemVisual');
  assert.ok(wepGroup.scale.x >= 2.2 && wepGroup.scale.x <= 2.8, `Weapon scale ${wepGroup.scale.x} should be 2.2-2.8x`);

  const droppedBow = buildLootOrDroppedItemModel(libs, 'drop_bow', false, 'horus_recurve_bow', false);
  const bowGroup = droppedBow.itemVisual.children[0];
  assert.ok(bowGroup && bowGroup.scale.x >= 2.2 && bowGroup.scale.x <= 2.8, `Bow scale should be 2.2-2.8x`);

  const droppedArmor = buildLootOrDroppedItemModel(libs, 'drop_armor', false, 'plate_armor', false);
  assert.ok(droppedArmor.baseScale >= 2.2 && droppedArmor.baseScale <= 2.8, `Armor baseScale ${droppedArmor.baseScale} should be 2.2-2.8x`);
  assert.equal(droppedArmor.itemVisual.scale.x, droppedArmor.baseScale);
  assert.ok(droppedArmor.itemVisual.rotation.x < 0, 'Dropped armor should tilt backward so chest faces up toward camera');

  const droppedPotion = buildLootOrDroppedItemModel(libs, 'drop_pot', false, 'health_potion', false);
  assert.ok(droppedPotion.baseScale >= 2.2 && droppedPotion.baseScale <= 2.8, `Potion baseScale ${droppedPotion.baseScale} should be 2.2-2.8x`);
  assert.equal(droppedPotion.itemVisual.scale.x, droppedPotion.baseScale);

  const droppedBackpack = buildLootOrDroppedItemModel(libs, 'drop_bp', false, 'leather_backpack', false);
  assert.ok(droppedBackpack.baseScale >= 2.2 && droppedBackpack.baseScale <= 2.8, `Backpack baseScale ${droppedBackpack.baseScale} should be 2.2-2.8x`);
});

test('nameplateRenderer supports rarity-colored loot labels with no health bars', () => {
  assert.equal(resolveEntityNameColor('loot', { rarity: 'common' }), '#f8fafc');
  assert.equal(resolveEntityNameColor('loot', { rarity: 'uncommon' }), '#4ade80');
  assert.equal(resolveEntityNameColor('loot', { rarity: 'rare' }), '#38bdf8');
  assert.equal(resolveEntityNameColor('loot', { rarity: 'epic' }), '#c084fc');
  assert.equal(resolveEntityNameColor('loot', { rarity: 'legendary' }), '#fbbf24');
  assert.equal(
    shouldIncludeNameplate('hover', { kind: 'loot', isTarget: false, isHovered: true, hpRatio: 1 }),
    true
  );

  const items: NameplateItem[] = [
    {
      id: 'drop_1',
      kind: 'loot',
      name: 'Dragon Slayer',
      rarity: 'rare',
      hpRatio: 1,
      displayHpRatio: 1,
      hitFlash: 0,
      isTarget: false,
      isHovered: true,
      screenX: 195,
      screenY: 420,
      camDist: 16,
      priority: 0,
      scale: 1,
      drawX: 0,
      drawY: 0,
      barW: 0,
      barH: 0,
      fontSize: 11,
      alpha: 1,
      showName: true,
      showLevel: false,
      showBar: false,
    },
  ];
  solveNameplateLayout(items, 390, 844, 19, true);
  assert.equal(items[0].showBar, false);
  assert.equal(items[0].showName, true);
  assert.equal(items[0].showLevel, false);

  const calls: string[] = [];
  const ctx = {
    setTransform: () => {},
    clearRect: () => {},
    measureText: (t: string) => ({ width: t.length * 6 }),
    strokeText: (t: string) => calls.push(t),
    fillText: (t: string) => calls.push(t),
    font: '',
    textAlign: 'left',
    textBaseline: 'middle',
    lineJoin: 'round',
    miterLimit: 2,
    lineWidth: 1,
    globalAlpha: 1,
    fillStyle: '#fff',
    strokeStyle: '#000',
  } as unknown as CanvasRenderingContext2D;

  drawNameplateOverlay(ctx, 390, 844, 2, items, [], [], null, 1.0);
  assert.ok(calls.includes('Dragon Slayer'));
});
