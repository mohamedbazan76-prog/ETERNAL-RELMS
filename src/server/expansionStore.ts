import fs from 'node:fs';
import path from 'node:path';
import { safeLoadJsonWithRecovery, safeWriteJsonAtomic } from './safePersistence.ts';
import {
  DAILY_TASKS,
  EXPANSION_QUESTS,
  WEEKLY_TASKS,
  getUtcDayKey,
  getUtcWeekKey,
} from '../shared/expansionQuestsEvents.ts';
import {
  HOUSE_DEFINITIONS,
  buildPremiumStatusSnapshot,
  grantPremiumDays,
  isPremiumActive,
  normalizePremiumRecord,
  revokePremium,
  type GrantPremiumMeta,
  type HouseOwnershipRecord,
  type PremiumNotificationPacket,
  type PremiumRecord,
  type PremiumStatusSnapshot,
} from '../shared/housingPremium.ts';

export interface ExpansionProgressBucket {
  kills: number;
  claimed: boolean;
}

export interface PlayerExpansionProgress {
  quests: Record<string, ExpansionProgressBucket>;
  dailyKey: string;
  daily: Record<string, ExpansionProgressBucket>;
  weeklyKey: string;
  weekly: Record<string, ExpansionProgressBucket>;
}

export interface AppliedEntitlementGrant {
  idempotencyKey: string;
  accountId: string;
  orderId?: string;
  transactionId?: string;
  daysGranted: number;
  expiresAtMs: number;
  appliedAtMs: number;
  grantedBy: string;
}

export type PremiumAuditEventType =
  | 'granted'
  | 'extended'
  | 'revoked'
  | 'expired'
  | 'sync_ok'
  | 'sync_failed'
  | 'sync_retried'
  | 'duplicate_blocked'
  | 'reconciled';

export interface PremiumAuditEntry {
  id: string;
  atMs: number;
  accountId: string;
  event: PremiumAuditEventType;
  actor: string;
  detail: string;
  orderId?: string;
  expiresAtMs?: number;
}

interface ExpansionStateFile {
  version: 1;
  savedAt?: number;
  premiumAccounts: Record<string, PremiumRecord>;
  houses: Record<string, HouseOwnershipRecord>;
  progress: Record<string, PlayerExpansionProgress>;
  // Additive fields (backward-compatible with existing version: 1 files)
  appliedEntitlementKeys?: Record<string, AppliedEntitlementGrant>;
  premiumAuditLog?: PremiumAuditEntry[];
  pendingSyncAccounts?: string[];
}

const DATA_DIR = process.env.ER_DATA_DIR
  ? path.resolve(process.env.ER_DATA_DIR)
  : path.resolve('data');
const STATE_PATH = path.join(DATA_DIR, 'expansion_state.json');
const STATE_BACKUP_PATH = `${STATE_PATH}.bak`;
const AUTO_BACKUPS_DIR = path.join(DATA_DIR, 'auto-backups');

let accountResolver: (idOrAlias: string) => string = (id) => id;

export function setPremiumAccountResolver(fn: (idOrAlias: string) => string): void {
  if (typeof fn === 'function') {
    accountResolver = fn;
  }
}

function resolveCanonical(accountId: string): string {
  const raw = String(accountId || '').trim();
  if (!raw) return '';
  try {
    return accountResolver(raw) || raw;
  } catch {
    return raw;
  }
}

function createEmptyExpansionState(): ExpansionStateFile {
  return {
    version: 1,
    savedAt: 0,
    premiumAccounts: {},
    houses: {},
    progress: {},
    appliedEntitlementKeys: {},
    premiumAuditLog: [],
    pendingSyncAccounts: [],
  };
}

let state: ExpansionStateFile = createEmptyExpansionState();
let lastLoadedMtimeMs = 0;
let lastLoadedSize = -1;
let lastReloadCheckAt = 0;
let skipAutoReloadForTests = false;
let expansionQuarantinedWithoutRecovery = false;
let expansionWriteLock = false;
let lastSuccessfulExpansionSaveAt: number | null = null;
let expansionEventLogger: ((event: string, detail: string) => void) | null = null;

let flushTimer: ReturnType<typeof setTimeout> | null = null;

export function setExpansionEventLogger(fn: (event: string, detail: string) => void): void {
  expansionEventLogger = fn;
}

