import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_LOW_FPS_THRESHOLD,
  AUTO_LOW_SUSTAINED_MS,
  AUTO_RECOVERY_FPS_THRESHOLD,
  AUTO_RECOVERY_SUSTAINED_MS,
  MOBILE_WEAK_MAX_DPR,
  computeCappedPixelRatio,
  computeHardwareDprCap,
  createAutoQualityScalerState,
  isWeakOrMobileDevice,
  stepAutoQualityScaler,
  stepFrameTimeEma,
} from './autoQualityScaler';
import type { GraphicsQuality } from '../shared/gameData';

function driveScaler(
  scaler: ReturnType<typeof createAutoQualityScalerState>,
  opts: {
    fps: number;
    durationMs: number;
    stepMs?: number;
    quality: GraphicsQuality;
    resolutionScale?: number;
    ceilingQuality?: GraphicsQuality;
    thermalThrottled?: boolean;
  }
) {
  const stepMs = opts.stepMs ?? 40;
  const steps = Math.ceil(opts.durationMs / stepMs);
  for (let i = 0; i < steps; i++) {
    const dec = stepAutoQualityScaler(scaler, {
      frameDeltaMs: stepMs,
      emaFps: opts.fps,
      currentQuality: opts.quality,
      currentResolutionScale: opts.resolutionScale ?? 1.0,
      isPausedOrShowcase: false,
      fpsCap: 'auto',
      ceilingQuality: opts.ceilingQuality ?? 'ultra',
      thermalThrottled: opts.thermalThrottled,
    });
    if (dec.action !== 'none') return dec;
  }
  return { action: 'none' as const, nextQuality: opts.quality, nextStage: scaler.stage };
}

test('caps pixelRatio at 1.25 on mobile and weak devices while respecting profile caps on desktop', () => {
  assert.equal(
    isWeakOrMobileDevice({ isMobileDevice: true, isSoftwareGl: false, hardwareConcurrency: 8, deviceMemoryGb: 8 }),
    true
  );
  assert.equal(
    isWeakOrMobileDevice({ isMobileDevice: false, isSoftwareGl: false, hardwareConcurrency: 4, deviceMemoryGb: 8 }),
    true
  );
  assert.equal(
    isWeakOrMobileDevice({ isMobileDevice: false, isSoftwareGl: false, hardwareConcurrency: 8, deviceMemoryGb: 4 }),
    true
  );
  assert.equal(
    isWeakOrMobileDevice({ isMobileDevice: false, isSoftwareGl: false, hardwareConcurrency: 8, deviceMemoryGb: 16 }),
    false
  );

  const mobilePr = computeCappedPixelRatio({
    devicePixelRatio: 3.0,
    profileMaxDpr: 1.75,
    resolutionScale: 1.0,
    isMobileOrWeak: true,
    isSoftwareGl: false,
  });
  assert.equal(mobilePr, MOBILE_WEAK_MAX_DPR);

  const desktopPr = computeCappedPixelRatio({
    devicePixelRatio: 2.0,
    profileMaxDpr: 1.5,
    resolutionScale: 1.0,
    isMobileOrWeak: false,
    isSoftwareGl: false,
  });
  assert.equal(desktopPr, 1.5);
});

