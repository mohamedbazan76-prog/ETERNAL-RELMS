import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PVP_ARENA_RULES,
  PVP_SAFE_ZONES,
  PVP_SKULL_RULES,
  PVP_TIMING_RULES,
  computeDeathLossEstimate,
  formatDurationLabel,
} from './pvpGuide';
import { PVP_CONFIG } from './gameData';

test('formatDurationLabel formats seconds, minutes, hours, and days cleanly', () => {
  assert.equal(formatDurationLabel(0), 'None');
  assert.equal(formatDurationLabel(10_000), '10s');
  assert.equal(formatDurationLabel(60_000), '1 min');
  assert.equal(formatDurationLabel(15 * 60_000), '15 min');
  assert.equal(formatDurationLabel(24 * 60 * 60_000), '1 day');
  assert.equal(formatDurationLabel(7 * 24 * 60 * 60_000), '7 days');
});

test('PVP_SKULL_RULES and PVP_TIMING_RULES stay synchronized with PVP_CONFIG', () => {
  const white = PVP_SKULL_RULES.find((s) => s.tier === 'white')!;
  const red = PVP_SKULL_RULES.find((s) => s.tier === 'red')!;
  const black = PVP_SKULL_RULES.find((s) => s.tier === 'black')!;
  assert.equal(white.durationMs, PVP_CONFIG.whiteSkullDurationMs);
  assert.equal(red.durationMs, PVP_CONFIG.redSkullDurationMs);
  assert.equal(red.fragThreshold, PVP_CONFIG.redSkullFragThreshold);
  assert.equal(black.durationMs, PVP_CONFIG.blackSkullDurationMs);
  assert.equal(black.fragThreshold, PVP_CONFIG.blackSkullFragThreshold);
  assert.ok(PVP_TIMING_RULES.length >= 6);
  assert.ok(PVP_SAFE_ZONES.length >= 5);
  assert.equal(PVP_ARENA_RULES.startingElo, 1000);
});

test('computeDeathLossEstimate mirrors server formula for blessings, XP loss, and amulet protection', () => {
  const noProt = computeDeathLossEstimate({
    level: 50,
    blessings: 0,
    skull: 'none',
    amuletItemId: 'none',
  });
  assert.equal(noProt.equipDropChancePct, 10.0);
  assert.equal(noProt.backpackDrops, true);
  assert.equal(noProt.carriedGoldDrops, true);
  assert.equal(noProt.bankGoldSafe, true);
  assert.equal(noProt.skillLossPct, 5);
  assert.ok(noProt.xpLost > 0);
  assert.equal(noProt.amuletConsumed, null);

  const fullBless = computeDeathLossEstimate({
    level: 50,
    blessings: 5,
    skull: 'white',
    amuletItemId: 'none',
  });
  assert.equal(fullBless.equipDropChancePct, 2.0);
  assert.equal(fullBless.backpackDrops, true);

  const safeguard = computeDeathLossEstimate({
    level: 50,
    blessings: 0,
    skull: 'none',
    amuletItemId: 'amulet_of_safeguard',
  });
  assert.equal(safeguard.equipDropChancePct, 0);
  assert.equal(safeguard.backpackDrops, false);
  assert.equal(safeguard.carriedGoldDrops, false);
  assert.equal(safeguard.amuletConsumed, 'amulet_of_safeguard');
  assert.equal(safeguard.bankGoldSafe, true);
  assert.equal(safeguard.xpLost, noProt.xpLost);

  const aol = computeDeathLossEstimate({
    level: 1,
    blessings: 99,
    skull: 'red',
    amuletItemId: 'amulet_of_loss',
  });
  assert.equal(aol.blessingsUsed, 5);
  assert.equal(aol.projectedLevel, 1);
  assert.equal(aol.amuletConsumed, 'amulet_of_loss');
});