export function getLastExpansionSaveAt(): number | null {
  return lastSuccessfulExpansionSaveAt;
}

export function isExpansionQuarantined(): boolean {
  return expansionQuarantinedWithoutRecovery;
}

function isExpansionDataNonEmpty(s: Partial<ExpansionStateFile> | null | undefined): boolean {
  if (!s || typeof s !== 'object') return false;
  const hasPremium = Boolean(s.premiumAccounts && Object.keys(s.premiumAccounts).length > 0);
  const hasOwnedHouse = Boolean(
    s.houses && Object.values(s.houses).some((h) => Boolean(h && h.ownerAccountId))
  );
  const hasProgress = Boolean(s.progress && Object.keys(s.progress).length > 0);
  const hasGrants = Boolean(s.appliedEntitlementKeys && Object.keys(s.appliedEntitlementKeys).length > 0);
  return hasPremium || hasOwnedHouse || hasProgress || hasGrants;
}

function findExpansionSnapshotFallback(): string | null {
  try {
    if (!fs.existsSync(AUTO_BACKUPS_DIR)) return null;
    const dirs = fs
      .readdirSync(AUTO_BACKUPS_DIR, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
      .map((d) => d.name)
      .sort((a, b) => b.localeCompare(a));
    for (const dirName of dirs) {
      const candidate = path.join(AUTO_BACKUPS_DIR, dirName, 'expansion_state.json');
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
  } catch {
    // ignore snapshot scan error
  }
  return null;
}

function captureDiskFingerprint(): void {
  try {
    if (fs.existsSync(STATE_PATH)) {
      const st = fs.statSync(STATE_PATH);
      lastLoadedMtimeMs = st.mtimeMs;
      lastLoadedSize = st.size;
    } else {
      lastLoadedMtimeMs = 0;
      lastLoadedSize = -1;
    }
  } catch {
    // ignore stat errors
  }
}

export function getExpansionStatePath(): string {
  return STATE_PATH;
}

function ensureDefaultHouses() {
  const now = Date.now();
  for (const h of HOUSE_DEFINITIONS) {
    if (!state.houses[h.id]) {
      state.houses[h.id] = {
        houseId: h.id,
        ownerAccountId: null,
        ownerCharacterId: null,
        ownerName: null,
        purchasedAtMs: 0,
        furniture: [],
        updatedAtMs: now,
      };
    }
  }
}

function ensureAdditiveMaps() {
  if (!state.appliedEntitlementKeys || typeof state.appliedEntitlementKeys !== 'object') {
    state.appliedEntitlementKeys = {};
  }
  if (!Array.isArray(state.premiumAuditLog)) {
    state.premiumAuditLog = [];
  }
  if (!Array.isArray(state.pendingSyncAccounts)) {
    state.pendingSyncAccounts = [];
  }
}

function appendPremiumAudit(entry: Omit<PremiumAuditEntry, 'id' | 'atMs'>, atMs = Date.now()): void {
  ensureAdditiveMaps();
  state.premiumAuditLog!.unshift({
    id: `pa_${atMs.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    atMs,
    ...entry,
  });
  if (state.premiumAuditLog!.length > 500) {
    state.premiumAuditLog!.length = 500;
  }
}

export function loadExpansionState(): void {
  const loaded = safeLoadJsonWithRecovery<Partial<ExpansionStateFile>>({
    filePath: STATE_PATH,
    backupPath: STATE_BACKUP_PATH,
    findSnapshotFallback: findExpansionSnapshotFallback,
    validateLoaded: (raw) => typeof raw === 'object' && raw !== null,
  });

  if (loaded.source === 'corrupt_quarantined') {
    expansionQuarantinedWithoutRecovery = true;
    state = createEmptyExpansionState();
    expansionEventLogger?.(
      'corrupt_quarantined',
      `Quarantined corrupt expansion_state.json to ${loaded.quarantinedPath || 'backup'}; refusing empty overwrite`
    );
    ensureAdditiveMaps();
    ensureDefaultHouses();
    skipAutoReloadForTests = false;
    captureDiskFingerprint();
    return;
  }

  if (loaded.data) {
    const raw = loaded.data;
    expansionQuarantinedWithoutRecovery = false;
    state = {
      version: 1,
      savedAt: typeof raw.savedAt === 'number' && Number.isFinite(raw.savedAt) ? raw.savedAt : Date.now(),
      premiumAccounts: raw.premiumAccounts && typeof raw.premiumAccounts === 'object' ? raw.premiumAccounts : {},
      houses: raw.houses && typeof raw.houses === 'object' ? raw.houses : {},
      progress: raw.progress && typeof raw.progress === 'object' ? raw.progress : {},
      appliedEntitlementKeys:
        raw.appliedEntitlementKeys && typeof raw.appliedEntitlementKeys === 'object'
          ? raw.appliedEntitlementKeys
          : {},
      premiumAuditLog: Array.isArray(raw.premiumAuditLog) ? raw.premiumAuditLog : [],
      pendingSyncAccounts: Array.isArray(raw.pendingSyncAccounts) ? raw.pendingSyncAccounts : [],
    };
  } else {
    expansionQuarantinedWithoutRecovery = false;
    state = createEmptyExpansionState();
  }

  ensureAdditiveMaps();
  ensureDefaultHouses();
  skipAutoReloadForTests = false;
  captureDiskFingerprint();

  if (loaded.source === 'backup' || loaded.source === 'snapshot') {
    expansionEventLogger?.('recovered_from_backup', `Recovered expansion_state.json from ${loaded.source}`);
    flushExpansionStateSync(true);
  }
}

export function reloadExpansionStateIfChangedOnDisk(force = false): boolean {
  if (skipAutoReloadForTests && !force) return false;
  const now = Date.now();
  if (!force && now - lastReloadCheckAt < 250) return false;
  lastReloadCheckAt = now;
  try {
    if (!fs.existsSync(STATE_PATH)) return false;
    const st = fs.statSync(STATE_PATH);
    if (!force && st.mtimeMs === lastLoadedMtimeMs && st.size === lastLoadedSize) {
      return false;
    }
    const rawText = fs.readFileSync(STATE_PATH, 'utf8');
    const raw = JSON.parse(rawText) as Partial<ExpansionStateFile>;
    if (!raw || typeof raw !== 'object') return false;
    state = {
      version: 1,
      savedAt: typeof raw.savedAt === 'number' && Number.isFinite(raw.savedAt) ? raw.savedAt : state.savedAt,
      premiumAccounts: raw.premiumAccounts && typeof raw.premiumAccounts === 'object' ? raw.premiumAccounts : state.premiumAccounts,
      houses: raw.houses && typeof raw.houses === 'object' ? raw.houses : state.houses,
      progress: raw.progress && typeof raw.progress === 'object' ? raw.progress : state.progress,
      appliedEntitlementKeys:
        raw.appliedEntitlementKeys && typeof raw.appliedEntitlementKeys === 'object'
          ? raw.appliedEntitlementKeys
          : state.appliedEntitlementKeys || {},
      premiumAuditLog: Array.isArray(raw.premiumAuditLog) ? raw.premiumAuditLog : state.premiumAuditLog || [],
      pendingSyncAccounts: Array.isArray(raw.pendingSyncAccounts)
        ? raw.pendingSyncAccounts
        : state.pendingSyncAccounts || [],
    };
    expansionQuarantinedWithoutRecovery = false;
    ensureAdditiveMaps();
    ensureDefaultHouses();
    lastLoadedMtimeMs = st.mtimeMs;
    lastLoadedSize = st.size;
    return true;
  } catch {
    // Keep existing in-memory state intact if file is mid-write or temporarily unreadable
    return false;
  }
}

export function flushExpansionStateSync(force = false): boolean {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (expansionWriteLock) {
    return false;
  }
  expansionWriteLock = true;
  try {
    const payload: ExpansionStateFile = {
      ...state,
      savedAt: Date.now(),
    };
    const res = safeWriteJsonAtomic<ExpansionStateFile>({
      filePath: STATE_PATH,
      backupPath: STATE_BACKUP_PATH,
      payload,
      pretty: true,
      forceWrite: force,
      quarantinedWithoutRecovery: expansionQuarantinedWithoutRecovery,
      isExistingNonEmpty: (ex) => isExpansionDataNonEmpty(ex),
      isIncomingEmpty: (inc) => !isExpansionDataNonEmpty(inc),
      extractTimestamp: (obj) => (typeof obj.savedAt === 'number' && obj.savedAt > 0 ? obj.savedAt : null),
      onEvent: (kind, detail) => expansionEventLogger?.(kind, detail),
    });
    if (res.ok) {
      state.savedAt = payload.savedAt;
      lastSuccessfulExpansionSaveAt = payload.savedAt!;
      if (isExpansionDataNonEmpty(state)) {
        expansionQuarantinedWithoutRecovery = false;
      }
      captureDiskFingerprint();
      return true;
    }
    return false;
  } finally {
    expansionWriteLock = false;
  }
}

function scheduleFlush(): void {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flushExpansionStateSync();
  }, 500);
}

export function resetExpansionStateForTests(): void {
  state = createEmptyExpansionState();
  ensureDefaultHouses();
  expansionQuarantinedWithoutRecovery = false;
  expansionWriteLock = false;
  skipAutoReloadForTests = true;
}

/**
 * Resolves the authoritative Premium record for an account (or legacy alias),
 * preserving legacy records intact without deleting or overwriting them.
 */
function pickBestPremiumRecord(candidates: PremiumRecord[], nowMs = Date.now()): PremiumRecord | undefined {
  if (candidates.length === 0) return undefined;
  let best = candidates[0];
  let bestActive = isPremiumActive(best, nowMs);
  for (let i = 1; i < candidates.length; i++) {
    const cur = candidates[i];
    const curActive = isPremiumActive(cur, nowMs);
    if (curActive && !bestActive) {
      best = cur;
      bestActive = true;
    } else if (curActive && bestActive && cur.expiresAtMs > best.expiresAtMs) {
      best = cur;
    } else if (!curActive && !bestActive) {
      if ((cur.updatedAtMs || 0) > (best.updatedAtMs || 0)) {
        best = cur;
      } else if ((cur.updatedAtMs || 0) === (best.updatedAtMs || 0) && (cur.expiresAtMs || 0) > (best.expiresAtMs || 0)) {
        best = cur;
      }
    }
  }
  return best;
}

export function getPremiumRecord(accountId: string, nowMs = Date.now()): PremiumRecord | undefined {
  const rawId = String(accountId || '').trim();
  if (!rawId) return undefined;
  reloadExpansionStateIfChangedOnDisk();
  const canonicalId = resolveCanonical(rawId);

  const candidates: PremiumRecord[] = [];
  const directCanonical = state.premiumAccounts[canonicalId];
  const directRaw = canonicalId !== rawId ? state.premiumAccounts[rawId] : undefined;
  if (directCanonical) candidates.push(directCanonical);
  if (directRaw) candidates.push(directRaw);

  // Check every stored key resolving to this same canonical account (legacy consolidation safety)
  for (const [key, rec] of Object.entries(state.premiumAccounts)) {
    if (key === canonicalId || key === rawId) continue;
    if (resolveCanonical(key) === canonicalId) {
      candidates.push(rec);
    }
  }

  const chosen = pickBestPremiumRecord(candidates, nowMs);
  if (!chosen) return undefined;
  return normalizePremiumRecord({ ...chosen, accountId: canonicalId }, canonicalId) || undefined;
}

export function getPremiumStatusSnapshot(accountId: string, nowMs = Date.now()): PremiumStatusSnapshot {
  const canonicalId = resolveCanonical(accountId);
  const rec = getPremiumRecord(canonicalId);
  return buildPremiumStatusSnapshot(rec, canonicalId, nowMs);
}

export function setPremiumRecord(record: PremiumRecord, flushNow = false): void {
  const canonicalId = resolveCanonical(record.accountId);
  state.premiumAccounts[canonicalId] = { ...record, accountId: canonicalId };
  if (flushNow) {
    flushExpansionStateSync();
  } else {
    scheduleFlush();
  }
}

export function hasAppliedEntitlementKey(idempotencyKey: string): boolean {
  ensureAdditiveMaps();
  return Boolean(idempotencyKey && state.appliedEntitlementKeys![idempotencyKey]);
}

export function getAppliedEntitlementGrant(idempotencyKey: string): AppliedEntitlementGrant | undefined {
  ensureAdditiveMaps();
  return idempotencyKey ? state.appliedEntitlementKeys![idempotencyKey] : undefined;
}

/**
 * Atomically applies a Premium grant/extension at most once per idempotencyKey.
 * Persists synchronously so an approved entitlement can never be lost or double-granted.
 */
export function applyPremiumEntitlementIdempotent(params: {
  accountId: string;
  days: number;
  grantedBy: string;
  idempotencyKey: string;
  nowMs?: number;
  meta?: GrantPremiumMeta;
  extraKeys?: string[];
}): {
  duplicate: boolean;
  record: PremiumRecord;
  existingGrant?: AppliedEntitlementGrant;
  wasExtended: boolean;
  persisted: boolean;
} {
  ensureAdditiveMaps();
  const nowMs = params.nowMs ?? Date.now();
  const canonicalId = resolveCanonical(params.accountId);
  const keysToCheck = [params.idempotencyKey, ...(params.extraKeys || [])].filter(Boolean);

  for (const key of keysToCheck) {
    const prev = state.appliedEntitlementKeys![key];
    if (prev) {
      const current = getPremiumRecord(canonicalId) || {
        accountId: canonicalId,
        active: prev.expiresAtMs > nowMs,
        expiresAtMs: prev.expiresAtMs,
        grantedBy: prev.grantedBy,
        updatedAtMs: prev.appliedAtMs,
      };
      appendPremiumAudit(
        {
          accountId: canonicalId,
          event: 'duplicate_blocked',
          actor: params.grantedBy,
          detail: `Blocked duplicate entitlement grant for key ${key}`,
          orderId: params.meta?.orderId,
          expiresAtMs: current.expiresAtMs,
        },
        nowMs
      );
      flushExpansionStateSync();
      return {
        duplicate: true,
        record: current,
        existingGrant: prev,
        wasExtended: false,
        persisted: true,
      };
    }
  }

  const existing = getPremiumRecord(canonicalId);
  const wasExtended = isPremiumActive(existing, nowMs);
  const next = grantPremiumDays(existing, canonicalId, params.days, params.grantedBy, nowMs, {
    ...params.meta,
    syncStatus: 'pending',
  });

  state.premiumAccounts[canonicalId] = next;

  const grantRecord: AppliedEntitlementGrant = {
    idempotencyKey: params.idempotencyKey,
    accountId: canonicalId,
    orderId: params.meta?.orderId,
    transactionId: params.meta?.lastTransactionId,
    daysGranted: Math.max(1, Math.min(365, Math.floor(params.days))),
    expiresAtMs: next.expiresAtMs,
    appliedAtMs: nowMs,
    grantedBy: params.grantedBy,
  };
  for (const key of keysToCheck) {
    state.appliedEntitlementKeys![key] = grantRecord;
  }

  if (!state.pendingSyncAccounts!.includes(canonicalId)) {
    state.pendingSyncAccounts!.push(canonicalId);
  }

  appendPremiumAudit(
    {
      accountId: canonicalId,
      event: wasExtended ? 'extended' : 'granted',
      actor: params.grantedBy,
      detail: `${wasExtended ? 'Extended' : 'Granted'} +${grantRecord.daysGranted}d Premium (${params.idempotencyKey})`,
      orderId: params.meta?.orderId,
      expiresAtMs: next.expiresAtMs,
    },
    nowMs
  );

  const persisted = flushExpansionStateSync();
  return {
    duplicate: false,
    record: next,
    wasExtended,
    persisted,
  };
}

export function applyPremiumRevocation(params: {
  accountId: string;
  grantedBy: string;
  nowMs?: number;
}): { record: PremiumRecord; persisted: boolean } {
  ensureAdditiveMaps();
  const nowMs = params.nowMs ?? Date.now();
  const canonicalId = resolveCanonical(params.accountId);
  const existing = getPremiumRecord(canonicalId);
  const next = revokePremium(canonicalId, params.grantedBy, nowMs, existing);
  state.premiumAccounts[canonicalId] = next;
  if (!state.pendingSyncAccounts!.includes(canonicalId)) {
    state.pendingSyncAccounts!.push(canonicalId);
  }
  appendPremiumAudit(
    {
      accountId: canonicalId,
      event: 'revoked',
      actor: params.grantedBy,
      detail: 'Revoked Premium access by administrator',
    },
    nowMs
  );
  const persisted = flushExpansionStateSync();
  return { record: next, persisted };
}

/**
 * Safely reconciles an already-paid order into expansion_state.json WITHOUT double-granting
 * or reviving revoked/expired entitlements. Preserves exact original approval expiry window.
 */
export function reconcilePaidOrderIntoEntitlement(
  order: {
    id: string;
    accountId: string;
    productId?: string;
    productName?: string;
    daysGranted?: number;
    status: string;
    approvedAtMs?: number;
    paidAtMs?: number;
    updatedAtMs?: number;
    referenceNumber?: string;
    decidedBy?: string;
    grantedTransactionId?: string;
    premiumExpiresAtMs?: number;
  },
  nowMs = Date.now()
): { reconciled: boolean; reason: string; record?: PremiumRecord } {
  if (!order || order.status !== 'paid' || !order.id || !order.accountId) {
    return { reconciled: false, reason: 'not_paid_order' };
  }
  ensureAdditiveMaps();
  const idempotencyKey = `order:${order.id}`;
  const canonicalId = resolveCanonical(order.accountId);
  if (state.appliedEntitlementKeys![idempotencyKey]) {
    return { reconciled: false, reason: 'already_applied', record: getPremiumRecord(canonicalId, nowMs) };
  }

  const approvalMs = Number(order.approvedAtMs || order.paidAtMs || order.updatedAtMs || 0);
  if (!Number.isFinite(approvalMs) || approvalMs <= 0) {
    return { reconciled: false, reason: 'missing_approval_timestamp' };
  }

  const existing = getPremiumRecord(canonicalId, nowMs);
  // Never override an admin revocation that occurred at or after this order's approval
  if (existing && existing.renewalStatus === 'revoked' && (existing.updatedAtMs || 0) >= approvalMs) {
    return { reconciled: false, reason: 'revoked_after_approval', record: existing };
  }

  const safeDays = Math.max(1, Math.min(365, Math.floor(Number(order.daysGranted || 30))));
  const maxAllowedExpiry = approvalMs + (safeDays + 366) * 86_400_000;
  const computedExpiry = approvalMs + safeDays * 86_400_000;
  const recordedExpiry = Number(order.premiumExpiresAtMs || 0);
  const targetExpiresAtMs =
    Number.isFinite(recordedExpiry) && recordedExpiry >= approvalMs && recordedExpiry <= maxAllowedExpiry
      ? recordedExpiry
      : computedExpiry;

  // If the order already expired, still respect expiration — do not grant active access
  if (targetExpiresAtMs <= nowMs) {
    return { reconciled: false, reason: 'order_expired', record: existing };
  }

  // If existing active record already covers past this order's expiry, just register the key idempotently
  if (existing && isPremiumActive(existing, nowMs) && existing.expiresAtMs >= targetExpiresAtMs) {
    state.appliedEntitlementKeys![idempotencyKey] = {
      idempotencyKey,
      accountId: canonicalId,
      orderId: order.id,
      transactionId: order.grantedTransactionId,
      daysGranted: safeDays,
      expiresAtMs: existing.expiresAtMs,
      appliedAtMs: nowMs,
      grantedBy: order.decidedBy || 'reconciler',
    };
    flushExpansionStateSync();
    return { reconciled: false, reason: 'already_covered', record: existing };
  }

  const nextVersion = Math.max(0, existing?.syncVersion || 0) + 1;
  const next: PremiumRecord = {
    accountId: canonicalId,
    active: true,
    expiresAtMs: targetExpiresAtMs,
    grantedBy: order.decidedBy || existing?.grantedBy || 'reconciler',
    updatedAtMs: nowMs,
    planId: order.productId || existing?.planId || 'premium_30d',
    planName: order.productName || existing?.planName || 'Eternal Realms Premium (30 Days)',
    durationDays: safeDays,
    activatedAtMs: existing?.activatedAtMs || approvalMs,
    approvedAtMs: approvalMs,
    approvedBy: order.decidedBy || existing?.approvedBy || 'reconciler',
    renewalStatus: 'one_time',
    paymentReference: order.referenceNumber || order.id,
    orderId: order.id,
    lastTransactionId: order.grantedTransactionId || existing?.lastTransactionId,
    syncStatus: 'synced',
    lastSyncedAtMs: nowMs,
    syncVersion: nextVersion,
    pendingNotification: existing?.pendingNotification || {
      kind: 'activated',
      message: `Your Premium Membership is active until ${new Date(targetExpiresAtMs).toISOString().slice(0, 10)}.`,
      createdAtMs: nowMs,
      orderId: order.id,
      expiresAtMs: targetExpiresAtMs,
    },
  };

  state.premiumAccounts[canonicalId] = next;
  state.appliedEntitlementKeys![idempotencyKey] = {
    idempotencyKey,
    accountId: canonicalId,
    orderId: order.id,
    transactionId: order.grantedTransactionId,
    daysGranted: safeDays,
    expiresAtMs: targetExpiresAtMs,
    appliedAtMs: nowMs,
    grantedBy: order.decidedBy || 'reconciler',
  };
  appendPremiumAudit(
    {
      accountId: canonicalId,
      event: 'reconciled',
      actor: 'reconciler',
      detail: `Reconciled approved paid order ${order.id} into canonical account entitlement`,
      orderId: order.id,
      expiresAtMs: targetExpiresAtMs,
    },
    nowMs
  );
  flushExpansionStateSync();
  return { reconciled: true, reason: 'restored_from_paid_order', record: next };
}

/**
 * Safely preserves any active or longer-expiry Premium record when consolidating accounts,
 * without deleting the legacy entry.
 */
export function mergePremiumRecordsForConsolidation(
  sourceAccountId: string,
  canonicalAccountId: string,
  nowMs = Date.now()
): PremiumRecord | undefined {
  const sourceRec = state.premiumAccounts[sourceAccountId];
  if (!sourceRec) return getPremiumRecord(canonicalAccountId, nowMs);
  const canonRec = state.premiumAccounts[canonicalAccountId];
  const best = pickBestPremiumRecord(canonRec ? [canonRec, sourceRec] : [sourceRec], nowMs);
  if (!best) return undefined;
  const merged = normalizePremiumRecord({ ...best, accountId: canonicalAccountId }, canonicalAccountId);
  if (merged) {
    state.premiumAccounts[canonicalAccountId] = merged;
    flushExpansionStateSync();
  }
  return merged || undefined;
}

export function markPremiumSyncResult(
  accountId: string,
  ok: boolean,
  syncedAtMs = Date.now(),
  errorMessage?: string,
  isRetry = false
): PremiumRecord | undefined {
  ensureAdditiveMaps();
  const canonicalId = resolveCanonical(accountId);
  const existing = state.premiumAccounts[canonicalId];
  if (!existing) {
    state.pendingSyncAccounts = state.pendingSyncAccounts!.filter((id) => id !== canonicalId);
    return undefined;
  }

  const next: PremiumRecord = {
    ...existing,
    syncStatus: ok ? 'synced' : 'failed',
    lastSyncedAtMs: ok ? syncedAtMs : existing.lastSyncedAtMs || 0,
    lastSyncError: ok ? undefined : (errorMessage || 'Synchronization interrupted').slice(0, 240),
  };
  state.premiumAccounts[canonicalId] = next;

  if (ok) {
    state.pendingSyncAccounts = state.pendingSyncAccounts!.filter((id) => id !== canonicalId);
    appendPremiumAudit(
      {
        accountId: canonicalId,
        event: isRetry ? 'sync_retried' : 'sync_ok',
        actor: 'sync_engine',
        detail: isRetry ? 'Recovered and synchronized Premium with game server' : 'Verified Premium synchronized with game server',
        orderId: next.orderId,
        expiresAtMs: next.expiresAtMs,
      },
      syncedAtMs
    );
  } else {
    if (!state.pendingSyncAccounts!.includes(canonicalId)) {
      state.pendingSyncAccounts!.push(canonicalId);
    }
    appendPremiumAudit(
      {
        accountId: canonicalId,
        event: 'sync_failed',
        actor: 'sync_engine',
        detail: next.lastSyncError || 'Failed to synchronize Premium with game server',
        orderId: next.orderId,
        expiresAtMs: next.expiresAtMs,
      },
      syncedAtMs
    );
  }

  flushExpansionStateSync();
  return next;
}

export function consumePendingPremiumNotification(accountId: string): PremiumNotificationPacket | null {
  const canonicalId = resolveCanonical(accountId);
  const existing = state.premiumAccounts[canonicalId];
  if (!existing || !existing.pendingNotification) return null;
  const note = existing.pendingNotification;
  state.premiumAccounts[canonicalId] = {
    ...existing,
    pendingNotification: null,
  };
  flushExpansionStateSync();
  return note;
}

export function recordPremiumExpiredIfNeeded(accountId: string, nowMs = Date.now()): PremiumRecord | null {
  ensureAdditiveMaps();
  const canonicalId = resolveCanonical(accountId);
  const existing = state.premiumAccounts[canonicalId];
  if (!existing) return null;
  if (!existing.active || existing.expiresAtMs <= 0 || existing.expiresAtMs > nowMs) {
    return null;
  }
  const next: PremiumRecord = {
    ...existing,
    active: false,
    renewalStatus: 'expired',
    updatedAtMs: nowMs,
    syncStatus: 'synced',
    lastSyncedAtMs: nowMs,
    syncVersion: Math.max(0, existing.syncVersion || 0) + 1,
    pendingNotification: {
      kind: 'expired',
      message: 'Your Premium Membership has expired. Renew in the Premium Store to regain Ice Continent & Sanctum access.',
      createdAtMs: nowMs,
      expiresAtMs: existing.expiresAtMs,
    },
  };
  state.premiumAccounts[canonicalId] = next;
  appendPremiumAudit(
    {
      accountId: canonicalId,
      event: 'expired',
      actor: 'system',
      detail: 'Premium Membership reached expiration timestamp',
      orderId: existing.orderId,
      expiresAtMs: existing.expiresAtMs,
    },
    nowMs
  );
  flushExpansionStateSync();
  return next;
}

export function getPendingSyncAccounts(): string[] {
  ensureAdditiveMaps();
  return [...state.pendingSyncAccounts!];
}

export function listPremiumAuditLogs(limit = 100): PremiumAuditEntry[] {
  ensureAdditiveMaps();
  return state.premiumAuditLog!.slice(0, Math.max(1, Math.min(500, limit)));
}

export function listHouseRecords(): HouseOwnershipRecord[] {
  ensureDefaultHouses();
  return HOUSE_DEFINITIONS.map((h) => state.houses[h.id]);
}

export function getHouseRecord(houseId: string): HouseOwnershipRecord | undefined {
  ensureDefaultHouses();
  return state.houses[houseId];
}

export function setHouseRecord(record: HouseOwnershipRecord): void {
  state.houses[record.houseId] = record;
  scheduleFlush();
}

export function getPlayerExpansionProgress(key: string, nowMs = Date.now()): PlayerExpansionProgress {
  const dayKey = getUtcDayKey(nowMs);
  const weekKey = getUtcWeekKey(nowMs);
  let rec = state.progress[key];
  if (!rec) {
    rec = {
      quests: {},
      dailyKey: dayKey,
      daily: {},
      weeklyKey: weekKey,
      weekly: {},
    };
    state.progress[key] = rec;
  }
  if (rec.dailyKey !== dayKey) {
    rec.dailyKey = dayKey;
    rec.daily = {};
  }
  if (rec.weeklyKey !== weekKey) {
    rec.weeklyKey = weekKey;
    rec.weekly = {};
  }
  return rec;
}

export function recordExpansionMonsterKill(
  key: string,
  monsterTemplateId: string,
  nowMs = Date.now()
): void {
  if (!key || !monsterTemplateId) return;
  const rec = getPlayerExpansionProgress(key, nowMs);
  let changed = false;

  for (const q of EXPANSION_QUESTS) {
    if (!q.targetMonsterIds.includes(monsterTemplateId)) continue;
    const b = rec.quests[q.id] || { kills: 0, claimed: false };
    if (!b.claimed && b.kills < q.targetCount) {
      b.kills += 1;
      rec.quests[q.id] = b;
      changed = true;
    }
  }
  for (const t of DAILY_TASKS) {
    if (!t.targetMonsterIds.includes(monsterTemplateId)) continue;
    const b = rec.daily[t.id] || { kills: 0, claimed: false };
    if (!b.claimed && b.kills < t.targetCount) {
      b.kills += 1;
      rec.daily[t.id] = b;
      changed = true;
    }
  }
  for (const t of WEEKLY_TASKS) {
    if (!t.targetMonsterIds.includes(monsterTemplateId)) continue;
    const b = rec.weekly[t.id] || { kills: 0, claimed: false };
    if (!b.claimed && b.kills < t.targetCount) {
      b.kills += 1;
      rec.weekly[t.id] = b;
      changed = true;
    }
  }

  if (changed) scheduleFlush();
}

export function saveExpansionProgress(): void {
  scheduleFlush();
}

loadExpansionState();
