/**
 * THE IRONFIST GIANT CAMP — Major Additive Outdoor Surface Hunting Region (Lv. 20–40)
 *
 * Strictly additive: zero deletions, zero overwrites of existing surface zones,
 * cities, caves, Forgotten Cathedral, portals, NPCs, quests, items, or player saves.
 *
 * Location: Virgin outdoor highland continent directly EAST of Darkwood Forest & Oathbreaker Bastion.
 *   Requires expanding GRID_MAX_TX from 268 -> 340 (WORLD_MAX_X 538m -> 682m).
 *   Camp Tile Bounds:  tx 266..336, tz -52..48
 *   Camp World Bounds: x  532..672, z  -104..96  (140m x 200m outdoor surface region)
 *
 * Sub-zones:
 *   1. Approach Road & Scout Outpost (Quartermaster Bram, x: 535, z: -9)
 *   2. Outer Camp Perimeter (Lv. 20–25)
 *   3. Fenced Livestock & Supply Pen (NW, Lv. 21–26)
 *   4. Giant Blacksmith Forge Yard (NE, Lv. 23–30)
 *   5. Ruined Battlefield (SW, Lv. 22–28)
 *   6. Giant Training Ground (SE, Lv. 26–33)
 *   7. Guarded Central Giant Encampment (Lv. 28–35)
 *   8. Warlord Stronghold Terrace (Far East, Lv. 35–40, Boss: Ironfist Warlord)
 *   9. Hidden Boulder Passage & Secret Treasure Cache (NE cliff shelf)
 */

import type { ItemDef, MonsterTemplate, QuestDef } from './gameData.ts';
import type {
  FloorId,
  TileKind,
  WorldLandmark,
  WorldNpcMarker,
  WorldSecretPassage,
  WorldTreasureChest,
} from './worldGrid.ts';

export const IRONFIST_TILE_BOUNDS = {
  minTx: 266,
  maxTx: 336,
  minTz: -52,
  maxTz: 48,
} as const;

export const IRONFIST_WORLD_BOUNDS = {
  minX: 532,
  maxX: 672,
  minZ: -104,
  maxZ: 96,
} as const;

export const IRONFIST_CENTER = {
  x: 608,
  z: 0,
} as const;

export const IRONFIST_ENTRY = {
  tx: 268,
  tz: 0,
  x: 537,
  z: 1,
} as const;

export function isInsideIronfistCamp(x: number, z: number, floor: FloorId = 0): boolean {
  if (floor !== 0) return false;
  return (
    x >= IRONFIST_WORLD_BOUNDS.minX &&
    x <= IRONFIST_WORLD_BOUNDS.maxX &&
    z >= IRONFIST_WORLD_BOUNDS.minZ &&
    z <= IRONFIST_WORLD_BOUNDS.maxZ
  );
}

// ── 10 Original Giant-Themed Loot & Class-Balanced Equipment Items ──────────
export const IRONFIST_ITEMS: Record<string, ItemDef> = {
  ironfist_knuckle_trophy: {
    id: 'ironfist_knuckle_trophy',
    name: 'Ironfist Knuckle Ring',
    category: 'loot',
    rarity: 'uncommon',
    price: 0,
    sellValue: 180,
    weight: 18,
    stackable: true,
    maxStack: 50,
    tradeable: true,
    droppable: true,
    description: 'Heavy scarred iron band pried from a fallen Ironfist Giant. Prized by frontier collectors.',
  },
  giant_forge_slag: {
    id: 'giant_forge_slag',
    name: 'Tempered Forge Ingot',
    category: 'loot',
    rarity: 'uncommon',
    price: 0,
    sellValue: 260,
    weight: 22,
    stackable: true,
    maxStack: 50,
    tradeable: true,
    droppable: true,
    description: 'Dense dark-steel ingot smelted inside the roaring Ironfist Giant forge.',
  },
  ember_wasp_stinger: {
    id: 'ember_wasp_stinger',
    name: 'Ember Wasp Stinger',
    category: 'loot',
    rarity: 'common',
    price: 0,
    sellValue: 95,
    weight: 4,
    stackable: true,
    maxStack: 100,
    tradeable: true,
    droppable: true,
    description: 'Still-warm barbed stinger buzzing faintly with volatile spark resin.',
  },
  pale_wisp_essence: {
    id: 'pale_wisp_essence',
    name: 'Pale Wisp Essence',
    category: 'loot',
    rarity: 'rare',
    price: 0,
    sellValue: 340,
    weight: 3,
    stackable: true,
    maxStack: 50,
    tradeable: true,
    droppable: true,
    description: 'Luminous silver vapor bottled from a shattered Pale Wisp near the ruined battlefield.',
  },
  ironfist_forge_hammer: {
    id: 'ironfist_forge_hammer',
    name: 'Ironfist Forgehammer',
    category: 'weapon',
    subType: 'club',
    slot: 'weapon',
    weaponSkill: 'club',
    attack: 44,
    defense: 22,
    range: 2.0,
    minLevel: 24,
    allowedVocations: ['knight'],
    rarity: 'rare',
    price: 0,
    sellValue: 1650,
    weight: 68,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Heavy soot-blackened smithing hammer balanced for crushing armored foes. Loot-only.',
  },
  ironfist_war_cleaver: {
    id: 'ironfist_war_cleaver',
    name: 'Ironfist Warlord Cleaver',
    category: 'weapon',
    subType: 'axe',
    slot: 'weapon',
    weaponSkill: 'axe',
    attack: 52,
    defense: 26,
    magicBonus: 1,
    range: 2.15,
    minLevel: 32,
    allowedVocations: ['knight'],
    twoHanded: true,
    rarity: 'epic',
    price: 0,
    sellValue: 3600,
    weight: 74,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Colossal notched battle-cleaver forged for the Ironfist Warlord. Strictly loot-only.',
  },
  ironfist_rivet_bow: {
    id: 'ironfist_rivet_bow',
    name: 'Rivet-Bound Longbow',
    category: 'weapon',
    subType: 'bow',
    slot: 'weapon',
    weaponSkill: 'distance',
    usesAmmo: 'arrow',
    attack: 46,
    defense: 14,
    range: 7.8,
    projectileColor: 0xfb923c,
    minLevel: 26,
    allowedVocations: ['paladin'],
    twoHanded: true,
    rarity: 'rare',
    price: 0,
    sellValue: 1850,
    weight: 34,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Steel-reinforced giant-tendon longbow with explosive draw power crafted at the Ironfist forge.',
  },
  ironfist_cinder_rod: {
    id: 'ironfist_cinder_rod',
    name: 'Cinder-Core Forgestaff',
    category: 'weapon',
    subType: 'staff',
    slot: 'weapon',
    weaponSkill: 'magic',
    attack: 18,
    defense: 16,
    magicBonus: 4,
    manaBonus: 45,
    element: 'fire',
    range: 6.6,
    projectileColor: 0xf97316,
    minLevel: 26,
    allowedVocations: ['sorcerer', 'druid'],
    rarity: 'rare',
    price: 0,
    sellValue: 1920,
    weight: 36,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Iron-shod casting staff cradling a smoldering forge ember core. Balanced for Mages and Druids.',
  },
  ironfist_girdle_plate: {
    id: 'ironfist_girdle_plate',
    name: 'Ironfist Riveted Hauberk',
    category: 'armor',
    slot: 'armor',
    armor: 24,
    magicBonus: 1,
    minLevel: 28,
    allowedVocations: ['knight', 'paladin'],
    rarity: 'epic',
    price: 0,
    sellValue: 3100,
    weight: 70,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Layered dark-iron plates hammered over thick hide. Prized armor from the Ironfist stronghold.',
  },
  ironfist_wisp_mantle: {
    id: 'ironfist_wisp_mantle',
    name: 'Pale Wisp Conduit Amulet',
    category: 'amulet',
    slot: 'amulet',
    defense: 8,
    armor: 4,
    magicBonus: 3,
    healingBonus: 12,
    minLevel: 28,
    rarity: 'rare',
    price: 0,
    sellValue: 2250,
    weight: 9,
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
    description: 'Silver charm infused with pale wisp light that steadies mana and vital wards for all classes.',
  },
};

