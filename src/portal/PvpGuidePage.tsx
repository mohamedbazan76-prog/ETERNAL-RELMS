import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronRight,
  Clock,
  Lock,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Swords,
  Trophy,
} from 'lucide-react';
import { ITEMS, type ItemDef, type SkullTier } from '../shared/gameData';
import {
  PVP_ARENA_RULES,
  PVP_SAFE_ZONES,
  PVP_SKULL_RULES,
  PVP_TIMING_RULES,
  computeDeathLossEstimate,
} from '../shared/pvpGuide';
import { getBreadcrumbTrail } from '../shared/portalShowcase';
import type { ArenaMatchRecord, ArenaRatingRecord } from '../shared/commercialSystems';
import type { RealmSummary } from '../shared/portalTypes';
import { portalApi } from '../services/portalApi';
import { PORTAL_MEDIA } from './mediaLibrary';
import { ArtworkFrame } from './PortalArtwork';
import { ItemInspectModal, ItemPreviewImage } from './ItemPreview3D';

interface PvpGuidePageProps {
  summary: RealmSummary | null;
  onNavigate: (path: string) => void;
  onPlayNow: () => void;
}

const SkullBadgeGlyph: React.FC<{ tier: SkullTier }> = ({ tier }) => {
  const fill =
    tier === 'white'
      ? '#f8fafc'
      : tier === 'red'
      ? '#ef4444'
      : tier === 'black'
      ? '#1f2937'
      : '#64748b';
  const stroke =
    tier === 'white'
      ? '#475569'
      : tier === 'red'
      ? '#7f1d1d'
      : tier === 'black'
      ? '#a78bfa'
      : '#334155';
  const eyeFill =
    tier === 'black' ? '#c084fc' : tier === 'red' ? '#fef08a' : '#0f172a';

  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M12 2.5C7.3 2.5 4 5.9 4 10.2c0 2.7 1.2 4.8 3.2 6.1v2.9c0 .7.6 1.3 1.3 1.3h7c.7 0 1.3-.6 1.3-1.3v-2.9c2-1.3 3.2-3.4 3.2-6.1 0-4.3-3.3-7.7-8-7.7z"
        fill={fill}
        stroke={stroke}
        strokeWidth="1.6"
      />
      <circle cx="9.1" cy="10.4" r="1.9" fill={eyeFill} />
      <circle cx="14.9" cy="10.4" r="1.9" fill={eyeFill} />
      <path d="M12 12.6l-1.1 1.9h2.2L12 12.6z" fill={eyeFill} />
      <path
        d="M9.7 17.5v2.2M12 17.5v2.2M14.3 17.5v2.2"
        stroke={stroke}
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
};

