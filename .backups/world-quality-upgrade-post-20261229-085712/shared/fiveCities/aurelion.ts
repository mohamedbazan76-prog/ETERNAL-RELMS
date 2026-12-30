/**
 * CITY 1: AURELION — The Grand Capital (Premium-Only, Lv 10–138)
 *
 * Tile Bounds: tx 358..488, tz -274..-178 (world x 716..978, z -548..-354)
 * Safe Hub:    tx 368..418, tz -242..-198 (Royal Castle, Throne Room, Grand Market,
 *              Bank, Depot, Guild HQ, Weapon/Armor/Magic/Potion Shops, Inn, Residential,
 *              Training Grounds & Royal Guards)
 * Hunting:     Suncrest Plains (Lv 10–44), Gilded Watch Ruins (Lv 28–55),
 *              Royal Crypts Floors -1, -2, -3 (Lv 32–138, Emperor Aurelius Boss)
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

export const AURELION_BOUNDS: CityBounds = {
  id: 'aurelion',
  name: 'Aurelion',
  title: 'The Grand Capital',
  minTx: 358,
  maxTx: 488,
  minTz: -274,
  maxTz: -178,
  safeMinTx: 368,
  safeMaxTx: 418,
  safeMinTz: -242,
  safeMaxTz: -198,
  spawnTx: 363,
  spawnTz: -220,
  recommendedLevel: 'Lv 10–138 · Premium',
  portZoneId: 'aurelion_city',
  portSubtitle: 'Grand Capital · Royal Crypts Lv 10–138 (Premium)',
  templeX: txToX(380),
  templeZ: tzToZ(-232),
};

export const AURELION_ZONES: Record<string, ZoneInfo> = {
  aurelion_city: {
    id: 'aurelion_city',
    name: 'Aurelion Grand Capital',
    subtitle: 'Premium Royal Hub · Castle, Throne, Grand Market, Guild HQ, Bank & Depot',
    safeZone: true,
    recommendedLevel: 'Safe · Premium',
    colorHex: '#f59e0b',
    center: [txToX(393), tzToZ(-220)],
  },
  aurelion_plains: {
    id: 'aurelion_plains',
    name: 'Suncrest Plains',
    subtitle: 'Golden Royal Outskirts, Gilded Bandits & Sunspire Arch-Templar (Premium)',
    safeZone: false,
    recommendedLevel: 'Lv 10–44',
    colorHex: '#eab308',
    center: [txToX(448), tzToZ(-222)],
  },
  aurelion_crypts: {
    id: 'aurelion_crypts',
    name: 'Aurelion Royal Crypts',
    subtitle: 'Subterranean Marble Tombs & Emperor Aurelius (Floors -1 to -3 · Premium)',
    safeZone: false,
    recommendedLevel: 'Lv 32–138',
    colorHex: '#d97706',
    center: [txToX(462), tzToZ(-250)],
  },
};

export const AURELION_ITEMS: Record<string, ItemDef> = {
  aurelion_signet_scrap: makeLootItem('aurelion_signet_scrap', 'Gilded Signet Fragment', 'uncommon', 140, 'Broken crest recovered from bandits patrolling Aurelion plains.'),
  aurelion_suncrest_feather: makeLootItem('aurelion_suncrest_feather', 'Suncrest Griffin Feather', 'rare', 310, 'Radiant bronze-gold plume coveted by royal fletchers.'),
  aurelion_royal_seal: makeLootItem('aurelion_royal_seal', 'Imperial Aurelion Seal', 'epic', 1650, 'Stamped wax-and-gold crest taken from fallen royal commanders inside the crypts.'),
  aurelion_sovereign_claymore: makeGearItem({
    id: 'aurelion_sovereign_claymore',
    name: 'Sunspire Royal Claymore',
    category: 'weapon',
    subType: 'sword',
    slot: 'weapon',
    weaponSkill: 'sword',
    attack: 96,
    defense: 44,
    element: 'holy',
    range: 2.25,
    minLevel: 95,
    allowedVocations: ['knight'],
    twoHanded: true,
    rarity: 'legendary',
    sellValue: 21500,
    weight: 80,
    description: 'Ceremonial broadsword of Emperor Aurelius, blazing with sanctified sunlight.',
  }),
  aurelion_gilded_bow: makeGearItem({
    id: 'aurelion_gilded_bow',
    name: 'Crownwarden Longbow',
    category: 'weapon',
    subType: 'bow',
    slot: 'weapon',
    weaponSkill: 'distance',
    attack: 82,
    range: 8.2,
    minLevel: 70,
    allowedVocations: ['paladin'],
    twoHanded: true,
    rarity: 'epic',
    sellValue: 13200,
    weight: 42,
    description: 'Recurve yew bow strung with golden sinew for Aurelion royal marksmen.',
  }),
  aurelion_solar_scepter: makeGearItem({
    id: 'aurelion_solar_scepter',
    name: 'Solaris Archon Scepter',
    category: 'weapon',
    subType: 'wand',
    slot: 'weapon',
    weaponSkill: 'magic',
    attack: 68,
    magicBonus: 9,
    healingBonus: 14,
    manaBonus: 120,
    element: 'holy',
    range: 6.8,
    minLevel: 85,
    allowedVocations: ['sorcerer', 'druid'],
    rarity: 'legendary',
    sellValue: 18500,
    weight: 28,
    description: 'Crowned sunstone focus radiating restorative light and searing judgment.',
  }),
  aurelion_imperial_cuirass: makeGearItem({
    id: 'aurelion_imperial_cuirass',
    name: 'Imperial Sunplate Cuirass',
    category: 'armor',
    subType: 'armor',
    slot: 'armor',
    armor: 25,
    minLevel: 80,
    allowedVocations: ['knight', 'paladin'],
    rarity: 'legendary',
    sellValue: 15800,
    weight: 88,
    description: 'Fluted golden breastplate worn only by the Emperor’s inner guard.',
  }),
  aurelion_royal_signet_ring: makeGearItem({
    id: 'aurelion_royal_signet_ring',
    name: 'Ring of the Grand Capital',
    category: 'ring',
    subType: 'ring',
    slot: 'ring',
    armor: 3,
    magicBonus: 4,
    manaBonus: 65,
    minLevel: 45,
    rarity: 'epic',
    sellValue: 7600,
    weight: 4,
    description: 'Heirloom signet conferring regal poise to any champion of Aurelion.',
  }),
};

export const AURELION_MONSTERS: Record<string, MonsterTemplate> = {
  aurelion_gilded_bandit: makeCityMonster({
    id: 'aurelion_gilded_bandit', name: 'Gilded Bandit', level: 12, zone: 'aurelion_plains',
    primaryColor: 0x92400e, secondaryColor: 0xf59e0b, accentColor: 0xfef08a,
    lootTable: [
      { itemId: 'aurelion_signet_scrap', chance: 0.65 },
      { itemId: 'health_potion', chance: 0.34 },
      { itemId: 'mana_potion', chance: 0.24 },
    ],
  }),
  aurelion_rogue_halberdier: makeCityMonster({
    id: 'aurelion_rogue_halberdier', name: 'Rogue Halberdier', level: 16, zone: 'aurelion_plains',
    primaryColor: 0x78350f, secondaryColor: 0xd97706, accentColor: 0xfde68a,
    lootTable: [
      { itemId: 'aurelion_signet_scrap', chance: 0.62 },
      { itemId: 'health_potion', chance: 0.35 },
    ],
  }),
  aurelion_suncrest_griffin: makeCityMonster({
    id: 'aurelion_suncrest_griffin', name: 'Suncrest Griffin', level: 22, zone: 'aurelion_plains',
    primaryColor: 0xb45309, secondaryColor: 0xfbbf24, accentColor: 0xffffff,
    lootTable: [
      { itemId: 'aurelion_suncrest_feather', chance: 0.52 },
      { itemId: 'mana_potion', chance: 0.3 },
    ],
  }),
  aurelion_deserter_archer: makeCityMonster({
    id: 'aurelion_deserter_archer', name: 'Aurelion Deserter', level: 28, zone: 'aurelion_plains', ranged: true,
    primaryColor: 0x451a03, secondaryColor: 0xeab308, accentColor: 0xfef3c7,
    lootTable: [
      { itemId: 'aurelion_signet_scrap', chance: 0.55 },
      { itemId: 'aurelion_suncrest_feather', chance: 0.22 },
      { itemId: 'health_potion', chance: 0.35 },
    ],
  }),
  aurelion_plains_captain: makeCityMonster({
    id: 'aurelion_plains_captain', name: 'Royal Plains Captain', level: 35, zone: 'aurelion_plains', isElite: true,
    primaryColor: 0xd97706, secondaryColor: 0xfef08a, accentColor: 0x1e293b,
    lootTable: [
      { itemId: 'aurelion_signet_scrap', chance: 0.78 },
      { itemId: 'aurelion_royal_signet_ring', chance: 0.08 },
      { itemId: 'aurelion_gilded_bow', chance: 0.05 },
      { itemId: 'health_potion', chance: 0.5 },
    ],
  }),
  aurelion_sunspire_templar: makeCityMonster({
    id: 'aurelion_sunspire_templar', name: 'Sunspire Arch-Templar', level: 44, zone: 'aurelion_plains', isBoss: true, hpMult: 0.85,
    primaryColor: 0xf59e0b, secondaryColor: 0xfffbeb, accentColor: 0x7c2d12,
    lootTable: [
      { itemId: 'aurelion_royal_seal', chance: 0.45 },
      { itemId: 'aurelion_royal_signet_ring', chance: 0.16 },
      { itemId: 'aurelion_gilded_bow', chance: 0.12 },
      { itemId: 'mana_potion', chance: 0.55 },
    ],
  }),
  aurelion_crypt_squire: makeCityMonster({
    id: 'aurelion_crypt_squire', name: 'Crypt Squire', level: 32, zone: 'aurelion_crypts',
    primaryColor: 0x64748b, secondaryColor: 0xd97706, accentColor: 0xfde68a,
    lootTable: [
      { itemId: 'aurelion_signet_scrap', chance: 0.6 },
      { itemId: 'mana_potion', chance: 0.34 },
    ],
  }),
  aurelion_brass_golem: makeCityMonster({
    id: 'aurelion_brass_golem', name: 'Gilded Brass Golem', level: 46, zone: 'aurelion_crypts',
    primaryColor: 0x92400e, secondaryColor: 0xf59e0b, accentColor: 0x38bdf8,
    lootTable: [
      { itemId: 'aurelion_royal_seal', chance: 0.25 },
      { itemId: 'health_potion', chance: 0.45 },
    ],
  }),
  aurelion_cursed_royal_guard: makeCityMonster({
    id: 'aurelion_cursed_royal_guard', name: 'Cursed Royal Guard', level: 58, zone: 'aurelion_crypts',
    primaryColor: 0x334155, secondaryColor: 0xeab308, accentColor: 0xf87171,
    lootTable: [
      { itemId: 'aurelion_royal_seal', chance: 0.32 },
      { itemId: 'aurelion_gilded_bow', chance: 0.06 },
      { itemId: 'supreme_health_potion', chance: 0.35 },
    ],
  }),
  aurelion_gilded_revenant: makeCityMonster({
    id: 'aurelion_gilded_revenant', name: 'Gilded Revenant', level: 72, zone: 'aurelion_crypts', ranged: true,
    primaryColor: 0x1e293b, secondaryColor: 0xfbbf24, accentColor: 0xa78bfa,
    lootTable: [
      { itemId: 'aurelion_royal_seal', chance: 0.38 },
      { itemId: 'aurelion_imperial_cuirass', chance: 0.05 },
      { itemId: 'supreme_mana_potion', chance: 0.42 },
    ],
  }),
  aurelion_crowned_lich: makeCityMonster({
    id: 'aurelion_crowned_lich', name: 'Crowned Royal Lich', level: 92, zone: 'aurelion_crypts', isElite: true, ranged: true,
    primaryColor: 0x312e81, secondaryColor: 0xf59e0b, accentColor: 0xc084fc,
    lootTable: [
      { itemId: 'aurelion_royal_seal', chance: 0.72 },
      { itemId: 'aurelion_solar_scepter', chance: 0.09 },
      { itemId: 'aurelion_imperial_cuirass', chance: 0.1 },
      { itemId: 'supreme_mana_potion', chance: 0.58 },
    ],
  }),
  aurelion_emperor_boss: makeCityMonster({
    id: 'aurelion_emperor_boss', name: 'Emperor Aurelius the Undying', level: 138, zone: 'aurelion_crypts', isBoss: true, element: 'holy',
    primaryColor: 0x451a03, secondaryColor: 0xfbbf24, accentColor: 0xfef08a,
    lootTable: [
      { itemId: 'aurelion_royal_seal', chance: 0.95 },
      { itemId: 'aurelion_sovereign_claymore', chance: 0.25 },
      { itemId: 'aurelion_solar_scepter', chance: 0.22 },
      { itemId: 'aurelion_imperial_cuirass', chance: 0.26 },
      { itemId: 'aurelion_royal_signet_ring', chance: 0.3 },
      { itemId: 'supreme_health_potion', chance: 0.85 },
    ],
  }),
};

export const AURELION_QUESTS: QuestDef[] = [
  {
    id: 'aurelion_banner_reclaimed',
    title: 'Banners of the Grand Capital',
    minLevel: 12,
    story: 'Bandits and renegade captains have interrupted royal caravans across Suncrest Plains. Chancellor Aldemar asks champions to restore order outside Aurelion’s gates.',
    giverNpcId: 'npc-aurelion-quest',
    giver: 'Chancellor Aldemar',
    turnInNpcId: 'npc-aurelion-quest',
    turnInNpc: 'Chancellor Aldemar',
    zone: 'aurelion_plains',
    description: 'Defeat 6 Gilded Bandits and strike down the Sunspire Arch-Templar patrolling the eastern plains.',
    steps: [
      { id: 'aur_q1_bandits', type: 'kill_monsters', title: 'Clear Gilded Bandits', instruction: 'Defeat 6 Gilded Bandits on Suncrest Plains.', targetX: txToX(434), targetZ: tzToZ(-218), targetFloor: 0, targetLabel: 'Suncrest Plains', targetMonsterIds: ['aurelion_gilded_bandit'], requiredCount: 6 },
      { id: 'aur_q1_boss', type: 'kill_monsters', title: 'Defeat Sunspire Arch-Templar', instruction: 'Vanquish the rogue Sunspire Arch-Templar east of the city.', targetX: txToX(472), targetZ: tzToZ(-212), targetFloor: 0, targetLabel: 'Sunspire Watch', targetMonsterIds: ['aurelion_sunspire_templar'], requiredCount: 1 },
      { id: 'aur_q1_turnin', type: 'talk_to_npc', title: 'Report to Chancellor Aldemar', instruction: 'Return to Aurelion Royal Castle.', targetX: txToX(406), targetZ: tzToZ(-232), targetFloor: 0, targetLabel: 'Chancellor Aldemar', targetNpcId: 'npc-aurelion-quest', requiredCount: 1 },
    ],
    targetTemplateId: 'aurelion_sunspire_templar',
    targetCount: 1,
    rewardXp: 7800,
    rewardGold: 3200,
    rewardItemId: 'aurelion_royal_signet_ring',
    rewardItemQty: 1,
  },
  {
    id: 'aurelion_fallen_emperor',
    title: 'Crown of the Undying Emperor',
    minLevel: 75,
    story: 'Deep below Aurelion’s marble square, the seals of the Royal Crypts have cracked. Emperor Aurelius rises beneath golden dust.',
    giverNpcId: 'npc-aurelion-quest',
    giver: 'Chancellor Aldemar',
    turnInNpcId: 'npc-aurelion-quest',
    turnInNpc: 'Chancellor Aldemar',
    zone: 'aurelion_crypts',
    description: 'Descend into the Royal Crypts (-1 to -3), defeat 4 Crowned Royal Liches or Guards, and put Emperor Aurelius to rest.',
    steps: [
      { id: 'aur_q2_guards', type: 'kill_monsters', title: 'Purge Cursed Royal Guards', instruction: 'Defeat 5 Cursed Royal Guards inside the crypts.', targetX: txToX(442), targetZ: tzToZ(-244), targetFloor: -1, targetLabel: 'Royal Crypts -1', targetMonsterIds: ['aurelion_cursed_royal_guard', 'aurelion_gilded_revenant'], requiredCount: 5 },
      { id: 'aur_q2_boss', type: 'kill_monsters', title: 'Vanquish Emperor Aurelius', instruction: 'Enter Floor -3 Throne Vault and defeat Emperor Aurelius the Undying.', targetX: txToX(470), targetZ: tzToZ(-226), targetFloor: -3, targetLabel: 'Emperor Vault -3', targetMonsterIds: ['aurelion_emperor_boss'], requiredCount: 1 },
      { id: 'aur_q2_turnin', type: 'talk_to_npc', title: 'Claim Royal Commendation', instruction: 'Return the Imperial Seal to Chancellor Aldemar.', targetX: txToX(406), targetZ: tzToZ(-232), targetFloor: 0, targetLabel: 'Chancellor Aldemar', targetNpcId: 'npc-aurelion-quest', requiredCount: 1 },
    ],
    targetTemplateId: 'aurelion_emperor_boss',
    targetCount: 1,
    rewardXp: 42000,
    rewardGold: 16500,
    rewardItemId: 'aurelion_imperial_cuirass',
    rewardItemQty: 1,
  },
];

export const AURELION_LANDMARKS: WorldLandmark[] = [
  { id: 'aurelion_capital', name: 'Aurelion Grand Capital', shortLabel: 'Aurelion', x: txToX(393), z: tzToZ(-220), floor: 0, zone: 'aurelion_city', category: 'harbor', levelHint: 'Safe · Premium Capital' },
  { id: 'aurelion_castle', name: 'Royal Sunspire Castle', shortLabel: 'Sunspire Castle', x: txToX(406), z: tzToZ(-232), floor: 0, zone: 'aurelion_city', category: 'fort', levelHint: 'Safe · Throne & Quests' },
  { id: 'aurelion_plains_lm', name: 'Suncrest Plains', shortLabel: 'Suncrest Plains', x: txToX(448), z: tzToZ(-222), floor: 0, zone: 'aurelion_plains', category: 'fort', levelHint: 'Hunt · Lv.10–44' },
  { id: 'aurelion_crypt_lm', name: 'Aurelion Royal Crypts', shortLabel: 'Royal Crypts', x: txToX(462), z: tzToZ(-250), floor: -1, zone: 'aurelion_crypts', category: 'boss', levelHint: 'Floors -1..-3 · Lv.32–138' },
];

export const AURELION_NPCS: WorldNpcMarker[] = [
  { id: 'npc-captain-aurelion', name: 'Captain Valerius', role: 'Royal Harbor Master', x: txToX(361), z: tzToZ(-220), floor: 0 },
  { id: 'npc-aurelion-quest', name: 'Chancellor Aldemar', role: 'Grand Capital Quests', x: txToX(406), z: tzToZ(-232), floor: 0 },
  { id: 'npc-aurelion-merchant', name: 'Master Aurelia', role: 'Grand Market Outfitter', x: txToX(380), z: tzToZ(-210), floor: 0 },
  { id: 'npc-aurelion-innkeeper', name: 'Hostess Elena', role: 'Golden Crown Inn', x: txToX(376), z: tzToZ(-202), floor: 0 },
  { id: 'npc-aurelion-banker', name: 'Steward Cassian', role: 'Royal Treasury', x: txToX(404), z: tzToZ(-210), floor: 0 },
  { id: 'npc-aurelion-depot', name: 'Vaultmaster Dorn', role: 'Capital Depot', x: txToX(410), z: tzToZ(-210), floor: 0 },
  { id: 'npc-aurelion-trainer', name: 'Commander Marcus', role: 'Royal Training Grounds', x: txToX(398), z: tzToZ(-220), floor: 0 },
  { id: 'npc-aurelion-guard', name: 'Royal Guard Captain', role: 'Palace Guard', x: txToX(393), z: tzToZ(-224), floor: 0 },
  { id: 'npc-dummy-aurelion', name: 'Gilded Practice Dummy', role: 'Practice Dummy', x: txToX(401), z: tzToZ(-220), floor: 0 },
];

export const AURELION_DIALOGUES: CityNpcDialogueSpec[] = [
  { id: 'npc-captain-aurelion', behavior: 'captain', cityId: 'aurelion', cityName: 'Aurelion', greeting: 'Welcome to the Golden Quay of Aurelion!', keywords: ['hi', 'sail', 'passage', 'fee', 'bye'], topicReply: 'Our royal caravels connect every harbor across Eternal Realms.' },
  { id: 'npc-aurelion-quest', behavior: 'quest', cityId: 'aurelion', cityName: 'Aurelion', greeting: 'The Grand Capital honors your banner, champion. Ask about quests or the Royal Crypts.', keywords: ['hi', 'quests', 'crypt', 'bye'], extraTopicKeyword: 'crypt', topicReply: 'Beneath Sunspire Watch lies the Royal Crypts (-1 to -3), where Emperor Aurelius the Undying (Lv 138) slumbers.' },
  { id: 'npc-aurelion-merchant', behavior: 'merchant', cityId: 'aurelion', cityName: 'Aurelion', greeting: 'Finest steel, potions, runes, and provisions of Aurelion’s Grand Market!', keywords: ['hi', 'trade', 'shop', 'buy', 'bye'], topicReply: 'Rare monster drops and boss relics are strictly loot-only — never sold at my stall.' },
  { id: 'npc-aurelion-innkeeper', behavior: 'innkeeper', cityId: 'aurelion', cityName: 'Aurelion', greeting: 'Welcome to the Golden Crown Inn! Rest & heal anytime between royal campaigns.', keywords: ['hi', 'inn', 'heal', 'rest', 'bye'], topicReply: 'Golden hearth-bread restores health, mana, and Fed warmth immediately.' },
  { id: 'npc-aurelion-banker', behavior: 'banker', cityId: 'aurelion', cityName: 'Aurelion', greeting: 'Royal Treasury at your service — deposit or withdraw gold safely.', keywords: ['hi', 'bank', 'balance', 'deposit', 'bye'], topicReply: 'Gold deposited in the Royal Treasury stays linked across every city bank.' },
  { id: 'npc-aurelion-depot', behavior: 'depot', cityId: 'aurelion', cityName: 'Aurelion', greeting: 'Capital Vault Depot — access your permanent locker across all realms.', keywords: ['hi', 'depot', 'locker', 'vault', 'bye'], topicReply: 'Your stored gear and loot remain safe in any depot box worldwide.' },
  { id: 'npc-aurelion-trainer', behavior: 'trainer', cityId: 'aurelion', cityName: 'Aurelion', greeting: 'Hail! Spar at the gilded dummy or test your vocation against Suncrest Plains.', keywords: ['hi', 'training', 'vocations', 'bye'], topicReply: 'Knights hold the line, Paladins strike from range, Druids mend & summon nature, Sorcerers burst elementally.' },
  { id: 'npc-aurelion-guard', behavior: 'guard', cityId: 'aurelion', cityName: 'Aurelion', greeting: 'All is safe behind Aurelion’s golden walls. East Gate opens to Suncrest Plains (Lv 10–44).', keywords: ['hi', 'safety', 'gate', 'bye'], topicReply: 'Royal Crypt stairs lie northeast beyond Gilded Watch.' },
];

export const AURELION_SIGNPOSTS: WorldSignpost[] = [
  { id: 'sign_aurelion_gate', tx: 367, tz: -220, x: txToX(367), z: tzToZ(-220), floor: 0, title: 'Aurelion — The Grand Capital', body: 'Premium Safe Haven. Services: Royal Castle, Throne Room, Grand Market, Bank, Depot, Guild HQ, Inn, Training Grounds. East: Suncrest Plains (Lv 10–44) & Royal Crypts (-1..-3, Lv 32–138).' },
];

export const AURELION_SECRET_PASSAGES: WorldSecretPassage[] = [
  { id: 'secret_aurelion_treasury', name: 'Gilded Sarcophagus Seal', tx: 468, tz: -258, x: txToX(468), z: tzToZ(-258), floor: -1, hint: 'Faint golden draft slips past this carved marble panel in Aurelion Royal Crypts.' },
];

export const AURELION_TREASURE_CHESTS: WorldTreasureChest[] = [
  { id: 'aurelion_plains_chest', name: 'Sunspire Watch Coffer', tx: 472, tz: -204, x: txToX(472), z: tzToZ(-204), floor: 0, gold: 4500, items: [{ itemId: 'aurelion_royal_signet_ring', qty: 1 }, { itemId: 'health_potion', qty: 8 }] },
  { id: 'aurelion_crypt_secret_chest', name: 'Emperor’s Hidden Reliquary', tx: 474, tz: -258, x: txToX(474), z: tzToZ(-258), floor: -1, gold: 14500, items: [{ itemId: 'aurelion_gilded_bow', qty: 1 }, { itemId: 'supreme_mana_potion', qty: 8 }] },
];

export function applyAurelionSurface(ctx: FiveCitiesSurfaceContext): void {
  buildCityOuterPerimeter(ctx, AURELION_BOUNDS, 'grass', 'Aurelion Sea Cliff', 'Suncrest Plains', -220);
  buildCityHubDistricts(ctx, AURELION_BOUNDS, 'cobble', 'sandstone', -220, {
    castle: 'Royal Sunspire Castle',
    temple: 'Grand Cathedral of Dawn',
    market: 'Aurelion Grand Market',
    bankDepot: 'Royal Treasury & Depot',
    guild: 'Royal Guild HQ',
    inn: 'Golden Crown Inn',
    smith: 'Imperial Smithy',
    homes: 'Noble Estates',
  });
  // Eastern hunting ruins & reflecting moat
  ctx.fillRect(436, -244, 444, -236, 'water', 0, 'Suncrest Pond');
  ctx.buildWalledRoom(456, -258, 470, -244, 'west', 0, 'Royal Crypt Entrance', 0, 'cobble');
  ctx.carveCorridor(0, 419, -220, 476, -220, 'sandstone', 'Suncrest Highway', 3);
  ctx.carveCorridor(0, 452, -250, 452, -196, 'sandstone', 'Gilded Watch Road', 2);
  // Decorative perimeter trees & garden pillars
  for (let tx = 426; tx <= 480; tx += 9) {
    ctx.setTile(tx, -266, 'tree', 0, 'Suncrest Cypress');
    ctx.setTile(tx, -186, 'tree', 0, 'Suncrest Cypress');
  }
  ctx.setTile(462, -250, 'stairs', 0, 'Royal Crypt Entrance');
}

export function applyAurelionUnderground(ctx: FiveCitiesUndergroundContext): void {
  const net = 'aurelion_crypts';
  // Floor -1
  ctx.fillRectOn(-1, 434, -264, 478, -236, 'cobble', 0, 'Royal Crypts Hall');
  ctx.fillRectOn(-1, 469, -262, 476, -254, 'sandstone', 0, 'Secret Treasury Alcove');
  ctx.setTileOn(-1, 468, -258, 'wall', 0, 'Gilded Sarcophagus Seal');
  ctx.addStairLink({ id: 'aurelion_f0_f1', upperFloor: 0, lowerFloor: -1, tx: 462, tz: -250, exitOffsetTx: -1, label: 'Royal Crypts Descent', caveNetwork: net });
  // Floor -2
  ctx.fillRectOn(-2, 432, -260, 478, -222, 'cobble', 0, 'Imperial Catacombs');
  ctx.addStairLink({ id: 'aurelion_f1_f2', upperFloor: -1, lowerFloor: -2, tx: 444, tz: -242, exitOffsetTx: 1, label: 'Imperial Catacombs Stairs', caveNetwork: net });
  // Floor -3 (Emperor Aurelius Throne Vault)
  ctx.fillRectOn(-3, 444, -242, 478, -214, 'sandstone', 0, 'Throne Vault of Aurelius');
  ctx.addStairLink({ id: 'aurelion_f2_f3', upperFloor: -2, lowerFloor: -3, tx: 452, tz: -228, exitOffsetTx: 1, label: 'Emperor Vault Descent', caveNetwork: net });
}

export const AURELION_PACKS: CityPackSpawn[] = [
  { cx: txToX(432), cz: tzToZ(-218), floor: 0, radius: 10, members: ['aurelion_gilded_bandit', 'aurelion_gilded_bandit', 'aurelion_rogue_halberdier'] },
  { cx: txToX(448), cz: tzToZ(-204), floor: 0, radius: 10, members: ['aurelion_rogue_halberdier', 'aurelion_suncrest_griffin', 'aurelion_deserter_archer'] },
  { cx: txToX(468), cz: tzToZ(-230), floor: 0, radius: 10, members: ['aurelion_suncrest_griffin', 'aurelion_deserter_archer', 'aurelion_plains_captain'] },
  { cx: txToX(474), cz: tzToZ(-208), floor: 0, radius: 9, members: ['aurelion_sunspire_templar', 'aurelion_deserter_archer', 'aurelion_rogue_halberdier'] },
  { cx: txToX(446), cz: tzToZ(-250), floor: -1, radius: 10, members: ['aurelion_crypt_squire', 'aurelion_crypt_squire', 'aurelion_brass_golem'] },
  { cx: txToX(460), cz: tzToZ(-244), floor: -1, radius: 9, members: ['aurelion_brass_golem', 'aurelion_cursed_royal_guard'] },
  { cx: txToX(444), cz: tzToZ(-244), floor: -2, radius: 10, members: ['aurelion_cursed_royal_guard', 'aurelion_gilded_revenant', 'aurelion_gilded_revenant'] },
  { cx: txToX(468), cz: tzToZ(-232), floor: -2, radius: 9, members: ['aurelion_crowned_lich', 'aurelion_gilded_revenant'] },
  { cx: txToX(468), cz: tzToZ(-226), floor: -3, radius: 9, members: ['aurelion_emperor_boss', 'aurelion_cursed_royal_guard', 'aurelion_gilded_revenant'] },
];
