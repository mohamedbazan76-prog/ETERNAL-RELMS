import {
  ITEMS,
  MONSTER_TEMPLATES,
  QUESTS,
  ZONES,
  type ItemDef,
  type MonsterTemplate,
  type QuestDef,
  type VocationId,
  type ZoneId,
} from './gameData.ts';
import { EGYPT_CAVE_MONSTERS } from './egyptCaveExpansion.ts';
import {
  CATHEDRAL_ITEMS,
  CATHEDRAL_LANDMARKS,
  CATHEDRAL_MONSTERS,
  CATHEDRAL_NPCS,
  CATHEDRAL_QUESTS,
  CATHEDRAL_SEAL_MECHANISMS,
  CATHEDRAL_SECRET_PASSAGES,
  CATHEDRAL_SURFACE_ENTRY,
  CATHEDRAL_TREASURE_CHESTS,
  CATHEDRAL_WORLD_BOUNDS,
} from './forgottenCathedral.ts';
import {
  IRONFIST_CENTER,
  IRONFIST_ENTRY,
  IRONFIST_ITEMS,
  IRONFIST_LANDMARKS,
  IRONFIST_MONSTERS,
  IRONFIST_NPCS,
  IRONFIST_QUESTS,
  IRONFIST_SECRET_PASSAGES,
  IRONFIST_TREASURE_CHESTS,
  IRONFIST_WORLD_BOUNDS,
} from './ironfistCamp.ts';
import {
  ICE_MONSTERS,
  ICE_QUESTS,
  isIceContinentZone,
} from './iceContinent.ts';
import {
  FIVE_CITIES_MONSTERS,
  FIVE_CITIES_QUESTS,
  isFiveCitiesZone,
} from './premiumWorldExpansion.ts';
import { isItemAllowedInNpcShop, isItemBlockedFromShop } from './shopPolicy.ts';
import { WORLD_TREASURE_CHESTS } from './worldGrid.ts';

export const PLAYABLE_VOCATION_ORDER: readonly VocationId[] = [
  'knight',
  'sorcerer',
  'druid',
  'paladin',
];

export const VOCATION_DISPLAY_NAMES: Record<VocationId, string> = {
  knight: 'Knight',
  sorcerer: 'Mage',
  druid: 'Druid',
  paladin: 'Paladin',
};

export const VOCATION_DISPLAY_PLURALS: Record<VocationId, string> = {
  knight: 'Knights',
  sorcerer: 'Mages',
  druid: 'Druids',
  paladin: 'Paladins',
};

export function getVocationDisplayName(vocId: VocationId): string {
  return VOCATION_DISPLAY_NAMES[vocId] || vocId;
}

export function getVocationDisplayPlural(vocId: VocationId): string {
  return VOCATION_DISPLAY_PLURALS[vocId] || vocId;
}

export function formatVocationsLabel(allowedVocations?: VocationId[]): string {
  if (!allowedVocations || allowedVocations.length === 0 || allowedVocations.length >= 4) {
    return 'All Classes';
  }
  return allowedVocations.map((id) => getVocationDisplayName(id)).join(' · ');
}

export type PortalRegionFilterId =
  | 'all'
  | 'five_cities'
  | 'ice_continent'
  | 'forgotten_cathedral'
  | 'ironfist_camp'
  | 'underworld_caves'
  | 'egypt_region'
  | 'darkwood_frontier'
  | 'aetherport'
  | 'solis_sea'
  | 'eldoria_heartlands';

export interface MonsterRegionInfo {
  filterId: Exclude<PortalRegionFilterId, 'all'>;
  label: string;
  floorLabel: string;
  isSurface: boolean;
  locationPath?: string;
}

const EGYPT_ZONES = new Set<ZoneId>(['egypt', 'north_desert']);
const SOLIS_ZONES = new Set<ZoneId>(['port_solis', 'solis_shores', 'solis_cove', 'solis_abyss']);
const ELDORIA_HEARTLAND_ZONES = new Set<ZoneId>([
  'eldoria',
  'eldoria_harbor',
  'greenwood',
  'ruins',
  'dark_cave',
  'frostpeak',
  'venom_marsh',
  'catacombs',
  'infernal_abyss',
]);

