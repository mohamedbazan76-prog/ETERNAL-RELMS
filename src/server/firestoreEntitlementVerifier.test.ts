import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

// Strictly isolate test data in a temp directory — NEVER touch real data/ files!
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'er-fs-prem-verify-'));
process.env.ER_DATA_DIR = tmpDir;

const {
  parseFirestorePremiumDocument,
  verifyAndSyncFirestoreEntitlementForAccount,
} = await import('./firestoreEntitlementVerifier.ts');
const { getPremiumRecord, getPremiumStatusSnapshot, loadExpansionState } = await import(
  './expansionStore.ts'
);

test.after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

function makeRestDoc(overrides: Record<string, unknown> = {}) {
  const now = Date.now();
  const base: Record<string, { stringValue?: string; booleanValue?: boolean; integerValue?: string }> = {
    accountId: { stringValue: 'uid_player_1' },
    firebaseUid: { stringValue: 'uid_player_1' },
    canonicalAccountId: { stringValue: 'acc_player_1' },
    active: { booleanValue: true },
    expiresAtMs: { integerValue: String(now + 30 * 86_400_000) },
    updatedAtMs: { integerValue: String(now) },
    activatedAtMs: { integerValue: String(now) },
    approvedAtMs: { integerValue: String(now) },
    approvedBy: { stringValue: 'mohamedbazan76@gmail.com' },
    grantedBy: { stringValue: 'mohamedbazan76@gmail.com' },
    renewalStatus: { stringValue: 'one_time' },
    orderId: { stringValue: 'ord_live_1' },
    syncVersion: { integerValue: '1' },
  };
  for (const [k, v] of Object.entries(overrides)) {
    base[k] = v as { stringValue?: string; booleanValue?: boolean; integerValue?: string };
  }
  return { fields: base };
}

function makeMockFetch(status: number, body: unknown): typeof fetch {
  return (async () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })) as typeof fetch;
}

const playerAccount = {
  id: 'acc_player_1',
  email: 'player1@example.com',
  googleUid: 'uid_player_1',
};

const verifyPlayer1 = async () => ({
  uid: 'uid_player_1',
  email: 'player1@example.com',
  emailVerified: true,
  name: 'Player One',
});

test('skips cleanly without granting when no Firebase ID token is supplied', async () => {
  loadExpansionState();
  const res = await verifyAndSyncFirestoreEntitlementForAccount({
    account: playerAccount,
    canonicalAccountId: 'acc_player_1',
    firebaseIdToken: '',
  });
  assert.equal(res.firestoreVerified, false);
  assert.equal(res.action, 'skipped_no_token');
  assert.equal(res.snapshot.active, false);
});

test('rejects invalid token without granting Premium', async () => {
  const res = await verifyAndSyncFirestoreEntitlementForAccount({
    account: playerAccount,
    canonicalAccountId: 'acc_player_1',
    firebaseIdToken: 'bad-token',
    deps: {
      verifyToken: async () => {
        throw new Error('Invalid signature');
      },
      fetchFn: makeMockFetch(200, makeRestDoc()),
      projectId: 'turnkey-ego-tflln',
      firestoreDatabaseId: 'test-db',
    },
  });
  assert.equal(res.firestoreVerified, false);
  assert.equal(res.action, 'invalid_token');
  assert.equal(res.snapshot.active, false);
});

test('rejects cross-account token/UID mismatch with ownership_mismatch', async () => {
  const res = await verifyAndSyncFirestoreEntitlementForAccount({
    account: playerAccount,
    canonicalAccountId: 'acc_player_1',
    firebaseIdToken: 'token-for-other-user',
    deps: {
      verifyToken: async () => ({
        uid: 'uid_attacker_99',
        email: 'attacker@example.com',
        emailVerified: true,
        name: 'Attacker',
      }),
      fetchFn: makeMockFetch(200, makeRestDoc()),
      projectId: 'turnkey-ego-tflln',
      firestoreDatabaseId: 'test-db',
    },
  });
  assert.equal(res.firestoreVerified, false);
  assert.equal(res.action, 'ownership_mismatch');
  assert.equal(res.httpStatus, 403);
  assert.equal(res.snapshot.active, false);
});

test('fails closed on Firestore HTTP 403 or network error', async () => {
  const r403 = await verifyAndSyncFirestoreEntitlementForAccount({
    account: playerAccount,
    canonicalAccountId: 'acc_player_1',
    firebaseIdToken: 'valid-token',
    deps: {
      verifyToken: verifyPlayer1,
      fetchFn: makeMockFetch(403, { error: 'PERMISSION_DENIED' }),
      projectId: 'turnkey-ego-tflln',
      firestoreDatabaseId: 'test-db',
    },
  });
  assert.equal(r403.firestoreVerified, false);
  assert.equal(r403.action, 'http_error');
  assert.equal(r403.snapshot.active, false);

  const rNet = await verifyAndSyncFirestoreEntitlementForAccount({
    account: playerAccount,
    canonicalAccountId: 'acc_player_1',
    firebaseIdToken: 'valid-token',
    deps: {
      verifyToken: verifyPlayer1,
      fetchFn: (async () => {
        throw new Error('network down');
      }) as typeof fetch,
      projectId: 'turnkey-ego-tflln',
      firestoreDatabaseId: 'test-db',
    },
  });
  assert.equal(rNet.firestoreVerified, false);
  assert.equal(rNet.action, 'network_error');
  assert.equal(rNet.snapshot.active, false);
});

