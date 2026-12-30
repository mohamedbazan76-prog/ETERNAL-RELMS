/**
 * CITY 2: SYLVARIS — The Emerald City (Premium-Only, Lv 20–118)
 *
 * Tile Bounds: tx 504..622, tz -272..-126 (world x 1008..1246, z -544..-250)
 * Safe Hub:    tx 518..568, tz -222..-174 (Giant Living Worldtrees, Elevated Bridges,
 *              Emerald River & Waterfalls, Nature Shrines, Druid Guild, Herbalist,
 *              Bank, Depot, Inn, Treehouse District)
 * Hunting:     Emerald Glade & Whispering Rivers (Lv 21–64),
 *              Underground Roots & Elven Ruins Floors -1..-3 (Lv 48–118, Sylvaen Boss)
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

export const SYLVARIS_BOUNDS: CityBounds = {
  id: 'sylvaris',
  name: 'Sylvaris',
  title: 'The Emerald City',
  minTx: 504,
  maxTx: 622,
  minTz: -272,
  maxTz: -126,
  safeMinTx: 518,
  safeMaxTx: 568,
  safeMinTz: -222,
  safeMaxTz: -174,
  spawnTx: 510,
  spawnTz: -198,
  recommendedLevel: 'Lv 20–118 · Premium',
  portZoneId: 'sylvaris_city',
  portSubtitle: 'Emerald City · Living Roots Lv 20–118 (Premium)',
  templeX: txToX(530),
  templeZ: tzToZ(-212),
};

export const SYLVARIS_ZONES: Record<string, ZoneInfo> = {
  sylvaris_city: {
    id: 'sylvaris_city',
    name: 'Sylvaris Emerald City',
    subtitle: 'Premium Elven Canopy · Worldtree Plaza, Druid Shrines, Herbalist, Bank & Depot',
    safeZone: true,
    recommendedLevel: 'Safe · Premium',
    colorHex: '#10b981',
    center: [txToX(543), tzToZ(-198)],
  },
  sylvaris_glade: {
    id: 'sylvaris_glade',
    name: 'Emerald Glade & Ruins',
    subtitle: 'Ancient Rivers, Waterfalls, Elven Ruins & Verdant Warden (Premium)',
    safeZone: false,
    recommendedLevel: 'Lv 20–64',
    colorHex: '#059669',
    center: [txToX(588), tzToZ(-178)],
  },
  sylvaris_roots: {
    id: 'sylvaris_roots',
    name: 'Underground Roots of Sylvaris',
    subtitle: 'Deep Living Caverns & Avatar of the Worldtree (Floors -1 to -3 · Premium)',
    safeZone: false,
    recommendedLevel: 'Lv 48–118',
    colorHex: '#047857',
    center: [txToX(596), tzToZ(-244)],
  },
};

export const SYLVARIS_ITEMS: Record<string, ItemDef> = {
  sylvaris_amber_sap: makeLootItem('sylvaris_amber_sap', 'Emerald Heartwood Sap', 'uncommon', 190, 'Luminous resin harvested from Sylvaris ancient barkbacks.'),
  sylvaris_elven_relic: makeLootItem('sylvaris_elven_relic', 'Verdant Rune Fragment', 'rare', 420, 'Moss-etched elven glyph recovered from the underground roots.'),
  sylvaris_worldtree_seed: makeLootItem('sylvaris_worldtree_seed', 'Worldtree Star-Seed', 'epic', 1800, 'Pulsing emerald core guarded by Sylvaen deep below the city.'),
  sylvaris_emerald_staff: makeGearItem({
    id: 'sylvaris_emerald_staff',
    name: 'Worldtree Verdant Staff',
    category: 'weapon',
    subType: 'rod',
    slot: 'weapon',
    weaponSkill: 'magic',
    attack: 74,
    magicBonus: 11,
    healingBonus: 18,
    manaBonus: 145,
    element: 'earth',
    range: 7.0,
    minLevel: 85,
    allowedVocations: ['druid'],
    rarity: 'legendary',
    sellValue: 19800,
    weight: 26,
    description: 'Living staff braided from Worldtree roots; amplifies nature healing and earth storms.',
  }),
  sylvaris_canopy_bow: makeGearItem({
    id: 'sylvaris_canopy_bow',
    name: 'Whisperleaf Longbow',
    category: 'weapon',
    subType: 'bow',
    slot: 'weapon',
    weaponSkill: 'distance',
    attack: 88,
    element: 'earth',
    range: 8.4,
    minLevel: 78,
    allowedVocations: ['paladin'],
    twoHanded: true,
    rarity: 'epic',
    sellValue: 14600,
    weight: 38,
    description: 'Elven bow whose arrow-flight hums like wind through emerald canopy.',
  }),
  sylvaris_nature_cloak: makeGearItem({
    id: 'sylvaris_nature_cloak',
    name: 'Mantle of the Emerald Grove',
    category: 'armor',
    subType: 'armor',
    slot: 'armor',
    armor: 16,
    magicBonus: 7,
    healingBonus: 15,
    manaBonus: 130,
    minLevel: 72,
    allowedVocations: ['druid', 'sorcerer'],
    rarity: 'epic',
    sellValue: 11200,
    weight: 26,
    description: 'Woven moon-leaf mantle steeped in restorative shrine waters.',
  }),
  sylvaris_thorn_blade: makeGearItem({
    id: 'sylvaris_thorn_blade',
    name: 'Sylvan Thornfang Blade',
    category: 'weapon',
    subType: 'sword',
    slot: 'weapon',
    weaponSkill: 'sword',
    attack: 74,
    defense: 34,
    element: 'earth',
    range: 2.15,
    minLevel: 54,
    allowedVocations: ['knight'],
    rarity: 'epic',
    sellValue: 7400,
    weight: 56,
    description: 'Curved emerald-tempered blade prized by Elven wardens.',
  }),
};

export const SYLVARIS_MONSTERS: Record<string, MonsterTemplate> = {
  sylvaris_thorn_sprite: makeCityMonster({
    id: 'sylvaris_thorn_sprite', name: 'Thorn Sprite', level: 21, zone: 'sylvaris_glade', ranged: true, element: 'earth',
    primaryColor: 0x10b981, secondaryColor: 0x6ee7b7, accentColor: 0xfef08a,
    lootTable: [{ itemId: 'sylvaris_amber_sap', chance: 0.65 }, { itemId: 'mana_potion', chance: 0.34 }],
  }),
  sylvaris_emerald_stalker: makeCityMonster({
    id: 'sylvaris_emerald_stalker', name: 'Emerald Stalker', level: 27, zone: 'sylvaris_glade',
    primaryColor: 0x047857, secondaryColor: 0x34d399, accentColor: 0xfde047,
    lootTable: [{ itemId: 'sylvaris_amber_sap', chance: 0.62 }, { itemId: 'health_potion', chance: 0.36 }],
  }),
  sylvaris_sylvan_ranger: makeCityMonster({
    id: 'sylvaris_sylvan_ranger', name: 'Corrupted Sylvan Ranger', level: 34, zone: 'sylvaris_glade', ranged: true,
    primaryColor: 0x065f46, secondaryColor: 0xa7f3d0, accentColor: 0xb45309,
    lootTable: [{ itemId: 'sylvaris_elven_relic', chance: 0.35 }, { itemId: 'health_potion', chance: 0.35 }],
  }),
  sylvaris_canopy_serpent: makeCityMonster({
    id: 'sylvaris_canopy_serpent', name: 'Canopy Viper', level: 42, zone: 'sylvaris_glade', condition: 'poison',
    primaryColor: 0x15803d, secondaryColor: 0x86efac, accentColor: 0xeab308,
    lootTable: [{ itemId: 'sylvaris_amber_sap', chance: 0.58 }, { itemId: 'sylvaris_elven_relic', chance: 0.3 }],
  }),
  sylvaris_elder_barkback: makeCityMonster({
    id: 'sylvaris_elder_barkback', name: 'Elder Barkback', level: 52, zone: 'sylvaris_glade', isElite: true,
    primaryColor: 0x3f2e21, secondaryColor: 0x16a34a, accentColor: 0x4ade80,
    lootTable: [{ itemId: 'sylvaris_elven_relic', chance: 0.56 }, { itemId: 'sylvaris_thorn_blade', chance: 0.08 }, { itemId: 'supreme_health_potion', chance: 0.35 }],
  }),
  sylvaris_verdant_warden: makeCityMonster({
    id: 'sylvaris_verdant_warden', name: 'Verdant Grove Warden', level: 64, zone: 'sylvaris_glade', isBoss: true, hpMult: 0.85,
    primaryColor: 0x064e3b, secondaryColor: 0x34d399, accentColor: 0xfef08a,
    lootTable: [{ itemId: 'sylvaris_worldtree_seed', chance: 0.35 }, { itemId: 'sylvaris_thorn_blade', chance: 0.16 }, { itemId: 'sylvaris_nature_cloak', chance: 0.1 }, { itemId: 'supreme_mana_potion', chance: 0.5 }],
  }),
  sylvaris_root_crawler: makeCityMonster({
    id: 'sylvaris_root_crawler', name: 'Root Crawler', level: 48, zone: 'sylvaris_roots', condition: 'poison',
    primaryColor: 0x4a2c18, secondaryColor: 0x22c55e, accentColor: 0xa3e635,
    lootTable: [{ itemId: 'sylvaris_amber_sap', chance: 0.6 }, { itemId: 'health_potion', chance: 0.4 }],
  }),
  sylvaris_moss_golem: makeCityMonster({
    id: 'sylvaris_moss_golem', name: 'Ancient Moss Golem', level: 56, zone: 'sylvaris_roots',
    primaryColor: 0x475569, secondaryColor: 0x15803d, accentColor: 0x86efac,
    lootTable: [{ itemId: 'sylvaris_elven_relic', chance: 0.42 }, { itemId: 'supreme_health_potion', chance: 0.36 }],
  }),
  sylvaris_elven_shade: makeCityMonster({
    id: 'sylvaris_elven_shade', name: 'Elven Root Shade', level: 66, zone: 'sylvaris_roots', ranged: true,
    primaryColor: 0x022c22, secondaryColor: 0x10b981, accentColor: 0x6ee7b7,
    lootTable: [{ itemId: 'sylvaris_elven_relic', chance: 0.45 }, { itemId: 'sylvaris_nature_cloak', chance: 0.06 }, { itemId: 'supreme_mana_potion', chance: 0.42 }],
  }),
  sylvaris_briar_weaver: makeCityMonster({
    id: 'sylvaris_briar_weaver', name: 'Briar Weaver', level: 76, zone: 'sylvaris_roots', ranged: true, condition: 'slow',
    primaryColor: 0x14532d, secondaryColor: 0x4ade80, accentColor: 0xf472b6,
    lootTable: [{ itemId: 'sylvaris_worldtree_seed', chance: 0.18 }, { itemId: 'sylvaris_canopy_bow', chance: 0.07 }, { itemId: 'supreme_mana_potion', chance: 0.48 }],
  }),
  sylvaris_heartwood_colossus: makeCityMonster({
    id: 'sylvaris_heartwood_colossus', name: 'Heartwood Colossus', level: 88, zone: 'sylvaris_roots', isElite: true,
    primaryColor: 0x3b2f2f, secondaryColor: 0x059669, accentColor: 0xa7f3d0,
    lootTable: [{ itemId: 'sylvaris_worldtree_seed', chance: 0.52 }, { itemId: 'sylvaris_nature_cloak', chance: 0.12 }, { itemId: 'sylvaris_canopy_bow', chance: 0.1 }, { itemId: 'supreme_health_potion', chance: 0.55 }],
  }),
  sylvaris_worldtree_avatar: makeCityMonster({
    id: 'sylvaris_worldtree_avatar', name: 'Sylvaen, Avatar of the Worldtree', level: 118, zone: 'sylvaris_roots', isBoss: true, element: 'earth',
    primaryColor: 0x064e3b, secondaryColor: 0x10b981, accentColor: 0xfef08a,
    lootTable: [{ itemId: 'sylvaris_worldtree_seed', chance: 0.92 }, { itemId: 'sylvaris_emerald_staff', chance: 0.26 }, { itemId: 'sylvaris_canopy_bow', chance: 0.24 }, { itemId: 'sylvaris_nature_cloak', chance: 0.28 }, { itemId: 'supreme_mana_potion', chance: 0.85 }],
  }),
};

export const SYLVARIS_QUESTS: QuestDef[] = [
  {
    id: 'sylvaris_blight_glade',
    title: 'Whispers of the Emerald Glade',
    minLevel: 22,
    story: 'A creeping blight unsettles Sylvaris’s sacred river shrines. Archdruid Elenwen sends trusted visitors to quell the agitated spirits and the Verdant Grove Warden.',
    giverNpcId: 'npc-sylvaris-quest',
    giver: 'Archdruid Elenwen',
    turnInNpcId: 'npc-sylvaris-quest',
    turnInNpc: 'Archdruid Elenwen',
    zone: 'sylvaris_glade',
    description: 'Defeat 6 Emerald Stalkers and subdue the Verdant Grove Warden inside the eastern ruins.',
    steps: [
      { id: 'syl_q1_stalk', type: 'kill_monsters', title: 'Calm Emerald Stalkers', instruction: 'Defeat 6 Emerald Stalkers along the Emerald River.', targetX: txToX(584), targetZ: tzToZ(-192), targetFloor: 0, targetLabel: 'Emerald Glade', targetMonsterIds: ['sylvaris_emerald_stalker'], requiredCount: 6 },
      { id: 'syl_q1_boss', type: 'kill_monsters', title: 'Subdue Verdant Grove Warden', instruction: 'Defeat the Verdant Grove Warden in the south ruins.', targetX: txToX(592), targetZ: tzToZ(-148), targetFloor: 0, targetLabel: 'Elven Ruins', targetMonsterIds: ['sylvaris_verdant_warden'], requiredCount: 1 },
      { id: 'syl_q1_turnin', type: 'talk_to_npc', title: 'Return to Archdruid Elenwen', instruction: 'Report to the Great Worldtree Shrine.', targetX: txToX(530), targetZ: tzToZ(-212), targetFloor: 0, targetLabel: 'Archdruid Elenwen', targetNpcId: 'npc-sylvaris-quest', requiredCount: 1 },
    ],
    targetTemplateId: 'sylvaris_verdant_warden',
    targetCount: 1,
    rewardXp: 11200,
    rewardGold: 4200,
    rewardItemId: 'sylvaris_thorn_blade',
    rewardItemQty: 1,
  },
  {
    id: 'sylvaris_heart_of_roots',
    title: 'Heart of the Underground Roots',
    minLevel: 65,
    story: 'Deep underneath Sylvaris, the ancient Avatar of the Worldtree has gone mad from subterranean rot. Reach Floor -3 to heal the root heart.',
    giverNpcId: 'npc-sylvaris-quest',
    giver: 'Archdruid Elenwen',
    turnInNpcId: 'npc-sylvaris-quest',
    turnInNpc: 'Archdruid Elenwen',
    zone: 'sylvaris_roots',
    description: 'Defeat 5 Briar Weavers or Shades and vanquish Sylvaen, Avatar of the Worldtree.',
    steps: [
      { id: 'syl_q2_weav', type: 'kill_monsters', title: 'Purge Root Shades & Weavers', instruction: 'Defeat 5 Elven Root Shades or Briar Weavers below Sylvaris.', targetX: txToX(586), targetZ: tzToZ(-238), targetFloor: -2, targetLabel: 'Underground Roots -2', targetMonsterIds: ['sylvaris_elven_shade', 'sylvaris_briar_weaver'], requiredCount: 5 },
      { id: 'syl_q2_boss', type: 'kill_monsters', title: 'Heal the Worldtree Avatar', instruction: 'Defeat Sylvaen, Avatar of the Worldtree on Floor -3.', targetX: txToX(596), targetZ: tzToZ(-244), targetFloor: -3, targetLabel: 'Worldtree Heart -3', targetMonsterIds: ['sylvaris_worldtree_avatar'], requiredCount: 1 },
      { id: 'syl_q2_turnin', type: 'talk_to_npc', title: 'Claim Verdant Blessing', instruction: 'Return to Archdruid Elenwen in Sylvaris.', targetX: txToX(530), targetZ: tzToZ(-212), targetFloor: 0, targetLabel: 'Archdruid Elenwen', targetNpcId: 'npc-sylvaris-quest', requiredCount: 1 },
    ],
    targetTemplateId: 'sylvaris_worldtree_avatar',
    targetCount: 1,
    rewardXp: 36000,
    rewardGold: 13800,
    rewardItemId: 'sylvaris_emerald_staff',
    rewardItemQty: 1,
  },
];

export const SYLVARIS_LANDMARKS: WorldLandmark[] = [
  { id: 'sylvaris_hub', name: 'Sylvaris Emerald City', shortLabel: 'Sylvaris', x: txToX(543), z: tzToZ(-198), floor: 0, zone: 'sylvaris_city', category: 'harbor', levelHint: 'Safe · Emerald Sanctuary' },
  { id: 'sylvaris_glade_lm', name: 'Emerald Glade & Falls', shortLabel: 'Emerald Glade', x: txToX(588), z: tzToZ(-178), floor: 0, zone: 'sylvaris_glade', category: 'fort', levelHint: 'Hunt · Lv.20–64' },
  { id: 'sylvaris_roots_lm', name: 'Underground Roots', shortLabel: 'Root Caverns', x: txToX(596), z: tzToZ(-244), floor: -1, zone: 'sylvaris_roots', category: 'boss', levelHint: 'Floors -1..-3 · Lv.48–118' },
];

export const SYLVARIS_NPCS: WorldNpcMarker[] = [
  { id: 'npc-captain-sylvaris', name: 'Captain Thalion', role: 'River & Sea Pilot', x: txToX(508), z: tzToZ(-198), floor: 0 },
  { id: 'npc-sylvaris-quest', name: 'Archdruid Elenwen', role: 'Nature Shrine Quests', x: txToX(530), z: tzToZ(-212), floor: 0 },
  { id: 'npc-sylvaris-merchant', name: 'Herbalist Lyralei', role: 'Emerald Apothecary', x: txToX(530), z: tzToZ(-186), floor: 0 },
  { id: 'npc-sylvaris-innkeeper', name: 'Keeper Faelan', role: 'Canopy Hearth Inn', x: txToX(526), z: tzToZ(-178), floor: 0 },
  { id: 'npc-sylvaris-banker', name: 'Steward Galad', role: 'Leafvault Bank', x: txToX(554), z: tzToZ(-186), floor: 0 },
  { id: 'npc-sylvaris-depot', name: 'Warden Sylvie', role: 'Hollow Depot', x: txToX(560), z: tzToZ(-186), floor: 0 },
  { id: 'npc-sylvaris-trainer', name: 'Ranger Aelindor', role: 'Emerald Trainer', x: txToX(548), z: tzToZ(-198), floor: 0 },
  { id: 'npc-dummy-sylvaris', name: 'Heartwood Dummy', role: 'Practice Dummy', x: txToX(551), z: tzToZ(-198), floor: 0 },
];

export const SYLVARIS_DIALOGUES: CityNpcDialogueSpec[] = [
  { id: 'npc-captain-sylvaris', behavior: 'captain', cityId: 'sylvaris', cityName: 'Sylvaris', greeting: 'May the emerald tides guide your vessel into Sylvaris!', keywords: ['hi', 'sail', 'passage', 'fee', 'bye'], topicReply: 'Choose any harbor across the realms to set sail.' },
  { id: 'npc-sylvaris-quest', behavior: 'quest', cityId: 'sylvaris', cityName: 'Sylvaris', greeting: 'Peace inside the canopy, traveler. Ask about quests or the underground roots.', keywords: ['hi', 'quests', 'roots', 'bye'], extraTopicKeyword: 'roots', topicReply: 'North-east past the waterfall lies the entrance to the Underground Roots (-1 to -3), home to Sylvaen (Lv 118).' },
  { id: 'npc-sylvaris-merchant', behavior: 'merchant', cityId: 'sylvaris', cityName: 'Sylvaris', greeting: 'Fresh tonics, arrows, herbs, and travel supplies straight from Sylvaris!', keywords: ['hi', 'trade', 'shop', 'buy', 'bye'], topicReply: 'Worldtree relics drop only from forest guardians — never sold at my stall.' },
  { id: 'npc-sylvaris-innkeeper', behavior: 'innkeeper', cityId: 'sylvaris', cityName: 'Sylvaris', greeting: 'Rest beneath the living boughs! I will restore your health, mana, and warmth.', keywords: ['hi', 'inn', 'heal', 'rest', 'bye'], topicReply: 'Sweet canopy tea mends weary adventurers right away.' },
  { id: 'npc-sylvaris-banker', behavior: 'banker', cityId: 'sylvaris', cityName: 'Sylvaris', greeting: 'Leafvault Bank safeguards your gold across every continent.', keywords: ['hi', 'bank', 'balance', 'deposit', 'bye'], topicReply: 'Use Deposit or Withdraw at any time.' },
  { id: 'npc-sylvaris-depot', behavior: 'depot', cityId: 'sylvaris', cityName: 'Sylvaris', greeting: 'Hollow Depot links straight to your global storage vault.', keywords: ['hi', 'depot', 'locker', 'vault', 'bye'], topicReply: 'Store herbs, loot, and armor securely here.' },
  { id: 'npc-sylvaris-trainer', behavior: 'trainer', cityId: 'sylvaris', cityName: 'Sylvaris', greeting: 'Practice your aim on the Heartwood Dummy before entering the Emerald Glade.', keywords: ['hi', 'training', 'vocations', 'bye'], topicReply: 'Druids shine in Sylvaris with nature healing and earth resistance.' },
];

export const SYLVARIS_SIGNPOSTS: WorldSignpost[] = [
  { id: 'sign_sylvaris_gate', tx: 516, tz: -198, x: txToX(516), z: tzToZ(-198), floor: 0, title: 'Sylvaris — The Emerald City', body: 'Premium Elven Sanctuary. Giant worldtrees, elevated river bridges, Druid shrines, herbalist, bank & depot. East/South: Emerald Glade (Lv 20–64). Northeast: Underground Roots (-1..-3, Lv 48–118).' },
];

export const SYLVARIS_SECRET_PASSAGES: WorldSecretPassage[] = [
  { id: 'secret_sylvaris_hollow', name: 'Overgrown Root Curtain', tx: 582, tz: -252, x: txToX(582), z: tzToZ(-252), floor: -1, hint: 'A soft green glow filters through woven roots in the northern cavern.' },
];

export const SYLVARIS_TREASURE_CHESTS: WorldTreasureChest[] = [
  { id: 'sylvaris_ruins_chest', name: 'Elven Ruins Coffer', tx: 598, tz: -140, x: txToX(598), z: tzToZ(-140), floor: 0, gold: 5600, items: [{ itemId: 'sylvaris_thorn_blade', qty: 1 }, { itemId: 'mana_potion', qty: 10 }] },
  { id: 'sylvaris_roots_secret_chest', name: 'Worldtree Seed Cache', tx: 576, tz: -256, x: txToX(576), z: tzToZ(-256), floor: -1, gold: 13800, items: [{ itemId: 'sylvaris_nature_cloak', qty: 1 }, { itemId: 'supreme_mana_potion', qty: 6 }] },
];

export function applySylvarisSurface(ctx: FiveCitiesSurfaceContext): void {
  buildCityOuterPerimeter(ctx, SYLVARIS_BOUNDS, 'grass', 'Emerald Sea Cliff', 'Emerald Glade', -198);
  buildCityHubDistricts(ctx, SYLVARIS_BOUNDS, 'grass', 'floor_wood', -198, {
    castle: 'Elder Worldtree Sanctum',
    temple: 'Nature Shrine',
    market: 'Herbalist Market',
    bankDepot: 'Leafvault Bank & Depot',
    guild: 'Druid Guild Hall',
    inn: 'Canopy Hearth Inn',
    smith: 'Elven Fletcher',
    homes: 'Treehouse District',
  });
  // Emerald River bisecting the eastern forest with wooden bridges
  ctx.fillRect(574, -262, 577, -134, 'water', 0, 'Emerald River');
  ctx.fillRect(573, -200, 578, -196, 'floor_wood', 0, 'High Canopy Bridge');
  ctx.fillRect(573, -158, 578, -154, 'floor_wood', 0, 'Moss Bridge');
  ctx.carveCorridor(0, 569, -198, 608, -198, 'floor_wood', 'Canopy Walkway', 3);
  ctx.carveCorridor(0, 594, -246, 594, -142, 'dirt', 'Elven Ruins Trail', 2);
  // Ancient forest ring trees
  for (let tz = -260; tz <= -138; tz += 12) {
    ctx.setTile(612, tz, 'tree', 0, 'Great Worldtree');
    ctx.setTile(514, tz, 'tree', 0, 'Emerald Pine');
  }
  ctx.buildWalledRoom(590, -252, 602, -238, 'south', 0, 'Underground Roots Entry', 0, 'dirt');
  ctx.setTile(596, -244, 'stairs', 0, 'Underground Roots Entry');
}

export function applySylvarisUnderground(ctx: FiveCitiesUndergroundContext): void {
  const net = 'sylvaris_roots';
  ctx.fillRectOn(-1, 572, -258, 610, -228, 'dirt', 0, 'Upper Root Cavern');
  ctx.fillRectOn(-1, 572, -260, 581, -248, 'grass', 0, 'Secret Glow Hollow');
  ctx.setTileOn(-1, 582, -252, 'wall', 0, 'Overgrown Root Curtain');
  ctx.addStairLink({ id: 'sylvaris_f0_f1', upperFloor: 0, lowerFloor: -1, tx: 596, tz: -244, exitOffsetTx: -1, label: 'Underground Roots Descent', caveNetwork: net });
  ctx.fillRectOn(-2, 574, -256, 608, -224, 'dirt', 0, 'Woven Briar Galleries');
  ctx.addStairLink({ id: 'sylvaris_f1_f2', upperFloor: -1, lowerFloor: -2, tx: 588, tz: -238, exitOffsetTx: 1, label: 'Briar Galleries Stairs', caveNetwork: net });
  ctx.fillRectOn(-3, 580, -256, 612, -228, 'grass', 0, 'Heart of the Worldtree');
  ctx.addStairLink({ id: 'sylvaris_f2_f3', upperFloor: -2, lowerFloor: -3, tx: 594, tz: -242, exitOffsetTx: 1, label: 'Worldtree Heart Descent', caveNetwork: net });
}

export const SYLVARIS_PACKS: CityPackSpawn[] = [
  { cx: txToX(582), cz: tzToZ(-192), floor: 0, radius: 10, members: ['sylvaris_thorn_sprite', 'sylvaris_thorn_sprite', 'sylvaris_emerald_stalker'] },
  { cx: txToX(596), cz: tzToZ(-180), floor: 0, radius: 10, members: ['sylvaris_emerald_stalker', 'sylvaris_sylvan_ranger', 'sylvaris_canopy_serpent'] },
  { cx: txToX(588), cz: tzToZ(-156), floor: 0, radius: 10, members: ['sylvaris_canopy_serpent', 'sylvaris_elder_barkback', 'sylvaris_sylvan_ranger'] },
  { cx: txToX(594), cz: tzToZ(-146), floor: 0, radius: 9, members: ['sylvaris_verdant_warden', 'sylvaris_canopy_serpent', 'sylvaris_thorn_sprite'] },
  { cx: txToX(588), cz: tzToZ(-236), floor: -1, radius: 9, members: ['sylvaris_root_crawler', 'sylvaris_moss_golem'] },
  { cx: txToX(592), cz: tzToZ(-244), floor: -2, radius: 10, members: ['sylvaris_elven_shade', 'sylvaris_briar_weaver', 'sylvaris_moss_golem'] },
  { cx: txToX(582), cz: tzToZ(-232), floor: -2, radius: 9, members: ['sylvaris_heartwood_colossus', 'sylvaris_briar_weaver'] },
  { cx: txToX(596), cz: tzToZ(-244), floor: -3, radius: 10, members: ['sylvaris_worldtree_avatar', 'sylvaris_briar_weaver', 'sylvaris_elven_shade'] },
];
