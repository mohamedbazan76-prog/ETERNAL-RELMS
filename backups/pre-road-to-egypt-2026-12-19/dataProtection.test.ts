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
  // Full world grid covers Eldoria, Port Solis, Aetherport, Darkwood AND North Desert / Egypt
  assert.equal(GRID_WIDTH, 337);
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
