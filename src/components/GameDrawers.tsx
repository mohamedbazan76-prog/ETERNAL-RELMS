import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Backpack,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Coins,
  Compass,
  Footprints,
  Landmark,
  Layers,
  Lock,
  MessageCircle,
  Save,
  Scale,
  ScrollText,
  Settings,
  Shield,
  ShoppingBag,
  Skull,
  Sliders,
  Sparkles,
  Swords,
  Trash2,
  Users,
  Vault,
  Volume2,
  VolumeX,
  X,
  Ban,
  Crosshair,
  Eye,
  EyeOff,
  Filter,
  Heart,
  Utensils,
  Wifi,
  Zap,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { TransportMode } from '../shared/reconnectPolicy';
import type { NameplateMode, NameplateSettings } from '../game/nameplateRenderer';
import type {
  BloodMode,
  CombatImpactStyle,
  EffectsIntensity,
  ManualGraphicsSettings,
  MonsterStyle,
  ResolutionScaleOption,
  ScreenShakeMode,
  ViewDistanceOption,
  WaterQuality,
} from '../game/graphicsSettings';
import { canSellInventoryItem, isUnsellableOrJunkItem } from '../server/joinSanitizer.ts';
import { isItemAllowedInNpcShop } from '../shared/shopPolicy';
import { formatSkillBonusLabel } from '../shared/skillConfig';
import { computePlayerCombatStats } from '../shared/tibiaCombat';
import { canFitItemsInList } from '../shared/inventoryOps';
import {
  CAMERA_ZOOM_DEFAULT_DIST,
  CAMERA_ZOOM_MAX_DIST,
  CAMERA_ZOOM_MIN_DIST,
  CONDITION_META,
  ITEMS,
  PVP_CONFIG,
  QUESTS,
  RARITY_COLORS,
  SPELLS,
  VOCATIONS,
  canEquipItem,
  computeCarriedWeight,
  computeCombatStats,
  formatFeedDuration,
  getActiveQuestStep,
  isFoodItem,
  isJunkItem,
  isNonCombatExcludedItem,
  getItemSellValue,
  getMaxBackpackSlots,
  getMaxCapacity,
  isHighRarity,
  isInSafeZone,
  normalizeFloor,
  normalizeQuestProgress,
  xpForLevel,
  type ActiveCondition,
  type CameraSettings,
  type CharacterData,
  type EffectsQuality,
  type EquipSlot,
  type FloorId,
  type FpsCapOption,
  type GraphicsQuality,
  type ItemDef,
  type NetworkPlayer,
  type PartyState,
  type SkillKey,
  type SkullTier,
  type TradeSession,
} from '../shared/gameData';
import { WORLD_NPCS } from '../shared/worldGrid';
import { soundEngine } from '../game/audio';
import {
  createGuild,
  joinGuild,
  kickGuildMember,
  leaveGuild,
  listGuildMembers,
  listGuilds,
  updateGuildMemberRank,
  type GuildMemberRecord,
  type GuildRecord,
} from '../services/firebase';
import {
  ExpansionQuestsAndEventsPanel,
  HousingAndDecorPanel,
  PremiumSanctumPanel,
} from './ExpansionRealmsPanels';
import { ItemIcon } from './ItemIcon';
import { PWAInstallButton } from './PWAInstallButton';
import type { AudioSettings } from '../game/audio';
import {
  AVAILABLE_POTION_IDS,
  getHudPotionElementId,
  type HudElementId,
  type HudElementLayout,
  type HudLayoutState,
  type HudWindowId,
} from '../game/hudLayout';
import { HudWindow } from './HudWindow';
import { useUniversalDrag } from './UniversalDragContext';

export type DrawerTab =
  | 'inventory'
  | 'equipment'
  | 'backpack'
  | 'shop'
  | 'vault'
  | 'skills'
  | 'quests'
  | 'social'
  | 'settings'
  | null;

export type DropItemTarget =
  | { source: 'bag'; uid: string; qty?: number; targetX?: number; targetZ?: number }
  | { source: 'equip'; slot: EquipSlot; targetX?: number; targetZ?: number };

interface GameDrawersProps {
  activeTab: DrawerTab;
  onClose: () => void;
  onCloseWindow?: (winId: HudWindowId) => void;
  onSelectTab: (tab: DrawerTab) => void;
  hudLayout: HudLayoutState;
  editHudMode: boolean;
  selectedHudId: HudElementId | null;
  onSelectHudId: (id: HudElementId | null) => void;
  onBringToFront: (id: HudElementId) => void;
  onUpdateHudLayout: (id: HudElementId, patch: Partial<HudElementLayout>) => void;
  onResetHudElement: (id: HudElementId) => void;
  onToggleEditHud: () => void;
  onResetAllHud: () => void;
  character: CharacterData;
  selfId: string;
  user: User | null;
  onlinePlayers: NetworkPlayer[];
  party: PartyState | null;
  trade: TradeSession | null;
  pvpEnabled: boolean;
  skull: SkullTier;
  skullUntil: number;
  pvpFrags: { last24h: number; last7d: number };
  combatLockUntil: number;
  respawnProtectedUntil: number;
  conditions?: ActiveCondition[];
  serverClockOffsetMs?: number;
  graphicsQuality: GraphicsQuality;
  recommendedQuality: GraphicsQuality;
  cinematicRendering: boolean;
  effectsQuality: EffectsQuality;
  effectsAutoReduced?: boolean;
  fpsCap: FpsCapOption;
  autoScaleStage?: string;
  manualGraphics?: ManualGraphicsSettings;
  onUpdateManualGraphics?: (patch: Partial<ManualGraphicsSettings>) => void;
  showPerfMonitor: boolean;
  cameraSettings: CameraSettings;
  soundEnabled: boolean;
  audioSettings: AudioSettings;
  chaseMode: 'follow' | 'stand';
  autoTargetNext: boolean;
  showDamageNumbers: boolean;
  autoPotionEnabled?: boolean;
  autoPotionHpPct?: number;
  autoPotionMpEnabled?: boolean;
  autoPotionMpPct?: number;
  nameplateSettings: NameplateSettings;
  hasPortalAccount?: boolean;
  premiumStatus?: import('../shared/housingPremium').PremiumStatusSnapshot | null;
  saveStatus: string;
  trackedQuestId: string | null;
  playerX: number;
  playerZ: number;
  playerFloor: FloorId;
  onUseItem: (uid: string) => void;
  onEquipItem?: (uid: string, targetSlot: EquipSlot) => void;
  onUnequip: (slot: EquipSlot) => void;
  onDropItem: (target: DropItemTarget) => void;
  onSplitStack: (uid: string, qty?: number) => void;
  onMoveBackpackSlot: (fromUid: string, toUid?: string, toIndex?: number) => void;
  onBuyItem: (itemId: string, qty?: number) => void;
  onSellItem: (
    uid: string,
    opts?: { source?: 'bag' | 'equip'; slot?: EquipSlot; qty?: number; sellToken?: string }
  ) => void;
  onSellAllJunk?: () => void;
  onBankDeposit: (amount: number) => void;
  onBankWithdraw: (amount: number) => void;
  onDepotDeposit: (uid: string, qty?: number) => void;
  onDepotWithdraw: (uid: string, qty?: number) => void;
  onMoveDepotSlot?: (fromUid: string, toUid?: string, toIndex?: number) => void;
  hotbarSlots?: (string | null)[];
  onAssignHotbarSlot?: (slotIndex: number, itemId: string) => void;
  dragActionBridgeRef?: React.MutableRefObject<{
    requestDrop: (target: DropItemTarget, itemId: string, qty?: number) => void;
    requestSell: (
      source: 'bag' | 'equip',
      uid: string,
      slot: EquipSlot | undefined,
      itemId: string,
      qty: number
    ) => void;
  } | null>;
  onAcceptQuest: (questId: string) => void;
  onTrackQuest: (questId: string | null) => void;
  onWalkToQuest: (x: number, z: number) => void;
  onInteractNpc: (npcId: string) => void;
  onClaimQuest: (questId: string) => void;
  onCastSpell?: (spellId: string) => void;
  onTogglePvp: () => void;
  onPartyInvite: (targetId: string) => void;
  onPartyLeave: () => void;
  onPartyToggleShared: () => void;
  onTradeRequest: (targetId: string) => void;
  onTradeOffer: (tradeId: string, gold: number, itemUid: string | null, qty?: number) => void;
  onTradeAccept: (tradeId: string) => void;
  onTradeCancel: (tradeId: string) => void;
  onTargetPlayer: (targetId: string) => void;
  onGuildChanged: (guildId: string, guildTag: string) => void;
  onQualityChange: (q: GraphicsQuality) => void;
  onCinematicRenderingChange: (enabled: boolean) => void;
  onEffectsQualityChange: (q: EffectsQuality) => void;
  onFpsCapChange: (cap: FpsCapOption) => void;
  onTogglePerfMonitor: () => void;
  onUpdateCameraSettings: (patch: Partial<CameraSettings>) => void;
  onResetCameraDefaults: () => void;
  onToggleSound: () => void;
  onUpdateAudioSettings: (patch: Partial<AudioSettings>) => void;
  onToggleChaseMode: () => void;
  onToggleAutoTargetNext: () => void;
  onToggleDamageNumbers: () => void;
  onUpdateAutoPotionPrefs?: (patch: {
    autoPotionEnabled?: boolean;
    autoPotionHpPct?: number;
    autoPotionMpEnabled?: boolean;
    autoPotionMpPct?: number;
  }) => void;
  onUpdateNameplateSettings: (patch: Partial<NameplateSettings>) => void;
  onManualSave: () => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSwitchHero: () => void;
  onOpenConnectionTest?: () => void;
  onEnableLowGraphics?: () => void;
  rtMode?: TransportMode;
  rtPingMs?: number;
  rtKbPerSec?: number;
  socialSubTabHint?: { mode: 'social' | 'housing' | 'premium'; nonce: number } | null;
}

const CLASSIC_EQUIP_COLUMNS: {
  left: { slot: EquipSlot; label: string }[];
  center: { slot: EquipSlot; label: string }[];
  right: { slot: EquipSlot; label: string }[];
} = {
  left: [
    { slot: 'amulet', label: 'Necklace' },
    { slot: 'weapon', label: 'Weapon' },
    { slot: 'ring', label: 'Ring' },
  ],
  center: [
    { slot: 'head', label: 'Helmet' },
    { slot: 'armor', label: 'Armor' },
    { slot: 'legs', label: 'Legs' },
    { slot: 'boots', label: 'Boots' },
  ],
  right: [
    { slot: 'backpack', label: 'Backpack' },
    { slot: 'shield', label: 'Shield' },
    { slot: 'ammo', label: 'Ammo' },
  ],
};

