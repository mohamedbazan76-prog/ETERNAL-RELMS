import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { safeLoadJsonWithRecovery, safeWriteJsonAtomic } from './safePersistence.ts';
import {
  buildPaymobHmacString,
  type ArenaMatchRecord,
  type ArenaRatingRecord,
  type GuildBankRecord,
  type GuildScrimSchedule,
  type HouseChestRecord,
  type LoginRewardState,
  type MarketListing,
  type PaymentOrder,
  type PaymentTransaction,
} from '../shared/commercialSystems.ts';

interface CommercialStateFile {
  version: 1;
  savedAt?: number;
  orders: PaymentOrder[];
  transactions: PaymentTransaction[];
  processedWebhookTxIds: string[];
  marketListings: MarketListing[];
  guildBanks: Record<string, GuildBankRecord>;
  scrimSchedules: GuildScrimSchedule[];
  arenaRatings: Record<string, ArenaRatingRecord>;
  arenaMatches: ArenaMatchRecord[];
  loginRewards: Record<string, LoginRewardState>;
  cosmeticUnlocks: Record<string, string[]>;
  houseChests: Record<string, HouseChestRecord>;
  bossLastKilledMs: Record<string, number>;
}

const DATA_DIR = process.env.ER_DATA_DIR
  ? path.resolve(process.env.ER_DATA_DIR)
  : path.resolve('data');
const STATE_PATH = path.join(DATA_DIR, 'commercial_state.json');
const STATE_BACKUP_PATH = `${STATE_PATH}.bak`;
const AUTO_BACKUPS_DIR = path.join(DATA_DIR, 'auto-backups');

function createEmptyState(): CommercialStateFile {
  return {
    version: 1,
    savedAt: 0,
    orders: [],
    transactions: [],
    processedWebhookTxIds: [],
    marketListings: [],
    guildBanks: {},
    scrimSchedules: [],
    arenaRatings: {},
    arenaMatches: [],
    loginRewards: {},
    cosmeticUnlocks: {},
    houseChests: {},
    bossLastKilledMs: {},
  };
}

let state: CommercialStateFile = createEmptyState();
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let commercialQuarantinedWithoutRecovery = false;
let commercialWriteLock = false;
let lastSuccessfulCommercialSaveAt: number | null = null;
let commercialEventLogger: ((event: string, detail: string) => void) | null = null;

export function setCommercialEventLogger(fn: (event: string, detail: string) => void): void {
  commercialEventLogger = fn;
}

export function getLastCommercialSaveAt(): number | null {
  return lastSuccessfulCommercialSaveAt;
}

export function isCommercialQuarantined(): boolean {
  return commercialQuarantinedWithoutRecovery;
}

function isCommercialDataNonEmpty(s: Partial<CommercialStateFile> | null | undefined): boolean {
  if (!s || typeof s !== 'object') return false;
  return (
    (Array.isArray(s.orders) && s.orders.length > 0) ||
    (Array.isArray(s.transactions) && s.transactions.length > 0) ||
    (s.guildBanks && typeof s.guildBanks === 'object' && Object.keys(s.guildBanks).length > 0) ||
    (s.houseChests && typeof s.houseChests === 'object' && Object.keys(s.houseChests).length > 0) ||
    (Array.isArray(s.marketListings) && s.marketListings.length > 0)
  );
}