export function getMonsterRegionInfo(monsterId: string, zoneFallback?: ZoneId): MonsterRegionInfo {
  if (monsterId in CATHEDRAL_MONSTERS) {
    return {
      filterId: 'forgotten_cathedral',
      label: 'The Forgotten Cathedral',
      floorLabel: 'Subterranean Floors -1 to -5',
      isSurface: false,
      locationPath: '/locations/forgotten-cathedral',
    };
  }
  if (monsterId in IRONFIST_MONSTERS) {
    return {
      filterId: 'ironfist_camp',
      label: 'Ironfist Giant Camp',
      floorLabel: 'Outdoor Surface (Floor 0 · Lv. 20–40)',
      isSurface: true,
      locationPath: '/locations/ironfist-camp',
    };
  }
  const tpl = MONSTER_TEMPLATES[monsterId];
  const zone = tpl?.zone ?? zoneFallback ?? 'eldoria';
  if (monsterId in FIVE_CITIES_MONSTERS || isFiveCitiesZone(zone)) {
    const isSub = zone.endsWith('_crypts') || zone.endsWith('_roots') || zone.endsWith('_tombs') || zone.endsWith('_caves');
    return {
      filterId: 'five_cities',
      label: ZONES[zone]?.name || 'Five Premium Cities',
      floorLabel: isSub ? `${ZONES[zone]?.name || 'Premium Dungeon'} (Floors -1 to -3)` : `${ZONES[zone]?.name || 'Premium City'} (Premium Realm)`,
      isSurface: !isSub,
      locationPath: '/world',
    };
  }
  if (monsterId in ICE_MONSTERS || isIceContinentZone(zone)) {
    return {
      filterId: 'ice_continent',
      label: ZONES[zone]?.name || 'Premium Ice Continent',
      floorLabel: zone === 'rimepeak_caverns' ? 'Rimepeak Caverns (Floors -1 to -3 · Lv. 90–120)' : 'Premium Ice Continent (Lv. 8–150)',
      isSurface: zone !== 'rimepeak_caverns',
      locationPath: '/world',
    };
  }

  if (monsterId in EGYPT_CAVE_MONSTERS) {
    return {
      filterId: 'egypt_region',
      label: 'Egypt Crypts & Desert Undervaults',
      floorLabel: 'North Desert Caves -1 to -3',
      isSurface: false,
      locationPath: '/world',
    };
  }
  if (EGYPT_ZONES.has(zone)) {
    return {
      filterId: 'egypt_region',
      label: ZONES[zone]?.name || 'North Desert & Egypt',
      floorLabel: 'Northern Continent (Surface & Tombs)',
      isSurface: true,
      locationPath: '/world',
    };
  }
  if (zone === 'underworld_caves') {
    return {
      filterId: 'underworld_caves',
      label: 'Expanded Underground Caves',
      floorLabel: 'Subterranean Floors -1 to -3',
      isSurface: false,
      locationPath: '/world',
    };
  }
  if (zone === 'darkwood_forest') {
    return {
      filterId: 'darkwood_frontier',
      label: 'Darkwood Forest & Ironcrown',
      floorLabel: 'Eastern Frontier Surface (Lv. 50–60+)',
      isSurface: true,
      locationPath: '/world',
    };
  }
  if (zone === 'aetherport') {
    return {
      filterId: 'aetherport',
      label: 'Aetherport Coastline',
      floorLabel: 'Eastern Maritime Havens',
      isSurface: true,
      locationPath: '/world',
    };
  }
  if (SOLIS_ZONES.has(zone)) {
    return {
      filterId: 'solis_sea',
      label: ZONES[zone]?.name || 'Azure Sea & Port Solis',
      floorLabel: 'Western Sea Archipelago',
      isSurface: zone !== 'solis_abyss',
      locationPath: '/world',
    };
  }
  if (ELDORIA_HEARTLAND_ZONES.has(zone)) {
    const isSub = zone === 'dark_cave' || zone === 'catacombs' || zone === 'infernal_abyss';
    return {
      filterId: 'eldoria_heartlands',
      label: ZONES[zone]?.name || 'Eldoria Heartland',
      floorLabel: isSub ? 'Eldoria Subterranean Vaults' : 'Eldoria Surface Realm',
      isSurface: !isSub,
      locationPath: '/world',
    };
  }
  return {
    filterId: 'eldoria_heartlands',
    label: ZONES[zone]?.name || zone,
    floorLabel: 'Eternal Realms',
    isSurface: true,
    locationPath: '/world',
  };
}

