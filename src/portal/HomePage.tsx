import React, { useEffect, useState } from 'react';
import { ArrowUpRight, ChevronRight, Compass, Expand, Lock, Trophy, Users } from 'lucide-react';
import {
  ITEMS,
  MONSTER_TEMPLATES,
  PVP_CONFIG,
  QUESTS,
  SPELLS,
  VOCATIONS,
  ZONES,
  type ItemDef,
  type MonsterTemplate,
  type VocationId,
} from '../shared/gameData';
import { FLOOR_IDS, GRID_HEIGHT, GRID_WIDTH } from '../shared/worldGrid';
import {
  PLAYABLE_VOCATION_ORDER,
  getItemObtainability,
  getMonsterRegionInfo,
  getVocationDisplayName,
} from '../shared/portalCatalog';
import { computeVocationProfileBars } from '../shared/portalShowcase';
import type {
  HighscoreEntry,
  PortalGuild,
  PublicAccount,
  RealmSummary,
} from '../shared/portalTypes';
import { portalApi } from '../services/portalApi';
import { ItemIcon } from '../components/ItemIcon';
import { MonsterPortrait } from '../components/MonsterPortrait';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { PORTAL_MEDIA, type PortalMediaAsset } from './mediaLibrary';
import { ArtworkFrame, VocationIllustration } from './PortalArtwork';
import { MediaLightbox } from './MediaLightbox';
import { ItemInspectModal, ItemShowcaseCard } from './ItemPreview3D';
import { MonsterInspectModal, MonsterShowcaseCard } from './MonsterPreview3D';
import { formatShortDate, VocationGlyph } from './portalHelpers';

interface HomePageProps {
  summary: RealmSummary | null;
  account: PublicAccount | null;
  onNavigate: (path: string) => void;
  onLaunchGame: (vocation?: VocationId) => void;
}

const FEATURED_MONSTER_IDS = [
  'ironfist_warlord',
  'cathedral_arch_confessor',
  'pharaoh_akhenor',
  'elder_wyrm',
  'ironfist_forgehand',
  'cathedral_abyss_knight',
];

const FEATURED_ITEM_IDS = [
  'ironfist_war_cleaver',
  'cathedral_vesper_staff',
  'ironfist_rivet_bow',
  'cathedral_sanctum_reliquary',
  'khopesh_of_the_sun',
  'amulet_of_safeguard',
];

const REALM_SHOWCASE_ZONES = [
  {
    id: 'aetherport' as const,
    subtitle: 'Surface 0 · Maritime Showcase City · Protection Zone',
    detail:
      'Grand limestone piers, moored galleons, dock cranes, azure cathedral spire, lively marketplace, and royal guildhall.',
  },
  {
    id: 'darkwood_forest' as const,
    subtitle: 'Surface 0 · Frontier Wilds & Ironfist Trail · Lv. 20–60+',
    detail:
      'Dense gnarled canopy sheltering Oathbreaker Bastion, the Ruined Cathedral Gate, and the eastern trail into Ironfist Giant Camp.',
  },
  {
    id: 'port_solis' as const,
    subtitle: 'Surface 0 · Sea Voyage Gateway · Safe Harbor',
    detail:
      'Coastal stone docks linking Eldoria West Harbor to Coral Shores, Corsair Cove, and Charybdis Trench.',
  },
  {
    id: 'underworld_caves' as const,
    subtitle: `Subterranean -1 to -5 · ${FLOOR_IDS.length} World Floors`,
    detail:
      'Connected cavern galleries, mine tracks, cistern bridges, and the deep five-floor Forgotten Cathedral crypts.',
  },
];

