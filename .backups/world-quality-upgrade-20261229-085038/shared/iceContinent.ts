/**
 * PREMIUM ICE CONTINENT (Level 8–150, Premium-Only Additive Expansion)
 *
 * Strictly additive: zero deletions, zero overwrites of existing zones,
 * cities, caves, Forgotten Cathedral, Ironfist Camp, items, quests, or saves.
 *
 * Location: Arctic continent east of the Glacial Strait (tx 341..354 water channel).
 *   Grid expansion: GRID_MAX_TX 340 -> 495 (WORLD_MAX_X 682 -> 992m), GRID_HEIGHT remains 336.
 *   Continent Bounds: tx 355..493, tz -54..53 (x 710..988, z -108..108)
 *
 * 6 Sub-zones:
 *   1. Frozen Harbor Town (`frozen_harbor`) — Safe Hub (Shops, Temple, Inn, Bank, Depot, 5 Houses)
 *   2. Glacial Ridge (`glacial_ridge`) — Lv 8–30 Surface Hunting Grounds
 *   3. Frostwood Forest (`frostwood_forest`) — Lv 30–60 Surface Hunting Grounds
 *   4. Frozen Citadel Ruins (`frozen_citadel_ruins`) — Lv 60–90 Surface Citadel & Battlements
 *   5. Rimepeak Caverns (`rimepeak_caverns`) — Lv 90–120 Underground Floors -1, -2, -3
 *   6. Frost Sovereign's Sanctum (`frost_sanctum`) — Lv 120–150 Raid / Boss Zone
 */

import type { ItemDef, MonsterTemplate, QuestDef, ZoneId } from './gameData.ts';
import type {
  FloorId,
  TileKind,
  WorldLandmark,
  WorldNpcMarker,
  WorldSecretPassage,
  WorldSignpost,
  WorldTreasureChest,
} from './worldGrid.ts';

export const ICE_CONTINENT_ZONE_IDS: readonly ZoneId[] = [
  'frozen_harbor',
  'glacial_ridge',
  'frostwood_forest',
  'frozen_citadel_ruins',
  'rimepeak_caverns',
  'frost_sanctum',
] as const;

export const ICE_CONTINENT_ZONE_SET = new Set<ZoneId>(ICE_CONTINENT_ZONE_IDS);

export function isIceContinentZone(zone: ZoneId | string | null | undefined): boolean {
  return Boolean(zone && ICE_CONTINENT_ZONE_SET.has(zone as ZoneId));
}

export const ICE_CONTINENT_WORLD_BOUNDS = {
  minX: 706,
  maxX: 992,
  minZ: -110,
  maxZ: 110,
} as const;

export const FROZEN_HARBOR_SPAWN = {
  tx: 360,
  tz: 0,
  x: 721,
  z: 1,
  floor: 0 as FloorId,
} as const;

export const FROZEN_HARBOR_TEMPLE = {
  x: 735,
  z: -27,
  floor: 0 as FloorId,
} as const;

export function isInsideIceContinentWorld(x: number, z: number): boolean {
  return x >= 706 && x <= 992 && z > -114;
}

export function isFrozenHarborSafeZone(x: number, z: number, floor: FloorId = 0): boolean {
  return floor === 0 && x >= 710 && x <= 790 && z >= -44 && z <= 44;
}

export function getIceContinentZoneAt(x: number, z: number, floor: FloorId = 0): ZoneId | null {
  if (x < 706 || x > 992 || z <= -114) return null;
  if (floor < 0) return 'rimepeak_caverns';
  if (isFrozenHarborSafeZone(x, z, 0)) return 'frozen_harbor';
  if (x <= 852 && z < -44) return 'glacial_ridge';
  if (x > 852 && z <= -12) return 'frozen_citadel_ruins';
  if (x >= 892 && z > -12) return 'frost_sanctum';
  return 'frostwood_forest';
}

// ── Collectible Ice Furniture Drop Mapping (Backpack Item -> Housing Catalog) ──
export const ICE_FURNITURE_DROP_ITEMS: Record<string, string> = {
  ice_furn_crystal_throne: 'furn_ice_crystal_throne',
  ice_furn_frost_hearth: 'furn_ice_frost_hearth',
  ice_furn_aurora_tapestry: 'furn_ice_aurora_tapestry',
  ice_furn_glacial_table: 'furn_ice_glacial_table',
};

