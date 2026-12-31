import type { GraphicsQuality } from '../shared/gameData';

export const MOBILE_WEAK_MAX_DPR = 1.25;
export const AUTO_LOW_FPS_THRESHOLD = 40;
export const AUTO_RECOVERY_FPS_THRESHOLD = 55;
export const AUTO_LOW_SUSTAINED_MS = 2200;
export const AUTO_RECOVERY_SUSTAINED_MS = 10000;
export const AUTO_SCALE_COOLDOWN_MS = 8000;

const QUALITY_LADDER: GraphicsQuality[] = ['low', 'medium', 'high', 'ultra'];

function qualityIndex(q: GraphicsQuality): number {
  const idx = QUALITY_LADDER.indexOf(q);
  return idx >= 0 ? idx : QUALITY_LADDER.length - 1;
}

export interface DeviceCapabilityHints {
  isMobileDevice: boolean;
  isSoftwareGl: boolean;
  hardwareConcurrency?: number;
  deviceMemoryGb?: number;
  /** True when GPU itself is verified capable (discrete PC, Apple Silicon, or capable integrated GPU). */
  isCapableHardwareGpu?: boolean;
}

/**
 * Evaluates whether a device should use conservative weak/mobile budgets.
 * GPU capability is evaluated independently of CPU core count and RAM so capable
 * integrated/discrete PC GPUs are never misclassified as weak on 4-core / 4GB systems.
 * Software renderers (SwiftShader, llvmpipe, etc.) are always treated as constrained.
 */
export function isWeakOrMobileDevice(hints: DeviceCapabilityHints): boolean {
  if (hints.isSoftwareGl) return true;
  if (hints.isCapableHardwareGpu && !hints.isMobileDevice) return false;
  if (hints.isMobileDevice) return true;
  if (typeof hints.hardwareConcurrency === 'number' && hints.hardwareConcurrency > 0 && hints.hardwareConcurrency <= 4) {
    return true;
  }
  if (typeof hints.deviceMemoryGb === 'number' && hints.deviceMemoryGb > 0 && hints.deviceMemoryGb <= 4) {
    return true;
  }
  return false;
}

export function computeHardwareDprCap(params: {
  profileMaxDpr: number;
  isMobileDevice: boolean;
  isCapableMobileGpu: boolean;
  isSoftwareGl: boolean;
}): number {
  if (params.isSoftwareGl) return 1.0;
  if (params.isMobileDevice) {
    return params.isCapableMobileGpu
      ? Math.min(1.75, params.profileMaxDpr)
      : Math.min(MOBILE_WEAK_MAX_DPR, params.profileMaxDpr);
  }
  return params.profileMaxDpr;
}

export function computeCappedPixelRatio(params: {
  devicePixelRatio: number;
  profileMaxDpr: number;
  resolutionScale: number;
  isMobileOrWeak: boolean;
  isSoftwareGl: boolean;
}): number {
  const safeDpr = Number.isFinite(params.devicePixelRatio) && params.devicePixelRatio > 0 ? params.devicePixelRatio : 1;
  const safeRes = Number.isFinite(params.resolutionScale) && params.resolutionScale > 0 ? params.resolutionScale : 1;
  if (params.isSoftwareGl) {
    return Math.max(0.5, Math.min(1.0, safeRes));
  }
  const effectiveCap = params.isMobileOrWeak
    ? Math.min(MOBILE_WEAK_MAX_DPR, params.profileMaxDpr)
    : params.profileMaxDpr;
  return Math.max(0.5, Math.min(safeDpr, effectiveCap) * safeRes);
}

export type AutoScaleStage = 'none' | 'effects' | 'res85' | 'res72' | 'shadows' | 'tier';

export interface AutoQualityScalerState {
  lowFpsAccumMs: number;
  highFpsAccumMs: number;
  warmupRemainingMs: number;
  cooldownRemainingMs: number;
  stage: AutoScaleStage;
  /** Number of automatic quality tiers currently stepped down below the user's ceiling. */
  steppedDownTiers: number;
}

export function createAutoQualityScalerState(warmupMs = 3500): AutoQualityScalerState {
  return {
    lowFpsAccumMs: 0,
    highFpsAccumMs: 0,
    warmupRemainingMs: Math.max(0, warmupMs),
    cooldownRemainingMs: 0,
    stage: 'none',
    steppedDownTiers: 0,
  };
}

export interface AutoScaleDecision {
  action: 'none' | 'step_down_high' | 'step_down_medium' | 'switch_low' | 'trim_low_res' | 'step_up' | 'restore_res';
  nextQuality: GraphicsQuality;
  nextResolutionScale?: 0.75 | 0.85 | 1.0;
  disableMonsterShadows?: boolean;
  restoreShadows?: boolean;
  nextStage: AutoScaleStage;
}

/**
 * Pure FPS-based gradual auto quality scaler with hysteresis and recovery.
 * - Ignores warmup spikes and tab-switch outliers (> 250ms frame deltas).
 * - Steps DOWN gradually: Ultra → High → Medium → Low → res 0.75 (only if sustained < 40 FPS).
 * - Hysteresis deadzone (40..55 FPS) prevents rapid oscillation.
 * - Recovers UP gradually when sustained >= 55 FPS (and not thermally throttled), never exceeding ceilingQuality.
 */
