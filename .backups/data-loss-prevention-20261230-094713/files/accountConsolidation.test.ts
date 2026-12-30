import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import test from 'node:test';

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

test('Safe account consolidation merges characters, preserves alias tokens across restart, blocks unverified merges, and prevents concurrent duplicate registrations', async () => {
  const realWorldHashBefore = sha256IfExists(path.resolve(process.cwd(), 'data/world-state.json'));
  const realPortalHashBefore = sha256IfExists(path.resolve(process.cwd(), 'data/portal-state.json'));

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'er-consolidate-test-'));
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  let srv = startIsolatedServer(tmpDir, port);

  try {
    await waitForHealth(baseUrl);

    // 1. Concurrent registration with the same email must create ONLY 1 account (other returns 409)
    const [regA, regB] = await Promise.all([
      fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'race_player@example.com',
          username: 'RaceHeroA',
          password: 'Password123!',
          acceptTerms: true,
        }),
      }),
      fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'race_player@example.com',
          username: 'RaceHeroB',
          password: 'Password123!',
          acceptTerms: true,
        }),
      }),
    ]);
    const statuses = [regA.status, regB.status].sort();
    assert.deepEqual(statuses, [201, 409]);

    const oldUser = (await (regA.status === 201 ? regA : regB).json()) as {
      token: string;
      account: { id: string; email: string };
    };

    // 2. Create two legacy characters on old account
    const char1Res = await fetch(`${baseUrl}/api/account/characters`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${oldUser.token}` },
      body: JSON.stringify({ name: 'LegacyPaladin', vocation: 'paladin' }),
    });
    assert.equal(char1Res.status, 201);
    const char1 = ((await char1Res.json()) as { character: { id: string } }).character;

    const char2Res = await fetch(`${baseUrl}/api/account/characters`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${oldUser.token}` },
      body: JSON.stringify({ name: 'LegacySorcerer', vocation: 'sorcerer' }),
    });
    assert.equal(char2Res.status, 201);
    const char2 = ((await char2Res.json()) as { character: { id: string } }).character;

    // 3. Register canonical account & create a third character on it
    const regCanon = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'canonical_google@example.com',
        username: 'CanonPlayer',
        password: 'CanonPassword123!',
        acceptTerms: true,
      }),
    });
    assert.equal(regCanon.status, 201);
    const canonUser = (await regCanon.json()) as {
      token: string;
      account: { id: string; email: string };
    };

    const char3Res = await fetch(`${baseUrl}/api/account/characters`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${canonUser.token}` },
      body: JSON.stringify({ name: 'CanonKnight', vocation: 'knight' }),
    });
    assert.equal(char3Res.status, 201);
    const char3 = ((await char3Res.json()) as { character: { id: string } }).character;

    // 4. Unauthenticated / non-admin requests & unverified /api/auth/consolidate-google MUST fail
    assert.equal((await fetch(`${baseUrl}/api/admin/accounts/aliases`)).status, 401);
    assert.equal(
      (
        await fetch(`${baseUrl}/api/admin/accounts/consolidate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${canonUser.token}` },
          body: JSON.stringify({
            sourceAccountId: oldUser.account.id,
            targetAccountId: canonUser.account.id,
            reason: 'Unauthorized non-admin test',
            confirmConsolidate: true,
            verifiedIdentityMatch: true,
          }),
        })
      ).status,
      403
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/auth/consolidate-google`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ canonicalIdToken: 'fake' }),
        })
      ).status,
      401
    );

    // 5. Promote canonical user to admin in isolated portal-state.json + give legacy account a googleUid to verify legacyGoogleUids tracking
    await stopServer(srv);
    const diskPortal = JSON.parse(fs.readFileSync(path.join(tmpDir, 'portal-state.json'), 'utf8'));
    diskPortal.accounts[canonUser.account.id].role = 'admin';
    diskPortal.accounts[canonUser.account.id].googleUid = 'canon_google_uid_abc';
    diskPortal.accounts[oldUser.account.id].googleUid = 'old_google_uid_xyz';
    fs.writeFileSync(path.join(tmpDir, 'portal-state.json'), JSON.stringify(diskPortal));

    srv = startIsolatedServer(tmpDir, port);
    await waitForHealth(baseUrl);

    // 6. Missing verifiedIdentityMatch must be blocked with 403
    const blockedMerge = await fetch(`${baseUrl}/api/admin/accounts/consolidate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${canonUser.token}` },
      body: JSON.stringify({
        sourceAccountId: oldUser.account.id,
        targetAccountId: canonUser.account.id,
        reason: 'Missing verification flag',
        confirmConsolidate: true,
        verifiedIdentityMatch: false,
      }),
    });
    assert.equal(blockedMerge.status, 403);

    // 7. Verified admin consolidation transfers all characters safely & leaves 1 canonical account
    const mergeRes = await fetch(`${baseUrl}/api/admin/accounts/consolidate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${canonUser.token}` },
      body: JSON.stringify({
        sourceAccountId: oldUser.account.id,
        targetAccountId: canonUser.account.id,
        reason: 'Verified test consolidation',
        confirmConsolidate: true,
        verifiedIdentityMatch: true,
      }),
    });
    assert.equal(mergeRes.status, 200);
    const mergeJson = (await mergeRes.json()) as {
      ok: boolean;
      operationId: string;
      transferredCharacterIds: string[];
      characters: { id: string; name: string }[];
    };
    assert.equal(mergeJson.ok, true);
    assert.match(mergeJson.operationId, /^merge_/);
    assert.equal(mergeJson.transferredCharacterIds.length, 2);
    assert.equal(mergeJson.characters.length, 3);

    // 8. Old token still resolves cleanly via alias resolution to canonical account!
    const oldTokenMeRes = await fetch(`${baseUrl}/api/account/me`, {
      headers: { Authorization: `Bearer ${oldUser.token}` },
    });
    assert.equal(oldTokenMeRes.status, 200);
    const oldTokenMe = (await oldTokenMeRes.json()) as {
      account: { id: string };
      characters: { id: string }[];
    };
    assert.equal(oldTokenMe.account.id, canonUser.account.id);
    assert.equal(oldTokenMe.characters.length, 3);
    assert.ok(oldTokenMe.characters.some((c) => c.id === char1.id));
    assert.ok(oldTokenMe.characters.some((c) => c.id === char2.id));
    assert.ok(oldTokenMe.characters.some((c) => c.id === char3.id));

    // 9. Idempotency: re-running consolidation reports alreadyConsolidated=true without duplicating
    const repeatRes = await fetch(`${baseUrl}/api/admin/accounts/consolidate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${canonUser.token}` },
      body: JSON.stringify({
        sourceAccountId: oldUser.account.id,
        targetAccountId: canonUser.account.id,
        reason: 'Repeat check',
        confirmConsolidate: true,
        verifiedIdentityMatch: true,
      }),
    });
    assert.equal(repeatRes.status, 200);
    const repeatJson = (await repeatRes.json()) as { ok: boolean; alreadyConsolidated: boolean; characters: unknown[] };
    assert.equal(repeatJson.ok, true);
    assert.equal(repeatJson.alreadyConsolidated, true);
    assert.equal(repeatJson.characters.length, 3);

    // 10. Restart server and verify alias, retired tombstone, and single active account persist
    await stopServer(srv);
    srv = startIsolatedServer(tmpDir, port);
    await waitForHealth(baseUrl);

    const aliasRes = await fetch(`${baseUrl}/api/admin/accounts/aliases`, {
      headers: { Authorization: `Bearer ${canonUser.token}` },
    });
    assert.equal(aliasRes.status, 200);
    const aliasJson = (await aliasRes.json()) as {
      activeAccountsCount: number;
      aliases: Record<string, string>;
      retiredAccounts: { retiredAccountId: string; canonicalAccountId: string }[];
    };
    assert.equal(aliasJson.activeAccountsCount, 1);
    assert.equal(aliasJson.aliases[oldUser.account.id], canonUser.account.id);
    assert.ok(
      aliasJson.retiredAccounts.some(
        (t) => t.retiredAccountId === oldUser.account.id && t.canonicalAccountId === canonUser.account.id
      )
    );

    const healthRes = await fetch(`${baseUrl}/api/admin/persistence-health`, {
      headers: { Authorization: `Bearer ${canonUser.token}` },
    });
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as {
      accountsCount: number;
      retiredAccountsCount: number;
      accountAliasesCount: number;
    };
    assert.equal(healthJson.accountsCount, 1);
    assert.equal(healthJson.retiredAccountsCount, 1);
    assert.equal(healthJson.accountAliasesCount, 1);
  } finally {
    await stopServer(srv);
    fs.rmSync(tmpDir, { recursive: true, force: true });
    assert.equal(sha256IfExists(path.resolve(process.cwd(), 'data/world-state.json')), realWorldHashBefore);
    assert.equal(sha256IfExists(path.resolve(process.cwd(), 'data/portal-state.json')), realPortalHashBefore);
  }
});

