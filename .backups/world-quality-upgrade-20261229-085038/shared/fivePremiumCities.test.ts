import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ITEMS,
  MONSTER_TEMPLATES,
  QUESTS,
  ZONES,
  getZoneAt,
} from './gameData.ts';
import {
  WORLD_MAX_X,
  WORLD_MAX_Z,
  WORLD_MIN_X,
  WORLD_MIN_Z,
  WORLD_LANDMARKS,
  WORLD_NPCS,
  WORLD_SECRET_PASSAGES,
  WORLD_SIGNPOSTS,
  WORLD_STAIRS,
  WORLD_TREASURE_CHESTS,
  isInCitySafeZone,
  isWalkableWorld,
} from './worldGrid.ts';
import { ICE_CONTINENT_WORLD_BOUNDS, isInsideIceContinentWorld } from './iceContinent.ts';
import {
  FIVE_CITIES_BOUNDS_LIST,
  FIVE_CITIES_ITEMS,
  FIVE_CITIES_MONSTERS,
  FIVE_CITIES_NPCS,
  FIVE_CITIES_PORT_DESTINATIONS,
  FIVE_CITIES_PORT_IDS,
  FIVE_CITIES_QUESTS,
  FIVE_CITIES_SECRET_PASSAGES,
  FIVE_CITIES_SIGNPOSTS,
  FIVE_CITIES_TREASURE_CHESTS,
  FIVE_CITIES_ZONE_IDS,
  buildFiveCitiesSpawns,
  isFiveCitiesSafeZone,
  isFiveCitiesZone,
  isInsideFiveCitiesWorld,
} from './premiumWorldExpansion.ts';
import { isItemAllowedInNpcShop } from './shopPolicy.ts';
import { txToX, tzToZ } from './fiveCities/types.ts';

test('all five Premium cities lie inside expanded world bounds with zero overlap against each other or existing continents', () => {
  assert.equal(FIVE_CITIES_BOUNDS_LIST.length, 5);
  assert.ok(WORLD_MAX_X >= 1502, `Expected expanded WORLD_MAX_X >= 1502, got ${WORLD_MAX_X}`);
  assert.ok(WORLD_MIN_X < -100 && WORLD_MIN_Z <= -560 && WORLD_MAX_Z >= 110);

  for (let i = 0; i < FIVE_CITIES_BOUNDS_LIST.length; i++) {
    const a = FIVE_CITIES_BOUNDS_LIST[i];
    const minX = a.minTx * 2;
    const maxX = a.maxTx * 2;
    const minZ = a.minTz * 2;
    const maxZ = a.maxTz * 2;
    assert.ok(minX >= WORLD_MIN_X && maxX <= WORLD_MAX_X, `${a.name} X out of bounds`);
    assert.ok(minZ >= WORLD_MIN_Z && maxZ <= WORLD_MAX_Z, `${a.name} Z out of bounds`);

    // Must NOT overlap Ice Continent (tx 355..495, tz -55..55)
    const overlapsIce =
      minX < ICE_CONTINENT_WORLD_BOUNDS.maxX &&
      maxX > ICE_CONTINENT_WORLD_BOUNDS.minX &&
      minZ < ICE_CONTINENT_WORLD_BOUNDS.maxZ &&
      maxZ > ICE_CONTINENT_WORLD_BOUNDS.minZ;
    assert.equal(overlapsIce, false, `${a.name} must not overlap existing Ice Continent`);
    assert.equal(isInsideIceContinentWorld(txToX(a.spawnTx), tzToZ(a.spawnTz)), false);

    // Must NOT overlap Egypt / Eldoria / Aetherport / Darkwood / Ironfist (x <= 680)
    assert.ok(minX >= 716, `${a.name} must stay strictly east of existing mainland`);

    // Pairwise non-overlap among the 5 new cities
    for (let j = i + 1; j < FIVE_CITIES_BOUNDS_LIST.length; j++) {
      const b = FIVE_CITIES_BOUNDS_LIST[j];
      const overlaps =
        a.minTx <= b.maxTx && a.maxTx >= b.minTx && a.minTz <= b.maxTz && a.maxTz >= b.minTz;
      assert.equal(overlaps, false, `${a.name} overlaps ${b.name}`);
    }
  }
});

