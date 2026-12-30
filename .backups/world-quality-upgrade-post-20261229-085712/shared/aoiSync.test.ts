import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyWorldDeltaPacket,
  computeWorldDeltaPacket,
  createAoiTracker,
  seedAoiTracker,
} from './aoiSync.ts';
import {
  computeReconnectDelayMs,
  measurePingSummary,
  shouldSwitchToHttpFallback,
} from './reconnectPolicy.ts';
import type { NetworkMonster, NetworkPlayer } from './gameData.ts';

function makePlayer(id: string, x: number, z: number, floor: 0 | -1 | -2 | -3 = 0): NetworkPlayer {
  return {
    id,
    name: id,
    vocation: 'knight',
    level: 10,
    hp: 200,
    maxHp: 200,
    mp: 50,
    maxMp: 50,
    x,
    z,
    rotY: 0,
    moving: false,
    zone: 'eldoria',
    floor,
    pvpEnabled: true,
    skull: 'none',
    skullUntil: 0,
    respawnProtectedUntil: 0,
    inCombat: false,
    disconnected: false,
    partyId: null,
    guildId: '',
    hasteUntil: 0,
    manaShieldUntil: 0,
  };
}

function makeMonster(id: string, x: number, z: number, floor: 0 | -1 | -2 | -3 = 0): NetworkMonster {
  return {
    id,
    templateId: 'rat',
    name: 'Rat',
    level: 1,
    zone: 'eldoria',
    floor,
    hp: 20,
    maxHp: 20,
    x,
    z,
    rotY: 0,
    state: 'idle',
    targetPlayerId: null,
  };
}

test('computeWorldDeltaPacket streams only nearby same-floor entities and emits zero updates when idle', () => {
  const tracker = createAoiTracker(0, 0, 0);
  const selfP = makePlayer('self', 0, 0, 0);
  const nearP = makePlayer('near', 12, 8, 0);
  const farP = makePlayer('far', 250, 0, 0);
  const caveP = makePlayer('cave', 2, 2, -1);

  const mNear = makeMonster('m1', 15, 10, 0);
  const mFar = makeMonster('m2', 220, 10, 0);
  const mCave = makeMonster('m3', 5, 5, -1);

  seedAoiTracker(tracker, [selfP, nearP], [mNear], 0, 0, 0);

  // Idle tick: nothing moved or changed => returns null (0 bytes!)
  const idleDelta = computeWorldDeltaPacket({
    tracker,
    selfId: 'self',
    selfX: 0,
    selfZ: 0,
    selfFloor: 0,
    allPlayers: [selfP, nearP, farP, caveP],
    allMonsters: [mNear, mFar, mCave],
    effects: [],
    serverTime: 1000,
  });
  assert.equal(idleDelta, null);

  // Move nearby monster slightly & advance far monster -> only near monster emitted!
  const mNearMoved = { ...mNear, x: 16, hp: 14 };
  const mFarMoved = { ...mFar, x: 222 };
  const activeDelta = computeWorldDeltaPacket({
    tracker,
    selfId: 'self',
    selfX: 0,
    selfZ: 0,
    selfFloor: 0,
    allPlayers: [selfP, nearP, farP, caveP],
    allMonsters: [mNearMoved, mFarMoved, mCave],
    effects: [],
    serverTime: 1100,
  });
  assert.ok(activeDelta);
  assert.equal(activeDelta.mp?.length, 1);
  assert.equal(activeDelta.mp?.[0][0], 'm1');
  assert.equal(activeDelta.m, undefined);
  assert.equal(activeDelta.p, undefined);
  assert.equal(activeDelta.pp, undefined);

  // Apply delta cleanly on client state maps
  const clientPlayers = new Map<string, NetworkPlayer>([
    ['self', selfP],
    ['near', nearP],
  ]);
  const clientMonsters = new Map<string, NetworkMonster>([['m1', mNear]]);
  const applied = applyWorldDeltaPacket(clientPlayers, clientMonsters, activeDelta);
  assert.equal(applied.monsters.length, 1);
  assert.equal(applied.monsters[0].hp, 14);
  assert.equal(applied.monsters[0].x, 16);
  assert.equal(applied.monsters[0].name, 'Rat');

  // Monster leaves AOI -> emits removal ID mr=['m1']
  const farAwayNow = { ...mNearMoved, x: 140 };
  const exitDelta = computeWorldDeltaPacket({
    tracker,
    selfId: 'self',
    selfX: 0,
    selfZ: 0,
    selfFloor: 0,
    allPlayers: [selfP, nearP],
    allMonsters: [farAwayNow],
    effects: [],
    serverTime: 1200,
  });
  assert.ok(exitDelta);
  assert.deepEqual(exitDelta.mr, ['m1']);
  const afterExit = applyWorldDeltaPacket(clientPlayers, clientMonsters, exitDelta);
  assert.equal(afterExit.monsters.length, 0);
});

test('reconnect backoff, HTTP fallback trigger, and ping diagnostics work accurately', () => {
  assert.ok(computeReconnectDelayMs(0, 0) === 800);
  assert.ok(computeReconnectDelayMs(1, 0) === 1600);
  assert.ok(computeReconnectDelayMs(2, 0) === 3200);
  assert.ok(computeReconnectDelayMs(5, 0) === 6000);

  assert.equal(shouldSwitchToHttpFallback(1), false);
  assert.equal(shouldSwitchToHttpFallback(2), true);

  const summary = measurePingSummary([22, 28, 25]);
  assert.equal(summary.sent, 3);
  assert.equal(summary.received, 3);
  assert.equal(summary.packetLossPct, 0);
  assert.equal(summary.minMs, 22);
  assert.equal(summary.avgMs, 25);
  assert.equal(summary.maxMs, 28);
  assert.equal(summary.jitterMs, 4.5);
  assert.equal(summary.grade, 'excellent');

  const lossSummary = measurePingSummary([180, null, 240]);
  assert.equal(lossSummary.packetLossPct, 33);
  assert.equal(lossSummary.grade, 'fair');
});
