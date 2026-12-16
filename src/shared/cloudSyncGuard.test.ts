import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canLinkCharacterByEmail,
  evaluateCloudOverwriteGuard,
  isCandidateNewerThanLocal,
  sanitizeEmailDocId,
} from './cloudSyncGuard.ts';
import { createStarterCharacter } from './gameData.ts';

test('email character linking is strictly blocked when emailVerified is not true', () => {
  const email = 'mohamedbazan76@gmail.com';
  const emailDocId = sanitizeEmailDocId(email);
  assert.equal(emailDocId, 'mohamedbazan76_gmail_com');

  // Unverified email (false / undefined / null) MUST NOT match ownerUid email or email doc ID
  for (const flag of [false, undefined, null] as const) {
    assert.equal(
      canLinkCharacterByEmail({
        docId: emailDocId,
        ownerUidField: email,
        email,
        emailVerified: flag,
      }),
      false,
      `Unverified email (${String(flag)}) must be rejected for email owner/docId linking`
    );

    assert.equal(
      canLinkCharacterByEmail({
        docId: 'ch_custom_1',
        ownerUidField: email,
        email,
        emailVerified: flag,
      }),
      false
    );
  }

  // Verified email matches case-insensitively on ownerUid or email docId, and rejects unrelated accounts
  assert.equal(
    canLinkCharacterByEmail({
      docId: emailDocId,
      ownerUidField: 'MohamedBazan76@gmail.com',
      email,
      emailVerified: true,
    }),
    true
  );
  assert.equal(
    canLinkCharacterByEmail({
      docId: emailDocId,
      ownerUidField: 'legacy_other',
      email,
      emailVerified: true,
    }),
    true
  );
  assert.equal(
    canLinkCharacterByEmail({
      docId: 'other_user_gmail_com',
      ownerUidField: 'other_user@gmail.com',
      email,
      emailVerified: true,
    }),
    false
  );
});

test('cloud sync reconciliation enforces monotonic saveSeq and rejects older data even with higher XP', () => {
  const local = createStarterCharacter('ch_hero_1', 'BAZANVAN', 'paladin');
  local.level = 59;
  local.xp = 179_000; // e.g., XP after a death penalty
  local.saveSeq = 1080;

  // Older cloud snapshot (saveSeq 1076) still has pre-death XP (183,830) — MUST NOT overwrite newer saveSeq 1080!
  const stalePreDeathCloud = createStarterCharacter('ch_hero_1', 'BAZANVAN', 'paladin');
  stalePreDeathCloud.level = 60;
  stalePreDeathCloud.xp = 183_830;
  stalePreDeathCloud.saveSeq = 1076;

  assert.equal(
    isCandidateNewerThanLocal(stalePreDeathCloud, local),
    false,
    'Older saveSeq=1076 MUST NOT overwrite newer saveSeq=1080 even if stale snapshot has higher XP'
  );

  // Equal saveSeq is never treated as newer
  const sameSeq = { ...local, xp: local.xp + 500, saveSeq: 1080 };
  assert.equal(isCandidateNewerThanLocal(sameSeq, local), false);

  // Uninitialized saveSeq=0 cannot overwrite sequenced saveSeq>0
  const zeroSeq = { ...local, xp: 999_999, saveSeq: 0 };
  assert.equal(isCandidateNewerThanLocal(zeroSeq, local), false);

  // Strictly higher saveSeq IS accepted
  const newerCloud = { ...local, xp: 181_500, saveSeq: 1081 };
  assert.equal(isCandidateNewerThanLocal(newerCloud, local), true);
});

test('Firestore overwrite guard blocks older saveSeq, seq=0 overwrites, Lv.1 resets, and vault regressions', () => {
  const existingCloudDoc = {
    name: 'BAZANVAN',
    level: 60,
    xp: 183_830,
    bankGold: 57_247,
    blessings: 5,
    depot: [{ uid: 'dp-1', itemId: 'dragon_armor', qty: 1 }],
    saveSeq: 1076,
  };

  // 1. Stale saveSeq < existing saveSeq must be blocked
  const staleIncoming = createStarterCharacter('ch_hero_1', 'BAZANVAN', 'paladin');
  staleIncoming.level = 60;
  staleIncoming.xp = 185_000;
  staleIncoming.bankGold = 57_247;
  staleIncoming.blessings = 5;
  staleIncoming.saveSeq = 1070;
  assert.equal(
    evaluateCloudOverwriteGuard({ existing: existingCloudDoc, incoming: staleIncoming, confirmedSeq: 1076 }).allowed,
    false
  );

  // 2. Uninitialized saveSeq=0 must be blocked even for authoritative callers
  const uninitializedIncoming = { ...staleIncoming, saveSeq: 0 };
  assert.equal(
    evaluateCloudOverwriteGuard({ existing: existingCloudDoc, incoming: uninitializedIncoming, confirmedSeq: 1076 }).allowed,
    false
  );

  // 3. Lower than client-confirmed saveSeq must be blocked
  const belowConfirmed = { ...staleIncoming, saveSeq: 1078 };
  assert.equal(
    evaluateCloudOverwriteGuard({ existing: existingCloudDoc, incoming: belowConfirmed, confirmedSeq: 1082 }).allowed,
    false
  );

  // 4. Accidental Lv.1 / 0 XP reset must be blocked
  const lv1Reset = createStarterCharacter('ch_hero_1', 'BAZANVAN', 'paladin');
  lv1Reset.saveSeq = 1080;
  assert.equal(
    evaluateCloudOverwriteGuard({ existing: existingCloudDoc, incoming: lv1Reset, confirmedSeq: 1076 }).allowed,
    false
  );

  // 5. Newer saveSeq with complete state is allowed
  const validAdvance = createStarterCharacter('ch_hero_1', 'BAZANVAN', 'paladin');
  validAdvance.level = 60;
  validAdvance.xp = 184_500;
  validAdvance.bankGold = 57_247;
  validAdvance.blessings = 5;
  validAdvance.depot = [{ uid: 'dp-1', itemId: 'dragon_armor', qty: 1 }];
  validAdvance.saveSeq = 1077;
  assert.equal(
    evaluateCloudOverwriteGuard({ existing: existingCloudDoc, incoming: validAdvance, confirmedSeq: 1076 }).allowed,
    true
  );
});
