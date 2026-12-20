import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BloodDecalPool,
  MAX_BLOOD_DECALS,
  classifyBloodPalette,
  computeDecalSpawnParams,
} from './bloodDecals';

test('classifyBloodPalette maps creatures to appropriate stylized splatter colors', () => {
  assert.equal(classifyBloodPalette('forest_wolf').kind, 'blood');
  assert.equal(classifyBloodPalette('orc_warrior').kind, 'blood');
  assert.equal(classifyBloodPalette('giant_spider').kind, 'ooze');
  assert.equal(classifyBloodPalette('bog_hydra').kind, 'ooze');
  assert.equal(classifyBloodPalette('shadow_demon').kind, 'ichor');
  assert.equal(classifyBloodPalette('obsidian_scarab_elite').kind, 'ichor');
  assert.equal(classifyBloodPalette('skeleton_warrior').kind, 'bone_dust');
  assert.equal(classifyBloodPalette('mummy_guardian').kind, 'bone_dust');
  assert.equal(classifyBloodPalette('sand_wraith').kind, 'sparks');
  assert.equal(classifyBloodPalette('desert_djinn').kind, 'sparks');
});

test('computeDecalSpawnParams obeys on, reduced, and off BloodMode settings', () => {
  const off = computeDecalSpawnParams('off', true);
  assert.equal(off.spawn, false);

  const hitOn = computeDecalSpawnParams('on', false);
  const deathOn = computeDecalSpawnParams('on', true);
  assert.ok(deathOn.scale > hitOn.scale);
  assert.ok(deathOn.lifetime > hitOn.lifetime);

  const deathReduced = computeDecalSpawnParams('reduced', true);
  assert.ok(deathReduced.spawn);
  assert.ok(deathReduced.scale < deathOn.scale);
  assert.ok(deathReduced.opacity < deathOn.opacity);
});

test('BloodDecalPool pools decals, respects floor isolation, fades out, and clears when off', () => {
  const pool = new BloodDecalPool(8);
  assert.equal(pool.spawn('giant_spider', 1, 0, 1, 0, false, 'off'), false);
  assert.equal(pool.getActiveCount(), 0);

  assert.equal(pool.spawn('giant_spider', 2, 0, 2, 0, false, 'on'), true);
  assert.equal(pool.spawn('skeleton_warrior', 4, 0, 4, -1, true, 'on'), true);
  assert.equal(pool.getActiveCount(), 2);

  pool.update(0.1, 0, 'on');
  assert.equal(pool.mesh.count, 1, 'only surface decal renders on floor 0');

  pool.update(0.1, -1, 'on');
  assert.equal(pool.mesh.count, 1, 'only cave decal renders on floor -1');

  // Overflow wraps cleanly without exceeding pool cap
  for (let i = 0; i < 20; i++) {
    pool.spawn('orc_warrior', i, 0, 0, 0, true, 'on');
  }
  pool.update(0.05, 0, 'on');
  assert.ok(pool.mesh.count <= 8);

  // Switching to off clears immediately
  pool.update(0.05, 0, 'off');
  assert.equal(pool.mesh.count, 0);
  assert.equal(pool.getActiveCount(), 0);

  // Fade out expires decals completely
  pool.spawn('forest_wolf', 0, 0, 0, 0, false, 'reduced');
  pool.update(10, 0, 'reduced');
  assert.equal(pool.getActiveCount(), 0);
  assert.equal(pool.mesh.count, 0);
  assert.ok(MAX_BLOOD_DECALS >= 64);

  pool.dispose();
});