test('every Premium city has walkable safe hub, pier spawn, temple anchor, underground floors -1..-3, chests, secret wall, and all required NPC roles', () => {
  const npcIds = new Set(WORLD_NPCS.map((n) => n.id));
  for (const city of FIVE_CITIES_BOUNDS_LIST) {
    const port = FIVE_CITIES_PORT_DESTINATIONS[city.id];
    assert.ok(port, `Missing port for ${city.id}`);
    assert.equal(isWalkableWorld(port.x, port.z, 0), true, `${city.name} harbor spawn must be walkable`);
    assert.equal(isInCitySafeZone(port.x, port.z, 0), true, `${city.name} harbor spawn must be safe`);
    assert.equal(isInsideFiveCitiesWorld(port.x, port.z), true, `${city.name} must be Premium gated`);
    assert.equal(isFiveCitiesZone(getZoneAt(port.x, port.z, 0)), true);

    assert.equal(isFiveCitiesSafeZone(city.templeX, city.templeZ, 0), true, `${city.name} temple must be safe`);

    // Underground stairs -1, -2, -3 exist for each city
    const cityStairs = WORLD_STAIRS.filter((s) => s.caveNetwork.startsWith(city.id));
    assert.ok(cityStairs.some((s) => s.toFloor === -1), `${city.name} needs Floor -1 entrance`);
    assert.ok(cityStairs.some((s) => s.toFloor === -2), `${city.name} needs Floor -2 stairs`);
    assert.ok(cityStairs.some((s) => s.toFloor === -3), `${city.name} needs Floor -3 boss vault`);

    // All core service NPCs registered in WORLD_NPCS
    for (const suffix of ['quest', 'merchant', 'innkeeper', 'banker', 'depot', 'trainer']) {
      assert.ok(npcIds.has(`npc-${city.id}-${suffix}`), `${city.name} missing ${suffix} NPC`);
    }
    assert.ok(npcIds.has(`npc-captain-${city.id}`), `${city.name} missing ship captain NPC`);
    assert.ok(npcIds.has(`npc-dummy-${city.id}`), `${city.name} missing practice dummy`);
  }

  // World registries contain all additive entries
  assert.ok(FIVE_CITIES_PORT_IDS.length === 5);
  assert.ok(FIVE_CITIES_ZONE_IDS.every((zid) => Boolean(ZONES[zid])));
  assert.ok(FIVE_CITIES_NPCS.every((n) => npcIds.has(n.id)));
  assert.ok(FIVE_CITIES_SIGNPOSTS.every((s) => WORLD_SIGNPOSTS.some((ws) => ws.id === s.id)));
  assert.ok(FIVE_CITIES_SECRET_PASSAGES.every((p) => WORLD_SECRET_PASSAGES.some((wp) => wp.id === p.id)));
  assert.ok(FIVE_CITIES_TREASURE_CHESTS.every((c) => WORLD_TREASURE_CHESTS.some((wc) => wc.id === c.id)));
  assert.ok(WORLD_LANDMARKS.some((l) => l.id === 'aurelion_capital'));
  assert.ok(WORLD_LANDMARKS.some((l) => l.id === 'sylvaris_hub'));
  assert.ok(WORLD_LANDMARKS.some((l) => l.id === 'azrakar_hub'));
  assert.ok(WORLD_LANDMARKS.some((l) => l.id === 'frosthaven_hub'));
  assert.ok(WORLD_LANDMARKS.some((l) => l.id === 'dreadmoor_hub'));
});

test('monsters cover every level bracket from Lv 10-20 through Lv 140-150 with bosses, elites, and balanced stats', () => {
  const monsters = Object.values(FIVE_CITIES_MONSTERS);
  assert.ok(monsters.length >= 55, `Expected rich monster roster >= 55, got ${monsters.length}`);

  for (let low = 10; low < 150; low += 10) {
    const high = low + 10;
    const found = monsters.some((m) => m.level >= low && m.level <= high);
    assert.equal(found, true, `Missing monsters in level bracket Lv ${low}-${high}`);
  }

  const bosses = monsters.filter((m) => m.isBoss);
  assert.ok(bosses.length >= 10, `Expected >= 10 mini-bosses & major bosses, got ${bosses.length}`);

  for (const m of monsters) {
    assert.ok(MONSTER_TEMPLATES[m.id], `Missing ${m.id} in MONSTER_TEMPLATES`);
    assert.ok(m.maxHp > 0 && m.xpReward > 0 && m.attackMax >= m.attackMin && m.respawnMs >= 10000);
    for (const drop of m.lootTable) {
      assert.ok(ITEMS[drop.itemId], `Monster ${m.id} references missing item ${drop.itemId}`);
    }
  }
});

test('rare drops and boss rewards are strictly loot-only and never sold by NPC shops', () => {
  const items = Object.values(FIVE_CITIES_ITEMS);
  assert.ok(items.length >= 25, `Expected rich loot & gear roster >= 25, got ${items.length}`);
  for (const it of items) {
    assert.ok(ITEMS[it.id], `Item ${it.id} missing from ITEMS`);
    assert.equal(it.price, 0, `${it.id} must have price: 0 (loot-only)`);
    assert.equal(isItemAllowedInNpcShop(it.id), false, `${it.id} must not be sold in NPC shops`);
  }
});

test('every generated spawn lands on a walkable tile outside city Protection Zones', () => {
  const spawns = buildFiveCitiesSpawns({
    templates: MONSTER_TEMPLATES,
    isWalkable: isWalkableWorld,
  });
  assert.ok(spawns.length >= 100, `Expected rich world spawn density >= 100, got ${spawns.length}`);
  for (const sp of spawns) {
    assert.equal(isWalkableWorld(sp.x, sp.z, sp.floor), true, `Unwalkable spawn ${sp.templateId} at (${sp.x}, ${sp.z}, f${sp.floor})`);
    assert.equal(isInCitySafeZone(sp.x, sp.z, sp.floor), false, `Monster ${sp.templateId} spawned inside safe zone!`);
  }
});

test('all five city quests reference valid NPCs, monsters, zones, and reward items', () => {
  const npcIds = new Set(WORLD_NPCS.map((n) => n.id));
  assert.equal(FIVE_CITIES_QUESTS.length, 10);
  for (const q of FIVE_CITIES_QUESTS) {
    assert.ok(QUESTS.some((rq) => rq.id === q.id));
    assert.ok(npcIds.has(q.giverNpcId), `Quest ${q.id} missing giver ${q.giverNpcId}`);
    assert.ok(ZONES[q.zone], `Quest ${q.id} missing zone ${q.zone}`);
    if (q.rewardItemId) assert.ok(ITEMS[q.rewardItemId], `Quest ${q.id} missing reward ${q.rewardItemId}`);
    for (const step of q.steps) {
      if (step.targetMonsterIds) {
        for (const mid of step.targetMonsterIds) {
          assert.ok(MONSTER_TEMPLATES[mid], `Quest ${q.id} missing monster ${mid}`);
        }
      }
      if (step.targetNpcId) {
        assert.ok(npcIds.has(step.targetNpcId), `Quest ${q.id} missing step NPC ${step.targetNpcId}`);
      }
    }
  }
});
