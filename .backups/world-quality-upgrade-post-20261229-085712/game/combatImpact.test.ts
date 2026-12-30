import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeHitStopSec,
  computeKnockbackDist,
  computeSquashStretch,
  computeHitFlashRgb,
  computeScreenShakeOffset,
  computeDamageRatio,
  computeDamageNumberScale,
  resolveVfxIntensityProfile,
  computeAudioImpactWeight,
  computeSwingArcCurve,
  isBossTemplateId,
} from './combatImpact.ts';

test('computeHitStopSec stays inside 40-90ms for hits and extends on crits/kills', () => {
  const light = computeHitStopSec({ damageRatio: 0.1 });
  const heavy = computeHitStopSec({ isHeavy: true, damageRatio: 0.9 });
  const crit = computeHitStopSec({ isCrit: true, damageRatio: 0.6 });
  const kill = computeHitStopSec({ isKill: true, damageRatio: 0.6 });
  const bossKill = computeHitStopSec({ isBossKill: true });
  const classic = computeHitStopSec({ isCrit: true, isKill: true, combatStyle: 'classic' });

  assert.ok(light >= 0.04 && light <= 0.09, `light hit-stop ${light}`);
  assert.ok(heavy >= 0.068 && heavy <= 0.09, `heavy hit-stop ${heavy}`);
  assert.ok(crit > heavy, 'crit hit-stop should exceed heavy');
  assert.ok(kill > crit, 'kill hit-stop should exceed crit');
  assert.ok(bossKill > kill, 'boss kill hit-stop should exceed normal kill');
  assert.equal(classic, 0);
});

test('computeKnockbackDist scales with damage ratio and crit', () => {
  const small = computeKnockbackDist({ damageRatio: 0.1 });
  const large = computeKnockbackDist({ damageRatio: 0.95 });
  const crit = computeKnockbackDist({ isCrit: true, damageRatio: 0.95 });
  const blocked = computeKnockbackDist({ blocked: true, damageRatio: 0.5 });

  assert.ok(large > small);
  assert.ok(crit > large);
  assert.ok(blocked < large);
});

test('computeSquashStretch is volume preserving and inactive in classic mode', () => {
  const peak = computeSquashStretch(0.8, 1, 'enhanced');
  assert.ok(peak.scaleY < 1, 'should squash vertically on peak impact');
  assert.ok(peak.scaleX > 1, 'should widen horizontally on peak impact');
  const vol = peak.scaleX * peak.scaleY * peak.scaleZ;
  assert.ok(Math.abs(vol - 1) < 0.001, `expected volume ~1, got ${vol}`);

  const classic = computeSquashStretch(0.8, 1, 'classic');
  assert.deepEqual(classic, { scaleX: 1, scaleY: 1, scaleZ: 1 });
});

test('computeHitFlashRgb peaks bright white then tints toward element color', () => {
  const fireTint: [number, number, number] = [0.95, 0.25, 0.05];
  const peak = computeHitFlashRgb(fireTint, 0.95, false, 'enhanced');
  const tail = computeHitFlashRgb(fireTint, 0.35, false, 'enhanced');
  assert.ok(peak[2] > tail[2], 'blue channel should be much higher during white flash peak');
  assert.ok(tail[0] > tail[2], 'tail flash should be tinted warmly by fire element');
  assert.deepEqual(computeHitFlashRgb(fireTint, 0, false, 'enhanced'), [0, 0, 0]);
});

test('computeScreenShakeOffset respects off/low/normal settings and stays subtle', () => {
  assert.deepEqual(computeScreenShakeOffset(0.35, 'off', 1.2), { x: 0, y: 0 });
  const low = computeScreenShakeOffset(0.3, 'low', 1.23);
  const normal = computeScreenShakeOffset(0.3, 'normal', 1.23);
  assert.ok(Math.hypot(normal.x, normal.y) > Math.hypot(low.x, low.y));
  assert.ok(Math.hypot(normal.x, normal.y) < 0.6);
});

test('computeDamageRatio and computeDamageNumberScale scale cleanly', () => {
  assert.equal(computeDamageRatio(0), 0);
  const rSmall = computeDamageRatio(12);
  const rBig = computeDamageRatio(450);
  assert.ok(rBig > rSmall);

  const sSmall = computeDamageNumberScale(12, false, 'normal', 'enhanced');
  const sBig = computeDamageNumberScale(450, false, 'normal', 'enhanced');
  const sCrit = computeDamageNumberScale(450, true, 'crit', 'enhanced');
  assert.ok(sBig > sSmall);
  assert.ok(sCrit > sBig);
  assert.equal(computeDamageNumberScale(450, true, 'crit', 'classic'), 1);
});

test('resolveVfxIntensityProfile orders low < normal < high caps', () => {
  const low = resolveVfxIntensityProfile('low');
  const normal = resolveVfxIntensityProfile('normal');
  const high = resolveVfxIntensityProfile('high');
  assert.ok(low.particleMult < normal.particleMult && normal.particleMult < high.particleMult);
  assert.ok(low.maxLights < normal.maxLights && normal.maxLights < high.maxLights);
  assert.equal(low.allowLootSparkles, false);
  assert.equal(high.allowLootSparkles, true);
});

test('computeAudioImpactWeight deepens pitch and boosts gain for heavier hits', () => {
  const light = computeAudioImpactWeight(0.1, false);
  const heavy = computeAudioImpactWeight(0.9, false);
  const crit = computeAudioImpactWeight(0.9, true);
  assert.ok(heavy.pitchScale < light.pitchScale);
  assert.ok(heavy.gainScale > light.gainScale);
  assert.ok(crit.pitchScale < heavy.pitchScale);
  assert.ok(crit.gainScale > heavy.gainScale);
});

test('computeSwingArcCurve winds up negative, snaps forward through contact, and returns to zero', () => {
  assert.ok(computeSwingArcCurve(0.86) < 0, 'wind-up should pull back negative');
  assert.ok(computeSwingArcCurve(0.42) > 0.9, 'strike apex should reach positive peak');
  assert.equal(computeSwingArcCurve(0), 0);
});

test('isBossTemplateId identifies known bosses and honors explicit flag', () => {
  assert.equal(isBossTemplateId('elder_wyrm'), true);
  assert.equal(isBossTemplateId('rat'), false);
  assert.equal(isBossTemplateId('custom_mob', true), true);
});
