import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRACTICE_DUMMIES,
  VOCATION_SKILL_MULTIPLIERS,
  checkSkillTrainRateLimit,
  formatSkillBonusLabel,
  generateSkillCurveTable,
  getEffectiveHitsNeeded,
  getSkillTriesMultiplier,
  getTriesNeededForSkill,
  isPracticeDummyId,
  migrateCharacterSkillsPreservingProgress,
} from './skillConfig';
import { applySkillTries } from './gameData';
import { isInCitySafeZone, isWalkableWorld, WORLD_NPCS } from './worldGrid';

test('exponential skill curve strictly increases across key levels', () => {
  const swordTable = generateSkillCurveTable('sword', [10, 20, 30, 50, 70, 90]);
  for (let i = 1; i < swordTable.length; i++) {
    assert.ok(
      swordTable[i].baseTries > swordTable[i - 1].baseTries,
      `Expected tries at Lv.${swordTable[i].fromLevel} > Lv.${swordTable[i - 1].fromLevel}`
    );
  }
  const magicTable = generateSkillCurveTable('magic', [1, 10, 20, 30, 50]);
  for (let i = 1; i < magicTable.length; i++) {
    assert.ok(magicTable[i].baseTries > magicTable[i - 1].baseTries);
  }
});

test('vocation multipliers reward Knight melee/shielding, Paladin distance, and Sorcerer/Druid magic', () => {
  assert.ok(getSkillTriesMultiplier('knight', 'sword') > getSkillTriesMultiplier('sorcerer', 'sword'));
  assert.ok(getSkillTriesMultiplier('knight', 'axe') > getSkillTriesMultiplier('paladin', 'axe'));
  assert.ok(getSkillTriesMultiplier('knight', 'club') > getSkillTriesMultiplier('druid', 'club'));
  assert.ok(getSkillTriesMultiplier('knight', 'shielding') > getSkillTriesMultiplier('sorcerer', 'shielding'));
  assert.ok(getSkillTriesMultiplier('paladin', 'distance') > getSkillTriesMultiplier('knight', 'distance'));
  assert.ok(getSkillTriesMultiplier('sorcerer', 'magic') > getSkillTriesMultiplier('knight', 'magic'));
  assert.ok(getSkillTriesMultiplier('druid', 'magic') > getSkillTriesMultiplier('knight', 'magic'));

  assert.equal(formatSkillBonusLabel('knight', 'axe').tone, 'fast');
  assert.equal(formatSkillBonusLabel('paladin', 'distance').tone, 'fast');
  assert.equal(formatSkillBonusLabel('sorcerer', 'magic').tone, 'fast');

  // Verify fewer effective hits needed for a Knight than a Sorcerer on Sword
  assert.ok(getEffectiveHitsNeeded('sword', 30, 'knight') < getEffectiveHitsNeeded('sword', 30, 'sorcerer'));
  assert.ok(VOCATION_SKILL_MULTIPLIERS.knight.sword >= 1.25);
});