export type MonsterDangerTier = 'Starter' | 'Frontier' | 'Veteran' | 'Apex' | 'World Boss';

export interface MonsterCombatProfile {
  style: 'Ranged' | 'Melee';
  rangeMeters: number;
  dangerTier: MonsterDangerTier;
}

export function getMonsterCombatProfile(m: MonsterTemplate): MonsterCombatProfile {
  const isRanged = m.attackRange >= 3.2;
  let dangerTier: MonsterDangerTier = 'Starter';
  if (m.isBoss) dangerTier = 'World Boss';
  else if (m.level >= 75) dangerTier = 'Apex';
  else if (m.level >= 40) dangerTier = 'Veteran';
  else if (m.level >= 15) dangerTier = 'Frontier';

  return {
    style: isRanged ? 'Ranged' : 'Melee',
    rangeMeters: m.attackRange,
    dangerTier,
  };
}

export interface ItemDropSource {
  monsterId: string;
  monsterName: string;
  level: number;
  isBoss: boolean;
  regionLabel: string;
  locationPath?: string;
  chance: number;
}

export interface ItemChestSource {
  chestId: string;
  chestName: string;
  floor: number;
  x: number;
  z: number;
  locationPath?: string;
}

export interface ItemQuestSource {
  questId: string;
  questTitle: string;
  zoneName: string;
  qty: number;
  locationPath?: string;
}

const CATHEDRAL_CHEST_IDS = new Set(CATHEDRAL_TREASURE_CHESTS.map((c) => c.id));
const IRONFIST_CHEST_IDS = new Set(IRONFIST_TREASURE_CHESTS.map((c) => c.id));
const CATHEDRAL_QUEST_IDS = new Set(CATHEDRAL_QUESTS.map((q) => q.id));
const IRONFIST_QUEST_IDS = new Set(IRONFIST_QUESTS.map((q) => q.id));

const DROP_INDEX = new Map<string, ItemDropSource[]>();
const CHEST_INDEX = new Map<string, ItemChestSource[]>();
const QUEST_INDEX = new Map<string, ItemQuestSource[]>();

for (const m of Object.values(MONSTER_TEMPLATES)) {
  const region = getMonsterRegionInfo(m.id, m.zone);
  for (const drop of m.lootTable) {
    const arr = DROP_INDEX.get(drop.itemId) || [];
    arr.push({
      monsterId: m.id,
      monsterName: m.name,
      level: m.level,
      isBoss: Boolean(m.isBoss),
      regionLabel: region.label,
      locationPath: region.locationPath,
      chance: drop.chance,
    });
    DROP_INDEX.set(drop.itemId, arr);
  }
}
for (const arr of DROP_INDEX.values()) {
  arr.sort((a, b) => b.chance - a.chance || a.level - b.level);
}

for (const ch of WORLD_TREASURE_CHESTS) {
  const locationPath = CATHEDRAL_CHEST_IDS.has(ch.id)
    ? '/locations/forgotten-cathedral'
    : IRONFIST_CHEST_IDS.has(ch.id)
      ? '/locations/ironfist-camp'
      : '/world';
  for (const entry of ch.items) {
    const arr = CHEST_INDEX.get(entry.itemId) || [];
    arr.push({
      chestId: ch.id,
      chestName: ch.name,
      floor: ch.floor,
      x: ch.x,
      z: ch.z,
      locationPath,
    });
    CHEST_INDEX.set(entry.itemId, arr);
  }
}