// ── 27 Premium Ice-Themed Loot, Collectible & Class-Balanced Gear Items ───────
export const ICE_ITEMS: Record<string, ItemDef> = {
  // Collectible Trophies & Trade Goods
  glacial_frost_wolf_pelt: {
    id: 'glacial_frost_wolf_pelt',
    name: 'Frostwolf Silver Pelt',
    category: 'loot',
    rarity: 'uncommon',
    price: 0,
    sellValue: 135,
    weight: 10,
    stackable: true,
    maxStack: 100,
    tradeable: true,
    droppable: true,
    description: 'Dense frost-kissed fur coat taken from the wolves of Glacial Ridge.',
  },
  glacial_crystal_shard: {
    id: 'glacial_crystal_shard',
    name: 'Glacial Crystal Shard',
    category: 'loot',
    rarity: 'rare',
    price: 0,
    sellValue: 290,
    weight: 6,
    stackable: true,
    maxStack: 100,
    tradeable: true,
    droppable: true,
    description: 'Luminescent azure crystal prism humming with eternal winter chill.',
  },
  yeti_frost_horn: {
    id: 'yeti_frost_horn',
    name: 'Rime Yeti Horn',
    category: 'loot',
    rarity: 'rare',
    price: 0,
    sellValue: 440,
    weight: 14,
    stackable: true,
    maxStack: 50,
    tradeable: true,
    droppable: true,
    description: 'Spiral ivory horn rimed with frost. Sought after by Frozen Harbor artisans.',
  },
  sovereign_ice_sigil: {
    id: 'sovereign_ice_sigil',
    name: 'Sovereign Ice Sigil',
    category: 'loot',
    rarity: 'legendary',
    price: 0,
    sellValue: 1600,
    weight: 8,
    stackable: true,
    maxStack: 25,
    tradeable: true,
    droppable: true,
    description: 'Royal glacial seal shattered from the high guardians of Frost Sanctum.',
  },

  // Collectible Ice House Furniture Drops (unlockable/placeable in Owned Houses!)
  ice_furn_crystal_throne: {
    id: 'ice_furn_crystal_throne',
    name: 'Glacial Crystal Throne',
    category: 'loot',
    rarity: 'legendary',
    price: 0,
    sellValue: 2200,
    weight: 42,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Rare house furniture relic carved from living sapphire ice. Use inside Housing to place!',
  },
  ice_furn_frost_hearth: {
    id: 'ice_furn_frost_hearth',
    name: 'Boreal Hearthstone',
    category: 'loot',
    rarity: 'epic',
    price: 0,
    sellValue: 1150,
    weight: 34,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Collectible blue-flame hearth for Frozen Harbor & Eldoria homes.',
  },
  ice_furn_aurora_tapestry: {
    id: 'ice_furn_aurora_tapestry',
    name: 'Aurora Borealis Tapestry',
    category: 'loot',
    rarity: 'epic',
    price: 0,
    sellValue: 920,
    weight: 16,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Shimmering woven banner capturing the polar lights for house interiors.',
  },
  ice_furn_glacial_table: {
    id: 'ice_furn_glacial_table',
    name: 'Carved Glacier Feast Table',
    category: 'loot',
    rarity: 'rare',
    price: 0,
    sellValue: 680,
    weight: 28,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Polished frost-oak dining table etched with Nordic runes for house halls.',
  },

  // Knight Weapons & Shield (Lv 18–110)
  frostbite_knight_blade: {
    id: 'frostbite_knight_blade',
    name: 'Frostbite Knight Blade',
    category: 'weapon',
    subType: 'sword',
    slot: 'weapon',
    weaponSkill: 'sword',
    attack: 44,
    defense: 25,
    element: 'ice',
    range: 1.95,
    minLevel: 18,
    allowedVocations: ['knight'],
    rarity: 'rare',
    price: 0,
    sellValue: 1850,
    weight: 44,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Tempered cobalt steel blade rimed with biting rime. Forged for Ice Continent Knights.',
  },
  glacier_carver_axe: {
    id: 'glacier_carver_axe',
    name: 'Glacier Carver Greataxe',
    category: 'weapon',
    subType: 'axe',
    slot: 'weapon',
    weaponSkill: 'axe',
    attack: 72,
    defense: 32,
    element: 'ice',
    range: 2.15,
    minLevel: 55,
    allowedVocations: ['knight'],
    twoHanded: true,
    rarity: 'epic',
    price: 0,
    sellValue: 6400,
    weight: 78,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Massive crescent ice-forged greataxe capable of cleaving Permafrost Treants.',
  },
  sovereign_permafrost_greatsword: {
    id: 'sovereign_permafrost_greatsword',
    name: 'Sovereign Permafrost Claymore',
    category: 'weapon',
    subType: 'sword',
    slot: 'weapon',
    weaponSkill: 'sword',
    attack: 98,
    defense: 42,
    magicBonus: 2,
    element: 'ice',
    range: 2.25,
    minLevel: 110,
    allowedVocations: ['knight'],
    twoHanded: true,
    rarity: 'legendary',
    price: 0,
    sellValue: 22000,
    weight: 82,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Crowned glacial claymore dropped only by the deepest sovereigns of Rimepeak and Frost Sanctum.',
  },
  aegis_of_rimepeak: {
    id: 'aegis_of_rimepeak',
    name: 'Aegis of Rimepeak',
    category: 'shield',
    subType: 'shield',
    slot: 'shield',
    defense: 48,
    armor: 6,
    element: 'ice',
    minLevel: 75,
    allowedVocations: ['knight', 'druid', 'sorcerer'],
    rarity: 'epic',
    price: 0,
    sellValue: 8800,
    weight: 62,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Towering sapphire-ice bulwark braced with dwarven steel.',
  },

  // Paladin Distance Weapons & Ammo
  boreal_longbow: {
    id: 'boreal_longbow',
    name: 'Boreal Recurve Bow',
    category: 'weapon',
    subType: 'bow',
    slot: 'weapon',
    weaponSkill: 'distance',
    attack: 46,
    defense: 12,
    element: 'ice',
    range: 12.6,
    usesAmmo: 'arrow',
    projectileColor: 0x38bdf8,
    minLevel: 22,
    allowedVocations: ['paladin'],
    twoHanded: true,
    rarity: 'rare',
    price: 0,
    sellValue: 2150,
    weight: 34,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Horn-laminated Frostwood longbow firing ice-tipped arrows across ridges.',
  },
  cryo_repeat_arbalest: {
    id: 'cryo_repeat_arbalest',
    name: 'Cryo-Steel Arbalest',
    category: 'weapon',
    subType: 'crossbow',
    slot: 'weapon',
    weaponSkill: 'distance',
    attack: 70,
    defense: 16,
    element: 'ice',
    range: 13.2,
    usesAmmo: 'bolt',
    projectileColor: 0x7dd3fc,
    minLevel: 78,
    allowedVocations: ['paladin'],
    twoHanded: true,
    rarity: 'epic',
    price: 0,
    sellValue: 9600,
    weight: 48,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Heavy repeating Frost Citadel arbalest prized by veteran Paladins.',
  },
  sovereign_starfrost_bow: {
    id: 'sovereign_starfrost_bow',
    name: 'Starfrost Sovereign Bow',
    category: 'weapon',
    subType: 'bow',
    slot: 'weapon',
    weaponSkill: 'distance',
    attack: 90,
    defense: 20,
    magicBonus: 2,
    element: 'ice',
    range: 14.0,
    usesAmmo: 'arrow',
    projectileColor: 0xe0f2fe,
    minLevel: 115,
    allowedVocations: ['paladin'],
    twoHanded: true,
    rarity: 'legendary',
    price: 0,
    sellValue: 24500,
    weight: 36,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Celestial aurora-strung greatbow forged for the apex marksmen of the Ice Continent.',
  },
  frost_shards_ammo: {
    id: 'frost_shards_ammo',
    name: 'Glacial Shard Arrows',
    category: 'weapon',
    subType: 'arrow',
    slot: 'ammo',
    attack: 18,
    element: 'ice',
    minLevel: 20,
    allowedVocations: ['paladin'],
    rarity: 'rare',
    price: 28,
    sellValue: 12,
    weight: 0.7,
    stackable: true,
    maxStack: 100,
    tradeable: true,
    droppable: true,
    description: 'Razor frost-crystal arrows sold in Frozen Harbor and dropped by Ice Continent scouts.',
  },

  // Druid Rods & Staves
  aurora_druid_rod: {
    id: 'aurora_druid_rod',
    name: 'Aurora Willow Rod',
    category: 'weapon',
    subType: 'rod',
    slot: 'weapon',
    weaponSkill: 'magic',
    attack: 40,
    defense: 12,
    magicBonus: 4,
    healingBonus: 12,
    element: 'ice',
    range: 8.6,
    projectileColor: 0x34d399,
    minLevel: 26,
    allowedVocations: ['druid'],
    rarity: 'rare',
    price: 0,
    sellValue: 2400,
    weight: 26,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Frostwood focus crowned with emerald aurora crystal amplifying Druid ice and healing.',
  },
  elder_rime_staff: {
    id: 'elder_rime_staff',
    name: 'Elder Rimepeak Staff',
    category: 'weapon',
    subType: 'rod',
    slot: 'weapon',
    weaponSkill: 'magic',
    attack: 66,
    defense: 22,
    magicBonus: 9,
    healingBonus: 20,
    manaBonus: 130,
    element: 'ice',
    range: 9.2,
    projectileColor: 0x67e8f9,
    minLevel: 88,
    allowedVocations: ['druid'],
    rarity: 'legendary',
    price: 0,
    sellValue: 19500,
    weight: 30,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Ancient druid catalyst crystallized around the breath of Rimepeak Elder Wyrms.',
  },

  // Mage / Sorcerer Wands
  cryomancer_spellwand: {
    id: 'cryomancer_spellwand',
    name: 'Cryomancer Prism Wand',
    category: 'weapon',
    subType: 'wand',
    slot: 'weapon',
    weaponSkill: 'magic',
    attack: 42,
    defense: 12,
    magicBonus: 5,
    manaBonus: 50,
    element: 'ice',
    range: 8.8,
    projectileColor: 0x60a5fa,
    minLevel: 26,
    allowedVocations: ['sorcerer'],
    rarity: 'rare',
    price: 0,
    sellValue: 2550,
    weight: 24,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Cobalt-etched prism wand focusing biting glacial arcana for Mages.',
  },
  sovereign_aurora_scepter: {
    id: 'sovereign_aurora_scepter',
    name: 'Sovereign Aurora Scepter',
    category: 'weapon',
    subType: 'wand',
    slot: 'weapon',
    weaponSkill: 'magic',
    attack: 70,
    defense: 22,
    magicBonus: 11,
    manaBonus: 160,
    element: 'ice',
    range: 9.4,
    projectileColor: 0x93c5fd,
    minLevel: 95,
    allowedVocations: ['sorcerer'],
    rarity: 'legendary',
    price: 0,
    sellValue: 23500,
    weight: 28,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Imperial frost-core scepter wrested from Frost Sovereign Kaelith.',
  },

  // Shared & Class-Balanced Armor, Helms, Legs, Boots & Jewelry
  glacial_crown_helm: {
    id: 'glacial_crown_helm',
    name: 'Glacial Crown Helm',
    category: 'head',
    subType: 'helmet',
    slot: 'head',
    armor: 12,
    magicBonus: 3,
    manaBonus: 40,
    minLevel: 45,
    rarity: 'epic',
    price: 0,
    sellValue: 5400,
    weight: 28,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Winged frost-steel circlet inlaid with boreal sapphire.',
  },
  frostguard_plate_armor: {
    id: 'frostguard_plate_armor',
    name: 'Frostguard Dragonplate',
    category: 'armor',
    subType: 'armor',
    slot: 'armor',
    armor: 22,
    minLevel: 65,
    allowedVocations: ['knight', 'paladin'],
    rarity: 'epic',
    price: 0,
    sellValue: 8200,
    weight: 86,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Articulated blue-steel cuirass lined with silverwolf fur.',
  },
  boreal_sorcerer_vestments: {
    id: 'boreal_sorcerer_vestments',
    name: 'Boreal Starweave Vestments',
    category: 'armor',
    subType: 'armor',
    slot: 'armor',
    armor: 14,
    magicBonus: 6,
    healingBonus: 10,
    manaBonus: 110,
    minLevel: 65,
    allowedVocations: ['sorcerer', 'druid'],
    rarity: 'epic',
    price: 0,
    sellValue: 8400,
    weight: 30,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Midnight-cobalt spellcoat woven with radiant ice-silk threads.',
  },
  permafrost_greaves: {
    id: 'permafrost_greaves',
    name: 'Permafrost Greaves',
    category: 'legs',
    subType: 'legs',
    slot: 'legs',
    armor: 13,
    minLevel: 50,
    rarity: 'epic',
    price: 0,
    sellValue: 6100,
    weight: 46,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Heavy frost-tempered leg plates worn by Citadel vanguard.',
  },
  aurora_stride_boots: {
    id: 'aurora_stride_boots',
    name: 'Aurora Stride Boots',
    category: 'boots',
    subType: 'boots',
    slot: 'boots',
    armor: 8,
    magicBonus: 2,
    minLevel: 40,
    rarity: 'epic',
    price: 0,
    sellValue: 4800,
    weight: 20,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Fur-trimmed glacier boots etched with wind-stride glyphs.',
  },
  frostheart_amulet: {
    id: 'frostheart_amulet',
    name: 'Frostheart Medallion',
    category: 'amulet',
    subType: 'amulet',
    slot: 'amulet',
    armor: 5,
    magicBonus: 3,
    healingBonus: 8,
    minLevel: 35,
    rarity: 'epic',
    price: 0,
    sellValue: 5200,
    weight: 6,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Cut glacial sapphire pendant pulsing with serene restorative light.',
  },
  ring_of_permafrost: {
    id: 'ring_of_permafrost',
    name: 'Signet of Permafrost',
    category: 'ring',
    subType: 'ring',
    slot: 'ring',
    attack: 5,
    magicBonus: 4,
    manaBonus: 90,
    minLevel: 70,
    rarity: 'legendary',
    price: 0,
    sellValue: 14500,
    weight: 3,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Royal sovereign signet band amplifying martial power and frost magic alike.',
  },
};

