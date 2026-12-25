import React, { useState } from 'react';
import { ChevronRight, Compass, Expand, Lock, MapPin, Skull, Sparkles, Swords } from 'lucide-react';
import { ITEMS, RARITY_COLORS } from '../shared/gameData';
import {
  CATHEDRAL_FLOOR_STAGES,
  CATHEDRAL_SUMMARY_DATA,
  IRONFIST_SUBZONES,
  IRONFIST_SUMMARY_DATA,
  formatItemStatTokens,
  formatVocationsLabel,
  getItemObtainability,
  getMonsterCombatProfile,
} from '../shared/portalCatalog';
import { getBreadcrumbTrail } from '../shared/portalShowcase';
import { ItemIcon } from '../components/ItemIcon';
import { MonsterPortrait } from '../components/MonsterPortrait';
import { PORTAL_MEDIA, type PortalMediaAsset } from './mediaLibrary';
import {
  ArtworkFrame,
  DungeonCrossSectionSvg,
  SurfaceCampMapPlateSvg,
} from './PortalArtwork';
import { MediaLightbox } from './MediaLightbox';

interface LocationPageProps {
  onNavigate: (path: string) => void;
  onPlayNow: () => void;
}

const CATHEDRAL_LIGHTBOX_GALLERY: PortalMediaAsset[] = [
  PORTAL_MEDIA.cathedralExterior,
  PORTAL_MEDIA.cathedralSanctum,
  PORTAL_MEDIA.archConfessorVespera,
];

const IRONFIST_LIGHTBOX_GALLERY: PortalMediaAsset[] = [
  PORTAL_MEDIA.screenshotIronfistGate,
  PORTAL_MEDIA.screenshotIronfistCentral,
  PORTAL_MEDIA.screenshotIronfistForge,
  PORTAL_MEDIA.screenshotIronfistStronghold,
  PORTAL_MEDIA.ironfistPanorama,
  PORTAL_MEDIA.ironfistWarlord,
];

