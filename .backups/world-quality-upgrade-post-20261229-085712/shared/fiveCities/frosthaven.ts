/**
 * CITY 4: FROSTHAVEN — The Northern Kingdom (Premium-Only, Lv 50–136)
 *
 * Tile Bounds: tx 358..488, tz -168..-68 (world x 716..978, z -336..-134)
 * Safe Hub:    tx 366..414, tz -132..-92 (Snowy Fortress, Frozen Harbor & Ships/Docks,
 *              Royal Castle, Ice Market, Blacksmith, Residential, Bank, Depot, Inn)
 * Hunting:     Frozen Lakes & Mountain Paths (Lv 53–108),
 *              Underground Glacier Caves Floors -1..-3 (Lv 98–136, Skadiir Boss)
 */

import type { ItemDef, MonsterTemplate, QuestDef, ZoneInfo } from '../gameData.ts';
import type {
  WorldLandmark,
  WorldNpcMarker,
  WorldSecretPassage,
  WorldSignpost,
  WorldTreasureChest,
} from '../worldGrid.ts';
import {
  buildCityHubDistricts,
  buildCityOuterPerimeter,
  makeCityMonster,
  makeGearItem,
  makeLootItem,
  txToX,
  tzToZ,
  type CityBounds,
  type CityNpcDialogueSpec,
  type CityPackSpawn,
  type FiveCitiesSurfaceContext,
  type FiveCitiesUndergroundContext,
} from './types.ts';

export const FROSTHAVEN_BOUNDS: CityBounds = {
  id: 'frosthaven',
  name: 'Frosthaven',
  title: 'The Northern Kingdom',
  minTx: 358,
  maxTx: 488,
  minTz: -168,
  maxTz: -68,
  safeMinTx: 366,
  safeMaxTx: 414,
  safeMinTz: -132,
  safeMaxTz: -92,
  spawnTx: 362,
  spawnTz: -112,
  recommendedLevel: 'Lv 50–136 · Premium',
  portZoneId: 'frosthaven_city',
  portSubtitle: 'Northern Kingdom · Glaciers Lv 50–136 (Premium)',
  templeX: txToX(378),
  templeZ: tzToZ(-122),
};

export const FROSTHAVEN_ZONES: Record<string, ZoneInfo> = {
  frosthaven_city: {
    id: 'frosthaven_city',
    name: 'Frosthaven Northern Kingdom',
    subtitle: 'Premium Snowy Fortress · Frozen Harbor, Royal Keep, Ice Market, Bank & Depot',
    safeZone: true,
    recommendedLevel: 'Safe · Premium',
    colorHex: '#0ea5e9',
    center: [txToX(390), tzToZ(-112)],
  },
  frosthaven_glaciers: {
    id: 'frosthaven_glaciers',
    name: 'Frosthaven Frozen Lakes',
    subtitle: 'Snowy Mountain Passes, Storm Mammoths & Dread-Knight (Premium)',
    safeZone: false,
    recommendedLevel: 'Lv 50–108',
    colorHex: '#38bdf8',
    center: [txToX(446), tzToZ(-118)],
  },
  frosthaven_caves: {
    id: 'frosthaven_caves',
    name: 'Underground Glacier Caves',
    subtitle: 'Deep Glacial Abyss & Skadiir, Glacier Sovereign (Floors -1 to -3 · Premium)',
    safeZone: false,
    recommendedLevel: 'Lv 98–136',
    colorHex: '#0284c7',
    center: [txToX(462), tzToZ(-148)],
  },
};

