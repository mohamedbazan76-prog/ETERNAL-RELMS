import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  Backpack,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Crown,
  Eye,
  EyeOff,
  Fish,
  Flame,
  Footprints,
  Gift,
  Globe,
  GripVertical,
  Heart,
  Leaf,
  Lock,
  Maximize2,
  MessageCircle,
  MessageSquare,
  Minimize2,
  Move,
  PackageOpen,
  Save,
  Scale,
  ScrollText,
  Send,
  Settings,
  Shield,
  ShoppingBag,
  Skull,
  Sliders,
  Snowflake,
  Sparkles,
  Sun,
  Swords,
  Users,
  Vault,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  CONDITION_META,
  DEFAULT_CAMERA_SETTINGS,
  DEFAULT_INITIAL_FEED_SECONDS,
  ITEMS,
  QUESTS,
  SPELLS,
  VOCATIONS,
  ZONES,
  computeCarriedWeight,
  createStarterCharacter,
  formatFeedDuration,
  getActiveQuestStep,
  getDefaultAppearanceForVocation,
  getEffectiveFeedSeconds,
  getLandmarkAt,
  getMaxCapacity,
  isFoodItem,
  normalizeFloor,
  normalizeQuestProgress,
  sanitizeAppearance,
  sanitizeCameraSettings,
  xpForLevel,
  type ActiveCondition,
  type CameraSettings,
  type CharacterAppearance,
  type CharacterData,
  type ChatMessage,
  type DailyLoginRewardPacket,
  type DeathSummary,
  type EffectsQuality,
  type EquipSlot,
  type FloorId,
  type FpsCapOption,
  type GraphicsQuality,
  type NetworkMonster,
  type NetworkPlayer,
  type NpcDialoguePacket,
  type PartyState,
  type SkullTier,
  type TradeSession,
  type VocationId,
  type WorldLootBag,
} from './shared/gameData';
import {
  buildCloudSaveFingerprint,
  isCandidateNewerThanLocal,
  mergeSessionSaveSeq,
} from './shared/cloudSyncGuard';
import { countTotalFoodItems } from './shared/foodOps';
import { applyWorldDeltaPacket, type WorldDeltaPacket } from './shared/aoiSync';
import { isTargetStillValid } from './game/targetGuard';
import {
  WORLD_NPCS,
  findDigSpotNear,
  findRopeSpotNear,
  findSecretPassageNear,
  findSignpostNear,
  findStairPortalNear,
  findTreasureChestNear,
} from './shared/worldGrid';
import type {
  AccountCharacterSummary,
  PublicAccount,
  RealmSummary,
} from './shared/portalTypes';
import type {
  PremiumNotificationPacket,
  PremiumStatusSnapshot,
} from './shared/housingPremium';
import {
  getPortalAuthToken,
  portalApi,
  setPortalAuthToken,
  type AuthSessionResponse,
} from './services/portalApi';
import {
  getConfirmedCloudSaveSeq,
  isCloudSyncableCharacterId,
  loadAllUserCharactersWithStatusFromFirestore,
  saveCharacterToFirestore,
  signInWithGoogle,
  signInWithEmail,
  signUpWithEmail,
  signOutUser,
  subscribeAuth,
  syncAccountProfileInFirestore,
  type CloudSaveOptions,
} from './services/firebase';
import {
  getCurrentFirebaseIdToken,
  subscribePremiumEntitlement,
} from './services/firebasePremium';
import type { GameEngine } from './game/GameEngine';
import {
  detectRecommendedQuality,
  normalizeGraphicsQuality,
} from './game/qualityUtils';
import {
  readManualGraphicsSettings,
  sanitizeManualGraphicsSettings,
  writeManualGraphicsSettings,
  type ManualGraphicsSettings,
} from './game/graphicsSettings';
import {
  DEFAULT_AUTO_POTION_PREFS,
  consumeReadyPotion,
  consumeReadySpell,
  createCombatActionQueue,
  getSpellReadyAt,
  pickAutoPotionToDrink,
  pickBestHealthPotion,
  pickBestManaPotion,
  pickQuickHealAction,
  queuePotionAction,
  queueSpellAction,
  sanitizeAutoPotionPrefs,
  type AutoPotionPrefs,
  type UsablePotionItemId,
} from './game/combatControls';
import {
  readNameplateSettings,
  sanitizeNameplateSettings,
  writeNameplateSettings,
  type NameplateSettings,
} from './game/nameplateRenderer';
import { RealtimeGameClient, type RealtimeMetrics } from './services/realtimeClient';
import { soundEngine, type AudioSettings } from './game/audio';
import {
  clearAllSavedHudLayouts,
  clampLayoutState,
  detectHudBucket,
  getDefaultHudLayout,
  loadHudLayout,
  saveHudLayout,
  type HudElementId,
  type HudElementLayout,
  type HudLayoutState,
  type HudPotionItemId,
  type HudWindowId,
} from './game/hudLayout';
import { VirtualJoystick } from './components/VirtualJoystick';
import { CharacterEntryOverlay } from './components/CharacterEntryOverlay';
import type { DrawerTab } from './components/GameDrawers';
import { OfflineIndicator } from './components/PWAInstallButton';
import { MinimapOverlay } from './components/MinimapOverlay';
import { GameClockHud } from './components/GameClockHud';
import { FoodBarHud, type FeedSyncAnchor } from './components/FoodBarHud';
import { Tactical2DFallback } from './components/Tactical2DFallback';

const EMPTY_ONLINE_PLAYERS: NetworkPlayer[] = [];
import {
  clampDayNightCycleSeconds,
  DEFAULT_DAY_NIGHT_CYCLE_SECONDS,
} from './game/dayNightCycle';
import { QuestTrackerHUD } from './components/QuestTrackerHUD';
import { WorldOverlayLayer } from './components/WorldOverlayLayer';
import { PerfMonitorOverlay } from './components/PerfMonitorOverlay';
import { HudDraggableBox } from './components/HudWindow';
import { PotionQuickButtons } from './components/PotionQuickBar';
import {
  HOTBAR_SLOT_COUNT,
  loadHotbarBindings,
  saveHotbarBindings,
} from './components/QuickItemHotbar';
import {
  UniversalDragProvider,
  useUniversalDrag,
  type UniversalDragCallbacks,
} from './components/UniversalDragContext';
import {
  BattleListPanel,
  CorpseLootModal,
  DeathScreenModal,
  NpcDialogueModal,
} from './components/TibiaModals';
import { ItemIcon } from './components/ItemIcon';
import { PortalShell } from './portal/PortalShell';
import { HomePage } from './portal/HomePage';

const GameDrawers = lazy(() =>
  import('./components/GameDrawers').then((m) => ({ default: m.GameDrawers }))
);
const EditHudOverlay = lazy(() =>
  import('./components/EditHudOverlay').then((m) => ({ default: m.EditHudOverlay }))
);
const ConnectionTestModal = lazy(() =>
  import('./components/ConnectionTestModal').then((m) => ({ default: m.ConnectionTestModal }))
);
const NewsPage = lazy(() =>
  import('./portal/NewsPage').then((m) => ({ default: m.NewsPage }))
);
const AuthPages = lazy(() =>
  import('./portal/AuthPages').then((m) => ({ default: m.AuthPages }))
);
const AccountPage = lazy(() =>
  import('./portal/AccountPage').then((m) => ({ default: m.AccountPage }))
);
const CharactersPage = lazy(() =>
  import('./portal/CharactersPage').then((m) => ({ default: m.CharactersPage }))
);
const HighscoresPage = lazy(() =>
  import('./portal/HighscoresPage').then((m) => ({ default: m.HighscoresPage }))
);
const GuildsPage = lazy(() =>
  import('./portal/GuildsPage').then((m) => ({ default: m.GuildsPage }))
);
const WorldPage = lazy(() =>
  import('./portal/WorldPage').then((m) => ({ default: m.WorldPage }))
);
const CreaturesPage = lazy(() =>
  import('./portal/EncyclopediaPages').then((m) => ({ default: m.CreaturesPage }))
);
const ItemsPage = lazy(() =>
  import('./portal/EncyclopediaPages').then((m) => ({ default: m.ItemsPage }))
);
const QuestsPage = lazy(() =>
  import('./portal/EncyclopediaPages').then((m) => ({ default: m.QuestsPage }))
);
const SupportPage = lazy(() =>
  import('./portal/SupportPage').then((m) => ({ default: m.SupportPage }))
);
const AdminPage = lazy(() =>
  import('./portal/AdminPage').then((m) => ({ default: m.AdminPage }))
);
const PremiumStorePage = lazy(() =>
  import('./portal/StoreAndCommercialPages').then((m) => ({ default: m.PremiumStorePage }))
);
const PaymentResultPage = lazy(() =>
  import('./portal/StoreAndCommercialPages').then((m) => ({ default: m.PaymentResultPage }))
);
const AdminOrdersPage = lazy(() =>
  import('./portal/StoreAndCommercialPages').then((m) => ({ default: m.AdminOrdersPage }))
);
const MarketAndHubPage = lazy(() =>
  import('./portal/StoreAndCommercialPages').then((m) => ({ default: m.MarketAndHubPage }))
);
const VocationsIndexPage = lazy(() =>
  import('./portal/VocationsIndexPage').then((m) => ({ default: m.VocationsIndexPage }))
);
const VocationDetailPage = lazy(() =>
  import('./portal/VocationDetailPage').then((m) => ({ default: m.VocationDetailPage }))
);
const ForgottenCathedralPage = lazy(() =>
  import('./portal/LocationPages').then((m) => ({ default: m.ForgottenCathedralPage }))
);
const IronfistCampPage = lazy(() =>
  import('./portal/LocationPages').then((m) => ({ default: m.IronfistCampPage }))
);
const PvpGuidePage = lazy(() =>
  import('./portal/PvpGuidePage').then((m) => ({ default: m.PvpGuidePage }))
);

const GUEST_SESSION_STORAGE_KEY = 'er_guest_session_v1';
const GUEST_SESSIONS_LIST_STORAGE_KEY = 'er_guest_sessions_list_v1';
const UNSAVED_CLOUD_BACKUP_PREFIX = 'er_unsaved_cloud_backup_v1:';
const QUALITY_STORAGE_KEY = 'er_graphics_quality_v1';
const EFFECTS_QUALITY_STORAGE_KEY = 'er_vfx_quality_v1';
const CINEMATIC_RENDERING_STORAGE_KEY = 'er_cinematic_rendering_v1';
const FPS_CAP_STORAGE_KEY = 'er_fps_cap_v1';
const CAMERA_SETTINGS_STORAGE_KEY = 'er_camera_settings_v2';
const PERF_MONITOR_STORAGE_KEY = 'er_perf_monitor_v1';
const GAMEPLAY_PREFS_STORAGE_KEY = 'er_gameplay_prefs_v1';
const POTION_COOLDOWN_MS = 1000;

const TAB_TO_WINDOW_ID: Record<Exclude<DrawerTab, null>, HudWindowId> = {
  inventory: 'win_inventory',
  equipment: 'win_equipment',
  backpack: 'win_backpack',
  shop: 'win_shop',
  vault: 'win_vault',
  skills: 'win_skills',
  quests: 'win_quests',
  social: 'win_social',
  settings: 'win_settings',
};

const WINDOW_TO_TAB: Record<HudWindowId, Exclude<DrawerTab, null>> = {
  win_inventory: 'inventory',
  win_equipment: 'equipment',
  win_backpack: 'backpack',
  win_shop: 'shop',
  win_vault: 'vault',
  win_skills: 'skills',
  win_quests: 'quests',
  win_social: 'social',
  win_settings: 'settings',
};

interface GameplayPrefs extends AutoPotionPrefs {
  chaseMode: 'follow' | 'stand';
  autoTargetNext: boolean;
  showDamageNumbers: boolean;
}

function readInitialQuality(recommended: GraphicsQuality): GraphicsQuality {
  try {
    const saved = window.localStorage.getItem(QUALITY_STORAGE_KEY);
    if (saved) {
      return normalizeGraphicsQuality(saved);
    }
  } catch {
    // ignore storage errors
  }
  return normalizeGraphicsQuality(recommended);
}