// ── 7 Original Ironfist Giant Camp Monsters (Lv. 21–39) ────────────────────
export const IRONFIST_MONSTERS: Record<string, MonsterTemplate> = {
  ember_wasp: {
    id: 'ember_wasp',
    name: 'Ember Wasp',
    level: 21,
    zone: 'darkwood_forest',
    inflictsCondition: 'burning',
    maxHp: 320,
    xpReward: 240,
    goldMin: 24,
    goldMax: 52,
    attackMin: 18,
    attackMax: 34,
    attackRange: 5.2,
    attackIntervalMs: 1450,
    moveSpeed: 4.8,
    aggroRadius: 11,
    packAggroRadius: 8,
    leashRadius: 24,
    respawnMs: 14000,
    scale: 0.86,
    primaryColor: 0xb45309,
    secondaryColor: 0x1c1917,
    accentColor: 0xfbbf24,
    lootTable: [
      { itemId: 'ember_wasp_stinger', chance: 0.48 },
      { itemId: 'health_potion', chance: 0.22 },
      { itemId: 'mana_potion', chance: 0.18 },
    ],
  },
  ironfist_giant: {
    id: 'ironfist_giant',
    name: 'Ironfist Giant',
    level: 22,
    zone: 'darkwood_forest',
    maxHp: 620,
    xpReward: 380,
    goldMin: 42,
    goldMax: 88,
    attackMin: 28,
    attackMax: 52,
    attackRange: 2.6,
    attackIntervalMs: 1820,
    moveSpeed: 3.7,
    aggroRadius: 11,
    packAggroRadius: 8,
    leashRadius: 26,
    respawnMs: 15000,
    scale: 1.32,
    primaryColor: 0x8b6246,
    secondaryColor: 0x452c1e,
    accentColor: 0xd6d3d1,
    lootTable: [
      { itemId: 'ironfist_knuckle_trophy', chance: 0.26 },
      { itemId: 'health_potion', chance: 0.34 },
      { itemId: 'giant_forge_slag', chance: 0.12 },
      { itemId: 'ironfist_forge_hammer', chance: 0.012 },
    ],
  },
  pale_wisp: {
    id: 'pale_wisp',
    name: 'Pale Wisp',
    level: 25,
    zone: 'darkwood_forest',
    inflictsCondition: 'slow',
    maxHp: 440,
    xpReward: 460,
    goldMin: 46,
    goldMax: 94,
    attackMin: 30,
    attackMax: 54,
    attackRange: 5.8,
    attackIntervalMs: 1580,
    moveSpeed: 4.5,
    aggroRadius: 12,
    packAggroRadius: 9,
    leashRadius: 26,
    respawnMs: 16500,
    scale: 0.96,
    primaryColor: 0xe2e8f0,
    secondaryColor: 0x94a3b8,
    accentColor: 0x7dd3fc,
    lootTable: [
      { itemId: 'pale_wisp_essence', chance: 0.28 },
      { itemId: 'mana_potion', chance: 0.36 },
      { itemId: 'ironfist_wisp_mantle', chance: 0.018 },
      { itemId: 'ironfist_cinder_rod', chance: 0.012 },
    ],
  },
  ironfist_forgehand: {
    id: 'ironfist_forgehand',
    name: 'Ironfist Forgehand',
    level: 27,
    zone: 'darkwood_forest',
    inflictsCondition: 'burning',
    maxHp: 940,
    xpReward: 620,
    goldMin: 68,
    goldMax: 132,
    attackMin: 42,
    attackMax: 76,
    attackRange: 2.8,
    attackIntervalMs: 1740,
    moveSpeed: 3.85,
    aggroRadius: 12,
    packAggroRadius: 9,
    leashRadius: 28,
    respawnMs: 17500,
    scale: 1.42,
    primaryColor: 0x57534e,
    secondaryColor: 0x292524,
    accentColor: 0xf97316,
    lootTable: [
      { itemId: 'giant_forge_slag', chance: 0.34 },
      { itemId: 'ironfist_knuckle_trophy', chance: 0.28 },
      { itemId: 'health_potion', chance: 0.36 },
      { itemId: 'ironfist_forge_hammer', chance: 0.028 },
      { itemId: 'ironfist_cinder_rod', chance: 0.016 },
    ],
  },
  ironfist_guard: {
    id: 'ironfist_guard',
    name: 'Ironfist Guard',
    level: 30,
    zone: 'darkwood_forest',
    maxHp: 1180,
    xpReward: 780,
    goldMin: 82,
    goldMax: 156,
    attackMin: 48,
    attackMax: 84,
    attackRange: 2.75,
    attackIntervalMs: 1680,
    moveSpeed: 3.9,
    aggroRadius: 12,
    packAggroRadius: 10,
    leashRadius: 28,
    respawnMs: 18500,
    scale: 1.46,
    primaryColor: 0x475569,
    secondaryColor: 0x1e293b,
    accentColor: 0xfbbf24,
    lootTable: [
      { itemId: 'ironfist_knuckle_trophy', chance: 0.32 },
      { itemId: 'giant_forge_slag', chance: 0.26 },
      { itemId: 'greater_health_potion', chance: 0.28 },
      { itemId: 'ironfist_rivet_bow', chance: 0.02 },
      { itemId: 'ironfist_girdle_plate', chance: 0.009 },
    ],
  },
  ironfist_brute: {
    id: 'ironfist_brute',
    name: 'Ironfist Brute',
    level: 34,
    zone: 'darkwood_forest',
    maxHp: 1580,
    xpReward: 1080,
    goldMin: 115,
    goldMax: 215,
    attackMin: 64,
    attackMax: 112,
    attackRange: 2.95,
    attackIntervalMs: 1780,
    moveSpeed: 3.75,
    aggroRadius: 13,
    packAggroRadius: 10,
    leashRadius: 30,
    respawnMs: 21000,
    scale: 1.58,
    primaryColor: 0x7c2d12,
    secondaryColor: 0x292524,
    accentColor: 0xef4444,
    lootTable: [
      { itemId: 'ironfist_knuckle_trophy', chance: 0.38 },
      { itemId: 'giant_forge_slag', chance: 0.32 },
      { itemId: 'greater_health_potion', chance: 0.34 },
      { itemId: 'ironfist_rivet_bow', chance: 0.024 },
      { itemId: 'ironfist_girdle_plate', chance: 0.014 },
      { itemId: 'ironfist_war_cleaver', chance: 0.008 },
    ],
  },
  ironfist_warlord: {
    id: 'ironfist_warlord',
    name: 'Ironfist Warlord',
    level: 39,
    zone: 'darkwood_forest',
    isBoss: true,
    inflictsCondition: 'burning',
    maxHp: 4200,
    xpReward: 3800,
    goldMin: 480,
    goldMax: 860,
    attackMin: 92,
    attackMax: 158,
    attackRange: 3.35,
    attackIntervalMs: 1620,
    moveSpeed: 4.15,
    aggroRadius: 14,
    packAggroRadius: 12,
    leashRadius: 34,
    respawnMs: 240000,
    scale: 1.82,
    primaryColor: 0x1c1917,
    secondaryColor: 0x991b1b,
    accentColor: 0xf59e0b,
    lootTable: [
      { itemId: 'greater_health_potion', chance: 0.72 },
      { itemId: 'greater_mana_potion', chance: 0.62 },
      { itemId: 'giant_forge_slag', chance: 0.85 },
      { itemId: 'ironfist_girdle_plate', chance: 0.085 },
      { itemId: 'ironfist_rivet_bow', chance: 0.075 },
      { itemId: 'ironfist_cinder_rod', chance: 0.075 },
      { itemId: 'ironfist_war_cleaver', chance: 0.055 },
    ],
  },
};

