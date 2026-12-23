import test from 'node:test';
import assert from 'node:assert/strict';
import {
  type FloorId,
  GRID_MIN_TX,
  GRID_MAX_TX,
  GRID_MIN_TZ,
  GRID_MAX_TZ,
  WORLD_SECRET_PASSAGES,
  WORLD_TREASURE_CHESTS,
  getGridCells,
  getTileAtGrid,
  getWorldStairs,
  isWalkableWorld,
  setSecretPassageState,
  tileToWorldCenter,
} from './worldGrid';
import { ITEMS } from './gameData';

function bfsReachableFrom(floor: FloorId, startTx: number, startTz: number): Set<string> {
  const visited = new Set<string>();
  const queue: [number, number][] = [[startTx, startTz]];
  visited.add(`${startTx},${startTz}`);
  let head = 0;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  while (head < queue.length) {
    const [tx, tz] = queue[head++];
    for (const [dx, dz] of dirs) {
      const ntx = tx + dx;
      const ntz = tz + dz;
      if (ntx < GRID_MIN_TX || ntx > GRID_MAX_TX || ntz < GRID_MIN_TZ || ntz > GRID_MAX_TZ) continue;
      const key = `${ntx},${ntz}`;
      if (visited.has(key)) continue;
      const wc = tileToWorldCenter(ntx, ntz);
      if (!isWalkableWorld(wc.x, wc.z, floor)) continue;
      visited.add(key);
      queue.push([ntx, ntz]);
    }
  }
  return visited;
}

function reachableFromAnyStair(floor: FloorId): Set<string> {
  const all = new Set<string>();
  const stairs = getWorldStairs(floor);
  for (const s of stairs) {
    const tx = Math.floor(s.fromX / 2);
    const tz = Math.floor(s.fromZ / 2);
    const key = `${tx},${tz}`;
    if (all.has(key)) continue;
    const wc = tileToWorldCenter(tx, tz);
    if (!isWalkableWorld(wc.x, wc.z, floor)) continue;
    const comp = bfsReachableFrom(floor, tx, tz);
    for (const k of comp) all.add(k);
  }
  return all;
}

