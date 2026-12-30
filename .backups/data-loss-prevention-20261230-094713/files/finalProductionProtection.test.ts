import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { CloudBackupService } from './cloudBackup.ts';
import { getEnvironmentIdentity, validateBackupTargetCompatibility } from './envIdentity.ts';
import { evaluateCloudOverwriteGuard, isCandidateNewerThanLocal } from '../shared/cloudSyncGuard.ts';
import { createStarterCharacter } from '../shared/gameData.ts';

function sha256(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

interface MockObjectRecord {
  data: Buffer;
  metadata: Record<string, string>;
}

function startMockGcsServer(options?: {
  bucketPolicy?: Record<string, unknown>;
  failUploads?: boolean;
}) {
  const objects = new Map<string, MockObjectRecord>();
  let failUploads = Boolean(options?.failUploads);
  let bucketPolicy = options?.bucketPolicy || {
    name: 'er-test-backups-private',
    location: 'EUROPE-WEST2',
    storageClass: 'STANDARD',
    iamConfiguration: {
      uniformBucketLevelAccess: { enabled: true },
      publicAccessPrevention: 'enforced',
    },
    versioning: { enabled: true },
    retentionPolicy: { retentionPeriod: String(30 * 24 * 60 * 60) },
  };

  const server = http.createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const auth = req.headers.authorization || '';
    if (!auth.startsWith('Bearer ')) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { code: 401, message: 'Missing bearer token' } }));
      return;
    }

    // GET bucket metadata
    if (req.method === 'GET' && /^\/storage\/v1\/b\/[^/]+$/.test(url.pathname)) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(bucketPolicy));
      return;
    }

    // POST upload object
    if (req.method === 'POST' && /^\/upload\/storage\/v1\/b\/[^/]+\/o$/.test(url.pathname)) {
      const name = url.searchParams.get('name') || '';
      const chunks: Buffer[] = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        if (failUploads) {
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: { code: 503, message: 'Simulated GCS outage' } }));
          return;
        }
        const buf = Buffer.concat(chunks);
        const metadata: Record<string, string> = {};
        for (const [k, v] of Object.entries(req.headers)) {
          if (k.startsWith('x-goog-meta-') && typeof v === 'string') {
            metadata[k.slice('x-goog-meta-'.length)] = v;
          }
        }
        objects.set(name, { data: buf, metadata });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ name, size: String(buf.length), metadata }));
      });
      return;
    }

    // GET object metadata or media
    const objMatch = url.pathname.match(/^\/storage\/v1\/b\/[^/]+\/o\/(.+)$/);
    if (req.method === 'GET' && objMatch) {
      const objName = decodeURIComponent(objMatch[1]);
      const rec = objects.get(objName);
      if (!rec) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { code: 404, message: 'Object not found' } }));
        return;
      }
      if (url.searchParams.get('alt') === 'media') {
        res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': String(rec.data.length) });
        res.end(rec.data);
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ name: objName, size: String(rec.data.length), metadata: rec.metadata }));
      return;
    }

    res.writeHead(404);
    res.end();
  });

  return new Promise<{
    baseUrl: string;
    objects: Map<string, MockObjectRecord>;
    setFailUploads: (v: boolean) => void;
    setBucketPolicy: (p: Record<string, unknown>) => void;
    close: () => Promise<void>;
  }>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      assert(addr && typeof addr === 'object');
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        objects,
        setFailUploads: (v) => {
          failUploads = v;
        },
        setBucketPolicy: (p) => {
          bucketPolicy = p;
        },
        close: () => new Promise<void>((r) => server.close(() => r())),
      });
    });
  });
}

