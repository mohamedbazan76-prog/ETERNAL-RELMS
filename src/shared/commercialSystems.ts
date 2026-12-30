/**
 * Additive Commercial Systems (Payments, Cosmetics, Market Board, Guild Bank,
 * Ranked PvP Arena, Login Rewards, Boss Timers, House Storage Chests).
 *
 * Pure browser- & server-safe TypeScript (no node: imports).
 * Cryptographic HMAC verification lives in src/server/commercialStore.ts.
 */

export const PREMIUM_DURATION_DAYS = 30;
export const DEFAULT_PREMIUM_PRICE_EGP = 149;
export const MARKET_TAX_RATE = 0.05; // 5% gold sink on every completed sale
export const MAX_MARKET_LISTINGS_PER_ACCOUNT = 12;
export const MAX_GUILD_BANK_ITEMS = 40;
export const MAX_HOUSE_CHEST_SLOTS = 24;
export const ARENA_DAILY_OPPONENT_CAP = 3;
export const ARENA_MAX_LEVEL_SPREAD = 45;
export const ARENA_STARTING_ELO = 1000;

export type PaymentOrderStatus = 'pending' | 'paid' | 'rejected' | 'failed' | 'refunded';
export type PaymentProvider = 'paymob_instapay' | 'manual_instapay' | 'admin_grant';

export interface PaymentOrder {
  id: string;
  accountId: string;
  accountEmail: string;
  characterName: string;
  provider: PaymentProvider;
  productId: string;
  productName: string;
  daysGranted: number;
  amountEgp: number;
  currency: 'EGP';
  status: PaymentOrderStatus;
  paymobOrderId?: string;
  paymobIntentionId?: string;
  referenceNumber?: string;
  proofUrl?: string;
  proofNote?: string;
  adminNote?: string;
  decidedBy?: string;
  approvedAtMs?: number;
  grantedTransactionId?: string;
  premiumActivatedAtMs?: number;
  premiumExpiresAtMs?: number;
  entitlementAppliedAtMs?: number;
  syncStatus?: 'synced' | 'pending' | 'failed';
  lastSyncedAtMs?: number;
  lastSyncError?: string;
  syncAttempts?: number;
  createdAtMs: number;
  updatedAtMs: number;
  paidAtMs?: number;
}

export interface PaymentTransaction {
  id: string;
  orderId: string;
  accountId: string;
  provider: PaymentProvider;
  externalTxId: string;
  amountEgp: number;
  currency: 'EGP';
  daysGranted: number;
  premiumExpiresAtMs: number;
  createdAtMs: number;
}

export interface PremiumBenefitItem {
  id: string;
  title: string;
  description: string;
}

export const PREMIUM_BENEFITS: PremiumBenefitItem[] = [
  {
    id: 'ice_continent',
    title: 'Full Ice Continent (Lv 8–150)',
    description: 'Unlock Frozen Harbor Town, Glacial Ridge, Frostwood Forest, Citadel Ruins, Rimepeak Caverns, and Frost Sovereign’s Sanctum.',
  },
  {
    id: 'frozen_housing',
    title: 'Frozen Harbor Housing District',
    description: 'Purchase exclusive northern homes with visitor access lists, custom furniture, and personal storage chests.',
  },
  {
    id: 'ice_loot_bosses',
    title: '30 Ice Creatures & Class Gear',
    description: 'Hunt frost wolves, yetis, drakes, liches, and 5 glacial bosses dropping balanced Knight, Paladin, Druid, and Sorcerer gear.',
  },
  {
    id: 'premium_sanctum',
    title: 'Crown of Aether Sanctum',
    description: 'Access the gilded rooftop sanctuary overlooking Aetherport and priority expedition travel.',
  },
  {
    id: 'guild_prestige',
    title: 'Guild Scrims & Prestige',
    description: 'Fair, non-P2W membership — no extra damage or HP buffs sold for real money.',
  },
];

export type CosmeticCategory = 'skin' | 'mount' | 'pet';

export interface CosmeticItemDef {
  id: string;
  name: string;
  category: CosmeticCategory;
  priceGold: number;
  previewBadge: string;
  description: string;
}

export const COSMETIC_CATALOG: CosmeticItemDef[] = [
  {
    id: 'cos_skin_boreal_cloak',
    name: 'Boreal Aurora Cloak',
    category: 'skin',
    priceGold: 4500,
    previewBadge: 'Cloak Skin',
    description: 'Shimmering cyan-and-cobalt northern traveler cloak (visual only).',
  },
  {
    id: 'cos_skin_gilded_templar',
    name: 'Sunstone Templar Trim',
    category: 'skin',
    priceGold: 6000,
    previewBadge: 'Armor Trim',
    description: 'Engraved brass shoulder filigree honoring Eldoria’s founding guard (visual only).',
  },
  {
    id: 'cos_mount_frost_stag',
    name: 'Rimepeak Frost Stag',
    category: 'mount',
    priceGold: 9000,
    previewBadge: 'Mount Preview',
    description: 'Antlered snow stag companion reserved for the upcoming mount stable release (visual only).',
  },
  {
    id: 'cos_pet_glacier_wisp',
    name: 'Glacier Lantern Wisp',
    category: 'pet',
    priceGold: 3800,
    previewBadge: 'Pet Preview',
    description: 'Harmless floating ice lantern sprite that orbits proudly inside towns (visual only).',
  },
];

