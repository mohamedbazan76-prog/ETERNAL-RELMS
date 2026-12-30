/**
 * CITY 3: AZRAKAR — The Sunken Sands (Premium-Only, Lv 40–128)
 *
 * Tile Bounds: tx 630..750, tz -272..-126 (world x 1260..1502, z -544..-250)
 * Safe Hub:    tx 644..694, tz -222..-174 (Sun-Pharaoh Temple, Oasis District,
 *              Desert Marketplace, Obelisk Plaza, Sandstone Villas, Bank, Depot, Inn)
 * Hunting:     Dunes of Ash & Twin Pyramids (Lv 41–94),
 *              Underground Tomb Network Floors -1..-3 (Lv 84–128, Khafren Boss)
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

export const AZRAKAR_BOUNDS: CityBounds = {
  id: 'azrakar',
  name: 'Azrakar',
  title: 'The Sunken Sands',
  minTx: 630,
  maxTx: 750,
  minTz: -272,
  maxTz: -126,
  safeMinTx: 644,
  safeMaxTx: 694,
  safeMinTz: -222,
  safeMaxTz: -174,
  spawnTx: 636,
  spawnTz: -198,
  recommendedLevel: 'Lv 40–128 · Premium',
  portZoneId: 'azrakar_city',
  portSubtitle: 'Sunken Sands · Pyramids & Tombs Lv 40–128 (Premium)',
  templeX: txToX(656),
  templeZ: tzToZ(-212),
};

export const AZRAKAR_ZONES: Record<string, ZoneInfo> = {
  azrakar_city: {
    id: 'azrakar_city',
    name: 'Azrakar Sunken Sands',
    subtitle: 'Premium Sandstone Capital · Oasis District, Sun Temple, Market, Bank & Depot',
    safeZone: true,
    recommendedLevel: 'Safe · Premium',
    colorHex: '#f97316',
    center: [txToX(669), tzToZ(-198)],
  },
  azrakar_dunes: {
    id: 'azrakar_dunes',
    name: 'Dunes & Twin Pyramids',
    subtitle: 'Sandstone Ruins, Obelisks, Scarabs & Pyramid Colossus (Premium)',
    safeZone: false,
    recommendedLevel: 'Lv 40–94',
    colorHex: '#ea580c',
    center: [txToX(718), tzToZ(-178)],
  },
  azrakar_tombs: {
    id: 'azrakar_tombs',
    name: 'Azrakar Underground Tombs',
    subtitle: 'Buried Pyramid Vaults & Pharaoh Khafren (Floors -1 to -3 · Premium)',
    safeZone: false,
    recommendedLevel: 'Lv 84–128',
    colorHex: '#b45309',
    center: [txToX(722), tzToZ(-244)],
  },
};

export const AZRAKAR_ITEMS: Record<string, ItemDef> = {
  azrakar_scarab_shell: makeLootItem('azrakar_scarab_shell', 'Gilded Scarab Carapace', 'rare', 480, 'Warm bronze shell prized by desert artificers.'),
  azrakar_sun_tablet: makeLootItem('azrakar_sun_tablet', 'Sunken Cartouche Tablet', 'epic', 1950, 'Inscribed sandstone tablet from the deep tomb vaults of Azrakar.'),
  azrakar_pharaoh_khopesh: makeGearItem({
    id: 'azrakar_pharaoh_khopesh',
    name: 'Sunfire Pharaoh Khopesh',
    category: 'weapon',
    subType: 'sword',
    slot: 'weapon',
    weaponSkill: 'sword',
    attack: 94,
    defense: 40,
    element: 'fire',
    range: 2.2,
    minLevel: 92,
    allowedVocations: ['knight'],
    rarity: 'legendary',
    sellValue: 20400,
    weight: 64,
    description: 'Curved desert scimitar glowing with the heat of buried solar braziers.',
  }),
  azrakar_anubis_rod: makeGearItem({
    id: 'azrakar_anubis_rod',
    name: 'Sunfire Obelisk Wand',
    category: 'weapon',
    subType: 'wand',
    slot: 'weapon',
    weaponSkill: 'magic',
    attack: 76,
    magicBonus: 11,
    manaBonus: 140,
    element: 'fire',
    range: 6.9,
    minLevel: 88,
    allowedVocations: ['sorcerer'],
    rarity: 'legendary',
    sellValue: 20100,
    weight: 27,
    description: 'Sandstone-and-gold wand channeling dry solar bursts.',
  }),
  azrakar_mirage_crossbow: makeGearItem({
    id: 'azrakar_mirage_crossbow',
    name: 'Dunesinger Crossbow',
    category: 'weapon',
    subType: 'crossbow',
    slot: 'weapon',
    weaponSkill: 'distance',
    attack: 92,
    element: 'fire',
    range: 8.4,
    minLevel: 86,
    allowedVocations: ['paladin'],
    twoHanded: true,
    rarity: 'epic',
    sellValue: 16200,
    weight: 48,
    description: 'Reinforced cedar-and-brass crossbow built for desert raids.',
  }),
  azrakar_sunward_helm: makeGearItem({
    id: 'azrakar_sunward_helm',
    name: 'Diadem of Khafren',
    category: 'head',
    subType: 'helmet',
    slot: 'head',
    armor: 12,
    magicBonus: 4,
    minLevel: 78,
    rarity: 'epic',
    sellValue: 12800,
    weight: 24,
    description: 'Cobra-crested sandstone crown recovered from Pharaoh Khafren.',
  }),
};

export const AZRAKAR_MONSTERS: Record<string, MonsterTemplate> = {
  azrakar_sand_jackal: makeCityMonster({
    id: 'azrakar_sand_jackal', name: 'Dune Jackal', level: 41, zone: 'azrakar_dunes',
    primaryColor: 0xc2410c, secondaryColor: 0xfdba74, accentColor: 0x451a03,
    lootTable: [{ itemId: 'azrakar_scarab_shell', chance: 0.48 }, { itemId: 'health_potion', chance: 0.36 }],
  }),
  azrakar_tomb_raider: makeCityMonster({
    id: 'azrakar_tomb_raider', name: 'Cursed Tomb Raider', level: 49, zone: 'azrakar_dunes', ranged: true,
    primaryColor: 0x78350f, secondaryColor: 0xf59e0b, accentColor: 0x1e293b,
    lootTable: [{ itemId: 'azrakar_scarab_shell', chance: 0.52 }, { itemId: 'mana_potion', chance: 0.36 }],
  }),
  azrakar_sunbound_mummy: makeCityMonster({
    id: 'azrakar_sunbound_mummy', name: 'Sunbound Mummy', level: 57, zone: 'azrakar_dunes', condition: 'poison',
    primaryColor: 0xd6d3d1, secondaryColor: 0xb45309, accentColor: 0x22c55e,
    lootTable: [{ itemId: 'azrakar_scarab_shell', chance: 0.58 }, { itemId: 'supreme_health_potion', chance: 0.32 }],
  }),
  azrakar_scarab_sentinel: makeCityMonster({
    id: 'azrakar_scarab_sentinel', name: 'Scarab Sentinel', level: 67, zone: 'azrakar_dunes',
    primaryColor: 0x92400e, secondaryColor: 0xfbbf24, accentColor: 0x38bdf8,
    lootTable: [{ itemId: 'azrakar_sun_tablet', chance: 0.2 }, { itemId: 'supreme_mana_potion', chance: 0.36 }],
  }),
  azrakar_anubis_priest: makeCityMonster({
    id: 'azrakar_anubis_priest', name: 'Anubis War-Priest', level: 78, zone: 'azrakar_dunes', isElite: true, ranged: true, element: 'fire',
    primaryColor: 0x1e293b, secondaryColor: 0xeab308, accentColor: 0xf97316,
    lootTable: [{ itemId: 'azrakar_sun_tablet', chance: 0.44 }, { itemId: 'azrakar_sunward_helm', chance: 0.08 }, { itemId: 'supreme_mana_potion', chance: 0.48 }],
  }),
  azrakar_pyramid_colossus: makeCityMonster({
    id: 'azrakar_pyramid_colossus', name: 'Pyramid Colossus', level: 94, zone: 'azrakar_dunes', isBoss: true, hpMult: 0.85,
    primaryColor: 0xa16207, secondaryColor: 0xfde68a, accentColor: 0xea580c,
    lootTable: [{ itemId: 'azrakar_sun_tablet', chance: 0.72 }, { itemId: 'azrakar_mirage_crossbow', chance: 0.14 }, { itemId: 'azrakar_sunward_helm', chance: 0.16 }, { itemId: 'supreme_health_potion', chance: 0.65 }],
  }),
  azrakar_cursed_vizier: makeCityMonster({
    id: 'azrakar_cursed_vizier', name: 'Cursed Vizier', level: 84, zone: 'azrakar_tombs', ranged: true,
    primaryColor: 0x451a03, secondaryColor: 0xf59e0b, accentColor: 0xf43f5e,
    lootTable: [{ itemId: 'azrakar_sun_tablet', chance: 0.38 }, { itemId: 'supreme_mana_potion', chance: 0.5 }],
  }),
  azrakar_obsidian_scorpion: makeCityMonster({
    id: 'azrakar_obsidian_scorpion', name: 'Obsidian Tomb Scorpion', level: 96, zone: 'azrakar_tombs', condition: 'poison',
    primaryColor: 0x0f172a, secondaryColor: 0xb45309, accentColor: 0x84cc16,
    lootTable: [{ itemId: 'azrakar_scarab_shell', chance: 0.68 }, { itemId: 'supreme_health_potion', chance: 0.52 }],
  }),
  azrakar_pharaoh_guard: makeCityMonster({
    id: 'azrakar_pharaoh_guard', name: 'Pharaoh’s Honor Guard', level: 106, zone: 'azrakar_tombs',
    primaryColor: 0x78350f, secondaryColor: 0xfbbf24, accentColor: 0x38bdf8,
    lootTable: [{ itemId: 'azrakar_sun_tablet', chance: 0.48 }, { itemId: 'azrakar_pharaoh_khopesh', chance: 0.06 }, { itemId: 'supreme_health_potion', chance: 0.58 }],
  }),
  azrakar_sunfire_sphinx: makeCityMonster({
    id: 'azrakar_sunfire_sphinx', name: 'Sunfire Sphinx', level: 114, zone: 'azrakar_tombs', isElite: true, ranged: true, element: 'fire',
    primaryColor: 0xb45309, secondaryColor: 0xfef08a, accentColor: 0xf97316,
    lootTable: [{ itemId: 'azrakar_sun_tablet', chance: 0.65 }, { itemId: 'azrakar_anubis_rod', chance: 0.1 }, { itemId: 'azrakar_mirage_crossbow', chance: 0.12 }, { itemId: 'supreme_mana_potion', chance: 0.68 }],
  }),
  azrakar_pharaoh_boss: makeCityMonster({
    id: 'azrakar_pharaoh_boss', name: 'Khafren, Sunken Pharaoh', level: 128, zone: 'azrakar_tombs', isBoss: true, element: 'fire',
    primaryColor: 0x451a03, secondaryColor: 0xf59e0b, accentColor: 0x38bdf8,
    lootTable: [{ itemId: 'azrakar_sun_tablet', chance: 0.95 }, { itemId: 'azrakar_pharaoh_khopesh', chance: 0.25 }, { itemId: 'azrakar_anubis_rod', chance: 0.25 }, { itemId: 'azrakar_mirage_crossbow', chance: 0.22 }, { itemId: 'azrakar_sunward_helm', chance: 0.28 }, { itemId: 'supreme_health_potion', chance: 0.85 }],
  }),
};

export const AZRAKAR_QUESTS: QuestDef[] = [
  {
    id: 'azrakar_twin_pyramids',
    title: 'Shadows of the Twin Pyramids',
    minLevel: 45,
    story: 'Golden beetles and mummies march out from Azrakar’s outer obelisks. Vizier Amun begs travelers to shatter the Pyramid Colossus.',
    giverNpcId: 'npc-azrakar-quest',
    giver: 'High Vizier Amun',
    turnInNpcId: 'npc-azrakar-quest',
    turnInNpc: 'High Vizier Amun',
    zone: 'azrakar_dunes',
    description: 'Slay 6 Sunbound Mummies and defeat the Pyramid Colossus in the southern ruins.',
    steps: [
      { id: 'azr_q1_mummy', type: 'kill_monsters', title: 'Dispel Sunbound Mummies', instruction: 'Defeat 6 Sunbound Mummies across the dunes.', targetX: txToX(710), targetZ: tzToZ(-188), targetFloor: 0, targetLabel: 'Dunes of Ash', targetMonsterIds: ['azrakar_sunbound_mummy'], requiredCount: 6 },
      { id: 'azr_q1_boss', type: 'kill_monsters', title: 'Topple the Pyramid Colossus', instruction: 'Defeat the Pyramid Colossus guarding the south pyramid.', targetX: txToX(722), targetZ: tzToZ(-150), targetFloor: 0, targetLabel: 'South Pyramid', targetMonsterIds: ['azrakar_pyramid_colossus'], requiredCount: 1 },
      { id: 'azr_q1_turnin', type: 'talk_to_npc', title: 'Return to High Vizier Amun', instruction: 'Report to the Sun-Pharaoh Temple in Azrakar.', targetX: txToX(656), targetZ: tzToZ(-212), targetFloor: 0, targetLabel: 'High Vizier Amun', targetNpcId: 'npc-azrakar-quest', requiredCount: 1 },
    ],
    targetTemplateId: 'azrakar_pyramid_colossus',
    targetCount: 1,
    rewardXp: 24000,
    rewardGold: 9200,
    rewardItemId: 'azrakar_sunward_helm',
    rewardItemQty: 1,
  },
  {
    id: 'azrakar_sunken_pharaoh',
    title: 'Tomb of the Sunken Pharaoh',
    minLevel: 88,
    story: 'Khafren, Sunken Pharaoh of Azrakar, awakens beneath the northern pyramid on Floor -3. Only legends dare claim his sunfire crown.',
    giverNpcId: 'npc-azrakar-quest',
    giver: 'High Vizier Amun',
    turnInNpcId: 'npc-azrakar-quest',
    turnInNpc: 'High Vizier Amun',
    zone: 'azrakar_tombs',
    description: 'Defeat 4 Pharaoh’s Honor Guards and vanquish Khafren, Sunken Pharaoh on Floor -3.',
    steps: [
      { id: 'azr_q2_guard', type: 'kill_monsters', title: 'Break Pharaoh’s Honor Guard', instruction: 'Defeat 4 Pharaoh’s Honor Guards inside the buried tombs.', targetX: txToX(718), targetZ: tzToZ(-236), targetFloor: -2, targetLabel: 'Buried Tombs -2', targetMonsterIds: ['azrakar_pharaoh_guard'], requiredCount: 4 },
      { id: 'azr_q2_boss', type: 'kill_monsters', title: 'Defeat Khafren, Sunken Pharaoh', instruction: 'Claim victory inside Floor -3 Pharaoh’s Vault.', targetX: txToX(722), targetZ: tzToZ(-244), targetFloor: -3, targetLabel: 'Khafren Vault -3', targetMonsterIds: ['azrakar_pharaoh_boss'], requiredCount: 1 },
      { id: 'azr_q2_turnin', type: 'talk_to_npc', title: 'Speak with High Vizier Amun', instruction: 'Return with the Sunken Cartouche to Azrakar.', targetX: txToX(656), targetZ: tzToZ(-212), targetFloor: 0, targetLabel: 'High Vizier Amun', targetNpcId: 'npc-azrakar-quest', requiredCount: 1 },
    ],
    targetTemplateId: 'azrakar_pharaoh_boss',
    targetCount: 1,
    rewardXp: 46000,
    rewardGold: 18000,
    rewardItemId: 'azrakar_anubis_rod',
    rewardItemQty: 1,
  },
];

export const AZRAKAR_LANDMARKS: WorldLandmark[] = [
  { id: 'azrakar_hub', name: 'Azrakar Sunken Sands', shortLabel: 'Azrakar', x: txToX(669), z: tzToZ(-198), floor: 0, zone: 'azrakar_city', category: 'harbor', levelHint: 'Safe · Oasis City' },
  { id: 'azrakar_dunes_lm', name: 'Twin Pyramids & Dunes', shortLabel: 'Twin Pyramids', x: txToX(718), z: tzToZ(-178), floor: 0, zone: 'azrakar_dunes', category: 'fort', levelHint: 'Hunt · Lv.40–94' },
  { id: 'azrakar_tombs_lm', name: 'Azrakar Tomb Network', shortLabel: 'Sunken Tombs', x: txToX(722), z: tzToZ(-244), floor: -1, zone: 'azrakar_tombs', category: 'boss', levelHint: 'Floors -1..-3 · Lv.84–128' },
];

export const AZRAKAR_NPCS: WorldNpcMarker[] = [
  { id: 'npc-captain-azrakar', name: 'Captain Rashid', role: 'Sandstone Pier Master', x: txToX(634), z: tzToZ(-198), floor: 0 },
  { id: 'npc-azrakar-quest', name: 'High Vizier Amun', role: 'Sun Temple Quests', x: txToX(656), z: tzToZ(-212), floor: 0 },
  { id: 'npc-azrakar-merchant', name: 'Trader Nadia', role: 'Desert Bazaar', x: txToX(656), z: tzToZ(-186), floor: 0 },
  { id: 'npc-azrakar-innkeeper', name: 'Host Karim', role: 'Oasis Lantern Inn', x: txToX(652), z: tzToZ(-178), floor: 0 },
  { id: 'npc-azrakar-banker', name: 'Treasurer Zayd', role: 'Golden Scarab Bank', x: txToX(680), z: tzToZ(-186), floor: 0 },
  { id: 'npc-azrakar-depot', name: 'Vaultkeeper Layla', role: 'Sandstone Depot', x: txToX(686), z: tzToZ(-186), floor: 0 },
  { id: 'npc-azrakar-trainer', name: 'Warden Tariq', role: 'Sun Guard Trainer', x: txToX(674), z: tzToZ(-198), floor: 0 },
  { id: 'npc-dummy-azrakar', name: 'Sandstone Dummy', role: 'Practice Dummy', x: txToX(677), z: tzToZ(-198), floor: 0 },
];

export const AZRAKAR_DIALOGUES: CityNpcDialogueSpec[] = [
  { id: 'npc-captain-azrakar', behavior: 'captain', cityId: 'azrakar', cityName: 'Azrakar', greeting: 'Welcome to the Golden Quay of Azrakar, traveler of the Sunken Sands!', keywords: ['hi', 'sail', 'passage', 'fee', 'bye'], topicReply: 'Our desert galleys sail smoothly across all Premium ports.' },
  { id: 'npc-azrakar-quest', behavior: 'quest', cityId: 'azrakar', cityName: 'Azrakar', greeting: 'The sun favors the bold inside Azrakar. Ask about quests or the buried pyramids.', keywords: ['hi', 'quests', 'pyramids', 'bye'], extraTopicKeyword: 'pyramid', topicReply: 'North of the dunes rests the Tomb Network (-1 to -3), sealed around Khafren, Sunken Pharaoh (Lv 128).' },
  { id: 'npc-azrakar-merchant', behavior: 'merchant', cityId: 'azrakar', cityName: 'Azrakar', greeting: 'Spices, potions, bolts, and sturdy desert steel at fair bazaar prices!', keywords: ['hi', 'trade', 'shop', 'buy', 'bye'], topicReply: 'Pharaoh relics are strictly loot-only — never offered by merchants.' },
  { id: 'npc-azrakar-innkeeper', behavior: 'innkeeper', cityId: 'azrakar', cityName: 'Azrakar', greeting: 'Cool oasis waters and fig cakes await! Ask to rest & heal anytime.', keywords: ['hi', 'inn', 'heal', 'rest', 'bye'], topicReply: 'Shade and mint tea restore HP, Mana, and Fed warmth.' },
  { id: 'npc-azrakar-banker', behavior: 'banker', cityId: 'azrakar', cityName: 'Azrakar', greeting: 'Golden Scarab Bank keeps every coin across all kingdoms.', keywords: ['hi', 'bank', 'balance', 'deposit', 'bye'], topicReply: 'Linked seamlessly to your account bank balance.' },
  { id: 'npc-azrakar-depot', behavior: 'depot', cityId: 'azrakar', cityName: 'Azrakar', greeting: 'Sandstone Depot guards your gear inside cool marble vaults.', keywords: ['hi', 'depot', 'locker', 'vault', 'bye'], topicReply: 'Retrieve stored relics from any city depot.' },
  { id: 'npc-azrakar-trainer', behavior: 'trainer', cityId: 'azrakar', cityName: 'Azrakar', greeting: 'Test your bolts and blades before stepping onto the Dunes of Ash.', keywords: ['hi', 'training', 'vocations', 'bye'], topicReply: 'Prepare fire resistance and supreme potions for the underground tomb bosses.' },
];

export const AZRAKAR_SIGNPOSTS: WorldSignpost[] = [
  { id: 'sign_azrakar_gate', tx: 642, tz: -198, x: txToX(642), z: tzToZ(-198), floor: 0, title: 'Azrakar — The Sunken Sands', body: 'Premium Desert Empire. Oasis district, Sun Temple, bazaar, bank & depot. East/South: Twin Pyramids (Lv 40–94). Northeast: Underground Tombs (-1..-3, Lv 84–128).' },
];

export const AZRAKAR_SECRET_PASSAGES: WorldSecretPassage[] = [
  { id: 'secret_azrakar_canopic', name: 'False Sandstone Hieroglyph', tx: 706, tz: -252, x: txToX(706), z: tzToZ(-252), floor: -1, hint: 'Warm dust blows out between carved cobra wings inside the first tomb chamber.' },
];

export const AZRAKAR_TREASURE_CHESTS: WorldTreasureChest[] = [
  { id: 'azrakar_pyramid_chest', name: 'Obsidian Scarab Coffer', tx: 728, tz: -146, x: txToX(728), z: tzToZ(-146), floor: 0, gold: 8400, items: [{ itemId: 'azrakar_sunward_helm', qty: 1 }, { itemId: 'supreme_health_potion', qty: 6 }] },
  { id: 'azrakar_tomb_secret_chest', name: 'Vizier’s Canopic Chest', tx: 702, tz: -256, x: txToX(702), z: tzToZ(-256), floor: -1, gold: 16500, items: [{ itemId: 'azrakar_mirage_crossbow', qty: 1 }, { itemId: 'supreme_mana_potion', qty: 8 }] },
];

export function applyAzrakarSurface(ctx: FiveCitiesSurfaceContext): void {
  buildCityOuterPerimeter(ctx, AZRAKAR_BOUNDS, 'sandstone', 'Red Sandstone Cliff', 'Dunes of Ash', -198);
  buildCityHubDistricts(ctx, AZRAKAR_BOUNDS, 'sandstone', 'cobble', -198, {
    castle: 'Pharaoh’s Sun Palace',
    temple: 'Obelisk Sun Temple',
    market: 'Desert Marketplace',
    bankDepot: 'Scarab Bank & Depot',
    guild: 'Archaeology Guild',
    inn: 'Oasis Lantern Inn',
    smith: 'Sunfire Forge',
    homes: 'Sandstone Villas',
  });
  // Oasis pool inside the city outskirts
  ctx.fillRect(700, -214, 708, -206, 'water', 0, 'Azrakar Oasis');
  ctx.carveCorridor(0, 695, -198, 738, -198, 'cobble', 'Obelisk Causeway', 3);
  ctx.carveCorridor(0, 720, -246, 720, -142, 'sandstone', 'Twin Pyramid Road', 2);
  // Southern Pyramid Ruin framing & Northern Tomb Pyramid
  ctx.buildWalledRoom(714, -158, 730, -142, 'north', 1, 'South Pyramid', 0, 'sandstone');
  ctx.buildWalledRoom(714, -252, 730, -236, 'south', 1, 'North Tomb Pyramid', 0, 'sandstone');
  ctx.setTile(722, -244, 'stairs', 0, 'North Tomb Pyramid');
  for (let tx = 700; tx <= 740; tx += 10) {
    ctx.setTile(tx, -216, 'tree', 0, 'Oasis Palm');
  }
}

export function applyAzrakarUnderground(ctx: FiveCitiesUndergroundContext): void {
  const net = 'azrakar_tombs';
  ctx.fillRectOn(-1, 700, -260, 738, -228, 'sandstone', 0, 'Sunken Tomb Hall');
  ctx.fillRectOn(-1, 698, -260, 705, -248, 'cobble', 0, 'Secret Canopic Chamber');
  ctx.setTileOn(-1, 706, -252, 'wall', 0, 'False Sandstone Hieroglyph');
  ctx.addStairLink({ id: 'azrakar_f0_f1', upperFloor: 0, lowerFloor: -1, tx: 722, tz: -244, exitOffsetTx: -1, label: 'Buried Tomb Descent', caveNetwork: net });
  ctx.fillRectOn(-2, 702, -258, 738, -222, 'sandstone', 0, 'Hall of Obelisks');
  ctx.addStairLink({ id: 'azrakar_f1_f2', upperFloor: -1, lowerFloor: -2, tx: 714, tz: -236, exitOffsetTx: 1, label: 'Hall of Obelisks Stairs', caveNetwork: net });
  ctx.fillRectOn(-3, 706, -258, 738, -226, 'sandstone', 0, 'Vault of Pharaoh Khafren');
  ctx.addStairLink({ id: 'azrakar_f2_f3', upperFloor: -2, lowerFloor: -3, tx: 722, tz: -242, exitOffsetTx: 1, label: 'Pharaoh Vault Descent', caveNetwork: net });
}

export const AZRAKAR_PACKS: CityPackSpawn[] = [
  { cx: txToX(708), cz: tzToZ(-192), floor: 0, radius: 10, members: ['azrakar_sand_jackal', 'azrakar_sand_jackal', 'azrakar_tomb_raider'] },
  { cx: txToX(724), cz: tzToZ(-186), floor: 0, radius: 10, members: ['azrakar_tomb_raider', 'azrakar_sunbound_mummy', 'azrakar_scarab_sentinel'] },
  { cx: txToX(714), cz: tzToZ(-164), floor: 0, radius: 10, members: ['azrakar_sunbound_mummy', 'azrakar_scarab_sentinel', 'azrakar_anubis_priest'] },
  { cx: txToX(722), cz: tzToZ(-150), floor: 0, radius: 9, members: ['azrakar_pyramid_colossus', 'azrakar_anubis_priest', 'azrakar_scarab_sentinel'] },
  { cx: txToX(716), cz: tzToZ(-236), floor: -1, radius: 10, members: ['azrakar_cursed_vizier', 'azrakar_obsidian_scorpion', 'azrakar_obsidian_scorpion'] },
  { cx: txToX(718), cz: tzToZ(-236), floor: -2, radius: 10, members: ['azrakar_pharaoh_guard', 'azrakar_pharaoh_guard', 'azrakar_sunfire_sphinx'] },
  { cx: txToX(722), cz: tzToZ(-244), floor: -3, radius: 10, members: ['azrakar_pharaoh_boss', 'azrakar_pharaoh_guard', 'azrakar_cursed_vizier'] },
];
