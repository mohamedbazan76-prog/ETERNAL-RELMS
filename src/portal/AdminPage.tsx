import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Bell,
  CheckCircle2,
  Newspaper,
  Settings,
  ShieldAlert,
  Trash2,
  Users,
} from 'lucide-react';
import { VOCATIONS } from '../shared/gameData';
import type {
  AuditLogEntry,
  NewsArticle,
  PortalGuild,
  PublicAccount,
  SupportTicket,
  WorldServerConfig,
} from '../shared/portalTypes';
import { portalApi, setPortalAuthToken } from '../services/portalApi';
import { writeAdminPremiumEntitlementInFirestore } from '../services/firebasePremium';
import { formatDateTime, formatShortDate, PageBannerHeader } from './portalHelpers';

interface AdminPageProps {
  account: PublicAccount | null;
  onNavigate: (path: string) => void;
  onAccountUpdated: (acc: PublicAccount) => void;
  onRefreshSummary: () => Promise<void>;
}

type AdminTab = 'overview' | 'players' | 'news' | 'tickets' | 'config' | 'logs';

export const AdminPage: React.FC<AdminPageProps> = ({
  account,
  onNavigate,
  onAccountUpdated,
  onRefreshSummary,
}) => {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [statusLoading, setStatusLoading] = useState(true);
  const [adminStatus, setAdminStatus] = useState<{
    adminConfigured: boolean;
    passcodeConfigured: boolean;
    currentUserIsAdmin: boolean;
  } | null>(null);
  const [claimPasscode, setClaimPasscode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Admin datasets
  const [overview, setOverview] = useState<Awaited<ReturnType<typeof portalApi.getAdminOverview>> | null>(null);
  const [playersData, setPlayersData] = useState<Awaited<ReturnType<typeof portalApi.getAdminPlayers>> | null>(null);
  const [newsList, setNewsList] = useState<NewsArticle[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [configDraft, setConfigDraft] = useState<WorldServerConfig | null>(null);

  // News Composer
  const [newsTitle, setNewsTitle] = useState('');
  const [newsCategory, setNewsCategory] = useState<NewsArticle['category']>('Update');
  const [newsSummary, setNewsSummary] = useState('');
  const [newsContent, setNewsContent] = useState('');
  const [newsPinned, setNewsPinned] = useState(false);

  // Ticket reply drafts
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const loadAdminStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const st = await portalApi.getAdminStatus();
      setAdminStatus(st);
    } catch {
      setAdminStatus(null);
    } finally {
      setStatusLoading(false);
    }
  }, []);

  const loadAdminData = useCallback(async () => {
    if (account?.role !== 'admin') return;
    setError(null);
    try {
      const [ov, pl, nw, tk, lg] = await Promise.all([
        portalApi.getAdminOverview(),
        portalApi.getAdminPlayers(),
        portalApi.getNews(),
        portalApi.adminListTickets(),
        portalApi.getAdminAuditLogs(120),
      ]);
      setOverview(ov);
      setConfigDraft(ov.worldConfig);
      setPlayersData(pl);
      setNewsList(nw.articles || []);
      setTickets(tk.tickets || []);
      setAuditLogs(lg.logs || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load administrator console.');
    }
  }, [account?.role]);

  useEffect(() => {
    void loadAdminStatus();
  }, [loadAdminStatus, account?.id, account?.role]);

  useEffect(() => {
    if (account?.role === 'admin') {
      void loadAdminData();
    }
  }, [account?.role, loadAdminData]);

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await portalApi.claimAdmin(claimPasscode);
      if (res.token) setPortalAuthToken(res.token);
      onAccountUpdated(res.account);
      setFeedback('Administrator privileges granted for this account.');
      await loadAdminStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to claim administrator access.');
    } finally {
      setBusy(false);
    }
  };

  if (!account) {
    return (
      <div>
        <PageBannerHeader
          kicker="Administration"
          title="Realm Control Panel"
          subtitle="Sign in with an administrator account to manage accounts, characters, news dispatches, and world rates."
        />
        <div className="mx-auto max-w-xl px-4 py-12 text-center space-y-4">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#c5a059]" />
          <p className="text-sm text-[#cbbda4]">
            Please sign in first to authenticate your administrator session.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="rounded-lg bg-gradient-to-b from-[#e4be6d] to-[#b4893d] px-6 py-2.5 font-display text-xs font-bold text-[#0b0e14]"
          >
            Go to Login
          </button>
        </div>
      </div>
    );
  }

  if (account.role !== 'admin') {
    const canFirstRunClaim = adminStatus && (!adminStatus.adminConfigured || adminStatus.passcodeConfigured);
    return (
      <div>
        <PageBannerHeader
          kicker="Administration"
          title="Realm Control Panel"
          subtitle="Restricted to verified Eternal Realms Administrators."
        />
        <div className="mx-auto max-w-lg px-4 py-10">
          {statusLoading ? (
            <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-6 text-center text-sm text-slate-400">
              Checking authorization status...
            </div>
          ) : canFirstRunClaim ? (
            <form
              onSubmit={handleClaimAdmin}
              className="rounded-xl border border-[#c5a059]/40 bg-[#0e131d] p-6 space-y-4"
            >
              <div className="flex items-center gap-2 font-display text-lg font-bold text-[#fff7e6]">
                <ShieldAlert className="h-5 w-5 text-[#f6d365]" />
                <span>
                  {adminStatus.passcodeConfigured
                    ? 'Enter Administrator Passcode'
                    : 'First-Run Administrator Setup'}
                </span>
              </div>
              <p className="text-xs text-[#b9b2a4] leading-relaxed">
                {adminStatus.passcodeConfigured
                  ? 'An administrator passcode is configured on the server. Enter it below to elevate your signed-in account.'
                  : 'No administrator account has been claimed on this server yet. Claim administrator access now to lock setup to this account.'}
              </p>
              {error && (
                <div className="rounded-lg border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs text-red-200">
                  {error}
                </div>
              )}
              {adminStatus.passcodeConfigured && (
                <div>
                  <label className="block text-xs text-[#cbbda4] mb-1">Server Passcode</label>
                  <input
                    type="password"
                    required
                    value={claimPasscode}
                    onChange={(e) => setClaimPasscode(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-sm text-white outline-none focus:border-[#c5a059]"
                  />
                </div>
              )}
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-gradient-to-b from-[#e4be6d] to-[#b4893d] px-4 py-2.5 font-display text-xs font-bold text-[#0b0e14]"
              >
                {busy ? 'Authorizing...' : 'Claim Administrator Access'}
              </button>
            </form>
          ) : (
            <div className="rounded-xl border border-red-500/35 bg-[#0e131d] p-6 text-center space-y-3">
              <ShieldAlert className="mx-auto h-8 w-8 text-red-400" />
              <h2 className="font-display text-lg font-bold text-white">Administrator Access Required</h2>
              <p className="text-xs text-slate-400">
                Account <strong>{account.username}</strong> does not have administrator privileges. Sign in with the realm owner account or ask an existing admin to promote you.
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== ADMIN CONSOLE ACTIONS ====================
  const handleCreateNews = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      await portalApi.adminCreateNews({
        title: newsTitle,
        category: newsCategory,
        summary: newsSummary,
        content: newsContent,
        pinned: newsPinned,
      });
      setNewsTitle('');
      setNewsSummary('');
      setNewsContent('');
      setNewsPinned(false);
      setFeedback('News article published.');
      await Promise.all([loadAdminData(), onRefreshSummary()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish news.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteNews = async (id: string) => {
    setBusy(true);
    try {
      await portalApi.adminDeleteNews(id);
      setNewsList((prev) => prev.filter((a) => a.id !== id));
      await onRefreshSummary();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete news.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleAccountBan = async (accId: string, currentlyBanned: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await portalApi.adminBanAccount(
        accId,
        currentlyBanned ? { unban: true } : { durationHours: 72, reason: 'Suspended by administrator' }
      );
      await loadAdminData();
      setFeedback(currentlyBanned ? 'Account unbanned.' : 'Account suspended for 72h.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ban action failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleRole = async (accId: string, currentRole: 'player' | 'admin') => {
    setBusy(true);
    setError(null);
    try {
      await portalApi.adminSetRole(accId, currentRole === 'admin' ? 'player' : 'admin');
      await loadAdminData();
      setFeedback('Account role updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Role update failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdatePremium = async (accId: string, action: 'grant' | 'revoke') => {
    setBusy(true);
    setError(null);
    try {
      const targetAcc = playersData?.accounts.find((a) => a.id === accId);
      const res = await portalApi.adminUpdatePremium({ accountId: accId, action, days: 30 });
      let fsNote = '';
      if (targetAcc?.firebaseUid) {
        const fsRes = await writeAdminPremiumEntitlementInFirestore({
          targetFirebaseUid: targetAcc.firebaseUid,
          canonicalAccountId: accId,
          action,
          expiresAtMs: res.premium.expiresAtMs,
          days: 30,
        });
        fsNote = fsRes.ok
          ? ' · Live Firestore updated'
          : ` · Firestore pending (${fsRes.error || 'sign in as verified admin'})`;
      }
      await loadAdminData();
      const syncNote = res.sync
        ? res.sync.ok
          ? res.sync.onlineClientsNotified > 0
            ? ` · Synced live to ${res.sync.onlineClientsNotified} online client(s)`
            : ' · Synced (queued for next login)'
          : ` · Sync failed (${res.sync.error || 'will retry'})`
        : '';
      setFeedback(
        action === 'revoke'
          ? `Revoked Premium access for account ${accId}${syncNote}${fsNote}.`
          : `Granted 30 days Premium (active until ${formatShortDate(res.premium.expiresAtMs)})${syncNote}${fsNote}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Premium update failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRetryAccountPremiumSync = async (accId: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await portalApi.retryAdminPremiumSync(accId);
      await loadAdminData();
      const first = res.results[0];
      setFeedback(
        first?.ok
          ? `Retried Premium sync for ${accId}: synced${
              first.onlineClientsNotified > 0 ? ` (${first.onlineClientsNotified} online notified)` : ' (queued for login)'
            }.`
          : `Sync retry failed for ${accId}: ${first?.error || 'unknown error'}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sync retry failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCharacterAction = async (
    charId: string,
    payload: { teleportTemple?: boolean; banHours?: number }
  ) => {
    setBusy(true);
    setError(null);
    try {
      await portalApi.adminUpdateCharacter(charId, payload);
      await loadAdminData();
      setFeedback('Character updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Character action failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCharacter = async (charId: string, name: string) => {
    setBusy(true);
    setError(null);
    try {
      await portalApi.adminDeleteCharacter(charId);
      await Promise.all([loadAdminData(), onRefreshSummary()]);
      setFeedback(`Deleted character "${name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete character.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisbandGuild = async (g: PortalGuild) => {
    setBusy(true);
    setError(null);
    try {
      await portalApi.adminDeleteGuild(g.id);
      await Promise.all([loadAdminData(), onRefreshSummary()]);
      setFeedback(`Disbanded guild "${g.name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to disband guild.');
    } finally {
      setBusy(false);
    }
  };

  const handleReplyTicket = async (ticketId: string, status: SupportTicket['status']) => {
    setBusy(true);
    setError(null);
    try {
      await portalApi.adminReplyTicket(ticketId, {
        status,
        adminReply: replyDrafts[ticketId] ?? undefined,
      });
      await loadAdminData();
      setFeedback('Ticket updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update ticket.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configDraft) return;
    setBusy(true);
    setError(null);
    try {
      const res = await portalApi.adminUpdateConfig(configDraft);
      setConfigDraft(res.worldConfig);
      await onRefreshSummary();
      setFeedback('World server configuration saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save world config.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageBannerHeader
        kicker="Realm Administration"
        title="Game Master Console"
        subtitle={`Signed in as ${account.username} (${account.email}) · Live authoritative controls.`}
      />

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        {error && (
          <div className="rounded-xl border border-red-500/40 bg-red-950/30 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}
        {feedback && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        {/* Admin Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
          {(
            [
              {
                id: 'overview',
                label:
                  (overview?.playerNotifications?.totalAlertsToday ?? 0) > 0
                    ? `Overview (${overview!.playerNotifications!.totalAlertsToday} Alerts)`
                    : 'Overview',
                icon: ShieldAlert,
              },
              { id: 'players', label: 'Accounts, Characters & Guilds', icon: Users },
              { id: 'news', label: 'News CMS', icon: Newspaper },
              { id: 'tickets', label: `Support Tickets (${overview?.openTickets ?? 0})`, icon: CheckCircle2 },
              { id: 'config', label: 'World Config', icon: Settings },
              { id: 'logs', label: `Audit Logs (${auditLogs.length})`, icon: ShieldAlert },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'bg-[#c5a059] text-[#0b0e14]'
                  : 'border border-slate-700 bg-[#0e131d] text-slate-300 hover:text-white'
              }`}
            >
              <t.icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => onNavigate('/admin/orders')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-950/35 px-3.5 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-900/40 whitespace-nowrap"
          >
            <span>Payment Orders</span>
          </button>
        </div>

        {/* TAB: OVERVIEW */}
        {tab === 'overview' && overview && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-4">
                <div className="text-xs text-slate-400">Players Online</div>
                <div className="mt-1 font-mono-num text-2xl font-bold text-emerald-300">
                  {overview.playersOnline}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-4">
                <div className="text-xs text-slate-400">Accounts / Heroes</div>
                <div className="mt-1 font-mono-num text-2xl font-bold text-[#f6d365]">
                  {overview.totalAccounts} / {overview.totalCharacters}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-4">
                <div className="text-xs text-slate-400">Active Monsters</div>
                <div className="mt-1 font-mono-num text-2xl font-bold text-[#f0ece2]">
                  {overview.activeMonsters} / {overview.totalMonsters}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-4">
                <div className="text-xs text-slate-400">Server Uptime</div>
                <div className="mt-1 font-mono-num text-2xl font-bold text-sky-300">
                  {Math.floor(overview.uptimeSec / 60)}m {overview.uptimeSec % 60}s
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bell className="h-4 w-4 text-[#f6d365]" />
                  <h2 className="font-display text-lg font-bold text-[#fff7e6]">
                    Player Activity &amp; Alerts
                  </h2>
                </div>
                <div className="flex flex-wrap gap-3 text-xs font-mono-num">
                  <span className="text-emerald-300">
                    New Accounts Today: {overview.playerNotifications?.newAccountsToday ?? 0}
                  </span>
                  <span className="text-amber-300">
                    New Guests Today: {overview.playerNotifications?.guestCreatesToday ?? 0}
                  </span>
                  <span className="text-sky-300">
                    Non-Admin Logins: {overview.playerNotifications?.nonAdminLoginsToday ?? 0}
                  </span>
                </div>
              </div>
              {(overview.playerNotifications?.recentAlerts ?? []).length === 0 ? (
                <p className="text-xs text-slate-400">
                  No new player account or non-admin login alerts recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-800/80 text-xs">
                  {(overview.playerNotifications?.recentAlerts ?? []).map((al) => (
                    <div key={al.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-slate-300">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                            al.event === 'new_account_alert'
                              ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-500/30'
                              : al.event === 'new_guest_alert'
                              ? 'bg-amber-950/70 text-amber-300 border border-amber-500/30'
                              : al.isNewAccount
                              ? 'bg-indigo-950/70 text-indigo-300 border border-indigo-500/30'
                              : 'bg-sky-950/70 text-sky-300 border border-sky-500/30'
                          }`}
                        >
                          {al.event === 'new_account_alert'
                            ? 'New Account'
                            : al.event === 'new_guest_alert'
                            ? 'New Guest'
                            : al.event === 'new_character_alert' || al.event === 'new_character_join_alert'
                            ? 'New Hero'
                            : 'Login'}
                        </span>
                        <span className="font-mono-num text-slate-200">{al.maskedAccount || al.actor}</span>
                        {al.loginMethod && (
                          <span className="text-[10px] uppercase tracking-wide text-slate-400">
                            [{al.loginMethod}]
                          </span>
                        )}
                        <span className="text-slate-300 truncate">{al.detail}</span>
                      </div>
                      <span className="font-mono-num text-slate-400 whitespace-nowrap">
                        {formatDateTime(al.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-5 space-y-3">
              <h2 className="font-display text-lg font-bold text-[#fff7e6]">Recent Completed Player Trades</h2>
              {overview.recentTrades.length === 0 ? (
                <p className="text-xs text-slate-400">No player-to-player trades recorded yet.</p>
              ) : (
                <div className="divide-y divide-slate-800/80 text-xs">
                  {overview.recentTrades.map((tr, idx) => (
                    <div key={idx} className="py-2 flex items-center justify-between gap-2 text-slate-300">
                      <span>
                        <strong>{String(tr.fromName || 'Player')}</strong> ↔{' '}
                        <strong>{String(tr.toName || 'Player')}</strong>
                      </span>
                      <span className="font-mono-num text-slate-400">
                        {formatDateTime(Number(tr.timestamp || 0))}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB: PLAYERS, ACCOUNTS & GUILDS */}
        {tab === 'players' && playersData && (
          <div className="space-y-8">
            {/* Accounts */}
            <section className="rounded-xl border border-slate-800 bg-[#0e131d] overflow-hidden">
              <div className="border-b border-slate-800 px-5 py-3.5">
                <h2 className="font-display text-base font-bold text-[#fff7e6]">
                  Registered Accounts ({playersData.accounts.length})
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 bg-[#0b1019] uppercase text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5">Username</th>
                      <th className="px-4 py-2.5">Email</th>
                      <th className="px-4 py-2.5">Role</th>
                      <th className="px-4 py-2.5 text-right">Chars</th>
                      <th className="px-4 py-2.5">Premium</th>
                      <th className="px-4 py-2.5">Sync</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {playersData.accounts.map((a) => {
                      const banned = Boolean(a.bannedUntil && a.bannedUntil > Date.now());
                      const prem = a.premium;
                      return (
                        <tr key={a.id} className="hover:bg-[#121927]">
                          <td className="px-4 py-2.5 font-medium text-white">
                            <div>{a.username}</div>
                            <div className="font-mono text-[10px] font-normal text-slate-500">{a.id}</div>
                          </td>
                          <td className="px-4 py-2.5 text-slate-300">{a.email}</td>
                          <td className="px-4 py-2.5 capitalize text-[#f6d365]">{a.role}</td>
                          <td className="px-4 py-2.5 text-right font-mono-num">{a.characterCount}</td>
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            {prem?.active ? (
                              <span className="text-emerald-300 font-semibold">
                                Active · {prem.daysRemaining}d
                                <span className="block text-[10px] font-normal text-slate-400">
                                  Exp {formatShortDate(prem.expiresAtMs)}
                                </span>
                              </span>
                            ) : prem?.status === 'expired' ? (
                              <span className="text-amber-300">Expired</span>
                            ) : prem?.status === 'revoked' ? (
                              <span className="text-rose-300">Revoked</span>
                            ) : (
                              <span className="text-slate-500">Free</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            {prem?.syncStatus === 'failed' ? (
                              <div>
                                <span className="text-rose-400 font-semibold" title={prem.lastSyncError || ''}>
                                  Failed
                                </span>
                                {prem.lastSyncError ? (
                                  <span className="block max-w-[180px] truncate text-[10px] text-rose-300/90" title={prem.lastSyncError}>
                                    {prem.lastSyncError}
                                  </span>
                                ) : null}
                              </div>
                            ) : prem?.syncStatus === 'pending' ? (
                              <span className="text-amber-300 font-semibold">Pending</span>
                            ) : (
                              <span className="text-emerald-400">Synced</span>
                            )}
                            {prem?.lastSyncedAtMs ? (
                              <span className="block text-[10px] text-slate-400">
                                {new Date(prem.lastSyncedAtMs).toLocaleString()}
                              </span>
                            ) : null}
                          </td>
                          <td className="px-4 py-2.5">
                            {banned ? (
                              <span className="text-red-400">Banned</span>
                            ) : (
                              <span className="text-emerald-300">Active</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right space-x-2 whitespace-nowrap">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleUpdatePremium(a.id, 'grant')}
                              className="text-amber-300 hover:underline"
                            >
                              +30d Prem
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleUpdatePremium(a.id, 'revoke')}
                              className="text-slate-400 hover:underline"
                            >
                              Revoke Prem
                            </button>
                            {(prem?.syncStatus === 'failed' || prem?.syncStatus === 'pending') && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleRetryAccountPremiumSync(a.id)}
                                className="text-cyan-300 hover:underline"
                              >
                                Retry Sync
                              </button>
                            )}
                            {a.id !== account.id && (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleToggleRole(a.id, a.role)}
                                  className="text-sky-300 hover:underline"
                                >
                                  {a.role === 'admin' ? 'Set Player' : 'Make Admin'}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleToggleAccountBan(a.id, banned)}
                                  className="text-red-400 hover:underline"
                                >
                                  {banned ? 'Unban' : 'Ban 72h'}
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Characters */}
            <section className="rounded-xl border border-slate-800 bg-[#0e131d] overflow-hidden">
              <div className="border-b border-slate-800 px-5 py-3.5">
                <h2 className="font-display text-base font-bold text-[#fff7e6]">
                  All Characters ({playersData.characters.length})
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 bg-[#0b1019] uppercase text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5">Name</th>
                      <th className="px-4 py-2.5">Vocation</th>
                      <th className="px-4 py-2.5 text-right">Level</th>
                      <th className="px-4 py-2.5 text-right">Gold</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {playersData.characters.map((c) => {
                      const banned = Boolean(c.bannedUntil && c.bannedUntil > Date.now());
                      return (
                        <tr key={c.id} className="hover:bg-[#121927]">
                          <td className="px-4 py-2.5 font-medium text-white">{c.name}</td>
                          <td className="px-4 py-2.5 text-[#cbbda4]">
                            {VOCATIONS[c.vocation]?.name || c.vocation}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono-num">{c.level}</td>
                          <td className="px-4 py-2.5 text-right font-mono-num text-[#f6d365]">
                            {(c.gold + c.bankGold).toLocaleString()}
                          </td>
                          <td className="px-4 py-2.5">
                            {banned ? (
                              <span className="text-red-400">Banned</span>
                            ) : c.online ? (
                              <span className="text-emerald-300">Online</span>
                            ) : (
                              <span className="text-slate-400">Offline</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right space-x-2 whitespace-nowrap">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleCharacterAction(c.id, { teleportTemple: true })}
                              className="text-sky-300 hover:underline"
                            >
                              Temple TP
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleCharacterAction(c.id, { banHours: banned ? 0 : 72 })
                              }
                              className="text-amber-300 hover:underline"
                            >
                              {banned ? 'Unban' : 'Ban 72h'}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDeleteCharacter(c.id, c.name)}
                              className="text-red-400 hover:underline"
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Guilds */}
            <section className="rounded-xl border border-slate-800 bg-[#0e131d] p-5 space-y-3">
              <h2 className="font-display text-base font-bold text-[#fff7e6]">
                Guilds ({playersData.guilds.length})
              </h2>
              {playersData.guilds.length === 0 ? (
                <p className="text-xs text-slate-400">No guilds formed yet.</p>
              ) : (
                <div className="divide-y divide-slate-800/80 text-xs">
                  {playersData.guilds.map((g) => (
                    <div key={g.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-white">
                          {g.name} [{g.tag}]
                        </span>{' '}
                        <span className="text-slate-400">
                          · Leader: {g.leaderName} · {g.members.length} members
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDisbandGuild(g)}
                        className="inline-flex items-center gap-1 text-red-400 hover:underline"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        <span>Disband</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB: NEWS CMS */}
        {tab === 'news' && (
          <div className="grid gap-6 lg:grid-cols-12 items-start">
            <form
              onSubmit={handleCreateNews}
              className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0e131d] p-5 space-y-4"
            >
              <h2 className="font-display text-lg font-bold text-[#fff7e6]">Publish News Dispatch</h2>
              <div>
                <label className="block text-xs text-[#cbbda4] mb-1">Headline</label>
                <input
                  type="text"
                  required
                  minLength={4}
                  value={newsTitle}
                  onChange={(e) => setNewsTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-sm text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#cbbda4] mb-1">Category</label>
                  <select
                    value={newsCategory}
                    onChange={(e) => setNewsCategory(e.target.value as NewsArticle['category'])}
                    className="w-full rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-sm text-white"
                  >
                    <option value="Update">Update</option>
                    <option value="World Event">World Event</option>
                    <option value="Patch Notes">Patch Notes</option>
                    <option value="Community">Community</option>
                  </select>
                </div>
                <label className="flex items-end pb-2 gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newsPinned}
                    onChange={(e) => setNewsPinned(e.target.checked)}
                    className="accent-[#c5a059]"
                  />
                  <span>Pin Dispatch</span>
                </label>
              </div>
              <div>
                <label className="block text-xs text-[#cbbda4] mb-1">Summary</label>
                <input
                  type="text"
                  required
                  minLength={8}
                  value={newsSummary}
                  onChange={(e) => setNewsSummary(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#cbbda4] mb-1">Full Body</label>
                <textarea
                  rows={5}
                  required
                  minLength={10}
                  value={newsContent}
                  onChange={(e) => setNewsContent(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-[#c5a059] px-4 py-2.5 text-xs font-bold text-[#0b0e14] hover:bg-[#d8b46c]"
              >
                Publish Article
              </button>
            </form>

            <div className="lg:col-span-7 space-y-3">
              {newsList.map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl border border-slate-800 bg-[#0e131d] p-4 flex items-start justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="text-xs text-[#c5a059]">
                      {a.category} · {formatShortDate(a.publishedAt)}
                      {a.pinned ? ' · Pinned' : ''}
                    </div>
                    <h3 className="font-display text-base font-bold text-white">{a.title}</h3>
                    <p className="text-xs text-slate-400">{a.summary}</p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDeleteNews(a.id)}
                    aria-label={`Delete ${a.title}`}
                    className="rounded-lg border border-red-500/35 p-2 text-red-400 hover:bg-red-950/30 shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB: SUPPORT TICKETS */}
        {tab === 'tickets' && (
          <div className="space-y-4">
            {tickets.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-8 text-center text-sm text-slate-400">
                No support tickets have been filed yet.
              </div>
            ) : (
              tickets.map((t) => (
                <div key={t.id} className="rounded-xl border border-slate-800 bg-[#0e131d] p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#f6d365]">
                      {t.category} · {t.authorName} ({t.contactEmail})
                    </span>
                    <span className="font-mono-num text-slate-400">
                      Status: <strong className="uppercase text-white">{t.status}</strong> · {formatDateTime(t.createdAt)}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-bold text-white">{t.subject}</h3>
                  <p className="text-xs text-slate-300 leading-relaxed">{t.message}</p>
                  {t.adminReply && (
                    <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-3 py-2 text-xs text-emerald-200">
                      <strong>Current Reply:</strong> {t.adminReply}
                    </div>
                  )}
                  <div className="flex flex-col sm:flex-row gap-2 pt-2">
                    <input
                      type="text"
                      value={replyDrafts[t.id] ?? ''}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))
                      }
                      placeholder="Write GM reply..."
                      className="flex-1 rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-xs text-white"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleReplyTicket(t.id, 'answered')}
                      className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 whitespace-nowrap"
                    >
                      Reply &amp; Mark Answered
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleReplyTicket(t.id, 'closed')}
                      className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs text-slate-300 hover:text-white whitespace-nowrap"
                    >
                      Close
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB: WORLD CONFIG */}
        {tab === 'config' && configDraft && (
          <form
            onSubmit={handleSaveConfig}
            className="max-w-2xl rounded-xl border border-slate-800 bg-[#0e131d] p-6 space-y-4"
          >
            <h2 className="font-display text-lg font-bold text-[#fff7e6]">World Server Parameters</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs text-[#cbbda4] mb-1">World Name</label>
                <input
                  type="text"
                  value={configDraft.worldName}
                  onChange={(e) => setConfigDraft({ ...configDraft, worldName: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#cbbda4] mb-1">PvP Mode</label>
                <select
                  value={configDraft.pvpMode}
                  onChange={(e) =>
                    setConfigDraft({
                      ...configDraft,
                      pvpMode: e.target.value as WorldServerConfig['pvpMode'],
                    })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-sm text-white"
                >
                  <option value="Optional PvP">Optional PvP</option>
                  <option value="Open PvP">Open PvP</option>
                  <option value="Hardcore PvP">Hardcore PvP</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#cbbda4] mb-1">Max Characters / Account (1–12)</label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={configDraft.maxCharactersPerAccount}
                  onChange={(e) =>
                    setConfigDraft({
                      ...configDraft,
                      maxCharactersPerAccount: Number(e.target.value) || 4,
                    })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-sm text-white font-mono-num"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#cbbda4] mb-1">XP Rate</label>
                  <input
                    type="number"
                    step={0.5}
                    min={0.25}
                    max={25}
                    value={configDraft.xpRate}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, xpRate: Number(e.target.value) || 1 })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-sm text-white font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#cbbda4] mb-1">Loot Rate</label>
                  <input
                    type="number"
                    step={0.5}
                    min={0.25}
                    max={25}
                    value={configDraft.lootRate}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, lootRate: Number(e.target.value) || 1 })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-sm text-white font-mono-num"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-[#cbbda4] mb-1">Ship Travel Fee (gp, 0–50,000)</label>
                <input
                  type="number"
                  min={0}
                  max={50000}
                  step={10}
                  value={configDraft.shipTravelFee ?? 100}
                  onChange={(e) =>
                    setConfigDraft({
                      ...configDraft,
                      shipTravelFee: Math.max(0, Math.min(50000, Math.floor(Number(e.target.value) || 0))),
                    })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-sm text-white font-mono-num"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#cbbda4] mb-1">Message of the Day (MOTD)</label>
              <input
                type="text"
                maxLength={220}
                value={configDraft.motd}
                onChange={(e) => setConfigDraft({ ...configDraft, motd: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-sm text-white"
              />
            </div>

            <div className="flex flex-wrap gap-6 pt-1 text-xs text-slate-300">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={configDraft.registrationsOpen}
                  onChange={(e) =>
                    setConfigDraft({ ...configDraft, registrationsOpen: e.target.checked })
                  }
                  className="accent-[#c5a059]"
                />
                <span>Allow New Account Registrations</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={configDraft.maintenanceMode}
                  onChange={(e) =>
                    setConfigDraft({ ...configDraft, maintenanceMode: e.target.checked })
                  }
                  className="accent-red-500"
                />
                <span className="text-red-300">Maintenance Mode (Blocks non-admin world logins)</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[#c5a059] px-5 py-2.5 text-xs font-bold text-[#0b0e14] hover:bg-[#d8b46c]"
            >
              Save World Configuration
            </button>
          </form>
        )}

        {/* TAB: AUDIT LOGS */}
        {tab === 'logs' && (
          <section className="rounded-xl border border-slate-800 bg-[#0e131d] overflow-hidden">
            <div className="border-b border-slate-800 px-5 py-3.5 flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[#fff7e6]">
                Authoritative Server Audit Logs ({auditLogs.length})
              </h2>
              <button
                type="button"
                onClick={() => void loadAdminData()}
                className="rounded border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:text-white"
              >
                Refresh
              </button>
            </div>
            {auditLogs.length === 0 ? (
              <div className="p-6 text-xs text-slate-400">No audit events recorded yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 bg-[#0b1019] uppercase text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5">Time</th>
                      <th className="px-4 py-2.5">Severity</th>
                      <th className="px-4 py-2.5">Event</th>
                      <th className="px-4 py-2.5">Actor</th>
                      <th className="px-4 py-2.5">Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-[#121927]">
                        <td className="px-4 py-2 font-mono-num text-slate-400 whitespace-nowrap">
                          {formatDateTime(log.timestamp)}
                        </td>
                        <td className="px-4 py-2 uppercase font-semibold">
                          <span
                            className={
                              log.severity === 'security'
                                ? 'text-red-400'
                                : log.severity === 'warn'
                                ? 'text-amber-300'
                                : 'text-sky-300'
                            }
                          >
                            {log.severity}
                          </span>
                        </td>
                        <td className="px-4 py-2 font-mono-num text-[#f6d365] whitespace-nowrap">
                          {log.event}
                          {log.isAdminNotification && (
                            <span className="ml-1.5 text-[10px] uppercase text-emerald-300">
                              • Alert
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-slate-200 whitespace-nowrap">
                          {log.maskedAccount || log.actor}
                          {log.loginMethod && (
                            <span className="ml-1.5 text-[10px] uppercase text-slate-400">
                              [{log.loginMethod}]
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-slate-300">{log.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};
