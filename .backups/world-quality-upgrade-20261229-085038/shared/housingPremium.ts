import type { FloorId } from './gameData.ts';

export const PREMIUM_DEFAULT_DAYS = 30;
export const MS_PER_DAY = 86_400_000;

export type PremiumSyncStatus = 'synced' | 'pending' | 'failed';
export type PremiumRenewalStatus = 'one_time' | 'manual' | 'expired' | 'revoked';
export type PremiumLifecycleStatus =
  | 'pending'
  | 'approved'
  | 'active'
  | 'expired'
  | 'rejected'
  | 'sync_pending'
  | 'sync_failed'
  | 'revoked'
  | 'free';

export interface PremiumNotificationPacket {
  kind: 'activated' | 'extended' | 'expired' | 'revoked';
  message: string;
  createdAtMs: number;
  orderId?: string;
  expiresAtMs?: number;
}

export interface PremiumRecord {
  accountId: string;
  active: boolean;
  expiresAtMs: number;
  grantedBy: string;
  updatedAtMs: number;
  // Additive entitlement & synchronization metadata (all optional for legacy compatibility)
  planId?: string;
  planName?: string;
  durationDays?: number;
  activatedAtMs?: number;
  approvedAtMs?: number;
  approvedBy?: string;
  renewalStatus?: PremiumRenewalStatus;
  paymentReference?: string;
  orderId?: string;
  lastTransactionId?: string;
  syncStatus?: PremiumSyncStatus;
  lastSyncedAtMs?: number;
  lastSyncError?: string;
  syncVersion?: number;
  pendingNotification?: PremiumNotificationPacket | null;
}

export interface PremiumStatusSnapshot {
  accountId: string;
  active: boolean;
  status: PremiumLifecycleStatus;
  planId: string;
  planName: string;
  durationDays: number;
  activatedAtMs: number;
  approvedAtMs: number;
  expiresAtMs: number;
  daysRemaining: number;
  renewalStatus: PremiumRenewalStatus;
  paymentReference?: string;
  orderId?: string;
  grantedBy?: string;
  syncStatus: PremiumSyncStatus;
  lastSyncedAtMs: number;
  lastSyncError?: string;
  syncVersion: number;
}

export interface GrantPremiumMeta {
  planId?: string;
  planName?: string;
  paymentReference?: string;
  orderId?: string;
  lastTransactionId?: string;
  approvedBy?: string;
  approvedAtMs?: number;
  renewalStatus?: PremiumRenewalStatus;
  syncStatus?: PremiumSyncStatus;
  skipNotification?: boolean;
}

export const PREMIUM_DEFAULT_PLAN_ID = 'premium_30d';
export const PREMIUM_DEFAULT_PLAN_NAME = 'Eternal Realms Premium (30 Days)';

export const PREMIUM_SANCTUM_GATE = {
  id: 'aether_crown_sanctum',
  name: 'Crown of Aether Sanctum',
  floor: 0 as FloorId,
  x: 345,
  z: -62,
  minLevel: 10,
  description: 'A gilded rooftop sanctuary overlooking Aetherport reserved for Premium adventurers.',
};

export function isPremiumActive(record: PremiumRecord | undefined | null, nowMs = Date.now()): boolean {
  if (!record || !record.active) return false;
  return Number.isFinite(record.expiresAtMs) && record.expiresAtMs > nowMs;
}

