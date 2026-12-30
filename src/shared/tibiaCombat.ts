import {
  ITEMS,
  type CharacterData,
  type DamageElement,
  type EquipSlot,
  type MonsterTemplate,
  type SpellDef,
  type VocationId,
} from './gameData.ts';

export type CombatOutcome = 'hit' | 'crit' | 'blocked' | 'parried' | 'miss';

export interface PlayerCombatStats {
  attackMin: number;
  attackMax: number;
  weaponAttack: number;
  twoHanded: boolean;
  twoHandedBonusPct: number;
  defense: number;
  armor: number;
  shieldDef: number;
  weaponParryDef: number;
  hitChance: number;
  critChance: number;
  critMultiplier: number;
  blockChance: number;
  parryChance: number;
  magicBonus: number;
  resistances: Record<DamageElement, number>;
}

export interface MonsterCombatProfile {
  defense: number;
  armor: number;
  blockChance: number;
  hitChance: number;
  critChance: number;
  resistances: Record<DamageElement, number>;
}

export interface TieredMonsterPower {
  hpMult: number;
  dmgMult: number;
  defBonus: number;
}

export interface ResolvedCombatHit {
  outcome: CombatOutcome;
  rawDamage: number;
  finalDamage: number;
  mitigatedByDefense: number;
  mitigatedByArmor: number;
  resistedPct: number;
  blocked: boolean;
  parried: boolean;
  isCrit: boolean;
  isMiss: boolean;
  combatTag: string;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function emptyResistances(): Record<DamageElement, number> {
  return {
    physical: 0,
    fire: 0,
    ice: 0,
    energy: 0,
    earth: 0,
    death: 0,
    holy: 0,
    heal: 0,
  };
}

/**
 * Pure, deterministic Tibia-style combat stat calculation shared identically
 * between server-authoritative combat math and client UI display.
 */
export function computePlayerCombatStats(
  char: Pick<CharacterData, 'level' | 'vocation' | 'equipment' | 'skills'>
): PlayerCombatStats {
  let armor = 0;
  let shieldDef = 0;
  let weaponParryDef = 0;
  let weaponAttack = 0;
  let twoHanded = false;
  let magicBonus = 0;
  let skillKey: 'sword' | 'axe' | 'club' | 'distance' | 'magic' = 'sword';
  const resistances = emptyResistances();

  for (const slot of Object.keys(char.equipment) as EquipSlot[]) {
    const itemId = char.equipment[slot];
    if (!itemId) continue;
    const item = ITEMS[itemId];
    if (!item) continue;
    if (item.armor) armor += item.armor;
    if (slot === 'shield' && item.defense) shieldDef += item.defense;
    if (slot === 'weapon') {
      weaponAttack = item.attack ?? 10;
      weaponParryDef = item.defense ?? 0;
      twoHanded = Boolean(item.twoHanded);
      if (
        item.weaponSkill === 'sword' ||
        item.weaponSkill === 'axe' ||
        item.weaponSkill === 'club' ||
        item.weaponSkill === 'distance' ||
        item.weaponSkill === 'magic'
      ) {
        skillKey = item.weaponSkill;
      }
    }
    if (item.magicBonus) magicBonus += item.magicBonus;

    // Derive natural elemental resistances from item element/rarity/id cleanly & additively
    const elem = item.element;
    const idLower = item.id.toLowerCase();
    const rarityBonus =
      item.rarity === 'legendary'
        ? 0.08
        : item.rarity === 'epic'
        ? 0.06
        : item.rarity === 'rare'
        ? 0.04
        : item.rarity === 'uncommon'
        ? 0.02
        : 0;
    if (slot === 'armor' || slot === 'legs' || slot === 'head' || slot === 'boots' || slot === 'shield') {
      if (elem && elem !== 'physical' && elem !== 'heal') {
        resistances[elem] += 0.06 + rarityBonus * 0.6;
      }
      if (idLower.includes('dragon') || idLower.includes('pyre') || idLower.includes('sunfire') || idLower.includes('magma')) {
        resistances.fire += 0.07;
      }
      if (idLower.includes('frost') || idLower.includes('ice') || idLower.includes('glacial') || idLower.includes('rime')) {
        resistances.ice += 0.07;
      }
      if (idLower.includes('venom') || idLower.includes('swamp') || idLower.includes('nature') || idLower.includes('yggdrasil')) {
        resistances.earth += 0.06;
      }
      if (idLower.includes('shadow') || idLower.includes('dread') || idLower.includes('crypt') || idLower.includes('obsidian')) {
        resistances.death += 0.06;
      }
      if (idLower.includes('holy') || idLower.includes('celestial') || idLower.includes('dawn') || idLower.includes('sovereign')) {
        resistances.holy += 0.05;
        resistances.death += 0.04;
      }
      if (idLower.includes('astral') || idLower.includes('storm') || idLower.includes('starlight')) {
        resistances.energy += 0.06;
      }
    } else if (slot === 'amulet' || slot === 'ring') {
      if (elem && elem !== 'physical' && elem !== 'heal') {
        resistances[elem] += 0.08 + rarityBonus * 0.5;
      }
      if (rarityBonus > 0) {
        resistances.physical += rarityBonus * 0.35;
      }
    }
  }

  for (const key of Object.keys(resistances) as DamageElement[]) {
    resistances[key] = clamp(resistances[key], 0, 0.55);
  }

  const effectiveSkill = char.skills[skillKey]?.level ?? 10;
  const shieldingLvl = char.skills.shielding?.level ?? 10;
  const hasShield = Boolean(char.equipment.shield) && !twoHanded;
  const twoHandedBonusPct = twoHanded && weaponAttack > 0 ? 18 : 0;
  const twoHandMult = twoHandedBonusPct > 0 ? 1 + twoHandedBonusPct / 100 : 1;

  // Classic Tibia weapon damage range driven by weapon attack, relevant skill, and level
  const baseAtk = (weaponAttack > 0 ? weaponAttack : 8) * twoHandMult;
  const powerCore = baseAtk * 0.96 + effectiveSkill * 1.18 + char.level * 0.85;
  const attackMin = Math.max(2, Math.round(powerCore * 0.72));
  const attackMax = Math.max(attackMin + 2, Math.round(powerCore * 1.18));

  const defense = Math.round(armor * 0.55 + shieldDef * 0.38 + weaponParryDef * 0.22 + shieldingLvl * 0.44);
  const hitChance = clamp(
    0.78 + effectiveSkill * 0.0045 + (char.vocation === 'paladin' ? 0.03 : 0),
    0.74,
    0.97
  );
  const critChance = clamp(
    0.08 +
      effectiveSkill * 0.002 +
      (twoHanded ? 0.04 : 0) +
      (char.vocation === 'paladin' ? 0.025 : char.vocation === 'knight' ? 0.015 : 0.01),
    0.06,
    0.32
  );
  const critMultiplier = twoHanded ? 1.52 : 1.42;

  const blockChance = hasShield
    ? clamp(0.16 + shieldDef * 0.0075 + shieldingLvl * 0.0022, 0.14, 0.5)
    : 0;
  const parryChance = !hasShield && weaponParryDef > 0
    ? clamp(0.06 + weaponParryDef * 0.004 + effectiveSkill * 0.0015, 0.05, 0.22)
    : 0;

  return {
    attackMin,
    attackMax,
    weaponAttack,
    twoHanded,
    twoHandedBonusPct,
    defense,
    armor,
    shieldDef,
    weaponParryDef,
    hitChance,
    critChance,
    critMultiplier,
    blockChance,
    parryChance,
    magicBonus,
    resistances,
  };
}

/**
 * Additive level-tier scaling for challenging, rewarding monsters
 * (+10-20% HP, damage, and defense tuning scaled by tier/role) while keeping
 * starter mobs (Lv 1-5) very fair for new players.
 */
export function computeTieredMonsterPower(tpl: Pick<MonsterTemplate, 'level' | 'isBoss'>): TieredMonsterPower {
  if (tpl.level <= 5 && !tpl.isBoss) {
    return { hpMult: 1.08, dmgMult: 1.05, defBonus: 0 };
  }
  if (tpl.isBoss) {
    if (tpl.level <= 20) {
      return { hpMult: 1.58, dmgMult: 1.5, defBonus: 8 };
    }
    return { hpMult: 1.68, dmgMult: 1.6, defBonus: 10 };
  }
  if (tpl.level >= 50) {
    return { hpMult: 1.6, dmgMult: 1.52, defBonus: 8 };
  }
  if (tpl.level >= 21) {
    return { hpMult: 1.52, dmgMult: 1.46, defBonus: 7 };
  }
  if (tpl.level >= 14) {
    return { hpMult: 1.4, dmgMult: 1.36, defBonus: 4 };
  }
  return { hpMult: 1.29, dmgMult: 1.26, defBonus: 2 };
}

/**
 * Future monster EXP reward multiplier (-15% to -20% tuned by tier and boss role).
 * Applied strictly to future monster kills server-side; never alters saved player EXP or levels.
 */
export function computeMonsterXpMultiplier(tpl: Pick<MonsterTemplate, 'level' | 'isBoss'>): number {
  if (tpl.isBoss) return 0.8;
  if (tpl.level >= 50) return 0.82;
  if (tpl.level >= 14) return 0.83;
  if (tpl.level >= 6) return 0.84;
  return 0.85;
}

/**
 * Pure spell damage/healing level scaling shared across vocations.
 * Preserves starter Lv 1 balance (+0% at Lv 1, gentle early ramp), adds ~10-15%
 * stronger level/magic-level scaling from mid-to-endgame, and reinforces each
 * vocation's signature identity (Sorcerer burst, Druid heal/nature, Paladin holy/ranged, Knight melee/tank).
 */
export function computeSpellPowerScale(opts: {
  level: number;
  magicLevel: number;
  vocation: VocationId;
  spellKind: SpellDef['kind'];
  element: DamageElement;
}): number {
  const lvl = Math.max(1, Number.isFinite(opts.level) ? opts.level : 1);
  const mlvl = Math.max(1, Number.isFinite(opts.magicLevel) ? opts.magicLevel : 1);

  const levelScale = lvl * 0.04 + Math.max(0, lvl - 2) * 0.006;
  const magicScale = mlvl * 0.09 + Math.max(0, mlvl - 2) * 0.011;
  const baseScale = 1 + magicScale + levelScale;

  const identityRamp = clamp((lvl - 6) / 14, 0, 1);
  let vocationAffinity = 1;
  if (opts.vocation === 'sorcerer' && opts.spellKind !== 'heal' && opts.spellKind !== 'buff') {
    vocationAffinity = 1 + 0.03 * identityRamp;
  } else if (opts.vocation === 'druid') {
    if (opts.spellKind === 'heal') {
      vocationAffinity = 1 + 0.035 * identityRamp;
    } else if (opts.element === 'earth' || opts.element === 'ice') {
      vocationAffinity = 1 + 0.018 * identityRamp;
    }
  } else if (opts.vocation === 'paladin') {
    if (opts.element === 'holy') {
      vocationAffinity = 1 + 0.025 * identityRamp;
    } else if (opts.spellKind === 'damage') {
      vocationAffinity = 1 + 0.018 * identityRamp;
    }
  } else if (opts.vocation === 'knight') {
    if (opts.element === 'physical' && (opts.spellKind === 'damage' || opts.spellKind === 'aoe')) {
      vocationAffinity = 1 + 0.025 * identityRamp;
    } else if (opts.spellKind === 'heal') {
      vocationAffinity = 1 + 0.01 * identityRamp;
    }
  }

  return Number((baseScale * vocationAffinity).toFixed(4));
}

/**
 * Derives additive Tibia-style defensive stats & elemental resistances for any monster
 * strictly from its template ID and level without mutating MONSTER_TEMPLATES.
 */
export function getMonsterCombatProfile(
  templateId: string,
  tpl: Pick<MonsterTemplate, 'level' | 'isBoss' | 'attackMax'>
): MonsterCombatProfile {
  const tier = computeTieredMonsterPower(tpl);
  const id = templateId.toLowerCase();
  const baseDef = Math.round(tpl.level * 1.1 + (tpl.isBoss ? 14 : 2) + tier.defBonus);
  const baseArmor = Math.round(tpl.level * 0.65 + (tpl.isBoss ? 10 : 0));
  const resistances = emptyResistances();

  if (id.includes('fire') || id.includes('magma') || id.includes('pyre') || id.includes('cinder') || id.includes('dragon') || id.includes('wyrm')) {
    resistances.fire = 0.25;
    resistances.ice = -0.15;
  }
  if (id.includes('frost') || id.includes('ice') || id.includes('glacial') || id.includes('rime') || id.includes('siren') || id.includes('kraken')) {
    resistances.ice = 0.25;
    resistances.fire = -0.15;
  }
  if (id.includes('golem') || id.includes('sentinel') || id.includes('knight') || id.includes('executioner') || id.includes('warlord')) {
    resistances.physical = 0.14;
    resistances.energy = -0.1;
  }
  if (id.includes('slime') || id.includes('swamp') || id.includes('marsh') || id.includes('venom') || id.includes('spider') || id.includes('rotworm')) {
    resistances.earth = 0.28;
    resistances.fire = -0.12;
  }
  if (id.includes('lich') || id.includes('mummy') || id.includes('ghoul') || id.includes('vampire') || id.includes('dread') || id.includes('spectral') || id.includes('anubis')) {
    resistances.death = 0.28;
    resistances.holy = -0.2;
  }
  if (id.includes('pharaoh') || id.includes('sun_') || id.includes('sobek')) {
    resistances.fire = 0.15;
    resistances.death = 0.15;
    resistances.ice = -0.12;
  }

  const blockChance = tpl.isBoss ? 0.14 : id.includes('knight') || id.includes('golem') || id.includes('guard') ? 0.12 : 0.04;
  const hitChance = clamp(0.8 + tpl.level * 0.002 + (tpl.isBoss ? 0.06 : 0), 0.78, 0.96);
  const critChance = clamp(0.06 + (tpl.isBoss ? 0.08 : 0) + tpl.level * 0.001, 0.05, 0.18);

  return {
    defense: baseDef,
    armor: baseArmor,
    blockChance,
    hitChance,
    critChance,
    resistances,
  };
}

/**
 * Resolves a player attack against a monster using real Attack, Defense, Armor,
 * Hit Chance, Crit Chance, Block, and Elemental Resistance math.
 */
export function resolvePlayerAttackOnMonster(opts: {
  rawDamage: number;
  element: DamageElement;
  monster: MonsterCombatProfile;
  attackerHitChance?: number;
  attackerCritChance?: number;
  critMultiplier?: number;
  bypassArmor?: boolean;
  skipMissCheck?: boolean;
  rng?: () => number;
}): ResolvedCombatHit {
  const r = opts.rng ?? Math.random;
  const raw = Math.max(1, opts.rawDamage);
  const elem = opts.element;
  const isPhysical = elem === 'physical';

  // 1. Hit / Miss check for auto-attacks (spells never miss)
  if (!opts.skipMissCheck && !opts.bypassArmor) {
    const hitChance = clamp(opts.attackerHitChance ?? 0.9, 0.65, 0.98);
    if (r() > hitChance) {
      return {
        outcome: 'miss',
        rawDamage: Math.round(raw),
        finalDamage: 0,
        mitigatedByDefense: 0,
        mitigatedByArmor: 0,
        resistedPct: 0,
        blocked: false,
        parried: false,
        isCrit: false,
        isMiss: true,
        combatTag: 'MISS',
      };
    }
  }

  // 2. Critical hit check
  const critChance = clamp(opts.attackerCritChance ?? 0.1, 0, 0.45);
  const isCrit = r() < critChance;
  const afterCrit = isCrit ? raw * (opts.critMultiplier ?? 1.42) : raw;

  // 3. Defense & armor mitigation (applies fully to physical, lightly to magic)
  const defMit = opts.bypassArmor
    ? 0
    : isPhysical
    ? opts.monster.defense * 0.24
    : opts.monster.defense * 0.06;
  const armMit = opts.bypassArmor
    ? 0
    : isPhysical
    ? opts.monster.armor * 0.22
    : 0;
  let working = Math.max(1, afterCrit - defMit - armMit);

  // 4. Monster block / deflection check (physical only, crits break block)
  let blocked = false;
  if (!opts.bypassArmor && isPhysical && !isCrit && r() < opts.monster.blockChance) {
    blocked = true;
    working = Math.max(1, working * 0.58);
  }

  // 5. Elemental resistance (positive reduces, negative amplifies elemental weakness!)
  const resist = clamp(opts.monster.resistances[elem] ?? 0, -0.35, 0.55);
  const finalDamage = Math.max(1, Math.round(working * (1 - resist)));
  const outcome: CombatOutcome = isCrit ? 'crit' : blocked ? 'blocked' : 'hit';
  const combatTag =
    outcome === 'crit'
      ? 'CRIT'
      : outcome === 'blocked'
      ? 'BLOCKED'
      : resist < -0.05
      ? 'WEAK'
      : '';

  return {
    outcome,
    rawDamage: Math.round(raw),
    finalDamage,
    mitigatedByDefense: Math.round(defMit),
    mitigatedByArmor: Math.round(armMit),
    resistedPct: Math.round(resist * 100),
    blocked,
    parried: false,
    isCrit,
    isMiss: false,
    combatTag,
  };
}

/**
 * Resolves incoming damage on a player using real Defense, Armor, Shield Block,
 * Weapon Parry, Crit, Hit Chance, and Elemental Resistances.
 */
export function resolveIncomingDamageOnPlayer(opts: {
  rawDamage: number;
  element: DamageElement;
  defender: PlayerCombatStats;
  attackerHitChance?: number;
  isCrit?: boolean;
  bypassArmor?: boolean;
  rng?: () => number;
}): ResolvedCombatHit {
  const r = opts.rng ?? Math.random;
  const raw = Math.max(1, opts.rawDamage);
  const elem = opts.element;
  const isPhysical = elem === 'physical';

  // 1. Incoming physical miss chance against agile/shielded defenders
  if (!opts.bypassArmor && isPhysical && opts.attackerHitChance !== undefined) {
    const dodgeAdjust = Math.min(0.08, opts.defender.shieldDef * 0.0018);
    if (r() > clamp(opts.attackerHitChance - dodgeAdjust, 0.65, 0.98)) {
      return {
        outcome: 'miss',
        rawDamage: Math.round(raw),
        finalDamage: 0,
        mitigatedByDefense: 0,
        mitigatedByArmor: 0,
        resistedPct: 0,
        blocked: false,
        parried: false,
        isCrit: false,
        isMiss: true,
        combatTag: 'MISS',
      };
    }
  }

  const isCrit = Boolean(opts.isCrit);
  const defMit = opts.bypassArmor ? 0 : isPhysical ? opts.defender.defense * 0.34 : opts.defender.defense * 0.1;
  const armMit = opts.bypassArmor ? 0 : isPhysical ? opts.defender.armor * 0.22 : opts.defender.armor * 0.05;
  let working = Math.max(1, raw - defMit - armMit);

  // 2. Real Shield Block (reduces damage by 50%!) or Weapon Parry (reduces by 32%!)
  let blocked = false;
  let parried = false;
  if (!opts.bypassArmor && isPhysical) {
    if (opts.defender.blockChance > 0 && r() < opts.defender.blockChance) {
      blocked = true;
      working = Math.max(1, working * 0.5);
    } else if (opts.defender.parryChance > 0 && r() < opts.defender.parryChance) {
      parried = true;
      working = Math.max(1, working * 0.68);
    }
  }

  // 3. Elemental resistance
  const resist = opts.bypassArmor ? 0 : clamp(opts.defender.resistances[elem] ?? 0, 0, 0.55);
  const finalDamage = Math.max(1, Math.round(working * (1 - resist)));
  const outcome: CombatOutcome = blocked
    ? 'blocked'
    : parried
    ? 'parried'
    : isCrit
    ? 'crit'
    : 'hit';
  const combatTag =
    outcome === 'blocked'
      ? 'BLOCKED'
      : outcome === 'parried'
      ? 'PARRY'
      : outcome === 'crit'
      ? 'CRIT'
      : '';

  return {
    outcome,
    rawDamage: Math.round(raw),
    finalDamage,
    mitigatedByDefense: Math.round(defMit),
    mitigatedByArmor: Math.round(armMit),
    resistedPct: Math.round(resist * 100),
    blocked,
    parried,
    isCrit,
    isMiss: false,
    combatTag,
  };
}
