import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  increment,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  CURRENT_RUNE_MIGRATION_VERSION,
  ITEMS,
  MAX_FEED_SECONDS,
  getEffectiveFeedSeconds,
  migrateLegacyRunes,
  normalizeFloor,
  sanitizeAppearance,
  sanitizeDailyClaimDate,
  sanitizeRuneCompensationNotice,
  type CharacterData,
  type EquipSlot,
  type VocationId,
  type ZoneId,
} from '../shared/gameData';
import {
  assertNoProtectedDocDeletion,
  canLinkCharacterByEmail,
  evaluateCloudOverwriteGuard,
  isAccountProfileOverwriteSafe,
  mergeAccountCharacterIdsUnion,
  sanitizeEmailDocId,
} from '../shared/cloudSyncGuard';
import {
  WORLD_MAX_X,
  WORLD_MAX_Z,
  WORLD_MIN_X,
  WORLD_MIN_Z,
} from '../shared/worldGrid';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
  detail?: Record<string, unknown>
): never {
  const baseMessage = error instanceof Error ? error.message : String(error);
  const errorWithDetail = detail ? `${baseMessage} | detail=${JSON.stringify(detail)}` : baseMessage;
  const errInfo: FirestoreErrorInfo = {
    error: errorWithDetail,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function subscribeAuth(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle(): Promise<User> {
  try {
    const res = await signInWithPopup(auth, googleProvider);
    return res.user;
  } catch (error: any) {
    const code = error?.code || '';
    const msg = error?.message || String(error);
    if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
      try {
        await signInWithRedirect(auth, googleProvider);
        const redirectRes = await getRedirectResult(auth);
        if (redirectRes?.user) return redirectRes.user;
      } catch (redirectErr) {
        console.warn('Redirect sign-in fallback also failed:', redirectErr);
      }
      throw new Error(
        `Firebase Authentication error (auth/unauthorized-domain): The domain "${window.location.hostname}" is not authorized in your Firebase console for project "turnkey-ego-tflln". Please open your Firebase Console -> Authentication -> Settings -> Authorized domains and click "Add domain" to add "${window.location.hostname}".`
      );
    }
    throw error;
  }
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function signInWithEmail(email: string, pass: string): Promise<User> {
  const res = await signInWithEmailAndPassword(auth, email, pass);
  return res.user;
}

export async function signUpWithEmail(email: string, pass: string): Promise<User> {
  const res = await createUserWithEmailAndPassword(auth, email, pass);
  return res.user;
}

function sanitizeCharacterName(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 24);
  return cleaned.length >= 2 ? cleaned : 'Adventurer';
}

const VALID_VOCATIONS: VocationId[] = ['knight', 'sorcerer', 'druid', 'paladin'];
const VALID_ZONES: ZoneId[] = [
  'eldoria',
  'eldoria_harbor',
  'greenwood',
  'ruins',
  'dark_cave',
  'frostpeak',
  'venom_marsh',
  'catacombs',
  'infernal_abyss',
  'port_solis',
  'solis_shores',
  'solis_cove',
  'solis_abyss',
  'aetherport',
  'darkwood_forest',
  'north_desert',
  'egypt',
  'underworld_caves',
  'frozen_harbor',
  'glacial_ridge',
  'frostwood_forest',
  'frozen_citadel_ruins',
  'rimepeak_caverns',
  'frost_sanctum',
];

function sanitizeVocation(raw: unknown): VocationId {
  return typeof raw === 'string' && VALID_VOCATIONS.includes(raw as VocationId)
    ? (raw as VocationId)
    : 'knight';
}

function sanitizeZone(raw: unknown): ZoneId {
  return typeof raw === 'string' && VALID_ZONES.includes(raw as ZoneId)
    ? (raw as ZoneId)
    : 'eldoria';
}

function sanitizeQuests(raw: unknown): CharacterData['quests'] {
  const out: CharacterData['quests'] = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!k || !v || typeof v !== 'object') continue;
    const entry = v as Record<string, unknown>;
    const status =
      entry.status === 'in_progress' || entry.status === 'completed' ? entry.status : 'available';
    out[k.slice(0, 48)] = {
      kills: Math.max(0, Math.floor(Number(entry.kills) || 0)),
      claimed: Boolean(entry.claimed),
      status,
      stepIndex: Math.max(0, Math.floor(Number(entry.stepIndex) || 0)),
      stepProgress: Math.max(0, Math.floor(Number(entry.stepProgress) || 0)),
    };
  }
  return out;
}

function sanitizeSlots(raw: unknown, maxSlots: number): CharacterData['backpack'] {
  if (!Array.isArray(raw)) return [];
  const out: CharacterData['backpack'] = [];
  const seenUids = new Set<string>();
  for (const entry of raw) {
    if (out.length >= maxSlots) break;
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const rawUid = String(item.uid || '').trim().slice(0, 64);
    const itemId = String(item.itemId || '').trim().slice(0, 64);
    if (!itemId) continue;
    const def = ITEMS[itemId];
    const isLegacy = itemId === 'sd_rune' || itemId === 'gfb_rune';
    if (!def && !isLegacy) continue;
    const maxStack = def ? (def.stackable ? Math.max(2, def.maxStack || 100) : 1) : 100;
    const qtyNum = Number(item.qty);
    const qty = Number.isFinite(qtyNum) ? Math.max(1, Math.min(maxStack, Math.floor(qtyNum))) : 1;
    const uid = rawUid && !seenUids.has(rawUid) ? rawUid : `bp-${Date.now().toString(36)}-${out.length}`;
    seenUids.add(uid);
    out.push({ uid, itemId, qty });
  }
  return out;
}