export const FROSTHAVEN_ITEMS: Record<string, ItemDef> = {
  frosthaven_ice_horn: makeLootItem('frosthaven_ice_horn', 'Glacial Mammoth Horn', 'rare', 620, 'Heavy curved ivory rimed with blue glacier frost.'),
  frosthaven_jarl_crest: makeLootItem('frosthaven_jarl_crest', 'Northern Kingdom Crest', 'epic', 2100, 'Iron-and-sapphire medallion carried by Frosthaven champions.'),
  frosthaven_glacier_halberd: makeGearItem({
    id: 'frosthaven_glacier_halberd',
    name: 'Frosthaven Sovereign Axe',
    category: 'weapon',
    subType: 'axe',
    slot: 'weapon',
    weaponSkill: 'axe',
    attack: 100,
    defense: 44,
    element: 'ice',
    range: 2.3,
    minLevel: 102,
    allowedVocations: ['knight'],
    twoHanded: true,
    rarity: 'legendary',
    sellValue: 23400,
    weight: 86,
    description: 'Colossal northern battle-axe forged inside the frozen fjord forge.',
  }),
  frosthaven_storm_bow: makeGearItem({
    id: 'frosthaven_storm_bow',
    name: 'Glacier Gale Longbow',
    category: 'weapon',
    subType: 'bow',
    slot: 'weapon',
    weaponSkill: 'distance',
    attack: 96,
    element: 'ice',
    range: 8.5,
    minLevel: 98,
    allowedVocations: ['paladin'],
    twoHanded: true,
    rarity: 'legendary',
    sellValue: 21800,
    weight: 42,
    description: 'Cryo-laced composite bow built for long-range blizzard hunts.',
  }),
  frosthaven_skadiir_staff: makeGearItem({
    id: 'frosthaven_skadiir_staff',
    name: 'Glacier Sovereign Staff',
    category: 'weapon',
    subType: 'rod',
    slot: 'weapon',
    weaponSkill: 'magic',
    attack: 78,
    magicBonus: 12,
    healingBonus: 14,
    manaBonus: 155,
    element: 'ice',
    range: 7.0,
    minLevel: 104,
    allowedVocations: ['druid', 'sorcerer'],
    rarity: 'legendary',
    sellValue: 22900,
    weight: 30,
    description: 'Crystalline scepter torn from the grasp of Skadiir.',
  }),
  frosthaven_royal_plate: makeGearItem({
    id: 'frosthaven_royal_plate',
    name: 'Northern Kingdom Warplate',
    category: 'armor',
    subType: 'armor',
    slot: 'armor',
    armor: 26,
    minLevel: 95,
    allowedVocations: ['knight', 'paladin'],
    rarity: 'legendary',
    sellValue: 19200,
    weight: 90,
    description: 'Fur-mantled glacial steel plate crafted for Frosthaven lords.',
  }),
};

