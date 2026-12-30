import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GRID_HEIGHT,
  GRID_WIDTH,
  TILE_SIZE,
  WORLD_DIG_SPOTS,
  WORLD_NPCS,
  WORLD_ROPE_SPOTS,
  WORLD_SECRET_PASSAGES,
  WORLD_SIGNPOSTS,
  WORLD_TREASURE_CHESTS,
  getTileAtGrid,
  getTileAtWorld,
  getWorldStairs,
  isInCitySafeZone,
  isWalkableWorld,
  setSecretPassageState,
  worldToGrid,
  type FloorId,
} from './worldGrid.ts';
import { ITEMS, MONSTER_TEMPLATES, QUESTS, ZONES, getZoneAt } from './gameData.ts';

function bfsDistanceMeters(
  startX: number,
  startZ: number,
  goalX: number,
  goalZ: number,
  floor: FloorId = 0
): number {
  const s = worldToGrid(startX, startZ);
  const g = worldToGrid(goalX, goalZ);
  const total = GRID_WIDTH * GRID_HEIGHT;
  const visited = new Uint8Array(total);
  const dist = new Float32Array(total);
  dist.fill(-1);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const sIdx = s.gz * GRID_WIDTH + s.gx;
  const gIdx = g.gz * GRID_WIDTH + g.gx;
  visited[sIdx] = 1;
  dist[sIdx] = 0;
  queue[tail++] = sIdx;

  const dirs = [
    [1, 0, TILE_SIZE],
    [-1, 0, TILE_SIZE],
    [0, 1, TILE_SIZE],
    [0, -1, TILE_SIZE],
  ];

  while (head < tail) {
    const cur = queue[head++];
    if (cur === gIdx) return dist[cur];
    const cx = cur % GRID_WIDTH;
    const cz = Math.floor(cur / GRID_WIDTH);
    const curCell = getTileAtGrid(cx, cz, floor);
    const d0 = dist[cur];
    for (const [dx, dz, step] of dirs) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nx >= GRID_WIDTH || nz < 0 || nz >= GRID_HEIGHT) continue;
      const nIdx = nz * GRID_WIDTH + nx;
      if (visited[nIdx]) continue;
      const nCell = getTileAtGrid(nx, nz, floor);
      if (!nCell || !nCell.walkable) continue;
      if (nCell.level !== curCell.level && curCell.kind !== 'stairs' && nCell.kind !== 'stairs') continue;
      visited[nIdx] = 1;
      dist[nIdx] = d0 + step;
      queue[tail++] = nIdx;
    }
  }
  return -1;
}

test('Stage 1: Walkable foot path from Eldoria to Egypt takes ~4–5 minutes at 7.8 m/s', () => {
  // Start just south of Eldoria central fountain (walkable)
  const distM = bfsDistanceMeters(0, 6, 136, -412, 0);
  assert.ok(distM > 0, 'Expected a continuous walkable foot path from Eldoria to Egypt South Gate');
  const walkSec = distM / 7.8;
  assert.ok(
    walkSec >= 220 && walkSec <= 320,
    `Expected ~4-5 min walk (220s-320s), got ${walkSec.toFixed(1)}s (${distM.toFixed(0)}m)`
  );
});

test('Stage 1: Egypt is reachable ONLY on foot from Eldoria (isolated from Port Solis & Aetherport)', () => {
  const fromSolis = bfsDistanceMeters(170, 6, 136, -412, 0);
  const fromAether = bfsDistanceMeters(400, 6, 136, -412, 0);
  assert.equal(fromSolis, -1, 'Port Solis should not have a land path directly to Egypt');
  assert.equal(fromAether, -1, 'Aetherport should not have a land path directly to Egypt');
});

test('Stage 1: Recommended level 50+ sign and desert safe/zone boundaries are accurate', () => {
  const warnSign = WORLD_SIGNPOSTS.find((s) => s.id === 'sign_desert_entrance');
  assert.ok(warnSign, 'Missing desert entrance warning sign');
  assert.equal(warnSign.title, 'Recommended level 50+');

  assert.equal(getZoneAt(137, -475, 0), 'egypt');
  assert.equal(getZoneAt(193, -269, 0), 'north_desert');
  assert.equal(isInCitySafeZone(137, -475, 0), true, 'Egypt city center must be a safe zone');
  assert.equal(isInCitySafeZone(193, -269, 0), false, 'North Desert trail must NOT be a safe zone');
  assert.equal(ZONES.egypt.safeZone, true);
  assert.equal(ZONES.north_desert.safeZone, false);
});