export function normalizePremiumRecord(
  record: PremiumRecord | undefined | null,
  fallbackAccountId: string
): PremiumRecord | null {
  if (!record || typeof record !== 'object') return null;
  const expiresAtMs = Number.isFinite(record.expiresAtMs) ? Number(record.expiresAtMs) : 0;
  const updatedAtMs = Number.isFinite(record.updatedAtMs) ? Number(record.updatedAtMs) : 0;
  return {
    accountId: typeof record.accountId === 'string' && record.accountId ? record.accountId : fallbackAccountId,
    active: Boolean(record.active),
    expiresAtMs,
    grantedBy: typeof record.grantedBy === 'string' ? record.grantedBy : 'legacy',
    updatedAtMs,
    planId: typeof record.planId === 'string' && record.planId ? record.planId : PREMIUM_DEFAULT_PLAN_ID,
    planName:
      typeof record.planName === 'string' && record.planName ? record.planName : PREMIUM_DEFAULT_PLAN_NAME,
    durationDays:
      typeof record.durationDays === 'number' && Number.isFinite(record.durationDays) && record.durationDays > 0
        ? Math.floor(record.durationDays)
        : PREMIUM_DEFAULT_DAYS,
    activatedAtMs:
      typeof record.activatedAtMs === 'number' && Number.isFinite(record.activatedAtMs)
        ? record.activatedAtMs
        : updatedAtMs || 0,
    approvedAtMs:
      typeof record.approvedAtMs === 'number' && Number.isFinite(record.approvedAtMs)
        ? record.approvedAtMs
        : updatedAtMs || 0,
    approvedBy: typeof record.approvedBy === 'string' ? record.approvedBy : record.grantedBy,
    renewalStatus: record.renewalStatus || (record.active ? 'one_time' : expiresAtMs > 0 ? 'expired' : 'revoked'),
    paymentReference: typeof record.paymentReference === 'string' ? record.paymentReference : undefined,
    orderId: typeof record.orderId === 'string' ? record.orderId : undefined,
    lastTransactionId: typeof record.lastTransactionId === 'string' ? record.lastTransactionId : undefined,
    syncStatus: record.syncStatus || 'synced',
    lastSyncedAtMs:
      typeof record.lastSyncedAtMs === 'number' && Number.isFinite(record.lastSyncedAtMs)
        ? record.lastSyncedAtMs
        : updatedAtMs || 0,
    lastSyncError: typeof record.lastSyncError === 'string' ? record.lastSyncError : undefined,
    syncVersion:
      typeof record.syncVersion === 'number' && Number.isFinite(record.syncVersion) && record.syncVersion >= 1
        ? Math.floor(record.syncVersion)
        : 1,
    pendingNotification: record.pendingNotification || null,
  };
}

export function buildPremiumStatusSnapshot(
  record: PremiumRecord | undefined | null,
  accountId: string,
  nowMs = Date.now()
): PremiumStatusSnapshot {
  const norm = normalizePremiumRecord(record, accountId);
  if (!norm) {
    return {
      accountId,
      active: false,
      status: 'free',
      planId: PREMIUM_DEFAULT_PLAN_ID,
      planName: PREMIUM_DEFAULT_PLAN_NAME,
      durationDays: PREMIUM_DEFAULT_DAYS,
      activatedAtMs: 0,
      approvedAtMs: 0,
      expiresAtMs: 0,
      daysRemaining: 0,
      renewalStatus: 'one_time',
      syncStatus: 'synced',
      lastSyncedAtMs: 0,
      syncVersion: 0,
    };
  }

  const active = isPremiumActive(norm, nowMs);
  const expired = !active && norm.expiresAtMs > 0 && norm.expiresAtMs <= nowMs && norm.renewalStatus !== 'revoked';
  const syncStatus: PremiumSyncStatus = norm.syncStatus || 'synced';

  let status: PremiumLifecycleStatus;
  if (syncStatus === 'failed' && active) {
    status = 'sync_failed';
  } else if (syncStatus === 'pending' && active) {
    status = 'sync_pending';
  } else if (active) {
    status = 'active';
  } else if (norm.renewalStatus === 'revoked') {
    status = 'revoked';
  } else if (expired) {
    status = 'expired';
  } else {
    status = 'free';
  }

  return {
    accountId: norm.accountId,
    active,
    status,
    planId: norm.planId || PREMIUM_DEFAULT_PLAN_ID,
    planName: norm.planName || PREMIUM_DEFAULT_PLAN_NAME,
    durationDays: norm.durationDays || PREMIUM_DEFAULT_DAYS,
    activatedAtMs: norm.activatedAtMs || 0,
    approvedAtMs: norm.approvedAtMs || 0,
    expiresAtMs: active ? norm.expiresAtMs : norm.expiresAtMs > 0 ? norm.expiresAtMs : 0,
    daysRemaining: active ? Math.max(1, Math.ceil((norm.expiresAtMs - nowMs) / MS_PER_DAY)) : 0,
    renewalStatus: active ? norm.renewalStatus || 'one_time' : expired ? 'expired' : norm.renewalStatus || 'revoked',
    paymentReference: norm.paymentReference,
    orderId: norm.orderId,
    grantedBy: norm.grantedBy,
    syncStatus,
    lastSyncedAtMs: norm.lastSyncedAtMs || 0,
    lastSyncError: norm.lastSyncError,
    syncVersion: norm.syncVersion || 1,
  };
}

