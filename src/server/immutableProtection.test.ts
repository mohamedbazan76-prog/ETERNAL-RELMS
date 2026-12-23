import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import test from 'node:test';
import {
  verifyBackupSnapshot,
} from './portalStore.ts';

async function getFreePort(): Promise<number> {
  return await new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        server.close(() => reject(new Error('Could not resolve free port')));
        return;
      }
      const { port } = addr;
      server.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

function sha256IfExists(filePath: string): string | null {
  if (!fs.existsSync(filePath)) return null;
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

async function waitForHealth(baseUrl: string, timeoutMs = 20_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${baseUrl}/api/health`);
}

function startIsolatedServer(dataDir: string, port: number): ChildProcess {
  const tsxBin = path.resolve(process.cwd(), 'node_modules/.bin/tsx');
  return spawn(tsxBin, ['server.ts'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(port),
      ER_DATA_DIR: dataDir,
      ER_DISABLE_VITE: '1',
    },
    stdio: ['ignore', 'ignore', 'ignore'],
  });
}

async function stopServer(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.killed) return;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        // ignore
      }
      resolve();
    }, 3500);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
    child.kill('SIGTERM');
  });
}

test('Immutable player data protection, soft-delete tombstones, checksummed tiered backups & corruption recovery', async () => {
  const realWorldHashBefore = sha256IfExists(path.resolve(process.cwd(), 'data/world-state.json'));
  const realPortalHashBefore = sha256IfExists(path.resolve(process.cwd(), 'data/portal-state.json'));

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'er-immut-test-'));
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  let srv = startIsolatedServer(tmpDir, port);

  try {
    await waitForHealth(baseUrl);

    // 1. Register Owner + Attacker accounts
    const regOwner = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'immut_owner@example.com',
        username: 'ImmutOwner',
        password: 'StrongPassword123!',
        acceptTerms: true,
      }),
    });
    assert.equal(regOwner.status, 201);
    const owner = (await regOwner.json()) as { token: string; account: { id: string } };

    const regOther = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'immut_other@example.com',
        username: 'ImmutOther',
        password: 'StrongPassword456!',
        acceptTerms: true,
      }),
    });
    assert.equal(regOther.status, 201);
    const other = (await regOther.json()) as { token: string; account: { id: string } };

    // 2. Create character & verify persistence
    const createRes = await fetch(`${baseUrl}/api/account/characters`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.token}` },
      body: JSON.stringify({ name: 'ProtectedHero', vocation: 'paladin' }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as { character: { id: string; name: string; gold: number; level: number } };
    const charId = created.character.id;

    // 3. Unauthorized deletion by another user MUST be rejected with 404 and leave hero intact
    const unauthDel = await fetch(`${baseUrl}/api/account/characters/${charId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${other.token}` },
    });
    assert.equal(unauthDel.status, 404);
    assert.equal((await fetch(`${baseUrl}/api/characters/ProtectedHero`)).status, 200);

    // 4. Owner delete performs SOFT DELETE (recoverable tombstone + operationId + pre-delete backup)
    const softDelRes = await fetch(`${baseUrl}/api/account/characters/${charId}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.token}` },
      body: JSON.stringify({ reason: 'Testing safe soft delete' }),
    });
    assert.equal(softDelRes.status, 200);
    const softDelJson = (await softDelRes.json()) as {
      ok: boolean;
      softDeleted: boolean;
      recoverable: boolean;
      operationId: string;
    };
    assert.equal(softDelJson.ok, true);
    assert.equal(softDelJson.softDeleted, true);
    assert.equal(softDelJson.recoverable, true);
    assert.match(softDelJson.operationId, /^del_/);

    // Character removed from active directory while full snapshot remains in portal-state.json deletedCharacters
    assert.equal((await fetch(`${baseUrl}/api/characters/ProtectedHero`)).status, 404);
    const portalDisk = JSON.parse(fs.readFileSync(path.join(tmpDir, 'portal-state.json'), 'utf8'));
    assert.ok(portalDisk.deletedCharacters[charId], 'tombstone must persist in portal-state.json');
    assert.equal(portalDisk.deletedCharacters[charId].snapshot.name, 'ProtectedHero');
    assert.equal(portalDisk.deletedCharacters[charId].accountId, owner.account.id);

    // 5. Promote isolated test account to admin in temp portal-state.json & restart to test restore + health endpoint
    await stopServer(srv);
    portalDisk.accounts[owner.account.id].role = 'admin';
    fs.writeFileSync(path.join(tmpDir, 'portal-state.json'), JSON.stringify(portalDisk));

    srv = startIsolatedServer(tmpDir, port);
    await waitForHealth(baseUrl);

    // List deleted tombstones (admin only)
    const tombListRes = await fetch(`${baseUrl}/api/admin/deleted-characters`, {
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    assert.equal(tombListRes.status, 200);
    const tombList = (await tombListRes.json()) as { deletedCharacters: { charId: string }[] };
    assert.ok(tombList.deletedCharacters.some((t) => t.charId === charId));

    // Non-admin blocked from viewing tombstones or restoring
    assert.equal(
      (await fetch(`${baseUrl}/api/admin/deleted-characters`, {
        headers: { Authorization: `Bearer ${other.token}` },
      })).status,
      403
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/admin/characters/${charId}/restore`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${other.token}` },
      })).status,
      403
    );

    // Restore tombstoned character — exact original ID & owner MUST return!
    const restoreRes = await fetch(`${baseUrl}/api/admin/characters/${charId}/restore`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    assert.equal(restoreRes.status, 200);
    const restoreJson = (await restoreRes.json()) as { ok: boolean; restoredCharacterId: string; accountId: string };
    assert.equal(restoreJson.restoredCharacterId, charId);
    assert.equal(restoreJson.accountId, owner.account.id);
    assert.equal((await fetch(`${baseUrl}/api/characters/ProtectedHero`)).status, 200);

    // 6. Trigger verified manual backup & check admin persistence health endpoint
    const manBk = await fetch(`${baseUrl}/api/admin/persistence-backup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.token}` },
      body: JSON.stringify({ tier: 'daily' }),
    });
    assert.equal(manBk.status, 200);
    const manBkJson = (await manBk.json()) as { ok: boolean; verified: boolean };
    assert.equal(manBkJson.verified, true);

    const healthRes = await fetch(`${baseUrl}/api/admin/persistence-health`, {
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as {
      firebaseProjectId: string;
      firestoreDatabaseId: string;
      backupVerificationStatus: string;
      backupsByTier: { frequent: number; daily: number; weekly: number };
      cloudConnectivity: string;
    };
    assert.equal(health.firebaseProjectId, 'turnkey-ego-tflln');
    assert.equal(health.firestoreDatabaseId, 'ai-studio-46030189-40d2-45dd-bec4-9f5e3dca451b');
    assert.equal(health.backupVerificationStatus, 'verified');
    assert.ok(health.backupsByTier.frequent >= 1);
    assert.ok(health.backupsByTier.daily >= 1);
    assert.ok(health.backupsByTier.weekly >= 1);
    assert.equal(health.cloudConnectivity, 'client_sdk_only');

    // 7. Verify SHA-256 checksum verifier catches corrupted backup files
    await stopServer(srv);
    const autoDir = path.join(tmpDir, 'auto-backups');
    const latestSnapName = fs.readdirSync(autoDir).sort().at(-1)!;
    const latestSnapDir = path.join(autoDir, latestSnapName);
    assert.equal(verifyBackupSnapshot(latestSnapDir).ok, true, 'fresh backup snapshot must verify cleanly');

    const tamperedDir = path.join(tmpDir, 'tampered-snap');
    fs.cpSync(latestSnapDir, tamperedDir, { recursive: true });
    fs.appendFileSync(path.join(tamperedDir, 'world-state.json'), 'CORRUPT');
    const tamperedCheck = verifyBackupSnapshot(tamperedDir);
    assert.equal(tamperedCheck.ok, false, 'tampered backup must fail SHA-256 verification');
    assert.match(String(tamperedCheck.reason), /checksum_mismatch/);

    // 8. Corrupt BOTH primary & .bak world-state.json and portal-state.json; server MUST recover from verified auto-backup!
    fs.writeFileSync(path.join(tmpDir, 'world-state.json'), '{NOT VALID JSON');
    fs.writeFileSync(path.join(tmpDir, 'world-state.json.bak'), '{ALSO BROKEN');
    fs.writeFileSync(path.join(tmpDir, 'portal-state.json'), '{NOT VALID JSON');
    fs.writeFileSync(path.join(tmpDir, 'portal-state.json.bak'), '{ALSO BROKEN');

    srv = startIsolatedServer(tmpDir, port);
    await waitForHealth(baseUrl);
    const afterCorrupt = await fetch(`${baseUrl}/api/characters/ProtectedHero`);
    assert.equal(afterCorrupt.status, 200, 'server must recover character from verified auto-backup when primary and .bak are corrupt');

    // 9. Verify firestore.rules forbids permanent client deletion on /characters/{characterId}
    const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    assert.ok(rules.includes('allow delete: if false;'), 'firestore.rules must block client deletion of character docs');

    // 10. Confirm real production data/ was NEVER touched
    assert.equal(sha256IfExists(path.resolve(process.cwd(), 'data/world-state.json')), realWorldHashBefore);
    assert.equal(sha256IfExists(path.resolve(process.cwd(), 'data/portal-state.json')), realPortalHashBefore);
  } finally {
    await stopServer(srv);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