// ── Secret Boulder Passage & 4 Outdoor Treasure Chests ──────────────────────
export const IRONFIST_SECRET_PASSAGES: WorldSecretPassage[] = [
  {
    id: 'secret_ironfist_canyon_cache',
    name: 'Cracked Highland Boulder',
    tx: 324,
    tz: -39,
    x: 649,
    z: -77,
    floor: 0,
    hint: 'Loose gravel and iron pry marks trace the seam of this cliff boulder north of the giant forge.',
  },
];

export const IRONFIST_TREASURE_CHESTS: WorldTreasureChest[] = [
  {
    id: 'ironfist_chest_battlefield',
    name: 'Abandoned Caravan Strongbox',
    tx: 280,
    tz: 34,
    x: 561,
    z: 69,
    floor: 0,
    gold: 1850,
    items: [
      { itemId: 'ironfist_wisp_mantle', qty: 1 },
      { itemId: 'health_potion', qty: 6 },
    ],
  },
  {
    id: 'ironfist_chest_forge',
    name: 'Forgehand Tool Coffer',
    tx: 322,
    tz: -28,
    x: 645,
    z: -55,
    floor: 0,
    gold: 2600,
    items: [
      { itemId: 'ironfist_forge_hammer', qty: 1 },
      { itemId: 'giant_forge_slag', qty: 3 },
    ],
  },
  {
    id: 'ironfist_chest_secret',
    name: 'Hidden Giant Stash',
    tx: 327,
    tz: -42,
    x: 655,
    z: -83,
    floor: 0,
    gold: 4200,
    items: [
      { itemId: 'ironfist_rivet_bow', qty: 1 },
      { itemId: 'ironfist_cinder_rod', qty: 1 },
    ],
  },
  {
    id: 'ironfist_chest_warlord',
    name: 'Ironfist Warlord Tribute Chest',
    tx: 326,
    tz: 0,
    x: 653,
    z: 1,
    floor: 0,
    gold: 6400,
    items: [
      { itemId: 'ironfist_girdle_plate', qty: 1 },
      { itemId: 'greater_health_potion', qty: 8 },
      { itemId: 'greater_mana_potion', qty: 6 },
    ],
  },
];