for (const q of QUESTS) {
  if (!q.rewardItemId) continue;
  const locationPath = CATHEDRAL_QUEST_IDS.has(q.id)
    ? '/locations/forgotten-cathedral'
    : IRONFIST_QUEST_IDS.has(q.id)
      ? '/locations/ironfist-camp'
      : '/quests';
  const arr = QUEST_INDEX.get(q.rewardItemId) || [];
  arr.push({
    questId: q.id,
    questTitle: q.title,
    zoneName: ZONES[q.zone]?.name || q.zone,
    qty: q.rewardItemQty,
    locationPath,
  });
  QUEST_INDEX.set(q.rewardItemId, arr);
}

export function getItemDropSources(itemId: string): ItemDropSource[] {
  return DROP_INDEX.get(itemId) || [];
}

export function getItemChestSources(itemId: string): ItemChestSource[] {
  return CHEST_INDEX.get(itemId) || [];
}

export function getItemQuestSources(itemId: string): ItemQuestSource[] {
  return QUEST_INDEX.get(itemId) || [];
}

export interface ItemObtainabilityInfo {
  mode: 'Shop & Drop' | 'NPC Shop' | 'Loot Only' | 'Quest & Chest' | 'Loot, Chest & Quest';
  isShopBlocked: boolean;
  canBuyInShop: boolean;
  dropsCount: number;
  chestsCount: number;
  questsCount: number;
  summary: string;
}

export function getItemObtainability(itemId: string): ItemObtainabilityInfo {
  const def = ITEMS[itemId];
  const dropsCount = getItemDropSources(itemId).length;
  const chestsCount = getItemChestSources(itemId).length;
  const questsCount = getItemQuestSources(itemId).length;
  const isShopBlocked = isItemBlockedFromShop(itemId);
  const canBuyInShop = Boolean(def && def.price > 0 && isItemAllowedInNpcShop(itemId));

  if (canBuyInShop && (dropsCount > 0 || chestsCount > 0 || questsCount > 0)) {
    return {
      mode: 'Shop & Drop',
      isShopBlocked,
      canBuyInShop: true,
      dropsCount,
      chestsCount,
      questsCount,
      summary: `Available in NPC shops (${def.price.toLocaleString()} gp) or from ${dropsCount + chestsCount + questsCount} world source(s).`,
    };
  }
  if (canBuyInShop) {
    return {
      mode: 'NPC Shop',
      isShopBlocked,
      canBuyInShop: true,
      dropsCount,
      chestsCount,
      questsCount,
      summary: `Sold by Realm Merchants for ${def.price.toLocaleString()} gp.`,
    };
  }
  if (dropsCount > 0 && (chestsCount > 0 || questsCount > 0)) {
    return {
      mode: 'Loot, Chest & Quest',
      isShopBlocked,
      canBuyInShop: false,
      dropsCount,
      chestsCount,
      questsCount,
      summary: 'Loot & expedition reward only (not sold by NPC shops).',
    };
  }
  if (chestsCount > 0 || questsCount > 0) {
    return {
      mode: 'Quest & Chest',
      isShopBlocked,
      canBuyInShop: false,
      dropsCount,
      chestsCount,
      questsCount,
      summary: 'Recovered strictly from treasure coffers or quest completion.',
    };
  }
  return {
    mode: 'Loot Only',
    isShopBlocked,
    canBuyInShop: false,
    dropsCount,
    chestsCount,
    questsCount,
    summary: 'Creature loot only (not sold by NPC shops).',
  };
}

const ICE_QUEST_IDS = new Set(ICE_QUESTS.map((q) => q.id));
const FIVE_CITIES_QUEST_IDS = new Set(FIVE_CITIES_QUESTS.map((q) => q.id));
export function getQuestRegionInfo(quest: QuestDef): {
  filterKey: PortalRegionFilterId;
  label: string;
  locationPath: string;
} {
  if (CATHEDRAL_QUEST_IDS.has(quest.id)) {
    return {
      filterKey: 'forgotten_cathedral',
      label: 'The Forgotten Cathedral',
      locationPath: '/locations/forgotten-cathedral',
    };
  }
  if (IRONFIST_QUEST_IDS.has(quest.id)) {
    return {
      filterKey: 'ironfist_camp',
      label: 'The Ironfist Giant Camp',
      locationPath: '/locations/ironfist-camp',
    };
  }
  if (FIVE_CITIES_QUEST_IDS.has(quest.id) || isFiveCitiesZone(quest.zone)) {
    return {
      filterKey: 'five_cities',
      label: ZONES[quest.zone]?.name || 'Five Premium Cities',
      locationPath: '/world',
    };
  }
  if (ICE_QUEST_IDS.has(quest.id) || isIceContinentZone(quest.zone)) {
    return {
      filterKey: 'ice_continent',
      label: ZONES[quest.zone]?.name || 'Premium Ice Continent',
      locationPath: '/world',
    };
  }
  if (quest.zone === 'egypt' || quest.zone === 'north_desert') {
    return {
      filterKey: 'egypt_region',
      label: ZONES[quest.zone]?.name || 'Egypt & North Desert',
      locationPath: '/world',
    };
  }
  return {
    filterKey: 'eldoria_heartlands',
    label: ZONES[quest.zone]?.name || quest.zone,
    locationPath: '/world',
  };
}

