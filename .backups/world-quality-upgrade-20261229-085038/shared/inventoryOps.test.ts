import assert from 'node:assert/strict';
import test from 'node:test';
import { createStarterCharacter, ITEMS, type EquipSlot } from './gameData.ts';
import {
  addItemToList,
  canFitItemsInList,
  checkEquipWeightCapacity,
  equipBackpackItem,
  equipGroundItem,
  isHotbarAssignableItem,
  moveBackpackSlot,
  moveDepotSlot,
  splitBackpackStack,
  unequipEquipmentSlot,
} from './inventoryOps.ts';
import { getDefaultHudLayout, loadHudLayout } from '../game/hudLayout.ts';

function makeIdGen() {
  let seq = 1;
  return (prefix: string) => `${prefix}_test_${seq++}`;
}

test('moveBackpackSlot moves item to trailing empty slot and swaps by UID or index', () => {
  const char = createStarterCharacter('hero_1', 'Aldric', 'knight');
  char.backpack = [
    { uid: 'u1', itemId: 'health_potion', qty: 2 },
    { uid: 'u2', itemId: 'mana_potion', qty: 1 },
    { uid: 'u3', itemId: 'iron_helmet', qty: 1 },
  ];

  // Dropping on empty slot index beyond current backpack length moves to end
  const moveEnd = moveBackpackSlot(char, { fromUid: 'u1', toIndex: 11 });
  assert.equal(moveEnd.changed, true);
  assert.deepEqual(
    char.backpack.map((s) => s.uid),
    ['u2', 'u3', 'u1']
  );

  // Moving last item onto empty trailing slot is a no-op
  const noopEnd = moveBackpackSlot(char, { fromUid: 'u1', toIndex: 8 });
  assert.equal(noopEnd.changed, false);

  // Swap by target UID
  const swapRes = moveBackpackSlot(char, { fromUid: 'u2', toUid: 'u1' });
  assert.equal(swapRes.changed, true);
  assert.deepEqual(
    char.backpack.map((s) => s.uid),
    ['u1', 'u3', 'u2']
  );
});

test('moveBackpackSlot merges partial stacks up to maxStack and respects trade locks', () => {
  const char = createStarterCharacter('hero_2', 'Lyra', 'sorcerer');
  char.backpack = [
    { uid: 'p1', itemId: 'health_potion', qty: 60 },
    { uid: 'p2', itemId: 'health_potion', qty: 70 },
  ];

  const lockedRes = moveBackpackSlot(char, {
    fromUid: 'p1',
    toUid: 'p2',
    isTradeLocked: (uid) => uid === 'p1',
  });
  assert.equal(lockedRes.changed, false);
  assert.match(lockedRes.messages[0], /locked/i);

  const mergeRes = moveBackpackSlot(char, { fromUid: 'p1', toUid: 'p2' });
  assert.equal(mergeRes.changed, true);
  assert.deepEqual(char.backpack, [
    { uid: 'p1', itemId: 'health_potion', qty: 30 },
    { uid: 'p2', itemId: 'health_potion', qty: 100 },
  ]);

  // Merging small stack completely removes source slot
  char.backpack[0].qty = 10;
  char.backpack[1].qty = 25;
  const fullMerge = moveBackpackSlot(char, { fromUid: 'p1', toUid: 'p2' });
  assert.equal(fullMerge.changed, true);
  assert.deepEqual(char.backpack, [{ uid: 'p2', itemId: 'health_potion', qty: 35 }]);
});

test('splitBackpackStack splits quantities accurately and guards full backpack', () => {
  const genId = makeIdGen();
  const char = createStarterCharacter('hero_3', 'Bram', 'knight');
  char.backpack = [{ uid: 'pot_1', itemId: 'mana_potion', qty: 10 }];

  const splitRes = splitBackpackStack(char, { uid: 'pot_1', qty: 4, genId });
  assert.equal(splitRes.changed, true);
  assert.equal(char.backpack.length, 2);
  assert.equal(char.backpack[0].qty, 6);
  assert.equal(char.backpack[1].qty, 4);

  // Fill remaining 14 slots of 16-slot leather_backpack
  for (let i = char.backpack.length; i < 16; i++) {
    char.backpack.push({ uid: `fill_${i}`, itemId: 'iron_helmet', qty: 1 });
  }
  const fullSplit = splitBackpackStack(char, { uid: 'pot_1', qty: 2, genId });
  assert.equal(fullSplit.changed, false);
  assert.match(fullSplit.messages[0], /full/i);
});

