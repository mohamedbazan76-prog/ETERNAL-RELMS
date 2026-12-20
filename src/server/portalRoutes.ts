import crypto from 'crypto';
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
  checkAccountLoginLock,
  checkRateLimit,
  clearFailedLogins,
  countAllGuilds,
  createAccount,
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
  getAccountById,
  getAllAccounts,
  getOrInitCharacterMeta,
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
  listNews,
  listPortalGuilds,
  listSupportTickets,
  recordFailedLogin,
  removeMemberFromGuild,
  replySupportTicket,
  respondGuildInvite,
  schedulePortalPersist,
  toPublicAccount,
  updateGuildMemberRank,
  updateNewsArticle,
  updatePortalGuildDetails,
  updateWorldConfig,
  verifyAuthToken,
  verifyFirebaseIdToken,
  verifySecret,
  type ServerAccountRecord,
} from './portalStore.ts';

export interface PortalRouteDeps {
  players: Map<
    string,
    {
      id: string;
      x: number;
      z: number;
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
  scheduleWorldPersist: () => void;
  flushWorldPersist: () => void;
  onKickPlayer: (charId: string, reason: string) => void;
  onGuildSynced: (charId: string, guildId: string, guildTag: string) => void;
}

const OWNER_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'mohamedbazan76@gmail.com').trim().toLowerCase();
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
    attrs.push('SameSite=None', 'Secure');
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
    attrs.push('SameSite=None', 'Secure');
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
  const router = express.Router();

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
    schedulePortalPersist();

    const token = issueAuthToken(account);
    setSessionCookie(req, res, token);
    appendAuditLog('account_register', account.email, `Registered account "${account.username}" from ${ip}`, 'info');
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
    schedulePortalPersist();

    const token = issueAuthToken(acc);
    setSessionCookie(req, res, token);
    appendAuditLog('login_success', acc.email, `Authenticated session from ${ip}`, 'info');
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
      let acc =
        findAccountByGoogleUid(claims.uid) ||
        (claims.emailVerified === true ? findAccountByEmail(claims.email) : undefined);
      let recoveryCode: string | undefined;

      if (!acc) {
        const cfg = getWorldConfig();
        if (!cfg.registrationsOpen && claims.email !== OWNER_ADMIN_EMAIL) {
          res.status(403).json({ error: 'Registrations are currently closed.' });
          return;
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
        appendAuditLog('account_google_create', acc.email, `Created Google-linked account from ${ip}`, 'info');
      } else {
        acc.googleUid = claims.uid;
        if (claims.emailVerified) acc.emailVerified = true;
        if (claims.emailVerified && claims.email === OWNER_ADMIN_EMAIL) {
          acc.role = 'admin';
        }
        acc.lastLoginAt = Date.now();
        acc.lastLoginIp = ip;
        schedulePortalPersist();
      }

      const ban = isAccountBanned(acc);
      if (ban.banned) {
        res.status(403).json({ error: ban.reason || 'This account is suspended.' });
        return;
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
        if (existingMeta.accountId && existingMeta.accountId !== acc.id) continue;

        if (isCandidateNewerThanLocal(cloudChar, existingLocal)) {
          const sanitized = deps.sanitizeCharacterInput(rawCid, {
            ...cloudChar,
            ownerUid: acc.id,
          });
          deps.savedSessions.set(rawCid, sanitized);
          const live = deps.players.get(rawCid);
          if (live && isCandidateNewerThanLocal(sanitized, live.char)) {
            live.char = JSON.parse(JSON.stringify(sanitized)) as CharacterData;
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
      appendAuditLog('login_google', acc.email, `Google session verified from ${ip}`, 'info');
      res.json({
        token,
        account: toPublicAccount(acc),
        characters: buildAccountCharacters(acc),
        recoveryCode,
      });
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Unable to verify Google identity.',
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
    schedulePortalPersist();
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
    schedulePortalPersist();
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
    schedulePortalPersist();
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
    schedulePortalPersist();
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
    if (isCharacterNameTaken(name)) {
      res.status(409).json({ error: `A character named "${name}" already exists in Eldoria.` });
      return;
    }

    const charId = `ch_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    const starter = createStarterCharacter(acc.id, name, vocation);
    starter.id = charId;
    starter.ownerUid = acc.id;
    starter.appearance = sanitizeAppearance(req.body?.appearance as Partial<CharacterAppearance> | undefined, vocation);
    deps.savedSessions.set(charId, starter);
    attachCharacterToAccount(acc.id, charId);
    deps.flushWorldPersist();
    flushPortalStateSync(true);
    appendAuditLog('character_create', acc.email, `Created ${name} (${vocation}, id=${charId})`, 'info');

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
      live.char.saveSeq = (live.char.saveSeq || 0) + 1;
      deps.savedSessions.set(charId, JSON.parse(JSON.stringify(live.char)) as CharacterData);
    } else {
      const saved = deps.savedSessions.get(charId);
      if (saved) {
        saved.saveSeq = (saved.saveSeq || 0) + 1;
        deps.savedSessions.set(charId, saved);
      }
    }
    deps.flushWorldPersist();
    flushPortalStateSync(true);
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
      if (existingMeta.accountId && existingMeta.accountId !== acc.id) continue;

      const existingLocal = deps.savedSessions.get(rawCid);
      const cloudAhead = isCandidateNewerThanLocal(cloudChar, existingLocal);

      if (cloudAhead && !deps.players.has(rawCid)) {
        const sanitized = deps.sanitizeCharacterInput(rawCid, {
          ...cloudChar,
          ownerUid: acc.id,
        });
        deps.savedSessions.set(rawCid, sanitized);
        changed = true;
      }
      if (!acc.characterIds.includes(rawCid)) {
        attachCharacterToAccount(acc.id, rawCid);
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
      res.status(404).json({ error: 'Character not found on this account.' });
      return;
    }
    const existing = resolveCharacter(charId);
    deps.onKickPlayer(charId, 'Character removed from account.');
    deps.savedSessions.delete(charId);
    detachCharacterFromAccount(acc.id, charId);
    deps.flushWorldPersist();
    flushPortalStateSync(true);
    appendAuditLog('character_delete', acc.email, `Deleted character "${existing?.name || charId}"`, 'warn');
    res.json({ characters: buildAccountCharacters(acc) });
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
    });
  });

  router.get('/admin/players', requireAdmin, (_req, res) => {
    const onlineIds = new Set(deps.players.keys());
    const accs = getAllAccounts().map((a) => ({
      ...toPublicAccount(a),
      characterCount: a.characterIds.length,
      characterIds: a.characterIds,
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
    const meta = getOrInitCharacterMeta(charId);
    deps.onKickPlayer(charId, 'Character deleted by realm administrator.');
    deps.savedSessions.delete(charId);
    if (meta.accountId) {
      detachCharacterFromAccount(meta.accountId, charId);
    } else {
      detachCharacterFromAccount('', charId);
    }
    deps.scheduleWorldPersist();
    appendAuditLog('admin_char_delete', adminAcc.email, `Deleted character ${existing?.name || charId}`, 'security');
    res.json({ ok: true });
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

  // Expose monster template & item summary check (for debugging/health)
  router.get('/encyclopedia/summary', (_req, res) => {
    res.json({
      vocationsCount: Object.keys(VOCATIONS).length,
      itemsCount: Object.keys(ITEMS).length,
      monstersCount: Object.keys(MONSTER_TEMPLATES).length,
    });
  });

  return router;
}
