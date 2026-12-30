import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { after, beforeEach, describe, it } from 'node:test';
import express, { type Request, type Response, type NextFunction } from 'express';
import {
  MS_PER_DAY,
  buildPremiumStatusSnapshot,
  isPremiumActive,
  normalizePremiumRecord,
  type PremiumRecord,
} from '../shared/housingPremium.ts';
import type { ServerAccountRecord } from './portalStore.ts';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'er-premium-sync-test-'));
process.env.ER_DATA_DIR = tmpDir;
process.env.PAYMOB_HMAC_SECRET = 'test_secret_sync_hmac';

const expansionStore = await import('./expansionStore.ts');
const commercialStore = await import('./commercialStore.ts');
const { attachCommercialRoutes } = await import('./paymobRoutes.ts');

function makeAccount(overrides: Partial<ServerAccountRecord> & { id: string; email: string }): ServerAccountRecord {
  return {
    username: overrides.username || overrides.id,
    passwordHash: 'hash',
    recoveryCodeHash: 'rh',
    role: overrides.role || 'player',
    emailVerified: true,
    verifyCodeHash: null,
    verifyCodeExpiresAt: null,
    googleUid: null,
    characterIds: overrides.characterIds || [],
    bannedUntil: null,
    banReason: null,
    createdAt: Date.now(),
    lastLoginAt: Date.now(),
    lastLoginIp: '127.0.0.1',
    security: {
      loginAlerts: false,
      recoveryHintSet: false,
      lastPasswordChangeAt: null,
    },
    ...overrides,
  };
}

