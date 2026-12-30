import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ITEMS,
  MONSTER_TEMPLATES,
  QUESTS,
  createStarterCharacter,
  getZoneAt,
  migrateLegacyEquipment,
  migrateLegacyRunes,
} from './gameData.ts';
import {
  GRID_HEIGHT,
  GRID_WIDTH,
  WORLD_LANDMARKS,
  WORLD_NPCS,
  WORLD_SECRET_PASSAGES,
  WORLD_TREASURE_CHESTS,
  getWorldStairs,
  isInCitySafeZone,
  isWalkableWorld,
} from './worldGrid.ts';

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

test('Egypt expansion adds 10 walkable safe-zone NPCs, 3 quests, 3 vaults, and keeps world proportions intact', () => {
  // Full world grid covers Eldoria, Port Solis, Aetherport, Darkwood, North Desert / Egypt (337+) AND additive eastern expansions
  assert.ok(GRID_WIDTH >= 337, `Expected GRID_WIDTH >= 337 (got ${GRID_WIDTH})`);
  assert.equal(GRID_HEIGHT, 336);

  // 10 new citizen NPCs stand on walkable tiles inside Egypt safe zone
  const nileNpcs = WORLD_NPCS.filter((n) => n.id.startsWith('npc-nile-'));
  assert.equal(nileNpcs.length, 10, 'Expected 10 new Egypt citizen NPCs');
  for (const npc of nileNpcs) {
    assert.ok(isWalkableWorld(npc.x, npc.z, npc.floor), `NPC ${npc.id} must stand on a walkable tile`);
    assert.equal(getZoneAt(npc.x, npc.z, npc.floor), 'egypt', `NPC ${npc.id} must be inside Egypt zone`);
    assert.equal(isInCitySafeZone(npc.x, npc.z, npc.floor), true, `NPC ${npc.id} must stay inside safe zone`);
  }

  // Original 9 Egypt NPCs and old cities remain untouched
  assert.equal(WORLD_NPCS.filter((n) => n.id.startsWith('npc-egypt-')).length, 9);
  assert.equal(getZoneAt(0, 0, 0), 'eldoria');
  assert.equal(getZoneAt(170, 0, 0), 'port_solis');
  assert.equal(getZoneAt(400, 0, 0), 'aetherport');

  // 3 new quests exist with valid NPCs, target monsters, and reward items
  const newQuestIds = ['isis_nile_blessing', 'scribes_lost_scrolls', 'anubis_coliseum_trials'];
  for (const qid of newQuestIds) {
    const q = QUESTS.find((item) => item.id === qid);
    assert.ok(q, `Missing new Egypt quest ${qid}`);
    assert.ok(WORLD_NPCS.some((n) => n.id === q.giverNpcId), `Quest ${qid} giver NPC missing`);
    assert.ok(WORLD_NPCS.some((n) => n.id === q.turnInNpcId), `Quest ${qid} turn-in NPC missing`);
    assert.ok(MONSTER_TEMPLATES[q.targetTemplateId], `Quest ${qid} target monster missing`);
    assert.ok(ITEMS[q.rewardItemId], `Quest ${qid} reward item missing`);
  }

  // 3 new hidden treasure vaults (stairs, secret passages, chests, landmarks)
  const stairs = getWorldStairs();
  for (const stairId of ['anubis_temple_crypt_down', 'library_archive_stairs_down', 'coliseum_vault_stairs_down']) {
    const st = stairs.find((s) => s.id === stairId);
    assert.ok(st, `Missing vault stair ${stairId}`);
    assert.ok(isWalkableWorld(st.toX, st.toZ, st.toFloor), `Landing for ${stairId} must be walkable`);
  }
  for (const spId of ['secret_anubis_vault', 'secret_library_archive', 'secret_coliseum_vault']) {
    const sp = WORLD_SECRET_PASSAGES.find((s) => s.id === spId);
    assert.ok(sp, `Missing secret passage ${spId}`);
  }
  for (const chId of ['anubis_vault_chest', 'library_archive_chest', 'coliseum_vault_chest']) {
    const ch = WORLD_TREASURE_CHESTS.find((c) => c.id === chId);
    assert.ok(ch, `Missing vault chest ${chId}`);
    assert.ok(isWalkableWorld(ch.x, ch.z, ch.floor), `Vault chest ${chId} must be on a walkable tile`);
    for (const item of ch.items) {
      assert.ok(ITEMS[item.itemId], `Vault chest ${chId} item ${item.itemId} must exist in ITEMS`);
    }
  }
  for (const lmId of ['egypt_anubis_temple', 'egypt_isis_temple', 'egypt_library', 'egypt_garden', 'egypt_guild_hall', 'egypt_coliseum', 'egypt_lighthouse']) {
    assert.ok(WORLD_LANDMARKS.some((l) => l.id === lmId), `Missing landmark ${lmId}`);
  }
});

