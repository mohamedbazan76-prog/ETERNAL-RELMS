import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  KeyRound,
  LogOut,
  MailCheck,
  Play,
  Plus,
  Shield,
  Trash2,
} from 'lucide-react';
import {
  APPEARANCE_PRESETS,
  VOCATIONS,
  ZONES,
  getDefaultAppearanceForVocation,
  type CharacterAppearance,
  type CloakAccentId,
  type HairColorId,
  type SkinToneId,
  type VocationId,
} from '../shared/gameData';
import { getVocationDisplayName } from '../shared/portalCatalog';
import { getBreadcrumbTrail } from '../shared/portalShowcase';
import type { AccountCharacterSummary, PublicAccount } from '../shared/portalTypes';
import type { PremiumStatusSnapshot } from '../shared/housingPremium';
import { portalApi } from '../services/portalApi';
import { auth, saveCharacterToFirestore, syncAccountProfileInFirestore } from '../services/firebase';
import { PageBannerHeader, VocationGlyph, formatDateTime, formatShortDate } from './portalHelpers';

interface AccountPageProps {
  account: PublicAccount | null;
  characters: AccountCharacterSummary[];
  onRefreshAccount: () => Promise<void>;
  onLogout: () => Promise<void>;
  onPlayCharacter: (charId: string) => void;
  onNavigate: (path: string) => void;
}

const VOC_LIST: VocationId[] = ['knight', 'sorcerer', 'druid', 'paladin'];