// ── 30 Premium Ice Continent Monsters (Level 8–150 across 5 Combat Zones) ─────
export const ICE_MONSTERS: Record<string, MonsterTemplate> = {
  // 1. Glacial Ridge (Lv 8–30)
  snow_hare_fiend: {
    id: 'snow_hare_fiend',
    name: 'Frostfang Hare',
    level: 8,
    zone: 'glacial_ridge',
    maxHp: 245,
    xpReward: 150,
    goldMin: 22,
    goldMax: 46,
    attackMin: 16,
    attackMax: 27,
    attackRange: 2.3,
    attackIntervalMs: 1450,
    moveSpeed: 4.5,
    aggroRadius: 10,
    leashRadius: 22,
    respawnMs: 11000,
    scale: 0.92,
    primaryColor: 0xe2e8f0,
    secondaryColor: 0x38bdf8,
    accentColor: 0x7dd3fc,
    lootTable: [
      { itemId: 'glacial_frost_wolf_pelt', chance: 0.42 },
      { itemId: 'health_potion', chance: 0.28 },
      { itemId: 'meat', chance: 0.35 },
    ],
  },
  glacial_frost_wolf: {
    id: 'glacial_frost_wolf',
    name: 'Glacial Timber Wolf',
    level: 12,
    zone: 'glacial_ridge',
    maxHp: 390,
    xpReward: 260,
    goldMin: 35,
    goldMax: 72,
    attackMin: 23,
    attackMax: 38,
    attackRange: 2.45,
    attackIntervalMs: 1450,
    moveSpeed: 4.9,
    aggroRadius: 12,
    packAggroRadius: 10,
    leashRadius: 26,
    respawnMs: 12000,
    scale: 1.08,
    primaryColor: 0xcbd5e1,
    secondaryColor: 0x1e3a8a,
    accentColor: 0x38bdf8,
    lootTable: [
      { itemId: 'glacial_frost_wolf_pelt', chance: 0.65 },
      { itemId: 'frost_shards_ammo', chance: 0.24 },
      { itemId: 'health_potion', chance: 0.32 },
      { itemId: 'mana_potion', chance: 0.22 },
    ],
  },
  snow_stalker: {
    id: 'snow_stalker',
    name: 'Snow Stalker',
    level: 16,
    zone: 'glacial_ridge',
    maxHp: 560,
    xpReward: 390,
    goldMin: 55,
    goldMax: 105,
    attackMin: 30,
    attackMax: 50,
    attackRange: 2.55,
    attackIntervalMs: 1400,
    moveSpeed: 5.1,
    aggroRadius: 13,
    leashRadius: 28,
    respawnMs: 13000,
    scale: 1.15,
    primaryColor: 0xf1f5f9,
    secondaryColor: 0x0284c7,
    accentColor: 0xbae6fd,
    lootTable: [
      { itemId: 'glacial_frost_wolf_pelt', chance: 0.6 },
      { itemId: 'glacial_crystal_shard', chance: 0.25 },
      { itemId: 'frostbite_knight_blade', chance: 0.08 },
      { itemId: 'frost_shards_ammo', chance: 0.28 },
      { itemId: 'health_potion', chance: 0.34 },
    ],
  },
  rime_kobold_skirmisher: {
    id: 'rime_kobold_skirmisher',
    name: 'Rimehorn Skirmisher',
    level: 20,
    zone: 'glacial_ridge',
    maxHp: 750,
    xpReward: 530,
    goldMin: 72,
    goldMax: 140,
    attackMin: 36,
    attackMax: 58,
    attackRange: 7.2,
    attackIntervalMs: 1700,
    moveSpeed: 4.1,
    aggroRadius: 13,
    leashRadius: 28,
    respawnMs: 14000,
    scale: 1.12,
    primaryColor: 0x3b82f6,
    secondaryColor: 0xdbeafe,
    accentColor: 0x38bdf8,
    lootTable: [
      { itemId: 'glacial_crystal_shard', chance: 0.36 },
      { itemId: 'boreal_longbow', chance: 0.08 },
      { itemId: 'frost_shards_ammo', chance: 0.35 },
      { itemId: 'mana_potion', chance: 0.32 },
    ],
  },
  glacial_ice_troll: {
    id: 'glacial_ice_troll',
    name: 'Glacial Ridge Troll',
    level: 25,
    zone: 'glacial_ridge',
    maxHp: 1060,
    xpReward: 780,
    goldMin: 105,
    goldMax: 195,
    attackMin: 46,
    attackMax: 74,
    attackRange: 2.9,
    attackIntervalMs: 1800,
    moveSpeed: 3.7,
    aggroRadius: 13,
    leashRadius: 28,
    respawnMs: 16000,
    scale: 1.38,
    primaryColor: 0x60a5fa,
    secondaryColor: 0x1e293b,
    accentColor: 0x7dd3fc,
    lootTable: [
      { itemId: 'glacial_crystal_shard', chance: 0.45 },
      { itemId: 'aurora_druid_rod', chance: 0.08 },
      { itemId: 'cryomancer_spellwand', chance: 0.08 },
      { itemId: 'greater_health_potion', chance: 0.32 },
    ],
  },
  glacial_jarl: {
    id: 'glacial_jarl',
    name: 'Glacial Jarl Skald',
    level: 30,
    zone: 'glacial_ridge',
    isBoss: true,
    inflictsCondition: 'slow',
    maxHp: 2700,
    xpReward: 2200,
    goldMin: 320,
    goldMax: 580,
    attackMin: 64,
    attackMax: 98,
    attackRange: 3.4,
    attackIntervalMs: 1650,
    moveSpeed: 4.2,
    aggroRadius: 15,
    leashRadius: 34,
    respawnMs: 36000,
    scale: 1.62,
    primaryColor: 0x1d4ed8,
    secondaryColor: 0xe2e8f0,
    accentColor: 0x38bdf8,
    lootTable: [
      { itemId: 'glacial_crystal_shard', chance: 0.8 },
      { itemId: 'frostbite_knight_blade', chance: 0.25 },
      { itemId: 'boreal_longbow', chance: 0.22 },
      { itemId: 'frostheart_amulet', chance: 0.14 },
      { itemId: 'ice_furn_frost_hearth', chance: 0.24 },
      { itemId: 'greater_health_potion', chance: 0.65 },
    ],
  },

  // 2. Frostwood Forest (Lv 30–60)
  frostwood_lynx: {
    id: 'frostwood_lynx',
    name: 'Boreal Sabre-Lynx',
    level: 33,
    zone: 'frostwood_forest',
    maxHp: 1320,
    xpReward: 1020,
    goldMin: 130,
    goldMax: 245,
    attackMin: 56,
    attackMax: 88,
    attackRange: 2.6,
    attackIntervalMs: 1350,
    moveSpeed: 5.3,
    aggroRadius: 13,
    leashRadius: 28,
    respawnMs: 14000,
    scale: 1.22,
    primaryColor: 0xdbeafe,
    secondaryColor: 0x475569,
    accentColor: 0x38bdf8,
    lootTable: [
      { itemId: 'glacial_frost_wolf_pelt', chance: 0.72 },
      { itemId: 'aurora_stride_boots', chance: 0.06 },
      { itemId: 'greater_health_potion', chance: 0.34 },
    ],
  },
  snow_wight_ranger: {
    id: 'snow_wight_ranger',
    name: 'Frostwood Ranger',
    level: 38,
    zone: 'frostwood_forest',
    inflictsCondition: 'slow',
    maxHp: 1580,
    xpReward: 1280,
    goldMin: 165,
    goldMax: 310,
    attackMin: 64,
    attackMax: 98,
    attackRange: 8.6,
    attackIntervalMs: 1650,
    moveSpeed: 4.3,
    aggroRadius: 14,
    leashRadius: 30,
    respawnMs: 15000,
    scale: 1.18,
    primaryColor: 0x0f172a,
    secondaryColor: 0x38bdf8,
    accentColor: 0x7dd3fc,
    lootTable: [
      { itemId: 'glacial_crystal_shard', chance: 0.45 },
      { itemId: 'frost_shards_ammo', chance: 0.45 },
      { itemId: 'boreal_longbow', chance: 0.1 },
      { itemId: 'greater_mana_potion', chance: 0.35 },
    ],
  },
  rime_yeti: {
    id: 'rime_yeti',
    name: 'Great Rime Yeti',
    level: 44,
    zone: 'frostwood_forest',
    maxHp: 2150,
    xpReward: 1740,
    goldMin: 210,
    goldMax: 390,
    attackMin: 76,
    attackMax: 118,
    attackRange: 3.1,
    attackIntervalMs: 1750,
    moveSpeed: 4.1,
    aggroRadius: 14,
    leashRadius: 30,
    respawnMs: 16000,
    scale: 1.54,
    primaryColor: 0xf8fafc,
    secondaryColor: 0x64748b,
    accentColor: 0x0ea5e9,
    lootTable: [
      { itemId: 'yeti_frost_horn', chance: 0.6 },
      { itemId: 'glacial_crown_helm', chance: 0.08 },
      { itemId: 'ice_furn_glacial_table', chance: 0.08 },
      { itemId: 'greater_health_potion', chance: 0.42 },
    ],
  },
  frozen_treant: {
    id: 'frozen_treant',
    name: 'Permafrost Treant',
    level: 50,
    zone: 'frostwood_forest',
    maxHp: 2680,
    xpReward: 2220,
    goldMin: 260,
    goldMax: 470,
    attackMin: 88,
    attackMax: 136,
    attackRange: 3.3,
    attackIntervalMs: 1900,
    moveSpeed: 3.5,
    aggroRadius: 13,
    leashRadius: 28,
    respawnMs: 18000,
    scale: 1.65,
    primaryColor: 0x1e3a5f,
    secondaryColor: 0xe0f2fe,
    accentColor: 0x38bdf8,
    lootTable: [
      { itemId: 'glacial_crystal_shard', chance: 0.55 },
      { itemId: 'permafrost_greaves', chance: 0.07 },
      { itemId: 'aurora_druid_rod', chance: 0.1 },
      { itemId: 'supreme_health_potion', chance: 0.25 },
    ],
  },
  polar_mammoth_bull: {
    id: 'polar_mammoth_bull',
    name: 'Glacier Tusk-Bull',
    level: 55,
    zone: 'frostwood_forest',
    maxHp: 3240,
    xpReward: 2740,
    goldMin: 310,
    goldMax: 560,
    attackMin: 98,
    attackMax: 152,
    attackRange: 3.4,
    attackIntervalMs: 1850,
    moveSpeed: 4.0,
    aggroRadius: 14,
    leashRadius: 32,
    respawnMs: 19000,
    scale: 1.72,
    primaryColor: 0x94a3b8,
    secondaryColor: 0x334155,
    accentColor: 0xe0f2fe,
    lootTable: [
      { itemId: 'yeti_frost_horn', chance: 0.65 },
      { itemId: 'glacier_carver_axe', chance: 0.07 },
      { itemId: 'supreme_health_potion', chance: 0.32 },
    ],
  },
  frostwood_warden: {
    id: 'frostwood_warden',
    name: 'Elder Frostwood Warden',
    level: 60,
    zone: 'frostwood_forest',
    isBoss: true,
    inflictsCondition: 'slow',
    maxHp: 6600,
    xpReward: 5600,
    goldMin: 680,
    goldMax: 1180,
    attackMin: 122,
    attackMax: 184,
    attackRange: 4.0,
    attackIntervalMs: 1700,
    moveSpeed: 4.2,
    aggroRadius: 16,
    leashRadius: 36,
    respawnMs: 42000,
    scale: 1.88,
    primaryColor: 0x0f766e,
    secondaryColor: 0xe0f2fe,
    accentColor: 0x22d3ee,
    lootTable: [
      { itemId: 'yeti_frost_horn', chance: 0.85 },
      { itemId: 'glacier_carver_axe', chance: 0.22 },
      { itemId: 'glacial_crown_helm', chance: 0.2 },
      { itemId: 'frostheart_amulet', chance: 0.18 },
      { itemId: 'ice_furn_frost_hearth', chance: 0.28 },
      { itemId: 'supreme_health_potion', chance: 0.6 },
    ],
  },

  // 3. Frozen Citadel Ruins (Lv 60–90)
  citadel_ice_archer: {
    id: 'citadel_ice_archer',
    name: 'Citadel Ice-Archer',
    level: 64,
    zone: 'frozen_citadel_ruins',
    maxHp: 3520,
    xpReward: 3120,
    goldMin: 360,
    goldMax: 660,
    attackMin: 112,
    attackMax: 172,
    attackRange: 9.2,
    attackIntervalMs: 1550,
    moveSpeed: 4.4,
    aggroRadius: 15,
    leashRadius: 32,
    respawnMs: 16000,
    scale: 1.2,
    primaryColor: 0x1e3a8a,
    secondaryColor: 0xcbd5e1,
    accentColor: 0x38bdf8,
    lootTable: [
      { itemId: 'glacial_crystal_shard', chance: 0.6 },
      { itemId: 'frost_shards_ammo', chance: 0.55 },
      { itemId: 'cryo_repeat_arbalest', chance: 0.07 },
      { itemId: 'supreme_mana_potion', chance: 0.36 },
    ],
  },
  citadel_cryo_knight: {
    id: 'citadel_cryo_knight',
    name: 'Citadel Cryo-Knight',
    level: 70,
    zone: 'frozen_citadel_ruins',
    maxHp: 4250,
    xpReward: 3750,
    goldMin: 420,
    goldMax: 760,
    attackMin: 126,
    attackMax: 192,
    attackRange: 2.9,
    attackIntervalMs: 1600,
    moveSpeed: 4.3,
    aggroRadius: 14,
    leashRadius: 32,
    respawnMs: 17000,
    scale: 1.32,
    primaryColor: 0x334155,
    secondaryColor: 0x60a5fa,
    accentColor: 0xe0f2fe,
    lootTable: [
      { itemId: 'glacial_crystal_shard', chance: 0.65 },
      { itemId: 'frostguard_plate_armor', chance: 0.08 },
      { itemId: 'aegis_of_rimepeak', chance: 0.07 },
      { itemId: 'supreme_health_potion', chance: 0.42 },
    ],
  },
  glacial_golem: {
    id: 'glacial_golem',
    name: 'Monolith Ice Golem',
    level: 75,
    zone: 'frozen_citadel_ruins',
    maxHp: 5050,
    xpReward: 4450,
    goldMin: 490,
    goldMax: 880,
    attackMin: 142,
    attackMax: 215,
    attackRange: 3.3,
    attackIntervalMs: 1900,
    moveSpeed: 3.5,
    aggroRadius: 14,
    leashRadius: 30,
    respawnMs: 19000,
    scale: 1.7,
    primaryColor: 0x38bdf8,
    secondaryColor: 0x0f172a,
    accentColor: 0xe0f2fe,
    lootTable: [
      { itemId: 'glacial_crystal_shard', chance: 0.78 },
      { itemId: 'permafrost_greaves', chance: 0.09 },
      { itemId: 'ring_of_permafrost', chance: 0.04 },
      { itemId: 'supreme_health_potion', chance: 0.46 },
    ],
  },
  frost_banshee: {
    id: 'frost_banshee',
    name: 'Boreal Banshee',
    level: 80,
    zone: 'frozen_citadel_ruins',
    inflictsCondition: 'slow',
    maxHp: 5180,
    xpReward: 4800,
    goldMin: 530,
    goldMax: 950,
    attackMin: 152,
    attackMax: 228,
    attackRange: 9.0,
    attackIntervalMs: 1600,
    moveSpeed: 4.5,
    aggroRadius: 15,
    leashRadius: 34,
    respawnMs: 18000,
    scale: 1.28,
    primaryColor: 0x67e8f9,
    secondaryColor: 0x1e1b4b,
    accentColor: 0xf8fafc,
    lootTable: [
      { itemId: 'boreal_sorcerer_vestments', chance: 0.08 },
      { itemId: 'ice_furn_aurora_tapestry', chance: 0.14 },
      { itemId: 'cryomancer_spellwand', chance: 0.12 },
      { itemId: 'supreme_mana_potion', chance: 0.5 },
    ],
  },
  frozen_valkyrie: {
    id: 'frozen_valkyrie',
    name: 'Frozen Shieldmaiden',
    level: 85,
    zone: 'frozen_citadel_ruins',
    maxHp: 5950,
    xpReward: 5580,
    goldMin: 610,
    goldMax: 1080,
    attackMin: 165,
    attackMax: 248,
    attackRange: 3.1,
    attackIntervalMs: 1500,
    moveSpeed: 4.7,
    aggroRadius: 15,
    leashRadius: 34,
    respawnMs: 19000,
    scale: 1.32,
    primaryColor: 0xe2e8f0,
    secondaryColor: 0x2563eb,
    accentColor: 0x38bdf8,
    lootTable: [
      { itemId: 'sovereign_ice_sigil', chance: 0.18 },
      { itemId: 'aegis_of_rimepeak', chance: 0.1 },
      { itemId: 'cryo_repeat_arbalest', chance: 0.09 },
      { itemId: 'supreme_health_potion', chance: 0.52 },
    ],
  },
  citadel_cryo_commander: {
    id: 'citadel_cryo_commander',
    name: 'Cryo-Commander Halvar',
    level: 90,
    zone: 'frozen_citadel_ruins',
    isBoss: true,
    inflictsCondition: 'slow',
    maxHp: 12400,
    xpReward: 10400,
    goldMin: 1250,
    goldMax: 2100,
    attackMin: 195,
    attackMax: 295,
    attackRange: 3.8,
    attackIntervalMs: 1550,
    moveSpeed: 4.4,
    aggroRadius: 16,
    leashRadius: 38,
    respawnMs: 46000,
    scale: 1.76,
    primaryColor: 0x1e40af,
    secondaryColor: 0x94a3b8,
    accentColor: 0x7dd3fc,
    lootTable: [
      { itemId: 'sovereign_ice_sigil', chance: 0.72 },
      { itemId: 'frostguard_plate_armor', chance: 0.24 },
      { itemId: 'cryo_repeat_arbalest', chance: 0.2 },
      { itemId: 'ice_furn_crystal_throne', chance: 0.18 },
      { itemId: 'supreme_health_potion', chance: 0.7 },
    ],
  },

  // 4. Rimepeak Caverns (Lv 90–120 · Underground Floors -1, -2, -3)
  crystalline_serpent: {
    id: 'crystalline_serpent',
    name: 'Crystalline Ice Serpent',
    level: 94,
    zone: 'rimepeak_caverns',
    inflictsCondition: 'slow',
    maxHp: 6600,
    xpReward: 6250,
    goldMin: 680,
    goldMax: 1180,
    attackMin: 185,
    attackMax: 278,
    attackRange: 3.2,
    attackIntervalMs: 1450,
    moveSpeed: 4.8,
    aggroRadius: 14,
    leashRadius: 32,
    respawnMs: 17000,
    scale: 1.38,
    primaryColor: 0x22d3ee,
    secondaryColor: 0x0c4a6e,
    accentColor: 0xe0f2fe,
    lootTable: [
      { itemId: 'glacial_crystal_shard', chance: 0.75 },
      { itemId: 'aurora_stride_boots', chance: 0.1 },
      { itemId: 'supreme_health_potion', chance: 0.5 },
    ],
  },
  rimepeak_crystal_spider: {
    id: 'rimepeak_crystal_spider',
    name: 'Glacier Crystal Spider',
    level: 99,
    zone: 'rimepeak_caverns',
    inflictsCondition: 'slow',
    maxHp: 7150,
    xpReward: 6900,
    goldMin: 740,
    goldMax: 1290,
    attackMin: 198,
    attackMax: 296,
    attackRange: 3.2,
    attackIntervalMs: 1420,
    moveSpeed: 5.0,
    aggroRadius: 14,
    leashRadius: 32,
    respawnMs: 17000,
    scale: 1.44,
    primaryColor: 0x0284c7,
    secondaryColor: 0xbae6fd,
    accentColor: 0xf0f9ff,
    lootTable: [
      { itemId: 'glacial_crystal_shard', chance: 0.8 },
      { itemId: 'ice_furn_glacial_table', chance: 0.14 },
      { itemId: 'ring_of_permafrost', chance: 0.06 },
      { itemId: 'supreme_mana_potion', chance: 0.5 },
    ],
  },
  frost_lich_acolyte: {
    id: 'frost_lich_acolyte',
    name: 'Rimepeak Frost Lich',
    level: 105,
    zone: 'rimepeak_caverns',
    inflictsCondition: 'slow',
    maxHp: 8050,
    xpReward: 7850,
    goldMin: 820,
    goldMax: 1450,
    attackMin: 215,
    attackMax: 325,
    attackRange: 9.4,
    attackIntervalMs: 1650,
    moveSpeed: 4.1,
    aggroRadius: 15,
    leashRadius: 34,
    respawnMs: 19000,
    scale: 1.36,
    primaryColor: 0x1e1b4b,
    secondaryColor: 0x38bdf8,
    accentColor: 0x67e8f9,
    lootTable: [
      { itemId: 'sovereign_ice_sigil', chance: 0.25 },
      { itemId: 'elder_rime_staff', chance: 0.05 },
      { itemId: 'boreal_sorcerer_vestments', chance: 0.12 },
      { itemId: 'supreme_mana_potion', chance: 0.58 },
    ],
  },
  abyssal_glacier_drake: {
    id: 'abyssal_glacier_drake',
    name: 'Rimepeak Frost Drake',
    level: 110,
    zone: 'rimepeak_caverns',
    maxHp: 9100,
    xpReward: 8950,
    goldMin: 940,
    goldMax: 1680,
    attackMin: 232,
    attackMax: 350,
    attackRange: 6.4,
    attackIntervalMs: 1700,
    moveSpeed: 4.4,
    aggroRadius: 15,
    leashRadius: 36,
    respawnMs: 21000,
    scale: 1.72,
    primaryColor: 0x0ea5e9,
    secondaryColor: 0x1e293b,
    accentColor: 0xe0f2fe,
    lootTable: [
      { itemId: 'sovereign_ice_sigil', chance: 0.3 },
      { itemId: 'sovereign_starfrost_bow', chance: 0.04 },
      { itemId: 'frostguard_plate_armor', chance: 0.12 },
      { itemId: 'supreme_health_potion', chance: 0.62 },
    ],
  },
  permafrost_colossus: {
    id: 'permafrost_colossus',
    name: 'Permafrost Colossus',
    level: 115,
    zone: 'rimepeak_caverns',
    maxHp: 10500,
    xpReward: 10100,
    goldMin: 1060,
    goldMax: 1860,
    attackMin: 248,
    attackMax: 376,
    attackRange: 3.6,
    attackIntervalMs: 1950,
    moveSpeed: 3.6,
    aggroRadius: 14,
    leashRadius: 34,
    respawnMs: 22000,
    scale: 1.88,
    primaryColor: 0x1d4ed8,
    secondaryColor: 0xe2e8f0,
    accentColor: 0x38bdf8,
    lootTable: [
      { itemId: 'sovereign_ice_sigil', chance: 0.36 },
      { itemId: 'sovereign_permafrost_greatsword', chance: 0.04 },
      { itemId: 'aegis_of_rimepeak', chance: 0.14 },
      { itemId: 'supreme_health_potion', chance: 0.65 },
    ],
  },
  rimepeak_elder_wyrm: {
    id: 'rimepeak_elder_wyrm',
    name: 'Rimepeak Elder Wyrm',
    level: 120,
    zone: 'rimepeak_caverns',
    isBoss: true,
    inflictsCondition: 'slow',
    maxHp: 22500,
    xpReward: 19200,
    goldMin: 2200,
    goldMax: 3800,
    attackMin: 285,
    attackMax: 425,
    attackRange: 7.4,
    attackIntervalMs: 1700,
    moveSpeed: 4.5,
    aggroRadius: 17,
    leashRadius: 40,
    respawnMs: 52000,
    scale: 2.1,
    primaryColor: 0x0284c7,
    secondaryColor: 0xf8fafc,
    accentColor: 0x67e8f9,
    lootTable: [
      { itemId: 'sovereign_ice_sigil', chance: 0.85 },
      { itemId: 'elder_rime_staff', chance: 0.2 },
      { itemId: 'sovereign_starfrost_bow', chance: 0.16 },
      { itemId: 'ring_of_permafrost', chance: 0.18 },
      { itemId: 'ice_furn_crystal_throne', chance: 0.25 },
      { itemId: 'supreme_health_potion', chance: 0.78 },
    ],
  },

  // 5. Frost Sovereign's Sanctum (Lv 120–150 · Raid / Boss Zone)
  sanctum_frost_templar: {
    id: 'sanctum_frost_templar',
    name: 'Sanctum Frost Templar',
    level: 124,
    zone: 'frost_sanctum',
    maxHp: 12100,
    xpReward: 11500,
    goldMin: 1220,
    goldMax: 2150,
    attackMin: 270,
    attackMax: 408,
    attackRange: 3.1,
    attackIntervalMs: 1550,
    moveSpeed: 4.5,
    aggroRadius: 15,
    leashRadius: 36,
    respawnMs: 19000,
    scale: 1.4,
    primaryColor: 0x1e3a8a,
    secondaryColor: 0xf1f5f9,
    accentColor: 0x38bdf8,
    lootTable: [
      { itemId: 'sovereign_ice_sigil', chance: 0.42 },
      { itemId: 'sovereign_permafrost_greatsword', chance: 0.05 },
      { itemId: 'frostguard_plate_armor', chance: 0.14 },
      { itemId: 'supreme_health_potion', chance: 0.65 },
    ],
  },
  sanctum_cryo_arcanist: {
    id: 'sanctum_cryo_arcanist',
    name: 'Sanctum Cryo-Arcanist',
    level: 130,
    zone: 'frost_sanctum',
    inflictsCondition: 'slow',
    maxHp: 12800,
    xpReward: 12800,
    goldMin: 1340,
    goldMax: 2350,
    attackMin: 288,
    attackMax: 432,
    attackRange: 9.8,
    attackIntervalMs: 1600,
    moveSpeed: 4.3,
    aggroRadius: 16,
    leashRadius: 36,
    respawnMs: 19000,
    scale: 1.38,
    primaryColor: 0x0ea5e9,
    secondaryColor: 0x312e81,
    accentColor: 0xe0f2fe,
    lootTable: [
      { itemId: 'sovereign_ice_sigil', chance: 0.48 },
      { itemId: 'sovereign_aurora_scepter', chance: 0.05 },
      { itemId: 'ice_furn_aurora_tapestry', chance: 0.22 },
      { itemId: 'supreme_mana_potion', chance: 0.68 },
    ],
  },
  boreal_behemoth: {
    id: 'boreal_behemoth',
    name: 'Boreal Ice Behemoth',
    level: 136,
    zone: 'frost_sanctum',
    maxHp: 15400,
    xpReward: 14800,
    goldMin: 1520,
    goldMax: 2680,
    attackMin: 315,
    attackMax: 468,
    attackRange: 3.7,
    attackIntervalMs: 1850,
    moveSpeed: 4.0,
    aggroRadius: 16,
    leashRadius: 38,
    respawnMs: 22000,
    scale: 1.96,
    primaryColor: 0x334155,
    secondaryColor: 0x7dd3fc,
    accentColor: 0xf8fafc,
    lootTable: [
      { itemId: 'sovereign_ice_sigil', chance: 0.56 },
      { itemId: 'glacier_carver_axe', chance: 0.14 },
      { itemId: 'permafrost_greaves', chance: 0.15 },
      { itemId: 'supreme_health_potion', chance: 0.7 },
    ],
  },
  glacial_valkyr_champion: {
    id: 'glacial_valkyr_champion',
    name: 'Glacial Sovereign Valkyr',
    level: 142,
    zone: 'frost_sanctum',
    maxHp: 17200,
    xpReward: 16800,
    goldMin: 1680,
    goldMax: 2950,
    attackMin: 336,
    attackMax: 498,
    attackRange: 3.4,
    attackIntervalMs: 1480,
    moveSpeed: 4.9,
    aggroRadius: 16,
    leashRadius: 38,
    respawnMs: 22000,
    scale: 1.48,
    primaryColor: 0xf8fafc,
    secondaryColor: 0x1d4ed8,
    accentColor: 0x67e8f9,
    lootTable: [
      { itemId: 'sovereign_ice_sigil', chance: 0.62 },
      { itemId: 'sovereign_starfrost_bow', chance: 0.08 },
      { itemId: 'ring_of_permafrost', chance: 0.12 },
      { itemId: 'supreme_health_potion', chance: 0.72 },
    ],
  },
  ancient_ice_wyrmling: {
    id: 'ancient_ice_wyrmling',
    name: 'Sanctum Crown Wyrm',
    level: 146,
    zone: 'frost_sanctum',
    maxHp: 18900,
    xpReward: 18900,
    goldMin: 1820,
    goldMax: 3250,
    attackMin: 356,
    attackMax: 528,
    attackRange: 7.2,
    attackIntervalMs: 1650,
    moveSpeed: 4.6,
    aggroRadius: 17,
    leashRadius: 40,
    respawnMs: 24000,
    scale: 1.86,
    primaryColor: 0x22d3ee,
    secondaryColor: 0x1e3a8a,
    accentColor: 0xfef08a,
    lootTable: [
      { itemId: 'sovereign_ice_sigil', chance: 0.7 },
      { itemId: 'elder_rime_staff', chance: 0.09 },
      { itemId: 'sovereign_aurora_scepter', chance: 0.08 },
      { itemId: 'supreme_mana_potion', chance: 0.75 },
    ],
  },
  frost_sovereign: {
    id: 'frost_sovereign',
    name: 'Frost Sovereign Kaelith',
    level: 150,
    zone: 'frost_sanctum',
    isBoss: true,
    inflictsCondition: 'slow',
    maxHp: 39500,
    xpReward: 36000,
    goldMin: 4200,
    goldMax: 7200,
    attackMin: 410,
    attackMax: 610,
    attackRange: 7.8,
    attackIntervalMs: 1550,
    moveSpeed: 4.7,
    aggroRadius: 18,
    leashRadius: 44,
    respawnMs: 65000,
    scale: 2.25,
    primaryColor: 0x0c4a6e,
    secondaryColor: 0xe0f2fe,
    accentColor: 0x38bdf8,
    lootTable: [
      { itemId: 'sovereign_ice_sigil', chance: 0.95 },
      { itemId: 'sovereign_permafrost_greatsword', chance: 0.25 },
      { itemId: 'sovereign_starfrost_bow', chance: 0.25 },
      { itemId: 'sovereign_aurora_scepter', chance: 0.25 },
      { itemId: 'elder_rime_staff', chance: 0.25 },
      { itemId: 'ring_of_permafrost', chance: 0.35 },
      { itemId: 'ice_furn_crystal_throne', chance: 0.4 },
      { itemId: 'supreme_health_potion', chance: 0.85 },
    ],
  },
};

