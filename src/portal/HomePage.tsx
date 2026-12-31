import React, { useEffect, useState } from 'react';
import { ArrowUpRight, ChevronRight, Compass, Expand, Trophy, Users } from 'lucide-react';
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

interface RealmDestinationTab {
  id: string;
  label: string;
  kicker: string;
  title: string;
  description: string;
  highlights: string[];
  asset: PortalMediaAsset;
  guideLabel: string;
  guidePath: string;
}

const REALM_DESTINATIONS: RealmDestinationTab[] = [
  {
    id: 'cathedral',
    label: 'Forgotten Cathedral',
    kicker: 'Subterranean Dungeon · Floors -1 to -5 · Lv. 20–108',
    title: 'The Forgotten Cathedral',
    description:
      'Descend beneath Darkwood Forest through ruined marble naves, Cistern Lake bridges, four ritual seal chambers, and the Sealed Abyss sanctum of Arch-Confessor Vespera.',
    highlights: [
      '5 interconnected subterranean floors & hidden confessional routes',
      '4 ritual Seal Chambers unlocking the Sovereign Abyss Vault',
      '10 unique cathedral species, 7 treasure chests & 6 relic drops',
    ],
    asset: PORTAL_MEDIA.cathedralExterior,
    guideLabel: 'Explore Cathedral Guide',
    guidePath: '/locations/forgotten-cathedral',
  },
  {
    id: 'ironfist',
    label: 'Ironfist Camp',
    kicker: '100% Outdoor Surface Region · Floor 0 · Lv. 20–40',
    title: 'The Ironfist Giant Camp',
    description:
      'Follow the eastern highland caravan road beyond Oathbreaker Bastion to Quartermaster Bram’s outpost, roaring giant forges, ruined battlefield wagons, and the Warlord’s terrace.',
    highlights: [
      'Seamless surface hunting plateau with open-air siege camps',
      '7 frontier giant & forgehand encounters culminating at the Stronghold',
      'Quartermaster bounty contracts, 4 outdoor chests & signature forge gear',
    ],
    asset: PORTAL_MEDIA.ironfistPanorama,
    guideLabel: 'Explore Ironfist Guide',
    guidePath: '/locations/ironfist-camp',
  },
  {
    id: 'egypt',
    label: 'Egypt & Dunes',
    kicker: 'Northern Desert Kingdom · Floor 0 & Crypts · Lv. 50–100',
    title: 'City of Egypt & Solar Tombs',
    description:
      'Venture north along the paved desert causeway into sunken sandstone courts, the Temple of the Sun, royal bazaars, Sphinx undervaults, and the throne of Pharaoh Akhenor.',
    highlights: [
      'Protection Zone sanctuary city with temple, palace & royal depot',
      'Multi-floor Great Pyramid, Obelisk Catacombs & Sphinx shafts',
      'Solar Khopesh & high-tier desert boss encounters',
    ],
    asset: PORTAL_MEDIA.egyptSandsPhoto,
    guideLabel: 'View Desert Creatures',
    guidePath: '/creatures',
  },
  {
    id: 'crystal',
    label: 'Crystal Grotto',
    kicker: 'Deep Cavern Network · Floors -1 to -4 · Lv. 28–75',
    title: 'Deep Crystal Grotto & Cisterns',
    description:
      'Bioluminescent mineral galleries and subterranean aquifers weaving beneath the central continent, rich with arcane elementals, mine cart rails, and hidden passages.',
    highlights: [
      'Vertical subterranean links connecting Eldoria, Egypt & Darkwood',
      'Arcane Crystal Elementals & sunless aquifer chambers',
      'Shortcut shafts for seasoned hunting parties',
    ],
    asset: PORTAL_MEDIA.deepCrystalGrotto,
    guideLabel: 'Inspect World Floors',
    guidePath: '/world',
  },
  {
    id: 'abyss',
    label: 'Molten Abyss',
    kicker: 'Endgame Frontier · Depth -3 to -5 · Lv. 65+',
    title: 'The Infernal & Sealed Abyss',
    description:
      'Superheated basalt chasms guarded by Elder Wyrms and Abyssal Knights, rewarding bold parties with endgame weapons, shields, and rare dungeon relics.',
    highlights: [
      'High-yield solo & guild hunting lanes across lower depths',
      'Fire, physical & shadow resistance mechanics matter deeply',
      'Connected directly to high-tier boss chambers & rare chests',
    ],
    asset: PORTAL_MEDIA.abyssVolcanicCavern,
    guideLabel: 'Browse Boss Bestiary',
    guidePath: '/creatures',
  },
  {
    id: 'harbors',
    label: 'Port Solis & Aetherport',
    kicker: 'Maritime Safe Havens · Surface 0 · Protection Zone',
    title: 'Port Solis & Aetherport Harbors',
    description:
      'Lantern-lit limestone piers, moored wooden galleons, dock cranes, the Cathedral of Aether, and sea voyages connecting Eldoria Citadel to the eastern frontier.',
    highlights: [
      'Full Protection Zone harbors with bank, depot & bazaar NPCs',
      'Live sea-route ship captains linking coastal settlements',
      'Staging ground into Darkwood Forest & Ironcrown highlands',
    ],
    asset: PORTAL_MEDIA.portSolisHarbor,
    guideLabel: 'Plot Harbor Routes',
    guidePath: '/world',
  },
];

