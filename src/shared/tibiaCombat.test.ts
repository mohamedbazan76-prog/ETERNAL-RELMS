import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMonsterXpMultiplier,
  computePlayerCombatStats,
  computeSpellPowerScale,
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

test('computeTieredMonsterPower keeps early game fair while scaling higher tiers by ~10-20%', () => {
  const rat = computeTieredMonsterPower({ level: 1, isBoss: false });
  assert.ok(rat.hpMult >= 1.0 && rat.hpMult <= 1.1);
  assert.ok(rat.dmgMult >= 1.0 && rat.dmgMult <= 1.08);
  assert.equal(rat.defBonus, 0);

  const early = computeTieredMonsterPower({ level: 10, isBoss: false });
  const mid = computeTieredMonsterPower({ level: 18, isBoss: false });
  const high = computeTieredMonsterPower({ level: 35, isBoss: false });
  const endgame = computeTieredMonsterPower({ level: 65, isBoss: false });
  const earlyBoss = computeTieredMonsterPower({ level: 18, isBoss: true });
  const highBoss = computeTieredMonsterPower({ level: 55, isBoss: true });

  assert.ok(early.hpMult >= 1.25 && early.hpMult < mid.hpMult);
  assert.ok(early.dmgMult >= 1.22 && early.dmgMult < mid.dmgMult);
  assert.ok(mid.hpMult >= 1.38 && mid.dmgMult >= 1.34);
  assert.ok(high.hpMult > mid.hpMult && high.dmgMult > mid.dmgMult);
  assert.ok(endgame.hpMult >= high.hpMult && endgame.dmgMult >= high.dmgMult);
  assert.ok(earlyBoss.hpMult >= 1.5 && earlyBoss.defBonus >= 7);
  assert.ok(highBoss.hpMult >= earlyBoss.hpMult && highBoss.hpMult <= 1.72);
  assert.ok(highBoss.dmgMult >= earlyBoss.dmgMult && highBoss.dmgMult <= 1.65);
});

test('computeMonsterXpMultiplier reduces future monster kill EXP by 15-20%', () => {
  assert.equal(computeMonsterXpMultiplier({ level: 1, isBoss: false }), 0.85);
  assert.equal(computeMonsterXpMultiplier({ level: 10, isBoss: false }), 0.84);
  assert.equal(computeMonsterXpMultiplier({ level: 25, isBoss: false }), 0.83);
  assert.equal(computeMonsterXpMultiplier({ level: 80, isBoss: false }), 0.82);
  assert.equal(computeMonsterXpMultiplier({ level: 50, isBoss: true }), 0.8);
});

test('computeSpellPowerScale gently boosts level scaling by ~10-15% while preserving early balance and vocation identities', () => {
  const legacyScale = (lvl: number, mlvl: number) => 1 + mlvl * 0.09 + lvl * 0.04;

  // Starter Lv 1 stays untouched (1.13)
  const lv1Sorc = computeSpellPowerScale({ level: 1, magicLevel: 1, vocation: 'sorcerer', spellKind: 'damage', element: 'energy' });
  assert.equal(lv1Sorc, 1.13);

  // Early Lv 5 stays gentle (< +4%)
  const lv5Sorc = computeSpellPowerScale({ level: 5, magicLevel: 3, vocation: 'sorcerer', spellKind: 'damage', element: 'fire' });
  assert.ok(lv5Sorc > legacyScale(5, 3) && lv5Sorc / legacyScale(5, 3) <= 1.04);

  // Mid/high levels land cleanly in ~10-15% buff range across all vocations
  const knightLv51 = computeSpellPowerScale({ level: 51, magicLevel: 14, vocation: 'knight', spellKind: 'aoe', element: 'physical' });
  const pallyLv97 = computeSpellPowerScale({ level: 97, magicLevel: 24, vocation: 'paladin', spellKind: 'damage', element: 'holy' });
  const sorcLv44 = computeSpellPowerScale({ level: 44, magicLevel: 32, vocation: 'sorcerer', spellKind: 'aoe', element: 'fire' });
  const druidHealLv44 = computeSpellPowerScale({ level: 44, magicLevel: 32, vocation: 'druid', spellKind: 'heal', element: 'heal' });
  const druidNatureLv44 = computeSpellPowerScale({ level: 44, magicLevel: 32, vocation: 'druid', spellKind: 'aoe', element: 'earth' });
  const sorcHealLv44 = computeSpellPowerScale({ level: 44, magicLevel: 32, vocation: 'sorcerer', spellKind: 'heal', element: 'heal' });

  for (const [actual, lvl, mlvl] of [
    [knightLv51, 51, 14],
    [pallyLv97, 97, 24],
    [sorcLv44, 44, 32],
    [druidHealLv44, 44, 32],
    [druidNatureLv44, 44, 32],
  ] as const) {
    const ratio = actual / legacyScale(lvl, mlvl);
    assert.ok(ratio >= 1.095 && ratio <= 1.16, `expected ${ratio.toFixed(4)} to be within 1.095..1.16`);
  }

  // Vocation identity preserved at equal stats: Sorcerer leads offensive burst, Druid leads healing
  assert.ok(druidHealLv44 > sorcHealLv44);
  assert.ok(sorcLv44 > druidNatureLv44);
});
