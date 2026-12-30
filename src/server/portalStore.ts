import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getDefaultAppearanceForVocation, type CharacterData, type SkillEntry, type VocationId } from '../shared/gameData.ts';
import {
  evaluateAchievements,
  type AccountRole,
  type AccountSecuritySettings,
  type AuditLogEntry,
  type CharacterPortalMeta,
  type GuildRank,
  type NewsArticle,
  type PortalGuild,
  type PublicAccount,
  type PublicCharacterProfile,
  type SupportTicket,
  type WorldServerConfig,
} from '../shared/portalTypes.ts';

import { getEnvironmentIdentity } from './envIdentity.ts';
import { CloudBackupService } from './cloudBackup.ts';
import { mergeCharacterRecordsPreservingProgress } from '../shared/accountMerge.ts';
import {
  computeManifestTotalSha256,
  parseJsonStrict,
  safeWriteJsonAtomic,
  verifyFileParsesAsJson,
} from './safePersistence.ts';
import { getLastCommercialSaveAt, isCommercialQuarantined } from './commercialStore.ts';
import { getLastExpansionSaveAt, isExpansionQuarantined } from './expansionStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const PORTAL_DATA_DIR = process.env.ER_DATA_DIR
  ? path.resolve(process.env.ER_DATA_DIR)
  : path.resolve(__dirname, '../../data');
const PORTAL_STATE_FILE = path.join(PORTAL_DATA_DIR, 'portal-state.json');
const PORTAL_AUDIT_FILE = path.join(PORTAL_DATA_DIR, 'audit-log.jsonl');
const AUTO_BACKUPS_DIR = path.join(PORTAL_DATA_DIR, 'auto-backups');
export const cloudBackupService = new CloudBackupService(PORTAL_DATA_DIR);

export type PersistenceMetricKey =
  | 'registrationFailures'
  | 'googleUidMismatches'
  | 'characterCreationFailures'
  | 'saveAckFailures'
  | 'staleSaveSeqRejections'
  | 'missingOwnershipLinksRepaired'
  | 'crossAccountClaimsBlocked'
  | 'syncFailures'
  | 'unexpectedGuestFallbacks'
  | 'emptyOverwriteBlocked'
  | 'backupFailures'
  | 'backupVerificationFailures'
  | 'corruptedSnapshotsRejected'
  | 'unauthorizedDeleteAttempts'
  | 'characterCountDrops';

export interface BackupFileChecksum {
  name: string;
  bytes: number;
  sha256: string;
}

export type BackupTier = 'frequent' | 'daily' | 'weekly';

export interface BackupManifest {
  version: 1;
  schemaVersion?: 2;
  backupId?: string;
  sourceDataVersion?: number;
  createdAt: number;
  isoTimestamp: string;
  label: string;
  tier: BackupTier;
  environmentId?: string;
  runtimeService?: string;
  backupPrefix?: string;
  firebaseProjectId: string;
  firestoreDatabaseId: string;
  nodeEnv: string;
  accountsCount: number;
  sessionsCount: number;
  totalSha256?: string;
  verificationStatus?: 'VERIFIED' | 'FAILED';
  recordCounts?: {
    accounts: number;
    characterMeta: number;
    sessions: number;
    orders: number;
    transactions: number;
    guilds: number;
    tickets: number;
    deletedCharacters: number;
    auditLogLines: number;
  };
  files: BackupFileChecksum[];
}

export interface CharacterTombstone {
  charId: string;
  accountId: string | null;
  deletedAt: number;
  deletedBy: string;
  reason: string;
  operationId: string;
  snapshot: CharacterData;
}

const persistenceCounters: Record<PersistenceMetricKey, number> = {
  registrationFailures: 0,
  googleUidMismatches: 0,
  characterCreationFailures: 0,
  saveAckFailures: 0,
  staleSaveSeqRejections: 0,
  missingOwnershipLinksRepaired: 0,
  crossAccountClaimsBlocked: 0,
  syncFailures: 0,
  unexpectedGuestFallbacks: 0,
  emptyOverwriteBlocked: 0,
  backupFailures: 0,
  backupVerificationFailures: 0,
  corruptedSnapshotsRejected: 0,
  unauthorizedDeleteAttempts: 0,
  characterCountDrops: 0,
};

const persistenceRecentEvents: { key: PersistenceMetricKey; timestamp: number; detail: string }[] = [];
let lastAutoBackupAt: number | null = null;
let lastAutoBackupVerified: boolean | null = null;
let lastSuccessfulPortalSaveAt: number | null = null;
let lastSuccessfulRestoreTestAt: number | null = null;
let lastKnownCharacterCount = 0;
let autoBackupCount = 0;
let portalQuarantinedWithoutRecovery = false;

export function trackCharacterCountSnapshot(currentCount: number, reason: string) {
  const clean = Math.max(0, Math.floor(currentCount));
  if (lastKnownCharacterCount > 0 && clean < lastKnownCharacterCount) {
    recordPersistenceEvent(
      'characterCountDrops',
      `Character count dropped from ${lastKnownCharacterCount} to ${clean} (${reason})`
    );
    appendAuditLog(
      'character_count_drop',
      'system',
      `Detected character count drop ${lastKnownCharacterCount} -> ${clean} (${reason})`,
      'security'
    );
  }
  if (clean > lastKnownCharacterCount) {
    lastKnownCharacterCount = clean;
  }
}

export function markRestoreTestSucceeded() {
  lastSuccessfulRestoreTestAt = Date.now();
}

function readPublicFirebaseIds(): { projectId: string; firestoreDatabaseId: string } {
  try {
    const cfgPath = path.resolve(__dirname, '../../firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
      };
      return {
        projectId: typeof parsed.projectId === 'string' ? parsed.projectId : 'unknown',
        firestoreDatabaseId: typeof parsed.firestoreDatabaseId === 'string' ? parsed.firestoreDatabaseId : 'unknown',
      };
    }
  } catch {
    // ignore
  }
  return { projectId: 'unknown', firestoreDatabaseId: 'unknown' };
}

