import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Crown, Search, Shield, UserPlus, Users } from 'lucide-react';
import { getVocationDisplayName } from '../shared/portalCatalog';
import { getBreadcrumbTrail } from '../shared/portalShowcase';
import type { AccountCharacterSummary, PortalGuild, PublicAccount } from '../shared/portalTypes';
import { portalApi } from '../services/portalApi';
import { formatShortDate, PageBannerHeader, VocationGlyph } from './portalHelpers';

interface GuildsPageProps {
  guildId?: string | null;
  account: PublicAccount | null;
  accountCharacters: AccountCharacterSummary[];
  onNavigate: (path: string) => void;
  onRefreshAccount: () => Promise<void>;
}

export const GuildsPage: React.FC<GuildsPageProps> = ({
  guildId,
  account,
  accountCharacters,
  onNavigate,
  onRefreshAccount,
}) => {
  const [guilds, setGuilds] = useState<PortalGuild[]>([]);
  const [selectedGuild, setSelectedGuild] = useState<PortalGuild | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  // Create Guild state
  const [showCreate, setShowCreate] = useState(false);
  const [createCharId, setCreateCharId] = useState('');
  const [guildName, setGuildName] = useState('');
  const [guildTag, setGuildTag] = useState('');
  const [guildMotto, setGuildMotto] = useState('');
  const [guildDesc, setGuildDesc] = useState('');
  const [busy, setBusy] = useState(false);

  // Selected Guild management state
  const [joinCharId, setJoinCharId] = useState('');
  const [inviteCharName, setInviteCharName] = useState('');
  const [editingDetails, setEditingDetails] = useState(false);
  const [editMotto, setEditMotto] = useState('');
  const [editDesc, setEditDesc] = useState('');

  const guildlessChars = useMemo(
    () => accountCharacters.filter((c) => !c.guildId),
    [accountCharacters]
  );

  useEffect(() => {
    if (!createCharId && guildlessChars.length > 0) {
      setCreateCharId(guildlessChars[0].id);
    }
    if (!joinCharId && guildlessChars.length > 0) {
      setJoinCharId(guildlessChars[0].id);
    }
  }, [guildlessChars, createCharId, joinCharId]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (guildId) {
        const res = await portalApi.getGuild(guildId);
        setSelectedGuild(res.guild);
        setEditMotto(res.guild.motto || '');
        setEditDesc(res.guild.description || '');
      } else {
        setSelectedGuild(null);
        const res = await portalApi.listGuilds();
        setGuilds(res.guilds || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load guild records.');
      setSelectedGuild(null);
    } finally {
      setLoading(false);
    }
  }, [guildId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredGuilds = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return guilds;
    return guilds.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        g.tag.toLowerCase().includes(q) ||
        g.leaderName.toLowerCase().includes(q)
    );
  }, [guilds, search]);

  const handleCreateGuild = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createCharId) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await portalApi.createGuild({
        charId: createCharId,
        name: guildName,
        tag: guildTag,
        motto: guildMotto,
        description: guildDesc,
      });
      await onRefreshAccount();
      setShowCreate(false);
      setGuildName('');
      setGuildTag('');
      setGuildMotto('');
      setGuildDesc('');
      onNavigate(`/guilds/${encodeURIComponent(res.guild.id)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to found guild.');
    } finally {
      setBusy(false);
    }
  };

  // ==================== SINGLE GUILD PROFILE VIEW ====================
  if (guildId) {
    const myMemberships = selectedGuild
      ? selectedGuild.members.filter((m) => accountCharacters.some((ac) => ac.id === m.charId))
      : [];
    const myPendingInvites = selectedGuild
      ? selectedGuild.invites.filter((inv) => accountCharacters.some((ac) => ac.id === inv.charId))
      : [];
    const isLeader = myMemberships.some((m) => m.rank === 'leader');
    const isOfficerOrLeader = myMemberships.some((m) => m.rank === 'leader' || m.rank === 'officer');

    const handleJoin = async () => {
      if (!selectedGuild || !joinCharId) return;
      setBusy(true);
      setError(null);
      setFeedback(null);
      try {
        const res = await portalApi.joinGuild(selectedGuild.id, joinCharId);
        setSelectedGuild(res.guild);
        setFeedback('Character joined the guild.');
        await onRefreshAccount();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to join guild.');
      } finally {
        setBusy(false);
      }
    };

    const handleLeave = async (charId: string) => {
      if (!selectedGuild) return;
      setBusy(true);
      setError(null);
      setFeedback(null);
      try {
        const res = await portalApi.leaveGuild(selectedGuild.id, charId);
        await onRefreshAccount();
        if (res.disbanded || !res.guild) {
          onNavigate('/guilds');
        } else {
          setSelectedGuild(res.guild);
          setFeedback('Character left the guild.');
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to leave guild.');
      } finally {
        setBusy(false);
      }
    };

    const handleInvite = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!selectedGuild || !inviteCharName.trim()) return;
      setBusy(true);
      setError(null);
      setFeedback(null);
      try {
        const res = await portalApi.inviteToGuild(selectedGuild.id, inviteCharName.trim());
        setSelectedGuild(res.guild);
        setInviteCharName('');
        setFeedback('Invitation dispatched.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to send invite.');
      } finally {
        setBusy(false);
      }
    };

    const handleRespondInvite = async (charId: string, accept: boolean) => {
      if (!selectedGuild) return;
      setBusy(true);
      setError(null);
      setFeedback(null);
      try {
        const res = await portalApi.respondGuildInvite(selectedGuild.id, charId, accept);
        if (res.guild) setSelectedGuild(res.guild);
        await onRefreshAccount();
        setFeedback(accept ? 'Invitation accepted.' : 'Invitation declined.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to respond to invite.');
      } finally {
        setBusy(false);
      }
    };

    const handleMemberUpdate = async (
      charId: string,
      payload: { rank?: 'leader' | 'officer' | 'member'; action?: 'kick' }
    ) => {
      if (!selectedGuild) return;
      setBusy(true);
      setError(null);
      setFeedback(null);
      try {
        const res = await portalApi.updateGuildMember(selectedGuild.id, charId, payload);
        if (res.disbanded || !res.guild) {
          onNavigate('/guilds');
          return;
        }
        setSelectedGuild(res.guild);
        await onRefreshAccount();
        setFeedback('Guild roster updated.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to update guild member.');
      } finally {
        setBusy(false);
      }
    };

    const handleSaveDetails = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!selectedGuild) return;
      setBusy(true);
      setError(null);
      setFeedback(null);
      try {
        const res = await portalApi.updateGuildDetails(selectedGuild.id, {
          motto: editMotto,
          description: editDesc,
        });
        setSelectedGuild(res.guild);
        setEditingDetails(false);
        setFeedback('Guild charter updated.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to update guild charter.');
      } finally {
        setBusy(false);
      }
    };

    return (
      <div>
        <PageBannerHeader
          kicker="Guild Charter"
          title={selectedGuild ? `${selectedGuild.name} [${selectedGuild.tag}]` : 'Guild Roster'}
          subtitle={
            selectedGuild
              ? `Founded ${formatShortDate(selectedGuild.createdAt)} · Led by ${selectedGuild.leaderName} · ${selectedGuild.members.length} Members`
              : 'Loading guild banner and roster.'
          }
          breadcrumbs={getBreadcrumbTrail(`/guilds/${encodeURIComponent(guildId)}`)}
          onNavigate={onNavigate}
          rightSlot={
            <button
              type="button"
              onClick={() => onNavigate('/guilds')}
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#101622] px-4 py-2 text-xs font-medium text-[#e5dcc9] hover:border-[#c5a059] whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>All Guilds</span>
            </button>
          }
        />

        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-950/30 px-4 py-3 text-sm text-red-200">
              {error}
            </div>
          )}
          {feedback && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-200">
              {feedback}
            </div>
          )}

          {loading ? (
            <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-8 text-center text-sm text-slate-400">
              Loading guild dossier...
            </div>
          ) : selectedGuild ? (
            <div className="grid gap-6 lg:grid-cols-3">
              {/* Left Column: Charter & Actions */}
              <div className="space-y-6">
                <section className="rounded-xl border border-slate-800 bg-[#0e131d] p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-bold text-[#fff7e6]">Charter &amp; Standings</h2>
                    {isOfficerOrLeader && (
                      <button
                        type="button"
                        onClick={() => setEditingDetails((v) => !v)}
                        className="text-xs font-semibold text-[#f6d365] hover:underline"
                      >
                        {editingDetails ? 'Cancel' : 'Edit Charter'}
                      </button>
                    )}
                  </div>

                  {editingDetails ? (
                    <form onSubmit={handleSaveDetails} className="space-y-3">
                      <div>
                        <label className="block text-xs text-[#cbbda4] mb-1">Motto</label>
                        <input
                          type="text"
                          maxLength={90}
                          value={editMotto}
                          onChange={(e) => setEditMotto(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-sm text-white outline-none focus:border-[#c5a059]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#cbbda4] mb-1">Description</label>
                        <textarea
                          rows={4}
                          maxLength={400}
                          value={editDesc}
                          onChange={(e) => setEditDesc(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-sm text-white outline-none focus:border-[#c5a059]"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full rounded-lg bg-[#c5a059] px-4 py-2 text-xs font-bold text-[#0b0e14] hover:bg-[#d8b46c] disabled:opacity-50"
                      >
                        Save Charter
                      </button>
                    </form>
                  ) : (
                    <>
                      {selectedGuild.motto && (
                        <p className="text-xs italic text-[#f6d365]">“{selectedGuild.motto}”</p>
                      )}
                      <p className="text-sm text-[#c7beae] leading-relaxed">
                        {selectedGuild.description || 'An established company of Eternal Realms adventurers.'}
                      </p>
                      <dl className="grid grid-cols-2 gap-3 border-t border-slate-800/80 pt-3 text-xs">
                        <div>
                          <dt className="text-slate-400">Combined Levels</dt>
                          <dd className="mt-0.5 font-mono-num text-base font-bold text-[#f6d365]">
                            {selectedGuild.totalLevel ??
                              selectedGuild.members.reduce((s, m) => s + m.level, 0)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-400">Average Level</dt>
                          <dd className="mt-0.5 font-mono-num text-base font-bold text-[#f0ece2]">
                            {selectedGuild.averageLevel ?? 1}
                          </dd>
                        </div>
                      </dl>
                    </>
                  )}
                </section>

                {/* Pending Invites for User Characters */}
                {myPendingInvites.length > 0 && (
                  <section className="rounded-xl border border-[#c5a059]/45 bg-[#121925] p-5 space-y-3">
                    <h3 className="font-display text-sm font-bold text-[#f6d365]">Your Pending Invitation</h3>
                    {myPendingInvites.map((inv) => (
                      <div key={inv.charId} className="space-y-2 text-xs">
                        <p className="text-slate-200">
                          <strong>{inv.charName}</strong> was invited by {inv.invitedBy}.
                        </p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleRespondInvite(inv.charId, true)}
                            className="flex-1 rounded-lg bg-emerald-600 px-3 py-2 font-semibold text-white hover:bg-emerald-500"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleRespondInvite(inv.charId, false)}
                            className="flex-1 rounded-lg border border-slate-700 px-3 py-2 text-slate-300 hover:text-white"
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}
                  </section>
                )}

                {/* Join / Leave / Invite Controls */}
                {account && (
                  <section className="rounded-xl border border-slate-800 bg-[#0e131d] p-5 space-y-4">
                    <h3 className="font-display text-base font-bold text-[#fff7e6]">Membership Actions</h3>

                    {guildlessChars.length > 0 && (
                      <div className="space-y-2">
                        <label className="block text-xs text-[#cbbda4]">Enlist an unguilded character</label>
                        <div className="flex gap-2">
                          <select
                            value={joinCharId}
                            onChange={(e) => setJoinCharId(e.target.value)}
                            className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-xs text-white"
                          >
                            {guildlessChars.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name} (Lv.{c.level})
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleJoin()}
                            className="rounded-lg bg-[#c5a059] px-3.5 py-2 text-xs font-bold text-[#0b0e14] hover:bg-[#d8b46c] whitespace-nowrap"
                          >
                            Join
                          </button>
                        </div>
                      </div>
                    )}

                    {myMemberships.length > 0 && (
                      <div className="space-y-2 border-t border-slate-800/80 pt-3">
                        <p className="text-xs text-[#cbbda4]">Your characters in this guild</p>
                        {myMemberships.map((m) => (
                          <div key={m.charId} className="flex items-center justify-between gap-2 text-xs">
                            <span className="text-white font-medium truncate">
                              {m.charName} · <span className="capitalize text-[#c5a059]">{m.rank}</span>
                            </span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleLeave(m.charId)}
                              className="rounded border border-red-500/40 px-2.5 py-1 text-red-300 hover:bg-red-950/40 whitespace-nowrap"
                            >
                              Leave
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {isOfficerOrLeader && (
                      <form onSubmit={handleInvite} className="space-y-2 border-t border-slate-800/80 pt-3">
                        <label className="block text-xs text-[#cbbda4]">Invite character by name</label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={inviteCharName}
                            onChange={(e) => setInviteCharName(e.target.value)}
                            placeholder="Character name..."
                            className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-xs text-white outline-none focus:border-[#c5a059]"
                          />
                          <button
                            type="submit"
                            disabled={busy || !inviteCharName.trim()}
                            className="flex items-center gap-1 rounded-lg border border-[#c5a059]/60 px-3 py-2 text-xs font-semibold text-[#f6d365] hover:bg-[#192234] whitespace-nowrap"
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            <span>Invite</span>
                          </button>
                        </div>
                      </form>
                    )}
                  </section>
                )}
              </div>

              {/* Right Column: Member Roster Table */}
              <div className="lg:col-span-2 space-y-6">
                <section className="rounded-xl border border-slate-800 bg-[#0e131d] overflow-hidden">
                  <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
                    <h2 className="font-display text-lg font-bold text-[#fff7e6]">
                      Guild Members ({selectedGuild.members.length})
                    </h2>
                    <span className="font-mono-num text-xs text-emerald-300">
                      {selectedGuild.members.filter((m) => m.online).length} online
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-800 bg-[#0b1019] text-xs uppercase tracking-wider text-slate-400">
                        <tr>
                          <th className="px-4 py-3">Rank</th>
                          <th className="px-4 py-3">Character</th>
                          <th className="px-4 py-3">Vocation</th>
                          <th className="px-4 py-3 text-right">Level</th>
                          <th className="px-4 py-3">Status</th>
                          {isLeader && <th className="px-4 py-3 text-right">Manage</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {selectedGuild.members.map((m) => (
                          <tr key={m.charId} className="hover:bg-[#121927]">
                            <td className="px-4 py-3 capitalize text-xs font-semibold">
                              <span
                                className={
                                  m.rank === 'leader'
                                    ? 'text-[#f6d365]'
                                    : m.rank === 'officer'
                                    ? 'text-sky-300'
                                    : 'text-slate-300'
                                }
                              >
                                {m.rank}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                onClick={() => onNavigate(`/characters/${encodeURIComponent(m.charName)}`)}
                                className="font-medium text-white hover:text-[#f6d365]"
                              >
                                {m.charName}
                              </button>
                            </td>
                            <td className="px-4 py-3 text-xs text-[#cbbda4]">
                              <span className="inline-flex items-center gap-1.5">
                                <VocationGlyph vocation={m.vocation} className="h-3.5 w-3.5" />
                                <span>{getVocationDisplayName(m.vocation)}</span>
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right font-mono-num text-[#f0ece2]">
                              {m.level}
                            </td>
                            <td className="px-4 py-3 text-xs">
                              {m.online ? (
                                <span className="text-emerald-300 font-medium">Online</span>
                              ) : (
                                <span className="text-slate-500">Offline</span>
                              )}
                            </td>
                            {isLeader && (
                              <td className="px-4 py-3 text-right">
                                {m.rank !== 'leader' && (
                                  <div className="inline-flex items-center gap-2 text-xs">
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        void handleMemberUpdate(m.charId, {
                                          rank: m.rank === 'officer' ? 'member' : 'officer',
                                        })
                                      }
                                      className="text-sky-300 hover:underline whitespace-nowrap"
                                    >
                                      {m.rank === 'officer' ? 'Demote' : 'Promote'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        void handleMemberUpdate(m.charId, { action: 'kick' })
                                      }
                                      className="text-red-400 hover:underline whitespace-nowrap"
                                    >
                                      Kick
                                    </button>
                                  </div>
                                )}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                {selectedGuild.invites.length > 0 && (
                  <section className="rounded-xl border border-slate-800 bg-[#0e131d] p-5">
                    <h3 className="font-display text-sm font-bold text-[#fff7e6] mb-3">
                      Invited Adventurers ({selectedGuild.invites.length})
                    </h3>
                    <div className="divide-y divide-slate-800/70 text-xs">
                      {selectedGuild.invites.map((inv) => (
                        <div key={inv.charId} className="flex items-center justify-between py-2">
                          <button
                            type="button"
                            onClick={() => onNavigate(`/characters/${encodeURIComponent(inv.charName)}`)}
                            className="font-medium text-white hover:text-[#f6d365]"
                          >
                            {inv.charName}
                          </button>
                          <span className="text-slate-400">
                            Invited by {inv.invitedBy} · {formatShortDate(inv.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  // ==================== GUILDS DIRECTORY VIEW ====================
  return (
    <div>
      <PageBannerHeader
        kicker="Community"
        title="Guilds of Eternal Realms"
        subtitle="Player-founded fellowships competing in combined character level, dungeon raids, and realm territory."
        breadcrumbs={getBreadcrumbTrail('/guilds')}
        onNavigate={onNavigate}
        rightSlot={
          account && guildlessChars.length > 0 ? (
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="rounded-lg bg-gradient-to-b from-[#e4be6d] to-[#b4893d] px-4 py-2 font-display text-xs font-bold text-[#0b0e14] whitespace-nowrap"
            >
              {showCreate ? 'Close Form' : 'Found Guild'}
            </button>
          ) : !account ? (
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="rounded-lg border border-[#c5a059]/45 px-4 py-2 text-xs font-semibold text-[#f6d365] hover:bg-[#171f2e] whitespace-nowrap"
            >
              Login to Found Guild
            </button>
          ) : null
        }
      />

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        {error && (
          <div className="rounded-xl border border-red-500/40 bg-red-950/30 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        {showCreate && account && guildlessChars.length > 0 && (
          <form
            onSubmit={handleCreateGuild}
            className="rounded-xl border border-[#c5a059]/40 bg-[#0e131d] p-5 space-y-4"
          >
            <h2 className="font-display text-lg font-bold text-[#fff7e6]">Found a New Guild</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs text-[#cbbda4] mb-1">Guild Leader Character</label>
                <select
                  value={createCharId}
                  onChange={(e) => setCreateCharId(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-sm text-white"
                >
                  {guildlessChars.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (Lv.{c.level})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#cbbda4] mb-1">Guild Name (3–28 chars)</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={28}
                  value={guildName}
                  onChange={(e) => setGuildName(e.target.value)}
                  placeholder="Wardens of Eldoria"
                  className="w-full rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-sm text-white outline-none focus:border-[#c5a059]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#cbbda4] mb-1">Tag (2–5 chars)</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={5}
                  value={guildTag}
                  onChange={(e) => setGuildTag(e.target.value.toUpperCase())}
                  placeholder="WARD"
                  className="w-full rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-sm text-white uppercase outline-none focus:border-[#c5a059]"
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs text-[#cbbda4] mb-1">Motto (optional)</label>
                <input
                  type="text"
                  maxLength={90}
                  value={guildMotto}
                  onChange={(e) => setGuildMotto(e.target.value)}
                  placeholder="Stand firm at the gates."
                  className="w-full rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-sm text-white outline-none focus:border-[#c5a059]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#cbbda4] mb-1">Charter Description</label>
                <input
                  type="text"
                  maxLength={400}
                  value={guildDesc}
                  onChange={(e) => setGuildDesc(e.target.value)}
                  placeholder="PvE hunts, boss expeditions, and trade alliance."
                  className="w-full rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-sm text-white outline-none focus:border-[#c5a059]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-[#c5a059] px-5 py-2 text-xs font-bold text-[#0b0e14] hover:bg-[#d8b46c] disabled:opacity-50"
              >
                {busy ? 'Founding...' : 'Create Guild'}
              </button>
            </div>
          </form>
        )}

        <div className="flex items-center justify-between gap-4">
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search guilds by name, tag, or leader..."
              className="w-full rounded-lg border border-slate-700 bg-[#0e131d] py-2 pl-9 pr-3 text-sm text-white outline-none focus:border-[#c5a059]"
            />
          </div>
          <span className="font-mono-num text-xs text-slate-400 whitespace-nowrap">
            {filteredGuilds.length} {filteredGuilds.length === 1 ? 'guild' : 'guilds'}
          </span>
        </div>

        {loading ? (
          <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-8 text-center text-sm text-slate-400">
            Loading guild standings...
          </div>
        ) : filteredGuilds.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-10 text-center space-y-2">
            <Shield className="mx-auto h-7 w-7 text-slate-500" />
            <p className="text-sm text-slate-300">No guilds match your filter yet.</p>
            <p className="text-xs text-slate-500">Create an account and establish the first banner in Eldoria.</p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredGuilds.map((g, idx) => (
              <button
                key={g.id}
                type="button"
                onClick={() => onNavigate(`/guilds/${encodeURIComponent(g.id)}`)}
                className="text-left rounded-xl border border-slate-800 bg-[#0e131d] p-5 transition-colors hover:border-[#c5a059]/60"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-xs text-[#c5a059]">#{idx + 1}</span>
                      <h3 className="font-display text-lg font-bold text-[#fff7e6]">
                        {g.name} <span className="text-[#f6d365]">[{g.tag}]</span>
                      </h3>
                    </div>
                    {g.motto && <p className="mt-1 text-xs italic text-[#cbbda4]">“{g.motto}”</p>}
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-num text-sm font-bold text-[#f6d365]">
                      Σ Lv. {g.totalLevel ?? 0}
                    </div>
                    <div className="font-mono-num text-[11px] text-slate-400">
                      Avg {g.averageLevel ?? 1}
                    </div>
                  </div>
                </div>
                <p className="mt-3 line-clamp-2 text-xs text-slate-300 leading-relaxed">
                  {g.description || 'Adventurers banded together across Eternal Realms.'}
                </p>
                <div className="mt-4 flex items-center justify-between border-t border-slate-800/80 pt-3 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <Crown className="h-3.5 w-3.5 text-[#c5a059]" />
                    <span>Leader: {g.leaderName}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-mono-num">
                    <Users className="h-3.5 w-3.5" />
                    <span>{g.members.length} members</span>
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
