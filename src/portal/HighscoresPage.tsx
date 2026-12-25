import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Search, Trophy } from 'lucide-react';
import { getVocationDisplayName } from '../shared/portalCatalog';
import { getBreadcrumbTrail } from '../shared/portalShowcase';
import type { HighscoreCategory, HighscoreEntry } from '../shared/portalTypes';
import { portalApi } from '../services/portalApi';
import { PageBannerHeader, VocationGlyph } from './portalHelpers';

interface HighscoresPageProps {
  onNavigate: (path: string) => void;
}

const CATEGORIES: { id: HighscoreCategory; label: string }[] = [
  { id: 'experience', label: 'Experience' },
  { id: 'level', label: 'Level' },
  { id: 'magic', label: 'Magic Level' },
  { id: 'sword', label: 'Sword Fighting' },
  { id: 'axe', label: 'Axe Fighting' },
  { id: 'club', label: 'Club Fighting' },
  { id: 'distance', label: 'Distance Fighting' },
  { id: 'shielding', label: 'Shielding' },
  { id: 'fishing', label: 'Fishing' },
  { id: 'fist', label: 'Fist Fighting' },
  { id: 'achievements', label: 'Achievements' },
];

export const HighscoresPage: React.FC<HighscoresPageProps> = ({ onNavigate }) => {
  const [category, setCategory] = useState<HighscoreCategory>('experience');
  const [vocation, setVocation] = useState<string>('all');
  const [guild, setGuild] = useState<string>('all');
  const [availableGuilds, setAvailableGuilds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [worldName, setWorldName] = useState('Eldoria');
  const [entries, setEntries] = useState<HighscoreEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    portalApi
      .getHighscores({
        category,
        vocation,
        guild,
        search: search.trim(),
        sortDir,
        page,
        pageSize: 20,
      })
      .then((res) => {
        if (!active) return;
        setEntries(res.entries || []);
        setAvailableGuilds(res.availableGuilds || []);
        setTotalPages(res.totalPages || 1);
        setTotal(res.total || 0);
        setWorldName(res.world || 'Eldoria');
      })
      .catch(() => {
        if (active) setEntries([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [category, vocation, guild, search, sortDir, page]);

  const activeCategoryLabel = CATEGORIES.find((c) => c.id === category)?.label || 'Score';

  return (
    <div>
      <PageBannerHeader
        kicker={`World Rankings · ${worldName}`}
        title="Highscores"
        subtitle="Live authoritative standings ranked from actual player progression across Eldoria."
        breadcrumbs={getBreadcrumbTrail('/highscores')}
        onNavigate={onNavigate}
      />

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
        {/* Category Selector Tabs */}
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-800 bg-[#0e131d] p-2">
          {CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                data-testid={`hs-cat-${cat.id}`}
                onClick={() => {
                  setCategory(cat.id);
                  setPage(1);
                }}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#b8914c] text-[#090c12]'
                    : 'text-slate-300 hover:bg-[#161e2e] hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Filter Controls */}
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="flex flex-wrap gap-2 items-center flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Filter by character name..."
                className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-[#0b0f17] pl-9 pr-3 text-xs text-white outline-none focus:border-[#f6d365]"
              />
            </div>

            <select
              aria-label="Filter by vocation"
              value={vocation}
              onChange={(e) => {
                setVocation(e.target.value);
                setPage(1);
              }}
              className="min-h-[40px] rounded-lg border border-slate-700 bg-[#0b0f17] px-3 text-xs text-slate-200 outline-none focus:border-[#f6d365]"
            >
              <option value="all">All Classes</option>
              <option value="knight">Knights</option>
              <option value="paladin">Paladins</option>
              <option value="sorcerer">Mages</option>
              <option value="druid">Druids</option>
            </select>

            <select
              aria-label="Filter by guild"
              value={guild}
              onChange={(e) => {
                setGuild(e.target.value);
                setPage(1);
              }}
              className="min-h-[40px] rounded-lg border border-slate-700 bg-[#0b0f17] px-3 text-xs text-slate-200 outline-none focus:border-[#f6d365]"
            >
              <option value="all">All Guilds</option>
              <option value="none">No Guild</option>
              {availableGuilds.map((gName) => (
                <option key={gName} value={gName}>
                  {gName}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
              className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0b0f17] px-3 text-xs font-medium text-slate-200 hover:border-[#c5a059]"
            >
              {sortDir === 'desc' ? <ArrowDown className="h-3.5 w-3.5" /> : <ArrowUp className="h-3.5 w-3.5" />}
              <span>{sortDir === 'desc' ? 'Highest First' : 'Lowest First'}</span>
            </button>
          </div>

          <div className="font-mono-num text-xs text-slate-400">
            Showing {entries.length} of {total} ranked characters
          </div>
        </div>

        {/* Highscores Table */}
        <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0e131d]">
          {loading ? (
            <div className="p-8 text-sm text-slate-400">Fetching live highscores...</div>
          ) : entries.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Trophy className="mx-auto h-6 w-6 text-slate-500" />
              <p className="text-sm text-slate-400">
                No characters match the selected filters yet.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-[#121824] text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-semibold w-16">Rank</th>
                    <th className="px-4 py-3 font-semibold">Name</th>
                    <th className="px-4 py-3 font-semibold">Vocation</th>
                    <th className="px-4 py-3 font-semibold">Guild</th>
                    <th className="px-4 py-3 font-semibold">World</th>
                    <th className="px-4 py-3 font-semibold text-right">Level</th>
                    <th className="px-4 py-3 font-semibold text-right">{activeCategoryLabel}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {entries.map((row) => (
                    <tr
                      key={row.characterId}
                      onClick={() => onNavigate(`/characters/${encodeURIComponent(row.name)}`)}
                      className="cursor-pointer hover:bg-[#141c2b] transition-colors"
                    >
                      <td className="px-4 py-3 font-mono-num font-bold text-[#c5a059]">
                        #{row.rank}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#f0ece2] hover:text-[#f6d365]">
                            {row.name}
                          </span>
                          {row.online && (
                            <span className="text-[10px] font-semibold text-emerald-400">Online</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        <span className="inline-flex items-center gap-1.5">
                          <VocationGlyph vocation={row.vocation} className="h-3.5 w-3.5" />
                          {getVocationDisplayName(row.vocation)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        {row.guildName ? (
                          <span className="text-[#c5a059]">
                            [{row.guildTag}] {row.guildName}
                          </span>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-400">{row.world}</td>
                      <td className="px-4 py-3 text-right font-mono-num text-slate-200">{row.level}</td>
                      <td className="px-4 py-3 text-right font-mono-num font-bold text-[#f6d365]">
                        {row.scoreLabel}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-700 px-3 py-1.5 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-slate-700 px-3 py-1.5 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