export const FROSTHAVEN_MONSTERS: Record<string, MonsterTemplate> = {
  frosthaven_icebone_raider: makeCityMonster({
    id: 'frosthaven_icebone_raider', name: 'Icebone Raider', level: 53, zone: 'frosthaven_glaciers',
    primaryColor: 0x334155, secondaryColor: 0x7dd3fc, accentColor: 0xe0f2fe,
    lootTable: [{ itemId: 'frosthaven_ice_horn', chance: 0.45 }, { itemId: 'supreme_health_potion', chance: 0.35 }],
  }),
  frosthaven_glacier_stalker: makeCityMonster({
    id: 'frosthaven_glacier_stalker', name: 'Glacier Stalker', level: 63, zone: 'frosthaven_glaciers', ranged: true, element: 'ice',
    primaryColor: 0x0284c7, secondaryColor: 0xbae6fd, accentColor: 0xf8fafc,
    lootTable: [{ itemId: 'frosthaven_ice_horn', chance: 0.48 }, { itemId: 'supreme_mana_potion', chance: 0.38 }],
  }),
  frosthaven_berserker: makeCityMonster({
    id: 'frosthaven_berserker', name: 'Frosthaven Berserker', level: 73, zone: 'frosthaven_glaciers',
    primaryColor: 0x1e3a8a, secondaryColor: 0xcbd5e1, accentColor: 0x38bdf8,
    lootTable: [{ itemId: 'frosthaven_jarl_crest', chance: 0.25 }, { itemId: 'supreme_health_potion', chance: 0.45 }],
  }),
  frosthaven_storm_mammoth: makeCityMonster({
    id: 'frosthaven_storm_mammoth', name: 'Storm Mammoth', level: 83, zone: 'frosthaven_glaciers',
    primaryColor: 0x475569, secondaryColor: 0xe2e8f0, accentColor: 0x38bdf8,
    lootTable: [{ itemId: 'frosthaven_ice_horn', chance: 0.72 }, { itemId: 'frosthaven_royal_plate', chance: 0.05 }, { itemId: 'supreme_health_potion', chance: 0.52 }],
  }),
  frosthaven_jarl_champion: makeCityMonster({
    id: 'frosthaven_jarl_champion', name: 'Jarl’s Ice Champion', level: 95, zone: 'frosthaven_glaciers', isElite: true,
    primaryColor: 0x0c4a6e, secondaryColor: 0xf1f5f9, accentColor: 0x67e8f9,
    lootTable: [{ itemId: 'frosthaven_jarl_crest', chance: 0.55 }, { itemId: 'frosthaven_storm_bow', chance: 0.08 }, { itemId: 'supreme_mana_potion', chance: 0.55 }],
  }),
  frosthaven_dread_knight: makeCityMonster({
    id: 'frosthaven_dread_knight', name: 'Glacial Dread-Knight', level: 108, zone: 'frosthaven_glaciers', isBoss: true, hpMult: 0.85,
    primaryColor: 0x0f172a, secondaryColor: 0x38bdf8, accentColor: 0xf8fafc,
    lootTable: [{ itemId: 'frosthaven_jarl_crest', chance: 0.78 }, { itemId: 'frosthaven_glacier_halberd', chance: 0.14 }, { itemId: 'frosthaven_royal_plate', chance: 0.18 }, { itemId: 'supreme_health_potion', chance: 0.7 }],
  }),
  frosthaven_rime_basilisk: makeCityMonster({
    id: 'frosthaven_rime_basilisk', name: 'Rime Basilisk', level: 98, zone: 'frosthaven_caves', condition: 'slow',
    primaryColor: 0x0369a1, secondaryColor: 0x7dd3fc, accentColor: 0xa5f3fc,
    lootTable: [{ itemId: 'frosthaven_ice_horn', chance: 0.6 }, { itemId: 'supreme_mana_potion', chance: 0.56 }],
  }),
  frosthaven_cryo_banshee: makeCityMonster({
    id: 'frosthaven_cryo_banshee', name: 'Glacier Banshee', level: 109, zone: 'frosthaven_caves', ranged: true, element: 'ice',
    primaryColor: 0x1e40af, secondaryColor: 0xe0f2fe, accentColor: 0x22d3ee,
    lootTable: [{ itemId: 'frosthaven_jarl_crest', chance: 0.45 }, { itemId: 'supreme_mana_potion', chance: 0.62 }],
  }),
  frosthaven_pale_colossus: makeCityMonster({
    id: 'frosthaven_pale_colossus', name: 'Pale Glacier Colossus', level: 119, zone: 'frosthaven_caves', isElite: true,
    primaryColor: 0x475569, secondaryColor: 0xbae6fd, accentColor: 0x0ea5e9,
    lootTable: [{ itemId: 'frosthaven_jarl_crest', chance: 0.65 }, { itemId: 'frosthaven_royal_plate', chance: 0.14 }, { itemId: 'supreme_health_potion', chance: 0.66 }],
  }),
  frosthaven_abyss_drake: makeCityMonster({
    id: 'frosthaven_abyss_drake', name: 'Abyssal Ice-Drake', level: 127, zone: 'frosthaven_caves', ranged: true, element: 'ice',
    primaryColor: 0x082f49, secondaryColor: 0x38bdf8, accentColor: 0xf8fafc,
    lootTable: [{ itemId: 'frosthaven_jarl_crest', chance: 0.68 }, { itemId: 'frosthaven_skadiir_staff', chance: 0.08 }, { itemId: 'supreme_mana_potion', chance: 0.72 }],
  }),
  frosthaven_skadiir_boss: makeCityMonster({
    id: 'frosthaven_skadiir_boss', name: 'Skadiir, Glacier Sovereign', level: 136, zone: 'frosthaven_caves', isBoss: true, element: 'ice',
    primaryColor: 0x082f49, secondaryColor: 0xe0f2fe, accentColor: 0x38bdf8,
    lootTable: [{ itemId: 'frosthaven_jarl_crest', chance: 0.95 }, { itemId: 'frosthaven_glacier_halberd', chance: 0.25 }, { itemId: 'frosthaven_storm_bow', chance: 0.25 }, { itemId: 'frosthaven_skadiir_staff', chance: 0.25 }, { itemId: 'frosthaven_royal_plate', chance: 0.28 }, { itemId: 'supreme_health_potion', chance: 0.85 }],
  }),
};

