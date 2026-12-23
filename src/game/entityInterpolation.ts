export interface EntitySnapshot {
  tMs: number;
  x: number;
  z: number;
  rotY: number;
  floor: number;
  moving: boolean;
}

export interface InterpolatedEntitySample {
  x: number;
  z: number;
  rotY: number;
  speed: number;
  moving: boolean;
  extrapolated: boolean;
  snapped: boolean;
}

export interface EntityInterpOptions {
  interpDelayMs?: number;
  maxExtrapMs?: number;
  teleportDist?: number;
}

const MAX_SNAPSHOT_HISTORY = 6;
const DEFAULT_INTERP_DELAY_MS = 115;
const DEFAULT_MAX_EXTRAP_MS = 160;
const DEFAULT_TELEPORT_DIST = 10.0;

export function wrapAngleRad(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function lerpAngleShortest(fromRad: number, toRad: number, alpha: number): number {
  const diff = wrapAngleRad(toRad - fromRad);
  return fromRad + diff * alpha;
}

export class EntitySnapshotBuffer {
  public readonly samples: EntitySnapshot[] = [];

  public push(
    tMs: number,
    x: number,
    z: number,
    rotY: number,
    floor: number,
    moving: boolean,
    teleportDist = DEFAULT_TELEPORT_DIST
  ): void {
    const len = this.samples.length;
    if (len === 0) {
      this.samples.push({ tMs, x, z, rotY, floor, moving });
      return;
    }
    const last = this.samples[len - 1];
    if (floor !== last.floor || Math.hypot(x - last.x, z - last.z) > teleportDist) {
      this.samples.length = 0;
      this.samples.push({ tMs, x, z, rotY, floor, moving });
      return;
    }
    const safeT = tMs > last.tMs ? tMs : last.tMs + 1;
    this.samples.push({ tMs: safeT, x, z, rotY, floor, moving });
    if (this.samples.length > MAX_SNAPSHOT_HISTORY) {
      this.samples.shift();
    }
  }

  public reset(tMs: number, x: number, z: number, rotY: number, floor: number, moving: boolean): void {
    this.samples.length = 0;
    this.samples.push({ tMs, x, z, rotY, floor, moving });
  }
}

export function sampleInterpolatedEntity(
  buffer: EntitySnapshotBuffer,
  nowMs: number,
  options: EntityInterpOptions = {}
): InterpolatedEntitySample | null {
  const samples = buffer.samples;
  const len = samples.length;
  if (len === 0) return null;

  const interpDelayMs = options.interpDelayMs ?? DEFAULT_INTERP_DELAY_MS;
  const maxExtrapMs = options.maxExtrapMs ?? DEFAULT_MAX_EXTRAP_MS;
  const renderTimeMs = nowMs - interpDelayMs;

  if (len === 1 || renderTimeMs <= samples[0].tMs) {
    const s0 = samples[0];
    return {
      x: s0.x,
      z: s0.z,
      rotY: s0.rotY,
      speed: 0,
      moving: s0.moving,
      extrapolated: false,
      snapped: len === 1,
    };
  }

  const latest = samples[len - 1];
  if (renderTimeMs <= latest.tMs) {
    for (let i = len - 2; i >= 0; i--) {
      const s0 = samples[i];
      const s1 = samples[i + 1];
      if (renderTimeMs >= s0.tMs && renderTimeMs <= s1.tMs) {
        const spanMs = Math.max(1, s1.tMs - s0.tMs);
        const alpha = Math.max(0, Math.min(1, (renderTimeMs - s0.tMs) / spanMs));
        const dx = s1.x - s0.x;
        const dz = s1.z - s0.z;
        const speed = Math.hypot(dx, dz) / (spanMs / 1000);
        return {
          x: s0.x + dx * alpha,
          z: s0.z + dz * alpha,
          rotY: lerpAngleShortest(s0.rotY, s1.rotY, alpha),
          speed,
          moving: s0.moving || s1.moving || speed > 0.25,
          extrapolated: false,
          snapped: false,
        };
      }
    }
  }

  // Render timestamp passed latest snapshot: apply short clamped velocity extrapolation
  // with smooth deceleration curve so late packets never rubber-band or pop.
  const prev = samples[len - 2];
  const dtMs = latest.tMs - prev.tMs;
  const overMs = Math.max(0, Math.min(maxExtrapMs, renderTimeMs - latest.tMs));
  if (dtMs < 15 || overMs <= 0 || (!latest.moving && !prev.moving)) {
    return {
      x: latest.x,
      z: latest.z,
      rotY: latest.rotY,
      speed: 0,
      moving: latest.moving,
      extrapolated: false,
      snapped: false,
    };
  }

  const dtSec = dtMs / 1000;
  const vx = (latest.x - prev.x) / dtSec;
  const vz = (latest.z - prev.z) / dtSec;
  const rawSpeed = Math.hypot(vx, vz);
  if (rawSpeed < 0.08 || rawSpeed > 22) {
    return {
      x: latest.x,
      z: latest.z,
      rotY: latest.rotY,
      speed: 0,
      moving: latest.moving,
      extrapolated: false,
      snapped: false,
    };
  }

  const overSec = overMs / 1000;
  const maxExtrapSec = Math.max(0.001, maxExtrapMs / 1000);
  // Integral of (1 - t / T) from 0 to overSec gives gentle ease-out extrapolation
  const effSec = overSec * (1 - 0.5 * (overSec / maxExtrapSec));
  const speedDecay = Math.max(0, 1 - overSec / maxExtrapSec);
  return {
    x: latest.x + vx * effSec,
    z: latest.z + vz * effSec,
    rotY: latest.rotY,
    speed: rawSpeed * speedDecay,
    moving: rawSpeed * speedDecay > 0.25,
    extrapolated: true,
    snapped: false,
  };
}

/**
 * Smooths animation speed & prevents Walk<->Idle popping via velocity hysteresis.
 */
export function stepEntityAnimMotion(
  prevSpeed: number,
  prevMoving: boolean,
  targetSpeed: number,
  hintMoving: boolean,
  dtSec: number
): { speed: number; moving: boolean } {
  const safeDt = Math.max(0, Math.min(0.1, dtSec));
  const alpha = 1 - Math.exp(-12 * safeDt);
  const speed = prevSpeed + (targetSpeed - prevSpeed) * alpha;
  const moving = prevMoving
    ? hintMoving || speed > 0.18
    : (hintMoving && targetSpeed > 0.05) || speed > 0.42;
  return { speed, moving };
}

/**
 * Prevents sudden mesh pops when an entity snapshot buffer exits extrapolation or catches a late packet.
 * True teleports (> teleportThreshold) or explicit snap flags snap immediately; normal deltas blend exponentially.
 */
export function dampRemoteRenderPosition(
  curX: number,
  curY: number,
  curZ: number,
  targetX: number,
  targetY: number,
  targetZ: number,
  dtSec: number,
  snapped: boolean,
  teleportThreshold = 4.5
): { x: number; y: number; z: number } {
  if (snapped || !Number.isFinite(curX) || !Number.isFinite(curY) || !Number.isFinite(curZ)) {
    return { x: targetX, y: targetY, z: targetZ };
  }
  const dist = Math.hypot(targetX - curX, targetZ - curZ);
  if (dist > teleportThreshold || Math.abs(targetY - curY) > teleportThreshold) {
    return { x: targetX, y: targetY, z: targetZ };
  }
  const safeDt = Math.max(0, Math.min(0.1, dtSec));
  const xzAlpha = 1 - Math.exp(-24 * safeDt);
  const yAlpha = 1 - Math.exp(-18 * safeDt);
  return {
    x: curX + (targetX - curX) * xzAlpha,
    y: curY + (targetY - curY) * yAlpha,
    z: curZ + (targetZ - curZ) * xzAlpha,
  };
}