function findCommercialSnapshotFallback(): string | null {
  try {
    if (!fs.existsSync(AUTO_BACKUPS_DIR)) return null;
    const dirs = fs
      .readdirSync(AUTO_BACKUPS_DIR, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
      .map((d) => d.name)
      .sort((a, b) => b.localeCompare(a));
    for (const dirName of dirs) {
      const candidate = path.join(AUTO_BACKUPS_DIR, dirName, 'commercial_state.json');
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
  } catch {
    // ignore snapshot scan error
  }
  return null;
}

function hydrateCommercialState(raw: Partial<CommercialStateFile>): CommercialStateFile {
  return {
    version: 1,
    savedAt: typeof raw.savedAt === 'number' && Number.isFinite(raw.savedAt) ? raw.savedAt : Date.now(),
    orders: Array.isArray(raw.orders) ? raw.orders : [],
    transactions: Array.isArray(raw.transactions) ? raw.transactions : [],
    processedWebhookTxIds: Array.isArray(raw.processedWebhookTxIds) ? raw.processedWebhookTxIds : [],
    marketListings: Array.isArray(raw.marketListings) ? raw.marketListings : [],
    guildBanks: raw.guildBanks && typeof raw.guildBanks === 'object' ? raw.guildBanks : {},
    scrimSchedules: Array.isArray(raw.scrimSchedules) ? raw.scrimSchedules : [],
    arenaRatings: raw.arenaRatings && typeof raw.arenaRatings === 'object' ? raw.arenaRatings : {},
    arenaMatches: Array.isArray(raw.arenaMatches) ? raw.arenaMatches : [],
    loginRewards: raw.loginRewards && typeof raw.loginRewards === 'object' ? raw.loginRewards : {},
    cosmeticUnlocks: raw.cosmeticUnlocks && typeof raw.cosmeticUnlocks === 'object' ? raw.cosmeticUnlocks : {},
    houseChests: raw.houseChests && typeof raw.houseChests === 'object' ? raw.houseChests : {},
    bossLastKilledMs: raw.bossLastKilledMs && typeof raw.bossLastKilledMs === 'object' ? raw.bossLastKilledMs : {},
  };
}

export function loadCommercialState(): void {
  const loaded = safeLoadJsonWithRecovery<Partial<CommercialStateFile>>({
    filePath: STATE_PATH,
    backupPath: STATE_BACKUP_PATH,
    findSnapshotFallback: findCommercialSnapshotFallback,
    validateLoaded: (raw) => typeof raw === 'object' && raw !== null,
  });

  if (loaded.source === 'corrupt_quarantined') {
    commercialQuarantinedWithoutRecovery = true;
    state = createEmptyState();
    commercialEventLogger?.(
      'corrupt_quarantined',
      `Quarantined corrupt commercial_state.json to ${loaded.quarantinedPath || 'backup'}; refusing empty overwrite`
    );
    return;
  }

  if (loaded.data) {
    commercialQuarantinedWithoutRecovery = false;
    state = hydrateCommercialState(loaded.data);
    if (loaded.source === 'backup' || loaded.source === 'snapshot') {
      commercialEventLogger?.('recovered_from_backup', `Recovered commercial_state.json from ${loaded.source}`);
      flushCommercialStateSync(true);
    }
    return;
  }

  commercialQuarantinedWithoutRecovery = false;
  state = createEmptyState();
}

export function flushCommercialStateSync(force = false): boolean {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (commercialWriteLock) {
    return false;
  }
  commercialWriteLock = true;
  try {
    const payload: CommercialStateFile = {
      ...state,
      savedAt: Date.now(),
    };
    const res = safeWriteJsonAtomic<CommercialStateFile>({
      filePath: STATE_PATH,
      backupPath: STATE_BACKUP_PATH,
      payload,
      pretty: true,
      forceWrite: force,
      quarantinedWithoutRecovery: commercialQuarantinedWithoutRecovery,
      isExistingNonEmpty: (ex) => isCommercialDataNonEmpty(ex),
      isIncomingEmpty: (inc) => !isCommercialDataNonEmpty(inc),
      extractTimestamp: (obj) => (typeof obj.savedAt === 'number' && obj.savedAt > 0 ? obj.savedAt : null),
      onEvent: (kind, detail) => commercialEventLogger?.(kind, detail),
    });
    if (res.ok) {
      state.savedAt = payload.savedAt;
      lastSuccessfulCommercialSaveAt = payload.savedAt!;
      if (isCommercialDataNonEmpty(state)) {
        commercialQuarantinedWithoutRecovery = false;
      }
      return true;
    }
    return false;
  } finally {
    commercialWriteLock = false;
  }
}

function scheduleFlush(): void {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flushCommercialStateSync();
  }, 400);
}

/**
 * Constant-time Paymob HMAC-SHA512 signature verification.
 */
export function computePaymobHmacHex(obj: Record<string, any>, secret: string): string {
  const payload = buildPaymobHmacString(obj);
  return crypto.createHmac('sha512', secret).update(payload, 'utf8').digest('hex');
}

export function verifyPaymobHmac(
  obj: Record<string, any>,
  receivedHmac: string | undefined,
  secret: string | undefined
): boolean {
  if (!secret || !receivedHmac || typeof receivedHmac !== 'string') return false;
  const cleanReceived = receivedHmac.trim().toLowerCase();
  if (!/^[0-9a-f]{128}$/.test(cleanReceived)) return false;
  const expected = computePaymobHmacHex(obj, secret).toLowerCase();
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(cleanReceived, 'hex'));
  } catch {
    return false;
  }
}

export function makeCommercialId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function resetCommercialStateForTests(): void {
  state = createEmptyState();
  commercialQuarantinedWithoutRecovery = false;
  commercialWriteLock = false;
}

// ---------- Orders & Transactions ----------
export function addPaymentOrder(order: PaymentOrder): PaymentOrder {
  state.orders.unshift(order);
  if (state.orders.length > 2000) state.orders.length = 2000;
  scheduleFlush();
  return order;
}

export function getPaymentOrderById(orderId: string): PaymentOrder | undefined {
  return state.orders.find((o) => o.id === orderId);
}

