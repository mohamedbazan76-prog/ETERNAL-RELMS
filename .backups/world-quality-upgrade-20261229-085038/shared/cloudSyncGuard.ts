import type { CharacterData } from './gameData.ts';

export function sanitizeEmailDocId(email: string | null | undefined): string {
  const norm = typeof email === 'string' ? email.trim().toLowerCase() : '';
  return norm ? norm.replace(/[^a-zA-Z0-9_-]/g, '_') : '';
}

export interface EmailLinkCheckInput {
  docId?: string | null;
  ownerUidField?: string | null;
  email?: string | null;
  emailVerified?: boolean | null;
}

/**
 * Email-based character linking / ownership matching is strictly permitted ONLY when
 * Firebase reports emailVerified === true. Unverified tokens must never match or claim
 * records stored under an email ownerUid or email-derived document ID.
 */
export function canLinkCharacterByEmail(input: EmailLinkCheckInput): boolean {
  if (input.emailVerified !== true) return false;
  const normEmail = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  if (!normEmail) return false;
  const expectedEmailDocId = sanitizeEmailDocId(normEmail);
  const candidateDocId = typeof input.docId === 'string' ? input.docId.trim() : '';
  const candidateOwner = typeof input.ownerUidField === 'string' ? input.ownerUidField.trim() : '';

  if (candidateOwner && candidateOwner.toLowerCase() === normEmail) return true;
  if (expectedEmailDocId && candidateOwner === expectedEmailDocId) return true;
  if (expectedEmailDocId && candidateDocId === expectedEmailDocId) return true;
  return false;
}

export function isLikelyStarterStubCharacter(char: Partial<CharacterData> | null | undefined): boolean {
  if (!char || typeof char !== 'object') return false;
  const bankGold = Number(char.bankGold || 0);
  const blessings = Number(char.blessings || 0);
  const depotLen = Array.isArray(char.depot) ? char.depot.length : 0;
  if (bankGold > 0 || blessings > 0 || depotLen > 0) return false;
  const bp = Array.isArray(char.backpack) ? char.backpack : [];
  const allStarterUids =
    bp.length <= 6 && bp.every((s) => typeof s?.uid === 'string' && s.uid.startsWith('bp-'));
  const seq =
    typeof char.saveSeq === 'number' && Number.isFinite(char.saveSeq) ? Math.floor(char.saveSeq) : 0;
  return allStarterUids && seq === 0;
}

function hasVaultProgress(char: Partial<CharacterData> | null | undefined): boolean {
  if (!char || typeof char !== 'object') return false;
  return (
    Number(char.bankGold || 0) > 0 ||
    (Array.isArray(char.depot) && char.depot.length > 0) ||
    Number(char.blessings || 0) > 0
  );
}

function toFiniteSeq(val: unknown): number {
  return typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0;
}

/**
 * Determines whether a remote/cloud or local-backup character snapshot is strictly newer
 * than the currently stored character using monotonic saveSeq ordering first.
 * Older saveSeq snapshots (including stale pre-death high-XP snapshots) are always rejected.
 */
export function isCandidateNewerThanLocal(
  candidate: Partial<CharacterData> | null | undefined,
  local: Partial<CharacterData> | null | undefined
): boolean {
  if (
    !candidate ||
    typeof candidate.name !== 'string' ||
    !candidate.skills ||
    !candidate.equipment ||
    !Array.isArray(candidate.backpack)
  ) {
    return false;
  }
  if (!local) return true;

  const candSeq = toFiniteSeq(candidate.saveSeq);
  const localSeq = toFiniteSeq(local.saveSeq);
  const candXp = Math.max(0, Math.floor(Number(candidate.xp || 0)));
  const localXp = Math.max(0, Math.floor(Number(local.xp || 0)));
  const candLvl = Math.max(1, Math.floor(Number(candidate.level || 1)));
  const localLvl = Math.max(1, Math.floor(Number(local.level || 1)));

  // Guard against uninitialized starter/stub snapshots wiping out vault progress
  if (isLikelyStarterStubCharacter(candidate) && (localSeq > 0 || localLvl > 1 || localXp > 0 || hasVaultProgress(local))) {
    return false;
  }
  if (hasVaultProgress(local) && !hasVaultProgress(candidate) && candSeq <= localSeq) {
    return false;
  }

  // Monotonic saveSeq takes strict precedence when either side has sequence tracking
  if (localSeq > 0) {
    if (candSeq === 0) return false;
    if (candSeq < localSeq) return false;
    if (candSeq > localSeq) return true;
    return false; // equal saveSeq is not newer
  }

  if (candSeq > 0) {
    return true;
  }

  // Legacy fallback only when both snapshots lack saveSeq (saveSeq === 0)
  if (candXp > localXp) return true;
  if (candXp === localXp && candLvl > localLvl) return true;
  return false;
}

