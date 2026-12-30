import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Crown,
  Gift,
  ShieldCheck,
  ShoppingBag,
  Snowflake,
  Sparkles,
  Swords,
  Trophy,
  XCircle,
} from 'lucide-react';
import type { AccountCharacterSummary, PublicAccount } from '../shared/portalTypes';
import type {
  ArenaMatchRecord,
  ArenaRatingRecord,
  MarketListing,
  PaymentOrder,
  PaymentTransaction,
} from '../shared/commercialSystems';
import type { PremiumLifecycleStatus, PremiumStatusSnapshot } from '../shared/housingPremium';
import { ITEMS, type ItemDef } from '../shared/gameData';
import { portalApi } from '../services/portalApi';
import { auth } from '../services/firebase';
import {
  approveOrderAtomicallyInFirestore,
  mirrorPendingOrderToFirestore,
  rejectOrderInFirestore,
} from '../services/firebasePremium';
import { formatDateTime, PageBannerHeader } from './portalHelpers';
import { ItemInspectModal, ItemPreviewImage } from './ItemPreview3D';

interface StorePageProps {
  account: PublicAccount | null;
  characters: AccountCharacterSummary[];
  onNavigate: (path: string) => void;
}

export const PremiumStorePage: React.FC<StorePageProps> = ({
  account,
  characters,
  onNavigate,
}) => {
  const [config, setConfig] = useState<Awaited<ReturnType<typeof portalApi.getStoreConfig>> | null>(null);
  const [history, setHistory] = useState<{
    premium: PremiumStatusSnapshot;
    orders: (PaymentOrder & { displayStatus?: PremiumLifecycleStatus; displayStatusLabel?: string })[];
    transactions: PaymentTransaction[];
  } | null>(null);
  const [unlockedCosmetics, setUnlockedCosmetics] = useState<string[]>([]);
  const [selectedCharId, setSelectedCharId] = useState<string>('');
  const [refNumber, setRefNumber] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [proofNote, setProofNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedCharId && characters.length > 0) {
      setSelectedCharId(characters[0].id);
    }
  }, [characters, selectedCharId]);

  const loadData = useCallback(async () => {
    try {
      const cfg = await portalApi.getStoreConfig();
      setConfig(cfg);
      if (account) {
        const [hist, ret] = await Promise.all([
          portalApi.getPaymentHistory(),
          portalApi.getRetentionStatus().catch(() => null),
        ]);
        setHistory(hist);
        if (ret) setUnlockedCosmetics(ret.unlockedCosmetics || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load store.');
    }
  }, [account]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Auto-refresh while any order is pending approval or synchronization
  useEffect(() => {
    if (!account || !history?.orders.some((o) => o.status === 'pending' || o.syncStatus === 'pending')) {
      return;
    }
    const timer = window.setInterval(() => {
      void loadData();
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [account, history?.orders, loadData]);

  const handlePaymobCheckout = async () => {
    if (!account) {
      onNavigate('/login');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await portalApi.createPaymobCheckout(selectedCharId || undefined);
      if (res.ok && res.checkoutUrl) {
        window.location.assign(res.checkoutUrl);
        return;
      }
      setNotice(
        res.message ||
          res.error ||
          'Automated Paymob checkout is not enabled yet. Please use the Manual InstaPay form below.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!account) {
      onNavigate('/login');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await portalApi.submitManualInstaPay({
        referenceNumber: refNumber,
        proofUrl: proofUrl.trim() || undefined,
        proofNote: proofNote.trim() || undefined,
        characterId: selectedCharId || undefined,
      });
      let mirrorNote = '';
      if (auth.currentUser?.uid) {
        const mRes = await mirrorPendingOrderToFirestore(res.order, auth.currentUser.uid);
        mirrorNote = mRes.ok ? ' Real-time live unlock is linked.' : '';
      }
      setRefNumber('');
      setProofUrl('');
      setProofNote('');
      setNotice(
        `InstaPay order ${res.order.id} submitted for review. Your 30-day Premium will activate immediately as soon as an admin accepts it.${mirrorNote}`
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit InstaPay reference.');
    } finally {
      setBusy(false);
    }
  };

  const handleBuyCosmetic = async (cosmeticId: string) => {
    if (!account) {
      onNavigate('/login');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await portalApi.purchaseCosmetic(cosmeticId, selectedCharId || undefined);
      setUnlockedCosmetics(res.unlockedCosmetics);
      setNotice(`Cosmetic unlocked! Remaining carried gold: ${res.remainingGold.toLocaleString()}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to unlock cosmetic.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-8 text-[#e7decb]">
      <PageBannerHeader
        kicker="Membership & Cosmetics"
        title="Premium Store"
        subtitle="Unlock the full Lv 8–150 Ice Continent, Frozen Harbor Housing, and fair non-P2W membership."
      />

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-200">
          {notice}
        </div>
      )}

      {/* Status + Hero Purchase Card */}
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3 rounded-2xl border border-[#c5a059]/35 bg-[#10151f] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300 border border-cyan-400/30">
                <Snowflake className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-[#f6d365]">
                  {config?.productName || 'Eternal Realms Premium (30 Days)'}
                </h2>
                <p className="text-xs text-[#b7afa0]">
                  Stacks cleanly if you already have active Premium days.
                </p>
              </div>
            </div>
            <div className="text-right">
              <div className="text-3xl font-extrabold text-white">
                {config?.priceEgp ?? 149}{' '}
                <span className="text-base font-semibold text-[#c5a059]">EGP</span>
              </div>
              <div className="text-xs text-[#9e9689]">per 30 days • one-time</div>
            </div>
          </div>

          {history?.premium.active ? (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-emerald-300 font-semibold text-sm">
                  <Crown className="h-4 w-4" />
                  <span>Premium Active — {history.premium.daysRemaining} days remaining</span>
                </div>
                <div className="text-[11px] text-emerald-200/80">
                  {history.premium.planName}
                  {history.premium.activatedAtMs > 0 ? ` · Activated ${formatDateTime(history.premium.activatedAtMs)}` : ''}
                </div>
              </div>
              <div className="text-right space-y-0.5">
                <div className="text-xs text-emerald-200/90">
                  Expires {formatDateTime(history.premium.expiresAtMs)}
                </div>
                <div className={`text-[10px] font-semibold uppercase ${
                  history.premium.syncStatus === 'failed'
                    ? 'text-rose-300'
                    : history.premium.syncStatus === 'pending'
                    ? 'text-amber-300'
                    : 'text-cyan-300'
                }`}>
                  Game Sync: {history.premium.syncStatus === 'failed' ? 'Failed (retrying)' : history.premium.syncStatus === 'pending' ? 'Pending' : 'Synced'}
                </div>
              </div>
            </div>
          ) : history?.premium.status === 'expired' ? (
            <div className="rounded-xl border border-amber-500/40 bg-amber-950/25 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-200">
              <span>Your Premium Membership expired on {formatDateTime(history.premium.expiresAtMs)}. Renew anytime to unlock Ice Continent & Frozen Harbor housing again.</span>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-700 bg-[#0b1018] px-4 py-3 text-xs text-[#c7bba6]">
              Existing Eldoria, Solis, Egypt, and Cathedral zones remain 100% free. Premium unlocks the Ice Continent & Frozen Harbor Town housing district.
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            {(config?.benefits || []).map((b) => (
              <div key={b.id} className="rounded-xl border border-slate-800 bg-[#0c111a] p-3.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#f3e6cc]">
                  <ShieldCheck className="h-4 w-4 text-cyan-300 shrink-0" />
                  <span>{b.title}</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#a8a092]">{b.description}</p>
              </div>
            ))}
          </div>

          {characters.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#b7afa0]">
              <span>Active character for gold/receipt:</span>
              <select
                value={selectedCharId}
                onChange={(e) => setSelectedCharId(e.target.value)}
                className="rounded-lg border border-slate-700 bg-[#0b0f16] px-2.5 py-1.5 text-xs text-white"
              >
                {characters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (Lv {c.level})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={handlePaymobCheckout}
              className="inline-flex min-h-[46px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#d4a648] to-[#b8862f] px-6 py-2.5 text-sm font-bold text-[#0b0e14] transition hover:brightness-110 disabled:opacity-60"
            >
              <Crown className="h-4 w-4" />
              <span>{busy ? 'Processing…' : 'Buy Premium (30 Days) — Paymob / InstaPay'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/market')}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#0c111a] px-4 py-2.5 text-sm font-semibold text-[#e5dcc9] hover:border-[#c5a059]/60"
            >
              <ShoppingBag className="h-4 w-4 text-[#c5a059]" />
              <span>Market & Rewards</span>
            </button>
          </div>
          {!config?.paymobConfigured && (
            <p className="text-[11px] text-amber-300/90">
              Instant Paymob checkout awaits gateway keys — Manual InstaPay fallback below is ready anytime.
            </p>
          )}
        </div>

        {/* Manual InstaPay Fallback */}
        <form
          onSubmit={handleManualSubmit}
          className="lg:col-span-2 rounded-2xl border border-cyan-500/25 bg-[#0f1621] p-6 space-y-4"
        >
          <div>
            <h3 className="text-lg font-bold text-cyan-200">Manual InstaPay Payment</h3>
            <p className="mt-1 text-xs text-[#a8b2c0]">
              Send exact amount{' '}
              <strong className="text-white">{config?.priceEgp ?? 149} EGP</strong> via InstaPay to{' '}
              <strong className="text-cyan-300">
                {config?.instaPayHandle || 'Owner handle configured by Admin'}
              </strong>
              , then submit your transfer reference for approval.
            </p>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#d8cfc0]">InstaPay Reference Number *</span>
            <input
              type="text"
              required
              value={refNumber}
              onChange={(e) => setRefNumber(e.target.value)}
              placeholder="e.g. IPN-48291037"
              className="w-full rounded-lg border border-slate-700 bg-[#090d14] px-3 py-2 text-sm text-white placeholder:text-slate-500"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#d8cfc0]">Proof Screenshot Link (optional https://)</span>
            <input
              type="url"
              value={proofUrl}
              onChange={(e) => setProofUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-lg border border-slate-700 bg-[#090d14] px-3 py-2 text-sm text-white placeholder:text-slate-500"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#d8cfc0]">Note / Sender Name (optional)</span>
            <textarea
              rows={2}
              value={proofNote}
              onChange={(e) => setProofNote(e.target.value)}
              placeholder="Optional note to help verify your transfer faster"
              className="w-full rounded-lg border border-slate-700 bg-[#090d14] px-3 py-2 text-sm text-white placeholder:text-slate-500"
            />
          </label>

          <button
            type="submit"
            disabled={busy || !account}
            className="w-full min-h-[44px] rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-4 py-2 text-sm font-bold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50"
          >
            {account ? 'Submit InstaPay Reference' : 'Sign in to Submit Payment'}
          </button>
        </form>
      </div>

      {/* Non-P2W Cosmetic Shop Preview */}
      <section className="rounded-2xl border border-slate-800 bg-[#10151f] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-[#f6d365]" />
          <h3 className="text-lg font-bold text-[#f6d365]">Cosmetic Boutique (Non-P2W Gold Sinks)</h3>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(config?.cosmetics || []).map((c) => {
            const owned = unlockedCosmetics.includes(c.id);
            return (
              <div
                key={c.id}
                className="flex flex-col justify-between rounded-xl border border-[#c5a059]/35 bg-gradient-to-b from-[#111724] via-[#0c111b] to-[#080b11] p-5 space-y-4 transition-colors hover:border-[#f6d365]/70"
              >
                <div className="space-y-3">
                  <div className="flex h-20 items-center justify-center rounded-lg border border-slate-800/80 bg-[#080b11]">
                    <Crown className="h-9 w-9 text-[#f6d365] drop-shadow-[0_0_12px_rgba(246,211,101,0.35)]" />
                  </div>
                  <div className="text-[11px] font-semibold tracking-wide text-[#c5a059]">
                    {c.previewBadge}
                  </div>
                  <h4 className="font-display font-bold text-white text-base">{c.name}</h4>
                  <p className="text-xs leading-relaxed text-[#b9b2a4]">{c.description}</p>
                </div>
                <button
                  type="button"
                  disabled={busy || owned || !account}
                  onClick={() => handleBuyCosmetic(c.id)}
                  className="w-full min-h-[40px] rounded-lg border border-[#c5a059]/40 bg-[#151c29] py-2 text-xs font-bold text-[#f6d365] hover:border-[#f6d365] disabled:opacity-55"
                >
                  {owned ? 'Owned' : `${c.priceGold.toLocaleString()} gold`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Payment & Transaction History */}
      {account && (
        <section className="rounded-2xl border border-slate-800 bg-[#10151f] p-6 space-y-4">
          <h3 className="text-lg font-bold text-white">Your Orders & Transactions</h3>
          {!history?.orders.length ? (
            <p className="text-xs text-[#a8a092]">No payment orders yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-[#9e9689]">
                  <tr>
                    <th className="py-2 pr-3">Order</th>
                    <th className="py-2 pr-3">Method</th>
                    <th className="py-2 pr-3">Amount</th>
                    <th className="py-2 pr-3">Ref</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Approved</th>
                    <th className="py-2">Expiry</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {history.orders.map((o) => (
                    <tr key={o.id}>
                      <td className="py-2 pr-3 font-mono text-[11px] text-slate-300">{o.id}</td>
                      <td className="py-2 pr-3">{o.provider === 'manual_instapay' ? 'Manual InstaPay' : 'Paymob InstaPay'}</td>
                      <td className="py-2 pr-3 font-semibold text-white">{o.amountEgp} EGP</td>
                      <td className="py-2 pr-3 font-mono text-[11px] text-cyan-300">{o.referenceNumber || '—'}</td>
                      <td className="py-2 pr-3">
                        <span
                          className={`font-semibold uppercase ${
                            o.displayStatus === 'active' || o.status === 'paid'
                              ? 'text-emerald-400'
                              : o.displayStatus === 'sync_pending' || o.status === 'pending'
                              ? 'text-amber-300'
                              : o.displayStatus === 'sync_failed'
                              ? 'text-rose-400'
                              : 'text-rose-400'
                          }`}
                        >
                          {o.displayStatusLabel || o.status}
                        </span>
                      </td>
                      <td className="py-2 pr-3 text-[#9e9689]">{o.approvedAtMs ? formatDateTime(o.approvedAtMs) : formatDateTime(o.createdAtMs)}</td>
                      <td className="py-2 text-[#9e9689]">{o.premiumExpiresAtMs ? formatDateTime(o.premiumExpiresAtMs) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
};

export const PaymentResultPage: React.FC<{
  status: 'success' | 'failure';
  onNavigate: (path: string) => void;
}> = ({ status, onNavigate }) => {
  const ok = status === 'success';
  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-5 text-[#e7decb]">
      <div
        className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border ${
          ok
            ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300'
            : 'border-rose-500/40 bg-rose-950/50 text-rose-300'
        }`}
      >
        {ok ? <CheckCircle2 className="h-9 w-9" /> : <XCircle className="h-9 w-9" />}
      </div>
      <h1 className="text-2xl font-extrabold text-white">
        {ok ? 'Payment Received!' : 'Payment Was Not Completed'}
      </h1>
      <p className="text-sm text-[#b7afa0]">
        {ok
          ? 'Your Paymob transaction is being confirmed by our secure webhook. Your 30-day Premium access updates automatically once verified.'
          : 'No charge was applied to your account. You can retry checkout or submit a Manual InstaPay reference from the Premium Store.'}
      </p>
      <div className="flex flex-wrap justify-center gap-3 pt-2">
        <button
          type="button"
          onClick={() => onNavigate('/store')}
          className="rounded-xl bg-[#d4a648] px-5 py-2.5 text-sm font-bold text-[#0b0e14]"
        >
          Back to Premium Store
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/account')}
          className="rounded-xl border border-slate-700 bg-[#10151f] px-5 py-2.5 text-sm font-semibold text-white"
        >
          View Account
        </button>
      </div>
    </div>
  );
};

export const AdminOrdersPage: React.FC<{
  account: PublicAccount | null;
  onNavigate: (path: string) => void;
}> = ({ account, onNavigate }) => {
  const [orders, setOrders] = useState<
    (PaymentOrder & {
      canonicalAccountId?: string;
      firebaseUid?: string | null;
      accountUsername?: string;
      accountRole?: string;
      premiumStatus?: PremiumStatusSnapshot;
      displayStatus?: PremiumLifecycleStatus;
      displayStatusLabel?: string;
    })[]
  >([]);
  const [filter, setFilter] = useState<string>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    if (account?.role !== 'admin') return;
    setError(null);
    try {
      const res = await portalApi.getAdminOrders(filter === 'all' ? undefined : filter);
      setOrders(res.orders || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load orders.');
    }
  }, [account?.role, filter]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const handleDecide = async (orderId: string, decision: 'approve' | 'reject') => {
    setBusyId(orderId);
    setError(null);
    setFeedback(null);
    try {
      const targetOrder = orders.find((x) => x.id === orderId);
      const res = await portalApi.decideAdminOrder(orderId, decision);
      if (decision === 'approve') {
        const targetUid = res.firebaseUid || targetOrder?.firebaseUid || null;
        let liveMsg = '';
        if (targetUid && res.premiumStatus?.expiresAtMs) {
          const fsRes = await approveOrderAtomicallyInFirestore({
            order: res.order,
            targetFirebaseUid: targetUid,
            canonicalAccountId: res.canonicalAccountId || targetOrder?.canonicalAccountId || res.order.accountId,
            expiresAtMs: res.premiumStatus.expiresAtMs,
            transactionId: res.transaction?.id || res.order.grantedTransactionId,
          });
          liveMsg = fsRes.ok
            ? ' Live Firestore entitlement updated (game unlocks immediately).'
            : ` Firestore live sync pending: ${fsRes.error || 'sign in with verified admin Google account.'}`;
        } else {
          liveMsg = ' Server/WS sync only (player account has no linked Google UID yet).';
        }
        const syncMsg = res.sync
          ? res.sync.ok
            ? res.sync.onlineClientsNotified > 0
              ? `WS notified ${res.sync.onlineClientsNotified} online client(s).`
              : 'Queued for player’s next login.'
            : `WS sync failed (${res.sync.error || 'retry queued'}).`
          : '';
        const expText = res.premiumStatus?.expiresAtMs
          ? ` Expires ${formatDateTime(res.premiumStatus.expiresAtMs)}.`
          : '';
        setFeedback(`Accepted ${orderId} and activated +30 days Premium.${expText}${liveMsg} ${syncMsg}`);
      } else {
        await rejectOrderInFirestore(orderId);
        setFeedback(`Rejected order ${orderId}.`);
      }
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Decision failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRetrySync = async (orderId: string) => {
    setBusyId(orderId);
    setError(null);
    setFeedback(null);
    try {
      const res = await portalApi.retryAdminOrderSync(orderId);
      setFeedback(
        res.ok
          ? `Synchronization recovered for ${orderId}${
              res.sync?.onlineClientsNotified ? ` (${res.sync.onlineClientsNotified} online notified)` : ' (queued for next login)'
            }.`
          : `Synchronization retry failed for ${orderId}: ${res.sync?.error || 'unknown error'}`
      );
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Retry sync failed.');
    } finally {
      setBusyId(null);
    }
  };

  if (account?.role !== 'admin') {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4 text-[#e7decb]">
        <h1 className="text-xl font-bold text-rose-300">Admin Access Required</h1>
        <p className="text-sm text-[#b7afa0]">Sign in with the configured administrator account to review InstaPay orders.</p>
        <button
          type="button"
          onClick={() => onNavigate('/admin')}
          className="rounded-xl bg-[#d4a648] px-5 py-2.5 text-sm font-bold text-[#0b0e14]"
        >
          Go to Admin Console
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-6 text-[#e7decb]">
      <PageBannerHeader
        kicker="Admin Verification"
        title="Admin Payment Orders"
        subtitle="Verify Manual InstaPay transfers, monitor Premium activation, and track game synchronization status."
      />
      {error && <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">{error}</div>}
      {feedback && <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-200">{feedback}</div>}

      <div className="flex flex-wrap gap-2">
        {[
          { key: 'all', label: 'All' },
          { key: 'pending', label: 'Pending' },
          { key: 'paid', label: 'Approved / Paid' },
          { key: 'sync_pending', label: 'Sync Pending' },
          { key: 'sync_failed', label: 'Sync Failed' },
          { key: 'rejected', label: 'Rejected' },
          { key: 'failed', label: 'Failed' },
        ].map((st) => (
          <button
            key={st.key}
            type="button"
            onClick={() => setFilter(st.key)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold uppercase ${
              filter === st.key
                ? 'border-[#c5a059] bg-[#c5a059]/15 text-[#f6d365]'
                : 'border-slate-700 bg-[#0e131b] text-[#b7afa0]'
            }`}
          >
            {st.label}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-800 bg-[#10151f] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-800 text-[#9e9689]">
            <tr>
              <th className="p-3">Order / Account</th>
              <th className="p-3">Plan & Payment</th>
              <th className="p-3">Reference / Proof</th>
              <th className="p-3">Status & Sync</th>
              <th className="p-3">Approval / Expiry</th>
              <th className="p-3">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {orders.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-[#9e9689]">
                  No orders matching this filter.
                </td>
              </tr>
            ) : (
              orders.map((o) => {
                const prem = o.premiumStatus;
                const badgeClass =
                  o.displayStatus === 'active'
                    ? 'text-emerald-300'
                    : o.displayStatus === 'sync_pending' || o.displayStatus === 'pending'
                    ? 'text-amber-300'
                    : o.displayStatus === 'sync_failed' || o.displayStatus === 'rejected'
                    ? 'text-rose-400'
                    : 'text-slate-300';
                return (
                  <tr key={o.id}>
                    <td className="p-3">
                      <div className="font-mono text-[11px] text-white">{o.id}</div>
                      <div className="font-semibold text-[#f6d365]">{o.accountUsername || o.characterName || 'Player'}</div>
                      <div className="text-[#b7afa0]">{o.accountEmail}</div>
                      <div className="font-mono text-[10px] text-slate-500">{o.canonicalAccountId || o.accountId}</div>
                      <div className={`text-[10px] ${o.firebaseUid ? 'text-emerald-400' : 'text-amber-300'}`}>
                        {o.firebaseUid ? 'Live Sync Ready' : 'WS Only (No Google UID)'}
                      </div>
                    </td>
                    <td className="p-3 space-y-0.5">
                      <div className="font-semibold text-white">{o.amountEgp} EGP · +{o.daysGranted}d</div>
                      <div className="text-[#b7afa0]">{o.provider === 'manual_instapay' ? 'Manual InstaPay' : 'Paymob InstaPay'}</div>
                      <div className="text-[10px] text-slate-400">{o.productName}</div>
                    </td>
                    <td className="p-3 space-y-1">
                      <div className="font-mono text-cyan-300">{o.referenceNumber || '—'}</div>
                      {o.proofUrl && (
                        <a
                          href={o.proofUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-amber-300 underline"
                        >
                          Proof link
                        </a>
                      )}
                      {o.proofNote && <div className="text-[11px] text-[#9e9689]">{o.proofNote}</div>}
                    </td>
                    <td className="p-3 space-y-1">
                      <div className={`uppercase font-bold ${badgeClass}`}>
                        {o.displayStatusLabel || o.status}
                      </div>
                      {o.status === 'paid' && (
                        <div className="text-[10px] text-slate-400">
                          Sync: <span className={o.syncStatus === 'failed' ? 'text-rose-400' : o.syncStatus === 'pending' ? 'text-amber-300' : 'text-emerald-400'}>
                            {o.syncStatus || 'synced'}
                          </span>
                          {o.lastSyncError ? ` — ${o.lastSyncError}` : ''}
                        </div>
                      )}
                    </td>
                    <td className="p-3 space-y-0.5 text-[11px]">
                      <div className="text-slate-300">
                        {o.approvedAtMs ? `Approved ${formatDateTime(o.approvedAtMs)}` : `Created ${formatDateTime(o.createdAtMs)}`}
                      </div>
                      {prem?.expiresAtMs ? (
                        <div className={prem.active ? 'text-emerald-300' : 'text-amber-300'}>
                          Exp {formatDateTime(prem.expiresAtMs)} ({prem.active ? `${prem.daysRemaining}d left` : 'expired'})
                        </div>
                      ) : null}
                      {o.decidedBy && <div className="text-[10px] text-[#9e9689]">By {o.decidedBy}</div>}
                    </td>
                    <td className="p-3">
                      {o.status === 'pending' ? (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            data-testid="admin-accept-order-btn"
                            disabled={busyId === o.id}
                            onClick={() => handleDecide(o.id, 'approve')}
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                          >
                            Accept (+30d)
                          </button>
                          <button
                            type="button"
                            disabled={busyId === o.id}
                            onClick={() => handleDecide(o.id, 'reject')}
                            className="rounded-lg border border-rose-500/40 px-3 py-1.5 text-[11px] font-bold text-rose-300 hover:bg-rose-950/50 disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </div>
                      ) : o.status === 'paid' ? (
                        <button
                          type="button"
                          disabled={busyId === o.id}
                          onClick={() => handleRetrySync(o.id)}
                          className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-50"
                        >
                          Retry Sync
                        </button>
                      ) : (
                        <span className="text-[#9e9689]">{o.decidedBy || '—'}</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const MarketAndHubPage: React.FC<{
  account: PublicAccount | null;
  characters: AccountCharacterSummary[];
  onNavigate: (path: string) => void;
}> = ({ account, characters, onNavigate }) => {
  const [tab, setTab] = useState<'market' | 'rewards' | 'arena'>('market');
  const [listings, setListings] = useState<MarketListing[]>([]);
  const [leaderboard, setLeaderboard] = useState<ArenaRatingRecord[]>([]);
  const [matches, setMatches] = useState<ArenaMatchRecord[]>([]);
  const [retention, setRetention] = useState<Awaited<ReturnType<typeof portalApi.getRetentionStatus>> | null>(null);
  const [selectedCharId, setSelectedCharId] = useState('');
  const [itemId, setItemId] = useState('');
  const [qty, setQty] = useState(1);
  const [priceGold, setPriceGold] = useState(250);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [inspectedItem, setInspectedItem] = useState<ItemDef | null>(null);

  useEffect(() => {
    if (!selectedCharId && characters.length > 0) setSelectedCharId(characters[0].id);
  }, [characters, selectedCharId]);

  const loadAll = useCallback(async () => {
    try {
      const [mk, ar] = await Promise.all([
        portalApi.getMarketListings(),
        portalApi.getArenaLeaderboard(),
      ]);
      setListings(mk.listings || []);
      setLeaderboard(ar.leaderboard || []);
      setMatches(ar.recentMatches || []);
      if (account) {
        const ret = await portalApi.getRetentionStatus().catch(() => null);
        if (ret) setRetention(ret);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load hub data.');
    }
  }, [account]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleList = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    try {
      await portalApi.createMarketListing({
        itemId: itemId.trim(),
        qty,
        priceGold,
        characterId: selectedCharId || undefined,
      });
      setItemId('');
      setMsg('Listing created! Item escrowed safely from your backpack.');
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not create listing.');
    }
  };

  const handleBuy = async (id: string) => {
    setErr(null);
    setMsg(null);
    try {
      const res = await portalApi.buyMarketListing(id, selectedCharId || undefined);
      setMsg(`Purchase complete! Remaining gold: ${res.remainingGold.toLocaleString()} (market fee sink: ${res.feeSinkGold}g).`);
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Purchase failed.');
    }
  };

  const handleCancel = async (id: string) => {
    setErr(null);
    setMsg(null);
    try {
      await portalApi.cancelMarketListing(id);
      setMsg('Listing cancelled and item returned to your backpack.');
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Cancel failed.');
    }
  };

  const handleClaimDaily = async () => {
    setErr(null);
    setMsg(null);
    try {
      const res = await portalApi.claimLoginReward(selectedCharId || undefined);
      setMsg(`Claimed Day ${res.streak} reward: +${res.reward.gold} gold!`);
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not claim reward.');
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-6 text-[#e7decb]">
      <PageBannerHeader
        kicker="Economy & Competition"
        title="Market, Rewards & Arena"
        subtitle="Server-authoritative player Market Board (5% gold sink), 7-day login streak, boss timers, and ranked PvP ELO."
      />
      {err && <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">{err}</div>}
      {msg && <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-200">{msg}</div>}

      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'market', label: 'Market Board', icon: ShoppingBag },
          { id: 'rewards', label: 'Login Rewards & Bosses', icon: Gift },
          { id: 'arena', label: 'Ranked PvP Arena', icon: Swords },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as 'market' | 'rewards' | 'arena')}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold ${
                tab === t.id
                  ? 'border-[#c5a059] bg-[#c5a059]/15 text-[#f6d365]'
                  : 'border-slate-700 bg-[#0e131b] text-[#b7afa0]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'market' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-[#10151f] p-5 space-y-3">
            <h3 className="text-base font-bold text-white">Active Listings</h3>
            {listings.length === 0 ? (
              <p className="text-xs text-[#9e9689]">No active listings yet. List an item from your backpack!</p>
            ) : (
              <div className="space-y-2">
                {listings.map((l) => (
                  <div
                    key={l.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 hover:border-[#c5a059]/45 bg-[#0b1018] p-3 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const def = ITEMS[l.itemId];
                        if (def) setInspectedItem(def);
                      }}
                      className="flex items-center gap-3 text-left min-w-0"
                    >
                      <div className="rounded-lg border border-slate-700/75 bg-[#080b11] p-1 shrink-0">
                        <ItemPreviewImage itemId={l.itemId} size={52} showIdleEffect />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display font-bold text-sm text-white truncate">
                          {l.qty}× {l.itemName}
                        </div>
                        <div className="text-[11px] text-[#9e9689]">
                          Seller: {l.sellerName} · Fee sink: {l.feeGold}g
                        </div>
                      </div>
                    </button>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#f6d365] text-sm">{l.priceGold.toLocaleString()} g</span>
                      {account && l.sellerAccountId === account.id ? (
                        <button
                          type="button"
                          onClick={() => handleCancel(l.id)}
                          className="rounded-lg border border-slate-600 px-3 py-1.5 text-xs font-semibold text-slate-200"
                        >
                          Cancel
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!account}
                          onClick={() => handleBuy(l.id)}
                          className="rounded-lg bg-[#d4a648] px-3 py-1.5 text-xs font-bold text-[#0b0e14] disabled:opacity-50"
                        >
                          Buy
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={handleList} className="rounded-2xl border border-slate-800 bg-[#10151f] p-5 space-y-3 h-fit">
            <h3 className="text-base font-bold text-[#f6d365]">Create Listing (5% fee)</h3>
            <input
              type="text"
              required
              value={itemId}
              onChange={(e) => setItemId(e.target.value)}
              placeholder="Item ID (e.g. health_potion)"
              className="w-full rounded-lg border border-slate-700 bg-[#090d14] px-3 py-2 text-xs text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={1}
                max={100}
                value={qty}
                onChange={(e) => setQty(Number(e.target.value))}
                placeholder="Qty"
                className="rounded-lg border border-slate-700 bg-[#090d14] px-3 py-2 text-xs text-white"
              />
              <input
                type="number"
                min={10}
                value={priceGold}
                onChange={(e) => setPriceGold(Number(e.target.value))}
                placeholder="Gold price"
                className="rounded-lg border border-slate-700 bg-[#090d14] px-3 py-2 text-xs text-white"
              />
            </div>
            <button
              type="submit"
              disabled={!account}
              className="w-full rounded-xl bg-[#d4a648] py-2.5 text-xs font-bold text-[#0b0e14] disabled:opacity-50"
            >
              {account ? 'List Item from Backpack' : 'Sign in to Sell'}
            </button>
          </form>
        </div>
      )}

      {tab === 'rewards' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-[#c5a059]/30 bg-[#10151f] p-6 space-y-4">
            <div className="flex items-center gap-2 text-[#f6d365] font-bold">
              <Gift className="h-5 w-5" />
              <span>7-Day Login Streak Reward</span>
            </div>
            {!account ? (
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="rounded-xl bg-[#d4a648] px-4 py-2 text-xs font-bold text-[#0b0e14]"
              >
                Sign in to Claim Daily Rewards
              </button>
            ) : retention ? (
              <div className="space-y-3">
                <div className="text-sm text-white">
                  Current Day: <strong>Day {retention.loginReward.streak}</strong> —{' '}
                  {retention.loginReward.reward.label}
                </div>
                <button
                  type="button"
                  disabled={!retention.loginReward.canClaim}
                  onClick={handleClaimDaily}
                  className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white disabled:opacity-50"
                >
                  {retention.loginReward.canClaim ? 'Claim Today’s Reward' : 'Already Claimed Today'}
                </button>
              </div>
            ) : (
              <p className="text-xs text-[#9e9689]">Loading streak…</p>
            )}
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#10151f] p-6 space-y-3">
            <div className="flex items-center gap-2 text-cyan-300 font-bold">
              <Clock className="h-5 w-5" />
              <span>World & Ice Boss Timers</span>
            </div>
            {(retention?.bossTimers || []).map((b) => (
              <div key={b.bossId} className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0b1018] px-3 py-2 text-xs">
                <div>
                  <div className="font-bold text-white">
                    {b.name} <span className="text-[#9e9689]">(Lv {b.level})</span>
                  </div>
                  <div className="text-[11px] text-[#9e9689]">{b.zoneLabel}</div>
                </div>
                <span className={b.status === 'alive' ? 'font-bold text-emerald-400' : 'font-bold text-amber-300'}>
                  {b.status === 'alive' ? 'Ready' : `${Math.ceil(b.remainingSeconds / 60)}m`}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'arena' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-800 bg-[#10151f] p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[#f6d365] font-bold">
                <Trophy className="h-5 w-5" />
                <span>Ranked PvP ELO Standings</span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/pvp')}
                className="text-xs font-semibold text-[#c5a059] hover:text-[#f6d365] hover:underline whitespace-nowrap"
              >
                PvP Rules &amp; Calculator
              </button>
            </div>
            {leaderboard.length === 0 ? (
              <p className="text-xs text-[#9e9689]">No ranked matches recorded yet this season.</p>
            ) : (
              <div className="space-y-2">
                {leaderboard.map((r, i) => (
                  <div key={r.accountId} className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0b1018] px-3 py-2 text-xs">
                    <div>
                      <span className="font-bold text-[#f6d365] mr-2">#{i + 1}</span>
                      <span className="font-bold text-white">{r.characterName}</span>
                      <span className="ml-2 text-[#9e9689]">Lv {r.level} {r.vocation}</span>
                    </div>
                    <div className="text-right">
                      <span className="font-extrabold text-cyan-300">{r.elo} ELO</span>
                      <span className="ml-2 text-[#9e9689]">{r.wins}W-{r.losses}L</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="rounded-2xl border border-slate-800 bg-[#10151f] p-5 space-y-3">
            <h3 className="font-bold text-white text-sm">Recent Ranked Matches (Anti-Farm Guarded)</h3>
            {matches.length === 0 ? (
              <p className="text-xs text-[#9e9689]">Kill feed will appear after ranked arena scrims conclude.</p>
            ) : (
              matches.map((m) => (
                <div key={m.id} className="rounded-lg border border-slate-800 bg-[#0b1018] px-3 py-2 text-xs">
                  <strong className="text-emerald-300">{m.winnerName}</strong> defeated{' '}
                  <strong className="text-rose-300">{m.loserName}</strong> (+{m.winnerEloDelta} ELO)
                </div>
              ))
            )}
          </div>
        </div>
      )}

      <ItemInspectModal
        item={inspectedItem}
        onClose={() => setInspectedItem(null)}
        onNavigate={onNavigate}
      />
    </div>
  );
};