// ── 8 Discoverable Outdoor Atlas Landmarks ──────────────────────────────────
export const IRONFIST_LANDMARKS: WorldLandmark[] = [
  {
    id: 'ironfist_gate',
    name: 'Ironfist Camp Gate',
    shortLabel: 'Ironfist Gate',
    x: 541,
    z: 1,
    floor: 0,
    zone: 'darkwood_forest',
    category: 'fort',
    levelHint: 'Surface Camp · Lv.20–40',
  },
  {
    id: 'ironfist_outer_perimeter',
    name: 'Outer Giant Perimeter',
    shortLabel: 'Giant Plains',
    x: 562,
    z: -6,
    floor: 0,
    zone: 'darkwood_forest',
    category: 'fort',
    levelHint: 'Outdoor · Lv.20–25',
  },
  {
    id: 'ironfist_livestock_pen',
    name: 'Giant Livestock Pen',
    shortLabel: 'Supply Pen',
    x: 568,
    z: -60,
    floor: 0,
    zone: 'darkwood_forest',
    category: 'shop',
    levelHint: 'Outdoor · Lv.21–26',
  },
  {
    id: 'ironfist_battlefield',
    name: 'Ruined Caravan Battlefield',
    shortLabel: 'Battlefield',
    x: 572,
    z: 62,
    floor: 0,
    zone: 'darkwood_forest',
    category: 'graveyard',
    levelHint: 'Outdoor · Lv.22–28',
  },
  {
    id: 'ironfist_forge_yard',
    name: 'Ironfist Blacksmith Forge',
    shortLabel: 'Giant Forge',
    x: 628,
    z: -54,
    floor: 0,
    zone: 'darkwood_forest',
    category: 'fort',
    levelHint: 'Outdoor · Lv.23–30',
  },
  {
    id: 'ironfist_training_ground',
    name: 'Giant Sparring Ground',
    shortLabel: 'Training Ring',
    x: 628,
    z: 52,
    floor: 0,
    zone: 'darkwood_forest',
    category: 'fort',
    levelHint: 'Outdoor · Lv.26–33',
  },
  {
    id: 'ironfist_central_camp',
    name: 'Ironfist Central Encampment',
    shortLabel: 'Central Camp',
    x: 608,
    z: 1,
    floor: 0,
    zone: 'darkwood_forest',
    category: 'fort',
    levelHint: 'Outdoor · Lv.28–35',
  },
  {
    id: 'ironfist_warlord_stronghold',
    name: 'Warlord Stronghold',
    shortLabel: 'Warlord Boss',
    x: 649,
    z: 1,
    floor: 0,
    zone: 'darkwood_forest',
    category: 'boss',
    levelHint: 'Outdoor Boss · Lv.39',
  },
];

// ── Safe Outpost Quest Scout NPC ────────────────────────────────────────────
export const IRONFIST_NPCS: WorldNpcMarker[] = [
  {
    id: 'npc-ironfist-scout',
    name: 'Quartermaster Bram',
    role: 'Camp Scout',
    x: 535,
    z: -9,
    floor: 0,
  },
];