export function getPremiumLifecycleLabel(status: PremiumLifecycleStatus): string {
  switch (status) {
    case 'pending':
      return 'Pending';
    case 'approved':
      return 'Approved';
    case 'active':
      return 'Active';
    case 'expired':
      return 'Expired';
    case 'rejected':
      return 'Rejected';
    case 'sync_pending':
      return 'Synchronization Pending';
    case 'sync_failed':
      return 'Synchronization Failed';
    case 'revoked':
      return 'Revoked';
    default:
      return 'Free';
  }
}

export function grantPremiumDays(
  existing: PremiumRecord | undefined | null,
  accountId: string,
  days: number,
  grantedBy: string,
  nowMs = Date.now(),
  meta?: GrantPremiumMeta
): PremiumRecord {
  const safeDays = Math.max(1, Math.min(365, Math.floor(days)));
  const wasActive = isPremiumActive(existing, nowMs);
  const baseMs = wasActive ? existing!.expiresAtMs : nowMs;
  const expiresAtMs = baseMs + safeDays * MS_PER_DAY;
  const nextVersion = Math.max(0, existing?.syncVersion || 0) + 1;
  const planName = (meta?.planName || existing?.planName || PREMIUM_DEFAULT_PLAN_NAME).slice(0, 80);
  const expiryDate = new Date(expiresAtMs).toISOString().slice(0, 10);

  return {
    accountId,
    active: true,
    expiresAtMs,
    grantedBy: grantedBy.slice(0, 128),
    updatedAtMs: nowMs,
    planId: (meta?.planId || existing?.planId || PREMIUM_DEFAULT_PLAN_ID).slice(0, 64),
    planName,
    durationDays: safeDays,
    activatedAtMs: wasActive && existing?.activatedAtMs ? existing.activatedAtMs : nowMs,
    approvedAtMs: meta?.approvedAtMs ?? nowMs,
    approvedBy: (meta?.approvedBy || grantedBy).slice(0, 128),
    renewalStatus: meta?.renewalStatus || 'one_time',
    paymentReference: meta?.paymentReference ?? existing?.paymentReference,
    orderId: meta?.orderId ?? existing?.orderId,
    lastTransactionId: meta?.lastTransactionId ?? existing?.lastTransactionId,
    syncStatus: meta?.syncStatus || 'pending',
    lastSyncedAtMs: existing?.lastSyncedAtMs || 0,
    lastSyncError: undefined,
    syncVersion: nextVersion,
    pendingNotification: meta?.skipNotification
      ? existing?.pendingNotification || null
      : {
          kind: wasActive ? 'extended' : 'activated',
          message: wasActive
            ? `Premium extended by +${safeDays} days! Active until ${expiryDate}.`
            : `Your ${planName} is now active! Expires ${expiryDate}.`,
          createdAtMs: nowMs,
          orderId: meta?.orderId,
          expiresAtMs,
        },
  };
}

