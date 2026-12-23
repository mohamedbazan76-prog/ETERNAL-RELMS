/**
 * THE FORGOTTEN CATHEDRAL — Major Additive Underground Dungeon Update
 *
 * Strictly additive: zero deletions, zero overwrites of existing caves, stairs,
 * secret walls, chests, NPCs, monsters, quests, items, or player saves.
 *
 * Location: Virgin subterranean precinct beneath Darkwood Forest (east of Aetherport)
 *   Tile bounds: tx 174..262, tz -48..50  (world x 348..524, z -96..100)
 *
 * Five Real Playable Underground Floors + Surface Ruined Courtyard:
 *   Floor  0: Ruined Cathedral Courtyard (Darkwood Forest entrance, x=451, z=-21)
 *   Floor -1: Upper Ruins             (Lv. 20–40) — Nave, Cloisters, Baptistry, Chapel of Ash
 *   Floor -2: Forgotten Halls         (Lv. 40–60) — Processional Hall, Bone Crypts, Cistern Lake, Monastery
 *   Floor -3: Corrupted Sanctuary     (Lv. 60–80) — Twin Transepts, High Altar, Choir, Forbidden Vestry
 *   Floor -4: Ancient Catacombs       (Lv. 80–100)— Catacomb Ring, Abyss Lake, Vampire Vaults, 4th Seal
 *   Floor -5: The Sealed Abyss        (Lv. 100+)  — Abyss Sea, Obsidian Causeways, Sealed Gate, Boss Sanctum
 */

import type {
  ItemDef,
  MonsterTemplate,
  QuestDef,
} from './gameData.ts';
import type {
  FloorId,
  TileKind,
  WorldLandmark,
  WorldNpcMarker,
  WorldSecretPassage,
  WorldTreasureChest,
} from './worldGrid.ts';

export const CATHEDRAL_TILE_BOUNDS = {
  minTx: 174,
  maxTx: 262,
  minTz: -48,
  maxTz: 50,
} as const;

export const CATHEDRAL_WORLD_BOUNDS = {
  minX: 348,
  maxX: 526,
  minZ: -96,
  maxZ: 102,
} as const;

export const CATHEDRAL_SURFACE_ENTRY = {
  tx: 225,
  tz: -11,
  x: 451,
  z: -21,
} as const;

export function isInsideForgottenCathedral(
  x: number,
  z: number,
  floor: FloorId
): boolean {
  if (floor <= -4) return true;
  if (floor < 0) {
    return (
      x >= CATHEDRAL_WORLD_BOUNDS.minX &&
      x <= CATHEDRAL_WORLD_BOUNDS.maxX &&
      z >= CATHEDRAL_WORLD_BOUNDS.minZ &&
      z <= CATHEDRAL_WORLD_BOUNDS.maxZ
    );
  }
  // Surface ruined courtyard zone
  return x >= 440 && x <= 466 && z >= -36 && z <= -8;
}

export interface CathedralSealMechanism {
  id: string;
  order: 1 | 2 | 3 | 4;
  floor: FloorId;
  tx: number;
  tz: number;
  x: number;
  z: number;
  name: string;
  clueTitle: string;
  clueText: string;
}

export const CATHEDRAL_SEAL_MECHANISMS: CathedralSealMechanism[] = [
  {
    id: 'cathedral_seal_1',
    order: 1,
    floor: -1,
    tx: 245,
    tz: -22,
    x: 491,
    z: -43,
    name: 'First Seal: Bell of Ash',
    clueTitle: 'Inscription of the First Nave',
    clueText:
      'When the iron bell fell silent, the penitents sealed the first flame inside the eastern Chapel of Ash.',
  },
  {
    id: 'cathedral_seal_2',
    order: 2,
    floor: -2,
    tx: 246,
    tz: 18,
    x: 493,
    z: 37,
    name: 'Second Seal: Ledger of Sighs',
    clueTitle: 'Tattered Scriptorium Folio',
    clueText:
      'Beyond the subterranean cistern lies the Reliquary Scriptorium, where the second oath binds the choir.',
  },
  {
    id: 'cathedral_seal_3',
    order: 3,
    floor: -3,
    tx: 190,
    tz: -30,
    x: 381,
    z: -59,
    name: 'Third Seal: Chalice of Veils',
    clueTitle: 'Shattered Vestry Mosaic',
    clueText:
      'The tainted altar weeps toward the western Forbidden Vestry; strike the iron chalice seal to weaken the abyss.',
  },
  {
    id: 'cathedral_seal_4',
    order: 4,
    floor: -4,
    tx: 250,
    tz: 32,
    x: 501,
    z: 65,
    name: 'Fourth Seal: Key of the Sealed Witness',
    clueTitle: 'Carved Catacomb Epitaph',
    clueText:
      'Beneath the flooded mausoleums sleeps the final seal. With all four lit, the Sealed Abyss Gate yields to the brave.',
  },
];

export const CATHEDRAL_SEAL_GATE_ID = 'secret_cathedral_f5_abyss_gate';

export const CATHEDRAL_SECRET_PASSAGES: WorldSecretPassage[] = [
  {
    id: 'secret_cathedral_f1_confessional',
    name: 'Shattered Confessional Wall',
    tx: 204,
    tz: -22,
    x: 409,
    z: -43,
    floor: -1,
    hint: 'Ash drifts through vertical seams behind the ruined confessional niche.',
  },
  {
    id: 'secret_cathedral_f2_monk_passage',
    name: 'Monastic Choir Masonry',
    tx: 249,
    tz: -10,
    x: 499,
    z: -19,
    floor: -2,
    hint: 'A carved rosary recess sits loose inside the abandoned monastery wall.',
  },
  {
    id: 'secret_cathedral_f3_altar',
    name: 'High Altar Reliquary Seal',
    tx: 220,
    tz: -37,
    x: 441,
    z: -73,
    floor: -3,
    hint: 'Faint crimson light leaks behind the ruined High Altar apse stone.',
  },
  {
    id: 'secret_cathedral_f4_tomb',
    name: 'Sanguine Vault Slab',
    tx: 185,
    tz: 26,
    x: 371,
    z: 53,
    floor: -4,
    hint: 'Cold incense seeps from behind a cracked vampire noble crest slab.',
  },
  {
    id: CATHEDRAL_SEAL_GATE_ID,
    name: 'Sealed Abyss Cathedral Gate',
    tx: 220,
    tz: 14,
    x: 441,
    z: 29,
    floor: -5,
    hint: 'Four ancient cathedral seals across Floors -1 to -4 bind this obsidian gate — or pry its ancient latch to breach the Forbidden Sanctum.',
  },
  // Interactive Seal Switch triggers registered cleanly as secret walls adjacent to each switch chamber
  {
    id: 'cathedral_seal_1',
    name: 'First Seal: Bell of Ash',
    tx: 245,
    tz: -22,
    x: 491,
    z: -43,
    floor: -1,
    hint: 'Seal Switch I of IV — Press the iron chime slab to awaken the Bell of Ash.',
  },
  {
    id: 'cathedral_seal_2',
    name: 'Second Seal: Ledger of Sighs',
    tx: 246,
    tz: 18,
    x: 493,
    z: 37,
    floor: -2,
    hint: 'Seal Switch II of IV — Break the waxen chain binding the Ledger of Sighs.',
  },
  {
    id: 'cathedral_seal_3',
    name: 'Third Seal: Chalice of Veils',
    tx: 190,
    tz: -30,
    x: 381,
    z: -59,
    floor: -3,
    hint: 'Seal Switch III of IV — Turn the cursed altar ring beside the Chalice of Veils.',
  },
  {
    id: 'cathedral_seal_4',
    name: 'Fourth Seal: Key of the Sealed Witness',
    tx: 250,
    tz: 32,
    x: 501,
    z: 65,
    floor: -4,
    hint: 'Seal Switch IV of IV — Ignite the final sigil to unseal the Abyss Cathedral Gate on Floor -5.',
  },
];

