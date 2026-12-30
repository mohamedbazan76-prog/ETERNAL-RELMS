import type { FloorId, MonsterTemplate } from './gameData.ts';

/** Legacy slowdown multiplier kept for backward-compatibility exports. */
export const RESPAWN_SLOWDOWN_FACTOR = 1.2;

export type MonsterRespawnTier = 'weak' | 'normal' | 'strong' | 'elite' | 'boss';

export const RESPAWN_TIER_RANGES_MS: Record<MonsterRespawnTier, { minMs: number; maxMs: number }> = {
  weak: { minMs: 120_000, maxMs: 180_000 }, // 2–3 min
  normal: { minMs: 180_000, maxMs: 300_000 }, // 3–5 min
  strong: { minMs: 300_000, maxMs: 480_000 }, // 5–8 min
  elite: { minMs: 480_000, maxMs: 720_000 }, // 8–12 min
  boss: { minMs: 1_800_000, maxMs: 3_600_000 }, // 30–60 min
};

// Backwards-compatible minimum constants aligned to the new tiered minimums
export const MIN_RESPAWN_REGULAR_MS = RESPAWN_TIER_RANGES_MS.weak.minMs;
export const MIN_RESPAWN_NORMAL_MS = RESPAWN_TIER_RANGES_MS.normal.minMs;
export const MIN_RESPAWN_STRONG_MS = RESPAWN_TIER_RANGES_MS.strong.minMs;
export const MIN_RESPAWN_ELITE_MS = RESPAWN_TIER_RANGES_MS.elite.minMs;
export const MIN_RESPAWN_BOSS_MS = RESPAWN_TIER_RANGES_MS.boss.minMs;

export const MIN_CAVE_RESPAWN_REGULAR_MS = RESPAWN_TIER_RANGES_MS.weak.minMs;
export const MIN_CAVE_RESPAWN_ELITE_MS = RESPAWN_TIER_RANGES_MS.elite.minMs;

export function isEliteTemplate(tpl: Pick<MonsterTemplate, 'id' | 'isBoss'> & { level?: number }): boolean {
  if (tpl.isBoss) return false;
  const id = tpl.id.toLowerCase();
  if (
    id.includes('elite') ||
    id.includes('djinn') ||
    id.includes('warden') ||
    id.includes('champion') ||
    id.includes('commander') ||
    id.includes('high_') ||
    id.includes('arch_')
  ) {
    return true;
  }
  return typeof tpl.level === 'number' && tpl.level >= 70;
}

export function classifyMonsterRespawnTier(
  tpl: Pick<MonsterTemplate, 'id' | 'isBoss'> & { level?: number }
): MonsterRespawnTier {
  if (tpl.isBoss) return 'boss';
  if (isEliteTemplate(tpl)) return 'elite';
  const lv = typeof tpl.level === 'number' && Number.isFinite(tpl.level) ? tpl.level : 15;
  if (lv <= 12) return 'weak';
  if (lv <= 34) return 'normal';
  return 'strong';
}

export function getCaveRespawnDepthMultiplier(floor: FloorId = 0): number {
  if (floor <= -3) return 0.92;
  if (floor === -2) return 0.95;
  if (floor === -1) return 0.98;
  return 1;
}

/**
 * Computes authoritative tiered monster respawn delay (in ms):
 * - Weak (lv <= 12): 2–3 min (120_000–180_000 ms)
 * - Normal (lv 13–34): 3–5 min (180_000–300_000 ms)
 * - Strong (lv 35–69): 5–8 min (300_000–480_000 ms)
 * - Elite (elite/warden/djinn or lv >= 70): 8–12 min (480_000–720_000 ms)
 * - Boss: 30–60 min (1_800_000–3_600_000 ms)
 *
 * Strictly preserves any longer special template/boss/quest respawn cooldown.
 */
export function computeMonsterRespawnDelayMs(
  tpl: Pick<MonsterTemplate, 'id' | 'respawnMs' | 'isBoss'> & { level?: number },
  respawnRate = 1.0,
  options?: { floor?: FloorId; randomFn?: () => number }
): number {
  const tier = classifyMonsterRespawnTier(tpl);
  const { minMs, maxMs } = RESPAWN_TIER_RANGES_MS[tier];
  const randRaw = options?.randomFn ? options.randomFn() : Math.random();
  const rand01 = Number.isFinite(randRaw) ? Math.max(0, Math.min(1, randRaw)) : 0.5;
  const rolledTierMs = Math.round(minMs + (maxMs - minMs) * rand01);

  const safeRate = Math.max(0.5, Math.min(5, respawnRate));
  const floor = options?.floor ?? 0;
  const isCave = floor < 0 && !tpl.isBoss;
  const depthFactor = isCave ? getCaveRespawnDepthMultiplier(floor) : 1;
  const legacyScaled = Math.round((tpl.respawnMs * RESPAWN_SLOWDOWN_FACTOR * depthFactor) / safeRate);

  // Never shorten a monster below its authoritative tier minimum or its explicit template cooldown
  return Math.max(minMs, rolledTierMs, tpl.respawnMs, legacyScaled);
}