function readInitialEffectsQuality(): EffectsQuality {
  try {
    const saved = window.localStorage.getItem(EFFECTS_QUALITY_STORAGE_KEY);
    if (saved === 'low' || saved === 'high') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'high';
}

function readInitialCinematicRendering(quality: GraphicsQuality): boolean {
  try {
    const saved = window.localStorage.getItem(CINEMATIC_RENDERING_STORAGE_KEY);
    if (saved === 'true') return true;
    if (saved === 'false') return false;
  } catch {
    // ignore storage errors
  }
  return quality === 'high' || quality === 'ultra';
}

function readInitialFpsCap(): FpsCapOption {
  try {
    const saved = window.localStorage.getItem(FPS_CAP_STORAGE_KEY);
    if (saved === '30') return 30;
    if (saved === '60') return 60;
    if (saved === 'auto') return 'auto';
  } catch {
    // ignore storage errors
  }
  return 'auto';
}

function readInitialCameraSettings(): CameraSettings {
  try {
    const raw = window.localStorage.getItem(CAMERA_SETTINGS_STORAGE_KEY);
    if (raw) {
      return sanitizeCameraSettings(JSON.parse(raw) as Partial<CameraSettings>);
    }
  } catch {
    // ignore
  }
  return sanitizeCameraSettings(DEFAULT_CAMERA_SETTINGS);
}

function writeCameraSettings(settings: CameraSettings): void {
  try {
    window.localStorage.setItem(CAMERA_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

function readInitialPerfMonitor(): boolean {
  try {
    return window.localStorage.getItem(PERF_MONITOR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function readInitialGameplayPrefs(): GameplayPrefs {
  const defaults: GameplayPrefs = {
    chaseMode: 'follow',
    autoTargetNext: true,
    showDamageNumbers: true,
    ...DEFAULT_AUTO_POTION_PREFS,
  };
  try {
    const raw = window.localStorage.getItem(GAMEPLAY_PREFS_STORAGE_KEY);
    if (!raw) return defaults;
    const p = JSON.parse(raw) as Partial<GameplayPrefs>;
    const ap = sanitizeAutoPotionPrefs(p);
    return {
      chaseMode: p.chaseMode === 'stand' ? 'stand' : 'follow',
      autoTargetNext: typeof p.autoTargetNext === 'boolean' ? p.autoTargetNext : true,
      showDamageNumbers: typeof p.showDamageNumbers === 'boolean' ? p.showDamageNumbers : true,
      ...ap,
    };
  } catch {
    return defaults;
  }
}

function writeGameplayPrefs(prefs: GameplayPrefs): void {
  try {
    window.localStorage.setItem(GAMEPLAY_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

function readGuestSession(): { playerId: string; character: CharacterData } | null {
  try {
    const raw = window.localStorage.getItem(GUEST_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.playerId === 'string' &&
      parsed.character &&
      typeof parsed.character.name === 'string' &&
      typeof parsed.character.vocation === 'string'
    ) {
      const guestChar = parsed.character as CharacterData;
      return { playerId: parsed.playerId, character: guestChar };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function readGuestSessionsList(): CharacterData[] {
  const byId = new Map<string, CharacterData>();
  try {
    const rawList = window.localStorage.getItem(GUEST_SESSIONS_LIST_STORAGE_KEY);
    if (rawList) {
      const parsed = JSON.parse(rawList);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (
            item &&
            typeof item.id === 'string' &&
            item.id.startsWith('guest_') &&
            typeof item.name === 'string' &&
            typeof item.vocation === 'string'
          ) {
            byId.set(item.id, item as CharacterData);
          }
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  const single = readGuestSession();
  if (single && single.playerId.startsWith('guest_')) {
    const existing = byId.get(single.playerId);
    const singleChar: CharacterData = { ...single.character, id: single.playerId };
    if (!existing || (singleChar.saveSeq ?? 0) >= (existing.saveSeq ?? 0)) {
      byId.set(single.playerId, singleChar);
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => (b.level || 1) - (a.level || 1) || (b.xp || 0) - (a.xp || 0)
  );
}

function writeGuestSession(playerId: string, character: CharacterData): void {
  try {
    window.localStorage.setItem(
      GUEST_SESSION_STORAGE_KEY,
      JSON.stringify({ playerId, character })
    );
    if (playerId.startsWith('guest_')) {
      const list = readGuestSessionsList().filter((c) => c.id !== playerId);
      const next = [{ ...character, id: playerId }, ...list].slice(0, 12);
      window.localStorage.setItem(GUEST_SESSIONS_LIST_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore quota errors
  }
}

function removeGuestSessionEntry(playerId?: string): void {
  try {
    if (!playerId) return;
    const list = readGuestSessionsList().filter((c) => c.id !== playerId);
    window.localStorage.setItem(GUEST_SESSIONS_LIST_STORAGE_KEY, JSON.stringify(list));
    const current = readGuestSession();
    if (current?.playerId === playerId) {
      window.localStorage.removeItem(GUEST_SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}
void removeGuestSessionEntry;

function unsavedCloudBackupKey(uid: string, docId: string): string {
  return `${UNSAVED_CLOUD_BACKUP_PREFIX}${uid}:${docId}`;
}

function readUnsavedCloudBackup(uid: string, docId: string): CharacterData | null {
  if (!uid || !docId) return null;
  try {
    const raw = window.localStorage.getItem(unsavedCloudBackupKey(uid, docId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { character?: CharacterData } | null;
    if (
      parsed?.character &&
      typeof parsed.character.name === 'string' &&
      typeof parsed.character.vocation === 'string'
    ) {
      return parsed.character;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeUnsavedCloudBackup(uid: string, docId: string, char: CharacterData): void {
  if (!uid || !docId) return;
  try {
    window.localStorage.setItem(
      unsavedCloudBackupKey(uid, docId),
      JSON.stringify({ uid, docId, savedAt: Date.now(), character: char })
    );
  } catch {
    // ignore quota errors
  }
}

function clearUnsavedCloudBackup(uid: string, docId: string): void {
  if (!uid || !docId) return;
  try {
    window.localStorage.removeItem(unsavedCloudBackupKey(uid, docId));
  } catch {
    // ignore storage errors
  }
}

function listUnsavedCloudBackupsForUser(uid: string): { docId: string; character: CharacterData }[] {
  if (!uid) return [];
  const prefix = `${UNSAVED_CLOUD_BACKUP_PREFIX}${uid}:`;
  const results: { docId: string; character: CharacterData }[] = [];
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith(prefix)) continue;
      const docId = k.slice(prefix.length);
      const char = readUnsavedCloudBackup(uid, docId);
      if (char) results.push({ docId, character: char });
    }
  } catch {
    // ignore storage errors
  }
  return results;
}

function readTrackedQuest(charId: string): string | null {
  if (!charId) return null;
  try {
    const val = window.localStorage.getItem(`er_tracked_quest_${charId}`);
    return val && val.length > 0 ? val : null;
  } catch {
    return null;
  }
}

function writeTrackedQuest(charId: string, questId: string | null): void {
  if (!charId) return;
  try {
    if (questId) {
      window.localStorage.setItem(`er_tracked_quest_${charId}`, questId);
    } else {
      window.localStorage.removeItem(`er_tracked_quest_${charId}`);
    }
  } catch {
    // ignore
  }
}

interface PartyInvite {
  partyId: string;
  fromId: string;
  fromName: string;
}

type SpellItem = (typeof SPELLS)[string];

const ConditionStatusBar: React.FC<{ conditions: ActiveCondition[] }> = React.memo(({ conditions }) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const hasAny = conditions.length > 0;

  useEffect(() => {
    if (!hasAny) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [hasAny, conditions]);

  const active = useMemo(
    () => conditions.filter((c) => c.expiresAt > nowMs),
    [conditions, nowMs]
  );

  if (active.length === 0) return null;

  return (
    <div data-testid="condition-status-bar" className="mt-1 flex flex-wrap gap-1">
      {active.map((c) => {
        const meta = CONDITION_META[c.id];
        const secs = Math.max(1, Math.ceil((c.expiresAt - nowMs) / 1000));
        return (
          <span
            key={c.id}
            className="rounded border px-1 py-0.5 font-mono-num text-[8.5px] font-bold"
            style={{
              borderColor: meta?.color || '#94a3b8',
              color: meta?.color || '#e2e8f0',
              backgroundColor: 'rgba(11,15,23,0.9)',
            }}
          >
            {meta?.label || c.id} {secs}s
          </span>
        );
      })}
    </div>
  );
});
ConditionStatusBar.displayName = 'ConditionStatusBar';

const getSpellAccent = (sp: SpellItem) => {
  if (sp.kind === 'heal' || sp.element === 'heal') {
    return {
      border: 'border-emerald-400/55',
      bg: 'from-[#102920] to-[#081510]',
      icon: <Heart className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-emerald-400" />,
    };
  }
  if (sp.element === 'fire') {
    return {
      border: 'border-orange-400/55',
      bg: 'from-[#2a150c] to-[#140a06]',
      icon: <Flame className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-orange-400" />,
    };
  }
  if (sp.element === 'ice') {
    return {
      border: 'border-cyan-400/55',
      bg: 'from-[#0d2230] to-[#07111a]',
      icon: <Snowflake className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-cyan-300" />,
    };
  }
  if (sp.element === 'energy') {
    return {
      border: 'border-sky-400/55',
      bg: 'from-[#0f1f34] to-[#08101c]',
      icon: <Zap className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-sky-300" />,
    };
  }
  if (sp.element === 'earth') {
    return {
      border: 'border-lime-400/55',
      bg: 'from-[#142613] to-[#0a1409]',
      icon: <Leaf className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-lime-400" />,
    };
  }
  if (sp.element === 'holy') {
    return {
      border: 'border-amber-300/60',
      bg: 'from-[#27200f] to-[#131008]',
      icon:
        sp.kind === 'buff' ? (
          <Shield className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-amber-300" />
        ) : (
          <Sun className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-amber-300" />
        ),
    };
  }
  if (sp.element === 'death') {
    return {
      border: 'border-purple-400/60',
      bg: 'from-[#221133] to-[#11081b]',
      icon: <Skull className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-purple-300" />,
    };
  }
  return {
    border: 'border-[#c5a059]/55',
    bg: 'from-[#1a202c] to-[#0c111a]',
    icon:
      sp.kind === 'aoe' || sp.kind === 'damage' ? (
        <Swords className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-[#f6d365]" />
      ) : (
        <Sparkles className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-[#f6d365]" />
      ),
  };
};

const SpellActionStrip: React.FC<{
  vocationSpells: SpellItem[];
  level: number;
  mp: number;
  spellCooldowns: Record<string, number>;
  groupCooldowns: Record<string, number>;
  serverClockOffsetMs: number;
  queuedSpellId: string | null;
  onCastSpell: (spellId: string) => void;
  onQuickHeal: () => void;
}> = React.memo(
  ({
    vocationSpells,
    level,
    mp,
    spellCooldowns,
    groupCooldowns,
    serverClockOffsetMs,
    queuedSpellId,
    onCastSpell,
    onQuickHeal: _onQuickHeal,
  }) => {
    const [, setTickNow] = useState(() => Date.now() + serverClockOffsetMs);
    const lastTouchTriggerRef = useRef<Record<string, number>>({});
    const visibleSpells = useMemo(() => vocationSpells.slice(0, 8), [vocationSpells]);

    const maxReadyAt = useMemo(() => {
      let maxTs = Math.max(spellCooldowns.exura || 0, groupCooldowns[SPELLS.exura.cooldownGroup] || 0);
      for (let i = 0; i < visibleSpells.length; i++) {
        const sp = visibleSpells[i];
        maxTs = Math.max(maxTs, spellCooldowns[sp.id] || 0, groupCooldowns[sp.cooldownGroup] || 0);
      }
      return maxTs;
    }, [visibleSpells, spellCooldowns, groupCooldowns]);

    useEffect(() => {
      const serverNow = Date.now() + serverClockOffsetMs;
      setTickNow(serverNow);
      if (maxReadyAt <= serverNow) return;

      const intervalId = window.setInterval(() => {
        const cur = Date.now() + serverClockOffsetMs;
        setTickNow(cur);
        if (maxReadyAt <= cur) {
          window.clearInterval(intervalId);
        }
      }, 100);

      const readyTargets = new Set<number>();
      const exuraTarget = Math.max(
        spellCooldowns.exura || 0,
        groupCooldowns[SPELLS.exura.cooldownGroup] || 0
      );
      if (exuraTarget > serverNow) readyTargets.add(exuraTarget);
      for (let i = 0; i < visibleSpells.length; i++) {
        const sp = visibleSpells[i];
        const target = Math.max(spellCooldowns[sp.id] || 0, groupCooldowns[sp.cooldownGroup] || 0);
        if (target > serverNow) readyTargets.add(target);
      }
      const timeoutIds = Array.from(readyTargets).map((target) =>
        window.setTimeout(() => {
          setTickNow(Date.now() + serverClockOffsetMs);
        }, Math.max(0, target - serverNow + 2))
      );

      return () => {
        window.clearInterval(intervalId);
        for (const tid of timeoutIds) window.clearTimeout(tid);
      };
    }, [maxReadyAt, visibleSpells, spellCooldowns, groupCooldowns, serverClockOffsetMs]);

    const nowMs = Date.now() + serverClockOffsetMs;

    const exuraReadyAt = Math.max(
      spellCooldowns.exura || 0,
      groupCooldowns[SPELLS.exura.cooldownGroup] || 0
    );
    const exuraCooldownSec = Math.max(0, Math.ceil((exuraReadyAt - nowMs) / 1000));
    const exuraQueued = queuedSpellId === 'exura';

    const makeMultiTouchAction = (key: string, fn: () => void) => ({
      onTouchStart: (e: React.TouchEvent<HTMLButtonElement>) => e.stopPropagation(),
      onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
        e.stopPropagation();
        if (e.pointerType !== 'mouse') {
          lastTouchTriggerRef.current[key] = Date.now();
          fn();
        }
      },
      onClick: (e: React.MouseEvent<HTMLButtonElement>) => {
        e.stopPropagation();
        const prev = lastTouchTriggerRef.current[key] || 0;
        if (Date.now() - prev < 380) return;
        fn();
      },
    });

    return (
      <>
        <div className="grid grid-cols-4 gap-1 sm:gap-1.5">
          {visibleSpells.map((sp, idx) => {
            const readyAt = Math.max(
              spellCooldowns[sp.id] || 0,
              groupCooldowns[sp.cooldownGroup] || 0
            );
            const cdSec = Math.max(0, Math.ceil((readyAt - nowMs) / 1000));
            const levelLocked = level < sp.minLevel;
            const lowMana = mp < sp.manaCost;
            const isQueued = queuedSpellId === sp.id;
            const accent = getSpellAccent(sp);
            return (
              <button
                key={sp.id}
                type="button"
                data-testid={`spell-btn-${sp.id}`}
                aria-disabled={levelLocked}
                title={`[${idx + 1}] ${sp.name} ("${sp.words}") · ${levelLocked ? `Locked (Requires Lv.${sp.minLevel})` : `Lv.${sp.minLevel}+`} · ${sp.manaCost}mp · ${(sp.cooldownMs / 1000).toFixed(1)}s CD · ${sp.range > 0 ? `${sp.range}m` : 'Self'}${isQueued ? ' · Queued' : ''}`}
                {...makeMultiTouchAction(`sp_${sp.id}`, () => onCastSpell(sp.id))}
                className={`relative flex h-10 min-w-[42px] sm:h-11 sm:min-w-[46px] flex-col items-center justify-center rounded-lg border ${
                  isQueued ? 'border-amber-300 ring-2 ring-amber-400/70' : levelLocked ? 'border-amber-500/40' : accent.border
                } bg-gradient-to-b ${accent.bg} px-1 text-[#f0ece2] shadow-md active:scale-95 overflow-hidden touch-manipulation select-none ${
                  levelLocked ? 'opacity-50' : (lowMana || cdSec > 0) && !isQueued ? 'opacity-65' : ''
                }`}
              >
                <span className="hidden sm:block absolute top-0.5 left-1 font-mono-num text-[7px] text-slate-400 leading-none">
                  {idx + 1}
                </span>
                {levelLocked && (
                  <Lock className="pointer-events-none absolute top-0.5 right-0.5 h-2.5 w-2.5 text-amber-300" />
                )}
                {isQueued && (
                  <span className="pointer-events-none absolute top-0.5 right-0.5 rounded bg-amber-400 px-1 py-px text-[6.5px] font-extrabold uppercase leading-none text-[#181002]">
                    Next
                  </span>
                )}
                {accent.icon}
                <span className="text-[8px] sm:text-[9px] font-semibold leading-tight truncate max-w-full">
                  {sp.shortLabel}
                </span>
                <span className={`font-mono-num text-[7px] sm:text-[7.5px] leading-none ${levelLocked ? 'text-amber-300 font-bold' : 'text-sky-300'}`}>
                  {levelLocked ? `Lv.${sp.minLevel}` : `${sp.manaCost}mp`}
                </span>
                {cdSec > 0 && (
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/70 font-mono-num text-xs font-bold text-amber-300">
                    {cdSec}s
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Dedicated Solis Mend Heal Button (exura) */}
        <button
          type="button"
          data-testid="spell-btn-exura"
          aria-label="Cast Solis Mend (exura)"
          title='[H] Solis Mend ("exura") · 20mp · healing group'
          {...makeMultiTouchAction('sp_exura', () => onCastSpell('exura'))}
          className={`relative flex h-[46px] w-[46px] sm:h-[50px] sm:w-[50px] shrink-0 flex-col items-center justify-center rounded-full border-2 ${
            exuraQueued ? 'border-amber-300 ring-2 ring-amber-400/70' : 'border-emerald-400/80'
          } bg-gradient-to-b from-[#103226] to-[#081a14] text-emerald-200 shadow-lg active:scale-95 overflow-hidden touch-manipulation select-none ${
            (mp < 20 || exuraCooldownSec > 0) && !exuraQueued ? 'opacity-70' : ''
          }`}
        >
          <span className="hidden sm:block absolute top-1 text-[7px] font-mono-num font-bold text-emerald-200/80 leading-none">
            H
          </span>
          <Heart className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-emerald-400" />
          <span className="text-[8.5px] sm:text-[9.5px] font-bold leading-none mt-0.5">
            {exuraQueued ? 'Next' : 'Mend'}
          </span>
          {exuraCooldownSec > 0 && (
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/70 font-mono-num text-xs font-bold text-emerald-200">
              {exuraCooldownSec}s
            </span>
          )}
        </button>
      </>
    );
  }
);
SpellActionStrip.displayName = 'SpellActionStrip';

const GroundDragBridge: React.FC<{
  bridgeRef: React.MutableRefObject<{
    beginExternalDrag: (
      item: { source: 'ground_bag'; bagId: string; itemId: string; qty: number },
      clientX: number,
      clientY: number,
      isTouch?: boolean
    ) => void;
    updateExternalDrag: (clientX: number, clientY: number) => void;
    endExternalDrag: (clientX: number, clientY: number) => void;
    showDragNotice: (text: string) => void;
  } | null>;
}> = ({ bridgeRef }) => {
  const { beginExternalDrag, updateExternalDrag, endExternalDrag, showDragNotice } = useUniversalDrag();
  useEffect(() => {
    bridgeRef.current = {
      beginExternalDrag: (item, clientX, clientY, isTouch) =>
        beginExternalDrag(item, clientX, clientY, isTouch),
      updateExternalDrag,
      endExternalDrag,
      showDragNotice,
    };
    return () => {
      bridgeRef.current = null;
    };
  }, [bridgeRef, beginExternalDrag, updateExternalDrag, endExternalDrag, showDragNotice]);
  return null;
};

const DraggableNearbyLootButton: React.FC<{
  bag: WorldLootBag;
  onPickup: (bagId: string) => void;
  onOpenCorpse: (bagId: string) => void;
}> = React.memo(({ bag, onPickup, onOpenCorpse }) => {
  const {
    beginMouseDrag,
    endMouseDrag,
    startTouchDrag,
    moveTouchDrag,
    endTouchDrag,
    consumeSuppressedClick,
    isLifted,
  } = useUniversalDrag();

  const droppedItemId = bag.droppedItemId || bag.items?.[0]?.itemId || '';
  const droppedQty = Math.max(1, bag.items?.[0]?.qty || 1);
  const droppedItemDef = droppedItemId ? ITEMS[droppedItemId] : undefined;
  const canDragGroundItem = Boolean(bag.isDroppedItem && droppedItemDef);
  const lifted = canDragGroundItem && isLifted({ source: 'ground_bag', bagId: bag.id });
  const rarityBorderClass =
    droppedItemDef?.rarity === 'legendary'
      ? 'border-amber-400 bg-gradient-to-b from-[#3d2508] to-[#211303] text-amber-100'
      : droppedItemDef?.rarity === 'epic' || bag.hasRare
      ? 'border-purple-400 bg-gradient-to-b from-[#33174f] to-[#1a0b2b] text-purple-100'
      : droppedItemDef?.rarity === 'rare'
      ? 'border-sky-400 bg-gradient-to-b from-[#0d2d45] to-[#081b2a] text-sky-100'
      : droppedItemDef?.rarity === 'uncommon'
      ? 'border-emerald-400 bg-gradient-to-b from-[#0d3524] to-[#061d14] text-emerald-100'
      : 'border-[#f6d365] bg-gradient-to-b from-[#33240d] to-[#1e1407] text-[#fde68a]';

  return (
    <button
      type="button"
      data-testid="open-corpse-btn"
      draggable={canDragGroundItem}
      title={
        canDragGroundItem
          ? `Tap to pick up ${bag.monsterName}, or drag into your Backpack or directly onto an Equipment slot`
          : `Open ${bag.monsterName}`
      }
      onTouchStart={(e) => {
        e.stopPropagation();
        if (!canDragGroundItem) return;
        startTouchDrag(e, {
          source: 'ground_bag',
          bagId: bag.id,
          itemId: droppedItemId,
          qty: droppedQty,
        });
      }}
      onTouchMove={moveTouchDrag}
      onTouchEnd={endTouchDrag}
      onTouchCancel={endTouchDrag}
      onDragStart={(e) => {
        if (!canDragGroundItem) return;
        beginMouseDrag(e, {
          source: 'ground_bag',
          bagId: bag.id,
          itemId: droppedItemId,
          qty: droppedQty,
        });
      }}
      onDragEnd={endMouseDrag}
      onClick={() => {
        if (consumeSuppressedClick()) return;
        soundEngine.playLoot();
        if (bag.isDroppedItem) {
          onPickup(bag.id);
        } else {
          onOpenCorpse(bag.id);
        }
      }}
      className={`flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-bold shadow-lg active:scale-95 transition-opacity ${
        lifted ? 'opacity-35 grayscale' : ''
      } ${rarityBorderClass}`}
    >
      {canDragGroundItem ? (
        <ItemIcon itemId={droppedItemId} size={22} />
      ) : (
        <PackageOpen className="h-3.5 w-3.5 text-[#f6d365]" />
      )}
      <span>
        {bag.isDroppedItem
          ? `Pick up ${droppedItemDef?.name || bag.monsterName}${droppedQty > 1 ? ` x${droppedQty}` : ''}`
          : `Open ${bag.monsterName}`}
      </span>
    </button>
  );
});
DraggableNearbyLootButton.displayName = 'DraggableNearbyLootButton';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const rtClientRef = useRef<RealtimeGameClient | null>(null);
  const getRtClient = useCallback((): RealtimeGameClient => {
    if (!rtClientRef.current) {
      rtClientRef.current = new RealtimeGameClient();
    }
    return rtClientRef.current;
  }, []);
  const aoiPlayersMapRef = useRef<Map<string, NetworkPlayer>>(new Map());
  const aoiMonstersMapRef = useRef<Map<string, NetworkMonster>>(new Map());
  const [connTestOpen, setConnTestOpen] = useState(false);
  const connTestOpenRef = useRef(false);
  connTestOpenRef.current = connTestOpen;
  const [rtMetrics, setRtMetrics] = useState<RealtimeMetrics>(() => getRtClient().getMetrics());
  useEffect(() => {
    const client = getRtClient();
    return client.subscribeMetrics((next) => {
      setRtMetrics((prev) => {
        if (connTestOpenRef.current) return next;
        if (
          prev.mode !== next.mode ||
          prev.connected !== next.connected ||
          prev.forcedHttpFallback !== next.forcedHttpFallback ||
          prev.fallbackReason !== next.fallbackReason ||
          prev.lastError !== next.lastError ||
          prev.stability !== next.stability ||
          Math.abs(prev.pingMs - next.pingMs) >= 15 ||
          Math.abs(prev.kbInPerSec - next.kbInPerSec) >= 1.5
        ) {
          return next;
        }
        return prev;
      });
    });
  }, [getRtClient]);

  // Firebase Auth & Cloud Character State
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [savedCharacter, setSavedCharacter] = useState<CharacterData | null>(null);
  const [cloudCharacters, setCloudCharacters] = useState<CharacterData[]>([]);
  const cloudCharactersRef = useRef<CharacterData[]>([]);
  cloudCharactersRef.current = cloudCharacters;
  const googleLinkPromiseRef = useRef<Promise<void> | null>(null);
  const pendingGoogleLinkCharsRef = useRef<CharacterData[] | null>(null);
  const googleLinkRetryCountRef = useRef(0);
  const [googleLinkRetryNonce, setGoogleLinkRetryNonce] = useState(0);
  const autostartDoneRef = useRef(false);
  const [saveStatus, setSaveStatus] = useState('Guest session');

  // Portal Account & SPA Router State
  const [routePath, setRoutePath] = useState<string>(() => {
    const p = window.location.pathname || '/';
    return p === '' ? '/' : p;
  });
  const [routeSearch, setRouteSearch] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.search || '' : ''
  );
  const [realmSummary, setRealmSummary] = useState<RealmSummary | null>(null);
  const [portalAccount, setPortalAccount] = useState<PublicAccount | null>(null);
  const portalAccountRef = useRef<PublicAccount | null>(portalAccount);
  portalAccountRef.current = portalAccount;
  const [portalCharacters, setPortalCharacters] = useState<AccountCharacterSummary[]>([]);
  const [guestCharacters, setGuestCharacters] = useState<CharacterData[]>(() => readGuestSessionsList());
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Active Game Session & Website View State
  const [viewMode, setViewMode] = useState<'website' | 'game'>(() => {
    if (typeof window !== 'undefined') {
      const qs = new URLSearchParams(window.location.search);
      if (window.location.pathname === '/play' || qs.get('autostart') === '1') {
        return 'game';
      }
    }
    return 'website';
  });
  const [websiteVocation, setWebsiteVocation] = useState<VocationId>('knight');
  const [enteredWorld, setEnteredWorld] = useState(false);
  const enteredWorldRef = useRef(enteredWorld);
  enteredWorldRef.current = enteredWorld;
  const [engineError, setEngineError] = useState<string | null>(null);
  const [webglFallback2D, setWebglFallback2D] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('force2d') === '1';
    }
    return false;
  });
  const [engineRetryNonce, setEngineRetryNonce] = useState(0);
  const [fallbackBannerDismissed, setFallbackBannerDismissed] = useState(false);
  const [previewVocation, setPreviewVocation] = useState<VocationId>('knight');
  const [previewAppearance, setPreviewAppearance] = useState<CharacterAppearance>(() =>
    getDefaultAppearanceForVocation('knight')
  );
  const [previewEquipment, setPreviewEquipment] = useState<Partial<Record<EquipSlot, string>> | undefined>(undefined);
  const [character, setCharacter] = useState<CharacterData>(() =>
    createStarterCharacter('guest-preview', 'Aldric', 'knight')
  );
  const characterRef = useRef<CharacterData>(character);
  characterRef.current = character;

  const [selfId, setSelfId] = useState<string>('');
  const selfIdRef = useRef(selfId);
  selfIdRef.current = selfId;
  const [wsConnected, setWsConnected] = useState(false);
  const [onlinePlayers, setOnlinePlayers] = useState<NetworkPlayer[]>([]);
  const [monsters, setMonsters] = useState<NetworkMonster[]>([]);
  const [lootBags, setLootBags] = useState<WorldLootBag[]>([]);
  const lootBagsRef = useRef<WorldLootBag[]>([]);
  lootBagsRef.current = lootBags;
  const [targetId, setTargetId] = useState<string | null>(null);
  const [targetKind, setTargetKind] = useState<'monster' | 'player' | null>(null);
  const [autoAttack, setAutoAttack] = useState(false);
  const autoAttackRef = useRef(false);
  autoAttackRef.current = autoAttack;
  useEffect(() => {
    engineRef.current?.setAutoAttack(autoAttack);
  }, [autoAttack]);
  const initialGameplayPrefs = useMemo(() => readInitialGameplayPrefs(), []);
  const [chaseMode, setChaseMode] = useState<'follow' | 'stand'>(initialGameplayPrefs.chaseMode);
  const [autoTargetNext, setAutoTargetNext] = useState<boolean>(initialGameplayPrefs.autoTargetNext);
  const [showDamageNumbers, setShowDamageNumbers] = useState<boolean>(initialGameplayPrefs.showDamageNumbers);
  const [autoPotionEnabled, setAutoPotionEnabled] = useState<boolean>(initialGameplayPrefs.autoPotionEnabled);
  const [autoPotionHpPct, setAutoPotionHpPct] = useState<number>(initialGameplayPrefs.autoPotionHpPct);
  const [autoPotionMpEnabled, setAutoPotionMpEnabled] = useState<boolean>(initialGameplayPrefs.autoPotionMpEnabled);
  const [autoPotionMpPct, setAutoPotionMpPct] = useState<number>(initialGameplayPrefs.autoPotionMpPct);
  const gameplayPrefsRef = useRef<GameplayPrefs>(initialGameplayPrefs);
  gameplayPrefsRef.current = {
    chaseMode,
    autoTargetNext,
    showDamageNumbers,
    autoPotionEnabled,
    autoPotionHpPct,
    autoPotionMpEnabled,
    autoPotionMpPct,
  };
  const actionQueueRef = useRef(createCombatActionQueue());
  const [queuedSpellId, setQueuedSpellId] = useState<string | null>(null);
  const [queuedPotionId, setQueuedPotionId] = useState<string | null>(null);
  const [playerFloor, setPlayerFloor] = useState<FloorId>(0);
  const [floorTransitionLabel, setFloorTransitionLabel] = useState<string | null>(null);
  const floorFadeTimerRef = useRef<number | null>(null);
  const playerFloorRef = useRef<FloorId>(0);
  playerFloorRef.current = playerFloor;
  const [pvpEnabled, setPvpEnabled] = useState(true);
  const [skull, setSkull] = useState<SkullTier>('none');
  const [skullUntil, setSkullUntil] = useState(0);
  const [pvpFrags, setPvpFrags] = useState<{ last24h: number; last7d: number }>({ last24h: 0, last7d: 0 });
  const [combatLockUntil, setCombatLockUntil] = useState(0);
  const [respawnProtectedUntil, setRespawnProtectedUntil] = useState(0);
  const [pvpNowMs, setPvpNowMs] = useState(() => Date.now());
  const [logoutBlockedMsg, setLogoutBlockedMsg] = useState<string | null>(null);
  const pendingLogoutRef = useRef<Map<string, (approved: boolean) => void>>(new Map());
  const [party, setParty] = useState<PartyState | null>(null);
  const [partyInvite, setPartyInvite] = useState<PartyInvite | null>(null);
  const [trade, setTrade] = useState<TradeSession | null>(null);
  const [conditions, setConditions] = useState<ActiveCondition[]>([]);
  const [spellCooldowns, setSpellCooldowns] = useState<Record<string, number>>({});
  const [groupCooldowns, setGroupCooldowns] = useState<Record<string, number>>({});
  const spellCooldownsRef = useRef<Record<string, number>>({});
  spellCooldownsRef.current = spellCooldowns;
  const groupCooldownsRef = useRef<Record<string, number>>({});
  groupCooldownsRef.current = groupCooldowns;
  const [serverClockOffsetMs, setServerClockOffsetMs] = useState(0);
  const serverClockOffsetRef = useRef(0);
  const [dayNightCycleSec, setDayNightCycleSec] = useState(DEFAULT_DAY_NIGHT_CYCLE_SECONDS);
  const [corpseBag, setCorpseBag] = useState<WorldLootBag | null>(null);
  const [movePlaceMode, setMovePlaceMode] = useState(false);
  const [movePlaceSelectedBagId, setMovePlaceSelectedBagId] = useState<string | null>(null);
  const externalDragBridgeRef = useRef<{
    beginExternalDrag: (
      item: { source: 'ground_bag'; bagId: string; itemId: string; qty: number },
      clientX: number,
      clientY: number,
      isTouch?: boolean
    ) => void;
    updateExternalDrag: (clientX: number, clientY: number) => void;
    endExternalDrag: (clientX: number, clientY: number) => void;
    showDragNotice: (text: string) => void;
  } | null>(null);
  const [npcDialogue, setNpcDialogue] = useState<NpcDialoguePacket | null>(null);
  const [premiumGatePrompt, setPremiumGatePrompt] = useState<string | null>(null);
  const [premiumVerifyBusy, setPremiumVerifyBusy] = useState(false);
  const [premiumVerifyError, setPremiumVerifyError] = useState<string | null>(null);
  const [premiumStatus, setPremiumStatus] = useState<PremiumStatusSnapshot | null>(null);
  const lastVerifiedFirestoreKeyRef = useRef<string>('');
  const [premiumToast, setPremiumToast] = useState<PremiumNotificationPacket | null>(null);
  const [socialSubTabHint, setSocialSubTabHint] = useState<{ mode: 'social' | 'housing' | 'premium'; nonce: number } | null>(null);
  const [deathSummary, setDeathSummary] = useState<DeathSummary | null>(null);
  const [dailyRewardBanner, setDailyRewardBanner] = useState<DailyLoginRewardPacket | null>(null);
  const [killFeedBanner, setKillFeedBanner] = useState<{
    id: string;
    attackerName: string;
    victimName: string;
    zone: string;
    justified: boolean;
  } | null>(null);
  const [hitMarker, setHitMarker] = useState<{
    isCrit: boolean;
    isPvp: boolean;
    amount: number;
    blocked: boolean;
  } | null>(null);
  const [battleListOpen, setBattleListOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [nearWater, setNearWater] = useState(false);

  // Customizable HUD Layout, Edit Mode, Floating Multi-Windows & Dedicated Potion Quick-Use State
  const [hudLayout, setHudLayout] = useState<HudLayoutState>(() => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const h = typeof window !== 'undefined' ? window.innerHeight : 800;
    return loadHudLayout(detectHudBucket(w, h), w, h);
  });
  const [editHudMode, setEditHudMode] = useState(false);
  const [hudMinimalHidden, setHudMinimalHidden] = useState(false);
  const editHudModeRef = useRef(editHudMode);
  editHudModeRef.current = editHudMode;
  const [selectedHudId, setSelectedHudId] = useState<HudElementId | null>(null);
  const [hotbarSlots, setHotbarSlots] = useState<(string | null)[]>(() =>
    loadHotbarBindings(character.id)
  );
  useEffect(() => {
    setHotbarSlots(loadHotbarBindings(character.id));
  }, [character.id]);
  const dragActionBridgeRef = useRef<{
    requestDrop: (
      target: { source: 'bag'; uid: string; qty?: number } | { source: 'equip'; slot: EquipSlot },
      itemId: string,
      qty?: number
    ) => void;
    requestSell: (
      source: 'bag' | 'equip',
      uid: string,
      slot: EquipSlot | undefined,
      itemId: string,
      qty: number
    ) => void;
  } | null>(null);
  const [potionCooldownUntil, setPotionCooldownUntil] = useState(0);
  const [potionFeedbackMsg, setPotionFeedbackMsg] = useState<{
    text: string;
    kind: 'error' | 'info';
  } | null>(null);
  const [damageFlashActive, setDamageFlashActive] = useState(false);
  const [levelUpFlashActive, setLevelUpFlashActive] = useState(false);
  const [questCompleteBanner, setQuestCompleteBanner] = useState<{ title: string; key: number } | null>(null);
  const [eatButtonPulse, setEatButtonPulse] = useState(false);
  const damageFlashTimerRef = useRef<number | null>(null);
  const levelUpFlashTimerRef = useRef<number | null>(null);
  const questBannerTimerRef = useRef<number | null>(null);
  const eatPulseTimerRef = useRef<number | null>(null);
  const lastPotionClientAtRef = useRef(0);
  const [feedSyncAnchor, setFeedSyncAnchor] = useState<FeedSyncAnchor>(() => ({
    feedSeconds: DEFAULT_INITIAL_FEED_SECONDS,
    atMs: Date.now(),
  }));
  const liveDragRef = useRef<{
    id: HudElementId;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
  } | null>(null);

  const hudLayoutRef = useRef(hudLayout);
  hudLayoutRef.current = hudLayout;
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveHudLayout(hudLayout);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [hudLayout]);

  useEffect(() => {
    const flushHud = () => saveHudLayout(hudLayoutRef.current);
    window.addEventListener('beforeunload', flushHud);
    return () => {
      window.removeEventListener('beforeunload', flushHud);
      flushHud();
    };
  }, []);

  useEffect(() => {
    const onViewportChange = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const nextBucket = detectHudBucket(vw, vh);
      setHudLayout((prev) => {
        if (prev.bucket !== nextBucket) {
          return loadHudLayout(nextBucket, vw, vh);
        }
        return clampLayoutState(prev, vw, vh);
      });
    };
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('orientationchange', onViewportChange);
    return () => {
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('orientationchange', onViewportChange);
    };
  }, []);

  useEffect(() => {
    if (!potionFeedbackMsg) return;
    const id = window.setTimeout(() => setPotionFeedbackMsg(null), 2400);
    return () => window.clearTimeout(id);
  }, [potionFeedbackMsg]);

  useEffect(() => {
    const serverNow = Date.now() + serverClockOffsetMs;
    setPvpNowMs(serverNow);
    if (
      skull === 'none' &&
      skullUntil <= serverNow &&
      combatLockUntil <= serverNow &&
      respawnProtectedUntil <= serverNow
    ) {
      return;
    }
    const id = window.setInterval(() => {
      setPvpNowMs(Date.now() + serverClockOffsetRef.current);
    }, 1000);
    return () => window.clearInterval(id);
  }, [skull, skullUntil, combatLockUntil, respawnProtectedUntil, serverClockOffsetMs]);

  // Food countdown timer lives inside isolated FoodBarHud component (zero root App 1s re-renders)

  useEffect(() => {
    if (!logoutBlockedMsg) return;
    const t = window.setTimeout(() => setLogoutBlockedMsg(null), 5000);
    return () => window.clearTimeout(t);
  }, [logoutBlockedMsg]);

  useEffect(() => {
    if (!dailyRewardBanner) return;
    const t = window.setTimeout(() => setDailyRewardBanner(null), 9000);
    return () => window.clearTimeout(t);
  }, [dailyRewardBanner]);

  useEffect(() => {
    if (!killFeedBanner) return;
    const t = window.setTimeout(() => setKillFeedBanner(null), 5500);
    return () => window.clearTimeout(t);
  }, [killFeedBanner]);

  useEffect(() => {
    if (!hitMarker) return;
    const t = window.setTimeout(() => setHitMarker(null), 220);
    return () => window.clearTimeout(t);
  }, [hitMarker]);

  // Overlays & UI Drawers
  const [trackedQuestId, setTrackedQuestId] = useState<string | null>(null);
  const [activeDrawer, setActiveDrawer] = useState<DrawerTab>(null);
  const activeDrawerRef = useRef<DrawerTab>(activeDrawer);
  activeDrawerRef.current = activeDrawer;
  const [worldMapOpen, setWorldMapOpen] = useState(false);
  const [activeWalkPath, setActiveWalkPath] = useState<{ x: number; z: number }[]>([]);
  const activeWalkPathLenRef = useRef(0);
  activeWalkPathLenRef.current = activeWalkPath.length;
  const [selfTransform, setSelfTransform] = useState<{ x: number; z: number; rotY: number }>({
    x: 3,
    z: 5,
    rotY: 0,
  });
  const lastTransformRef = useRef({ x: 3, z: 5, rotY: 0 });
  const lastHudTickSyncRef = useRef(0);
  const lastReactHudEntitiesAtRef = useRef(0);
  const lastReactHudSigRef = useRef('');
  const targetIdRef = useRef<string | null>(null);
  targetIdRef.current = targetId;
  const sessionConfirmedCloudSeqRef = useRef<Map<string, number>>(new Map());
  const lastSavedFingerprintRef = useRef<Map<string, string>>(new Map());
  const pendingSaveAckResolversRef = useRef<(() => void)[]>([]);
  const latestMonstersRef = useRef<NetworkMonster[]>([]);
  const guestResumedRef = useRef(false);
  const userRef = useRef<User | null>(user);
  userRef.current = user;
  const cloudRetryTimerRef = useRef<number | null>(null);
  const cloudRetryAttemptRef = useRef(0);
  const pendingCloudSaveRef = useRef<{ uid: string; docId: string; char: CharacterData; options?: CloudSaveOptions } | null>(null);
  const authoritativeCharIdRef = useRef<string | null>(null);
  const lastLoadedAuthUidRef = useRef<string | null>(null);

  const clearCloudRetryTimer = useCallback(() => {
    if (cloudRetryTimerRef.current !== null) {
      window.clearTimeout(cloudRetryTimerRef.current);
      cloudRetryTimerRef.current = null;
    }
  }, []);

  const saveCharacterCloudWithBackup = useCallback(
    async (
      ownerUid: string,
      char: CharacterData,
      targetDocId?: string,
      options?: CloudSaveOptions
    ): Promise<boolean> => {
      const resolvedDocId = (targetDocId || char.id || ownerUid).trim();
      const docId = isCloudSyncableCharacterId(
        resolvedDocId,
        ownerUid,
        userRef.current?.email,
        userRef.current?.emailVerified
      )
        ? resolvedDocId
        : ownerUid;
      const isAuthorizedCall =
        options?.allowNew === true ||
        (options?.authoritative === true &&
          (authoritativeCharIdRef.current === docId || !enteredWorldRef.current));
      if (!isAuthorizedCall) {
        console.warn(`Skipped cloud save for ${docId}: character not authoritatively initialized.`);
        return false;
      }
      pendingCloudSaveRef.current = { uid: ownerUid, docId, char, options };
      try {
        const res = await saveCharacterToFirestore(ownerUid, char, docId, options);
        if (pendingCloudSaveRef.current?.docId === docId) {
          pendingCloudSaveRef.current = null;
        }
        if (res === null) {
          // Rejected by completeness/anti-regression guard; do not retry stale/incomplete snapshot
          clearUnsavedCloudBackup(ownerUid, docId);
          cloudRetryAttemptRef.current = 0;
          clearCloudRetryTimer();
          return false;
        }
        clearUnsavedCloudBackup(ownerUid, docId);
        cloudRetryAttemptRef.current = 0;
        clearCloudRetryTimer();
        if (typeof res.saveSeq === 'number') {
          const prevSessionSeq = sessionConfirmedCloudSeqRef.current.get(docId) ?? 0;
          if (res.saveSeq > prevSessionSeq) {
            sessionConfirmedCloudSeqRef.current.set(docId, res.saveSeq);
          }
          lastSavedFingerprintRef.current.set(
            docId,
            buildCloudSaveFingerprint({ ...char, saveSeq: res.saveSeq })
          );
          if (characterRef.current.id === docId) {
            characterRef.current = mergeSessionSaveSeq(characterRef.current, res.saveSeq);
            setCharacter((prev) =>
              prev.id === docId ? mergeSessionSaveSeq(prev, res.saveSeq) : prev
            );
            if (getRtClient().isConnected()) {
              getRtClient().send({ type: 'ack_cloud_save_seq', saveSeq: res.saveSeq });
            }
          }
          setSavedCharacter((prev) =>
            prev && prev.id === docId ? mergeSessionSaveSeq(prev, res.saveSeq) : prev
          );
        }
        if (userRef.current?.uid === ownerUid) {
          void syncAccountProfileInFirestore(userRef.current, [docId]).catch(() => {});
        }
        setSaveStatus(`Saved ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
        return true;
      } catch (err) {
        console.error(err);
        // Keep unsaved state in memory + localStorage and retry with exponential backoff.
        pendingCloudSaveRef.current = { uid: ownerUid, docId, char, options };
        writeUnsavedCloudBackup(ownerUid, docId, char);
        const attempt = cloudRetryAttemptRef.current;
        const delayMs = Math.min(30_000, 2_000 * Math.pow(2, attempt));
        cloudRetryAttemptRef.current = attempt + 1;
        setSaveStatus('Saved locally — retrying cloud...');
        clearCloudRetryTimer();
        cloudRetryTimerRef.current = window.setTimeout(() => {
          cloudRetryTimerRef.current = null;
          const pending = pendingCloudSaveRef.current;
          if (!pending || userRef.current?.uid !== pending.uid) return;
          const latestChar =
            characterRef.current.id === pending.docId && authoritativeCharIdRef.current === pending.docId
              ? characterRef.current
              : pending.char;
          void saveCharacterCloudWithBackup(pending.uid, latestChar, pending.docId, pending.options);
        }, delayMs);
        return false;
      }
    },
    [clearCloudRetryTimer, getRtClient]
  );
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-1',
      channel: 'system',
      sender: 'Realm',
      text: 'Welcome to Eldoria Citadel! Left-click monsters to target, Right-click or Space to attack, type spell words (exura, exori) in chat, or click ground to walk.',
      timestamp: Date.now(),
    },
    {
      id: 'welcome-2',
      channel: 'system',
      sender: 'Realm',
      text: 'Gates: East -> Mireworm Caves (-1..-3) · North -> Ironjaw (-1..-3) · West Harbor -> Galleon to Port Solis.',
      timestamp: Date.now(),
    },
  ]);
  const [chatExpanded, setChatExpanded] = useState(false);
  const [chatChannel, setChatChannel] = useState<'local' | 'trade' | 'global' | 'party' | 'guild'>('local');
  const [chatInput, setChatInput] = useState('');

  // Graphics, Camera, Perf Monitor & Audio Settings
  const recommendedQuality = useMemo(() => detectRecommendedQuality(), []);
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQuality>(() =>
    readInitialQuality(recommendedQuality)
  );
  const initialQualityRef = useRef<GraphicsQuality>(graphicsQuality);
  const [cinematicRendering, setCinematicRendering] = useState<boolean>(() =>
    readInitialCinematicRendering(graphicsQuality)
  );
  const initialCinematicRenderingRef = useRef<boolean>(cinematicRendering);
  const [effectsQuality, setEffectsQuality] = useState<EffectsQuality>(() =>
    readInitialEffectsQuality()
  );
  const initialEffectsQualityRef = useRef<EffectsQuality>(effectsQuality);
  const [fpsCap, setFpsCap] = useState<FpsCapOption>(() => readInitialFpsCap());
  const initialFpsCapRef = useRef<FpsCapOption>(fpsCap);
  const [manualGraphics, setManualGraphics] = useState<ManualGraphicsSettings>(() =>
    readManualGraphicsSettings()
  );
  const manualGraphicsRef = useRef<ManualGraphicsSettings>(manualGraphics);
  manualGraphicsRef.current = manualGraphics;
  const [effectsAutoReduced, setEffectsAutoReduced] = useState<boolean>(false);
  const [autoScaleStage, setAutoScaleStage] = useState<string>('none');
  const [showPerfMonitor, setShowPerfMonitor] = useState<boolean>(() => readInitialPerfMonitor());
  const showPerfMonitorRef = useRef<boolean>(showPerfMonitor);
  showPerfMonitorRef.current = showPerfMonitor;
  const [cameraSettings, setCameraSettings] = useState<CameraSettings>(() =>
    readInitialCameraSettings()
  );
  const cameraSettingsRef = useRef<CameraSettings>(cameraSettings);
  cameraSettingsRef.current = cameraSettings;
  const [nameplateSettings, setNameplateSettings] = useState<NameplateSettings>(() =>
    readNameplateSettings()
  );
  const nameplateSettingsRef = useRef<NameplateSettings>(nameplateSettings);
  nameplateSettingsRef.current = nameplateSettings;
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() => soundEngine.getSettings());
  const soundEnabled = !audioSettings.muted;

  const handleUpdateNameplateSettings = useCallback((patch: Partial<NameplateSettings>) => {
    const next = sanitizeNameplateSettings({ ...nameplateSettingsRef.current, ...patch });
    nameplateSettingsRef.current = next;
    setNameplateSettings(next);
    writeNameplateSettings(next);
    engineRef.current?.setNameplateSettings(next);
  }, []);

  const handleUpdateCameraSettings = useCallback((patch: Partial<CameraSettings>) => {
    const next = sanitizeCameraSettings({ ...cameraSettingsRef.current, ...patch });
    cameraSettingsRef.current = next;
    setCameraSettings(next);
    writeCameraSettings(next);
    engineRef.current?.applyCameraSettings(next);
  }, []);

  const handleResetCameraDefaults = useCallback(() => {
    const next = sanitizeCameraSettings(DEFAULT_CAMERA_SETTINGS);
    setCameraSettings(next);
    writeCameraSettings(next);
    engineRef.current?.applyCameraSettings(next);
    engineRef.current?.resetCamera();
  }, []);

  const handleUpdateAudioSettings = useCallback((patch: Partial<AudioSettings>) => {
    soundEngine.setSettings(patch);
    setAudioSettings(soundEngine.getSettings());
  }, []);

  const sendWs = useCallback(
    (payload: Record<string, unknown>) => {
      getRtClient().send(payload);
    },
    [getRtClient]
  );

  // Stable refs for engine callbacks so engine never re-mounts on React state updates
  const callbacksRef = useRef({
    onMove: (x: number, z: number, rotY: number, moving: boolean, seq?: number) => {
      if (moving) {
        const nowMove = performance.now();
        const prev = lastTransformRef.current;
        if (
          nowMove - lastHudTickSyncRef.current >= 400 &&
          (Math.hypot(x - prev.x, z - prev.z) > 0.6 || Math.abs(rotY - prev.rotY) > 0.25)
        ) {
          lastHudTickSyncRef.current = nowMove;
          lastTransformRef.current = { x, z, rotY };
          setSelfTransform({ x, z, rotY });
        }
        if (activeWalkPathLenRef.current > 0) {
          setActiveWalkPath([]);
        }
      }
      sendWs(seq !== undefined ? { type: 'move', x, z, rotY, moving, seq } : { type: 'move', x, z, rotY, moving });
    },
    onSelectEntity: (
      entityType: 'monster' | 'player' | 'loot' | 'npc',
      entityId: string,
      startAttack: boolean
    ) => {
      if (entityType === 'monster') {
        // Seamless auto-attack continuation: if player is already auto-attacking or clicked with startAttack, keep attacking
        const shouldAttack = startAttack || autoAttackRef.current;
        if (shouldAttack) soundEngine.playWeaponDraw();
        setTargetId(entityId);
        setTargetKind('monster');
        setAutoAttack(shouldAttack);
        engineRef.current?.setTargetId(entityId);
        engineRef.current?.setAutoAttack(shouldAttack);
        sendWs({ type: 'target', targetId: entityId, targetKind: 'monster', autoAttack: shouldAttack });
      } else if (entityType === 'player') {
        const shouldAttack = startAttack || (autoAttackRef.current && targetKind === 'player');
        if (shouldAttack) soundEngine.playWeaponDraw();
        setTargetId(entityId);
        setTargetKind('player');
        setAutoAttack(shouldAttack);
        engineRef.current?.setTargetId(entityId);
        engineRef.current?.setAutoAttack(shouldAttack);
        sendWs({ type: 'target', targetId: entityId, targetKind: 'player', autoAttack: shouldAttack });
      } else if (entityType === 'loot') {
        const bag = lootBagsRef.current.find((b) => b.id === entityId);
        soundEngine.playLootPickup();
        if (bag?.isDroppedItem) {
          sendWs({ type: 'loot_pickup', bagId: entityId });
        } else {
          sendWs({ type: 'corpse_open', bagId: entityId });
        }
      } else if (entityType === 'npc') {
        soundEngine.playNpcGreet();
        const npcId =
          entityId.startsWith('npc-')
            ? entityId
            : entityId === 'merchant'
            ? 'npc-merchant'
            : entityId === 'banker'
            ? 'npc-banker'
            : entityId === 'depot'
            ? 'npc-depot'
            : 'npc-quest';
        sendWs({ type: 'npc_dialogue', npcId, keyword: 'hi' });
      }
    },
    onGroundClick: (x: number, z: number) => {
      const reqSeq = engineRef.current?.nextClickMoveReqSeq();
      sendWs(reqSeq !== undefined ? { type: 'click_move', x, z, reqSeq } : { type: 'click_move', x, z });
    },
    onGroundDragStart: (info: { bagId: string; itemId: string; qty: number; clientX: number; clientY: number; isTouch: boolean }) => {
      externalDragBridgeRef.current?.beginExternalDrag(
        { source: 'ground_bag', bagId: info.bagId, itemId: info.itemId, qty: info.qty },
        info.clientX,
        info.clientY,
        info.isTouch
      );
    },
    onGroundDragMove: (clientX: number, clientY: number) => {
      externalDragBridgeRef.current?.updateExternalDrag(clientX, clientY);
    },
    onGroundDragEnd: (clientX: number, clientY: number) => {
      externalDragBridgeRef.current?.endExternalDrag(clientX, clientY);
    },
    onLootMove: (bagId: string, x: number, z: number) => {
      soundEngine.playConfirmThump();
      sendWs({ type: 'loot_move', bagId, targetX: x, targetZ: z });
    },
    onMovePlaceSelectChange: (bagId: string | null) => {
      setMovePlaceSelectedBagId(bagId);
    },
    onGroundDragNotice: (reason: string) => {
      soundEngine.playError();
      externalDragBridgeRef.current?.showDragNotice(reason);
    },
  });

  // 1. Lazily mount Three.js 3D Engine ONLY when entering /play or the 3D world (never on website portal "/")
  const needs3dEngine = (viewMode === 'game' || enteredWorld) && !webglFallback2D;
  useEffect(() => {
    if (!needs3dEngine) return;
    if (engineRef.current) return;
    const el = canvasMountRef.current;
    if (!el) return;

    let cancelled = false;
    let firstFrameReceived = false;
    let engine: GameEngine | null = null;
    let unsubEffects: (() => void) | null = null;
    let unsubAutoQuality: (() => void) | null = null;

    const clearWatchdog = () => {
      if (initWatchdogTimer !== null) {
        window.clearTimeout(initWatchdogTimer);
        initWatchdogTimer = null;
      }
    };

    const trigger2DFallback = (reason: string) => {
      if (cancelled || firstFrameReceived) return;
      cancelled = true;
      clearWatchdog();
      unsubEffects?.();
      unsubAutoQuality?.();
      unsubEffects = null;
      unsubAutoQuality = null;
      if (engine) {
        try {
          engine.dispose();
        } catch {
          // ignore dispose failures from stalled WebGL
        }
        if ((window as unknown as { __eternalGameEngine?: GameEngine }).__eternalGameEngine === engine) {
          delete (window as unknown as { __eternalGameEngine?: GameEngine }).__eternalGameEngine;
        }
        engine = null;
      }
      engineRef.current = null;
      setEngineError(reason);
      setFallbackBannerDismissed(false);
      setWebglFallback2D(true);
    };

    let initWatchdogTimer: number | null = window.setTimeout(() => {
      if (!cancelled && !firstFrameReceived) {
        console.warn('WebGL 3D startup exceeded 8s timeout; switching to 2D Tactical Fallback.');
        trigger2DFallback('3D WebGL initialization timed out; running lightweight 2D tactical mode.');
      }
    }, 8000);

    void import('./game/GameEngine')
      .then(async ({ GameEngine }) => {
        // Yield 1 animation frame so UI / HUD / Entry screen paints cleanly before WebGL setup
        await new Promise<void>((resolve) => {
          if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => resolve());
          } else {
            window.setTimeout(resolve, 16);
          }
        });
        if (cancelled || !canvasMountRef.current) return;

        engine = new GameEngine(
          canvasMountRef.current,
          {
            onMove: (x, z, rotY, moving, seq) =>
              callbacksRef.current.onMove(x, z, rotY, moving, seq),
            onSelectEntity: (type, id, startAttack) =>
              callbacksRef.current.onSelectEntity(type, id, startAttack),
            onGroundClick: (x, z) => callbacksRef.current.onGroundClick(x, z),
            onGroundDragStart: (info) => callbacksRef.current.onGroundDragStart(info),
            onGroundDragMove: (x, y) => callbacksRef.current.onGroundDragMove(x, y),
            onGroundDragEnd: (x, y) => callbacksRef.current.onGroundDragEnd(x, y),
            onLootMove: (bagId, x, z) => callbacksRef.current.onLootMove(bagId, x, z),
            onMovePlaceSelectChange: (bagId) => callbacksRef.current.onMovePlaceSelectChange(bagId),
            onGroundDragNotice: (reason) => callbacksRef.current.onGroundDragNotice(reason),
            onFirstFrameRendered: () => {
              firstFrameReceived = true;
              clearWatchdog();
              if (!cancelled) {
                setEngineError(null);
              }
            },
            onHitMarker: (info) => {
              if (!cancelled) setHitMarker(info);
            },
          },
          initialQualityRef.current,
          initialEffectsQualityRef.current,
          initialFpsCapRef.current,
          initialCinematicRenderingRef.current
        );
        if (cancelled) {
          engine.dispose();
          engine = null;
          return;
        }
        engineRef.current = engine;
        engine.setLatencyProvider(() => getRtClient().getLatencySnapshot());
        (window as unknown as { __eternalGameEngine?: GameEngine }).__eternalGameEngine = engine;
        engine.applyCameraSettings(cameraSettingsRef.current);
        engine.applyManualGraphicsSettings(manualGraphicsRef.current, { preserveAdaptiveCaps: true });
        engine.setShowDamageNumbers(showDamageNumbers);
        engine.setNameplateSettings(nameplateSettingsRef.current);
        engine.setPartyId(party?.id ?? null);
        engine.setAutoAttack(autoAttackRef.current);
        engine.setPaused(!enteredWorldRef.current && viewMode === 'website');
        engine.setShowcaseMode(
          !enteredWorldRef.current,
          previewVocation,
          previewAppearance,
          previewEquipment
        );
        if (selfIdRef.current) {
          engine.setSelfIdentity(
            selfIdRef.current,
            characterRef.current.vocation,
            characterRef.current.posX,
            characterRef.current.posZ,
            playerFloorRef.current
          );
          if (aoiPlayersMapRef.current.size > 0 || aoiMonstersMapRef.current.size > 0) {
            engine.syncWorldState(
              Array.from(aoiPlayersMapRef.current.values()),
              Array.from(aoiMonstersMapRef.current.values()),
              lootBagsRef.current
            );
          }
        }
        setEngineError(null);
        unsubEffects = engine.subscribeEffectsQuality((nextQuality) => {
          setEffectsQuality(nextQuality);
          setEffectsAutoReduced(false);
          try {
            window.localStorage.setItem(EFFECTS_QUALITY_STORAGE_KEY, nextQuality);
          } catch {
            // ignore storage errors
          }
        });
        unsubAutoQuality = engine.subscribeAutoQuality((state) => {
          setGraphicsQuality(state.quality);
          setEffectsQuality(state.effectsQuality);
          setEffectsAutoReduced(state.effectsAutoReduced);
          setAutoScaleStage(state.stage);
        });
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Failed to initialize 3D engine; switching to 2D Tactical Fallback:', err);
        trigger2DFallback(
          err instanceof Error
            ? err.message
            : 'WebGL 3D graphics unavailable on this device; running 2D tactical mode.'
        );
      });

    return () => {
      cancelled = true;
      clearWatchdog();
      unsubEffects?.();
      unsubAutoQuality?.();
      if (engine) {
        engine.dispose();
      }
      if ((window as unknown as { __eternalGameEngine?: GameEngine }).__eternalGameEngine === engine) {
        delete (window as unknown as { __eternalGameEngine?: GameEngine }).__eternalGameEngine;
      }
      engineRef.current = null;
    };
    // Mount 3D renderer lazily when user visits /play or enters the world; keep instance alive across play session
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needs3dEngine, engineRetryNonce]);

  // Sync live 3D Showcase Preview Hero when on character selection screen
  useEffect(() => {
    engineRef.current?.setShowcaseMode(!enteredWorld, previewVocation, previewAppearance, previewEquipment);
  }, [enteredWorld, previewVocation, previewAppearance, previewEquipment]);

  // Sync player's current party ID for nameplate party badges
  useEffect(() => {
    engineRef.current?.setPartyId(party?.id ?? null);
  }, [party?.id]);

  // Toggle scrollable document mode, body state tag, and pause background 3D loop when viewing the game website
  useEffect(() => {
    const isWebsite = !enteredWorld && viewMode === 'website';
    document.documentElement.classList.toggle('website-mode', isWebsite);
    document.body.dataset.state = enteredWorld ? 'playing' : isWebsite ? 'website' : 'title';
    engineRef.current?.setPaused(isWebsite);
    return () => {
      document.documentElement.classList.remove('website-mode');
    };
  }, [enteredWorld, viewMode]);

  const navigateTo = useCallback((path: string) => {
    const normalized = path.startsWith('/') ? path : `/${path}`;
    const qIdx = normalized.indexOf('?');
    const pathnameOnly = qIdx >= 0 ? normalized.slice(0, qIdx) || '/' : normalized;
    const searchOnly = qIdx >= 0 ? normalized.slice(qIdx) : '';
    if (`${window.location.pathname}${window.location.search}` !== normalized) {
      window.history.pushState({}, '', normalized);
    }
    setRoutePath(pathnameOnly);
    setRouteSearch(searchOnly);
    if (pathnameOnly === '/play') {
      setViewMode('game');
    } else {
      setViewMode('website');
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const next = window.location.pathname || '/';
      setRoutePath(next);
      setRouteSearch(window.location.search || '');
      setViewMode(next === '/play' ? 'game' : 'website');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const refreshRealmSummary = useCallback(async () => {
    try {
      const summary = await portalApi.getSummary();
      setRealmSummary(summary);
    } catch {
      // ignore background summary errors
    }
  }, []);

  const refreshPortalAccount = useCallback(async () => {
    try {
      if (!getPortalAuthToken()) {
        const sess = await portalApi.getSession();
        if (sess.authenticated && sess.account) {
          if (sess.token) setPortalAuthToken(sess.token);
          portalAccountRef.current = sess.account;
          setPortalAccount(sess.account);
          setPortalCharacters(sess.characters || []);
          return;
        }
        if (userRef.current) {
          const idToken = await userRef.current.getIdToken();
          const linked = await portalApi.linkGoogleToken(idToken, cloudCharactersRef.current);
          setPortalAuthToken(linked.token);
          portalAccountRef.current = linked.account;
          setPortalAccount(linked.account);
          setPortalCharacters(linked.characters || []);
          pendingGoogleLinkCharsRef.current = null;
          googleLinkRetryCountRef.current = 0;
        }
        return;
      }
      const res = await portalApi.getAccountMe();
      portalAccountRef.current = res.account;
      setPortalAccount(res.account);
      setPortalCharacters(res.characters || []);
    } catch {
      // token may have expired or transient network issue
    }
  }, []);

  useEffect(() => {
    void refreshRealmSummary();
    let cancelled = false;
    void portalApi
      .getSession()
      .then((res) => {
        if (cancelled) return;
        if (res.authenticated && res.account) {
          if (res.token) setPortalAuthToken(res.token);
          setPortalAccount(res.account);
          setPortalCharacters(res.characters || []);
        }
      })
      .catch(() => {
        // ignore unauthenticated startup
      });
    return () => {
      cancelled = true;
    };
  }, [refreshRealmSummary]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    try {
      if (!document.fullscreenElement) {
        void document.documentElement.requestFullscreen?.();
      } else {
        void document.exitFullscreen?.();
      }
    } catch {
      // ignore unsupported fullscreen environments
    }
  }, []);

  const handlePortalAuthenticated = useCallback(
    (res: AuthSessionResponse, nextPath?: string) => {
      setPortalAuthToken(res.token);
      setPortalAccount(res.account);
      setPortalCharacters(res.characters || []);
      setAuthError(null);
      if (!userRef.current) {
        setSaveStatus('Account synced');
      }
      if (nextPath) {
        navigateTo(nextPath);
      }
    },
    [navigateTo]
  );

  // 2. Firebase Auth listener + load persistent Firestore characters & link Portal Bearer token
  useEffect(() => {
    const unsub = subscribeAuth(async (u) => {
      setUser(u);
      setAuthError(null);
      if (u) {
        setSaveStatus('Loading cloud profile...');
        let cloudChars: CharacterData[] = [];
        let hadReadError = false;
        const sameUidReload = lastLoadedAuthUidRef.current === u.uid;
        try {
          const loadRes = await loadAllUserCharactersWithStatusFromFirestore(u.uid, u.email, u.emailVerified);
          cloudChars = loadRes.characters;
          hadReadError = loadRes.hadReadError;
          if (hadReadError && cloudChars.length === 0 && sameUidReload && cloudCharactersRef.current.length > 0) {
            cloudChars = [...cloudCharactersRef.current];
          }
          const localBackups = listUnsavedCloudBackupsForUser(u.uid);
          for (const backup of localBackups) {
            const idx = cloudChars.findIndex((c) => c.id === backup.docId);
            const existing = idx >= 0 ? cloudChars[idx] : null;
            const backupIsAhead = isCandidateNewerThanLocal(backup.character, existing);
            if (backupIsAhead) {
              if (idx >= 0) {
                cloudChars[idx] = { ...backup.character, id: backup.docId, ownerUid: u.uid };
              } else {
                cloudChars.push({ ...backup.character, id: backup.docId, ownerUid: u.uid });
              }
              void saveCharacterCloudWithBackup(u.uid, backup.character, backup.docId, {
                authoritative: true,
              });
            } else if (!hadReadError) {
              clearUnsavedCloudBackup(u.uid, backup.docId);
            }
          }
          cloudChars.sort(
            (a, b) =>
              b.level - a.level ||
              b.xp - a.xp ||
              Number(b.saveSeq || 0) - Number(a.saveSeq || 0) ||
              (b.id === u.uid ? 1 : 0) - (a.id === u.uid ? 1 : 0)
          );
          for (const c of cloudChars) {
            const cSeq = Math.max(getConfirmedCloudSaveSeq(c.id), Number(c.saveSeq || 0));
            sessionConfirmedCloudSeqRef.current.set(
              c.id,
              Math.max(sessionConfirmedCloudSeqRef.current.get(c.id) ?? 0, cSeq)
            );
            lastSavedFingerprintRef.current.set(c.id, buildCloudSaveFingerprint(c));
          }
          lastLoadedAuthUidRef.current = u.uid;
          cloudCharactersRef.current = cloudChars;
          setCloudCharacters(cloudChars);
          const primary = cloudChars[0] || null;
          setSavedCharacter(primary);
          setSaveStatus(
            hadReadError && !primary
              ? 'Cloud sync retrying...'
              : primary
              ? 'Cloud profile loaded'
              : 'Ready to save'
          );
          void syncAccountProfileInFirestore(
            u,
            cloudChars.map((c) => c.id)
          ).catch(() => {});
        } catch (err) {
          console.error(err);
          const localBackups = listUnsavedCloudBackupsForUser(u.uid);
          if (localBackups.length > 0) {
            const mapped = localBackups
              .map((b) => ({ ...b.character, id: b.docId, ownerUid: u.uid }))
              .sort((a, b) => b.level - a.level || b.xp - a.xp || Number(b.saveSeq || 0) - Number(a.saveSeq || 0));
            lastLoadedAuthUidRef.current = u.uid;
            cloudCharactersRef.current = mapped;
            setCloudCharacters(mapped);
            const primaryBackup = mapped[0];
            setSavedCharacter(primaryBackup);
            if ((primaryBackup.saveSeq || 0) > 0) {
              void saveCharacterCloudWithBackup(u.uid, primaryBackup, primaryBackup.id, {
                authoritative: true,
              });
            }
            setSaveStatus('Saved locally — retrying cloud...');
          } else if (sameUidReload && cloudCharactersRef.current.length > 0) {
            // Failed read guard: preserve previously loaded characters on transient read error
            setSaveStatus('Cloud sync standby');
          } else {
            lastLoadedAuthUidRef.current = u.uid;
            cloudCharactersRef.current = [];
            setCloudCharacters([]);
            setSaveStatus('Cloud sync standby');
          }
          void syncAccountProfileInFirestore(u, []).catch(() => {});
        }
        let linkTask: Promise<void> | null = null;
        linkTask = (async () => {
          try {
            const idToken = await u.getIdToken();
            const linked = await portalApi.linkGoogleToken(idToken, cloudChars);
            setPortalAuthToken(linked.token);
            portalAccountRef.current = linked.account;
            setPortalAccount(linked.account);
            setPortalCharacters(linked.characters || []);
            pendingGoogleLinkCharsRef.current = null;
            googleLinkRetryCountRef.current = 0;
          } catch (err) {
            pendingGoogleLinkCharsRef.current = cloudChars;
            setGoogleLinkRetryNonce((n) => n + 1);
            console.warn('Portal link sync deferred:', err instanceof Error ? err.message : err);
          } finally {
            if (linkTask && googleLinkPromiseRef.current === linkTask) {
              googleLinkPromiseRef.current = null;
            }
          }
        })();
        googleLinkPromiseRef.current = linkTask;
        await linkTask;
      } else {
        clearCloudRetryTimer();
        lastLoadedAuthUidRef.current = null;
        pendingCloudSaveRef.current = null;
        pendingGoogleLinkCharsRef.current = null;
        googleLinkRetryCountRef.current = 0;
        googleLinkPromiseRef.current = null;
        sessionConfirmedCloudSeqRef.current.clear();
        lastSavedFingerprintRef.current.clear();
        cloudCharactersRef.current = [];
        setCloudCharacters([]);
        cloudRetryAttemptRef.current = 0;
        setSavedCharacter(null);
        setSaveStatus(portalAccountRef.current ? 'Account synced' : 'Guest session');
      }
      setAuthLoading(false);
    });
    return unsub;
  }, [clearCloudRetryTimer, saveCharacterCloudWithBackup]);

  // Single real-time Firestore listener for instant Premium approval / revocation unlock.
  // Never trusts client data directly: always triggers server-side cryptographic Firestore verification.
  useEffect(() => {
    const firebaseUid = user?.uid || null;
    if (!firebaseUid || !portalAccount?.id || !getPortalAuthToken()) {
      lastVerifiedFirestoreKeyRef.current = '';
      return;
    }
    let cancelled = false;
    let lastActiveState: boolean | null = premiumStatus?.active ?? null;
    const unsubscribe = subscribePremiumEntitlement(
      firebaseUid,
      (docData) => {
        if (cancelled || !docData) return;
        const eventKey = `${firebaseUid}:${docData.syncVersion}:${docData.updatedAtMs}:${docData.active ? 1 : 0}:${docData.renewalStatus}`;
        if (lastVerifiedFirestoreKeyRef.current === eventKey) return;
        lastVerifiedFirestoreKeyRef.current = eventKey;

        void getCurrentFirebaseIdToken()
          .then((idToken) => {
            if (cancelled || !idToken || !getPortalAuthToken()) return null;
            return portalApi.refreshPremiumStatus(idToken);
          })
          .then((fresh) => {
            if (cancelled || !fresh || typeof fresh.active !== 'boolean') return;
            const becameActive = fresh.active && lastActiveState !== true;
            const becameInactive = !fresh.active && lastActiveState === true;
            lastActiveState = fresh.active;
            setPremiumStatus(fresh);
            if (becameActive) {
              const note: PremiumNotificationPacket = {
                kind: 'activated',
                message: 'Premium activated live! All 5 Premium cities and the Ice Continent are unlocked.',
                createdAtMs: Date.now(),
                orderId: fresh.orderId,
                expiresAtMs: fresh.expiresAtMs,
              };
              setPremiumToast(note);
              soundEngine.playShopCoin();
              window.setTimeout(() => {
                setPremiumToast((cur) => (cur?.createdAtMs === note.createdAtMs ? null : cur));
              }, 8500);
            } else if (becameInactive) {
              const note: PremiumNotificationPacket = {
                kind: fresh.status === 'revoked' ? 'revoked' : 'expired',
                message:
                  fresh.status === 'revoked'
                    ? 'Your Premium Membership was revoked by an administrator.'
                    : 'Your Premium Membership has expired.',
                createdAtMs: Date.now(),
                orderId: fresh.orderId,
                expiresAtMs: fresh.expiresAtMs,
              };
              setPremiumToast(note);
              window.setTimeout(() => {
                setPremiumToast((cur) => (cur?.createdAtMs === note.createdAtMs ? null : cur));
              }, 8500);
            }
            setNpcDialogue((prev) =>
              prev && prev.shipDestinations
                ? {
                    ...prev,
                    shipDestinations: prev.shipDestinations.map((d) => ({
                      ...d,
                      locked: d.premiumRequired ? !fresh.active : d.locked,
                    })),
                  }
                : prev
            );
            if (fresh.active) {
              setPremiumGatePrompt(null);
              setPremiumVerifyError(null);
            }
          })
          .catch(() => {
            // Reset key so next listener event or manual Verify retries cleanly; never grant on error
            if (lastVerifiedFirestoreKeyRef.current === eventKey) {
              lastVerifiedFirestoreKeyRef.current = '';
            }
          });
      },
      (err) => {
        console.warn('Premium live listener warning:', err.message);
      }
    );
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [user?.uid, portalAccount?.id]);

  useEffect(() => {
    if (!user || portalAccount || !pendingGoogleLinkCharsRef.current) return;
    const attempt = googleLinkRetryCountRef.current;
    if (attempt >= 6) return;
    const delayMs = wsConnected ? 250 : Math.min(20000, 1500 * Math.pow(2, attempt));
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled || !pendingGoogleLinkCharsRef.current) return;
      const chars = pendingGoogleLinkCharsRef.current;
      void user
        .getIdToken()
        .then((idToken) => portalApi.linkGoogleToken(idToken, chars))
        .then((linked) => {
          if (cancelled) return;
          setPortalAuthToken(linked.token);
          portalAccountRef.current = linked.account;
          setPortalAccount(linked.account);
          setPortalCharacters(linked.characters || []);
          pendingGoogleLinkCharsRef.current = null;
          googleLinkRetryCountRef.current = 0;
        })
        .catch(() => {
          if (cancelled) return;
          googleLinkRetryCountRef.current = attempt + 1;
          setGoogleLinkRetryNonce((n) => n + 1);
        });
    }, delayMs);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [wsConnected, user, portalAccount, googleLinkRetryNonce]);

  // 3. Connect to Authoritative Node.js Multiplayer Server (Compressed WS + Automatic HTTP Wi-Fi Fallback + AOI Delta Sync)
  const connectMultiplayer = useCallback(
    (initialChar: CharacterData, playerUid: string) => {
      authoritativeCharIdRef.current = null;
      aoiPlayersMapRef.current.clear();
      aoiMonstersMapRef.current.clear();

      const syncWorldSnapshot = (
        nextPlayers: NetworkPlayer[],
        nextMonsters: NetworkMonster[],
        effects?: unknown[],
        lootBagsSnapshot?: WorldLootBag[]
      ) => {
        latestMonstersRef.current = nextMonsters;
        engineRef.current?.syncWorldState(
          nextPlayers,
          nextMonsters,
          lootBagsSnapshot
        );
        if (Array.isArray(effects) && effects.length > 0) {
          engineRef.current?.spawnCombatEffects(effects as never);
        }
        if (lootBagsSnapshot !== undefined) {
          setLootBags(lootBagsSnapshot);
        }

        // Throttle React HUD / Minimap state updates while keeping 3D engine unthrottled at server tick rate
        const nowTick = performance.now();
        const activeTargetId = targetIdRef.current;
        let targetSig = '';
        if (activeTargetId) {
          const tm = aoiMonstersMapRef.current.get(activeTargetId);
          if (tm) {
            targetSig = `${tm.id}:${tm.hp}:${tm.state}`;
          } else {
            const tp = aoiPlayersMapRef.current.get(activeTargetId);
            if (tp) targetSig = `${tp.id}:${tp.hp}`;
          }
        }
        const hudSig = `${nextPlayers.length}|${nextMonsters.length}|${playerFloorRef.current}|${targetSig}`;
        const sigChanged = hudSig !== lastReactHudSigRef.current;
        if (
          nowTick - lastReactHudEntitiesAtRef.current >= 950 ||
          (sigChanged && nowTick - lastReactHudEntitiesAtRef.current >= 180)
        ) {
          lastReactHudEntitiesAtRef.current = nowTick;
          lastReactHudSigRef.current = hudSig;
          setOnlinePlayers(nextPlayers);
          setMonsters(nextMonsters);
          const waterNear = engineRef.current?.isNearWater(6.5) || false;
          setNearWater((prev) => (prev === waterNear ? prev : waterNear));
        }

        if (nowTick - lastHudTickSyncRef.current >= 400) {
          lastHudTickSyncRef.current = nowTick;
          const me = nextPlayers.find((pl) => pl.id === playerUid);
          if (me) {
            const nextFloor = normalizeFloor(me.floor ?? playerFloorRef.current);
            if (nextFloor !== playerFloorRef.current) {
              playerFloorRef.current = nextFloor;
              setPlayerFloor(nextFloor);
              engineRef.current?.setFloor(nextFloor);
            }
            if (Array.isArray(me.conditions)) {
              const nextConds = me.conditions;
              setConditions((prev) => {
                if (
                  prev.length === nextConds.length &&
                  prev.every(
                    (c, idx) => c.id === nextConds[idx]?.id && c.expiresAt === nextConds[idx]?.expiresAt
                  )
                ) {
                  return prev;
                }
                return nextConds;
              });
            }
            const prevT = lastTransformRef.current;
            if (
              Math.hypot(me.x - prevT.x, me.z - prevT.z) > 0.6 ||
              Math.abs(me.rotY - prevT.rotY) > 0.25
            ) {
              lastTransformRef.current = { x: me.x, z: me.z, rotY: me.rotY };
              setSelfTransform({ x: me.x, z: me.z, rotY: me.rotY });
            }
            setActiveWalkPath((prev) => {
              if (prev.length === 0) return prev;
              let idx = 0;
              while (idx < prev.length && Math.hypot(prev[idx].x - me.x, prev[idx].z - me.z) <= 1.8) {
                idx++;
              }
              if (idx === 0) return prev;
              return idx >= prev.length ? [] : prev.slice(idx);
            });
          }
        }
      };

      const client = getRtClient();
      client.connect(
        {
          playerId: playerUid,
          character: initialChar,
          getAuthToken: () => getPortalAuthToken(),
          getJoinPrefs: () => ({
            chaseMode: gameplayPrefsRef.current.chaseMode,
            autoTargetNext: gameplayPrefsRef.current.autoTargetNext,
          }),
          getCurrentCharacter: () => characterRef.current,
        },
        (msg) => {
          if (msg.type === 'init') {
            const rawJoinedChar = msg.character as CharacterData;
            const confirmedCloudSeq = rawJoinedChar ? getConfirmedCloudSaveSeq(rawJoinedChar.id) : 0;
            const sessionFloorSeq = rawJoinedChar
              ? Math.max(
                  sessionConfirmedCloudSeqRef.current.get(rawJoinedChar.id) ?? 0,
                  confirmedCloudSeq,
                  Number(rawJoinedChar.saveSeq || 0)
                )
              : 0;
            const joinedChar = rawJoinedChar
              ? mergeSessionSaveSeq(rawJoinedChar, sessionFloorSeq)
              : rawJoinedChar;
            if (joinedChar && joinedChar.id === msg.playerId) {
              sessionConfirmedCloudSeqRef.current.set(joinedChar.id, sessionFloorSeq);
              authoritativeCharIdRef.current = joinedChar.id;
              characterRef.current = joinedChar;
            }
            setSelfId(msg.playerId);
            setFeedSyncAnchor({
              feedSeconds: getEffectiveFeedSeconds(joinedChar),
              atMs: Date.now(),
            });
            setCharacter(joinedChar);
            setPortalCharacters((prev) =>
              prev.map((pc) =>
                pc.id === joinedChar.id
                  ? { ...pc, level: joinedChar.level, xp: joinedChar.xp, zone: joinedChar.zone, online: true }
                  : pc
              )
            );
            if (!userRef.current && !portalAccountRef.current) {
              writeGuestSession(msg.playerId, joinedChar);
            }
            if (msg.premiumStatus && typeof msg.premiumStatus === 'object') {
              const initPrem = msg.premiumStatus as PremiumStatusSnapshot;
              setPremiumStatus(initPrem);
              if (!initPrem.active && getPortalAuthToken()) {
                void getCurrentFirebaseIdToken()
                  .then((idToken) => portalApi.refreshPremiumStatus(idToken))
                  .then((fresh) => {
                    if (fresh && typeof fresh.active === 'boolean') {
                      setPremiumStatus(fresh);
                      if (fresh.active) {
                        setPremiumGatePrompt(null);
                        setPremiumVerifyError(null);
                        setNpcDialogue((prev) =>
                          prev && prev.shipDestinations
                            ? {
                                ...prev,
                                shipDestinations: prev.shipDestinations.map((d) => ({
                                  ...d,
                                  locked: d.premiumRequired ? false : d.locked,
                                })),
                              }
                            : prev
                        );
                      }
                    }
                  })
                  .catch(() => {
                    // keep server init snapshot when offline/transient network error
                  });
              }
            }
            if (msg.premiumNotification && typeof msg.premiumNotification === 'object') {
              const note = msg.premiumNotification as PremiumNotificationPacket;
              setPremiumToast(note);
              window.setTimeout(() => {
                setPremiumToast((cur) => (cur?.createdAtMs === note.createdAtMs ? null : cur));
              }, 8500);
            }
            setSelfTransform({ x: joinedChar.posX, z: joinedChar.posZ, rotY: 0 });
            const initPlayers = (msg.players || []) as NetworkPlayer[];
            const initMonsters = (msg.monsters || []) as NetworkMonster[];
            aoiPlayersMapRef.current.clear();
            for (const p of initPlayers) aoiPlayersMapRef.current.set(p.id, p);
            aoiMonstersMapRef.current.clear();
            for (const m of initMonsters) aoiMonstersMapRef.current.set(m.id, m);
            lastReactHudEntitiesAtRef.current = performance.now();
            setOnlinePlayers(initPlayers);
            latestMonstersRef.current = initMonsters;
            setMonsters(initMonsters);
            setLootBags(msg.lootBags || []);
            if (msg.chaseMode === 'follow' || msg.chaseMode === 'stand') setChaseMode(msg.chaseMode);
            if (typeof msg.autoTargetNext === 'boolean') setAutoTargetNext(msg.autoTargetNext);
            if (typeof msg.pvpEnabled === 'boolean') setPvpEnabled(msg.pvpEnabled);
            if (msg.skull) setSkull(msg.skull as SkullTier);
            if (typeof msg.skullUntil === 'number') setSkullUntil(msg.skullUntil);
            if (msg.pvpFrags && typeof msg.pvpFrags.last24h === 'number') {
              setPvpFrags({
                last24h: msg.pvpFrags.last24h,
                last7d: typeof msg.pvpFrags.last7d === 'number' ? msg.pvpFrags.last7d : 0,
              });
            }
            if (typeof msg.combatLockUntil === 'number') setCombatLockUntil(msg.combatLockUntil);
            if (typeof msg.respawnProtectedUntil === 'number') {
              setRespawnProtectedUntil(msg.respawnProtectedUntil);
            }
            if (Array.isArray(msg.conditions)) setConditions(msg.conditions);
            if (typeof msg.serverTime === 'number' && Number.isFinite(msg.serverTime)) {
              const nextOffset = msg.serverTime - Date.now();
              serverClockOffsetRef.current = nextOffset;
              setServerClockOffsetMs(nextOffset);
              engineRef.current?.setServerClockOffsetMs(nextOffset);
            }
            if (typeof msg.dayNightCycleSeconds === 'number' && Number.isFinite(msg.dayNightCycleSeconds)) {
              const nextCycle = clampDayNightCycleSeconds(msg.dayNightCycleSeconds);
              setDayNightCycleSec(nextCycle);
              engineRef.current?.setDayNightCycleSeconds(nextCycle);
            }
            if (msg.cooldowns) {
              setSpellCooldowns(msg.cooldowns.spells || {});
              setGroupCooldowns(msg.cooldowns.groups || {});
            }
            if (Array.isArray(msg.openSecretPassages)) {
              engineRef.current?.syncSecretPassages(msg.openSecretPassages as string[]);
            }
            if (msg.dailyReward) {
              const reward = msg.dailyReward as DailyLoginRewardPacket;
              setDailyRewardBanner(reward);
              soundEngine.playShopCoin();
            }
            const serverSeq = typeof rawJoinedChar?.saveSeq === 'number' ? rawJoinedChar.saveSeq : 0;
            if (joinedChar && (joinedChar.saveSeq ?? 0) > serverSeq) {
              client.send({ type: 'ack_cloud_save_seq', saveSeq: joinedChar.saveSeq });
            }
            if (
              userRef.current &&
              isCloudSyncableCharacterId(
                joinedChar.id,
                userRef.current.uid,
                userRef.current.email,
                userRef.current.emailVerified
              ) &&
              (msg.dailyReward || serverSeq > getConfirmedCloudSaveSeq(joinedChar.id))
            ) {
              void saveCharacterCloudWithBackup(userRef.current.uid, joinedChar, joinedChar.id, {
                authoritative: true,
              });
            }
            const joinedFloor = normalizeFloor(joinedChar.floor ?? msg.floor ?? 0);
            playerFloorRef.current = joinedFloor;
            setPlayerFloor(joinedFloor);
            engineRef.current?.setSelfIdentity(
              msg.playerId,
              joinedChar.vocation,
              joinedChar.posX,
              joinedChar.posZ,
              joinedFloor
            );
            engineRef.current?.syncWorldState(initPlayers, initMonsters, msg.lootBags || []);
            engineRef.current?.syncOpenedChests(joinedChar.quests);
            const savedTracked = readTrackedQuest(msg.playerId);
            if (savedTracked) {
              setTrackedQuestId(savedTracked);
            } else {
              const firstInProgress = QUESTS.find(
                (q) => normalizeQuestProgress(q, joinedChar.quests[q.id]).status === 'in_progress'
              );
              if (firstInProgress) {
                setTrackedQuestId(firstInProgress.id);
              }
            }
          } else if (msg.type === 'world_delta') {
            if (typeof msg.t === 'number' && Number.isFinite(msg.t)) {
              const nextOffset = msg.t - Date.now();
              if (Math.abs(nextOffset - serverClockOffsetRef.current) > 250) {
                serverClockOffsetRef.current = nextOffset;
                setServerClockOffsetMs(nextOffset);
                engineRef.current?.setServerClockOffsetMs(nextOffset);
              }
            }
            const merged = applyWorldDeltaPacket(
              aoiPlayersMapRef.current,
              aoiMonstersMapRef.current,
              msg as WorldDeltaPacket
            );
            syncWorldSnapshot(merged.players, merged.monsters, msg.e, msg.lb);
          } else if (msg.type === 'world_tick') {
            const nextPlayers = (msg.players || []) as NetworkPlayer[];
            const nextMonsters = (msg.monsters || []) as NetworkMonster[];
            aoiPlayersMapRef.current.clear();
            for (const p of nextPlayers) aoiPlayersMapRef.current.set(p.id, p);
            aoiMonstersMapRef.current.clear();
            for (const m of nextMonsters) aoiMonstersMapRef.current.set(m.id, m);
            syncWorldSnapshot(nextPlayers, nextMonsters, msg.effects);
      } else if (msg.type === 'move_ack') {
        engineRef.current?.applyMoveAck(
          typeof msg.seq === 'number' ? msg.seq : 0,
          Number(msg.x),
          Number(msg.z),
          Number(msg.rotY),
          Boolean(msg.corrected)
        );
      } else if (msg.type === 'path_preview') {
        const nextPath = Array.isArray(msg.path) ? (msg.path as { x: number; z: number }[]) : [];
        const reqSeq = typeof msg.reqSeq === 'number' ? msg.reqSeq : undefined;
        setActiveWalkPath(nextPath);
        engineRef.current?.setServerClickPath(
          nextPath,
          typeof msg.rejected === 'string' ? msg.rejected : undefined,
          reqSeq
        );
      } else if (msg.type === 'self_sync') {
        const prevChar = characterRef.current;
        const prevQuests = prevChar.quests;
        const rawUpdated = msg.character as CharacterData;
        const sessionSeq = Math.max(
          sessionConfirmedCloudSeqRef.current.get(rawUpdated.id) ?? 0,
          getConfirmedCloudSaveSeq(rawUpdated.id)
        );
        const updated = mergeSessionSaveSeq(rawUpdated, sessionSeq);
        const sameCharacter = prevChar.id === updated.id;
        if (sameCharacter && updated.hp < prevChar.hp && prevChar.hp > 0 && updated.hp >= 0) {
          setDamageFlashActive(true);
          if (damageFlashTimerRef.current !== null) window.clearTimeout(damageFlashTimerRef.current);
          damageFlashTimerRef.current = window.setTimeout(() => {
            setDamageFlashActive(false);
            damageFlashTimerRef.current = null;
          }, 300);
        }
        if (sameCharacter && updated.level > prevChar.level) {
          engineRef.current?.triggerLevelUpVisual();
          setLevelUpFlashActive(true);
          if (levelUpFlashTimerRef.current !== null) window.clearTimeout(levelUpFlashTimerRef.current);
          levelUpFlashTimerRef.current = window.setTimeout(() => {
            setLevelUpFlashActive(false);
            levelUpFlashTimerRef.current = null;
          }, 620);
        }
        for (const qDef of QUESTS) {
          const prevP = prevQuests[qDef.id];
          const nextP = updated.quests[qDef.id];
          if (nextP) {
            if (nextP.status === 'completed' && prevP?.status !== 'completed') {
              soundEngine.playQuest('complete');
              setQuestCompleteBanner({ title: qDef.title, key: Date.now() });
              if (questBannerTimerRef.current !== null) window.clearTimeout(questBannerTimerRef.current);
              questBannerTimerRef.current = window.setTimeout(() => {
                setQuestCompleteBanner(null);
                questBannerTimerRef.current = null;
              }, 2800);
              break;
            } else if (
              prevP &&
              ((nextP.stepIndex ?? 0) > (prevP.stepIndex ?? 0) ||
                (nextP.status === 'in_progress' &&
                  (nextP.stepProgress ?? 0) > (prevP.stepProgress ?? 0)))
            ) {
              soundEngine.playQuest('step');
              break;
            }
          }
        }
        setFeedSyncAnchor({
          feedSeconds: getEffectiveFeedSeconds(updated),
          atMs: Date.now(),
        });
        if (updated.id === authoritativeCharIdRef.current) {
          characterRef.current = updated;
        }
        setCharacter(updated);
        engineRef.current?.syncSelfEquipment(updated);
        engineRef.current?.syncOpenedChests(updated.quests);
        setPortalCharacters((prev) =>
          prev.map((pc) =>
            pc.id === updated.id
              ? { ...pc, level: updated.level, xp: updated.xp, zone: updated.zone }
              : pc
          )
        );
        if (!userRef.current && !portalAccountRef.current) {
          writeGuestSession(playerUid, updated);
        }
        if (typeof msg.pvpEnabled === 'boolean') setPvpEnabled(msg.pvpEnabled);
        if (msg.skull) setSkull(msg.skull as SkullTier);
        if (typeof msg.skullUntil === 'number') setSkullUntil(msg.skullUntil);
        if (msg.pvpFrags && typeof msg.pvpFrags.last24h === 'number') {
          setPvpFrags({
            last24h: msg.pvpFrags.last24h,
            last7d: typeof msg.pvpFrags.last7d === 'number' ? msg.pvpFrags.last7d : 0,
          });
        }
        if (typeof msg.combatLockUntil === 'number') setCombatLockUntil(msg.combatLockUntil);
        if (typeof msg.respawnProtectedUntil === 'number') {
          setRespawnProtectedUntil(msg.respawnProtectedUntil);
        }
        if (typeof msg.autoAttack === 'boolean') setAutoAttack(msg.autoAttack);
        if (msg.chaseMode === 'follow' || msg.chaseMode === 'stand') {
          setChaseMode(msg.chaseMode);
          writeGameplayPrefs({ ...gameplayPrefsRef.current, chaseMode: msg.chaseMode });
        }
        if (typeof msg.autoTargetNext === 'boolean') {
          setAutoTargetNext(msg.autoTargetNext);
          writeGameplayPrefs({ ...gameplayPrefsRef.current, autoTargetNext: msg.autoTargetNext });
        }
        if (Array.isArray(msg.conditions)) setConditions(msg.conditions);
        if (typeof msg.serverTime === 'number' && Number.isFinite(msg.serverTime)) {
          const nextOffset = msg.serverTime - Date.now();
          if (Math.abs(nextOffset - serverClockOffsetRef.current) > 150) {
            serverClockOffsetRef.current = nextOffset;
            setServerClockOffsetMs(nextOffset);
            engineRef.current?.setServerClockOffsetMs(nextOffset);
          }
        }
        if (msg.cooldowns) {
          setSpellCooldowns(msg.cooldowns.spells || {});
          setGroupCooldowns(msg.cooldowns.groups || {});
        }
        if ('targetId' in msg) {
          setTargetId(msg.targetId);
          setTargetKind(msg.targetKind);
          engineRef.current?.setTargetId(msg.targetId);
        }
        const syncedFloor = normalizeFloor(msg.floor ?? updated.floor ?? playerFloorRef.current);
        if (syncedFloor !== playerFloorRef.current) {
          playerFloorRef.current = syncedFloor;
          setPlayerFloor(syncedFloor);
          engineRef.current?.setFloor(syncedFloor);
        }
      } else if (msg.type === 'floor_changed') {
        const nextFloor = normalizeFloor(msg.floor ?? 0);
        const nextX = typeof msg.x === 'number' ? msg.x : characterRef.current.posX;
        const nextZ = typeof msg.z === 'number' ? msg.z : characterRef.current.posZ;
        playerFloorRef.current = nextFloor;
        setPlayerFloor(nextFloor);
        lastTransformRef.current = { x: nextX, z: nextZ, rotY: lastTransformRef.current.rotY };
        setSelfTransform({ x: nextX, z: nextZ, rotY: lastTransformRef.current.rotY });
        setActiveWalkPath([]);
        engineRef.current?.setSelfIdentity(playerUid, characterRef.current.vocation, nextX, nextZ, nextFloor);
        soundEngine.playLootPickup();
        const labelText = typeof msg.label === 'string' && msg.label.trim() ? msg.label : (nextFloor === 0 ? 'Surface' : `Floor ${nextFloor}`);
        setFloorTransitionLabel(labelText);
        if (floorFadeTimerRef.current !== null) window.clearTimeout(floorFadeTimerRef.current);
        floorFadeTimerRef.current = window.setTimeout(() => {
          setFloorTransitionLabel(null);
          floorFadeTimerRef.current = null;
        }, 320);
      } else if (msg.type === 'ship_traveled') {
        const nextFloor = normalizeFloor(msg.floor ?? 0);
        const nextX = typeof msg.x === 'number' ? msg.x : characterRef.current.posX;
        const nextZ = typeof msg.z === 'number' ? msg.z : characterRef.current.posZ;
        playerFloorRef.current = nextFloor;
        setPlayerFloor(nextFloor);
        lastTransformRef.current = { x: nextX, z: nextZ, rotY: lastTransformRef.current.rotY };
        setSelfTransform({ x: nextX, z: nextZ, rotY: lastTransformRef.current.rotY });
        setActiveWalkPath([]);
        setNpcDialogue(null);
        engineRef.current?.setSelfIdentity(playerUid, characterRef.current.vocation, nextX, nextZ, nextFloor);
        soundEngine.playShopCoin();
      } else if (msg.type === 'loot_spawn' && msg.bag) {
        const bag = msg.bag as WorldLootBag;
        setLootBags((prev) => (prev.some((b) => b.id === bag.id) ? prev : [...prev, bag]));
        engineRef.current?.addLootBag(bag);
        soundEngine.playLootDrop(bag.x, bag.z, Boolean(bag.hasRare));
      } else if (msg.type === 'loot_update' && msg.bag) {
        const bag = msg.bag as WorldLootBag;
        setLootBags((prev) => prev.map((b) => (b.id === bag.id ? bag : b)));
        engineRef.current?.updateLootBag(bag);
        setCorpseBag((prev) => (prev && prev.id === bag.id ? bag : prev));
      } else if (msg.type === 'loot_remove' && msg.bagId) {
        setLootBags((prev) => prev.filter((b) => b.id !== msg.bagId));
        engineRef.current?.removeLootBag(msg.bagId);
        setCorpseBag((prev) => (prev && prev.id === msg.bagId ? null : prev));
      } else if (msg.type === 'corpse_contents') {
        const bag = (msg.bag || null) as WorldLootBag | null;
        setCorpseBag(bag);
        if (bag) soundEngine.playLootPickup();
      } else if (msg.type === 'npc_dialogue' && msg.dialogue) {
        setNpcDialogue(msg.dialogue as NpcDialoguePacket);
      } else if (msg.type === 'premium_gate_blocked') {
        const promptMsg = String(
          msg.message ||
            'The Ice Continent requires an active 30-Day Premium Account. Upgrade to set sail for Frozen Harbor!'
        );
        setPremiumGatePrompt(promptMsg);
        setChatMessages((prev) => [
          ...prev.slice(-49),
          {
            id: `prem_${Date.now()}`,
            channel: 'local',
            sender: 'Premium Gate',
            text: promptMsg,
            timestamp: Date.now(),
          },
        ]);
      } else if (msg.type === 'premium_status_update' && msg.premium) {
        const nextSnap = msg.premium as PremiumStatusSnapshot;
        setPremiumStatus(nextSnap);
        setNpcDialogue((prev) =>
          prev && prev.shipDestinations
            ? {
                ...prev,
                shipDestinations: prev.shipDestinations.map((d) => ({
                  ...d,
                  locked: d.premiumRequired ? !nextSnap.active : d.locked,
                })),
              }
            : prev
        );
        if (nextSnap.active) {
          setPremiumGatePrompt(null);
          setPremiumVerifyError(null);
        }
        if (msg.notification && typeof msg.notification === 'object') {
          const note = msg.notification as PremiumNotificationPacket;
          setPremiumToast(note);
          if (note.kind === 'activated' || note.kind === 'extended') {
            soundEngine.playShopCoin();
          }
          window.setTimeout(() => {
            setPremiumToast((cur) => (cur?.createdAtMs === note.createdAtMs ? null : cur));
          }, 8500);
        }
      } else if (msg.type === 'secret_passage_state' && Array.isArray(msg.openSecretPassages)) {
        engineRef.current?.syncSecretPassages(msg.openSecretPassages as string[]);
      } else if (msg.type === 'player_death' && msg.summary) {
        setDeathSummary(msg.summary as DeathSummary);
        setTargetId(null);
        setTargetKind(null);
        setAutoAttack(false);
        setCorpseBag(null);
        engineRef.current?.setTargetId(null);
      } else if (msg.type === 'kill_feed' && msg.entry) {
        const entry = msg.entry as {
          id?: string;
          attackerName?: string;
          victimName?: string;
          zone?: string;
          justified?: boolean;
          timestamp?: number;
        };
        const attackerName = String(entry.attackerName || 'Adventurer');
        const victimName = String(entry.victimName || 'Adventurer');
        const zone = String(entry.zone || 'eldoria');
        setKillFeedBanner({
          id: String(entry.id || Date.now()),
          attackerName,
          victimName,
          zone,
          justified: Boolean(entry.justified),
        });
        setChatMessages((prev) => [
          ...prev.slice(-49),
          {
            id: `kf_${entry.id || Date.now()}`,
            channel: 'local',
            sender: 'PvP Kill Feed',
            text: `${attackerName} defeated ${victimName} (${zone}${entry.justified ? ' · Justified' : ' · Unjustified'})`,
            timestamp: typeof entry.timestamp === 'number' ? entry.timestamp : Date.now(),
          },
        ]);
      } else if (msg.type === 'chat' && msg.message) {
        const cm = msg.message as ChatMessage;
        setChatMessages((prev) => [...prev.slice(-49), cm]);
        if (cm.senderId) {
          engineRef.current?.emitSpeechBubble(cm.senderId, cm.text, Boolean(cm.isSpellWords));
        }
      } else if (msg.type === 'party_update') {
        setParty(msg.party || null);
      } else if (msg.type === 'party_invite_received') {
        setPartyInvite({
          partyId: msg.partyId,
          fromId: msg.fromId,
          fromName: msg.fromName,
        });
      } else if (msg.type === 'trade_update') {
        setTrade(msg.trade || null);
        if (msg.trade) openDrawerWindow('social');
      } else if (msg.type === 'save_ack') {
        if (msg.character) {
          const rawAck = msg.character as CharacterData;
          const sessionSeq = Math.max(
            sessionConfirmedCloudSeqRef.current.get(rawAck.id) ?? 0,
            getConfirmedCloudSaveSeq(rawAck.id)
          );
          const ackChar = mergeSessionSaveSeq(rawAck, sessionSeq);
          if (ackChar.id === authoritativeCharIdRef.current) {
            characterRef.current = ackChar;
          }
          setCharacter(ackChar);
          setPortalCharacters((prev) =>
            prev.map((pc) =>
              pc.id === ackChar.id
                ? { ...pc, level: ackChar.level, xp: ackChar.xp, zone: ackChar.zone }
                : pc
            )
          );
          if (!userRef.current && !portalAccountRef.current) {
            writeGuestSession(ackChar.id, ackChar);
          }
        }
        if (pendingSaveAckResolversRef.current.length > 0) {
          const resolvers = pendingSaveAckResolversRef.current.splice(0);
          for (const resolveAck of resolvers) resolveAck();
        }
        if (msg.ok === false) {
          setSaveStatus(
            typeof msg.error === 'string' && msg.error.trim()
              ? `Save error: ${msg.error}`
              : 'Save retry needed'
          );
        } else {
          const savedAtTs = typeof msg.savedAt === 'number' ? msg.savedAt : Date.now();
          setSaveStatus(
            `Saved ${new Date(savedAtTs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
          );
        }
      } else if (msg.type === 'logout_approved') {
        const aid = typeof msg.actionId === 'string' ? msg.actionId : '';
        const resolver = pendingLogoutRef.current.get(aid);
        if (resolver) {
          pendingLogoutRef.current.delete(aid);
          resolver(true);
        }
      } else if (msg.type === 'logout_denied') {
        const aid = typeof msg.actionId === 'string' ? msg.actionId : '';
        const reason =
          typeof msg.reason === 'string' ? msg.reason : 'Cannot log out while in combat!';
        setLogoutBlockedMsg(reason);
        const resolver = pendingLogoutRef.current.get(aid);
        if (resolver) {
          pendingLogoutRef.current.delete(aid);
          resolver(false);
        }
          } else if (msg.type === 'kicked') {
            authoritativeCharIdRef.current = null;
            if (pendingSaveAckResolversRef.current.length > 0) {
              const resolvers = pendingSaveAckResolversRef.current.splice(0);
              for (const resolveAck of resolvers) resolveAck();
            }
            setAuthError(typeof msg.reason === 'string' ? msg.reason : 'Disconnected from realm.');
            client.disconnect();
            setWsConnected(false);
            setEnteredWorld(false);
          }
        },
        (connected) => {
          setWsConnected(connected);
          if (!connected) {
            authoritativeCharIdRef.current = null;
            if (pendingSaveAckResolversRef.current.length > 0) {
              const resolvers = pendingSaveAckResolversRef.current.splice(0);
              for (const resolveAck of resolvers) resolveAck();
            }
          }
        }
      );
    },
    [getRtClient, saveCharacterCloudWithBackup]
  );

  // Clean up realtime transport & cloud retry timer on unmount
  useEffect(() => {
    return () => {
      clearCloudRetryTimer();
      rtClientRef.current?.disconnect();
    };
  }, [clearCloudRetryTimer]);

  // 4. Periodic Cloud Firestore auto-save every 20s & universal explicit Save Progress
  const persistToCloud = useCallback(async () => {
    const activeUser = userRef.current;
    const cid = selfIdRef.current;
    if (!activeUser || !enteredWorldRef.current || !cid) return;
    if (authoritativeCharIdRef.current !== cid || characterRef.current.id !== cid) return;
    if (!isCloudSyncableCharacterId(cid, activeUser.uid, activeUser.email, activeUser.emailVerified)) return;
    const currentFp = buildCloudSaveFingerprint(characterRef.current);
    const knownSeq = Math.max(
      sessionConfirmedCloudSeqRef.current.get(cid) ?? 0,
      getConfirmedCloudSaveSeq(cid)
    );
    if (
      lastSavedFingerprintRef.current.get(cid) === currentFp &&
      knownSeq > 0 &&
      pendingCloudSaveRef.current === null
    ) {
      return;
    }
    setSaveStatus('Saving...');
    await saveCharacterCloudWithBackup(activeUser.uid, characterRef.current, cid, {
      authoritative: true,
    });
  }, [saveCharacterCloudWithBackup]);

  const handleSaveProgressNow = useCallback(async () => {
    const cid = selfIdRef.current || characterRef.current.id;
    const isAuthoritative = Boolean(
      cid && authoritativeCharIdRef.current === cid && characterRef.current.id === cid
    );
    setSaveStatus('Saving...');
    if (getRtClient().isConnected()) {
      await new Promise<void>((resolve) => {
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          resolve();
        };
        const timer = window.setTimeout(done, 1200);
        pendingSaveAckResolversRef.current.push(done);
        if (!getRtClient().send({ type: 'save_progress' })) {
          const idx = pendingSaveAckResolversRef.current.indexOf(done);
          if (idx >= 0) pendingSaveAckResolversRef.current.splice(idx, 1);
          done();
        }
      });
    }
    let savedRemote = false;
    let cloudOk = true;
    try {
      if (portalAccountRef.current && getPortalAuthToken() && cid && !cid.startsWith('guest_')) {
        const res = await portalApi.saveCharacterProgress(cid);
        if (res.character) {
          const mergedPortal = mergeSessionSaveSeq(
            res.character,
            Math.max(
              sessionConfirmedCloudSeqRef.current.get(res.character.id) ?? 0,
              getConfirmedCloudSaveSeq(res.character.id)
            )
          );
          setCharacter(mergedPortal);
          characterRef.current = mergedPortal;
          authoritativeCharIdRef.current = mergedPortal.id;
          setPortalCharacters((prev) =>
            prev.map((pc) =>
              pc.id === mergedPortal.id
                ? {
                    ...pc,
                    level: mergedPortal.level,
                    xp: mergedPortal.xp,
                    zone: mergedPortal.zone,
                  }
                : pc
            )
          );
        }
        savedRemote = true;
      }
      const activeUser = userRef.current;
      const canCloudSync = Boolean(
        activeUser &&
          cid &&
          isCloudSyncableCharacterId(cid, activeUser.uid, activeUser.email, activeUser.emailVerified) &&
          authoritativeCharIdRef.current === cid &&
          characterRef.current.id === cid
      );
      if (canCloudSync && activeUser) {
        cloudOk = await saveCharacterCloudWithBackup(activeUser.uid, characterRef.current, cid, {
          authoritative: true,
        });
        savedRemote = cloudOk;
      } else if (activeUser && !isAuthoritative) {
        setSaveStatus('Syncing with server...');
        return;
      }
      if (!savedRemote && cid && !activeUser && isAuthoritative) {
        writeGuestSession(cid, characterRef.current);
      }
      if (cloudOk) {
        setSaveStatus(`Saved ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
      }
    } catch (err) {
      console.error('Manual save error:', err);
      const activeUser = userRef.current;
      if (
        activeUser &&
        cid &&
        isCloudSyncableCharacterId(cid, activeUser.uid, activeUser.email, activeUser.emailVerified) &&
        authoritativeCharIdRef.current === cid &&
        characterRef.current.id === cid
      ) {
        writeUnsavedCloudBackup(activeUser.uid, cid, characterRef.current);
        setSaveStatus('Saved locally — retrying cloud...');
      } else {
        setSaveStatus('Save retry needed');
      }
    }
  }, [getRtClient, saveCharacterCloudWithBackup]);

  const requestLogoutPermission = useCallback(async (): Promise<boolean> => {
    const client = getRtClient();
    if (!enteredWorldRef.current || !client.isConnected()) {
      return true;
    }
    const actionId = `lo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    return await new Promise<boolean>((resolve) => {
      const timeout = window.setTimeout(() => {
        pendingLogoutRef.current.delete(actionId);
        resolve(true);
      }, 2000);
      pendingLogoutRef.current.set(actionId, (approved) => {
        window.clearTimeout(timeout);
        resolve(approved);
      });
      if (!client.send({ type: 'request_logout', actionId })) {
        window.clearTimeout(timeout);
        pendingLogoutRef.current.delete(actionId);
        resolve(true);
      }
    });
  }, [getRtClient]);

  const handlePortalLogout = useCallback(async () => {
    if (enteredWorldRef.current) {
      const allowed = await requestLogoutPermission();
      if (!allowed) return;
      await handleSaveProgressNow();
      getRtClient().disconnect();
      authoritativeCharIdRef.current = null;
      setWsConnected(false);
      setEnteredWorld(false);
    }
    try {
      await portalApi.logout();
    } catch {
      // ignore
    }
    setPortalAuthToken(null);
    setPortalAccount(null);
    setPortalCharacters([]);
    if (userRef.current) {
      await signOutUser();
    }
    navigateTo('/');
  }, [getRtClient, handleSaveProgressNow, navigateTo, requestLogoutPermission]);

  useEffect(() => {
    if (!user || !enteredWorld) return;
    const id = window.setInterval(() => {
      void persistToCloud();
    }, 20_000);
    return () => window.clearInterval(id);
  }, [user, enteredWorld, persistToCloud]);

  // Immediate debounced Firestore save whenever quest, level, wealth, or gear state changes (only after WS init)
  const questsFingerprint = useMemo(() => JSON.stringify(character.quests), [character.quests]);
  const equipmentFingerprint = useMemo(() => JSON.stringify(character.equipment), [character.equipment]);
  useEffect(() => {
    if (!user || !enteredWorld) return;
    if (!authoritativeCharIdRef.current || authoritativeCharIdRef.current !== character.id) return;
    const t = window.setTimeout(() => {
      void persistToCloud();
    }, 650);
    return () => window.clearTimeout(t);
  }, [
    questsFingerprint,
    equipmentFingerprint,
    character.level,
    character.gold,
    character.bankGold,
    user,
    enteredWorld,
    character.id,
    persistToCloud,
  ]);

  // Flush character progress to authoritative server on tab close / pagehide / background
  useEffect(() => {
    if (!enteredWorld) return;
    const flushOnHide = () => {
      const cid = selfIdRef.current || characterRef.current.id;
      const isAuthoritative = Boolean(
        cid && authoritativeCharIdRef.current === cid && characterRef.current.id === cid
      );
      if (getRtClient().isConnected()) {
        getRtClient().send({ type: 'save_progress' });
      }
      if (portalAccountRef.current && getPortalAuthToken() && cid && !cid.startsWith('guest_')) {
        const token = getPortalAuthToken();
        const headers: Record<string, string> = {
          'X-Requested-With': 'EternalRealmsPortal',
        };
        if (token) headers.Authorization = `Bearer ${token}`;
        try {
          void fetch(`/api/account/characters/${encodeURIComponent(cid)}/save`, {
            method: 'POST',
            keepalive: true,
            credentials: 'include',
            headers,
          });
        } catch {
          // ignore unload fetch errors
        }
      } else if (!userRef.current && cid && isAuthoritative) {
        writeGuestSession(cid, characterRef.current);
      }
      if (
        isAuthoritative &&
        userRef.current &&
        cid &&
        isCloudSyncableCharacterId(cid, userRef.current.uid, userRef.current.email, userRef.current.emailVerified)
      ) {
        writeUnsavedCloudBackup(userRef.current.uid, cid, characterRef.current);
        void saveCharacterCloudWithBackup(userRef.current.uid, characterRef.current, cid, {
          authoritative: true,
        });
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushOnHide();
    };
    window.addEventListener('pagehide', flushOnHide);
    window.addEventListener('beforeunload', flushOnHide);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flushOnHide);
      window.removeEventListener('beforeunload', flushOnHide);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [enteredWorld, saveCharacterCloudWithBackup]);

  // Auto-resume saved guest session only when user directly visits /play
  useEffect(() => {
    if (authLoading || user || portalAccount || enteredWorld || guestResumedRef.current) return;
    if (routePath !== '/play') return;
    const saved = readGuestSession();
    if (!saved) return;
    guestResumedRef.current = true;
    setCharacter(saved.character);
    setSelfTransform({ x: saved.character.posX, z: saved.character.posZ, rotY: 0 });
    setActiveWalkPath([]);
    setSelfId(saved.playerId);
    setTrackedQuestId(readTrackedQuest(saved.playerId));
    setEnteredWorld(true);
    connectMultiplayer(saved.character, saved.playerId);
  }, [authLoading, user, portalAccount, routePath, enteredWorld, connectMultiplayer]);

  useEffect(() => {
    if (!enteredWorld) {
      setGuestCharacters(readGuestSessionsList());
    }
  }, [enteredWorld]);

  const handleSelectGuestCharacter = useCallback(
    (charId: string) => {
      const list = readGuestSessionsList();
      const chosen = list.find((c) => c.id === charId);
      if (!chosen) return;
      setAuthError(null);
      authoritativeCharIdRef.current = null;
      writeGuestSession(chosen.id, chosen);
      setCharacter(chosen);
      setSelfTransform({ x: chosen.posX, z: chosen.posZ, rotY: 0 });
      setActiveWalkPath([]);
      setSelfId(chosen.id);
      selfIdRef.current = chosen.id;
      setTrackedQuestId(readTrackedQuest(chosen.id));
      navigateTo('/play');
      setEnteredWorld(true);
      connectMultiplayer(chosen, chosen.id);
    },
    [navigateTo, connectMultiplayer]
  );

  const ensureGooglePortalLinked = useCallback(
    async (seedChars?: CharacterData[]): Promise<{ ok: boolean; error?: string }> => {
      const activeUser = userRef.current;
      if (!activeUser) return { ok: true };
      if (googleLinkPromiseRef.current) {
        await googleLinkPromiseRef.current.catch(() => null);
      }
      if (!portalAccountRef.current || !getPortalAuthToken()) {
        try {
          const idToken = await activeUser.getIdToken(true);
          const linked = await portalApi.linkGoogleToken(
            idToken,
            seedChars ?? cloudCharactersRef.current
          );
          setPortalAuthToken(linked.token);
          setPortalAccount(linked.account);
          setPortalCharacters(linked.characters || []);
          portalAccountRef.current = linked.account;
          return { ok: true };
        } catch (err) {
          return {
            ok: false,
            error:
              err instanceof Error
                ? err.message
                : 'Unable to link your Google account with the game server. Please retry.',
          };
        }
      }
      return { ok: true };
    },
    []
  );

  // Enter World handler
  const handleEnterWorld = useCallback(async (
    name: string,
    vocation: VocationId,
    useSaved: boolean,
    appearance?: CharacterAppearance
  ) => {
    setAuthError(null);
    authoritativeCharIdRef.current = null;
    const activeUser = userRef.current;
    if (activeUser && (!portalAccountRef.current || !getPortalAuthToken())) {
      const linkRes = await ensureGooglePortalLinked();
      if (!linkRes.ok || !portalAccountRef.current || !getPortalAuthToken()) {
        setAuthError(
          linkRes.error ||
            'Your permanent Google account could not be verified with the server. Please retry before entering Eldoria.'
        );
        return;
      }
    }
    const activePortal = portalAccountRef.current;

    if (useSaved && savedCharacter) {
      if (activeUser && !activePortal) {
        setAuthError('Please wait for your Google account to finish linking before entering Eldoria.');
        return;
      }
      const uid = savedCharacter.id || activeUser?.uid || `guest_${Math.random().toString(36).slice(2, 10)}`;
      const chosenChar: CharacterData = {
        ...savedCharacter,
        id: uid,
        ownerUid: activePortal?.id || activeUser?.uid || uid,
        appearance: sanitizeAppearance(appearance ?? savedCharacter.appearance, savedCharacter.vocation),
      };
      if (activePortal && getPortalAuthToken()) {
        try {
          await portalApi.syncCloudCharacters([chosenChar]);
        } catch (err) {
          setAuthError(
            `Could not synchronize character "${chosenChar.name}" with the server: ${
              err instanceof Error ? err.message : 'network error'
            }. Please retry.`
          );
          return;
        }
      }
      setCharacter(chosenChar);
      setSelfTransform({ x: chosenChar.posX, z: chosenChar.posZ, rotY: 0 });
      setActiveWalkPath([]);
      setSelfId(uid);
      selfIdRef.current = uid;
      setTrackedQuestId(readTrackedQuest(uid));
      navigateTo('/play');
      setEnteredWorld(true);
      connectMultiplayer(chosenChar, uid);
      return;
    }

    if (activePortal) {
      try {
        const cleanApp = sanitizeAppearance(appearance, vocation);
        const created = await portalApi.createCharacter({
          name: name.trim() || 'Adventurer',
          vocation,
          appearance: cleanApp,
        });
        setPortalCharacters(created.characters || []);
        const newChar = created.character;
        if (
          activeUser &&
          isCloudSyncableCharacterId(newChar.id, activeUser.uid, activeUser.email, activeUser.emailVerified)
        ) {
          setSaveStatus('Confirming cloud save...');
          const cloudOk = await saveCharacterCloudWithBackup(activeUser.uid, newChar, newChar.id, {
            allowNew: true,
          });
          if (cloudOk) {
            const confirmedSeq = Math.max(
              sessionConfirmedCloudSeqRef.current.get(newChar.id) ?? 0,
              getConfirmedCloudSaveSeq(newChar.id)
            );
            const syncedNewChar = mergeSessionSaveSeq(newChar, confirmedSeq);
            setCloudCharacters((prev) => [syncedNewChar, ...prev.filter((c) => c.id !== newChar.id)]);
            if (!savedCharacter) setSavedCharacter(syncedNewChar);
          } else {
            setSaveStatus('Saved on server — retrying cloud backup...');
          }
        }
        setCharacter(newChar);
        setSelfTransform({ x: newChar.posX, z: newChar.posZ, rotY: 0 });
        setActiveWalkPath([]);
        setSelfId(newChar.id);
        selfIdRef.current = newChar.id;
        setTrackedQuestId(readTrackedQuest(newChar.id));
        navigateTo('/play');
        setEnteredWorld(true);
        connectMultiplayer(newChar, newChar.id);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Could not create character.');
      }
      return;
    }

    // Never fall back to Guest if a Google/Firebase user is authenticated
    if (activeUser) {
      setAuthError(
        'Permanent account linking is required before entering Eldoria with Google Sign-In. Please retry.'
      );
      return;
    }

    const uid = `guest_${Math.random().toString(36).slice(2, 10)}`;
    const chosenChar = createStarterCharacter(uid, name, vocation, appearance);
    setCharacter(chosenChar);
    setSelfTransform({ x: chosenChar.posX, z: chosenChar.posZ, rotY: 0 });
    setActiveWalkPath([]);
    setSelfId(uid);
    selfIdRef.current = uid;
    setTrackedQuestId(readTrackedQuest(uid));
    writeGuestSession(uid, chosenChar);
    navigateTo('/play');
    setEnteredWorld(true);
    connectMultiplayer(chosenChar, uid);
  }, [savedCharacter, ensureGooglePortalLinked, navigateTo, connectMultiplayer, saveCharacterCloudWithBackup]);

  // Launch an existing Portal or Cloud Account character directly into 3D Eldoria
  const handlePlayAccountCharacter = useCallback(
    async (charId: string) => {
      const ac = portalCharacters.find((c) => c.id === charId);
      const cloudMatch = cloudCharactersRef.current.find((c) => c.id === charId);
      if (!ac && !cloudMatch) return;
      setAuthError(null);
      authoritativeCharIdRef.current = null;
      if (userRef.current && (!portalAccountRef.current || !getPortalAuthToken())) {
        const linkRes = await ensureGooglePortalLinked(cloudMatch ? [cloudMatch] : undefined);
        if (!linkRes.ok || !portalAccountRef.current || !getPortalAuthToken()) {
          setAuthError(
            linkRes.error ||
              'Unable to verify your permanent Google account with the server. Please retry before entering Eldoria.'
          );
          return;
        }
      }
      if (cloudMatch && portalAccountRef.current && getPortalAuthToken()) {
        try {
          await portalApi.syncCloudCharacters([cloudMatch]);
        } catch (err) {
          setAuthError(
            `Cloud sync failed for "${cloudMatch.name}": ${
              err instanceof Error ? err.message : 'network error'
            }. Please retry.`
          );
          return;
        }
      }
      const initialChar: CharacterData = cloudMatch
        ? {
            ...cloudMatch,
            id: charId,
            ownerUid: portalAccountRef.current?.id || userRef.current?.uid || cloudMatch.ownerUid || charId,
          }
        : (() => {
            const stub = createStarterCharacter(
              portalAccountRef.current?.id || ac!.id,
              ac!.name,
              ac!.vocation,
              ac!.appearance
            );
            stub.id = ac!.id;
            stub.level = ac!.level;
            stub.xp = ac!.xp;
            return stub;
          })();
      setCharacter(initialChar);
      setSelfTransform({ x: initialChar.posX, z: initialChar.posZ, rotY: 0 });
      setActiveWalkPath([]);
      setSelfId(charId);
      selfIdRef.current = charId;
      setTrackedQuestId(readTrackedQuest(charId));
      navigateTo('/play');
      setEnteredWorld(true);
      connectMultiplayer(initialChar, charId);
    },
    [portalCharacters, ensureGooglePortalLinked, navigateTo, connectMultiplayer]
  );

  // Direct ?autostart=1 launch for instant world entry
  useEffect(() => {
    if (authLoading || enteredWorld || autostartDoneRef.current) return;
    if (typeof window === 'undefined') return;
    const qs = new URLSearchParams(window.location.search);
    if (qs.get('autostart') !== '1') return;
    autostartDoneRef.current = true;
    const reqVoc = qs.get('vocation') as VocationId | null;
    const voc: VocationId =
      reqVoc && reqVoc in VOCATIONS ? reqVoc : websiteVocation;
    if (portalCharacters.length > 0 && !reqVoc) {
      void handlePlayAccountCharacter(portalCharacters[0].id);
    } else if (savedCharacter && !reqVoc) {
      void handleEnterWorld(savedCharacter.name, savedCharacter.vocation, true, savedCharacter.appearance);
    } else {
      void handleEnterWorld('Aldric', voc, false, getDefaultAppearanceForVocation(voc));
    }
  }, [authLoading, enteredWorld, portalCharacters, savedCharacter, websiteVocation, handlePlayAccountCharacter, handleEnterWorld]);

  const handleExitWorldToPortal = useCallback(
    async (targetPath = '/') => {
      const allowed = await requestLogoutPermission();
      if (!allowed) return;
      await handleSaveProgressNow();
      authoritativeCharIdRef.current = null;
      getRtClient().disconnect();
      setWsConnected(false);
      setEnteredWorld(false);
      navigateTo(targetPath);
      void refreshRealmSummary();
      void refreshPortalAccount();
    },
    [getRtClient, handleSaveProgressNow, navigateTo, refreshRealmSummary, refreshPortalAccount, requestLogoutPermission]
  );

  // Nearest Loot Bag for 1-tap mobile Loot button (floor-scoped, using live transform)
  const nearbyLootBag = useMemo(() => {
    let best: WorldLootBag | null = null;
    let bestDist = 6.5;
    for (const bag of lootBags) {
      if (normalizeFloor(bag.floor) !== playerFloor) continue;
      const d = Math.hypot(bag.x - selfTransform.x, bag.z - selfTransform.z);
      if (d < bestDist) {
        bestDist = d;
        best = bag;
      }
    }
    return best;
  }, [lootBags, selfTransform.x, selfTransform.z, playerFloor]);

  // Nearest Stair Portal for 1-tap Ascend/Descend button
  const nearbyStairPortal = useMemo(
    () => findStairPortalNear(selfTransform.x, selfTransform.z, playerFloor, 4.2),
    [selfTransform.x, selfTransform.z, playerFloor]
  );

  // Nearest NPC within conversation reach for 1-tap Talk button
  const nearbyNpc = useMemo(() => {
    const activeFloor = normalizeFloor(playerFloor);
    let best: (typeof WORLD_NPCS)[number] | null = null;
    let bestDist = 5.5;
    for (const npc of WORLD_NPCS) {
      if (normalizeFloor(npc.floor) !== activeFloor) continue;
      const d = Math.hypot(npc.x - selfTransform.x, npc.z - selfTransform.z);
      if (d <= bestDist) {
        bestDist = d;
        best = npc;
      }
    }
    return best;
  }, [selfTransform.x, selfTransform.z, playerFloor]);

  const nearbySignpost = useMemo(
    () => findSignpostNear(selfTransform.x, selfTransform.z, playerFloor, 5.2),
    [selfTransform.x, selfTransform.z, playerFloor]
  );
  const nearbyDigSpot = useMemo(
    () => findDigSpotNear(selfTransform.x, selfTransform.z, playerFloor, 4.0),
    [selfTransform.x, selfTransform.z, playerFloor]
  );
  const nearbyRopeSpot = useMemo(
    () => findRopeSpotNear(selfTransform.x, selfTransform.z, playerFloor, 4.0),
    [selfTransform.x, selfTransform.z, playerFloor]
  );
  const nearbySecretPassage = useMemo(
    () => findSecretPassageNear(selfTransform.x, selfTransform.z, playerFloor, 4.2),
    [selfTransform.x, selfTransform.z, playerFloor]
  );
  const nearbyTreasureChest = useMemo(
    () => findTreasureChestNear(selfTransform.x, selfTransform.z, playerFloor, 3.8),
    [selfTransform.x, selfTransform.z, playerFloor]
  );

  const nearDepot = useMemo(() => {
    if (normalizeFloor(playerFloor) !== 0) return false;
    return WORLD_NPCS.some(
      (n) =>
        normalizeFloor(n.floor) === 0 &&
        (n.id === 'npc-depot' ||
          n.id === 'npc-solis-depot' ||
          n.id === 'npc-aether-depot' ||
          n.id === 'npc-egypt-depot' ||
          n.id === 'npc-frozen-depot') &&
        Math.hypot(n.x - selfTransform.x, n.z - selfTransform.z) <= 7.5
    );
  }, [selfTransform.x, selfTransform.z, playerFloor]);

  // Selected Target Info (strictly floor- and range-validated)
  const targetInfo = useMemo(() => {
    if (!targetId) return null;
    const playerCtx = { floor: playerFloor, x: character.posX, z: character.posZ };
    if (targetKind === 'monster') {
      const m = monsters.find((x) => x.id === targetId && x.state !== 'dead');
      if (!m || !isTargetStillValid(m, playerCtx)) return null;
      return {
        name: m.name,
        level: m.level,
        hp: m.hp,
        maxHp: m.maxHp,
        dist: Math.hypot(m.x - character.posX, m.z - character.posZ),
        isPlayer: false,
        skull: 'none' as SkullTier,
      };
    }
    if (targetKind === 'player') {
      const p = onlinePlayers.find((x) => x.id === targetId);
      if (!p || !isTargetStillValid(p, playerCtx)) return null;
      return {
        name: p.name,
        level: p.level,
        hp: p.hp,
        maxHp: p.maxHp,
        dist: Math.hypot(p.x - character.posX, p.z - character.posZ),
        isPlayer: true,
        skull: p.skull,
      };
    }
    return null;
  }, [targetId, targetKind, monsters, onlinePlayers, playerFloor, character.posX, character.posZ]);

  // Target Next Living Monster helper (floor-scoped)
  const targetNearestMonster = useCallback(() => {
    const liveMonsters = latestMonstersRef.current;
    const activeFloor = playerFloorRef.current;
    let best: NetworkMonster | null = null;
    let bestDist = 24;
    for (const m of liveMonsters) {
      if (m.state === 'dead' || m.id === targetId) continue;
      if (normalizeFloor(m.floor) !== activeFloor) continue;
      const d = Math.hypot(m.x - characterRef.current.posX, m.z - characterRef.current.posZ);
      if (d < bestDist) {
        bestDist = d;
        best = m;
      }
    }
    if (!best) {
      for (const m of liveMonsters) {
        if (m.state === 'dead') continue;
        if (normalizeFloor(m.floor) !== activeFloor) continue;
        const d = Math.hypot(m.x - characterRef.current.posX, m.z - characterRef.current.posZ);
        if (d < bestDist) {
          bestDist = d;
          best = m;
        }
      }
    }
    if (best) {
      soundEngine.playWeaponDraw();
      setTargetId(best.id);
      setTargetKind('monster');
      setAutoAttack(true);
      engineRef.current?.setTargetId(best.id);
      sendWs({ type: 'target', targetId: best.id, targetKind: 'monster', autoAttack: true });
    }
  }, [targetId, sendWs]);

  // Vocation Spells (exclude exura which has dedicated Heal button)
  const vocationSpells = useMemo(() => {
    const voc = VOCATIONS[character.vocation];
    return voc.spells.filter((id) => id !== 'exura').map((id) => SPELLS[id]).filter(Boolean);
  }, [character.vocation]);

  const updateChaseMode = useCallback(
    (mode: 'follow' | 'stand') => {
      setChaseMode(mode);
      writeGameplayPrefs({ ...gameplayPrefsRef.current, chaseMode: mode });
      sendWs({ type: 'set_combat_options', chaseMode: mode });
    },
    [sendWs]
  );

  const updateAutoTargetNext = useCallback(
    (enabled: boolean) => {
      setAutoTargetNext(enabled);
      writeGameplayPrefs({ ...gameplayPrefsRef.current, autoTargetNext: enabled });
      sendWs({ type: 'set_combat_options', autoTargetNext: enabled });
    },
    [sendWs]
  );

  const handleUpdateAutoPotionPrefs = useCallback((patch: Partial<AutoPotionPrefs>) => {
    const next = sanitizeAutoPotionPrefs({
      autoPotionEnabled: gameplayPrefsRef.current.autoPotionEnabled,
      autoPotionHpPct: gameplayPrefsRef.current.autoPotionHpPct,
      autoPotionMpEnabled: gameplayPrefsRef.current.autoPotionMpEnabled,
      autoPotionMpPct: gameplayPrefsRef.current.autoPotionMpPct,
      ...patch,
    });
    setAutoPotionEnabled(next.autoPotionEnabled);
    setAutoPotionHpPct(next.autoPotionHpPct);
    setAutoPotionMpEnabled(next.autoPotionMpEnabled);
    setAutoPotionMpPct(next.autoPotionMpPct);
    writeGameplayPrefs({ ...gameplayPrefsRef.current, ...next });
  }, []);

  const clearTarget = useCallback(() => {
    setTargetId(null);
    setTargetKind(null);
    setAutoAttack(false);
    engineRef.current?.setTargetId(null);
    sendWs({ type: 'clear_target' });
  }, [sendWs]);

  // Automatically drop stale locked targets when changing floors, teleporting far away, or after death
  useEffect(() => {
    if (!targetId || !enteredWorld) return;
    const playerCtx = { floor: playerFloor, x: character.posX, z: character.posZ };
    if (targetKind === 'monster') {
      const m = monsters.find((x) => x.id === targetId);
      if (m && !isTargetStillValid(m, playerCtx)) {
        clearTarget();
      }
    } else if (targetKind === 'player') {
      const p = onlinePlayers.find((x) => x.id === targetId);
      if (p && !isTargetStillValid(p, playerCtx)) {
        clearTarget();
      }
    }
  }, [targetId, targetKind, enteredWorld, monsters, onlinePlayers, playerFloor, character.posX, character.posZ, clearTarget]);

  const handleMapWalk = useCallback(
    (x: number, z: number) => {
      engineRef.current?.showMoveMarker(x, z);
      const reqSeq = engineRef.current?.nextClickMoveReqSeq();
      sendWs(reqSeq !== undefined ? { type: 'click_move', x, z, reqSeq } : { type: 'click_move', x, z });
    },
    [sendWs]
  );

  const handleCancelWalk = useCallback(() => {
    setActiveWalkPath([]);
    engineRef.current?.clearPredictedClickPath();
    sendWs({ type: 'cancel_move' });
  }, [sendWs]);

  // Quest Guidance Handlers (Single Tracked Quest + Auto-Walk + NPC Interact)
  const activeCharKey = selfId || character.id;

  const handleTrackQuest = useCallback(
    (questId: string | null) => {
      setTrackedQuestId(questId);
      writeTrackedQuest(activeCharKey, questId);
    },
    [activeCharKey]
  );

  const handleAcceptQuest = useCallback(
    (questId: string) => {
      soundEngine.playQuest('accept');
      setTrackedQuestId(questId);
      writeTrackedQuest(activeCharKey, questId);
      sendWs({ type: 'accept_quest', questId });
    },
    [activeCharKey, sendWs]
  );

  const handleWalkToQuest = useCallback(
    (x: number, z: number) => {
      engineRef.current?.showMoveMarker(x, z);
      const reqSeq = engineRef.current?.nextClickMoveReqSeq();
      sendWs(
        reqSeq !== undefined
          ? { type: 'click_move', x, z, stopBeforeCombat: true, reqSeq }
          : { type: 'click_move', x, z, stopBeforeCombat: true }
      );
    },
    [sendWs]
  );

  const hasFishingRod = useMemo(
    () => character.backpack.some((s) => s.itemId === 'fishing_rod'),
    [character.backpack]
  );

  const handleInteractNpc = useCallback(
    (npcId: string) => {
      soundEngine.playNpcGreet();
      sendWs({ type: 'npc_dialogue', npcId, keyword: 'hi' });
    },
    [sendWs]
  );

  // Derive active 3D & Minimap quest target from tracked quest
  const activeQuestTarget = useMemo(() => {
    if (!enteredWorld || !trackedQuestId) return null;
    const def = QUESTS.find((q) => q.id === trackedQuestId);
    if (!def) return null;
    const { progress, step } = getActiveQuestStep(def, character.quests[def.id]);
    if (progress.status !== 'in_progress' || !step) return null;
    if (step.type === 'use_item') return null;
    return {
      x: step.targetX,
      z: step.targetZ,
      label: step.targetLabel || step.title,
    };
  }, [enteredWorld, trackedQuestId, character.quests]);

  // Sync active quest target to 3D GameEngine (arrow + glowing beacon)
  useEffect(() => {
    engineRef.current?.setQuestGuideTarget(activeQuestTarget);
  }, [activeQuestTarget]);

  // Auto-switch or clear trackedQuestId once the tracked quest completes
  useEffect(() => {
    if (!trackedQuestId) return;
    const def = QUESTS.find((q) => q.id === trackedQuestId);
    if (!def) return;
    const prog = normalizeQuestProgress(def, character.quests[def.id]);
    if (prog.status === 'completed') {
      const nextInProgress = QUESTS.find(
        (q) => q.id !== trackedQuestId && normalizeQuestProgress(q, character.quests[q.id]).status === 'in_progress'
      );
      const nextId = nextInProgress ? nextInProgress.id : null;
      setTrackedQuestId(nextId);
      writeTrackedQuest(activeCharKey, nextId);
    }
  }, [trackedQuestId, character.quests, activeCharKey]);

  const handleJoystickChange = useCallback((dx: number, dy: number) => {
    engineRef.current?.setJoystick(dx, dy);
  }, []);

  const handleBringToFront = useCallback((id: HudElementId) => {
    setHudLayout((prev) => {
      const item = prev.items[id];
      if (!item) return prev;
      let nextTop = prev.topZ + 1;
      const nextItems = { ...prev.items };
      if (nextTop > 74) {
        const sorted = (Object.keys(nextItems) as HudElementId[]).sort(
          (a, b) => (nextItems[a].zIndex || 20) - (nextItems[b].zIndex || 20)
        );
        sorted.forEach((key, idx) => {
          nextItems[key] = { ...nextItems[key], zIndex: 20 + idx };
        });
        nextTop = 20 + sorted.length;
      }
      nextItems[id] = { ...nextItems[id], zIndex: nextTop };
      return {
        ...prev,
        topZ: nextTop,
        items: nextItems,
      };
    });
  }, []);

  const handleUpdateHudLayout = useCallback(
    (id: HudElementId, patch: Partial<HudElementLayout>) => {
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
      setHudLayout((prev) => {
        const current = prev.items[id];
        if (!current) return prev;
        return clampLayoutState(
          {
            ...prev,
            items: {
              ...prev.items,
              [id]: { ...current, ...patch },
            },
          },
          vw,
          vh
        );
      });
    },
    []
  );

  const handleResetHudElement = useCallback((id: HudElementId) => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    setHudLayout((prev) => {
      const defaults = getDefaultHudLayout(prev.bucket, vw, vh);
      const defItem = defaults.items[id];
      if (!defItem) return prev;
      return clampLayoutState(
        {
          ...prev,
          items: {
            ...prev.items,
            [id]: { ...defItem, open: prev.items[id]?.open },
          },
        },
        vw,
        vh
      );
    });
  }, []);

  const handleResetAllHud = useCallback(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    clearAllSavedHudLayouts();
    setSelectedHudId(null);
    setHudLayout(getDefaultHudLayout(detectHudBucket(vw, vh), vw, vh));
    setPotionFeedbackMsg({ text: 'HUD layout reset to clean defaults.', kind: 'info' });
  }, []);

  const openDrawerWindow = useCallback((tab: DrawerTab) => {
    setActiveDrawer(tab);
    if (!tab) return;
    const winId = TAB_TO_WINDOW_ID[tab];
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    setHudLayout((prev) => {
      const target = prev.items[winId];
      if (!target) return prev;
      let nextTop = prev.topZ + 1;
      const nextItems = { ...prev.items };
      if (nextTop > 74) {
        const sorted = (Object.keys(nextItems) as HudElementId[]).sort(
          (a, b) => (nextItems[a].zIndex || 20) - (nextItems[b].zIndex || 20)
        );
        sorted.forEach((key, idx) => {
          nextItems[key] = { ...nextItems[key], zIndex: 20 + idx };
        });
        nextTop = 20 + sorted.length;
      }
      nextItems[winId] = {
        ...nextItems[winId],
        open: true,
        visible: true,
        minimized: false,
        zIndex: nextTop,
      };
      return clampLayoutState({ ...prev, topZ: nextTop, items: nextItems }, vw, vh);
    });
  }, []);

  const toggleHudWindow = useCallback((winId: HudWindowId) => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    setHudLayout((prev) => {
      const cur = prev.items[winId];
      if (!cur) return prev;
      const isCurrentlyOpen = Boolean(cur.open && cur.visible && !cur.minimized);
      if (isCurrentlyOpen) {
        return {
          ...prev,
          items: {
            ...prev.items,
            [winId]: { ...cur, open: false },
          },
        };
      }
      let nextTop = prev.topZ + 1;
      const nextItems = { ...prev.items };
      if (nextTop > 74) {
        const sorted = (Object.keys(nextItems) as HudElementId[]).sort(
          (a, b) => (nextItems[a].zIndex || 20) - (nextItems[b].zIndex || 20)
        );
        sorted.forEach((key, idx) => {
          nextItems[key] = { ...nextItems[key], zIndex: 20 + idx };
        });
        nextTop = 20 + sorted.length;
      }
      nextItems[winId] = {
        ...nextItems[winId],
        open: true,
        visible: true,
        minimized: false,
        zIndex: nextTop,
      };
      return clampLayoutState({ ...prev, topZ: nextTop, items: nextItems }, vw, vh);
    });
  }, []);

  const closeHudWindow = useCallback((winId: HudWindowId) => {
    setHudLayout((prev) => {
      const cur = prev.items[winId];
      if (!cur) return prev;
      return {
        ...prev,
        items: {
          ...prev.items,
          [winId]: { ...cur, open: false },
        },
      };
    });
    const tab = WINDOW_TO_TAB[winId];
    setActiveDrawer((prev) => (prev === tab ? null : prev));
  }, []);

  const handleToggleEditHud = useCallback(() => {
    const next = !editHudModeRef.current;
    editHudModeRef.current = next;
    if (!next) setSelectedHudId(null);
    setEditHudMode(next);
  }, []);

  const handleUseQuickPotion = useCallback(
    (itemId: UsablePotionItemId, opts?: { silent?: boolean; skipQueue?: boolean }) => {
      const now = Date.now();
      const def = ITEMS[itemId];
      if (!def) return;
      const charNow = characterRef.current;
      if (def.minLevel && charNow.level < def.minLevel) {
        if (!opts?.silent) {
          setPotionFeedbackMsg({
            text: `${def.name} requires Level ${def.minLevel}.`,
            kind: 'error',
          });
        }
        return;
      }
      const slot = charNow.backpack.find((s) => s.itemId === itemId && s.qty > 0);
      if (!slot) {
        if (!opts?.silent) {
          setPotionFeedbackMsg({
            text: `No ${def.name} remaining in your backpack.`,
            kind: 'error',
          });
        }
        return;
      }
      if (now < potionCooldownUntil || now - lastPotionClientAtRef.current < 900) {
        if (!opts?.skipQueue) {
          queuePotionAction(actionQueueRef.current, itemId, now);
          setQueuedPotionId(itemId);
        }
        return;
      }
      if (actionQueueRef.current.potion?.itemId === itemId) {
        actionQueueRef.current.potion = null;
        setQueuedPotionId(null);
      }
      lastPotionClientAtRef.current = now;
      setPotionCooldownUntil(now + POTION_COOLDOWN_MS);
      soundEngine.playPotion();
      engineRef.current?.triggerPotionVisual(itemId.includes('mana') ? 'mana' : 'health');
      sendWs({ type: 'use_item', uid: slot.uid });
    },
    [potionCooldownUntil, sendWs]
  );

  const triggerConsumeFoodFeedback = useCallback(() => {
    soundEngine.playConsumeFood();
    engineRef.current?.triggerEatConsumeEffect();
    setEatButtonPulse(true);
    if (eatPulseTimerRef.current !== null) window.clearTimeout(eatPulseTimerRef.current);
    eatPulseTimerRef.current = window.setTimeout(() => {
      setEatButtonPulse(false);
      eatPulseTimerRef.current = null;
    }, 260);
  }, []);

  const handleAssignHotbarSlot = useCallback((slotIndex: number, itemId: string) => {
    if (slotIndex < 0 || slotIndex >= HOTBAR_SLOT_COUNT) return;
    setHotbarSlots((prev) => {
      const next = [...prev];
      const existingIdx = next.findIndex((id, idx) => idx !== slotIndex && id === itemId);
      if (existingIdx >= 0) next[existingIdx] = null;
      next[slotIndex] = itemId;
      saveHotbarBindings(characterRef.current.id, next);
      return next;
    });
  }, []);

  const handleSwapHotbarSlots = useCallback((fromIndex: number, toIndex: number) => {
    if (
      fromIndex < 0 ||
      fromIndex >= HOTBAR_SLOT_COUNT ||
      toIndex < 0 ||
      toIndex >= HOTBAR_SLOT_COUNT ||
      fromIndex === toIndex
    ) {
      return;
    }
    setHotbarSlots((prev) => {
      const next = [...prev];
      const tmp = next[fromIndex];
      next[fromIndex] = next[toIndex];
      next[toIndex] = tmp;
      saveHotbarBindings(characterRef.current.id, next);
      return next;
    });
  }, []);

  const handleClearHotbarSlot = useCallback((slotIndex: number) => {
    if (slotIndex < 0 || slotIndex >= HOTBAR_SLOT_COUNT) return;
    setHotbarSlots((prev) => {
      const next = [...prev];
      next[slotIndex] = null;
      saveHotbarBindings(characterRef.current.id, next);
      return next;
    });
  }, []);

  const handleUseHotbarItem = useCallback(
    (itemId: string) => {
      const def = ITEMS[itemId];
      if (!def) return;
      if (itemId === 'shovel') {
        sendWs({ type: 'use_shovel' });
        return;
      }
      if (itemId === 'rope') {
        sendWs({ type: 'use_rope' });
        return;
      }
      if (
        itemId === 'health_potion' ||
        itemId === 'greater_health_potion' ||
        itemId === 'mana_potion' ||
        itemId === 'greater_mana_potion'
      ) {
        handleUseQuickPotion(itemId);
        return;
      }
      const charNow = characterRef.current;
      const slot = charNow.backpack.find((s) => s.itemId === itemId && s.qty > 0);
      if (!slot) {
        setPotionFeedbackMsg({
          text: `No ${def.name} in your backpack.`,
          kind: 'error',
        });
        return;
      }
      if (def.category === 'potion' && !isFoodItem(def)) {
        const now = Date.now();
        if (def.minLevel && charNow.level < def.minLevel) {
          setPotionFeedbackMsg({
            text: `${def.name} requires Level ${def.minLevel}.`,
            kind: 'error',
          });
          return;
        }
        if (now < potionCooldownUntil || now - lastPotionClientAtRef.current < 900) {
          return;
        }
        lastPotionClientAtRef.current = now;
        setPotionCooldownUntil(now + POTION_COOLDOWN_MS);
        soundEngine.playPotion();
        engineRef.current?.triggerPotionVisual(itemId.includes('mana') ? 'mana' : 'health');
      } else if (isFoodItem(def)) {
        triggerConsumeFoodFeedback();
      }
      sendWs({ type: 'use_item', uid: slot.uid });
    },
    [handleUseQuickPotion, potionCooldownUntil, sendWs, triggerConsumeFoodFeedback]
  );

  const universalDragCallbacksRef = useRef<UniversalDragCallbacks>({
    onEquipItem: () => {},
    onUnequipSlot: () => {},
    onMoveBackpackSlot: () => {},
    onRequestDrop: () => {},
    onDepotDeposit: () => {},
    onDepotWithdraw: () => {},
    onMoveDepotSlot: () => {},
    onShopBuy: () => {},
    onRequestSell: () => {},
    onTradeOfferItem: () => {},
    onAssignHotbarSlot: () => {},
    onSwapHotbarSlots: () => {},
    onClearHotbarSlot: () => {},
    onCorpseTakeItem: () => {},
    onLootPickupBag: () => {},
    onLootEquipBag: () => {},
  });
  universalDragCallbacksRef.current = {
    onEquipItem: (uid, targetSlot) => {
      soundEngine.playEquip(targetSlot);
      sendWs({ type: 'equip_item', uid, targetSlot });
    },
    onUnequipSlot: (slot) => {
      soundEngine.playEquip(slot);
      sendWs({ type: 'unequip_slot', slot });
    },
    onMoveBackpackSlot: (fromUid, toUid, toIndex) => {
      sendWs({ type: 'move_backpack_slot', fromUid, toUid, toIndex });
    },
    onRequestDrop: (target, itemId, qty) => {
      if (dragActionBridgeRef.current) {
        dragActionBridgeRef.current.requestDrop(target, itemId, qty);
        return;
      }
      soundEngine.playLootPickup();
      if (target.source === 'equip') {
        sendWs({ type: 'drop_item', source: 'equip', slot: target.slot, targetX: target.targetX, targetZ: target.targetZ });
      } else {
        sendWs({ type: 'drop_item', source: 'backpack', uid: target.uid, qty: target.qty, targetX: target.targetX, targetZ: target.targetZ });
      }
    },
    onDepotDeposit: (uid, qty) => {
      soundEngine.playLootPickup();
      sendWs({ type: 'depot_deposit', uid, qty });
    },
    onDepotWithdraw: (uid, qty) => {
      soundEngine.playLootPickup();
      sendWs({ type: 'depot_withdraw', uid, qty });
    },
    onMoveDepotSlot: (fromUid, toUid, toIndex) => {
      sendWs({ type: 'move_depot_slot', fromUid, toUid, toIndex });
    },
    onShopBuy: (itemId, qty) => {
      soundEngine.playShopCoin();
      sendWs({ type: 'shop_buy', itemId, qty });
    },
    onRequestSell: (source, uid, slot, itemId, qty) => {
      if (dragActionBridgeRef.current) {
        dragActionBridgeRef.current.requestSell(source, uid, slot, itemId, qty);
      }
    },
    onTradeOfferItem: (uid, qty) => {
      if (!trade) return;
      const myGold = trade.fromId === selfId ? trade.fromGold : trade.toGold;
      sendWs({ type: 'trade_offer', tradeId: trade.id, gold: myGold, itemUid: uid, qty });
    },
    onAssignHotbarSlot: handleAssignHotbarSlot,
    onSwapHotbarSlots: handleSwapHotbarSlots,
    onClearHotbarSlot: handleClearHotbarSlot,
    onCorpseTakeItem: (bagId, index) => {
      soundEngine.playLootPickup();
      sendWs({ type: 'corpse_take_item', bagId, index });
    },
    onLootPickupBag: (bagId) => {
      soundEngine.playLootPickup();
      sendWs({ type: 'loot_pickup', bagId });
    },
    onLootEquipBag: (bagId, targetSlot) => {
      soundEngine.playEquip(targetSlot);
      sendWs({ type: 'loot_equip', bagId, targetSlot });
    },
    onLootMoveBag: (bagId, x, z) => {
      soundEngine.playConfirmThump();
      sendWs({ type: 'loot_move', bagId, targetX: x, targetZ: z });
    },
    onRequestDropAtTile: (target, itemId, qty, x, z) => {
      const targetWithTile = { ...target, targetX: x, targetZ: z };
      if (dragActionBridgeRef.current) {
        dragActionBridgeRef.current.requestDrop(targetWithTile, itemId, qty);
        return;
      }
      soundEngine.playLootPickup();
      if (targetWithTile.source === 'equip') {
        sendWs({ type: 'drop_item', source: 'equip', slot: targetWithTile.slot, targetX: x, targetZ: z });
      } else {
        sendWs({ type: 'drop_item', source: 'backpack', uid: targetWithTile.uid, qty: targetWithTile.qty, targetX: x, targetZ: z });
      }
    },
    onHouseChestDeposit: (houseId, source, id, itemId, qty) => {
      if (source === 'ground_bag') {
        sendWs({ type: 'loot_pickup', bagId: id });
      }
      window.setTimeout(() => {
        void import('./services/portalApi').then(({ portalApi }) =>
          portalApi
            .updateHouseChest(houseId, {
              action: 'deposit',
              itemId,
              qty,
              characterId: character.id,
            })
            .then(() => {
              window.dispatchEvent(new CustomEvent('er:house-chest-updated', { detail: { houseId } }));
            })
            .catch((err) => {
              externalDragBridgeRef.current?.showDragNotice(
                err instanceof Error ? err.message : 'Unable to store item in house chest.'
              );
            })
        );
      }, source === 'ground_bag' ? 220 : 0);
    },
    onResolveWorldTile: (clientX, clientY, sourceBagId) =>
      engineRef.current?.raycastGroundTile(clientX, clientY, sourceBagId) ?? null,
    onUpdateWorldDropHighlight: (tile) => {
      engineRef.current?.setGroundDropHighlight(tile);
    },
  };

  const makeLiveDragHandlers = useCallback(
    (id: HudElementId, layout: HudElementLayout) => ({
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
        if (editHudMode) return;
        if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
        if ((e.target as HTMLElement).closest('button,input,select,a')) return;
        e.stopPropagation();
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        handleBringToFront(id);
        liveDragRef.current = {
          id,
          pointerId: e.pointerId,
          startClientX: e.clientX,
          startClientY: e.clientY,
          startX: layout.x,
          startY: layout.y,
        };
      },
      onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
        const d = liveDragRef.current;
        if (!d || d.id !== id || d.pointerId !== e.pointerId) return;
        e.stopPropagation();
        handleUpdateHudLayout(id, {
          x: Math.round(d.startX + (e.clientX - d.startClientX)),
          y: Math.round(d.startY + (e.clientY - d.startClientY)),
        });
      },
      onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
        const d = liveDragRef.current;
        if (!d || d.id !== id || d.pointerId !== e.pointerId) return;
        e.stopPropagation();
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        liveDragRef.current = null;
      },
      onPointerCancel: (e: React.PointerEvent<HTMLElement>) => {
        const d = liveDragRef.current;
        if (!d || d.id !== id || d.pointerId !== e.pointerId) return;
        liveDragRef.current = null;
      },
    }),
    [editHudMode, handleBringToFront, handleUpdateHudLayout]
  );

  const handleOpenBag = useCallback(() => openDrawerWindow('backpack'), [openDrawerWindow]);
  const handleOpenQuestLog = useCallback(() => openDrawerWindow('quests'), [openDrawerWindow]);
  const handleCloseDrawer = useCallback(() => {
    const prev = activeDrawerRef.current;
    activeDrawerRef.current = null;
    setActiveDrawer(null);
    if (prev) {
      const winId = TAB_TO_WINDOW_ID[prev];
      setHudLayout((layoutPrev) => {
        const cur = layoutPrev.items[winId];
        if (!cur) return layoutPrev;
        return {
          ...layoutPrev,
          items: {
            ...layoutPrev.items,
            [winId]: { ...cur, open: false },
          },
        };
      });
    }
  }, []);
  const handleTogglePerfMonitor = useCallback(() => {
    const next = !showPerfMonitorRef.current;
    showPerfMonitorRef.current = next;
    setShowPerfMonitor(next);
    try {
      window.localStorage.setItem(PERF_MONITOR_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // ignore
    }
  }, []);
  const handleToggleBattleList = useCallback(() => {
    setBattleListOpen((v) => !v);
    setHudLayout((prev) => {
      const bl = prev.items.battle_list;
      if (!bl) return prev;
      return {
        ...prev,
        items: {
          ...prev.items,
          battle_list: { ...bl, minimized: !bl.minimized },
        },
      };
    });
  }, []);
  const handleSelectBattleMonster = useCallback(
    (id: string) => {
      soundEngine.playWeaponDraw();
      setTargetId(id);
      setTargetKind('monster');
      setAutoAttack(true);
      engineRef.current?.setTargetId(id);
      sendWs({ type: 'target', targetId: id, targetKind: 'monster', autoAttack: true });
    },
    [sendWs]
  );
  const handleSelectBattlePlayer = useCallback(
    (id: string) => {
      soundEngine.playWeaponDraw();
      setTargetId(id);
      setTargetKind('player');
      setAutoAttack(true);
      engineRef.current?.setTargetId(id);
      sendWs({ type: 'target', targetId: id, targetKind: 'player', autoAttack: true });
    },
    [sendWs]
  );
  const handleCastSpell = useCallback(
    (spellId: string, opts?: { skipQueue?: boolean }) => {
      const spell = SPELLS[spellId];
      if (!spell) return;
      const charNow = characterRef.current;
      if (charNow.level < spell.minLevel) {
        if (!opts?.skipQueue) {
          setPotionFeedbackMsg({
            text: `${spell.name} ("${spell.words}") requires Level ${spell.minLevel}.`,
            kind: 'error',
          });
        }
        return;
      }
      const clientNow = Date.now();
      const serverNow = clientNow + serverClockOffsetRef.current;
      const readyAt = getSpellReadyAt(spellId, spellCooldownsRef.current, groupCooldownsRef.current);
      if (serverNow < readyAt || charNow.mp < spell.manaCost) {
        if (!opts?.skipQueue && charNow.mp >= spell.manaCost) {
          queueSpellAction(actionQueueRef.current, spellId, clientNow);
          setQueuedSpellId(spellId);
        }
        return;
      }
      if (actionQueueRef.current.spell?.spellId === spellId) {
        actionQueueRef.current.spell = null;
        setQueuedSpellId(null);
      }
      sendWs({ type: 'cast_spell', spellId });
    },
    [sendWs]
  );

  const handleDrinkBestHealthPotion = useCallback(() => {
    const charNow = characterRef.current;
    const best = pickBestHealthPotion(charNow.backpack, charNow.level);
    if (!best) {
      setPotionFeedbackMsg({ text: 'No health potions in your backpack.', kind: 'error' });
      return;
    }
    handleUseQuickPotion(best.itemId);
  }, [handleUseQuickPotion]);

  const handleDrinkBestManaPotion = useCallback(() => {
    const charNow = characterRef.current;
    const best = pickBestManaPotion(charNow.backpack, charNow.level);
    if (!best) {
      setPotionFeedbackMsg({ text: 'No mana potions in your backpack.', kind: 'error' });
      return;
    }
    handleUseQuickPotion(best.itemId);
  }, [handleUseQuickPotion]);

  const handleQuickHeal = useCallback(() => {
    const charNow = characterRef.current;
    const clientNow = Date.now();
    const serverNow = clientNow + serverClockOffsetRef.current;
    const decision = pickQuickHealAction({
      hp: charNow.hp,
      maxHp: charNow.maxHp,
      mp: charNow.mp,
      level: charNow.level,
      backpack: charNow.backpack,
      spellCooldowns: spellCooldownsRef.current,
      groupCooldowns: groupCooldownsRef.current,
      serverNowMs: serverNow,
      clientNowMs: clientNow,
      potionCooldownUntilMs: Math.max(potionCooldownUntil, lastPotionClientAtRef.current + 900),
    });
    if (decision.kind === 'spell') {
      handleCastSpell(decision.spellId, { skipQueue: true });
    } else if (decision.kind === 'potion') {
      handleUseQuickPotion(decision.itemId, { skipQueue: true });
    } else if (decision.kind === 'queue_spell') {
      queueSpellAction(actionQueueRef.current, decision.spellId, clientNow);
      setQueuedSpellId(decision.spellId);
    } else if (decision.kind === 'queue_potion') {
      queuePotionAction(actionQueueRef.current, decision.itemId, clientNow);
      setQueuedPotionId(decision.itemId);
    } else {
      setPotionFeedbackMsg({
        text: decision.reason === 'low_mana' ? 'Not enough mana and no health potions left.' : 'No heal spell or potion available.',
        kind: 'error',
      });
    }
  }, [handleCastSpell, handleUseQuickPotion, potionCooldownUntil]);

  // Flush queued spell/potion presses the instant cooldown clears (server remains 100% authoritative)
  useEffect(() => {
    if (!enteredWorld || (!queuedSpellId && !queuedPotionId)) return;
    const timerId = window.setInterval(() => {
      const clientNow = Date.now();
      const serverNow = clientNow + serverClockOffsetRef.current;
      const charNow = characterRef.current;
      const q = actionQueueRef.current;

      if (q.spell) {
        const hadSpell = q.spell.spellId;
        const readySpell = consumeReadySpell(
          q,
          clientNow,
          serverNow,
          spellCooldownsRef.current,
          groupCooldownsRef.current,
          charNow.mp,
          charNow.level
        );
        if (readySpell) {
          setQueuedSpellId(null);
          sendWs({ type: 'cast_spell', spellId: readySpell });
        } else if (!q.spell && hadSpell) {
          setQueuedSpellId(null);
        }
      }

      if (q.potion) {
        const hadPot = q.potion.itemId;
        const cdUntil = Math.max(potionCooldownUntil, lastPotionClientAtRef.current + 900);
        const readyPot = consumeReadyPotion(q, clientNow, cdUntil);
        if (readyPot) {
          setQueuedPotionId(null);
          handleUseQuickPotion(readyPot, { skipQueue: true, silent: true });
        } else if (!q.potion && hadPot) {
          setQueuedPotionId(null);
        }
      }
    }, 50);
    return () => window.clearInterval(timerId);
  }, [enteredWorld, queuedSpellId, queuedPotionId, potionCooldownUntil, sendWs, handleUseQuickPotion]);

  // Optional Auto-Potion (OFF by default; uses server-authoritative use_item & cooldowns)
  useEffect(() => {
    if (!enteredWorld || !wsConnected || (!autoPotionEnabled && !autoPotionMpEnabled)) return;
    const check = () => {
      const charNow = characterRef.current;
      const cdUntil = Math.max(potionCooldownUntil, lastPotionClientAtRef.current + 900);
      const picked = pickAutoPotionToDrink({
        prefs: {
          autoPotionEnabled,
          autoPotionHpPct,
          autoPotionMpEnabled,
          autoPotionMpPct,
        },
        hp: charNow.hp,
        maxHp: charNow.maxHp,
        mp: charNow.mp,
        maxMp: charNow.maxMp,
        level: charNow.level,
        backpack: charNow.backpack,
        nowMs: Date.now(),
        potionCooldownUntilMs: cdUntil,
      });
      if (picked) {
        handleUseQuickPotion(picked.itemId, { silent: true, skipQueue: true });
      }
    };
    check();
    const id = window.setInterval(check, 250);
    return () => window.clearInterval(id);
  }, [
    enteredWorld,
    wsConnected,
    autoPotionEnabled,
    autoPotionHpPct,
    autoPotionMpEnabled,
    autoPotionMpPct,
    character.hp,
    character.mp,
    potionCooldownUntil,
    handleUseQuickPotion,
  ]);

  const handleQualityChange = useCallback((rawQ: GraphicsQuality) => {
    const q = normalizeGraphicsQuality(rawQ);
    setGraphicsQuality(q);
    setAutoScaleStage('none');
    engineRef.current?.setQuality(q, false);
    try {
      window.localStorage.setItem(QUALITY_STORAGE_KEY, q);
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleCinematicRenderingChange = useCallback((enabled: boolean) => {
    setCinematicRendering(enabled);
    engineRef.current?.setCinematicEnabled(enabled);
    try {
      window.localStorage.setItem(CINEMATIC_RENDERING_STORAGE_KEY, String(enabled));
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleEffectsQualityChange = useCallback((q: EffectsQuality) => {
    setEffectsQuality(q);
    setEffectsAutoReduced(false);
    engineRef.current?.setEffectsQuality(q, false);
    try {
      window.localStorage.setItem(EFFECTS_QUALITY_STORAGE_KEY, q);
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleFpsCapChange = useCallback((cap: FpsCapOption) => {
    setFpsCap(cap);
    engineRef.current?.setFpsCap(cap);
    try {
      window.localStorage.setItem(FPS_CAP_STORAGE_KEY, String(cap));
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleUpdateManualGraphics = useCallback((patch: Partial<ManualGraphicsSettings>) => {
    const next = sanitizeManualGraphicsSettings({ ...manualGraphicsRef.current, ...patch });
    manualGraphicsRef.current = next;
    setManualGraphics(next);
    writeManualGraphicsSettings(next);
    engineRef.current?.applyManualGraphicsSettings(next);
  }, []);

  const handleEnableLowGraphics = useCallback(() => {
    handleQualityChange('low');
    handleEffectsQualityChange('low');
    handleCinematicRenderingChange(false);
    handleFpsCapChange(30);
    handleUpdateManualGraphics({
      shadows: false,
      lightingAndLamps: true,
      particles: false,
      ambientLife: false,
      weather: false,
      waterQuality: 'low',
      viewDistance: 'near',
      resolutionScale: 0.75,
    });
  }, [
    handleQualityChange,
    handleEffectsQualityChange,
    handleCinematicRenderingChange,
    handleFpsCapChange,
    handleUpdateManualGraphics,
  ]);

  // PC Keyboard Shortcuts (Space = Attack, ESC = Clear Target, Tab = Next Target, M = World Map, F3 = Perf Monitor)
  useEffect(() => {
    const onPerfKey = (e: KeyboardEvent) => {
      if (e.code === 'F3') {
        e.preventDefault();
        handleTogglePerfMonitor();
      }
    };
    window.addEventListener('keydown', onPerfKey);
    return () => window.removeEventListener('keydown', onPerfKey);
  }, []);

  useEffect(() => {
    if (!enteredWorld) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') {
        return;
      }
      if (e.code === 'Escape') {
        e.preventDefault();
        if (editHudMode) {
          setEditHudMode(false);
          setSelectedHudId(null);
        } else if (worldMapOpen) {
          setWorldMapOpen(false);
        } else {
          clearTarget();
        }
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        setWorldMapOpen((prev) => !prev);
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (!autoAttack && targetId) soundEngine.playWeaponDraw();
        sendWs({ type: 'toggle_attack' });
      } else if (e.code === 'Tab') {
        e.preventDefault();
        targetNearestMonster();
      } else if (e.code === 'KeyQ' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
        handleQuickHeal();
      } else if (e.code === 'KeyF' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
        handleDrinkBestHealthPotion();
      } else if (e.code === 'KeyG' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
        handleDrinkBestManaPotion();
      } else if (e.code === 'KeyC' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
        triggerConsumeFoodFeedback();
        sendWs({ type: 'eat_food' });
      } else if (e.code === 'KeyH' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
        handleCastSpell('exura');
      } else if (e.code === 'Digit1' && !e.repeat && vocationSpells[0]) {
        handleCastSpell(vocationSpells[0].id);
      } else if (e.code === 'Digit2' && !e.repeat && vocationSpells[1]) {
        handleCastSpell(vocationSpells[1].id);
      } else if (e.code === 'Digit3' && !e.repeat && vocationSpells[2]) {
        handleCastSpell(vocationSpells[2].id);
      } else if (e.code === 'Digit4' && !e.repeat && vocationSpells[3]) {
        handleCastSpell(vocationSpells[3].id);
      } else if (e.code === 'Digit5' && !e.repeat && vocationSpells[4]) {
        handleCastSpell(vocationSpells[4].id);
      } else if (e.code === 'Digit6' && !e.repeat && vocationSpells[5]) {
        handleCastSpell(vocationSpells[5].id);
      } else if (e.code === 'Digit7' && !e.repeat && vocationSpells[6]) {
        handleCastSpell(vocationSpells[6].id);
      } else if (e.code === 'Digit8' && !e.repeat && vocationSpells[7]) {
        handleCastSpell(vocationSpells[7].id);
      } else if (e.code === 'KeyE' && nearbyLootBag) {
        soundEngine.playLoot();
        if (nearbyLootBag.isDroppedItem) {
          sendWs({ type: 'loot_pickup', bagId: nearbyLootBag.id });
        } else {
          sendWs({ type: 'corpse_open', bagId: nearbyLootBag.id });
        }
      } else if (e.code === 'KeyE' && nearbyStairPortal) {
        sendWs({ type: 'use_stairs' });
      } else if (e.code === 'KeyE' && nearbyNpc) {
        handleInteractNpc(nearbyNpc.id);
      } else if (e.code === 'KeyB') {
        toggleHudWindow('win_backpack');
      } else if (e.code === 'KeyK') {
        toggleHudWindow('win_skills');
      } else if (e.code === 'KeyL') {
        toggleHudWindow('win_quests');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    enteredWorld,
    editHudMode,
    worldMapOpen,
    clearTarget,
    sendWs,
    autoAttack,
    targetId,
    targetNearestMonster,
    vocationSpells,
    handleCastSpell,
    handleQuickHeal,
    handleDrinkBestHealthPotion,
    handleDrinkBestManaPotion,
    nearbyLootBag,
    nearbyStairPortal,
    nearbyNpc,
    handleInteractNpc,
    toggleHudWindow,
  ]);

  const handleSendChat = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = chatInput.trim();
      if (!trimmed) return;
      sendWs({ type: 'chat', channel: chatChannel, text: trimmed });
      setChatInput('');
    },
    [chatInput, chatChannel, sendWs]
  );

  const zoneInfo = ZONES[character.zone] || ZONES.eldoria;
  const landmarkName = getLandmarkAt(character.posX, character.posZ, playerFloor);
  const hpPct = Math.max(0, Math.min(100, (character.hp / Math.max(1, character.maxHp)) * 100));
  const mpPct = Math.max(0, Math.min(100, (character.mp / Math.max(1, character.maxMp)) * 100));
  const prevXp = xpForLevel(character.level);
  const nextXp = xpForLevel(character.level + 1);
  const xpPct = Math.max(0, Math.min(100, ((character.xp - prevXp) / Math.max(1, nextXp - prevXp)) * 100));
  const handleLowFoodWarning = useCallback((remainingSeconds: number) => {
    setPotionFeedbackMsg({
      text: `Low Food — ${formatFeedDuration(remainingSeconds)} left. Eat soon to keep regenerating!`,
      kind: 'info',
    });
  }, []);

  const handleFoodEatClick = useCallback(
    (isFull: boolean) => {
      if (countTotalFoodItems(characterRef.current.backpack) <= 0) {
        setPotionFeedbackMsg({ text: 'No food in backpack', kind: 'error' });
        return;
      }
      if (isFull) {
        setPotionFeedbackMsg({ text: 'You are full.', kind: 'info' });
      } else {
        triggerConsumeFoodFeedback();
      }
      sendWs({ type: 'eat_food' });
    },
    [sendWs, triggerConsumeFoodFeedback]
  );

  const foodDragHandlers = useMemo(
    () => makeLiveDragHandlers('food_bar', hudLayout.items.food_bar),
    [makeLiveDragHandlers, hudLayout.items.food_bar]
  );

  const anyGameDrawerOpen = Boolean(
    hudLayout.items.win_inventory?.open ||
      hudLayout.items.win_equipment?.open ||
      hudLayout.items.win_backpack?.open ||
      hudLayout.items.win_skills?.open ||
      hudLayout.items.win_quests?.open ||
      hudLayout.items.win_shop?.open ||
      hudLayout.items.win_vault?.open ||
      hudLayout.items.win_social?.open ||
      hudLayout.items.win_settings?.open
  );

  const drawerStateRef = useRef({
    potionCooldownUntil,
    audioMuted: audioSettings.muted,
    chaseMode,
    autoTargetNext,
    showDamageNumbers,
  });
  drawerStateRef.current = {
    potionCooldownUntil,
    audioMuted: audioSettings.muted,
    chaseMode,
    autoTargetNext,
    showDamageNumbers,
  };

  const handleOpenConnectionTest = useCallback(() => setConnTestOpen(true), []);

  const drawerCallbacks = useMemo(
    () => ({
      onUseItem: (uid: string) => {
        const slot = characterRef.current.backpack.find((s) => s.uid === uid);
        const def = slot ? ITEMS[slot.itemId] : undefined;
        if (def?.id === 'shovel') {
          sendWs({ type: 'use_shovel' });
          return;
        }
        if (def?.id === 'rope') {
          sendWs({ type: 'use_rope' });
          return;
        }
        if (def?.category === 'potion' && !isFoodItem(def)) {
          if (def.minLevel && characterRef.current.level < def.minLevel) {
            setPotionFeedbackMsg({
              text: `${def.name} requires Level ${def.minLevel}.`,
              kind: 'error',
            });
            return;
          }
          const now = Date.now();
          if (
            now < drawerStateRef.current.potionCooldownUntil ||
            now - lastPotionClientAtRef.current < 900
          ) {
            return;
          }
          lastPotionClientAtRef.current = now;
          setPotionCooldownUntil(now + POTION_COOLDOWN_MS);
          soundEngine.playPotion();
          engineRef.current?.triggerPotionVisual(def.id.includes('mana') ? 'mana' : 'health');
        } else if (def && isFoodItem(def)) {
          triggerConsumeFoodFeedback();
        }
        sendWs({ type: 'use_item', uid });
      },
      onEquipItem: (uid: string, targetSlot: EquipSlot) => {
        soundEngine.playEquip(targetSlot);
        sendWs({ type: 'equip_item', uid, targetSlot });
      },
      onUnequip: (slot: EquipSlot) => {
        soundEngine.playEquip(slot);
        sendWs({ type: 'unequip_slot', slot });
      },
      onDropItem: (target: { source: 'bag'; uid: string; qty?: number; targetX?: number; targetZ?: number } | { source: 'equip'; slot: EquipSlot; targetX?: number; targetZ?: number }) => {
        soundEngine.playLootPickup();
        if (target.source === 'equip') {
          sendWs({
            type: 'drop_item',
            source: 'equip',
            slot: target.slot,
            targetX: target.targetX,
            targetZ: target.targetZ,
          });
        } else {
          sendWs({
            type: 'drop_item',
            source: 'backpack',
            uid: target.uid,
            qty: target.qty,
            targetX: target.targetX,
            targetZ: target.targetZ,
          });
        }
      },
      onSplitStack: (uid: string, qty?: number) => {
        sendWs({ type: 'split_stack', uid, qty });
      },
      onMoveBackpackSlot: (fromUid: string, toUid?: string, toIndex?: number) => {
        sendWs({ type: 'move_backpack_slot', fromUid, toUid: toUid ?? null, toIndex });
      },
      onBuyItem: (itemId: string, qty?: number) => {
        soundEngine.playShopCoin();
        sendWs({ type: 'shop_buy', itemId, qty: qty ?? 1 });
      },
      onSellItem: (
        uid: string,
        opts?: { source?: 'bag' | 'equip'; slot?: EquipSlot; qty?: number; sellToken?: string }
      ) => {
        soundEngine.playShopCoin();
        sendWs({
          type: 'shop_sell',
          uid,
          source: opts?.source ?? 'bag',
          ...(opts?.slot ? { slot: opts.slot } : {}),
          ...(typeof opts?.qty === 'number' ? { qty: opts.qty } : {}),
          ...(opts?.sellToken ? { sellToken: opts.sellToken } : {}),
        });
      },
      onSellAllJunk: () => {
        soundEngine.playShopCoin();
        sendWs({ type: 'shop_sell_all_junk' });
      },
      onBankDeposit: (amount: number) => {
        soundEngine.playShopCoin();
        sendWs({ type: 'bank_deposit', amount });
      },
      onBankWithdraw: (amount: number) => {
        soundEngine.playShopCoin();
        sendWs({ type: 'bank_withdraw', amount });
      },
      onDepotDeposit: (uid: string, qty?: number) => {
        soundEngine.playLootPickup();
        sendWs({ type: 'depot_deposit', uid, qty });
      },
      onDepotWithdraw: (uid: string, qty?: number) => {
        soundEngine.playLootPickup();
        sendWs({ type: 'depot_withdraw', uid, qty });
      },
      onMoveDepotSlot: (fromUid: string, toUid?: string, toIndex?: number) => {
        sendWs({ type: 'move_depot_slot', fromUid, toUid: toUid ?? null, toIndex });
      },
      onClaimQuest: (questId: string) => sendWs({ type: 'claim_quest', questId }),
      onTogglePvp: () => sendWs({ type: 'toggle_pvp' }),
      onPartyInvite: (tid: string) => sendWs({ type: 'party_invite', targetId: tid }),
      onPartyLeave: () => sendWs({ type: 'party_leave' }),
      onPartyToggleShared: () => sendWs({ type: 'party_toggle_shared' }),
      onTradeRequest: (tid: string) => sendWs({ type: 'trade_request', targetId: tid }),
      onTradeOffer: (tradeId: string, gold: number, itemUid: string | null, qty?: number) =>
        sendWs({ type: 'trade_offer', tradeId, gold, itemUid, qty }),
      onTradeAccept: (tradeId: string) => sendWs({ type: 'trade_accept', tradeId }),
      onTradeCancel: (tradeId: string) => sendWs({ type: 'trade_cancel', tradeId }),
      onTargetPlayer: (tid: string) => {
        soundEngine.playWeaponDraw();
        setTargetId(tid);
        setTargetKind('player');
        setAutoAttack(true);
        engineRef.current?.setTargetId(tid);
        sendWs({ type: 'target', targetId: tid, targetKind: 'player', autoAttack: true });
      },
      onGuildChanged: (guildId: string, guildTag: string) => {
        const curUser = userRef.current;
        if (guildId && curUser) {
          void curUser
            .getIdToken()
            .then((idToken) => sendWs({ type: 'update_guild', guildId, guildTag, idToken }))
            .catch(() => sendWs({ type: 'update_guild', guildId: '', guildTag: '' }));
        } else {
          sendWs({ type: 'update_guild', guildId: '', guildTag: '' });
        }
        setCharacter((prev) => ({ ...prev, guildId, guildTag }));
        if (
          curUser &&
          authoritativeCharIdRef.current === selfIdRef.current &&
          isCloudSyncableCharacterId(
            selfIdRef.current,
            curUser.uid,
            curUser.email,
            curUser.emailVerified
          )
        ) {
          void saveCharacterCloudWithBackup(
            curUser.uid,
            {
              ...characterRef.current,
              guildId,
              guildTag,
            },
            selfIdRef.current,
            { authoritative: true }
          );
        }
      },
      onToggleSound: () => {
        handleUpdateAudioSettings({ muted: !drawerStateRef.current.audioMuted });
      },
      onToggleChaseMode: () => {
        const next = drawerStateRef.current.chaseMode === 'follow' ? 'stand' : 'follow';
        updateChaseMode(next);
      },
      onToggleAutoTargetNext: () => {
        updateAutoTargetNext(!drawerStateRef.current.autoTargetNext);
      },
      onToggleDamageNumbers: () => {
        const next = !drawerStateRef.current.showDamageNumbers;
        setShowDamageNumbers(next);
        engineRef.current?.setShowDamageNumbers(next);
        writeGameplayPrefs({ ...gameplayPrefsRef.current, showDamageNumbers: next });
      },
      onGoogleSignIn: async () => {
        await signInWithGoogle();
      },
      onSignOut: async () => {
        await handlePortalLogout();
      },
      onSwitchHero: () => {
        void requestLogoutPermission().then((allowed) => {
          if (!allowed) return;
          void handleSaveProgressNow().finally(() => {
            getRtClient().disconnect();
            setWsConnected(false);
            setGuestCharacters(readGuestSessionsList());
            guestResumedRef.current = true;
            setEnteredWorld(false);
            navigateTo('/play');
            void refreshPortalAccount();
          });
        });
      },
    }),
    [
      getRtClient,
      handlePortalLogout,
      handleSaveProgressNow,
      handleUpdateAudioSettings,
      navigateTo,
      refreshPortalAccount,
      requestLogoutPermission,
      sendWs,
      triggerConsumeFoodFeedback,
      updateAutoTargetNext,
      updateChaseMode,
    ]
  );

  const totalFoodCount = useMemo(
    () => countTotalFoodItems(character.backpack),
    [character.backpack]
  );
  const usedCap = useMemo(() => computeCarriedWeight(character), [character]);
  const maxCap = useMemo(
    () => getMaxCapacity(character.vocation, character.level),
    [character.vocation, character.level]
  );

  const showingWebsite = !enteredWorld && viewMode === 'website';

  const renderPortalRoute = () => {
    if (routePath === '/news') {
      return <NewsPage onNavigate={navigateTo} />;
    }
    if (routePath === '/register') {
      return (
        <AuthPages
          mode="register"
          onAuthenticated={handlePortalAuthenticated}
          onGoogleSignIn={async () => {
            await signInWithGoogle();
          }}
          onNavigate={navigateTo}
        />
      );
    }
    if (routePath === '/login') {
      return (
        <AuthPages
          mode="login"
          onAuthenticated={handlePortalAuthenticated}
          onGoogleSignIn={async () => {
            await signInWithGoogle();
          }}
          onNavigate={navigateTo}
        />
      );
    }
    if (routePath === '/account') {
      return (
        <AccountPage
          account={portalAccount}
          characters={portalCharacters}
          onRefreshAccount={refreshPortalAccount}
          onLogout={handlePortalLogout}
          onPlayCharacter={handlePlayAccountCharacter}
          onNavigate={navigateTo}
        />
      );
    }
    if (routePath === '/characters' || routePath.startsWith('/characters/')) {
      const charParam = routePath.startsWith('/characters/')
        ? decodeURIComponent(routePath.slice('/characters/'.length))
        : undefined;
      return <CharactersPage selectedNameOrId={charParam} onNavigate={navigateTo} />;
    }
    if (routePath === '/highscores') {
      return <HighscoresPage onNavigate={navigateTo} />;
    }
    if (routePath === '/guilds' || routePath.startsWith('/guilds/')) {
      const gid = routePath.startsWith('/guilds/')
        ? decodeURIComponent(routePath.slice('/guilds/'.length))
        : null;
      return (
        <GuildsPage
          guildId={gid}
          account={portalAccount}
          accountCharacters={portalCharacters}
          onNavigate={navigateTo}
          onRefreshAccount={refreshPortalAccount}
        />
      );
    }
    if (routePath === '/world') {
      return (
        <WorldPage
          summary={realmSummary}
          onNavigate={navigateTo}
          onPlayNow={() => navigateTo('/play')}
        />
      );
    }
    if (routePath === '/locations/forgotten-cathedral') {
      return (
        <ForgottenCathedralPage
          onNavigate={navigateTo}
          onPlayNow={() => navigateTo('/play')}
        />
      );
    }
    if (routePath === '/locations/ironfist-camp') {
      return (
        <IronfistCampPage
          onNavigate={navigateTo}
          onPlayNow={() => navigateTo('/play')}
        />
      );
    }
    if (routePath === '/vocations') {
      return <VocationsIndexPage onNavigate={navigateTo} />;
    }
    if (routePath.startsWith('/vocations/')) {
      const vocId = routePath.slice('/vocations/'.length) as VocationId;
      if (['knight', 'sorcerer', 'druid', 'paladin'].includes(vocId)) {
        return (
          <VocationDetailPage
            vocationId={vocId}
            onNavigate={navigateTo}
            onPlayVoc={(voc) => {
              setWebsiteVocation(voc);
              setPreviewVocation(voc);
              if (portalCharacters.length > 0) {
                const existing = portalCharacters.find((c) => c.vocation === voc);
                if (existing) {
                  handlePlayAccountCharacter(existing.id);
                  return;
                }
              }
              navigateTo('/play');
            }}
          />
        );
      }
    }
    if (routePath === '/creatures') {
      return <CreaturesPage onNavigate={navigateTo} />;
    }
    if (routePath === '/items') {
      const qParam = new URLSearchParams(routeSearch).get('q') || '';
      return <ItemsPage initialQuery={qParam} onNavigate={navigateTo} />;
    }
    if (routePath === '/quests') {
      return <QuestsPage accountCharacters={portalCharacters} onNavigate={navigateTo} />;
    }
    if (routePath === '/support') {
      return <SupportPage account={portalAccount} onNavigate={navigateTo} />;
    }
    if (routePath === '/admin') {
      return (
        <AdminPage
          account={portalAccount}
          onNavigate={navigateTo}
          onAccountUpdated={setPortalAccount}
          onRefreshSummary={refreshRealmSummary}
        />
      );
    }
    if (routePath === '/admin/orders') {
      return <AdminOrdersPage account={portalAccount} onNavigate={navigateTo} />;
    }
    if (routePath === '/store' || routePath === '/premium') {
      return (
        <PremiumStorePage
          account={portalAccount}
          characters={portalCharacters}
          onNavigate={navigateTo}
        />
      );
    }
    if (routePath === '/payment/success') {
      return <PaymentResultPage status="success" onNavigate={navigateTo} />;
    }
    if (routePath === '/payment/failure') {
      return <PaymentResultPage status="failure" onNavigate={navigateTo} />;
    }
    if (routePath === '/market') {
      return (
        <MarketAndHubPage
          account={portalAccount}
          characters={portalCharacters}
          onNavigate={navigateTo}
        />
      );
    }
    if (routePath === '/pvp') {
      return (
        <PvpGuidePage
          summary={realmSummary}
          onNavigate={navigateTo}
          onPlayNow={() => navigateTo('/play')}
        />
      );
    }
    return (
      <HomePage
        summary={realmSummary}
        account={portalAccount}
        onNavigate={navigateTo}
        onLaunchGame={(voc) => {
          if (voc) {
            setWebsiteVocation(voc);
            setPreviewVocation(voc);
          }
          if (portalCharacters.length > 0 && !voc) {
            handlePlayAccountCharacter(portalCharacters[0].id);
            return;
          }
          navigateTo('/play');
        }}
      />
    );
  };

  const hudStatusAndBarsElement = useMemo(() => {
    if (!enteredWorld) return null;
    return (
      <>
        {(hudLayout.items.hero_status.visible || editHudMode) && (
          <HudDraggableBox
            id="hero_status"
            layout={hudLayout.items.hero_status}
            editMode={editHudMode}
            selected={selectedHudId === 'hero_status'}
            onSelect={setSelectedHudId}
            onBringToFront={handleBringToFront}
            onUpdateLayout={handleUpdateHudLayout}
            testId="hud-hero-status"
            className={!hudLayout.items.hero_status.visible ? 'opacity-45' : ''}
          >
            <div className="rounded-lg border border-[#c5a059]/45 bg-[#0b0f17]/92 px-2 py-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.65)]">
              <div
                {...makeLiveDragHandlers('hero_status', hudLayout.items.hero_status)}
                className="touch-none flex items-center gap-1.5 cursor-grab active:cursor-grabbing"
              >
                <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#c5a059]/70" />
                <div className="relative flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg border border-[#c5a059]/60 bg-gradient-to-b from-[#1e2636] to-[#0f141e]">
                  {character.vocation === 'knight' && <Shield className="h-3.5 w-3.5 text-amber-300" />}
                  {character.vocation === 'sorcerer' && <Flame className="h-3.5 w-3.5 text-orange-400" />}
                  {character.vocation === 'druid' && <Leaf className="h-3.5 w-3.5 text-emerald-400" />}
                  {character.vocation === 'paladin' && <Crosshair className="h-3.5 w-3.5 text-yellow-300" />}
                  <span className="absolute -bottom-1 -right-1 rounded border border-[#c5a059]/70 bg-[#0b0f17] px-1 font-mono-num text-[8px] font-bold leading-tight text-[#f6d365]">
                    {character.level}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate font-display text-[11px] sm:text-xs font-bold text-[#f6d365] flex items-center gap-1">
                      <span className="truncate">{character.name}</span>
                      {premiumStatus?.active && (
                        <span
                          title={`Premium Active (${premiumStatus.daysRemaining}d remaining)`}
                          className="shrink-0 inline-flex items-center gap-0.5 rounded border border-amber-400/50 bg-amber-500/15 px-1 py-0 text-[8px] font-bold text-amber-300"
                        >
                          <Crown className="h-2 w-2" />
                          PREM
                        </span>
                      )}
                    </span>
                    {skull !== 'none' ? (
                      <Skull
                        className={`h-3.5 w-3.5 shrink-0 ${
                          skull === 'red'
                            ? 'text-red-500'
                            : skull === 'black'
                            ? 'text-purple-400 fill-zinc-950'
                            : 'text-white'
                        }`}
                        aria-label={`${skull} skull`}
                      />
                    ) : (
                      <span className="shrink-0 font-mono-num text-[9.5px] font-semibold text-amber-300">
                        {character.gold} gp
                      </span>
                    )}
                  </div>
                  <div className="truncate text-[9px] text-slate-400">
                    {landmarkName} ·{' '}
                    {zoneInfo.safeZone && skull === 'none' && combatLockUntil <= pvpNowMs
                      ? 'Safe'
                      : 'Open PvP'}
                    {respawnProtectedUntil > pvpNowMs
                      ? ` · Prot ${Math.max(1, Math.ceil((respawnProtectedUntil - pvpNowMs) / 1000))}s`
                      : combatLockUntil > pvpNowMs
                      ? ` · Lock ${Math.max(1, Math.ceil((combatLockUntil - pvpNowMs) / 1000))}s`
                      : ''}
                  </div>
                </div>
              </div>

              <div className="mt-1 flex items-center justify-between border-t border-slate-800/70 pt-1 text-[9px] font-mono-num text-slate-300">
                <span className="flex items-center gap-0.5">
                  <Scale className="h-2.5 w-2.5 text-slate-400" />
                  {Math.round(usedCap)}/{maxCap} oz
                </span>
                <span className="text-sky-300">Bless {character.blessings || 0}/5</span>
              </div>

              <ConditionStatusBar conditions={conditions} />
            </div>
          </HudDraggableBox>
        )}

        {(hudLayout.items.hp_bar.visible || editHudMode) && (
          <HudDraggableBox
            id="hp_bar"
            layout={hudLayout.items.hp_bar}
            editMode={editHudMode}
            selected={selectedHudId === 'hp_bar'}
            onSelect={setSelectedHudId}
            onBringToFront={handleBringToFront}
            onUpdateLayout={handleUpdateHudLayout}
            testId="hud-hp-bar"
            className={!hudLayout.items.hp_bar.visible ? 'opacity-45' : ''}
          >
            <div
              {...makeLiveDragHandlers('hp_bar', hudLayout.items.hp_bar)}
              className="er-hud-panel touch-none flex items-center gap-1 rounded-md border border-red-900/70 bg-[#0b0f17]/92 px-1.5 py-1 shadow-lg cursor-grab active:cursor-grabbing"
            >
              <GripVertical className="h-3 w-3 shrink-0 text-red-400/75" />
              <div className="relative h-4 flex-1 overflow-hidden rounded-sm bg-[#1c1013] border border-red-950/80">
                <div
                  className="h-full bg-gradient-to-r from-[#991b1b] to-[#dc2626] transition-all duration-150"
                  style={{ width: `${hpPct}%` }}
                />
                <span className="absolute inset-0 flex items-center justify-between px-1.5 font-mono-num text-[9.5px] font-bold text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)]">
                  <span>HP</span>
                  <span>
                    {Math.round(character.hp)} / {character.maxHp}
                  </span>
                </span>
              </div>
            </div>
          </HudDraggableBox>
        )}

        {(hudLayout.items.mp_bar.visible || editHudMode) && (
          <HudDraggableBox
            id="mp_bar"
            layout={hudLayout.items.mp_bar}
            editMode={editHudMode}
            selected={selectedHudId === 'mp_bar'}
            onSelect={setSelectedHudId}
            onBringToFront={handleBringToFront}
            onUpdateLayout={handleUpdateHudLayout}
            testId="hud-mp-bar"
            className={!hudLayout.items.mp_bar.visible ? 'opacity-45' : ''}
          >
            <div
              {...makeLiveDragHandlers('mp_bar', hudLayout.items.mp_bar)}
              className="er-hud-panel touch-none flex items-center gap-1 rounded-md border border-sky-900/70 bg-[#0b0f17]/92 px-1.5 py-1 shadow-lg cursor-grab active:cursor-grabbing"
            >
              <GripVertical className="h-3 w-3 shrink-0 text-sky-400/75" />
              <div className="relative h-4 flex-1 overflow-hidden rounded-sm bg-[#0f1829] border border-sky-950/80">
                <div
                  className="h-full bg-gradient-to-r from-[#0369a1] to-[#0284c7] transition-all duration-150"
                  style={{ width: `${mpPct}%` }}
                />
                <span className="absolute inset-0 flex items-center justify-between px-1.5 font-mono-num text-[9.5px] font-bold text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)]">
                  <span>MP</span>
                  <span>
                    {Math.round(character.mp)} / {character.maxMp}
                  </span>
                </span>
              </div>
            </div>
          </HudDraggableBox>
        )}

        {(hudLayout.items.xp_bar.visible || editHudMode) && (
          <HudDraggableBox
            id="xp_bar"
            layout={hudLayout.items.xp_bar}
            editMode={editHudMode}
            selected={selectedHudId === 'xp_bar'}
            onSelect={setSelectedHudId}
            onBringToFront={handleBringToFront}
            onUpdateLayout={handleUpdateHudLayout}
            testId="hud-xp-bar"
            className={!hudLayout.items.xp_bar.visible ? 'opacity-45' : ''}
          >
            <div
              {...makeLiveDragHandlers('xp_bar', hudLayout.items.xp_bar)}
              className="er-hud-panel touch-none flex items-center gap-1 rounded-md border border-[#c5a059]/45 bg-[#0b0f17]/92 px-1.5 py-1 shadow-lg cursor-grab active:cursor-grabbing"
            >
              <GripVertical className="h-3 w-3 shrink-0 text-[#c5a059]/75" />
              <div className="relative h-4 flex-1 overflow-hidden rounded-sm bg-[#161a24] border border-amber-950/70">
                <div
                  className="h-full bg-gradient-to-r from-[#b88934] to-[#f6d365] transition-all duration-200"
                  style={{ width: `${xpPct}%` }}
                />
                <span className="absolute inset-0 flex items-center justify-between px-1.5 font-mono-num text-[9px] font-bold text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)]">
                  <span>Lv.{character.level} EXP</span>
                  <span data-testid="hud-xp-percent" className="text-[#fde68a]">
                    {xpPct.toFixed(1)}%
                  </span>
                </span>
              </div>
            </div>
          </HudDraggableBox>
        )}

        <FoodBarHud
          enteredWorld={enteredWorld}
          feedSyncAnchor={feedSyncAnchor}
          totalFoodCount={totalFoodCount}
          eatButtonPulse={eatButtonPulse}
          layout={hudLayout.items.food_bar}
          editMode={editHudMode}
          selected={selectedHudId === 'food_bar'}
          onSelect={setSelectedHudId}
          onBringToFront={handleBringToFront}
          onUpdateLayout={handleUpdateHudLayout}
          dragHandlers={foodDragHandlers}
          onEatClick={handleFoodEatClick}
          onLowFoodWarning={handleLowFoodWarning}
        />
      </>
    );
  }, [
    enteredWorld,
    hudLayout.items.hero_status,
    hudLayout.items.hp_bar,
    hudLayout.items.mp_bar,
    hudLayout.items.xp_bar,
    hudLayout.items.food_bar,
    editHudMode,
    selectedHudId,
    handleBringToFront,
    handleUpdateHudLayout,
    makeLiveDragHandlers,
    character.vocation,
    character.level,
    character.name,
    character.gold,
    character.blessings,
    character.hp,
    character.maxHp,
    character.mp,
    character.maxMp,
    premiumStatus?.active,
    premiumStatus?.daysRemaining,
    skull,
    landmarkName,
    zoneInfo.safeZone,
    combatLockUntil,
    respawnProtectedUntil,
    pvpNowMs,
    usedCap,
    maxCap,
    conditions,
    hpPct,
    mpPct,
    xpPct,
    feedSyncAnchor,
    totalFoodCount,
    eatButtonPulse,
    foodDragHandlers,
    handleFoodEatClick,
    handleLowFoodWarning,
  ]);

  const hudTopActionsElement = useMemo(() => {
    if (!enteredWorld || !(hudLayout.items.top_actions.visible || editHudMode)) return null;
    return (
      <HudDraggableBox
        id="top_actions"
        layout={hudLayout.items.top_actions}
        editMode={editHudMode}
        selected={selectedHudId === 'top_actions'}
        onSelect={setSelectedHudId}
        onBringToFront={handleBringToFront}
        onUpdateLayout={handleUpdateHudLayout}
        testId="hud-top-actions"
        className={!hudLayout.items.top_actions.visible ? 'opacity-45' : ''}
      >
        <div
          {...makeLiveDragHandlers('top_actions', hudLayout.items.top_actions)}
          className="er-hud-panel touch-none flex items-center gap-1 rounded-lg border border-[#c5a059]/45 bg-[#0b0f17]/92 p-1 shadow-[0_8px_20px_rgba(0,0,0,0.65)] max-w-[208px] sm:max-w-[456px] lg:max-w-none cursor-grab active:cursor-grabbing"
        >
          <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#c5a059]/70" />
          <div className="grid grid-cols-7 sm:flex sm:flex-nowrap items-center gap-0.5 lg:gap-1">
            <button
              type="button"
              data-testid="hud-win-btn-equipment"
              aria-label="Equipment Window"
              title="Equipment Window"
              onClick={() => toggleHudWindow('win_equipment')}
              className={`flex h-6 w-6 sm:h-7 sm:w-7 lg:h-8 lg:w-8 items-center justify-center rounded-md border transition-colors ${
                hudLayout.items.win_equipment?.open
                  ? 'border-[#f6d365] bg-[#2a2112] text-[#f6d365]'
                  : 'border-slate-700/80 bg-[#121824] text-amber-300 hover:border-[#c5a059]'
              }`}
            >
              <Shield className="h-3 w-3 sm:h-3.5 sm:w-3.5 lg:h-4 lg:w-4" />
            </button>
            <button
              type="button"
              data-testid="hud-win-btn-backpack"
              aria-label="Backpack Window"
              title="Backpack Window [B]"
              onClick={() => toggleHudWindow('win_backpack')}
              className={`flex h-6 w-6 sm:h-7 sm:w-7 lg:h-8 lg:w-8 items-center justify-center rounded-md border transition-colors ${
                hudLayout.items.win_backpack?.open || hudLayout.items.win_inventory?.open
                  ? 'border-[#f6d365] bg-[#2a2112] text-[#f6d365]'
                  : 'border-slate-700/80 bg-[#121824] text-[#f6d365] hover:border-[#c5a059]'
              }`}
            >
              <Backpack className="h-3 w-3 sm:h-3.5 sm:w-3.5 lg:h-4 lg:w-4" />
            </button>
            <button
              type="button"
              data-testid="hud-win-btn-skills"
              aria-label="Skills and Spells Window"
              title="Skills & Spells [K]"
              onClick={() => toggleHudWindow('win_skills')}
              className={`flex h-6 w-6 sm:h-7 sm:w-7 lg:h-8 lg:w-8 items-center justify-center rounded-md border transition-colors ${
                hudLayout.items.win_skills?.open
                  ? 'border-[#f6d365] bg-[#2a2112] text-[#f6d365]'
                  : 'border-slate-700/80 bg-[#121824] text-orange-300 hover:border-[#c5a059]'
              }`}
            >
              <Swords className="h-3 w-3 sm:h-3.5 sm:w-3.5 lg:h-4 lg:w-4" />
            </button>
            <button
              type="button"
              data-testid="hud-win-btn-quests"
              aria-label="Quest Log Window"
              title="Quests [L]"
              onClick={() => toggleHudWindow('win_quests')}
              className={`flex h-6 w-6 sm:h-7 sm:w-7 lg:h-8 lg:w-8 items-center justify-center rounded-md border transition-colors ${
                hudLayout.items.win_quests?.open
                  ? 'border-[#f6d365] bg-[#2a2112] text-[#f6d365]'
                  : 'border-slate-700/80 bg-[#121824] text-amber-200 hover:border-[#c5a059]'
              }`}
            >
              <ScrollText className="h-3 w-3 sm:h-3.5 sm:w-3.5 lg:h-4 lg:w-4" />
            </button>
            <button
              type="button"
              data-testid="hud-win-btn-shop"
              aria-label="Eldoria Shop"
              title="Shop"
              onClick={() => toggleHudWindow('win_shop')}
              className={`flex h-6 w-6 sm:h-7 sm:w-7 lg:h-8 lg:w-8 items-center justify-center rounded-md border transition-colors ${
                hudLayout.items.win_shop?.open
                  ? 'border-emerald-400 bg-emerald-950/50 text-emerald-200'
                  : 'border-slate-700/80 bg-[#121824] text-emerald-300 hover:border-emerald-400'
              }`}
            >
              <ShoppingBag className="h-3 w-3 sm:h-3.5 sm:w-3.5 lg:h-4 lg:w-4" />
            </button>
            <button
              type="button"
              data-testid="hud-win-btn-vault"
              aria-label="Bank and Depot Vault"
              title="Bank & Depot Vault"
              onClick={() => toggleHudWindow('win_vault')}
              className={`flex h-6 w-6 sm:h-7 sm:w-7 lg:h-8 lg:w-8 items-center justify-center rounded-md border transition-colors ${
                hudLayout.items.win_vault?.open
                  ? 'border-amber-400 bg-amber-950/50 text-amber-200'
                  : 'border-slate-700/80 bg-[#121824] text-amber-300 hover:border-amber-400'
              }`}
            >
              <Vault className="h-3 w-3 sm:h-3.5 sm:w-3.5 lg:h-4 lg:w-4" />
            </button>
            <button
              type="button"
              data-testid="hud-win-btn-social"
              aria-label="Social, Party and Guilds"
              title="Social & Guilds"
              onClick={() => toggleHudWindow('win_social')}
              className={`relative flex h-6 w-6 sm:h-7 sm:w-7 lg:h-8 lg:w-8 items-center justify-center rounded-md border transition-colors ${
                hudLayout.items.win_social?.open
                  ? 'border-sky-400 bg-sky-950/50 text-sky-200'
                  : 'border-slate-700/80 bg-[#121824] text-sky-300 hover:border-sky-400'
              }`}
            >
              <Users className="h-3 w-3 sm:h-3.5 sm:w-3.5 lg:h-4 lg:w-4" />
              <span className="absolute -bottom-0.5 right-0.5 font-mono-num text-[7.5px] font-bold text-sky-200">
                {onlinePlayers.length}
              </span>
            </button>
            <button
              type="button"
              data-testid="hud-win-btn-settings"
              aria-label="Settings and Graphics"
              title="Settings & Graphics"
              onClick={() => toggleHudWindow('win_settings')}
              className={`flex h-6 w-6 sm:h-7 sm:w-7 lg:h-8 lg:w-8 items-center justify-center rounded-md border transition-colors ${
                hudLayout.items.win_settings?.open
                  ? 'border-[#f6d365] bg-[#2a2112] text-[#f6d365]'
                  : 'border-slate-700/80 bg-[#121824] text-slate-300 hover:border-[#c5a059]'
              }`}
            >
              <Settings className="h-3 w-3 sm:h-3.5 sm:w-3.5 lg:h-4 lg:w-4" />
            </button>
            <button
              type="button"
              data-testid="hud-conn-test-btn"
              aria-label="Connection & Wi-Fi Diagnostics"
              title={
                rtMetrics.mode === 'http_fallback'
                  ? `HTTP Wi-Fi Fallback · ${rtMetrics.pingMs}ms`
                  : rtMetrics.connected
                  ? `Connected (${rtMetrics.mode.toUpperCase()}) · ${rtMetrics.pingMs}ms`
                  : 'Connection & Wi-Fi Diagnostics'
              }
              onClick={() => setConnTestOpen(true)}
              className={`flex h-6 w-6 sm:h-7 sm:w-7 lg:h-8 lg:w-8 items-center justify-center rounded-md border transition-colors ${
                rtMetrics.mode === 'http_fallback'
                  ? 'border-amber-400/70 bg-amber-950/45 text-amber-300'
                  : rtMetrics.connected
                  ? 'border-emerald-500/50 bg-[#0b1714] text-emerald-300 hover:border-emerald-400'
                  : 'border-red-500/60 bg-[#221014] text-red-300'
              }`}
            >
              <Wifi className="h-3 w-3 sm:h-3.5 sm:w-3.5 lg:h-4 lg:w-4" />
            </button>
            <button
              type="button"
              data-testid="edit-hud-toggle-btn"
              aria-label="Customize HUD Layout"
              title="Customize HUD Layout (Drag & Resize)"
              onClick={handleToggleEditHud}
              className={`flex h-6 w-6 sm:h-7 sm:w-7 lg:h-8 lg:w-8 items-center justify-center rounded-md border transition-colors ${
                editHudMode
                  ? 'border-[#f6d365] bg-[#b8914c] text-[#0b0f17]'
                  : 'border-[#c5a059]/60 bg-[#1d1912] text-[#f6d365] hover:border-[#f6d365]'
              }`}
            >
              <Sliders className="h-3 w-3 sm:h-3.5 sm:w-3.5 lg:h-4 lg:w-4" />
            </button>
            <button
              type="button"
              data-testid="in-game-save-btn"
              aria-label="Save Character Progress"
              title={`Save Progress (${wsConnected ? saveStatus : 'Reconnecting...'})`}
              onClick={() => void handleSaveProgressNow()}
              className="flex h-6 w-6 sm:h-7 sm:w-7 lg:h-8 lg:w-8 items-center justify-center rounded-md border border-emerald-500/45 bg-[#0b1714] text-emerald-300 hover:border-emerald-400 active:scale-95"
            >
              <Save className="h-3 w-3 sm:h-3.5 sm:w-3.5 lg:h-4 lg:w-4" />
            </button>
            <button
              type="button"
              data-testid="in-game-portal-btn"
              aria-label="Return to Official Portal"
              title="Return to Official Portal"
              onClick={() => void handleExitWorldToPortal('/')}
              className="flex h-6 w-6 sm:h-7 sm:w-7 lg:h-8 lg:w-8 items-center justify-center rounded-md border border-slate-700/80 bg-[#121824] text-[#f6d365] hover:border-[#f6d365]"
            >
              <Globe className="h-3 w-3 sm:h-3.5 sm:w-3.5 lg:h-4 lg:w-4" />
            </button>
            <button
              type="button"
              data-testid="toggle-fullscreen-btn"
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              onClick={toggleFullscreen}
              className="flex h-6 w-6 sm:h-7 sm:w-7 lg:h-8 lg:w-8 items-center justify-center rounded-md border border-slate-700/80 bg-[#121824] text-slate-300 hover:border-[#c5a059] hover:text-[#f6d365]"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3 w-3 sm:h-3.5 sm:w-3.5 lg:h-4 lg:w-4" />
              ) : (
                <Maximize2 className="h-3 w-3 sm:h-3.5 sm:w-3.5 lg:h-4 lg:w-4" />
              )}
            </button>
            <button
              type="button"
              data-testid="toggle-hud-visibility-btn"
              aria-label={hudMinimalHidden ? 'Show HUD panels' : 'Hide HUD panels'}
              title={hudMinimalHidden ? 'Show HUD Panels' : 'Quick Hide HUD Panels'}
              onClick={() => setHudMinimalHidden((prev) => !prev)}
              className={`er-hud-btn flex h-6 w-6 sm:h-7 sm:w-7 lg:h-8 lg:w-8 items-center justify-center rounded-md border transition-colors ${
                hudMinimalHidden
                  ? 'border-[#f6d365] bg-[#2a2112] text-[#f6d365]'
                  : 'text-[#e4be6d] hover:text-[#f6d365]'
              }`}
            >
              {hudMinimalHidden ? (
                <Eye className="h-3 w-3 sm:h-3.5 sm:w-3.5 lg:h-4 lg:w-4" />
              ) : (
                <EyeOff className="h-3 w-3 sm:h-3.5 sm:w-3.5 lg:h-4 lg:w-4" />
              )}
            </button>
          </div>
        </div>
      </HudDraggableBox>
    );
  }, [
    enteredWorld,
    hudLayout.items.top_actions,
    hudLayout.items.win_equipment?.open,
    hudLayout.items.win_backpack?.open,
    hudLayout.items.win_inventory?.open,
    hudLayout.items.win_skills?.open,
    hudLayout.items.win_quests?.open,
    hudLayout.items.win_shop?.open,
    hudLayout.items.win_vault?.open,
    hudLayout.items.win_social?.open,
    hudLayout.items.win_settings?.open,
    editHudMode,
    selectedHudId,
    handleBringToFront,
    handleUpdateHudLayout,
    makeLiveDragHandlers,
    toggleHudWindow,
    onlinePlayers.length,
    rtMetrics.mode,
    rtMetrics.connected,
    rtMetrics.pingMs,
    handleToggleEditHud,
    wsConnected,
    saveStatus,
    handleSaveProgressNow,
    handleExitWorldToPortal,
    isFullscreen,
    toggleFullscreen,
    hudMinimalHidden,
  ]);

  const hudChatWindowElement = useMemo(() => {
    if (!enteredWorld || !(hudLayout.items.chat_window.visible || editHudMode)) return null;
    return (
      <HudDraggableBox
        id="chat_window"
        layout={hudLayout.items.chat_window}
        editMode={editHudMode}
        selected={selectedHudId === 'chat_window'}
        onSelect={setSelectedHudId}
        onBringToFront={handleBringToFront}
        onUpdateLayout={handleUpdateHudLayout}
        testId="hud-chat-window"
        className={!hudLayout.items.chat_window.visible ? 'opacity-45' : ''}
      >
        <div className="er-hud-panel flex flex-col rounded-xl border border-[#b8914c]/45 bg-[#0d121a]/92 shadow-[0_8px_24px_rgba(0,0,0,0.65)] overflow-hidden">
          <div
            {...makeLiveDragHandlers('chat_window', hudLayout.items.chat_window)}
            className="touch-none flex items-center justify-between gap-1.5 border-b border-slate-800/90 px-2 py-1 text-[11px] cursor-grab active:cursor-grabbing"
          >
            <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto">
              <GripVertical className="h-3 w-3 shrink-0 text-[#c5a059]/70" />
              <MessageSquare className="h-3 w-3 shrink-0 text-[#f6d365]" />
              {(['local', 'trade', 'global', 'party', 'guild'] as const).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setChatChannel(ch)}
                  className={`capitalize font-semibold px-1 rounded ${
                    chatChannel === ch
                      ? 'bg-[#2a2112] text-[#f6d365]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {ch}
                </button>
              ))}
            </div>
            <button
              type="button"
              data-testid="chat-window-toggle-btn"
              aria-label={hudLayout.items.chat_window.minimized ? 'Expand chat' : 'Minimize chat'}
              onClick={() =>
                handleUpdateHudLayout('chat_window', {
                  minimized: !hudLayout.items.chat_window.minimized,
                })
              }
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#151e2c] text-slate-300 hover:text-white"
            >
              {hudLayout.items.chat_window.minimized ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          {!hudLayout.items.chat_window.minimized && (
            <>
              <div
                style={{
                  height: Math.max(70, (hudLayout.items.chat_window.h ?? 150) - 72),
                  touchAction: 'pan-y',
                }}
                className="overflow-y-auto px-2.5 py-1.5 space-y-0.5 text-[11px] leading-snug"
              >
                {chatMessages.slice(-24).map((m) => (
                  <div key={m.id} className="break-words">
                    <span
                      className={
                        m.channel === 'combat'
                          ? 'text-red-300'
                          : m.channel === 'party'
                          ? 'text-sky-300'
                          : m.channel === 'guild'
                          ? 'text-emerald-300'
                          : m.channel === 'trade'
                          ? 'text-amber-200'
                          : m.channel === 'system'
                          ? 'text-amber-300'
                          : m.isSpellWords
                          ? 'text-orange-300 font-semibold'
                          : 'text-slate-200'
                      }
                    >
                      <strong>{m.sender}:</strong> {m.text}
                    </span>
                  </div>
                ))}
              </div>
              <form onSubmit={handleSendChat} className="flex border-t border-slate-800">
                <input
                  type="text"
                  maxLength={180}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={`Say in ${chatChannel} or cast exura...`}
                  className="min-w-0 flex-1 bg-transparent px-2.5 py-1.5 text-xs text-white outline-none"
                />
                <button
                  type="submit"
                  aria-label="Send message"
                  className="px-3 text-[#f6d365] hover:bg-slate-800"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            </>
          )}
        </div>
      </HudDraggableBox>
    );
  }, [
    enteredWorld,
    hudLayout.items.chat_window,
    editHudMode,
    selectedHudId,
    handleBringToFront,
    handleUpdateHudLayout,
    makeLiveDragHandlers,
    chatChannel,
    chatMessages,
    chatInput,
    handleSendChat,
  ]);

  const hudBottomSpellControlsElement = useMemo(() => {
    if (!enteredWorld) return null;
    return (
      <>
        <div
          {...makeLiveDragHandlers('action_bar', hudLayout.items.action_bar)}
          className="touch-none flex items-center gap-1 rounded-lg border border-[#c5a059]/35 bg-[#0b0f17]/90 px-1.5 py-0.5 shadow-md cursor-grab active:cursor-grabbing"
        >
          <GripVertical className="h-3 w-3 shrink-0 text-[#c5a059]/70" />
          <button
            type="button"
            title={chaseMode === 'follow' ? 'Follow Target (tap for Stand)' : 'Stand Ground (tap for Follow)'}
            onClick={() => updateChaseMode(chaseMode === 'follow' ? 'stand' : 'follow')}
            className={`flex h-6 items-center gap-0.5 rounded px-1.5 text-[9.5px] font-bold transition-colors ${
              chaseMode === 'follow'
                ? 'bg-emerald-500/90 text-[#06150e]'
                : 'bg-amber-500/90 text-[#0b0f17]'
            }`}
          >
            {chaseMode === 'follow' ? <Footprints className="h-3 w-3" /> : <Shield className="h-3 w-3" />}
            <span className="hidden sm:inline">{chaseMode === 'follow' ? 'Follow' : 'Stand'}</span>
          </button>
          <button
            type="button"
            title={autoTargetNext ? 'Auto-target next monster ON' : 'Auto-target next monster OFF'}
            onClick={() => updateAutoTargetNext(!autoTargetNext)}
            className={`flex h-6 items-center gap-0.5 rounded px-1.5 text-[9.5px] font-bold transition-colors ${
              autoTargetNext
                ? 'border border-[#f6d365]/60 bg-[#241e11] text-[#f6d365]'
                : 'bg-[#151d2b] text-slate-400'
            }`}
          >
            <Crosshair className="h-3 w-3" />
            <span className="hidden sm:inline">Auto</span>
          </button>
          <button
            type="button"
            data-testid="move-place-mode-btn"
            title={
              movePlaceMode
                ? movePlaceSelectedBagId
                  ? 'Move/Place ON: tap any ground tile to place item'
                  : 'Move/Place ON: tap a ground item to move it'
                : 'Toggle Move/Place mode to arrange items on ground or in houses'
            }
            onClick={() => {
              const next = !movePlaceMode;
              setMovePlaceMode(next);
              setMovePlaceSelectedBagId(null);
              engineRef.current?.setMovePlaceMode(next);
            }}
            className={`flex h-6 items-center gap-0.5 rounded px-1.5 text-[9.5px] font-bold transition-colors ${
              movePlaceMode
                ? 'bg-emerald-500/90 text-[#051810] ring-1 ring-emerald-300/70'
                : 'bg-[#151d2b] text-slate-300 hover:text-white'
            }`}
          >
            <Move className="h-3 w-3" />
            <span className="hidden sm:inline">Move</span>
          </button>
          <button
            type="button"
            data-testid="hud-perf-toggle-btn"
            title="Toggle FPS & Performance Overlay"
            aria-label="Toggle performance overlay"
            onClick={handleTogglePerfMonitor}
            className={`flex h-6 items-center gap-0.5 rounded px-1.5 text-[9.5px] font-bold transition-colors ${
              showPerfMonitor
                ? 'bg-[#b8914c] text-[#0d1117]'
                : 'bg-[#151d2b] text-emerald-300 hover:text-white'
            }`}
          >
            <Activity className="h-3 w-3" />
            <span>FPS</span>
          </button>
          <button
            type="button"
            data-testid="target-next-btn"
            onClick={targetNearestMonster}
            aria-label="Target nearest monster"
            className="flex h-6 items-center gap-0.5 rounded border border-[#c5a059]/45 bg-[#121926] px-1.5 text-[9.5px] font-semibold text-slate-200 hover:border-[#f6d365]"
          >
            <Crosshair className="h-3 w-3 text-[#f6d365]" />
            <span>Next</span>
          </button>
        </div>

        <div className="flex items-end gap-1 sm:gap-1.5">
          <SpellActionStrip
            vocationSpells={vocationSpells}
            level={character.level}
            mp={character.mp}
            spellCooldowns={spellCooldowns}
            groupCooldowns={groupCooldowns}
            serverClockOffsetMs={serverClockOffsetMs}
            queuedSpellId={queuedSpellId}
            onCastSpell={handleCastSpell}
            onQuickHeal={handleQuickHeal}
          />

          <button
            type="button"
            data-testid="primary-attack-btn"
            onTouchStart={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => {
              if (!autoAttack && targetId) soundEngine.playWeaponDraw();
              sendWs({ type: 'toggle_attack' });
            }}
            aria-label="Toggle auto attack"
            className={`flex h-[54px] w-[54px] sm:h-[60px] sm:w-[60px] shrink-0 flex-col items-center justify-center rounded-full border-2 shadow-[0_6px_20px_rgba(0,0,0,0.75)] transition-colors active:scale-95 touch-manipulation select-none ${
              autoAttack
                ? 'border-red-300 bg-gradient-to-b from-[#dc2626] to-[#7f1d1d] text-white'
                : 'border-[#f6d365] bg-gradient-to-b from-[#3d211c] to-[#1e100d] text-[#f6d365]'
            }`}
          >
            <Swords className="h-5 w-5" />
            <span className="mt-0.5 text-[9px] font-bold leading-none">
              {autoAttack ? 'AUTO' : 'ATK'}
            </span>
          </button>
        </div>
      </>
    );
  }, [
    enteredWorld,
    hudLayout.items.action_bar,
    makeLiveDragHandlers,
    chaseMode,
    updateChaseMode,
    autoTargetNext,
    updateAutoTargetNext,
    movePlaceMode,
    movePlaceSelectedBagId,
    showPerfMonitor,
    handleTogglePerfMonitor,
    targetNearestMonster,
    vocationSpells,
    character.level,
    character.mp,
    spellCooldowns,
    groupCooldowns,
    serverClockOffsetMs,
    queuedSpellId,
    handleCastSpell,
    handleQuickHeal,
    autoAttack,
    targetId,
    sendWs,
  ]);

  return (
    <div
      className={
        showingWebsite
          ? 'relative min-h-screen w-full bg-[#090c12]'
          : 'relative h-screen w-screen overflow-hidden bg-[#0d1117]'
      }
    >
      {/* Isolated Full-Bleed Three.js 3D Canvas Container */}
      <div
        ref={canvasMountRef}
        className={
          showingWebsite || webglFallback2D
            ? 'fixed inset-0 z-0 h-full w-full pointer-events-none opacity-0'
            : 'fixed inset-0 z-0 h-full w-full'
        }
      />

      {/* Playable 2D Tactical Canvas Fallback when WebGL is slow or unavailable */}
      {webglFallback2D && !showingWebsite && (
        <Tactical2DFallback
          enteredWorld={enteredWorld}
          selfId={selfId}
          playerX={selfTransform.x}
          playerZ={selfTransform.z}
          playerRotY={selfTransform.rotY}
          playerFloor={playerFloor}
          playerName={character.name}
          playerHp={character.hp}
          playerMaxHp={character.maxHp}
          players={onlinePlayers}
          monsters={monsters}
          lootBags={lootBags}
          targetId={targetId}
          activeWalkPath={activeWalkPath}
          serverClockOffsetMs={serverClockOffsetMs}
          dayNightCycleSeconds={dayNightCycleSec}
          onMove={(x, z, rotY, moving, seq) =>
            callbacksRef.current.onMove(x, z, rotY, moving, seq)
          }
          onGroundClick={(x, z) => callbacksRef.current.onGroundClick(x, z)}
          onSelectEntity={(type, id, startAttack) =>
            callbacksRef.current.onSelectEntity(type, id, startAttack)
          }
        />
      )}

      {(webglFallback2D || engineError) && !showingWebsite && !fallbackBannerDismissed && (
        <div
          role="status"
          data-testid="webgl-fallback-banner"
          className="fixed inset-x-4 top-3 z-50 mx-auto flex max-w-lg items-center justify-between gap-3 rounded-lg border border-amber-500/50 bg-[#17120c]/95 px-3.5 py-2 text-xs text-amber-100 shadow-xl"
        >
          <div className="min-w-0">
            <span className="font-semibold text-amber-300">2D Tactical Mode</span>
            <span className="ml-2 text-amber-100/85">
              {engineError || '3D WebGL paused on slow graphics; game remains playable.'}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setEngineError(null);
                setFallbackBannerDismissed(false);
                setWebglFallback2D(false);
                setEngineRetryNonce((n) => n + 1);
              }}
              className="rounded border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/30"
            >
              Retry 3D
            </button>
            <button
              type="button"
              aria-label="Dismiss renderer notice"
              onClick={() => setFallbackBannerDismissed(true)}
              className="rounded p-0.5 text-amber-200/70 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <OfflineIndicator />

      {/* Isolated 2D Projected Nameplates, Combat Floaters & Quest Arrows (decoupled from App state) */}
      <WorldOverlayLayer engineRef={engineRef} active={enteredWorld && !webglFallback2D} />

      {/* Optional Lightweight Performance Monitor Overlay (F3 or Config drawer) */}
      <PerfMonitorOverlay
        engineRef={engineRef}
        visible={(showPerfMonitor || editHudMode) && !showingWebsite}
        layout={hudLayout.items.perf_overlay}
        editMode={editHudMode}
        selected={selectedHudId === 'perf_overlay'}
        onSelect={setSelectedHudId}
        onBringToFront={handleBringToFront}
        onUpdateLayout={handleUpdateHudLayout}
      />

      {/* Official Eternal Realms Multi-Page MMORPG Website Portal */}
      {showingWebsite && (
        <div className="relative z-40 w-full">
          <PortalShell
            currentPath={routePath}
            account={portalAccount}
            playersOnline={realmSummary?.playersOnline ?? null}
            worldName={realmSummary?.worldName || 'Eldoria'}
            onNavigate={navigateTo}
            onOpenConnectionTest={() => setConnTestOpen(true)}
            onPlayNow={() => {
              if (portalCharacters.length > 0) {
                handlePlayAccountCharacter(portalCharacters[0].id);
              } else {
                navigateTo('/play');
              }
            }}
          >
            <Suspense
              fallback={
                <div className="mx-auto max-w-5xl px-6 py-16 text-center text-sm text-[#a69d8e]">
                  Loading realm records...
                </div>
              }
            >
              {renderPortalRoute()}
            </Suspense>
          </PortalShell>
        </div>
      )}

      {/* Character Creation / Account Character / Cloud Sign-In Entry Overlay (/play) */}
      {!enteredWorld && viewMode === 'game' && (
        <CharacterEntryOverlay
          user={user}
          authLoading={authLoading}
          savedCharacter={savedCharacter}
          cloudCharacters={cloudCharacters}
          accountCharacters={portalCharacters}
          guestCharacters={guestCharacters}
          initialVocation={websiteVocation}
          authError={authError}
          graphicsQuality={graphicsQuality}
          onEnableLowGraphics={handleEnableLowGraphics}
          onOpenConnectionTest={() => setConnTestOpen(true)}
          rtMode={rtMetrics.mode}
          onPreviewVocation={(voc, app, eq) => {
            setPreviewVocation(voc);
            if (app) setPreviewAppearance(app);
            setPreviewEquipment(eq);
          }}
          onBackToWebsite={() => navigateTo('/')}
          onGoogleSignIn={async () => {
            setAuthError(null);
            try {
              await signInWithGoogle();
            } catch (err) {
              setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed');
            }
          }}
          onEmailSignIn={async (email, pass) => {
            setAuthError(null);
            try {
              await signInWithEmail(email, pass);
            } catch (err) {
              setAuthError(err instanceof Error ? err.message : 'Email sign-in failed');
              throw err;
            }
          }}
          onEmailSignUp={async (email, pass) => {
            setAuthError(null);
            try {
              await signUpWithEmail(email, pass);
            } catch (err) {
              setAuthError(err instanceof Error ? err.message : 'Email sign-up failed');
              throw err;
            }
          }}
          onSignOut={async () => {
            await handlePortalLogout();
          }}
          onSelectAccountCharacter={handlePlayAccountCharacter}
          onSelectGuestCharacter={handleSelectGuestCharacter}
          onEnterWorld={handleEnterWorld}
        />
      )}

      {connTestOpen && (
        <Suspense fallback={null}>
          <ConnectionTestModal
            open={connTestOpen}
            onClose={() => setConnTestOpen(false)}
            metrics={rtMetrics}
            onRunTest={() =>
              getRtClient().runConnectionTest({
                clientFps: engineRef.current ? engineRef.current.getPerfSnapshot().fps : null,
              })
            }
            onToggleHttpFallback={(enabled) => getRtClient().setForceHttpFallback(enabled)}
            graphicsQuality={graphicsQuality}
            onEnableLowGraphics={handleEnableLowGraphics}
            fpsEstimate={engineRef.current ? engineRef.current.getPerfSnapshot().fps : null}
          />
        </Suspense>
      )}

      {/* Active Customizable Desktop & Mobile MMORPG HUD */}
      {enteredWorld && (
        <UniversalDragProvider
          character={character}
          selfId={selfId}
          nearDepot={nearDepot}
          trade={trade}
          callbacksRef={universalDragCallbacksRef}
        >
          <GroundDragBridge bridgeRef={externalDragBridgeRef} />
          {hudMinimalHidden && !editHudMode && (
            <button
              type="button"
              data-testid="restore-hud-btn"
              aria-label="Show HUD panels"
              onClick={() => setHudMinimalHidden(false)}
              className="er-hud-panel pointer-events-auto fixed right-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[85] flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#c5a059]/75 px-3 py-1.5 font-display text-xs font-bold text-[#f6d365] active:scale-95"
            >
              <Eye className="h-4 w-4" />
              <span>Show HUD</span>
            </button>
          )}
          <div className={hudMinimalHidden && !editHudMode ? 'hidden' : 'contents'}>
          {/* 1-4b. MEMOIZED HERO STATUS, HP/MP/XP & FOOD BARS */}
          {hudStatusAndBarsElement}

          {/* 5. SELECTED TARGET FRAME (Independently Draggable) */}
          {(targetInfo !== null || editHudMode) &&
            (hudLayout.items.target_frame.visible || editHudMode) && (
              <HudDraggableBox
                id="target_frame"
                layout={hudLayout.items.target_frame}
                editMode={editHudMode}
                selected={selectedHudId === 'target_frame'}
                onSelect={setSelectedHudId}
                onBringToFront={handleBringToFront}
                onUpdateLayout={handleUpdateHudLayout}
                testId="target-hud-frame"
                className={!hudLayout.items.target_frame.visible ? 'opacity-45' : ''}
              >
                {targetInfo ? (
                  <div className="flex flex-col rounded-lg border border-red-500/60 bg-[#160d11]/94 px-2.5 py-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.75)]">
                    <div
                      {...makeLiveDragHandlers('target_frame', hudLayout.items.target_frame)}
                      className="touch-none flex items-center justify-between gap-1.5 cursor-grab active:cursor-grabbing"
                    >
                      <span className="flex items-center gap-1 truncate font-display text-[11px] sm:text-xs font-bold text-red-200">
                        <GripVertical className="h-3 w-3 shrink-0 text-red-400/70" />
                        {targetInfo.isPlayer && targetInfo.skull !== 'none' && (
                          <Skull
                            className={`h-3 w-3 shrink-0 ${
                              targetInfo.skull === 'red'
                                ? 'text-red-500'
                                : targetInfo.skull === 'black'
                                ? 'text-purple-400 fill-zinc-950'
                                : 'text-white'
                            }`}
                          />
                        )}
                        <span className="truncate">{targetInfo.name}</span>
                        <span className="font-mono-num text-[9.5px] text-red-300/85">
                          Lv.{targetInfo.level}
                        </span>
                      </span>
                      <button
                        type="button"
                        data-testid="clear-target-btn"
                        aria-label="Stop and clear target"
                        title="[Esc] Stop attacking & clear target"
                        onClick={clearTarget}
                        className="rounded px-1 text-slate-400 hover:text-white touch-manipulation"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="relative mt-1 h-3 w-full overflow-hidden rounded-sm bg-black/75 border border-red-950">
                      <div
                        className="h-full bg-gradient-to-r from-[#b91c1c] to-[#ef4444] transition-all duration-100"
                        style={{
                          width: `${Math.round((targetInfo.hp / Math.max(1, targetInfo.maxHp)) * 100)}%`,
                        }}
                      />
                      <span className="absolute inset-0 flex items-center justify-center font-mono-num text-[9px] font-bold text-white">
                        {targetInfo.hp}/{targetInfo.maxHp}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[9.5px] font-mono-num text-slate-300">
                      <span>{targetInfo.dist.toFixed(1)}m</span>
                      <span className={autoAttack ? 'text-amber-300 font-semibold' : 'text-slate-400'}>
                        {autoAttack ? (chaseMode === 'follow' ? 'Chasing' : 'Standing') : 'Locked (Space)'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-red-400/60 bg-[#160d11]/85 px-2.5 py-2 text-center text-[10px] font-semibold text-red-200">
                    Target Frame Preview
                  </div>
                )}
              </HudDraggableBox>
            )}

          {/* 6. TOP QUICK MENU & MULTI-WINDOW TOGGLES (memoized) */}
          {hudTopActionsElement}

          {/* 7. REAL-TIME DRAGGABLE & RESIZABLE MINIMAP */}
          <MinimapOverlay
            characterId={selfId || character.id}
            playerX={selfTransform.x}
            playerZ={selfTransform.z}
            playerFloor={playerFloor}
            playerRotY={selfTransform.rotY}
            currentZone={character.zone}
            players={onlinePlayers}
            monsters={monsters}
            lootBags={lootBags}
            party={party}
            targetId={targetId}
            activeWalkPath={activeWalkPath}
            questTarget={activeQuestTarget}
            worldMapOpen={worldMapOpen}
            onSetWorldMapOpen={setWorldMapOpen}
            onWalkTo={handleMapWalk}
            onCancelWalk={handleCancelWalk}
            layout={hudLayout.items.minimap}
            editMode={editHudMode}
            selected={selectedHudId === 'minimap'}
            onSelect={setSelectedHudId}
            onBringToFront={handleBringToFront}
            onUpdateLayout={handleUpdateHudLayout}
            serverClockOffsetMs={serverClockOffsetMs}
            dayNightCycleSec={dayNightCycleSec}
          />

          {/* 7b. STANDALONE DRAGGABLE & HIDEABLE DAY/NIGHT HUD CLOCK */}
          {hudLayout.items.game_clock && (
            <GameClockHud
              serverClockOffsetMs={serverClockOffsetMs}
              dayNightCycleSeconds={dayNightCycleSec}
              isUnderground={playerFloor < 0}
              layout={hudLayout.items.game_clock}
              editMode={editHudMode}
              selected={selectedHudId === 'game_clock'}
              onSelect={setSelectedHudId}
              onBringToFront={handleBringToFront}
              onUpdateLayout={handleUpdateHudLayout}
            />
          )}

          {/* 8. DRAGGABLE & COLLAPSIBLE QUEST TRACKER */}
          <QuestTrackerHUD
            character={character}
            playerX={selfTransform.x}
            playerZ={selfTransform.z}
            playerFloor={playerFloor}
            trackedQuestId={trackedQuestId}
            isAutoWalking={activeWalkPath.length > 0}
            onAcceptQuest={handleAcceptQuest}
            onTrackQuest={handleTrackQuest}
            onWalkToTarget={handleWalkToQuest}
            onTalkToNpc={handleInteractNpc}
            onOpenBag={handleOpenBag}
            onOpenQuestLog={handleOpenQuestLog}
            layout={hudLayout.items.quest_tracker}
            editMode={editHudMode}
            selected={selectedHudId === 'quest_tracker'}
            onSelect={setSelectedHudId}
            onBringToFront={handleBringToFront}
            onUpdateLayout={handleUpdateHudLayout}
          />

          {/* 9. DRAGGABLE & RESIZABLE TIBIA BATTLE LIST */}
          <BattleListPanel
            monsters={monsters}
            players={onlinePlayers}
            selfId={selfId}
            playerX={selfTransform.x}
            playerZ={selfTransform.z}
            playerFloor={playerFloor}
            targetId={targetId}
            open={!hudLayout.items.battle_list.minimized}
            onToggleOpen={handleToggleBattleList}
            onSelectMonster={handleSelectBattleMonster}
            onSelectPlayer={handleSelectBattlePlayer}
            layout={hudLayout.items.battle_list}
            editMode={editHudMode}
            selected={selectedHudId === 'battle_list'}
            onSelect={setSelectedHudId}
            onBringToFront={handleBringToFront}
            onUpdateLayout={handleUpdateHudLayout}
          />
          </div>

          {/* 10. DRAGGABLE VIRTUAL MOVEMENT JOYSTICK */}
          {(hudLayout.items.joystick.visible || editHudMode) && (
            <HudDraggableBox
              id="joystick"
              layout={hudLayout.items.joystick}
              editMode={editHudMode}
              selected={selectedHudId === 'joystick'}
              onSelect={setSelectedHudId}
              onBringToFront={handleBringToFront}
              onUpdateLayout={handleUpdateHudLayout}
              testId="hud-joystick"
              className={!hudLayout.items.joystick.visible ? 'opacity-45' : ''}
            >
              <VirtualJoystick
                onChange={handleJoystickChange}
                size={hudLayout.items.joystick.size ?? 96}
                disabled={editHudMode}
              />
            </HudDraggableBox>
          )}

          {/* 11. DEDICATED CUSTOMIZABLE POTION QUICK-USE BUTTONS */}
          <PotionQuickButtons
            character={character}
            layoutState={hudLayout}
            editMode={editHudMode}
            selectedHudId={selectedHudId}
            cooldownUntilMs={potionCooldownUntil}
            cooldownDurationMs={POTION_COOLDOWN_MS}
            queuedPotionId={queuedPotionId}
            onSelectHudId={setSelectedHudId}
            onBringToFront={handleBringToFront}
            onUpdateLayout={handleUpdateHudLayout}
            onUsePotion={handleUseQuickPotion}
          />

          {/* 12. UNIFIED DRAGGABLE & RESIZABLE CHAT WINDOW (memoized) */}
          <div className={hudMinimalHidden && !editHudMode ? 'hidden' : 'contents'}>
            {hudChatWindowElement}
          </div>

          {/* 13. SPELL, STANCE, CONTEXTUAL & PRIMARY ATTACK ACTION PANEL */}
          {(hudLayout.items.action_bar.visible || editHudMode) && (
            <HudDraggableBox
              id="action_bar"
              layout={hudLayout.items.action_bar}
              editMode={editHudMode}
              selected={selectedHudId === 'action_bar'}
              onSelect={setSelectedHudId}
              onBringToFront={handleBringToFront}
              onUpdateLayout={handleUpdateHudLayout}
              testId="hud-action-bar"
              className={!hudLayout.items.action_bar.visible ? 'opacity-45' : ''}
            >
              <div className="flex flex-col items-end gap-1">
                {/* Contextual Actions: Cave Stairs, NPC Talk, Fishing, Loot */}
                <div className="flex flex-wrap items-center justify-end gap-1">
                  {nearbyStairPortal && (
                    <button
                      type="button"
                      data-testid="use-stairs-btn"
                      onClick={() => sendWs({ type: 'use_stairs' })}
                      className="flex min-h-[36px] items-center gap-1 rounded-lg border border-amber-400/75 bg-gradient-to-b from-[#2e200d] to-[#1a1106] px-2.5 text-[11px] font-bold text-amber-200 shadow-lg active:scale-95 whitespace-nowrap"
                    >
                      {nearbyStairPortal.direction === 'down' ? (
                        <ArrowDown className="h-3.5 w-3.5 text-amber-300" />
                      ) : (
                        <ArrowUp className="h-3.5 w-3.5 text-amber-300" />
                      )}
                      <span>
                        {nearbyStairPortal.direction === 'down' ? 'Descend' : 'Ascend'} (
                        {nearbyStairPortal.toFloor === 0
                          ? 'Surface'
                          : `Floor ${nearbyStairPortal.toFloor}`}
                        ) [E]
                      </span>
                    </button>
                  )}

                  {nearbyNpc && (
                    <button
                      type="button"
                      data-testid="talk-npc-btn"
                      onClick={() => handleInteractNpc(nearbyNpc.id)}
                      className="flex min-h-[36px] items-center gap-1 rounded-lg border border-amber-400/75 bg-gradient-to-b from-[#29200e] to-[#171107] px-2.5 text-[11px] font-bold text-[#fde68a] shadow-lg active:scale-95 whitespace-nowrap"
                    >
                      <MessageCircle className="h-3.5 w-3.5 text-[#f6d365]" />
                      <span>Talk · {nearbyNpc.name} [E]</span>
                    </button>
                  )}

                  {nearbySignpost && (
                    <button
                      type="button"
                      data-testid="read-sign-btn"
                      onClick={() => sendWs({ type: 'interact_signpost' })}
                      className="flex min-h-[36px] items-center gap-1 rounded-lg border border-amber-400/70 bg-gradient-to-b from-[#2a1f10] to-[#171108] px-2.5 text-[11px] font-bold text-amber-100 shadow-lg active:scale-95 whitespace-nowrap"
                    >
                      <span>Sign · {nearbySignpost.title}</span>
                    </button>
                  )}

                  {nearbyDigSpot && (
                    <button
                      type="button"
                      data-testid="use-shovel-btn"
                      onClick={() => sendWs({ type: 'use_shovel' })}
                      className="flex min-h-[36px] items-center gap-1 rounded-lg border border-yellow-500/70 bg-gradient-to-b from-[#2f230e] to-[#1a1308] px-2.5 text-[11px] font-bold text-yellow-200 shadow-lg active:scale-95 whitespace-nowrap"
                    >
                      <span>Dig · Shovel</span>
                    </button>
                  )}

                  {nearbyRopeSpot && (
                    <button
                      type="button"
                      data-testid="use-rope-btn"
                      onClick={() => sendWs({ type: 'use_rope' })}
                      className="flex min-h-[36px] items-center gap-1 rounded-lg border border-amber-300/70 bg-gradient-to-b from-[#2b2615] to-[#18150b] px-2.5 text-[11px] font-bold text-amber-100 shadow-lg active:scale-95 whitespace-nowrap"
                    >
                      <span>Climb · Rope</span>
                    </button>
                  )}

                  {nearbySecretPassage && (
                    <button
                      type="button"
                      data-testid="secret-wall-btn"
                      onClick={() => sendWs({ type: 'toggle_secret_passage' })}
                      className="flex min-h-[36px] items-center gap-1 rounded-lg border border-orange-400/70 bg-gradient-to-b from-[#2f1d10] to-[#190f08] px-2.5 text-[11px] font-bold text-orange-200 shadow-lg active:scale-95 whitespace-nowrap"
                    >
                      <span>Push Secret Wall</span>
                    </button>
                  )}

                  {nearbyTreasureChest && (
                    <button
                      type="button"
                      data-testid="open-chest-btn"
                      onClick={() => sendWs({ type: 'open_treasure_chest' })}
                      className="flex min-h-[36px] items-center gap-1 rounded-lg border border-emerald-400/70 bg-gradient-to-b from-[#112e22] to-[#091a13] px-2.5 text-[11px] font-bold text-emerald-200 shadow-lg active:scale-95 whitespace-nowrap"
                    >
                      <span>Open Chest</span>
                    </button>
                  )}

                  {nearWater && hasFishingRod && (
                    <button
                      type="button"
                      data-testid="cast-fish-btn"
                      onClick={() => sendWs({ type: 'cast_fish' })}
                      className="flex min-h-[36px] items-center gap-1 rounded-lg border border-sky-400/70 bg-gradient-to-b from-[#0d283d] to-[#081724] px-2.5 text-[11px] font-bold text-sky-200 shadow-lg active:scale-95"
                    >
                      <Fish className="h-3.5 w-3.5 text-sky-300" />
                      <span>Cast Line</span>
                    </button>
                  )}

                  {nearbyLootBag && (
                    <DraggableNearbyLootButton
                      bag={nearbyLootBag}
                      onPickup={(bagId) => sendWs({ type: 'loot_pickup', bagId })}
                      onOpenCorpse={(bagId) => sendWs({ type: 'corpse_open', bagId })}
                    />
                  )}
                </div>

                {/* Stance, Auto-Target, FPS, Next Target, Spells & Primary Auto-Attack (memoized) */}
                {hudBottomSpellControlsElement}
              </div>
            </HudDraggableBox>
          )}

          {/* Combat-Lock Logout Blocked Warning */}
          {logoutBlockedMsg && (
            <div
              data-testid="logout-blocked-banner"
              className="pointer-events-auto fixed top-16 sm:top-4 left-1/2 z-[88] -translate-x-1/2 w-[min(92vw,360px)] rounded-xl border border-red-500/75 bg-[#200c11]/95 px-3.5 py-2.5 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-red-200">
                <span className="flex items-center gap-1.5">
                  <Swords className="h-4 w-4 shrink-0 text-red-400" />
                  <span>{logoutBlockedMsg}</span>
                </span>
                <button
                  type="button"
                  aria-label="Dismiss combat warning"
                  onClick={() => setLogoutBlockedMsg(null)}
                  className="text-red-300 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Potion / HUD Feedback Toast */}
          {potionFeedbackMsg && (
            <div
              data-testid="potion-feedback-toast"
              className={`pointer-events-auto fixed top-16 sm:top-4 left-1/2 z-[88] -translate-x-1/2 w-[min(92vw,340px)] rounded-xl border px-3.5 py-2 shadow-2xl text-xs font-semibold flex items-center justify-between gap-2 ${
                potionFeedbackMsg.kind === 'error'
                  ? 'border-amber-500/75 bg-[#22160c]/95 text-amber-200'
                  : 'border-emerald-500/70 bg-[#0d1f18]/95 text-emerald-200'
              }`}
            >
              <span>{potionFeedbackMsg.text}</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setPotionFeedbackMsg(null)}
                className="text-slate-300 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Crisp Combat Hit Marker Pulse (PvP / Crit / Direct Hit) */}
          {hitMarker && (
            <div
              aria-hidden="true"
              className="pointer-events-none fixed left-1/2 top-1/2 z-[72] -translate-x-1/2 -translate-y-1/2 flex items-center justify-center"
            >
              <div
                className={`h-6 w-6 rotate-45 border-2 transition-transform duration-150 scale-110 ${
                  hitMarker.isPvp
                    ? 'border-rose-400 shadow-[0_0_12px_rgba(251,113,133,0.85)]'
                    : hitMarker.isCrit
                    ? 'border-amber-300 shadow-[0_0_10px_rgba(252,211,77,0.85)]'
                    : 'border-white/75'
                }`}
              />
            </div>
          )}

          {/* PvP Kill Feed Notification Banner */}
          {killFeedBanner && (
            <div
              data-testid="pvp-kill-feed-banner"
              className="pointer-events-none fixed top-20 sm:top-16 left-1/2 z-[84] -translate-x-1/2 rounded-xl border border-rose-500/60 bg-[#1a0d12]/92 px-3.5 py-1.5 text-center shadow-2xl"
            >
              <div className="text-[11px] font-semibold text-rose-100">
                <span className="text-amber-300">{killFeedBanner.attackerName}</span> slain{' '}
                <span className="text-rose-300">{killFeedBanner.victimName}</span>
                <span className="ml-1.5 text-[10px] text-slate-300">
                  ({killFeedBanner.zone}{killFeedBanner.justified ? ' · Justified' : ' · Unjustified'})
                </span>
              </div>
            </div>
          )}

          {/* Daily Login Reward Toast Banner */}
          {dailyRewardBanner && (
            <div
              data-testid="daily-reward-banner"
              className="pointer-events-auto fixed top-16 sm:top-4 left-1/2 z-[86] -translate-x-1/2 w-[min(92vw,340px)] rounded-xl border border-[#f6d365]/65 bg-[#0e141f]/95 px-3.5 py-2.5 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-400/50 bg-[#241b0b] text-[#f6d365]">
                    <Gift className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="font-display text-xs font-bold text-[#f6d365]">
                      Daily Login Reward · Day {dailyRewardBanner.streak}
                    </div>
                    <div className="mt-0.5 text-[11px] font-mono-num text-slate-200">
                      +{dailyRewardBanner.gold} gp
                      {dailyRewardBanner.items.length > 0
                        ? ` · ${dailyRewardBanner.items.map((it) => `${it.qty}x ${it.name}`).join(', ')}`
                        : ''}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Dismiss daily reward"
                  onClick={() => setDailyRewardBanner(null)}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Incoming Party Invite Notification */}
          {partyInvite && (
            <div className="pointer-events-auto fixed top-24 right-3 z-[86] w-64 rounded-xl border border-sky-400/60 bg-[#101c2a]/95 p-3 shadow-xl">
              <p className="text-xs text-sky-100">
                <strong>{partyInvite.fromName}</strong> invited you to a Hunting Party.
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    sendWs({ type: 'party_accept', partyId: partyInvite.partyId });
                    setPartyInvite(null);
                  }}
                  className="min-h-[36px] flex-1 rounded-lg bg-sky-500 text-xs font-bold text-[#071520]"
                >
                  Accept
                </button>
                <button
                  type="button"
                  onClick={() => setPartyInvite(null)}
                  className="min-h-[36px] flex-1 rounded-lg border border-slate-600 text-xs text-slate-300"
                >
                  Decline
                </button>
              </div>
            </div>
          )}

          {/* Edit HUD Toolbar & Inspector Overlay */}
          {editHudMode && (
            <Suspense fallback={null}>
              <EditHudOverlay
                layoutState={hudLayout}
                selectedId={selectedHudId}
                onSelectId={setSelectedHudId}
                onUpdateLayout={handleUpdateHudLayout}
                onResetElement={handleResetHudElement}
                onResetAll={handleResetAllHud}
                onDone={() => {
                  setEditHudMode(false);
                  setSelectedHudId(null);
                }}
              />
            </Suspense>
          )}

          {/* Multi-Window Floating HUD Panels (Equipment, Backpack, Inventory, Shop, Vault, Skills, Quests, Social, Settings) */}
          <Suspense fallback={null}>
            <GameDrawers
              activeTab={activeDrawer}
              onClose={handleCloseDrawer}
              onCloseWindow={closeHudWindow}
              onSelectTab={openDrawerWindow}
              hudLayout={hudLayout}
              editHudMode={editHudMode}
              selectedHudId={selectedHudId}
              onSelectHudId={setSelectedHudId}
              onBringToFront={handleBringToFront}
              onUpdateHudLayout={handleUpdateHudLayout}
              onResetHudElement={handleResetHudElement}
              onToggleEditHud={handleToggleEditHud}
              onResetAllHud={handleResetAllHud}
              character={character}
              selfId={selfId}
              user={user}
              onlinePlayers={anyGameDrawerOpen ? onlinePlayers : EMPTY_ONLINE_PLAYERS}
              party={party}
              trade={trade}
              pvpEnabled={pvpEnabled}
              skull={skull}
              skullUntil={skullUntil}
              pvpFrags={pvpFrags}
              combatLockUntil={combatLockUntil}
              respawnProtectedUntil={respawnProtectedUntil}
              conditions={conditions}
              serverClockOffsetMs={serverClockOffsetMs}
              graphicsQuality={graphicsQuality}
              recommendedQuality={recommendedQuality}
              cinematicRendering={cinematicRendering}
              onCinematicRenderingChange={handleCinematicRenderingChange}
              effectsQuality={effectsQuality}
              effectsAutoReduced={effectsAutoReduced}
              fpsCap={fpsCap}
              autoScaleStage={autoScaleStage}
              manualGraphics={manualGraphics}
              onUpdateManualGraphics={handleUpdateManualGraphics}
              showPerfMonitor={showPerfMonitor}
              cameraSettings={cameraSettings}
              soundEnabled={soundEnabled}
              audioSettings={audioSettings}
              chaseMode={chaseMode}
              autoTargetNext={autoTargetNext}
              showDamageNumbers={showDamageNumbers}
              autoPotionEnabled={autoPotionEnabled}
              autoPotionHpPct={autoPotionHpPct}
              autoPotionMpEnabled={autoPotionMpEnabled}
              autoPotionMpPct={autoPotionMpPct}
              nameplateSettings={nameplateSettings}
              hasPortalAccount={Boolean(portalAccount)}
              premiumStatus={premiumStatus}
              saveStatus={wsConnected ? saveStatus : 'Reconnecting server...'}
              trackedQuestId={trackedQuestId}
              playerX={anyGameDrawerOpen ? selfTransform.x : 0}
              playerZ={anyGameDrawerOpen ? selfTransform.z : 0}
              playerFloor={playerFloor}
              onOpenConnectionTest={handleOpenConnectionTest}
              onEnableLowGraphics={handleEnableLowGraphics}
              rtMode={rtMetrics.mode}
              rtPingMs={rtMetrics.pingMs}
              rtKbPerSec={rtMetrics.kbInPerSec}
              socialSubTabHint={socialSubTabHint}
              onUseItem={drawerCallbacks.onUseItem}
              onEquipItem={drawerCallbacks.onEquipItem}
              onUnequip={drawerCallbacks.onUnequip}
              onDropItem={drawerCallbacks.onDropItem}
              onSplitStack={drawerCallbacks.onSplitStack}
              onMoveBackpackSlot={drawerCallbacks.onMoveBackpackSlot}
              onBuyItem={drawerCallbacks.onBuyItem}
              onSellItem={drawerCallbacks.onSellItem}
              onSellAllJunk={drawerCallbacks.onSellAllJunk}
              onBankDeposit={drawerCallbacks.onBankDeposit}
              onBankWithdraw={drawerCallbacks.onBankWithdraw}
              onDepotDeposit={drawerCallbacks.onDepotDeposit}
              onDepotWithdraw={drawerCallbacks.onDepotWithdraw}
              onMoveDepotSlot={drawerCallbacks.onMoveDepotSlot}
              hotbarSlots={hotbarSlots}
              onAssignHotbarSlot={handleAssignHotbarSlot}
              dragActionBridgeRef={dragActionBridgeRef}
              onAcceptQuest={handleAcceptQuest}
              onTrackQuest={handleTrackQuest}
              onWalkToQuest={handleWalkToQuest}
              onInteractNpc={handleInteractNpc}
              onClaimQuest={drawerCallbacks.onClaimQuest}
              onCastSpell={handleCastSpell}
              onTogglePvp={drawerCallbacks.onTogglePvp}
              onPartyInvite={drawerCallbacks.onPartyInvite}
              onPartyLeave={drawerCallbacks.onPartyLeave}
              onPartyToggleShared={drawerCallbacks.onPartyToggleShared}
              onTradeRequest={drawerCallbacks.onTradeRequest}
              onTradeOffer={drawerCallbacks.onTradeOffer}
              onTradeAccept={drawerCallbacks.onTradeAccept}
              onTradeCancel={drawerCallbacks.onTradeCancel}
              onTargetPlayer={drawerCallbacks.onTargetPlayer}
              onGuildChanged={drawerCallbacks.onGuildChanged}
              onQualityChange={handleQualityChange}
              onEffectsQualityChange={handleEffectsQualityChange}
              onFpsCapChange={handleFpsCapChange}
              onTogglePerfMonitor={handleTogglePerfMonitor}
              onUpdateCameraSettings={handleUpdateCameraSettings}
              onResetCameraDefaults={handleResetCameraDefaults}
              onToggleSound={drawerCallbacks.onToggleSound}
              onUpdateAudioSettings={handleUpdateAudioSettings}
              onToggleChaseMode={drawerCallbacks.onToggleChaseMode}
              onToggleAutoTargetNext={drawerCallbacks.onToggleAutoTargetNext}
              onToggleDamageNumbers={drawerCallbacks.onToggleDamageNumbers}
              onUpdateAutoPotionPrefs={handleUpdateAutoPotionPrefs}
              onUpdateNameplateSettings={handleUpdateNameplateSettings}
              onManualSave={handleSaveProgressNow}
              onGoogleSignIn={drawerCallbacks.onGoogleSignIn}
              onSignOut={drawerCallbacks.onSignOut}
              onSwitchHero={drawerCallbacks.onSwitchHero}
            />
          </Suspense>

          {/* Openable Corpse Loot Container Modal */}
          <CorpseLootModal
            bag={corpseBag}
            character={character}
            onClose={() => setCorpseBag(null)}
            onTakeGold={(bagId) => {
              soundEngine.playShopCoin();
              sendWs({ type: 'corpse_take_gold', bagId });
            }}
            onTakeItem={(bagId, index) => {
              soundEngine.playLootPickup();
              sendWs({ type: 'corpse_take_item', bagId, index });
            }}
            onTakeAll={(bagId) => {
              soundEngine.playLootPickup();
              sendWs({ type: 'corpse_take_all', bagId });
            }}
          />

          {/* NPC Chat-Style Keyword Dialogue Modal */}
          <NpcDialogueModal
            dialogue={npcDialogue}
            playerGold={character.gold}
            onClose={() => setNpcDialogue(null)}
            onSendKeyword={(npcId, keyword) =>
              sendWs({ type: 'npc_dialogue', npcId, keyword })
            }
            onBuyBlessing={() => {
              soundEngine.playShopCoin();
              sendWs({ type: 'buy_blessing' });
              setNpcDialogue((prev) =>
                prev
                  ? {
                      ...prev,
                      currentBlessings: Math.min(5, (prev.currentBlessings || 0) + 1),
                      blessingCost: 150 + Math.min(5, (prev.currentBlessings || 0) + 1) * 150,
                    }
                  : null
              );
            }}
            onOpenShop={() => openDrawerWindow('shop')}
            onOpenVault={() => openDrawerWindow('vault')}
            onShipTravel={(destination) => {
              sendWs({ type: 'ship_travel', destination });
              setNpcDialogue(null);
            }}
          />

          {/* Low-Health Edge Pulse Vignette (pointer-events-none, mobile-safe) */}
          {character.hp > 0 && character.maxHp > 0 && character.hp / character.maxHp <= 0.25 && (
            <div
              data-testid="low-health-vignette"
              className="pointer-events-none fixed inset-0 z-[72] animate-pulse"
              style={{
                background:
                  'radial-gradient(circle at 50% 50%, rgba(185,28,28,0) 56%, rgba(185,28,28,0.28) 88%, rgba(127,29,29,0.52) 100%)',
              }}
            />
          )}

          {/* Crisp Hit Damage Vignette */}
          <div
            data-testid="damage-flash-vignette"
            className={`pointer-events-none fixed inset-0 z-[73] transition-opacity duration-200 ${
              damageFlashActive ? 'opacity-100' : 'opacity-0'
            }`}
            style={{
              background:
                'radial-gradient(circle at 50% 50%, rgba(220,38,38,0) 48%, rgba(220,38,38,0.34) 86%, rgba(153,27,27,0.6) 100%)',
            }}
          />

          {/* Level-Up Brief Radial Flash Overlay */}
          <div
            data-testid="levelup-flash-overlay"
            className={`pointer-events-none fixed inset-0 z-[74] transition-opacity duration-500 ${
              levelUpFlashActive ? 'opacity-100' : 'opacity-0'
            }`}
            style={{
              background:
                'radial-gradient(circle at 50% 50%, rgba(250,204,21,0.18) 0%, rgba(250,204,21,0.06) 55%, rgba(250,204,21,0) 85%)',
            }}
          />

          {/* Non-blocking Celebratory Quest Complete Banner Pulse */}
          {questCompleteBanner && (
            <div
              key={questCompleteBanner.key}
              data-testid="quest-complete-banner"
              className="pointer-events-none fixed top-14 left-1/2 z-[88] -translate-x-1/2 flex items-center gap-2 rounded-full border border-amber-300/80 bg-[#181207]/95 px-4 py-1.5 shadow-[0_0_24px_rgba(250,204,21,0.4)] animate-pulse"
            >
              <Sparkles className="h-4 w-4 text-amber-300 shrink-0" />
              <span className="text-xs font-extrabold tracking-wide text-amber-200 uppercase">
                Quest Complete: {questCompleteBanner.title}
              </span>
            </div>
          )}

          {/* Smooth Floor Transition Fade Overlay */}
          {floorTransitionLabel && (
            <div
              data-testid="floor-transition-overlay"
              className="pointer-events-none fixed inset-0 z-[90] flex items-center justify-center bg-black/70 transition-opacity duration-300"
            >
              <div className="rounded-xl border border-amber-400/50 bg-[#140e08]/90 px-5 py-2.5 text-sm font-bold tracking-wide text-amber-200 shadow-2xl">
                {floorTransitionLabel}
              </div>
            </div>
          )}

          {/* Live Premium Activation / Renewal Notification Toast */}
          {premiumToast && (
            <div
              data-testid="premium-toast"
              className={`fixed top-16 left-1/2 z-[96] w-[92%] max-w-md -translate-x-1/2 rounded-xl border px-4 py-3 shadow-2xl flex items-start gap-2.5 ${
                premiumToast.kind === 'activated' || premiumToast.kind === 'extended'
                  ? 'border-emerald-400/60 bg-[#0b1f17]/95 text-emerald-100'
                  : 'border-amber-400/60 bg-[#1f160b]/95 text-amber-100'
              }`}
            >
              <Crown
                className={`h-4 w-4 shrink-0 mt-0.5 ${
                  premiumToast.kind === 'activated' || premiumToast.kind === 'extended'
                    ? 'text-emerald-300'
                    : 'text-amber-300'
                }`}
              />
              <div className="min-w-0 flex-1 text-xs leading-relaxed">
                <div className="font-bold">
                  {premiumToast.kind === 'activated'
                    ? 'Premium Activated'
                    : premiumToast.kind === 'extended'
                    ? 'Premium Extended'
                    : premiumToast.kind === 'revoked'
                    ? 'Premium Updated'
                    : 'Premium Expired'}
                </div>
                <div className="opacity-90">{premiumToast.message}</div>
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setPremiumToast(null)}
                className="shrink-0 text-slate-300 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Premium Realm Gate Upgrade & Verification Prompt */}
          {premiumGatePrompt && (
            <div
              data-testid="premium-gate-prompt"
              className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
            >
              <div className="w-full max-w-md rounded-2xl border border-sky-400/50 bg-[#0d1522] p-5 shadow-2xl space-y-3">
                <div className="flex items-center gap-2 text-base font-bold text-sky-200">
                  <Crown className="h-5 w-5 text-amber-300" />
                  <span>Premium Realm Access Locked</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-300">{premiumGatePrompt}</p>
                {premiumVerifyError && (
                  <div
                    data-testid="premium-gate-verify-error"
                    className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-[11px] text-amber-200"
                  >
                    {premiumVerifyError}
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    data-testid="premium-gate-dismiss-btn"
                    onClick={() => {
                      setPremiumVerifyError(null);
                      setPremiumGatePrompt(null);
                    }}
                    className="min-h-[38px] rounded-xl border border-slate-700 bg-[#141d2c] px-3.5 text-xs font-semibold text-slate-300"
                  >
                    Dismiss
                  </button>
                  <button
                    type="button"
                    data-testid="premium-gate-verify-btn"
                    disabled={premiumVerifyBusy}
                    onClick={async () => {
                      setPremiumVerifyError(null);
                      if (!getPortalAuthToken()) {
                        setPremiumVerifyError('Sign in to your account to verify Premium membership.');
                        return;
                      }
                      setPremiumVerifyBusy(true);
                      try {
                        const idToken = await getCurrentFirebaseIdToken();
                        const fresh = await portalApi.refreshPremiumStatus(idToken);
                        setPremiumStatus(fresh);
                        if (fresh.active) {
                          setPremiumGatePrompt(null);
                          setNpcDialogue((prev) =>
                            prev && prev.shipDestinations
                              ? {
                                  ...prev,
                                  shipDestinations: prev.shipDestinations.map((d) => ({
                                    ...d,
                                    locked: d.premiumRequired ? false : d.locked,
                                  })),
                                }
                              : prev
                          );
                          const note: PremiumNotificationPacket = {
                            kind: 'activated',
                            message: 'Premium verified! All 5 Premium cities and Ice Continent are unlocked.',
                            createdAtMs: Date.now(),
                            orderId: fresh.orderId,
                            expiresAtMs: fresh.expiresAtMs,
                          };
                          setPremiumToast(note);
                          window.setTimeout(() => {
                            setPremiumToast((cur) => (cur?.createdAtMs === note.createdAtMs ? null : cur));
                          }, 8500);
                        } else {
                          const statusLabel =
                            fresh.status === 'expired'
                              ? 'expired'
                              : fresh.status === 'revoked'
                                ? 'revoked'
                                : 'not active';
                          setPremiumVerifyError(
                            `Account ${fresh.canonicalAccountId} is currently ${statusLabel}. Approved payments sync automatically once confirmed.`
                          );
                        }
                      } catch (err) {
                        setPremiumVerifyError(
                          err instanceof Error
                            ? err.message
                            : 'Could not reach the server to verify Premium. Please try again.'
                        );
                      } finally {
                        setPremiumVerifyBusy(false);
                      }
                    }}
                    className="min-h-[38px] rounded-xl border border-cyan-500/50 bg-cyan-950/50 px-3.5 text-xs font-semibold text-cyan-200 disabled:opacity-60"
                  >
                    {premiumVerifyBusy ? 'Verifying...' : 'Verify Premium'}
                  </button>
                  <button
                    type="button"
                    data-testid="premium-gate-upgrade-btn"
                    onClick={() => {
                      setPremiumVerifyError(null);
                      setPremiumGatePrompt(null);
                      setSocialSubTabHint({ mode: 'premium', nonce: Date.now() });
                      openDrawerWindow('social');
                    }}
                    className="min-h-[38px] rounded-xl bg-gradient-to-r from-[#b8914c] to-[#e4be6d] px-4 text-xs font-bold text-[#0d1117]"
                  >
                    View 30-Day Premium
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Grim-Fantasy Tibia Death Recap Modal */}
          <DeathScreenModal
            summary={deathSummary}
            onAcknowledge={() => setDeathSummary(null)}
          />
        </UniversalDragProvider>
      )}
    </div>
  );
}
