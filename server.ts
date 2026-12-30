import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { monitorEventLoopDelay } from 'perf_hooks';
import { fileURLToPath } from 'url';
import zlib from 'zlib';
import { WebSocketServer, WebSocket } from 'ws';
import { computeMonsterRespawnDelayMs } from './src/shared/respawnTuning.ts';
import {
  buildNocturnalOutdoorSpawns,
  generateAdditionalCaveSpawns,
  type BaseSpawnDef,
} from './src/shared/caveDensity.ts';
import {
  clampDayNightCycleSeconds,
  computeDayNightState,
  computeServerCycleElapsedSec,
} from './src/game/dayNightCycle.ts';
import {
  type ActiveCondition,
  type BackpackSlot,
  type CharacterData,
  type ChatMessage,
  type CombatEffectEvent,
  type ConditionId,
  type DailyLoginRewardPacket,
  type DamageElement,
  type DeathSummary,
  type EquipSlot,
  type NetworkMonster,
  type NetworkPlayer,
  type NpcDialoguePacket,
  type PartyState,
  type QuestDef,
  type SkillKey,
  type SkullTier,
  type SpellCooldownGroup,
  type TradeHistoryEntry,
  type TradeSession,
  type VocationId,
  type WorldLootBag,
  type WorldLootItem,
  CURRENT_RUNE_MIGRATION_VERSION,
  DEFAULT_INITIAL_FEED_SECONDS,
  GROUP_COOLDOWN_MS,
  ITEMS,
  LEGACY_RUNE_COMPENSATION_PRICES,
  MONSTER_TEMPLATES,
  PVP_CONFIG,
  QUESTS,
  SKILL_LABELS,
  SPELLS,
  VOCATIONS,
  ZONES,
  applySkillDeathLoss,
  applySkillTries,
  canEquipItem,
  computeCarriedWeight,
  createStarterCharacter,
  findSpellByWords,
  formatFeedDuration,
  formatRuneCompensationMessage,
  getDailyRewardForStreak,
  getDefaultAppearanceForVocation,
  getEffectiveFeedSeconds,
  getItemMaxStack,
  getItemSellValue,
  getMaxBackpackSlots,
  getMaxCapacity,
  getPreviousUtcDateKey,
  getUtcDateKey,
  getZoneAt,
  isFoodItem,
  isHighRarity,
  isJunkItem,
  isLevelAppropriateLoot,
  isNonCombatExcludedItem,
  isInSafeZone,
  levelFromXp,
  migrateLegacyEquipment,
  migrateLegacyRunes,
  normalizeQuestProgress,
  sanitizeAppearance,
  sanitizeDailyClaimDate,
  sanitizeRuneCompensationNotice,
} from './src/shared/gameData.ts';
import { EGYPT_CAVE_EXTRA_SPAWNS } from './src/shared/egyptCaveExpansion.ts';
import { buildUndergroundOverhaulSpawns } from './src/shared/undergroundOverhaul.ts';
import {
  buildCathedralSpawns,
  CATHEDRAL_SEAL_GATE_ID,
  CATHEDRAL_SEAL_MECHANISMS,
} from './src/shared/forgottenCathedral.ts';
import { buildIronfistSpawns } from './src/shared/ironfistCamp.ts';
import {
  FROZEN_HARBOR_SPAWN,
  FROZEN_HARBOR_TEMPLE,
  buildIceContinentSpawns,
  isIceContinentZone,
  isInsideIceContinentWorld,
} from './src/shared/iceContinent.ts';
import {
  FIVE_CITIES_DIALOGUE_MAP,
  FIVE_CITIES_DIALOGUES,
  FIVE_CITIES_PORT_DESTINATIONS,
  FIVE_CITIES_PORT_IDS,
  buildFiveCitiesSpawns,
  getFiveCityAtWorld,
  isFiveCitiesZone,
  isFiveCityPortId,
  isInsideFiveCitiesWorld,
} from './src/shared/premiumWorldExpansion.ts';
import { isPremiumActive } from './src/shared/housingPremium.ts';
import { getShopRejectionReason } from './src/shared/shopPolicy.ts';
import {
  computeMonsterXpMultiplier,
  computePlayerCombatStats,
  computeSpellPowerScale,
  computeTieredMonsterPower,
  getMonsterCombatProfile,
  resolveIncomingDamageOnPlayer,
  resolvePlayerAttackOnMonster,
} from './src/shared/tibiaCombat.ts';
import {
  SKILL_RATE_LIMITS,
  checkSkillTrainRateLimit,
  formatSkillBonusLabel,
  isPracticeDummyId,
  type SkillRateLimitBucket,
} from './src/shared/skillConfig.ts';
import {
  addItemToList as addInventoryItemToList,
  canFitItemsInList,
  equipBackpackItem,
  equipGroundItem,
  moveBackpackSlot,
  moveDepotSlot,
  splitBackpackStack,
  unequipEquipmentSlot,
} from './src/shared/inventoryOps.ts';
import {
  type FloorId,
  WORLD_MAX_X,
  WORLD_MAX_Z,
  WORLD_MIN_X,
  WORLD_MIN_Z,
  WORLD_NPCS,
  findDigSpotNear,
  findPathWorld,
  findRopeSpotNear,
  findSecretPassageNear,
  findSignpostNear,
  findStairPortalNear,
  findTrapAt,
  findTreasureChestNear,
  getOpenSecretPassageIds,
  getTileAtWorld,
  hasLineOfSight,
  isSecretPassageOpen,
  isWalkableWorld,
  normalizeFloor,
  setSecretPassageState,
} from './src/shared/worldGrid.ts';
import {
  GROUND_ITEM_DECORATED_TTL_MS,
  validateGroundTilePlacement,
} from './src/shared/groundDragRules.ts';
import {
  PLAYER_COLLISION_RADIUS,
  canStepPastEntities,
  computeGentleSeparation,
  createEntityObstaclePredicate,
  findNearestFreeEntitySpot,
  getMonsterCollisionRadius,
  isReasonablePvpDamage,
  isSpotFreeOfEntities,
  resolveEntityStep,
  resolveSmoothPlayerStep,
  type BlockingEntity,
} from './src/shared/entityCollision.ts';
import { computeActiveEventMultipliers } from './src/shared/expansionQuestsEvents.ts';
import { rollClassBalancedBonusLoot } from './src/shared/lootBalance.ts';
import {
  consumePendingPremiumNotification,
  flushExpansionStateSync,
  getPendingSyncAccounts,
  getPremiumRecord,
  getPremiumStatusSnapshot,
  markPremiumSyncResult,
  recordExpansionMonsterKill,
  recordPremiumExpiredIfNeeded,
  setExpansionEventLogger,
  setPremiumAccountResolver,
} from './src/server/expansionStore.ts';
import {
  flushCommercialStateSync,
  recordBossKillTimestamp,
  setCommercialEventLogger,
} from './src/server/commercialStore.ts';
import {
  parseJsonStrict,
  safeWriteJsonAtomic,
  verifyFileParsesAsJson,
} from './src/server/safePersistence.ts';
import {
  reconcileAllPaidOrders,
  reconcilePaidOrdersForAccount,
} from './src/server/paymobRoutes.ts';
import {
  OWNER_ADMIN_EMAIL,
  appendAuditLog,
  attachCharacterToAccount,
  checkRateLimit,
  createAutomatedBackupSnapshot,
  findAccountByGoogleUid,
  findGuildForCharacter,
  getAllAliasIdsForCanonical,
  findLatestVerifiedBackupFile,
  flushPortalStateAsync,
  flushPortalStateSync,
  getOrInitCharacterMeta,
  getWorldConfig,
  cloudBackupService,
  isCharacterBanned,
  listBackupSnapshots,
  loadPortalStateSync,
  recordAdminPlayerNotification,
  recordCharacterDeath,
  recordCharacterMonsterKill,
  recordPersistenceEvent,
  resolveCanonicalAccountId,
  schedulePortalPersist,
  trackCharacterCountSnapshot,
  updateCharacterFistSkill,
  updateCharacterLoginTimestamp,
  verifyAuthToken,
} from './src/server/portalStore.ts';
import { verifyFirestoreGuildMembership } from './src/server/firestoreEntitlementVerifier.ts';
import {
  MAX_SAFE_GOLD,
  consumePartyInvite,
  createSocketRateLimiter,
  isPlainJsonObject,
  parseSafeGoldAmount,
  tokensEqual,
  verifyOwnerUidMatch,
} from './src/server/securityHelpers.ts';
import { getEnvironmentIdentity } from './src/server/envIdentity.ts';
import { createPortalRouter, parseCookieHeader } from './src/server/portalRoutes.ts';
import {
  canSellInventoryItem,
  inspectRawJoinCharacterPayload,
  sanitizeCharacterOnJoin,
} from './src/server/joinSanitizer.ts';
import {
  eatFoodItem,
  pickQuickEatSlot,
  tickFeedAndRegen,
} from './src/shared/foodOps.ts';
import {
  type AoiConnectionTracker,
  type MonsterDeltaPatch,
  type PlayerDeltaPatch,
  type WorldDeltaPacket,
  computeWorldDeltaPacket,
  createAoiTracker,
  filterLootBagsInAoi,
  filterMonstersInAoi,
  filterPlayersInAoi,
  seedAoiTracker,
} from './src/shared/aoiSync.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
function resolveServerPort(): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--port' && args[i + 1] && Number.isFinite(Number(args[i + 1]))) {
      return Number(args[i + 1]);
    }
    if (arg.startsWith('--port=')) {
      const val = Number(arg.slice('--port='.length));
      if (Number.isFinite(val)) return val;
    }
  }
  const envPort = process.env.PORT;
  const nginxPort = process.env.NGINX_PORT;
  if (envPort && envPort !== nginxPort && Number.isFinite(Number(envPort))) {
    return Number(envPort);
  }
  if (process.env.npm_config_port && Number.isFinite(Number(process.env.npm_config_port))) {
    return Number(process.env.npm_config_port);
  }
  if (process.env.DEFAULT_APP_PORT && Number.isFinite(Number(process.env.DEFAULT_APP_PORT))) {
    return Number(process.env.DEFAULT_APP_PORT);
  }
  return 3000;
}

const PORT = resolveServerPort();
const IS_PROD = process.env.NODE_ENV === 'production';
let serverTickAvgMs = 0;
let serverTickMaxMs = 0;
let eventLoopLagMs = 0;
let eventLoopLagMaxMs = 0;

export interface VirtualHttpSocket {
  readyState: number;
  isVirtualHttp: true;
  token: string;
  sendObj: (payload: Record<string, unknown>) => void;
  send: (raw: string) => void;
  close: () => void;
}

export type RealtimeSocket = WebSocket | VirtualHttpSocket;

interface ServerPlayer {
  id: string;
  ws: RealtimeSocket;
  transportMode: 'ws' | 'http';
  httpToken: string | null;
  httpOutbox: Record<string, unknown>[];
  lastHttpPollAt: number;
  aoiTracker: AoiConnectionTracker;
  char: CharacterData;
  x: number;
  z: number;
  floor: FloorId;
  rotY: number;
  moving: boolean;
  targetId: string | null;
  targetKind: 'monster' | 'player' | null;
  autoAttack: boolean;
  chaseMode: 'follow' | 'stand';
  followSuspended: boolean;
  autoTargetNext: boolean;
  attackSpeedMult: number;
  manualMovePauseUntil: number;
  clickPath: { x: number; z: number }[];
  stopBeforeCombat: boolean;
  chasePath: { x: number; z: number }[];
  lastRepathAt: number;
  pvpEnabled: boolean;
  skull: SkullTier;
  skullUntil: number;
  unjustifiedKills: number[];
  attackedPlayers: Map<string, number>;
  respawnProtectedUntil: number;
  combatLockUntil: number;
  lastDamageAttackerId: string | null;
  lastDamageAt: number;
  disconnectedAt: number | null;
  disconnectedUntil: number | null;
  logoutRequested: boolean;
  partyId: string | null;
  lastAttackAt: number;
  spellCooldowns: Record<string, number>;
  groupCooldowns: Record<SpellCooldownGroup, number>;
  hasteUntil: number;
  manaShieldUntil: number;
  ironStanceUntil: number;
  sacredWardUntil: number;
  conditions: Map<ConditionId, { expiresAt: number; power: number; sourcePlayerId?: string }>;
  lastConditionTickAt: number;
  lastFishAt: number;
  lastFoodAt: number;
  lastPotionAt: number;
  lastStairAt: number;
  lastRegenAt: number;
  lastSoulRegenAt: number;
  lastMoveAt: number;
  moveCreditSec: number;
  recentSellTokens?: string[];
  lastMoveAckSeq: number;
  clickMoveTimestamps: number[];
  dirtySync: boolean;
}

const CLICK_MOVE_RATE_LIMIT = 5; // max 5 click_move commands per second per player
const CLICK_MOVE_WINDOW_MS = 1000;
const MAX_CLICK_MOVE_ASTAR_NODES = 2400; // bounded A* cost per request

interface ServerMonster {
  id: string;
  templateId: string;
  floor: FloorId;
  spawnX: number;
  spawnZ: number;
  x: number;
  z: number;
  rotY: number;
  hp: number;
  maxHp: number;
  state: 'idle' | 'chase' | 'attack' | 'dead';
  targetPlayerId: string | null;
  lastAttackAt: number;
  respawnAt: number;
  wanderTargetX: number;
  wanderTargetZ: number;
  nextWanderAt: number;
  chasePath: { x: number; z: number }[];
  lastRepathAt: number;
  burnUntil?: number;
  burnDmg?: number;
  burnOwnerId?: string;
  poisonUntil?: number;
  poisonDmg?: number;
  poisonOwnerId?: string;
  lastDotTickAt?: number;
  slowUntil?: number;
  rootUntil?: number;
  nocturnalOnly?: boolean;
}

interface ServerParty {
  id: string;
  leaderId: string;
  memberIds: Set<string>;
  invitedPlayerIds: Set<string>;
  sharedXp: boolean;
}

const players = new Map<string, ServerPlayer>();
const playerTrapCooldowns = new Map<string, number>();
const savedSessions = new Map<string, CharacterData>();
const savedEquipUids = new Map<string, Partial<Record<EquipSlot, string>>>();
const monsters = new Map<string, ServerMonster>();
const monstersByFloor = new Map<FloorId, ServerMonster[]>();
const lootBags = new Map<string, WorldLootBag>();
const parties = new Map<string, ServerParty>();
const trades = new Map<string, TradeSession>();
const tradeHistory: TradeHistoryEntry[] = [];
const pendingEffects: CombatEffectEvent[] = [];

const VALID_EQUIP_SLOTS: EquipSlot[] = [
  'head',
  'armor',
  'legs',
  'boots',
  'weapon',
  'shield',
  'amulet',
  'ring',
  'backpack',
  'ammo',
];

let uidSeq = 1;
function nextId(prefix: string): string {
  uidSeq += 1;
  return `${prefix}-${Date.now().toString(36)}-${uidSeq}`;
}

const WORLD_DATA_DIR = process.env.ER_DATA_DIR
  ? path.resolve(process.env.ER_DATA_DIR)
  : path.resolve(__dirname, 'data');
const WORLD_STATE_FILE = path.join(WORLD_DATA_DIR, 'world-state.json');
const WORLD_BACKUP_FILE = `${WORLD_STATE_FILE}.bak`;
let persistTimer: NodeJS.Timeout | null = null;
let worldStateDirty = false;
let worldAsyncFlushPromise: Promise<void> | null = null;
let worldAsyncRerun = false;
let lastSuccessfulWorldSaveAt: number | null = null;
let worldQuarantinedWithoutRecovery = false;

function countPersistedSessionsInMemory(): number {
  return savedSessions.size;
}

function wouldOverwriteNonEmptyWorldWithEmpty(): boolean {
  if (countPersistedSessionsInMemory() > 0) return false;
  if (worldQuarantinedWithoutRecovery) return true;
  try {
    if (!fs.existsSync(WORLD_STATE_FILE)) return false;
    const raw = fs.readFileSync(WORLD_STATE_FILE, 'utf8');
    if (!raw.trim()) return false;
    const parsed = JSON.parse(raw) as Partial<PersistedWorldSnapshot>;
    if (!parsed.sessions || typeof parsed.sessions !== 'object') return false;
    return Object.keys(parsed.sessions).length > 0;
  } catch {
    return true;
  }
}

interface PersistedWorldSnapshot {
  version: 1;
  savedAt: number;
  sessions: Record<string, CharacterData>;
  equipUids: Record<string, Partial<Record<EquipSlot, string>>>;
  lootBags: WorldLootBag[];
  tradeHistory: TradeHistoryEntry[];
}

function buildWorldSnapshotPayload(): PersistedWorldSnapshot {
  for (const pl of players.values()) {
    pl.char.posX = Number(pl.x.toFixed(2));
    pl.char.posZ = Number(pl.z.toFixed(2));
    pl.char.floor = pl.floor;
    pl.char.zone = getZoneAt(pl.x, pl.z, pl.floor);
    savedSessions.set(pl.id, cloneCharacterData(pl.char));
  }
  return {
    version: 1,
    savedAt: Date.now(),
    sessions: Object.fromEntries(savedSessions.entries()),
    equipUids: Object.fromEntries(savedEquipUids.entries()),
    lootBags: Array.from(lootBags.values()),
    tradeHistory: tradeHistory.slice(-200),
  };
}

function flushWorldStateSync(force = false): boolean {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  if (!force && !worldStateDirty && fs.existsSync(WORLD_STATE_FILE)) return true;
  const payload = buildWorldSnapshotPayload();
  const res = safeWriteJsonAtomic<PersistedWorldSnapshot>({
    filePath: WORLD_STATE_FILE,
    backupPath: WORLD_BACKUP_FILE,
    payload,
    forceWrite: force,
    quarantinedWithoutRecovery: worldQuarantinedWithoutRecovery,
    isExistingNonEmpty: (ex) => Boolean(ex.sessions && Object.keys(ex.sessions).length > 0),
    isIncomingEmpty: (inc) => Object.keys(inc.sessions || {}).length === 0,
    extractTimestamp: (obj) => (typeof obj.savedAt === 'number' && obj.savedAt > 0 ? obj.savedAt : null),
    onEvent: (kind, detail) => {
      if (kind === 'empty_overwrite_blocked' || kind === 'empty_overwrite_over_corrupt_blocked' || kind === 'quarantined_empty_write_blocked') {
        recordPersistenceEvent('emptyOverwriteBlocked', detail);
        appendAuditLog('empty_overwrite_blocked', 'system', detail, 'security');
      } else {
        recordPersistenceEvent('saveAckFailures', detail);
      }
    },
  });
  if (res.ok) {
    worldStateDirty = false;
    lastSuccessfulWorldSaveAt = payload.savedAt;
    if (savedSessions.size > 0) worldQuarantinedWithoutRecovery = false;
    return true;
  }
  if (res.reason === 'write_failed' || res.reason === 'tmp_size_mismatch' || res.reason === 'serialize_failed') {
    worldStateDirty = true;
  }
  return false;
}

async function flushWorldStateAsync(force = false): Promise<void> {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  if (!force && !worldStateDirty && fs.existsSync(WORLD_STATE_FILE)) return;
  if (wouldOverwriteNonEmptyWorldWithEmpty()) {
    recordPersistenceEvent('emptyOverwriteBlocked', 'Blocked async overwrite of non-empty/quarantined world-state.json with 0 player sessions');
    return;
  }
  if (worldAsyncFlushPromise) {
    worldAsyncRerun = true;
    return worldAsyncFlushPromise;
  }
  worldAsyncFlushPromise = (async () => {
    try {
      do {
        worldAsyncRerun = false;
        const payload = buildWorldSnapshotPayload();
        const serialized = JSON.stringify(payload);
        if (!parseJsonStrict(serialized)) {
          throw new Error('serialized_world_json_invalid');
        }
        if (!force && fs.existsSync(WORLD_STATE_FILE)) {
          try {
            const diskParsed = parseJsonStrict<Partial<PersistedWorldSnapshot>>(
              await fs.promises.readFile(WORLD_STATE_FILE, 'utf8')
            );
            if (diskParsed && typeof diskParsed.savedAt === 'number' && diskParsed.savedAt > payload.savedAt) {
              recordPersistenceEvent('staleSaveSeqRejections', `Blocked stale async world-state write (${payload.savedAt} < ${diskParsed.savedAt})`);
              return;
            }
          } catch {
            if (Object.keys(payload.sessions).length === 0) {
              recordPersistenceEvent('emptyOverwriteBlocked', 'Blocked async empty write over unreadable world-state.json');
              return;
            }
          }
        }
        worldStateDirty = false;
        await fs.promises.mkdir(WORLD_DATA_DIR, { recursive: true });
        const tmpFile = `${WORLD_STATE_FILE}.async.tmp`;
        const expectedBytes = Buffer.byteLength(serialized, 'utf8');
        await fs.promises.writeFile(tmpFile, serialized, 'utf8');
        const st = await fs.promises.stat(tmpFile);
        if (st.size !== expectedBytes) {
          await fs.promises.unlink(tmpFile).catch(() => undefined);
          throw new Error('world_tmp_size_mismatch');
        }
        if (verifyFileParsesAsJson(WORLD_STATE_FILE)) {
          try {
            await fs.promises.copyFile(WORLD_STATE_FILE, WORLD_BACKUP_FILE);
          } catch {
            // non-fatal backup copy failure
          }
        }
        await fs.promises.rename(tmpFile, WORLD_STATE_FILE);
        lastSuccessfulWorldSaveAt = payload.savedAt;
        if (savedSessions.size > 0) worldQuarantinedWithoutRecovery = false;
      } while (worldAsyncRerun || worldStateDirty);
    } catch (err) {
      worldStateDirty = true;
      recordPersistenceEvent('saveAckFailures', `world-state async flush error: ${err instanceof Error ? err.message : 'unknown'}`);
      console.error('Failed to persist world state (async):', err);
    } finally {
      worldAsyncFlushPromise = null;
    }
  })();
  return worldAsyncFlushPromise;
}

function scheduleWorldPersist() {
  worldStateDirty = true;
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    void flushWorldStateAsync();
  }, 400);
}

function loadWorldStateSync() {
  let primaryCorrupted = false;
  const tryLoadWorldFile = (filePath: string): boolean => {
    try {
      if (!fs.existsSync(filePath)) return false;
      const raw = fs.readFileSync(filePath, 'utf8');
      if (!raw || !raw.trim()) return false;
      const parsed = JSON.parse(raw) as Partial<PersistedWorldSnapshot>;
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Invalid world snapshot structure');
      }
      const now = Date.now();
      if (parsed.sessions && typeof parsed.sessions === 'object') {
        for (const [id, char] of Object.entries(parsed.sessions)) {
          if (!char || typeof char !== 'object') continue;
          savedSessions.set(id, sanitizeCharacterInput(id, char));
        }
      }
      if (parsed.equipUids && typeof parsed.equipUids === 'object') {
        for (const [id, map] of Object.entries(parsed.equipUids)) {
          if (map && typeof map === 'object') {
            savedEquipUids.set(id, { ...map });
          }
        }
      }
      if (Array.isArray(parsed.lootBags)) {
        for (const bag of parsed.lootBags) {
          if (!bag || typeof bag.id !== 'string' || !Array.isArray(bag.items)) continue;
          if (!bag.isDecorated && typeof bag.expiresAt === 'number' && bag.expiresAt <= now) continue;
          const validItems: WorldLootItem[] = [];
          for (const it of bag.items) {
            if (!it || typeof it.itemId !== 'string' || !it.itemId) continue;
            const def = ITEMS[it.itemId];
            const maxStack = def ? getItemMaxStack(def) : 100;
            const qty = Math.max(1, Math.min(maxStack, Math.floor(Number(it.qty) || 1)));
            validItems.push({
              uid: typeof it.uid === 'string' && it.uid ? it.uid : nextId('inst'),
              itemId: it.itemId,
              qty,
            });
          }
          const totalBagGold = Math.max(0, Math.floor(Number(bag.gold) || 0));
          if (totalBagGold <= 0 && validItems.length === 0) continue;
          const isPersistedDrop =
            validItems.length === 1 &&
            totalBagGold === 0 &&
            (Boolean(bag.isDroppedItem) || Boolean(bag.droppedItemId) || bag.id.startsWith('drop_'));
          const resolvedDroppedItemId = isPersistedDrop
            ? bag.droppedItemId && ITEMS[bag.droppedItemId]
              ? bag.droppedItemId
              : validItems[0].itemId
            : bag.droppedItemId;
          lootBags.set(bag.id, {
            ...bag,
            gold: totalBagGold,
            floor: normalizeFloor((bag as WorldLootBag).floor),
            items: validItems,
            isDroppedItem: isPersistedDrop ? true : bag.isDroppedItem,
            droppedItemId: resolvedDroppedItemId,
            hasRare: validItems.some((it) => isHighRarity(ITEMS[it.itemId]?.rarity)),
          });
        }
      }
      if (Array.isArray(parsed.tradeHistory)) {
        tradeHistory.push(...parsed.tradeHistory.slice(-200));
      }
      console.log(
        `Loaded persisted world state from ${path.basename(filePath)}: ${savedSessions.size} characters, ${lootBags.size} world items, ${tradeHistory.length} trades.`
      );
      if (filePath !== WORLD_STATE_FILE) {
        console.warn(`Recovered world state from backup snapshot: ${filePath}`);
        flushWorldStateSync(true);
      }
      return true;
    } catch (err) {
      if (filePath === WORLD_STATE_FILE) primaryCorrupted = true;
      recordPersistenceEvent('corruptedSnapshotsRejected', `Unreadable world snapshot: ${path.basename(filePath)}`);
      console.error(`Failed to load persisted world state from ${filePath}:`, err);
      return false;
    }
  };

  if (tryLoadWorldFile(WORLD_STATE_FILE)) {
    worldQuarantinedWithoutRecovery = false;
    return;
  }
  if (tryLoadWorldFile(WORLD_BACKUP_FILE)) {
    worldQuarantinedWithoutRecovery = false;
    return;
  }
  const verifiedSnapshot = findLatestVerifiedBackupFile('world-state.json');
  if (verifiedSnapshot && tryLoadWorldFile(verifiedSnapshot)) {
    worldQuarantinedWithoutRecovery = false;
    return;
  }

  if (primaryCorrupted) {
    worldQuarantinedWithoutRecovery = true;
    const quarantinePath = `${WORLD_STATE_FILE}.corrupt.${Date.now()}`;
    try {
      fs.copyFileSync(WORLD_STATE_FILE, quarantinePath);
    } catch {
      // ignore
    }
    console.error(`Quarantined corrupt world-state.json to ${quarantinePath}; refusing empty overwrite.`);
  }
}

function getOrInitEquipUids(playerId: string, char: CharacterData): Partial<Record<EquipSlot, string>> {
  let uids = savedEquipUids.get(playerId);
  if (!uids) {
    uids = {};
    savedEquipUids.set(playerId, uids);
  }
  for (const slot of VALID_EQUIP_SLOTS) {
    const itemId = char.equipment?.[slot];
    if (itemId && ITEMS[itemId]) {
      if (!uids[slot]) uids[slot] = nextId('inst');
    } else {
      delete uids[slot];
    }
  }
  return uids;
}

function isItemTradeLocked(playerId: string, uid: string): boolean {
  if (!uid) return false;
  for (const t of trades.values()) {
    if (t.fromId === playerId && t.fromItemUid === uid) return true;
    if (t.toId === playerId && t.toItemUid === uid) return true;
  }
  return false;
}

function cancelTradesForPlayer(playerId: string, reason?: string) {
  for (const [tid, trade] of trades) {
    if (trade.fromId === playerId || trade.toId === playerId) {
      trades.delete(tid);
      const p1 = players.get(trade.fromId);
      const p2 = players.get(trade.toId);
      if (p1) {
        sendJson(p1.ws, { type: 'trade_update', trade: null });
        if (reason && p1.id !== playerId) sendSystemMessage(p1, reason, 'system');
      }
      if (p2) {
        sendJson(p2.ws, { type: 'trade_update', trade: null });
        if (reason && p2.id !== playerId) sendSystemMessage(p2, reason, 'system');
      }
    }
  }
}

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function randInt(min: number, max: number): number {
  return Math.floor(randRange(min, max + 0.999));
}

// Authoritative monster spawns across Surface Eldoria, Port Solis Coast, and Underground Floors (-1..-3)
const SPAWN_DEFINITIONS: { templateId: string; x: number; z: number; floor?: FloorId }[] = [
  // 1. Eldoria Citadel Gate Outskirts (floor 0)
  { templateId: 'rat', x: 1, z: -31, floor: 0 },
  { templateId: 'rat', x: -1, z: -35, floor: 0 },
  { templateId: 'rat', x: 31, z: -1, floor: 0 },
  { templateId: 'rat', x: 35, z: -3, floor: 0 },
  { templateId: 'rat', x: 35, z: 3, floor: 0 },
  { templateId: 'rat', x: -31, z: 1, floor: 0 },

  // 2. Mireworm Hollow (Surface outskirts floor 0)
  { templateId: 'rotworm', x: 47, z: -3, floor: 0 },
  { templateId: 'rotworm', x: 47, z: 5, floor: 0 },
  { templateId: 'rotworm', x: 51, z: -15, floor: 0 },
  { templateId: 'rotworm', x: 51, z: 17, floor: 0 },
  { templateId: 'rotworm', x: 63, z: -21, floor: 0 },
  { templateId: 'rotworm', x: 63, z: 21, floor: 0 },
  { templateId: 'rotworm', x: 79, z: -15, floor: 0 },
  { templateId: 'rotworm', x: 79, z: 15, floor: 0 },
  { templateId: 'cave_troll', x: 69, z: -23, floor: 0 },
  { templateId: 'cave_troll', x: 81, z: 1, floor: 0 },
  { templateId: 'giant_spider', x: 85, z: -23, floor: 0 },
  { templateId: 'giant_spider', x: 85, z: 23, floor: 0 },

  // 3. Ironjaw Bastion (North surface)
  { templateId: 'forest_wolf', x: -13, z: -33, floor: 0 },
  { templateId: 'forest_wolf', x: 13, z: -33, floor: 0 },
  { templateId: 'goblin_raider', x: -15, z: -51, floor: 0 },
  { templateId: 'goblin_raider', x: 15, z: -51, floor: 0 },
  { templateId: 'goblin_raider', x: 1, z: -55, floor: 0 },
  { templateId: 'orc_warrior', x: -11, z: -73, floor: 0 },
  { templateId: 'orc_warrior', x: 11, z: -73, floor: 0 },
  { templateId: 'orc_warrior', x: 1, z: -79, floor: 0 },
  { templateId: 'ironjaw_champion', x: 0, z: -71, floor: 0 },

  // 4. Ashen Necropolis (West surface)
  { templateId: 'skeleton_warrior', x: -51, z: -9, floor: 0 },
  { templateId: 'skeleton_warrior', x: -51, z: 11, floor: 0 },
  { templateId: 'skeleton_warrior', x: -61, z: -27, floor: 0 },
  { templateId: 'mummy_guardian', x: -63, z: 27, floor: 0 },
  { templateId: 'mummy_guardian', x: -79, z: -15, floor: 0 },
  { templateId: 'cyclops_titan', x: -79, z: 17, floor: 0 },
  { templateId: 'necropolis_lich', x: -77, z: 1, floor: 0 },

  // 5. Embercrag Cavern (South surface)
  { templateId: 'shadow_demon', x: -15, z: 53, floor: 0 },
  { templateId: 'shadow_demon', x: 15, z: 53, floor: 0 },
  { templateId: 'dragon_hatchling', x: 9, z: 75, floor: 0 },
  { templateId: 'dragon_hatchling', x: 15, z: 79, floor: 0 },
  { templateId: 'elder_wyrm', x: -1, z: 79, floor: 0 },

  // 6. Frostpeak Glacier (Northwest surface)
  { templateId: 'frost_wolf', x: -55, z: -55, floor: 0 },
  { templateId: 'frost_wolf', x: -61, z: -53, floor: 0 },
  { templateId: 'frost_wolf', x: -53, z: -63, floor: 0 },
  { templateId: 'frost_wolf', x: -63, z: -59, floor: 0 },
  { templateId: 'ice_golem', x: -67, z: -67, floor: 0 },
  { templateId: 'ice_golem', x: -73, z: -61, floor: 0 },
  { templateId: 'ice_golem', x: -61, z: -73, floor: 0 },
  { templateId: 'ice_golem', x: -69, z: -71, floor: 0 },
  { templateId: 'frost_drake', x: -75, z: -75, floor: 0 },
  { templateId: 'frost_drake', x: -71, z: -79, floor: 0 },
  { templateId: 'frostpeak_king', x: -71, z: -81, floor: 0 },

  // 7. Venomfang Marsh (Northeast surface)
  { templateId: 'swamp_slime', x: 53, z: -55, floor: 0 },
  { templateId: 'swamp_slime', x: 59, z: -53, floor: 0 },
  { templateId: 'swamp_slime', x: 55, z: -63, floor: 0 },
  { templateId: 'swamp_slime', x: 63, z: -57, floor: 0 },
  { templateId: 'marsh_stalker', x: 67, z: -67, floor: 0 },
  { templateId: 'marsh_stalker', x: 71, z: -59, floor: 0 },
  { templateId: 'marsh_stalker', x: 61, z: -71, floor: 0 },
  { templateId: 'marsh_stalker', x: 73, z: -65, floor: 0 },
  { templateId: 'venom_hydra', x: 75, z: -73, floor: 0 },
  { templateId: 'venom_hydra', x: 79, z: -67, floor: 0 },
  { templateId: 'venom_hydra', x: 71, z: -77, floor: 0 },
  { templateId: 'broodmother_vileweb', x: 79, z: -79, floor: 0 },

  // 8. Cursed Catacombs (Southwest surface)
  { templateId: 'crypt_ghoul', x: -55, z: 53, floor: 0 },
  { templateId: 'crypt_ghoul', x: -59, z: 57, floor: 0 },
  { templateId: 'crypt_ghoul', x: -53, z: 63, floor: 0 },
  { templateId: 'crypt_ghoul', x: -63, z: 55, floor: 0 },
  { templateId: 'spectral_knight', x: -67, z: 67, floor: 0 },
  { templateId: 'spectral_knight', x: -71, z: 59, floor: 0 },
  { templateId: 'spectral_knight', x: -61, z: 71, floor: 0 },
  { templateId: 'spectral_knight', x: -73, z: 63, floor: 0 },
  { templateId: 'dread_executioner', x: -75, z: 73, floor: 0 },
  { templateId: 'dread_executioner', x: -71, z: 77, floor: 0 },
  { templateId: 'dread_lord_valthor', x: -81, z: 79, floor: 0 },

  // 9. Infernal Caldera (Southeast surface)
  { templateId: 'fire_imp', x: 55, z: 53, floor: 0 },
  { templateId: 'fire_imp', x: 59, z: 57, floor: 0 },
  { templateId: 'fire_imp', x: 53, z: 63, floor: 0 },
  { templateId: 'fire_imp', x: 63, z: 55, floor: 0 },
  { templateId: 'magma_golem', x: 67, z: 67, floor: 0 },
  { templateId: 'magma_golem', x: 71, z: 59, floor: 0 },
  { templateId: 'magma_golem', x: 61, z: 71, floor: 0 },
  { templateId: 'magma_golem', x: 73, z: 65, floor: 0 },
  { templateId: 'abyssal_fiend', x: 75, z: 73, floor: 0 },
  { templateId: 'abyssal_fiend', x: 79, z: 67, floor: 0 },
  { templateId: 'abyssal_fiend', x: 71, z: 77, floor: 0 },
  { templateId: 'pyre_lord_ignaroth', x: 79, z: 79, floor: 0 },

  // 10. PORT SOLIS CONTINENT: Coral Shores, Corsair Cove & Abyssal Reef (floor 0)
  { templateId: 'sand_crab', x: 168, z: -60, floor: 0 },
  { templateId: 'sand_crab', x: 192, z: -56, floor: 0 },
  { templateId: 'sand_crab', x: 216, z: -68, floor: 0 },
  { templateId: 'reef_stalker', x: 186, z: -92, floor: 0 },
  { templateId: 'reef_stalker', x: 224, z: -84, floor: 0 },
  { templateId: 'reef_stalker', x: 238, z: -56, floor: 0 },
  { templateId: 'corsair_deckhand', x: 228, z: -12, floor: 0 },
  { templateId: 'corsair_deckhand', x: 228, z: 14, floor: 0 },
  { templateId: 'corsair_deckhand', x: 260, z: -20, floor: 0 },
  { templateId: 'corsair_marauder', x: 268, z: 18, floor: 0 },
  { templateId: 'corsair_marauder', x: 278, z: -6, floor: 0 },
  { templateId: 'siren_tidecaller', x: 240, z: -26, floor: 0 },
  { templateId: 'siren_tidecaller', x: 282, z: 22, floor: 0 },
  { templateId: 'brine_golem', x: 168, z: 60, floor: 0 },
  { templateId: 'brine_golem', x: 186, z: 84, floor: 0 },
  { templateId: 'brine_golem', x: 216, z: 62, floor: 0 },
  { templateId: 'abyssal_mermidon', x: 216, z: 86, floor: 0 },
  { templateId: 'abyssal_mermidon', x: 240, z: 52, floor: 0 },
  { templateId: 'reef_hydra', x: 262, z: 54, floor: 0 },
  { templateId: 'reef_hydra', x: 282, z: 74, floor: 0 },
  { templateId: 'charybdis_kraken', x: 256, z: 80, floor: 0 },

  // 10b. AETHERPORT EXPANSION: Darkwood Forest, Oathbreaker Bastion & Ironcrown Camp (floor 0, Lv 50+)
  { templateId: 'shadow_wolf', x: 462, z: -76, floor: 0 },
  { templateId: 'shadow_wolf', x: 478, z: -68, floor: 0 },
  { templateId: 'shadow_wolf', x: 494, z: -78, floor: 0 },
  { templateId: 'shadow_wolf', x: 508, z: -64, floor: 0 },
  { templateId: 'shadow_wolf', x: 486, z: -84, floor: 0 },
  { templateId: 'shadow_wolf', x: 488, z: 54, floor: 0 },
  { templateId: 'undead_knight', x: 486, z: 0, floor: 0 },
  { templateId: 'undead_knight', x: 496, z: -12, floor: 0 },
  { templateId: 'undead_knight', x: 508, z: -6, floor: 0 },
  { templateId: 'undead_knight', x: 498, z: 12, floor: 0 },
  { templateId: 'undead_knight', x: 510, z: 8, floor: 0 },
  { templateId: 'undead_knight', x: 516, z: 56, floor: 0 },
  { templateId: 'aether_orc_warlord', x: 506, z: 72, floor: 0 },

  // 11. UNDERGROUND CAVES — NETWORK 1: Goblin & Troll Tunnels (-1, -2)
  { templateId: 'goblin_raider', x: 42, z: -14, floor: -1 },
  { templateId: 'goblin_raider', x: 52, z: -14, floor: -1 },
  { templateId: 'goblin_shaman', x: 60, z: -24, floor: -1 },
  { templateId: 'goblin_shaman', x: 36, z: -32, floor: -1 },
  { templateId: 'cave_troll', x: 54, z: -28, floor: -2 },
  { templateId: 'cave_troll', x: 44, z: -30, floor: -2 },
  { templateId: 'troll_chieftain', x: 38, z: -28, floor: -2 },

  // 12. UNDERGROUND CAVES — NETWORK 2: Orc Underground Fortress (-1, -2, -3)
  { templateId: 'orc_warrior', x: -24, z: -60, floor: -1 },
  { templateId: 'orc_warrior', x: 24, z: -60, floor: -1 },
  { templateId: 'orc_shaman', x: 0, z: -78, floor: -1 },
  { templateId: 'orc_warrior', x: -20, z: -68, floor: -2 },
  { templateId: 'orc_warrior', x: 20, z: -68, floor: -2 },
  { templateId: 'orc_shaman', x: -4, z: -82, floor: -2 },
  { templateId: 'orc_shaman', x: -18, z: -64, floor: -3 },
  { templateId: 'orc_shaman', x: 18, z: -64, floor: -3 },
  { templateId: 'orc_shaman', x: -31, z: -82, floor: -3 },
  { templateId: 'orc_warlord', x: 0, z: -76, floor: -3 },

  // 13. UNDERGROUND CAVES — NETWORK 3: Venomfang Spider Caves (-1, -2, -3)
  { templateId: 'swamp_slime', x: 58, z: -60, floor: -1 },
  { templateId: 'marsh_stalker', x: 78, z: -60, floor: -1 },
  { templateId: 'giant_spider', x: 70, z: -72, floor: -1 },
  { templateId: 'giant_spider', x: 54, z: -68, floor: -2 },
  { templateId: 'giant_spider', x: 82, z: -68, floor: -2 },
  { templateId: 'venom_hydra', x: 68, z: -82, floor: -2 },
  { templateId: 'venom_hydra', x: 56, z: -78, floor: -3 },
  { templateId: 'venom_hydra', x: 80, z: -60, floor: -3 },
  { templateId: 'broodmother_vileweb', x: 68, z: -68, floor: -3 },

  // 14. UNDERGROUND CAVES — NETWORK 4: Minotaur Labyrinth (-1, -2, -3)
  { templateId: 'minotaur_guard', x: 48, z: 16, floor: -1 },
  { templateId: 'minotaur_guard', x: 60, z: 26, floor: -1 },
  { templateId: 'minotaur_archer', x: 74, z: 16, floor: -1 },
  { templateId: 'minotaur_guard', x: 50, z: 10, floor: -2 },
  { templateId: 'minotaur_guard', x: 72, z: 22, floor: -2 },
  { templateId: 'minotaur_archer', x: 62, z: 34, floor: -2 },
  { templateId: 'minotaur_mage', x: 74, z: 34, floor: -2 },
  { templateId: 'minotaur_mage', x: 58, z: 22, floor: -3 },
  { templateId: 'minotaur_mage', x: 78, z: 12, floor: -3 },
  { templateId: 'minotaur_overlord', x: 68, z: 24, floor: -3 },

  // 15. UNDERGROUND CAVES — NETWORK 5: Undead Crypts & Vampire Tombs (-1, -2, -3)
  { templateId: 'skeleton_warrior', x: -60, z: -16, floor: -1 },
  { templateId: 'skeleton_warrior', x: -60, z: 16, floor: -1 },
  { templateId: 'mummy_guardian', x: -80, z: 0, floor: -1 },
  { templateId: 'crypt_ghoul', x: -68, z: 10, floor: -2 },
  { templateId: 'spectral_knight', x: -68, z: 38, floor: -2 },
  { templateId: 'vampire_spawn', x: -68, z: 60, floor: -2 },
  { templateId: 'vampire_spawn', x: -80, z: 56, floor: -3 },
  { templateId: 'vampire_spawn', x: -56, z: 72, floor: -3 },
  { templateId: 'vampire_countess', x: -68, z: 64, floor: -3 },

  // 16. UNDERGROUND CAVES — NETWORK 6: Dragon Lairs (-1, -2, -3)
  { templateId: 'dragon_hatchling', x: -24, z: 62, floor: -1 },
  { templateId: 'dragon_hatchling', x: 24, z: 62, floor: -1 },
  { templateId: 'dragon_hatchling', x: 0, z: 62, floor: -2 },
  { templateId: 'dragon_hatchling', x: -30, z: 74, floor: -2 },
  { templateId: 'dragon_hatchling', x: 30, z: 74, floor: -2 },
  { templateId: 'dragon_hatchling', x: -22, z: 68, floor: -3 },
  { templateId: 'dragon_hatchling', x: 22, z: 68, floor: -3 },
  { templateId: 'elder_wyrm', x: 0, z: 74, floor: -3 },

  // 17. UNDERGROUND CAVES — NETWORK 7: Ancient Magical Ruins (-1, -2)
  { templateId: 'arcane_sentinel', x: -68, z: -68, floor: -1 },
  { templateId: 'arcane_sentinel', x: -54, z: -80, floor: -1 },
  { templateId: 'arcane_sentinel', x: -80, z: -54, floor: -1 },
  { templateId: 'arcane_sentinel', x: -82, z: -80, floor: -2 },
  { templateId: 'arcane_sentinel', x: -56, z: -80, floor: -2 },
  { templateId: 'spellweaver_lich', x: -68, z: -68, floor: -2 },

  // 18. UNDERGROUND CAVES — NETWORK 8: Deep Demon Caves (-1, -2, -3)
  { templateId: 'fire_imp', x: 56, z: 62, floor: -1 },
  { templateId: 'shadow_demon', x: 76, z: 62, floor: -1 },
  { templateId: 'shadow_demon', x: 52, z: 68, floor: -2 },
  { templateId: 'abyssal_fiend', x: 84, z: 68, floor: -2 },
  { templateId: 'abyssal_fiend', x: 56, z: 56, floor: -3 },
  { templateId: 'abyssal_fiend', x: 80, z: 56, floor: -3 },
  { templateId: 'pyre_lord_ignaroth', x: 68, z: 68, floor: -3 },

  // 19. UNDERGROUND CAVES — NETWORK 9: Coastal Sea Caves (-1, -2)
  { templateId: 'sand_crab', x: 224, z: -52, floor: -1 },
  { templateId: 'reef_stalker', x: 240, z: -44, floor: -1 },
  { templateId: 'corsair_deckhand', x: 228, z: 16, floor: -1 },
  { templateId: 'corsair_marauder', x: 244, z: 22, floor: -1 },
  { templateId: 'siren_tidecaller', x: 228, z: -8, floor: -2 },
  { templateId: 'abyssal_mermidon', x: 260, z: -8, floor: -2 },
  { templateId: 'reef_hydra', x: 238, z: 24, floor: -2 },

  // Stage 1: Great North Desert Pack Spawns (grouped in packs of 2-3 along caravan trail)
  // Terrace 1 — Southern Dune Trail (Sunlit Scarab packs)
  { templateId: 'desert_scarab', x: 165, z: -162, floor: 0 },
  { templateId: 'desert_scarab', x: 171, z: -164, floor: 0 },
  { templateId: 'desert_scarab', x: 168, z: -156, floor: 0 },
  { templateId: 'desert_scarab', x: 345, z: -162, floor: 0 },
  { templateId: 'desert_scarab', x: 351, z: -166, floor: 0 },
  // Terrace 2 — Scorched Wadi Trail (Dune Scorpion & Scarab packs)
  { templateId: 'sand_scorpion', x: 320, z: -256, floor: 0 },
  { templateId: 'sand_scorpion', x: 326, z: -260, floor: 0 },
  { templateId: 'desert_scarab', x: 140, z: -256, floor: 0 },
  { templateId: 'desert_scarab', x: 146, z: -262, floor: 0 },
  { templateId: 'sand_scorpion', x: 40, z: -256, floor: 0 },
  { templateId: 'sand_scorpion', x: 46, z: -260, floor: 0 },
  // Terrace 3 — High Plateau Trail (Desert Raider packs)
  { templateId: 'dune_nomad', x: 120, z: -340, floor: 0 },
  { templateId: 'dune_nomad', x: 126, z: -344, floor: 0 },
  { templateId: 'dune_nomad', x: 265, z: -340, floor: 0 },
  { templateId: 'sand_scorpion', x: 271, z: -346, floor: 0 },
  // Terrace 4 — Nile Approach Road
  { templateId: 'dune_nomad', x: 295, z: -396, floor: 0 },
  { templateId: 'desert_scarab', x: 301, z: -394, floor: 0 },
  // Floor -1 Wadi Oasis Tomb guardians
  { templateId: 'desert_scarab', x: 193, z: -269, floor: -1 },
  { templateId: 'sand_scorpion', x: 187, z: -267, floor: -1 },

  // Stage 4: 8 Surface Desert Hunting Ground Packs (Lv.50–92)
  // 1. Scarab Badlands
  { templateId: 'desert_scarab', x: 140, z: -186, floor: 0 },
  { templateId: 'desert_scarab', x: 148, z: -190, floor: 0 },
  { templateId: 'sand_scorpion', x: 162, z: -192, floor: 0 },
  // 2. Scorpion Gulch
  { templateId: 'sand_scorpion', x: 320, z: -188, floor: 0 },
  { templateId: 'sand_scorpion', x: 328, z: -192, floor: 0 },
  { templateId: 'desert_jackal', x: 376, z: -190, floor: 0 },
  // 3. Sun-Bleached Ruins
  { templateId: 'dune_nomad', x: 332, z: -272, floor: 0 },
  { templateId: 'mummy_stalker', x: 342, z: -274, floor: 0 },
  { templateId: 'anubis_guard', x: 386, z: -270, floor: 0 },
  // 4. Nomad Oasis Camp
  { templateId: 'dune_nomad', x: 16, z: -276, floor: 0 },
  { templateId: 'desert_jackal', x: 28, z: -280, floor: 0 },
  { templateId: 'desert_jackal', x: 36, z: -276, floor: 0 },
  // 5. Jackal Ridge
  { templateId: 'desert_jackal', x: 312, z: -348, floor: 0 },
  { templateId: 'desert_jackal', x: 320, z: -352, floor: 0 },
  { templateId: 'dune_nomad', x: 332, z: -348, floor: 0 },
  // 6. Obelisk Terrace
  { templateId: 'mummy_stalker', x: 132, z: -348, floor: 0 },
  { templateId: 'anubis_guard', x: 144, z: -352, floor: 0 },
  { templateId: 'sand_wraith', x: 152, z: -346, floor: 0 },
  // 7. Sphinx Necropolis
  { templateId: 'anubis_guard', x: 286, z: -446, floor: 0 },
  { templateId: 'sun_priestess', x: 300, z: -454, floor: 0 },
  { templateId: 'sphinx_guardian_elite', x: 294, z: -468, floor: 0 },
  // 8. Royal Nile Marsh
  { templateId: 'mummy_stalker', x: -10, z: -492, floor: 0 },
  { templateId: 'sand_wraith', x: -20, z: -486, floor: 0 },
  { templateId: 'sun_priestess', x: -14, z: -504, floor: 0 },

  // Stage 4: 8 Multi-Floor Desert Cave Networks (Floors -1 to -3)
  // Sunken Scarab Warren (F-1..F-2)
  { templateId: 'desert_scarab', x: 146, z: -178, floor: -1 },
  { templateId: 'desert_scarab', x: 156, z: -176, floor: -1 },
  { templateId: 'sand_scorpion', x: 168, z: -182, floor: -1 },
  { templateId: 'obsidian_scarab_elite', x: 152, z: -188, floor: -2 },
  { templateId: 'desert_scarab', x: 162, z: -188, floor: -2 },
  // Scorpion Chasm (F-1..F-2)
  { templateId: 'sand_scorpion', x: 336, z: -182, floor: -1 },
  { templateId: 'sand_scorpion', x: 358, z: -182, floor: -1 },
  { templateId: 'sand_wraith', x: 344, z: -190, floor: -2 },
  { templateId: 'sand_scorpion', x: 368, z: -186, floor: -2 },
  // Sunless Aquifer (F-1..F-2)
  { templateId: 'desert_jackal', x: -10, z: -274, floor: -1 },
  { templateId: 'mummy_stalker', x: 18, z: -276, floor: -1 },
  { templateId: 'sun_priestess', x: 4, z: -284, floor: -2 },
  { templateId: 'anubis_guard', x: -14, z: -268, floor: -2 },
  // Buried Treasury Labyrinth (F-1..F-3)
  { templateId: 'mummy_stalker', x: 344, z: -268, floor: -1 },
  { templateId: 'anubis_guard', x: 374, z: -266, floor: -1 },
  { templateId: 'sand_wraith', x: 352, z: -274, floor: -2 },
  { templateId: 'sun_priestess', x: 382, z: -270, floor: -2 },
  { templateId: 'royal_mummy_elite', x: 362, z: -268, floor: -3 },
  { templateId: 'anubis_guard', x: 370, z: -262, floor: -3 },
  // Obelisk Catacombs (F-1..F-3)
  { templateId: 'mummy_stalker', x: 132, z: -332, floor: -1 },
  { templateId: 'sand_wraith', x: 152, z: -336, floor: -1 },
  { templateId: 'anubis_guard', x: 144, z: -348, floor: -2 },
  { templateId: 'sun_priestess', x: 130, z: -340, floor: -2 },
  { templateId: 'royal_mummy_elite', x: 144, z: -338, floor: -3 },
  { templateId: 'obsidian_scarab_elite', x: 154, z: -342, floor: -3 },
  // Sphinx Undervault (F-1..F-2)
  { templateId: 'anubis_guard', x: 264, z: -414, floor: -1 },
  { templateId: 'sand_wraith', x: 280, z: -416, floor: -1 },
  { templateId: 'sphinx_guardian_elite', x: 270, z: -424, floor: -2 },
  { templateId: 'sun_priestess', x: 282, z: -428, floor: -2 },
  // Great Pyramid Crypts (F-1..F-3) — PHARAOH BOSS SANCTUM on F-3!
  { templateId: 'mummy_stalker', x: 324, z: -456, floor: -1 },
  { templateId: 'anubis_guard', x: 344, z: -468, floor: -1 },
  { templateId: 'royal_mummy_elite', x: 328, z: -474, floor: -2 },
  { templateId: 'sun_priestess', x: 348, z: -468, floor: -2 },
  { templateId: 'sphinx_guardian_elite', x: 336, z: -478, floor: -3 },
  { templateId: 'pharaoh_akhenor', x: 336, z: -464, floor: -3 },
  // Forgotten Tomb of Osiris (F-1..F-3)
  { templateId: 'mummy_stalker', x: -24, z: -454, floor: -1 },
  { templateId: 'anubis_guard', x: -4, z: -466, floor: -1 },
  { templateId: 'sand_wraith', x: -20, z: -472, floor: -2 },
  { templateId: 'sun_priestess', x: -4, z: -474, floor: -2 },
  { templateId: 'royal_mummy_elite', x: -16, z: -464, floor: -3 },
  { templateId: 'sphinx_guardian_elite', x: -6, z: -464, floor: -3 },

  // Part 3: Road to Egypt Roaming Groups (Lv.45–60, rising gradually toward Egypt Gate + Halfway Mini-Boss)
  // Southern Canyon Pass (Sunback Hyena pack, Lv.45)
  { templateId: 'sunback_hyena', x: 56, z: -159, floor: 0 },
  { templateId: 'sunback_hyena', x: 66, z: -161, floor: 0 },
  { templateId: 'sunback_hyena', x: 76, z: -159, floor: 0 },
  { templateId: 'sunback_hyena', x: 84, z: -162, floor: 0 },
  // Southern Pass & Wrecked Caravan (Dustshell Scarab pack, Lv.47)
  { templateId: 'dustshell_scarab', x: 118, z: -160, floor: 0 },
  { templateId: 'dustshell_scarab', x: 128, z: -162, floor: 0 },
  { templateId: 'dustshell_scarab', x: 298, z: -151, floor: 0 },
  { templateId: 'dustshell_scarab', x: 310, z: -150, floor: 0 },
  // Rocky Scrub & South Pass (Sandviper Stalker pack, Lv.49)
  { templateId: 'sandviper_stalker', x: 204, z: -160, floor: 0 },
  { templateId: 'sandviper_stalker', x: 214, z: -162, floor: 0 },
  { templateId: 'sandviper_stalker', x: 256, z: -160, floor: 0 },
  // Campfire Camp 1 & South Watchtower (Canyon Brigand pack, Lv.52)
  { templateId: 'canyon_brigand', x: 165, z: -149, floor: 0 },
  { templateId: 'canyon_brigand', x: 173, z: -149, floor: 0 },
  { templateId: 'canyon_brigand', x: 170, z: -143, floor: 0 },
  { templateId: 'canyon_brigand', x: 384, z: -153, floor: 0 },
  { templateId: 'dustshell_scarab', x: 390, z: -151, floor: 0 },
  // East Canyon Pass -> Terrace 2 Bone Gorge (Sunfire Vulture pack, Lv.54)
  { templateId: 'sunfire_vulture', x: 480, z: -196, floor: 0 },
  { templateId: 'sunfire_vulture', x: 480, z: -222, floor: 0 },
  { templateId: 'sunfire_vulture', x: 416, z: -256, floor: 0 },
  // Halfway Ambush Pass (west of Safe Rest Oasis — Khepri-Tar Mini-Boss Lv.58 + 2 Brigands!)
  { templateId: 'khepri_tar_crusher', x: 82, z: -256, floor: 0 },
  { templateId: 'canyon_brigand', x: 76, z: -258, floor: 0 },
  { templateId: 'canyon_brigand', x: 88, z: -254, floor: 0 },
  // Scorched Ridge Camp & West Canyon Pass (Canyon Brigands & Mirage Nomad Marauders, Lv.52–57)
  { templateId: 'canyon_brigand', x: 29, z: -243, floor: 0 },
  { templateId: 'mirage_nomad_marauder', x: 37, z: -243, floor: 0 },
  { templateId: 'mirage_nomad_marauder', x: 33, z: -237, floor: 0 },
  { templateId: 'sunfire_vulture', x: -84, z: -286, floor: 0 },
  { templateId: 'sunfire_vulture', x: -84, z: -312, floor: 0 },
  // North Gorge Watchtower & Terrace 3 (Mirage Nomad Marauder pack, Lv.57)
  { templateId: 'mirage_nomad_marauder', x: 54, z: -328, floor: 0 },
  { templateId: 'mirage_nomad_marauder', x: 60, z: -328, floor: 0 },
  { templateId: 'mirage_nomad_marauder', x: 314, z: -346, floor: 0 },
  { templateId: 'sunfire_vulture', x: 320, z: -350, floor: 0 },
  // Final Dune Approach before Egypt South Gate (Scorpion Carapace Ravagers, Lv.60)
  { templateId: 'scorpion_carapace_ravager', x: 380, z: -366, floor: 0 },
  { templateId: 'scorpion_carapace_ravager', x: 236, z: -396, floor: 0 },
  { templateId: 'scorpion_carapace_ravager', x: 178, z: -396, floor: 0 },
  // Side Cave 1 — Viper's Crevice (Floor -1)
  { templateId: 'sandviper_stalker', x: 100, z: -146, floor: -1 },
  { templateId: 'sandviper_stalker', x: 108, z: -140, floor: -1 },
  { templateId: 'dustshell_scarab', x: 96, z: -140, floor: -1 },
  // Side Cave 2 — Nomad's Smuggler Den (Floor -1)
  { templateId: 'mirage_nomad_marauder', x: -64, z: -320, floor: -1 },
  { templateId: 'mirage_nomad_marauder', x: -72, z: -326, floor: -1 },
  { templateId: 'canyon_brigand', x: -62, z: -328, floor: -1 },

  // Extra Route 1: Nile Reed & Wetland Bank Trail (Floor 0, Lv.40–68)
  { templateId: 'nile_reed_stalker', x: 514, z: -176, floor: 0 },
  { templateId: 'nile_reed_stalker', x: 514, z: -192, floor: 0 },
  { templateId: 'nile_reed_stalker', x: 514, z: -210, floor: 0 },
  { templateId: 'delta_croc_snapper', x: 514, z: -228, floor: 0 },
  { templateId: 'delta_croc_snapper', x: 514, z: -242, floor: 0 },
  { templateId: 'wetland_lotus_mage', x: 446, z: -352, floor: 0 },
  { templateId: 'wetland_lotus_mage', x: 446, z: -372, floor: 0 },
  { templateId: 'sobek_warden_boss', x: 446, z: -388, floor: 0 },

  // Extra Route 2: Red Sandstone Canyon Pass (Floor 0, Lv.44–62)
  { templateId: 'canyon_sling_raider', x: -46, z: -172, floor: 0 },
  { templateId: 'canyon_sling_raider', x: -46, z: -188, floor: 0 },
  { templateId: 'canyon_sling_raider', x: -16, z: -196, floor: 0 },
  { templateId: 'canyon_dune_ambusher', x: 12, z: -196, floor: 0 },
  { templateId: 'canyon_dune_ambusher', x: 34, z: -180, floor: 0 },
  { templateId: 'redrock_golem', x: -120, z: -276, floor: 0 },
  { templateId: 'redrock_golem', x: -120, z: -304, floor: 0 },
  { templateId: 'redrock_golem', x: -120, z: -326, floor: 0 },
  { templateId: 'canyon_dune_ambusher', x: -100, z: -340, floor: 0 },

  // Extra Route 3: Under-Dune Crystal Tunnel (Floor -1, Lv.48–65)
  { templateId: 'crystal_tunnel_beetle', x: 84, z: -190, floor: -1 },
  { templateId: 'crystal_tunnel_beetle', x: 82, z: -226, floor: -1 },
  { templateId: 'crystal_tunnel_beetle', x: 84, z: -264, floor: -1 },
  { templateId: 'subterranean_mirage_djinn', x: 82, z: -302, floor: -1 },
  { templateId: 'crystal_tunnel_beetle', x: 82, z: -334, floor: -1 },
  { templateId: 'crystal_tunnel_beetle', x: 110, z: -394, floor: -1 },
  { templateId: 'redrock_golem', x: 134, z: -394, floor: -1 },

  // Underground Cave Expansion Spawns (Part c — Approved, All 18 Cave Networks, F-1..-3)
  // 1. Goblin & Troll Tunnels
  { templateId: 'goblin_raider', x: 73, z: -19, floor: -1 },
  { templateId: 'goblin_shaman', x: 89, z: -13, floor: -1 },
  { templateId: 'soot_pick_goblin_sapper', x: 73, z: -29, floor: -1 },
  { templateId: 'goblin_raider', x: 47, z: -43, floor: -1 },
  { templateId: 'soot_pick_goblin_sapper', x: 63, z: -41, floor: -1 },
  { templateId: 'cave_troll', x: 11, z: -15, floor: -2 },
  { templateId: 'troll_chieftain', x: 25, z: -25, floor: -2 },
  { templateId: 'soot_pick_goblin_sapper', x: 9, z: -25, floor: -2 },
  { templateId: 'cave_troll', x: 73, z: -25, floor: -2 },
  { templateId: 'cave_troll', x: 91, z: -29, floor: -2 },

  // 2. Orc Underground Fortress
  { templateId: 'orc_warrior', x: -39, z: -63, floor: -1 },
  { templateId: 'orc_siege_arbalest', x: -41, z: -77, floor: -1 },
  { templateId: 'orc_warrior', x: 39, z: -63, floor: -1 },
  { templateId: 'orc_siege_arbalest', x: 41, z: -77, floor: -1 },
  { templateId: 'orc_shaman', x: -15, z: -97, floor: -1 },
  { templateId: 'orc_warrior', x: 15, z: -97, floor: -1 },
  { templateId: 'ironforge_orc_cleaver', x: -23, z: -99, floor: -2 },
  { templateId: 'orc_siege_arbalest', x: 23, z: -99, floor: -2 },
  { templateId: 'orc_shaman', x: 1, z: -105, floor: -2 },
  { templateId: 'ironforge_orc_cleaver', x: -19, z: -99, floor: -3 },
  { templateId: 'orc_shaman', x: 19, z: -99, floor: -3 },
  { templateId: 'orc_warlord', x: 1, z: -99, floor: -3 },

  // 3. Venomfang Spider Caves
  { templateId: 'giant_spider', x: 93, z: -67, floor: -1 },
  { templateId: 'silk_spitter_recluse', x: 115, z: -63, floor: -1 },
  { templateId: 'giant_spider', x: 115, z: -77, floor: -1 },
  { templateId: 'silk_spitter_recluse', x: 95, z: -79, floor: -2 },
  { templateId: 'chitin_broodguard', x: 117, z: -67, floor: -2 },
  { templateId: 'giant_spider', x: 115, z: -57, floor: -2 },
  { templateId: 'chitin_broodguard', x: 93, z: -67, floor: -3 },
  { templateId: 'chitin_broodguard', x: 117, z: -75, floor: -3 },
  { templateId: 'broodmother_vileweb', x: 115, z: -59, floor: -3 },

  // 4. Minotaur Labyrinth
  { templateId: 'minotaur_guard', x: 89, z: 13, floor: -1 },
  { templateId: 'minotaur_archer', x: 111, z: 13, floor: -1 },
  { templateId: 'minotaur_mage', x: 105, z: 35, floor: -1 },
  { templateId: 'labyrinth_horn_lancer', x: 91, z: 11, floor: -2 },
  { templateId: 'minotaur_archer', x: 115, z: 23, floor: -2 },
  { templateId: 'minotaur_mage', x: 105, z: 37, floor: -2 },
  { templateId: 'labyrinth_horn_lancer', x: 93, z: 25, floor: -3 },
  { templateId: 'minotaur_mage', x: 111, z: 25, floor: -3 },
  { templateId: 'minotaur_overlord', x: 103, z: 11, floor: -3 },

  // 5. Undead Crypts & Vampire Tombs
  { templateId: 'skeleton_warrior', x: -117, z: -15, floor: -1 },
  { templateId: 'crypt_ghoul', x: -95, z: 3, floor: -1 },
  { templateId: 'ossuary_acolyte', x: -117, z: 15, floor: -1 },
  { templateId: 'ossuary_acolyte', x: -117, z: -11, floor: -2 },
  { templateId: 'vampire_spawn', x: -95, z: 27, floor: -2 },
  { templateId: 'crypt_ghoul', x: -117, z: 57, floor: -2 },
  { templateId: 'vampire_spawn', x: -117, z: 53, floor: -3 },
  { templateId: 'vampire_spawn', x: -95, z: 63, floor: -3 },
  { templateId: 'vampire_countess', x: -105, z: 65, floor: -3 },

  // 6. Dragon Lairs
  { templateId: 'fire_imp', x: -27, z: 95, floor: -1 },
  { templateId: 'magma_golem', x: 27, z: 95, floor: -1 },
  { templateId: 'dragon_hatchling', x: 1, z: 105, floor: -1 },
  { templateId: 'magma_golem', x: -29, z: 97, floor: -2 },
  { templateId: 'dragon_hatchling', x: 29, z: 97, floor: -2 },
  { templateId: 'cinder_scale_drake', x: 1, z: 105, floor: -2 },
  { templateId: 'dragon_hatchling', x: -29, z: 97, floor: -3 },
  { templateId: 'magma_golem', x: 29, z: 97, floor: -3 },
  { templateId: 'elder_wyrm', x: 1, z: 99, floor: -3 },

  // 7. Ancient Magical Ruins
  { templateId: 'rune_etched_gargoyle', x: -117, z: -69, floor: -1 },
  { templateId: 'arcane_sentinel', x: -95, z: -69, floor: -1 },
  { templateId: 'rune_etched_gargoyle', x: -107, z: -81, floor: -1 },
  { templateId: 'arcane_sentinel', x: -75, z: -101, floor: -1 },
  { templateId: 'rune_etched_gargoyle', x: -59, z: -101, floor: -1 },
  { templateId: 'mirror_pool_arcanist', x: -117, z: -67, floor: -2 },
  { templateId: 'arcane_sentinel', x: -95, z: -77, floor: -2 },
  { templateId: 'spellweaver_lich', x: -105, z: -69, floor: -2 },

  // 8. Deep Demon Caves
  { templateId: 'shadow_demon', x: 97, z: 55, floor: -1 },
  { templateId: 'brimstone_pyromancer', x: 123, z: 69, floor: -1 },
  { templateId: 'shadow_demon', x: 121, z: 81, floor: -1 },
  { templateId: 'brimstone_pyromancer', x: 97, z: 67, floor: -2 },
  { templateId: 'abyssal_fiend', x: 123, z: 69, floor: -2 },
  { templateId: 'shadow_demon', x: 111, z: 85, floor: -2 },
  { templateId: 'abyssal_fiend', x: 97, z: 67, floor: -3 },
  { templateId: 'brimstone_pyromancer', x: 123, z: 69, floor: -3 },
  { templateId: 'obsidian_dread_knight', x: 109, z: 69, floor: -3 },

  // 9. Coastal Sea Caves
  { templateId: 'reef_stalker', x: 259, z: -49, floor: -1 },
  { templateId: 'siren_tidecaller', x: 297, z: -49, floor: -1 },
  { templateId: 'brine_golem', x: 279, z: -59, floor: -1 },
  { templateId: 'reef_stalker', x: 265, z: 19, floor: -1 },
  { templateId: 'siren_tidecaller', x: 295, z: 19, floor: -1 },
  { templateId: 'abyssal_mermidon', x: 279, z: -17, floor: -2 },
  { templateId: 'brine_golem', x: 313, z: 5, floor: -2 },
  { templateId: 'reef_hydra', x: 295, z: 29, floor: -2 },

  // 10. Egypt Side Tombs
  { templateId: 'desert_scarab', x: 213, z: -265, floor: -1 },
  { templateId: 'mirage_tomb_looter', x: 223, z: -269, floor: -1 },
  { templateId: 'mirage_tomb_looter', x: 41, z: -329, floor: -1 },
  { templateId: 'sand_scorpion', x: 123, z: -143, floor: -1 },
  { templateId: 'mirage_tomb_looter', x: -91, z: -323, floor: -1 },

  // 11. Sunken Scarab Warren
  { templateId: 'desert_scarab', x: 191, z: -183, floor: -1 },
  { templateId: 'gilded_scarab_hatcher', x: 221, z: -183, floor: -1 },
  { templateId: 'gilded_scarab_hatcher', x: 195, z: -183, floor: -2 },
  { templateId: 'desert_scarab', x: 227, z: -183, floor: -2 },
  { templateId: 'obsidian_scarab_elite', x: 209, z: -185, floor: -2 },

  // 12. Scorpion Chasm
  { templateId: 'sand_scorpion', x: 397, z: -183, floor: -1 },
  { templateId: 'chasm_stalker_scorpion', x: 431, z: -183, floor: -1 },
  { templateId: 'chasm_stalker_scorpion', x: 399, z: -183, floor: -2 },
  { templateId: 'sand_scorpion', x: 435, z: -183, floor: -2 },
  { templateId: 'sand_wraith', x: 417, z: -183, floor: -2 },

  // 13. Sunless Aquifer
  { templateId: 'sunken_cistern_lurker', x: -69, z: -269, floor: -1 },
  { templateId: 'mummy_stalker', x: -43, z: -269, floor: -1 },
  { templateId: 'sunken_cistern_lurker', x: -73, z: -269, floor: -2 },
  { templateId: 'mummy_stalker', x: -41, z: -269, floor: -2 },
  { templateId: 'sun_priestess', x: -55, z: -269, floor: -2 },

  // 14. Buried Treasury Labyrinth
  { templateId: 'anubis_guard', x: 417, z: -263, floor: -1 },
  { templateId: 'vault_crossbow_construct', x: 457, z: -263, floor: -1 },
  { templateId: 'vault_crossbow_construct', x: 417, z: -265, floor: -2 },
  { templateId: 'anubis_guard', x: 459, z: -265, floor: -2 },
  { templateId: 'vault_crossbow_construct', x: 415, z: -263, floor: -3 },
  { templateId: 'anubis_guard', x: 455, z: -263, floor: -3 },
  { templateId: 'royal_mummy_elite', x: 435, z: -263, floor: -3 },

  // 15. Obelisk Catacombs
  { templateId: 'sand_wraith', x: 179, z: -339, floor: -1 },
  { templateId: 'hieroglyph_spellguard', x: 215, z: -339, floor: -1 },
  { templateId: 'hieroglyph_spellguard', x: 179, z: -339, floor: -2 },
  { templateId: 'sand_wraith', x: 221, z: -339, floor: -2 },
  { templateId: 'hieroglyph_spellguard', x: 177, z: -339, floor: -3 },
  { templateId: 'royal_mummy_elite', x: 215, z: -339, floor: -3 },

  // 16. Sphinx Undervault
  { templateId: 'anubis_guard', x: 259, z: -373, floor: -1 },
  { templateId: 'sun_priestess', x: 287, z: -373, floor: -1 },
  { templateId: 'anubis_guard', x: 259, z: -373, floor: -2 },
  { templateId: 'sun_priestess', x: 287, z: -373, floor: -2 },
  { templateId: 'sphinx_guardian_elite', x: 273, z: -361, floor: -2 },

  // 17. Great Pyramid Crypts
  { templateId: 'anubis_guard', x: 381, z: -467, floor: -1 },
  { templateId: 'sun_priestess', x: 427, z: -467, floor: -1 },
  { templateId: 'obsidian_scarab_elite', x: 381, z: -461, floor: -2 },
  { templateId: 'sun_priestess', x: 431, z: -461, floor: -2 },
  { templateId: 'anubis_guard', x: 381, z: -467, floor: -3 },
  { templateId: 'obsidian_scarab_elite', x: 431, z: -467, floor: -3 },
  { templateId: 'sun_king_honor_guard', x: 407, z: -467, floor: -3 },

  // 18. Forgotten Tomb of Osiris
  { templateId: 'sand_wraith', x: -97, z: -463, floor: -1 },
  { templateId: 'royal_mummy_elite', x: -61, z: -463, floor: -1 },
  { templateId: 'royal_mummy_elite', x: -101, z: -463, floor: -2 },
  { templateId: 'sand_wraith', x: -61, z: -463, floor: -2 },
  { templateId: 'royal_mummy_elite', x: -97, z: -463, floor: -3 },
  { templateId: 'sand_wraith', x: -55, z: -463, floor: -3 },
  { templateId: 'scales_bearer_judge', x: -77, z: -463, floor: -3 },
];

function snapToWalkable(x: number, z: number, floor: FloorId = 0): { x: number; z: number } {
  const f = normalizeFloor(floor);
  if (isWalkableWorld(x, z, f)) return { x, z };
  for (let r = 2; r <= 12; r += 2) {
    for (let dx = -r; dx <= r; dx += 2) {
      for (let dz = -r; dz <= r; dz += 2) {
        if (isWalkableWorld(x + dx, z + dz, f)) {
          return { x: x + dx, z: z + dz };
        }
      }
    }
  }
  return { x, z };
}

function canStepTransition(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  floor: FloorId = 0
): boolean {
  const f = normalizeFloor(floor);
  const fromCell = getTileAtWorld(fromX, fromZ, f);
  const toCell = getTileAtWorld(toX, toZ, f);
  if (!toCell.walkable) return false;
  if (fromCell.level !== toCell.level && fromCell.kind !== 'stairs' && toCell.kind !== 'stairs') {
    return false;
  }
  return true;
}

function getMonsterRadiusByTemplateId(templateId: string): number {
  const tpl = MONSTER_TEMPLATES[templateId];
  return getMonsterCollisionRadius(tpl ? { id: tpl.id, isBoss: tpl.isBoss } : { id: templateId, isBoss: false });
}

function collectBlockingEntitiesNear(
  floor: FloorId,
  centerX: number,
  centerZ: number,
  range: number,
  ignoreId?: string
): BlockingEntity[] {
  const blockers: BlockingEntity[] = [];
  const rangeSq = range * range;
  for (const pl of players.values()) {
    if (pl.floor !== floor || pl.char.hp <= 0) continue;
    if (ignoreId && pl.id === ignoreId) continue;
    const dx = pl.x - centerX;
    const dz = pl.z - centerZ;
    if (dx * dx + dz * dz > rangeSq) continue;
    blockers.push({
      id: pl.id,
      kind: 'player',
      x: pl.x,
      z: pl.z,
      floor,
      radius: PLAYER_COLLISION_RADIUS,
      alive: true,
    });
  }
  for (const m of monsters.values()) {
    if (m.floor !== floor || m.state === 'dead' || m.hp <= 0) continue;
    if (ignoreId && m.id === ignoreId) continue;
    const dx = m.x - centerX;
    const dz = m.z - centerZ;
    if (dx * dx + dz * dz > rangeSq) continue;
    blockers.push({
      id: m.id,
      kind: 'monster',
      x: m.x,
      z: m.z,
      floor,
      radius: getMonsterRadiusByTemplateId(m.templateId),
      alive: true,
    });
  }
  return blockers;
}

interface KillFeedEntry {
  id: string;
  attackerName: string;
  victimName: string;
  zone: string;
  floor: FloorId;
  justified: boolean;
  timestamp: number;
}
const recentKillFeed: KillFeedEntry[] = [];
const MAX_KILL_FEED = 20;

function resolveActorStep(
  actorId: string,
  actorRadius: number,
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  floor: FloorId
): { x: number; z: number; blocked: boolean; blockedByEntity: boolean } {
  const blockers = collectBlockingEntitiesNear(floor, fromX, fromZ, 6.5, actorId);
  return resolveSmoothPlayerStep(
    fromX,
    fromZ,
    toX,
    toZ,
    actorRadius,
    floor,
    (fx, fz, tx, tz) => canStepTransition(fx, fz, tx, tz, floor),
    blockers,
    actorId
  );
}

function canStepActor(
  actorId: string,
  actorRadius: number,
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  floor: FloorId
): boolean {
  if (!canStepTransition(fromX, fromZ, toX, toZ, floor)) return false;
  const blockers = collectBlockingEntitiesNear(floor, fromX, fromZ, 6.5, actorId);
  return canStepPastEntities(fromX, fromZ, toX, toZ, actorRadius, floor, blockers, actorId);
}

const EXTRA_CAVE_SPAWN_DEFINITIONS: BaseSpawnDef[] = generateAdditionalCaveSpawns(
  SPAWN_DEFINITIONS,
  MONSTER_TEMPLATES
);
const NOCTURNAL_SPAWN_DEFINITIONS: BaseSpawnDef[] =
  buildNocturnalOutdoorSpawns(MONSTER_TEMPLATES);
const EXPANDED_BASE_SPAWNS: BaseSpawnDef[] = [
  ...SPAWN_DEFINITIONS,
  ...EXTRA_CAVE_SPAWN_DEFINITIONS,
  ...EGYPT_CAVE_EXTRA_SPAWNS.map((s) => ({
    templateId: s.templateId,
    x: s.x,
    z: s.z,
    floor: s.floor,
  })),
  ...NOCTURNAL_SPAWN_DEFINITIONS,
];
const UNDERGROUND_OVERHAUL_SPAWNS: BaseSpawnDef[] = buildUndergroundOverhaulSpawns(
  EXPANDED_BASE_SPAWNS,
  MONSTER_TEMPLATES,
  isWalkableWorld,
  (x, z, floor) => getTileAtWorld(x, z, floor).kind,
  isInSafeZone
);
const CATHEDRAL_SPAWNS: BaseSpawnDef[] = buildCathedralSpawns({
  templates: MONSTER_TEMPLATES,
  isWalkable: isWalkableWorld,
  isStairNear: (x, z, floor, radius) => Boolean(findStairPortalNear(x, z, floor, radius)),
  existingSpawns: [...EXPANDED_BASE_SPAWNS, ...UNDERGROUND_OVERHAUL_SPAWNS],
});
const IRONFIST_SPAWNS: BaseSpawnDef[] = buildIronfistSpawns({
  templates: MONSTER_TEMPLATES,
  isWalkable: isWalkableWorld,
  existingSpawns: [...EXPANDED_BASE_SPAWNS, ...UNDERGROUND_OVERHAUL_SPAWNS, ...CATHEDRAL_SPAWNS],
});
const ICE_SPAWNS: BaseSpawnDef[] = buildIceContinentSpawns({
  templates: MONSTER_TEMPLATES,
  isWalkable: isWalkableWorld,
  existingSpawns: [...EXPANDED_BASE_SPAWNS, ...UNDERGROUND_OVERHAUL_SPAWNS, ...CATHEDRAL_SPAWNS, ...IRONFIST_SPAWNS],
});
const FIVE_CITIES_SPAWNS: BaseSpawnDef[] = buildFiveCitiesSpawns({
  templates: MONSTER_TEMPLATES,
  isWalkable: isWalkableWorld,
});
const EXPANDED_SPAWN_DEFINITIONS: BaseSpawnDef[] = [
  ...EXPANDED_BASE_SPAWNS,
  ...UNDERGROUND_OVERHAUL_SPAWNS,
  ...CATHEDRAL_SPAWNS,
  ...IRONFIST_SPAWNS,
  ...ICE_SPAWNS,
  ...FIVE_CITIES_SPAWNS,
];

function initMonsters() {
  monstersByFloor.clear();
  const initialNow = Date.now();
  const cycleSec = clampDayNightCycleSeconds(getWorldConfig().dayNightCycleSeconds);
  const initialDn = computeDayNightState(
    computeServerCycleElapsedSec(initialNow, cycleSec),
    { cycleSeconds: cycleSec, isSurface: true }
  );
  const initialNocturnalActive = initialDn.phase === 'night' || initialDn.phase === 'dusk';

  EXPANDED_SPAWN_DEFINITIONS.forEach((sp, idx) => {
    const tpl = MONSTER_TEMPLATES[sp.templateId];
    if (!tpl) return;
    const floor = normalizeFloor(sp.floor ?? 0);
    const safePos = snapToWalkable(sp.x, sp.z, floor);
    const id = `mob-${idx + 1}`;
    const isNocturnal = Boolean(sp.nocturnalOnly);
    const startHidden = isNocturnal && !initialNocturnalActive;
    const tierPow = computeTieredMonsterPower(tpl);
    const scaledMaxHp = Math.max(tpl.maxHp, Math.round(tpl.maxHp * tierPow.hpMult));
    const mob: ServerMonster = {
      id,
      templateId: sp.templateId,
      floor,
      spawnX: safePos.x,
      spawnZ: safePos.z,
      x: safePos.x,
      z: safePos.z,
      rotY: Math.random() * Math.PI * 2,
      hp: startHidden ? 0 : scaledMaxHp,
      maxHp: scaledMaxHp,
      state: startHidden ? 'dead' : 'idle',
      targetPlayerId: null,
      lastAttackAt: 0,
      respawnAt: startHidden ? initialNow + 5000 : 0,
      wanderTargetX: safePos.x,
      wanderTargetZ: safePos.z,
      nextWanderAt: initialNow + randInt(1500, 5000),
      chasePath: [],
      lastRepathAt: 0,
      nocturnalOnly: isNocturnal,
    };
    monsters.set(id, mob);
    let floorList = monstersByFloor.get(floor);
    if (!floorList) {
      floorList = [];
      monstersByFloor.set(floor, floorList);
    }
    floorList.push(mob);
  });
}

function isVirtualHttpSocket(ws: RealtimeSocket): ws is VirtualHttpSocket {
  return Boolean((ws as VirtualHttpSocket).isVirtualHttp);
}

function enqueueHttpOutbox(outbox: Record<string, unknown>[], payload: Record<string, unknown>) {
  if (payload.type === 'world_delta') {
    const incoming = payload as unknown as WorldDeltaPacket;
    const prevIdx = outbox.findIndex((item) => item.type === 'world_delta');
    if (prevIdx !== -1) {
      const prev = outbox[prevIdx] as unknown as WorldDeltaPacket;
      const playerById = new Map<string, NetworkPlayer>();
      prev.p?.forEach((pl) => playerById.set(pl.id, pl));
      incoming.p?.forEach((pl) => playerById.set(pl.id, pl));
      const ppById = new Map<string, PlayerDeltaPatch>();
      prev.pp?.forEach((pt) => {
        if (!playerById.has(pt[0])) ppById.set(pt[0], pt);
      });
      incoming.pp?.forEach((pt) => {
        if (!playerById.has(pt[0])) ppById.set(pt[0], pt);
      });
      const prSet = new Set<string>([...(prev.pr ?? []), ...(incoming.pr ?? [])]);
      for (const pid of playerById.keys()) prSet.delete(pid);
      for (const pid of prSet) ppById.delete(pid);

      const monsterById = new Map<string, NetworkMonster>();
      prev.m?.forEach((mo) => monsterById.set(mo.id, mo));
      incoming.m?.forEach((mo) => monsterById.set(mo.id, mo));
      const mpById = new Map<string, MonsterDeltaPatch>();
      prev.mp?.forEach((pt) => {
        if (!monsterById.has(pt[0])) mpById.set(pt[0], pt);
      });
      incoming.mp?.forEach((pt) => {
        if (!monsterById.has(pt[0])) mpById.set(pt[0], pt);
      });
      const mrSet = new Set<string>([...(prev.mr ?? []), ...(incoming.mr ?? [])]);
      for (const mid of monsterById.keys()) mrSet.delete(mid);
      for (const mid of mrSet) mpById.delete(mid);

      const mergedEffects = [...(prev.e ?? []), ...(incoming.e ?? [])].slice(-40);
      const merged: WorldDeltaPacket = {
        type: 'world_delta',
        t: incoming.t,
      };
      if (playerById.size > 0) merged.p = Array.from(playerById.values());
      if (ppById.size > 0) merged.pp = Array.from(ppById.values());
      if (prSet.size > 0) merged.pr = Array.from(prSet);
      if (monsterById.size > 0) merged.m = Array.from(monsterById.values());
      if (mpById.size > 0) merged.mp = Array.from(mpById.values());
      if (mrSet.size > 0) merged.mr = Array.from(mrSet);
      if (mergedEffects.length > 0) merged.e = mergedEffects;
      if (incoming.lb !== undefined) merged.lb = incoming.lb;
      else if (prev.lb !== undefined) merged.lb = prev.lb;

      outbox[prevIdx] = merged as unknown as Record<string, unknown>;
      return;
    }
  }
  outbox.push(payload);
  if (outbox.length > 140) {
    outbox.splice(0, outbox.length - 140);
  }
}

function createHttpVirtualSocket(token: string, outbox: Record<string, unknown>[]): VirtualHttpSocket {
  const sock: VirtualHttpSocket = {
    readyState: WebSocket.OPEN,
    isVirtualHttp: true,
    token,
    sendObj: (payload) => {
      if (sock.readyState !== WebSocket.OPEN) return;
      enqueueHttpOutbox(outbox, payload);
    },
    send: (raw) => {
      if (sock.readyState !== WebSocket.OPEN) return;
      try {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        enqueueHttpOutbox(outbox, parsed);
      } catch {
        // ignore invalid raw json
      }
    },
    close: () => {
      sock.readyState = WebSocket.CLOSED;
    },
  };
  return sock;
}

function sendJson(ws: RealtimeSocket, payload: unknown) {
  if (ws.readyState !== WebSocket.OPEN) return;
  if (isVirtualHttpSocket(ws)) {
    ws.sendObj((payload && typeof payload === 'object' ? payload : { value: payload }) as Record<string, unknown>);
    return;
  }
  ws.send(JSON.stringify(payload));
}

function broadcast(payload: unknown, excludeId?: string) {
  let serialized: string | null = null;
  for (const [id, p] of players) {
    if (excludeId && id === excludeId) continue;
    if (p.ws.readyState !== WebSocket.OPEN) continue;
    if (isVirtualHttpSocket(p.ws)) {
      p.ws.sendObj((payload && typeof payload === 'object' ? payload : { value: payload }) as Record<string, unknown>);
    } else {
      if (serialized === null) serialized = JSON.stringify(payload);
      p.ws.send(serialized);
    }
  }
}

function getActiveConditions(p: ServerPlayer, now = Date.now()): ActiveCondition[] {
  const list: ActiveCondition[] = [];
  for (const [id, st] of p.conditions) {
    if (st.expiresAt > now) {
      list.push({ id, expiresAt: st.expiresAt, power: st.power });
    } else {
      p.conditions.delete(id);
    }
  }
  if (p.hasteUntil > now && !list.some((c) => c.id === 'haste')) {
    list.push({ id: 'haste', expiresAt: p.hasteUntil });
  }
  if (p.manaShieldUntil > now && !list.some((c) => c.id === 'mana_shield')) {
    list.push({ id: 'mana_shield', expiresAt: p.manaShieldUntil });
  }
  if (p.ironStanceUntil > now && !list.some((c) => c.id === 'iron_stance')) {
    list.push({ id: 'iron_stance', expiresAt: p.ironStanceUntil });
  }
  if (p.sacredWardUntil > now && !list.some((c) => c.id === 'sacred_ward')) {
    list.push({ id: 'sacred_ward', expiresAt: p.sacredWardUntil });
  }
  return list;
}

function applyCondition(
  p: ServerPlayer,
  id: ConditionId,
  durationMs: number,
  power = 6,
  sourcePlayerId?: string
) {
  const now = Date.now();
  const expiresAt = now + durationMs;
  if (id === 'haste') {
    p.hasteUntil = Math.max(p.hasteUntil, expiresAt);
  } else if (id === 'mana_shield') {
    p.manaShieldUntil = Math.max(p.manaShieldUntil, expiresAt);
  } else if (id === 'iron_stance') {
    p.ironStanceUntil = Math.max(p.ironStanceUntil, expiresAt);
  } else if (id === 'sacred_ward') {
    p.sacredWardUntil = Math.max(p.sacredWardUntil, expiresAt);
  } else {
    const prev = p.conditions.get(id);
    p.conditions.set(id, {
      expiresAt: prev ? Math.max(prev.expiresAt, expiresAt) : expiresAt,
      power: prev ? Math.max(prev.power, power) : power,
      sourcePlayerId: sourcePlayerId ?? prev?.sourcePlayerId,
    });
  }
  p.dirtySync = true;
}

function clearHarmfulConditions(p: ServerPlayer): boolean {
  let cleared = false;
  for (const k of ['poison', 'burning', 'slow'] as ConditionId[]) {
    if (p.conditions.delete(k)) cleared = true;
  }
  if (cleared) p.dirtySync = true;
  return cleared;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

function pruneUnjustifiedKills(raw: unknown, now = Date.now()): number[] {
  if (!Array.isArray(raw)) return [];
  const cutoff = now - PVP_CONFIG.blackSkullWindowMs;
  return raw
    .filter((ts): ts is number => typeof ts === 'number' && Number.isFinite(ts) && ts > cutoff && ts <= now + 60_000)
    .sort((a, b) => a - b)
    .slice(-50);
}

function refreshEffectiveSkull(p: ServerPlayer, now = Date.now()): boolean {
  let changed = false;
  if (p.skull !== 'none' && now >= p.skullUntil) {
    p.skull = 'none';
    p.skullUntil = 0;
    changed = true;
  }
  const pruned = pruneUnjustifiedKills(p.unjustifiedKills, now);
  if (pruned.length !== p.unjustifiedKills.length) {
    p.unjustifiedKills = pruned;
    changed = true;
  }
  p.char.skull = p.skull;
  p.char.skullUntil = p.skullUntil;
  p.char.unjustifiedKills = [...p.unjustifiedKills];
  return changed;
}

function hasSafeZoneProtection(p: ServerPlayer, now = Date.now()): boolean {
  return isInSafeZone(p.x, p.z, p.floor) && p.skull === 'none' && now >= p.combatLockUntil;
}

function canAttackPlayer(
  attacker: ServerPlayer,
  victim: ServerPlayer,
  now = Date.now()
): { ok: boolean; reason?: string } {
  if (!victim || victim.id === attacker.id || victim.char.hp <= 0 || victim.floor !== attacker.floor) {
    return { ok: false, reason: 'Invalid player target.' };
  }
  if (victim.respawnProtectedUntil > now) {
    const secs = Math.max(1, Math.ceil((victim.respawnProtectedUntil - now) / 1000));
    return { ok: false, reason: `${victim.char.name} has spawn protection (${secs}s remaining).` };
  }
  if (hasSafeZoneProtection(victim, now)) {
    return { ok: false, reason: `${victim.char.name} is protected inside a City Safe Zone.` };
  }
  if (
    isInSafeZone(attacker.x, attacker.z, attacker.floor) &&
    victim.skull === 'none' &&
    now >= victim.combatLockUntil &&
    (victim.attackedPlayers.get(attacker.id) || 0) <= now
  ) {
    return { ok: false, reason: 'Leave Safe Zone to attack unskulled players.' };
  }
  return { ok: true };
}

function registerPvpAggression(attacker: ServerPlayer, victim: ServerPlayer, now = Date.now()) {
  if (attacker.respawnProtectedUntil > now) {
    attacker.respawnProtectedUntil = 0;
    sendSystemMessage(attacker, 'Your spawn protection ended when you engaged in PvP!', 'combat');
  }
  attacker.combatLockUntil = Math.max(attacker.combatLockUntil, now + PVP_CONFIG.combatLockDurationMs);
  victim.combatLockUntil = Math.max(victim.combatLockUntil, now + PVP_CONFIG.combatLockDurationMs);
  victim.lastDamageAttackerId = attacker.id;
  victim.lastDamageAt = now;

  const victimAttackedMeFirst = (victim.attackedPlayers.get(attacker.id) || 0) > now;
  const justified = victim.skull !== 'none' || victimAttackedMeFirst;

  if (!justified) {
    attacker.attackedPlayers.set(victim.id, now + PVP_CONFIG.whiteSkullDurationMs);
    if (attacker.skull === 'none') {
      attacker.skull = 'white';
      attacker.skullUntil = now + PVP_CONFIG.whiteSkullDurationMs;
      attacker.char.skull = 'white';
      attacker.char.skullUntil = attacker.skullUntil;
      sendSystemMessage(
        attacker,
        `You gained a White Skull for attacking ${victim.char.name}! Safe zones will not protect you.`,
        'combat'
      );
    } else if (attacker.skull === 'white') {
      attacker.skullUntil = Math.max(attacker.skullUntil, now + PVP_CONFIG.whiteSkullDurationMs);
      attacker.char.skullUntil = attacker.skullUntil;
    }
  } else if (attacker.skull === 'white') {
    attacker.skullUntil = Math.max(attacker.skullUntil, now + PVP_CONFIG.whiteSkullDurationMs);
    attacker.char.skullUntil = attacker.skullUntil;
  }
  attacker.dirtySync = true;
}

function toNetworkPlayer(p: ServerPlayer): NetworkPlayer {
  const now = Date.now();
  refreshEffectiveSkull(p, now);
  return {
    id: p.id,
    name: p.char.name,
    vocation: p.char.vocation,
    level: p.char.level,
    hp: Math.round(p.char.hp),
    maxHp: p.char.maxHp,
    mp: Math.round(p.char.mp),
    maxMp: p.char.maxMp,
    x: round2(p.x),
    z: round2(p.z),
    rotY: round2(p.rotY),
    moving: p.moving,
    zone: getZoneAt(p.x, p.z, p.floor),
    floor: p.floor,
    pvpEnabled: true,
    skull: p.skull,
    skullUntil: p.skullUntil > now ? p.skullUntil : 0,
    respawnProtectedUntil: p.respawnProtectedUntil > now ? p.respawnProtectedUntil : 0,
    inCombat: p.combatLockUntil > now,
    disconnected: p.disconnectedUntil !== null,
    partyId: p.partyId,
    guildId: p.char.guildId,
    guildTag: p.char.guildTag,
    weaponId: p.char.equipment.weapon,
    shieldId: p.char.equipment.shield,
    armorId: p.char.equipment.armor,
    headId: p.char.equipment.head,
    legsId: p.char.equipment.legs,
    bootsId: p.char.equipment.boots,
    amuletId: p.char.equipment.amulet,
    ringId: p.char.equipment.ring,
    backpackId: p.char.equipment.backpack,
    ammoId: p.char.equipment.ammo,
    appearance: p.char.appearance || getDefaultAppearanceForVocation(p.char.vocation),
    hasteUntil: p.hasteUntil,
    manaShieldUntil: p.manaShieldUntil,
    conditions: getActiveConditions(p, now),
    chaseMode: p.chaseMode,
    autoTargetNext: p.autoTargetNext,
  };
}

function toNetworkMonster(m: ServerMonster): NetworkMonster {
  const tpl = MONSTER_TEMPLATES[m.templateId];
  return {
    id: m.id,
    templateId: m.templateId,
    name: tpl.name,
    level: tpl.level,
    zone: tpl.zone,
    floor: m.floor,
    isBoss: tpl.isBoss,
    hp: Math.round(m.hp),
    maxHp: m.maxHp,
    x: round2(m.x),
    z: round2(m.z),
    rotY: round2(m.rotY),
    state: m.state,
    targetPlayerId: m.targetPlayerId,
  };
}

function getPlayerDefense(p: ServerPlayer): number {
  let armor = 0;
  let shieldDef = 0;
  let weaponParry = 0;
  for (const slot of Object.keys(p.char.equipment) as EquipSlot[]) {
    const itemId = p.char.equipment[slot];
    if (!itemId) continue;
    const item = ITEMS[itemId];
    if (!item) continue;
    if (item.armor) armor += item.armor;
    if (slot === 'shield' && item.defense) shieldDef += item.defense;
    if (slot === 'weapon' && item.defense) weaponParry += item.defense;
  }
  const shielding = p.char.skills.shielding?.level ?? 10;
  return armor * 0.55 + shieldDef * 0.35 + weaponParry * 0.16 + shielding * 0.4;
}

function getPlayerMagicBonus(p: ServerPlayer): number {
  let bonus = 0;
  for (const slot of Object.keys(p.char.equipment) as EquipSlot[]) {
    const itemId = p.char.equipment[slot];
    if (!itemId) continue;
    const item = ITEMS[itemId];
    if (item?.magicBonus) bonus += item.magicBonus;
  }
  return bonus;
}

function getPlayerWeaponStats(p: ServerPlayer): {
  attack: number;
  range: number;
  skillKey: SkillKey;
  element: DamageElement;
  weaponCategory: 'sword' | 'axe' | 'club' | 'bow' | 'wand';
  ammoItemIdToConsume?: string;
} {
  const voc = VOCATIONS[p.char.vocation];
  const weaponId = p.char.equipment.weapon;
  const item = weaponId ? ITEMS[weaponId] : undefined;
  const shieldItem = p.char.equipment.shield ? ITEMS[p.char.equipment.shield] : undefined;
  const ammoItem = p.char.equipment.ammo ? ITEMS[p.char.equipment.ammo] : undefined;
  const ringItem = p.char.equipment.ring ? ITEMS[p.char.equipment.ring] : undefined;
  let element: DamageElement = item?.element || 'physical';
  if (!item?.element) {
    if (weaponId === 'wand_of_vortex') element = 'energy';
    else if (weaponId === 'wand_of_inferno') element = 'fire';
    else if (weaponId === 'snakebite_rod') element = 'earth';
    else if (weaponId === 'hailstorm_rod') element = 'ice';
  }
  const skillKey = item?.weaponSkill ?? voc.primarySkill;
  const weaponCategory: 'sword' | 'axe' | 'club' | 'bow' | 'wand' =
    skillKey === 'axe'
      ? 'axe'
      : skillKey === 'club'
      ? 'club'
      : skillKey === 'distance'
      ? 'bow'
      : skillKey === 'magic'
      ? 'wand'
      : 'sword';

  let ammoAttack = 0;
  let ammoElement: DamageElement | undefined;
  let ammoItemIdToConsume: string | undefined;
  if (item?.usesAmmo) {
    const neededSub = item.usesAmmo;
    const bagAmmo = p.char.backpack.find((s) => ITEMS[s.itemId]?.subType === neededSub && s.qty > 0);
    if (ammoItem?.subType === neededSub && ammoItem.attack) {
      ammoAttack = ammoItem.attack;
      ammoElement = ammoItem.element;
      ammoItemIdToConsume = '__equipped_ammo__';
    } else if (shieldItem?.subType === neededSub && shieldItem.attack) {
      ammoAttack = shieldItem.attack;
      ammoElement = shieldItem.element;
      if (bagAmmo) ammoItemIdToConsume = bagAmmo.itemId;
    } else if (bagAmmo && ITEMS[bagAmmo.itemId]?.attack) {
      ammoAttack = ITEMS[bagAmmo.itemId].attack!;
      ammoElement = ITEMS[bagAmmo.itemId].element;
      ammoItemIdToConsume = bagAmmo.itemId;
    }
  }
  if (element === 'physical' && ammoElement) element = ammoElement;

  return {
    attack: (item?.attack ?? 14) + ammoAttack + (ringItem?.attack ?? 0),
    range: item?.range ?? voc.attackRange,
    skillKey,
    element,
    weaponCategory,
    ammoItemIdToConsume,
  };
}

function getArmorAudioTier(p: ServerPlayer): 'cloth' | 'leather' | 'plate' {
  const armorId = p.char.equipment.armor;
  if (
    armorId === 'chain_armor' ||
    armorId === 'scale_armor' ||
    armorId === 'plate_armor' ||
    armorId === 'knight_armor' ||
    armorId === 'dragon_armor' ||
    armorId === 'dragon_scale_mail' ||
    armorId === 'sovereign_plate' ||
    armorId === 'shadow_mail' ||
    armorId === 'sunfire_cuirass'
  ) {
    return 'plate';
  }
  if (
    armorId === 'leather_armor' ||
    armorId === 'studded_armor' ||
    armorId === 'ranger_scale_hauberk' ||
    armorId === 'celestial_hunter_mail'
  ) {
    return 'leather';
  }
  return 'cloth';
}

const playerSkillRateBuckets = new Map<string, Partial<Record<SkillKey, SkillRateLimitBucket>>>();
const playerDummyCooldowns = new Map<string, number>();

function advanceSkill(p: ServerPlayer, skillKey: SkillKey, tries = 1, bypassRateLimit = false) {
  const entry = p.char.skills[skillKey];
  if (!entry || typeof entry !== 'object' || typeof entry.level !== 'number') return;
  if (!Number.isFinite(tries) || tries <= 0) return;

  if (!bypassRateLimit) {
    const nowMs = Date.now();
    let perPlayer = playerSkillRateBuckets.get(p.id);
    if (!perPlayer) {
      perPlayer = {};
      playerSkillRateBuckets.set(p.id, perPlayer);
    }
    const check = checkSkillTrainRateLimit(perPlayer[skillKey], skillKey, nowMs);
    perPlayer[skillKey] = check.nextBucket;
    if (!check.allowed) return;
  }

  const { next, leveledUp } = applySkillTries(entry, skillKey, tries, p.char.vocation);
  p.char.skills[skillKey] = next;
  if (leveledUp > 0) {
    const label = SKILL_LABELS[skillKey] || skillKey;
    pendingEffects.push({
      id: nextId('fx'),
      kind: 'skillup',
      floor: p.floor,
      fromX: p.x,
      fromZ: p.z,
      toX: p.x,
      toZ: p.z,
      element: 'holy',
      text: `${label.toUpperCase()} ${next.level}!`,
    });
    sendSystemMessage(p, `You advanced to ${label} level ${next.level}!`, 'combat');
  }
  p.dirtySync = true;
}

function canCarryAdditionalWeight(char: CharacterData, itemId: string, qty: number): boolean {
  const def = ITEMS[itemId];
  if (!def || qty <= 0) return false;
  const addOz = (def.weight || 0) * qty;
  const curOz = computeCarriedWeight(char);
  const maxOz = getMaxCapacity(char.vocation, char.level);
  return curOz + addOz <= maxOz + 0.05;
}

function addItemToList(
  list: BackpackSlot[],
  maxSlots: number,
  itemId: string,
  qty: number,
  preserveUid?: string
): boolean {
  return addInventoryItemToList(list, maxSlots, itemId, qty, nextId, preserveUid);
}

function addItemToBackpack(
  char: CharacterData,
  itemId: string,
  qty: number,
  bypassCap = false,
  preserveUid?: string
): boolean {
  if (!bypassCap && !canCarryAdditionalWeight(char, itemId, qty)) return false;
  return addItemToList(char.backpack, getMaxBackpackSlots(char), itemId, qty, preserveUid);
}

function consumeItemFromBackpack(char: CharacterData, itemId: string, qty = 1): boolean {
  const idx = char.backpack.findIndex((s) => s.itemId === itemId && s.qty >= qty);
  if (idx === -1) return false;
  char.backpack[idx].qty -= qty;
  if (char.backpack[idx].qty <= 0) {
    char.backpack.splice(idx, 1);
  }
  return true;
}

function grantXp(p: ServerPlayer, amount: number) {
  const prevLevel = p.char.level;
  p.char.xp += amount;
  const newLevel = levelFromXp(p.char.xp);
  if (newLevel > prevLevel) {
    const gained = newLevel - prevLevel;
    const voc = VOCATIONS[p.char.vocation];
    p.char.level = newLevel;
    p.char.maxHp += voc.hpPerLevel * gained;
    p.char.maxMp += voc.mpPerLevel * gained;
    p.char.hp = p.char.maxHp;
    p.char.mp = p.char.maxMp;
    pendingEffects.push({
      id: nextId('fx'),
      kind: 'levelup',
      floor: p.floor,
      fromX: p.x,
      fromZ: p.z,
      toX: p.x,
      toZ: p.z,
      element: 'holy',
      text: `LEVEL ${newLevel}!`,
    });
    sendSystemMessage(p, `Congratulations! You advanced from Level ${prevLevel} to Level ${newLevel}!`, 'system');
    p.char.saveSeq = (p.char.saveSeq || 0) + 1;
    p.char.posX = Number(p.x.toFixed(2));
    p.char.posZ = Number(p.z.toFixed(2));
    p.char.floor = p.floor;
    p.char.zone = getZoneAt(p.x, p.z, p.floor);
    savedSessions.set(p.id, cloneCharacterData(p.char));
    flushWorldStateSync(true);
  } else {
    savedSessions.set(p.id, cloneCharacterData(p.char));
    scheduleWorldPersist();
  }
  p.dirtySync = true;
}

function applyDailyLoginReward(char: CharacterData, now = Date.now()): DailyLoginRewardPacket | null {
  const today = getUtcDateKey(now);
  const lastClaim = sanitizeDailyClaimDate(char.lastDailyClaimDate);
  if (lastClaim === today) return null;

  const yesterday = getPreviousUtcDateKey(today);
  const currentStreak =
    typeof char.dailyStreak === 'number' && Number.isFinite(char.dailyStreak)
      ? Math.max(0, Math.min(10000, Math.floor(char.dailyStreak)))
      : 0;
  const nextStreak = lastClaim === yesterday ? Math.min(10000, Math.max(1, currentStreak) + 1) : 1;
  const tier = getDailyRewardForStreak(nextStreak);

  char.gold = Math.min(999999999, Math.max(0, Math.floor(char.gold || 0)) + tier.gold);
  const grantedItems: { itemId: string; name: string; qty: number }[] = [];
  for (const rewardItem of tier.items) {
    const def = ITEMS[rewardItem.itemId];
    if (!def) continue;
    if (isNonCombatExcludedItem(def)) continue;
    const addedToBag = addItemToBackpack(char, rewardItem.itemId, rewardItem.qty, true);
    if (!addedToBag) {
      addItemToList(char.depot, 40, rewardItem.itemId, rewardItem.qty);
    }
    grantedItems.push({
      itemId: rewardItem.itemId,
      name: def.name,
      qty: rewardItem.qty,
    });
  }

  char.dailyStreak = nextStreak;
  char.lastDailyClaimDate = today;
  char.saveSeq = Math.min(999999999, (char.saveSeq || 0) + 1);

  return {
    streak: nextStreak,
    cycleDay: tier.cycleDay,
    gold: tier.gold,
    items: grantedItems,
    claimDate: today,
  };
}

function sendSystemMessage(p: ServerPlayer, text: string, channel: ChatMessage['channel'] = 'system') {
  sendJson(p.ws, {
    type: 'chat',
    message: {
      id: nextId('msg'),
      channel,
      sender: channel === 'combat' ? 'Combat' : 'Realm',
      text,
      timestamp: Date.now(),
    },
  });
}

function cloneCharacterData(char: CharacterData): CharacterData {
  return JSON.parse(JSON.stringify(char)) as CharacterData;
}

function ensureNormalizedQuests(char: CharacterData) {
  if (!char.quests || typeof char.quests !== 'object') {
    char.quests = {};
  }
  for (const q of QUESTS) {
    char.quests[q.id] = normalizeQuestProgress(q, char.quests[q.id]);
  }
}

function countBackpackItem(char: CharacterData, itemId: string): number {
  let total = 0;
  for (const slot of char.backpack) {
    if (slot.itemId === itemId) total += slot.qty;
  }
  return total;
}

function resolveNpcById(rawId: string) {
  const normalized =
    rawId === 'quest'
      ? 'npc-quest'
      : rawId === 'merchant'
      ? 'npc-merchant'
      : rawId === 'banker'
      ? 'npc-banker'
      : rawId === 'depot'
      ? 'npc-depot'
      : rawId;
  return WORLD_NPCS.find((n) => n.id === normalized) || null;
}

function completeQuestAtomically(p: ServerPlayer, qDef: QuestDef): boolean {
  const prog = normalizeQuestProgress(qDef, p.char.quests[qDef.id]);
  p.char.quests[qDef.id] = prog;
  if (prog.claimed || prog.status === 'completed') {
    return false;
  }

  // Atomic state transition FIRST to guarantee rewards can never be claimed twice
  prog.claimed = true;
  prog.status = 'completed';
  prog.stepIndex = qDef.steps.length;
  prog.stepProgress = 0;
  prog.kills = Math.max(prog.kills, qDef.targetCount);

  const rewardQty = Math.max(1, qDef.rewardItemQty || 1);
  p.char.gold += qDef.rewardGold;
  grantXp(p, qDef.rewardXp);
  addItemToBackpack(p.char, qDef.rewardItemId, rewardQty);

  pendingEffects.push({
    id: nextId('fx'),
    kind: 'levelup',
    fromX: p.x,
    fromZ: p.z,
    toX: p.x,
    toZ: p.z,
    element: 'holy',
    text: `QUEST DONE!`,
  });

  const itemName = ITEMS[qDef.rewardItemId]?.name || qDef.rewardItemId;
  sendSystemMessage(
    p,
    `Quest completed: ${qDef.title}! Received ${qDef.rewardXp} XP, ${qDef.rewardGold} gp & ${rewardQty}x ${itemName}.`,
    'system'
  );
  p.dirtySync = true;
  p.char.saveSeq = (p.char.saveSeq || 0) + 1;
  savedSessions.set(p.id, cloneCharacterData(p.char));
  flushWorldStateSync(true);
  flushPortalStateSync(true);
  return true;
}

function advanceActiveQuestStep(p: ServerPlayer, qDef: QuestDef, amount = 1): boolean {
  const prog = normalizeQuestProgress(qDef, p.char.quests[qDef.id]);
  p.char.quests[qDef.id] = prog;
  if (prog.status !== 'in_progress' || prog.claimed) return false;
  const step = qDef.steps[prog.stepIndex];
  if (!step) return false;

  const prevProg = prog.stepProgress;
  prog.stepProgress = Math.min(step.requiredCount, prog.stepProgress + Math.max(1, amount));
  if (step.type === 'kill_monsters') {
    prog.kills = Math.max(prog.kills, prog.stepProgress);
  }
  if (prog.stepProgress === prevProg && prog.stepProgress < step.requiredCount) return false;

  if (prog.stepProgress >= step.requiredCount) {
    prog.stepIndex += 1;
    prog.stepProgress = 0;
    if (prog.stepIndex >= qDef.steps.length) {
      completeQuestAtomically(p, qDef);
      return true;
    }
    const nextStep = qDef.steps[prog.stepIndex];
    sendSystemMessage(p, `Quest [${qDef.title}] Step ${prog.stepIndex + 1}/${qDef.steps.length}: ${nextStep.instruction}`, 'system');
  }
  p.dirtySync = true;
  return true;
}

function checkPassiveQuestSteps(p: ServerPlayer) {
  const curZone = getZoneAt(p.x, p.z, p.floor);
  for (const qDef of QUESTS) {
    const prog = normalizeQuestProgress(qDef, p.char.quests[qDef.id]);
    p.char.quests[qDef.id] = prog;
    if (prog.status !== 'in_progress' || prog.claimed) continue;

    // Allow at most 2 chained passive checks per tick (e.g. enter_zone -> collect_item if already held)
    for (let guard = 0; guard < 2; guard++) {
      const step = qDef.steps[prog.stepIndex];
      if (!step) break;
      if (step.type === 'go_to_location') {
        const radius = step.radius ?? 5.0;
        const stepFloor = normalizeFloor(step.targetFloor ?? 0);
        if (p.floor === stepFloor && Math.hypot(p.x - step.targetX, p.z - step.targetZ) <= radius) {
          advanceActiveQuestStep(p, qDef, step.requiredCount);
          continue;
        }
      } else if (step.type === 'enter_zone' && step.targetZone) {
        if (curZone === step.targetZone) {
          advanceActiveQuestStep(p, qDef, step.requiredCount);
          continue;
        }
      } else if (step.type === 'collect_item' && step.targetItemId) {
        const held = countBackpackItem(p.char, step.targetItemId);
        if (held > prog.stepProgress) {
          const delta = Math.min(step.requiredCount, held) - prog.stepProgress;
          if (delta > 0) {
            advanceActiveQuestStep(p, qDef, delta);
            continue;
          }
        }
      }
      break;
    }
  }
}

function handleNpcInteract(p: ServerPlayer, rawNpcId: string): boolean {
  const npc = resolveNpcById(rawNpcId);
  if (!npc) {
    sendJson(p.ws, { type: 'quest_error', reason: 'unknown_npc', npcId: rawNpcId });
    return false;
  }
  if (p.floor !== npc.floor) {
    sendSystemMessage(p, `${npc.name} is on another floor.`, 'system');
    return false;
  }
  const dist = Math.hypot(npc.x - p.x, npc.z - p.z);
  if (dist > 6.8) {
    sendJson(p.ws, { type: 'quest_error', reason: 'too_far_from_npc', npcId: npc.id, dist: Number(dist.toFixed(2)) });
    sendSystemMessage(p, `Move closer to speak with ${npc.name} (${Math.round(dist)}m away).`, 'system');
    return false;
  }

  let progressed = false;
  for (const qDef of QUESTS) {
    const prog = normalizeQuestProgress(qDef, p.char.quests[qDef.id]);
    p.char.quests[qDef.id] = prog;
    if (prog.status !== 'in_progress' || prog.claimed) continue;
    const step = qDef.steps[prog.stepIndex];
    if (!step || step.targetNpcId !== npc.id) continue;

    if (step.type === 'talk_to_npc') {
      if (advanceActiveQuestStep(p, qDef, 1)) {
        progressed = true;
        checkPassiveQuestSteps(p);
      }
    } else if (step.type === 'deliver_item' && step.targetItemId) {
      const held = countBackpackItem(p.char, step.targetItemId);
      if (held >= step.requiredCount) {
        if (consumeItemFromBackpack(p.char, step.targetItemId, step.requiredCount)) {
          advanceActiveQuestStep(p, qDef, step.requiredCount);
          progressed = true;
          checkPassiveQuestSteps(p);
        }
      } else {
        const itemName = ITEMS[step.targetItemId]?.name || step.targetItemId;
        sendJson(p.ws, { type: 'quest_error', reason: 'missing_delivery_item', questId: qDef.id });
        sendSystemMessage(p, `${npc.name} needs ${step.requiredCount}x ${itemName}.`, 'system');
      }
    }
  }
  return progressed;
}

const premiumLastActiveByPlayerId = new Map<string, boolean>();
const premiumReconcileLastAtByAccount = new Map<string, number>();
const premiumGateBlockedLastAtByPlayer = new Map<string, number>();

function resolveCanonicalAccountIdForPlayer(p: ServerPlayer): string {
  const metaAccId = getOrInitCharacterMeta(p.id).accountId;
  if (metaAccId) return resolveCanonicalAccountId(metaAccId);
  if (p.char.ownerUid) return resolveCanonicalAccountId(p.char.ownerUid);
  return '';
}

function isPlayerIceContinentPremium(p: ServerPlayer, now = Date.now()): boolean {
  const canonicalId = resolveCanonicalAccountIdForPlayer(p);
  if (canonicalId && isPremiumActive(getPremiumRecord(canonicalId, now), now)) return true;
  const metaAccId = getOrInitCharacterMeta(p.id).accountId;
  if (metaAccId && metaAccId !== canonicalId && isPremiumActive(getPremiumRecord(metaAccId, now), now)) return true;
  const ownerId = p.char.ownerUid;
  if (ownerId && ownerId !== canonicalId && isPremiumActive(getPremiumRecord(ownerId, now), now)) return true;
  if (canonicalId) {
    const lastReconcileAt = premiumReconcileLastAtByAccount.get(canonicalId) || 0;
    if (now - lastReconcileAt >= 5_000) {
      premiumReconcileLastAtByAccount.set(canonicalId, now);
      reconcilePaidOrdersForAccount(canonicalId, resolveCanonicalAccountId, getAllAliasIdsForCanonical, now);
      if (isPremiumActive(getPremiumRecord(canonicalId, now), now)) return true;
    }
  }
  return false;
}

function syncPremiumToOnlineAccount(
  rawAccountId: string,
  reason: 'activated' | 'extended' | 'revoked' | 'expired' | 'retry',
  details?: { orderId?: string; referenceNumber?: string; message?: string }
): { ok: boolean; onlineClientsNotified: number; queuedForOfflineLogin: boolean; error?: string } {
  const canonicalId = resolveCanonicalAccountId(rawAccountId);
  if (!canonicalId) {
    return { ok: false, onlineClientsNotified: 0, queuedForOfflineLogin: false, error: 'Missing canonical account ID.' };
  }
  const now = Date.now();
  const snapshot = getPremiumStatusSnapshot(canonicalId, now);
  const existingRec = getPremiumRecord(canonicalId);
  const pendingNote = existingRec?.pendingNotification || null;

  const fallbackMessage =
    details?.message ||
    (reason === 'activated'
      ? `Your Premium Membership is now ACTIVE until ${new Date(snapshot.expiresAtMs).toISOString().slice(0, 10)}!`
      : reason === 'extended'
        ? `Your Premium Membership has been extended until ${new Date(snapshot.expiresAtMs).toISOString().slice(0, 10)}!`
        : reason === 'revoked'
          ? 'Your Premium Membership has been updated by an administrator.'
          : reason === 'expired'
            ? 'Your Premium Membership has expired. Renew in the Premium Store to regain Ice Continent & Sanctum access.'
            : null);

  const notification = pendingNote
    ? pendingNote
    : fallbackMessage && reason !== 'retry'
      ? {
          kind: reason,
          message: fallbackMessage,
          createdAtMs: now,
          orderId: details?.orderId || snapshot.orderId,
          expiresAtMs: snapshot.expiresAtMs,
        }
      : null;

  let onlineClientsNotified = 0;
  for (const live of players.values()) {
    const liveCanonical = resolveCanonicalAccountIdForPlayer(live);
    if (liveCanonical !== canonicalId) continue;
    premiumLastActiveByPlayerId.set(live.id, snapshot.active);
    if (live.ws.readyState === WebSocket.OPEN) {
      try {
        sendJson(live.ws, {
          type: 'premium_status_update',
          premium: snapshot,
          notification,
        });
        if (notification?.message) {
          sendSystemMessage(live, notification.message, 'system');
        }
        onlineClientsNotified += 1;
      } catch {
        // Leave pendingNotification queued so player receives it on next reconnect/login
      }
    }
  }

  // Only consume pending notification once delivered to an active online socket;
  // offline players always keep it queued for their next login.
  if (onlineClientsNotified > 0 && pendingNote) {
    consumePendingPremiumNotification(canonicalId);
  }

  return {
    ok: true,
    onlineClientsNotified,
    queuedForOfflineLogin: onlineClientsNotified === 0,
  };
}

function isInsideAnyPremiumRegionWorld(x: number, z: number): boolean {
  return isInsideIceContinentWorld(x, z) || isInsideFiveCitiesWorld(x, z);
}

function isAnyPremiumRegionZone(zone: string | null | undefined): boolean {
  return isIceContinentZone(zone) || isFiveCitiesZone(zone);
}

function isNearAnyFiveCityNpcByBehavior(p: ServerPlayer, behavior: string, maxDist = 7.5): boolean {
  for (const d of FIVE_CITIES_DIALOGUES) {
    if (d.behavior !== behavior) continue;
    const npc = resolveNpcById(d.id);
    if (npc && npc.floor === p.floor && Math.hypot(npc.x - p.x, npc.z - p.z) <= maxDist) {
      return true;
    }
  }
  return false;
}

function relocatePlayerFromExpiredPremiumZone(p: ServerPlayer, reason: string) {
  const safeLanding = snapToWalkable(-15, -13, 0);
  p.floor = 0;
  p.x = safeLanding.x;
  p.z = safeLanding.z;
  p.moving = false;
  p.clickPath = [];
  p.chasePath = [];
  p.autoAttack = false;
  p.targetId = null;
  p.targetKind = null;
  p.char.floor = 0;
  p.char.posX = round2(p.x);
  p.char.posZ = round2(p.z);
  p.char.zone = getZoneAt(p.x, p.z, 0);
  p.dirtySync = true;
  savedSessions.set(p.id, cloneCharacterData(p.char));
  scheduleWorldPersist();
  sendJson(p.ws, { type: 'path_preview', path: [] });
  sendJson(p.ws, {
    type: 'floor_changed',
    floor: 0,
    x: p.char.posX,
    z: p.char.posZ,
    zone: p.char.zone,
    label: 'Eldoria Temple',
  });
  sendPremiumGateBlocked(p, reason);
  sendSystemMessage(p, reason, 'system');
}

function sendPremiumGateBlocked(p: ServerPlayer, message?: string) {
  sendJson(p.ws, {
    type: 'premium_gate_blocked',
    reason: 'premium_required',
    message:
      message ||
      'This Premium Realm (Ice Continent, Aurelion, Sylvaris, Azrakar, Frosthaven, or Dreadmoor) requires an active 30-day Premium Membership.',
  });
}

function sendPremiumGateBlockedThrottled(p: ServerPlayer, now = Date.now(), cooldownMs = 2500) {
  const lastAt = premiumGateBlockedLastAtByPlayer.get(p.id) || 0;
  if (now - lastAt < cooldownMs) return;
  premiumGateBlockedLastAtByPlayer.set(p.id, now);
  sendPremiumGateBlocked(p);
}

function tryTriggerStairs(p: ServerPlayer, now = Date.now()): boolean {
  if (now - p.lastStairAt < 900) return false;
  const portal = findStairPortalNear(p.x, p.z, p.floor, 1.9);
  if (!portal) return false;
  if (isInsideAnyPremiumRegionWorld(portal.toX, portal.toZ) && !isPlayerIceContinentPremium(p, now)) {
    sendPremiumGateBlocked(p);
    return false;
  }
  p.lastStairAt = now;
  p.floor = portal.toFloor;
  const landing = snapToWalkable(
    isWalkableWorld(portal.exitX, portal.exitZ, portal.toFloor) ? portal.exitX : portal.toX,
    isWalkableWorld(portal.exitX, portal.exitZ, portal.toFloor) ? portal.exitZ : portal.toZ,
    portal.toFloor
  );
  p.x = landing.x;
  p.z = landing.z;
  p.moving = false;
  p.clickPath = [];
  p.chasePath = [];
  p.autoAttack = false;
  p.targetId = null;
  p.targetKind = null;
  p.char.floor = p.floor;
  p.char.posX = round2(p.x);
  p.char.posZ = round2(p.z);
  p.char.zone = getZoneAt(p.x, p.z, p.floor);
  p.dirtySync = true;
  sendJson(p.ws, { type: 'path_preview', path: [] });
  sendJson(p.ws, {
    type: 'floor_changed',
    floor: p.floor,
    x: p.char.posX,
    z: p.char.posZ,
    zone: p.char.zone,
    label: portal.label,
  });
  sendSystemMessage(
    p,
    portal.toFloor < 0
      ? `Descended stairs into ${portal.caveNetwork} (Floor ${portal.toFloor}).`
      : `Ascended stairs to ${portal.label} (Surface).`,
    'system'
  );
  syncSelfCharacter(p);
  return true;
}

function syncSelfCharacter(p: ServerPlayer) {
  const now = Date.now();
  refreshEffectiveSkull(p, now);
  p.char.floor = p.floor;
  p.char.zone = getZoneAt(p.x, p.z, p.floor);
  p.char.posX = Number(p.x.toFixed(2));
  p.char.posZ = Number(p.z.toFixed(2));
  ensureNormalizedQuests(p.char);
  savedSessions.set(p.id, cloneCharacterData(p.char));
  scheduleWorldPersist();
  const frags24h = p.unjustifiedKills.filter((ts) => ts >= now - PVP_CONFIG.redSkullWindowMs).length;
  const frags7d = p.unjustifiedKills.filter((ts) => ts >= now - PVP_CONFIG.blackSkullWindowMs).length;
  if (p.ws.readyState === WebSocket.OPEN) {
    sendJson(p.ws, {
      type: 'self_sync',
      character: p.char,
      pvpEnabled: true,
      skull: p.skull,
      skullUntil: p.skullUntil,
      pvpFrags: { last24h: frags24h, last7d: frags7d },
      respawnProtectedUntil: p.respawnProtectedUntil,
      combatLockUntil: p.combatLockUntil,
      partyId: p.partyId,
      autoAttack: p.autoAttack,
      targetId: p.targetId,
      targetKind: p.targetKind,
      chaseMode: p.chaseMode,
      autoTargetNext: p.autoTargetNext,
      attackSpeedMult: p.attackSpeedMult,
      conditions: getActiveConditions(p, now),
      serverTime: now,
      cooldowns: {
        spells: p.spellCooldowns,
        groups: p.groupCooldowns,
      },
    });
  }
  p.dirtySync = false;
}

function broadcastPartyState(partyId: string) {
  const party = parties.get(partyId);
  if (!party) return;
  const members: PartyState['members'] = [];
  for (const pid of party.memberIds) {
    const pl = players.get(pid);
    if (pl) {
      members.push({
        id: pl.id,
        name: pl.char.name,
        vocation: pl.char.vocation,
        level: pl.char.level,
        hp: Math.round(pl.char.hp),
        maxHp: pl.char.maxHp,
      });
    }
  }
  const state: PartyState = {
    id: party.id,
    leaderId: party.leaderId,
    members,
    sharedXp: party.sharedXp,
  };
  for (const pid of party.memberIds) {
    const pl = players.get(pid);
    if (pl) sendJson(pl.ws, { type: 'party_update', party: state });
  }
}

function handleMonsterDeath(m: ServerMonster, killer: ServerPlayer) {
  const tpl = MONSTER_TEMPLATES[m.templateId];
  m.state = 'dead';
  m.hp = 0;
  m.targetPlayerId = null;
  const cfgRate = getWorldConfig();
  const respawnRate = Math.max(0.5, Math.min(5, cfgRate.respawnRate ?? 1.5));
  m.respawnAt =
    Date.now() + computeMonsterRespawnDelayMs(tpl, respawnRate, { floor: m.floor });
  recordCharacterMonsterKill(killer.id);
  const evtMult = computeActiveEventMultipliers(getZoneAt(m.x, m.z, m.floor), m.floor);
  const expansionKey = (killer.char as { ownerUid?: string }).ownerUid || killer.id;
  recordExpansionMonsterKill(expansionKey, m.templateId);
  if (m.templateId) {
    recordBossKillTimestamp(m.templateId);
  }

  // Generate authoritative Loot Bag in 3D world with real instance UIDs
  const gold = Math.max(
    1,
    Math.round(randInt(tpl.goldMin, tpl.goldMax) * cfgRate.lootRate * evtMult.goldMult)
  );
  const droppedItems: WorldLootItem[] = [];
  const eligibleLoot = tpl.lootTable.filter((entry) => {
    const def = ITEMS[entry.itemId];
    if (!def) return false;
    if (isNonCombatExcludedItem(def)) return false;
    // Level-appropriate monster loot scaling:
    // Low-level monsters only drop low-level combat equipment; high-tier gear is reserved for high-level monsters/bosses
    return isLevelAppropriateLoot(tpl, def);
  });
  for (const entry of eligibleLoot) {
    if (Math.random() <= Math.min(0.98, entry.chance * cfgRate.lootRate)) {
      droppedItems.push({ uid: nextId('inst'), itemId: entry.itemId, qty: 1 });
    }
  }
  // Balanced extra loot roll: bosses always get 1 extra roll, regular monsters have a small 15% chance, elites get none
  if (eligibleLoot.length > 0) {
    const isElite = m.templateId.includes('_elite');
    const shouldRollExtra = tpl.isBoss || (!isElite && Math.random() < 0.15);
    if (shouldRollExtra) {
      const nonLegPool = eligibleLoot.filter((e) => ITEMS[e.itemId]?.rarity !== 'legendary');
      const bonusPool = nonLegPool.length > 0 ? nonLegPool : eligibleLoot;
      const pick = bonusPool[randInt(0, bonusPool.length - 1)];
      droppedItems.push({ uid: nextId('inst'), itemId: pick.itemId, qty: 1 });
    }
  }
  // Boss monsters guarantee at least one rare/epic/legendary item drop
  if (tpl.isBoss) {
    const hasHigh = droppedItems.some((it) => isHighRarity(ITEMS[it.itemId]?.rarity));
    if (!hasHigh) {
      const rarePool = eligibleLoot.filter((e) => isHighRarity(ITEMS[e.itemId]?.rarity));
      if (rarePool.length > 0) {
        const pick = rarePool[randInt(0, rarePool.length - 1)];
        droppedItems.push({ uid: nextId('inst'), itemId: pick.itemId, qty: 1 });
      }
    }
  }
  // Guarantee active collect_item quest trophy drop for the killer so quest progression is deterministic
  for (const qDef of QUESTS) {
    const prog = normalizeQuestProgress(qDef, killer.char.quests[qDef.id]);
    if (prog.status !== 'in_progress' || prog.claimed) continue;
    const step = qDef.steps[prog.stepIndex];
    if (
      step &&
      step.type === 'collect_item' &&
      step.targetItemId &&
      step.targetMonsterIds?.includes(m.templateId) &&
      !droppedItems.some((it) => it.itemId === step.targetItemId)
    ) {
      droppedItems.push({ uid: nextId('inst'), itemId: step.targetItemId, qty: 1 });
    }
  }
  // Additive vocation- & level-balanced bonus loot (never removes existing drops)
  const classBonusDrops = rollClassBalancedBonusLoot(tpl.level, killer.char.vocation, Boolean(tpl.isBoss));
  for (const bDrop of classBonusDrops) {
    if (ITEMS[bDrop.itemId]) {
      droppedItems.push({ uid: nextId('inst'), itemId: bDrop.itemId, qty: bDrop.qty });
    }
  }
  const hasRare = droppedItems.some((it) => isHighRarity(ITEMS[it.itemId]?.rarity));
  const now = Date.now();
  const bag: WorldLootBag = {
    id: nextId('loot'),
    x: Number(m.x.toFixed(2)),
    z: Number(m.z.toFixed(2)),
    floor: m.floor,
    gold,
    items: droppedItems,
    monsterName: tpl.name,
    ownerId: killer.id,
    createdAt: now,
    expiresAt: now + (hasRare ? 300_000 : 180_000),
    hasRare,
    persistenceState: hasRare ? 'persistent' : 'ephemeral',
  };
  lootBags.set(bag.id, bag);
  scheduleWorldPersist();
  broadcast({ type: 'loot_spawn', bag });
  if (hasRare) {
    sendSystemMessage(killer, `Rare treasure glimmering inside ${tpl.name}'s corpse!`, 'combat');
  }

  const lootSummary = [
    gold > 0 ? `${gold} gp` : null,
    ...droppedItems.map((it) => ITEMS[it.itemId]?.name || it.itemId),
  ]
    .filter(Boolean)
    .join(', ');

  // Stop attacking dead target — or auto-select next nearest living monster on the same floor
  for (const pl of players.values()) {
    if (pl.targetId === m.id) {
      const wasAttacking = pl.autoAttack;
      pl.chasePath = [];
      if (pl.autoTargetNext && !isInSafeZone(pl.x, pl.z, pl.floor)) {
        let nextMob: ServerMonster | null = null;
        let bestD = 15;
        for (const cand of monsters.values()) {
          if (cand.id === m.id || cand.state === 'dead' || cand.floor !== pl.floor) continue;
          const d = Math.hypot(cand.x - pl.x, cand.z - pl.z);
          if (d < bestD) {
            bestD = d;
            nextMob = cand;
          }
        }
        if (nextMob) {
          pl.targetId = nextMob.id;
          pl.targetKind = 'monster';
          pl.autoAttack = wasAttacking;
          pl.followSuspended = false;
        } else {
          pl.targetId = null;
          pl.targetKind = null;
          pl.autoAttack = false;
        }
      } else {
        pl.targetId = null;
        pl.targetKind = null;
        pl.autoAttack = false;
      }
      pl.dirtySync = true;
    }
  }

  // XP Distribution (with Party Shared XP bonus on same floor)
  let recipients: ServerPlayer[] = [killer];
  if (killer.partyId) {
    const party = parties.get(killer.partyId);
    if (party && party.sharedXp) {
      const nearbyMembers: ServerPlayer[] = [];
      for (const mid of party.memberIds) {
        const mp = players.get(mid);
        if (mp && mp.floor === m.floor && Math.hypot(mp.x - m.x, mp.z - m.z) <= 28) {
          nearbyMembers.push(mp);
        }
      }
      if (nearbyMembers.length > 0) recipients = nearbyMembers;
    }
  }

  const partyBonus = recipients.length > 1 ? 1.25 : 1.0;
  const xpEach = Math.max(
    1,
    Math.round(
      (tpl.xpReward *
        computeMonsterXpMultiplier(tpl) *
        partyBonus *
        getWorldConfig().xpRate *
        evtMult.xpMult) /
        recipients.length
    )
  );
  for (const rec of recipients) {
    grantXp(rec, xpEach);
    const maxSoul = rec.char.maxSoul || 100;
    const curSoul = typeof rec.char.soul === 'number' ? rec.char.soul : maxSoul;
    if (curSoul < maxSoul) {
      rec.char.soul = Math.min(maxSoul, curSoul + (tpl.isBoss ? 3 : 1));
      rec.dirtySync = true;
    }
    // Server-authoritative kill_monsters step progression (strictly active step only)
    for (const qDef of QUESTS) {
      const prog = normalizeQuestProgress(qDef, rec.char.quests[qDef.id]);
      rec.char.quests[qDef.id] = prog;
      if (prog.status !== 'in_progress' || prog.claimed) continue;
      const step = qDef.steps[prog.stepIndex];
      if (step && step.type === 'kill_monsters' && step.targetMonsterIds?.includes(m.templateId)) {
        advanceActiveQuestStep(rec, qDef, 1);
      }
    }
    sendSystemMessage(
      rec,
      `Slain ${tpl.name} (+${xpEach} XP). Loot of ${tpl.name}: ${lootSummary || 'nothing'}.`,
      'combat'
    );
  }
}

function handlePlayerDeath(victim: ServerPlayer, killerName: string, killerPlayer?: ServerPlayer) {
  const now = Date.now();
  const deathX = victim.x;
  const deathZ = victim.z;
  const blessingsUsed = Math.max(0, Math.min(5, victim.char.blessings || 0));

  // Cancel any active trades BEFORE moving items into corpse bag (prevents item dupe)
  cancelTradesForPlayer(victim.id, 'Trade cancelled: player died.');
  recordCharacterDeath(victim.id, killerName);

  // Attribute PvP kill (justified vs unjustified frag + Red/Black skull escalation)
  const resolvedKiller =
    killerPlayer ||
    (victim.lastDamageAttackerId && now - victim.lastDamageAt <= 15_000
      ? players.get(victim.lastDamageAttackerId)
      : undefined);
  const isPvpDeath = Boolean(resolvedKiller && resolvedKiller.id !== victim.id);
  if (resolvedKiller && resolvedKiller.id !== victim.id) {
    const victimAttackedKillerFirst = (victim.attackedPlayers.get(resolvedKiller.id) || 0) > now;
    const justifiedKill = victim.skull !== 'none' || victimAttackedKillerFirst;
    if (!justifiedKill) {
      resolvedKiller.unjustifiedKills = pruneUnjustifiedKills(
        [...resolvedKiller.unjustifiedKills, now],
        now
      );
      resolvedKiller.char.unjustifiedKills = [...resolvedKiller.unjustifiedKills];
      const frags24h = resolvedKiller.unjustifiedKills.filter(
        (ts) => ts >= now - PVP_CONFIG.redSkullWindowMs
      ).length;
      const frags7d = resolvedKiller.unjustifiedKills.filter(
        (ts) => ts >= now - PVP_CONFIG.blackSkullWindowMs
      ).length;

      if (frags7d >= PVP_CONFIG.blackSkullFragThreshold) {
        resolvedKiller.skull = 'black';
        resolvedKiller.skullUntil = now + PVP_CONFIG.blackSkullDurationMs;
        sendSystemMessage(
          resolvedKiller,
          `Black Skull gained (${frags7d} unjustified kills in 7 days)! Safe zones cannot protect you.`,
          'combat'
        );
      } else if (
        frags24h >= PVP_CONFIG.redSkullFragThreshold &&
        resolvedKiller.skull !== 'black'
      ) {
        resolvedKiller.skull = 'red';
        resolvedKiller.skullUntil = now + PVP_CONFIG.redSkullDurationMs;
        sendSystemMessage(
          resolvedKiller,
          `Red Skull gained (${frags24h} unjustified kills in 24h)! Safe zones cannot protect you.`,
          'combat'
        );
      } else {
        sendSystemMessage(
          resolvedKiller,
          `Unjustified kill recorded against ${victim.char.name} (${frags24h}/${PVP_CONFIG.redSkullFragThreshold} frags in 24h for Red Skull).`,
          'combat'
        );
      }
      resolvedKiller.char.skull = resolvedKiller.skull;
      resolvedKiller.char.skullUntil = resolvedKiller.skullUntil;
      resolvedKiller.dirtySync = true;
      savedSessions.set(resolvedKiller.id, cloneCharacterData(resolvedKiller.char));
    } else {
      sendSystemMessage(
        resolvedKiller,
        `Justified kill on ${victim.char.name} — no frag penalty.`,
        'combat'
      );
    }
  }

  // Clear targeting lock on any player currently targeting the victim so they don't chase into Temple
  for (const other of players.values()) {
    if (other.id !== victim.id && other.targetKind === 'player' && other.targetId === victim.id) {
      other.targetId = null;
      other.targetKind = null;
      other.autoAttack = false;
      other.chasePath = [];
      other.dirtySync = true;
    }
  }

  // XP & skill penalties from centralized PVP_CONFIG (~5% XP and ~5% skill progress)
  const xpLost = Math.floor(victim.char.xp * PVP_CONFIG.deathXpLossRatio);
  victim.char.xp = Math.max(0, victim.char.xp - xpLost);
  const recalculatedLevel = Math.max(1, levelFromXp(victim.char.xp));
  if (recalculatedLevel < victim.char.level) {
    const voc = VOCATIONS[victim.char.vocation];
    victim.char.level = recalculatedLevel;
    victim.char.maxHp = voc.baseHp + (recalculatedLevel - 1) * voc.hpPerLevel;
    victim.char.maxMp = voc.baseMp + (recalculatedLevel - 1) * voc.mpPerLevel;
  }

  const skillLossRatio = PVP_CONFIG.deathSkillLossRatio;
  const skillsDropped: string[] = [];
  for (const key of Object.keys(victim.char.skills) as SkillKey[]) {
    const cur = victim.char.skills[key];
    if (!cur) continue;
    const { next, lostLevel } = applySkillDeathLoss(cur, key, skillLossRatio);
    victim.char.skills[key] = next;
    if (lostLevel) {
      skillsDropped.push(`${SKILL_LABELS[key]} -> ${next.level}`);
    }
  }

  // Atomic equipment (10% chance reduced by blessings), full backpack & gold transfer into corpse bag
  // unless Amulet of Safeguard or Amulet of Loss is equipped (in which case the amulet is consumed instead)
  const amuletItemId = victim.char.equipment.amulet;
  const hasAmuletOfSafeguard = amuletItemId === 'amulet_of_safeguard';
  const hasAmuletOfLoss = amuletItemId === 'amulet_of_loss';
  const equipUids = getOrInitEquipUids(victim.id, victim.char);
  const droppedItems: { itemId: string; name: string; qty: number }[] = [];
  const droppedBagItems: WorldLootItem[] = [];
  let droppedGold = 0;
  let amuletOfLossUsed = false;
  let amuletOfSafeguardUsed = false;

  if (hasAmuletOfSafeguard || hasAmuletOfLoss) {
    delete victim.char.equipment.amulet;
    delete equipUids.amulet;
    if (hasAmuletOfSafeguard) amuletOfSafeguardUsed = true;
    else amuletOfLossUsed = true;
  } else {
    const equipDropChance =
      blessingsUsed > 0
        ? Math.max(0, PVP_CONFIG.deathEquipDropChance * (1 - blessingsUsed * 0.16))
        : PVP_CONFIG.deathEquipDropChance;

    for (const slot of VALID_EQUIP_SLOTS) {
      const itemId = victim.char.equipment[slot];
      if (!itemId) continue;
      const def = ITEMS[itemId];
      if (def?.droppable === false) continue;
      if (Math.random() < equipDropChance) {
        const uid = equipUids[slot] || nextId('inst');
        const qty = slot === 'ammo' ? Math.max(1, victim.char.ammoCount || 1) : 1;
        delete victim.char.equipment[slot];
        delete equipUids[slot];
        if (slot === 'ammo') victim.char.ammoCount = 0;
        droppedBagItems.push({ uid, itemId, qty });
        droppedItems.push({ itemId, name: def?.name || itemId, qty });
      }
    }

    if (victim.char.backpack.length > 0) {
      const removedSlots = victim.char.backpack.splice(0, victim.char.backpack.length);
      for (const slot of removedSlots) {
        const def = ITEMS[slot.itemId];
        if (def?.droppable === false) {
          victim.char.backpack.push(slot);
          continue;
        }
        droppedBagItems.push({
          uid: slot.uid || nextId('inst'),
          itemId: slot.itemId,
          qty: slot.qty,
        });
        droppedItems.push({
          itemId: slot.itemId,
          name: def?.name || slot.itemId,
          qty: slot.qty,
        });
      }
    }

    // Carried gold drops into corpse bag; bankGold stays untouched
    droppedGold = Math.max(0, Math.floor(victim.char.gold || 0));
    victim.char.gold = 0;
  }

  const deathFloor = victim.floor;
  const bagCreated = droppedBagItems.length > 0 || droppedGold > 0;
  if (bagCreated) {
    const hasRare = droppedBagItems.some((it) => isHighRarity(ITEMS[it.itemId]?.rarity));
    const corpsePos = snapToWalkable(deathX, deathZ, deathFloor);
    const corpseBag: WorldLootBag = {
      id: nextId('loot'),
      x: Number(corpsePos.x.toFixed(2)),
      z: Number(corpsePos.z.toFixed(2)),
      floor: deathFloor,
      gold: droppedGold,
      items: droppedBagItems,
      monsterName: `${victim.char.name}'s Corpse`,
      ownerId: null, // Lootable by any adventurer
      createdAt: now,
      expiresAt: now + PVP_CONFIG.deathBagExpireMs,
      hasRare,
      isPlayerCorpse: true,
      persistenceState: 'persistent',
    };
    lootBags.set(corpseBag.id, corpseBag);
    broadcast({ type: 'loot_spawn', bag: corpseBag });
  }

  // Blessings protect once and are consumed on death
  if (blessingsUsed > 0) {
    victim.char.blessings = 0;
  }

  // Respawn inside active Premium City Temple, Temple of the Aurora (Ice Continent), Temple of the Sun (Egypt/North Desert), Cathedral of Aether, Port Solis Sanctuary, or Eldoria Temple
  const deathFiveCity = getFiveCityAtWorld(deathX, deathZ);
  const respawnAtFiveCity = Boolean(deathFiveCity && isPlayerIceContinentPremium(victim));
  const respawnAtFrozen =
    !respawnAtFiveCity &&
    (isInsideIceContinentWorld(deathX, deathZ) || isIceContinentZone(victim.char.zone)) &&
    isPlayerIceContinentPremium(victim);
  const respawnAtEgypt =
    !respawnAtFiveCity &&
    !respawnAtFrozen &&
    (deathZ <= -114 ||
      victim.char.zone === 'egypt' ||
      victim.char.zone === 'north_desert');
  const respawnAtAetherport =
    !respawnAtFiveCity &&
    !respawnAtFrozen &&
    !respawnAtEgypt &&
    (deathX >= 320 ||
      victim.char.zone === 'aetherport' ||
      victim.char.zone === 'darkwood_forest');
  const respawnAtSolis =
    !respawnAtFiveCity &&
    !respawnAtFrozen &&
    !respawnAtEgypt &&
    !respawnAtAetherport &&
    (deathX >= 134 ||
      victim.char.zone === 'port_solis' ||
      victim.char.zone === 'solis_shores' ||
      victim.char.zone === 'solis_cove' ||
      victim.char.zone === 'solis_abyss');
  const spawnAnchor = respawnAtFiveCity && deathFiveCity
    ? { x: deathFiveCity.templeX, z: deathFiveCity.templeZ }
    : respawnAtFrozen
      ? { x: FROZEN_HARBOR_TEMPLE.x, z: FROZEN_HARBOR_TEMPLE.z }
      : respawnAtEgypt
        ? { x: 81, z: -481 }
        : respawnAtAetherport
          ? { x: 383, z: -31 }
          : respawnAtSolis
            ? { x: 163, z: -21 }
            : { x: -15, z: -13 };
  const templeName = respawnAtFiveCity && deathFiveCity
    ? `${deathFiveCity.name} Sanctuary`
    : respawnAtFrozen
      ? 'Temple of the Aurora'
      : respawnAtEgypt
        ? 'Temple of the Sun'
        : respawnAtAetherport
          ? 'Cathedral of Aether'
          : respawnAtSolis
            ? 'Port Solis Sanctuary'
            : 'Eldoria Temple';
  const spawn = snapToWalkable(spawnAnchor.x, spawnAnchor.z, 0);
  victim.floor = 0;
  victim.char.floor = 0;
  victim.char.hp = Math.min(victim.char.maxHp, PVP_CONFIG.respawnHp);
  victim.char.mp = victim.char.maxMp;
  victim.x = spawn.x;
  victim.z = spawn.z;
  victim.moving = false;
  victim.targetId = null;
  victim.targetKind = null;
  victim.autoAttack = false;
  victim.clickPath = [];
  victim.chasePath = [];
  if (victim.skull === 'white') {
    victim.skull = 'none';
    victim.skullUntil = 0;
  }
  victim.char.skull = victim.skull;
  victim.char.skullUntil = victim.skullUntil;
  victim.combatLockUntil = 0;
  victim.lastDamageAttackerId = null;
  victim.lastDamageAt = 0;
  victim.attackedPlayers.clear();
  victim.respawnProtectedUntil = now + PVP_CONFIG.respawnProtectionMs;
  victim.conditions.clear();
  victim.hasteUntil = 0;
  victim.manaShieldUntil = 0;
  victim.ironStanceUntil = 0;
  victim.sacredWardUntil = 0;

  const summary: DeathSummary = {
    killerName,
    xpLost,
    skillLossPct: Math.round(skillLossRatio * 100),
    skillsDropped,
    droppedItems,
    droppedGold,
    amuletOfLossUsed,
    amuletOfSafeguardUsed,
    bagCreated,
    isPvpDeath,
    blessingsUsed,
    remainingBlessings: victim.char.blessings,
    respawnX: spawn.x,
    respawnZ: spawn.z,
  };
  if (victim.ws.readyState === WebSocket.OPEN) {
    sendJson(victim.ws, { type: 'player_death', summary });
    sendJson(victim.ws, {
      type: 'floor_changed',
      floor: 0,
      x: spawn.x,
      z: spawn.z,
      zone: getZoneAt(spawn.x, spawn.z, 0),
      label: templeName,
    });
    sendSystemMessage(
      victim,
      amuletOfSafeguardUsed
        ? `You died, but your Amulet of Safeguard shattered to protect your gear, backpack, and carried gold! Awakened at ${templeName} with ${victim.char.hp} HP.`
        : `You died (${droppedItems.length} dropped items${droppedGold > 0 ? `, ${droppedGold} gp` : ''}${
            amuletOfLossUsed ? ' — Amulet of Loss consumed!' : ''
          }) and awakened at ${templeName} with ${victim.char.hp} HP.`,
      'combat'
    );
  }
  if (isPvpDeath && resolvedKiller) {
    const kfEntry: KillFeedEntry = {
      id: nextId('kf'),
      attackerName: resolvedKiller.char.name,
      victimName: victim.char.name,
      zone: ZONES[getZoneAt(deathX, deathZ, deathFloor)]?.name || 'Eldoria',
      floor: deathFloor,
      justified: Boolean(victim.skull !== 'none' || victim.attackedPlayers.has(resolvedKiller.id)),
      timestamp: now,
    };
    recentKillFeed.push(kfEntry);
    if (recentKillFeed.length > MAX_KILL_FEED) {
      recentKillFeed.shift();
    }
    broadcast({ type: 'kill_feed', entry: kfEntry });
  }
  victim.char.posX = round2(victim.x);
  victim.char.posZ = round2(victim.z);
  victim.char.zone = getZoneAt(victim.x, victim.z, 0);
  victim.char.saveSeq = (victim.char.saveSeq || 0) + 1;
  savedSessions.set(victim.id, cloneCharacterData(victim.char));
  scheduleWorldPersist();
  schedulePortalPersist();
  victim.dirtySync = true;
}

function applyDamageToPlayer(
  victim: ServerPlayer,
  rawDmg: number,
  attackerName: string,
  element: CombatEffectEvent['element'],
  fromX: number,
  fromZ: number,
  meta?: {
    attackerTemplateId?: string;
    attackerPlayer?: ServerPlayer;
    weaponCategory?: CombatEffectEvent['weaponCategory'];
    isCrit?: boolean;
    spellId?: string;
    bypassArmor?: boolean;
  }
) {
  const now = Date.now();
  if (victim.char.hp <= 0) return;

  if (meta?.attackerPlayer) {
    const check = canAttackPlayer(meta.attackerPlayer, victim, now);
    if (!check.ok) {
      if (check.reason) sendSystemMessage(meta.attackerPlayer, check.reason, 'combat');
      return;
    }
    // Sanity check blocking impossible raw PvP damage values
    if (!isReasonablePvpDamage(rawDmg, meta.attackerPlayer.char.level)) {
      return;
    }
    registerPvpAggression(meta.attackerPlayer, victim, now);
  } else if (hasSafeZoneProtection(victim, now)) {
    return;
  }

  const pvpScaledRaw = meta?.attackerPlayer ? rawDmg * PVP_CONFIG.pvpDamageScale : rawDmg;
  const victimStats = computePlayerCombatStats(victim.char);
  const attackerHitChance = meta?.attackerTemplateId && MONSTER_TEMPLATES[meta.attackerTemplateId]
    ? getMonsterCombatProfile(meta.attackerTemplateId, MONSTER_TEMPLATES[meta.attackerTemplateId]).hitChance
    : meta?.attackerPlayer
    ? computePlayerCombatStats(meta.attackerPlayer.char).hitChance
    : undefined;
  const resolvedIncoming = resolveIncomingDamageOnPlayer({
    rawDamage: pvpScaledRaw,
    element,
    defender: victimStats,
    attackerHitChance: meta?.spellId ? undefined : attackerHitChance,
    isCrit: meta?.isCrit,
    bypassArmor: meta?.bypassArmor,
  });
  if (!meta?.bypassArmor) {
    advanceSkill(victim, 'shielding', 1);
  }
  if (resolvedIncoming.isMiss) {
    pendingEffects.push({
      id: nextId('fx'),
      kind: 'hit',
      floor: victim.floor,
      fromX,
      fromZ,
      toX: victim.x,
      toZ: victim.z,
      element,
      amount: 0,
      text: 'MISS',
      targetId: victim.id,
      combatSource: meta?.attackerPlayer ? 'player_hit' : 'monster_hit',
      attackerTemplateId: meta?.attackerTemplateId,
      weaponCategory: meta?.weaponCategory,
      isCrit: false,
      blocked: false,
      armorTier: getArmorAudioTier(victim),
      spellId: meta?.spellId,
      isKill: false,
    });
    return;
  }
  const dmg = resolvedIncoming.finalDamage;
  const blocked = resolvedIncoming.blocked || resolvedIncoming.parried;
  const incomingTag = resolvedIncoming.combatTag;

  let effectiveDmg = dmg;
  if (!meta?.bypassArmor && victim.ironStanceUntil > now) {
    effectiveDmg = Math.max(1, Math.round(dmg * 0.55));
  }
  if (victim.manaShieldUntil > now && victim.char.mp > 0) {
    const absorbed = Math.min(victim.char.mp, effectiveDmg);
    victim.char.mp -= absorbed;
    const rem = effectiveDmg - absorbed;
    if (rem > 0) victim.char.hp = Math.max(0, victim.char.hp - rem);
  } else {
    victim.char.hp = Math.max(0, victim.char.hp - effectiveDmg);
  }

  // Iron Bastion thorns reflection against nearby melee attackers on same floor
  if (!meta?.bypassArmor && victim.ironStanceUntil > now && meta?.attackerTemplateId) {
    let reflectTarget: ServerMonster | null = null;
    let bestD = 3.6;
    for (const mon of monsters.values()) {
      if (mon.state === 'dead' || mon.floor !== victim.floor || mon.templateId !== meta.attackerTemplateId) continue;
      const d = Math.hypot(mon.x - fromX, mon.z - fromZ);
      if (d < bestD) {
        bestD = d;
        reflectTarget = mon;
      }
    }
    if (reflectTarget) {
      const thornDmg = Math.max(3, Math.round(rawDmg * 0.25));
      applyDamageToMonster(reflectTarget, victim, thornDmg, 'holy', 'hit', { spellId: 'utamo_tempo' });
    }
  }

  // Taking combat damage cancels any active auto-walk path immediately
  if (!meta?.bypassArmor && victim.clickPath.length > 0) {
    victim.clickPath = [];
    victim.stopBeforeCombat = false;
    victim.moving = false;
    sendJson(victim.ws, { type: 'path_preview', path: [], stoppedReason: 'combat_hit' });
  }

  pendingEffects.push({
    id: nextId('fx'),
    kind: 'hit',
    floor: victim.floor,
    fromX,
    fromZ,
    toX: victim.x,
    toZ: victim.z,
    element,
    amount: effectiveDmg,
    targetId: victim.id,
    combatSource: meta?.attackerPlayer ? 'player_hit' : 'monster_hit',
    attackerTemplateId: meta?.attackerTemplateId,
    weaponCategory: meta?.weaponCategory,
    isCrit: resolvedIncoming.isCrit,
    blocked,
    text: incomingTag || undefined,
    armorTier: getArmorAudioTier(victim),
    spellId: meta?.spellId,
    isKill: victim.char.hp <= 0,
  });

  if (victim.char.hp <= 0) {
    handlePlayerDeath(victim, attackerName, meta?.attackerPlayer);
    return;
  }

  // Inflict monster status condition (poison, burning, slow) on hit
  if (meta?.attackerTemplateId) {
    const tpl = MONSTER_TEMPLATES[meta.attackerTemplateId];
    if (tpl?.inflictsCondition) {
      const chance = tpl.isBoss ? 0.5 : 0.3;
      if (Math.random() < chance) {
        const dur = tpl.inflictsCondition === 'slow' ? 6000 : tpl.inflictsCondition === 'burning' ? 8000 : 10000;
        const pow = tpl.inflictsCondition === 'slow' ? 1 : Math.max(4, Math.round(tpl.level * 0.7));
        applyCondition(victim, tpl.inflictsCondition, dur, pow);
      }
    }
  }
  victim.dirtySync = true;
}

function applyDamageToMonster(
  m: ServerMonster,
  attacker: ServerPlayer,
  dmg: number,
  element: CombatEffectEvent['element'],
  kind: CombatEffectEvent['kind'] = 'hit',
  meta?: {
    weaponCategory?: CombatEffectEvent['weaponCategory'];
    isCrit?: boolean;
    spellId?: string;
    hitChance?: number;
    critChance?: number;
    critMultiplier?: number;
    skipMissCheck?: boolean;
  }
) {
  if (m.state === 'dead' || m.floor !== attacker.floor) return;
  const tpl = MONSTER_TEMPLATES[m.templateId];
  const mProfile = tpl
    ? getMonsterCombatProfile(m.templateId, tpl)
    : {
        defense: 2,
        armor: 0,
        blockChance: 0.02,
        hitChance: 0.85,
        critChance: 0.05,
        resistances: { physical: 0, fire: 0, ice: 0, energy: 0, earth: 0, death: 0, holy: 0, heal: 0 },
      };
  const resolved = resolvePlayerAttackOnMonster({
    rawDamage: dmg,
    element,
    monster: mProfile,
    attackerHitChance: meta?.hitChance,
    attackerCritChance: meta?.isCrit ? 1 : (meta?.critChance ?? 0),
    critMultiplier: meta?.isCrit ? 1.0 : meta?.critMultiplier,
    skipMissCheck: meta?.skipMissCheck ?? Boolean(meta?.spellId),
  });
  if (!m.targetPlayerId) {
    m.targetPlayerId = attacker.id;
    m.state = 'chase';
  }
  if (resolved.isMiss) {
    pendingEffects.push({
      id: nextId('fx'),
      kind,
      floor: m.floor,
      fromX: attacker.x,
      fromZ: attacker.z,
      toX: m.x,
      toZ: m.z,
      element,
      amount: 0,
      text: 'MISS',
      targetId: m.id,
      combatSource: 'player_hit',
      weaponCategory: meta?.weaponCategory,
      attackerTemplateId: m.templateId,
      isCrit: false,
      blocked: false,
      spellId: meta?.spellId,
      isKill: false,
    });
    return;
  }
  const finalDmg = resolved.finalDamage;
  const finalIsCrit = Boolean(meta?.isCrit) || resolved.isCrit;
  m.hp = Math.max(0, m.hp - finalDmg);
  if (attacker.sacredWardUntil > Date.now() && attacker.char.hp < attacker.char.maxHp) {
    const steal = Math.max(2, Math.round(finalDmg * 0.08));
    attacker.char.hp = Math.min(attacker.char.maxHp, attacker.char.hp + steal);
    attacker.dirtySync = true;
  }
  const isKill = m.hp <= 0;
  pendingEffects.push({
    id: nextId('fx'),
    kind,
    floor: m.floor,
    fromX: attacker.x,
    fromZ: attacker.z,
    toX: m.x,
    toZ: m.z,
    element,
    amount: finalDmg,
    text: resolved.combatTag || undefined,
    targetId: m.id,
    combatSource: 'player_hit',
    weaponCategory: meta?.weaponCategory,
    attackerTemplateId: m.templateId,
    isCrit: finalIsCrit,
    blocked: resolved.blocked,
    spellId: meta?.spellId,
    isKill,
  });
  if (isKill) {
    handleMonsterDeath(m, attacker);
  }
}

function emitSpellWords(p: ServerPlayer, words: string) {
  const bubbleMsg: ChatMessage = {
    id: nextId('spellmsg'),
    channel: 'local',
    sender: p.char.name,
    senderId: p.id,
    isSpellWords: true,
    text: words,
    timestamp: Date.now(),
  };
  for (const other of players.values()) {
    if (other.id === p.id || (other.floor === p.floor && Math.hypot(other.x - p.x, other.z - p.z) <= 26)) {
      sendJson(other.ws, { type: 'chat', message: bubbleMsg });
    }
  }
}

function executeCastSpell(p: ServerPlayer, spellId: string) {
  if (p.char.hp <= 0) return;
  if (typeof spellId !== 'string') return;
  const spell = SPELLS[spellId];
  if (!spell) return;
  if (!spell.vocations.includes(p.char.vocation)) {
    sendSystemMessage(p, `Your vocation cannot cast "${spell.words}".`, 'combat');
    return;
  }
  if (p.char.level < spell.minLevel) {
    sendSystemMessage(p, `Requires Level ${spell.minLevel} to cast "${spell.words}".`, 'combat');
    return;
  }
  const now = Date.now();
  const readyAt = p.spellCooldowns[spellId] || 0;
  const groupReadyAt = p.groupCooldowns[spell.cooldownGroup] || 0;
  if (now < readyAt || now < groupReadyAt) {
    return;
  }
  if (p.char.mp < spell.manaCost) {
    sendSystemMessage(p, `Not enough mana for ${spell.words} (${spell.manaCost} MP).`, 'combat');
    return;
  }

  const magicLvl = (p.char.skills.magic?.level ?? 1) + getPlayerMagicBonus(p);
  const scale = computeSpellPowerScale({
    level: p.char.level,
    magicLevel: magicLvl,
    vocation: p.char.vocation,
    spellKind: spell.kind,
    element: spell.element,
  });
  const magicTries = Math.max(1, Math.round(spell.manaCost / 10));
  const groupCd = GROUP_COOLDOWN_MS[spell.cooldownGroup] ?? 1000;

    if (spell.kind === 'heal') {
    p.char.mp -= spell.manaCost;
    p.spellCooldowns[spellId] = now + spell.cooldownMs;
    p.groupCooldowns[spell.cooldownGroup] = now + groupCd;
    advanceSkill(p, 'magic', magicTries);
    const healAmt = Math.round(spell.basePower * scale * randRange(0.92, 1.12));
    p.char.hp = Math.min(p.char.maxHp, p.char.hp + healAmt);
    emitSpellWords(p, spell.words);
    if (spell.id === 'exura_gran_mas_res') {
      clearHarmfulConditions(p);
      applyCondition(p, 'regen', 6000, Math.max(10, Math.round(14 * scale)));
    }
    pendingEffects.push({
      id: nextId('fx'),
      kind: 'heal',
      floor: p.floor,
      fromX: p.x,
      fromZ: p.z,
      toX: p.x,
      toZ: p.z,
      element: 'heal',
      amount: healAmt,
      text: `+${healAmt}`,
      targetId: p.id,
      spellId: spell.id,
    });
    if (spell.id === 'exura_gran_mas_res') {
      pendingEffects.push({
        id: nextId('fx'),
        kind: 'aoe',
        floor: p.floor,
        fromX: p.x,
        fromZ: p.z,
        toX: p.x,
        toZ: p.z,
        element: 'heal',
        radius: spell.aoeRadius ?? 10,
        spellId: spell.id,
      });
    }
    // Grove Mend (exura_sio) & Sanctuary Bloom (exura_gran_mas_res) heal nearby party allies on same floor
    if ((spell.id === 'exura_sio' || spell.id === 'exura_gran_mas_res') && p.partyId) {
      const party = parties.get(p.partyId);
      if (party) {
        for (const mid of party.memberIds) {
          if (mid === p.id) continue;
          const ally = players.get(mid);
          if (ally && ally.floor === p.floor && Math.hypot(ally.x - p.x, ally.z - p.z) <= (spell.aoeRadius ?? 9)) {
            ally.char.hp = Math.min(ally.char.maxHp, ally.char.hp + healAmt);
            if (spell.id === 'exura_gran_mas_res') {
              clearHarmfulConditions(ally);
              applyCondition(ally, 'regen', 6000, Math.max(10, Math.round(14 * scale)));
            }
            ally.dirtySync = true;
            pendingEffects.push({
              id: nextId('fx'),
              kind: 'heal',
              floor: p.floor,
              fromX: p.x,
              fromZ: p.z,
              toX: ally.x,
              toZ: ally.z,
              element: 'heal',
              amount: healAmt,
              text: `+${healAmt}`,
              targetId: ally.id,
              spellId: spell.id,
            });
          }
        }
      }
    }
    p.dirtySync = true;
    return;
  }

  if (spell.kind === 'buff') {
    p.char.mp -= spell.manaCost;
    p.spellCooldowns[spellId] = now + spell.cooldownMs;
    p.groupCooldowns[spell.cooldownGroup] = now + groupCd;
    advanceSkill(p, 'magic', magicTries);
    emitSpellWords(p, spell.words);
    if (spell.id === 'utani_hur') {
      applyCondition(p, 'haste', 7000, 1);
      sendSystemMessage(p, 'Swiftness! Movement speed surged by 35%.', 'combat');
    } else if (spell.id === 'utamo_vita') {
      applyCondition(p, 'mana_shield', 10000, 1);
      sendSystemMessage(p, 'Arcane Barrier! Incoming hits absorbed by Mana for 10s.', 'combat');
    } else if (spell.id === 'utamo_tempo') {
      applyCondition(p, 'iron_stance', 8000, 1);
      sendSystemMessage(p, 'Iron Bastion! Incoming damage cut 45% and 25% reflected.', 'combat');
    } else if (spell.id === 'utamo_san') {
      const healAmt = Math.round(spell.basePower * scale);
      p.char.hp = Math.min(p.char.maxHp, p.char.hp + healAmt);
      applyCondition(p, 'sacred_ward', 7000, 1);
      sendSystemMessage(p, 'Sacred Sanctuary! +25% attack cadence & 8% holy lifesteal for 7s.', 'combat');
      pendingEffects.push({
        id: nextId('fx'),
        kind: 'heal',
        floor: p.floor,
        fromX: p.x,
        fromZ: p.z,
        toX: p.x,
        toZ: p.z,
        element: 'heal',
        amount: healAmt,
        text: `+${healAmt}`,
        targetId: p.id,
        spellId: spell.id,
      });
    }
    pendingEffects.push({
      id: nextId('fx'),
      kind: 'aoe',
      floor: p.floor,
      fromX: p.x,
      fromZ: p.z,
      toX: p.x,
      toZ: p.z,
      element: spell.element,
      radius: 2.6,
      text: spell.words,
      spellId: spell.id,
    });
    p.dirtySync = true;
    return;
  }

  // Offensive spells forbidden in City Safe Zones unless striking an attackable skulled/combat-locked player
  if (spell.kind === 'aoe') {
    let centerX = p.x;
    let centerZ = p.z;
    const isTargetedRangedAoe = spell.id === 'exevo_mas_flam' || spell.id === 'exevo_mas_frigo';
    if (
      spell.id === 'exevo_flam_hur' ||
      spell.id === 'exevo_mas_flam' ||
      spell.id === 'exevo_tera_hur' ||
      spell.id === 'exevo_frigo_hur' ||
      spell.id === 'exevo_mas_frigo' ||
      spell.id === 'exevo_gran_mas_flam' ||
      spell.id === 'exevo_gran_mas_tera' ||
      spell.id === 'exevo_mas_san'
    ) {
      if (p.targetId && p.targetKind === 'monster') {
        const tm = monsters.get(p.targetId);
        if (tm && tm.state !== 'dead' && tm.floor === p.floor) {
          const distToTarget = Math.hypot(tm.x - p.x, tm.z - p.z);
          const losToTarget = hasLineOfSight(p.x, p.z, tm.x, tm.z, p.floor);
          if (isTargetedRangedAoe && distToTarget > spell.range) {
            sendSystemMessage(p, `Target is out of range for ${spell.words}.`, 'combat');
            return;
          }
          if (isTargetedRangedAoe && !losToTarget) {
            sendSystemMessage(p, `No clear line of sight for ${spell.words}.`, 'combat');
            return;
          }
          if (distToTarget <= spell.range && losToTarget) {
            centerX = tm.x;
            centerZ = tm.z;
          }
        }
      } else if (p.targetId && p.targetKind === 'player') {
        const tp = players.get(p.targetId);
        if (tp && tp.id !== p.id && tp.floor === p.floor && tp.char.hp > 0) {
          const distToTarget = Math.hypot(tp.x - p.x, tp.z - p.z);
          const losToTarget = hasLineOfSight(p.x, p.z, tp.x, tp.z, p.floor);
          if (isTargetedRangedAoe && distToTarget > spell.range) {
            sendSystemMessage(p, `Target is out of range for ${spell.words}.`, 'combat');
            return;
          }
          if (isTargetedRangedAoe && !losToTarget) {
            sendSystemMessage(p, `No clear line of sight for ${spell.words}.`, 'combat');
            return;
          }
          if (distToTarget <= spell.range && losToTarget) {
            centerX = tp.x;
            centerZ = tp.z;
          }
        }
      }
    }
    const radius = spell.aoeRadius ?? 5;
    if (isInSafeZone(p.x, p.z, p.floor)) {
      const hasAttackablePvpTarget =
        spell.id !== 'exeta_res' &&
        Array.from(players.values()).some(
          (other) =>
            other.id !== p.id &&
            other.floor === p.floor &&
            Math.hypot(other.x - centerX, other.z - centerZ) <= radius + 0.85 &&
            canAttackPlayer(p, other, now).ok
        );
      if (!hasAttackablePvpTarget) {
        sendSystemMessage(p, 'Cannot cast offensive spells on peaceful adventurers inside Safe Zone.', 'combat');
        return;
      }
    }
    p.char.mp -= spell.manaCost;
    p.spellCooldowns[spellId] = now + spell.cooldownMs;
    p.groupCooldowns[spell.cooldownGroup] = now + groupCd;
    advanceSkill(p, 'magic', magicTries);
    emitSpellWords(p, spell.words);
    pendingEffects.push({
      id: nextId('fx'),
      kind: 'aoe',
      floor: p.floor,
      fromX: p.x,
      fromZ: p.z,
      toX: centerX,
      toZ: centerZ,
      element: spell.element,
      radius,
      text: spell.words,
      spellId: spell.id,
    });
    const weaponAtk = getPlayerWeaponStats(p).attack;
    const distLvl = p.char.skills.distance?.level ?? 10;
    const holyBonusTargets = [
      'skeleton_warrior',
      'mummy_guardian',
      'necropolis_lich',
      'shadow_demon',
      'vampire_spawn',
      'vampire_countess',
      'crypt_ghoul',
      'spectral_knight',
      'dread_executioner',
      'dread_lord_valthor',
    ];
    for (const m of monsters.values()) {
      if (m.state === 'dead' || m.floor !== p.floor || isInSafeZone(m.x, m.z, m.floor)) continue;
      if (Math.hypot(m.x - centerX, m.z - centerZ) <= radius + 0.85) {
        const weaponBoost =
          spell.element === 'physical' ? weaponAtk * (spell.id === 'exori_gran' ? 1.25 : 0.7) : 0;
        const distBoost = spell.id === 'exevo_mas_san' ? distLvl * 0.8 : 0;
        const undeadDemonBonus =
          spell.id === 'exevo_mas_san' && holyBonusTargets.includes(m.templateId) ? 1.25 : 1.0;
        const roll = spell.id === 'exori_gran' ? randRange(0.95, 1.32) : randRange(0.88, 1.18);
        const dmg = (spell.basePower + weaponBoost + distBoost) * scale * roll * undeadDemonBonus;
        applyDamageToMonster(m, p, dmg, spell.element, 'hit', {
          spellId: spell.id,
          isCrit: spell.id === 'exori_gran' ? roll >= 1.18 : roll >= 1.14,
        });
        if (m.hp > 0) {
          if (spell.id === 'exeta_res') {
            m.targetPlayerId = p.id;
            m.state = 'chase';
          } else if (spell.id === 'exevo_frigo_hur' || spell.id === 'exevo_mas_frigo') {
            m.slowUntil = Math.max(m.slowUntil || 0, now + (spell.id === 'exevo_mas_frigo' ? 4500 : 4000));
          } else if (spell.id === 'exevo_gran_mas_flam') {
            m.burnUntil = Math.max(m.burnUntil || 0, now + 4200);
            m.burnDmg = Math.max(10, Math.round(18 * scale));
            m.burnOwnerId = p.id;
          } else if (spell.id === 'exevo_gran_mas_tera') {
            m.rootUntil = Math.max(m.rootUntil || 0, now + 2500);
            m.poisonUntil = Math.max(m.poisonUntil || 0, now + 4200);
            m.poisonDmg = Math.max(10, Math.round(16 * scale));
            m.poisonOwnerId = p.id;
          }
        }
      }
    }
    // Open PvP: area spells hit nearby attackable players on same floor
    if (spell.id !== 'exeta_res') {
      for (const other of players.values()) {
        if (other.id === p.id || other.char.hp <= 0 || other.floor !== p.floor) continue;
        if (Math.hypot(other.x - centerX, other.z - centerZ) <= radius + 0.85) {
          if (!canAttackPlayer(p, other, now).ok) continue;
          const weaponBoost =
            spell.element === 'physical' ? weaponAtk * (spell.id === 'exori_gran' ? 1.25 : 0.7) : 0;
          const distBoost = spell.id === 'exevo_mas_san' ? distLvl * 0.8 : 0;
          const roll = spell.id === 'exori_gran' ? randRange(0.95, 1.32) : randRange(0.88, 1.18);
          const dmg = (spell.basePower + weaponBoost + distBoost) * scale * roll;
          applyDamageToPlayer(other, dmg, p.char.name, spell.element, p.x, p.z, {
            attackerPlayer: p,
            spellId: spell.id,
            isCrit: spell.id === 'exori_gran' ? roll >= 1.18 : roll >= 1.14,
          });
          if (other.char.hp > 0) {
            if (spell.id === 'exevo_frigo_hur' || spell.id === 'exevo_mas_frigo') {
              applyCondition(other, 'slow', spell.id === 'exevo_mas_frigo' ? 4500 : 4000, 1, p.id);
            } else if (spell.id === 'exevo_gran_mas_flam') {
              applyCondition(other, 'burning', 4200, Math.max(8, Math.round(12 * scale)), p.id);
            } else if (spell.id === 'exevo_gran_mas_tera') {
              applyCondition(other, 'poison', 4200, Math.max(8, Math.round(11 * scale)), p.id);
              applyCondition(other, 'slow', 2500, 1, p.id);
            }
          }
        }
      }
    }
    p.dirtySync = true;
    return;
  }

  // Single-target / Dash / Chain damage spell
  if (!p.targetId) {
    sendSystemMessage(p, `Select a target before casting ${spell.words}.`, 'combat');
    return;
  }
  if (p.targetKind === 'monster') {
    if (isInSafeZone(p.x, p.z, p.floor)) {
      sendSystemMessage(p, 'Cannot cast offensive spells inside a Protection Zone.', 'combat');
      return;
    }
    const m = monsters.get(p.targetId);
    if (!m || m.state === 'dead' || m.floor !== p.floor) {
      sendSystemMessage(p, `Select a valid living target before casting ${spell.words}.`, 'combat');
      return;
    }
    const dist = Math.hypot(m.x - p.x, m.z - p.z);
    if (dist > spell.range) {
      sendSystemMessage(p, `Target is out of range for ${spell.words}.`, 'combat');
      return;
    }
    if (!hasLineOfSight(p.x, p.z, m.x, m.z, p.floor)) {
      sendSystemMessage(
        p,
        spell.id === 'exori_hur'
          ? 'No clear path to lunge at your target.'
          : `No clear line of sight for ${spell.words}.`,
        'combat'
      );
      return;
    }
    p.char.mp -= spell.manaCost;
    p.spellCooldowns[spellId] = now + spell.cooldownMs;
    p.groupCooldowns[spell.cooldownGroup] = now + groupCd;
    advanceSkill(p, 'magic', magicTries);
    emitSpellWords(p, spell.words);

    if (spell.id === 'exori_hur') {
      const originX = p.x;
      const originZ = p.z;
      const dx = m.x - p.x;
      const dz = m.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > 1.7) {
        const stopDist = Math.max(0, d - 1.45);
        const steps = Math.max(1, Math.ceil(stopDist / 0.55));
        for (let i = 1; i <= steps; i++) {
          const frac = (stopDist * (i / steps)) / d;
          const nx = originX + dx * frac;
          const nz = originZ + dz * frac;
          if (!isInSafeZone(nx, nz, p.floor) && canStepTransition(p.x, p.z, nx, nz, p.floor)) {
            p.x = nx;
            p.z = nz;
          } else {
            break;
          }
        }
        p.clickPath = [];
        p.chasePath = [];
        p.char.posX = round2(p.x);
        p.char.posZ = round2(p.z);
        p.char.zone = getZoneAt(p.x, p.z, p.floor);
      }
      p.rotY = Math.atan2(m.x - p.x, m.z - p.z);
      advanceSkill(p, 'shielding', 2);
      const weaponAtk = getPlayerWeaponStats(p).attack;
      const roll = randRange(0.95, 1.24);
      const dmg = (spell.basePower + weaponAtk * 0.95) * scale * roll;
      pendingEffects.push({
        id: nextId('fx'),
        kind: 'aoe',
        floor: p.floor,
        fromX: originX,
        fromZ: originZ,
        toX: m.x,
        toZ: m.z,
        element: 'physical',
        radius: 2.5,
        spellId: spell.id,
      });
      applyDamageToMonster(m, p, dmg, 'physical', 'hit', {
        spellId: spell.id,
        isCrit: roll >= 1.15,
      });
      if (m.hp > 0) {
        m.slowUntil = Math.max(m.slowUntil || 0, now + 2500);
      }
      p.dirtySync = true;
      return;
    }

    const wStatsSpell = getPlayerWeaponStats(p);
    const meleeSkillLvl = p.char.skills[wStatsSpell.skillKey]?.level ?? 10;
    const distLvl = p.char.skills.distance?.level ?? 10;
    const roll = spell.id === 'exori_mort' ? randRange(0.96, 1.25) : randRange(0.92, 1.2);
    const lowHpExec = spell.id === 'exori_gran_con' && m.hp < m.maxHp * 0.4;
    const isCrit = lowHpExec || (spell.id === 'exori_mort' ? roll >= 1.14 : roll >= 1.13);
    const holySingleBonus =
      spell.id === 'exori_san' &&
      ['skeleton_warrior', 'mummy_guardian', 'necropolis_lich', 'shadow_demon', 'vampire_spawn', 'vampire_countess', 'crypt_ghoul', 'spectral_knight', 'dread_executioner', 'dread_lord_valthor'].includes(m.templateId)
        ? 1.2
        : 1.0;
    const baseDmg =
      spell.id === 'exori_ico'
        ? (spell.basePower + wStatsSpell.attack * 0.72 + meleeSkillLvl * 0.65) * scale * roll
        : spell.id === 'exori_con'
        ? (spell.basePower + distLvl * 0.55) * scale * roll
        : spell.id === 'exori_san'
        ? (spell.basePower + distLvl * 0.45) * scale * roll * holySingleBonus
        : spell.id === 'exori_gran_con'
        ? (spell.basePower + distLvl * 1.1) * scale * (lowHpExec ? 1.28 : roll)
        : spell.basePower * scale * roll;

    if (spell.id === 'exori_ico') {
      p.rotY = Math.atan2(m.x - p.x, m.z - p.z);
      advanceSkill(p, wStatsSpell.skillKey, 1);
    } else if (spell.id === 'exori_con' || spell.id === 'exori_san' || spell.id === 'exori_gran_con') {
      advanceSkill(p, 'distance', 1);
    }

    applyDamageToMonster(
      m,
      p,
      baseDmg,
      spell.element,
      spell.id === 'exori_ico' ? 'hit' : 'projectile',
      {
        spellId: spell.id,
        isCrit,
      }
    );

    if (spell.id === 'exori_flam' && m.hp > 0) {
      m.burnUntil = Math.max(m.burnUntil || 0, now + 4200);
      m.burnDmg = Math.max(8, Math.round(14 * scale));
      m.burnOwnerId = p.id;
    }

    if (spell.id === 'exevo_vis_lux' || spell.id === 'exori_gran_con') {
      const chainRadius = spell.aoeRadius ?? 5.0;
      const maxChain = spell.id === 'exevo_vis_lux' ? 3 : 4;
      const secondary = Array.from(monsters.values())
        .filter(
          (other) =>
            other.id !== m.id &&
            other.state !== 'dead' &&
            other.floor === p.floor &&
            Math.hypot(other.x - m.x, other.z - m.z) <= chainRadius
        )
        .sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z))
        .slice(0, maxChain);

      for (const sm of secondary) {
        const subMult = spell.id === 'exevo_vis_lux' ? 0.65 : 0.72;
        const subDmg = Math.max(1, Math.round(baseDmg * subMult));
        const srcX = spell.id === 'exevo_vis_lux' ? m.x : p.x;
        const srcZ = spell.id === 'exevo_vis_lux' ? m.z : p.z;
        const isKill = sm.hp - subDmg <= 0;
        sm.hp = Math.max(0, sm.hp - subDmg);
        if (!sm.targetPlayerId) {
          sm.targetPlayerId = p.id;
          sm.state = 'chase';
        }
        pendingEffects.push({
          id: nextId('fx'),
          kind: 'projectile',
          floor: p.floor,
          fromX: srcX,
          fromZ: srcZ,
          toX: sm.x,
          toZ: sm.z,
          element: spell.element,
          amount: subDmg,
          targetId: sm.id,
          combatSource: 'player_hit',
          attackerTemplateId: sm.templateId,
          spellId: spell.id,
          isKill,
        });
        if (isKill) {
          handleMonsterDeath(sm, p);
        }
      }
    }
    p.dirtySync = true;
  } else if (p.targetKind === 'player') {
    const victim = players.get(p.targetId);
    if (!victim) return;
    const pvpCheck = canAttackPlayer(p, victim, now);
    if (!pvpCheck.ok) {
      if (pvpCheck.reason) sendSystemMessage(p, pvpCheck.reason, 'combat');
      return;
    }
    const dist = Math.hypot(victim.x - p.x, victim.z - p.z);
    if (dist > spell.range) {
      sendSystemMessage(p, `Target is out of range for ${spell.words}.`, 'combat');
      return;
    }
    if (!hasLineOfSight(p.x, p.z, victim.x, victim.z, p.floor)) {
      sendSystemMessage(
        p,
        spell.id === 'exori_hur'
          ? 'No clear path to lunge at your target.'
          : `No clear line of sight for ${spell.words}.`,
        'combat'
      );
      return;
    }

    p.char.mp -= spell.manaCost;
    p.spellCooldowns[spellId] = now + spell.cooldownMs;
    p.groupCooldowns[spell.cooldownGroup] = now + groupCd;
    advanceSkill(p, 'magic', magicTries);
    emitSpellWords(p, spell.words);

    if (spell.id === 'exori_hur') {
      const originX = p.x;
      const originZ = p.z;
      const dx = victim.x - p.x;
      const dz = victim.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > 1.7) {
        const stopDist = Math.max(0, d - 1.45);
        const steps = Math.max(1, Math.ceil(stopDist / 0.55));
        for (let i = 1; i <= steps; i++) {
          const frac = (stopDist * (i / steps)) / d;
          const nx = originX + dx * frac;
          const nz = originZ + dz * frac;
          if (canStepActor(p.id, PLAYER_COLLISION_RADIUS, p.x, p.z, nx, nz, p.floor)) {
            p.x = nx;
            p.z = nz;
          } else {
            break;
          }
        }
        p.clickPath = [];
        p.chasePath = [];
        p.char.posX = round2(p.x);
        p.char.posZ = round2(p.z);
        p.char.zone = getZoneAt(p.x, p.z, p.floor);
      }
      p.rotY = Math.atan2(victim.x - p.x, victim.z - p.z);
      advanceSkill(p, 'shielding', 2);
      const weaponAtk = getPlayerWeaponStats(p).attack;
      const roll = randRange(0.95, 1.24);
      const dmg = (spell.basePower + weaponAtk * 0.95) * scale * roll;
      pendingEffects.push({
        id: nextId('fx'),
        kind: 'aoe',
        floor: p.floor,
        fromX: originX,
        fromZ: originZ,
        toX: victim.x,
        toZ: victim.z,
        element: 'physical',
        radius: 2.5,
        spellId: spell.id,
      });
      applyDamageToPlayer(victim, dmg, p.char.name, 'physical', originX, originZ, {
        attackerPlayer: p,
        spellId: spell.id,
        isCrit: roll >= 1.15,
      });
      if (victim.char.hp > 0) {
        applyCondition(victim, 'slow', 2500, 1, p.id);
      }
      p.dirtySync = true;
      return;
    }

    const wStatsSpell = getPlayerWeaponStats(p);
    const meleeSkillLvl = p.char.skills[wStatsSpell.skillKey]?.level ?? 10;
    const distLvl = p.char.skills.distance?.level ?? 10;
    const roll = spell.id === 'exori_mort' ? randRange(0.96, 1.25) : randRange(0.92, 1.2);
    const lowHpExec = spell.id === 'exori_gran_con' && victim.char.hp < victim.char.maxHp * 0.4;
    const isCrit = lowHpExec || (spell.id === 'exori_mort' ? roll >= 1.14 : roll >= 1.13);
    const baseDmg =
      spell.id === 'exori_ico'
        ? (spell.basePower + wStatsSpell.attack * 0.72 + meleeSkillLvl * 0.65) * scale * roll
        : spell.id === 'exori_con'
        ? (spell.basePower + distLvl * 0.55) * scale * roll
        : spell.id === 'exori_san'
        ? (spell.basePower + distLvl * 0.45) * scale * roll
        : spell.id === 'exori_gran_con'
        ? (spell.basePower + distLvl * 1.1) * scale * (lowHpExec ? 1.28 : roll)
        : spell.basePower * scale * roll;

    if (spell.id !== 'exori_ico') {
      pendingEffects.push({
        id: nextId('fx'),
        kind: 'projectile',
        floor: p.floor,
        fromX: p.x,
        fromZ: p.z,
        toX: victim.x,
        toZ: victim.z,
        element: spell.element,
        targetId: victim.id,
        spellId: spell.id,
      });
    } else {
      p.rotY = Math.atan2(victim.x - p.x, victim.z - p.z);
    }
    applyDamageToPlayer(victim, baseDmg, p.char.name, spell.element, p.x, p.z, {
      attackerPlayer: p,
      spellId: spell.id,
      isCrit,
    });

    if (spell.id === 'exori_flam' && victim.char.hp > 0) {
      applyCondition(victim, 'burning', 4200, Math.max(6, Math.round(10 * scale)), p.id);
    }

    if (spell.id === 'exevo_vis_lux' || spell.id === 'exori_gran_con') {
      const chainRadius = spell.aoeRadius ?? 5.0;
      const maxChain = spell.id === 'exevo_vis_lux' ? 3 : 4;
      const secondaryPlayers = Array.from(players.values())
        .filter(
          (other) =>
            other.id !== p.id &&
            other.id !== victim.id &&
            other.char.hp > 0 &&
            other.floor === p.floor &&
            Math.hypot(other.x - victim.x, other.z - victim.z) <= chainRadius &&
            canAttackPlayer(p, other, now).ok
        )
        .sort((a, b) => Math.hypot(a.x - victim.x, a.z - victim.z) - Math.hypot(b.x - victim.x, b.z - victim.z))
        .slice(0, maxChain);

      for (const sp2 of secondaryPlayers) {
        const subMult = spell.id === 'exevo_vis_lux' ? 0.65 : 0.72;
        const subDmg = Math.max(1, Math.round(baseDmg * subMult));
        const srcX = spell.id === 'exevo_vis_lux' ? victim.x : p.x;
        const srcZ = spell.id === 'exevo_vis_lux' ? victim.z : p.z;
        pendingEffects.push({
          id: nextId('fx'),
          kind: 'projectile',
          floor: p.floor,
          fromX: srcX,
          fromZ: srcZ,
          toX: sp2.x,
          toZ: sp2.z,
          element: spell.element,
          targetId: sp2.id,
          spellId: spell.id,
        });
        applyDamageToPlayer(sp2, subDmg, p.char.name, spell.element, srcX, srcZ, {
          attackerPlayer: p,
          spellId: spell.id,
        });
      }
    }
    p.dirtySync = true;
  }
}

function advanceAlongPath(
  actor: { id?: string; x: number; z: number; rotY: number },
  path: { x: number; z: number }[],
  maxDist: number,
  forbidSafeZone = false,
  floor: FloorId = 0,
  actorRadius = PLAYER_COLLISION_RADIUS
): boolean {
  let remaining = maxDist;
  let moved = false;
  const blockers = actor.id
    ? collectBlockingEntitiesNear(floor, actor.x, actor.z, 8.5, actor.id)
    : [];
  while (remaining > 0.01 && path.length > 0) {
    const wp = path[0];
    const dx = wp.x - actor.x;
    const dz = wp.z - actor.z;
    const d = Math.hypot(dx, dz);
    if (d <= 0.15) {
      path.shift();
      continue;
    }
    const step = Math.min(d, remaining);
    const nx = actor.x + (dx / d) * step;
    const nz = actor.z + (dz / d) * step;
    if (forbidSafeZone && isInSafeZone(nx, nz, floor)) {
      path.length = 0;
      break;
    }
    const resolved = actor.id
      ? resolveEntityStep(
          actor.x,
          actor.z,
          nx,
          nz,
          actorRadius,
          floor,
          (fx, fz, tx, tz) => canStepTransition(fx, fz, tx, tz, floor),
          blockers,
          actor.id
        )
      : canStepTransition(actor.x, actor.z, nx, nz, floor)
      ? { x: nx, z: nz, blocked: false, blockedByEntity: false }
      : { x: actor.x, z: actor.z, blocked: true, blockedByEntity: false };
    if (resolved.blocked) {
      path.length = 0;
      break;
    }
    const stepMoved = Math.hypot(resolved.x - actor.x, resolved.z - actor.z);
    if (stepMoved < 1e-4) {
      path.length = 0;
      break;
    }
    actor.x = resolved.x;
    actor.z = resolved.z;
    actor.rotY = Math.atan2(dx, dz);
    moved = true;
    remaining -= stepMoved;
    if (d <= step + 0.05) {
      path.shift();
    } else if (resolved.blockedByEntity) {
      // Clear stale path segment so callers can reroute around the blocking entity
      path.length = 0;
      break;
    }
  }
  return moved;
}

// 10Hz Authoritative Server Simulation Loop
function serverTick() {
  const now = Date.now();
  const dt = 0.1;

  // 1. Player regen, conditions/DoT ticks, click-to-move A*, auto-follow/kiting A*, and server-authoritative 2s combat turn
  for (const p of players.values()) {
    const voc = VOCATIONS[p.char.vocation];
    const hasHaste = p.hasteUntil > now || p.char.equipment.boots === 'boots_of_haste';
    const slowCond = p.conditions.get('slow');
    const isSlowed = Boolean(slowCond && slowCond.expiresAt > now);
    const baseMove = hasHaste ? 10.6 : 7.8;
    const playerSpeed = isSlowed ? baseMove * 0.7 : baseMove;

    if (now - p.lastRegenAt >= 1000) {
      p.lastRegenAt = now;
      const inSafe = isInSafeZone(p.x, p.z, p.floor);
      const ringBonus = p.char.equipment.ring === 'ring_of_healing';
      const tickRes = tickFeedAndRegen(p.char, voc, {
        inSafe,
        ringBonus,
        elapsedSec: 1,
      });
      if (p.char.feedSeconds !== tickRes.nextFeedSeconds) {
        p.char.feedSeconds = tickRes.nextFeedSeconds;
        if (tickRes.becameHungry || tickRes.nextFeedSeconds % 5 === 0) {
          p.dirtySync = true;
        }
      }
      if (tickRes.becameHungry) {
        sendSystemMessage(p, 'You are hungry. Regeneration stops until you eat.', 'system');
      }
      if (tickRes.hpDelta > 0) {
        p.char.hp = tickRes.nextHp;
        p.dirtySync = true;
      }
      if (tickRes.mpDelta > 0) {
        p.char.mp = tickRes.nextMp;
        p.dirtySync = true;
      }
      const soulIntervalMs = inSafe ? 12_000 : 30_000;
      const maxSoul = p.char.maxSoul || 100;
      const curSoul = typeof p.char.soul === 'number' ? p.char.soul : maxSoul;
      if (curSoul < maxSoul && now - p.lastSoulRegenAt >= soulIntervalMs) {
        p.lastSoulRegenAt = now;
        p.char.soul = Math.min(maxSoul, curSoul + 1);
        p.dirtySync = true;
      }
    }

    // Condition expiry and 2s Poison / Burning DoT ticks outside safe zone (or on skulled/combat-locked players)
    if (now - p.lastConditionTickAt >= 2000) {
      p.lastConditionTickAt = now;
      const isProtectedSafe = hasSafeZoneProtection(p, now);
      for (const [cid, st] of p.conditions) {
        if (now >= st.expiresAt) {
          p.conditions.delete(cid);
          p.dirtySync = true;
          continue;
        }
        if (!isProtectedSafe && (cid === 'poison' || cid === 'burning')) {
          const srcPl = st.sourcePlayerId ? players.get(st.sourcePlayerId) : undefined;
          applyDamageToPlayer(
            p,
            st.power,
            srcPl ? srcPl.char.name : cid === 'poison' ? 'Venom' : 'Flames',
            cid === 'poison' ? 'earth' : 'fire',
            p.x,
            p.z,
            { bypassArmor: true, attackerPlayer: srcPl }
          );
        } else if (cid === 'regen' && p.char.hp < p.char.maxHp) {
          p.char.hp = Math.min(p.char.maxHp, p.char.hp + st.power);
          pendingEffects.push({
            id: nextId('fx'),
            kind: 'heal',
            floor: p.floor,
            fromX: p.x,
            fromZ: p.z,
            toX: p.x,
            toZ: p.z,
            element: 'heal',
            amount: st.power,
            text: `+${st.power}`,
            targetId: p.id,
          });
          p.dirtySync = true;
        }
      }
    }

    if (refreshEffectiveSkull(p, now)) {
      p.dirtySync = true;
    }

    // Expire silent HTTP fallback sessions if no poll arrives for 18s
    if (p.transportMode === 'http' && p.disconnectedUntil === null && now - p.lastHttpPollAt >= 18_000) {
      handlePlayerDisconnect(p, p.ws);
      continue;
    }

    // Expire disconnected player bodies after 30s (or once combat-lock ends)
    if (p.disconnectedUntil !== null) {
      const expireAt = Math.max(p.disconnectedUntil, p.combatLockUntil);
      if (now >= expireAt) {
        p.char.posX = round2(p.x);
        p.char.posZ = round2(p.z);
        p.char.floor = p.floor;
        p.char.zone = getZoneAt(p.x, p.z, p.floor);
        p.char.saveSeq = (p.char.saveSeq || 0) + 1;
        savedSessions.set(p.id, cloneCharacterData(p.char));
        players.delete(p.id);
        if (p.partyId) {
          const party = parties.get(p.partyId);
          if (party) {
            party.memberIds.delete(p.id);
            if (party.memberIds.size === 0) parties.delete(p.partyId);
            else broadcastPartyState(p.partyId);
          }
        }
        broadcast({
          type: 'chat',
          message: {
            id: nextId('msg'),
            channel: 'system',
            sender: 'Realm',
            text: `${p.char.name} left the realm.`,
            timestamp: now,
          },
        });
        flushWorldStateSync(true);
        flushPortalStateSync(true);
        continue;
      }
    }

    let autoMoved = false;

    // A) Click-to-Move A* path execution (stops before combat if requested or engaged)
    if (p.clickPath.length > 0) {
      let stoppedForCombat = false;
      if (p.stopBeforeCombat) {
        if (p.autoAttack) {
          stoppedForCombat = true;
        } else if (!isInSafeZone(p.x, p.z, p.floor)) {
          for (const m of monsters.values()) {
            if (m.state === 'dead' || m.floor !== p.floor) continue;
            const d = Math.hypot(m.x - p.x, m.z - p.z);
            if ((m.targetPlayerId === p.id && d <= 9.0) || (d <= 7.5 && hasLineOfSight(p.x, p.z, m.x, m.z, p.floor))) {
              stoppedForCombat = true;
              break;
            }
          }
        }
      }

      if (stoppedForCombat) {
        p.clickPath = [];
        p.stopBeforeCombat = false;
        p.moving = false;
        sendJson(p.ws, { type: 'path_preview', path: [], stoppedReason: 'combat_proximity' });
        sendSystemMessage(p, 'Auto-walk stopped before combat — hostile creature nearby!', 'combat');
      } else {
        autoMoved = advanceAlongPath(p, p.clickPath, playerSpeed * dt, false, p.floor, PLAYER_COLLISION_RADIUS);
        p.moving = autoMoved && p.clickPath.length > 0;
        if (autoMoved) {
          p.char.floor = p.floor;
          p.char.zone = getZoneAt(p.x, p.z, p.floor);
          p.char.posX = round2(p.x);
          p.char.posZ = round2(p.z);
          tryTriggerStairs(p, now);
        }
        if (p.clickPath.length === 0) {
          p.stopBeforeCombat = false;
          p.moving = false;
          sendJson(p.ws, { type: 'path_preview', path: [] });
        }
      }
    }

    // B) Server-Authoritative Targeting, Knight Chase / Ranged Kiting & Auto-Attack Loop
    // Always validate locked targets even when autoAttack is false so cross-floor/far targets never linger
    if (p.targetId && !p.autoAttack) {
      let lockedInvalid = false;
      if (p.targetKind === 'monster') {
        const m = monsters.get(p.targetId);
        if (!m || m.state === 'dead' || m.floor !== p.floor || Math.hypot(m.x - p.x, m.z - p.z) > 42) {
          lockedInvalid = true;
        }
      } else if (p.targetKind === 'player') {
        const victim = players.get(p.targetId);
        if (
          !victim ||
          victim.id === p.id ||
          victim.char.hp <= 0 ||
          victim.floor !== p.floor ||
          Math.hypot(victim.x - p.x, victim.z - p.z) > 42
        ) {
          lockedInvalid = true;
        }
      }
      if (lockedInvalid) {
        p.targetId = null;
        p.targetKind = null;
        p.chasePath = [];
        p.dirtySync = true;
      }
    }
    if (p.autoAttack && p.targetId) {
      const wStats = getPlayerWeaponStats(p);
      let targetX = 0;
      let targetZ = 0;
      let targetMonster: ServerMonster | null = null;
      let targetPlayer: ServerPlayer | null = null;
      let validTarget = false;

      if (p.targetKind === 'monster') {
        const m = monsters.get(p.targetId);
        if (!m || m.state === 'dead' || m.floor !== p.floor || Math.hypot(m.x - p.x, m.z - p.z) > 42) {
          p.autoAttack = false;
          p.targetId = null;
          p.targetKind = null;
          p.chasePath = [];
          p.dirtySync = true;
        } else {
          targetMonster = m;
          targetX = m.x;
          targetZ = m.z;
          validTarget = true;
        }
      } else if (p.targetKind === 'player') {
        const victim = players.get(p.targetId);
        if (!victim || victim.id === p.id || victim.char.hp <= 0 || victim.floor !== p.floor) {
          p.autoAttack = false;
          p.targetId = null;
          p.targetKind = null;
          p.chasePath = [];
          p.dirtySync = true;
        } else {
          targetPlayer = victim;
          targetX = victim.x;
          targetZ = victim.z;
          validTarget = true;
        }
      }

      if (validTarget) {
        const dist = Math.hypot(targetX - p.x, targetZ - p.z);
        const los = hasLineOfSight(p.x, p.z, targetX, targetZ, p.floor);
        const isMelee = wStats.range <= 2.5; // Knight melee vs Mage/Druid (6.5-7m) vs Paladin (7.2-8.4m)

        // Follow/Chase & Kiting logic when Chase Opponent ('follow') is active and not overridden by ground click/manual walk
        if (
          p.chaseMode === 'follow' &&
          !p.followSuspended &&
          p.clickPath.length === 0 &&
          now >= p.manualMovePauseUntil
        ) {
          if (isMelee) {
            // KNIGHT CHASE RULE: Follow relentlessly around walls & corridors until in melee range
            if (dist > wStats.range - 0.1 || !los) {
              if (now - p.lastRepathAt >= 280 || p.chasePath.length === 0) {
                p.lastRepathAt = now;
                const blockers = collectBlockingEntitiesNear(p.floor, p.x, p.z, 24, p.id);
                const ignoreIds = p.targetId ? new Set<string>([p.id, p.targetId]) : new Set<string>([p.id]);
                const pred = createEntityObstaclePredicate(blockers, PLAYER_COLLISION_RADIUS, p.floor, {
                  ignoreIds,
                  allowStartX: p.x,
                  allowStartZ: p.z,
                });
                p.chasePath = findPathWorld(p.x, p.z, targetX, targetZ, 480, p.floor, pred);
              }
              autoMoved = advanceAlongPath(p, p.chasePath, playerSpeed * dt, false, p.floor, PLAYER_COLLISION_RADIUS);
              p.moving = autoMoved;
              if (autoMoved) {
                p.char.zone = getZoneAt(p.x, p.z, p.floor);
                p.char.posX = round2(p.x);
                p.char.posZ = round2(p.z);
              }
            } else {
              p.chasePath = [];
              p.moving = false;
              p.rotY = Math.atan2(targetX - p.x, targetZ - p.z);
            }
          } else {
            // PALADIN / SORCERER / DRUID RANGE & KITE RULE
            const kiteMinDist = wStats.range >= 7.2 ? 4.2 : 3.4;
            if (dist > wStats.range - 0.35 || !los) {
              if (now - p.lastRepathAt >= 320 || p.chasePath.length === 0) {
                p.lastRepathAt = now;
                const blockers = collectBlockingEntitiesNear(p.floor, p.x, p.z, 24, p.id);
                const ignoreIds = p.targetId ? new Set<string>([p.id, p.targetId]) : new Set<string>([p.id]);
                const pred = createEntityObstaclePredicate(blockers, PLAYER_COLLISION_RADIUS, p.floor, {
                  ignoreIds,
                  allowStartX: p.x,
                  allowStartZ: p.z,
                });
                p.chasePath = findPathWorld(p.x, p.z, targetX, targetZ, 480, p.floor, pred);
              }
              autoMoved = advanceAlongPath(p, p.chasePath, playerSpeed * dt, false, p.floor, PLAYER_COLLISION_RADIUS);
              p.moving = autoMoved;
              if (autoMoved) {
                p.char.zone = getZoneAt(p.x, p.z, p.floor);
                p.char.posX = round2(p.x);
                p.char.posZ = round2(p.z);
              }
            } else if (dist < kiteMinDist && dist > 0.05) {
              // Back up slightly to keep distance (kite) onto walkable, unoccupied tile
              p.chasePath = [];
              const awayAngle = Math.atan2(p.x - targetX, p.z - targetZ);
              const candidateOffsets = [0, 0.55, -0.55, 1.1, -1.1];
              const stepDist = playerSpeed * 0.82 * dt;
              for (const off of candidateOffsets) {
                const a = awayAngle + off;
                const nx = p.x + Math.sin(a) * stepDist;
                const nz = p.z + Math.cos(a) * stepDist;
                if (canStepActor(p.id, PLAYER_COLLISION_RADIUS, p.x, p.z, nx, nz, p.floor) && !isInSafeZone(nx, nz, p.floor)) {
                  p.x = nx;
                  p.z = nz;
                  p.rotY = Math.atan2(targetX - p.x, targetZ - p.z);
                  p.moving = true;
                  autoMoved = true;
                  p.char.zone = getZoneAt(p.x, p.z, p.floor);
                  p.char.posX = round2(p.x);
                  p.char.posZ = round2(p.z);
                  break;
                }
              }
            } else {
              // Ideal ranged distance: hold position and fire
              p.chasePath = [];
              p.moving = false;
              p.rotY = Math.atan2(targetX - p.x, targetZ - p.z);
            }
          }
        }

        // Recompute distance & LOS after any chase/kite movement this tick
        const postDist = Math.hypot(targetX - p.x, targetZ - p.z);
        const postLos = hasLineOfSight(p.x, p.z, targetX, targetZ, p.floor);
        const sacredMult = p.sacredWardUntil > now ? 1.25 : 1.0;
        const turnMs = Math.max(600, Math.round(voc.attackIntervalMs / (p.attackSpeedMult * sacredMult)));

        // Auto-Attack Loop (continues smoothly while moving, chasing, or kiting whenever in range & LOS)
        if (
          now - p.lastAttackAt >= turnMs &&
          postDist <= wStats.range + 0.35 &&
          postLos
        ) {
          const pCombat = computePlayerCombatStats(p.char);
          const rolledAtk = randRange(pCombat.attackMin, pCombat.attackMax);
          const isCrit = Math.random() < pCombat.critChance;
          const baseDmg = isCrit ? rolledAtk * pCombat.critMultiplier : rolledAtk;

          if (targetMonster && !isInSafeZone(p.x, p.z, p.floor)) {
            p.lastAttackAt = now;
            p.rotY = Math.atan2(targetMonster.x - p.x, targetMonster.z - p.z);
            if (wStats.ammoItemIdToConsume === '__equipped_ammo__') {
              const curAmmoId = p.char.equipment.ammo;
              const nextAmmoCount = Math.max(0, (p.char.ammoCount ?? 1) - 1);
              if (nextAmmoCount > 0) {
                p.char.ammoCount = nextAmmoCount;
              } else if (curAmmoId && consumeItemFromBackpack(p.char, curAmmoId, 1)) {
                p.char.ammoCount = 1;
              } else {
                delete p.char.equipment.ammo;
                p.char.ammoCount = 0;
                const equipUids = getOrInitEquipUids(p.id, p.char);
                delete equipUids.ammo;
              }
            } else if (wStats.ammoItemIdToConsume) {
              consumeItemFromBackpack(p.char, wStats.ammoItemIdToConsume, 1);
            }
            if (!p.char.equipment.weapon) {
              const meta = getOrInitCharacterMeta(p.id);
              const { next, leveledUp } = applySkillTries(meta.fist, 'sword', 1);
              updateCharacterFistSkill(p.id, next);
              if (leveledUp > 0) {
                pendingEffects.push({
                  id: nextId('fx'),
                  kind: 'skillup',
                  floor: p.floor,
                  fromX: p.x,
                  fromZ: p.z,
                  toX: p.x,
                  toZ: p.z,
                  element: 'holy',
                  text: `FIST ${next.level}!`,
                });
                sendSystemMessage(p, `You advanced to Fist Fighting level ${next.level}!`, 'combat');
              }
            } else {
              advanceSkill(p, wStats.skillKey, 1);
            }
            const fxKind = wStats.range > 3.5 ? 'projectile' : 'hit';
            applyDamageToMonster(targetMonster, p, baseDmg, wStats.element, fxKind, {
              weaponCategory: wStats.weaponCategory,
              isCrit,
              hitChance: pCombat.hitChance,
              critChance: 0,
              critMultiplier: 1.0,
              skipMissCheck: false,
            });
            p.dirtySync = true;
          } else if (targetPlayer) {
            const pvpCheck = canAttackPlayer(p, targetPlayer, now);
            if (!pvpCheck.ok) {
              p.autoAttack = false;
              p.chasePath = [];
              if (pvpCheck.reason) sendSystemMessage(p, pvpCheck.reason, 'combat');
              p.dirtySync = true;
            } else {
              p.lastAttackAt = now;
              p.rotY = Math.atan2(targetPlayer.x - p.x, targetPlayer.z - p.z);
              if (wStats.ammoItemIdToConsume === '__equipped_ammo__') {
                const curAmmoId = p.char.equipment.ammo;
                const nextAmmoCount = Math.max(0, (p.char.ammoCount ?? 1) - 1);
                if (nextAmmoCount > 0) {
                  p.char.ammoCount = nextAmmoCount;
                } else if (curAmmoId && consumeItemFromBackpack(p.char, curAmmoId, 1)) {
                  p.char.ammoCount = 1;
                } else {
                  delete p.char.equipment.ammo;
                  p.char.ammoCount = 0;
                  const equipUids = getOrInitEquipUids(p.id, p.char);
                  delete equipUids.ammo;
                }
              } else if (wStats.ammoItemIdToConsume) {
                consumeItemFromBackpack(p.char, wStats.ammoItemIdToConsume, 1);
              }
              if (!p.char.equipment.weapon) {
                const meta = getOrInitCharacterMeta(p.id);
                const { next, leveledUp } = applySkillTries(meta.fist, 'sword', 1);
                updateCharacterFistSkill(p.id, next);
                if (leveledUp > 0) {
                  pendingEffects.push({
                    id: nextId('fx'),
                    kind: 'skillup',
                    floor: p.floor,
                    fromX: p.x,
                    fromZ: p.z,
                    toX: p.x,
                    toZ: p.z,
                    element: 'holy',
                    text: `FIST ${next.level}!`,
                  });
                  sendSystemMessage(p, `You advanced to Fist Fighting level ${next.level}!`, 'combat');
                }
              } else {
                advanceSkill(p, wStats.skillKey, 1);
              }
              if (wStats.range > 3.5) {
                pendingEffects.push({
                  id: nextId('fx'),
                  kind: 'projectile',
                  floor: p.floor,
                  fromX: p.x,
                  fromZ: p.z,
                  toX: targetPlayer.x,
                  toZ: targetPlayer.z,
                  element: wStats.element,
                  targetId: targetPlayer.id,
                  weaponCategory: wStats.weaponCategory,
                });
              }
              applyDamageToPlayer(targetPlayer, baseDmg, p.char.name, wStats.element, p.x, p.z, {
                attackerPlayer: p,
                weaponCategory: wStats.weaponCategory,
                isCrit,
              });
              p.dirtySync = true;
            }
          }
        }
      }
    }

    // C) Server-Authoritative Passive Quest Steps (go_to_location, enter_zone, collect_item)
    checkPassiveQuestSteps(p);

    // D) Stage 4 Authoritative Underground Floor Traps (Spike Plates & Poison Dart Vents)
    if (p.floor < 0 && p.char.hp > 0) {
      const trap = findTrapAt(p.x, p.z, p.floor, 1.25);
      if (trap && now - (playerTrapCooldowns.get(p.id) ?? 0) >= 2500) {
        playerTrapCooldowns.set(p.id, now);
        const dmg = randInt(trap.damageMin, trap.damageMax);
        applyDamageToPlayer(
          p,
          dmg,
          trap.name,
          trap.kind === 'poison_dart' ? 'earth' : 'physical',
          trap.x,
          trap.z,
          { bypassArmor: true }
        );
        sendSystemMessage(p, `${trap.name} springs beneath your feet for ${dmg} damage!`, 'combat');
      }
    }

    if (p.dirtySync) {
      syncSelfCharacter(p);
    }
  }

  // 2. Monster AI & Respawn Loop (indexed by active player floors to skip empty subterranean/idle scans)
  const worldDayNightSec = clampDayNightCycleSeconds(getWorldConfig().dayNightCycleSeconds);
  const surfaceDn = computeDayNightState(
    computeServerCycleElapsedSec(now, worldDayNightSec),
    { cycleSeconds: worldDayNightSec, isSurface: true }
  );
  const isNightSurface = surfaceDn.phase === 'night';
  const nocturnalSpawnsActive = surfaceDn.phase === 'night' || surfaceDn.phase === 'dusk';

  const simPlayersByFloor = new Map<FloorId, ServerPlayer[]>();
  for (const pl of players.values()) {
    let list = simPlayersByFloor.get(pl.floor);
    if (!list) {
      list = [];
      simPlayersByFloor.set(pl.floor, list);
    }
    list.push(pl);
  }
  const emptySimPlayers: ServerPlayer[] = [];

  for (const m of monsters.values()) {
    const tpl = MONSTER_TEMPLATES[m.templateId];
    const floorPlayers = simPlayersByFloor.get(m.floor) ?? emptySimPlayers;
    if (m.nocturnalOnly && !nocturnalSpawnsActive) {
      // Nocturnal ambushers retreat quietly at dawn/day if not actively engaged
      if (m.state !== 'dead' && !m.targetPlayerId) {
        m.state = 'dead';
        m.hp = 0;
        m.chasePath = [];
        m.respawnAt = now + 5000;
      }
      if (m.state === 'dead') {
        m.respawnAt = now + 5000;
        continue;
      }
    }
    if (m.state === 'dead') {
      if (now >= m.respawnAt) {
        const mRadius = getMonsterRadiusByTemplateId(m.templateId);
        // Prevent duplicate/stacked spawns directly on top of ANY living player or monster
        const nearbyBlockers = collectBlockingEntitiesNear(m.floor, m.spawnX, m.spawnZ, 7.0, m.id);
        const anchorClear = isSpotFreeOfEntities(m.spawnX, m.spawnZ, mRadius, m.floor, nearbyBlockers, m.id, 0.15);
        if (!anchorClear) {
          m.respawnAt = now + 2000;
          continue;
        }
        // Tibia-style desert/cave player proximity spawn guard
        if (tpl && (tpl.zone === 'north_desert' || tpl.zone === 'egypt') && floorPlayers.length > 0) {
          let blockedByPlayer = false;
          for (let pi = 0; pi < floorPlayers.length; pi++) {
            const pl = floorPlayers[pi];
            if (pl.char.hp > 0 && Math.hypot(pl.x - m.spawnX, pl.z - m.spawnZ) < 5.5) {
              blockedByPlayer = true;
              break;
            }
          }
          if (blockedByPlayer) {
            m.respawnAt = now + 2000;
            continue;
          }
        }
        m.hp = m.maxHp;
        m.x = m.spawnX;
        m.z = m.spawnZ;
        m.state = 'idle';
        m.targetPlayerId = null;
        m.chasePath = [];
        m.burnUntil = 0;
        m.poisonUntil = 0;
        m.slowUntil = 0;
        m.rootUntil = 0;
      }
      continue;
    }

    // Apply monster Burn / Poison DoT every 1000ms
    const hasActiveDot = (m.burnUntil && now < m.burnUntil) || (m.poisonUntil && now < m.poisonUntil);
    if (hasActiveDot) {
      if (!m.lastDotTickAt || now - m.lastDotTickAt >= 1000) {
        m.lastDotTickAt = now;
        if (m.burnUntil && now < m.burnUntil && m.burnDmg) {
          const owner = m.burnOwnerId ? players.get(m.burnOwnerId) : undefined;
          if (owner) {
            applyDamageToMonster(m, owner, m.burnDmg, 'fire', 'hit', { spellId: 'exori_flam' });
          } else {
            m.hp = Math.max(1, m.hp - m.burnDmg);
          }
          if (m.hp <= 0) continue;
        }
        if (m.poisonUntil && now < m.poisonUntil && m.poisonDmg) {
          const owner = m.poisonOwnerId ? players.get(m.poisonOwnerId) : undefined;
          if (owner) {
            applyDamageToMonster(m, owner, m.poisonDmg, 'earth', 'hit', { spellId: 'exevo_gran_mas_tera' });
          } else {
            m.hp = Math.max(1, m.hp - m.poisonDmg);
          }
          if (m.hp <= 0) continue;
        }
      }
    }

    // Validate current target (strict floor isolation)
    let target: ServerPlayer | undefined = m.targetPlayerId ? players.get(m.targetPlayerId) : undefined;
    if (target) {
      const distFromSpawn = Math.hypot(m.x - m.spawnX, m.z - m.spawnZ);
      const distToTarget = Math.hypot(target.x - m.x, target.z - m.z);
      if (
        target.floor !== m.floor ||
        isInSafeZone(target.x, target.z, target.floor) ||
        distFromSpawn > tpl.leashRadius ||
        distToTarget > tpl.leashRadius + 6
      ) {
        target = undefined;
        m.targetPlayerId = null;
        m.chasePath = [];
        m.state = 'idle';
      }
    }

    // Fast-path: skip idle wander / pathfinding on empty floors when monster is already near spawn
    if (!target && floorPlayers.length === 0) {
      const dxSpawn = m.x - m.spawnX;
      const dzSpawn = m.z - m.spawnZ;
      if (dxSpawn * dxSpawn + dzSpawn * dzSpawn <= 36) {
        continue;
      }
    }

    // Acquire nearby aggro target on same floor (outside Safe Zone, without spawn protection, & with LOS)
    if (!target && floorPlayers.length > 0) {
      // Subtle nocturnal prowl: outdoor surface monsters sense prey slightly further at night
      let bestDist =
        m.floor === 0 && (isNightSurface || m.nocturnalOnly)
          ? tpl.aggroRadius * 1.12
          : tpl.aggroRadius;
      for (let pi = 0; pi < floorPlayers.length; pi++) {
        const pl = floorPlayers[pi];
        if (isInSafeZone(pl.x, pl.z, pl.floor) || pl.respawnProtectedUntil > now) continue;
        const d = Math.hypot(pl.x - m.x, pl.z - m.z);
        if (d < bestDist && hasLineOfSight(m.x, m.z, pl.x, pl.z, m.floor)) {
          bestDist = d;
          target = pl;
        }
      }
      if (target) {
        m.targetPlayerId = target.id;
        m.state = 'chase';
        // Tibia Spirit pack-chasing: alert nearby idle packmates on the same floor
        if (tpl.packAggroRadius && tpl.packAggroRadius > 0) {
          const sameFloorMobs = monstersByFloor.get(m.floor);
          if (sameFloorMobs) {
            for (let mi = 0; mi < sameFloorMobs.length; mi++) {
              const mate = sameFloorMobs[mi];
              if (mate.id === m.id || mate.state === 'dead' || mate.targetPlayerId) continue;
              const md = Math.hypot(mate.x - m.x, mate.z - m.z);
              if (md <= tpl.packAggroRadius && hasLineOfSight(mate.x, mate.z, target.x, target.z, m.floor)) {
                mate.targetPlayerId = target.id;
                mate.state = 'chase';
              }
            }
          }
        }
      }
    }

    if (target) {
      const dx = target.x - m.x;
      const dz = target.z - m.z;
      const dist = Math.hypot(dx, dz);
      const los = hasLineOfSight(m.x, m.z, target.x, target.z, m.floor);
      m.rotY = Math.atan2(dx, dz);

      const isRooted = Boolean(m.rootUntil && now < m.rootUntil);
      const isSlowed = Boolean(m.slowUntil && now < m.slowUntil);
      const effectiveSpeed = isRooted ? 0 : isSlowed ? tpl.moveSpeed * 0.55 : tpl.moveSpeed;

      if (dist > tpl.attackRange || !los) {
        m.state = 'chase';
        if (!isRooted) {
          const mRadius = getMonsterRadiusByTemplateId(m.templateId);
          if (now - m.lastRepathAt >= 450 || m.chasePath.length === 0) {
            m.lastRepathAt = now;
            const blockers = collectBlockingEntitiesNear(m.floor, m.x, m.z, 20, m.id);
            const pred = createEntityObstaclePredicate(blockers, mRadius, m.floor, {
              ignoreIds: new Set<string>([m.id, target.id]),
              allowStartX: m.x,
              allowStartZ: m.z,
            });
            m.chasePath = findPathWorld(m.x, m.z, target.x, target.z, 260, m.floor, pred);
          }
          advanceAlongPath(m, m.chasePath, effectiveSpeed * dt, true, m.floor, mRadius);
        } else {
          m.chasePath = [];
        }
      } else {
        m.state = 'attack';
        m.chasePath = [];
        if (now - m.lastAttackAt >= tpl.attackIntervalMs) {
          m.lastAttackAt = now;
          const mTierPow = computeTieredMonsterPower(tpl);
          const mProf = getMonsterCombatProfile(m.templateId, tpl);
          const rawMonDmg = randRange(tpl.attackMin, tpl.attackMax) * mTierPow.dmgMult;
          const monIsCrit = Math.random() < mProf.critChance;
          const dmg = monIsCrit ? rawMonDmg * 1.28 : rawMonDmg;
          const elem =
            m.templateId === 'dragon_hatchling' ||
            m.templateId === 'shadow_demon' ||
            m.templateId === 'elder_wyrm' ||
            m.templateId === 'fire_imp' ||
            m.templateId === 'magma_golem' ||
            m.templateId === 'abyssal_fiend' ||
            m.templateId === 'pyre_lord_ignaroth' ||
            m.templateId === 'minotaur_mage' ||
            m.templateId === 'orc_shaman'
              ? 'fire'
              : m.templateId === 'arcane_sentinel'
              ? 'energy'
              : m.templateId === 'frost_wolf' ||
                m.templateId === 'ice_golem' ||
                m.templateId === 'frost_drake' ||
                m.templateId === 'frostpeak_king' ||
                m.templateId === 'siren_tidecaller' ||
                m.templateId === 'brine_golem' ||
                m.templateId === 'abyssal_mermidon' ||
                m.templateId === 'reef_hydra' ||
                m.templateId === 'charybdis_kraken'
              ? 'ice'
              : m.templateId === 'swamp_slime' ||
                m.templateId === 'marsh_stalker' ||
                m.templateId === 'venom_hydra' ||
                m.templateId === 'broodmother_vileweb' ||
                m.templateId === 'rotworm' ||
                m.templateId === 'giant_spider' ||
                m.templateId === 'crypt_ghoul' ||
                m.templateId === 'goblin_shaman' ||
                m.templateId === 'reef_stalker'
              ? 'earth'
              : m.templateId === 'mummy_guardian' ||
                m.templateId === 'necropolis_lich' ||
                m.templateId === 'spectral_knight' ||
                m.templateId === 'dread_executioner' ||
                m.templateId === 'dread_lord_valthor' ||
                m.templateId === 'vampire_spawn' ||
                m.templateId === 'vampire_countess' ||
                m.templateId === 'spellweaver_lich'
              ? 'death'
              : 'physical';
          applyDamageToPlayer(target, dmg, tpl.name, elem, m.x, m.z, {
            attackerTemplateId: m.templateId,
            isCrit: monIsCrit,
          });

          // Boss cleave / burst to other nearby players on same floor
          if (tpl.isBoss && Math.random() < 0.32) {
            for (const other of players.values()) {
              if (
                other.id === target.id ||
                other.floor !== m.floor ||
                other.char.hp <= 0 ||
                isInSafeZone(other.x, other.z, other.floor)
              ) {
                continue;
              }
              const d = Math.hypot(other.x - m.x, other.z - m.z);
              if (d <= tpl.attackRange * 1.3) {
                applyDamageToPlayer(other, Math.round(dmg * 0.65), tpl.name, elem, m.x, m.z, {
                  attackerTemplateId: m.templateId,
                  isCrit: false,
                });
              }
            }
          }
        }
      }
    } else {
      // Idle patrol near spawn anchor (walkable tiles on same floor only)
      const distHome = Math.hypot(m.x - m.spawnX, m.z - m.spawnZ);
      if (distHome > 6) {
        const mRadius = getMonsterRadiusByTemplateId(m.templateId);
        if (now - m.lastRepathAt >= 600 || m.chasePath.length === 0) {
          m.lastRepathAt = now;
          const blockers = collectBlockingEntitiesNear(m.floor, m.x, m.z, 18, m.id);
          const pred = createEntityObstaclePredicate(blockers, mRadius, m.floor, {
            ignoreId: m.id,
            allowStartX: m.x,
            allowStartZ: m.z,
          });
          m.chasePath = findPathWorld(m.x, m.z, m.spawnX, m.spawnZ, 200, m.floor, pred);
        }
        advanceAlongPath(m, m.chasePath, tpl.moveSpeed * 0.65 * dt, true, m.floor, mRadius);
      } else {
        const mRadius = getMonsterRadiusByTemplateId(m.templateId);
        if (now >= m.nextWanderAt) {
          m.nextWanderAt = now + randInt(2500, 6000);
          const angle = Math.random() * Math.PI * 2;
          const r = randRange(1.5, 4.5);
          const cx = m.spawnX + Math.cos(angle) * r;
          const cz = m.spawnZ + Math.sin(angle) * r;
          if (!isInSafeZone(cx, cz, m.floor) && canStepActor(m.id, mRadius, m.x, m.z, cx, cz, m.floor)) {
            m.wanderTargetX = cx;
            m.wanderTargetZ = cz;
          }
        }
        const wdx = m.wanderTargetX - m.x;
        const wdz = m.wanderTargetZ - m.z;
        const wd = Math.hypot(wdx, wdz);
        if (wd > 0.35) {
          const step = Math.min(wd, tpl.moveSpeed * 0.45 * dt);
          const nx = m.x + (wdx / wd) * step;
          const nz = m.z + (wdz / wd) * step;
          if (!isInSafeZone(nx, nz, m.floor) && canStepActor(m.id, mRadius, m.x, m.z, nx, nz, m.floor)) {
            m.x = nx;
            m.z = nz;
            m.rotY = Math.atan2(wdx, wdz);
          } else {
            m.wanderTargetX = m.x;
            m.wanderTargetZ = m.z;
          }
        }
      }
    }
  }

  // 3. Expire old loot bags
  let expiredAnyBag = false;
  for (const [bid, bag] of lootBags) {
    if (bag.isDecorated) continue;
    if (now >= bag.expiresAt) {
      lootBags.delete(bid);
      broadcast({ type: 'loot_remove', bagId: bid });
      expiredAnyBag = true;
    }
  }
  if (expiredAnyBag) scheduleWorldPersist();

  // 4. Send per-player Area-of-Interest (AOI) delta snapshots indexed by active floor (0 work on empty floors & idle ticks)
  if (players.size > 0) {
    const effects = pendingEffects.splice(0, pendingEffects.length);
    const activeFloors = new Set<FloorId>();
    const playersByFloor = new Map<FloorId, NetworkPlayer[]>();
    const allNetPlayers: NetworkPlayer[] = [];
    for (const pl of players.values()) {
      const np = toNetworkPlayer(pl);
      allNetPlayers.push(np);
      activeFloors.add(pl.floor);
      let list = playersByFloor.get(pl.floor);
      if (!list) {
        list = [];
        playersByFloor.set(pl.floor, list);
      }
      list.push(np);
    }

    const monstersByFloor = new Map<FloorId, NetworkMonster[]>();
    for (const m of monsters.values()) {
      if (!activeFloors.has(m.floor)) continue;
      let list = monstersByFloor.get(m.floor);
      if (!list) {
        list = [];
        monstersByFloor.set(m.floor, list);
      }
      list.push(toNetworkMonster(m));
    }

    const bagsByFloor = new Map<FloorId, WorldLootBag[]>();
    if (lootBags.size > 0) {
      for (const b of lootBags.values()) {
        const bf = (b.floor ?? 0) as FloorId;
        if (!activeFloors.has(bf)) continue;
        let list = bagsByFloor.get(bf);
        if (!list) {
          list = [];
          bagsByFloor.set(bf, list);
        }
        list.push(b);
      }
    }

    const emptyPlayers: NetworkPlayer[] = [];
    const emptyMonsters: NetworkMonster[] = [];
    const emptyBags: WorldLootBag[] = [];

    for (const pl of players.values()) {
      if (pl.ws.readyState !== WebSocket.OPEN) continue;
      if (!isVirtualHttpSocket(pl.ws) && pl.ws.bufferedAmount > 128 * 1024) continue;
      let alwaysIds: Set<string> | null = null;
      if (pl.targetId || pl.partyId) {
        alwaysIds = new Set<string>();
        if (pl.targetId) alwaysIds.add(pl.targetId);
        if (pl.partyId) {
          const pty = parties.get(pl.partyId);
          if (pty) {
            for (const mid of pty.memberIds) alwaysIds.add(mid);
          }
        }
      }
      // Include cross-floor party members only if player has a party; otherwise scan only same floor
      const playerCandidates = pl.partyId ? allNetPlayers : (playersByFloor.get(pl.floor) ?? emptyPlayers);
      const monsterCandidates = monstersByFloor.get(pl.floor) ?? emptyMonsters;
      const bagCandidates = bagsByFloor.get(pl.floor) ?? emptyBags;
      const delta = computeWorldDeltaPacket({
        tracker: pl.aoiTracker,
        selfId: pl.id,
        selfX: pl.x,
        selfZ: pl.z,
        selfFloor: pl.floor,
        allPlayers: playerCandidates,
        allMonsters: monsterCandidates,
        effects,
        lootBags: bagCandidates,
        serverTime: now,
        alwaysIncludeIds: alwaysIds,
      });
      if (delta) {
        sendJson(pl.ws, delta);
      }
    }
  } else {
    pendingEffects.length = 0;
  }
}

function sanitizeSlotsStrict(raw: unknown, maxSlots: number): BackpackSlot[] {
  if (!Array.isArray(raw)) return [];
  const out: BackpackSlot[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (out.length >= maxSlots) break;
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const itemId = String(item.itemId || '').trim();
    if (!itemId) continue;
    const def = ITEMS[itemId];
    if (!def && itemId !== 'sd_rune' && itemId !== 'gfb_rune') continue;
    const maxStack = def ? getItemMaxStack(def) : 100;
    const qtyNum = Number(item.qty);
    const qty = Number.isFinite(qtyNum) ? Math.max(1, Math.min(maxStack, Math.floor(qtyNum))) : 1;
    const rawUid = String(item.uid || '').trim().slice(0, 64);
    const uid = rawUid && !seen.has(rawUid) ? rawUid : nextId('inst');
    seen.add(uid);
    out.push({ uid, itemId, qty });
  }
  return out;
}

function sanitizeCharacterInput(requestedId: string, incomingChar: Partial<CharacterData>): CharacterData {
  const voc: VocationId =
    incomingChar && incomingChar.vocation && VOCATIONS[incomingChar.vocation]
      ? incomingChar.vocation
      : 'knight';
  const starter = createStarterCharacter(requestedId, incomingChar?.name || 'Adventurer', voc);

  const sanitizedEquipment: CharacterData['equipment'] = {};
  const rawEq = (incomingChar.equipment || starter.equipment) as Record<string, unknown>;
  for (const slot of VALID_EQUIP_SLOTS) {
    const val = rawEq?.[slot];
    if (typeof val !== 'string') continue;
    const def = ITEMS[val];
    if (!def) continue;
    if (def.slot === slot) {
      sanitizedEquipment[slot] = val;
    } else if (
      slot === 'shield' &&
      (def.subType === 'arrow' || def.subType === 'bolt') &&
      !sanitizedEquipment.ammo
    ) {
      sanitizedEquipment.ammo = val;
    }
  }
  // Preserve default starter backpack for legacy saves created before backpacks existed
  if (!sanitizedEquipment.backpack && (!incomingChar.equipment || !('backpack' in incomingChar.equipment))) {
    sanitizedEquipment.backpack = 'leather_backpack';
  }

  const maxSlots = getMaxBackpackSlots({ equipment: sanitizedEquipment });
  const level =
    typeof incomingChar.level === 'number' && Number.isFinite(incomingChar.level)
      ? Math.max(1, Math.min(500, Math.floor(incomingChar.level)))
      : starter.level;
  const xp =
    typeof incomingChar.xp === 'number' && Number.isFinite(incomingChar.xp)
      ? Math.max(0, Math.min(999999999, Math.floor(incomingChar.xp)))
      : starter.xp;
  const vocCfg = VOCATIONS[voc];
  const expectedMaxHp = vocCfg.baseHp + (level - 1) * vocCfg.hpPerLevel;
  const expectedMaxMp = vocCfg.baseMp + (level - 1) * vocCfg.mpPerLevel;
  const maxSoul =
    typeof incomingChar.maxSoul === 'number' && Number.isFinite(incomingChar.maxSoul) && incomingChar.maxSoul > 0
      ? Math.max(100, Math.min(200, Math.floor(incomingChar.maxSoul)))
      : 100;
  const soul =
    typeof incomingChar.soul === 'number' && Number.isFinite(incomingChar.soul) && incomingChar.soul >= 0
      ? Math.min(maxSoul, Math.floor(incomingChar.soul))
      : maxSoul;
  const ammoCount = sanitizedEquipment.ammo
    ? typeof incomingChar.ammoCount === 'number' && Number.isFinite(incomingChar.ammoCount) && incomingChar.ammoCount > 0
      ? Math.min(100, Math.floor(incomingChar.ammoCount))
      : 1
    : 0;

  const incomingGold =
    typeof incomingChar.gold === 'number' && Number.isFinite(incomingChar.gold)
      ? Math.max(0, Math.min(999999999, Math.floor(incomingChar.gold)))
      : starter.gold;
  const rawBackpack = Array.isArray(incomingChar.backpack) ? [...incomingChar.backpack] : [];
  const rawDepot = Array.isArray(incomingChar.depot) ? [...incomingChar.depot] : [];

  return {
    ...starter,
    ...incomingChar,
    id: requestedId,
    ownerUid: incomingChar.ownerUid || requestedId,
    name: String(incomingChar.name || starter.name).replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 24) || 'Adventurer',
    vocation: voc,
    level,
    xp,
    maxHp: expectedMaxHp,
    maxMp: expectedMaxMp,
    hp:
      typeof incomingChar.hp === 'number' && Number.isFinite(incomingChar.hp)
        ? Math.max(1, Math.min(expectedMaxHp, Math.floor(incomingChar.hp)))
        : expectedMaxHp,
    mp:
      typeof incomingChar.mp === 'number' && Number.isFinite(incomingChar.mp)
        ? Math.max(0, Math.min(expectedMaxMp, Math.floor(incomingChar.mp)))
        : expectedMaxMp,
    soul,
    maxSoul,
    gold: incomingGold,
    bankGold:
      typeof incomingChar.bankGold === 'number' && Number.isFinite(incomingChar.bankGold)
        ? Math.max(0, Math.min(999999999, Math.floor(incomingChar.bankGold)))
        : 0,
    blessings:
      typeof incomingChar.blessings === 'number' && Number.isFinite(incomingChar.blessings)
        ? Math.max(0, Math.min(5, Math.floor(incomingChar.blessings)))
        : 0,
    skills: (['magic', 'sword', 'axe', 'club', 'distance', 'shielding', 'fishing'] as SkillKey[]).reduce(
      (acc, k) => {
        const raw = incomingChar.skills?.[k];
        const fallback = starter.skills[k];
        acc[k] =
          raw && typeof raw === 'object' && Number.isFinite(Number(raw.level))
            ? {
                level: Math.max(1, Math.min(200, Math.floor(Number(raw.level)))),
                progress: Math.max(0, Math.min(99.99, Number(raw.progress) || 0)),
              }
            : { ...fallback };
        return acc;
      },
      {} as CharacterData['skills']
    ),
    equipment: sanitizedEquipment,
    ammoCount,
    backpack: Array.isArray(incomingChar.backpack)
      ? sanitizeSlotsStrict(rawBackpack, Math.max(maxSlots, 24))
      : sanitizeSlotsStrict(starter.backpack, maxSlots),
    depot: Array.isArray(incomingChar.depot) ? sanitizeSlotsStrict(rawDepot, 40) : [],
    quests: { ...starter.quests, ...(incomingChar.quests || {}) },
    floor: normalizeFloor(incomingChar.floor),
    appearance: sanitizeAppearance(incomingChar.appearance, voc),
    saveSeq:
      typeof incomingChar.saveSeq === 'number' && Number.isFinite(incomingChar.saveSeq)
        ? Math.max(0, Math.floor(incomingChar.saveSeq))
        : 0,
    dailyStreak:
      typeof incomingChar.dailyStreak === 'number' && Number.isFinite(incomingChar.dailyStreak)
        ? Math.max(0, Math.min(10000, Math.floor(incomingChar.dailyStreak)))
        : 0,
    lastDailyClaimDate: sanitizeDailyClaimDate(incomingChar.lastDailyClaimDate),
    unjustifiedKills: pruneUnjustifiedKills(incomingChar.unjustifiedKills),
    skull:
      incomingChar.skull === 'white' || incomingChar.skull === 'red' || incomingChar.skull === 'black'
        ? incomingChar.skull
        : 'none',
    skullUntil:
      typeof incomingChar.skullUntil === 'number' && Number.isFinite(incomingChar.skullUntil)
        ? Math.max(0, Math.floor(incomingChar.skullUntil))
        : 0,
    runeMigrationVersion:
      typeof incomingChar.runeMigrationVersion === 'number'
        ? incomingChar.runeMigrationVersion
        : undefined,
    runeCompensationNotice: sanitizeRuneCompensationNotice(incomingChar.runeCompensationNotice),
  };
}

function handlePlayerDisconnect(leaving: ServerPlayer, expectedWs?: RealtimeSocket) {
  if (expectedWs && leaving.ws !== expectedWs) return;
  const playerId = leaving.id;
  const nowClose = Date.now();
  cancelTradesForPlayer(playerId, 'Trade cancelled: trading partner disconnected.');
  leaving.char.posX = Number(leaving.x.toFixed(2));
  leaving.char.posZ = Number(leaving.z.toFixed(2));
  leaving.char.floor = leaving.floor;
  leaving.char.zone = getZoneAt(leaving.x, leaving.z, leaving.floor);
  leaving.char.saveSeq = (leaving.char.saveSeq || 0) + 1;
  savedSessions.set(playerId, cloneCharacterData(leaving.char));

  const inCombat = leaving.combatLockUntil > nowClose;
  if (leaving.logoutRequested && !inCombat) {
    players.delete(playerId);
    flushWorldStateSync(true);
    flushPortalStateSync(true);
    if (leaving.partyId) {
      const party = parties.get(leaving.partyId);
      if (party) {
        party.memberIds.delete(playerId);
        if (party.memberIds.size === 0) parties.delete(leaving.partyId);
        else broadcastPartyState(leaving.partyId);
      }
    }
    broadcast({
      type: 'chat',
      message: {
        id: nextId('msg'),
        channel: 'system',
        sender: 'Realm',
        text: `${leaving.char.name} left the realm.`,
        timestamp: nowClose,
      },
    });
  } else {
    leaving.disconnectedAt = nowClose;
    leaving.disconnectedUntil = Math.max(
      nowClose + PVP_CONFIG.disconnectStayInWorldMs,
      leaving.combatLockUntil
    );
    leaving.moving = false;
    leaving.clickPath = [];
    leaving.chasePath = [];
    leaving.autoAttack = false;
    flushWorldStateSync(true);
    flushPortalStateSync(true);
  }
}

async function startServer() {
  const eld = monitorEventLoopDelay({ resolution: 20 });
  eld.enable();

  initMonsters();
  loadWorldStateSync();
  loadPortalStateSync();
  setPremiumAccountResolver(resolveCanonicalAccountId);
  reconcileAllPaidOrders();

  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });
  app.use(express.json({ limit: '1mb' }));

  // Lightweight HTTP gzip compression middleware for JSON, JS, CSS, HTML & SVG assets (reduces mobile data by 65-80%)
  app.use((req, res, next) => {
    const acceptEnc = String(req.headers['accept-encoding'] || '');
    if (
      !acceptEnc.includes('gzip') ||
      req.method === 'HEAD' ||
      req.path.startsWith('/ws') ||
      req.path === '/api/health' ||
      req.path === '/api/rt/status'
    ) {
      next();
      return;
    }
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);
    const chunks: Buffer[] = [];
    let decided = false;
    let compressing = false;

    const shouldCompress = () => {
      const ct = String(res.getHeader('Content-Type') || '');
      if (res.getHeader('Content-Encoding')) return false;
      return /(json|javascript|ecmascript|text\/|svg\+xml)/i.test(ct);
    };

    res.write = ((chunk: unknown, encoding?: unknown, cb?: unknown) => {
      if (!decided) {
        if (!shouldCompress()) {
          decided = true;
          compressing = false;
          return origWrite(chunk as never, encoding as never, cb as never);
        }
        compressing = true;
      }
      if (compressing && chunk) {
        const buf = Buffer.isBuffer(chunk)
          ? chunk
          : Buffer.from(String(chunk), typeof encoding === 'string' ? (encoding as BufferEncoding) : 'utf8');
        chunks.push(buf);
        if (typeof encoding === 'function') (encoding as () => void)();
        else if (typeof cb === 'function') (cb as () => void)();
        return true;
      }
      return origWrite(chunk as never, encoding as never, cb as never);
    }) as typeof res.write;

    res.end = ((chunk?: unknown, encoding?: unknown, cb?: unknown) => {
      if (typeof chunk === 'function') {
        cb = chunk;
        chunk = undefined;
      }
      if (!decided) {
        if (!shouldCompress()) {
          decided = true;
          compressing = false;
          return origEnd(chunk as never, encoding as never, cb as never);
        }
        compressing = true;
      }
      if (!compressing) {
        return origEnd(chunk as never, encoding as never, cb as never);
      }
      if (chunk) {
        const buf = Buffer.isBuffer(chunk)
          ? chunk
          : Buffer.from(String(chunk), typeof encoding === 'string' ? (encoding as BufferEncoding) : 'utf8');
        chunks.push(buf);
      }
      const body = Buffer.concat(chunks);
      if (body.length < 1024) {
        return origEnd(body, cb as never);
      }
      zlib.gzip(body, { level: 1 }, (err, zipped) => {
        if (err || !zipped) {
          origEnd(body, cb as never);
          return;
        }
        res.removeHeader('Content-Length');
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        origEnd(zipped, cb as never);
      });
      return res;
    }) as typeof res.end;

    next();
  });

  app.get('/api/health', (_req, res) => {
    const cfg = getWorldConfig();
    const mem = process.memoryUsage();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      status: 'ok',
      worldName: cfg.worldName,
      playersOnline: players.size,
      activeMonsters: Array.from(monsters.values()).filter((m) => m.state !== 'dead').length,
      worldLootBags: lootBags.size,
      persistedSessions: savedSessions.size,
      tradeHistoryCount: tradeHistory.length,
      serverTickRateHz: 10,
      avgServerTickMs: Number(serverTickAvgMs.toFixed(2)),
      maxServerTickMs: Number(serverTickMaxMs.toFixed(2)),
      eventLoopLagMs: Number(eventLoopLagMs.toFixed(2)),
      eventLoopLagMaxMs: Number(eventLoopLagMaxMs.toFixed(2)),
      memoryRssMb: Number((mem.rss / (1024 * 1024)).toFixed(1)),
      memoryHeapUsedMb: Number((mem.heapUsed / (1024 * 1024)).toFixed(1)),
      runtime: process.env.K_SERVICE ? 'cloud-run' : 'local',
      serverTime: Date.now(),
    });
  });

  app.use(
    '/api',
    createPortalRouter({
      players,
      savedSessions,
      monsters,
      lootBags,
      tradeHistory,
      spawnDefinitions: EXPANDED_SPAWN_DEFINITIONS,
      sanitizeCharacterInput,
      getZoneAt: (x, z, floor) => getZoneAt(x, z, normalizeFloor(floor)),
      getLastWorldSaveAt: () => lastSuccessfulWorldSaveAt,
      scheduleWorldPersist,
      flushWorldPersist: () => flushWorldStateSync(true),
      onKickPlayer: (charId, reason) => {
        const live = players.get(charId);
        if (live) {
          sendJson(live.ws, { type: 'kicked', reason });
          try {
            live.ws.close();
          } catch {
            // ignore close error
          }
          players.delete(charId);
        }
      },
      onGuildSynced: (charId, guildId, guildTag) => {
        const saved = savedSessions.get(charId);
        if (saved) {
          saved.guildId = guildId;
          saved.guildTag = guildTag;
        }
        const live = players.get(charId);
        if (live) {
          live.char.guildId = guildId;
          live.char.guildTag = guildTag;
          live.dirtySync = true;
        }
        scheduleWorldPersist();
      },
      onPremiumEntitlementChanged: syncPremiumToOnlineAccount,
    })
  );

  // HTTP Realtime Fallback Endpoints for Wi-Fi / proxies that block WebSocket upgrades
  app.get('/api/rt/status', (_req, res) => {
    res.json({
      ok: true,
      wsPath: '/ws',
      httpPollPath: '/api/rt/poll',
      dayNightCycleSeconds: clampDayNightCycleSeconds(getWorldConfig().dayNightCycleSeconds),
      serverTime: Date.now(),
    });
  });

  app.post('/api/rt/join', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(`rt_join:${clientIp}`, 20, 60_000)) {
      res.status(429).json({ error: 'Too many join attempts. Please wait a moment.' });
      return;
    }
    const body = (isPlainJsonObject(req.body) ? req.body : {}) as Record<string, any>;
    const cookieToken = parseCookieHeader(req.headers.cookie, 'er_session');
    const httpToken = crypto.randomBytes(18).toString('hex');
    const outbox: Record<string, unknown>[] = [];
    const vsock = createHttpVirtualSocket(httpToken, outbox);
    const sp = processPlayerJoin(vsock, { ...body, type: 'join' }, cookieToken, 'http', httpToken);
    if (!sp) {
      res.status(403).json({ error: 'Unable to join realm.', messages: outbox });
      return;
    }
    res.json({
      ok: true,
      playerId: sp.id,
      httpToken,
      messages: outbox.splice(0, outbox.length),
      serverTime: Date.now(),
    });
  });

  app.post('/api/rt/poll', (req, res) => {
    const body = (isPlainJsonObject(req.body) ? req.body : {}) as Record<string, any>;
    const playerId = typeof body.playerId === 'string' ? body.playerId : '';
    const httpToken = typeof body.httpToken === 'string' ? body.httpToken : '';
    const pl = players.get(playerId);
    if (!pl || pl.transportMode !== 'http' || !tokensEqual(pl.httpToken, httpToken)) {
      res.status(401).json({ error: 'Realtime session expired. Reconnecting...' });
      return;
    }
    if (!checkRateLimit(`rt_poll:${pl.id}`, 30, 1_000)) {
      res.status(429).json({ error: 'Polling too fast.' });
      return;
    }
    pl.lastHttpPollAt = Date.now();
    if (Array.isArray(body.actions)) {
      const batch = body.actions.slice(0, 24);
      for (const action of batch) {
        if (isPlainJsonObject(action) && typeof action.type === 'string') {
          handleClientMessage(pl, action as Record<string, any>);
        }
      }
    }
    const messages = pl.httpOutbox.splice(0, pl.httpOutbox.length);
    res.json({
      ok: true,
      messages,
      serverTime: Date.now(),
    });
  });

  app.post('/api/rt/leave', (req, res) => {
    const body = (isPlainJsonObject(req.body) ? req.body : {}) as Record<string, any>;
    const playerId = typeof body.playerId === 'string' ? body.playerId : '';
    const httpToken = typeof body.httpToken === 'string' ? body.httpToken : '';
    const pl = players.get(playerId);
    if (pl && pl.transportMode === 'http' && tokensEqual(pl.httpToken, httpToken)) {
      handlePlayerDisconnect(pl, pl.ws);
      pl.ws.close();
    }
    res.json({ ok: true });
  });

  // Never let /api/* fall through to SPA HTML fallback or default HTML error pages
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use(
    '/api',
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      const rawStatus =
        typeof (err as { status?: unknown })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      const status = rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;
      if (status >= 500) {
        console.error('[api_error]', err);
        res.status(status).json({ error: 'Internal server error.' });
        return;
      }
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Request failed.';
      res.status(status).json({ error: message });
    }
  );

  const server = http.createServer(app);

  if (IS_PROD) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    // Cloud Run only exposes port 3000 over HTTPS; disable Vite HMR WebSocket (port 24678)
    // so @vite/client never triggers "WebSocket closed without opened" in preview/dev iframes.
    process.env.DISABLE_HMR = 'true';

    // Vite 8 still injects /@vite/client in middlewareMode even with hmr:false & ws:false,
    // which otherwise opens a failing WebSocket to port 24678 behind Cloud Run HTTPS.
    // Serve a clean no-WebSocket client preserving updateStyle/removeStyle/createHotContext.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url.startsWith('.') && !url.startsWith('/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.local');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay {}
`);
    });

    // Initialize Vite dev server asynchronously so port 3000 binds immediately
    // without blocking readiness checks during Vite/Tailwind plugin startup.
    let viteServer: Awaited<ReturnType<(typeof import('vite'))['createServer']>> | null = null;
    let viteInitError: Error | null = null;
    const viteReadyPromise = import('vite')
      .then(({ createServer: createViteServer }) =>
        createViteServer({
          server: {
            middlewareMode: true,
            hmr: false,
            ws: false,
            watch: null,
          },
          appType: 'spa',
        })
      )
      .then((instance) => {
        viteServer = instance;
        return instance;
      })
      .catch((err) => {
        viteInitError = err instanceof Error ? err : new Error(String(err));
        console.error('Failed to initialize Vite dev middleware:', viteInitError);
        return null;
      });

    app.use((req, res, next) => {
      if (viteServer) {
        viteServer.middlewares(req, res, next);
        return;
      }
      if (viteInitError) {
        res.status(503).type('text/plain').send(`Vite initialization error: ${viteInitError.message}`);
        return;
      }
      void viteReadyPromise.then((instance) => {
        if (instance) {
          instance.middlewares(req, res, next);
        } else {
          res.status(503).type('text/plain').send(`Vite initialization error: ${viteInitError?.message || 'Unknown error'}`);
        }
      });
    });
  }

  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 64 * 1024,
    perMessageDeflate: {
      zlibDeflateOptions: { chunkSize: 1024, memLevel: 7, level: 1 },
      threshold: 1024,
    },
  });

  server.on('upgrade', (req, socket, head) => {
    const pathname = (req.url || '').split('?')[0];
    if (pathname === '/ws') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } else {
      socket.destroy();
    }
  });

  const wsAliveMap = new WeakMap<WebSocket, boolean>();

  const processPlayerJoin = (
    ws: RealtimeSocket,
    msg: Record<string, any>,
    cookieToken: string | null,
    transportMode: 'ws' | 'http',
    httpToken: string | null = null
  ): ServerPlayer | null => {
    const incomingChar = msg.character as CharacterData | undefined;
    const requestedId =
      typeof msg.playerId === 'string' && msg.playerId.length > 0 ? msg.playerId : nextId('pl');
    const suppliedToken =
      typeof msg.authToken === 'string' && msg.authToken.trim() ? msg.authToken.trim() : cookieToken;
    const authAccount = verifyAuthToken(suppliedToken);
    const worldCfg = getWorldConfig();
    if (worldCfg.maintenanceMode && authAccount?.role !== 'admin') {
      sendJson(ws, { type: 'kicked', reason: 'Eldoria is currently in maintenance mode.' });
      ws.close();
      return null;
    }
    const banCheck = isCharacterBanned(requestedId);
    if (banCheck.banned) {
      sendJson(ws, { type: 'kicked', reason: banCheck.reason || 'Character is suspended.' });
      ws.close();
      return null;
    }
    const charMeta = getOrInitCharacterMeta(requestedId);
    if (
      charMeta.accountId &&
      (!authAccount || resolveCanonicalAccountId(authAccount.id) !== resolveCanonicalAccountId(charMeta.accountId))
    ) {
      appendAuditLog(
        'ws_auth_mismatch',
        requestedId,
        `Rejected WS join for account-owned character (tokenAcct=${authAccount?.id || 'none'}, ownerAcct=${charMeta.accountId})`,
        'security'
      );
      sendJson(ws, {
        type: 'kicked',
        reason: 'Account authentication mismatch for this character. Please log in again.',
      });
      ws.close();
      return null;
    }
    const savedChar = savedSessions.get(requestedId);
    if (
      !charMeta.accountId &&
      savedChar?.ownerUid &&
      !verifyOwnerUidMatch({
        requestedId,
        savedOwnerUid: savedChar.ownerUid,
        authAccount,
        resolveCanonical: resolveCanonicalAccountId,
      })
    ) {
      appendAuditLog(
        'ws_auth_mismatch',
        requestedId,
        `Rejected WS join for ownerUid-bound character (tokenAcct=${authAccount?.id || 'none'}, ownerUid=${savedChar.ownerUid})`,
        'security'
      );
      sendJson(ws, {
        type: 'kicked',
        reason: 'Account authentication mismatch for this character. Please log in again.',
      });
      ws.close();
      return null;
    }
    const voc: VocationId =
      incomingChar && incomingChar.vocation && VOCATIONS[incomingChar.vocation]
        ? incomingChar.vocation
        : 'knight';
    const cleanJoinName =
      String(incomingChar?.name || 'Adventurer')
        .replace(/[^a-zA-Z0-9 _-]/g, '')
        .trim()
        .slice(0, 24) || 'Adventurer';
    const starter = createStarterCharacter(requestedId, cleanJoinName, voc);
    starter.appearance = sanitizeAppearance(incomingChar?.appearance, voc);

    const allowReset = false;
    if (msg.resetCharacter) {
      appendAuditLog(
        'ws_cheat_rejected',
        requestedId,
        charMeta.accountId
          ? `Rejected resetCharacter attempt on account-owned character (${charMeta.accountId})`
          : `Blocked automatic resetCharacter wipe on unlinked/guest character`,
        'security'
      );
    }
    const existingAuth = !allowReset ? savedSessions.get(requestedId) : undefined;
    // Safely auto-link an unlinked ch_* character to its verified authenticated account owner
    if (authAccount && !charMeta.accountId && /^ch_[a-zA-Z0-9_-]{1,125}$/.test(requestedId)) {
      const existingOwner = (existingAuth?.ownerUid || '').trim();
      const ownerMatches =
        !existingOwner ||
        existingOwner === authAccount.id ||
        Boolean(authAccount.googleUid && existingOwner === authAccount.googleUid) ||
        Boolean(authAccount.emailVerified && existingOwner.toLowerCase() === authAccount.email.toLowerCase());
      if (ownerMatches) {
        attachCharacterToAccount(authAccount.id, requestedId);
        charMeta.accountId = authAccount.id;
      }
    }
    if (incomingChar) {
      const rawJoinFindings = inspectRawJoinCharacterPayload(incomingChar);
      if (rawJoinFindings.length > 0) {
        appendAuditLog(
          'ws_join_sanitized',
          requestedId,
          `Sanitized forged/impossible fields in WS join payload: ${rawJoinFindings.join(' | ')}`,
          'security'
        );
      }
      if (
        !existingAuth &&
        ((typeof incomingChar.level === 'number' && incomingChar.level > 1) ||
          (typeof incomingChar.xp === 'number' && incomingChar.xp > 0) ||
          (typeof incomingChar.gold === 'number' && incomingChar.gold > 150))
      ) {
        appendAuditLog(
          'ws_cheat_rejected',
          requestedId,
          `Rejected client-forged stats on WS join (lv=${incomingChar.level}, xp=${incomingChar.xp}, gold=${incomingChar.gold})`,
          'security'
        );
      }
    }
    const mergedChar: CharacterData = existingAuth ? cloneCharacterData(existingAuth) : starter;
    migrateLegacyEquipment(mergedChar);
    if (existingAuth) {
      migrateLegacyRunes(mergedChar);
    } else {
      mergedChar.runeMigrationVersion = CURRENT_RUNE_MIGRATION_VERSION;
      mergedChar.runeCompensationNotice = null;
    }
    sanitizeCharacterOnJoin({
      char: mergedChar,
      playerId: requestedId,
      onAudit: appendAuditLog,
    });
    if (!mergedChar.appearance) {
      mergedChar.appearance = sanitizeAppearance(incomingChar?.appearance, mergedChar.vocation);
    }

    const portalGuild = findGuildForCharacter(requestedId);
    if (portalGuild) {
      mergedChar.guildId = portalGuild.guild.id;
      mergedChar.guildTag = portalGuild.guild.tag;
    }

    if (allowReset) {
      savedEquipUids.delete(requestedId);
    }
    getOrInitEquipUids(requestedId, mergedChar);

    ensureNormalizedQuests(mergedChar);

    let startFloor = normalizeFloor(mergedChar.floor);
    const rawStartX =
      typeof mergedChar.posX === 'number' &&
      mergedChar.posX >= WORLD_MIN_X + 2 &&
      mergedChar.posX <= WORLD_MAX_X - 2
        ? mergedChar.posX
        : 3;
    const rawStartZ =
      typeof mergedChar.posZ === 'number' &&
      mergedChar.posZ >= WORLD_MIN_Z + 2 &&
      mergedChar.posZ <= WORLD_MAX_Z - 2
        ? mergedChar.posZ
        : 5;
    let safeStart = snapToWalkable(rawStartX, rawStartZ, startFloor);
    const nowJoinPrem = Date.now();
    const joinCanonicalAccountId = resolveCanonicalAccountId(
      authAccount?.id || getOrInitCharacterMeta(requestedId).accountId || mergedChar.ownerUid || ''
    );
    if (joinCanonicalAccountId) {
      reconcilePaidOrdersForAccount(
        joinCanonicalAccountId,
        resolveCanonicalAccountId,
        getAllAliasIdsForCanonical,
        nowJoinPrem
      );
      premiumReconcileLastAtByAccount.set(joinCanonicalAccountId, nowJoinPrem);
    }
    const joinHasPremium = Boolean(
      (joinCanonicalAccountId && isPremiumActive(getPremiumRecord(joinCanonicalAccountId, nowJoinPrem), nowJoinPrem)) ||
        (authAccount && isPremiumActive(getPremiumRecord(authAccount.id, nowJoinPrem), nowJoinPrem)) ||
        (mergedChar.ownerUid && isPremiumActive(getPremiumRecord(mergedChar.ownerUid, nowJoinPrem), nowJoinPrem))
    );
    let blockedIceLogin = false;
    if ((isInsideAnyPremiumRegionWorld(safeStart.x, safeStart.z) || isAnyPremiumRegionZone(mergedChar.zone)) && !joinHasPremium) {
      startFloor = 0;
      safeStart = snapToWalkable(-15, -13, 0);
      blockedIceLogin = true;
    }
    mergedChar.posX = safeStart.x;
    mergedChar.posZ = safeStart.z;
    mergedChar.floor = startFloor;
    mergedChar.zone = getZoneAt(safeStart.x, safeStart.z, startFloor);

    const nowJoin = Date.now();
    const prevConn = players.get(requestedId);
    let sp: ServerPlayer;
    let dailyReward: DailyLoginRewardPacket | null = null;
    let pendingRuneNotice = null as ReturnType<typeof sanitizeRuneCompensationNotice>;

    const nextOutbox: Record<string, unknown>[] = isVirtualHttpSocket(ws) ? [] : [];

    if (prevConn && !allowReset) {
      const sameTransportHandoff = prevConn.transportMode !== transportMode;
      if (prevConn.ws !== ws && prevConn.ws.readyState === WebSocket.OPEN) {
        if (!sameTransportHandoff) {
          sendJson(prevConn.ws, {
            type: 'kicked',
            reason: 'Signed in from another browser tab or reconnected.',
          });
        }
        try {
          prevConn.ws.close();
        } catch {
          // ignore close error
        }
      }
      const wasDisconnectedBody = prevConn.disconnectedUntil !== null;
      prevConn.ws = ws;
      prevConn.transportMode = transportMode;
      prevConn.httpToken = httpToken;
      prevConn.lastHttpPollAt = nowJoin;
      prevConn.disconnectedAt = null;
      prevConn.disconnectedUntil = null;
      prevConn.logoutRequested = false;
      prevConn.chaseMode = msg.chaseMode === 'stand' ? 'stand' : prevConn.chaseMode;
      prevConn.autoTargetNext =
        typeof msg.autoTargetNext === 'boolean' ? msg.autoTargetNext : prevConn.autoTargetNext;
      refreshEffectiveSkull(prevConn, nowJoin);
      if (!wasDisconnectedBody && prevConn.combatLockUntil <= nowJoin) {
        prevConn.respawnProtectedUntil = Math.max(
          prevConn.respawnProtectedUntil,
          nowJoin + PVP_CONFIG.respawnProtectionMs
        );
      }
      updateCharacterLoginTimestamp(requestedId);
      migrateLegacyEquipment(prevConn.char);
      migrateLegacyRunes(prevConn.char);
      sanitizeCharacterOnJoin({
        char: prevConn.char,
        playerId: requestedId,
        onAudit: appendAuditLog,
      });
      pendingRuneNotice = sanitizeRuneCompensationNotice(prevConn.char.runeCompensationNotice);
      prevConn.char.runeCompensationNotice = null;
      dailyReward = applyDailyLoginReward(prevConn.char, nowJoin);
      if (prevConn.char.feedSeconds === undefined) {
        prevConn.char.feedSeconds = DEFAULT_INITIAL_FEED_SECONDS;
      }
      prevConn.aoiTracker = createAoiTracker(prevConn.x, prevConn.z, prevConn.floor);
      prevConn.lastMoveAt = nowJoin;
      prevConn.moveCreditSec = 0.35;
      sp = prevConn;
      if (isVirtualHttpSocket(ws)) {
        // point outbox directly to caller's array via sendObj binding
      } else {
        sp.httpOutbox = nextOutbox;
      }
      savedSessions.set(requestedId, cloneCharacterData(sp.char));
      scheduleWorldPersist();
    } else {
      updateCharacterLoginTimestamp(requestedId);
      pendingRuneNotice = sanitizeRuneCompensationNotice(mergedChar.runeCompensationNotice);
      mergedChar.runeCompensationNotice = null;
      dailyReward = applyDailyLoginReward(mergedChar, nowJoin);
      if (mergedChar.feedSeconds === undefined) {
        mergedChar.feedSeconds = DEFAULT_INITIAL_FEED_SECONDS;
      }
      const restoredKills = pruneUnjustifiedKills(mergedChar.unjustifiedKills, nowJoin);
      const restoredSkullUntil =
        typeof mergedChar.skullUntil === 'number' && mergedChar.skullUntil > nowJoin
          ? mergedChar.skullUntil
          : 0;
      const restoredSkull: SkullTier =
        restoredSkullUntil > nowJoin &&
        (mergedChar.skull === 'white' || mergedChar.skull === 'red' || mergedChar.skull === 'black')
          ? mergedChar.skull
          : 'none';

      const joinBlockers = collectBlockingEntitiesNear(startFloor, mergedChar.posX, mergedChar.posZ, 8, requestedId);
      const freeJoinSpot = findNearestFreeEntitySpot(
        mergedChar.posX,
        mergedChar.posZ,
        PLAYER_COLLISION_RADIUS,
        startFloor,
        (wx, wz) => isWalkableWorld(wx, wz, startFloor),
        joinBlockers,
        requestedId,
        6,
        0.8
      );
      if (freeJoinSpot) {
        mergedChar.posX = Number(freeJoinSpot.x.toFixed(2));
        mergedChar.posZ = Number(freeJoinSpot.z.toFixed(2));
      }

      sp = {
        id: requestedId,
        ws,
        transportMode,
        httpToken,
        httpOutbox: nextOutbox,
        lastHttpPollAt: nowJoin,
        aoiTracker: createAoiTracker(mergedChar.posX, mergedChar.posZ, startFloor),
        char: mergedChar,
        x: mergedChar.posX,
        z: mergedChar.posZ,
        floor: startFloor,
        rotY: Math.PI,
        moving: false,
        targetId: null,
        targetKind: null,
        autoAttack: false,
        chaseMode: msg.chaseMode === 'stand' ? 'stand' : 'follow',
        followSuspended: false,
        autoTargetNext: typeof msg.autoTargetNext === 'boolean' ? msg.autoTargetNext : true,
        attackSpeedMult: 1.0,
        manualMovePauseUntil: 0,
        clickPath: [],
        stopBeforeCombat: false,
        chasePath: [],
        lastRepathAt: 0,
        pvpEnabled: true,
        skull: restoredSkull,
        skullUntil: restoredSkullUntil,
        unjustifiedKills: restoredKills,
        attackedPlayers: new Map(),
        respawnProtectedUntil: nowJoin + PVP_CONFIG.respawnProtectionMs,
        combatLockUntil: 0,
        lastDamageAttackerId: null,
        lastDamageAt: 0,
        disconnectedAt: null,
        disconnectedUntil: null,
        logoutRequested: false,
        partyId: null,
        lastAttackAt: 0,
        spellCooldowns: {},
        groupCooldowns: { attack: 0, healing: 0, support: 0 },
        hasteUntil: 0,
        manaShieldUntil: 0,
        ironStanceUntil: 0,
        sacredWardUntil: 0,
        conditions: new Map(),
        lastConditionTickAt: nowJoin,
        lastFishAt: 0,
        lastFoodAt: 0,
        lastPotionAt: 0,
        lastStairAt: 0,
        lastRegenAt: nowJoin,
        lastSoulRegenAt: nowJoin,
        lastMoveAt: nowJoin,
        moveCreditSec: 0.35,
        lastMoveAckSeq: 0,
        clickMoveTimestamps: [],
        dirtySync: false,
      };
      refreshEffectiveSkull(sp, nowJoin);
      players.set(requestedId, sp);
      if (authAccount && charMeta.accountId === authAccount.id && !sp.char.ownerUid) {
        sp.char.ownerUid = authAccount.id;
      }
      savedSessions.set(requestedId, cloneCharacterData(sp.char));
      flushWorldStateSync(true);
      flushPortalStateSync(true);
      const isGuestChar = requestedId.startsWith('guest_');
      const isOwnerAdmin = Boolean(
        authAccount &&
          (authAccount.role === 'admin' || authAccount.email.toLowerCase() === OWNER_ADMIN_EMAIL)
      );
      const joinMethod = isGuestChar ? 'guest' : authAccount?.googleUid ? 'firebase' : 'account';
      const joinIdentifier = authAccount?.email || requestedId;
      if (!existingAuth) {
        recordAdminPlayerNotification({
          event: isGuestChar ? 'new_guest_alert' : 'new_character_join_alert',
          identifier: joinIdentifier,
          loginMethod: joinMethod,
          isNewAccount: isGuestChar,
          isAdmin: isOwnerAdmin,
          detail: isGuestChar
            ? `New guest hero "${sp.char.name}" (${sp.char.vocation}) entered Eldoria`
            : `New hero "${sp.char.name}" (${sp.char.vocation}) entered Eldoria`,
          dedupeKey: requestedId,
          cooldownMs: 10_000,
        });
      } else if (!isOwnerAdmin) {
        recordAdminPlayerNotification({
          event: 'game_session_login_alert',
          identifier: joinIdentifier,
          loginMethod: joinMethod,
          isNewAccount: false,
          isAdmin: false,
          detail: `Hero "${sp.char.name}" (Lv.${sp.char.level}) opened the realm`,
          dedupeKey: authAccount?.id || requestedId,
          cooldownMs: 30_000,
        });
      }
    }

    if (isVirtualHttpSocket(ws)) {
      const targetOutbox = sp.httpOutbox;
      ws.sendObj = (payload) => {
        if (ws.readyState !== WebSocket.OPEN) return;
        enqueueHttpOutbox(targetOutbox, payload);
      };
    }

    const frags24h = sp.unjustifiedKills.filter((ts) => ts >= nowJoin - PVP_CONFIG.redSkullWindowMs).length;
    const frags7d = sp.unjustifiedKills.filter((ts) => ts >= nowJoin - PVP_CONFIG.blackSkullWindowMs).length;

    const allNetPlayers = Array.from(players.values()).map(toNetworkPlayer);
    const allNetMonsters = Array.from(monsters.values()).map(toNetworkMonster);
    const aoiPlayers = filterPlayersInAoi(allNetPlayers, requestedId, sp.x, sp.z, sp.floor);
    const aoiMonsters = filterMonstersInAoi(allNetMonsters, sp.x, sp.z, sp.floor);
    const aoiBags = filterLootBagsInAoi(Array.from(lootBags.values()), sp.x, sp.z, sp.floor);
    seedAoiTracker(sp.aoiTracker, aoiPlayers, aoiMonsters, sp.x, sp.z, sp.floor);

    const joinPremiumSnapshot = joinCanonicalAccountId
      ? getPremiumStatusSnapshot(joinCanonicalAccountId, nowJoin)
      : {
          accountId: '',
          active: false,
          status: 'free' as const,
          planId: 'premium_30d',
          planName: 'Eternal Realms Premium (30 Days)',
          durationDays: 30,
          activatedAtMs: 0,
          approvedAtMs: 0,
          expiresAtMs: 0,
          daysRemaining: 0,
          renewalStatus: 'one_time' as const,
          syncStatus: 'synced' as const,
          lastSyncedAtMs: 0,
          syncVersion: 0,
        };
    const joinPendingPremiumNote = joinCanonicalAccountId
      ? getPremiumRecord(joinCanonicalAccountId)?.pendingNotification || null
      : null;
    premiumLastActiveByPlayerId.set(requestedId, joinPremiumSnapshot.active);

    sendJson(ws, {
      type: 'init',
      playerId: requestedId,
      transportMode,
      character: sp.char,
      players: aoiPlayers,
      monsters: aoiMonsters,
      lootBags: aoiBags,
      chaseMode: sp.chaseMode,
      autoTargetNext: sp.autoTargetNext,
      pvpEnabled: true,
      skull: sp.skull,
      skullUntil: sp.skullUntil,
      pvpFrags: { last24h: frags24h, last7d: frags7d },
      respawnProtectedUntil: sp.respawnProtectedUntil,
      combatLockUntil: sp.combatLockUntil,
      conditions: getActiveConditions(sp, nowJoin),
      serverTime: nowJoin,
      dayNightCycleSeconds: clampDayNightCycleSeconds(getWorldConfig().dayNightCycleSeconds),
      cooldowns: { spells: sp.spellCooldowns, groups: sp.groupCooldowns },
      shipTravelFee: getWorldConfig().shipTravelFee,
      dailyReward,
      runeMigrationNotice: pendingRuneNotice,
      openSecretPassages: getOpenSecretPassageIds(),
      premiumStatus: joinPremiumSnapshot,
      premiumNotification: joinPendingPremiumNote,
    });

    if (joinCanonicalAccountId && joinPendingPremiumNote) {
      consumePendingPremiumNotification(joinCanonicalAccountId);
      sendSystemMessage(sp, joinPendingPremiumNote.message, 'system');
    }
    if (blockedIceLogin) {
      sendPremiumGateBlocked(sp, 'Your Premium Membership expired — returned safely to Eldoria Temple.');
    }
    if (pendingRuneNotice) {
      sendSystemMessage(sp, formatRuneCompensationMessage(pendingRuneNotice), 'system');
    }
    if (dailyReward) {
      const itemSummary = dailyReward.items.map((it) => `${it.qty}x ${it.name}`).join(', ');
      sendSystemMessage(
        sp,
        `Daily Login Reward (Day ${dailyReward.streak} Streak): +${dailyReward.gold} gp${
          itemSummary ? ` and ${itemSummary}` : ''
        }!`,
        'system'
      );
    }
    sendSystemMessage(
      sp,
      `Open PvP active in Eldoria. You have ${Math.round(PVP_CONFIG.respawnProtectionMs / 1000)}s login protection unless you attack another player.`,
      'combat'
    );

    broadcast({
      type: 'chat',
      message: {
        id: nextId('msg'),
        channel: 'system',
        sender: 'Realm',
        text: `${sp.char.name} (${VOCATIONS[sp.char.vocation].name} Lv.${sp.char.level}) entered Eldoria.`,
        timestamp: nowJoin,
      },
    });
    return sp;
  };

  const handleClientMessage = (p: ServerPlayer, msg: Record<string, any>) => {
      switch (msg.type) {
        case 'ping': {
          sendJson(p.ws, {
            type: 'pong',
            clientTime: typeof msg.clientTime === 'number' ? msg.clientTime : Date.now(),
            serverTime: Date.now(),
            serverTickAvgMs: Number(serverTickAvgMs.toFixed(2)),
            eventLoopLagMs: Number(eventLoopLagMs.toFixed(2)),
            lastMoveAckSeq: p.lastMoveAckSeq,
          });
          break;
        }
        case 'move': {
          const tx = Number(msg.x);
          const tz = Number(msg.z);
          const rotY = Number(msg.rotY);
          const seq = typeof msg.seq === 'number' && Number.isFinite(msg.seq) ? Math.floor(msg.seq) : 0;
          const isManualMoving = Boolean(msg.moving);
          if (!Number.isFinite(tx) || !Number.isFinite(tz)) return;
          if (seq > p.lastMoveAckSeq) p.lastMoveAckSeq = seq;

          // Only override server A* paths when player actively moves manually
          if (isManualMoving) {
            const now = Date.now();
            if (p.clickPath.length > 0) {
              p.clickPath = [];
              p.stopBeforeCombat = false;
              sendJson(p.ws, { type: 'path_preview', path: [] });
            }
            p.chasePath = [];
            p.followSuspended = false;
            p.manualMovePauseUntil = now + 220; // Brief chase-path pause so manual input feels responsive without canceling attacks

            const dtWallSec = Math.max(0, (now - p.lastMoveAt) / 1000);
            p.lastMoveAt = now;
            // Leaky-bucket movement credit absorbs network jitter bunching/delays without allowing speedhacks
            p.moveCreditSec = Math.min(0.65, p.moveCreditSec + Math.min(0.65, dtWallSec));
            const hasHaste = p.hasteUntil > now || p.char.equipment.boots === 'boots_of_haste';
            const slowCond = p.conditions.get('slow');
            const isSlowed = Boolean(slowCond && slowCond.expiresAt > now);
            const baseMove = hasHaste ? 10.6 : 7.8;
            const moveSpeed = isSlowed ? baseMove * 0.7 : baseMove;
            const allowedRate = moveSpeed * 1.18;
            const dist = Math.hypot(tx - p.x, tz - p.z);
            const maxStep = allowedRate * p.moveCreditSec;
            let candX = tx;
            let candZ = tz;
            let clamped = false;
            if (dist > maxStep && dist > 0.0001) {
              const ratio = maxStep / dist;
              candX = p.x + (tx - p.x) * ratio;
              candZ = p.z + (tz - p.z) * ratio;
              clamped = true;
            }
            candX = Math.max(WORLD_MIN_X + 2, Math.min(WORLD_MAX_X - 2, candX));
            candZ = Math.max(WORLD_MIN_Z + 2, Math.min(WORLD_MAX_Z - 2, candZ));
            if (isInsideAnyPremiumRegionWorld(candX, candZ) && !isPlayerIceContinentPremium(p, now)) {
              candX = Math.min(705, candX);
              sendPremiumGateBlockedThrottled(p, now);
            }

            const prevX = p.x;
            const prevZ = p.z;
            // Server-authoritative grid + physical entity collision (applies inside AND outside PZ) with smooth tangent-sliding
            const movedRes = resolveActorStep(p.id, PLAYER_COLLISION_RADIUS, p.x, p.z, candX, candZ, p.floor);
            p.x = movedRes.x;
            p.z = movedRes.z;
            // Gentle server-side separation pass guarantees zero permanent player stacking on lag/reconnect
            const nearbyPlayers = collectBlockingEntitiesNear(p.floor, p.x, p.z, 3.2, p.id);
            const sep = computeGentleSeparation(
              p.id,
              p.x,
              p.z,
              PLAYER_COLLISION_RADIUS,
              p.floor,
              nearbyPlayers,
              (fx, fz, tx2, tz2) => canStepTransition(fx, fz, tx2, tz2, p.floor),
              0.12
            );
            if (sep.separated) {
              p.x = sep.x;
              p.z = sep.z;
            }
            const movedDist = Math.hypot(p.x - prevX, p.z - prevZ);
            const spentSec = allowedRate > 0 ? movedDist / allowedRate : 0;
            p.moveCreditSec = Math.max(0, p.moveCreditSec - spentSec);
            if (Number.isFinite(rotY)) p.rotY = rotY;
            p.moving = true;
            p.char.floor = p.floor;
            p.char.zone = getZoneAt(p.x, p.z, p.floor);
            p.char.posX = Number(p.x.toFixed(2));
            p.char.posZ = Number(p.z.toFixed(2));
            tryTriggerStairs(p, now);
            const residual = Math.hypot(tx - p.x, tz - p.z);
            if ((clamped || residual > 0.85) && seq > 0) {
              sendJson(p.ws, {
                type: 'move_ack',
                seq,
                x: Number(p.x.toFixed(3)),
                z: Number(p.z.toFixed(3)),
                rotY: p.rotY,
                corrected: true,
              });
            }
          } else if (p.clickPath.length === 0 && !(p.autoAttack && p.chaseMode === 'follow' && !p.followSuspended)) {
            const nowSettle = Date.now();
            if (nowSettle - p.lastMoveAt <= 550) {
              const hasHaste = p.hasteUntil > nowSettle || p.char.equipment.boots === 'boots_of_haste';
              const slowCond = p.conditions.get('slow');
              const isSlowed = Boolean(slowCond && slowCond.expiresAt > nowSettle);
              const baseMove = hasHaste ? 10.6 : 7.8;
              const moveSpeed = isSlowed ? baseMove * 0.7 : baseMove;
              const maxSettle = moveSpeed * 0.35;
              const dist = Math.hypot(tx - p.x, tz - p.z);
              if (dist > 0.005 && dist <= maxSettle) {
                const candX = Math.max(WORLD_MIN_X + 2, Math.min(WORLD_MAX_X - 2, tx));
                const candZ = Math.max(WORLD_MIN_Z + 2, Math.min(WORLD_MAX_Z - 2, tz));
                const settleRes = resolveActorStep(p.id, PLAYER_COLLISION_RADIUS, p.x, p.z, candX, candZ, p.floor);
                p.x = settleRes.x;
                p.z = settleRes.z;
                if (Number.isFinite(rotY)) p.rotY = rotY;
                p.char.floor = p.floor;
                p.char.zone = getZoneAt(p.x, p.z, p.floor);
                p.char.posX = Number(p.x.toFixed(2));
                p.char.posZ = Number(p.z.toFixed(2));
                tryTriggerStairs(p, nowSettle);
              }
            }
            const stopResidual = Math.hypot(tx - p.x, tz - p.z);
            if (stopResidual > 0.35 && seq > 0) {
              sendJson(p.ws, {
                type: 'move_ack',
                seq,
                x: Number(p.x.toFixed(3)),
                z: Number(p.z.toFixed(3)),
                rotY: p.rotY,
                corrected: true,
              });
            }
            p.moving = false;
          }
          break;
        }

        case 'click_move': {
          const now = Date.now();
          const tx = Number(msg.x);
          const tz = Number(msg.z);
          const reqSeq =
            typeof msg.reqSeq === 'number' && Number.isFinite(msg.reqSeq) ? Math.floor(msg.reqSeq) : undefined;
          const sendPreview = (extra: Record<string, unknown>) => {
            sendJson(p.ws, reqSeq !== undefined ? { type: 'path_preview', reqSeq, ...extra } : { type: 'path_preview', ...extra });
          };
          if (!Number.isFinite(tx) || !Number.isFinite(tz)) {
            sendPreview({ path: p.clickPath, rejected: 'invalid_coords' });
            return;
          }

          // 1. Strict map bounds validation (reject out-of-bounds payloads instead of silently accepting)
          if (tx < WORLD_MIN_X + 1 || tx > WORLD_MAX_X - 1 || tz < WORLD_MIN_Z + 1 || tz > WORLD_MAX_Z - 1) {
            sendPreview({ path: p.clickPath, rejected: 'out_of_bounds' });
            return;
          }

          // 2. Strict walkability validation on destination tile on active floor
          if (!isWalkableWorld(tx, tz, p.floor)) {
            sendPreview({ path: p.clickPath, rejected: 'blocked_tile' });
            return;
          }
          if (isInsideAnyPremiumRegionWorld(tx, tz) && !isPlayerIceContinentPremium(p, now)) {
            sendPremiumGateBlocked(p);
            sendPreview({ path: [], rejected: 'premium_required' });
            return;
          }

          // 3. Per-player sliding-window rate limit (max 5 click_move requests / 1000ms)
          p.clickMoveTimestamps = p.clickMoveTimestamps.filter((ts) => now - ts < CLICK_MOVE_WINDOW_MS);
          if (p.clickMoveTimestamps.length >= CLICK_MOVE_RATE_LIMIT) {
            sendPreview({ path: p.clickPath, rejected: 'rate_limited' });
            return;
          }
          p.clickMoveTimestamps.push(now);

          // 4. Bounded A* search cost (MAX_CLICK_MOVE_ASTAR_NODES = 2400) routing around blocking entities
          p.chasePath = [];
          p.followSuspended = true;
          p.manualMovePauseUntil = now + 220;
          const clickBlockers = collectBlockingEntitiesNear(p.floor, p.x, p.z, 32, p.id);
          const entityObstacle = createEntityObstaclePredicate(clickBlockers, PLAYER_COLLISION_RADIUS, p.floor, {
            ignoreId: p.id,
            allowStartX: p.x,
            allowStartZ: p.z,
          });
          const computed = findPathWorld(p.x, p.z, tx, tz, MAX_CLICK_MOVE_ASTAR_NODES, p.floor, entityObstacle);
          const verifiedPath = computed.filter((wp) => isWalkableWorld(wp.x, wp.z, p.floor));
          p.clickPath = verifiedPath;
          p.stopBeforeCombat = Boolean(msg.stopBeforeCombat);
          p.moving = p.clickPath.length > 0;
          sendPreview({ path: p.clickPath });
          break;
        }

        case 'cancel_move': {
          p.clickPath = [];
          p.stopBeforeCombat = false;
          p.moving = false;
          sendJson(p.ws, { type: 'path_preview', path: [] });
          break;
        }

        case 'clear_target': {
          p.targetId = null;
          p.targetKind = null;
          p.autoAttack = false;
          p.chasePath = [];
          p.followSuspended = false;
          p.dirtySync = true;
          break;
        }

        case 'set_combat_options': {
          if (msg.chaseMode === 'follow' || msg.chaseMode === 'stand') {
            p.chaseMode = msg.chaseMode;
            if (msg.chaseMode === 'follow') {
              p.followSuspended = false;
              p.clickPath = [];
            } else {
              p.chasePath = [];
            }
          }
          if (typeof msg.autoTargetNext === 'boolean') {
            p.autoTargetNext = msg.autoTargetNext;
          }
          if (typeof msg.attackSpeedMult === 'number' && Number.isFinite(msg.attackSpeedMult)) {
            p.attackSpeedMult = Math.max(0.5, Math.min(2.0, msg.attackSpeedMult));
          }
          p.dirtySync = true;
          break;
        }

        case 'target': {
          const tid = typeof msg.targetId === 'string' ? msg.targetId : null;
          const kind = msg.targetKind === 'player' ? 'player' : msg.targetKind === 'monster' ? 'monster' : null;
          p.targetId = tid;
          p.targetKind = tid ? kind : null;
          p.chasePath = [];
          if (typeof msg.autoAttack === 'boolean') {
            p.autoAttack = Boolean(tid && msg.autoAttack);
          } else if (!tid) {
            p.autoAttack = false;
          } else {
            // When switching targets while auto-attacking, seamlessly continue auto-attack on the new target
            p.autoAttack = Boolean(tid && p.autoAttack);
          }
          if (p.autoAttack) {
            p.followSuspended = false;
            p.clickPath = [];
          }
          p.dirtySync = true;
          break;
        }

        case 'toggle_attack': {
          if (!p.targetId) {
            // Auto-select nearest living monster within 18m on same floor
            let best: ServerMonster | null = null;
            let bestD = 18;
            for (const m of monsters.values()) {
              if (m.state === 'dead' || m.floor !== p.floor) continue;
              const d = Math.hypot(m.x - p.x, m.z - p.z);
              if (d < bestD) {
                bestD = d;
                best = m;
              }
            }
            if (best) {
              p.targetId = best.id;
              p.targetKind = 'monster';
              p.autoAttack = true;
              p.followSuspended = false;
              p.clickPath = [];
            } else {
              sendSystemMessage(p, 'No monster nearby to target.', 'combat');
            }
          } else {
            p.autoAttack = !p.autoAttack;
            if (p.autoAttack) {
              p.followSuspended = false;
              p.clickPath = [];
            } else {
              p.chasePath = [];
            }
          }
          p.dirtySync = true;
          break;
        }

        case 'use_stairs': {
          const nowStair = Date.now();
          const portal = findStairPortalNear(p.x, p.z, p.floor, 4.2);
          if (!portal) {
            sendSystemMessage(p, 'Stand beside a staircase or cave ladder to change floors.', 'system');
            return;
          }
          if (nowStair - p.lastStairAt < 400) return;
          p.lastStairAt = nowStair;
          p.floor = portal.toFloor;
          const landing = snapToWalkable(
            isWalkableWorld(portal.exitX, portal.exitZ, portal.toFloor) ? portal.exitX : portal.toX,
            isWalkableWorld(portal.exitX, portal.exitZ, portal.toFloor) ? portal.exitZ : portal.toZ,
            portal.toFloor
          );
          p.x = landing.x;
          p.z = landing.z;
          p.moving = false;
          p.clickPath = [];
          p.chasePath = [];
          p.autoAttack = false;
          p.targetId = null;
          p.targetKind = null;
          p.char.floor = p.floor;
          p.char.posX = round2(p.x);
          p.char.posZ = round2(p.z);
          p.char.zone = getZoneAt(p.x, p.z, p.floor);
          p.dirtySync = true;
          sendJson(p.ws, { type: 'path_preview', path: [] });
          sendJson(p.ws, {
            type: 'floor_changed',
            floor: p.floor,
            x: p.char.posX,
            z: p.char.posZ,
            zone: p.char.zone,
            label: portal.label,
          });
          sendSystemMessage(
            p,
            portal.toFloor < 0
              ? `Descended stairs into ${portal.caveNetwork} (Floor ${portal.toFloor}).`
              : `Ascended stairs to ${portal.label} (Surface).`,
            'system'
          );
          syncSelfCharacter(p);
          break;
        }

        case 'ship_travel': {
          const nowShip = Date.now();
          if (p.floor !== 0) {
            sendSystemMessage(p, 'Return to the surface harbor before boarding a ship.', 'system');
            return;
          }
          const eldoriaCap = resolveNpcById('npc-captain-eldoria');
          const solisCap = resolveNpcById('npc-captain-solis');
          const aetherCap = resolveNpcById('npc-captain-aetherport');
          const frozenCap = resolveNpcById('npc-captain-frozen');
          const nearEldoriaCap = eldoriaCap && Math.hypot(eldoriaCap.x - p.x, eldoriaCap.z - p.z) <= 7.5;
          const nearSolisCap = solisCap && Math.hypot(solisCap.x - p.x, solisCap.z - p.z) <= 7.5;
          const nearAetherCap = aetherCap && Math.hypot(aetherCap.x - p.x, aetherCap.z - p.z) <= 7.5;
          const nearFrozenCap = frozenCap && Math.hypot(frozenCap.x - p.x, frozenCap.z - p.z) <= 7.5;
          const nearFiveCityCap = isNearAnyFiveCityNpcByBehavior(p, 'captain', 7.5);
          if (!nearEldoriaCap && !nearSolisCap && !nearAetherCap && !nearFrozenCap && !nearFiveCityCap) {
            sendSystemMessage(
              p,
              'Speak with a Harbor Captain (Eldoria, Port Solis, Aetherport, Frozen Harbor, Aurelion, Sylvaris, Azrakar, Frosthaven, or Dreadmoor) to board a galleon.',
              'system'
            );
            return;
          }
          if (p.combatLockUntil > nowShip) {
            const rem = Math.max(1, Math.ceil((p.combatLockUntil - nowShip) / 1000));
            sendSystemMessage(p, `Cannot board ship while in combat! Wait ${rem}s.`, 'combat');
            return;
          }
          const requestedDest = typeof msg.destination === 'string' ? msg.destination : '';
          const defaultDest = nearEldoriaCap
            ? 'port_solis'
            : nearSolisCap
            ? 'eldoria_harbor'
            : nearFrozenCap || nearFiveCityCap
            ? 'eldoria_harbor'
            : 'port_solis';
          const resolvedDest =
            requestedDest === 'eldoria_harbor' ||
            requestedDest === 'port_solis' ||
            requestedDest === 'aetherport' ||
            requestedDest === 'frozen_harbor' ||
            isFiveCityPortId(requestedDest)
              ? requestedDest
              : defaultDest;
          if ((resolvedDest === 'frozen_harbor' || isFiveCityPortId(resolvedDest)) && !isPlayerIceContinentPremium(p, nowShip)) {
            sendPremiumGateBlocked(
              p,
              isFiveCityPortId(resolvedDest)
                ? `${FIVE_CITIES_PORT_DESTINATIONS[resolvedDest].name} requires an active 30-day Premium Membership.`
                : undefined
            );
            return;
          }
          const fee = Math.max(0, Math.round(getWorldConfig().shipTravelFee ?? 100));
          if (p.char.gold < fee) {
            sendSystemMessage(p, `Not enough carried gold for passage (need ${fee} gp).`, 'system');
            return;
          }
          const destAnchor = isFiveCityPortId(resolvedDest)
            ? {
                x: FIVE_CITIES_PORT_DESTINATIONS[resolvedDest].x,
                z: FIVE_CITIES_PORT_DESTINATIONS[resolvedDest].z,
                destName: FIVE_CITIES_PORT_DESTINATIONS[resolvedDest].name,
              }
            : resolvedDest === 'frozen_harbor'
              ? { x: FROZEN_HARBOR_SPAWN.x, z: FROZEN_HARBOR_SPAWN.z, destName: 'Frozen Harbor Town' }
              : resolvedDest === 'aetherport'
              ? { x: 344, z: 1, destName: 'Aetherport Grand Harbor' }
              : resolvedDest === 'port_solis'
              ? { x: 147, z: 1, destName: 'Port Solis Harbor' }
              : { x: -117, z: -41, destName: 'Eldoria West Harbor' };
          const landing = snapToWalkable(destAnchor.x, destAnchor.z, 0);
          p.char.gold -= fee;
          p.floor = 0;
          p.x = landing.x;
          p.z = landing.z;
          p.moving = false;
          p.clickPath = [];
          p.chasePath = [];
          p.autoAttack = false;
          p.targetId = null;
          p.targetKind = null;
          p.char.floor = 0;
          p.char.posX = round2(p.x);
          p.char.posZ = round2(p.z);
          p.char.zone = getZoneAt(p.x, p.z, 0);
          checkPassiveQuestSteps(p);
          p.dirtySync = true;
          sendJson(p.ws, { type: 'path_preview', path: [] });
          sendJson(p.ws, {
            type: 'ship_traveled',
            destination: destAnchor.destName,
            fee,
            x: p.char.posX,
            z: p.char.posZ,
            floor: 0,
            zone: p.char.zone,
          });
          sendJson(p.ws, {
            type: 'floor_changed',
            floor: 0,
            x: p.char.posX,
            z: p.char.posZ,
            zone: p.char.zone,
            label: destAnchor.destName,
          });
          sendSystemMessage(
            p,
            `Sailed across the ocean to ${destAnchor.destName}${fee > 0 ? ` (${fee} gp fare)` : ' (Free Passage)'}!`,
            'system'
          );
          syncSelfCharacter(p);
          scheduleWorldPersist();
          break;
        }

        case 'cast_spell': {
          if (typeof msg.spellId === 'string') {
            executeCastSpell(p, msg.spellId);
            if (p.dirtySync) syncSelfCharacter(p);
          }
          break;
        }

        case 'corpse_open': {
          const bagId = typeof msg.bagId === 'string' ? msg.bagId : '';
          const bag = lootBags.get(bagId);
          if (!bag || normalizeFloor(bag.floor) !== p.floor) {
            sendJson(p.ws, { type: 'corpse_contents', bag: null });
            return;
          }
          if (Math.hypot(bag.x - p.x, bag.z - p.z) > 6.8) {
            sendSystemMessage(p, `Move closer to open ${bag.monsterName}'s corpse.`, 'combat');
            return;
          }
          sendJson(p.ws, { type: 'corpse_contents', bag });
          break;
        }

        case 'corpse_take_gold': {
          const bagId = typeof msg.bagId === 'string' ? msg.bagId : '';
          const bag = lootBags.get(bagId);
          if (!bag || normalizeFloor(bag.floor) !== p.floor || Math.hypot(bag.x - p.x, bag.z - p.z) > 6.8) return;
          if (bag.gold > 0) {
            const g = bag.gold;
            p.char.gold += g;
            bag.gold = 0;
            sendSystemMessage(p, `Collected ${g} gp from ${bag.monsterName}.`, 'combat');
            p.dirtySync = true;
          }
          if (bag.gold <= 0 && bag.items.length === 0) {
            lootBags.delete(bagId);
            broadcast({ type: 'loot_remove', bagId });
            sendJson(p.ws, { type: 'corpse_contents', bag: null });
          } else {
            broadcast({ type: 'loot_update', bag });
            sendJson(p.ws, { type: 'corpse_contents', bag });
          }
          scheduleWorldPersist();
          break;
        }

        case 'corpse_take_item': {
          const bagId = typeof msg.bagId === 'string' ? msg.bagId : '';
          const index = Number(msg.index);
          const bag = lootBags.get(bagId);
          if (!bag || normalizeFloor(bag.floor) !== p.floor || Math.hypot(bag.x - p.x, bag.z - p.z) > 6.8) return;
          if (!Number.isInteger(index) || index < 0 || index >= bag.items.length) return;
          const it = bag.items[index];
          if (!canCarryAdditionalWeight(p.char, it.itemId, it.qty)) {
            sendSystemMessage(p, `Too heavy! Not enough Capacity for ${ITEMS[it.itemId]?.name || it.itemId}.`, 'combat');
            return;
          }
          // Atomic remove before insert so simultaneous multi-client clicks cannot duplicate
          bag.items.splice(index, 1);
          if (!addItemToBackpack(p.char, it.itemId, it.qty, false, it.uid)) {
            bag.items.splice(index, 0, it);
            sendSystemMessage(p, 'Backpack is full!', 'combat');
            return;
          }
          bag.hasRare = bag.items.some((x) => isHighRarity(ITEMS[x.itemId]?.rarity));
          sendSystemMessage(p, `Looted ${it.qty}x ${ITEMS[it.itemId]?.name || it.itemId}.`, 'combat');
          checkPassiveQuestSteps(p);
          p.dirtySync = true;
          if (bag.gold <= 0 && bag.items.length === 0) {
            lootBags.delete(bagId);
            broadcast({ type: 'loot_remove', bagId });
            sendJson(p.ws, { type: 'corpse_contents', bag: null });
          } else {
            broadcast({ type: 'loot_update', bag });
            sendJson(p.ws, { type: 'corpse_contents', bag });
          }
          scheduleWorldPersist();
          break;
        }

        case 'corpse_take_all':
        case 'loot_pickup': {
          const bagId = typeof msg.bagId === 'string' ? msg.bagId : '';
          const bag = lootBags.get(bagId);
          if (!bag || normalizeFloor(bag.floor) !== p.floor) return;
          if (Math.hypot(bag.x - p.x, bag.z - p.z) > 6.8) {
            sendSystemMessage(p, 'Move closer to pick that up.', 'combat');
            return;
          }
          const originalItems = bag.items.splice(0, bag.items.length);
          const collectedNames: string[] = [];
          if (bag.gold > 0) {
            p.char.gold += bag.gold;
            collectedNames.push(`${bag.gold} gp`);
            bag.gold = 0;
          }
          const remaining: WorldLootItem[] = [];
          let capBlocked = false;
          for (const it of originalItems) {
            if (!canCarryAdditionalWeight(p.char, it.itemId, it.qty)) {
              capBlocked = true;
              remaining.push(it);
              continue;
            }
            if (addItemToBackpack(p.char, it.itemId, it.qty, false, it.uid)) {
              const label = ITEMS[it.itemId]?.name || it.itemId;
              collectedNames.push(it.qty > 1 ? `${it.qty}x ${label}` : label);
            } else {
              remaining.push(it);
            }
          }
          bag.items = remaining;
          bag.hasRare = bag.items.some((x) => isHighRarity(ITEMS[x.itemId]?.rarity));

          if (bag.gold <= 0 && bag.items.length === 0) {
            lootBags.delete(bagId);
            broadcast({ type: 'loot_remove', bagId });
            sendJson(p.ws, { type: 'corpse_contents', bag: null });
          } else {
            broadcast({ type: 'loot_update', bag });
            sendJson(p.ws, { type: 'corpse_contents', bag });
          }
          const verb = bag.isDroppedItem ? 'Picked up' : `Looted ${bag.monsterName}:`;
          sendSystemMessage(
            p,
            `${verb} ${collectedNames.join(', ') || 'nothing'}.${capBlocked ? ' Some items left behind (Capacity limit).' : ''}`,
            'combat'
          );
          checkPassiveQuestSteps(p);
          p.dirtySync = true;
          scheduleWorldPersist();
          break;
        }

        case 'loot_equip': {
          const bagId = typeof msg.bagId === 'string' ? msg.bagId : '';
          const rawTargetSlot =
            typeof msg.targetSlot === 'string' ? (msg.targetSlot as EquipSlot) : undefined;
          const bag = lootBags.get(bagId);
          if (!bag || normalizeFloor(bag.floor) !== p.floor) return;
          if (Math.hypot(bag.x - p.x, bag.z - p.z) > 6.8) {
            sendSystemMessage(p, 'Move closer to equip that.', 'combat');
            return;
          }
          if (!bag.items.length) return;
          const groundItem = bag.items[0];
          const equipUids = getOrInitEquipUids(p.id, p.char);
          const result = equipGroundItem(p.char, {
            item: groundItem,
            equipUids,
            genId: nextId,
            targetSlot: rawTargetSlot,
          });
          for (const m of result.messages) {
            sendSystemMessage(p, m, 'system');
          }
          if (!result.changed) return;

          groundItem.qty -= result.consumedQty;
          if (groundItem.qty <= 0) {
            bag.items.shift();
          }
          bag.droppedItemId = bag.items[0]?.itemId;
          bag.hasRare = bag.items.some((x) => isHighRarity(ITEMS[x.itemId]?.rarity));
          if (bag.gold <= 0 && bag.items.length === 0) {
            lootBags.delete(bagId);
            broadcast({ type: 'loot_remove', bagId });
            sendJson(p.ws, { type: 'corpse_contents', bag: null });
          } else {
            broadcast({ type: 'loot_update', bag });
            sendJson(p.ws, { type: 'corpse_contents', bag });
          }
          checkPassiveQuestSteps(p);
          p.dirtySync = true;
          scheduleWorldPersist();
          break;
        }

        case 'loot_move': {
          const bagId = typeof msg.bagId === 'string' ? msg.bagId : '';
          const bag = lootBags.get(bagId);
          if (!bag || normalizeFloor(bag.floor) !== p.floor) return;
          const rawTargetX = Number(msg.targetX);
          const rawTargetZ = Number(msg.targetZ);
          const placement = validateGroundTilePlacement({
            playerX: p.x,
            playerZ: p.z,
            floor: p.floor,
            targetX: rawTargetX,
            targetZ: rawTargetZ,
            sourceX: bag.x,
            sourceZ: bag.z,
            isPlayerCorpse: Boolean(bag.isPlayerCorpse),
          });
          if (!placement.valid) {
            sendSystemMessage(p, placement.reason || 'Cannot move that item there.', 'system');
            return;
          }
          const now = Date.now();
          bag.x = placement.x;
          bag.z = placement.z;
          bag.persistenceState = 'persistent';
          bag.isDecorated = true;
          bag.expiresAt = now + GROUND_ITEM_DECORATED_TTL_MS;
          scheduleWorldPersist();
          broadcast({ type: 'loot_update', bag });
          break;
        }

        case 'equip_item':
        case 'use_item': {
          const uid = typeof msg.uid === 'string' ? msg.uid : '';
          if (isItemTradeLocked(p.id, uid)) {
            sendSystemMessage(p, 'Cannot use or equip an item locked in an active trade.', 'system');
            return;
          }
          const idx = p.char.backpack.findIndex((s) => s.uid === uid);
          if (idx === -1) return;
          const slot = p.char.backpack[idx];
          const def = ITEMS[slot.itemId];
          if (!def) return;

          if (msg.type === 'use_item' && def.id === 'fishing_rod') {
            const now = Date.now();
            if (now - p.lastFishAt < 2200) return;
            let nearWater = false;
            for (let dx = -6; dx <= 6 && !nearWater; dx += 2) {
              for (let dz = -6; dz <= 6; dz += 2) {
                if (Math.hypot(dx, dz) <= 6.5 && getTileAtWorld(p.x + dx, p.z + dz, p.floor).kind === 'water') {
                  nearWater = true;
                  break;
                }
              }
            }
            if (!nearWater) {
              sendSystemMessage(p, 'Move closer to a river, sea pier, moat, or fountain to fish.', 'system');
              return;
            }
            p.lastFishAt = now;
            advanceSkill(p, 'fishing', 1);
            const fishLvl = p.char.skills.fishing?.level ?? 10;
            const catchChance = Math.min(0.88, 0.42 + (fishLvl - 10) * 0.015);
            if (Math.random() <= catchChance) {
              const catchId = fishLvl >= 13 && Math.random() < 0.1 ? 'golden_fish' : 'fish';
              if (addItemToBackpack(p.char, catchId, 1)) {
                sendSystemMessage(p, `You reeled in a ${ITEMS[catchId].name}!`, 'system');
              } else {
                sendSystemMessage(p, `You hooked a ${ITEMS[catchId].name}, but lacked Capacity/Backpack space.`, 'system');
              }
            } else {
              sendSystemMessage(p, 'You cast your line into the water... a nibble, but nothing bit.', 'system');
            }
            p.dirtySync = true;
            break;
          }

          if (msg.type === 'use_item' && isFoodItem(def)) {
            const now = Date.now();
            if (now - p.lastFoodAt < 250) {
              return;
            }
            p.lastFoodAt = now;
            const eatRes = eatFoodItem(getEffectiveFeedSeconds(p.char), def);
            if (!eatRes.ok) {
              sendSystemMessage(p, eatRes.message, 'system');
              return;
            }
            p.char.feedSeconds = eatRes.nextFeedSeconds;
            slot.qty -= 1;
            if (slot.qty <= 0) p.char.backpack.splice(idx, 1);
            pendingEffects.push({
              id: nextId('fx'),
              kind: 'heal',
              floor: p.floor,
              fromX: p.x,
              fromZ: p.z,
              toX: p.x,
              toZ: p.z,
              element: 'heal',
              amount: eatRes.addedSec,
              text: `+${formatFeedDuration(eatRes.addedSec)} Fed`,
              targetId: p.id,
            });
            sendSystemMessage(
              p,
              `You eat ${def.name} (${formatFeedDuration(eatRes.nextFeedSeconds)} fed).`,
              'system'
            );
            for (const qDef of QUESTS) {
              const prog = normalizeQuestProgress(qDef, p.char.quests[qDef.id]);
              p.char.quests[qDef.id] = prog;
              if (prog.status !== 'in_progress' || prog.claimed) continue;
              const step = qDef.steps[prog.stepIndex];
              if (step && step.type === 'use_item' && step.targetItemId === def.id) {
                advanceActiveQuestStep(p, qDef, 1);
              }
            }
            p.dirtySync = true;
          } else if (msg.type === 'use_item' && def.category === 'potion') {
            if (def.minLevel && p.char.level < def.minLevel) {
              sendSystemMessage(p, `${def.name} requires Level ${def.minLevel} to use.`, 'combat');
              return;
            }
            const now = Date.now();
            if (now - p.lastPotionAt < 900) {
              return;
            }
            p.lastPotionAt = now;
            if (def.healHp) {
              p.char.hp = Math.min(p.char.maxHp, p.char.hp + def.healHp);
              pendingEffects.push({
                id: nextId('fx'),
                kind: 'heal',
                floor: p.floor,
                fromX: p.x,
                fromZ: p.z,
                toX: p.x,
                toZ: p.z,
                element: 'heal',
                amount: def.healHp,
                text: `+${def.healHp} HP`,
                targetId: p.id,
              });
            }
            if (def.healMp) {
              p.char.mp = Math.min(p.char.maxMp, p.char.mp + def.healMp);
              pendingEffects.push({
                id: nextId('fx'),
                kind: 'heal',
                floor: p.floor,
                fromX: p.x,
                fromZ: p.z,
                toX: p.x,
                toZ: p.z,
                element: 'energy',
                amount: def.healMp,
                text: `+${def.healMp} MP`,
                targetId: p.id,
              });
            }
            slot.qty -= 1;
            if (slot.qty <= 0) p.char.backpack.splice(idx, 1);
            for (const qDef of QUESTS) {
              const prog = normalizeQuestProgress(qDef, p.char.quests[qDef.id]);
              p.char.quests[qDef.id] = prog;
              if (prog.status !== 'in_progress' || prog.claimed) continue;
              const step = qDef.steps[prog.stepIndex];
              if (step && step.type === 'use_item' && step.targetItemId === def.id) {
                advanceActiveQuestStep(p, qDef, 1);
              }
            }
            p.dirtySync = true;
          } else if (def.slot || msg.type === 'equip_item') {
            const equipUids = getOrInitEquipUids(p.id, p.char);
            const rawTargetSlot =
              msg.type === 'equip_item' && typeof msg.targetSlot === 'string'
                ? (msg.targetSlot as EquipSlot)
                : undefined;
            const result = equipBackpackItem(p.char, {
              backpackIdx: idx,
              equipUids,
              genId: nextId,
              targetSlot: rawTargetSlot,
            });
            for (const m of result.messages) {
              sendSystemMessage(p, m, 'system');
            }
            if (result.changed) {
              p.dirtySync = true;
            }
          }
          break;
        }

        case 'eat_food': {
          const now = Date.now();
          if (now - p.lastFoodAt < 250) {
            return;
          }
          const reqUid = typeof msg.uid === 'string' ? msg.uid : '';
          let targetIdx = -1;
          if (reqUid) {
            targetIdx = p.char.backpack.findIndex((s) => s.uid === reqUid);
          } else {
            const picked = pickQuickEatSlot(p.char.backpack, getEffectiveFeedSeconds(p.char));
            targetIdx = picked ? picked.index : -1;
          }
          if (targetIdx === -1) {
            sendSystemMessage(p, 'You have no food in your backpack.', 'system');
            return;
          }
          const slot = p.char.backpack[targetIdx];
          const def = ITEMS[slot.itemId];
          const eatRes = eatFoodItem(getEffectiveFeedSeconds(p.char), def);
          if (!eatRes.ok) {
            sendSystemMessage(p, eatRes.message, 'system');
            return;
          }
          p.lastFoodAt = now;
          p.char.feedSeconds = eatRes.nextFeedSeconds;
          slot.qty -= 1;
          if (slot.qty <= 0) p.char.backpack.splice(targetIdx, 1);
          pendingEffects.push({
            id: nextId('fx'),
            kind: 'heal',
            floor: p.floor,
            fromX: p.x,
            fromZ: p.z,
            toX: p.x,
            toZ: p.z,
            element: 'heal',
            amount: eatRes.addedSec,
            text: `+${formatFeedDuration(eatRes.addedSec)} Fed`,
            targetId: p.id,
          });
          sendSystemMessage(
            p,
            `You eat ${def.name} (${formatFeedDuration(eatRes.nextFeedSeconds)} fed).`,
            'system'
          );
          for (const qDef of QUESTS) {
            const prog = normalizeQuestProgress(qDef, p.char.quests[qDef.id]);
            p.char.quests[qDef.id] = prog;
            if (prog.status !== 'in_progress' || prog.claimed) continue;
            const step = qDef.steps[prog.stepIndex];
            if (step && step.type === 'use_item' && step.targetItemId === def.id) {
              advanceActiveQuestStep(p, qDef, 1);
            }
          }
          p.dirtySync = true;
          break;
        }

        case 'unequip_slot': {
          const slotName = msg.slot as EquipSlot;
          const equipUids = getOrInitEquipUids(p.id, p.char);
          const result = unequipEquipmentSlot(p.char, {
            slotName,
            equipUids,
            genId: nextId,
          });
          for (const m of result.messages) {
            sendSystemMessage(p, m, 'system');
          }
          if (result.changed) {
            p.dirtySync = true;
          }
          break;
        }

        case 'split_stack': {
          const uid = typeof msg.uid === 'string' ? msg.uid : '';
          const reqQty = msg.qty !== undefined ? Number(msg.qty) : undefined;
          const result = splitBackpackStack(p.char, {
            uid,
            qty: reqQty,
            genId: nextId,
            isTradeLocked: (targetUid) => isItemTradeLocked(p.id, targetUid),
          });
          for (const m of result.messages) {
            sendSystemMessage(p, m, 'system');
          }
          if (result.changed) {
            p.dirtySync = true;
          }
          break;
        }

        case 'move_backpack_slot': {
          const fromUid = typeof msg.fromUid === 'string' ? msg.fromUid : '';
          const toUid = typeof msg.toUid === 'string' ? msg.toUid : undefined;
          const toIndex = msg.toIndex !== undefined ? Number(msg.toIndex) : undefined;
          const result = moveBackpackSlot(p.char, {
            fromUid,
            toUid,
            toIndex,
            isTradeLocked: (targetUid) => isItemTradeLocked(p.id, targetUid),
          });
          for (const m of result.messages) {
            sendSystemMessage(p, m, 'system');
          }
          if (result.changed) {
            p.dirtySync = true;
          }
          break;
        }

        case 'drop_item': {
          const source = msg.source === 'equip' ? 'equip' : 'backpack';
          let dropItemId = '';
          let dropQty = 1;
          let instanceUid = '';

          if (source === 'equip') {
            const slotName = msg.slot as EquipSlot;
            if (!VALID_EQUIP_SLOTS.includes(slotName)) return;
            const eqId = p.char.equipment[slotName];
            if (!eqId) return;
            const def = ITEMS[eqId];
            if (!def) return;
            if (def.droppable === false) {
              sendSystemMessage(p, `${def.name} cannot be dropped.`, 'system');
              return;
            }
            if (slotName === 'backpack' && p.char.backpack.length > 12) {
              sendSystemMessage(p, 'Store or drop items so 12 or fewer slots are used before dropping your Backpack.', 'system');
              return;
            }
            const equipUids = getOrInitEquipUids(p.id, p.char);
            instanceUid = equipUids[slotName] || nextId('inst');
            dropItemId = def.id;
            dropQty = slotName === 'ammo' ? Math.max(1, p.char.ammoCount || 1) : 1;
            delete p.char.equipment[slotName];
            delete equipUids[slotName];
            if (slotName === 'ammo') p.char.ammoCount = 0;
          } else {
            const uid = typeof msg.uid === 'string' ? msg.uid : '';
            if (isItemTradeLocked(p.id, uid)) {
              sendSystemMessage(p, 'Cannot drop an item locked in an active trade.', 'system');
              return;
            }
            const idx = p.char.backpack.findIndex((s) => s.uid === uid);
            if (idx === -1) return;
            const slot = p.char.backpack[idx];
            const def = ITEMS[slot.itemId];
            if (!def) return;
            if (def.droppable === false) {
              sendSystemMessage(p, `${def.name} cannot be dropped.`, 'system');
              return;
            }
            const reqQty = msg.qty !== undefined ? Math.floor(Number(msg.qty)) : 1;
            dropQty = Math.max(1, Math.min(slot.qty, Number.isFinite(reqQty) ? reqQty : 1));
            instanceUid = dropQty === slot.qty ? slot.uid : nextId('inst');
            slot.qty -= dropQty;
            if (slot.qty <= 0) p.char.backpack.splice(idx, 1);
            dropItemId = def.id;
          }

          const def = ITEMS[dropItemId];
          if (!def) return;
          const hasExplicitTarget =
            msg.targetX !== undefined &&
            msg.targetZ !== undefined &&
            Number.isFinite(Number(msg.targetX)) &&
            Number.isFinite(Number(msg.targetZ));
          let dropPos = snapToWalkable(
            p.x + (Math.random() - 0.5) * 0.9,
            p.z + (Math.random() - 0.5) * 0.9,
            p.floor
          );
          let isDecorated = false;
          if (hasExplicitTarget) {
            const placement = validateGroundTilePlacement({
              playerX: p.x,
              playerZ: p.z,
              floor: p.floor,
              targetX: Number(msg.targetX),
              targetZ: Number(msg.targetZ),
            });
            if (placement.valid) {
              dropPos = { x: placement.x, z: placement.z };
              isDecorated = true;
            }
          }
          const now = Date.now();
          const highRarity = isHighRarity(def.rarity);
          const ttlMs = isDecorated
            ? GROUND_ITEM_DECORATED_TTL_MS
            : def.rarity === 'legendary' || def.rarity === 'epic'
            ? 1_800_000
            : def.rarity === 'rare'
            ? 900_000
            : 300_000;
          const dropBag: WorldLootBag = {
            id: nextId('drop'),
            x: Number(dropPos.x.toFixed(2)),
            z: Number(dropPos.z.toFixed(2)),
            floor: p.floor,
            gold: 0,
            items: [{ uid: instanceUid, itemId: def.id, qty: dropQty }],
            monsterName: def.name,
            ownerId: null,
            createdAt: now,
            expiresAt: now + ttlMs,
            hasRare: highRarity,
            isDroppedItem: true,
            isDecorated: isDecorated || undefined,
            droppedItemId: def.id,
            droppedByName: p.char.name,
            persistenceState: isDecorated || highRarity ? 'persistent' : 'ephemeral',
          };
          lootBags.set(dropBag.id, dropBag);
          scheduleWorldPersist();
          broadcast({ type: 'loot_spawn', bag: dropBag });
          sendSystemMessage(p, `Dropped ${dropQty}x ${def.name} onto the ground.`, 'system');
          p.dirtySync = true;
          break;
        }

        case 'shop_buy': {
          const itemId = typeof msg.itemId === 'string' ? msg.itemId : '';
          const def = ITEMS[itemId];
          if (!def) return;
          const shopBlockReason = getShopRejectionReason(itemId);
          if (shopBlockReason) {
            sendSystemMessage(p, shopBlockReason, 'system');
            return;
          }
          if (def.category === 'potion' && !isFoodItem(def) && def.minLevel && p.char.level < def.minLevel) {
            sendSystemMessage(p, `${def.name} requires Level ${def.minLevel} to purchase.`, 'system');
            return;
          }
          const maxBatch = def.stackable ? 100 : 10;
          const qty = Math.max(1, Math.min(maxBatch, Math.floor(Number(msg.qty) || 1)));
          const cost = def.price * qty;
          if (p.char.gold < cost) {
            sendSystemMessage(p, `Not enough gold (need ${cost} gp).`, 'system');
            return;
          }
          if (!canCarryAdditionalWeight(p.char, itemId, qty)) {
            sendSystemMessage(p, `Too heavy! ${def.name} exceeds your Capacity (${getMaxCapacity(p.char.vocation, p.char.level)} oz).`, 'system');
            return;
          }
          if (!addItemToBackpack(p.char, itemId, qty)) {
            sendSystemMessage(p, `Backpack is full (${getMaxBackpackSlots(p.char)} slots)!`, 'system');
            return;
          }
          p.char.gold -= cost;
          sendSystemMessage(p, `Purchased ${qty}x ${def.name} for ${cost} gp.`, 'system');
          p.dirtySync = true;
          savedSessions.set(p.id, cloneCharacterData(p.char));
          scheduleWorldPersist();
          break;
        }

        case 'shop_sell_all_junk': {
          let totalGold = 0;
          let totalCount = 0;
          const remainingSlots: typeof p.char.backpack = [];
          for (const slot of p.char.backpack) {
            if (isItemTradeLocked(p.id, slot.uid)) {
              remainingSlots.push(slot);
              continue;
            }
            const def = ITEMS[slot.itemId];
            if (def && isJunkItem(def) && canSellInventoryItem(def).allowed) {
              const count = Math.max(1, slot.qty);
              const sellPrice = getItemSellValue(def) * count;
              totalGold += sellPrice;
              totalCount += count;
            } else {
              remainingSlots.push(slot);
            }
          }
          if (totalCount > 0) {
            p.char.backpack = remainingSlots;
            p.char.gold += totalGold;
            sendSystemMessage(
              p,
              `Sold all junk (${totalCount} item${totalCount > 1 ? 's' : ''}) to merchant for ${totalGold} gp.`,
              'system'
            );
            p.dirtySync = true;
            savedSessions.set(p.id, cloneCharacterData(p.char));
            scheduleWorldPersist();
          } else {
            sendSystemMessage(p, 'No sellable items in your backpack (tools, trophies, and protected items cannot be sold).', 'system');
          }
          break;
        }

        case 'shop_sell': {
          const sellToken =
            typeof msg.sellToken === 'string' && msg.sellToken.trim().length > 0 && msg.sellToken.length <= 64
              ? msg.sellToken.trim()
              : '';
          if (sellToken) {
            if (!p.recentSellTokens) p.recentSellTokens = [];
            if (p.recentSellTokens.includes(sellToken)) {
              return;
            }
          }
          const emitSellResult = (payload: Record<string, unknown>) => {
            sendJson(p.ws, { type: 'shop_sell_result', ...payload });
          };
          const recordSellToken = () => {
            if (!sellToken) return;
            if (!p.recentSellTokens) p.recentSellTokens = [];
            p.recentSellTokens.push(sellToken);
            if (p.recentSellTokens.length > 24) {
              p.recentSellTokens.shift();
            }
          };

          const rawQty = msg.qty;
          if (rawQty !== undefined && (typeof rawQty !== 'number' || !Number.isFinite(rawQty) || !Number.isInteger(rawQty) || rawQty < 1)) {
            sendSystemMessage(p, 'Invalid sell quantity.', 'system');
            emitSellResult({ ok: false, reason: 'Invalid sell quantity.' });
            return;
          }
          const requestedQty = typeof rawQty === 'number' ? rawQty : 1;

          const source = msg.source === 'equip' ? 'equip' : 'bag';
          const validEquipSlots: readonly EquipSlot[] = [
            'head',
            'armor',
            'legs',
            'boots',
            'weapon',
            'shield',
            'amulet',
            'ring',
            'backpack',
            'ammo',
          ];

          if (source === 'equip') {
            const slot = msg.slot as EquipSlot;
            if (!validEquipSlots.includes(slot)) {
              emitSellResult({ ok: false, reason: 'Invalid equipment slot.' });
              return;
            }
            const itemId = p.char.equipment[slot];
            if (!itemId) {
              emitSellResult({ ok: false, reason: 'No item equipped in that slot.' });
              return;
            }
            const equipUids = getOrInitEquipUids(p.id, p.char);
            const equippedUid = equipUids[slot];
            if (typeof msg.uid === 'string' && msg.uid && equippedUid && msg.uid !== equippedUid) {
              sendSystemMessage(p, 'Equipped item changed — sale canceled safely.', 'system');
              emitSellResult({ ok: false, reason: 'Equipped item changed.' });
              return;
            }
            if (equippedUid && isItemTradeLocked(p.id, equippedUid)) {
              sendSystemMessage(p, 'Cannot sell an item locked in an active trade.', 'system');
              emitSellResult({ ok: false, reason: 'Item is locked in an active trade.' });
              return;
            }
            if (slot === 'backpack' && p.char.backpack.length > 0) {
              const reason = 'Empty your backpack before selling it.';
              sendSystemMessage(p, `Cannot sell equipped backpack: ${reason}`, 'system');
              emitSellResult({ ok: false, reason });
              return;
            }
            const def = ITEMS[itemId];
            if (!def) {
              emitSellResult({ ok: false, reason: 'Unknown item.' });
              return;
            }
            const sellCheck = canSellInventoryItem(def);
            if (!sellCheck.allowed) {
              const reason = sellCheck.reason || 'This item cannot be sold.';
              sendSystemMessage(p, `Cannot sell ${def.name}: ${reason}`, 'system');
              emitSellResult({ ok: false, reason });
              return;
            }
            const unitPrice = Math.floor(getItemSellValue(def));
            if (unitPrice <= 0) {
              const reason = 'Item has no vendor value.';
              sendSystemMessage(p, `Cannot sell ${def.name}: ${reason}`, 'system');
              emitSellResult({ ok: false, reason });
              return;
            }
            const maxEquipQty = slot === 'ammo' ? Math.max(1, p.char.ammoCount ?? 1) : 1;
            const qtyToSell = Math.min(requestedQty, maxEquipQty);
            const sellPrice = unitPrice * qtyToSell;

            // Synchronous atomic removal prevents double-sale / duplication exploits
            recordSellToken();
            if (slot === 'ammo' && maxEquipQty > qtyToSell) {
              p.char.ammoCount = maxEquipQty - qtyToSell;
            } else {
              delete p.char.equipment[slot];
              delete equipUids[slot];
              if (slot === 'ammo') p.char.ammoCount = 0;
            }
            p.char.gold += sellPrice;
            sendSystemMessage(
              p,
              `Unequipped and sold ${def.name}${qtyToSell > 1 ? ` x${qtyToSell}` : ''} for ${sellPrice} gp.`,
              'system'
            );
            emitSellResult({
              ok: true,
              source: 'equip',
              slot,
              itemId: def.id,
              name: def.name,
              qty: qtyToSell,
              goldEarned: sellPrice,
            });
            p.dirtySync = true;
            savedSessions.set(p.id, cloneCharacterData(p.char));
            scheduleWorldPersist();
            break;
          }

          const uid = typeof msg.uid === 'string' ? msg.uid : '';
          if (!uid) {
            emitSellResult({ ok: false, reason: 'Missing item reference.' });
            return;
          }
          if (isItemTradeLocked(p.id, uid)) {
            sendSystemMessage(p, 'Cannot sell an item locked in an active trade.', 'system');
            emitSellResult({ ok: false, reason: 'Item is locked in an active trade.' });
            return;
          }
          const idx = p.char.backpack.findIndex((s) => s.uid === uid);
          if (idx === -1) {
            emitSellResult({ ok: false, reason: 'Item is no longer in your backpack.' });
            return;
          }
          const slot = p.char.backpack[idx];
          const def = ITEMS[slot.itemId];
          if (!def) {
            emitSellResult({ ok: false, reason: 'Unknown item.' });
            return;
          }
          const sellCheck = canSellInventoryItem(def);
          if (!sellCheck.allowed) {
            const reason = sellCheck.reason || 'This item cannot be sold.';
            sendSystemMessage(p, `Cannot sell ${def.name}: ${reason}`, 'system');
            emitSellResult({ ok: false, reason });
            return;
          }
          const unitPrice = Math.floor(getItemSellValue(def));
          if (unitPrice <= 0) {
            const reason = 'Item has no vendor value.';
            sendSystemMessage(p, `Cannot sell ${def.name}: ${reason}`, 'system');
            emitSellResult({ ok: false, reason });
            return;
          }
          const qtyToSell = Math.min(requestedQty, Math.max(1, slot.qty));
          const sellPrice = unitPrice * qtyToSell;

          // Synchronous atomic removal prevents double-sale / duplication exploits
          recordSellToken();
          slot.qty -= qtyToSell;
          if (slot.qty <= 0) p.char.backpack.splice(idx, 1);
          p.char.gold += sellPrice;
          sendSystemMessage(p, `Sold ${def.name}${qtyToSell > 1 ? ` x${qtyToSell}` : ''} for ${sellPrice} gp.`, 'system');
          emitSellResult({
            ok: true,
            source: 'bag',
            itemId: def.id,
            name: def.name,
            qty: qtyToSell,
            goldEarned: sellPrice,
          });
          p.dirtySync = true;
          savedSessions.set(p.id, cloneCharacterData(p.char));
          scheduleWorldPersist();
          break;
        }

        case 'accept_quest': {
          const qid = typeof msg.questId === 'string' ? msg.questId : '';
          const qDef = QUESTS.find((q) => q.id === qid);
          if (!qDef) {
            sendJson(p.ws, { type: 'quest_error', reason: 'unknown_quest', questId: qid });
            return;
          }
          const prog = normalizeQuestProgress(qDef, p.char.quests[qid]);
          p.char.quests[qid] = prog;
          if (prog.status !== 'available' || prog.claimed) {
            sendJson(p.ws, { type: 'quest_error', reason: 'already_started_or_completed', questId: qid });
            return;
          }
          if (p.char.level < qDef.minLevel) {
            sendJson(p.ws, { type: 'quest_error', reason: 'level_too_low', questId: qid, minLevel: qDef.minLevel });
            sendSystemMessage(p, `Requires Level ${qDef.minLevel} to start ${qDef.title}.`, 'system');
            return;
          }
          prog.status = 'in_progress';
          prog.stepIndex = 0;
          prog.stepProgress = 0;
          const firstStep = qDef.steps[0];
          sendSystemMessage(p, `Quest started: ${qDef.title} — ${firstStep.instruction}`, 'system');
          // If player is already standing right beside the giver NPC, auto-complete opening talk step
          if (firstStep && firstStep.type === 'talk_to_npc' && firstStep.targetNpcId) {
            const npc = resolveNpcById(firstStep.targetNpcId);
            if (npc && npc.floor === p.floor && Math.hypot(npc.x - p.x, npc.z - p.z) <= 6.8) {
              advanceActiveQuestStep(p, qDef, 1);
            }
          }
          checkPassiveQuestSteps(p);
          p.dirtySync = true;
          savedSessions.set(p.id, cloneCharacterData(p.char));
          scheduleWorldPersist();
          break;
        }

        case 'npc_interact': {
          const rawNpcId = typeof msg.npcId === 'string' ? msg.npcId : '';
          handleNpcInteract(p, rawNpcId);
          break;
        }

        case 'npc_dialogue': {
          const rawNpcId = typeof msg.npcId === 'string' ? msg.npcId : '';
          const kw = String(msg.keyword || 'hi').trim().toLowerCase();
          const npc = resolveNpcById(rawNpcId);
          if (!npc) return;
          if (npc.floor !== p.floor) {
            sendSystemMessage(p, `${npc.name} is on another floor.`, 'system');
            return;
          }
          const dist = Math.hypot(npc.x - p.x, npc.z - p.z);
          if (dist > 7.2) {
            sendSystemMessage(p, `Walk closer to ${npc.name} (${Math.round(dist)}m away).`, 'system');
            return;
          }

          if (
            kw === 'hi' ||
            kw === 'hello' ||
            kw === 'quests' ||
            kw === 'quest' ||
            kw === 'mission' ||
            kw === 'sail' ||
            kw === 'ship'
          ) {
            handleNpcInteract(p, npc.id);
          }

          const blessingCost = 150 + (p.char.blessings || 0) * 150;
          const shipFee = Math.max(0, Math.round(getWorldConfig().shipTravelFee ?? 100));
          let reply = '';
          let keywords: string[] = [];
          let actionHint: NpcDialoguePacket['actionHint'];
          let isShipCaptain = false;
          let shipDestination: string | undefined;
          let shipDestinationName: string | undefined;
          let shipDestinations: NpcDialoguePacket['shipDestinations'];

          if (isPracticeDummyId(npc.id)) {
            keywords = ['hi', 'train', 'shield', 'bye'];
            const nowMs = Date.now();
            const distToDummy = Math.hypot(npc.x - p.x, npc.z - p.z);
            if (kw === 'bye') {
              reply = 'Keep your stance sharp and your guard high.';
            } else if (kw.includes('train') || kw.includes('strike') || kw.includes('hit') || kw.includes('shield') || kw.includes('block')) {
              if (!isInSafeZone(p.x, p.z, p.floor)) {
                reply = 'Move inside the city training yard to practice safely.';
              } else if (distToDummy > SKILL_RATE_LIMITS.dummyMaxRange) {
                reply = 'Step closer to the Training Dummy to strike it.';
              } else {
                const lastStrike = playerDummyCooldowns.get(p.id) || 0;
                const remainingMs = SKILL_RATE_LIMITS.dummyStrikeCooldownMs - (nowMs - lastStrike);
                if (remainingMs > 0) {
                  reply = `Steady! Catch your breath (${(remainingMs / 1000).toFixed(1)}s before next drill).`;
                } else {
                  playerDummyCooldowns.set(p.id, nowMs);
                  const practicingShield = kw.includes('shield') || kw.includes('block');
                  const weaponId = p.char.equipment?.weapon;
                  const weaponDef = weaponId ? ITEMS[weaponId] : undefined;
                  const trainSkill: SkillKey = practicingShield
                    ? 'shielding'
                    : weaponDef?.weaponSkill || 'sword';
                  const label = SKILL_LABELS[trainSkill] || trainSkill;
                  const bonus = formatSkillBonusLabel(p.char.vocation, trainSkill);
                  p.rotY = Math.atan2(npc.x - p.x, npc.z - p.z);
                  advanceSkill(p, trainSkill, SKILL_RATE_LIMITS.dummyTriesPerStrike, true);
                  const afterEntry = p.char.skills[trainSkill];
                  pendingEffects.push({
                    id: nextId('fx'),
                    kind: 'hit',
                    floor: p.floor,
                    fromX: p.x,
                    fromZ: p.z,
                    toX: npc.x,
                    toZ: npc.z,
                    element: practicingShield ? 'holy' : weaponDef?.element || 'physical',
                    text: practicingShield ? 'BLOCK!' : '+1 DRILL',
                  });
                  reply = `${practicingShield ? 'Solid parry!' : 'Clean strike!'} ${label} Lv.${afterEntry.level} (${Math.round(afterEntry.progress)}% · ${bonus.text}).`;
                }
              }
            } else {
              const weaponDef = p.char.equipment?.weapon ? ITEMS[p.char.equipment.weapon] : undefined;
              const activeSkill: SkillKey = weaponDef?.weaponSkill || 'sword';
              const activeLabel = SKILL_LABELS[activeSkill] || activeSkill;
              reply = `A sturdy padded ${npc.name}. Say "train" to practice ${activeLabel} with your equipped weapon, or "shield" to practice Shielding. (${SKILL_RATE_LIMITS.dummyStrikeCooldownMs / 1000}s drill cadence, zero danger.)`;
            }
          } else if (
            npc.id === 'npc-quest' ||
            npc.id === 'npc-solis-quest' ||
            npc.id === 'npc-aether-quest' ||
            npc.id === 'npc-egypt-quest' ||
            npc.id === 'npc-nile-anubis' ||
            npc.id === 'npc-nile-isis' ||
            npc.id === 'npc-road-healer' ||
            npc.id === 'npc-frozen-quest'
          ) {
            keywords = npc.id === 'npc-road-healer' ? ['hi', 'heal', 'road', 'bye'] : ['hi', 'quests', 'heal', 'blessings', 'bye'];
            if (kw.includes('heal') || kw.includes('cure')) {
              p.char.hp = p.char.maxHp;
              p.char.mp = p.char.maxMp;
              clearHarmfulConditions(p);
              p.dirtySync = true;
              reply =
                npc.id === 'npc-road-healer'
                  ? `Cool oasis spring water restores your strength, ${p.char.name}. Your wounds are healed and desert venoms purged.`
                  : npc.id === 'npc-nile-isis'
                  ? `Sacred waters of Isis soothe your spirit, ${p.char.name}. Your wounds are healed and ailments washed away.`
                  : npc.id === 'npc-nile-anubis'
                  ? `The Obsidian Scales turn death aside, ${p.char.name}. Your vitality is restored and curses lifted.`
                  : npc.id === 'npc-egypt-quest'
                  ? `The Sun's warmth restores you, ${p.char.name}. Your wounds are mended and desert poisons cleansed.`
                  : npc.id === 'npc-aether-quest'
                  ? `Radiant Aether restores your spirit, ${p.char.name}. Your wounds are mended and curses lifted.`
                  : npc.id === 'npc-solis-quest'
                  ? `Tides of Solis restore your vigor, ${p.char.name}. Your wounds are mended and ailments washed clean.`
                  : npc.id === 'npc-frozen-quest'
                  ? `Aurora's northern light mends your frostbite, ${p.char.name}. Your vitality is restored and chills purged.`
                  : `Light of Eldoria mend you, ${p.char.name}. Your wounds are healed and ailments cleansed.`;
            } else if (npc.id === 'npc-road-healer' && kw.includes('road')) {
              reply = 'Egypt lies northwest beyond the Scorpion Ravagers (Lv.60). Beware Khepri-Tar, Caravan Crusher, prowling just west of this oasis!';
            } else if (kw.includes('bless') && npc.id !== 'npc-road-healer') {
              if ((p.char.blessings || 0) >= 5) {
                reply = 'You already bear all 5 Sacred Blessings (0% item drop on death).';
              } else {
                reply = `You currently hold ${p.char.blessings || 0}/5 Sacred Blessings. Each blessing lowers XP, skill, and item loss upon death. Acquire the next blessing for ${blessingCost} gp?`;
              }
            } else if (kw === 'bye') {
              reply =
                npc.id === 'npc-road-healer'
                  ? 'Travel safe beneath the desert stars, wanderer.'
                  : npc.id === 'npc-nile-anubis'
                  ? 'Walk fearlessly into the tombs, warrior.'
                  : npc.id === 'npc-nile-isis'
                  ? 'May the Nile breeze cool your path across the sands.'
                  : npc.id === 'npc-egypt-quest'
                  ? 'Walk in sunlight, traveler. Egypt stands as your refuge in the north.'
                  : npc.id === 'npc-aether-quest'
                  ? 'May the Aether Beacon light your road beyond Darkwood.'
                  : npc.id === 'npc-solis-quest'
                  ? 'Fair winds and calm seas guide your blades, traveler.'
                  : npc.id === 'npc-frozen-quest'
                  ? 'May the Aurora keep the Rimepeak chill from your soul.'
                  : 'May steel and light keep watch over your travels, adventurer.';
            } else if (kw.includes('quest') || kw.includes('mission')) {
              reply =
                npc.id === 'npc-road-healer'
                  ? 'Seek High Priest Amenhotep in Egypt for caravan bounties. Rest here whenever the trail grows harsh!'
                  : npc.id === 'npc-nile-isis'
                  ? 'Check your Quest Log for "Pilgrimage of the Nile" — inspect Pharos Lighthouse and drive the scarabs back from the banks!'
                  : npc.id === 'npc-nile-anubis'
                  ? 'Open your Quest Log for "Trial of the Obsidian Jackal" — consult Arena Master Horus at the Sun Coliseum and defeat the Anubis Sentinels! Rumor also speaks of a secret jackal wall beneath our floors.'
                  : npc.id === 'npc-egypt-quest'
                  ? 'The caravan trail suffers Sunlit Scarabs and Desert Raiders. Check your Quest Log for "Caravan to Egypt" and "Dune Raider Bounty"!'
                  : npc.id === 'npc-aether-quest'
                  ? 'Beyond Aetherport\'s eastern gate lies Darkwood Forest, Stalker Shadow Wolves, Undead Knights at Oathbreaker Bastion, and the Ironcrown Warlord!'
                  : npc.id === 'npc-solis-quest'
                  ? 'Port Solis needs brave hunters against the Sand Crabs, Corsairs, and the Kraken of Solis Abyss. Check your Quest Log!'
                  : npc.id === 'npc-frozen-quest'
                  ? 'Frozen Harbor faces Glacial Ridge beasts, Rimepeak Liches, and the Frost Sovereign! Check your Quest Log for "Frozen Harbor Vanguard", "Rimepeak Delver", and "Fall of the Frost Sovereign"!'
                  : 'Check your Quest Log for active Eldoria assignments. Speak with me whenever a step directs you to Eldoria Temple.';
            } else {
              reply =
                npc.id === 'npc-road-healer'
                  ? `Rest in the shade of our oasis, ${p.char.name}. I am Nomad Elder Rashid — ask me to heal you or about the road ahead.`
                  : npc.id === 'npc-nile-isis'
                  ? `Grace of the Nile upon you, ${p.char.name}. I am High Priestess Neith of Isis Temple. Ask about quests, healing, or sacred blessings.`
                  : npc.id === 'npc-nile-anubis'
                  ? `Enter in reverence, ${p.char.name}. I am High Priest Setnakht of Anubis Temple. Ask about quests, healing, or sacred blessings.`
                  : npc.id === 'npc-egypt-quest'
                  ? `Blessings of the Sun upon you, ${p.char.name}. I am High Priest Amenhotep. Ask about quests, healing, or sacred blessings.`
                  : npc.id === 'npc-aether-quest'
                  ? `Welcome to Aetherport Grand Cathedral, ${p.char.name}. I am Archon Lyraen. Ask about Darkwood, healing, or sacred blessings.`
                  : npc.id === 'npc-solis-quest'
                  ? `Welcome to Port Solis Sanctuary, ${p.char.name}! I am Harbormaster Cassian. Ask about quests, healing, or sacred blessings.`
                  : npc.id === 'npc-frozen-quest'
                  ? `Walk warmly beneath the Aurora, ${p.char.name}. I am High Priestess Freya of Frozen Harbor Temple. Ask about quests, healing, or sacred blessings.`
                  : `Greetings, ${p.char.name}! I tend Eldoria Temple. Ask me about quests, healing, or blessings to shield your soul from death.`;
            }
          } else if (
            npc.id === 'npc-merchant' ||
            npc.id === 'npc-solis-merchant' ||
            npc.id === 'npc-aether-merchant' ||
            npc.id === 'npc-egypt-merchant' ||
            npc.id === 'npc-egypt-magic' ||
            npc.id === 'npc-egypt-food' ||
            npc.id === 'npc-nile-bazaar' ||
            npc.id === 'npc-road-trader' ||
            npc.id === 'npc-frozen-merchant'
          ) {
            keywords = ['hi', 'trade', 'fishing', 'quests', 'bye'];
            if (kw.includes('trade') || kw.includes('buy') || kw.includes('sell') || kw.includes('shop')) {
              actionHint = 'open_shop';
              reply =
                npc.id === 'npc-road-trader'
                  ? 'Fresh water, potions, rations, and sturdy trail tools for the Egypt road! Opening caravan supplies.'
                  : npc.id === 'npc-nile-bazaar'
                  ? 'Spices, silks, potions, and desert expedition tools from across Khem! Opening the Grand Bazaar stall.'
                  : npc.id === 'npc-aether-merchant'
                  ? 'Finest Aetherport armaments, supplies, and rare Darkwood wares! Opening the Grand Market stall.'
                  : npc.id === 'npc-solis-merchant'
                  ? 'Fine coastal staves, hunter bows, potions, and sea supplies! Opening Solis Bazaar wares for you.'
                  : npc.id === 'npc-frozen-merchant'
                  ? 'Fur-lined cloaks, Frost Shards, expedition potions, and Rimepeak gear! Opening Frostbind Armory.'
                  : 'Finest blades, potions, and fishing rods in Eldoria! Opening Armory wares for you.';
            } else if (kw.includes('fish')) {
              reply =
                npc.id === 'npc-road-trader'
                  ? 'A few desert eels and oasis fish swim in our pool, though the Nile Harbor up north is far richer!'
                  : npc.id === 'npc-nile-bazaar'
                  ? 'Fishermen along the Nile Harbor piers and Lotus Garden pools land prized river catch at dawn!'
                  : npc.id === 'npc-aether-merchant'
                  ? 'Aetherport\'s grand harbor piers and Grand Canal bridge teem with coastal catch — bring your Willow Fishing Rod!'
                  : npc.id === 'npc-solis-merchant'
                  ? 'Cast a Willow Fishing Rod off Port Solis Pier into the Azure Sea for Golden Fish and fresh trout!'
                  : npc.id === 'npc-frozen-merchant'
                  ? 'Ice anglers along Frozen Harbor Pier haul crisp cold-water trout from beneath the pack ice!'
                  : 'Take a Willow Fishing Rod to the Central Fountain, Bastion Moat, or Ember River! Fresh trout restore HP and Mana.';
            } else if (kw === 'bye') {
              reply = 'Coin well spent saves lives on the hunt!';
            } else {
              reply =
                npc.id === 'npc-road-trader'
                  ? `Well met at Caravan Rest Oasis, ${p.char.name}! I am Samira — say trade to restock potions and food before pushing north.`
                  : npc.id === 'npc-nile-bazaar'
                  ? `Step up to the Grand Bazaar carpets, ${p.char.name}! I am Relic Merchant Meret — say trade to browse potions and gear.`
                  : npc.id === 'npc-egypt-food'
                  ? `Fresh flatbread, meat, and desert provisions for the road, ${p.char.name}! Say trade to stock up.`
                  : npc.id === 'npc-egypt-magic'
                  ? `Potions, scrolls, and arcane supplies brewed in Egypt, ${p.char.name}! Say trade to browse.`
                  : npc.id === 'npc-egypt-merchant'
                  ? `Welcome to the Egypt Armory, ${p.char.name}! We sell blades, Desert Shovels, and Braided Climber Ropes. Say trade!`
                  : npc.id === 'npc-aether-merchant'
                  ? `Welcome to Aetherport Grand Market, ${p.char.name}! Say trade to browse gear and potions before venturing into Darkwood.`
                  : npc.id === 'npc-solis-merchant'
                  ? `Welcome to Port Solis Bazaar, ${p.char.name}! Want to trade gear, ask about fishing, or check port supplies?`
                  : npc.id === 'npc-frozen-merchant'
                  ? `Welcome to Frostbind Armory, ${p.char.name}! I am Outfitter Bjorn — say trade for potions, Frost Shards, and northern gear.`
                  : `Welcome to Eldoria Armory, ${p.char.name}. Want to trade gear, ask about fishing, or turn in a delivery?`;
            }
          } else if (
            npc.id === 'npc-banker' ||
            npc.id === 'npc-solis-banker' ||
            npc.id === 'npc-aether-banker' ||
            npc.id === 'npc-egypt-banker' ||
            npc.id === 'npc-frozen-banker'
          ) {
            keywords = ['hi', 'bank', 'balance', 'deposit', 'withdraw', 'bye'];
            if (kw.includes('bank') || kw.includes('deposit') || kw.includes('withdraw')) {
              actionHint = 'open_bank';
              reply = `Your Royal Treasury ledger holds ${(p.char.bankGold || 0).toLocaleString()} gp safely off your person. Carried coin: ${p.char.gold.toLocaleString()} gp.`;
            } else if (kw.includes('balance')) {
              reply = `Royal Treasury Balance: ${(p.char.bankGold || 0).toLocaleString()} gp.`;
            } else if (kw === 'bye') {
              reply = 'Your coin stays sealed under royal ledger protection.';
            } else {
              reply = `Good day, ${p.char.name}. I am ${npc.name}. Ask about your bank balance, deposit, or withdraw.`;
            }
          } else if (
            npc.id === 'npc-depot' ||
            npc.id === 'npc-solis-depot' ||
            npc.id === 'npc-aether-depot' ||
            npc.id === 'npc-egypt-depot' ||
            npc.id === 'npc-frozen-depot'
          ) {
            keywords = ['hi', 'depot', 'vault', 'capacity', 'bye'];
            if (kw.includes('depot') || kw.includes('vault')) {
              actionHint = 'open_depot';
              reply = `Your personal Vault Locker currently stores ${p.char.depot?.length || 0}/40 stacks (linked across Eldoria, Port Solis, Aetherport, Egypt & Frozen Harbor).`;
            } else if (kw.includes('cap')) {
              const used = computeCarriedWeight(p.char);
              const maxCap = getMaxCapacity(p.char.vocation, p.char.level);
              reply = `You are carrying ${used.toFixed(1)} / ${maxCap} oz. Store heavy armor or loot inside your Vault!`;
            } else if (kw === 'bye') {
              reply = 'Your lockbox seals tight until your return.';
            } else {
              reply = `Hail, ${p.char.name}. ${npc.name} at your service — say depot to open your cross-continental Vault Locker.`;
            }
          } else if (
            npc.id === 'npc-egypt-palace' ||
            npc.id === 'npc-egypt-harbor' ||
            npc.id === 'npc-egypt-guard' ||
            npc.id === 'npc-nile-guard-w' ||
            npc.id === 'npc-nile-guard-e' ||
            npc.id === 'npc-nile-scribe' ||
            npc.id === 'npc-nile-arena' ||
            npc.id === 'npc-nile-guild' ||
            npc.id === 'npc-nile-lighthouse' ||
            npc.id === 'npc-nile-gardener'
          ) {
            keywords = ['hi', 'egypt', 'desert', 'tomb', 'quests', 'bye'];
            if (kw === 'bye') {
              reply = 'Safe travels beneath the golden sun of Egypt.';
            } else if (kw.includes('tomb') || kw.includes('secret') || kw.includes('vault')) {
              reply =
                npc.id === 'npc-nile-scribe'
                  ? 'Ancient blueprints hint at a sliding cedar bookcase in our Sunken Archive beneath the Library stairs...'
                  : npc.id === 'npc-nile-arena'
                  ? 'Beneath the Sun Coliseum sand pit lies the Champion Vault — look closely along the southern wall below the stairs!'
                  : npc.id === 'npc-egypt-palace'
                  ? 'Beneath these palace halls lies an old crypt... rumor speaks of a scarab wall concealing the Pharaoh\'s reliquary.'
                  : 'Bring a Desert Shovel and Braided Climber Rope when exploring Wadi Oasis and Mirage Pillar, or search temple crypts for secret panels!';
            } else if (kw.includes('quest') || kw.includes('mission')) {
              reply =
                npc.id === 'npc-nile-scribe'
                  ? 'Check your Quest Log for "Archives of Khem" — survey Sunstone Ruins and drive out the Crypt Mummies!'
                  : npc.id === 'npc-nile-arena'
                  ? 'Champions prove their mettle in the Great North Desert! Check High Priest Setnakht\'s "Trial of the Obsidian Jackal".'
                  : 'Visit High Priest Amenhotep (Sun Temple), High Priestess Neith (Isis Temple), High Priest Setnakht (Anubis Temple), and Royal Scribe Paser (Grand Library) for Egypt assignments!';
            } else if (kw.includes('desert')) {
              reply = 'The Great North Desert is recommended for level 50+ adventurers. Monsters hunt in packs — stay vigilant on the caravan trail.';
            } else {
              reply =
                npc.id === 'npc-nile-scribe'
                  ? `Welcome to the Grand Library of Khem, ${p.char.name}. I am Royal Scribe Paser. Ask about quests, ancient scrolls, or hidden vaults.`
                  : npc.id === 'npc-nile-arena'
                  ? `Hail, challenger ${p.char.name}! I am Arena Master Horus of the Sun Coliseum. Ask about trials, quests, or the vault below.`
                  : npc.id === 'npc-nile-guild'
                  ? `Welcome to the Order of the Golden Scarab Guild Hall, ${p.char.name}! I am Steward Ahmose — rally your party here before crossing the Nile.`
                  : npc.id === 'npc-nile-lighthouse'
                  ? `Greetings from Pharos Lighthouse, ${p.char.name}! My brazier guides caravans across the Nile night after night.`
                  : npc.id === 'npc-nile-gardener'
                  ? `Peace to you inside Pharaoh's Lotus Garden, ${p.char.name}. Rest beside the twin fountains before your next desert hunt.`
                  : npc.id === 'npc-nile-guard-w'
                  ? `West Gate holds fast, ${p.char.name}. Beyond the Nile West Bridge lies Anubis Pyramid and the Forgotten Tomb of Osiris.`
                  : npc.id === 'npc-nile-guard-e'
                  ? `East Gate watches over the Great Desert Sphinx, ${p.char.name}. Ready your potions before crossing into the necropolis!`
                  : npc.id === 'npc-egypt-harbor'
                  ? `Welcome to the Nile River Harbor, ${p.char.name}. Egypt is reached only on foot through the desert — river barges are resting for now.`
                  : npc.id === 'npc-egypt-guard'
                  ? `Hold steady, ${p.char.name}. Beyond the South Gate lies the North Desert (Lv.50+). Inside Egypt's walls you are safe.`
                  : `Welcome to the Royal Pharaoh\'s Palace, ${p.char.name}. I am Vizier Tarek. Ask about Egypt, the desert, or hidden tombs.`;
            }
          } else if (FIVE_CITIES_DIALOGUE_MAP.has(npc.id)) {
            const spec = FIVE_CITIES_DIALOGUE_MAP.get(npc.id)!;
            keywords = spec.keywords;
            if (spec.behavior === 'captain') {
              isShipCaptain = true;
              const hasPrem = isPlayerIceContinentPremium(p);
              const allPorts: {
                id: 'eldoria_harbor' | 'port_solis' | 'aetherport' | 'frozen_harbor' | 'aurelion' | 'sylvaris' | 'azrakar' | 'frosthaven' | 'dreadmoor';
                name: string;
                subtitle: string;
                fee: number;
                premiumRequired?: boolean;
                locked?: boolean;
              }[] = [
                { id: 'eldoria_harbor', name: 'Eldoria West Harbor', subtitle: 'Citadel Capital · Lv 1+', fee: shipFee },
                { id: 'port_solis', name: 'Port Solis Harbor', subtitle: 'Coral Shores & Kraken · Lv 18+', fee: shipFee },
                { id: 'aetherport', name: 'Aetherport Grand Harbor', subtitle: 'Darkwood Forest · Lv 50+', fee: shipFee },
                { id: 'frozen_harbor', name: 'Frozen Harbor Town', subtitle: 'Ice Continent · Lv 8–150 (Premium)', fee: shipFee, premiumRequired: true, locked: !hasPrem },
                ...FIVE_CITIES_PORT_IDS.map((pid) => ({
                  id: pid,
                  name: FIVE_CITIES_PORT_DESTINATIONS[pid].name,
                  subtitle: FIVE_CITIES_PORT_DESTINATIONS[pid].subtitle,
                  fee: shipFee,
                  premiumRequired: true,
                  locked: !hasPrem,
                })),
              ];
              const filteredPorts = allPorts.filter((pt) => pt.id !== spec.cityId);
              shipDestinations = filteredPorts;
              shipDestination = filteredPorts[0].id;
              shipDestinationName = filteredPorts[0].name;
              actionHint = 'ship_travel';
              reply = kw.includes('fee')
                ? shipFee > 0 ? `Voyage passage is ${shipFee} gp across all connected harbors.` : 'Voyage passage is currently FREE!'
                : kw === 'bye'
                  ? 'Step onto the pier whenever you wish to sail!'
                  : `${spec.greeting} Choose any harbor destination below.`;
            } else if (spec.behavior === 'merchant') {
              actionHint = 'open_shop';
              reply = kw.includes('trade') || kw.includes('buy') || kw.includes('shop')
                ? spec.topicReply
                : spec.greeting;
            } else if (spec.behavior === 'banker') {
              actionHint = 'open_bank';
              reply = kw.includes('bal') ? `Your Royal Bank balance is ${(p.char.bankGold || 0).toLocaleString()} gp.` : spec.greeting;
            } else if (spec.behavior === 'depot') {
              actionHint = 'open_depot';
              reply = spec.greeting;
            } else if (spec.behavior === 'innkeeper') {
              if (kw.includes('heal') || kw.includes('rest')) {
                p.char.hp = p.char.maxHp;
                p.char.mp = p.char.maxMp;
                p.char.feedSeconds = Math.max(p.char.feedSeconds || 0, 900);
                clearHarmfulConditions(p);
                p.dirtySync = true;
                reply = `${spec.topicReply} Your HP, Mana, and Fed warmth are fully restored!`;
              } else {
                reply = spec.greeting;
              }
            } else if (spec.behavior === 'quest') {
              reply = spec.extraTopicKeyword && kw.includes(spec.extraTopicKeyword)
                ? spec.topicReply
                : kw.includes('quest')
                  ? `Open your Quest Journal to track ${spec.cityName} quests and rewards.`
                  : spec.greeting;
            } else {
              reply = kw === 'bye' ? 'Safe journeys through the Premium realms!' : `${spec.greeting} ${spec.topicReply}`;
            }
          } else if (
            npc.id === 'npc-captain-eldoria' ||
            npc.id === 'npc-captain-solis' ||
            npc.id === 'npc-captain-aetherport' ||
            npc.id === 'npc-captain-frozen'
          ) {
            isShipCaptain = true;
            const hasIcePremium = isPlayerIceContinentPremium(p);
            const allPorts: {
              id: 'eldoria_harbor' | 'port_solis' | 'aetherport' | 'frozen_harbor' | 'aurelion' | 'sylvaris' | 'azrakar' | 'frosthaven' | 'dreadmoor';
              name: string;
              subtitle: string;
              fee: number;
              premiumRequired?: boolean;
              locked?: boolean;
            }[] = [
              { id: 'eldoria_harbor', name: 'Eldoria West Harbor', subtitle: 'Citadel Capital · Lv 1+', fee: shipFee },
              { id: 'port_solis', name: 'Port Solis Harbor', subtitle: 'Coral Shores & Kraken · Lv 18+', fee: shipFee },
              { id: 'aetherport', name: 'Aetherport Grand Harbor', subtitle: 'Darkwood Forest · Lv 50+', fee: shipFee },
              {
                id: 'frozen_harbor',
                name: 'Frozen Harbor Town',
                subtitle: 'Ice Continent · Lv 8–150 (30d Premium)',
                fee: shipFee,
                premiumRequired: true,
                locked: !hasIcePremium,
              },
              ...FIVE_CITIES_PORT_IDS.map((pid) => ({
                id: pid,
                name: FIVE_CITIES_PORT_DESTINATIONS[pid].name,
                subtitle: FIVE_CITIES_PORT_DESTINATIONS[pid].subtitle,
                fee: shipFee,
                premiumRequired: true,
                locked: !hasIcePremium,
              })),
            ];
            const currentPort =
              npc.id === 'npc-captain-eldoria'
                ? 'eldoria_harbor'
                : npc.id === 'npc-captain-solis'
                ? 'port_solis'
                : npc.id === 'npc-captain-frozen'
                ? 'frozen_harbor'
                : 'aetherport';
            const filteredPorts = allPorts.filter((pt) => pt.id !== currentPort);
            shipDestinations = filteredPorts;
            shipDestination = filteredPorts[0].id;
            shipDestinationName = filteredPorts[0].name;
            actionHint = 'ship_travel';
            keywords = ['hi', 'sail', 'passage', 'fee', 'bye'];
            if (kw.includes('fee') || kw.includes('cost') || kw.includes('price')) {
              reply =
                shipFee > 0
                  ? `Crossing the sea costs ${shipFee} gp per voyage. Choose your harbor below and our royal flagship sets sail immediately!`
                  : `Royal decree has waived harbor tolls — passage to any harbor is currently FREE!`;
            } else if (kw === 'bye') {
              reply = 'Step onto the gangplank whenever you are ready to set sail!';
            } else {
              reply = `Ahoy, ${p.char.name}! Our flagship sails to ${filteredPorts.length} harbors including the Five Premium Cities (Aurelion, Sylvaris, Azrakar, Frosthaven, Dreadmoor). Passage is ${shipFee > 0 ? `${shipFee} gp` : 'Free'}${
                !hasIcePremium ? ' (Premium harbors require active 30-day Premium)' : ''
              }. Pick a destination to embark!`;
            }
          } else if (npc.id === 'npc-frozen-innkeeper') {
            keywords = ['hi', 'inn', 'houses', 'heal', 'bye'];
            if (kw.includes('heal') || kw.includes('rest')) {
              p.char.hp = p.char.maxHp;
              p.char.mp = p.char.maxMp;
              p.char.feedSeconds = Math.max(p.char.feedSeconds || 0, 900);
              clearHarmfulConditions(p);
              p.dirtySync = true;
              reply = `Steaming spiced stew and a crackling hearth restore your warmth, ${p.char.name}! HP, Mana, and Fed status replenished.`;
            } else if (kw.includes('house') || kw.includes('home')) {
              reply =
                'Five timber-and-ice residences stand along Frozen Harbor Town! Open Social → Houses & Decor to claim a deed and decorate with Glacier furniture or boss relics.';
            } else if (kw === 'bye') {
              reply = 'Come back inside whenever the blizzard bites too hard!';
            } else {
              reply = `Welcome inside Glacier Hearth Inn, ${p.char.name}! I am Innkeeper Astrid — ask me to rest & heal, or about Frozen Harbor houses.`;
            }
          } else if (npc.id === 'npc-solis-trainer' || npc.id === 'npc-aether-trainer' || npc.id === 'npc-frozen-trainer') {
            keywords = [
              'hi',
              'training',
              'vocations',
              npc.id === 'npc-aether-trainer' ? 'warlord' : npc.id === 'npc-frozen-trainer' ? 'sovereign' : 'kraken',
              'bye',
            ];
            if (npc.id === 'npc-frozen-trainer' && (kw.includes('sovereign') || kw.includes('rimepeak') || kw.includes('ice'))) {
              reply =
                'Frost Sovereign Kaelith (Lv 150) rules the Sanctum beyond Rimepeak Caverns (-1 to -3). Prepare Frostward Potions, party allies, and heavy elemental gear!';
            } else if (npc.id === 'npc-aether-trainer' && (kw.includes('warlord') || kw.includes('darkwood'))) {
              reply =
                'Ironcrown Warlord commands his bastion in southeastern Darkwood Forest (Lv 50+). Watch for Shadow Wolves in the northern glade and Undead Knights inside Oathbreaker Bastion!';
            } else if (kw.includes('kraken') || kw.includes('abyss')) {
              reply =
                'Charybdis Kraken lurks at the bottom of Solis Abyss to the east. Bring heavy potions, stay out of its frost surges, and strike from max range!';
            } else if (kw.includes('voc')) {
              reply =
                'Knights command the vanguard with steel; Mages and Druids weave elemental waves at 6.5–7m; Paladins strike farthest with bows, crossbows, and spears up to 8.4m!';
            } else if (kw === 'bye') {
              reply = 'Keep your stance sharp and your backpack stocked!';
            } else {
              reply =
                npc.id === 'npc-frozen-trainer'
                  ? `Hail, ${p.char.name}! I am Jarl Halvar of the Northern Vanguard. Ask about training, vocations, or the Frost Sovereign.`
                  : npc.id === 'npc-aether-trainer'
                  ? `Hail, ${p.char.name}! I am Marshal Vaelen of the Aetherport Vanguard. Ask about training, vocations, or the Darkwood warlord.`
                  : `Hail, ${p.char.name}! I am Drillmaster Korr of Port Solis Training Yard. Ask about training, vocations, or the Kraken.`;
            }
          }

          sendJson(p.ws, {
            type: 'npc_dialogue',
            dialogue: {
              npcId: npc.id,
              npcName: npc.name,
              npcRole: npc.role,
              npcZone: getZoneAt(npc.x, npc.z, npc.floor),
              reply,
              keywords,
              actionHint,
              isShipCaptain,
              shipDestination,
              shipDestinationName,
              shipDestinations,
              shipTravelFee: isShipCaptain ? shipFee : undefined,
              blessingCost:
                npc.id === 'npc-quest' ||
                npc.id === 'npc-solis-quest' ||
                npc.id === 'npc-aether-quest' ||
                npc.id === 'npc-egypt-quest' ||
                npc.id === 'npc-nile-anubis' ||
                npc.id === 'npc-nile-isis'
                  ? blessingCost
                  : undefined,
              currentBlessings:
                npc.id === 'npc-quest' ||
                npc.id === 'npc-solis-quest' ||
                npc.id === 'npc-aether-quest' ||
                npc.id === 'npc-egypt-quest' ||
                npc.id === 'npc-nile-anubis' ||
                npc.id === 'npc-nile-isis'
                  ? p.char.blessings || 0
                  : undefined,
            } satisfies NpcDialoguePacket,
          });
          break;
        }

        case 'buy_blessing': {
          const eldTemple = resolveNpcById('npc-quest');
          const solisSanctuary = resolveNpcById('npc-solis-quest');
          const aetherCathedral = resolveNpcById('npc-aether-quest');
          const egyptTemple = resolveNpcById('npc-egypt-quest');
          const isisTemple = resolveNpcById('npc-nile-isis');
          const anubisTemple = resolveNpcById('npc-nile-anubis');
          const frozenTemple = resolveNpcById('npc-frozen-quest');
          const nearTemple =
            (eldTemple && eldTemple.floor === p.floor && Math.hypot(eldTemple.x - p.x, eldTemple.z - p.z) <= 7.2) ||
            (solisSanctuary && solisSanctuary.floor === p.floor && Math.hypot(solisSanctuary.x - p.x, solisSanctuary.z - p.z) <= 7.2) ||
            (aetherCathedral && aetherCathedral.floor === p.floor && Math.hypot(aetherCathedral.x - p.x, aetherCathedral.z - p.z) <= 7.2) ||
            (egyptTemple && egyptTemple.floor === p.floor && Math.hypot(egyptTemple.x - p.x, egyptTemple.z - p.z) <= 7.2) ||
            (isisTemple && isisTemple.floor === p.floor && Math.hypot(isisTemple.x - p.x, isisTemple.z - p.z) <= 7.2) ||
            (anubisTemple && anubisTemple.floor === p.floor && Math.hypot(anubisTemple.x - p.x, anubisTemple.z - p.z) <= 7.2) ||
            (frozenTemple && frozenTemple.floor === p.floor && Math.hypot(frozenTemple.x - p.x, frozenTemple.z - p.z) <= 7.2) ||
            isNearAnyFiveCityNpcByBehavior(p, 'quest', 7.2);
          if (!nearTemple) {
            sendSystemMessage(
              p,
              'Speak with Master Aldric (Eldoria), Harbormaster Cassian (Port Solis), Archon Lyraen (Aetherport), High Priest Amenhotep (Egypt), or High Priestess Astrida (Frozen Harbor) to acquire a Blessing.',
              'system'
            );
            return;
          }
          const cur = Math.max(0, Math.min(5, p.char.blessings || 0));
          if (cur >= 5) {
            sendSystemMessage(p, 'You already possess all 5 Sacred Blessings.', 'system');
            return;
          }
          const cost = 150 + cur * 150;
          if (p.char.gold < cost) {
            sendSystemMessage(p, `Need ${cost} gp to receive Blessing ${cur + 1}/5.`, 'system');
            return;
          }
          p.char.gold -= cost;
          p.char.blessings = cur + 1;
          pendingEffects.push({
            id: nextId('fx'),
            kind: 'heal',
            floor: p.floor,
            fromX: p.x,
            fromZ: p.z,
            toX: p.x,
            toZ: p.z,
            element: 'holy',
            text: `BLESSED (${p.char.blessings}/5)`,
            targetId: p.id,
          });
          sendSystemMessage(
            p,
            `Received Sacred Blessing ${p.char.blessings}/5 for ${cost} gp! Death penalties further reduced.`,
            'system'
          );
          p.dirtySync = true;
          savedSessions.set(p.id, cloneCharacterData(p.char));
          scheduleWorldPersist();
          break;
        }

        case 'bank_deposit': {
          const banker = resolveNpcById('npc-banker');
          const solisBanker = resolveNpcById('npc-solis-banker');
          const aetherBanker = resolveNpcById('npc-aether-banker');
          const egyptBanker = resolveNpcById('npc-egypt-banker');
          const frozenBanker = resolveNpcById('npc-frozen-banker');
          const nearBanker =
            (banker && banker.floor === p.floor && Math.hypot(banker.x - p.x, banker.z - p.z) <= 7.5) ||
            (solisBanker && solisBanker.floor === p.floor && Math.hypot(solisBanker.x - p.x, solisBanker.z - p.z) <= 7.5) ||
            (aetherBanker && aetherBanker.floor === p.floor && Math.hypot(aetherBanker.x - p.x, aetherBanker.z - p.z) <= 7.5) ||
            (egyptBanker && egyptBanker.floor === p.floor && Math.hypot(egyptBanker.x - p.x, egyptBanker.z - p.z) <= 7.5) ||
            (frozenBanker && frozenBanker.floor === p.floor && Math.hypot(frozenBanker.x - p.x, frozenBanker.z - p.z) <= 7.5) ||
            isNearAnyFiveCityNpcByBehavior(p, 'banker', 7.5);
          if (!nearBanker) {
            sendSystemMessage(p, 'Visit a Royal Banker (Eldoria, Port Solis, Aetherport, Egypt, or Frozen Harbor) to deposit gold.', 'system');
            return;
          }
          const amt = parseSafeGoldAmount(msg.amount);
          const curBank = p.char.bankGold || 0;
          if (amt <= 0 || amt > p.char.gold || curBank + amt > MAX_SAFE_GOLD) {
            sendSystemMessage(p, 'Invalid deposit amount.', 'system');
            return;
          }
          p.char.gold -= amt;
          p.char.bankGold = curBank + amt;
          sendSystemMessage(p, `Deposited ${amt} gp into Royal Bank (Balance: ${p.char.bankGold} gp).`, 'system');
          p.dirtySync = true;
          savedSessions.set(p.id, cloneCharacterData(p.char));
          scheduleWorldPersist();
          break;
        }

        case 'bank_withdraw': {
          const banker = resolveNpcById('npc-banker');
          const solisBanker = resolveNpcById('npc-solis-banker');
          const aetherBanker = resolveNpcById('npc-aether-banker');
          const egyptBanker = resolveNpcById('npc-egypt-banker');
          const frozenBanker = resolveNpcById('npc-frozen-banker');
          const nearBanker =
            (banker && banker.floor === p.floor && Math.hypot(banker.x - p.x, banker.z - p.z) <= 7.5) ||
            (solisBanker && solisBanker.floor === p.floor && Math.hypot(solisBanker.x - p.x, solisBanker.z - p.z) <= 7.5) ||
            (aetherBanker && aetherBanker.floor === p.floor && Math.hypot(aetherBanker.x - p.x, aetherBanker.z - p.z) <= 7.5) ||
            (egyptBanker && egyptBanker.floor === p.floor && Math.hypot(egyptBanker.x - p.x, egyptBanker.z - p.z) <= 7.5) ||
            (frozenBanker && frozenBanker.floor === p.floor && Math.hypot(frozenBanker.x - p.x, frozenBanker.z - p.z) <= 7.5) ||
            isNearAnyFiveCityNpcByBehavior(p, 'banker', 7.5);
          if (!nearBanker) {
            sendSystemMessage(p, 'Visit a Royal Banker (Eldoria, Port Solis, Aetherport, Egypt, or Frozen Harbor) to withdraw gold.', 'system');
            return;
          }
          const amt = parseSafeGoldAmount(msg.amount);
          const bal = p.char.bankGold || 0;
          if (amt <= 0 || amt > bal || (p.char.gold || 0) + amt > MAX_SAFE_GOLD) {
            sendSystemMessage(p, amt > 0 && (p.char.gold || 0) + amt > MAX_SAFE_GOLD ? 'Carried gold limit reached.' : 'Insufficient Royal Bank balance.', 'system');
            return;
          }
          p.char.bankGold = bal - amt;
          p.char.gold += amt;
          sendSystemMessage(p, `Withdrew ${amt} gp from Royal Bank (Balance: ${p.char.bankGold} gp).`, 'system');
          p.dirtySync = true;
          savedSessions.set(p.id, cloneCharacterData(p.char));
          scheduleWorldPersist();
          break;
        }

        case 'depot_deposit': {
          const keeper = resolveNpcById('npc-depot');
          const solisKeeper = resolveNpcById('npc-solis-depot');
          const aetherKeeper = resolveNpcById('npc-aether-depot');
          const egyptKeeper = resolveNpcById('npc-egypt-depot');
          const frozenKeeper = resolveNpcById('npc-frozen-depot');
          const nearKeeper =
            (keeper && keeper.floor === p.floor && Math.hypot(keeper.x - p.x, keeper.z - p.z) <= 7.5) ||
            (solisKeeper && solisKeeper.floor === p.floor && Math.hypot(solisKeeper.x - p.x, solisKeeper.z - p.z) <= 7.5) ||
            (aetherKeeper && aetherKeeper.floor === p.floor && Math.hypot(aetherKeeper.x - p.x, aetherKeeper.z - p.z) <= 7.5) ||
            (egyptKeeper && egyptKeeper.floor === p.floor && Math.hypot(egyptKeeper.x - p.x, egyptKeeper.z - p.z) <= 7.5) ||
            (frozenKeeper && frozenKeeper.floor === p.floor && Math.hypot(frozenKeeper.x - p.x, frozenKeeper.z - p.z) <= 7.5) ||
            isNearAnyFiveCityNpcByBehavior(p, 'depot', 7.5);
          if (!nearKeeper) {
            sendSystemMessage(p, 'Visit a Vaultkeeper (Eldoria, Port Solis, Aetherport, Egypt, or Frozen Harbor) to store items.', 'system');
            return;
          }
          const uid = typeof msg.uid === 'string' ? msg.uid : '';
          if (isItemTradeLocked(p.id, uid)) {
            sendSystemMessage(p, 'Cannot deposit an item locked in an active trade.', 'system');
            return;
          }
          const idx = p.char.backpack.findIndex((s) => s.uid === uid);
          if (idx === -1) return;
          const slot = p.char.backpack[idx];
          if (!Array.isArray(p.char.depot)) p.char.depot = [];
          const moveQty = Math.max(1, Math.min(slot.qty, Math.floor(Number(msg.qty) || slot.qty)));
          const preserveUid = moveQty === slot.qty ? slot.uid : undefined;
          if (!addItemToList(p.char.depot, 40, slot.itemId, moveQty, preserveUid)) {
            sendSystemMessage(p, 'Vault Locker is full (40 stacks max)!', 'system');
            return;
          }
          slot.qty -= moveQty;
          if (slot.qty <= 0) p.char.backpack.splice(idx, 1);
          sendSystemMessage(p, `Stored ${moveQty}x ${ITEMS[slot.itemId]?.name || slot.itemId} in Depot.`, 'system');
          p.dirtySync = true;
          savedSessions.set(p.id, cloneCharacterData(p.char));
          scheduleWorldPersist();
          break;
        }

        case 'depot_withdraw': {
          const keeper = resolveNpcById('npc-depot');
          const solisKeeper = resolveNpcById('npc-solis-depot');
          const aetherKeeper = resolveNpcById('npc-aether-depot');
          const egyptKeeper = resolveNpcById('npc-egypt-depot');
          const frozenKeeper = resolveNpcById('npc-frozen-depot');
          const nearKeeper =
            (keeper && keeper.floor === p.floor && Math.hypot(keeper.x - p.x, keeper.z - p.z) <= 7.5) ||
            (solisKeeper && solisKeeper.floor === p.floor && Math.hypot(solisKeeper.x - p.x, solisKeeper.z - p.z) <= 7.5) ||
            (aetherKeeper && aetherKeeper.floor === p.floor && Math.hypot(aetherKeeper.x - p.x, aetherKeeper.z - p.z) <= 7.5) ||
            (egyptKeeper && egyptKeeper.floor === p.floor && Math.hypot(egyptKeeper.x - p.x, egyptKeeper.z - p.z) <= 7.5) ||
            (frozenKeeper && frozenKeeper.floor === p.floor && Math.hypot(frozenKeeper.x - p.x, frozenKeeper.z - p.z) <= 7.5) ||
            isNearAnyFiveCityNpcByBehavior(p, 'depot', 7.5);
          if (!nearKeeper) {
            sendSystemMessage(p, 'Visit a Vaultkeeper (Eldoria, Port Solis, Aetherport, Egypt, or Frozen Harbor) to withdraw items.', 'system');
            return;
          }
          if (!Array.isArray(p.char.depot)) p.char.depot = [];
          const uid = typeof msg.uid === 'string' ? msg.uid : '';
          const idx = p.char.depot.findIndex((s) => s.uid === uid);
          if (idx === -1) return;
          const slot = p.char.depot[idx];
          const moveQty = Math.max(1, Math.min(slot.qty, Math.floor(Number(msg.qty) || slot.qty)));
          const preserveUid = moveQty === slot.qty ? slot.uid : undefined;
          if (!canCarryAdditionalWeight(p.char, slot.itemId, moveQty)) {
            sendSystemMessage(p, 'Too heavy to carry from Vault! Free some Capacity first.', 'system');
            return;
          }
          if (!addItemToBackpack(p.char, slot.itemId, moveQty, false, preserveUid)) {
            sendSystemMessage(p, `Backpack is full (${getMaxBackpackSlots(p.char)} slots)!`, 'system');
            return;
          }
          slot.qty -= moveQty;
          if (slot.qty <= 0) p.char.depot.splice(idx, 1);
          sendSystemMessage(p, `Withdrew ${moveQty}x ${ITEMS[slot.itemId]?.name || slot.itemId} from Depot.`, 'system');
          p.dirtySync = true;
          savedSessions.set(p.id, cloneCharacterData(p.char));
          scheduleWorldPersist();
          break;
        }

        case 'move_depot_slot': {
          const keeper = resolveNpcById('npc-depot');
          const solisKeeper = resolveNpcById('npc-solis-depot');
          const aetherKeeper = resolveNpcById('npc-aether-depot');
          const egyptKeeper = resolveNpcById('npc-egypt-depot');
          const frozenKeeper = resolveNpcById('npc-frozen-depot');
          const nearKeeper =
            (keeper && keeper.floor === p.floor && Math.hypot(keeper.x - p.x, keeper.z - p.z) <= 7.5) ||
            (solisKeeper && solisKeeper.floor === p.floor && Math.hypot(solisKeeper.x - p.x, solisKeeper.z - p.z) <= 7.5) ||
            (aetherKeeper && aetherKeeper.floor === p.floor && Math.hypot(aetherKeeper.x - p.x, aetherKeeper.z - p.z) <= 7.5) ||
            (egyptKeeper && egyptKeeper.floor === p.floor && Math.hypot(egyptKeeper.x - p.x, egyptKeeper.z - p.z) <= 7.5) ||
            (frozenKeeper && frozenKeeper.floor === p.floor && Math.hypot(frozenKeeper.x - p.x, frozenKeeper.z - p.z) <= 7.5) ||
            isNearAnyFiveCityNpcByBehavior(p, 'depot', 7.5);
          if (!nearKeeper) {
            sendSystemMessage(p, 'Visit a Vaultkeeper to organize your Depot.', 'system');
            return;
          }
          const fromUid = typeof msg.fromUid === 'string' ? msg.fromUid : '';
          const toUid = typeof msg.toUid === 'string' ? msg.toUid : undefined;
          const toIndex = msg.toIndex !== undefined ? Number(msg.toIndex) : undefined;
          const result = moveDepotSlot(p.char, { fromUid, toUid, toIndex });
          for (const m of result.messages) {
            sendSystemMessage(p, m, 'system');
          }
          if (result.changed) {
            p.dirtySync = true;
            savedSessions.set(p.id, cloneCharacterData(p.char));
            scheduleWorldPersist();
          }
          break;
        }

        case 'interact_signpost': {
          const sign = findSignpostNear(p.x, p.z, p.floor, 5.5);
          if (!sign) {
            sendSystemMessage(p, 'Move closer to a road sign to read it.', 'system');
            return;
          }
          sendSystemMessage(p, `[SIGN: ${sign.title}] ${sign.body}`, 'system');
          break;
        }

        case 'use_shovel': {
          const spot = findDigSpotNear(p.x, p.z, p.floor, 4.2);
          if (!spot) {
            sendSystemMessage(p, 'There is no loose sand or cracked flagstone to dig here.', 'system');
            return;
          }
          const hasShovel = p.char.backpack.some((s) => s.itemId === 'shovel' && s.qty > 0);
          if (!hasShovel) {
            sendSystemMessage(p, 'You need a Desert Shovel in your backpack to dig this spot!', 'system');
            return;
          }
          const dest = snapToWalkable(spot.toX, spot.toZ, spot.toFloor);
          p.floor = spot.toFloor;
          p.char.floor = spot.toFloor;
          p.x = dest.x;
          p.z = dest.z;
          p.char.posX = dest.x;
          p.char.posZ = dest.z;
          p.clickPath = [];
          p.chasePath = [];
          p.moving = false;
          p.lastStairAt = Date.now();
          p.dirtySync = true;
          sendSystemMessage(p, `You dig open ${spot.name} and descend into the hidden chamber below!`, 'system');
          break;
        }

        case 'use_rope': {
          const spot = findRopeSpotNear(p.x, p.z, p.floor, 4.2);
          if (!spot) {
            sendSystemMessage(p, 'There is no sunlit rope shaft overhead here.', 'system');
            return;
          }
          const hasRope = p.char.backpack.some((s) => s.itemId === 'rope' && s.qty > 0);
          if (!hasRope) {
            sendSystemMessage(p, 'You need a Braided Climber Rope to climb up! (Or use the stone crawlout stairs in the corner.)', 'system');
            return;
          }
          const dest = snapToWalkable(spot.toX, spot.toZ, spot.toFloor);
          p.floor = spot.toFloor;
          p.char.floor = spot.toFloor;
          p.x = dest.x;
          p.z = dest.z;
          p.char.posX = dest.x;
          p.char.posZ = dest.z;
          p.clickPath = [];
          p.chasePath = [];
          p.moving = false;
          p.lastStairAt = Date.now();
          p.dirtySync = true;
          sendSystemMessage(p, `You toss your rope up through ${spot.name} and climb back to the surface!`, 'system');
          break;
        }

        case 'toggle_secret_passage': {
          const sp = findSecretPassageNear(p.x, p.z, p.floor, 4.5);
          if (!sp) {
            sendSystemMessage(p, 'No suspicious wall mechanism within reach.', 'system');
            return;
          }
          const nextOpen = !isSecretPassageOpen(sp.id);
          setSecretPassageState(sp.id, nextOpen);
          broadcast({
            type: 'secret_passage_state',
            id: sp.id,
            open: nextOpen,
            openSecretPassages: getOpenSecretPassageIds(),
          });
          sendSystemMessage(
            p,
            nextOpen
              ? `${sp.name} grinds aside, revealing a secret passage!`
              : `${sp.name} slides shut with a heavy thud.`,
            'system'
          );
          if (nextOpen && sp.id.startsWith('cathedral_seal_')) {
            const litCount = CATHEDRAL_SEAL_MECHANISMS.filter((m) =>
              isSecretPassageOpen(m.id)
            ).length;
            if (litCount >= CATHEDRAL_SEAL_MECHANISMS.length && !isSecretPassageOpen(CATHEDRAL_SEAL_GATE_ID)) {
              setSecretPassageState(CATHEDRAL_SEAL_GATE_ID, true);
              broadcast({
                type: 'secret_passage_state',
                id: CATHEDRAL_SEAL_GATE_ID,
                open: true,
                openSecretPassages: getOpenSecretPassageIds(),
              });
              broadcast({
                type: 'system_message',
                text: 'A deafening cathedral bell tolls deep below — all four seals ignite, and the Sealed Abyss Gate on Floor -5 swings open!',
                channel: 'system',
              });
            } else {
              sendSystemMessage(
                p,
                `Cathedral Seal awakened (${litCount}/${CATHEDRAL_SEAL_MECHANISMS.length}).`,
                'system'
              );
            }
          }
          break;
        }

        case 'open_treasure_chest': {
          const chest = findTreasureChestNear(p.x, p.z, p.floor, 4.0);
          if (!chest) {
            sendSystemMessage(p, 'Move closer to a treasure chest to open it.', 'system');
            return;
          }
          const flagKey = `chest_${chest.id}`;
          if (!p.char.quests) p.char.quests = {};
          if (p.char.quests[flagKey]?.claimed) {
            sendSystemMessage(p, `You have already claimed the treasure inside ${chest.name}.`, 'system');
            return;
          }
          // Grant gold & items safely (verify all chest items fit before mutating)
          if (chest.items.length > 0) {
            const simBp = p.char.backpack.map((s) => ({ ...s }));
            const maxSlots = getMaxBackpackSlots(p.char);
            let simSeq = 0;
            const allFit = chest.items.every((it) =>
              addInventoryItemToList(simBp, maxSlots, it.itemId, it.qty, (pfx) => `sim-${pfx}-${++simSeq}`)
            );
            if (!allFit) {
              sendSystemMessage(p, `Free up backpack space before opening ${chest.name}!`, 'system');
              return;
            }
          }
          p.char.gold += chest.gold;
          const added: string[] = [];
          for (const it of chest.items) {
            if (addItemToBackpack(p.char, it.itemId, it.qty)) {
              added.push(`${it.qty}x ${ITEMS[it.itemId]?.name || it.itemId}`);
            }
          }
          p.char.quests[flagKey] = {
            kills: 1,
            claimed: true,
            status: 'completed',
            stepIndex: 1,
            stepProgress: 0,
          };
          p.dirtySync = true;
          savedSessions.set(p.id, cloneCharacterData(p.char));
          scheduleWorldPersist();
          sendSystemMessage(
            p,
            `You opened ${chest.name}! Found ${chest.gold.toLocaleString()} gp${added.length ? ` and ${added.join(', ')}` : ''}.`,
            'system'
          );
          break;
        }

        case 'cast_fish': {
          const rodSlot = p.char.backpack.find((s) => s.itemId === 'fishing_rod');
          if (!rodSlot) {
            sendSystemMessage(p, 'You need a Willow Fishing Rod in your Backpack to fish.', 'system');
            return;
          }
          const now = Date.now();
          if (now - p.lastFishAt < 2200) return;
          let nearWater = false;
          for (let dx = -6; dx <= 6 && !nearWater; dx += 2) {
            for (let dz = -6; dz <= 6; dz += 2) {
              if (Math.hypot(dx, dz) <= 6.5 && getTileAtWorld(p.x + dx, p.z + dz, p.floor).kind === 'water') {
                nearWater = true;
                break;
              }
            }
          }
          if (!nearWater) {
            sendSystemMessage(p, 'Stand near a river, sea pier, moat, or fountain to cast your line.', 'system');
            return;
          }
          p.lastFishAt = now;
          advanceSkill(p, 'fishing', 1);
          const fishLvl = p.char.skills.fishing?.level ?? 10;
          const catchChance = Math.min(0.88, 0.42 + (fishLvl - 10) * 0.015);
          if (Math.random() <= catchChance) {
            const catchId = fishLvl >= 13 && Math.random() < 0.1 ? 'golden_fish' : 'fish';
            if (addItemToBackpack(p.char, catchId, 1)) {
              sendSystemMessage(p, `You reeled in a ${ITEMS[catchId].name}!`, 'system');
            } else {
              sendSystemMessage(p, `Hooked a ${ITEMS[catchId].name}, but lacked Capacity/Backpack space.`, 'system');
            }
          } else {
            sendSystemMessage(p, 'Cast your line into the water... a nibble, but nothing bit.', 'system');
          }
          p.dirtySync = true;
          break;
        }

        case 'claim_quest': {
          const qid = typeof msg.questId === 'string' ? msg.questId : '';
          const qDef = QUESTS.find((q) => q.id === qid);
          if (!qDef) {
            sendJson(p.ws, { type: 'quest_error', reason: 'unknown_quest', questId: qid });
            return;
          }
          const prog = normalizeQuestProgress(qDef, p.char.quests[qid]);
          p.char.quests[qid] = prog;
          if (prog.claimed || prog.status === 'completed') {
            sendJson(p.ws, { type: 'quest_error', reason: 'already_claimed', questId: qid });
            return;
          }
          if (prog.status !== 'in_progress') {
            sendJson(p.ws, { type: 'quest_error', reason: 'not_started', questId: qid });
            return;
          }
          // Server strictly requires all steps complete, OR only final NPC turn-in step remaining while standing next to turn-in NPC
          if (prog.stepIndex >= qDef.steps.length) {
            completeQuestAtomically(p, qDef);
            return;
          }
          const finalIdx = qDef.steps.length - 1;
          const finalStep = qDef.steps[finalIdx];
          if (
            prog.stepIndex === finalIdx &&
            finalStep &&
            (finalStep.type === 'talk_to_npc' || finalStep.type === 'deliver_item') &&
            finalStep.targetNpcId
          ) {
            handleNpcInteract(p, finalStep.targetNpcId);
            return;
          }
          sendJson(p.ws, { type: 'quest_error', reason: 'requirements_not_met', questId: qid });
          sendSystemMessage(p, `Complete all steps of "${qDef.title}" before claiming its reward.`, 'system');
          break;
        }

        case 'complete_quest_step':
        case 'skip_quest_step':
        case 'set_quest_progress':
        case 'grant_quest_reward': {
          // Explicitly reject any client attempt to forge or skip server-authoritative quest state
          appendAuditLog('ws_quest_cheat_rejected', p.char.name, `Rejected unauthorized ${msg.type}`, 'security');
          sendJson(p.ws, { type: 'quest_error', reason: 'unauthorized_client_mutation', attemptedType: msg.type });
          break;
        }

        case 'toggle_pvp': {
          p.pvpEnabled = true;
          sendSystemMessage(
            p,
            'Eldoria is an Open PvP realm — combat is active across the world.',
            'system'
          );
          p.dirtySync = true;
          break;
        }

        case 'request_logout': {
          const nowOut = Date.now();
          refreshEffectiveSkull(p, nowOut);
          const lockedByCombat = p.combatLockUntil > nowOut;
          const lockedSkulledCombat = p.skull !== 'none' && lockedByCombat;
          if (lockedSkulledCombat || lockedByCombat) {
            const remSec = Math.max(1, Math.ceil((p.combatLockUntil - nowOut) / 1000));
            const reason =
              p.skull !== 'none'
                ? `Cannot log out while skulled in combat! Wait ${remSec}s.`
                : `Cannot log out while in combat! Wait ${remSec}s.`;
            sendSystemMessage(p, reason, 'combat');
            sendJson(p.ws, {
              type: 'logout_denied',
              actionId: typeof msg.actionId === 'string' ? msg.actionId : undefined,
              reason,
              remainingMs: Math.max(0, p.combatLockUntil - nowOut),
            });
          } else {
            p.logoutRequested = true;
            sendJson(p.ws, {
              type: 'logout_approved',
              actionId: typeof msg.actionId === 'string' ? msg.actionId : undefined,
            });
          }
          break;
        }

        case 'update_guild': {
          // Never trust client-supplied guildId/guildTag directly.
          // Always derive from authoritative portal guild membership, or verify Firestore membership via ID token.
          const membership = findGuildForCharacter(p.id);
          if (membership) {
            if (p.char.guildId !== membership.guild.id || p.char.guildTag !== membership.guild.tag) {
              p.char.guildId = membership.guild.id;
              p.char.guildTag = membership.guild.tag;
              p.dirtySync = true;
            }
            break;
          }
          const requestedGuildId = typeof msg.guildId === 'string' ? msg.guildId.trim() : '';
          if (!requestedGuildId) {
            if (p.char.guildId || p.char.guildTag) {
              p.char.guildId = '';
              p.char.guildTag = '';
              p.dirtySync = true;
            }
            break;
          }
          const idToken = typeof msg.idToken === 'string' ? msg.idToken.trim() : '';
          if (!idToken) {
            appendAuditLog(
              'ws_guild_spoof_rejected',
              p.id,
              `Rejected unverified update_guild (requested=${requestedGuildId.slice(0, 64)})`,
              'security'
            );
            p.char.guildId = '';
            p.char.guildTag = '';
            p.dirtySync = true;
            break;
          }
          if (!checkRateLimit(`ws_guild_verify:${p.id}`, 6, 60_000)) {
            break;
          }
          const charOwnerId = getOrInitCharacterMeta(p.id).accountId || '';
          const playerSnapshot = p;
          void verifyFirestoreGuildMembership(requestedGuildId, idToken).then((verified) => {
            if (players.get(playerSnapshot.id) !== playerSnapshot) return;
            if (!verified) {
              appendAuditLog(
                'ws_guild_spoof_rejected',
                playerSnapshot.id,
                `Rejected Firestore-unverified update_guild (requested=${requestedGuildId.slice(0, 64)})`,
                'security'
              );
              return;
            }
            const verifiedAcc = findAccountByGoogleUid(verified.uid);
            const matchesOwner =
              !charOwnerId ||
              (verifiedAcc &&
                resolveCanonicalAccountId(verifiedAcc.id) === resolveCanonicalAccountId(charOwnerId));
            if (!matchesOwner) {
              appendAuditLog(
                'ws_guild_spoof_rejected',
                playerSnapshot.id,
                `Rejected cross-account update_guild (requested=${requestedGuildId.slice(0, 64)})`,
                'security'
              );
              return;
            }
            playerSnapshot.char.guildId = verified.guildId;
            playerSnapshot.char.guildTag = verified.guildTag;
            playerSnapshot.dirtySync = true;
          });
          break;
        }

        case 'party_invite': {
          const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
          const target = players.get(targetId);
          if (!target || target.id === p.id) return;
          if (!p.partyId) {
            const pid = nextId('party');
            parties.set(pid, {
              id: pid,
              leaderId: p.id,
              memberIds: new Set([p.id]),
              invitedPlayerIds: new Set(),
              sharedXp: true,
            });
            p.partyId = pid;
            broadcastPartyState(pid);
          }
          const party = parties.get(p.partyId);
          if (!party) return;
          party.invitedPlayerIds.add(target.id);
          sendJson(target.ws, {
            type: 'party_invite_received',
            partyId: p.partyId,
            fromId: p.id,
            fromName: p.char.name,
          });
          sendSystemMessage(p, `Invited ${target.char.name} to your party.`, 'party');
          break;
        }

        case 'party_accept': {
          const partyId = typeof msg.partyId === 'string' ? msg.partyId : '';
          const party = parties.get(partyId);
          if (!party) return;
          if (!consumePartyInvite(party.invitedPlayerIds, p.id)) {
            appendAuditLog(
              'ws_party_force_join_rejected',
              p.id,
              `Rejected uninvited party_accept for party ${partyId.slice(0, 64)}`,
              'security'
            );
            return;
          }
          if (p.partyId && p.partyId !== partyId) {
            const old = parties.get(p.partyId);
            old?.memberIds.delete(p.id);
          }
          party.memberIds.add(p.id);
          p.partyId = partyId;
          broadcastPartyState(partyId);
          p.dirtySync = true;
          break;
        }

        case 'party_leave': {
          if (!p.partyId) return;
          const party = parties.get(p.partyId);
          const pid = p.partyId;
          p.partyId = null;
          sendJson(p.ws, { type: 'party_update', party: null });
          if (party) {
            party.memberIds.delete(p.id);
            if (party.memberIds.size === 0) {
              parties.delete(pid);
            } else {
              if (party.leaderId === p.id) {
                party.leaderId = Array.from(party.memberIds)[0];
              }
              broadcastPartyState(pid);
            }
          }
          p.dirtySync = true;
          break;
        }

        case 'party_toggle_shared': {
          if (!p.partyId) return;
          const party = parties.get(p.partyId);
          if (!party || party.leaderId !== p.id) return;
          party.sharedXp = !party.sharedXp;
          broadcastPartyState(party.id);
          break;
        }

        case 'trade_request': {
          const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
          const target = players.get(targetId);
          if (!target || target.id === p.id) return;
          if (target.floor !== p.floor || Math.hypot(target.x - p.x, target.z - p.z) > 8.5) {
            sendSystemMessage(p, `Move closer to ${target.char.name} on the same floor to initiate a trade (within 8m).`, 'system');
            return;
          }
          cancelTradesForPlayer(p.id);
          const tid = nextId('trade');
          const session: TradeSession = {
            id: tid,
            fromId: p.id,
            fromName: p.char.name,
            toId: target.id,
            toName: target.char.name,
            fromGold: 0,
            toGold: 0,
            fromItemUid: null,
            fromItemId: null,
            fromItemQty: 0,
            toItemUid: null,
            toItemId: null,
            toItemQty: 0,
            fromAccepted: false,
            toAccepted: false,
          };
          trades.set(tid, session);
          sendJson(p.ws, { type: 'trade_update', trade: session });
          sendJson(target.ws, { type: 'trade_update', trade: session });
          break;
        }

        case 'trade_offer': {
          const tid = typeof msg.tradeId === 'string' ? msg.tradeId : '';
          const trade = trades.get(tid);
          if (!trade) return;
          if (trade.fromId !== p.id && trade.toId !== p.id) return;
          const p1 = players.get(trade.fromId);
          const p2 = players.get(trade.toId);
          if (!p1 || !p2 || p1.floor !== p2.floor || Math.hypot(p1.x - p2.x, p1.z - p2.z) > 8.5) {
            cancelTradesForPlayer(p.id, 'Trade cancelled: players moved too far apart.');
            return;
          }
          const gold = Math.max(0, Math.min(p.char.gold, Math.floor(Number(msg.gold) || 0)));
          const itemUid = typeof msg.itemUid === 'string' && msg.itemUid ? msg.itemUid : null;
          const bpSlot = itemUid ? p.char.backpack.find((s) => s.uid === itemUid) : undefined;
          const itemDef = bpSlot ? ITEMS[bpSlot.itemId] : undefined;
          if (bpSlot && itemDef?.tradeable === false) {
            sendSystemMessage(p, `${itemDef.name} cannot be traded.`, 'system');
            return;
          }
          const reqQty = msg.qty !== undefined ? Math.floor(Number(msg.qty)) : bpSlot?.qty || 1;
          const offerQty = bpSlot
            ? itemDef?.stackable
              ? Math.max(1, Math.min(bpSlot.qty, Number.isFinite(reqQty) ? reqQty : bpSlot.qty))
              : 1
            : 0;

          if (trade.fromId === p.id) {
            trade.fromGold = gold;
            trade.fromItemUid = bpSlot ? bpSlot.uid : null;
            trade.fromItemId = bpSlot ? bpSlot.itemId : null;
            trade.fromItemQty = offerQty;
            trade.fromAccepted = false;
            trade.toAccepted = false;
          } else {
            trade.toGold = gold;
            trade.toItemUid = bpSlot ? bpSlot.uid : null;
            trade.toItemId = bpSlot ? bpSlot.itemId : null;
            trade.toItemQty = offerQty;
            trade.fromAccepted = false;
            trade.toAccepted = false;
          }
          sendJson(p1.ws, { type: 'trade_update', trade });
          sendJson(p2.ws, { type: 'trade_update', trade });
          break;
        }

        case 'trade_accept': {
          const tid = typeof msg.tradeId === 'string' ? msg.tradeId : '';
          const trade = trades.get(tid);
          if (!trade) return;
          if (trade.fromId !== p.id && trade.toId !== p.id) return;

          const p1 = players.get(trade.fromId);
          const p2 = players.get(trade.toId);
          if (!p1 || !p2) {
            trades.delete(tid);
            if (p1) sendJson(p1.ws, { type: 'trade_update', trade: null });
            if (p2) sendJson(p2.ws, { type: 'trade_update', trade: null });
            return;
          }
          if (p1.floor !== p2.floor || Math.hypot(p1.x - p2.x, p1.z - p2.z) > 8.5) {
            cancelTradesForPlayer(p.id, 'Trade cancelled: players moved too far apart.');
            return;
          }

          if (trade.fromId === p.id) trade.fromAccepted = true;
          else trade.toAccepted = true;

          if (trade.fromAccepted && trade.toAccepted) {
            const p1Qty = Math.max(1, trade.fromItemQty || 1);
            const p2Qty = Math.max(1, trade.toItemQty || 1);
            const p1Slot = trade.fromItemUid ? p1.char.backpack.find((s) => s.uid === trade.fromItemUid) : undefined;
            const p2Slot = trade.toItemUid ? p2.char.backpack.find((s) => s.uid === trade.toItemUid) : undefined;
            const fromValid =
              !trade.fromItemUid ||
              (p1Slot && p1Slot.itemId === trade.fromItemId && p1Slot.qty >= p1Qty && ITEMS[p1Slot.itemId]?.tradeable !== false);
            const toValid =
              !trade.toItemUid ||
              (p2Slot && p2Slot.itemId === trade.toItemId && p2Slot.qty >= p2Qty && ITEMS[p2Slot.itemId]?.tradeable !== false);
            const goldValid =
              trade.fromGold >= 0 &&
              trade.toGold >= 0 &&
              p1.char.gold >= trade.fromGold &&
              p2.char.gold >= trade.toGold &&
              p1.char.gold - trade.fromGold + trade.toGold <= MAX_SAFE_GOLD &&
              p2.char.gold - trade.toGold + trade.fromGold <= MAX_SAFE_GOLD;

            if (!fromValid || !toValid || !goldValid) {
              trade.fromAccepted = false;
              trade.toAccepted = false;
              sendSystemMessage(p1, 'Trade blocked: offered gold or items changed.', 'system');
              sendSystemMessage(p2, 'Trade blocked: offered gold or items changed.', 'system');
              sendJson(p1.ws, { type: 'trade_update', trade });
              sendJson(p2.ws, { type: 'trade_update', trade });
              return;
            }

            const p1CapOk = !trade.toItemId || canCarryAdditionalWeight(p1.char, trade.toItemId, p2Qty);
            const p2CapOk = !trade.fromItemId || canCarryAdditionalWeight(p2.char, trade.fromItemId, p1Qty);
            const p1SlotOk =
              !trade.toItemId ||
              canFitItemsInList(p1.char.backpack, getMaxBackpackSlots(p1.char), trade.toItemId, p2Qty);
            const p2SlotOk =
              !trade.fromItemId ||
              canFitItemsInList(p2.char.backpack, getMaxBackpackSlots(p2.char), trade.fromItemId, p1Qty);

            if (!p1CapOk || !p2CapOk || !p1SlotOk || !p2SlotOk) {
              trade.fromAccepted = false;
              trade.toAccepted = false;
              sendSystemMessage(p1, 'Trade blocked: insufficient Capacity or Backpack space.', 'system');
              sendSystemMessage(p2, 'Trade blocked: insufficient Capacity or Backpack space.', 'system');
              sendJson(p1.ws, { type: 'trade_update', trade });
              sendJson(p2.ws, { type: 'trade_update', trade });
              return;
            }

            p1.char.gold = p1.char.gold - trade.fromGold + trade.toGold;
            p2.char.gold = p2.char.gold - trade.toGold + trade.fromGold;

            let p1TransferredUid: string | null = null;
            let p2TransferredUid: string | null = null;

            if (p1Slot && trade.fromItemId) {
              p1TransferredUid = p1Qty === p1Slot.qty ? p1Slot.uid : nextId('inst');
              p1Slot.qty -= p1Qty;
              if (p1Slot.qty <= 0) {
                const idx = p1.char.backpack.indexOf(p1Slot);
                if (idx !== -1) p1.char.backpack.splice(idx, 1);
              }
            }
            if (p2Slot && trade.toItemId) {
              p2TransferredUid = p2Qty === p2Slot.qty ? p2Slot.uid : nextId('inst');
              p2Slot.qty -= p2Qty;
              if (p2Slot.qty <= 0) {
                const idx = p2.char.backpack.indexOf(p2Slot);
                if (idx !== -1) p2.char.backpack.splice(idx, 1);
              }
            }
            if (trade.fromItemId) {
              addItemToBackpack(p2.char, trade.fromItemId, p1Qty, true, p1TransferredUid || undefined);
            }
            if (trade.toItemId) {
              addItemToBackpack(p1.char, trade.toItemId, p2Qty, true, p2TransferredUid || undefined);
            }

            tradeHistory.push({
              id: trade.id,
              timestamp: Date.now(),
              fromId: p1.id,
              fromName: p1.char.name,
              toId: p2.id,
              toName: p2.char.name,
              fromGold: trade.fromGold,
              toGold: trade.toGold,
              fromItemId: trade.fromItemId,
              fromItemQty: trade.fromItemId ? p1Qty : 0,
              fromItemUid: p1TransferredUid,
              toItemId: trade.toItemId,
              toItemQty: trade.toItemId ? p2Qty : 0,
              toItemUid: p2TransferredUid,
            });
            if (tradeHistory.length > 200) tradeHistory.shift();

            sendSystemMessage(p1, `Trade with ${p2.char.name} completed!`, 'system');
            sendSystemMessage(p2, `Trade with ${p1.char.name} completed!`, 'system');
            p1.dirtySync = true;
            p2.dirtySync = true;
            trades.delete(tid);
            savedSessions.set(p1.id, cloneCharacterData(p1.char));
            savedSessions.set(p2.id, cloneCharacterData(p2.char));
            scheduleWorldPersist();
            sendJson(p1.ws, { type: 'trade_update', trade: null });
            sendJson(p2.ws, { type: 'trade_update', trade: null });
          } else {
            sendJson(p1.ws, { type: 'trade_update', trade });
            sendJson(p2.ws, { type: 'trade_update', trade });
          }
          break;
        }

        case 'trade_cancel': {
          const tid = typeof msg.tradeId === 'string' ? msg.tradeId : '';
          const trade = trades.get(tid);
          if (!trade) return;
          if (trade.fromId !== p.id && trade.toId !== p.id) return;
          trades.delete(tid);
          const p1 = players.get(trade.fromId);
          const p2 = players.get(trade.toId);
          if (p1) sendJson(p1.ws, { type: 'trade_update', trade: null });
          if (p2) sendJson(p2.ws, { type: 'trade_update', trade: null });
          break;
        }

        case 'chat': {
          const text = String(msg.text || '').trim().slice(0, 180);
          if (!text) return;

          // Classic Tibia spell-word casting via chat
          const matchedSpell = findSpellByWords(text);
          if (matchedSpell) {
            executeCastSpell(p, matchedSpell.id);
            return;
          }

          const channel: ChatMessage['channel'] =
            msg.channel === 'party'
              ? 'party'
              : msg.channel === 'guild'
              ? 'guild'
              : msg.channel === 'local'
              ? 'local'
              : msg.channel === 'trade'
              ? 'trade'
              : 'global';
          const chatMsg: ChatMessage = {
            id: nextId('chat'),
            channel,
            sender: p.char.guildTag ? `[${p.char.guildTag}] ${p.char.name}` : p.char.name,
            senderId: p.id,
            text,
            timestamp: Date.now(),
          };
          if (channel === 'local') {
            for (const other of players.values()) {
              if (other.id === p.id || (other.floor === p.floor && Math.hypot(other.x - p.x, other.z - p.z) <= 26)) {
                sendJson(other.ws, { type: 'chat', message: chatMsg });
              }
            }
          } else if (channel === 'party' && p.partyId) {
            const party = parties.get(p.partyId);
            if (party) {
              for (const mid of party.memberIds) {
                const mp = players.get(mid);
                if (mp) sendJson(mp.ws, { type: 'chat', message: chatMsg });
              }
            }
          } else if (channel === 'guild' && p.char.guildId) {
            for (const other of players.values()) {
              if (other.char.guildId === p.char.guildId) {
                sendJson(other.ws, { type: 'chat', message: chatMsg });
              }
            }
          } else {
            broadcast({ type: 'chat', message: chatMsg });
          }
          break;
        }
        case 'ack_cloud_save_seq': {
          const seq = typeof msg.saveSeq === 'number' && Number.isFinite(msg.saveSeq)
            ? Math.max(0, Math.min(999999999, Math.floor(msg.saveSeq)))
            : 0;
          if (seq > (p.char.saveSeq || 0)) {
            p.char.saveSeq = seq;
            savedSessions.set(p.id, cloneCharacterData(p.char));
            scheduleWorldPersist();
          }
          break;
        }
        case 'save_progress': {
          p.char.posX = Number(p.x.toFixed(2));
          p.char.posZ = Number(p.z.toFixed(2));
          p.char.floor = p.floor;
          p.char.zone = getZoneAt(p.x, p.z, p.floor);
          p.char.saveSeq = (p.char.saveSeq || 0) + 1;
          ensureNormalizedQuests(p.char);
          savedSessions.set(p.id, cloneCharacterData(p.char));
          const worldSaved = flushWorldStateSync(true);
          const portalSaved = flushPortalStateSync(true);
          const ok = worldSaved && portalSaved;
          if (!ok) {
            recordPersistenceEvent('saveAckFailures', `WS save_progress disk flush failed for ${p.id}`);
          }
          syncSelfCharacter(p);
          sendJson(p.ws, {
            type: 'save_ack',
            ok,
            error: ok ? undefined : 'Server could not write your save to disk. Please retry shortly.',
            savedAt: Date.now(),
            character: p.char,
          });
          break;
        }
      }
  };

  wss.on('connection', (ws, req) => {
    // Disable Nagle's algorithm so small real-time movement/pong frames flush immediately
    const rawSock = (ws as unknown as { _socket?: { setNoDelay?: (b: boolean) => void } })._socket;
    rawSock?.setNoDelay?.(true);
    ws.on('error', () => {
      // Prevent unhandled socket errors from destabilizing the server process
    });

    let playerId: string | null = null;
    const socketLimiter = createSocketRateLimiter({ maxPerSec: 60, maxPer10Sec: 300 });
    const wsCookieToken = parseCookieHeader(req.headers.cookie, 'er_session');
    wsAliveMap.set(ws, true);
    ws.on('pong', () => {
      wsAliveMap.set(ws, true);
    });

    ws.on('message', (raw) => {
      wsAliveMap.set(ws, true);
      if (!socketLimiter.allow()) {
        return;
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (!isPlainJsonObject(parsed) || typeof parsed.type !== 'string') {
        return;
      }
      const msg = parsed as Record<string, any>;

      if (msg.type === 'ping') {
        sendJson(ws, {
          type: 'pong',
          clientTime: typeof msg.clientTime === 'number' ? msg.clientTime : Date.now(),
          serverTime: Date.now(),
          serverTickAvgMs: Number(serverTickAvgMs.toFixed(2)),
          eventLoopLagMs: Number(eventLoopLagMs.toFixed(2)),
        });
        return;
      }

      if (msg.type === 'join') {
        if (playerId) return;
        const sp = processPlayerJoin(ws, msg, wsCookieToken, 'ws', null);
        if (sp) playerId = sp.id;
        return;
      }

      if (!playerId) return;
      const p = players.get(playerId);
      if (!p) return;
      handleClientMessage(p, msg);
    });

    ws.on('close', () => {
      if (!playerId) return;
      const leaving = players.get(playerId);
      if (!leaving) return;
      handlePlayerDisconnect(leaving, ws);
    });
  });

  // 15s WebSocket heartbeat ping to detect stalled/dropped Wi-Fi connections quickly
  setInterval(() => {
    for (const client of wss.clients) {
      if (wsAliveMap.get(client) === false) {
        try {
          client.terminate();
        } catch {
          // ignore
        }
        continue;
      }
      wsAliveMap.set(client, false);
      try {
        client.ping();
      } catch {
        // ignore
      }
    }
  }, 15_000);

  // Drift-compensated fixed 10Hz (100ms) authoritative simulation & AOI delta tick
  const FIXED_TICK_MS = 100;
  let nextTickAt = performance.now() + FIXED_TICK_MS;
  const runFixedTick = () => {
    const tStart = performance.now();
    try {
      serverTick();
    } catch (err) {
      console.error('serverTick error:', err);
    }
    const durMs = performance.now() - tStart;
    serverTickAvgMs = serverTickAvgMs * 0.9 + durMs * 0.1;
    if (durMs > serverTickMaxMs) serverTickMaxMs = durMs;
    const eldMeanMs = Math.max(0, eld.mean / 1e6 - 20);
    const eldMaxMs = Math.max(0, eld.max / 1e6 - 20);
    eventLoopLagMs = eventLoopLagMs * 0.8 + eldMeanMs * 0.2;
    if (eldMaxMs > eventLoopLagMaxMs) eventLoopLagMaxMs = eldMaxMs;

    nextTickAt += FIXED_TICK_MS;
    const nowPerf = performance.now();
    if (nowPerf - nextTickAt > FIXED_TICK_MS * 3) {
      // Prevent runaway catch-up bursts after OS sleep / GC pause
      nextTickAt = nowPerf + FIXED_TICK_MS;
    }
    const delay = Math.max(10, Math.round(nextTickAt - nowPerf));
    setTimeout(runFixedTick, delay);
  };
  setTimeout(runFixedTick, FIXED_TICK_MS);

  setInterval(() => {
    void flushWorldStateAsync();
    void flushPortalStateAsync();
    const nowSweep = Date.now();
    // 1. Detect live Premium expirations for online players and push updates immediately
    for (const live of players.values()) {
      const canonicalId = resolveCanonicalAccountIdForPlayer(live);
      if (!canonicalId) continue;
      const wasActive = premiumLastActiveByPlayerId.get(live.id) ?? false;
      const nowActive = isPlayerIceContinentPremium(live, nowSweep);
      if (wasActive && !nowActive) {
        recordPremiumExpiredIfNeeded(canonicalId, nowSweep);
        syncPremiumToOnlineAccount(canonicalId, 'expired');
      } else if (!wasActive && nowActive) {
        syncPremiumToOnlineAccount(canonicalId, 'retry');
      } else {
        premiumLastActiveByPlayerId.set(live.id, nowActive);
      }
      // Safely return any online player inside a Premium realm when membership expires
      if (!nowActive && (isInsideAnyPremiumRegionWorld(live.x, live.z) || isAnyPremiumRegionZone(live.char.zone))) {
        relocatePlayerFromExpiredPremiumZone(
          live,
          'Your Premium Membership expired — returned safely to Eldoria Temple. All items, gold, and progress are preserved.'
        );
      }
    }
    // 2. Durable retry queue: recover any interrupted Premium synchronizations automatically
    for (const pendingAccountId of getPendingSyncAccounts()) {
      const retryRes = syncPremiumToOnlineAccount(pendingAccountId, 'retry');
      markPremiumSyncResult(pendingAccountId, retryRes.ok, nowSweep, retryRes.error, true);
    }
  }, 15_000);

  // Explicit environment identity validation (non-secret)
  const bootEnvIdentity = getEnvironmentIdentity();
  if (bootEnvIdentity.mismatchWarnings.length > 0) {
    console.warn('ENVIRONMENT IDENTITY WARNINGS:', {
      environmentId: bootEnvIdentity.environmentId,
      warnings: bootEnvIdentity.mismatchWarnings,
    });
  }
  trackCharacterCountSnapshot(savedSessions.size, 'startup');

  // Automated versioned checksummed backups: frequent (startup + 30m), daily (24h), weekly (7d)
  const ensureTieredBackups = () => {
    trackCharacterCountSnapshot(savedSessions.size, 'periodic_backup');
    const snaps = listBackupSnapshots();
    const now = Date.now();
    const latestDaily = snaps.find((s) => s.tier === 'daily' && s.verified)?.createdAt || 0;
    const latestWeekly = snaps.find((s) => s.tier === 'weekly' && s.verified)?.createdAt || 0;
    if (now - latestDaily >= 24 * 3_600_000) {
      createAutomatedBackupSnapshot('daily_auto', 'daily');
    }
    if (now - latestWeekly >= 7 * 24 * 3_600_000) {
      createAutomatedBackupSnapshot('weekly_auto', 'weekly');
    }
    void cloudBackupService.flushPendingUploads();
  };
  const backupInterval = setInterval(() => {
    createAutomatedBackupSnapshot('periodic', 'frequent');
    ensureTieredBackups();
  }, 30 * 60_000);
  backupInterval.unref?.();

  setCommercialEventLogger((kind, detail) => {
    if (kind === 'empty_overwrite_blocked' || kind === 'empty_overwrite_over_corrupt_blocked' || kind === 'quarantined_empty_write_blocked') {
      recordPersistenceEvent('emptyOverwriteBlocked', detail);
      appendAuditLog('commercial_empty_overwrite_blocked', 'system', detail, 'security');
    } else if (kind === 'corrupt_quarantined') {
      recordPersistenceEvent('corruptedSnapshotsRejected', detail);
      appendAuditLog('commercial_corrupt_quarantined', 'system', detail, 'warn');
    } else if (kind !== 'recovered_from_backup') {
      recordPersistenceEvent('saveAckFailures', detail);
    }
  });
  setExpansionEventLogger((kind, detail) => {
    if (kind === 'empty_overwrite_blocked' || kind === 'empty_overwrite_over_corrupt_blocked' || kind === 'quarantined_empty_write_blocked') {
      recordPersistenceEvent('emptyOverwriteBlocked', detail);
      appendAuditLog('expansion_empty_overwrite_blocked', 'system', detail, 'security');
    } else if (kind === 'corrupt_quarantined') {
      recordPersistenceEvent('corruptedSnapshotsRejected', detail);
      appendAuditLog('expansion_corrupt_quarantined', 'system', detail, 'warn');
    } else if (kind !== 'recovered_from_backup') {
      recordPersistenceEvent('saveAckFailures', detail);
    }
  });

  const handleShutdown = () => {
    for (const live of players.values()) {
      live.char.posX = Number(live.x.toFixed(2));
      live.char.posZ = Number(live.z.toFixed(2));
      live.char.floor = live.floor;
      live.char.zone = getZoneAt(live.x, live.z, live.floor);
      live.char.saveSeq = (live.char.saveSeq || 0) + 1;
      savedSessions.set(live.id, cloneCharacterData(live.char));
    }
    if (players.size > 0) {
      worldStateDirty = true;
    }
    const worldOk = flushWorldStateSync(true);
    const portalOk = flushPortalStateSync(true);
    const commercialOk = flushCommercialStateSync(true);
    const expansionOk = flushExpansionStateSync(true);
    const snap = createAutomatedBackupSnapshot('shutdown', 'frequent');
    if (!worldOk || !portalOk || !commercialOk || !expansionOk || !snap.ok) {
      console.error('SHUTDOWN PERSISTENCE WARNING:', {
        worldOk,
        portalOk,
        commercialOk,
        expansionOk,
        backupOk: snap.ok,
        backupVerified: snap.verified,
      });
    }
    process.exit(0);
  };
  process.once('SIGINT', handleShutdown);
  process.once('SIGTERM', handleShutdown);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Eternal Realms authoritative server listening on http://0.0.0.0:${PORT}`);
    setImmediate(() => {
      createAutomatedBackupSnapshot('startup', 'frequent');
      ensureTieredBackups();
    });
  });
}

startServer().catch((err) => {
  console.error('Failed to start Eternal Realms server:', err);
  process.exit(1);
});