test('applySkillTries respects optional vocation multiplier and caps spoofed values', () => {
  const start = { level: 10, progress: 0 };
  const knightGain = applySkillTries(start, 'axe', 10, 'knight');
  const mageGain = applySkillTries(start, 'axe', 10, 'sorcerer');
  assert.ok(
    knightGain.next.level > mageGain.next.level ||
      (knightGain.next.level === mageGain.next.level &&
        knightGain.next.progress > mageGain.next.progress),
    'Knight must advance faster than Sorcerer on Axe Fighting'
  );

  // Baseline call without vocation remains backward compatible (~50% of 11 tries)
  const baseGain = applySkillTries(start, 'sword', 5.5);
  assert.equal(baseGain.next.level, 10);
  assert.equal(baseGain.next.progress, 50);

  // Verify 40%-reduced baseTries and smooth continuity across Stage 1/2/3 boundaries
  const needed = getTriesNeededForSkill('sword', 10);
  assert.equal(needed, 11);
  assert.equal(getTriesNeededForSkill('magic', 1), 27);
  assert.equal(getTriesNeededForSkill('fishing', 10), 7);

  const r59 = getTriesNeededForSkill('sword', 60) / getTriesNeededForSkill('sword', 59);
  const r61 = getTriesNeededForSkill('sword', 61) / getTriesNeededForSkill('sword', 60);
  const r99 = getTriesNeededForSkill('sword', 100) / getTriesNeededForSkill('sword', 99);
  const r101 = getTriesNeededForSkill('sword', 101) / getTriesNeededForSkill('sword', 100);
  assert.ok(Math.abs(r59 - 1.14) < 0.005, `Expected ~1.14 step into Lv.60, got ${r59}`);
  assert.ok(Math.abs(r61 - 1.07) < 0.005, `Expected ~1.07 step after Lv.60, got ${r61}`);
  assert.ok(Math.abs(r99 - 1.07) < 0.005, `Expected ~1.07 step into Lv.100, got ${r99}`);
  assert.ok(Math.abs(r101 - 1.24) < 0.005, `Expected ~1.24 step after Lv.100, got ${r101}`);
  assert.ok(Number.isFinite(getTriesNeededForSkill('magic', 200)), 'Magic curve must remain finite at Lv.200');
  assert.ok(Number.isFinite(getTriesNeededForSkill('sword', 200)), 'Combat curve must remain finite at Lv.200');

  // Single spoofed tries packet cannot jump infinitely
  const clamped = applySkillTries(start, 'sword', 1_000_000);
  assert.ok(clamped.next.level < 55, 'Spoofed tries packet must be clamped server-side');
});

test('anti-bot rate limiter blocks rapid spam and accepts normal cadence', () => {
  const t0 = 1_000_000;
  const r1 = checkSkillTrainRateLimit(undefined, 'sword', t0);
  assert.equal(r1.allowed, true);
  const r2 = checkSkillTrainRateLimit(r1.nextBucket, 'sword', t0 + 200);
  assert.equal(r2.allowed, false);
  assert.equal(r2.reason, 'cooldown');
  const r3 = checkSkillTrainRateLimit(r2.nextBucket, 'sword', t0 + 1100);
  assert.equal(r3.allowed, true);
});

test('safe non-lossy migration preserves all existing saved character skills and fills missing keys', () => {
  const legacySnapshot = {
    magic: { level: 47, progress: 63.42 },
    sword: { level: 82, progress: 19.75 },
    axe: { level: 55, progress: 88.1 },
    // club intentionally omitted to simulate old save missing a field
    distance: { level: 34, progress: 12.5 },
    shielding: { level: 78, progress: 99.2 },
    fishing: { level: 26, progress: 4.05 },
  };
  const copyBefore = structuredClone(legacySnapshot);
  const migrated = migrateCharacterSkillsPreservingProgress(legacySnapshot);

  // Original object must not be mutated
  assert.deepEqual(legacySnapshot, copyBefore);
  // Every existing skill stays identical — zero loss or downgrade
  assert.deepEqual(migrated.magic, { level: 47, progress: 63.42 });
  assert.deepEqual(migrated.sword, { level: 82, progress: 19.75 });
  assert.deepEqual(migrated.axe, { level: 55, progress: 88.1 });
  assert.deepEqual(migrated.distance, { level: 34, progress: 12.5 });
  assert.deepEqual(migrated.shielding, { level: 78, progress: 99.2 });
  assert.deepEqual(migrated.fishing, { level: 26, progress: 4.05 });
  // Missing key filled cleanly
  assert.deepEqual(migrated.club, { level: 10, progress: 0 });
});

test('all 4 city practice dummies exist in WORLD_NPCS on walkable safe-zone tiles', () => {
  assert.equal(PRACTICE_DUMMIES.length, 4);
  for (const d of PRACTICE_DUMMIES) {
    assert.ok(isPracticeDummyId(d.id));
    assert.ok(isWalkableWorld(d.x, d.z, d.floor), `${d.id} must be on a walkable tile`);
    assert.ok(isInCitySafeZone(d.x, d.z, d.floor), `${d.id} must be inside a city safe zone`);
    assert.ok(
      WORLD_NPCS.some((n) => n.id === d.id && n.x === d.x && n.z === d.z),
      `${d.id} must be registered in WORLD_NPCS`
    );
  }
});
