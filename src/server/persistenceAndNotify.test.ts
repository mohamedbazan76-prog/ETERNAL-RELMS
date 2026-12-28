import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import test from 'node:test';
import WebSocket from 'ws';
import {
  clearAdminNotificationCooldowns,
  getAdminPlayerNotificationSummary,
  maskAccountIdentifier,
  recordAdminPlayerNotification,
} from './portalStore.ts';
import type { CharacterData } from '../shared/gameData.ts';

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

async function waitForHealth(baseUrl: string, timeoutMs = 25_000): Promise<void> {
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
      ADMIN_PASSCODE: 'test-admin-pass-1234',
    },
    stdio: ['ignore', 'ignore', 'ignore'],
  });
}

async function stopServer(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null) return;
  child.kill('SIGTERM');
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        // ignore
      }
      resolve();
    }, 5000);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

async function joinWsAndGetInit(
  wsUrl: string,
  payload: Record<string, unknown>
): Promise<{ playerId: string; character: CharacterData }> {
  return await new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const timer = setTimeout(() => {
      ws.close();
      reject(new Error('WS init timeout'));
    }, 10_000);
    ws.on('open', () => {
      ws.send(JSON.stringify(payload));
    });
    ws.on('message', (data) => {
      const msg = JSON.parse(String(data)) as Record<string, unknown>;
      if (msg.type === 'init') {
        clearTimeout(timer);
        const out = {
          playerId: String(msg.playerId),
          character: msg.character as CharacterData,
        };
        ws.close();
        resolve(out);
      } else if (msg.type === 'kicked') {
        clearTimeout(timer);
        ws.close();
        reject(new Error(`WS kicked: ${String(msg.reason)}`));
      }
    });
    ws.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

test('maskAccountIdentifier masks emails, guest IDs, and generic identifiers safely', () => {
  assert.equal(maskAccountIdentifier('alice.smith@example.com'), 'al***h@example.com');
  assert.equal(maskAccountIdentifier('ab@domain.org'), 'a***@domain.org');
  assert.equal(maskAccountIdentifier('guest_a1b2c3d4'), 'guest_a1***d4');
  assert.equal(maskAccountIdentifier('usr123456'), 'us***56');
  assert.equal(maskAccountIdentifier(''), 'unknown');
});

test('recordAdminPlayerNotification rate-limits duplicates and skips admin login alerts', () => {
  clearAdminNotificationCooldowns();
  const base = getAdminPlayerNotificationSummary().totalAlertsToday;

  const adminLogin = recordAdminPlayerNotification({
    event: 'player_login_alert',
    identifier: 'owner@example.com',
    loginMethod: 'google',
    isNewAccount: false,
    isAdmin: true,
    detail: 'Owner logged in',
    dedupeKey: 'acc_admin_test',
  });
  assert.equal(adminLogin, null);

  const first = recordAdminPlayerNotification({
    event: 'new_account_alert',
    identifier: 'newplayer@example.com',
    loginMethod: 'email_password',
    isNewAccount: true,
    isAdmin: false,
    detail: 'New player registered',
    dedupeKey: 'acc_new_unit_1',
    cooldownMs: 30_000,
  });
  assert.ok(first);
  assert.equal(first.maskedAccount, 'ne***r@example.com');
  assert.equal(first.loginMethod, 'email_password');
  assert.equal(first.isNewAccount, true);
  assert.equal(first.isAdminNotification, true);

  const duplicate = recordAdminPlayerNotification({
    event: 'new_account_alert',
    identifier: 'newplayer@example.com',
    loginMethod: 'email_password',
    isNewAccount: true,
    isAdmin: false,
    detail: 'Duplicate retry',
    dedupeKey: 'acc_new_unit_1',
    cooldownMs: 30_000,
  });
  assert.equal(duplicate, null);

  const summary = getAdminPlayerNotificationSummary();
  assert.ok(summary.totalAlertsToday >= base + 1);
});

test('Part A & Part B end-to-end: guest & unverified persistence across restart + masked admin alerts', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'er-persist-notify-'));
  const port1 = await getFreePort();
  const base1 = `http://127.0.0.1:${port1}`;
  const ws1 = `ws://127.0.0.1:${port1}/ws`;
  let srv = startIsolatedServer(tempDir, port1);

  try {
    await waitForHealth(base1);

    // 1. Create a guest hero & join
    const guestId = 'guest_t3st99ab';
    const guestJoin1 = await joinWsAndGetInit(ws1, {
      type: 'join',
      playerId: guestId,
      character: {
        id: guestId,
        name: 'GuestWanderer',
        vocation: 'paladin',
      },
    });
    assert.equal(guestJoin1.playerId, guestId);
    assert.equal(guestJoin1.character.name, 'GuestWanderer');
    assert.equal(guestJoin1.character.vocation, 'paladin');
    const guestStartGold = guestJoin1.character.gold;
    const guestStartLevel = guestJoin1.character.level;

    // 2. Register an unverified email/password player account & create a hero
    const regRes = await fetch(`${base1}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'unverified.player@example.com',
        username: 'PlainHero',
        password: 'Password123!',
        acceptTerms: true,
      }),
    });
    assert.equal(regRes.status, 201);
    const regJson = (await regRes.json()) as {
      token: string;
      account: { id: string; emailVerified: boolean; role: string };
    };
    assert.equal(regJson.account.emailVerified, false);
    assert.equal(regJson.account.role, 'player');

    const charRes = await fetch(`${base1}/api/account/characters`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regJson.token}`,
      },
      body: JSON.stringify({
        name: 'UnverifiedKnight',
        vocation: 'knight',
      }),
    });
    assert.equal(charRes.status, 201);
    const charJson = (await charRes.json()) as { character: CharacterData };
    const unverifiedCharId = charJson.character.id;

    // Log out and log back in as the unverified player
    await fetch(`${base1}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${regJson.token}` },
    });
    const loginRes = await fetch(`${base1}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'unverified.player@example.com',
        password: 'Password123!',
      }),
    });
    assert.equal(loginRes.status, 200);
    const loginJson = (await loginRes.json()) as {
      token: string;
      characters: { id: string; name: string }[];
    };
    assert.ok(loginJson.characters.some((c) => c.id === unverifiedCharId));

    // Attempt stray resetCharacter wipe on guest hero — must NOT wipe!
    const guestJoinResetAttempt = await joinWsAndGetInit(ws1, {
      type: 'join',
      playerId: guestId,
      resetCharacter: true,
      character: {
        id: guestId,
        name: 'ShouldNotReplace',
        vocation: 'sorcerer',
      },
    });
    assert.equal(guestJoinResetAttempt.character.name, 'GuestWanderer');
    assert.equal(guestJoinResetAttempt.character.vocation, 'paladin');

    // 3. Full server restart!
    await stopServer(srv);
    const port2 = await getFreePort();
    const base2 = `http://127.0.0.1:${port2}`;
    const ws2 = `ws://127.0.0.1:${port2}/ws`;
    srv = startIsolatedServer(tempDir, port2);
    await waitForHealth(base2);

    // Confirm guest hero survived restart with exact same data
    const guestJoin2 = await joinWsAndGetInit(ws2, {
      type: 'join',
      playerId: guestId,
      character: {
        id: guestId,
        name: 'GuestWanderer',
        vocation: 'paladin',
      },
    });
    assert.equal(guestJoin2.character.name, 'GuestWanderer');
    assert.equal(guestJoin2.character.level, guestStartLevel);
    assert.equal(guestJoin2.character.gold, guestStartGold);

    // Confirm unverified player account & hero survived restart
    const loginAfterRestart = await fetch(`${base2}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'unverified.player@example.com',
        password: 'Password123!',
      }),
    });
    assert.equal(loginAfterRestart.status, 200);
    const login2Json = (await loginAfterRestart.json()) as {
      token: string;
      characters: { id: string; name: string; vocation: string }[];
    };
    const foundHero = login2Json.characters.find((c) => c.id === unverifiedCharId);
    assert.ok(foundHero);
    assert.equal(foundHero.name, 'UnverifiedKnight');
    assert.equal(foundHero.vocation, 'knight');

    // 4. Register & claim admin in isolated test server, verify no admin login alert & inspect alerts
    const adminReg = await fetch(`${base2}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin.tester@example.com',
        username: 'AdminTester',
        password: 'AdminPassword123!',
        acceptTerms: true,
      }),
    });
    assert.equal(adminReg.status, 201);
    const adminRegJson = (await adminReg.json()) as { token: string };

    const claimRes = await fetch(`${base2}/api/admin/claim`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminRegJson.token}`,
      },
      body: JSON.stringify({ passcode: 'test-admin-pass-1234' }),
    });
    assert.equal(claimRes.status, 200);
    const claimJson = (await claimRes.json()) as { token: string };

    // Admin login should NOT add a player_login_alert
    const ovBeforeRes = await fetch(`${base2}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${claimJson.token}` },
    });
    assert.equal(ovBeforeRes.status, 200);
    const ovBefore = (await ovBeforeRes.json()) as {
      playerNotifications: {
        newAccountsToday: number;
        guestCreatesToday: number;
        nonAdminLoginsToday: number;
        recentAlerts: { event: string; maskedAccount?: string; actor: string; loginMethod?: string }[];
      };
    };

    const adminLoginRes = await fetch(`${base2}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin.tester@example.com',
        password: 'AdminPassword123!',
      }),
    });
    assert.equal(adminLoginRes.status, 200);

    const ovAfterRes = await fetch(`${base2}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${claimJson.token}` },
    });
    assert.equal(ovAfterRes.status, 200);
    const ovAfter = (await ovAfterRes.json()) as typeof ovBefore;

    assert.equal(
      ovAfter.playerNotifications.nonAdminLoginsToday,
      ovBefore.playerNotifications.nonAdminLoginsToday,
      'Admin login must NOT increment non-admin login alerts'
    );
    assert.ok(ovAfter.playerNotifications.newAccountsToday >= 1);
    assert.ok(ovAfter.playerNotifications.guestCreatesToday >= 1);
    assert.ok(ovAfter.playerNotifications.nonAdminLoginsToday >= 1);

    // Ensure raw unverified email is NEVER exposed in recent alert actor / maskedAccount
    for (const alert of ovAfter.playerNotifications.recentAlerts) {
      assert.ok(
        !alert.actor.includes('unverified.player@example.com'),
        `Raw email leaked in actor: ${alert.actor}`
      );
      assert.ok(
        !(alert.maskedAccount || '').includes('unverified.player@example.com'),
        `Raw email leaked in maskedAccount: ${alert.maskedAccount}`
      );
    }

    const auditRes = await fetch(`${base2}/api/admin/audit-logs?limit=50`, {
      headers: { Authorization: `Bearer ${claimJson.token}` },
    });
    assert.equal(auditRes.status, 200);
    const auditJson = (await auditRes.json()) as {
      logs: { event: string; isAdminNotification?: boolean; maskedAccount?: string }[];
    };
    assert.ok(auditJson.logs.some((l) => l.event === 'new_guest_alert' && l.isAdminNotification));
    assert.ok(auditJson.logs.some((l) => l.event === 'new_account_alert' && l.isAdminNotification));
    assert.ok(auditJson.logs.some((l) => l.event === 'player_login_alert' && l.isAdminNotification));
  } finally {
    await stopServer(srv);
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