export interface MarketListing {
  id: string;
  sellerAccountId: string;
  sellerCharacterId: string;
  sellerName: string;
  itemId: string;
  itemName: string;
  qty: number;
  priceGold: number;
  feeGold: number;
  status: 'active' | 'sold' | 'cancelled';
  buyerName?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface GuildBankItemSlot {
  itemId: string;
  itemName: string;
  qty: number;
}

export interface GuildBankLogEntry {
  id: string;
  actorName: string;
  action: 'deposit_gold' | 'withdraw_gold' | 'deposit_item' | 'withdraw_item' | 'scrim_scheduled';
  summary: string;
  atMs: number;
}

export interface GuildBankRecord {
  guildId: string;
  gold: number;
  items: GuildBankItemSlot[];
  withdrawDailyLimitGold: number;
  logs: GuildBankLogEntry[];
  updatedAtMs: number;
}

export interface GuildScrimSchedule {
  id: string;
  guildId: string;
  guildName: string;
  opponentGuildName: string;
  scheduledForIso: string;
  mode: '5v5' | '10v10' | 'open';
  notes: string;
  createdBy: string;
  createdAtMs: number;
}

export interface ArenaRatingRecord {
  accountId: string;
  characterId: string;
  characterName: string;
  vocation: string;
  level: number;
  elo: number;
  wins: number;
  losses: number;
  streak: number;
  updatedAtMs: number;
}

export interface ArenaMatchRecord {
  id: string;
  winnerAccountId: string;
  winnerName: string;
  loserAccountId: string;
  loserName: string;
  winnerEloDelta: number;
  loserEloDelta: number;
  rewardGold: number;
  zone: string;
  dayKey: string;
  atMs: number;
}

export interface LoginRewardState {
  accountId: string;
  streak: number; // 1..7 cycling
  lastClaimDayKey: string;
  totalClaims: number;
  updatedAtMs: number;
}

export interface LoginRewardDef {
  day: number;
  gold: number;
  label: string;
  bonusItemId?: string;
}

export const LOGIN_REWARD_CYCLE: LoginRewardDef[] = [
  { day: 1, gold: 120, label: '120 gold coins' },
  { day: 2, gold: 200, label: '200 gold coins' },
  { day: 3, gold: 300, label: '300 gold + Travel Rations' },
  { day: 4, gold: 450, label: '450 gold coins' },
  { day: 5, gold: 650, label: '650 gold + Mana Tonic' },
  { day: 6, gold: 900, label: '900 gold coins' },
  { day: 7, gold: 1500, label: '1,500 gold Veteran Cache' },
];

export interface BossTimerMeta {
  bossId: string;
  name: string;
  zoneLabel: string;
  level: number;
  respawnMinutes: number;
  premiumOnly: boolean;
}

export const MAJOR_BOSS_TIMERS: BossTimerMeta[] = [
  { bossId: 'frost_sovereign', name: 'Frost Sovereign', zoneLabel: "Frost Sovereign's Sanctum", level: 150, respawnMinutes: 60, premiumOnly: true },
  { bossId: 'glacial_behemoth', name: 'Glacial Behemoth', zoneLabel: 'Rimepeak Caverns', level: 125, respawnMinutes: 45, premiumOnly: true },
  { bossId: 'lich_king_borealis', name: 'Lich King Borealis', zoneLabel: 'Frozen Citadel Ruins', level: 95, respawnMinutes: 40, premiumOnly: true },
  { bossId: 'vizier_amenhotep_miniboss', name: 'Vizier Amenhotep', zoneLabel: 'Underworld Caves', level: 70, respawnMinutes: 35, premiumOnly: false },
  { bossId: 'abyssal_leviathan', name: 'Abyssal Leviathan', zoneLabel: 'Sunken Reef Cathedral', level: 85, respawnMinutes: 45, premiumOnly: false },
];

export interface HouseChestRecord {
  houseId: string;
  items: GuildBankItemSlot[];
  updatedAtMs: number;
}

/**
 * Canonical Paymob Transaction HMAC field concatenation order per Paymob docs.
 * Used on the server with crypto.createHmac('sha512', PAYMOB_HMAC_SECRET).
 */
export function buildPaymobHmacString(obj: Record<string, any>): string {
  const safe = (v: unknown): string => {
    if (v === undefined || v === null) return '';
    if (typeof v === 'boolean') return v ? 'true' : 'false';
    return String(v);
  };
  const order = obj.order && typeof obj.order === 'object' ? obj.order : {};
  const source = obj.source_data && typeof obj.source_data === 'object' ? obj.source_data : {};
  return [
    safe(obj.amount_cents),
    safe(obj.created_at),
    safe(obj.currency),
    safe(obj.error_occured),
    safe(obj.has_parent_transaction),
    safe(obj.id),
    safe(obj.integration_id),
    safe(obj.is_3d_secure),
    safe(obj.is_auth),
    safe(obj.is_capture),
    safe(obj.is_refunded),
    safe(obj.is_standalone_payment),
    safe(obj.is_voided),
    safe(order.id),
    safe(obj.owner),
    safe(obj.pending),
    safe(source.pan),
    safe(source.sub_type),
    safe(source.type),
    safe(obj.success),
  ].join('');
}

export function normalizeInstaPayReference(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\-_]/g, '')
    .slice(0, 48);
}