export const CATHEDRAL_ITEMS: Record<string, ItemDef> = {
  cathedral_seal_sigil: {
    id: 'cathedral_seal_sigil',
    name: 'Ashen Seal Sigil',
    category: 'loot',
    rarity: 'rare',
    price: 0,
    sellValue: 900,
    weight: 8,
    stackable: true,
    maxStack: 10,
    tradeable: true,
    droppable: true,
    description:
      'Wax-sealed iron medallion recovered from the Forgotten Cathedral. Pulsates faintly near the Sealed Abyss.',
  },
  cathedral_ash_rosary: {
    id: 'cathedral_ash_rosary',
    name: 'Rosary of Quiet Ash',
    category: 'amulet',
    slot: 'amulet',
    defense: 12,
    armor: 6,
    magicBonus: 2,
    minLevel: 35,
    rarity: 'rare',
    price: 0,
    sellValue: 1850,
    weight: 10,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description:
      'Blackened silver prayer beads etched by the lost choir of the Forgotten Cathedral. Loot-only relic.',
  },
  cathedral_stained_blade: {
    id: 'cathedral_stained_blade',
    name: 'Vesper Stained-Blade',
    category: 'weapon',
    subType: 'sword',
    slot: 'weapon',
    weaponSkill: 'sword',
    attack: 62,
    defense: 30,
    magicBonus: 1,
    range: 2.05,
    minLevel: 65,
    allowedVocations: ['knight'],
    rarity: 'epic',
    price: 0,
    sellValue: 4800,
    weight: 54,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description:
      'Cruciform cathedral greatsword inlaid with crimson rose-glass shards. Found only inside the Forgotten Cathedral.',
  },
  cathedral_abyssal_crossbow: {
    id: 'cathedral_abyssal_crossbow',
    name: 'Bell-Tower Arbalest',
    category: 'weapon',
    subType: 'crossbow',
    slot: 'weapon',
    weaponSkill: 'distance',
    usesAmmo: 'bolt',
    attack: 60,
    defense: 18,
    range: 7.4,
    projectileColor: 0xc084fc,
    minLevel: 65,
    allowedVocations: ['paladin'],
    twoHanded: true,
    rarity: 'epic',
    price: 0,
    sellValue: 4700,
    weight: 49,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description:
      'Heavy iron cathedral arbalest strung with bell-wire sinew that launches violet-tipped bolts.',
  },
  cathedral_vesper_staff: {
    id: 'cathedral_vesper_staff',
    name: 'Crook of the Fallen Choir',
    category: 'weapon',
    subType: 'staff',
    slot: 'weapon',
    weaponSkill: 'magic',
    attack: 22,
    defense: 20,
    magicBonus: 5,
    manaBonus: 65,
    element: 'death',
    range: 6.8,
    projectileColor: 0xa855f7,
    minLevel: 65,
    allowedVocations: ['sorcerer', 'druid'],
    rarity: 'epic',
    price: 0,
    sellValue: 4900,
    weight: 44,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description:
      'Twisted obsidian crozier crowned with a shattered stained-glass censer. Amplifies deep arcane rites.',
  },
  cathedral_sanctum_reliquary: {
    id: 'cathedral_sanctum_reliquary',
    name: 'Aegis of the Sealed Witness',
    category: 'shield',
    slot: 'shield',
    defense: 54,
    armor: 14,
    magicBonus: 3,
    healingBonus: 20,
    minLevel: 90,
    rarity: 'legendary',
    price: 0,
    sellValue: 9500,
    weight: 68,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description:
      'Sanctum bastion shield forged from the broken iron doors of the Forbidden Abyss. Drops only from Vespera or the Sanctum Chest.',
  },
};