export interface CloudOverwriteCheckResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Authoritative client-side monotonic guard run right before updating an existing
 * Firestore character document so older snapshots can never overwrite newer cloud data.
 */
export function evaluateCloudOverwriteGuard(params: {
  existing: Record<string, unknown>;
  incoming: Partial<CharacterData>;
  confirmedSeq?: number;
}): CloudOverwriteCheckResult {
  const { existing, incoming, confirmedSeq = 0 } = params;
  const existingLevel = Math.max(1, Math.floor(Number(existing.level || 1)));
  const existingXp = Math.max(0, Math.floor(Number(existing.xp || 0)));
  const existingBankGold = Math.max(0, Math.floor(Number(existing.bankGold || 0)));
  const existingBlessings = Math.max(0, Math.floor(Number(existing.blessings || 0)));
  const existingDepotLen = Array.isArray(existing.depot) ? existing.depot.length : 0;
  const existingSeq = toFiniteSeq(existing.saveSeq);
  const incomingSeq = toFiniteSeq(incoming.saveSeq);
  const incomingLevel = Math.max(1, Math.floor(Number(incoming.level || 1)));
  const incomingXp = Math.max(0, Math.floor(Number(incoming.xp || 0)));
  const incomingBankGold = Math.max(0, Math.floor(Number(incoming.bankGold || 0)));
  const incomingBlessings = Math.max(0, Math.floor(Number(incoming.blessings || 0)));
  const incomingDepotLen = Array.isArray(incoming.depot) ? incoming.depot.length : 0;

  if (incomingLevel === 1 && incomingXp === 0 && (existingLevel > 1 || existingXp > 0)) {
    return {
      allowed: false,
      reason: `Blocked accidental Lv.1/0XP overwrite of Lv.${existingLevel} (${existingXp} XP) cloud character.`,
    };
  }

  if (isLikelyStarterStubCharacter(incoming) && (existingLevel > 1 || existingXp > 0 || existingSeq > 0)) {
    return {
      allowed: false,
      reason: `Blocked starter-stub overwrite of cloud character (seq=${existingSeq}).`,
    };
  }

  if (existingSeq > 0 && incomingSeq === 0) {
    return {
      allowed: false,
      reason: `Blocked uninitialized (saveSeq=0) overwrite of cloud seq=${existingSeq}.`,
    };
  }

  if (existingSeq > 0 && incomingSeq < existingSeq) {
    return {
      allowed: false,
      reason: `Blocked stale snapshot write (incoming saveSeq=${incomingSeq} < cloud saveSeq=${existingSeq}).`,
    };
  }

  const effectiveConfirmed = toFiniteSeq(confirmedSeq);
  if (effectiveConfirmed > 0 && incomingSeq > 0 && incomingSeq < effectiveConfirmed) {
    return {
      allowed: false,
      reason: `Blocked stale write (incoming saveSeq=${incomingSeq} < confirmed saveSeq=${effectiveConfirmed}).`,
    };
  }

  if (
    (existingBankGold > 0 || existingDepotLen > 0 || existingBlessings > 0) &&
    incomingBankGold === 0 &&
    incomingDepotLen === 0 &&
    incomingBlessings === 0 &&
    incomingSeq <= existingSeq
  ) {
    return {
      allowed: false,
      reason: `Blocked incomplete vault/blessing regression write (incoming seq=${incomingSeq}, cloud seq=${existingSeq}).`,
    };
  }

  return { allowed: true };
}

/**
 * Prevents server `self_sync` / `save_ack` echoes from lowering a character's saveSeq
 * below the sequence already confirmed by Firestore in this active play session.
 */
export function mergeSessionSaveSeq<T extends Pick<CharacterData, 'id' | 'saveSeq'>>(
  incoming: T,
  sessionConfirmedSeq: number
): T {
  const incomingSeq = toFiniteSeq(incoming.saveSeq);
  const confirmedFloor = toFiniteSeq(sessionConfirmedSeq);
  if (confirmedFloor > incomingSeq) {
    return { ...incoming, saveSeq: confirmedFloor };
  }
  return incoming;
}

/**
 * Compact deterministic fingerprint of persisted character state (excluding saveSeq/timestamps)
 * so periodic background auto-saves skip redundant Firestore reads & writes when nothing changed.
 */