const EmptySlotSilhouette: React.FC<{ slot: EquipSlot; blocked?: boolean }> = ({ slot, blocked }) => {
  const stroke = blocked ? '#78572a' : '#475569';
  const fill = blocked ? 'rgba(120, 87, 42, 0.14)' : 'rgba(71, 85, 105, 0.16)';
  switch (slot) {
    case 'amulet':
      return (
        <svg viewBox="0 0 36 36" className="h-7 w-7 opacity-75" aria-hidden="true">
          <path d="M11 8 Q18 16 25 8" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <polygon points="18,16 22,22 18,28 14,22" fill={fill} stroke={stroke} strokeWidth="1.5" />
        </svg>
      );
    case 'head':
      return (
        <svg viewBox="0 0 36 36" className="h-7 w-7 opacity-75" aria-hidden="true">
          <path d="M10 24 V16 C10 10.5 13.5 7 18 7 C22.5 7 26 10.5 26 16 V24 L22 27 H14 Z" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <path d="M13 17 H23 M18 17 V24" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'backpack':
      return (
        <svg viewBox="0 0 36 36" className="h-7 w-7 opacity-75" aria-hidden="true">
          <path d="M14 10 V8 C14 6.8 15.8 6 18 6 C20.2 6 22 6.8 22 8 V10" fill="none" stroke={stroke} strokeWidth="1.5" />
          <rect x="9" y="10" width="18" height="19" rx="4" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <path d="M9 17 Q18 20 27 17" fill="none" stroke={stroke} strokeWidth="1.4" />
          <rect x="16" y="17" width="4" height="4" rx="1" fill="none" stroke={stroke} strokeWidth="1.3" />
        </svg>
      );
    case 'weapon':
      return (
        <svg viewBox="0 0 36 36" className="h-7 w-7 opacity-75" aria-hidden="true">
          <path d="M26 7 L28 9 L16 21 L14 19 Z" fill={fill} stroke={stroke} strokeWidth="1.4" />
          <line x1="11" y1="18" x2="18" y2="25" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
          <line x1="13" y1="22" x2="8" y2="27" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="7.5" cy="27.5" r="1.6" fill={stroke} />
        </svg>
      );
    case 'armor':
      return (
        <svg viewBox="0 0 36 36" className="h-7 w-7 opacity-75" aria-hidden="true">
          <path d="M13 8 L8 12 L10 18 L12 17 V28 H24 V17 L26 18 L28 12 L23 8 Q18 11 13 8 Z" fill={fill} stroke={stroke} strokeWidth="1.5" strokeLinejoin="round" />
          <line x1="18" y1="11" x2="18" y2="28" stroke={stroke} strokeWidth="1.1" strokeDasharray="2 2" />
        </svg>
      );
    case 'shield':
      return (
        <svg viewBox="0 0 36 36" className="h-7 w-7 opacity-75" aria-hidden="true">
          <path d="M9 9 H27 V18 C27 24 22 28 18 30 C14 28 9 24 9 18 Z" fill={fill} stroke={stroke} strokeWidth="1.5" strokeLinejoin="round" />
          <circle cx="18" cy="17" r="2.8" fill="none" stroke={stroke} strokeWidth="1.3" />
        </svg>
      );
    case 'ring':
      return (
        <svg viewBox="0 0 36 36" className="h-7 w-7 opacity-75" aria-hidden="true">
          <circle cx="18" cy="20" r="7.5" fill="none" stroke={stroke} strokeWidth="2.2" />
          <polygon points="18,9 21.5,12.5 18,15.5 14.5,12.5" fill={fill} stroke={stroke} strokeWidth="1.4" />
        </svg>
      );
    case 'legs':
      return (
        <svg viewBox="0 0 36 36" className="h-7 w-7 opacity-75" aria-hidden="true">
          <path d="M11 8 H25 L24 28 H19.5 L18 17 L16.5 28 H12 Z" fill={fill} stroke={stroke} strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      );
    case 'ammo':
      return (
        <svg viewBox="0 0 36 36" className="h-7 w-7 opacity-75" aria-hidden="true">
          <line x1="12" y1="26" x2="24" y2="10" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <polygon points="25.5,8.5 24.5,13 21,10" fill={stroke} />
          <line x1="16" y1="28" x2="26" y2="15" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" />
          <polygon points="27,13.5 26,17.5 23,15" fill={stroke} />
          <line x1="10" y1="22" x2="19" y2="10" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'boots':
      return (
        <svg viewBox="0 0 36 36" className="h-7 w-7 opacity-75" aria-hidden="true">
          <path d="M10 10 H16 V22 H19 V26 H9 V22 L10 20 Z" fill={fill} stroke={stroke} strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M20 10 H26 V20 L27 22 V26 H17 V22 H20 Z" fill={fill} stroke={stroke} strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      );
  }
};

type ShopCategory = 'all' | 'weapons' | 'armor' | 'consumables';

const SHOP_STOCK = [
  // Consumables, Food & Ammo
  'bread',
  'brown_bread',
  'apple',
  'blueberry',
  'plum',
  'meat',
  'ham',
  'fish',
  'cooked_fish',
  'brown_mushroom',
  'red_mushroom',
  'health_potion',
  'greater_health_potion',
  'mana_potion',
  'greater_mana_potion',
  'arrows',
  'piercing_arrows',
  'sunfire_arrows',
  'bolts',
  'silver_bolts',
  'adamant_bolts',
  'fishing_rod',
  'shovel',
  'rope',
  // Backpacks
  'leather_backpack',
  'expedition_backpack',
  'dragonhide_backpack',
  // Swords & Daggers
  'dagger',
  'short_sword',
  'long_sword',
  'spike_sword',
  'steel_sword',
  'two_handed_sword',
  'knight_sword',
  'bright_sword',
  'corsair_cutlass',
  'vampire_fangblade',
  // Axes & Clubs
  'hand_axe',
  'battle_axe',
  'dwarven_axe',
  'steel_axe',
  'two_handed_axe',
  'minotaur_executioner',
  'wooden_club',
  'iron_hammer',
  'morning_star',
  'battle_hammer',
  'skull_staff',
  // Paladin Ranged, Spears & Throwing Weapons
  'hunting_spear',
  'royal_throwing_knives',
  'elven_javelin',
  'enchanted_shuriken',
  'bow',
  'elvish_bow',
  'crossbow',
  'composite_hornbow',
  'arbalest_of_dawn',
  'windforce_longbow',
  'sovereign_warbow',
  'starlight_crossbow',
  // Mage & Druid Wands, Rods & Staves
  'wand_of_vortex',
  'ember_wand',
  'astral_staff',
  'wand_of_inferno',
  'chronoweaver_wand',
  'glacial_wand',
  'voidfire_archstaff',
  'snakebite_rod',
  'elderbranch_staff',
  'verdant_rod',
  'hailstorm_rod',
  'frostbloom_staff',
  'yggdrasil_staff',
  // Shields
  'wooden_shield',
  'iron_shield',
  'steel_shield',
  'dwarven_shield',
  'knight_shield',
  'dragon_shield',
  'aegis_tower_shield',
  // Class Headgear (Knight, Mage, Druid, Paladin)
  'leather_helmet',
  'iron_helmet',
  'steel_helmet',
  'crown_helmet',
  'knight_helmet',
  'sovereign_helm',
  'scholar_hat',
  'arcane_diadem',
  'crown_of_embers',
  'antler_circlet',
  'moonleaf_hood',
  'sovereign_flora_crown',
  'ranger_hood',
  'marksman_helmet',
  // Class Armor & Robes
  'leather_armor',
  'studded_armor',
  'chain_armor',
  'scale_armor',
  'plate_armor',
  'blue_robe',
  'apprentice_robe',
  'pyromancer_robe',
  'astral_sovereign_mantle',
  'mossweave_robe',
  'grovekeeper_vestment',
  'elderfang_mantle',
  'ranger_scale_hauberk',
  'celestial_hunter_mail',
  'knight_armor',
  'sovereign_plate',
  // Class Legs & Boots
  'leather_legs',
  'plate_legs',
  'manaweave_legs',
  'grove_legs',
  'hunter_greaves',
  'knight_legs',
  'sovereign_greaves',
  'leather_boots',
  'steel_boots',
  'astral_boots',
  'grove_boots',
  'swiftwind_boots',
  'boots_of_haste',
  'sovereign_sabatons',
  // Amulets & Rings (All Classes)
  'amulet_of_loss',
  'amulet_of_safeguard',
  'wolf_tooth_amulet',
  'platinum_amulet',
  'manaheart_amulet',
  'spiritjade_amulet',
  'quiverfang_amulet',
  'silver_ring',
  'power_ring',
  'ring_of_healing',
  'spellfire_ring',
  'lifebloom_ring',
  'eagle_eye_ring',
];

function formatDurationMs(ms: number): string {
  if (ms <= 0) return '0s';
  const totalSec = Math.ceil(ms / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function getSkullLabel(tier: SkullTier): {
  label: string;
  textClass: string;
  badgeClass: string;
  iconClass: string;
} {
  if (tier === 'black') {
    return {
      label: 'Black Skull',
      textClass: 'text-purple-300',
      badgeClass: 'border-purple-500/60 bg-purple-950/50 text-purple-200',
      iconClass: 'text-purple-300 fill-zinc-950',
    };
  }
  if (tier === 'red') {
    return {
      label: 'Red Skull',
      textClass: 'text-red-400',
      badgeClass: 'border-red-500/60 bg-red-950/50 text-red-200',
      iconClass: 'text-red-500',
    };
  }
  if (tier === 'white') {
    return {
      label: 'White Skull',
      textClass: 'text-white',
      badgeClass: 'border-slate-300/60 bg-slate-800/80 text-white',
      iconClass: 'text-white',
    };
  }
  return {
    label: 'None',
    textClass: 'text-emerald-300',
    badgeClass: 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200',
    iconClass: 'text-slate-500',
  };
}

const SKILL_LIST: { key: SkillKey; label: string }[] = [
  { key: 'magic', label: 'Magic Level' },
  { key: 'sword', label: 'Sword Fighting' },
  { key: 'axe', label: 'Axe Fighting' },
  { key: 'club', label: 'Club Fighting' },
  { key: 'distance', label: 'Distance Fighting' },
  { key: 'shielding', label: 'Shielding' },
  { key: 'fishing', label: 'Fishing' },
];

export const GameDrawers: React.FC<GameDrawersProps> = React.memo((props) => {
  const {
    onClose,
    character,
    user,
    hudLayout,
    editHudMode,
    selectedHudId,
    onSelectHudId,
    onBringToFront,
    onUpdateHudLayout,
    onResetHudElement,
  } = props;

  const isWinInventoryOpen = Boolean(hudLayout.items.win_inventory?.open);
  const isWinEquipmentOpen = Boolean(hudLayout.items.win_equipment?.open);
  const isWinBackpackOpen = Boolean(hudLayout.items.win_backpack?.open);
  const isWinSkillsOpen = Boolean(hudLayout.items.win_skills?.open);
  const isWinQuestsOpen = Boolean(hudLayout.items.win_quests?.open);
  const isWinShopOpen = Boolean(hudLayout.items.win_shop?.open);
  const isWinVaultOpen = Boolean(hudLayout.items.win_vault?.open);
  const isWinSocialOpen = Boolean(hudLayout.items.win_social?.open);
  const isWinSettingsOpen = Boolean(hudLayout.items.win_settings?.open);
  const anyInventoryWinOpen = isWinInventoryOpen || isWinEquipmentOpen || isWinBackpackOpen;
  const anyTimerWinOpen = anyInventoryWinOpen || isWinSkillsOpen || isWinSocialOpen;
  const anyWindowOpen =
    anyInventoryWinOpen ||
    isWinSkillsOpen ||
    isWinQuestsOpen ||
    isWinShopOpen ||
    isWinVaultOpen ||
    isWinSocialOpen ||
    isWinSettingsOpen;

  const closeWindow = (winId: HudWindowId) => {
    if (props.onCloseWindow) {
      props.onCloseWindow(winId);
    } else {
      onUpdateHudLayout(winId, { open: false });
    }
  };

  // Guild state (loaded from Firestore when Social tab is open & user signed in)
  const [guilds, setGuilds] = useState<GuildRecord[]>([]);
  const [guildMembers, setGuildMembers] = useState<GuildMemberRecord[]>([]);
  const [guildName, setGuildName] = useState('');
  const [guildTag, setGuildTag] = useState('');
  const [guildDesc, setGuildDesc] = useState('');
  const [guildStatus, setGuildStatus] = useState<string | null>(null);
  const [guildLoading, setGuildLoading] = useState(false);

  // Bank gold input
  const [bankAmountInput, setBankAmountInput] = useState(100);

  // Trade local inputs
  const [tradeGoldInput, setTradeGoldInput] = useState(0);
  const [tradeItemUid, setTradeItemUid] = useState<string>('');
  const [tradeQtyInput, setTradeQtyInput] = useState(1);

  // Selected quest & expansion subtabs
  const [selectedQuestId, setSelectedQuestId] = useState<string>(
    props.trackedQuestId || QUESTS[0].id
  );
  const [questWinMode, setQuestWinMode] = useState<'story' | 'expansion'>('story');
  const [socialWinMode, setSocialWinMode] = useState<'social' | 'housing' | 'premium'>('social');

  useEffect(() => {
    if (props.socialSubTabHint) {
      setSocialWinMode(props.socialSubTabHint.mode);
    }
  }, [props.socialSubTabHint?.nonce, props.socialSubTabHint?.mode]);

  // Inventory Inspector, Universal Drag-and-Drop, Stack Split, Drop Confirmation, and Shop Category states
  type InspectTarget =
    | { source: 'equip'; slot: EquipSlot; itemId: string }
    | { source: 'bag'; uid: string; itemId: string }
    | null;
  type PendingDrop = {
    target: DropItemTarget;
    itemId: string;
    qty: number;
  } | null;

  const {
    dragItem,
    hoverTarget,
    hoverValid,
    isTouchDragging,
    isLifted,
    showDragNotice,
    beginMouseDrag,
    endMouseDrag,
    startTouchDrag,
    moveTouchDrag,
    endTouchDrag,
    consumeSuppressedClick,
    updateHoverTargetFromPoint,
    commitDropOnTarget,
    canUnequipSlotIntoBag,
  } = useUniversalDrag();

  const [selectedInspect, setSelectedInspect] = useState<InspectTarget>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    source: 'bag' | 'equip';
    itemId: string;
    uid?: string;
    slot?: EquipSlot;
    qty?: number;
  } | null>(null);
  const maybeTibiaCombatStats = useMemo(
    () => (anyInventoryWinOpen || isWinSkillsOpen ? computePlayerCombatStats(character) : null),
    [anyInventoryWinOpen, isWinSkillsOpen, character.level, character.vocation, character.equipment, character.skills]
  );

  const dispatchEquipItem = (uid: string, targetSlot: EquipSlot) => {
    if (props.onEquipItem) {
      props.onEquipItem(uid, targetSlot);
    } else {
      props.onUseItem(uid);
    }
  };

  const [equipGlowSlots, setEquipGlowSlots] = useState<Partial<Record<EquipSlot, boolean>>>({});
  const prevEquipRef = useRef<Partial<Record<EquipSlot, string>> | null>(null);
  const prevActiveTabRef = useRef<DrawerTab | null>(null);

  useEffect(() => {
    const prev = prevEquipRef.current;
    const curr = character.equipment || {};
    prevEquipRef.current = { ...curr };
    if (!prev) return;
    const changed: EquipSlot[] = [];
    for (const k of Object.keys(curr) as EquipSlot[]) {
      if (curr[k] && curr[k] !== prev[k]) {
        changed.push(k);
      }
    }
    if (changed.length === 0) return;
    setEquipGlowSlots((old) => {
      const next = { ...old };
      for (const s of changed) next[s] = true;
      return next;
    });
    const timer = window.setTimeout(() => {
      setEquipGlowSlots((old) => {
        const next = { ...old };
        for (const s of changed) delete next[s];
        return next;
      });
    }, 650);
    return () => window.clearTimeout(timer);
  }, [character.equipment]);

  useEffect(() => {
    const tab = props.activeTab;
    if (tab && tab !== prevActiveTabRef.current) {
      if (tab === 'quests' || tab === 'shop' || tab === 'vault' || tab === 'skills') {
        soundEngine.playPaperRustle();
      }
    }
    prevActiveTabRef.current = tab;
  }, [props.activeTab]);

  useEffect(() => {
    if (isTouchDragging) {
      setContextMenu(null);
    }
  }, [isTouchDragging]);

  useEffect(() => {
    if (!contextMenu) return;
    const onClose = () => setContextMenu(null);
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('click', onClose);
    window.addEventListener('scroll', onClose, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('click', onClose);
      window.removeEventListener('scroll', onClose, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [contextMenu]);

  const openItemContextMenu = (
    e: React.MouseEvent,
    payload: { source: 'bag' | 'equip'; itemId: string; uid?: string; slot?: EquipSlot; qty?: number }
  ) => {
    if (isTouchDragging) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    const clampedX = Math.max(8, Math.min(window.innerWidth - 188, e.clientX));
    const clampedY = Math.max(8, Math.min(window.innerHeight - 230, e.clientY));
    setContextMenu({ x: clampedX, y: clampedY, ...payload });
  };
  const [splitQtyInput, setSplitQtyInput] = useState<number>(1);
  const [pendingDropConfirm, setPendingDropConfirm] = useState<PendingDrop>(null);
  const [backpackOpen, setBackpackOpen] = useState<boolean>(true);
  const [backpackPulse, setBackpackPulse] = useState<boolean>(false);
  const backpackSectionRef = useRef<HTMLDivElement | null>(null);
  const [shopCategory, setShopCategory] = useState<ShopCategory>('all');
  const [showSellJunkConfirm, setShowSellJunkConfirm] = useState<boolean>(false);

  const [backpackCategoryFilter, setBackpackCategoryFilter] = useState<'all' | 'gear' | 'consumable'>('all');
  const [filterOutJunk, setFilterOutJunk] = useState<boolean>(true);

  const [pendingSellConfirm, setPendingSellConfirm] = useState<{
    source: 'bag' | 'equip';
    uid: string;
    slot?: EquipSlot;
    itemId: string;
    name: string;
    qty: number;
    totalGold: number;
    viaDrag?: boolean;
  } | null>(null);
  const sellLockRef = useRef<number>(0);

  const executeConfirmedSell = () => {
    if (!pendingSellConfirm) return;
    const now = Date.now();
    // Anti-double-click guard (700ms client cooldown + unique server idempotency token)
    if (now - sellLockRef.current < 700) return;
    sellLockRef.current = now;
    const sellToken = `sell_${now}_${Math.random().toString(36).slice(2, 8)}`;
    props.onSellItem(pendingSellConfirm.uid, {
      source: pendingSellConfirm.source,
      slot: pendingSellConfirm.slot,
      qty: pendingSellConfirm.qty,
      sellToken,
    });
    setPendingSellConfirm(null);
    setSelectedInspect(null);
  };

  const handleSellItemSafe = (uid: string) => {
    const slot = character.backpack.find((s) => s.uid === uid);
    if (!slot) return;
    const def = ITEMS[slot.itemId];
    if (!def) return;
    const check = canSellInventoryItem(def);
    if (!check.allowed) return;
    props.onSellItem(uid, { source: 'bag', qty: 1, sellToken: `sell_${Date.now()}_${Math.random().toString(36).slice(2, 8)}` });
  };

  const junkFilteredCount = useMemo(() => {
    if (!anyInventoryWinOpen && !isWinShopOpen) return 0;
    return character.backpack.filter((slot) => {
      const def = ITEMS[slot.itemId];
      return def && isUnsellableOrJunkItem(def);
    }).length;
  }, [anyInventoryWinOpen, isWinShopOpen, character.backpack]);

  const junkSlots = useMemo(() => {
    if (!anyInventoryWinOpen && !isWinShopOpen) return [];
    return character.backpack.filter((slot) => {
      const def = ITEMS[slot.itemId];
      return def && isJunkItem(def) && canSellInventoryItem(def).allowed;
    });
  }, [anyInventoryWinOpen, isWinShopOpen, character.backpack]);

  const junkTotalGold = useMemo(() => {
    return junkSlots.reduce((sum, slot) => {
      const def = ITEMS[slot.itemId];
      if (!def) return sum;
      return sum + getItemSellValue(def) * Math.max(1, slot.qty);
    }, 0);
  }, [junkSlots]);

  const junkTotalCount = useMemo(() => {
    return junkSlots.reduce((sum, slot) => sum + Math.max(1, slot.qty), 0);
  }, [junkSlots]);

  const handleExecuteSellAllJunk = () => {
    if (junkSlots.length === 0) return;
    if (props.onSellAllJunk) {
      props.onSellAllJunk();
    } else {
      for (const slot of junkSlots) {
        handleSellItemSafe(slot.uid);
      }
    }
  };

  const [pvpClockMs, setPvpClockMs] = useState(() => Date.now() + (props.serverClockOffsetMs || 0));

  useEffect(() => {
    const serverNow = Date.now() + (props.serverClockOffsetMs || 0);
    setPvpClockMs(serverNow);
    const hasTimer =
      props.skullUntil > serverNow ||
      props.combatLockUntil > serverNow ||
      props.respawnProtectedUntil > serverNow;
    if (!anyTimerWinOpen || !hasTimer) return;
    const id = window.setInterval(() => {
      setPvpClockMs(Date.now() + (props.serverClockOffsetMs || 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [
    anyTimerWinOpen,
    props.skullUntil,
    props.combatLockUntil,
    props.respawnProtectedUntil,
    props.serverClockOffsetMs,
  ]);

  const maybeCombatStats = useMemo(
    () => (anyWindowOpen ? computeCombatStats(character) : null),
    [anyWindowOpen, character]
  );
  const maxBagSlots = useMemo(() => getMaxBackpackSlots(character), [character]);
  const lockedTradeUid = useMemo(() => {
    if (!props.trade) return null;
    if (props.trade.fromId === props.selfId) return props.trade.fromItemUid;
    if (props.trade.toId === props.selfId) return props.trade.toItemUid;
    return null;
  }, [props.trade, props.selfId]);

  const requestDrop = (target: DropItemTarget, itemId: string, qty = 1) => {
    const def = ITEMS[itemId];
    if (def && isHighRarity(def.rarity)) {
      setPendingDropConfirm({ target, itemId, qty });
      return;
    }
    props.onDropItem(target);
  };

  if (props.dragActionBridgeRef) {
    props.dragActionBridgeRef.current = {
      requestDrop: (target, itemId, qty = 1) => requestDrop(target, itemId, qty),
      requestSell: (source, uid, slot, itemId, qty = 1) => {
        const def = ITEMS[itemId];
        if (!def) return;
        const sellCheck = canSellInventoryItem(def);
        if (!sellCheck.allowed) {
          showDragNotice(sellCheck.reason || `${def.name} cannot be sold.`);
          return;
        }
        const unitPrice = Math.floor(getItemSellValue(def));
        if (unitPrice <= 0) {
          showDragNotice(`${def.name} has no sell value.`);
          return;
        }
        setPendingSellConfirm({
          source,
          uid,
          slot,
          itemId,
          name: def.name,
          qty,
          totalGold: unitPrice * qty,
          viaDrag: true,
        });
      },
    };
  }

  useEffect(() => {
    if (!anyInventoryWinOpen) {
      setSelectedInspect(null);
      setPendingDropConfirm(null);
      setPendingSellConfirm((prev) => (prev?.viaDrag ? prev : null));
    }
  }, [anyInventoryWinOpen]);

  useEffect(() => {
    setPendingSellConfirm((prev) => (prev?.viaDrag ? prev : null));
  }, [selectedInspect]);

  useEffect(() => {
    if (props.trackedQuestId) {
      setSelectedQuestId(props.trackedQuestId);
    }
  }, [props.trackedQuestId]);

  useEffect(() => {
    if (!isWinSocialOpen || !user) return;
    let active = true;
    setGuildLoading(true);
    listGuilds()
      .then(async (list) => {
        if (!active) return;
        setGuilds(list);
        if (character.guildId) {
          const members = await listGuildMembers(character.guildId);
          if (active) setGuildMembers(members);
        } else {
          setGuildMembers([]);
        }
      })
      .catch((err) => {
        if (active) setGuildStatus(err instanceof Error ? err.message : 'Unable to load guilds');
      })
      .finally(() => {
        if (active) setGuildLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isWinSocialOpen, user, character.guildId]);

  if (!anyWindowOpen && !pendingDropConfirm && !pendingSellConfirm) return null;

  const tibiaCombatStats = maybeTibiaCombatStats ?? computePlayerCombatStats(character);
  const combatStats = maybeCombatStats ?? computeCombatStats(character);

  const currentGuild = guilds.find((g) => g.id === character.guildId) || null;
  const nextLvlXp = xpForLevel(character.level + 1);
  const prevLvlXp = xpForLevel(character.level);
  const lvlPct = Math.min(
    100,
    Math.max(0, Math.round(((character.xp - prevLvlXp) / Math.max(1, nextLvlXp - prevLvlXp)) * 100))
  );
  const usedCap = computeCarriedWeight(character);
  const maxCap = getMaxCapacity(character.vocation, character.level);
  const isOnSurface = normalizeFloor(props.playerFloor) === 0;
  const bankNpcs = WORLD_NPCS.filter(
    (n) =>
      n.id === 'npc-banker' ||
      n.id === 'npc-solis-banker' ||
      n.id === 'npc-aether-banker' ||
      n.id === 'npc-egypt-banker' ||
      n.id === 'npc-frozen-banker'
  );
  const closestBankNpc = bankNpcs.reduce((best, n) =>
    Math.hypot(n.x - props.playerX, n.z - props.playerZ) <
    Math.hypot(best.x - props.playerX, best.z - props.playerZ)
      ? n
      : best
  );
  const depotNpcs = WORLD_NPCS.filter(
    (n) =>
      n.id === 'npc-depot' ||
      n.id === 'npc-solis-depot' ||
      n.id === 'npc-aether-depot' ||
      n.id === 'npc-egypt-depot' ||
      n.id === 'npc-frozen-depot'
  );
  const closestDepotNpc = depotNpcs.reduce((best, n) =>
    Math.hypot(n.x - props.playerX, n.z - props.playerZ) <
    Math.hypot(best.x - props.playerX, best.z - props.playerZ)
      ? n
      : best
  );
  const nearBanker =
    isOnSurface &&
    Math.hypot(closestBankNpc.x - props.playerX, closestBankNpc.z - props.playerZ) <= 7.5;
  const nearDepot =
    isOnSurface &&
    Math.hypot(closestDepotNpc.x - props.playerX, closestDepotNpc.z - props.playerZ) <= 7.5;

  const handleCreateGuild = async () => {
    if (!user) return;
    setGuildStatus(null);
    try {
      const created = await createGuild(user.uid, character, guildName, guildTag, guildDesc);
      setGuilds((prev) => [created, ...prev]);
      props.onGuildChanged(created.id, created.tag);
      setGuildName('');
      setGuildTag('');
      setGuildDesc('');
      setGuildStatus(`Founded guild [${created.tag}] ${created.name}.`);
    } catch (err) {
      setGuildStatus(err instanceof Error ? err.message : 'Guild creation failed');
    }
  };

  const handleJoinGuild = async (g: GuildRecord) => {
    if (!user) return;
    setGuildStatus(null);
    try {
      await joinGuild(g.id, user.uid, character);
      props.onGuildChanged(g.id, g.tag);
      setGuildStatus(`Joined [${g.tag}] ${g.name}.`);
    } catch (err) {
      setGuildStatus(err instanceof Error ? err.message : 'Could not join guild');
    }
  };

  const handleLeaveGuild = async () => {
    if (!user || !character.guildId) return;
    setGuildStatus(null);
    try {
      await leaveGuild(character.guildId, user.uid);
      props.onGuildChanged('', '');
      setGuildMembers([]);
      setGuildStatus('Left guild.');
    } catch (err) {
      setGuildStatus(err instanceof Error ? err.message : 'Could not leave guild');
    }
  };

  const handleSetMemberRank = async (memberUid: string, nextRank: 'officer' | 'member') => {
    if (!user || !character.guildId) return;
    setGuildStatus(null);
    try {
      await updateGuildMemberRank(character.guildId, memberUid, nextRank);
      setGuildMembers((prev) => prev.map((m) => (m.uid === memberUid ? { ...m, rank: nextRank } : m)));
      setGuildStatus(`Updated member rank to ${nextRank}.`);
    } catch (err) {
      setGuildStatus(err instanceof Error ? err.message : 'Could not update member rank');
    }
  };

  const handleKickMember = async (memberUid: string) => {
    if (!user || !character.guildId) return;
    setGuildStatus(null);
    try {
      await kickGuildMember(character.guildId, memberUid);
      setGuildMembers((prev) => prev.filter((m) => m.uid !== memberUid));
      setGuildStatus('Removed member from guild.');
    } catch (err) {
      setGuildStatus(err instanceof Error ? err.message : 'Could not remove member');
    }
  };

  // Prepare shared Inventory/Equipment/Backpack helpers so unified & standalone windows share full functionality
  const inspectedBagSlot =
    selectedInspect?.source === 'bag'
      ? character.backpack.find((s) => s.uid === selectedInspect.uid) || null
      : null;
  const inspectedEquipId =
    selectedInspect?.source === 'equip'
      ? character.equipment[selectedInspect.slot] || null
      : null;
  const inspectedItemId =
    selectedInspect?.source === 'bag'
      ? inspectedBagSlot?.itemId || null
      : inspectedEquipId;
  const inspectedDef: ItemDef | null = inspectedItemId ? ITEMS[inspectedItemId] || null : null;
  const inspectedEquipCheck = inspectedDef
    ? canEquipItem(character, inspectedDef)
    : { ok: false, reason: undefined };

  const soulValue =
    typeof character.soul === 'number' && Number.isFinite(character.soul)
      ? Math.max(0, Math.floor(character.soul))
      : 100;
  const maxSoulValue =
    typeof character.maxSoul === 'number' && Number.isFinite(character.maxSoul) && character.maxSoul > 0
      ? Math.floor(character.maxSoul)
      : 100;
  const freeCap = Math.max(0, Math.round((maxCap - usedCap) * 10) / 10);
  const hpPct = Math.max(0, Math.min(100, Math.round((character.hp / Math.max(1, character.maxHp)) * 100)));
  const mpPct = Math.max(0, Math.min(100, Math.round((character.mp / Math.max(1, character.maxMp)) * 100)));
  const inSafe = isInSafeZone(props.playerX, props.playerZ, props.playerFloor);
  const hasCombatLock = props.combatLockUntil > pvpClockMs;
  const liveConditions = (props.conditions || []).filter((c) => c.expiresAt > pvpClockMs);

  const focusBackpackContainer = () => {
    setBackpackOpen(true);
    setBackpackPulse(true);
    window.setTimeout(() => setBackpackPulse(false), 900);
    if (!isWinInventoryOpen && !isWinBackpackOpen) {
      props.onSelectTab('backpack');
    }
    window.requestAnimationFrame(() => {
      backpackSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  const renderEquipSlot = (slot: EquipSlot, label: string) => {
    const itemId = character.equipment[slot];
    const def = itemId ? ITEMS[itemId] : null;
    const isSelected = selectedInspect?.source === 'equip' && selectedInspect.slot === slot;
    const isShieldBlocked = slot === 'shield' && combatStats.twoHanded && !def;
    const isDragTarget = hoverTarget?.kind === 'equip' && hoverTarget.slot === slot;
    const lifted = isLifted({ source: 'equip', slot });
    const isAmmoSlot = slot === 'ammo';
    const ammoCount = isAmmoSlot && def ? Math.max(1, character.ammoCount || 1) : 0;
    const draggedDef =
      dragItem?.source === 'bag' || dragItem?.source === 'ground_bag'
        ? ITEMS[dragItem.itemId]
        : undefined;
    const isSelfEquipDrag = dragItem?.source === 'equip' && dragItem.slot === slot;
    const canAcceptDrop = Boolean(
      (dragItem?.source === 'bag' || dragItem?.source === 'ground_bag') &&
        draggedDef?.slot === slot &&
        canEquipItem(character, draggedDef).ok
    );
    const isInvalidSlotHover = Boolean(
      dragItem && !isSelfEquipDrag && !canAcceptDrop
    );

    const slotTooltip = def
      ? `${def.name}${ammoCount > 1 ? ` x${ammoCount}` : ''} (${label})`
      : isShieldBlocked
      ? `${label} — Blocked by Two-Handed Weapon`
      : `${label} (Empty)`;

    return (
      <button
        key={slot}
        type="button"
        data-testid={`equip-slot-${slot}`}
        data-drop-slot={slot}
        aria-label={slotTooltip}
        title={slotTooltip}
        draggable={Boolean(def)}
        onPointerDown={(e) => {
          if (def) e.stopPropagation();
        }}
        onContextMenu={(e) => {
          if (!def || !itemId) return;
          openItemContextMenu(e, {
            source: 'equip',
            slot,
            itemId,
            qty: slot === 'ammo' ? Math.max(1, character.ammoCount || 1) : 1,
          });
        }}
        onTouchStart={(e) => {
          if (!def || !itemId) return;
          e.stopPropagation();
          startTouchDrag(e, { source: 'equip', slot, itemId });
        }}
        onTouchMove={moveTouchDrag}
        onTouchEnd={endTouchDrag}
        onTouchCancel={endTouchDrag}
        onDragStart={(e) => {
          if (!def || !itemId) return;
          beginMouseDrag(e, { source: 'equip', slot, itemId });
        }}
        onDragEnd={endMouseDrag}
        onDragEnter={(e) => {
          if (!dragItem || (dragItem.source === 'equip' && dragItem.slot === slot)) return;
          e.preventDefault();
          updateHoverTargetFromPoint(e.clientX, e.clientY);
        }}
        onDragOver={(e) => {
          if (!dragItem || (dragItem.source === 'equip' && dragItem.slot === slot)) return;
          e.preventDefault();
          updateHoverTargetFromPoint(e.clientX, e.clientY);
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          commitDropOnTarget({ kind: 'equip', slot }, e.clientX, e.clientY);
        }}
        onClick={() => {
          if (consumeSuppressedClick()) return;
          if (slot === 'backpack') {
            focusBackpackContainer();
          }
          if (def && itemId) {
            setSelectedInspect((prev) =>
              prev?.source === 'equip' && prev.slot === slot ? null : { source: 'equip', slot, itemId }
            );
          } else if (slot !== 'backpack') {
            setSelectedInspect(null);
          }
        }}
        onDoubleClick={() => {
          if (def) {
            props.onUnequip(slot);
            setSelectedInspect(null);
          }
        }}
        className={`relative flex h-[54px] w-[54px] sm:h-[58px] sm:w-[58px] items-center justify-center rounded-md border transition-all select-none ${
          lifted
            ? 'opacity-30 grayscale border-dashed border-amber-300/70 bg-[#0a0f18]'
            : isDragTarget
            ? isInvalidSlotHover
              ? 'border-red-500 bg-red-950/60 ring-2 ring-red-400/85'
              : 'border-emerald-400 bg-emerald-950/55 ring-2 ring-emerald-400/80'
            : equipGlowSlots[slot]
            ? 'border-amber-300 bg-amber-950/45 ring-2 ring-amber-300/90 shadow-[0_0_16px_rgba(251,191,36,0.75)] scale-105'
            : isSelected
            ? 'border-[#f6d365] bg-[#1e283b] ring-1 ring-[#f6d365]/70'
            : canAcceptDrop
            ? 'border-emerald-500/80 bg-emerald-950/25 ring-1 ring-emerald-500/50'
            : isShieldBlocked
            ? 'border-amber-900/50 bg-[#0b1018] opacity-55'
            : 'border-[#2f3b52] bg-[#0c111b] hover:border-[#b8914c]/70'
        }`}
        style={{
          boxShadow: 'inset 0 2px 4px rgba(0, 0, 0, 0.72), inset 0 -1px 0 rgba(255, 255, 255, 0.05)',
          borderColor:
            !lifted && !isDragTarget && !isSelected && !canAcceptDrop && def
              ? `${RARITY_COLORS[def.rarity]}77`
              : undefined,
        }}
      >
        {def ? <ItemIcon itemId={itemId} size={40} /> : <EmptySlotSilhouette slot={slot} blocked={isShieldBlocked} />}
        {isDragTarget && isInvalidSlotHover && (
          <span
            data-testid={`equip-slot-lock-${slot}`}
            className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-md bg-red-950/55"
          >
            <Lock className="h-5 w-5 text-red-300 drop-shadow" />
          </span>
        )}
        {def && !isShieldBlocked && (
          def.attack ? (
            <span className="absolute top-0.5 left-0.5 rounded bg-black/90 px-1 py-px font-mono-num tabular-nums text-[8.5px] font-bold text-rose-300 leading-none">
              Atk {def.attack}
            </span>
          ) : def.defense ? (
            <span className="absolute top-0.5 left-0.5 rounded bg-black/90 px-1 py-px font-mono-num tabular-nums text-[8.5px] font-bold text-sky-300 leading-none">
              Def {def.defense}
            </span>
          ) : def.armor ? (
            <span className="absolute top-0.5 left-0.5 rounded bg-black/90 px-1 py-px font-mono-num tabular-nums text-[8.5px] font-bold text-amber-300 leading-none">
              Arm {def.armor}
            </span>
          ) : null
        )}
        {isAmmoSlot && def && ammoCount > 0 && (
          <span
            data-testid="equip-ammo-count"
            className="absolute bottom-0.5 right-0.5 rounded bg-black/85 px-1 py-px font-mono-num tabular-nums text-[9.5px] font-bold leading-none text-amber-200"
          >
            {ammoCount}
          </span>
        )}
        {slot === 'backpack' && (
          <span className="absolute bottom-0.5 right-0.5 rounded bg-black/80 px-1 py-px font-mono-num tabular-nums text-[8.5px] font-bold leading-none text-[#f6d365]">
            {character.backpack.length}/{maxBagSlots}
          </span>
        )}
        {isShieldBlocked && (
          <span className="absolute inset-x-0 bottom-0.5 text-center text-[8.5px] font-bold tracking-wide text-amber-400/90">
            2H
          </span>
        )}
      </button>
    );
  };

  const renderEquipPaperDollPanel = () => (
    <div
      data-testid="classic-equipment-panel"
      className="w-full rounded-xl border border-[#b8914c]/45 bg-gradient-to-b from-[#17202f] via-[#121925] to-[#0d131d] p-3 shadow-inner"
    >
      <div className="mb-2 flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wider text-[#d5c39c]">
        <span>{character.name}</span>
        <span className="font-mono-num text-slate-400">Lv.{character.level}</span>
      </div>

      <div className="mx-auto grid w-fit grid-cols-3 gap-x-2.5 gap-y-2 items-start">
        <div className="flex flex-col items-center gap-2 pt-3">
          {CLASSIC_EQUIP_COLUMNS.left.map((c) => renderEquipSlot(c.slot, c.label))}
          <div
            data-testid="equipment-soul-box"
            title={`Soul Points: ${soulValue}/${maxSoulValue} (restored by slaying monsters & resting in cities)`}
            className="mt-0.5 flex w-[54px] sm:w-[58px] flex-col items-center justify-center rounded-md border border-[#2f3b52] bg-[#0a0f18] px-1 py-1 text-center font-mono-num tabular-nums"
          >
            <span className="text-[9px] uppercase tracking-wider text-slate-400 leading-none">Soul</span>
            <span className="mt-0.5 text-[11px] font-bold text-sky-300 leading-none">{soulValue}</span>
          </div>
        </div>

        <div className="flex flex-col items-center gap-2">
          {CLASSIC_EQUIP_COLUMNS.center.map((c) => renderEquipSlot(c.slot, c.label))}
        </div>

        <div className="flex flex-col items-center gap-2 pt-3">
          {CLASSIC_EQUIP_COLUMNS.right.map((c) => renderEquipSlot(c.slot, c.label))}
          <div
            data-testid="equipment-cap-box"
            title={`Carry Capacity: ${usedCap.toFixed(1)} / ${maxCap} oz (${freeCap.toFixed(1)} oz free)`}
            className="mt-0.5 flex w-[54px] sm:w-[58px] flex-col items-center justify-center rounded-md border border-[#2f3b52] bg-[#0a0f18] px-1 py-1 text-center font-mono-num tabular-nums"
          >
            <span className="text-[9px] uppercase tracking-wider text-slate-400 leading-none">Cap</span>
            <span
              data-testid="bag-capacity-label"
              className={`mt-0.5 text-[11px] font-bold leading-none ${
                usedCap >= maxCap ? 'text-red-400' : usedCap >= maxCap * 0.85 ? 'text-amber-300' : 'text-emerald-300'
              }`}
            >
              {Math.floor(freeCap)}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-2.5 flex items-center justify-between rounded-lg border border-slate-800 bg-[#0b1019] px-2 py-1 text-[10px] font-mono-num tabular-nums text-slate-400">
        <span>Weight</span>
        <span className={usedCap >= maxCap ? 'text-red-400 font-semibold' : 'text-slate-200'}>
          {usedCap.toFixed(1)} / {maxCap} oz
        </span>
      </div>

      <div
        data-testid="equipment-status-strip"
        className="mt-2 flex flex-wrap items-center justify-center gap-1 rounded-lg border border-slate-800 bg-[#0a0f17] px-2 py-1.5 min-h-[26px]"
      >
        {inSafe && props.skull === 'none' && !hasCombatLock && (
          <span className="rounded border border-emerald-500/40 bg-emerald-950/50 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
            PZ
          </span>
        )}
        {hasCombatLock && (
          <span className="flex items-center gap-0.5 rounded border border-red-500/45 bg-red-950/60 px-1.5 py-0.5 font-mono-num text-[9px] font-bold text-red-300">
            <Swords className="h-2.5 w-2.5" />
            {Math.max(1, Math.ceil((props.combatLockUntil - pvpClockMs) / 1000))}s
          </span>
        )}
        {props.skull !== 'none' && (
          <span
            className={`flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[9px] font-bold ${
              props.skull === 'black'
                ? 'border-slate-500 bg-slate-900 text-slate-100'
                : props.skull === 'red'
                ? 'border-red-500/60 bg-red-950/70 text-red-300'
                : 'border-slate-300/60 bg-slate-800 text-white'
            }`}
          >
            <Skull className="h-2.5 w-2.5" />
            {props.skull.toUpperCase()}
          </span>
        )}
        {liveConditions.map((cond) => {
          const meta = CONDITION_META[cond.id];
          const remSec = Math.max(1, Math.ceil((cond.expiresAt - pvpClockMs) / 1000));
          return (
            <span
              key={cond.id}
              className="rounded border px-1.5 py-0.5 font-mono-num text-[9px] font-bold"
              style={{
                borderColor: `${meta?.color || '#94a3b8'}66`,
                backgroundColor: '#0e1522',
                color: meta?.color || '#e2e8f0',
              }}
            >
              {meta?.short || cond.id} {remSec}s
            </span>
          );
        })}
        {!inSafe && !hasCombatLock && props.skull === 'none' && liveConditions.length === 0 && (
          <span className="text-[9.5px] text-slate-500">No active conditions</span>
        )}
      </div>

      <div className="mt-2 space-y-1.5 font-mono-num tabular-nums">
        <div>
          <div className="flex justify-between text-[10px] text-slate-300 mb-0.5">
            <span className="font-semibold text-rose-300">HP</span>
            <span>{Math.round(character.hp)} / {character.maxHp}</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full border border-rose-950/80 bg-[#080c12]">
            <div className="h-full bg-gradient-to-r from-rose-700 to-rose-500 transition-all" style={{ width: `${hpPct}%` }} />
          </div>
        </div>
        <div>
          <div className="flex justify-between text-[10px] text-slate-300 mb-0.5">
            <span className="font-semibold text-sky-300">Mana</span>
            <span>{Math.round(character.mp)} / {character.maxMp}</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full border border-sky-950/80 bg-[#080c12]">
            <div className="h-full bg-gradient-to-r from-blue-700 to-sky-400 transition-all" style={{ width: `${mpPct}%` }} />
          </div>
        </div>
      </div>
    </div>
  );

  const renderCombatStatsCard = () => {
    const activeResists = (Object.entries(tibiaCombatStats.resistances) as Array<[string, number]>)
      .filter(([, val]) => val > 0.009)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    return (
      <div className="rounded-xl border border-slate-800 bg-[#0d131d] px-3 py-2 space-y-1.5">
        <div className="grid grid-cols-5 gap-2 text-center font-mono-num tabular-nums">
          <div>
            <div className="text-[10px] text-slate-400">Atk</div>
            <div className="text-xs font-bold text-amber-300">
              {tibiaCombatStats.attackMin}-{tibiaCombatStats.attackMax}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">Def</div>
            <div className="text-xs font-bold text-sky-300">{tibiaCombatStats.defense}</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">Arm</div>
            <div className="text-xs font-bold text-slate-100">{tibiaCombatStats.armor}</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">Mag</div>
            <div className="text-xs font-bold text-purple-300">+{combatStats.magicBonus}</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">Rng</div>
            <div className="text-xs font-bold text-emerald-300">{combatStats.range.toFixed(1)}m</div>
          </div>
        </div>
        <div className="grid grid-cols-4 gap-1.5 border-t border-slate-800/80 pt-1.5 text-center font-mono-num tabular-nums text-[9.5px]">
          <div className="text-slate-400">Hit <span className="font-bold text-slate-200">{Math.round(tibiaCombatStats.hitChance * 100)}%</span></div>
          <div className="text-slate-400">Crit <span className="font-bold text-amber-300">{Math.round(tibiaCombatStats.critChance * 100)}%</span></div>
          <div className="text-slate-400">
            {tibiaCombatStats.blockChance > 0 ? 'Blk' : 'Par'}{' '}
            <span className="font-bold text-sky-300">
              {Math.round((tibiaCombatStats.blockChance > 0 ? tibiaCombatStats.blockChance : tibiaCombatStats.parryChance) * 100)}%
            </span>
          </div>
          <div className="text-slate-400">
            {tibiaCombatStats.twoHanded ? <span className="font-bold text-rose-300">2H +18%</span> : <span>1H+Shd</span>}
          </div>
        </div>
        {(activeResists.length > 0 || combatStats.ammoBonus > 0) && (
          <div className="flex flex-wrap items-center justify-center gap-1.5 border-t border-slate-800/70 pt-1 text-[9.5px]">
            {activeResists.map(([el, val]) => (
              <span key={el} className="rounded bg-slate-800/80 px-1.5 py-0.5 font-mono-num text-emerald-300 capitalize">
                {el} {Math.round(val * 100)}%
              </span>
            ))}
            {combatStats.ammoBonus > 0 && (
              <span className="font-mono-num text-amber-300">+{combatStats.ammoBonus} Ammo</span>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderInspectorCard = (allowedSource?: 'bag' | 'equip') => {
    if (!selectedInspect || !inspectedDef) return null;
    if (allowedSource && selectedInspect.source !== allowedSource) return null;
    const isInspectedLocked =
      selectedInspect.source === 'bag' && inspectedBagSlot && lockedTradeUid === inspectedBagSlot.uid;
    const canSplit =
      selectedInspect.source === 'bag' &&
      Boolean(inspectedBagSlot && inspectedDef.stackable && inspectedBagSlot.qty > 1);
    const maxSplit = inspectedBagSlot ? Math.max(1, inspectedBagSlot.qty - 1) : 1;
    const clampedSplit = Math.max(1, Math.min(maxSplit, splitQtyInput));
    const equipAmmoQty =
      selectedInspect.source === 'equip' && selectedInspect.slot === 'ammo'
        ? Math.max(1, character.ammoCount || 1)
        : 1;

    return (
      <div
        data-testid="item-inspector-card"
        className="rounded-xl border border-[#b8914c]/60 bg-[#141c2a] p-3 space-y-2.5"
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-[#0d121b]">
              <ItemIcon itemId={inspectedDef.id} size={42} />
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-bold" style={{ color: RARITY_COLORS[inspectedDef.rarity] }}>
                {inspectedDef.name}
                {inspectedBagSlot && inspectedBagSlot.qty > 1
                  ? ` x${inspectedBagSlot.qty}`
                  : equipAmmoQty > 1
                  ? ` x${equipAmmoQty}`
                  : ''}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400 font-mono-num tabular-nums">
                <span className="capitalize">{inspectedDef.rarity}</span>
                <span>·</span>
                <span>
                  {((inspectedDef.weight || 0) * (inspectedBagSlot ? inspectedBagSlot.qty : equipAmmoQty)).toFixed(1)} oz
                </span>
                {inspectedDef.bagSlots ? <span className="text-amber-300">· {inspectedDef.bagSlots} slots</span> : null}
              </div>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close inspector"
            onClick={() => setSelectedInspect(null)}
            className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-slate-700 bg-[#0e141f] text-slate-300 hover:text-white shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-slate-300">{inspectedDef.description}</p>

        {/* Readable Equipment & Consumable Stats */}
        {(inspectedDef.attack !== undefined ||
          inspectedDef.defense !== undefined ||
          inspectedDef.armor !== undefined ||
          inspectedDef.healHp !== undefined ||
          inspectedDef.healMp !== undefined ||
          isFoodItem(inspectedDef) ||
          inspectedDef.magicBonus !== undefined ||
          inspectedDef.manaBonus !== undefined ||
          inspectedDef.healingBonus !== undefined ||
          (inspectedDef.range !== undefined && inspectedDef.range > 1)) && (
          <div
            data-testid="inspector-stats-row"
            className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-700/70 bg-[#0d1422] p-2 text-xs"
          >
            {inspectedDef.attack !== undefined && inspectedDef.attack > 0 && (
              <span className="flex items-center gap-1 rounded-md border border-rose-500/50 bg-rose-950/50 px-2 py-1 font-bold text-rose-200">
                <Swords className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                <span>Attack: +{inspectedDef.attack}</span>
              </span>
            )}
            {inspectedDef.defense !== undefined && inspectedDef.defense > 0 && (
              <span className="flex items-center gap-1 rounded-md border border-sky-500/50 bg-sky-950/50 px-2 py-1 font-bold text-sky-200">
                <Shield className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                <span>Defense: +{inspectedDef.defense}</span>
              </span>
            )}
            {inspectedDef.armor !== undefined && inspectedDef.armor > 0 && (
              <span className="flex items-center gap-1 rounded-md border border-amber-500/50 bg-amber-950/50 px-2 py-1 font-bold text-amber-200">
                <Shield className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                <span>Armor: +{inspectedDef.armor}</span>
              </span>
            )}
            {isFoodItem(inspectedDef) && inspectedDef.feedDurationSec && (
              <span className="flex items-center gap-1 rounded-md border border-amber-500/50 bg-amber-950/50 px-2 py-1 font-bold text-amber-200">
                <Utensils className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                <span>Feeds {formatFeedDuration(inspectedDef.feedDurationSec)}</span>
              </span>
            )}
            {inspectedDef.healHp !== undefined && inspectedDef.healHp > 0 && (
              <span className="flex items-center gap-1 rounded-md border border-emerald-500/50 bg-emerald-950/50 px-2 py-1 font-bold text-emerald-200">
                <Heart className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span>Restores {inspectedDef.healHp} HP</span>
              </span>
            )}
            {inspectedDef.healMp !== undefined && inspectedDef.healMp > 0 && (
              <span className="flex items-center gap-1 rounded-md border border-indigo-500/50 bg-indigo-950/50 px-2 py-1 font-bold text-indigo-200">
                <Zap className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                <span>Restores {inspectedDef.healMp} MP</span>
              </span>
            )}
            {inspectedDef.magicBonus !== undefined && inspectedDef.magicBonus > 0 && (
              <span className="flex items-center gap-1 rounded-md border border-purple-500/50 bg-purple-950/50 px-2 py-1 font-semibold text-purple-200">
                <Sparkles className="h-3.5 w-3.5 text-purple-400 shrink-0" />
                <span>+{inspectedDef.magicBonus} Magic Level</span>
              </span>
            )}
            {inspectedDef.range !== undefined && inspectedDef.range > 1 && (
              <span className="flex items-center gap-1 rounded-md border border-slate-600 bg-slate-800/60 px-2 py-1 font-semibold text-slate-200">
                <Crosshair className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span>Range: {inspectedDef.range} sqm</span>
              </span>
            )}
          </div>
        )}

        {selectedInspect.source === 'bag' && inspectedDef.slot && !inspectedEquipCheck.ok && inspectedEquipCheck.reason && (
          <div
            data-testid="inspector-equip-error"
            className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-950/35 px-2.5 py-1.5 text-[11px] text-amber-200"
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span>{inspectedEquipCheck.reason}</span>
          </div>
        )}

        {isInspectedLocked && (
          <div className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-950/35 px-2.5 py-1.5 text-[11px] text-amber-200">
            <Lock className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span>Locked in active trade offer.</span>
          </div>
        )}

        {canSplit && inspectedBagSlot && (
          <div className="flex items-center gap-2 rounded-lg border border-slate-700/80 bg-[#0d131d] px-2.5 py-2">
            <span className="text-[11px] font-semibold text-slate-300">Split Stack:</span>
            <input
              type="number"
              aria-label="Split quantity"
              min={1}
              max={maxSplit}
              value={clampedSplit}
              onChange={(e) => setSplitQtyInput(Math.max(1, Number(e.target.value) || 1))}
              className="min-h-[36px] w-16 rounded-lg border border-slate-600 bg-[#141c29] px-2 text-xs font-mono-num tabular-nums text-white"
            />
            <button
              type="button"
              data-testid="inspector-split-btn"
              disabled={Boolean(isInspectedLocked) || character.backpack.length >= maxBagSlots}
              onClick={() => props.onSplitStack(inspectedBagSlot.uid, clampedSplit)}
              className="min-h-[36px] rounded-lg border border-sky-500/50 bg-sky-950/50 px-3 text-xs font-semibold text-sky-200 hover:bg-sky-900/60 disabled:opacity-45 whitespace-nowrap"
            >
              Split ({clampedSplit})
            </button>
          </div>
        )}

        {pendingSellConfirm && !pendingSellConfirm.viaDrag && (
          <div
            data-testid="inspector-sell-confirm"
            className="rounded-xl border border-amber-500/50 bg-[#211b10] p-2.5 text-xs text-amber-100 space-y-2"
          >
            <div className="font-semibold text-amber-200">
              {pendingSellConfirm.source === 'equip'
                ? `Safely unequip & sell ${pendingSellConfirm.name}${pendingSellConfirm.qty > 1 ? ` x${pendingSellConfirm.qty}` : ''}?`
                : `Sell ${pendingSellConfirm.name}${pendingSellConfirm.qty > 1 ? ` x${pendingSellConfirm.qty}` : ''}?`}
            </div>
            <div className="flex items-center justify-between text-[11px] text-amber-100/90">
              <span>Merchant payout</span>
              <span className="font-mono-num tabular-nums font-bold text-amber-300">
                +{pendingSellConfirm.totalGold.toLocaleString()} gp
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="inspector-sell-confirm-btn"
                onClick={executeConfirmedSell}
                className="min-h-[36px] flex-1 rounded-lg bg-amber-500 hover:bg-amber-400 px-3 text-xs font-bold text-[#14110b] whitespace-nowrap"
              >
                Confirm Sell (+{pendingSellConfirm.totalGold.toLocaleString()} gp)
              </button>
              <button
                type="button"
                data-testid="inspector-sell-cancel-btn"
                onClick={() => setPendingSellConfirm(null)}
                className="min-h-[36px] rounded-lg border border-slate-600 bg-[#182132] px-3 text-xs font-semibold text-slate-200 hover:bg-slate-800 whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {selectedInspect.source === 'equip' ? (
            <>
              <button
                type="button"
                data-testid="inspector-unequip-btn"
                onClick={() => {
                  props.onUnequip(selectedInspect.slot);
                  setPendingSellConfirm(null);
                  setSelectedInspect(null);
                }}
                className="min-h-[40px] flex-1 rounded-xl bg-[#b8914c] px-4 text-xs font-bold text-[#0d1117] whitespace-nowrap"
              >
                Unequip to Backpack
              </button>
              {(() => {
                const sellCheck = canSellInventoryItem(inspectedDef);
                const backpackBlocked =
                  selectedInspect.slot === 'backpack' && character.backpack.length > 0;
                const unitPrice = Math.floor(getItemSellValue(inspectedDef));
                if (sellCheck.allowed && !backpackBlocked && unitPrice > 0) {
                  return (
                    <button
                      type="button"
                      data-testid="inspector-equip-sell-btn"
                      onClick={() => {
                        setPendingSellConfirm({
                          source: 'equip',
                          uid: '',
                          slot: selectedInspect.slot,
                          itemId: inspectedDef.id,
                          name: inspectedDef.name,
                          qty: 1,
                          totalGold: unitPrice,
                        });
                      }}
                      className="min-h-[40px] rounded-xl border border-amber-500/45 bg-[#1c1a12] px-3 text-xs font-semibold text-amber-200 hover:bg-[#2a2517] whitespace-nowrap"
                    >
                      Sell ({unitPrice.toLocaleString()} gp)
                    </button>
                  );
                }
                const disabledReason = backpackBlocked
                  ? 'Empty your backpack before selling it.'
                  : sellCheck.reason || 'This item cannot be sold.';
                return (
                  <button
                    type="button"
                    disabled
                    data-testid="inspector-equip-sell-disabled-btn"
                    title={disabledReason}
                    className="min-h-[40px] rounded-xl border border-slate-700/70 bg-slate-900/60 px-3 text-xs font-medium text-slate-400 cursor-not-allowed whitespace-nowrap flex items-center gap-1.5"
                  >
                    <Ban className="h-3.5 w-3.5 text-slate-500" />
                    <span>{backpackBlocked ? 'Empty Pack First' : 'Not For Sale'}</span>
                  </button>
                );
              })()}
              {inspectedDef.droppable !== false && (
                <button
                  type="button"
                  data-testid="inspector-equip-drop-btn"
                  onClick={() => {
                    requestDrop({ source: 'equip', slot: selectedInspect.slot }, inspectedDef.id, equipAmmoQty);
                    setPendingSellConfirm(null);
                    setSelectedInspect(null);
                  }}
                  className="flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-slate-600 bg-[#182132] px-3 text-xs font-semibold text-slate-200 hover:bg-slate-800 whitespace-nowrap"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                  <span>Drop</span>
                </button>
              )}
            </>
          ) : (
            inspectedBagSlot && (
              <>
                {(inspectedDef.category !== 'loot' || inspectedDef.subType === 'consumable' || isFoodItem(inspectedDef) || Boolean(inspectedDef.healHp || inspectedDef.healMp)) && (
                  <button
                    type="button"
                    data-testid="inspector-use-btn"
                    disabled={Boolean(isInspectedLocked) || Boolean(inspectedDef.slot && !inspectedEquipCheck.ok)}
                    onClick={() => {
                      if (inspectedDef.slot) {
                        dispatchEquipItem(inspectedBagSlot.uid, inspectedDef.slot);
                      } else {
                        props.onUseItem(inspectedBagSlot.uid);
                      }
                      setPendingSellConfirm(null);
                      setSelectedInspect(null);
                    }}
                    className="min-h-[40px] flex-1 rounded-xl bg-[#b8914c] hover:bg-[#c9a15c] px-4 text-xs font-bold text-[#0d1117] disabled:opacity-45 whitespace-nowrap"
                  >
                    {inspectedDef.slot
                      ? 'Equip'
                      : inspectedDef.id === 'shovel'
                      ? 'Dig (Shovel)'
                      : inspectedDef.id === 'rope'
                      ? 'Climb (Rope)'
                      : inspectedDef.category === 'tool'
                      ? 'Cast Line'
                      : isFoodItem(inspectedDef)
                      ? 'Eat Food'
                      : inspectedDef.category === 'potion' || inspectedDef.id.includes('potion')
                      ? inspectedDef.minLevel && character.level < inspectedDef.minLevel
                        ? `Drink Potion (Requires Lv.${inspectedDef.minLevel})`
                        : 'Drink Potion'
                      : 'Use'}
                  </button>
                )}
                {inspectedDef.droppable !== false && (
                  <button
                    type="button"
                    data-testid="inspector-drop-one-btn"
                    disabled={Boolean(isInspectedLocked)}
                    onClick={() => {
                      requestDrop({ source: 'bag', uid: inspectedBagSlot.uid, qty: 1 }, inspectedDef.id, 1);
                      if (inspectedBagSlot.qty <= 1) setSelectedInspect(null);
                    }}
                    className="flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-slate-600 bg-[#182132] px-3 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-45 whitespace-nowrap"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                    <span>Drop 1</span>
                  </button>
                )}
                {inspectedBagSlot.qty > 1 && inspectedDef.droppable !== false && (
                  <button
                    type="button"
                    data-testid="inspector-drop-all-btn"
                    disabled={Boolean(isInspectedLocked)}
                    onClick={() => {
                      requestDrop(
                        { source: 'bag', uid: inspectedBagSlot.uid, qty: inspectedBagSlot.qty },
                        inspectedDef.id,
                        inspectedBagSlot.qty
                      );
                      setPendingSellConfirm(null);
                      setSelectedInspect(null);
                    }}
                    className="flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-red-700/60 bg-red-950/35 px-3 text-xs font-semibold text-red-200 hover:bg-red-950/60 disabled:opacity-45 whitespace-nowrap"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Drop All ({inspectedBagSlot.qty})</span>
                  </button>
                )}
                <button
                  type="button"
                  data-testid="inspector-store-depot-btn"
                  disabled={Boolean(isInspectedLocked) || !nearDepot}
                  title={
                    nearDepot
                      ? `Store in Depot Vault (${closestDepotNpc.name})`
                      : `Move near Vaultkeeper (${closestDepotNpc.name}) to store`
                  }
                  onClick={() => {
                    props.onDepotDeposit(inspectedBagSlot.uid, inspectedBagSlot.qty);
                    setSelectedInspect(null);
                  }}
                  className="flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-sky-500/45 bg-sky-950/35 px-3 text-xs font-semibold text-sky-200 hover:bg-sky-950/60 disabled:opacity-45 whitespace-nowrap"
                >
                  <Vault className="h-3.5 w-3.5" />
                  <span>{nearDepot ? 'Store in Depot' : 'Depot (Far)'}</span>
                </button>
                {(() => {
                  const sellCheck = canSellInventoryItem(inspectedDef);
                  const unitPrice = Math.floor(getItemSellValue(inspectedDef));
                  if (sellCheck.allowed && unitPrice > 0) {
                    return (
                      <button
                        type="button"
                        data-testid="inspector-sell-btn"
                        disabled={Boolean(isInspectedLocked)}
                        onClick={() => {
                          setPendingSellConfirm({
                            source: 'bag',
                            uid: inspectedBagSlot.uid,
                            itemId: inspectedDef.id,
                            name: inspectedDef.name,
                            qty: 1,
                            totalGold: unitPrice,
                          });
                        }}
                        className="min-h-[40px] rounded-xl border border-amber-500/40 bg-[#1c1a12] px-3 text-xs font-semibold text-amber-200 hover:bg-[#2a2517] disabled:opacity-45 whitespace-nowrap"
                      >
                        Sell ({unitPrice.toLocaleString()} gp)
                      </button>
                    );
                  }
                  return (
                    <button
                      type="button"
                      disabled
                      data-testid="inspector-sell-disabled-btn"
                      title={sellCheck.reason || 'This item cannot be sold.'}
                      className="min-h-[40px] rounded-xl border border-slate-700/70 bg-slate-900/60 px-3 text-xs font-medium text-slate-400 cursor-not-allowed whitespace-nowrap flex items-center gap-1.5"
                    >
                      <Ban className="h-3.5 w-3.5 text-slate-500" />
                      <span>Not For Sale</span>
                    </button>
                  );
                })()}
                {character.backpack.length > 1 && (() => {
                  const bagIdx = character.backpack.findIndex((b) => b.uid === inspectedBagSlot.uid);
                  if (bagIdx === -1) return null;
                  return (
                    <div className="flex items-center gap-1" role="group" aria-label="Reorder backpack slot">
                      <button
                        type="button"
                        data-testid="inspector-move-prev-btn"
                        disabled={Boolean(isInspectedLocked) || bagIdx <= 0}
                        title="Move slot earlier"
                        aria-label="Move slot earlier"
                        onClick={() => props.onMoveBackpackSlot(inspectedBagSlot.uid, undefined, bagIdx - 1)}
                        className="flex min-h-[40px] min-w-[36px] items-center justify-center rounded-xl border border-slate-600 bg-[#182132] text-slate-200 hover:bg-slate-800 disabled:opacity-35"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        data-testid="inspector-move-next-btn"
                        disabled={Boolean(isInspectedLocked) || bagIdx >= character.backpack.length - 1}
                        title="Move slot later"
                        aria-label="Move slot later"
                        onClick={() => props.onMoveBackpackSlot(inspectedBagSlot.uid, undefined, bagIdx + 1)}
                        className="flex min-h-[40px] min-w-[36px] items-center justify-center rounded-xl border border-slate-600 bg-[#182132] text-slate-200 hover:bg-slate-800 disabled:opacity-35"
                      >
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })()}
              </>
            )
          )}
        </div>
        {(() => {
          const sellCheck = canSellInventoryItem(inspectedDef);
          const backpackBlocked =
            selectedInspect.source === 'equip' &&
            selectedInspect.slot === 'backpack' &&
            character.backpack.length > 0;
          if (sellCheck.allowed && !backpackBlocked) return null;
          const reason = backpackBlocked
            ? 'Empty your backpack before selling it.'
            : sellCheck.reason || 'This item cannot be sold.';
          return (
            <p
              data-testid="inspector-sell-reason"
              className="text-[11px] text-slate-400 leading-snug"
            >
              Not sellable: {reason}
            </p>
          );
        })()}
      </div>
    );
  };

  const renderGroundDropZone = () =>
    dragItem && (dragItem.source === 'bag' || dragItem.source === 'equip' || dragItem.source === 'hotbar') ? (
      <div
        data-testid="ground-drop-zone"
        data-drop-ground="1"
        onDragEnter={(e) => {
          e.preventDefault();
          updateHoverTargetFromPoint(e.clientX, e.clientY);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          updateHoverTargetFromPoint(e.clientX, e.clientY);
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          commitDropOnTarget({ kind: 'ground' }, e.clientX, e.clientY);
        }}
        className={`flex min-h-[42px] items-center justify-center gap-2 rounded-xl border-2 border-dashed px-3 py-2 text-xs font-semibold transition-colors ${
          hoverTarget?.kind === 'ground'
            ? hoverValid
              ? 'border-amber-400 bg-amber-950/40 text-amber-200'
              : 'border-red-500 bg-red-950/45 text-red-200'
            : 'border-slate-600 bg-[#121824] text-slate-300'
        }`}
      >
        <ArrowDown className="h-4 w-4 text-amber-300" />
        <span>
          {dragItem.source === 'hotbar'
            ? 'Drop to Unassign Hotbar Slot'
            : 'Drop on Ground (or drag outside windows)'}
        </span>
      </div>
    ) : null;

  const renderBackpackSection = () => {
    const isIncomingDrag = Boolean(
      dragItem &&
        (dragItem.source === 'equip' ||
          dragItem.source === 'depot' ||
          dragItem.source === 'shop' ||
          dragItem.source === 'corpse' ||
          dragItem.source === 'ground_bag')
    );
    const isBackpackAreaHover = hoverTarget?.kind === 'backpackArea';
    const isAnyBagCellHover = hoverTarget?.kind === 'bagCell';
    const canFitIncoming = (() => {
      if (!dragItem || !isIncomingDrag) return false;
      if (dragItem.source === 'equip') return canUnequipSlotIntoBag(dragItem.slot);
      const def = ITEMS[dragItem.itemId];
      if (!def) return false;
      const qty = 'qty' in dragItem ? dragItem.qty : 1;
      const addOz = (def.weight || 0) * qty;
      if (usedCap + addOz > maxCap + 0.01) return false;
      if (dragItem.source === 'shop' && character.gold < def.price * qty) return false;
      if (dragItem.source === 'depot' && !nearDepot) return false;
      return canFitItemsInList(character.backpack, maxBagSlots, dragItem.itemId, qty);
    })();
    const incomingHintText =
      dragItem?.source === 'equip'
        ? canFitIncoming
          ? 'Drop to Unequip'
          : 'Not enough room!'
        : dragItem?.source === 'shop'
        ? canFitIncoming
          ? 'Drop to Buy'
          : 'Cannot afford or full!'
        : dragItem?.source === 'depot'
        ? canFitIncoming
          ? 'Drop to Withdraw'
          : !nearDepot
          ? 'Too far from Vault!'
          : 'Too heavy or full!'
        : dragItem?.source === 'corpse' || dragItem?.source === 'ground_bag'
        ? canFitIncoming
          ? 'Drop to Loot'
          : 'Too heavy or full!'
        : '';

    return (
      <div
        ref={backpackSectionRef}
        data-testid="backpack-container"
        data-drop-backpack="1"
        onDragEnter={(e) => {
          if (dragItem) {
            e.preventDefault();
            updateHoverTargetFromPoint(e.clientX, e.clientY);
          }
        }}
        onDragOver={(e) => {
          if (dragItem) {
            e.preventDefault();
            updateHoverTargetFromPoint(e.clientX, e.clientY);
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          commitDropOnTarget({ kind: 'backpackArea' }, e.clientX, e.clientY);
        }}
        className={`rounded-xl border bg-[#0d131d]/75 p-2.5 transition-all ${
          (isBackpackAreaHover || isAnyBagCellHover) && isIncomingDrag
            ? canFitIncoming
              ? 'border-emerald-400 bg-emerald-950/25 ring-2 ring-emerald-400/80'
              : 'border-red-500 bg-red-950/25 ring-2 ring-red-400/85'
            : isIncomingDrag
            ? canFitIncoming
              ? 'border-emerald-500/60 ring-1 ring-emerald-500/40'
              : 'border-red-500/60 ring-1 ring-red-500/40'
            : backpackPulse
            ? 'border-slate-800/90 ring-2 ring-[#f6d365] bg-[#161f30]'
            : 'border-slate-800/90'
        }`}
      >
        <div className="flex items-center justify-between gap-2 text-xs text-slate-300 mb-2">
          <button
            type="button"
            data-testid="backpack-toggle-btn"
            onClick={() => setBackpackOpen((v) => !v)}
            className="flex min-h-[30px] items-center gap-1.5 font-semibold text-[#f6d365] hover:text-amber-200"
          >
            <Backpack className="h-3.5 w-3.5" />
            <span>{ITEMS[character.equipment.backpack || '']?.name || 'Base Pouch'}</span>
            {backpackOpen ? <ChevronUp className="h-3.5 w-3.5 text-slate-400" /> : <ChevronDown className="h-3.5 w-3.5 text-slate-400" />}
          </button>
          <div className="flex items-center gap-1.5">
            {isIncomingDrag && incomingHintText && (
              <span
                data-testid="backpack-unequip-hint"
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                  canFitIncoming
                    ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/50'
                    : 'bg-red-950/80 text-red-300 border border-red-500/50'
                }`}
              >
                {!canFitIncoming && <Lock className="h-2.5 w-2.5" />}
                <span>{incomingHintText}</span>
              </span>
            )}
            <span className="font-mono-num tabular-nums text-[11px] text-slate-400">
              {character.backpack.length} / {maxBagSlots} slots
            </span>
          </div>
        </div>

        {backpackOpen && (
          <>
            {junkTotalCount > 0 && (
              <div
                data-testid="backpack-junk-bar"
                className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-950/25 px-2.5 py-1.5 text-xs shadow-xs"
              >
                <div className="flex items-center gap-1.5 text-amber-200">
                  <Trash2 className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                  <span className="text-[11px]">
                    <strong>{junkTotalCount}</strong> junk item{junkTotalCount > 1 ? 's' : ''}
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="sell-all-junk-btn"
                  onClick={() => setShowSellJunkConfirm(true)}
                  className="flex items-center gap-1.5 rounded-lg border border-amber-500/60 bg-gradient-to-r from-amber-500/30 to-amber-600/30 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:from-amber-500/40 hover:to-amber-600/40 active:scale-95 transition-all shadow-sm"
                >
                  <Coins className="h-3.5 w-3.5 text-amber-300" />
                  <span>Sell All Junk (+{junkTotalGold} gp)</span>
                </button>
              </div>
            )}
            {/* Backpack filter bar */}
            <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5 border-b border-slate-800/80 pb-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setBackpackCategoryFilter('all')}
                  className={`rounded-md px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                    backpackCategoryFilter === 'all'
                      ? 'bg-[#b8914c] text-slate-950 font-bold'
                      : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setBackpackCategoryFilter('gear')}
                  className={`rounded-md px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                    backpackCategoryFilter === 'gear'
                      ? 'bg-[#b8914c] text-slate-950 font-bold'
                      : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Gear
                </button>
                <button
                  type="button"
                  onClick={() => setBackpackCategoryFilter('consumable')}
                  className={`rounded-md px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                    backpackCategoryFilter === 'consumable'
                      ? 'bg-[#b8914c] text-slate-950 font-bold'
                      : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Food & Potions
                </button>
              </div>

              <button
                type="button"
                data-testid="toggle-filter-junk-btn"
                onClick={() => setFilterOutJunk((prev) => !prev)}
                className={`flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-semibold transition-all ${
                  filterOutJunk
                    ? 'border-amber-500/50 bg-amber-950/40 text-amber-300'
                    : 'border-slate-700 bg-slate-800/40 text-slate-400 hover:text-slate-300'
                }`}
                title="Toggle hiding Willow Fishing Rod, tools, and creature trophies from inventory"
              >
                {filterOutJunk ? <EyeOff className="h-3 w-3 text-amber-400" /> : <Eye className="h-3 w-3 text-slate-400" />}
                <span>{filterOutJunk ? 'Hide Junk' : 'Show Junk'}</span>
                {junkFilteredCount > 0 && (
                  <span className="rounded bg-amber-900/60 px-1 py-px text-[9.5px] font-bold text-amber-200">
                    {junkFilteredCount}
                  </span>
                )}
              </button>
            </div>

            {(() => {
              const visibleEntries = character.backpack
                .map((slot, originalIdx) => ({ slot, originalIdx }))
                .filter(({ slot }) => {
                  const def = ITEMS[slot.itemId];
                  if (!def) return false;
                  if (filterOutJunk && isUnsellableOrJunkItem(def)) {
                    return false;
                  }
                  if (backpackCategoryFilter === 'gear') {
                    return Boolean(def.slot || def.attack || def.defense || def.armor);
                  }
                  if (backpackCategoryFilter === 'consumable') {
                    return (
                      def.category === 'potion' ||
                      def.subType === 'consumable' ||
                      isFoodItem(def) ||
                      Boolean(def.healHp || def.healMp)
                    );
                  }
                  return true;
                });

              return (
                <div data-testid="backpack-grid" className="grid grid-cols-4 gap-1.5">
                  {Array.from({ length: maxBagSlots }, (_, idx) => {
                    const entry = visibleEntries[idx];
                    const isCellDragOver =
                      hoverTarget?.kind === 'bagCell' && hoverTarget.index === idx;

                    if (!entry) {
                      return (
                        <div
                          key={`empty-${idx}`}
                          data-testid={`bag-cell-${idx}`}
                          data-drop-cell={idx}
                          onDragEnter={(e) => {
                            if (dragItem) {
                              e.preventDefault();
                              updateHoverTargetFromPoint(e.clientX, e.clientY);
                            }
                          }}
                          onDragOver={(e) => {
                            if (dragItem) {
                              e.preventDefault();
                              updateHoverTargetFromPoint(e.clientX, e.clientY);
                            }
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            commitDropOnTarget({ kind: 'bagCell', index: idx, origIdx: idx }, e.clientX, e.clientY);
                          }}
                          className={`relative flex min-h-[58px] flex-col items-center justify-center rounded-lg border border-dashed text-[10px] font-mono-num tabular-nums transition-colors ${
                            isCellDragOver
                              ? !hoverValid
                                ? 'border-red-500 bg-red-950/45 text-red-300'
                                : 'border-emerald-400 bg-emerald-950/35 text-emerald-300'
                              : 'border-slate-800 bg-[#0b1019]/80 text-slate-600'
                          }`}
                        >
                          {isCellDragOver && !hoverValid ? (
                            <Lock className="h-4 w-4 text-red-300" />
                          ) : (
                            <span>#{idx + 1}</span>
                          )}
                        </div>
                      );
                    }

                    const { slot, originalIdx } = entry;
                    const def = ITEMS[slot.itemId];
                    if (!def) return null;
                    const isSelected = selectedInspect?.source === 'bag' && selectedInspect.uid === slot.uid;
                    const isLocked = lockedTradeUid === slot.uid;
                    const potionLevelLocked = Boolean(
                      def.category === 'potion' && !isFoodItem(def) && def.minLevel && character.level < def.minLevel
                    );
                    const lifted = isLifted({ source: 'bag', uid: slot.uid });
                    const stackWeight = Math.round((def.weight || 0) * slot.qty * 10) / 10;

                    return (
                      <button
                        key={slot.uid}
                        type="button"
                        data-testid={`bag-cell-${idx}`}
                        data-drop-cell={idx}
                        data-drop-orig-idx={originalIdx}
                        data-drop-uid={slot.uid}
                        draggable={!isLocked}
                        onPointerDown={(e) => {
                          if (!isLocked) e.stopPropagation();
                        }}
                        onContextMenu={(e) => {
                          if (isLocked) return;
                          openItemContextMenu(e, { source: 'bag', uid: slot.uid, itemId: slot.itemId, qty: slot.qty });
                        }}
                        onTouchStart={(e) => {
                          if (isLocked) return;
                          e.stopPropagation();
                          startTouchDrag(e, { source: 'bag', uid: slot.uid, itemId: slot.itemId, qty: slot.qty });
                        }}
                        onTouchMove={moveTouchDrag}
                        onTouchEnd={endTouchDrag}
                        onTouchCancel={endTouchDrag}
                        title={`${def.name}${slot.qty > 1 ? ` x${slot.qty}` : ''}${def.minLevel ? ` · Requires Lv.${def.minLevel}` : ''}${def.attack ? ` · Atk ${def.attack}` : ''}${def.defense ? ` · Def ${def.defense}` : ''}${def.armor ? ` · Arm ${def.armor}` : ''}${isFoodItem(def) && def.feedDurationSec ? ` · Feeds ${formatFeedDuration(def.feedDurationSec)}` : ''}${def.healHp ? ` · Restores ${def.healHp} HP` : ''}${def.healMp ? ` · Restores ${def.healMp} MP` : ''} · ${stackWeight.toFixed(1)} oz (${def.rarity})`}
                        onDragStart={(e) => {
                          if (isLocked) return;
                          beginMouseDrag(e, { source: 'bag', uid: slot.uid, itemId: slot.itemId, qty: slot.qty });
                        }}
                        onDragEnd={endMouseDrag}
                        onDragEnter={(e) => {
                          if (dragItem && !(dragItem.source === 'bag' && dragItem.uid === slot.uid)) {
                            e.preventDefault();
                            updateHoverTargetFromPoint(e.clientX, e.clientY);
                          }
                        }}
                        onDragOver={(e) => {
                          if (dragItem && !(dragItem.source === 'bag' && dragItem.uid === slot.uid)) {
                            e.preventDefault();
                            updateHoverTargetFromPoint(e.clientX, e.clientY);
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          commitDropOnTarget(
                            { kind: 'bagCell', index: idx, origIdx: originalIdx, toUid: slot.uid },
                            e.clientX,
                            e.clientY
                          );
                        }}
                        onClick={() => {
                          if (consumeSuppressedClick()) return;
                          setSplitQtyInput(Math.max(1, Math.floor(slot.qty / 2)));
                          setSelectedInspect((prev) =>
                            prev?.source === 'bag' && prev.uid === slot.uid ? null : { source: 'bag', uid: slot.uid, itemId: slot.itemId }
                          );
                        }}
                        onDoubleClick={() => {
                          if (!isLocked && (def.category !== 'loot' || def.subType === 'consumable' || Boolean(def.healHp || def.healMp))) {
                            if (def.slot) {
                              dispatchEquipItem(slot.uid, def.slot);
                            } else {
                              props.onUseItem(slot.uid);
                            }
                            setSelectedInspect(null);
                          }
                        }}
                        className={`relative flex min-h-[58px] flex-col items-center justify-center gap-0.5 rounded-lg border p-1 transition-all ${
                          lifted
                            ? 'opacity-30 grayscale border-dashed border-amber-300/70 bg-[#0d131d]'
                            : isCellDragOver
                            ? !hoverValid
                              ? 'border-red-500 bg-red-950/55 ring-1 ring-red-400/80'
                              : 'border-emerald-400 bg-emerald-950/40 ring-1 ring-emerald-400/75'
                            : isSelected
                            ? 'border-[#f6d365] bg-[#1b2434]'
                            : potionLevelLocked
                            ? 'border-amber-500/45 bg-[#121824] opacity-70 hover:border-amber-400/75'
                            : 'border-slate-700/80 bg-[#141c29] hover:border-slate-500'
                        }`}
                        style={{
                          borderColor: !lifted && !isCellDragOver && !isSelected && !potionLevelLocked ? `${RARITY_COLORS[def.rarity]}55` : undefined,
                        }}
                      >
                        {isCellDragOver && !hoverValid && (
                          <span className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-lg bg-red-950/55">
                            <Lock className="h-4 w-4 text-red-300" />
                          </span>
                        )}
                        <ItemIcon itemId={slot.itemId} size={28} />
                        <span className="w-full truncate text-center text-[9px] font-semibold leading-tight" style={{ color: RARITY_COLORS[def.rarity] }}>
                          {def.name}
                        </span>
                        {/* Readable Attack / Defense / Armor / Consumable Stat Tag */}
                        {def.attack ? (
                          <span className="font-mono-num tabular-nums text-[8.5px] font-bold text-rose-300 leading-none">
                            Atk {def.attack}
                          </span>
                        ) : def.defense ? (
                          <span className="font-mono-num tabular-nums text-[8.5px] font-bold text-sky-300 leading-none">
                            Def {def.defense}
                          </span>
                        ) : def.armor ? (
                          <span className="font-mono-num tabular-nums text-[8.5px] font-bold text-amber-300 leading-none">
                            Arm {def.armor}
                          </span>
                        ) : isFoodItem(def) && def.feedDurationSec ? (
                          <span className="font-mono-num tabular-nums text-[8.5px] font-bold text-amber-300 leading-none">
                            +{formatFeedDuration(def.feedDurationSec)}
                          </span>
                        ) : def.healHp ? (
                          <span className="font-mono-num tabular-nums text-[8.5px] font-bold text-emerald-300 leading-none">
                            +{def.healHp} HP
                          </span>
                        ) : def.healMp ? (
                          <span className="font-mono-num tabular-nums text-[8.5px] font-bold text-indigo-300 leading-none">
                            +{def.healMp} MP
                          </span>
                        ) : null}

                        {slot.qty > 1 && (
                          <span className="absolute right-1 top-0.5 rounded bg-black/80 px-1 py-px font-mono-num tabular-nums text-[9px] font-bold leading-none text-amber-200">
                            {slot.qty}
                          </span>
                        )}
                        {isLocked ? (
                          <span title="Locked in active trade" className="absolute left-1 top-0.5 rounded bg-amber-950/90 p-0.5 text-amber-300">
                            <Lock className="h-2.5 w-2.5" />
                          </span>
                        ) : potionLevelLocked && def.minLevel ? (
                          <span
                            data-testid={`bag-lock-${slot.itemId}`}
                            title={`Requires Level ${def.minLevel}`}
                            className="absolute left-1 top-0.5 inline-flex items-center gap-0.5 rounded bg-amber-950/95 px-1 py-px font-mono-num text-[7.5px] font-bold text-amber-300"
                          >
                            <Lock className="h-2 w-2" />
                            Lv.{def.minLevel}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              );
            })()}
          </>
        )}
      </div>
    );
  };

  return (
    <>
      {/* 1. UNIFIED INVENTORY & EQUIPMENT WINDOW */}
      <HudWindow
        id="win_inventory"
        title="Inventory & Gear"
        subtitle={`${character.gold} gp · ${character.backpack.length}/${maxBagSlots} bag · Bless ${character.blessings || 0}/5`}
        icon={<Backpack className="h-4 w-4" />}
        layout={hudLayout.items.win_inventory}
        editMode={editHudMode}
        selected={selectedHudId === 'win_inventory'}
        onSelect={onSelectHudId}
        onBringToFront={onBringToFront}
        onUpdateLayout={onUpdateHudLayout}
        onClose={() => closeWindow('win_inventory')}
        onResetWindow={() => onResetHudElement('win_inventory')}
        testId="window-inventory"
      >
        <div className="flex flex-col md:flex-row md:items-start gap-3">
          <div className="w-full md:w-[232px] shrink-0">{renderEquipPaperDollPanel()}</div>
          <div className="flex-1 min-w-0 space-y-2.5">
            {renderCombatStatsCard()}
            {renderInspectorCard()}
            {renderBackpackSection()}
            {renderGroundDropZone()}
          </div>
        </div>
      </HudWindow>

      {/* 2. STANDALONE EQUIPMENT WINDOW (Open simultaneously with Backpack/Skills!) */}
      <HudWindow
        id="win_equipment"
        title="Equipment"
        subtitle={`Lv.${character.level} · Atk ${combatStats.attack} · Arm ${combatStats.armor}`}
        icon={<Shield className="h-4 w-4" />}
        layout={hudLayout.items.win_equipment}
        editMode={editHudMode}
        selected={selectedHudId === 'win_equipment'}
        onSelect={onSelectHudId}
        onBringToFront={onBringToFront}
        onUpdateLayout={onUpdateHudLayout}
        onClose={() => closeWindow('win_equipment')}
        onResetWindow={() => onResetHudElement('win_equipment')}
        testId="window-equipment"
      >
        <div className="space-y-2.5">
          {renderEquipPaperDollPanel()}
          {renderCombatStatsCard()}
          {renderInspectorCard('equip')}
        </div>
      </HudWindow>

      {/* 3. STANDALONE BACKPACK WINDOW */}
      <HudWindow
        id="win_backpack"
        title="Backpack"
        subtitle={`${character.backpack.length}/${maxBagSlots} slots · ${usedCap.toFixed(1)}/${maxCap} oz`}
        icon={<Backpack className="h-4 w-4" />}
        layout={hudLayout.items.win_backpack}
        editMode={editHudMode}
        selected={selectedHudId === 'win_backpack'}
        onSelect={onSelectHudId}
        onBringToFront={onBringToFront}
        onUpdateLayout={onUpdateHudLayout}
        onClose={() => closeWindow('win_backpack')}
        onResetWindow={() => onResetHudElement('win_backpack')}
        headerExtra={
          <span className="font-mono-num text-[10.5px] font-bold text-amber-300 px-1">
            {character.gold} gp
          </span>
        }
        testId="window-backpack"
      >
        <div className="space-y-2.5">
          {renderInspectorCard('bag')}
          {renderBackpackSection()}
          {renderGroundDropZone()}
        </div>
      </HudWindow>

      {/* 4. SHOP WINDOW */}
      <HudWindow
        id="win_shop"
        title="Realm Armory & Shop"
        subtitle={`Cap ${usedCap.toFixed(1)}/${maxCap} oz`}
        icon={<ShoppingBag className="h-4 w-4" />}
        layout={hudLayout.items.win_shop}
        editMode={editHudMode}
        selected={selectedHudId === 'win_shop'}
        onSelect={onSelectHudId}
        onBringToFront={onBringToFront}
        onUpdateLayout={onUpdateHudLayout}
        onClose={() => closeWindow('win_shop')}
        onResetWindow={() => onResetHudElement('win_shop')}
        headerExtra={
          <span className="font-mono-num text-[10.5px] font-bold text-amber-300 px-1">
            {character.gold} gp
          </span>
        }
        testId="window-shop"
      >
        <div
          data-drop-shop="1"
          onDragEnter={(e) => {
            if (dragItem) {
              e.preventDefault();
              updateHoverTargetFromPoint(e.clientX, e.clientY);
            }
          }}
          onDragOver={(e) => {
            if (dragItem) {
              e.preventDefault();
              updateHoverTargetFromPoint(e.clientX, e.clientY);
            }
          }}
          onDrop={(e) => {
            if (!dragItem) return;
            e.preventDefault();
            e.stopPropagation();
            commitDropOnTarget({ kind: 'shop' }, e.clientX, e.clientY);
          }}
          className={`space-y-3 rounded-xl transition-all ${
            hoverTarget?.kind === 'shop' && dragItem && dragItem.source !== 'shop'
              ? hoverValid
                ? 'ring-2 ring-emerald-400/80 bg-emerald-950/15'
                : 'ring-2 ring-red-500/80 bg-red-950/15'
              : ''
          }`}
        >
          {/* Sell-by-Drag Banner when dragging Backpack or Equipment item over Shop */}
          {dragItem && (dragItem.source === 'bag' || dragItem.source === 'equip') && (() => {
            const sellDef = ITEMS[dragItem.itemId];
            if (!sellDef) return null;
            const sellCheck = canSellInventoryItem(sellDef);
            const backpackBlocked =
              dragItem.source === 'equip' &&
              dragItem.slot === 'backpack' &&
              character.backpack.length > 0;
            const unitPrice = Math.floor(getItemSellValue(sellDef));
            const canSellHere = sellCheck.allowed && !backpackBlocked && unitPrice > 0;
            return (
              <div
                data-testid="shop-sell-drop-banner"
                className={`flex items-center justify-between gap-2 rounded-xl border-2 border-dashed px-3 py-2 text-xs font-bold ${
                  canSellHere
                    ? 'border-emerald-400 bg-emerald-950/50 text-emerald-200'
                    : 'border-red-500 bg-red-950/50 text-red-200'
                }`}
              >
                <span className="flex items-center gap-2">
                  {!canSellHere && <Lock className="h-4 w-4 shrink-0" />}
                  <span>
                    {canSellHere
                      ? `Drop here to Sell ${sellDef.name} (+${unitPrice.toLocaleString()} gp)`
                      : backpackBlocked
                      ? 'Empty your backpack before selling it.'
                      : sellCheck.reason || `${sellDef.name} cannot be sold.`}
                  </span>
                </span>
              </div>
            );
          })()}

          {/* ELDORIA MERCHANT SHOP BODY */}
          {(() => {
            const visibleShopIds = SHOP_STOCK.filter((itemId) => {
              const def = ITEMS[itemId];
              if (!def) return false;
              if (!isItemAllowedInNpcShop(itemId)) return false;
              if (shopCategory === 'all') return true;
              if (shopCategory === 'weapons') return def.category === 'weapon';
              if (shopCategory === 'armor') {
                return (
                  (def.category === 'shield' &&
                    def.subType !== 'arrow' &&
                    def.subType !== 'bolt') ||
                  def.category === 'armor' ||
                  def.category === 'head' ||
                  def.slot === 'head' ||
                  def.category === 'legs' ||
                  def.category === 'boots' ||
                  def.category === 'amulet' ||
                  def.category === 'ring' ||
                  def.category === 'backpack'
                );
              }
              return (
                def.category === 'potion' ||
                def.subType === 'consumable' ||
                isFoodItem(def) ||
                def.category === 'tool' ||
                def.subType === 'arrow' ||
                def.subType === 'bolt'
              );
            });

            return (
              <>
                <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#f6d365]">
                      Realm Armory &amp; Coastal Bazaar
                    </h2>
                    <p className="text-xs text-slate-400 font-mono-num tabular-nums">
                      Drag items to/from Backpack · Cap {usedCap.toFixed(1)}/{maxCap} oz
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 font-mono-num tabular-nums text-sm font-semibold text-amber-300">
                    <Coins className="h-4 w-4 text-amber-400" />
                    <span>{character.gold} gp</span>
                  </div>
                </div>

                {/* Sell All Junk Merchant Action */}
                {junkTotalCount > 0 && (
                  <div
                    data-testid="shop-junk-banner"
                    className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/50 bg-gradient-to-r from-amber-950/40 via-[#1c1a12] to-amber-950/30 p-2.5 text-xs shadow-md"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-bold text-amber-200">
                        <Coins className="h-4 w-4 text-amber-400 shrink-0" />
                        <span>Sell All Junk to Armory</span>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate">
                        {junkTotalCount} non-combat trophy/item{junkTotalCount > 1 ? 's' : ''} in backpack
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid="shop-sell-all-junk-btn"
                      onClick={() => setShowSellJunkConfirm(true)}
                      className="flex items-center gap-1.5 rounded-xl border border-amber-500/70 bg-gradient-to-b from-amber-500 to-amber-600 px-3 py-1.5 font-bold text-slate-950 hover:brightness-110 active:scale-95 transition-all shadow-sm shrink-0 whitespace-nowrap"
                    >
                      <Coins className="h-3.5 w-3.5" />
                      <span>Sell All ({junkTotalGold} gp)</span>
                    </button>
                  </div>
                )}

                {/* Shop Category Filter Bar */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'weapons', label: 'Weapons' },
                      { id: 'armor', label: 'Armor & Gear' },
                      { id: 'consumables', label: 'Consumables' },
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setShopCategory(cat.id)}
                      className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        shopCategory === cat.id
                          ? 'bg-[#b8914c] text-[#0d1117]'
                          : 'bg-[#17202e] text-slate-300 hover:bg-[#1f2b3d]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {visibleShopIds.map((itemId) => {
                    const def = ITEMS[itemId];
                    if (!def) return null;
                    const canAfford1 = character.gold >= def.price;
                    const fitsCap1 = usedCap + (def.weight || 0) <= maxCap + 0.01;
                    const canAfford20 = character.gold >= def.price * 20;
                    const fitsCap20 = usedCap + (def.weight || 0) * 20 <= maxCap + 0.01;
                    const potionLevelLocked = Boolean(
                      def.category === 'potion' && !isFoodItem(def) && def.minLevel && character.level < def.minLevel
                    );
                    const equipCheck = def.slot ? canEquipItem(character, def) : potionLevelLocked ? { ok: false } : { ok: true };
                    const lifted = isLifted({ source: 'shop', itemId });

                    return (
                      <div
                        key={itemId}
                        draggable={!potionLevelLocked}
                        onPointerDown={(e) => e.stopPropagation()}
                        onDragStart={(e) => {
                          if (potionLevelLocked) return;
                          beginMouseDrag(e, { source: 'shop', itemId, qty: 1 });
                        }}
                        onDragEnd={endMouseDrag}
                        onTouchStart={(e) => {
                          if (potionLevelLocked) return;
                          e.stopPropagation();
                          startTouchDrag(e, { source: 'shop', itemId, qty: 1 });
                        }}
                        onTouchMove={moveTouchDrag}
                        onTouchEnd={endTouchDrag}
                        onTouchCancel={endTouchDrag}
                        title={
                          potionLevelLocked && def.minLevel
                            ? `${def.name} requires Level ${def.minLevel}`
                            : `Drag ${def.name} into Backpack to buy or tap Buy`
                        }
                        className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition-all ${
                          potionLevelLocked ? 'cursor-not-allowed opacity-75' : 'cursor-grab active:cursor-grabbing'
                        } ${
                          lifted
                            ? 'opacity-30 grayscale border-dashed border-amber-300/70 bg-[#101622]'
                            : 'border-slate-700/80 bg-[#151d2b]'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <ItemIcon itemId={itemId} size={34} />
                          <div className="min-w-0">
                            <div
                              className="truncate text-xs font-semibold"
                              style={{ color: RARITY_COLORS[def.rarity] }}
                            >
                              {def.name}
                            </div>
                            <div className="truncate text-[11px] text-slate-400">
                              {def.attack ? `Atk ${def.attack} ` : ''}
                              {def.defense ? `Def ${def.defense} ` : ''}
                              {def.armor ? `Arm ${def.armor} ` : ''}
                              {def.magicBonus ? `Mag +${def.magicBonus} ` : ''}
                              {def.healingBonus ? `Heal +${def.healingBonus}% ` : ''}
                              {def.manaBonus ? `MP +${def.manaBonus} ` : ''}
                              {isFoodItem(def) && def.feedDurationSec
                                ? `Feeds +${formatFeedDuration(def.feedDurationSec)} (${def.foodGroup}) `
                                : ''}
                              {!def.attack &&
                              !def.defense &&
                              !def.armor &&
                              !def.magicBonus &&
                              !def.healingBonus &&
                              !def.manaBonus &&
                              !isFoodItem(def)
                                ? def.description
                                : ''}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-mono-num tabular-nums">
                              <span className="text-amber-300">{def.price} gp</span>
                              <span aria-hidden="true" className="text-slate-600">·</span>
                              <span className="text-slate-400">{(def.weight || 0).toFixed(1)} oz</span>
                              {!equipCheck.ok && (
                                <>
                                  <span aria-hidden="true" className="text-slate-600">·</span>
                                  <span className="inline-flex items-center gap-0.5 text-amber-400 font-semibold">
                                    <Lock className="h-2.5 w-2.5" />
                                    {def.minLevel && character.level < def.minLevel
                                      ? `Requires Lv.${def.minLevel}`
                                      : def.allowedVocations
                                      ? def.allowedVocations
                                          .map((v) => VOCATIONS[v]?.name || v)
                                          .join('/')
                                      : 'Locked'}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={!canAfford1 || !fitsCap1 || potionLevelLocked}
                            onClick={() => {
                              if (consumeSuppressedClick()) return;
                              props.onBuyItem(itemId, 1);
                            }}
                            className="min-h-[44px] rounded-lg bg-[#b8914c] px-3 text-xs font-semibold text-[#0d1117] disabled:opacity-40 whitespace-nowrap"
                          >
                            {potionLevelLocked && def.minLevel ? `Lv.${def.minLevel}` : !fitsCap1 ? 'Heavy' : 'Buy'}
                          </button>
                          {def.stackable && (
                            <button
                              type="button"
                              disabled={!canAfford20 || !fitsCap20 || potionLevelLocked}
                              onClick={() => {
                                if (consumeSuppressedClick()) return;
                                props.onBuyItem(itemId, 20);
                              }}
                              className="min-h-[44px] rounded-lg border border-[#b8914c]/60 bg-[#231d11] px-2.5 text-xs font-semibold text-[#f6d365] disabled:opacity-40 whitespace-nowrap"
                            >
                              20x
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            );
          })()}
        </div>
      </HudWindow>

      {/* 5. ROYAL BANK & ELDORIA DEPOT VAULT WINDOW */}
      <HudWindow
        id="win_vault"
        title="Bank & Depot Vault"
        subtitle={`${character.bankGold || 0} gp in Bank · ${(character.depot || []).length}/40 stacks`}
        icon={<Vault className="h-4 w-4" />}
        layout={hudLayout.items.win_vault}
        editMode={editHudMode}
        selected={selectedHudId === 'win_vault'}
        onSelect={onSelectHudId}
        onBringToFront={onBringToFront}
        onUpdateLayout={onUpdateHudLayout}
        onClose={() => closeWindow('win_vault')}
        onResetWindow={() => onResetHudElement('win_vault')}
        testId="window-vault"
      >
        <div className="space-y-4">
              {/* Royal Bank Card */}
              <div className="rounded-xl border border-[#b8914c]/40 bg-[#151d2b] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Landmark className="h-4 w-4 text-amber-300" />
                    <div>
                      <h2 className="font-display text-sm font-bold text-[#f6d365]">
                        Royal &amp; Maritime Bank — {closestBankNpc.name}
                      </h2>
                      <p className="text-[11px] text-slate-400">
                        {!isOnSurface
                          ? `Subterranean Floor ${props.playerFloor} — ascend to surface to access bank`
                          : nearBanker
                          ? 'At Bank counter — deposits & withdrawals active'
                          : `Walk to ${closestBankNpc.name} (${closestBankNpc.role}) to deposit or withdraw`}
                      </p>
                    </div>
                  </div>
                  {!nearBanker && isOnSurface && (
                    <button
                      type="button"
                      onClick={() => {
                        props.onWalkToQuest(closestBankNpc.x, closestBankNpc.z);
                        onClose();
                      }}
                      className="min-h-[34px] rounded-lg bg-sky-600 px-2.5 text-[11px] font-bold text-white shrink-0"
                    >
                      Walk There
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg border border-slate-800 bg-[#0d121a] px-3 py-2">
                    <div className="text-slate-400 text-[10.5px]">Carried Gold</div>
                    <div className="font-mono-num font-bold text-amber-300 text-sm">
                      {character.gold.toLocaleString()} gp
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0d121a] px-3 py-2">
                    <div className="text-slate-400 text-[10.5px]">Royal Bank Balance</div>
                    <div
                      data-testid="bank-balance-value"
                      className="font-mono-num font-bold text-emerald-300 text-sm"
                    >
                      {(character.bankGold || 0).toLocaleString()} gp
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    value={bankAmountInput}
                    onChange={(e) => setBankAmountInput(Math.max(1, Number(e.target.value) || 1))}
                    className="min-h-[38px] w-24 rounded-lg border border-slate-700 bg-[#0b1017] px-2.5 text-xs font-mono-num text-white"
                  />
                  <button
                    type="button"
                    disabled={!nearBanker || character.gold < 1}
                    data-testid="bank-deposit-btn"
                    onClick={() => {
                      soundEngine.playConfirmThump();
                      props.onBankDeposit(Math.min(character.gold, Math.max(1, bankAmountInput)));
                    }}
                    className="min-h-[38px] rounded-lg bg-[#b8914c] px-3 text-xs font-bold text-[#0d1117] disabled:opacity-40"
                  >
                    Deposit
                  </button>
                  <button
                    type="button"
                    disabled={!nearBanker || (character.bankGold || 0) < 1}
                    data-testid="bank-withdraw-btn"
                    onClick={() => {
                      soundEngine.playConfirmThump();
                      props.onBankWithdraw(
                        Math.min(character.bankGold || 0, Math.max(1, bankAmountInput))
                      );
                    }}
                    className="min-h-[38px] rounded-lg border border-emerald-500/60 bg-emerald-950/60 px-3 text-xs font-bold text-emerald-200 disabled:opacity-40"
                  >
                    Withdraw
                  </button>
                  <button
                    type="button"
                    disabled={!nearBanker || character.gold < 1}
                    onClick={() => {
                      soundEngine.playConfirmThump();
                      props.onBankDeposit(character.gold);
                    }}
                    className="min-h-[38px] rounded-lg border border-slate-700 bg-[#101620] px-2.5 text-[11px] font-semibold text-amber-200 disabled:opacity-40"
                  >
                    Deposit All
                  </button>
                </div>
              </div>

              {/* Eldoria Depot Vault Card */}
              <div
                data-drop-depot-vault="1"
                onDragEnter={(e) => {
                  if (dragItem) {
                    e.preventDefault();
                    updateHoverTargetFromPoint(e.clientX, e.clientY);
                  }
                }}
                onDragOver={(e) => {
                  if (dragItem) {
                    e.preventDefault();
                    updateHoverTargetFromPoint(e.clientX, e.clientY);
                  }
                }}
                onDrop={(e) => {
                  if (!dragItem) return;
                  e.preventDefault();
                  e.stopPropagation();
                  commitDropOnTarget({ kind: 'depotVault' }, e.clientX, e.clientY);
                }}
                className={`rounded-xl border p-3.5 space-y-3 transition-all ${
                  (hoverTarget?.kind === 'depotVault' || hoverTarget?.kind === 'depotCell') && dragItem
                    ? hoverValid
                      ? 'border-emerald-400 bg-emerald-950/25 ring-2 ring-emerald-400/75'
                      : 'border-red-500 bg-red-950/25 ring-2 ring-red-400/75'
                    : 'border-sky-500/35 bg-[#131b29]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Vault className="h-4 w-4 text-sky-300" />
                    <div>
                      <h2 className="font-display text-sm font-bold text-sky-200">
                        Realm Depot Vault — {closestDepotNpc.name}
                      </h2>
                      <p className="text-[11px] text-slate-400">
                        {(character.depot || []).length}/40 stacks · Cap {usedCap.toFixed(1)}/{maxCap} oz
                      </p>
                    </div>
                  </div>
                  {!nearDepot && isOnSurface && (
                    <button
                      type="button"
                      onClick={() => {
                        props.onWalkToQuest(closestDepotNpc.x, closestDepotNpc.z);
                        onClose();
                      }}
                      className="min-h-[34px] rounded-lg bg-sky-600 px-2.5 text-[11px] font-bold text-white shrink-0"
                    >
                      Walk There
                    </button>
                  )}
                </div>

                {/* Stored Depot Items */}
                <div>
                  <div className="text-[11px] font-semibold text-slate-300 mb-1.5">
                    Stored Inside Vault (Drag to Backpack or reorder)
                  </div>
                  {(character.depot || []).length === 0 ? (
                    <p className="rounded-lg border border-slate-800 bg-[#0d121a] p-2.5 text-center text-[11px] text-slate-400">
                      Your depot vault is empty. Drag items here or use Store below.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[150px] overflow-y-auto">
                      {(character.depot || []).map((slot, idx) => {
                        const def = ITEMS[slot.itemId];
                        if (!def) return null;
                        const lifted = isLifted({ source: 'depot', uid: slot.uid });
                        const isCellHover =
                          hoverTarget?.kind === 'depotCell' && hoverTarget.uid === slot.uid;
                        return (
                          <div
                            key={slot.uid}
                            data-drop-depot-uid={slot.uid}
                            data-drop-depot-idx={idx}
                            draggable
                            onPointerDown={(e) => e.stopPropagation()}
                            onDragStart={(e) =>
                              beginMouseDrag(e, {
                                source: 'depot',
                                uid: slot.uid,
                                itemId: slot.itemId,
                                qty: slot.qty,
                              })
                            }
                            onDragEnd={endMouseDrag}
                            onTouchStart={(e) => {
                              e.stopPropagation();
                              startTouchDrag(e, {
                                source: 'depot',
                                uid: slot.uid,
                                itemId: slot.itemId,
                                qty: slot.qty,
                              });
                            }}
                            onTouchMove={moveTouchDrag}
                            onTouchEnd={endTouchDrag}
                            onTouchCancel={endTouchDrag}
                            onDragEnter={(e) => {
                              if (dragItem) {
                                e.preventDefault();
                                updateHoverTargetFromPoint(e.clientX, e.clientY);
                              }
                            }}
                            onDragOver={(e) => {
                              if (dragItem) {
                                e.preventDefault();
                                updateHoverTargetFromPoint(e.clientX, e.clientY);
                              }
                            }}
                            onDrop={(e) => {
                              if (!dragItem) return;
                              e.preventDefault();
                              e.stopPropagation();
                              commitDropOnTarget(
                                { kind: 'depotCell', uid: slot.uid, index: idx },
                                e.clientX,
                                e.clientY
                              );
                            }}
                            className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 transition-all cursor-grab active:cursor-grabbing ${
                              lifted
                                ? 'opacity-30 grayscale border-dashed border-amber-300/70 bg-[#0b0f17]'
                                : isCellHover
                                ? hoverValid
                                  ? 'border-emerald-400 bg-emerald-950/35'
                                  : 'border-red-500 bg-red-950/35'
                                : 'border-slate-700/80 bg-[#0d121a]'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <ItemIcon itemId={slot.itemId} size={28} />
                              <div className="min-w-0">
                                <div
                                  className="truncate text-xs font-semibold"
                                  style={{ color: RARITY_COLORS[def.rarity] }}
                                >
                                  {def.name} {slot.qty > 1 ? `x${slot.qty}` : ''}
                                </div>
                                <div className="text-[10px] font-mono-num tabular-nums text-slate-400">
                                  {((def.weight || 0) * slot.qty).toFixed(1)} oz
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={!nearDepot}
                              onClick={() => {
                                if (consumeSuppressedClick()) return;
                                props.onDepotWithdraw(slot.uid, slot.qty);
                              }}
                              className="min-h-[36px] rounded-md bg-sky-600 px-2.5 text-[11px] font-bold text-white disabled:opacity-40 shrink-0"
                            >
                              Take
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Deposit from Backpack */}
                <div>
                  <div className="text-[11px] font-semibold text-slate-300 mb-1.5">
                    Store from Backpack
                  </div>
                  {character.backpack.length === 0 ? (
                    <p className="text-[11px] text-slate-400">No items in backpack.</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[150px] overflow-y-auto">
                      {character.backpack.map((slot) => {
                        const def = ITEMS[slot.itemId];
                        if (!def) return null;
                        const lifted = isLifted({ source: 'bag', uid: slot.uid });
                        return (
                          <div
                            key={slot.uid}
                            draggable
                            onPointerDown={(e) => e.stopPropagation()}
                            onDragStart={(e) =>
                              beginMouseDrag(e, {
                                source: 'bag',
                                uid: slot.uid,
                                itemId: slot.itemId,
                                qty: slot.qty,
                              })
                            }
                            onDragEnd={endMouseDrag}
                            onTouchStart={(e) => {
                              e.stopPropagation();
                              startTouchDrag(e, {
                                source: 'bag',
                                uid: slot.uid,
                                itemId: slot.itemId,
                                qty: slot.qty,
                              });
                            }}
                            onTouchMove={moveTouchDrag}
                            onTouchEnd={endTouchDrag}
                            onTouchCancel={endTouchDrag}
                            className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 transition-all cursor-grab active:cursor-grabbing ${
                              lifted
                                ? 'opacity-30 grayscale border-dashed border-amber-300/70 bg-[#0b1019]'
                                : 'border-slate-800 bg-[#101622]'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <ItemIcon itemId={slot.itemId} size={28} />
                              <div className="min-w-0">
                                <div
                                  className="truncate text-xs font-semibold"
                                  style={{ color: RARITY_COLORS[def.rarity] }}
                                >
                                  {def.name} {slot.qty > 1 ? `x${slot.qty}` : ''}
                                </div>
                                <div className="text-[10px] font-mono-num tabular-nums text-slate-400">
                                  {((def.weight || 0) * slot.qty).toFixed(1)} oz
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={!nearDepot}
                              onClick={() => {
                                if (consumeSuppressedClick()) return;
                                props.onDepotDeposit(slot.uid, slot.qty);
                              }}
                              className="min-h-[36px] rounded-md border border-[#b8914c]/60 bg-[#231d11] px-2.5 text-[11px] font-bold text-[#f6d365] disabled:opacity-40 shrink-0"
                            >
                              Store
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
        </div>
      </HudWindow>

      {/* 6. STANDALONE QUEST LOG WINDOW */}
      <HudWindow
        id="win_quests"
        title="Quest Log"
        subtitle={`${QUESTS.filter((q) => normalizeQuestProgress(q, character.quests[q.id]).status === 'completed').length}/${QUESTS.length} Completed`}
        icon={<ScrollText className="h-4 w-4" />}
        layout={hudLayout.items.win_quests}
        editMode={editHudMode}
        selected={selectedHudId === 'win_quests'}
        onSelect={onSelectHudId}
        onBringToFront={onBringToFront}
        onUpdateLayout={onUpdateHudLayout}
        onClose={() => closeWindow('win_quests')}
        onResetWindow={() => onResetHudElement('win_quests')}
        testId="window-quests"
      >
        {(() => {
                  const selectedQuest = QUESTS.find((q) => q.id === selectedQuestId) || QUESTS[0];
                  const { progress: selProg, step: selStep } = getActiveQuestStep(
                    selectedQuest,
                    character.quests[selectedQuest.id]
                  );
                  const isTracked = props.trackedQuestId === selectedQuest.id;
                  const meetsLevel = character.level >= selectedQuest.minLevel;
                  const nearStepNpc =
                    selStep &&
                    (selStep.type === 'talk_to_npc' || selStep.type === 'deliver_item') &&
                    Boolean(selStep.targetNpcId) &&
                    Math.hypot(selStep.targetX - props.playerX, selStep.targetZ - props.playerZ) <= 6.8;

                  return (
                    <div className="space-y-3">
                      <div className="flex items-center gap-1.5 border-b border-slate-800 pb-2">
                        <button
                          type="button"
                          onClick={() => setQuestWinMode('story')}
                          className={`min-h-[34px] flex-1 rounded-lg px-2.5 text-[11px] font-bold transition-colors ${
                            questWinMode === 'story'
                              ? 'bg-[#b8914c] text-[#0d1117]'
                              : 'border border-slate-700 bg-[#121926] text-slate-300'
                          }`}
                        >
                          Story Quests ({QUESTS.length})
                        </button>
                        <button
                          type="button"
                          data-testid="tab-quests-expansion"
                          onClick={() => setQuestWinMode('expansion')}
                          className={`min-h-[34px] flex-1 rounded-lg px-2.5 text-[11px] font-bold transition-colors ${
                            questWinMode === 'expansion'
                              ? 'bg-[#b8914c] text-[#0d1117]'
                              : 'border border-slate-700 bg-[#121926] text-slate-300'
                          }`}
                        >
                          20+ Quests, Daily & Events
                        </button>
                      </div>

                      {questWinMode === 'expansion' ? (
                        <ExpansionQuestsAndEventsPanel
                          characterId={character.id}
                          characterLevel={character.level}
                          hasPortalAccount={Boolean(props.hasPortalAccount)}
                          onClaimSuccess={() => props.onManualSave()}
                        />
                      ) : (
                        <>
                      {/* Quest List */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {QUESTS.map((q) => {
                          const norm = normalizeQuestProgress(q, character.quests[q.id]);
                          const active = q.id === selectedQuest.id;
                          const tracked = props.trackedQuestId === q.id && norm.status === 'in_progress';
                          const statusText =
                            norm.status === 'completed'
                              ? 'Completed'
                              : norm.status === 'in_progress'
                              ? 'In Progress'
                              : 'Available';
                          const statusClass =
                            norm.status === 'completed'
                              ? 'text-emerald-300 bg-emerald-950/70 border-emerald-500/40'
                              : norm.status === 'in_progress'
                              ? 'text-sky-200 bg-sky-950/70 border-sky-500/40'
                              : 'text-amber-200 bg-amber-950/60 border-amber-500/40';
                          return (
                            <button
                              key={q.id}
                              type="button"
                              data-testid={`quest-row-${q.id}`}
                              onClick={() => setSelectedQuestId(q.id)}
                              className={`flex flex-col gap-1 rounded-xl border p-2.5 text-left transition-colors ${
                                active
                                  ? 'border-[#f6d365] bg-[#1b2436]'
                                  : 'border-slate-700/80 bg-[#141c29] hover:border-slate-500'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="truncate text-xs font-bold text-[#f0ece2]">
                                  {q.title}
                                </span>
                                <span className="shrink-0 font-mono-num text-[10px] text-slate-400">
                                  Lv.{q.minLevel}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-1">
                                <span
                                  className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${statusClass}`}
                                >
                                  {statusText}
                                </span>
                                {tracked && (
                                  <span className="text-[10px] font-bold text-[#f6d365]">
                                    ★ Tracked
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {/* Selected Quest Details */}
                      <div className="rounded-xl border border-[#b8914c]/40 bg-[#141c29] p-3.5 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-display text-sm sm:text-base font-bold text-[#f6d365]">
                              {selectedQuest.title}
                            </h3>
                            <div className="mt-0.5 text-[11px] text-slate-400">
                              Lv.{selectedQuest.minLevel}+ · Giver: {selectedQuest.giver} · Turn-in:{' '}
                              {selectedQuest.turnInNpc}
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-md px-2 py-0.5 text-[10.5px] font-bold ${
                              selProg.status === 'completed'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : selProg.status === 'in_progress'
                                ? 'bg-sky-500/20 text-sky-200'
                                : 'bg-amber-500/20 text-amber-200'
                            }`}
                          >
                            {selProg.status === 'completed'
                              ? 'Completed'
                              : selProg.status === 'in_progress'
                              ? 'In Progress'
                              : 'Available'}
                          </span>
                        </div>

                        <p className="text-xs leading-relaxed text-slate-200">{selectedQuest.story}</p>

                        {/* Ordered Step Checklist */}
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-semibold text-slate-300">Quest Steps</div>
                          {selectedQuest.steps.map((st, idx) => {
                            const done =
                              selProg.status === 'completed' ||
                              (selProg.status === 'in_progress' && idx < selProg.stepIndex);
                            const current =
                              selProg.status === 'in_progress' && idx === selProg.stepIndex;
                            return (
                              <div
                                key={st.id}
                                className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                                  current
                                    ? 'border-[#f6d365]/60 bg-[#202736] text-white'
                                    : done
                                    ? 'border-emerald-500/30 bg-emerald-950/25 text-emerald-200'
                                    : 'border-slate-800 bg-[#101622] text-slate-400'
                                }`}
                              >
                                {done ? (
                                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                                ) : (
                                  <Circle
                                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                                      current ? 'text-[#f6d365]' : 'text-slate-600'
                                    }`}
                                  />
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className={`font-semibold ${done ? 'line-through opacity-80' : ''}`}>
                                      {idx + 1}. {st.title}
                                    </span>
                                    <span className="shrink-0 font-mono-num text-[10.5px]">
                                      {done
                                        ? `${st.requiredCount}/${st.requiredCount}`
                                        : current
                                        ? `${selProg.stepProgress}/${st.requiredCount}`
                                        : `0/${st.requiredCount}`}
                                    </span>
                                  </div>
                                  {current && (
                                    <div className="mt-0.5 text-[11px] text-amber-200/90">
                                      {st.instruction}
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Rewards */}
                        <div className="rounded-lg border border-amber-500/30 bg-[#1c1910] px-3 py-2 text-xs">
                          <span className="font-semibold text-amber-300">Rewards: </span>
                          <span className="font-mono-num text-slate-100">
                            {selectedQuest.rewardXp} XP · {selectedQuest.rewardGold} gp ·{' '}
                            {selectedQuest.rewardItemQty > 1 ? `${selectedQuest.rewardItemQty}x ` : ''}
                            {ITEMS[selectedQuest.rewardItemId]?.name || selectedQuest.rewardItemId}
                          </span>
                        </div>

                        {/* Action Bar */}
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {selProg.status === 'available' && (
                            <button
                              type="button"
                              data-testid={`quest-accept-${selectedQuest.id}`}
                              disabled={!meetsLevel}
                              onClick={() => props.onAcceptQuest(selectedQuest.id)}
                              className="min-h-[40px] flex-1 rounded-xl bg-[#b8914c] px-3 text-xs font-bold text-[#0d1117] disabled:opacity-45"
                            >
                              {meetsLevel ? 'Accept & Track Quest' : `Requires Level ${selectedQuest.minLevel}`}
                            </button>
                          )}

                          {selProg.status === 'in_progress' && (
                            <>
                              <button
                                type="button"
                                data-testid={`quest-track-${selectedQuest.id}`}
                                onClick={() =>
                                  props.onTrackQuest(isTracked ? null : selectedQuest.id)
                                }
                                className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${
                                  isTracked
                                    ? 'border-[#f6d365] bg-[#b8914c] text-[#0d1117]'
                                    : 'border-slate-600 bg-[#192334] text-slate-100 hover:bg-[#223047]'
                                }`}
                              >
                                <Compass className="h-3.5 w-3.5" />
                                <span>{isTracked ? 'Tracking' : 'Track'}</span>
                              </button>

                              {selStep && selStep.type !== 'use_item' && (
                                <button
                                  type="button"
                                  data-testid={`quest-walk-${selectedQuest.id}`}
                                  onClick={() => {
                                    props.onTrackQuest(selectedQuest.id);
                                    props.onWalkToQuest(selStep.targetX, selStep.targetZ);
                                    onClose();
                                  }}
                                  className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 text-xs font-bold text-white hover:bg-sky-500"
                                >
                                  <Footprints className="h-3.5 w-3.5" />
                                  <span>Walk there</span>
                                </button>
                              )}

                              {nearStepNpc && selStep?.targetNpcId && (
                                <button
                                  type="button"
                                  data-testid={`quest-speak-${selectedQuest.id}`}
                                  onClick={() => props.onInteractNpc(selStep.targetNpcId!)}
                                  className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 text-xs font-bold text-[#051810] hover:bg-emerald-400"
                                >
                                  <MessageCircle className="h-3.5 w-3.5" />
                                  <span>
                                    {selStep.type === 'deliver_item' ? 'Deliver & Claim' : 'Speak Now'}
                                  </span>
                                </button>
                              )}
                            </>
                          )}

                          {selProg.status === 'completed' && (
                            <div className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-950/50 py-2.5 text-xs font-bold text-emerald-300">
                              <CheckCircle2 className="h-4 w-4" />
                              <span>Quest Completed & Reward Claimed</span>
                            </div>
                          )}
                        </div>
                      </div>
                        </>
                      )}
                    </div>
                  );
                })()}
      </HudWindow>

      {/* 7. STANDALONE SKILLS & SPELLBOOK WINDOW */}
      <HudWindow
        id="win_skills"
        title="Skills & Spellbook"
        subtitle={`${VOCATIONS[character.vocation].name} · Lv.${character.level} (${lvlPct}% XP)`}
        icon={<Swords className="h-4 w-4" />}
        layout={hudLayout.items.win_skills}
        editMode={editHudMode}
        selected={selectedHudId === 'win_skills'}
        onSelect={onSelectHudId}
        onBringToFront={onBringToFront}
        onUpdateLayout={onUpdateHudLayout}
        onClose={() => closeWindow('win_skills')}
        onResetWindow={() => onResetHudElement('win_skills')}
        testId="window-skills"
      >
        <div className="space-y-3">
                  <div className="rounded-xl border border-slate-700/80 bg-[#151d2b] p-3.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-display text-base font-bold text-[#f6d365]">
                          {character.name}
                        </div>
                        <div className="text-xs text-slate-400">
                          {VOCATIONS[character.vocation].name} · Level {character.level}
                        </div>
                      </div>
                      <div className="text-right font-mono-num text-xs text-slate-300">
                        <div>XP {character.xp.toLocaleString()}</div>
                        <div className="text-slate-400">
                          Next {nextLvlXp.toLocaleString()} ({lvlPct}%)
                        </div>
                      </div>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div className="h-full bg-amber-400" style={{ width: `${lvlPct}%` }} />
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num text-slate-300 border-t border-slate-800 pt-2">
                      <span>Cap: {usedCap.toFixed(1)} / {maxCap} oz</span>
                      <span className="text-amber-300">Streak: {character.dailyStreak || 0}d</span>
                      <span className="text-sky-300">Blessings: {character.blessings || 0} / 5</span>
                    </div>
                  </div>

                  {/* PvP Skull, Timer & Frags Status Card */}
                  {(() => {
                    const skullMeta = getSkullLabel(props.skull);
                    const skullRemMs = Math.max(0, props.skullUntil - pvpClockMs);
                    const lockRemMs = Math.max(0, props.combatLockUntil - pvpClockMs);
                    const protRemMs = Math.max(0, props.respawnProtectedUntil - pvpClockMs);
                    return (
                      <div
                        data-testid="character-pvp-status"
                        className="rounded-xl border border-red-900/50 bg-[#171219] p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                            <Skull className={`h-4 w-4 ${skullMeta.iconClass}`} />
                            <span>Open PvP Status</span>
                          </div>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10.5px] font-bold ${skullMeta.badgeClass}`}
                          >
                            {skullMeta.label}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-center font-mono-num text-[11px]">
                          <div className="rounded-lg bg-[#0d1118] px-2 py-1.5">
                            <div className="text-[9.5px] text-slate-400">Skull Time</div>
                            <div className={`font-bold ${skullMeta.textClass}`}>
                              {props.skull !== 'none' && skullRemMs > 0
                                ? formatDurationMs(skullRemMs)
                                : '--'}
                            </div>
                          </div>
                          <div className="rounded-lg bg-[#0d1118] px-2 py-1.5">
                            <div className="text-[9.5px] text-slate-400">Frags (24h)</div>
                            <div className="font-bold text-amber-300">
                              {props.pvpFrags.last24h} / {PVP_CONFIG.redSkullFragThreshold}
                            </div>
                          </div>
                          <div className="rounded-lg bg-[#0d1118] px-2 py-1.5">
                            <div className="text-[9.5px] text-slate-400">Frags (7d)</div>
                            <div className="font-bold text-red-300">
                              {props.pvpFrags.last7d} / {PVP_CONFIG.blackSkullFragThreshold}
                            </div>
                          </div>
                        </div>
                        {(lockRemMs > 0 || protRemMs > 0) && (
                          <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-mono-num">
                            {lockRemMs > 0 && (
                              <span className="rounded border border-red-500/50 bg-red-950/40 px-2 py-0.5 text-red-200">
                                Combat-Lock: {formatDurationMs(lockRemMs)} (No logout / Safe-zone off)
                              </span>
                            )}
                            {protRemMs > 0 && (
                              <span className="rounded border border-sky-500/50 bg-sky-950/40 px-2 py-0.5 text-sky-200">
                                Spawn Protection: {formatDurationMs(protRemMs)}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  <div>
                    <h3 className="text-xs font-semibold text-slate-300 mb-2">
                      Skills Trained by Use
                    </h3>
                    <div className="grid grid-cols-2 gap-2">
                      {SKILL_LIST.map(({ key, label }) => {
                        const entry = character.skills[key] || { level: key === 'magic' ? 1 : 10, progress: 0 };
                        const bonus = formatSkillBonusLabel(character.vocation, key);
                        const bonusClass =
                          bonus.tone === 'fast'
                            ? 'text-emerald-300'
                            : bonus.tone === 'slow'
                            ? 'text-slate-500'
                            : 'text-slate-400';
                        return (
                          <div
                            key={key}
                            data-testid={`skill-card-${key}`}
                            className="rounded-xl border border-slate-700/80 bg-[#151d2b] p-2.5"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-slate-300">{label}</span>
                              <span className="font-mono-num font-bold text-[#f6d365]">
                                {entry.level}
                              </span>
                            </div>
                            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                              <div
                                className="h-full bg-emerald-400"
                                style={{ width: `${Math.min(100, Math.round(entry.progress))}%` }}
                              />
                            </div>
                            <div className="mt-1 flex items-center justify-between font-mono-num text-[9.5px]">
                              <span className={bonusClass}>{bonus.text}</span>
                              <span className="text-slate-400">
                                {Math.round(entry.progress)}% to next
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div data-testid="class-spellbook" className="space-y-2 pt-1">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold text-[#f6d365]">
                        {VOCATIONS[character.vocation].name} Class Spellbook
                      </h3>
                      <span className="font-mono-num text-[11px] text-slate-400">
                        {VOCATIONS[character.vocation].spells.filter((id) => SPELLS[id] && character.level >= SPELLS[id].minLevel).length}/
                        {VOCATIONS[character.vocation].spells.length} Unlocked
                      </span>
                    </div>
                    <div className="space-y-2">
                      {VOCATIONS[character.vocation].spells
                        .map((id) => SPELLS[id])
                        .filter(Boolean)
                        .map((sp) => {
                          const unlocked = character.level >= sp.minLevel;
                          const canCast = unlocked && character.mp >= sp.manaCost;
                          return (
                            <div
                              key={sp.id}
                              data-testid={`spellbook-row-${sp.id}`}
                              className={`rounded-xl border p-2.5 transition-colors ${
                                unlocked
                                  ? 'border-[#b8914c]/40 bg-[#151d2b]'
                                  : 'border-slate-800 bg-[#101621] opacity-70'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                    {!unlocked && (
                                      <Lock className="h-3 w-3 shrink-0 text-amber-300" />
                                    )}
                                    <span className="text-xs font-bold text-[#f0ece2]">{sp.name}</span>
                                    <span className="font-mono-num text-[10.5px] text-amber-300">
                                      &quot;{sp.words}&quot;
                                    </span>
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono-num text-[10px] text-slate-400">
                                    <span className={unlocked ? 'text-emerald-300' : 'text-amber-300 font-semibold'}>
                                      {unlocked ? `Lv.${sp.minLevel}+` : `Requires Lv.${sp.minLevel}`}
                                    </span>
                                    <span>·</span>
                                    <span className="text-sky-300">{sp.manaCost} MP</span>
                                    <span>·</span>
                                    <span>{(sp.cooldownMs / 1000).toFixed(1)}s CD</span>
                                    <span>·</span>
                                    <span>{sp.range > 0 ? `${sp.range}m` : 'Self'}</span>
                                    <span>·</span>
                                    <span className="capitalize">{sp.element}</span>
                                  </div>
                                  <p className="mt-1 text-[11px] leading-snug text-slate-300">
                                    {sp.description}
                                  </p>
                                </div>
                                {props.onCastSpell && (
                                  <button
                                    type="button"
                                    data-testid={`spellbook-cast-${sp.id}`}
                                    disabled={!canCast}
                                    onClick={() => {
                                      props.onCastSpell?.(sp.id);
                                      onClose();
                                    }}
                                    className="inline-flex items-center gap-1 min-h-[36px] shrink-0 rounded-lg bg-[#b8914c] px-3 text-[11px] font-bold text-[#0d1117] disabled:bg-slate-800 disabled:text-amber-300/80"
                                  >
                                    {!unlocked && <Lock className="h-3 w-3" />}
                                    {unlocked ? 'Cast' : `Lv.${sp.minLevel}`}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                    </div>
        </div>
        </div>
      </HudWindow>

      {/* 8. SOCIAL, PARTY, TRADE & GUILDS WINDOW */}
      <HudWindow
        id="win_social"
        title="Social, Party & Guilds"
        subtitle={`${props.onlinePlayers.length} Online`}
        icon={<Users className="h-4 w-4" />}
        layout={hudLayout.items.win_social}
        editMode={editHudMode}
        selected={selectedHudId === 'win_social'}
        onSelect={onSelectHudId}
        onBringToFront={onBringToFront}
        onUpdateLayout={onUpdateHudLayout}
        onClose={() => closeWindow('win_social')}
        onResetWindow={() => onResetHudElement('win_social')}
        testId="window-social"
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800 pb-2">
            {(
              [
                { id: 'social', label: 'Players & Guilds' },
                { id: 'housing', label: 'Houses & Decor' },
                { id: 'premium', label: 'Premium Sanctum' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                data-testid={`tab-social-${t.id}`}
                onClick={() => setSocialWinMode(t.id)}
                className={`min-h-[34px] flex-1 rounded-lg px-2 text-[11px] font-bold whitespace-nowrap transition-colors ${
                  socialWinMode === t.id
                    ? 'bg-[#b8914c] text-[#0d1117]'
                    : 'border border-slate-700 bg-[#121926] text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {socialWinMode === 'housing' ? (
            <HousingAndDecorPanel
              characterId={character.id}
              characterGold={character.gold}
              hasPortalAccount={Boolean(props.hasPortalAccount)}
              backpackItemIds={character.backpack.map((s) => s.itemId)}
              onBalanceChanged={() => props.onManualSave()}
            />
          ) : socialWinMode === 'premium' ? (
            <PremiumSanctumPanel
              hasPortalAccount={Boolean(props.hasPortalAccount)}
              livePremiumStatus={props.premiumStatus}
            />
          ) : (
            <>
              {/* Open PvP World Card */}
              {(() => {
                const skullMeta = getSkullLabel(props.skull);
                const skullRemMs = Math.max(0, props.skullUntil - pvpClockMs);
                const lockRemMs = Math.max(0, props.combatLockUntil - pvpClockMs);
                return (
                  <div className="rounded-xl border border-red-700/50 bg-[#1a1116] p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm font-semibold flex items-center gap-1.5 text-red-200">
                        <Skull className={`h-4 w-4 ${skullMeta.iconClass}`} />
                        <span>Open PvP World — Eldoria</span>
                      </div>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10.5px] font-bold ${skullMeta.badgeClass}`}
                      >
                        {skullMeta.label}
                        {props.skull !== 'none' && skullRemMs > 0
                          ? ` (${formatDurationMs(skullRemMs)})`
                          : ''}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">
                      Open PvP is active worldwide. Attacking unskulled players grants a White Skull;{' '}
                      {PVP_CONFIG.redSkullFragThreshold} frags/24h grants Red Skull and{' '}
                      {PVP_CONFIG.blackSkullFragThreshold} frags/7d grants Black Skull.
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] font-mono-num text-slate-300">
                      <span>
                        Frags: <strong className="text-amber-300">{props.pvpFrags.last24h}</strong> (24h) ·{' '}
                        <strong className="text-red-300">{props.pvpFrags.last7d}</strong> (7d)
                      </span>
                      {lockRemMs > 0 && (
                        <span className="text-red-300 font-semibold">
                          Combat-Locked ({formatDurationMs(lockRemMs)})
                        </span>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Active Trade Session */}
              {props.trade && (() => {
                const selectedTradeSlot = character.backpack.find((s) => s.uid === tradeItemUid) || null;
                const selectedTradeDef = selectedTradeSlot ? ITEMS[selectedTradeSlot.itemId] : null;
                const showTradeQty = Boolean(
                  selectedTradeSlot && selectedTradeDef?.stackable && selectedTradeSlot.qty > 1
                );
                const clampedTradeQty = selectedTradeSlot
                  ? Math.max(1, Math.min(selectedTradeSlot.qty, tradeQtyInput))
                  : 1;

                return (
                  <div
                    data-drop-trade-offer="1"
                    onDragEnter={(e) => {
                      if (dragItem) {
                        e.preventDefault();
                        updateHoverTargetFromPoint(e.clientX, e.clientY);
                      }
                    }}
                    onDragOver={(e) => {
                      if (dragItem) {
                        e.preventDefault();
                        updateHoverTargetFromPoint(e.clientX, e.clientY);
                      }
                    }}
                    onDrop={(e) => {
                      if (!dragItem) return;
                      e.preventDefault();
                      e.stopPropagation();
                      if (dragItem.source === 'bag') {
                        setTradeItemUid(dragItem.uid);
                        setTradeQtyInput(dragItem.qty);
                      }
                      commitDropOnTarget({ kind: 'trade' }, e.clientX, e.clientY);
                    }}
                    className={`rounded-xl border p-3.5 space-y-2.5 transition-all ${
                      hoverTarget?.kind === 'trade' && dragItem
                        ? hoverValid
                          ? 'border-emerald-400 bg-emerald-950/35 ring-2 ring-emerald-400/75'
                          : 'border-red-500 bg-red-950/35 ring-2 ring-red-400/75'
                        : 'border-amber-400/60 bg-[#1f1a10]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-amber-300">
                        Trade: {props.trade.fromName} ↔ {props.trade.toName}
                      </span>
                      <button
                        type="button"
                        onClick={() => props.onTradeCancel(props.trade!.id)}
                        className="text-xs text-red-400 underline"
                      >
                        Cancel
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg bg-[#12161e] p-2 space-y-1">
                        <div className="text-slate-400">{props.trade.fromName} offers:</div>
                        <div className="font-mono-num tabular-nums text-amber-300">{props.trade.fromGold} gp</div>
                        <div className="flex items-center gap-1.5 text-slate-200 min-w-0">
                          {props.trade.fromItemId && <ItemIcon itemId={props.trade.fromItemId} size={22} />}
                          <span className="truncate">
                            {props.trade.fromItemId
                              ? `${ITEMS[props.trade.fromItemId]?.name || props.trade.fromItemId}${
                                  (props.trade.fromItemQty || 1) > 1 ? ` x${props.trade.fromItemQty}` : ''
                                }`
                              : 'No item'}
                          </span>
                        </div>
                        <div className="text-[11px] text-emerald-400">
                          {props.trade.fromAccepted ? 'Confirmed' : 'Pending'}
                        </div>
                      </div>
                      <div className="rounded-lg bg-[#12161e] p-2 space-y-1">
                        <div className="text-slate-400">{props.trade.toName} offers:</div>
                        <div className="font-mono-num tabular-nums text-amber-300">{props.trade.toGold} gp</div>
                        <div className="flex items-center gap-1.5 text-slate-200 min-w-0">
                          {props.trade.toItemId && <ItemIcon itemId={props.trade.toItemId} size={22} />}
                          <span className="truncate">
                            {props.trade.toItemId
                              ? `${ITEMS[props.trade.toItemId]?.name || props.trade.toItemId}${
                                  (props.trade.toItemQty || 1) > 1 ? ` x${props.trade.toItemQty}` : ''
                                }`
                              : 'No item'}
                          </span>
                        </div>
                        <div className="text-[11px] text-emerald-400">
                          {props.trade.toAccepted ? 'Confirmed' : 'Pending'}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={character.gold}
                        value={tradeGoldInput}
                        onChange={(e) => setTradeGoldInput(Math.max(0, Number(e.target.value)))}
                        className="min-h-[44px] w-24 rounded-lg border border-slate-600 bg-[#0d1117] px-2 text-xs font-mono-num tabular-nums"
                        placeholder="Gold"
                      />
                      <select
                        value={tradeItemUid}
                        onChange={(e) => {
                          setTradeItemUid(e.target.value);
                          setTradeQtyInput(1);
                        }}
                        className="min-h-[44px] flex-1 rounded-lg border border-slate-600 bg-[#0d1117] px-2 text-xs"
                      >
                        <option value="">No item</option>
                        {character.backpack
                          .filter((s) => ITEMS[s.itemId]?.tradeable !== false)
                          .map((s) => (
                            <option key={s.uid} value={s.uid}>
                              {ITEMS[s.itemId]?.name}
                              {s.qty > 1 ? ` (x${s.qty})` : ''}
                            </option>
                          ))}
                      </select>
                      {showTradeQty && selectedTradeSlot && (
                        <input
                          type="number"
                          aria-label="Trade item quantity"
                          min={1}
                          max={selectedTradeSlot.qty}
                          value={clampedTradeQty}
                          onChange={(e) =>
                            setTradeQtyInput(
                              Math.max(1, Math.min(selectedTradeSlot.qty, Number(e.target.value) || 1))
                            )
                          }
                          className="min-h-[44px] w-16 rounded-lg border border-slate-600 bg-[#0d1117] px-2 text-xs font-mono-num tabular-nums"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          props.onTradeOffer(
                            props.trade!.id,
                            tradeGoldInput,
                            tradeItemUid || null,
                            tradeItemUid ? clampedTradeQty : 1
                          )
                        }
                        className="min-h-[44px] rounded-lg bg-slate-700 px-3 text-xs font-semibold text-white"
                      >
                        Set Offer
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playConfirmThump();
                          props.onTradeAccept(props.trade!.id);
                        }}
                        className="min-h-[44px] rounded-lg bg-emerald-500 px-3 text-xs font-semibold text-[#06150e]"
                      >
                        Confirm Trade
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Party Panel */}
              {props.party && (
                <div className="rounded-xl border border-sky-500/40 bg-[#111e2b] p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-sky-300">
                      Hunting Party ({props.party.members.length}) · Shared XP:{' '}
                      {props.party.sharedXp ? 'ON (+25%)' : 'OFF'}
                    </span>
                    <div className="flex items-center gap-2">
                      {props.party.leaderId === props.selfId && (
                        <button
                          type="button"
                          onClick={props.onPartyToggleShared}
                          className="rounded-lg border border-sky-500/50 px-2.5 py-1 text-[11px] text-sky-200"
                        >
                          Toggle Shared XP
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={props.onPartyLeave}
                        className="rounded-lg border border-red-500/50 px-2.5 py-1 text-[11px] text-red-300"
                      >
                        Leave
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    {props.party.members.map((m) => (
                      <div key={m.id} className="flex items-center justify-between text-xs">
                        <span>
                          {m.name} · Lv.{m.level} {VOCATIONS[m.vocation].name}
                        </span>
                        <span className="font-mono-num text-emerald-300">
                          {m.hp}/{m.maxHp} HP
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Online Players List */}
              <div>
                <h3 className="text-xs font-semibold text-slate-300 mb-2">
                  Online Adventurers ({props.onlinePlayers.length})
                </h3>
                <div className="space-y-2">
                  {props.onlinePlayers.map((pl) => {
                    const plSkullMeta = getSkullLabel(pl.skull);
                    return (
                      <div
                        key={pl.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-700/80 bg-[#151d2b] px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 truncate text-xs font-semibold text-white">
                            {pl.skull !== 'none' && (
                              <Skull className={`h-3.5 w-3.5 shrink-0 ${plSkullMeta.iconClass}`} />
                            )}
                            <span className="truncate">
                              {pl.guildTag ? `[${pl.guildTag}] ` : ''}
                              {pl.name} {pl.id === props.selfId ? '(You)' : ''}
                            </span>
                            {pl.disconnected && (
                              <span className="rounded bg-amber-950/80 px-1 text-[9px] text-amber-300">
                                DC
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Lv.{pl.level} {VOCATIONS[pl.vocation].name} · {pl.zone}
                          </div>
                        </div>
                        {pl.id !== props.selfId && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => props.onPartyInvite(pl.id)}
                              className="min-h-[34px] rounded-lg bg-sky-600/80 px-2.5 text-[11px] font-semibold text-white"
                            >
                              Party
                            </button>
                            <button
                              type="button"
                              onClick={() => props.onTradeRequest(pl.id)}
                              className="min-h-[34px] rounded-lg bg-amber-600/80 px-2.5 text-[11px] font-semibold text-white"
                            >
                              Trade
                            </button>
                            <button
                              type="button"
                              data-testid={`social-attack-${pl.id}`}
                              onClick={() => {
                                props.onTargetPlayer(pl.id);
                                onClose();
                              }}
                              className="min-h-[34px] rounded-lg bg-red-600/85 px-2.5 text-[11px] font-semibold text-white hover:bg-red-500"
                            >
                              Attack
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Firestore Guilds */}
              <div className="border-t border-slate-800 pt-3">
                <h3 className="text-xs font-semibold text-[#f6d365] mb-2 flex items-center gap-1.5">
                  <Shield className="h-4 w-4" />
                  <span>Guild Hall (Cloud Firestore)</span>
                </h3>
                {!user ? (
                  <div className="rounded-xl border border-slate-700 bg-[#141c28] p-3 text-xs text-slate-300 flex items-center justify-between gap-3">
                    <span>Sign in with Google to create or join persistent Guilds.</span>
                    <button
                      type="button"
                      onClick={() => void props.onGoogleSignIn()}
                      className="min-h-[38px] rounded-lg bg-[#f0ece2] px-3 text-xs font-semibold text-[#0d1117] whitespace-nowrap"
                    >
                      Sign In
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {guildStatus && <p className="text-xs text-amber-300">{guildStatus}</p>}
                    {currentGuild ? (
                      <div className="rounded-xl border border-[#b8914c]/40 bg-[#171f2e] p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-sm font-bold text-[#f6d365]">
                              [{currentGuild.tag}] {currentGuild.name}
                            </div>
                            <div className="text-xs text-slate-400">{currentGuild.description}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleLeaveGuild()}
                            className="min-h-[36px] rounded-lg border border-red-500/50 px-3 text-xs text-red-300"
                          >
                            Leave Guild
                          </button>
                        </div>
                        <div className="border-t border-slate-700/70 pt-2 space-y-1.5">
                          {guildMembers.map((gm) => {
                            const isLeader = currentGuild.leaderUid === user.uid;
                            const isSelfMember = gm.uid === user.uid;
                            return (
                              <div key={gm.uid} className="flex items-center justify-between gap-2 text-xs text-slate-300">
                                <span className="truncate">
                                  {gm.characterName}{' '}
                                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] capitalize text-amber-300">
                                    {gm.rank}
                                  </span>
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span className="font-mono-num text-slate-400">
                                    Lv.{gm.level} {VOCATIONS[gm.vocation].name}
                                  </span>
                                  {isLeader && !isSelfMember && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleSetMemberRank(gm.uid, gm.rank === 'officer' ? 'member' : 'officer')
                                        }
                                        className="rounded border border-sky-500/40 px-1.5 py-0.5 text-[10px] text-sky-300"
                                      >
                                        {gm.rank === 'officer' ? 'Demote' : 'Officer'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void handleKickMember(gm.uid)}
                                        className="rounded border border-red-500/40 px-1.5 py-0.5 text-[10px] text-red-300"
                                      >
                                        Kick
                                      </button>
                                    </>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            maxLength={32}
                            value={guildName}
                            onChange={(e) => setGuildName(e.target.value)}
                            placeholder="Guild Name"
                            className="min-h-[40px] rounded-lg border border-slate-700 bg-[#0b1017] px-3 text-xs"
                          />
                          <input
                            type="text"
                            maxLength={5}
                            value={guildTag}
                            onChange={(e) => setGuildTag(e.target.value.toUpperCase())}
                            placeholder="Tag (e.g. ELD)"
                            className="min-h-[40px] rounded-lg border border-slate-700 bg-[#0b1017] px-3 text-xs font-mono-num"
                          />
                          <button
                            type="button"
                            onClick={() => void handleCreateGuild()}
                            className="min-h-[40px] rounded-lg bg-[#b8914c] px-3 text-xs font-semibold text-[#0d1117]"
                          >
                            Found Guild
                          </button>
                        </div>
                        <input
                          type="text"
                          maxLength={200}
                          value={guildDesc}
                          onChange={(e) => setGuildDesc(e.target.value)}
                          placeholder="Guild motto (optional)"
                          className="min-h-[38px] w-full rounded-lg border border-slate-700 bg-[#0b1017] px-3 text-xs"
                        />

                        {guildLoading ? (
                          <p className="text-xs text-slate-400">Loading guilds...</p>
                        ) : (
                          <div className="space-y-1.5">
                            {guilds.map((g) => (
                              <div
                                key={g.id}
                                className="flex items-center justify-between rounded-xl border border-slate-700/80 bg-[#151d2b] px-3 py-2"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-white truncate">
                                    [{g.tag}] {g.name}
                                  </div>
                                  <div className="text-[11px] text-slate-400">
                                    Leader: {g.leaderName} · {g.memberCount} members
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleJoinGuild(g)}
                                  className="min-h-[36px] rounded-lg bg-[#b8914c] px-3 text-xs font-semibold text-[#0d1117]"
                                >
                                  Join
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
        </div>
            </>
          )}
        </div>
      </HudWindow>

      {/* 9. SETTINGS, HUD CUSTOMIZATION & POTION QUICK-USE WINDOW */}
      <HudWindow
        id="win_settings"
        title="Settings & HUD"
        subtitle="Customize Layout, Potions, Graphics & Audio"
        icon={<Settings className="h-4 w-4" />}
        layout={hudLayout.items.win_settings}
        editMode={editHudMode}
        selected={selectedHudId === 'win_settings'}
        onSelect={onSelectHudId}
        onBringToFront={onBringToFront}
        onUpdateLayout={onUpdateHudLayout}
        onClose={() => closeWindow('win_settings')}
        onResetWindow={() => onResetHudElement('win_settings')}
        testId="window-settings"
      >
        <div className="space-y-4">
          {/* HUD Layout & Quick Potion Customization */}
          <div
            data-testid="hud-customization-settings"
            className="rounded-xl border border-[#f6d365]/45 bg-[#151d2b] p-3.5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm sm:text-base font-bold text-[#f6d365] flex items-center gap-1.5">
                  <Sliders className="h-4 w-4" />
                  <span>Customizable HUD &amp; Potions</span>
                </h2>
                <p className="text-[11px] text-slate-400">
                  Move, resize, show/hide any HUD bar, panel, or quick-use potion ({hudLayout.bucket})
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="settings-edit-hud-btn"
                  onClick={() => {
                    props.onToggleEditHud();
                    closeWindow('win_settings');
                  }}
                  className="flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#b8914c] px-3 text-xs font-bold text-[#0d1117] hover:bg-[#d2a85f]"
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>{editHudMode ? 'Finish Editing' : 'Edit HUD Layout'}</span>
                </button>
                <button
                  type="button"
                  data-testid="settings-reset-hud-btn"
                  onClick={props.onResetAllHud}
                  className="min-h-[38px] rounded-lg border border-red-500/50 bg-red-950/35 px-2.5 text-xs font-semibold text-red-200 hover:bg-red-950/60"
                >
                  Reset Layout
                </button>
              </div>
            </div>

            <div className="border-t border-slate-800 pt-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-700/80 bg-[#0d131d] px-2.5 py-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-slate-100">
                    Day / Night Clock
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Show in-game time &amp; Dawn/Day/Dusk/Night indicator (draggable)
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="settings-toggle-game-clock"
                  onClick={() =>
                    onUpdateHudLayout('game_clock', {
                      visible: !hudLayout.items.game_clock?.visible,
                    })
                  }
                  className={`min-h-[30px] shrink-0 rounded-md border px-2.5 text-[10.5px] font-bold ${
                    hudLayout.items.game_clock?.visible !== false
                      ? 'border-emerald-500/50 bg-emerald-950/50 text-emerald-200'
                      : 'border-slate-700 bg-slate-800 text-slate-400'
                  }`}
                >
                  {hudLayout.items.game_clock?.visible !== false ? 'Shown' : 'Hidden'}
                </button>
              </div>
              <div className="text-[11px] font-semibold text-slate-300">
                Potion Quick-Use Buttons (Drag &amp; Resize on Screen)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {AVAILABLE_POTION_IDS.map((pid) => {
                  const def = ITEMS[pid];
                  const hudId = getHudPotionElementId(pid);
                  const potLayout = hudLayout.items[hudId];
                  if (!def || !potLayout) return null;
                  const qty = character.backpack.reduce(
                    (acc, s) => (s.itemId === pid ? acc + (s.qty || 0) : acc),
                    0
                  );
                  return (
                    <div
                      key={pid}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-700/80 bg-[#0d131d] px-2.5 py-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <ItemIcon itemId={pid} size={24} />
                        <div className="min-w-0">
                          <div className="truncate text-[11px] font-semibold text-slate-100">
                            {def.name}
                          </div>
                          <div className="font-mono-num text-[10px] text-slate-400">
                            In Bag: {qty} · {potLayout.size ?? 50}px
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid={`settings-toggle-potion-${pid}`}
                        onClick={() => onUpdateHudLayout(hudId, { visible: !potLayout.visible })}
                        className={`min-h-[30px] shrink-0 rounded-md border px-2 text-[10.5px] font-bold ${
                          potLayout.visible
                            ? 'border-emerald-500/50 bg-emerald-950/50 text-emerald-200'
                            : 'border-slate-700 bg-slate-800 text-slate-400'
                        }`}
                      >
                        {potLayout.visible ? 'Shown' : 'Hidden'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-slate-800 pt-2.5">
              <div className="text-[11px] font-semibold text-slate-300 mb-1.5">
                Quick Open Multiple Windows
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { tab: 'equipment', label: 'Equipment' },
                    { tab: 'backpack', label: 'Backpack' },
                    { tab: 'inventory', label: 'Gear + Bag' },
                    { tab: 'skills', label: 'Skills' },
                    { tab: 'quests', label: 'Quests' },
                    { tab: 'shop', label: 'Shop' },
                    { tab: 'vault', label: 'Vault' },
                    { tab: 'social', label: 'Social' },
                  ] as const
                ).map((w) => (
                  <button
                    key={w.tab}
                    type="button"
                    onClick={() => props.onSelectTab(w.tab)}
                    className="min-h-[32px] rounded-md border border-slate-700 bg-[#0d131d] px-2.5 text-[10.5px] font-semibold text-slate-200 hover:border-[#b8914c]/60 hover:text-[#f6d365]"
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#f6d365]">
                      Graphics Settings (Manual)
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Defaults to full <span className="text-amber-300 font-semibold">Ultra</span> quality.
                      Nothing is ever lowered automatically.
                    </p>
                  </div>
                </div>
                <div className="mt-2.5 grid grid-cols-4 gap-2">
                  {(['low', 'medium', 'high', 'ultra'] as GraphicsQuality[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      data-testid={`quality-preset-${q}`}
                      onClick={() => props.onQualityChange(q)}
                      className={`min-h-[44px] rounded-xl border text-xs font-semibold capitalize ${
                        props.graphicsQuality === q
                          ? 'border-[#f6d365] bg-[#b8914c] text-[#0d1117]'
                          : 'border-slate-700 bg-[#151d2b] text-slate-300'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>

                {props.manualGraphics && props.onUpdateManualGraphics && (
                  <div
                    data-testid="manual-graphics-panel"
                    className="mt-3 rounded-xl border border-[#b8914c]/35 bg-[#111927] p-3 space-y-3"
                  >
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {(
                        [
                          { key: 'shadows', label: 'Shadows' },
                          { key: 'lightingAndLamps', label: 'Lighting & Lamps' },
                          { key: 'particles', label: 'Particles' },
                          { key: 'ambientLife', label: 'Ambient Life' },
                          { key: 'weather', label: 'Weather & Clouds' },
                        ] as { key: keyof Pick<ManualGraphicsSettings, 'shadows' | 'lightingAndLamps' | 'particles' | 'ambientLife' | 'weather'>; label: string }[]
                      ).map((item) => {
                        const on = props.manualGraphics![item.key];
                        return (
                          <button
                            key={item.key}
                            type="button"
                            data-testid={`gfx-toggle-${item.key}`}
                            onClick={() => props.onUpdateManualGraphics!({ [item.key]: !on })}
                            className={`min-h-[40px] rounded-lg border px-2.5 text-[11px] font-semibold flex items-center justify-between gap-1.5 ${
                              on
                                ? 'border-[#f6d365]/80 bg-[#2a2113] text-[#f6d365]'
                                : 'border-slate-700 bg-[#0d131d] text-slate-400'
                            }`}
                          >
                            <span className="truncate">{item.label}</span>
                            <span className="text-[10px] uppercase font-bold">{on ? 'ON' : 'OFF'}</span>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        data-testid="gfx-toggle-fpsCounter"
                        onClick={props.onTogglePerfMonitor}
                        className={`min-h-[40px] rounded-lg border px-2.5 text-[11px] font-semibold flex items-center justify-between gap-1.5 ${
                          props.showPerfMonitor
                            ? 'border-[#f6d365]/80 bg-[#2a2113] text-[#f6d365]'
                            : 'border-slate-700 bg-[#0d131d] text-slate-400'
                        }`}
                      >
                        <span className="truncate">FPS Counter</span>
                        <span className="text-[10px] uppercase font-bold">
                          {props.showPerfMonitor ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    </div>

                    <div className="space-y-2 pt-1 border-t border-slate-800/80">
                      <div>
                        <span className="text-[11px] font-semibold text-slate-200 block mb-1">Water Quality</span>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(['low', 'medium', 'high'] as WaterQuality[]).map((wq) => (
                            <button
                              key={wq}
                              type="button"
                              data-testid={`water-quality-${wq}`}
                              onClick={() => props.onUpdateManualGraphics!({ waterQuality: wq })}
                              className={`min-h-[34px] rounded-lg border text-[11px] font-semibold capitalize ${
                                props.manualGraphics!.waterQuality === wq
                                  ? 'border-[#f6d365] bg-[#b8914c] text-[#0d1117]'
                                  : 'border-slate-700 bg-[#0d131d] text-slate-300'
                              }`}
                            >
                              {wq}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <span className="text-[11px] font-semibold text-slate-200 block mb-1">View Distance</span>
                        <div className="grid grid-cols-4 gap-1.5">
                          {(['near', 'normal', 'far', 'ultra'] as ViewDistanceOption[]).map((vd) => (
                            <button
                              key={vd}
                              type="button"
                              data-testid={`view-distance-${vd}`}
                              onClick={() => props.onUpdateManualGraphics!({ viewDistance: vd })}
                              className={`min-h-[34px] rounded-lg border text-[11px] font-semibold capitalize ${
                                props.manualGraphics!.viewDistance === vd
                                  ? 'border-[#f6d365] bg-[#b8914c] text-[#0d1117]'
                                  : 'border-slate-700 bg-[#0d131d] text-slate-300'
                              }`}
                            >
                              {vd}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <span className="text-[11px] font-semibold text-slate-200 block mb-1">
                          Resolution Scale (Manual)
                        </span>
                        <div className="grid grid-cols-4 gap-1.5">
                          {([0.5, 0.75, 0.85, 1.0] as ResolutionScaleOption[]).map((rs) => (
                            <button
                              key={rs}
                              type="button"
                              data-testid={`res-scale-${Math.round(rs * 100)}`}
                              onClick={() => props.onUpdateManualGraphics!({ resolutionScale: rs })}
                              className={`min-h-[34px] rounded-lg border text-[11px] font-semibold ${
                                props.manualGraphics!.resolutionScale === rs
                                  ? 'border-[#f6d365] bg-[#b8914c] text-[#0d1117]'
                                  : 'border-slate-700 bg-[#0d131d] text-slate-300'
                              }`}
                            >
                              {Math.round(rs * 100)}%
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <span className="text-[11px] font-semibold text-slate-200 block mb-1">
                          Blood Effects
                        </span>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(['on', 'reduced', 'off'] as BloodMode[]).map((bm) => (
                            <button
                              key={bm}
                              type="button"
                              data-testid={`blood-mode-${bm}`}
                              onClick={() => props.onUpdateManualGraphics!({ bloodMode: bm })}
                              className={`min-h-[34px] rounded-lg border text-[11px] font-semibold capitalize ${
                                props.manualGraphics!.bloodMode === bm
                                  ? 'border-[#f6d365] bg-[#b8914c] text-[#0d1117]'
                                  : 'border-slate-700 bg-[#0d131d] text-slate-300'
                              }`}
                            >
                              {bm}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="space-y-1">
                        <span className="text-[11px] font-medium text-slate-300">
                          Monster Style
                        </span>
                        <div className="grid grid-cols-2 gap-1.5">
                          {(['realistic', 'classic'] as MonsterStyle[]).map((ms) => (
                            <button
                              key={ms}
                              type="button"
                              data-testid={`monster-style-${ms}`}
                              onClick={() => props.onUpdateManualGraphics!({ monsterStyle: ms })}
                              className={`min-h-[34px] rounded-lg border text-[11px] font-semibold capitalize ${
                                props.manualGraphics!.monsterStyle === ms
                                  ? 'border-[#f6d365] bg-[#b8914c] text-[#0d1117]'
                                  : 'border-slate-700 bg-[#0d131d] text-slate-300'
                              }`}
                            >
                              {ms}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="space-y-1">
                        <span className="text-[11px] font-medium text-slate-300">
                          Effects Intensity
                        </span>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(['low', 'normal', 'high'] as EffectsIntensity[]).map((ei) => (
                            <button
                              key={ei}
                              type="button"
                              data-testid={`effects-intensity-${ei}`}
                              onClick={() => props.onUpdateManualGraphics!({ effectsIntensity: ei })}
                              className={`min-h-[34px] rounded-lg border text-[11px] font-semibold capitalize ${
                                props.manualGraphics!.effectsIntensity === ei
                                  ? 'border-[#f6d365] bg-[#b8914c] text-[#0d1117]'
                                  : 'border-slate-700 bg-[#0d131d] text-slate-300'
                              }`}
                            >
                              {ei}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="space-y-1">
                        <span className="text-[11px] font-medium text-slate-300">
                          Screen Shake
                        </span>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(['off', 'low', 'normal'] as ScreenShakeMode[]).map((ss) => (
                            <button
                              key={ss}
                              type="button"
                              data-testid={`screen-shake-${ss}`}
                              onClick={() => props.onUpdateManualGraphics!({ screenShake: ss })}
                              className={`min-h-[34px] rounded-lg border text-[11px] font-semibold capitalize ${
                                props.manualGraphics!.screenShake === ss
                                  ? 'border-[#f6d365] bg-[#b8914c] text-[#0d1117]'
                                  : 'border-slate-700 bg-[#0d131d] text-slate-300'
                              }`}
                            >
                              {ss}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="space-y-1">
                        <span className="text-[11px] font-medium text-slate-300">
                          Combat Impact
                        </span>
                        <div className="grid grid-cols-2 gap-1.5">
                          {(['enhanced', 'classic'] as CombatImpactStyle[]).map((cs) => (
                            <button
                              key={cs}
                              type="button"
                              data-testid={`combat-style-${cs}`}
                              onClick={() => props.onUpdateManualGraphics!({ combatStyle: cs })}
                              className={`min-h-[34px] rounded-lg border text-[11px] font-semibold capitalize ${
                                props.manualGraphics!.combatStyle === cs
                                  ? 'border-[#f6d365] bg-[#b8914c] text-[#0d1117]'
                                  : 'border-slate-700 bg-[#0d131d] text-slate-300'
                              }`}
                            >
                              {cs}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="space-y-1 sm:col-span-2">
                        <span className="text-[11px] font-medium text-slate-300">
                          Night Brightness
                        </span>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(['low', 'normal', 'bright'] as const).map((nb) => {
                            const active = (props.manualGraphics!.nightBrightness ?? 'bright') === nb;
                            return (
                              <button
                                key={nb}
                                type="button"
                                data-testid={`night-brightness-${nb}`}
                                onClick={() =>
                                  props.onUpdateManualGraphics!({ nightBrightness: nb })
                                }
                                className={`min-h-[34px] rounded-lg border text-[11px] font-semibold capitalize ${
                                  active
                                    ? 'border-[#f6d365] bg-[#b8914c] text-[#0d1117]'
                                    : 'border-slate-700 bg-[#0d131d] text-slate-300'
                                }`}
                              >
                                {nb}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div className="space-y-1 sm:col-span-2">
                        <span className="text-[11px] font-medium text-slate-300">
                          ACES Tone Mapping &amp; Vignette
                        </span>
                        <div className="grid grid-cols-2 gap-1.5">
                          {[true, false].map((val) => {
                            const active =
                              (props.manualGraphics!.cinematicToneAndVignette !== false) === val;
                            return (
                              <button
                                key={String(val)}
                                type="button"
                                data-testid={`tone-vignette-${val ? 'on' : 'off'}`}
                                onClick={() =>
                                  props.onUpdateManualGraphics!({
                                    cinematicToneAndVignette: val,
                                  })
                                }
                                className={`min-h-[34px] rounded-lg border text-[11px] font-semibold ${
                                  active
                                    ? 'border-[#f6d365] bg-[#b8914c] text-[#0d1117]'
                                    : 'border-slate-700 bg-[#0d131d] text-slate-300'
                                }`}
                              >
                                {val ? 'On' : 'Off'}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="mt-3 rounded-xl border border-sky-500/30 bg-[#101826] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-sky-200 flex items-center gap-1.5">
                      <Wifi className="h-3.5 w-3.5 text-sky-300" />
                      Connection &amp; Wi-Fi Mode
                    </span>
                    <span className="font-mono-num text-[11px] text-slate-300">
                      {props.rtMode === 'http_fallback'
                        ? 'HTTP Wi-Fi'
                        : props.rtMode === 'ws'
                        ? 'WS Compressed'
                        : props.rtMode || 'Standby'}
                      {typeof props.rtPingMs === 'number' && props.rtPingMs > 0
                        ? ` · ${props.rtPingMs}ms`
                        : ''}
                      {typeof props.rtKbPerSec === 'number'
                        ? ` · ${props.rtKbPerSec.toFixed(1)} KB/s`
                        : ''}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {props.onOpenConnectionTest && (
                      <button
                        type="button"
                        data-testid="settings-conn-test-btn"
                        onClick={props.onOpenConnectionTest}
                        className="min-h-[40px] flex items-center justify-center gap-1.5 rounded-lg border border-sky-500/50 bg-[#142033] px-3 text-xs font-semibold text-sky-200 hover:border-[#f6d365] hover:text-[#f6d365]"
                      >
                        <Wifi className="h-3.5 w-3.5" />
                        <span>Connection &amp; Wi-Fi Test</span>
                      </button>
                    )}
                    {props.onEnableLowGraphics && (
                      <button
                        type="button"
                        data-testid="settings-low-graphics-btn"
                        onClick={props.onEnableLowGraphics}
                        className={`min-h-[40px] flex items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold ${
                          props.graphicsQuality === 'low'
                            ? 'border-emerald-500/60 bg-emerald-950/50 text-emerald-200'
                            : 'border-[#c5a059]/50 bg-[#1f180e] text-[#f6d365]'
                        }`}
                      >
                        <Zap className="h-3.5 w-3.5" />
                        <span>
                          {props.graphicsQuality === 'low'
                            ? 'Low Graphics Preset: On'
                            : 'Switch to Low Graphics'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                <label className="mt-3 flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-sky-400/25 bg-[#111b2b] p-3">
                  <span>
                    <span className="block text-xs font-semibold text-slate-100">
                      Cinematic Rendering
                    </span>
                    <span className="mt-0.5 block text-[10.5px] text-slate-400">
                      Cascaded shadows and SSAO on High; selective reflections and light shafts on Ultra.
                      Always follows your manual toggle.
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={props.cinematicRendering}
                    onChange={(event) => props.onCinematicRenderingChange(event.target.checked)}
                    aria-label="Enable cinematic rendering"
                    className="h-4 w-4 shrink-0 accent-sky-400"
                  />
                </label>

                <div className="mt-3 rounded-xl border border-slate-700/80 bg-[#151d2b] p-3">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div>
                      <span className="text-xs font-semibold text-slate-200 block">Optional FPS Cap</span>
                      <span className="text-[10.5px] text-slate-400">
                        Leave uncapped for full smoothness, or cap manually to save battery
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(['auto', 60, 30] as FpsCapOption[]).map((cap) => (
                      <button
                        key={String(cap)}
                        type="button"
                        data-testid={`fps-cap-${cap}`}
                        onClick={() => props.onFpsCapChange(cap)}
                        className={`min-h-[38px] rounded-lg border text-xs font-semibold ${
                          props.fpsCap === cap
                            ? 'border-[#f6d365] bg-[#b8914c] text-[#0d1117]'
                            : 'border-slate-700 bg-[#0d131d] text-slate-300'
                        }`}
                      >
                        {cap === 'auto' ? 'Uncapped' : `${cap} FPS`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div
                data-testid="vfx-settings-panel"
                className="rounded-xl border border-[#b8914c]/35 bg-[#151d2b] p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-xs sm:text-sm font-bold text-[#f6d365]">
                      Combat Spell &amp; Hit VFX
                    </h3>
                    <p className="text-[10.5px] text-slate-400">
                      Pooled projectiles, impact shockwaves, lighting &amp; embers. Stays at your chosen setting.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(['low', 'high'] as EffectsQuality[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      data-testid={`vfx-quality-${q}`}
                      onClick={() => props.onEffectsQualityChange(q)}
                      className={`min-h-[42px] rounded-xl border text-xs font-semibold capitalize ${
                        props.effectsQuality === q
                          ? 'border-[#f6d365] bg-[#b8914c] text-[#0d1117]'
                          : 'border-slate-700 bg-[#0d131d] text-slate-300'
                      }`}
                    >
                      {q === 'low' ? 'Low (Lightweight)' : 'High (Full VFX)'}
                    </button>
                  ))}
                </div>
              </div>

              {(() => {
                const zoomSpan = Math.max(1, CAMERA_ZOOM_MAX_DIST - CAMERA_ZOOM_MIN_DIST);
                const zoomPct = Math.round(
                  Math.max(
                    0,
                    Math.min(
                      100,
                      ((CAMERA_ZOOM_MAX_DIST - props.cameraSettings.cameraDistance) / zoomSpan) * 100
                    )
                  )
                );
                const defaultPct = Math.round(
                  ((CAMERA_ZOOM_MAX_DIST - CAMERA_ZOOM_DEFAULT_DIST) / zoomSpan) * 100
                );
                return (
                  <div
                    data-testid="camera-settings-panel"
                    className="rounded-xl border border-[#b8914c]/35 bg-[#151d2b] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-xs sm:text-sm font-bold text-[#f6d365]">
                          Camera Zoom
                        </h3>
                        <p className="text-[10.5px] text-slate-400">
                          Fixed elevated tactical view — adjust zoom distance smoothly here
                        </p>
                      </div>
                      <button
                        type="button"
                        data-testid="camera-reset-defaults-btn"
                        onClick={props.onResetCameraDefaults}
                        className="min-h-[32px] rounded-lg border border-slate-600 bg-[#101620] px-2.5 text-[10.5px] font-semibold text-amber-200 hover:border-[#c5a059] whitespace-nowrap shrink-0"
                      >
                        Reset Default
                      </button>
                    </div>

                    <div>
                      <div className="flex justify-between text-[11px] mb-1">
                        <span className="text-slate-300">Zoom Level</span>
                        <span
                          data-testid="camera-zoom-value"
                          className="font-mono-num tabular-nums text-[#f6d365]"
                        >
                          {zoomPct}% · {props.cameraSettings.cameraDistance.toFixed(1)}m
                        </span>
                      </div>
                      <input
                        type="range"
                        data-testid="camera-zoom-slider"
                        aria-label="Camera Zoom"
                        min={0}
                        max={100}
                        step={1}
                        value={zoomPct}
                        onChange={(e) => {
                          const pct = Number(e.target.value);
                          const nextDist = Number(
                            (CAMERA_ZOOM_MAX_DIST - (pct / 100) * zoomSpan).toFixed(2)
                          );
                          props.onUpdateCameraSettings({ cameraDistance: nextDist });
                        }}
                        className="w-full accent-[#b8914c]"
                      />
                      <div className="mt-1 flex justify-between text-[10px] text-slate-400">
                        <span>Zoom Out (Wide)</span>
                        <span>Default ({defaultPct}%)</span>
                        <span>Zoom In (Close)</span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="rounded-xl border border-slate-700/80 bg-[#151d2b] p-3.5 space-y-3">

                <div className="pt-2 border-t border-slate-800/80 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-semibold text-slate-200 block">Audio &amp; Soundscape</span>
                      <span className="text-[10.5px] text-slate-400">
                        Combat, footsteps, ambience &amp; adaptive score
                      </span>
                    </div>
                    <button
                      type="button"
                      data-testid="toggle-sound-mute"
                      onClick={props.onToggleSound}
                      className="flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-600 bg-[#101620] px-3 text-xs font-semibold"
                    >
                      {!props.audioSettings.muted ? (
                        <>
                          <Volume2 className="h-4 w-4 text-emerald-400" />
                          <span>On</span>
                        </>
                      ) : (
                        <>
                          <VolumeX className="h-4 w-4 text-slate-400" />
                          <span>Muted</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-700/80 bg-[#0d131d] px-2.5 py-2">
                    <div className="min-w-0">
                      <span className="text-[11px] font-semibold text-slate-200 block">
                        Background Music
                      </span>
                      <span className="text-[10px] text-slate-400">
                        Off by default. Combat effects &amp; world sounds stay active.
                      </span>
                    </div>
                    <button
                      type="button"
                      data-testid="toggle-music-enabled"
                      onClick={() =>
                        props.onUpdateAudioSettings({
                          musicEnabled: !props.audioSettings.musicEnabled,
                        })
                      }
                      className={`min-h-[32px] shrink-0 rounded-md border px-2.5 text-[11px] font-bold ${
                        props.audioSettings.musicEnabled
                          ? 'border-emerald-500/50 bg-emerald-950/50 text-emerald-200'
                          : 'border-slate-600 bg-slate-800/90 text-slate-300'
                      }`}
                    >
                      {props.audioSettings.musicEnabled ? 'On' : 'Off'}
                    </button>
                  </div>

                  {(
                    [
                      { key: 'master', label: 'Master Volume', testId: 'audio-slider-master' },
                      { key: 'music', label: 'Music', testId: 'audio-slider-music' },
                      { key: 'sfx', label: 'Effects (Combat & Spells)', testId: 'audio-slider-sfx' },
                      { key: 'ambience', label: 'Ambient (World Sounds)', testId: 'audio-slider-ambience' },
                    ] as const
                  ).map((ch) => {
                    const pct = Math.round(props.audioSettings[ch.key] * 100);
                    const disabled =
                      props.audioSettings.muted ||
                      (ch.key === 'music' && !props.audioSettings.musicEnabled);
                    return (
                      <div key={ch.key}>
                        <div className="flex justify-between text-[11px] mb-0.5">
                          <span className="text-slate-300">
                            {ch.label}
                            {ch.key === 'music' && !props.audioSettings.musicEnabled
                              ? ' (Off)'
                              : ''}
                          </span>
                          <span className="font-mono-num text-[#f6d365]">{pct}%</span>
                        </div>
                        <input
                          type="range"
                          data-testid={ch.testId}
                          min={0}
                          max={100}
                          step={5}
                          disabled={disabled}
                          value={pct}
                          onChange={(e) =>
                            props.onUpdateAudioSettings({ [ch.key]: Number(e.target.value) / 100 })
                          }
                          className="w-full accent-[#b8914c] disabled:opacity-40"
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Combat & Gameplay Controls */}
                <div className="pt-2 border-t border-slate-800/80 space-y-2">
                  <span className="text-xs font-semibold text-slate-200 block">Combat &amp; Gameplay Controls</span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="setting-chase-mode"
                      onClick={props.onToggleChaseMode}
                      className={`min-h-[40px] rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-semibold ${
                        props.chaseMode === 'follow'
                          ? 'border-emerald-500/50 bg-emerald-950/35 text-emerald-200'
                          : 'border-slate-600 bg-[#101620] text-slate-300'
                      }`}
                    >
                      <span className="block text-[9.5px] uppercase text-slate-400">Chase Target</span>
                      <span>{props.chaseMode === 'follow' ? 'On (Follow)' : 'Off (Stand)'}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="setting-auto-target"
                      onClick={props.onToggleAutoTargetNext}
                      className={`min-h-[40px] rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-semibold ${
                        props.autoTargetNext
                          ? 'border-emerald-500/50 bg-emerald-950/35 text-emerald-200'
                          : 'border-slate-600 bg-[#101620] text-slate-300'
                      }`}
                    >
                      <span className="block text-[9.5px] uppercase text-slate-400">Auto-Target</span>
                      <span>{props.autoTargetNext ? 'On (Next)' : 'Off'}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="setting-damage-numbers"
                      onClick={props.onToggleDamageNumbers}
                      className={`col-span-2 min-h-[40px] rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-semibold ${
                        props.showDamageNumbers
                          ? 'border-[#b8914c]/60 bg-[#b8914c]/20 text-[#f6d365]'
                          : 'border-slate-600 bg-[#101620] text-slate-300'
                      }`}
                    >
                      <span className="block text-[9.5px] uppercase text-slate-400">Combat Text</span>
                      <span>{props.showDamageNumbers ? 'Visible' : 'Hidden'}</span>
                    </button>
                  </div>

                  {/* Auto-Potion (Off by default) */}
                  {props.onUpdateAutoPotionPrefs && (
                    <div className="pt-1.5 space-y-2 rounded-lg border border-slate-800/90 bg-[#0b1018]/75 p-2">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-semibold text-slate-200 block">Auto-Potion (Health)</span>
                          <span className="text-[9.5px] text-slate-400">Drinks best HP potion below threshold</span>
                        </div>
                        <button
                          type="button"
                          data-testid="setting-auto-potion-hp"
                          onClick={() =>
                            props.onUpdateAutoPotionPrefs?.({
                              autoPotionEnabled: !props.autoPotionEnabled,
                            })
                          }
                          className={`min-h-[30px] rounded border px-2.5 text-[10.5px] font-bold ${
                            props.autoPotionEnabled
                              ? 'border-rose-400/70 bg-rose-950/60 text-rose-200'
                              : 'border-slate-600 bg-[#101620] text-slate-400'
                          }`}
                        >
                          {props.autoPotionEnabled ? 'ON' : 'OFF'}
                        </button>
                      </div>
                      <div>
                        <div className="flex justify-between text-[10.5px] mb-0.5">
                          <span className="text-slate-300">Heal below HP</span>
                          <span className="font-mono-num text-rose-300">{props.autoPotionHpPct ?? 45}%</span>
                        </div>
                        <input
                          type="range"
                          data-testid="setting-auto-potion-hp-slider"
                          min={15}
                          max={85}
                          step={5}
                          value={props.autoPotionHpPct ?? 45}
                          disabled={!props.autoPotionEnabled}
                          onChange={(e) =>
                            props.onUpdateAutoPotionPrefs?.({ autoPotionHpPct: Number(e.target.value) })
                          }
                          className="w-full accent-rose-500 disabled:opacity-40"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/70">
                        <div>
                          <span className="text-[11px] font-semibold text-slate-200 block">Auto-Potion (Mana)</span>
                          <span className="text-[9.5px] text-slate-400">Drinks best MP potion below threshold</span>
                        </div>
                        <button
                          type="button"
                          data-testid="setting-auto-potion-mp"
                          onClick={() =>
                            props.onUpdateAutoPotionPrefs?.({
                              autoPotionMpEnabled: !props.autoPotionMpEnabled,
                            })
                          }
                          className={`min-h-[30px] rounded border px-2.5 text-[10.5px] font-bold ${
                            props.autoPotionMpEnabled
                              ? 'border-sky-400/70 bg-sky-950/60 text-sky-200'
                              : 'border-slate-600 bg-[#101620] text-slate-400'
                          }`}
                        >
                          {props.autoPotionMpEnabled ? 'ON' : 'OFF'}
                        </button>
                      </div>
                      <div>
                        <div className="flex justify-between text-[10.5px] mb-0.5">
                          <span className="text-slate-300">Restore below MP</span>
                          <span className="font-mono-num text-sky-300">{props.autoPotionMpPct ?? 30}%</span>
                        </div>
                        <input
                          type="range"
                          data-testid="setting-auto-potion-mp-slider"
                          min={10}
                          max={80}
                          step={5}
                          value={props.autoPotionMpPct ?? 30}
                          disabled={!props.autoPotionMpEnabled}
                          onChange={(e) =>
                            props.onUpdateAutoPotionPrefs?.({ autoPotionMpPct: Number(e.target.value) })
                          }
                          className="w-full accent-sky-500 disabled:opacity-40"
                        />
                      </div>
                    </div>
                  )}

                  <div className="rounded-lg border border-slate-800/75 bg-[#090d14]/70 px-2 py-1.5 text-[9.5px] text-slate-400 leading-relaxed">
                    <span className="text-slate-300 font-semibold">Hotkeys:</span>{' '}
                    WASD/Arrows Move · 1–8 Spells · H Mend · F HP Pot · G MP Pot · C Food · Space Attack · Tab Next · Esc Stop
                  </div>
                </div>

                {/* Nameplates & Health Bars */}
                <div
                  data-testid="nameplate-settings-panel"
                  className="pt-2 border-t border-slate-800/80 space-y-2"
                >
                  <div>
                    <span className="text-xs font-semibold text-slate-200 block">
                      Nameplates &amp; Health Bars
                    </span>
                    <span className="text-[10.5px] text-slate-400">
                      Shared canvas bars with smooth drain, skulls, party &amp; guild tags
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'always', label: 'Always' },
                        { id: 'hover', label: 'On Hover' },
                        { id: 'off', label: 'Off' },
                      ] as { id: NameplateMode; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`nameplate-mode-${opt.id}`}
                        onClick={() => props.onUpdateNameplateSettings({ mode: opt.id })}
                        className={`min-h-[38px] rounded-lg border px-2 text-[11px] font-semibold ${
                          props.nameplateSettings.mode === opt.id
                            ? 'border-[#f6d365] bg-[#b8914c] text-[#0d1117]'
                            : 'border-slate-700 bg-[#0d131d] text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    data-testid="nameplate-large-mobile-toggle"
                    onClick={() =>
                      props.onUpdateNameplateSettings({
                        largeMobile: !props.nameplateSettings.largeMobile,
                      })
                    }
                    className={`w-full min-h-[38px] flex items-center justify-between rounded-lg border px-2.5 text-[11px] font-semibold ${
                      props.nameplateSettings.largeMobile
                        ? 'border-emerald-500/55 bg-emerald-950/35 text-emerald-200'
                        : 'border-slate-700 bg-[#0d131d] text-slate-300'
                    }`}
                  >
                    <span>Larger Bars &amp; Text (Mobile)</span>
                    <span className="font-mono-num text-[10px] uppercase">
                      {props.nameplateSettings.largeMobile ? 'ON' : 'OFF'}
                    </span>
                  </button>
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-slate-800/80">
                  <div>
                    <span className="text-xs text-slate-300 block">Performance Overlay</span>
                    <span className="text-[10.5px] text-slate-400">
                      FPS, draw calls &amp; triangles (Hotkey: F3)
                    </span>
                  </div>
                  <button
                    type="button"
                    data-testid="toggle-perf-monitor"
                    onClick={props.onTogglePerfMonitor}
                    className={`flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold ${
                      props.showPerfMonitor
                        ? 'border-[#f6d365] bg-[#b8914c] text-[#0d1117]'
                        : 'border-slate-600 bg-[#101620] text-slate-300'
                    }`}
                  >
                    <Activity className="h-3.5 w-3.5" />
                    <span>{props.showPerfMonitor ? 'Visible' : 'Off'}</span>
                  </button>
                </div>
              </div>

              {/* Cloud & Server Persistence & Android Install */}
              <div className="rounded-xl border border-slate-700/80 bg-[#151d2b] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">Character Progress &amp; Save</span>
                  <span data-testid="drawer-save-status" className="text-emerald-300/90 font-medium">
                    {props.saveStatus}
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="drawer-save-btn"
                  onClick={() => void props.onManualSave()}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-xs font-bold text-white shadow-md transition-colors hover:bg-emerald-500 active:scale-[0.99]"
                >
                  <Save className="h-4 w-4" />
                  <span>Save Character Progress Now</span>
                </button>
                {user || props.hasPortalAccount ? (
                  <button
                    type="button"
                    onClick={() => void props.onSignOut()}
                    className="min-h-[40px] w-full rounded-xl border border-slate-600 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                  >
                    Sign Out
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void props.onGoogleSignIn()}
                    className="min-h-[42px] w-full rounded-xl bg-[#f0ece2] text-xs font-semibold text-[#0d1117]"
                  >
                    Sign in with Google to Sync Across Devices
                  </button>
                )}

                <PWAInstallButton />

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    props.onSwitchHero();
                  }}
                  className="min-h-[44px] w-full rounded-xl border border-[#b8914c]/40 bg-[#1a2232] text-xs font-semibold text-[#f6d365]"
                >
                  Change Vocation / Character Select
                </button>
              </div>
            </div>
      </HudWindow>

      {/* Drag-to-Shop / Detached Sell Confirmation Modal */}
      {pendingSellConfirm && (pendingSellConfirm.viaDrag || !selectedInspect) && (
        <div
          data-testid="inspector-sell-confirm"
          className="fixed inset-0 z-[94] flex items-center justify-center bg-black/75 p-4"
          onClick={(e) => {
            e.stopPropagation();
            setPendingSellConfirm(null);
          }}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-amber-500/60 bg-[#141a24] p-4 text-[#f0ece2] shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5">
              <Coins className="h-5 w-5 shrink-0 text-amber-400" />
              <h3 className="font-display text-sm font-bold text-[#f6d365]">
                {pendingSellConfirm.source === 'equip'
                  ? 'Safely Unequip & Sell Item?'
                  : 'Sell Item to Merchant?'}
              </h3>
            </div>
            <div className="flex items-center gap-3 rounded-xl border border-slate-700/80 bg-[#0d131d] p-2.5">
              <ItemIcon itemId={pendingSellConfirm.itemId} size={36} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-bold text-amber-200">
                  {pendingSellConfirm.name}
                  {pendingSellConfirm.qty > 1 ? ` x${pendingSellConfirm.qty}` : ''}
                </div>
                <div className="text-[11px] font-mono-num text-amber-300 font-semibold">
                  Payout: +{pendingSellConfirm.totalGold.toLocaleString()} gp
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="inspector-sell-cancel-btn"
                onClick={() => setPendingSellConfirm(null)}
                className="min-h-[42px] flex-1 rounded-xl border border-slate-700 bg-[#182132] px-4 text-xs font-semibold text-slate-200 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="inspector-sell-confirm-btn"
                onClick={executeConfirmedSell}
                className="min-h-[42px] flex-1 rounded-xl bg-amber-500 px-4 text-xs font-bold text-[#14110b] hover:bg-amber-400"
              >
                Confirm Sell (+{pendingSellConfirm.totalGold.toLocaleString()} gp)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* High-Rarity Drop Confirmation Modal */}
      {pendingDropConfirm && (() => {
        const dropDef = ITEMS[pendingDropConfirm.itemId];
        if (!dropDef) return null;
        return (
          <div
            data-testid="drop-confirm-modal"
            className="fixed inset-0 z-[92] flex items-center justify-center bg-black/75 p-4"
            onClick={(e) => {
              e.stopPropagation();
              setPendingDropConfirm(null);
            }}
          >
            <div
              className="w-full max-w-sm rounded-2xl border border-[#b8914c]/60 bg-[#101620] p-4 text-[#f0ece2] shadow-2xl space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400" />
                <h3 className="font-display text-sm font-bold text-[#f6d365]">
                  Drop Valuable Item?
                </h3>
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-slate-700/80 bg-[#141c29] p-2.5">
                <ItemIcon itemId={dropDef.id} size={38} />
                <div className="min-w-0">
                  <div
                    className="truncate text-xs font-bold"
                    style={{ color: RARITY_COLORS[dropDef.rarity] }}
                  >
                    {dropDef.name}
                    {pendingDropConfirm.qty > 1 ? ` x${pendingDropConfirm.qty}` : ''}
                  </div>
                  <div className="text-[11px] capitalize text-slate-400">
                    {dropDef.rarity} item · Other nearby players can pick it up
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  data-testid="drop-confirm-cancel"
                  onClick={() => setPendingDropConfirm(null)}
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-700 bg-[#161e2b] px-4 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                >
                  Keep Item
                </button>
                <button
                  type="button"
                  data-testid="drop-confirm-accept"
                  onClick={() => {
                    props.onDropItem(pendingDropConfirm.target);
                    setPendingDropConfirm(null);
                  }}
                  className="min-h-[44px] flex-1 rounded-xl bg-red-600 px-4 text-xs font-bold text-white hover:bg-red-500"
                >
                  Drop on Ground
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Sell All Junk Confirmation Modal */}
      {showSellJunkConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sell-junk-title"
          data-testid="sell-junk-confirm-modal"
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={(e) => {
            e.stopPropagation();
            setShowSellJunkConfirm(false);
          }}
        >
          <div
            className="w-full max-w-sm rounded-2xl border-2 border-[#f6d365]/70 bg-[#121622] p-4 text-[#f0ece2] shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5">
              <Coins className="h-5 w-5 shrink-0 text-amber-400" />
              <h3 id="sell-junk-title" className="font-display text-sm font-bold text-[#f6d365]">
                Sell All Junk to Merchant?
              </h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Sell <strong>{junkTotalCount}</strong> non-combat item{junkTotalCount > 1 ? 's' : ''} (trophies, pelts, and creature loot) directly to the merchant for a total of <strong className="text-amber-300 font-mono-num font-bold">{junkTotalGold} gold</strong>?
            </p>
            <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-700/80 bg-[#0a0e17] p-2 space-y-1 text-[11px]">
              {junkSlots.map((s) => {
                const def = ITEMS[s.itemId];
                if (!def) return null;
                const val = getItemSellValue(def) * s.qty;
                return (
                  <div key={s.uid} className="flex items-center justify-between text-slate-300">
                    <span className="truncate">{def.name}{s.qty > 1 ? ` x${s.qty}` : ''}</span>
                    <span className="font-mono-num text-amber-300 shrink-0 font-medium">+{val} gp</span>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                data-testid="sell-junk-cancel-btn"
                onClick={() => setShowSellJunkConfirm(false)}
                className="min-h-[42px] flex-1 rounded-xl border border-slate-700 bg-[#161e2b] px-4 text-xs font-semibold text-slate-200 hover:bg-slate-800 active:scale-95 transition-all"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-sell-all-junk-btn"
                onClick={() => {
                  handleExecuteSellAllJunk();
                  setShowSellJunkConfirm(false);
                }}
                className="min-h-[42px] flex-1 rounded-xl border border-amber-500 bg-gradient-to-b from-amber-500 to-amber-600 px-4 text-xs font-bold text-slate-950 hover:brightness-110 active:scale-95 transition-all shadow-md shadow-amber-500/20"
              >
                Confirm Sell ({junkTotalGold} gp)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Tibia Right-Click Item Context Menu */}
      {contextMenu && (() => {
        const cmDef = ITEMS[contextMenu.itemId];
        if (!cmDef) return null;
        const canSplit = contextMenu.source === 'bag' && Boolean(cmDef.stackable && (contextMenu.qty ?? 1) > 1);
        const canUse =
          contextMenu.source === 'bag' &&
          (cmDef.category !== 'loot' || cmDef.subType === 'consumable' || Boolean(cmDef.healHp || cmDef.healMp || cmDef.slot));
        return (
          <div
            data-testid="item-context-menu"
            style={{ left: contextMenu.x, top: contextMenu.y }}
            className="fixed z-[120] w-[176px] rounded-xl border border-[#c5a059]/65 bg-[#0e1522]/98 p-1.5 text-xs text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-1 truncate border-b border-slate-800 px-2 pb-1 text-[11px] font-bold" style={{ color: RARITY_COLORS[cmDef.rarity] }}>
              {cmDef.name}
            </div>
            {contextMenu.source === 'bag' && contextMenu.uid && canUse && (
              <button
                type="button"
                onClick={() => {
                  props.onUseItem(contextMenu.uid!);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-[#1e2a3f]"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                <span>{cmDef.slot ? 'Equip' : 'Use'}</span>
              </button>
            )}
            {contextMenu.source === 'equip' && contextMenu.slot && (
              <button
                type="button"
                onClick={() => {
                  props.onUnequip(contextMenu.slot!);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-[#1e2a3f]"
              >
                <Backpack className="h-3.5 w-3.5 text-sky-300" />
                <span>Unequip</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (contextMenu.source === 'bag' && contextMenu.uid) {
                  setSelectedInspect({ source: 'bag', uid: contextMenu.uid, itemId: contextMenu.itemId });
                } else if (contextMenu.source === 'equip' && contextMenu.slot) {
                  setSelectedInspect({ source: 'equip', slot: contextMenu.slot, itemId: contextMenu.itemId });
                }
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-[#1e2a3f]"
            >
              <Eye className="h-3.5 w-3.5 text-slate-300" />
              <span>Inspect</span>
            </button>
            {canSplit && contextMenu.uid && (
              <button
                type="button"
                onClick={() => {
                  props.onSplitStack(contextMenu.uid!, Math.max(1, Math.floor((contextMenu.qty ?? 2) / 2)));
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-[#1e2a3f]"
              >
                <Layers className="h-3.5 w-3.5 text-emerald-300" />
                <span>Split Half</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (contextMenu.source === 'bag' && contextMenu.uid) {
                  requestDrop({ source: 'bag', uid: contextMenu.uid, qty: contextMenu.qty ?? 1 }, contextMenu.itemId, contextMenu.qty ?? 1);
                } else if (contextMenu.source === 'equip' && contextMenu.slot) {
                  const qty = contextMenu.slot === 'ammo' ? Math.max(1, character.ammoCount || 1) : 1;
                  requestDrop({ source: 'equip', slot: contextMenu.slot }, contextMenu.itemId, qty);
                }
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-rose-300 hover:bg-rose-950/50"
            >
              <ArrowDown className="h-3.5 w-3.5" />
              <span>Drop on Ground</span>
            </button>
          </div>
        );
      })()}
    </>
  );
});

GameDrawers.displayName = 'GameDrawers';