const EXPANSION_PROBES: { label: string; floor: FloorId; tx: number; tz: number }[] = [
  // 1. Goblin & Troll Tunnels
  { label: 'Goblin Miner Loop (F-1)', floor: -1, tx: 44, tz: -6 },
  { label: 'Goblin Cart Tunnel (F-1)', floor: -1, tx: 22, tz: -21 },
  { label: 'Goblin Stash Room (F-1)', floor: -1, tx: 43, tz: -17 },
  { label: 'Troll Elder Hall (F-2)', floor: -2, tx: 4, tz: -17 },
  { label: 'Troll Bone Pit (F-2)', floor: -2, tx: 45, tz: -10 },

  // 2. Orc Underground Fortress
  { label: 'Orc Iron Forge (F-1)', floor: -1, tx: -20, tz: -36 },
  { label: 'Orc War Barracks (F-1)', floor: -1, tx: 20, tz: -36 },
  { label: 'Orc North Gatehouse (F-1)', floor: -1, tx: 0, tz: -50 },
  { label: 'Orc Siege Gallery (F-2)', floor: -2, tx: 10, tz: -52 },
  { label: 'Orc Grand War Arena (F-3)', floor: -3, tx: 0, tz: -50 },

  // 3. Venomfang Spider Caves
  { label: 'Spider Egg-Sac Grotto (F-1)', floor: -1, tx: 57, tz: -39 },
  { label: 'Silk Weaver Loop (F-2)', floor: -2, tx: 58, tz: -34 },
  { label: 'Brood Queen Outer Hive (F-3)', floor: -3, tx: 58, tz: -34 },

  // 4. Minotaur Labyrinth
  { label: 'Minotaur East Maze (F-1)', floor: -1, tx: 56, tz: 15 },
  { label: 'Minotaur War-Maze (F-2)', floor: -2, tx: 58, tz: 12 },
  { label: 'Minotaur Grand Colonnade (F-3)', floor: -3, tx: 57, tz: 17 },

  // 5. Undead Crypts & Vampire Tombs
  { label: 'West Bone Ossuary (F-1)', floor: -1, tx: -58, tz: 0 },
  { label: 'Sunken Bone Gallery (F-2)', floor: -2, tx: -58, tz: 15 },
  { label: 'Vampire Blood-Hall (F-3)', floor: -3, tx: -58, tz: 39 },

  // 6. Dragon Lairs
  { label: 'Ember Caldera Wing (F-1)', floor: -1, tx: 13, tz: 52 },
  { label: 'Magma Wyrm Loop (F-2)', floor: -2, tx: 14, tz: 52 },
  { label: 'Elder Dragon Grand Sanctum (F-3)', floor: -3, tx: 13, tz: 52 },

  // 7. Ancient Magical Ruins
  { label: 'West Crystal Library (F-1)', floor: -1, tx: -58, tz: -35 },
  { label: 'North Rune Rotunda (F-1)', floor: -1, tx: -34, tz: -50 },
  { label: 'Astral Observatory Hall (F-2)', floor: -2, tx: -58, tz: -40 },

  // 8. Deep Demon Caves
  { label: 'Brimstone Fissure Gallery (F-1)', floor: -1, tx: 60, tz: 34 },
  { label: 'Hellfire War Loop (F-2)', floor: -2, tx: 61, tz: 34 },
  { label: 'Abyssal Demon War-Hall (F-3)', floor: -3, tx: 61, tz: 34 },

  // 9. Coastal Sea Caves
  { label: 'East Coral Grotto (F-1)', floor: -1, tx: 148, tz: -24 },
  { label: 'East Smuggler Cove (F-1)', floor: -1, tx: 148, tz: 10 },
  { label: 'Sunken Reef Cathedral (F-2)', floor: -2, tx: 156, tz: 14 },

  // 10. Older Egypt Side Tombs
  { label: 'Wadi Tomb Side Gallery (F-1)', floor: -1, tx: 110, tz: -133 },
  { label: 'Mirage Outer Alcove (F-1)', floor: -1, tx: 20, tz: -165 },
  { label: "Viper's Deep Nest (F-1)", floor: -1, tx: 62, tz: -72 },
  { label: 'Smuggler Back Vault (F-1)', floor: -1, tx: -46, tz: -162 },

  // 11. Sunken Scarab Warren
  { label: 'Scarab Brood Gallery (F-1)', floor: -1, tx: 110, tz: -92 },
  { label: 'Scarab Queen Boss Hall (F-2)', floor: -2, tx: 114, tz: -98 },

  // 12. Scorpion Chasm
  { label: 'Scorpion Venom Gallery (F-1)', floor: -1, tx: 215, tz: -92 },
  { label: 'Scorpion Abyss Hall (F-2)', floor: -2, tx: 218, tz: -92 },

  // 13. Sunless Aquifer
  { label: 'Aquifer West Canal (F-1)', floor: -1, tx: -35, tz: -135 },
  { label: 'Flooded Cistern Ruins (F-2)', floor: -2, tx: -36, tz: -135 },

  // 14. Buried Treasury Labyrinth
  { label: 'Treasury Pillared Vault (F-1)', floor: -1, tx: 228, tz: -132 },
  { label: 'Treasury Golden Maze (F-2)', floor: -2, tx: 228, tz: -132 },
  { label: 'Treasury Boss Sanctum (F-3)', floor: -3, tx: 228, tz: -132 },

  // 15. Obelisk Catacombs
  { label: 'Hieroglyph Obelisk Hall (F-1)', floor: -1, tx: 108, tz: -170 },
  { label: 'Sarcophagus Catacomb Gallery (F-2)', floor: -2, tx: 111, tz: -170 },
  { label: 'Obelisk High Sanctum (F-3)', floor: -3, tx: 108, tz: -170 },

  // 16. Sphinx Undervault
  { label: 'Sphinx Riddle Hall (F-1)', floor: -1, tx: 142, tz: -187 },
  { label: 'Sphinx Guardian Wing (F-2)', floor: -2, tx: 142, tz: -187 },

  // 17. Great Pyramid Crypts
  { label: 'Pyramid Sun Gallery (F-1)', floor: -1, tx: 214, tz: -234 },
  { label: 'Grand Embalming Hall (F-2)', floor: -2, tx: 215, tz: -231 },
  { label: 'Pharaoh Grand Colonnade (F-3)', floor: -3, tx: 215, tz: -246 },

  // 18. Forgotten Tomb of Osiris
  { label: 'Osiris Judgment Hall (F-1)', floor: -1, tx: -48, tz: -232 },
  { label: 'Osiris Eternal Gallery (F-2)', floor: -2, tx: -50, tz: -232 },
  { label: 'Osiris Grand Sanctum (F-3)', floor: -3, tx: -49, tz: -241 },
];

