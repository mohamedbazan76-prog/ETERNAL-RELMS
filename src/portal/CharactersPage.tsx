import React, { useEffect, useState } from 'react';
import { Award, Search, Shield, Users } from 'lucide-react';
import {
  APPEARANCE_PRESETS,
  ITEMS,
  VOCATIONS,
  ZONES,
  getDefaultAppearanceForVocation,
  xpForLevel,
  type EquipSlot,
} from '../shared/gameData';
import { getVocationDisplayName } from '../shared/portalCatalog';
import { getBreadcrumbTrail } from '../shared/portalShowcase';
import type { PublicCharacterProfile } from '../shared/portalTypes';
import { portalApi } from '../services/portalApi';
import { ItemIcon } from '../components/ItemIcon';
import { PageBannerHeader, VocationGlyph, formatDateTime, formatShortDate } from './portalHelpers';

interface CharactersPageProps {
  selectedNameOrId?: string;
  onNavigate: (path: string) => void;
}

const EQUIP_GRID: { slot: EquipSlot; label: string }[] = [
  { slot: 'amulet', label: 'Amulet' },
  { slot: 'head', label: 'Helmet' },
  { slot: 'backpack', label: 'Backpack' },
  { slot: 'weapon', label: 'Weapon' },
  { slot: 'armor', label: 'Armor' },
  { slot: 'shield', label: 'Shield' },
  { slot: 'ring', label: 'Ring' },
  { slot: 'legs', label: 'Legs' },
  { slot: 'ammo', label: 'Ammo' },
  { slot: 'boots', label: 'Boots' },
];

const ALL_SKILL_ROWS: { key: keyof PublicCharacterProfile['skills']; label: string }[] = [
  { key: 'magic', label: 'Magic Level' },
  { key: 'sword', label: 'Sword Fighting' },
  { key: 'axe', label: 'Axe Fighting' },
  { key: 'club', label: 'Club Fighting' },
  { key: 'distance', label: 'Distance Fighting' },
  { key: 'shielding', label: 'Shielding' },
  { key: 'fist', label: 'Fist Fighting' },
  { key: 'fishing', label: 'Fishing' },
];