test('activates Premium from verified active Firestore doc and is idempotent on repeat calls', async () => {
  loadExpansionState();
  const now = Date.now();
  const expiresAtMs = now + 30 * 86_400_000;
  const doc = makeRestDoc({
    expiresAtMs: { integerValue: String(expiresAtMs) },
    updatedAtMs: { integerValue: String(now) },
  });

  const first = await verifyAndSyncFirestoreEntitlementForAccount({
    account: playerAccount,
    canonicalAccountId: 'acc_player_1',
    firebaseIdToken: 'valid-token',
    nowMs: now,
    deps: {
      verifyToken: verifyPlayer1,
      fetchFn: makeMockFetch(200, doc),
      projectId: 'turnkey-ego-tflln',
      firestoreDatabaseId: 'test-db',
    },
  });
  assert.equal(first.firestoreVerified, true);
  assert.equal(first.changed, true);
  assert.equal(first.action, 'activated_from_firestore');
  assert.equal(first.snapshot.active, true);
  assert.equal(first.snapshot.expiresAtMs, expiresAtMs);

  // Repeat call must NOT double-extend
  const second = await verifyAndSyncFirestoreEntitlementForAccount({
    account: playerAccount,
    canonicalAccountId: 'acc_player_1',
    firebaseIdToken: 'valid-token',
    nowMs: now + 1000,
    deps: {
      verifyToken: verifyPlayer1,
      fetchFn: makeMockFetch(200, doc),
      projectId: 'turnkey-ego-tflln',
      firestoreDatabaseId: 'test-db',
    },
  });
  assert.equal(second.firestoreVerified, true);
  assert.equal(second.changed, false);
  assert.equal(second.action, 'already_up_to_date');
  assert.equal(second.snapshot.expiresAtMs, expiresAtMs);
});

test('revokes active local Premium when verified Firestore doc reports newer revocation', async () => {
  const now = Date.now() + 5000;
  const revokedDoc = makeRestDoc({
    active: { booleanValue: false },
    renewalStatus: { stringValue: 'revoked' },
    expiresAtMs: { integerValue: String(now - 1000) },
    updatedAtMs: { integerValue: String(now) },
    syncVersion: { integerValue: '2' },
  });

  const res = await verifyAndSyncFirestoreEntitlementForAccount({
    account: playerAccount,
    canonicalAccountId: 'acc_player_1',
    firebaseIdToken: 'valid-token',
    nowMs: now,
    deps: {
      verifyToken: verifyPlayer1,
      fetchFn: makeMockFetch(200, revokedDoc),
      projectId: 'turnkey-ego-tflln',
      firestoreDatabaseId: 'test-db',
    },
  });
  assert.equal(res.firestoreVerified, true);
  assert.equal(res.changed, true);
  assert.equal(res.action, 'revoked_from_firestore');
  assert.equal(res.snapshot.active, false);
  assert.equal(getPremiumRecord('acc_player_1')?.renewalStatus, 'revoked');
});

test('expired Firestore document never grants Premium access', async () => {
  const now = Date.now() + 10_000;
  const expiredDoc = makeRestDoc({
    accountId: { stringValue: 'uid_expired_2' },
    firebaseUid: { stringValue: 'uid_expired_2' },
    canonicalAccountId: { stringValue: 'acc_expired_2' },
    active: { booleanValue: true },
    expiresAtMs: { integerValue: String(now - 60_000) },
    updatedAtMs: { integerValue: String(now - 120_000) },
  });

  const res = await verifyAndSyncFirestoreEntitlementForAccount({
    account: { id: 'acc_expired_2', email: 'exp@example.com', googleUid: 'uid_expired_2' },
    canonicalAccountId: 'acc_expired_2',
    firebaseIdToken: 'valid-token',
    nowMs: now,
    deps: {
      verifyToken: async () => ({
        uid: 'uid_expired_2',
        email: 'exp@example.com',
        emailVerified: true,
        name: 'Expired Player',
      }),
      fetchFn: makeMockFetch(200, expiredDoc),
      projectId: 'turnkey-ego-tflln',
      firestoreDatabaseId: 'test-db',
    },
  });
  assert.equal(res.firestoreVerified, true);
  assert.equal(res.changed, false);
  assert.equal(res.action, 'expired_in_firestore');
  assert.equal(getPremiumStatusSnapshot('acc_expired_2', now).active, false);
});

test('parseFirestorePremiumDocument rejects mismatched UID and missing required fields', () => {
  assert.equal(parseFirestorePremiumDocument(makeRestDoc(), 'uid_someone_else'), null);
  assert.equal(parseFirestorePremiumDocument({ fields: { accountId: { stringValue: 'uid_player_1' } } }, 'uid_player_1'), null);
});

test('canonicalAccountId mismatch inside Firestore doc is rejected with 403', async () => {
  const wrongCanon = makeRestDoc({
    canonicalAccountId: { stringValue: 'acc_DIFFERENT_OWNER' },
  });
  const res = await verifyAndSyncFirestoreEntitlementForAccount({
    account: { id: 'acc_player_3', email: 'p3@example.com', googleUid: 'uid_player_1' },
    canonicalAccountId: 'acc_player_3',
    firebaseIdToken: 'valid-token',
    deps: {
      verifyToken: verifyPlayer1,
      fetchFn: makeMockFetch(200, wrongCanon),
      projectId: 'turnkey-ego-tflln',
      firestoreDatabaseId: 'test-db',
    },
  });
  assert.equal(res.firestoreVerified, false);
  assert.equal(res.action, 'ownership_mismatch');
  assert.equal(res.httpStatus, 403);
  assert.equal(res.snapshot.active, false);
});