test('Startup duplicate auto-consolidation merges same-Google-UID duplicates while refusing cross-UID merges', async () => {
  const realWorldHashBefore = sha256IfExists(path.resolve(process.cwd(), 'data/world-state.json'));
  const realPortalHashBefore = sha256IfExists(path.resolve(process.cwd(), 'data/portal-state.json'));
  const isoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'er-dup-boot-'));
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  let srv = startIsolatedServer(isoDir, port);

  try {
    await waitForHealth(baseUrl);

    const regA = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'same_owner@example.com',
        username: 'SameOwnerOne',
        password: 'Password123!',
        acceptTerms: true,
      }),
    });
    assert.equal(regA.status, 201);
    const accA = (await regA.json()) as { token: string; account: { id: string } };

    const c1 = await fetch(`${baseUrl}/api/account/characters`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accA.token}` },
      body: JSON.stringify({ name: 'DupCharOne', vocation: 'knight' }),
    });
    assert.equal(c1.status, 201);

    const regB = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'temp_other@example.com',
        username: 'SameOwnerTwo',
        password: 'Password123!',
        acceptTerms: true,
      }),
    });
    assert.equal(regB.status, 201);
    const accB = (await regB.json()) as { token: string; account: { id: string } };

    const c2 = await fetch(`${baseUrl}/api/account/characters`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accB.token}` },
      body: JSON.stringify({ name: 'DupCharTwo', vocation: 'druid' }),
    });
    assert.equal(c2.status, 201);

    const regC = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'distinct_player@example.com',
        username: 'DistinctPlayer',
        password: 'Password123!',
        acceptTerms: true,
      }),
    });
    assert.equal(regC.status, 201);
    const accC = (await regC.json()) as { token: string; account: { id: string } };

    // Stop server and simulate duplicate records sharing exact same googleUid + verified email
    await stopServer(srv);
    const disk = JSON.parse(fs.readFileSync(path.join(isoDir, 'portal-state.json'), 'utf8'));
    disk.accounts[accA.account.id].role = 'admin';
    disk.accounts[accA.account.id].emailVerified = true;
    disk.accounts[accA.account.id].googleUid = 'uid_shared_owner_123';
    disk.accounts[accB.account.id].email = 'same_owner@example.com';
    disk.accounts[accB.account.id].emailVerified = true;
    disk.accounts[accB.account.id].googleUid = 'uid_shared_owner_123';
    // Distinct Google UID account must remain completely untouched
    disk.accounts[accC.account.id].emailVerified = true;
    disk.accounts[accC.account.id].googleUid = 'uid_distinct_owner_456';
    fs.writeFileSync(path.join(isoDir, 'portal-state.json'), JSON.stringify(disk));

    srv = startIsolatedServer(isoDir, port);
    await waitForHealth(baseUrl);

    const aliasRes = await fetch(`${baseUrl}/api/admin/accounts/aliases`, {
      headers: { Authorization: `Bearer ${accA.token}` },
    });
    assert.equal(aliasRes.status, 200);
    const aliasJson = (await aliasRes.json()) as {
      activeAccountsCount: number;
      aliases: Record<string, string>;
      retiredAccounts: { retiredAccountId: string; canonicalAccountId: string }[];
    };
    // accA + accB consolidated to 1, plus accC = 2 active accounts
    assert.equal(aliasJson.activeAccountsCount, 2);
    assert.equal(Object.keys(aliasJson.aliases).length, 1);

    // Canonical account owns BOTH characters
    const meRes = await fetch(`${baseUrl}/api/account/me`, {
      headers: { Authorization: `Bearer ${accA.token}` },
    });
    assert.equal(meRes.status, 200);
    const meJson = (await meRes.json()) as { characters: { name: string }[] };
    assert.equal(meJson.characters.length, 2);
    assert.ok(meJson.characters.some((c) => c.name === 'DupCharOne'));
    assert.ok(meJson.characters.some((c) => c.name === 'DupCharTwo'));

    // Distinct UID account remains separate and intact
    const otherMeRes = await fetch(`${baseUrl}/api/account/me`, {
      headers: { Authorization: `Bearer ${accC.token}` },
    });
    assert.equal(otherMeRes.status, 200);
    const otherMe = (await otherMeRes.json()) as { account: { id: string } };
    assert.equal(otherMe.account.id, accC.account.id);
  } finally {
    await stopServer(srv);
    fs.rmSync(isoDir, { recursive: true, force: true });
    assert.equal(sha256IfExists(path.resolve(process.cwd(), 'data/world-state.json')), realWorldHashBefore);
    assert.equal(sha256IfExists(path.resolve(process.cwd(), 'data/portal-state.json')), realPortalHashBefore);
  }
});