export const AccountPage: React.FC<AccountPageProps> = ({
  account,
  characters,
  onRefreshAccount,
  onLogout,
  onPlayCharacter,
  onNavigate,
}) => {
  const [newName, setNewName] = useState('');
  const [newVoc, setNewVoc] = useState<VocationId>('knight');
  const [newAppearance, setNewAppearance] = useState<CharacterAppearance>(() =>
    getDefaultAppearanceForVocation('knight')
  );
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [pendingInvites, setPendingInvites] = useState<
    { guildId: string; guildName: string; guildTag: string; charId: string; charName: string; invitedBy: string }[]
  >([]);
  const [premiumStatus, setPremiumStatus] = useState<PremiumStatusSnapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Security & Verification states
  const [verifyCodeInput, setVerifyCodeInput] = useState('');
  const [verifyPreviewCode, setVerifyPreviewCode] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [rotatedKey, setRotatedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!account) return;
    let active = true;
    portalApi
      .getAccountMe()
      .then((res) => {
        if (active) setPendingInvites(res.pendingInvites || []);
      })
      .catch(() => {});
    portalApi
      .getPremiumStatus()
      .then((res) => {
        if (active) setPremiumStatus(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [account, characters.length]);

  if (!account) {
    return (
      <div>
        <PageBannerHeader
          kicker="Account Management"
          title="Sign In Required"
          subtitle="Log in or create an account to create characters and manage your Eternal Realms profile."
          breadcrumbs={getBreadcrumbTrail('/account')}
          onNavigate={onNavigate}
        />
        <div className="mx-auto max-w-xl px-4 py-14 text-center space-y-5">
          <p className="text-sm text-[#cbbda4]">
            You are not currently signed in to an Eternal Realms portal account.
          </p>
          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="min-h-[42px] rounded-lg bg-[#b8914c] px-5 font-display text-sm font-bold text-[#090c12]"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/register')}
              className="min-h-[42px] rounded-lg border border-[#c5a059]/45 px-5 text-sm font-semibold text-[#f6d365]"
            >
              Create Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleCreateCharacter = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const created = await portalApi.createCharacter({
        name: newName.trim(),
        vocation: newVoc,
        appearance: newAppearance,
      });
      const fbUser = auth.currentUser;
      let cloudMsg = '';
      if (fbUser && created?.character?.id) {
        const backupKey = `er_unsaved_cloud_backup_v1:${fbUser.uid}:${created.character.id}`;
        const queueLocalRetry = () => {
          try {
            window.localStorage.setItem(
              backupKey,
              JSON.stringify({
                uid: fbUser.uid,
                docId: created.character.id,
                savedAt: Date.now(),
                character: created.character,
              })
            );
          } catch {
            // ignore storage quota errors
          }
        };
        try {
          const saved = await saveCharacterToFirestore(
            fbUser.uid,
            created.character,
            created.character.id,
            { allowNew: true }
          );
          if (saved) {
            try {
              window.localStorage.removeItem(backupKey);
            } catch {
              // ignore
            }
            void syncAccountProfileInFirestore(fbUser, [created.character.id]).catch(() => {});
            cloudMsg = ' Cloud backup confirmed in Firestore.';
          } else {
            queueLocalRetry();
            cloudMsg = ' Saved on server; queued for automatic Firestore retry when entering the game.';
          }
        } catch (cloudErr) {
          queueLocalRetry();
          cloudMsg = ` Saved on server; queued for Firestore retry (${
            cloudErr instanceof Error ? cloudErr.message : 'retry on play'
          }).`;
        }
      }
      setNewName('');
      setShowCreateForm(false);
      setNotice(`New hero forged and ready to enter Eldoria.${cloudMsg}`);
      await onRefreshAccount();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create character.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCharacter = async (charId: string) => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await portalApi.deleteCharacter(charId);
      setDeleteConfirmId(null);
      setNotice('Character archived safely. Administrators can restore it with its original ID and progress.');
      await onRefreshAccount();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete character.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestVerification = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await portalApi.requestEmailVerification();
      if (res.alreadyVerified) {
        setNotice('Email is already verified.');
        await onRefreshAccount();
      } else if (res.previewCode) {
        setVerifyPreviewCode(res.previewCode);
        setNotice(`Verification code generated (valid 15 min): ${res.previewCode}`);
      } else {
        setNotice('Verification email sent. Check your inbox for the 6-digit code.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to request verification.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await portalApi.verifyEmailCode(verifyCodeInput);
      setVerifyCodeInput('');
      setVerifyPreviewCode(null);
      setNotice('Email address verified!');
      await onRefreshAccount();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await portalApi.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setNotice('Account password updated.');
      await onRefreshAccount();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update password.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleAlerts = async () => {
    setError(null);
    try {
      await portalApi.updateSecurity({ loginAlerts: !account.security.loginAlerts });
      await onRefreshAccount();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update preference.');
    }
  };

  const handleRotateRecoveryKey = async () => {
    setError(null);
    try {
      const res = await portalApi.updateSecurity({
        rotateRecoveryKey: true,
        currentPassword,
      });
      if (res.recoveryCode) {
        setRotatedKey(res.recoveryCode);
        setNotice('Recovery Key rotated. Save your new key below.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enter current password in the box above to rotate Recovery Key.');
    }
  };

  const handleRespondInvite = async (guildId: string, charId: string, accept: boolean) => {
    setError(null);
    try {
      await portalApi.respondGuildInvite(guildId, charId, accept);
      setPendingInvites((prev) => prev.filter((i) => !(i.guildId === guildId && i.charId === charId)));
      setNotice(accept ? 'Joined guild!' : 'Invitation declined.');
      await onRefreshAccount();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to respond to invitation.');
    }
  };

  return (
    <div>
      <PageBannerHeader
        kicker="Account Dashboard"
        title={account.username}
        subtitle={`Email: ${account.email} · Registered ${formatShortDate(account.createdAt)}`}
        breadcrumbs={getBreadcrumbTrail('/account')}
        onNavigate={onNavigate}
        rightSlot={
          <button
            type="button"
            onClick={() => void onLogout()}
            className="flex items-center gap-2 rounded-lg border border-slate-700 bg-[#101622] px-4 py-2 text-xs font-semibold text-slate-300 hover:border-red-400/60 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        }
      />

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
        {error && (
          <div className="rounded-lg border border-red-500/50 bg-red-950/40 px-4 py-3 text-xs text-red-200">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-lg border border-emerald-500/50 bg-emerald-950/40 px-4 py-3 text-xs text-emerald-200">
            {notice}
          </div>
        )}

        {/* Account Status Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-4 space-y-1">
            <div className="text-xs text-slate-400">Account Status</div>
            <div className="text-sm font-semibold text-emerald-400">
              {account.role === 'admin' ? 'Administrator · Active' : 'Active Player'}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-4 space-y-1">
            <div className="text-xs text-slate-400">Email Verification</div>
            <div className="flex items-center gap-1.5 text-sm font-semibold">
              {account.emailVerified ? (
                <span className="flex items-center gap-1 text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" /> Verified
                </span>
              ) : (
                <span className="text-amber-300">Unverified</span>
              )}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-4 space-y-1">
            <div className="text-xs text-slate-400">Character Slots</div>
            <div className="font-mono-num text-sm font-semibold text-[#f6d365]">
              {characters.length} / {account.maxCharacters} Used
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-4 space-y-1">
            <div className="text-xs text-slate-400">Last Login</div>
            <div className="text-xs font-medium text-[#d5cab6]">
              {formatDateTime(account.lastLoginAt)}
              {account.lastLoginIp ? ` (${account.lastLoginIp})` : ''}
            </div>
          </div>
        </div>

        {/* Premium Membership Sync Status Card */}
        <div className="rounded-xl border border-[#c5a059]/35 bg-[#111722] p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
              premiumStatus?.active
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-700 bg-slate-900 text-slate-400'
            }`}>
              <Crown className="h-5 w-5" />
            </div>
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
                <span>
                  {premiumStatus?.active
                    ? `Premium Active · ${premiumStatus.daysRemaining}d remaining`
                    : premiumStatus?.status === 'expired'
                    ? 'Premium Expired'
                    : premiumStatus?.status === 'revoked'
                    ? 'Premium Revoked'
                    : 'Free Account'}
                </span>
                {premiumStatus && (
                  <span className={`text-[10px] font-bold uppercase ${
                    premiumStatus.syncStatus === 'failed'
                      ? 'text-rose-400'
                      : premiumStatus.syncStatus === 'pending'
                      ? 'text-amber-300'
                      : 'text-cyan-300'
                  }`}>
                    · Sync: {premiumStatus.syncStatus === 'failed' ? 'Failed' : premiumStatus.syncStatus === 'pending' ? 'Pending' : 'Synced'}
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-400">
                {premiumStatus?.active
                  ? `Expires ${formatDateTime(premiumStatus.expiresAtMs)} · Shared automatically across all characters on this account.`
                  : premiumStatus?.status === 'expired' && premiumStatus.expiresAtMs > 0
                  ? `Expired on ${formatDateTime(premiumStatus.expiresAtMs)}. Renew in the Premium Store to regain Ice Continent & Frozen Harbor access.`
                  : 'Upgrade in the Premium Store to unlock the Ice Continent & Frozen Harbor housing district.'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/store')}
            className="min-h-[38px] rounded-lg border border-[#c5a059]/50 bg-[#b8914c]/20 px-4 text-xs font-bold text-[#f6d365] hover:bg-[#b8914c]/30"
          >
            {premiumStatus?.active ? 'Extend / Manage Premium' : 'Open Premium Store'}
          </button>
        </div>

        {/* Pending Guild Invitations */}
        {pendingInvites.length > 0 && (
          <div className="rounded-xl border border-[#c5a059]/45 bg-[#121824] p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-[#f6d365]">Pending Guild Invitations</h2>
            <div className="divide-y divide-slate-800">
              {pendingInvites.map((inv) => (
                <div key={`${inv.guildId}-${inv.charId}`} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span>
                    <strong className="text-white">{inv.charName}</strong> was invited to{' '}
                    <strong className="text-[#f6d365]">[{inv.guildTag}] {inv.guildName}</strong> by {inv.invitedBy}.
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleRespondInvite(inv.guildId, inv.charId, true)}
                      className="rounded bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRespondInvite(inv.guildId, inv.charId, false)}
                      className="rounded border border-slate-700 px-3 py-1.5 text-slate-300"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Characters Management Section */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <h2 className="font-display text-xl font-bold text-[#fff7e6]">Your Characters</h2>
              <p className="text-xs text-slate-400">
                Select any character to inspect its public dossier or launch straight into Eldoria.
              </p>
            </div>
            {characters.length < account.maxCharacters && (
              <button
                type="button"
                data-testid="toggle-create-character-btn"
                onClick={() => setShowCreateForm((v) => !v)}
                className="flex items-center gap-1.5 rounded-lg bg-[#b8914c] px-4 py-2 font-display text-xs font-bold text-[#090c12] hover:bg-[#cca358]"
              >
                <Plus className="h-4 w-4" />
                <span>Create Character</span>
              </button>
            )}
          </div>

          {showCreateForm && (
            <form
              onSubmit={handleCreateCharacter}
              className="rounded-xl border border-[#c5a059]/45 bg-[#101622] p-5 sm:p-6 space-y-5"
            >
              <div className="text-sm font-semibold text-[#f6d365]">Forge New Character</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {VOC_LIST.map((vid) => {
                  const voc = VOCATIONS[vid];
                  const active = newVoc === vid;
                  return (
                    <button
                      key={vid}
                      type="button"
                      onClick={() => {
                        setNewVoc(vid);
                        setNewAppearance(getDefaultAppearanceForVocation(vid));
                      }}
                      className={`rounded-lg border p-3.5 text-left transition-colors ${
                        active
                          ? 'border-[#f6d365] bg-[#1a2232]'
                          : 'border-slate-800 bg-[#0b0f17] hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-display text-sm font-bold text-[#fff7e6]">
                        <VocationGlyph vocation={vid} />
                        <span>{getVocationDisplayName(vid)}</span>
                      </div>
                      <p className="mt-1.5 text-[11px] text-slate-400 line-clamp-2">{voc.description}</p>
                    </button>
                  );
                })}
              </div>

              {/* Appearance Customization */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 rounded-lg border border-slate-800 bg-[#0b0f17] p-4">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Skin Tone</div>
                  <div className="flex flex-wrap gap-2">
                    {(Object.keys(APPEARANCE_PRESETS.skinTone) as SkinToneId[]).map((sk) => {
                      const preset = APPEARANCE_PRESETS.skinTone[sk];
                      const active = newAppearance.skinTone === sk;
                      return (
                        <button
                          key={sk}
                          type="button"
                          title={preset.label}
                          onClick={() => setNewAppearance((prev) => ({ ...prev, skinTone: sk }))}
                          className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] ${
                            active ? 'border-[#f6d365] bg-[#161e2e] text-white' : 'border-slate-700 text-slate-300'
                          }`}
                        >
                          <span className="h-3 w-3 rounded-full border border-white/25" style={{ backgroundColor: preset.hex }} />
                          <span>{preset.label.split(' ')[0]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Hair Color</div>
                  <div className="flex flex-wrap gap-2">
                    {(Object.keys(APPEARANCE_PRESETS.hairColor) as HairColorId[]).map((hc) => {
                      const preset = APPEARANCE_PRESETS.hairColor[hc];
                      const active = newAppearance.hairColor === hc;
                      return (
                        <button
                          key={hc}
                          type="button"
                          title={preset.label}
                          onClick={() => setNewAppearance((prev) => ({ ...prev, hairColor: hc }))}
                          className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] ${
                            active ? 'border-[#f6d365] bg-[#161e2e] text-white' : 'border-slate-700 text-slate-300'
                          }`}
                        >
                          <span className="h-3 w-3 rounded-full border border-white/25" style={{ backgroundColor: preset.hex }} />
                          <span>{preset.label.split(' ')[0]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Cloak Trim</div>
                  <div className="flex flex-wrap gap-2">
                    {(Object.keys(APPEARANCE_PRESETS.cloakAccent) as CloakAccentId[]).map((ca) => {
                      const preset = APPEARANCE_PRESETS.cloakAccent[ca];
                      const active = newAppearance.cloakAccent === ca;
                      return (
                        <button
                          key={ca}
                          type="button"
                          title={preset.label}
                          onClick={() => setNewAppearance((prev) => ({ ...prev, cloakAccent: ca }))}
                          className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] ${
                            active ? 'border-[#f6d365] bg-[#161e2e] text-white' : 'border-slate-700 text-slate-300'
                          }`}
                        >
                          <span className="h-3 w-3 rounded-full border border-white/25" style={{ backgroundColor: preset.hex }} />
                          <span>{preset.label.split(' ')[0]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={24}
                  data-testid="create-character-name-input"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Enter unique hero name..."
                  className="min-h-[42px] flex-1 rounded-lg border border-slate-700 bg-[#080c12] px-3.5 text-sm text-white outline-none focus:border-[#f6d365]"
                />
                <button
                  type="submit"
                  data-testid="create-character-submit-btn"
                  disabled={busy}
                  className="min-h-[42px] rounded-lg bg-[#b8914c] px-6 font-display text-sm font-bold text-[#090c12] hover:bg-[#cca358] disabled:opacity-60"
                >
                  {busy ? 'Creating...' : 'Confirm Creation'}
                </button>
              </div>
            </form>
          )}

          {characters.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-8 text-center space-y-3">
              <p className="text-sm text-[#cbbda4]">You haven&apos;t created a character on this account yet.</p>
              <button
                type="button"
                onClick={() => setShowCreateForm(true)}
                className="rounded-lg bg-[#b8914c] px-5 py-2 font-display text-xs font-bold text-[#090c12]"
              >
                Create Your First Hero
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {characters.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-slate-800 bg-[#0e131d] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#c5a059]/45 bg-[#151d2b]">
                        <VocationGlyph vocation={c.vocation} className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onNavigate(`/characters/${encodeURIComponent(c.name)}`)}
                            className="truncate font-display text-base font-bold text-[#fff7e6] hover:text-[#f6d365] hover:underline"
                          >
                            {c.name}
                          </button>
                          {c.online && (
                            <span className="text-[11px] font-semibold text-emerald-400">Online</span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400">
                          Level {c.level} {getVocationDisplayName(c.vocation)} · {ZONES[c.zone]?.name || c.zone}
                        </div>
                        {c.guildName && (
                          <div className="text-[11px] text-[#c5a059] mt-0.5">
                            [{c.guildTag}] {c.guildName}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="text-right font-mono-num text-xs text-slate-400 shrink-0">
                      <div>{c.xp.toLocaleString()} XP</div>
                      <div>{c.achievementPoints} Ach. pts</div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
                    <div className="text-[11px] text-slate-500">
                      Last login: {formatShortDate(c.lastLoginAt)}
                    </div>
                    <div className="flex items-center gap-2">
                      {deleteConfirmId === c.id ? (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDeleteCharacter(c.id)}
                            className="rounded border border-red-500 bg-red-600/80 px-2.5 py-1.5 text-[11px] font-semibold text-white"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmId(null)}
                            className="rounded border border-slate-700 px-2.5 py-1.5 text-[11px] text-slate-300"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmId(c.id)}
                          aria-label={`Delete ${c.name}`}
                          className="rounded border border-slate-800 p-1.5 text-slate-400 hover:border-red-500/60 hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onNavigate(`/characters/${encodeURIComponent(c.name)}`)}
                        className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-[#d5cab6] hover:border-[#c5a059]"
                      >
                        Profile
                      </button>
                      <button
                        type="button"
                        data-testid={`play-char-${c.name}`}
                        onClick={() => onPlayCharacter(c.id)}
                        className="flex items-center gap-1 rounded-lg bg-[#b8914c] px-3.5 py-1.5 font-display text-xs font-bold text-[#090c12] hover:bg-[#cca358]"
                      >
                        <Play className="h-3 w-3" />
                        <span>Play</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Security & Email Verification */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Email Verification & Security Preferences */}
          <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-6 space-y-5">
            <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
              <MailCheck className="h-4 w-4 text-[#c5a059]" />
              <h3 className="font-display text-lg font-bold text-[#fff7e6]">Verification &amp; Security</h3>
            </div>

            {!account.emailVerified ? (
              <div className="space-y-3 rounded-lg border border-amber-500/35 bg-[#19150d] p-4">
                <p className="text-xs text-amber-200">
                  Verify your email address to secure account recovery and unlock full realm trust features.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRequestVerification()}
                    className="rounded-lg bg-amber-500/90 px-3.5 py-2 text-xs font-bold text-[#090c12]"
                  >
                    Send Verification Code
                  </button>
                </div>
                {verifyPreviewCode && (
                  <p className="font-mono-num text-xs text-emerald-300">
                    Code: {verifyPreviewCode}
                  </p>
                )}
                <form onSubmit={handleConfirmVerification} className="flex gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Enter 6-digit code"
                    value={verifyCodeInput}
                    onChange={(e) => setVerifyCodeInput(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-700 bg-[#080c12] px-3 py-1.5 text-xs text-white"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg border border-emerald-500/60 bg-emerald-950/60 px-3.5 py-1.5 text-xs font-semibold text-emerald-200"
                  >
                    Verify
                  </button>
                </form>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                <span>Your email ({account.email}) is verified.</span>
              </div>
            )}

            <div className="space-y-3 border-t border-slate-800 pt-4 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-semibold text-[#f0ece2]">Login Security Notifications</div>
                  <div className="text-slate-400">Record and monitor login IP addresses and timestamps</div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggleAlerts()}
                  className={`rounded-lg border px-3 py-1.5 font-semibold ${
                    account.security.loginAlerts
                      ? 'border-emerald-500/60 bg-emerald-950/50 text-emerald-300'
                      : 'border-slate-700 bg-[#121824] text-slate-400'
                  }`}
                >
                  {account.security.loginAlerts ? 'Enabled' : 'Disabled'}
                </button>
              </div>

              <div className="flex items-center justify-between pt-2">
                <div>
                  <div className="font-semibold text-[#f0ece2]">Google Sign-In Link</div>
                  <div className="text-slate-400">
                    {account.googleLinked ? 'Linked to your Google account' : 'Sign in with Google on Login page to link'}
                  </div>
                </div>
                <span className="font-semibold text-[#c5a059]">
                  {account.googleLinked ? 'Linked' : 'Not Linked'}
                </span>
              </div>
            </div>
          </div>

          {/* Password & Recovery Key Management */}
          <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-6 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
              <Shield className="h-4 w-4 text-[#c5a059]" />
              <h3 className="font-display text-lg font-bold text-[#fff7e6]">Password &amp; Recovery Key</h3>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-3">
              <div className="space-y-1">
                <label className="block text-xs text-slate-300" htmlFor="acct-cur-pw">
                  Current Password (leave blank only if Google-only account setting first password)
                </label>
                <input
                  id="acct-cur-pw"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-slate-700 bg-[#080c12] px-3 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs text-slate-300" htmlFor="acct-new-pw">
                  New Password (8+ characters)
                </label>
                <input
                  id="acct-new-pw"
                  type="password"
                  minLength={8}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-slate-700 bg-[#080c12] px-3 text-xs text-white"
                />
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-[#b8914c] px-4 py-2 text-xs font-bold text-[#090c12] hover:bg-[#cca358]"
                >
                  Update Password
                </button>
                <button
                  type="button"
                  onClick={() => void handleRotateRecoveryKey()}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-semibold text-[#d5cab6] hover:border-[#c5a059]"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Rotate Recovery Key</span>
                </button>
              </div>
            </form>

            {rotatedKey && (
              <div className="rounded-lg border border-[#f6d365]/50 bg-[#080c12] p-3 font-mono-num text-xs text-[#f6d365]">
                New Recovery Key: {rotatedKey}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
