import assert from 'node:assert/strict';
import test from 'node:test';
import { createStarterCharacter, type EquipSlot } from './gameData.ts';
import {
  addItemToList,
  canFitItemsInList,
  equipBackpackItem,
  moveBackpackSlot,
  splitBackpackStack,
  unequipEquipmentSlot,
} from './inventoryOps.ts';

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