const VALID_EQUIP_SLOTS: EquipSlot[] = [
  'head',
  'armor',
  'legs',
  'boots',
  'weapon',
  'shield',
  'amulet',
  'ring',
  'backpack',
  'ammo',
];

function sanitizeEquipment(raw: unknown): CharacterData['equipment'] {
  const out: CharacterData['equipment'] = {};
  if (!raw || typeof raw !== 'object') return out;
  const src = raw as Record<string, unknown>;
  for (const slot of VALID_EQUIP_SLOTS) {
    const val = src[slot];
    if (typeof val !== 'string') continue;
    const def = ITEMS[val];
    if (!def) continue;
    if (def.slot === slot) {
      out[slot] = def.id;
    } else if (
      slot === 'shield' &&
      (def.subType === 'arrow' || def.subType === 'bolt') &&
      !out.ammo
    ) {
      out.ammo = def.id;
    }
  }
  return out;
}

function sanitizeSkills(raw: unknown, vocation: VocationId): CharacterData['skills'] {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, { level?: number; progress?: number } | undefined>;
  const clampEntry = (entry: { level?: number; progress?: number } | undefined, minLevel: number, fallbackLevel: number) => {
    const rawLevel = typeof entry?.level === 'number' && Number.isFinite(entry.level) ? Math.floor(entry.level) : fallbackLevel;
    const rawProg = typeof entry?.progress === 'number' && Number.isFinite(entry.progress) ? entry.progress : 0;
    return {
      level: Math.max(minLevel, Math.min(300, rawLevel)),
      progress: Math.round(Math.max(0, Math.min(100, rawProg)) * 100) / 100,
    };
  };
  return {
    magic: clampEntry(src.magic, 1, vocation === 'sorcerer' || vocation === 'druid' ? 5 : 1),
    sword: clampEntry(src.sword, 10, vocation === 'knight' ? 14 : 10),
    axe: clampEntry(src.axe, 10, 10),
    club: clampEntry(src.club, 10, 10),
    distance: clampEntry(src.distance, 10, vocation === 'paladin' ? 15 : 10),
    shielding: clampEntry(src.shielding, 10, vocation === 'knight' ? 14 : 10),
    fishing: clampEntry(src.fishing, 10, 10),
  };
}

const CONFIRMED_CLOUD_SEQ_STORAGE_PREFIX = 'er_confirmed_cloud_seq_v1:';
const confirmedCloudSaveSeqByDocId = new Map<string, number>();

export function getConfirmedCloudSaveSeq(docId: string): number {
  const mem = confirmedCloudSaveSeqByDocId.get(docId);
  if (typeof mem === 'number' && Number.isFinite(mem) && mem >= 0) {
    return Math.floor(mem);
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = Number(window.localStorage.getItem(`${CONFIRMED_CLOUD_SEQ_STORAGE_PREFIX}${docId}`));
      if (Number.isFinite(raw) && raw >= 0) {
        const clean = Math.floor(raw);
        confirmedCloudSaveSeqByDocId.set(docId, clean);
        return clean;
      }
    }
  } catch {
    // ignore storage read errors
  }
  return 0;
}

function setConfirmedCloudSaveSeq(docId: string, seq: number): void {
  const clean = Math.max(0, Math.min(999999999, Math.floor(seq)));
  confirmedCloudSaveSeqByDocId.set(docId, clean);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(`${CONFIRMED_CLOUD_SEQ_STORAGE_PREFIX}${docId}`, String(clean));
    }
  } catch {
    // ignore storage write errors
  }
}