test('Stage 1: All 9 Egypt NPCs stand on walkable tiles and existing cities remain intact', () => {
  const egyptNpcs = WORLD_NPCS.filter((n) => n.id.startsWith('npc-egypt-'));
  assert.equal(egyptNpcs.length, 9, 'Expected 9 Egypt NPCs');
  for (const npc of egyptNpcs) {
    assert.ok(
      isWalkableWorld(npc.x, npc.z, npc.floor),
      `Egypt NPC ${npc.id} at (${npc.x}, ${npc.z}) is not on a walkable tile`
    );
  }
  // Verify legacy cities preserved
  assert.equal(getZoneAt(0, 0, 0), 'eldoria');
  assert.equal(getZoneAt(170, 0, 0), 'port_solis');
  assert.equal(getZoneAt(400, 0, 0), 'aetherport');
  assert.equal(isInCitySafeZone(0, 0, 0), true);
  assert.equal(isInCitySafeZone(170, 0, 0), true);
  assert.equal(isInCitySafeZone(400, 0, 0), true);
  // Ironjaw Bastion east wall at tx=20 (-35) must remain wall
  assert.equal(getTileAtWorld(41, -69, 0).kind, 'wall', 'Ironjaw Bastion wall must remain untouched');
  // Venomfang Marsh west wall at tx=23, tz=-40 (z=-79) must remain wall (tz=-35 is the entrance stairs)
  assert.equal(getTileAtWorld(47, -79, 0).kind, 'wall', 'Venomfang Marsh wall must remain untouched');
  assert.equal(getTileAtWorld(47, -69, 0).kind, 'stairs', 'Venomfang Marsh west entrance stairs must remain untouched');
});

test('Stage 1: Tibia Spirit tools, dig/rope spots, secret passages, chests, pack monsters & quests', () => {
  assert.ok(ITEMS.shovel && ITEMS.rope, 'Expected shovel and rope tools');
  assert.ok((MONSTER_TEMPLATES.desert_scarab.packAggroRadius ?? 0) > 0);
  assert.ok((MONSTER_TEMPLATES.sand_scorpion.packAggroRadius ?? 0) > 0);
  assert.ok((MONSTER_TEMPLATES.dune_nomad.packAggroRadius ?? 0) > 0);
  assert.ok(QUESTS.some((q) => q.id === 'egypt_caravan_welcome'));
  assert.ok(QUESTS.some((q) => q.id === 'desert_raider_bounty'));

  for (const ds of WORLD_DIG_SPOTS) {
    assert.ok(isWalkableWorld(ds.x, ds.z, ds.floor), `Dig spot ${ds.id} surface tile should be walkable`);
    assert.ok(isWalkableWorld(ds.toX, ds.toZ, ds.toFloor), `Dig spot ${ds.id} landing should be walkable`);
  }
  for (const rs of WORLD_ROPE_SPOTS) {
    assert.ok(isWalkableWorld(rs.x, rs.z, rs.floor), `Rope spot ${rs.id} lower tile should be walkable`);
    assert.ok(isWalkableWorld(rs.toX, rs.toZ, rs.toFloor), `Rope spot ${rs.id} upper tile should be walkable`);
  }
  for (const ch of WORLD_TREASURE_CHESTS) {
    assert.ok(isWalkableWorld(ch.x, ch.z, ch.floor), `Treasure chest ${ch.id} should sit on a walkable tile`);
  }

  // Palace crypt stairs exist
  const stairs = getWorldStairs();
  assert.ok(stairs.some((s) => s.id === 'egypt_palace_crypt_down'));
  assert.ok(stairs.some((s) => s.id === 'wadi_tomb_escape_up'));

  // Secret passage toggles tile walkability cleanly and restores state
  const sp = WORLD_SECRET_PASSAGES[0];
  setSecretPassageState(sp.id, false);
  assert.equal(isWalkableWorld(sp.x, sp.z, sp.floor), false);
  setSecretPassageState(sp.id, true);
  assert.equal(isWalkableWorld(sp.x, sp.z, sp.floor), true);
  setSecretPassageState(sp.id, false);
});