/**
 * Only permit safe https:// URLs or empty string for proof links (no javascript: or oversized data URLs).
 */
export function sanitizeProofUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length > 500) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export function computeMarketFee(priceGold: number): number {
  if (!Number.isFinite(priceGold) || priceGold <= 0) return 0;
  return Math.max(1, Math.floor(priceGold * MARKET_TAX_RATE));
}

export function computeMarketProceeds(priceGold: number): { feeGold: number; sellerReceivesGold: number } {
  const safePrice = Math.max(0, Math.floor(priceGold));
  const feeGold = computeMarketFee(safePrice);
  return {
    feeGold,
    sellerReceivesGold: Math.max(0, safePrice - feeGold),
  };
}

export function canWithdrawFromGuildBank(
  rank: 'leader' | 'officer' | 'member' | string | undefined,
  amountGold: number,
  dailyLimitGold = 5000
): { allowed: boolean; reason?: string } {
  if (rank === 'leader') return { allowed: true };
  if (rank === 'officer') {
    if (amountGold <= dailyLimitGold) return { allowed: true };
    return { allowed: false, reason: `Officers may withdraw up to ${dailyLimitGold} gold per action.` };
  }
  return { allowed: false, reason: 'Only Guild Leaders and Officers may withdraw from the Guild Bank.' };
}

export function computeEloDelta(winnerElo: number, loserElo: number, kFactor = 28): { winnerDelta: number; loserDelta: number } {
  const expectedWin = 1 / (1 + Math.pow(10, (loserElo - winnerElo) / 400));
  const winnerDelta = Math.max(4, Math.round(kFactor * (1 - expectedWin)));
  const loserDelta = -Math.max(4, Math.round(kFactor * (1 - expectedWin) * 0.9));
  return { winnerDelta, loserDelta };
}

export function canCountRankedMatch(params: {
  winnerAccountId: string;
  loserAccountId: string;
  winnerLevel: number;
  loserLevel: number;
  isSafeZone: boolean;
  matchesTodayBetweenPair: number;
}): { allowed: boolean; reason?: string } {
  if (!params.winnerAccountId || !params.loserAccountId) {
    return { allowed: false, reason: 'Both players must have valid accounts.' };
  }
  if (params.winnerAccountId === params.loserAccountId) {
    return { allowed: false, reason: 'Self-matches are not eligible for Ranked Arena ELO.' };
  }
  if (params.isSafeZone) {
    return { allowed: false, reason: 'Ranked PvP matches cannot be counted inside safe zones.' };
  }
  if (Math.abs(params.winnerLevel - params.loserLevel) > ARENA_MAX_LEVEL_SPREAD) {
    return { allowed: false, reason: `Level gap exceeds ${ARENA_MAX_LEVEL_SPREAD} levels (anti-farm protection).` };
  }
  if (params.matchesTodayBetweenPair >= ARENA_DAILY_OPPONENT_CAP) {
    return { allowed: false, reason: `Daily ranked cap (${ARENA_DAILY_OPPONENT_CAP}) reached against this opponent.` };
  }
  return { allowed: true };
}

export function getNextLoginReward(state: LoginRewardState | undefined, todayDayKey: string): {
  canClaim: boolean;
  nextStreak: number;
  reward: LoginRewardDef;
} {
  if (state && state.lastClaimDayKey === todayDayKey) {
    const idx = ((Math.max(1, state.streak) - 1) % LOGIN_REWARD_CYCLE.length);
    return { canClaim: false, nextStreak: state.streak, reward: LOGIN_REWARD_CYCLE[idx] };
  }
  const prevStreak = state ? Math.max(0, state.streak) : 0;
  const nextStreak = prevStreak + 1;
  const reward = LOGIN_REWARD_CYCLE[(nextStreak - 1) % LOGIN_REWARD_CYCLE.length];
  return { canClaim: true, nextStreak, reward };
}

export function formatUtcDayKey(ms = Date.now()): string {
  return new Date(ms).toISOString().slice(0, 10);
}