export function revokePremium(
  accountId: string,
  grantedBy: string,
  nowMs = Date.now(),
  existing?: PremiumRecord | null
): PremiumRecord {
  const nextVersion = Math.max(0, existing?.syncVersion || 0) + 1;
  return {
    accountId,
    active: false,
    expiresAtMs: 0,
    grantedBy: grantedBy.slice(0, 128),
    updatedAtMs: nowMs,
    planId: existing?.planId || PREMIUM_DEFAULT_PLAN_ID,
    planName: existing?.planName || PREMIUM_DEFAULT_PLAN_NAME,
    durationDays: existing?.durationDays || PREMIUM_DEFAULT_DAYS,
    activatedAtMs: existing?.activatedAtMs || 0,
    approvedAtMs: existing?.approvedAtMs || 0,
    approvedBy: existing?.approvedBy,
    renewalStatus: 'revoked',
    paymentReference: existing?.paymentReference,
    orderId: existing?.orderId,
    lastTransactionId: existing?.lastTransactionId,
    syncStatus: 'pending',
    lastSyncedAtMs: existing?.lastSyncedAtMs || 0,
    lastSyncError: undefined,
    syncVersion: nextVersion,
    pendingNotification: {
      kind: 'revoked',
      message: 'Your Premium Membership has been revoked by an administrator.',
      createdAtMs: nowMs,
    },
  };
}

export function canEnterPremiumSanctum(
  record: PremiumRecord | undefined | null,
  nowMs = Date.now()
): { allowed: boolean; reason?: string } {
  if (isPremiumActive(record, nowMs)) {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason: 'Premium Account required to enter the Crown of Aether Sanctum.',
  };
}

export interface FurnitureCatalogDef {
  id: string;
  name: string;
  priceGold: number;
  category: 'seating' | 'lighting' | 'storage' | 'decor';
  footprintW: number;
  footprintD: number;
  /** Optional collectible drop item ID from Ice Continent creatures required to unlock placement. */
  unlockedByItemId?: string;
}

export const FURNITURE_CATALOG: FurnitureCatalogDef[] = [
  { id: 'furn_royal_bed', name: 'Royal Cedar Bed', priceGold: 450, category: 'decor', footprintW: 1.8, footprintD: 2.2 },
  { id: 'furn_oak_table', name: 'Carved Oak Table', priceGold: 220, category: 'seating', footprintW: 1.6, footprintD: 1.0 },
  { id: 'furn_gilded_chest', name: 'Gilded Depot Chest', priceGold: 600, category: 'storage', footprintW: 1.2, footprintD: 0.9 },
  { id: 'furn_brass_brazier', name: 'Brass Temple Brazier', priceGold: 320, category: 'lighting', footprintW: 0.8, footprintD: 0.8 },
  { id: 'furn_nile_rug', name: 'Woven Nile Carpet', priceGold: 180, category: 'decor', footprintW: 2.2, footprintD: 1.6 },
  { id: 'furn_arcane_bookshelf', name: 'Arcane Bookshelf', priceGold: 380, category: 'decor', footprintW: 1.4, footprintD: 0.7 },
  { id: 'furn_crystal_lamp', name: 'Reef Crystal Lamp', priceGold: 420, category: 'lighting', footprintW: 0.7, footprintD: 0.7 },
  { id: 'furn_training_dummy', name: 'Squire Training Dummy', priceGold: 520, category: 'decor', footprintW: 0.9, footprintD: 0.9 },
  // Frozen Harbor Ice-Themed Furniture Shop + Boss/Monster Collectible Drops
  { id: 'furn_ice_crystal_lamp', name: 'Boreal Crystal Lamp', priceGold: 480, category: 'lighting', footprintW: 0.75, footprintD: 0.75 },
  { id: 'furn_frostpine_bed', name: 'Frostpine Fur Bed', priceGold: 680, category: 'decor', footprintW: 1.8, footprintD: 2.2 },
  { id: 'furn_boreal_banner', name: 'Boreal Clan Banner', priceGold: 260, category: 'decor', footprintW: 1.0, footprintD: 0.5 },
  { id: 'furn_ice_crystal_throne', name: 'Glacial Crystal Throne', priceGold: 0, category: 'seating', footprintW: 1.2, footprintD: 1.2, unlockedByItemId: 'ice_furn_crystal_throne' },
  { id: 'furn_ice_frost_hearth', name: 'Boreal Hearthstone', priceGold: 0, category: 'lighting', footprintW: 1.4, footprintD: 1.0, unlockedByItemId: 'ice_furn_frost_hearth' },
  { id: 'furn_ice_aurora_tapestry', name: 'Aurora Borealis Tapestry', priceGold: 0, category: 'decor', footprintW: 1.6, footprintD: 0.5, unlockedByItemId: 'ice_furn_aurora_tapestry' },
  { id: 'furn_ice_glacial_table', name: 'Carved Glacier Feast Table', priceGold: 0, category: 'seating', footprintW: 1.8, footprintD: 1.1, unlockedByItemId: 'ice_furn_glacial_table' },
  // Commercial Milestone Additive Furniture & Gold Sinks
  { id: 'furn_stone_fireplace', name: 'Hearthstone Fireplace', priceGold: 950, category: 'lighting', footprintW: 1.6, footprintD: 1.0 },
  { id: 'furn_ice_sovereign_trophy', name: 'Frost Sovereign Wall Trophy', priceGold: 1500, category: 'decor', footprintW: 1.1, footprintD: 0.6 },
  { id: 'furn_weapon_rack', name: 'Ironwood Weapon Rack', priceGold: 640, category: 'decor', footprintW: 1.3, footprintD: 0.6 },
  { id: 'furn_vault_chest', name: 'Reinforced Storage Chest', priceGold: 1100, category: 'storage', footprintW: 1.2, footprintD: 0.9 },
];

