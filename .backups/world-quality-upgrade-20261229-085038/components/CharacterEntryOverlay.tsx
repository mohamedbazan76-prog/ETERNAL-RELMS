import React, { useEffect, useRef, useState } from 'react';
import { Flame, Leaf, Shield, Crosshair, LogIn, UserCheck, ChevronRight, ArrowLeft, Wifi, Zap } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  APPEARANCE_PRESETS,
  VOCATIONS,
  getDefaultAppearanceForVocation,
  type CharacterAppearance,
  type CharacterData,
  type CloakAccentId,
  type GraphicsQuality,
  type HairColorId,
  type SkinToneId,
  type VocationId,
} from '../shared/gameData';
import type { TransportMode } from '../shared/reconnectPolicy';
import type { AccountCharacterSummary } from '../shared/portalTypes';
import { PWAInstallButton } from './PWAInstallButton';

interface CharacterEntryOverlayProps {
  user: User | null;
  authLoading: boolean;
  savedCharacter: CharacterData | null;
  cloudCharacters?: CharacterData[];
  accountCharacters?: AccountCharacterSummary[];
  guestCharacters?: CharacterData[];
  initialVocation?: VocationId;
  onGoogleSignIn: () => Promise<void>;
  onEmailSignIn?: (email: string, pass: string) => Promise<void>;
  onEmailSignUp?: (email: string, pass: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onPreviewVocation: (
    vocation: VocationId,
    appearance?: CharacterAppearance,
    equipment?: Partial<CharacterData['equipment']>
  ) => void;
  onEnterWorld: (
    name: string,
    vocation: VocationId,
    useSaved: boolean,
    appearance?: CharacterAppearance
  ) => void;
  onSelectAccountCharacter?: (charId: string) => void;
  onSelectGuestCharacter?: (charId: string) => void;
  onBackToWebsite?: () => void;
  onOpenConnectionTest?: () => void;
  graphicsQuality?: GraphicsQuality;
  onEnableLowGraphics?: () => void;
  rtMode?: TransportMode;
  authError: string | null;
}

const VOC_LIST: VocationId[] = ['knight', 'sorcerer', 'druid', 'paladin'];

function VocationIcon({ id, active }: { id: VocationId; active: boolean }) {
  const cls = active ? 'h-4 w-4 sm:h-5 sm:w-5' : 'h-4 w-4 opacity-80';
  if (id === 'knight') return <Shield className={`${cls} text-amber-300`} />;
  if (id === 'sorcerer') return <Flame className={`${cls} text-orange-400`} />;
  if (id === 'druid') return <Leaf className={`${cls} text-emerald-400`} />;
  return <Crosshair className={`${cls} text-yellow-300`} />;
}

export const CharacterEntryOverlay: React.FC<CharacterEntryOverlayProps> = ({
  user,
  authLoading,
  savedCharacter,
  cloudCharacters = [],
  accountCharacters = [],
  guestCharacters = [],
  initialVocation,
  onGoogleSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onSignOut,
  onPreviewVocation,
  onEnterWorld,
  onSelectAccountCharacter,
  onSelectGuestCharacter,
  onBackToWebsite,
  onOpenConnectionTest,
  graphicsQuality,
  onEnableLowGraphics,
  rtMode,
  authError,
}) => {
  const mergedCharacters = React.useMemo<AccountCharacterSummary[]>(() => {
    const byId = new Map<string, AccountCharacterSummary>();
    for (const ac of accountCharacters) {
      byId.set(ac.id, ac);
    }
    for (const cc of cloudCharacters) {
      const prev = byId.get(cc.id);
      if (!prev || cc.level > prev.level || (cc.level === prev.level && cc.xp > prev.xp)) {
        byId.set(cc.id, {
          id: cc.id,
          name: cc.name,
          vocation: cc.vocation,
          level: cc.level,
          xp: cc.xp,
          zone: cc.zone,
          floor: cc.floor ?? prev?.floor,
          guildId: cc.guildId || prev?.guildId || '',
          guildTag: cc.guildTag ?? prev?.guildTag,
          guildName: prev?.guildName,
          online: prev?.online ?? false,
          appearance: cc.appearance ?? prev?.appearance,
          createdAt: prev?.createdAt ?? 0,
          lastLoginAt: prev?.lastLoginAt ?? 0,
          achievementsCount: prev?.achievementsCount ?? 0,
          achievementPoints: prev?.achievementPoints ?? 0,
          fistLevel: prev?.fistLevel ?? 10,
          deaths: prev?.deaths,
        });
      }
    }
    return Array.from(byId.values()).sort((a, b) => b.level - a.level || b.xp - a.xp);
  }, [accountCharacters, cloudCharacters]);

  const [selectedVoc, setSelectedVoc] = useState<VocationId>(
    initialVocation || savedCharacter?.vocation || 'knight'
  );
  const [appearance, setAppearance] = useState<CharacterAppearance>(() =>
    getDefaultAppearanceForVocation(initialVocation || savedCharacter?.vocation || 'knight')
  );
  const [customAppearance, setCustomAppearance] = useState(false);
  const [previewEquipment, setPreviewEquipment] = useState<Partial<CharacterData['equipment']> | undefined>(
    savedCharacter?.equipment
  );
  const [name, setName] = useState<string>(
    savedCharacter?.name || user?.displayName?.split(' ')[0] || 'Aldric'
  );
  const nameEditedRef = useRef(false);
  const [busySignIn, setBusySignIn] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [passInput, setPassInput] = useState('');
  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [emailBusy, setEmailBusy] = useState(false);

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput.trim() || !passInput) return;
    setEmailBusy(true);
    try {
      if (isRegisterMode && onEmailSignUp) {
        await onEmailSignUp(emailInput.trim(), passInput);
      } else if (!isRegisterMode && onEmailSignIn) {
        await onEmailSignIn(emailInput.trim(), passInput);
      }
      setShowEmailModal(false);
    } catch {
      // handled by authError
    } finally {
      setEmailBusy(false);
    }
  };

  const activeVoc = VOCATIONS[selectedVoc];

  useEffect(() => {
    if (!savedCharacter) return;
    if (!nameEditedRef.current) {
      setName(savedCharacter.name);
    }
    if (!initialVocation && !customAppearance) {
      setSelectedVoc(savedCharacter.vocation);
      setAppearance(
        savedCharacter.appearance || getDefaultAppearanceForVocation(savedCharacter.vocation)
      );
      setPreviewEquipment(savedCharacter.equipment);
    }
  }, [savedCharacter, initialVocation, customAppearance]);

  useEffect(() => {
    if (initialVocation) {
      setSelectedVoc(initialVocation);
      setPreviewEquipment(undefined);
      if (!customAppearance) {
        setAppearance(getDefaultAppearanceForVocation(initialVocation));
      }
    }
  }, [initialVocation, customAppearance]);

  useEffect(() => {
    onPreviewVocation(selectedVoc, appearance, previewEquipment);
  }, [selectedVoc, appearance, previewEquipment, onPreviewVocation]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || showEmailModal) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      e.preventDefault();
      if (mergedCharacters.length > 0 && onSelectAccountCharacter) {
        onSelectAccountCharacter(mergedCharacters[0].id);
      } else if (!user && guestCharacters.length > 0 && onSelectGuestCharacter) {
        onSelectGuestCharacter(guestCharacters[0].id);
      } else if (user && savedCharacter) {
        onEnterWorld(savedCharacter.name, savedCharacter.vocation, true, savedCharacter.appearance);
      } else {
        onEnterWorld(name.trim() || 'Adventurer', selectedVoc, false, appearance);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    showEmailModal,
    mergedCharacters,
    onSelectAccountCharacter,
    guestCharacters,
    onSelectGuestCharacter,
    user,
    savedCharacter,
    name,
    selectedVoc,
    appearance,
    onEnterWorld,
  ]);

  const handleSelectVoc = (vid: VocationId) => {
    const nextApp = customAppearance ? appearance : getDefaultAppearanceForVocation(vid);
    setSelectedVoc(vid);
    setPreviewEquipment(undefined);
    if (!customAppearance) {
      setAppearance(nextApp);
    }
    onPreviewVocation(vid, nextApp, undefined);
  };

  const handleAppearancePatch = (patch: Partial<CharacterAppearance>) => {
    setCustomAppearance(true);
    setAppearance((prev) => ({ ...prev, ...patch }));
  };

  const handleSignIn = async () => {
    setBusySignIn(true);
    try {
      await onGoogleSignIn();
    } finally {
      setBusySignIn(false);
    }
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex flex-col justify-between">
      {/* Subtle top atmospheric scrim for title legibility */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[#070a10]/85 via-[#070a10]/35 to-transparent" />
      {/* Subtle bottom atmospheric scrim for docked character panel */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-[#06090f]/95 via-[#06090f]/55 to-transparent" />

      {/* TOP BAR: Title Crest (Left) & Cloud Account / Install (Right) */}
      <header className="relative z-10 flex items-start justify-between gap-2 px-4 pt-4 sm:px-7 sm:pt-6 pt-safe">
        <div className="pointer-events-auto">
          <div className="flex items-center gap-2.5">
            <span className="h-6 w-[3px] bg-gradient-to-b from-[#f6d365] via-[#c5a059] to-transparent" />
            <div>
              <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-wider text-[#f6d365] drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
                Eternal Realms
              </h1>
              <p className="text-[10.5px] sm:text-xs uppercase tracking-[0.22em] text-[#d6ccb8]/85 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                Eldoria Citadel
              </p>
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
          {onOpenConnectionTest && (
            <button
              type="button"
              data-testid="entry-conn-test-btn"
              onClick={onOpenConnectionTest}
              title="Test Wi-Fi, Ping & HTTP Fallback"
              className="flex min-h-[38px] items-center gap-1.5 rounded-lg border border-sky-500/40 bg-[#0b1320]/90 px-2.5 text-xs font-medium text-sky-200 shadow-lg transition-colors hover:border-[#c5a059]/70 hover:text-[#f6d365]"
            >
              <Wifi className="h-3.5 w-3.5 text-sky-300" />
              <span className="hidden sm:inline">
                {rtMode === 'http_fallback' ? 'Wi-Fi Fallback' : 'Conn Test'}
              </span>
            </button>
          )}
          {onEnableLowGraphics && (
            <button
              type="button"
              data-testid="entry-low-graphics-btn"
              onClick={onEnableLowGraphics}
              title="Enable Low Graphics & Data-Saver Mode"
              className={`flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium shadow-lg transition-colors ${
                graphicsQuality === 'low'
                  ? 'border-emerald-500/60 bg-emerald-950/85 text-emerald-200'
                  : 'border-slate-700/80 bg-[#0b1018]/90 text-slate-200 hover:border-[#c5a059]/70 hover:text-[#f6d365]'
              }`}
            >
              <Zap className="h-3.5 w-3.5 text-amber-300" />
              <span className="hidden sm:inline">
                {graphicsQuality === 'low' ? 'Low GFX: On' : 'Low GFX'}
              </span>
            </button>
          )}
          {onBackToWebsite && (
            <button
              type="button"
              data-testid="back-to-website-btn"
              onClick={onBackToWebsite}
              className="flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0b1018]/90 px-3 text-xs font-medium text-slate-200 shadow-lg transition-colors hover:border-[#c5a059]/70 hover:text-[#f6d365]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Portal</span>
            </button>
          )}
          <PWAInstallButton compact />
          {authLoading ? (
            <span className="rounded-lg border border-[#c5a059]/30 bg-[#0b1018]/90 px-3 py-2 text-[11px] text-slate-300">
              Checking account...
            </span>
          ) : user ? (
            <div className="flex items-center gap-2 rounded-lg border border-[#c5a059]/35 bg-[#0b1018]/92 px-2.5 py-1.5 shadow-lg">
              <UserCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              <span className="hidden sm:inline max-w-[140px] truncate text-xs text-slate-200">
                {user.displayName || user.email}
              </span>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="rounded border border-slate-600/80 px-2 py-1 text-[11px] font-medium text-slate-300 hover:border-[#c5a059]/60 hover:text-white"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={busySignIn}
                onClick={() => void handleSignIn()}
                className="flex min-h-[38px] items-center gap-1 rounded-lg border border-[#c5a059]/50 bg-[#0d131d]/92 px-2.5 sm:px-3 text-[11px] sm:text-xs font-semibold text-[#f0e6d2] shadow-lg transition-colors hover:border-[#f6d365] hover:bg-[#172030] disabled:opacity-60 whitespace-nowrap"
              >
                <LogIn className="h-3.5 w-3.5 text-[#f6d365] shrink-0" />
                <span>{busySignIn ? 'Signing in...' : 'Google'}</span>
              </button>
              {(onEmailSignIn || onEmailSignUp) && (
                <button
                  type="button"
                  onClick={() => setShowEmailModal(true)}
                  className="flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-700 bg-[#0b1018]/90 px-2.5 sm:px-3 text-[11px] sm:text-xs font-semibold text-slate-200 shadow-lg hover:border-[#c5a059] whitespace-nowrap"
                >
                  <span>Email</span>
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      {/* CENTER: Unobstructed 3D Hero Stage (user can drag to orbit preview) */}
      <div className="relative z-10 flex-1" />

      {/* BOTTOM DOCK: Compact Full-Screen MMORPG Character Selection Bar */}
      <section className="relative z-10 w-full px-3 pb-3 sm:px-6 sm:pb-6 pb-safe">
        <div className="pointer-events-auto mx-auto w-full max-w-3xl rounded-xl border border-[#c5a059]/45 bg-[#0b0f17]/92 p-3 sm:p-4 shadow-[0_14px_40px_rgba(0,0,0,0.85)]">
          {authError && (
            <p className="mb-2 text-xs text-red-400">{authError}</p>
          )}

          {/* Account Characters Quick-Launch Strip */}
          {mergedCharacters.length > 0 && onSelectAccountCharacter && (
            <div className="mb-3 space-y-1.5">
              <div className="text-[11px] font-semibold text-[#cbbda4]">Your Account Characters</div>
              <div className="flex flex-wrap gap-2">
                {mergedCharacters.map((ac) => {
                  const cloudMatch = cloudCharacters.find((cc) => cc.id === ac.id);
                  return (
                    <button
                      key={ac.id}
                      type="button"
                      data-testid={`account-char-${ac.id}`}
                      onMouseEnter={() => {
                        setSelectedVoc(ac.vocation);
                        if (ac.appearance) setAppearance(ac.appearance);
                        setPreviewEquipment(cloudMatch?.equipment);
                      }}
                      onFocus={() => {
                        setSelectedVoc(ac.vocation);
                        if (ac.appearance) setAppearance(ac.appearance);
                        setPreviewEquipment(cloudMatch?.equipment);
                      }}
                      onClick={() => onSelectAccountCharacter(ac.id)}
                      className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-[#0e201a] px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:border-emerald-400 hover:bg-[#143026]"
                    >
                      <VocationIcon id={ac.vocation} active />
                      <span>{ac.name}</span>
                      <span className="font-mono-num text-[10px] text-emerald-300/80">Lv.{ac.level}</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Saved Guest Heroes Quick-Launch Strip (kept across Switch Hero & restarts) */}
          {!user && mergedCharacters.length === 0 && guestCharacters.length > 0 && onSelectGuestCharacter && (
            <div className="mb-3 space-y-1.5">
              <div className="text-[11px] font-semibold text-amber-200/90">Your Saved Guest Heroes</div>
              <div className="flex flex-wrap gap-2">
                {guestCharacters.map((gc) => (
                  <button
                    key={gc.id}
                    type="button"
                    data-testid={`guest-char-${gc.id}`}
                    onMouseEnter={() => {
                      setSelectedVoc(gc.vocation);
                      if (gc.appearance) setAppearance(gc.appearance);
                      setPreviewEquipment(gc.equipment);
                    }}
                    onFocus={() => {
                      setSelectedVoc(gc.vocation);
                      if (gc.appearance) setAppearance(gc.appearance);
                      setPreviewEquipment(gc.equipment);
                    }}
                    onClick={() => onSelectGuestCharacter(gc.id)}
                    className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-[#1f1a10] px-3 py-1.5 text-xs font-semibold text-amber-100 hover:border-amber-400 hover:bg-[#2b2314]"
                  >
                    <VocationIcon id={gc.vocation} active />
                    <span>{gc.name}</span>
                    <span className="font-mono-num text-[10px] text-amber-300/85">Lv.{gc.level}</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Optional Resume Cloud Hero Strip */}
          {user && savedCharacter && mergedCharacters.length === 0 && (
            <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-[#0e201a] px-3 py-2">
              <div className="min-w-0">
                <div className="truncate font-display text-sm font-bold text-emerald-200">
                  {savedCharacter.name}
                </div>
                <div className="font-mono-num text-[11px] text-emerald-300/85">
                  Lv.{savedCharacter.level} {VOCATIONS[savedCharacter.vocation].name} · {savedCharacter.gold} gp
                </div>
              </div>
              <button
                type="button"
                onClick={() => onEnterWorld(savedCharacter.name, savedCharacter.vocation, true, savedCharacter.appearance)}
                className="flex min-h-[38px] items-center gap-1 rounded-lg bg-emerald-500 px-3.5 text-xs font-bold text-[#05140e] hover:bg-emerald-400 whitespace-nowrap"
              >
                <span>Resume Hero</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Vocation Selector Strip (Live 3D Hero Preview) */}
          <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
            {VOC_LIST.map((vid) => {
              const v = VOCATIONS[vid];
              const active = selectedVoc === vid;
              return (
                <button
                  key={vid}
                  type="button"
                  data-testid={`voc-${vid}`}
                  onClick={() => handleSelectVoc(vid)}
                  className={`flex flex-col sm:flex-row items-center sm:items-center justify-center sm:justify-start gap-1 sm:gap-2.5 rounded-lg border px-2 py-2 sm:px-3 sm:py-2.5 text-center sm:text-left outline-none focus-visible:ring-1 focus-visible:ring-[#f6d365] transition-colors ${
                    active
                      ? 'border-[#f6d365] bg-[#1b2230] text-[#fff8e7] shadow-[inset_0_0_12px_rgba(246,211,101,0.16)]'
                      : 'border-slate-700/75 bg-[#111722] text-slate-300 hover:border-[#c5a059]/60 hover:text-white'
                  }`}
                >
                  <VocationIcon id={vid} active={active} />
                  <div className="min-w-0">
                    <div className="truncate font-display text-[11px] sm:text-sm font-bold leading-tight">
                      {v.name}
                    </div>
                    <div className="hidden sm:block font-mono-num text-[10px] text-slate-400">
                      HP {v.baseHp} · MP {v.baseMp}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Concise Vocation Lore + Appearance Swatches */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-[#cbbda4]">
            <p className="truncate max-w-full">{activeVoc.description}</p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 w-full sm:w-auto">
              <div className="flex items-center gap-1" aria-label="Skin tone">
                <span className="text-[10px] uppercase tracking-wider text-slate-400">Skin</span>
                {(Object.keys(APPEARANCE_PRESETS.skinTone) as SkinToneId[]).map((sid) => {
                  const p = APPEARANCE_PRESETS.skinTone[sid];
                  return (
                    <button
                      key={sid}
                      type="button"
                      title={p.label}
                      aria-label={`Skin tone ${p.label}`}
                      onClick={() => handleAppearancePatch({ skinTone: sid })}
                      className={`h-4 w-4 rounded-full border transition-transform ${
                        appearance.skinTone === sid
                          ? 'scale-110 border-[#f6d365] ring-1 ring-[#f6d365]'
                          : 'border-slate-600 opacity-80 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: p.hex }}
                    />
                  );
                })}
              </div>
              <div className="flex items-center gap-1" aria-label="Hair color">
                <span className="text-[10px] uppercase tracking-wider text-slate-400">Hair</span>
                {(Object.keys(APPEARANCE_PRESETS.hairColor) as HairColorId[]).map((hid) => {
                  const p = APPEARANCE_PRESETS.hairColor[hid];
                  return (
                    <button
                      key={hid}
                      type="button"
                      title={p.label}
                      aria-label={`Hair color ${p.label}`}
                      onClick={() => handleAppearancePatch({ hairColor: hid })}
                      className={`h-4 w-4 rounded-full border transition-transform ${
                        appearance.hairColor === hid
                          ? 'scale-110 border-[#f6d365] ring-1 ring-[#f6d365]'
                          : 'border-slate-600 opacity-80 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: p.hex }}
                    />
                  );
                })}
              </div>
              <div className="flex items-center gap-1" aria-label="Cloak trim">
                <span className="text-[10px] uppercase tracking-wider text-slate-400">Cloak</span>
                {(Object.keys(APPEARANCE_PRESETS.cloakAccent) as CloakAccentId[]).map((cid) => {
                  const p = APPEARANCE_PRESETS.cloakAccent[cid];
                  return (
                    <button
                      key={cid}
                      type="button"
                      title={p.label}
                      aria-label={`Cloak trim ${p.label}`}
                      onClick={() => handleAppearancePatch({ cloakAccent: cid })}
                      className={`h-4 w-4 rounded-full border transition-transform ${
                        appearance.cloakAccent === cid
                          ? 'scale-110 border-[#f6d365] ring-1 ring-[#f6d365]'
                          : 'border-slate-600 opacity-80 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: p.hex }}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {/* Hero Name Input + Enter Realm CTA */}
          <div className="mt-2.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1">
              <label className="sr-only" htmlFor="hero-name">
                Hero Name
              </label>
              <input
                id="hero-name"
                type="text"
                maxLength={24}
                value={name}
                onChange={(e) => {
                  nameEditedRef.current = true;
                  setName(e.target.value);
                }}
                placeholder="Hero name..."
                className="min-h-[44px] w-full rounded-lg border border-[#c5a059]/35 bg-[#070b11] px-3.5 text-sm font-medium text-[#f5efe2] outline-none placeholder:text-slate-500 focus:border-[#f6d365]"
              />
            </div>

            <button
              type="button"
              data-start="true"
              data-testid="enter-world-btn"
              onClick={() => onEnterWorld(name.trim() || 'Adventurer', selectedVoc, false, appearance)}
              className="flex min-h-[44px] sm:min-w-[210px] items-center justify-center gap-1.5 rounded-lg bg-gradient-to-b from-[#e4be6d] to-[#b4893d] px-5 font-display text-sm font-bold tracking-wide text-[#0b0e14] shadow-lg transition-all hover:from-[#f0cd7e] hover:to-[#c59a4a] active:scale-[0.98]"
            >
              <span>
                {(user && savedCharacter) || mergedCharacters.length > 0 || (!user && guestCharacters.length > 0)
                  ? 'Create New Hero'
                  : 'Enter Eldoria'}
              </span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          {!user && mergedCharacters.length === 0 && !authLoading && (
            <p className="mt-2 text-[11px] text-amber-200/85">
              Guest heroes are saved on the server and remain selectable in this browser. Sign in or create an account to sync across devices and appear on public rankings and guilds.
            </p>
          )}
        </div>
      </section>

      {/* Email Sign-In / Register Modal Dialog */}
      {showEmailModal && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-[#c5a059]/50 bg-[#0e131d] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-display text-lg font-bold text-[#f6d365]">
                {isRegisterMode ? 'Create Account with Email' : 'Email Sign-In'}
              </h3>
              <button
                type="button"
                onClick={() => setShowEmailModal(false)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>
            {authError && (
              <div className="rounded-lg border border-red-500/50 bg-red-950/40 px-3 py-2 text-xs text-red-200">
                {authError}
              </div>
            )}
            <form onSubmit={handleEmailSubmit} className="space-y-4">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-300">Email Address</label>
                <input
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="adventurer@example.com"
                  className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-[#0b0f17] px-3 text-xs text-white outline-none focus:border-[#f6d365]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-300">Password (6+ chars)</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={passInput}
                  onChange={(e) => setPassInput(e.target.value)}
                  className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-[#0b0f17] px-3 text-xs text-white outline-none focus:border-[#f6d365]"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={emailBusy}
                  className="flex-1 min-h-[40px] rounded-lg bg-[#b8914c] font-display text-xs font-bold text-[#090c12] hover:bg-[#cca358] disabled:opacity-60"
                >
                  {emailBusy ? 'Processing...' : isRegisterMode ? 'Register & Sign In' : 'Sign In'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsRegisterMode(!isRegisterMode)}
                  className="min-h-[40px] rounded-lg border border-slate-700 px-3 text-xs text-slate-300 hover:border-slate-500"
                >
                  {isRegisterMode ? 'Have account? Sign In' : 'New? Register'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