export const CATHEDRAL_MONSTERS: Record<string, MonsterTemplate> = {
  cathedral_acolyte: {
    id: 'cathedral_acolyte',
    name: 'Ash-Cloaked Acolyte',
    level: 26,
    zone: 'underworld_caves',
    maxHp: 540,
    xpReward: 420,
    goldMin: 48,
    goldMax: 92,
    attackMin: 26,
    attackMax: 46,
    attackRange: 5.4,
    attackIntervalMs: 1750,
    moveSpeed: 3.9,
    aggroRadius: 12,
    packAggroRadius: 8,
    leashRadius: 24,
    respawnMs: 18000,
    scale: 1.0,
    primaryColor: 0x3b3545,
    secondaryColor: 0x9ca3af,
    accentColor: 0xc084fc,
    lootTable: [
      { itemId: 'mana_potion', chance: 0.36 },
      { itemId: 'health_potion', chance: 0.28 },
      { itemId: 'cathedral_seal_sigil', chance: 0.08 },
      { itemId: 'cathedral_ash_rosary', chance: 0.015 },
    ],
  },
  cathedral_bone_guard: {
    id: 'cathedral_bone_guard',
    name: 'Ossuary Halberdier',
    level: 34,
    zone: 'underworld_caves',
    maxHp: 820,
    xpReward: 680,
    goldMin: 72,
    goldMax: 138,
    attackMin: 38,
    attackMax: 64,
    attackRange: 2.5,
    attackIntervalMs: 1680,
    moveSpeed: 4.1,
    aggroRadius: 12,
    packAggroRadius: 9,
    leashRadius: 24,
    respawnMs: 19000,
    scale: 1.12,
    primaryColor: 0xd6d3d1,
    secondaryColor: 0x44403c,
    accentColor: 0xef4444,
    lootTable: [
      { itemId: 'health_potion', chance: 0.42 },
      { itemId: 'cathedral_seal_sigil', chance: 0.09 },
      { itemId: 'knight_sword', chance: 0.028 },
      { itemId: 'cathedral_ash_rosary', chance: 0.018 },
    ],
  },
  cathedral_weeping_spirit: {
    id: 'cathedral_weeping_spirit',
    name: 'Weeping Choir Spirit',
    level: 44,
    zone: 'underworld_caves',
    inflictsCondition: 'slow',
    maxHp: 1120,
    xpReward: 1080,
    goldMin: 110,
    goldMax: 195,
    attackMin: 56,
    attackMax: 92,
    attackRange: 5.2,
    attackIntervalMs: 1640,
    moveSpeed: 4.3,
    aggroRadius: 13,
    packAggroRadius: 9,
    leashRadius: 26,
    respawnMs: 21000,
    scale: 1.08,
    primaryColor: 0xcbd5e1,
    secondaryColor: 0x64748b,
    accentColor: 0x38bdf8,
    lootTable: [
      { itemId: 'mana_potion', chance: 0.44 },
      { itemId: 'cathedral_seal_sigil', chance: 0.11 },
      { itemId: 'cathedral_ash_rosary', chance: 0.025 },
      { itemId: 'cathedral_vesper_staff', chance: 0.008 },
    ],
  },
  cathedral_corrupted_monk: {
    id: 'cathedral_corrupted_monk',
    name: 'Corrupted Flagellant',
    level: 58,
    zone: 'underworld_caves',
    inflictsCondition: 'poison',
    maxHp: 1750,
    xpReward: 1850,
    goldMin: 165,
    goldMax: 290,
    attackMin: 86,
    attackMax: 138,
    attackRange: 2.5,
    attackIntervalMs: 1560,
    moveSpeed: 4.5,
    aggroRadius: 13,
    packAggroRadius: 10,
    leashRadius: 28,
    respawnMs: 22000,
    scale: 1.16,
    primaryColor: 0x451a1a,
    secondaryColor: 0x7f1d1d,
    accentColor: 0xf97316,
    lootTable: [
      { itemId: 'greater_health_potion', chance: 0.4 },
      { itemId: 'cathedral_seal_sigil', chance: 0.13 },
      { itemId: 'cathedral_ash_rosary', chance: 0.032 },
      { itemId: 'cathedral_stained_blade', chance: 0.011 },
    ],
  },
  cathedral_dark_priest: {
    id: 'cathedral_dark_priest',
    name: 'Crimson Bell-Priest',
    level: 68,
    zone: 'underworld_caves',
    inflictsCondition: 'slow',
    maxHp: 2280,
    xpReward: 2650,
    goldMin: 220,
    goldMax: 390,
    attackMin: 112,
    attackMax: 176,
    attackRange: 6.2,
    attackIntervalMs: 1620,
    moveSpeed: 4.2,
    aggroRadius: 14,
    packAggroRadius: 10,
    leashRadius: 28,
    respawnMs: 24000,
    scale: 1.18,
    primaryColor: 0x3b0764,
    secondaryColor: 0x991b1b,
    accentColor: 0xf43f5e,
    lootTable: [
      { itemId: 'greater_mana_potion', chance: 0.44 },
      { itemId: 'cathedral_seal_sigil', chance: 0.15 },
      { itemId: 'cathedral_vesper_staff', chance: 0.016 },
      { itemId: 'cathedral_abyssal_crossbow', chance: 0.014 },
    ],
  },
  cathedral_void_mage: {
    id: 'cathedral_void_mage',
    name: 'Stained-Glass Warlock',
    level: 76,
    zone: 'underworld_caves',
    inflictsCondition: 'slow',
    maxHp: 2740,
    xpReward: 3420,
    goldMin: 280,
    goldMax: 470,
    attackMin: 132,
    attackMax: 204,
    attackRange: 6.6,
    attackIntervalMs: 1600,
    moveSpeed: 4.25,
    aggroRadius: 14,
    packAggroRadius: 11,
    leashRadius: 30,
    respawnMs: 25000,
    scale: 1.2,
    primaryColor: 0x1e1b4b,
    secondaryColor: 0x7e22ce,
    accentColor: 0xe879f9,
    lootTable: [
      { itemId: 'greater_mana_potion', chance: 0.46 },
      { itemId: 'cathedral_seal_sigil', chance: 0.16 },
      { itemId: 'cathedral_vesper_staff', chance: 0.022 },
      { itemId: 'cathedral_stained_blade', chance: 0.015 },
    ],
  },
  cathedral_vampire_noble: {
    id: 'cathedral_vampire_noble',
    name: 'Sanguine Inquisitor',
    level: 88,
    zone: 'underworld_caves',
    inflictsCondition: 'poison',
    maxHp: 3850,
    xpReward: 5100,
    goldMin: 410,
    goldMax: 680,
    attackMin: 168,
    attackMax: 256,
    attackRange: 2.7,
    attackIntervalMs: 1480,
    moveSpeed: 4.85,
    aggroRadius: 15,
    packAggroRadius: 11,
    leashRadius: 32,
    respawnMs: 28000,
    scale: 1.28,
    primaryColor: 0x18181b,
    secondaryColor: 0x881337,
    accentColor: 0xfb7185,
    lootTable: [
      { itemId: 'supreme_health_potion', chance: 0.44 },
      { itemId: 'cathedral_seal_sigil', chance: 0.2 },
      { itemId: 'cathedral_stained_blade', chance: 0.026 },
      { itemId: 'cathedral_abyssal_crossbow', chance: 0.024 },
      { itemId: 'cathedral_sanctum_reliquary', chance: 0.005 },
    ],
  },
  cathedral_bone_colossus: {
    id: 'cathedral_bone_colossus',
    name: 'Reliquary Bone-Warden',
    level: 96,
    zone: 'underworld_caves',
    maxHp: 5600,
    xpReward: 6900,
    goldMin: 560,
    goldMax: 920,
    attackMin: 198,
    attackMax: 298,
    attackRange: 3.1,
    attackIntervalMs: 1620,
    moveSpeed: 4.15,
    aggroRadius: 14,
    packAggroRadius: 10,
    leashRadius: 32,
    respawnMs: 42000,
    scale: 1.48,
    primaryColor: 0xe7e5e4,
    secondaryColor: 0x292524,
    accentColor: 0xa855f7,
    lootTable: [
      { itemId: 'supreme_health_potion', chance: 0.5 },
      { itemId: 'cathedral_seal_sigil', chance: 0.26 },
      { itemId: 'cathedral_stained_blade', chance: 0.032 },
      { itemId: 'cathedral_vesper_staff', chance: 0.028 },
      { itemId: 'cathedral_sanctum_reliquary', chance: 0.007 },
    ],
  },
  cathedral_abyss_knight: {
    id: 'cathedral_abyss_knight',
    name: 'Veiled Cathedral Templar',
    level: 102,
    zone: 'underworld_caves',
    inflictsCondition: 'poison',
    maxHp: 6800,
    xpReward: 8400,
    goldMin: 680,
    goldMax: 1120,
    attackMin: 224,
    attackMax: 338,
    attackRange: 2.9,
    attackIntervalMs: 1520,
    moveSpeed: 4.6,
    aggroRadius: 15,
    packAggroRadius: 11,
    leashRadius: 34,
    respawnMs: 48000,
    scale: 1.38,
    primaryColor: 0x09090b,
    secondaryColor: 0x581c87,
    accentColor: 0xf43f5e,
    lootTable: [
      { itemId: 'supreme_health_potion', chance: 0.52 },
      { itemId: 'supreme_mana_potion', chance: 0.42 },
      { itemId: 'cathedral_abyssal_crossbow', chance: 0.036 },
      { itemId: 'cathedral_stained_blade', chance: 0.036 },
      { itemId: 'cathedral_sanctum_reliquary', chance: 0.009 },
    ],
  },
  cathedral_arch_confessor: {
    id: 'cathedral_arch_confessor',
    name: 'Arch-Confessor Vespera',
    level: 108,
    zone: 'underworld_caves',
    isBoss: true,
    inflictsCondition: 'slow',
    maxHp: 18500,
    xpReward: 24000,
    goldMin: 2400,
    goldMax: 4200,
    attackMin: 285,
    attackMax: 430,
    attackRange: 4.2,
    attackIntervalMs: 1480,
    moveSpeed: 4.75,
    aggroRadius: 16,
    packAggroRadius: 14,
    leashRadius: 38,
    respawnMs: 300000,
    scale: 1.85,
    primaryColor: 0x180a26,
    secondaryColor: 0x991b1b,
    accentColor: 0xf0abfc,
    lootTable: [
      { itemId: 'supreme_health_potion', chance: 0.85 },
      { itemId: 'supreme_mana_potion', chance: 0.85 },
      { itemId: 'cathedral_seal_sigil', chance: 0.9 },
      { itemId: 'cathedral_stained_blade', chance: 0.14 },
      { itemId: 'cathedral_vesper_staff', chance: 0.14 },
      { itemId: 'cathedral_abyssal_crossbow', chance: 0.14 },
      { itemId: 'cathedral_sanctum_reliquary', chance: 0.045 },
    ],
  },
};

export const CATHEDRAL_TREASURE_CHESTS: WorldTreasureChest[] = [
  {
    id: 'cathedral_chest_f1_confessional',
    name: 'Confessional Penitence Coffer',
    tx: 201,
    tz: -22,
    x: 403,
    z: -43,
    floor: -1,
    gold: 2800,
    items: [
      { itemId: 'cathedral_ash_rosary', qty: 1 },
      { itemId: 'health_potion', qty: 6 },
    ],
  },
  {
    id: 'cathedral_chest_f1_baptistry',
    name: 'Sunken Baptistry Reliquary',
    tx: 225,
    tz: 12,
    x: 451,
    z: 25,
    floor: -1,
    gold: 2200,
    items: [
      { itemId: 'cathedral_seal_sigil', qty: 1 },
      { itemId: 'mana_potion', qty: 6 },
    ],
  },
  {
    id: 'cathedral_chest_f2_monk_vault',
    name: 'Abandoned Monastery Strongbox',
    tx: 252,
    tz: -10,
    x: 505,
    z: -19,
    floor: -2,
    gold: 4800,
    items: [
      { itemId: 'cathedral_seal_sigil', qty: 1 },
      { itemId: 'greater_health_potion', qty: 8 },
    ],
  },
  {
    id: 'cathedral_chest_f2_cistern_island',
    name: 'Weeping Cistern Urn',
    tx: 222,
    tz: 2,
    x: 445,
    z: 5,
    floor: -2,
    gold: 5400,
    items: [
      { itemId: 'cathedral_ash_rosary', qty: 1 },
      { itemId: 'greater_mana_potion', qty: 8 },
    ],
  },
  {
    id: 'cathedral_chest_f3_reliquary',
    name: 'High Altar Forbidden Reliquary',
    tx: 220,
    tz: -40,
    x: 441,
    z: -79,
    floor: -3,
    gold: 8500,
    items: [
      { itemId: 'cathedral_vesper_staff', qty: 1 },
      { itemId: 'cathedral_seal_sigil', qty: 2 },
    ],
  },
  {
    id: 'cathedral_chest_f4_vampire_vault',
    name: 'Sanguine Inquisitor Treasury',
    tx: 182,
    tz: 26,
    x: 365,
    z: 53,
    floor: -4,
    gold: 12000,
    items: [
      { itemId: 'cathedral_stained_blade', qty: 1 },
      { itemId: 'cathedral_abyssal_crossbow', qty: 1 },
    ],
  },
  {
    id: 'cathedral_chest_f5_sovereign',
    name: 'Sanctum Chest of the Sealed Witness',
    tx: 220,
    tz: 34,
    x: 441,
    z: 69,
    floor: -5,
    gold: 25000,
    items: [
      { itemId: 'cathedral_sanctum_reliquary', qty: 1 },
      { itemId: 'supreme_health_potion', qty: 12 },
      { itemId: 'supreme_mana_potion', qty: 12 },
    ],
  },
];