export function formatItemStatTokens(item: ItemDef): string[] {
  const tokens: string[] = [];
  if (item.attack !== undefined) tokens.push(`Atk +${item.attack}`);
  if (item.defense !== undefined) tokens.push(`Def +${item.defense}`);
  if (item.armor !== undefined) tokens.push(`Arm +${item.armor}`);
  if (item.magicBonus !== undefined) tokens.push(`+${item.magicBonus} ML`);
  if (item.healingBonus !== undefined) tokens.push(`+${item.healingBonus}% Heal`);
  if (item.manaBonus !== undefined) tokens.push(`+${item.manaBonus} Max MP`);
  if (item.healHp !== undefined) tokens.push(`+${item.healHp} HP`);
  if (item.healMp !== undefined) tokens.push(`+${item.healMp} MP`);
  if (item.bagSlots !== undefined) tokens.push(`${item.bagSlots} Slots`);
  if (item.range !== undefined) tokens.push(`Rng ${item.range}m`);
  if (item.twoHanded) tokens.push('Two-Handed');
  if (item.element && item.element !== 'physical') tokens.push(`Element: ${item.element}`);
  return tokens;
}

export const CATHEDRAL_FLOOR_STAGES = [
  {
    floor: 0 as const,
    name: 'Ruined Cathedral Courtyard',
    levelRange: 'Safe Approach · Entry Gate',
    coords: `X:${CATHEDRAL_SURFACE_ENTRY.x}, Z:${CATHEDRAL_SURFACE_ENTRY.z}`,
    summary:
      'Shattered Gothic belltower and overgrown cloister archway inside Darkwood Forest, watched over by chronicler Brother Lucian.',
  },
  {
    floor: -1 as const,
    name: 'Upper Ruins',
    levelRange: 'Lv. 20–40',
    coords: 'Nave, Cloisters, Sunken Baptistry & Chapel of Ash',
    summary:
      'Ash-Choaked Acolytes and Ossuary Halberdiers patrol crumbling marble transepts concealing the First Seal (Bell of Ash) and Shattered Confessional Wall.',
  },
  {
    floor: -2 as const,
    name: 'Forgotten Halls',
    levelRange: 'Lv. 40–60',
    coords: 'Processional Hall, Cistern Lake & Reliquary Scriptorium',
    summary:
      'Bridge crossings span the black subterranean Cistern Lake toward fallen monastic scriptoria where the Second Seal (Ledger of Sighs) sleeps.',
  },
  {
    floor: -3 as const,
    name: 'Corrupted Sanctuary',
    levelRange: 'Lv. 60–80',
    coords: 'Twin Transepts, High Altar & Forbidden Vestry',
    summary:
      'Blood Clerics, Choir Banshees, and Cursed Templar Knights defend the tarnished High Altar apse and Third Seal (Chalice of Veils).',
  },
  {
    floor: -4 as const,
    name: 'Ancient Catacombs',
    levelRange: 'Lv. 80–100',
    coords: 'Catacomb Ring, Vampire Vaults & Fourth Seal Chamber',
    summary:
      'Flooded sarcophagi corridors and aristocratic vampire crypts guard the Fourth Seal (Key of the Sealed Witness).',
  },
  {
    floor: -5 as const,
    name: 'The Sealed Abyss',
    levelRange: 'Lv. 100+ · Boss Sanctum',
    coords: 'Abyss Sea Causeways · X:441, Z:59',
    summary:
      'Four-seal obsidian gate overlooking the Abyss Sea, leading straight to Arch-Confessor Vespera (Lv. 108) and the Sovereign Reliquary Chest.',
  },
];

