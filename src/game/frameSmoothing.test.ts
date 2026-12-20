import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DT,
  MAX_SIM_DT,
  computeNextFrameAnchor,
  computeSmoothedDt,
  expDampFactor,
  snapShadowAnchor,
} from './frameSmoothing';

test('computeSmoothedDt clamps spikes and smooths single-frame jitter', () => {
  assert.equal(computeSmoothedDt(0, DEFAULT_DT), DEFAULT_DT);
  assert.equal(computeSmoothedDt(NaN, 1 / 60), 1 / 60);

  const spike = computeSmoothedDt(0.5, 1 / 60);
  assert.ok(spike < MAX_SIM_DT, `expected spike clamped/smoothed, got ${spike}`);
  assert.ok(spike > 1 / 60, 'smoothed dt should nudge upward on spike');

  let dt = 1 / 60;
  for (let i = 0; i < 20; i++) dt = computeSmoothedDt(1 / 30, dt);
  assert.ok(Math.abs(dt - 1 / 30) < 0.001, `expected convergence to 1/30, got ${dt}`);
});

test('computeNextFrameAnchor preserves remainder to avoid frame-cap drift', () => {
  const interval = 1000 / 60;
  const anchor = computeNextFrameAnchor(100 + interval + 2.0, 100, interval);
  assert.ok(Math.abs(anchor - (100 + interval)) < 0.01, `expected drift-free anchor, got ${anchor}`);

  // Large pause resets cleanly to now
  assert.equal(computeNextFrameAnchor(5000, 100, interval), 5000);
});

test('snapShadowAnchor aligns XZ to exact shadow-map world texels', () => {
  const half = 28;
  const size = 2048;
  const texel = (half * 2) / size;
  const a = snapShadowAnchor(10.002, -5.001, half, size);
  const b = snapShadowAnchor(10.004, -5.003, half, size);
  assert.ok(Math.abs(a.x / texel - Math.round(a.x / texel)) < 1e-6);
  assert.ok(Math.abs(a.z / texel - Math.round(a.z / texel)) < 1e-6);
  assert.ok(Math.abs(a.x - b.x) < texel * 1.001);
});

test('expDampFactor matches consistently across 30fps and 60fps steps', () => {
  const oneAt30 = expDampFactor(6, 1 / 30);
  const oneAt60 = expDampFactor(6, 1 / 60);
  const twoAt60 = 1 - (1 - oneAt60) * (1 - oneAt60);
  assert.ok(Math.abs(oneAt30 - twoAt60) < 1e-9);
  assert.equal(expDampFactor(5, 0), 0);
});