export function buildCloudSaveFingerprint(char: Partial<CharacterData> | null | undefined): string {
  if (!char || typeof char !== 'object') return '';
  const slotsKey = (list: unknown) =>
    Array.isArray(list)
      ? list
          .map((s) => {
            if (!s || typeof s !== 'object') return '';
            const rec = s as { uid?: unknown; itemId?: unknown; qty?: unknown };
            return `${String(rec.uid || '')}:${String(rec.itemId || '')}:${Number(rec.qty || 1)}`;
          })
          .join(',')
      : '';
  const eq = char.equipment && typeof char.equipment === 'object' ? char.equipment : {};
  const eqKey = Object.keys(eq)
    .sort()
    .map((k) => `${k}=${String((eq as Record<string, unknown>)[k] || '')}`)
    .join(',');
  const skills = char.skills && typeof char.skills === 'object' ? char.skills : {};
  const skillsKey = Object.keys(skills)
    .sort()
    .map((k) => {
      const sk = (skills as Record<string, { level?: number; progress?: number } | undefined>)[k];
      return `${k}:${Math.floor(Number(sk?.level || 0))}:${Math.round(Number(sk?.progress || 0) * 100)}`;
    })
    .join(',');
  const quests = char.quests && typeof char.quests === 'object' ? char.quests : {};
  const questsKey = Object.keys(quests)
    .sort()
    .map((k) => {
      const q = (quests as Record<string, { status?: string; stepIndex?: number; stepProgress?: number } | undefined>)[k];
      return `${k}:${String(q?.status || '')}:${Number(q?.stepIndex || 0)}:${Number(q?.stepProgress || 0)}`;
    })
    .join(',');

  return [
    String(char.id || ''),
    String(char.name || ''),
    String(char.vocation || ''),
    Math.floor(Number(char.level || 1)),
    Math.floor(Number(char.xp || 0)),
    Math.floor(Number(char.hp || 0)),
    Math.floor(Number(char.maxHp || 0)),
    Math.floor(Number(char.mp || 0)),
    Math.floor(Number(char.maxMp || 0)),
    Math.floor(Number(char.gold || 0)),
    Math.floor(Number(char.bankGold || 0)),
    Math.floor(Number(char.blessings || 0)),
    Math.floor(Number(char.soul || 0)),
    Math.floor(Number(char.ammoCount || 0)),
    Math.round(Number(char.posX || 0) * 10),
    Math.round(Number(char.posZ || 0) * 10),
    Math.round(Number(char.floor || 0)),
    String(char.zone || ''),
    String(char.guildId || ''),
    Math.floor(Number(char.dailyStreak || 0)),
    String(char.lastDailyClaimDate || ''),
    eqKey,
    skillsKey,
    slotsKey(char.backpack),
    slotsKey(char.depot),
    questsKey,
  ].join('|');
}

/**
 * Computes a non-destructive union of account character IDs, always preserving
 * every existing ID first so empty/partial client loads can never drop characters.
 */
export function mergeAccountCharacterIdsUnion(
  existingIds: readonly unknown[] | null | undefined,
  incomingIds: readonly unknown[] | null | undefined,
  maxSlots = 24
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const appendList = (list: readonly unknown[] | null | undefined) => {
    if (!Array.isArray(list)) return;
    for (const raw of list) {
      if (out.length >= maxSlots) break;
      const id = typeof raw === 'string' ? raw.trim().slice(0, 128) : '';
      if (!id || id === 'guest-preview' || id.startsWith('guest_')) continue;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push(id);
    }
  };
  appendList(existingIds);
  appendList(incomingIds);
  return out;
}

export function isAccountProfileOverwriteSafe(params: {
  existing: Record<string, unknown>;
  incoming: { uid: string; characterIds: readonly string[] };
}): CloudOverwriteCheckResult {
  const existingUid = typeof params.existing.uid === 'string' ? params.existing.uid.trim() : '';
  if (existingUid && existingUid !== params.incoming.uid) {
    return {
      allowed: false,
      reason: `Refused account profile overwrite due to UID mismatch (${existingUid} != ${params.incoming.uid}).`,
    };
  }
  const existingChars = Array.isArray(params.existing.characterIds)
    ? params.existing.characterIds.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
    : [];
  const incomingSet = new Set(params.incoming.characterIds);
  for (const cid of existingChars) {
    if (!incomingSet.has(cid)) {
      return {
        allowed: false,
        reason: `Refused account profile update that would drop existing character ID "${cid}".`,
      };
    }
  }
  return { allowed: true };
}

/**
 * Runtime safety guard ensuring no code path attempts to delete protected
 * Firestore account or character documents.
 */
export function assertNoProtectedDocDeletion(path: string): void {
  const normalized = String(path || '').trim().replace(/^\/+/, '');
  if (
    normalized === 'accounts' ||
    normalized.startsWith('accounts/') ||
    normalized === 'characters' ||
    normalized.startsWith('characters/')
  ) {
    throw new Error(`Protected Firestore path "${normalized}" cannot be deleted: account and character data is permanent.`);
  }
}


