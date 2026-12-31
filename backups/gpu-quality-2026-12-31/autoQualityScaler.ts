import type { GraphicsQuality } from '../shared/gameData';

export const MOBILE_WEAK_MAX_DPR = 1.25;
export const AUTO_LOW_FPS_THRESHOLD = 40;
export const AUTO_LOW_SUSTAINED_MS = 2200;
export const AUTO_SCALE_COOLDOWN_MS = 8000;

export interface DeviceCapabilityHints {
  isMobileDevice: boolean;
  isSoftwareGl: boolean;
  hardwareConcurrency?: number;
  deviceMemoryGb?: number;
  isCapableHardwareGpu?: boolean;
}

export function isWeakOrMobileDevice(hints: DeviceCapabilityHints): boolean {
  if (hints.isSoftwareGl) return true;
  if (hints.isCapableHardwareGpu && !hints.isMobileDevice) return false;
  if (hints.isMobileDevice || hints.isSoftwareGl) return true;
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
}

export function createAutoQualityScalerState(warmupMs = 3500): AutoQualityScalerState {
  return {
    lowFpsAccumMs: 0,
    highFpsAccumMs: 0,
    warmupRemainingMs: Math.max(0, warmupMs),
    cooldownRemainingMs: 0,
    stage: 'none',
  };
}

export interface AutoScaleDecision {
  action: 'none' | 'step_down_medium' | 'switch_low' | 'trim_low_res';
  nextQuality: GraphicsQuality;
  nextResolutionScale?: 0.75 | 0.85;
  disableMonsterShadows?: boolean;
  nextStage: AutoScaleStage;
}

/**
 * Pure FPS-based auto quality scaler.
 * - Ignores warmup spikes and tab-switch outliers (> 250ms frame deltas).
 * - Automatically steps down / switches to 'low' graphics when sustained FPS < 40.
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

  // If player deliberately capped at 30 FPS, use 26 FPS as the drop trigger so 30 FPS lock doesn't fight itself
  const triggerFps = input.fpsCap === 30 ? 26 : AUTO_LOW_FPS_THRESHOLD;
  const isBelowTarget = input.emaFps > 0 && input.emaFps < triggerFps;

  if (!isBelowTarget) {
    state.lowFpsAccumMs = Math.max(0, state.lowFpsAccumMs - input.frameDeltaMs * 0.5);
    state.highFpsAccumMs += input.frameDeltaMs;
    return noop;
  }

  state.highFpsAccumMs = 0;
  state.lowFpsAccumMs += input.frameDeltaMs;

  if (state.lowFpsAccumMs < AUTO_LOW_SUSTAINED_MS) {
    return noop;
  }

  state.lowFpsAccumMs = 0;
  state.cooldownRemainingMs = AUTO_SCALE_COOLDOWN_MS;

  if (input.currentQuality !== 'low') {
    // Severe drop (<32 FPS) or medium/high already struggling -> switch directly to 'low'
    if (input.emaFps < 32 || input.currentQuality === 'medium') {
      state.stage = 'tier';
      return {
        action: 'switch_low',
        nextQuality: 'low',
        disableMonsterShadows: true,
        nextStage: 'tier',
      };
    }
    // Ultra/High mildly under 40 FPS (32-39 FPS): drop to 'low' directly as well so frame-rate recovers above 40 cleanly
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

