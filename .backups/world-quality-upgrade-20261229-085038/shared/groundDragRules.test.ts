import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GROUND_ITEM_DECORATED_TTL_MS,
  GROUND_ITEM_INTERACT_RANGE,
  snapWorldToTileCenter,
  validateGroundTilePlacement,
} from './groundDragRules.ts';

test('snapWorldToTileCenter aligns arbitrary coordinates onto 2m tile centers', () => {
  assert.deepEqual(snapWorldToTileCenter(0.2, 8.9), { x: 1, z: 9 });
  assert.deepEqual(snapWorldToTileCenter(-1.1, 7.1), { x: -1, z: 7 });
  assert.deepEqual(snapWorldToTileCenter(3.99, 10.01), { x: 3, z: 11 });
});

test('validateGroundTilePlacement allows walkable nearby repositioning and rejects out-of-range or corpses', () => {
  const ok = validateGroundTilePlacement({
    playerX: 0,
    playerZ: 8,
    floor: 0,
    targetX: 2.4,
    targetZ: 8.6,
    sourceX: 0.5,
    sourceZ: 8.5,
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.x, 3);
  assert.equal(ok.z, 9);

  const tooFarTarget = validateGroundTilePlacement({
    playerX: 0,
    playerZ: 8,
    floor: 0,
    targetX: 20,
    targetZ: 8,
    sourceX: 0.5,
    sourceZ: 8.5,
  });
  assert.equal(tooFarTarget.valid, false);
  assert.match(tooFarTarget.reason || '', /Too far/i);

  const tooFarSource = validateGroundTilePlacement({
    playerX: 0,
    playerZ: 8,
    floor: 0,
    targetX: 2,
    targetZ: 8,
    sourceX: 15,
    sourceZ: 8,
  });
  assert.equal(tooFarSource.valid, false);
  assert.match(tooFarSource.reason || '', /Move closer/i);

  const corpseBlocked = validateGroundTilePlacement({
    playerX: 0,
    playerZ: 8,
    floor: 0,
    targetX: 2,
    targetZ: 8,
    sourceX: 0.5,
    sourceZ: 8.5,
    isPlayerCorpse: true,
  });
  assert.equal(corpseBlocked.valid, false);
  assert.match(corpseBlocked.reason || '', /corpse/i);

  const nanTarget = validateGroundTilePlacement({
    playerX: 0,
    playerZ: 8,
    floor: 0,
    targetX: Number.NaN,
    targetZ: 8,
  });
  assert.equal(nanTarget.valid, false);

  assert.ok(GROUND_ITEM_INTERACT_RANGE >= 6);
  assert.ok(GROUND_ITEM_DECORATED_TTL_MS >= 30 * 24 * 60 * 60 * 1000);
});