export const PvpGuidePage: React.FC<PvpGuidePageProps> = ({
  summary,
  onNavigate,
  onPlayNow,
}) => {
  const [calcLevel, setCalcLevel] = useState(50);
  const [calcBlessings, setCalcBlessings] = useState(0);
  const [calcSkull, setCalcSkull] = useState<SkullTier>('none');
  const [calcAmulet, setCalcAmulet] = useState<
    'none' | 'amulet_of_safeguard' | 'amulet_of_loss'
  >('none');

  const [leaderboard, setLeaderboard] = useState<ArenaRatingRecord[]>([]);
  const [recentMatches, setRecentMatches] = useState<ArenaMatchRecord[]>([]);
  const [arenaLoading, setArenaLoading] = useState(true);
  const [arenaError, setArenaError] = useState<string | null>(null);
  const [inspectedItem, setInspectedItem] = useState<ItemDef | null>(null);

  useEffect(() => {
    let active = true;
    setArenaLoading(true);
    setArenaError(null);
    portalApi
      .getArenaLeaderboard()
      .then((res) => {
        if (!active) return;
        setLeaderboard(res.leaderboard || []);
        setRecentMatches(res.recentMatches || []);
      })
      .catch((err) => {
        if (!active) return;
        setArenaError(
          err instanceof Error ? err.message : 'Unable to load ranked arena standings.'
        );
      })
      .finally(() => {
        if (active) setArenaLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const estimate = useMemo(
    () =>
      computeDeathLossEstimate({
        level: calcLevel,
        blessings: calcBlessings,
        skull: calcSkull,
        amuletItemId: calcAmulet,
      }),
    [calcLevel, calcBlessings, calcSkull, calcAmulet]
  );

  const breadcrumbs = getBreadcrumbTrail('/pvp');
  const safeguardItem = ITEMS.amulet_of_safeguard;
  const aolItem = ITEMS.amulet_of_loss;

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="bg-[#080b11] text-[#f3efe6]">
      {/* Dramatic Hero Header */}
      <section className="relative overflow-hidden border-b border-slate-800/90">
        <div className="relative min-h-[380px] sm:min-h-[440px] w-full flex items-end">
          <div className="absolute inset-0">
            <ArtworkFrame
              src={PORTAL_MEDIA.pvpDuelPhoto.src}
              alt={PORTAL_MEDIA.pvpDuelPhoto.alt}
              mediaType="photo"
              priority
              aspectClass="h-full w-full"
              imgClassName="object-cover object-center"
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-[#080b11] via-[#080b11]/70 to-[#080b11]/30" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#080b11]/94 via-[#080b11]/62 to-transparent" />

          <div className="relative z-10 mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8 sm:py-14">
            <nav
              aria-label="Breadcrumb"
              className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400 pb-4"
            >
              {breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={`${crumb.label}-${idx}`}>
                  {idx > 0 && (
                    <ChevronRight className="h-3 w-3 text-slate-600" aria-hidden="true" />
                  )}
                  {crumb.path ? (
                    <button
                      type="button"
                      onClick={() => onNavigate(crumb.path!)}
                      className="hover:text-[#f6d365] transition-colors"
                    >
                      {crumb.label}
                    </button>
                  ) : (
                    <span className="text-[#c5a059] font-medium">{crumb.label}</span>
                  )}
                </React.Fragment>
              ))}
            </nav>

            <div className="max-w-2xl space-y-4">
              <p className="text-xs sm:text-sm font-medium text-[#d6c299]">
                {summary?.worldName || 'Eldoria'} Realm · {summary?.pvpMode || 'Open PvP'} ·
                Skulls, Protection Zones &amp; Ranked Arena
              </p>
              <h1
                className="font-display font-bold leading-[1.08] tracking-tight text-[#fff7e6]"
                style={{ fontSize: 'clamp(2rem, 4.2vw, 3.25rem)', textWrap: 'balance' }}
              >
                Open PvP Rules &amp; Survival Guide
              </h1>
              <p className="max-w-xl text-sm sm:text-base leading-relaxed text-[#d7d0c3]">
                Every city harbor is a Protection Zone; outside the walls, combat carries real risk. Learn skull durations, unjustified frag limits, amulet safeguards, death penalties, and ranked ELO arena standings.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => scrollToSection('death-calculator')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-gradient-to-b from-[#e6c16f] to-[#b4883b] px-5 py-2.5 font-display text-xs sm:text-sm font-bold text-[#0b0e14] shadow-lg transition-all hover:from-[#f0cd7e] hover:to-[#c59a4a] whitespace-nowrap shrink-0"
                >
                  <span>Death Loss Calculator</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('arena-standings')}
                  className="min-h-[44px] rounded-lg border border-[#c5a059]/45 bg-[#0e131e]/85 px-4 py-2 text-xs sm:text-sm font-semibold text-[#f6d365] transition-colors hover:bg-[#171f2e] whitespace-nowrap shrink-0"
                >
                  Ranked Arena Standings
                </button>
                <button
                  type="button"
                  onClick={onPlayNow}
                  className="min-h-[44px] rounded-lg border border-slate-600/80 bg-[#0b0f17]/80 px-4 py-2 text-xs sm:text-sm font-medium text-[#e5dcc9] transition-colors hover:border-[#c5a059]/50 hover:text-[#fff7e6] whitespace-nowrap shrink-0"
                >
                  Play in Browser
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Core Mechanics Strip */}
        <div className="bg-[#0b0f17] border-t border-slate-800/80">
          <div className="mx-auto grid max-w-7xl grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 lg:divide-x divide-slate-800/80 px-4 sm:px-6 lg:px-8">
            {PVP_TIMING_RULES.map((rule) => (
              <div key={rule.id} className="py-4 pr-4 lg:px-4 first:lg:pl-0 last:lg:pr-0">
                <div className="text-[11px] text-slate-400">{rule.label}</div>
                <div className="mt-1 font-mono-num text-lg font-semibold text-[#f6d365]">
                  {rule.value}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 space-y-16">
        {/* 01. Skull System & Frag Thresholds */}
        <section id="skull-system" className="scroll-mt-24 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-800 pb-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-[#c5a059]">Aggression &amp; Outlaw Standing</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#fff7e6]">
                01. Skull System &amp; Frag Limits
              </h2>
            </div>
            <p className="max-w-md text-xs sm:text-sm text-[#b7afa0]">
              Defending yourself against a skulled attacker never grants a skull or unjustified kill count.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {PVP_SKULL_RULES.map((rule) => (
              <article
                key={rule.tier}
                className="rounded-xl border border-slate-800 bg-[#0d121c] p-5 sm:p-6 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700/80 bg-[#080b11]">
                      <SkullBadgeGlyph tier={rule.tier} />
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-bold text-[#fff7e6]">
                        {rule.label}
                      </h3>
                      <p className="text-xs text-slate-400">{rule.trigger}</p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[11px] text-slate-400">Duration</div>
                    <div
                      className="font-mono-num text-sm font-semibold"
                      style={{ color: rule.colorHex }}
                    >
                      {rule.durationLabel}
                    </div>
                  </div>
                </div>

                <p className="text-sm leading-relaxed text-[#d5cab6]">{rule.summary}</p>

                <ul className="space-y-2 border-t border-slate-800/80 pt-3.5 text-xs text-slate-300">
                  {rule.effects.map((line) => (
                    <li key={line} className="leading-relaxed">
                      {line}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>

        {/* 02. Interactive Death Loss & Protection Calculator */}
        <section id="death-calculator" className="scroll-mt-24 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-800 pb-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-[#c5a059]">Plan Before You Hunt</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#fff7e6]">
                02. Death Penalty &amp; Protection Calculator
              </h2>
            </div>
            <p className="max-w-md text-xs sm:text-sm text-[#b7afa0]">
              Mirrors the live server formula for experience loss, skill drop, blessing reduction, and protective amulets.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Controls */}
            <div className="lg:col-span-6 rounded-xl border border-slate-800 bg-[#0d121c] p-5 sm:p-6 space-y-6">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="pvp-calc-level"
                    className="text-sm font-semibold text-[#f3efe6]"
                  >
                    Character Level
                  </label>
                  <span className="font-mono-num text-base font-bold text-[#f6d365]">
                    Lv. {estimate.level}
                  </span>
                </div>
                <input
                  id="pvp-calc-level"
                  type="range"
                  min={1}
                  max={200}
                  value={calcLevel}
                  onChange={(e) => setCalcLevel(Number(e.target.value))}
                  className="w-full accent-[#d6ae5d] cursor-pointer"
                />
                <div className="flex justify-between text-[11px] font-mono-num text-slate-400">
                  <span>Lv. 1</span>
                  <span>Lv. 50</span>
                  <span>Lv. 100</span>
                  <span>Lv. 150</span>
                  <span>Lv. 200</span>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="text-sm font-semibold text-[#f3efe6]">
                  Temple Blessings Carried
                </div>
                <div className="grid grid-cols-6 gap-2" role="group" aria-label="Temple Blessings">
                  {[0, 1, 2, 3, 4, 5].map((count) => {
                    const active = calcBlessings === count;
                    return (
                      <button
                        key={count}
                        type="button"
                        onClick={() => setCalcBlessings(count)}
                        className={`min-h-[42px] rounded-lg border font-mono-num text-sm font-semibold transition-colors ${
                          active
                            ? 'border-[#c5a059] bg-[#1e2636] text-[#f6d365]'
                            : 'border-slate-800 bg-[#080b11] text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        {count}
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-slate-400">
                  Each blessing lowers per-slot equipped item drop chance by 16% relative (from 10.0% down to 2.0% at 5 blessings).
                </p>
              </div>

              <div className="space-y-2.5">
                <div className="text-sm font-semibold text-[#f3efe6]">Equipped Amulet</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" role="group" aria-label="Equipped Amulet">
                  {[
                    { id: 'none' as const, label: 'None' },
                    { id: 'amulet_of_safeguard' as const, label: 'Safeguard' },
                    { id: 'amulet_of_loss' as const, label: 'Amulet of Loss' },
                  ].map((opt) => {
                    const active = calcAmulet === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setCalcAmulet(opt.id)}
                        className={`min-h-[42px] rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                          active
                            ? 'border-[#c5a059] bg-[#1e2636] text-[#f6d365]'
                            : 'border-slate-800 bg-[#080b11] text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="text-sm font-semibold text-[#f3efe6]">Current Skull State</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="group" aria-label="Skull State">
                  {PVP_SKULL_RULES.map((s) => {
                    const active = calcSkull === s.tier;
                    return (
                      <button
                        key={s.tier}
                        type="button"
                        onClick={() => setCalcSkull(s.tier)}
                        className={`min-h-[40px] rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'border-[#c5a059] bg-[#1e2636] text-[#fff7e6]'
                            : 'border-slate-800 bg-[#080b11] text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        {s.label}
                      </button>
                    );
                  })}
                </div>
                {(calcSkull === 'red' || calcSkull === 'black') && (
                  <p className="text-xs text-rose-300">
                    Active {calcSkull === 'red' ? 'Red' : 'Black'} Skull timers persist across death and respawn until their full duration expires.
                  </p>
                )}
              </div>
            </div>

            {/* Projected Outcome */}
            <div className="lg:col-span-6 rounded-xl border border-[#c5a059]/30 bg-[#0b1019] p-5 sm:p-6 flex flex-col justify-between gap-6">
              <div className="space-y-5">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <h3 className="font-display text-lg font-bold text-[#f6d365]">
                    Projected Death Outcome
                  </h3>
                  <span className="text-xs font-medium text-slate-300">
                    {estimate.amuletConsumed ? 'Gear Protected' : 'Gear At Risk'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs text-slate-400">Experience Lost (5%)</div>
                    <div className="mt-1 font-mono-num text-xl font-bold text-rose-300">
                      -{estimate.xpLost.toLocaleString()} XP
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400">
                      Post-death:{' '}
                      <span className="font-mono-num text-slate-200">
                        Lv. {estimate.projectedLevel}
                      </span>
                      {estimate.deLeveled ? ' (de-level)' : ' (level retained)'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">Skill Progress Loss</div>
                    <div className="mt-1 font-mono-num text-xl font-bold text-amber-300">
                      {estimate.skillLossPct}%
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400">
                      Applied across combat &amp; magic skills
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">Equip Drop / Slot</div>
                    <div className="mt-1 font-mono-num text-xl font-bold text-[#fff7e6]">
                      {estimate.equipDropChancePct.toFixed(1)}%
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400">
                      {estimate.amuletConsumed
                        ? 'Blocked by equipped amulet'
                        : `After ${estimate.blessingsUsed}/5 blessings`}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">Respawn State</div>
                    <div className="mt-1 font-mono-num text-xl font-bold text-emerald-300">
                      {estimate.respawnHp} HP
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400">
                      Eldoria Temple · 10s shield
                    </div>
                  </div>
                </div>

                <dl className="divide-y divide-slate-800/80 border-t border-slate-800/80 text-xs sm:text-sm">
                  <div className="flex items-center justify-between py-2.5 gap-3">
                    <dt className="text-slate-400">Backpack Items &amp; Carried Gold</dt>
                    <dd
                      className={`font-semibold ${
                        estimate.backpackDrops ? 'text-rose-300' : 'text-emerald-300'
                      }`}
                    >
                      {estimate.backpackDrops ? 'Drops to Corpse Bag' : '100% Kept'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5 gap-3">
                    <dt className="text-slate-400">Banked Gold Balance</dt>
                    <dd className="font-semibold text-emerald-300">Always Safe</dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5 gap-3">
                    <dt className="text-slate-400">Protective Amulet</dt>
                    <dd className="font-medium text-[#f3efe6] text-right">
                      {estimate.amuletLabel}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5 gap-3">
                    <dt className="text-slate-400">Corpse Loot Bag Duration</dt>
                    <dd className="font-mono-num font-medium text-[#f3efe6]">
                      {estimate.backpackDrops ? `${estimate.corpseBagMinutes} min` : 'No bag created'}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3 text-xs text-slate-400">
                <span>Note: Non-droppable quest items never enter the corpse bag.</span>
                <button
                  type="button"
                  onClick={() => onNavigate('/items?q=Amulet')}
                  className="font-semibold text-[#f6d365] hover:underline whitespace-nowrap"
                >
                  Inspect Amulets
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 03. Safeguards Comparison */}
        <section className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-800 pb-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-[#c5a059]">Protect Your Gear &amp; Gold</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#fff7e6]">
                03. Death Safeguards &amp; Amulets
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {safeguardItem && (
              <button
                type="button"
                onClick={() => setInspectedItem(safeguardItem)}
                className="rounded-xl border border-violet-400/50 hover:border-[#f6d365] bg-gradient-to-b from-[#111724] to-[#080b11] p-5 space-y-3 text-left transition-all"
              >
                <div className="flex items-center gap-4">
                  <div className="rounded-xl border border-violet-400/35 bg-[#080b11] p-2 shrink-0">
                    <ItemPreviewImage itemId={safeguardItem.id} size={76} showIdleEffect />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-bold text-[#fff7e6]">
                      {safeguardItem.name}
                    </h3>
                    <div className="text-xs text-[#f6d365] font-mono-num">
                      {safeguardItem.price?.toLocaleString()} gp · NPC Shop
                    </div>
                    <div className="text-[11px] text-[#c5a059] mt-1">Tap to inspect 3D</div>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-[#cbbda4]">
                  {safeguardItem.description}
                </p>
                <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-300 pt-1">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>Protects gear, backpack &amp; carried gold</span>
                </div>
              </button>
            )}

            {aolItem && (
              <button
                type="button"
                onClick={() => setInspectedItem(aolItem)}
                className="rounded-xl border border-sky-400/45 hover:border-[#f6d365] bg-gradient-to-b from-[#111724] to-[#080b11] p-5 space-y-3 text-left transition-all"
              >
                <div className="flex items-center gap-4">
                  <div className="rounded-xl border border-sky-400/35 bg-[#080b11] p-2 shrink-0">
                    <ItemPreviewImage itemId={aolItem.id} size={76} showIdleEffect />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-bold text-[#fff7e6]">
                      {aolItem.name}
                    </h3>
                    <div className="text-xs text-slate-400">Legacy / Loot Only</div>
                    <div className="text-[11px] text-[#c5a059] mt-1">Tap to inspect 3D</div>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-[#cbbda4]">
                  {aolItem.description} Blocked from NPC store sale; existing pendants remain fully active when worn.
                </p>
                <div className="flex items-center gap-1.5 text-xs font-medium text-sky-300 pt-1">
                  <Lock className="h-4 w-4 shrink-0" />
                  <span>Single-use death protection</span>
                </div>
              </button>
            )}

            <div className="rounded-xl border border-slate-800 bg-[#0d121c] p-5 space-y-3">
              <div className="flex items-center gap-3">
                <div className="flex h-[50px] w-[50px] items-center justify-center rounded-lg border border-slate-700/80 bg-[#080b11] shrink-0">
                  <Shield className="h-6 w-6 text-[#c5a059]" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-[#fff7e6]">
                    Temple Blessings
                  </h3>
                  <div className="text-xs text-slate-400 font-mono-num">Up to 5 stacks</div>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-[#cbbda4]">
                Reduces your per-slot equipped item drop chance by 16% relative per blessing (from 10.0% to 2.0% at 5 blessings). Deposit surplus gold at any city bank before venturing out.
              </p>
              <div className="flex items-center gap-1.5 text-xs font-medium text-amber-300 pt-1">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>Does not stop backpack or gold drops</span>
              </div>
            </div>
          </div>
        </section>

        {/* 04. Protection Zones & Safe Havens */}
        <section className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-800 pb-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-[#c5a059]">Shelter &amp; Staging Hubs</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#fff7e6]">
                04. Protection Zones &amp; Safe Havens
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/world')}
              className="self-start text-xs font-semibold text-[#f6d365] hover:underline whitespace-nowrap"
            >
              Inspect on World Atlas
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#0d121c]">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="border-b border-slate-800 bg-[#0a0f18] text-xs font-medium text-slate-400">
                <tr>
                  <th className="px-5 py-3">Location</th>
                  <th className="px-5 py-3">Region</th>
                  <th className="px-5 py-3">Floor</th>
                  <th className="px-5 py-3">Facilities &amp; PvP Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-xs sm:text-sm">
                {PVP_SAFE_ZONES.map((pz) => (
                  <tr key={pz.id} className="hover:bg-[#121926]/60 transition-colors">
                    <td className="px-5 py-3.5 font-semibold text-[#fff7e6] whitespace-nowrap">
                      {pz.name}
                    </td>
                    <td className="px-5 py-3.5 text-[#cbbda4] whitespace-nowrap">{pz.region}</td>
                    <td className="px-5 py-3.5 font-mono-num text-slate-300 whitespace-nowrap">
                      Floor {pz.floor}
                    </td>
                    <td className="px-5 py-3.5 text-slate-300">{pz.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="flex items-start gap-2 text-xs text-slate-400">
            <Clock className="h-4 w-4 text-[#c5a059] shrink-0 mt-0.5" />
            <span>
              Players with an active 60-second combat lock cannot rely on safe-zone shelter until their lock timer clears.
            </span>
          </p>
        </section>

        {/* 05. Ranked PvP Arena & Anti-Farm Rules */}
        <section id="arena-standings" className="scroll-mt-24 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-800 pb-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-[#c5a059]">Competitive Scrims</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#fff7e6]">
                05. Ranked PvP Arena &amp; Anti-Farm Guardrails
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/market')}
              className="self-start text-xs font-semibold text-[#f6d365] hover:underline whitespace-nowrap"
            >
              Open Market &amp; Arena Hub
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-800 bg-[#0d121c] p-4">
              <div className="text-xs text-slate-400">Starting Rating</div>
              <div className="mt-1 font-mono-num text-xl font-bold text-[#f6d365]">
                {PVP_ARENA_RULES.startingElo} ELO
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0d121c] p-4">
              <div className="text-xs text-slate-400">K-Factor Swing</div>
              <div className="mt-1 font-mono-num text-xl font-bold text-[#fff7e6]">
                K = {PVP_ARENA_RULES.kFactor}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0d121c] p-4">
              <div className="text-xs text-slate-400">Max Level Spread</div>
              <div className="mt-1 font-mono-num text-xl font-bold text-[#fff7e6]">
                {PVP_ARENA_RULES.maxLevelSpread} Levels
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0d121c] p-4">
              <div className="text-xs text-slate-400">Daily Pair Cap</div>
              <div className="mt-1 font-mono-num text-xl font-bold text-[#fff7e6]">
                {PVP_ARENA_RULES.dailyOpponentCap} / day
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-800 bg-[#0d121c] p-5 space-y-4">
              <div className="flex items-center gap-2 font-display text-base font-bold text-[#f6d365]">
                <Trophy className="h-4 w-4 shrink-0" />
                <span>Live Ranked ELO Standings</span>
              </div>

              {arenaLoading ? (
                <p className="py-6 text-xs text-slate-400">Loading ranked arena standings...</p>
              ) : arenaError ? (
                <p className="py-6 text-xs text-rose-300">{arenaError}</p>
              ) : leaderboard.length === 0 ? (
                <p className="py-6 text-xs text-slate-400">
                  No ranked arena matches have been recorded yet this season. Once matches conclude outside safe zones, ELO rankings appear here automatically.
                </p>
              ) : (
                <div className="divide-y divide-slate-800/80">
                  {leaderboard.slice(0, 10).map((entry, idx) => (
                    <div
                      key={entry.accountId}
                      className="flex items-center justify-between gap-3 py-2.5 text-xs sm:text-sm"
                    >
                      <div className="min-w-0 truncate">
                        <span className="font-mono-num font-bold text-[#f6d365] mr-2">
                          #{idx + 1}
                        </span>
                        <span className="font-semibold text-[#fff7e6]">
                          {entry.characterName}
                        </span>
                        <span className="ml-2 text-xs text-slate-400 capitalize">
                          Lv. {entry.level} {entry.vocation}
                        </span>
                      </div>
                      <div className="text-right shrink-0 font-mono-num">
                        <span className="font-semibold text-sky-300">{entry.elo} ELO</span>
                        <span className="ml-2 text-xs text-slate-400">
                          {entry.wins}W-{entry.losses}L
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0d121c] p-5 space-y-4">
              <div className="flex items-center gap-2 font-display text-base font-bold text-[#fff7e6]">
                <Swords className="h-4 w-4 text-[#c5a059] shrink-0" />
                <span>Recent Ranked Matches</span>
              </div>

              {arenaLoading ? (
                <p className="py-6 text-xs text-slate-400">Loading match history...</p>
              ) : arenaError ? (
                <p className="py-6 text-xs text-rose-300">Match history temporarily unavailable.</p>
              ) : recentMatches.length === 0 ? (
                <p className="py-6 text-xs text-slate-400">
                  Recent ranked scrim results will appear here after duels conclude within the 45-level spread and daily opponent cap.
                </p>
              ) : (
                <div className="divide-y divide-slate-800/80">
                  {recentMatches.slice(0, 10).map((match) => (
                    <div
                      key={match.id}
                      className="flex items-center justify-between gap-3 py-2.5 text-xs sm:text-sm"
                    >
                      <div className="min-w-0 truncate text-slate-300">
                        <strong className="text-emerald-300">{match.winnerName}</strong> defeated{' '}
                        <strong className="text-rose-300">{match.loserName}</strong>
                      </div>
                      <span className="font-mono-num text-xs font-semibold text-[#f6d365] shrink-0">
                        +{match.winnerEloDelta} ELO
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 rounded-xl border border-[#c5a059]/30 bg-[#0d121c] p-6 sm:p-8">
          <div className="space-y-1.5">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#fff7e6]">
              Ready to Step Outside the Citadel Walls?
            </h2>
            <p className="text-sm text-[#cbbda4]">
              Gear up in Eldoria, deposit extra gold in the bank, and choose your allies wisely.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onPlayNow}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-gradient-to-b from-[#e6c16f] to-[#b4883b] px-5 py-2.5 font-display text-xs sm:text-sm font-bold text-[#0b0e14] whitespace-nowrap"
            >
              <span>Enter the Realm</span>
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/guilds')}
              className="min-h-[44px] rounded-lg border border-slate-700 bg-[#080b11] px-4 py-2 text-xs sm:text-sm font-medium text-[#e5dcc9] hover:border-[#c5a059]/50 whitespace-nowrap"
            >
              Browse Guilds
            </button>
          </div>
        </section>
      </div>

      <ItemInspectModal
        item={inspectedItem}
        onClose={() => setInspectedItem(null)}
        onNavigate={onNavigate}
      />
    </div>
  );
};