test('equipBackpackItem and unequipEquipmentSlot handle helmets, shields, 2H weapons, armor, and ammo', () => {
  const genId = makeIdGen();
  const char = createStarterCharacter('hero_4', 'Rowan', 'knight');
  char.level = 10;
  const equipUids: Partial<Record<EquipSlot, string>> = {};
  char.backpack = [
    { uid: 'helm_u', itemId: 'iron_helmet', qty: 1 },
    { uid: 'twoh_u', itemId: 'two_handed_sword', qty: 1 },
    { uid: 'shld_u', itemId: 'steel_shield', qty: 1 },
    { uid: 'arm_u', itemId: 'leather_armor', qty: 1 },
  ];

  // Equip iron_helmet swaps starter leather_helmet into backpack
  const helmRes = equipBackpackItem(char, { backpackIdx: 0, equipUids, genId });
  assert.equal(helmRes.changed, true);
  assert.equal(char.equipment.head, 'iron_helmet');
  assert.equal(equipUids.head, 'helm_u');
  assert.ok(char.backpack.some((s) => s.itemId === 'leather_helmet'));

  // Equip leather_armor swaps starter plate_armor into backpack
  const armIdx = char.backpack.findIndex((s) => s.itemId === 'leather_armor');
  const armRes = equipBackpackItem(char, { backpackIdx: armIdx, equipUids, genId });
  assert.equal(armRes.changed, true);
  assert.equal(char.equipment.armor, 'leather_armor');
  assert.ok(char.backpack.some((s) => s.itemId === 'plate_armor'));

  // Equip 2H sword while carrying starter shield unequips shield automatically
  const twohIdx = char.backpack.findIndex((s) => s.itemId === 'two_handed_sword');
  const twohRes = equipBackpackItem(char, { backpackIdx: twohIdx, equipUids, genId });
  assert.equal(twohRes.changed, true);
  assert.equal(char.equipment.weapon, 'two_handed_sword');
  assert.equal(char.equipment.shield, undefined);
  assert.ok(char.backpack.some((s) => s.itemId === 'dwarven_shield'));

  // Equipping a shield unequips 2H sword automatically
  const shldIdx = char.backpack.findIndex((s) => s.itemId === 'steel_shield');
  const shldRes = equipBackpackItem(char, { backpackIdx: shldIdx, equipUids, genId });
  assert.equal(shldRes.changed, true);
  assert.equal(char.equipment.shield, 'steel_shield');
  assert.equal(char.equipment.weapon, undefined);
  assert.ok(char.backpack.some((s) => s.itemId === 'two_handed_sword'));

  // Unequip helmet returns it to backpack
  const unHelm = unequipEquipmentSlot(char, { slotName: 'head', equipUids, genId });
  assert.equal(unHelm.changed, true);
  assert.equal(char.equipment.head, undefined);
  assert.ok(char.backpack.some((s) => s.itemId === 'iron_helmet'));

  // Unequip armor leaves character genuinely unarmored
  const unArm = unequipEquipmentSlot(char, { slotName: 'armor', equipUids, genId });
  assert.equal(unArm.changed, true);
  assert.equal(char.equipment.armor, undefined);
});