// ── Landmarks, NPCs, Secret Passage, Chests & Signposts ───────────────────────
export const ICE_LANDMARKS: WorldLandmark[] = [
  { id: 'frozen_harbor_pier', name: 'Frozen Harbor Town', shortLabel: 'Frozen Harbor', x: 748, z: 1, floor: 0, zone: 'frozen_harbor', category: 'harbor', levelHint: 'Safe · Premium Ice Hub' },
  { id: 'frozen_harbor_temple', name: 'Temple of the Aurora', shortLabel: 'Aurora Temple', x: 735, z: -27, floor: 0, zone: 'frozen_harbor', category: 'temple', levelHint: 'Safe · Respawn & Quests' },
  { id: 'frozen_harbor_housing', name: 'Frozen Harbor Housing', shortLabel: 'Ice Houses', x: 780, z: 16, floor: 0, zone: 'frozen_harbor', category: 'guild', levelHint: 'Safe · Player Houses' },
  { id: 'glacial_ridge_hunt', name: 'Glacial Ridge', shortLabel: 'Glacial Ridge', x: 780, z: -76, floor: 0, zone: 'glacial_ridge', category: 'cave', levelHint: 'Hunt · Lv.8–30' },
  { id: 'frostwood_forest_hunt', name: 'Frostwood Forest', shortLabel: 'Frostwood', x: 836, z: 68, floor: 0, zone: 'frostwood_forest', category: 'fort', levelHint: 'Hunt · Lv.30–60' },
  { id: 'frozen_citadel_ruins', name: 'Frozen Citadel Ruins', shortLabel: 'Ice Citadel', x: 920, z: -64, floor: 0, zone: 'frozen_citadel_ruins', category: 'fort', levelHint: 'Hunt · Lv.60–90' },
  { id: 'rimepeak_caverns_entry', name: 'Rimepeak Caverns', shortLabel: 'Rimepeak', x: 904, z: 42, floor: -2, zone: 'rimepeak_caverns', category: 'cave', levelHint: 'Floors -1..-3 · Lv.90–120' },
  { id: 'frost_sanctum_throne', name: "Frost Sovereign's Sanctum", shortLabel: 'Frost Sanctum', x: 944, z: 36, floor: 0, zone: 'frost_sanctum', category: 'boss', levelHint: 'Raid Lv.120–150 · Boss' },
];

