import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  ITEMS,
  MONSTER_TEMPLATES,
  VOCATIONS,
  createStarterCharacter,
  getDefaultAppearanceForVocation,
  sanitizeAppearance,
  type CharacterAppearance,
  type CharacterData,
  type TradeHistoryEntry,
  type WorldLootBag,
} from '../shared/gameData.ts';
import {
  isCandidateNewerThanLocal,
  sanitizeEmailDocId,
} from '../shared/cloudSyncGuard.ts';
import { mergeCharacterRecordsPreservingProgress } from '../shared/accountMerge.ts';
import {
  DAILY_TASKS,
  EXPANSION_QUESTS,
  WEEKLY_TASKS,
  getActiveWorldEvents,
} from '../shared/expansionQuestsEvents.ts';
import {
  FURNITURE_CATALOG,
  HOUSE_DEFINITIONS,
  PREMIUM_DEFAULT_DAYS,
  PREMIUM_SANCTUM_GATE,
  canEnterPremiumSanctum,
  computeHouseSellRefund,
  computeMerchantSellPrice,
  grantPremiumDays,
  isPremiumActive,
  revokePremium,
  sanitizeAllowedVisitorNames,
  validateHouseFurnitureList,
} from '../shared/housingPremium.ts';
import {
  applyPremiumEntitlementIdempotent,
  applyPremiumRevocation,
  getHouseRecord,
  getPendingSyncAccounts,
  getPlayerExpansionProgress,
  getPremiumRecord,
  getPremiumStatusSnapshot,
  listHouseRecords,
  listPremiumAuditLogs,
  markPremiumSyncResult,
  saveExpansionProgress,
  setHouseRecord,
  setPremiumAccountResolver,
} from './expansionStore.ts';
import { attachCommercialRoutes, reconcilePaidOrdersForAccount } from './paymobRoutes.ts';
import { verifyAndSyncFirestoreEntitlementForAccount } from './firestoreEntitlementVerifier.ts';
import {
  evaluateAchievements,
  type AccountCharacterSummary,
  type GuildRank,
  type HighscoreCategory,
  type HighscoreEntry,
  type NewsArticle,
  type PublicCharacterProfile,
  type RealmSummary,
  type SupportTicket,
} from '../shared/portalTypes.ts';
import {
  addMemberToGuild,
  appendAuditLog,
  attachCharacterToAccount,
  buildPublicCharacterProfile,
  cloudBackupService,
  checkAccountLoginLock,
  checkRateLimit,
  clearFailedLogins,
  consolidateAccountIntoCanonical,
  consolidateDuplicateVerifiedAccounts,
  countAllGuilds,
  createAccount,
  createAutomatedBackupSnapshot,
  createNewsArticle,
  createPortalGuild,
  createSupportTicket,
  deleteNewsArticle,
  deletePortalGuild,
  detachCharacterFromAccount,
  findAccountByEmail,
  findAccountByGoogleUid,
  findAccountByUsername,
  findGuildForCharacter,
  flushPortalStateSync,
  getAccountAliasesSnapshot,
  getAccountById,
  getAllAliasIdsForCanonical,
  getAllAccounts,
  getDeletedCharacterTombstone,
  getOrInitCharacterMeta,
  getPersistenceHealthSnapshot,
  getPortalGuildById,
  getWorldConfig,
  hasAnyAdminAccount,
  hashSecret,
  inviteToPortalGuild,
  isAccountBanned,
  isCharacterBanned,
  isValidVocationId,
  issueAuthToken,
  listAuditLogs,
  listBackupSnapshots,
  listDeletedCharacters,
  listNews,
  listPortalGuilds,
  listRetiredAccountTombstones,
  listSupportTickets,
  OWNER_ADMIN_EMAIL,
  getAdminPlayerNotificationSummary,
  maskAccountIdentifier,
  markRestoreTestSucceeded,
  recordAdminPlayerNotification,
  recordFailedLogin,
  recordPersistenceEvent,
  removeMemberFromGuild,
  replySupportTicket,
  resolveCanonicalAccountId,
  respondGuildInvite,
  restoreDeletedCharacterRecord,
  schedulePortalPersist,
  softDeleteCharacterRecord,
  toPublicAccount,
  trackCharacterCountSnapshot,
  updateGuildMemberRank,
  updateNewsArticle,
  updatePortalGuildDetails,
  updateWorldConfig,
  verifyAuthToken,
  verifyBackupSnapshot,
  verifyFirebaseIdToken,
  verifySecret,
  PORTAL_DATA_DIR,
  type ServerAccountRecord,
} from './portalStore.ts';
import { getEnvironmentIdentity, validateBackupTargetCompatibility } from './envIdentity.ts';
import { detectRestoreConflicts, verifySnapshotDirectoryIntegrity } from './recoveryManager.ts';
import os from 'os';

export interface PortalRouteDeps {
  players: Map<
    string,
    {
      id: string;
      x: number;
      z: number;
      floor?: number;
      dirtySync?: boolean;
      char: CharacterData;
      ws: { readyState: number; send: (data: string) => void; close: () => void };
    }
  >;
  savedSessions: Map<string, CharacterData>;
  monsters: Map<string, { id: string; templateId: string; x: number; z: number; state: string }>;
  lootBags: Map<string, WorldLootBag>;
  tradeHistory: TradeHistoryEntry[];
  spawnDefinitions: { templateId: string; x: number; z: number }[];
  sanitizeCharacterInput: (id: string, incoming: Partial<CharacterData>) => CharacterData;
  getZoneAt?: (x: number, z: number, floor?: number) => CharacterData['zone'];
  getLastWorldSaveAt?: () => number | null;
  scheduleWorldPersist: () => void;
  flushWorldPersist: () => boolean | void;
  onKickPlayer: (charId: string, reason: string) => void;
  onGuildSynced: (charId: string, guildId: string, guildTag: string) => void;
  onPremiumEntitlementChanged?: (
    accountId: string,
    reason: 'activated' | 'extended' | 'revoked' | 'expired' | 'retry',
    details?: { orderId?: string; referenceNumber?: string; message?: string }
  ) => {
    ok: boolean;
    onlineClientsNotified: number;
    queuedForOfflineLogin: boolean;
    error?: string;
  };
}

const SERVER_BOOT_AT = Date.now();
const SESSION_COOKIE_NAME = 'er_session';

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim().slice(0, 64);
  }
  return (req.socket?.remoteAddress || 'unknown').slice(0, 64);
}

export function parseCookieHeader(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    if (key === name) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim()) || null;
      } catch {
        return part.slice(eq + 1).trim() || null;
      }
    }
  }
  return null;
}

function isHttpsRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return req.secure || proto.includes('https');
}

