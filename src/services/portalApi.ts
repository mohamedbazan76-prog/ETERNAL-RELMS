import type { CharacterAppearance, CharacterData, VocationId } from '../shared/gameData';
import type {
  AccountCharacterSummary,
  AdminPlayerNotificationSummary,
  AuditLogEntry,
  HighscoreCategory,
  HighscoreEntry,
  NewsArticle,
  PortalGuild,
  PublicAccount,
  PublicCharacterProfile,
  RealmSummary,
  SupportTicket,
  WorldServerConfig,
} from '../shared/portalTypes';
import type {
  ActiveWorldEvent,
  ExpansionQuestDef,
  RepeatableTaskDef,
} from '../shared/expansionQuestsEvents';
import type {
  FurnitureCatalogDef,
  HouseDefinition,
  HouseOwnershipRecord,
  PlacedFurnitureItem,
  PremiumLifecycleStatus,
  PremiumStatusSnapshot,
} from '../shared/housingPremium';

let inMemoryAuthToken: string | null = null;

export function setPortalAuthToken(token: string | null) {
  inMemoryAuthToken = token;
}

export function getPortalAuthToken(): string | null {
  return inMemoryAuthToken;
}

const RETRYABLE_WARMUP_DELAYS_MS = [650, 1300, 2100, 3000];

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const buildHeaders = () => {
    const headers = new Headers(options.headers || {});
    if (options.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (method !== 'GET' && method !== 'HEAD') {
      headers.set('X-Requested-With', 'EternalRealmsPortal');
    }
    if (inMemoryAuthToken && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${inMemoryAuthToken}`);
    }
    return headers;
  };

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= RETRYABLE_WARMUP_DELAYS_MS.length; attempt++) {
    let res: Response;
    try {
      res = await fetch(path, { ...options, headers: buildHeaders(), credentials: 'include' });
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('Network request failed.');
      if (attempt < RETRYABLE_WARMUP_DELAYS_MS.length) {
        await sleepMs(RETRYABLE_WARMUP_DELAYS_MS[attempt]);
        continue;
      }
      throw lastError;
    }

    const contentType = res.headers.get('content-type') || '';
    const text = await res.text();
    const looksLikeHtml = /^\s*</.test(text) || contentType.toLowerCase().includes('text/html');
    let data: Record<string, unknown> = {};
    let parseFailed = false;
    try {
      data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      data = {};
      parseFailed = true;
    }

    const isTransientGateway =
      res.status === 502 || res.status === 503 || res.status === 504 || (res.ok && parseFailed && looksLikeHtml);

    if (isTransientGateway && attempt < RETRYABLE_WARMUP_DELAYS_MS.length) {
      await sleepMs(RETRYABLE_WARMUP_DELAYS_MS[attempt]);
      continue;
    }

    if (!res.ok) {
      throw new Error(typeof data.error === 'string' ? data.error : `Request failed (${res.status})`);
    }
    if (parseFailed || typeof data !== 'object' || data === null) {
      throw new Error(
        `Unexpected non-JSON server response (${res.status} ${contentType || 'unknown'}) from ${path}.`
      );
    }
    return data as T;
  }

  throw lastError || new Error(`Request failed for ${path}.`);
}

export interface AuthSessionResponse {
  token: string;
  account: PublicAccount;
  characters: AccountCharacterSummary[];
  recoveryCode?: string;
  verifyPreviewCode?: string;
}

export const portalApi = {
  getSummary: () => apiRequest<RealmSummary>('/api/portal/summary'),
  getNews: () => apiRequest<{ articles: NewsArticle[] }>('/api/news'),
  getSession: () =>
    apiRequest<{
      authenticated: boolean;
      token: string | null;
      account: PublicAccount | null;
      characters: AccountCharacterSummary[];
    }>('/api/auth/session'),

  register: (payload: { email: string; username: string; password: string; acceptTerms: boolean }) =>
    apiRequest<AuthSessionResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    apiRequest<AuthSessionResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: () =>
    apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  linkGoogleToken: (idToken: string, cloudCharacters?: CharacterData[] | CharacterData | null) => {
    const list = Array.isArray(cloudCharacters)
      ? cloudCharacters
      : cloudCharacters
      ? [cloudCharacters]
      : [];
    return apiRequest<AuthSessionResponse>('/api/auth/google-link', {
      method: 'POST',
      body: JSON.stringify({
        idToken,
        cloudCharacter: list[0] || undefined,
        cloudCharacters: list.length > 0 ? list : undefined,
      }),
    });
  },

  consolidateGoogleAccount: (payload: {
    canonicalIdToken: string;
    sourceIdToken?: string;
    sourceEmail?: string;
    sourcePassword?: string;
    sourceRecoveryCode?: string;
  }) =>
    apiRequest<
      AuthSessionResponse & {
        ok: boolean;
        alreadyConsolidated?: boolean;
        operationId?: string;
        transferredCharacterIds: string[];
      }
    >('/api/auth/consolidate-google', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  requestEmailVerification: () =>
    apiRequest<{ alreadyVerified?: boolean; sent?: boolean; expiresInMinutes?: number; previewCode?: string; account?: PublicAccount }>(
      '/api/auth/request-verification',
      { method: 'POST' }
    ),

  verifyEmailCode: (code: string) =>
    apiRequest<{ account: PublicAccount }>('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  requestResetCode: (email: string) =>
    apiRequest<{ sent: boolean; expiresInMinutes: number; previewCode?: string }>('/api/auth/request-reset-code', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  confirmPasswordReset: (payload: {
    email: string;
    recoveryCode?: string;
    emailCode?: string;
    newPassword: string;
  }) =>
    apiRequest<{ ok: boolean; newRecoveryCode: string }>('/api/auth/confirm-reset', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    apiRequest<{ ok: boolean; account: PublicAccount }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateSecurity: (payload: { loginAlerts?: boolean; rotateRecoveryKey?: boolean; currentPassword?: string }) =>
    apiRequest<{ account: PublicAccount; recoveryCode?: string }>('/api/auth/security', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getAccountMe: () =>
    apiRequest<{
      account: PublicAccount;
      characters: AccountCharacterSummary[];
      pendingInvites: {
        guildId: string;
        guildName: string;
        guildTag: string;
        charId: string;
        charName: string;
        invitedBy: string;
      }[];
    }>('/api/account/me'),

  createCharacter: (payload: { name: string; vocation: VocationId; appearance?: CharacterAppearance }) =>
    apiRequest<{ character: CharacterData; characters: AccountCharacterSummary[] }>(
      '/api/account/characters',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  deleteCharacter: (charId: string) =>
    apiRequest<{ characters: AccountCharacterSummary[] }>(
      `/api/account/characters/${encodeURIComponent(charId)}`,
      { method: 'DELETE' }
    ),

  saveCharacterProgress: (charId: string) =>
    apiRequest<{ ok: boolean; savedAt: number; character?: CharacterData }>(
      `/api/account/characters/${encodeURIComponent(charId)}/save`,
      { method: 'POST' }
    ),

  syncCloudCharacters: (cloudCharacters: CharacterData[]) =>
    apiRequest<{ ok: boolean; characters: AccountCharacterSummary[] }>(
      '/api/account/characters/sync-cloud',
      {
        method: 'POST',
        body: JSON.stringify({ cloudCharacters }),
      }
    ),

  listCharacters: (search = '') =>
    apiRequest<{ onlineCount: number; totalCount: number; characters: PublicCharacterProfile[] }>(
      `/api/characters${search ? `?search=${encodeURIComponent(search)}` : ''}`
    ),

  getCharacterProfile: (nameOrId: string) =>
    apiRequest<{ profile: PublicCharacterProfile }>(
      `/api/characters/${encodeURIComponent(nameOrId)}`
    ),

  getHighscores: (params: {
    category: HighscoreCategory;
    vocation?: string;
    guild?: string;
    search?: string;
    sortDir?: 'asc' | 'desc';
    page?: number;
    pageSize?: number;
  }) => {
    const qs = new URLSearchParams();
    qs.set('category', params.category);
    if (params.vocation) qs.set('vocation', params.vocation);
    if (params.guild && params.guild !== 'all') qs.set('guild', params.guild);
    if (params.search) qs.set('search', params.search);
    if (params.sortDir) qs.set('sortDir', params.sortDir);
    if (params.page) qs.set('page', String(params.page));
    if (params.pageSize) qs.set('pageSize', String(params.pageSize));
    return apiRequest<{
      category: HighscoreCategory;
      world: string;
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
      availableGuilds?: string[];
      entries: HighscoreEntry[];
    }>(`/api/highscores?${qs.toString()}`);
  },

  listGuilds: () => apiRequest<{ guilds: PortalGuild[] }>('/api/guilds'),
  getGuild: (id: string) => apiRequest<{ guild: PortalGuild }>(`/api/guilds/${encodeURIComponent(id)}`),
  createGuild: (payload: { charId: string; name: string; tag: string; description: string; motto?: string }) =>
    apiRequest<{ guild: PortalGuild }>('/api/guilds', { method: 'POST', body: JSON.stringify(payload) }),
  updateGuildDetails: (id: string, payload: { description?: string; motto?: string }) =>
    apiRequest<{ guild: PortalGuild }>(`/api/guilds/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  joinGuild: (id: string, charId: string) =>
    apiRequest<{ guild: PortalGuild }>(`/api/guilds/${encodeURIComponent(id)}/join`, {
      method: 'POST',
      body: JSON.stringify({ charId }),
    }),
  leaveGuild: (id: string, charId: string) =>
    apiRequest<{ disbanded: boolean; guild: PortalGuild | null }>(`/api/guilds/${encodeURIComponent(id)}/leave`, {
      method: 'POST',
      body: JSON.stringify({ charId }),
    }),
  inviteToGuild: (id: string, charName: string) =>
    apiRequest<{ guild: PortalGuild }>(`/api/guilds/${encodeURIComponent(id)}/invite`, {
      method: 'POST',
      body: JSON.stringify({ charName }),
    }),
  respondGuildInvite: (id: string, charId: string, accept: boolean) =>
    apiRequest<{ guild: PortalGuild | null }>(`/api/guilds/${encodeURIComponent(id)}/respond-invite`, {
      method: 'POST',
      body: JSON.stringify({ charId, accept }),
    }),
  updateGuildMember: (id: string, charId: string, payload: { rank?: 'leader' | 'officer' | 'member'; action?: 'kick' }) =>
    apiRequest<{ guild: PortalGuild | null; disbanded?: boolean }>(
      `/api/guilds/${encodeURIComponent(id)}/members/${encodeURIComponent(charId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),

  getCreatureSpawns: () =>
    apiRequest<{ spawns: Record<string, { spawnCount: number; coordinates: { x: number; z: number }[] }>; totalSpawns: number }>(
      '/api/encyclopedia/spawns'
    ),

  listMyTickets: () => apiRequest<{ tickets: SupportTicket[] }>('/api/support/tickets'),
  submitTicket: (payload: {
    authorName?: string;
    contactEmail?: string;
    category: SupportTicket['category'];
    subject: string;
    message: string;
  }) => apiRequest<{ ticket: SupportTicket }>('/api/support/tickets', { method: 'POST', body: JSON.stringify(payload) }),

  getAdminStatus: () =>
    apiRequest<{ adminConfigured: boolean; passcodeConfigured: boolean; currentUserIsAdmin: boolean }>('/api/admin/status'),
  claimAdmin: (passcode?: string) =>
    apiRequest<{ ok: boolean; token?: string; account: PublicAccount }>('/api/admin/claim', {
      method: 'POST',
      body: JSON.stringify({ passcode: passcode || '' }),
    }),
  getAdminOverview: () =>
    apiRequest<{
      uptimeSec: number;
      playersOnline: number;
      activeMonsters: number;
      totalMonsters: number;
      worldLootBags: number;
      tradeHistoryCount: number;
      totalAccounts: number;
      totalCharacters: number;
      totalGuilds: number;
      openTickets: number;
      worldConfig: WorldServerConfig;
      recentTrades: Record<string, unknown>[];
      playerNotifications?: AdminPlayerNotificationSummary;
    }>('/api/admin/overview'),
  getAdminPlayers: () =>
    apiRequest<{
      accounts: (PublicAccount & {
        firebaseUid?: string | null;
        characterCount: number;
        characterIds: string[];
        premium?: PremiumStatusSnapshot;
      })[];
      characters: {
        id: string;
        ownerUid: string;
        accountId: string | null;
        name: string;
        vocation: VocationId;
        level: number;
        xp: number;
        gold: number;
        bankGold: number;
        zone: string;
        guildId: string;
        guildTag?: string;
        online: boolean;
        createdAt: number;
        lastLoginAt: number;
        bannedUntil: number | null;
        banReason: string | null;
      }[];
      guilds: PortalGuild[];
    }>('/api/admin/players'),
  adminBanAccount: (id: string, payload: { unban?: boolean; durationHours?: number; reason?: string }) =>
    apiRequest<{ account: PublicAccount }>(`/api/admin/accounts/${encodeURIComponent(id)}/ban`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  adminSetRole: (id: string, role: 'player' | 'admin') =>
    apiRequest<{ account: PublicAccount }>(`/api/admin/accounts/${encodeURIComponent(id)}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),
  adminUpdateCharacter: (id: string, payload: { teleportTemple?: boolean; banHours?: number; banReason?: string }) =>
    apiRequest<{ ok: boolean }>(`/api/admin/characters/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  adminDeleteCharacter: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/characters/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  adminCreateNews: (payload: {
    title: string;
    category: NewsArticle['category'];
    summary: string;
    content: string;
    pinned?: boolean;
  }) => apiRequest<{ article: NewsArticle }>('/api/admin/news', { method: 'POST', body: JSON.stringify(payload) }),
  adminUpdateNews: (
    id: string,
    payload: Partial<{ title: string; category: NewsArticle['category']; summary: string; content: string; pinned: boolean }>
  ) =>
    apiRequest<{ article: NewsArticle }>(`/api/admin/news/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  adminDeleteNews: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/news/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  adminUpdateConfig: (payload: Partial<WorldServerConfig>) =>
    apiRequest<{ worldConfig: WorldServerConfig }>('/api/admin/config', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  adminDeleteGuild: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/admin/guilds/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  adminListTickets: () => apiRequest<{ tickets: SupportTicket[] }>('/api/admin/tickets'),
  adminReplyTicket: (id: string, payload: { status?: SupportTicket['status']; adminReply?: string }) =>
    apiRequest<{ ticket: SupportTicket }>(`/api/admin/tickets/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  getAdminAuditLogs: (limit = 120) =>
    apiRequest<{ logs: AuditLogEntry[] }>(`/api/admin/audit-logs?limit=${limit}`),

  // Expansion Quests, Daily/Weekly Tasks & World Events
  getExpansionOverview: () =>
    apiRequest<{
      quests: ExpansionQuestDef[];
      dailyTasks: RepeatableTaskDef[];
      weeklyTasks: RepeatableTaskDef[];
      worldEvents: ActiveWorldEvent[];
    }>('/api/expansion/overview'),
  getExpansionProgress: () =>
    apiRequest<{
      progress: {
        dayKey: string;
        weekKey: string;
        quests: Record<string, { kills: number; claimed: boolean }>;
        daily: Record<string, { kills: number; claimed: boolean }>;
        weekly: Record<string, { kills: number; claimed: boolean }>;
      };
      worldEvents: ActiveWorldEvent[];
    }>('/api/expansion/progress'),
  claimExpansionTask: (payload: { kind: 'quest' | 'daily' | 'weekly'; taskId: string; characterId?: string }) =>
    apiRequest<{
      ok: boolean;
      rewardGold: number;
      rewardXp: number;
      rewardItemId: string | null;
      rewardItemQty: number;
      progress: {
        dayKey: string;
        weekKey: string;
        quests: Record<string, { kills: number; claimed: boolean }>;
        daily: Record<string, { kills: number; claimed: boolean }>;
        weekly: Record<string, { kills: number; claimed: boolean }>;
      };
    }>('/api/expansion/claim', { method: 'POST', body: JSON.stringify(payload) }),

  // Premium Membership & Sanctum Gate
  getPremiumStatus: () =>
    apiRequest<
      PremiumStatusSnapshot & {
        canonicalAccountId?: string;
        unlockedPremiumCities?: string[];
        sanctumGate: {
          id: string;
          name: string;
          floor: number;
          x: number;
          z: number;
          minLevel: number;
          description: string;
        };
      }
    >('/api/premium/status'),
  refreshPremiumStatus: (firebaseIdToken?: string) =>
    apiRequest<
      PremiumStatusSnapshot & {
        ok: boolean;
        reconciledCount: number;
        onlineSynced: boolean;
        firestoreVerified?: boolean;
        firestoreAction?: string;
        firestoreError?: string;
        canonicalAccountId: string;
        unlockedPremiumCities: string[];
        sanctumGate: {
          id: string;
          name: string;
          floor: number;
          x: number;
          z: number;
          minLevel: number;
          description: string;
        };
      }
    >('/api/premium/refresh', {
      method: 'POST',
      body: JSON.stringify(firebaseIdToken ? { firebaseIdToken } : {}),
    }),
  enterPremiumSanctum: () =>
    apiRequest<{ allowed: boolean; sanctum: { id: string; name: string; floor: number; x: number; z: number } }>(
      '/api/premium/enter-sanctum',
      { method: 'POST' }
    ),
  adminUpdatePremium: (payload: {
    accountId: string;
    action: 'grant' | 'revoke';
    days?: number;
    idempotencyKey?: string;
  }) =>
    apiRequest<{
      ok: boolean;
      duplicate?: boolean;
      active: boolean;
      premium: { expiresAtMs: number };
      premiumStatus?: PremiumStatusSnapshot;
      sync?: { ok: boolean; onlineClientsNotified: number; queuedForOfflineLogin: boolean; error?: string };
    }>('/api/admin/premium', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  retryAdminPremiumSync: (accountId?: string) =>
    apiRequest<{
      ok: boolean;
      results: {
        accountId: string;
        ok: boolean;
        onlineClientsNotified: number;
        queuedForOfflineLogin: boolean;
        error?: string;
        premiumStatus: PremiumStatusSnapshot;
      }[];
    }>('/api/admin/premium/retry-sync', {
      method: 'POST',
      body: JSON.stringify(accountId ? { accountId } : {}),
    }),
  getAdminPremiumAudit: (limit = 60) =>
    apiRequest<{
      logs: {
        id: string;
        atMs: number;
        accountId: string;
        event: string;
        actor: string;
        detail: string;
        orderId?: string;
        expiresAtMs?: number;
      }[];
      pendingSyncAccounts: string[];
    }>(`/api/admin/premium/audit?limit=${limit}`),

  // Purchasable Eldoria & Frozen Harbor Houses + Decoration Mode
  listHouses: () =>
    apiRequest<{
      definitions: HouseDefinition[];
      records: HouseOwnershipRecord[];
      furnitureCatalog: FurnitureCatalogDef[];
    }>('/api/houses'),
  buyHouse: (houseId: string, characterId?: string) =>
    apiRequest<{ ok: boolean; house: HouseOwnershipRecord; remainingGold: number }>(
      `/api/houses/${encodeURIComponent(houseId)}/buy`,
      { method: 'POST', body: JSON.stringify({ characterId }) }
    ),
  sellHouse: (houseId: string) =>
    apiRequest<{ ok: boolean; refundGold: number; house: HouseOwnershipRecord }>(
      `/api/houses/${encodeURIComponent(houseId)}/sell`,
      { method: 'POST' }
    ),
  saveHouseFurniture: (houseId: string, furniture: PlacedFurnitureItem[]) =>
    apiRequest<{ ok: boolean; house: HouseOwnershipRecord }>(
      `/api/houses/${encodeURIComponent(houseId)}/furniture`,
      { method: 'PUT', body: JSON.stringify({ furniture }) }
    ),
  saveHouseVisitors: (
    houseId: string,
    visitorAccessMode: 'private' | 'friends' | 'public',
    allowedVisitorNames: string[]
  ) =>
    apiRequest<{ ok: boolean; house: HouseOwnershipRecord }>(
      `/api/houses/${encodeURIComponent(houseId)}/visitors`,
      { method: 'PUT', body: JSON.stringify({ visitorAccessMode, allowedVisitorNames }) }
    ),

  // =========================================================================
  // COMMERCIAL MILESTONE APIs (Payments, Orders, Market, Guild Bank, Arena)
  // =========================================================================
  getStoreConfig: () =>
    apiRequest<{
      productId: string;
      productName: string;
      durationDays: number;
      priceEgp: number;
      currency: 'EGP';
      paymobConfigured: boolean;
      paymobWebhookConfigured: boolean;
      manualInstaPayConfigured: boolean;
      instaPayHandle: string | null;
      benefits: { id: string; title: string; description: string }[];
      cosmetics: { id: string; name: string; category: string; priceGold: number; previewBadge: string; description: string }[];
    }>('/api/payments/config'),
  createPaymobCheckout: (characterId?: string) =>
    apiRequest<{
      ok: boolean;
      configured: boolean;
      fallbackAvailable?: boolean;
      checkoutUrl?: string;
      message?: string;
      error?: string;
    }>('/api/payments/paymob/create', {
      method: 'POST',
      body: JSON.stringify({ characterId }),
    }),
  submitManualInstaPay: (payload: {
    referenceNumber: string;
    proofUrl?: string;
    proofNote?: string;
    characterId?: string;
  }) =>
    apiRequest<{ ok: boolean; order: import('../shared/commercialSystems').PaymentOrder }>(
      '/api/payments/instapay/manual',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  getPaymentHistory: () =>
    apiRequest<{
      premium: PremiumStatusSnapshot;
      orders: (import('../shared/commercialSystems').PaymentOrder & {
        displayStatus?: PremiumLifecycleStatus;
        displayStatusLabel?: string;
      })[];
      transactions: import('../shared/commercialSystems').PaymentTransaction[];
    }>('/api/payments/history'),
  getAdminOrders: (status?: string) =>
    apiRequest<{
      orders: (import('../shared/commercialSystems').PaymentOrder & {
        canonicalAccountId?: string;
        firebaseUid?: string | null;
        accountUsername?: string;
        accountRole?: string;
        premiumStatus?: PremiumStatusSnapshot;
        displayStatus?: PremiumLifecycleStatus;
        displayStatusLabel?: string;
      })[];
    }>(
      `/api/admin/orders${status ? `?status=${encodeURIComponent(status)}` : ''}`
    ),
  decideAdminOrder: (orderId: string, decision: 'approve' | 'reject', adminNote?: string) =>
    apiRequest<{
      ok: boolean;
      duplicate?: boolean;
      canonicalAccountId?: string;
      firebaseUid?: string | null;
      order: import('../shared/commercialSystems').PaymentOrder;
      transaction?: import('../shared/commercialSystems').PaymentTransaction;
      premium?: { expiresAtMs: number };
      premiumStatus?: PremiumStatusSnapshot;
      sync?: { ok: boolean; onlineClientsNotified: number; queuedForOfflineLogin: boolean; error?: string };
    }>(
      `/api/admin/orders/${encodeURIComponent(orderId)}/decide`,
      { method: 'POST', body: JSON.stringify({ decision, adminNote }) }
    ),
  retryAdminOrderSync: (orderId: string) =>
    apiRequest<{
      ok: boolean;
      order: import('../shared/commercialSystems').PaymentOrder;
      premiumStatus?: PremiumStatusSnapshot;
      sync?: { ok: boolean; onlineClientsNotified: number; queuedForOfflineLogin: boolean; error?: string };
    }>(`/api/admin/orders/${encodeURIComponent(orderId)}/retry-sync`, {
      method: 'POST',
    }),
  getMarketListings: () =>
    apiRequest<{ listings: import('../shared/commercialSystems').MarketListing[] }>('/api/market/listings'),
  createMarketListing: (payload: { itemId: string; qty: number; priceGold: number; characterId?: string }) =>
    apiRequest<{ ok: boolean; listing: import('../shared/commercialSystems').MarketListing }>(
      '/api/market/listings',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  buyMarketListing: (listingId: string, characterId?: string) =>
    apiRequest<{ ok: boolean; listing: import('../shared/commercialSystems').MarketListing; remainingGold: number; feeSinkGold: number }>(
      `/api/market/listings/${encodeURIComponent(listingId)}/buy`,
      { method: 'POST', body: JSON.stringify({ characterId }) }
    ),
  cancelMarketListing: (listingId: string) =>
    apiRequest<{ ok: boolean; listing: import('../shared/commercialSystems').MarketListing }>(
      `/api/market/listings/${encodeURIComponent(listingId)}/cancel`,
      { method: 'POST' }
    ),
  getGuildBank: (guildId: string) =>
    apiRequest<{
      bank: import('../shared/commercialSystems').GuildBankRecord;
      scrims: import('../shared/commercialSystems').GuildScrimSchedule[];
    }>(`/api/guilds/${encodeURIComponent(guildId)}/bank`),
  depositGuildBank: (guildId: string, payload: { gold?: number; itemId?: string; qty?: number }) =>
    apiRequest<{ ok: boolean; bank: import('../shared/commercialSystems').GuildBankRecord }>(
      `/api/guilds/${encodeURIComponent(guildId)}/bank/deposit`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  withdrawGuildBank: (guildId: string, payload: { gold?: number; itemId?: string; qty?: number }) =>
    apiRequest<{ ok: boolean; bank: import('../shared/commercialSystems').GuildBankRecord }>(
      `/api/guilds/${encodeURIComponent(guildId)}/bank/withdraw`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  scheduleGuildScrim: (
    guildId: string,
    payload: { opponentGuildName: string; scheduledForIso: string; mode: '5v5' | '10v10' | 'open'; notes?: string }
  ) =>
    apiRequest<{ ok: boolean; scrim: import('../shared/commercialSystems').GuildScrimSchedule }>(
      `/api/guilds/${encodeURIComponent(guildId)}/scrims`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  getArenaLeaderboard: () =>
    apiRequest<{
      leaderboard: import('../shared/commercialSystems').ArenaRatingRecord[];
      recentMatches: import('../shared/commercialSystems').ArenaMatchRecord[];
    }>('/api/arena/leaderboard'),
  getRetentionStatus: () =>
    apiRequest<{
      loginReward: {
        canClaim: boolean;
        streak: number;
        reward: import('../shared/commercialSystems').LoginRewardDef;
        lastClaimDayKey: string;
      };
      activeEvents: ActiveWorldEvent[];
      bossTimers: (import('../shared/commercialSystems').BossTimerMeta & {
        status: 'alive' | 'respawning';
        remainingSeconds: number;
        respawnAtMs: number;
      })[];
      unlockedCosmetics: string[];
    }>('/api/retention/status'),
  claimLoginReward: (characterId?: string) =>
    apiRequest<{
      ok: boolean;
      reward: import('../shared/commercialSystems').LoginRewardDef;
      streak: number;
      newGold: number;
    }>('/api/retention/login-claim', { method: 'POST', body: JSON.stringify({ characterId }) }),
  purchaseCosmetic: (cosmeticId: string, characterId?: string) =>
    apiRequest<{ ok: boolean; unlockedCosmetics: string[]; remainingGold: number }>(
      '/api/cosmetics/purchase',
      { method: 'POST', body: JSON.stringify({ cosmeticId, characterId }) }
    ),
  getHouseChest: (houseId: string) =>
    apiRequest<{ chest: import('../shared/commercialSystems').HouseChestRecord; maxSlots: number }>(
      `/api/houses/${encodeURIComponent(houseId)}/chest`
    ),
  updateHouseChest: (houseId: string, payload: { action: 'deposit' | 'withdraw'; itemId: string; qty: number; characterId?: string }) =>
    apiRequest<{ ok: boolean; chest: import('../shared/commercialSystems').HouseChestRecord }>(
      `/api/houses/${encodeURIComponent(houseId)}/chest`,
      { method: 'PUT', body: JSON.stringify(payload) }
    ),
};