export interface PlacedFurnitureItem {
  uid: string;
  itemId: string;
  x: number;
  z: number;
  rotationDeg: number; // 0, 90, 180, 270
}

export type HouseVisitorAccessMode = 'private' | 'friends' | 'public';

export interface HouseDefinition {
  id: string;
  name: string;
  district: string;
  priceGold: number;
  rentWeeklyGold: number;
  floor: FloorId;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  doorX: number;
  doorZ: number;
  maxFurniture: number;
  premiumRequired?: boolean;
}

/**
 * Six Tibia-style purchasable homes positioned in the Eldoria Residential Wing
 * plus five Premium Ice-Town homes in the Frozen Harbor Housing District.
 */
export const HOUSE_DEFINITIONS: HouseDefinition[] = [
  {
    id: 'eldoria_house_1',
    name: 'Sunstone Cottage',
    district: 'Eldoria West Lane',
    priceGold: 2500,
    rentWeeklyGold: 120,
    floor: 0,
    minX: -32,
    maxX: -24,
    minZ: -28,
    maxZ: -20,
    doorX: -28,
    doorZ: -20,
    maxFurniture: 16,
  },
  {
    id: 'eldoria_house_2',
    name: 'Brasswright Residence',
    district: 'Eldoria West Lane',
    priceGold: 3200,
    rentWeeklyGold: 150,
    floor: 0,
    minX: -32,
    maxX: -24,
    minZ: 18,
    maxZ: 26,
    doorX: -24,
    doorZ: 22,
    maxFurniture: 18,
  },
  {
    id: 'eldoria_house_3',
    name: 'Harborview Manor',
    district: 'Eldoria East Terrace',
    priceGold: 4800,
    rentWeeklyGold: 220,
    floor: 0,
    minX: 22,
    maxX: 32,
    minZ: -28,
    maxZ: -18,
    doorX: 22,
    doorZ: -23,
    maxFurniture: 22,
  },
  {
    id: 'eldoria_house_4',
    name: 'Isis Garden Villa',
    district: 'Eldoria East Terrace',
    priceGold: 5500,
    rentWeeklyGold: 250,
    floor: 0,
    minX: 22,
    maxX: 32,
    minZ: 16,
    maxZ: 26,
    doorX: 22,
    doorZ: 21,
    maxFurniture: 24,
  },
  {
    id: 'eldoria_house_5',
    name: 'Citadel Arch Loft',
    district: 'Eldoria Noble Quarter',
    priceGold: 8500,
    rentWeeklyGold: 380,
    floor: 0,
    minX: -12,
    maxX: -2,
    minZ: -34,
    maxZ: -24,
    doorX: -7,
    doorZ: -24,
    maxFurniture: 28,
  },
  {
    id: 'eldoria_house_6',
    name: 'Guildmaster Hall Annex',
    district: 'Eldoria Noble Quarter',
    priceGold: 12000,
    rentWeeklyGold: 520,
    floor: 0,
    minX: 2,
    maxX: 14,
    minZ: -34,
    maxZ: -24,
    doorX: 8,
    doorZ: -24,
    maxFurniture: 32,
  },
  // Five Premium Ice-Town Homes in Frozen Harbor Housing District
  {
    id: 'frozen_house_1',
    name: 'Glacier Cottage',
    district: 'Frozen Harbor North Terrace',
    priceGold: 6500,
    rentWeeklyGold: 300,
    floor: 0,
    minX: 776,
    maxX: 784,
    minZ: -36,
    maxZ: -28,
    doorX: 775,
    doorZ: -31,
    maxFurniture: 18,
    premiumRequired: true,
  },
  {
    id: 'frozen_house_2',
    name: 'Frostpine Lodge',
    district: 'Frozen Harbor North Terrace',
    priceGold: 9000,
    rentWeeklyGold: 420,
    floor: 0,
    minX: 776,
    maxX: 784,
    minZ: -20,
    maxZ: -10,
    doorX: 775,
    doorZ: -15,
    maxFurniture: 22,
    premiumRequired: true,
  },
  {
    id: 'frozen_house_3',
    name: 'Boreal Manor',
    district: 'Frozen Harbor South Wing',
    priceGold: 14500,
    rentWeeklyGold: 620,
    floor: 0,
    minX: 776,
    maxX: 784,
    minZ: 10,
    maxZ: 22,
    doorX: 775,
    doorZ: 15,
    maxFurniture: 26,
    premiumRequired: true,
  },
  {
    id: 'frozen_house_4',
    name: 'Aurora Terrace Villa',
    district: 'Frozen Harbor South Wing',
    priceGold: 18000,
    rentWeeklyGold: 780,
    floor: 0,
    minX: 776,
    maxX: 784,
    minZ: 28,
    maxZ: 40,
    doorX: 775,
    doorZ: 33,
    maxFurniture: 30,
    premiumRequired: true,
  },
  {
    id: 'frozen_house_5',
    name: 'Sovereign Spire Hall',
    district: 'Frozen Harbor Manor',
    priceGold: 26000,
    rentWeeklyGold: 1100,
    floor: 0,
    minX: 730,
    maxX: 742,
    minZ: -16,
    maxZ: -10,
    doorX: 743,
    doorZ: -13,
    maxFurniture: 34,
    premiumRequired: true,
  },
];

