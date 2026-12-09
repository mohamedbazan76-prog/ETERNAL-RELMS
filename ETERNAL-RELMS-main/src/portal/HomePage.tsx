import React, { useEffect, useState } from 'react';
import { ChevronRight, Shield, Trophy, Users } from 'lucide-react';
import {
  ITEMS,
  MONSTER_TEMPLATES,
  QUESTS,
  SPELLS,
  VOCATIONS,
  ZONES,
  type VocationId,
} from '../shared/gameData';
import { FLOOR_IDS, GRID_HEIGHT, GRID_WIDTH } from '../shared/worldGrid';
import type {
  HighscoreEntry,
  PortalGuild,
  PublicAccount,
  RealmSummary,
} from '../shared/portalTypes';
import { portalApi } from '../services/portalApi';
import { formatShortDate, VocationGlyph } from './portalHelpers';
import { PWAInstallButton } from '../components/PWAInstallButton';
import heroBannerImg from '../assets/images/eternal_citadel_hero_1795712941155.jpg';
import vocationsArtImg from '../assets/images/eldoria_vocations_art_1795712943409.jpg';
import dungeonLootImg from '../assets/images/embercrag_loot_art_1795712942415.jpg';
import aetherportArtImg from '../assets/images/aetherport_harbor_art_1796810814619.jpg';
import darkwoodArtImg from '../assets/images/darkwood_frontier_art_1796810815240.jpg';

interface HomePageProps {
  summary: RealmSummary | null;
  account: PublicAccount | null;
  onNavigate: (path: string) => void;
  onLaunchGame: (vocation?: VocationId) => void;
}

const VOCATION_ORDER: VocationId[] = ['knight', 'sorcerer', 'druid', 'paladin'];

const REALM_SHOWCASE_ZONES = [
  {
    id: 'aetherport' as const,
    subtitle: 'Surface 0 · Maritime Showcase City · Protection Zone',
    detail: 'Grand limestone piers, moored galleons, dock cranes, azure cathedral spire, lively marketplace, and royal guildhall.',
  },
  {
    id: 'darkwood_forest' as const,
    subtitle: 'Surface 0 · Frontier Wilds · Lv. 50–60+',
    detail: 'Dense gnarled canopy hiding Oathbreaker Bastion and the Ironcrown Warlord camp beyond Aetherport.',
  },
  {
    id: 'port_solis' as const,
    subtitle: 'Surface 0 · Sea Voyage Gateway · Safe Harbor',
    detail: 'Coastal stone docks linking Eldoria West Harbor to Coral Shores, Corsair Cove, and Charybdis Trench.',
  },
  {
    id: 'underworld_caves' as const,
    subtitle: `Underground -1 to -3 · ${FLOOR_IDS.length} World Floors`,
    detail: 'Escalating subterranean tunnels beneath Embercrag Cavern, Venomfang Hive, and Ashen Necropolis crypts.',
  },
];

