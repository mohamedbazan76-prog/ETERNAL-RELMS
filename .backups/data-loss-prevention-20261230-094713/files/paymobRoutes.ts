import type { Request, RequestHandler, Response, Router } from 'express';
import { ITEMS, type CharacterData } from '../shared/gameData.ts';
import { MAX_SAFE_GOLD, parseNonNegativeGoldAmount } from './securityHelpers.ts';
import {
  COSMETIC_CATALOG,
  DEFAULT_PREMIUM_PRICE_EGP,
  MAJOR_BOSS_TIMERS,
  MAX_GUILD_BANK_ITEMS,
  MAX_HOUSE_CHEST_SLOTS,
  MAX_MARKET_LISTINGS_PER_ACCOUNT,
  PREMIUM_BENEFITS,
  PREMIUM_DURATION_DAYS,
  ARENA_STARTING_ELO,
  canCountRankedMatch,
  canWithdrawFromGuildBank,
  computeEloDelta,
  computeMarketProceeds,
  formatUtcDayKey,
  getNextLoginReward,
  normalizeInstaPayReference,
  sanitizeProofUrl,
  type PaymentOrder,
  type PaymentTransaction,
} from '../shared/commercialSystems.ts';
import { getActiveWorldEvents } from '../shared/expansionQuestsEvents.ts';
import {
  HOUSE_DEFINITIONS,
  canEditHouse,
  getPremiumLifecycleLabel,
  grantPremiumDays,
  isPremiumActive,
  type PremiumLifecycleStatus,
  type PremiumStatusSnapshot,
} from '../shared/housingPremium.ts';
import {
  addArenaMatch,
  addCosmeticUnlock,
  addGuildScrim,
  addMarketListing,
  addPaymentOrder,
  addPaymentTransaction,
  countActiveListingsByAccount,
  countPairMatchesToday,
  findPaymentOrderByPaymobId,
  flushCommercialStateSync,
  getArenaRating,
  getBossLastKilledMap,
  getCosmeticUnlocks,
  getHouseChest,
  getLoginRewardState,
  getMarketListingById,
  getOrCreateGuildBank,
  getPaymentOrderById,
  getTransactionForOrder,
  hasInstaPayReference,
  hasProcessedWebhookTx,
  hasTransactionForOrder,
  listAllOrders,
  listAllPaidOrders,
  listArenaLeaderboard,
  listGuildScrims,
  listMarketListings,
  listOrdersForAccount,
  listOrdersForAccounts,
  listRecentArenaMatches,
  listTransactionsForAccount,
  listTransactionsForAccounts,
  makeCommercialId,
  markProcessedWebhookTx,
  patchOrderSyncStatus,
  saveGuildBank,
  saveMarketListing,
  setArenaRating,
  setHouseChest,
  setLoginRewardState,
  updatePaymentOrder,
  verifyPaymobHmac,
} from './commercialStore.ts';
import {
  applyPremiumEntitlementIdempotent,
  getHouseRecord,
  getPremiumRecord,
  getPremiumStatusSnapshot,
  hasAppliedEntitlementKey,
  markPremiumSyncResult,
  reconcilePaidOrderIntoEntitlement,
} from './expansionStore.ts';
import {
  appendAuditLog,
  checkRateLimit,
  getPortalGuildById,
  type ServerAccountRecord,
} from './portalStore.ts';

export interface PremiumSyncDispatchResult {
  ok: boolean;
  onlineClientsNotified: number;
  queuedForOfflineLogin: boolean;
  error?: string;
}

export interface CommercialRouteDeps {
  requireAuth: RequestHandler;
  requireAdmin: RequestHandler;
  getClientIp: (req: Request) => string;
  resolveCharacter: (charId: string) => CharacterData | undefined;
  markCharacterDirty: (charId: string) => void;
  flushWorldPersist: () => void;
  getZoneAt?: (x: number, z: number, floor: number) => string;
  resolveAccountById?: (accountId: string) => ServerAccountRecord | undefined;
  resolveCanonicalAccountId?: (idOrAlias: string) => string;
  getAccountAliasIds?: (idOrAlias: string) => string[];
  onPremiumEntitlementChanged?: (
    accountId: string,
    reason: 'activated' | 'extended' | 'revoked' | 'expired' | 'retry',
    details?: { orderId?: string; referenceNumber?: string; message?: string }
  ) => PremiumSyncDispatchResult;
}

/**
 * Safely reconciles any already-paid orders in commercial_state.json for a specific
 * canonical account (including legacy aliases) into expansion_state.json.
 * Strictly idempotent: never double-grants and never overrides revocations/expirations.
 */
export function reconcilePaidOrdersForAccount(
  rawAccountId: string,
  resolveCanonical: (id: string) => string,
  getAliasIds?: (id: string) => string[],
  nowMs = Date.now()
): { reconciledCount: number; accountId: string } {
  const canonicalId = resolveCanonical(rawAccountId);
  if (!canonicalId) return { reconciledCount: 0, accountId: '' };
  const aliasIds = new Set<string>([rawAccountId, canonicalId, ...(getAliasIds ? getAliasIds(canonicalId) : [])]);
  const orders = listOrdersForAccounts(aliasIds);
  let reconciledCount = 0;
  for (const ord of orders) {
    if (ord.status !== 'paid') continue;
    const res = reconcilePaidOrderIntoEntitlement(ord, nowMs);
    if (res.reconciled) reconciledCount += 1;
  }
  return { reconciledCount, accountId: canonicalId };
}

/**
 * Runs idempotent paid-order reconciliation across all stored paid orders on startup.
 */
export function reconcileAllPaidOrders(nowMs = Date.now()): { reconciledCount: number } {
  const paidOrders = listAllPaidOrders();
  let reconciledCount = 0;
  for (const ord of paidOrders) {
    const res = reconcilePaidOrderIntoEntitlement(ord, nowMs);
    if (res.reconciled) reconciledCount += 1;
  }
  return { reconciledCount };
}

function getConfiguredPriceEgp(): number {
  const parsed = Number(process.env.PREMIUM_PRICE_EGP);
  if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 50_000) {
    return Math.round(parsed);
  }
  return DEFAULT_PREMIUM_PRICE_EGP;
}

function isPaymobConfigured(): boolean {
  const hasIntention = Boolean(
    process.env.PAYMOB_SECRET_KEY &&
      process.env.PAYMOB_PUBLIC_KEY &&
      process.env.PAYMOB_INTEGRATION_ID_INSTAPAY
  );
  const hasClassic = Boolean(
    process.env.PAYMOB_API_KEY &&
      process.env.PAYMOB_INTEGRATION_ID_INSTAPAY &&
      process.env.PAYMOB_IFRAME_ID
  );
  return hasIntention || hasClassic;
}

function getPrimaryChar(
  acc: ServerAccountRecord,
  requestedCharId: unknown,
  resolveCharacter: (charId: string) => CharacterData | undefined
): { charId: string; char: CharacterData } | null {
  const wanted = typeof requestedCharId === 'string' ? requestedCharId.trim() : '';
  const orderedIds =
    wanted && acc.characterIds.includes(wanted)
      ? [wanted, ...acc.characterIds.filter((id) => id !== wanted)]
      : acc.characterIds;
  for (const cid of orderedIds) {
    const ch = resolveCharacter(cid);
    if (ch) return { charId: cid, char: ch };
  }
  return null;
}

function findBackpackItem(char: CharacterData, itemId: string) {
  return (char.backpack || []).find((s) => s.itemId === itemId);
}

function removeFromBackpack(char: CharacterData, itemId: string, qty: number): boolean {
  const bp = char.backpack || [];
  const idx = bp.findIndex((s) => s.itemId === itemId);
  if (idx < 0 || bp[idx].qty < qty) return false;
  bp[idx].qty -= qty;
  if (bp[idx].qty <= 0) bp.splice(idx, 1);
  return true;
}

