import type { CharacterAppearance, CharacterData, VocationId } from '../shared/gameData';
import type {
  AccountCharacterSummary,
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
    }>('/api/admin/overview'),
  getAdminPlayers: () =>
    apiRequest<{
      accounts: (PublicAccount & { characterCount: number; characterIds: string[] })[];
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
};
