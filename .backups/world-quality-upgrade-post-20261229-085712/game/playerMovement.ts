import { wrapAngleRad } from './entityInterpolation';
import { computePredictionDeadbandMeters } from '../shared/reconnectPolicy';

export const FIXED_MOVE_DT = 1 / 60;
const MAX_FRAME_DT = 0.1;
const MAX_SUBSTEPS = 6;
const ACCEL_RATE = 18;
const DECEL_RATE = 16;
const TURN_RATE = 15;
const STOP_SPEED_EPS = 0.12;

export interface MovementPoint {
  x: number;
  z: number;
}

export interface PlayerMovementState {
  x: number;
  z: number;
  prevX: number;
  prevZ: number;
  renderX: number;
  renderZ: number;
  vx: number;
  vz: number;
  rotY: number;
  accumulator: number;
  lastActiveInputAtMs: number;
  lastClickDist: number;
  animMoving: boolean;
  speed: number;
}

export interface PlayerMovementInput {
  dtSec: number;
  nowMs: number;
  maxSpeed: number;
  manualActive: boolean;
  manualDirX: number;
  manualDirZ: number;
  manualMag: number;
  clickPath: MovementPoint[];
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  pingMs?: number;
  jitterMs?: number;
  serverPos?: {
    x: number;
    z: number;
    rotY: number;
    moving: boolean;
    snapshotAtMs: number;
  };
}

export interface PlayerMovementStepResult {
  movedThisFrame: boolean;
  isManuallyControlled: boolean;
  isStoppedFromInput: boolean;
}

export function createPlayerMovementState(x = 0, z = 8, rotY = 0): PlayerMovementState {
  return {
    x,
    z,
    prevX: x,
    prevZ: z,
    renderX: x,
    renderZ: z,
    vx: 0,
    vz: 0,
    rotY,
    accumulator: 0,
    lastActiveInputAtMs: 0,
    lastClickDist: 0,
    animMoving: false,
    speed: 0,
  };
}

export function dampAngleShortest(fromRad: number, toRad: number, speed: number, dt: number): number {
  const diff = wrapAngleRad(toRad - fromRad);
  const factor = 1 - Math.exp(-speed * dt);
  return fromRad + diff * factor;
}

