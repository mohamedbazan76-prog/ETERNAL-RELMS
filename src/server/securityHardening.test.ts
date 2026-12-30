import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  MAX_SAFE_GOLD,
  consumePartyInvite,
  createSocketRateLimiter,
  isPlainJsonObject,
  parseNonNegativeGoldAmount,
  parseSafeGoldAmount,
  tokensEqual,
  verifyOwnerUidMatch,
} from './securityHelpers.ts';

describe('securityHelpers', () => {
  it('compares tokens safely in constant time and rejects invalid/empty inputs', () => {
    assert.equal(tokensEqual('abc123token', 'abc123token'), true);
    assert.equal(tokensEqual('abc123token', 'abc123tokeN'), false);
    assert.equal(tokensEqual('short', 'longer_token'), false);
    assert.equal(tokensEqual('', ''), false);
    assert.equal(tokensEqual(null, 'abc'), false);
    assert.equal(tokensEqual('abc', undefined), false);
    assert.equal(tokensEqual(123, '123'), false);
  });

  it('accepts only non-null plain JSON objects', () => {
    assert.equal(isPlainJsonObject({ type: 'ping' }), true);
    assert.equal(isPlainJsonObject(null), false);
    assert.equal(isPlainJsonObject(['ping']), false);
    assert.equal(isPlainJsonObject('ping'), false);
    assert.equal(isPlainJsonObject(42), false);
    assert.equal(isPlainJsonObject(undefined), false);
  });

  it('validates positive and non-negative gold amounts safely without overflow', () => {
    assert.equal(parseSafeGoldAmount(100), 100);
    assert.equal(parseSafeGoldAmount(12.9), 12);
    assert.equal(parseSafeGoldAmount(0), 0);
    assert.equal(parseSafeGoldAmount(-50), 0);
    assert.equal(parseSafeGoldAmount(NaN), 0);
    assert.equal(parseSafeGoldAmount(Infinity), 0);
    assert.equal(parseSafeGoldAmount(MAX_SAFE_GOLD + 1), 0);
    assert.equal(parseSafeGoldAmount(MAX_SAFE_GOLD), MAX_SAFE_GOLD);

    assert.equal(parseNonNegativeGoldAmount(undefined), 0);
    assert.equal(parseNonNegativeGoldAmount(0), 0);
    assert.equal(parseNonNegativeGoldAmount(250), 250);
    assert.equal(parseNonNegativeGoldAmount(-1), null);
    assert.equal(parseNonNegativeGoldAmount(Infinity), null);
    assert.equal(parseNonNegativeGoldAmount(NaN), null);
    assert.equal(parseNonNegativeGoldAmount(MAX_SAFE_GOLD + 5), null);
  });

  it('rate limits bursts per second and per 10 seconds without blocking normal play', () => {
    const limiter = createSocketRateLimiter({ maxPerSec: 3, maxPer10Sec: 5 });
    assert.equal(limiter.allow(1000), true);
    assert.equal(limiter.allow(1100), true);
    assert.equal(limiter.allow(1200), true);
    // 4th message within 1s blocked
    assert.equal(limiter.allow(1300), false);
    // After 1s window passes, allowed until 10s cap of 5
    assert.equal(limiter.allow(2500), true);
    assert.equal(limiter.allow(2600), true);
    assert.equal(limiter.allow(2700), false);
    // After 10s window expires, reset naturally
    assert.equal(limiter.allow(13000), true);
  });

  it('enforces ownerUid ownership on unlinked non-guest characters', () => {
    const resolveCanonical = (id: string) => (id === 'acc_legacy' ? 'acc_canon' : id);

    // Unowned or self-owned guest character allowed
    assert.equal(
      verifyOwnerUidMatch({
        requestedId: 'guest_abc',
        savedOwnerUid: 'guest_abc',
        authAccount: null,
        resolveCanonical,
      }),
      true
    );
    assert.equal(
      verifyOwnerUidMatch({
        requestedId: 'pl_1',
        savedOwnerUid: 'pl_1',
        authAccount: null,
        resolveCanonical,
      }),
      true
    );

    // Bound character rejected when unauthenticated or different account
    assert.equal(
      verifyOwnerUidMatch({
        requestedId: 'ch_secret',
        savedOwnerUid: 'acc_canon',
        authAccount: null,
        resolveCanonical,
      }),
      false
    );
    assert.equal(
      verifyOwnerUidMatch({
        requestedId: 'ch_secret',
        savedOwnerUid: 'acc_canon',
        authAccount: { id: 'acc_other', email: 'other@example.com', emailVerified: true },
        resolveCanonical,
      }),
      false
    );

    // Bound character allowed for canonical alias, matching Google UID, or verified email
    assert.equal(
      verifyOwnerUidMatch({
        requestedId: 'ch_secret',
        savedOwnerUid: 'acc_canon',
        authAccount: { id: 'acc_legacy', email: 'a@example.com', emailVerified: true },
        resolveCanonical,
      }),
      true
    );
    assert.equal(
      verifyOwnerUidMatch({
        requestedId: 'ch_secret',
        savedOwnerUid: 'uid_google_1',
        authAccount: {
          id: 'acc_other',
          googleUid: 'uid_google_1',
          email: 'a@example.com',
          emailVerified: false,
        },
        resolveCanonical,
      }),
      true
    );
    assert.equal(
      verifyOwnerUidMatch({
        requestedId: 'ch_secret',
        savedOwnerUid: 'owner@example.com',
        authAccount: { id: 'acc_other', email: 'owner@example.com', emailVerified: false },
        resolveCanonical,
      }),
      false
    );
    assert.equal(
      verifyOwnerUidMatch({
        requestedId: 'ch_secret',
        savedOwnerUid: 'owner@example.com',
        authAccount: { id: 'acc_other', email: 'owner@example.com', emailVerified: true },
        resolveCanonical,
      }),
      true
    );
  });

  it('requires and consumes a valid party invitation before accepting', () => {
    const invited = new Set<string>(['pl_invited']);
    assert.equal(consumePartyInvite(invited, 'pl_intruder'), false);
    assert.equal(consumePartyInvite(invited, 'pl_invited'), true);
    // Replay blocked once consumed
    assert.equal(consumePartyInvite(invited, 'pl_invited'), false);
  });

  it('verifies hardened clauses remain intact in firestore.rules', () => {
    const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    // Missing/empty ownerUid hijack clause removed from characters update auth check
    assert.equal(
      rules.includes("isOwner(existing()) || !('ownerUid' in existing())"),
      false
    );
    // Guild member self-rank escalation blocked
    assert.equal(rules.includes('incoming().rank == existing().rank'), true);
    assert.equal(rules.includes("incoming().rank in ['officer', 'member']"), true);
    // Verified email token check enforced on accounts
    assert.equal(rules.includes('function tokenEmailVerified()'), true);
    // Snapshot size bound enforced
    assert.equal(rules.includes('incoming().keys().size() <= 45'), true);
    // All critical permanent-data protections remain intact
    assert.equal(rules.includes('allow delete: if false;'), true);
    assert.equal(rules.includes('isVerifiedAdmin()'), true);
  });
});
