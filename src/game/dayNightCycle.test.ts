import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampDayNightCycleSeconds,
  computeDayNightState,
  computeServerCycleElapsedSec,
  DAY_NIGHT_CYCLE_SECONDS,
  formatGameTimeOfDay,
  getNightBrightnessProfile,
  MAX_DAY_NIGHT_CYCLE_SECONDS,
  MIN_DAY_NIGHT_CYCLE_SECONDS,
} from './dayNightCycle';

test('computeDayNightState cycles cleanly through dawn, day, dusk, and night with ~80% daylight / ~20% night', () => {
  const dawn = computeDayNightState(0.01 * DAY_NIGHT_CYCLE_SECONDS, { isSurface: true, lampsEnabled: true });
  const day = computeDayNightState(DAY_NIGHT_CYCLE_SECONDS * 0.40, { isSurface: true, lampsEnabled: true });
  const dusk = computeDayNightState(DAY_NIGHT_CYCLE_SECONDS * 0.775, { isSurface: true, lampsEnabled: true });
  const night = computeDayNightState(DAY_NIGHT_CYCLE_SECONDS * 0.90, { isSurface: true, lampsEnabled: true });

  assert.equal(dawn.phase, 'dawn');
  assert.equal(day.phase, 'day');
  assert.equal(dusk.phase, 'dusk');
  assert.equal(night.phase, 'night');

  assert.ok(day.daylight > 0.95);
  assert.ok(night.daylight < 0.2);
  assert.ok(night.starOpacity > 0.8);
  assert.equal(day.starOpacity, 0);
  assert.ok(dawn.dawnMix > 0.85);
  assert.ok(dusk.duskMix > 0.85);

  // Sample 1000 evenly spaced points across full cycle to verify ~80% sunlit / ~20% night
  let sunlitCount = 0;
  let nightCount = 0;
  let prevDaylight = computeDayNightState(0, { isSurface: true }).daylight;
  let maxStepJump = 0;
  const samples = 1000;
  for (let i = 0; i < samples; i++) {
    const st = computeDayNightState((DAY_NIGHT_CYCLE_SECONDS * i) / samples, { isSurface: true });
    if (st.phase === 'night') nightCount++;
    else sunlitCount++;
    maxStepJump = Math.max(maxStepJump, Math.abs(st.daylight - prevDaylight));
    prevDaylight = st.daylight;
  }
  const sunlitRatio = sunlitCount / samples;
  const nightRatio = nightCount / samples;
  assert.ok(sunlitRatio >= 0.79 && sunlitRatio <= 0.81, `Expected ~80% sunlit, got ${sunlitRatio}`);
  assert.ok(nightRatio >= 0.19 && nightRatio <= 0.21, `Expected ~20% night, got ${nightRatio}`);
  assert.ok(maxStepJump < 0.05, `Expected smooth daylight transition, max step jump was ${maxStepJump}`);
});

test('lamps, glowing windows, and flame pools brighten strongly at night and respect lampsEnabled toggle', () => {
  const day = computeDayNightState(DAY_NIGHT_CYCLE_SECONDS * 0.40, { isSurface: true, lampsEnabled: true });
  const night = computeDayNightState(DAY_NIGHT_CYCLE_SECONDS * 0.90, { isSurface: true, lampsEnabled: true });
  const nightNoLamps = computeDayNightState(DAY_NIGHT_CYCLE_SECONDS * 0.90, { isSurface: true, lampsEnabled: false });

  assert.ok(night.windowGlow > day.windowGlow * 3);
  assert.ok(night.lanternGlow > day.lanternGlow * 2);
  assert.ok(night.lampPoolOpacity > day.lampPoolOpacity * 3);

  assert.equal(nightNoLamps.lampPoolOpacity, 0);
  assert.ok(nightNoLamps.windowGlow < 0.2);
  assert.ok(nightNoLamps.lanternGlow < 0.2);
});

