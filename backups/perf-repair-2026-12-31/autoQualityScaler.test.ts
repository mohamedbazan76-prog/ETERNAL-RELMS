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

test('stepFrameTimeEma tracks slow frames cleanly up to 4500ms while ignoring long tab switches', () => {
  let ema = 16.6;
  for (let i = 0; i < 6; i++) {
    ema = stepFrameTimeEma(ema, 1200);
  }
  assert.ok(ema > 900, `Expected slow-frame EMA to climb past 900ms, got ${ema}`);
  const afterTabSwitch = stepFrameTimeEma(ema, 12000);
  assert.equal(afterTabSwitch, ema);
  const afterZero = stepFrameTimeEma(ema, 0);
  assert.equal(afterZero, ema);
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