const HOME_LIGHTBOX_GALLERY: PortalMediaAsset[] = [
  PORTAL_MEDIA.heroCitadelPhoto,
  PORTAL_MEDIA.cathedralExterior,
  PORTAL_MEDIA.ironfistPanorama,
  PORTAL_MEDIA.egyptSandsPhoto,
  PORTAL_MEDIA.deepCrystalGrotto,
  PORTAL_MEDIA.abyssVolcanicCavern,
  PORTAL_MEDIA.portSolisHarbor,
  PORTAL_MEDIA.pvpDuelPhoto,
  PORTAL_MEDIA.guildBattleCamp,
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
  const [selectedRealmId, setSelectedRealmId] = useState<string>('cathedral');
  const [selectedVoc, setSelectedVoc] = useState<VocationId>('knight');
  const [codexTab, setCodexTab] = useState<'creatures' | 'items'>('creatures');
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

  const activeRealm =
    REALM_DESTINATIONS.find((dest) => dest.id === selectedRealmId) || REALM_DESTINATIONS[0];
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
      {/* Atmospheric Full-Bleed Hero Banner */}
      <section className="relative overflow-hidden border-b border-slate-800/80">
        <div className="relative min-h-[540px] sm:min-h-[620px] w-full flex items-end">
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
          <div className="absolute inset-0 bg-gradient-to-t from-[#070a0f] via-[#070a0f]/60 to-[#070a0f]/25" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#070a0f]/94 via-[#070a0f]/55 to-transparent" />

          <div className="relative z-10 mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8 sm:py-16 lg:py-20">
            <div className="max-w-2xl space-y-5">
              <p className="text-xs sm:text-sm font-medium text-[#d4af6a]">
                {summary?.worldName || 'Eldoria'} Realm · {summary?.pvpMode || 'Open PvP'} ·{' '}
                {summary?.xpRate ?? 1}x Experience · {FLOOR_IDS.length} World Floors
              </p>
              <h1
                className="font-display font-bold leading-[1.03] tracking-tight text-[#f7f2e8]"
                style={{ fontSize: 'clamp(2.55rem, 5vw, 4.25rem)', textWrap: 'balance' }}
              >
                Classic Risk. Living 3D Realm.
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-[#d9d1c2]">
                Explore Eldoria Citadel, sail from Port Solis to Aetherport, conquer the outdoor Ironfist Giant Camp, or descend through all five subterranean floors of The Forgotten Cathedral.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <button
                  type="button"
                  data-testid="website-play-btn"
                  onClick={() => onLaunchGame()}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-lg bg-gradient-to-b from-[#f0cd7e] to-[#c49744] px-6 py-2.5 text-sm font-semibold text-[#080b10] shadow-lg transition-all hover:from-[#f7da95] hover:to-[#d2a552] active:scale-[0.98] whitespace-nowrap shrink-0"
                >
                  <span>Play in Browser</span>
                  <ChevronRight className="h-4 w-4" />
                </button>

                {account ? (
                  <button
                    type="button"
                    onClick={() => onNavigate('/account')}
                    className="min-h-[46px] rounded-lg border border-[#d4af6a]/45 bg-[#0d121a]/85 px-4 py-2 text-sm font-semibold text-[#f0cd7e] transition-colors hover:bg-[#161e2b] whitespace-nowrap shrink-0"
                  >
                    Account Management
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate('/register')}
                    className="min-h-[46px] rounded-lg border border-[#d4af6a]/45 bg-[#0d121a]/85 px-4 py-2 text-sm font-semibold text-[#f0cd7e] transition-colors hover:bg-[#161e2b] whitespace-nowrap shrink-0"
                  >
                    Create Account
                  </button>
                )}

                <PWAInstallButton compact />
              </div>
            </div>
          </div>
        </div>

        {/* Live Realm & World Scale Strip */}
        <div className="bg-[#0a0e16] border-t border-slate-800/80">
          <div className="mx-auto grid max-w-7xl grid-cols-2 lg:grid-cols-4 lg:divide-x divide-slate-800/80 px-4 sm:px-6 lg:px-8">
            <div className="py-4 pr-3 lg:pr-6 border-b border-r lg:border-b-0 lg:border-r-0 border-slate-800/80">
              <div className="text-xs text-slate-400">Adventurers Online</div>
              <div className="mt-1 font-mono-num text-lg sm:text-xl font-semibold text-[#f0cd7e]">
                {summary ? summary.playersOnline : '—'}
              </div>
            </div>
            <div className="py-4 pl-4 lg:px-6 border-b lg:border-b-0 border-slate-800/80">
              <div className="text-xs text-slate-400">Active World Spawns</div>
              <div className="mt-1 font-mono-num text-lg sm:text-xl font-semibold text-[#f4efe6]">
                {summary ? summary.activeMonsters.toLocaleString() : '—'}
              </div>
            </div>
            <div className="py-4 pr-3 lg:px-6 border-r lg:border-r-0 border-slate-800/80">
              <div className="text-xs text-slate-400">Continent Scale</div>
              <div className="mt-1 font-mono-num text-base sm:text-xl font-semibold text-[#f4efe6]">
                {FLOOR_IDS.length} Floors · {GRID_WIDTH}×{GRID_HEIGHT}
              </div>
            </div>
            <div className="py-4 pl-4 lg:pl-6">
              <div className="text-xs text-slate-400">Bestiary &amp; Armory</div>
              <div className="mt-1 font-mono-num text-base sm:text-xl font-semibold text-[#f4efe6]">
                {monsterCount} Foes · {itemCount} Items
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Realm & Expansion Explorer */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 er-rule pb-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-[#d4af6a]">
              World Explorer
            </p>
            <h2 className="mt-1 font-display text-3xl sm:text-4xl font-bold text-[#f7f2e8]">
              Six Realms Across Land, Sea &amp; Abyss
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/world')}
            className="self-start inline-flex items-center gap-1.5 text-xs font-semibold text-[#f0cd7e] hover:underline whitespace-nowrap"
          >
            <Compass className="h-3.5 w-3.5" />
            <span>Open Interactive World Atlas</span>
          </button>
        </div>

        {/* Interactive Region Selector */}
        <div
          role="tablist"
          aria-label="Select realm destination"
          className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-800/80 pb-2"
        >
          {REALM_DESTINATIONS.map((dest) => {
            const active = dest.id === activeRealm.id;
            return (
              <button
                key={dest.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`realm-tab-${dest.id}`}
                onClick={() => setSelectedRealmId(dest.id)}
                className={`relative rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#141c28] text-[#f0cd7e] border border-[#d4af6a]/45'
                    : 'text-[#bfb5a4] hover:text-[#f7f2e8] border border-transparent hover:bg-[#101621]'
                }`}
              >
                {dest.label}
              </button>
            );
          })}
        </div>

        {/* Asymmetric 7/5 Focal Realm Stage */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-7 overflow-hidden rounded-xl er-surface group">
            <button
              type="button"
              onClick={() => openGalleryById(activeRealm.asset.id)}
              aria-label={`Inspect ${activeRealm.title} artwork fullscreen`}
              className="relative block h-full w-full text-left focus:outline-none"
            >
              <ArtworkFrame
                src={activeRealm.asset.src}
                alt={activeRealm.asset.alt}
                mediaType={activeRealm.asset.mediaType}
                showMediaTag
                scrim
                aspectClass="aspect-[16/9] lg:aspect-auto lg:h-full"
                imgClassName="transition-transform duration-300 group-hover:scale-[1.02]"
              />
              <span className="pointer-events-none absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-md border border-slate-700/80 bg-[#070a0f]/80 text-slate-200 opacity-0 transition-opacity group-hover:opacity-100">
                <Expand className="h-3.5 w-3.5" />
              </span>
            </button>
          </div>

          <div className="lg:col-span-5 flex flex-col justify-between rounded-xl er-surface p-6 sm:p-7 space-y-6">
            <div className="space-y-3">
              <div className="text-xs font-medium text-[#d4af6a]">{activeRealm.kicker}</div>
              <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#f7f2e8]">
                {activeRealm.title}
              </h3>
              <p className="text-sm leading-relaxed text-[#cbbda4]">{activeRealm.description}</p>

              <ul className="space-y-2.5 border-t border-slate-800/80 pt-4 text-xs sm:text-sm text-[#e1d7c6]">
                {activeRealm.highlights.map((point) => (
                  <li key={point} className="flex items-start gap-2.5">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#d4af6a] shrink-0" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t border-slate-800/80 pt-4">
              <button
                type="button"
                onClick={() => onNavigate(activeRealm.guidePath)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-gradient-to-b from-[#f0cd7e] to-[#c49744] px-4 py-2 text-xs sm:text-sm font-semibold text-[#080b10] transition-all hover:from-[#f7da95] hover:to-[#d2a552] whitespace-nowrap"
              >
                <span>{activeRealm.guideLabel}</span>
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/world')}
                className="min-h-[42px] rounded-lg border border-slate-700 bg-[#080b11] px-4 py-2 text-xs font-semibold text-[#d9d1c2] hover:border-[#d4af6a]/60 whitespace-nowrap"
              >
                View Coordinates
              </button>
            </div>
          </div>
        </div>

        {/* Live 3D Engine Captures Strip */}
        <div className="space-y-3 pt-2">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h3 className="font-display text-xl font-bold text-[#f4efe6]">
              Live 3D Engine Captures
            </h3>
            <span className="text-xs text-slate-400">Real WebGL gameplay views · Click to inspect</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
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
                    <span className="pointer-events-none absolute top-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-md border border-slate-700/80 bg-[#070a0f]/80 text-slate-200 opacity-0 transition-opacity group-hover:opacity-100">
                      <Expand className="h-3.5 w-3.5" />
                    </span>
                  </button>
                  <div className="p-4 space-y-1">
                    <h4 className="font-display text-lg font-bold text-[#f7f2e8]">{item.title}</h4>
                    <p className="text-xs text-slate-400 line-clamp-2">{item.caption}</p>
                  </div>
                </div>
                <div className="px-4 pb-3.5 pt-1 flex items-center justify-between text-[11px] text-[#d4af6a]">
                  <button
                    type="button"
                    onClick={() => onNavigate(item.locationPath || '/world')}
                    className="inline-flex items-center gap-1 font-semibold hover:text-[#f0cd7e] hover:underline"
                  >
                    <span>Explore Area</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openGalleryById(item.id)}
                    className="text-slate-400 hover:text-[#f4efe6]"
                  >
                    Zoom
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Four Playable Classes Interactive Tactician */}
      <section className="border-t border-slate-800/80 bg-[#0a0e16]">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 er-rule pb-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-[#d4af6a]">
                Choose Your Calling
              </p>
              <h2 className="mt-1 font-display text-3xl sm:text-4xl font-bold text-[#f7f2e8]">
                Four Playable Classes
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#0d121a] p-1 border border-slate-800 self-start">
              {PLAYABLE_VOCATION_ORDER.map((vid) => {
                const active = selectedVoc === vid;
                return (
                  <button
                    key={vid}
                    type="button"
                    data-testid={`class-tab-${vid}`}
                    onClick={() => setSelectedVoc(vid)}
                    className={`min-h-[38px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#d4af6a] text-[#080b10]'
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
                    <div className="text-xs text-[#d4af6a] font-medium">
                      {activeVoc.title} · Primary: {activeVoc.primaryArchetypeLabel || activeVoc.primarySkill}
                    </div>
                    <h3 className="font-display text-3xl font-bold text-[#f7f2e8]">{activeVocName}</h3>
                  </div>
                </div>
                <p className="text-sm sm:text-base leading-relaxed text-[#cbbda4]">
                  {activeVoc.description}
                </p>

                <div className="space-y-3 border-y border-slate-800/90 py-4">
                  {vocBars.map((bar) => (
                    <div key={bar.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">{bar.label}</span>
                        <span className="font-mono-num font-semibold text-[#f4efe6]">
                          {bar.valueLabel}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#b8914c] to-[#f0cd7e] transition-all duration-300"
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
                    <span className="font-mono-num text-[#f0cd7e]">
                      {(activeVoc?.spells ?? []).map((id) => SPELLS[id]?.words || id).join(' · ')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onLaunchGame(selectedVoc)}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-gradient-to-b from-[#f0cd7e] to-[#c49744] px-5 py-2 text-sm font-semibold text-[#080b10] transition-all hover:from-[#f7da95] hover:to-[#d2a552]"
                >
                  <span>Play as {activeVocName}</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(`/vocations/${selectedVoc}`)}
                  className="min-h-[42px] rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-[#d9d1c2] hover:border-[#d4af6a]"
                >
                  Class Codex
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/creatures')}
                  className="min-h-[42px] rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-[#d9d1c2] hover:border-[#d4af6a]"
                >
                  Explore Bestiary
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive 3D Bestiary & Armory Switcher */}
      <section className="border-t border-slate-800/80 bg-[#070a0f]">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 er-rule pb-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-[#d4af6a]">
                Interactive 3D Codex
              </p>
              <h2 className="mt-1 font-display text-3xl sm:text-4xl font-bold text-[#f7f2e8]">
                {codexTab === 'creatures'
                  ? 'World Bosses & Frontier Guardians'
                  : 'Rare Weapons, Shields & Relics'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0d121a] p-1">
                <button
                  type="button"
                  data-testid="codex-tab-creatures"
                  onClick={() => setCodexTab('creatures')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    codexTab === 'creatures'
                      ? 'bg-[#d4af6a] text-[#080b10]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Bestiary ({monsterCount})
                </button>
                <button
                  type="button"
                  data-testid="codex-tab-items"
                  onClick={() => setCodexTab('items')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    codexTab === 'items'
                      ? 'bg-[#d4af6a] text-[#080b10]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Armory ({itemCount})
                </button>
              </div>

              <button
                type="button"
                onClick={() => onNavigate(codexTab === 'creatures' ? '/creatures' : '/items')}
                className="text-xs font-semibold text-[#f0cd7e] hover:underline whitespace-nowrap"
              >
                {codexTab === 'creatures'
                  ? `All ${monsterCount} Creatures`
                  : `All ${itemCount} Items`}
              </button>
            </div>
          </div>

          {codexTab === 'creatures' ? (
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
          ) : (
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
          )}
        </div>
      </section>

      {/* Chronicles, Live Standings & Encyclopedia Index */}
      <section className="border-t border-slate-800/80 bg-[#0a0e16]">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 space-y-12">
          {summary?.motd && (
            <div className="rounded-xl border border-[#d4af6a]/30 bg-[#101622] px-5 py-3.5 text-sm text-[#e5dcc9]">
              <span className="font-semibold text-[#f0cd7e] mr-2">Realm Dispatch:</span>
              <span>{summary.motd}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Latest News Column */}
            <div className="lg:col-span-7 space-y-5">
              <div className="flex items-end justify-between er-rule pb-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-[#d4af6a]">
                    Chronicles
                  </p>
                  <h2 className="mt-0.5 font-display text-3xl font-bold text-[#f7f2e8]">
                    Latest News
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('/news')}
                  className="text-xs font-semibold text-[#f0cd7e] hover:underline"
                >
                  All News
                </button>
              </div>

              <div className="divide-y divide-slate-800/90 rounded-xl er-surface">
                {(summary?.recentNews ?? []).map((post) => (
                  <article key={post.id} className="p-5 sm:p-6 space-y-2 transition-colors hover:bg-[#121924]/70">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span className="font-mono-num">{formatShortDate(post.publishedAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#d4af6a] font-medium">{post.category}</span>
                      {post.pinned && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#f0cd7e] font-semibold">Featured</span>
                        </>
                      )}
                    </div>
                    <h3 className="font-display text-xl font-bold text-[#f4efe6]">{post.title}</h3>
                    <p className="text-sm leading-relaxed text-[#b7afa0]">{post.summary}</p>
                    <div>
                      <button
                        type="button"
                        onClick={() => onNavigate('/news')}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#f0cd7e] hover:underline"
                      >
                        <span>Read Dispatch</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </article>
                ))}
                {(!summary || !Array.isArray(summary.recentNews) || summary.recentNews.length === 0) && (
                  <article className="p-6 space-y-3">
                    <div className="text-xs text-[#d4af6a] font-medium">
                      World Chronicle · Expansion Live
                    </div>
                    <h3 className="font-display text-xl font-bold text-[#f4efe6]">
                      Ironfist Giant Camp &amp; The Forgotten Cathedral Now Open
                    </h3>
                    <p className="text-sm leading-relaxed text-[#b7afa0]">
                      Explore the outdoor Ironfist highlands east of Darkwood Forest (Lv. 20–40) or descend five floors beneath the Ruined Cathedral Gate to challenge Arch-Confessor Vespera.
                    </p>
                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-semibold text-[#f0cd7e]">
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
                    <Trophy className="h-4 w-4 text-[#f0cd7e]" />
                    <h2 className="font-display text-xl font-bold text-[#f7f2e8]">
                      Top Adventurers
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('/highscores')}
                    className="text-xs font-semibold text-[#f0cd7e] hover:underline"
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
                            className="truncate font-semibold text-[#f4efe6] hover:text-[#f0cd7e] hover:underline text-left"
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
                    <Users className="h-4 w-4 text-[#d4af6a]" />
                    <h2 className="font-display text-xl font-bold text-[#f7f2e8]">
                      Active Guilds
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('/guilds')}
                    className="text-xs font-semibold text-[#f0cd7e] hover:underline"
                  >
                    Browse Guilds
                  </button>
                </div>

                {topGuilds.length === 0 ? (
                  <p className="text-xs text-slate-400 py-3">
                    {summary?.totalCharacters
                      ? `${summary.totalCharacters} registered heroes across Eldoria—found the first chartered guild.`
                      : 'No guilds chartered yet. Create your own order in the Guilds portal.'}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-800/70">
                    {topGuilds.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => onNavigate(`/guilds/${encodeURIComponent(g.id)}`)}
                        className="flex w-full items-center justify-between gap-3 py-2.5 text-left text-xs hover:text-[#f0cd7e]"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-[#f4efe6]">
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

          {/* Encyclopedia Index Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-t border-slate-800/80 pt-8">
            <button
              type="button"
              onClick={() => onNavigate('/world')}
              className="rounded-xl er-surface-interactive p-5 text-left"
            >
              <div className="text-xs text-slate-400">Mapped Regions</div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-[#f0cd7e]">{zoneCount}</div>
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
              <div className="mt-1 font-mono-num text-2xl font-bold text-[#f7f2e8]">{monsterCount}</div>
              <div className="mt-1 text-xs text-slate-300">Drop tables, elements &amp; bosses</div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/items')}
              className="rounded-xl er-surface-interactive p-5 text-left"
            >
              <div className="text-xs text-slate-400">Equipment &amp; Items</div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-[#f7f2e8]">{itemCount}</div>
              <div className="mt-1 text-xs text-slate-300">Weapons, armor, runes &amp; potions</div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/quests')}
              className="rounded-xl er-surface-interactive p-5 text-left"
            >
              <div className="text-xs text-slate-400">Chronicle Quests</div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-[#f7f2e8]">{questCount}</div>
              <div className="mt-1 text-xs text-slate-300">Campaign chains &amp; realm contracts</div>
            </button>
          </div>
        </div>
      </section>

      {/* Open PvP & Protection Zones Spotlight */}
      <section className="border-t border-slate-800/80 bg-[#070a0f]">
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
                <span className="pointer-events-none absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-md border border-slate-700/80 bg-[#070a0f]/80 text-slate-200 opacity-0 transition-opacity group-hover:opacity-100">
                  <Expand className="h-3.5 w-3.5" />
                </span>
              </button>
            </div>

            <div className="lg:col-span-6 flex flex-col justify-between gap-6 rounded-xl er-surface p-6 sm:p-8">
              <div className="space-y-3">
                <p className="text-xs font-medium text-[#d4af6a]">
                  {summary?.pvpMode || 'Open PvP'} · Classic Risk &amp; Consequence
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#f7f2e8]">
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
                  <div className="mt-1 font-mono-num text-lg font-semibold text-[#f0cd7e]">
                    {Math.round(PVP_CONFIG.pvpDamageScale * 100)}% dmg
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  data-testid="home-pvp-guide-btn"
                  onClick={() => onNavigate('/pvp')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-gradient-to-b from-[#f0cd7e] to-[#c49744] px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#080b10] transition-all hover:from-[#f7da95] hover:to-[#d2a552] whitespace-nowrap"
                >
                  <span>Explore PvP Guide</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/market')}
                  className="min-h-[44px] rounded-lg border border-slate-700 bg-[#080b11] px-4 py-2 text-xs sm:text-sm font-medium text-[#e5dcc9] hover:border-[#d4af6a]/50 whitespace-nowrap"
                >
                  Ranked Arena Hub
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Final Call-to-Action Band */}
      <section className="relative overflow-hidden border-t border-slate-800/80 bg-[#0a0e16]">
        <div className="absolute inset-0">
          <ArtworkFrame
            src={PORTAL_MEDIA.guildBattleCamp.src}
            alt={PORTAL_MEDIA.guildBattleCamp.alt}
            mediaType="photo"
            aspectClass="h-full w-full"
            imgClassName="object-cover object-center opacity-75"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#070a0f]/92 via-[#070a0f]/68 to-[#070a0f]/38" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#070a0f]/85 via-transparent to-[#070a0f]/45" />
        </div>
        <div className="relative z-10 mx-auto flex max-w-7xl flex-col md:flex-row md:items-center justify-between gap-6 px-4 py-16 sm:py-20 sm:px-6 lg:px-8">
          <div className="max-w-xl space-y-2.5">
            <p className="text-xs font-medium uppercase tracking-wider text-[#f0cd7e]">
              Step Into Eldoria
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#f7f2e8]">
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
              className="inline-flex min-h-[46px] items-center gap-2 rounded-lg bg-gradient-to-b from-[#f0cd7e] to-[#c49744] px-6 py-2.5 text-sm font-semibold text-[#080b10] shadow-lg transition-all hover:from-[#f7da95] hover:to-[#d2a552] whitespace-nowrap"
            >
              <span>Enter the Realm</span>
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/support')}
              className="min-h-[46px] rounded-lg border border-slate-500/70 bg-[#070a0f]/75 px-4 py-2 text-xs font-semibold text-[#f4efe6] hover:border-[#d4af6a] whitespace-nowrap"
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