function createSampleSnapshot(snapDir: string, overrides?: { environmentId?: string; createdAt?: number; firebaseProjectId?: string; firestoreDatabaseId?: string }) {
  fs.mkdirSync(snapDir, { recursive: true });
  const char = createStarterCharacter('acc_g_test123456', 'TestPaladin', 'paladin');
  char.id = 'ch_test_paladin_01';
  char.level = 12;
  char.xp = 15400;
  char.gold = 950;
  char.bankGold = 5000;
  char.floor = -1;
  char.zone = 'dark_cave';
  char.posX = 42;
  char.posZ = -18;
  char.saveSeq = 7;
  char.depot = [{ uid: 'dep-1', itemId: 'health_potion', qty: 5 }];
  char.quests = { pest_control: { kills: 3, claimed: false, status: 'in_progress', stepIndex: 0, stepProgress: 3 } };

  const portalPayload = Buffer.from(
    JSON.stringify({
      version: 1,
      savedAt: overrides?.createdAt ?? Date.now(),
      accounts: {
        acc_g_test123456: {
          id: 'acc_g_test123456',
          email: 'isolated@example.com',
          username: 'IsolatedTest',
          googleUid: 'uid-isolated-001',
          characterIds: ['ch_test_paladin_01'],
        },
      },
      characterMeta: {
        ch_test_paladin_01: { accountId: 'acc_g_test123456', createdAt: 1000, lastLoginAt: 2000 },
      },
    })
  );
  const worldPayload = Buffer.from(
    JSON.stringify({
      version: 1,
      savedAt: overrides?.createdAt ?? Date.now(),
      sessions: { ch_test_paladin_01: char },
    })
  );

  fs.writeFileSync(path.join(snapDir, 'portal-state.json'), portalPayload);
  fs.writeFileSync(path.join(snapDir, 'world-state.json'), worldPayload);

  const manifest = {
    version: 1,
    schemaVersion: 2,
    createdAt: overrides?.createdAt ?? Date.now(),
    isoTimestamp: new Date(overrides?.createdAt ?? Date.now()).toISOString(),
    label: 'test_snap',
    tier: 'daily' as const,
    environmentId: overrides?.environmentId ?? 'isolated-test',
    firebaseProjectId: overrides?.firebaseProjectId ?? 'turnkey-ego-tflln',
    firestoreDatabaseId: overrides?.firestoreDatabaseId ?? 'ai-studio-46030189-40d2-45dd-bec4-9f5e3dca451b',
    nodeEnv: 'test',
    accountsCount: 1,
    sessionsCount: 1,
    files: [
      { name: 'portal-state.json', bytes: portalPayload.length, sha256: sha256(portalPayload) },
      { name: 'world-state.json', bytes: worldPayload.length, sha256: sha256(worldPayload) },
    ],
  };
  fs.writeFileSync(path.join(snapDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  return { manifest, char };
}

test('GCS cloud backup: bucket policy, upload verification, retry backoff, isolated restore, tamper & env isolation', async () => {
  const realPortalPath = path.resolve('data/portal-state.json');
  const realWorldPath = path.resolve('data/world-state.json');
  const beforePortalHash = sha256(fs.readFileSync(realPortalPath));
  const beforeWorldHash = sha256(fs.readFileSync(realWorldPath));

  const mock = await startMockGcsServer();
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'er-final-prot-'));
  const prevEnv = {
    NODE_ENV: process.env.NODE_ENV,
    ER_ENVIRONMENT_ID: process.env.ER_ENVIRONMENT_ID,
    ER_GCS_BACKUP_BUCKET: process.env.ER_GCS_BACKUP_BUCKET,
    ER_GCS_API_BASE: process.env.ER_GCS_API_BASE,
    ER_ALLOW_CUSTOM_GCS_ENDPOINT: process.env.ER_ALLOW_CUSTOM_GCS_ENDPOINT,
    ER_GCS_DISABLE_METADATA_AUTH: process.env.ER_GCS_DISABLE_METADATA_AUTH,
  };

  try {
    process.env.NODE_ENV = 'test';
    process.env.ER_ENVIRONMENT_ID = 'isolated-test';
    process.env.ER_GCS_BACKUP_BUCKET = 'er-test-backups-private';
    process.env.ER_GCS_API_BASE = mock.baseUrl;
    process.env.ER_ALLOW_CUSTOM_GCS_ENDPOINT = '1';
    process.env.ER_GCS_DISABLE_METADATA_AUTH = '1';

    const svc = new CloudBackupService(tmpRoot);

    // 1–4: Bucket security policy check (private, UBLA, PAP enforced, versioning, 30-day retention)
    const policy = await svc.inspectBucketSecurityPolicy();
    assert.equal(policy.accessible, true);
    assert.equal(policy.uniformBucketLevelAccess, true);
    assert.equal(policy.publicAccessPrevention, 'enforced');
    assert.equal(policy.versioningEnabled, true);
    assert.equal(policy.retentionMin30Days, true);
    assert.deepEqual(policy.errors, []);

    // Weak bucket detection
    mock.setBucketPolicy({
      name: 'weak',
      iamConfiguration: { uniformBucketLevelAccess: { enabled: false }, publicAccessPrevention: 'inherited' },
      versioning: { enabled: false },
      retentionPolicy: { retentionPeriod: '3600' },
    });
    const weak = await svc.inspectBucketSecurityPolicy();
    assert.equal(weak.uniformBucketLevelAccess, false);
    assert.equal(weak.versioningEnabled, false);
    assert.equal(weak.retentionMin30Days, false);
    assert(weak.errors.length >= 4);

    // Create sample snapshot
    const snapDir = path.join(tmpRoot, 'auto-backups', '2026-12-23T10-00-00-000Z_daily_test');
    const { char: origChar } = createSampleSnapshot(snapDir, { environmentId: 'isolated-test' });

    // 8 & 17: Cloud outage preserves local snapshot, marks failure, never fakes success
    mock.setFailUploads(true);
    const failedUp = await svc.uploadSnapshot(snapDir);
    assert.equal(failedUp.ok, false);
    assert.equal(failedUp.verified, false);
    assert.equal(failedUp.queued, true);
    assert.equal(fs.existsSync(path.join(snapDir, 'portal-state.json')), true);
    assert.equal(svc.lastSuccessfulCloudBackupAt, null);
    assert(svc.failedBackupUploads >= 1);

    // 5–7: Upload succeeds with full remote existence/size/SHA-256 verification
    mock.setFailUploads(false);
    const okUp = await svc.uploadSnapshot(snapDir);
    assert.equal(okUp.ok, true);
    assert.equal(okUp.verified, true);
    assert(okUp.objectPrefix);
    assert(svc.lastSuccessfulCloudBackupAt && svc.lastSuccessfulCloudBackupAt > 0);
    assert(svc.lastVerifiedCloudBackupChecksum);

    // 19: Unauthorized restore MUST be rejected
    const restoreDir = path.join(tmpRoot, 'isolated-restore');
    const unauth = await svc.restoreSnapshotFromCloud({
      objectPrefix: okUp.objectPrefix!,
      targetDataDir: restoreDir,
      authorized: false,
      expectedEnvironmentId: 'isolated-test',
      expectedProjectId: 'turnkey-ego-tflln',
      expectedDatabaseId: 'ai-studio-46030189-40d2-45dd-bec4-9f5e3dca451b',
    });
    assert.equal(unauth.ok, false);
    assert.equal(unauth.error, 'unauthorized_restore');

    // 18: Cross-environment restore rejection (isolated-test backup vs shared target)
    const crossCheck = validateBackupTargetCompatibility({
      manifest: {
        environmentId: 'dev',
        firebaseProjectId: 'turnkey-ego-tflln',
        firestoreDatabaseId: 'ai-studio-46030189-40d2-45dd-bec4-9f5e3dca451b',
      },
      expectedEnvironmentId: 'shared',
      currentIdentity: {
        ...getEnvironmentIdentity(),
        environmentId: 'shared',
      },
    });
    assert.equal(crossCheck.ok, false);
    assert(crossCheck.reasons.some((r) => r.includes('environment_mismatch')));

    // Wrong project/database rejection
    const wrongProj = await svc.restoreSnapshotFromCloud({
      objectPrefix: okUp.objectPrefix!,
      targetDataDir: restoreDir,
      authorized: true,
      expectedEnvironmentId: 'isolated-test',
      expectedProjectId: 'wrong-project-id',
      expectedDatabaseId: 'ai-studio-46030189-40d2-45dd-bec4-9f5e3dca451b',
    });
    assert.equal(wrongProj.ok, false);
    assert.equal(wrongProj.error, 'target_compatibility_rejected');

    // 9: Real isolated restore verifies ALL character fields
    const okRestore = await svc.restoreSnapshotFromCloud({
      objectPrefix: okUp.objectPrefix!,
      targetDataDir: restoreDir,
      authorized: true,
      expectedEnvironmentId: 'isolated-test',
      expectedProjectId: 'turnkey-ego-tflln',
      expectedDatabaseId: 'ai-studio-46030189-40d2-45dd-bec4-9f5e3dca451b',
      isIsolatedTest: true,
    });
    assert.equal(okRestore.ok, true);
    assert.equal(okRestore.verified, true);
    assert(svc.lastSuccessfulRestoreTestAt && svc.lastSuccessfulRestoreTestAt > 0);
    const restoredPortal = JSON.parse(fs.readFileSync(path.join(restoreDir, 'portal-state.json'), 'utf8'));
    const restoredWorld = JSON.parse(fs.readFileSync(path.join(restoreDir, 'world-state.json'), 'utf8'));
    assert.equal(restoredPortal.accounts.acc_g_test123456.googleUid, 'uid-isolated-001');
    assert.equal(restoredPortal.characterMeta.ch_test_paladin_01.accountId, 'acc_g_test123456');
    const rc = restoredWorld.sessions.ch_test_paladin_01;
    assert.equal(rc.id, origChar.id);
    assert.equal(rc.level, 12);
    assert.equal(rc.xp, 15400);
    assert.equal(rc.gold, 950);
    assert.equal(rc.bankGold, 5000);
    assert.equal(rc.floor, -1);
    assert.equal(rc.zone, 'dark_cave');
    assert.equal(rc.posX, 42);
    assert.equal(rc.posZ, -18);
    assert.deepEqual(rc.depot, origChar.depot);
    assert.deepEqual(rc.quests, origChar.quests);

    // Refuse restoring older snapshot over newer state
    const newerPortal = JSON.parse(fs.readFileSync(path.join(restoreDir, 'portal-state.json'), 'utf8'));
    newerPortal.savedAt = Date.now() + 60_000;
    fs.writeFileSync(path.join(restoreDir, 'portal-state.json'), JSON.stringify(newerPortal));
    const refuseOlder = await svc.restoreSnapshotFromCloud({
      objectPrefix: okUp.objectPrefix!,
      targetDataDir: restoreDir,
      authorized: true,
      expectedEnvironmentId: 'isolated-test',
      expectedProjectId: 'turnkey-ego-tflln',
      expectedDatabaseId: 'ai-studio-46030189-40d2-45dd-bec4-9f5e3dca451b',
    });
    assert.equal(refuseOlder.ok, false);
    assert.equal(refuseOlder.error, 'refused_older_snapshot_over_newer_state');

    // 10: Corrupted remote object rejected by SHA-256 verification
    const worldKey = `${okUp.objectPrefix}/world-state.json`;
    const tampered = mock.objects.get(worldKey)!;
    tampered.data = Buffer.from('{"corrupted": true}');
    const badRestoreDir = path.join(tmpRoot, 'bad-restore');
    const badRestore = await svc.restoreSnapshotFromCloud({
      objectPrefix: okUp.objectPrefix!,
      targetDataDir: badRestoreDir,
      authorized: true,
      expectedEnvironmentId: 'isolated-test',
      expectedProjectId: 'turnkey-ego-tflln',
      expectedDatabaseId: 'ai-studio-46030189-40d2-45dd-bec4-9f5e3dca451b',
    });
    assert.equal(badRestore.ok, false);
    assert(String(badRestore.error).startsWith('checksum_mismatch:'));
    assert.equal(fs.existsSync(badRestoreDir), false);

    // 16: saveSeq stale-write prevention & empty/Lv1 overwrite prevention
    const existingCloud = {
      level: 44,
      xp: 97583,
      bankGold: 12000,
      blessings: 2,
      depot: [{ uid: 'd1', itemId: 'health_potion', qty: 10 }],
      saveSeq: 10,
    };
    assert.equal(
      evaluateCloudOverwriteGuard({
        existing: existingCloud,
        incoming: { level: 44, xp: 97583, saveSeq: 9 },
        confirmedSeq: 10,
      }).allowed,
      false
    );
    assert.equal(
      evaluateCloudOverwriteGuard({
        existing: existingCloud,
        incoming: { level: 1, xp: 0, saveSeq: 11 },
        confirmedSeq: 10,
      }).allowed,
      false
    );
    assert.equal(
      isCandidateNewerThanLocal(
        {
          name: 'Hero',
          level: 44,
          xp: 97583,
          saveSeq: 9,
          skills: origChar.skills,
          equipment: origChar.equipment,
          backpack: origChar.backpack,
        },
        {
          name: 'Hero',
          level: 44,
          xp: 97583,
          saveSeq: 10,
          skills: origChar.skills,
          equipment: origChar.equipment,
          backpack: origChar.backpack,
        }
      ),
      false
    );

    // 20: Existing real player data is completely untouched
    assert.equal(sha256(fs.readFileSync(realPortalPath)), beforePortalHash);
    assert.equal(sha256(fs.readFileSync(realWorldPath)), beforeWorldHash);
  } finally {
    await mock.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});
