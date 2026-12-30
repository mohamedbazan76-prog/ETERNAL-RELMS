import assert from 'node:assert/strict';
import test from 'node:test';
import { createStarterCharacter } from './gameData.ts';
import { mergeCharacterRecordsPreservingProgress } from './accountMerge.ts';

test('mergeCharacterRecordsPreservingProgress keeps highest stats, skills, gold, bank, quests, equipment, and deduplicates inventory/depot', () => {
  const older = createStarterCharacter('acc_old', 'BazHero', 'paladin');
  older.id = 'ch_baz_1';
  older.level = 80;
  older.xp = 310_000;
  older.gold = 22_500;
  older.bankGold = 128_654;
  older.blessings = 2;
  older.saveSeq = 2600;
  older.skills.magic = { level: 18, progress: 65 };
  older.skills.distance = { level: 88, progress: 12 };
  older.equipment.amulet = 'amulet_of_safeguard';
  older.equipment.ring = 'time_ring';
  older.backpack = [
    { uid: 'u_shared', itemId: 'health_potion', qty: 4 },
    { uid: 'u_old_only', itemId: 'golden_legs', qty: 1 },
  ];
  older.depot = [
    { uid: 'd_1', itemId: 'royal_helmet', qty: 1 },
    { uid: 'd_2', itemId: 'dragon_scale_mail', qty: 1 },
  ];
  older.quests = {
    q_goblin_raids: { kills: 15, claimed: true, status: 'completed', stepIndex: 2, stepProgress: 15 },
    q_desert_relic: { kills: 4, claimed: false, status: 'in_progress', stepIndex: 1, stepProgress: 4 },
  };

  const incoming = createStarterCharacter('acc_new', 'BazHero', 'paladin');
  incoming.id = 'ch_baz_1';
  incoming.level = 83;
  incoming.xp = 344_236;
  incoming.gold = 15_628; // slightly lower pocket gold than older snapshot
  incoming.bankGold = 120_000; // slightly lower bank than older snapshot
  incoming.blessings = 1;
  incoming.saveSeq = 2722;
  incoming.skills.magic = { level: 17, progress: 90 }; // slightly lower than older snapshot
  incoming.skills.distance = { level: 91, progress: 40 };
  incoming.equipment.amulet = '';
  incoming.equipment.weapon = 'arbalest';
  incoming.backpack = [
    { uid: 'u_shared', itemId: 'health_potion', qty: 9 },
    { uid: 'u_new_only', itemId: 'mana_potion', qty: 15 },
  ];
  incoming.depot = [
    { uid: 'd_1', itemId: 'royal_helmet', qty: 1 },
    { uid: 'd_3', itemId: 'mastermind_shield', qty: 1 },
  ];
  incoming.quests = {
    q_goblin_raids: { kills: 10, claimed: false, status: 'in_progress', stepIndex: 1, stepProgress: 10 },
    q_desert_relic: { kills: 9, claimed: false, status: 'in_progress', stepIndex: 2, stepProgress: 9 },
  };

  const merged = mergeCharacterRecordsPreservingProgress(older, incoming, 'acc_canonical_google');

  assert.equal(merged.id, 'ch_baz_1');
  assert.equal(merged.ownerUid, 'acc_canonical_google');
  assert.equal(merged.saveSeq, 2722);
  assert.equal(merged.level, 83);
  assert.equal(merged.xp, 344_236);
  // Higher gold/bank/blessings preserved from older snapshot
  assert.equal(merged.gold, 22_500);
  assert.equal(merged.bankGold, 128_654);
  assert.equal(merged.blessings, 2);

  // Per-skill max preserved across both snapshots
  assert.equal(merged.skills.magic.level, 18);
  assert.equal(merged.skills.magic.progress, 65);
  assert.equal(merged.skills.distance.level, 91);
  assert.equal(merged.skills.distance.progress, 40);

  // Equipment preserves older non-empty slots while taking newer upgrades
  assert.equal(merged.equipment.amulet, 'amulet_of_safeguard');
  assert.equal(merged.equipment.ring, 'time_ring');
  assert.equal(merged.equipment.weapon, 'arbalest');

  // Backpack & depot union without duplicating shared UIDs
  assert.equal(merged.backpack.length, 3);
  assert.equal(merged.backpack.find((s) => s.uid === 'u_shared')?.qty, 9);
  assert.ok(merged.backpack.some((s) => s.uid === 'u_old_only' && s.itemId === 'golden_legs'));
  assert.ok(merged.backpack.some((s) => s.uid === 'u_new_only' && s.itemId === 'mana_potion'));

  assert.equal(merged.depot.length, 3);
  assert.ok(merged.depot.some((s) => s.uid === 'd_1'));
  assert.ok(merged.depot.some((s) => s.uid === 'd_2'));
  assert.ok(merged.depot.some((s) => s.uid === 'd_3'));

  // Quests preserve completed & higher step progress
  assert.equal(merged.quests?.q_goblin_raids?.status, 'completed');
  assert.equal(merged.quests?.q_goblin_raids?.claimed, true);
  assert.equal(merged.quests?.q_goblin_raids?.kills, 15);
  assert.equal(merged.quests?.q_desert_relic?.stepIndex, 2);
  assert.equal(merged.quests?.q_desert_relic?.kills, 9);
});