test('unequipEquipmentSlot blocks removing backpack when over 12 base slots and fits stackable ammo', () => {
  const genId = makeIdGen();
  const paladin = createStarterCharacter('hero_5', 'Soren', 'paladin');
  const equipUids: Partial<Record<EquipSlot, string>> = {};

  // Paladin starts with 5 backpack slots used; add 10 more to reach 15 (> 12 base capacity)
  for (let i = 0; i < 10; i++) {
    assert.equal(addItemToList(paladin.backpack, 16, 'leather_helmet', 1, genId), true);
  }
  assert.equal(paladin.backpack.length, 15);
  const blockBp = unequipEquipmentSlot(paladin, { slotName: 'backpack', equipUids, genId });
  assert.equal(blockBp.changed, false);
  assert.match(blockBp.messages[0], /12 slots/);

  // Paladin ammo unequip & reload
  paladin.backpack = paladin.backpack.slice(0, 4);
  const unAmmo = unequipEquipmentSlot(paladin, { slotName: 'ammo', equipUids, genId });
  assert.equal(unAmmo.changed, true);
  assert.equal(paladin.equipment.ammo, undefined);
  assert.equal(paladin.ammoCount, 0);
  const ammoSlotIdx = paladin.backpack.findIndex((s) => s.itemId === 'arrows');
  assert.ok(ammoSlotIdx >= 0);

  assert.equal(canFitItemsInList(paladin.backpack, 16, 'arrows', 100), true);
  const eqAmmo = equipBackpackItem(paladin, { backpackIdx: ammoSlotIdx, equipUids, genId });
  assert.equal(eqAmmo.changed, true);
  assert.equal(paladin.equipment.ammo, 'arrows');
  assert.ok(paladin.ammoCount > 0);
});

test('equipBackpackItem validates targetSlot, non-equippables, and weight capacity', () => {
  const genId = makeIdGen();
  const char = createStarterCharacter('hero_6', 'Talia', 'knight');
  char.level = 10;
  const equipUids: Partial<Record<EquipSlot, string>> = {};
  char.backpack = [
    { uid: 'helm_x', itemId: 'iron_helmet', qty: 1 },
    { uid: 'pot_x', itemId: 'health_potion', qty: 1 },
  ];

  // Wrong target slot rejected clearly
  const wrongSlot = equipBackpackItem(char, {
    backpackIdx: 0,
    equipUids,
    genId,
    targetSlot: 'armor',
  });
  assert.equal(wrongSlot.changed, false);
  assert.match(wrongSlot.messages[0], /cannot be equipped in the armor slot/i);
  assert.notEqual(char.equipment.armor, 'iron_helmet');

  // Non-equippable item rejected clearly
  const nonEquip = equipBackpackItem(char, {
    backpackIdx: 1,
    equipUids,
    genId,
    targetSlot: 'head',
  });
  assert.equal(nonEquip.changed, false);
  assert.match(nonEquip.messages[0], /cannot be equipped/i);

  // Matching targetSlot succeeds
  const rightSlot = equipBackpackItem(char, {
    backpackIdx: 0,
    equipUids,
    genId,
    targetSlot: 'head',
  });
  assert.equal(rightSlot.changed, true);
  assert.equal(char.equipment.head, 'iron_helmet');

  // Positive extra weight exceeding capacity is rejected
  const overCap = checkEquipWeightCapacity(char, 99999);
  assert.equal(overCap.ok, false);
  assert.match(overCap.reason || '', /Not enough capacity/i);
});

test('unequipEquipmentSlot returns clear full-backpack rejection message', () => {
  const genId = makeIdGen();
  const char = createStarterCharacter('hero_7', 'Dorian', 'knight');
  const equipUids: Partial<Record<EquipSlot, string>> = {};
  char.backpack = [];
  for (let i = 0; i < 16; i++) {
    char.backpack.push({ uid: `f_${i}`, itemId: 'iron_helmet', qty: 1 });
  }
  const res = unequipEquipmentSlot(char, { slotName: 'head', equipUids, genId });
  assert.equal(res.changed, false);
  assert.equal(res.messages[0], 'Not enough room in Backpack!');
  assert.ok(char.equipment.head);
});

