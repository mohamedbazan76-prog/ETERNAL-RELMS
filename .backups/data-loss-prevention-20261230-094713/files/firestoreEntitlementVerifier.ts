import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  isPremiumActive,
  type PremiumRecord,
  type PremiumStatusSnapshot,
} from '../shared/housingPremium.ts';
import {
  applyPremiumRevocation,
  flushExpansionStateSync,
  getPremiumRecord,
  getPremiumStatusSnapshot,
  setPremiumRecord,
} from './expansionStore.ts';
import { verifyFirebaseIdToken, type ServerAccountRecord, type VerifiedFirebaseClaims } from './portalStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseConfigSubset {
  projectId: string;
  firestoreDatabaseId: string;
}

let cachedConfig: FirebaseConfigSubset | null = null;

function readFirebaseConfig(): FirebaseConfigSubset {
  if (cachedConfig) return cachedConfig;
  const cfgPath = path.resolve(__dirname, '../../firebase-applet-config.json');
  const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as Partial<FirebaseConfigSubset>;
  const projectId = String(raw.projectId || '').trim();
  const firestoreDatabaseId = String(raw.firestoreDatabaseId || '(default)').trim();
  if (!projectId) {
    throw new Error('Missing projectId in firebase-applet-config.json');
  }
  cachedConfig = { projectId, firestoreDatabaseId };
  return cachedConfig;
}

export interface FirestoreRestValue {
  stringValue?: string;
  booleanValue?: boolean;
  integerValue?: string | number;
  doubleValue?: number;
  nullValue?: null;
  timestampValue?: string;
}

export interface FirestoreRestDocument {
  name?: string;
  fields?: Record<string, FirestoreRestValue>;
  createTime?: string;
  updateTime?: string;
}

export interface ParsedFirestorePremiumDoc {
  accountId: string;
  firebaseUid: string;
  canonicalAccountId?: string;
  active: boolean;
  expiresAtMs: number;
  updatedAtMs: number;
  activatedAtMs?: number;
  approvedAtMs?: number;
  approvedBy?: string;
  grantedBy?: string;
  renewalStatus: 'one_time' | 'active' | 'expired' | 'revoked';
  planId?: string;
  planName?: string;
  durationDays?: number;
  orderId?: string;
  paymentReference?: string;
  lastTransactionId?: string;
  syncVersion: number;
}

function readStr(fields: Record<string, FirestoreRestValue>, key: string): string | undefined {
  const val = fields[key];
  return val && typeof val.stringValue === 'string' ? val.stringValue : undefined;
}

function readInt(fields: Record<string, FirestoreRestValue>, key: string): number | undefined {
  const val = fields[key];
  if (!val) return undefined;
  if (val.integerValue !== undefined) {
    const n = Number(val.integerValue);
    return Number.isFinite(n) ? Math.floor(n) : undefined;
  }
  if (val.doubleValue !== undefined) {
    const n = Number(val.doubleValue);
    return Number.isFinite(n) ? Math.floor(n) : undefined;
  }
  return undefined;
}

function readBool(fields: Record<string, FirestoreRestValue>, key: string): boolean | undefined {
  const val = fields[key];
  return val && typeof val.booleanValue === 'boolean' ? val.booleanValue : undefined;
}

export function parseFirestorePremiumDocument(
  doc: FirestoreRestDocument,
  expectedUid: string
): ParsedFirestorePremiumDoc | null {
  if (!doc || !doc.fields || typeof doc.fields !== 'object') return null;
  const f = doc.fields;
  const accountId = readStr(f, 'accountId') || '';
  const firebaseUid = readStr(f, 'firebaseUid') || accountId;
  const active = readBool(f, 'active');
  const expiresAtMs = readInt(f, 'expiresAtMs');
  const updatedAtMs = readInt(f, 'updatedAtMs');
  const syncVersion = readInt(f, 'syncVersion') ?? 1;
  const rawRenewal = readStr(f, 'renewalStatus') || (active ? 'one_time' : 'expired');

  if (!expectedUid || accountId !== expectedUid || firebaseUid !== expectedUid) {
    return null;
  }
  if (typeof active !== 'boolean') return null;
  if (expiresAtMs === undefined || expiresAtMs < 0) return null;
  if (updatedAtMs === undefined || updatedAtMs <= 0) return null;
  if (!['one_time', 'active', 'expired', 'revoked'].includes(rawRenewal)) return null;

  return {
    accountId,
    firebaseUid,
    canonicalAccountId: readStr(f, 'canonicalAccountId'),
    active,
    expiresAtMs,
    updatedAtMs,
    activatedAtMs: readInt(f, 'activatedAtMs'),
    approvedAtMs: readInt(f, 'approvedAtMs'),
    approvedBy: readStr(f, 'approvedBy'),
    grantedBy: readStr(f, 'grantedBy'),
    renewalStatus: rawRenewal as ParsedFirestorePremiumDoc['renewalStatus'],
    planId: readStr(f, 'planId'),
    planName: readStr(f, 'planName'),
    durationDays: readInt(f, 'durationDays'),
    orderId: readStr(f, 'orderId'),
    paymentReference: readStr(f, 'paymentReference'),
    lastTransactionId: readStr(f, 'lastTransactionId'),
    syncVersion: Math.max(1, syncVersion),
  };
}

