import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FLOOR_IDS,
  GRID_HEIGHT,
  WORLD_LANDMARKS,
  WORLD_MAX_X,
  WORLD_NPCS,
  WORLD_SECRET_PASSAGES,
  WORLD_TREASURE_CHESTS,
  isWalkableWorld,
} from './worldGrid';
import { ITEMS, MONSTER_TEMPLATES, QUESTS, ZONES, isInSafeZone } from './gameData';
import {
  FROZEN_HARBOR_SPAWN,
  FROZEN_HARBOR_TEMPLE,
  ICE_CONTINENT_WORLD_BOUNDS,
  ICE_CONTINENT_ZONE_IDS,
  ICE_FURNITURE_DROP_ITEMS,
  ICE_ITEMS,
  ICE_LANDMARKS,
  ICE_MONSTERS,
  ICE_NPCS,
  ICE_QUESTS,
  ICE_SECRET_PASSAGES,
  ICE_TREASURE_CHESTS,
  buildIceContinentSpawns,
  getIceContinentZoneAt,
  isFrozenHarborSafeZone,
  isIceContinentZone,
  isInsideIceContinentWorld,
} from './iceContinent';
import {
  FURNITURE_CATALOG,
  HOUSE_DEFINITIONS,
  canEditHouse,
  canVisitHouse,
  sanitizeAllowedVisitorNames,
  validateHouseFurnitureList,
  type HouseOwnershipRecord,
} from './housingPremium';
import {
  DAILY_TASKS,
  WEEKLY_TASKS,
  WORLD_EVENTS,
  computeActiveEventMultipliers,
} from './expansionQuestsEvents';
import { isItemBlockedFromShop } from './shopPolicy';
import { getIceContinentResculptSpec } from '../game/iceContinentModels';

test('Ice Continent expands east without touching GRID_HEIGHT, FLOOR_IDS, or existing safe zones', () => {
  assert.equal(GRID_HEIGHT, 336);
  assert.deepEqual(FLOOR_IDS, [0, -1, -2, -3, -4, -5]);
  assert.ok(WORLD_MAX_X >= ICE_CONTINENT_WORLD_BOUNDS.maxX);

  // All 6 Ice zones registered and distinct
  assert.equal(ICE_CONTINENT_ZONE_IDS.length, 6);
  for (const zid of ICE_CONTINENT_ZONE_IDS) {
    assert.ok(ZONES[zid], `Zone ${zid} must exist in ZONES`);
    assert.equal(isIceContinentZone(zid), true);
  }
  assert.equal(ZONES.frozen_harbor.safeZone, true);
  assert.equal(ZONES.glacial_ridge.safeZone, false);
  assert.equal(ZONES.frostwood_forest.safeZone, false);
  assert.equal(ZONES.frozen_citadel_ruins.safeZone, false);
  assert.equal(ZONES.rimepeak_caverns.safeZone, false);
  assert.equal(ZONES.frost_sanctum.safeZone, false);

  // No coordinate overlap with legacy mainland/Ironfist regions
  assert.equal(isInsideIceContinentWorld(650, 0), false);
  assert.equal(isInsideIceContinentWorld(FROZEN_HARBOR_SPAWN.x, FROZEN_HARBOR_SPAWN.z), true);
  assert.equal(isFrozenHarborSafeZone(FROZEN_HARBOR_SPAWN.x, FROZEN_HARBOR_SPAWN.z, 0), true);
  assert.equal(isInSafeZone(FROZEN_HARBOR_SPAWN.x, FROZEN_HARBOR_SPAWN.z, 0), true);
  assert.equal(isInSafeZone(FROZEN_HARBOR_TEMPLE.x, FROZEN_HARBOR_TEMPLE.z, 0), true);
  assert.equal(isInSafeZone(944, 36, 0), false);

  assert.equal(getIceContinentZoneAt(748, 0, 0), 'frozen_harbor');
  assert.equal(getIceContinentZoneAt(780, -76, 0), 'glacial_ridge');
  assert.equal(getIceContinentZoneAt(836, 68, 0), 'frostwood_forest');
  assert.equal(getIceContinentZoneAt(920, -64, 0), 'frozen_citadel_ruins');
  assert.equal(getIceContinentZoneAt(944, 36, 0), 'frost_sanctum');
  assert.equal(getIceContinentZoneAt(904, 42, -2), 'rimepeak_caverns');

  assert.ok(isWalkableWorld(FROZEN_HARBOR_SPAWN.x, FROZEN_HARBOR_SPAWN.z, 0));
  assert.ok(isWalkableWorld(FROZEN_HARBOR_TEMPLE.x, FROZEN_HARBOR_TEMPLE.z, 0));
});