export const FROSTHAVEN_QUESTS: QuestDef[] = [
  {
    id: 'frosthaven_frozen_passes',
    title: 'Clear the Frozen Passes',
    minLevel: 55,
    story: 'Raiders and storm mammoths threaten Frosthaven’s supply roads around the frozen lakes. High King Torvald requests seasoned blades.',
    giverNpcId: 'npc-frosthaven-quest',
    giver: 'High King Torvald',
    turnInNpcId: 'npc-frosthaven-quest',
    turnInNpc: 'High King Torvald',
    zone: 'frosthaven_glaciers',
    description: 'Defeat 5 Storm Mammoths and overthrow the Glacial Dread-Knight east of Frosthaven.',
    steps: [
      { id: 'frh_q1_mam', type: 'kill_monsters', title: 'Thin the Storm Mammoths', instruction: 'Defeat 5 Storm Mammoths across the frozen lakes.', targetX: txToX(442), targetZ: tzToZ(-108), targetFloor: 0, targetLabel: 'Frozen Lakes', targetMonsterIds: ['frosthaven_storm_mammoth'], requiredCount: 5 },
      { id: 'frh_q1_boss', type: 'kill_monsters', title: 'Slay Glacial Dread-Knight', instruction: 'Defeat the Glacial Dread-Knight on the eastern ridge.', targetX: txToX(470), targetZ: tzToZ(-96), targetFloor: 0, targetLabel: 'Dread Ridge', targetMonsterIds: ['frosthaven_dread_knight'], requiredCount: 1 },
      { id: 'frh_q1_turnin', type: 'talk_to_npc', title: 'Return to High King Torvald', instruction: 'Report inside Frosthaven Royal Keep.', targetX: txToX(378), targetZ: tzToZ(-122), targetFloor: 0, targetLabel: 'High King Torvald', targetNpcId: 'npc-frosthaven-quest', requiredCount: 1 },
    ],
    targetTemplateId: 'frosthaven_dread_knight',
    targetCount: 1,
    rewardXp: 31000,
    rewardGold: 11800,
    rewardItemId: 'frosthaven_royal_plate',
    rewardItemQty: 1,
  },
  {
    id: 'frosthaven_glacier_sovereign',
    title: 'Crown of the Underground Glacier',
    minLevel: 98,
    story: 'Skadiir, Glacier Sovereign, commands ancient ice-drakes from Floor -3 beneath Frosthaven. Descend through the Ice Caves and shatter his reign.',
    giverNpcId: 'npc-frosthaven-quest',
    giver: 'High King Torvald',
    turnInNpcId: 'npc-frosthaven-quest',
    turnInNpc: 'High King Torvald',
    zone: 'frosthaven_caves',
    description: 'Defeat 4 Abyssal Ice-Drakes and vanquish Skadiir, Glacier Sovereign on Floor -3.',
    steps: [
      { id: 'frh_q2_drake', type: 'kill_monsters', title: 'Hunt Abyssal Ice-Drakes', instruction: 'Defeat 4 Abyssal Ice-Drakes inside Underground Glacier Caves.', targetX: txToX(456), targetZ: tzToZ(-142), targetFloor: -2, targetLabel: 'Glacier Caves -2', targetMonsterIds: ['frosthaven_abyss_drake'], requiredCount: 4 },
      { id: 'frh_q2_boss', type: 'kill_monsters', title: 'Vanquish Skadiir', instruction: 'Defeat Skadiir, Glacier Sovereign on Floor -3.', targetX: txToX(462), targetZ: tzToZ(-148), targetFloor: -3, targetLabel: 'Skadiir Sanctum -3', targetMonsterIds: ['frosthaven_skadiir_boss'], requiredCount: 1 },
      { id: 'frh_q2_turnin', type: 'talk_to_npc', title: 'Return to High King Torvald', instruction: 'Bring word of Skadiir’s fall to Frosthaven.', targetX: txToX(378), targetZ: tzToZ(-122), targetFloor: 0, targetLabel: 'High King Torvald', targetNpcId: 'npc-frosthaven-quest', requiredCount: 1 },
    ],
    targetTemplateId: 'frosthaven_skadiir_boss',
    targetCount: 1,
    rewardXp: 52000,
    rewardGold: 21000,
    rewardItemId: 'frosthaven_glacier_halberd',
    rewardItemQty: 1,
  },
];

