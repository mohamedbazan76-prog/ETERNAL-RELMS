import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ITEMS, MONSTER_TEMPLATES } from './gameData';
import { type FloorId, isWalkableWorld } from './worldGrid';

const APPROVED_NEW_CAVE_MONSTER_IDS = [
  'soot_pick_goblin_sapper',
  'orc_siege_arbalest',
  'ironforge_orc_cleaver',
  'silk_spitter_recluse',
  'chitin_broodguard',
  'labyrinth_horn_lancer',
  'ossuary_acolyte',
  'cinder_scale_drake',
  'rune_etched_gargoyle',
  'mirror_pool_arcanist',
  'brimstone_pyromancer',
  'obsidian_dread_knight',
  'mirage_tomb_looter',
  'gilded_scarab_hatcher',
  'chasm_stalker_scorpion',
  'sunken_cistern_lurker',
  'vault_crossbow_construct',
  'hieroglyph_spellguard',
  'sun_king_honor_guard',
  'scales_bearer_judge',
];

test('all 20 approved new underground cave monsters exist with valid stats and loot tables', () => {
  for (const id of APPROVED_NEW_CAVE_MONSTER_IDS) {
    const m = MONSTER_TEMPLATES[id];
    assert.ok(m, `Missing monster template: ${id}`);
    assert.ok(m.level >= 9 && m.level <= 96, `${id} level out of expected range: ${m.level}`);
    assert.ok(m.maxHp > 200 && m.maxHp <= 8000, `${id} HP out of range: ${m.maxHp}`);
    assert.ok(m.attackMin > 0 && m.attackMax > m.attackMin, `${id} invalid attack range`);
    assert.ok(m.xpReward > 0, `${id} missing xpReward`);
    assert.ok(m.respawnMs >= 10000, `${id} respawn too fast`);
    assert.ok(m.lootTable.length >= 2, `${id} should have loot`);
    for (const drop of m.lootTable) {
      assert.ok(ITEMS[drop.itemId], `${id} references unknown loot item: ${drop.itemId}`);
      assert.ok(drop.chance > 0 && drop.chance <= 1, `${id} invalid drop chance`);
    }
  }
});

test('all cave expansion spawns in server.ts sit on walkable tiles and reference valid monsters', () => {
  const src = fs.readFileSync('server.ts', 'utf8');
  const start = src.indexOf('// Underground Cave Expansion Spawns (Part c');
  assert.ok(start > 0, 'Cave expansion spawns block missing in server.ts');
  const end = src.indexOf('];', start);
  assert.ok(end > start, 'Could not find end of SPAWN_DEFINITIONS');
  const block = src.slice(start, end);

  const re = /\{\s*templateId:\s*'([^']+)'\s*,\s*x:\s*(-?\d+)\s*,\s*z:\s*(-?\d+)\s*,\s*floor:\s*(-?\d+)\s*\}/g;
  const spawns: { templateId: string; x: number; z: number; floor: FloorId }[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(block)) !== null) {
    spawns.push({
      templateId: match[1],
      x: Number(match[2]),
      z: Number(match[3]),
      floor: Number(match[4]) as FloorId,
    });
  }

  assert.ok(spawns.length >= 100, `Expected generous cave expansion spawns, got ${spawns.length}`);

  const seenNew = new Set<string>();
  for (const sp of spawns) {
    assert.ok(MONSTER_TEMPLATES[sp.templateId], `Spawn references unknown monster: ${sp.templateId}`);
    assert.ok(
      sp.floor === -1 || sp.floor === -2 || sp.floor === -3,
      `Cave expansion spawn must be underground, got floor ${sp.floor}`
    );
    assert.ok(
      isWalkableWorld(sp.x, sp.z, sp.floor),
      `Cave spawn ${sp.templateId} at (${sp.x},${sp.z}) F${sp.floor} is NOT walkable!`
    );
    seenNew.add(sp.templateId);
  }

  for (const id of APPROVED_NEW_CAVE_MONSTER_IDS) {
    assert.ok(seenNew.has(id), `New approved monster ${id} has no spawn in server.ts!`);
  }
});