export const CATHEDRAL_LANDMARKS: WorldLandmark[] = [
  {
    id: 'cathedral_courtyard_gate',
    name: 'The Forgotten Cathedral',
    shortLabel: 'Cathedral Gate',
    x: 451,
    z: -21,
    floor: 0,
    zone: 'darkwood_forest',
    category: 'graveyard',
    levelHint: 'Dungeon Entry · Lv.20–108',
  },
  {
    id: 'cathedral_f1_upper_ruins',
    name: 'Upper Ruins Nave',
    shortLabel: 'Upper Ruins',
    x: 451,
    z: -15,
    floor: -1,
    zone: 'underworld_caves',
    category: 'graveyard',
    levelHint: 'Floor -1 · Lv.20–40',
  },
  {
    id: 'cathedral_f1_chapel_ash',
    name: 'Chapel of Ash (Seal I)',
    shortLabel: 'Seal I',
    x: 491,
    z: -43,
    floor: -1,
    zone: 'underworld_caves',
    category: 'temple',
    levelHint: 'Floor -1 · Switch I',
  },
  {
    id: 'cathedral_f1_baptistry',
    name: 'Sunken Baptistry',
    shortLabel: 'Baptistry',
    x: 451,
    z: 21,
    floor: -1,
    zone: 'underworld_caves',
    category: 'fountain',
    levelHint: 'Floor -1 · Pool & Vault',
  },
  {
    id: 'cathedral_f2_forgotten_halls',
    name: 'Forgotten Halls',
    shortLabel: 'Forgotten Halls',
    x: 445,
    z: -15,
    floor: -2,
    zone: 'underworld_caves',
    category: 'graveyard',
    levelHint: 'Floor -2 · Lv.40–60',
  },
  {
    id: 'cathedral_f2_cistern_lake',
    name: 'Subterranean Cistern Lake',
    shortLabel: 'Cistern Lake',
    x: 445,
    z: 5,
    floor: -2,
    zone: 'underworld_caves',
    category: 'fountain',
    levelHint: 'Floor -2 · Bridges & Island',
  },
  {
    id: 'cathedral_f2_scriptorium',
    name: 'Reliquary Scriptorium (Seal II)',
    shortLabel: 'Seal II',
    x: 493,
    z: 37,
    floor: -2,
    zone: 'underworld_caves',
    category: 'vault',
    levelHint: 'Floor -2 · Switch II',
  },
  {
    id: 'cathedral_f3_sanctuary',
    name: 'Corrupted Sanctuary',
    shortLabel: 'Sanctuary',
    x: 441,
    z: -21,
    floor: -3,
    zone: 'underworld_caves',
    category: 'temple',
    levelHint: 'Floor -3 · Lv.60–80',
  },
  {
    id: 'cathedral_f3_high_altar',
    name: 'Ruined High Altar',
    shortLabel: 'High Altar',
    x: 441,
    z: -59,
    floor: -3,
    zone: 'underworld_caves',
    category: 'vault',
    levelHint: 'Floor -3 · Secret Apse',
  },
  {
    id: 'cathedral_f3_vestry',
    name: 'Forbidden Vestry (Seal III)',
    shortLabel: 'Seal III',
    x: 381,
    z: -59,
    floor: -3,
    zone: 'underworld_caves',
    category: 'temple',
    levelHint: 'Floor -3 · Switch III',
  },
  {
    id: 'cathedral_f4_catacombs',
    name: 'Ancient Catacombs',
    shortLabel: 'Catacombs',
    x: 441,
    z: -15,
    floor: -4,
    zone: 'underworld_caves',
    category: 'graveyard',
    levelHint: 'Floor -4 · Lv.80–100',
  },
  {
    id: 'cathedral_f4_seal_chamber',
    name: 'Fourth Seal Chamber',
    shortLabel: 'Seal IV',
    x: 501,
    z: 65,
    floor: -4,
    zone: 'underworld_caves',
    category: 'vault',
    levelHint: 'Floor -4 · Switch IV',
  },
  {
    id: 'cathedral_f5_abyss_sea',
    name: 'The Sealed Abyss',
    shortLabel: 'Sealed Abyss',
    x: 441,
    z: 1,
    floor: -5,
    zone: 'underworld_caves',
    category: 'fountain',
    levelHint: 'Floor -5 · Lv.100+',
  },
  {
    id: 'cathedral_f5_boss_sanctum',
    name: 'Sanctum of Arch-Confessor Vespera',
    shortLabel: 'Vespera Boss',
    x: 441,
    z: 59,
    floor: -5,
    zone: 'underworld_caves',
    category: 'boss',
    levelHint: 'Floor -5 · Boss Lv.108',
  },
];

export const CATHEDRAL_NPCS: WorldNpcMarker[] = [
  {
    id: 'npc-cathedral-chronicler',
    name: 'Brother Lucian',
    role: 'Cathedral Quests',
    x: 447,
    z: -25,
    floor: 0,
  },
];

export const CATHEDRAL_QUESTS: QuestDef[] = [
  {
    id: 'cathedral_ashen_inquiry',
    title: 'Echoes of the Forgotten Cathedral',
    minLevel: 25,
    story:
      'Brother Lucian keeps vigil above the shattered Darkwood spire. Something dark rings the sunken bell below the ruins — descend and silence the corrupted acolytes.',
    giverNpcId: 'npc-cathedral-chronicler',
    giver: 'Brother Lucian',
    turnInNpcId: 'npc-cathedral-chronicler',
    turnInNpc: 'Brother Lucian',
    zone: 'underworld_caves',
    description:
      'Enter The Forgotten Cathedral beneath Darkwood Forest, defeat 8 Ash-Cloaked Acolytes and 5 Ossuary Halberdiers, then report back to Brother Lucian.',
    steps: [
      {
        id: 'cat_inq_enter',
        type: 'go_to_location',
        title: 'Descend into Upper Ruins',
        instruction: 'Take the grand crypt stair at the Ruined Cathedral Gate (east of Aetherport) down to Floor -1.',
        targetX: 451,
        targetZ: -15,
        targetFloor: -1,
        targetLabel: 'Upper Ruins Nave (-1)',
        radius: 16,
        requiredCount: 1,
      },
      {
        id: 'cat_inq_acolytes',
        type: 'kill_monsters',
        title: 'Silence Ash-Cloaked Acolytes',
        instruction: 'Defeat 8 Ash-Cloaked Acolytes inside the Upper Ruins.',
        targetX: 451,
        targetZ: -5,
        targetFloor: -1,
        targetLabel: 'Upper Ruins (-1)',
        targetMonsterIds: ['cathedral_acolyte'],
        requiredCount: 8,
      },
      {
        id: 'cat_inq_guards',
        type: 'kill_monsters',
        title: 'Break Ossuary Halberdiers',
        instruction: 'Defeat 5 Ossuary Halberdiers guarding the cloisters.',
        targetX: 477,
        targetZ: -35,
        targetFloor: -1,
        targetLabel: 'Chapel of Ash (-1)',
        targetMonsterIds: ['cathedral_bone_guard'],
        requiredCount: 5,
      },
      {
        id: 'cat_inq_return',
        type: 'talk_to_npc',
        title: 'Report to Brother Lucian',
        instruction: 'Return to Brother Lucian at the surface Ruined Cathedral Gate.',
        targetX: 447,
        targetZ: -25,
        targetFloor: 0,
        targetLabel: 'Brother Lucian',
        targetNpcId: 'npc-cathedral-chronicler',
        requiredCount: 1,
      },
    ],
    targetTemplateId: 'cathedral_acolyte',
    targetCount: 8,
    rewardXp: 14500,
    rewardGold: 4200,
    rewardItemId: 'cathedral_ash_rosary',
    rewardItemQty: 1,
  },
  {
    id: 'cathedral_four_seals',
    title: 'The Four Seals of Vespera',
    minLevel: 75,
    story:
      'Deep beneath the Corrupted Sanctuary, four ancient seals bind the gate to the Sealed Abyss. Awaken them across Floors -1 to -4, breach Floor -5, and strike down Arch-Confessor Vespera.',
    giverNpcId: 'npc-cathedral-chronicler',
    giver: 'Brother Lucian',
    turnInNpcId: 'npc-cathedral-chronicler',
    turnInNpc: 'Brother Lucian',
    zone: 'underworld_caves',
    description:
      'Reach the Forbidden Sanctum on Floor -5 beneath the Forgotten Cathedral, defeat Arch-Confessor Vespera, and bring proof to Brother Lucian.',
    steps: [
      {
        id: 'cat_seal_sanctuary',
        type: 'go_to_location',
        title: 'Breach the Corrupted Sanctuary',
        instruction: 'Fight down to Floor -3 and inspect the Ruined High Altar.',
        targetX: 441,
        targetZ: -55,
        targetFloor: -3,
        targetLabel: 'High Altar (-3)',
        radius: 16,
        requiredCount: 1,
      },
      {
        id: 'cat_seal_abyss',
        type: 'go_to_location',
        title: 'Enter The Sealed Abyss',
        instruction: 'Descend past the Ancient Catacombs (-4) into The Sealed Abyss (-5).',
        targetX: 441,
        targetZ: 1,
        targetFloor: -5,
        targetLabel: 'The Sealed Abyss (-5)',
        radius: 18,
        requiredCount: 1,
      },
      {
        id: 'cat_seal_boss',
        type: 'kill_monsters',
        title: 'Defeat Arch-Confessor Vespera',
        instruction: 'Slay Arch-Confessor Vespera inside the Forbidden Sanctum on Floor -5.',
        targetX: 441,
        targetZ: 59,
        targetFloor: -5,
        targetLabel: 'Vespera Boss (-5)',
        targetMonsterIds: ['cathedral_arch_confessor'],
        requiredCount: 1,
      },
      {
        id: 'cat_seal_return',
        type: 'talk_to_npc',
        title: 'Claim the Witness Reward',
        instruction: 'Return to Brother Lucian above the cathedral courtyard.',
        targetX: 447,
        targetZ: -25,
        targetFloor: 0,
        targetLabel: 'Brother Lucian',
        targetNpcId: 'npc-cathedral-chronicler',
        requiredCount: 1,
      },
    ],
    targetTemplateId: 'cathedral_arch_confessor',
    targetCount: 1,
    rewardXp: 95000,
    rewardGold: 22000,
    rewardItemId: 'cathedral_sanctum_reliquary',
    rewardItemQty: 1,
  },
];