function setSessionCookie(req: Request, res: Response, token: string) {
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'Max-Age=604800',
  ];
  if (isHttpsRequest(req)) {
    attrs.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: Request, res: Response) {
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (isHttpsRequest(req)) {
    attrs.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function extractBearerToken(req: Request): { token: string | null; fromCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim() || null;
    if (bearer) return { token: bearer, fromCookie: false };
  }
  const cookieToken = parseCookieHeader(req.headers.cookie, SESSION_COOKIE_NAME);
  if (cookieToken) return { token: cookieToken, fromCookie: true };
  return { token: null, fromCookie: false };
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 120;
}

function cleanCharacterName(raw: unknown): string {
  return String(raw || '')
    .replace(/[^a-zA-Z0-9 _-]/g, '')
    .trim()
    .slice(0, 24);
}

export function createPortalRouter(deps: PortalRouteDeps) {
  setPremiumAccountResolver(resolveCanonicalAccountId);
  const router = express.Router();
  const inFlightIdentityLocks = new Map<string, Promise<void>>();

  const withIdentityLock = async <T>(rawKeys: string[], fn: () => Promise<T>): Promise<T> => {
    const sortedKeys = Array.from(new Set(rawKeys.filter(Boolean))).sort();
    const acquireNext = async (idx: number): Promise<T> => {
      if (idx >= sortedKeys.length) {
        return await fn();
      }
      const key = sortedKeys[idx];
      while (inFlightIdentityLocks.has(key)) {
        await inFlightIdentityLocks.get(key);
      }
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      inFlightIdentityLocks.set(key, gate);
      try {
        return await acquireNext(idx + 1);
      } finally {
        inFlightIdentityLocks.delete(key);
        release();
      }
    };
    return await acquireNext(0);
  };

  // Prevent stale cached responses on dynamic account, character, and highscore APIs
  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  const resolveCharacter = (charId: string): CharacterData | undefined => {
    const live = deps.players.get(charId);
    if (live) return live.char;
    return deps.savedSessions.get(charId);
  };

  const getAllCharactersMerged = (): { char: CharacterData; online: boolean }[] => {
    const seen = new Set<string>();
    const list: { char: CharacterData; online: boolean }[] = [];
    for (const pl of deps.players.values()) {
      seen.add(pl.id);
      list.push({ char: pl.char, online: true });
    }
    for (const [id, char] of deps.savedSessions.entries()) {
      if (seen.has(id)) continue;
      list.push({ char, online: false });
    }
    return list;
  };

  const getPublicCharactersMerged = (): { char: CharacterData; online: boolean }[] => {
    return getAllCharactersMerged().filter(({ char }) => {
      if (isCharacterBanned(char.id).banned) return false;
      const meta = getOrInitCharacterMeta(char.id);
      if (char.id.startsWith('guest_') && !meta.accountId) return false;
      return true;
    });
  };

  const isCharacterNameTaken = (candidate: string, excludeCharId?: string): boolean => {
    const lower = candidate.trim().toLowerCase();
    for (const { char } of getAllCharactersMerged()) {
      if (excludeCharId && char.id === excludeCharId) continue;
      if (char.name.trim().toLowerCase() === lower) return true;
    }
    return false;
  };

  const buildAccountCharacters = (acc: ServerAccountRecord): AccountCharacterSummary[] => {
    const onlineIds = new Set(deps.players.keys());
    let reconciled = false;
    // Safely reconcile any existing character owned by this account that is missing from characterIds
    for (const { char } of getAllCharactersMerged()) {
      if (acc.characterIds.includes(char.id)) continue;
      if (char.id.startsWith('guest_')) continue;
      const meta = getOrInitCharacterMeta(char.id);
      if (meta.accountId && meta.accountId !== acc.id) continue;
      const ownedByAccount =
        meta.accountId === acc.id ||
        char.ownerUid === acc.id ||
        Boolean(acc.googleUid && char.ownerUid === acc.googleUid);
      if (ownedByAccount) {
        attachCharacterToAccount(acc.id, char.id);
        recordPersistenceEvent('missingOwnershipLinksRepaired', `Reconciled ${char.id} onto account ${acc.id}`);
        reconciled = true;
      }
    }
    if (reconciled) {
      flushPortalStateSync(true);
    }

    const out: AccountCharacterSummary[] = [];
    for (const cid of acc.characterIds) {
      const char = resolveCharacter(cid);
      if (!char) continue;
      const meta = getOrInitCharacterMeta(cid, acc.id);
      const ach = evaluateAchievements(char);
      const guildMatch = findGuildForCharacter(cid);
      out.push({
        id: char.id,
        name: char.name,
        vocation: char.vocation,
        level: char.level,
        xp: char.xp,
        zone: char.zone,
        floor: char.floor || 0,
        guildId: guildMatch ? guildMatch.guild.id : char.guildId || '',
        guildTag: guildMatch ? guildMatch.guild.tag : char.guildTag,
        guildName: guildMatch ? guildMatch.guild.name : undefined,
        appearance: char.appearance || getDefaultAppearanceForVocation(char.vocation),
        online: onlineIds.has(cid),
        createdAt: meta.createdAt,
        lastLoginAt: meta.lastLoginAt,
        achievementsCount: ach.unlocked.length,
        achievementPoints: ach.points,
        fistLevel: meta.fist.level,
        deaths: meta.deaths || 0,
        monstersKilled: meta.monstersKilled || 0,
      });
    }
    return out.sort((a, b) => b.level - a.level || b.xp - a.xp);
  };

  const requireAuth = (req: Request, res: Response, next: NextFunction) => {
    const { token, fromCookie } = extractBearerToken(req);
    if (
      fromCookie &&
      req.method !== 'GET' &&
      req.method !== 'HEAD' &&
      req.headers['x-requested-with'] !== 'EternalRealmsPortal'
    ) {
      res.status(403).json({ error: 'Invalid request origin header.' });
      return;
    }
    const acc = verifyAuthToken(token);
    if (!acc) {
      res.status(401).json({ error: 'Authentication required. Please log in.' });
      return;
    }
    const ban = isAccountBanned(acc);
    if (ban.banned) {
      res.status(403).json({ error: ban.reason || 'Account is suspended.' });
      return;
    }
    (req as Request & { authAccount: ServerAccountRecord }).authAccount = acc;
    next();
  };

  const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
    requireAuth(req, res, () => {
      const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
      if (acc.role !== 'admin') {
        res.status(403).json({ error: 'Administrator privileges required.' });
        return;
      }
      next();
    });
  };

  // ==================== PUBLIC REALM SUMMARY & NEWS ====================
  router.get('/portal/summary', (_req, res) => {
    const cfg = getWorldConfig();
    const summary: RealmSummary = {
      worldName: cfg.worldName,
      playersOnline: deps.players.size,
      activeMonsters: Array.from(deps.monsters.values()).filter((m) => m.state !== 'dead').length,
      worldLootBags: deps.lootBags.size,
      tradeHistoryCount: deps.tradeHistory.length,
      totalAccounts: getAllAccounts().length,
      totalCharacters: getPublicCharactersMerged().length,
      totalGuilds: countAllGuilds(),
      pvpMode: cfg.pvpMode,
      xpRate: cfg.xpRate,
      lootRate: cfg.lootRate,
      respawnRate: cfg.respawnRate ?? 1.5,
      shipTravelFee: cfg.shipTravelFee ?? 100,
      motd: cfg.motd,
      maintenanceMode: cfg.maintenanceMode,
      registrationsOpen: cfg.registrationsOpen,
      recentNews: listNews().slice(0, 4),
    };
    res.json(summary);
  });

  router.get('/news', (_req, res) => {
    res.json({ articles: listNews() });
  });

  // Public non-secret Firebase/environment identity endpoint for Dev vs Shared verification
  router.get('/portal/environment', (_req, res) => {
    const cfg = getWorldConfig();
    const envId = getEnvironmentIdentity();
    res.json({
      worldName: cfg.worldName,
      environmentId: envId.environmentId,
      firebaseProjectId: envId.firebaseProjectId,
      firestoreDatabaseId: envId.firestoreDatabaseId,
      authDomain: envId.authDomain,
      nodeEnv: envId.nodeEnv,
      cloudBackupConfigured: Boolean(envId.cloudBackupBucket),
      cloudBackupNamespace: envId.cloudBackupPrefix,
    });
  });

  // ==================== AUTHENTICATION & ACCOUNT ====================
  router.get('/auth/session', (req, res) => {
    const { token } = extractBearerToken(req);
    const acc = verifyAuthToken(token);
    if (!acc || isAccountBanned(acc).banned) {
      res.json({ authenticated: false, token: null, account: null, characters: [] });
      return;
    }
    res.json({
      authenticated: true,
      token,
      account: toPublicAccount(acc),
      characters: buildAccountCharacters(acc),
    });
  });

  router.post('/auth/register', (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`reg:${ip}`, 15, 60_000)) {
      res.status(429).json({ error: 'Too many registration attempts. Please wait a minute.' });
      return;
    }
    const cfg = getWorldConfig();
    if (!cfg.registrationsOpen) {
      res.status(403).json({ error: 'New account registrations are temporarily closed by administration.' });
      return;
    }
    const email = String(req.body?.email || '').trim().toLowerCase();
    const rawUsername = String(req.body?.username || '').trim();
    const cleanUsername = rawUsername.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 24);
    const password = String(req.body?.password || '');
    const acceptTerms = req.body?.acceptTerms === true;

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (cleanUsername.length < 2) {
      res.status(400).json({ error: 'Account name must be at least 2 valid characters.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }
    if (!acceptTerms) {
      res.status(400).json({ error: 'You must accept the Eternal Realms Terms of Service and Realm Rules.' });
      return;
    }
    if (findAccountByEmail(email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    if (findAccountByUsername(cleanUsername)) {
      res.status(409).json({ error: 'An account with this username already exists.' });
      return;
    }

    const { account, recoveryCode } = createAccount({
      email,
      username: cleanUsername,
      password,
      emailVerified: false,
      role: 'player',
      ip,
    });
    const initVerifyCode = String(crypto.randomInt(100000, 999999));
    account.verifyCodeHash = hashSecret(initVerifyCode);
    account.verifyCodeExpiresAt = Date.now() + 15 * 60_000;
    const persisted = flushPortalStateSync(true);
    if (!persisted) {
      recordPersistenceEvent('registrationFailures', `Failed to flush new account ${email}`);
      recordPersistenceEvent('saveAckFailures', `portal-state flush failed on /auth/register`);
      res.status(500).json({ error: 'Unable to persist new account right now. Please try again.' });
      return;
    }

    const token = issueAuthToken(account);
    setSessionCookie(req, res, token);
    recordAdminPlayerNotification({
      event: 'new_account_alert',
      identifier: account.email,
      loginMethod: 'email_password',
      isNewAccount: true,
      isAdmin: false,
      detail: `New email/password account registered (user="${account.username}")`,
      dedupeKey: account.id,
      cooldownMs: 10_000,
    });
    res.status(201).json({
      token,
      account: toPublicAccount(account),
      characters: [],
      recoveryCode,
      verifyPreviewCode: process.env.SMTP_HOST ? undefined : initVerifyCode,
    });
  });

  router.post('/auth/login', (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`login:${ip}`, 20, 60_000)) {
      res.status(429).json({ error: 'Too many login attempts from this network. Please try again in a minute.' });
      return;
    }
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const lock = checkAccountLoginLock(email);
    if (lock.locked) {
      appendAuditLog('login_locked', email, `Blocked locked account login attempt from ${ip}`, 'security');
      res.status(429).json({
        error: `Account temporarily locked after repeated failed attempts. Retry in ${lock.retryAfterSec}s.`,
        retryAfterSec: lock.retryAfterSec,
      });
      return;
    }

    const acc = findAccountByEmail(email);
    if (!acc || !acc.passwordHash || !verifySecret(password, acc.passwordHash)) {
      const failState = recordFailedLogin(email);
      appendAuditLog('login_failed', email, `Invalid credentials from ${ip} (locked=${failState.locked})`, failState.locked ? 'security' : 'warn');
      if (failState.locked) {
        res.status(429).json({
          error: `Too many failed login attempts. Account locked for ${failState.retryAfterSec}s.`,
          retryAfterSec: failState.retryAfterSec,
        });
        return;
      }
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const ban = isAccountBanned(acc);
    if (ban.banned) {
      res.status(403).json({ error: ban.reason || 'This account has been suspended.' });
      return;
    }

    clearFailedLogins(email);
    acc.lastLoginAt = Date.now();
    acc.lastLoginIp = ip;
    flushPortalStateSync(true);

    const token = issueAuthToken(acc);
    setSessionCookie(req, res, token);
    const isAdminAcc = acc.role === 'admin' || acc.email.toLowerCase() === OWNER_ADMIN_EMAIL;
    appendAuditLog('login_success', maskAccountIdentifier(acc.email), `Authenticated session (method=email_password)`, 'info');
    recordAdminPlayerNotification({
      event: 'player_login_alert',
      identifier: acc.email,
      loginMethod: 'email_password',
      isNewAccount: false,
      isAdmin: isAdminAcc,
      detail: `Player signed in (user="${acc.username}")`,
      dedupeKey: acc.id,
      cooldownMs: 30_000,
    });
    res.json({
      token,
      account: toPublicAccount(acc),
      characters: buildAccountCharacters(acc),
    });
  });

  router.post('/auth/logout', (req, res) => {
    const { token } = extractBearerToken(req);
    const acc = verifyAuthToken(token);
    if (acc) {
      let touched = false;
      for (const cid of acc.characterIds) {
        const live = deps.players.get(cid);
        if (live) {
          live.char.posX = Number(live.x.toFixed(2));
          live.char.posZ = Number(live.z.toFixed(2));
          if (typeof live.floor === 'number') {
            live.char.floor = live.floor as CharacterData['floor'];
          }
          if (deps.getZoneAt) {
            live.char.zone = deps.getZoneAt(live.x, live.z, live.floor);
          }
          live.char.saveSeq = (live.char.saveSeq || 0) + 1;
          deps.savedSessions.set(cid, JSON.parse(JSON.stringify(live.char)) as CharacterData);
          touched = true;
        }
      }
      if (touched) {
        deps.flushWorldPersist();
        flushPortalStateSync(true);
      }
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  router.post('/auth/google-link', async (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`glink:${ip}`, 25, 60_000)) {
      res.status(429).json({ error: 'Rate limit exceeded. Please retry shortly.' });
      return;
    }
    const idToken = String(req.body?.idToken || '').trim();
    if (!idToken) {
      res.status(400).json({ error: 'Missing Firebase ID token.' });
      return;
    }

    try {
      const claims = await verifyFirebaseIdToken(idToken);
      const lockKeys = [`uid:${claims.uid}`];
      if (claims.emailVerified && claims.email) {
        lockKeys.push(`email:${claims.email}`);
      }

      const result = await withIdentityLock(lockKeys, async () => {
        // Safely consolidate any duplicate records that share the exact verified identity
        consolidateDuplicateVerifiedAccounts(
          (cid) => resolveCharacter(cid),
          (cid, ch) => {
            deps.savedSessions.set(cid, ch);
            const live = deps.players.get(cid);
            if (live) {
              live.char = JSON.parse(JSON.stringify(ch)) as CharacterData;
            }
          }
        );

        let acc =
          findAccountByGoogleUid(claims.uid) ||
          (claims.emailVerified === true ? findAccountByEmail(claims.email) : undefined);
        let recoveryCode: string | undefined;

        const isNewFirebaseAccount = !acc;
        if (!acc) {
          const cfg = getWorldConfig();
          if (!cfg.registrationsOpen && claims.email !== OWNER_ADMIN_EMAIL) {
            return { status: 403 as const, body: { error: 'Registrations are currently closed.' } };
          }
          const created = createAccount({
            email: claims.email,
            username: claims.name,
            password: null,
            googleUid: claims.uid,
            emailVerified: claims.emailVerified,
            role: claims.emailVerified && claims.email === OWNER_ADMIN_EMAIL ? 'admin' : 'player',
            ip,
          });
          acc = created.account;
          recoveryCode = created.recoveryCode;
          const ok = flushPortalStateSync(true);
          if (!ok) {
            recordPersistenceEvent('registrationFailures', `Failed to flush Google account ${claims.uid}`);
            recordPersistenceEvent('saveAckFailures', `portal-state flush failed on /auth/google-link create`);
            return {
              status: 500 as const,
              body: { error: 'Unable to save new Google account right now. Please retry.' },
            };
          }
          const methodLabel =
            claims.signInProvider === 'google.com'
              ? 'google'
              : claims.signInProvider === 'password'
              ? 'firebase_email'
              : claims.signInProvider === 'anonymous'
              ? 'anonymous'
              : 'firebase';
          recordAdminPlayerNotification({
            event: 'new_account_alert',
            identifier: acc.email,
            loginMethod: methodLabel,
            isNewAccount: true,
            isAdmin: acc.role === 'admin' || acc.email.toLowerCase() === OWNER_ADMIN_EMAIL,
            detail: `New ${methodLabel} account created (user="${acc.username}", verified=${acc.emailVerified})`,
            dedupeKey: acc.id,
            cooldownMs: 10_000,
          });
        } else {
          if (acc.googleUid && acc.googleUid !== claims.uid && !acc.legacyGoogleUids?.includes(claims.uid)) {
            recordPersistenceEvent('googleUidMismatches', `Blocked mismatched Google UID attempt on account ${acc.id}`);
            appendAuditLog(
              'google_uid_mismatch',
              claims.email,
              `Blocked mismatched Google UID on existing account ${acc.id} from ${ip}`,
              'security'
            );
            return {
              status: 409 as const,
              body: {
                error: 'This email is already linked to a different Google identity. Please sign in with the original account.',
              },
            };
          }
          if (!acc.googleUid) {
            acc.googleUid = claims.uid;
          }
          if (claims.emailVerified) acc.emailVerified = true;
          if (claims.emailVerified && claims.email === OWNER_ADMIN_EMAIL) {
            acc.role = 'admin';
          }
          acc.lastLoginAt = Date.now();
          acc.lastLoginIp = ip;
          const ok = flushPortalStateSync(true);
          if (!ok) {
            recordPersistenceEvent('saveAckFailures', `portal-state flush failed on /auth/google-link login`);
            return {
              status: 500 as const,
              body: { error: 'Unable to persist session update right now. Please retry.' },
            };
          }
        }

        const ban = isAccountBanned(acc);
        if (ban.banned) {
          return { status: 403 as const, body: { error: ban.reason || 'This account is suspended.' } };
        }

        const rawCloudList = Array.isArray(req.body?.cloudCharacters)
          ? (req.body.cloudCharacters as Partial<CharacterData>[])
          : [];
        const singleCloud = req.body?.cloudCharacter as Partial<CharacterData> | undefined;
        const candidates: Partial<CharacterData>[] = [...rawCloudList];
        if (singleCloud && typeof singleCloud.name === 'string') {
          const sid = typeof singleCloud.id === 'string' && singleCloud.id ? singleCloud.id : claims.uid;
          if (!candidates.some((c) => (c.id || claims.uid) === sid)) {
            candidates.push(singleCloud);
          }
        }

        const legacyId = claims.uid;
        // Only link email-keyed characters when Firebase reports email_verified === true
        const emailDocId = claims.emailVerified === true ? sanitizeEmailDocId(claims.email) : '';
        let worldReconciled = false;
        if (deps.savedSessions.has(legacyId) && !acc.characterIds.includes(legacyId)) {
          attachCharacterToAccount(acc.id, legacyId);
          worldReconciled = true;
        }
        if (emailDocId && deps.savedSessions.has(emailDocId) && !acc.characterIds.includes(emailDocId)) {
          attachCharacterToAccount(acc.id, emailDocId);
          worldReconciled = true;
        }

        for (const cloudChar of candidates) {
          if (!cloudChar || typeof cloudChar.name !== 'string') continue;
          const rawCid = typeof cloudChar.id === 'string' && cloudChar.id.trim() ? cloudChar.id.trim() : legacyId;
          const isAllowedSlot =
            rawCid === legacyId ||
            (Boolean(emailDocId) && rawCid === emailDocId) ||
            /^ch_[a-zA-Z0-9_-]{1,125}$/.test(rawCid);
          if (!isAllowedSlot) continue;

          const existingLocal = deps.savedSessions.get(rawCid);
          const existingMeta = getOrInitCharacterMeta(rawCid);
          const metaOwnerCanonical = existingMeta.accountId
            ? resolveCanonicalAccountId(existingMeta.accountId)
            : null;
          if (metaOwnerCanonical && metaOwnerCanonical !== acc.id) {
            recordPersistenceEvent('crossAccountClaimsBlocked', `Blocked google-link claim of ${rawCid} by ${acc.id}`);
            continue;
          }
          if (existingLocal && !acc.characterIds.includes(rawCid)) {
            const localOwner = (existingLocal.ownerUid || '').trim();
            const resolvedLocalOwner = localOwner ? resolveCanonicalAccountId(localOwner) : '';
            const ownerMatches =
              !localOwner ||
              resolvedLocalOwner === acc.id ||
              localOwner === claims.uid ||
              Boolean(acc.legacyGoogleUids?.includes(localOwner)) ||
              Boolean(claims.emailVerified && localOwner.toLowerCase() === claims.email.toLowerCase()) ||
              Boolean(emailDocId && localOwner === emailDocId);
            if (!ownerMatches) {
              recordPersistenceEvent('crossAccountClaimsBlocked', `Blocked unlinked owner mismatch ${rawCid} by ${acc.id}`);
              continue;
            }
          }

          if (isCandidateNewerThanLocal(cloudChar, existingLocal)) {
            const sanitized = deps.sanitizeCharacterInput(rawCid, {
              ...cloudChar,
              ownerUid: acc.id,
            });
            const mergedChar = existingLocal
              ? mergeCharacterRecordsPreservingProgress(existingLocal, sanitized, acc.id)
              : sanitized;
            deps.savedSessions.set(rawCid, mergedChar);
            const live = deps.players.get(rawCid);
            if (live && isCandidateNewerThanLocal(mergedChar, live.char)) {
              live.char = JSON.parse(JSON.stringify(mergedChar)) as CharacterData;
            }
            worldReconciled = true;
          }
          if (!acc.characterIds.includes(rawCid)) {
            attachCharacterToAccount(acc.id, rawCid);
            worldReconciled = true;
          }
        }

        if (worldReconciled) {
          deps.flushWorldPersist();
          flushPortalStateSync(true);
        }

        const token = issueAuthToken(acc);
        setSessionCookie(req, res, token);
        const loginMethod =
          claims.signInProvider === 'google.com'
            ? 'google'
            : claims.signInProvider === 'password'
            ? 'firebase_email'
            : claims.signInProvider === 'anonymous'
            ? 'anonymous'
            : 'firebase';
        const isAdminAcc = acc.role === 'admin' || acc.email.toLowerCase() === OWNER_ADMIN_EMAIL;
        appendAuditLog('login_google', maskAccountIdentifier(acc.email), `Session verified (method=${loginMethod})`, 'info');
        if (!isNewFirebaseAccount) {
          recordAdminPlayerNotification({
            event: 'player_login_alert',
            identifier: acc.email,
            loginMethod,
            isNewAccount: false,
            isAdmin: isAdminAcc,
            detail: `Player signed in via ${loginMethod} (user="${acc.username}")`,
            dedupeKey: acc.id,
            cooldownMs: 30_000,
          });
        }
        return {
          status: 200 as const,
          body: {
            token,
            account: toPublicAccount(acc),
            characters: buildAccountCharacters(acc),
            recoveryCode,
          },
        };
      });

      res.status(result.status).json(result.body);
    } catch (err) {
      recordPersistenceEvent('registrationFailures', `Google link error: ${err instanceof Error ? err.message : 'unknown'}`);
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Unable to verify Google identity.',
      });
    }
  });

  router.post('/auth/consolidate-google', async (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`gmerge:${ip}`, 10, 60_000)) {
      res.status(429).json({ error: 'Rate limit exceeded. Please retry shortly.' });
      return;
    }
    const canonicalIdToken = String(req.body?.canonicalIdToken || '').trim();
    const sourceIdToken = String(req.body?.sourceIdToken || '').trim();
    const sourceEmail = String(req.body?.sourceEmail || '').trim().toLowerCase();
    const sourcePassword = String(req.body?.sourcePassword || '');
    const sourceRecoveryCode = String(req.body?.sourceRecoveryCode || '').trim();

    if (!canonicalIdToken) {
      res.status(400).json({ error: 'canonicalIdToken is required.' });
      return;
    }
    if (!sourceIdToken && !(sourceEmail && (sourcePassword || sourceRecoveryCode))) {
      res.status(401).json({
        error: 'Cryptographic ownership verification of the source account is required (sourceIdToken, or sourceEmail with password or recovery key).',
      });
      return;
    }

    try {
      const canonicalClaims = await verifyFirebaseIdToken(canonicalIdToken);
      const sourceClaims = sourceIdToken ? await verifyFirebaseIdToken(sourceIdToken) : null;

      const lockKeys = [`uid:${canonicalClaims.uid}`];
      if (canonicalClaims.emailVerified && canonicalClaims.email) {
        lockKeys.push(`email:${canonicalClaims.email}`);
      }
      if (sourceClaims) {
        lockKeys.push(`uid:${sourceClaims.uid}`);
        if (sourceClaims.emailVerified && sourceClaims.email) {
          lockKeys.push(`email:${sourceClaims.email}`);
        }
      } else if (sourceEmail) {
        lockKeys.push(`email:${sourceEmail}`);
      }

      const result = await withIdentityLock(lockKeys, async () => {
        const canonicalAcc =
          findAccountByGoogleUid(canonicalClaims.uid) ||
          (canonicalClaims.emailVerified ? findAccountByEmail(canonicalClaims.email) : undefined);

        if (!canonicalAcc) {
          return {
            status: 404 as const,
            body: { error: 'Canonical Google account record was not found. Sign in with the canonical Google account first.' },
          };
        }

        let sourceAcc: ServerAccountRecord | undefined;
        if (sourceClaims) {
          sourceAcc =
            findAccountByGoogleUid(sourceClaims.uid) ||
            (sourceClaims.emailVerified ? findAccountByEmail(sourceClaims.email) : undefined);
        } else {
          const lock = checkAccountLoginLock(sourceEmail);
          if (lock.locked) {
            return {
              status: 429 as const,
              body: { error: `Source account verification temporarily locked. Retry in ${lock.retryAfterSec}s.` },
            };
          }
          sourceAcc = findAccountByEmail(sourceEmail);
          const secretOk =
            Boolean(sourceAcc) &&
            ((Boolean(sourcePassword) && verifySecret(sourcePassword, sourceAcc?.passwordHash)) ||
              (Boolean(sourceRecoveryCode) && verifySecret(sourceRecoveryCode, sourceAcc?.recoveryCodeHash)));
          if (!secretOk) {
            recordFailedLogin(sourceEmail);
            return { status: 401 as const, body: { error: 'Invalid credentials for source account.' } };
          }
          clearFailedLogins(sourceEmail);
        }

        if (!sourceAcc) {
          return { status: 404 as const, body: { error: 'Source account to consolidate was not found.' } };
        }

        if (sourceAcc.id === canonicalAcc.id) {
          const token = issueAuthToken(canonicalAcc);
          setSessionCookie(req, res, token);
          return {
            status: 200 as const,
            body: {
              ok: true,
              alreadyConsolidated: true,
              token,
              account: toPublicAccount(canonicalAcc),
              characters: buildAccountCharacters(canonicalAcc),
              transferredCharacterIds: [],
            },
          };
        }

        const mergeRes = consolidateAccountIntoCanonical({
          sourceAccountId: sourceAcc.id,
          canonicalAccountId: canonicalAcc.id,
          reason: `User-verified consolidation from ${sourceAcc.id} into canonical Google account ${canonicalAcc.id}`,
          actor: canonicalAcc.email,
          verifiedIdentityMatch: true,
          resolveCharacter: (cid) => resolveCharacter(cid),
          writeMergedCharacter: (cid, ch) => {
            deps.savedSessions.set(cid, ch);
            const live = deps.players.get(cid);
            if (live) {
              live.char = JSON.parse(JSON.stringify(ch)) as CharacterData;
            }
          },
        });

        if (!mergeRes.ok) {
          return {
            status: 500 as const,
            body: { ok: false, error: mergeRes.error || 'Consolidation failed safely without data loss.' },
          };
        }

        deps.flushWorldPersist();
        flushPortalStateSync(true);

        const token = issueAuthToken(canonicalAcc);
        setSessionCookie(req, res, token);
        return {
          status: 200 as const,
          body: {
            ok: true,
            alreadyConsolidated: Boolean(mergeRes.alreadyConsolidated),
            operationId: mergeRes.operationId,
            transferredCharacterIds: mergeRes.transferredCharacterIds,
            token,
            account: toPublicAccount(canonicalAcc),
            characters: buildAccountCharacters(canonicalAcc),
          },
        };
      });

      res.status(result.status).json(result.body);
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Unable to verify Google identity tokens.',
      });
    }
  });

  router.post('/auth/request-verification', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    if (acc.emailVerified) {
      res.json({ alreadyVerified: true, account: toPublicAccount(acc) });
      return;
    }
    const code = String(crypto.randomInt(100000, 999999));
    acc.verifyCodeHash = hashSecret(code);
    acc.verifyCodeExpiresAt = Date.now() + 15 * 60_000;
    schedulePortalPersist();
    appendAuditLog('email_verify_request', acc.email, 'Requested email verification code', 'info');
    res.json({
      sent: true,
      expiresInMinutes: 15,
      // Preview helper when SMTP server is not configured in environment
      previewCode: process.env.SMTP_HOST ? undefined : code,
    });
  });

  router.post('/auth/verify-email', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const code = String(req.body?.code || '').trim();
    if (!code || !acc.verifyCodeHash || !acc.verifyCodeExpiresAt || acc.verifyCodeExpiresAt < Date.now()) {
      res.status(400).json({ error: 'Verification code is invalid or expired. Request a new code.' });
      return;
    }
    if (!verifySecret(code, acc.verifyCodeHash)) {
      res.status(400).json({ error: 'Incorrect verification code.' });
      return;
    }
    acc.emailVerified = true;
    acc.verifyCodeHash = null;
    acc.verifyCodeExpiresAt = null;
    flushPortalStateSync(true);
    appendAuditLog('email_verified', acc.email, 'Verified email address', 'info');
    res.json({ account: toPublicAccount(acc) });
  });

  router.post('/auth/request-reset-code', (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`resetreq:${ip}`, 10, 60_000)) {
      res.status(429).json({ error: 'Too many reset code requests. Please wait a minute.' });
      return;
    }
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const acc = findAccountByEmail(email);
    if (!acc) {
      res.json({
        sent: true,
        expiresInMinutes: 15,
      });
      return;
    }
    if (!acc.emailVerified) {
      res.status(400).json({
        error: 'Email address is not verified on this account. Use your Account Recovery Key instead.',
      });
      return;
    }
    const code = String(crypto.randomInt(100000, 999999));
    acc.resetCodeHash = hashSecret(code);
    acc.resetCodeExpiresAt = Date.now() + 15 * 60_000;
    schedulePortalPersist();
    appendAuditLog('password_reset_code_requested', acc.email, `Issued verified-email reset code from ${ip}`, 'security');
    res.json({
      sent: true,
      expiresInMinutes: 15,
      previewCode: process.env.SMTP_HOST ? undefined : code,
    });
  });

  router.post('/auth/confirm-reset', (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`reset:${ip}`, 10, 60_000)) {
      res.status(429).json({ error: 'Too many password reset attempts. Please wait a minute.' });
      return;
    }
    const email = String(req.body?.email || '').trim().toLowerCase();
    const recoveryCode = String(req.body?.recoveryCode || '').trim().toUpperCase();
    const emailCode = String(req.body?.emailCode || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    if (!isValidEmail(email) || (!recoveryCode && !emailCode) || newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({
        error: 'Valid email, verification/recovery code, and new password (8+ characters) are required.',
      });
      return;
    }
    const acc = findAccountByEmail(email);
    const validRecovery =
      Boolean(acc && recoveryCode && acc.recoveryCodeHash && verifySecret(recoveryCode, acc.recoveryCodeHash));
    const validEmailCode = Boolean(
      acc &&
        emailCode &&
        acc.emailVerified &&
        acc.resetCodeHash &&
        acc.resetCodeExpiresAt &&
        acc.resetCodeExpiresAt >= Date.now() &&
        verifySecret(emailCode, acc.resetCodeHash)
    );
    if (!acc || (!validRecovery && !validEmailCode)) {
      appendAuditLog('password_reset_failed', email, `Invalid reset credentials from ${ip}`, 'security');
      res.status(401).json({ error: 'Invalid or expired password reset credentials.' });
      return;
    }
    acc.passwordHash = hashSecret(newPassword);
    acc.resetCodeHash = null;
    acc.resetCodeExpiresAt = null;
    acc.security.lastPasswordChangeAt = Date.now();
    clearFailedLogins(email);
    // Rotate recovery key after reset
    const nextRecoveryCode = `ER-${crypto.randomBytes(3).toString('hex').toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    acc.recoveryCodeHash = hashSecret(nextRecoveryCode);
    flushPortalStateSync(true);
    appendAuditLog(
      'password_reset_success',
      acc.email,
      `Password reset completed via ${validEmailCode ? 'verified email code' : 'recovery key'} from ${ip}`,
      'security'
    );
    res.json({
      ok: true,
      newRecoveryCode: nextRecoveryCode,
    });
  });

  router.post('/auth/change-password', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be 8–128 characters.' });
      return;
    }
    if (acc.passwordHash && !verifySecret(currentPassword, acc.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    acc.passwordHash = hashSecret(newPassword);
    acc.security.lastPasswordChangeAt = Date.now();
    flushPortalStateSync(true);
    res.json({ ok: true, account: toPublicAccount(acc) });
  });

  router.patch('/auth/security', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    if (typeof req.body?.loginAlerts === 'boolean') {
      acc.security.loginAlerts = req.body.loginAlerts;
    }
    let rotatedRecoveryCode: string | undefined;
    if (req.body?.rotateRecoveryKey === true) {
      if (acc.passwordHash) {
        const cur = String(req.body?.currentPassword || '');
        if (!verifySecret(cur, acc.passwordHash)) {
          res.status(401).json({ error: 'Confirm your password to rotate the recovery key.' });
          return;
        }
      }
      rotatedRecoveryCode = `ER-${crypto.randomBytes(3).toString('hex').toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      acc.recoveryCodeHash = hashSecret(rotatedRecoveryCode);
      acc.security.recoveryHintSet = true;
    }
    flushPortalStateSync(true);
    res.json({
      account: toPublicAccount(acc),
      recoveryCode: rotatedRecoveryCode,
    });
  });

  router.get('/account/me', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const charIds = new Set(acc.characterIds);
    const pendingInvites: { guildId: string; guildName: string; guildTag: string; charId: string; charName: string; invitedBy: string }[] = [];
    for (const g of listPortalGuilds()) {
      for (const inv of g.invites) {
        if (charIds.has(inv.charId)) {
          pendingInvites.push({
            guildId: g.id,
            guildName: g.name,
            guildTag: g.tag,
            charId: inv.charId,
            charName: inv.charName,
            invitedBy: inv.invitedBy,
          });
        }
      }
    }
    res.json({
      account: toPublicAccount(acc),
      characters: buildAccountCharacters(acc),
      pendingInvites,
    });
  });

  router.post('/account/characters', requireAuth, (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`cchar:${ip}`, 20, 60_000)) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
      return;
    }
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const cfg = getWorldConfig();
    if (acc.characterIds.length >= cfg.maxCharactersPerAccount) {
      res.status(400).json({
        error: `Character slot limit reached (${cfg.maxCharactersPerAccount} max per account).`,
      });
      return;
    }
    const name = cleanCharacterName(req.body?.name);
    const vocation = req.body?.vocation;
    if (name.length < 2) {
      res.status(400).json({ error: 'Character name must be at least 2 valid characters (letters, numbers, spaces, - or _).' });
      return;
    }
    if (!isValidVocationId(vocation)) {
      res.status(400).json({ error: 'Invalid vocation selected.' });
      return;
    }
    // Idempotent creation: if THIS account already owns the exact same name & vocation, return existing character
    const existingOwnMatch = acc.characterIds
      .map((cid) => resolveCharacter(cid))
      .find((c) => c && c.name.trim().toLowerCase() === name.toLowerCase() && c.vocation === vocation);
    if (existingOwnMatch) {
      res.status(200).json({
        character: existingOwnMatch,
        characters: buildAccountCharacters(acc),
        idempotent: true,
      });
      return;
    }
    if (isCharacterNameTaken(name)) {
      res.status(409).json({ error: `A character named "${name}" already exists in Eldoria.` });
      return;
    }

    const charId = `ch_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    const starter = createStarterCharacter(acc.id, name, vocation);
    starter.id = charId;
    starter.ownerUid = acc.id;
    starter.appearance = sanitizeAppearance(req.body?.appearance as Partial<CharacterAppearance> | undefined, vocation);
    deps.savedSessions.set(charId, starter);
    attachCharacterToAccount(acc.id, charId);
    const worldOk = deps.flushWorldPersist() !== false;
    const portalOk = flushPortalStateSync(true);
    if (!worldOk || !portalOk) {
      recordPersistenceEvent('characterCreationFailures', `Flush failed creating ${charId} for ${acc.id}`);
      recordPersistenceEvent('saveAckFailures', `Character create flush failed (${charId})`);
      res.status(500).json({ error: 'Failed to save new character to persistent storage. Please try again.' });
      return;
    }
    recordAdminPlayerNotification({
      event: 'new_character_alert',
      identifier: acc.email,
      loginMethod: acc.googleUid ? 'firebase' : 'email_password',
      isNewAccount: false,
      isAdmin: acc.role === 'admin' || acc.email.toLowerCase() === OWNER_ADMIN_EMAIL,
      detail: `Created hero "${name}" (${vocation})`,
      dedupeKey: charId,
      cooldownMs: 10_000,
    });

    res.status(201).json({
      character: starter,
      characters: buildAccountCharacters(acc),
    });
  });

  router.post('/account/characters/:id/save', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const charId = String(req.params.id || '');
    if (!acc.characterIds.includes(charId)) {
      res.status(404).json({ error: 'Character not found on this account.' });
      return;
    }
    const live = deps.players.get(charId);
    if (live) {
      live.char.posX = Number(live.x.toFixed(2));
      live.char.posZ = Number(live.z.toFixed(2));
      if (typeof live.floor === 'number') {
        live.char.floor = live.floor as CharacterData['floor'];
      }
      if (deps.getZoneAt) {
        live.char.zone = deps.getZoneAt(live.x, live.z, live.floor);
      }
      live.char.saveSeq = (live.char.saveSeq || 0) + 1;
      deps.savedSessions.set(charId, JSON.parse(JSON.stringify(live.char)) as CharacterData);
    } else {
      const saved = deps.savedSessions.get(charId);
      if (saved) {
        saved.saveSeq = (saved.saveSeq || 0) + 1;
        deps.savedSessions.set(charId, saved);
      }
    }
    const worldOk = deps.flushWorldPersist() !== false;
    const portalOk = flushPortalStateSync(true);
    if (!worldOk || !portalOk) {
      recordPersistenceEvent('saveAckFailures', `Save route flush failed for ${charId}`);
      res.status(500).json({ ok: false, error: 'Failed to persist character save.' });
      return;
    }
    res.json({
      ok: true,
      savedAt: Date.now(),
      character: resolveCharacter(charId),
    });
  });

  router.post('/account/characters/sync-cloud', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const rawCloudList = Array.isArray(req.body?.cloudCharacters)
      ? (req.body.cloudCharacters as Partial<CharacterData>[])
      : [];
    const emailDocId = acc.emailVerified === true ? sanitizeEmailDocId(acc.email) : '';
    let changed = false;

    for (const cloudChar of rawCloudList) {
      if (!cloudChar || typeof cloudChar.name !== 'string') continue;
      const rawCid = typeof cloudChar.id === 'string' ? cloudChar.id.trim() : '';
      if (!rawCid) continue;
      const isAllowed =
        acc.characterIds.includes(rawCid) ||
        (Boolean(acc.googleUid) && rawCid === acc.googleUid) ||
        (Boolean(emailDocId) && rawCid === emailDocId) ||
        /^ch_[a-zA-Z0-9_-]{1,125}$/.test(rawCid);
      if (!isAllowed) continue;

      const existingMeta = getOrInitCharacterMeta(rawCid);
      const metaOwnerCanonical = existingMeta.accountId
        ? resolveCanonicalAccountId(existingMeta.accountId)
        : null;
      if (metaOwnerCanonical && metaOwnerCanonical !== acc.id) {
        recordPersistenceEvent('crossAccountClaimsBlocked', `Blocked sync-cloud claim of ${rawCid} by ${acc.id}`);
        continue;
      }

      const existingLocal = deps.savedSessions.get(rawCid);
      if (existingLocal && !acc.characterIds.includes(rawCid)) {
        const localOwner = (existingLocal.ownerUid || '').trim();
        const resolvedLocalOwner = localOwner ? resolveCanonicalAccountId(localOwner) : '';
        const ownerMatches =
          !localOwner ||
          resolvedLocalOwner === acc.id ||
          Boolean(acc.googleUid && localOwner === acc.googleUid) ||
          Boolean(acc.legacyGoogleUids?.includes(localOwner)) ||
          Boolean(acc.emailVerified && localOwner.toLowerCase() === acc.email.toLowerCase()) ||
          Boolean(emailDocId && localOwner === emailDocId);
        if (!ownerMatches) {
          recordPersistenceEvent('crossAccountClaimsBlocked', `Blocked sync-cloud owner mismatch ${rawCid} by ${acc.id}`);
          continue;
        }
      }

      const cloudAhead = isCandidateNewerThanLocal(cloudChar, existingLocal);
      if (!cloudAhead && existingLocal) {
        const inSeq = Number(cloudChar.saveSeq || 0);
        const exSeq = Number(existingLocal.saveSeq || 0);
        if (inSeq < exSeq) {
          recordPersistenceEvent('staleSaveSeqRejections', `Ignored stale sync-cloud ${rawCid} (${inSeq} < ${exSeq})`);
        }
      }

      if (cloudAhead && !deps.players.has(rawCid)) {
        const sanitized = deps.sanitizeCharacterInput(rawCid, {
          ...cloudChar,
          ownerUid: acc.id,
        });
        const mergedChar = existingLocal
          ? mergeCharacterRecordsPreservingProgress(existingLocal, sanitized, acc.id)
          : sanitized;
        deps.savedSessions.set(rawCid, mergedChar);
        changed = true;
      }
      if (!acc.characterIds.includes(rawCid)) {
        attachCharacterToAccount(acc.id, rawCid);
        recordPersistenceEvent('missingOwnershipLinksRepaired', `Linked ${rawCid} onto account ${acc.id} via sync-cloud`);
        changed = true;
      }
    }

    if (changed) {
      deps.flushWorldPersist();
      flushPortalStateSync(true);
    }

    res.json({
      ok: true,
      characters: buildAccountCharacters(acc),
    });
  });

  router.delete('/account/characters/:id', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const charId = String(req.params.id || '');
    if (!acc.characterIds.includes(charId)) {
      recordPersistenceEvent('unauthorizedDeleteAttempts', `Account ${acc.id} tried to delete non-owned ${charId}`);
      appendAuditLog('unauthorized_delete_attempt', acc.email, `Blocked delete of non-owned character ${charId}`, 'security');
      res.status(404).json({ error: 'Character not found on this account.' });
      return;
    }
    const existing = resolveCharacter(charId);
    if (!existing) {
      res.status(404).json({ error: 'Character record not found.' });
      return;
    }
    // Pre-delete verified snapshot + durable soft-delete tombstone (no permanent data destruction)
    const preBackup = createAutomatedBackupSnapshot('pre_char_softdel', 'frequent');
    deps.onKickPlayer(charId, 'Character archived from active account roster.');
    const tomb = softDeleteCharacterRecord({
      charId,
      accountId: acc.id,
      deletedBy: acc.email,
      reason: String(req.body?.reason || 'Owner requested removal').slice(0, 200),
      snapshot: existing,
    });
    const portalOk = flushPortalStateSync(true);
    if (!portalOk) {
      restoreDeletedCharacterRecord(charId);
      recordPersistenceEvent('saveAckFailures', `Failed to persist tombstone for ${charId}`);
      res.status(500).json({ error: 'Could not persist recovery tombstone; character was NOT removed.' });
      return;
    }
    deps.savedSessions.delete(charId);
    deps.flushWorldPersist();
    appendAuditLog(
      'character_soft_delete',
      acc.email,
      `Soft-deleted character "${existing.name}" (id=${charId}, op=${tomb.operationId}, backup=${preBackup.verified})`,
      'warn'
    );
    res.json({
      ok: true,
      softDeleted: true,
      recoverable: true,
      operationId: tomb.operationId,
      characters: buildAccountCharacters(acc),
    });
  });

  // ==================== CHARACTERS & HIGHSCORES ====================
  router.get('/characters', (req, res) => {
    const search = String(req.query.search || '').trim().toLowerCase();
    const onlineIds = new Set(deps.players.keys());
    let list = getPublicCharactersMerged().map(({ char, online }) => buildPublicCharacterProfile(char, online));
    if (search) {
      list = list.filter((p) => p.name.toLowerCase().includes(search));
    }
    list.sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1;
      return b.level - a.level || b.xp - a.xp;
    });
    res.json({
      onlineCount: onlineIds.size,
      totalCount: list.length,
      characters: list.slice(0, 100),
    });
  });

  router.get('/characters/:nameOrId', (req, res) => {
    const raw = decodeURIComponent(String(req.params.nameOrId || '')).trim();
    if (!raw) {
      res.status(400).json({ error: 'Character name or ID required.' });
      return;
    }
    const lower = raw.toLowerCase();
    const all = getPublicCharactersMerged();
    const match =
      all.find((e) => e.char.id === raw) ||
      all.find((e) => e.char.name.trim().toLowerCase() === lower);
    if (!match) {
      res.status(404).json({ error: `Character "${raw}" was not found.` });
      return;
    }
    const profile: PublicCharacterProfile = buildPublicCharacterProfile(match.char, match.online);
    res.json({ profile });
  });

  router.get('/highscores', (req, res) => {
    const category = String(req.query.category || 'experience') as HighscoreCategory;
    const vocationFilter = String(req.query.vocation || 'all');
    const guildFilter = String(req.query.guild || 'all').trim().toLowerCase();
    const search = String(req.query.search || '').trim().toLowerCase();
    const sortDir = req.query.sortDir === 'asc' ? 'asc' : 'desc';
    const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
    const pageSize = Math.max(5, Math.min(50, Math.floor(Number(req.query.pageSize) || 20)));

    const worldName = getWorldConfig().worldName;
    const all = getPublicCharactersMerged();
    const guildNamesSet = new Set<string>();

    const scored: HighscoreEntry[] = [];
    for (const { char, online } of all) {
      const guildMatch = findGuildForCharacter(char.id);
      const guildName = guildMatch?.guild.name;
      if (guildName) guildNamesSet.add(guildName);
      if (vocationFilter !== 'all' && char.vocation !== vocationFilter) continue;
      if (guildFilter !== 'all') {
        const gLower = (guildName || '').toLowerCase();
        const tLower = (guildMatch?.guild.tag || char.guildTag || '').toLowerCase();
        if (guildFilter === 'none') {
          if (guildName) continue;
        } else if (gLower !== guildFilter && tLower !== guildFilter && guildMatch?.guild.id !== guildFilter) {
          continue;
        }
      }
      if (search && !char.name.toLowerCase().includes(search)) continue;

      const meta = getOrInitCharacterMeta(char.id);
      const ach = evaluateAchievements(char);
      let score = char.xp;
      let scoreLabel = `${char.xp.toLocaleString()} XP`;

      switch (category) {
        case 'level':
          score = char.level * 1_000_000_000 + char.xp;
          scoreLabel = `Lv. ${char.level}`;
          break;
        case 'magic':
          score = char.skills?.magic?.level ?? 1;
          scoreLabel = `ML ${score}`;
          break;
        case 'sword':
          score = char.skills?.sword?.level ?? 10;
          scoreLabel = `Sword ${score}`;
          break;
        case 'axe':
          score = char.skills?.axe?.level ?? 10;
          scoreLabel = `Axe ${score}`;
          break;
        case 'club':
          score = char.skills?.club?.level ?? 10;
          scoreLabel = `Club ${score}`;
          break;
        case 'distance':
          score = char.skills?.distance?.level ?? 10;
          scoreLabel = `Dist ${score}`;
          break;
        case 'shielding':
          score = char.skills?.shielding?.level ?? 10;
          scoreLabel = `Shield ${score}`;
          break;
        case 'fishing':
          score = char.skills?.fishing?.level ?? 10;
          scoreLabel = `Fishing ${score}`;
          break;
        case 'fist':
          score = meta.fist.level;
          scoreLabel = `Fist ${score}`;
          break;
        case 'achievements':
          score = ach.points;
          scoreLabel = `${ach.points} pts (${ach.unlocked.length})`;
          break;
        case 'experience':
        default:
          score = char.xp;
          scoreLabel = `${char.xp.toLocaleString()} XP`;
          break;
      }

      scored.push({
        rank: 0,
        characterId: char.id,
        name: char.name,
        vocation: char.vocation,
        level: char.level,
        xp: char.xp,
        score,
        scoreLabel,
        guildName,
        guildTag: guildMatch?.guild.tag || char.guildTag,
        online,
        world: worldName,
      });
    }

    scored.sort((a, b) => {
      const cmp = sortDir === 'asc' ? a.score - b.score : b.score - a.score;
      if (cmp !== 0) return cmp;
      return b.xp - a.xp || a.name.localeCompare(b.name);
    });

    const total = scored.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const startIdx = (safePage - 1) * pageSize;
    const paged = scored.slice(startIdx, startIdx + pageSize).map((row, idx) => ({
      ...row,
      rank: sortDir === 'asc' ? total - (startIdx + idx) : startIdx + idx + 1,
    }));

    res.json({
      category,
      world: worldName,
      page: safePage,
      pageSize,
      total,
      totalPages,
      availableGuilds: Array.from(guildNamesSet).sort((a, b) => a.localeCompare(b)),
      entries: paged,
    });
  });

  // ==================== GUILDS ====================
  router.get('/guilds', (_req, res) => {
    const onlineIds = new Set(deps.players.keys());
    res.json({ guilds: listPortalGuilds(onlineIds, resolveCharacter) });
  });

  router.get('/guilds/:id', (req, res) => {
    const onlineIds = new Set(deps.players.keys());
    const guild = getPortalGuildById(String(req.params.id || ''), onlineIds, resolveCharacter);
    if (!guild) {
      res.status(404).json({ error: 'Guild not found.' });
      return;
    }
    res.json({ guild });
  });

  router.post('/guilds', requireAuth, (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`gcreate:${ip}`, 10, 60_000)) {
      res.status(429).json({ error: 'Too many guild actions. Wait a moment.' });
      return;
    }
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const charId = String(req.body?.charId || '');
    if (!acc.characterIds.includes(charId)) {
      res.status(403).json({ error: 'Select a character belonging to your account.' });
      return;
    }
    const char = resolveCharacter(charId);
    if (!char) {
      res.status(404).json({ error: 'Character not found.' });
      return;
    }
    try {
      const guild = createPortalGuild({
        char,
        name: String(req.body?.name || ''),
        tag: String(req.body?.tag || ''),
        description: String(req.body?.description || ''),
        motto: String(req.body?.motto || ''),
      });
      deps.onGuildSynced(charId, guild.id, guild.tag);
      res.status(201).json({ guild });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create guild.' });
    }
  });

  router.patch('/guilds/:id', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const guildId = String(req.params.id || '');
    const guild = getPortalGuildById(guildId);
    if (!guild) {
      res.status(404).json({ error: 'Guild not found.' });
      return;
    }
    const canManage = guild.members.some(
      (m) => acc.characterIds.includes(m.charId) && (m.rank === 'leader' || m.rank === 'officer')
    );
    if (!canManage && acc.role !== 'admin') {
      res.status(403).json({ error: 'Only Guild Leaders or Officers can edit guild details.' });
      return;
    }
    const updated = updatePortalGuildDetails(guildId, {
      description: typeof req.body?.description === 'string' ? req.body.description : undefined,
      motto: typeof req.body?.motto === 'string' ? req.body.motto : undefined,
    });
    res.json({ guild: updated });
  });

  router.post('/guilds/:id/join', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const guildId = String(req.params.id || '');
    const charId = String(req.body?.charId || '');
    if (!acc.characterIds.includes(charId)) {
      res.status(403).json({ error: 'Select a character belonging to your account.' });
      return;
    }
    const char = resolveCharacter(charId);
    if (!char) {
      res.status(404).json({ error: 'Character not found.' });
      return;
    }
    try {
      const guild = addMemberToGuild(guildId, char, 'member');
      deps.onGuildSynced(charId, guild.id, guild.tag);
      res.json({ guild });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to join guild.' });
    }
  });

  router.post('/guilds/:id/leave', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const guildId = String(req.params.id || '');
    const charId = String(req.body?.charId || '');
    if (!acc.characterIds.includes(charId)) {
      res.status(403).json({ error: 'Select a character belonging to your account.' });
      return;
    }
    try {
      const result = removeMemberFromGuild(guildId, charId);
      deps.onGuildSynced(charId, '', '');
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to leave guild.' });
    }
  });

  router.post('/guilds/:id/invite', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const guildId = String(req.params.id || '');
    const guild = getPortalGuildById(guildId);
    if (!guild) {
      res.status(404).json({ error: 'Guild not found.' });
      return;
    }
    const inviter = guild.members.find(
      (m) => acc.characterIds.includes(m.charId) && (m.rank === 'leader' || m.rank === 'officer')
    );
    if (!inviter) {
      res.status(403).json({ error: 'Only Guild Leaders or Officers can send invitations.' });
      return;
    }
    const targetName = String(req.body?.charName || '').trim().toLowerCase();
    const targetEntry = getAllCharactersMerged().find((c) => c.char.name.toLowerCase() === targetName);
    if (!targetEntry) {
      res.status(404).json({ error: `Character "${req.body?.charName || ''}" not found.` });
      return;
    }
    try {
      const updated = inviteToPortalGuild(guildId, targetEntry.char, inviter.charName);
      res.json({ guild: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to invite player.' });
    }
  });

  router.post('/guilds/:id/respond-invite', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const guildId = String(req.params.id || '');
    const charId = String(req.body?.charId || '');
    const accept = Boolean(req.body?.accept);
    if (!acc.characterIds.includes(charId)) {
      res.status(403).json({ error: 'Unauthorized character.' });
      return;
    }
    const char = resolveCharacter(charId);
    if (!char) {
      res.status(404).json({ error: 'Character not found.' });
      return;
    }
    try {
      const guild = respondGuildInvite(guildId, char, accept);
      if (accept && guild) {
        deps.onGuildSynced(charId, guild.id, guild.tag);
      }
      res.json({ guild });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to respond to invitation.' });
    }
  });

  router.patch('/guilds/:id/members/:charId', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const guildId = String(req.params.id || '');
    const targetCharId = String(req.params.charId || '');
    const guild = getPortalGuildById(guildId);
    if (!guild) {
      res.status(404).json({ error: 'Guild not found.' });
      return;
    }
    const actor = guild.members.find((m) => acc.characterIds.includes(m.charId));
    if (!actor || actor.rank !== 'leader') {
      res.status(403).json({ error: 'Only the Guild Leader can change ranks or kick members.' });
      return;
    }
    const action = String(req.body?.action || '');
    try {
      if (action === 'kick') {
        if (targetCharId === actor.charId) {
          res.status(400).json({ error: 'Use Leave Guild instead of kicking yourself.' });
          return;
        }
        const out = removeMemberFromGuild(guildId, targetCharId);
        deps.onGuildSynced(targetCharId, '', '');
        res.json(out);
        return;
      }
      const rank = req.body?.rank as GuildRank;
      if (rank !== 'leader' && rank !== 'officer' && rank !== 'member') {
        res.status(400).json({ error: 'Invalid rank.' });
        return;
      }
      const updated = updateGuildMemberRank(guildId, targetCharId, rank);
      res.json({ guild: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update member.' });
    }
  });

  // ==================== ENCYCLOPEDIA SPAWNS ====================
  router.get('/encyclopedia/spawns', (_req, res) => {
    const map: Record<string, { spawnCount: number; coordinates: { x: number; z: number }[] }> = {};
    for (const sp of deps.spawnDefinitions) {
      if (!map[sp.templateId]) {
        map[sp.templateId] = { spawnCount: 0, coordinates: [] };
      }
      map[sp.templateId].spawnCount += 1;
      map[sp.templateId].coordinates.push({ x: sp.x, z: sp.z });
    }
    res.json({ spawns: map, totalSpawns: deps.spawnDefinitions.length });
  });

  // ==================== SUPPORT TICKETS ====================
  router.get('/support/tickets', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    res.json({ tickets: listSupportTickets(acc.id) });
  });

  router.post('/support/tickets', (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`ticket:${ip}`, 8, 60_000)) {
      res.status(429).json({ error: 'Too many support submissions. Please wait a minute.' });
      return;
    }
    const { token } = extractBearerToken(req);
    const acc = verifyAuthToken(token);
    const category = req.body?.category as SupportTicket['category'];
    const validCategories = ['Account', 'Gameplay', 'Bug Report', 'Payment / Billing', 'Player Report'];
    const subject = String(req.body?.subject || '').trim();
    const message = String(req.body?.message || '').trim();
    const contactEmail = acc?.email || String(req.body?.contactEmail || '').trim().toLowerCase();
    const authorName = acc?.username || String(req.body?.authorName || 'Guest Adventurer').trim();

    if (!validCategories.includes(category)) {
      res.status(400).json({ error: 'Select a valid support category.' });
      return;
    }
    if (!isValidEmail(contactEmail)) {
      res.status(400).json({ error: 'Please provide a valid contact email.' });
      return;
    }
    if (subject.length < 4 || message.length < 10) {
      res.status(400).json({ error: 'Subject (4+ chars) and message (10+ chars) are required.' });
      return;
    }
    const ticket = createSupportTicket({
      accountId: acc?.id || null,
      authorName,
      contactEmail,
      category,
      subject,
      message,
    });
    res.status(201).json({ ticket });
  });

  // ==================== ADMINISTRATOR CONSOLE ====================
  router.get('/admin/status', (req, res) => {
    const { token } = extractBearerToken(req);
    const acc = verifyAuthToken(token);
    res.json({
      adminConfigured: hasAnyAdminAccount(),
      passcodeConfigured: Boolean(process.env.ADMIN_PASSCODE),
      currentUserIsAdmin: acc?.role === 'admin',
    });
  });

  router.post('/admin/claim', requireAuth, (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`admclaim:${ip}`, 10, 60_000)) {
      res.status(429).json({ error: 'Too many attempts. Please wait a minute.' });
      return;
    }
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const passcodeEnv = process.env.ADMIN_PASSCODE || '';
    const suppliedPass = String(req.body?.passcode || '');

    if (acc.role === 'admin') {
      res.json({ ok: true, account: toPublicAccount(acc) });
      return;
    }

    if (passcodeEnv) {
      const a = Buffer.from(passcodeEnv);
      const b = Buffer.from(suppliedPass);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(403).json({ error: 'Invalid administrator passcode.' });
        return;
      }
    } else if (hasAnyAdminAccount()) {
      res.status(403).json({ error: 'An administrator is already configured. Ask an existing admin to grant access.' });
      return;
    }

    acc.role = 'admin';
    schedulePortalPersist();
    res.json({ ok: true, token: issueAuthToken(acc), account: toPublicAccount(acc) });
  });

  router.get('/admin/overview', requireAdmin, (_req, res) => {
    const allChars = getAllCharactersMerged();
    const allGuilds = listPortalGuilds(new Set(deps.players.keys()), resolveCharacter);
    res.json({
      uptimeSec: Math.floor((Date.now() - SERVER_BOOT_AT) / 1000),
      playersOnline: deps.players.size,
      activeMonsters: Array.from(deps.monsters.values()).filter((m) => m.state !== 'dead').length,
      totalMonsters: deps.monsters.size,
      worldLootBags: deps.lootBags.size,
      tradeHistoryCount: deps.tradeHistory.length,
      totalAccounts: getAllAccounts().length,
      totalCharacters: allChars.length,
      totalGuilds: allGuilds.length,
      openTickets: listSupportTickets().filter((t) => t.status === 'open').length,
      worldConfig: getWorldConfig(),
      recentTrades: deps.tradeHistory.slice(-15).reverse(),
      playerNotifications: getAdminPlayerNotificationSummary(),
    });
  });

  router.get('/admin/players', requireAdmin, (_req, res) => {
    const onlineIds = new Set(deps.players.keys());
    const now = Date.now();
    const accs = getAllAccounts().map((a) => ({
      ...toPublicAccount(a),
      firebaseUid: a.googleUid || null,
      characterCount: a.characterIds.length,
      characterIds: a.characterIds,
      premium: getPremiumStatusSnapshot(a.id, now),
    }));
    const chars = getAllCharactersMerged().map(({ char, online }) => {
      const meta = getOrInitCharacterMeta(char.id);
      return {
        id: char.id,
        ownerUid: char.ownerUid,
        accountId: meta.accountId,
        name: char.name,
        vocation: char.vocation,
        level: char.level,
        xp: char.xp,
        gold: char.gold,
        bankGold: char.bankGold,
        zone: char.zone,
        guildId: char.guildId,
        guildTag: char.guildTag,
        online,
        createdAt: meta.createdAt,
        lastLoginAt: meta.lastLoginAt,
        bannedUntil: meta.bannedUntil ?? null,
        banReason: meta.banReason ?? null,
      };
    });
    res.json({
      accounts: accs,
      characters: chars,
      guilds: listPortalGuilds(onlineIds, resolveCharacter),
    });
  });

  router.patch('/admin/accounts/:id/ban', requireAdmin, (req, res) => {
    const acc = getAccountById(String(req.params.id || ''));
    if (!acc) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const adminAcc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    if (acc.id === adminAcc.id) {
      res.status(400).json({ error: 'You cannot ban your own active administrator account.' });
      return;
    }
    const unban = Boolean(req.body?.unban);
    if (unban) {
      acc.bannedUntil = null;
      acc.banReason = null;
    } else {
      const hours = Math.max(1, Math.min(87600, Number(req.body?.durationHours) || 24));
      acc.bannedUntil = Date.now() + hours * 3_600_000;
      acc.banReason = String(req.body?.reason || 'Violation of Eternal Realms rules.').trim().slice(0, 200);
      for (const cid of acc.characterIds) {
        deps.onKickPlayer(cid, `Account suspended: ${acc.banReason}`);
      }
    }
    schedulePortalPersist();
    appendAuditLog(
      unban ? 'admin_account_unban' : 'admin_account_ban',
      adminAcc.email,
      `${unban ? 'Unbanned' : 'Banned'} account ${acc.email}`,
      'security'
    );
    res.json({ account: toPublicAccount(acc) });
  });

  router.patch('/admin/accounts/:id/role', requireAdmin, (req, res) => {
    const acc = getAccountById(String(req.params.id || ''));
    if (!acc) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const adminAcc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const role = req.body?.role;
    if (role !== 'player' && role !== 'admin') {
      res.status(400).json({ error: 'Role must be player or admin.' });
      return;
    }
    if (acc.id === adminAcc.id && role !== 'admin') {
      res.status(400).json({ error: 'Cannot demote your own admin session.' });
      return;
    }
    acc.role = role;
    schedulePortalPersist();
    appendAuditLog('admin_role_change', adminAcc.email, `Set ${acc.email} role to ${role}`, 'security');
    res.json({ account: toPublicAccount(acc) });
  });

  router.patch('/admin/characters/:id', requireAdmin, (req, res) => {
    const adminAcc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const charId = String(req.params.id || '');
    const char = resolveCharacter(charId);
    if (!char) {
      res.status(404).json({ error: 'Character not found.' });
      return;
    }
    const meta = getOrInitCharacterMeta(charId);
    if (req.body?.teleportTemple === true) {
      char.posX = 3;
      char.posZ = 5;
      char.floor = 0;
      char.zone = 'eldoria';
      const live = deps.players.get(charId);
      if (live) {
        live.x = 3;
        live.z = 5;
        (live as { floor?: number }).floor = 0;
      }
      appendAuditLog('admin_teleport', adminAcc.email, `Teleported ${char.name} to Eldoria Temple`, 'info');
    }
    if (typeof req.body?.banHours === 'number' && Number.isFinite(req.body.banHours)) {
      if (req.body.banHours <= 0) {
        meta.bannedUntil = null;
        meta.banReason = null;
        appendAuditLog('admin_char_unban', adminAcc.email, `Unbanned character ${char.name}`, 'security');
      } else {
        meta.bannedUntil = Date.now() + req.body.banHours * 3_600_000;
        meta.banReason = String(req.body?.banReason || 'Character suspended by GM.').slice(0, 200);
        deps.onKickPlayer(charId, `Character suspended: ${meta.banReason}`);
        appendAuditLog('admin_char_ban', adminAcc.email, `Banned character ${char.name} (${req.body.banHours}h)`, 'security');
      }
    }
    deps.savedSessions.set(charId, JSON.parse(JSON.stringify(char)));
    schedulePortalPersist();
    deps.scheduleWorldPersist();
    res.json({ ok: true });
  });

  router.delete('/admin/characters/:id', requireAdmin, (req, res) => {
    const adminAcc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const charId = String(req.params.id || '');
    const existing = resolveCharacter(charId);
    if (!existing) {
      res.status(404).json({ error: 'Character not found.' });
      return;
    }
    const meta = getOrInitCharacterMeta(charId);
    const preBackup = createAutomatedBackupSnapshot('pre_admin_softdel', 'frequent');
    deps.onKickPlayer(charId, 'Character archived by realm administrator.');
    const tomb = softDeleteCharacterRecord({
      charId,
      accountId: meta.accountId || null,
      deletedBy: adminAcc.email,
      reason: String(req.body?.reason || 'Admin archive').slice(0, 200),
      snapshot: existing,
    });
    const portalOk = flushPortalStateSync(true);
    if (!portalOk) {
      restoreDeletedCharacterRecord(charId);
      recordPersistenceEvent('saveAckFailures', `Failed to persist admin tombstone for ${charId}`);
      res.status(500).json({ error: 'Could not persist recovery tombstone; character was NOT removed.' });
      return;
    }
    deps.savedSessions.delete(charId);
    deps.flushWorldPersist();
    appendAuditLog(
      'admin_char_soft_delete',
      adminAcc.email,
      `Soft-deleted character "${existing.name}" (id=${charId}, op=${tomb.operationId}, backup=${preBackup.verified})`,
      'security'
    );
    res.json({ ok: true, softDeleted: true, recoverable: true, operationId: tomb.operationId });
  });

  router.get('/admin/deleted-characters', requireAdmin, (_req, res) => {
    res.json({ deletedCharacters: listDeletedCharacters() });
  });

  router.post('/admin/characters/:id/restore', requireAdmin, (req, res) => {
    const adminAcc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const charId = String(req.params.id || '');
    const existingTomb = getDeletedCharacterTombstone(charId);
    if (!existingTomb) {
      res.status(404).json({ error: 'No recoverable tombstone found for this character ID.' });
      return;
    }
    const restored = restoreDeletedCharacterRecord(charId);
    if (!restored) {
      res.status(404).json({ error: 'Failed to restore character tombstone.' });
      return;
    }
    deps.savedSessions.set(charId, JSON.parse(JSON.stringify(restored.snapshot)) as CharacterData);
    const worldOk = deps.flushWorldPersist() !== false;
    const portalOk = flushPortalStateSync(true);
    if (!worldOk || !portalOk) {
      res.status(500).json({ error: 'Failed to flush restored character to persistent storage.' });
      return;
    }
    appendAuditLog(
      'admin_char_restore',
      adminAcc.email,
      `Restored character "${restored.snapshot.name}" (id=${charId}, owner=${restored.accountId || 'unlinked'})`,
      'security'
    );
    res.json({
      ok: true,
      restoredCharacterId: charId,
      name: restored.snapshot.name,
      accountId: restored.accountId,
    });
  });

  router.post('/admin/news', requireAdmin, (req, res) => {
    const title = String(req.body?.title || '').trim();
    const summary = String(req.body?.summary || '').trim();
    const content = String(req.body?.content || '').trim();
    const category = req.body?.category as NewsArticle['category'];
    const validCats = ['Update', 'World Event', 'Patch Notes', 'Community'];
    if (title.length < 4 || summary.length < 8 || content.length < 10 || !validCats.includes(category)) {
      res.status(400).json({ error: 'Valid title, category, summary, and content are required.' });
      return;
    }
    const adminAcc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const article = createNewsArticle({
      title,
      category,
      summary,
      content,
      author: adminAcc.username,
      pinned: Boolean(req.body?.pinned),
    });
    appendAuditLog('admin_news_create', adminAcc.email, `Published "${article.title}"`, 'info');
    res.status(201).json({ article });
  });

  router.patch('/admin/news/:id', requireAdmin, (req, res) => {
    const updated = updateNewsArticle(String(req.params.id || ''), {
      title: req.body?.title,
      category: req.body?.category,
      summary: req.body?.summary,
      content: req.body?.content,
      pinned: req.body?.pinned,
    });
    if (!updated) {
      res.status(404).json({ error: 'News article not found.' });
      return;
    }
    res.json({ article: updated });
  });

  router.delete('/admin/news/:id', requireAdmin, (req, res) => {
    const ok = deleteNewsArticle(String(req.params.id || ''));
    if (!ok) {
      res.status(404).json({ error: 'News article not found.' });
      return;
    }
    res.json({ ok: true });
  });

  router.patch('/admin/config', requireAdmin, (req, res) => {
    const adminAcc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const nextCfg = updateWorldConfig(req.body || {});
    appendAuditLog('admin_config_update', adminAcc.email, `Updated world configuration (xp=${nextCfg.xpRate}x, loot=${nextCfg.lootRate}x, shipFee=${nextCfg.shipTravelFee}gp)`, 'warn');
    res.json({ worldConfig: nextCfg });
  });

  router.delete('/admin/guilds/:id', requireAdmin, (req, res) => {
    const removed = deletePortalGuild(String(req.params.id || ''));
    if (!removed) {
      res.status(404).json({ error: 'Guild not found.' });
      return;
    }
    for (const m of removed.members) {
      deps.onGuildSynced(m.charId, '', '');
    }
    res.json({ ok: true });
  });

  router.get('/admin/tickets', requireAdmin, (_req, res) => {
    res.json({ tickets: listSupportTickets() });
  });

  router.patch('/admin/tickets/:id', requireAdmin, (req, res) => {
    const updated = replySupportTicket(String(req.params.id || ''), {
      status: req.body?.status,
      adminReply: req.body?.adminReply,
    });
    if (!updated) {
      res.status(404).json({ error: 'Support ticket not found.' });
      return;
    }
    res.json({ ticket: updated });
  });

  router.get('/admin/audit-logs', requireAdmin, (req, res) => {
    const limit = Math.max(10, Math.min(300, Math.floor(Number(req.query.limit) || 120)));
    res.json({ logs: listAuditLogs(limit) });
  });

  router.get('/admin/persistence-health', requireAdmin, (_req, res) => {
    const envId = getEnvironmentIdentity();
    trackCharacterCountSnapshot(deps.savedSessions.size, 'health_check');
    const health = getPersistenceHealthSnapshot();
    const cloud = cloudBackupService.getStatusSnapshot();
    const lastWorldSave = deps.getLastWorldSaveAt?.() ?? null;
    res.json({
      ...health,
      environment: envId.nodeEnv,
      environmentId: envId.environmentId,
      runtimeService: envId.runtimeService,
      appUrlHost: envId.appUrlHost,
      cloudConnectivity: 'client_sdk_only',
      cloudDatabaseNote:
        'Authenticated player writes go to Firestore via the client SDK. Server-side Admin Firestore access requires IAM on a user-owned GCP project.',
      lastSuccessfulFirestoreWrite: null,
      lastSuccessfulSaveAt: Math.max(health.lastSuccessfulPortalSaveAt || 0, lastWorldSave || 0) || null,
      lastSuccessfulWorldSaveAt: lastWorldSave,
      lastSuccessfulCloudBackup: cloud.lastSuccessfulCloudBackupAt,
      lastVerifiedBackupChecksum: cloud.lastVerifiedCloudBackupChecksum,
      pendingBackupUploads: cloud.pendingBackupUploads,
      failedBackupUploads: cloud.failedBackupUploads,
      pendingWrites: cloud.pendingBackupUploads,
      failedCloudWrites: health.counters.saveAckFailures,
      failedWrites: health.counters.saveAckFailures,
      backupVerificationStatus:
        health.lastAutoBackupVerified === true
          ? 'verified'
          : health.lastAutoBackupVerified === false
          ? 'failed'
          : 'pending',
      cloudBucketStatus: cloud.status,
      operationalStatus: cloud.operationalStatus,
      cloudBucketConfigured: cloud.configured,
      cloudBackupBucket: cloud.bucket,
      cloudBackupPrefix: cloud.prefix,
      commercialStateSaveAt: health.lastSuccessfulCommercialSaveAt,
      expansionStateSaveAt: health.lastSuccessfulExpansionSaveAt,
      safeWriteProtectionsActive: true,
      onlinePlayers: deps.players.size,
      savedSessionsCount: deps.savedSessions.size,
      characterRecordsCount: deps.savedSessions.size,
      characterCount: deps.savedSessions.size,
      unexpectedCharacterCountDecreases: health.counters.characterCountDrops,
      lastSuccessfulRestorationTest: health.lastSuccessfulRestoreTestAt,
      devSharedMismatchWarnings: envId.mismatchWarnings,
      accountsCount: getAllAccounts().length,
      firebaseProjectId: envId.firebaseProjectId,
      firestoreDatabaseId: envId.firestoreDatabaseId,
    });
  });

  router.post('/admin/persistence-backup', requireAdmin, (req, res) => {
    const adminAcc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const requestedTier =
      req.body?.tier === 'daily' || req.body?.tier === 'weekly' ? req.body.tier : 'frequent';
    const result = createAutomatedBackupSnapshot('manual', requestedTier);
    appendAuditLog(
      'admin_manual_backup',
      adminAcc.email,
      result.ok ? `Created verified ${requestedTier} snapshot backup` : `Manual snapshot backup failed: ${result.error}`,
      result.ok ? 'info' : 'warn'
    );
    if (!result.ok) {
      res.status(500).json({ ok: false, verified: false, error: result.error || 'Failed to create backup snapshot.' });
      return;
    }
    res.json({ ok: true, verified: result.verified, ...getPersistenceHealthSnapshot() });
  });

  router.get('/admin/cloud-backups', requireAdmin, async (_req, res) => {
    const envId = getEnvironmentIdentity();
    const bucketPolicy = await cloudBackupService.inspectBucketSecurityPolicy();
    res.json({
      environment: {
        environmentId: envId.environmentId,
        firebaseProjectId: envId.firebaseProjectId,
        firestoreDatabaseId: envId.firestoreDatabaseId,
        cloudBackupPrefix: envId.cloudBackupPrefix,
        mismatchWarnings: envId.mismatchWarnings,
      },
      cloudBackup: cloudBackupService.getStatusSnapshot(),
      bucketPolicy,
      localSnapshots: listBackupSnapshots().map((s) => ({
        name: s.name,
        tier: s.tier,
        createdAt: s.createdAt,
        verified: s.verified,
      })),
    });
  });

  router.post('/admin/cloud-backups/retry', requireAdmin, async (_req, res) => {
    const result = await cloudBackupService.flushPendingUploads();
    res.json({ ok: true, ...result, cloudBackup: cloudBackupService.getStatusSnapshot() });
  });

  router.post('/admin/cloud-backups/restore-test', requireAdmin, async (req, res) => {
    const adminAcc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const envId = getEnvironmentIdentity();
    const requestedName = typeof req.body?.snapshotName === 'string' ? path.basename(req.body.snapshotName.trim()) : '';
    const objectPrefix = typeof req.body?.objectPrefix === 'string' ? req.body.objectPrefix.trim() : '';
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'er-restore-test-'));
    try {
      if (objectPrefix) {
        const remoteRes = await cloudBackupService.restoreSnapshotFromCloud({
          objectPrefix,
          targetDataDir: tempDir,
          authorized: true,
          expectedEnvironmentId: envId.environmentId,
          expectedProjectId: envId.firebaseProjectId,
          expectedDatabaseId: envId.firestoreDatabaseId,
          isIsolatedTest: true,
        });
        if (!remoteRes.ok) {
          res.status(400).json(remoteRes);
          return;
        }
        markRestoreTestSucceeded();
        appendAuditLog('admin_restore_test_cloud', adminAcc.email, `Isolated cloud restore test passed (${objectPrefix})`, 'info');
        res.json({ ok: true, source: 'cloud', verified: true, restoredFiles: remoteRes.restoredFiles, manifest: remoteRes.manifest });
        return;
      }

      const snaps = listBackupSnapshots().filter((s) => s.verified);
      const target = requestedName ? snaps.find((s) => s.name === requestedName) : snaps[0];
      if (!target) {
        res.status(404).json({ ok: false, error: 'No verified snapshot available for isolated restore test.' });
        return;
      }
      const check = verifyBackupSnapshot(target.dir);
      if (!check.ok || !check.manifest) {
        res.status(400).json({ ok: false, verified: false, error: check.reason || 'snapshot_verification_failed' });
        return;
      }
      const compat = validateBackupTargetCompatibility({
        manifest: check.manifest,
        expectedEnvironmentId: envId.environmentId,
        expectedProjectId: envId.firebaseProjectId,
        expectedDatabaseId: envId.firestoreDatabaseId,
        currentIdentity: envId,
      });
      if (!compat.ok) {
        res.status(409).json({ ok: false, verified: false, error: 'target_compatibility_rejected', reasons: compat.reasons });
        return;
      }
      const restoredFiles: string[] = [];
      for (const f of check.manifest.files) {
        const src = path.resolve(target.dir, path.basename(f.name));
        const dest = path.resolve(tempDir, path.basename(f.name));
        fs.copyFileSync(src, dest);
        restoredFiles.push(path.basename(f.name));
      }
      const portalData = fs.existsSync(path.join(tempDir, 'portal-state.json'))
        ? (JSON.parse(fs.readFileSync(path.join(tempDir, 'portal-state.json'), 'utf8')) as { accounts?: Record<string, unknown> })
        : {};
      const worldData = fs.existsSync(path.join(tempDir, 'world-state.json'))
        ? (JSON.parse(fs.readFileSync(path.join(tempDir, 'world-state.json'), 'utf8')) as { sessions?: Record<string, unknown> })
        : {};
      markRestoreTestSucceeded();
      appendAuditLog('admin_restore_test_local', adminAcc.email, `Isolated local restore test passed (${target.name})`, 'info');
      res.json({
        ok: true,
        source: 'local',
        verified: true,
        snapshotName: target.name,
        restoredFiles,
        accountsCount: portalData.accounts ? Object.keys(portalData.accounts).length : 0,
        sessionsCount: worldData.sessions ? Object.keys(worldData.sessions).length : 0,
      });
    } finally {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch {
        // ignore temp cleanup failure
      }
    }
  });

  router.post('/admin/cloud-backups/restore', requireAdmin, async (req, res) => {
    const adminAcc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const envId = getEnvironmentIdentity();
    const authorized = req.body?.authorized === true && req.body?.confirmRestore === true;
    if (!authorized) {
      res.status(403).json({
        ok: false,
        error: 'Explicit administrator restore authorization required (authorized=true and confirmRestore=true).',
      });
      return;
    }
    const objectPrefix = typeof req.body?.objectPrefix === 'string' ? req.body.objectPrefix.trim() : '';
    const expectedEnvironmentId = String(req.body?.expectedEnvironmentId || '').trim();
    const expectedProjectId = String(req.body?.expectedProjectId || '').trim();
    const expectedDatabaseId = String(req.body?.expectedDatabaseId || '').trim();
    if (!objectPrefix || !expectedEnvironmentId || !expectedProjectId || !expectedDatabaseId) {
      res.status(400).json({
        ok: false,
        error: 'objectPrefix, expectedEnvironmentId, expectedProjectId, and expectedDatabaseId are required.',
      });
      return;
    }
    // Always create a verified pre-restore safety backup first
    const preBackup = createAutomatedBackupSnapshot('pre_restore_safety', 'daily');
    if (!preBackup.ok || !preBackup.verified) {
      res.status(500).json({
        ok: false,
        error: 'Refused restore because pre-restore safety backup could not be verified.',
      });
      return;
    }
    const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'er-cloud-restore-stage-'));
    try {
      const result = await cloudBackupService.restoreSnapshotFromCloud({
        objectPrefix,
        targetDataDir: stageDir,
        authorized: true,
        expectedEnvironmentId,
        expectedProjectId,
        expectedDatabaseId,
        allowOlderSnapshot: req.body?.allowOlderSnapshot === true,
      });
      if (!result.ok) {
        res.status(409).json(result);
        return;
      }
      const integrity = verifySnapshotDirectoryIntegrity(stageDir);
      if (!integrity.ok) {
        res.status(409).json({ ok: false, verified: false, error: integrity.reason || 'staged_integrity_failed' });
        return;
      }
      const conflictReport = detectRestoreConflicts({
        snapshotDir: stageDir,
        targetDataDir: PORTAL_DATA_DIR,
      });
      appendAuditLog(
        'admin_cloud_restore_staged',
        adminAcc.email,
        `Staged verified cloud restore ${objectPrefix} for env=${envId.environmentId} (conflicts=${conflictReport.conflicts.length})`,
        'security'
      );
      res.json({
        ok: true,
        stagedOnly: true,
        preRestoreBackupDir: preBackup.dir ? path.basename(preBackup.dir) : null,
        verified: true,
        restoredFiles: result.restoredFiles,
        conflictReport,
        message: 'Backup downloaded, checksum-verified, conflict-checked, and compatibility-checked. Pre-restore backup created.',
      });
    } finally {
      try {
        fs.rmSync(stageDir, { recursive: true, force: true });
      } catch {
        // ignore cleanup error
      }
    }
  });

  router.get('/admin/accounts/aliases', requireAdmin, (_req, res) => {
    res.json({
      activeAccountsCount: getAllAccounts().length,
      aliases: getAccountAliasesSnapshot(),
      retiredAccounts: listRetiredAccountTombstones(),
    });
  });

  router.post('/admin/accounts/consolidate', requireAdmin, (req, res) => {
    const adminAcc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const sourceAccountId = String(req.body?.sourceAccountId || '').trim();
    const targetAccountId = String(req.body?.targetAccountId || '').trim();
    const reason = String(req.body?.reason || '').trim();
    const confirmConsolidate = req.body?.confirmConsolidate === true;
    const verifiedIdentityMatch = req.body?.verifiedIdentityMatch === true;

    if (!sourceAccountId || !targetAccountId || !reason) {
      res.status(400).json({ error: 'sourceAccountId, targetAccountId, and reason are required.' });
      return;
    }
    if (!confirmConsolidate || !verifiedIdentityMatch) {
      res.status(403).json({
        error: 'Explicit confirmConsolidate=true and verifiedIdentityMatch=true are required before merging accounts.',
      });
      return;
    }

    const result = consolidateAccountIntoCanonical({
      sourceAccountId,
      canonicalAccountId: targetAccountId,
      reason,
      actor: adminAcc.email,
      verifiedIdentityMatch: true,
      resolveCharacter: (cid) => resolveCharacter(cid),
      writeMergedCharacter: (cid, ch) => {
        deps.savedSessions.set(cid, ch);
        const live = deps.players.get(cid);
        if (live) {
          live.char = JSON.parse(JSON.stringify(ch)) as CharacterData;
        }
      },
    });

    if (!result.ok) {
      const code = result.error === 'account_not_found' ? 404 : 400;
      res.status(code).json(result);
      return;
    }

    deps.flushWorldPersist();
    flushPortalStateSync(true);

    const canonicalAcc = getAccountById(result.canonicalAccountId);
    res.json({
      ...result,
      canonicalAccount: canonicalAcc ? toPublicAccount(canonicalAcc) : null,
      characters: canonicalAcc ? buildAccountCharacters(canonicalAcc) : [],
    });
  });

  // Expose monster template & item summary check (for debugging/health)
  router.get('/encyclopedia/summary', (_req, res) => {
    res.json({
      vocationsCount: Object.keys(VOCATIONS).length,
      itemsCount: Object.keys(ITEMS).length,
      monstersCount: Object.keys(MONSTER_TEMPLATES).length,
    });
  });

  // =========================================================================
  // ADDITIVE EXPANSION: 20 New Quests, Daily/Weekly Tasks & World Events
  // =========================================================================
  router.get('/expansion/overview', (_req, res) => {
    res.json({
      quests: EXPANSION_QUESTS,
      dailyTasks: DAILY_TASKS,
      weeklyTasks: WEEKLY_TASKS,
      worldEvents: getActiveWorldEvents(Date.now()),
    });
  });

  router.get('/expansion/progress', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const progress = getPlayerExpansionProgress(acc.id, Date.now());
    res.json({ progress, worldEvents: getActiveWorldEvents(Date.now()) });
  });

  router.post('/expansion/claim', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const kind = req.body?.kind === 'daily' || req.body?.kind === 'weekly' ? req.body.kind : 'quest';
    const taskId = typeof req.body?.taskId === 'string' ? req.body.taskId.trim() : '';
    const charId = typeof req.body?.characterId === 'string' ? req.body.characterId.trim() : acc.characterIds[0] || '';
    const progress = getPlayerExpansionProgress(acc.id, Date.now());

    const def =
      kind === 'daily'
        ? DAILY_TASKS.find((t) => t.id === taskId)
        : kind === 'weekly'
        ? WEEKLY_TASKS.find((t) => t.id === taskId)
        : EXPANSION_QUESTS.find((q) => q.id === taskId);
    if (!def) {
      res.status(404).json({ error: 'Unknown quest or task.' });
      return;
    }

    const bucketMap = kind === 'daily' ? progress.daily : kind === 'weekly' ? progress.weekly : progress.quests;
    const bucket = bucketMap[def.id];
    if (!bucket || bucket.kills < def.targetCount) {
      res.status(400).json({ error: 'Objective not yet completed.' });
      return;
    }
    if (bucket.claimed) {
      res.status(409).json({ error: 'Reward already claimed.' });
      return;
    }

    bucket.claimed = true;
    saveExpansionProgress();

    // Grant gold & XP safely if character belongs to this account
    if (charId && acc.characterIds.includes(charId)) {
      const saved = deps.savedSessions.get(charId);
      if (saved) {
        saved.gold = Math.max(0, (saved.gold || 0) + def.rewardGold);
        saved.xp = Math.max(0, (saved.xp || 0) + def.rewardXp);
      }
      const live = deps.players.get(charId);
      if (live) {
        live.char.gold = Math.max(0, (live.char.gold || 0) + def.rewardGold);
        live.char.xp = Math.max(0, (live.char.xp || 0) + def.rewardXp);
        live.dirtySync = true;
      }
    }

    res.json({
      ok: true,
      rewardGold: def.rewardGold,
      rewardXp: def.rewardXp,
      rewardItemId: def.rewardItemId || null,
      rewardItemQty: def.rewardItemQty || 0,
      progress,
    });
  });

  // =========================================================================
  // ADDITIVE PREMIUM ACCOUNT (Server-Authoritative 30-day Duration + Gate)
  // =========================================================================
  const PREMIUM_CITY_PORT_IDS = ['frozen_harbor', 'aurelion', 'sylvaris', 'azrakar', 'frosthaven', 'dreadmoor'] as const;

  router.get('/premium/status', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const canonicalId = resolveCanonicalAccountId(acc.id);
    const now = Date.now();
    reconcilePaidOrdersForAccount(canonicalId, resolveCanonicalAccountId, getAllAliasIdsForCanonical, now);
    const snapshot = getPremiumStatusSnapshot(canonicalId, now);
    res.json({
      ...snapshot,
      canonicalAccountId: canonicalId,
      unlockedPremiumCities: snapshot.active ? [...PREMIUM_CITY_PORT_IDS] : [],
      sanctumGate: PREMIUM_SANCTUM_GATE,
    });
  });

  router.post('/premium/refresh', requireAuth, async (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const canonicalId = resolveCanonicalAccountId(acc.id);
    const now = Date.now();
    const recRes = reconcilePaidOrdersForAccount(
      canonicalId,
      resolveCanonicalAccountId,
      getAllAliasIdsForCanonical,
      now
    );

    const firebaseIdToken =
      typeof req.body?.firebaseIdToken === 'string' ? req.body.firebaseIdToken.trim() : '';
    const fsRes = await verifyAndSyncFirestoreEntitlementForAccount({
      account: acc,
      canonicalAccountId: canonicalId,
      firebaseIdToken,
      nowMs: now,
    });

    if (fsRes.action === 'ownership_mismatch') {
      res.status(403).json({
        ok: false,
        error: fsRes.error || 'Firebase account mismatch.',
        firestoreVerified: false,
        firestoreAction: fsRes.action,
      });
      return;
    }

    const snapshot = getPremiumStatusSnapshot(canonicalId, now);
    let onlineSynced = false;
    if (deps.onPremiumEntitlementChanged) {
      try {
        const reason =
          fsRes.action === 'revoked_from_firestore'
            ? 'revoked'
            : fsRes.action === 'activated_from_firestore'
            ? 'activated'
            : 'retry';
        const sync = deps.onPremiumEntitlementChanged(canonicalId, reason);
        onlineSynced = sync.ok;
      } catch {
        onlineSynced = false;
      }
    }
    res.json({
      ok: true,
      reconciledCount: recRes.reconciledCount,
      onlineSynced,
      firestoreVerified: fsRes.firestoreVerified,
      firestoreAction: fsRes.action,
      ...(fsRes.error ? { firestoreError: fsRes.error } : {}),
      canonicalAccountId: canonicalId,
      unlockedPremiumCities: snapshot.active ? [...PREMIUM_CITY_PORT_IDS] : [],
      ...snapshot,
      sanctumGate: PREMIUM_SANCTUM_GATE,
    });
  });

  router.post('/premium/enter-sanctum', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const canonicalId = resolveCanonicalAccountId(acc.id);
    const now = Date.now();
    reconcilePaidOrdersForAccount(canonicalId, resolveCanonicalAccountId, getAllAliasIdsForCanonical, now);
    const gateCheck = canEnterPremiumSanctum(getPremiumRecord(canonicalId, now), now);
    if (!gateCheck.allowed) {
      res.status(403).json({ allowed: false, error: gateCheck.reason });
      return;
    }
    res.json({ allowed: true, sanctum: PREMIUM_SANCTUM_GATE });
  });

  router.post('/admin/premium', requireAdmin, (req, res) => {
    const adminAcc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const rawTargetId = typeof req.body?.accountId === 'string' ? req.body.accountId.trim() : '';
    const action = req.body?.action === 'revoke' ? 'revoke' : 'grant';
    const days = Number(req.body?.days) || PREMIUM_DEFAULT_DAYS;
    if (!rawTargetId) {
      res.status(400).json({ error: 'accountId is required.' });
      return;
    }
    const targetAccountId = resolveCanonicalAccountId(rawTargetId);
    const targetAcc = getAccountById(targetAccountId);
    if (!targetAcc) {
      res.status(404).json({ error: 'Target account not found.' });
      return;
    }
    const now = Date.now();
    const dispatchSync = (
      reason: 'activated' | 'extended' | 'revoked' | 'expired' | 'retry'
    ) => {
      if (!deps.onPremiumEntitlementChanged) {
        return { ok: true, onlineClientsNotified: 0, queuedForOfflineLogin: true };
      }
      try {
        return deps.onPremiumEntitlementChanged(targetAccountId, reason);
      } catch (err) {
        return {
          ok: false,
          onlineClientsNotified: 0,
          queuedForOfflineLogin: true,
          error: err instanceof Error ? err.message : 'Sync dispatch error',
        };
      }
    };

    if (action === 'revoke') {
      const revoked = applyPremiumRevocation({
        accountId: targetAccountId,
        grantedBy: adminAcc.email,
        nowMs: now,
      });
      const sync = revoked.persisted
        ? dispatchSync('revoked')
        : { ok: false, onlineClientsNotified: 0, queuedForOfflineLogin: true, error: 'Failed to persist revocation.' };
      markPremiumSyncResult(targetAccountId, sync.ok, Date.now(), sync.error, false);
      const premiumStatus = getPremiumStatusSnapshot(targetAccountId, Date.now());
      appendAuditLog(
        'admin_premium_update',
        adminAcc.email,
        `Revoked Premium for ${targetAccountId} (${targetAcc.email}) sync=${sync.ok ? 'ok' : 'failed'}`,
        sync.ok ? 'info' : 'warn'
      );
      res.json({
        ok: true,
        duplicate: false,
        premium: getPremiumRecord(targetAccountId) || revoked.record,
        premiumStatus,
        active: premiumStatus.active,
        sync,
      });
      return;
    }

    const clientKey = typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey.trim().slice(0, 80) : '';
    const idempotencyKey = clientKey ? `admin_grant:${clientKey}` : `admin_grant:${targetAccountId}:${now}:${crypto.randomBytes(4).toString('hex')}`;
    const grantRes = applyPremiumEntitlementIdempotent({
      accountId: targetAccountId,
      days,
      grantedBy: adminAcc.email,
      idempotencyKey,
      nowMs: now,
      meta: {
        approvedBy: adminAcc.email,
        approvedAtMs: now,
        renewalStatus: 'manual',
      },
    });
    const sync = grantRes.persisted
      ? dispatchSync(grantRes.wasExtended ? 'extended' : 'activated')
      : { ok: false, onlineClientsNotified: 0, queuedForOfflineLogin: true, error: 'Failed to persist Premium grant.' };
    markPremiumSyncResult(targetAccountId, sync.ok, Date.now(), sync.error, false);
    const premiumStatus = getPremiumStatusSnapshot(targetAccountId, Date.now());
    appendAuditLog(
      'admin_premium_update',
      adminAcc.email,
      `${grantRes.duplicate ? 'Deduplicated' : `Granted ${Math.min(365, Math.max(1, Math.floor(days)))}d`} Premium for ${targetAccountId} (${targetAcc.email}) sync=${sync.ok ? 'ok' : 'failed'}`,
      sync.ok ? 'info' : 'warn'
    );
    res.json({
      ok: true,
      duplicate: grantRes.duplicate,
      premium: getPremiumRecord(targetAccountId) || grantRes.record,
      premiumStatus,
      active: premiumStatus.active,
      sync,
    });
  });

  router.post('/admin/premium/retry-sync', requireAdmin, (req, res) => {
    const adminAcc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const rawAccountId = typeof req.body?.accountId === 'string' ? req.body.accountId.trim() : '';
    const targets = rawAccountId ? [resolveCanonicalAccountId(rawAccountId)] : getPendingSyncAccounts();
    const results = targets.map((accId) => {
      let sync = { ok: true, onlineClientsNotified: 0, queuedForOfflineLogin: true, error: undefined as string | undefined };
      if (deps.onPremiumEntitlementChanged) {
        try {
          sync = { error: undefined, ...deps.onPremiumEntitlementChanged(accId, 'retry') };
        } catch (err) {
          sync = {
            ok: false,
            onlineClientsNotified: 0,
            queuedForOfflineLogin: true,
            error: err instanceof Error ? err.message : 'Sync retry error',
          };
        }
      }
      markPremiumSyncResult(accId, sync.ok, Date.now(), sync.error, true);
      return {
        accountId: accId,
        ok: sync.ok,
        onlineClientsNotified: sync.onlineClientsNotified,
        queuedForOfflineLogin: sync.queuedForOfflineLogin,
        error: sync.error,
        premiumStatus: getPremiumStatusSnapshot(accId, Date.now()),
      };
    });
    appendAuditLog(
      'admin_premium_sync_retried',
      adminAcc.email,
      `Retried Premium sync for ${results.length} account(s): ${results.filter((r) => r.ok).length} succeeded`,
      'info'
    );
    res.json({ ok: results.every((r) => r.ok), results });
  });

  router.get('/admin/premium/audit', requireAdmin, (req, res) => {
    const limit = Math.min(200, Math.max(10, Number(req.query?.limit) || 60));
    res.json({
      logs: listPremiumAuditLogs(limit),
      pendingSyncAccounts: getPendingSyncAccounts(),
    });
  });

  // =========================================================================
  // ADDITIVE TIBIA-STYLE PURCHASABLE HOUSES & PERSISTENT DECORATION MODE
  // =========================================================================
  router.get('/houses', (_req, res) => {
    res.json({
      definitions: HOUSE_DEFINITIONS,
      records: listHouseRecords(),
      furnitureCatalog: FURNITURE_CATALOG,
      sellQuoteSample: computeMerchantSellPrice(100, 1),
    });
  });

  router.post('/houses/:id/buy', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const houseId = req.params.id;
    const def = HOUSE_DEFINITIONS.find((h) => h.id === houseId);
    if (!def) {
      res.status(404).json({ error: 'House not found.' });
      return;
    }
    const canonicalBuyerId = resolveCanonicalAccountId(acc.id);
    const nowHouse = Date.now();
    if (def.premiumRequired) {
      reconcilePaidOrdersForAccount(canonicalBuyerId, resolveCanonicalAccountId, getAllAliasIdsForCanonical, nowHouse);
      if (!isPremiumActive(getPremiumRecord(canonicalBuyerId, nowHouse), nowHouse)) {
        res.status(403).json({
          error: 'An active 30-day Premium Membership is required to purchase Frozen Harbor Town homes.',
        });
        return;
      }
    }
    const rec = getHouseRecord(houseId);
    if (rec?.ownerAccountId) {
      res.status(409).json({ error: `${def.name} is already owned.` });
      return;
    }
    const charId =
      typeof req.body?.characterId === 'string' && acc.characterIds.includes(req.body.characterId)
        ? req.body.characterId
        : acc.characterIds[0] || '';
    const liveChar = charId ? deps.players.get(charId)?.char : undefined;
    const savedChar = charId ? deps.savedSessions.get(charId) : undefined;
    const buyer = liveChar || savedChar;
    if (!buyer || (buyer.gold || 0) < def.priceGold) {
      res.status(400).json({ error: `Requires ${def.priceGold} carried gold coins.` });
      return;
    }
    if (liveChar) {
      liveChar.gold -= def.priceGold;
      const lp = deps.players.get(charId);
      if (lp) lp.dirtySync = true;
    }
    if (savedChar && savedChar !== liveChar) {
      savedChar.gold -= def.priceGold;
    }
    const nextRec = {
      houseId: def.id,
      ownerAccountId: acc.id,
      ownerCharacterId: charId,
      ownerName: buyer.name,
      purchasedAtMs: Date.now(),
      furniture: [],
      visitorAccessMode: 'private' as const,
      allowedVisitorNames: [],
      updatedAtMs: Date.now(),
    };
    setHouseRecord(nextRec);
    deps.flushWorldPersist();
    res.json({ ok: true, house: nextRec, remainingGold: buyer.gold });
  });

  router.post('/houses/:id/sell', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const houseId = req.params.id;
    const def = HOUSE_DEFINITIONS.find((h) => h.id === houseId);
    const rec = getHouseRecord(houseId);
    if (!def || !rec) {
      res.status(404).json({ error: 'House not found.' });
      return;
    }
    if (rec.ownerAccountId !== acc.id) {
      res.status(403).json({ error: 'Only the house owner may sell this house.' });
      return;
    }
    const refund = computeHouseSellRefund(def);
    const charId = rec.ownerCharacterId || acc.characterIds[0] || '';
    const live = charId ? deps.players.get(charId) : undefined;
    const saved = charId ? deps.savedSessions.get(charId) : undefined;
    if (live) {
      live.char.gold += refund;
      live.dirtySync = true;
    }
    if (saved && saved !== live?.char) {
      saved.gold += refund;
    }
    const cleared = {
      houseId: def.id,
      ownerAccountId: null,
      ownerCharacterId: null,
      ownerName: null,
      purchasedAtMs: 0,
      furniture: [],
      visitorAccessMode: 'private' as const,
      allowedVisitorNames: [],
      updatedAtMs: Date.now(),
    };
    setHouseRecord(cleared);
    deps.flushWorldPersist();
    res.json({ ok: true, refundGold: refund, house: cleared });
  });

  router.put('/houses/:id/furniture', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const houseId = req.params.id;
    const def = HOUSE_DEFINITIONS.find((h) => h.id === houseId);
    const rec = getHouseRecord(houseId);
    if (!def || !rec) {
      res.status(404).json({ error: 'House not found.' });
      return;
    }
    if (rec.ownerAccountId !== acc.id) {
      res.status(403).json({ error: 'Only the house owner may arrange furniture.' });
      return;
    }
    const valid = validateHouseFurnitureList(def, req.body?.furniture);
    if (!valid.ok) {
      res.status(400).json({ error: valid.error });
      return;
    }

    // Verify collectible Ice Continent furniture drops are unlocked (already placed OR carried/stored)
    const ownedItemIds = new Set<string>();
    for (const existingItem of rec.furniture) {
      ownedItemIds.add(existingItem.itemId);
    }
    for (const cid of acc.characterIds) {
      const ch = deps.players.get(cid)?.char || deps.savedSessions.get(cid);
      if (!ch) continue;
      for (const s of ch.backpack || []) ownedItemIds.add(s.itemId);
      for (const s of ch.depot || []) ownedItemIds.add(s.itemId);
    }
    for (const placed of valid.items) {
      const fdef = FURNITURE_CATALOG.find((c) => c.id === placed.itemId);
      if (
        fdef?.unlockedByItemId &&
        !ownedItemIds.has(fdef.id) &&
        !ownedItemIds.has(fdef.unlockedByItemId)
      ) {
        res.status(403).json({
          error: `${fdef.name} requires looting its collectible relic from Ice Continent bosses first.`,
        });
        return;
      }
    }

    const updated = { ...rec, furniture: valid.items, updatedAtMs: Date.now() };
    setHouseRecord(updated);
    res.json({ ok: true, house: updated });
  });

  router.put('/houses/:id/visitors', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const houseId = req.params.id;
    const def = HOUSE_DEFINITIONS.find((h) => h.id === houseId);
    const rec = getHouseRecord(houseId);
    if (!def || !rec) {
      res.status(404).json({ error: 'House not found.' });
      return;
    }
    if (rec.ownerAccountId !== acc.id) {
      res.status(403).json({ error: 'Only the house owner may update visitor access.' });
      return;
    }
    const modeRaw = req.body?.visitorAccessMode;
    const visitorAccessMode =
      modeRaw === 'public' || modeRaw === 'friends' || modeRaw === 'private'
        ? modeRaw
        : 'private';
    const allowedVisitorNames = sanitizeAllowedVisitorNames(req.body?.allowedVisitorNames);
    const updated = {
      ...rec,
      visitorAccessMode,
      allowedVisitorNames,
      updatedAtMs: Date.now(),
    };
    setHouseRecord(updated);
    res.json({ ok: true, house: updated });
  });

  // =========================================================================
  // ADDITIVE COMMERCIAL MILESTONE (Paymob, Manual InstaPay, Market, Bank, Arena)
  // =========================================================================
  attachCommercialRoutes(router, {
    requireAuth,
    requireAdmin,
    getClientIp,
    resolveCharacter,
    markCharacterDirty: (charId) => {
      const lp = deps.players.get(charId);
      if (lp) lp.dirtySync = true;
    },
    flushWorldPersist: deps.flushWorldPersist,
    getZoneAt: deps.getZoneAt,
    resolveAccountById: getAccountById,
    resolveCanonicalAccountId,
    getAccountAliasIds: getAllAliasIdsForCanonical,
    onPremiumEntitlementChanged: deps.onPremiumEntitlementChanged,
  });

  return router;
}
