import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  EntitySnapshotBuffer,
  dampRemoteRenderPosition,
  lerpAngleShortest,
  sampleInterpolatedEntity,
  stepEntityAnimMotion,
} from './entityInterpolation';

describe('entityInterpolation', () => {
  it('interpolates smoothly between bracketing 10 Hz server snapshots without sawtooth lurch', () => {
    const buf = new EntitySnapshotBuffer();
    buf.push(1000, 0, 0, 0, 0, true);
    buf.push(1100, 4, 0, Math.PI * 0.5, 0, true);
    buf.push(1200, 8, 0, Math.PI, 0, true);

    // At now=1265 with 115ms delay => renderTime=1150 (midpoint between 1100 and 1200)
    const mid = sampleInterpolatedEntity(buf, 1265, { interpDelayMs: 115 });
    assert.ok(mid);
    assert.ok(Math.abs(mid.x - 6.0) < 1e-6);
    assert.ok(Math.abs(mid.speed - 40) < 1e-6);
    assert.equal(mid.extrapolated, false);
    assert.equal(mid.moving, true);
  });

  it('uses shortest-arc angle interpolation across +/-PI wraparound', () => {
    const ang = lerpAngleShortest(Math.PI - 0.1, -Math.PI + 0.1, 0.5);
    assert.ok(Math.abs(Math.abs(ang) - Math.PI) < 1e-5);
  });

  it('extrapolates gently when a packet arrives late and clamps after maxExtrapMs', () => {
    const buf = new EntitySnapshotBuffer();
    buf.push(1000, 0, 0, 0, 0, true);
    buf.push(1100, 1, 0, 0, 0, true); // 10 m/s velocity

    // now=1295, delay=115 => renderTime=1180 (80ms past latest=1100)
    const late = sampleInterpolatedEntity(buf, 1295, { interpDelayMs: 115, maxExtrapMs: 160 });
    assert.ok(late);
    assert.equal(late.extrapolated, true);
    assert.ok(late.x > 1.0 && late.x < 1.8);

    // Very late packet clamps smoothly instead of flying away
    const capped1 = sampleInterpolatedEntity(buf, 1600, { interpDelayMs: 115, maxExtrapMs: 160 });
    const capped2 = sampleInterpolatedEntity(buf, 2200, { interpDelayMs: 115, maxExtrapMs: 160 });
    assert.ok(capped1 && capped2);
    assert.ok(Math.abs(capped1.x - capped2.x) < 1e-6);
    assert.ok(capped1.x <= 1.85);
  });

  it('snaps cleanly on teleport or floor change without streaking across the map', () => {
    const buf = new EntitySnapshotBuffer();
    buf.push(1000, 0, 0, 0, 0, true);
    buf.push(1100, 50, 50, 0, -1, false);
    const s = sampleInterpolatedEntity(buf, 1215, { interpDelayMs: 115 });
    assert.ok(s);
    assert.equal(s.x, 50);
    assert.equal(s.z, 50);
    assert.equal(s.snapped, true);
  });

  it('applies speed damping & hysteresis to avoid walk/idle animation popping', () => {
    const start = stepEntityAnimMotion(0, false, 6.0, true, 1 / 60);
    assert.equal(start.moving, true);
    // Tiny single-frame velocity dip still stays moving until speed settles
    const mid = stepEntityAnimMotion(3.5, true, 0.25, false, 1 / 60);
    assert.equal(mid.moving, true);
    const stopped = stepEntityAnimMotion(0.15, true, 0.0, false, 0.08);
    assert.equal(stopped.moving, false);
  });

  it('smoothly damps minor network catchups while immediately snapping teleports', () => {
    const damped = dampRemoteRenderPosition(10, 0, 10, 11, 0, 10, 1 / 60, false);
    assert.ok(damped.x > 10.1 && damped.x < 10.6, `Expected smooth non-snapping ease, got x=${damped.x}`);
    const snapped = dampRemoteRenderPosition(10, 0, 10, 35, 0, 10, 1 / 60, true);
    assert.equal(snapped.x, 35);
  });
});