export function docToCharacterData(docId: string, uidFallback: string, data: Record<string, unknown>): CharacterData {
  const vocation = sanitizeVocation(data.vocation);
  const loadedSaveSeq =
    typeof data.saveSeq === 'number' && Number.isFinite(data.saveSeq) ? Math.max(0, Math.floor(data.saveSeq)) : 0;
  setConfirmedCloudSaveSeq(docId, loadedSaveSeq);
  const sanitizedEq = sanitizeEquipment(data.equipment);
  const maxSoul =
    typeof data.maxSoul === 'number' && Number.isFinite(data.maxSoul) && data.maxSoul > 0
      ? Math.max(100, Math.min(200, Math.floor(data.maxSoul)))
      : 100;
  const soul =
    typeof data.soul === 'number' && Number.isFinite(data.soul) && data.soul >= 0
      ? Math.min(maxSoul, Math.floor(data.soul))
      : maxSoul;
  const ammoCount = sanitizedEq.ammo
    ? typeof data.ammoCount === 'number' && Number.isFinite(data.ammoCount) && data.ammoCount > 0
      ? Math.min(100, Math.floor(data.ammoCount))
      : 1
    : 0;
  const rawBackpack = Array.isArray(data.backpack) ? [...data.backpack] : [];
  const rawDepot = Array.isArray(data.depot) ? [...data.depot] : [];

  const feedSeconds =
    typeof data.feedSeconds === 'number' && Number.isFinite(data.feedSeconds)
      ? Math.max(0, Math.min(MAX_FEED_SECONDS, Math.floor(data.feedSeconds)))
      : undefined;

  return {
    id: docId,
    ownerUid: String(data.ownerUid || uidFallback),
    name: String(data.name || 'Adventurer'),
    vocation,
    level: Number(data.level || 1),
    xp: Number(data.xp || 0),
    hp: Number(data.hp || 150),
    maxHp: Number(data.maxHp || 150),
    mp: Number(data.mp || 60),
    maxMp: Number(data.maxMp || 60),
    ...(feedSeconds !== undefined ? { feedSeconds } : {}),
    soul,
    maxSoul,
    gold: Math.max(0, Math.min(999999999, Math.floor(Number(data.gold || 0)))),
    bankGold: typeof data.bankGold === 'number' && Number.isFinite(data.bankGold) ? Math.max(0, Math.floor(data.bankGold)) : 0,
    blessings: typeof data.blessings === 'number' && Number.isFinite(data.blessings) ? Math.max(0, Math.min(5, Math.floor(data.blessings))) : 0,
    skills: sanitizeSkills(data.skills, vocation),
    equipment: sanitizedEq,
    ammoCount,
    backpack: sanitizeSlots(rawBackpack, 24),
    depot: sanitizeSlots(rawDepot, 40),
    quests: sanitizeQuests(data.quests),
    zone: sanitizeZone(data.zone),
    posX: typeof data.posX === 'number' && Number.isFinite(data.posX) ? data.posX : 3,
    posZ: typeof data.posZ === 'number' && Number.isFinite(data.posZ) ? data.posZ : 5,
    floor: normalizeFloor(data.floor),
    guildId: String(data.guildId || ''),
    appearance: sanitizeAppearance(
      (data.appearance && typeof data.appearance === 'object' ? data.appearance : undefined) as CharacterData['appearance'],
      vocation
    ),
    saveSeq: loadedSaveSeq,
    dailyStreak:
      typeof data.dailyStreak === 'number' && Number.isFinite(data.dailyStreak)
        ? Math.max(0, Math.min(10000, Math.floor(data.dailyStreak)))
        : 0,
    lastDailyClaimDate: sanitizeDailyClaimDate(data.lastDailyClaimDate),
    runeMigrationVersion:
      typeof data.runeMigrationVersion === 'number'
        ? data.runeMigrationVersion
        : undefined,
    runeCompensationNotice: sanitizeRuneCompensationNotice(data.runeCompensationNotice),
  };
}

