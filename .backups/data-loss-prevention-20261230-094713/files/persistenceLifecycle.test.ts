import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import test from 'node:test';
import WebSocket from 'ws';
import { evaluateCloudOverwriteGuard, isCandidateNewerThanLocal } from '../shared/cloudSyncGuard.ts';
import { derivePermanentGoogleAccountId } from './portalStore.ts';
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
      // keep polling
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${baseUrl}/api/health`);
}

function startIsolatedServer(dataDir: string, port: number): ChildProcess {
  const tsxBin = path.resolve(process.cwd(), 'node_modules/.bin/tsx');
  const child = spawn(tsxBin, ['server.ts'], {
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
  return child;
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

async function openWs(url: string): Promise<{
  ws: WebSocket;
  nextMessage: (predicate: (m: Record<string, any>) => boolean, timeoutMs?: number) => Promise<Record<string, any>>;
  send: (msg: Record<string, unknown>) => void;
}> {
  const ws = new WebSocket(url);
  const queue: Record<string, any>[] = [];
  const waiters: { pred: (m: Record<string, any>) => boolean; resolve: (m: Record<string, any>) => void }[] = [];

  ws.on('message', (raw) => {
    let msg: Record<string, any>;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    const idx = waiters.findIndex((w) => w.pred(msg));
    if (idx >= 0) {
      const [w] = waiters.splice(idx, 1);
      w.resolve(msg);
    } else {
      queue.push(msg);
    }
  });

  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('WS open timeout')), 5000);
    ws.once('open', () => {
      clearTimeout(t);
      resolve();
    });
    ws.once('error', (err) => {
      clearTimeout(t);
      reject(err);
    });
  });

  const nextMessage = (predicate: (m: Record<string, any>) => boolean, timeoutMs = 6000) => {
    const hitIdx = queue.findIndex(predicate);
    if (hitIdx >= 0) {
      const [hit] = queue.splice(hitIdx, 1);
      return Promise.resolve(hit);
    }
    return new Promise<Record<string, any>>((resolve, reject) => {
      const timer = setTimeout(() => {
        const i = waiters.findIndex((w) => w.resolve === resolve);
        if (i >= 0) waiters.splice(i, 1);
        reject(new Error('WS message timeout'));
      }, timeoutMs);
      waiters.push({
        pred: predicate,
        resolve: (m) => {
          clearTimeout(timer);
          resolve(m);
        },
      });
    });
  };

  return {
    ws,
    nextMessage,
    send: (msg) => ws.send(JSON.stringify(msg)),
  };
}

test('15-scenario permanent player persistence & recovery suite (isolated ER_DATA_DIR)', async () => {
  const realWorldHashBefore = sha256IfExists(path.resolve(process.cwd(), 'data/world-state.json'));
  const realPortalHashBefore = sha256IfExists(path.resolve(process.cwd(), 'data/portal-state.json'));

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'er-persist-test-'));
  const restoreDir = fs.mkdtempSync(path.join(os.tmpdir(), 'er-restore-test-'));
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const wsUrl = `ws://127.0.0.1:${port}/ws`;

  let srv = startIsolatedServer(tmpDir, port);
  try {
    await waitForHealth(baseUrl);

    // Scenario 1: Deterministic permanent Google Account ID derivation + registration + immediate flush
    const gId1 = derivePermanentGoogleAccountId('firebase-uid-test-123');
    const gId2 = derivePermanentGoogleAccountId('firebase-uid-test-123');
    const gIdOther = derivePermanentGoogleAccountId('firebase-uid-other-999');
    assert.equal(gId1, gId2, 'same Google UID must always derive identical permanent Account ID');
    assert.notEqual(gId1, gIdOther, 'different Google UIDs must derive distinct Account IDs');
    assert.match(gId1, /^acc_g_[a-f0-9]{12}$/);

    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'persist_a@example.com',
        username: 'PersistPlayerA',
        password: 'StrongPassword123!',
        acceptTerms: true,
      }),
    });
    assert.equal(regRes.status, 201, 'register should return 201');
    assert.equal(regRes.headers.get('cache-control'), 'no-store, max-age=0', 'dynamic API must send no-store');
    const regJson = (await regRes.json()) as { token: string; account: { id: string; email: string } };
    assert.ok(regJson.token);
    const portalDiskAfterReg = JSON.parse(fs.readFileSync(path.join(tmpDir, 'portal-state.json'), 'utf8'));
    const accountsList = Array.isArray(portalDiskAfterReg.accounts)
      ? portalDiskAfterReg.accounts
      : Object.values(portalDiskAfterReg.accounts || {});
    assert.ok(
      accountsList.some((a: any) => a && a.id === regJson.account.id),
      'registered account must be flushed to disk immediately before response'
    );

    // Scenario 2: Existing account login returns same permanent Account ID
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'persist_a@example.com',
        password: 'StrongPassword123!',
      }),
    });
    assert.equal(loginRes.status, 200);
    const loginJson = (await loginRes.json()) as { token: string; account: { id: string } };
    assert.equal(loginJson.account.id, regJson.account.id);

    // Scenario 3: Character creation, permanent ID, ownership, and idempotent duplicate protection (Scenario 11)
    const createRes = await fetch(`${baseUrl}/api/account/characters`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regJson.token}`,
      },
      body: JSON.stringify({ name: 'PersistHeroA', vocation: 'knight' }),
    });
    assert.equal(createRes.status, 201);
    const createJson = (await createRes.json()) as { character: CharacterData };
    const charA = createJson.character;
    assert.match(charA.id, /^ch_/);
    assert.equal(charA.ownerUid, regJson.account.id);

    // Duplicate retry by same account MUST be idempotent (return existing charA with 200, no duplicate)
    const dupCreateRes = await fetch(`${baseUrl}/api/account/characters`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regJson.token}`,
      },
      body: JSON.stringify({ name: 'PersistHeroA', vocation: 'knight' }),
    });
    assert.equal(dupCreateRes.status, 200);
    const dupCreateJson = (await dupCreateRes.json()) as { character: CharacterData; idempotent?: boolean; characters: unknown[] };
    assert.equal(dupCreateJson.character.id, charA.id);
    assert.equal(dupCreateJson.idempotent, true);
    assert.equal(dupCreateJson.characters.length, 1);

    // Enter game via WebSocket & verify authoritative init
    const conn1 = await openWs(wsUrl);
    conn1.send({ type: 'join', playerId: charA.id, authToken: regJson.token, character: charA });
    const init1 = await conn1.nextMessage((m) => m.type === 'init');
    assert.equal(init1.playerId, charA.id);
    const initialGold = Number(init1.character.gold);

    // Buy potion, unequip/re-equip weapon, accept real starter quest pest_control
    conn1.send({ type: 'shop_buy', itemId: 'health_potion', qty: 1 });
    const syncAfterBuy = await conn1.nextMessage((m) => m.type === 'self_sync' && m.character.gold < initialGold);
    const goldAfterBuy = Number(syncAfterBuy.character.gold);
    assert.ok(goldAfterBuy < initialGold);

    const prevWeapon = syncAfterBuy.character.equipment.weapon as string | undefined;
    if (prevWeapon) {
      conn1.send({ type: 'unequip_slot', slot: 'weapon' });
      const syncUnequip = await conn1.nextMessage((m) => m.type === 'self_sync' && !m.character.equipment.weapon);
      const bpWeapon = (syncUnequip.character.backpack as { uid: string; itemId: string }[]).find(
        (s) => s.itemId === prevWeapon
      );
      assert.ok(bpWeapon);
      conn1.send({ type: 'equip_item', uid: bpWeapon.uid });
      await conn1.nextMessage((m) => m.type === 'self_sync' && m.character.equipment.weapon === prevWeapon);
    }

    conn1.send({ type: 'accept_quest', questId: 'pest_control' });
    await conn1.nextMessage((m) => m.type === 'self_sync' && m.character.quests?.pest_control?.status === 'in_progress');

    // Scenario 10: Rapid simultaneous saves keep strictly monotonic saveSeq without rollback
    conn1.send({ type: 'save_progress' });
    const ack1 = await conn1.nextMessage((m) => m.type === 'save_ack');
    assert.equal(ack1.ok, true);
    const seqAfterSave1 = Number(ack1.character.saveSeq);
    conn1.send({ type: 'save_progress' });
    conn1.send({ type: 'save_progress' });
    const ack2 = await conn1.nextMessage((m) => m.type === 'save_ack' && Number(m.character.saveSeq) > seqAfterSave1);
    const ack3 = await conn1.nextMessage((m) => m.type === 'save_ack' && Number(m.character.saveSeq) > Number(ack2.character.saveSeq));
    assert.ok(Number(ack3.character.saveSeq) >= seqAfterSave1 + 2);

    // Scenario 4: Browser close / abrupt disconnect preserves state & reconnect recovers cleanly
    conn1.ws.terminate();
    await new Promise((r) => setTimeout(r, 300));
    const conn2 = await openWs(wsUrl);
    conn2.send({ type: 'join', playerId: charA.id, authToken: regJson.token, character: charA });
    const init2 = await conn2.nextMessage((m) => m.type === 'init');
    assert.equal(Number(init2.character.gold), goldAfterBuy);
    assert.equal(init2.character.quests?.pest_control?.status, 'in_progress');
    assert.equal(init2.character.equipment?.weapon, prevWeapon);

    // Scenario 5: Normal logout & login again recovery
    conn2.send({ type: 'request_logout', actionId: 'lo_test_1' });
    await conn2.nextMessage((m) => m.type === 'logout_approved');
    conn2.ws.close();
    await new Promise((r) => setTimeout(r, 250));

    // Scenario 6: Full server restart & recovery (plus persistent session token!)
    await stopServer(srv);

    // Verify automated shutdown backup exists in isolated tmpDir/auto-backups
    const autoBackupsDir = path.join(tmpDir, 'auto-backups');
    assert.ok(fs.existsSync(autoBackupsDir), 'auto-backups directory should be created on startup/shutdown');
    const backupDirs = fs.readdirSync(autoBackupsDir).sort();
    assert.ok(backupDirs.length >= 1, 'at least one automated backup snapshot must exist');

    // Scenario 13: Inject an orphaned character belonging to acc.id missing from characterIds
    const worldJson = JSON.parse(fs.readFileSync(path.join(tmpDir, 'world-state.json'), 'utf8'));
    const orphanId = 'ch_orphan_recover_1';
    worldJson.sessions[orphanId] = {
      ...worldJson.sessions[charA.id],
      id: orphanId,
      name: 'OrphanHero',
      ownerUid: regJson.account.id,
      level: 7,
      xp: 3500,
    };
    fs.writeFileSync(path.join(tmpDir, 'world-state.json'), JSON.stringify(worldJson, null, 2));

    srv = startIsolatedServer(tmpDir, port);
    await waitForHealth(baseUrl);

    const meRes = await fetch(`${baseUrl}/api/account/me`, {
      headers: { Authorization: `Bearer ${regJson.token}` },
    });
    assert.equal(meRes.status, 200, 'existing auth token should survive server restart');
    const meJson = (await meRes.json()) as { characters: { id: string; name: string }[] };
    assert.ok(meJson.characters.some((c) => c.id === charA.id && c.name === 'PersistHeroA'));
    assert.ok(
      meJson.characters.some((c) => c.id === orphanId && c.name === 'OrphanHero'),
      'orphaned character matching ownerUid must be detected and reconciled automatically'
    );

    // Reconnect in-game after restart and verify exact gold/quest/saveSeq
    const conn3 = await openWs(wsUrl);
    conn3.send({ type: 'join', playerId: charA.id, authToken: regJson.token, character: charA });
    const init3 = await conn3.nextMessage((m) => m.type === 'init');
    assert.equal(Number(init3.character.gold), goldAfterBuy);
    assert.equal(init3.character.quests?.pest_control?.status, 'in_progress');
    assert.ok(Number(init3.character.saveSeq) >= Number(ack3.character.saveSeq));
    conn3.ws.close();

    // Scenario 12: Dev & Shared configuration consistency endpoint matches firebase-applet-config.json
    const fbCfg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8'));
    const envRes = await fetch(`${baseUrl}/api/portal/environment`);
    assert.equal(envRes.status, 200);
    const envJson = (await envRes.json()) as {
      firebaseProjectId: string;
      firestoreDatabaseId: string;
      authDomain: string;
    };
    assert.equal(envJson.firebaseProjectId, fbCfg.projectId);
    assert.equal(envJson.firestoreDatabaseId, fbCfg.firestoreDatabaseId);
    assert.equal(envJson.authDomain, fbCfg.authDomain);

    // Scenario 14: Cross-account tampering & unauthorized admin access prevention
    const regB = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'persist_b@example.com',
        username: 'PersistPlayerB',
        password: 'StrongPassword456!',
        acceptTerms: true,
      }),
    });
    assert.equal(regB.status, 201);
    const bJson = (await regB.json()) as { token: string; account: { id: string } };

    assert.equal(
      (await fetch(`${baseUrl}/api/account/characters/${charA.id}/save`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${bJson.token}` },
      })).status,
      404
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/account/characters/${charA.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${bJson.token}` },
      })).status,
      404
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/admin/persistence-health`, {
        headers: { Authorization: `Bearer ${bJson.token}` },
      })).status,
      403,
      'non-admin must not access persistence health telemetry'
    );

    const stealSync = await fetch(`${baseUrl}/api/account/characters/sync-cloud`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bJson.token}` },
      body: JSON.stringify({ cloudCharacters: [{ ...charA, level: 99, xp: 9999999, saveSeq: 999 }] }),
    });
    const stealSyncJson = (await stealSync.json()) as { characters: { id: string }[] };
    assert.equal(stealSyncJson.characters.some((c) => c.id === charA.id), false);

    const connAttack = await openWs(wsUrl);
    connAttack.send({ type: 'join', playerId: charA.id, authToken: bJson.token, character: charA });
    const kicked = await connAttack.nextMessage((m) => m.type === 'kicked');
    assert.ok(String(kicked.reason).toLowerCase().includes('mismatch'));
    connAttack.ws.close();

    // Scenario 8 & 9: Cloud overwrite / stale save rejection + recovery when newer saveSeq arrives
    assert.equal(
      evaluateCloudOverwriteGuard({
        existing: { level: 12, xp: 15000, bankGold: 5000, blessings: 2, depot: [{ uid: 'd1', itemId: 'rope', qty: 1 }], saveSeq: 20 },
        incoming: { level: 12, xp: 15000, bankGold: 5000, blessings: 2, depot: [{ uid: 'd1', itemId: 'rope', qty: 1 }], saveSeq: 19 },
        confirmedSeq: 20,
      }).allowed,
      false
    );
    assert.equal(
      evaluateCloudOverwriteGuard({
        existing: { level: 10, xp: 9000, saveSeq: 5 },
        incoming: { level: 1, xp: 0, backpack: [], saveSeq: 0 },
        confirmedSeq: 5,
      }).allowed,
      false
    );
    assert.equal(
      isCandidateNewerThanLocal(
        { name: 'Hero', skills: charA.skills, equipment: {}, backpack: [], level: 5, xp: 1000, saveSeq: 3 } as Partial<CharacterData>,
        { name: 'Hero', skills: charA.skills, equipment: {}, backpack: [], level: 5, xp: 1000, saveSeq: 4 } as Partial<CharacterData>
      ),
      false
    );
    assert.equal(
      isCandidateNewerThanLocal(
        { name: 'Hero', skills: charA.skills, equipment: {}, backpack: [], level: 5, xp: 1200, saveSeq: 5 } as Partial<CharacterData>,
        { name: 'Hero', skills: charA.skills, equipment: {}, backpack: [], level: 5, xp: 1000, saveSeq: 4 } as Partial<CharacterData>
      ),
      true
    );

    // Scenario 15: Website directory, case-insensitive profile, highscores, summary & guest exclusion
    const guestId = 'guest_ephemeral99';
    const connGuest = await openWs(wsUrl);
    connGuest.send({ type: 'join', playerId: guestId, character: { id: guestId, name: 'GhostGuest', vocation: 'druid' } });
    await connGuest.nextMessage((m) => m.type === 'init');
    connGuest.ws.close();

    const dirJson = (await (await fetch(`${baseUrl}/api/characters`)).json()) as { characters: { id: string }[] };
    assert.ok(dirJson.characters.some((c) => c.id === charA.id));
    assert.equal(dirJson.characters.some((c) => c.id === guestId), false);

    const profileRes = await fetch(`${baseUrl}/api/characters/persistheroa`);
    assert.equal(profileRes.status, 200);
    const profileJson = (await profileRes.json()) as { profile: { id: string; equipment: { weapon?: string } } };
    assert.equal(profileJson.profile.id, charA.id);
    assert.equal(profileJson.profile.equipment.weapon, prevWeapon);

    const hsJson = (await (await fetch(`${baseUrl}/api/highscores?category=experience`)).json()) as {
      entries: { characterId: string }[];
    };
    assert.ok(hsJson.entries.some((e) => e.characterId === charA.id));

    // Scenario 7: Restore latest automated backup snapshot into a brand-new isolated container dir and verify recovery
    await stopServer(srv);
    const latestBackup = fs.readdirSync(autoBackupsDir).sort().at(-1)!;
    const backupSrc = path.join(autoBackupsDir, latestBackup);
    for (const f of fs.readdirSync(backupSrc)) {
      fs.copyFileSync(path.join(backupSrc, f), path.join(restoreDir, f));
    }
    const restorePort = await getFreePort();
    const restoreBase = `http://127.0.0.1:${restorePort}`;
    srv = startIsolatedServer(restoreDir, restorePort);
    await waitForHealth(restoreBase);
    const restoredProfile = await fetch(`${restoreBase}/api/characters/persistheroa`);
    assert.equal(restoredProfile.status, 200, 'backup restoration into fresh container dir must recover character');

    // Verify rules & blueprint support Forgotten Cathedral floors (-4, -5) & new zones
    const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    assert.ok(rulesText.includes("data.get('floor', 0) >= -5"));
    assert.ok(rulesText.includes("'aetherport'") && rulesText.includes("'darkwood_forest'"));
    const bp = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8'));
    assert.ok(bp.entities.Character.properties.zone.enum.includes('aetherport'));
    assert.ok(String(bp.entities.Character.properties.floor.description).includes('-5'));

    // Guarantee real production data/ was NEVER touched
    assert.equal(sha256IfExists(path.resolve(process.cwd(), 'data/world-state.json')), realWorldHashBefore);
    assert.equal(sha256IfExists(path.resolve(process.cwd(), 'data/portal-state.json')), realPortalHashBefore);
  } finally {
    await stopServer(srv);
    fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.rmSync(restoreDir, { recursive: true, force: true });
  }
});