test('underground floors keep readable torches and zero sky stars regardless of time of day', () => {
  const ugNoon = computeDayNightState(DAY_NIGHT_CYCLE_SECONDS * 0.40, { isSurface: false, lampsEnabled: true });
  assert.equal(ugNoon.starOpacity, 0);
  assert.equal(ugNoon.daylight, 0);
  assert.equal(ugNoon.nightMix, 1);
  assert.ok(ugNoon.lanternGlow >= 2.0);
  assert.ok(ugNoon.flameGlow >= 1.8);
  assert.equal(ugNoon.lampPoolOpacity, 0);
});

test('sun arc keeps positive elevation so shadows never flatten below ground', () => {
  for (let i = 0; i < 24; i++) {
    const st = computeDayNightState((DAY_NIGHT_CYCLE_SECONDS / 24) * i, { isSurface: true });
    assert.ok(st.sunOffset.y >= 19.9, `sun height too low at step ${i}: ${st.sunOffset.y}`);
  }
});

test('default cycle duration is 15 min configurable 10-20 min and server clock sync produces shared time-of-day labels', () => {
  assert.equal(DAY_NIGHT_CYCLE_SECONDS, 900);
  assert.equal(clampDayNightCycleSeconds(undefined), 900);
  assert.equal(clampDayNightCycleSeconds(120), MIN_DAY_NIGHT_CYCLE_SECONDS);
  assert.equal(clampDayNightCycleSeconds(3600), MAX_DAY_NIGHT_CYCLE_SECONDS);
  assert.equal(clampDayNightCycleSeconds(720), 720);

  const cycle = 900;
  assert.equal(formatGameTimeOfDay(0, cycle).label, 'Dawn 06:00');
  assert.equal(formatGameTimeOfDay(cycle * 0.40 * 1000, cycle).label, 'Day 12:00');
  assert.equal(formatGameTimeOfDay(cycle * 0.75 * 1000, cycle).label, 'Dusk 18:00');
  assert.equal(formatGameTimeOfDay(cycle * 0.90 * 1000, cycle).label, 'Night 00:00');

  // Two players synced to same server timestamp compute identical cycle time
  const sharedNow = 1_797_938_123_456;
  const elapsedA = computeServerCycleElapsedSec(sharedNow, cycle);
  const elapsedB = computeServerCycleElapsedSec(sharedNow, cycle);
  assert.equal(elapsedA, elapsedB);
});

test('night brightness profiles default to bright and monotonically brighten nights and caves', () => {
  const low = getNightBrightnessProfile('low');
  const normal = getNightBrightnessProfile('normal');
  const bright = getNightBrightnessProfile('bright');
  const fallback = getNightBrightnessProfile(undefined);

  assert.deepEqual(fallback, bright);
  assert.ok(low.minSunFloor < normal.minSunFloor && normal.minSunFloor < bright.minSunFloor);
  assert.ok(low.hemiRetain < normal.hemiRetain && normal.hemiRetain < bright.hemiRetain);
  assert.ok(low.caveHemiIntensity < normal.caveHemiIntensity && normal.caveHemiIntensity < bright.caveHemiIntensity);
  assert.ok(low.caveAmbientIntensity < normal.caveAmbientIntensity && normal.caveAmbientIntensity < bright.caveAmbientIntensity);
  assert.ok(low.cavePlayerFillIntensity < normal.cavePlayerFillIntensity && normal.cavePlayerFillIntensity < bright.cavePlayerFillIntensity);
  assert.ok(low.playerCaveGlowOpacity < normal.playerCaveGlowOpacity && normal.playerCaveGlowOpacity < bright.playerCaveGlowOpacity);
  assert.ok(bright.hemiRetain >= 0.9);
  assert.ok(bright.minSunFloor >= 0.58);
  assert.ok(low.caveAmbientIntensity >= 0.55);
  assert.ok(bright.cavePlayerFillIntensity >= 3.0);
});

