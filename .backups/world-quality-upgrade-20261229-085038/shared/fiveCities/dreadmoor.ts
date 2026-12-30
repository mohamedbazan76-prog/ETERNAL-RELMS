/**
 * CITY 5: DREADMOOR — The Cursed City (Premium-Only, Lv 65–149)
 *
 * Tile Bounds: tx 504..686, tz -116..50 (world x 1008..1374, z -232..102)
 * Safe Hub:    tx 516..570, tz -54..4 (Walled Lantern Sanctuary, Gothic Towers,
 *              Dark Marketplace, Bank, Depot, Alchemist/Smith, Tavern, Cathedral Court)
 * Hunting:     Haunted Streets, Abandoned Church, Graveyard & Ruined Castle (Lv 68–122),
 *              Underground Haunted Crypts & Demonic Abyss Floors -1..-3 (Lv 112–149, Malakor Boss)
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

export const DREADMOOR_BOUNDS: CityBounds = {
  id: 'dreadmoor',
  name: 'Dreadmoor',
  title: 'The Cursed City',
  minTx: 504,
  maxTx: 686,
  minTz: -116,
  maxTz: 50,
  safeMinTx: 516,
  safeMaxTx: 570,
  safeMinTz: -54,
  safeMaxTz: 4,
  spawnTx: 510,
  spawnTz: -25,
  recommendedLevel: 'Lv 65–149 · Premium',
  portZoneId: 'dreadmoor_city',
  portSubtitle: 'Cursed City · Dread Crypts Lv 65–149 (Premium)',
  templeX: txToX(530),
  templeZ: tzToZ(-40),
};

export const DREADMOOR_ZONES: Record<string, ZoneInfo> = {
  dreadmoor_city: {
    id: 'dreadmoor_city',
    name: 'Dreadmoor Sanctuary',
    subtitle: 'Premium Gothic Haven · Lantern Walls, Dark Market, Tavern, Bank & Depot',
    safeZone: true,
    recommendedLevel: 'Safe · Premium',
    colorHex: '#a855f7',
    center: [txToX(543), tzToZ(-25)],
  },
  dreadmoor_streets: {
    id: 'dreadmoor_streets',
    name: 'Haunted Streets & Graveyard',
    subtitle: 'Abandoned Churches, Ruined Gothic Castle & Dread Commander (Premium)',
    safeZone: false,
    recommendedLevel: 'Lv 65–122',
    colorHex: '#9333ea',
    center: [txToX(612), tzToZ(-28)],
  },
  dreadmoor_crypts: {
    id: 'dreadmoor_crypts',
    name: 'Dreadmoor Haunted Crypts',
    subtitle: 'Cursed Cathedrals, Demonic Passages & Malakor (Floors -1 to -3 · Premium)',
    safeZone: false,
    recommendedLevel: 'Lv 112–149',
    colorHex: '#dc2626',
    center: [txToX(638), tzToZ(-74)],
  },
};

export const DREADMOOR_ITEMS: Record<string, ItemDef> = {
  dreadmoor_cursed_bone: makeLootItem('dreadmoor_cursed_bone', 'Charred Cathedral Relic', 'rare', 740, 'Ash-blackened bone shard radiating cold dread.'),
  dreadmoor_demonic_sigil: makeLootItem('dreadmoor_demonic_sigil', 'Malakor’s Crimson Sigil', 'epic', 2600, 'Smoldering obsidian seal ripped from the fiends beneath Dreadmoor.'),
  dreadmoor_abyss_greatsword: makeGearItem({
    id: 'dreadmoor_abyss_greatsword',
    name: 'Malakor’s Dreadblade',
    category: 'weapon',
    subType: 'sword',
    slot: 'weapon',
    weaponSkill: 'sword',
    attack: 106,
    defense: 46,
    element: 'death',
    range: 2.35,
    minLevel: 120,
    allowedVocations: ['knight'],
    twoHanded: true,
    rarity: 'legendary',
    sellValue: 28500,
    weight: 86,
    description: 'Obsidian gothic greatsword thirsting in the darkness of Dreadmoor.',
  }),
  dreadmoor_soul_crossbow: makeGearItem({
    id: 'dreadmoor_soul_crossbow',
    name: 'Nightreaver Crossbow',
    category: 'weapon',
    subType: 'crossbow',
    slot: 'weapon',
    weaponSkill: 'distance',
    attack: 102,
    element: 'death',
    range: 8.6,
    minLevel: 118,
    allowedVocations: ['paladin'],
    twoHanded: true,
    rarity: 'legendary',
    sellValue: 26800,
    weight: 50,
    description: 'Gothic iron arbalest wrapped in warding silver.',
  }),
  dreadmoor_doom_scepter: makeGearItem({
    id: 'dreadmoor_doom_scepter',
    name: 'Scepter of the Cursed Spire',
    category: 'weapon',
    subType: 'wand',
    slot: 'weapon',
    weaponSkill: 'magic',
    attack: 82,
    magicBonus: 14,
    manaBonus: 175,
    element: 'death',
    range: 7.0,
    minLevel: 122,
    allowedVocations: ['sorcerer', 'druid'],
    rarity: 'legendary',
    sellValue: 27900,
    weight: 28,
    description: 'Crimson-ruby focus forged inside Dreadmoor’s cursed cathedral.',
  }),
  dreadmoor_phantom_mantle: makeGearItem({
    id: 'dreadmoor_phantom_mantle',
    name: 'Dreadmoor Sovereign Cloak',
    category: 'armor',
    subType: 'armor',
    slot: 'armor',
    armor: 20,
    magicBonus: 9,
    healingBonus: 14,
    manaBonus: 160,
    minLevel: 110,
    allowedVocations: ['sorcerer', 'druid'],
    rarity: 'legendary',
    sellValue: 22400,
    weight: 28,
    description: 'Heavy velvet war-mantle lined with spectral wards.',
  }),
};

export const DREADMOOR_MONSTERS: Record<string, MonsterTemplate> = {
  dreadmoor_moor_ghoul: makeCityMonster({
    id: 'dreadmoor_moor_ghoul', name: 'Moor Ghoul', level: 68, zone: 'dreadmoor_streets', condition: 'poison',
    primaryColor: 0x334155, secondaryColor: 0x6b21a8, accentColor: 0x4ade80,
    lootTable: [{ itemId: 'dreadmoor_cursed_bone', chance: 0.48 }, { itemId: 'supreme_health_potion', chance: 0.38 }],
  }),
  dreadmoor_plague_bellringer: makeCityMonster({
    id: 'dreadmoor_plague_bellringer', name: 'Plague Bellringer', level: 77, zone: 'dreadmoor_streets', ranged: true, condition: 'slow',
    primaryColor: 0x1e1b4b, secondaryColor: 0x94a3b8, accentColor: 0x22c55e,
    lootTable: [{ itemId: 'dreadmoor_cursed_bone', chance: 0.54 }, { itemId: 'supreme_mana_potion', chance: 0.44 }],
  }),
  dreadmoor_inquisitor: makeCityMonster({
    id: 'dreadmoor_inquisitor', name: 'Dread Inquisitor', level: 86, zone: 'dreadmoor_streets',
    primaryColor: 0x0f172a, secondaryColor: 0x991b1b, accentColor: 0xfef08a,
    lootTable: [{ itemId: 'dreadmoor_demonic_sigil', chance: 0.25 }, { itemId: 'supreme_health_potion', chance: 0.5 }],
  }),
  dreadmoor_spectral_horseman: makeCityMonster({
    id: 'dreadmoor_spectral_horseman', name: 'Spectral Horseman', level: 97, zone: 'dreadmoor_streets',
    primaryColor: 0x3b0764, secondaryColor: 0xc084fc, accentColor: 0x38bdf8,
    lootTable: [{ itemId: 'dreadmoor_cursed_bone', chance: 0.65 }, { itemId: 'supreme_mana_potion', chance: 0.55 }],
  }),
  dreadmoor_executioner: makeCityMonster({
    id: 'dreadmoor_executioner', name: 'Catacomb Executioner', level: 107, zone: 'dreadmoor_streets', isElite: true,
    primaryColor: 0x18181b, secondaryColor: 0x7f1d1d, accentColor: 0xf87171,
    lootTable: [{ itemId: 'dreadmoor_demonic_sigil', chance: 0.56 }, { itemId: 'dreadmoor_phantom_mantle', chance: 0.08 }, { itemId: 'supreme_health_potion', chance: 0.64 }],
  }),
  dreadmoor_knight_commander: makeCityMonster({
    id: 'dreadmoor_knight_commander', name: 'Dread Knight-Commander', level: 122, zone: 'dreadmoor_streets', isBoss: true, hpMult: 0.88,
    primaryColor: 0x09090b, secondaryColor: 0x9333ea, accentColor: 0xef4444,
    lootTable: [{ itemId: 'dreadmoor_demonic_sigil', chance: 0.82 }, { itemId: 'dreadmoor_soul_crossbow', chance: 0.14 }, { itemId: 'dreadmoor_phantom_mantle', chance: 0.18 }, { itemId: 'supreme_health_potion', chance: 0.72 }],
  }),
  dreadmoor_blood_acolyte: makeCityMonster({
    id: 'dreadmoor_blood_acolyte', name: 'Blood Cathedral Acolyte', level: 112, zone: 'dreadmoor_crypts', ranged: true, element: 'death',
    primaryColor: 0x450a0a, secondaryColor: 0xdc2626, accentColor: 0xfecaca,
    lootTable: [{ itemId: 'dreadmoor_demonic_sigil', chance: 0.45 }, { itemId: 'supreme_mana_potion', chance: 0.66 }],
  }),
  dreadmoor_bone_gargoyle: makeCityMonster({
    id: 'dreadmoor_bone_gargoyle', name: 'Obsidian Gargoyle', level: 121, zone: 'dreadmoor_crypts',
    primaryColor: 0x27272a, secondaryColor: 0x581c87, accentColor: 0xa855f7,
    lootTable: [{ itemId: 'dreadmoor_cursed_bone', chance: 0.72 }, { itemId: 'supreme_health_potion', chance: 0.68 }],
  }),
  dreadmoor_abyssal_warden: makeCityMonster({
    id: 'dreadmoor_abyssal_warden', name: 'Abyssal Crypt Warden', level: 132, zone: 'dreadmoor_crypts', isElite: true,
    primaryColor: 0x18181b, secondaryColor: 0x991b1b, accentColor: 0xc084fc,
    lootTable: [{ itemId: 'dreadmoor_demonic_sigil', chance: 0.7 }, { itemId: 'dreadmoor_abyss_greatsword', chance: 0.08 }, { itemId: 'supreme_health_potion', chance: 0.75 }],
  }),
  dreadmoor_arch_fiend: makeCityMonster({
    id: 'dreadmoor_arch_fiend', name: 'Dreadmoor Arch-Fiend', level: 142, zone: 'dreadmoor_crypts', ranged: true, element: 'fire',
    primaryColor: 0x450a0a, secondaryColor: 0xef4444, accentColor: 0xfbbf24,
    lootTable: [{ itemId: 'dreadmoor_demonic_sigil', chance: 0.8 }, { itemId: 'dreadmoor_doom_scepter', chance: 0.1 }, { itemId: 'dreadmoor_soul_crossbow', chance: 0.1 }, { itemId: 'supreme_mana_potion', chance: 0.8 }],
  }),
  dreadmoor_malakor_boss: makeCityMonster({
    id: 'dreadmoor_malakor_boss', name: 'Malakor, Lord of Dreadmoor', level: 149, zone: 'dreadmoor_crypts', isBoss: true, element: 'death',
    primaryColor: 0x09090b, secondaryColor: 0xdc2626, accentColor: 0xa855f7,
    lootTable: [{ itemId: 'dreadmoor_demonic_sigil', chance: 0.98 }, { itemId: 'dreadmoor_abyss_greatsword', chance: 0.28 }, { itemId: 'dreadmoor_soul_crossbow', chance: 0.28 }, { itemId: 'dreadmoor_doom_scepter', chance: 0.28 }, { itemId: 'dreadmoor_phantom_mantle', chance: 0.32 }, { itemId: 'supreme_health_potion', chance: 0.9 }],
  }),
};

export const DREADMOOR_QUESTS: QuestDef[] = [
  {
    id: 'dreadmoor_haunted_streets',
    title: 'Purge the Haunted Streets',
    minLevel: 70,
    story: 'Night has never left Dreadmoor’s ruined cathedral square. Inquisitor Ravena calls upon fearless hunters to break the Dread Knight-Commander.',
    giverNpcId: 'npc-dreadmoor-quest',
    giver: 'Sister Ravena',
    turnInNpcId: 'npc-dreadmoor-quest',
    turnInNpc: 'Sister Ravena',
    zone: 'dreadmoor_streets',
    description: 'Defeat 6 Spectral Horsemen or Inquisitors and slay the Dread Knight-Commander at the ruined castle.',
    steps: [
      { id: 'drm_q1_hors', type: 'kill_monsters', title: 'Clear Haunted Streets', instruction: 'Defeat 6 Dread Inquisitors or Spectral Horsemen.', targetX: txToX(608), targetZ: tzToZ(-18), targetFloor: 0, targetLabel: 'Haunted Streets', targetMonsterIds: ['dreadmoor_inquisitor', 'dreadmoor_spectral_horseman'], requiredCount: 6 },
      { id: 'drm_q1_boss', type: 'kill_monsters', title: 'Slay Dread Knight-Commander', instruction: 'Defeat the Dread Knight-Commander in the southeastern graveyard.', targetX: txToX(652), targetZ: tzToZ(18), targetFloor: 0, targetLabel: 'Ruined Castle', targetMonsterIds: ['dreadmoor_knight_commander'], requiredCount: 1 },
      { id: 'drm_q1_turnin', type: 'talk_to_npc', title: 'Return to Sister Ravena', instruction: 'Report inside Dreadmoor Sanctuary.', targetX: txToX(530), targetZ: tzToZ(-40), targetFloor: 0, targetLabel: 'Sister Ravena', targetNpcId: 'npc-dreadmoor-quest', requiredCount: 1 },
    ],
    targetTemplateId: 'dreadmoor_knight_commander',
    targetCount: 1,
    rewardXp: 38000,
    rewardGold: 14800,
    rewardItemId: 'dreadmoor_phantom_mantle',
    rewardItemQty: 1,
  },
  {
    id: 'dreadmoor_lord_malakor',
    title: 'Fall of Lord Malakor',
    minLevel: 115,
    story: 'Beneath the Cursed Cathedral waits Malakor, Lord of Dreadmoor (Lv 149) — ultimate ruler of the cursed passages.',
    giverNpcId: 'npc-dreadmoor-quest',
    giver: 'Sister Ravena',
    turnInNpcId: 'npc-dreadmoor-quest',
    turnInNpc: 'Sister Ravena',
    zone: 'dreadmoor_crypts',
    description: 'Vanquish 4 Dreadmoor Arch-Fiends and overthrow Malakor, Lord of Dreadmoor on Floor -3.',
    steps: [
      { id: 'drm_q2_fiend', type: 'kill_monsters', title: 'Banish Arch-Fiends', instruction: 'Defeat 4 Dreadmoor Arch-Fiends inside the Haunted Crypts.', targetX: txToX(632), targetZ: tzToZ(-68), targetFloor: -2, targetLabel: 'Haunted Crypts -2', targetMonsterIds: ['dreadmoor_arch_fiend'], requiredCount: 4 },
      { id: 'drm_q2_boss', type: 'kill_monsters', title: 'Defeat Malakor', instruction: 'Slay Malakor, Lord of Dreadmoor on Floor -3.', targetX: txToX(638), targetZ: tzToZ(-74), targetFloor: -3, targetLabel: 'Dread Sanctum -3', targetMonsterIds: ['dreadmoor_malakor_boss'], requiredCount: 1 },
      { id: 'drm_q2_turnin', type: 'talk_to_npc', title: 'Return to Sister Ravena', instruction: 'Bring the Crimson Sigil back to Dreadmoor Sanctuary.', targetX: txToX(530), targetZ: tzToZ(-40), targetFloor: 0, targetLabel: 'Sister Ravena', targetNpcId: 'npc-dreadmoor-quest', requiredCount: 1 },
    ],
    targetTemplateId: 'dreadmoor_malakor_boss',
    targetCount: 1,
    rewardXp: 68000,
    rewardGold: 26500,
    rewardItemId: 'dreadmoor_abyss_greatsword',
    rewardItemQty: 1,
  },
];

export const DREADMOOR_LANDMARKS: WorldLandmark[] = [
  { id: 'dreadmoor_hub', name: 'Dreadmoor Sanctuary', shortLabel: 'Dreadmoor', x: txToX(543), z: tzToZ(-25), floor: 0, zone: 'dreadmoor_city', category: 'harbor', levelHint: 'Safe · Gothic Haven' },
  { id: 'dreadmoor_streets_lm', name: 'Haunted Streets & Graveyard', shortLabel: 'Dread Graveyard', x: txToX(612), z: tzToZ(-28), floor: 0, zone: 'dreadmoor_streets', category: 'fort', levelHint: 'Hunt · Lv.65–122' },
  { id: 'dreadmoor_crypts_lm', name: 'Cursed Cathedral Crypts', shortLabel: 'Dread Crypts', x: txToX(638), z: tzToZ(-74), floor: -1, zone: 'dreadmoor_crypts', category: 'boss', levelHint: 'Floors -1..-3 · Lv.112–149' },
];

export const DREADMOOR_NPCS: WorldNpcMarker[] = [
  { id: 'npc-captain-dreadmoor', name: 'Captain Malrik', role: 'Black Harbor Master', x: txToX(508), z: tzToZ(-25), floor: 0 },
  { id: 'npc-dreadmoor-quest', name: 'Sister Ravena', role: 'Sanctuary Quests', x: txToX(530), z: tzToZ(-40), floor: 0 },
  { id: 'npc-dreadmoor-merchant', name: 'Merchant Vesper', role: 'Dark Market Trader', x: txToX(530), z: tzToZ(-12), floor: 0 },
  { id: 'npc-dreadmoor-innkeeper', name: 'Host Dorian', role: 'Lantern & Crow Tavern', x: txToX(526), z: tzToZ(-2), floor: 0 },
  { id: 'npc-dreadmoor-banker', name: 'Curator Orin', role: 'Obsidian Bank', x: txToX(556), z: tzToZ(-12), floor: 0 },
  { id: 'npc-dreadmoor-depot', name: 'Warden Silas', role: 'Crypt Vault Depot', x: txToX(562), z: tzToZ(-12), floor: 0 },
  { id: 'npc-dreadmoor-trainer', name: 'Knight Corvus', role: 'Sanctuary Trainer', x: txToX(548), z: tzToZ(-25), floor: 0 },
  { id: 'npc-dummy-dreadmoor', name: 'Gothic Practice Dummy', role: 'Practice Dummy', x: txToX(551), z: tzToZ(-25), floor: 0 },
];

export const DREADMOOR_DIALOGUES: CityNpcDialogueSpec[] = [
  { id: 'npc-captain-dreadmoor', behavior: 'captain', cityId: 'dreadmoor', cityName: 'Dreadmoor', greeting: 'Step softly on the blackened pier — welcome to Dreadmoor, the Cursed City.', keywords: ['hi', 'sail', 'passage', 'fee', 'bye'], topicReply: 'My ship sails back to safe harbors whenever you survive the crypts.' },
  { id: 'npc-dreadmoor-quest', behavior: 'quest', cityId: 'dreadmoor', cityName: 'Dreadmoor', greeting: 'The sanctuary lanterns hold the darkness back. Ask about quests or the cursed cathedral.', keywords: ['hi', 'quests', 'cathedral', 'bye'], extraTopicKeyword: 'cathedral', topicReply: 'Northeast stands the Cursed Cathedral descending to Malakor, Lord of Dreadmoor (Lv 149) on Floor -3.' },
  { id: 'npc-dreadmoor-merchant', behavior: 'merchant', cityId: 'dreadmoor', cityName: 'Dreadmoor', greeting: 'Supreme potions, heavy bolts, runes, and dark iron provisions!', keywords: ['hi', 'trade', 'shop', 'buy', 'bye'], topicReply: 'Dreadblade relics belong strictly to fallen bosses — never sold at my stall.' },
  { id: 'npc-dreadmoor-innkeeper', behavior: 'innkeeper', cityId: 'dreadmoor', cityName: 'Dreadmoor', greeting: 'A mug of spiced wine by the lantern hearth restores HP, Mana, and courage.', keywords: ['hi', 'inn', 'heal', 'rest', 'bye'], topicReply: 'Ask to rest & heal whenever the curse bites too deep.' },
  { id: 'npc-dreadmoor-banker', behavior: 'banker', cityId: 'dreadmoor', cityName: 'Dreadmoor', greeting: 'Obsidian Bank secures every piece of gold across all realms.', keywords: ['hi', 'bank', 'balance', 'deposit', 'bye'], topicReply: 'Protected even if you fall inside the deepest crypt.' },
  { id: 'npc-dreadmoor-depot', behavior: 'depot', cityId: 'dreadmoor', cityName: 'Dreadmoor', greeting: 'Crypt Vault Depot links directly to your global storage chest.', keywords: ['hi', 'depot', 'locker', 'vault', 'bye'], topicReply: 'Safe for every relic and trophy.' },
  { id: 'npc-dreadmoor-trainer', behavior: 'trainer', cityId: 'dreadmoor', cityName: 'Dreadmoor', greeting: 'Dreadmoor tests every vocation to its limit — Lv 120+ gear and team strategy shine here.', keywords: ['hi', 'training', 'vocations', 'bye'], topicReply: 'Bring supreme potions before stepping east of the lantern wall.' },
];

export const DREADMOOR_SIGNPOSTS: WorldSignpost[] = [
  { id: 'sign_dreadmoor_gate', tx: 515, tz: -25, x: txToX(515), z: tzToZ(-25), floor: 0, title: 'Dreadmoor — The Cursed City', body: 'Premium Gothic Endgame Realm. Safe lantern sanctuary with dark market, tavern, bank & depot. East: Haunted Streets & Ruined Castle (Lv 65–122). Northeast: Cursed Cathedral Crypts (-1..-3, Lv 112–149).' },
];

export const DREADMOOR_SECRET_PASSAGES: WorldSecretPassage[] = [
  { id: 'secret_dreadmoor_bellwall', name: 'Cracked Obsidian Confession Wall', tx: 616, tz: -82, x: txToX(616), z: tzToZ(-82), floor: -1, hint: 'Faint violet embers slip behind a hollow pillar in the first cursed passage.' },
];

export const DREADMOOR_TREASURE_CHESTS: WorldTreasureChest[] = [
  { id: 'dreadmoor_graveyard_chest', name: 'Gothic Reliquary Coffer', tx: 658, tz: 24, x: txToX(658), z: tzToZ(24), floor: 0, gold: 13500, items: [{ itemId: 'dreadmoor_phantom_mantle', qty: 1 }, { itemId: 'supreme_health_potion', qty: 10 }] },
  { id: 'dreadmoor_crypt_secret_chest', name: 'Arch-Fiend’s Forbidden Chest', tx: 610, tz: -88, x: txToX(610), z: tzToZ(-88), floor: -1, gold: 22000, items: [{ itemId: 'dreadmoor_soul_crossbow', qty: 1 }, { itemId: 'supreme_mana_potion', qty: 10 }] },
];

export function applyDreadmoorSurface(ctx: FiveCitiesSurfaceContext): void {
  buildCityOuterPerimeter(ctx, DREADMOOR_BOUNDS, 'basalt', 'Cursed Obsidian Cliff', 'Haunted Moor', -25);
  buildCityHubDistricts(ctx, DREADMOOR_BOUNDS, 'cobble', 'basalt', -25, {
    castle: 'Sanctuary Belfry',
    temple: 'Lantern Chapel',
    market: 'Dark Marketplace',
    bankDepot: 'Obsidian Bank & Depot',
    guild: 'Slayer’s Conclave',
    inn: 'Lantern & Crow Tavern',
    smith: 'Dread Ironworks',
    homes: 'Gothic Townhouses',
  });
  // Haunted streets, ruined castle, abandoned church & graveyard
  ctx.carveCorridor(0, 571, -25, 666, -25, 'cobble', 'Haunted High Street', 4);
  ctx.carveCorridor(0, 634, -84, 634, 28, 'cobble', 'Cursed Cathedral Way', 3);
  ctx.buildWalledRoom(642, 8, 664, 30, 'west', 1, 'Ruined Gothic Castle', 0, 'cobble');
  ctx.buildWalledRoom(624, -86, 652, -62, 'south', 1, 'Cursed Cathedral', 0, 'basalt');
  ctx.setTile(638, -74, 'stairs', 0, 'Cursed Cathedral');
  // Black moat around the graveyard
  ctx.fillRect(592, 6, 600, 22, 'water', 0, 'Stagnant Moor Pool');
  for (let tx = 582; tx <= 674; tx += 12) {
    ctx.setTile(tx, -104, 'tree', 0, 'Dead Moor Oak');
    ctx.setTile(tx, 38, 'tree', 0, 'Dead Moor Oak');
  }
}

export function applyDreadmoorUnderground(ctx: FiveCitiesUndergroundContext): void {
  const net = 'dreadmoor_crypts';
  ctx.fillRectOn(-1, 618, -94, 662, -52, 'basalt', 0, 'Haunted Crypt Passages');
  ctx.fillRectOn(-1, 606, -94, 615, -80, 'cobble', 0, 'Hidden Confession Vault');
  ctx.setTileOn(-1, 616, -82, 'wall', 0, 'Cracked Obsidian Confession Wall');
  ctx.addStairLink({ id: 'dreadmoor_f0_f1', upperFloor: 0, lowerFloor: -1, tx: 638, tz: -74, exitOffsetTx: -1, label: 'Cathedral Crypt Descent', caveNetwork: net });
  ctx.fillRectOn(-2, 616, -92, 664, -48, 'basalt', 0, 'Demonic Cloister');
  ctx.addStairLink({ id: 'dreadmoor_f1_f2', upperFloor: -1, lowerFloor: -2, tx: 628, tz: -66, exitOffsetTx: 1, label: 'Demonic Cloister Stairs', caveNetwork: net });
  ctx.fillRectOn(-3, 622, -92, 664, -54, 'basalt', 0, 'Throne of Malakor');
  ctx.addStairLink({ id: 'dreadmoor_f2_f3', upperFloor: -2, lowerFloor: -3, tx: 638, tz: -74, exitOffsetTx: 1, label: 'Malakor Sanctum Descent', caveNetwork: net });
}

export const DREADMOOR_PACKS: CityPackSpawn[] = [
  { cx: txToX(592), cz: tzToZ(-24), floor: 0, radius: 11, members: ['dreadmoor_moor_ghoul', 'dreadmoor_moor_ghoul', 'dreadmoor_plague_bellringer'] },
  { cx: txToX(612), cz: tzToZ(-18), floor: 0, radius: 11, members: ['dreadmoor_plague_bellringer', 'dreadmoor_inquisitor', 'dreadmoor_spectral_horseman'] },
  { cx: txToX(632), cz: tzToZ(10), floor: 0, radius: 11, members: ['dreadmoor_spectral_horseman', 'dreadmoor_executioner', 'dreadmoor_inquisitor'] },
  { cx: txToX(652), cz: tzToZ(18), floor: 0, radius: 10, members: ['dreadmoor_knight_commander', 'dreadmoor_executioner', 'dreadmoor_spectral_horseman'] },
  { cx: txToX(632), cz: tzToZ(-66), floor: -1, radius: 11, members: ['dreadmoor_blood_acolyte', 'dreadmoor_bone_gargoyle', 'dreadmoor_blood_acolyte'] },
  { cx: txToX(634), cz: tzToZ(-68), floor: -2, radius: 11, members: ['dreadmoor_abyssal_warden', 'dreadmoor_arch_fiend', 'dreadmoor_bone_gargoyle'] },
  { cx: txToX(638), cz: tzToZ(-74), floor: -3, radius: 10, members: ['dreadmoor_malakor_boss', 'dreadmoor_arch_fiend', 'dreadmoor_abyssal_warden'] },
];
