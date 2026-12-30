import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAYER_COLLISION_RADIUS,
  canStepPastEntities,
  computeGentleSeparation,
  createEntityObstaclePredicate,
  findBlockingEntityAt,
  findNearestFreeEntitySpot,
  getMonsterCollisionRadius,
  isReasonablePvpDamage,
  isSpotFreeOfEntities,
  resolveEntityStep,
  resolveSmoothPlayerStep,
  type BlockingEntity,
} from './entityCollision';
import { findPathWorld } from './worldGrid';

function makePlayer(id: string, x: number, z: number, floor: 0 | -1 = 0, alive = true): BlockingEntity {
  return { id, kind: 'player', x, z, floor, radius: PLAYER_COLLISION_RADIUS, alive };
}

function makeMonster(
  id: string,
  x: number,
  z: number,
  templateId: string,
  isBoss = false,
  floor: 0 | -1 = 0,
  alive = true
): BlockingEntity {
  return {
    id,
    kind: 'monster',
    x,
    z,
    floor,
    radius: getMonsterCollisionRadius({ id: templateId, isBoss }),
    alive,
  };
}

test('player physically blocks another player both outside and inside protection zone', () => {
  const playerB = makePlayer('p2', 5, 5, 0, true);
  // Note: entity collision itself does NOT disable inside safe zones / PZs
  const blocked = !canStepPastEntities(3.5, 5, 4.5, 5, PLAYER_COLLISION_RADIUS, 0, [playerB], 'p1');
  assert.equal(blocked, true, 'Player A must be blocked from walking into Player B');

  const selfIgnored = canStepPastEntities(3.5, 5, 4.5, 5, PLAYER_COLLISION_RADIUS, 0, [makePlayer('p1', 3.5, 5)], 'p1');
  assert.equal(selfIgnored, true, 'Actor must never block itself');

  const differentFloor = canStepPastEntities(3.5, 5, 4.5, 5, PLAYER_COLLISION_RADIUS, -1, [playerB], 'p1');
  assert.equal(differentFloor, true, 'Entities on another floor must not block');
});

test('living monsters block players and monsters respect other living entities; dead entities release collision', () => {
  const dragon = makeMonster('m1', 10, 10, 'dragon_lord', true, 0, true);
  const deadDragon = makeMonster('m2', 10, 10, 'dragon_lord', true, 0, false);
  const rat = makeMonster('m3', 20, 20, 'rat', false, 0, true);

  assert.ok(dragon.radius > PLAYER_COLLISION_RADIUS, 'Boss dragon footprint must exceed player radius');
  assert.ok(rat.radius < dragon.radius, 'Small rat footprint must be smaller than boss footprint');

  assert.equal(
    canStepPastEntities(8.0, 10, 9.2, 10, PLAYER_COLLISION_RADIUS, 0, [dragon], 'p1'),
    false,
    'Living boss must block approaching player'
  );
  assert.equal(
    canStepPastEntities(8.0, 10, 9.9, 10, PLAYER_COLLISION_RADIUS, 0, [deadDragon], 'p1'),
    true,
    'Dead boss must release collision immediately'
  );

  // Dead player releases collision too
  const deadPlayer = makePlayer('p_dead', 5, 5, 0, false);
  assert.equal(
    canStepPastEntities(3.5, 5, 5, 5, PLAYER_COLLISION_RADIUS, 0, [deadPlayer], 'p1'),
    true,
    'Dead player must release collision'
  );
});

test('narrow corridor blocking prevents squeezing past a player standing in the choke point', () => {
  const blocker = makePlayer('p_block', 10, 10, 0, true);
  // Corridor width allows x in [9.3..10.7]
  const corridorWalk = (_fx: number, _fz: number, tx: number, _tz: number) => tx >= 9.3 && tx <= 10.7;

  // Try to step straight through or squeeze diagonally left/right
  const resStraight = resolveEntityStep(10, 8.6, 10, 9.8, PLAYER_COLLISION_RADIUS, 0, corridorWalk, [blocker], 'p_mover');
  assert.equal(resStraight.blocked, true, 'Must be blocked inside narrow corridor');
  assert.equal(resStraight.blockedByEntity, true, 'Must report entity blocking');

  const resLeft = resolveEntityStep(10, 8.6, 9.4, 9.8, PLAYER_COLLISION_RADIUS, 0, corridorWalk, [blocker], 'p_mover');
  assert.ok(resLeft.z < 9.0, `Cannot squeeze past blocker on left wall (z=${resLeft.z})`);
  assert.equal(resLeft.blockedByEntity, true, 'Must report entity blocking on left wall');

  const resRight = resolveEntityStep(10, 8.6, 10.6, 9.8, PLAYER_COLLISION_RADIUS, 0, corridorWalk, [blocker], 'p_mover');
  assert.ok(resRight.z < 9.0, `Cannot squeeze past blocker on right wall (z=${resRight.z})`);
  assert.equal(resRight.blockedByEntity, true, 'Must report entity blocking on right wall');
});