// ── 3 Optional Ironfist Giant Camp Quests ───────────────────────────────────
export const IRONFIST_QUESTS: QuestDef[] = [
  {
    id: 'ironfist_supply_investigation',
    title: 'The Lost Ironfist Caravan',
    minLevel: 20,
    story:
      'Quartermaster Bram lost contact with a merchant wagon east of Darkwood Forest. Scout the ruined battlefield, drive off the giant raiders, and trace where the stolen steel went.',
    giverNpcId: 'npc-ironfist-scout',
    giver: 'Quartermaster Bram',
    turnInNpcId: 'npc-ironfist-scout',
    turnInNpc: 'Quartermaster Bram',
    zone: 'darkwood_forest',
    description:
      'Investigate the Ruined Caravan Battlefield, slay 6 Ironfist Giants and 4 Pale Wisps, then report back to Quartermaster Bram.',
    steps: [
      {
        id: 'if_sup_bf',
        type: 'go_to_location',
        title: 'Scout the Ruined Battlefield',
        instruction: 'Head south-east inside the Ironfist perimeter to find the wrecked caravan.',
        targetX: 572,
        targetZ: 62,
        targetFloor: 0,
        targetLabel: 'Ruined Battlefield',
        radius: 18,
        requiredCount: 1,
      },
      {
        id: 'if_sup_giants',
        type: 'kill_monsters',
        title: 'Drive Back Ironfist Giants',
        instruction: 'Defeat 6 Ironfist Giants patrolling the outer camp.',
        targetX: 562,
        targetZ: -6,
        targetFloor: 0,
        targetLabel: 'Outer Perimeter',
        targetMonsterIds: ['ironfist_giant'],
        requiredCount: 6,
      },
      {
        id: 'if_sup_wisps',
        type: 'kill_monsters',
        title: 'Dispel Pale Wisps',
        instruction: 'Defeat 4 Pale Wisps lingering around the battlefield.',
        targetX: 572,
        targetZ: 62,
        targetFloor: 0,
        targetLabel: 'Ruined Battlefield',
        targetMonsterIds: ['pale_wisp'],
        requiredCount: 4,
      },
      {
        id: 'if_sup_return',
        type: 'talk_to_npc',
        title: 'Report to Quartermaster Bram',
        instruction: 'Return to Quartermaster Bram outside the Ironfist Camp Gate.',
        targetX: 535,
        targetZ: -9,
        targetFloor: 0,
        targetLabel: 'Quartermaster Bram',
        targetNpcId: 'npc-ironfist-scout',
        requiredCount: 1,
      },
    ],
    targetTemplateId: 'ironfist_giant',
    targetCount: 6,
    rewardXp: 8500,
    rewardGold: 2200,
    rewardItemId: 'ironfist_wisp_mantle',
    rewardItemQty: 1,
  },
  {
    id: 'ironfist_forge_secrets',
    title: 'Smoke Over the Giant Forge',
    minLevel: 24,
    story:
      'Thick black smoke billows from the northern valley. Bram believes the giants are forging heavy warplate using stolen caravan steel — raid the forge yard and stop the Forgehands.',
    giverNpcId: 'npc-ironfist-scout',
    giver: 'Quartermaster Bram',
    turnInNpcId: 'npc-ironfist-scout',
    turnInNpc: 'Quartermaster Bram',
    zone: 'darkwood_forest',
    description:
      'Inspect the Ironfist Blacksmith Forge, defeat 5 Ironfist Forgehands and 4 Ironfist Guards, and return to Bram.',
    steps: [
      {
        id: 'if_fg_visit',
        type: 'go_to_location',
        title: 'Inspect the Giant Forge',
        instruction: 'Reach the blazing Blacksmith Forge in the north-east valley.',
        targetX: 628,
        targetZ: -54,
        targetFloor: 0,
        targetLabel: 'Giant Forge',
        radius: 16,
        requiredCount: 1,
      },
      {
        id: 'if_fg_hands',
        type: 'kill_monsters',
        title: 'Stop the Forgehands',
        instruction: 'Defeat 5 Ironfist Forgehands working the massive anvils.',
        targetX: 628,
        targetZ: -54,
        targetFloor: 0,
        targetLabel: 'Giant Forge',
        targetMonsterIds: ['ironfist_forgehand'],
        requiredCount: 5,
      },
      {
        id: 'if_fg_guards',
        type: 'kill_monsters',
        title: 'Break the Camp Guards',
        instruction: 'Defeat 4 Ironfist Guards defending the forge road.',
        targetX: 608,
        targetZ: 1,
        targetFloor: 0,
        targetLabel: 'Central Camp',
        targetMonsterIds: ['ironfist_guard'],
        requiredCount: 4,
      },
      {
        id: 'if_fg_return',
        type: 'talk_to_npc',
        title: 'Report to Quartermaster Bram',
        instruction: 'Bring news of the forge back to Quartermaster Bram.',
        targetX: 535,
        targetZ: -9,
        targetFloor: 0,
        targetLabel: 'Quartermaster Bram',
        targetNpcId: 'npc-ironfist-scout',
        requiredCount: 1,
      },
    ],
    targetTemplateId: 'ironfist_forgehand',
    targetCount: 5,
    rewardXp: 13500,
    rewardGold: 3600,
    rewardItemId: 'ironfist_forge_hammer',
    rewardItemQty: 1,
  },
  {
    id: 'ironfist_warlord_bounty',
    title: 'Bounty on the Ironfist Warlord',
    minLevel: 32,
    story:
      'From the raised eastern stronghold, the Ironfist Warlord rallies brutes and smiths for a raid on Aetherport. Breach the central camp, topple the Warlord, and claim a frontier reward.',
    giverNpcId: 'npc-ironfist-scout',
    giver: 'Quartermaster Bram',
    turnInNpcId: 'npc-ironfist-scout',
    turnInNpc: 'Quartermaster Bram',
    zone: 'darkwood_forest',
    description:
      'Breach the Warlord Stronghold on the far east knoll, defeat the Ironfist Warlord, and report to Quartermaster Bram.',
    steps: [
      {
        id: 'if_wl_camp',
        type: 'go_to_location',
        title: 'Breach Central Encampment',
        instruction: 'Push past the palisade gates into the Central Encampment.',
        targetX: 608,
        targetZ: 1,
        targetFloor: 0,
        targetLabel: 'Central Camp',
        radius: 18,
        requiredCount: 1,
      },
      {
        id: 'if_wl_boss',
        type: 'kill_monsters',
        title: 'Defeat the Ironfist Warlord',
        instruction: 'Strike down the Ironfist Warlord inside the eastern Stronghold.',
        targetX: 649,
        targetZ: 1,
        targetFloor: 0,
        targetLabel: 'Warlord Stronghold',
        targetMonsterIds: ['ironfist_warlord'],
        requiredCount: 1,
      },
      {
        id: 'if_wl_return',
        type: 'talk_to_npc',
        title: 'Claim the Bounty',
        instruction: 'Return to Quartermaster Bram to claim your reward.',
        targetX: 535,
        targetZ: -9,
        targetFloor: 0,
        targetLabel: 'Quartermaster Bram',
        targetNpcId: 'npc-ironfist-scout',
        requiredCount: 1,
      },
    ],
    targetTemplateId: 'ironfist_warlord',
    targetCount: 1,
    rewardXp: 26000,
    rewardGold: 6800,
    rewardItemId: 'ironfist_girdle_plate',
    rewardItemQty: 1,
  },
];

