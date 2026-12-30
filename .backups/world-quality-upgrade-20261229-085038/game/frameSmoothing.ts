/**
 * Pure frame-pacing, dt-smoothing, and shadow-texel snapping helpers.
 * Keeps motion silky smooth across 30/60/144Hz displays without lowering visual quality.
 */

export const MAX_SIM_DT = 0.045;
export const DEFAULT_DT = 1 / 60;

/**
 * Clamps frame delta spikes and gently smooths single-frame jitter
 * so camera/atmosphere/ambient motion stays even without sluggishness.
 */
export function computeSmoothedDt(rawDt: number, prevSmoothedDt: number): number {
  const safePrev =
    Number.isFinite(prevSmoothedDt) && prevSmoothedDt > 0
      ? Math.min(MAX_SIM_DT, prevSmoothedDt)
      : DEFAULT_DT;
  if (!Number.isFinite(rawDt) || rawDt <= 0) return safePrev;
  const clamped = Math.min(MAX_SIM_DT, rawDt);
  // Gentle EMA absorbs brief GC hiccups while preserving snappy responsiveness
  return safePrev * 0.65 + clamped * 0.35;
}

/**
 * Drift-free FPS-cap frame anchor.
 * Preserves remainder when RAF fires slightly late so capped frame intervals stay even.
 */
export function computeNextFrameAnchor(
  nowMs: number,
  lastTickAtMs: number,
  targetIntervalMs: number
): number {
  if (lastTickAtMs <= 0 || targetIntervalMs <= 0) return nowMs;
  const elapsed = nowMs - lastTickAtMs;
  if (elapsed < 0 || elapsed >= targetIntervalMs * 2) return nowMs;
  return nowMs - (elapsed % targetIntervalMs);
}

/**
 * Snaps a directional shadow camera's XZ anchor to exact shadow-map world texels
 * to prevent edge swimming/shimmering when moving smoothly at full Ultra resolution.
 */
export function snapShadowAnchor(
  x: number,
  z: number,
  shadowHalfExtent: number,
  shadowMapSize: number
): { x: number; z: number } {
  if (shadowHalfExtent <= 0 || shadowMapSize <= 0) return { x, z };
  const texelWorld = (shadowHalfExtent * 2) / shadowMapSize;
  if (!Number.isFinite(texelWorld) || texelWorld <= 0) return { x, z };
  return {
    x: Math.round(x / texelWorld) * texelWorld,
    z: Math.round(z / texelWorld) * texelWorld,
  };
}

/**
 * Frame-rate-independent exponential damping factor clamped to [0, 1].
 */
export function expDampFactor(lambda: number, dt: number): number {
  if (!Number.isFinite(lambda) || !Number.isFinite(dt) || lambda <= 0 || dt <= 0) return 0;
  return Math.min(1, Math.max(0, 1 - Math.exp(-lambda * dt)));
}