export const ICE_NPCS: WorldNpcMarker[] = [
  { id: 'npc-captain-frozen', name: 'Captain Sigurd', role: 'Ship Captain', x: 719, z: 1, floor: 0 },
  { id: 'npc-frozen-quest', name: 'High Priestess Astrida', role: 'Aurora Quests', x: 735, z: -27, floor: 0 },
  { id: 'npc-frozen-merchant', name: 'Merchant Haldor', role: 'Ice Outfitter', x: 735, z: 29, floor: 0 },
  { id: 'npc-frozen-innkeeper', name: 'Innkeeper Freya', role: 'Glacier Inn', x: 763, z: -27, floor: 0 },
  { id: 'npc-frozen-banker', name: 'Treasurer Soren', role: 'Frostbank', x: 761, z: 29, floor: 0 },
  { id: 'npc-frozen-depot', name: 'Vaultkeeper Astrid', role: 'Harbor Vault', x: 767, z: 29, floor: 0 },
  { id: 'npc-frozen-trainer', name: 'Vanguard Sven', role: 'Boreal Trainer', x: 759, z: 11, floor: 0 },
  { id: 'npc-dummy-frozen', name: 'Frostguard Dummy', role: 'Practice Dummy', x: 763, z: 11, floor: 0 },
];

export const ICE_SECRET_PASSAGES: WorldSecretPassage[] = [
  {
    id: 'secret_rimepeak_crystal',
    name: 'Resonant Crystal Ice Wall',
    tx: 471,
    tz: -23,
    x: 943,
    z: -45,
    floor: -1,
    hint: 'Blue aurora resonance hums behind this translucent crystal ice sheet inside Rimepeak Caverns.',
  },
];

export const ICE_TREASURE_CHESTS: WorldTreasureChest[] = [
  {
    id: 'ice_glacial_ridge_chest',
    name: 'Frozen Explorer Chest',
    tx: 370,
    tz: -44,
    x: 741,
    z: -87,
    floor: 0,
    gold: 2800,
    items: [
      { itemId: 'frostbite_knight_blade', qty: 1 },
      { itemId: 'frost_shards_ammo', qty: 30 },
    ],
  },
  {
    id: 'ice_citadel_coffer',
    name: 'Citadel Armorer Coffer',
    tx: 468,
    tz: -38,
    x: 937,
    z: -75,
    floor: 0,
    gold: 7200,
    items: [
      { itemId: 'glacial_crown_helm', qty: 1 },
      { itemId: 'ice_furn_glacial_table', qty: 1 },
    ],
  },
  {
    id: 'ice_rimepeak_secret_chest',
    name: 'Rimepeak Crystal Vault',
    tx: 474,
    tz: -23,
    x: 949,
    z: -45,
    floor: -1,
    gold: 12000,
    items: [
      { itemId: 'frostheart_amulet', qty: 1 },
      { itemId: 'ice_furn_aurora_tapestry', qty: 1 },
      { itemId: 'supreme_mana_potion', qty: 6 },
    ],
  },
  {
    id: 'ice_sovereign_chest',
    name: "Frost Sovereign's Hoard",
    tx: 476,
    tz: 22,
    x: 953,
    z: 45,
    floor: 0,
    gold: 24000,
    items: [
      { itemId: 'ring_of_permafrost', qty: 1 },
      { itemId: 'ice_furn_crystal_throne', qty: 1 },
    ],
  },
];