test('Road to Egypt adds 8 approved Lv.45-60 monsters + mini-boss, safe Rest Oasis, 2 Nomad NPCs, 2 side caves & 4 chests', () => {
  const expected: Record<string, { name: string; level: number; hp: number; xp: number; boss?: boolean }> = {
    sunback_hyena: { name: 'Sunback Hyena', level: 45, hp: 480, xp: 560 },
    dustshell_scarab: { name: 'Dustshell Scarab', level: 47, hp: 540, xp: 640 },
    sandviper_stalker: { name: 'Sandviper Stalker', level: 49, hp: 610, xp: 730 },
    canyon_brigand: { name: 'Canyon Brigand', level: 52, hp: 740, xp: 890 },
    sunfire_vulture: { name: 'Sunfire Vulture', level: 54, hp: 820, xp: 1020 },
    mirage_nomad_marauder: { name: 'Mirage Nomad Marauder', level: 57, hp: 1040, xp: 1260 },
    scorpion_carapace_ravager: { name: 'Scorpion Carapace Ravager', level: 60, hp: 1320, xp: 1580 },
    khepri_tar_crusher: { name: 'Khepri-Tar, Caravan Crusher', level: 58, hp: 2850, xp: 3400, boss: true },
  };
  for (const [id, spec] of Object.entries(expected)) {
    const m = MONSTER_TEMPLATES[id];
    assert.ok(m, `Missing road monster ${id}`);
    assert.equal(m.name, spec.name);
    assert.equal(m.level, spec.level);
    assert.equal(m.maxHp, spec.hp);
    assert.equal(m.xpReward, spec.xp);
    if (spec.boss) assert.equal(m.isBoss, true);
    for (const drop of m.lootTable) {
      const def = ITEMS[drop.itemId];
      assert.ok(def, `Missing loot item ${drop.itemId} on ${id}`);
      if (def.category === 'potion') {
        assert.ok(drop.chance < 1, `${id} potion drop must not be 100%`);
      } else if (spec.boss && (def.rarity === 'rare' || def.rarity === 'epic')) {
        assert.ok(drop.chance >= 0.01 && drop.chance <= 0.05, `${id} rare/epic drop must be 1%-5%`);
      }
      if (def.rarity === 'legendary') assert.ok(drop.chance < 0.01, `${id} legendary drop must be < 1%`);
    }
  }

  // Safe Rest Oasis + 2 walkable Nomad NPCs (Wadi Oasis stays non-safe)
  assert.equal(isInCitySafeZone(125, -241, 0), true);
  assert.equal(isInCitySafeZone(193, -269, 0), false);
  for (const nid of ['npc-road-healer', 'npc-road-trader']) {
    const npc = WORLD_NPCS.find((n) => n.id === nid);
    assert.ok(npc, `Missing nomad NPC ${nid}`);
    assert.ok(isWalkableWorld(npc.x, npc.z, npc.floor), `Nomad NPC ${nid} must stand on a walkable tile`);
    assert.equal(isInCitySafeZone(npc.x, npc.z, npc.floor), true, `Nomad NPC ${nid} must be inside Rest Oasis safe zone`);
  }

  // Side caves & caravan chests
  const stairs = getWorldStairs();
  for (const sid of ['road_cave_south_down', 'road_cave_north_down']) {
    const st = stairs.find((s) => s.id === sid);
    assert.ok(st, `Missing side cave stair ${sid}`);
    assert.ok(isWalkableWorld(st.toX, st.toZ, st.toFloor), `Side cave landing ${sid} must be walkable`);
  }
  for (const cid of ['caravan_south_chest', 'caravan_north_chest', 'road_cave_south_chest', 'road_cave_north_chest']) {
    const ch = WORLD_TREASURE_CHESTS.find((c) => c.id === cid);
    assert.ok(ch, `Missing road chest ${cid}`);
    assert.ok(isWalkableWorld(ch.x, ch.z, ch.floor), `Road chest ${cid} must sit on a walkable tile`);
  }
});
