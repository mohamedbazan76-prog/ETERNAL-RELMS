import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORLD_STAIRS,
  WORLD_TREASURE_CHESTS,
  getTileAtWorld,
  isWalkableWorld,
  type FloorId,
} from './worldGrid';
import { ITEMS, MONSTER_TEMPLATES, isInSafeZone } from './gameData';
import {
  UNDERGROUND_OVERHAUL_CHESTS,
  buildUndergroundOverhaulSpawns,
} from './undergroundOverhaul';

test('underground overhaul adds living water and expands walkable area across all 3 underground floors', () => {
  for (const floor of [-1, -2, -3] as FloorId[]) {
    let walkable = 0;
    let water = 0;
    for (let z = -540; z <= 104; z += 4) {
      for (let x = -130; x <= 480; x += 4) {
        const cell = getTileAtWorld(x, z, floor);
        if (cell.walkable) walkable++;
        else if (cell.kind === 'water') water++;
      }
    }
    assert.ok(water > 5, `Expected subterranean water on Floor ${floor}, got ${water}`);
    if (floor === -3) {
      assert.ok(walkable >= 4000, `Expected massively expanded Floor -3, got ${walkable}`);
    } else {
      assert.ok(walkable >= 5500, `Expected expanded Floor ${floor}, got ${walkable}`);
    }
  }
});

test('all 12 new vertical underground shafts link cleanly with walkable landings on both floors', () => {
  const added = WORLD_STAIRS.filter((s) => s.id.startsWith('ug_shaft_'));
  assert.ok(added.length >= 24, `Expected 12 bidirectional stair pairs (24 portals), got ${added.length}`);
  for (const st of added) {
    assert.ok(
      isWalkableWorld(st.toX, st.toZ, st.toFloor),
      `Shaft ${st.id} landing (${st.toX},${st.toZ},F${st.toFloor}) must be walkable`
    );
  }
});

test('all 8 new dead-end treasure chests sit on walkable tiles with valid item IDs', () => {
  assert.equal(UNDERGROUND_OVERHAUL_CHESTS.length, 8);
  for (const seed of UNDERGROUND_OVERHAUL_CHESTS) {
    const ch = WORLD_TREASURE_CHESTS.find((c) => c.id === seed.id);
    assert.ok(ch, `Missing chest ${seed.id} in WORLD_TREASURE_CHESTS`);
    assert.ok(
      isWalkableWorld(ch.x, ch.z, ch.floor),
      `Chest ${ch.id} at (${ch.x},${ch.z},F${ch.floor}) must sit on a walkable tile`
    );
    for (const item of ch.items) {
      assert.ok(ITEMS[item.itemId], `Chest ${ch.id} references invalid item ${item.itemId}`);
    }
  }
});

test('underground overhaul places rich mixed monster packs on walkable non-safe non-stair tiles without duplicating bosses', () => {
  const spawns = buildUndergroundOverhaulSpawns(
    [],
    MONSTER_TEMPLATES,
    isWalkableWorld,
    (x, z, floor) => getTileAtWorld(x, z, floor).kind,
    isInSafeZone
  );
  assert.ok(spawns.length >= 140, `Expected >= 140 new underground spawns, got ${spawns.length}`);
  for (const f of [-1, -2, -3] as FloorId[]) {
    const onFloor = spawns.filter((s) => s.floor === f);
    assert.ok(onFloor.length >= 35, `Expected >= 35 new spawns on Floor ${f}, got ${onFloor.length}`);
  }
  for (const sp of spawns) {
    const tpl = MONSTER_TEMPLATES[sp.templateId];
    assert.ok(tpl, `Invalid template ${sp.templateId}`);
    assert.ok(!tpl.isBoss, `Overhaul packs must not duplicate unique boss ${sp.templateId}`);
    assert.ok(
      isWalkableWorld(sp.x, sp.z, sp.floor ?? -1),
      `Spawn ${sp.templateId} at (${sp.x},${sp.z},F${sp.floor}) must be walkable`
    );
    assert.notEqual(
      getTileAtWorld(sp.x, sp.z, sp.floor ?? -1).kind,
      'stairs',
      `Spawn ${sp.templateId} must not sit on a stair tile`
    );
    assert.equal(isInSafeZone(sp.x, sp.z, sp.floor ?? -1), false);
  }
});
