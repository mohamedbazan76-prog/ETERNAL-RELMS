import {
  getLandmarkAt,
  isInCitySafeZone,
  normalizeFloor,
  tileElevationY,
  type FloorId,
} from './worldGrid.ts';
import { EGYPT_CAVE_ITEMS, EGYPT_CAVE_MONSTERS } from './egyptCaveExpansion.ts';
import {
  CATHEDRAL_ITEMS,
  CATHEDRAL_MONSTERS,
  CATHEDRAL_QUESTS,
} from './forgottenCathedral.ts';
import {
  IRONFIST_ITEMS,
  IRONFIST_MONSTERS,
  IRONFIST_QUESTS,
} from './ironfistCamp.ts';
import {
  ICE_ITEMS,
  ICE_MONSTERS,
  ICE_QUESTS,
  getIceContinentZoneAt,
} from './iceContinent.ts';
import {
  FIVE_CITIES_ITEMS,
  FIVE_CITIES_MONSTERS,
  FIVE_CITIES_QUESTS,
  FIVE_CITIES_ZONES,
  getFiveCitiesZoneAt,
} from './premiumWorldExpansion.ts';
import {
  getSkillTriesMultiplier,
  getTriesNeededForSkill,
  SKILL_CURVE_CONFIG,
  SKILL_RATE_LIMITS,
} from './skillConfig.ts';

export { getLandmarkAt, normalizeFloor, type FloorId };

export type VocationId = 'knight' | 'sorcerer' | 'druid' | 'paladin';
export type ZoneId =
  | 'eldoria'
  | 'eldoria_harbor'
  | 'greenwood'
  | 'ruins'
  | 'dark_cave'
  | 'frostpeak'
  | 'venom_marsh'
  | 'catacombs'
  | 'infernal_abyss'
  | 'port_solis'
  | 'solis_shores'
  | 'solis_cove'
  | 'solis_abyss'
  | 'aetherport'
  | 'darkwood_forest'
  | 'north_desert'
  | 'egypt'
  | 'underworld_caves'
  | 'frozen_harbor'
  | 'glacial_ridge'
  | 'frostwood_forest'
  | 'frozen_citadel_ruins'
  | 'rimepeak_caverns'
  | 'frost_sanctum'
  | 'aurelion_city'
  | 'aurelion_plains'
  | 'aurelion_crypts'
  | 'sylvaris_city'
  | 'sylvaris_glade'
  | 'sylvaris_roots'
  | 'azrakar_city'
  | 'azrakar_dunes'
  | 'azrakar_tombs'
  | 'frosthaven_city'
  | 'frosthaven_glaciers'
  | 'frosthaven_caves'
  | 'dreadmoor_city'
  | 'dreadmoor_streets'
  | 'dreadmoor_crypts';
export type SkillKey = 'magic' | 'sword' | 'axe' | 'club' | 'distance' | 'shielding' | 'fishing';
export type EquipSlot =
  | 'head'
  | 'armor'
  | 'legs'
  | 'boots'
  | 'weapon'
  | 'shield'
  | 'amulet'
  | 'ring'
  | 'backpack'
  | 'ammo';
export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';
export type FpsCapOption = 'auto' | 60 | 30;
export type EffectsQuality = 'low' | 'high';
export type CameraMode = 'smart_follow' | 'isometric' | 'free';
export type CameraRotationBehavior = 'smart' | 'movement' | 'manual';

export interface SceneBudgetSpec {
  maxTriangles: number;
  maxDrawCalls: number;
  maxTextureSize: number;
  playerLod0Tris: number;
  monsterLod0Tris: number;
}

export const SCENE_BUDGETS: Record<GraphicsQuality, SceneBudgetSpec> = {
  low: {
    maxTriangles: 95_000,
    maxDrawCalls: 135,
    maxTextureSize: 256,
    playerLod0Tris: 4_000,
    monsterLod0Tris: 3_000,
  },
  medium: {
    maxTriangles: 160_000,
    maxDrawCalls: 190,
    maxTextureSize: 512,
    playerLod0Tris: 8_000,
    monsterLod0Tris: 6_000,
  },
  high: {
    maxTriangles: 280_000,
    maxDrawCalls: 260,
    maxTextureSize: 1024,
    playerLod0Tris: 12_000,
    monsterLod0Tris: 10_000,
  },
  ultra: {
    maxTriangles: 480_000,
    maxDrawCalls: 360,
    maxTextureSize: 1024,
    playerLod0Tris: 14_000,
    monsterLod0Tris: 12_000,
  },
};

export const CAMERA_ZOOM_MIN_DIST = 12;
export const CAMERA_ZOOM_MAX_DIST = 28;
export const CAMERA_ZOOM_DEFAULT_DIST = 19;

export interface CameraSettings {
  cameraMode: CameraMode;
  cameraSensitivity: number;
  cameraDistance: number;
  cameraHeight: number;
  cameraAngle: number;
  cameraSmoothing: number;
  cameraAutoFollow: boolean;
  cameraRotationBehavior: CameraRotationBehavior;
  cameraCollision: boolean;
  combatShake: boolean;
}

export const DEFAULT_CAMERA_SETTINGS: CameraSettings = {
  cameraMode: 'isometric',
  cameraSensitivity: 1.0,
  cameraDistance: CAMERA_ZOOM_DEFAULT_DIST,
  cameraHeight: 0.78,
  cameraAngle: 0,
  cameraSmoothing: 1.0,
  cameraAutoFollow: false,
  cameraRotationBehavior: 'manual',
  cameraCollision: false,
  combatShake: false,
};

export function sanitizeCameraSettings(raw?: Partial<CameraSettings> | null): CameraSettings {
  const clamp = (val: unknown, min: number, max: number, fallback: number) =>
    typeof val === 'number' && Number.isFinite(val) ? Math.max(min, Math.min(max, val)) : fallback;

  return {
    cameraMode: 'isometric',
    cameraSensitivity: 1.0,
    cameraDistance: clamp(
      raw?.cameraDistance,
      CAMERA_ZOOM_MIN_DIST,
      CAMERA_ZOOM_MAX_DIST,
      DEFAULT_CAMERA_SETTINGS.cameraDistance
    ),
    cameraHeight: DEFAULT_CAMERA_SETTINGS.cameraHeight,
    cameraAngle: 0,
    cameraSmoothing: 1.0,
    cameraAutoFollow: false,
    cameraRotationBehavior: 'manual',
    cameraCollision: false,
    combatShake: false,
  };
}

export type DamageElement = 'physical' | 'fire' | 'energy' | 'ice' | 'earth' | 'holy' | 'death' | 'heal';
export type SpellCooldownGroup = 'attack' | 'healing' | 'support';
export type ConditionId =
  | 'poison'
  | 'burning'
  | 'haste'
  | 'slow'
  | 'mana_shield'
  | 'iron_stance'
  | 'sacred_ward'
  | 'regen';
export type SkinToneId = 'fair' | 'tan' | 'bronze' | 'deep';
export type HairColorId = 'chestnut' | 'ebony' | 'golden' | 'silver' | 'crimson';
export type CloakAccentId = 'royal' | 'emerald' | 'crimson' | 'obsidian' | 'cobalt';

export interface CharacterAppearance {
  skinTone: SkinToneId;
  hairColor: HairColorId;
  cloakAccent: CloakAccentId;
}

export const APPEARANCE_PRESETS = {
  skinTone: {
    fair: { label: 'Fair Ivory', hex: '#d8ad8e', num: 0xd8ad8e },
    tan: { label: 'Sun-Tanned', hex: '#c6936c', num: 0xc6936c },
    bronze: { label: 'Warm Bronze', hex: '#9e6b47', num: 0x9e6b47 },
    deep: { label: 'Deep Umber', hex: '#68422b', num: 0x68422b },
  },
  hairColor: {
    chestnut: { label: 'Chestnut', hex: '#4b2d1b', num: 0x4b2d1b },
    ebony: { label: 'Raven Ebony', hex: '#1c1d24', num: 0x1c1d24 },
    golden: { label: 'Sun Blonde', hex: '#caa049', num: 0xcaa049 },
    silver: { label: 'Ashen Silver', hex: '#b6c0ce', num: 0xb6c0ce },
    crimson: { label: 'Ember Auburn', hex: '#7b261d', num: 0x7b261d },
  },
  cloakAccent: {
    royal: { label: 'Royal Crimson', hex: '#8b1e24', num: 0x8b1e24 },
    emerald: { label: 'Forest Emerald', hex: '#1e5a3e', num: 0x1e5a3e },
    crimson: { label: 'Blood Velvet', hex: '#7c192b', num: 0x7c192b },
    obsidian: { label: 'Obsidian Night', hex: '#262938', num: 0x262938 },
    cobalt: { label: 'Sapphire Cobalt', hex: '#284a85', num: 0x284a85 },
  },
} as const;

export function getDefaultAppearanceForVocation(vocation: VocationId): CharacterAppearance {
  const cloakByVoc: Record<VocationId, CloakAccentId> = {
    knight: 'royal',
    sorcerer: 'crimson',
    druid: 'emerald',
    paladin: 'cobalt',
  };
  return {
    skinTone: 'fair',
    hairColor: vocation === 'sorcerer' ? 'ebony' : vocation === 'paladin' ? 'golden' : 'chestnut',
    cloakAccent: cloakByVoc[vocation] || 'royal',
  };
}

export function sanitizeAppearance(
  raw: Partial<CharacterAppearance> | null | undefined,
  vocation: VocationId = 'knight'
): CharacterAppearance {
  const def = getDefaultAppearanceForVocation(vocation);
  const skinTone = raw?.skinTone && raw.skinTone in APPEARANCE_PRESETS.skinTone ? raw.skinTone : def.skinTone;
  const hairColor = raw?.hairColor && raw.hairColor in APPEARANCE_PRESETS.hairColor ? raw.hairColor : def.hairColor;
  const cloakAccent =
    raw?.cloakAccent && raw.cloakAccent in APPEARANCE_PRESETS.cloakAccent ? raw.cloakAccent : def.cloakAccent;
  return { skinTone, hairColor, cloakAccent };
}

export const SKILL_LABELS: Record<SkillKey, string> = {
  magic: 'Magic Level',
  sword: 'Sword Fighting',
  axe: 'Axe Fighting',
  club: 'Club Fighting',
  distance: 'Distance Fighting',
  shielding: 'Shielding',
  fishing: 'Fishing',
};

export interface ActiveCondition {
  id: ConditionId;
  expiresAt: number;
  power?: number;
}

export const CONDITION_META: Record<ConditionId, { label: string; color: string; short: string }> = {
  poison: { label: 'Poisoned', color: '#4ade80', short: 'PSN' },
  burning: { label: 'Burning', color: '#fb923c', short: 'BRN' },
  haste: { label: 'Haste', color: '#38bdf8', short: 'HST' },
  slow: { label: 'Slowed', color: '#a78bfa', short: 'SLW' },
  mana_shield: { label: 'Mana Shield', color: '#60a5fa', short: 'SHD' },
  iron_stance: { label: 'Iron Bastion', color: '#fbbf24', short: 'BST' },
  sacred_ward: { label: 'Sacred Ward', color: '#fde047', short: 'WRD' },
  regen: { label: 'Vital Bloom', color: '#34d399', short: 'RGN' },
};

export interface VocationConfig {
  id: VocationId;
  name: string;
  title: string;
  description: string;
  accentHex: string;
  cloakColor: number;
  armorColor: number;
  baseHp: number;
  baseMp: number;
  hpPerLevel: number;
  mpPerLevel: number;
  baseCap: number;
  capPerLevel: number;
  hpRegenPerSec: number;
  mpRegenPerSec: number;
  attackRange: number;
  attackIntervalMs: number;
  primarySkill: SkillKey;
  primaryWeaponLabel?: string;
  primaryArchetypeLabel?: string;
  startingWeapon: string;
  startingShield?: string;
  startingArmor: string;
  spells: string[];
}

export const VOCATIONS: Record<VocationId, VocationConfig> = {
  knight: {
    id: 'knight',
    name: 'Knight',
    title: 'Vanguard of Eldoria',
    description: 'Master of melee weapons — swords, axes, and clubs — paired with heavy shields. High HP and Carry Capacity, auto-chasing enemies into close combat.',
    accentHex: '#d97706',
    cloakColor: 0x8b1e24,
    armorColor: 0x7a8594,
    baseHp: 220,
    baseMp: 60,
    hpPerLevel: 25,
    mpPerLevel: 8,
    baseCap: 470,
    capPerLevel: 25,
    hpRegenPerSec: 3.0,
    mpRegenPerSec: 1.5,
    attackRange: 1.9,
    attackIntervalMs: 2000,
    primarySkill: 'sword',
    primaryWeaponLabel: 'MELEE',
    primaryArchetypeLabel: 'Melee (Swords, Axes & Clubs)',
    startingWeapon: 'spike_sword',
    startingShield: 'dwarven_shield',
    startingArmor: 'plate_armor',
    spells: ['exura', 'exori_ico', 'utani_hur', 'exori_hur', 'exori', 'exeta_res', 'utamo_tempo', 'exori_gran'],
  },
  sorcerer: {
    id: 'sorcerer',
    name: 'Sorcerer',
    title: 'Pyromancer Mage · Arcanist',
    description: 'Devastating elemental Mage keeping 6–7m distance, kiting foes with fire waves, staves, and arcane wands.',
    accentHex: '#dc2626',
    cloakColor: 0x6d1d3a,
    armorColor: 0x262038,
    baseHp: 145,
    baseMp: 160,
    hpPerLevel: 10,
    mpPerLevel: 28,
    baseCap: 400,
    capPerLevel: 10,
    hpRegenPerSec: 1.4,
    mpRegenPerSec: 4.5,
    attackRange: 6.6,
    attackIntervalMs: 2000,
    primarySkill: 'magic',
    primaryWeaponLabel: 'MAGIC',
    primaryArchetypeLabel: 'Magic (Wands & Staves)',
    startingWeapon: 'wand_of_vortex',
    startingShield: 'wooden_shield',
    startingArmor: 'blue_robe',
    spells: ['exura', 'exori_vis', 'exori_flam', 'utamo_vita', 'exevo_flam_hur', 'exevo_mas_flam', 'exevo_vis_lux', 'exori_mort', 'exevo_gran_mas_flam'],
  },
  druid: {
    id: 'druid',
    name: 'Druid',
    title: 'Warden of Greenwood',
    description: 'Nature mystic holding 6–7m range with frost/earth spells, staves, and party healing.',
    accentHex: '#10b981',
    cloakColor: 0x1e5a3e,
    armorColor: 0x274036,
    baseHp: 150,
    baseMp: 155,
    hpPerLevel: 11,
    mpPerLevel: 27,
    baseCap: 400,
    capPerLevel: 10,
    hpRegenPerSec: 1.8,
    mpRegenPerSec: 4.5,
    attackRange: 6.6,
    attackIntervalMs: 2000,
    primarySkill: 'magic',
    primaryWeaponLabel: 'MAGIC',
    primaryArchetypeLabel: 'Magic (Rods & Staves)',
    startingWeapon: 'snakebite_rod',
    startingShield: 'wooden_shield',
    startingArmor: 'blue_robe',
    spells: ['exura', 'exori_frigo', 'exevo_frigo_hur', 'exura_sio', 'exevo_tera_hur', 'exura_gran_mas_res', 'exevo_mas_frigo', 'exevo_gran_mas_tera'],
  },
  paladin: {
    id: 'paladin',
    name: 'Paladin',
    title: 'Sacred Marksman',
    description: 'Agile distance hunter commanding the longest range (7.2–8.4m) with bows, crossbows, spears, and throwing blades.',
    accentHex: '#eab308',
    cloakColor: 0x2e4a7d,
    armorColor: 0x5c4734,
    baseHp: 185,
    baseMp: 110,
    hpPerLevel: 18,
    mpPerLevel: 16,
    baseCap: 430,
    capPerLevel: 20,
    hpRegenPerSec: 2.2,
    mpRegenPerSec: 3.0,
    attackRange: 7.6,
    attackIntervalMs: 2000,
    primarySkill: 'distance',
    primaryWeaponLabel: 'DISTANCE',
    primaryArchetypeLabel: 'Distance (Bows, Crossbows & Spears)',
    startingWeapon: 'elvish_bow',
    startingArmor: 'studded_armor',
    spells: ['exura', 'exori_con', 'utani_hur', 'exori_san', 'exevo_mas_san', 'utamo_san', 'exori_gran_con'],
  },
};

export type ItemSubType =
  | 'sword'
  | 'axe'
  | 'club'
  | 'bow'
  | 'crossbow'
  | 'spear'
  | 'throwing'
  | 'arrow'
  | 'bolt'
  | 'wand'
  | 'rod'
  | 'staff'
  | 'shield'
  | 'helmet'
  | 'armor'
  | 'legs'
  | 'boots'
  | 'amulet'
  | 'ring'
  | 'backpack'
  | 'consumable'
  | 'tool'
  | 'loot';

export type FoodGroup = 'meat' | 'fish' | 'bread' | 'fruit' | 'mushroom';

export const DEFAULT_INITIAL_FEED_SECONDS = 300;
export const MAX_FEED_SECONDS = 1200;

export interface ItemDef {
  id: string;
  name: string;
  category:
    | 'weapon'
    | 'shield'
    | 'armor'
    | 'head'
    | 'legs'
    | 'boots'
    | 'amulet'
    | 'ring'
    | 'backpack'
    | 'potion'
    | 'tool'
    | 'loot';
  subType?: ItemSubType;
  slot?: EquipSlot;
  weaponSkill?: SkillKey;
  attack?: number;
  defense?: number;
  armor?: number;
  magicBonus?: number;
  healingBonus?: number;
  manaBonus?: number;
  element?: DamageElement;
  range?: number;
  bagSlots?: number;
  minLevel?: number;
  allowedVocations?: VocationId[];
  twoHanded?: boolean;
  usesAmmo?: 'arrow' | 'bolt';
  projectileColor?: number;
  healHp?: number;
  healMp?: number;
  feedDurationSec?: number;
  foodGroup?: FoodGroup;
  rarity: ItemRarity;
  price: number;
  sellValue?: number;
  weight: number; // in oz
  stackable?: boolean;
  maxStack?: number;
  tradeable?: boolean;
  droppable?: boolean;
  description: string;
}

export const ITEMS: Record<string, ItemDef> = {
  // Swords
  dagger: { id: 'dagger', name: 'Steel Dagger', category: 'weapon', subType: 'sword', slot: 'weapon', weaponSkill: 'sword', attack: 16, defense: 10, range: 1.8, minLevel: 1, rarity: 'common', price: 42, sellValue: 24, weight: 14, stackable: false, maxStack: 1, tradeable: true, droppable: true, description: 'Lightweight double-edged dirk concealed easily by scouts and bandits.' },
  short_sword: { id: 'short_sword', name: 'Short Sword', category: 'weapon', subType: 'sword', slot: 'weapon', weaponSkill: 'sword', attack: 18, defense: 12, range: 1.85, minLevel: 1, rarity: 'common', price: 65, weight: 28, description: 'Compact single-edged gladius favored by town guards and initiates.' },
  long_sword: { id: 'long_sword', name: 'Long Sword', category: 'weapon', subType: 'sword', slot: 'weapon', weaponSkill: 'sword', attack: 23, defense: 16, range: 1.9, minLevel: 2, rarity: 'common', price: 145, weight: 36, description: 'Classic straight cruciform blade balanced for thrust and parry.' },
  spike_sword: { id: 'spike_sword', name: 'Ironfang Blade', category: 'weapon', subType: 'sword', slot: 'weapon', weaponSkill: 'sword', attack: 25, defense: 18, range: 1.9, minLevel: 1, rarity: 'common', price: 160, weight: 38, description: 'Serrated forged blade favored by Eldoria squires.' },
  steel_sword: { id: 'steel_sword', name: 'Steel Sword', category: 'weapon', subType: 'sword', slot: 'weapon', weaponSkill: 'sword', attack: 29, defense: 20, range: 1.95, minLevel: 4, rarity: 'uncommon', price: 320, weight: 40, description: 'Fullered high-carbon steel broadsword with brass crossguard.' },
  two_handed_sword: { id: 'two_handed_sword', name: 'Two-Handed Sword', category: 'weapon', subType: 'sword', slot: 'weapon', weaponSkill: 'sword', attack: 39, defense: 22, range: 2.1, minLevel: 6, allowedVocations: ['knight'], twoHanded: true, rarity: 'uncommon', price: 620, weight: 58, description: 'Sweeping claymore requiring both hands for devastating cleaves.' },
  knight_sword: { id: 'knight_sword', name: 'Knight Sword', category: 'weapon', subType: 'sword', slot: 'weapon', weaponSkill: 'sword', attack: 36, defense: 25, range: 1.95, minLevel: 8, allowedVocations: ['knight'], rarity: 'rare', price: 740, weight: 43, description: 'Royal gilded knightly arming sword engraved with crest runes.' },
  bright_sword: { id: 'bright_sword', name: 'Sunsteel Blade', category: 'weapon', subType: 'sword', slot: 'weapon', weaponSkill: 'sword', attack: 38, defense: 26, range: 1.95, minLevel: 8, rarity: 'rare', price: 820, weight: 42, description: 'Radiant tempered steel imbued with solar light.' },
  dragon_slayer: { id: 'dragon_slayer', name: 'Dragon Slayer', category: 'weapon', subType: 'sword', slot: 'weapon', weaponSkill: 'sword', attack: 54, defense: 30, range: 2.15, minLevel: 14, allowedVocations: ['knight'], twoHanded: true, rarity: 'epic', price: 2400, weight: 64, description: 'Colossal two-handed relic forged to cleave drake scales.' },
  legendary_sword: { id: 'legendary_sword', name: 'Legendary Sword', category: 'weapon', subType: 'sword', slot: 'weapon', weaponSkill: 'sword', attack: 64, defense: 34, magicBonus: 2, range: 2.2, minLevel: 18, allowedVocations: ['knight'], twoHanded: true, rarity: 'legendary', price: 4200, sellValue: 2600, weight: 66, description: 'Mythic sovereign greatsword radiating golden sunfire along a rune-carved edge.' },

  // Axes
  hand_axe: { id: 'hand_axe', name: 'Hand Axe', category: 'weapon', subType: 'axe', slot: 'weapon', weaponSkill: 'axe', attack: 19, defense: 10, range: 1.85, minLevel: 1, rarity: 'common', price: 55, weight: 24, description: 'Compact single-bit woodman hatchet suited for swift chops.' },
  battle_axe: { id: 'battle_axe', name: 'Battle Axe', category: 'weapon', subType: 'axe', slot: 'weapon', weaponSkill: 'axe', attack: 27, defense: 14, range: 1.95, minLevel: 3, rarity: 'common', price: 230, weight: 42, description: 'Double-crescent iron battle axe balanced for shield-splitting.' },
  dwarven_axe: { id: 'dwarven_axe', name: 'Forgeguard Battleaxe', category: 'weapon', subType: 'axe', slot: 'weapon', weaponSkill: 'axe', attack: 32, defense: 19, range: 1.95, minLevel: 4, rarity: 'uncommon', price: 420, weight: 44, description: 'Heavy bearded axe tempered in mountain forges.' },
  steel_axe: { id: 'steel_axe', name: 'Steel Axe', category: 'weapon', subType: 'axe', slot: 'weapon', weaponSkill: 'axe', attack: 34, defense: 17, range: 1.95, minLevel: 5, rarity: 'uncommon', price: 490, weight: 45, description: 'Broad forged steel blade with brass-riveted oak haft.' },
  two_handed_axe: { id: 'two_handed_axe', name: 'Two-Handed Axe', category: 'weapon', subType: 'axe', slot: 'weapon', weaponSkill: 'axe', attack: 44, defense: 16, range: 2.1, minLevel: 8, allowedVocations: ['knight'], twoHanded: true, rarity: 'rare', price: 890, weight: 61, description: 'Long-hafted executioner great-axe swung with both hands.' },
  fire_axe: { id: 'fire_axe', name: 'Cinderfang Axe', category: 'weapon', subType: 'axe', slot: 'weapon', weaponSkill: 'axe', attack: 46, defense: 20, range: 2.0, minLevel: 10, rarity: 'rare', price: 1450, weight: 48, description: 'Blazing crescent blade glowing with ember sigils.' },
  war_axe: { id: 'war_axe', name: 'War Axe', category: 'weapon', subType: 'axe', slot: 'weapon', weaponSkill: 'axe', attack: 58, defense: 22, range: 2.15, minLevel: 14, allowedVocations: ['knight'], twoHanded: true, rarity: 'epic', price: 2650, weight: 65, description: 'Brutal twin-horned war cleaver forged for front-line vanguard captains.' },

  // Clubs & Hammers
  wooden_club: { id: 'wooden_club', name: 'Wooden Club', category: 'weapon', subType: 'club', slot: 'weapon', weaponSkill: 'club', attack: 16, defense: 10, range: 1.85, minLevel: 1, rarity: 'common', price: 30, weight: 26, description: 'Knotted hardwood cudgel reinforced with iron bands.' },
  iron_hammer: { id: 'iron_hammer', name: 'Iron Hammer', category: 'weapon', subType: 'club', slot: 'weapon', weaponSkill: 'club', attack: 24, defense: 14, range: 1.9, minLevel: 2, rarity: 'common', price: 140, weight: 40, description: 'Heavy squared-face blacksmith war hammer.' },
  morning_star: { id: 'morning_star', name: 'Starspire Mace', category: 'weapon', subType: 'club', slot: 'weapon', weaponSkill: 'club', attack: 26, defense: 14, range: 1.9, minLevel: 2, rarity: 'common', price: 185, weight: 46, description: 'Spiked iron mace capable of shattering bone armor.' },
  battle_hammer: { id: 'battle_hammer', name: 'Battle Hammer', category: 'weapon', subType: 'club', slot: 'weapon', weaponSkill: 'club', attack: 34, defense: 17, range: 1.95, minLevel: 5, rarity: 'uncommon', price: 470, weight: 50, description: 'Flanged steel maul with brass spike and spiked pommel.' },
  skull_staff: { id: 'skull_staff', name: 'Ossuary Staff', category: 'weapon', subType: 'club', slot: 'weapon', weaponSkill: 'club', attack: 38, defense: 16, magicBonus: 3, range: 2.0, minLevel: 8, rarity: 'rare', price: 980, weight: 34, description: 'Cursed war staff salvaged from Ashen Necropolis.' },
  heavy_war_hammer: { id: 'heavy_war_hammer', name: 'Heavy War Hammer', category: 'weapon', subType: 'club', slot: 'weapon', weaponSkill: 'club', attack: 52, defense: 20, range: 2.1, minLevel: 12, allowedVocations: ['knight'], twoHanded: true, rarity: 'epic', price: 1950, weight: 72, description: 'Crushing two-handed siege maul that fractures stone and plate alike.' },

  // Ranged Weapons & Ammunition (Paladin always longest range: 7.2m .. 8.4m)
  bow: { id: 'bow', name: 'Bow', category: 'weapon', subType: 'bow', slot: 'weapon', weaponSkill: 'distance', attack: 24, range: 7.5, minLevel: 1, allowedVocations: ['paladin'], twoHanded: true, usesAmmo: 'arrow', projectileColor: 0xe2b872, rarity: 'common', price: 110, weight: 24, description: 'Ashwood hunting bow designed for agile marksmen.' },
  elvish_bow: { id: 'elvish_bow', name: 'Sylvan Longbow', category: 'weapon', subType: 'bow', slot: 'weapon', weaponSkill: 'distance', attack: 27, range: 7.6, minLevel: 1, allowedVocations: ['paladin'], twoHanded: true, usesAmmo: 'arrow', projectileColor: 0x34d399, rarity: 'common', price: 165, weight: 26, description: 'Supple yew longbow built for long-range kiting.' },
  crossbow: { id: 'crossbow', name: 'Crossbow', category: 'weapon', subType: 'crossbow', slot: 'weapon', weaponSkill: 'distance', attack: 37, range: 7.9, minLevel: 5, allowedVocations: ['paladin'], twoHanded: true, usesAmmo: 'bolt', projectileColor: 0x94a3b8, rarity: 'uncommon', price: 540, weight: 36, description: 'Steel-prodded mechanical crossbow firing high-velocity bolts.' },
  composite_hornbow: { id: 'composite_hornbow', name: 'Recurve Warbow', category: 'weapon', subType: 'bow', slot: 'weapon', weaponSkill: 'distance', attack: 43, range: 7.9, minLevel: 8, allowedVocations: ['paladin'], twoHanded: true, usesAmmo: 'arrow', projectileColor: 0xfacc15, rarity: 'rare', price: 1350, weight: 31, description: 'Laminated recurve bow firing armor-piercing shafts.' },
  hunting_spear: { id: 'hunting_spear', name: 'Ashwood Hunting Spear', category: 'weapon', subType: 'spear', slot: 'weapon', weaponSkill: 'distance', attack: 25, defense: 10, range: 7.2, minLevel: 1, allowedVocations: ['paladin'], projectileColor: 0xd9b382, rarity: 'common', price: 130, weight: 22, description: 'Balanced throwing spear leaving off-hand free for a shield.' },
  elven_javelin: { id: 'elven_javelin', name: 'Sylvan War Javelin', category: 'weapon', subType: 'spear', slot: 'weapon', weaponSkill: 'distance', attack: 39, defense: 16, range: 7.4, minLevel: 7, allowedVocations: ['paladin'], projectileColor: 0x6ee7b7, rarity: 'rare', price: 880, weight: 24, description: 'Leaf-tipped hunter javelin etched for wind-true flight.' },
  royal_throwing_knives: { id: 'royal_throwing_knives', name: 'Royal Throwing Knives', category: 'weapon', subType: 'throwing', slot: 'weapon', weaponSkill: 'distance', attack: 33, defense: 12, range: 7.3, minLevel: 5, allowedVocations: ['paladin'], projectileColor: 0xe2e8f0, rarity: 'uncommon', price: 520, weight: 16, description: 'Bandolier of balanced steel throwing blades usable with a shield.' },
  enchanted_shuriken: { id: 'enchanted_shuriken', name: 'Astral Throwing Stars', category: 'weapon', subType: 'throwing', slot: 'weapon', weaponSkill: 'distance', attack: 46, defense: 18, magicBonus: 2, element: 'holy', range: 7.5, minLevel: 12, allowedVocations: ['paladin'], projectileColor: 0xfde047, rarity: 'epic', price: 1950, weight: 14, description: 'Gleaming four-point holy throwing stars crafted in Port Solis.' },
  arbalest_of_dawn: { id: 'arbalest_of_dawn', name: 'Arbalest of Dawn', category: 'weapon', subType: 'crossbow', slot: 'weapon', weaponSkill: 'distance', attack: 52, element: 'holy', range: 8.1, minLevel: 12, allowedVocations: ['paladin'], twoHanded: true, usesAmmo: 'bolt', projectileColor: 0xfef08a, rarity: 'epic', price: 2300, weight: 38, description: 'Gilded repeating siege arbalest firing radiant sun-bolts.' },
  windforce_longbow: { id: 'windforce_longbow', name: 'Windforce Longbow', category: 'weapon', subType: 'bow', slot: 'weapon', weaponSkill: 'distance', attack: 56, range: 8.2, minLevel: 16, allowedVocations: ['paladin'], twoHanded: true, usesAmmo: 'arrow', projectileColor: 0x38bdf8, rarity: 'epic', price: 2900, weight: 29, description: 'Storm-carved greatbow whose arrows pierce armor at extreme range.' },
  sovereign_warbow: { id: 'sovereign_warbow', name: 'Sovereign Sunbow', category: 'weapon', subType: 'bow', slot: 'weapon', weaponSkill: 'distance', attack: 64, magicBonus: 3, element: 'holy', range: 8.4, minLevel: 22, allowedVocations: ['paladin'], twoHanded: true, usesAmmo: 'arrow', projectileColor: 0xfbbf24, rarity: 'legendary', price: 4700, weight: 30, description: 'Mythic golden warbow forged for Eldoria and Port Solis master archers.' },
  starlight_crossbow: { id: 'starlight_crossbow', name: 'Starlight Repeater', category: 'weapon', subType: 'crossbow', slot: 'weapon', weaponSkill: 'distance', attack: 62, magicBonus: 2, element: 'holy', range: 8.4, minLevel: 20, allowedVocations: ['paladin'], twoHanded: true, usesAmmo: 'bolt', projectileColor: 0xa5f3fc, rarity: 'legendary', price: 4400, weight: 39, description: 'Astral-framed heavy repeater launching starlight bolts across battlefields.' },
  arrows: { id: 'arrows', name: 'Arrows', category: 'shield', subType: 'arrow', slot: 'ammo', weaponSkill: 'distance', attack: 8, minLevel: 1, allowedVocations: ['paladin'], projectileColor: 0xe2b872, rarity: 'common', price: 4, weight: 0.3, stackable: true, maxStack: 100, description: 'Fletched iron-tipped arrows. Equip in Ammunition slot or carry in pack (+8 Atk with Bows).' },
  piercing_arrows: { id: 'piercing_arrows', name: 'Piercing Steel Arrows', category: 'shield', subType: 'arrow', slot: 'ammo', weaponSkill: 'distance', attack: 12, minLevel: 6, allowedVocations: ['paladin'], projectileColor: 0x93c5fd, rarity: 'uncommon', price: 7, weight: 0.3, stackable: true, maxStack: 100, description: 'Bodkin-tipped steel arrows (+12 Atk with Bows).' },
  sunfire_arrows: { id: 'sunfire_arrows', name: 'Sunfire Quiver Arrows', category: 'shield', subType: 'arrow', slot: 'ammo', weaponSkill: 'distance', attack: 18, element: 'holy', minLevel: 14, allowedVocations: ['paladin'], projectileColor: 0xfbbf24, rarity: 'epic', price: 15, weight: 0.3, stackable: true, maxStack: 100, description: 'Solar-tipped hunter shafts (+18 Atk with Bows).' },
  bolts: { id: 'bolts', name: 'Bolts', category: 'shield', subType: 'bolt', slot: 'ammo', weaponSkill: 'distance', attack: 13, minLevel: 5, allowedVocations: ['paladin'], projectileColor: 0xcbd5e1, rarity: 'uncommon', price: 6, weight: 0.4, stackable: true, maxStack: 100, description: 'Heavy steel crossbow quarrels (+13 Atk with Crossbows).' },
  silver_bolts: { id: 'silver_bolts', name: 'Silvered Bolts', category: 'shield', subType: 'bolt', slot: 'ammo', weaponSkill: 'distance', attack: 17, element: 'holy', minLevel: 10, allowedVocations: ['paladin'], projectileColor: 0xe2e8f0, rarity: 'rare', price: 11, weight: 0.4, stackable: true, maxStack: 100, description: 'Silver-tipped bolts effective against undead (+17 Atk with Crossbows).' },
  adamant_bolts: { id: 'adamant_bolts', name: 'Adamant Siege Bolts', category: 'shield', subType: 'bolt', slot: 'ammo', weaponSkill: 'distance', attack: 22, element: 'holy', minLevel: 16, allowedVocations: ['paladin'], projectileColor: 0x38bdf8, rarity: 'epic', price: 18, weight: 0.4, stackable: true, maxStack: 100, description: 'Armor-cracking adamant bolts (+22 Atk with Crossbows).' },

  // Arcane Wands, Rods & Staves (Mage & Druid intermediate range: 6.5m .. 7.0m)
  wand_of_vortex: { id: 'wand_of_vortex', name: 'Stormspire Wand', category: 'weapon', subType: 'wand', slot: 'weapon', weaponSkill: 'magic', element: 'energy', attack: 24, magicBonus: 2, range: 6.5, minLevel: 1, allowedVocations: ['sorcerer'], projectileColor: 0x38bdf8, rarity: 'common', price: 140, weight: 18, description: 'Channels crackling arcane bolts from mid-range.' },
  ember_wand: { id: 'ember_wand', name: 'Emberling Wand', category: 'weapon', subType: 'wand', slot: 'weapon', weaponSkill: 'magic', element: 'fire', attack: 31, magicBonus: 4, range: 6.6, minLevel: 4, allowedVocations: ['sorcerer'], projectileColor: 0xfb923c, rarity: 'uncommon', price: 360, weight: 18, description: 'Ruby-capped pyromancer wand hurling searing firebolts.' },
  astral_staff: { id: 'astral_staff', name: 'Astral Spellstaff', category: 'weapon', subType: 'staff', slot: 'weapon', weaponSkill: 'magic', element: 'energy', attack: 44, magicBonus: 7, manaBonus: 35, range: 6.8, minLevel: 10, allowedVocations: ['sorcerer'], twoHanded: true, projectileColor: 0x818cf8, rarity: 'rare', price: 1350, weight: 28, description: 'Twin-ringed arcane quarterstaff channeling celestial lightning.' },
  chronoweaver_wand: { id: 'chronoweaver_wand', name: 'Chronoweaver Wand', category: 'weapon', subType: 'wand', slot: 'weapon', weaponSkill: 'magic', element: 'energy', attack: 47, magicBonus: 8, manaBonus: 45, range: 6.9, minLevel: 15, allowedVocations: ['sorcerer'], projectileColor: 0xa78bfa, rarity: 'epic', price: 2500, weight: 19, description: 'Ornate sapphire spire pulsing with accelerated spellcraft.' },
  wand_of_inferno: { id: 'wand_of_inferno', name: 'Cinderheart Wand', category: 'weapon', subType: 'wand', slot: 'weapon', weaponSkill: 'magic', element: 'fire', attack: 42, magicBonus: 6, range: 6.8, minLevel: 8, allowedVocations: ['sorcerer'], projectileColor: 0xf97316, rarity: 'epic', price: 1900, weight: 21, description: 'Unleashes scorching cinder lances from a ruby focus.' },
  voidfire_archstaff: { id: 'voidfire_archstaff', name: 'Voidfire Archstaff', category: 'weapon', subType: 'staff', slot: 'weapon', weaponSkill: 'magic', element: 'fire', attack: 58, magicBonus: 11, manaBonus: 70, range: 7.0, minLevel: 22, allowedVocations: ['sorcerer'], twoHanded: true, projectileColor: 0xf43f5e, rarity: 'legendary', price: 4500, weight: 30, description: 'Crown-tier archmage staff crowned by an obsidian solar orb.' },
  snakebite_rod: { id: 'snakebite_rod', name: 'Venomroot Rod', category: 'weapon', subType: 'rod', slot: 'weapon', weaponSkill: 'magic', element: 'earth', attack: 23, magicBonus: 2, range: 6.5, minLevel: 1, allowedVocations: ['druid'], projectileColor: 0x4ade80, rarity: 'common', price: 140, weight: 18, description: 'Carved elder rod humming with woodland venom.' },
  elderbranch_staff: { id: 'elderbranch_staff', name: 'Elderbranch Staff', category: 'weapon', subType: 'staff', slot: 'weapon', weaponSkill: 'magic', element: 'earth', attack: 30, magicBonus: 4, healingBonus: 10, range: 6.6, minLevel: 4, allowedVocations: ['druid'], twoHanded: true, projectileColor: 0x34d399, rarity: 'uncommon', price: 350, weight: 25, description: 'Living heartwood staff boosting druid nature and healing rites.' },
  verdant_rod: { id: 'verdant_rod', name: 'Verdant Life Rod', category: 'weapon', subType: 'rod', slot: 'weapon', weaponSkill: 'magic', element: 'earth', attack: 43, magicBonus: 6, healingBonus: 18, range: 6.8, minLevel: 10, allowedVocations: ['druid'], projectileColor: 0x10b981, rarity: 'rare', price: 1300, weight: 19, description: 'Emerald-blossomed druidic rod empowering bloom magic.' },
  frostbloom_staff: { id: 'frostbloom_staff', name: 'Frostbloom Archstaff', category: 'weapon', subType: 'staff', slot: 'weapon', weaponSkill: 'magic', element: 'ice', attack: 47, magicBonus: 8, healingBonus: 22, range: 6.9, minLevel: 15, allowedVocations: ['druid'], twoHanded: true, projectileColor: 0x67e8f9, rarity: 'epic', price: 2450, weight: 28, description: 'Crystalline winterwood staff uniting glacial fury and mending.' },
  hailstorm_rod: { id: 'hailstorm_rod', name: 'Glacierfang Rod', category: 'weapon', subType: 'rod', slot: 'weapon', weaponSkill: 'magic', element: 'ice', attack: 41, magicBonus: 6, range: 6.8, minLevel: 8, allowedVocations: ['druid'], projectileColor: 0x67e8f9, rarity: 'epic', price: 1850, weight: 21, description: 'Crystalline frost rod summoning glacial shards.' },
  yggdrasil_staff: { id: 'yggdrasil_staff', name: 'Yggdrasil Worldstaff', category: 'weapon', subType: 'staff', slot: 'weapon', weaponSkill: 'magic', element: 'earth', attack: 56, magicBonus: 10, healingBonus: 32, range: 7.0, minLevel: 22, allowedVocations: ['druid'], twoHanded: true, projectileColor: 0x22c55e, rarity: 'legendary', price: 4500, weight: 30, description: 'Sacred living staff crowned by a floating jade seed.' },

  // Shields
  wooden_shield: { id: 'wooden_shield', name: 'Wooden Shield', category: 'shield', subType: 'shield', slot: 'shield', defense: 14, minLevel: 1, rarity: 'common', price: 60, weight: 28, description: 'Iron-rimmed oak round shield.' },
  iron_shield: { id: 'iron_shield', name: 'Iron Shield', category: 'shield', subType: 'shield', slot: 'shield', defense: 20, minLevel: 2, rarity: 'common', price: 145, weight: 38, description: 'Riveted iron heater shield forged with a central boss.' },
  steel_shield: { id: 'steel_shield', name: 'Steel Shield', category: 'shield', subType: 'shield', slot: 'shield', defense: 25, minLevel: 4, rarity: 'uncommon', price: 290, weight: 44, description: 'Tempered steel kite shield with beveled rim.' },
  dwarven_shield: { id: 'dwarven_shield', name: 'Ironcrest Kite Shield', category: 'shield', subType: 'shield', slot: 'shield', defense: 26, minLevel: 1, rarity: 'uncommon', price: 260, weight: 46, description: 'Sturdy octagonal steel kite shield.' },
  knight_shield: { id: 'knight_shield', name: 'Knight Shield', category: 'shield', subType: 'shield', slot: 'shield', defense: 31, minLevel: 8, allowedVocations: ['knight'], rarity: 'rare', price: 780, weight: 50, description: 'Heraldic crimson-and-gold crest shield carried by Eldoria knights.' },
  dragon_shield: { id: 'dragon_shield', name: 'Emberscale Shield', category: 'shield', subType: 'shield', slot: 'shield', defense: 35, minLevel: 10, rarity: 'rare', price: 1150, weight: 52, description: 'Crimson-enameled heater shield resistant to flame.' },
  mastermind_shield: { id: 'mastermind_shield', name: 'Aegis of Eldoria', category: 'shield', subType: 'shield', slot: 'shield', defense: 43, minLevel: 14, rarity: 'epic', price: 2800, weight: 58, description: 'Legendary gilded tower shield of Eldoria kings.' },

  // Helmets
  leather_helmet: { id: 'leather_helmet', name: 'Leather Helmet', category: 'head', subType: 'helmet', slot: 'head', armor: 4, minLevel: 1, rarity: 'common', price: 45, weight: 14, description: 'Supple stitched scouting leather helm.' },
  iron_helmet: { id: 'iron_helmet', name: 'Iron Helmet', category: 'head', subType: 'helmet', slot: 'head', armor: 6, minLevel: 2, rarity: 'common', price: 130, weight: 22, description: 'Forged iron spangenhelm with nasal guard.' },
  steel_helmet: { id: 'steel_helmet', name: 'Steel Helmet', category: 'head', subType: 'helmet', slot: 'head', armor: 8, minLevel: 5, rarity: 'uncommon', price: 360, weight: 26, description: 'Polished steel barbute helm with cheek plates.' },
  crown_helmet: { id: 'crown_helmet', name: 'Sovereign Helm', category: 'head', subType: 'helmet', slot: 'head', armor: 9, magicBonus: 1, minLevel: 8, rarity: 'rare', price: 780, weight: 28, description: 'Royal silver-crested war helm.' },
  knight_helmet: { id: 'knight_helmet', name: 'Knight Helmet', category: 'head', subType: 'helmet', slot: 'head', armor: 11, minLevel: 10, allowedVocations: ['knight', 'paladin'], rarity: 'rare', price: 1100, weight: 32, description: 'Plumed full-visor knightly helm trimmed in brass.' },

  // Armor
  leather_armor: { id: 'leather_armor', name: 'Leather Armor', category: 'armor', subType: 'armor', slot: 'armor', armor: 7, minLevel: 1, rarity: 'common', price: 75, weight: 36, description: 'Boiled leather jerkin with brass chest buckles.' },
  studded_armor: { id: 'studded_armor', name: 'Ranger Brigandine', category: 'armor', subType: 'armor', slot: 'armor', armor: 9, minLevel: 1, rarity: 'common', price: 120, weight: 48, description: 'Reinforced studded ranger brigandine.' },
  chain_armor: { id: 'chain_armor', name: 'Chain Armor', category: 'armor', subType: 'armor', slot: 'armor', armor: 11, minLevel: 2, rarity: 'common', price: 195, weight: 58, description: 'Interlocked steel mail hauberk over padded gambeson.' },
  scale_armor: { id: 'scale_armor', name: 'Scale Armor', category: 'armor', subType: 'armor', slot: 'armor', armor: 13, minLevel: 4, rarity: 'uncommon', price: 350, weight: 68, description: 'Overlapping bronze-trimmed lamellar scales guarding vital organs.' },
  plate_armor: { id: 'plate_armor', name: 'Plate Armor', category: 'armor', subType: 'armor', slot: 'armor', armor: 14, minLevel: 1, rarity: 'common', price: 240, weight: 76, description: 'Standard steel breastplate of the Eldoria guard.' },
  blue_robe: { id: 'blue_robe', name: 'Astral Silk Vestment', category: 'armor', subType: 'armor', slot: 'armor', armor: 10, magicBonus: 4, minLevel: 1, allowedVocations: ['sorcerer', 'druid'], rarity: 'uncommon', price: 460, weight: 22, description: 'Featherlight enchanted silk amplifying spellcraft.' },
  knight_armor: { id: 'knight_armor', name: 'Knight Armor', category: 'armor', subType: 'armor', slot: 'armor', armor: 18, minLevel: 8, allowedVocations: ['knight', 'paladin'], rarity: 'rare', price: 980, weight: 82, description: 'Ornate burnished knightly cuirass forged with gold filigree.' },
  dragon_armor: { id: 'dragon_armor', name: 'Dragon Armor', category: 'armor', subType: 'armor', slot: 'armor', armor: 21, minLevel: 14, rarity: 'epic', price: 2450, weight: 84, description: 'Crimson drake-forged plate crowned with horned shoulder crests.' },
  dragon_scale_mail: { id: 'dragon_scale_mail', name: 'Wyrmscale Hauberk', category: 'armor', subType: 'armor', slot: 'armor', armor: 23, minLevel: 16, rarity: 'epic', price: 3400, weight: 85, description: 'Interlocking emerald drake scales of unmatched resilience.' },

  // Legs
  leather_legs: { id: 'leather_legs', name: 'Leather Legs', category: 'legs', subType: 'legs', slot: 'legs', armor: 4, minLevel: 1, rarity: 'common', price: 65, weight: 22, description: 'Cured hide leg guards reinforced with knee straps.' },
  plate_legs: { id: 'plate_legs', name: 'Plate Legs', category: 'legs', subType: 'legs', slot: 'legs', armor: 8, minLevel: 1, rarity: 'common', price: 180, weight: 42, description: 'Articulated steel greaves.' },
  knight_legs: { id: 'knight_legs', name: 'Knight Legs', category: 'legs', subType: 'legs', slot: 'legs', armor: 11, minLevel: 8, allowedVocations: ['knight', 'paladin'], rarity: 'rare', price: 820, weight: 46, description: 'Fluted knightly cuisses and poleyns gilded in gold.' },

  // Boots
  leather_boots: { id: 'leather_boots', name: 'Leather Boots', category: 'boots', subType: 'boots', slot: 'boots', armor: 3, minLevel: 1, rarity: 'common', price: 40, weight: 10, description: 'Sturdy cuffed trail boots.' },
  steel_boots: { id: 'steel_boots', name: 'Steel Boots', category: 'boots', subType: 'boots', slot: 'boots', armor: 6, minLevel: 6, rarity: 'rare', price: 640, weight: 28, description: 'Heavy steel-shod sabatons with buckled shin plates.' },
  boots_of_haste: { id: 'boots_of_haste', name: 'Boots of Haste', category: 'boots', subType: 'boots', slot: 'boots', armor: 5, minLevel: 8, rarity: 'epic', price: 2100, weight: 7.5, description: 'Winged crimson traveler boots increasing stride velocity.' },

  // Amulets & Rings
  amulet_of_loss: { id: 'amulet_of_loss', name: 'Amulet of Loss', category: 'amulet', subType: 'amulet', slot: 'amulet', armor: 1, minLevel: 1, rarity: 'rare', price: 1000, sellValue: 500, weight: 2.0, tradeable: true, droppable: true, description: 'Sacred golden-jade pendant consumed upon death to protect your equipment and backpack from dropping.' },
  amulet_of_safeguard: { id: 'amulet_of_safeguard', name: 'Amulet of Safeguard', category: 'amulet', subType: 'amulet', slot: 'amulet', armor: 1, minLevel: 1, rarity: 'epic', price: 10000, sellValue: 5000, weight: 2.0, tradeable: true, droppable: true, description: 'Warded gilded-sapphire amulet (10,000 gp). While worn in the amulet slot, protects your equipped gear, backpack, items inside it, and carried backpack gold from dropping on death. Consumed once on death.' },
  wolf_tooth_amulet: { id: 'wolf_tooth_amulet', name: 'Wolf Tooth Amulet', category: 'amulet', subType: 'amulet', slot: 'amulet', armor: 2, minLevel: 1, rarity: 'uncommon', price: 140, weight: 1.8, description: 'Braided leather cord bearing a carved wolf fang charm.' },
  platinum_amulet: { id: 'platinum_amulet', name: 'Platinum Amulet', category: 'amulet', subType: 'amulet', slot: 'amulet', armor: 4, magicBonus: 2, minLevel: 6, rarity: 'rare', price: 820, weight: 2.5, description: 'Warded platinum pendant reducing incoming blows.' },
  dragon_amulet: { id: 'dragon_amulet', name: 'Dragonfire Amulet', category: 'amulet', subType: 'amulet', slot: 'amulet', armor: 5, magicBonus: 3, minLevel: 12, rarity: 'epic', price: 1900, weight: 3.0, description: 'Ruby-hearted drake medallion radiating ember wards.' },
  silver_ring: { id: 'silver_ring', name: 'Silver Ring', category: 'ring', subType: 'ring', slot: 'ring', armor: 1, minLevel: 1, rarity: 'common', price: 110, weight: 0.6, description: 'Etched silver band worn for steadfast guard.' },
  power_ring: { id: 'power_ring', name: 'Power Ring', category: 'ring', subType: 'ring', slot: 'ring', attack: 4, armor: 1, minLevel: 5, rarity: 'rare', price: 580, weight: 0.8, description: 'Heavy gold signet channeling martial force into every strike (+4 Atk).' },
  ring_of_healing: { id: 'ring_of_healing', name: 'Ring of Healing', category: 'ring', subType: 'ring', slot: 'ring', armor: 1, magicBonus: 3, minLevel: 6, rarity: 'rare', price: 750, weight: 0.8, description: 'Emerald signet emitting soothing vitality and arcane clarity.' },

  // Equippable Backpacks (expand usable inventory grid from 12 base slots up to 24)
  leather_backpack: { id: 'leather_backpack', name: 'Traveler Backpack', category: 'backpack', subType: 'loot', slot: 'backpack', bagSlots: 16, minLevel: 1, rarity: 'common', price: 45, sellValue: 25, weight: 8.0, stackable: false, maxStack: 1, tradeable: true, droppable: true, description: 'Sturdy buckled leather pack expanding your inventory to 16 slots.' },
  expedition_backpack: { id: 'expedition_backpack', name: 'Expedition Backpack', category: 'backpack', subType: 'loot', slot: 'backpack', bagSlots: 20, armor: 1, minLevel: 3, rarity: 'uncommon', price: 280, sellValue: 165, weight: 9.0, stackable: false, maxStack: 1, tradeable: true, droppable: true, description: 'Brass-framed trail pack with side pouches expanding inventory to 20 slots (+1 Arm).' },
  dragonhide_backpack: { id: 'dragonhide_backpack', name: 'Dragonhide Backpack', category: 'backpack', subType: 'loot', slot: 'backpack', bagSlots: 24, armor: 2, minLevel: 8, rarity: 'rare', price: 950, sellValue: 570, weight: 9.5, stackable: false, maxStack: 1, tradeable: true, droppable: true, description: 'Reinforced emerald drake-hide pack unlocking full 24 inventory slots (+2 Arm).' },

  // Tools & Consumables (Food grants Tibia-style feeding duration for HP/MP regen; potions heal directly)
  fishing_rod: { id: 'fishing_rod', name: 'Willow Fishing Rod', category: 'tool', subType: 'tool', rarity: 'common', price: 35, weight: 8.5, stackable: false, maxStack: 1, tradeable: true, droppable: true, description: 'Cast near rivers, moats, or fountains to train Fishing and catch fresh fish.' },
  shovel: { id: 'shovel', name: 'Desert Shovel', category: 'tool', subType: 'tool', rarity: 'common', price: 65, sellValue: 35, weight: 14.0, stackable: false, maxStack: 1, tradeable: true, droppable: true, description: 'Iron-shod digging spade used to open loose sand seams and hidden tomb shafts across the North Desert.' },
  rope: { id: 'rope', name: 'Braided Climber Rope', category: 'tool', subType: 'tool', rarity: 'common', price: 50, sellValue: 25, weight: 9.0, stackable: false, maxStack: 1, tradeable: true, droppable: true, description: 'Sturdy hemp rope used to climb out of sunlit rope spots inside underground vaults and desert tombs.' },
  // Stage 4: Great North Desert, Egypt & Pharaoh High-Tier Items (Lv.50–100+)
  khopesh_of_the_sun: { id: 'khopesh_of_the_sun', name: 'Khopesh of the Sun', category: 'weapon', subType: 'sword', slot: 'weapon', weaponSkill: 'sword', element: 'holy', attack: 72, defense: 30, minLevel: 55, allowedVocations: ['knight'], rarity: 'epic', price: 8500, sellValue: 4800, weight: 46, description: 'Curved royal khopesh forged in Egypt solar kilns, prized by desert knights.' },
  anubis_waraxe: { id: 'anubis_waraxe', name: 'Anubis Waraxe', category: 'weapon', subType: 'axe', slot: 'weapon', weaponSkill: 'axe', element: 'death', attack: 78, defense: 26, minLevel: 60, allowedVocations: ['knight'], rarity: 'legendary', price: 11500, sellValue: 6400, weight: 58, description: 'Obsidian double-bladed executioner axe blessed by the tomb guardians.' },
  ra_judgment_maul: { id: 'ra_judgment_maul', name: "Ra's Judgment Maul", category: 'weapon', subType: 'club', slot: 'weapon', weaponSkill: 'club', element: 'holy', attack: 76, defense: 28, minLevel: 60, allowedVocations: ['knight'], rarity: 'legendary', price: 11200, sellValue: 6200, weight: 62, description: 'Gilded sun-crested warhammer capable of shattering granite sarcophagi.' },
  horus_recurve_bow: { id: 'horus_recurve_bow', name: 'Horus Recurve Bow', category: 'weapon', subType: 'bow', slot: 'weapon', weaponSkill: 'distance', element: 'holy', attack: 74, magicBonus: 3, range: 8.5, minLevel: 60, allowedVocations: ['paladin'], twoHanded: true, usesAmmo: 'arrow', projectileColor: 0xfbbf24, rarity: 'legendary', price: 11400, sellValue: 6300, weight: 30, description: 'Falcon-winged recurve greatbow firing blazing shafts across the dunes.' },
  nile_archstaff: { id: 'nile_archstaff', name: 'Nile Archstaff', category: 'weapon', subType: 'staff', slot: 'weapon', weaponSkill: 'magic', element: 'energy', attack: 70, magicBonus: 14, manaBonus: 110, healingBonus: 28, range: 7.1, minLevel: 62, allowedVocations: ['sorcerer', 'druid'], twoHanded: true, projectileColor: 0x38bdf8, rarity: 'legendary', price: 11800, sellValue: 6500, weight: 31, description: 'Lapis-inlaid sovereign staff echoing the eternal current of the Nile.' },
  pharaoh_crown: { id: 'pharaoh_crown', name: 'Crown of Akhenor', category: 'head', subType: 'helmet', slot: 'head', armor: 15, magicBonus: 4, minLevel: 65, rarity: 'legendary', price: 14000, sellValue: 7800, weight: 24, description: 'Ceremonial nemes diadem forged from hammered sun-gold and lapis lazuli.' },
  scarab_carapace_plate: { id: 'scarab_carapace_plate', name: 'Scarab Carapace Plate', category: 'armor', subType: 'armor', slot: 'armor', armor: 27, minLevel: 60, rarity: 'epic', price: 9800, sellValue: 5400, weight: 78, description: 'Iridescent chitin-plated cuirass impervious to sandstorm and venom.' },
  sunshield_aegis: { id: 'sunshield_aegis', name: 'Sunshield Aegis', category: 'shield', subType: 'shield', slot: 'shield', defense: 49, minLevel: 62, rarity: 'legendary', price: 12000, sellValue: 6800, weight: 56, description: 'Radiant solar disc shield forged for defenders of the Royal Palace.' },
  ankh_amulet: { id: 'ankh_amulet', name: 'Golden Ankh Amulet', category: 'amulet', subType: 'amulet', slot: 'amulet', armor: 6, magicBonus: 4, minLevel: 55, rarity: 'epic', price: 4600, sellValue: 2600, weight: 2.8, description: 'Sacred desert pendant radiating protective warmth.' },
  ring_of_the_nile: { id: 'ring_of_the_nile', name: 'Ring of the Nile', category: 'ring', subType: 'ring', slot: 'ring', armor: 2, magicBonus: 5, minLevel: 58, rarity: 'epic', price: 4800, sellValue: 2700, weight: 0.9, description: 'Cool turquoise band channeling steady arcane clarity.' },
  pharaoh_signet: { id: 'pharaoh_signet', name: "Pharaoh's Signet", category: 'ring', subType: 'ring', slot: 'ring', attack: 8, armor: 3, magicBonus: 4, minLevel: 70, rarity: 'legendary', price: 13500, sellValue: 7500, weight: 1.0, description: 'Royal seal ring recovered from Pharaoh Akhenor inside the Great Pyramid.' },
  scarab_gem: { id: 'scarab_gem', name: 'Sunlit Scarab Gem', category: 'loot', subType: 'loot', rarity: 'rare', price: 420, sellValue: 320, weight: 1.5, stackable: true, maxStack: 100, description: 'Polished amber-and-lapis beetle stone prized by Egypt jewelers.' },
  mummy_linen: { id: 'mummy_linen', name: 'Embalmed Royal Linen', category: 'loot', subType: 'loot', rarity: 'uncommon', price: 240, sellValue: 185, weight: 1.8, stackable: true, maxStack: 100, description: 'Well-preserved spiced linen wrappings from ancient crypts.' },
  canopic_urn: { id: 'canopic_urn', name: 'Gilded Canopic Urn', category: 'loot', subType: 'loot', rarity: 'epic', price: 1150, sellValue: 880, weight: 6.0, stackable: true, maxStack: 50, description: 'Sealed ceremonial alabaster vessel bearing royal tomb glyphs.' },
  pharaoh_ankh_relic: { id: 'pharaoh_ankh_relic', name: 'Relic of Akhenor', category: 'loot', subType: 'loot', rarity: 'legendary', price: 4500, sellValue: 3600, weight: 5.0, stackable: true, maxStack: 25, description: 'Proof of defeating Pharaoh Akhenor deep beneath the Great Pyramid.' },
  supreme_health_potion: { id: 'supreme_health_potion', name: 'Supreme Health Potion', category: 'potion', subType: 'consumable', minLevel: 50, healHp: 580, rarity: 'rare', price: 220, sellValue: 120, weight: 3.1, stackable: true, maxStack: 100, description: 'Royal Egyptian elixir restoring 580 HP instantly.' },
  supreme_mana_potion: { id: 'supreme_mana_potion', name: 'Supreme Mana Potion', category: 'potion', subType: 'consumable', minLevel: 50, healMp: 420, rarity: 'rare', price: 210, sellValue: 115, weight: 3.0, stackable: true, maxStack: 100, description: 'Lapis-distilled lotus tonic restoring 420 MP instantly.' },
  rat_meat: { id: 'rat_meat', name: 'Roasted Haunch', category: 'potion', subType: 'consumable', feedDurationSec: 72, foodGroup: 'meat', rarity: 'common', price: 10, sellValue: 6, weight: 2.2, stackable: true, maxStack: 100, tradeable: true, droppable: true, description: 'Simple wild game meat. Feeds you for 1m 12s to sustain health and mana regeneration.' },
  meat: { id: 'meat', name: 'Fresh Meat', category: 'potion', subType: 'consumable', feedDurationSec: 120, foodGroup: 'meat', rarity: 'common', price: 16, sellValue: 9, weight: 3.5, stackable: true, maxStack: 100, tradeable: true, droppable: true, description: 'Hearty cut of wild meat. Feeds you for 2m 00s to sustain health and mana regeneration.' },
  ham: { id: 'ham', name: 'Smoked Ham', category: 'potion', subType: 'consumable', feedDurationSec: 240, foodGroup: 'meat', rarity: 'uncommon', price: 30, sellValue: 18, weight: 5.5, stackable: true, maxStack: 100, tradeable: true, droppable: true, description: 'Cured hunter ham. Feeds you for 4m 00s to sustain health and mana regeneration.' },
  dragon_ham: { id: 'dragon_ham', name: 'Wyrm Haunch', category: 'potion', subType: 'consumable', feedDurationSec: 420, foodGroup: 'meat', rarity: 'rare', price: 75, sellValue: 45, weight: 7.5, stackable: true, maxStack: 100, tradeable: true, droppable: true, description: 'Prime seared wyrm meat. Feeds you for 7m 00s to sustain health and mana regeneration.' },
  fish: { id: 'fish', name: 'Silver Trout', category: 'potion', subType: 'consumable', feedDurationSec: 96, foodGroup: 'fish', rarity: 'common', price: 14, sellValue: 8, weight: 5.0, stackable: true, maxStack: 100, tradeable: true, droppable: true, description: 'Fresh river trout. Feeds you for 1m 36s to sustain health and mana regeneration.' },
  cooked_fish: { id: 'cooked_fish', name: 'Cooked Fish', category: 'potion', subType: 'consumable', feedDurationSec: 180, foodGroup: 'fish', rarity: 'uncommon', price: 28, sellValue: 18, weight: 4.5, stackable: true, maxStack: 100, tradeable: true, droppable: true, description: 'Seasoned grilled trout. Feeds you for 3m 00s to sustain health and mana regeneration.' },
  golden_fish: { id: 'golden_fish', name: 'Golden Koi', category: 'potion', subType: 'consumable', feedDurationSec: 300, foodGroup: 'fish', rarity: 'rare', price: 90, sellValue: 54, weight: 6.0, stackable: true, maxStack: 100, tradeable: true, droppable: true, description: 'Prized golden catch. Feeds you for 5m 00s to sustain health and mana regeneration.' },
  bread: { id: 'bread', name: 'Hearth Bread', category: 'potion', subType: 'consumable', feedDurationSec: 120, foodGroup: 'bread', rarity: 'common', price: 14, sellValue: 8, weight: 3.0, stackable: true, maxStack: 100, tradeable: true, droppable: true, description: 'Warm tavern loaf. Feeds you for 2m 00s to sustain health and mana regeneration.' },
  brown_bread: { id: 'brown_bread', name: 'Seeded Rye Loaf', category: 'potion', subType: 'consumable', feedDurationSec: 180, foodGroup: 'bread', rarity: 'common', price: 22, sellValue: 13, weight: 3.6, stackable: true, maxStack: 100, tradeable: true, droppable: true, description: 'Dense traveler rye bread. Feeds you for 3m 00s to sustain health and mana regeneration.' },
  apple: { id: 'apple', name: 'Crimson Apple', category: 'potion', subType: 'consumable', feedDurationSec: 72, foodGroup: 'fruit', rarity: 'common', price: 8, sellValue: 4, weight: 1.5, stackable: true, maxStack: 100, tradeable: true, droppable: true, description: 'Crisp orchard apple. Feeds you for 1m 12s to sustain health and mana regeneration.' },
  blueberry: { id: 'blueberry', name: 'Wild Blueberries', category: 'potion', subType: 'consumable', feedDurationSec: 48, foodGroup: 'fruit', rarity: 'common', price: 6, sellValue: 3, weight: 0.8, stackable: true, maxStack: 100, tradeable: true, droppable: true, description: 'Sweet woodland berries. Feeds you for 48s to sustain health and mana regeneration.' },
  plum: { id: 'plum', name: 'Sunlit Plum', category: 'potion', subType: 'consumable', feedDurationSec: 90, foodGroup: 'fruit', rarity: 'common', price: 11, sellValue: 6, weight: 1.4, stackable: true, maxStack: 100, tradeable: true, droppable: true, description: 'Juicy coastal plum. Feeds you for 1m 30s to sustain health and mana regeneration.' },
  brown_mushroom: { id: 'brown_mushroom', name: 'Brown Cave Mushroom', category: 'potion', subType: 'consumable', feedDurationSec: 264, foodGroup: 'mushroom', rarity: 'uncommon', price: 34, sellValue: 20, weight: 0.6, stackable: true, maxStack: 100, tradeable: true, droppable: true, description: 'Lightweight cavern mushroom. Feeds you for 4m 24s to sustain health and mana regeneration.' },
  red_mushroom: { id: 'red_mushroom', name: 'Crimson Cap Mushroom', category: 'potion', subType: 'consumable', feedDurationSec: 150, foodGroup: 'mushroom', rarity: 'common', price: 20, sellValue: 12, weight: 0.8, stackable: true, maxStack: 100, tradeable: true, droppable: true, description: 'Earthy forest mushroom. Feeds you for 2m 30s to sustain health and mana regeneration.' },
  health_potion: { id: 'health_potion', name: 'Health Potion', category: 'potion', subType: 'consumable', healHp: 110, rarity: 'common', price: 35, weight: 2.5, stackable: true, maxStack: 100, description: 'Restores 110 HP instantly.' },
  mana_potion: { id: 'mana_potion', name: 'Mana Potion', category: 'potion', subType: 'consumable', healMp: 85, rarity: 'common', price: 40, weight: 2.5, stackable: true, maxStack: 100, description: 'Restores 85 MP instantly.' },

  // Creature Loot
  rat_tail: { id: 'rat_tail', name: 'Rat Tail', category: 'loot', subType: 'loot', rarity: 'common', price: 12, weight: 1.5, stackable: true, maxStack: 100, description: 'Trophy from Eldoria outskirts.' },
  troll_hide: { id: 'troll_hide', name: 'Troll Hide', category: 'loot', subType: 'loot', rarity: 'uncommon', price: 38, sellValue: 24, weight: 5.5, stackable: true, maxStack: 100, description: 'Thick, rubbery cave troll hide sought by armorers.' },
  wolf_pelt: { id: 'wolf_pelt', name: 'Timber Wolf Pelt', category: 'loot', subType: 'loot', rarity: 'common', price: 28, weight: 4.5, stackable: true, maxStack: 100, description: 'Thick Greenwood fur prized by tailors.' },
  orc_tooth: { id: 'orc_tooth', name: 'Ironjaw War Fang', category: 'loot', subType: 'loot', rarity: 'uncommon', price: 48, weight: 2.2, stackable: true, maxStack: 100, description: 'Jagged tusk taken from a Bastion raider.' },
  spider_silk: { id: 'spider_silk', name: 'Giant Spider Silk', category: 'loot', subType: 'loot', rarity: 'rare', price: 115, weight: 3.0, stackable: true, maxStack: 100, description: 'Shimmering tensile thread woven in Mireworm Hollow.' },
  ancient_bone: { id: 'ancient_bone', name: 'Runic Relic Shard', category: 'loot', subType: 'loot', rarity: 'rare', price: 135, weight: 5.5, stackable: true, maxStack: 100, description: 'Etched sandstone talisman from Ashen Necropolis.' },
  demon_essence: { id: 'demon_essence', name: 'Brimstone Core', category: 'loot', subType: 'loot', rarity: 'epic', price: 320, weight: 7.5, stackable: true, maxStack: 100, description: 'Condensed brimstone core pulsing with ember heat.' },

  // Expansion Weapons
  frostfire_blade: { id: 'frostfire_blade', name: 'Frostfire Spellblade', category: 'weapon', subType: 'sword', slot: 'weapon', weaponSkill: 'sword', attack: 48, defense: 28, magicBonus: 4, range: 1.95, minLevel: 18, rarity: 'epic', price: 2850, weight: 44, description: 'Runic blade forged from glacial ice that burns with inner rimefire.' },
  glacial_wand: { id: 'glacial_wand', name: 'Glacial Siphon Wand', category: 'weapon', subType: 'wand', slot: 'weapon', weaponSkill: 'magic', element: 'ice', attack: 48, magicBonus: 8, range: 6.9, minLevel: 18, allowedVocations: ['sorcerer'], projectileColor: 0x38bdf8, rarity: 'epic', price: 2900, weight: 20, description: 'Crystallized rimefocus projecting freezing frost lances.' },
  skullsplitter_axe: { id: 'skullsplitter_axe', name: 'Skullsplitter Great-Axe', category: 'weapon', subType: 'axe', slot: 'weapon', weaponSkill: 'axe', attack: 50, defense: 20, range: 2.1, minLevel: 16, allowedVocations: ['knight'], twoHanded: true, rarity: 'rare', price: 2200, weight: 62, description: 'Brutal spiked battleaxe wielded by warlords of Ironjaw.' },
  venomfang_dagger: { id: 'venomfang_dagger', name: 'Venomfang Dirk', category: 'weapon', subType: 'sword', slot: 'weapon', weaponSkill: 'sword', attack: 38, defense: 18, range: 1.85, minLevel: 12, rarity: 'rare', price: 1250, weight: 22, description: 'Curved serpent blade dripping with deadly marsh toxin.' },
  deathcaller_scythe: { id: 'deathcaller_scythe', name: 'Deathcaller Reaping Scythe', category: 'weapon', subType: 'axe', slot: 'weapon', weaponSkill: 'axe', attack: 62, defense: 24, magicBonus: 3, range: 2.2, minLevel: 22, allowedVocations: ['knight'], twoHanded: true, rarity: 'epic', price: 3600, weight: 64, description: 'Harvester scythe salvaged from the depths of the Cursed Catacombs.' },
  hellfire_staff: { id: 'hellfire_staff', name: 'Hellfire Grand Staff', category: 'weapon', subType: 'staff', slot: 'weapon', weaponSkill: 'magic', element: 'fire', attack: 56, magicBonus: 10, range: 7.0, minLevel: 24, allowedVocations: ['sorcerer', 'druid'], twoHanded: true, projectileColor: 0xef4444, rarity: 'legendary', price: 4600, weight: 32, description: 'Archmagi staff crowned by a molten caldera shard.' },

  // Class-Expanded Armor, Hats, Legs, Boots, Shields & Jewelry
  apprentice_robe: { id: 'apprentice_robe', name: 'Scarlet Apprentice Robe', category: 'armor', subType: 'armor', slot: 'armor', armor: 8, magicBonus: 2, minLevel: 2, allowedVocations: ['sorcerer', 'druid'], rarity: 'common', price: 150, weight: 18, description: 'Embroidered crimson-hemmed cloth boosting early spell focus.' },
  pyromancer_robe: { id: 'pyromancer_robe', name: 'Pyromancer Vestment', category: 'armor', subType: 'armor', slot: 'armor', armor: 13, magicBonus: 6, manaBonus: 30, minLevel: 9, allowedVocations: ['sorcerer'], rarity: 'rare', price: 1150, weight: 20, description: 'Ruby-threaded ceremonial vestment woven to amplify arcane fire.' },
  astral_sovereign_mantle: { id: 'astral_sovereign_mantle', name: 'Astral Sovereign Mantle', category: 'armor', subType: 'armor', slot: 'armor', armor: 18, magicBonus: 9, manaBonus: 60, minLevel: 20, allowedVocations: ['sorcerer', 'druid'], rarity: 'epic', price: 3200, weight: 21, description: 'Starlight-woven archmage mantle pulsing with deep mana wards.' },
  scholar_hat: { id: 'scholar_hat', name: 'Pointed Scholar Hat', category: 'head', subType: 'helmet', slot: 'head', armor: 3, magicBonus: 2, minLevel: 2, allowedVocations: ['sorcerer', 'druid'], rarity: 'common', price: 95, weight: 9, description: 'Classic wide-brimmed wizard hat sewn with silver sigils.' },
  arcane_diadem: { id: 'arcane_diadem', name: 'Arcane Sapphire Diadem', category: 'head', subType: 'helmet', slot: 'head', armor: 6, magicBonus: 4, manaBonus: 25, minLevel: 9, allowedVocations: ['sorcerer', 'druid'], rarity: 'rare', price: 840, weight: 11, description: 'Delicate platinum circlet crowned with a focusing sapphire.' },
  crown_of_embers: { id: 'crown_of_embers', name: 'Crown of Embers', category: 'head', subType: 'helmet', slot: 'head', armor: 9, magicBonus: 7, manaBonus: 45, minLevel: 18, allowedVocations: ['sorcerer'], rarity: 'epic', price: 2350, weight: 13, description: 'Infernal obsidian diadem crackling with solar ember magic.' },
  manaweave_legs: { id: 'manaweave_legs', name: 'Manaweave Trousers', category: 'legs', subType: 'legs', slot: 'legs', armor: 6, magicBonus: 3, minLevel: 5, allowedVocations: ['sorcerer', 'druid'], rarity: 'uncommon', price: 420, weight: 14, description: 'Enchanted indigo leggings easing sustained spellcasting.' },
  astral_boots: { id: 'astral_boots', name: 'Astral Softboots', category: 'boots', subType: 'boots', slot: 'boots', armor: 4, magicBonus: 3, manaBonus: 20, minLevel: 7, allowedVocations: ['sorcerer', 'druid'], rarity: 'rare', price: 720, weight: 7, description: 'Featherweight runed boots preserving mana reserves.' },
  spellfire_ring: { id: 'spellfire_ring', name: 'Spellfire Signet', category: 'ring', subType: 'ring', slot: 'ring', armor: 1, magicBonus: 5, minLevel: 10, allowedVocations: ['sorcerer', 'druid'], rarity: 'rare', price: 980, weight: 0.7, description: 'Ruby-cut mage signet intensifying elemental spells (+5 ML).' },
  manaheart_amulet: { id: 'manaheart_amulet', name: 'Manaheart Pendant', category: 'amulet', subType: 'amulet', slot: 'amulet', armor: 3, magicBonus: 5, manaBonus: 40, minLevel: 12, allowedVocations: ['sorcerer', 'druid'], rarity: 'epic', price: 1750, weight: 1.5, description: 'Sapphire-core amulet expanding arcane power and reserves.' },

  mossweave_robe: { id: 'mossweave_robe', name: 'Mossweave Vestment', category: 'armor', subType: 'armor', slot: 'armor', armor: 8, magicBonus: 2, healingBonus: 6, minLevel: 2, allowedVocations: ['druid'], rarity: 'common', price: 150, weight: 18, description: 'Forest-dyed druidic tunic woven with restorative herbs.' },
  grovekeeper_vestment: { id: 'grovekeeper_vestment', name: 'Grovekeeper Mantle', category: 'armor', subType: 'armor', slot: 'armor', armor: 14, magicBonus: 5, healingBonus: 16, minLevel: 9, allowedVocations: ['druid'], rarity: 'rare', price: 1180, weight: 21, description: 'Emerald leaf-mantle empowering healing blooms and earth magic.' },
  elderfang_mantle: { id: 'elderfang_mantle', name: 'Elderbark Sovereign Coat', category: 'armor', subType: 'armor', slot: 'armor', armor: 19, magicBonus: 8, healingBonus: 25, minLevel: 20, allowedVocations: ['druid'], rarity: 'epic', price: 3250, weight: 24, description: 'Living bark-weave coat blessed by ancient forest spirits.' },
  antler_circlet: { id: 'antler_circlet', name: 'Verdant Antler Circlet', category: 'head', subType: 'helmet', slot: 'head', armor: 4, magicBonus: 2, healingBonus: 8, minLevel: 4, allowedVocations: ['druid'], rarity: 'uncommon', price: 260, weight: 10, description: 'Graceful stag-antler crown worn by grove initiates.' },
  moonleaf_hood: { id: 'moonleaf_hood', name: 'Moonleaf Druid Hood', category: 'head', subType: 'helmet', slot: 'head', armor: 7, magicBonus: 4, healingBonus: 14, minLevel: 10, allowedVocations: ['druid'], rarity: 'rare', price: 890, weight: 12, description: 'Silver-leafed cowl amplifying nature and frost spells.' },
  sovereign_flora_crown: { id: 'sovereign_flora_crown', name: 'Crown of Eternal Bloom', category: 'head', subType: 'helmet', slot: 'head', armor: 10, magicBonus: 6, healingBonus: 22, minLevel: 18, allowedVocations: ['druid'], rarity: 'epic', price: 2400, weight: 13, description: 'Radiant living laurel crown brimming with restorative vitality.' },
  grove_legs: { id: 'grove_legs', name: 'Grovewalker Greaves', category: 'legs', subType: 'legs', slot: 'legs', armor: 7, magicBonus: 2, healingBonus: 8, minLevel: 6, allowedVocations: ['druid'], rarity: 'uncommon', price: 450, weight: 16, description: 'Leaf-stitched hunter trousers reinforcing druid wards.' },
  grove_boots: { id: 'grove_boots', name: 'Leafstride Boots', category: 'boots', subType: 'boots', slot: 'boots', armor: 5, magicBonus: 2, healingBonus: 10, minLevel: 7, allowedVocations: ['druid'], rarity: 'rare', price: 740, weight: 8, description: 'Silent moss-soled boots attuned to natural springs.' },
  lifebloom_ring: { id: 'lifebloom_ring', name: 'Lifebloom Emerald Ring', category: 'ring', subType: 'ring', slot: 'ring', armor: 1, magicBonus: 4, healingBonus: 14, minLevel: 10, allowedVocations: ['druid'], rarity: 'rare', price: 960, weight: 0.7, description: 'Living jade band strengthening party healing spells.' },
  spiritjade_amulet: { id: 'spiritjade_amulet', name: 'Spiritjade Talisman', category: 'amulet', subType: 'amulet', slot: 'amulet', armor: 3, magicBonus: 4, healingBonus: 18, minLevel: 12, allowedVocations: ['druid'], rarity: 'epic', price: 1700, weight: 1.5, description: 'Ancient jade pendant channeling restorative spirit light.' },

  ranger_scale_hauberk: { id: 'ranger_scale_hauberk', name: 'Ranger Scale Hauberk', category: 'armor', subType: 'armor', slot: 'armor', armor: 15, magicBonus: 1, minLevel: 6, allowedVocations: ['paladin'], rarity: 'rare', price: 790, weight: 42, description: 'Flexible bronze-scale archer coat granting protection without slowing draw.' },
  celestial_hunter_mail: { id: 'celestial_hunter_mail', name: 'Celestial Paladin Mail', category: 'armor', subType: 'armor', slot: 'armor', armor: 21, magicBonus: 3, minLevel: 16, allowedVocations: ['paladin'], rarity: 'epic', price: 2650, weight: 48, description: 'Gilded lightweight scale armor blessed for sacred marksmen.' },
  ranger_hood: { id: 'ranger_hood', name: 'Ranger Scout Hood', category: 'head', subType: 'helmet', slot: 'head', armor: 5, minLevel: 3, allowedVocations: ['paladin'], rarity: 'common', price: 140, weight: 11, description: 'Deep green hooded leather cowl shading a marksman’s sight.' },
  marksman_helmet: { id: 'marksman_helmet', name: 'Marksman Crest Helm', category: 'head', subType: 'helmet', slot: 'head', armor: 11, magicBonus: 2, minLevel: 12, allowedVocations: ['paladin'], rarity: 'epic', price: 1600, weight: 20, description: 'Open-visored winged helm allowing unobstructed long-range aim.' },
  hunter_greaves: { id: 'hunter_greaves', name: 'Hunter Reinforced Greaves', category: 'legs', subType: 'legs', slot: 'legs', armor: 10, minLevel: 7, allowedVocations: ['paladin'], rarity: 'rare', price: 740, weight: 28, description: 'Riveted hunter leg guards forged for rapid kiting.' },
  swiftwind_boots: { id: 'swiftwind_boots', name: 'Swiftwind Ranger Boots', category: 'boots', subType: 'boots', slot: 'boots', armor: 6, minLevel: 12, allowedVocations: ['paladin'], rarity: 'epic', price: 1550, weight: 9, description: 'Supple winged boots engineered for tireless skirmishing.' },
  eagle_eye_ring: { id: 'eagle_eye_ring', name: 'Eagle-Eye Signet', category: 'ring', subType: 'ring', slot: 'ring', attack: 6, armor: 1, minLevel: 8, allowedVocations: ['paladin'], rarity: 'rare', price: 860, weight: 0.8, description: 'Sharpens precision and arrow impact (+6 Distance Atk).' },
  quiverfang_amulet: { id: 'quiverfang_amulet', name: 'Quiverfang Sacred Medallion', category: 'amulet', subType: 'amulet', slot: 'amulet', attack: 4, armor: 4, magicBonus: 2, minLevel: 14, allowedVocations: ['paladin'], rarity: 'epic', price: 1850, weight: 2.0, description: 'Blessed hunter pendant boosting both bow impact and sacred wards.' },

  minotaur_executioner: { id: 'minotaur_executioner', name: 'Minotaur Executioner', category: 'weapon', subType: 'axe', slot: 'weapon', weaponSkill: 'axe', attack: 48, defense: 22, range: 2.15, minLevel: 10, allowedVocations: ['knight'], twoHanded: true, rarity: 'rare', price: 1550, weight: 62, description: 'Twin-bladed labyrinth cleaver forged by Minotaur warlords.' },
  vampire_fangblade: { id: 'vampire_fangblade', name: 'Crimson Fangblade', category: 'weapon', subType: 'sword', slot: 'weapon', weaponSkill: 'sword', attack: 46, defense: 28, range: 2.0, minLevel: 14, allowedVocations: ['knight'], rarity: 'epic', price: 2350, weight: 42, description: 'Blood-forged vampire blade prized by crypt knights.' },
  corsair_cutlass: { id: 'corsair_cutlass', name: 'Corsair Broad Cutlass', category: 'weapon', subType: 'sword', slot: 'weapon', weaponSkill: 'sword', attack: 39, defense: 24, range: 1.95, minLevel: 9, rarity: 'rare', price: 920, weight: 38, description: 'Curved maritime boarding saber tempered against salt corrosion.' },
  kraken_greatsword: { id: 'kraken_greatsword', name: 'Krakenbone Greatsword', category: 'weapon', subType: 'sword', slot: 'weapon', weaponSkill: 'sword', attack: 68, defense: 36, range: 2.25, minLevel: 22, allowedVocations: ['knight'], twoHanded: true, rarity: 'legendary', price: 4900, weight: 68, description: 'Colossal leviathan-forged greatsword harvested from Charybdis.' },
  aegis_tower_shield: { id: 'aegis_tower_shield', name: 'Sovereign Bastion Shield', category: 'shield', subType: 'shield', slot: 'shield', defense: 44, minLevel: 18, allowedVocations: ['knight'], rarity: 'epic', price: 3200, weight: 58, description: 'Massive lion-crested bulwark built for holding cave chokepoints.' },
  sovereign_plate: { id: 'sovereign_plate', name: 'Sovereign Lion Plate', category: 'armor', subType: 'armor', slot: 'armor', armor: 24, minLevel: 18, allowedVocations: ['knight'], rarity: 'epic', price: 2950, weight: 82, description: 'Full gilded bastion plate armor worn by royal champions.' },
  sovereign_helm: { id: 'sovereign_helm', name: 'Sovereign Greathelm', category: 'head', subType: 'helmet', slot: 'head', armor: 12, minLevel: 14, allowedVocations: ['knight'], rarity: 'epic', price: 1800, weight: 32, description: 'Plumed royal greathelm forged to withstand dragonfire.' },
  sovereign_greaves: { id: 'sovereign_greaves', name: 'Sovereign Plate Greaves', category: 'legs', subType: 'legs', slot: 'legs', armor: 13, minLevel: 14, allowedVocations: ['knight'], rarity: 'epic', price: 1750, weight: 46, description: 'Heavy articulated bastion leg armor.' },
  sovereign_sabatons: { id: 'sovereign_sabatons', name: 'Sovereign War Sabatons', category: 'boots', subType: 'boots', slot: 'boots', armor: 8, minLevel: 12, allowedVocations: ['knight'], rarity: 'epic', price: 1400, weight: 28, description: 'Reinforced steel war sabatons anchored for front-line defense.' },

  // Coastal & Cave Creature Loot
  pearl_shard: { id: 'pearl_shard', name: 'Iridescent Sea Pearl', category: 'loot', subType: 'loot', rarity: 'uncommon', price: 95, weight: 1.5, stackable: true, maxStack: 100, description: 'Lustrous ocean pearl harvested along Port Solis reefs.' },
  corsair_insignia: { id: 'corsair_insignia', name: 'Blacktide Corsair Insignia', category: 'loot', subType: 'loot', rarity: 'rare', price: 165, weight: 2.0, stackable: true, maxStack: 100, description: 'Brass skull-and-anchor crest worn by Corsair Cove raiders.' },
  minotaur_horn: { id: 'minotaur_horn', name: 'Bronze Minotaur Horn', category: 'loot', subType: 'loot', rarity: 'uncommon', price: 75, weight: 3.5, stackable: true, maxStack: 100, description: 'Heavy ringed war-horn from the Minotaur Labyrinth.' },
  vampire_dust: { id: 'vampire_dust', name: 'Crimson Vampire Dust', category: 'loot', subType: 'loot', rarity: 'rare', price: 145, weight: 1.2, stackable: true, maxStack: 100, description: 'Alchemical ash left behind by slain Vampire lords.' },
  kraken_tentacle: { id: 'kraken_tentacle', name: 'Abyssal Kraken Tendril', category: 'loot', subType: 'loot', rarity: 'epic', price: 360, weight: 7.0, stackable: true, maxStack: 100, description: 'Bioluminescent deep-sea trophy from Charybdis the Kraken.' },

  // Expansion Armor & Shields
  glacial_crown: { id: 'glacial_crown', name: 'Glacial Crown', category: 'armor', subType: 'armor', slot: 'head', armor: 12, magicBonus: 4, minLevel: 18, rarity: 'epic', price: 2400, weight: 32, description: 'Diadem sculpted from eternal ice worn by Frostpeak sovereigns.' },
  silkspun_robe: { id: 'silkspun_robe', name: 'Silkspun Shadow Robe', category: 'armor', subType: 'armor', slot: 'armor', armor: 15, magicBonus: 5, minLevel: 16, rarity: 'rare', price: 1850, weight: 24, description: 'Woven from dense Broodmother silk, dampening physical impact.' },
  shadow_mail: { id: 'shadow_mail', name: 'Shadow Mail Cuirass', category: 'armor', subType: 'armor', slot: 'armor', armor: 22, minLevel: 20, allowedVocations: ['knight', 'paladin'], rarity: 'epic', price: 3100, weight: 66, description: 'Interlocking blackened steel rings blessed against necrotic decay.' },
  sunfire_cuirass: { id: 'sunfire_cuirass', name: 'Sunfire Molten Cuirass', category: 'armor', subType: 'armor', slot: 'armor', armor: 26, minLevel: 24, allowedVocations: ['knight'], rarity: 'legendary', price: 4400, weight: 70, description: 'Forged in the heart of the Infernal Caldera, radiating incandescent warmth.' },
  shield_of_the_abyss: { id: 'shield_of_the_abyss', name: 'Shield of the Abyss', category: 'shield', subType: 'shield', slot: 'shield', defense: 46, minLevel: 24, rarity: 'legendary', price: 4800, weight: 60, description: 'Colossal obsidian tower bulwark engraved with ancient protective wards.' },

  // Expansion Accessories
  frost_gem_amulet: { id: 'frost_gem_amulet', name: 'Frost Gem Pendant', category: 'amulet', subType: 'amulet', slot: 'amulet', armor: 4, minLevel: 14, rarity: 'rare', price: 950, weight: 1.0, description: 'Chilled sapphire amulet dampening enemy fury.' },
  ring_of_the_inferno: { id: 'ring_of_the_inferno', name: 'Ring of the Inferno', category: 'ring', subType: 'ring', slot: 'ring', armor: 2, magicBonus: 4, minLevel: 20, rarity: 'epic', price: 1600, weight: 0.9, description: 'Band of molten gold imbuing all attacks with searing intensity.' },
  brood_venom_ring: { id: 'brood_venom_ring', name: 'Brood Venom Signet', category: 'ring', subType: 'ring', slot: 'ring', armor: 2, minLevel: 14, rarity: 'rare', price: 1100, weight: 0.8, description: 'Green jade band pulsing with venomous resonance.' },

  // Expansion Consumables & Potions
  greater_health_potion: { id: 'greater_health_potion', name: 'Greater Health Potion', category: 'potion', subType: 'consumable', minLevel: 50, healHp: 320, rarity: 'uncommon', price: 110, weight: 2.8, stackable: true, maxStack: 100, description: 'Concentrated restorative draught healing 320 HP.' },
  greater_mana_potion: { id: 'greater_mana_potion', name: 'Greater Mana Potion', category: 'potion', subType: 'consumable', minLevel: 50, healMp: 240, rarity: 'uncommon', price: 125, weight: 2.8, stackable: true, maxStack: 100, description: 'Potent distillation instantly restoring 240 MP.' },

  // Expansion Trophies & Materials
  slime_essence: { id: 'slime_essence', name: 'Viscous Bog Slime', category: 'loot', subType: 'loot', rarity: 'common', price: 20, weight: 2.0, stackable: true, maxStack: 100, description: 'Gooey acidic secretion from Venomfang Marsh.' },
  marsh_reed: { id: 'marsh_reed', name: 'Shadow Marsh Orchid', category: 'loot', subType: 'loot', rarity: 'common', price: 25, weight: 1.2, stackable: true, maxStack: 100, description: 'Luminescent swamp flower prized by alchemists.' },
  venom_sac: { id: 'venom_sac', name: 'Venomfang Poison Sac', category: 'loot', subType: 'loot', rarity: 'uncommon', price: 55, weight: 2.2, stackable: true, maxStack: 100, description: 'Distilled toxic gland harvested from marsh stalkers.' },
  hydra_scale: { id: 'hydra_scale', name: 'Iridescent Hydra Scale', category: 'loot', subType: 'loot', rarity: 'rare', price: 160, weight: 4.0, stackable: true, maxStack: 100, description: 'Hardened scale capable of deflecting keen blade strikes.' },
  frost_wolf_pelt: { id: 'frost_wolf_pelt', name: 'Glacial Wolf Pelt', category: 'loot', subType: 'loot', rarity: 'uncommon', price: 65, weight: 5.0, stackable: true, maxStack: 100, description: 'Dense rime-coated fur from the peaks of the northern crags.' },
  glacial_ice_shard: { id: 'glacial_ice_shard', name: 'Eternal Ice Shard', category: 'loot', subType: 'loot', rarity: 'rare', price: 175, weight: 4.5, stackable: true, maxStack: 100, description: 'Unmelting shard of primordial frost from Frostpeak Glacier.' },
  ghoul_claw: { id: 'ghoul_claw', name: 'Sepulcher Ghoul Claw', category: 'loot', subType: 'loot', rarity: 'uncommon', price: 70, weight: 2.5, stackable: true, maxStack: 100, description: 'Calcified necrotic talon from the Cursed Catacombs.' },
  spectral_shroud: { id: 'spectral_shroud', name: 'Spectral Shroud Weave', category: 'loot', subType: 'loot', rarity: 'rare', price: 190, weight: 1.5, stackable: true, maxStack: 100, description: 'Ethereal vaporous cloth radiating tomb chill.' },
  magma_core: { id: 'magma_core', name: 'Pulsing Magma Core', category: 'loot', subType: 'loot', rarity: 'rare', price: 220, weight: 8.0, stackable: true, maxStack: 100, description: 'Smoldering volcanic stone radiating intense elemental fire.' },

  // Aetherport & Darkwood Lv 50+ Prototype Weapons, Armor & Trophies
  aethersteel_greatsword: { id: 'aethersteel_greatsword', name: 'Aethersteel Runeblade', category: 'weapon', subType: 'sword', slot: 'weapon', weaponSkill: 'sword', attack: 78, defense: 40, magicBonus: 4, range: 2.25, minLevel: 50, allowedVocations: ['knight'], twoHanded: true, rarity: 'legendary', price: 7800, weight: 66, description: 'Masterwork cobalt-and-gold two-handed runeblade forged at Aetherport Shipwright Foundry.' },
  aethersteel_greataxe: { id: 'aethersteel_greataxe', name: 'Aethersteel Greataxe', category: 'weapon', subType: 'axe', slot: 'weapon', weaponSkill: 'axe', attack: 78, defense: 38, magicBonus: 4, range: 2.25, minLevel: 50, allowedVocations: ['knight'], twoHanded: true, rarity: 'legendary', price: 7800, weight: 68, description: 'Masterwork cobalt-and-gold two-handed executioner greataxe forged at Aetherport Shipwright Foundry.' },
  aethersteel_warmaul: { id: 'aethersteel_warmaul', name: 'Aethersteel Warmaul', category: 'weapon', subType: 'club', slot: 'weapon', weaponSkill: 'club', attack: 78, defense: 36, magicBonus: 4, range: 2.25, minLevel: 50, allowedVocations: ['knight'], twoHanded: true, rarity: 'legendary', price: 7800, weight: 74, description: 'Masterwork cobalt-and-gold two-handed war maul forged at Aetherport Shipwright Foundry.' },
  shadowfang_bow: { id: 'shadowfang_bow', name: 'Shadowfang Recurve Bow', category: 'weapon', subType: 'bow', slot: 'weapon', weaponSkill: 'distance', attack: 74, magicBonus: 4, element: 'death', range: 8.5, minLevel: 50, allowedVocations: ['paladin'], twoHanded: true, usesAmmo: 'arrow', projectileColor: 0xc084fc, rarity: 'legendary', price: 7600, weight: 30, description: 'Darkwood-and-obsidian recurve greatbow strung with luminous shadow sinew.' },
  voidcrest_staff: { id: 'voidcrest_staff', name: 'Voidcrest Archstaff', category: 'weapon', subType: 'staff', slot: 'weapon', weaponSkill: 'magic', element: 'energy', attack: 68, magicBonus: 14, healingBonus: 26, manaBonus: 95, range: 7.1, minLevel: 50, allowedVocations: ['sorcerer', 'druid'], twoHanded: true, projectileColor: 0x38bdf8, rarity: 'legendary', price: 7700, weight: 31, description: 'Twisted astral quarterstaff cradling a levitating Darkwood void-crystal.' },
  aetherforged_plate: { id: 'aetherforged_plate', name: 'Aetherforged Warplate', category: 'armor', subType: 'armor', slot: 'armor', armor: 30, magicBonus: 2, minLevel: 50, allowedVocations: ['knight', 'paladin'], rarity: 'epic', price: 6200, weight: 76, description: 'Midnight-steel and gilded brass cuirass etched with maritime ward runes.' },
  darkwood_warden_mantle: { id: 'darkwood_warden_mantle', name: 'Darkwood Warden Mantle', category: 'armor', subType: 'armor', slot: 'armor', armor: 22, magicBonus: 12, healingBonus: 24, manaBonus: 80, minLevel: 50, allowedVocations: ['sorcerer', 'druid'], rarity: 'epic', price: 6100, weight: 22, description: 'Layered emerald-and-silver archmage mantle woven from ancient Darkwood silk.' },
  aether_crown: { id: 'aether_crown', name: 'Ironcrown Greathelm', category: 'head', subType: 'helmet', slot: 'head', armor: 15, magicBonus: 4, minLevel: 50, rarity: 'epic', price: 4200, weight: 28, description: 'Winged midnight-iron greathelm set with an azure compass jewel.' },
  bulwark_of_aetherport: { id: 'bulwark_of_aetherport', name: 'Bulwark of Aetherport', category: 'shield', subType: 'shield', slot: 'shield', defense: 52, magicBonus: 2, minLevel: 50, rarity: 'legendary', price: 6800, weight: 58, description: 'Ceremonial gilded tower-kite shield bearing the golden harbor trident crest.' },
  shadow_wolf_pelt: { id: 'shadow_wolf_pelt', name: 'Dread Shadow Pelt', category: 'loot', subType: 'loot', rarity: 'rare', price: 240, weight: 4.5, stackable: true, maxStack: 100, description: 'Smoky midnight-fur pelt shed by Darkwood Shadow Wolves.' },
  ironcrown_seal: { id: 'ironcrown_seal', name: 'Ironcrown War Seal', category: 'loot', subType: 'loot', rarity: 'epic', price: 450, weight: 3.5, stackable: true, maxStack: 100, description: 'Heavy spiked bronze insignia claimed from Warlord Vorak Ironcrown.' },
  ...EGYPT_CAVE_ITEMS,
  ...CATHEDRAL_ITEMS,
  ...IRONFIST_ITEMS,
  ...ICE_ITEMS,
  ...FIVE_CITIES_ITEMS,
};

// Normalize explicit item metadata defaults on every ItemDef
for (const def of Object.values(ITEMS)) {
  if (def.maxStack === undefined) {
    def.maxStack = def.stackable ? 100 : 1;
  }
  if (def.sellValue === undefined) {
    def.sellValue = Math.max(5, Math.floor(def.price * 0.6));
  }
  if (def.tradeable === undefined) {
    def.tradeable = true;
  }
  if (def.droppable === undefined) {
    def.droppable = true;
  }
}

export function getItemMaxStack(def?: ItemDef | null): number {
  if (!def) return 1;
  return def.stackable ? Math.max(2, def.maxStack || 100) : 1;
}

export function getItemSellValue(def?: ItemDef | null): number {
  if (!def) return 0;
  return def.sellValue ?? Math.max(5, Math.floor(def.price * 0.6));
}

export function isHighRarity(rarity?: ItemRarity | string): boolean {
  return rarity === 'rare' || rarity === 'epic' || rarity === 'legendary';
}

export interface SpellDef {
  id: string;
  words: string;
  incantation: string;
  name: string;
  vocations: VocationId[];
  minLevel: number;
  cooldownGroup: SpellCooldownGroup;
  manaCost: number;
  cooldownMs: number;
  range: number;
  aoeRadius?: number;
  basePower: number;
  kind: 'heal' | 'damage' | 'buff' | 'aoe';
  element: DamageElement;
  shortLabel: string;
  description: string;
}

export const GROUP_COOLDOWN_MS: Record<SpellCooldownGroup, number> = {
  attack: 1000,
  healing: 1000,
  support: 1000,
};

export type SkullTier = 'none' | 'white' | 'red' | 'black';

/**
 * Single centralized Open PvP configuration object for tuning skull durations,
 * frag thresholds, combat-lock rules, death penalties, and anti-abuse timers.
 */
export const PVP_CONFIG = {
  whiteSkullDurationMs: 15 * 60 * 1000, // 15 minutes (refreshed while fighting)
  redSkullDurationMs: 3 * 24 * 60 * 60 * 1000, // 3 days
  blackSkullDurationMs: 7 * 24 * 60 * 60 * 1000, // 7 days
  redSkullFragThreshold: 3, // Unjustified kills in 24h for Red Skull
  redSkullWindowMs: 24 * 60 * 60 * 1000,
  blackSkullFragThreshold: 6, // Unjustified kills in 7d for Black Skull
  blackSkullWindowMs: 7 * 24 * 60 * 60 * 1000,
  combatLockDurationMs: 60 * 1000, // PZ / combat-lock after PvP aggression or taking PvP hits
  respawnProtectionMs: 10 * 1000, // 10s protection on login or respawn (cancelled if attacking)
  disconnectStayInWorldMs: 30 * 1000, // Disconnected players remain in world for 30s
  deathXpLossRatio: 0.05, // ~5% XP lost on death
  deathSkillLossRatio: 0.05, // ~5% skill progress lost on death
  deathEquipDropChance: 0.10, // 10% drop chance per equipped slot (reduced by blessings if any)
  deathBagExpireMs: 10 * 60 * 1000, // Lootable death bag lasts 10 minutes
  respawnHp: 150, // HP restored upon respawning at Eldoria Temple
  pvpDamageScale: 0.62, // Balanced PvP hit scaling against players
} as const;

export const SPELLS: Record<string, SpellDef> = {
  exura: {
    id: 'exura',
    words: 'exura',
    incantation: 'exura',
    name: 'Minor Mend',
    vocations: ['knight', 'sorcerer', 'druid', 'paladin'],
    minLevel: 1,
    cooldownGroup: 'healing',
    manaCost: 20,
    cooldownMs: 1000,
    range: 0,
    basePower: 75,
    kind: 'heal',
    element: 'heal',
    shortLabel: 'Mend',
    description: 'Restores health scaled by Magic Level. Words: exura',
  },
  exori_ico: {
    id: 'exori_ico',
    words: 'exori ico',
    incantation: 'exori ico',
    name: 'Brutal Strike',
    vocations: ['knight'],
    minLevel: 1,
    cooldownGroup: 'attack',
    manaCost: 18,
    cooldownMs: 2000,
    range: 2.6,
    basePower: 46,
    kind: 'damage',
    element: 'physical',
    shortLabel: 'Strike',
    description: 'Delivers a heavy close-range weapon strike scaled by weapon Attack and melee skill. Words: exori ico',
  },
  utani_hur: {
    id: 'utani_hur',
    words: 'utani hur',
    incantation: 'utani hur',
    name: 'Swiftness',
    vocations: ['knight', 'paladin'],
    minLevel: 2,
    cooldownGroup: 'support',
    manaCost: 25,
    cooldownMs: 1500,
    range: 0,
    basePower: 1,
    kind: 'buff',
    element: 'energy',
    shortLabel: 'Swift',
    description: 'Boosts movement speed by 35% for 7 seconds. Words: utani hur',
  },
  exori_hur: {
    id: 'exori_hur',
    words: 'exori hur',
    incantation: 'exori hur',
    name: 'Vanguard Charge',
    vocations: ['knight'],
    minLevel: 3,
    cooldownGroup: 'attack',
    manaCost: 28,
    cooldownMs: 2500,
    range: 7.0,
    basePower: 66,
    kind: 'damage',
    element: 'physical',
    shortLabel: 'Charge',
    description: 'Lunges into melee range, slamming your foe with weapon & shield and slowing them for 2.5s. Words: exori hur',
  },
  exori: {
    id: 'exori',
    words: 'exori',
    incantation: 'exori',
    name: 'Whirlwind Cleave',
    vocations: ['knight'],
    minLevel: 5,
    cooldownGroup: 'attack',
    manaCost: 38,
    cooldownMs: 3000,
    range: 4.5,
    aoeRadius: 4.5,
    basePower: 52,
    kind: 'aoe',
    element: 'physical',
    shortLabel: 'Cleave',
    description: 'Whirlwind steel strike cleaving all nearby foes. Words: exori',
  },
  exeta_res: {
    id: 'exeta_res',
    words: 'exeta res',
    incantation: 'exeta res',
    name: 'Provoke',
    vocations: ['knight'],
    minLevel: 7,
    cooldownGroup: 'support',
    manaCost: 25,
    cooldownMs: 2000,
    range: 7.0,
    aoeRadius: 7.0,
    basePower: 26,
    kind: 'aoe',
    element: 'holy',
    shortLabel: 'Provoke',
    description: 'Draws aggro from surrounding monsters and bolsters your stance. Words: exeta res',
  },
  utamo_tempo: {
    id: 'utamo_tempo',
    words: 'utamo tempo',
    incantation: 'utamo tempo',
    name: 'Iron Bastion',
    vocations: ['knight'],
    minLevel: 10,
    cooldownGroup: 'support',
    manaCost: 42,
    cooldownMs: 6000,
    range: 0,
    basePower: 1,
    kind: 'buff',
    element: 'holy',
    shortLabel: 'Bastion',
    description: 'Fortifies your armor for 8s, cutting incoming damage by 45% and reflecting 25% melee damage. Words: utamo tempo',
  },
  exori_gran: {
    id: 'exori_gran',
    words: 'exori gran',
    incantation: 'exori gran',
    name: 'Fierce Berserk',
    vocations: ['knight'],
    minLevel: 50,
    cooldownGroup: 'attack',
    manaCost: 65,
    cooldownMs: 6000,
    range: 5.5,
    aoeRadius: 5.5,
    basePower: 120,
    kind: 'aoe',
    element: 'physical',
    shortLabel: 'Berserk',
    description: 'Unleashes a devastating 360-degree steel tempest crushing all surrounding enemies. Words: exori gran',
  },
  exori_vis: {
    id: 'exori_vis',
    words: 'exori vis',
    incantation: 'exori vis',
    name: 'Lightning Strike',
    vocations: ['sorcerer'],
    minLevel: 1,
    cooldownGroup: 'attack',
    manaCost: 20,
    cooldownMs: 1800,
    range: 11.5,
    basePower: 52,
    kind: 'damage',
    element: 'energy',
    shortLabel: 'Bolt',
    description: 'Blasts the targeted enemy with focused lightning. Words: exori vis',
  },
  exori_flam: {
    id: 'exori_flam',
    words: 'exori flam',
    incantation: 'exori flam',
    name: 'Pyre Lance',
    vocations: ['sorcerer'],
    minLevel: 2,
    cooldownGroup: 'attack',
    manaCost: 24,
    cooldownMs: 2000,
    range: 11.5,
    basePower: 66,
    kind: 'damage',
    element: 'fire',
    shortLabel: 'Lance',
    description: 'Hurls a blazing fire lance that scorches the target and inflicts 4s of Burning damage. Words: exori flam',
  },
  utamo_vita: {
    id: 'utamo_vita',
    words: 'utamo vita',
    incantation: 'utamo vita',
    name: 'Arcane Barrier',
    vocations: ['sorcerer'],
    minLevel: 3,
    cooldownGroup: 'support',
    manaCost: 35,
    cooldownMs: 1500,
    range: 0,
    basePower: 1,
    kind: 'buff',
    element: 'energy',
    shortLabel: 'Ward',
    description: 'Channels an arcane barrier absorbing incoming damage into Mana for 10s. Words: utamo vita',
  },
  exevo_flam_hur: {
    id: 'exevo_flam_hur',
    words: 'exevo flam',
    incantation: 'exevo flam',
    name: 'Flame Wave',
    vocations: ['sorcerer'],
    minLevel: 4,
    cooldownGroup: 'attack',
    manaCost: 42,
    cooldownMs: 3000,
    range: 10.5,
    aoeRadius: 5.5,
    basePower: 68,
    kind: 'aoe',
    element: 'fire',
    shortLabel: 'Flame',
    description: 'Sends a roaring blaze across enemies around your target. Words: exevo flam',
  },
  exevo_mas_flam: {
    id: 'exevo_mas_flam',
    words: 'exevo mas flam',
    incantation: 'exevo mas flam',
    name: 'Pyreblast',
    vocations: ['sorcerer'],
    minLevel: 6,
    cooldownGroup: 'attack',
    manaCost: 52,
    cooldownMs: 3500,
    range: 12.0,
    aoeRadius: 6.2,
    basePower: 86,
    kind: 'aoe',
    element: 'fire',
    shortLabel: 'Pyreblast',
    description: 'Launches an explosive fireball centered on your target, scorching all nearby monsters in a 6.2m blast radius. Words: exevo mas flam',
  },
  exevo_vis_lux: {
    id: 'exevo_vis_lux',
    words: 'exevo vis lux',
    incantation: 'exevo vis lux',
    name: 'Tempest Surge',
    vocations: ['sorcerer'],
    minLevel: 8,
    cooldownGroup: 'attack',
    manaCost: 56,
    cooldownMs: 4000,
    range: 11.5,
    aoeRadius: 5.5,
    basePower: 88,
    kind: 'damage',
    element: 'energy',
    shortLabel: 'Tempest',
    description: 'Strikes your target with high-voltage lightning that chains to up to 3 nearby enemies. Words: exevo vis lux',
  },
  exori_mort: {
    id: 'exori_mort',
    words: 'exori mort',
    incantation: 'exori mort',
    name: 'Voidbolt',
    vocations: ['sorcerer'],
    minLevel: 50,
    cooldownGroup: 'attack',
    manaCost: 68,
    cooldownMs: 3000,
    range: 12.5,
    basePower: 132,
    kind: 'damage',
    element: 'death',
    shortLabel: 'Voidbolt',
    description: 'Unleashes concentrated shadow energy at long range for devastating single-target death damage. Words: exori mort',
  },
  exevo_gran_mas_flam: {
    id: 'exevo_gran_mas_flam',
    words: 'exevo gran mas flam',
    incantation: 'exevo gran mas flam',
    name: 'Hellfire Cataclysm',
    vocations: ['sorcerer'],
    minLevel: 50,
    cooldownGroup: 'attack',
    manaCost: 90,
    cooldownMs: 8000,
    range: 10.0,
    aoeRadius: 7.2,
    basePower: 142,
    kind: 'aoe',
    element: 'fire',
    shortLabel: 'Inferno',
    description: 'Detonates a cataclysmic inferno nova engulfing all enemies in flames and Burning them for 4s. Words: exevo gran mas flam',
  },
  exori_frigo: {
    id: 'exori_frigo',
    words: 'exori frigo',
    incantation: 'exori frigo',
    name: 'Glacial Shard',
    vocations: ['druid'],
    minLevel: 1,
    cooldownGroup: 'attack',
    manaCost: 20,
    cooldownMs: 1800,
    range: 11.5,
    basePower: 50,
    kind: 'damage',
    element: 'ice',
    shortLabel: 'Frost',
    description: 'Hurls piercing frost shards at your target. Words: exori frigo',
  },
  exevo_frigo_hur: {
    id: 'exevo_frigo_hur',
    words: 'exevo frigo hur',
    incantation: 'exevo frigo hur',
    name: 'Glacial Tempest',
    vocations: ['druid'],
    minLevel: 3,
    cooldownGroup: 'attack',
    manaCost: 38,
    cooldownMs: 3000,
    range: 10.5,
    aoeRadius: 5.5,
    basePower: 70,
    kind: 'aoe',
    element: 'ice',
    shortLabel: 'Blizzard',
    description: 'Sweeps the area in razor frost, dealing ice damage and slowing monsters by 45% for 4s. Words: exevo frigo hur',
  },
  exura_sio: {
    id: 'exura_sio',
    words: 'exura sio',
    incantation: 'exura sio',
    name: 'Grove Mend',
    vocations: ['druid'],
    minLevel: 4,
    cooldownGroup: 'healing',
    manaCost: 38,
    cooldownMs: 1500,
    range: 12.0,
    aoeRadius: 9.0,
    basePower: 135,
    kind: 'heal',
    element: 'heal',
    shortLabel: 'Grace',
    description: 'Powerfully heals yourself and nearby party allies. Words: exura sio',
  },
  exevo_tera_hur: {
    id: 'exevo_tera_hur',
    words: 'exevo tera',
    incantation: 'exevo tera',
    name: 'Thorn Wave',
    vocations: ['druid'],
    minLevel: 6,
    cooldownGroup: 'attack',
    manaCost: 48,
    cooldownMs: 3500,
    range: 10.5,
    aoeRadius: 5.8,
    basePower: 78,
    kind: 'aoe',
    element: 'earth',
    shortLabel: 'Thorns',
    description: 'Erupts thorny earth spikes around your target. Words: exevo tera',
  },
  exura_gran_mas_res: {
    id: 'exura_gran_mas_res',
    words: 'exura gran mas res',
    incantation: 'exura gran mas res',
    name: 'Sanctuary Bloom',
    vocations: ['druid'],
    minLevel: 50,
    cooldownGroup: 'healing',
    manaCost: 60,
    cooldownMs: 4000,
    range: 10.0,
    aoeRadius: 10.0,
    basePower: 165,
    kind: 'heal',
    element: 'heal',
    shortLabel: 'Bloom',
    description: 'Heals you and all nearby party allies, cleanses ailments, and grants 6s regeneration. Words: exura gran mas res',
  },
  exevo_mas_frigo: {
    id: 'exevo_mas_frigo',
    words: 'exevo mas frigo',
    incantation: 'exevo mas frigo',
    name: 'Permafrost Burst',
    vocations: ['druid'],
    minLevel: 50,
    cooldownGroup: 'attack',
    manaCost: 66,
    cooldownMs: 3500,
    range: 12.0,
    aoeRadius: 6.2,
    basePower: 108,
    kind: 'aoe',
    element: 'ice',
    shortLabel: 'Permafrost',
    description: 'Shatters a targeted area with glacial crystals, blasting all nearby foes and chilling them for 4.5s. Words: exevo mas frigo',
  },
  exevo_gran_mas_tera: {
    id: 'exevo_gran_mas_tera',
    words: 'exevo gran mas tera',
    incantation: 'exevo gran mas tera',
    name: 'Wrath of Nature',
    vocations: ['druid'],
    minLevel: 50,
    cooldownGroup: 'attack',
    manaCost: 88,
    cooldownMs: 8000,
    range: 10.0,
    aoeRadius: 7.2,
    basePower: 136,
    kind: 'aoe',
    element: 'earth',
    shortLabel: 'Wrath',
    description: 'Shatters the earth with thorn monoliths, rooting foes for 2.5s and poisoning them for 4s. Words: exevo gran mas tera',
  },
  exori_con: {
    id: 'exori_con',
    words: 'exori con',
    incantation: 'exori con',
    name: 'Spectral Shot',
    vocations: ['paladin'],
    minLevel: 1,
    cooldownGroup: 'attack',
    manaCost: 22,
    cooldownMs: 2000,
    range: 12.0,
    basePower: 54,
    kind: 'damage',
    element: 'physical',
    shortLabel: 'Lance',
    description: 'Conjures a spectral spear striking from afar scaled by Distance Fighting. Words: exori con',
  },
  exori_san: {
    id: 'exori_san',
    words: 'exori san',
    incantation: 'exori san',
    name: 'Solar Bolt',
    vocations: ['paladin'],
    minLevel: 4,
    cooldownGroup: 'attack',
    manaCost: 28,
    cooldownMs: 2000,
    range: 11.5,
    basePower: 64,
    kind: 'damage',
    element: 'holy',
    shortLabel: 'Solar',
    description: 'Fires a searing bolt of sacred light (+20% bonus vs undead and demons). Words: exori san',
  },
  exevo_mas_san: {
    id: 'exevo_mas_san',
    words: 'exevo mas san',
    incantation: 'exevo mas san',
    name: 'Divine Caldera',
    vocations: ['paladin'],
    minLevel: 7,
    cooldownGroup: 'attack',
    manaCost: 48,
    cooldownMs: 4000,
    range: 10.5,
    aoeRadius: 6.0,
    basePower: 92,
    kind: 'aoe',
    element: 'holy',
    shortLabel: 'Caldera',
    description: 'Unleashes a radiant holy detonation around your target (+25% bonus vs undead and demons). Words: exevo mas san',
  },
  utamo_san: {
    id: 'utamo_san',
    words: 'utamo san',
    incantation: 'utamo san',
    name: 'Sacred Sanctuary',
    vocations: ['paladin'],
    minLevel: 10,
    cooldownGroup: 'support',
    manaCost: 45,
    cooldownMs: 6000,
    range: 0,
    basePower: 42,
    kind: 'buff',
    element: 'holy',
    shortLabel: 'Sanctum',
    description: 'Restores health and blesses you for 7s with +25% attack speed and 8% holy lifesteal. Words: utamo san',
  },
  exori_gran_con: {
    id: 'exori_gran_con',
    words: 'exori gran con',
    incantation: 'exori gran con',
    name: 'Celestial Volley',
    vocations: ['paladin'],
    minLevel: 50,
    cooldownGroup: 'attack',
    manaCost: 66,
    cooldownMs: 6000,
    range: 12.0,
    aoeRadius: 4.8,
    basePower: 126,
    kind: 'damage',
    element: 'holy',
    shortLabel: 'Volley',
    description: 'Fires a piercing celestial spear barrage hitting your target and up to 4 adjacent foes (auto-crits <40% HP). Words: exori gran con',
  },
};

export function findSpellByWords(rawText: string): SpellDef | null {
  const norm = rawText.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!norm) return null;
  if (norm === 'exevo flam hur') return SPELLS.exevo_flam_hur;
  if (norm === 'exevo tera hur') return SPELLS.exevo_tera_hur;
  if (norm === 'pyreblast' || norm === 'exevo pyre') return SPELLS.exevo_mas_flam;
  if (norm === 'voidbolt') return SPELLS.exori_mort;
  if (norm === 'permafrost') return SPELLS.exevo_mas_frigo;
  for (const sp of Object.values(SPELLS)) {
    if (sp.words === norm) return sp;
  }
  return null;
}

export interface MonsterTemplate {
  id: string;
  name: string;
  level: number;
  zone: ZoneId;
  isBoss?: boolean;
  inflictsCondition?: ConditionId;
  maxHp: number;
  xpReward: number;
  goldMin: number;
  goldMax: number;
  attackMin: number;
  attackMax: number;
  attackRange: number;
  attackIntervalMs: number;
  moveSpeed: number;
  aggroRadius: number;
  packAggroRadius?: number;
  leashRadius: number;
  respawnMs: number;
  scale: number;
  primaryColor: number;
  secondaryColor: number;
  accentColor: number;
  lootTable: { itemId: string; chance: number }[];
}

export const MONSTER_TEMPLATES: Record<string, MonsterTemplate> = {
  rat: {
    id: 'rat',
    name: 'Sewer Rat',
    level: 1,
    zone: 'eldoria',
    maxHp: 65,
    xpReward: 32,
    goldMin: 4,
    goldMax: 12,
    attackMin: 4,
    attackMax: 9,
    attackRange: 2.3,
    attackIntervalMs: 1800,
    moveSpeed: 3.6,
    aggroRadius: 8,
    leashRadius: 18,
    respawnMs: 8000,
    scale: 0.75,
    primaryColor: 0x6b5c52,
    secondaryColor: 0x9b897c,
    accentColor: 0xd98a8a,
    lootTable: [
      { itemId: 'rat_tail', chance: 0.6 },
      { itemId: 'rat_meat', chance: 0.45 },
      { itemId: 'bread', chance: 0.18 },
      { itemId: 'dagger', chance: 0.14 },
      { itemId: 'wooden_club', chance: 0.14 },
      { itemId: 'short_sword', chance: 0.1 },
      { itemId: 'leather_boots', chance: 0.1 },
      { itemId: 'arrows', chance: 0.16 },
      { itemId: 'health_potion', chance: 0.2 },
    ],
  },
  rotworm: {
    id: 'rotworm',
    name: 'Mireworm',
    level: 2,
    zone: 'greenwood',
    inflictsCondition: 'poison',
    maxHp: 95,
    xpReward: 48,
    goldMin: 8,
    goldMax: 20,
    attackMin: 6,
    attackMax: 13,
    attackRange: 2.3,
    attackIntervalMs: 1900,
    moveSpeed: 3.1,
    aggroRadius: 9,
    leashRadius: 20,
    respawnMs: 9000,
    scale: 0.92,
    primaryColor: 0x7a4e32,
    secondaryColor: 0xa67452,
    accentColor: 0xe7d6b8,
    lootTable: [
      { itemId: 'meat', chance: 0.28 },
      { itemId: 'red_mushroom', chance: 0.25 },
      { itemId: 'brown_mushroom', chance: 0.14 },
      { itemId: 'health_potion', chance: 0.25 },
      { itemId: 'mana_potion', chance: 0.18 },
      { itemId: 'iron_hammer', chance: 0.1 },
      { itemId: 'long_sword', chance: 0.08 },
      { itemId: 'apprentice_robe', chance: 0.09 },
      { itemId: 'mossweave_robe', chance: 0.09 },
      { itemId: 'hunting_spear', chance: 0.1 },
      { itemId: 'leather_legs', chance: 0.12 },
      { itemId: 'rat_tail', chance: 0.45 },
    ],
  },
  cave_troll: {
    id: 'cave_troll',
    name: 'Cave Troll',
    level: 3,
    zone: 'greenwood',
    inflictsCondition: 'slow',
    maxHp: 130,
    xpReward: 68,
    goldMin: 10,
    goldMax: 24,
    attackMin: 9,
    attackMax: 16,
    attackRange: 2.7,
    attackIntervalMs: 1900,
    moveSpeed: 3.3,
    aggroRadius: 10,
    leashRadius: 22,
    respawnMs: 10000,
    scale: 1.05,
    primaryColor: 0x7c6e55,
    secondaryColor: 0x514635,
    accentColor: 0xd8c398,
    lootTable: [
      { itemId: 'troll_hide', chance: 0.48 },
      { itemId: 'rat_meat', chance: 0.28 },
      { itemId: 'meat', chance: 0.3 },
      { itemId: 'brown_mushroom', chance: 0.16 },
      { itemId: 'health_potion', chance: 0.25 },
      { itemId: 'morning_star', chance: 0.09 },
      { itemId: 'hand_axe', chance: 0.12 },
      { itemId: 'scholar_hat', chance: 0.11 },
      { itemId: 'ranger_hood', chance: 0.11 },
      { itemId: 'iron_helmet', chance: 0.12 },
      { itemId: 'leather_armor', chance: 0.12 },
    ],
  },
  forest_wolf: {
    id: 'forest_wolf',
    name: 'Timber Wolf',
    level: 4,
    zone: 'greenwood',
    maxHp: 155,
    xpReward: 85,
    goldMin: 12,
    goldMax: 28,
    attackMin: 11,
    attackMax: 20,
    attackRange: 2.6,
    attackIntervalMs: 1550,
    moveSpeed: 4.5,
    aggroRadius: 11,
    leashRadius: 24,
    respawnMs: 10000,
    scale: 0.95,
    primaryColor: 0x5c646d,
    secondaryColor: 0x8f97a0,
    accentColor: 0xeab308,
    lootTable: [
      { itemId: 'wolf_pelt', chance: 0.55 },
      { itemId: 'meat', chance: 0.55 },
      { itemId: 'ham', chance: 0.2 },
      { itemId: 'blueberry', chance: 0.22 },
      { itemId: 'wolf_tooth_amulet', chance: 0.14 },
      { itemId: 'antler_circlet', chance: 0.09 },
      { itemId: 'health_potion', chance: 0.22 },
      { itemId: 'boots_of_haste', chance: 0.03 },
    ],
  },
  goblin_raider: {
    id: 'goblin_raider',
    name: 'Goblin Raider',
    level: 5,
    zone: 'greenwood',
    maxHp: 185,
    xpReward: 110,
    goldMin: 16,
    goldMax: 36,
    attackMin: 12,
    attackMax: 22,
    attackRange: 2.8,
    attackIntervalMs: 1500,
    moveSpeed: 4.2,
    aggroRadius: 11,
    leashRadius: 24,
    respawnMs: 11000,
    scale: 0.85,
    primaryColor: 0x4b773c,
    secondaryColor: 0x5e432b,
    accentColor: 0xfacc15,
    lootTable: [
      { itemId: 'bread', chance: 0.28 },
      { itemId: 'apple', chance: 0.25 },
      { itemId: 'mana_potion', chance: 0.25 },
      { itemId: 'dagger', chance: 0.16 },
      { itemId: 'battle_axe', chance: 0.08 },
      { itemId: 'steel_sword', chance: 0.07 },
      { itemId: 'chain_armor', chance: 0.09 },
      { itemId: 'apprentice_robe', chance: 0.09 },
      { itemId: 'mossweave_robe', chance: 0.09 },
      { itemId: 'scholar_hat', chance: 0.09 },
      { itemId: 'hunting_spear', chance: 0.09 },
      { itemId: 'elderbranch_staff', chance: 0.07 },
      { itemId: 'expedition_backpack', chance: 0.05 },
      { itemId: 'arrows', chance: 0.18 },
    ],
  },
  orc_warrior: {
    id: 'orc_warrior',
    name: 'Orc Warrior',
    level: 8,
    zone: 'greenwood',
    maxHp: 310,
    xpReward: 190,
    goldMin: 28,
    goldMax: 62,
    attackMin: 20,
    attackMax: 34,
    attackRange: 2.9,
    attackIntervalMs: 1750,
    moveSpeed: 3.7,
    aggroRadius: 12,
    leashRadius: 26,
    respawnMs: 13000,
    scale: 1.18,
    primaryColor: 0x3b6332,
    secondaryColor: 0x3a3f47,
    accentColor: 0xef4444,
    lootTable: [
      { itemId: 'orc_tooth', chance: 0.55 },
      { itemId: 'meat', chance: 0.34 },
      { itemId: 'ham', chance: 0.22 },
      { itemId: 'steel_axe', chance: 0.1 },
      { itemId: 'two_handed_sword', chance: 0.07 },
      { itemId: 'steel_shield', chance: 0.09 },
      { itemId: 'scale_armor', chance: 0.09 },
      { itemId: 'ranger_scale_hauberk', chance: 0.07 },
      { itemId: 'elven_javelin', chance: 0.08 },
      { itemId: 'ember_wand', chance: 0.08 },
      { itemId: 'elderbranch_staff', chance: 0.08 },
      { itemId: 'expedition_backpack', chance: 0.06 },
      { itemId: 'health_potion', chance: 0.35 },
    ],
  },
  giant_spider: {
    id: 'giant_spider',
    name: 'Giant Spider',
    level: 12,
    zone: 'greenwood',
    inflictsCondition: 'poison',
    maxHp: 490,
    xpReward: 340,
    goldMin: 45,
    goldMax: 95,
    attackMin: 28,
    attackMax: 48,
    attackRange: 3.1,
    attackIntervalMs: 1450,
    moveSpeed: 4.7,
    aggroRadius: 13,
    leashRadius: 28,
    respawnMs: 15000,
    scale: 1.25,
    primaryColor: 0x201d26,
    secondaryColor: 0x451a24,
    accentColor: 0xdc2626,
    lootTable: [
      { itemId: 'spider_silk', chance: 0.5 },
      { itemId: 'brown_mushroom', chance: 0.24 },
      { itemId: 'platinum_amulet', chance: 0.09 },
      { itemId: 'knight_legs', chance: 0.08 },
      { itemId: 'knight_armor', chance: 0.08 },
      { itemId: 'silkspun_robe', chance: 0.09 },
      { itemId: 'enchanted_shuriken', chance: 0.08 },
      { itemId: 'verdant_rod', chance: 0.08 },
      { itemId: 'health_potion', chance: 0.28 },
    ],
  },
  skeleton_warrior: {
    id: 'skeleton_warrior',
    name: 'Skeleton Warrior',
    level: 7,
    zone: 'ruins',
    maxHp: 255,
    xpReward: 155,
    goldMin: 22,
    goldMax: 48,
    attackMin: 17,
    attackMax: 30,
    attackRange: 2.8,
    attackIntervalMs: 1650,
    moveSpeed: 3.6,
    aggroRadius: 12,
    leashRadius: 26,
    respawnMs: 12000,
    scale: 1.0,
    primaryColor: 0xd8d2c3,
    secondaryColor: 0x4d433a,
    accentColor: 0x38bdf8,
    lootTable: [
      { itemId: 'ancient_bone', chance: 0.45 },
      { itemId: 'steel_helmet', chance: 0.1 },
      { itemId: 'battle_hammer', chance: 0.09 },
      { itemId: 'iron_shield', chance: 0.11 },
      { itemId: 'ember_wand', chance: 0.08 },
      { itemId: 'manaweave_legs', chance: 0.08 },
      { itemId: 'ranger_hood', chance: 0.09 },
      { itemId: 'piercing_arrows', chance: 0.16 },
      { itemId: 'mana_potion', chance: 0.3 },
    ],
  },
  mummy_guardian: {
    id: 'mummy_guardian',
    name: 'Mummy Guardian',
    level: 11,
    zone: 'ruins',
    inflictsCondition: 'slow',
    maxHp: 420,
    xpReward: 290,
    goldMin: 40,
    goldMax: 84,
    attackMin: 24,
    attackMax: 42,
    attackRange: 3.5,
    attackIntervalMs: 1700,
    moveSpeed: 3.4,
    aggroRadius: 12,
    leashRadius: 26,
    respawnMs: 14000,
    scale: 1.08,
    primaryColor: 0xc2b280,
    secondaryColor: 0xd49a3a,
    accentColor: 0xa855f7,
    lootTable: [
      { itemId: 'ancient_bone', chance: 0.6 },
      { itemId: 'skull_staff', chance: 0.1 },
      { itemId: 'arcane_diadem', chance: 0.09 },
      { itemId: 'moonleaf_hood', chance: 0.09 },
      { itemId: 'verdant_rod', chance: 0.08 },
      { itemId: 'spellfire_ring', chance: 0.07 },
      { itemId: 'astral_boots', chance: 0.08 },
      { itemId: 'ring_of_healing', chance: 0.1 },
      { itemId: 'silver_ring', chance: 0.14 },
      { itemId: 'bolts', chance: 0.2 },
      { itemId: 'mana_potion', chance: 0.28 },
    ],
  },
  cyclops_titan: {
    id: 'cyclops_titan',
    name: 'Stoneback Giant',
    level: 14,
    zone: 'ruins',
    maxHp: 640,
    xpReward: 460,
    goldMin: 65,
    goldMax: 135,
    attackMin: 35,
    attackMax: 58,
    attackRange: 3.6,
    attackIntervalMs: 2050,
    moveSpeed: 3.5,
    aggroRadius: 13,
    leashRadius: 28,
    respawnMs: 16000,
    scale: 1.55,
    primaryColor: 0x9e785a,
    secondaryColor: 0x5c3e26,
    accentColor: 0xf97316,
    lootTable: [
      { itemId: 'heavy_war_hammer', chance: 0.1 },
      { itemId: 'two_handed_axe', chance: 0.1 },
      { itemId: 'steel_boots', chance: 0.12 },
      { itemId: 'knight_shield', chance: 0.1 },
      { itemId: 'ranger_scale_hauberk', chance: 0.09 },
      { itemId: 'hunter_greaves', chance: 0.09 },
      { itemId: 'composite_hornbow', chance: 0.09 },
      { itemId: 'silver_bolts', chance: 0.18 },
      { itemId: 'power_ring', chance: 0.08 },
      { itemId: 'health_potion', chance: 0.35 },
    ],
  },
  shadow_demon: {
    id: 'shadow_demon',
    name: 'Shadow Demon',
    level: 18,
    zone: 'dark_cave',
    inflictsCondition: 'burning',
    maxHp: 940,
    xpReward: 780,
    goldMin: 110,
    goldMax: 220,
    attackMin: 46,
    attackMax: 74,
    attackRange: 4.2,
    attackIntervalMs: 1650,
    moveSpeed: 4.3,
    aggroRadius: 14,
    leashRadius: 30,
    respawnMs: 20000,
    scale: 1.48,
    primaryColor: 0x451219,
    secondaryColor: 0x1a1216,
    accentColor: 0xff4d00,
    lootTable: [
      { itemId: 'demon_essence', chance: 0.6 },
      { itemId: 'wand_of_inferno', chance: 0.12 },
      { itemId: 'crown_of_embers', chance: 0.09 },
      { itemId: 'manaheart_amulet', chance: 0.08 },
      { itemId: 'astral_sovereign_mantle', chance: 0.07 },
      { itemId: 'enchanted_shuriken', chance: 0.09 },
      { itemId: 'war_axe', chance: 0.09 },
      { itemId: 'mastermind_shield', chance: 0.08 },
      { itemId: 'dragon_amulet', chance: 0.08 },
      { itemId: 'greater_mana_potion', chance: 0.38 },
    ],
  },
  dragon_hatchling: {
    id: 'dragon_hatchling',
    name: 'Dragon Hatchling',
    level: 20,
    zone: 'dark_cave',
    inflictsCondition: 'burning',
    maxHp: 1150,
    xpReward: 980,
    goldMin: 140,
    goldMax: 280,
    attackMin: 52,
    attackMax: 84,
    attackRange: 5.5,
    attackIntervalMs: 1750,
    moveSpeed: 4.4,
    aggroRadius: 15,
    leashRadius: 32,
    respawnMs: 22000,
    scale: 1.62,
    primaryColor: 0x1e5c37,
    secondaryColor: 0xb45309,
    accentColor: 0xf59e0b,
    lootTable: [
      { itemId: 'dragon_armor', chance: 0.1 },
      { itemId: 'dragon_scale_mail', chance: 0.08 },
      { itemId: 'dragon_slayer', chance: 0.1 },
      { itemId: 'hailstorm_rod', chance: 0.1 },
      { itemId: 'chronoweaver_wand', chance: 0.09 },
      { itemId: 'arbalest_of_dawn', chance: 0.09 },
      { itemId: 'marksman_helmet', chance: 0.09 },
      { itemId: 'swiftwind_boots', chance: 0.08 },
      { itemId: 'sunfire_arrows', chance: 0.2 },
      { itemId: 'dragon_shield', chance: 0.18 },
      { itemId: 'demon_essence', chance: 0.5 },
      { itemId: 'dragon_ham', chance: 0.35 },
    ],
  },
  necropolis_lich: {
    id: 'necropolis_lich',
    name: 'Archlich Malakor',
    level: 15,
    zone: 'ruins',
    isBoss: true,
    inflictsCondition: 'slow',
    maxHp: 1180,
    xpReward: 1150,
    goldMin: 180,
    goldMax: 340,
    attackMin: 42,
    attackMax: 68,
    attackRange: 5.5,
    attackIntervalMs: 1700,
    moveSpeed: 3.6,
    aggroRadius: 14,
    leashRadius: 28,
    respawnMs: 45000,
    scale: 1.38,
    primaryColor: 0x2f1f44,
    secondaryColor: 0xd8d2c3,
    accentColor: 0xc084fc,
    lootTable: [
      { itemId: 'ancient_bone', chance: 0.95 },
      { itemId: 'skull_staff', chance: 0.35 },
      { itemId: 'astral_staff', chance: 0.26 },
      { itemId: 'arcane_diadem', chance: 0.24 },
      { itemId: 'moonleaf_hood', chance: 0.24 },
      { itemId: 'spiritjade_amulet', chance: 0.2 },
      { itemId: 'elven_javelin', chance: 0.24 },
      { itemId: 'silver_bolts', chance: 0.35 },
      { itemId: 'knight_helmet', chance: 0.22 },
      { itemId: 'knight_sword', chance: 0.24 },
      { itemId: 'ring_of_healing', chance: 0.32 },
      { itemId: 'crown_helmet', chance: 0.28 },
      { itemId: 'greater_mana_potion', chance: 0.5 },
    ],
  },
  elder_wyrm: {
    id: 'elder_wyrm',
    name: 'Ignis Elder Wyrm',
    level: 24,
    zone: 'dark_cave',
    isBoss: true,
    inflictsCondition: 'burning',
    maxHp: 2150,
    xpReward: 2400,
    goldMin: 320,
    goldMax: 580,
    attackMin: 68,
    attackMax: 105,
    attackRange: 6.2,
    attackIntervalMs: 1750,
    moveSpeed: 4.1,
    aggroRadius: 15,
    leashRadius: 30,
    respawnMs: 60000,
    scale: 2.05,
    primaryColor: 0x7c1d18,
    secondaryColor: 0xd97706,
    accentColor: 0xfde047,
    lootTable: [
      { itemId: 'demon_essence', chance: 0.95 },
      { itemId: 'legendary_sword', chance: 0.14 },
      { itemId: 'voidfire_archstaff', chance: 0.16 },
      { itemId: 'sovereign_warbow', chance: 0.16 },
      { itemId: 'yggdrasil_staff', chance: 0.14 },
      { itemId: 'dragonhide_backpack', chance: 0.22 },
      { itemId: 'dragon_armor', chance: 0.24 },
      { itemId: 'dragon_scale_mail', chance: 0.28 },
      { itemId: 'dragon_slayer', chance: 0.28 },
      { itemId: 'mastermind_shield', chance: 0.26 },
      { itemId: 'dragon_shield', chance: 0.42 },
      { itemId: 'dragon_ham', chance: 0.65 },
    ],
  },

  // =========================================================================
  // VENOMFANG MARSH MONSTERS & BROODMOTHER BOSS (Zone: venom_marsh)
  // =========================================================================
  swamp_slime: {
    id: 'swamp_slime',
    name: 'Toxic Bog Slime',
    level: 3,
    zone: 'venom_marsh',
    inflictsCondition: 'poison',
    maxHp: 115,
    xpReward: 56,
    goldMin: 8,
    goldMax: 22,
    attackMin: 7,
    attackMax: 14,
    attackRange: 2.3,
    attackIntervalMs: 1850,
    moveSpeed: 3.0,
    aggroRadius: 9,
    leashRadius: 20,
    respawnMs: 9000,
    scale: 0.9,
    primaryColor: 0x3d6b38,
    secondaryColor: 0x244222,
    accentColor: 0x86efac,
    lootTable: [
      { itemId: 'slime_essence', chance: 0.65 },
      { itemId: 'health_potion', chance: 0.28 },
      { itemId: 'mana_potion', chance: 0.22 },
      { itemId: 'leather_legs', chance: 0.12 },
      { itemId: 'manaweave_legs', chance: 0.08 },
      { itemId: 'dagger', chance: 0.15 },
      { itemId: 'red_mushroom', chance: 0.26 },
      { itemId: 'blueberry', chance: 0.22 },
    ],
  },
  marsh_stalker: {
    id: 'marsh_stalker',
    name: 'Marsh Stalker',
    level: 6,
    zone: 'venom_marsh',
    inflictsCondition: 'poison',
    maxHp: 225,
    xpReward: 135,
    goldMin: 18,
    goldMax: 40,
    attackMin: 15,
    attackMax: 26,
    attackRange: 2.9,
    attackIntervalMs: 1600,
    moveSpeed: 4.1,
    aggroRadius: 11,
    leashRadius: 24,
    respawnMs: 11000,
    scale: 1.05,
    primaryColor: 0x2f4f2f,
    secondaryColor: 0x1d331d,
    accentColor: 0x4ade80,
    lootTable: [
      { itemId: 'marsh_reed', chance: 0.55 },
      { itemId: 'venom_sac', chance: 0.35 },
      { itemId: 'venomfang_dagger', chance: 0.08 },
      { itemId: 'grove_legs', chance: 0.1 },
      { itemId: 'royal_throwing_knives', chance: 0.09 },
      { itemId: 'mana_potion', chance: 0.25 },
      { itemId: 'arrows', chance: 0.2 },
      { itemId: 'meat', chance: 0.32 },
      { itemId: 'brown_mushroom', chance: 0.2 },
    ],
  },
  venom_hydra: {
    id: 'venom_hydra',
    name: 'Venomfang Hydra',
    level: 16,
    zone: 'venom_marsh',
    inflictsCondition: 'poison',
    maxHp: 780,
    xpReward: 560,
    goldMin: 75,
    goldMax: 160,
    attackMin: 38,
    attackMax: 62,
    attackRange: 4.5,
    attackIntervalMs: 1700,
    moveSpeed: 3.7,
    aggroRadius: 13,
    leashRadius: 28,
    respawnMs: 18000,
    scale: 1.55,
    primaryColor: 0x1b4332,
    secondaryColor: 0x2d6a4f,
    accentColor: 0x52b788,
    lootTable: [
      { itemId: 'hydra_scale', chance: 0.65 },
      { itemId: 'venom_sac', chance: 0.5 },
      { itemId: 'venomfang_dagger', chance: 0.18 },
      { itemId: 'grovekeeper_vestment', chance: 0.12 },
      { itemId: 'lifebloom_ring', chance: 0.1 },
      { itemId: 'verdant_rod', chance: 0.12 },
      { itemId: 'elven_javelin', chance: 0.12 },
      { itemId: 'grove_boots', chance: 0.12 },
      { itemId: 'brood_venom_ring', chance: 0.12 },
      { itemId: 'greater_health_potion', chance: 0.22 },
      { itemId: 'ham', chance: 0.36 },
      { itemId: 'dragon_ham', chance: 0.16 },
    ],
  },
  broodmother_vileweb: {
    id: 'broodmother_vileweb',
    name: 'Broodmother Vileweb',
    level: 22,
    zone: 'venom_marsh',
    isBoss: true,
    inflictsCondition: 'poison',
    maxHp: 2400,
    xpReward: 2600,
    goldMin: 340,
    goldMax: 620,
    attackMin: 65,
    attackMax: 98,
    attackRange: 5.2,
    attackIntervalMs: 1650,
    moveSpeed: 4.4,
    aggroRadius: 15,
    leashRadius: 32,
    respawnMs: 60000,
    scale: 2.0,
    primaryColor: 0x3a0ca3,
    secondaryColor: 0x240046,
    accentColor: 0x10b981,
    lootTable: [
      { itemId: 'spider_silk', chance: 0.95 },
      { itemId: 'brood_venom_ring', chance: 0.35 },
      { itemId: 'silkspun_robe', chance: 0.3 },
      { itemId: 'elderfang_mantle', chance: 0.26 },
      { itemId: 'sovereign_flora_crown', chance: 0.26 },
      { itemId: 'yggdrasil_staff', chance: 0.18 },
      { itemId: 'windforce_longbow', chance: 0.22 },
      { itemId: 'quiverfang_amulet', chance: 0.24 },
      { itemId: 'adamant_bolts', chance: 0.38 },
      { itemId: 'hydra_scale', chance: 0.8 },
      { itemId: 'greater_mana_potion', chance: 0.45 },
      { itemId: 'greater_health_potion', chance: 0.5 },
      { itemId: 'platinum_amulet', chance: 0.25 },
    ],
  },

  // =========================================================================
  // FROSTPEAK GLACIER MONSTERS & YMIR FROST SOVEREIGN (Zone: frostpeak)
  // =========================================================================
  frost_wolf: {
    id: 'frost_wolf',
    name: 'Glacial Rimefang',
    level: 9,
    zone: 'frostpeak',
    inflictsCondition: 'slow',
    maxHp: 350,
    xpReward: 220,
    goldMin: 30,
    goldMax: 68,
    attackMin: 22,
    attackMax: 36,
    attackRange: 2.7,
    attackIntervalMs: 1500,
    moveSpeed: 4.6,
    aggroRadius: 12,
    leashRadius: 26,
    respawnMs: 12000,
    scale: 1.08,
    primaryColor: 0x93c5fd,
    secondaryColor: 0x64748b,
    accentColor: 0x38bdf8,
    lootTable: [
      { itemId: 'frost_wolf_pelt', chance: 0.6 },
      { itemId: 'antler_circlet', chance: 0.1 },
      { itemId: 'grove_legs', chance: 0.1 },
      { itemId: 'astral_boots', chance: 0.08 },
      { itemId: 'piercing_arrows', chance: 0.18 },
      { itemId: 'boots_of_haste', chance: 0.05 },
      { itemId: 'health_potion', chance: 0.3 },
      { itemId: 'mana_potion', chance: 0.25 },
      { itemId: 'meat', chance: 0.48 },
      { itemId: 'ham', chance: 0.24 },
    ],
  },
  ice_golem: {
    id: 'ice_golem',
    name: 'Frost Peak Colossus',
    level: 14,
    zone: 'frostpeak',
    inflictsCondition: 'slow',
    maxHp: 720,
    xpReward: 510,
    goldMin: 70,
    goldMax: 150,
    attackMin: 36,
    attackMax: 60,
    attackRange: 3.4,
    attackIntervalMs: 1950,
    moveSpeed: 3.3,
    aggroRadius: 12,
    leashRadius: 26,
    respawnMs: 16000,
    scale: 1.48,
    primaryColor: 0x60a5fa,
    secondaryColor: 0x1e3a8a,
    accentColor: 0xbae6fd,
    lootTable: [
      { itemId: 'glacial_ice_shard', chance: 0.55 },
      { itemId: 'frost_gem_amulet', chance: 0.12 },
      { itemId: 'knight_shield', chance: 0.15 },
      { itemId: 'steel_boots', chance: 0.14 },
      { itemId: 'battle_hammer', chance: 0.12 },
      { itemId: 'frostbloom_staff', chance: 0.09 },
      { itemId: 'marksman_helmet', chance: 0.09 },
      { itemId: 'spiritjade_amulet', chance: 0.09 },
      { itemId: 'silver_bolts', chance: 0.18 },
    ],
  },
  frost_drake: {
    id: 'frost_drake',
    name: 'Rime Drake of the Peaks',
    level: 22,
    zone: 'frostpeak',
    inflictsCondition: 'slow',
    maxHp: 1600,
    xpReward: 1450,
    goldMin: 180,
    goldMax: 360,
    attackMin: 58,
    attackMax: 88,
    attackRange: 5.6,
    attackIntervalMs: 1700,
    moveSpeed: 4.3,
    aggroRadius: 14,
    leashRadius: 30,
    respawnMs: 25000,
    scale: 1.75,
    primaryColor: 0x38bdf8,
    secondaryColor: 0x0284c7,
    accentColor: 0xf0f9ff,
    lootTable: [
      { itemId: 'glacial_wand', chance: 0.15 },
      { itemId: 'frostfire_blade', chance: 0.14 },
      { itemId: 'glacial_crown', chance: 0.14 },
      { itemId: 'astral_sovereign_mantle', chance: 0.1 },
      { itemId: 'elderfang_mantle', chance: 0.1 },
      { itemId: 'celestial_hunter_mail', chance: 0.11 },
      { itemId: 'windforce_longbow', chance: 0.11 },
      { itemId: 'sunfire_arrows', chance: 0.25 },
      { itemId: 'glacial_ice_shard', chance: 0.75 },
      { itemId: 'dragon_shield', chance: 0.2 },
      { itemId: 'greater_health_potion', chance: 0.35 },
    ],
  },
  frostpeak_king: {
    id: 'frostpeak_king',
    name: 'Ymir Frost Sovereign',
    level: 26,
    zone: 'frostpeak',
    isBoss: true,
    inflictsCondition: 'slow',
    maxHp: 3100,
    xpReward: 3200,
    goldMin: 420,
    goldMax: 760,
    attackMin: 76,
    attackMax: 118,
    attackRange: 5.8,
    attackIntervalMs: 1700,
    moveSpeed: 4.1,
    aggroRadius: 16,
    leashRadius: 32,
    respawnMs: 65000,
    scale: 2.15,
    primaryColor: 0x1e3a8a,
    secondaryColor: 0x0f172a,
    accentColor: 0x67e8f9,
    lootTable: [
      { itemId: 'frostfire_blade', chance: 0.32 },
      { itemId: 'glacial_crown', chance: 0.3 },
      { itemId: 'frost_gem_amulet', chance: 0.36 },
      { itemId: 'frostbloom_staff', chance: 0.28 },
      { itemId: 'chronoweaver_wand', chance: 0.28 },
      { itemId: 'windforce_longbow', chance: 0.28 },
      { itemId: 'starlight_crossbow', chance: 0.16 },
      { itemId: 'legendary_sword', chance: 0.16 },
      { itemId: 'dragonhide_backpack', chance: 0.28 },
      { itemId: 'greater_mana_potion', chance: 0.6 },
      { itemId: 'greater_health_potion', chance: 0.5 },
    ],
  },

  // =========================================================================
  // CURSED CATACOMBS MONSTERS & DREAD LORD VALTHOR (Zone: catacombs)
  // =========================================================================
  crypt_ghoul: {
    id: 'crypt_ghoul',
    name: 'Sepulcher Ghoul',
    level: 10,
    zone: 'catacombs',
    inflictsCondition: 'poison',
    maxHp: 410,
    xpReward: 260,
    goldMin: 36,
    goldMax: 78,
    attackMin: 24,
    attackMax: 40,
    attackRange: 2.8,
    attackIntervalMs: 1600,
    moveSpeed: 3.8,
    aggroRadius: 12,
    leashRadius: 26,
    respawnMs: 13000,
    scale: 1.12,
    primaryColor: 0x525252,
    secondaryColor: 0x262626,
    accentColor: 0x84cc16,
    lootTable: [
      { itemId: 'ghoul_claw', chance: 0.6 },
      { itemId: 'ancient_bone', chance: 0.45 },
      { itemId: 'iron_helmet', chance: 0.14 },
      { itemId: 'manaweave_legs', chance: 0.1 },
      { itemId: 'royal_throwing_knives', chance: 0.1 },
      { itemId: 'arcane_diadem', chance: 0.08 },
      { itemId: 'grove_boots', chance: 0.09 },
      { itemId: 'health_potion', chance: 0.3 },
    ],
  },
  spectral_knight: {
    id: 'spectral_knight',
    name: 'Spectral Knight',
    level: 15,
    zone: 'catacombs',
    inflictsCondition: 'slow',
    maxHp: 820,
    xpReward: 590,
    goldMin: 80,
    goldMax: 175,
    attackMin: 40,
    attackMax: 66,
    attackRange: 3.2,
    attackIntervalMs: 1650,
    moveSpeed: 3.7,
    aggroRadius: 13,
    leashRadius: 28,
    respawnMs: 17000,
    scale: 1.3,
    primaryColor: 0x475569,
    secondaryColor: 0x1e293b,
    accentColor: 0xa855f7,
    lootTable: [
      { itemId: 'spectral_shroud', chance: 0.55 },
      { itemId: 'shadow_mail', chance: 0.12 },
      { itemId: 'skullsplitter_axe', chance: 0.12 },
      { itemId: 'pyromancer_robe', chance: 0.11 },
      { itemId: 'hunter_greaves', chance: 0.12 },
      { itemId: 'chronoweaver_wand', chance: 0.09 },
      { itemId: 'arbalest_of_dawn', chance: 0.09 },
      { itemId: 'greater_health_potion', chance: 0.28 },
      { itemId: 'knight_shield', chance: 0.15 },
    ],
  },
  dread_executioner: {
    id: 'dread_executioner',
    name: 'Dread Executioner',
    level: 24,
    zone: 'catacombs',
    inflictsCondition: 'slow',
    maxHp: 1800,
    xpReward: 1700,
    goldMin: 220,
    goldMax: 440,
    attackMin: 68,
    attackMax: 104,
    attackRange: 3.8,
    attackIntervalMs: 1750,
    moveSpeed: 3.9,
    aggroRadius: 14,
    leashRadius: 30,
    respawnMs: 28000,
    scale: 1.65,
    primaryColor: 0x1f2937,
    secondaryColor: 0x111827,
    accentColor: 0xef4444,
    lootTable: [
      { itemId: 'deathcaller_scythe', chance: 0.18 },
      { itemId: 'shadow_mail', chance: 0.22 },
      { itemId: 'steel_boots', chance: 0.2 },
      { itemId: 'astral_sovereign_mantle', chance: 0.12 },
      { itemId: 'celestial_hunter_mail', chance: 0.13 },
      { itemId: 'manaheart_amulet', chance: 0.14 },
      { itemId: 'quiverfang_amulet', chance: 0.14 },
      { itemId: 'greater_mana_potion', chance: 0.35 },
      { itemId: 'greater_health_potion', chance: 0.4 },
    ],
  },
  dread_lord_valthor: {
    id: 'dread_lord_valthor',
    name: 'Dread Lord Valthor',
    level: 28,
    zone: 'catacombs',
    isBoss: true,
    inflictsCondition: 'slow',
    maxHp: 3600,
    xpReward: 3800,
    goldMin: 480,
    goldMax: 880,
    attackMin: 82,
    attackMax: 126,
    attackRange: 6.0,
    attackIntervalMs: 1700,
    moveSpeed: 4.2,
    aggroRadius: 16,
    leashRadius: 34,
    respawnMs: 70000,
    scale: 2.25,
    primaryColor: 0x09090b,
    secondaryColor: 0x27272a,
    accentColor: 0xd946ef,
    lootTable: [
      { itemId: 'deathcaller_scythe', chance: 0.35 },
      { itemId: 'shield_of_the_abyss', chance: 0.32 },
      { itemId: 'voidfire_archstaff', chance: 0.22 },
      { itemId: 'yggdrasil_staff', chance: 0.22 },
      { itemId: 'sovereign_warbow', chance: 0.22 },
      { itemId: 'starlight_crossbow', chance: 0.22 },
      { itemId: 'crown_of_embers', chance: 0.26 },
      { itemId: 'sovereign_flora_crown', chance: 0.26 },
      { itemId: 'platinum_amulet', chance: 0.38 },
      { itemId: 'legendary_sword', chance: 0.22 },
      { itemId: 'greater_mana_potion', chance: 0.65 },
      { itemId: 'greater_health_potion', chance: 0.65 },
    ],
  },

  // =========================================================================
  // INFERNAL CALDERA & ABYSSAL CHASM MONSTERS & PYRE LORD (Zone: infernal_abyss)
  // =========================================================================
  fire_imp: {
    id: 'fire_imp',
    name: 'Caldera Fire Imp',
    level: 13,
    zone: 'infernal_abyss',
    inflictsCondition: 'burning',
    maxHp: 560,
    xpReward: 420,
    goldMin: 60,
    goldMax: 130,
    attackMin: 32,
    attackMax: 54,
    attackRange: 4.6,
    attackIntervalMs: 1550,
    moveSpeed: 4.4,
    aggroRadius: 13,
    leashRadius: 28,
    respawnMs: 15000,
    scale: 0.95,
    primaryColor: 0xd97706,
    secondaryColor: 0x78350f,
    accentColor: 0xf59e0b,
    lootTable: [
      { itemId: 'magma_core', chance: 0.45 },
      { itemId: 'wand_of_inferno', chance: 0.1 },
      { itemId: 'pyromancer_robe', chance: 0.1 },
      { itemId: 'spellfire_ring', chance: 0.09 },
      { itemId: 'royal_throwing_knives', chance: 0.1 },
      { itemId: 'silver_bolts', chance: 0.18 },
      { itemId: 'mana_potion', chance: 0.35 },
    ],
  },
  magma_golem: {
    id: 'magma_golem',
    name: 'Molten Magma Golem',
    level: 18,
    zone: 'infernal_abyss',
    inflictsCondition: 'burning',
    maxHp: 1080,
    xpReward: 820,
    goldMin: 120,
    goldMax: 240,
    attackMin: 48,
    attackMax: 76,
    attackRange: 3.6,
    attackIntervalMs: 1900,
    moveSpeed: 3.5,
    aggroRadius: 13,
    leashRadius: 28,
    respawnMs: 19000,
    scale: 1.55,
    primaryColor: 0xb45309,
    secondaryColor: 0x451a03,
    accentColor: 0xf97316,
    lootTable: [
      { itemId: 'magma_core', chance: 0.7 },
      { itemId: 'sunfire_cuirass', chance: 0.12 },
      { itemId: 'heavy_war_hammer', chance: 0.14 },
      { itemId: 'crown_of_embers', chance: 0.11 },
      { itemId: 'marksman_helmet', chance: 0.11 },
      { itemId: 'enchanted_shuriken', chance: 0.11 },
      { itemId: 'adamant_bolts', chance: 0.2 },
      { itemId: 'dragon_amulet', chance: 0.15 },
      { itemId: 'greater_health_potion', chance: 0.3 },
    ],
  },
  abyssal_fiend: {
    id: 'abyssal_fiend',
    name: 'Abyssal Hellhound',
    level: 26,
    zone: 'infernal_abyss',
    inflictsCondition: 'burning',
    maxHp: 2100,
    xpReward: 2100,
    goldMin: 260,
    goldMax: 510,
    attackMin: 74,
    attackMax: 112,
    attackRange: 4.8,
    attackIntervalMs: 1650,
    moveSpeed: 4.5,
    aggroRadius: 15,
    leashRadius: 32,
    respawnMs: 30000,
    scale: 1.7,
    primaryColor: 0x7f1d1d,
    secondaryColor: 0x18181b,
    accentColor: 0xfbbf24,
    lootTable: [
      { itemId: 'hellfire_staff', chance: 0.16 },
      { itemId: 'voidfire_archstaff', chance: 0.1 },
      { itemId: 'starlight_crossbow', chance: 0.11 },
      { itemId: 'astral_sovereign_mantle', chance: 0.14 },
      { itemId: 'celestial_hunter_mail', chance: 0.14 },
      { itemId: 'sunfire_cuirass', chance: 0.18 },
      { itemId: 'ring_of_the_inferno', chance: 0.18 },
      { itemId: 'demon_essence', chance: 0.8 },
      { itemId: 'greater_mana_potion', chance: 0.45 },
    ],
  },
  pyre_lord_ignaroth: {
    id: 'pyre_lord_ignaroth',
    name: 'Pyre Lord Ignaroth',
    level: 32,
    zone: 'infernal_abyss',
    isBoss: true,
    inflictsCondition: 'burning',
    maxHp: 4600,
    xpReward: 5200,
    goldMin: 620,
    goldMax: 1150,
    attackMin: 95,
    attackMax: 148,
    attackRange: 6.5,
    attackIntervalMs: 1650,
    moveSpeed: 4.4,
    aggroRadius: 17,
    leashRadius: 36,
    respawnMs: 80000,
    scale: 2.5,
    primaryColor: 0x450a0a,
    secondaryColor: 0x1c1917,
    accentColor: 0xff3b00,
    lootTable: [
      { itemId: 'ring_of_the_inferno', chance: 0.45 },
      { itemId: 'hellfire_staff', chance: 0.36 },
      { itemId: 'voidfire_archstaff', chance: 0.28 },
      { itemId: 'yggdrasil_staff', chance: 0.28 },
      { itemId: 'sovereign_warbow', chance: 0.28 },
      { itemId: 'starlight_crossbow', chance: 0.28 },
      { itemId: 'crown_of_embers', chance: 0.3 },
      { itemId: 'quiverfang_amulet', chance: 0.3 },
      { itemId: 'sovereign_plate', chance: 0.28 },
      { itemId: 'shield_of_the_abyss', chance: 0.38 },
      { itemId: 'dragonhide_backpack', chance: 0.35 },
      { itemId: 'legendary_sword', chance: 0.28 },
      { itemId: 'greater_health_potion', chance: 0.8 },
      { itemId: 'greater_mana_potion', chance: 0.8 },
      { itemId: 'demon_essence', chance: 1.0 },
    ],
  },

  // =========================================================================
  // IRONJAW BASTION MINI-BOSS (Zone: greenwood)
  // =========================================================================
  ironjaw_champion: {
    id: 'ironjaw_champion',
    name: "Krag'Thok Skullcrusher",
    level: 18,
    zone: 'greenwood',
    isBoss: true,
    maxHp: 1650,
    xpReward: 1600,
    goldMin: 220,
    goldMax: 460,
    attackMin: 52,
    attackMax: 82,
    attackRange: 3.4,
    attackIntervalMs: 1700,
    moveSpeed: 4.0,
    aggroRadius: 14,
    leashRadius: 28,
    respawnMs: 50000,
    scale: 1.6,
    primaryColor: 0x166534,
    secondaryColor: 0x3f3f46,
    accentColor: 0xeab308,
    lootTable: [
      { itemId: 'skullsplitter_axe', chance: 0.35 },
      { itemId: 'knight_armor', chance: 0.25 },
      { itemId: 'knight_legs', chance: 0.25 },
      { itemId: 'knight_shield', chance: 0.32 },
      { itemId: 'windforce_longbow', chance: 0.22 },
      { itemId: 'pyromancer_robe', chance: 0.22 },
      { itemId: 'grovekeeper_vestment', chance: 0.22 },
      { itemId: 'orc_tooth', chance: 0.95 },
      { itemId: 'greater_health_potion', chance: 0.5 },
    ],
  },

  // =========================================================================
  // SUBTERRANEAN MULTI-FLOOR CAVE VARIANTS & LABYRINTH BOSSES (Zone: underworld_caves)
  // =========================================================================
  goblin_shaman: {
    id: 'goblin_shaman',
    name: 'Goblin Hexweaver',
    level: 7,
    zone: 'underworld_caves',
    inflictsCondition: 'poison',
    maxHp: 245,
    xpReward: 160,
    goldMin: 24,
    goldMax: 52,
    attackMin: 16,
    attackMax: 29,
    attackRange: 5.2,
    attackIntervalMs: 1650,
    moveSpeed: 4.0,
    aggroRadius: 12,
    leashRadius: 24,
    respawnMs: 12000,
    scale: 0.92,
    primaryColor: 0x3f6212,
    secondaryColor: 0x4d3826,
    accentColor: 0xa3e635,
    lootTable: [
      { itemId: 'mana_potion', chance: 0.36 },
      { itemId: 'ember_wand', chance: 0.14 },
      { itemId: 'elderbranch_staff', chance: 0.14 },
      { itemId: 'scholar_hat', chance: 0.16 },
      { itemId: 'antler_circlet', chance: 0.14 },
      { itemId: 'manaweave_legs', chance: 0.1 },
      { itemId: 'royal_throwing_knives', chance: 0.12 },
    ],
  },
  troll_chieftain: {
    id: 'troll_chieftain',
    name: 'Gorgul Cavern Chieftain',
    level: 12,
    zone: 'underworld_caves',
    isBoss: true,
    inflictsCondition: 'slow',
    maxHp: 980,
    xpReward: 780,
    goldMin: 120,
    goldMax: 240,
    attackMin: 34,
    attackMax: 56,
    attackRange: 3.1,
    attackIntervalMs: 1850,
    moveSpeed: 3.5,
    aggroRadius: 13,
    leashRadius: 24,
    respawnMs: 40000,
    scale: 1.48,
    primaryColor: 0x65553d,
    secondaryColor: 0x3f3322,
    accentColor: 0xfacc15,
    lootTable: [
      { itemId: 'troll_hide', chance: 0.95 },
      { itemId: 'hunting_spear', chance: 0.35 },
      { itemId: 'piercing_arrows', chance: 0.4 },
      { itemId: 'ember_wand', chance: 0.28 },
      { itemId: 'elderbranch_staff', chance: 0.28 },
      { itemId: 'battle_hammer', chance: 0.28 },
      { itemId: 'expedition_backpack', chance: 0.22 },
    ],
  },
  orc_shaman: {
    id: 'orc_shaman',
    name: 'Orc Bloodshaman',
    level: 13,
    zone: 'underworld_caves',
    inflictsCondition: 'burning',
    maxHp: 520,
    xpReward: 390,
    goldMin: 55,
    goldMax: 115,
    attackMin: 30,
    attackMax: 50,
    attackRange: 5.4,
    attackIntervalMs: 1650,
    moveSpeed: 3.8,
    aggroRadius: 12,
    leashRadius: 26,
    respawnMs: 14000,
    scale: 1.15,
    primaryColor: 0x365314,
    secondaryColor: 0x7c2d12,
    accentColor: 0xf97316,
    lootTable: [
      { itemId: 'orc_tooth', chance: 0.65 },
      { itemId: 'astral_staff', chance: 0.12 },
      { itemId: 'verdant_rod', chance: 0.12 },
      { itemId: 'arcane_diadem', chance: 0.12 },
      { itemId: 'grove_boots', chance: 0.11 },
      { itemId: 'piercing_arrows', chance: 0.25 },
      { itemId: 'greater_mana_potion', chance: 0.28 },
    ],
  },
  orc_warlord: {
    id: 'orc_warlord',
    name: "Warchief Grimgor",
    level: 20,
    zone: 'underworld_caves',
    isBoss: true,
    maxHp: 1950,
    xpReward: 1950,
    goldMin: 260,
    goldMax: 510,
    attackMin: 58,
    attackMax: 92,
    attackRange: 3.5,
    attackIntervalMs: 1700,
    moveSpeed: 4.0,
    aggroRadius: 14,
    leashRadius: 28,
    respawnMs: 52000,
    scale: 1.72,
    primaryColor: 0x1e4620,
    secondaryColor: 0x27272a,
    accentColor: 0xef4444,
    lootTable: [
      { itemId: 'orc_tooth', chance: 1.0 },
      { itemId: 'skullsplitter_axe', chance: 0.32 },
      { itemId: 'arbalest_of_dawn', chance: 0.26 },
      { itemId: 'astral_staff', chance: 0.26 },
      { itemId: 'moonleaf_hood', chance: 0.25 },
      { itemId: 'ranger_scale_hauberk', chance: 0.28 },
      { itemId: 'greater_health_potion', chance: 0.55 },
    ],
  },
  minotaur_guard: {
    id: 'minotaur_guard',
    name: 'Minotaur Guard',
    level: 11,
    zone: 'underworld_caves',
    maxHp: 480,
    xpReward: 330,
    goldMin: 42,
    goldMax: 92,
    attackMin: 26,
    attackMax: 44,
    attackRange: 3.0,
    attackIntervalMs: 1700,
    moveSpeed: 3.7,
    aggroRadius: 12,
    leashRadius: 25,
    respawnMs: 14000,
    scale: 1.25,
    primaryColor: 0x78350f,
    secondaryColor: 0x451a03,
    accentColor: 0xd97706,
    lootTable: [
      { itemId: 'minotaur_horn', chance: 0.6 },
      { itemId: 'minotaur_executioner', chance: 0.1 },
      { itemId: 'knight_shield', chance: 0.12 },
      { itemId: 'hunter_greaves', chance: 0.12 },
      { itemId: 'health_potion', chance: 0.35 },
    ],
  },
  minotaur_archer: {
    id: 'minotaur_archer',
    name: 'Minotaur Crossbowman',
    level: 12,
    zone: 'underworld_caves',
    maxHp: 420,
    xpReward: 350,
    goldMin: 46,
    goldMax: 98,
    attackMin: 28,
    attackMax: 47,
    attackRange: 5.8,
    attackIntervalMs: 1650,
    moveSpeed: 3.9,
    aggroRadius: 13,
    leashRadius: 26,
    respawnMs: 14000,
    scale: 1.18,
    primaryColor: 0x6d3b1a,
    secondaryColor: 0x3b2f2f,
    accentColor: 0xfbbf24,
    lootTable: [
      { itemId: 'minotaur_horn', chance: 0.55 },
      { itemId: 'crossbow', chance: 0.18 },
      { itemId: 'silver_bolts', chance: 0.35 },
      { itemId: 'piercing_arrows', chance: 0.35 },
      { itemId: 'eagle_eye_ring', chance: 0.12 },
      { itemId: 'elven_javelin', chance: 0.14 },
    ],
  },
  minotaur_mage: {
    id: 'minotaur_mage',
    name: 'Minotaur Battlemage',
    level: 14,
    zone: 'underworld_caves',
    inflictsCondition: 'burning',
    maxHp: 560,
    xpReward: 440,
    goldMin: 60,
    goldMax: 125,
    attackMin: 32,
    attackMax: 54,
    attackRange: 5.8,
    attackIntervalMs: 1600,
    moveSpeed: 3.8,
    aggroRadius: 13,
    leashRadius: 26,
    respawnMs: 15000,
    scale: 1.24,
    primaryColor: 0x581c87,
    secondaryColor: 0x451a03,
    accentColor: 0xa855f7,
    lootTable: [
      { itemId: 'minotaur_horn', chance: 0.6 },
      { itemId: 'wand_of_inferno', chance: 0.14 },
      { itemId: 'spellfire_ring', chance: 0.12 },
      { itemId: 'lifebloom_ring', chance: 0.12 },
      { itemId: 'pyromancer_robe', chance: 0.14 },
      { itemId: 'astral_boots', chance: 0.14 },
      { itemId: 'greater_mana_potion', chance: 0.32 },
    ],
  },
  minotaur_overlord: {
    id: 'minotaur_overlord',
    name: 'Horned Overlord Taurus',
    level: 21,
    zone: 'underworld_caves',
    isBoss: true,
    maxHp: 2250,
    xpReward: 2200,
    goldMin: 280,
    goldMax: 540,
    attackMin: 62,
    attackMax: 96,
    attackRange: 3.6,
    attackIntervalMs: 1700,
    moveSpeed: 4.1,
    aggroRadius: 15,
    leashRadius: 30,
    respawnMs: 56000,
    scale: 1.85,
    primaryColor: 0x451a03,
    secondaryColor: 0x92400e,
    accentColor: 0xf59e0b,
    lootTable: [
      { itemId: 'minotaur_horn', chance: 1.0 },
      { itemId: 'minotaur_executioner', chance: 0.4 },
      { itemId: 'marksman_helmet', chance: 0.28 },
      { itemId: 'crown_of_embers', chance: 0.25 },
      { itemId: 'sovereign_flora_crown', chance: 0.25 },
      { itemId: 'swiftwind_boots', chance: 0.26 },
      { itemId: 'greater_health_potion', chance: 0.6 },
    ],
  },
  vampire_spawn: {
    id: 'vampire_spawn',
    name: 'Crimson Vampire',
    level: 16,
    zone: 'underworld_caves',
    inflictsCondition: 'slow',
    maxHp: 790,
    xpReward: 640,
    goldMin: 85,
    goldMax: 185,
    attackMin: 40,
    attackMax: 66,
    attackRange: 3.2,
    attackIntervalMs: 1500,
    moveSpeed: 4.6,
    aggroRadius: 13,
    leashRadius: 28,
    respawnMs: 16000,
    scale: 1.2,
    primaryColor: 0x1e1b24,
    secondaryColor: 0x7f1d1d,
    accentColor: 0xf43f5e,
    lootTable: [
      { itemId: 'vampire_dust', chance: 0.65 },
      { itemId: 'vampire_fangblade', chance: 0.12 },
      { itemId: 'silver_bolts', chance: 0.35 },
      { itemId: 'chronoweaver_wand', chance: 0.1 },
      { itemId: 'frostbloom_staff', chance: 0.1 },
      { itemId: 'greater_mana_potion', chance: 0.35 },
    ],
  },
  vampire_countess: {
    id: 'vampire_countess',
    name: 'Countess Carmilla',
    level: 25,
    zone: 'underworld_caves',
    isBoss: true,
    inflictsCondition: 'slow',
    maxHp: 2850,
    xpReward: 2950,
    goldMin: 360,
    goldMax: 680,
    attackMin: 72,
    attackMax: 110,
    attackRange: 5.5,
    attackIntervalMs: 1550,
    moveSpeed: 4.5,
    aggroRadius: 15,
    leashRadius: 30,
    respawnMs: 60000,
    scale: 1.65,
    primaryColor: 0x3b0764,
    secondaryColor: 0x881337,
    accentColor: 0xfda4af,
    lootTable: [
      { itemId: 'vampire_dust', chance: 1.0 },
      { itemId: 'vampire_fangblade', chance: 0.36 },
      { itemId: 'manaheart_amulet', chance: 0.3 },
      { itemId: 'spiritjade_amulet', chance: 0.3 },
      { itemId: 'quiverfang_amulet', chance: 0.3 },
      { itemId: 'sovereign_plate', chance: 0.22 },
      { itemId: 'greater_mana_potion', chance: 0.55 },
    ],
  },
  arcane_sentinel: {
    id: 'arcane_sentinel',
    name: 'Astral Ruin Sentinel',
    level: 17,
    zone: 'underworld_caves',
    inflictsCondition: 'slow',
    maxHp: 920,
    xpReward: 740,
    goldMin: 95,
    goldMax: 205,
    attackMin: 44,
    attackMax: 70,
    attackRange: 5.6,
    attackIntervalMs: 1650,
    moveSpeed: 3.8,
    aggroRadius: 13,
    leashRadius: 28,
    respawnMs: 18000,
    scale: 1.38,
    primaryColor: 0x1e3a8a,
    secondaryColor: 0x312e81,
    accentColor: 0x38bdf8,
    lootTable: [
      { itemId: 'chronoweaver_wand', chance: 0.14 },
      { itemId: 'frostbloom_staff', chance: 0.14 },
      { itemId: 'arbalest_of_dawn', chance: 0.13 },
      { itemId: 'astral_sovereign_mantle', chance: 0.11 },
      { itemId: 'elderfang_mantle', chance: 0.11 },
      { itemId: 'celestial_hunter_mail', chance: 0.11 },
      { itemId: 'greater_mana_potion', chance: 0.4 },
    ],
  },
  spellweaver_lich: {
    id: 'spellweaver_lich',
    name: 'Archmage Xarathos',
    level: 27,
    zone: 'underworld_caves',
    isBoss: true,
    inflictsCondition: 'burning',
    maxHp: 3250,
    xpReward: 3500,
    goldMin: 420,
    goldMax: 800,
    attackMin: 78,
    attackMax: 120,
    attackRange: 6.0,
    attackIntervalMs: 1600,
    moveSpeed: 4.1,
    aggroRadius: 15,
    leashRadius: 30,
    respawnMs: 65000,
    scale: 1.82,
    primaryColor: 0x172554,
    secondaryColor: 0x4c1d95,
    accentColor: 0x22d3ee,
    lootTable: [
      { itemId: 'voidfire_archstaff', chance: 0.24 },
      { itemId: 'yggdrasil_staff', chance: 0.24 },
      { itemId: 'starlight_crossbow', chance: 0.24 },
      { itemId: 'astral_sovereign_mantle', chance: 0.34 },
      { itemId: 'elderfang_mantle', chance: 0.34 },
      { itemId: 'greater_mana_potion', chance: 0.7 },
    ],
  },

  // =========================================================================
  // PORT SOLIS & COASTAL EXPANSION MONSTERS + KRAKEN BOSS
  // =========================================================================
  sand_crab: {
    id: 'sand_crab',
    name: 'Coral Pinchcrab',
    level: 5,
    zone: 'solis_shores',
    maxHp: 175,
    xpReward: 105,
    goldMin: 16,
    goldMax: 34,
    attackMin: 12,
    attackMax: 21,
    attackRange: 2.4,
    attackIntervalMs: 1650,
    moveSpeed: 3.9,
    aggroRadius: 10,
    leashRadius: 22,
    respawnMs: 10000,
    scale: 0.95,
    primaryColor: 0xea580c,
    secondaryColor: 0xfdba74,
    accentColor: 0xfef08a,
    lootTable: [
      { itemId: 'pearl_shard', chance: 0.42 },
      { itemId: 'fish', chance: 0.35 },
      { itemId: 'cooked_fish', chance: 0.16 },
      { itemId: 'plum', chance: 0.2 },
      { itemId: 'hunting_spear', chance: 0.14 },
      { itemId: 'scholar_hat', chance: 0.12 },
      { itemId: 'ranger_hood', chance: 0.12 },
      { itemId: 'health_potion', chance: 0.25 },
    ],
  },
  reef_stalker: {
    id: 'reef_stalker',
    name: 'Reef Spine-Stalker',
    level: 8,
    zone: 'solis_shores',
    inflictsCondition: 'poison',
    maxHp: 295,
    xpReward: 185,
    goldMin: 26,
    goldMax: 58,
    attackMin: 19,
    attackMax: 33,
    attackRange: 2.8,
    attackIntervalMs: 1600,
    moveSpeed: 4.3,
    aggroRadius: 11,
    leashRadius: 24,
    respawnMs: 11000,
    scale: 1.08,
    primaryColor: 0x0f766e,
    secondaryColor: 0x134e4a,
    accentColor: 0x5eead4,
    lootTable: [
      { itemId: 'pearl_shard', chance: 0.52 },
      { itemId: 'fish', chance: 0.42 },
      { itemId: 'plum', chance: 0.18 },
      { itemId: 'antler_circlet', chance: 0.14 },
      { itemId: 'mossweave_robe', chance: 0.14 },
      { itemId: 'apprentice_robe', chance: 0.14 },
      { itemId: 'piercing_arrows', chance: 0.25 },
      { itemId: 'mana_potion', chance: 0.3 },
    ],
  },
  corsair_deckhand: {
    id: 'corsair_deckhand',
    name: 'Blacktide Corsair',
    level: 12,
    zone: 'solis_cove',
    maxHp: 520,
    xpReward: 365,
    goldMin: 48,
    goldMax: 105,
    attackMin: 29,
    attackMax: 49,
    attackRange: 3.0,
    attackIntervalMs: 1550,
    moveSpeed: 4.2,
    aggroRadius: 12,
    leashRadius: 26,
    respawnMs: 13000,
    scale: 1.08,
    primaryColor: 0x1e293b,
    secondaryColor: 0x991b1b,
    accentColor: 0xfbbf24,
    lootTable: [
      { itemId: 'corsair_insignia', chance: 0.45 },
      { itemId: 'brown_bread', chance: 0.28 },
      { itemId: 'cooked_fish', chance: 0.24 },
      { itemId: 'corsair_cutlass', chance: 0.14 },
      { itemId: 'royal_throwing_knives', chance: 0.16 },
      { itemId: 'ranger_scale_hauberk', chance: 0.12 },
      { itemId: 'silver_bolts', chance: 0.28 },
      { itemId: 'health_potion', chance: 0.35 },
    ],
  },
  corsair_marauder: {
    id: 'corsair_marauder',
    name: 'Corsair Gunner & Captain',
    level: 16,
    zone: 'solis_cove',
    inflictsCondition: 'burning',
    maxHp: 860,
    xpReward: 680,
    goldMin: 90,
    goldMax: 190,
    attackMin: 42,
    attackMax: 68,
    attackRange: 5.5,
    attackIntervalMs: 1600,
    moveSpeed: 4.2,
    aggroRadius: 13,
    leashRadius: 28,
    respawnMs: 16000,
    scale: 1.24,
    primaryColor: 0x0f172a,
    secondaryColor: 0xb45309,
    accentColor: 0xfef08a,
    lootTable: [
      { itemId: 'corsair_insignia', chance: 0.72 },
      { itemId: 'corsair_cutlass', chance: 0.2 },
      { itemId: 'enchanted_shuriken', chance: 0.15 },
      { itemId: 'arbalest_of_dawn', chance: 0.12 },
      { itemId: 'pyromancer_robe', chance: 0.14 },
      { itemId: 'greater_health_potion', chance: 0.3 },
    ],
  },
  siren_tidecaller: {
    id: 'siren_tidecaller',
    name: 'Siren Tidecaller',
    level: 17,
    zone: 'solis_cove',
    inflictsCondition: 'slow',
    maxHp: 780,
    xpReward: 650,
    goldMin: 85,
    goldMax: 175,
    attackMin: 39,
    attackMax: 64,
    attackRange: 5.8,
    attackIntervalMs: 1550,
    moveSpeed: 4.3,
    aggroRadius: 13,
    leashRadius: 28,
    respawnMs: 15000,
    scale: 1.15,
    primaryColor: 0x0e7490,
    secondaryColor: 0x312e81,
    accentColor: 0x67e8f9,
    lootTable: [
      { itemId: 'pearl_shard', chance: 0.8 },
      { itemId: 'arcane_diadem', chance: 0.16 },
      { itemId: 'moonleaf_hood', chance: 0.16 },
      { itemId: 'verdant_rod', chance: 0.15 },
      { itemId: 'astral_staff', chance: 0.15 },
      { itemId: 'greater_mana_potion', chance: 0.35 },
    ],
  },
  brine_golem: {
    id: 'brine_golem',
    name: 'Coral Brine Colossus',
    level: 20,
    zone: 'solis_abyss',
    inflictsCondition: 'slow',
    maxHp: 1320,
    xpReward: 1100,
    goldMin: 145,
    goldMax: 295,
    attackMin: 54,
    attackMax: 86,
    attackRange: 3.6,
    attackIntervalMs: 1850,
    moveSpeed: 3.5,
    aggroRadius: 14,
    leashRadius: 28,
    respawnMs: 20000,
    scale: 1.58,
    primaryColor: 0x0369a1,
    secondaryColor: 0x164e63,
    accentColor: 0x22d3ee,
    lootTable: [
      { itemId: 'pearl_shard', chance: 0.9 },
      { itemId: 'aegis_tower_shield', chance: 0.14 },
      { itemId: 'sovereign_helm', chance: 0.15 },
      { itemId: 'sovereign_greaves', chance: 0.15 },
      { itemId: 'sunfire_arrows', chance: 0.35 },
      { itemId: 'adamant_bolts', chance: 0.35 },
    ],
  },
  abyssal_mermidon: {
    id: 'abyssal_mermidon',
    name: 'Abyssal Tideguard',
    level: 23,
    zone: 'solis_abyss',
    inflictsCondition: 'slow',
    maxHp: 1650,
    xpReward: 1550,
    goldMin: 190,
    goldMax: 380,
    attackMin: 64,
    attackMax: 98,
    attackRange: 4.6,
    attackIntervalMs: 1650,
    moveSpeed: 4.3,
    aggroRadius: 14,
    leashRadius: 30,
    respawnMs: 24000,
    scale: 1.52,
    primaryColor: 0x155e75,
    secondaryColor: 0x083344,
    accentColor: 0x67e8f9,
    lootTable: [
      { itemId: 'windforce_longbow', chance: 0.18 },
      { itemId: 'celestial_hunter_mail', chance: 0.16 },
      { itemId: 'sovereign_sabatons', chance: 0.16 },
      { itemId: 'chronoweaver_wand', chance: 0.18 },
      { itemId: 'frostbloom_staff', chance: 0.18 },
      { itemId: 'greater_health_potion', chance: 0.45 },
    ],
  },
  reef_hydra: {
    id: 'reef_hydra',
    name: 'Tidal Reef Hydra',
    level: 25,
    zone: 'solis_abyss',
    inflictsCondition: 'poison',
    maxHp: 2100,
    xpReward: 2050,
    goldMin: 250,
    goldMax: 490,
    attackMin: 72,
    attackMax: 108,
    attackRange: 5.4,
    attackIntervalMs: 1650,
    moveSpeed: 4.1,
    aggroRadius: 15,
    leashRadius: 30,
    respawnMs: 28000,
    scale: 1.82,
    primaryColor: 0x0d9488,
    secondaryColor: 0x134e4a,
    accentColor: 0x99f6e4,
    lootTable: [
      { itemId: 'hydra_scale', chance: 0.85 },
      { itemId: 'elderfang_mantle', chance: 0.2 },
      { itemId: 'astral_sovereign_mantle', chance: 0.2 },
      { itemId: 'sovereign_plate', chance: 0.18 },
      { itemId: 'greater_mana_potion', chance: 0.5 },
    ],
  },
  charybdis_kraken: {
    id: 'charybdis_kraken',
    name: 'Charybdis the Kraken',
    level: 34,
    zone: 'solis_abyss',
    isBoss: true,
    inflictsCondition: 'slow',
    maxHp: 5200,
    xpReward: 6200,
    goldMin: 750,
    goldMax: 1400,
    attackMin: 102,
    attackMax: 156,
    attackRange: 6.6,
    attackIntervalMs: 1650,
    moveSpeed: 4.2,
    aggroRadius: 17,
    leashRadius: 34,
    respawnMs: 85000,
    scale: 2.55,
    primaryColor: 0x0c4a6e,
    secondaryColor: 0x1e1b4b,
    accentColor: 0x38bdf8,
    lootTable: [
      { itemId: 'kraken_tentacle', chance: 1.0 },
      { itemId: 'kraken_greatsword', chance: 0.34 },
      { itemId: 'sovereign_warbow', chance: 0.34 },
      { itemId: 'voidfire_archstaff', chance: 0.34 },
      { itemId: 'yggdrasil_staff', chance: 0.34 },
      { itemId: 'starlight_crossbow', chance: 0.28 },
      { itemId: 'dragonhide_backpack', chance: 0.4 },
      { itemId: 'greater_health_potion', chance: 0.9 },
      { itemId: 'greater_mana_potion', chance: 0.9 },
    ],
  },

  // =========================================================================
  // DARKWOOD FOREST LV 50+ MONSTERS & WARLORD VORAK (Zone: darkwood_forest)
  // =========================================================================
  shadow_wolf: {
    id: 'shadow_wolf',
    name: 'Dread Shadow Wolf',
    level: 50,
    zone: 'darkwood_forest',
    inflictsCondition: 'slow',
    maxHp: 3800,
    xpReward: 4200,
    goldMin: 380,
    goldMax: 720,
    attackMin: 108,
    attackMax: 158,
    attackRange: 3.1,
    attackIntervalMs: 1450,
    moveSpeed: 5.1,
    aggroRadius: 15,
    leashRadius: 32,
    respawnMs: 22000,
    scale: 1.38,
    primaryColor: 0x18181b,
    secondaryColor: 0x312e81,
    accentColor: 0xa855f7,
    lootTable: [
      { itemId: 'shadow_wolf_pelt', chance: 0.78 },
      { itemId: 'ham', chance: 0.42 },
      { itemId: 'dragon_ham', chance: 0.3 },
      { itemId: 'shadowfang_bow', chance: 0.08 },
      { itemId: 'darkwood_warden_mantle', chance: 0.09 },
      { itemId: 'greater_health_potion', chance: 0.45 },
      { itemId: 'greater_mana_potion', chance: 0.45 },
    ],
  },
  undead_knight: {
    id: 'undead_knight',
    name: 'Oathbreaker Death Knight',
    level: 53,
    zone: 'darkwood_forest',
    inflictsCondition: 'slow',
    maxHp: 5100,
    xpReward: 5800,
    goldMin: 520,
    goldMax: 980,
    attackMin: 124,
    attackMax: 184,
    attackRange: 3.5,
    attackIntervalMs: 1650,
    moveSpeed: 4.1,
    aggroRadius: 15,
    leashRadius: 32,
    respawnMs: 26000,
    scale: 1.52,
    primaryColor: 0x1f2937,
    secondaryColor: 0x7f1d1d,
    accentColor: 0x38bdf8,
    lootTable: [
      { itemId: 'ancient_bone', chance: 0.75 },
      { itemId: 'aethersteel_greatsword', chance: 0.08 },
      { itemId: 'aethersteel_greataxe', chance: 0.08 },
      { itemId: 'aethersteel_warmaul', chance: 0.08 },
      { itemId: 'aetherforged_plate', chance: 0.1 },
      { itemId: 'aether_crown', chance: 0.1 },
      { itemId: 'bulwark_of_aetherport', chance: 0.07 },
      { itemId: 'greater_health_potion', chance: 0.55 },
    ],
  },
  aether_orc_warlord: {
    id: 'aether_orc_warlord',
    name: 'Warlord Vorak Ironcrown',
    level: 56,
    zone: 'darkwood_forest',
    isBoss: true,
    inflictsCondition: 'burning',
    maxHp: 9400,
    xpReward: 11500,
    goldMin: 1200,
    goldMax: 2300,
    attackMin: 152,
    attackMax: 228,
    attackRange: 4.2,
    attackIntervalMs: 1650,
    moveSpeed: 4.3,
    aggroRadius: 17,
    leashRadius: 36,
    respawnMs: 75000,
    scale: 2.05,
    primaryColor: 0x243b24,
    secondaryColor: 0x7f1d1d,
    accentColor: 0xf59e0b,
    lootTable: [
      { itemId: 'ironcrown_seal', chance: 1.0 },
      { itemId: 'aethersteel_greatsword', chance: 0.3 },
      { itemId: 'aethersteel_greataxe', chance: 0.3 },
      { itemId: 'aethersteel_warmaul', chance: 0.3 },
      { itemId: 'shadowfang_bow', chance: 0.28 },
      { itemId: 'voidcrest_staff', chance: 0.3 },
      { itemId: 'aetherforged_plate', chance: 0.32 },
      { itemId: 'darkwood_warden_mantle', chance: 0.32 },
      { itemId: 'aether_crown', chance: 0.34 },
      { itemId: 'bulwark_of_aetherport', chance: 0.28 },
      { itemId: 'greater_health_potion', chance: 0.9 },
      { itemId: 'greater_mana_potion', chance: 0.9 },
    ],
  },

  // Stage 1: Great North Desert Pack-Chasing Scout Monsters (Lv.50+)
  desert_scarab: {
    id: 'desert_scarab',
    name: 'Sunlit Scarab',
    level: 50,
    zone: 'north_desert',
    maxHp: 640,
    xpReward: 780,
    goldMin: 220,
    goldMax: 385,
    attackMin: 56,
    attackMax: 92,
    attackRange: 2.3,
    attackIntervalMs: 1750,
    moveSpeed: 4.5,
    aggroRadius: 11,
    packAggroRadius: 14,
    leashRadius: 28,
    respawnMs: 18000,
    scale: 1.15,
    primaryColor: 0x9a6b2f,
    secondaryColor: 0x1e3a5f,
    accentColor: 0xfbbf24,
    lootTable: [
      { itemId: 'greater_health_potion', chance: 0.36 },
      { itemId: 'brown_bread', chance: 0.34 },
      { itemId: 'ancient_bone', chance: 0.22 },
      { itemId: 'scarab_gem', chance: 0.1 },
      { itemId: 'knight_shield', chance: 0.05 },
      { itemId: 'ring_of_healing', chance: 0.03 },
      { itemId: 'scarab_carapace_plate', chance: 0.02 },
    ],
  },
  sand_scorpion: {
    id: 'sand_scorpion',
    name: 'Dune Scorpion',
    level: 53,
    zone: 'north_desert',
    inflictsCondition: 'poison',
    maxHp: 780,
    xpReward: 940,
    goldMin: 270,
    goldMax: 475,
    attackMin: 68,
    attackMax: 112,
    attackRange: 2.5,
    attackIntervalMs: 1650,
    moveSpeed: 4.7,
    aggroRadius: 12,
    packAggroRadius: 15,
    leashRadius: 30,
    respawnMs: 20000,
    scale: 1.3,
    primaryColor: 0xb45309,
    secondaryColor: 0x451a03,
    accentColor: 0x84cc16,
    lootTable: [
      { itemId: 'venom_sac', chance: 0.48 },
      { itemId: 'greater_health_potion', chance: 0.36 },
      { itemId: 'greater_mana_potion', chance: 0.3 },
      { itemId: 'scarab_gem', chance: 0.09 },
      { itemId: 'dragon_shield', chance: 0.05 },
      { itemId: 'brood_venom_ring', chance: 0.03 },
      { itemId: 'knight_legs', chance: 0.03 },
    ],
  },
  dune_nomad: {
    id: 'dune_nomad',
    name: 'Desert Raider',
    level: 56,
    zone: 'north_desert',
    maxHp: 960,
    xpReward: 1180,
    goldMin: 330,
    goldMax: 590,
    attackMin: 78,
    attackMax: 128,
    attackRange: 2.6,
    attackIntervalMs: 1600,
    moveSpeed: 4.9,
    aggroRadius: 13,
    packAggroRadius: 16,
    leashRadius: 32,
    respawnMs: 22000,
    scale: 1.25,
    primaryColor: 0x92400e,
    secondaryColor: 0x7c2d12,
    accentColor: 0xf59e0b,
    lootTable: [
      { itemId: 'ham', chance: 0.4 },
      { itemId: 'dragon_ham', chance: 0.2 },
      { itemId: 'greater_health_potion', chance: 0.38 },
      { itemId: 'greater_mana_potion', chance: 0.34 },
      { itemId: 'ancient_bone', chance: 0.2 },
      { itemId: 'fire_axe', chance: 0.05 },
      { itemId: 'knight_armor', chance: 0.05 },
      { itemId: 'khopesh_of_the_sun', chance: 0.03 },
    ],
  },

  // Stage 4: Strongest Lv.58–100+ North Desert / Egypt / Pyramid Monsters, Elites & Pharaoh Boss
  desert_jackal: {
    id: 'desert_jackal',
    name: 'Dune Jackal',
    level: 58,
    zone: 'north_desert',
    maxHp: 1120,
    xpReward: 1360,
    goldMin: 365,
    goldMax: 645,
    attackMin: 86,
    attackMax: 138,
    attackRange: 2.4,
    attackIntervalMs: 1450,
    moveSpeed: 5.5,
    aggroRadius: 13,
    packAggroRadius: 16,
    leashRadius: 32,
    respawnMs: 19000,
    scale: 1.22,
    primaryColor: 0x3b2f2f,
    secondaryColor: 0x9a6b2f,
    accentColor: 0xf59e0b,
    lootTable: [
      { itemId: 'meat', chance: 0.5 },
      { itemId: 'greater_health_potion', chance: 0.36 },
      { itemId: 'supreme_health_potion', chance: 0.18 },
      { itemId: 'scarab_gem', chance: 0.1 },
      { itemId: 'boots_of_haste', chance: 0.04 },
      { itemId: 'power_ring', chance: 0.04 },
      { itemId: 'ankh_amulet', chance: 0.03 },
    ],
  },
  mummy_stalker: {
    id: 'mummy_stalker',
    name: 'Crypt Mummy',
    level: 62,
    zone: 'north_desert',
    inflictsCondition: 'poison',
    maxHp: 1480,
    xpReward: 1750,
    goldMin: 425,
    goldMax: 755,
    attackMin: 102,
    attackMax: 162,
    attackRange: 2.5,
    attackIntervalMs: 1650,
    moveSpeed: 4.4,
    aggroRadius: 12,
    packAggroRadius: 15,
    leashRadius: 30,
    respawnMs: 22000,
    scale: 1.3,
    primaryColor: 0xc2b280,
    secondaryColor: 0x4b3f2b,
    accentColor: 0x22c55e,
    lootTable: [
      { itemId: 'mummy_linen', chance: 0.52 },
      { itemId: 'greater_mana_potion', chance: 0.36 },
      { itemId: 'supreme_health_potion', chance: 0.24 },
      { itemId: 'scarab_gem', chance: 0.1 },
      { itemId: 'ankh_amulet', chance: 0.05 },
      { itemId: 'ring_of_the_nile', chance: 0.03 },
      { itemId: 'blue_robe', chance: 0.04 },
    ],
  },
  anubis_guard: {
    id: 'anubis_guard',
    name: 'Anubis Sentinel',
    level: 68,
    zone: 'north_desert',
    maxHp: 2150,
    xpReward: 2450,
    goldMin: 530,
    goldMax: 950,
    attackMin: 128,
    attackMax: 198,
    attackRange: 2.8,
    attackIntervalMs: 1550,
    moveSpeed: 4.9,
    aggroRadius: 13,
    packAggroRadius: 16,
    leashRadius: 32,
    respawnMs: 25000,
    scale: 1.48,
    primaryColor: 0x1e293b,
    secondaryColor: 0xd97706,
    accentColor: 0x38bdf8,
    lootTable: [
      { itemId: 'supreme_health_potion', chance: 0.34 },
      { itemId: 'supreme_mana_potion', chance: 0.28 },
      { itemId: 'scarab_gem', chance: 0.12 },
      { itemId: 'canopic_urn', chance: 0.1 },
      { itemId: 'khopesh_of_the_sun', chance: 0.06 },
      { itemId: 'scarab_carapace_plate', chance: 0.05 },
      { itemId: 'sunshield_aegis', chance: 0.008 },
      { itemId: 'anubis_waraxe', chance: 0.007 },
    ],
  },
  sand_wraith: {
    id: 'sand_wraith',
    name: 'Sandstorm Wraith',
    level: 72,
    zone: 'north_desert',
    inflictsCondition: 'slow',
    maxHp: 2480,
    xpReward: 2900,
    goldMin: 590,
    goldMax: 1060,
    attackMin: 142,
    attackMax: 218,
    attackRange: 5.2,
    attackIntervalMs: 1600,
    moveSpeed: 5.1,
    aggroRadius: 14,
    packAggroRadius: 15,
    leashRadius: 34,
    respawnMs: 26000,
    scale: 1.42,
    primaryColor: 0x78350f,
    secondaryColor: 0xfde68a,
    accentColor: 0xf59e0b,
    lootTable: [
      { itemId: 'mummy_linen', chance: 0.44 },
      { itemId: 'spectral_shroud', chance: 0.18 },
      { itemId: 'supreme_mana_potion', chance: 0.36 },
      { itemId: 'supreme_health_potion', chance: 0.3 },
      { itemId: 'ring_of_the_nile', chance: 0.05 },
      { itemId: 'ankh_amulet', chance: 0.06 },
      { itemId: 'astral_boots', chance: 0.03 },
    ],
  },
  sun_priestess: {
    id: 'sun_priestess',
    name: 'Solar Priestess',
    level: 75,
    zone: 'north_desert',
    inflictsCondition: 'burning',
    maxHp: 2650,
    xpReward: 3300,
    goldMin: 640,
    goldMax: 1140,
    attackMin: 155,
    attackMax: 238,
    attackRange: 6.2,
    attackIntervalMs: 1580,
    moveSpeed: 4.8,
    aggroRadius: 14,
    packAggroRadius: 16,
    leashRadius: 34,
    respawnMs: 28000,
    scale: 1.38,
    primaryColor: 0xfef3c7,
    secondaryColor: 0xd97706,
    accentColor: 0xf97316,
    lootTable: [
      { itemId: 'supreme_mana_potion', chance: 0.4 },
      { itemId: 'supreme_health_potion', chance: 0.32 },
      { itemId: 'canopic_urn', chance: 0.12 },
      { itemId: 'ring_of_the_nile', chance: 0.06 },
      { itemId: 'ankh_amulet', chance: 0.06 },
      { itemId: 'astral_sovereign_mantle', chance: 0.03 },
      { itemId: 'nile_archstaff', chance: 0.008 },
    ],
  },
  obsidian_scarab_elite: {
    id: 'obsidian_scarab_elite',
    name: 'Obsidian Scarab (Elite)',
    level: 80,
    zone: 'north_desert',
    inflictsCondition: 'poison',
    maxHp: 3900,
    xpReward: 4600,
    goldMin: 820,
    goldMax: 1480,
    attackMin: 178,
    attackMax: 272,
    attackRange: 2.9,
    attackIntervalMs: 1480,
    moveSpeed: 5.0,
    aggroRadius: 14,
    packAggroRadius: 17,
    leashRadius: 34,
    respawnMs: 42000,
    scale: 1.68,
    primaryColor: 0x0f172a,
    secondaryColor: 0x1d4ed8,
    accentColor: 0xfbbf24,
    lootTable: [
      { itemId: 'supreme_health_potion', chance: 0.52 },
      { itemId: 'supreme_mana_potion', chance: 0.46 },
      { itemId: 'dragon_ham', chance: 0.38 },
      { itemId: 'piercing_arrows', chance: 0.36 },
      { itemId: 'scarab_gem', chance: 0.05 },
      { itemId: 'scarab_carapace_plate', chance: 0.05 },
      { itemId: 'khopesh_of_the_sun', chance: 0.05 },
      { itemId: 'boots_of_haste', chance: 0.05 },
      { itemId: 'knight_armor', chance: 0.05 },
      { itemId: 'sunshield_aegis', chance: 0.009 },
      { itemId: 'pharaoh_signet', chance: 0.008 },
    ],
  },
  royal_mummy_elite: {
    id: 'royal_mummy_elite',
    name: 'Royal Mummy (Elite)',
    level: 85,
    zone: 'north_desert',
    inflictsCondition: 'poison',
    maxHp: 4600,
    xpReward: 5600,
    goldMin: 920,
    goldMax: 1660,
    attackMin: 196,
    attackMax: 298,
    attackRange: 3.1,
    attackIntervalMs: 1520,
    moveSpeed: 4.8,
    aggroRadius: 14,
    packAggroRadius: 16,
    leashRadius: 35,
    respawnMs: 48000,
    scale: 1.72,
    primaryColor: 0xe5d3a1,
    secondaryColor: 0x1e3a8a,
    accentColor: 0xf59e0b,
    lootTable: [
      { itemId: 'mummy_linen', chance: 0.58 },
      { itemId: 'supreme_health_potion', chance: 0.54 },
      { itemId: 'supreme_mana_potion', chance: 0.5 },
      { itemId: 'dragon_ham', chance: 0.42 },
      { itemId: 'canopic_urn', chance: 0.05 },
      { itemId: 'ankh_amulet', chance: 0.05 },
      { itemId: 'ring_of_the_nile', chance: 0.05 },
      { itemId: 'scarab_carapace_plate', chance: 0.05 },
      { itemId: 'blue_robe', chance: 0.14 },
      { itemId: 'anubis_waraxe', chance: 0.009 },
      { itemId: 'ra_judgment_maul', chance: 0.009 },
      { itemId: 'pharaoh_signet', chance: 0.008 },
    ],
  },
  sphinx_guardian_elite: {
    id: 'sphinx_guardian_elite',
    name: 'Sphinx Guardian (Elite)',
    level: 92,
    zone: 'north_desert',
    maxHp: 6400,
    xpReward: 7800,
    goldMin: 1150,
    goldMax: 2050,
    attackMin: 224,
    attackMax: 342,
    attackRange: 4.2,
    attackIntervalMs: 1580,
    moveSpeed: 5.2,
    aggroRadius: 15,
    packAggroRadius: 16,
    leashRadius: 38,
    respawnMs: 58000,
    scale: 2.05,
    primaryColor: 0xd2ac69,
    secondaryColor: 0x1d4ed8,
    accentColor: 0xfbbf24,
    lootTable: [
      { itemId: 'supreme_health_potion', chance: 0.6 },
      { itemId: 'supreme_mana_potion', chance: 0.56 },
      { itemId: 'dragon_ham', chance: 0.48 },
      { itemId: 'scarab_gem', chance: 0.05 },
      { itemId: 'canopic_urn', chance: 0.05 },
      { itemId: 'khopesh_of_the_sun', chance: 0.05 },
      { itemId: 'scarab_carapace_plate', chance: 0.05 },
      { itemId: 'ankh_amulet', chance: 0.05 },
      { itemId: 'ring_of_the_nile', chance: 0.05 },
      { itemId: 'horus_recurve_bow', chance: 0.009 },
      { itemId: 'sunshield_aegis', chance: 0.009 },
      { itemId: 'anubis_waraxe', chance: 0.009 },
      { itemId: 'pharaoh_signet', chance: 0.009 },
      { itemId: 'pharaoh_crown', chance: 0.0085 },
    ],
  },
  pharaoh_akhenor: {
    id: 'pharaoh_akhenor',
    name: 'Pharaoh Akhenor',
    level: 100,
    zone: 'north_desert',
    isBoss: true,
    inflictsCondition: 'burning',
    maxHp: 14500,
    xpReward: 22000,
    goldMin: 3400,
    goldMax: 6200,
    attackMin: 268,
    attackMax: 410,
    attackRange: 5.8,
    attackIntervalMs: 1450,
    moveSpeed: 5.3,
    aggroRadius: 18,
    packAggroRadius: 20,
    leashRadius: 42,
    respawnMs: 120000,
    scale: 2.35,
    primaryColor: 0xf59e0b,
    secondaryColor: 0x1e3a8a,
    accentColor: 0xfef08a,
    lootTable: [
      { itemId: 'supreme_health_potion', chance: 0.72 },
      { itemId: 'supreme_mana_potion', chance: 0.68 },
      { itemId: 'dragon_ham', chance: 0.7 },
      { itemId: 'piercing_arrows', chance: 0.55 },
      { itemId: 'canopic_urn', chance: 0.05 },
      { itemId: 'scarab_gem', chance: 0.05 },
      { itemId: 'scarab_carapace_plate', chance: 0.05 },
      { itemId: 'khopesh_of_the_sun', chance: 0.05 },
      { itemId: 'ankh_amulet', chance: 0.05 },
      { itemId: 'ring_of_the_nile', chance: 0.05 },
      { itemId: 'astral_sovereign_mantle', chance: 0.05 },
      { itemId: 'pharaoh_ankh_relic', chance: 0.0095 },
      { itemId: 'pharaoh_signet', chance: 0.0095 },
      { itemId: 'pharaoh_crown', chance: 0.0095 },
      { itemId: 'sunshield_aegis', chance: 0.0095 },
      { itemId: 'anubis_waraxe', chance: 0.009 },
      { itemId: 'ra_judgment_maul', chance: 0.009 },
      { itemId: 'horus_recurve_bow', chance: 0.009 },
      { itemId: 'nile_archstaff', chance: 0.009 },
      { itemId: 'osiris_reaper_blade', chance: 0.009 },
    ],
  },

  // Part 3: Road to Egypt Monsters (Lv.45–60 + Halfway Mini-Boss)
  sunback_hyena: {
    id: 'sunback_hyena',
    name: 'Sunback Hyena',
    level: 45,
    zone: 'north_desert',
    maxHp: 480,
    xpReward: 560,
    goldMin: 155,
    goldMax: 275,
    attackMin: 44,
    attackMax: 74,
    attackRange: 2.3,
    attackIntervalMs: 1550,
    moveSpeed: 5.3,
    aggroRadius: 12,
    packAggroRadius: 14,
    leashRadius: 28,
    respawnMs: 16000,
    scale: 1.08,
    primaryColor: 0xa16207,
    secondaryColor: 0x422006,
    accentColor: 0xfbbf24,
    lootTable: [
      { itemId: 'meat', chance: 0.48 },
      { itemId: 'greater_health_potion', chance: 0.3 },
      { itemId: 'ancient_bone', chance: 0.22 },
      { itemId: 'power_ring', chance: 0.04 },
      { itemId: 'boots_of_haste', chance: 0.02 },
    ],
  },
  dustshell_scarab: {
    id: 'dustshell_scarab',
    name: 'Dustshell Scarab',
    level: 47,
    zone: 'north_desert',
    maxHp: 540,
    xpReward: 640,
    goldMin: 175,
    goldMax: 305,
    attackMin: 48,
    attackMax: 80,
    attackRange: 2.3,
    attackIntervalMs: 1700,
    moveSpeed: 4.4,
    aggroRadius: 11,
    packAggroRadius: 14,
    leashRadius: 28,
    respawnMs: 18000,
    scale: 1.12,
    primaryColor: 0xb45309,
    secondaryColor: 0x78350f,
    accentColor: 0xfde68a,
    lootTable: [
      { itemId: 'brown_bread', chance: 0.32 },
      { itemId: 'greater_health_potion', chance: 0.34 },
      { itemId: 'ancient_bone', chance: 0.2 },
      { itemId: 'scarab_gem', chance: 0.1 },
      { itemId: 'knight_shield', chance: 0.04 },
      { itemId: 'dragon_shield', chance: 0.02 },
    ],
  },
  sandviper_stalker: {
    id: 'sandviper_stalker',
    name: 'Sandviper Stalker',
    level: 49,
    zone: 'north_desert',
    inflictsCondition: 'poison',
    maxHp: 610,
    xpReward: 730,
    goldMin: 210,
    goldMax: 365,
    attackMin: 54,
    attackMax: 90,
    attackRange: 2.4,
    attackIntervalMs: 1580,
    moveSpeed: 4.9,
    aggroRadius: 12,
    packAggroRadius: 14,
    leashRadius: 28,
    respawnMs: 18000,
    scale: 1.18,
    primaryColor: 0xd97706,
    secondaryColor: 0x365314,
    accentColor: 0x84cc16,
    lootTable: [
      { itemId: 'venom_sac', chance: 0.48 },
      { itemId: 'ham', chance: 0.26 },
      { itemId: 'greater_health_potion', chance: 0.34 },
      { itemId: 'greater_mana_potion', chance: 0.28 },
      { itemId: 'venomfang_dagger', chance: 0.05 },
      { itemId: 'brood_venom_ring', chance: 0.03 },
    ],
  },
  canyon_brigand: {
    id: 'canyon_brigand',
    name: 'Canyon Brigand',
    level: 52,
    zone: 'north_desert',
    maxHp: 740,
    xpReward: 890,
    goldMin: 260,
    goldMax: 460,
    attackMin: 64,
    attackMax: 106,
    attackRange: 2.6,
    attackIntervalMs: 1620,
    moveSpeed: 4.8,
    aggroRadius: 13,
    packAggroRadius: 15,
    leashRadius: 30,
    respawnMs: 20000,
    scale: 1.2,
    primaryColor: 0x7c2d12,
    secondaryColor: 0x292524,
    accentColor: 0xf59e0b,
    lootTable: [
      { itemId: 'ham', chance: 0.38 },
      { itemId: 'greater_health_potion', chance: 0.36 },
      { itemId: 'greater_mana_potion', chance: 0.32 },
      { itemId: 'ancient_bone', chance: 0.18 },
      { itemId: 'knight_sword', chance: 0.05 },
      { itemId: 'fire_axe', chance: 0.03 },
      { itemId: 'ring_of_healing', chance: 0.04 },
    ],
  },
  sunfire_vulture: {
    id: 'sunfire_vulture',
    name: 'Sunfire Vulture',
    level: 54,
    zone: 'north_desert',
    maxHp: 820,
    xpReward: 1020,
    goldMin: 295,
    goldMax: 520,
    attackMin: 70,
    attackMax: 118,
    attackRange: 3.1,
    attackIntervalMs: 1520,
    moveSpeed: 5.4,
    aggroRadius: 13,
    packAggroRadius: 15,
    leashRadius: 32,
    respawnMs: 20000,
    scale: 1.26,
    primaryColor: 0x451a03,
    secondaryColor: 0xb91c1c,
    accentColor: 0xfbbf24,
    lootTable: [
      { itemId: 'meat', chance: 0.44 },
      { itemId: 'greater_health_potion', chance: 0.34 },
      { itemId: 'greater_mana_potion', chance: 0.3 },
      { itemId: 'sunfire_arrows', chance: 0.22 },
      { itemId: 'scarab_gem', chance: 0.08 },
      { itemId: 'steel_boots', chance: 0.05 },
      { itemId: 'platinum_amulet', chance: 0.03 },
    ],
  },
  mirage_nomad_marauder: {
    id: 'mirage_nomad_marauder',
    name: 'Mirage Nomad Marauder',
    level: 57,
    zone: 'north_desert',
    maxHp: 1040,
    xpReward: 1260,
    goldMin: 350,
    goldMax: 620,
    attackMin: 82,
    attackMax: 134,
    attackRange: 2.6,
    attackIntervalMs: 1550,
    moveSpeed: 5.1,
    aggroRadius: 13,
    packAggroRadius: 16,
    leashRadius: 32,
    respawnMs: 22000,
    scale: 1.28,
    primaryColor: 0x991b1b,
    secondaryColor: 0x78350f,
    accentColor: 0xfde68a,
    lootTable: [
      { itemId: 'ham', chance: 0.38 },
      { itemId: 'dragon_ham', chance: 0.22 },
      { itemId: 'greater_health_potion', chance: 0.36 },
      { itemId: 'greater_mana_potion', chance: 0.32 },
      { itemId: 'supreme_health_potion', chance: 0.16 },
      { itemId: 'sunfire_arrows', chance: 0.24 },
      { itemId: 'scarab_gem', chance: 0.08 },
      { itemId: 'composite_hornbow', chance: 0.06 },
      { itemId: 'boots_of_haste', chance: 0.03 },
    ],
  },
  scorpion_carapace_ravager: {
    id: 'scorpion_carapace_ravager',
    name: 'Scorpion Carapace Ravager',
    level: 60,
    zone: 'north_desert',
    inflictsCondition: 'poison',
    maxHp: 1320,
    xpReward: 1580,
    goldMin: 395,
    goldMax: 700,
    attackMin: 96,
    attackMax: 152,
    attackRange: 2.7,
    attackIntervalMs: 1620,
    moveSpeed: 4.8,
    aggroRadius: 13,
    packAggroRadius: 15,
    leashRadius: 32,
    respawnMs: 24000,
    scale: 1.44,
    primaryColor: 0x7c2d12,
    secondaryColor: 0x1c1917,
    accentColor: 0x84cc16,
    lootTable: [
      { itemId: 'venom_sac', chance: 0.5 },
      { itemId: 'greater_health_potion', chance: 0.34 },
      { itemId: 'supreme_health_potion', chance: 0.24 },
      { itemId: 'supreme_mana_potion', chance: 0.2 },
      { itemId: 'scarab_gem', chance: 0.1 },
      { itemId: 'scarab_carapace_plate', chance: 0.05 },
      { itemId: 'brood_venom_ring', chance: 0.04 },
      { itemId: 'steel_boots', chance: 0.04 },
    ],
  },
  khepri_tar_crusher: {
    id: 'khepri_tar_crusher',
    name: 'Khepri-Tar, Caravan Crusher',
    level: 58,
    zone: 'north_desert',
    isBoss: true,
    maxHp: 2850,
    xpReward: 3400,
    goldMin: 950,
    goldMax: 1750,
    attackMin: 118,
    attackMax: 182,
    attackRange: 3.1,
    attackIntervalMs: 1580,
    moveSpeed: 4.9,
    aggroRadius: 14,
    packAggroRadius: 16,
    leashRadius: 34,
    respawnMs: 45000,
    scale: 1.78,
    primaryColor: 0x1e293b,
    secondaryColor: 0xd97706,
    accentColor: 0xfbbf24,
    lootTable: [
      { itemId: 'greater_health_potion', chance: 0.54 },
      { itemId: 'supreme_health_potion', chance: 0.38 },
      { itemId: 'supreme_mana_potion', chance: 0.32 },
      { itemId: 'dragon_ham', chance: 0.45 },
      { itemId: 'scarab_gem', chance: 0.05 },
      { itemId: 'canopic_urn', chance: 0.05 },
      { itemId: 'khopesh_of_the_sun', chance: 0.05 },
      { itemId: 'scarab_carapace_plate', chance: 0.05 },
      { itemId: 'ankh_amulet', chance: 0.05 },
      { itemId: 'knight_armor', chance: 0.05 },
      { itemId: 'steel_boots', chance: 0.05 },
      { itemId: 'platinum_amulet', chance: 0.05 },
      { itemId: 'sunshield_aegis', chance: 0.009 },
    ],
  },
  // Extra Egypt Routes (Lv.40–68 varied moderate-stat monsters)
  nile_reed_stalker: {
    id: 'nile_reed_stalker',
    name: 'Nile Reed Stalker',
    level: 40,
    zone: 'north_desert',
    maxHp: 380,
    xpReward: 420,
    goldMin: 120,
    goldMax: 210,
    attackMin: 42,
    attackMax: 68,
    attackRange: 2.1,
    attackIntervalMs: 1320,
    moveSpeed: 5.5,
    aggroRadius: 12,
    packAggroRadius: 11,
    leashRadius: 24,
    respawnMs: 9500,
    scale: 1.0,
    primaryColor: 0x3b5f41,
    secondaryColor: 0x6b8e4e,
    accentColor: 0x86efac,
    lootTable: [
      { itemId: 'health_potion', chance: 0.28 },
      { itemId: 'mana_potion', chance: 0.22 },
      { itemId: 'brown_bread', chance: 0.28 },
      { itemId: 'scarab_gem', chance: 0.08 },
      { itemId: 'silver_ring', chance: 0.03 },
      { itemId: 'studded_armor', chance: 0.02 },
    ],
  },
  delta_croc_snapper: {
    id: 'delta_croc_snapper',
    name: 'Delta Croc Snapper',
    level: 46,
    zone: 'north_desert',
    maxHp: 560,
    xpReward: 580,
    goldMin: 170,
    goldMax: 295,
    attackMin: 58,
    attackMax: 90,
    attackRange: 2.3,
    attackIntervalMs: 1620,
    moveSpeed: 4.4,
    aggroRadius: 11,
    packAggroRadius: 9,
    leashRadius: 24,
    respawnMs: 11500,
    scale: 1.18,
    primaryColor: 0x2f4f38,
    secondaryColor: 0x567d46,
    accentColor: 0xfacc15,
    lootTable: [
      { itemId: 'health_potion', chance: 0.28 },
      { itemId: 'greater_health_potion', chance: 0.22 },
      { itemId: 'fish', chance: 0.36 },
      { itemId: 'scarab_gem', chance: 0.08 },
      { itemId: 'knight_shield', chance: 0.03 },
      { itemId: 'scale_armor', chance: 0.03 },
    ],
  },
  wetland_lotus_mage: {
    id: 'wetland_lotus_mage',
    name: 'Wetland Lotus Mage',
    level: 53,
    zone: 'north_desert',
    maxHp: 540,
    xpReward: 740,
    goldMin: 265,
    goldMax: 470,
    attackMin: 72,
    attackMax: 110,
    attackRange: 6.8,
    attackIntervalMs: 1750,
    moveSpeed: 4.2,
    aggroRadius: 13,
    packAggroRadius: 12,
    leashRadius: 26,
    respawnMs: 12500,
    scale: 1.04,
    primaryColor: 0x1f4e5f,
    secondaryColor: 0x38bdf8,
    accentColor: 0xa7f3d0,
    lootTable: [
      { itemId: 'mana_potion', chance: 0.3 },
      { itemId: 'greater_mana_potion', chance: 0.26 },
      { itemId: 'scarab_gem', chance: 0.08 },
      { itemId: 'canopic_urn', chance: 0.08 },
      { itemId: 'wand_of_inferno', chance: 0.04 },
      { itemId: 'blue_robe', chance: 0.04 },
      { itemId: 'ring_of_the_nile', chance: 0.02 },
    ],
  },
  canyon_sling_raider: {
    id: 'canyon_sling_raider',
    name: 'Canyon Sling Raider',
    level: 44,
    zone: 'north_desert',
    maxHp: 440,
    xpReward: 510,
    goldMin: 150,
    goldMax: 265,
    attackMin: 52,
    attackMax: 82,
    attackRange: 6.0,
    attackIntervalMs: 1500,
    moveSpeed: 4.8,
    aggroRadius: 12,
    packAggroRadius: 12,
    leashRadius: 24,
    respawnMs: 10000,
    scale: 1.02,
    primaryColor: 0x7c4a2d,
    secondaryColor: 0xc27848,
    accentColor: 0xfde68a,
    lootTable: [
      { itemId: 'health_potion', chance: 0.26 },
      { itemId: 'greater_health_potion', chance: 0.2 },
      { itemId: 'meat', chance: 0.32 },
      { itemId: 'piercing_arrows', chance: 0.28 },
      { itemId: 'scarab_gem', chance: 0.08 },
      { itemId: 'iron_helmet', chance: 0.03 },
    ],
  },
  redrock_golem: {
    id: 'redrock_golem',
    name: 'Redrock Golem',
    level: 58,
    zone: 'north_desert',
    maxHp: 1080,
    xpReward: 1120,
    goldMin: 355,
    goldMax: 630,
    attackMin: 86,
    attackMax: 134,
    attackRange: 2.5,
    attackIntervalMs: 1920,
    moveSpeed: 3.6,
    aggroRadius: 11,
    packAggroRadius: 9,
    leashRadius: 24,
    respawnMs: 14500,
    scale: 1.38,
    primaryColor: 0x8a452e,
    secondaryColor: 0xb4623e,
    accentColor: 0xfbbf24,
    lootTable: [
      { itemId: 'greater_health_potion', chance: 0.32 },
      { itemId: 'scarab_gem', chance: 0.1 },
      { itemId: 'canopic_urn', chance: 0.08 },
      { itemId: 'dragon_shield', chance: 0.05 },
      { itemId: 'knight_legs', chance: 0.04 },
      { itemId: 'scarab_carapace_plate', chance: 0.03 },
    ],
  },
  canyon_dune_ambusher: {
    id: 'canyon_dune_ambusher',
    name: 'Canyon Dune Ambusher',
    level: 62,
    zone: 'north_desert',
    maxHp: 860,
    xpReward: 1180,
    goldMin: 415,
    goldMax: 740,
    attackMin: 92,
    attackMax: 146,
    attackRange: 2.3,
    attackIntervalMs: 1380,
    moveSpeed: 5.3,
    aggroRadius: 12,
    packAggroRadius: 11,
    leashRadius: 28,
    respawnMs: 13000,
    scale: 1.08,
    primaryColor: 0x4b3222,
    secondaryColor: 0xa16207,
    accentColor: 0xf87171,
    lootTable: [
      { itemId: 'greater_health_potion', chance: 0.3 },
      { itemId: 'greater_mana_potion', chance: 0.24 },
      { itemId: 'sunfire_arrows', chance: 0.26 },
      { itemId: 'scarab_gem', chance: 0.09 },
      { itemId: 'composite_hornbow', chance: 0.05 },
      { itemId: 'khopesh_of_the_sun', chance: 0.04 },
      { itemId: 'hunter_greaves', chance: 0.03 },
    ],
  },
  crystal_tunnel_beetle: {
    id: 'crystal_tunnel_beetle',
    name: 'Crystal Tunnel Beetle',
    level: 48,
    zone: 'north_desert',
    maxHp: 520,
    xpReward: 620,
    goldMin: 195,
    goldMax: 340,
    attackMin: 60,
    attackMax: 94,
    attackRange: 2.0,
    attackIntervalMs: 1440,
    moveSpeed: 4.9,
    aggroRadius: 11,
    packAggroRadius: 12,
    leashRadius: 24,
    respawnMs: 10500,
    scale: 1.06,
    primaryColor: 0x334155,
    secondaryColor: 0x06b6d4,
    accentColor: 0x67e8f9,
    lootTable: [
      { itemId: 'greater_health_potion', chance: 0.26 },
      { itemId: 'lapis_dust', chance: 0.26 },
      { itemId: 'turquoise_shard', chance: 0.18 },
      { itemId: 'scarab_gem', chance: 0.08 },
      { itemId: 'power_ring', chance: 0.03 },
      { itemId: 'lapis_sanctum_sandals', chance: 0.02 },
    ],
  },
  subterranean_mirage_djinn: {
    id: 'subterranean_mirage_djinn',
    name: 'Subterranean Mirage Djinn',
    level: 65,
    zone: 'north_desert',
    maxHp: 1250,
    xpReward: 1560,
    goldMin: 475,
    goldMax: 850,
    attackMin: 98,
    attackMax: 152,
    attackRange: 7.2,
    attackIntervalMs: 1660,
    moveSpeed: 4.8,
    aggroRadius: 13,
    packAggroRadius: 10,
    leashRadius: 28,
    respawnMs: 68000,
    scale: 1.28,
    primaryColor: 0x1e3a8a,
    secondaryColor: 0x38bdf8,
    accentColor: 0xfde047,
    lootTable: [
      { itemId: 'supreme_mana_potion', chance: 0.36 },
      { itemId: 'scarab_gem', chance: 0.12 },
      { itemId: 'canopic_urn', chance: 0.1 },
      { itemId: 'scarab_carapace_plate', chance: 0.05 },
      { itemId: 'wand_of_inferno', chance: 0.05 },
      { itemId: 'ring_of_the_nile', chance: 0.03 },
      { itemId: 'nile_archstaff', chance: 0.008 },
    ],
  },
  sobek_warden_boss: {
    id: 'sobek_warden_boss',
    name: 'Sobek-Vane, Marsh Warden',
    level: 68,
    zone: 'north_desert',
    isBoss: true,
    maxHp: 3200,
    xpReward: 3950,
    goldMin: 1150,
    goldMax: 2100,
    attackMin: 124,
    attackMax: 188,
    attackRange: 3.2,
    attackIntervalMs: 1620,
    moveSpeed: 4.7,
    aggroRadius: 14,
    packAggroRadius: 14,
    leashRadius: 34,
    respawnMs: 195000,
    scale: 1.82,
    primaryColor: 0x1c3d2f,
    secondaryColor: 0xca8a04,
    accentColor: 0x4ade80,
    lootTable: [
      { itemId: 'supreme_health_potion', chance: 0.48 },
      { itemId: 'supreme_mana_potion', chance: 0.38 },
      { itemId: 'dragon_ham', chance: 0.5 },
      { itemId: 'scarab_gem', chance: 0.25 },
      { itemId: 'canopic_urn', chance: 0.18 },
      { itemId: 'khopesh_of_the_sun', chance: 0.15 },
      { itemId: 'scarab_carapace_plate', chance: 0.14 },
      { itemId: 'sunshield_aegis', chance: 0.12 },
      { itemId: 'anubis_waraxe', chance: 0.08 },
    ],
  },

  // Underground Cave Expansion (Part c — Approved 20 New Original Monsters)
  soot_pick_goblin_sapper: {
    id: 'soot_pick_goblin_sapper',
    name: 'Soot-Pick Goblin Sapper',
    level: 9,
    zone: 'dark_cave',
    maxHp: 310,
    xpReward: 215,
    goldMin: 24,
    goldMax: 52,
    attackMin: 20,
    attackMax: 36,
    attackRange: 6.2,
    attackIntervalMs: 1750,
    moveSpeed: 4.3,
    aggroRadius: 11,
    leashRadius: 24,
    respawnMs: 16000,
    scale: 0.96,
    primaryColor: 0x4d5d44,
    secondaryColor: 0x7c5a3c,
    accentColor: 0xf59e0b,
    lootTable: [
      { itemId: 'health_potion', chance: 0.24 },
      { itemId: 'arrows', chance: 0.26 },
      { itemId: 'hand_axe', chance: 0.1 },
    ],
  },
  orc_siege_arbalest: {
    id: 'orc_siege_arbalest',
    name: 'Orc Siege Arbalest',
    level: 11,
    zone: 'dark_cave',
    maxHp: 380,
    xpReward: 285,
    goldMin: 32,
    goldMax: 68,
    attackMin: 28,
    attackMax: 48,
    attackRange: 7.4,
    attackIntervalMs: 1850,
    moveSpeed: 3.9,
    aggroRadius: 12,
    leashRadius: 25,
    respawnMs: 18000,
    scale: 1.06,
    primaryColor: 0x3f5e3b,
    secondaryColor: 0x52525b,
    accentColor: 0xd97706,
    lootTable: [
      { itemId: 'arrows', chance: 0.34 },
      { itemId: 'health_potion', chance: 0.22 },
      { itemId: 'mana_potion', chance: 0.14 },
    ],
  },
  ironforge_orc_cleaver: {
    id: 'ironforge_orc_cleaver',
    name: 'Ironforge Orc Cleaver',
    level: 16,
    zone: 'dark_cave',
    maxHp: 1120,
    xpReward: 880,
    goldMin: 75,
    goldMax: 155,
    attackMin: 44,
    attackMax: 72,
    attackRange: 2.7,
    attackIntervalMs: 1700,
    moveSpeed: 4.1,
    aggroRadius: 12,
    packAggroRadius: 10,
    leashRadius: 28,
    respawnMs: 55000,
    scale: 1.28,
    primaryColor: 0x2f4830,
    secondaryColor: 0x3f3f46,
    accentColor: 0xef4444,
    lootTable: [
      { itemId: 'greater_health_potion', chance: 0.28 },
      { itemId: 'greater_mana_potion', chance: 0.16 },
      { itemId: 'dwarven_axe', chance: 0.045 },
    ],
  },
  silk_spitter_recluse: {
    id: 'silk_spitter_recluse',
    name: 'Silk-Spitter Recluse',
    level: 14,
    zone: 'dark_cave',
    inflictsCondition: 'poison',
    maxHp: 460,
    xpReward: 390,
    goldMin: 38,
    goldMax: 84,
    attackMin: 32,
    attackMax: 54,
    attackRange: 6.4,
    attackIntervalMs: 1720,
    moveSpeed: 4.5,
    aggroRadius: 12,
    leashRadius: 26,
    respawnMs: 20000,
    scale: 1.04,
    primaryColor: 0x2e3b2d,
    secondaryColor: 0x4d7c0f,
    accentColor: 0xa3e635,
    lootTable: [
      { itemId: 'health_potion', chance: 0.25 },
      { itemId: 'mana_potion', chance: 0.18 },
      { itemId: 'brood_venom_ring', chance: 0.012 },
    ],
  },
  chitin_broodguard: {
    id: 'chitin_broodguard',
    name: 'Chitin Broodguard',
    level: 18,
    zone: 'dark_cave',
    inflictsCondition: 'poison',
    maxHp: 1040,
    xpReward: 790,
    goldMin: 68,
    goldMax: 142,
    attackMin: 46,
    attackMax: 74,
    attackRange: 2.7,
    attackIntervalMs: 1680,
    moveSpeed: 4.3,
    aggroRadius: 12,
    packAggroRadius: 10,
    leashRadius: 28,
    respawnMs: 32000,
    scale: 1.32,
    primaryColor: 0x1e2422,
    secondaryColor: 0x365314,
    accentColor: 0x84cc16,
    lootTable: [
      { itemId: 'greater_health_potion', chance: 0.28 },
      { itemId: 'brood_venom_ring', chance: 0.022 },
      { itemId: 'scarab_gem', chance: 0.012 },
    ],
  },
  labyrinth_horn_lancer: {
    id: 'labyrinth_horn_lancer',
    name: 'Labyrinth Horn-Lancer',
    level: 17,
    zone: 'dark_cave',
    maxHp: 1180,
    xpReward: 940,
    goldMin: 82,
    goldMax: 168,
    attackMin: 48,
    attackMax: 78,
    attackRange: 2.9,
    attackIntervalMs: 1650,
    moveSpeed: 4.35,
    aggroRadius: 12,
    packAggroRadius: 10,
    leashRadius: 28,
    respawnMs: 55000,
    scale: 1.26,
    primaryColor: 0x6b4226,
    secondaryColor: 0x92400e,
    accentColor: 0xfbbf24,
    lootTable: [
      { itemId: 'greater_health_potion', chance: 0.3 },
      { itemId: 'greater_mana_potion', chance: 0.2 },
      { itemId: 'war_axe', chance: 0.035 },
    ],
  },
  ossuary_acolyte: {
    id: 'ossuary_acolyte',
    name: 'Ossuary Acolyte',
    level: 14,
    zone: 'catacombs',
    maxHp: 540,
    xpReward: 460,
    goldMin: 42,
    goldMax: 92,
    attackMin: 34,
    attackMax: 56,
    attackRange: 6.8,
    attackIntervalMs: 1800,
    moveSpeed: 3.85,
    aggroRadius: 12,
    leashRadius: 26,
    respawnMs: 22000,
    scale: 1.04,
    primaryColor: 0x27272a,
    secondaryColor: 0xd6d3d1,
    accentColor: 0x38bdf8,
    lootTable: [
      { itemId: 'mana_potion', chance: 0.28 },
      { itemId: 'ancient_bone', chance: 0.34 },
      { itemId: 'vampire_dust', chance: 0.14 },
    ],
  },
  cinder_scale_drake: {
    id: 'cinder_scale_drake',
    name: 'Cinder-Scale Drake',
    level: 23,
    zone: 'infernal_abyss',
    isBoss: true,
    maxHp: 1780,
    xpReward: 1650,
    goldMin: 165,
    goldMax: 320,
    attackMin: 64,
    attackMax: 98,
    attackRange: 3.4,
    attackIntervalMs: 1680,
    moveSpeed: 4.6,
    aggroRadius: 14,
    packAggroRadius: 12,
    leashRadius: 32,
    respawnMs: 180000,
    scale: 1.48,
    primaryColor: 0x7c2d12,
    secondaryColor: 0x292524,
    accentColor: 0xf97316,
    lootTable: [
      { itemId: 'greater_health_potion', chance: 0.36 },
      { itemId: 'greater_mana_potion', chance: 0.28 },
      { itemId: 'magma_core', chance: 0.08 },
      { itemId: 'dragon_shield', chance: 0.018 },
    ],
  },
  rune_etched_gargoyle: {
    id: 'rune_etched_gargoyle',
    name: 'Rune-Etched Gargoyle',
    level: 15,
    zone: 'ruins',
    maxHp: 680,
    xpReward: 560,
    goldMin: 52,
    goldMax: 108,
    attackMin: 38,
    attackMax: 62,
    attackRange: 2.6,
    attackIntervalMs: 1680,
    moveSpeed: 4.4,
    aggroRadius: 12,
    leashRadius: 26,
    respawnMs: 24000,
    scale: 1.12,
    primaryColor: 0x334155,
    secondaryColor: 0x475569,
    accentColor: 0x38bdf8,
    lootTable: [
      { itemId: 'mana_potion', chance: 0.28 },
      { itemId: 'greater_mana_potion', chance: 0.16 },
      { itemId: 'manaheart_amulet', chance: 0.014 },
    ],
  },
  mirror_pool_arcanist: {
    id: 'mirror_pool_arcanist',
    name: 'Mirror-Pool Arcanist',
    level: 21,
    zone: 'ruins',
    maxHp: 980,
    xpReward: 980,
    goldMin: 95,
    goldMax: 195,
    attackMin: 54,
    attackMax: 86,
    attackRange: 7.4,
    attackIntervalMs: 1740,
    moveSpeed: 4.05,
    aggroRadius: 13,
    leashRadius: 28,
    respawnMs: 36000,
    scale: 1.14,
    primaryColor: 0x1e3a8a,
    secondaryColor: 0x93c5fd,
    accentColor: 0xe0f2fe,
    lootTable: [
      { itemId: 'greater_mana_potion', chance: 0.34 },
      { itemId: 'spellfire_ring', chance: 0.025 },
      { itemId: 'scarab_gem', chance: 0.015 },
    ],
  },
  brimstone_pyromancer: {
    id: 'brimstone_pyromancer',
    name: 'Brimstone Pyromancer',
    level: 22,
    zone: 'infernal_abyss',
    maxHp: 1020,
    xpReward: 1120,
    goldMin: 110,
    goldMax: 220,
    attackMin: 58,
    attackMax: 90,
    attackRange: 7.2,
    attackIntervalMs: 1700,
    moveSpeed: 4.15,
    aggroRadius: 13,
    leashRadius: 28,
    respawnMs: 38000,
    scale: 1.16,
    primaryColor: 0x450a0a,
    secondaryColor: 0xb91c1c,
    accentColor: 0xfb923c,
    lootTable: [
      { itemId: 'greater_mana_potion', chance: 0.32 },
      { itemId: 'magma_core', chance: 0.065 },
      { itemId: 'spellfire_ring', chance: 0.022 },
    ],
  },
  obsidian_dread_knight: {
    id: 'obsidian_dread_knight',
    name: 'Obsidian Dread-Knight',
    level: 29,
    zone: 'infernal_abyss',
    isBoss: true,
    maxHp: 3450,
    xpReward: 3400,
    goldMin: 340,
    goldMax: 620,
    attackMin: 84,
    attackMax: 130,
    attackRange: 3.1,
    attackIntervalMs: 1580,
    moveSpeed: 4.5,
    aggroRadius: 14,
    packAggroRadius: 12,
    leashRadius: 34,
    respawnMs: 210000,
    scale: 1.56,
    primaryColor: 0x09090b,
    secondaryColor: 0x7f1d1d,
    accentColor: 0xff4500,
    lootTable: [
      { itemId: 'supreme_health_potion', chance: 0.34 },
      { itemId: 'supreme_mana_potion', chance: 0.24 },
      { itemId: 'magma_core', chance: 0.14 },
      { itemId: 'dragon_shield', chance: 0.032 },
    ],
  },
  mirage_tomb_looter: {
    id: 'mirage_tomb_looter',
    name: 'Mirage Tomb Looter',
    level: 54,
    zone: 'north_desert',
    maxHp: 820,
    xpReward: 980,
    goldMin: 290,
    goldMax: 515,
    attackMin: 72,
    attackMax: 116,
    attackRange: 7.0,
    attackIntervalMs: 1760,
    moveSpeed: 4.45,
    aggroRadius: 12,
    leashRadius: 28,
    respawnMs: 28000,
    scale: 1.06,
    primaryColor: 0x78350f,
    secondaryColor: 0xd97706,
    accentColor: 0xfde68a,
    lootTable: [
      { itemId: 'greater_health_potion', chance: 0.34 },
      { itemId: 'greater_mana_potion', chance: 0.26 },
      { itemId: 'piercing_arrows', chance: 0.34 },
      { itemId: 'composite_hornbow', chance: 0.04 },
      { itemId: 'boots_of_haste', chance: 0.02 },
      { itemId: 'khopesh_of_the_sun', chance: 0.02 },
    ],
  },
  gilded_scarab_hatcher: {
    id: 'gilded_scarab_hatcher',
    name: 'Gilded Scarab Hatcher',
    level: 64,
    zone: 'north_desert',
    inflictsCondition: 'poison',
    maxHp: 1580,
    xpReward: 1850,
    goldMin: 460,
    goldMax: 820,
    attackMin: 108,
    attackMax: 170,
    attackRange: 6.2,
    attackIntervalMs: 1720,
    moveSpeed: 4.2,
    aggroRadius: 12,
    packAggroRadius: 10,
    leashRadius: 30,
    respawnMs: 42000,
    scale: 1.3,
    primaryColor: 0x1e3a8a,
    secondaryColor: 0xca8a04,
    accentColor: 0xfef08a,
    lootTable: [
      { itemId: 'greater_health_potion', chance: 0.36 },
      { itemId: 'greater_mana_potion', chance: 0.3 },
      { itemId: 'scarab_gem', chance: 0.14 },
      { itemId: 'scarab_carapace_plate', chance: 0.04 },
      { itemId: 'lapis_scarab_ring', chance: 0.04 },
      { itemId: 'sunshield_aegis', chance: 0.008 },
    ],
  },
  chasm_stalker_scorpion: {
    id: 'chasm_stalker_scorpion',
    name: 'Chasm Stalker Scorpion',
    level: 66,
    zone: 'north_desert',
    inflictsCondition: 'poison',
    maxHp: 1720,
    xpReward: 2050,
    goldMin: 490,
    goldMax: 875,
    attackMin: 118,
    attackMax: 184,
    attackRange: 2.8,
    attackIntervalMs: 1640,
    moveSpeed: 4.55,
    aggroRadius: 13,
    leashRadius: 30,
    respawnMs: 55000,
    scale: 1.34,
    primaryColor: 0x292524,
    secondaryColor: 0x713f12,
    accentColor: 0xa3e635,
    lootTable: [
      { itemId: 'greater_health_potion', chance: 0.38 },
      { itemId: 'scarab_gem', chance: 0.1 },
      { itemId: 'brood_venom_ring', chance: 0.06 },
      { itemId: 'venomfang_dagger', chance: 0.06 },
      { itemId: 'scarab_carapace_plate', chance: 0.04 },
    ],
  },
  sunken_cistern_lurker: {
    id: 'sunken_cistern_lurker',
    name: 'Sunken Cistern Lurker',
    level: 60,
    zone: 'north_desert',
    maxHp: 1360,
    xpReward: 1580,
    goldMin: 395,
    goldMax: 700,
    attackMin: 96,
    attackMax: 152,
    attackRange: 2.7,
    attackIntervalMs: 1680,
    moveSpeed: 4.35,
    aggroRadius: 12,
    leashRadius: 28,
    respawnMs: 36000,
    scale: 1.18,
    primaryColor: 0x134e4a,
    secondaryColor: 0x0f766e,
    accentColor: 0x5eead4,
    lootTable: [
      { itemId: 'greater_health_potion', chance: 0.34 },
      { itemId: 'greater_mana_potion', chance: 0.28 },
      { itemId: 'cooked_fish', chance: 0.34 },
      { itemId: 'canopic_urn', chance: 0.08 },
      { itemId: 'turquoise_scarab_shield', chance: 0.04 },
      { itemId: 'manaweave_legs', chance: 0.04 },
    ],
  },
  vault_crossbow_construct: {
    id: 'vault_crossbow_construct',
    name: 'Vault Crossbow Construct',
    level: 74,
    zone: 'egypt',
    maxHp: 2280,
    xpReward: 2850,
    goldMin: 610,
    goldMax: 1090,
    attackMin: 148,
    attackMax: 226,
    attackRange: 7.8,
    attackIntervalMs: 1700,
    moveSpeed: 3.9,
    aggroRadius: 13,
    leashRadius: 30,
    respawnMs: 48000,
    scale: 1.28,
    primaryColor: 0x92400e,
    secondaryColor: 0xca8a04,
    accentColor: 0xfde047,
    lootTable: [
      { itemId: 'supreme_health_potion', chance: 0.34 },
      { itemId: 'supreme_mana_potion', chance: 0.28 },
      { itemId: 'sunfire_arrows', chance: 0.38 },
      { itemId: 'scarab_gem', chance: 0.1 },
      { itemId: 'dune_falcon_bow', chance: 0.05 },
      { itemId: 'sunshield_aegis', chance: 0.008 },
      { itemId: 'horus_recurve_bow', chance: 0.008 },
    ],
  },
  hieroglyph_spellguard: {
    id: 'hieroglyph_spellguard',
    name: 'Hieroglyph Spellguard',
    level: 78,
    zone: 'egypt',
    maxHp: 2820,
    xpReward: 3600,
    goldMin: 690,
    goldMax: 1240,
    attackMin: 164,
    attackMax: 252,
    attackRange: 7.6,
    attackIntervalMs: 1680,
    moveSpeed: 4.1,
    aggroRadius: 13,
    packAggroRadius: 12,
    leashRadius: 32,
    respawnMs: 55000,
    scale: 1.32,
    primaryColor: 0x1c1917,
    secondaryColor: 0x1d4ed8,
    accentColor: 0x38bdf8,
    lootTable: [
      { itemId: 'supreme_mana_potion', chance: 0.42 },
      { itemId: 'scarab_gem', chance: 0.14 },
      { itemId: 'canopic_urn', chance: 0.12 },
      { itemId: 'lapis_sun_staff', chance: 0.05 },
      { itemId: 'turquoise_ankh_amulet', chance: 0.05 },
      { itemId: 'manaheart_amulet', chance: 0.04 },
    ],
  },
  sun_king_honor_guard: {
    id: 'sun_king_honor_guard',
    name: 'Sun-King Honor Guard',
    level: 94,
    zone: 'egypt',
    isBoss: true,
    maxHp: 6900,
    xpReward: 8400,
    goldMin: 1750,
    goldMax: 3100,
    attackMin: 232,
    attackMax: 356,
    attackRange: 3.2,
    attackIntervalMs: 1560,
    moveSpeed: 4.55,
    aggroRadius: 14,
    packAggroRadius: 12,
    leashRadius: 36,
    respawnMs: 240000,
    scale: 1.62,
    primaryColor: 0x78350f,
    secondaryColor: 0xfacc15,
    accentColor: 0xfef08a,
    lootTable: [
      { itemId: 'supreme_health_potion', chance: 0.56 },
      { itemId: 'supreme_mana_potion', chance: 0.44 },
      { itemId: 'dragon_ham', chance: 0.55 },
      { itemId: 'canopic_urn', chance: 0.24 },
      { itemId: 'khopesh_of_the_sun', chance: 0.18 },
      { itemId: 'scarab_carapace_plate', chance: 0.14 },
      { itemId: 'sunshield_aegis', chance: 0.12 },
    ],
  },
  scales_bearer_judge: {
    id: 'scales_bearer_judge',
    name: 'Scales-Bearer Judge',
    level: 96,
    zone: 'egypt',
    isBoss: true,
    maxHp: 7400,
    xpReward: 9200,
    goldMin: 1900,
    goldMax: 3350,
    attackMin: 240,
    attackMax: 368,
    attackRange: 3.3,
    attackIntervalMs: 1540,
    moveSpeed: 4.55,
    aggroRadius: 14,
    packAggroRadius: 12,
    leashRadius: 36,
    respawnMs: 255000,
    scale: 1.66,
    primaryColor: 0x0f172a,
    secondaryColor: 0xeab308,
    accentColor: 0x38bdf8,
    lootTable: [
      { itemId: 'supreme_health_potion', chance: 0.58 },
      { itemId: 'supreme_mana_potion', chance: 0.46 },
      { itemId: 'dragon_ham', chance: 0.55 },
      { itemId: 'canopic_urn', chance: 0.24 },
      { itemId: 'anubis_waraxe', chance: 0.16 },
      { itemId: 'sunshield_aegis', chance: 0.12 },
      { itemId: 'ra_judgment_maul', chance: 0.1 },
    ],
  },
  ...EGYPT_CAVE_MONSTERS,
  ...CATHEDRAL_MONSTERS,
  ...IRONFIST_MONSTERS,
  ...ICE_MONSTERS,
  ...FIVE_CITIES_MONSTERS,
};

export type QuestStepType =
  | 'talk_to_npc'
  | 'go_to_location'
  | 'kill_monsters'
  | 'collect_item'
  | 'deliver_item'
  | 'use_item'
  | 'enter_zone';

export type QuestStatus = 'available' | 'in_progress' | 'completed';

export interface QuestStepDef {
  id: string;
  type: QuestStepType;
  title: string;
  instruction: string;
  targetX: number;
  targetZ: number;
  targetFloor?: FloorId;
  targetLabel: string;
  targetNpcId?: string;
  targetZone?: ZoneId;
  targetMonsterIds?: string[];
  targetItemId?: string;
  requiredCount: number;
  radius?: number;
}

export interface QuestDef {
  id: string;
  title: string;
  minLevel: number;
  story: string;
  giverNpcId: string;
  giver: string;
  turnInNpcId: string;
  turnInNpc: string;
  zone: ZoneId;
  description: string;
  steps: QuestStepDef[];
  targetTemplateId: string;
  targetCount: number;
  rewardXp: number;
  rewardGold: number;
  rewardItemId: string;
  rewardItemQty: number;
}

export const QUESTS: QuestDef[] = [
  {
    id: 'pest_control',
    title: 'Clear Eldoria Outskirts',
    minLevel: 1,
    story: 'Sewer Rats have crept up to Eldoria\'s gates. Master Aldric wants you to test your battle kit and drive them off.',
    giverNpcId: 'npc-quest',
    giver: 'Master Aldric',
    turnInNpcId: 'npc-quest',
    turnInNpc: 'Master Aldric',
    zone: 'eldoria',
    description: 'Check in at Eldoria Temple, test a potion, scout the East Gate, and defeat 3 Sewer Rats.',
    steps: [
      {
        id: 'pc_talk_start',
        type: 'talk_to_npc',
        title: 'Speak with Master Aldric',
        instruction: 'Go to Eldoria Temple and speak with Master Aldric.',
        targetX: -15,
        targetZ: -15,
        targetLabel: 'Master Aldric',
        targetNpcId: 'npc-quest',
        requiredCount: 1,
      },
      {
        id: 'pc_use_potion',
        type: 'use_item',
        title: 'Test a Health Potion',
        instruction: 'Open Bag and drink 1 Health Potion to test your battle kit.',
        targetX: -15,
        targetZ: -15,
        targetLabel: 'Use Health Potion',
        targetItemId: 'health_potion',
        requiredCount: 1,
      },
      {
        id: 'pc_scout_gate',
        type: 'go_to_location',
        title: 'Scout East Gate Road',
        instruction: 'Walk through Eldoria\'s East Gate to the outer road.',
        targetX: 31,
        targetZ: -1,
        targetLabel: 'East Gate Road',
        requiredCount: 1,
        radius: 5.5,
      },
      {
        id: 'pc_kill_rats',
        type: 'kill_monsters',
        title: 'Defeat 3 Sewer Rats',
        instruction: 'Hunt 3 Sewer Rats prowling outside Eldoria\'s East or North Gate.',
        targetX: 31,
        targetZ: -1,
        targetLabel: 'Sewer Rat Outskirts',
        targetMonsterIds: ['rat'],
        requiredCount: 3,
      },
      {
        id: 'pc_talk_turnin',
        type: 'talk_to_npc',
        title: 'Report to Master Aldric',
        instruction: 'Return to Master Aldric at Eldoria Temple for your reward.',
        targetX: -15,
        targetZ: -15,
        targetLabel: 'Master Aldric',
        targetNpcId: 'npc-quest',
        requiredCount: 1,
      },
    ],
    targetTemplateId: 'rat',
    targetCount: 3,
    rewardXp: 140,
    rewardGold: 95,
    rewardItemId: 'health_potion',
    rewardItemQty: 3,
  },
  {
    id: 'greenwood_hunt',
    title: 'Mire & Ironjaw Threat',
    minLevel: 2,
    story: 'Wild beasts are swarming out of Mireworm Hollow and Ironjaw Bastion. Cull the pack and bring a pelt to Merchant Elara.',
    giverNpcId: 'npc-quest',
    giver: 'Master Aldric',
    turnInNpcId: 'npc-merchant',
    turnInNpc: 'Merchant Elara',
    zone: 'greenwood',
    description: 'Enter Greenwood Wilds, defeat 4 beasts, loot a Timber Wolf Pelt, and deliver it to Merchant Elara.',
    steps: [
      {
        id: 'gh_talk_start',
        type: 'talk_to_npc',
        title: 'Get Orders from Aldric',
        instruction: 'Speak with Master Aldric at Eldoria Temple.',
        targetX: -15,
        targetZ: -15,
        targetLabel: 'Master Aldric',
        targetNpcId: 'npc-quest',
        requiredCount: 1,
      },
      {
        id: 'gh_enter_zone',
        type: 'enter_zone',
        title: 'Enter Mireworm Hollow',
        instruction: 'Head east into Mireworm Hollow or north to Ironjaw Bastion.',
        targetX: 43,
        targetZ: 0,
        targetLabel: 'Mireworm Hollow',
        targetZone: 'greenwood',
        requiredCount: 1,
      },
      {
        id: 'gh_kill_beasts',
        type: 'kill_monsters',
        title: 'Defeat 4 Greenwood Beasts',
        instruction: 'Go to Mireworm Hollow or Ironjaw Bastion and defeat 4 Mireworms, Timber Wolves, or Cave Trolls.',
        targetX: 47,
        targetZ: -3,
        targetLabel: 'Mireworm Hollow',
        targetMonsterIds: ['rotworm', 'forest_wolf', 'cave_troll'],
        requiredCount: 4,
      },
      {
        id: 'gh_collect_pelt',
        type: 'collect_item',
        title: 'Collect Timber Wolf Pelt',
        instruction: 'Defeat a Timber Wolf north of Eldoria and loot 1 Timber Wolf Pelt.',
        targetX: 13,
        targetZ: -33,
        targetLabel: 'Ironjaw Approach',
        targetMonsterIds: ['forest_wolf', 'rotworm', 'cave_troll'],
        targetItemId: 'wolf_pelt',
        requiredCount: 1,
      },
      {
        id: 'gh_deliver_elara',
        type: 'deliver_item',
        title: 'Deliver Pelt to Elara',
        instruction: 'Bring the Timber Wolf Pelt to Merchant Elara at Armory Shop.',
        targetX: 15,
        targetZ: -15,
        targetLabel: 'Merchant Elara',
        targetNpcId: 'npc-merchant',
        targetItemId: 'wolf_pelt',
        requiredCount: 1,
      },
    ],
    targetTemplateId: 'forest_wolf',
    targetCount: 4,
    rewardXp: 420,
    rewardGold: 220,
    rewardItemId: 'mana_potion',
    rewardItemQty: 4,
  },
  {
    id: 'ruins_purge',
    title: 'Silence the Ashen Necropolis',
    minLevel: 5,
    story: 'Restless dead march from the western sandstone crypts. Scout the Mausoleum Terrace and shatter their undead guard.',
    giverNpcId: 'npc-quest',
    giver: 'Master Aldric',
    turnInNpcId: 'npc-quest',
    turnInNpc: 'Master Aldric',
    zone: 'ruins',
    description: 'Cross into Ashen Necropolis, inspect the Mausoleum Terrace, and destroy 4 undead guards.',
    steps: [
      {
        id: 'rp_talk_start',
        type: 'talk_to_npc',
        title: 'Receive Purification Rite',
        instruction: 'Speak with Master Aldric at Eldoria Temple.',
        targetX: -15,
        targetZ: -15,
        targetLabel: 'Master Aldric',
        targetNpcId: 'npc-quest',
        requiredCount: 1,
      },
      {
        id: 'rp_enter_ruins',
        type: 'enter_zone',
        title: 'Enter Ashen Necropolis',
        instruction: 'Take the West Gate road into Ashen Necropolis.',
        targetX: -51,
        targetZ: 1,
        targetLabel: 'Ashen Necropolis',
        targetZone: 'ruins',
        requiredCount: 1,
      },
      {
        id: 'rp_scout_terrace',
        type: 'go_to_location',
        title: 'Scout Mausoleum Terrace',
        instruction: 'Reach the raised Mausoleum Terrace at the west end of Ashen Necropolis.',
        targetX: -75,
        targetZ: 1,
        targetLabel: 'Mausoleum Terrace',
        requiredCount: 1,
        radius: 6.0,
      },
      {
        id: 'rp_kill_undead',
        type: 'kill_monsters',
        title: 'Destroy 4 Undead Guards',
        instruction: 'Defeat 4 Skeleton Warriors or Mummy Guardians in Ashen Necropolis.',
        targetX: -51,
        targetZ: -9,
        targetLabel: 'Necropolis Crypts',
        targetMonsterIds: ['skeleton_warrior', 'mummy_guardian'],
        requiredCount: 4,
      },
      {
        id: 'rp_talk_turnin',
        type: 'talk_to_npc',
        title: 'Report to Master Aldric',
        instruction: 'Return to Master Aldric at Eldoria Temple for your reward.',
        targetX: -15,
        targetZ: -15,
        targetLabel: 'Master Aldric',
        targetNpcId: 'npc-quest',
        requiredCount: 1,
      },
    ],
    targetTemplateId: 'skeleton_warrior',
    targetCount: 4,
    rewardXp: 780,
    rewardGold: 420,
    rewardItemId: 'crown_helmet',
    rewardItemQty: 1,
  },
  {
    id: 'cavern_depths',
    title: 'Trial of Embercrag Cavern',
    minLevel: 8,
    story: 'Across Ember Span, Shadow Demons guard molten cores. Vanquish them and deliver a Brimstone Core to Eldoria Temple.',
    giverNpcId: 'npc-quest',
    giver: 'Master Aldric',
    turnInNpcId: 'npc-quest',
    turnInNpc: 'Master Aldric',
    zone: 'dark_cave',
    description: 'Cross Ember Span, slay 2 Embercrag fiends, recover a Brimstone Core, and deliver it to Master Aldric.',
    steps: [
      {
        id: 'cd_talk_start',
        type: 'talk_to_npc',
        title: 'Swear the Veteran Oath',
        instruction: 'Speak with Master Aldric at Eldoria Temple.',
        targetX: -15,
        targetZ: -15,
        targetLabel: 'Master Aldric',
        targetNpcId: 'npc-quest',
        requiredCount: 1,
      },
      {
        id: 'cd_enter_cavern',
        type: 'enter_zone',
        title: 'Cross Ember Span',
        instruction: 'Cross the southern stone bridge into Embercrag Cavern.',
        targetX: 1,
        targetZ: 47,
        targetLabel: 'Embercrag Cavern',
        targetZone: 'dark_cave',
        requiredCount: 1,
      },
      {
        id: 'cd_kill_demons',
        type: 'kill_monsters',
        title: 'Slay 2 Embercrag Fiends',
        instruction: 'Defeat 2 Shadow Demons or Dragon Hatchlings in Embercrag Cavern.',
        targetX: 15,
        targetZ: 53,
        targetLabel: 'Embercrag Depths',
        targetMonsterIds: ['shadow_demon', 'dragon_hatchling'],
        requiredCount: 2,
      },
      {
        id: 'cd_collect_core',
        type: 'collect_item',
        title: 'Recover Brimstone Core',
        instruction: 'Loot 1 Brimstone Core from a Shadow Demon or Dragon Hatchling.',
        targetX: 15,
        targetZ: 53,
        targetLabel: 'Embercrag Depths',
        targetMonsterIds: ['shadow_demon', 'dragon_hatchling'],
        targetItemId: 'demon_essence',
        requiredCount: 1,
      },
      {
        id: 'cd_deliver_core',
        type: 'deliver_item',
        title: 'Deliver Brimstone Core',
        instruction: 'Bring the Brimstone Core to Master Aldric at Eldoria Temple.',
        targetX: -15,
        targetZ: -15,
        targetLabel: 'Master Aldric',
        targetNpcId: 'npc-quest',
        targetItemId: 'demon_essence',
        requiredCount: 1,
      },
    ],
    targetTemplateId: 'shadow_demon',
    targetCount: 2,
    rewardXp: 1950,
    rewardGold: 950,
    rewardItemId: 'dragon_shield',
    rewardItemQty: 1,
  },
  {
    id: 'marsh_expedition',
    title: 'The Venomfang Threat',
    minLevel: 6,
    story: 'Toxic slimes and multi-jawed stalkers are festering across Venomfang Marsh in the northeast. Master Aldric needs venom samples to brew antivenom.',
    giverNpcId: 'npc-quest',
    giver: 'Master Aldric',
    turnInNpcId: 'npc-quest',
    turnInNpc: 'Master Aldric',
    zone: 'venom_marsh',
    description: 'Travel northeast to Venomfang Marsh, hunt 3 Marsh Stalkers, and return with a Venomfang Poison Sac.',
    steps: [
      {
        id: 'me_reach_marsh',
        type: 'enter_zone',
        title: 'Enter Venomfang Marsh',
        instruction: 'Cross the northeastern bridges and enter the sunken Venomfang Marsh.',
        targetX: 70,
        targetZ: -70,
        targetLabel: 'Venomfang Marsh',
        targetZone: 'venom_marsh',
        requiredCount: 1,
        radius: 12,
      },
      {
        id: 'me_hunt_stalkers',
        type: 'kill_monsters',
        title: 'Hunt 3 Marsh Stalkers',
        instruction: 'Slay 3 Marsh Stalkers prowling the toxic waters.',
        targetX: 70,
        targetZ: -70,
        targetLabel: 'Venomfang Marsh',
        targetMonsterIds: ['marsh_stalker'],
        requiredCount: 3,
      },
      {
        id: 'me_report',
        type: 'talk_to_npc',
        title: 'Report to Master Aldric',
        instruction: 'Return safely to Master Aldric at Eldoria Temple.',
        targetX: -15,
        targetZ: -15,
        targetLabel: 'Master Aldric',
        targetNpcId: 'npc-quest',
        requiredCount: 1,
      },
    ],
    targetTemplateId: 'marsh_stalker',
    targetCount: 3,
    rewardXp: 1250,
    rewardGold: 580,
    rewardItemId: 'venomfang_dagger',
    rewardItemQty: 1,
  },
  {
    id: 'catacombs_cleansing',
    title: 'Cursed Tombs of the Fallen',
    minLevel: 12,
    story: 'Below the western wastes lie the Cursed Catacombs where vengeful Spectral Knights guard ancient sealed tombs.',
    giverNpcId: 'npc-quest',
    giver: 'Master Aldric',
    turnInNpcId: 'npc-quest',
    turnInNpc: 'Master Aldric',
    zone: 'catacombs',
    description: 'Descend into the southwestern Cursed Catacombs and cleanse 3 Spectral Knights.',
    steps: [
      {
        id: 'cc_enter',
        type: 'enter_zone',
        title: 'Enter Cursed Catacombs',
        instruction: 'Head southwest from Eldoria through the stone stairways into the Catacombs.',
        targetX: -70,
        targetZ: 70,
        targetLabel: 'Cursed Catacombs',
        targetZone: 'catacombs',
        requiredCount: 1,
        radius: 12,
      },
      {
        id: 'cc_kill_knights',
        type: 'kill_monsters',
        title: 'Banish 3 Spectral Knights',
        instruction: 'Defeat 3 Spectral Knights wandering the tomb halls.',
        targetX: -70,
        targetZ: 70,
        targetLabel: 'Catacomb Halls',
        targetMonsterIds: ['spectral_knight'],
        requiredCount: 3,
      },
      {
        id: 'cc_report',
        type: 'talk_to_npc',
        title: 'Return to Master Aldric',
        instruction: 'Inform Master Aldric that the crypt seal has been secured.',
        targetX: -15,
        targetZ: -15,
        targetLabel: 'Master Aldric',
        targetNpcId: 'npc-quest',
        requiredCount: 1,
      },
    ],
    targetTemplateId: 'spectral_knight',
    targetCount: 3,
    rewardXp: 2400,
    rewardGold: 1100,
    rewardItemId: 'shadow_mail',
    rewardItemQty: 1,
  },
  {
    id: 'frostpeak_ascent',
    title: 'Claws in the Blizzard',
    minLevel: 16,
    story: 'Glacial Rimefangs and Frost Colossi prowl the windswept mountain terraces of Frostpeak Glacier in the northwest.',
    giverNpcId: 'npc-quest',
    giver: 'Master Aldric',
    turnInNpcId: 'npc-quest',
    turnInNpc: 'Master Aldric',
    zone: 'frostpeak',
    description: 'Scale the northwest mountains to Frostpeak Glacier and fell 2 Ice Colossi.',
    steps: [
      {
        id: 'fa_enter',
        type: 'enter_zone',
        title: 'Scale Frostpeak Glacier',
        instruction: 'Climb the stairs northwest past Ironjaw Bastion to reach the frozen summit.',
        targetX: -70,
        targetZ: -70,
        targetLabel: 'Frostpeak Glacier',
        targetZone: 'frostpeak',
        requiredCount: 1,
        radius: 12,
      },
      {
        id: 'fa_kill_colossi',
        type: 'kill_monsters',
        title: 'Slay 2 Frost Colossi',
        instruction: 'Destroy 2 Frost Peak Colossi defending the glacial pass.',
        targetX: -70,
        targetZ: -70,
        targetLabel: 'Glacial Pass',
        targetMonsterIds: ['ice_golem'],
        requiredCount: 2,
      },
      {
        id: 'fa_report',
        type: 'talk_to_npc',
        title: 'Report to Master Aldric',
        instruction: 'Present your proof of valor at the Temple.',
        targetX: -15,
        targetZ: -15,
        targetLabel: 'Master Aldric',
        targetNpcId: 'npc-quest',
        requiredCount: 1,
      },
    ],
    targetTemplateId: 'ice_golem',
    targetCount: 2,
    rewardXp: 3200,
    rewardGold: 1450,
    rewardItemId: 'frostfire_blade',
    rewardItemQty: 1,
  },
  {
    id: 'infernal_hunt',
    title: 'Quenching the Hellforge',
    minLevel: 22,
    story: 'In the southeast lies the volcanic Infernal Caldera, where Pyre Lord Ignaroth fuels his smoldering hellforges.',
    giverNpcId: 'npc-quest',
    giver: 'Master Aldric',
    turnInNpcId: 'npc-quest',
    turnInNpc: 'Master Aldric',
    zone: 'infernal_abyss',
    description: 'Brave the molten bridges of the Infernal Caldera and destroy 2 Magma Golems.',
    steps: [
      {
        id: 'ih_enter',
        type: 'enter_zone',
        title: 'Brave the Infernal Caldera',
        instruction: 'Cross the southern bridges east toward the smoking magma chasms.',
        targetX: 70,
        targetZ: 70,
        targetLabel: 'Infernal Caldera',
        targetZone: 'infernal_abyss',
        requiredCount: 1,
        radius: 12,
      },
      {
        id: 'ih_kill_golems',
        type: 'kill_monsters',
        title: 'Extinguish 2 Magma Golems',
        instruction: 'Slay 2 Molten Magma Golems guarding the hellforges.',
        targetX: 70,
        targetZ: 70,
        targetLabel: 'Hellforge Chasms',
        targetMonsterIds: ['magma_golem'],
        requiredCount: 2,
      },
      {
        id: 'ih_report',
        type: 'talk_to_npc',
        title: 'Claim Sovereign Acclaim',
        instruction: 'Return in triumph to Master Aldric at Eldoria Temple.',
        targetX: -15,
        targetZ: -15,
        targetLabel: 'Master Aldric',
        targetNpcId: 'npc-quest',
        requiredCount: 1,
      },
    ],
    targetTemplateId: 'magma_golem',
    targetCount: 2,
    rewardXp: 4500,
    rewardGold: 2200,
    rewardItemId: 'sunfire_cuirass',
    rewardItemQty: 1,
  },
  {
    id: 'solis_voyage',
    title: 'Voyage to Port Solis',
    minLevel: 3,
    story: 'Captain Aldemar operates the royal galleon from Eldoria West Harbor across the Azure Sea to Port Solis. Sail west-bound and report to Harbormaster Cassian.',
    giverNpcId: 'npc-quest',
    giver: 'Master Aldric',
    turnInNpcId: 'npc-solis-quest',
    turnInNpc: 'Harbormaster Cassian',
    zone: 'port_solis',
    description: 'Visit Eldoria West Harbor, board Captain Aldemar’s ship to Port Solis, and check in with Harbormaster Cassian.',
    steps: [
      {
        id: 'sv_harbor',
        type: 'go_to_location',
        title: 'Reach Eldoria West Harbor',
        instruction: 'Walk west past the necropolis road to Eldoria West Harbor Pier.',
        targetX: -121,
        targetZ: -41,
        targetLabel: 'Captain Aldemar',
        requiredCount: 1,
        radius: 8,
      },
      {
        id: 'sv_enter_solis',
        type: 'enter_zone',
        title: 'Sail to Port Solis',
        instruction: 'Speak with Captain Aldemar to board the galleon to Port Solis.',
        targetX: 143,
        targetZ: 1,
        targetLabel: 'Port Solis Harbor',
        targetZone: 'port_solis',
        requiredCount: 1,
      },
      {
        id: 'sv_talk_cassian',
        type: 'talk_to_npc',
        title: 'Report to Harbormaster Cassian',
        instruction: 'Speak with Harbormaster Cassian at Port Solis Sanctuary.',
        targetX: 163,
        targetZ: -23,
        targetLabel: 'Harbormaster Cassian',
        targetNpcId: 'npc-solis-quest',
        requiredCount: 1,
      },
    ],
    targetTemplateId: 'sand_crab',
    targetCount: 1,
    rewardXp: 350,
    rewardGold: 260,
    rewardItemId: 'greater_health_potion',
    rewardItemQty: 3,
  },
  {
    id: 'corsair_bounty',
    title: 'Blacktide Corsair Bounty',
    minLevel: 10,
    story: 'Blacktide pirates have seized Corsair Cove east of Port Solis, raiding merchant galleons. Harbormaster Cassian offers a rich bounty for clearing their vanguard.',
    giverNpcId: 'npc-solis-quest',
    giver: 'Harbormaster Cassian',
    turnInNpcId: 'npc-solis-quest',
    turnInNpc: 'Harbormaster Cassian',
    zone: 'solis_cove',
    description: 'Raid Corsair Cove east of Port Solis, defeat 4 Blacktide Corsairs or Gunners, and report to Harbormaster Cassian.',
    steps: [
      {
        id: 'cb_enter_cove',
        type: 'enter_zone',
        title: 'Enter Corsair Cove',
        instruction: 'Head east out of Port Solis into the ruined piers of Corsair Cove.',
        targetX: 248,
        targetZ: 0,
        targetLabel: 'Corsair Cove',
        targetZone: 'solis_cove',
        requiredCount: 1,
      },
      {
        id: 'cb_kill_corsairs',
        type: 'kill_monsters',
        title: 'Defeat 4 Corsairs',
        instruction: 'Defeat 4 Blacktide Corsairs or Corsair Gunners in Corsair Cove.',
        targetX: 266,
        targetZ: 0,
        targetLabel: 'Corsair Stronghold',
        targetMonsterIds: ['corsair_deckhand', 'corsair_marauder'],
        requiredCount: 4,
      },
      {
        id: 'cb_turnin',
        type: 'talk_to_npc',
        title: 'Claim Bounty from Cassian',
        instruction: 'Return to Harbormaster Cassian in Port Solis.',
        targetX: 163,
        targetZ: -23,
        targetLabel: 'Harbormaster Cassian',
        targetNpcId: 'npc-solis-quest',
        requiredCount: 1,
      },
    ],
    targetTemplateId: 'corsair_deckhand',
    targetCount: 4,
    rewardXp: 1650,
    rewardGold: 850,
    rewardItemId: 'corsair_cutlass',
    rewardItemQty: 1,
  },
  {
    id: 'kraken_slayer',
    title: 'Bane of the Abyssal Kraken',
    minLevel: 20,
    story: 'Charybdis the Kraken rises from the Abyssal Reef southeast of Port Solis, threatening every trade route across the Azure Sea.',
    giverNpcId: 'npc-solis-quest',
    giver: 'Harbormaster Cassian',
    turnInNpcId: 'npc-solis-quest',
    turnInNpc: 'Harbormaster Cassian',
    zone: 'solis_abyss',
    description: 'Brave the Abyssal Reef, slay Charybdis the Kraken, and return to Harbormaster Cassian.',
    steps: [
      {
        id: 'ks_enter_abyss',
        type: 'enter_zone',
        title: 'Reach Abyssal Reef',
        instruction: 'Travel south from Port Solis along the jagged reef into the Kraken Trench.',
        targetX: 246,
        targetZ: 74,
        targetLabel: 'Abyssal Reef',
        targetZone: 'solis_abyss',
        requiredCount: 1,
      },
      {
        id: 'ks_kill_kraken',
        type: 'kill_monsters',
        title: 'Slay Charybdis the Kraken',
        instruction: 'Defeat Charybdis the Kraken in the Abyssal Trench.',
        targetX: 254,
        targetZ: 80,
        targetLabel: 'Kraken Trench',
        targetMonsterIds: ['charybdis_kraken'],
        requiredCount: 1,
      },
      {
        id: 'ks_turnin',
        type: 'talk_to_npc',
        title: 'Report to Harbormaster Cassian',
        instruction: 'Return to Port Solis Sanctuary to claim your legendary sea reward.',
        targetX: 163,
        targetZ: -23,
        targetLabel: 'Harbormaster Cassian',
        targetNpcId: 'npc-solis-quest',
        requiredCount: 1,
      },
    ],
    targetTemplateId: 'charybdis_kraken',
    targetCount: 1,
    rewardXp: 6800,
    rewardGold: 3400,
    rewardItemId: 'dragonhide_backpack',
    rewardItemQty: 1,
  },
  {
    id: 'egypt_caravan_welcome',
    title: 'Caravan to Egypt',
    minLevel: 50,
    story: 'High Priest Amenhotep welcomes those brave enough to cross the Great North Desert on foot from Eldoria and asks that you report to the Royal Palace Vizier.',
    giverNpcId: 'npc-egypt-quest',
    giver: 'High Priest Amenhotep',
    turnInNpcId: 'npc-egypt-quest',
    turnInNpc: 'High Priest Amenhotep',
    zone: 'egypt',
    description: 'Walk through the North Desert to reach Egypt, then clear a scouting pack of Sunlit Scarabs along the trail.',
    steps: [
      {
        id: 'kill_scarabs',
        type: 'kill_monsters',
        title: 'Clear the Caravan Trail',
        instruction: 'Defeat 5 Sunlit Scarabs in the North Desert.',
        targetX: 193,
        targetZ: -260,
        targetFloor: 0,
        targetLabel: 'North Desert Trail',
        targetMonsterIds: ['desert_scarab'],
        requiredCount: 5,
      },
      {
        id: 'report_amenhotep',
        type: 'talk_to_npc',
        title: 'Return to Temple of the Sun',
        instruction: 'Speak with High Priest Amenhotep in Egypt.',
        targetX: 81,
        targetZ: -481,
        targetFloor: 0,
        targetLabel: 'High Priest Amenhotep',
        targetNpcId: 'npc-egypt-quest',
        requiredCount: 1,
      },
    ],
    targetTemplateId: 'desert_scarab',
    targetCount: 5,
    rewardXp: 4200,
    rewardGold: 2200,
    rewardItemId: 'greater_health_potion',
    rewardItemQty: 6,
  },
  {
    id: 'desert_raider_bounty',
    title: 'Dune Raider Bounty',
    minLevel: 52,
    story: 'Desert Raiders and Dune Scorpions ambush caravans north of the Wadi Oasis. Captain Khenti pays handsomely for driving them back.',
    giverNpcId: 'npc-egypt-guard',
    giver: 'Captain Khenti',
    turnInNpcId: 'npc-egypt-quest',
    turnInNpc: 'High Priest Amenhotep',
    zone: 'north_desert',
    description: 'Defeat 4 Desert Raiders patrolling the High Plateau and report back to the Temple of the Sun.',
    steps: [
      {
        id: 'kill_raiders',
        type: 'kill_monsters',
        title: 'Hunt Desert Raiders',
        instruction: 'Defeat 4 Desert Raiders in the North Desert.',
        targetX: 120,
        targetZ: -340,
        targetFloor: 0,
        targetLabel: 'High Plateau Trail',
        targetMonsterIds: ['dune_nomad'],
        requiredCount: 4,
      },
      {
        id: 'turn_in_raiders',
        type: 'talk_to_npc',
        title: 'Claim Bounty in Egypt',
        instruction: 'Return to High Priest Amenhotep at the Temple of the Sun.',
        targetX: 81,
        targetZ: -481,
        targetFloor: 0,
        targetLabel: 'High Priest Amenhotep',
        targetNpcId: 'npc-egypt-quest',
        requiredCount: 1,
      },
    ],
    targetTemplateId: 'dune_nomad',
    targetCount: 4,
    rewardXp: 6000,
    rewardGold: 3200,
    rewardItemId: 'greater_mana_potion',
    rewardItemQty: 6,
  },
  {
    id: 'pharaoh_sanctum_quest',
    title: 'Wrath of Pharaoh Akhenor',
    minLevel: 70,
    story: 'Deep beneath the Great Pyramid of Horus, the undying Pharaoh Akhenor has awakened. Enter the Great Pyramid Crypts, descend to Floor -3, and banish the sovereign before his curse consumes Egypt.',
    giverNpcId: 'npc-egypt-quest',
    giver: 'High Priest Amenhotep',
    turnInNpcId: 'npc-egypt-quest',
    turnInNpc: 'High Priest Amenhotep',
    zone: 'north_desert',
    description: 'Descend into the Great Pyramid Crypts (Floor -3) east of Egypt, defeat Pharaoh Akhenor, and return to High Priest Amenhotep.',
    steps: [
      {
        id: 'kill_pharaoh',
        type: 'kill_monsters',
        title: 'Vanquish Pharaoh Akhenor',
        instruction: 'Defeat Pharaoh Akhenor in the Great Pyramid Crypts (Floor -3).',
        targetX: 336,
        targetZ: -468,
        targetFloor: -3,
        targetLabel: 'Pharaoh Boss Sanctum (F-3)',
        targetMonsterIds: ['pharaoh_akhenor'],
        requiredCount: 1,
      },
      {
        id: 'turn_in_pharaoh',
        type: 'talk_to_npc',
        title: 'Return to Sun Temple',
        instruction: 'Report the defeat of Pharaoh Akhenor to High Priest Amenhotep in Egypt.',
        targetX: 81,
        targetZ: -481,
        targetFloor: 0,
        targetLabel: 'High Priest Amenhotep',
        targetNpcId: 'npc-egypt-quest',
        requiredCount: 1,
      },
    ],
    targetTemplateId: 'pharaoh_akhenor',
    targetCount: 1,
    rewardXp: 45000,
    rewardGold: 25000,
    rewardItemId: 'pharaoh_crown',
    rewardItemQty: 1,
  },
  {
    id: 'isis_nile_blessing',
    title: 'Pilgrimage of the Nile',
    minLevel: 50,
    story: 'High Priestess Neith at the Temple of Isis seeks an adventurer to inspect the Pharos Nile Lighthouse and clear dangerous desert creatures along the approaches.',
    giverNpcId: 'npc-nile-isis',
    giver: 'High Priestess Neith',
    turnInNpcId: 'npc-nile-isis',
    turnInNpc: 'High Priestess Neith',
    zone: 'egypt',
    description: 'Visit Pharos Nile Lighthouse, defeat 6 Sunlit Scarabs or Dune Scorpions in the North Desert, and return to High Priestess Neith.',
    steps: [
      {
        id: 'visit_lighthouse',
        type: 'go_to_location',
        title: 'Inspect Pharos Lighthouse',
        instruction: 'Walk to the Pharos Nile Lighthouse pier at North Harbor (99, -539).',
        targetX: 99,
        targetZ: -539,
        targetFloor: 0,
        targetLabel: 'Pharos Nile Lighthouse',
        requiredCount: 1,
        radius: 6,
      },
      {
        id: 'cull_nile_threats',
        type: 'kill_monsters',
        title: 'Protect the Caravan Banks',
        instruction: 'Defeat 6 Sunlit Scarabs or Dune Scorpions in the North Desert.',
        targetX: 193,
        targetZ: -260,
        targetFloor: 0,
        targetLabel: 'North Desert Banks',
        targetMonsterIds: ['desert_scarab', 'sand_scorpion'],
        requiredCount: 6,
      },
      {
        id: 'return_neith',
        type: 'talk_to_npc',
        title: 'Return to Temple of Isis',
        instruction: 'Speak with High Priestess Neith inside the Temple of Isis in Egypt.',
        targetX: 191,
        targetZ: -525,
        targetFloor: 0,
        targetLabel: 'High Priestess Neith',
        targetNpcId: 'npc-nile-isis',
        requiredCount: 1,
      },
    ],
    targetTemplateId: 'desert_scarab',
    targetCount: 6,
    rewardXp: 7500,
    rewardGold: 4000,
    rewardItemId: 'supreme_health_potion',
    rewardItemQty: 5,
  },
  {
    id: 'scribes_lost_scrolls',
    title: 'Archives of Khem',
    minLevel: 55,
    story: 'Royal Scribe Paser of the Grand Library of Khem wishes to recover lost hieroglyphic records from the Sunstone Colonnade Ruins and Crypt Mummies.',
    giverNpcId: 'npc-nile-scribe',
    giver: 'Royal Scribe Paser',
    turnInNpcId: 'npc-nile-scribe',
    turnInNpc: 'Royal Scribe Paser',
    zone: 'north_desert',
    description: 'Survey the Sunstone Colonnade Ruins, slay 6 Crypt Mummies, and report back to Royal Scribe Paser at the Grand Library.',
    steps: [
      {
        id: 'survey_sunstone',
        type: 'go_to_location',
        title: 'Survey Sunstone Ruins',
        instruction: 'Reach Sunstone Colonnade Ruins on the desert terrace (132, -324).',
        targetX: 132,
        targetZ: -324,
        targetFloor: 0,
        targetLabel: 'Sunstone Colonnade Ruins',
        requiredCount: 1,
        radius: 8,
      },
      {
        id: 'slay_mummies',
        type: 'kill_monsters',
        title: 'Purge Crypt Mummies',
        instruction: 'Defeat 6 Crypt Mummies across the desert ruins and catacombs.',
        targetX: 140,
        targetZ: -324,
        targetFloor: 0,
        targetLabel: 'Obelisk Catacombs',
        targetMonsterIds: ['mummy_stalker'],
        requiredCount: 6,
      },
      {
        id: 'return_paser',
        type: 'talk_to_npc',
        title: 'Report to Grand Library',
        instruction: 'Return to Royal Scribe Paser at the Grand Library of Khem in Egypt.',
        targetX: 217,
        targetZ: -525,
        targetFloor: 0,
        targetLabel: 'Royal Scribe Paser',
        targetNpcId: 'npc-nile-scribe',
        requiredCount: 1,
      },
    ],
    targetTemplateId: 'mummy_stalker',
    targetCount: 6,
    rewardXp: 12000,
    rewardGold: 6500,
    rewardItemId: 'supreme_mana_potion',
    rewardItemQty: 6,
  },
  {
    id: 'anubis_coliseum_trials',
    title: 'Trial of the Obsidian Jackal',
    minLevel: 62,
    story: 'High Priest Setnakht at the Temple of Anubis and Arena Master Horus of the Sun Coliseum test worthy warriors against the fierce Anubis Sentinels.',
    giverNpcId: 'npc-nile-anubis',
    giver: 'High Priest Setnakht',
    turnInNpcId: 'npc-nile-anubis',
    turnInNpc: 'High Priest Setnakht',
    zone: 'north_desert',
    description: 'Consult Arena Master Horus in the Sun Coliseum, defeat 5 Anubis Sentinels in the desert, and return to High Priest Setnakht.',
    steps: [
      {
        id: 'consult_horus',
        type: 'talk_to_npc',
        title: 'Report to Sun Coliseum',
        instruction: 'Speak with Arena Master Horus inside the Grand Sun Coliseum in Egypt.',
        targetX: 221,
        targetZ: -431,
        targetFloor: 0,
        targetLabel: 'Arena Master Horus',
        targetNpcId: 'npc-nile-arena',
        requiredCount: 1,
      },
      {
        id: 'defeat_anubis_guards',
        type: 'kill_monsters',
        title: 'Defeat Anubis Sentinels',
        instruction: 'Slay 5 Anubis Sentinels patrolling the outer necropolis and tombs.',
        targetX: 296,
        targetZ: -460,
        targetFloor: 0,
        targetLabel: 'Sphinx Necropolis',
        targetMonsterIds: ['anubis_guard'],
        requiredCount: 5,
      },
      {
        id: 'return_setnakht',
        type: 'talk_to_npc',
        title: 'Return to Temple of Anubis',
        instruction: 'Report victory to High Priest Setnakht in Egypt Temple of Anubis.',
        targetX: 73,
        targetZ: -525,
        targetFloor: 0,
        targetLabel: 'High Priest Setnakht',
        targetNpcId: 'npc-nile-anubis',
        requiredCount: 1,
      },
    ],
    targetTemplateId: 'anubis_guard',
    targetCount: 5,
    rewardXp: 18000,
    rewardGold: 9500,
    rewardItemId: 'supreme_health_potion',
    rewardItemQty: 8,
  },
  ...CATHEDRAL_QUESTS,
  ...IRONFIST_QUESTS,
  ...ICE_QUESTS,
  ...FIVE_CITIES_QUESTS,
];

export interface ZoneInfo {
  id: ZoneId;
  name: string;
  subtitle: string;
  safeZone: boolean;
  recommendedLevel: string;
  colorHex: string;
  center: [number, number];
}

export const ZONES: Record<ZoneId, ZoneInfo> = {
  eldoria: {
    id: 'eldoria',
    name: 'Eldoria Citadel',
    subtitle: 'Protection Zone · Temple, Vault, Bank & Armory',
    safeZone: true,
    recommendedLevel: 'Safe',
    colorHex: '#eab308',
    center: [0, 0],
  },
  eldoria_harbor: {
    id: 'eldoria_harbor',
    name: 'Eldoria West Harbor',
    subtitle: 'Protection Zone · Royal Galleon Pier to Port Solis',
    safeZone: true,
    recommendedLevel: 'Safe',
    colorHex: '#38bdf8',
    center: [-121, -41],
  },
  greenwood: {
    id: 'greenwood',
    name: 'Ironjaw Bastion & Mireworm Hollow',
    subtitle: 'North Palisade & East Subterranean Tunnels',
    safeZone: false,
    recommendedLevel: 'Lv 2–18',
    colorHex: '#22c55e',
    center: [12, -62],
  },
  ruins: {
    id: 'ruins',
    name: 'Ashen Necropolis',
    subtitle: 'Western Crypts & Mausoleum',
    safeZone: false,
    recommendedLevel: 'Lv 7–15',
    colorHex: '#d97706',
    center: [-66, 0],
  },
  dark_cave: {
    id: 'dark_cave',
    name: 'Embercrag Cavern',
    subtitle: 'Southern River & Basalt Wyrm Roost',
    safeZone: false,
    recommendedLevel: 'Lv 15–25',
    colorHex: '#ef4444',
    center: [0, 68],
  },
  frostpeak: {
    id: 'frostpeak',
    name: 'Frostpeak Glacier',
    subtitle: 'Northwest Alpine Summit & Throne of Ymir',
    safeZone: false,
    recommendedLevel: 'Lv 18–26',
    colorHex: '#38bdf8',
    center: [-70, -70],
  },
  venom_marsh: {
    id: 'venom_marsh',
    name: 'Venomfang Marsh',
    subtitle: 'Northeast Toxic Swampland & Vileweb Broodnest',
    safeZone: false,
    recommendedLevel: 'Lv 6–22',
    colorHex: '#10b981',
    center: [70, -70],
  },
  catacombs: {
    id: 'catacombs',
    name: 'Cursed Catacombs',
    subtitle: 'Southwest Sepulcher of Dread Lord Valthor',
    safeZone: false,
    recommendedLevel: 'Lv 12–28',
    colorHex: '#8b5cf6',
    center: [-70, 70],
  },
  infernal_abyss: {
    id: 'infernal_abyss',
    name: 'Infernal Caldera & Abyssal Chasm',
    subtitle: 'Southeast Magma Rift & Hellforge of Ignaroth',
    safeZone: false,
    recommendedLevel: 'Lv 20–32',
    colorHex: '#f43f5e',
    center: [70, 70],
  },
  port_solis: {
    id: 'port_solis',
    name: 'Port Solis',
    subtitle: 'Coastal Safe Harbor · Bazaar, Sanctuary, Training Yard & Guild Hall',
    safeZone: true,
    recommendedLevel: 'Safe',
    colorHex: '#0ea5e9',
    center: [170, 0],
  },
  solis_shores: {
    id: 'solis_shores',
    name: 'Coral Shores',
    subtitle: 'Northern Coastal Beaches & Reef Shallows',
    safeZone: false,
    recommendedLevel: 'Lv 5–12',
    colorHex: '#14b8a6',
    center: [185, -72],
  },
  solis_cove: {
    id: 'solis_cove',
    name: 'Corsair Cove Ruins',
    subtitle: 'Eastern Smuggler Stronghold & Siren Cliffs',
    safeZone: false,
    recommendedLevel: 'Lv 12–20',
    colorHex: '#f59e0b',
    center: [266, 0],
  },
  solis_abyss: {
    id: 'solis_abyss',
    name: 'Abyssal Reef & Kraken Trench',
    subtitle: 'Southeastern Deep Reef & Lair of Charybdis',
    safeZone: false,
    recommendedLevel: 'Lv 20–34',
    colorHex: '#2563eb',
    center: [254, 80],
  },
  aetherport: {
    id: 'aetherport',
    name: 'Aetherport',
    subtitle: 'Grand Maritime Showcase City · Galleon Piers, Cathedral, Market & Guildhall',
    safeZone: true,
    recommendedLevel: 'Safe',
    colorHex: '#38bdf8',
    center: [400, 0],
  },
  darkwood_forest: {
    id: 'darkwood_forest',
    name: 'Darkwood Forest',
    subtitle: 'Ancient Gnarled Canopy, Oathbreaker Ruins & Ironcrown Encampment',
    safeZone: false,
    recommendedLevel: 'Lv 50–60',
    colorHex: '#6d28d9',
    center: [490, 0],
  },
  north_desert: {
    id: 'north_desert',
    name: 'Great North Desert',
    subtitle: 'Sun-Baked Dunes, Winding Caravan Trail & Hidden Tombs (On Foot Only)',
    safeZone: false,
    recommendedLevel: 'Lv 50+',
    colorHex: '#d97706',
    center: [120, -280],
  },
  egypt: {
    id: 'egypt',
    name: 'City of Egypt',
    subtitle: 'Protection Zone · Palace, Temple of the Sun, Depot, Bank, Market & Nile Harbor',
    safeZone: true,
    recommendedLevel: 'Safe',
    colorHex: '#f59e0b',
    center: [137, -475],
  },
  underworld_caves: {
    id: 'underworld_caves',
    name: 'Subterranean Underworld',
    subtitle: 'Multi-Floor Underground Tunnels, Crypts & Dragon Lairs (Floors -1 to -3)',
    safeZone: false,
    recommendedLevel: 'Lv 4–34',
    colorHex: '#a855f7',
    center: [43, 0],
  },
  frozen_harbor: {
    id: 'frozen_harbor',
    name: 'Frozen Harbor Town',
    subtitle: 'Premium Ice Hub · Temple, Shops, Inn, Depot, Bank & Housing Quarter',
    safeZone: true,
    recommendedLevel: 'Safe · Premium',
    colorHex: '#38bdf8',
    center: [748, 1],
  },
  glacial_ridge: {
    id: 'glacial_ridge',
    name: 'Glacial Ridge',
    subtitle: 'Wind-Swept Snowfield, Frost Wolves & Glacial Jarl Terrace (Premium)',
    safeZone: false,
    recommendedLevel: 'Lv 8–30',
    colorHex: '#7dd3fc',
    center: [780, -76],
  },
  frostwood_forest: {
    id: 'frostwood_forest',
    name: 'Frostwood Forest',
    subtitle: 'Snow-Capped Boreal Pines, Rime Yetis & Permafrost Treants (Premium)',
    safeZone: false,
    recommendedLevel: 'Lv 30–60',
    colorHex: '#0ea5e9',
    center: [836, 68],
  },
  frozen_citadel_ruins: {
    id: 'frozen_citadel_ruins',
    name: 'Frozen Citadel Ruins',
    subtitle: 'Shattered Boreal Fortress, Cryo-Knights & Commander Halvar (Premium)',
    safeZone: false,
    recommendedLevel: 'Lv 60–90',
    colorHex: '#3b82f6',
    center: [920, -64],
  },
  rimepeak_caverns: {
    id: 'rimepeak_caverns',
    name: 'Rimepeak Caverns',
    subtitle: 'Subterranean Crystal Ice Caves & Elder Wyrm Lair (Floors -1 to -3)',
    safeZone: false,
    recommendedLevel: 'Lv 90–120',
    colorHex: '#06b6d4',
    center: [904, 42],
  },
  frost_sanctum: {
    id: 'frost_sanctum',
    name: "Frost Sovereign's Sanctum",
    subtitle: 'Imperial Glacial Keep & Frost Sovereign Kaelith Raid (Premium)',
    safeZone: false,
    recommendedLevel: 'Lv 120–150 · Raid',
    colorHex: '#6366f1',
    center: [944, 36],
  },
  ...(FIVE_CITIES_ZONES as Record<string, ZoneInfo>),
} as Record<ZoneId, ZoneInfo>;

export const WORLD_RADIUS = 100;
export const ELDORIA_SAFE_RADIUS = 26;

export function getZoneAt(x: number, z: number, floor: FloorId = 0): ZoneId {
  const f = normalizeFloor(floor);
  const fiveCityZone = getFiveCitiesZoneAt(x, z, f);
  if (fiveCityZone) return fiveCityZone;
  const iceZone = getIceContinentZoneAt(x, z, f);
  if (iceZone) return iceZone;
  if (f < 0) return 'underworld_caves';
  if (z <= -114) {
    if (x >= 52 && x <= 238 && z >= -550 && z <= -412) return 'egypt';
    return 'north_desert';
  }
  if (Math.abs(x) <= ELDORIA_SAFE_RADIUS && Math.abs(z) <= ELDORIA_SAFE_RADIUS) return 'eldoria';
  if (x >= -134 && x <= -94 && z >= -56 && z <= -28) return 'eldoria_harbor';
  if (x >= 322 && x <= 438 && Math.abs(z) <= 52) return 'aetherport';
  if (x >= 438) return 'darkwood_forest';
  if (x >= 300) return 'aetherport';
  if (x >= 134 && x <= 205 && Math.abs(z) <= 36) return 'port_solis';
  if (x >= 134 && z <= -36) return 'solis_shores';
  if (x >= 205 && Math.abs(z) < 42) return 'solis_cove';
  if (x >= 134 && z >= 36) return 'solis_abyss';
  // 4 Outer Corner Quadrants (Eldoria Continent)
  if (x <= -24 && z <= -24) return 'frostpeak';
  if (x >= 24 && z <= -24) return 'venom_marsh';
  if (x <= -24 && z >= 24) return 'catacombs';
  if (x >= 24 && z >= 24) return 'infernal_abyss';
  // Cardinal regions
  if (x < -36 && z > -46 && z < 46) return 'ruins';
  if (z > 38 && Math.abs(x) < 46) return 'dark_cave';
  return 'greenwood';
}

export function isInSafeZone(x: number, z: number, floor: FloorId = 0): boolean {
  return isInCitySafeZone(x, z, floor);
}

/**
 * 3-level discrete grid elevation shared by server & Three.js client.
 */
export function groundHeightAt(x: number, z: number, floor: FloorId = 0): number {
  return tileElevationY(x, z, floor);
}

export function xpForLevel(level: number): number {
  if (level <= 1) return 0;
  return Math.floor(50 * Math.pow(level - 1, 2) + 80 * (level - 1));
}

export function levelFromXp(xp: number): number {
  let lvl = 1;
  while (lvl < 500 && xp >= xpForLevel(lvl + 1)) {
    lvl++;
  }
  return lvl;
}

export interface BackpackSlot {
  uid: string;
  itemId: string;
  qty: number;
}

export interface SkillEntry {
  level: number;
  progress: number; // 0 to 100
}

export type SkillMap = Record<SkillKey, SkillEntry>;
export type EquipmentMap = Partial<Record<EquipSlot, string>>;

export function triesNeededForSkill(skill: SkillKey, level: number): number {
  return getTriesNeededForSkill(skill, level);
}

export function applySkillTries(
  entry: SkillEntry,
  skill: SkillKey,
  tries: number,
  vocation?: VocationId
): { next: SkillEntry; leveledUp: number } {
  const maxLv = SKILL_CURVE_CONFIG[skill]?.maxLevel ?? 200;
  let level = Math.max(1, Math.floor(entry?.level || 1));
  let progress = Number.isFinite(entry?.progress) ? Math.max(0, entry.progress) : 0;
  const clampedTries = Math.min(SKILL_RATE_LIMITS.maxTriesPerEvent, Math.max(0, tries));
  const multiplier = vocation ? getSkillTriesMultiplier(vocation, skill) : 1;
  let remainingTries = clampedTries * multiplier;
  let leveledUp = 0;

  while (remainingTries > 0 && level < maxLv) {
    const needed = triesNeededForSkill(skill, level);
    const currentTries = (progress / 100) * needed;
    const totalTries = currentTries + remainingTries;
    if (totalTries >= needed) {
      remainingTries = totalTries - needed;
      level += 1;
      progress = 0;
      leveledUp += 1;
    } else {
      progress = (totalTries / needed) * 100;
      remainingTries = 0;
    }
  }
  return {
    next: { level, progress: Math.min(99.99, Math.round(progress * 100) / 100) },
    leveledUp,
  };
}

export function applySkillDeathLoss(
  entry: SkillEntry,
  skill: SkillKey,
  lossRatio: number
): { next: SkillEntry; lostLevel: boolean } {
  const minLvl = skill === 'magic' ? 1 : 10;
  let level = Math.max(minLvl, Math.floor(entry?.level || minLvl));
  let progress = Number.isFinite(entry?.progress) ? Math.max(0, entry.progress) : 0;
  const pctDrop = Math.max(0, Math.min(100, lossRatio * 100));
  let lostLevel = false;

  if (progress >= pctDrop) {
    progress -= pctDrop;
  } else if (level > minLvl) {
    const deficit = pctDrop - progress;
    level -= 1;
    progress = Math.max(0, 100 - deficit);
    lostLevel = true;
  } else {
    progress = 0;
  }

  return {
    next: { level, progress: Math.round(progress * 100) / 100 },
    lostLevel,
  };
}

export function getMaxCapacity(vocation: VocationId, level: number): number {
  const voc = VOCATIONS[vocation] || VOCATIONS.knight;
  return voc.baseCap + Math.max(0, Math.floor(level) - 1) * voc.capPerLevel;
}

export function getMaxBackpackSlots(character: { equipment?: EquipmentMap | null }): number {
  const bagId = character?.equipment?.backpack;
  const bagSlots = bagId ? ITEMS[bagId]?.bagSlots : undefined;
  return Math.max(12, Math.min(24, bagSlots ?? 12));
}

export function computeCarriedWeight(character: {
  equipment: EquipmentMap;
  ammoCount?: number;
  backpack: BackpackSlot[];
}): number {
  let oz = 0;
  for (const [slot, itemId] of Object.entries(character.equipment || {}) as [EquipSlot, string | undefined][]) {
    if (!itemId) continue;
    const def = ITEMS[itemId];
    if (!def) continue;
    const count = slot === 'ammo' ? Math.max(1, character.ammoCount || 1) : 1;
    oz += (def.weight || 0) * count;
  }
  for (const slot of character.backpack || []) {
    const def = ITEMS[slot.itemId];
    if (def) oz += (def.weight || 0) * Math.max(1, slot.qty || 1);
  }
  return Math.round(oz * 10) / 10;
}

export interface QuestProgress {
  kills: number;
  claimed: boolean;
  status?: QuestStatus;
  stepIndex?: number;
  stepProgress?: number;
}

export interface NormalizedQuestProgress {
  kills: number;
  claimed: boolean;
  status: QuestStatus;
  stepIndex: number;
  stepProgress: number;
}

export function normalizeQuestProgress(
  questDef: QuestDef,
  raw?: Partial<QuestProgress> | null
): NormalizedQuestProgress {
  const claimed = Boolean(raw?.claimed);
  const rawKills = typeof raw?.kills === 'number' && Number.isFinite(raw.kills) ? Math.max(0, Math.floor(raw.kills)) : 0;

  if (claimed || raw?.status === 'completed') {
    return {
      kills: Math.max(rawKills, questDef.targetCount),
      claimed: true,
      status: 'completed',
      stepIndex: questDef.steps.length,
      stepProgress: 0,
    };
  }

  // Upgrade legacy saves that only had { kills, claimed }
  if (raw?.status === undefined && raw?.stepIndex === undefined) {
    if (rawKills > 0) {
      const killStepIdx = questDef.steps.findIndex((s) => s.type === 'kill_monsters');
      if (killStepIdx >= 0) {
        const killStep = questDef.steps[killStepIdx];
        if (rawKills >= killStep.requiredCount) {
          return {
            kills: rawKills,
            claimed: false,
            status: 'in_progress',
            stepIndex: Math.min(questDef.steps.length - 1, killStepIdx + 1),
            stepProgress: 0,
          };
        }
        return {
          kills: rawKills,
          claimed: false,
          status: 'in_progress',
          stepIndex: killStepIdx,
          stepProgress: Math.min(killStep.requiredCount, rawKills),
        };
      }
    }
    return {
      kills: 0,
      claimed: false,
      status: 'available',
      stepIndex: 0,
      stepProgress: 0,
    };
  }

  const status: QuestStatus = raw?.status === 'in_progress' ? 'in_progress' : 'available';
  const maxIdx = questDef.steps.length;
  const rawIdx = typeof raw?.stepIndex === 'number' && Number.isFinite(raw.stepIndex) ? Math.floor(raw.stepIndex) : 0;
  const stepIndex = status === 'in_progress' ? Math.max(0, Math.min(maxIdx, rawIdx)) : 0;
  const activeStep = stepIndex < questDef.steps.length ? questDef.steps[stepIndex] : null;
  const rawProg =
    typeof raw?.stepProgress === 'number' && Number.isFinite(raw.stepProgress)
      ? Math.max(0, Math.floor(raw.stepProgress))
      : 0;
  const stepProgress = activeStep ? Math.min(activeStep.requiredCount, rawProg) : 0;

  return {
    kills: rawKills,
    claimed: false,
    status,
    stepIndex,
    stepProgress,
  };
}

export function getActiveQuestStep(
  questDef: QuestDef,
  raw?: Partial<QuestProgress> | null
): { progress: NormalizedQuestProgress; step: QuestStepDef | null } {
  const progress = normalizeQuestProgress(questDef, raw);
  if (progress.status !== 'in_progress') {
    return { progress, step: null };
  }
  const step = questDef.steps[progress.stepIndex] ?? null;
  return { progress, step };
}

export function getCompassDirection(fromX: number, fromZ: number, toX: number, toZ: number): string {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  if (Math.hypot(dx, dz) < 0.5) return 'HERE';
  // North = -Z, East = +X, South = +Z, West = -X (matches MinimapOverlay orientation)
  const deg = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

export interface RuneCompensationNotice {
  sdQty: number;
  gfbQty: number;
  gold: number;
}

export const CURRENT_RUNE_MIGRATION_VERSION = 1;

export const LEGACY_RUNE_COMPENSATION_PRICES: Record<'sd_rune' | 'gfb_rune', { name: string; price: number }> = {
  sd_rune: { name: 'Voidbolt Sigil', price: 75 },
  gfb_rune: { name: 'Pyreblast Sigil', price: 55 },
};

export interface CharacterData {
  id: string;
  ownerUid: string;
  name: string;
  vocation: VocationId;
  level: number;
  xp: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  soul?: number;
  maxSoul?: number;
  feedSeconds?: number;
  gold: number;
  bankGold: number;
  blessings: number;
  skills: SkillMap;
  equipment: EquipmentMap;
  ammoCount?: number;
  backpack: BackpackSlot[];
  depot: BackpackSlot[];
  quests: Record<string, QuestProgress>;
  zone: ZoneId;
  posX: number;
  posZ: number;
  floor?: FloorId;
  guildId: string;
  guildTag?: string;
  appearance?: CharacterAppearance;
  saveSeq?: number;
  dailyStreak?: number;
  lastDailyClaimDate?: string;
  unjustifiedKills?: number[];
  skull?: SkullTier;
  skullUntil?: number;
  runeMigrationVersion?: number;
  runeCompensationNotice?: RuneCompensationNotice | null;
}

export function sanitizeRuneCompensationNotice(raw: unknown): RuneCompensationNotice | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const sdQty = typeof r.sdQty === 'number' && Number.isFinite(r.sdQty) ? Math.max(0, Math.floor(r.sdQty)) : 0;
  const gfbQty = typeof r.gfbQty === 'number' && Number.isFinite(r.gfbQty) ? Math.max(0, Math.floor(r.gfbQty)) : 0;
  const gold = typeof r.gold === 'number' && Number.isFinite(r.gold) ? Math.max(0, Math.floor(r.gold)) : 0;
  if (gold <= 0 || (sdQty <= 0 && gfbQty <= 0)) return null;
  return { sdQty, gfbQty, gold };
}

export function formatRuneCompensationMessage(notice: RuneCompensationNotice): string {
  const parts: string[] = [];
  if (notice.sdQty > 0) parts.push(`${notice.sdQty}x Voidbolt Sigil`);
  if (notice.gfbQty > 0) parts.push(`${notice.gfbQty}x Pyreblast Sigil`);
  const summary = parts.length > 0 ? parts.join(' and ') : 'legacy sigils';
  return `Legacy Sigils Retired: Converted ${summary} from your storage into ${notice.gold} gp.`;
}

export function migrateLegacyRunes(char: {
  gold?: number;
  backpack?: unknown;
  depot?: unknown;
  runeMigrationVersion?: unknown;
  runeCompensationNotice?: unknown;
}): { migrated: boolean; sdQty: number; gfbQty: number; goldAdded: number } {
  // Automatic item cleanup is strictly disabled: never delete, convert, or modify player items or gold.
  void char;
  return { migrated: false, sdQty: 0, gfbQty: 0, goldAdded: 0 };
}

export function migrateLegacyEquipment(char: {
  equipment?: EquipmentMap;
  ammoCount?: number;
  soul?: number;
  maxSoul?: number;
}): void {
  if (!char.equipment) char.equipment = {};
  if (char.equipment.ammo) {
    char.ammoCount =
      typeof char.ammoCount === 'number' && Number.isFinite(char.ammoCount) && char.ammoCount > 0
        ? Math.min(100, Math.floor(char.ammoCount))
        : 1;
  } else if (typeof char.ammoCount !== 'number' || !Number.isFinite(char.ammoCount)) {
    char.ammoCount = 0;
  }
  const maxSoul =
    typeof char.maxSoul === 'number' && Number.isFinite(char.maxSoul) && char.maxSoul > 0
      ? Math.min(200, Math.floor(char.maxSoul))
      : 100;
  char.maxSoul = maxSoul;
  char.soul =
    typeof char.soul === 'number' && Number.isFinite(char.soul) && char.soul >= 0
      ? Math.min(maxSoul, Math.floor(char.soul))
      : maxSoul;
}

export function canEquipItem(
  char: { level: number; vocation: VocationId },
  item: ItemDef
): { ok: boolean; reason?: string } {
  if (!item.slot) return { ok: false, reason: 'This item cannot be equipped.' };
  if (item.minLevel && char.level < item.minLevel) {
    return { ok: false, reason: `Requires Level ${item.minLevel} to equip ${item.name}.` };
  }
  if (item.allowedVocations && !item.allowedVocations.includes(char.vocation)) {
    const allowedNames = item.allowedVocations.map((v) => VOCATIONS[v]?.name || v).join(' or ');
    return { ok: false, reason: `Only ${allowedNames} can equip ${item.name}.` };
  }
  return { ok: true };
}

export function computeCombatStats(char: {
  vocation: VocationId;
  level: number;
  equipment: EquipmentMap;
  ammoCount?: number;
  backpack?: BackpackSlot[];
}): {
  attack: number;
  defense: number;
  armor: number;
  magicBonus: number;
  healingBonus: number;
  manaBonus: number;
  element: DamageElement;
  range: number;
  twoHanded: boolean;
  weaponSubtype: ItemSubType;
  ammoBonus: number;
} {
  const voc = VOCATIONS[char.vocation] || VOCATIONS.knight;
  const weapon = char.equipment?.weapon ? ITEMS[char.equipment.weapon] : undefined;
  const shield = char.equipment?.shield ? ITEMS[char.equipment.shield] : undefined;
  const ammo = char.equipment?.ammo ? ITEMS[char.equipment.ammo] : undefined;
  let armor = 0;
  let defense = 0;
  let magicBonus = 0;
  let healingBonus = 0;
  let manaBonus = 0;
  let ringAttack = 0;

  for (const slot of Object.keys(char.equipment || {}) as EquipSlot[]) {
    const id = char.equipment[slot];
    if (!id) continue;
    const def = ITEMS[id];
    if (!def) continue;
    if (def.armor) armor += def.armor;
    if (def.magicBonus) magicBonus += def.magicBonus;
    if (def.healingBonus) healingBonus += def.healingBonus;
    if (def.manaBonus) manaBonus += def.manaBonus;
    if (slot === 'shield' && def.defense) defense += def.defense;
    if ((slot === 'ring' || slot === 'amulet') && def.attack) ringAttack += def.attack;
    if (slot === 'weapon' && def.defense) defense += Math.round(def.defense * 0.45);
  }

  let ammoBonus = 0;
  let ammoElement: DamageElement | undefined;
  if (weapon?.usesAmmo) {
    const neededSub = weapon.usesAmmo;
    if (ammo?.subType === neededSub && ammo.attack) {
      ammoBonus = ammo.attack;
      ammoElement = ammo.element;
    } else if (shield?.subType === neededSub && shield.attack) {
      ammoBonus = shield.attack;
      ammoElement = shield.element;
    } else if (char.backpack) {
      const bagAmmo = char.backpack.find((s) => ITEMS[s.itemId]?.subType === neededSub);
      if (bagAmmo && ITEMS[bagAmmo.itemId]?.attack) {
        ammoBonus = ITEMS[bagAmmo.itemId].attack!;
        ammoElement = ITEMS[bagAmmo.itemId].element;
      }
    }
  }

  return {
    attack: (weapon?.attack ?? 14) + ammoBonus + ringAttack,
    defense,
    armor,
    magicBonus,
    healingBonus,
    manaBonus,
    element: weapon?.element || ammoElement || 'physical',
    range: weapon?.range ?? voc.attackRange,
    twoHanded: Boolean(weapon?.twoHanded),
    weaponSubtype: weapon?.subType || 'sword',
    ammoBonus,
  };
}

export function createStarterCharacter(
  ownerUid: string,
  name: string,
  vocation: VocationId,
  appearance?: CharacterAppearance
): CharacterData {
  const voc = VOCATIONS[vocation];
  const equipment: EquipmentMap = {
    weapon: voc.startingWeapon,
    armor: voc.startingArmor,
    legs: 'plate_legs',
    boots: 'leather_boots',
    head: 'leather_helmet',
    backpack: 'leather_backpack',
  };
  let ammoCount = 0;
  if (voc.startingShield) {
    equipment.shield = voc.startingShield;
  } else if (vocation === 'paladin') {
    equipment.ammo = 'arrows';
    ammoCount = 20;
  }
  const skills: SkillMap = {
    magic: { level: vocation === 'sorcerer' || vocation === 'druid' ? 5 : 1, progress: 0 },
    sword: { level: vocation === 'knight' ? 14 : 10, progress: 0 },
    axe: { level: 10, progress: 0 },
    club: { level: 10, progress: 0 },
    distance: { level: vocation === 'paladin' ? 15 : 10, progress: 0 },
    shielding: { level: vocation === 'knight' ? 14 : 10, progress: 0 },
    fishing: { level: 10, progress: 0 },
  };
  const quests: Record<string, QuestProgress> = {};
  for (const q of QUESTS) {
    quests[q.id] = {
      kills: 0,
      claimed: false,
      status: 'available',
      stepIndex: 0,
      stepProgress: 0,
    };
  }
  const starterBackpack: BackpackSlot[] = [
    { uid: 'bp-hp-1', itemId: 'health_potion', qty: 6 },
    { uid: 'bp-mp-1', itemId: 'mana_potion', qty: 6 },
    { uid: 'bp-food-1', itemId: 'bread', qty: 3 },
    { uid: 'bp-rod-1', itemId: 'fishing_rod', qty: 1 },
  ];
  if (vocation === 'paladin') {
    starterBackpack.push({ uid: 'bp-arr-1', itemId: 'arrows', qty: 40 });
  }
  return {
    id: ownerUid,
    ownerUid,
    name: name.trim().slice(0, 24) || 'Adventurer',
    vocation,
    level: 1,
    xp: 0,
    hp: voc.baseHp,
    maxHp: voc.baseHp,
    mp: voc.baseMp,
    maxMp: voc.baseMp,
    soul: 100,
    maxSoul: 100,
    feedSeconds: DEFAULT_INITIAL_FEED_SECONDS,
    gold: 150,
    bankGold: 0,
    blessings: 0,
    skills,
    equipment,
    ammoCount,
    backpack: starterBackpack,
    depot: [],
    quests,
    zone: 'eldoria',
    posX: 3,
    posZ: 5,
    guildId: '',
    appearance: sanitizeAppearance(appearance, vocation),
    dailyStreak: 0,
    lastDailyClaimDate: '',
    runeMigrationVersion: CURRENT_RUNE_MIGRATION_VERSION,
    runeCompensationNotice: null,
  };
}

// Network / Authoritative State Interfaces
export interface NetworkPlayer {
  id: string;
  name: string;
  vocation: VocationId;
  level: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  x: number;
  z: number;
  rotY: number;
  moving: boolean;
  zone: ZoneId;
  floor?: FloorId;
  pvpEnabled: boolean;
  skull: SkullTier;
  skullUntil?: number;
  respawnProtectedUntil?: number;
  inCombat?: boolean;
  disconnected?: boolean;
  partyId: string | null;
  guildId: string;
  guildTag?: string;
  weaponId?: string;
  shieldId?: string;
  armorId?: string;
  headId?: string;
  legsId?: string;
  bootsId?: string;
  amuletId?: string;
  ringId?: string;
  backpackId?: string;
  ammoId?: string;
  appearance?: CharacterAppearance;
  hasteUntil: number;
  manaShieldUntil: number;
  conditions?: ActiveCondition[];
  chaseMode?: 'follow' | 'stand';
  autoTargetNext?: boolean;
}

export interface NetworkMonster {
  id: string;
  templateId: string;
  name: string;
  level: number;
  zone: ZoneId;
  floor?: FloorId;
  isBoss?: boolean;
  hp: number;
  maxHp: number;
  x: number;
  z: number;
  rotY: number;
  state: 'idle' | 'chase' | 'attack' | 'dead';
  targetPlayerId: string | null;
}

export interface WorldLootItem {
  uid?: string;
  itemId: string;
  qty: number;
}

export interface WorldLootBag {
  id: string;
  x: number;
  z: number;
  floor?: FloorId;
  gold: number;
  items: WorldLootItem[];
  monsterName: string;
  ownerId: string | null;
  createdAt?: number;
  expiresAt: number;
  hasRare?: boolean;
  isDroppedItem?: boolean;
  isPlayerCorpse?: boolean;
  isDecorated?: boolean;
  droppedItemId?: string;
  droppedByName?: string;
  persistenceState?: 'persistent' | 'ephemeral';
}

export interface DeathSummary {
  killerName: string;
  xpLost: number;
  skillLossPct: number;
  skillsDropped: string[];
  droppedItems: { itemId: string; name: string; qty: number }[];
  droppedGold?: number;
  amuletOfLossUsed?: boolean;
  amuletOfSafeguardUsed?: boolean;
  bagCreated?: boolean;
  isPvpDeath?: boolean;
  blessingsUsed: number;
  remainingBlessings: number;
  respawnX: number;
  respawnZ: number;
}

export function resolveDeathAmuletProtection(amuletItemId?: string | null): {
  protected: boolean;
  amuletOfLossUsed: boolean;
  amuletOfSafeguardUsed: boolean;
  consumedItemId: 'amulet_of_loss' | 'amulet_of_safeguard' | null;
} {
  if (amuletItemId === 'amulet_of_safeguard') {
    return {
      protected: true,
      amuletOfLossUsed: false,
      amuletOfSafeguardUsed: true,
      consumedItemId: 'amulet_of_safeguard',
    };
  }
  if (amuletItemId === 'amulet_of_loss') {
    return {
      protected: true,
      amuletOfLossUsed: true,
      amuletOfSafeguardUsed: false,
      consumedItemId: 'amulet_of_loss',
    };
  }
  return {
    protected: false,
    amuletOfLossUsed: false,
    amuletOfSafeguardUsed: false,
    consumedItemId: null,
  };
}

export interface NpcDialoguePacket {
  npcId: string;
  npcName: string;
  npcRole: string;
  npcZone?: string;
  reply: string;
  keywords: string[];
  actionHint?: 'open_shop' | 'open_bank' | 'open_depot' | 'ship_travel';
  isShipCaptain?: boolean;
  shipDestination?: string;
  shipDestinationName?: string;
  shipDestinations?: {
    id: 'eldoria_harbor' | 'port_solis' | 'aetherport' | 'frozen_harbor' | 'aurelion' | 'sylvaris' | 'azrakar' | 'frosthaven' | 'dreadmoor';
    name: string;
    subtitle?: string;
    fee: number;
    premiumRequired?: boolean;
    locked?: boolean;
  }[];
  shipTravelFee?: number;
  blessingCost?: number;
  currentBlessings?: number;
}

export interface CombatEffectEvent {
  id: string;
  kind: 'hit' | 'projectile' | 'aoe' | 'heal' | 'levelup' | 'skillup';
  floor?: FloorId;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  element: DamageElement;
  amount?: number;
  text?: string;
  radius?: number;
  targetId?: string;
  combatSource?: 'player_hit' | 'monster_hit' | 'heal' | 'system';
  weaponCategory?: 'sword' | 'axe' | 'club' | 'bow' | 'wand';
  attackerTemplateId?: string;
  isCrit?: boolean;
  blocked?: boolean;
  armorTier?: 'cloth' | 'leather' | 'plate';
  spellId?: string;
  isKill?: boolean;
}

export interface ChatMessage {
  id: string;
  channel: 'global' | 'local' | 'trade' | 'party' | 'guild' | 'combat' | 'system';
  sender: string;
  senderId?: string;
  isSpellWords?: boolean;
  text: string;
  timestamp: number;
}

export interface PartyState {
  id: string;
  leaderId: string;
  members: { id: string; name: string; vocation: VocationId; level: number; hp: number; maxHp: number }[];
  sharedXp: boolean;
}

export interface TradeSession {
  id: string;
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  fromGold: number;
  toGold: number;
  fromItemUid: string | null;
  fromItemId: string | null;
  fromItemQty?: number;
  toItemUid: string | null;
  toItemId: string | null;
  toItemQty?: number;
  fromAccepted: boolean;
  toAccepted: boolean;
}

export interface TradeHistoryEntry {
  id: string;
  timestamp: number;
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  fromGold: number;
  toGold: number;
  fromItemId: string | null;
  fromItemQty: number;
  fromItemUid: string | null;
  toItemId: string | null;
  toItemQty: number;
  toItemUid: string | null;
}

export const RARITY_COLORS: Record<ItemRarity, string> = {
  common: '#cbd5e1',
  uncommon: '#34d399',
  rare: '#60a5fa',
  epic: '#c084fc',
  legendary: '#f97316',
};

export interface DailyRewardTier {
  cycleDay: number;
  gold: number;
  items: { itemId: string; qty: number }[];
}

export interface DailyLoginRewardPacket {
  streak: number;
  cycleDay: number;
  gold: number;
  items: { itemId: string; name: string; qty: number }[];
  claimDate: string;
}

export const DAILY_REWARD_SCHEDULE: DailyRewardTier[] = [
  { cycleDay: 1, gold: 25, items: [{ itemId: 'health_potion', qty: 2 }] },
  { cycleDay: 2, gold: 35, items: [{ itemId: 'mana_potion', qty: 2 }] },
  { cycleDay: 3, gold: 50, items: [{ itemId: 'rat_meat', qty: 3 }] },
  { cycleDay: 4, gold: 65, items: [{ itemId: 'health_potion', qty: 2 }, { itemId: 'mana_potion', qty: 2 }] },
  { cycleDay: 5, gold: 80, items: [{ itemId: 'health_potion', qty: 3 }] },
  { cycleDay: 6, gold: 100, items: [{ itemId: 'greater_health_potion', qty: 1 }, { itemId: 'mana_potion', qty: 2 }] },
  {
    cycleDay: 7,
    gold: 150,
    items: [
      { itemId: 'health_potion', qty: 3 },
      { itemId: 'mana_potion', qty: 3 },
    ],
  },
];

export function getUtcDateKey(ts = Date.now()): string {
  const d = new Date(ts);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getPreviousUtcDateKey(dateKey: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return '';
  const ms = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return getUtcDateKey(ms - 86_400_000);
}

export function sanitizeDailyClaimDate(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : '';
}

export function getDailyRewardForStreak(streak: number): DailyRewardTier {
  const normalized = Math.max(1, Math.floor(streak));
  const idx = (normalized - 1) % DAILY_REWARD_SCHEDULE.length;
  return DAILY_REWARD_SCHEDULE[idx];
}

export function isNonCombatExcludedItem(def: ItemDef): boolean {
  return (
    def.category === 'loot' ||
    def.category === 'tool' ||
    def.category === 'backpack' ||
    def.subType === 'loot'
  );
}

export function isFoodItem(def: ItemDef | undefined | null): boolean {
  return Boolean(def && typeof def.feedDurationSec === 'number' && def.feedDurationSec > 0);
}

export function getEffectiveFeedSeconds(char: { feedSeconds?: number } | null | undefined): number {
  if (!char || typeof char.feedSeconds !== 'number' || !Number.isFinite(char.feedSeconds)) {
    return DEFAULT_INITIAL_FEED_SECONDS;
  }
  return Math.max(0, Math.min(MAX_FEED_SECONDS, Math.floor(char.feedSeconds)));
}

export function formatFeedDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function isJunkItem(def: ItemDef): boolean {
  // Consumables, potions, food are vital functional items, never junk
  if (
    def.category === 'potion' ||
    def.subType === 'consumable' ||
    isFoodItem(def) ||
    (def.healHp && def.healHp > 0) ||
    (def.healMp && def.healMp > 0)
  ) {
    return false;
  }
  // Ammunition (arrows and bolts) are essential ranged combat items
  if (def.subType === 'arrow' || def.subType === 'bolt') {
    return false;
  }
  // Functional equipment has attack, defense, armor, or magic bonuses
  const hasCombatStats =
    (def.attack && def.attack > 0) ||
    (def.defense && def.defense > 0) ||
    (def.armor && def.armor > 0) ||
    (def.magicBonus && def.magicBonus > 0) ||
    (def.healingBonus && def.healingBonus > 0) ||
    (def.manaBonus && def.manaBonus > 0);

  if (hasCombatStats && !isNonCombatExcludedItem(def)) {
    return false;
  }

  return true;
}

export function isLevelAppropriateLoot(tpl: MonsterTemplate, def: ItemDef): boolean {
  // Potions and food can drop from any monster, high tier potions require level >= 6
  if (def.category === 'potion' || def.subType === 'consumable' || isFoodItem(def)) {
    if (def.healHp && def.healHp >= 300 && tpl.level < 6) return false;
    if (def.healMp && def.healMp >= 200 && tpl.level < 6) return false;
    return true;
  }

  // Exclude non-combat items from combat loot
  if (isNonCombatExcludedItem(def)) return false;

  const itemMinLevel = def.minLevel ?? 1;

  // Level ceiling: standard monsters drop up to level + 2; bosses drop up to level + 4
  const maxAllowedLevel = tpl.isBoss ? tpl.level + 4 : tpl.level + 2;
  if (itemMinLevel > maxAllowedLevel) {
    return false;
  }

  // Rarity gating:
  // Legendary (e.g. Dragon Slayer, Sovereign Warbow): requires high-level monsters (18+) or bosses (15+)
  if (def.rarity === 'legendary') {
    return tpl.isBoss ? tpl.level >= 15 : tpl.level >= 18;
  }

  // Epic (e.g. Arbalest of Dawn, Celestial Paladin Mail, Boots of Haste): requires level >= 10 (or boss >= 8)
  if (def.rarity === 'epic') {
    return tpl.isBoss ? tpl.level >= 8 : tpl.level >= 10;
  }

  // Rare (e.g. Knight Armor, Heavy War Hammer): requires level >= 5 (or boss >= 3)
  if (def.rarity === 'rare') {
    return tpl.isBoss ? tpl.level >= 3 : tpl.level >= 5;
  }

  return true;
}


