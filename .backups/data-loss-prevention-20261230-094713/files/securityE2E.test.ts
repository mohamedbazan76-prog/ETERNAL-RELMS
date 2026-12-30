import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import test from 'node:test';
import WebSocket from 'ws';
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
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for ${baseUrl}/api/health`);
}

function startIsolatedServer(dataDir: string, port: number, adminPasscode: string): ChildProcess {
  const tsxBin = path.resolve(process.cwd(), 'node_modules/.bin/tsx');
  return spawn(tsxBin, ['server.ts'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: 'production',
      ER_ENVIRONMENT_ID: 'isolated-test',
      PORT: String(port),
      ER_DATA_DIR: dataDir,
      ER_DISABLE_VITE: '1',
      ER_GCS_BACKUP_BUCKET: '',
      ADMIN_PASSCODE: adminPasscode,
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

interface WsClient {
  ws: WebSocket;
  messages: Record<string, any>[];
  waitFor: (predicate: (m: Record<string, any>) => boolean, timeoutMs?: number) => Promise<Record<string, any>>;
  send: (obj: Record<string, unknown>) => void;
  close: () => Promise<void>;
}

async function connectWs(wsUrl: string): Promise<WsClient> {
  const ws = new WebSocket(wsUrl);
  const messages: Record<string, any>[] = [];
  const waiters: Array<{ pred: (m: Record<string, any>) => boolean; resolve: (m: Record<string, any>) => void }> = [];

  ws.on('message', (raw) => {
    try {
      const parsed = JSON.parse(String(raw)) as Record<string, any>;
      messages.push(parsed);
      for (let i = waiters.length - 1; i >= 0; i--) {
        if (waiters[i].pred(parsed)) {
          const w = waiters.splice(i, 1)[0];
          w.resolve(parsed);
        }
      }
    } catch {
      // ignore non-json
    }
  });

  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', (err) => reject(err));
  });

  return {
    ws,
    messages,
    waitFor(predicate, timeoutMs = 4000) {
      const existing = messages.find(predicate);
      if (existing) return Promise.resolve(existing);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error('Timed out waiting for matching WS message'));
        }, timeoutMs);
        waiters.push({
          pred: predicate,
          resolve: (m) => {
            clearTimeout(timer);
            resolve(m);
          },
        });
      });
    },
    send(obj) {
      ws.send(JSON.stringify(obj));
    },
    async close() {
      if (ws.readyState === WebSocket.CLOSED) return;
      await new Promise<void>((resolve) => {
        ws.once('close', () => resolve());
        ws.close();
      });
    },
  };
}

test('Isolated E2E security & restart-persistence suite', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'er-sec-e2e-'));
  const adminPass = `ephemeral-${crypto.randomBytes(12).toString('hex')}`;
  const port1 = await getFreePort();
  const base1 = `http://127.0.0.1:${port1}`;
  const ws1 = `ws://127.0.0.1:${port1}/ws`;
  let srv = startIsolatedServer(tempDir, port1, adminPass);

  try {
    await waitForHealth(base1);

    // 1. Security headers + unauthenticated access denials
    const healthRes = await fetch(`${base1}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-powered-by'), null);
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');

    for (const [method, endpoint] of [
      ['POST', '/api/premium/refresh'],
      ['GET', '/api/premium/status'],
      ['GET', '/api/admin/orders'],
      ['GET', '/api/admin/players'],
      ['POST', '/api/guilds'],
    ] as const) {
      const r = await fetch(`${base1}${endpoint}`, { method });
      assert.equal(r.status, 401, `${method} ${endpoint} must require auth`);
    }

    // 2. Register isolated test accounts A (Alice), B (Bob), C (Charlie)
    const registerUser = async (email: string, username: string) => {
      const r = await fetch(`${base1}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          username,
          password: 'SafeTestPassword!9',
          acceptTerms: true,
        }),
      });
      assert.equal(r.status, 201);
      return (await r.json()) as { token: string; account: { id: string; role: string } };
    };

    const alice = await registerUser('alice.sec@test.local', 'AliceSec');
    const bob = await registerUser('bob.sec@test.local', 'BobSec');
    const charlie = await registerUser('charlie.sec@test.local', 'CharlieSec');
    assert.equal(alice.account.role, 'player');

    const createChar = async (token: string, name: string, vocation: string) => {
      const r = await fetch(`${base1}/api/account/characters`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name, vocation }),
      });
      assert.equal(r.status, 201);
      return (await r.json()) as { character: CharacterData };
    };

    const aliceChar = (await createChar(alice.token, 'AliceHero', 'sorcerer')).character;
    const bobChar = (await createChar(bob.token, 'BobHero', 'knight')).character;
    const charlieChar = (await createChar(charlie.token, 'CharlieHero', 'paladin')).character;

    // 3. Cross-player character access blocked (WS + HTTP RT + save endpoint)
    const crossWs = await connectWs(ws1);
    crossWs.send({ type: 'join', playerId: bobChar.id, authToken: alice.token, character: { name: 'Hijack' } });
    const kickMsg = await crossWs.waitFor((m) => m.type === 'kicked');
    assert.match(String(kickMsg.reason), /mismatch/i);
    await crossWs.close();

    const crossRt = await fetch(`${base1}/api/rt/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerId: bobChar.id, authToken: alice.token }),
    });
    assert.equal(crossRt.status, 403);

    const crossSave = await fetch(`${base1}/api/account/characters/${encodeURIComponent(bobChar.id)}/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${alice.token}` },
      body: JSON.stringify({ level: 99, gold: 999999 }),
    });
    assert.ok(crossSave.status === 403 || crossSave.status === 404);

    // 4. Bob creates an authoritative guild; Alice cannot spoof guild or read private guild chat
    const guildRes = await fetch(`${base1}/api/guilds`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bob.token}` },
      body: JSON.stringify({
        charId: bobChar.id,
        name: 'BobSecretGuard',
        tag: 'BSG',
        description: 'Private test guild',
      }),
    });
    assert.equal(guildRes.status, 201);
    const guildJson = (await guildRes.json()) as { guild: { id: string; tag: string } };

    // Alice cannot access Bob's guild bank
    const bankPeek = await fetch(`${base1}/api/guilds/${encodeURIComponent(guildJson.guild.id)}/bank`, {
      headers: { Authorization: `Bearer ${alice.token}` },
    });
    assert.equal(bankPeek.status, 403);

    // Connect Alice, Bob, Charlie via WebSocket
    const aliceWs = await connectWs(ws1);
    aliceWs.send({ type: 'join', playerId: aliceChar.id, authToken: alice.token, character: { name: 'AliceHero' } });
    const aliceInit = await aliceWs.waitFor((m) => m.type === 'init');
    const aliceStartGold = aliceInit.character.gold as number;

    const bobWs = await connectWs(ws1);
    bobWs.send({ type: 'join', playerId: bobChar.id, authToken: bob.token, character: { name: 'BobHero' } });
    const bobInit = await bobWs.waitFor((m) => m.type === 'init');
    assert.equal(bobInit.character.guildId, guildJson.guild.id);
    assert.equal(bobInit.character.guildTag, 'BSG');

    const charlieWs = await connectWs(ws1);
    charlieWs.send({ type: 'join', playerId: charlieChar.id, authToken: charlie.token, character: { name: 'CharlieHero' } });
    await charlieWs.waitFor((m) => m.type === 'init');

    // Alice tries spoofing Bob's guild via update_guild
    aliceWs.send({ type: 'update_guild', guildId: guildJson.guild.id, guildTag: 'BSG' });
    await new Promise((r) => setTimeout(r, 120));

    // Bob sends private guild chat; Bob receives it, Alice MUST NOT
    const secretText = `secret-guild-code-${crypto.randomBytes(6).toString('hex')}`;
    bobWs.send({ type: 'chat', channel: 'guild', text: secretText });
    const bobGotChat = await bobWs.waitFor((m) => m.type === 'chat' && m.message?.text === secretText);
    assert.equal(bobGotChat.message.channel, 'guild');
    await new Promise((r) => setTimeout(r, 200));
    const aliceLeaked = aliceWs.messages.some((m) => m.type === 'chat' && m.message?.text === secretText);
    assert.equal(aliceLeaked, false, 'Alice must not receive Bob private guild chat');

    // 5. Party invite enforcement: Bob invites Charlie; Alice CANNOT force-join Bob's party
    bobWs.send({ type: 'party_invite', targetId: charlieChar.id });
    const charlieInvite = await charlieWs.waitFor((m) => m.type === 'party_invite_received');
    const bobPartyId = String(charlieInvite.partyId);

    aliceWs.send({ type: 'party_accept', partyId: bobPartyId });
    await new Promise((r) => setTimeout(r, 150));
    const bobPartyState1 = [...bobWs.messages].reverse().find((m) => m.type === 'party_update' && m.party);
    const members1 = (bobPartyState1?.party?.members || []).map((x: { id: string }) => x.id);
    assert.equal(members1.includes(aliceChar.id), false, 'Uninvited Alice must not join party');

    // Invited Charlie CAN accept
    charlieWs.send({ type: 'party_accept', partyId: bobPartyId });
    const bobPartyState2 = await bobWs.waitFor(
      (m) => m.type === 'party_update' && Array.isArray(m.party?.members) && m.party.members.some((x: { id: string }) => x.id === charlieChar.id)
    );
    assert.equal(bobPartyState2.party.members.length, 2);

    // 6. Bank / gold manipulation attempts fail safely
    for (const badAmt of [-500, 0, 'NaN', 'Infinity', 999_999_999_999, 50_000]) {
      aliceWs.send({ type: 'bank_deposit', amount: badAmt });
      aliceWs.send({ type: 'bank_withdraw', amount: badAmt });
    }
    await new Promise((r) => setTimeout(r, 150));

    // 7. Malformed JSON, duplicate join, and oversized frame (>64KiB) handled safely
    aliceWs.ws.send('null');
    aliceWs.ws.send('[]');
    aliceWs.ws.send('"just-a-string"');
    aliceWs.ws.send(JSON.stringify({ type: 12345 }));
    aliceWs.send({ type: 'join', playerId: charlieChar.id, authToken: charlie.token });
    await new Promise((r) => setTimeout(r, 120));
    // Server still responds to legitimate ping
    aliceWs.send({ type: 'ping', clientTime: Date.now() });
    await aliceWs.waitFor((m) => m.type === 'pong');

    // Oversized frame > 64 KiB should close the offending socket without crashing server
    const bigWs = await connectWs(ws1);
    const bigClosed = new Promise<number>((resolve) => bigWs.ws.once('close', (code) => resolve(code)));
    bigWs.ws.send('x'.repeat(70 * 1024));
    const closeCode = await bigClosed;
    assert.equal(closeCode, 1009, 'Oversized WS frame must close with 1009 Message Too Big');

    // 8. HTTP realtime fallback token enforcement + poll rate limit
    const rtBad = await fetch(`${base1}/api/rt/poll`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerId: aliceChar.id, httpToken: 'wrong' }),
    });
    assert.equal(rtBad.status, 401);

    const rtChar = (await createChar(charlie.token, 'CharlieRt', 'druid')).character;
    const rtJoinRes = await fetch(`${base1}/api/rt/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerId: rtChar.id, authToken: charlie.token }),
    });
    assert.equal(rtJoinRes.status, 200);
    const rtJoin = (await rtJoinRes.json()) as { playerId: string; httpToken: string };
    let saw429 = false;
    for (let i = 0; i < 36; i++) {
      const pr = await fetch(`${base1}/api/rt/poll`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId: rtJoin.playerId, httpToken: rtJoin.httpToken, actions: [] }),
      });
      if (pr.status === 429) {
        saw429 = true;
        break;
      }
    }
    assert.equal(saw429, true, 'HTTP /api/rt/poll must rate-limit floods with 429');

    // 9. Authorization checks for normal player vs admin
    assert.equal(
      (await fetch(`${base1}/api/admin/orders`, { headers: { Authorization: `Bearer ${alice.token}` } })).status,
      403
    );
    assert.equal(
      (await fetch(`${base1}/api/admin/players`, { headers: { Authorization: `Bearer ${alice.token}` } })).status,
      403
    );
    assert.equal(
      (
        await fetch(`${base1}/api/admin/claim`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${alice.token}` },
          body: JSON.stringify({ passcode: 'wrong-pass' }),
        })
      ).status,
      403
    );

    const adminClaim = await fetch(`${base1}/api/admin/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bob.token}` },
      body: JSON.stringify({ passcode: adminPass }),
    });
    assert.equal(adminClaim.status, 200);
    const adminJson = (await adminClaim.json()) as { token: string; account: { role: string } };
    assert.equal(adminJson.account.role, 'admin');

    const ordersRes = await fetch(`${base1}/api/admin/orders`, {
      headers: { Authorization: `Bearer ${adminJson.token}` },
    });
    assert.equal(ordersRes.status, 200);
    const playersRes = await fetch(`${base1}/api/admin/players`, {
      headers: { Authorization: `Bearer ${adminJson.token}` },
    });
    assert.equal(playersRes.status, 200);

    // Alice still has exact starting gold
    aliceWs.send({ type: 'save_progress' });
    await aliceWs.close();
    await bobWs.close();
    await charlieWs.close();

    // Verify security audit events recorded in isolated audit log
    const auditText = fs.readFileSync(path.join(tempDir, 'audit-log.jsonl'), 'utf8');
    assert.match(auditText, /ws_auth_mismatch/);
    assert.match(auditText, /ws_guild_spoof_rejected/);
    assert.match(auditText, /ws_party_force_join_rejected/);

    // 10. Clean server restart persistence test
    await stopServer(srv);
    const port2 = await getFreePort();
    const base2 = `http://127.0.0.1:${port2}`;
    const ws2 = `ws://127.0.0.1:${port2}/ws`;
    srv = startIsolatedServer(tempDir, port2, adminPass);
    await waitForHealth(base2);

    const bobWs2 = await connectWs(ws2);
    bobWs2.send({ type: 'join', playerId: bobChar.id, authToken: bob.token, character: { name: 'BobHero' } });
    const bobInit2 = await bobWs2.waitFor((m) => m.type === 'init');
    assert.equal(bobInit2.character.id, bobChar.id);
    assert.equal(bobInit2.character.name, 'BobHero');
    assert.equal(bobInit2.character.vocation, 'knight');
    assert.equal(bobInit2.character.level, bobInit.character.level);
    assert.equal(bobInit2.character.xp, bobInit.character.xp);
    assert.equal(bobInit2.character.gold, bobInit.character.gold);
    assert.equal(bobInit2.character.bankGold || 0, bobInit.character.bankGold || 0);
    assert.equal(bobInit2.character.guildId, guildJson.guild.id);
    assert.equal(bobInit2.character.guildTag, 'BSG');
    assert.deepEqual(bobInit2.character.depot || [], bobInit.character.depot || []);
    assert.equal(bobInit2.character.backpack.length, bobInit.character.backpack.length);
    await bobWs2.close();

    const aliceWs2 = await connectWs(ws2);
    aliceWs2.send({ type: 'join', playerId: aliceChar.id, authToken: alice.token, character: { name: 'AliceHero' } });
    const aliceInit2 = await aliceWs2.waitFor((m) => m.type === 'init');
    assert.equal(aliceInit2.character.gold, aliceStartGold);
    assert.equal(aliceInit2.character.guildId || '', '');
    await aliceWs2.close();
  } finally {
    await stopServer(srv);
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
