import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FLOOR_IDS,
  WORLD_LANDMARKS,
  WORLD_NPCS,
  WORLD_SECRET_PASSAGES,
  WORLD_TREASURE_CHESTS,
  WORLD_MAX_X,
  getWorldStairs,
  isSecretPassageOpen,
  isWalkableWorld,
  setSecretPassageState,
  tileToWorldCenter,
} from './worldGrid';
import { ITEMS, MONSTER_TEMPLATES, QUESTS } from './gameData';
import {
  IRONFIST_ENTRY,
  IRONFIST_ITEMS,
  IRONFIST_LANDMARKS,
  IRONFIST_MONSTERS,
  IRONFIST_NPCS,
  IRONFIST_QUESTS,
  IRONFIST_SECRET_PASSAGES,
  IRONFIST_TREASURE_CHESTS,
  IRONFIST_WORLD_BOUNDS,
  buildIronfistSpawns,
  isInsideIronfistCamp,
} from './ironfistCamp';
import { isItemBlockedFromShop } from './shopPolicy';

function hasTilePath(startX: number, startZ: number, endX: number, endZ: number): boolean {
  const s = { tx: Math.floor(startX / 2), tz: Math.floor(startZ / 2) };
  const g = { tx: Math.floor(endX / 2), tz: Math.floor(endZ / 2) };
  const key = (tx: number, tz: number) => `${tx},${tz}`;
  const queue: Array<[number, number]> = [[s.tx, s.tz]];
  const visited = new Set<string>([key(s.tx, s.tz)]);
  const dirs: Array<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  while (queue.length > 0) {
    const [tx, tz] = queue.shift()!;
    if (tx === g.tx && tz === g.tz) return true;
    for (const [dx, dz] of dirs) {
      const ntx = tx + dx;
      const ntz = tz + dz;
      // Keep BFS inside the eastern approach + camp corridor for fast deterministic test execution
      if (ntx < 248 || ntx > 338 || ntz < -54 || ntz > 50) continue;
      const k = key(ntx, ntz);
      if (visited.has(k)) continue;
      const wc = tileToWorldCenter(ntx, ntz);
      if (!isWalkableWorld(wc.x, wc.z, 0)) continue;
      visited.add(k);
      queue.push([ntx, ntz]);
    }
  }
  return false;
}

test('Ironfist Giant Camp expands surface bounds cleanly east with zero underground floors added', () => {
  assert.deepEqual(FLOOR_IDS, [0, -1, -2, -3, -4, -5]);
  assert.ok(WORLD_MAX_X >= IRONFIST_WORLD_BOUNDS.maxX, `WORLD_MAX_X (${WORLD_MAX_X}) must enclose camp (${IRONFIST_WORLD_BOUNDS.maxX})`);
  assert.equal(isInsideIronfistCamp(608, 0, 0), true);
  assert.equal(isInsideIronfistCamp(608, 0, -1), false, 'Camp must be outdoor surface only (Floor 0)');

  // Verify zero portals inside the outdoor Ironfist Camp
  for (const f of FLOOR_IDS) {
    const campPortals = getWorldStairs(f).filter((s) =>
      isInsideIronfistCamp(s.fromX, s.fromZ, f)
    );
    assert.equal(campPortals.length, 0, `Ironfist Giant Camp should have no underground portals on F${f}`);
  }
});

test('Ironfist Giant Camp preserves all pre-existing counts and adds unique IDs', () => {
  const totalPortals = FLOOR_IDS.reduce<number>((sum, f) => sum + getWorldStairs(f).length, 0);
  assert.ok(totalPortals >= 152, `Expected >= 152 portals preserved (got ${totalPortals})`);
  assert.ok(WORLD_LANDMARKS.length >= 118 + IRONFIST_LANDMARKS.length);
  assert.ok(WORLD_TREASURE_CHESTS.length >= 44 + IRONFIST_TREASURE_CHESTS.length);
  assert.ok(WORLD_SECRET_PASSAGES.length >= 18 + IRONFIST_SECRET_PASSAGES.length);
  assert.ok(WORLD_NPCS.length >= 43 + IRONFIST_NPCS.length);
  assert.ok(Object.keys(MONSTER_TEMPLATES).length >= 124 + Object.keys(IRONFIST_MONSTERS).length);
  assert.ok(Object.keys(ITEMS).length >= 232 + Object.keys(IRONFIST_ITEMS).length);
  assert.ok(QUESTS.length >= 19 + IRONFIST_QUESTS.length);

  // Unique IDs check
  assert.equal(new Set(WORLD_LANDMARKS.map((l) => l.id)).size, WORLD_LANDMARKS.length, 'Landmark IDs must be unique');
  assert.equal(new Set(WORLD_TREASURE_CHESTS.map((c) => c.id)).size, WORLD_TREASURE_CHESTS.length, 'Chest IDs must be unique');
  assert.equal(new Set(WORLD_SECRET_PASSAGES.map((s) => s.id)).size, WORLD_SECRET_PASSAGES.length, 'Secret IDs must be unique');
  assert.equal(new Set(WORLD_NPCS.map((n) => n.id)).size, WORLD_NPCS.length, 'NPC IDs must be unique');
  assert.equal(new Set(QUESTS.map((q) => q.id)).size, QUESTS.length, 'Quest IDs must be unique');
});