export function findPaymentOrderByPaymobId(paymobOrderId: string): PaymentOrder | undefined {
  if (!paymobOrderId) return undefined;
  return state.orders.find((o) => o.paymobOrderId === paymobOrderId);
}

export function hasInstaPayReference(normalizedRef: string): boolean {
  if (!normalizedRef) return false;
  return state.orders.some(
    (o) =>
      o.referenceNumber &&
      o.referenceNumber === normalizedRef &&
      (o.status === 'pending' || o.status === 'paid')
  );
}

export function listOrdersForAccount(accountId: string): PaymentOrder[] {
  return state.orders.filter((o) => o.accountId === accountId);
}

export function listOrdersForAccounts(accountIds: Iterable<string>): PaymentOrder[] {
  const idSet = new Set(Array.from(accountIds).filter(Boolean));
  if (idSet.size === 0) return [];
  return state.orders.filter((o) => idSet.has(o.accountId));
}

export function listAllPaidOrders(): PaymentOrder[] {
  return state.orders.filter((o) => o.status === 'paid');
}

export function listAllOrders(statusFilter?: string): PaymentOrder[] {
  if (statusFilter && ['pending', 'paid', 'rejected', 'failed', 'refunded'].includes(statusFilter)) {
    return state.orders.filter((o) => o.status === statusFilter);
  }
  return state.orders;
}

export function updatePaymentOrder(order: PaymentOrder): PaymentOrder {
  const idx = state.orders.findIndex((o) => o.id === order.id);
  if (idx >= 0) state.orders[idx] = order;
  else state.orders.unshift(order);
  scheduleFlush();
  return order;
}

export function hasProcessedWebhookTx(externalTxId: string): boolean {
  return state.processedWebhookTxIds.includes(externalTxId);
}

export function markProcessedWebhookTx(externalTxId: string): void {
  if (!externalTxId || state.processedWebhookTxIds.includes(externalTxId)) return;
  state.processedWebhookTxIds.push(externalTxId);
  if (state.processedWebhookTxIds.length > 5000) {
    state.processedWebhookTxIds.splice(0, state.processedWebhookTxIds.length - 5000);
  }
  scheduleFlush();
}

export function addPaymentTransaction(tx: PaymentTransaction): PaymentTransaction {
  state.transactions.unshift(tx);
  if (state.transactions.length > 2000) state.transactions.length = 2000;
  scheduleFlush();
  return tx;
}

export function hasTransactionForOrder(orderId: string): boolean {
  if (!orderId) return false;
  return state.transactions.some((t) => t.orderId === orderId);
}

export function getTransactionForOrder(orderId: string): PaymentTransaction | undefined {
  if (!orderId) return undefined;
  return state.transactions.find((t) => t.orderId === orderId);
}

export function patchOrderSyncStatus(
  orderId: string,
  patch: {
    syncStatus: 'synced' | 'pending' | 'failed';
    lastSyncedAtMs?: number;
    lastSyncError?: string;
    incrementAttempts?: boolean;
  },
  flushNow = true
): PaymentOrder | undefined {
  const idx = state.orders.findIndex((o) => o.id === orderId);
  if (idx < 0) return undefined;
  const current = state.orders[idx];
  const updated: PaymentOrder = {
    ...current,
    syncStatus: patch.syncStatus,
    lastSyncedAtMs: patch.syncStatus === 'synced' ? patch.lastSyncedAtMs ?? Date.now() : current.lastSyncedAtMs,
    lastSyncError: patch.syncStatus === 'synced' ? undefined : patch.lastSyncError,
    syncAttempts: (current.syncAttempts || 0) + (patch.incrementAttempts ? 1 : 0),
    updatedAtMs: Date.now(),
  };
  state.orders[idx] = updated;
  if (flushNow) flushCommercialStateSync();
  else scheduleFlush();
  return updated;
}

export function listTransactionsForAccount(accountId: string): PaymentTransaction[] {
  return state.transactions.filter((t) => t.accountId === accountId);
}

export function listTransactionsForAccounts(accountIds: Iterable<string>): PaymentTransaction[] {
  const idSet = new Set(Array.from(accountIds).filter(Boolean));
  if (idSet.size === 0) return [];
  return state.transactions.filter((t) => idSet.has(t.accountId));
}

// ---------- Market Board ----------
export function listMarketListings(statusFilter: 'active' | 'all' = 'active'): MarketListing[] {
  if (statusFilter === 'all') return state.marketListings;
  return state.marketListings.filter((l) => l.status === 'active');
}

export function getMarketListingById(id: string): MarketListing | undefined {
  return state.marketListings.find((l) => l.id === id);
}

export function countActiveListingsByAccount(accountId: string): number {
  return state.marketListings.filter((l) => l.sellerAccountId === accountId && l.status === 'active').length;
}