test('simultaneous movement into the same target spot lets only the first committed mover occupy it', () => {
  const targetX = 12;
  const targetZ = 12;
  const alwaysWalk = () => true;

  const pA = makePlayer('pA', 10.5, 12, 0, true);
  const pB = makePlayer('pB', 13.5, 12, 0, true);

  // First mover checks against live blockers and commits
  const stepA = resolveEntityStep(pA.x, pA.z, targetX, targetZ, pA.radius, 0, alwaysWalk, [pA, pB], 'pA');
  assert.equal(stepA.blocked, false);
  pA.x = stepA.x;
  pA.z = stepA.z;

  // Second mover checks against updated world state containing pA's new spot
  const stepB = resolveEntityStep(pB.x, pB.z, targetX, targetZ, pB.radius, 0, alwaysWalk, [pA, pB], 'pB');
  assert.equal(stepB.blocked, true, 'Second simultaneous mover must not overlap the first mover');
  assert.equal(stepB.blockedByEntity, true);
});

test('anti-stuck escape rule permits stepping strictly away if two entities overlap', () => {
  const other = makePlayer('p2', 5, 5, 0, true);
  // Actor starts overlapping at (5.3, 5)
  assert.equal(
    canStepPastEntities(5.3, 5, 5.1, 5, PLAYER_COLLISION_RADIUS, 0, [other], 'p1'),
    false,
    'Moving deeper into overlap must remain blocked'
  );
  assert.equal(
    canStepPastEntities(5.3, 5, 5.6, 5, PLAYER_COLLISION_RADIUS, 0, [other], 'p1'),
    true,
    'Moving strictly away from overlap must be allowed to unstick'
  );
});

test('findNearestFreeEntitySpot avoids occupied anchor spots cleanly', () => {
  const occupied = makePlayer('p1', 0, 8, 0, true);
  assert.equal(isSpotFreeOfEntities(0, 8, PLAYER_COLLISION_RADIUS, 0, [occupied]), false);
  const spot = findNearestFreeEntitySpot(0, 8, PLAYER_COLLISION_RADIUS, 0, () => true, [occupied]);
  assert.ok(spot, 'Expected to find an adjacent free spot');
  assert.equal(isSpotFreeOfEntities(spot!.x, spot!.z, PLAYER_COLLISION_RADIUS, 0, [occupied]), true);
  assert.ok(findBlockingEntityAt(spot!.x, spot!.z, PLAYER_COLLISION_RADIUS, 0, [occupied]) === null);
});

test('click-to-move A* routes around a blocking player in open ground', () => {
  const blocker = makePlayer('p_mid', 0, 12, 0, true);
  const pred = createEntityObstaclePredicate([blocker], PLAYER_COLLISION_RADIUS, 0, {
    ignoreId: 'p_self',
    allowStartX: 0,
    allowStartZ: 8,
  });
  const path = findPathWorld(0, 8, 0, 16, 600, 0, pred);
  assert.ok(path.length > 0, 'Expected a detour path around the blocking player');
  for (const wp of path) {
    const d = Math.hypot(wp.x - blocker.x, wp.z - blocker.z);
    assert.ok(
      d >= PLAYER_COLLISION_RADIUS + blocker.radius * 0.85,
      `Waypoint (${wp.x.toFixed(2)}, ${wp.z.toFixed(2)}) clips blocker at dist=${d.toFixed(2)}`
    );
  }
});

test('resolveSmoothPlayerStep slides around another player smoothly without overlapping', () => {
  const blocker = makePlayer('p_other', 5, 5, 0, true);
  // Approaching with an off-center flank offset brushes past along tangent
  const res = resolveSmoothPlayerStep(
    4.0,
    4.35,
    4.65,
    4.35,
    PLAYER_COLLISION_RADIUS,
    0,
    () => true,
    [blocker],
    'p_self'
  );
  assert.equal(res.blocked, false, 'Off-center flank brush should slide smoothly instead of dead-stopping');
  const distAfter = Math.hypot(res.x - blocker.x, res.z - blocker.z);
  assert.ok(
    distAfter >= PLAYER_COLLISION_RADIUS + blocker.radius - 0.01,
    `Slide must maintain solid radius (dist=${distAfter.toFixed(3)})`
  );
});

test('computeGentleSeparation pushes overlapping players smoothly apart on opposite sides', () => {
  const pA = makePlayer('alpha', 10, 10, 0, true);
  const pB = makePlayer('beta', 10, 10, 0, true);
  const sepA = computeGentleSeparation('alpha', pA.x, pA.z, PLAYER_COLLISION_RADIUS, 0, [pB], () => true, 0.14);
  const sepB = computeGentleSeparation('beta', pB.x, pB.z, PLAYER_COLLISION_RADIUS, 0, [pA], () => true, 0.14);
  assert.equal(sepA.separated, true);
  assert.equal(sepB.separated, true);
  assert.ok(Math.hypot(sepA.x - sepB.x, sepA.z - sepB.z) > 0.2, 'Identical spot overlap must push apart deterministically');
});

test('isReasonablePvpDamage rejects impossible exploit values and accepts normal combat hits', () => {
  assert.equal(isReasonablePvpDamage(45, 10), true);
  assert.equal(isReasonablePvpDamage(220, 40), true);
  assert.equal(isReasonablePvpDamage(999999, 10), false);
  assert.equal(isReasonablePvpDamage(-50, 10), false);
  assert.equal(isReasonablePvpDamage(Number.NaN, 10), false);
});