export interface VerifyFirestoreEntitlementResult {
  firestoreVerified: boolean;
  changed: boolean;
  action:
    | 'skipped_no_token'
    | 'invalid_token'
    | 'ownership_mismatch'
    | 'not_found'
    | 'http_error'
    | 'network_error'
    | 'invalid_document'
    | 'activated_from_firestore'
    | 'revoked_from_firestore'
    | 'already_up_to_date'
    | 'expired_in_firestore';
  httpStatus?: number;
  error?: string;
  snapshot: PremiumStatusSnapshot;
}

export interface FirestoreVerifierDeps {
  verifyToken?: (idToken: string) => Promise<VerifiedFirebaseClaims>;
  fetchFn?: typeof fetch;
  projectId?: string;
  firestoreDatabaseId?: string;
}

/**
 * Verifies a player's `/premium_accounts/{uid}` document directly from Firestore REST API
 * using the player's OWN cryptographically verified Firebase ID token.
 * No firebase-admin SDK, no IAM service-account credentials, and zero trust in client booleans.
 */
export async function verifyAndSyncFirestoreEntitlementForAccount(params: {
  account: Pick<ServerAccountRecord, 'id' | 'email' | 'googleUid'>;
  canonicalAccountId: string;
  firebaseIdToken?: string | null;
  nowMs?: number;
  deps?: FirestoreVerifierDeps;
}): Promise<VerifyFirestoreEntitlementResult> {
  const { account, canonicalAccountId, firebaseIdToken, deps } = params;
  const nowMs = params.nowMs ?? Date.now();
  const rawToken = typeof firebaseIdToken === 'string' ? firebaseIdToken.trim() : '';

  if (!rawToken) {
    return {
      firestoreVerified: false,
      changed: false,
      action: 'skipped_no_token',
      snapshot: getPremiumStatusSnapshot(canonicalAccountId, nowMs),
    };
  }

  let claims: VerifiedFirebaseClaims;
  try {
    const verifyFn = deps?.verifyToken || verifyFirebaseIdToken;
    claims = await verifyFn(rawToken);
  } catch (err) {
    return {
      firestoreVerified: false,
      changed: false,
      action: 'invalid_token',
      httpStatus: 401,
      error: err instanceof Error ? err.message : 'Invalid Firebase ID token.',
      snapshot: getPremiumStatusSnapshot(canonicalAccountId, nowMs),
    };
  }

  // Strict ownership check: caller's portal account MUST match the Firebase ID token identity
  const uidMatches = Boolean(account.googleUid && account.googleUid === claims.uid);
  const emailMatchesVerified = Boolean(
    claims.emailVerified &&
      account.email &&
      claims.email &&
      account.email.toLowerCase() === claims.email.toLowerCase()
  );
  if (!uidMatches && !emailMatchesVerified) {
    return {
      firestoreVerified: false,
      changed: false,
      action: 'ownership_mismatch',
      httpStatus: 403,
      error: 'Firebase account does not match the signed-in game account.',
      snapshot: getPremiumStatusSnapshot(canonicalAccountId, nowMs),
    };
  }

  let projectId = deps?.projectId || '';
  let firestoreDatabaseId = deps?.firestoreDatabaseId || '';
  if (!projectId || !firestoreDatabaseId) {
    const cfg = readFirebaseConfig();
    projectId = projectId || cfg.projectId;
    firestoreDatabaseId = firestoreDatabaseId || cfg.firestoreDatabaseId;
  }

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents/premium_accounts/${encodeURIComponent(
    claims.uid
  )}`;

  const fetchImpl = deps?.fetchFn || fetch;
  let resp: Response;
  try {
    resp = await fetchImpl(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${rawToken}`,
        Accept: 'application/json',
      },
    });
  } catch (err) {
    return {
      firestoreVerified: false,
      changed: false,
      action: 'network_error',
      error: err instanceof Error ? err.message : 'Could not reach Firestore.',
      snapshot: getPremiumStatusSnapshot(canonicalAccountId, nowMs),
    };
  }

  if (resp.status === 404) {
    return {
      firestoreVerified: true,
      changed: false,
      action: 'not_found',
      snapshot: getPremiumStatusSnapshot(canonicalAccountId, nowMs),
    };
  }

  if (!resp.ok) {
    return {
      firestoreVerified: false,
      changed: false,
      action: 'http_error',
      httpStatus: resp.status,
      error: `Firestore verification returned HTTP ${resp.status}.`,
      snapshot: getPremiumStatusSnapshot(canonicalAccountId, nowMs),
    };
  }

  let jsonDoc: FirestoreRestDocument;
  try {
    jsonDoc = (await resp.json()) as FirestoreRestDocument;
  } catch {
    return {
      firestoreVerified: false,
      changed: false,
      action: 'invalid_document',
      error: 'Firestore response could not be parsed.',
      snapshot: getPremiumStatusSnapshot(canonicalAccountId, nowMs),
    };
  }

  const parsed = parseFirestorePremiumDocument(jsonDoc, claims.uid);
  if (!parsed) {
    return {
      firestoreVerified: false,
      changed: false,
      action: 'invalid_document',
      error: 'Firestore Premium document failed validation.',
      snapshot: getPremiumStatusSnapshot(canonicalAccountId, nowMs),
    };
  }

  // If canonicalAccountId is stamped on the Firestore doc, enforce it matches the caller's canonical account
  if (parsed.canonicalAccountId && parsed.canonicalAccountId !== canonicalAccountId) {
    return {
      firestoreVerified: false,
      changed: false,
      action: 'ownership_mismatch',
      httpStatus: 403,
      error: 'Firestore Premium document belongs to a different account ID.',
      snapshot: getPremiumStatusSnapshot(canonicalAccountId, nowMs),
    };
  }

  const existing = getPremiumRecord(canonicalAccountId, nowMs);

  // Explicit admin revocation in Firestore takes effect immediately if at least as recent as local state
  if (!parsed.active && parsed.renewalStatus === 'revoked') {
    const localUpdated = existing?.updatedAtMs || 0;
    const shouldRevoke =
      Boolean(existing && (isPremiumActive(existing, nowMs) || existing.renewalStatus !== 'revoked')) &&
      parsed.updatedAtMs >= localUpdated;
    if (shouldRevoke) {
      applyPremiumRevocation({
        accountId: canonicalAccountId,
        grantedBy: parsed.approvedBy || parsed.grantedBy || 'firestore_admin',
        nowMs: Math.max(nowMs, parsed.updatedAtMs),
      });
      return {
        firestoreVerified: true,
        changed: true,
        action: 'revoked_from_firestore',
        snapshot: getPremiumStatusSnapshot(canonicalAccountId, nowMs),
      };
    }
    return {
      firestoreVerified: true,
      changed: false,
      action: 'already_up_to_date',
      snapshot: getPremiumStatusSnapshot(canonicalAccountId, nowMs),
    };
  }

  // Expired entitlement must never unlock Premium
  if (!parsed.active || parsed.expiresAtMs <= nowMs) {
    return {
      firestoreVerified: true,
      changed: false,
      action: 'expired_in_firestore',
      snapshot: getPremiumStatusSnapshot(canonicalAccountId, nowMs),
    };
  }

  // Never override a newer local admin revocation
  if (
    existing &&
    existing.renewalStatus === 'revoked' &&
    (existing.updatedAtMs || 0) > parsed.updatedAtMs
  ) {
    return {
      firestoreVerified: true,
      changed: false,
      action: 'already_up_to_date',
      snapshot: getPremiumStatusSnapshot(canonicalAccountId, nowMs),
    };
  }

  // Check if local state already reflects this exact or newer active expiry
  if (
    existing &&
    isPremiumActive(existing, nowMs) &&
    existing.expiresAtMs >= parsed.expiresAtMs &&
    existing.orderId === parsed.orderId
  ) {
    return {
      firestoreVerified: true,
      changed: false,
      action: 'already_up_to_date',
      snapshot: getPremiumStatusSnapshot(canonicalAccountId, nowMs),
    };
  }

  // Apply exact verified Firestore entitlement without double-extending
  const nextExpiry =
    existing && isPremiumActive(existing, nowMs)
      ? Math.max(existing.expiresAtMs, parsed.expiresAtMs)
      : parsed.expiresAtMs;

  const nextRec: PremiumRecord = {
    accountId: canonicalAccountId,
    active: true,
    expiresAtMs: nextExpiry,
    grantedBy: parsed.grantedBy || parsed.approvedBy || existing?.grantedBy || 'firestore_admin',
    updatedAtMs: Math.max(nowMs, parsed.updatedAtMs),
    planId: parsed.planId || existing?.planId || 'premium_30d',
    planName: parsed.planName || existing?.planName || 'Eternal Realms Premium (30 Days)',
    durationDays: parsed.durationDays || existing?.durationDays || 30,
    activatedAtMs: existing?.activatedAtMs || parsed.activatedAtMs || parsed.approvedAtMs || nowMs,
    approvedAtMs: parsed.approvedAtMs || existing?.approvedAtMs || parsed.updatedAtMs,
    approvedBy: parsed.approvedBy || parsed.grantedBy || existing?.approvedBy || 'firestore_admin',
    renewalStatus: parsed.renewalStatus === 'active' ? 'manual' : 'one_time',
    paymentReference: parsed.paymentReference || existing?.paymentReference || parsed.orderId,
    orderId: parsed.orderId || existing?.orderId,
    lastTransactionId: parsed.lastTransactionId || existing?.lastTransactionId,
    syncStatus: 'synced',
    lastSyncedAtMs: nowMs,
    syncVersion: Math.max((existing?.syncVersion || 0) + 1, parsed.syncVersion),
    pendingNotification: {
      kind: existing && isPremiumActive(existing, nowMs) ? 'extended' : 'activated',
      message: `Your Premium Membership is active until ${new Date(nextExpiry).toISOString().slice(0, 10)}.`,
      createdAtMs: nowMs,
      orderId: parsed.orderId,
      expiresAtMs: nextExpiry,
    },
  };

  setPremiumRecord(nextRec, true);
  flushExpansionStateSync();

  return {
    firestoreVerified: true,
    changed: true,
    action: 'activated_from_firestore',
    snapshot: getPremiumStatusSnapshot(canonicalAccountId, nowMs),
  };
}