export async function loadCharacterFromFirestore(docId: string, ownerUid = docId): Promise<CharacterData | null> {
  const path = `characters/${docId}`;
  try {
    const snap = await getDoc(doc(db, 'characters', docId));
    if (!snap.exists()) return null;
    return docToCharacterData(docId, ownerUid, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface UserAccountProfile {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  providerId: string;
  characterIds: string[];
}

export async function loadAccountProfileFromFirestore(uid: string): Promise<UserAccountProfile | null> {
  if (!uid) return null;
  const path = `accounts/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'accounts', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return {
      uid: String(data.uid || uid),
      email: typeof data.email === 'string' ? data.email : '',
      displayName: typeof data.displayName === 'string' ? data.displayName : '',
      emailVerified: data.emailVerified === true,
      providerId: typeof data.providerId === 'string' ? data.providerId : '',
      characterIds: mergeAccountCharacterIdsUnion(
        Array.isArray(data.characterIds) ? data.characterIds : [],
        []
      ),
    };
  } catch (error) {
    console.warn(`Firestore account profile load warning (${path}):`, error);
    return null;
  }
}

const accountSyncQueueByUid = new Map<string, Promise<UserAccountProfile | null>>();

/**
 * Permanently creates or updates `/accounts/{uid}` in Firestore for BOTH verified and unverified
 * authenticated Firebase users. Uses getDocFromServer + monotonic union of characterIds so
 * empty/default loads or offline cache misses can NEVER wipe existing account metadata.
 */
export async function syncAccountProfileInFirestore(
  firebaseUser: Pick<User, 'uid' | 'email' | 'displayName' | 'emailVerified' | 'providerData'> | null,
  additionalCharacterIds: readonly string[] = []
): Promise<UserAccountProfile | null> {
  const currentUid = auth.currentUser?.uid || null;
  if (!firebaseUser || !firebaseUser.uid || !currentUid || currentUid !== firebaseUser.uid) {
    return null;
  }
  const uid = firebaseUser.uid;
  const prevTask = accountSyncQueueByUid.get(uid) ?? Promise.resolve(null);
  const run = async (): Promise<UserAccountProfile | null> => {
    const path = `accounts/${uid}`;
    const ref = doc(db, 'accounts', uid);
    let existingSnap;
    try {
      try {
        existingSnap = await getDocFromServer(ref);
      } catch (serverErr) {
        const msg = serverErr instanceof Error ? serverErr.message : String(serverErr);
        if (msg.includes('offline') || msg.includes('unavailable')) {
          const cacheSnap = await getDoc(ref);
          if (!cacheSnap.exists()) {
            return null;
          }
          existingSnap = cacheSnap;
        } else {
          throw serverErr;
        }
      }
    } catch (error) {
      console.warn(`Firestore account profile pre-read deferred (${path}):`, error);
      return null;
    }

    const incomingEmail = (firebaseUser.email || '').trim().slice(0, 160);
    const incomingDisplayName = (firebaseUser.displayName || '').trim().slice(0, 64);
    const incomingProvider =
      (firebaseUser.providerData?.[0]?.providerId || (incomingEmail ? 'password' : 'firebase')).slice(0, 64);

    try {
      if (!existingSnap.exists()) {
        const mergedIds = mergeAccountCharacterIdsUnion([], additionalCharacterIds);
        const createPayload = {
          uid,
          email: incomingEmail,
          displayName: incomingDisplayName,
          emailVerified: firebaseUser.emailVerified === true,
          providerId: incomingProvider,
          characterIds: mergedIds,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          lastLoginAt: serverTimestamp(),
        };
        await setDoc(ref, createPayload);
        return {
          uid,
          email: incomingEmail,
          displayName: incomingDisplayName,
          emailVerified: firebaseUser.emailVerified === true,
          providerId: incomingProvider,
          characterIds: mergedIds,
        };
      }

      const existingData = (existingSnap.data() || {}) as Record<string, unknown>;
      const existingIds = Array.isArray(existingData.characterIds) ? existingData.characterIds : [];
      const mergedIds = mergeAccountCharacterIdsUnion(existingIds, additionalCharacterIds);
      const guard = isAccountProfileOverwriteSafe({
        existing: existingData,
        incoming: { uid, characterIds: mergedIds },
      });
      if (!guard.allowed) {
        console.warn(`Blocked unsafe account profile write to ${path}: ${guard.reason}`);
        return null;
      }

      const nextEmail =
        incomingEmail || (typeof existingData.email === 'string' ? existingData.email.slice(0, 160) : '');
      const nextDisplayName =
        incomingDisplayName ||
        (typeof existingData.displayName === 'string' ? existingData.displayName.slice(0, 64) : '');
      const nextProvider =
        incomingProvider ||
        (typeof existingData.providerId === 'string' ? existingData.providerId.slice(0, 64) : '');
      const nextVerified = firebaseUser.emailVerified === true || existingData.emailVerified === true;

      const updatePayload: Record<string, unknown> = {
        uid,
        email: nextEmail,
        displayName: nextDisplayName,
        emailVerified: nextVerified,
        providerId: nextProvider,
        characterIds: mergedIds,
        updatedAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      };
      const hasValidCreatedAt = Boolean(
        existingData.createdAt &&
          typeof (existingData.createdAt as { toMillis?: unknown }).toMillis === 'function'
      );
      if (!hasValidCreatedAt) {
        updatePayload.createdAt = serverTimestamp();
      }
      await updateDoc(ref, updatePayload);
      return {
        uid,
        email: nextEmail,
        displayName: nextDisplayName,
        emailVerified: nextVerified,
        providerId: nextProvider,
        characterIds: mergedIds,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };
  const nextTask = prevTask.then(run, run);
  accountSyncQueueByUid.set(uid, nextTask);
  try {
    return await nextTask;
  } finally {
    if (accountSyncQueueByUid.get(uid) === nextTask) {
      accountSyncQueueByUid.delete(uid);
    }
  }
}

export function assertNoAccountOrCharacterDeletion(path: string): void {
  assertNoProtectedDocDeletion(path);
}

export async function loadAllUserCharactersWithStatusFromFirestore(
  uid: string,
  email?: string | null,
  emailVerified?: boolean
): Promise<{ characters: CharacterData[]; hadReadError: boolean }> {
  const byId = new Map<string, CharacterData>();
  const rawEmail = (email ?? auth.currentUser?.email ?? '').trim();
  const isVerifiedEmail = emailVerified ?? auth.currentUser?.emailVerified === true;
  const emailKey = isVerifiedEmail && rawEmail ? rawEmail : null;
  let hadReadError = false;

  // 1. Query by ownerUid == uid (works identically for verified and unverified accounts)
  try {
    const q1 = query(collection(db, 'characters'), where('ownerUid', '==', uid));
    const snap1 = await getDocs(q1);
    for (const d of snap1.docs) {
      byId.set(d.id, docToCharacterData(d.id, uid, d.data() as Record<string, unknown>));
    }
  } catch (error) {
    hadReadError = true;
    console.warn('Firestore multi-character query by UID warning:', error);
  }

  // 2. Query by ownerUid == email ONLY when Firebase reports email_verified === true
  if (emailKey) {
    try {
      const q2 = query(collection(db, 'characters'), where('ownerUid', '==', emailKey));
      const snap2 = await getDocs(q2);
      for (const d of snap2.docs) {
        byId.set(d.id, docToCharacterData(d.id, emailKey, d.data() as Record<string, unknown>));
      }
    } catch (error) {
      hadReadError = true;
      console.warn('Firestore multi-character query by email warning:', error);
    }
  }

  // 3. Direct document lookup for uid
  if (!byId.has(uid)) {
    try {
      const legacy = await loadCharacterFromFirestore(uid, uid);
      if (legacy) byId.set(uid, legacy);
    } catch {
      hadReadError = true;
    }
  }

  // 4. Direct document lookup for email-based document ID (verified emails only)
  if (emailKey) {
    try {
      const emailDocId = sanitizeEmailDocId(emailKey);
      if (emailDocId && !byId.has(emailDocId)) {
        const emailSnap = await getDoc(doc(db, 'characters', emailDocId));
        if (emailSnap.exists()) {
          byId.set(emailDocId, docToCharacterData(emailDocId, emailKey, emailSnap.data() as Record<string, unknown>));
        }
      }
    } catch {
      hadReadError = true;
    }
  }

  // 5. Fallback recovery from /accounts/{uid}.characterIds if any owned ID was missed by query
  try {
    const profile = await loadAccountProfileFromFirestore(uid);
    if (profile && profile.characterIds.length > 0) {
      for (const cid of profile.characterIds) {
        if (!cid || byId.has(cid)) continue;
        try {
          const charSnap = await getDoc(doc(db, 'characters', cid));
          if (charSnap.exists()) {
            byId.set(cid, docToCharacterData(cid, uid, charSnap.data() as Record<string, unknown>));
          }
        } catch {
          hadReadError = true;
        }
      }
    }
  } catch {
    // non-fatal account profile fallback
  }

  const characters = Array.from(byId.values()).sort((a, b) => b.level - a.level || b.xp - a.xp);
  return { characters, hadReadError };
}

export async function loadAllUserCharactersFromFirestore(
  uid: string,
  email?: string | null,
  emailVerified?: boolean
): Promise<CharacterData[]> {
  const res = await loadAllUserCharactersWithStatusFromFirestore(uid, email, emailVerified);
  return res.characters;
}

export { sanitizeEmailDocId };

export function isCloudSyncableCharacterId(
  docId: string,
  ownerUid: string,
  ownerEmail?: string | null,
  emailVerified?: boolean
): boolean {
  if (!docId) return false;
  if (docId === ownerUid || /^ch_[a-zA-Z0-9_-]{1,125}$/.test(docId)) {
    return true;
  }
  const effectiveEmail = ownerEmail ?? auth.currentUser?.email ?? null;
  const effectiveVerified = emailVerified ?? auth.currentUser?.emailVerified === true;
  return canLinkCharacterByEmail({
    docId,
    email: effectiveEmail,
    emailVerified: effectiveVerified,
  });
}

export interface CloudSaveResult {
  docId: string;
  saveSeq: number;
  mode: 'create' | 'updateDoc';
}

export interface CloudSaveOptions {
  authoritative?: boolean;
  allowNew?: boolean;
}

function isLikelyStarterStubPayload(char: CharacterData): boolean {
  const bankGold = Number(char.bankGold || 0);
  const blessings = Number(char.blessings || 0);
  const depotLen = Array.isArray(char.depot) ? char.depot.length : 0;
  if (bankGold > 0 || blessings > 0 || depotLen > 0) return false;
  const bp = Array.isArray(char.backpack) ? char.backpack : [];
  const allStarterUids = bp.length <= 6 && bp.every((s) => typeof s?.uid === 'string' && s.uid.startsWith('bp-'));
  const seq = typeof char.saveSeq === 'number' && Number.isFinite(char.saveSeq) ? Math.floor(char.saveSeq) : 0;
  return allStarterUids && seq === 0;
}

const cloudSaveQueueByDocId = new Map<string, Promise<unknown>>();

export async function saveCharacterToFirestore(
  ownerUid: string,
  char: CharacterData,
  targetDocId?: string,
  options?: CloudSaveOptions
): Promise<CloudSaveResult | null> {
  if (!options?.authoritative && !options?.allowNew) {
    console.warn('Blocked non-authoritative client Firestore write attempt.');
    return null;
  }
  const authUid = auth.currentUser?.uid || null;
  if (!authUid || authUid !== ownerUid) {
    console.warn('Blocked Firestore write: authenticated user UID mismatch.');
    return null;
  }
  if (
    !char ||
    typeof char.name !== 'string' ||
    !char.name.trim() ||
    !char.skills ||
    typeof char.skills !== 'object' ||
    !char.equipment ||
    typeof char.equipment !== 'object' ||
    !Array.isArray(char.backpack) ||
    !Array.isArray(char.depot) ||
    !Number.isFinite(Number(char.level)) ||
    !Number.isFinite(Number(char.xp))
  ) {
    console.warn('Blocked incomplete character snapshot write to Firestore.');
    return null;
  }

  const isEmailVerified = auth.currentUser?.emailVerified === true;
  const currentEmail = isEmailVerified ? (auth.currentUser?.email || '').trim().toLowerCase() : '';
  const emailDocId = sanitizeEmailDocId(currentEmail);
  const resolvedDocId = (targetDocId || char.id || ownerUid).trim();
  if (!resolvedDocId || resolvedDocId === 'guest-preview' || resolvedDocId.startsWith('guest_')) {
    console.warn(`Blocked guest/preview character write (${resolvedDocId}).`);
    return null;
  }
  if (char.id && char.id !== resolvedDocId && resolvedDocId !== ownerUid) {
    console.warn(`Blocked mismatched character ID write (char.id=${char.id}, docId=${resolvedDocId}).`);
    return null;
  }
  const docId = isCloudSyncableCharacterId(resolvedDocId, ownerUid, currentEmail, isEmailVerified)
    ? resolvedDocId
    : ownerUid;
  const charOwner = typeof char.ownerUid === 'string' ? char.ownerUid.trim() : '';
  const charOwnerLower = charOwner.toLowerCase();
  if (
    charOwner &&
    charOwner !== ownerUid &&
    charOwner !== docId &&
    !charOwner.startsWith('acc_') &&
    !(isEmailVerified && currentEmail && charOwnerLower === currentEmail) &&
    !(isEmailVerified && emailDocId && charOwner === emailDocId)
  ) {
    console.warn(`Blocked character write with invalid ownerUid (${charOwner}).`);
    return null;
  }

  const prevTask = cloudSaveQueueByDocId.get(docId) ?? Promise.resolve();
  const runSave = async (): Promise<CloudSaveResult | null> => {
    return executeSaveCharacterToFirestore({
      authUid,
      ownerUid,
      char,
      docId,
      isEmailVerified,
      currentEmail,
    });
  };
  const nextTask = prevTask.then(runSave, runSave);
  cloudSaveQueueByDocId.set(docId, nextTask);
  try {
    return await nextTask;
  } finally {
    if (cloudSaveQueueByDocId.get(docId) === nextTask) {
      cloudSaveQueueByDocId.delete(docId);
    }
  }
}

async function executeSaveCharacterToFirestore(params: {
  authUid: string;
  ownerUid: string;
  char: CharacterData;
  docId: string;
  isEmailVerified: boolean;
  currentEmail: string;
}): Promise<CloudSaveResult | null> {
  const { authUid, ownerUid, char, docId, isEmailVerified, currentEmail } = params;

  const path = `characters/${docId}`;
  const ref = doc(db, 'characters', docId);
  const vocation = sanitizeVocation(char.vocation);
  const rawX = Number.isFinite(char.posX) ? char.posX : 3;
  const rawZ = Number.isFinite(char.posZ) ? char.posZ : 5;
  const clampedX = Math.max(WORLD_MIN_X, Math.min(WORLD_MAX_X, rawX));
  const clampedZ = Math.max(WORLD_MIN_Z, Math.min(WORLD_MAX_Z, rawZ));
  const sanitizedEq = sanitizeEquipment(char.equipment);
  const maxSoul =
    typeof char.maxSoul === 'number' && Number.isFinite(char.maxSoul) && char.maxSoul > 0
      ? Math.max(100, Math.min(200, Math.floor(char.maxSoul)))
      : 100;
  const soul =
    typeof char.soul === 'number' && Number.isFinite(char.soul) && char.soul >= 0
      ? Math.min(maxSoul, Math.floor(char.soul))
      : maxSoul;
  const ammoCount = sanitizedEq.ammo
    ? typeof char.ammoCount === 'number' && Number.isFinite(char.ammoCount) && char.ammoCount > 0
      ? Math.min(100, Math.floor(char.ammoCount))
      : 1
    : 0;
  const payloadBase = {
    ownerUid,
    name: sanitizeCharacterName(char.name),
    vocation,
    level: Math.max(1, Math.min(500, Math.floor(Number(char.level) || 1))),
    xp: Math.max(0, Math.min(999999999, Math.floor(Number(char.xp) || 0))),
    hp: Math.max(0, Math.min(100000, Math.floor(Number(char.hp) || 0))),
    maxHp: Math.max(50, Math.min(100000, Math.floor(Number(char.maxHp) || 150))),
    mp: Math.max(0, Math.min(100000, Math.floor(Number(char.mp) || 0))),
    maxMp: Math.max(20, Math.min(100000, Math.floor(Number(char.maxMp) || 60))),
    feedSeconds: getEffectiveFeedSeconds(char),
    soul,
    maxSoul,
    gold: Math.max(0, Math.min(999999999, Math.floor(Number(char.gold) || 0))),
    bankGold: Math.max(0, Math.min(999999999, Math.floor(Number(char.bankGold) || 0))),
    blessings: Math.max(0, Math.min(5, Math.floor(Number(char.blessings) || 0))),
    skills: sanitizeSkills(char.skills, vocation),
    equipment: sanitizedEq,
    ammoCount,
    backpack: sanitizeSlots(char.backpack, 24),
    depot: sanitizeSlots(char.depot, 40),
    quests: sanitizeQuests(char.quests),
    zone: sanitizeZone(char.zone),
    posX: clampedX,
    posZ: clampedZ,
    floor: normalizeFloor(char.floor),
    guildId: (char.guildId || '').slice(0, 64),
    appearance: sanitizeAppearance(char.appearance, vocation),
    dailyStreak:
      typeof char.dailyStreak === 'number' && Number.isFinite(char.dailyStreak)
        ? Math.max(0, Math.min(10000, Math.floor(char.dailyStreak)))
        : 0,
    lastDailyClaimDate: sanitizeDailyClaimDate(char.lastDailyClaimDate),
    runeMigrationVersion:
      typeof char.runeMigrationVersion === 'number' && Number.isFinite(char.runeMigrationVersion)
        ? Math.max(0, Math.floor(char.runeMigrationVersion))
        : CURRENT_RUNE_MIGRATION_VERSION,
    runeCompensationNotice: sanitizeRuneCompensationNotice(char.runeCompensationNotice) ?? null,
    updatedAt: serverTimestamp(),
  };

  let existingSnap;
  try {
    try {
      existingSnap = await getDocFromServer(ref);
    } catch (serverErr) {
      const msg = serverErr instanceof Error ? serverErr.message : String(serverErr);
      if (msg.includes('offline') || msg.includes('unavailable')) {
        const cacheSnap = await getDoc(ref);
        // Never allow cache-miss !exists() to trigger setDoc and overwrite an existing server doc.
        if (!cacheSnap.exists()) {
          throw serverErr;
        }
        existingSnap = cacheSnap;
      } else {
        throw serverErr;
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  let writeMode: 'create' | 'updateDoc' = 'create';
  const confirmedSeq = getConfirmedCloudSaveSeq(docId);
  const incomingSeq =
    typeof char.saveSeq === 'number' && Number.isFinite(char.saveSeq)
      ? Math.max(0, Math.floor(char.saveSeq))
      : 0;
  let saveSeqWritten = Math.min(999999999, Math.max(1, confirmedSeq + 1, incomingSeq));
  let payloadKeys: string[] = [];
  const diag: Record<string, unknown> = {
    exists: existingSnap.exists(),
    docId,
    payloadOwnerUid: payloadBase.ownerUid,
    authUid,
    name: payloadBase.name,
    zone: payloadBase.zone,
    vocation: payloadBase.vocation,
    level: payloadBase.level,
    xp: payloadBase.xp,
    hp: payloadBase.hp,
    maxHp: payloadBase.maxHp,
    mp: payloadBase.mp,
    maxMp: payloadBase.maxMp,
    gold: payloadBase.gold,
    bankGold: payloadBase.bankGold,
    blessings: payloadBase.blessings,
    posX: payloadBase.posX,
    posZ: payloadBase.posZ,
    guildId: payloadBase.guildId,
    dailyStreak: payloadBase.dailyStreak,
    lastDailyClaimDate: payloadBase.lastDailyClaimDate,
    backpackLen: payloadBase.backpack.length,
    depotLen: payloadBase.depot.length,
    confirmedSeq,
    incomingSeq,
  };
  try {
    if (!existingSnap.exists()) {
      // Brand new document creation always starts at confirmed sequence 1 (or confirmedSeq + 1)
      // and never advances on failed attempts.
      const createPayload = {
        ...payloadBase,
        saveSeq: saveSeqWritten,
        createdAt: serverTimestamp(),
      };
      payloadKeys = Object.keys(createPayload);
      await setDoc(ref, createPayload);
      setConfirmedCloudSaveSeq(docId, saveSeqWritten);
      return { docId, saveSeq: saveSeqWritten, mode: 'create' };
    } else {
      const existingData = (existingSnap.data() || {}) as Record<string, unknown>;
      const existingLevel = Number(existingData.level || 1);
      const existingXp = Number(existingData.xp || 0);
      const existingBankGold = Number(existingData.bankGold || 0);
      const existingSeq =
        typeof existingData.saveSeq === 'number' && Number.isFinite(existingData.saveSeq)
          ? Math.max(0, Math.floor(existingData.saveSeq))
          : 0;

      const guardResult = evaluateCloudOverwriteGuard({
        existing: existingData,
        incoming: {
          ...char,
          ...payloadBase,
          saveSeq: incomingSeq,
        },
        confirmedSeq,
      });
      if (!guardResult.allowed) {
        console.warn(`Blocked stale/regressive cloud write to ${path}: ${guardResult.reason}`);
        return null;
      }

      const existingOwner = typeof existingData.ownerUid === 'string' ? existingData.ownerUid.trim() : '';
      const existingOwnerMatches =
        !existingOwner ||
        existingOwner === ownerUid ||
        Boolean(isEmailVerified && currentEmail && existingOwner.toLowerCase() === currentEmail);
      if (existingOwner && !existingOwnerMatches) {
        throw new Error(`Owner mismatch on ${path}; refusing to modify another user's character.`);
      }
      const nextSeq = Math.min(999999999, Math.max(existingSeq, confirmedSeq, incomingSeq) + 1);
      saveSeqWritten = nextSeq;
      const hasValidCreatedAt = Boolean(
        existingData.createdAt &&
          typeof (existingData.createdAt as { toMillis?: unknown }).toMillis === 'function'
      );
      Object.assign(diag, {
        hasValidCreatedAt,
        existingOwnerMatches,
        existingSeq,
        existingLevel,
        existingXp,
        existingGold: Number(existingData.gold || 0),
        existingBankGold,
        floor: payloadBase.floor,
        feedSeconds: payloadBase.feedSeconds,
        ammoCount: payloadBase.ammoCount,
        soul: payloadBase.soul,
        maxSoul: payloadBase.maxSoul,
        nextSeq,
        backpack0: payloadBase.backpack[0] ?? null,
        depot0: payloadBase.depot[0] ?? null,
        existingKeys: Object.keys(existingData),
      });
      writeMode = 'updateDoc';
      const { ownerUid: _omitOwner, ...updatable } = payloadBase;
      const updatePayload: Record<string, unknown> = {
        ...updatable,
        saveSeq: nextSeq,
      };
      if (!existingData.ownerUid) {
        updatePayload.ownerUid = ownerUid;
      }
      if (!hasValidCreatedAt) {
        updatePayload.createdAt = serverTimestamp();
      }
      payloadKeys = Object.keys(updatePayload);
      // Never overwrite an existing character document with setDoc; always merge fields with updateDoc.
      await updateDoc(ref, updatePayload);
      setConfirmedCloudSaveSeq(docId, nextSeq);
      return { docId, saveSeq: nextSeq, mode: 'updateDoc' };
    }
  } catch (error) {
    diag.writeMode = writeMode;
    diag.saveSeqWritten = saveSeqWritten;
    diag.payloadKeys = payloadKeys;
    try {
      const tokenRes = await auth.currentUser?.getIdTokenResult();
      if (tokenRes) {
        diag.emailVerifiedClaim = tokenRes.claims?.email_verified ?? null;
        diag.signInProvider = tokenRes.signInProvider ?? null;
      }
    } catch {
      // ignore token inspection failure
    }
    handleFirestoreError(error, OperationType.WRITE, path, diag);
  }
}