export const ForgottenCathedralPage: React.FC<LocationPageProps> = ({
  onNavigate,
  onPlayNow,
}) => {
  const { entry, seals, passages, chests, npcs, monsters, items, quests } =
    CATHEDRAL_SUMMARY_DATA;
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const breadcrumbs = getBreadcrumbTrail('/locations/forgotten-cathedral');

  const openCathedralLightbox = (assetId: string) => {
    const idx = CATHEDRAL_LIGHTBOX_GALLERY.findIndex((item) => item.id === assetId);
    if (idx >= 0) setLightboxIndex(idx);
  };

  return (
    <div>
      {/* Hero Banner */}
      <section className="relative overflow-hidden border-b border-slate-800/90">
        <div className="relative min-h-[400px] sm:min-h-[470px] w-full flex items-end">
          <div className="absolute inset-0">
            <ArtworkFrame
              src={PORTAL_MEDIA.cathedralExterior.src}
              alt={PORTAL_MEDIA.cathedralExterior.alt}
              mediaType="concept"
              showMediaTag
              priority
              aspectClass="h-full w-full"
              imgClassName="object-cover object-center"
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-[#080b11] via-[#080b11]/72 to-[#080b11]/30" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#080b11]/92 via-[#080b11]/50 to-transparent" />

          <div className="relative z-10 mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
            <div className="max-w-2xl space-y-4">
              <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-slate-300">
                {breadcrumbs.map((crumb, idx) => (
                  <React.Fragment key={`${crumb.label}-${idx}`}>
                    {idx > 0 && <ChevronRight className="h-3 w-3 text-slate-500" aria-hidden="true" />}
                    {crumb.path ? (
                      <button
                        type="button"
                        onClick={() => onNavigate(crumb.path!)}
                        className="hover:text-[#f6d365] transition-colors"
                      >
                        {crumb.label}
                      </button>
                    ) : (
                      <span className="text-[#f6d365] font-medium">{crumb.label}</span>
                    )}
                  </React.Fragment>
                ))}
              </nav>
              <p className="text-xs font-medium text-[#d6c299]">
                Darkwood Forest Subterranean Dungeon · Floors 0 to -5 · Recommended Lv. 20–108
              </p>
              <h1
                className="font-display font-bold leading-[1.08] tracking-tight text-[#fff7e6]"
                style={{ fontSize: 'clamp(2rem, 4vw, 3.35rem)', textWrap: 'balance' }}
              >
                The Forgotten Cathedral
              </h1>
              <p className="text-sm sm:text-base leading-relaxed text-[#d7d0c3]">
                Beneath a shattered Gothic courtyard in Darkwood Forest, five descending dungeon floors lead from damp marble cloisters and sunken cistern lakes through five layers of ritual curses to Arch-Confessor Vespera&apos;s Sealed Abyss.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onPlayNow}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-gradient-to-b from-[#e4be6d] to-[#b4893d] px-5 py-2 font-display text-sm font-bold text-[#0b0e14] hover:from-[#f0cd7e] hover:to-[#c59a4a] whitespace-nowrap shrink-0"
                >
                  <span>Enter the Realm</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/world')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#c5a059]/45 bg-[#0e131e]/85 px-4 py-2 text-xs font-semibold text-[#f6d365] hover:bg-[#171f2e] whitespace-nowrap shrink-0"
                >
                  <Compass className="h-4 w-4" />
                  <span>Inspect World Atlas</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Key Dungeon Metrics */}
        <div className="bg-[#0b0f17] border-t border-slate-800/80">
          <div className="mx-auto grid max-w-7xl grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-800/80 px-4 sm:px-6 lg:px-8">
            <div className="py-4 lg:pr-6">
              <div className="text-xs text-slate-400">Playable Subterranean Floors</div>
              <div className="mt-1 font-mono-num text-xl font-semibold text-[#f6d365]">5 Depths (-1 to -5)</div>
            </div>
            <div className="py-4 pl-4 lg:px-6">
              <div className="text-xs text-slate-400">Surface Courtyard Entry</div>
              <div className="mt-1 font-mono-num text-xl font-semibold text-[#f3efe6]">X:{entry.x} · Z:{entry.z}</div>
            </div>
            <div className="py-4 lg:px-6">
              <div className="text-xs text-slate-400">Ritual Seals &amp; Secret Walls</div>
              <div className="mt-1 font-mono-num text-xl font-semibold text-[#f3efe6]">
                {seals.length} Seals · {passages.length - seals.length} Walls
              </div>
            </div>
            <div className="py-4 pl-4 lg:pl-6">
              <div className="text-xs text-slate-400">Bestiary &amp; Coffers</div>
              <div className="mt-1 font-mono-num text-xl font-semibold text-[#f3efe6]">
                {monsters.length} Foes · {chests.length} Chests
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 space-y-14">
        {/* Vertical Descent & Architecture */}
        <section className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 er-rule pb-4">
            <div>
              <p className="text-xs font-medium text-[#c5a059]">Vertical Architecture</p>
              <h2 className="mt-0.5 font-display text-2xl sm:text-3xl font-bold text-[#fff7e6]">
                Five-Floor Cathedral Descent
              </h2>
            </div>
            <div className="text-xs text-slate-400 font-mono-num">
              Vigil NPC: {npcs[0]?.name} · X:{npcs[0]?.x}, Z:{npcs[0]?.z} (Floor 0)
            </div>
          </div>

          <div className="grid gap-8 lg:grid-cols-12 items-start">
            <div className="lg:col-span-6 space-y-4">
              <DungeonCrossSectionSvg />
              <button
                type="button"
                onClick={() => openCathedralLightbox('cathedralSanctum')}
                aria-label="Inspect Corrupted Sanctuary artwork fullscreen"
                className="group relative block w-full overflow-hidden rounded-xl border border-slate-800 text-left"
              >
                <ArtworkFrame
                  src={PORTAL_MEDIA.cathedralSanctum.src}
                  alt={PORTAL_MEDIA.cathedralSanctum.alt}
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
            </div>

            <div className="lg:col-span-6 divide-y divide-slate-800/80 rounded-xl er-surface px-5 py-2">
              {CATHEDRAL_FLOOR_STAGES.map((stage) => (
                <div key={stage.floor} className="py-4 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num">
                    <span className="font-semibold text-[#c5a059]">
                      Floor {stage.floor} · {stage.levelRange}
                    </span>
                    <span className="text-slate-400">{stage.coords}</span>
                  </div>
                  <h3 className="font-display text-base font-bold text-[#fff7e6]">{stage.name}</h3>
                  <p className="text-xs sm:text-sm text-[#b9b2a4] leading-relaxed">{stage.summary}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Boss Spotlight & Seal Progression */}
        <section className="space-y-6">
          <div className="er-rule pb-4">
            <p className="text-xs font-medium text-[#c5a059]">Ritual Seals &amp; Boss Encounter</p>
            <h2 className="mt-0.5 font-display text-2xl sm:text-3xl font-bold text-[#fff7e6]">
              Four Ancient Seals &amp; Arch-Confessor Vespera
            </h2>
          </div>

          <div className="grid gap-8 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-5 overflow-hidden rounded-xl er-surface">
              <button
                type="button"
                onClick={() => openCathedralLightbox('archConfessorVespera')}
                aria-label="Inspect Arch-Confessor Vespera portrait fullscreen"
                className="group relative block h-full w-full text-left"
              >
                <ArtworkFrame
                  src={PORTAL_MEDIA.archConfessorVespera.src}
                  alt={PORTAL_MEDIA.archConfessorVespera.alt}
                  mediaType="concept"
                  showMediaTag
                  scrim
                  aspectClass="aspect-[3/4] lg:aspect-auto lg:h-full"
                  imgClassName="object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]"
                />
                <span className="pointer-events-none absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-md border border-slate-700/80 bg-[#080b11]/75 text-slate-200 opacity-0 transition-opacity group-hover:opacity-100">
                  <Expand className="h-3.5 w-3.5" />
                </span>
              </button>
            </div>

            <div className="lg:col-span-7 flex flex-col justify-between gap-5 rounded-xl er-surface p-6">
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-xs text-rose-300 font-medium">
                  <Skull className="h-4 w-4 shrink-0" />
                  <span>Floor -5 Forbidden Sanctum · Boss Level 108</span>
                </div>
                <h3 className="font-display text-2xl font-bold text-[#fff7e6]">
                  Arch-Confessor Vespera
                </h3>
                <p className="text-sm text-[#cbbda4] leading-relaxed">
                  Sealed behind the Abyss Cathedral Gate on Floor -5, Arch-Confessor Vespera commands crimson censor magic, obsidian causeway sentries, and cursed choir wards. Ignite all four ritual seals across Floors -1 through -4—or uncover hidden masonry switches—to unbar the final sanctum.
                </p>

                <div className="grid gap-3 sm:grid-cols-2 pt-2">
                  {seals.map((seal) => (
                    <div
                      key={seal.id}
                      className="rounded-lg border border-slate-800 bg-[#090d14] p-3.5 space-y-1"
                    >
                      <div className="flex items-center justify-between text-xs font-mono-num text-[#c5a059]">
                        <span>Seal {seal.order} of 4 · Floor {seal.floor}</span>
                        <span className="text-slate-400">X:{seal.x}, Z:{seal.z}</span>
                      </div>
                      <div className="font-display text-sm font-bold text-[#fff7e6]">{seal.name}</div>
                      <p className="text-xs text-slate-400 leading-relaxed">{seal.clueText}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-slate-800 pt-4 text-xs text-[#b9b2a4] flex flex-wrap items-center justify-between gap-2">
                <span>
                  Hidden Passages: {passages.filter((p) => p.id.startsWith('secret_cathedral')).map((p) => `${p.name} (F${p.floor})`).join(' · ')}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Cathedral Monsters */}
        <section className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4 er-rule pb-4">
            <div>
              <p className="text-xs font-medium text-[#c5a059]">Bestiary Roster ({monsters.length} Species)</p>
              <h2 className="mt-0.5 font-display text-2xl font-bold text-[#fff7e6]">
                Cathedral Undead, Clerics &amp; Custodians
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/creatures')}
              className="text-xs font-semibold text-[#f6d365] hover:underline"
            >
              Open Full Bestiary
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {monsters.map((m) => {
              const profile = getMonsterCombatProfile(m);
              return (
                <article
                  key={m.id}
                  className="rounded-xl er-surface p-4 flex items-start gap-3.5"
                >
                  <MonsterPortrait monsterId={m.id} size={64} />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-base font-bold text-[#fff7e6] truncate">
                        {m.name}
                      </h3>
                      {m.isBoss && (
                        <span className="text-[11px] font-semibold text-rose-300 shrink-0">Boss</span>
                      )}
                    </div>
                    <p className="text-xs text-[#cbbda4] font-mono-num">
                      Lv.{m.level} · {profile.style} ({profile.rangeMeters}m)
                      {m.inflictsCondition ? ` · ${m.inflictsCondition}` : ''}
                    </p>
                    <p className="text-xs text-slate-400 font-mono-num">
                      {m.maxHp.toLocaleString()} HP · {m.xpReward.toLocaleString()} XP · {m.attackMin}–{m.attackMax} dmg
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Loot-Only Relics & Treasure Coffers */}
        <section className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4 er-rule pb-4">
            <div>
              <p className="text-xs font-medium text-[#c5a059]">Loot-Only Arsenal &amp; Vaults</p>
              <h2 className="mt-0.5 font-display text-2xl font-bold text-[#fff7e6]">
                Cathedral Relics ({items.length}) &amp; Treasure Chests ({chests.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/items')}
              className="text-xs font-semibold text-[#f6d365] hover:underline"
            >
              Browse All Items
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((it) => {
              const tokens = formatItemStatTokens(it);
              const obt = getItemObtainability(it.id);
              const color = RARITY_COLORS[it.rarity] || '#e2e8f0';
              return (
                <article
                  key={it.id}
                  className="rounded-xl er-surface p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="rounded-lg border border-slate-700/80 bg-[#080b11] p-1.5 shrink-0">
                      <ItemIcon itemId={it.id} size={38} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-display text-base font-bold truncate" style={{ color }}>
                        {it.name}
                      </h3>
                      <p className="text-xs text-slate-400 capitalize">
                        {it.rarity} · {formatVocationsLabel(it.allowedVocations)}
                        {it.minLevel ? ` · Lv.${it.minLevel}+` : ''}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-[#b9b2a4] leading-relaxed">{it.description}</p>
                  <div className="border-t border-slate-800/80 pt-2 space-y-1 text-xs">
                    {tokens.length > 0 && (
                      <div className="font-mono-num text-[#f6d365]">{tokens.join(' · ')}</div>
                    )}
                    <div className="flex items-center gap-1.5 text-[11px] text-amber-200/90">
                      <Lock className="h-3 w-3 shrink-0" />
                      <span>{obt.mode} (Not sold in NPC shops)</span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {chests.map((ch) => (
              <div
                key={ch.id}
                className="rounded-xl border border-slate-800 bg-[#0b1019] p-4 space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs font-mono-num text-[#c5a059]">
                  <span>Floor {ch.floor}</span>
                  <span>X:{ch.x}, Z:{ch.z}</span>
                </div>
                <div className="font-display text-sm font-bold text-[#fff7e6]">{ch.name}</div>
                <div className="text-xs text-slate-400">
                  {ch.gold.toLocaleString()} gp ·{' '}
                  {ch.items.map((e) => `${e.qty}× ${ITEMS[e.itemId]?.name || e.itemId}`).join(' · ')}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Cathedral Quests */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4 er-rule pb-4">
            <div>
              <p className="text-xs font-medium text-[#c5a059]">Expedition Dispatches</p>
              <h2 className="mt-0.5 font-display text-2xl font-bold text-[#fff7e6]">
                Cathedral Quests ({quests.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/quests')}
              className="text-xs font-semibold text-[#f6d365] hover:underline"
            >
              View All Quests
            </button>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            {quests.map((q) => (
              <article
                key={q.id}
                className="rounded-xl er-surface p-5 space-y-3"
              >
                <div className="text-xs text-[#c5a059] font-medium">
                  Lv.{q.minLevel}+ · Quest Giver: {q.giver}
                </div>
                <h3 className="font-display text-xl font-bold text-[#fff7e6]">{q.title}</h3>
                <p className="text-sm text-[#b9b2a4] leading-relaxed">{q.story}</p>
                <div className="border-t border-slate-800 pt-3 flex items-center justify-between text-xs font-mono-num text-[#f6d365]">
                  <span>
                    {q.rewardXp.toLocaleString()} XP · {q.rewardGold.toLocaleString()} gp
                  </span>
                  <span>
                    Reward: {ITEMS[q.rewardItemId]?.name || q.rewardItemId}
                  </span>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>

      <MediaLightbox
        items={CATHEDRAL_LIGHTBOX_GALLERY}
        activeIndex={lightboxIndex}
        onChangeIndex={(idx) => setLightboxIndex(idx)}
        onClose={() => setLightboxIndex(null)}
        onNavigate={onNavigate}
      />
    </div>
  );
};

export const IronfistCampPage: React.FC<LocationPageProps> = ({
  onNavigate,
  onPlayNow,
}) => {
  const {
    entry,
    bounds,
    passages,
    chests,
    landmarks,
    npcs,
    monsters,
    items,
    quests,
  } = IRONFIST_SUMMARY_DATA;

  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const breadcrumbs = getBreadcrumbTrail('/locations/ironfist-camp');

  const screenshots = [
    PORTAL_MEDIA.screenshotIronfistGate,
    PORTAL_MEDIA.screenshotIronfistCentral,
    PORTAL_MEDIA.screenshotIronfistForge,
    PORTAL_MEDIA.screenshotIronfistStronghold,
  ];

  const openIronfistLightbox = (assetId: string) => {
    const idx = IRONFIST_LIGHTBOX_GALLERY.findIndex((item) => item.id === assetId);
    if (idx >= 0) setLightboxIndex(idx);
  };

  return (
    <div>
      {/* Hero Banner */}
      <section className="relative overflow-hidden border-b border-slate-800/90">
        <div className="relative min-h-[400px] sm:min-h-[470px] w-full flex items-end">
          <div className="absolute inset-0">
            <ArtworkFrame
              src={PORTAL_MEDIA.ironfistPanorama.src}
              alt={PORTAL_MEDIA.ironfistPanorama.alt}
              mediaType="concept"
              showMediaTag
              priority
              aspectClass="h-full w-full"
              imgClassName="object-cover object-center"
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-[#080b11] via-[#080b11]/72 to-[#080b11]/25" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#080b11]/90 via-[#080b11]/48 to-transparent" />

          <div className="relative z-10 mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
            <div className="max-w-2xl space-y-4">
              <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-slate-300">
                {breadcrumbs.map((crumb, idx) => (
                  <React.Fragment key={`${crumb.label}-${idx}`}>
                    {idx > 0 && <ChevronRight className="h-3 w-3 text-slate-500" aria-hidden="true" />}
                    {crumb.path ? (
                      <button
                        type="button"
                        onClick={() => onNavigate(crumb.path!)}
                        className="hover:text-[#f6d365] transition-colors"
                      >
                        {crumb.label}
                      </button>
                    ) : (
                      <span className="text-[#f6d365] font-medium">{crumb.label}</span>
                    )}
                  </React.Fragment>
                ))}
              </nav>
              <p className="text-xs font-medium text-[#d6c299]">
                100% Outdoor Surface Region · Floor 0 Highland Settlement · Lv. 20–40
              </p>
              <h1
                className="font-display font-bold leading-[1.08] tracking-tight text-[#fff7e6]"
                style={{ fontSize: 'clamp(2rem, 4vw, 3.35rem)', textWrap: 'balance' }}
              >
                The Ironfist Giant Camp
              </h1>
              <p className="text-sm sm:text-base leading-relaxed text-[#d7d0c3]">
                East of Darkwood Forest &amp; Oathbreaker Bastion rises an expansive open-sky highland hunting settlement. Built entirely outdoors on Floor 0—with zero underground tunnels—Ironfist stretches across livestock pens, a ruined caravan battlefield, blazing forge yards, sparring rings, and the Warlord&apos;s ridge stronghold.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onPlayNow}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-gradient-to-b from-[#e4be6d] to-[#b4893d] px-5 py-2 font-display text-sm font-bold text-[#0b0e14] hover:from-[#f0cd7e] hover:to-[#c59a4a] whitespace-nowrap shrink-0"
                >
                  <span>Play Outdoor Hunt</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/world')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#c5a059]/45 bg-[#0e131e]/85 px-4 py-2 text-xs font-semibold text-[#f6d365] hover:bg-[#171f2e] whitespace-nowrap shrink-0"
                >
                  <Compass className="h-4 w-4" />
                  <span>View Eastern Highlands on Atlas</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Metrics Strip */}
        <div className="bg-[#0b0f17] border-t border-slate-800/80">
          <div className="mx-auto grid max-w-7xl grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-800/80 px-4 sm:px-6 lg:px-8">
            <div className="py-4 lg:pr-6">
              <div className="text-xs text-slate-400">Elevation &amp; Biome</div>
              <div className="mt-1 font-mono-num text-xl font-semibold text-[#f6d365]">
                Floor 0 (100% Outdoor)
              </div>
            </div>
            <div className="py-4 pl-4 lg:px-6">
              <div className="text-xs text-slate-400">Recommended Hunt Bracket</div>
              <div className="mt-1 font-mono-num text-xl font-semibold text-[#f3efe6]">Lv. 20–40 (Boss Lv. 39)</div>
            </div>
            <div className="py-4 lg:px-6">
              <div className="text-xs text-slate-400">Camp Footprint &amp; Gate</div>
              <div className="mt-1 font-mono-num text-xl font-semibold text-[#f3efe6]">
                X:{bounds.minX}–{bounds.maxX} · Entry {entry.x},{entry.z}
              </div>
            </div>
            <div className="py-4 pl-4 lg:pl-6">
              <div className="text-xs text-slate-400">Landmarks &amp; Rewards</div>
              <div className="mt-1 font-mono-num text-xl font-semibold text-[#f3efe6]">
                {landmarks.length} Waypoints · {chests.length} Chests
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 space-y-14">
        {/* Authentic In-Game 3D Screenshots Showcase */}
        <section className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 er-rule pb-4">
            <div>
              <p className="text-xs font-medium text-[#c5a059]">Live 3D Engine Captures</p>
              <h2 className="mt-0.5 font-display text-2xl sm:text-3xl font-bold text-[#fff7e6]">
                Actual In-Game Screenshots
              </h2>
            </div>
            <p className="text-xs text-slate-400 max-w-md">
              Captured directly inside the running Three.js world on Surface Floor 0. Click any frame to inspect full screen.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {screenshots.map((shot) => (
              <article
                key={shot.id}
                className="overflow-hidden rounded-xl er-surface-interactive"
              >
                <button
                  type="button"
                  onClick={() => openIronfistLightbox(shot.id)}
                  aria-label={`Inspect ${shot.title} fullscreen`}
                  className="group relative block w-full text-left"
                >
                  <ArtworkFrame
                    src={shot.src}
                    alt={shot.alt}
                    mediaType="screenshot"
                    showMediaTag
                    scrim
                    aspectClass="aspect-[16/9]"
                    imgClassName="transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                  <span className="pointer-events-none absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-md border border-slate-700/80 bg-[#080b11]/75 text-slate-200 opacity-0 transition-opacity group-hover:opacity-100">
                    <Expand className="h-3.5 w-3.5" />
                  </span>
                </button>
                <div className="p-5 space-y-1.5">
                  <h3 className="font-display text-lg font-bold text-[#fff7e6]">{shot.title}</h3>
                  <p className="text-xs sm:text-sm text-[#b9b2a4] leading-relaxed">{shot.caption}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Tactical Map & Sub-zones */}
        <section className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 er-rule pb-4">
            <div>
              <p className="text-xs font-medium text-[#c5a059]">Surface Layout &amp; Routes</p>
              <h2 className="mt-0.5 font-display text-2xl sm:text-3xl font-bold text-[#fff7e6]">
                Six Interconnected Surface Grounds
              </h2>
            </div>
            <div className="text-xs text-slate-400 font-mono-num">
              Scout NPC: {npcs[0]?.name} · X:{npcs[0]?.x}, Z:{npcs[0]?.z}
            </div>
          </div>

          <div className="grid gap-8 lg:grid-cols-12 items-start">
            <div className="lg:col-span-6 space-y-4">
              <SurfaceCampMapPlateSvg />
              <div className="rounded-xl border border-slate-800 bg-[#0b1019] p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#f6d365]">
                  <Sparkles className="h-4 w-4" />
                  <span>Secret Cliffside Route: {passages[0]?.name}</span>
                </div>
                <p className="text-xs text-[#b9b2a4] leading-relaxed">
                  At X:{passages[0]?.x}, Z:{passages[0]?.z} (Floor 0, north-east above the Forge Yard), inspect the loose highland boulder seam to reveal the Hidden Giant Stash coffer containing a Rivet-Bound Longbow and Cinder-Core Forgestaff.
                </p>
              </div>
            </div>

            <div className="lg:col-span-6 divide-y divide-slate-800/80 rounded-xl er-surface px-5 py-2">
              {IRONFIST_SUBZONES.map((zone) => (
                <div key={zone.id} className="py-4 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num">
                    <span className="font-semibold text-[#c5a059]">{zone.levelRange}</span>
                    <span className="text-slate-400">{zone.coords}</span>
                  </div>
                  <h3 className="font-display text-base font-bold text-[#fff7e6]">{zone.name}</h3>
                  <p className="text-xs sm:text-sm text-[#b9b2a4] leading-relaxed">{zone.summary}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Warlord Boss Spotlight + Monsters */}
        <section className="space-y-6">
          <div className="er-rule pb-4">
            <p className="text-xs font-medium text-[#c5a059]">Highland Threats &amp; Ridge Commander</p>
            <h2 className="mt-0.5 font-display text-2xl sm:text-3xl font-bold text-[#fff7e6]">
              Ironfist Warlord &amp; Camp Bestiary ({monsters.length} Species)
            </h2>
          </div>

          <div className="grid gap-8 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-5 overflow-hidden rounded-xl er-surface">
              <button
                type="button"
                onClick={() => openIronfistLightbox('ironfistWarlord')}
                aria-label="Inspect Ironfist Warlord portrait fullscreen"
                className="group relative block h-full w-full text-left"
              >
                <ArtworkFrame
                  src={PORTAL_MEDIA.ironfistWarlord.src}
                  alt={PORTAL_MEDIA.ironfistWarlord.alt}
                  mediaType="concept"
                  showMediaTag
                  scrim
                  aspectClass="aspect-[3/4] lg:aspect-auto lg:h-full"
                  imgClassName="object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]"
                />
                <span className="pointer-events-none absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-md border border-slate-700/80 bg-[#080b11]/75 text-slate-200 opacity-0 transition-opacity group-hover:opacity-100">
                  <Expand className="h-3.5 w-3.5" />
                </span>
              </button>
            </div>

            <div className="lg:col-span-7 grid gap-3.5 sm:grid-cols-2 content-start">
              {monsters.map((m) => {
                const profile = getMonsterCombatProfile(m);
                return (
                  <article
                    key={m.id}
                    className="rounded-xl er-surface p-4 flex items-start gap-3"
                  >
                    <MonsterPortrait monsterId={m.id} size={58} />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-sm font-bold text-[#fff7e6] truncate">
                          {m.name}
                        </h3>
                        {m.isBoss && (
                          <span className="text-[11px] font-semibold text-rose-300 shrink-0">Boss</span>
                        )}
                      </div>
                      <p className="text-xs text-[#cbbda4] font-mono-num">
                        Lv.{m.level} · {profile.style} ({profile.rangeMeters}m)
                      </p>
                      <p className="text-[11px] text-slate-400 font-mono-num">
                        {m.maxHp.toLocaleString()} HP · {m.xpReward.toLocaleString()} XP · {m.attackMin}–{m.attackMax} dmg
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Loot-Only Gear & Outdoor Chests */}
        <section className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4 er-rule pb-4">
            <div>
              <p className="text-xs font-medium text-[#c5a059]">Forged Trophy Equipment</p>
              <h2 className="mt-0.5 font-display text-2xl font-bold text-[#fff7e6]">
                Giant-Crafted Gear ({items.length}) &amp; Outdoor Chests ({chests.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/items')}
              className="text-xs font-semibold text-[#f6d365] hover:underline"
            >
              Inspect in Items Database
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((it) => {
              const tokens = formatItemStatTokens(it);
              const obt = getItemObtainability(it.id);
              const color = RARITY_COLORS[it.rarity] || '#e2e8f0';
              return (
                <article
                  key={it.id}
                  className="rounded-xl er-surface p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="rounded-lg border border-slate-700/80 bg-[#080b11] p-1.5 shrink-0">
                      <ItemIcon itemId={it.id} size={38} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-display text-base font-bold truncate" style={{ color }}>
                        {it.name}
                      </h3>
                      <p className="text-xs text-slate-400 capitalize">
                        {it.rarity} · {formatVocationsLabel(it.allowedVocations)}
                        {it.minLevel ? ` · Lv.${it.minLevel}+` : ''}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-[#b9b2a4] leading-relaxed">{it.description}</p>
                  <div className="border-t border-slate-800/80 pt-2 space-y-1 text-xs">
                    {tokens.length > 0 && (
                      <div className="font-mono-num text-[#f6d365]">{tokens.join(' · ')}</div>
                    )}
                    <div className="flex items-center gap-1.5 text-[11px] text-amber-200/90">
                      <Swords className="h-3 w-3 shrink-0" />
                      <span>{obt.mode} (Not sold by merchants)</span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {chests.map((ch) => (
              <div
                key={ch.id}
                className="rounded-xl border border-slate-800 bg-[#0b1019] p-4 space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs font-mono-num text-[#c5a059]">
                  <span>Floor 0 (Outdoor)</span>
                  <span>X:{ch.x}, Z:{ch.z}</span>
                </div>
                <div className="font-display text-sm font-bold text-[#fff7e6]">{ch.name}</div>
                <div className="text-xs text-slate-400">
                  {ch.gold.toLocaleString()} gp ·{' '}
                  {ch.items.map((e) => `${e.qty}× ${ITEMS[e.itemId]?.name || e.itemId}`).join(' · ')}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Camp Landmarks & Quests */}
        <section className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4 er-rule pb-4">
            <div>
              <p className="text-xs font-medium text-[#c5a059]">Bram&apos;s Outpost Contracts</p>
              <h2 className="mt-0.5 font-display text-2xl font-bold text-[#fff7e6]">
                Ironfist Quests ({quests.length}) &amp; Atlas Waypoints ({landmarks.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/quests')}
              className="text-xs font-semibold text-[#f6d365] hover:underline"
            >
              View All Quests
            </button>
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            {quests.map((q) => (
              <article
                key={q.id}
                className="rounded-xl er-surface p-5 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="text-xs text-[#c5a059] font-medium">
                    Lv.{q.minLevel}+ · {q.giver}
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#fff7e6]">{q.title}</h3>
                  <p className="text-xs sm:text-sm text-[#b9b2a4] leading-relaxed">{q.story}</p>
                </div>
                <div className="border-t border-slate-800 pt-3 text-xs font-mono-num text-[#f6d365] space-y-1">
                  <div>
                    {q.rewardXp.toLocaleString()} XP · {q.rewardGold.toLocaleString()} gp
                  </div>
                  <div className="text-slate-300">
                    Item: {ITEMS[q.rewardItemId]?.name || q.rewardItemId}
                  </div>
                </div>
              </article>
            ))}
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {landmarks.map((lm) => (
              <div
                key={lm.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0b1019] px-3.5 py-2.5 text-xs"
              >
                <span className="flex items-center gap-2 min-w-0 font-medium text-[#e5dcc9]">
                  <MapPin className="h-3.5 w-3.5 text-[#c5a059] shrink-0" />
                  <span className="truncate">{lm.name}</span>
                </span>
                <span className="font-mono-num text-[11px] text-slate-400 shrink-0">
                  {lm.x},{lm.z}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <MediaLightbox
        items={IRONFIST_LIGHTBOX_GALLERY}
        activeIndex={lightboxIndex}
        onChangeIndex={(idx) => setLightboxIndex(idx)}
        onClose={() => setLightboxIndex(null)}
        onNavigate={onNavigate}
      />
    </div>
  );
};