test('moveDepotSlot reorders, swaps, merges stacks up to maxStack, and enforces 40-slot bounds', () => {
  const char = createStarterCharacter('hero_8', 'Nadia', 'druid');
  char.depot = [
    { uid: 'd1', itemId: 'mana_potion', qty: 65 },
    { uid: 'd2', itemId: 'iron_helmet', qty: 1 },
    { uid: 'd3', itemId: 'mana_potion', qty: 55 },
  ];

  // Merge d1 into d3 (capped at 100, leaves 20 in d1)
  const mergeRes = moveDepotSlot(char, { fromUid: 'd1', toUid: 'd3' });
  assert.equal(mergeRes.changed, true);
  assert.deepEqual(char.depot, [
    { uid: 'd1', itemId: 'mana_potion', qty: 20 },
    { uid: 'd2', itemId: 'iron_helmet', qty: 1 },
    { uid: 'd3', itemId: 'mana_potion', qty: 100 },
  ]);

  // Swap d2 with d1
  const swapRes = moveDepotSlot(char, { fromUid: 'd2', toUid: 'd1' });
  assert.equal(swapRes.changed, true);
  assert.deepEqual(
    char.depot.map((s) => s.uid),
    ['d2', 'd1', 'd3']
  );

  // Move to trailing index moves to end; out-of-range index >= 40 ignored
  const moveEnd = moveDepotSlot(char, { fromUid: 'd2', toIndex: 15 });
  assert.equal(moveEnd.changed, true);
  assert.deepEqual(
    char.depot.map((s) => s.uid),
    ['d1', 'd3', 'd2']
  );
  const outOfRange = moveDepotSlot(char, { fromUid: 'd1', toIndex: 40 });
  assert.equal(outOfRange.changed, false);
});

test('isHotbarAssignableItem allows potions, foods, and tools while excluding gear and trophies', () => {
  assert.equal(isHotbarAssignableItem(ITEMS.health_potion), true);
  assert.equal(isHotbarAssignableItem(ITEMS.supreme_mana_potion), true);
  assert.equal(isHotbarAssignableItem(ITEMS.ham), true);
  assert.equal(isHotbarAssignableItem(ITEMS.bread), true);
  assert.equal(isHotbarAssignableItem(ITEMS.shovel), true);
  assert.equal(isHotbarAssignableItem(ITEMS.rope), true);
  assert.equal(isHotbarAssignableItem(ITEMS.fishing_rod), true);

  assert.equal(isHotbarAssignableItem(ITEMS.iron_helmet), false);
  assert.equal(isHotbarAssignableItem(ITEMS.dragonhide_backpack), false);
  assert.equal(isHotbarAssignableItem(ITEMS.scarab_gem), false);
  assert.equal(isHotbarAssignableItem(ITEMS.arrows), false);
  assert.equal(isHotbarAssignableItem(undefined), false);
});