test('Stage 3: 8 desert hunting grounds, 8 multi-floor caves (F-1..-3), stairs, traps, secret walls & chests', async () => {
  const { WORLD_LANDMARKS, WORLD_TRAPS } = await import('./worldGrid.ts');
  const hgs = WORLD_LANDMARKS.filter((l) => l.id.startsWith('hg_'));
  assert.ok(hgs.length >= 8, `Expected >= 8 desert hunting grounds, got ${hgs.length}`);
  const caves = WORLD_LANDMARKS.filter((l) =>
    [
      'ug_scarab_warren',
      'ug_scorpion_chasm',
      'ug_sunless_aquifer',
      'ug_treasury_labyrinth',
      'ug_obelisk_catacombs',
      'ug_sphinx_undervault',
      'ug_great_pyramid_crypts',
      'ug_osiris_tomb',
    ].includes(l.id)
  );
  assert.equal(caves.length, 8, 'Expected all 8 large desert cave landmarks');

  const stairs = getWorldStairs();
  const requiredEntries = [
    'scarab_warren_entry_down',
    'scorpion_chasm_entry_down',
    'sunless_aquifer_entry_down',
    'treasury_labyrinth_entry_down',
    'obelisk_catacombs_entry_down',
    'sphinx_undervault_entry_down',
    'great_pyramid_entry_down',
    'osiris_tomb_entry_down',
    'great_pyramid_f2_f3_down',
    'osiris_tomb_f2_f3_down',
  ];
  for (const sid of requiredEntries) {
    const st = stairs.find((s) => s.id === sid);
    assert.ok(st, `Missing stair portal ${sid}`);
    assert.ok(isWalkableWorld(st.toX, st.toZ, st.toFloor), `Landing of ${sid} must be walkable`);
  }

  assert.ok(WORLD_TRAPS.length >= 12, `Expected >= 12 traps across desert caves, got ${WORLD_TRAPS.length}`);
  for (const tr of WORLD_TRAPS) {
    assert.ok(isWalkableWorld(tr.x, tr.z, tr.floor), `Trap ${tr.id} at (${tr.x},${tr.z},F${tr.floor}) must sit on walkable tile`);
  }
  assert.ok(WORLD_SECRET_PASSAGES.length >= 5, 'Expected >= 5 secret passages across desert and caves');
  assert.ok(WORLD_TREASURE_CHESTS.length >= 10, 'Expected >= 10 treasure chests');
});

test('Stage 4: High-tier desert items, Lv.50–100 monsters, elites, Pharaoh boss, quest & valid loot tables', () => {
  const expectedMobs = [
    'desert_scarab',
    'sand_scorpion',
    'dune_nomad',
    'desert_jackal',
    'mummy_stalker',
    'anubis_guard',
    'sand_wraith',
    'sun_priestess',
    'obsidian_scarab_elite',
    'royal_mummy_elite',
    'sphinx_guardian_elite',
    'pharaoh_akhenor',
  ];
  const eliteOrBossIds = new Set([
    'obsidian_scarab_elite',
    'royal_mummy_elite',
    'sphinx_guardian_elite',
    'pharaoh_akhenor',
  ]);
  for (const id of expectedMobs) {
    const m = MONSTER_TEMPLATES[id];
    assert.ok(m, `Missing monster template ${id}`);
    assert.ok(m.level >= 50 && m.level <= 100, `${id} level should be 50–100, got ${m.level}`);
    assert.ok(m.lootTable.length >= 3, `${id} should have at least 3 loot entries`);
    for (const drop of m.lootTable) {
      const def = ITEMS[drop.itemId];
      assert.ok(def, `${id} loot item ${drop.itemId} must exist in ITEMS`);
      assert.ok(drop.chance > 0 && drop.chance <= 1, `${id} drop ${drop.itemId} chance out of bounds`);
      if (def.rarity === 'legendary') {
        assert.ok(drop.chance < 0.01, `${id} legendary drop ${drop.itemId} must be < 1%, got ${drop.chance * 100}%`);
      }
      if (def.category === 'potion') {
        assert.ok(drop.chance < 1, `${id} potion drop ${drop.itemId} must not be 100%`);
      } else if (eliteOrBossIds.has(id) && (def.rarity === 'rare' || def.rarity === 'epic')) {
        assert.ok(
          drop.chance >= 0.01 && drop.chance <= 0.05,
          `${id} rare/epic drop ${drop.itemId} must be 1%–5%, got ${drop.chance * 100}%`
        );
      }
    }
  }
  assert.equal(MONSTER_TEMPLATES.pharaoh_akhenor.isBoss, true);
  assert.equal(MONSTER_TEMPLATES.pharaoh_akhenor.level, 100);
  assert.ok(QUESTS.some((q) => q.id === 'pharaoh_sanctum_quest'), 'Missing Pharaoh boss quest');
});