/**
 * Verifies a player's Firestore guild membership using their verified Firebase ID token
 * before reflecting a Firestore-only guild tag/channel onto the authoritative game server.
 */
export async function verifyFirestoreGuildMembership(
  guildId: string,
  idToken: string
): Promise<{ guildId: string; guildTag: string; uid: string } | null> {
  const safeGuildId = typeof guildId === 'string' ? guildId.trim() : '';
  const token = typeof idToken === 'string' ? idToken.trim() : '';
  if (!safeGuildId || !/^[a-zA-Z0-9_-]{3,128}$/.test(safeGuildId) || !token) {
    return null;
  }
  const claims = await verifyFirebaseIdToken(token);
  if (!claims || !claims.uid) return null;

  const { projectId, firestoreDatabaseId } = readFirebaseConfig();
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents`;
  const headers = { Authorization: `Bearer ${token}` };

  try {
    const [guildRes, memberRes] = await Promise.all([
      fetch(`${baseUrl}/guilds/${encodeURIComponent(safeGuildId)}`, { headers }),
      fetch(
        `${baseUrl}/guilds/${encodeURIComponent(safeGuildId)}/members/${encodeURIComponent(claims.uid)}`,
        { headers }
      ),
    ]);
    if (!guildRes.ok || !memberRes.ok) return null;
    const guildDoc = (await guildRes.json()) as FirestoreRestDocument;
    const memberDoc = (await memberRes.json()) as FirestoreRestDocument;
    if (!guildDoc?.fields || !memberDoc?.fields) return null;
    const memberUid = readStr(memberDoc.fields, 'uid') || '';
    const guildTag = (readStr(guildDoc.fields, 'tag') || '').slice(0, 5);
    if (memberUid !== claims.uid || guildTag.length < 2) return null;
    return { guildId: safeGuildId, guildTag, uid: claims.uid };
  } catch {
    return null;
  }
}