// ── Outdoor Surface Map Builder ─────────────────────────────────────────────
export interface IronfistGridContext {
  setTile: (tx: number, tz: number, kind: TileKind, level?: -1 | 0 | 1, landmark?: string) => void;
  fillRect: (x1: number, z1: number, x2: number, z2: number, kind: TileKind, level?: -1 | 0 | 1, landmark?: string) => void;
  carveCorridor: (floor: FloorId, x1: number, z1: number, x2: number, z2: number, kind: TileKind, landmark: string, width?: number, level?: -1 | 0 | 1) => void;
}

function fillEllipse(
  ctx: IronfistGridContext,
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  kind: TileKind,
  level: -1 | 0 | 1,
  landmark: string
) {
  for (let tx = Math.floor(cx - rx); tx <= Math.ceil(cx + rx); tx++) {
    for (let tz = Math.floor(cz - rz); tz <= Math.ceil(cz + rz); tz++) {
      const dx = (tx - cx) / rx;
      const dz = (tz - cz) / rz;
      if (dx * dx + dz * dz <= 1.0) {
        ctx.setTile(tx, tz, kind, level, landmark);
      }
    }
  }
}

export function applyIronfistCamp(ctx: IronfistGridContext): void {
  // Keep desert east wall intact north of Darkwood Forest (tz < -55) and border it with Eastern Sea
  ctx.fillRect(266, -280, 269, -56, 'wall', 1, 'Desert Cliff');
  ctx.fillRect(270, -280, 340, -57, 'water', 0, 'Eastern Sea');

  // Natural rocky hills framing the north, east, and south edges of the camp valley
  ctx.fillRect(266, -56, 340, -51, 'wall', 1, 'Ironfist North Crag');
  ctx.fillRect(266, 48, 340, 55, 'wall', 1, 'Ironfist South Ridge');
  ctx.fillRect(334, -56, 340, 55, 'wall', 1, 'Ironfist East Escarpment');

  // Lush rolling highland floor (grass base with organic dirt/dry clearings)
  ctx.fillRect(266, -50, 333, 47, 'grass', 0, 'Ironfist Highlands');

  // Main Caravan Dirt Approach Road connecting straight east from Oathbreaker Bastion (tx 252, tz 0)
  // Cleanly breaches the legacy east border wall ONLY at tz: -2..2
  ctx.carveCorridor(0, 252, -1, 276, -1, 'dirt', 'Ironfist Approach Road', 4, 0);
  // Safe scout outpost clearing for Quartermaster Bram (tx 267, tz -5)
  ctx.fillRect(265, -7, 270, -3, 'dirt', 0, 'Scout Outpost');

  // Winding Outer Loop Dirt Road connecting every camp sub-zone
  ctx.carveCorridor(0, 276, -28, 276, 32, 'dirt', 'Outer Camp Trail', 3, 0);
  ctx.carveCorridor(0, 276, -28, 314, -28, 'dirt', 'Forge Trail', 3, 0);
  ctx.carveCorridor(0, 276, 30, 314, 30, 'dirt', 'Battlefield Trail', 3, 0);
  ctx.carveCorridor(0, 314, -28, 314, 30, 'dirt', 'Eastern Camp Trail', 3, 0);
  ctx.carveCorridor(0, 274, 0, 328, 0, 'dirt', 'Ironfist Main Road', 4, 0);

  // ── 1. Outer Camp Perimeter Rocky Outcrops & Scattered Trees ──
  const rockClusters: [number, number, number, number][] = [
    [274, -44, 278, -40],
    [273, 40, 278, 44],
    [296, -46, 301, -43],
    [298, 42, 304, 46],
    [289, -18, 291, -16],
    [288, 16, 290, 18],
  ];
  for (const [x1, z1, x2, z2] of rockClusters) {
    ctx.fillRect(x1, z1, x2, z2, 'wall', 1, 'Highland Boulder');
  }
  const treeCoords: [number, number][] = [
    [272, -36], [274, -20], [273, -12], [273, 12], [275, 22], [271, 36],
    [282, -45], [292, -44], [306, -46], [283, 44], [294, 45], [306, 44],
    [289, -10], [290, 9], [319, -45], [320, 42], [295, -24], [297, 22],
  ];
  for (const [tx, tz] of treeCoords) {
    ctx.setTile(tx, tz, 'tree', 0, 'Ironfist Pine');
  }

  // ── 2. Fenced Livestock & Supply Pen (North-West: tx 276..294, tz -40..-20) ──
  ctx.fillRect(276, -40, 294, -22, 'dirt', 0, 'Giant Livestock Pen');
  ctx.fillRect(278, -38, 292, -24, 'grass', 0, 'Giant Livestock Pen');
  // Small drinking pond for giant livestock
  fillEllipse(ctx, 282, -33, 3.2, 2.5, 'water', -1, 'Livestock Pond');
  // Wooden fence ring (leaves south gate wide open!)
  ctx.fillRect(276, -40, 294, -40, 'wall', 0, 'Livestock Fence');
  ctx.fillRect(276, -40, 276, -22, 'wall', 0, 'Livestock Fence');
  ctx.fillRect(294, -40, 294, -22, 'wall', 0, 'Livestock Fence');
  ctx.fillRect(276, -22, 282, -22, 'wall', 0, 'Livestock Fence');
  ctx.fillRect(288, -22, 294, -22, 'wall', 0, 'Livestock Fence');
  // Muddy path into corral
  ctx.fillRect(283, -24, 287, -20, 'dirt', 0, 'Pen Gate');

  // ── 3. Ruined Caravan Battlefield (South-West: tx 276..298, tz 20..42) ──
  fillEllipse(ctx, 286, 31, 12, 10, 'dirt', 0, 'Ruined Caravan Battlefield');
  fillEllipse(ctx, 288, 34, 6, 4.5, 'basalt', 0, 'Scorched Crater');
  // Chest pedestal clearly walkable
  ctx.fillRect(278, 32, 282, 36, 'dirt', 0, 'Battlefield Strongbox Spot');

  // ── 4. Giant Blacksmith Forge Yard (North-East: tx 300..328, tz -42..-18) ──
  fillEllipse(ctx, 314, -29, 14, 11, 'dirt', 0, 'Ironfist Blacksmith Forge');
  fillEllipse(ctx, 314, -29, 8, 6, 'basalt', 0, 'Smelter Slag Apron');
  // Forge pit cooling trough
  ctx.fillRect(306, -34, 309, -32, 'water', -1, 'Quench Trough');
  // Open-air stone forge hearth backing
  ctx.fillRect(318, -37, 322, -35, 'wall', 1, 'Giant Forge Hearth');
  // Chest pedestal walkable
  ctx.fillRect(320, -30, 324, -26, 'cobble', 0, 'Forge Coffer Spot');

  // ── 5. Hidden Boulder Passage & Secret Highland Shelf (NE cliff!) ──
  ctx.fillRect(322, -46, 332, -40, 'dirt', 0, 'Hidden Giant Stash Shelf');
  // Seal shelf completely on west, north, east, and south so only the cracked boulder unlocks it
  ctx.fillRect(321, -50, 321, -39, 'wall', 1, 'Cliff Boulder Wall');
  ctx.fillRect(321, -47, 333, -47, 'wall', 1, 'Cliff Boulder Wall');
  ctx.fillRect(333, -47, 333, -39, 'wall', 1, 'Cliff Boulder Wall');
  ctx.fillRect(322, -39, 323, -39, 'wall', 1, 'Cliff Boulder Wall');
  ctx.fillRect(325, -39, 332, -39, 'wall', 1, 'Cliff Boulder Wall');
  // Secret boulder tile (starts closed 'wall', opened via toggle_secret_passage)
  ctx.setTile(324, -39, 'wall', 0, 'Cracked Highland Boulder');
  ctx.fillRect(325, -44, 329, -41, 'cobble', 0, 'Secret Cache Pedestal');

  // ── 6. Giant Training Ground (South-East: tx 302..328, tz 18..42) ──
  fillEllipse(ctx, 314, 28, 12, 10, 'dirt', 0, 'Giant Sparring Ground');
  fillEllipse(ctx, 314, 28, 7.5, 6, 'cobble', 0, 'Sparring Ring');

  // ── 7. Guarded Central Giant Encampment (tx 293..316, tz -14..14) ──
  fillEllipse(ctx, 304, 0, 12, 14, 'dirt', 0, 'Ironfist Central Encampment');
  // Defensive timber palisade walls with WIDE West & East gates + North & South passes
  ctx.fillRect(292, -14, 292, -4, 'wall', 0, 'Camp Palisade');
  ctx.fillRect(292, 5, 292, 14, 'wall', 0, 'Camp Palisade');
  ctx.fillRect(316, -14, 316, -4, 'wall', 0, 'Camp Palisade');
  ctx.fillRect(316, 5, 316, 14, 'wall', 0, 'Camp Palisade');
  ctx.fillRect(292, -14, 301, -14, 'wall', 0, 'Camp Palisade');
  ctx.fillRect(307, -14, 316, -14, 'wall', 0, 'Camp Palisade');
  ctx.fillRect(292, 14, 301, 14, 'wall', 0, 'Camp Palisade');
  ctx.fillRect(307, 14, 316, 14, 'wall', 0, 'Camp Palisade');
  // Guarantee wide gate openings
  ctx.fillRect(291, -3, 294, 4, 'dirt', 0, 'West Camp Gate');
  ctx.fillRect(315, -3, 318, 4, 'dirt', 0, 'East Camp Gate');
  ctx.fillRect(302, -16, 306, -12, 'dirt', 0, 'North Camp Gate');
  ctx.fillRect(302, 12, 306, 16, 'dirt', 0, 'South Camp Gate');

  // ── 8. Warlord Stronghold (Raised Far East Command Knoll: tx 319..332, tz -10..10) ──
  ctx.fillRect(319, -10, 332, 10, 'basalt', 0, 'Warlord Stronghold');
  ctx.fillRect(321, -7, 331, 7, 'cobble', 1, 'Warlord Command Dais');
  // Smooth step entrance on west face of the dais
  ctx.fillRect(320, -2, 320, 2, 'stairs', 0, 'Stronghold Steps');
  // Defensive stone bastion flanking piers
  ctx.fillRect(318, -10, 319, -4, 'wall', 1, 'Stronghold Bastion');
  ctx.fillRect(318, 4, 319, 10, 'wall', 1, 'Stronghold Bastion');
  // Guarantee Warlord chest spot walkable
  ctx.fillRect(324, -2, 328, 2, 'cobble', 1, 'Warlord Chest Pedestal');
}

