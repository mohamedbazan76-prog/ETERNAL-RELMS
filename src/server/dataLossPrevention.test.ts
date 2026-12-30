import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  computeManifestTotalSha256,
  safeLoadJsonWithRecovery,
  safeWriteJsonAtomic,
  sha256Buffer,
  verifyFileParsesAsJson,
} from './safePersistence.ts';
import {
  detectRestoreConflicts,
  executeSafeRecovery,
  rollbackSafeRecovery,
  verifySnapshotDirectoryIntegrity,
} from './recoveryManager.ts';
import { CloudBackupService } from './cloudBackup.ts';

function makeTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('safeWriteJsonAtomic blocks empty overwrite, stale timestamps, invalid JSON, and preserves valid .bak', () => {
  const dir = makeTempDir('er-safe-write-');
  try {
    const filePath = path.join(dir, 'portal-state.json');
    const backupPath = `${filePath}.bak`;

    const initialPayload = {
      version: 1,
      savedAt: 2000,
      accounts: { acc_1: { id: 'acc_1', characterIds: ['ch_1'] } },
    };
    const r1 = safeWriteJsonAtomic({
      filePath,
      backupPath,
      payload: initialPayload,
      isExistingNonEmpty: (ex) => Object.keys(ex.accounts || {}).length > 0,
      isIncomingEmpty: (inc) => Object.keys(inc.accounts || {}).length === 0,
      extractTimestamp: (o) => o.savedAt,
    });
    assert.equal(r1.ok, true);
    assert.equal(verifyFileParsesAsJson(filePath), true);

    // Second valid write should populate .bak from valid primary
    const secondPayload = {
      version: 1,
      savedAt: 3000,
      accounts: { acc_1: { id: 'acc_1', characterIds: ['ch_1'] }, acc_2: { id: 'acc_2', characterIds: [] } },
    };
    const r2 = safeWriteJsonAtomic({
      filePath,
      backupPath,
      payload: secondPayload,
      isExistingNonEmpty: (ex) => Object.keys(ex.accounts || {}).length > 0,
      isIncomingEmpty: (inc) => Object.keys(inc.accounts || {}).length === 0,
      extractTimestamp: (o) => o.savedAt,
    });
    assert.equal(r2.ok, true);
    assert.equal(verifyFileParsesAsJson(backupPath), true);

    // Empty overwrite blocked
    const emptyRes = safeWriteJsonAtomic({
      filePath,
      backupPath,
      payload: { version: 1, savedAt: 4000, accounts: {} },
      isExistingNonEmpty: (ex) => Object.keys(ex.accounts || {}).length > 0,
      isIncomingEmpty: (inc) => Object.keys(inc.accounts || {}).length === 0,
      extractTimestamp: (o) => o.savedAt,
    });
    assert.equal(emptyRes.ok, false);
    assert.equal(emptyRes.reason, 'empty_overwrite_blocked');

    // Stale timestamp overwrite blocked
    const staleRes = safeWriteJsonAtomic({
      filePath,
      backupPath,
      payload: { version: 1, savedAt: 2500, accounts: { acc_1: { id: 'acc_1', characterIds: [] } } },
      isExistingNonEmpty: (ex) => Object.keys(ex.accounts || {}).length > 0,
      isIncomingEmpty: (inc) => Object.keys(inc.accounts || {}).length === 0,
      extractTimestamp: (o) => o.savedAt,
    });
    assert.equal(staleRes.ok, false);
    assert.equal(staleRes.reason, 'stale_timestamp_blocked');

    // Invalid payload rejected
    const invalidRes = safeWriteJsonAtomic({
      filePath,
      backupPath,
      payload: [] as unknown as typeof secondPayload,
      isExistingNonEmpty: (ex) => Object.keys(ex.accounts || {}).length > 0,
      isIncomingEmpty: () => false,
    });
    assert.equal(invalidRes.ok, false);
    assert.equal(invalidRes.reason, 'serialized_json_invalid');

    // Quarantined corrupt primary blocks empty overwrite and preserves .bak untouched
    fs.writeFileSync(filePath, '{corrupted_json', 'utf8');
    const corruptEmptyRes = safeWriteJsonAtomic({
      filePath,
      backupPath,
      payload: { version: 1, savedAt: 5000, accounts: {} },
      quarantinedWithoutRecovery: true,
      isExistingNonEmpty: (ex) => Object.keys(ex.accounts || {}).length > 0,
      isIncomingEmpty: (inc) => Object.keys(inc.accounts || {}).length === 0,
    });
    assert.equal(corruptEmptyRes.ok, false);

    // Valid .bak is recovered automatically by safeLoadJsonWithRecovery
    const loaded = safeLoadJsonWithRecovery<typeof secondPayload>({
      filePath,
      backupPath,
    });
    assert.equal(loaded.ok, true);
    assert.equal(loaded.source, 'backup');
    assert.equal(Object.keys(loaded.data?.accounts || {}).length, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('commercialStore, expansionStore, and portalStore manifest/retention guards work in isolated ER_DATA_DIR', async () => {
  const isoDir = makeTempDir('er-stores-iso-');
  const prevDir = process.env.ER_DATA_DIR;
  process.env.ER_DATA_DIR = isoDir;
  try {
    // Load modules dynamically AFTER setting ER_DATA_DIR in an isolated URL query to get fresh module instance
    const q = `?iso=${Date.now()}`;
    const comm = (await import(`./commercialStore.ts${q}`)) as typeof import('./commercialStore.ts');
    const exp = (await import(`./expansionStore.ts${q}`)) as typeof import('./expansionStore.ts');
    const portal = (await import(`./portalStore.ts${q}`)) as typeof import('./portalStore.ts');

    comm.resetCommercialStateForTests();
    comm.addPaymentOrder({
      id: 'ord_test_1',
      accountId: 'acc_test_1',
      accountEmail: 'test1@example.com',
      characterName: 'Tester',
      provider: 'manual_instapay',
      productId: 'premium_30d',
      productName: 'Premium 30d',
      amountEgp: 150,
      currency: 'EGP',
      daysGranted: 30,
      status: 'paid',
      createdAtMs: 1000,
      updatedAtMs: 2000,
      paidAtMs: 2000,
    });
    assert.equal(comm.flushCommercialStateSync(true), true);
    // Write once more to populate .bak
    assert.equal(comm.flushCommercialStateSync(true), true);
    assert.ok(fs.existsSync(path.join(isoDir, 'commercial_state.json.bak')));

    // Corrupt primary and reload -> must recover order from .bak!
    fs.writeFileSync(path.join(isoDir, 'commercial_state.json'), '{broken', 'utf8');
    comm.loadCommercialState();
    assert.equal(comm.isCommercialQuarantined(), false);
    assert.equal(comm.listAllOrders().length, 1);
    assert.equal(comm.listAllOrders()[0].id, 'ord_test_1');

    // Corrupt BOTH primary and .bak -> must quarantine and refuse empty flush overwrite
    fs.writeFileSync(path.join(isoDir, 'commercial_state.json'), '{broken_both', 'utf8');
    fs.writeFileSync(path.join(isoDir, 'commercial_state.json.bak'), '{broken_bak', 'utf8');
    comm.loadCommercialState();
    assert.equal(comm.isCommercialQuarantined(), true);
    assert.equal(comm.flushCommercialStateSync(false), false);

    // Restore valid commercial_state for backup snapshot check
    comm.resetCommercialStateForTests();
    comm.addPaymentOrder({
      id: 'ord_test_2',
      accountId: 'acc_test_1',
      accountEmail: 'test1@example.com',
      characterName: 'Tester',
      provider: 'manual_instapay',
      productId: 'premium_30d',
      productName: 'Premium 30d',
      amountEgp: 150,
      currency: 'EGP',
      daysGranted: 30,
      status: 'paid',
      createdAtMs: 3000,
      updatedAtMs: 3000,
      paidAtMs: 3000,
    });
    assert.equal(comm.flushCommercialStateSync(true), true);

    // Same resilience test for expansionStore (Premium grants)
    exp.resetExpansionStateForTests();
    const grantRes = exp.applyPremiumEntitlementIdempotent({
      accountId: 'acc_test_1',
      days: 30,
      grantedBy: 'admin@test',
      idempotencyKey: 'order:ord_test_1',
      nowMs: 10_000,
    });
    assert.equal(grantRes.persisted, true);
    assert.equal(exp.flushExpansionStateSync(true), true);
    fs.writeFileSync(path.join(isoDir, 'expansion_state.json'), '{broken_exp', 'utf8');
    exp.loadExpansionState();
    assert.equal(exp.isExpansionQuarantined(), false);
    assert.equal(exp.getPremiumRecord('acc_test_1', 10_500)?.active, true);

    // Test portalStore manifest fields (backupId, totalSha256, recordCounts, verificationStatus) & checksum tamper rejection
    fs.writeFileSync(
      path.join(isoDir, 'portal-state.json'),
      JSON.stringify({ version: 1, savedAt: Date.now(), accounts: { acc_p1: { id: 'acc_p1', characterIds: ['ch_p1'] } }, characterMeta: { ch_p1: { accountId: 'acc_p1' } } })
    );
    fs.writeFileSync(
      path.join(isoDir, 'world-state.json'),
      JSON.stringify({ version: 1, savedAt: Date.now(), sessions: { ch_p1: { id: 'ch_p1', level: 5, xp: 100 } } })
    );
    const snapRes = portal.createAutomatedBackupSnapshot('dlp_test', 'frequent');
    assert.equal(snapRes.ok, true);
    assert.equal(snapRes.verified, true);
    assert.ok(snapRes.dir);
    const vRes = portal.verifyBackupSnapshot(snapRes.dir!);
    assert.equal(vRes.ok, true);
    assert.ok(vRes.manifest?.backupId?.startsWith('bkp_'));
    assert.equal(vRes.manifest?.sourceDataVersion, 1);
    assert.equal(vRes.manifest?.verificationStatus, 'VERIFIED');
    assert.ok(vRes.manifest?.totalSha256 && vRes.manifest.totalSha256.length === 64);
    assert.equal(vRes.manifest?.recordCounts?.accounts, 1);
    assert.equal(vRes.manifest?.recordCounts?.sessions, 1);

    // Tamper with backed-up file -> verification MUST fail
    fs.appendFileSync(path.join(snapRes.dir!, 'world-state.json'), ' ', 'utf8');
    const tampered = portal.verifyBackupSnapshot(snapRes.dir!);
    assert.equal(tampered.ok, false);
  } finally {
    if (prevDir === undefined) delete process.env.ER_DATA_DIR;
    else process.env.ER_DATA_DIR = prevDir;
    fs.rmSync(isoDir, { recursive: true, force: true });
  }
});

test('recoveryManager detects conflicts, enforces auth/confirm, merges newer records preserving progress, and rolls back cleanly', () => {
  const root = makeTempDir('er-recovery-');
  const backupSnapDir = path.join(root, 'backup-snap');
  const targetDir = path.join(root, 'live-target');
  const rollbackParent = path.join(root, 'rollbacks');
  try {
    fs.mkdirSync(backupSnapDir, { recursive: true });
    fs.mkdirSync(targetDir, { recursive: true });

    const snapPortal = {
      version: 1,
      savedAt: 1000,
      accounts: { acc_a: { id: 'acc_a', email: 'a@example.com', characterIds: ['ch_a'], lastLoginAt: 1000 } },
      characterMeta: { ch_a: { accountId: 'acc_a' } },
      deletedCharacters: {},
      retiredAccounts: {},
      accountAliases: {},
    };
    const snapWorld = {
      version: 1,
      savedAt: 1000,
      sessions: {
        ch_a: { id: 'ch_a', name: 'Aurelius', level: 12, xp: 4500, gold: 100, saveSeq: 3, backpack: [], depot: [] },
      },
      equipUids: {},
      lootBags: [],
      tradeHistory: [],
    };
    const snapComm = { version: 1, savedAt: 1000, orders: [{ id: 'ord_1', status: 'paid', updatedAtMs: 1000 }], transactions: [] };
    const snapExp = { version: 1, savedAt: 1000, premiumAccounts: { acc_a: { accountId: 'acc_a', active: true, expiresAtMs: 9999999999, updatedAtMs: 1000 } }, houses: {} };

    const snapFilesMap: Record<string, string> = {
      'portal-state.json': JSON.stringify(snapPortal),
      'world-state.json': JSON.stringify(snapWorld),
      'commercial_state.json': JSON.stringify(snapComm),
      'expansion_state.json': JSON.stringify(snapExp),
      'audit-log.jsonl': '{"id":"a1","timestamp":1000,"event":"init","actor":"sys","detail":"ok","severity":"info"}\n',
    };
    const manifestFiles = Object.entries(snapFilesMap).map(([name, content]) => {
      const buf = Buffer.from(content, 'utf8');
      fs.writeFileSync(path.join(backupSnapDir, name), buf);
      return { name, bytes: buf.length, sha256: sha256Buffer(buf) };
    });
    fs.writeFileSync(
      path.join(backupSnapDir, 'manifest.json'),
      JSON.stringify(
        {
          version: 1,
          schemaVersion: 2,
          backupId: 'bkp_test_1',
          sourceDataVersion: 1,
          createdAt: 1000,
          isoTimestamp: new Date(1000).toISOString(),
          label: 'test',
          tier: 'frequent',
          firebaseProjectId: 'turnkey-ego-tflln',
          firestoreDatabaseId: 'db',
          nodeEnv: 'test',
          accountsCount: 1,
          sessionsCount: 1,
          totalSha256: computeManifestTotalSha256(manifestFiles),
          verificationStatus: 'VERIFIED',
          files: manifestFiles,
        },
        null,
        2
      )
    );

    // Newer live target data: higher level ch_a + extra account acc_b + newer order ord_2
    fs.writeFileSync(
      path.join(targetDir, 'portal-state.json'),
      JSON.stringify({
        version: 1,
        savedAt: 5000,
        accounts: {
          acc_a: { id: 'acc_a', email: 'a@example.com', characterIds: ['ch_a'], lastLoginAt: 5000 },
          acc_b: { id: 'acc_b', email: 'b@example.com', characterIds: ['ch_b'], lastLoginAt: 5000 },
        },
        characterMeta: { ch_a: { accountId: 'acc_a' }, ch_b: { accountId: 'acc_b' } },
      })
    );
    fs.writeFileSync(
      path.join(targetDir, 'world-state.json'),
      JSON.stringify({
        version: 1,
        savedAt: 5000,
        sessions: {
          ch_a: { id: 'ch_a', name: 'Aurelius', level: 25, xp: 92000, gold: 4500, saveSeq: 12, backpack: [], depot: [] },
          ch_b: { id: 'ch_b', name: 'Boreal', level: 7, xp: 800, gold: 250, saveSeq: 2, backpack: [], depot: [] },
        },
      })
    );
    fs.writeFileSync(
      path.join(targetDir, 'commercial_state.json'),
      JSON.stringify({
        version: 1,
        savedAt: 5000,
        orders: [
          { id: 'ord_1', status: 'paid', updatedAtMs: 1000 },
          { id: 'ord_2', status: 'pending', updatedAtMs: 5000 },
        ],
        transactions: [{ id: 'tx_2' }],
      })
    );
    fs.writeFileSync(
      path.join(targetDir, 'expansion_state.json'),
      JSON.stringify({
        version: 1,
        savedAt: 5000,
        premiumAccounts: { acc_a: { accountId: 'acc_a', active: true, expiresAtMs: 9999999999, updatedAtMs: 5000 } },
        houses: {},
      })
    );

    const checkSnap = verifySnapshotDirectoryIntegrity(backupSnapDir);
    assert.equal(checkSnap.ok, true);

    const conflicts = detectRestoreConflicts({ snapshotDir: backupSnapDir, targetDataDir: targetDir });
    assert.equal(conflicts.hasConflicts, true);
    assert.ok(conflicts.conflicts.some((c) => c.category === 'character' && c.id === 'ch_a'));
    assert.ok(conflicts.conflicts.some((c) => c.category === 'account' && c.id === 'acc_b'));
    assert.ok(conflicts.conflicts.some((c) => c.category === 'order' && c.id === 'ord_2'));

    // Refuses unauthorized restore
    const unauth = executeSafeRecovery({
      snapshotDir: backupSnapDir,
      targetDataDir: targetDir,
      authorized: false,
      rollbackParentDir: rollbackParent,
    });
    assert.equal(unauth.ok, false);
    assert.equal(unauth.error, 'unauthorized_recovery');

    // Refuses unconfirmed production target restore
    const unconfirmed = executeSafeRecovery({
      snapshotDir: backupSnapDir,
      targetDataDir: targetDir,
      liveProductionDataDir: targetDir,
      authorized: true,
      confirmProductionTarget: false,
      rollbackParentDir: rollbackParent,
    });
    assert.equal(unconfirmed.ok, false);
    assert.equal(unconfirmed.error, 'production_confirmation_required');

    // Authorized safe merge recovery preserves newer ch_a progress, acc_b, ord_2, and creates rollback snapshot
    const recovered = executeSafeRecovery({
      snapshotDir: backupSnapDir,
      targetDataDir: targetDir,
      liveProductionDataDir: targetDir,
      authorized: true,
      confirmProductionTarget: true,
      preserveNewerRecords: true,
      rollbackParentDir: rollbackParent,
      operator: 'admin@test',
    });
    assert.equal(recovered.ok, true);
    assert.equal(recovered.verified, true);
    assert.ok(recovered.rollbackDir && fs.existsSync(recovered.rollbackDir));

    const postWorld = JSON.parse(fs.readFileSync(path.join(targetDir, 'world-state.json'), 'utf8'));
    assert.equal(postWorld.sessions.ch_a.level, 25);
    assert.equal(postWorld.sessions.ch_b.name, 'Boreal');
    const postComm = JSON.parse(fs.readFileSync(path.join(targetDir, 'commercial_state.json'), 'utf8'));
    assert.equal(postComm.orders.length, 2);

    // Rollback restores exact pre-recovery state
    const rb = rollbackSafeRecovery({
      rollbackDir: recovered.rollbackDir!,
      targetDataDir: targetDir,
      authorized: true,
    });
    assert.equal(rb.ok, true);
    const rbPortal = JSON.parse(fs.readFileSync(path.join(targetDir, 'portal-state.json'), 'utf8'));
    assert.equal(rbPortal.savedAt, 5000);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('Isolated container-replacement disaster recovery simulation against external GCS endpoint & failed-backup status honesty', async () => {
  const root = makeTempDir('er-container-sim-');
  const containerADir = path.join(root, 'container-a-data');
  const containerBDir = path.join(root, 'container-b-data');
  const gcsStore = new Map<string, { buf: Buffer; metadata: Record<string, string> }>();
  let failUploads = false;

  const mockGcs = http.createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    if (req.method === 'POST' && url.pathname.startsWith('/upload/storage/v1/b/')) {
      if (failUploads) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { code: 404, message: 'Bucket not found' } }));
        return;
      }
      const chunks: Buffer[] = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const name = url.searchParams.get('name') || '';
        const buf = Buffer.concat(chunks);
        gcsStore.set(name, {
          buf,
          metadata: {
            sha256: String(req.headers['x-goog-meta-sha256'] || ''),
          },
        });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ name, size: String(buf.length) }));
      });
      return;
    }

    if (req.method === 'GET' && url.pathname.includes('/o/')) {
      const objectPart = decodeURIComponent(url.pathname.split('/o/')[1] || '');
      const stored = gcsStore.get(objectPart);
      if (!stored) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      if (url.searchParams.get('alt') === 'media') {
        res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
        res.end(stored.buf);
      } else {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ name: objectPart, size: String(stored.buf.length), metadata: stored.metadata }));
      }
      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => mockGcs.listen(0, '127.0.0.1', () => resolve()));
  const addr = mockGcs.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;

  const prevEnv = {
    ER_DATA_DIR: process.env.ER_DATA_DIR,
    ER_GCS_BACKUP_BUCKET: process.env.ER_GCS_BACKUP_BUCKET,
    ER_GCS_BACKUP_PREFIX: process.env.ER_GCS_BACKUP_PREFIX,
    ER_GCS_API_BASE: process.env.ER_GCS_API_BASE,
    ER_ALLOW_CUSTOM_GCS_ENDPOINT: process.env.ER_ALLOW_CUSTOM_GCS_ENDPOINT,
    ER_GCS_DISABLE_METADATA_AUTH: process.env.ER_GCS_DISABLE_METADATA_AUTH,
    ER_ENVIRONMENT_ID: process.env.ER_ENVIRONMENT_ID,
  };

  process.env.ER_GCS_BACKUP_BUCKET = 'er-test-external-bucket';
  process.env.ER_GCS_BACKUP_PREFIX = 'sim-prod';
  process.env.ER_GCS_API_BASE = `http://127.0.0.1:${port}`;
  process.env.ER_ALLOW_CUSTOM_GCS_ENDPOINT = '1';
  process.env.ER_GCS_DISABLE_METADATA_AUTH = '1';
  process.env.ER_ENVIRONMENT_ID = 'isolated-test';

  try {
    fs.mkdirSync(path.join(containerADir, 'auto-backups', 'snap_sim_1'), { recursive: true });
    const snapDir = path.join(containerADir, 'auto-backups', 'snap_sim_1');

    const testPortal = {
      version: 1,
      savedAt: 10_000,
      accounts: {
        acc_g_sim: { id: 'acc_g_sim', email: 'hero@test.local', characterIds: ['ch_sim_hero'] },
      },
      characterMeta: { ch_sim_hero: { accountId: 'acc_g_sim' } },
    };
    const testWorld = {
      version: 1,
      savedAt: 10_000,
      sessions: {
        ch_sim_hero: {
          id: 'ch_sim_hero',
          ownerUid: 'acc_g_sim',
          name: 'ValiantHero',
          level: 42,
          xp: 987654,
          gold: 55000,
          saveSeq: 19,
          backpack: [{ uid: 'it_1', itemId: 'dragon_scale_mail', qty: 1 }],
          depot: [{ uid: 'dp_1', itemId: 'gold_ingot', qty: 12 }],
        },
      },
    };
    const testComm = {
      version: 1,
      savedAt: 10_000,
      orders: [{ id: 'ord_sim_1', accountId: 'acc_g_sim', status: 'paid', daysGranted: 30 }],
      transactions: [{ id: 'tx_sim_1', orderId: 'ord_sim_1', accountId: 'acc_g_sim' }],
    };
    const testExp = {
      version: 1,
      savedAt: 10_000,
      premiumAccounts: { acc_g_sim: { accountId: 'acc_g_sim', active: true, expiresAtMs: 9999999999999 } },
    };

    const fileContents: Record<string, string> = {
      'portal-state.json': JSON.stringify(testPortal),
      'world-state.json': JSON.stringify(testWorld),
      'commercial_state.json': JSON.stringify(testComm),
      'expansion_state.json': JSON.stringify(testExp),
    };
    const manifestFiles = Object.entries(fileContents).map(([name, raw]) => {
      const buf = Buffer.from(raw, 'utf8');
      fs.writeFileSync(path.join(containerADir, name), buf);
      fs.writeFileSync(path.join(snapDir, name), buf);
      return { name, bytes: buf.length, sha256: sha256Buffer(buf) };
    });
    fs.writeFileSync(
      path.join(snapDir, 'manifest.json'),
      JSON.stringify({
        version: 1,
        schemaVersion: 2,
        backupId: 'bkp_sim_1',
        sourceDataVersion: 1,
        createdAt: 10_000,
        isoTimestamp: new Date(10_000).toISOString(),
        label: 'sim',
        tier: 'frequent',
        environmentId: 'isolated-test',
        firebaseProjectId: 'turnkey-ego-tflln',
        firestoreDatabaseId: 'ai-studio-46030189-40d2-45dd-bec4-9f5e3dca451b',
        nodeEnv: 'test',
        accountsCount: 1,
        sessionsCount: 1,
        totalSha256: computeManifestTotalSha256(manifestFiles),
        verificationStatus: 'VERIFIED',
        files: manifestFiles,
      })
    );

    const cloudSvcA = new CloudBackupService(containerADir);

    // 1. Simulated GCS failure -> operationalStatus must be FAILED, never VERIFIED
    failUploads = true;
    const failedUpload = await cloudSvcA.uploadSnapshot(snapDir);
    assert.equal(failedUpload.ok, false);
    assert.equal(failedUpload.verified, false);
    assert.equal(cloudSvcA.getStatusSnapshot().operationalStatus, 'FAILED');
    // Live container A files completely untouched
    assert.equal(verifyFileParsesAsJson(path.join(containerADir, 'world-state.json')), true);

    // 2. External GCS healthy -> upload + SHA-256 read-back verification -> operationalStatus = VERIFIED
    failUploads = false;
    const okUpload = await cloudSvcA.uploadSnapshot(snapDir);
    assert.equal(okUpload.ok, true);
    assert.equal(okUpload.verified, true);
    assert.ok(okUpload.objectPrefix);
    assert.equal(cloudSvcA.getStatusSnapshot().operationalStatus, 'VERIFIED');

    // 3. WIPE container A local disk completely (simulate ephemeral Cloud Run container replacement!)
    fs.rmSync(containerADir, { recursive: true, force: true });
    assert.equal(fs.existsSync(containerADir), false);

    // 4. Fresh Container B boots with empty local disk, pulls verified external backup into containerBDir
    const cloudSvcB = new CloudBackupService(containerBDir);
    const restored = await cloudSvcB.restoreSnapshotFromCloud({
      objectPrefix: okUpload.objectPrefix!,
      targetDataDir: containerBDir,
      authorized: true,
      expectedEnvironmentId: 'isolated-test',
      expectedProjectId: 'turnkey-ego-tflln',
      expectedDatabaseId: 'ai-studio-46030189-40d2-45dd-bec4-9f5e3dca451b',
      isIsolatedTest: true,
    });
    assert.equal(restored.ok, true);
    assert.equal(restored.verified, true);
    assert.equal(verifySnapshotDirectoryIntegrity(containerBDir).ok, true);
    assert.equal(cloudSvcB.getStatusSnapshot().operationalStatus, 'RESTORE_TESTED');

    // Verify 100% of restored test character progression, ownership, inventory, depot, order, and Premium
    const restoredWorld = JSON.parse(fs.readFileSync(path.join(containerBDir, 'world-state.json'), 'utf8'));
    const restoredHero = restoredWorld.sessions.ch_sim_hero;
    assert.equal(restoredHero.id, 'ch_sim_hero');
    assert.equal(restoredHero.ownerUid, 'acc_g_sim');
    assert.equal(restoredHero.level, 42);
    assert.equal(restoredHero.xp, 987654);
    assert.equal(restoredHero.gold, 55000);
    assert.equal(restoredHero.backpack[0].itemId, 'dragon_scale_mail');
    assert.equal(restoredHero.depot[0].itemId, 'gold_ingot');

    const restoredComm = JSON.parse(fs.readFileSync(path.join(containerBDir, 'commercial_state.json'), 'utf8'));
    assert.equal(restoredComm.orders[0].id, 'ord_sim_1');
    const restoredExp = JSON.parse(fs.readFileSync(path.join(containerBDir, 'expansion_state.json'), 'utf8'));
    assert.equal(restoredExp.premiumAccounts.acc_g_sim.active, true);
  } finally {
    mockGcs.close();
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    fs.rmSync(root, { recursive: true, force: true });
  }
});