test('Ice Continent monsters (30, Lv 8–150), items (27), quests, NPCs, and spawns are valid and non-colliding', () => {
  const iceMonsters = Object.values(ICE_MONSTERS);
  assert.equal(iceMonsters.length, 30);
  for (const m of iceMonsters) {
    assert.ok(MONSTER_TEMPLATES[m.id], `Missing ${m.id} in MONSTER_TEMPLATES`);
    assert.ok(m.level >= 8 && m.level <= 150, `${m.id} level ${m.level} out of 8..150`);
    assert.ok(isIceContinentZone(m.zone), `${m.id} zone ${m.zone} must be an Ice zone`);
    assert.ok(getIceContinentResculptSpec(m.id), `Missing 3D resculpt spec for ${m.id}`);
    for (const drop of m.lootTable) {
      assert.ok(ITEMS[drop.itemId], `${m.id} drop ${drop.itemId} missing in ITEMS`);
    }
  }

  const iceItemEntries = Object.entries(ICE_ITEMS);
  assert.equal(iceItemEntries.length, 27);
  // Ensure Frostwolf Silver Pelt never overwrote legacy frost_wolf_pelt
  assert.ok(ITEMS.frost_wolf_pelt, 'Legacy frost_wolf_pelt must remain intact');
  assert.ok(ITEMS.glacial_frost_wolf_pelt, 'glacial_frost_wolf_pelt must exist cleanly');
  assert.notEqual(ITEMS.frost_wolf_pelt.name, ITEMS.glacial_frost_wolf_pelt.name);

  for (const [id, def] of iceItemEntries) {
    assert.equal(ITEMS[id]?.id, def.id);
    if (id === 'frost_shards_ammo') {
      assert.equal(isItemBlockedFromShop(id), false);
    } else {
      assert.equal(isItemBlockedFromShop(id), true, `Ice loot/gear ${id} must remain shop-blocked`);
    }
  }

  // NPCs & Quests & Landmarks & Passages & Chests all walkable
  for (const npc of ICE_NPCS) {
    assert.ok(WORLD_NPCS.some((n) => n.id === npc.id));
    assert.ok(isWalkableWorld(npc.x, npc.z, npc.floor), `NPC ${npc.id} must be walkable`);
  }
  for (const lm of ICE_LANDMARKS) {
    assert.ok(WORLD_LANDMARKS.some((w) => w.id === lm.id));
  }
  for (const sp of ICE_SECRET_PASSAGES) {
    assert.ok(WORLD_SECRET_PASSAGES.some((w) => w.id === sp.id));
  }
  for (const ch of ICE_TREASURE_CHESTS) {
    assert.ok(WORLD_TREASURE_CHESTS.some((w) => w.id === ch.id));
    assert.ok(isWalkableWorld(ch.x, ch.z, ch.floor), `Chest ${ch.id} must be walkable`);
  }
  for (const q of ICE_QUESTS) {
    assert.ok(QUESTS.some((w) => w.id === q.id));
  }

  // All Ice monster spawns must be on walkable tiles and outside Frozen Harbor Safe Zone
  const spawns = buildIceContinentSpawns({
    templates: MONSTER_TEMPLATES,
    isWalkable: isWalkableWorld,
  });
  assert.ok(spawns.length >= 60, `Expected >= 60 Ice spawns, got ${spawns.length}`);
  for (const sp of spawns) {
    assert.ok(isWalkableWorld(sp.x, sp.z, sp.floor), `Spawn ${sp.templateId} (${sp.x},${sp.z},F${sp.floor}) not walkable`);
    assert.equal(
      isFrozenHarborSafeZone(sp.x, sp.z, sp.floor),
      false,
      `Spawn ${sp.templateId} must not spawn inside Frozen Harbor safe zone`
    );
  }
  assert.ok(spawns.some((s) => s.templateId === 'frost_sovereign' && s.floor === 0));
  assert.ok(spawns.some((s) => s.floor === -1));
  assert.ok(spawns.some((s) => s.floor === -2));
  assert.ok(spawns.some((s) => s.floor === -3));
});