export const ICE_SIGNPOSTS: WorldSignpost[] = [
  {
    id: 'sign_frozen_harbor',
    tx: 365,
    tz: 0,
    x: 731,
    z: 1,
    floor: 0,
    title: 'Welcome to Frozen Harbor Town',
    body: 'Premium Safe Haven! North leads to Glacial Ridge (Lv 8–30); East & South lead to Frostwood (Lv 30–60), Citadel (Lv 60–90), Rimepeak Caverns (Lv 90–120), and Frost Sanctum (Lv 120–150).',
  },
  {
    id: 'sign_frozen_housing',
    tx: 385,
    tz: 0,
    x: 771,
    z: 1,
    floor: 0,
    title: 'Frozen Harbor Housing Quarter',
    body: 'Five frost-stone homes line this terrace! Purchase a home in the Housing panel and furnish it with boreal hearthstones and crystal thrones.',
  },
  {
    id: 'sign_rimepeak_entry',
    tx: 416,
    tz: 22,
    x: 833,
    z: 45,
    floor: 0,
    title: 'Rimepeak Caverns Descent',
    body: 'Three deep ice crystal floors below (Lv 90–120). Watch for Cryo-Liches and the Rimepeak Elder Wyrm on Floor -3.',
  },
];

// ── 3 Ice Continent Quests ────────────────────────────────────────────────────
export const ICE_QUESTS: QuestDef[] = [
  {
    id: 'frozen_harbor_scouts',
    title: 'Threats on Glacial Ridge',
    minLevel: 8,
    story:
      'High Priestess Astrida warns that Glacial Jarl Skald is uniting the frost packs along the northern ridge just outside Frozen Harbor Town.',
    giverNpcId: 'npc-frozen-quest',
    giver: 'High Priestess Astrida',
    turnInNpcId: 'npc-frozen-quest',
    turnInNpc: 'High Priestess Astrida',
    zone: 'frozen_harbor',
    description:
      'Patrol Glacial Ridge north of Frozen Harbor, cull 6 Snow Stalkers or Wolves, defeat Glacial Jarl Skald, and report to High Priestess Astrida.',
    steps: [
      {
        id: 'ice_q1_ridge',
        type: 'go_to_location',
        title: 'Reach Glacial Ridge',
        instruction: 'Exit Frozen Harbor North Gate into Glacial Ridge.',
        targetX: 760,
        targetZ: -64,
        targetFloor: 0,
        targetLabel: 'Glacial Ridge',
        radius: 14,
        requiredCount: 1,
      },
      {
        id: 'ice_q1_stalkers',
        type: 'kill_monsters',
        title: 'Hunt Glacial Packs',
        instruction: 'Defeat 6 Snow Stalkers or Glacial Timber Wolves on Glacial Ridge.',
        targetX: 780,
        targetZ: -76,
        targetFloor: 0,
        targetLabel: 'Glacial Ridge',
        targetMonsterIds: ['glacial_frost_wolf', 'snow_stalker'],
        requiredCount: 6,
      },
      {
        id: 'ice_q1_jarl',
        type: 'kill_monsters',
        title: 'Topple Glacial Jarl Skald',
        instruction: 'Defeat Glacial Jarl Skald atop the northwest ridge.',
        targetX: 741,
        targetZ: -87,
        targetFloor: 0,
        targetLabel: 'Glacial Jarl Peak',
        targetMonsterIds: ['glacial_jarl'],
        requiredCount: 1,
      },
      {
        id: 'ice_q1_turnin',
        type: 'talk_to_npc',
        title: 'Report to High Priestess Astrida',
        instruction: 'Return to High Priestess Astrida in the Temple of the Aurora.',
        targetX: 735,
        targetZ: -27,
        targetFloor: 0,
        targetLabel: 'High Priestess Astrida',
        targetNpcId: 'npc-frozen-quest',
        requiredCount: 1,
      },
    ],
    targetTemplateId: 'glacial_jarl',
    targetCount: 1,
    rewardXp: 6500,
    rewardGold: 2600,
    rewardItemId: 'frostheart_amulet',
    rewardItemQty: 1,
  },
  {
    id: 'frostwood_citadel_expedition',
    title: 'Into Frostwood & Frozen Citadel',
    minLevel: 35,
    story:
      'Ancient ice legions have awoken inside Frozen Citadel Ruins. Astrida asks seasoned champions to brave Frostwood Forest and break Cryo-Commander Halvar.',
    giverNpcId: 'npc-frozen-quest',
    giver: 'High Priestess Astrida',
    turnInNpcId: 'npc-frozen-quest',
    turnInNpc: 'High Priestess Astrida',
    zone: 'frozen_citadel_ruins',
    description:
      'Defeat 8 Great Rime Yetis in Frostwood, shatter 6 Citadel Cryo-Knights, and strike down Cryo-Commander Halvar.',
    steps: [
      {
        id: 'ice_q2_yetis',
        type: 'kill_monsters',
        title: 'Subdue Great Rime Yetis',
        instruction: 'Hunt 8 Great Rime Yetis prowling Frostwood Forest.',
        targetX: 836,
        targetZ: 68,
        targetFloor: 0,
        targetLabel: 'Frostwood Forest',
        targetMonsterIds: ['rime_yeti'],
        requiredCount: 8,
      },
      {
        id: 'ice_q2_knights',
        type: 'kill_monsters',
        title: 'Break Citadel Cryo-Knights',
        instruction: 'Defeat 6 Citadel Cryo-Knights in Frozen Citadel Ruins.',
        targetX: 912,
        targetZ: -64,
        targetFloor: 0,
        targetLabel: 'Frozen Citadel Ruins',
        targetMonsterIds: ['citadel_cryo_knight'],
        requiredCount: 6,
      },
      {
        id: 'ice_q2_commander',
        type: 'kill_monsters',
        title: 'Slay Cryo-Commander Halvar',
        instruction: 'Defeat Cryo-Commander Halvar in the Citadel keep.',
        targetX: 937,
        targetZ: -75,
        targetFloor: 0,
        targetLabel: 'Citadel Keep',
        targetMonsterIds: ['citadel_cryo_commander'],
        requiredCount: 1,
      },
      {
        id: 'ice_q2_turnin',
        type: 'talk_to_npc',
        title: 'Report to High Priestess Astrida',
        instruction: 'Return to Frozen Harbor Temple for your Citadel reward.',
        targetX: 735,
        targetZ: -27,
        targetFloor: 0,
        targetLabel: 'High Priestess Astrida',
        targetNpcId: 'npc-frozen-quest',
        requiredCount: 1,
      },
    ],
    targetTemplateId: 'citadel_cryo_commander',
    targetCount: 1,
    rewardXp: 58000,
    rewardGold: 15000,
    rewardItemId: 'glacial_crown_helm',
    rewardItemQty: 1,
  },
  {
    id: 'rimepeak_sovereign_hunt',
    title: 'Crown of the Frost Sovereign',
    minLevel: 90,
    story:
      'Deep beneath Rimepeak and atop the eastern glacier sanctum, Frost Sovereign Kaelith marshals eternal winter. Only legends survive the ascent.',
    giverNpcId: 'npc-frozen-quest',
    giver: 'High Priestess Astrida',
    turnInNpcId: 'npc-frozen-quest',
    turnInNpc: 'High Priestess Astrida',
    zone: 'frost_sanctum',
    description:
      'Conquer the Rimepeak Elder Wyrm on Floor -3 of Rimepeak Caverns, storm Frost Sanctum, and defeat Frost Sovereign Kaelith.',
    steps: [
      {
        id: 'ice_q3_wyrm',
        type: 'kill_monsters',
        title: 'Slay Rimepeak Elder Wyrm',
        instruction: 'Descend to Floor -3 of Rimepeak Caverns and defeat Rimepeak Elder Wyrm.',
        targetX: 911,
        targetZ: 45,
        targetFloor: -3,
        targetLabel: 'Rimepeak Floor -3',
        targetMonsterIds: ['rimepeak_elder_wyrm'],
        requiredCount: 1,
      },
      {
        id: 'ice_q3_sanctum',
        type: 'kill_monsters',
        title: 'Defeat Frost Sovereign Kaelith',
        instruction: "Enter Frost Sovereign's Sanctum and slay Frost Sovereign Kaelith.",
        targetX: 951,
        targetZ: 43,
        targetFloor: 0,
        targetLabel: "Frost Sovereign's Sanctum",
        targetMonsterIds: ['frost_sovereign'],
        requiredCount: 1,
      },
      {
        id: 'ice_q3_turnin',
        type: 'talk_to_npc',
        title: 'Return to High Priestess Astrida',
        instruction: 'Claim the Royal Aurora Signet in Frozen Harbor Town.',
        targetX: 735,
        targetZ: -27,
        targetFloor: 0,
        targetLabel: 'High Priestess Astrida',
        targetNpcId: 'npc-frozen-quest',
        requiredCount: 1,
      },
    ],
    targetTemplateId: 'frost_sovereign',
    targetCount: 1,
    rewardXp: 240000,
    rewardGold: 48000,
    rewardItemId: 'ring_of_permafrost',
    rewardItemQty: 1,
  },
];

// ── Grid Builders (Surface + 3-Floor Rimepeak Caverns) ─────────────────────────
export interface IceGridSurfaceContext {
  setTile: (tx: number, tz: number, kind: TileKind, level?: -1 | 0 | 1, landmark?: string) => void;
  fillRect: (x1: number, z1: number, x2: number, z2: number, kind: TileKind, level?: -1 | 0 | 1, landmark?: string) => void;
  carveCorridor: (floor: FloorId, x1: number, z1: number, x2: number, z2: number, kind: TileKind, landmark: string, width?: number, level?: -1 | 0 | 1) => void;
  buildWalledRoom: (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    doorSide: 'north' | 'south' | 'east' | 'west',
    level: -1 | 0 | 1,
    landmark: string,
    floor?: FloorId,
    floorKind?: TileKind
  ) => void;
}

export interface IceGridUndergroundContext {
  setTileOn: (floor: FloorId, tx: number, tz: number, kind: TileKind, level?: -1 | 0 | 1, landmark?: string) => void;
  fillRectOn: (floor: FloorId, x1: number, z1: number, x2: number, z2: number, kind: TileKind, level?: -1 | 0 | 1, landmark?: string) => void;
  carveCorridor: (floor: FloorId, x1: number, z1: number, x2: number, z2: number, kind: TileKind, landmark: string, width?: number, level?: -1 | 0 | 1) => void;
  addStairLink: (opts: {
    id: string;
    upperFloor: FloorId;
    lowerFloor: FloorId;
    tx: number;
    tz: number;
    exitOffsetTx?: number;
    exitOffsetTz?: number;
    label: string;
    caveNetwork: string;
  }) => void;
}

