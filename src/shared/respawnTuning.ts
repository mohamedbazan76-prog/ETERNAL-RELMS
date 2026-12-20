import type { MonsterTemplate } from './gameData.ts';

/** Multiplier making monster respawns ~20% slower without modifying existing template data. */
export const RESPAWN_SLOWDOWN_FACTOR = 1.2;

export const MIN_RESPAWN_REGULAR_MS = 7_500;
export const MIN_RESPAWN_ELITE_MS = 55_000;
export const MIN_RESPAWN_BOSS_MS = 180_000;

export function isEliteTemplate(tpl: Pick<MonsterTemplate, 'id' | 'isBoss'>): boolean {
  if (tpl.isBoss) return false;
  const id = tpl.id.toLowerCase();
  return id.includes('elite') || id.includes('djinn') || id.includes('warden');
}

/**
 * Computes authoritative monster respawn delay (in ms):
 * - ~20% slower than legacy template timing
 * - Enforces gentle minimum floors: regular 7.5s, elite 55s, boss 180s
 */
export function computeMonsterRespawnDelayMs(
  tpl: Pick<MonsterTemplate, 'id' | 'respawnMs' | 'isBoss'>,
  respawnRate = 1.5
): number {
  const safeRate = Math.max(0.5, Math.min(5, respawnRate));
  const slowed = Math.round((tpl.respawnMs * RESPAWN_SLOWDOWN_FACTOR) / safeRate);
  if (tpl.isBoss) {
    return Math.max(MIN_RESPAWN_BOSS_MS, slowed);
  }
  if (isEliteTemplate(tpl)) {
    return Math.max(MIN_RESPAWN_ELITE_MS, slowed);
  }
  return Math.max(MIN_RESPAWN_REGULAR_MS, slowed);
}