test('Frozen Harbor player houses, Ice furniture relics, visitor rules, and Aurora events work accurately', () => {
  const iceHouses = HOUSE_DEFINITIONS.filter((h) => h.id.startsWith('frozen_house_'));
  assert.equal(iceHouses.length, 5);
  for (const h of iceHouses) {
    assert.equal(h.premiumRequired, true);
    assert.equal(isFrozenHarborSafeZone(h.doorX, h.doorZ, 0), true, `${h.id} door must sit in Frozen Harbor safe zone`);
  }

  // Collectible relic drops map to catalog items
  for (const [dropItemId, furnId] of Object.entries(ICE_FURNITURE_DROP_ITEMS)) {
    assert.ok(ITEMS[dropItemId], `Missing relic drop ${dropItemId}`);
    const cat = FURNITURE_CATALOG.find((f) => f.id === furnId);
    assert.ok(cat, `Missing furniture catalog entry ${furnId}`);
    assert.equal(cat.unlockedByItemId, dropItemId);
  }

  // Furniture coordinate validation on Frozen Harbor mansion
  const spire = iceHouses.find((h) => h.id === 'frozen_house_5')!;
  const okLayout = validateHouseFurnitureList(spire, [
    { uid: 'f_ice_1', itemId: 'furn_ice_crystal_throne', x: spire.minX + 2, z: spire.minZ + 2, rotationDeg: 180 },
  ]);
  assert.equal(okLayout.ok, true);

  // Visitor access & owner permissions
  const record: HouseOwnershipRecord = {
    houseId: spire.id,
    ownerAccountId: 'acc_owner',
    ownerCharacterId: 'char_owner',
    ownerName: 'FrostQueen',
    purchasedAtMs: 1000,
    furniture: [],
    visitorAccessMode: 'friends',
    allowedVisitorNames: sanitizeAllowedVisitorNames(['PaladinBram', 'paladinbram', '  ', 'AuroraMage']),
    updatedAtMs: 2000,
  };
  assert.deepEqual(record.allowedVisitorNames, ['PaladinBram', 'AuroraMage']);
  assert.equal(canEditHouse(record, 'acc_owner'), true);
  assert.equal(canEditHouse(record, 'acc_other'), false);
  assert.equal(canVisitHouse(record, 'RandomPlayer', 'acc_other').allowed, false);
  assert.equal(canVisitHouse(record, 'PaladinBram', 'acc_other').allowed, true);
  assert.equal(canVisitHouse(record, 'Anyone', 'acc_owner').allowed, true);

  // Core Ice quests, daily/weekly tasks & Boreal Aurora Surge event
  assert.equal(ICE_QUESTS.length, 3);
  assert.ok(ICE_QUESTS.some((q) => q.id === 'frozen_harbor_scouts'));
  assert.ok(DAILY_TASKS.some((t) => t.id === 'daily_glacial_ridge_hunt'));
  assert.ok(DAILY_TASKS.some((t) => t.id === 'daily_rimepeak_delve'));
  assert.ok(WEEKLY_TASKS.some((t) => t.id === 'weekly_frost_sovereign_campaign'));
  assert.ok(WORLD_EVENTS.some((e) => e.id === 'evt_aurora_convergence'));

  const auroraWindowMs = Date.UTC(2026, 11, 25, 0, 15, 0);
  const mult = computeActiveEventMultipliers('glacial_ridge', 0, auroraWindowMs);
  assert.ok(mult.xpMult > 1 && mult.goldMult > 1);
  assert.equal(mult.activeEventTitle, 'Boreal Aurora Surge');
});