export function applyIceContinentSurface(ctx: IceGridSurfaceContext): void {
  // 1. Seal north desert east extension (tx 341..495, tz -280..-56) + Glacial Sea Strait (tx 341..354)
  ctx.fillRect(341, -280, 495, -56, 'water', 0, 'Boreal Ocean');
  ctx.fillRect(341, -56, 355, 55, 'water', 0, 'Glacial Strait');
  // Small icy sea stacks inside the strait for maritime visual framing
  ctx.fillRect(347, -28, 349, -25, 'basalt', 1, 'Glacial Sea Stack');
  ctx.fillRect(347, 24, 349, 27, 'basalt', 1, 'Glacial Sea Stack');

  // 2. Continent Outer Perimeter & Base Snowground (tx 356..493, tz -54..52)
  ctx.fillRect(356, -55, 495, -54, 'wall', 1, 'Northern Ice Cliffs');
  ctx.fillRect(356, 53, 495, 55, 'wall', 1, 'Southern Ice Cliffs');
  ctx.fillRect(493, -55, 495, 55, 'wall', 1, 'Eastern Boreal Escarpment');
  // Coastline basalt rim along western snow edges outside harbor
  ctx.fillRect(355, -53, 356, -23, 'wall', 1, 'Glacial Coast Cliff');
  ctx.fillRect(355, 23, 356, 52, 'wall', 1, 'Glacial Coast Cliff');

  // Snow plains base (`grass` rendered with crisp Arctic frost-snow materials for tx >= 355)
  ctx.fillRect(357, -53, 492, 52, 'grass', 0, 'Boreal Snowfield');

  // ── A. FROZEN HARBOR TOWN (Safe Hub: tx 356..394, tz -22..22) ──
  ctx.fillRect(354, -3, 361, 3, 'floor_wood', 0, 'Frozen Harbor Pier');
  ctx.fillRect(362, -22, 394, 22, 'cobble', 0, 'Frozen Harbor Town');

  // Harbor perimeter stone walls with wide North, South, East, and Pier gates
  for (let tx = 362; tx <= 394; tx++) {
    const northSouthGate = tx >= 373 && tx <= 376;
    if (!northSouthGate) {
      ctx.setTile(tx, -22, 'wall', 0, 'Frozen Harbor Wall');
      ctx.setTile(tx, 22, 'wall', 0, 'Frozen Harbor Wall');
    }
  }
  for (let tz = -22; tz <= 22; tz++) {
    const westPierGate = tz >= -3 && tz <= 3;
    const eastRoadGate = tz >= -2 && tz <= 2;
    if (!westPierGate) ctx.setTile(362, tz, 'wall', 0, 'Frozen Harbor Wall');
    if (!eastRoadGate) ctx.setTile(394, tz, 'wall', 0, 'Frozen Harbor Wall');
  }
  // Bastion corner towers
  ctx.fillRect(362, -22, 363, -21, 'wall', 1, 'Harbor Watchtower');
  ctx.fillRect(393, -22, 394, -21, 'wall', 1, 'Harbor Watchtower');
  ctx.fillRect(362, 21, 363, 22, 'wall', 1, 'Harbor Watchtower');
  ctx.fillRect(393, 21, 394, 22, 'wall', 1, 'Harbor Watchtower');

  // Central Plaza fountain & cardinal avenues
  ctx.fillRect(362, -2, 395, 2, 'cobble', 0, 'Frozen Harbor Avenue');
  ctx.fillRect(373, -23, 376, 23, 'cobble', 0, 'Aurora Boulevard');
  ctx.fillRect(374, -1, 375, 0, 'water', 0, 'Aurora Mirror Fountain');

  // Safe Town Buildings (Temple, Ice Shop, Glacier Inn, Frostbank & Vault)
  ctx.buildWalledRoom(364, -18, 371, -11, 'south', 1, 'Temple of the Aurora', 0, 'cobble');
  ctx.setTile(367, -10, 'stairs', 0, 'Temple of the Aurora');
  ctx.setTile(368, -10, 'stairs', 0, 'Temple of the Aurora');

  ctx.buildWalledRoom(364, 11, 371, 18, 'north', 0, 'Boreal Supply Shop', 0, 'floor_wood');
  ctx.buildWalledRoom(378, -18, 384, -11, 'south', 0, 'Glacier Inn', 0, 'floor_wood');
  ctx.buildWalledRoom(378, 11, 384, 18, 'north', 0, 'Frostbank & Vault', 0, 'floor_wood');

  // 5 Purchasable Player Houses in Frozen Harbor Housing District (walkable doorways & interiors!)
  ctx.buildWalledRoom(387, -19, 392, -13, 'west', 0, 'Glacier Cottage', 0, 'floor_wood');
  ctx.buildWalledRoom(387, -11, 392, -4, 'west', 0, 'Frostpine Lodge', 0, 'floor_wood');
  ctx.buildWalledRoom(387, 4, 392, 11, 'west', 0, 'Boreal Manor', 0, 'floor_wood');
  ctx.buildWalledRoom(387, 13, 392, 20, 'west', 0, 'Aurora Terrace Villa', 0, 'floor_wood');
  ctx.buildWalledRoom(364, -9, 371, -4, 'east', 0, 'Sovereign Spire Hall', 0, 'floor_wood');

  // ── B. GLACIAL RIDGE (Lv 8–30: tx 357..425, tz -53..-23) ──
  ctx.carveCorridor(0, 374, -22, 374, -42, 'cobble', 'Glacial Ridge Trail', 3, 0);
  ctx.carveCorridor(0, 374, -42, 420, -42, 'cobble', 'Northern Glacier Road', 3, 0);
  // Frozen Ice Pond & Jarl Boss Terrace
  ctx.fillRect(386, -38, 396, -31, 'water', -1, 'Frozen Mirror Pond');
  ctx.fillRect(366, -48, 376, -40, 'cobble', 0, 'Glacial Jarl Terrace');
  // Scenic Frost Pines & Ice Crags (never blocking trails)
  const ridgeRocks: [number, number, number, number][] = [
    [360, -48, 363, -45],
    [380, -49, 383, -46],
    [404, -36, 408, -32],
    [414, -49, 418, -45],
  ];
  for (const [x1, z1, x2, z2] of ridgeRocks) {
    ctx.fillRect(x1, z1, x2, z2, 'wall', 1, 'Glacial Crag');
  }
  const icePines: [number, number][] = [
    [362, -32], [364, -28], [382, -28], [399, -28], [412, -30], [420, -35],
    [360, 28], [365, 36], [370, 44], [386, 38], [398, 28], [404, 14], [408, -12],
    [422, 36], [430, 12], [432, -14], [438, 40], [428, -28],
  ];
  for (const [px, pz] of icePines) {
    ctx.setTile(px, pz, 'tree', 0, 'Frost Pine');
  }

  // ── C. FROSTWOOD FOREST (Lv 30–60: tx 395..445, tz -22..52 & south edge) ──
  ctx.carveCorridor(0, 374, 22, 374, 36, 'dirt', 'South Frostwood Trail', 3, 0);
  ctx.carveCorridor(0, 374, 36, 434, 36, 'dirt', 'Frostwood Timber Road', 3, 0);
  ctx.carveCorridor(0, 395, 0, 446, 0, 'cobble', 'Boreal Highroad', 3, 0);
  ctx.carveCorridor(0, 416, -42, 416, 36, 'dirt', 'Frostwood North-South Spur', 3, 0);
  // Frozen Stream cutting through Frostwood with wide wooden bridge crossings
  ctx.fillRect(425, -20, 427, 48, 'water', 0, 'Frozen Frostwood Creek');
  ctx.fillRect(425, -2, 427, 2, 'floor_wood', 0, 'Boreal Highroad Bridge');
  ctx.fillRect(425, 34, 427, 38, 'floor_wood', 0, 'South Frostwood Bridge');
  // Cave Entrance Apron for Rimepeak Caverns (tx 418, tz 22)
  ctx.fillRect(415, 20, 421, 25, 'basalt', 0, 'Rimepeak Cave Mouth');

  // ── D. FROZEN CITADEL RUINS (Lv 60–90: tx 426..491, tz -53..-7) ──
  ctx.carveCorridor(0, 420, -42, 456, -42, 'cobble', 'Citadel Approach Causeway', 3, 0);
  ctx.carveCorridor(0, 432, -2, 432, -30, 'cobble', 'Citadel South Ramp', 3, 0);
  // Shattered Fortress Curtain Wall & Courtyard
  ctx.fillRect(444, -46, 484, -18, 'cobble', 0, 'Frozen Citadel Ruins');
  for (let tx = 444; tx <= 484; tx++) {
    if (tx < 458 || tx > 463) {
      ctx.setTile(tx, -46, 'wall', 0, 'Citadel Curtain Wall');
      ctx.setTile(tx, -18, 'wall', 0, 'Citadel Curtain Wall');
    }
  }
  for (let tz = -46; tz <= -18; tz++) {
    if (tz < -35 || tz > -30) {
      ctx.setTile(444, tz, 'wall', 0, 'Citadel Curtain Wall');
      ctx.setTile(484, tz, 'wall', 0, 'Citadel Curtain Wall');
    }
  }
  // Open approach into West Citadel Gate + South Gate
  ctx.carveCorridor(0, 416, -33, 446, -33, 'cobble', 'Citadel West Gatehouse', 3, 0);
  ctx.carveCorridor(0, 460, -18, 460, -4, 'cobble', 'Citadel South Causeway', 3, 0);
  // Citadel Pillars & Raised Commander Dais
  ctx.fillRect(452, -39, 454, -37, 'wall', 1, 'Frozen Pillar');
  ctx.fillRect(452, -27, 454, -25, 'wall', 1, 'Frozen Pillar');
  ctx.fillRect(468, -42, 478, -32, 'basalt', 1, "Halvar's Citadel Dais");
  ctx.setTile(467, -38, 'stairs', 0, "Halvar's Citadel Dais");
  ctx.setTile(467, -37, 'stairs', 0, "Halvar's Citadel Dais");
  // Rimepeak Caverns North Entrance Apron (tx 462, tz -26)
  ctx.fillRect(460, -28, 464, -24, 'basalt', 0, 'Citadel Descent Shaft');

  // ── E. FROST SOVEREIGN'S SANCTUM (Lv 120–150: tx 446..491, tz -6..51) ──
  ctx.fillRect(446, -4, 490, 50, 'basalt', 0, "Frost Sovereign's Sanctum");
  // Moat framing the Imperial Keep with wide Grand Ice Bridge from Boreal Highroad
  ctx.fillRect(446, -4, 448, 50, 'water', -1, 'Frozen Sanctum Moat');
  ctx.fillRect(446, -2, 449, 2, 'cobble', 0, 'Grand Sovereign Bridge');
  ctx.fillRect(446, 28, 449, 32, 'cobble', 0, 'Southern Sanctum Bridge');
  // Sanctum Courtyard & Raised Sovereign Throne Dais (x 950, z 44)
  ctx.fillRect(456, 4, 486, 46, 'cobble', 0, 'Sovereign Sanctum Courtyard');
  ctx.fillRect(470, 16, 482, 28, 'cobble', 1, 'Frost Sovereign Throne');
  ctx.setTile(469, 21, 'stairs', 0, 'Frost Sovereign Throne');
  ctx.setTile(469, 22, 'stairs', 0, 'Frost Sovereign Throne');
  ctx.setTile(469, 23, 'stairs', 0, 'Frost Sovereign Throne');
  // Corner Obsidian-Ice Bastion Pillars
  ctx.fillRect(460, 10, 462, 12, 'wall', 1, 'Sanctum Ice Monolith');
  ctx.fillRect(460, 34, 462, 36, 'wall', 1, 'Sanctum Ice Monolith');
}