export const FROSTHAVEN_LANDMARKS: WorldLandmark[] = [
  { id: 'frosthaven_hub', name: 'Frosthaven Kingdom', shortLabel: 'Frosthaven', x: txToX(390), z: tzToZ(-112), floor: 0, zone: 'frosthaven_city', category: 'harbor', levelHint: 'Safe · Snowy Fortress' },
  { id: 'frosthaven_lakes_lm', name: 'Frozen Lakes & Passes', shortLabel: 'Frozen Lakes', x: txToX(446), z: tzToZ(-118), floor: 0, zone: 'frosthaven_glaciers', category: 'fort', levelHint: 'Hunt · Lv.50–108' },
  { id: 'frosthaven_caves_lm', name: 'Glacier Caves', shortLabel: 'Glacier Caves', x: txToX(462), z: tzToZ(-148), floor: -1, zone: 'frosthaven_caves', category: 'boss', levelHint: 'Floors -1..-3 · Lv.98–136' },
];

export const FROSTHAVEN_NPCS: WorldNpcMarker[] = [
  { id: 'npc-captain-frosthaven', name: 'Captain Bjorn', role: 'Ice Harbor Master', x: txToX(360), z: tzToZ(-112), floor: 0 },
  { id: 'npc-frosthaven-quest', name: 'High King Torvald', role: 'Northern Crown Quests', x: txToX(378), z: tzToZ(-122), floor: 0 },
  { id: 'npc-frosthaven-merchant', name: 'Smith Ingvar', role: 'Frosthaven Forge', x: txToX(378), z: tzToZ(-102), floor: 0 },
  { id: 'npc-frosthaven-innkeeper', name: 'Hostess Signe', role: 'Snowy Hearth Inn', x: txToX(374), z: tzToZ(-96), floor: 0 },
  { id: 'npc-frosthaven-banker', name: 'Steward Leif', role: 'Royal Ice Bank', x: txToX(400), z: tzToZ(-102), floor: 0 },
  { id: 'npc-frosthaven-depot', name: 'Vaultkeeper Helga', role: 'Fjord Vault Depot', x: txToX(406), z: tzToZ(-102), floor: 0 },
  { id: 'npc-frosthaven-trainer', name: 'Thane Gunnar', role: 'Fortress Trainer', x: txToX(395), z: tzToZ(-112), floor: 0 },
  { id: 'npc-dummy-frosthaven', name: 'Glacier Dummy', role: 'Practice Dummy', x: txToX(398), z: tzToZ(-112), floor: 0 },
];

