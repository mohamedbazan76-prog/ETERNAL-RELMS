import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MIN_RESPAWN_BOSS_MS,
  MIN_RESPAWN_ELITE_MS,
  MIN_RESPAWN_NORMAL_MS,
  MIN_RESPAWN_REGULAR_MS,
  MIN_RESPAWN_STRONG_MS,
  RESPAWN_SLOWDOWN_FACTOR,
  RESPAWN_TIER_RANGES_MS,
  classifyMonsterRespawnTier,
  computeMonsterRespawnDelayMs,
} from './respawnTuning';

test('classifyMonsterRespawnTier maps weak, normal, strong, elite, and boss cleanly', () => {
  assert.equal(classifyMonsterRespawnTier({ id: 'rat', isBoss: false, level: 2 }), 'weak');
  assert.equal(classifyMonsterRespawnTier({ id: 'goblin', isBoss: false, level: 12 }), 'weak');
  assert.equal(classifyMonsterRespawnTier({ id: 'orc_warrior', isBoss: false, level: 18 }), 'normal');
  assert.equal(classifyMonsterRespawnTier({ id: 'cyclops', isBoss: false, level: 35 }), 'strong');
  assert.equal(classifyMonsterRespawnTier({ id: 'royal_mummy_elite', isBoss: false, level: 40 }), 'elite');
  assert.equal(classifyMonsterRespawnTier({ id: 'abyssal_knight', isBoss: false, level: 75 }), 'elite');
  assert.equal(classifyMonsterRespawnTier({ id: 'pharaoh_akhenor', isBoss: true, level: 90 }), 'boss');
});

test('computeMonsterRespawnDelayMs enforces slower tiered cooldown ranges and preserves longer template cooldowns', () => {
  assert.equal(RESPAWN_SLOWDOWN_FACTOR, 1.2);

  // Weak (2-3 min)
  const weakMin = computeMonsterRespawnDelayMs(
    { id: 'rat', respawnMs: 8_000, isBoss: false, level: 2 },
    1.5,
    { randomFn: () => 0 }
  );
  const weakMax = computeMonsterRespawnDelayMs(
    { id: 'rat', respawnMs: 8_000, isBoss: false, level: 2 },
    1.5,
    { randomFn: () => 1 }
  );
  assert.equal(weakMin, MIN_RESPAWN_REGULAR_MS);
  assert.equal(weakMax, RESPAWN_TIER_RANGES_MS.weak.maxMs);

  // Normal (3-5 min)
  const normalMin = computeMonsterRespawnDelayMs(
    { id: 'orc_warrior', respawnMs: 20_000, isBoss: false, level: 20 },
    1.5,
    { randomFn: () => 0 }
  );
  const normalMax = computeMonsterRespawnDelayMs(
    { id: 'orc_warrior', respawnMs: 20_000, isBoss: false, level: 20 },
    1.5,
    { randomFn: () => 1 }
  );
  assert.equal(normalMin, MIN_RESPAWN_NORMAL_MS);
  assert.equal(normalMax, RESPAWN_TIER_RANGES_MS.normal.maxMs);

  // Strong (5-8 min)
  const strongMin = computeMonsterRespawnDelayMs(
    { id: 'cyclops', respawnMs: 30_000, isBoss: false, level: 40 },
    1.5,
    { randomFn: () => 0 }
  );
  const strongMax = computeMonsterRespawnDelayMs(
    { id: 'cyclops', respawnMs: 30_000, isBoss: false, level: 40 },
    1.5,
    { randomFn: () => 1 }
  );
  assert.equal(strongMin, MIN_RESPAWN_STRONG_MS);
  assert.equal(strongMax, RESPAWN_TIER_RANGES_MS.strong.maxMs);

  // Elite (8-12 min)
  const eliteMin = computeMonsterRespawnDelayMs(
    { id: 'royal_mummy_elite', respawnMs: 25_000, isBoss: false, level: 55 },
    1.5,
    { randomFn: () => 0 }
  );
  const eliteMax = computeMonsterRespawnDelayMs(
    { id: 'royal_mummy_elite', respawnMs: 25_000, isBoss: false, level: 55 },
    1.5,
    { randomFn: () => 1 }
  );
  assert.equal(eliteMin, MIN_RESPAWN_ELITE_MS);
  assert.equal(eliteMax, RESPAWN_TIER_RANGES_MS.elite.maxMs);

  // Boss (30-60 min)
  const bossMin = computeMonsterRespawnDelayMs(
    { id: 'pharaoh_akhenor', respawnMs: 45_000, isBoss: true, level: 90 },
    1.5,
    { randomFn: () => 0 }
  );
  const bossMax = computeMonsterRespawnDelayMs(
    { id: 'pharaoh_akhenor', respawnMs: 45_000, isBoss: true, level: 90 },
    1.5,
    { randomFn: () => 1 }
  );
  assert.equal(bossMin, MIN_RESPAWN_BOSS_MS);
  assert.equal(bossMax, RESPAWN_TIER_RANGES_MS.boss.maxMs);

  // Preserve longer custom boss/quest cooldowns strictly
  const longSpecialBoss = computeMonsterRespawnDelayMs(
    { id: 'world_titan', respawnMs: 5_400_000, isBoss: true, level: 120 },
    1.5,
    { randomFn: () => 0 }
  );
  assert.equal(longSpecialBoss, 5_400_000);

  // Deep cave floor still respects tier minimum (never under-floors weak/boss)
  const deepCaveMonster = computeMonsterRespawnDelayMs(
    { id: 'canyon_brigand', respawnMs: 20_000, isBoss: false, level: 22 },
    1.5,
    { floor: -3, randomFn: () => 0 }
  );
  assert.equal(deepCaveMonster, MIN_RESPAWN_NORMAL_MS);
});