export interface HouseOwnershipRecord {
  houseId: string;
  ownerAccountId: string | null;
  ownerCharacterId: string | null;
  ownerName: string | null;
  purchasedAtMs: number;
  furniture: PlacedFurnitureItem[];
  visitorAccessMode?: HouseVisitorAccessMode;
  allowedVisitorNames?: string[];
  updatedAtMs: number;
}

export function sanitizeAllowedVisitorNames(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const clean = entry.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 24);
    if (clean.length < 2) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 20) break;
  }
  return out;
}

export function canEditHouse(record: HouseOwnershipRecord | undefined | null, accountId: string | null | undefined): boolean {
  if (!record || !record.ownerAccountId || !accountId) return false;
  return record.ownerAccountId === accountId;
}

export function canVisitHouse(
  record: HouseOwnershipRecord | undefined | null,
  visitorCharacterName: string | null | undefined,
  viewerAccountId?: string | null
): { allowed: boolean; reason?: string } {
  if (!record || !record.ownerAccountId) {
    return { allowed: true };
  }
  if (viewerAccountId && record.ownerAccountId === viewerAccountId) {
    return { allowed: true };
  }
  const mode: HouseVisitorAccessMode = record.visitorAccessMode || 'private';
  if (mode === 'public') {
    return { allowed: true };
  }
  if (mode === 'friends' && visitorCharacterName) {
    const clean = visitorCharacterName.trim().toLowerCase();
    const guests = Array.isArray(record.allowedVisitorNames) ? record.allowedVisitorNames : [];
    if (guests.some((n) => n.trim().toLowerCase() === clean)) {
      return { allowed: true };
    }
  }
  return {
    allowed: false,
    reason:
      mode === 'friends'
        ? `Only ${record.ownerName || 'the owner'} and invited guests may enter.`
        : `Private residence owned by ${record.ownerName || 'another adventurer'}.`,
  };
}