// ── Curated Outdoor Hunting Packs & Patrols (64+ Spawns + 1 Unique Boss) ─────
export interface IronfistSpawnDef {
  templateId: string;
  x: number;
  z: number;
  floor: FloorId;
}

interface CampPack {
  cx: number;
  cz: number;
  radius: number;
  members: string[];
}

const IRONFIST_PACKS: CampPack[] = [
  // Outer Perimeter (Lv. 20–25)
  { cx: 552, cz: -14, radius: 9, members: ['ironfist_giant', 'ironfist_giant', 'ember_wasp', 'ember_wasp'] },
  { cx: 552, cz: 16, radius: 9, members: ['ironfist_giant', 'ironfist_giant', 'ember_wasp'] },
  { cx: 568, cz: -6, radius: 10, members: ['ironfist_giant', 'ironfist_giant', 'ironfist_guard', 'ember_wasp'] },
  { cx: 572, cz: 18, radius: 9, members: ['ironfist_giant', 'ember_wasp', 'ember_wasp'] },
  { cx: 560, cz: -36, radius: 9, members: ['ironfist_giant', 'ember_wasp', 'ember_wasp'] },

  // Fenced Livestock & Supply Pen (NW, Lv. 21–26)
  { cx: 572, cz: -62, radius: 10, members: ['ironfist_giant', 'ironfist_giant', 'ironfist_guard', 'ember_wasp'] },
  { cx: 582, cz: -50, radius: 8, members: ['ironfist_giant', 'ember_wasp', 'ironfist_forgehand'] },

  // Ruined Caravan Battlefield (SW, Lv. 22–28)
  { cx: 568, cz: 62, radius: 11, members: ['pale_wisp', 'pale_wisp', 'ironfist_giant', 'ironfist_giant'] },
  { cx: 584, cz: 58, radius: 10, members: ['pale_wisp', 'ironfist_giant', 'ironfist_guard', 'ember_wasp'] },
  { cx: 576, cz: 76, radius: 8, members: ['pale_wisp', 'pale_wisp', 'ironfist_giant'] },

  // Giant Blacksmith Forge Yard (NE, Lv. 23–30)
  { cx: 618, cz: -58, radius: 10, members: ['ironfist_forgehand', 'ironfist_forgehand', 'ironfist_guard', 'ironfist_giant'] },
  { cx: 636, cz: -58, radius: 10, members: ['ironfist_forgehand', 'ironfist_forgehand', 'ironfist_brute', 'ember_wasp'] },
  { cx: 628, cz: -42, radius: 9, members: ['ironfist_forgehand', 'ironfist_guard', 'ironfist_giant'] },

  // Giant Training Ground (SE, Lv. 26–33)
  { cx: 624, cz: 52, radius: 10, members: ['ironfist_guard', 'ironfist_guard', 'ironfist_brute', 'ironfist_giant'] },
  { cx: 638, cz: 58, radius: 9, members: ['ironfist_brute', 'ironfist_guard', 'ironfist_forgehand'] },
  { cx: 616, cz: 68, radius: 8, members: ['ironfist_guard', 'ironfist_giant', 'pale_wisp'] },

  // Guarded Central Giant Encampment (Lv. 28–35)
  { cx: 598, cz: -8, radius: 9, members: ['ironfist_guard', 'ironfist_forgehand', 'ironfist_giant', 'ironfist_brute'] },
  { cx: 616, cz: -8, radius: 9, members: ['ironfist_guard', 'ironfist_brute', 'ironfist_forgehand'] },
  { cx: 608, cz: 10, radius: 10, members: ['ironfist_guard', 'ironfist_brute', 'ironfist_forgehand', 'ironfist_giant'] },
  { cx: 624, cz: 2, radius: 7, members: ['ironfist_guard', 'ironfist_brute'] },

  // Warlord Stronghold Terrace (Lv. 35–40 + Unique Boss)
  { cx: 649, cz: 1, radius: 8, members: ['ironfist_warlord', 'ironfist_brute', 'ironfist_guard', 'ironfist_guard'] },
];