test('FPS auto quality scaler steps down gradually Ultra -> High -> Medium -> Low -> trim_low_res and ignores warmup/spikes', () => {
  const scaler = createAutoQualityScalerState(400);

  // During warmup (10 * 40ms = 400ms): no step down yet
  for (let i = 0; i < 10; i++) {
    const dec = stepAutoQualityScaler(scaler, {
      frameDeltaMs: 40,
      emaFps: 25,
      currentQuality: 'ultra',
      currentResolutionScale: 1.0,
      isPausedOrShowcase: false,
      fpsCap: 'auto',
    });
    assert.equal(dec.action, 'none');
  }

  // Outlier > 250ms (tab switch) is ignored cleanly
  const spikeDec = stepAutoQualityScaler(scaler, {
    frameDeltaMs: 900,
    emaFps: 20,
    currentQuality: 'ultra',
    currentResolutionScale: 1.0,
    isPausedOrShowcase: false,
    fpsCap: 'auto',
  });
  assert.equal(spikeDec.action, 'none');

  const d1 = driveScaler(scaler, { fps: AUTO_LOW_FPS_THRESHOLD - 6, durationMs: AUTO_LOW_SUSTAINED_MS + 100, quality: 'ultra' });
  assert.equal(d1.action, 'step_down_high');
  assert.equal(d1.nextQuality, 'high');

  scaler.cooldownRemainingMs = 0;
  const d2 = driveScaler(scaler, { fps: 30, durationMs: AUTO_LOW_SUSTAINED_MS + 100, quality: 'high' });
  assert.equal(d2.action, 'step_down_medium');
  assert.equal(d2.nextQuality, 'medium');

  scaler.cooldownRemainingMs = 0;
  const d3 = driveScaler(scaler, { fps: 28, durationMs: AUTO_LOW_SUSTAINED_MS + 100, quality: 'medium' });
  assert.equal(d3.action, 'switch_low');
  assert.equal(d3.nextQuality, 'low');
  assert.equal(d3.disableMonsterShadows, true);

  scaler.cooldownRemainingMs = 0;
  const d4 = driveScaler(scaler, { fps: 24, durationMs: AUTO_LOW_SUSTAINED_MS + 100, quality: 'low', resolutionScale: 1.0 });
  assert.equal(d4.action, 'trim_low_res');
  assert.equal(d4.nextResolutionScale, 0.75);
});

test('FPS auto quality scaler recovers gradually with ceiling enforcement and thermal throttle guard', () => {
  const scaler = createAutoQualityScalerState(0);

  // Step down Ultra -> High -> Medium
  const d1 = driveScaler(scaler, { fps: 30, durationMs: AUTO_LOW_SUSTAINED_MS + 100, quality: 'ultra', ceilingQuality: 'ultra' });
  assert.equal(d1.nextQuality, 'high');
  scaler.cooldownRemainingMs = 0;
  const d2 = driveScaler(scaler, { fps: 30, durationMs: AUTO_LOW_SUSTAINED_MS + 100, quality: 'high', ceilingQuality: 'ultra' });
  assert.equal(d2.nextQuality, 'medium');
  scaler.cooldownRemainingMs = 0;

  // Thermal throttle prevents auto-upscaling even at high FPS
  const throttled = driveScaler(scaler, {
    fps: 60,
    durationMs: AUTO_RECOVERY_SUSTAINED_MS + 200,
    quality: 'medium',
    ceilingQuality: 'ultra',
    thermalThrottled: true,
  });
  assert.equal(throttled.action, 'none');

  // Sustained >= 55 FPS recovers Medium -> High -> Ultra
  const r1 = driveScaler(scaler, { fps: AUTO_RECOVERY_FPS_THRESHOLD + 4, durationMs: AUTO_RECOVERY_SUSTAINED_MS + 200, quality: 'medium', ceilingQuality: 'ultra' });
  assert.equal(r1.action, 'step_up');
  assert.equal(r1.nextQuality, 'high');
  assert.equal(r1.restoreShadows, true);

  scaler.cooldownRemainingMs = 0;
  const r2 = driveScaler(scaler, { fps: 60, durationMs: AUTO_RECOVERY_SUSTAINED_MS + 200, quality: 'high', ceilingQuality: 'ultra' });
  assert.equal(r2.action, 'step_up');
  assert.equal(r2.nextQuality, 'ultra');

  // Never exceeds ceilingQuality
  scaler.cooldownRemainingMs = 0;
  const r3 = driveScaler(scaler, { fps: 60, durationMs: AUTO_RECOVERY_SUSTAINED_MS + 200, quality: 'ultra', ceilingQuality: 'ultra' });
  assert.equal(r3.action, 'none');
});