test('Oathbreaker Bastion connects on foot to every Ironfist Giant Camp outdoor sub-zone', () => {
  const startX = 505;
  const startZ = -1;
  assert.ok(isWalkableWorld(startX, startZ, 0), 'Oathbreaker Bastion road start must be walkable');

  const waypoints: Array<[string, number, number]> = [
    ['Ironfist Gate', IRONFIST_ENTRY.x, IRONFIST_ENTRY.z],
    ['Quartermaster Bram', 535, -9],
    ['Outer Perimeter', 562, -6],
    ['Livestock Pen', 568, -60],
    ['Ruined Battlefield', 572, 62],
    ['Giant Forge Yard', 628, -54],
    ['Training Ground', 628, 52],
    ['Central Encampment', 608, 1],
    ['Warlord Stronghold', 649, 1],
  ];

  for (const [label, x, z] of waypoints) {
    assert.ok(isWalkableWorld(x, z, 0), `${label} (${x},${z}) must be walkable`);
    assert.ok(
      hasTilePath(startX, startZ, x, z),
      `Player must be able to walk from Oathbreaker Bastion to ${label} (${x},${z}) on Floor 0`
    );
  }
});

test('All 4 Ironfist chests, Quartermaster Bram, and secret boulder passage work cleanly', () => {
  for (const ch of IRONFIST_TREASURE_CHESTS) {
    assert.equal(ch.floor, 0, `${ch.id} must be outdoors on Floor 0`);
    assert.ok(isWalkableWorld(ch.x, ch.z, 0), `Chest ${ch.id} at (${ch.x},${ch.z}) must be walkable`);
    for (const it of ch.items) {
      assert.ok(ITEMS[it.itemId], `Chest ${ch.id} references invalid item ${it.itemId}`);
    }
  }

  const bram = WORLD_NPCS.find((n) => n.id === 'npc-ironfist-scout');
  assert.ok(bram, 'Quartermaster Bram NPC must exist');
  assert.equal(bram.floor, 0);
  assert.ok(isWalkableWorld(bram.x, bram.z, 0), 'Quartermaster Bram must stand on walkable surface ground');

  // Verify secret boulder passage toggles closed/open and unlocks the hidden stash chest
  const secret = IRONFIST_SECRET_PASSAGES[0];
  const wasOpen = isSecretPassageOpen(secret.id);
  const hiddenChest = IRONFIST_TREASURE_CHESTS.find((c) => c.id === 'ironfist_chest_secret')!;
  try {
    setSecretPassageState(secret.id, false);
    assert.equal(isWalkableWorld(secret.x, secret.z, 0), false, 'Cracked boulder must block when closed');
    assert.equal(hasTilePath(628, -54, hiddenChest.x, hiddenChest.z), false, 'Hidden stash must be sealed when closed');
    setSecretPassageState(secret.id, true);
    assert.equal(isWalkableWorld(secret.x, secret.z, 0), true, 'Cracked boulder must open cleanly');
    assert.equal(hasTilePath(628, -54, hiddenChest.x, hiddenChest.z), true, 'Hidden stash must be reachable when open');
  } finally {
    setSecretPassageState(secret.id, wasOpen);
  }
});

test('All 10 Ironfist items are loot-only, all 7 monsters have valid drops, and spawns include exactly 1 Warlord boss', () => {
  for (const itemId of Object.keys(IRONFIST_ITEMS)) {
    assert.ok(ITEMS[itemId], `Ironfist item ${itemId} must exist in ITEMS`);
    assert.ok(isItemBlockedFromShop(itemId), `Ironfist item ${itemId} must be blocked from NPC shops`);
  }

  for (const mId of Object.keys(IRONFIST_MONSTERS)) {
    const m = MONSTER_TEMPLATES[mId];
    assert.ok(m, `Ironfist monster ${mId} must exist in MONSTER_TEMPLATES`);
    assert.ok(m.lootTable.length >= 2, `${mId} should have a loot table`);
    for (const drop of m.lootTable) {
      assert.ok(ITEMS[drop.itemId], `Loot item ${drop.itemId} on ${mId} must exist in ITEMS`);
    }
  }

  const spawns = buildIronfistSpawns({
    templates: MONSTER_TEMPLATES,
    isWalkable: isWalkableWorld,
  });
  assert.ok(spawns.length >= 60, `Expected >= 60 outdoor spawns (got ${spawns.length})`);
  const bossSpawns = spawns.filter((s) => s.templateId === 'ironfist_warlord');
  assert.equal(bossSpawns.length, 1, 'Ironfist Warlord boss must spawn exactly once');
  assert.equal(bossSpawns[0].floor, 0);

  for (const s of spawns) {
    assert.equal(s.floor, 0, 'Every Ironfist spawn must be outdoors on Floor 0');
    assert.ok(isWalkableWorld(s.x, s.z, 0), `Spawn ${s.templateId} at (${s.x},${s.z}) must be walkable`);
    assert.ok(Math.hypot(s.x - 535, s.z - -9) >= 7, 'Scout outpost must remain safe from monster spawns');
  }
});
