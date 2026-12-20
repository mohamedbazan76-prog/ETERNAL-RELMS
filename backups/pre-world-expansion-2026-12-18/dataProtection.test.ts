import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createStarterCharacter,
  migrateLegacyEquipment,
  migrateLegacyRunes,
} from './gameData.ts';

test('automatic item cleanup is disabled and preserves legacy items, backpack, depot, equipment, and gold', () => {
  const char = createStarterCharacter('test_protect_1', 'TestProtect', 'sorcerer');
  char.gold = 1234;
  char.runeMigrationVersion = 0;
  char.backpack = [
    { uid: 'u1', itemId: 'sd_rune', qty: 15 },
    { uid: 'u2', itemId: 'gfb_rune', qty: 10 },
    { uid: 'u3', itemId: 'health_potion', qty: 20 },
  ];
  char.depot = [
    { uid: 'd1', itemId: 'sd_rune', qty: 5 },
    { uid: 'd2', itemId: 'rat_tail', qty: 7 },
  ];
  char.equipment.ammo = 'legacy_bolt_quiver';
  char.ammoCount = 42;

  const res = migrateLegacyRunes(char);
  assert.equal(res.migrated, false);
  assert.equal(res.sdQty, 0);
  assert.equal(res.gfbQty, 0);
  assert.equal(res.goldAdded, 0);
  assert.equal(char.gold, 1234);
  assert.equal(char.backpack.length, 3);
  assert.equal(char.depot.length, 2);
  assert.equal(char.backpack[0].itemId, 'sd_rune');
  assert.equal(char.depot[0].itemId, 'sd_rune');

  migrateLegacyEquipment(char);
  assert.equal(char.equipment.ammo, 'legacy_bolt_quiver');
  assert.equal(char.ammoCount, 42);
});