function sha256Buffer(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export function recordPersistenceEvent(key: PersistenceMetricKey, detail: string) {
  persistenceCounters[key] = (persistenceCounters[key] || 0) + 1;
  persistenceRecentEvents.push({
    key,
    timestamp: Date.now(),
    detail: detail.slice(0, 220),
  });
  if (persistenceRecentEvents.length > 100) {
    persistenceRecentEvents.splice(0, persistenceRecentEvents.length - 100);
  }
}

export function verifyBackupSnapshot(snapshotDir: string): { ok: boolean; reason?: string; manifest?: BackupManifest } {
  try {
    const resolvedDir = path.resolve(snapshotDir);
    const manifestPath = path.join(resolvedDir, 'manifest.json');
    if (!fs.existsSync(manifestPath)) {
      return { ok: false, reason: 'missing_manifest' };
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as BackupManifest;
    if (!manifest || manifest.version !== 1 || !Array.isArray(manifest.files) || manifest.files.length === 0) {
      return { ok: false, reason: 'invalid_manifest' };
    }
    for (const file of manifest.files) {
      const safeName = path.basename(file.name);
      const resolved = path.resolve(resolvedDir, safeName);
      if (!resolved.startsWith(resolvedDir + path.sep) || !fs.existsSync(resolved)) {
        return { ok: false, reason: `missing_file:${file.name}` };
      }
      const buf = fs.readFileSync(resolved);
      if (buf.length !== file.bytes || sha256Buffer(buf) !== file.sha256) {
        return { ok: false, reason: `checksum_mismatch:${file.name}` };
      }
      if (safeName.endsWith('.json')) {
        if (!parseJsonStrict(buf.toString('utf8'))) {
          return { ok: false, reason: `invalid_json_object:${file.name}` };
        }
      } else if (safeName.endsWith('.jsonl')) {
        const lines = buf
          .toString('utf8')
          .split(/\r?\n/)
          .filter((l) => l.trim().length > 0);
        for (const line of lines) {
          JSON.parse(line);
        }
      }
    }
    if (manifest.totalSha256) {
      const expectedTotal = computeManifestTotalSha256(manifest.files);
      if (expectedTotal !== manifest.totalSha256) {
        return { ok: false, reason: 'manifest_total_checksum_mismatch' };
      }
    }
    return { ok: true, manifest };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : 'verify_error' };
  }
}

export function listBackupSnapshots(): { dir: string; name: string; tier: BackupTier; createdAt: number; verified: boolean }[] {
  const out: { dir: string; name: string; tier: BackupTier; createdAt: number; verified: boolean }[] = [];
  if (!fs.existsSync(AUTO_BACKUPS_DIR)) return out;
  for (const ent of fs.readdirSync(AUTO_BACKUPS_DIR, { withFileTypes: true })) {
    if (!ent.isDirectory() || ent.name.startsWith('.')) continue;
    const dir = path.join(AUTO_BACKUPS_DIR, ent.name);
    const v = verifyBackupSnapshot(dir);
    out.push({
      dir,
      name: ent.name,
      tier: v.manifest?.tier || (ent.name.includes('_daily') ? 'daily' : ent.name.includes('_weekly') ? 'weekly' : 'frequent'),
      createdAt: v.manifest?.createdAt || 0,
      verified: v.ok,
    });
  }
  return out.sort((a, b) => b.createdAt - a.createdAt || b.name.localeCompare(a.name));
}

export function findLatestVerifiedBackupFile(fileName: 'portal-state.json' | 'world-state.json'): string | null {
  for (const snap of listBackupSnapshots()) {
    if (!snap.verified) continue;
    const candidate = path.join(snap.dir, fileName);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function getPersistenceHealthSnapshot() {
  const snapshots = listBackupSnapshots();
  const backupsByTier = {
    frequent: snapshots.filter((s) => s.tier === 'frequent').length,
    daily: snapshots.filter((s) => s.tier === 'daily').length,
    weekly: snapshots.filter((s) => s.tier === 'weekly').length,
  };
  const integrityWarnings: string[] = [];
  if (persistenceCounters.emptyOverwriteBlocked > 0) integrityWarnings.push('empty_overwrite_blocked');
  if (persistenceCounters.backupFailures > 0) integrityWarnings.push('backup_failures_recorded');
  if (persistenceCounters.backupVerificationFailures > 0) integrityWarnings.push('backup_verification_failures_recorded');
  if (persistenceCounters.corruptedSnapshotsRejected > 0) integrityWarnings.push('corrupted_snapshots_rejected');
  if (persistenceCounters.saveAckFailures > 0) integrityWarnings.push('save_ack_failures_recorded');
  if (persistenceCounters.googleUidMismatches > 0) integrityWarnings.push('google_uid_mismatches_recorded');
  if (lastAutoBackupVerified === false) integrityWarnings.push('latest_backup_unverified');
  const envIdentity = getEnvironmentIdentity();
  const cloudStatus = cloudBackupService.getStatusSnapshot();
  if (envIdentity.mismatchWarnings.length > 0) {
    for (const w of envIdentity.mismatchWarnings) {
      if (!integrityWarnings.includes(w)) integrityWarnings.push(w);
    }
  }
  if (persistenceCounters.characterCountDrops > 0) {
    integrityWarnings.push('unexpected_character_count_decrease');
  }
  if (cloudStatus.status === 'access_denied') {
    integrityWarnings.push('cloud_backup_access_denied');
  }
  if (cloudStatus.pendingBackupUploads > 0) {
    integrityWarnings.push('cloud_backup_uploads_pending');
  }
  if (portalQuarantinedWithoutRecovery || isCommercialQuarantined() || isExpansionQuarantined()) {
    integrityWarnings.push('corrupt_store_quarantined_awaiting_recovery');
  }
  return {
    counters: { ...persistenceCounters },
    recentEvents: persistenceRecentEvents.slice(-30).reverse(),
    backupsAvailable: snapshots.length,
    verifiedBackupsCount: snapshots.filter((s) => s.verified).length,
    backupsByTier,
    autoBackupCount,
    lastAutoBackupAt,
    lastAutoBackupVerified,
    lastSuccessfulPortalSaveAt,
    lastSuccessfulCommercialSaveAt: getLastCommercialSaveAt(),
    lastSuccessfulExpansionSaveAt: getLastExpansionSaveAt(),
    lastSuccessfulRestoreTestAt: lastSuccessfulRestoreTestAt || cloudStatus.lastSuccessfulRestoreTestAt,
    softDeletedCharactersCount: deletedCharacters.size,
    retiredAccountsCount: retiredAccounts.size,
    accountAliasesCount: accountAliases.size,
    unexpectedCharacterCountDecreases: persistenceCounters.characterCountDrops,
    environmentId: envIdentity.environmentId,
    devSharedMismatchWarnings: envIdentity.mismatchWarnings,
    cloudBackup: cloudStatus,
    integrityWarnings,
  };
}

export function createAutomatedBackupSnapshot(
  label = 'scheduled',
  tier: BackupTier = 'frequent'
): { ok: boolean; verified: boolean; dir?: string; error?: string } {
  if (process.env.ER_DISABLE_AUTO_BACKUP === '1') {
    return { ok: false, verified: false, error: 'disabled' };
  }
  try {
    const safeLabel = label.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'auto';
    const safeTier: BackupTier = tier === 'daily' || tier === 'weekly' ? tier : 'frequent';
    const now = Date.now();
    const stamp = new Date(now).toISOString().replace(/[:.]/g, '-');
    const backupId = `bkp_${now.toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    const targetDir = path.join(AUTO_BACKUPS_DIR, `${stamp}_${safeTier}_${safeLabel}`);
    fs.mkdirSync(targetDir, { recursive: true });
    const files: BackupFileChecksum[] = [];
    let accountsCount = accounts.size;
    let characterMetaCount = characterMeta.size;
    let sessionsCount = 0;
    let ordersCount = 0;
    let transactionsCount = 0;
    let auditLogLines = 0;

    for (const fileName of [
      'portal-state.json',
      'world-state.json',
      'expansion_state.json',
      'commercial_state.json',
      'audit-log.jsonl',
    ]) {
      const src = path.join(PORTAL_DATA_DIR, fileName);
      if (!fs.existsSync(src)) continue;
      const buf = fs.readFileSync(src);
      if (fileName === 'portal-state.json') {
        const parsed = JSON.parse(buf.toString('utf8')) as {
          accounts?: Record<string, unknown>;
          characterMeta?: Record<string, unknown>;
        };
        accountsCount = parsed.accounts ? Object.keys(parsed.accounts).length : accountsCount;
        characterMetaCount = parsed.characterMeta ? Object.keys(parsed.characterMeta).length : characterMetaCount;
      } else if (fileName === 'world-state.json') {
        const parsed = JSON.parse(buf.toString('utf8')) as { sessions?: Record<string, unknown> };
        sessionsCount = parsed.sessions ? Object.keys(parsed.sessions).length : 0;
      } else if (fileName === 'commercial_state.json') {
        const parsed = JSON.parse(buf.toString('utf8')) as {
          orders?: unknown[];
          transactions?: unknown[];
        };
        ordersCount = Array.isArray(parsed.orders) ? parsed.orders.length : 0;
        transactionsCount = Array.isArray(parsed.transactions) ? parsed.transactions.length : 0;
      } else if (fileName === 'expansion_state.json') {
        JSON.parse(buf.toString('utf8'));
      } else if (fileName === 'audit-log.jsonl') {
        const lines = buf
          .toString('utf8')
          .split(/\r?\n/)
          .filter((l) => l.trim().length > 0);
        auditLogLines = lines.length;
      }
      fs.writeFileSync(path.join(targetDir, fileName), buf);
      files.push({ name: fileName, bytes: buf.length, sha256: sha256Buffer(buf) });
    }

    if (files.length === 0) {
      fs.rmSync(targetDir, { recursive: true, force: true });
      recordPersistenceEvent('backupFailures', `No source files available for ${safeLabel} backup`);
      return { ok: false, verified: false, error: 'no_source_files' };
    }

    const fb = readPublicFirebaseIds();
    const envIdentity = getEnvironmentIdentity();
    const totalSha256 = computeManifestTotalSha256(files);
    const manifest: BackupManifest = {
      version: 1,
      schemaVersion: 2,
      backupId,
      sourceDataVersion: 1,
      createdAt: now,
      isoTimestamp: new Date(now).toISOString(),
      label: safeLabel,
      tier: safeTier,
      environmentId: envIdentity.environmentId,
      runtimeService: envIdentity.runtimeService,
      backupPrefix: `${envIdentity.cloudBackupPrefix}/${safeTier}/${path.basename(targetDir)}`,
      firebaseProjectId: fb.projectId,
      firestoreDatabaseId: fb.firestoreDatabaseId,
      nodeEnv: envIdentity.nodeEnv,
      accountsCount,
      sessionsCount,
      totalSha256,
      verificationStatus: 'VERIFIED',
      recordCounts: {
        accounts: accountsCount,
        characterMeta: characterMetaCount,
        sessions: sessionsCount,
        orders: ordersCount,
        transactions: transactionsCount,
        guilds: guilds.size,
        tickets: tickets.size,
        deletedCharacters: deletedCharacters.size,
        auditLogLines,
      },
      files,
    };
    const manifestPath = path.join(targetDir, 'manifest.json');
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');

    const verification = verifyBackupSnapshot(targetDir);
    lastAutoBackupAt = now;
    lastAutoBackupVerified = verification.ok;
    autoBackupCount += 1;
    if (!verification.ok) {
      try {
        manifest.verificationStatus = 'FAILED';
        fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
      } catch {
        // ignore metadata update error
      }
      recordPersistenceEvent('backupVerificationFailures', `Backup verify failed: ${verification.reason}`);
      return { ok: false, verified: false, dir: targetDir, error: verification.reason };
    }

    // Tiered retention policy (never removes the last verified recoverable backup!)
    const maxByTier: Record<BackupTier, number> = { frequent: 10, daily: 7, weekly: 4 };
    const allSnaps = listBackupSnapshots();
    let remainingVerifiedCount = allSnaps.filter((s) => s.verified).length;
    const sameTier = allSnaps.filter((s) => s.tier === safeTier);
    const keepLimit = maxByTier[safeTier];
    for (let i = keepLimit; i < sameTier.length; i++) {
      if (allSnaps.length <= 1) break;
      const toRemove = sameTier[i];
      if (!toRemove || toRemove.dir === targetDir) continue;
      if (toRemove.verified && remainingVerifiedCount <= 1) continue;
      fs.rmSync(toRemove.dir, { recursive: true, force: true });
      if (toRemove.verified) remainingVerifiedCount -= 1;
    }
    cloudBackupService.enqueueSnapshot(targetDir, safeTier);
    return { ok: true, verified: true, dir: targetDir };
  } catch (err) {
    lastAutoBackupVerified = false;
    recordPersistenceEvent('backupFailures', `Backup error: ${err instanceof Error ? err.message : 'unknown'}`);
    return { ok: false, verified: false, error: err instanceof Error ? err.message : 'backup_error' };
  }
}

export function derivePermanentGoogleAccountId(googleUid: string): string {
  const hash = crypto.createHash('sha256').update(`er-google-v1:${googleUid.trim()}`).digest('hex').slice(0, 12);
  return `acc_g_${hash}`;
}

const FIREBASE_PROJECT_ID = 'turnkey-ego-tflln';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

// Server signing secret: uses env var if configured, else a persisted 0600 CSPRNG secret inside PORTAL_DATA_DIR
function resolveTokenSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16) {
    return process.env.SESSION_SECRET.trim();
  }
  const secretFile = path.join(PORTAL_DATA_DIR, '.session-secret');
  try {
    if (fs.existsSync(secretFile)) {
      const existing = fs.readFileSync(secretFile, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    fs.mkdirSync(PORTAL_DATA_DIR, { recursive: true });
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretFile, generated, { encoding: 'utf8', mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const TOKEN_SECRET = resolveTokenSecret();

export interface ServerAccountRecord {
  id: string;
  email: string;
  username: string;
  passwordHash: string | null;
  recoveryCodeHash: string | null;
  role: AccountRole;
  emailVerified: boolean;
  verifyCodeHash: string | null;
  verifyCodeExpiresAt: number | null;
  resetCodeHash?: string | null;
  resetCodeExpiresAt?: number | null;
  googleUid: string | null;
  legacyAccountIds?: string[];
  legacyGoogleUids?: string[];
  characterIds: string[];
  bannedUntil: number | null;
  banReason: string | null;
  createdAt: number;
  lastLoginAt: number | null;
  lastLoginIp: string | null;
  security: AccountSecuritySettings;
}

export interface RetiredAccountTombstone {
  retiredAccountId: string;
  canonicalAccountId: string;
  retiredAt: number;
  reason: string;
  operationId: string;
  transferredCharacterIds: string[];
  snapshot: ServerAccountRecord;
}

interface PersistedPortalState {
  version: 1;
  savedAt: number;
  accounts: Record<string, ServerAccountRecord>;
  characterMeta: Record<string, CharacterPortalMeta>;
  deletedCharacters?: Record<string, CharacterTombstone>;
  retiredAccounts?: Record<string, RetiredAccountTombstone>;
  accountAliases?: Record<string, string>;
  news: NewsArticle[];
  guilds: PortalGuild[];
  tickets: SupportTicket[];
  worldConfig: WorldServerConfig;
}

const DEFAULT_WORLD_CONFIG: WorldServerConfig = {
  worldName: 'Eldoria',
  maxCharactersPerAccount: 4,
  xpRate: 1,
  lootRate: 1.5,
  respawnRate: 1.5,
  dayNightCycleSeconds: 900,
  pvpMode: 'Open PvP',
  shipTravelFee: 100,
  motd: 'Welcome to Eternal Realms — Eldoria Citadel awaits brave knights, paladins, druids, and sorcerers.',
  registrationsOpen: true,
  maintenanceMode: false,
};

function createSeedNews(): NewsArticle[] {
  const now = Date.now();
  return [
    {
      id: 'news-food-and-saves',
      title: 'Tibia-Style Food Feeding, Visible Equipment & Robust Cloud Saves',
      category: 'Update',
      summary:
        'Health & mana regeneration now require an active fed state. Weapons, shields, and armor are fully visible on your hero, backed by verified cloud synchronization.',
      content:
        'Adventurers must now maintain their hunger bar by consuming bread, meat, fish, fruit, and mushrooms to sustain health and mana regeneration. Furthermore, all equipped weapons, shields, helmets, armor, and backpacks render visibly on your character in real-time, protected by robust monotonic save sequence safeguards and verified-email cloud synchronization.',
      author: 'Eldoria Council',
      publishedAt: now - 3_600_000 * 2,
      updatedAt: now - 3_600_000 * 2,
      pinned: true,
    },
    {
      id: 'news-launch-portal',
      title: 'Official Eternal Realms Account Portal & World Rankings Live',
      category: 'Update',
      summary:
        'Manage multiple characters from one unified account, track live Experience and Skill Highscores, inspect guilds, and launch straight into Eldoria Citadel.',
      content:
        'Adventurers can now register an official Eternal Realms account or link Google Sign-In to manage up to four characters on Eldoria. Public character profiles showcase live levels, skills including Fist Fighting, equipped gear, guild rank, and earned achievements directly from the authoritative game server.',
      author: 'Eldoria Council',
      publishedAt: now - 3_600_000 * 6,
      updatedAt: now - 3_600_000 * 6,
      pinned: false,
    },
    {
      id: 'news-persistent-equipment',
      title: '3D Equipment Craftsmanship, Backpacks & Verified Player Trading',
      category: 'Patch Notes',
      summary:
        'Distinct 3D swords, axes, clubs, bows, armor tiers, and visible backpacks now persist across server restarts alongside secure locked trading.',
      content:
        'Every weapon and armor tier renders directly on heroes in 3D. Backpacks expand your carrying grid up to 24 slots, gold and items dropped in battle remain in the world with rarity-scaled lifetimes, and the locked two-party trade window protects every exchange.',
      author: 'Forgemaster Kaelen',
      publishedAt: now - 86_400_000 * 2,
      updatedAt: now - 86_400_000 * 2,
      pinned: false,
    },
    {
      id: 'news-embercrag-depths',
      title: 'Expedition Notice: Ignis Elder Wyrm & Archlich Malakor Spawns',
      category: 'World Event',
      summary:
        'High-level parties are venturing into Ashen Necropolis and beneath Ember Span to claim Dragon Armor, Legendary Sword, and Mastermind Shields.',
      content:
        'Venture west from Eldoria Citadel to confront Archlich Malakor in Ashen Necropolis (Lv. 15+) or cross Ember Span south into subterranean Embercrag Cavern (Lv. 20+) where the Ignis Elder Wyrm guards epic and legendary relics. Carry Temple Blessings to reduce death penalties.',
      author: 'Master Aldric',
      publishedAt: now - 86_400_000 * 5,
      updatedAt: now - 86_400_000 * 5,
      pinned: false,
    },
  ];
}

// In-memory store
const accounts = new Map<string, ServerAccountRecord>();
const characterMeta = new Map<string, CharacterPortalMeta>();
const deletedCharacters = new Map<string, CharacterTombstone>();
const retiredAccounts = new Map<string, RetiredAccountTombstone>();
const accountAliases = new Map<string, string>();
let newsList: NewsArticle[] = [];
const guilds = new Map<string, PortalGuild>();
const tickets = new Map<string, SupportTicket>();
let worldConfig: WorldServerConfig = { ...DEFAULT_WORLD_CONFIG };

// Sliding-window rate limiter store (IP -> timestamps)
const rateBuckets = new Map<string, number[]>();
const failedLogins = new Map<string, { count: number; lockUntil: number; lastAttemptAt: number }>();
const auditLogBuffer: AuditLogEntry[] = [];

export const OWNER_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'mohamedbazan76@gmail.com').trim().toLowerCase();

const adminNotifyCooldowns = new Map<string, number>();

export function maskAccountIdentifier(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return 'unknown';
  if (s.includes('@')) {
    const [local, domain] = s.split('@');
    const safeLocal =
      local.length <= 2
        ? `${local[0] || '*'}***`
        : `${local.slice(0, 2)}***${local.slice(-1)}`;
    return `${safeLocal}@${domain || '***'}`.slice(0, 64);
  }
  if (s.startsWith('guest_')) {
    const suffix = s.slice(6);
    if (suffix.length <= 4) return `guest_${suffix[0] || '*'}***`;
    return `guest_${suffix.slice(0, 2)}***${suffix.slice(-2)}`;
  }
  if (s.length <= 4) return `${s[0]}***`;
  return `${s.slice(0, 2)}***${s.slice(-2)}`.slice(0, 64);
}

export function appendAuditLog(
  event: string,
  actor: string,
  detail: string,
  severity: AuditLogEntry['severity'] = 'info',
  meta?: Partial<Pick<AuditLogEntry, 'category' | 'loginMethod' | 'isNewAccount' | 'isAdminNotification' | 'maskedAccount'>>
): AuditLogEntry {
  const entry: AuditLogEntry = {
    id: `aud_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    timestamp: Date.now(),
    event: event.slice(0, 64),
    actor: actor.slice(0, 80),
    detail: detail.slice(0, 320),
    severity,
    ...(meta?.category ? { category: meta.category.slice(0, 40) } : {}),
    ...(meta?.loginMethod ? { loginMethod: meta.loginMethod.slice(0, 32) } : {}),
    ...(typeof meta?.isNewAccount === 'boolean' ? { isNewAccount: meta.isNewAccount } : {}),
    ...(typeof meta?.isAdminNotification === 'boolean'
      ? { isAdminNotification: meta.isAdminNotification }
      : {}),
    ...(meta?.maskedAccount ? { maskedAccount: meta.maskedAccount.slice(0, 64) } : {}),
  };
  auditLogBuffer.push(entry);
  if (auditLogBuffer.length > 500) {
    auditLogBuffer.splice(0, auditLogBuffer.length - 500);
  }
  try {
    fs.mkdirSync(PORTAL_DATA_DIR, { recursive: true });
    fs.appendFileSync(PORTAL_AUDIT_FILE, `${JSON.stringify(entry)}\n`, 'utf8');
  } catch {
    // Non-fatal audit write failure
  }
  return entry;
}

export function recordAdminPlayerNotification(params: {
  event:
    | 'new_account_alert'
    | 'player_login_alert'
    | 'new_guest_alert'
    | 'new_character_alert'
    | 'new_character_join_alert'
    | 'game_session_login_alert';
  identifier: string;
  loginMethod: string;
  isNewAccount: boolean;
  isAdmin?: boolean;
  detail: string;
  dedupeKey?: string;
  cooldownMs?: number;
}): AuditLogEntry | null {
  // Never emit non-admin login alerts for the owner/admin account
  if (
    params.isAdmin &&
    (params.event === 'player_login_alert' || params.event === 'game_session_login_alert')
  ) {
    return null;
  }
  const now = Date.now();
  const cooldownMs = params.cooldownMs ?? 30_000;
  const key = `${params.event}:${params.dedupeKey || params.identifier}`;
  const prev = adminNotifyCooldowns.get(key) ?? 0;
  if (cooldownMs > 0 && now - prev < cooldownMs) {
    return null;
  }
  adminNotifyCooldowns.set(key, now);
  if (adminNotifyCooldowns.size > 1500) {
    const cutoff = now - 5 * 60_000;
    for (const [k, ts] of adminNotifyCooldowns.entries()) {
      if (ts < cutoff) adminNotifyCooldowns.delete(k);
    }
  }
  const masked = maskAccountIdentifier(params.identifier);
  return appendAuditLog(params.event, masked, params.detail, 'info', {
    category: 'player_activity',
    loginMethod: params.loginMethod,
    isNewAccount: params.isNewAccount,
    isAdminNotification: true,
    maskedAccount: masked,
  });
}

export function clearAdminNotificationCooldowns(): void {
  adminNotifyCooldowns.clear();
}

export function getAdminPlayerNotificationSummary(now = Date.now()): {
  newAccountsToday: number;
  nonAdminLoginsToday: number;
  guestCreatesToday: number;
  totalAlertsToday: number;
  recentAlerts: AuditLogEntry[];
} {
  const startOfUtcDay = new Date(now);
  startOfUtcDay.setUTCHours(0, 0, 0, 0);
  const cutoff = startOfUtcDay.getTime();
  let newAccountsToday = 0;
  let nonAdminLoginsToday = 0;
  let guestCreatesToday = 0;
  let totalAlertsToday = 0;
  const recentAlerts: AuditLogEntry[] = [];
  for (let i = auditLogBuffer.length - 1; i >= 0; i -= 1) {
    const e = auditLogBuffer[i];
    if (!e.isAdminNotification) continue;
    if (recentAlerts.length < 12) {
      recentAlerts.push(e);
    }
    if (e.timestamp >= cutoff) {
      totalAlertsToday += 1;
      if (e.event === 'new_account_alert') newAccountsToday += 1;
      else if (e.event === 'new_guest_alert') guestCreatesToday += 1;
      else if (e.event === 'player_login_alert' || e.event === 'game_session_login_alert') {
        nonAdminLoginsToday += 1;
      }
    }
  }
  return {
    newAccountsToday,
    nonAdminLoginsToday,
    guestCreatesToday,
    totalAlertsToday,
    recentAlerts,
  };
}

export function listAuditLogs(limit = 100): AuditLogEntry[] {
  const safeLimit = Math.max(1, Math.min(300, Math.floor(limit)));
  return auditLogBuffer.slice(-safeLimit).reverse();
}

export function checkAccountLoginLock(email: string): { locked: boolean; retryAfterSec: number } {
  const norm = email.trim().toLowerCase();
  const st = failedLogins.get(norm);
  if (!st) return { locked: false, retryAfterSec: 0 };
  const now = Date.now();
  if (st.lockUntil > now) {
    return { locked: true, retryAfterSec: Math.ceil((st.lockUntil - now) / 1000) };
  }
  if (now - st.lastAttemptAt > 15 * 60_000) {
    failedLogins.delete(norm);
  }
  return { locked: false, retryAfterSec: 0 };
}

export function recordFailedLogin(email: string): {
  locked: boolean;
  remainingAttempts: number;
  retryAfterSec: number;
} {
  const norm = email.trim().toLowerCase();
  const now = Date.now();
  const prev = failedLogins.get(norm);
  const count = !prev || now - prev.lastAttemptAt > 15 * 60_000 ? 1 : prev.count + 1;
  const maxAttempts = 5;
  if (count >= maxAttempts) {
    const lockUntil = now + 5 * 60_000;
    failedLogins.set(norm, { count, lockUntil, lastAttemptAt: now });
    return { locked: true, remainingAttempts: 0, retryAfterSec: 300 };
  }
  failedLogins.set(norm, { count, lockUntil: 0, lastAttemptAt: now });
  return { locked: false, remainingAttempts: maxAttempts - count, retryAfterSec: 0 };
}

export function clearFailedLogins(email: string) {
  failedLogins.delete(email.trim().toLowerCase());
}

export function checkRateLimit(bucketKey: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const cutoff = now - windowMs;
  const arr = rateBuckets.get(bucketKey) || [];
  const pruned = arr.filter((t) => t > cutoff);
  if (pruned.length >= maxRequests) {
    rateBuckets.set(bucketKey, pruned);
    return false;
  }
  pruned.push(now);
  rateBuckets.set(bucketKey, pruned);
  if (rateBuckets.size > 4000) {
    for (const [k, v] of rateBuckets.entries()) {
      if (v.length === 0 || v[v.length - 1] <= cutoff) {
        rateBuckets.delete(k);
      }
    }
  }
  return true;
}

// Scrypt password hashing & constant-time verification
export function hashSecret(raw: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(raw, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifySecret(raw: string, stored: string | null | undefined): boolean {
  if (!stored || !stored.includes(':')) return false;
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(raw, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export interface AuthTokenPayload {
  sub: string; // accountId
  role: AccountRole;
  iat: number;
  exp: number;
}

export function issueAuthToken(account: ServerAccountRecord, ttlMs = 7 * 24 * 3600 * 1000): string {
  const now = Date.now();
  const payload: AuthTokenPayload = {
    sub: account.id,
    role: account.role,
    iat: now,
    exp: now + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest('base64url');
  return `er1.${encoded}.${sig}`;
}

export function verifyAuthToken(token: string | null | undefined): ServerAccountRecord | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'er1') return null;
  const [, encoded, sig] = parts;
  if (!encoded || !sig) return null;
  try {
    const expectedSig = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest();
    const actualSig = Buffer.from(sig, 'base64url');
    if (expectedSig.length !== actualSig.length || !crypto.timingSafeEqual(expectedSig, actualSig)) {
      return null;
    }
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AuthTokenPayload;
    if (!payload.sub || typeof payload.exp !== 'number' || payload.exp < Date.now()) {
      return null;
    }
    const acc = getAccountById(payload.sub);
    if (!acc) return null;
    return acc;
  } catch {
    return null;
  }
}

// Cryptographic Firebase Google ID Token verification using Google's x509 certs (no firebase-admin IAM required)
let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGoogleCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && cachedCerts.expiresAt > now) {
    return cachedCerts.certs;
  }
  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Unable to fetch Google token verification certificates (${res.status}).`);
  }
  const certs = (await res.json()) as Record<string, string>;
  const cc = res.headers.get('cache-control') || '';
  const match = cc.match(/max-age=(\d+)/i);
  const maxAgeMs = match ? Math.max(60, Number(match[1])) * 1000 : 300_000;
  cachedCerts = { certs, expiresAt: now + maxAgeMs };
  return certs;
}

export interface VerifiedFirebaseClaims {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  signInProvider?: string;
}

export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseClaims> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported Firebase token header.');
  }
  const certs = await getGoogleCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Unknown Google signing key.');
  }
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const validSig = verifier.verify(certPem, Buffer.from(sigB64, 'base64url'));
  if (!validSig) {
    throw new Error('Invalid Firebase ID token signature.');
  }
  const claims = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as Record<string, unknown>;
  const nowSec = Math.floor(Date.now() / 1000);
  if (claims.aud !== FIREBASE_PROJECT_ID) {
    throw new Error('Token audience mismatch.');
  }
  if (claims.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    throw new Error('Token issuer mismatch.');
  }
  if (typeof claims.exp !== 'number' || claims.exp <= nowSec) {
    throw new Error('Firebase token expired.');
  }
  if (typeof claims.iat !== 'number' || claims.iat > nowSec + 300) {
    throw new Error('Firebase token issued in future.');
  }
  const uid = String(claims.sub || claims.user_id || '').trim();
  const email = String(claims.email || '').trim().toLowerCase();
  if (!uid || !email) {
    throw new Error('Token missing subject or email.');
  }
  const fbClaims =
    claims.firebase && typeof claims.firebase === 'object'
      ? (claims.firebase as Record<string, unknown>)
      : null;
  const signInProvider =
    fbClaims && typeof fbClaims.sign_in_provider === 'string'
      ? fbClaims.sign_in_provider
      : undefined;
  return {
    uid,
    email,
    emailVerified: Boolean(claims.email_verified),
    name: String(claims.name || email.split('@')[0] || 'Adventurer').slice(0, 28),
    signInProvider,
  };
}

let portalPersistTimer: NodeJS.Timeout | null = null;
let portalDirty = false;
let portalAsyncFlushPromise: Promise<void> | null = null;
let portalAsyncRerun = false;
const PORTAL_BACKUP_FILE = `${PORTAL_STATE_FILE}.bak`;

function buildPortalSnapshotPayload(): PersistedPortalState {
  return {
    version: 1,
    savedAt: Date.now(),
    accounts: Object.fromEntries(accounts.entries()),
    characterMeta: Object.fromEntries(characterMeta.entries()),
    deletedCharacters: Object.fromEntries(deletedCharacters.entries()),
    retiredAccounts: Object.fromEntries(retiredAccounts.entries()),
    accountAliases: Object.fromEntries(accountAliases.entries()),
    news: newsList,
    guilds: Array.from(guilds.values()),
    tickets: Array.from(tickets.values()),
    worldConfig,
  };
}

function wouldOverwriteNonEmptyPortalWithEmpty(): boolean {
  if (accounts.size > 0) return false;
  if (portalQuarantinedWithoutRecovery) return true;
  try {
    if (!fs.existsSync(PORTAL_STATE_FILE)) return false;
    const raw = fs.readFileSync(PORTAL_STATE_FILE, 'utf8');
    if (!raw.trim()) return false;
    const parsed = JSON.parse(raw) as Partial<PersistedPortalState>;
    const existingCount = parsed.accounts && typeof parsed.accounts === 'object' ? Object.keys(parsed.accounts).length : 0;
    return existingCount > 0;
  } catch {
    return true;
  }
}

export function flushPortalStateSync(force = false): boolean {
  if (!force && !portalDirty && fs.existsSync(PORTAL_STATE_FILE)) return true;
  if (portalPersistTimer) {
    clearTimeout(portalPersistTimer);
    portalPersistTimer = null;
  }
  const payload = buildPortalSnapshotPayload();
  const res = safeWriteJsonAtomic<PersistedPortalState>({
    filePath: PORTAL_STATE_FILE,
    backupPath: PORTAL_BACKUP_FILE,
    payload,
    forceWrite: force,
    quarantinedWithoutRecovery: portalQuarantinedWithoutRecovery,
    isExistingNonEmpty: (ex) => Boolean(ex.accounts && Object.keys(ex.accounts).length > 0),
    isIncomingEmpty: (inc) => Object.keys(inc.accounts || {}).length === 0,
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
    portalDirty = false;
    lastSuccessfulPortalSaveAt = payload.savedAt;
    if (accounts.size > 0) portalQuarantinedWithoutRecovery = false;
    return true;
  }
  if (res.reason === 'write_failed' || res.reason === 'tmp_size_mismatch' || res.reason === 'serialize_failed') {
    portalDirty = true;
  }
  return false;
}

export async function flushPortalStateAsync(force = false): Promise<void> {
  if (!force && !portalDirty && fs.existsSync(PORTAL_STATE_FILE)) return;
  if (portalPersistTimer) {
    clearTimeout(portalPersistTimer);
    portalPersistTimer = null;
  }
  if (wouldOverwriteNonEmptyPortalWithEmpty()) {
    recordPersistenceEvent('emptyOverwriteBlocked', 'Blocked async overwrite of non-empty/quarantined portal-state.json with 0 accounts');
    return;
  }
  if (portalAsyncFlushPromise) {
    portalAsyncRerun = true;
    return portalAsyncFlushPromise;
  }
  portalAsyncFlushPromise = (async () => {
    try {
      do {
        portalAsyncRerun = false;
        const payload = buildPortalSnapshotPayload();
        const serialized = JSON.stringify(payload);
        if (!parseJsonStrict(serialized)) {
          throw new Error('serialized_portal_json_invalid');
        }
        if (!force && fs.existsSync(PORTAL_STATE_FILE)) {
          try {
            const diskParsed = parseJsonStrict<Partial<PersistedPortalState>>(
              await fs.promises.readFile(PORTAL_STATE_FILE, 'utf8')
            );
            if (diskParsed && typeof diskParsed.savedAt === 'number' && diskParsed.savedAt > payload.savedAt) {
              recordPersistenceEvent('staleSaveSeqRejections', `Blocked stale async portal-state write (${payload.savedAt} < ${diskParsed.savedAt})`);
              return;
            }
          } catch {
            if (Object.keys(payload.accounts).length === 0) {
              recordPersistenceEvent('emptyOverwriteBlocked', 'Blocked async empty write over unreadable portal-state.json');
              return;
            }
          }
        }
        portalDirty = false;
        await fs.promises.mkdir(PORTAL_DATA_DIR, { recursive: true });
        const tmp = `${PORTAL_STATE_FILE}.async.tmp`;
        const expectedBytes = Buffer.byteLength(serialized, 'utf8');
        await fs.promises.writeFile(tmp, serialized, 'utf8');
        const st = await fs.promises.stat(tmp);
        if (st.size !== expectedBytes) {
          await fs.promises.unlink(tmp).catch(() => undefined);
          throw new Error('portal_tmp_size_mismatch');
        }
        if (verifyFileParsesAsJson(PORTAL_STATE_FILE)) {
          try {
            await fs.promises.copyFile(PORTAL_STATE_FILE, PORTAL_BACKUP_FILE);
          } catch {
            // ignore if backup copy fails
          }
        }
        await fs.promises.rename(tmp, PORTAL_STATE_FILE);
        lastSuccessfulPortalSaveAt = payload.savedAt;
        if (accounts.size > 0) portalQuarantinedWithoutRecovery = false;
      } while (portalAsyncRerun || portalDirty);
    } catch (err) {
      portalDirty = true;
      recordPersistenceEvent('saveAckFailures', `portal-state async flush error: ${err instanceof Error ? err.message : 'unknown'}`);
      console.error('Failed to persist portal state (async):', err);
    } finally {
      portalAsyncFlushPromise = null;
    }
  })();
  return portalAsyncFlushPromise;
}

export function schedulePortalPersist() {
  portalDirty = true;
  if (portalPersistTimer) return;
  portalPersistTimer = setTimeout(() => {
    portalPersistTimer = null;
    void flushPortalStateAsync();
  }, 350);
}

export function loadPortalStateSync() {
  const tryReadFile = (filePath: string): Partial<PersistedPortalState> | null => {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw || !raw.trim()) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedPortalState>;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  };

  try {
    let parsed: Partial<PersistedPortalState> | null = null;
    let primaryCorrupted = false;
    try {
      parsed = tryReadFile(PORTAL_STATE_FILE);
    } catch (primaryErr) {
      primaryCorrupted = true;
      recordPersistenceEvent('corruptedSnapshotsRejected', 'Primary portal-state.json unreadable JSON');
      console.error('Primary portal-state.json unreadable, attempting .bak recovery:', primaryErr);
    }
    if (!parsed && fs.existsSync(PORTAL_BACKUP_FILE)) {
      try {
        parsed = tryReadFile(PORTAL_BACKUP_FILE);
        if (parsed) {
          console.warn('Recovered portal state from portal-state.json.bak');
        }
      } catch (bakErr) {
        recordPersistenceEvent('corruptedSnapshotsRejected', 'Backup portal-state.json.bak unreadable JSON');
        console.error('Backup portal-state.json.bak unreadable:', bakErr);
      }
    }
    if (!parsed) {
      const verifiedBackup = findLatestVerifiedBackupFile('portal-state.json');
      if (verifiedBackup) {
        try {
          parsed = tryReadFile(verifiedBackup);
          if (parsed) {
            console.warn(`Recovered portal state from verified snapshot: ${verifiedBackup}`);
          }
        } catch {
          recordPersistenceEvent('corruptedSnapshotsRejected', 'Verified snapshot portal-state.json unreadable');
        }
      }
    }
    if (!parsed) {
      if (primaryCorrupted) {
        // NEVER overwrite a corrupted primary file with an empty seed state!
        portalQuarantinedWithoutRecovery = true;
        const quarantinePath = `${PORTAL_STATE_FILE}.corrupt.${Date.now()}`;
        try {
          fs.copyFileSync(PORTAL_STATE_FILE, quarantinePath);
        } catch {
          // ignore
        }
        newsList = createSeedNews();
        worldConfig = { ...DEFAULT_WORLD_CONFIG };
        console.error(`Quarantined corrupt portal-state.json to ${quarantinePath}; refusing empty overwrite.`);
        return;
      }
      portalQuarantinedWithoutRecovery = false;
      newsList = createSeedNews();
      worldConfig = { ...DEFAULT_WORLD_CONFIG };
      portalDirty = true;
      flushPortalStateSync(true);
      return;
    }
    portalQuarantinedWithoutRecovery = false;
    if (parsed.deletedCharacters && typeof parsed.deletedCharacters === 'object') {
      for (const [cid, tomb] of Object.entries(parsed.deletedCharacters)) {
        if (!tomb || typeof tomb !== 'object' || !tomb.snapshot) continue;
        deletedCharacters.set(cid, tomb);
      }
    }
    if (parsed.retiredAccounts && typeof parsed.retiredAccounts === 'object') {
      for (const [aid, tomb] of Object.entries(parsed.retiredAccounts)) {
        if (!tomb || typeof tomb !== 'object' || !tomb.snapshot) continue;
        retiredAccounts.set(aid, tomb);
      }
    }
    if (parsed.accountAliases && typeof parsed.accountAliases === 'object') {
      for (const [oldId, canonId] of Object.entries(parsed.accountAliases)) {
        if (typeof oldId === 'string' && typeof canonId === 'string' && oldId && canonId && oldId !== canonId) {
          accountAliases.set(oldId, canonId);
        }
      }
    }
    if (parsed.accounts && typeof parsed.accounts === 'object') {
      for (const [id, acc] of Object.entries(parsed.accounts)) {
        if (!acc || typeof acc !== 'object') continue;
        accounts.set(id, {
          ...acc,
          characterIds: Array.isArray(acc.characterIds) ? acc.characterIds : [],
          legacyAccountIds: Array.isArray(acc.legacyAccountIds) ? acc.legacyAccountIds : [],
          legacyGoogleUids: Array.isArray(acc.legacyGoogleUids) ? acc.legacyGoogleUids : [],
          security: acc.security || {
            loginAlerts: true,
            recoveryHintSet: Boolean(acc.recoveryCodeHash),
            lastPasswordChangeAt: null,
          },
        });
      }
    }
    consolidateDuplicateVerifiedAccounts();
    if (parsed.characterMeta && typeof parsed.characterMeta === 'object') {
      for (const [cid, meta] of Object.entries(parsed.characterMeta)) {
        if (!meta || typeof meta !== 'object') continue;
        characterMeta.set(cid, {
          accountId: meta.accountId ?? null,
          createdAt: Number(meta.createdAt || Date.now()),
          lastLoginAt: Number(meta.lastLoginAt || Date.now()),
          fist:
            meta.fist && typeof meta.fist.level === 'number'
              ? { level: Math.max(10, Math.floor(meta.fist.level)), progress: Number(meta.fist.progress || 0) }
              : { level: 10, progress: 0 },
          deaths: typeof meta.deaths === 'number' && Number.isFinite(meta.deaths) ? Math.max(0, Math.floor(meta.deaths)) : 0,
          monstersKilled:
            typeof meta.monstersKilled === 'number' && Number.isFinite(meta.monstersKilled)
              ? Math.max(0, Math.floor(meta.monstersKilled))
              : 0,
          lastDeathAt: typeof meta.lastDeathAt === 'number' ? meta.lastDeathAt : null,
          lastKiller: typeof meta.lastKiller === 'string' ? meta.lastKiller : null,
          banReason: meta.banReason ?? null,
          bannedUntil: meta.bannedUntil ?? null,
        });
      }
    }
    newsList = Array.isArray(parsed.news) && parsed.news.length > 0 ? parsed.news : createSeedNews();
    if (Array.isArray(parsed.guilds)) {
      for (const g of parsed.guilds) {
        if (g && typeof g.id === 'string') {
          guilds.set(g.id, {
            ...g,
            members: Array.isArray(g.members) ? g.members : [],
            invites: Array.isArray(g.invites) ? g.invites : [],
          });
        }
      }
    }
    if (Array.isArray(parsed.tickets)) {
      for (const t of parsed.tickets) {
        if (t && typeof t.id === 'string') tickets.set(t.id, t);
      }
    }
    if (parsed.worldConfig && typeof parsed.worldConfig === 'object') {
      worldConfig = { ...DEFAULT_WORLD_CONFIG, ...parsed.worldConfig };
      if (typeof worldConfig.respawnRate !== 'number' || !Number.isFinite(worldConfig.respawnRate)) {
        worldConfig.respawnRate = DEFAULT_WORLD_CONFIG.respawnRate;
      }
      if (typeof worldConfig.dayNightCycleSeconds !== 'number' || !Number.isFinite(worldConfig.dayNightCycleSeconds)) {
        worldConfig.dayNightCycleSeconds = DEFAULT_WORLD_CONFIG.dayNightCycleSeconds;
      } else {
        worldConfig.dayNightCycleSeconds = Math.round(Math.max(600, Math.min(1200, worldConfig.dayNightCycleSeconds)));
      }
      if (!('respawnRate' in parsed.worldConfig) && (worldConfig.lootRate === 1 || worldConfig.lootRate === 2)) {
        worldConfig.lootRate = DEFAULT_WORLD_CONFIG.lootRate;
      }
      if (worldConfig.pvpMode === 'Optional PvP') {
        worldConfig.pvpMode = 'Open PvP';
      }
    }
    if (fs.existsSync(PORTAL_AUDIT_FILE)) {
      const lines = fs.readFileSync(PORTAL_AUDIT_FILE, 'utf8').split('\n').filter(Boolean).slice(-500);
      for (const ln of lines) {
        try {
          const parsedLog = JSON.parse(ln) as AuditLogEntry;
          if (parsedLog && typeof parsedLog.id === 'string') auditLogBuffer.push(parsedLog);
        } catch {
          // ignore malformed audit line
        }
      }
    }
  } catch (err) {
    console.error('Failed to load portal state (starting fresh):', err);
    newsList = createSeedNews();
  }
}

export function getWorldConfig(): WorldServerConfig {
  return { ...worldConfig };
}

export function updateWorldConfig(patch: Partial<WorldServerConfig>): WorldServerConfig {
  if (typeof patch.worldName === 'string' && patch.worldName.trim().length >= 2) {
    worldConfig.worldName = patch.worldName.trim().slice(0, 32);
  }
  if (typeof patch.maxCharactersPerAccount === 'number' && Number.isFinite(patch.maxCharactersPerAccount)) {
    worldConfig.maxCharactersPerAccount = Math.max(1, Math.min(12, Math.floor(patch.maxCharactersPerAccount)));
  }
  if (typeof patch.xpRate === 'number' && Number.isFinite(patch.xpRate)) {
    worldConfig.xpRate = Math.max(0.5, Math.min(10, Number(patch.xpRate.toFixed(2))));
  }
  if (typeof patch.lootRate === 'number' && Number.isFinite(patch.lootRate)) {
    worldConfig.lootRate = Math.max(0.5, Math.min(5, Number(patch.lootRate.toFixed(2))));
  }
  if (typeof patch.respawnRate === 'number' && Number.isFinite(patch.respawnRate)) {
    worldConfig.respawnRate = Math.max(0.5, Math.min(5, Number(patch.respawnRate.toFixed(2))));
  }
  if (typeof patch.dayNightCycleSeconds === 'number' && Number.isFinite(patch.dayNightCycleSeconds)) {
    worldConfig.dayNightCycleSeconds = Math.round(Math.max(600, Math.min(1200, patch.dayNightCycleSeconds)));
  }
  if (
    patch.pvpMode === 'Optional PvP' ||
    patch.pvpMode === 'Open PvP' ||
    patch.pvpMode === 'Hardcore PvP'
  ) {
    worldConfig.pvpMode = patch.pvpMode;
  }
  if (typeof patch.shipTravelFee === 'number' && Number.isFinite(patch.shipTravelFee)) {
    worldConfig.shipTravelFee = Math.max(0, Math.min(50000, Math.floor(patch.shipTravelFee)));
  }
  if (typeof patch.motd === 'string') {
    worldConfig.motd = patch.motd.trim().slice(0, 260);
  }
  if (typeof patch.registrationsOpen === 'boolean') {
    worldConfig.registrationsOpen = patch.registrationsOpen;
  }
  if (typeof patch.maintenanceMode === 'boolean') {
    worldConfig.maintenanceMode = patch.maintenanceMode;
  }
  schedulePortalPersist();
  return { ...worldConfig };
}

export function toPublicAccount(acc: ServerAccountRecord): PublicAccount {
  return {
    id: acc.id,
    email: acc.email,
    username: acc.username,
    role: acc.role,
    emailVerified: acc.emailVerified,
    googleLinked: Boolean(acc.googleUid),
    maxCharacters: worldConfig.maxCharactersPerAccount,
    createdAt: acc.createdAt,
    lastLoginAt: acc.lastLoginAt,
    lastLoginIp: acc.lastLoginIp,
    bannedUntil: acc.bannedUntil,
    banReason: acc.banReason,
    security: { ...acc.security },
  };
}

export function resolveCanonicalAccountId(idOrAlias: string): string {
  let curr = idOrAlias;
  const visited = new Set<string>();
  for (let i = 0; i < 10; i++) {
    if (accounts.has(curr)) return curr;
    const next = accountAliases.get(curr);
    if (!next || visited.has(next)) break;
    visited.add(curr);
    curr = next;
  }
  return curr;
}

export function getAllAliasIdsForCanonical(idOrAlias: string): string[] {
  const canonicalId = resolveCanonicalAccountId(idOrAlias);
  const out = new Set<string>();
  if (idOrAlias) out.add(idOrAlias);
  if (canonicalId) out.add(canonicalId);
  const acc = accounts.get(canonicalId);
  if (acc) {
    if (acc.googleUid) out.add(acc.googleUid);
    if (Array.isArray(acc.legacyAccountIds)) {
      for (const lid of acc.legacyAccountIds) if (lid) out.add(lid);
    }
    if (Array.isArray(acc.legacyGoogleUids)) {
      for (const lg of acc.legacyGoogleUids) if (lg) out.add(lg);
    }
  }
  for (const [aliasKey] of accountAliases.entries()) {
    if (resolveCanonicalAccountId(aliasKey) === canonicalId) {
      out.add(aliasKey);
    }
  }
  return Array.from(out);
}

export function getAllAccounts(): ServerAccountRecord[] {
  return Array.from(accounts.values());
}

export function getAccountById(id: string): ServerAccountRecord | undefined {
  const direct = accounts.get(id);
  if (direct) return direct;
  const canonicalId = resolveCanonicalAccountId(id);
  return accounts.get(canonicalId);
}

export function findAccountByEmail(email: string): ServerAccountRecord | undefined {
  const norm = email.trim().toLowerCase();
  for (const acc of accounts.values()) {
    if (acc.email === norm) return acc;
  }
  return undefined;
}

export function findAccountByUsername(username: string): ServerAccountRecord | undefined {
  const norm = username.trim().toLowerCase();
  for (const acc of accounts.values()) {
    if (acc.username.trim().toLowerCase() === norm) return acc;
  }
  return undefined;
}

export function findAccountByGoogleUid(googleUid: string): ServerAccountRecord | undefined {
  for (const acc of accounts.values()) {
    if (acc.googleUid === googleUid) return acc;
  }
  for (const acc of accounts.values()) {
    if (Array.isArray(acc.legacyGoogleUids) && acc.legacyGoogleUids.includes(googleUid)) {
      return acc;
    }
  }
  return undefined;
}

export function listRetiredAccountTombstones(): Omit<RetiredAccountTombstone, 'snapshot'>[] {
  return Array.from(retiredAccounts.values())
    .sort((a, b) => b.retiredAt - a.retiredAt)
    .map(({ snapshot: _snap, ...rest }) => rest);
}

export function getAccountAliasesSnapshot(): Record<string, string> {
  return Object.fromEntries(accountAliases.entries());
}

export function consolidateAccountIntoCanonical(params: {
  sourceAccountId: string;
  canonicalAccountId: string;
  reason: string;
  actor: string;
  verifiedIdentityMatch: boolean;
  resolveCharacter?: (charId: string) => CharacterData | undefined;
  writeMergedCharacter?: (charId: string, char: CharacterData) => void;
}): {
  ok: boolean;
  alreadyConsolidated?: boolean;
  canonicalAccountId: string;
  sourceAccountId: string;
  transferredCharacterIds: string[];
  operationId?: string;
  error?: string;
} {
  if (!params.verifiedIdentityMatch) {
    recordPersistenceEvent(
      'crossAccountClaimsBlocked',
      `Blocked unverified account consolidation ${params.sourceAccountId} -> ${params.canonicalAccountId}`
    );
    return {
      ok: false,
      canonicalAccountId: params.canonicalAccountId,
      sourceAccountId: params.sourceAccountId,
      transferredCharacterIds: [],
      error: 'verified_identity_match_required',
    };
  }

  const canonicalId = resolveCanonicalAccountId(params.canonicalAccountId);
  const sourceId = params.sourceAccountId;

  if (sourceId === canonicalId) {
    return {
      ok: true,
      alreadyConsolidated: true,
      canonicalAccountId: canonicalId,
      sourceAccountId: sourceId,
      transferredCharacterIds: [],
    };
  }

  if (!accounts.has(sourceId) && resolveCanonicalAccountId(sourceId) === canonicalId) {
    return {
      ok: true,
      alreadyConsolidated: true,
      canonicalAccountId: canonicalId,
      sourceAccountId: sourceId,
      transferredCharacterIds: [],
    };
  }

  const canonical = accounts.get(canonicalId);
  const source = accounts.get(sourceId);
  if (!canonical || !source) {
    return {
      ok: false,
      canonicalAccountId: canonicalId,
      sourceAccountId: sourceId,
      transferredCharacterIds: [],
      error: 'account_not_found',
    };
  }

  // Create verified pre-merge backup snapshot before altering active account maps
  createAutomatedBackupSnapshot('pre_account_merge', 'daily');

  const sourceSnapshot = JSON.parse(JSON.stringify(source)) as ServerAccountRecord;
  const operationId = `merge_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;

  // Collect every character linked via account.characterIds OR characterMeta.accountId
  const charsToTransfer = new Set<string>(source.characterIds);
  for (const [cid, meta] of characterMeta.entries()) {
    if (meta.accountId === source.id) {
      charsToTransfer.add(cid);
    }
  }

  const transferredCharacterIds: string[] = [];
  for (const cid of charsToTransfer) {
    if (!canonical.characterIds.includes(cid)) {
      canonical.characterIds.push(cid);
    }
    const meta = getOrInitCharacterMeta(cid, canonical.id);
    meta.accountId = canonical.id;
    if (params.resolveCharacter && params.writeMergedCharacter) {
      const charData = params.resolveCharacter(cid);
      if (charData) {
        const updated = mergeCharacterRecordsPreservingProgress(charData, charData, canonical.id);
        params.writeMergedCharacter(cid, updated);
      }
    }
    transferredCharacterIds.push(cid);
  }

  // Preserve aliases, legacy Google UIDs, higher role, verified email, and recovery capability
  canonical.legacyAccountIds = Array.from(
    new Set([
      ...(canonical.legacyAccountIds || []),
      source.id,
      ...(source.legacyAccountIds || []),
    ])
  ).filter((id) => id !== canonical.id);

  const legacyUids = new Set<string>([
    ...(canonical.legacyGoogleUids || []),
    ...(source.legacyGoogleUids || []),
  ]);
  if (source.googleUid && source.googleUid !== canonical.googleUid) {
    legacyUids.add(source.googleUid);
  }
  canonical.legacyGoogleUids = Array.from(legacyUids).filter((u) => u && u !== canonical.googleUid);

  if (source.role === 'admin') canonical.role = 'admin';
  if (source.emailVerified) canonical.emailVerified = true;
  if (!canonical.passwordHash && source.passwordHash) canonical.passwordHash = source.passwordHash;
  if (!canonical.recoveryCodeHash && source.recoveryCodeHash) canonical.recoveryCodeHash = source.recoveryCodeHash;
  canonical.createdAt = Math.min(canonical.createdAt, source.createdAt);
  canonical.lastLoginAt = Math.max(canonical.lastLoginAt || 0, source.lastLoginAt || 0) || canonical.lastLoginAt;

  for (const t of tickets.values()) {
    if (t.accountId === source.id) {
      t.accountId = canonical.id;
    }
  }

  // Re-point any existing aliases pointing to sourceId -> canonical.id
  for (const [aliasKey, target] of accountAliases.entries()) {
    if (target === source.id) {
      accountAliases.set(aliasKey, canonical.id);
    }
  }
  accountAliases.set(source.id, canonical.id);

  retiredAccounts.set(source.id, {
    retiredAccountId: source.id,
    canonicalAccountId: canonical.id,
    retiredAt: Date.now(),
    reason: params.reason.slice(0, 200),
    operationId,
    transferredCharacterIds,
    snapshot: sourceSnapshot,
  });

  accounts.delete(source.id);
  const flushed = flushPortalStateSync(true);
  if (!flushed) {
    // Roll back safely in memory if persistence failed
    accounts.set(source.id, sourceSnapshot);
    retiredAccounts.delete(source.id);
    accountAliases.delete(source.id);
    return {
      ok: false,
      canonicalAccountId: canonical.id,
      sourceAccountId: source.id,
      transferredCharacterIds: [],
      error: 'portal_flush_failed',
    };
  }

  appendAuditLog(
    'account_consolidated',
    params.actor,
    `Consolidated ${source.id} -> ${canonical.id} (${transferredCharacterIds.length} chars, op=${operationId})`,
    'security'
  );

  return {
    ok: true,
    canonicalAccountId: canonical.id,
    sourceAccountId: source.id,
    transferredCharacterIds,
    operationId,
  };
}

/**
 * Safely auto-consolidates duplicate records ONLY when they belong to the exact same
 * verified Google UID or verified email with compatible/unassigned googleUid.
 * Never auto-merges accounts with two different Google UIDs or different emails.
 */
export function consolidateDuplicateVerifiedAccounts(
  resolveCharacter?: (charId: string) => CharacterData | undefined,
  writeMergedCharacter?: (charId: string, char: CharacterData) => void
): number {
  let mergedCount = 0;
  const byGoogleUid = new Map<string, ServerAccountRecord[]>();
  for (const acc of accounts.values()) {
    if (acc.googleUid) {
      const list = byGoogleUid.get(acc.googleUid) || [];
      list.push(acc);
      byGoogleUid.set(acc.googleUid, list);
    }
  }
  for (const [uid, group] of byGoogleUid.entries()) {
    if (group.length < 2) continue;
    const deterministicId = derivePermanentGoogleAccountId(uid);
    const sorted = [...group].sort((a, b) => {
      if (a.id === deterministicId) return -1;
      if (b.id === deterministicId) return 1;
      return (b.lastLoginAt || 0) - (a.lastLoginAt || 0) || b.createdAt - a.createdAt;
    });
    const canonical = sorted[0];
    for (let i = 1; i < sorted.length; i++) {
      const res = consolidateAccountIntoCanonical({
        sourceAccountId: sorted[i].id,
        canonicalAccountId: canonical.id,
        reason: `Auto-consolidated duplicate account for Google UID ${uid}`,
        actor: 'system',
        verifiedIdentityMatch: true,
        resolveCharacter,
        writeMergedCharacter,
      });
      if (res.ok && !res.alreadyConsolidated) mergedCount += 1;
    }
  }

  // Verified same-email consolidation where legacy account lacks a conflicting googleUid
  const byVerifiedEmail = new Map<string, ServerAccountRecord[]>();
  for (const acc of accounts.values()) {
    if (acc.emailVerified && acc.email) {
      const list = byVerifiedEmail.get(acc.email) || [];
      list.push(acc);
      byVerifiedEmail.set(acc.email, list);
    }
  }
  for (const [email, group] of byVerifiedEmail.entries()) {
    if (group.length < 2) continue;
    const googleAccounts = group.filter((a) => Boolean(a.googleUid));
    if (googleAccounts.length !== 1) continue; // Ambiguous if 0 or >=2 distinct Google UIDs; stop safely!
    const canonical = googleAccounts[0];
    for (const candidate of group) {
      if (candidate.id === canonical.id) continue;
      if (candidate.googleUid && candidate.googleUid !== canonical.googleUid) continue;
      const res = consolidateAccountIntoCanonical({
        sourceAccountId: candidate.id,
        canonicalAccountId: canonical.id,
        reason: `Auto-consolidated legacy unlinked account sharing verified email ${email}`,
        actor: 'system',
        verifiedIdentityMatch: true,
        resolveCharacter,
        writeMergedCharacter,
      });
      if (res.ok && !res.alreadyConsolidated) mergedCount += 1;
    }
  }

  return mergedCount;
}

export function hasAnyAdminAccount(): boolean {
  for (const acc of accounts.values()) {
    if (acc.role === 'admin') return true;
  }
  return false;
}

export function isAccountBanned(acc: ServerAccountRecord | undefined | null): { banned: boolean; reason: string | null } {
  if (!acc || !acc.bannedUntil) return { banned: false, reason: null };
  if (acc.bannedUntil > Date.now()) {
    return { banned: true, reason: acc.banReason || 'Account suspended by realm administration.' };
  }
  return { banned: false, reason: null };
}

export function isCharacterBanned(charId: string): { banned: boolean; reason: string | null } {
  const meta = characterMeta.get(charId);
  if (!meta) return { banned: false, reason: null };
  if (meta.bannedUntil && meta.bannedUntil > Date.now()) {
    return { banned: true, reason: meta.banReason || 'Character suspended by realm administration.' };
  }
  if (meta.accountId) {
    const acc = accounts.get(meta.accountId);
    const accBan = isAccountBanned(acc);
    if (accBan.banned) return accBan;
  }
  return { banned: false, reason: null };
}

export function createAccount(params: {
  email: string;
  username: string;
  password: string | null;
  googleUid?: string | null;
  emailVerified?: boolean;
  role?: AccountRole;
  ip?: string | null;
}): { account: ServerAccountRecord; recoveryCode: string } {
  const normEmail = params.email.trim().toLowerCase();
  const cleanUser = params.username.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 24) || 'Adventurer';
  const recoveryCode = `ER-${crypto.randomBytes(3).toString('hex').toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const id =
    params.googleUid && params.googleUid.trim()
      ? derivePermanentGoogleAccountId(params.googleUid)
      : `acc_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  const existingSameId = accounts.get(id);
  if (existingSameId) {
    return { account: existingSameId, recoveryCode };
  }
  const now = Date.now();
  const rec: ServerAccountRecord = {
    id,
    email: normEmail,
    username: cleanUser,
    passwordHash: params.password ? hashSecret(params.password) : null,
    recoveryCodeHash: hashSecret(recoveryCode),
    role: params.role || 'player',
    emailVerified: Boolean(params.emailVerified),
    verifyCodeHash: null,
    verifyCodeExpiresAt: null,
    googleUid: params.googleUid || null,
    characterIds: [],
    bannedUntil: null,
    banReason: null,
    createdAt: now,
    lastLoginAt: now,
    lastLoginIp: params.ip || null,
    security: {
      loginAlerts: true,
      recoveryHintSet: true,
      lastPasswordChangeAt: params.password ? now : null,
    },
  };
  accounts.set(id, rec);
  schedulePortalPersist();
  return { account: rec, recoveryCode };
}

export function getOrInitCharacterMeta(charId: string, accountId?: string | null): CharacterPortalMeta {
  let meta = characterMeta.get(charId);
  if (!meta) {
    const now = Date.now();
    meta = {
      accountId: accountId ?? null,
      createdAt: now,
      lastLoginAt: now,
      fist: { level: 10, progress: 0 },
      deaths: 0,
      monstersKilled: 0,
      lastDeathAt: null,
      lastKiller: null,
      banReason: null,
      bannedUntil: null,
    };
    characterMeta.set(charId, meta);
    schedulePortalPersist();
  } else if (accountId && !meta.accountId) {
    meta.accountId = accountId;
    schedulePortalPersist();
  }
  return meta;
}

export function recordCharacterMonsterKill(charId: string) {
  const meta = getOrInitCharacterMeta(charId);
  meta.monstersKilled = (meta.monstersKilled || 0) + 1;
  schedulePortalPersist();
}

export function recordCharacterDeath(charId: string, killerName: string) {
  const meta = getOrInitCharacterMeta(charId);
  meta.deaths = (meta.deaths || 0) + 1;
  meta.lastDeathAt = Date.now();
  meta.lastKiller = killerName.slice(0, 64);
  schedulePortalPersist();
}

export function updateCharacterLoginTimestamp(charId: string) {
  const meta = getOrInitCharacterMeta(charId);
  meta.lastLoginAt = Date.now();
  schedulePortalPersist();
}

export function updateCharacterFistSkill(charId: string, entry: SkillEntry) {
  const meta = getOrInitCharacterMeta(charId);
  meta.fist = {
    level: Math.max(10, Math.min(200, Math.floor(entry.level))),
    progress: Math.max(0, Math.min(99.99, Math.round(entry.progress * 100) / 100)),
  };
  schedulePortalPersist();
}

export function attachCharacterToAccount(accountId: string, charId: string) {
  const acc = accounts.get(accountId);
  if (!acc) return;
  if (!acc.characterIds.includes(charId)) {
    acc.characterIds.push(charId);
  }
  const meta = getOrInitCharacterMeta(charId, accountId);
  meta.accountId = accountId;
  schedulePortalPersist();
}

export function detachCharacterFromAccount(accountId: string, charId: string) {
  const acc = accounts.get(accountId);
  if (acc) {
    acc.characterIds = acc.characterIds.filter((c) => c !== charId);
  }
  // Immutable protection: preserve characterMeta history (do NOT delete metadata record)
  const meta = characterMeta.get(charId);
  if (meta) {
    meta.accountId = null;
  }
  // Remove character from active guild roster display
  for (const g of guilds.values()) {
    const idx = g.members.findIndex((m) => m.charId === charId);
    if (idx !== -1) {
      g.members.splice(idx, 1);
      g.invites = g.invites.filter((i) => i.charId !== charId);
      if (g.members.length === 0) {
        guilds.delete(g.id);
      } else if (g.leaderCharId === charId) {
        g.members[0].rank = 'leader';
        g.leaderCharId = g.members[0].charId;
        g.leaderName = g.members[0].charName;
      }
    }
  }
  schedulePortalPersist();
}

export function softDeleteCharacterRecord(params: {
  charId: string;
  accountId: string | null;
  deletedBy: string;
  reason: string;
  snapshot: CharacterData;
}): CharacterTombstone {
  const operationId = `del_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  const tombstone: CharacterTombstone = {
    charId: params.charId,
    accountId: params.accountId,
    deletedAt: Date.now(),
    deletedBy: params.deletedBy.slice(0, 80),
    reason: params.reason.slice(0, 200),
    operationId,
    snapshot: JSON.parse(JSON.stringify(params.snapshot)) as CharacterData,
  };
  deletedCharacters.set(params.charId, tombstone);
  detachCharacterFromAccount(params.accountId || '', params.charId);
  schedulePortalPersist();
  return tombstone;
}

export function listDeletedCharacters(): Omit<CharacterTombstone, 'snapshot'>[] {
  return Array.from(deletedCharacters.values())
    .sort((a, b) => b.deletedAt - a.deletedAt)
    .map(({ snapshot: _snap, ...rest }) => rest);
}

export function getDeletedCharacterTombstone(charId: string): CharacterTombstone | undefined {
  return deletedCharacters.get(charId);
}

export function restoreDeletedCharacterRecord(charId: string): CharacterTombstone | null {
  const tomb = deletedCharacters.get(charId);
  if (!tomb) return null;
  deletedCharacters.delete(charId);
  if (tomb.accountId && accounts.has(tomb.accountId)) {
    attachCharacterToAccount(tomb.accountId, tomb.charId);
  } else {
    const meta = getOrInitCharacterMeta(tomb.charId, tomb.accountId);
    meta.accountId = tomb.accountId;
  }
  schedulePortalPersist();
  return tomb;
}

// News CRUD
export function listNews(): NewsArticle[] {
  return [...newsList].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    return b.publishedAt - a.publishedAt;
  });
}

export function createNewsArticle(input: {
  title: string;
  category: NewsArticle['category'];
  summary: string;
  content: string;
  author: string;
  pinned?: boolean;
}): NewsArticle {
  const now = Date.now();
  const article: NewsArticle = {
    id: `news-${now.toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
    title: input.title.trim().slice(0, 120),
    category: input.category,
    summary: input.summary.trim().slice(0, 320),
    content: input.content.trim().slice(0, 4000),
    author: input.author.trim().slice(0, 32) || 'Eldoria Council',
    publishedAt: now,
    updatedAt: now,
    pinned: Boolean(input.pinned),
  };
  newsList.unshift(article);
  schedulePortalPersist();
  return article;
}

export function updateNewsArticle(
  id: string,
  patch: Partial<Pick<NewsArticle, 'title' | 'category' | 'summary' | 'content' | 'pinned'>>
): NewsArticle | null {
  const found = newsList.find((n) => n.id === id);
  if (!found) return null;
  if (typeof patch.title === 'string' && patch.title.trim()) found.title = patch.title.trim().slice(0, 120);
  if (
    patch.category === 'Update' ||
    patch.category === 'World Event' ||
    patch.category === 'Patch Notes' ||
    patch.category === 'Community'
  ) {
    found.category = patch.category;
  }
  if (typeof patch.summary === 'string' && patch.summary.trim()) found.summary = patch.summary.trim().slice(0, 320);
  if (typeof patch.content === 'string' && patch.content.trim()) found.content = patch.content.trim().slice(0, 4000);
  if (typeof patch.pinned === 'boolean') found.pinned = patch.pinned;
  found.updatedAt = Date.now();
  schedulePortalPersist();
  return found;
}

export function deleteNewsArticle(id: string): boolean {
  const before = newsList.length;
  newsList = newsList.filter((n) => n.id !== id);
  if (newsList.length !== before) {
    schedulePortalPersist();
    return true;
  }
  return false;
}

// Guilds Store
export function listPortalGuilds(onlinePlayerIds?: Set<string>, charResolver?: (id: string) => CharacterData | undefined): PortalGuild[] {
  const result: PortalGuild[] = [];
  for (const g of guilds.values()) {
    const members = g.members.map((m) => {
      const live = charResolver?.(m.charId);
      return {
        ...m,
        charName: live?.name || m.charName,
        vocation: live?.vocation || m.vocation,
        level: live?.level || m.level,
        online: onlinePlayerIds ? onlinePlayerIds.has(m.charId) : false,
      };
    });
    const totalLevel = members.reduce((sum, m) => sum + (m.level || 1), 0);
    result.push({
      ...g,
      members,
      totalLevel,
      averageLevel: members.length > 0 ? Math.round((totalLevel / members.length) * 10) / 10 : 0,
    });
  }
  return result.sort((a, b) => (b.totalLevel || 0) - (a.totalLevel || 0));
}

export function getPortalGuildById(
  id: string,
  onlinePlayerIds?: Set<string>,
  charResolver?: (id: string) => CharacterData | undefined
): PortalGuild | null {
  const found = guilds.get(id);
  if (!found) return null;
  return listPortalGuilds(onlinePlayerIds, charResolver).find((g) => g.id === id) || null;
}

export function findGuildForCharacter(charId: string): { guild: PortalGuild; rank: GuildRank } | null {
  for (const g of guilds.values()) {
    const mem = g.members.find((m) => m.charId === charId);
    if (mem) return { guild: g, rank: mem.rank };
  }
  return null;
}

export function createPortalGuild(params: {
  char: CharacterData;
  name: string;
  tag: string;
  description: string;
  motto?: string;
}): PortalGuild {
  const cleanName = params.name.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 32);
  const cleanTag = params.tag.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  const cleanDesc = params.description.trim().slice(0, 260);
  const cleanMotto = (params.motto || '').trim().slice(0, 100);
  if (cleanName.length < 3) throw new Error('Guild name must be at least 3 characters.');
  if (cleanTag.length < 2) throw new Error('Guild tag must be 2–5 alphanumeric characters.');
  for (const g of guilds.values()) {
    if (g.name.toLowerCase() === cleanName.toLowerCase()) {
      throw new Error('A guild with that name already exists.');
    }
    if (g.tag === cleanTag) {
      throw new Error('A guild with that tag already exists.');
    }
  }
  if (findGuildForCharacter(params.char.id)) {
    throw new Error('This character is already a member of a guild.');
  }

  const now = Date.now();
  const id = `guild_${now.toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const guild: PortalGuild = {
    id,
    name: cleanName,
    tag: cleanTag,
    description: cleanDesc || 'An order sworn to defend Eldoria Citadel.',
    motto: cleanMotto || 'Honor in Steel and Light',
    leaderCharId: params.char.id,
    leaderName: params.char.name,
    createdAt: now,
    updatedAt: now,
    members: [
      {
        charId: params.char.id,
        charName: params.char.name,
        vocation: params.char.vocation,
        level: params.char.level,
        rank: 'leader',
        joinedAt: now,
      },
    ],
    invites: [],
  };
  guilds.set(id, guild);
  schedulePortalPersist();
  return guild;
}

export function addMemberToGuild(guildId: string, char: CharacterData, rank: GuildRank = 'member'): PortalGuild {
  const guild = guilds.get(guildId);
  if (!guild) throw new Error('Guild not found.');
  if (findGuildForCharacter(char.id)) {
    throw new Error('Character already belongs to a guild. Leave it first.');
  }
  if (guild.members.length >= 200) throw new Error('Guild is full.');
  guild.invites = guild.invites.filter((i) => i.charId !== char.id);
  guild.members.push({
    charId: char.id,
    charName: char.name,
    vocation: char.vocation,
    level: char.level,
    rank,
    joinedAt: Date.now(),
  });
  guild.updatedAt = Date.now();
  schedulePortalPersist();
  return guild;
}

export function removeMemberFromGuild(guildId: string, charId: string): { disbanded: boolean; guild: PortalGuild | null } {
  const guild = guilds.get(guildId);
  if (!guild) throw new Error('Guild not found.');
  const idx = guild.members.findIndex((m) => m.charId === charId);
  if (idx === -1) throw new Error('Character is not a member of this guild.');
  guild.members.splice(idx, 1);
  if (guild.members.length === 0) {
    guilds.delete(guildId);
    schedulePortalPersist();
    return { disbanded: true, guild: null };
  }
  if (guild.leaderCharId === charId) {
    // Promote highest officer or first member
    const officer = guild.members.find((m) => m.rank === 'officer') || guild.members[0];
    officer.rank = 'leader';
    guild.leaderCharId = officer.charId;
    guild.leaderName = officer.charName;
  }
  guild.updatedAt = Date.now();
  schedulePortalPersist();
  return { disbanded: false, guild };
}

export function deletePortalGuild(guildId: string): PortalGuild | null {
  const g = guilds.get(guildId) || null;
  if (g) {
    guilds.delete(guildId);
    schedulePortalPersist();
  }
  return g;
}

export function inviteToPortalGuild(guildId: string, targetChar: CharacterData, invitedBy: string): PortalGuild {
  const guild = guilds.get(guildId);
  if (!guild) throw new Error('Guild not found.');
  if (guild.members.some((m) => m.charId === targetChar.id)) {
    throw new Error(`${targetChar.name} is already in this guild.`);
  }
  if (!guild.invites.some((i) => i.charId === targetChar.id)) {
    guild.invites.push({
      charId: targetChar.id,
      charName: targetChar.name,
      invitedBy,
      createdAt: Date.now(),
    });
    guild.updatedAt = Date.now();
    schedulePortalPersist();
  }
  return guild;
}

export function respondGuildInvite(guildId: string, char: CharacterData, accept: boolean): PortalGuild | null {
  const guild = guilds.get(guildId);
  if (!guild) throw new Error('Guild not found.');
  const hadInvite = guild.invites.some((i) => i.charId === char.id);
  if (!hadInvite) throw new Error('No pending guild invitation for this character.');
  guild.invites = guild.invites.filter((i) => i.charId !== char.id);
  if (accept) {
    addMemberToGuild(guildId, char, 'member');
  } else {
    schedulePortalPersist();
  }
  return guild;
}

export function updatePortalGuildDetails(
  guildId: string,
  patch: { description?: string; motto?: string }
): PortalGuild {
  const guild = guilds.get(guildId);
  if (!guild) throw new Error('Guild not found.');
  if (typeof patch.description === 'string') {
    guild.description = patch.description.trim().slice(0, 260);
  }
  if (typeof patch.motto === 'string') {
    guild.motto = patch.motto.trim().slice(0, 100);
  }
  guild.updatedAt = Date.now();
  schedulePortalPersist();
  return guild;
}

export function updateGuildMemberRank(guildId: string, targetCharId: string, newRank: GuildRank): PortalGuild {
  const guild = guilds.get(guildId);
  if (!guild) throw new Error('Guild not found.');
  const member = guild.members.find((m) => m.charId === targetCharId);
  if (!member) throw new Error('Member not found.');
  if (newRank === 'leader') {
    for (const m of guild.members) {
      if (m.rank === 'leader') m.rank = 'officer';
    }
    member.rank = 'leader';
    guild.leaderCharId = member.charId;
    guild.leaderName = member.charName;
  } else {
    if (member.rank === 'leader') {
      throw new Error('Transfer leadership to another member before stepping down.');
    }
    member.rank = newRank;
  }
  guild.updatedAt = Date.now();
  schedulePortalPersist();
  return guild;
}

// Support Tickets
export function createSupportTicket(input: {
  accountId: string | null;
  authorName: string;
  contactEmail: string;
  category: SupportTicket['category'];
  subject: string;
  message: string;
}): SupportTicket {
  const now = Date.now();
  const id = `tkt-${now.toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
  const ticket: SupportTicket = {
    id,
    accountId: input.accountId,
    authorName: input.authorName.trim().slice(0, 32) || 'Adventurer',
    contactEmail: input.contactEmail.trim().slice(0, 80),
    category: input.category,
    subject: input.subject.trim().slice(0, 100),
    message: input.message.trim().slice(0, 2000),
    status: 'open',
    createdAt: now,
    updatedAt: now,
  };
  tickets.set(id, ticket);
  schedulePortalPersist();
  return ticket;
}

export function listSupportTickets(accountId?: string): SupportTicket[] {
  const all = Array.from(tickets.values()).sort((a, b) => b.createdAt - a.createdAt);
  if (accountId) return all.filter((t) => t.accountId === accountId);
  return all;
}

export function replySupportTicket(
  id: string,
  patch: { status?: SupportTicket['status']; adminReply?: string }
): SupportTicket | null {
  const t = tickets.get(id);
  if (!t) return null;
  if (patch.status === 'open' || patch.status === 'answered' || patch.status === 'closed') {
    t.status = patch.status;
  }
  if (typeof patch.adminReply === 'string') {
    t.adminReply = patch.adminReply.trim().slice(0, 2000);
    if (!patch.status && t.adminReply) t.status = 'answered';
  }
  t.updatedAt = Date.now();
  schedulePortalPersist();
  return t;
}

// Build sanitized PublicCharacterProfile (no sensitive emails or vault totals)
export function buildPublicCharacterProfile(
  char: CharacterData,
  online: boolean
): PublicCharacterProfile {
  const meta = getOrInitCharacterMeta(char.id);
  const ach = evaluateAchievements(char);
  const guildMatch = findGuildForCharacter(char.id);
  return {
    id: char.id,
    name: char.name,
    vocation: char.vocation,
    level: char.level,
    xp: char.xp,
    hp: char.hp,
    maxHp: char.maxHp,
    mp: char.mp,
    maxMp: char.maxMp,
    zone: char.zone,
    floor: char.floor || 0,
    appearance: char.appearance || getDefaultAppearanceForVocation(char.vocation),
    skills: {
      ...char.skills,
      fist: meta.fist,
    },
    equipment: { ...(char.equipment || {}) },
    achievements: ach.unlocked,
    achievementPoints: ach.points,
    completedQuestsCount: ach.completedQuestsCount,
    deaths: meta.deaths || 0,
    monstersKilled: meta.monstersKilled || 0,
    lastDeathAt: meta.lastDeathAt ?? null,
    lastKiller: meta.lastKiller ?? null,
    guild: guildMatch
      ? {
          id: guildMatch.guild.id,
          name: guildMatch.guild.name,
          tag: guildMatch.guild.tag,
          rank: guildMatch.rank,
        }
      : char.guildId
      ? {
          id: char.guildId,
          name: char.guildTag || 'Guild',
          tag: char.guildTag || 'GLD',
          rank: 'member',
        }
      : null,
    online,
    createdAt: meta.createdAt,
    lastLoginAt: meta.lastLoginAt,
  };
}

export function isValidVocationId(v: unknown): v is VocationId {
  return v === 'knight' || v === 'sorcerer' || v === 'druid' || v === 'paladin';
}

export function countAllGuilds(): number {
  return guilds.size;
}