export function stepAutoQualityScaler(
  state: AutoQualityScalerState,
  input: {
    frameDeltaMs: number;
    emaFps: number;
    currentQuality: GraphicsQuality;
    currentResolutionScale: number;
    isPausedOrShowcase: boolean;
    fpsCap: 'auto' | 30 | 60;
    ceilingQuality?: GraphicsQuality;
    thermalThrottled?: boolean;
  }
): AutoScaleDecision {
  const noop: AutoScaleDecision = {
    action: 'none',
    nextQuality: input.currentQuality,
    nextStage: state.stage,
  };

  if (input.isPausedOrShowcase) return noop;
  if (!Number.isFinite(input.frameDeltaMs) || input.frameDeltaMs <= 0 || input.frameDeltaMs > 250) {
    return noop;
  }
  if (state.warmupRemainingMs > 0) {
    state.warmupRemainingMs = Math.max(0, state.warmupRemainingMs - input.frameDeltaMs);
    return noop;
  }
  if (state.cooldownRemainingMs > 0) {
    state.cooldownRemainingMs = Math.max(0, state.cooldownRemainingMs - input.frameDeltaMs);
    return noop;
  }

  // Respect explicit 30 FPS cap so a steady 30 FPS lock never triggers unnecessary downgrades or upscales.
  const dropTriggerFps = input.fpsCap === 30 ? 26 : AUTO_LOW_FPS_THRESHOLD;
  const recoveryTriggerFps = input.fpsCap === 30 ? 28.5 : AUTO_RECOVERY_FPS_THRESHOLD;
  const ceiling: GraphicsQuality = input.ceilingQuality ?? 'ultra';
  const curIdx = qualityIndex(input.currentQuality);
  const ceilIdx = qualityIndex(ceiling);

  const isBelowTarget = input.emaFps > 0 && input.emaFps < dropTriggerFps;
  const isComfortablyAbove =
    input.emaFps >= recoveryTriggerFps && !input.thermalThrottled;

  // Hysteresis deadzone: decay accumulators slowly when sitting between drop & recovery thresholds.
  if (!isBelowTarget && !isComfortablyAbove) {
    state.lowFpsAccumMs = Math.max(0, state.lowFpsAccumMs - input.frameDeltaMs * 0.5);
    state.highFpsAccumMs = Math.max(0, state.highFpsAccumMs - input.frameDeltaMs * 0.5);
    return noop;
  }

  // Gradual recovery branch (only when previously auto-reduced below ceiling or resolution trimmed)
  if (isComfortablyAbove) {
    state.lowFpsAccumMs = Math.max(0, state.lowFpsAccumMs - input.frameDeltaMs * 0.75);
    const canRestoreRes = input.currentQuality === 'low' && input.currentResolutionScale < 1.0 && state.stage === 'res72';
    const canStepUp = state.steppedDownTiers > 0 && curIdx < ceilIdx;
    if (!canRestoreRes && !canStepUp) {
      state.highFpsAccumMs = 0;
      return noop;
    }

    state.highFpsAccumMs += input.frameDeltaMs;
    if (state.highFpsAccumMs < AUTO_RECOVERY_SUSTAINED_MS) {
      return noop;
    }

    state.highFpsAccumMs = 0;
    state.cooldownRemainingMs = AUTO_SCALE_COOLDOWN_MS;

    if (canRestoreRes) {
      state.stage = 'tier';
      return {
        action: 'restore_res',
        nextQuality: 'low',
        nextResolutionScale: 1.0,
        nextStage: 'tier',
      };
    }

    const nextQuality = QUALITY_LADDER[Math.min(ceilIdx, curIdx + 1)];
    state.steppedDownTiers = Math.max(0, state.steppedDownTiers - 1);
    const nextStage: AutoScaleStage = state.steppedDownTiers === 0 ? 'none' : 'tier';
    state.stage = nextStage;
    return {
      action: 'step_up',
      nextQuality,
      restoreShadows: nextQuality !== 'low',
      nextStage,
    };
  }

  // Gradual step-down branch (Ultra → High → Medium → Low → res 0.75)
  state.highFpsAccumMs = 0;
  state.lowFpsAccumMs += input.frameDeltaMs;
  if (state.lowFpsAccumMs < AUTO_LOW_SUSTAINED_MS) {
    return noop;
  }

  state.lowFpsAccumMs = 0;
  state.cooldownRemainingMs = AUTO_SCALE_COOLDOWN_MS;

  if (input.currentQuality === 'ultra') {
    state.steppedDownTiers++;
    state.stage = 'tier';
    return {
      action: 'step_down_high',
      nextQuality: 'high',
      nextStage: 'tier',
    };
  }
  if (input.currentQuality === 'high') {
    state.steppedDownTiers++;
    state.stage = 'tier';
    return {
      action: 'step_down_medium',
      nextQuality: 'medium',
      nextStage: 'tier',
    };
  }
  if (input.currentQuality === 'medium') {
    state.steppedDownTiers++;
    state.stage = 'tier';
    return {
      action: 'switch_low',
      nextQuality: 'low',
      disableMonsterShadows: true,
      nextStage: 'tier',
    };
  }

  if (input.currentResolutionScale > 0.75) {
    state.stage = 'res72';
    return {
      action: 'trim_low_res',
      nextQuality: 'low',
      nextResolutionScale: 0.75,
      disableMonsterShadows: true,
      nextStage: 'res72',
    };
  }

  return noop;
}

/**
 * Updates smoothed frame time EMA for real frame deltas up to 4500ms while
 * still ignoring background tab-switch pauses (>= 4500ms).
 */
export function stepFrameTimeEma(prevEmaMs: number, frameDeltaMs: number): number {
  if (!Number.isFinite(frameDeltaMs) || frameDeltaMs <= 0.5 || frameDeltaMs >= 4500) {
    return prevEmaMs;
  }
  const alpha = frameDeltaMs >= 150 ? 0.28 : 0.14;
  return prevEmaMs + (frameDeltaMs - prevEmaMs) * alpha;
}