test('equipGroundItem equips directly onto matching slot, validates rules, handles swaps and full backpacks', () => {
  const genId = makeIdGen();
  const char = createStarterCharacter('hero_ground_1', 'Alden', 'knight');
  char.level = 50;
  char.equipment = {};
  char.backpack = [];
  const equipUids: Partial<Record<EquipSlot, string>> = {};

  // Fill backpack completely (12 slots default without equipped backpack)
  for (let i = 0; i < 12; i++) {
    char.backpack.push({ uid: `full_${i}`, itemId: 'iron_helmet', qty: 1 });
  }

  // Empty shield slot equips directly from ground EVEN when backpack is full!
  const shieldRes = equipGroundItem(char, {
    item: { itemId: 'mastermind_shield', qty: 1, uid: 'ground_shld_1' },
    equipUids,
    genId,
    targetSlot: 'shield',
  });
  assert.equal(shieldRes.changed, true);
  assert.equal(shieldRes.consumedQty, 1);
  assert.equal(char.equipment.shield, 'mastermind_shield');
  assert.equal(equipUids.shield, 'ground_shld_1');

  // Wrong targetSlot rejected
  const wrongSlot = equipGroundItem(char, {
    item: { itemId: 'iron_helmet', qty: 1, uid: 'ground_helm_1' },
    equipUids,
    genId,
    targetSlot: 'armor',
  });
  assert.equal(wrongSlot.changed, false);
  assert.equal(wrongSlot.consumedQty, 0);
  assert.match(wrongSlot.messages[0], /cannot be equipped in the armor slot/i);

  // Swap into occupied shield slot fails cleanly when backpack is full
  const swapFull = equipGroundItem(char, {
    item: { itemId: 'wooden_shield', qty: 1, uid: 'ground_shld_2' },
    equipUids,
    genId,
    targetSlot: 'shield',
  });
  assert.equal(swapFull.changed, false);
  assert.equal(char.equipment.shield, 'mastermind_shield');

  // Free 1 slot: swap succeeds and displaced shield moves into backpack
  char.backpack.pop();
  const swapOk = equipGroundItem(char, {
    item: { itemId: 'wooden_shield', qty: 1, uid: 'ground_shld_2' },
    equipUids,
    genId,
    targetSlot: 'shield',
  });
  assert.equal(swapOk.changed, true);
  assert.equal(char.equipment.shield, 'wooden_shield');
  assert.equal(equipUids.shield, 'ground_shld_2');
  assert.ok(char.backpack.some((s) => s.itemId === 'mastermind_shield' && s.uid === 'ground_shld_1'));

  // Low-level vocation check rejected cleanly
  char.level = 1;
  const lowLevel = equipGroundItem(char, {
    item: { itemId: 'dragon_armor', qty: 1, uid: 'ground_arm_1' },
    equipUids,
    genId,
    targetSlot: 'armor',
  });
  assert.equal(lowLevel.changed, false);
  assert.equal(lowLevel.consumedQty, 0);

  // Overweight check rejected cleanly (fill capacity via level 1 + many heavy items)
  char.level = 50;
  const prevShield = char.equipment.shield;
  char.backpack = [];
  const capChar = createStarterCharacter('hero_ground_cap', 'LowCap', 'sorcerer');
  capChar.level = 1;
  capChar.equipment = {};
  capChar.backpack = Array.from({ length: 10 }, (_, i) => ({
    uid: `heavy_${i}`,
    itemId: 'plate_armor',
    qty: 1,
  }));
  const overWeight = equipGroundItem(capChar, {
    item: { itemId: 'plate_armor', qty: 1, uid: 'ground_heavy' },
    equipUids: {},
    genId,
    targetSlot: 'armor',
  });
  assert.equal(overWeight.changed, false);
  assert.match(overWeight.messages[0], /capacity/i);
  assert.equal(char.equipment.shield, prevShield);

  // Ammo stacking directly from ground
  const paladin = createStarterCharacter('hero_ground_pal', 'Lyra', 'paladin');
  paladin.level = 20;
  paladin.equipment = { ammo: 'arrows' };
  paladin.ammoCount = 90;
  paladin.backpack = [];
  const ammoRes = equipGroundItem(paladin, {
    item: { itemId: 'arrows', qty: 25, uid: 'ground_arr' },
    equipUids: { ammo: 'existing_arr' },
    genId,
    targetSlot: 'ammo',
  });
  assert.equal(ammoRes.changed, true);
  assert.equal(ammoRes.consumedQty, 10);
  assert.equal(paladin.ammoCount, 100);
});

test('loadHudLayout defaults quick_hotbar hidden and safely loads legacy saved layouts containing it', () => {
  const defDesktop = getDefaultHudLayout('desktop', 1280, 720);
  assert.equal(defDesktop.items.quick_hotbar.visible, false);
  assert.equal(defDesktop.items.potion_health_potion.visible, true);

  const prevWindow = (globalThis as { window?: unknown }).window;
  const store = new Map<string, string>();
  const legacySaved = getDefaultHudLayout('desktop', 1280, 720);
  legacySaved.items.quick_hotbar = { id: 'quick_hotbar', x: 140, y: 500, scale: 1, visible: true, zIndex: 25 };
  legacySaved.items.potion_health_potion = { id: 'potion_health_potion', x: 200, y: 640, size: 54, visible: true, zIndex: 25 };
  store.set('er_hud_layout_v1_desktop', JSON.stringify(legacySaved));

  (globalThis as { window?: unknown }).window = {
    innerWidth: 1280,
    innerHeight: 720,
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
    },
  };
  try {
    const loaded = loadHudLayout('desktop', 1280, 720);
    assert.equal(loaded.items.potion_health_potion.x, 200);
    assert.equal(loaded.items.potion_health_potion.visible, true);
    assert.ok(loaded.items.quick_hotbar);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});