function addToBackpack(char: CharacterData, itemId: string, qty: number): boolean {
  if (!Array.isArray(char.backpack)) char.backpack = [];
  const existing = char.backpack.find((s) => s.itemId === itemId);
  if (existing) {
    existing.qty = Math.min(100, existing.qty + qty);
    return true;
  }
  if (char.backpack.length >= 24) return false;
  char.backpack.push({ uid: makeCommercialId('itm'), itemId, qty: Math.min(100, qty) });
  return true;
}

function isSafeZoneName(zone: string | undefined): boolean {
  const safeZones = new Set([
    'eldoria',
    'eldoria_harbor',
    'port_solis',
    'aetherport',
    'frozen_harbor',
  ]);
  return Boolean(zone && safeZones.has(zone));
}

export function attachCommercialRoutes(router: Router, deps: CommercialRouteDeps): void {
  const { requireAuth, requireAdmin, getClientIp, resolveCharacter, markCharacterDirty, flushWorldPersist } = deps;
  const resolveCanonical = (id: string) =>
    deps.resolveCanonicalAccountId ? deps.resolveCanonicalAccountId(id) : id;
  const dispatchPremiumSync = (
    accountId: string,
    reason: 'activated' | 'extended' | 'revoked' | 'expired' | 'retry',
    details?: { orderId?: string; referenceNumber?: string; message?: string }
  ): PremiumSyncDispatchResult => {
    if (!deps.onPremiumEntitlementChanged) {
      return { ok: true, onlineClientsNotified: 0, queuedForOfflineLogin: true };
    }
    try {
      return deps.onPremiumEntitlementChanged(accountId, reason, details);
    } catch (err) {
      return {
        ok: false,
        onlineClientsNotified: 0,
        queuedForOfflineLogin: true,
        error: err instanceof Error ? err.message : 'Unexpected sync dispatch error',
      };
    }
  };
  const deriveOrderDisplayStatus = (
    order: PaymentOrder,
    snapshot: PremiumStatusSnapshot
  ): { status: PremiumLifecycleStatus; label: string } => {
    if (order.status === 'rejected') return { status: 'rejected', label: getPremiumLifecycleLabel('rejected') };
    if (order.status === 'failed') return { status: 'rejected', label: 'Failed' };
    if (order.status === 'refunded') return { status: 'revoked', label: 'Refunded' };
    if (order.status === 'pending') return { status: 'pending', label: getPremiumLifecycleLabel('pending') };
    // Paid order: reflect real synchronization & Premium lifecycle status
    if (order.syncStatus === 'failed' || snapshot.syncStatus === 'failed') {
      return { status: 'sync_failed', label: getPremiumLifecycleLabel('sync_failed') };
    }
    if (order.syncStatus === 'pending' || snapshot.syncStatus === 'pending') {
      return { status: 'sync_pending', label: getPremiumLifecycleLabel('sync_pending') };
    }
    if (snapshot.active) return { status: 'active', label: getPremiumLifecycleLabel('active') };
    if (snapshot.status === 'expired') return { status: 'expired', label: getPremiumLifecycleLabel('expired') };
    if (snapshot.status === 'revoked') return { status: 'revoked', label: getPremiumLifecycleLabel('revoked') };
    return { status: 'approved', label: getPremiumLifecycleLabel('approved') };
  };

  // =========================================================================
  // PUBLIC STORE CONFIG (Zero secret keys exposed!)
  // =========================================================================
  router.get('/payments/config', (_req, res) => {
    const instaPayHandle = (process.env.INSTAPAY_HANDLE || '').trim();
    res.json({
      productId: 'premium_30d',
      productName: 'Eternal Realms Premium (30 Days)',
      durationDays: PREMIUM_DURATION_DAYS,
      priceEgp: getConfiguredPriceEgp(),
      currency: 'EGP',
      paymobConfigured: isPaymobConfigured(),
      paymobWebhookConfigured: Boolean(process.env.PAYMOB_HMAC_SECRET),
      manualInstaPayConfigured: Boolean(instaPayHandle),
      instaPayHandle: instaPayHandle || null,
      benefits: PREMIUM_BENEFITS,
      cosmetics: COSMETIC_CATALOG,
    });
  });

  // =========================================================================
  // PAYMOB CHECKOUT CREATION (Server-Authoritative)
  // =========================================================================
  router.post('/payments/paymob/create', requireAuth, async (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const ip = getClientIp(req);
    if (!checkRateLimit(`paymob_create:${acc.id}:${ip}`, 6, 60_000)) {
      res.status(429).json({ error: 'Too many checkout attempts. Please wait a minute.' });
      return;
    }

    const priceEgp = getConfiguredPriceEgp();
    const primary = getPrimaryChar(acc, req.body?.characterId, resolveCharacter);
    const now = Date.now();
    const orderId = makeCommercialId('ord');
    const order: PaymentOrder = {
      id: orderId,
      accountId: resolveCanonical(acc.id),
      accountEmail: acc.email,
      characterName: primary?.char.name || acc.username || 'Adventurer',
      provider: 'paymob_instapay',
      productId: 'premium_30d',
      productName: 'Eternal Realms Premium (30 Days)',
      daysGranted: PREMIUM_DURATION_DAYS,
      amountEgp: priceEgp,
      currency: 'EGP',
      status: 'pending',
      createdAtMs: now,
      updatedAtMs: now,
    };

    const secretKey = process.env.PAYMOB_SECRET_KEY || '';
    const publicKey = process.env.PAYMOB_PUBLIC_KEY || '';
    const integrationId = Number(process.env.PAYMOB_INTEGRATION_ID_INSTAPAY || 0);

    // Modern Paymob Intention API (Unified Checkout w/ InstaPay)
    if (secretKey && publicKey && Number.isFinite(integrationId) && integrationId > 0) {
      try {
        const origin = String(req.headers.origin || process.env.APP_URL || '').replace(/\/$/, '');
        const intentionRes = await fetch('https://accept.paymob.com/v1/intention/', {
          method: 'POST',
          headers: {
            Authorization: `Token ${secretKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: priceEgp * 100,
            currency: 'EGP',
            payment_methods: [integrationId],
            items: [
              {
                name: order.productName,
                amount: priceEgp * 100,
                description: `${PREMIUM_DURATION_DAYS} days of Eternal Realms Premium Membership`,
                quantity: 1,
              },
            ],
            billing_data: {
              first_name: (order.characterName || 'Adventurer').slice(0, 40),
              last_name: 'Player',
              email: acc.email,
              phone_number: 'NA',
              apartment: 'NA',
              floor: 'NA',
              street: 'NA',
              building: 'NA',
              city: 'Cairo',
              country: 'EG',
              state: 'NA',
            },
            special_reference: order.id,
            redirection_url: origin ? `${origin}/payment/success?order=${order.id}` : undefined,
            notification_url: origin ? `${origin}/api/paymob-webhook` : undefined,
            extras: {
              internal_order_id: order.id,
              account_id: acc.id,
            },
          }),
        });

        const payload = (await intentionRes.json().catch(() => ({}))) as Record<string, any>;
        if (!intentionRes.ok || !payload.client_secret) {
          order.status = 'failed';
          order.adminNote = 'Paymob intention creation failed.';
          addPaymentOrder(order);
          res.status(502).json({
            ok: false,
            configured: true,
            fallbackAvailable: true,
            error: 'Paymob gateway could not initialize checkout right now. You may use Manual InstaPay below.',
          });
          return;
        }

        order.paymobIntentionId = String(payload.id || '');
        if (payload.payment_keys?.[0]?.order_id) {
          order.paymobOrderId = String(payload.payment_keys[0].order_id);
        } else if (payload.intention_order_id) {
          order.paymobOrderId = String(payload.intention_order_id);
        }
        addPaymentOrder(order);
        const checkoutUrl = `https://accept.paymob.com/unifiedcheckout/?publicKey=${encodeURIComponent(
          publicKey
        )}&clientSecret=${encodeURIComponent(String(payload.client_secret))}`;
        res.status(201).json({
          ok: true,
          configured: true,
          order,
          checkoutUrl,
        });
        return;
      } catch {
        order.status = 'failed';
        order.adminNote = 'Network error reaching Paymob gateway.';
        addPaymentOrder(order);
        res.status(502).json({
          ok: false,
          configured: true,
          fallbackAvailable: true,
          error: 'Could not reach Paymob right now. Please try Manual InstaPay below.',
        });
        return;
      }
    }

    // Legacy Paymob Auth + Order + Payment Key + Iframe flow fallback
    const apiKey = process.env.PAYMOB_API_KEY || '';
    const iframeId = process.env.PAYMOB_IFRAME_ID || '';
    if (apiKey && iframeId && Number.isFinite(integrationId) && integrationId > 0) {
      try {
        const authRes = await fetch('https://accept.paymob.com/api/auth/tokens', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ api_key: apiKey }),
        });
        const authJson = (await authRes.json().catch(() => ({}))) as Record<string, any>;
        if (!authRes.ok || !authJson.token) throw new Error('paymob auth failed');

        const ordRes = await fetch('https://accept.paymob.com/api/ecommerce/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            auth_token: authJson.token,
            delivery_needed: 'false',
            amount_cents: String(priceEgp * 100),
            currency: 'EGP',
            merchant_order_id: order.id,
            items: [],
          }),
        });
        const ordJson = (await ordRes.json().catch(() => ({}))) as Record<string, any>;
        if (!ordRes.ok || !ordJson.id) throw new Error('paymob order failed');

        const keyRes = await fetch('https://accept.paymob.com/api/acceptance/payment_keys', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            auth_token: authJson.token,
            amount_cents: String(priceEgp * 100),
            expiration: 3600,
            order_id: ordJson.id,
            billing_data: {
              first_name: (order.characterName || 'Adventurer').slice(0, 40),
              last_name: 'Player',
              email: acc.email,
              phone_number: 'NA',
              apartment: 'NA',
              floor: 'NA',
              street: 'NA',
              building: 'NA',
              city: 'Cairo',
              country: 'EG',
              state: 'NA',
            },
            currency: 'EGP',
            integration_id: integrationId,
          }),
        });
        const keyJson = (await keyRes.json().catch(() => ({}))) as Record<string, any>;
        if (!keyRes.ok || !keyJson.token) throw new Error('paymob key failed');

        order.paymobOrderId = String(ordJson.id);
        addPaymentOrder(order);
        const checkoutUrl = `https://accept.paymob.com/api/acceptance/iframes/${encodeURIComponent(
          iframeId
        )}?payment_token=${encodeURIComponent(String(keyJson.token))}`;
        res.status(201).json({ ok: true, configured: true, order, checkoutUrl });
        return;
      } catch {
        order.status = 'failed';
        order.adminNote = 'Classic Paymob checkout creation failed.';
        addPaymentOrder(order);
        res.status(502).json({
          ok: false,
          configured: true,
          fallbackAvailable: true,
          error: 'Paymob checkout failed to initialize. Please use Manual InstaPay below.',
        });
        return;
      }
    }

    // Paymob keys are not yet configured — inform client gracefully so Manual InstaPay can be used
    res.status(200).json({
      ok: false,
      configured: false,
      fallbackAvailable: true,
      priceEgp,
      message:
        'Automated Paymob checkout is not enabled on this server yet. Please use the Manual InstaPay option below to activate 30-day Premium.',
    });
  });

  // =========================================================================
  // PAYMOB SIGNED WEBHOOK (HMAC-SHA512 Verified + Idempotent)
  // =========================================================================
  router.post('/paymob-webhook', (req, res) => {
    const hmacSecret = process.env.PAYMOB_HMAC_SECRET || '';
    if (!hmacSecret) {
      res.status(503).json({ error: 'Paymob webhook HMAC secret is not configured.' });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, any>;
    const obj = body.obj && typeof body.obj === 'object' ? (body.obj as Record<string, any>) : body;
    const receivedHmac =
      (typeof req.query?.hmac === 'string' && req.query.hmac) ||
      (typeof body.hmac === 'string' && body.hmac) ||
      (typeof req.headers['x-paymob-hmac'] === 'string' ? req.headers['x-paymob-hmac'] : '');

    if (!verifyPaymobHmac(obj, receivedHmac, hmacSecret)) {
      appendAuditLog('paymob_hmac_rejected', 'webhook', 'Rejected Paymob webhook with invalid HMAC signature', 'warn');
      res.status(401).json({ error: 'Invalid webhook signature.' });
      return;
    }

    const txId = String(obj.id || '').trim();
    if (!txId) {
      res.status(400).json({ error: 'Missing transaction id.' });
      return;
    }

    // Idempotency guard: duplicate webhook callbacks never grant Premium twice
    if (hasProcessedWebhookTx(txId)) {
      res.status(200).json({ ok: true, duplicate: true });
      return;
    }

    const success = obj.success === true;
    const pending = obj.pending === true;
    const errorOccurred = obj.error_occured === true;
    const isVoided = obj.is_voided === true;
    const isRefunded = obj.is_refunded === true;
    const currency = String(obj.currency || '').toUpperCase();
    const amountCents = Number(obj.amount_cents || 0);

    const paymobOrderId = String(obj.order?.id || '').trim();
    const merchantOrderId = String(
      obj.order?.merchant_order_id || obj.extras?.internal_order_id || ''
    ).trim();

    let order =
      (merchantOrderId ? getPaymentOrderById(merchantOrderId) : undefined) ||
      (paymobOrderId ? findPaymentOrderByPaymobId(paymobOrderId) : undefined);

    if (!order) {
      appendAuditLog('paymob_order_missing', 'webhook', `Verified tx ${txId} matched no internal order`, 'warn');
      res.status(404).json({ error: 'Matching order not found.' });
      return;
    }

    const now = Date.now();
    if (order.status === 'paid') {
      markProcessedWebhookTx(txId);
      res.status(200).json({ ok: true, duplicate: true, orderId: order.id });
      return;
    }

    if (!success || pending || errorOccurred || isVoided || isRefunded) {
      order.status = isRefunded ? 'refunded' : pending ? 'pending' : 'failed';
      order.updatedAtMs = now;
      updatePaymentOrder(order);
      markProcessedWebhookTx(txId);
      res.status(200).json({ ok: true, status: order.status, orderId: order.id });
      return;
    }

    const expectedCents = order.amountEgp * 100;
    if (currency !== 'EGP' || !Number.isFinite(amountCents) || amountCents < expectedCents) {
      appendAuditLog(
        'paymob_amount_mismatch',
        'webhook',
        `Order ${order.id} expected ${expectedCents} EGP cents, got ${amountCents} ${currency}`,
        'warn'
      );
      res.status(400).json({ error: 'Payment amount or currency mismatch.' });
      return;
    }

    // Grant +30 days Premium idempotently (stacks cleanly if already active, resolves canonical account)
    const canonicalAccountId = resolveCanonical(order.accountId);
    const idempotencyKey = `order:${order.id}`;
    const grantRes = applyPremiumEntitlementIdempotent({
      accountId: canonicalAccountId,
      days: order.daysGranted,
      grantedBy: 'paymob_webhook',
      idempotencyKey,
      extraKeys: [`paymob_tx:${txId}`],
      nowMs: now,
      meta: {
        planId: order.productId,
        planName: order.productName,
        paymentReference: txId,
        orderId: order.id,
        approvedBy: 'paymob_webhook',
        approvedAtMs: now,
        renewalStatus: 'one_time',
      },
    });
    const updatedPrem = grantRes.record;

    order.status = 'paid';
    order.paymobOrderId = paymobOrderId || order.paymobOrderId;
    order.approvedAtMs = order.approvedAtMs || now;
    order.paidAtMs = order.paidAtMs || now;
    order.premiumActivatedAtMs = updatedPrem.activatedAtMs || now;
    order.premiumExpiresAtMs = updatedPrem.expiresAtMs;
    order.entitlementAppliedAtMs = grantRes.existingGrant?.appliedAtMs || now;
    order.syncStatus = 'pending';
    order.updatedAtMs = now;
    updatePaymentOrder(order);
    markProcessedWebhookTx(txId);

    let tx = getTransactionForOrder(order.id);
    if (!tx) {
      tx = {
        id: makeCommercialId('tx'),
        orderId: order.id,
        accountId: canonicalAccountId,
        provider: 'paymob_instapay',
        externalTxId: txId,
        amountEgp: order.amountEgp,
        currency: 'EGP',
        daysGranted: order.daysGranted,
        premiumExpiresAtMs: updatedPrem.expiresAtMs,
        createdAtMs: now,
      };
      addPaymentTransaction(tx);
    }
    order.grantedTransactionId = tx.id;
    updatePaymentOrder(order);
    flushCommercialStateSync();

    const syncRes = grantRes.persisted
      ? dispatchPremiumSync(canonicalAccountId, grantRes.wasExtended ? 'extended' : 'activated', {
          orderId: order.id,
          referenceNumber: txId,
        })
      : {
          ok: false,
          onlineClientsNotified: 0,
          queuedForOfflineLogin: true,
          error: 'Entitlement state could not be flushed to disk yet.',
        };

    markPremiumSyncResult(canonicalAccountId, syncRes.ok, Date.now(), syncRes.error, false);
    patchOrderSyncStatus(
      order.id,
      {
        syncStatus: syncRes.ok ? 'synced' : 'failed',
        lastSyncedAtMs: syncRes.ok ? Date.now() : undefined,
        lastSyncError: syncRes.error,
        incrementAttempts: true,
      },
      true
    );

    const snapshot = getPremiumStatusSnapshot(canonicalAccountId, Date.now());
    appendAuditLog(
      'paymob_payment_paid',
      'webhook',
      `${grantRes.duplicate ? 'Deduplicated' : `Granted +${order.daysGranted}d`} Premium for ${canonicalAccountId} (order ${order.id}, tx ${txId}, sync=${syncRes.ok ? 'ok' : 'failed'})`,
      syncRes.ok ? 'info' : 'warn'
    );

    res.status(200).json({
      ok: true,
      duplicate: grantRes.duplicate,
      orderId: order.id,
      premiumExpiresAtMs: updatedPrem.expiresAtMs,
      premiumStatus: snapshot,
      sync: syncRes,
    });
  });

  // =========================================================================
  // MANUAL INSTAPAY FALLBACK (Pending Admin Approval)
  // =========================================================================
  router.post('/payments/instapay/manual', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const ip = getClientIp(req);
    if (!checkRateLimit(`instapay_manual:${acc.id}:${ip}`, 5, 10 * 60_000)) {
      res.status(429).json({ error: 'Too many manual payment submissions. Please wait before trying again.' });
      return;
    }

    const referenceNumber = normalizeInstaPayReference(req.body?.referenceNumber);
    if (referenceNumber.length < 6) {
      res.status(400).json({ error: 'Please enter a valid InstaPay reference number (at least 6 characters).' });
      return;
    }
    if (hasInstaPayReference(referenceNumber)) {
      res.status(409).json({ error: 'That InstaPay reference number has already been submitted.' });
      return;
    }

    const proofUrl = sanitizeProofUrl(req.body?.proofUrl);
    if (typeof req.body?.proofUrl === 'string' && req.body.proofUrl.trim() && !proofUrl) {
      res.status(400).json({ error: 'Proof link must be a valid https:// URL (under 500 chars).' });
      return;
    }
    const proofNote = String(req.body?.proofNote || '').trim().slice(0, 280);
    const primary = getPrimaryChar(acc, req.body?.characterId, resolveCharacter);
    const now = Date.now();
    const order: PaymentOrder = {
      id: makeCommercialId('ord'),
      accountId: resolveCanonical(acc.id),
      accountEmail: acc.email,
      characterName: primary?.char.name || acc.username || 'Adventurer',
      provider: 'manual_instapay',
      productId: 'premium_30d',
      productName: 'Eternal Realms Premium (30 Days)',
      daysGranted: PREMIUM_DURATION_DAYS,
      amountEgp: getConfiguredPriceEgp(),
      currency: 'EGP',
      status: 'pending',
      referenceNumber,
      proofUrl: proofUrl || undefined,
      proofNote: proofNote || undefined,
      createdAtMs: now,
      updatedAtMs: now,
    };
    addPaymentOrder(order);
    appendAuditLog(
      'instapay_manual_submitted',
      acc.email,
      `Submitted InstaPay manual order ${order.id} (ref ${referenceNumber}, ${order.amountEgp} EGP)`,
      'info'
    );
    res.status(201).json({ ok: true, order });
  });

  // =========================================================================
  // PLAYER PAYMENT HISTORY
  // =========================================================================
  router.get('/payments/history', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const canonicalId = resolveCanonical(acc.id);
    const now = Date.now();
    reconcilePaidOrdersForAccount(canonicalId, resolveCanonical, deps.getAccountAliasIds, now);
    const aliasIds = new Set<string>([
      acc.id,
      canonicalId,
      ...(deps.getAccountAliasIds ? deps.getAccountAliasIds(canonicalId) : []),
    ]);
    const snapshot = getPremiumStatusSnapshot(canonicalId, now);
    const orders = (aliasIds.size > 1 ? listOrdersForAccounts(aliasIds) : listOrdersForAccount(canonicalId)).map(
      (o) => {
        const display = deriveOrderDisplayStatus(o, snapshot);
        return {
          ...o,
          displayStatus: display.status,
          displayStatusLabel: display.label,
        };
      }
    );
    const transactions =
      aliasIds.size > 1 ? listTransactionsForAccounts(aliasIds) : listTransactionsForAccount(canonicalId);
    res.json({
      premium: snapshot,
      orders,
      transactions,
    });
  });

  // =========================================================================
  // ADMIN ORDER REVIEW (Approve / Reject Manual InstaPay + Sync Status)
  // =========================================================================
  router.get('/admin/orders', requireAdmin, (req, res) => {
    const status = typeof req.query?.status === 'string' ? req.query.status : undefined;
    const now = Date.now();
    const rawOrders =
      status === 'sync_pending' || status === 'sync_failed'
        ? listAllOrders('paid')
        : listAllOrders(status);

    const enriched = rawOrders
      .map((o) => {
        const canonicalId = resolveCanonical(o.accountId);
        const targetAcc = deps.resolveAccountById?.(canonicalId);
        const premiumStatus = getPremiumStatusSnapshot(canonicalId, now);
        const display = deriveOrderDisplayStatus(o, premiumStatus);
        return {
          ...o,
          canonicalAccountId: canonicalId,
          firebaseUid: targetAcc?.googleUid || null,
          accountUsername: targetAcc?.username || '',
          accountRole: targetAcc?.role || 'player',
          premiumStatus,
          displayStatus: display.status,
          displayStatusLabel: display.label,
        };
      })
      .filter((o) => {
        if (status === 'sync_pending') return o.displayStatus === 'sync_pending';
        if (status === 'sync_failed') return o.displayStatus === 'sync_failed';
        return true;
      });

    res.json({
      orders: enriched,
    });
  });

  router.post('/admin/orders/:id/decide', requireAdmin, (req, res) => {
    const adminAcc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const order = getPaymentOrderById(String(req.params.id || ''));
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const idempotencyKey = `order:${order.id}`;
    if (
      order.status === 'paid' ||
      hasTransactionForOrder(order.id) ||
      hasAppliedEntitlementKey(idempotencyKey)
    ) {
      const canonicalId = resolveCanonical(order.accountId);
      const snapshot = getPremiumStatusSnapshot(canonicalId, Date.now());
      res.status(409).json({
        error: 'Order has already been approved and paid.',
        order,
        premiumStatus: snapshot,
      });
      return;
    }
    const decision = req.body?.decision === 'approve' ? 'approve' : req.body?.decision === 'reject' ? 'reject' : null;
    if (!decision) {
      res.status(400).json({ error: 'decision must be "approve" or "reject".' });
      return;
    }
    const adminNote = String(req.body?.adminNote || '').trim().slice(0, 240);
    const now = Date.now();

    if (decision === 'reject') {
      order.status = 'rejected';
      order.adminNote = adminNote || 'Rejected by administrator.';
      order.decidedBy = adminAcc.email;
      order.updatedAtMs = now;
      updatePaymentOrder(order);
      flushCommercialStateSync();
      appendAuditLog(
        'admin_order_rejected',
        adminAcc.email,
        `Rejected order ${order.id} (ref ${order.referenceNumber || 'n/a'}) for ${order.accountEmail}`,
        'warn'
      );
      res.json({ ok: true, order });
      return;
    }

    // Verify canonical account ownership before granting Premium
    const canonicalAccountId = resolveCanonical(order.accountId);
    if (deps.resolveAccountById) {
      const targetAcc = deps.resolveAccountById(canonicalAccountId);
      if (!targetAcc) {
        appendAuditLog(
          'admin_order_account_missing',
          adminAcc.email,
          `Blocked approval of order ${order.id}: account ${canonicalAccountId} not found`,
          'warn'
        );
        res.status(404).json({
          error: `Target player account (${order.accountEmail}) could not be verified. Approval blocked to prevent misallocated Premium.`,
        });
        return;
      }
    }

    // Approve & grant +30 days Premium idempotently (stacks if already active)
    const txRef = order.referenceNumber || order.id;
    const grantRes = applyPremiumEntitlementIdempotent({
      accountId: canonicalAccountId,
      days: order.daysGranted,
      grantedBy: adminAcc.email,
      idempotencyKey,
      nowMs: now,
      meta: {
        planId: order.productId,
        planName: order.productName,
        paymentReference: txRef,
        orderId: order.id,
        approvedBy: adminAcc.email,
        approvedAtMs: now,
        renewalStatus: 'one_time',
      },
    });
    const nextPrem = grantRes.record;

    let tx = getTransactionForOrder(order.id);
    if (!tx) {
      tx = {
        id: makeCommercialId('tx'),
        orderId: order.id,
        accountId: canonicalAccountId,
        provider: order.provider,
        externalTxId: txRef,
        amountEgp: order.amountEgp,
        currency: 'EGP',
        daysGranted: order.daysGranted,
        premiumExpiresAtMs: nextPrem.expiresAtMs,
        createdAtMs: now,
      };
      addPaymentTransaction(tx);
    }

    order.status = 'paid';
    order.adminNote = adminNote || 'Verified InstaPay payment.';
    order.decidedBy = adminAcc.email;
    order.approvedAtMs = now;
    order.paidAtMs = now;
    order.grantedTransactionId = tx.id;
    order.premiumActivatedAtMs = nextPrem.activatedAtMs || now;
    order.premiumExpiresAtMs = nextPrem.expiresAtMs;
    order.entitlementAppliedAtMs = grantRes.existingGrant?.appliedAtMs || now;
    order.syncStatus = 'pending';
    order.updatedAtMs = now;
    updatePaymentOrder(order);
    flushCommercialStateSync();

    const syncRes = grantRes.persisted
      ? dispatchPremiumSync(canonicalAccountId, grantRes.wasExtended ? 'extended' : 'activated', {
          orderId: order.id,
          referenceNumber: txRef,
        })
      : {
          ok: false,
          onlineClientsNotified: 0,
          queuedForOfflineLogin: true,
          error: 'Entitlement write could not be flushed to disk yet.',
        };

    markPremiumSyncResult(canonicalAccountId, syncRes.ok, Date.now(), syncRes.error, false);
    const updatedOrder =
      patchOrderSyncStatus(
        order.id,
        {
          syncStatus: syncRes.ok ? 'synced' : 'failed',
          lastSyncedAtMs: syncRes.ok ? Date.now() : undefined,
          lastSyncError: syncRes.error,
          incrementAttempts: true,
        },
        true
      ) || order;

    const premiumStatus = getPremiumStatusSnapshot(canonicalAccountId, Date.now());
    appendAuditLog(
      'admin_order_approved',
      adminAcc.email,
      `Approved order ${order.id} (+${order.daysGranted}d Premium) for ${order.accountEmail} [${canonicalAccountId}] sync=${syncRes.ok ? 'ok' : 'failed'} online=${syncRes.onlineClientsNotified}`,
      syncRes.ok ? 'info' : 'warn'
    );

    const targetAccForUid = deps.resolveAccountById?.(canonicalAccountId);
    res.json({
      ok: true,
      duplicate: grantRes.duplicate,
      order: updatedOrder,
      transaction: tx,
      canonicalAccountId,
      firebaseUid: targetAccForUid?.googleUid || null,
      premium: getPremiumRecord(canonicalAccountId) || nextPrem,
      premiumStatus,
      sync: syncRes,
    });
  });

  router.post('/admin/orders/:id/retry-sync', requireAdmin, (req, res) => {
    const adminAcc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const order = getPaymentOrderById(String(req.params.id || ''));
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.status !== 'paid') {
      res.status(400).json({ error: 'Only approved/paid orders can be synchronized.' });
      return;
    }
    const canonicalAccountId = resolveCanonical(order.accountId);
    const syncRes = dispatchPremiumSync(canonicalAccountId, 'retry', {
      orderId: order.id,
      referenceNumber: order.referenceNumber || order.id,
    });
    markPremiumSyncResult(canonicalAccountId, syncRes.ok, Date.now(), syncRes.error, true);
    const updatedOrder =
      patchOrderSyncStatus(
        order.id,
        {
          syncStatus: syncRes.ok ? 'synced' : 'failed',
          lastSyncedAtMs: syncRes.ok ? Date.now() : undefined,
          lastSyncError: syncRes.error,
          incrementAttempts: true,
        },
        true
      ) || order;
    const premiumStatus = getPremiumStatusSnapshot(canonicalAccountId, Date.now());
    appendAuditLog(
      'admin_order_sync_retried',
      adminAcc.email,
      `Retried Premium sync for order ${order.id} (${canonicalAccountId}) result=${syncRes.ok ? 'ok' : 'failed'}`,
      syncRes.ok ? 'info' : 'warn'
    );
    res.json({
      ok: syncRes.ok,
      order: updatedOrder,
      premiumStatus,
      sync: syncRes,
    });
  });

  // =========================================================================
  // MARKET BOARD (Server-Authoritative, Anti-Dupe, 5% Gold Sink)
  // =========================================================================
  router.get('/market/listings', (_req, res) => {
    res.json({ listings: listMarketListings('active') });
  });

  router.post('/market/listings', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const ip = getClientIp(req);
    if (!checkRateLimit(`market_list:${acc.id}:${ip}`, 12, 60_000)) {
      res.status(429).json({ error: 'Too many market actions. Please slow down.' });
      return;
    }
    if (countActiveListingsByAccount(acc.id) >= MAX_MARKET_LISTINGS_PER_ACCOUNT) {
      res.status(400).json({ error: `Maximum ${MAX_MARKET_LISTINGS_PER_ACCOUNT} active listings per account.` });
      return;
    }
    const primary = getPrimaryChar(acc, req.body?.characterId, resolveCharacter);
    if (!primary) {
      res.status(404).json({ error: 'Character not found.' });
      return;
    }
    const itemId = String(req.body?.itemId || '').trim();
    const itemDef = ITEMS[itemId];
    if (!itemDef) {
      res.status(400).json({ error: 'Unknown item.' });
      return;
    }
    const qty = Math.floor(Number(req.body?.qty || 1));
    const priceGold = Math.floor(Number(req.body?.priceGold || 0));
    if (!Number.isFinite(qty) || qty < 1 || qty > 100) {
      res.status(400).json({ error: 'Quantity must be between 1 and 100.' });
      return;
    }
    if (!Number.isFinite(priceGold) || priceGold < 10 || priceGold > 5_000_000) {
      res.status(400).json({ error: 'Price must be between 10 and 5,000,000 gold.' });
      return;
    }
    const slot = findBackpackItem(primary.char, itemId);
    if (!slot || slot.qty < qty) {
      res.status(400).json({ error: 'Insufficient item quantity in backpack.' });
      return;
    }
    // Escrow atomically from backpack to prevent dupes
    if (!removeFromBackpack(primary.char, itemId, qty)) {
      res.status(400).json({ error: 'Could not escrow item from backpack.' });
      return;
    }
    markCharacterDirty(primary.charId);
    const { feeGold } = computeMarketProceeds(priceGold);
    const now = Date.now();
    const listing = addMarketListing({
      id: makeCommercialId('mkt'),
      sellerAccountId: acc.id,
      sellerCharacterId: primary.charId,
      sellerName: primary.char.name,
      itemId,
      itemName: itemDef.name,
      qty,
      priceGold,
      feeGold,
      status: 'active',
      createdAtMs: now,
      updatedAtMs: now,
    });
    flushWorldPersist();
    res.status(201).json({ ok: true, listing });
  });

  router.post('/market/listings/:id/buy', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const listing = getMarketListingById(String(req.params.id || ''));
    if (!listing || listing.status !== 'active') {
      res.status(404).json({ error: 'Listing is no longer available.' });
      return;
    }
    if (listing.sellerAccountId === acc.id) {
      res.status(400).json({ error: 'You cannot buy your own listing. Cancel it instead.' });
      return;
    }
    const buyer = getPrimaryChar(acc, req.body?.characterId, resolveCharacter);
    if (!buyer) {
      res.status(404).json({ error: 'Buyer character not found.' });
      return;
    }
    if ((buyer.char.gold || 0) < listing.priceGold) {
      res.status(400).json({ error: `Requires ${listing.priceGold} carried gold.` });
      return;
    }
    if (!addToBackpack(buyer.char, listing.itemId, listing.qty)) {
      res.status(400).json({ error: 'Not enough backpack space for this purchase.' });
      return;
    }
    buyer.char.gold -= listing.priceGold;
    markCharacterDirty(buyer.charId);

    const { sellerReceivesGold } = computeMarketProceeds(listing.priceGold);
    const sellerChar = resolveCharacter(listing.sellerCharacterId);
    if (sellerChar) {
      sellerChar.bankGold = (sellerChar.bankGold || 0) + sellerReceivesGold;
      markCharacterDirty(listing.sellerCharacterId);
    }

    listing.status = 'sold';
    listing.buyerName = buyer.char.name;
    listing.updatedAtMs = Date.now();
    saveMarketListing(listing);
    flushWorldPersist();

    res.json({ ok: true, listing, remainingGold: buyer.char.gold, feeSinkGold: listing.feeGold });
  });

  router.post('/market/listings/:id/cancel', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const listing = getMarketListingById(String(req.params.id || ''));
    if (!listing || listing.status !== 'active') {
      res.status(404).json({ error: 'Active listing not found.' });
      return;
    }
    if (listing.sellerAccountId !== acc.id && acc.role !== 'admin') {
      res.status(403).json({ error: 'Only the seller may cancel this listing.' });
      return;
    }
    const sellerChar = resolveCharacter(listing.sellerCharacterId);
    if (!sellerChar || !addToBackpack(sellerChar, listing.itemId, listing.qty)) {
      res.status(400).json({ error: 'Free up a backpack slot before cancelling this listing.' });
      return;
    }
    markCharacterDirty(listing.sellerCharacterId);
    listing.status = 'cancelled';
    listing.updatedAtMs = Date.now();
    saveMarketListing(listing);
    flushWorldPersist();
    res.json({ ok: true, listing });
  });

  // =========================================================================
  // GUILD BANK & SCRIM SCHEDULING
  // =========================================================================
  router.get('/guilds/:id/bank', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const guild = getPortalGuildById(String(req.params.id || ''));
    if (!guild) {
      res.status(404).json({ error: 'Guild not found.' });
      return;
    }
    const isMember = guild.members.some((m) => acc.characterIds.includes(m.charId)) || acc.role === 'admin';
    if (!isMember) {
      res.status(403).json({ error: 'Guild Bank is visible only to guild members.' });
      return;
    }
    res.json({
      bank: getOrCreateGuildBank(guild.id),
      scrims: listGuildScrims(guild.id),
    });
  });

  router.post('/guilds/:id/bank/deposit', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const guild = getPortalGuildById(String(req.params.id || ''));
    if (!guild) {
      res.status(404).json({ error: 'Guild not found.' });
      return;
    }
    const member = guild.members.find((m) => acc.characterIds.includes(m.charId));
    if (!member) {
      res.status(403).json({ error: 'Only guild members may deposit to the Guild Bank.' });
      return;
    }
    const ch = resolveCharacter(member.charId);
    if (!ch) {
      res.status(404).json({ error: 'Character not found.' });
      return;
    }
    const bank = getOrCreateGuildBank(guild.id);
    const goldAmount = parseNonNegativeGoldAmount(req.body?.gold);
    if (goldAmount === null) {
      res.status(400).json({ error: 'Invalid gold amount.' });
      return;
    }
    const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId.trim() : '';
    const qty = Math.floor(Number(req.body?.qty || 1));

    if (goldAmount > 0) {
      if ((ch.gold || 0) < goldAmount || bank.gold + goldAmount > MAX_SAFE_GOLD) {
        res.status(400).json({ error: (ch.gold || 0) < goldAmount ? 'Not enough carried gold.' : 'Guild Bank gold cap reached.' });
        return;
      }
      ch.gold -= goldAmount;
      bank.gold += goldAmount;
      bank.logs.unshift({
        id: makeCommercialId('gbl'),
        actorName: ch.name,
        action: 'deposit_gold',
        summary: `Deposited ${goldAmount} gold`,
        atMs: Date.now(),
      });
    } else if (itemId && ITEMS[itemId] && qty >= 1 && qty <= 100) {
      if (bank.items.length >= MAX_GUILD_BANK_ITEMS && !bank.items.some((s) => s.itemId === itemId)) {
        res.status(400).json({ error: 'Guild Bank vault is full.' });
        return;
      }
      if (!removeFromBackpack(ch, itemId, qty)) {
        res.status(400).json({ error: 'Insufficient item quantity in backpack.' });
        return;
      }
      const existing = bank.items.find((s) => s.itemId === itemId);
      if (existing) existing.qty += qty;
      else bank.items.push({ itemId, itemName: ITEMS[itemId].name, qty });
      bank.logs.unshift({
        id: makeCommercialId('gbl'),
        actorName: ch.name,
        action: 'deposit_item',
        summary: `Deposited ${qty}x ${ITEMS[itemId].name}`,
        atMs: Date.now(),
      });
    } else {
      res.status(400).json({ error: 'Provide a positive gold amount or valid itemId + qty.' });
      return;
    }

    if (bank.logs.length > 60) bank.logs.length = 60;
    bank.updatedAtMs = Date.now();
    saveGuildBank(bank);
    markCharacterDirty(member.charId);
    flushWorldPersist();
    res.json({ ok: true, bank });
  });

  router.post('/guilds/:id/bank/withdraw', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const guild = getPortalGuildById(String(req.params.id || ''));
    if (!guild) {
      res.status(404).json({ error: 'Guild not found.' });
      return;
    }
    const member = guild.members.find((m) => acc.characterIds.includes(m.charId));
    if (!member) {
      res.status(403).json({ error: 'Only guild members may access the Guild Bank.' });
      return;
    }
    const bank = getOrCreateGuildBank(guild.id);
    const goldAmount = parseNonNegativeGoldAmount(req.body?.gold);
    if (goldAmount === null) {
      res.status(400).json({ error: 'Invalid gold amount.' });
      return;
    }
    const perm = canWithdrawFromGuildBank(member.rank, goldAmount, bank.withdrawDailyLimitGold);
    if (!perm.allowed) {
      res.status(403).json({ error: perm.reason });
      return;
    }
    const ch = resolveCharacter(member.charId);
    if (!ch) {
      res.status(404).json({ error: 'Character not found.' });
      return;
    }
    const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId.trim() : '';
    const qty = Math.floor(Number(req.body?.qty || 1));

    if (goldAmount > 0) {
      if (bank.gold < goldAmount || (ch.gold || 0) + goldAmount > MAX_SAFE_GOLD) {
        res.status(400).json({ error: bank.gold < goldAmount ? 'Insufficient gold in Guild Bank.' : 'Carried gold limit reached.' });
        return;
      }
      bank.gold -= goldAmount;
      ch.gold = (ch.gold || 0) + goldAmount;
      bank.logs.unshift({
        id: makeCommercialId('gbl'),
        actorName: ch.name,
        action: 'withdraw_gold',
        summary: `Withdrew ${goldAmount} gold`,
        atMs: Date.now(),
      });
    } else if (itemId && qty >= 1 && qty <= 100) {
      const idx = bank.items.findIndex((s) => s.itemId === itemId);
      if (idx < 0 || bank.items[idx].qty < qty) {
        res.status(400).json({ error: 'Insufficient item quantity in Guild Bank.' });
        return;
      }
      if (!addToBackpack(ch, itemId, qty)) {
        res.status(400).json({ error: 'Backpack is full.' });
        return;
      }
      const itemName = bank.items[idx].itemName;
      bank.items[idx].qty -= qty;
      if (bank.items[idx].qty <= 0) bank.items.splice(idx, 1);
      bank.logs.unshift({
        id: makeCommercialId('gbl'),
        actorName: ch.name,
        action: 'withdraw_item',
        summary: `Withdrew ${qty}x ${itemName}`,
        atMs: Date.now(),
      });
    } else {
      res.status(400).json({ error: 'Provide a positive gold amount or valid itemId + qty.' });
      return;
    }

    if (bank.logs.length > 60) bank.logs.length = 60;
    bank.updatedAtMs = Date.now();
    saveGuildBank(bank);
    markCharacterDirty(member.charId);
    flushWorldPersist();
    res.json({ ok: true, bank });
  });

  router.post('/guilds/:id/scrims', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const guild = getPortalGuildById(String(req.params.id || ''));
    if (!guild) {
      res.status(404).json({ error: 'Guild not found.' });
      return;
    }
    const manager = guild.members.find(
      (m) => acc.characterIds.includes(m.charId) && (m.rank === 'leader' || m.rank === 'officer')
    );
    if (!manager && acc.role !== 'admin') {
      res.status(403).json({ error: 'Only Guild Leaders or Officers can schedule scrims.' });
      return;
    }
    const opponentGuildName = String(req.body?.opponentGuildName || '').trim().slice(0, 32);
    const scheduledForIso = String(req.body?.scheduledForIso || '').trim().slice(0, 40);
    const mode = req.body?.mode === '10v10' || req.body?.mode === 'open' ? req.body.mode : '5v5';
    const notes = String(req.body?.notes || '').trim().slice(0, 200);
    if (!opponentGuildName || !scheduledForIso) {
      res.status(400).json({ error: 'Opponent guild name and schedule date are required.' });
      return;
    }
    const scrim = addGuildScrim({
      id: makeCommercialId('scrim'),
      guildId: guild.id,
      guildName: guild.name,
      opponentGuildName,
      scheduledForIso,
      mode,
      notes,
      createdBy: manager?.charName || acc.username || 'Admin',
      createdAtMs: Date.now(),
    });
    res.status(201).json({ ok: true, scrim });
  });

  // =========================================================================
  // HOUSE STORAGE CHESTS
  // =========================================================================
  router.get('/houses/:id/chest', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const houseId = String(req.params.id || '');
    const rec = getHouseRecord(houseId);
    if (!rec || !HOUSE_DEFINITIONS.some((h) => h.id === houseId)) {
      res.status(404).json({ error: 'House not found.' });
      return;
    }
    if (!canEditHouse(rec, acc.id) && acc.role !== 'admin') {
      res.status(403).json({ error: 'Only the house owner may access the storage chest.' });
      return;
    }
    res.json({ chest: getHouseChest(houseId), maxSlots: MAX_HOUSE_CHEST_SLOTS });
  });

  router.put('/houses/:id/chest', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const houseId = String(req.params.id || '');
    const rec = getHouseRecord(houseId);
    if (!rec || !HOUSE_DEFINITIONS.some((h) => h.id === houseId)) {
      res.status(404).json({ error: 'House not found.' });
      return;
    }
    if (!canEditHouse(rec, acc.id)) {
      res.status(403).json({ error: 'Only the house owner may update the storage chest.' });
      return;
    }
    const action = req.body?.action === 'withdraw' ? 'withdraw' : 'deposit';
    const itemId = String(req.body?.itemId || '').trim();
    const qty = Math.floor(Number(req.body?.qty || 1));
    if (!ITEMS[itemId] || qty < 1 || qty > 100) {
      res.status(400).json({ error: 'Valid itemId and qty (1-100) required.' });
      return;
    }
    const primary = getPrimaryChar(acc, req.body?.characterId, resolveCharacter);
    if (!primary) {
      res.status(404).json({ error: 'Character not found.' });
      return;
    }
    const chest = getHouseChest(houseId);
    if (action === 'deposit') {
      if (chest.items.length >= MAX_HOUSE_CHEST_SLOTS && !chest.items.some((s) => s.itemId === itemId)) {
        res.status(400).json({ error: 'House storage chest is full.' });
        return;
      }
      if (!removeFromBackpack(primary.char, itemId, qty)) {
        res.status(400).json({ error: 'Insufficient item quantity in backpack.' });
        return;
      }
      const existing = chest.items.find((s) => s.itemId === itemId);
      if (existing) existing.qty += qty;
      else chest.items.push({ itemId, itemName: ITEMS[itemId].name, qty });
    } else {
      const idx = chest.items.findIndex((s) => s.itemId === itemId);
      if (idx < 0 || chest.items[idx].qty < qty) {
        res.status(400).json({ error: 'Insufficient item quantity in storage chest.' });
        return;
      }
      if (!addToBackpack(primary.char, itemId, qty)) {
        res.status(400).json({ error: 'Backpack is full.' });
        return;
      }
      chest.items[idx].qty -= qty;
      if (chest.items[idx].qty <= 0) chest.items.splice(idx, 1);
    }
    chest.updatedAtMs = Date.now();
    setHouseChest(chest);
    markCharacterDirty(primary.charId);
    flushWorldPersist();
    res.json({ ok: true, chest });
  });

  // =========================================================================
  // RANKED PVP ARENA (ELO + Anti-Farm + Kill Feed)
  // =========================================================================
  router.get('/arena/leaderboard', (_req, res) => {
    res.json({
      leaderboard: listArenaLeaderboard(30),
      recentMatches: listRecentArenaMatches(15),
    });
  });

  router.post('/arena/match', requireAdmin, (req, res) => {
    const winnerAccountId = String(req.body?.winnerAccountId || '').trim();
    const loserAccountId = String(req.body?.loserAccountId || '').trim();
    const winnerCharId = String(req.body?.winnerCharId || '').trim();
    const loserCharId = String(req.body?.loserCharId || '').trim();
    const zone = String(req.body?.zone || 'arena_pit').trim();

    const winnerChar = resolveCharacter(winnerCharId);
    const loserChar = resolveCharacter(loserCharId);
    if (!winnerChar || !loserChar) {
      res.status(404).json({ error: 'Both winner and loser characters must exist.' });
      return;
    }

    const dayKey = formatUtcDayKey();
    const matchesTodayBetweenPair = countPairMatchesToday(winnerAccountId, loserAccountId, dayKey);
    const check = canCountRankedMatch({
      winnerAccountId,
      loserAccountId,
      winnerLevel: winnerChar.level || 1,
      loserLevel: loserChar.level || 1,
      isSafeZone: isSafeZoneName(zone),
      matchesTodayBetweenPair,
    });
    if (!check.allowed) {
      res.status(400).json({ ok: false, error: check.reason });
      return;
    }

    const winRec = getArenaRating(winnerAccountId) || {
      accountId: winnerAccountId,
      characterId: winnerCharId,
      characterName: winnerChar.name,
      vocation: winnerChar.vocation,
      level: winnerChar.level || 1,
      elo: ARENA_STARTING_ELO,
      wins: 0,
      losses: 0,
      streak: 0,
      updatedAtMs: Date.now(),
    };
    const loseRec = getArenaRating(loserAccountId) || {
      accountId: loserAccountId,
      characterId: loserCharId,
      characterName: loserChar.name,
      vocation: loserChar.vocation,
      level: loserChar.level || 1,
      elo: ARENA_STARTING_ELO,
      wins: 0,
      losses: 0,
      streak: 0,
      updatedAtMs: Date.now(),
    };

    const { winnerDelta, loserDelta } = computeEloDelta(winRec.elo, loseRec.elo);
    const rewardGold = 150 + Math.min(200, Math.floor((loseRec.level || 1) * 2));
    const now = Date.now();
    winRec.elo += winnerDelta;
    winRec.wins += 1;
    winRec.streak += 1;
    winRec.level = winnerChar.level || winRec.level;
    winRec.updatedAtMs = now;
    loseRec.elo = Math.max(600, loseRec.elo + loserDelta);
    loseRec.losses += 1;
    loseRec.streak = 0;
    loseRec.level = loserChar.level || loseRec.level;
    loseRec.updatedAtMs = now;
    setArenaRating(winRec);
    setArenaRating(loseRec);

    winnerChar.gold = (winnerChar.gold || 0) + rewardGold;
    markCharacterDirty(winnerCharId);

    const match = addArenaMatch({
      id: makeCommercialId('ar'),
      winnerAccountId,
      winnerName: winnerChar.name,
      loserAccountId,
      loserName: loserChar.name,
      winnerEloDelta: winnerDelta,
      loserEloDelta: loserDelta,
      rewardGold,
      zone,
      dayKey,
      atMs: now,
    });
    res.status(201).json({ ok: true, match, winner: winRec, loser: loseRec });
  });

  // =========================================================================
  // RETENTION: 7-DAY LOGIN REWARDS, WORLD EVENTS & BOSS TIMERS
  // =========================================================================
  router.get('/retention/status', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const now = Date.now();
    const todayKey = formatUtcDayKey(now);
    const loginState = getLoginRewardState(acc.id);
    const nextLogin = getNextLoginReward(loginState, todayKey);
    const lastKilled = getBossLastKilledMap();

    const bossTimers = MAJOR_BOSS_TIMERS.map((b) => {
      const killedAt = lastKilled[b.bossId] || 0;
      const respawnAtMs = killedAt > 0 ? killedAt + b.respawnMinutes * 60_000 : 0;
      const remainingSeconds = respawnAtMs > now ? Math.ceil((respawnAtMs - now) / 1000) : 0;
      return {
        ...b,
        status: remainingSeconds > 0 ? 'respawning' : 'alive',
        remainingSeconds,
        respawnAtMs,
      };
    });

    res.json({
      loginReward: {
        canClaim: nextLogin.canClaim,
        streak: nextLogin.nextStreak,
        reward: nextLogin.reward,
        lastClaimDayKey: loginState?.lastClaimDayKey || '',
      },
      activeEvents: getActiveWorldEvents(now),
      bossTimers,
      unlockedCosmetics: getCosmeticUnlocks(acc.id),
    });
  });

  router.post('/retention/login-claim', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const now = Date.now();
    const todayKey = formatUtcDayKey(now);
    const existing = getLoginRewardState(acc.id);
    const next = getNextLoginReward(existing, todayKey);
    if (!next.canClaim) {
      res.status(409).json({ error: 'Today’s login reward has already been claimed.' });
      return;
    }
    const primary = getPrimaryChar(acc, req.body?.characterId, resolveCharacter);
    if (!primary) {
      res.status(404).json({ error: 'Create a character first to claim your daily reward.' });
      return;
    }
    primary.char.gold = (primary.char.gold || 0) + next.reward.gold;
    markCharacterDirty(primary.charId);

    const saved = {
      accountId: acc.id,
      streak: next.nextStreak,
      lastClaimDayKey: todayKey,
      totalClaims: (existing?.totalClaims || 0) + 1,
      updatedAtMs: now,
    };
    setLoginRewardState(saved);
    flushWorldPersist();

    res.json({
      ok: true,
      reward: next.reward,
      streak: saved.streak,
      newGold: primary.char.gold,
    });
  });

  // =========================================================================
  // NON-P2W COSMETICS SHOP (Gold Sink Preview)
  // =========================================================================
  router.post('/cosmetics/purchase', requireAuth, (req, res) => {
    const acc = (req as Request & { authAccount: ServerAccountRecord }).authAccount;
    const cosmeticId = String(req.body?.cosmeticId || '').trim();
    const def = COSMETIC_CATALOG.find((c) => c.id === cosmeticId);
    if (!def) {
      res.status(404).json({ error: 'Cosmetic item not found.' });
      return;
    }
    const unlocked = getCosmeticUnlocks(acc.id);
    if (unlocked.includes(def.id)) {
      res.status(409).json({ error: 'You already own this cosmetic.' });
      return;
    }
    const primary = getPrimaryChar(acc, req.body?.characterId, resolveCharacter);
    if (!primary) {
      res.status(404).json({ error: 'Character not found.' });
      return;
    }
    if ((primary.char.gold || 0) < def.priceGold) {
      res.status(400).json({ error: `Requires ${def.priceGold} carried gold coins.` });
      return;
    }
    primary.char.gold -= def.priceGold;
    markCharacterDirty(primary.charId);
    const updatedUnlocks = addCosmeticUnlock(acc.id, def.id);
    flushWorldPersist();
    res.json({ ok: true, cosmetic: def, unlockedCosmetics: updatedUnlocks, remainingGold: primary.char.gold });
  });
}
