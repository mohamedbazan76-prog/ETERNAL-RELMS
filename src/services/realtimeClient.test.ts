import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HTTP_FALLBACK_FAILURE_THRESHOLD,
  computeAdaptiveInterpDelayMs,
  computeHeartbeatTimeoutMs,
  computePredictionDeadbandMeters,
  computeReconnectDelayMs,
  computeRemoteInterpDelayMs,
  diagnoseConnectionIssue,
  measurePingSummary,
  shouldSwitchToHttpFallback,
} from '../shared/reconnectPolicy.ts';
import {
  computeWorldDeltaPacket,
  createAoiTracker,
  seedAoiTracker,
  applyWorldDeltaPacket,
} from '../shared/aoiSync.ts';
import type { NetworkMonster, NetworkPlayer } from '../shared/gameData.ts';

function stubPlayer(id: string, x: number, z: number, floor: 0 | -1 | -2 | -3 = 0): NetworkPlayer {
  return {
    id,
    name: id,
    vocation: 'paladin',
    level: 25,
    hp: 400,
    maxHp: 400,
    mp: 220,
    maxMp: 220,
    x,
    z,
    rotY: 0,
    moving: false,
    zone: 'eldoria',
    floor,
    pvpEnabled: false,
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

function stubMonster(id: string, x: number, z: number, floor: 0 | -1 | -2 | -3 = 0): NetworkMonster {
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

test('reconnectPolicy handles boundary attempts, negative jitter clamp, and all ping grades', () => {
  assert.equal(computeReconnectDelayMs(-3, 0), 800);
  assert.equal(computeReconnectDelayMs(10, 0), 6000);
  assert.ok(computeReconnectDelayMs(0, -10) >= 400);

  assert.equal(shouldSwitchToHttpFallback(HTTP_FALLBACK_FAILURE_THRESHOLD - 1), false);
  assert.equal(shouldSwitchToHttpFallback(HTTP_FALLBACK_FAILURE_THRESHOLD), true);

  const empty = measurePingSummary([null, null]);
  assert.equal(empty.received, 0);
  assert.equal(empty.packetLossPct, 100);
  assert.equal(empty.grade, 'poor');

  const highLatency = measurePingSummary([310, 290, 300]);
  assert.equal(highLatency.grade, 'poor');

  const goodPing = measurePingSummary([82, 95, 88]);
  assert.equal(goodPing.grade, 'good');
});

test('AOI tracker re-syncs lootBags on floor change or >18m travel and applies delta removal cleanly', () => {
  const tracker = createAoiTracker(0, 0, 0);
  const selfP = stubPlayer('p1', 0, 0, 0);
  const otherP = stubPlayer('p2', 10, 0, 0);
  const bagNear = {
    id: 'b_near',
    monsterName: 'Rat',
    ownerId: 'p1',
    x: 4,
    z: 4,
    floor: 0 as const,
    gold: 10,
    items: [],
    createdAt: 1000,
    expiresAt: 60000,
  };
  const bagFar = {
    id: 'b_far',
    monsterName: 'Goblin',
    ownerId: 'p1',
    x: 150,
    z: 150,
    floor: 0 as const,
    gold: 50,
    items: [],
    createdAt: 1000,
    expiresAt: 60000,
  };

  seedAoiTracker(tracker, [selfP, otherP], [stubMonster('m1', 6, 6, 0)], 0, 0, 0);

  // Move self 22 meters -> exceeds 18m anchor threshold, so nearby lootbags get resynced
  const movedSelf = stubPlayer('p1', 22, 0, 0);
  const deltaMoved = computeWorldDeltaPacket({
    tracker,
    selfId: 'p1',
    selfX: 22,
    selfZ: 0,
    selfFloor: 0,
    allPlayers: [movedSelf, otherP],
    allMonsters: [stubMonster('m1', 6, 6, 0)],
    effects: [],
    lootBags: [bagNear, bagFar],
    serverTime: 2000,
  });

  assert.ok(deltaMoved);
  assert.equal(deltaMoved.lb?.length, 1);
  assert.equal(deltaMoved.lb?.[0].id, 'b_near');

  // Player p2 disconnects / leaves AOI
  const playerMap = new Map<string, NetworkPlayer>([
    ['p1', movedSelf],
    ['p2', otherP],
  ]);
  const monsterMap = new Map<string, NetworkMonster>([['m1', stubMonster('m1', 6, 6, 0)]]);
  const leaveDelta = computeWorldDeltaPacket({
    tracker,
    selfId: 'p1',
    selfX: 22,
    selfZ: 0,
    selfFloor: 0,
    allPlayers: [movedSelf],
    allMonsters: [],
    effects: [],
    serverTime: 2100,
  });
  assert.ok(leaveDelta);
  assert.deepEqual(leaveDelta.pr, ['p2']);
  assert.deepEqual(leaveDelta.mr, ['m1']);

  const res = applyWorldDeltaPacket(playerMap, monsterMap, leaveDelta);
  assert.equal(res.players.length, 1);
  assert.equal(res.players[0].id, 'p1');
  assert.equal(res.monsters.length, 0);
});

test('adaptive interpolation, deadband, and heartbeat scaling absorb real jitter safely', () => {
  assert.equal(computeAdaptiveInterpDelayMs(20, 0), 115);
  const egyptJitterDelay = computeAdaptiveInterpDelayMs(328, 208);
  assert.ok(egyptJitterDelay >= 220 && egyptJitterDelay <= 260, `got ${egyptJitterDelay}`);
  const crispDelay = computeRemoteInterpDelayMs(140, 45);
  assert.ok(crispDelay >= 100 && crispDelay <= 150, `got ${crispDelay}`);
  const clampedDelay = computeRemoteInterpDelayMs(328, 208);
  assert.ok(clampedDelay >= 100 && clampedDelay <= 150, `got ${clampedDelay}`);

  assert.equal(computePredictionDeadbandMeters(7.8, 0, 0), 1.35);
  const highPingLead = computePredictionDeadbandMeters(7.8, 328, 208);
  assert.ok(highPingLead > 2.8 && highPingLead <= 4.5, `got ${highPingLead}`);

  assert.equal(computeHeartbeatTimeoutMs(0, 0), 16000);
  const mobileTimeout = computeHeartbeatTimeoutMs(328, 208);
  assert.ok(mobileTimeout > 16000 && mobileTimeout <= 28000, `got ${mobileTimeout}`);
});

test('diagnoseConnectionIssue classifies healthy, client, network, websocket, server, and offline causes honestly', () => {
  assert.equal(
    diagnoseConnectionIssue({
      online: true,
      httpOk: true,
      httpAvgMs: 42,
      wsOk: true,
      wsRttMs: 40,
      jitterMs: 8,
      packetLossPct: 0,
      missedHeartbeats: 0,
      serverTickAvgMs: 3.5,
      eventLoopLagMs: 1.2,
      clientFps: 60,
    }).source,
    'healthy'
  );

  assert.equal(
    diagnoseConnectionIssue({
      online: true,
      httpOk: true,
      httpAvgMs: 70,
      wsOk: true,
      wsRttMs: 75,
      jitterMs: 15,
      packetLossPct: 0,
      missedHeartbeats: 0,
      serverTickAvgMs: 4,
      eventLoopLagMs: 1,
      clientFps: 18,
    }).source,
    'client'
  );

  assert.equal(
    diagnoseConnectionIssue({
      online: true,
      httpOk: true,
      httpAvgMs: 232,
      wsOk: true,
      wsRttMs: 263,
      jitterMs: 208,
      packetLossPct: 0,
      missedHeartbeats: 0,
      serverTickAvgMs: 3.2,
      eventLoopLagMs: 0.8,
      clientFps: 30,
    }).source,
    'network'
  );

  assert.equal(
    diagnoseConnectionIssue({
      online: true,
      httpOk: true,
      httpAvgMs: 140,
      wsOk: false,
      wsRttMs: 0,
      jitterMs: 30,
      packetLossPct: 0,
      missedHeartbeats: 0,
    }).source,
    'websocket'
  );

  assert.equal(
    diagnoseConnectionIssue({
      online: true,
      httpOk: true,
      httpAvgMs: 120,
      wsOk: true,
      wsRttMs: 150,
      jitterMs: 20,
      packetLossPct: 0,
      missedHeartbeats: 0,
      serverTickAvgMs: 65,
      eventLoopLagMs: 80,
    }).source,
    'server'
  );

  assert.equal(
    diagnoseConnectionIssue({
      online: false,
      httpOk: false,
      httpAvgMs: 0,
      wsOk: false,
      wsRttMs: 0,
      jitterMs: 0,
      packetLossPct: 100,
      missedHeartbeats: 3,
    }).stability,
    'offline'
  );
});

