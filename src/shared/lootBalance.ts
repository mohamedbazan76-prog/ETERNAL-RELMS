import type { VocationId } from './gameData.ts';

export interface ClassBonusLootEntry {
  itemId: string;
  qty: number;
  chance: number;
  minLevel: number;
  maxLevel: number;
  vocations: VocationId[];
}

/**
 * Additive level-range and vocation-balanced bonus drops layered on top of
 * existing monster drop tables without removing or replacing any original loot.
 */
export const CLASS_BALANCED_BONUS_LOOT: ClassBonusLootEntry[] = [
  // Early tier (Lv 1–15)
  { itemId: 'health_potion', qty: 1, chance: 0.14, minLevel: 1, maxLevel: 15, vocations: ['knight', 'paladin'] },
  { itemId: 'mana_potion', qty: 1, chance: 0.14, minLevel: 1, maxLevel: 15, vocations: ['druid', 'sorcerer'] },
  { itemId: 'arrows', qty: 8, chance: 0.16, minLevel: 1, maxLevel: 20, vocations: ['paladin'] },
  { itemId: 'steel_sword', qty: 1, chance: 0.03, minLevel: 4, maxLevel: 16, vocations: ['knight'] },

  // Mid tier (Lv 16–39)
  { itemId: 'health_potion', qty: 2, chance: 0.16, minLevel: 16, maxLevel: 39, vocations: ['knight', 'paladin'] },
  { itemId: 'mana_potion', qty: 2, chance: 0.16, minLevel: 16, maxLevel: 39, vocations: ['druid', 'sorcerer'] },
  { itemId: 'dwarven_shield', qty: 1, chance: 0.025, minLevel: 16, maxLevel: 36, vocations: ['knight'] },
  { itemId: 'silver_ring', qty: 1, chance: 0.04, minLevel: 14, maxLevel: 39, vocations: ['druid', 'sorcerer', 'paladin'] },
  { itemId: 'ring_of_healing', qty: 1, chance: 0.02, minLevel: 20, maxLevel: 45, vocations: ['druid', 'sorcerer', 'knight', 'paladin'] },

  // High tier (Lv 40–79)
  { itemId: 'supreme_health_potion', qty: 1, chance: 0.15, minLevel: 40, maxLevel: 250, vocations: ['knight', 'paladin'] },
  { itemId: 'supreme_mana_potion', qty: 1, chance: 0.16, minLevel: 40, maxLevel: 250, vocations: ['druid', 'sorcerer'] },
  { itemId: 'knight_shield', qty: 1, chance: 0.02, minLevel: 36, maxLevel: 80, vocations: ['knight'] },
  { itemId: 'eagle_eye_ring', qty: 1, chance: 0.018, minLevel: 38, maxLevel: 120, vocations: ['paladin'] },
  { itemId: 'spellfire_ring', qty: 1, chance: 0.018, minLevel: 38, maxLevel: 120, vocations: ['sorcerer'] },
  { itemId: 'lifebloom_ring', qty: 1, chance: 0.018, minLevel: 38, maxLevel: 120, vocations: ['druid'] },

  // Endgame tier (Lv 60+)
  { itemId: 'power_ring', qty: 1, chance: 0.02, minLevel: 55, maxLevel: 250, vocations: ['knight', 'paladin'] },
  { itemId: 'manaheart_amulet', qty: 1, chance: 0.015, minLevel: 60, maxLevel: 250, vocations: ['sorcerer', 'druid'] },
  { itemId: 'quiverfang_amulet', qty: 1, chance: 0.015, minLevel: 60, maxLevel: 250, vocations: ['paladin'] },
  { itemId: 'spiritjade_amulet', qty: 1, chance: 0.015, minLevel: 60, maxLevel: 250, vocations: ['druid'] },
];

export function rollClassBalancedBonusLoot(
  monsterLevel: number,
  killerVocationId: VocationId,
  isBoss = false,
  randomFn: () => number = Math.random
): Array<{ itemId: string; qty: number }> {
  const safeLv = Math.max(1, Math.floor(monsterLevel));
  const bossMult = isBoss ? 2.2 : 1;
  const dropped: Array<{ itemId: string; qty: number }> = [];
  for (const entry of CLASS_BALANCED_BONUS_LOOT) {
    if (safeLv < entry.minLevel || safeLv > entry.maxLevel) continue;
    if (!entry.vocations.includes(killerVocationId)) continue;
    const chance = Math.min(0.85, entry.chance * bossMult);
    if (randomFn() < chance) {
      dropped.push({ itemId: entry.itemId, qty: entry.qty });
    }
  }
  return dropped;
}