test('hysteresis deadzone (40..55 FPS) prevents quality oscillation', () => {
  const scaler = createAutoQualityScalerState(0);
  // Step down once to High so recovery would be eligible if threshold were met
  driveScaler(scaler, { fps: 32, durationMs: AUTO_LOW_SUSTAINED_MS + 100, quality: 'ultra', ceilingQuality: 'ultra' });
  scaler.cooldownRemainingMs = 0;

  // Spend 15s inside the deadzone (45..52 FPS): neither drops nor raises
  const mid = driveScaler(scaler, { fps: 48, durationMs: 15000, quality: 'high', ceilingQuality: 'ultra' });
  assert.equal(mid.action, 'none');
});

test('stepFrameTimeEma tracks genuine slow frames up to 250ms while strictly rejecting >250ms transition spikes', () => {
  let ema = 16.6;
  // Isolated zone-transition, shader-compile, and tab-switch outliers must NOT poison steady-state EMA
  for (const outlier of [251, 681, 1200, 12000, 0, -5, Number.NaN]) {
    ema = stepFrameTimeEma(ema, outlier);
    assert.equal(ema, 16.6, `Expected outlier ${outlier}ms to be ignored`);
  }

  // Genuine sustained slow frames (e.g. 120ms - 240ms) ARE tracked smoothly
  for (let i = 0; i < 12; i++) {
    ema = stepFrameTimeEma(ema, 180);
  }
  assert.ok(ema > 140 && ema <= 180, `Expected genuine slow-frame EMA between 140 and 180ms, got ${ema}`);

  // A subsequent 681ms transition stall must leave the tracked EMA untouched
  const afterStall = stepFrameTimeEma(ema, 681);
  assert.equal(afterStall, ema);
});

test('severe FPS overload (<25 FPS) steps down faster without jumping Ultra->Low in one frame, then recovers gradually', async () => {
  const {
    AUTO_SEVERE_COOLDOWN_MS,
    AUTO_SEVERE_FPS_THRESHOLD,
    AUTO_SEVERE_SUSTAINED_MS,
    FRAME_TIME_OUTLIER_MS,
  } = await import('./autoQualityScaler');

  assert.equal(FRAME_TIME_OUTLIER_MS, 250);
  const scaler = createAutoQualityScalerState(0);

  // Isolated >250ms spikes do not trigger severe overload
  const spike = stepAutoQualityScaler(scaler, {
    frameDeltaMs: 681,
    emaFps: 2.4,
    currentQuality: 'ultra',
    currentResolutionScale: 1.0,
    isPausedOrShowcase: false,
    fpsCap: 'auto',
    ceilingQuality: 'ultra',
  });
  assert.equal(spike.action, 'none');

  // Sustained <25 FPS for 1400ms steps Ultra -> Medium (NOT straight to Low) with shorter 2.5s cooldown
  const d1 = driveScaler(scaler, {
    fps: AUTO_SEVERE_FPS_THRESHOLD - 6,
    durationMs: AUTO_SEVERE_SUSTAINED_MS + 40,
    quality: 'ultra',
    ceilingQuality: 'ultra',
  });
  assert.equal(d1.action, 'step_down_medium');
  assert.equal(d1.nextQuality, 'medium');
  assert.equal(scaler.cooldownRemainingMs, AUTO_SEVERE_COOLDOWN_MS);
  assert.equal(scaler.steppedDownTiers, 2);

  // Cooldown prevents instant secondary drop on next frame
  const blocked = stepAutoQualityScaler(scaler, {
    frameDeltaMs: 40,
    emaFps: 15,
    currentQuality: 'medium',
    currentResolutionScale: 1.0,
    isPausedOrShowcase: false,
    fpsCap: 'auto',
    ceilingQuality: 'ultra',
  });
  assert.equal(blocked.action, 'none');

  // After cooldown, sustained <25 FPS steps Medium -> Low
  scaler.cooldownRemainingMs = 0;
  const d2 = driveScaler(scaler, {
    fps: 18,
    durationMs: AUTO_SEVERE_SUSTAINED_MS + 40,
    quality: 'medium',
    ceilingQuality: 'ultra',
  });
  assert.equal(d2.action, 'switch_low');
  assert.equal(d2.nextQuality, 'low');
  assert.equal(scaler.steppedDownTiers, 3);

  // Sustained >=55 FPS recovers one tier at a time (Low -> Medium -> High -> Ultra)
  scaler.cooldownRemainingMs = 0;
  const r1 = driveScaler(scaler, {
    fps: AUTO_RECOVERY_FPS_THRESHOLD + 5,
    durationMs: AUTO_RECOVERY_SUSTAINED_MS + 100,
    quality: 'low',
    ceilingQuality: 'ultra',
  });
  assert.equal(r1.action, 'step_up');
  assert.equal(r1.nextQuality, 'medium');
  assert.equal(r1.restoreShadows, true);

  // High -> Low allowed under severe overload from High
  const highScaler = createAutoQualityScalerState(0);
  const dh = driveScaler(highScaler, {
    fps: 16,
    durationMs: AUTO_SEVERE_SUSTAINED_MS + 40,
    quality: 'high',
    ceilingQuality: 'high',
  });
  assert.equal(dh.action, 'switch_low');
  assert.equal(dh.nextQuality, 'low');
});