export const IRONFIST_SUBZONES = [
  {
    id: 'approach',
    name: 'Caravan Approach & Scout Outpost',
    levelRange: 'Safe Perimeter · Lv. 20 Entrance',
    coords: `X:${IRONFIST_ENTRY.x}, Z:${IRONFIST_ENTRY.z}`,
    summary:
      'Quartermaster Bram stands beside the western highland trail east of Darkwood Forest & Oathbreaker Bastion.',
  },
  {
    id: 'outer_plains',
    name: 'Outer Giant Perimeter & Livestock Pen',
    levelRange: 'Lv. 20–26 · Outdoor Surface',
    coords: 'X:562–568, Z:-60 to -6',
    summary:
      'Palisade watchtowers, fenced giant pens, Ember Wasps hovering above dry scrub, and Ironfist Giants on open patrol.',
  },
  {
    id: 'battlefield',
    name: 'Ruined Caravan Battlefield',
    levelRange: 'Lv. 22–28 · Outdoor Surface',
    coords: 'X:572, Z:62',
    summary:
      'Splintered merchant wagons haunted by Pale Wisps and scavenging Stoneback Maulers in the south-western hollow.',
  },
  {
    id: 'forge_yard',
    name: 'Ironfist Blacksmith Forge Yard',
    levelRange: 'Lv. 23–30 · Outdoor Surface',
    coords: 'X:628, Z:-54',
    summary:
      'Twin roaring open-air furnaces, anvil rows, and glowing slag troughs guarded by heavy Ironfist Forgehands — plus a cracked NE cliff boulder hiding a secret stash.',
  },
  {
    id: 'training_central',
    name: 'Sparring Ground & Central Encampment',
    levelRange: 'Lv. 26–35 · Outdoor Surface',
    coords: 'X:608–628, Z:1 to 52',
    summary:
      'Battered giant training dummies, bone banners, and shielded Ironfist Guards holding the inner palisade yard.',
  },
  {
    id: 'stronghold',
    name: 'Warlord Stronghold Terrace',
    levelRange: 'Lv. 35–40 · Outdoor Boss Lv. 39',
    coords: 'X:649, Z:1',
    summary:
      'Raised rocky terrace on the eastern ridge where the Ironfist Warlord commands his elite honor guard in full daylight.',
  },
];

export const CATHEDRAL_SUMMARY_DATA = {
  bounds: CATHEDRAL_WORLD_BOUNDS,
  entry: CATHEDRAL_SURFACE_ENTRY,
  seals: CATHEDRAL_SEAL_MECHANISMS,
  passages: CATHEDRAL_SECRET_PASSAGES,
  chests: CATHEDRAL_TREASURE_CHESTS,
  landmarks: CATHEDRAL_LANDMARKS,
  npcs: CATHEDRAL_NPCS,
  monsters: Object.values(CATHEDRAL_MONSTERS).sort((a, b) => a.level - b.level),
  items: Object.values(CATHEDRAL_ITEMS).sort((a, b) => (a.minLevel || 1) - (b.minLevel || 1)),
  quests: CATHEDRAL_QUESTS,
};

export const IRONFIST_SUMMARY_DATA = {
  bounds: IRONFIST_WORLD_BOUNDS,
  center: IRONFIST_CENTER,
  entry: IRONFIST_ENTRY,
  passages: IRONFIST_SECRET_PASSAGES,
  chests: IRONFIST_TREASURE_CHESTS,
  landmarks: IRONFIST_LANDMARKS,
  npcs: IRONFIST_NPCS,
  monsters: Object.values(IRONFIST_MONSTERS).sort((a, b) => a.level - b.level),
  items: Object.values(IRONFIST_ITEMS).sort((a, b) => (a.minLevel || 1) - (b.minLevel || 1)),
  quests: IRONFIST_QUESTS,
};