export const HomePage: React.FC<HomePageProps> = ({
  summary,
  account,
  onNavigate,
  onLaunchGame,
}) => {
  const [selectedVoc, setSelectedVoc] = useState<VocationId>('knight');
  const [topPlayers, setTopPlayers] = useState<HighscoreEntry[]>([]);
  const [topGuilds, setTopGuilds] = useState<PortalGuild[]>([]);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [vocImgFailed, setVocImgFailed] = useState(false);
  const [aetherImgFailed, setAetherImgFailed] = useState(false);
  const [darkwoodImgFailed, setDarkwoodImgFailed] = useState(false);
  const [lootImgFailed, setLootImgFailed] = useState(false);

  useEffect(() => {
    let active = true;
    portalApi
      .getHighscores({ category: 'experience', page: 1, pageSize: 5 })
      .then((res) => {
        if (active) setTopPlayers(res.entries || []);
      })
      .catch(() => {});
    portalApi
      .listGuilds()
      .then((res) => {
        if (active) setTopGuilds((res.guilds || []).slice(0, 4));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const activeVoc = VOCATIONS[selectedVoc];
  const starterWeaponName = ITEMS[activeVoc.startingWeapon]?.name || activeVoc.startingWeapon;
  const starterArmorName = ITEMS[activeVoc.startingArmor]?.name || activeVoc.startingArmor;
  const itemCount = Object.keys(ITEMS).length;
  const monsterCount = Object.keys(MONSTER_TEMPLATES).length;
  const zoneCount = Object.keys(ZONES).length;
  const questCount = QUESTS.length;

  return (
    <div>
      {/* Hero Banner */}
      <section className="relative overflow-hidden border-b border-slate-800/90">
        <div className="relative min-h-[470px] sm:min-h-[540px] w-full flex items-end">
          {!heroImgFailed ? (
            <img
              src={heroBannerImg}
              alt="Eldoria Citadel overlooking pine forests at dusk"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-[#1b2232] via-[#0d121c] to-[#090c12]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#090c12] via-[#090c12]/70 to-[#090c12]/30" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#090c12]/90 via-[#090c12]/45 to-transparent" />

          <div className="relative z-10 mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8 sm:py-16">
            <div className="max-w-2xl space-y-5">
              <p className="text-xs sm:text-sm font-medium text-[#d6c299]">
                {summary?.worldName || 'Eldoria'} Realm · {summary?.pvpMode || 'Open PvP'} · {summary?.xpRate ?? 1}x Experience
              </p>
              <h1
                className="font-display font-bold leading-[1.08] tracking-tight text-[#fff7e6]"
                style={{ fontSize: 'clamp(2.2rem, 4.5vw, 3.6rem)', textWrap: 'balance' }}
              >
                Classic Risk. Living 3D Realm.
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-[#d7d0c3]">
                Voyage from Eldoria Citadel across the Azure Sea to Port Solis, Aetherport Maritime City, Darkwood Forest, and multi-floor subterranean caverns. Built with real-time WebSocket combat and a customizable desktop &amp; mobile HUD.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <button
                  type="button"
                  data-testid="website-play-btn"
                  onClick={() => onLaunchGame()}
                  className="flex min-h-[46px] items-center gap-2 rounded-lg bg-gradient-to-b from-[#e4be6d] to-[#b4893d] px-6 py-2.5 font-display text-sm font-bold text-[#0b0e14] shadow-lg transition-all hover:from-[#f0cd7e] hover:to-[#c59a4a] whitespace-nowrap shrink-0"
                >
                  <span>Play in Browser</span>
                  <ChevronRight className="h-4 w-4" />
                </button>

                {account ? (
                  <button
                    type="button"
                    onClick={() => onNavigate('/account')}
                    className="min-h-[44px] rounded-lg border border-[#c5a059]/45 bg-[#0e131e]/85 px-4 py-2 text-sm font-semibold text-[#f6d365] hover:bg-[#171f2e] whitespace-nowrap shrink-0"
                  >
                    Account Management
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate('/register')}
                    className="min-h-[44px] rounded-lg border border-[#c5a059]/45 bg-[#0e131e]/85 px-4 py-2 text-sm font-semibold text-[#f6d365] hover:bg-[#171f2e] whitespace-nowrap shrink-0"
                  >
                    Create Account
                  </button>
                )}

                <PWAInstallButton compact />
              </div>
            </div>
          </div>
        </div>

        {/* Live Server Stats Strip */}
        <div className="bg-[#0d1118] border-t border-slate-800/80">
          <div className="mx-auto grid max-w-7xl grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-800/80 px-4 sm:px-6 lg:px-8">
            <div className="py-4 lg:pr-6">
              <div className="text-xs text-slate-400">Adventurers Online</div>
              <div className="mt-1 font-mono-num text-xl font-semibold text-[#f6d365]">
                {summary ? summary.playersOnline : '—'}
              </div>
            </div>
            <div className="py-4 pl-4 lg:px-6">
              <div className="text-xs text-slate-400">Registered Heroes</div>
              <div className="mt-1 font-mono-num text-xl font-semibold text-[#f0ece2]">
                {summary ? summary.totalCharacters : '—'}
              </div>
            </div>
            <div className="py-4 lg:px-6">
              <div className="text-xs text-slate-400">Active World Spawns</div>
              <div className="mt-1 font-mono-num text-xl font-semibold text-[#f0ece2]">
                {summary ? summary.activeMonsters : '—'}
              </div>
            </div>
            <div className="py-4 pl-4 lg:pl-6">
              <div className="text-xs text-slate-400">Active Guilds</div>
              <div className="mt-1 font-mono-num text-xl font-semibold text-[#f0ece2]">
                {summary ? summary.totalGuilds : '—'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Portal Editorial Grid: News + Live Leaderboards + Guilds */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        {summary?.motd && (
          <div className="mb-10 rounded-xl border border-[#c5a059]/35 bg-[#101622] px-5 py-3.5 text-sm text-[#e5dcc9]">
            <span className="font-semibold text-[#f6d365] mr-2">Realm Dispatch:</span>
            <span>{summary.motd}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Latest News Column */}
          <div className="lg:col-span-7 space-y-5">
            <div className="flex items-end justify-between border-b border-slate-800 pb-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-[#c5a059]">Chronicles</p>
                <h2 className="mt-0.5 font-display text-2xl font-bold text-[#fff7e6]">Latest News</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/news')}
                className="text-xs font-semibold text-[#f6d365] hover:underline"
              >
                All News
              </button>
            </div>

            <div className="divide-y divide-slate-800/90 rounded-xl border border-slate-800 bg-[#0e131d]">
              {(summary?.recentNews ?? []).map((post) => (
                <article key={post.id} className="p-5 sm:p-6 space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span>{formatShortDate(post.publishedAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#c5a059] font-medium">{post.category}</span>
                    {post.pinned && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#f6d365] font-semibold">Featured</span>
                      </>
                    )}
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#f0ece2]">{post.title}</h3>
                  <p className="text-sm leading-relaxed text-[#b9b2a4]">{post.summary}</p>
                </article>
              ))}
              {(!summary || !Array.isArray(summary.recentNews) || summary.recentNews.length === 0) && (
                <div className="p-6 text-sm text-slate-400">Loading realm chronicles...</div>
              )}
            </div>
          </div>

          {/* Right Sidebar: Top Highscores & Guilds Snapshot */}
          <div className="lg:col-span-5 space-y-6">
            {/* Top Experience Rankings */}
            <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-[#f6d365]" />
                  <h2 className="font-display text-lg font-bold text-[#fff7e6]">Top Adventurers</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('/highscores')}
                  className="text-xs font-semibold text-[#f6d365] hover:underline"
                >
                  Full Highscores
                </button>
              </div>

              {topPlayers.length === 0 ? (
                <p className="text-xs text-slate-400 py-4">
                  No ranked heroes yet. Enter Eldoria to claim the top rank!
                </p>
              ) : (
                <div className="divide-y divide-slate-800/70">
                  {topPlayers.map((entry) => (
                    <div
                      key={entry.characterId}
                      className="flex items-center justify-between gap-3 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono-num w-5 text-slate-400 font-semibold">
                          #{entry.rank}
                        </span>
                        <VocationGlyph vocation={entry.vocation} className="h-3.5 w-3.5 shrink-0" />
                        <button
                          type="button"
                          onClick={() => onNavigate(`/characters/${encodeURIComponent(entry.name)}`)}
                          className="truncate font-semibold text-[#f0ece2] hover:text-[#f6d365] hover:underline text-left"
                        >
                          {entry.name}
                        </button>
                        {entry.online && (
                          <span className="text-[10px] font-semibold text-emerald-400 shrink-0">
                            Online
                          </span>
                        )}
                      </div>
                      <div className="font-mono-num text-right shrink-0 text-[#d5cab6]">
                        Lv.{entry.level} · {entry.xp.toLocaleString()} XP
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Guilds Preview */}
            <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#c5a059]" />
                  <h2 className="font-display text-lg font-bold text-[#fff7e6]">Active Guilds</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('/guilds')}
                  className="text-xs font-semibold text-[#f6d365] hover:underline"
                >
                  Browse Guilds
                </button>
              </div>

              {topGuilds.length === 0 ? (
                <p className="text-xs text-slate-400 py-3">
                  No guilds chartered yet. Create your own order in the Guilds portal.
                </p>
              ) : (
                <div className="divide-y divide-slate-800/70">
                  {topGuilds.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => onNavigate(`/guilds/${encodeURIComponent(g.id)}`)}
                      className="flex w-full items-center justify-between gap-3 py-2.5 text-left text-xs hover:text-[#f6d365]"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[#f0ece2]">
                          [{g.tag}] {g.name}
                        </div>
                        <div className="truncate text-[11px] text-slate-400">
                          Leader: {g.leaderName}
                        </div>
                      </div>
                      <span className="font-mono-num shrink-0 text-slate-300">
                        {Array.isArray(g.members) ? g.members.length : 0} members
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Four Vocations Showcase */}
      <section className="border-t border-slate-800/80 bg-[#0c1018]">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-800 pb-6">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-[#c5a059]">Choose Your Calling</p>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#fff7e6]">
                Four Distinct Vocations
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#111722] p-1 border border-slate-800 self-start">
              {VOCATION_ORDER.map((vid) => {
                const active = selectedVoc === vid;
                return (
                  <button
                    key={vid}
                    type="button"
                    onClick={() => setSelectedVoc(vid)}
                    className={`min-h-[38px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#b8914c] text-[#090c12]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {VOCATIONS[vid].name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-6 overflow-hidden rounded-xl border border-slate-800 bg-[#111722]">
              {!vocImgFailed ? (
                <img
                  src={vocationsArtImg}
                  alt="Knight, Sorcerer, Druid, and Paladin in torchlit hall"
                  referrerPolicy="no-referrer"
                  onError={() => setVocImgFailed(true)}
                  className="h-full w-full min-h-[260px] object-cover"
                />
              ) : (
                <div className="flex h-full min-h-[260px] flex-col items-center justify-center bg-[#101622] p-8">
                  <Shield className="h-10 w-10 text-[#c5a059]" />
                </div>
              )}
            </div>

            <div className="lg:col-span-6 flex flex-col justify-between rounded-xl border border-slate-800 bg-[#111722] p-6 sm:p-8 space-y-6">
              <div className="space-y-4">
                <div className="text-xs text-[#c5a059] font-medium">
                  {activeVoc.title} · Primary Skill: {activeVoc.primarySkill}
                </div>
                <h3 className="font-display text-2xl font-bold text-[#fff7e6]">{activeVoc.name}</h3>
                <p className="text-sm sm:text-base leading-relaxed text-[#cbbda4]">
                  {activeVoc.description}
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-y border-slate-800 py-4 font-mono-num">
                  <div>
                    <div className="text-xs text-slate-400">Base HP</div>
                    <div className="mt-0.5 text-base font-semibold text-[#f0ece2]">{activeVoc.baseHp}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">Base Mana</div>
                    <div className="mt-0.5 text-base font-semibold text-[#f0ece2]">{activeVoc.baseMp}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">Carry Cap</div>
                    <div className="mt-0.5 text-base font-semibold text-[#f0ece2]">{activeVoc.baseCap} oz</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">Attack Range</div>
                    <div className="mt-0.5 text-base font-semibold text-[#f0ece2]">{activeVoc.attackRange.toFixed(1)} m</div>
                  </div>
                </div>

                <div className="space-y-2 text-xs text-slate-300">
                  <div>
                    <span className="text-slate-400">Starting Kit:</span>{' '}
                    <span>{starterWeaponName} · {starterArmorName} · Traveler Backpack</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Signature Spells:</span>{' '}
                    <span className="font-mono-num text-[#f6d365]">
                      {(activeVoc?.spells ?? []).map((id) => SPELLS[id]?.words || id).join(' · ')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onLaunchGame(selectedVoc)}
                  className="flex min-h-[42px] items-center gap-2 rounded-lg bg-[#b8914c] px-5 py-2 font-display text-sm font-bold text-[#090c12] hover:bg-[#cca358] transition-colors"
                >
                  <span>Play as {activeVoc.name}</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(`/vocations/${selectedVoc}`)}
                  className="min-h-[42px] rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-[#d5cab6] hover:border-[#c5a059]"
                >
                  Vocation Codex
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/creatures')}
                  className="min-h-[42px] rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-[#d5cab6] hover:border-[#c5a059]"
                >
                  Explore Bestiary
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Aetherport & Frontier Expansion Showcase */}
      <section className="border-t border-slate-800/80 bg-[#090c12]">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-medium uppercase tracking-wider text-[#c5a059]">Aetherport &amp; Frontiers</p>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#fff7e6]">
                Across Four Vertical Worlds
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/world')}
              className="self-start rounded-lg border border-[#c5a059]/45 px-4 py-2 text-xs font-semibold text-[#f6d365] hover:bg-[#141a26]"
            >
              Open Interactive World Map
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <article className="overflow-hidden rounded-xl border border-slate-800 bg-[#0e131d]">
              <div className="aspect-[16/9] w-full overflow-hidden bg-[#101622]">
                {!aetherImgFailed ? (
                  <img
                    src={aetherportArtImg}
                    alt="Aetherport Maritime Harbor City with stone arches and moored galleons"
                    referrerPolicy="no-referrer"
                    onError={() => setAetherImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="h-full w-full bg-[#101622]" />
                )}
              </div>
              <div className="p-5 sm:p-6 space-y-2">
                <div className="text-xs font-medium text-[#38bdf8]">Maritime Safe Haven · X: +400m</div>
                <h3 className="font-display text-xl font-bold text-[#fff7e6]">Aetherport Showcase City</h3>
                <p className="text-sm leading-relaxed text-[#cbbda4]">
                  Marble battlements, timber dock cranes, rigged sailing frigates, lantern-lit avenues, Cathedral of Aether, and merchant bazaar stalls overlooking the eastern sea.
                </p>
              </div>
            </article>

            <article className="overflow-hidden rounded-xl border border-slate-800 bg-[#0e131d]">
              <div className="aspect-[16/9] w-full overflow-hidden bg-[#101622]">
                {!darkwoodImgFailed ? (
                  <img
                    src={darkwoodArtImg}
                    alt="Ancient Darkwood Forest ruins bordering snow peaks and volcanic ridges"
                    referrerPolicy="no-referrer"
                    onError={() => setDarkwoodImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="h-full w-full bg-[#101622]" />
                )}
              </div>
              <div className="p-5 sm:p-6 space-y-2">
                <div className="text-xs font-medium text-violet-300">High-Level Frontier · Lv. 50–60+</div>
                <h3 className="font-display text-xl font-bold text-[#fff7e6]">Darkwood Forest &amp; Ironcrown</h3>
                <p className="text-sm leading-relaxed text-[#cbbda4]">
                  Beyond Aetherport lies a brooding timberland of ruined bastions, shadow hounds, undead knights, and Warlord Vorak&apos;s fortified warcamp.
                </p>
              </div>
            </article>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-6 overflow-hidden rounded-xl border border-slate-800 bg-[#111722]">
              {!lootImgFailed ? (
                <img
                  src={dungeonLootImg}
                  alt="Subterranean basalt stairs beside chest, steel sword, and backpack"
                  referrerPolicy="no-referrer"
                  onError={() => setLootImgFailed(true)}
                  className="h-full w-full min-h-[260px] object-cover"
                />
              ) : (
                <div className="h-full min-h-[260px] bg-[#121620]" />
              )}
            </div>

            <div className="lg:col-span-6 flex flex-col justify-between divide-y divide-slate-800 rounded-xl border border-slate-800 bg-[#111722] px-6 py-2">
              {REALM_SHOWCASE_ZONES.map((z) => {
                const info = ZONES[z.id];
                return (
                  <div key={z.id} className="py-4 space-y-1">
                    <div className="text-xs text-slate-400">{z.subtitle}</div>
                    <h3 className="font-display text-base font-bold text-[#f6d365]">{info.name}</h3>
                    <p className="text-xs sm:text-sm leading-relaxed text-slate-300">{z.detail}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Encyclopedia Index & Client Highlights */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-t border-slate-800/90 pt-8">
            <button
              type="button"
              onClick={() => onNavigate('/world')}
              className="rounded-xl border border-slate-800 bg-[#0e131d] p-5 text-left hover:border-[#c5a059]/60 transition-colors"
            >
              <div className="text-xs text-slate-400">Mapped Regions</div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-[#f6d365]">{zoneCount}</div>
              <div className="mt-1 text-xs text-slate-300">{GRID_WIDTH}×{GRID_HEIGHT} tiles across 4 floors</div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/creatures')}
              className="rounded-xl border border-slate-800 bg-[#0e131d] p-5 text-left hover:border-[#c5a059]/60 transition-colors"
            >
              <div className="text-xs text-slate-400">Bestiary Species</div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-[#fff7e6]">{monsterCount}</div>
              <div className="mt-1 text-xs text-slate-300">Drop tables, elements &amp; bosses</div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/items')}
              className="rounded-xl border border-slate-800 bg-[#0e131d] p-5 text-left hover:border-[#c5a059]/60 transition-colors"
            >
              <div className="text-xs text-slate-400">Equipment &amp; Items</div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-[#fff7e6]">{itemCount}</div>
              <div className="mt-1 text-xs text-slate-300">Weapons, armor, runes &amp; potions</div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/quests')}
              className="rounded-xl border border-slate-800 bg-[#0e131d] p-5 text-left hover:border-[#c5a059]/60 transition-colors"
            >
              <div className="text-xs text-slate-400">Chronicle Quests</div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-[#fff7e6]">{questCount}</div>
              <div className="mt-1 text-xs text-slate-300">Customizable HUD &amp; live tracking</div>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
