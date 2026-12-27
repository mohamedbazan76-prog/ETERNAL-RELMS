import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePlayerCombatStats,
  computeTieredMonsterPower,
  getMonsterCombatProfile,
  resolveIncomingDamageOnPlayer,
  resolvePlayerAttackOnMonster,
} from './tibiaCombat.ts';

test('computePlayerCombatStats computes attack range, defense, armor, and two-handed bonus', () => {
  const oneHandStats = computePlayerCombatStats({
    level: 10,
    vocation: 'knight',
    equipment: {
      weapon: 'sword',
      shield: 'wooden_shield',
      armor: 'leather_armor',
    },
    skills: {
      sword: { level: 22, progress: 0 },
      shielding: { level: 20, progress: 0 },
      axe: { level: 10, progress: 0 },
      club: { level: 10, progress: 0 },
      distance: { level: 10, progress: 0 },
      magic: { level: 1, progress: 0 },
      fishing: { level: 10, progress: 0 },
    },
  });

  assert.ok(oneHandStats.attackMax > oneHandStats.attackMin);
  assert.ok(oneHandStats.defense > 0);
  assert.ok(oneHandStats.armor > 0);
  assert.ok(oneHandStats.blockChance > 0);
  assert.equal(oneHandStats.twoHanded, false);

  const twoHandStats = computePlayerCombatStats({
    level: 10,
    vocation: 'knight',
    equipment: {
      weapon: 'two_handed_sword',
      armor: 'leather_armor',
    },
    skills: {
      sword: { level: 22, progress: 0 },
      shielding: { level: 20, progress: 0 },
      axe: { level: 10, progress: 0 },
      club: { level: 10, progress: 0 },
      distance: { level: 10, progress: 0 },
      magic: { level: 1, progress: 0 },
      fishing: { level: 10, progress: 0 },
    },
  });

  assert.equal(twoHandStats.twoHanded, true);
  assert.equal(twoHandStats.twoHandedBonusPct, 18);
  assert.equal(twoHandStats.blockChance, 0);
  assert.ok(twoHandStats.critChance > oneHandStats.critChance);
});

test('resolvePlayerAttackOnMonster handles miss, crit, block, and elemental weakness', () => {
  const dragonProfile = getMonsterCombatProfile('elder_wyrm', { level: 30, isBoss: true, attackMax: 90 });
  assert.ok(dragonProfile.resistances.fire > 0);
  assert.ok(dragonProfile.resistances.ice < 0);

  const miss = resolvePlayerAttackOnMonster({
    rawDamage: 50,
    element: 'physical',
    monster: dragonProfile,
    attackerHitChance: 0.7,
    rng: () => 0.99,
  });
  assert.equal(miss.outcome, 'miss');
  assert.equal(miss.finalDamage, 0);

  const crit = resolvePlayerAttackOnMonster({
    rawDamage: 80,
    element: 'physical',
    monster: dragonProfile,
    attackerHitChance: 1,
    attackerCritChance: 0.5,
    critMultiplier: 1.5,
    rng: () => 0.1,
  });
  assert.equal(crit.outcome, 'crit');
  assert.equal(crit.isCrit, true);
  assert.ok(crit.finalDamage > 70);

  const fireHit = resolvePlayerAttackOnMonster({
    rawDamage: 100,
    element: 'fire',
    monster: dragonProfile,
    skipMissCheck: true,
    attackerCritChance: 0,
    rng: () => 0.99,
  });
  const iceHit = resolvePlayerAttackOnMonster({
    rawDamage: 100,
    element: 'ice',
    monster: dragonProfile,
    skipMissCheck: true,
    attackerCritChance: 0,
    rng: () => 0.99,
  });
  assert.ok(iceHit.finalDamage > fireHit.finalDamage);
  assert.equal(iceHit.combatTag, 'WEAK');
});

test('resolveIncomingDamageOnPlayer reduces damage on real shield block and parry', () => {
  const defender = computePlayerCombatStats({
    level: 15,
    vocation: 'knight',
    equipment: {
      weapon: 'sword',
      shield: 'steel_shield',
      armor: 'plate_armor',
    },
    skills: {
      sword: { level: 30, progress: 0 },
      shielding: { level: 30, progress: 0 },
      axe: { level: 10, progress: 0 },
      club: { level: 10, progress: 0 },
      distance: { level: 10, progress: 0 },
      magic: { level: 2, progress: 0 },
      fishing: { level: 10, progress: 0 },
    },
  });

  const normalHit = resolveIncomingDamageOnPlayer({
    rawDamage: 100,
    element: 'physical',
    defender,
    rng: () => 0.95,
  });
  const blockedHit = resolveIncomingDamageOnPlayer({
    rawDamage: 100,
    element: 'physical',
    defender,
    rng: () => 0.01,
  });
  assert.equal(blockedHit.blocked, true);
  assert.equal(blockedHit.outcome, 'blocked');
  assert.ok(blockedHit.finalDamage < normalHit.finalDamage);
});

test('computeTieredMonsterPower keeps early game fair while scaling higher tiers gently', () => {
  const rat = computeTieredMonsterPower({ level: 1, isBoss: false });
  assert.equal(rat.hpMult, 1);
  assert.equal(rat.dmgMult, 1);
  assert.equal(rat.defBonus, 0);

  const mid = computeTieredMonsterPower({ level: 18, isBoss: false });
  assert.ok(mid.hpMult > 1.05 && mid.dmgMult > 1.05);

  const boss = computeTieredMonsterPower({ level: 35, isBoss: true });
  assert.ok(boss.hpMult >= 1.15 && boss.defBonus >= 5);
});
