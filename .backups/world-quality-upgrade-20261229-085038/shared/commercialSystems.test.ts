import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ARENA_DAILY_OPPONENT_CAP,
  COSMETIC_CATALOG,
  DEFAULT_PREMIUM_PRICE_EGP,
  LOGIN_REWARD_CYCLE,
  MAJOR_BOSS_TIMERS,
  PREMIUM_BENEFITS,
  PREMIUM_DURATION_DAYS,
  buildPaymobHmacString,
  canCountRankedMatch,
  canWithdrawFromGuildBank,
  computeEloDelta,
  computeMarketProceeds,
  getNextLoginReward,
  normalizeInstaPayReference,
  sanitizeProofUrl,
} from './commercialSystems.ts';
import {
  FURNITURE_CATALOG,
  HOUSE_DEFINITIONS,
  MS_PER_DAY,
  canEnterPremiumSanctum,
  grantPremiumDays,
  isPremiumActive,
} from './housingPremium.ts';
import {
  ICE_CONTINENT_ZONE_IDS,
  ICE_ITEMS,
  ICE_MONSTERS,
  ICE_QUESTS,
} from './iceContinent.ts';

describe('Commercial Systems & Premium Ice Continent', () => {
  it('enforces Premium gate and stacks 30-day renewals accurately', () => {
    const now = 1_700_000_000_000;
    assert.equal(isPremiumActive(undefined, now), false);
    assert.equal(canEnterPremiumSanctum(undefined, now).allowed, false);

    const first = grantPremiumDays(undefined, 'acc_1', PREMIUM_DURATION_DAYS, 'paymob_webhook', now);
    assert.equal(isPremiumActive(first, now), true);
    assert.equal(canEnterPremiumSanctum(first, now).allowed, true);
    assert.equal(first.expiresAtMs, now + 30 * MS_PER_DAY);

    // Renewal stacks on top of remaining time instead of resetting
    const renewed = grantPremiumDays(first, 'acc_1', 30, 'paymob_webhook', now + 5 * MS_PER_DAY);
    assert.equal(renewed.expiresAtMs, now + 60 * MS_PER_DAY);
    assert.equal(DEFAULT_PREMIUM_PRICE_EGP, 149);
    assert.ok(PREMIUM_BENEFITS.length >= 4);
  });

  it('normalizes InstaPay references and rejects unsafe proof URLs', () => {
    assert.equal(normalizeInstaPayReference('  ipn-4829 1037! '), 'IPN-48291037');
    assert.equal(sanitizeProofUrl('https://example.com/receipt.png'), 'https://example.com/receipt.png');
    assert.equal(sanitizeProofUrl('javascript:alert(1)'), '');
    assert.equal(sanitizeProofUrl('http://insecure.example.com/r.png'), '');
    assert.equal(sanitizeProofUrl(''), '');
  });

  it('builds deterministic Paymob HMAC canonical strings', () => {
    const str = buildPaymobHmacString({
      amount_cents: 14900,
      created_at: '2026-12-25T10:00:00Z',
      currency: 'EGP',
      error_occured: false,
      has_parent_transaction: false,
      id: 998877,
      integration_id: 1234,
      is_3d_secure: true,
      is_auth: false,
      is_capture: false,
      is_refunded: false,
      is_standalone_payment: true,
      is_voided: false,
      order: { id: 556677 },
      owner: 42,
      pending: false,
      source_data: { pan: '2346', sub_type: 'InstaPay', type: 'wallet' },
      success: true,
    });
    assert.ok(str.startsWith('149002026-12-25T10:00:00ZEGP'));
    assert.ok(str.includes('556677'));
    assert.ok(str.endsWith('true'));
  });

  it('applies 5% Market Board gold sink fee correctly', () => {
    const res = computeMarketProceeds(1000);
    assert.equal(res.feeGold, 50);
    assert.equal(res.sellerReceivesGold, 950);
  });

  it('enforces Guild Bank rank withdrawal permissions', () => {
    assert.equal(canWithdrawFromGuildBank('leader', 50_000, 5000).allowed, true);
    assert.equal(canWithdrawFromGuildBank('officer', 4000, 5000).allowed, true);
    assert.equal(canWithdrawFromGuildBank('officer', 8000, 5000).allowed, false);
    assert.equal(canWithdrawFromGuildBank('member', 10, 5000).allowed, false);
  });

  it('calculates Ranked PvP ELO deltas and blocks farming/safe-zone abuse', () => {
    const equal = computeEloDelta(1000, 1000);
    assert.ok(equal.winnerDelta > 0);
    assert.ok(equal.loserDelta < 0);

    assert.equal(
      canCountRankedMatch({
        winnerAccountId: 'a',
        loserAccountId: 'a',
        winnerLevel: 30,
        loserLevel: 30,
        isSafeZone: false,
        matchesTodayBetweenPair: 0,
      }).allowed,
      false
    );
    assert.equal(
      canCountRankedMatch({
        winnerAccountId: 'a',
        loserAccountId: 'b',
        winnerLevel: 30,
        loserLevel: 30,
        isSafeZone: true,
        matchesTodayBetweenPair: 0,
      }).allowed,
      false
    );
    assert.equal(
      canCountRankedMatch({
        winnerAccountId: 'a',
        loserAccountId: 'b',
        winnerLevel: 100,
        loserLevel: 20,
        isSafeZone: false,
        matchesTodayBetweenPair: 0,
      }).allowed,
      false
    );
    assert.equal(
      canCountRankedMatch({
        winnerAccountId: 'a',
        loserAccountId: 'b',
        winnerLevel: 40,
        loserLevel: 42,
        isSafeZone: false,
        matchesTodayBetweenPair: ARENA_DAILY_OPPONENT_CAP,
      }).allowed,
      false
    );
    assert.equal(
      canCountRankedMatch({
        winnerAccountId: 'a',
        loserAccountId: 'b',
        winnerLevel: 40,
        loserLevel: 42,
        isSafeZone: false,
        matchesTodayBetweenPair: 1,
      }).allowed,
      true
    );
  });

  it('cycles 7-day login rewards and prevents same-day double claims', () => {
    const day1 = getNextLoginReward(undefined, '2026-12-25');
    assert.equal(day1.canClaim, true);
    assert.equal(day1.nextStreak, 1);
    assert.equal(day1.reward.gold, LOGIN_REWARD_CYCLE[0].gold);

    const dup = getNextLoginReward(
      { accountId: 'acc', streak: 1, lastClaimDayKey: '2026-12-25', totalClaims: 1, updatedAtMs: 1 },
      '2026-12-25'
    );
    assert.equal(dup.canClaim, false);
    assert.ok(COSMETIC_CATALOG.length >= 4);
    assert.ok(MAJOR_BOSS_TIMERS.some((b) => b.bossId === 'frost_sovereign'));
  });

  it('keeps Ice Continent sub-zones, monsters, loot, quests, Frozen Harbor houses, and additive furniture intact', () => {
    assert.equal(ICE_CONTINENT_ZONE_IDS.length, 6);
    assert.ok(ICE_CONTINENT_ZONE_IDS.includes('frozen_harbor'));
    assert.ok(ICE_CONTINENT_ZONE_IDS.includes('frost_sanctum'));
    assert.ok(Object.keys(ICE_MONSTERS).length >= 25);
    assert.ok(Object.keys(ICE_ITEMS).length >= 10);
    assert.ok(ICE_QUESTS.length >= 3);

    const frozenHomes = HOUSE_DEFINITIONS.filter((h) => h.id.startsWith('frozen_house_'));
    assert.equal(frozenHomes.length, 5);
    assert.ok(frozenHomes.every((h) => h.premiumRequired === true));

    assert.ok(FURNITURE_CATALOG.some((f) => f.id === 'furn_stone_fireplace'));
    assert.ok(FURNITURE_CATALOG.some((f) => f.id === 'furn_vault_chest'));
  });
});
