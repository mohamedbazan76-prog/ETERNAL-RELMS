import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertNoProtectedDocDeletion,
  buildCloudSaveFingerprint,
  evaluateCloudOverwriteGuard,
  isAccountProfileOverwriteSafe,
  mergeAccountCharacterIdsUnion,
  mergeSessionSaveSeq,
} from './cloudSyncGuard.ts';
import { createStarterCharacter } from './gameData.ts';
import {
  WORLD_MAX_X,
  WORLD_MAX_Z,
  WORLD_MIN_X,
  WORLD_MIN_Z,
} from './worldGrid.ts';

test('mergeSessionSaveSeq prevents server self_sync from downgrading Firestore saveSeq while blocking older tabs', () => {
  const char = createStarterCharacter('test_seq_1', 'TestSeq', 'knight');
  char.level = 58;
  char.xp = 240000;
  char.saveSeq = 6; // Confirmed by Firestore

  // Simulated stale self_sync echo from server carrying seq=5
  const serverSelfSync = { ...char, gold: 4500, saveSeq: 5 };
  const merged = mergeSessionSaveSeq(serverSelfSync, 6);
  assert.equal(merged.saveSeq, 6);
  assert.equal(merged.gold, 4500);

  // Next auto-save advances seq 6 -> 7 and passes overwrite guard
  const nextSave = { ...merged, saveSeq: (merged.saveSeq || 0) + 1 };
  const allowedRes = evaluateCloudOverwriteGuard({
    existing: { level: 58, xp: 240000, saveSeq: 6 },
    incoming: nextSave,
    confirmedSeq: 6,
  });
  assert.equal(allowedRes.allowed, true);

  // Genuine stale snapshot from an older tab (saveSeq=4) is still rejected
  const staleTab = { ...char, saveSeq: 4 };
  const blockedRes = evaluateCloudOverwriteGuard({
    existing: { level: 58, xp: 240000, saveSeq: 6 },
    incoming: staleTab,
    confirmedSeq: 6,
  });
  assert.equal(blockedRes.allowed, false);
});

test('buildCloudSaveFingerprint skips no-op saves while detecting meaningful state changes', () => {
  const base = createStarterCharacter('test_fp_1', 'TestFp', 'paladin');
  const cloneWithNewSeq = { ...base, saveSeq: (base.saveSeq || 0) + 5 };
  assert.equal(buildCloudSaveFingerprint(base), buildCloudSaveFingerprint(cloneWithNewSeq));

  const movedEgypt = { ...base, posX: 24, posZ: -520, zone: 'egypt' as const };
  assert.notEqual(buildCloudSaveFingerprint(base), buildCloudSaveFingerprint(movedEgypt));

  const goldChanged = { ...base, gold: base.gold + 50 };
  assert.notEqual(buildCloudSaveFingerprint(base), buildCloudSaveFingerprint(goldChanged));

  const floorChanged = { ...base, floor: -2 as const };
  assert.notEqual(buildCloudSaveFingerprint(base), buildCloudSaveFingerprint(floorChanged));

  const questChanged = {
    ...base,
    quests: {
      ...base.quests,
      egypt_pharaoh: {
        status: 'in_progress' as const,
        kills: 0,
        claimed: false,
        stepIndex: 1,
        stepProgress: 2,
      },
    },
  };
  assert.notEqual(buildCloudSaveFingerprint(base), buildCloudSaveFingerprint(questChanged));
});

test('world bounds allow saving positions across North Egypt and East Darkwood without truncation', () => {
  assert.ok(WORLD_MIN_Z <= -550, `Expected WORLD_MIN_Z (${WORLD_MIN_Z}) to cover Egypt at z=-550`);
  assert.ok(WORLD_MAX_X >= 520, `Expected WORLD_MAX_X (${WORLD_MAX_X}) to cover Darkwood at x=+520`);
  assert.ok(WORLD_MIN_X < -100, `Expected WORLD_MIN_X (${WORLD_MIN_X}) < -100`);
  assert.ok(WORLD_MAX_Z >= 100, `Expected WORLD_MAX_Z (${WORLD_MAX_Z}) >= 100`);
});

test('account preservation guards never drop existing characterIds, block UID mismatch, and forbid protected deletion', () => {
  const unioned = mergeAccountCharacterIdsUnion(
    ['ch_mx1l2c7k_4db0de', 'MldX8WXNCce0FdrqvrCf6HINrkd2'],
    ['ch_new_hero_1', 'guest_skip_me', 'ch_mx1l2c7k_4db0de']
  );
  assert.deepEqual(unioned, [
    'ch_mx1l2c7k_4db0de',
    'MldX8WXNCce0FdrqvrCf6HINrkd2',
    'ch_new_hero_1',
  ]);

  const emptyIncoming = mergeAccountCharacterIdsUnion(['ch_existing_1'], []);
  assert.deepEqual(emptyIncoming, ['ch_existing_1']);

  assert.equal(
    isAccountProfileOverwriteSafe({
      existing: { uid: 'u_1', characterIds: ['ch_a', 'ch_b'] },
      incoming: { uid: 'u_1', characterIds: ['ch_a'] },
    }).allowed,
    false
  );

  assert.equal(
    isAccountProfileOverwriteSafe({
      existing: { uid: 'u_1', characterIds: ['ch_a'] },
      incoming: { uid: 'u_2', characterIds: ['ch_a'] },
    }).allowed,
    false
  );

  assert.equal(
    isAccountProfileOverwriteSafe({
      existing: { uid: 'u_1', characterIds: ['ch_a'] },
      incoming: { uid: 'u_1', characterIds: ['ch_a', 'ch_b'] },
    }).allowed,
    true
  );

  assert.throws(() => assertNoProtectedDocDeletion('characters/ch_123'));
  assert.throws(() => assertNoProtectedDocDeletion('/accounts/uid_123'));
  assert.doesNotThrow(() => assertNoProtectedDocDeletion('guilds/g1/members/u1'));
});