export const CharactersPage: React.FC<CharactersPageProps> = ({
  selectedNameOrId,
  onNavigate,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [directory, setDirectory] = useState<PublicCharacterProfile[]>([]);
  const [onlineCount, setOnlineCount] = useState(0);
  const [profile, setProfile] = useState<PublicCharacterProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    if (selectedNameOrId) {
      portalApi
        .getCharacterProfile(selectedNameOrId)
        .then((res) => {
          if (active) setProfile(res.profile);
        })
        .catch((err) => {
          if (active) {
            setProfile(null);
            setError(err instanceof Error ? err.message : 'Character not found.');
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      setProfile(null);
      portalApi
        .listCharacters(searchQuery.trim())
        .then((res) => {
          if (active) {
            setDirectory(res.characters || []);
            setOnlineCount(res.onlineCount || 0);
          }
        })
        .catch((err) => {
          if (active) {
            setDirectory([]);
            setError(err instanceof Error ? err.message : 'Unable to load character directory.');
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }

    return () => {
      active = false;
    };
  }, [selectedNameOrId, searchQuery]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      onNavigate(`/characters/${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  if (selectedNameOrId) {
    const prevXp = profile ? xpForLevel(profile.level) : 0;
    const nextXp = profile ? xpForLevel(profile.level + 1) : 100;
    const xpPct = profile
      ? Math.max(0, Math.min(100, ((profile.xp - prevXp) / Math.max(1, nextXp - prevXp)) * 100))
      : 0;

    return (
      <div>
        <PageBannerHeader
          kicker="Character Dossier"
          title={profile ? profile.name : selectedNameOrId}
          subtitle={
            profile
              ? `Level ${profile.level} ${getVocationDisplayName(profile.vocation)} · ${ZONES[profile.zone]?.name || profile.zone}`
              : 'Public character record on Eldoria'
          }
          breadcrumbs={getBreadcrumbTrail(`/characters/${encodeURIComponent(profile ? profile.name : selectedNameOrId)}`)}
          onNavigate={onNavigate}
          rightSlot={
            <button
              type="button"
              onClick={() => onNavigate('/characters')}
              className="rounded-lg border border-slate-700 bg-[#101622] px-4 py-2 text-xs font-semibold text-[#d5cab6] hover:border-[#c5a059]"
            >
              Back to Directory
            </button>
          }
        />

        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
          {loading ? (
            <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-8 text-sm text-slate-400">
              Loading character profile...
            </div>
          ) : error || !profile ? (
            <div className="rounded-xl border border-red-500/40 bg-[#140e12] p-8 space-y-4">
              <p className="text-sm text-red-200">{error || 'Character not found.'}</p>
              <button
                type="button"
                onClick={() => onNavigate('/characters')}
                className="rounded-lg bg-[#b8914c] px-4 py-2 text-xs font-bold text-[#090c12]"
              >
                Search Characters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              {/* Left Column: Summary, Vitals, Skills */}
              <div className="lg:col-span-7 space-y-6">
                <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#c5a059]/60 bg-[#161e2e]">
                        <VocationGlyph vocation={profile.vocation} className="h-6 w-6" />
                      </div>
                      <div>
                        <h2 className="font-display text-2xl font-bold text-[#fff7e6]">
                          {profile.name}
                        </h2>
                        <div className="text-xs text-[#cbbda4]">
                          Level {profile.level} {getVocationDisplayName(profile.vocation)}
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      <span
                        className={`text-xs font-semibold ${
                          profile.online ? 'text-emerald-400' : 'text-slate-400'
                        }`}
                      >
                        {profile.online ? 'Online Now' : 'Offline'}
                      </span>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        World: Eldoria
                      </div>
                    </div>
                  </div>

                  {/* Key Information Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                    <div>
                      <div className="text-slate-400">Experience</div>
                      <div className="mt-0.5 font-mono-num font-semibold text-[#f0ece2]">
                        {profile.xp.toLocaleString()} XP
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Health / Mana</div>
                      <div className="mt-0.5 font-mono-num font-semibold text-[#f0ece2]">
                        {profile.maxHp} HP · {profile.maxMp} MP
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Residence / Zone</div>
                      <div className="mt-0.5 font-semibold text-[#f0ece2]">
                        {ZONES[profile.zone]?.name || profile.zone}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Guild Membership</div>
                      <div className="mt-0.5 font-semibold text-[#f6d365]">
                        {profile.guild ? (
                          <button
                            type="button"
                            onClick={() => onNavigate(`/guilds/${encodeURIComponent(profile.guild!.id)}`)}
                            className="hover:underline text-left"
                          >
                            {profile.guild.rank} of [{profile.guild.tag}] {profile.guild.name}
                          </button>
                        ) : (
                          <span className="text-slate-400 font-normal">None</span>
                        )}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Monsters Slain / Defeats</div>
                      <div className="mt-0.5 font-mono-num text-[#d5cab6]">
                        {profile.monstersKilled} slain · {profile.deaths} deaths
                        {profile.lastKiller ? ` (last: ${profile.lastKiller})` : ''}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Appearance</div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[#d5cab6]">
                        {(() => {
                          const app = profile.appearance || getDefaultAppearanceForVocation(profile.vocation);
                          const skin = APPEARANCE_PRESETS.skinTone[app.skinTone];
                          const hair = APPEARANCE_PRESETS.hairColor[app.hairColor];
                          const cloak = APPEARANCE_PRESETS.cloakAccent[app.cloakAccent];
                          return (
                            <>
                              <span title={`Skin: ${skin.label}`} className="h-3 w-3 rounded-full border border-white/25" style={{ backgroundColor: skin.hex }} />
                              <span title={`Hair: ${hair.label}`} className="h-3 w-3 rounded-full border border-white/25" style={{ backgroundColor: hair.hex }} />
                              <span title={`Cloak: ${cloak.label}`} className="h-3 w-3 rounded-full border border-white/25" style={{ backgroundColor: cloak.hex }} />
                              <span className="truncate">{cloak.label.split(' ')[0]} Cloak</span>
                            </>
                          );
                        })()}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Last Login</div>
                      <div className="mt-0.5 text-[#d5cab6]">{formatDateTime(profile.lastLoginAt)}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Created</div>
                      <div className="mt-0.5 text-[#d5cab6]">{formatShortDate(profile.createdAt)}</div>
                    </div>
                  </div>

                  {/* Level Progress */}
                  <div className="space-y-1.5 border-t border-slate-800 pt-4">
                    <div className="flex justify-between text-[11px] font-mono-num text-slate-400">
                      <span>Progress to Level {profile.level + 1}</span>
                      <span>{xpPct.toFixed(1)}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div className="h-full bg-[#e4be6d]" style={{ width: `${xpPct}%` }} />
                    </div>
                  </div>
                </div>

                {/* Skills Table */}
                <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-6 space-y-4">
                  <h3 className="font-display text-lg font-bold text-[#fff7e6]">Combat &amp; Craft Skills</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3">
                    {ALL_SKILL_ROWS.map((row) => {
                      const sk = profile.skills[row.key] || { level: 10, progress: 0 };
                      return (
                        <div key={row.key} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-slate-300">{row.label}</span>
                            <span className="font-mono-num font-bold text-[#f6d365]">{sk.level}</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                            <div
                              className="h-full bg-[#c5a059]"
                              style={{ width: `${Math.max(2, Math.min(100, sk.progress || 0))}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right Column: Equipment Paper-Doll + Achievements */}
              <div className="lg:col-span-5 space-y-6">
                <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-6 space-y-4">
                  <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
                    <Shield className="h-4 w-4 text-[#c5a059]" />
                    <h3 className="font-display text-lg font-bold text-[#fff7e6]">Equipped Gear</h3>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    {EQUIP_GRID.map(({ slot, label }) => {
                      const itemId = profile.equipment?.[slot];
                      const def = itemId ? ITEMS[itemId] : undefined;
                      return (
                        <div
                          key={slot}
                          title={def ? `${def.name}: ${def.description}` : `${label} (Empty)`}
                          className="flex flex-col items-center justify-center rounded-lg border border-slate-800 bg-[#090d14] p-2.5 text-center min-h-[82px]"
                        >
                          {def ? (
                            <>
                              <ItemIcon itemId={def.id} size={34} />
                              <span className="mt-1.5 w-full truncate text-[10.5px] font-medium text-[#e5dcc9]">
                                {def.name}
                              </span>
                            </>
                          ) : (
                            <span className="text-[10px] text-slate-600">{label}</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Achievements */}
                <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <div className="flex items-center gap-2">
                      <Award className="h-4 w-4 text-[#f6d365]" />
                      <h3 className="font-display text-lg font-bold text-[#fff7e6]">Achievements</h3>
                    </div>
                    <span className="font-mono-num text-xs font-semibold text-[#f6d365]">
                      {profile.achievementPoints} pts
                    </span>
                  </div>

                  {profile.achievements.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      No achievements unlocked yet. Complete quests, advance levels, or join a guild.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-800/80">
                      {profile.achievements.map((ach) => (
                        <div key={ach.id} className="py-2.5 flex items-start justify-between gap-3">
                          <div>
                            <div className="text-xs font-semibold text-[#f0ece2]">{ach.title}</div>
                            <div className="text-[11px] text-slate-400">{ach.description}</div>
                          </div>
                          <span className="font-mono-num text-[11px] font-semibold text-[#c5a059] shrink-0">
                            +{ach.points}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageBannerHeader
        kicker="Community Directory"
        title="Characters"
        subtitle={`Inspect any hero on Eldoria. Currently ${onlineCount} adventurer(s) online in the world.`}
        breadcrumbs={getBreadcrumbTrail('/characters')}
        onNavigate={onNavigate}
      />

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
        <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search character by exact or partial name..."
              className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-[#0b0f17] pl-10 pr-4 text-sm text-white outline-none focus:border-[#f6d365]"
            />
          </div>
          <button
            type="submit"
            className="min-h-[42px] rounded-lg bg-[#b8914c] px-5 font-display text-xs font-bold text-[#090c12] hover:bg-[#cca358]"
          >
            Lookup Character
          </button>
        </form>

        <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0e131d]">
          {loading ? (
            <div className="p-8 text-sm text-slate-400">Loading characters...</div>
          ) : error ? (
            <div className="p-8 text-sm text-red-300">
              {error}
            </div>
          ) : directory.length === 0 ? (
            <div className="p-8 text-sm text-slate-400">
              No characters found matching your query.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-[#121824] text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Character</th>
                    <th className="px-4 py-3 font-semibold">Vocation</th>
                    <th className="px-4 py-3 font-semibold text-right">Level</th>
                    <th className="px-4 py-3 font-semibold text-right">Experience</th>
                    <th className="px-4 py-3 font-semibold">Guild</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {directory.map((ch) => (
                    <tr
                      key={ch.id}
                      onClick={() => onNavigate(`/characters/${encodeURIComponent(ch.name)}`)}
                      className="cursor-pointer hover:bg-[#141c2b] transition-colors"
                    >
                      <td className="px-4 py-3 font-semibold text-[#f0ece2]">
                        <span className="hover:text-[#f6d365]">{ch.name}</span>
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        <span className="inline-flex items-center gap-1.5">
                          <VocationGlyph vocation={ch.vocation} className="h-3.5 w-3.5" />
                          {getVocationDisplayName(ch.vocation)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num font-bold text-[#f6d365]">
                        {ch.level}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num text-slate-300">
                        {ch.xp.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        {ch.guild ? (
                          <span className="inline-flex items-center gap-1 text-[#c5a059]">
                            <Users className="h-3 w-3" /> [{ch.guild.tag}] {ch.guild.name}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={ch.online ? 'font-semibold text-emerald-400' : 'text-slate-500'}>
                          {ch.online ? 'Online' : 'Offline'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
