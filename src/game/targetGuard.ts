export interface TargetCandidate {
  id: string;
  floor?: number;
  x: number;
  z: number;
  state?: string;
  hp?: number;
}

export const MAX_LOCKED_TARGET_DISTANCE = 42;

/**
 * Pure floor + range + liveness validator for locked/active combat targets.
 * Prevents stale cross-zone or cross-floor targets (e.g. Frost Peak Colossus
 * remaining shown as "Locked" inside Ashen Necropolis or Mireworm Hollow).
 */
export function isTargetStillValid(
  target: TargetCandidate | null | undefined,
  player: { floor: number; x: number; z: number },
  maxDistance: number = MAX_LOCKED_TARGET_DISTANCE
): boolean {
  if (!target) return false;
  if (target.state === 'dead') return false;
  if (typeof target.hp === 'number' && target.hp <= 0) return false;
  const targetFloor = typeof target.floor === 'number' && Number.isFinite(target.floor) ? Math.round(target.floor) : 0;
  const playerFloor = Number.isFinite(player.floor) ? Math.round(player.floor) : 0;
  if (targetFloor !== playerFloor) return false;
  if (!Number.isFinite(target.x) || !Number.isFinite(target.z)) return false;
  const dist = Math.hypot(target.x - player.x, target.z - player.z);
  return dist <= maxDistance;
}

/**
 * Determines whether the gentle Fed timer warning should be shown (under 60s remaining).
 */
export function shouldWarnLowFood(feedSeconds: number, thresholdSeconds: number = 60): boolean {
  return Number.isFinite(feedSeconds) && feedSeconds > 0 && feedSeconds <= thresholdSeconds;
}