export const FROSTHAVEN_DIALOGUES: CityNpcDialogueSpec[] = [
  { id: 'npc-captain-frosthaven', behavior: 'captain', cityId: 'frosthaven', cityName: 'Frosthaven', greeting: 'Welcome to the frozen harbor of Frosthaven, northernmost fortress of the Premium realms!', keywords: ['hi', 'sail', 'passage', 'fee', 'bye'], topicReply: 'Longships depart from here to every harbor across the sea.' },
  { id: 'npc-frosthaven-quest', behavior: 'quest', cityId: 'frosthaven', cityName: 'Frosthaven', greeting: 'Honor to the halls of Frosthaven! Ask about quests or the glacier caves.', keywords: ['hi', 'quests', 'glacier', 'bye'], extraTopicKeyword: 'glacier', topicReply: 'Northeast past the frozen lakes descends the Underground Glacier Caves (-1 to -3), ruled by Skadiir (Lv 136).' },
  { id: 'npc-frosthaven-merchant', behavior: 'merchant', cityId: 'frosthaven', cityName: 'Frosthaven', greeting: 'Northern steel, warm potions, arrows, and gear straight from Frosthaven’s hearth!', keywords: ['hi', 'trade', 'shop', 'buy', 'bye'], topicReply: 'Sovereign relics only drop in battle — never sold in shops.' },
  { id: 'npc-frosthaven-innkeeper', behavior: 'innkeeper', cityId: 'frosthaven', cityName: 'Frosthaven', greeting: 'Step inside out of the snowstorm! Ask to rest & heal anytime.', keywords: ['hi', 'inn', 'heal', 'rest', 'bye'], topicReply: 'Hot venison stew restores health, mana, and warmth instantly.' },
  { id: 'npc-frosthaven-banker', behavior: 'banker', cityId: 'frosthaven', cityName: 'Frosthaven', greeting: 'Royal Ice Bank holds your fortune securely across all cities.', keywords: ['hi', 'bank', 'balance', 'deposit', 'bye'], topicReply: 'Deposit or withdraw gold safely anytime.' },
  { id: 'npc-frosthaven-depot', behavior: 'depot', cityId: 'frosthaven', cityName: 'Frosthaven', greeting: 'Fjord Vault Depot keeps all your stored gear ready across the realms.', keywords: ['hi', 'depot', 'locker', 'vault', 'bye'], topicReply: 'Everything stored here is accessible from every city depot.' },
  { id: 'npc-frosthaven-trainer', behavior: 'trainer', cityId: 'frosthaven', cityName: 'Frosthaven', greeting: 'Warm your blade on the Glacier Dummy before tackling the mountain passes.', keywords: ['hi', 'training', 'vocations', 'bye'], topicReply: 'High-tier spells and supreme potions require Level 50+ — bring plenty!' },
];

export const FROSTHAVEN_SIGNPOSTS: WorldSignpost[] = [
  { id: 'sign_frosthaven_gate', tx: 365, tz: -112, x: txToX(365), z: tzToZ(-112), floor: 0, title: 'Frosthaven — The Northern Kingdom', body: 'Premium Snowy Fortress. Frozen harbor, royal keep, ice market, blacksmith, bank & depot. East: Frozen Lakes (Lv 50–108) & Underground Glacier Caves (-1..-3, Lv 98–136).' },
];

export const FROSTHAVEN_SECRET_PASSAGES: WorldSecretPassage[] = [
  { id: 'secret_frosthaven_icewall', name: 'Fractured Glacial Shelf', tx: 442, tz: -156, x: txToX(442), z: tzToZ(-156), floor: -1, hint: 'Frost mist whispers from a hairline crack in the north glacier wall.' },
];

export const FROSTHAVEN_TREASURE_CHESTS: WorldTreasureChest[] = [
  { id: 'frosthaven_lake_chest', name: 'Shipwrecked Jarl Coffer', tx: 472, tz: -86, x: txToX(472), z: tzToZ(-86), floor: 0, gold: 10500, items: [{ itemId: 'frosthaven_royal_plate', qty: 1 }, { itemId: 'supreme_health_potion', qty: 8 }] },
  { id: 'frosthaven_cave_secret_chest', name: 'Glacier Vault Cache', tx: 438, tz: -160, x: txToX(438), z: tzToZ(-160), floor: -1, gold: 18500, items: [{ itemId: 'frosthaven_storm_bow', qty: 1 }, { itemId: 'supreme_mana_potion', qty: 8 }] },
];

