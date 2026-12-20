import React, { useEffect, useState } from 'react';
import { portalApi } from '../services/portalApi';
import type { NewsArticle } from '../shared/portalTypes';
import { PageBannerHeader, formatDateTime } from './portalHelpers';

const CATEGORIES: ('All' | NewsArticle['category'])[] = [
  'All',
  'Update',
  'Patch Notes',
  'World Event',
  'Community',
];

const EXPANSION_NEWS_ENTRY: NewsArticle = {
  id: 'news_north_desert_egypt_expansion',
  category: 'Update',
  title: 'Expansion Live: The Great North Desert, City of Egypt & Pharaoh Akhenor',
  summary:
    'A vast northern desert continent is now reachable on foot from Eldoria, featuring the safe city of Egypt, an animated Nile River with feluccas and twin bridges, pyramids, the Great Sphinx, 8 hunting grounds, 8 multi-floor caves (F-1 to F-3), and the Lv.100 Pharaoh Akhenor boss.',
  content:
    'Venture north past Eldoria through the Northern Desert Pass ("Recommended level 50+") — a 4–5 minute journey on foot across winding caravan dunes, oases, and canyon passes.\n\n' +
    'Highlights:\n' +
    '• Safe City of Egypt: Protection Zone with walls, Royal Palace, Temple of the Sun (respawn anchor), Depot, Bank, Market Square, Armory, Magic Shop, Bakery, residential houses, Nile Harbor, and 9 new NPCs.\n' +
    '• Nile & Monuments: Animated Nile River ripples, sailing felucca boats, twin arched stone bridges, swaying date palms, 3 monumental pyramids, the Great Desert Sphinx, obelisks, and ruins.\n' +
    '• 8 Hunting Grounds & 8 Large Multi-Floor Caves (F-1 to -3): Scarab Badlands, Scorpion Gulch, Sun-Bleached Ruins, Nomad Oasis Camp, Jackal Ridge, Obelisk Terrace, Sphinx Necropolis, Royal Nile Marsh — plus Sunken Scarab Warren, Scorpion Chasm, Sunless Aquifer, Buried Treasury Labyrinth, Obelisk Catacombs, Sphinx Undervault, Great Pyramid Crypts, and Forgotten Tomb of Osiris.\n' +
    '• Classic Exploration Mechanics: Shovel dig spots, sunlit rope shafts, secret illusion walls, hidden treasure chests, and authoritative underground floor traps (spike plates and poison dart vents).\n' +
    '• Lv.50–100+ Monsters & Boss: Sunlit Scarabs, Dune Scorpions, Desert Raiders, Dune Jackals, Crypt Mummies, Anubis Sentinels, Sandstorm Wraiths, Solar Priestesses, Obsidian Scarabs (Elite), Royal Mummies (Elite), Sphinx Guardians (Elite), and Pharaoh Akhenor (Lv.100 Boss) — each with a bespoke 3D model and matching Bestiary portrait.\n' +
    '• New High-Tier Gear & Quests: Khopesh of the Sun, Anubis Waraxe, Ra\'s Judgment Maul, Horus Recurve Bow, Nile Archstaff, Crown of Akhenor, Scarab Carapace Plate, Sunshield Aegis, Golden Ankh Amulet, Ring of the Nile, Pharaoh\'s Signet, Supreme Potions, and the Wrath of Pharaoh Akhenor quest.\n\n' +
    'All existing cities, accounts, characters, items, depots, gold, guilds, and legacy data remain 100% preserved and untouched.',
  author: 'Eldoria Council',
  publishedAt: Date.parse('2026-12-18T12:00:00.000Z'),
  updatedAt: Date.parse('2026-12-18T12:00:00.000Z'),
  pinned: true,
};

export const NewsPage: React.FC = () => {
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<'All' | NewsArticle['category']>('All');

  useEffect(() => {
    let active = true;
    portalApi
      .getNews()
      .then((res) => {
        if (!active) return;
        const loaded = res.articles || [];
        const hasExpansion = loaded.some((a) => a.id === EXPANSION_NEWS_ENTRY.id);
        setArticles(hasExpansion ? loaded : [EXPANSION_NEWS_ENTRY, ...loaded]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered =
    category === 'All' ? articles : articles.filter((a) => a.category === category);

  return (
    <div>
      <PageBannerHeader
        kicker="Realm Chronicles"
        title="News & World Announcements"
        subtitle="Official patches, realm events, and dispatches from Eldoria Council."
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

        {loading ? (
          <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-8 text-sm text-slate-400">
            Loading chronicles...
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-8 text-sm text-slate-400">
            No announcements in this category yet.
          </div>
        ) : (
          <div className="space-y-5">
            {filtered.map((post) => (
              <article
                key={post.id}
                className="rounded-xl border border-slate-800 bg-[#0e131d] p-6 sm:p-8 space-y-3"
              >
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span className="font-semibold text-[#c5a059]">{post.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatDateTime(post.publishedAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span>By {post.author}</span>
                  {post.pinned && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#f6d365]">Pinned Dispatch</span>
                    </>
                  )}
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#fff7e6]">
                  {post.title}
                </h2>
                <p className="text-sm font-medium text-[#d5cab6]">{post.summary}</p>
                <div className="border-t border-slate-800/80 pt-3 text-sm leading-relaxed text-[#b9b2a4] whitespace-pre-line">
                  {post.content}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
