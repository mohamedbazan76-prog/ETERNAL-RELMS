import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isTargetStillValid,
  shouldWarnLowFood,
  MAX_LOCKED_TARGET_DISTANCE,
} from './targetGuard';

test('rejects target on a different floor (e.g. Frost Peak Colossus while inside cave)', () => {
  assert.equal(
    isTargetStillValid(
      { id: 'colossus_1', floor: 1, x: -70, z: -70, state: 'idle', hp: 25 },
      { floor: -1, x: -68, z: -69 }
    ),
    false
  );
  assert.equal(
    isTargetStillValid(
      { id: 'colossus_1', floor: 0, x: -70, z: -70, state: 'idle', hp: 25 },
      { floor: 1, x: -70, z: -70 }
    ),
    false
  );
});

test('rejects target beyond max locked distance across distant regions', () => {
  assert.equal(
    isTargetStillValid(
      { id: 'colossus_1', floor: 0, x: -70, z: -70, state: 'idle', hp: 25 },
      { floor: 0, x: 40, z: 50 }
    ),
    false
  );
  assert.equal(
    isTargetStillValid(
      { id: 'colossus_1', floor: 0, x: 0, z: MAX_LOCKED_TARGET_DISTANCE + 0.5, state: 'idle', hp: 25 },
      { floor: 0, x: 0, z: 0 }
    ),
    false
  );
});

test('rejects dead or zero-HP target and accepts valid nearby same-floor target', () => {
  assert.equal(
    isTargetStillValid(
      { id: 'm1', floor: 0, x: 4, z: 5, state: 'dead', hp: 0 },
      { floor: 0, x: 0, z: 0 }
    ),
    false
  );
  assert.equal(
    isTargetStillValid(
      { id: 'm1', floor: 0, x: 4, z: 5, state: 'chase', hp: 0 },
      { floor: 0, x: 0, z: 0 }
    ),
    false
  );
  assert.equal(
    isTargetStillValid(
      { id: 'm1', floor: 0, x: 10, z: 8, state: 'chase', hp: 120 },
      { floor: 0, x: 0, z: 0 }
    ),
    true
  );
});

test('shouldWarnLowFood triggers only when > 0 and <= threshold', () => {
  assert.equal(shouldWarnLowFood(0), false);
  assert.equal(shouldWarnLowFood(1), true);
  assert.equal(shouldWarnLowFood(60), true);
  assert.equal(shouldWarnLowFood(61), false);
  assert.equal(shouldWarnLowFood(300), false);
});