export function validateHouseFurnitureList(
  house: HouseDefinition,
  rawList: unknown
): { ok: true; items: PlacedFurnitureItem[] } | { ok: false; error: string } {
  if (!Array.isArray(rawList)) {
    return { ok: false, error: 'Furniture list must be an array.' };
  }
  if (rawList.length > house.maxFurniture) {
    return { ok: false, error: `Maximum ${house.maxFurniture} furniture items allowed in ${house.name}.` };
  }
  const catalogIds = new Set(FURNITURE_CATALOG.map((f) => f.id));
  const seenUids = new Set<string>();
  const out: PlacedFurnitureItem[] = [];

  for (let i = 0; i < rawList.length; i++) {
    const raw = rawList[i] as Record<string, unknown>;
    if (!raw || typeof raw !== 'object') {
      return { ok: false, error: `Invalid furniture entry at index ${i}.` };
    }
    const uid = typeof raw.uid === 'string' ? raw.uid.trim() : '';
    const itemId = typeof raw.itemId === 'string' ? raw.itemId.trim() : '';
    const x = Number(raw.x);
    const z = Number(raw.z);
    const rotRaw = Number(raw.rotationDeg ?? 0);
    if (!uid || uid.length > 64 || seenUids.has(uid)) {
      return { ok: false, error: 'Duplicate or invalid furniture UID.' };
    }
    if (!catalogIds.has(itemId)) {
      return { ok: false, error: `Unknown furniture item: ${itemId}` };
    }
    if (!Number.isFinite(x) || !Number.isFinite(z)) {
      return { ok: false, error: 'Furniture coordinates must be finite numbers.' };
    }
    if (x < house.minX || x > house.maxX || z < house.minZ || z > house.maxZ) {
      return { ok: false, error: `Furniture position (${x}, ${z}) is outside ${house.name}.` };
    }
    const normRot = (((Math.round(rotRaw / 90) * 90) % 360) + 360) % 360;
    seenUids.add(uid);
    out.push({
      uid,
      itemId,
      x: Number(x.toFixed(2)),
      z: Number(z.toFixed(2)),
      rotationDeg: normRot,
    });
  }

  return { ok: true, items: out };
}

/**
 * Balanced house resale refund (65% of purchase price).
 */
export function computeHouseSellRefund(house: HouseDefinition): number {
  return Math.max(0, Math.floor(house.priceGold * 0.65));
}

/**
 * Balanced gold economy sell value helper for merchant trades.
 */
export function computeMerchantSellPrice(buyPriceGold: number, qty = 1): number {
  if (!Number.isFinite(buyPriceGold) || buyPriceGold <= 0 || !Number.isFinite(qty) || qty <= 0) {
    return 0;
  }
  return Math.max(1, Math.floor(buyPriceGold * 0.45)) * Math.floor(qty);
}
