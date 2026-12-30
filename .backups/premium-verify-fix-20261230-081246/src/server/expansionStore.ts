import fs from 'node:fs';
import path from 'node:path';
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
  | 'duplicate_blocked';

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
    premiumAccounts: {},
    houses: {},
    progress: {},
    appliedEntitlementKeys: {},
    premiumAuditLog: [],
    pendingSyncAccounts: [],
  };
}

let state: ExpansionStateFile = createEmptyExpansionState();

let flushTimer: ReturnType<typeof setTimeout> | null = null;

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
  try {
    if (fs.existsSync(STATE_PATH)) {
      const rawText = fs.readFileSync(STATE_PATH, 'utf8');
      const raw = JSON.parse(rawText) as Partial<ExpansionStateFile>;
      state = {
        version: 1,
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
    }
  } catch {
    // Preserve corrupted file as backup rather than silently losing it
    try {
      if (fs.existsSync(STATE_PATH)) {
        fs.copyFileSync(STATE_PATH, `${STATE_PATH}.corrupt-${Date.now()}.bak`);
      }
    } catch {
      // ignore backup failure in read-only sandbox
    }
    state = createEmptyExpansionState();
  }
  ensureAdditiveMaps();
  ensureDefaultHouses();
}

export function flushExpansionStateSync(): boolean {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${STATE_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmp, STATE_PATH);
    return true;
  } catch {
    // Ignore transient disk errors in read-only test sandboxes
    return false;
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
}

/**
 * Resolves the authoritative Premium record for an account (or legacy alias),
 * preserving legacy records intact without deleting or overwriting them.
 */
export function getPremiumRecord(accountId: string): PremiumRecord | undefined {
  const rawId = String(accountId || '').trim();
  if (!rawId) return undefined;
  const canonicalId = resolveCanonical(rawId);

  const directCanonical = state.premiumAccounts[canonicalId];
  const directRaw = canonicalId !== rawId ? state.premiumAccounts[rawId] : undefined;

  if (directCanonical && directRaw) {
    // Prefer whichever has the latest expiry/version without deleting the legacy entry
    const cActive = isPremiumActive(directCanonical);
    const rActive = isPremiumActive(directRaw);
    if (rActive && (!cActive || directRaw.expiresAtMs > directCanonical.expiresAtMs)) {
      return normalizePremiumRecord({ ...directRaw, accountId: canonicalId }, canonicalId) || undefined;
    }
    return normalizePremiumRecord(directCanonical, canonicalId) || undefined;
  }

  const chosen = directCanonical || directRaw;
  if (chosen) {
    return normalizePremiumRecord(chosen, canonicalId) || undefined;
  }

  // Fallback check if any stored key resolves to this same canonical account (legacy consolidation safety)
  for (const [key, rec] of Object.entries(state.premiumAccounts)) {
    if (resolveCanonical(key) === canonicalId) {
      return normalizePremiumRecord(rec, canonicalId) || undefined;
    }
  }
  return undefined;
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
