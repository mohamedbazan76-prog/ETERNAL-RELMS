import test from 'node:test';
import assert from 'node:assert/strict';
import { EGYPT_CAVE_ITEMS } from './egyptCaveExpansion';
import { ITEMS } from './gameData';
import { isItemAllowedInNpcShop, isItemBlockedFromShop } from './shopPolicy';

test('Part 1: Amulet of Loss is blocked from sale while kept in ITEMS; Amulet of Safeguard stays for sale at 10,000 gp', () => {
  assert.ok(ITEMS.amulet_of_loss, 'amulet_of_loss item definition must stay intact');
  assert.equal(isItemAllowedInNpcShop('amulet_of_loss'), false);
  assert.equal(isItemBlockedFromShop('amulet_of_loss'), true);

  assert.ok(ITEMS.amulet_of_safeguard, 'amulet_of_safeguard must exist');
  assert.equal(ITEMS.amulet_of_safeguard.price, 10000);
  assert.equal(isItemAllowedInNpcShop('amulet_of_safeguard'), true);
});

test('Part 2: osiris_reaper_blade and every Egypt cave expansion item are strictly loot-only', () => {
  assert.equal(isItemAllowedInNpcShop('osiris_reaper_blade'), false);
  for (const id of Object.keys(EGYPT_CAVE_ITEMS)) {
    assert.equal(isItemAllowedInNpcShop(id), false, `${id} must be blocked from NPC shops`);
    assert.ok(ITEMS[id], `${id} must remain defined in ITEMS for loot drops`);
  }
});

test('Part 2: basic/common/mid-tier shop gear, potions, food, tools, and ammo remain purchasable', () => {
  for (const id of [
    'health_potion',
    'mana_potion',
    'bread',
    'rope',
    'shovel',
    'fishing_rod',
    'short_sword',
    'steel_sword',
    'hand_axe',
    'iron_hammer',
    'arrows',
    'sunfire_arrows',
    'adamant_bolts',
    'leather_armor',
    'chain_armor',
    'iron_shield',
  ]) {
    assert.equal(isItemAllowedInNpcShop(id), true, `${id} should remain purchasable`);
  }

  for (const id of [
    'sovereign_warbow',
    'starlight_crossbow',
    'voidfire_archstaff',
    'yggdrasil_staff',
    'vampire_fangblade',
    'dragon_slayer',
    'legendary_sword',
    'aegis_tower_shield',
    'sovereign_plate',
    'boots_of_haste',
    'khopesh_of_the_sun',
    'anubis_waraxe',
    'pharaoh_crown',
  ]) {
    assert.equal(isItemAllowedInNpcShop(id), false, `${id} must be loot-only`);
  }
});