export function buildIronfistSpawns(deps: {
  templates: Record<string, MonsterTemplate>;
  isWalkable: (x: number, z: number, floor: FloorId) => boolean;
  existingSpawns?: readonly { x: number; z: number; floor?: FloorId }[];
}): IronfistSpawnDef[] {
  const placed: IronfistSpawnDef[] = [];
  const existing = deps.existingSpawns ?? [];
  const minDistSq = 2.8 * 2.8;

  const isFree = (x: number, z: number) => {
    if (!deps.isWalkable(x, z, 0)) return false;
    // Keep Scout Outpost (Quartermaster Bram) clear
    if (Math.hypot(x - 535, z - -9) < 7) return false;
    for (const s of placed) {
      const dx = s.x - x;
      const dz = s.z - z;
      if (dx * dx + dz * dz < minDistSq) return false;
    }
    for (const e of existing) {
      if ((e.floor ?? 0) !== 0) continue;
      const dx = e.x - x;
      const dz = e.z - z;
      if (dx * dx + dz * dz < minDistSq) return false;
    }
    return true;
  };

  for (const pack of IRONFIST_PACKS) {
    let slotIdx = 0;
    for (const templateId of pack.members) {
      if (!deps.templates[templateId]) continue;
      let found: { x: number; z: number } | null = null;
      for (let attempt = 0; attempt < 30 && !found; attempt++) {
        const angle = slotIdx * 2.399963 + attempt * 0.62;
        const r =
          attempt === 0 && pack.members.length === 1
            ? 0
            : Math.min(pack.radius, 2.4 + (attempt % 5) * 1.9);
        const cx = Math.round((pack.cx + Math.cos(angle) * r) / 2) * 2 + 1;
        const cz = Math.round((pack.cz + Math.sin(angle) * r) / 2) * 2 + 1;
        if (isFree(cx, cz)) {
          found = { x: cx, z: cz };
        }
      }
      if (found) {
        placed.push({ templateId, x: found.x, z: found.z, floor: 0 });
      }
      slotIdx++;
    }
  }
  return placed;
}
