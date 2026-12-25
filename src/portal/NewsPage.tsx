import React, { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { portalApi } from '../services/portalApi';
import { getBreadcrumbTrail } from '../shared/portalShowcase';
import type { NewsArticle } from '../shared/portalTypes';
import { PORTAL_MEDIA, type PortalMediaAsset } from './mediaLibrary';
import { ArtworkFrame } from './PortalArtwork';
import { PageBannerHeader, formatDateTime } from './portalHelpers';

interface NewsPageProps {
  onNavigate?: (path: string) => void;
}

const CATEGORIES: ('All' | NewsArticle['category'])[] = [
  'All',
  'Update',
  'Patch Notes',
  'World Event',
  'Community',
];

interface CuratedDispatch {
  article: NewsArticle;
  media: PortalMediaAsset;
  ctaLabel?: string;
  ctaPath?: string;
  dispatchLabel?: string;
}

const CURATED_EXPANSION_DISPATCHES: CuratedDispatch[] = [
  {
    dispatchLabel: 'Underground Visual Update · Floors -1 to -5',
    media: PORTAL_MEDIA.abyssVolcanicCavern,
    ctaLabel: 'Explore Continent Atlas',
    ctaPath: '/world',
    article: {
      id: 'dispatch_underground_visual_update',
      category: 'Update',
      title: 'Complete Underground World Visual Upgrade Across Floors -1 to -5',
      summary:
        'Every cave, crypt, grotto, and abyss chamber now shines with balanced lighting, glowing crystal formations, carved stone reliefs, braziers, runes, and atmospheric depth.',
      content:
        'All five subterranean floors have received a full additive visual overhaul while preserving 100% of existing maps, spawns, player saves, stairs, portals, and quests.\n\n' +
        'Key Visual Improvements:\n' +
        '• Rich Floor-Themed Environments: Ancient temple ruins on Floor -1, crystal-lit limestone grottos on Floor -2, candlelit crypts on Floor -3, catacombs on Floor -4, and molten obsidian depths on Floor -5.\n' +
        '• Balanced Subterranean Visibility: Enhanced ambient fill, warm brazier accents, and emissive mineral clusters ensure clear readability in every passage without sacrificing dungeon atmosphere.',
      author: 'Eldoria Cartography Guild',
      publishedAt: 0,
      updatedAt: 0,
      pinned: true,
    },
  },
  {
    dispatchLabel: 'Major Surface Expansion · Outdoor Lv. 20–40',
    media: PORTAL_MEDIA.ironfistPanorama,
    ctaLabel: 'Open Ironfist Camp Guide',
    ctaPath: '/locations/ironfist-camp',
    article: {
      id: 'dispatch_ironfist_giant_camp',
      category: 'Update',
      title: 'The Ironfist Giant Camp Opens East of Darkwood Forest',
      summary:
        'A vast 100% outdoor surface hunting settlement (Floor 0, Lv. 20–40) expands the eastern continent with 7 camp creatures, roaring blacksmith forges, Quartermaster Bram contracts, hidden cliff boulders, and the Lv. 39 Ironfist Warlord.',
      content:
        'Cross the highland caravan trail east of Oathbreaker Bastion to reach the fortified timber gate of Ironfist Giant Camp—set completely outdoors on Surface Floor 0.\n\n' +
        'Key Additions:\n' +
        '• Seven Surface Threats (Lv. 20–39): Ember Wasps, Pale Wisps, Ironfist Giants, Ironfist Forgehands, Stoneback Maulers, Ironfist Guards, and the Ironfist Warlord Boss.\n' +
        '• Six Interconnected Outdoor Grounds: Caravan Approach & Bram Outpost, Outer Perimeter & Livestock Pen, Ruined Caravan Battlefield, Blacksmith Forge Yard, Giant Sparring Ground, Central Encampment, and Warlord Stronghold Terrace.\n' +
        '• Ten Loot-Only Forge Relics & Three Contracts: Including Ironfist Warlord Cleaver, Ironfist Forgehammer, Rivet-Bound Longbow, Cinder-Core Forgestaff, Ironfist Riveted Hauberk, and 4 outdoor treasure chests.',
      author: 'Eldoria Cartography Guild',
      publishedAt: 0,
      updatedAt: 0,
      pinned: true,
    },
  },
  {
    dispatchLabel: 'Major Subterranean Update · Floors 0 to -5',
    media: PORTAL_MEDIA.cathedralExterior,
    ctaLabel: 'Open Forgotten Cathedral Guide',
    ctaPath: '/locations/forgotten-cathedral',
    article: {
      id: 'dispatch_forgotten_cathedral',
      category: 'Update',
      title: 'The Forgotten Cathedral Awaits Beneath Darkwood Forest',
      summary:
        'Step down from the Ruined Cathedral Courtyard (X:451, Z:-21) through five descending subterranean floors (-1 to -5) sealed by four ancient switches and ruled by Lv. 108 Arch-Confessor Vespera.',
      content:
        'Brother Lucian keeps solitary watch outside a shattered Gothic spire inside Darkwood Forest. Below lies a multi-level dungeon sanctuary built across five connected floors.\n\n' +
        'Dungeon Highlights:\n' +
        '• Five Descending Depths (-1 Upper Ruins to -5 The Sealed Abyss): Scaling cleanly from Lv. 20–40 cloisters down through Flooded Cisterns, Corrupted Transepts, Vampire Catacombs, and the Abyss Sea causeway.\n' +
        '• Four Ritual Seals & Secret Masonry Walls: Ignite the Bell of Ash, Ledger of Sighs, Chalice of Veils, and Key of the Sealed Witness to unseal the Floor -5 Abyss Gate.\n' +
        '• Ten Cathedral Foes & Six Loot-Only Relics: Confront Ash-Cloaked Acolytes, Blood Clerics, Choir Banshees, Sanctum Warlocks, and Arch-Confessor Vespera (Lv. 108).',
      author: 'Eldoria Chroniclers',
      publishedAt: 0,
      updatedAt: 0,
      pinned: true,
    },
  },
  {
    dispatchLabel: 'Subterranean Overhaul · Floors -1 to -3',
    media: PORTAL_MEDIA.undergroundCaverns,
    ctaLabel: 'Inspect Continent Atlas',
    ctaPath: '/world',
    article: {
      id: 'dispatch_underground_overhaul',
      category: 'Patch Notes',
      title: 'Continuous Multi-Level Cavern Networks & Dungeon Atmosphere',
      summary:
        'Subterranean Floors -1, -2, and -3 now feature broad interconnected stone chambers, twisting mine rails, underground lake bridges, and curated monster ecology packs.',
      content:
        'Isolated pockets across the lower caverns have been seamlessly expanded into navigable subterranean arteries connecting Eldoria, Aetherport, and the northern tombs.\n\n' +
        'Explorer Improvements:\n' +
        '• Continuous winding passages, mushroom groves, flooded grottos, and elevated bridges spanning -1 through -3.\n' +
        '• Preserved every original portal, stair shaft, NPC, quest reference, and existing player coordinate.',
      author: 'Eldoria Cartography Guild',
      publishedAt: 0,
      updatedAt: 0,
      pinned: false,
    },
  },
  {
    dispatchLabel: 'Northern Continent Update · Safe City of Egypt',
    media: PORTAL_MEDIA.egyptSandsPhoto,
    ctaLabel: 'Browse Bestiary & Drops',
    ctaPath: '/creatures',
    article: {
      id: 'news_north_desert_egypt_expansion',
      category: 'Update',
      title: 'The Great North Desert, City of Egypt & Pharaoh Akhenor',
      summary:
        'Venture north from Eldoria into the sunlit Nile valley featuring the protected city of Egypt, pyramids, the Great Sphinx, 8 desert caves (F-1 to -3), and Lv. 100 Pharaoh Akhenor.',
      content:
        'Travel north past Eldoria through the Northern Desert Pass across dunes, oases, and canyon ruins to reach Egypt City and the Nile Riverfront.\n\n' +
        'Highlights:\n' +
        '• Safe City of Egypt with Protection Zone, Temple of the Sun respawn anchor, Nile Harbor, feluccas, bridges, and 9 merchants & quest NPCs.\n' +
        '• Shovel dig spots, sunlit rope shafts, secret walls, buried traps, and Lv. 50–100 desert enemies culminating in Pharaoh Akhenor.',
      author: 'Eldoria Council',
      publishedAt: Date.parse('2026-12-18T12:00:00.000Z'),
      updatedAt: Date.parse('2026-12-18T12:00:00.000Z'),
      pinned: false,
    },
  },
];

export const NewsPage: React.FC<NewsPageProps> = ({ onNavigate }) => {
  const [serverArticles, setServerArticles] = useState<NewsArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<'All' | NewsArticle['category']>('All');

  useEffect(() => {
    let active = true;
    portalApi
      .getNews()
      .then((res) => {
        if (!active) return;
        setServerArticles(res.articles || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const curatedIds = new Set(CURATED_EXPANSION_DISPATCHES.map((d) => d.article.id));
  const mergedEntries: CuratedDispatch[] = [
    ...CURATED_EXPANSION_DISPATCHES,
    ...serverArticles
      .filter((a) => !curatedIds.has(a.id))
      .map((article) => ({
        article,
        media: PORTAL_MEDIA.heroCitadel,
      })),
  ];

  const filtered =
    category === 'All'
      ? mergedEntries
      : mergedEntries.filter((e) => e.article.category === category);

  return (
    <div>
      <PageBannerHeader
        kicker="Realm Chronicles"
        title="News & World Chronicles"
        subtitle="Official dispatches, world expansions, patch updates, and regional exploration guides across Eternal Realms."
        breadcrumbs={getBreadcrumbTrail('/news')}
        onNavigate={onNavigate}
      />

      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                category === cat
                  ? 'border-[#f6d365] bg-[#1e2636] text-[#f6d365]'
                  : 'border-slate-800 bg-[#0e131d] text-slate-300 hover:border-slate-700'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {loading && serverArticles.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-5 text-xs text-slate-400">
            Syncing live chronicles...
          </div>
        ) : null}

        {filtered.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-8 text-sm text-slate-400">
            No announcements in this category yet.
          </div>
        ) : (
          <div className="space-y-6">
            {filtered.map(({ article: post, media, ctaLabel, ctaPath, dispatchLabel }) => (
              <article
                key={post.id}
                className="overflow-hidden rounded-xl border border-slate-800 bg-[#0e131d]"
              >
                <div className="grid md:grid-cols-12 items-stretch">
                  <div className="md:col-span-5">
                    <ArtworkFrame
                      src={media.src}
                      alt={media.alt}
                      mediaType={media.mediaType}
                      showMediaTag
                      scrim
                      aspectClass="aspect-[16/9] md:aspect-auto md:h-full"
                    />
                  </div>
                  <div className="md:col-span-7 p-6 space-y-3 flex flex-col justify-between">
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span className="font-semibold text-[#c5a059]">{post.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {post.publishedAt > 0
                            ? formatDateTime(post.publishedAt)
                            : dispatchLabel || 'Expansion Dispatch'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>By {post.author}</span>
                      </div>
                      <h2 className="font-display text-xl sm:text-2xl font-bold text-[#fff7e6]">
                        {post.title}
                      </h2>
                      <p className="text-sm font-medium text-[#d5cab6]">{post.summary}</p>
                      <div className="border-t border-slate-800/80 pt-3 text-xs sm:text-sm leading-relaxed text-[#b9b2a4] whitespace-pre-line">
                        {post.content}
                      </div>
                    </div>

                    {ctaLabel && ctaPath && onNavigate && (
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => onNavigate(ctaPath)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#f6d365] hover:underline"
                        >
                          <span>{ctaLabel}</span>
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