export function applyIceContinentUnderground(ctx: IceGridUndergroundContext): void {
  const net = 'Rimepeak Caverns';

  // Floor -1: Upper Crystal Drift (tx 416..478, tz -28..42)
  ctx.fillRectOn(-1, 416, 16, 456, 40, 'cobble', 0, `${net} South Drift`);
  ctx.fillRectOn(-1, 446, -28, 468, 22, 'cobble', 0, `${net} Citadel Tunnel`);
  ctx.fillRectOn(-1, 428, 24, 434, 30, 'wall', 0, 'Glacial Ice Pillar');
  // Secret Resonant Crystal Vault behind secret wall at (471, -23)
  ctx.fillRectOn(-1, 469, -26, 470, -20, 'cobble', 0, `${net} Ante-Chamber`);
  ctx.fillRectOn(-1, 471, -27, 471, -19, 'wall', 0, 'Crystal Vault Wall');
  ctx.fillRectOn(-1, 472, -26, 477, -20, 'basalt', 0, 'Rimepeak Crystal Vault');
  ctx.setTileOn(-1, 471, -23, 'wall', 0, 'Resonant Crystal Ice Wall');

  // Surface <-> Floor -1 Stair Portals (Frostwood & Frozen Citadel entrances)
  ctx.addStairLink({
    id: 'rimepeak_frostwood_down',
    upperFloor: 0,
    lowerFloor: -1,
    tx: 418,
    tz: 22,
    exitOffsetTx: 1,
    exitOffsetTz: 0,
    label: 'Rimepeak Caverns Entry (Frostwood)',
    caveNetwork: net,
  });
  ctx.addStairLink({
    id: 'rimepeak_citadel_down',
    upperFloor: 0,
    lowerFloor: -1,
    tx: 462,
    tz: -26,
    exitOffsetTx: 0,
    exitOffsetTz: 1,
    label: 'Rimepeak Caverns Entry (Citadel)',
    caveNetwork: net,
  });

  // Floor -2: Glacial Chasm & Frozen Underground Lake (tx 418..474, tz -16..42)
  ctx.fillRectOn(-2, 420, -14, 472, 40, 'basalt', 0, 'Rimepeak Crystal Abyss');
  ctx.fillRectOn(-2, 436, 12, 444, 24, 'water', -1, 'Subterranean Glacial Lake');
  ctx.fillRectOn(-2, 436, 17, 444, 19, 'floor_wood', 0, 'Crystal Ice Bridge');
  ctx.fillRectOn(-2, 426, -6, 431, -1, 'wall', 0, 'Glacier Monolith');
  ctx.fillRectOn(-2, 456, 26, 461, 31, 'wall', 0, 'Glacier Monolith');

  ctx.addStairLink({
    id: 'rimepeak_f1_f2',
    upperFloor: -1,
    lowerFloor: -2,
    tx: 448,
    tz: 8,
    exitOffsetTx: 1,
    exitOffsetTz: 0,
    label: 'Glacial Chasm Descent',
    caveNetwork: net,
  });

  // Floor -3: Elder Wyrm Sanctum & Sovereign Undercrypt (tx 422..478, tz -10..42)
  ctx.fillRectOn(-3, 422, -8, 476, 40, 'basalt', 0, 'Rimepeak Wyrm Lair');
  ctx.fillRectOn(-3, 448, 16, 462, 30, 'cobble', 1, 'Elder Wyrm Dais');
  ctx.setTileOn(-3, 447, 22, 'stairs', 0, 'Elder Wyrm Dais');
  ctx.fillRectOn(-3, 430, 4, 434, 8, 'wall', 0, 'Crystal Ice Pillar');

  ctx.addStairLink({
    id: 'rimepeak_f2_f3',
    upperFloor: -2,
    lowerFloor: -3,
    tx: 432,
    tz: 34,
    exitOffsetTx: 1,
    exitOffsetTz: 0,
    label: 'Elder Wyrm Abyss Descent',
    caveNetwork: net,
  });
}

// ── Curated Ice Continent Spawns across All 5 Hunting Sub-zones & F-1..-3 ────
export interface IceContinentSpawnDef {
  templateId: string;
  x: number;
  z: number;
  floor: FloorId;
}

interface IcePack {
  cx: number;
  cz: number;
  floor: FloorId;
  radius: number;
  members: string[];
}

const ICE_PACKS: IcePack[] = [
  // 1. Glacial Ridge (Lv 8–30)
  { cx: 748, cz: -56, floor: 0, radius: 9, members: ['snow_hare_fiend', 'snow_hare_fiend', 'glacial_frost_wolf'] },
  { cx: 774, cz: -64, floor: 0, radius: 10, members: ['glacial_frost_wolf', 'glacial_frost_wolf', 'snow_stalker'] },
  { cx: 798, cz: -72, floor: 0, radius: 10, members: ['snow_stalker', 'snow_stalker', 'rime_kobold_skirmisher'] },
  { cx: 818, cz: -84, floor: 0, radius: 10, members: ['rime_kobold_skirmisher', 'glacial_ice_troll', 'glacial_frost_wolf'] },
  { cx: 758, cz: -88, floor: 0, radius: 9, members: ['glacial_ice_troll', 'snow_stalker', 'glacial_frost_wolf'] },
  { cx: 741, cz: -87, floor: 0, radius: 7, members: ['glacial_jarl', 'snow_stalker', 'rime_kobold_skirmisher'] },

  // 2. Frostwood Forest (Lv 30–60)
  { cx: 812, cz: -14, floor: 0, radius: 9, members: ['frostwood_lynx', 'frostwood_lynx', 'snow_wight_ranger'] },
  { cx: 816, cz: 32, floor: 0, radius: 10, members: ['snow_wight_ranger', 'frostwood_lynx', 'rime_yeti'] },
  { cx: 760, cz: 70, floor: 0, radius: 10, members: ['frostwood_lynx', 'rime_yeti', 'snow_wight_ranger'] },
  { cx: 810, cz: 72, floor: 0, radius: 11, members: ['rime_yeti', 'rime_yeti', 'frozen_treant'] },
  { cx: 856, cz: 72, floor: 0, radius: 10, members: ['frozen_treant', 'polar_mammoth_bull', 'rime_yeti'] },
  { cx: 868, cz: 32, floor: 0, radius: 9, members: ['frostwood_warden', 'frozen_treant', 'polar_mammoth_bull'] },

  // 3. Frozen Citadel Ruins (Lv 60–90)
  { cx: 874, cz: -66, floor: 0, radius: 10, members: ['citadel_ice_archer', 'citadel_ice_archer', 'citadel_cryo_knight'] },
  { cx: 902, cz: -76, floor: 0, radius: 9, members: ['citadel_cryo_knight', 'glacial_golem', 'citadel_ice_archer'] },
  { cx: 910, cz: -48, floor: 0, radius: 9, members: ['frost_banshee', 'frost_banshee', 'citadel_cryo_knight'] },
  { cx: 942, cz: -52, floor: 0, radius: 10, members: ['frozen_valkyrie', 'glacial_golem', 'frost_banshee'] },
  { cx: 946, cz: -76, floor: 0, radius: 8, members: ['citadel_cryo_commander', 'frozen_valkyrie', 'citadel_cryo_knight'] },

  // 4. Rimepeak Caverns (Lv 90–120 · Underground Floors -1, -2, -3)
  { cx: 856, cz: 54, floor: -1, radius: 10, members: ['crystalline_serpent', 'crystalline_serpent', 'rimepeak_crystal_spider'] },
  { cx: 886, cz: 56, floor: -1, radius: 9, members: ['rimepeak_crystal_spider', 'crystalline_serpent', 'frost_lich_acolyte'] },
  { cx: 912, cz: -14, floor: -1, radius: 10, members: ['frost_lich_acolyte', 'rimepeak_crystal_spider', 'abyssal_glacier_drake'] },
  { cx: 866, cz: 10, floor: -2, radius: 10, members: ['frost_lich_acolyte', 'abyssal_glacier_drake', 'crystalline_serpent'] },
  { cx: 912, cz: 12, floor: -2, radius: 10, members: ['abyssal_glacier_drake', 'permafrost_colossus', 'frost_lich_acolyte'] },
  { cx: 914, cz: 56, floor: -2, radius: 9, members: ['permafrost_colossus', 'rimepeak_crystal_spider', 'abyssal_glacier_drake'] },
  { cx: 874, cz: 26, floor: -3, radius: 10, members: ['permafrost_colossus', 'abyssal_glacier_drake', 'frost_lich_acolyte'] },
  { cx: 911, cz: 45, floor: -3, radius: 8, members: ['rimepeak_elder_wyrm', 'permafrost_colossus', 'frost_lich_acolyte'] },

  // 5. Frost Sovereign's Sanctum (Lv 120–150)
  { cx: 922, cz: 20, floor: 0, radius: 10, members: ['sanctum_frost_templar', 'sanctum_frost_templar', 'sanctum_cryo_arcanist'] },
  { cx: 926, cz: 68, floor: 0, radius: 10, members: ['boreal_behemoth', 'sanctum_cryo_arcanist', 'sanctum_frost_templar'] },
  { cx: 954, cz: 76, floor: 0, radius: 10, members: ['glacial_valkyr_champion', 'ancient_ice_wyrmling', 'boreal_behemoth'] },
  { cx: 951, cz: 43, floor: 0, radius: 8, members: ['frost_sovereign', 'glacial_valkyr_champion', 'sanctum_cryo_arcanist'] },
];

export function buildIceContinentSpawns(deps: {
  templates: Record<string, MonsterTemplate>;
  isWalkable: (x: number, z: number, floor: FloorId) => boolean;
  existingSpawns?: readonly { x: number; z: number; floor?: FloorId }[];
}): IceContinentSpawnDef[] {
  const placed: IceContinentSpawnDef[] = [];
  const existing = deps.existingSpawns ?? [];
  const minDistSq = 2.8 * 2.8;

  const isFree = (x: number, z: number, floor: FloorId) => {
    if (!deps.isWalkable(x, z, floor)) return false;
    if (isFrozenHarborSafeZone(x, z, floor)) return false;
    for (const s of placed) {
      if (s.floor !== floor) continue;
      const dx = s.x - x;
      const dz = s.z - z;
      if (dx * dx + dz * dz < minDistSq) return false;
    }
    for (const e of existing) {
      if ((e.floor ?? 0) !== floor) continue;
      const dx = e.x - x;
      const dz = e.z - z;
      if (dx * dx + dz * dz < minDistSq) return false;
    }
    return true;
  };

  for (const pack of ICE_PACKS) {
    let slotIdx = 0;
    for (const templateId of pack.members) {
      if (!deps.templates[templateId]) continue;
      let found: { x: number; z: number } | null = null;
      for (let attempt = 0; attempt < 36 && !found; attempt++) {
        const angle = slotIdx * 2.399963 + attempt * 0.62;
        const r =
          attempt === 0 && slotIdx === 0
            ? 0
            : Math.min(pack.radius, 2.5 + (attempt % 5) * 1.9);
        const cx = Math.round((pack.cx + Math.cos(angle) * r) / 2) * 2 + 1;
        const cz = Math.round((pack.cz + Math.sin(angle) * r) / 2) * 2 + 1;
        if (isFree(cx, cz, pack.floor)) {
          found = { x: cx, z: cz };
        }
      }
      if (found) {
        placed.push({ templateId, x: found.x, z: found.z, floor: pack.floor });
      }
      slotIdx++;
    }
  }
  return placed;
}
