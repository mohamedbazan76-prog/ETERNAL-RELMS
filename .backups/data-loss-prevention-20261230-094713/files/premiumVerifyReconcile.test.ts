import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import type { AddressInfo } from 'node:net';

// Isolate all state files strictly in a temporary directory BEFORE importing stores
const TEMP_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'er-prem-verify-'));
process.env.ER_DATA_DIR = TEMP_DATA_DIR;

const expansionStore = await import('./expansionStore.ts');
const commercialStore = await import('./commercialStore.ts');
const paymobRoutes = await import('./paymobRoutes.ts');
const { isPremiumActive, canEnterPremiumSanctum } = await import('../shared/housingPremium.ts');
const { FIVE_CITIES_BOUNDS_BY_ID, FIVE_CITIES_PORT_DESTINATIONS, isInsideFiveCitiesWorld } = await import('../shared/premiumWorldExpansion.ts');
const { isInsideIceContinentWorld } = await import('../shared/iceContinent.ts');

const DAY_MS = 86_400_000;

after(() => {
  try {
    fs.rmSync(TEMP_DATA_DIR, { recursive: true, force: true });
  } catch {
    // ignore cleanup issues
  }
});

describe('Additive Premium Verification, Reconciliation & City Access Suite', () => {
  it('restores approved paid order into expansion_state.json when missing on disk (offline approval sync)', () => {
    const now = Date.now();
    const aliasMap: Record<string, string> = {
      acc_legacy_1: 'acc_canon_1',
    };
    const resolveCanonical = (id: string) => aliasMap[id] || id;
    const getAliases = (id: string) => {
      const canon = resolveCanonical(id);
      return [canon, ...Object.keys(aliasMap).filter((k) => aliasMap[k] === canon)];
    };

    expansionStore.setPremiumAccountResolver(resolveCanonical);
    expansionStore.resetExpansionStateForTests();

    const approvedAtMs = now - 2 * 3_600_000; // approved 2 hours ago while offline
    const expectedExpiry = approvedAtMs + 30 * DAY_MS;

    commercialStore.addPaymentOrder({
      id: 'ord_offline_approved_1',
      accountId: 'acc_legacy_1',
      accountEmail: 'legacy1@example.test',
      characterName: 'LegacyHero',
      provider: 'manual_instapay',
      productId: 'premium_30d',
      productName: 'Eternal Realms Premium (30 Days)',
      daysGranted: 30,
      amountEgp: 150,
      currency: 'EGP',
      referenceNumber: 'IPN-OFFLINE-1',
      status: 'paid',
      createdAtMs: approvedAtMs - 60_000,
      updatedAtMs: approvedAtMs,
      approvedAtMs,
      paidAtMs: approvedAtMs,
      decidedBy: 'admin_test',
      premiumExpiresAtMs: expectedExpiry,
    });

    // Before reconciliation: no entitlement exists in expansion_state.json
    assert.equal(isPremiumActive(expansionStore.getPremiumRecord('acc_canon_1', now), now), false);

    // Reconcile on login/refresh
    const rec = paymobRoutes.reconcilePaidOrdersForAccount('acc_canon_1', resolveCanonical, getAliases, now);
    assert.equal(rec.reconciledCount, 1);

    const ent = expansionStore.getPremiumRecord('acc_canon_1', now);
    assert.ok(ent);
    assert.equal(isPremiumActive(ent, now), true);
    assert.equal(ent.expiresAtMs, expectedExpiry, 'Must preserve exact original approval expiry window');
    assert.equal(ent.orderId, 'ord_offline_approved_1');
    assert.equal(canEnterPremiumSanctum(ent, now).allowed, true);

    // Calling reconcile again must be strictly idempotent (no duplicate grants or expiry extension)
    const rec2 = paymobRoutes.reconcilePaidOrdersForAccount('acc_canon_1', resolveCanonical, getAliases, now + 1000);
    assert.equal(rec2.reconciledCount, 0);
    assert.equal(expansionStore.getPremiumRecord('acc_canon_1', now + 1000)?.expiresAtMs, expectedExpiry);
  });

  it('persists reconciled entitlement across server restart (reload from disk)', () => {
    const now = Date.now();
    // Simulate cold restart by re-reading expansion_state.json from TEMP_DATA_DIR
    expansionStore.loadExpansionState();
    const afterRestart = expansionStore.getPremiumRecord('acc_canon_1', now);
    assert.ok(afterRestart);
    assert.equal(isPremiumActive(afterRestart, now), true);
    assert.equal(afterRestart.orderId, 'ord_offline_approved_1');
  });

  it('never revives an expired paid order or expired entitlement', () => {
    const now = Date.now();
    const resolveCanonical = (id: string) => id;
    const oldApproval = now - 45 * DAY_MS;

    commercialStore.addPaymentOrder({
      id: 'ord_expired_1',
      accountId: 'acc_expired_1',
      accountEmail: 'exp1@example.test',
      characterName: 'ExpHero',
      provider: 'manual_instapay',
      productId: 'premium_30d',
      productName: 'Eternal Realms Premium (30 Days)',
      daysGranted: 30,
      amountEgp: 150,
      currency: 'EGP',
      referenceNumber: 'IPN-EXPIRED-1',
      status: 'paid',
      createdAtMs: oldApproval - 60_000,
      updatedAtMs: oldApproval,
      approvedAtMs: oldApproval,
      paidAtMs: oldApproval,
      decidedBy: 'admin_test',
      premiumExpiresAtMs: oldApproval + 30 * DAY_MS,
    });

    const rec = paymobRoutes.reconcilePaidOrdersForAccount('acc_expired_1', resolveCanonical, undefined, now);
    assert.equal(rec.reconciledCount, 0);
    assert.equal(isPremiumActive(expansionStore.getPremiumRecord('acc_expired_1', now), now), false);
    assert.equal(canEnterPremiumSanctum(expansionStore.getPremiumRecord('acc_expired_1', now), now).allowed, false);
  });

  it('never revives an admin-revoked account from an earlier paid order', () => {
    const now = Date.now();
    const resolveCanonical = (id: string) => id;
    const earlierApproval = now - 5 * DAY_MS;

    commercialStore.addPaymentOrder({
      id: 'ord_revoked_1',
      accountId: 'acc_revoked_1',
      accountEmail: 'rev1@example.test',
      characterName: 'RevHero',
      provider: 'manual_instapay',
      productId: 'premium_30d',
      productName: 'Eternal Realms Premium (30 Days)',
      daysGranted: 30,
      amountEgp: 150,
      currency: 'EGP',
      referenceNumber: 'IPN-REVOKED-1',
      status: 'paid',
      createdAtMs: earlierApproval - 60_000,
      updatedAtMs: earlierApproval,
      approvedAtMs: earlierApproval,
      paidAtMs: earlierApproval,
      decidedBy: 'admin_test',
      premiumExpiresAtMs: earlierApproval + 30 * DAY_MS,
    });

    // Admin revokes after approval
    expansionStore.applyPremiumRevocation({
      accountId: 'acc_revoked_1',
      grantedBy: 'admin_test',
      nowMs: now - 1000,
    });

    const rec = paymobRoutes.reconcilePaidOrdersForAccount('acc_revoked_1', resolveCanonical, undefined, now);
    assert.equal(rec.reconciledCount, 0);
    const snap = expansionStore.getPremiumStatusSnapshot('acc_revoked_1', now);
    assert.equal(snap.active, false);
    assert.equal(snap.status, 'revoked');
  });

  it('keeps non-Premium accounts locked while covering all 5 Premium cities + Ice Continent', () => {
    const now = Date.now();
    const snap = expansionStore.getPremiumStatusSnapshot('acc_free_player', now);
    assert.equal(snap.active, false);
    assert.equal(snap.status, 'free');
    assert.equal(canEnterPremiumSanctum(expansionStore.getPremiumRecord('acc_free_player', now), now).allowed, false);

    // Confirm all 5 Premium cities exist inside the gated Five Cities region
    const expectedIds = ['aurelion', 'sylvaris', 'azrakar', 'frosthaven', 'dreadmoor'] as const;
    for (const id of expectedIds) {
      const city = FIVE_CITIES_BOUNDS_BY_ID[id];
      const dest = FIVE_CITIES_PORT_DESTINATIONS[id];
      assert.ok(city, `Expected Premium city ${id} to exist`);
      assert.ok(dest, `Expected Premium ship destination ${id} to exist`);
      assert.equal(isInsideFiveCitiesWorld(dest.x, dest.z), true, `${id} arrival must be inside gated region`);
    }
    assert.equal(isInsideIceContinentWorld(800, 10), true);
  });

  it('supports safe sync failure recording and retry recovery without double-granting', () => {
    const now = Date.now();
    const grantRes = expansionStore.applyPremiumEntitlementIdempotent({
      accountId: 'acc_retry_1',
      idempotencyKey: 'order:ord_retry_1',
      days: 30,
      grantedBy: 'admin_test',
      meta: { orderId: 'ord_retry_1' },
      nowMs: now,
    });
    assert.equal(grantRes.duplicate, false);
    const originalExpiry = grantRes.record.expiresAtMs;

    // Simulate network failure during game sync
    const failed = expansionStore.markPremiumSyncResult('acc_retry_1', false, now + 1000, 'Simulated socket timeout');
    assert.equal(failed?.syncStatus, 'failed');
    assert.equal(failed?.lastSyncError, 'Simulated socket timeout');
    assert.ok(expansionStore.getPendingSyncAccounts().includes('acc_retry_1'));

    // Retry recovers cleanly
    const retried = expansionStore.markPremiumSyncResult('acc_retry_1', true, now + 5000, undefined, true);
    assert.equal(retried?.syncStatus, 'synced');
    assert.equal(retried?.lastSyncError, undefined);
    assert.equal(expansionStore.getPendingSyncAccounts().includes('acc_retry_1'), false);
    assert.equal(retried?.expiresAtMs, originalExpiry);
  });

  it('merges legacy alias records safely during consolidation without deleting legacy record', () => {
    const now = Date.now();
    expansionStore.applyPremiumEntitlementIdempotent({
      accountId: 'acc_old_alias',
      idempotencyKey: 'order:ord_alias_1',
      days: 30,
      grantedBy: 'admin_test',
      meta: { orderId: 'ord_alias_1' },
      nowMs: now,
    });
    const merged = expansionStore.mergePremiumRecordsForConsolidation('acc_old_alias', 'acc_new_canon', now);
    assert.ok(merged);
    assert.equal(merged.accountId, 'acc_new_canon');
    assert.equal(isPremiumActive(merged, now), true);
    // Legacy record preserved on disk/memory
    assert.ok(expansionStore.getPremiumRecord('acc_old_alias', now));
  });

  it('exposes authenticated /api/premium/refresh, /status, /enter-sanctum and /payments/history accurately', async () => {
    const portalStore = await import('./portalStore.ts');
    const portalRoutes = await import('./portalRoutes.ts');
    const app = express();
    app.use(express.json());
    const notified: string[] = [];
    const router = portalRoutes.createPortalRouter({
      players: new Map(),
      savedSessions: new Map(),
      monsters: new Map(),
      lootBags: new Map(),
      tradeHistory: [],
      spawnDefinitions: [],
      sanitizeCharacterInput: (_id, incoming) => incoming as never,
      scheduleWorldPersist: () => {},
      flushWorldPersist: () => true,
      onKickPlayer: () => {},
      onGuildSynced: () => {},
      onPremiumEntitlementChanged: (accountId) => {
        notified.push(accountId);
        return { ok: true, onlineClientsNotified: 0, queuedForOfflineLogin: true };
      },
    });
    app.use('/api', router);
    const server = app.listen(0);
    try {
      const addr = server.address() as AddressInfo;
      const base = `http://127.0.0.1:${addr.port}`;

      // 1. Unauthenticated access must be denied (401)
      const unauth = await fetch(`${base}/api/premium/refresh`, { method: 'POST' });
      assert.equal(unauth.status, 401, 'POST /api/premium/refresh must require authentication');
      const unauthStatus = await fetch(`${base}/api/premium/status`);
      assert.equal(unauthStatus.status, 401, 'GET /api/premium/status must require authentication');

      // 2. Register an isolated test player account via real auth route
      const regRes = await fetch(`${base}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'EternalRealmsPortal' },
        body: JSON.stringify({
          username: 'VerifyHero',
          email: 'verify.hero@example.test',
          password: 'TestPassword!1234',
          acceptTerms: true,
        }),
      });
      assert.equal(regRes.status, 201);
      const regData = (await regRes.json()) as { token: string; account: { id: string } };
      const authHeaders = {
        Authorization: `Bearer ${regData.token}`,
        'Content-Type': 'application/json',
        'X-Requested-With': 'EternalRealmsPortal',
      };

      // Free account: locked everywhere
      const freeStatus = await (await fetch(`${base}/api/premium/status`, { headers: authHeaders })).json() as {
        active: boolean;
        status: string;
        canonicalAccountId: string;
        unlockedPremiumCities: string[];
      };
      assert.equal(freeStatus.active, false);
      assert.equal(freeStatus.status, 'free');
      assert.equal(freeStatus.canonicalAccountId, regData.account.id);
      assert.deepEqual(freeStatus.unlockedPremiumCities, []);
      const freeSanctum = await fetch(`${base}/api/premium/enter-sanctum`, { method: 'POST', headers: authHeaders });
      assert.equal(freeSanctum.status, 403);

      // Simulate an offline-approved paid order written into commercial_state.json for this account
      const now = Date.now();
      const approvedAtMs = now - 60_000;
      const expectedExp = approvedAtMs + 30 * DAY_MS;
      commercialStore.addPaymentOrder({
        id: 'ord_http_reconcile_1',
        accountId: regData.account.id,
        accountEmail: 'verify.hero@example.test',
        characterName: 'VerifyHero',
        provider: 'manual_instapay',
        productId: 'premium_30d',
        productName: 'Eternal Realms Premium (30 Days)',
        daysGranted: 30,
        amountEgp: 150,
        currency: 'EGP',
        referenceNumber: 'IPN-HTTP-1',
        status: 'paid',
        createdAtMs: approvedAtMs - 10_000,
        updatedAtMs: approvedAtMs,
        approvedAtMs,
        paidAtMs: approvedAtMs,
        decidedBy: 'admin_http',
        premiumExpiresAtMs: expectedExp,
      });

      // POST /api/premium/refresh reconciles, pushes live notification hook, unlocks all 5 Premium cities + frozen_harbor
      const refreshRes = await (
        await fetch(`${base}/api/premium/refresh`, { method: 'POST', headers: authHeaders })
      ).json() as {
        ok: boolean;
        active: boolean;
        reconciledCount: number;
        canonicalAccountId: string;
        unlockedPremiumCities: string[];
        expiresAtMs: number;
      };
      assert.equal(refreshRes.ok, true);
      assert.equal(refreshRes.active, true);
      assert.equal(refreshRes.reconciledCount, 1);
      assert.equal(refreshRes.expiresAtMs, expectedExp);
      assert.ok(refreshRes.unlockedPremiumCities.includes('aurelion'));
      assert.ok(refreshRes.unlockedPremiumCities.includes('sylvaris'));
      assert.ok(refreshRes.unlockedPremiumCities.includes('azrakar'));
      assert.ok(refreshRes.unlockedPremiumCities.includes('frosthaven'));
      assert.ok(refreshRes.unlockedPremiumCities.includes('dreadmoor'));
      assert.ok(refreshRes.unlockedPremiumCities.includes('frozen_harbor'));
      assert.ok(notified.includes(regData.account.id));

      // Sanctum gate now allows access (200)
      const okSanctum = await fetch(`${base}/api/premium/enter-sanctum`, { method: 'POST', headers: authHeaders });
      assert.equal(okSanctum.status, 200);

      // Logout + login preserves entitlement
      await fetch(`${base}/api/auth/logout`, { method: 'POST', headers: authHeaders });
      const loginRes = await (
        await fetch(`${base}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'EternalRealmsPortal' },
          body: JSON.stringify({ email: 'verify.hero@example.test', password: 'TestPassword!1234' }),
        })
      ).json() as { token: string };
      const reloginStatus = await (
        await fetch(`${base}/api/premium/status`, {
          headers: { Authorization: `Bearer ${loginRes.token}` },
        })
      ).json() as { active: boolean; expiresAtMs: number };
      assert.equal(reloginStatus.active, true);
      assert.equal(reloginStatus.expiresAtMs, expectedExp);

      // Verify /payments/history returns the reconciled order
      const hist = await (
        await fetch(`${base}/api/payments/history`, {
          headers: { Authorization: `Bearer ${loginRes.token}` },
        })
      ).json() as { orders: Array<{ id: string; status: string }> };
      assert.ok(hist.orders.some((o) => o.id === 'ord_http_reconcile_1' && o.status === 'paid'));

      // Verify repeat refresh is idempotent (reconciledCount === 0, identical expiry)
      const refresh2 = await (
        await fetch(`${base}/api/premium/refresh`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${loginRes.token}`, 'X-Requested-With': 'EternalRealmsPortal' },
        })
      ).json() as { reconciledCount: number; expiresAtMs: number };
      assert.equal(refresh2.reconciledCount, 0);
      assert.equal(refresh2.expiresAtMs, expectedExp);

      // Cleanup check: ensure backup manifest helper still loads
      assert.equal(typeof portalStore.getAllAliasIdsForCanonical, 'function');
    } finally {
      server.close();
    }
  });
});