export interface CathedralGridContext {
  setTileOn: (
    floor: FloorId,
    tx: number,
    tz: number,
    kind: TileKind,
    level?: -1 | 0 | 1,
    landmark?: string
  ) => void;
  fillRectOn: (
    floor: FloorId,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    kind: TileKind,
    level?: -1 | 0 | 1,
    landmark?: string
  ) => void;
  carveCorridor: (
    floor: FloorId,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    kind: TileKind,
    landmark: string,
    width?: number,
    level?: -1 | 0 | 1
  ) => void;
  addStairLink: (opts: {
    id: string;
    upperFloor: FloorId;
    lowerFloor: FloorId;
    tx: number;
    tz: number;
    label: string;
    upperKind?: TileKind;
    lowerKind?: TileKind;
  }) => void;
}

function carveDisc(
  ctx: CathedralGridContext,
  floor: FloorId,
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  kind: TileKind,
  landmark: string,
  level: -1 | 0 | 1 = 0
) {
  for (let tx = Math.floor(cx - rx); tx <= Math.ceil(cx + rx); tx++) {
    for (let tz = Math.floor(cz - rz); tz <= Math.ceil(cz + rz); tz++) {
      const dx = (tx - cx) / rx;
      const dz = (tz - cz) / rz;
      if (dx * dx + dz * dz <= 1.0) {
        ctx.setTileOn(floor, tx, tz, kind, level, landmark);
      }
    }
  }
}

function placePillarPairs(
  ctx: CathedralGridContext,
  floor: FloorId,
  xLeft: number,
  xRight: number,
  zStart: number,
  zEnd: number,
  step: number,
  landmark: string
) {
  for (let z = zStart; z <= zEnd; z += step) {
    ctx.setTileOn(floor, xLeft, z, 'wall', 0, landmark);
    ctx.setTileOn(floor, xRight, z, 'wall', 0, landmark);
  }
}

