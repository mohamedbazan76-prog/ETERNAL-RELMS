import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_LOW_FPS_THRESHOLD,
  AUTO_LOW_SUSTAINED_MS,
  MOBILE_WEAK_MAX_DPR,
  computeCappedPixelRatio,
  computeHardwareDprCap,
  createAutoQualityScalerState,
  isWeakOrMobileDevice,
  stepAutoQualityScaler,
  stepFrameTimeEma,
} from './autoQualityScaler';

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

test('FPS auto quality scaler switches to Low graphics after sustained FPS < 40 and ignores warmup/spikes', () => {
  const scaler = createAutoQualityScalerState(400);

  // During warmup (10 * 40ms = 400ms): low FPS does not trigger switch yet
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

  // Sustained FPS below 40 switches directly to 'low' and disables monster shadows
  let triggered: ReturnType<typeof stepAutoQualityScaler> | null = null;
  const steps = Math.ceil(AUTO_LOW_SUSTAINED_MS / 35) + 2;
  for (let i = 0; i < steps; i++) {
    const dec = stepAutoQualityScaler(scaler, {
      frameDeltaMs: 35,
      emaFps: AUTO_LOW_FPS_THRESHOLD - 6,
      currentQuality: 'ultra',
      currentResolutionScale: 1.0,
      isPausedOrShowcase: false,
      fpsCap: 'auto',
    });
    if (dec.action !== 'none') {
      triggered = dec;
      break;
    }
  }
  assert.ok(triggered, 'Expected auto scaler to trigger when sustained FPS < 40');
  assert.equal(triggered.action, 'switch_low');
  assert.equal(triggered.nextQuality, 'low');
  assert.equal(triggered.disableMonsterShadows, true);

  // Healthy >= 45 FPS keeps quality untouched
  const healthyScaler = createAutoQualityScalerState(0);
  for (let i = 0; i < 120; i++) {
    const dec = stepAutoQualityScaler(healthyScaler, {
      frameDeltaMs: 16.67,
      emaFps: 60,
      currentQuality: 'high',
      currentResolutionScale: 1.0,
      isPausedOrShowcase: false,
      fpsCap: 'auto',
    });
    assert.equal(dec.action, 'none');
  }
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

test('computeHardwareDprCap and isCapableHardwareGpu unlock capable PC/Android GPUs without raising software GL', () => {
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