export interface GuildRecord {
  id: string;
  name: string;
  tag: string;
  description: string;
  leaderUid: string;
  leaderName: string;
  memberCount: number;
}

export interface GuildMemberRecord {
  uid: string;
  characterName: string;
  vocation: VocationId;
  level: number;
  rank: 'leader' | 'officer' | 'member';
}

export async function listGuilds(): Promise<GuildRecord[]> {
  const path = 'guilds';
  try {
    const q = query(collection(db, 'guilds'), where('memberCount', '>=', 1));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name || ''),
        tag: String(data.tag || ''),
        description: String(data.description || ''),
        leaderUid: String(data.leaderUid || ''),
        leaderName: String(data.leaderName || ''),
        memberCount: Number(data.memberCount || 1),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listGuildMembers(guildId: string): Promise<GuildMemberRecord[]> {
  const path = `guilds/${guildId}/members`;
  try {
    const snap = await getDocs(collection(db, 'guilds', guildId, 'members'));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid || d.id),
        characterName: String(data.characterName || 'Adventurer'),
        vocation: data.vocation as VocationId,
        level: Number(data.level || 1),
        rank: (data.rank || 'member') as 'leader' | 'officer' | 'member',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createGuild(
  uid: string,
  char: CharacterData,
  name: string,
  tag: string,
  description: string
): Promise<GuildRecord> {
  const cleanName = name.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 32);
  const cleanTag = tag.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  const cleanDesc = description.trim().slice(0, 200);
  if (cleanName.length < 3) throw new Error('Guild name must be at least 3 characters.');
  if (cleanTag.length < 2) throw new Error('Guild tag must be 2–5 alphanumeric characters.');

  const guildId = `guild_${Date.now().toString(36)}_${uid.slice(0, 6)}`;
  const path = `guilds/${guildId}`;
  try {
    const batch = writeBatch(db);
    const guildRef = doc(db, 'guilds', guildId);
    const memberRef = doc(db, 'guilds', guildId, 'members', uid);
    batch.set(guildRef, {
      name: cleanName,
      tag: cleanTag,
      description: cleanDesc,
      leaderUid: uid,
      leaderName: sanitizeCharacterName(char.name),
      memberCount: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(memberRef, {
      uid,
      characterName: sanitizeCharacterName(char.name),
      vocation: char.vocation,
      level: Math.max(1, Math.floor(char.level)),
      rank: 'leader',
      joinedAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      id: guildId,
      name: cleanName,
      tag: cleanTag,
      description: cleanDesc,
      leaderUid: uid,
      leaderName: sanitizeCharacterName(char.name),
      memberCount: 1,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function joinGuild(guildId: string, uid: string, char: CharacterData): Promise<void> {
  const path = `guilds/${guildId}/members/${uid}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'guilds', guildId, 'members', uid), {
      uid,
      characterName: sanitizeCharacterName(char.name),
      vocation: char.vocation,
      level: Math.max(1, Math.floor(char.level)),
      rank: 'member',
      joinedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'guilds', guildId), {
      memberCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function leaveGuild(guildId: string, uid: string): Promise<void> {
  const path = `guilds/${guildId}/members/${uid}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'guilds', guildId, 'members', uid));
    batch.update(doc(db, 'guilds', guildId), {
      memberCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateGuildMemberRank(
  guildId: string,
  memberUid: string,
  rank: 'officer' | 'member'
): Promise<void> {
  const path = `guilds/${guildId}/members/${memberUid}`;
  try {
    await updateDoc(doc(db, 'guilds', guildId, 'members', memberUid), {
      rank,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function kickGuildMember(guildId: string, memberUid: string): Promise<void> {
  const path = `guilds/${guildId}/members/${memberUid}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'guilds', guildId, 'members', memberUid));
    batch.update(doc(db, 'guilds', guildId), {
      memberCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