export function applyForgottenCathedral(ctx: CathedralGridContext): void {
  // ── Pre-fill Floors -4 and -5 with solid bedrock walls so nothing floats in void ──
  ctx.fillRectOn(-4, -68, -280, 268, 55, 'wall', 0, 'Deep Bedrock');
  ctx.fillRectOn(-5, -68, -280, 268, 55, 'wall', 0, 'Abyss Bedrock');

  // ═══════════════════════════════════════════════════════════════════════════
  // FLOOR 0 — SURFACE RUINED CATHEDRAL COURTYARD (East of Aetherport)
  // ═══════════════════════════════════════════════════════════════════════════
  ctx.carveCorridor(0, 214, -11, 222, -11, 'cobble', 'Cathedral Approach Road', 3, 0);
  ctx.fillRectOn(0, 220, -17, 231, -5, 'cobble', 0, 'Ruined Cathedral Courtyard');
  // Four shattered corner spire bases (keeps doorway & Brother Lucian tile wide open)
  ctx.fillRectOn(0, 220, -17, 221, -16, 'wall', 0, 'Shattered West Belfry');
  ctx.fillRectOn(0, 230, -17, 231, -16, 'wall', 0, 'Shattered East Belfry');
  ctx.fillRectOn(0, 220, -6, 221, -5, 'wall', 0, 'Broken Cloister Pier');
  ctx.fillRectOn(0, 230, -6, 231, -5, 'wall', 0, 'Broken Cloister Pier');
  // Clear Brother Lucian safe spot
  ctx.setTileOn(0, 223, -13, 'cobble', 0, 'Ruined Cathedral Courtyard');
  // Main descending stair into Upper Ruins (-1)
  ctx.addStairLink({
    id: 'cathedral_entry_0_f1',
    upperFloor: 0,
    lowerFloor: -1,
    tx: 225,
    tz: -11,
    label: 'Forgotten Cathedral Entrance',
    upperKind: 'stairs',
    lowerKind: 'stairs',
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // FLOOR -1 — UPPER RUINS (Lv. 20–40)
  // ═══════════════════════════════════════════════════════════════════════════
  // Grand Ruined Nave
  ctx.fillRectOn(-1, 216, -24, 234, 6, 'cobble', 0, 'Upper Ruins Nave');
  placePillarPairs(ctx, -1, 220, 230, -20, 2, 5, 'Nave Pillar');
  // Landing room around entry stair
  ctx.fillRectOn(-1, 222, -14, 228, -8, 'cobble', 0, 'Upper Ruins Entry Vestibule');

  // West Cloister & Broken Confessional Wing
  ctx.fillRectOn(-1, 205, -26, 215, -4, 'cobble', 0, 'West Ruined Cloister');
  ctx.carveCorridor(-1, 215, -18, 217, -18, 'cobble', 'West Cloister Arch', 3);
  ctx.carveCorridor(-1, 215, -8, 217, -8, 'cobble', 'West Cloister Arch', 3);
  // Secret Confessional Vault behind secret_cathedral_f1_confessional (204,-22)
  ctx.fillRectOn(-1, 198, -25, 203, -19, 'basalt', 0, 'Secret Confessional Vault');
  ctx.setTileOn(-1, 204, -22, 'wall', 0, 'Shattered Confessional Wall');
  ctx.fillRectOn(-1, 200, -23, 202, -21, 'cobble', 0, 'Confessional Chest Pedestal');

  // East Cloister & Chapel of Ash (Seal Switch I)
  ctx.fillRectOn(-1, 235, -28, 248, -14, 'cobble', 0, 'Chapel of Ash');
  ctx.carveCorridor(-1, 233, -20, 236, -20, 'cobble', 'Ash Chapel Arch', 3);
  ctx.fillRectOn(-1, 235, -8, 246, 8, 'cobble', 0, 'East Ruined Cloister');
  ctx.carveCorridor(-1, 233, 2, 236, 2, 'cobble', 'East Cloister Arch', 3);
  ctx.carveCorridor(-1, 240, -14, 240, -8, 'cobble', 'Cloister Loop Passage', 3);
  // Seal Switch I pedestal (tile starts wall, toggled by switch)
  ctx.setTileOn(-1, 245, -22, 'wall', 0, 'First Seal: Bell of Ash');
  ctx.fillRectOn(-1, 243, -24, 247, -20, 'cobble', 0, 'Chapel of Ash');
  ctx.setTileOn(-1, 245, -22, 'wall', 0, 'First Seal: Bell of Ash');

  // Sunken Baptistry Pool (South) with stone crossing bridge
  carveDisc(ctx, -1, 225, 11, 11, 8, 'water', 'Sunken Baptistry', -1);
  ctx.fillRectOn(-1, 222, 6, 228, 16, 'cobble', 0, 'Baptistry Causeway');
  ctx.fillRectOn(-1, 214, 9, 236, 13, 'cobble', 0, 'Baptistry Stone Ring');
  ctx.fillRectOn(-1, 223, 10, 227, 14, 'cobble', 0, 'Baptistry Chest Pedestal');
  // Connect East Cloister to Baptistry loop
  ctx.carveCorridor(-1, 240, 8, 235, 11, 'cobble', 'Baptistry Cloister Path', 3);
  // Connect West Cloister south loop
  ctx.carveCorridor(-1, 210, -4, 214, 11, 'cobble', 'Bell-Tower Undercroft', 3);

  // Bell-Tower Undercroft (North)
  ctx.fillRectOn(-1, 219, -36, 231, -26, 'basalt', 0, 'Bell-Tower Undercroft');
  ctx.carveCorridor(-1, 224, -27, 224, -23, 'cobble', 'Undercroft Arch', 3);
  // Stairs -1 -> -2 (Main Nave Crypt Stair + East Cloister Shortcut)
  ctx.addStairLink({
    id: 'cathedral_stair_f1_f2_main',
    upperFloor: -1,
    lowerFloor: -2,
    tx: 225,
    tz: -32,
    label: 'Crypt Descent to Forgotten Halls',
  });
  ctx.addStairLink({
    id: 'cathedral_stair_f1_f2_east',
    upperFloor: -1,
    lowerFloor: -2,
    tx: 242,
    tz: 3,
    label: 'East Cloister Shortcut (-1/-2)',
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // FLOOR -2 — FORGOTTEN HALLS (Lv. 40–60)
  // ═══════════════════════════════════════════════════════════════════════════
  // Monumental Pillared Processional Hall
  ctx.fillRectOn(-2, 206, -34, 238, -14, 'cobble', 0, 'Forgotten Processional Hall');
  placePillarPairs(ctx, -2, 214, 230, -30, -18, 4, 'Processional Pillar');
  ctx.fillRectOn(-2, 220, -36, 230, -28, 'cobble', 0, 'Processional North Landing');

  // West Bone Crypts (looping burial chambers)
  ctx.fillRectOn(-2, 186, -30, 202, 18, 'basalt', 0, 'West Bone Crypts');
  ctx.fillRectOn(-2, 191, -24, 193, -18, 'wall', 0, 'Crypt Wall');
  ctx.fillRectOn(-2, 191, -8, 193, -2, 'wall', 0, 'Crypt Wall');
  ctx.fillRectOn(-2, 191, 8, 193, 14, 'wall', 0, 'Crypt Wall');
  ctx.carveCorridor(-2, 202, -22, 206, -22, 'cobble', 'West Crypt Arch', 3);
  ctx.carveCorridor(-2, 202, 2, 206, 2, 'cobble', 'West Crypt Arch', 3);

  // Subterranean Cistern Lake (Central South) with twin arched bridges + center statue island
  carveDisc(ctx, -2, 222, 2, 18, 13, 'water', 'Subterranean Cistern Lake', -1);
  // Central Island & Chest Pedestal
  carveDisc(ctx, -2, 222, 2, 5.5, 4.5, 'cobble', 'Cistern Statue Island', 0);
  // North, South, West, East stone crossing bridges
  ctx.fillRectOn(-2, 220, -14, 224, 18, 'floor_wood', 0, 'Cistern North-South Bridge');
  ctx.fillRectOn(-2, 202, 0, 242, 4, 'floor_wood', 0, 'Cistern Cross Bridge');
  // Re-secure center pedestal stone
  ctx.fillRectOn(-2, 220, 0, 224, 4, 'cobble', 0, 'Cistern Statue Island');

  // East Abandoned Monastery & Secret Monk Vault
  ctx.fillRectOn(-2, 240, -24, 248, 22, 'cobble', 0, 'Abandoned Monastery');
  ctx.carveCorridor(-2, 238, -18, 241, -18, 'cobble', 'Monastery Arch', 3);
  ctx.fillRectOn(-2, 250, -14, 256, -6, 'basalt', 0, 'Secret Monk Treasury');
  ctx.setTileOn(-2, 249, -10, 'wall', 0, 'Monastic Choir Masonry');
  ctx.fillRectOn(-2, 251, -12, 254, -8, 'cobble', 0, 'Monk Vault Pedestal');

  // Reliquary Scriptorium (Seal Switch II)
  ctx.fillRectOn(-2, 238, 12, 252, 26, 'cobble', 0, 'Reliquary Scriptorium');
  ctx.setTileOn(-2, 246, 18, 'wall', 0, 'Second Seal: Ledger of Sighs');
  // South Connecting Gallery (full loop back to West Bone Crypts)
  ctx.carveCorridor(-2, 194, 18, 240, 18, 'cobble', 'South Crypt Cloister', 3);

  // Spider-Infested Belfry Shaft (South-West pocket)
  ctx.fillRectOn(-2, 208, 18, 232, 30, 'dirt', 0, 'Spider Belfry Shaft');
  ctx.carveCorridor(-2, 220, 14, 220, 20, 'cobble', 'Belfry Bridge Approach', 3);

  // Stairs -2 -> -3 (Main Sanctuary Descent + West Crypt Shortcut)
  ctx.addStairLink({
    id: 'cathedral_stair_f2_f3_main',
    upperFloor: -2,
    lowerFloor: -3,
    tx: 220,
    tz: 26,
    label: 'Descent to Corrupted Sanctuary',
  });
  ctx.addStairLink({
    id: 'cathedral_stair_f2_f3_west',
    upperFloor: -2,
    lowerFloor: -3,
    tx: 194,
    tz: -22,
    label: 'Vestry Shortcut (-2/-3)',
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // FLOOR -3 — CORRUPTED SANCTUARY (Lv. 60–80)
  // ═══════════════════════════════════════════════════════════════════════════
  // Monumental Cross-Shaped Sanctuary Nave
  ctx.fillRectOn(-3, 210, -36, 230, 30, 'cobble', 0, 'Corrupted Sanctuary Nave');
  placePillarPairs(ctx, -3, 213, 227, -30, 22, 6, 'Sanctuary Pillar');
  // Raised High Altar Dais
  ctx.fillRectOn(-3, 216, -34, 224, -26, 'sandstone', 1, 'Ruined High Altar');
  ctx.setTileOn(-3, 220, -25, 'stairs', 0, 'High Altar Steps');
  // Secret Reliquary behind High Altar (220, -37)
  ctx.fillRectOn(-3, 216, -44, 224, -38, 'basalt', 0, 'High Altar Secret Reliquary');
  ctx.setTileOn(-3, 220, -37, 'wall', 0, 'High Altar Reliquary Seal');
  ctx.fillRectOn(-3, 218, -42, 222, -39, 'cobble', 0, 'Reliquary Chest Pedestal');

  // West Transept & Forbidden Vestry (Seal Switch III)
  ctx.fillRectOn(-3, 184, -34, 210, -10, 'basalt', 0, 'West Sanctuary Transept');
  ctx.fillRectOn(-3, 184, -36, 196, -24, 'cobble', 0, 'Forbidden Vestry');
  ctx.setTileOn(-3, 190, -30, 'wall', 0, 'Third Seal: Chalice of Veils');

  // East Transept & Choir of Shadows
  ctx.fillRectOn(-3, 230, -22, 254, 14, 'cobble', 0, 'Choir of Shadows');
  ctx.fillRectOn(-3, 238, -14, 242, -10, 'wall', 0, 'Choir Pillar');
  ctx.fillRectOn(-3, 238, 2, 242, 6, 'wall', 0, 'Choir Pillar');

  // Blood-Tainted Font Pool (flanking south nave)
  carveDisc(ctx, -3, 200, 12, 9, 8, 'water', 'Blood-Tainted Font', -1);
  ctx.fillRectOn(-3, 192, 10, 212, 14, 'cobble', 0, 'Font Stone Bridge');
  ctx.fillRectOn(-3, 198, 2, 202, 22, 'cobble', 0, 'Font Causeway');
  // Outer south loop linking West Vestry -> Font -> Nave -> Choir
  ctx.carveCorridor(-3, 192, -10, 192, 12, 'cobble', 'West Sanctuary Ambulatory', 3);
  ctx.carveCorridor(-3, 200, 22, 216, 22, 'cobble', 'South Nave Ambulatory', 3);
  ctx.carveCorridor(-3, 230, 12, 246, 12, 'cobble', 'Choir Return Arch', 3);

  // Stairs -3 -> -4 (Main Catacomb Stair + Choir Shortcut)
  ctx.addStairLink({
    id: 'cathedral_stair_f3_f4_main',
    upperFloor: -3,
    lowerFloor: -4,
    tx: 220,
    tz: 16,
    label: 'Descent to Ancient Catacombs',
  });
  ctx.addStairLink({
    id: 'cathedral_stair_f3_f4_choir',
    upperFloor: -3,
    lowerFloor: -4,
    tx: 246,
    tz: -12,
    label: 'Choir Catacomb Stair (-3/-4)',
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // FLOOR -4 — ANCIENT CATACOMBS (Lv. 80–100)
  // ═══════════════════════════════════════════════════════════════════════════
  // Outer Catacomb Ring Labyrinth
  ctx.fillRectOn(-4, 188, -36, 252, -26, 'basalt', 0, 'North Catacomb Ring');
  ctx.fillRectOn(-4, 188, 28, 252, 38, 'basalt', 0, 'South Catacomb Ring');
  ctx.fillRectOn(-4, 188, -36, 198, 38, 'basalt', 0, 'West Catacomb Ring');
  ctx.fillRectOn(-4, 242, -36, 252, 38, 'basalt', 0, 'East Catacomb Ring');

  // Vast Flooded Catacomb Abyss Lake (center) with obsidian bridges + central mausoleum island
  carveDisc(ctx, -4, 220, 2, 22, 24, 'water', 'Catacomb Abyss Lake', -1);
  // Central Mausoleum Island
  carveDisc(ctx, -4, 220, 2, 9, 9, 'cobble', 'Central Mausoleum Island', 0);
  // Four Obsidian Causeway Bridges linking island to outer ring
  ctx.fillRectOn(-4, 218, -28, 222, 30, 'basalt', 0, 'Catacomb North-South Causeway');
  ctx.fillRectOn(-4, 194, 0, 246, 4, 'basalt', 0, 'Catacomb East-West Causeway');
  // Secure landing around stair (-3/-4 main at 220, 16)
  ctx.fillRectOn(-4, 217, 13, 223, 19, 'cobble', 0, 'Catacomb Main Landing');

  // Vampire Noble Mausoleums (North-West & South-West)
  ctx.fillRectOn(-4, 178, -28, 190, -10, 'cobble', 0, 'Vampire Noble Vault');
  ctx.carveCorridor(-4, 188, -19, 192, -19, 'cobble', 'Noble Vault Arch', 3);
  // Hidden Tomb Treasury behind secret_cathedral_f4_tomb (185, 26)
  ctx.fillRectOn(-4, 178, 22, 184, 30, 'basalt', 0, 'Sanguine Secret Treasury');
  ctx.setTileOn(-4, 185, 26, 'wall', 0, 'Sanguine Vault Slab');
  ctx.fillRectOn(-4, 180, 24, 183, 28, 'cobble', 0, 'Sanguine Chest Pedestal');
  ctx.carveCorridor(-4, 186, 26, 190, 26, 'cobble', 'Vault Forechamber', 3);

  // Fourth Seal Chamber (South-East)
  ctx.fillRectOn(-4, 242, 24, 256, 38, 'cobble', 0, 'Fourth Seal Chamber');
  ctx.setTileOn(-4, 250, 32, 'wall', 0, 'Fourth Seal: Key of the Sealed Witness');

  // Bone Golem Reliquary (North-East)
  ctx.fillRectOn(-4, 242, -36, 256, -18, 'basalt', 0, 'Bone Golem Reliquary');

  // Stairs -4 -> -5 (Dual descent into The Sealed Abyss!)
  ctx.addStairLink({
    id: 'cathedral_stair_f4_f5_main',
    upperFloor: -4,
    lowerFloor: -5,
    tx: 220,
    tz: 0,
    label: 'Abyssal Gate Descent (-4/-5)',
  });
  ctx.addStairLink({
    id: 'cathedral_stair_f4_f5_east',
    upperFloor: -4,
    lowerFloor: -5,
    tx: 248,
    tz: -28,
    label: 'Sealed Chasm Stair (-4/-5)',
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // FLOOR -5 — THE SEALED ABYSS (Lv. 100+ Boss Floor)
  // ═══════════════════════════════════════════════════════════════════════════
  // Vast Underground Abyss Sea
  carveDisc(ctx, -5, 220, 4, 34, 38, 'water', 'Subterranean Abyss Sea', -1);

  // Outer Obsidian Ring Walk
  carveDisc(ctx, -5, 220, -4, 30, 8, 'basalt', 'North Abyss Gallery', 0);
  // Landing Plaza at stair (220, 0)
  carveDisc(ctx, -5, 220, 0, 8, 6, 'cobble', 'Abyss Arrival Dais', 0);
  // East shortcut landing path (248, -28)
  ctx.fillRectOn(-5, 242, -32, 254, -22, 'basalt', 0, 'East Abyss Overlook');
  ctx.carveCorridor(-5, 246, -24, 232, -8, 'basalt', 'East Obsidian Causeway', 3);

  // Three Narrow Obsidian Bridges converging at the Sealed Cathedral Gate (220, 14)
  ctx.fillRectOn(-5, 218, 2, 222, 16, 'basalt', 0, 'Central Gate Causeway');
  ctx.carveCorridor(-5, 198, -4, 218, 12, 'basalt', 'West Abyss Causeway', 2);
  ctx.carveCorridor(-5, 242, -4, 222, 12, 'basalt', 'East Abyss Causeway', 2);

  // Gate Bastion Wall & The Sealed Cathedral Gate (secret_cathedral_f5_abyss_gate at 220,14)
  ctx.fillRectOn(-5, 206, 13, 234, 15, 'wall', 0, 'Sealed Abyss Bastion Wall');
  ctx.fillRectOn(-5, 218, 11, 222, 13, 'cobble', 0, 'Gate Threshold');
  ctx.fillRectOn(-5, 218, 15, 222, 17, 'cobble', 0, 'Inner Sanctum Entry');
  ctx.setTileOn(-5, 220, 14, 'wall', 0, 'Sealed Abyss Cathedral Gate');

  // Monumental Forbidden Sanctum (Boss Arena — Arch-Confessor Vespera!)
  carveDisc(ctx, -5, 220, 29, 17, 13, 'basalt', 'Forbidden Sanctum', 0);
  // Raised Sanctum Altar Dais for boss + treasure chest
  carveDisc(ctx, -5, 220, 29, 8, 6, 'cobble', 'Sanctum Dais of the Witness', 1);
  // Connect stairs onto dais cleanly
  ctx.setTileOn(-5, 220, 23, 'stairs', 0, 'Sanctum Dais Steps');
  // Four towering sanctum obsidian obelisks
  ctx.setTileOn(-5, 210, 22, 'wall', 0, 'Sanctum Obelisk');
  ctx.setTileOn(-5, 230, 22, 'wall', 0, 'Sanctum Obelisk');
  ctx.setTileOn(-5, 210, 36, 'wall', 0, 'Sanctum Obelisk');
  ctx.setTileOn(-5, 230, 36, 'wall', 0, 'Sanctum Obelisk');
  // Sovereign Chest pedestal behind boss dais (tx 220, tz 34)
  ctx.fillRectOn(-5, 218, 32, 222, 36, 'cobble', 1, 'Sanctum Chest Pedestal');
}

export interface CathedralSpawnDef {
  templateId: string;
  x: number;
  z: number;
  floor: FloorId;
}

interface EncounterPack {
  floor: FloorId;
  cx: number;
  cz: number;
  radius: number;
  members: string[];
}

const CATHEDRAL_ENCOUNTER_PACKS: EncounterPack[] = [
  // ── Floor -1: Upper Ruins (Lv. 20–40) ──
  { floor: -1, cx: 451, cz: -4, radius: 10, members: ['cathedral_acolyte', 'skeleton_warrior', 'skeleton_warrior', 'crypt_ghoul'] },
  { floor: -1, cx: 451, cz: -38, radius: 10, members: ['cathedral_acolyte', 'cathedral_bone_guard', 'skeleton_warrior', 'crypt_ghoul'] },
  { floor: -1, cx: 419, cz: -30, radius: 10, members: ['skeleton_warrior', 'crypt_ghoul', 'giant_spider', 'cathedral_acolyte', 'cathedral_bone_guard'] },
  { floor: -1, cx: 423, cz: -10, radius: 9, members: ['crypt_ghoul', 'giant_spider', 'skeleton_warrior', 'cathedral_acolyte'] },
  { floor: -1, cx: 481, cz: -43, radius: 11, members: ['cathedral_acolyte', 'cathedral_acolyte', 'cathedral_bone_guard', 'cathedral_bone_guard', 'spectral_knight'] },
  { floor: -1, cx: 481, cz: -2, radius: 10, members: ['skeleton_warrior', 'cathedral_bone_guard', 'crypt_ghoul', 'cathedral_acolyte'] },
  { floor: -1, cx: 451, cz: 21, radius: 8, members: ['giant_spider', 'crypt_ghoul', 'cathedral_acolyte', 'spectral_knight'] },
  { floor: -1, cx: 451, cz: -64, radius: 8, members: ['cathedral_bone_guard', 'cathedral_bone_guard', 'cathedral_acolyte', 'spectral_knight'] },

  // ── Floor -2: Forgotten Halls (Lv. 40–60) ──
  { floor: -2, cx: 438, cz: -46, radius: 11, members: ['cathedral_weeping_spirit', 'cathedral_bone_guard', 'spectral_knight', 'cathedral_corrupted_monk'] },
  { floor: -2, cx: 462, cz: -46, radius: 11, members: ['cathedral_weeping_spirit', 'cathedral_bone_guard', 'cathedral_corrupted_monk', 'crypt_ghoul'] },
  { floor: -2, cx: 391, cz: -40, radius: 10, members: ['spectral_knight', 'cathedral_weeping_spirit', 'vampire_spawn', 'cathedral_bone_guard', 'skeleton_warrior'] },
  { floor: -2, cx: 391, cz: -6, radius: 10, members: ['vampire_spawn', 'cathedral_weeping_spirit', 'cathedral_corrupted_monk', 'giant_spider'] },
  { floor: -2, cx: 391, cz: 24, radius: 9, members: ['chitin_broodguard', 'cathedral_weeping_spirit', 'vampire_spawn', 'spectral_knight'] },
  { floor: -2, cx: 489, cz: -20, radius: 8, members: ['cathedral_corrupted_monk', 'cathedral_corrupted_monk', 'cathedral_weeping_spirit', 'cathedral_bone_guard'] },
  { floor: -2, cx: 489, cz: 36, radius: 10, members: ['cathedral_corrupted_monk', 'cathedral_dark_priest', 'cathedral_weeping_spirit', 'vampire_spawn'] },
  { floor: -2, cx: 441, cz: 46, radius: 10, members: ['chitin_broodguard', 'giant_spider', 'giant_spider', 'cathedral_weeping_spirit', 'cathedral_corrupted_monk'] },

  // ── Floor -3: Corrupted Sanctuary (Lv. 60–80) ──
  { floor: -3, cx: 441, cz: -14, radius: 10, members: ['cathedral_corrupted_monk', 'cathedral_dark_priest', 'undead_knight', 'cathedral_void_mage'] },
  { floor: -3, cx: 441, cz: -44, radius: 10, members: ['cathedral_dark_priest', 'cathedral_dark_priest', 'cathedral_void_mage', 'undead_knight'] },
  { floor: -3, cx: 396, cz: -42, radius: 12, members: ['cathedral_dark_priest', 'cathedral_corrupted_monk', 'shadow_demon', 'cathedral_void_mage', 'undead_knight'] },
  { floor: -3, cx: 381, cz: -59, radius: 8, members: ['cathedral_dark_priest', 'cathedral_void_mage', 'cathedral_corrupted_monk', 'shadow_demon'] },
  { floor: -3, cx: 481, cz: -16, radius: 11, members: ['cathedral_void_mage', 'cathedral_dark_priest', 'cathedral_corrupted_monk', 'khem_crypt_wraith'] },
  { floor: -3, cx: 481, cz: 14, radius: 10, members: ['cathedral_corrupted_monk', 'cathedral_dark_priest', 'undead_knight', 'cathedral_void_mage'] },
  { floor: -3, cx: 401, cz: 25, radius: 7, members: ['shadow_demon', 'cathedral_void_mage', 'cathedral_corrupted_monk'] },
  { floor: -3, cx: 441, cz: 42, radius: 9, members: ['cathedral_dark_priest', 'cathedral_void_mage', 'dread_executioner', 'undead_knight'] },

  // ── Floor -4: Ancient Catacombs (Lv. 80–100) ──
  { floor: -4, cx: 412, cz: -62, radius: 10, members: ['cathedral_vampire_noble', 'cathedral_void_mage', 'khem_crypt_wraith', 'cathedral_bone_colossus'] },
  { floor: -4, cx: 468, cz: -62, radius: 10, members: ['cathedral_vampire_noble', 'cathedral_dark_priest', 'cathedral_bone_colossus', 'dread_executioner'] },
  { floor: -4, cx: 386, cz: -34, radius: 9, members: ['cathedral_vampire_noble', 'cathedral_vampire_noble', 'cathedral_void_mage', 'khem_crypt_wraith'] },
  { floor: -4, cx: 386, cz: 32, radius: 9, members: ['cathedral_vampire_noble', 'cathedral_bone_colossus', 'cathedral_dark_priest', 'undead_knight'] },
  { floor: -4, cx: 496, cz: -46, radius: 9, members: ['cathedral_bone_colossus', 'cathedral_bone_colossus', 'cathedral_void_mage', 'cathedral_vampire_noble'] },
  { floor: -4, cx: 496, cz: 58, radius: 9, members: ['cathedral_vampire_noble', 'cathedral_bone_colossus', 'cathedral_abyss_knight', 'cathedral_void_mage'] },
  { floor: -4, cx: 441, cz: 66, radius: 10, members: ['cathedral_vampire_noble', 'cathedral_bone_colossus', 'cathedral_dark_priest', 'dread_executioner'] },
  { floor: -4, cx: 441, cz: 4, radius: 9, members: ['cathedral_vampire_noble', 'cathedral_bone_colossus', 'cathedral_void_mage'] },

  // ── Floor -5: The Sealed Abyss (Lv. 100+ Honor Guards + Unique Boss) ──
  { floor: -5, cx: 416, cz: -8, radius: 8, members: ['cathedral_abyss_knight', 'cathedral_bone_colossus', 'cathedral_vampire_noble'] },
  { floor: -5, cx: 466, cz: -8, radius: 8, members: ['cathedral_abyss_knight', 'cathedral_bone_colossus', 'cathedral_void_mage'] },
  { floor: -5, cx: 441, cz: 58, radius: 11, members: ['cathedral_arch_confessor', 'cathedral_abyss_knight', 'cathedral_abyss_knight', 'cathedral_bone_colossus'] },
];

export function buildCathedralSpawns(deps: {
  templates: Record<string, MonsterTemplate>;
  isWalkable: (x: number, z: number, floor: FloorId) => boolean;
  isStairNear: (x: number, z: number, floor: FloorId, radius: number) => boolean;
  existingSpawns?: readonly { x: number; z: number; floor?: FloorId }[];
}): CathedralSpawnDef[] {
  const placed: CathedralSpawnDef[] = [];
  const existing = deps.existingSpawns ?? [];
  const minDistSq = 2.6 * 2.6;

  const isFree = (x: number, z: number, floor: FloorId) => {
    if (!deps.isWalkable(x, z, floor)) return false;
    if (deps.isStairNear(x, z, floor, 3.6)) return false;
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

  for (const pack of CATHEDRAL_ENCOUNTER_PACKS) {
    let slotIdx = 0;
    for (const templateId of pack.members) {
      if (!deps.templates[templateId]) continue;
      let found: { x: number; z: number } | null = null;
      // Deterministic spiral placement around the curated encounter anchor
      for (let attempt = 0; attempt < 28 && !found; attempt++) {
        const angle = (slotIdx * 2.399963) + attempt * 0.65;
        const r = attempt === 0 && pack.members.length === 1
          ? 0
          : Math.min(pack.radius, 2.2 + (attempt % 5) * 1.9);
        const cx = Math.round((pack.cx + Math.cos(angle) * r) / 2) * 2 + 1;
        const cz = Math.round((pack.cz + Math.sin(angle) * r) / 2) * 2 + 1;
        if (isFree(cx, cz, pack.floor)) {
          found = { x: cx, z: cz };
        }
      }
      if (found) {
        placed.push({
          templateId,
          x: found.x,
          z: found.z,
          floor: pack.floor,
        });
      }
      slotIdx++;
    }
  }

  return placed;
}