export function applyFrosthavenSurface(ctx: FiveCitiesSurfaceContext): void {
  buildCityOuterPerimeter(ctx, FROSTHAVEN_BOUNDS, 'grass', 'Glacial Sea Cliff', 'Frosthaven Snowfield', -112);
  buildCityHubDistricts(ctx, FROSTHAVEN_BOUNDS, 'cobble', 'sandstone', -112, {
    castle: 'Frosthaven Royal Keep',
    temple: 'Hall of Winter Kings',
    market: 'Ice-Covered Market',
    bankDepot: 'Royal Ice Bank & Depot',
    guild: 'Northern Warband HQ',
    inn: 'Snowy Hearth Inn',
    smith: 'Fjord Blacksmith',
    homes: 'Snowy Residences',
  });
  // Frozen Lakes east of the fortress
  ctx.fillRect(430, -132, 444, -120, 'water', 0, 'North Frozen Lake');
  ctx.fillRect(430, -98, 446, -86, 'water', 0, 'South Frozen Lake');
  ctx.carveCorridor(0, 415, -112, 476, -112, 'cobble', 'Mountain Pass Road', 3);
  ctx.carveCorridor(0, 460, -150, 460, -84, 'cobble', 'Glacier Ridge Path', 2);
  ctx.buildWalledRoom(454, -156, 470, -140, 'south', 0, 'Glacier Caves Entrance', 0, 'basalt');
  ctx.setTile(462, -148, 'stairs', 0, 'Glacier Caves Entrance');
  for (let tx = 422; tx <= 478; tx += 11) {
    ctx.setTile(tx, -162, 'tree', 0, 'Snow Pine');
    ctx.setTile(tx, -74, 'tree', 0, 'Snow Pine');
  }
}

export function applyFrosthavenUnderground(ctx: FiveCitiesUndergroundContext): void {
  const net = 'frosthaven_caves';
  ctx.fillRectOn(-1, 434, -162, 478, -132, 'basalt', 0, 'Upper Glacier Caves');
  ctx.fillRectOn(-1, 432, -164, 441, -152, 'cobble', 0, 'Hidden Glacier Shelf');
  ctx.setTileOn(-1, 442, -156, 'wall', 0, 'Fractured Glacial Shelf');
  ctx.addStairLink({ id: 'frosthaven_f0_f1', upperFloor: 0, lowerFloor: -1, tx: 462, tz: -148, exitOffsetTx: -1, label: 'Glacier Caves Descent', caveNetwork: net });
  ctx.fillRectOn(-2, 438, -160, 476, -128, 'basalt', 0, 'Deep Frozen Crevasse');
  ctx.addStairLink({ id: 'frosthaven_f1_f2', upperFloor: -1, lowerFloor: -2, tx: 452, tz: -140, exitOffsetTx: 1, label: 'Frozen Crevasse Stairs', caveNetwork: net });
  ctx.fillRectOn(-3, 444, -160, 478, -132, 'cobble', 0, 'Sanctum of Skadiir');
  ctx.addStairLink({ id: 'frosthaven_f2_f3', upperFloor: -2, lowerFloor: -3, tx: 462, tz: -146, exitOffsetTx: 1, label: 'Skadiir Sanctum Descent', caveNetwork: net });
}

export const FROSTHAVEN_PACKS: CityPackSpawn[] = [
  { cx: txToX(428), cz: tzToZ(-112), floor: 0, radius: 10, members: ['frosthaven_icebone_raider', 'frosthaven_icebone_raider', 'frosthaven_glacier_stalker'] },
  { cx: txToX(446), cz: tzToZ(-110), floor: 0, radius: 10, members: ['frosthaven_glacier_stalker', 'frosthaven_berserker', 'frosthaven_storm_mammoth'] },
  { cx: txToX(462), cz: tzToZ(-102), floor: 0, radius: 10, members: ['frosthaven_storm_mammoth', 'frosthaven_jarl_champion', 'frosthaven_berserker'] },
  { cx: txToX(472), cz: tzToZ(-94), floor: 0, radius: 9, members: ['frosthaven_dread_knight', 'frosthaven_jarl_champion', 'frosthaven_glacier_stalker'] },
  { cx: txToX(454), cz: tzToZ(-142), floor: -1, radius: 10, members: ['frosthaven_rime_basilisk', 'frosthaven_cryo_banshee', 'frosthaven_rime_basilisk'] },
  { cx: txToX(458), cz: tzToZ(-142), floor: -2, radius: 10, members: ['frosthaven_pale_colossus', 'frosthaven_abyss_drake', 'frosthaven_cryo_banshee'] },
  { cx: txToX(462), cz: tzToZ(-148), floor: -3, radius: 10, members: ['frosthaven_skadiir_boss', 'frosthaven_abyss_drake', 'frosthaven_pale_colossus'] },
];