function clampVal(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Trims leading server A* waypoints that the predicted client has already walked past
 * so receiving `path_preview` mid-stride never reverses direction or stutters.
 */
export function reconcileServerClickPath(
  curX: number,
  curZ: number,
  serverPath: readonly MovementPoint[]
): MovementPoint[] {
  if (!serverPath || serverPath.length === 0) return [];
  let startIdx = 0;
  // Advance past waypoints already reached or right behind our current heading
  while (startIdx < serverPath.length - 1) {
    const wp = serverPath[startIdx];
    const next = serverPath[startIdx + 1];
    const dCur = Math.hypot(wp.x - curX, wp.z - curZ);
    if (dCur <= 0.75) {
      startIdx++;
      continue;
    }
    const segX = next.x - wp.x;
    const segZ = next.z - wp.z;
    const segLenSq = segX * segX + segZ * segZ;
    if (segLenSq > 0.01) {
      const proj = ((curX - wp.x) * segX + (curZ - wp.z) * segZ) / segLenSq;
      if (proj > 0.25 && proj <= 1.2) {
        startIdx++;
        continue;
      }
    }
    break;
  }
  const out: MovementPoint[] = [];
  for (let i = startIdx; i < serverPath.length; i++) {
    out.push({ x: serverPath[i].x, z: serverPath[i].z });
  }
  return out;
}

/**
 * Smooth camera elevation tracking across ramps, stairs, and floor drops (-4m).
 * Instant snaps are reserved only for large horizontal teleports (>12m) or huge height jumps (>10.5m).
 */
export function stepCameraElevationY(
  currentY: number,
  targetY: number,
  horizontalJumpDist: number,
  dtSec: number
): number {
  const diff = targetY - currentY;
  if (horizontalJumpDist > 12 || Math.abs(diff) > 10.5) {
    return targetY;
  }
  if (Math.abs(diff) < 0.002) {
    return targetY;
  }
  const rate = Math.abs(diff) > 1.5 ? 9.0 : 14.0;
  const alpha = 1 - Math.exp(-rate * Math.min(0.1, Math.max(0, dtSec)));
  return currentY + diff * alpha;
}

/**
 * Fixed-timestep (60 Hz) client-side predicted movement shared identically by:
 * - Keyboard (WASD / Arrows)
 * - Virtual Joystick
 * - Click-to-Walk predicted/server paths
 * Preserves exact speeds (e.g., 7.8 / 10.6 m/s) regardless of render FPS.
 */
export function stepPlayerMovementFrame(
  state: PlayerMovementState,
  input: PlayerMovementInput,
  canStep: (fromX: number, fromZ: number, toX: number, toZ: number) => boolean,
  resolveStep?: (
    fromX: number,
    fromZ: number,
    toX: number,
    toZ: number
  ) => { x: number; z: number; blocked: boolean }
): PlayerMovementStepResult {
  const clampedFrameDt = clampVal(input.dtSec, 0, MAX_FRAME_DT);
  state.accumulator += clampedFrameDt;

  let substeps = 0;
  const startX = state.x;
  const startZ = state.z;
  let hadInputInSubsteps = false;

  while (state.accumulator >= FIXED_MOVE_DT && substeps < MAX_SUBSTEPS) {
    state.prevX = state.x;
    state.prevZ = state.z;
    state.accumulator -= FIXED_MOVE_DT;
    substeps++;

    let desDirX = 0;
    let desDirZ = 0;
    let desSpeed = 0;

    if (input.manualActive) {
      if (input.clickPath.length > 0) input.clickPath.length = 0;
      const dMag = Math.hypot(input.manualDirX, input.manualDirZ);
      if (dMag > 1e-5) {
        desDirX = input.manualDirX / dMag;
        desDirZ = input.manualDirZ / dMag;
        desSpeed = input.maxSpeed * clampVal(input.manualMag, 0, 1);
        state.lastActiveInputAtMs = input.nowMs;
        hadInputInSubsteps = true;
      }
    } else if (input.clickPath.length > 0) {
      while (input.clickPath.length > 0) {
        const wp = input.clickPath[0];
        const dx = wp.x - state.x;
        const dz = wp.z - state.z;
        const d = Math.hypot(dx, dz);
        const popRadius = input.clickPath.length > 1 ? 0.45 : 0.16;
        if (d <= popRadius) {
          input.clickPath.shift();
          continue;
        }
        desDirX = dx / d;
        desDirZ = dz / d;
        const finalTaper = input.clickPath.length === 1 && d < 0.55 ? clampVal(d / 0.55, 0.28, 1) : 1;
        desSpeed = input.maxSpeed * finalTaper;
        state.lastActiveInputAtMs = input.nowMs;
        hadInputInSubsteps = true;
        break;
      }
    }

    const curSpeed = Math.hypot(state.vx, state.vz);
    if (desSpeed > 0.01) {
      const targetVx = desDirX * desSpeed;
      const targetVz = desDirZ * desSpeed;
      // Instant start response when beginning from standstill, then smooth exponential ramp
      if (curSpeed < desSpeed * 0.22) {
        const kickSpeed = desSpeed * 0.38;
        const kickVx = desDirX * kickSpeed;
        const kickVz = desDirZ * kickSpeed;
        if (Math.hypot(kickVx, kickVz) > curSpeed) {
          state.vx = kickVx;
          state.vz = kickVz;
        }
      }
      const accelAlpha = 1 - Math.exp(-ACCEL_RATE * FIXED_MOVE_DT);
      state.vx += (targetVx - state.vx) * accelAlpha;
      state.vz += (targetVz - state.vz) * accelAlpha;
    } else {
      const decelAlpha = 1 - Math.exp(-DECEL_RATE * FIXED_MOVE_DT);
      state.vx *= 1 - decelAlpha;
      state.vz *= 1 - decelAlpha;
      if (Math.hypot(state.vx, state.vz) < STOP_SPEED_EPS) {
        state.vx = 0;
        state.vz = 0;
      }
    }

    const stepX = state.vx * FIXED_MOVE_DT;
    const stepZ = state.vz * FIXED_MOVE_DT;
    if (Math.abs(stepX) > 1e-6 || Math.abs(stepZ) > 1e-6) {
      const candX = clampVal(state.x + stepX, input.minX, input.maxX);
      const candZ = clampVal(state.z + stepZ, input.minZ, input.maxZ);
      if (resolveStep) {
        const res = resolveStep(state.x, state.z, candX, candZ);
        if (res.blocked) {
          state.vx = 0;
          state.vz = 0;
        } else {
          if (Math.abs(res.x - candX) > 1e-4) state.vx *= 0.65;
          if (Math.abs(res.z - candZ) > 1e-4) state.vz *= 0.65;
          state.x = res.x;
          state.z = res.z;
        }
      } else if (canStep(state.x, state.z, candX, candZ)) {
        state.x = candX;
        state.z = candZ;
      } else if (canStep(state.x, state.z, candX, state.z)) {
        state.x = candX;
        state.vz = 0;
      } else if (canStep(state.x, state.z, state.x, candZ)) {
        state.z = candZ;
        state.vx = 0;
      } else {
        state.vx = 0;
        state.vz = 0;
      }
    }

    const postSpeed = Math.hypot(state.vx, state.vz);
    if (desSpeed > 0.01) {
      const targetRot = Math.atan2(desDirX, desDirZ);
      state.rotY = dampAngleShortest(state.rotY, targetRot, TURN_RATE, FIXED_MOVE_DT);
    } else if (postSpeed > 0.25) {
      const targetRot = Math.atan2(state.vx, state.vz);
      state.rotY = dampAngleShortest(state.rotY, targetRot, TURN_RATE, FIXED_MOVE_DT);
    }
  }

  // Prevent unbounded accumulator growth during extreme hitches
  if (substeps === MAX_SUBSTEPS && state.accumulator > FIXED_MOVE_DT) {
    state.accumulator = 0;
  }

  const velMag = Math.hypot(state.vx, state.vz);
  const activelyStepping = input.manualActive || input.clickPath.length > 0 || velMag > STOP_SPEED_EPS;
  let hardSnapped = false;

  if (input.serverPos) {
    const sp = input.serverPos;
    const errX = sp.x - state.x;
    const errZ = sp.z - state.z;
    const errDist = Math.hypot(errX, errZ);

    if (errDist > 10.5) {
      // Teleport / floor transition / respawn correction
      state.x = sp.x;
      state.z = sp.z;
      state.prevX = sp.x;
      state.prevZ = sp.z;
      state.vx = 0;
      state.vz = 0;
      state.rotY = sp.rotY;
      hardSnapped = true;
    } else if (!activelyStepping) {
      const timeSinceInput = input.nowMs - state.lastActiveInputAtMs;
      if (sp.moving && timeSinceInput > 220) {
        // Server auto-chase follow when player is not manually steering or click-walking
        const followAlpha = 1 - Math.exp(-12 * clampedFrameDt);
        state.x += errX * followAlpha;
        state.z += errZ * followAlpha;
        state.rotY = dampAngleShortest(state.rotY, sp.rotY, 12, clampedFrameDt);
      } else if (
        !sp.moving &&
        timeSinceInput > 360 &&
        sp.snapshotAtMs > state.lastActiveInputAtMs + 140 &&
        errDist > 0.22
      ) {
        // Gentle settle ONLY if a post-stop authoritative snapshot still disagrees past 0.22m deadband
        const blendAlpha = 1 - Math.exp(-6.5 * clampedFrameDt);
        state.x += errX * blendAlpha;
        state.z += errZ * blendAlpha;
      }
    } else if (
      errDist >
      computePredictionDeadbandMeters(input.maxSpeed, input.pingMs ?? 0, input.jitterMs ?? 0)
    ) {
      // Soft mid-move anti-desync correction without yanking normal client prediction lead
      const blendAlpha = 1 - Math.exp(-4.0 * clampedFrameDt);
      state.x += errX * blendAlpha;
      state.z += errZ * blendAlpha;
    }
  }

  // Smooth sub-step visual position using leftover accumulator fraction (eliminates 60Hz/120Hz beat judder)
  if (hardSnapped || substeps === 0) {
    state.renderX = state.x;
    state.renderZ = state.z;
  } else {
    const remAlpha = clampVal(state.accumulator / FIXED_MOVE_DT, 0, 1);
    state.renderX = state.prevX + (state.x - state.prevX) * remAlpha;
    state.renderZ = state.prevZ + (state.z - state.prevZ) * remAlpha;
  }

  const totalMoved = Math.hypot(state.x - startX, state.z - startZ);
  const effectiveSpeed = clampedFrameDt > 1e-4 ? totalMoved / clampedFrameDt : velMag;
  state.speed = effectiveSpeed;
  state.animMoving =
    activelyStepping ||
    Boolean(input.serverPos && !activelyStepping && input.nowMs - state.lastActiveInputAtMs > 220 && input.serverPos.moving) ||
    totalMoved > 0.012;

  return {
    movedThisFrame: totalMoved > 0.0005 || velMag > STOP_SPEED_EPS,
    isManuallyControlled: hadInputInSubsteps || input.manualActive || input.clickPath.length > 0,
    isStoppedFromInput: !activelyStepping && input.nowMs - state.lastActiveInputAtMs <= 100,
  };
}
