import { ITEMS, isNonCombatExcludedItem, type ItemDef } from './gameData.ts';
import { EGYPT_CAVE_ITEMS } from './egyptCaveExpansion.ts';
import { CATHEDRAL_ITEMS } from './forgottenCathedral.ts';
import { IRONFIST_ITEMS } from './ironfistCamp.ts';
import { ICE_ITEMS } from './iceContinent.ts';
import { FIVE_CITIES_ITEMS } from './premiumWorldExpansion.ts';

/**
 * Authoritative NPC shop blocklist & policy (Parts 1 & 2).
 * Does NOT delete or alter any item definitions or existing player inventories.
 * - Removes Amulet of Loss (1,000 gp) from sale in every shop; existing owners keep it & it still works.
 * - Keeps Amulet of Safeguard (10,000 gp) as the ONLY protective amulet for sale.
 * - Makes all Egypt cave expansion gear/loot and all epic/legendary weapons, shields, armor,
 *   helmets, legs, boots, rings, and amulets strictly loot/quest/chest-only.
 */

export const SHOP_ALLOWED_TOOLS = new Set<string>(['fishing_rod', 'shovel', 'rope']);

export const SHOP_ALLOWED_EXCEPTIONS = new Set<string>([
  'amulet_of_safeguard', // Only protective amulet for sale (10,000 gp)
  'sunfire_arrows', // Consumable quiver arrows (ammo)
  'adamant_bolts', // Consumable crossbow bolts (ammo)
  'frost_shards_ammo', // Consumable Glacial Shard Arrows (ammo)
]);

const GEAR_CATEGORIES = new Set<ItemDef['category']>([
  'weapon',
  'shield',
  'armor',
  'head',
  'legs',
  'boots',
  'ring',
  'amulet',
]);

export const SHOP_BLOCKLIST_IDS = new Set<string>([
  'amulet_of_loss',
  // All Part 5 Egypt underground cave expansion items (loot-only)
  ...Object.keys(EGYPT_CAVE_ITEMS),
  // All Forgotten Cathedral relics & gear (loot/chest/quest-only)
  ...Object.keys(CATHEDRAL_ITEMS),
  // All Ironfist Giant Camp giant-crafted gear & trophies (loot/chest/quest-only)
  ...Object.keys(IRONFIST_ITEMS),
  // All Premium Ice Continent loot, gear, relics & furniture drops (except shop ammo)
  ...Object.keys(ICE_ITEMS).filter((id) => id !== 'frost_shards_ammo'),
  // All Five Premium Cities loot, gear, relics & boss drops (strictly loot/quest/chest-only)
  ...Object.keys(FIVE_CITIES_ITEMS),
]);

// Also block any top-tier / epic / legendary weapon, shield, armor, headgear, legs, boots, ring, or amulet
for (const [id, def] of Object.entries(ITEMS)) {
  if (SHOP_ALLOWED_EXCEPTIONS.has(id)) continue;
  if (
    GEAR_CATEGORIES.has(def.category) &&
    (def.rarity === 'epic' || def.rarity === 'legendary')
  ) {
    SHOP_BLOCKLIST_IDS.add(id);
  }
}

export function isItemAmmo(def: ItemDef): boolean {
  return (
    def.subType === 'arrow' ||
    def.subType === 'bolt' ||
    def.id === 'sunfire_arrows' ||
    def.id === 'adamant_bolts'
  );
}

export function isItemBlockedFromShop(itemId: string): boolean {
  if (SHOP_ALLOWED_EXCEPTIONS.has(itemId)) return false;
  if (SHOP_BLOCKLIST_IDS.has(itemId)) return true;
  const def = ITEMS[itemId];
  if (!def) return true;
  if (isItemAmmo(def)) return false;
  if (GEAR_CATEGORIES.has(def.category) && (def.rarity === 'epic' || def.rarity === 'legendary')) {
    return true;
  }
  return false;
}

export function getShopRejectionReason(itemId: string): string | null {
  const def = ITEMS[itemId];
  if (!def) return 'Unknown item.';
  if (itemId === 'amulet_of_loss') {
    return 'Amulet of Loss is no longer sold in shops. Use Amulet of Safeguard (10,000 gp) instead.';
  }
  if (isItemBlockedFromShop(itemId)) {
    return `${def.name} is loot-only and cannot be bought from NPC shops.`;
  }
  if (isNonCombatExcludedItem(def) && !SHOP_ALLOWED_TOOLS.has(itemId)) {
    return `${def.name} is not available in combat shops.`;
  }
  return null;
}

export function isItemAllowedInNpcShop(itemId: string): boolean {
  return getShopRejectionReason(itemId) === null;
}