const NEW_CHEST_IDS = [
  'goblin_stash_chest',
  'troll_elder_chest',
  'orc_war_vault_chest',
  'spider_egg_grotto_chest',
  'minotaur_colonnade_chest',
  'vampire_blood_hall_chest',
  'dragon_sanctum_chest',
  'astral_observatory_chest',
  'coastal_reef_cathedral_chest',
  'scarab_queen_hall_chest',
  'pyramid_colonnade_chest',
  'osiris_grand_hall_chest',
];

test('All 18 cave expansion networks on floors -1..-3 are reachable from existing stairs', () => {
  const reachMap: Record<FloorId, Set<string>> = {
    0: new Set(),
    [-1]: reachableFromAnyStair(-1),
    [-2]: reachableFromAnyStair(-2),
    [-3]: reachableFromAnyStair(-3),
    [-4]: new Set(),
    [-5]: new Set(),
  };

  for (const probe of EXPANSION_PROBES) {
    const wc = tileToWorldCenter(probe.tx, probe.tz);
    assert.ok(
      isWalkableWorld(wc.x, wc.z, probe.floor),
      `${probe.label} probe (${probe.tx},${probe.tz}) on F${probe.floor} should be walkable`
    );
    assert.ok(
      reachMap[probe.floor].has(`${probe.tx},${probe.tz}`),
      `${probe.label} (${probe.tx},${probe.tz}) on F${probe.floor} is NOT reachable from any stair!`
    );
  }
});

test('Secret Orc War-Vault passage toggles cleanly and opens reachability to vault chest', () => {
  const passage = WORLD_SECRET_PASSAGES.find((p) => p.id === 'secret_orc_war_vault');
  assert.ok(passage, 'secret_orc_war_vault passage should exist');

  setSecretPassageState('secret_orc_war_vault', false);
  const closedTile = getTileAtGrid(passage.tx - GRID_MIN_TX, passage.tz - GRID_MIN_TZ, passage.floor);
  assert.equal(closedTile.walkable, false, 'secret wall should block when closed');

  setSecretPassageState('secret_orc_war_vault', true);
  try {
    const openTile = getTileAtGrid(passage.tx - GRID_MIN_TX, passage.tz - GRID_MIN_TZ, passage.floor);
    assert.equal(openTile.walkable, true, 'secret wall should be walkable when open');
    const reach = reachableFromAnyStair(-3);
    assert.ok(reach.has('18,-50'), 'Orc War-Vault chest tile (18,-50) should be reachable once secret wall opens');
  } finally {
    setSecretPassageState('secret_orc_war_vault', false);
  }
});

test('All 12 new hidden chests stand on walkable tiles with valid item IDs', () => {
  const chests = WORLD_TREASURE_CHESTS.filter((c) => NEW_CHEST_IDS.includes(c.id));
  assert.equal(chests.length, NEW_CHEST_IDS.length);

  for (const ch of chests) {
    assert.ok(
      isWalkableWorld(ch.x, ch.z, ch.floor),
      `chest ${ch.id} at (${ch.x},${ch.z}) F${ch.floor} is not walkable`
    );
    assert.ok(ch.gold > 0 && ch.gold <= 12000, `chest ${ch.id} gold out of moderate range: ${ch.gold}`);
    for (const item of ch.items) {
      assert.ok(ITEMS[item.itemId], `chest ${ch.id} references unknown item: ${item.itemId}`);
      assert.ok(item.qty >= 1, `chest ${ch.id} item qty must be >= 1`);
    }
  }
});

test('Underground floors carry substantial walkable area across floors -1 to -3', () => {
  let totalWalkable = 0;
  for (const f of [-1, -2, -3] as FloorId[]) {
    const cells = getGridCells(f);
    let walkable = 0;
    for (const c of cells) {
      if (c.walkable) walkable++;
    }
    totalWalkable += walkable;
    assert.ok(walkable > 1500, `floor ${f} expected rich walkable area, got ${walkable}`);
  }
  assert.ok(totalWalkable > 12000, `expected expanded underground total > 12k walkable tiles, got ${totalWalkable}`);
});