const HOME_LIGHTBOX_GALLERY: PortalMediaAsset[] = [
  PORTAL_MEDIA.heroCitadelPhoto,
  PORTAL_MEDIA.egyptSandsPhoto,
  PORTAL_MEDIA.deepCrystalGrotto,
  PORTAL_MEDIA.abyssVolcanicCavern,
  PORTAL_MEDIA.portSolisHarbor,
  PORTAL_MEDIA.pvpDuelPhoto,
  PORTAL_MEDIA.guildBattleCamp,
  PORTAL_MEDIA.cathedralExterior,
  PORTAL_MEDIA.ironfistPanorama,
  PORTAL_MEDIA.undergroundCaverns,
  PORTAL_MEDIA.screenshotEldoriaPlaza,
  PORTAL_MEDIA.screenshotIronfistForge,
  PORTAL_MEDIA.screenshotWorldAtlas,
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
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [inspectedItem, setInspectedItem] = useState<ItemDef | null>(null);
  const [inspectedMonster, setInspectedMonster] = useState<MonsterTemplate | null>(null);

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
  const activeVocName = getVocationDisplayName(selectedVoc);
  const vocBars = computeVocationProfileBars(selectedVoc);
  const starterWeaponName = ITEMS[activeVoc.startingWeapon]?.name || activeVoc.startingWeapon;
  const starterArmorName = ITEMS[activeVoc.startingArmor]?.name || activeVoc.startingArmor;
  const itemCount = Object.keys(ITEMS).length;
  const monsterCount = Object.keys(MONSTER_TEMPLATES).length;
  const zoneCount = Object.keys(ZONES).length;
  const questCount = QUESTS.length;

  const openGalleryById = (assetId: string) => {
    const idx = HOME_LIGHTBOX_GALLERY.findIndex((item) => item.id === assetId);
    if (idx >= 0) setLightboxIndex(idx);
  };

  return (
    <div>
      {/* Atmospheric Hero Banner */}
      <section className="relative overflow-hidden border-b border-slate-800/90">
        <div className="relative min-h-[500px] sm:min-h-[580px] w-full flex items-end">
          <div className="absolute inset-0">
            <ArtworkFrame
              src={PORTAL_MEDIA.heroCitadelPhoto.src}
              alt={PORTAL_MEDIA.heroCitadelPhoto.alt}
              mediaType="photo"
              priority
              aspectClass="h-full w-full"
              imgClassName="object-cover object-[72%_center] sm:object-center"
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-[#080b11] via-[#080b11]/62 to-[#080b11]/25" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#080b11]/92 via-[#080b11]/52 to-transparent" />

          <div className="relative z-10 mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8 sm:py-16 lg:py-20">
            <div className="max-w-2xl space-y-5">
              <p className="text-xs sm:text-sm font-medium text-[#d6c299]">
                {summary?.worldName || 'Eldoria'} Realm · {summary?.pvpMode || 'Open PvP'} ·{' '}
                {summary?.xpRate ?? 1}x Experience · {FLOOR_IDS.length} World Floors
              </p>
              <h1
                className="font-display font-bold leading-[1.06] tracking-tight text-[#fff7e6]"
                style={{ fontSize: 'clamp(2.25rem, 4.6vw, 3.75rem)', textWrap: 'balance' }}
              >
                Classic Risk. Living 3D Realm.
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-[#d7d0c3]">
                Explore Eldoria Citadel, voyage across the Azure Sea to Port Solis and Aetherport, hunt outdoors in the Ironfist Giant Camp, or descend through all five subterranean floors of The Forgotten Cathedral.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <button
                  type="button"
                  data-testid="website-play-btn"
                  onClick={() => onLaunchGame()}
                  className="flex min-h-[46px] items-center gap-2 rounded-lg bg-gradient-to-b from-[#e6c16f] to-[#b4883b] px-6 py-2.5 font-display text-sm font-bold text-[#0b0e14] shadow-lg transition-all hover:from-[#f0cd7e] hover:to-[#c59a4a] whitespace-nowrap shrink-0"
                >
                  <span>Play in Browser</span>
                  <ChevronRight className="h-4 w-4" />
                </button>

                {account ? (
                  <button
                    type="button"
                    onClick={() => onNavigate('/account')}
                    className="min-h-[44px] rounded-lg border border-[#c5a059]/45 bg-[#0e131e]/85 px-4 py-2 text-sm font-semibold text-[#f6d365] transition-colors hover:bg-[#171f2e] whitespace-nowrap shrink-0"
                  >
                    Account Management
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate('/register')}
                    className="min-h-[44px] rounded-lg border border-[#c5a059]/45 bg-[#0e131e]/85 px-4 py-2 text-sm font-semibold text-[#f6d365] transition-colors hover:bg-[#171f2e] whitespace-nowrap shrink-0"
                  >
                    Create Account
                  </button>
                )}

                <PWAInstallButton compact />
              </div>
            </div>
          </div>
        </div>

        {/* Live Realm Telemetry Strip */}
        <div className="bg-[#0b0f17] border-t border-slate-800/80">
          <div className="mx-auto grid max-w-7xl grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-800/80 px-4 sm:px-6 lg:px-8">
            <div className="py-4 lg:pr-6">
              <div className="text-xs text-slate-400">Adventurers Online</div>
              <div className="mt-1 font-mono-num text-xl font-semibold text-[#f6d365]">
                {summary ? summary.playersOnline : '—'}
              </div>
            </div>
            <div className="py-4 pl-4 lg:px-6">
              <div className="text-xs text-slate-400">Registered Heroes</div>
              <div className="mt-1 font-mono-num text-xl font-semibold text-[#f3efe6]">
                {summary ? summary.totalCharacters : '—'}
              </div>
            </div>
            <div className="py-4 lg:px-6">
              <div className="text-xs text-slate-400">Active World Spawns</div>
              <div className="mt-1 font-mono-num text-xl font-semibold text-[#f3efe6]">
                {summary ? summary.activeMonsters : '—'}
              </div>
            </div>
            <div className="py-4 pl-4 lg:pl-6">
              <div className="text-xs text-slate-400">Active Guilds</div>
              <div className="mt-1 font-mono-num text-xl font-semibold text-[#f3efe6]">
                {summary ? summary.totalGuilds : '—'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Asymmetric World Expansions & Interactive Gallery */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 er-rule pb-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-[#c5a059]">
              World Expansions
            </p>
            <h2 className="mt-0.5 font-display text-2xl sm:text-3xl font-bold text-[#fff7e6]">
              Explore New Lands &amp; Deep Dungeons
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/world')}
            className="self-start inline-flex items-center gap-1.5 text-xs font-semibold text-[#f6d365] hover:underline whitespace-nowrap"
          >
            <Compass className="h-3.5 w-3.5" />
            <span>Open Full World Atlas</span>
          </button>
        </div>

        {/* 7/5 Asymmetric Showcase Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <article className="lg:col-span-7 overflow-hidden rounded-xl er-surface-interactive flex flex-col justify-between">
            <div>
              <button
                type="button"
                onClick={() => openGalleryById('cathedralExterior')}
                aria-label="Inspect Forgotten Cathedral artwork fullscreen"
                className="group relative block w-full text-left focus:outline-none"
              >
                <ArtworkFrame
                  src={PORTAL_MEDIA.cathedralExterior.src}
                  alt={PORTAL_MEDIA.cathedralExterior.alt}
                  mediaType="concept"
                  showMediaTag
                  scrim
                  aspectClass="aspect-[16/9]"
                  imgClassName="transition-transform duration-300 group-hover:scale-[1.02]"
                />
                <span className="pointer-events-none absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-md border border-slate-700/80 bg-[#080b11]/75 text-slate-200 opacity-0 transition-opacity group-hover:opacity-100">
                  <Expand className="h-3.5 w-3.5" />
                </span>
              </button>
              <div className="p-6 space-y-2.5">
                <div className="text-xs font-medium text-[#c5a059]">
                  Subterranean Dungeon · Floors -1 to -5 · Lv. 20–108
                </div>
                <h3 className="font-display text-2xl font-bold text-[#fff7e6]">
                  The Forgotten Cathedral
                </h3>
                <p className="text-sm text-[#cbbda4] leading-relaxed">
                  Descend beneath Darkwood Forest through ruined marble naves, Cistern Lake bridges, four ritual seal chambers, and the Sealed Abyss sanctum of Arch-Confessor Vespera (Lv. 108).
                </p>
              </div>
            </div>
            <div className="px-6 pb-6 pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80">
              <span className="font-mono-num text-xs text-slate-400">
                10 Monsters · 7 Chests · 4 Seals · 6 Relics
              </span>
              <button
                type="button"
                onClick={() => onNavigate('/locations/forgotten-cathedral')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#b8914c] px-4 py-2 text-xs font-bold text-[#090c12] hover:bg-[#cca358] whitespace-nowrap"
              >
                <span>Explore Cathedral Guide</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </article>

          <article className="lg:col-span-5 overflow-hidden rounded-xl er-surface-interactive flex flex-col justify-between">
            <div>
              <button
                type="button"
                onClick={() => openGalleryById('ironfistPanorama')}
                aria-label="Inspect Ironfist Giant Camp artwork fullscreen"
                className="group relative block w-full text-left focus:outline-none"
              >
                <ArtworkFrame
                  src={PORTAL_MEDIA.ironfistPanorama.src}
                  alt={PORTAL_MEDIA.ironfistPanorama.alt}
                  mediaType="concept"
                  showMediaTag
                  scrim
                  aspectClass="aspect-[16/10] lg:aspect-[16/11]"
                  imgClassName="transition-transform duration-300 group-hover:scale-[1.02]"
                />
                <span className="pointer-events-none absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-md border border-slate-700/80 bg-[#080b11]/75 text-slate-200 opacity-0 transition-opacity group-hover:opacity-100">
                  <Expand className="h-3.5 w-3.5" />
                </span>
              </button>
              <div className="p-6 space-y-2.5">
                <div className="text-xs font-medium text-emerald-300">
                  100% Outdoor Surface Region · Floor 0 · Lv. 20–40
                </div>
                <h3 className="font-display text-2xl font-bold text-[#fff7e6]">
                  The Ironfist Giant Camp
                </h3>
                <p className="text-sm text-[#cbbda4] leading-relaxed">
                  Follow the eastern highland caravan road beyond Oathbreaker Bastion to Quartermaster Bram&apos;s outpost, roaring open-air giant forges, ruined battlefield wagons, and the Warlord&apos;s terrace.
                </p>
              </div>
            </div>
            <div className="px-6 pb-6 pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80">
              <span className="font-mono-num text-xs text-slate-400">
                7 Monsters · 4 Outdoor Chests · 3 Contracts
              </span>
              <button
                type="button"
                onClick={() => onNavigate('/locations/ironfist-camp')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#b8914c] px-4 py-2 text-xs font-bold text-[#090c12] hover:bg-[#cca358] whitespace-nowrap"
              >
                <span>Explore Ironfist Camp</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </article>
        </div>

        {/* Photorealistic World Photography Showcase */}
        <div className="space-y-4 pt-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-[#c5a059]">
                Featured Realms
              </p>
              <h3 className="font-display text-xl sm:text-2xl font-bold text-[#fff7e6]">
                From Sunlit Dunes to the Deep Abyss
              </h3>
            </div>
            <span className="text-xs text-slate-400">Click any photo to inspect fullscreen</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              PORTAL_MEDIA.egyptSandsPhoto,
              PORTAL_MEDIA.deepCrystalGrotto,
              PORTAL_MEDIA.abyssVolcanicCavern,
            ].map((item) => (
              <article
                key={item.id}
                className="group overflow-hidden rounded-xl er-surface-interactive flex flex-col justify-between"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => openGalleryById(item.id)}
                    aria-label={`Inspect ${item.title} fullscreen`}
                    className="relative block w-full text-left focus:outline-none"
                  >
                    <ArtworkFrame
                      src={item.src}
                      alt={item.alt}
                      mediaType={item.mediaType}
                      showMediaTag
                      scrim
                      aspectClass="aspect-[16/9]"
                      imgClassName="transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <span className="pointer-events-none absolute top-2.5 right-2.5 flex h-8 w-8 items-center justify-center rounded-md border border-slate-700/80 bg-[#080b11]/75 text-slate-200 opacity-0 transition-opacity group-hover:opacity-100">
                      <Expand className="h-3.5 w-3.5" />
                    </span>
                  </button>
                  <div className="p-4 space-y-1">
                    <h4 className="font-display text-base font-bold text-[#fff7e6]">
                      {item.title}
                    </h4>
                    <p className="text-xs text-slate-300 leading-relaxed">{item.caption}</p>
                  </div>
                </div>
                <div className="px-4 pb-3.5 pt-1 flex items-center justify-between text-[11px] text-[#c5a059]">
                  <button
                    type="button"
                    onClick={() => onNavigate(item.locationPath || '/world')}
                    className="inline-flex items-center gap-1 font-semibold hover:text-[#f6d365] hover:underline"
                  >
                    <span>Explore Region</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openGalleryById(item.id)}
                    className="text-slate-400 hover:text-[#f3efe6]"
                  >
                    Zoom
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>

        {/* 4-Up Interactive World & 3D Engine Captures */}
        <div className="space-y-4 pt-2">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h3 className="font-display text-lg font-bold text-[#f3efe6]">
              Live 3D Engine Captures &amp; Underground Atlas
            </h3>
            <span className="text-xs text-slate-400">Real WebGL gameplay views</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              PORTAL_MEDIA.undergroundCaverns,
              PORTAL_MEDIA.screenshotEldoriaPlaza,
              PORTAL_MEDIA.screenshotIronfistForge,
              PORTAL_MEDIA.screenshotWorldAtlas,
            ].map((item) => (
              <article
                key={item.id}
                className="group overflow-hidden rounded-xl er-surface-interactive flex flex-col justify-between"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => openGalleryById(item.id)}
                    aria-label={`Inspect ${item.title} fullscreen`}
                    className="relative block w-full text-left focus:outline-none"
                  >
                    <ArtworkFrame
                      src={item.src}
                      alt={item.alt}
                      mediaType={item.mediaType}
                      showMediaTag
                      scrim
                      aspectClass="aspect-[16/9]"
                      imgClassName="transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <span className="pointer-events-none absolute top-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-md border border-slate-700/80 bg-[#080b11]/75 text-slate-200 opacity-0 transition-opacity group-hover:opacity-100">
                      <Expand className="h-3.5 w-3.5" />
                    </span>
                  </button>
                  <div className="p-3.5 space-y-1">
                    <h4 className="font-display text-sm font-bold text-[#fff7e6]">
                      {item.title}
                    </h4>
                    <p className="text-xs text-slate-400 line-clamp-2">{item.caption}</p>
                  </div>
                </div>
                <div className="px-3.5 pb-3 pt-1 flex items-center justify-between text-[11px] text-[#c5a059]">
                  <button
                    type="button"
                    onClick={() => onNavigate(item.locationPath || '/world')}
                    className="inline-flex items-center gap-1 font-semibold hover:text-[#f6d365] hover:underline"
                  >
                    <span>Region Guide</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openGalleryById(item.id)}
                    className="text-slate-400 hover:text-[#f3efe6]"
                  >
                    Zoom
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Main Portal Editorial Grid: News + Live Leaderboards + Guilds */}
      <section className="border-t border-slate-800/80 bg-[#0b0f17]">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          {summary?.motd && (
            <div className="mb-10 rounded-xl border border-[#c5a059]/35 bg-[#101622] px-5 py-3.5 text-sm text-[#e5dcc9]">
              <span className="font-semibold text-[#f6d365] mr-2">Realm Dispatch:</span>
              <span>{summary.motd}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Latest News Column */}
            <div className="lg:col-span-7 space-y-5">
              <div className="flex items-end justify-between er-rule pb-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-[#c5a059]">
                    Chronicles
                  </p>
                  <h2 className="mt-0.5 font-display text-2xl font-bold text-[#fff7e6]">
                    Latest News
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('/news')}
                  className="text-xs font-semibold text-[#f6d365] hover:underline"
                >
                  All News
                </button>
              </div>

              <div className="divide-y divide-slate-800/90 rounded-xl er-surface">
                {(summary?.recentNews ?? []).map((post) => (
                  <article key={post.id} className="p-5 sm:p-6 space-y-2 transition-colors hover:bg-[#121824]/60">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span className="font-mono-num">{formatShortDate(post.publishedAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#c5a059] font-medium">{post.category}</span>
                      {post.pinned && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#f6d365] font-semibold">Featured</span>
                        </>
                      )}
                    </div>
                    <h3 className="font-display text-lg font-bold text-[#f3efe6]">{post.title}</h3>
                    <p className="text-sm leading-relaxed text-[#b7afa0]">{post.summary}</p>
                    <div>
                      <button
                        type="button"
                        onClick={() => onNavigate('/news')}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#f6d365] hover:underline"
                      >
                        <span>Read Dispatch</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </article>
                ))}
                {(!summary || !Array.isArray(summary.recentNews) || summary.recentNews.length === 0) && (
                  <article className="p-6 space-y-3">
                    <div className="text-xs text-[#c5a059] font-medium">
                      World Chronicle · Expansion Live
                    </div>
                    <h3 className="font-display text-lg font-bold text-[#f3efe6]">
                      Ironfist Giant Camp &amp; The Forgotten Cathedral Now Open
                    </h3>
                    <p className="text-sm leading-relaxed text-[#b7afa0]">
                      Explore the outdoor Ironfist highlands east of Darkwood Forest (Lv. 20–40) or descend five floors beneath the Ruined Cathedral Gate to challenge Arch-Confessor Vespera.
                    </p>
                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-semibold text-[#f6d365]">
                      <button
                        type="button"
                        onClick={() => onNavigate('/locations/ironfist-camp')}
                        className="hover:underline"
                      >
                        Ironfist Guide
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('/locations/forgotten-cathedral')}
                        className="hover:underline"
                      >
                        Cathedral Guide
                      </button>
                    </div>
                  </article>
                )}
              </div>
            </div>

            {/* Right Sidebar: Top Highscores & Guilds Snapshot */}
            <div className="lg:col-span-5 space-y-6">
              <div className="rounded-xl er-surface p-5 space-y-4">
                <div className="flex items-center justify-between er-rule pb-3">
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
                            className="truncate font-semibold text-[#f3efe6] hover:text-[#f6d365] hover:underline text-left"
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

              <div className="rounded-xl er-surface p-5 space-y-4">
                <div className="flex items-center justify-between er-rule pb-3">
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
                          <div className="truncate font-semibold text-[#f3efe6]">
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
        </div>
      </section>

      {/* Four Playable Classes Interactive Tactician */}
      <section className="border-t border-slate-800/80 bg-[#080b11]">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 er-rule pb-6">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-[#c5a059]">
                Choose Your Calling
              </p>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#fff7e6]">
                Four Playable Classes
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#0e131b] p-1 border border-slate-800 self-start">
              {PLAYABLE_VOCATION_ORDER.map((vid) => {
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
                    {getVocationDisplayName(vid)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-6 overflow-hidden rounded-xl er-surface">
              <ArtworkFrame
                src={PORTAL_MEDIA.vocationsHall.src}
                alt={PORTAL_MEDIA.vocationsHall.alt}
                mediaType="concept"
                showMediaTag
                scrim
                aspectClass="aspect-[16/9] lg:aspect-auto lg:h-full"
              />
            </div>

            <div className="lg:col-span-6 flex flex-col justify-between rounded-xl er-surface p-6 sm:p-8 space-y-6">
              <div className="space-y-5">
                <div className="flex items-center gap-4">
                  <VocationIllustration vocationId={selectedVoc} className="h-16 w-16 shrink-0" />
                  <div>
                    <div className="text-xs text-[#c5a059] font-medium">
                      {activeVoc.title} · Primary: {activeVoc.primaryArchetypeLabel || activeVoc.primarySkill}
                    </div>
                    <h3 className="font-display text-2xl font-bold text-[#fff7e6]">{activeVocName}</h3>
                  </div>
                </div>
                <p className="text-sm sm:text-base leading-relaxed text-[#cbbda4]">
                  {activeVoc.description}
                </p>

                {/* Comparative Stat Profile Bars derived from live VOCATIONS data */}
                <div className="space-y-3 border-y border-slate-800/90 py-4">
                  {vocBars.map((bar) => (
                    <div key={bar.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">{bar.label}</span>
                        <span className="font-mono-num font-semibold text-[#f3efe6]">
                          {bar.valueLabel}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#b8914c] to-[#f6d365] transition-all duration-300"
                          style={{ width: `${Math.max(8, bar.pct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-2 text-xs text-slate-300">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-slate-400">Starting Kit:</span>
                    <span className="inline-flex items-center gap-1.5">
                      <ItemIcon itemId={activeVoc.startingWeapon} size={18} />
                      {starterWeaponName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1.5">
                      <ItemIcon itemId={activeVoc.startingArmor} size={18} />
                      {starterArmorName}
                    </span>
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
                  <span>Play as {activeVocName}</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(`/vocations/${selectedVoc}`)}
                  className="min-h-[42px] rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-[#d5cab6] hover:border-[#c5a059]"
                >
                  Class Codex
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

      {/* Featured Bosses & Loot-Only Relics */}
      <section className="border-t border-slate-800/80 bg-[#0b0f17]">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 space-y-12">
          <div className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-4 er-rule pb-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-[#c5a059]">
                  Notable Adversaries
                </p>
                <h2 className="mt-0.5 font-display text-2xl font-bold text-[#fff7e6]">
                  World Bosses &amp; Frontier Guardians
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/creatures')}
                className="text-xs font-semibold text-[#f6d365] hover:underline"
              >
                All {monsterCount} Creatures
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {FEATURED_MONSTER_IDS.map((mid) => {
                const m = MONSTER_TEMPLATES[mid];
                if (!m) return null;
                return (
                  <MonsterShowcaseCard
                    key={m.id}
                    monster={m}
                    onInspect={setInspectedMonster}
                  />
                );
              })}
            </div>
          </div>

          <div className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-4 er-rule pb-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-[#c5a059]">
                  Armory Highlights
                </p>
                <h2 className="mt-0.5 font-display text-2xl font-bold text-[#fff7e6]">
                  Rare Weapons, Shields &amp; Relics
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/items')}
                className="text-xs font-semibold text-[#f6d365] hover:underline"
              >
                All {itemCount} Items
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {FEATURED_ITEM_IDS.map((iid) => {
                const it = ITEMS[iid];
                if (!it) return null;
                return (
                  <ItemShowcaseCard
                    key={it.id}
                    item={it}
                    onInspect={(item) => setInspectedItem(item)}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Aetherport & Vertical Continents */}
      <section className="border-t border-slate-800/80 bg-[#080b11]">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-medium uppercase tracking-wider text-[#c5a059]">
                Ports, Frontiers &amp; Depths
              </p>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#fff7e6]">
                Across {FLOOR_IDS.length} Vertical World Floors
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/world')}
              className="self-start rounded-lg border border-[#c5a059]/45 px-4 py-2 text-xs font-semibold text-[#f6d365] hover:bg-[#131924]"
            >
              Open Interactive World Map
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <article className="overflow-hidden rounded-xl er-surface group">
              <button
                type="button"
                onClick={() => openGalleryById('portSolisHarbor')}
                aria-label="Inspect Port Solis Harbor photograph fullscreen"
                className="relative block w-full text-left focus:outline-none"
              >
                <ArtworkFrame
                  src={PORTAL_MEDIA.portSolisHarbor.src}
                  alt={PORTAL_MEDIA.portSolisHarbor.alt}
                  mediaType="photo"
                  showMediaTag
                  scrim
                  aspectClass="aspect-[16/9]"
                  imgClassName="transition-transform duration-300 group-hover:scale-[1.02]"
                />
                <span className="pointer-events-none absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-md border border-slate-700/80 bg-[#080b11]/75 text-slate-200 opacity-0 transition-opacity group-hover:opacity-100">
                  <Expand className="h-3.5 w-3.5" />
                </span>
              </button>
              <div className="p-5 sm:p-6 space-y-2">
                <div className="text-xs font-medium text-[#38bdf8]">Maritime Safe Havens · Port Solis &amp; Aetherport</div>
                <h3 className="font-display text-xl font-bold text-[#fff7e6]">Port Solis &amp; Aetherport Harbors</h3>
                <p className="text-sm leading-relaxed text-[#cbbda4]">
                  Lantern-lit limestone piers, moored wooden galleons, timber dock cranes, Cathedral of Aether, and coastal voyages linking Eldoria to Coral Shores and the eastern frontier.
                </p>
              </div>
            </article>

            <article className="overflow-hidden rounded-xl er-surface">
              <ArtworkFrame
                src={PORTAL_MEDIA.darkwoodFrontier.src}
                alt={PORTAL_MEDIA.darkwoodFrontier.alt}
                mediaType="concept"
                showMediaTag
                scrim
                aspectClass="aspect-[16/9]"
              />
              <div className="p-5 sm:p-6 space-y-2">
                <div className="text-xs font-medium text-violet-300">Frontier &amp; Highlands · Lv. 20–60+</div>
                <h3 className="font-display text-xl font-bold text-[#fff7e6]">
                  Darkwood Forest &amp; Ironcrown
                </h3>
                <p className="text-sm leading-relaxed text-[#cbbda4]">
                  East of Aetherport lies brooding timberland concealing Oathbreaker Bastion, the Ruined Cathedral Gate, and the trail out to the Ironfist Giant Camp highlands.
                </p>
              </div>
            </article>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-6 overflow-hidden rounded-xl er-surface">
              <ArtworkFrame
                src={PORTAL_MEDIA.dungeonLoot.src}
                alt={PORTAL_MEDIA.dungeonLoot.alt}
                mediaType="concept"
                showMediaTag
                scrim
                aspectClass="aspect-[16/9] lg:aspect-auto lg:h-full"
              />
            </div>

            <div className="lg:col-span-6 flex flex-col justify-between divide-y divide-slate-800 rounded-xl er-surface px-6 py-2">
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

          {/* Encyclopedia Index */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-t border-slate-800/90 pt-8">
            <button
              type="button"
              onClick={() => onNavigate('/world')}
              className="rounded-xl er-surface-interactive p-5 text-left"
            >
              <div className="text-xs text-slate-400">Mapped Regions</div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-[#f6d365]">{zoneCount}</div>
              <div className="mt-1 text-xs text-slate-300">
                {GRID_WIDTH}×{GRID_HEIGHT} tiles across {FLOOR_IDS.length} floors
              </div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/creatures')}
              className="rounded-xl er-surface-interactive p-5 text-left"
            >
              <div className="text-xs text-slate-400">Bestiary Species</div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-[#fff7e6]">{monsterCount}</div>
              <div className="mt-1 text-xs text-slate-300">Drop tables, elements &amp; bosses</div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/items')}
              className="rounded-xl er-surface-interactive p-5 text-left"
            >
              <div className="text-xs text-slate-400">Equipment &amp; Items</div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-[#fff7e6]">{itemCount}</div>
              <div className="mt-1 text-xs text-slate-300">Weapons, armor, runes &amp; potions</div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/quests')}
              className="rounded-xl er-surface-interactive p-5 text-left"
            >
              <div className="text-xs text-slate-400">Chronicle Quests</div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-[#fff7e6]">{questCount}</div>
              <div className="mt-1 text-xs text-slate-300">Campaign chains &amp; realm contracts</div>
            </button>
          </div>
        </div>
      </section>

      {/* Open PvP & Protection Zones Spotlight */}
      <section className="border-t border-slate-800/80 bg-[#0a0e16]">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-6 overflow-hidden rounded-xl er-surface group">
              <button
                type="button"
                onClick={() => openGalleryById('pvpDuelPhoto')}
                aria-label="Inspect Open PvP duel photograph fullscreen"
                className="relative block h-full w-full text-left focus:outline-none"
              >
                <ArtworkFrame
                  src={PORTAL_MEDIA.pvpDuelPhoto.src}
                  alt={PORTAL_MEDIA.pvpDuelPhoto.alt}
                  mediaType="photo"
                  showMediaTag
                  scrim
                  aspectClass="aspect-[16/9] lg:aspect-auto lg:h-full"
                  imgClassName="transition-transform duration-300 group-hover:scale-[1.02]"
                />
                <span className="pointer-events-none absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-md border border-slate-700/80 bg-[#080b11]/75 text-slate-200 opacity-0 transition-opacity group-hover:opacity-100">
                  <Expand className="h-3.5 w-3.5" />
                </span>
              </button>
            </div>

            <div className="lg:col-span-6 flex flex-col justify-between gap-6 rounded-xl er-surface p-6 sm:p-8">
              <div className="space-y-3">
                <p className="text-xs font-medium text-[#c5a059]">
                  {summary?.pvpMode || 'Open PvP'} · Classic Risk &amp; Consequence
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#fff7e6]">
                  Skulls, Safe Havens &amp; Ranked Arena
                </h2>
                <p className="text-sm leading-relaxed text-[#d5cab6]">
                  Cities and harbors remain sheltered Protection Zones, while every frontier road and dungeon floor enforces full skull tracking, unjustified kill timers, amulet safeguards, and anti-farm ranked ELO scrims.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 border-y border-slate-800/90 py-5">
                <div>
                  <div className="text-xs text-slate-400">White Skull</div>
                  <div className="mt-1 font-mono-num text-lg font-semibold text-[#f8fafc]">
                    {Math.round(PVP_CONFIG.whiteSkullDurationMs / 60000)} min
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Red Skull</div>
                  <div className="mt-1 font-mono-num text-lg font-semibold text-rose-300">
                    {PVP_CONFIG.redSkullFragThreshold} frags / 24h
                  </div>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <div className="text-xs text-slate-400">PvP Scaling</div>
                  <div className="mt-1 font-mono-num text-lg font-semibold text-[#f6d365]">
                    {Math.round(PVP_CONFIG.pvpDamageScale * 100)}% dmg
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  data-testid="home-pvp-guide-btn"
                  onClick={() => onNavigate('/pvp')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-gradient-to-b from-[#e6c16f] to-[#b4883b] px-5 py-2.5 font-display text-xs sm:text-sm font-bold text-[#0b0e14] hover:from-[#f0cd7e] hover:to-[#c59a4a] whitespace-nowrap"
                >
                  <span>Explore PvP Guide</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/market')}
                  className="min-h-[44px] rounded-lg border border-slate-700 bg-[#080b11] px-4 py-2 text-xs sm:text-sm font-medium text-[#e5dcc9] hover:border-[#c5a059]/50 whitespace-nowrap"
                >
                  Ranked Arena Hub
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Final Call-to-Action Band */}
      <section className="relative overflow-hidden border-t border-slate-800/80 bg-[#0b0f17]">
        <div className="absolute inset-0">
          <ArtworkFrame
            src={PORTAL_MEDIA.guildBattleCamp.src}
            alt={PORTAL_MEDIA.guildBattleCamp.alt}
            mediaType="photo"
            aspectClass="h-full w-full"
            imgClassName="object-cover object-center opacity-75"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#080b11]/92 via-[#080b11]/68 to-[#080b11]/38" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#080b11]/85 via-transparent to-[#080b11]/45" />
        </div>
        <div className="relative z-10 mx-auto flex max-w-7xl flex-col md:flex-row md:items-center justify-between gap-6 px-4 py-16 sm:py-20 sm:px-6 lg:px-8">
          <div className="max-w-xl space-y-2.5">
            <p className="text-xs font-medium uppercase tracking-wider text-[#f6d365]">
              Step Into Eldoria
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#fff7e6]">
              Ready to Forge Your Legend?
            </h2>
            <p className="text-sm leading-relaxed text-[#dfd6c6]">
              Enter directly in WebGL 3D from your browser—zero downloads required, persistent cloud save progression, and shared open-world guilds.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onLaunchGame()}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-lg bg-gradient-to-b from-[#e6c16f] to-[#b4883b] px-6 py-2.5 font-display text-sm font-bold text-[#0b0e14] shadow-lg hover:from-[#f0cd7e] hover:to-[#c59a4a] whitespace-nowrap"
            >
              <span>Enter the Realm</span>
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/support')}
              className="min-h-[46px] rounded-lg border border-slate-500/70 bg-[#080b11]/70 px-4 py-2 text-xs font-semibold text-[#f3efe6] hover:border-[#c5a059] whitespace-nowrap"
            >
              Spellbook &amp; Controls
            </button>
          </div>
        </div>
      </section>

      <MediaLightbox
        items={HOME_LIGHTBOX_GALLERY}
        activeIndex={lightboxIndex}
        onChangeIndex={(idx) => setLightboxIndex(idx)}
        onClose={() => setLightboxIndex(null)}
        onNavigate={onNavigate}
      />

      <ItemInspectModal
        item={inspectedItem}
        onClose={() => setInspectedItem(null)}
        onNavigate={onNavigate}
      />

      <MonsterInspectModal
        monster={inspectedMonster}
        onClose={() => setInspectedMonster(null)}
        onNavigate={onNavigate}
        onInspectItem={(it) => setInspectedItem(it)}
      />
    </div>
  );
};
