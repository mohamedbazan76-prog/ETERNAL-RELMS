import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MIN_RESPAWN_BOSS_MS,
  MIN_RESPAWN_ELITE_MS,
  MIN_RESPAWN_REGULAR_MS,
  RESPAWN_SLOWDOWN_FACTOR,
  computeMonsterRespawnDelayMs,
} from './respawnTuning';

test('computeMonsterRespawnDelayMs slows respawn by ~20% and respects regular/elite/boss minimums', () => {
  assert.equal(RESPAWN_SLOWDOWN_FACTOR, 1.2);

  const regular = computeMonsterRespawnDelayMs({ id: 'rat', respawnMs: 8_000, isBoss: false }, 1.5);
  assert.ok(regular >= MIN_RESPAWN_REGULAR_MS);

  const longerRegular = computeMonsterRespawnDelayMs({ id: 'canyon_brigand', respawnMs: 20_000, isBoss: false }, 1.0);
  assert.equal(longerRegular, 24_000);

  const elite = computeMonsterRespawnDelayMs({ id: 'royal_mummy_elite', respawnMs: 25_000, isBoss: false }, 1.5);
  assert.equal(elite, MIN_RESPAWN_ELITE_MS);

  const boss = computeMonsterRespawnDelayMs({ id: 'pharaoh_akhenor', respawnMs: 45_000, isBoss: true }, 1.5);
  assert.equal(boss, MIN_RESPAWN_BOSS_MS);

  const longBoss = computeMonsterRespawnDelayMs({ id: 'sobek_warden_boss', respawnMs: 200_000, isBoss: true }, 1.0);
  assert.equal(longBoss, 240_000);
});