export function addMarketListing(listing: MarketListing): MarketListing {
  state.marketListings.unshift(listing);
  if (state.marketListings.length > 1500) state.marketListings.length = 1500;
  scheduleFlush();
  return listing;
}

export function saveMarketListing(listing: MarketListing): void {
  const idx = state.marketListings.findIndex((l) => l.id === listing.id);
  if (idx >= 0) state.marketListings[idx] = listing;
  scheduleFlush();
}

// ---------- Guild Banks & Scrims ----------
export function getOrCreateGuildBank(guildId: string): GuildBankRecord {
  let rec = state.guildBanks[guildId];
  if (!rec) {
    rec = {
      guildId,
      gold: 0,
      items: [],
      withdrawDailyLimitGold: 5000,
      logs: [],
      updatedAtMs: Date.now(),
    };
    state.guildBanks[guildId] = rec;
  }
  return rec;
}

export function saveGuildBank(rec: GuildBankRecord): void {
  state.guildBanks[rec.guildId] = rec;
  scheduleFlush();
}

export function listGuildScrims(guildId?: string): GuildScrimSchedule[] {
  if (!guildId) return state.scrimSchedules.slice(0, 50);
  return state.scrimSchedules.filter((s) => s.guildId === guildId).slice(0, 30);
}

export function addGuildScrim(scrim: GuildScrimSchedule): GuildScrimSchedule {
  state.scrimSchedules.unshift(scrim);
  if (state.scrimSchedules.length > 200) state.scrimSchedules.length = 200;
  scheduleFlush();
  return scrim;
}

// ---------- Ranked PvP Arena ----------
export function getArenaRating(accountId: string): ArenaRatingRecord | undefined {
  return state.arenaRatings[accountId];
}

export function setArenaRating(rec: ArenaRatingRecord): void {
  state.arenaRatings[rec.accountId] = rec;
  scheduleFlush();
}

export function listArenaLeaderboard(limit = 30): ArenaRatingRecord[] {
  return Object.values(state.arenaRatings)
    .sort((a, b) => b.elo - a.elo || b.wins - a.wins)
    .slice(0, limit);
}

export function listRecentArenaMatches(limit = 20): ArenaMatchRecord[] {
  return state.arenaMatches.slice(0, limit);
}

export function countPairMatchesToday(accA: string, accB: string, dayKey: string): number {
  return state.arenaMatches.filter(
    (m) =>
      m.dayKey === dayKey &&
      ((m.winnerAccountId === accA && m.loserAccountId === accB) ||
        (m.winnerAccountId === accB && m.loserAccountId === accA))
  ).length;
}

export function addArenaMatch(match: ArenaMatchRecord): ArenaMatchRecord {
  state.arenaMatches.unshift(match);
  if (state.arenaMatches.length > 500) state.arenaMatches.length = 500;
  scheduleFlush();
  return match;
}

// ---------- Retention: Login Rewards & Cosmetics & Boss Timers ----------
export function getLoginRewardState(accountId: string): LoginRewardState | undefined {
  return state.loginRewards[accountId];
}

export function setLoginRewardState(rec: LoginRewardState): void {
  state.loginRewards[rec.accountId] = rec;
  scheduleFlush();
}

export function getCosmeticUnlocks(accountId: string): string[] {
  return state.cosmeticUnlocks[accountId] || [];
}

export function addCosmeticUnlock(accountId: string, cosmeticId: string): string[] {
  const existing = state.cosmeticUnlocks[accountId] || [];
  if (!existing.includes(cosmeticId)) {
    state.cosmeticUnlocks[accountId] = [...existing, cosmeticId];
    scheduleFlush();
  }
  return state.cosmeticUnlocks[accountId];
}

export function getHouseChest(houseId: string): HouseChestRecord {
  let rec = state.houseChests[houseId];
  if (!rec) {
    rec = { houseId, items: [], updatedAtMs: Date.now() };
    state.houseChests[houseId] = rec;
  }
  return rec;
}

export function setHouseChest(rec: HouseChestRecord): void {
  state.houseChests[rec.houseId] = rec;
  scheduleFlush();
}

const TRACKED_BOSS_IDS = new Set([
  'frost_sovereign',
  'glacial_behemoth',
  'lich_king_borealis',
  'vizier_amenhotep_miniboss',
  'abyssal_leviathan',
]);

export function recordBossKillTimestamp(bossId: string, atMs = Date.now()): void {
  if (!TRACKED_BOSS_IDS.has(bossId)) return;
  state.bossLastKilledMs[bossId] = atMs;
  scheduleFlush();
}

export function getBossLastKilledMap(): Record<string, number> {
  return { ...state.bossLastKilledMs };
}

loadCommercialState();