describe('Premium Website-to-Game Automatic Activation & Sync (12 Scenarios)', () => {
  const aliases = new Map<string, string>();
  const accounts = new Map<string, ServerAccountRecord>();
  const pushedEvents: { accountId: string; reason: string; orderId?: string }[] = [];
  let failNextSync = false;
  let onlineAccountIds = new Set<string>();

  const resolveCanonical = (id: string) => aliases.get(id) || id;

  const app = express();
  app.use(express.json());
  const router = express.Router();

  const requireAuth = (req: Request, res: Response, next: NextFunction) => {
    const uid = String(req.headers['x-test-user'] || '');
    const acc = accounts.get(resolveCanonical(uid));
    if (!acc) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    (req as Request & { authAccount: ServerAccountRecord }).authAccount = acc;
    next();
  };

  const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
    requireAuth(req, res, () => {
      const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
      if (acc.role !== 'admin') {
        res.status(403).json({ error: 'Admin role required.' });
        return;
      }
      next();
    });
  };

  expansionStore.setPremiumAccountResolver(resolveCanonical);

  attachCommercialRoutes(router, {
    requireAuth,
    requireAdmin,
    getClientIp: () => '127.0.0.1',
    resolveCharacter: (charId) => {
      if (charId === 'char_a') {
        return { id: 'char_a', name: 'SharedName', ownerUid: 'acc_canon_a', vocation: 'knight', level: 25, gold: 500, bankGold: 0, backpack: [] } as any;
      }
      if (charId === 'char_b') {
        return { id: 'char_b', name: 'SharedName', ownerUid: 'acc_other_b', vocation: 'druid', level: 30, gold: 500, bankGold: 0, backpack: [] } as any;
      }
      return undefined;
    },
    markCharacterDirty: () => {},
    flushWorldPersist: () => {},
    resolveAccountById: (id) => accounts.get(resolveCanonical(id)),
    resolveCanonicalAccountId: resolveCanonical,
    onPremiumEntitlementChanged: (accountId, reason, details) => {
      if (failNextSync) {
        return { ok: false, onlineClientsNotified: 0, queuedForOfflineLogin: true, error: 'Simulated network interruption' };
      }
      const canonical = resolveCanonical(accountId);
      pushedEvents.push({ accountId: canonical, reason, orderId: details?.orderId });
      const online = onlineAccountIds.has(canonical);
      if (online) {
        expansionStore.consumePendingPremiumNotification(canonical);
      }
      return { ok: true, onlineClientsNotified: online ? 1 : 0, queuedForOfflineLogin: !online };
    },
  });
  app.use('/api', router);

  let server: http.Server;
  let baseUrl = '';

  async function reqJson(method: string, urlPath: string, opts?: { user?: string; body?: unknown }) {
    if (!server) {
      server = app.listen(0);
      await new Promise<void>((r) => server.once('listening', () => r()));
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}`;
    }
    const res = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(opts?.user ? { 'x-test-user': opts.user } : {}),
      },
      body: opts?.body ? JSON.stringify(opts.body) : undefined,
    });
    const json = (await res.json()) as Record<string, any>;
    return { status: res.status, json };
  }

  beforeEach(() => {
    expansionStore.resetExpansionStateForTests();
    commercialStore.resetCommercialStateForTests();
    aliases.clear();
    accounts.clear();
    pushedEvents.length = 0;
    failNextSync = false;
    onlineAccountIds = new Set<string>();

    accounts.set('acc_admin', makeAccount({ id: 'acc_admin', email: 'admin@test.local', username: 'Admin', role: 'admin' }));
    accounts.set('acc_canon_a', makeAccount({ id: 'acc_canon_a', email: 'alice@test.local', username: 'Alice', characterIds: ['char_a'] }));
    accounts.set('acc_other_b', makeAccount({ id: 'acc_other_b', email: 'bob@test.local', username: 'Bob', characterIds: ['char_b'] }));
    aliases.set('acc_legacy_alias_a', 'acc_canon_a');
  });

  after(() => {
    server?.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('1-3. creates manual order, blocks non-admin, and approves durably with audit metadata', async () => {
    const createRes = await reqJson('POST', '/api/payments/instapay/manual', {
      user: 'acc_canon_a',
      body: { referenceNumber: 'IPN-TEST-1001', characterId: 'char_a' },
    });
    assert.equal(createRes.status, 201);
    const orderId = createRes.json.order.id as string;

    // Appears in admin list with account identity & pending status
    const listNonAdmin = await reqJson('GET', '/api/admin/orders', { user: 'acc_canon_a' });
    assert.equal(listNonAdmin.status, 403);

    const listAdmin = await reqJson('GET', '/api/admin/orders', { user: 'acc_admin' });
    assert.equal(listAdmin.status, 200);
    assert.equal(listAdmin.json.orders[0].id, orderId);
    assert.equal(listAdmin.json.orders[0].accountUsername, 'Alice');
    assert.equal(listAdmin.json.orders[0].displayStatus, 'pending');

    // Non-admin cannot approve or retry sync
    const badApprove = await reqJson('POST', `/api/admin/orders/${orderId}/decide`, {
      user: 'acc_other_b',
      body: { decision: 'approve' },
    });
    assert.equal(badApprove.status, 403);

    // Admin approval persists durably to temp expansion_state.json + commercial_state.json
    const approveRes = await reqJson('POST', `/api/admin/orders/${orderId}/decide`, {
      user: 'acc_admin',
      body: { decision: 'approve' },
    });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.json.ok, true);
    assert.equal(approveRes.json.order.status, 'paid');
    assert.equal(approveRes.json.order.decidedBy, 'admin@test.local');
    assert.ok(approveRes.json.order.approvedAtMs > 0);
    assert.ok(approveRes.json.order.grantedTransactionId);
    assert.equal(approveRes.json.premiumStatus.active, true);
    assert.equal(approveRes.json.premiumStatus.daysRemaining, 30);

    // Verify durable files exist on disk in isolated temp dir
    const savedExp = JSON.parse(fs.readFileSync(path.join(tmpDir, 'expansion_state.json'), 'utf8'));
    assert.equal(savedExp.premiumAccounts.acc_canon_a.active, true);
    const savedCom = JSON.parse(fs.readFileSync(path.join(tmpDir, 'commercial_state.json'), 'utf8'));
    assert.equal(savedCom.orders[0].status, 'paid');
    assert.equal(savedCom.transactions[0].orderId, orderId);
  });

  it('4. resolves legacy/Google alias account strictly to canonical account without losing alias data', async () => {
    // Store an older order tied to the legacy alias ID
    commercialStore.addPaymentOrder({
      id: 'ord_alias_1',
      accountId: 'acc_legacy_alias_a',
      accountEmail: 'alice@test.local',
      characterName: 'SharedName',
      provider: 'manual_instapay',
      productId: 'premium_30d',
      productName: 'Eternal Realms Premium (30 Days)',
      daysGranted: 30,
      amountEgp: 149,
      currency: 'EGP',
      status: 'pending',
      referenceNumber: 'IPN-ALIAS-01',
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    });

    const approveRes = await reqJson('POST', '/api/admin/orders/ord_alias_1/decide', {
      user: 'acc_admin',
      body: { decision: 'approve' },
    });
    assert.equal(approveRes.status, 200);

    // Canonical & alias lookups agree on active Premium
    assert.equal(expansionStore.getPremiumStatusSnapshot('acc_canon_a').active, true);
    assert.equal(expansionStore.getPremiumStatusSnapshot('acc_legacy_alias_a').active, true);
    assert.equal(pushedEvents[0].accountId, 'acc_canon_a');
  });

  it('5-6. pushes immediately to online player and queues pendingNotification for offline player', async () => {
    // Case A: Online player receives live push and consumes pending notification
    onlineAccountIds.add('acc_canon_a');
    commercialStore.addPaymentOrder({
      id: 'ord_online_1',
      accountId: 'acc_canon_a',
      accountEmail: 'alice@test.local',
      characterName: 'SharedName',
      provider: 'manual_instapay',
      productId: 'premium_30d',
      productName: 'Eternal Realms Premium (30 Days)',
      daysGranted: 30,
      amountEgp: 149,
      currency: 'EGP',
      status: 'pending',
      referenceNumber: 'IPN-ONL-01',
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    });
    const resOnline = await reqJson('POST', '/api/admin/orders/ord_online_1/decide', {
      user: 'acc_admin',
      body: { decision: 'approve' },
    });
    assert.equal(resOnline.status, 200);
    assert.equal(resOnline.json.sync.onlineClientsNotified, 1);
    assert.equal(resOnline.json.sync.queuedForOfflineLogin, false);
    assert.equal(expansionStore.getPremiumRecord('acc_canon_a')?.pendingNotification, null);

    // Case B: Offline player keeps pendingNotification until next login
    onlineAccountIds.clear();
    commercialStore.addPaymentOrder({
      id: 'ord_offline_1',
      accountId: 'acc_other_b',
      accountEmail: 'bob@test.local',
      characterName: 'SharedName',
      provider: 'manual_instapay',
      productId: 'premium_30d',
      productName: 'Eternal Realms Premium (30 Days)',
      daysGranted: 30,
      amountEgp: 149,
      currency: 'EGP',
      status: 'pending',
      referenceNumber: 'IPN-OFF-01',
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    });
    const resOffline = await reqJson('POST', '/api/admin/orders/ord_offline_1/decide', {
      user: 'acc_admin',
      body: { decision: 'approve' },
    });
    assert.equal(resOffline.status, 200);
    assert.equal(resOffline.json.sync.onlineClientsNotified, 0);
    assert.equal(resOffline.json.sync.queuedForOfflineLogin, true);
    const pendingNote = expansionStore.getPremiumRecord('acc_other_b')?.pendingNotification;
    assert.ok(pendingNote && pendingNote.kind === 'activated');
    const consumed = expansionStore.consumePendingPremiumNotification('acc_other_b');
    assert.equal(consumed?.kind, 'activated');
    assert.equal(expansionStore.consumePendingPremiumNotification('acc_other_b'), null);
  });

  it('7. recovers from interrupted sync via retry-sync without granting extra days', async () => {
    commercialStore.addPaymentOrder({
      id: 'ord_retry_1',
      accountId: 'acc_canon_a',
      accountEmail: 'alice@test.local',
      characterName: 'SharedName',
      provider: 'manual_instapay',
      productId: 'premium_30d',
      productName: 'Eternal Realms Premium (30 Days)',
      daysGranted: 30,
      amountEgp: 149,
      currency: 'EGP',
      status: 'pending',
      referenceNumber: 'IPN-RETRY-01',
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    });

    failNextSync = true;
    const approveRes = await reqJson('POST', '/api/admin/orders/ord_retry_1/decide', {
      user: 'acc_admin',
      body: { decision: 'approve' },
    });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.json.sync.ok, false);
    assert.equal(approveRes.json.order.syncStatus, 'failed');
    assert.equal(approveRes.json.premiumStatus.status, 'sync_failed');
    assert.ok(expansionStore.getPendingSyncAccounts().includes('acc_canon_a'));
    const expiryAfterApprove = approveRes.json.premiumStatus.expiresAtMs;

    // Now sync recovers -> retry must succeed without changing expiresAtMs
    failNextSync = false;
    const retryRes = await reqJson('POST', '/api/admin/orders/ord_retry_1/retry-sync', {
      user: 'acc_admin',
    });
    assert.equal(retryRes.status, 200);
    assert.equal(retryRes.json.ok, true);
    assert.equal(retryRes.json.order.syncStatus, 'synced');
    assert.equal(retryRes.json.premiumStatus.status, 'active');
    assert.equal(retryRes.json.premiumStatus.expiresAtMs, expiryAfterApprove);
    assert.equal(expansionStore.getPendingSyncAccounts().includes('acc_canon_a'), false);
  });

  it('8-9. blocks duplicate approvals, duplicate idempotency keys, and duplicate Paymob webhooks', async () => {
    commercialStore.addPaymentOrder({
      id: 'ord_dup_1',
      accountId: 'acc_canon_a',
      accountEmail: 'alice@test.local',
      characterName: 'SharedName',
      provider: 'manual_instapay',
      productId: 'premium_30d',
      productName: 'Eternal Realms Premium (30 Days)',
      daysGranted: 30,
      amountEgp: 149,
      currency: 'EGP',
      status: 'pending',
      referenceNumber: 'IPN-DUP-01',
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    });

    const first = await reqJson('POST', '/api/admin/orders/ord_dup_1/decide', {
      user: 'acc_admin',
      body: { decision: 'approve' },
    });
    assert.equal(first.status, 200);
    const firstExpiry = first.json.premiumStatus.expiresAtMs;

    // Second approval attempt returns 409 and never adds extra days
    const second = await reqJson('POST', '/api/admin/orders/ord_dup_1/decide', {
      user: 'acc_admin',
      body: { decision: 'approve' },
    });
    assert.equal(second.status, 409);
    assert.equal(expansionStore.getPremiumStatusSnapshot('acc_canon_a').expiresAtMs, firstExpiry);

    // Direct idempotency key guard blocks duplicate grant
    const idem1 = expansionStore.applyPremiumEntitlementIdempotent({
      accountId: 'acc_canon_a',
      days: 30,
      grantedBy: 'admin@test.local',
      idempotencyKey: 'admin_grant:unique_key_1',
    });
    const idem2 = expansionStore.applyPremiumEntitlementIdempotent({
      accountId: 'acc_canon_a',
      days: 30,
      grantedBy: 'admin@test.local',
      idempotencyKey: 'admin_grant:unique_key_1',
    });
    assert.equal(idem1.duplicate, false);
    assert.equal(idem2.duplicate, true);
    assert.equal(idem2.record.expiresAtMs, idem1.record.expiresAtMs);

    // Duplicate Paymob webhook callback never grants extra days
    commercialStore.addPaymentOrder({
      id: 'ord_wh_1',
      accountId: 'acc_other_b',
      accountEmail: 'bob@test.local',
      characterName: 'SharedName',
      provider: 'paymob_instapay',
      productId: 'premium_30d',
      productName: 'Eternal Realms Premium (30 Days)',
      daysGranted: 30,
      amountEgp: 149,
      currency: 'EGP',
      status: 'pending',
      paymobOrderId: '998877',
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    });
    const whObj = {
      id: 551122,
      amount_cents: 14900,
      currency: 'EGP',
      created_at: '2026-12-29T00:00:00Z',
      error_occured: false,
      has_parent_transaction: false,
      integration_id: 1,
      is_3d_secure: false,
      is_auth: false,
      is_capture: false,
      is_refunded: false,
      is_standalone_payment: true,
      is_voided: false,
      order: { id: 998877, merchant_order_id: 'ord_wh_1' },
      owner: 1,
      pending: false,
      source_data: { pan: '1111', sub_type: 'InstaPay', type: 'wallet' },
      success: true,
    };
    const hmac = commercialStore.computePaymobHmacHex(whObj, process.env.PAYMOB_HMAC_SECRET!);
    const wh1 = await reqJson('POST', '/api/paymob-webhook', { body: { obj: whObj, hmac } });
    assert.equal(wh1.status, 200);
    assert.equal(wh1.json.duplicate, false);
    const wh2 = await reqJson('POST', '/api/paymob-webhook', { body: { obj: whObj, hmac } });
    assert.equal(wh2.status, 200);
    assert.equal(wh2.json.duplicate, true);
    assert.equal(expansionStore.getPremiumStatusSnapshot('acc_other_b').expiresAtMs, wh1.json.premiumExpiresAtMs);
  });

  it('10-12. enforces expiration, isolates accounts sharing a character name, upgrades legacy records, and logs audit events', () => {
    const t0 = 1_760_000_000_000;
    const grant = expansionStore.applyPremiumEntitlementIdempotent({
      accountId: 'acc_canon_a',
      days: 30,
      grantedBy: 'admin@test.local',
      idempotencyKey: 'exp_test_1',
      nowMs: t0,
    });
    assert.equal(isPremiumActive(grant.record, t0 + 1000), true);

    // Account B has the exact same character name ("SharedName") but MUST stay Free
    assert.equal(expansionStore.getPremiumStatusSnapshot('acc_other_b', t0 + 1000).active, false);
    assert.equal(expansionStore.getPremiumStatusSnapshot('acc_other_b', t0 + 1000).status, 'free');

    // Expiration transitions consistently
    const afterExpiry = t0 + 30 * MS_PER_DAY + 5000;
    assert.equal(isPremiumActive(grant.record, afterExpiry), false);
    const expiredRec = expansionStore.recordPremiumExpiredIfNeeded('acc_canon_a', afterExpiry);
    assert.ok(expiredRec);
    const expiredSnap = buildPremiumStatusSnapshot(expiredRec, 'acc_canon_a', afterExpiry);
    assert.equal(expiredSnap.active, false);
    assert.equal(expiredSnap.status, 'expired');

    // Legacy 5-field PremiumRecord loads safely without losing active status
    const legacy: PremiumRecord = {
      accountId: 'acc_legacy_only',
      active: true,
      expiresAtMs: t0 + 10 * MS_PER_DAY,
      grantedBy: 'legacy_admin',
      updatedAtMs: t0,
    };
    const norm = normalizePremiumRecord(legacy, 'acc_legacy_only');
    assert.ok(norm);
    assert.equal(norm.syncStatus, 'synced');
    assert.equal(buildPremiumStatusSnapshot(norm, 'acc_legacy_only', t0 + 1000).active, true);

    // Audit trail contains grant & expired events
    const logs = expansionStore.listPremiumAuditLogs(20);
    assert.ok(logs.some((l) => l.event === 'granted' && l.accountId === 'acc_canon_a'));
    assert.ok(logs.some((l) => l.event === 'expired' && l.accountId === 'acc_canon_a'));
  });
});