test('computeHardwareDprCap and isCapableHardwareGpu unlock capable PC/integrated GPUs on 4-core/4GB systems without raising software GL', () => {
  assert.equal(
    isWeakOrMobileDevice({
      isMobileDevice: false,
      isSoftwareGl: false,
      isCapableHardwareGpu: true,
      hardwareConcurrency: 4,
      deviceMemoryGb: 4,
    }),
    false
  );
  assert.equal(
    isWeakOrMobileDevice({
      isMobileDevice: false,
      isSoftwareGl: true,
      isCapableHardwareGpu: true,
      hardwareConcurrency: 16,
      deviceMemoryGb: 32,
    }),
    true
  );
  assert.equal(
    computeHardwareDprCap({ profileMaxDpr: 2.0, isMobileDevice: false, isCapableMobileGpu: false, isSoftwareGl: false }),
    2.0
  );
  assert.equal(
    computeHardwareDprCap({ profileMaxDpr: 2.0, isMobileDevice: true, isCapableMobileGpu: true, isSoftwareGl: false }),
    1.75
  );
  assert.equal(
    computeHardwareDprCap({ profileMaxDpr: 2.0, isMobileDevice: true, isCapableMobileGpu: false, isSoftwareGl: false }),
    MOBILE_WEAK_MAX_DPR
  );
  assert.equal(
    computeHardwareDprCap({ profileMaxDpr: 2.0, isMobileDevice: false, isCapableMobileGpu: false, isSoftwareGl: true }),
    1.0
  );
});

test('building culling balances Low/Medium while preserving Showcase walls and untouched High/Ultra profiles', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('./GameEngine.ts', import.meta.url), 'utf8');

  const matchCull = (tier: string) => {
    const re = new RegExp(`${tier}:\\s*\\{[\\s\\S]*?buildingCullDist:\\s*(\\d+)`);
    const m = src.match(re);
    assert.ok(m, `Expected buildingCullDist for ${tier}`);
    return Number(m[1]);
  };

  assert.equal(matchCull('low'), 56);
  assert.equal(matchCull('medium'), 78);
  assert.equal(matchCull('high'), 125);
  assert.equal(matchCull('ultra'), 150);

  const showcaseMatch = src.match(/export const SHOWCASE_MIN_BUILDING_CULL_DIST\s*=\s*(\d+)/);
  assert.ok(showcaseMatch, 'Expected SHOWCASE_MIN_BUILDING_CULL_DIST export');
  assert.equal(Number(showcaseMatch[1]), 92);
  assert.ok(
    src.includes('Math.max(SHOWCASE_MIN_BUILDING_CULL_DIST, this.profile.buildingCullDist)'),
    'Expected showcase culling to enforce minimum courtyard wall distance'
  );
  assert.ok(
    src.includes('this.resetFrameTimeBaseline('),
    'Expected EMA baseline reset on transitions'
  );
});

