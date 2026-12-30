import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EGYPT_CAVE_EXTRA_SPAWNS,
  EGYPT_CAVE_ITEMS,
  EGYPT_CAVE_MONSTERS,
} from './egyptCaveExpansion';
import { ITEMS, MONSTER_TEMPLATES } from './gameData';
import { getTileAtWorld } from './worldGrid';

test('Part 5 Egypt cave items are merged into ITEMS with balanced moderate stats', () => {
  const ids = Object.keys(EGYPT_CAVE_ITEMS);
  assert.ok(ids.length >= 12, 'expected full suite of Egyptian weapons, shield, armor set, ring, amulet & loot');
  for (const id of ids) {
    assert.ok(ITEMS[id], `missing merged item ${id}`);
    assert.ok(ITEMS[id].price > 0, `${id} must have positive price`);
    assert.ok(ITEMS[id].name.length >= 5, `${id} must have descriptive name`);
  }
});

test('Part 5 Egypt cave monsters obey drop-rate tiers (rare 1-5%, legendary <1%, common frequent)', () => {
  const ids = Object.keys(EGYPT_CAVE_MONSTERS);
  assert.equal(ids.length, 10);
  for (const id of ids) {
    const tpl = MONSTER_TEMPLATES[id];
    assert.ok(tpl, `missing merged monster ${id}`);
    assert.ok(tpl.lootTable.length >= 4, `${id} should have rich loot table`);
    for (const drop of tpl.lootTable) {
      const def = ITEMS[drop.itemId];
      assert.ok(def, `monster ${id} references unknown item ${drop.itemId}`);
      if (EGYPT_CAVE_ITEMS[drop.itemId]) {
        if (def.rarity === 'legendary') {
          assert.ok(
            drop.chance > 0 && drop.chance < 0.01,
            `legendary ${drop.itemId} on ${id} should be <1% (got ${drop.chance})`
          );
        } else if (def.category !== 'loot') {
          assert.ok(
            drop.chance >= 0.01 && drop.chance <= 0.05,
            `rare gear ${drop.itemId} on ${id} should be 1-5% (got ${drop.chance})`
          );
        }
      }
    }
  }
});

test('all Part 5 Egypt cave spawns sit on walkable underground tiles (F-1 to F-3)', () => {
  assert.ok(EGYPT_CAVE_EXTRA_SPAWNS.length >= 25);
  const seenCoords = new Set<string>();
  for (const sp of EGYPT_CAVE_EXTRA_SPAWNS) {
    assert.ok(sp.floor <= -1 && sp.floor >= -3, `${sp.templateId} must spawn underground`);
    assert.ok(EGYPT_CAVE_MONSTERS[sp.templateId], `spawn uses non-Part-5 template ${sp.templateId}`);
    const tile = getTileAtWorld(sp.x, sp.z, sp.floor);
    assert.equal(
      tile.walkable,
      true,
      `unwalkable spawn ${sp.templateId} at (${sp.x}, ${sp.z}, F${sp.floor}) in ${sp.caveName} (kind=${tile.kind})`
    );
    const key = `${sp.floor}:${sp.x}:${sp.z}`;
    assert.equal(seenCoords.has(key), false, `duplicate spawn coord ${key}`);
    seenCoords.add(key);
  }
});
