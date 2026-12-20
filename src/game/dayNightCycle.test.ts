import test from 'node:test';
import assert from 'node:assert/strict';
import { computeDayNightState, DAY_NIGHT_CYCLE_SECONDS } from './dayNightCycle';

test('computeDayNightState cycles cleanly through dawn, day, dusk, and night', () => {
  const dawn = computeDayNightState(0, { isSurface: true, lampsEnabled: true });
  const day = computeDayNightState(DAY_NIGHT_CYCLE_SECONDS * 0.25, { isSurface: true, lampsEnabled: true });
  const dusk = computeDayNightState(DAY_NIGHT_CYCLE_SECONDS * 0.5, { isSurface: true, lampsEnabled: true });
  const night = computeDayNightState(DAY_NIGHT_CYCLE_SECONDS * 0.75, { isSurface: true, lampsEnabled: true });

  assert.equal(dawn.phase, 'dawn');
  assert.equal(day.phase, 'day');
  assert.equal(dusk.phase, 'dusk');
  assert.equal(night.phase, 'night');

  assert.ok(day.daylight > 0.95);
  assert.ok(night.daylight < 0.2);
  assert.ok(night.starOpacity > 0.8);
  assert.equal(day.starOpacity, 0);
  assert.ok(dawn.dawnMix > 0.9);
  assert.ok(dusk.duskMix > 0.9);
});

test('lamps, glowing windows, and flame pools brighten strongly at night and respect lampsEnabled toggle', () => {
  const day = computeDayNightState(DAY_NIGHT_CYCLE_SECONDS * 0.25, { isSurface: true, lampsEnabled: true });
  const night = computeDayNightState(DAY_NIGHT_CYCLE_SECONDS * 0.75, { isSurface: true, lampsEnabled: true });
  const nightNoLamps = computeDayNightState(DAY_NIGHT_CYCLE_SECONDS * 0.75, { isSurface: true, lampsEnabled: false });

  assert.ok(night.windowGlow > day.windowGlow * 3);
  assert.ok(night.lanternGlow > day.lanternGlow * 2);
  assert.ok(night.lampPoolOpacity > day.lampPoolOpacity * 3);

  assert.equal(nightNoLamps.lampPoolOpacity, 0);
  assert.ok(nightNoLamps.windowGlow < 0.2);
  assert.ok(nightNoLamps.lanternGlow < 0.2);
});

test('underground floors keep readable torches and zero sky stars regardless of time of day', () => {
  const ugNoon = computeDayNightState(DAY_NIGHT_CYCLE_SECONDS * 0.25, { isSurface: false, lampsEnabled: true });
  assert.equal(ugNoon.starOpacity, 0);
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
