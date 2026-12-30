import crypto from 'crypto';

export const MAX_SAFE_GOLD = 999_999_999;

/**
 * Constant-time string token comparison using crypto.timingSafeEqual.
 * Rejects non-strings, empty strings, and mismatched lengths without early exit on byte mismatches.
 */
export function tokensEqual(a: unknown, b: unknown): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length === 0 || b.length === 0) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Ensures a parsed JSON value is a non-null plain object (not an array or primitive).
 */
export function isPlainJsonObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Safely parses a positive integer gold amount within [1, maxAmount].
 * Returns 0 for NaN, Infinity, non-integers, negatives, or values exceeding maxAmount.
 */
export function parseSafeGoldAmount(raw: unknown, maxAmount: number = MAX_SAFE_GOLD): number {
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n)) return 0;
  const floored = Math.floor(n);
  if (!Number.isSafeInteger(floored) || floored <= 0 || floored > maxAmount) return 0;
  return floored;
}

/**
 * Safely parses a non-negative integer gold amount within [0, maxAmount].
 * Returns null if invalid (NaN, Infinity, negative, or exceeds maxAmount).
 */
export function parseNonNegativeGoldAmount(
  raw: unknown,
  maxAmount: number = MAX_SAFE_GOLD
): number | null {
  if (raw === undefined || raw === null || raw === '') return 0;
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n)) return null;
  const floored = Math.floor(n);
  if (!Number.isSafeInteger(floored) || floored < 0 || floored > maxAmount) return null;
  return floored;
}

export interface SocketRateLimiter {
  allow: (nowMs?: number) => boolean;
}

/**
 * Lightweight per-socket sliding-window rate limiter to protect WebSocket handlers
 * from message flooding without impacting legitimate real-time gameplay.
 */
export function createSocketRateLimiter(options?: {
  maxPerSec?: number;
  maxPer10Sec?: number;
}): SocketRateLimiter {
  const maxPerSec = options?.maxPerSec ?? 60;
  const maxPer10Sec = options?.maxPer10Sec ?? 300;
  const timestamps: number[] = [];

  return {
    allow(nowMs: number = Date.now()): boolean {
      const cutoff10s = nowMs - 10_000;
      const cutoff1s = nowMs - 1_000;
      while (timestamps.length > 0 && timestamps[0] < cutoff10s) {
        timestamps.shift();
      }
      if (timestamps.length >= maxPer10Sec) {
        return false;
      }
      let recent1s = 0;
      for (let i = timestamps.length - 1; i >= 0; i--) {
        if (timestamps[i] >= cutoff1s) recent1s++;
        else break;
      }
      if (recent1s >= maxPerSec) {
        return false;
      }
      timestamps.push(nowMs);
      return true;
    },
  };
}

export interface OwnerAuthIdentity {
  id: string;
  googleUid?: string | null;
  email: string;
  emailVerified: boolean;
}

/**
 * Verifies whether an authenticated account owns an unlinked character record
 * that already carries a non-guest ownerUid.
 */
export function verifyOwnerUidMatch(params: {
  requestedId: string;
  savedOwnerUid: string;
  authAccount: OwnerAuthIdentity | null;
  resolveCanonical: (id: string) => string;
}): boolean {
  const owner = params.savedOwnerUid.trim();
  if (!owner || owner === params.requestedId) return true;
  if (/^guest_/i.test(params.requestedId) || /^guest_/i.test(owner)) return true;
  const acc = params.authAccount;
  if (!acc) return false;
  if (params.resolveCanonical(acc.id) === params.resolveCanonical(owner)) return true;
  if (acc.googleUid && owner === acc.googleUid) return true;
  if (acc.emailVerified && acc.email && owner.toLowerCase() === acc.email.toLowerCase()) return true;
  return false;
}

/**
 * Checks if a player holds a valid party invitation and optionally consumes it.
 */
export function consumePartyInvite(
  invitedPlayerIds: Set<string>,
  playerId: string
): boolean {
  if (!playerId || !invitedPlayerIds.has(playerId)) return false;
  invitedPlayerIds.delete(playerId);
  return true;
}
