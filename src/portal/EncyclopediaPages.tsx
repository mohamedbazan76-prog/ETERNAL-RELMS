import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronRight, Lock, Search } from 'lucide-react';
import {
  ITEMS,
  MONSTER_TEMPLATES,
  QUESTS,
  normalizeQuestProgress,
  type ItemDef,
  type MonsterTemplate,
} from '../shared/gameData';
import {
  formatItemStatTokens,
  formatVocationsLabel,
  getItemChestSources,
  getItemDropSources,
  getItemObtainability,
  getItemQuestSources,
  getMonsterCombatProfile,
  getMonsterRegionInfo,
  getQuestRegionInfo,
  type PortalRegionFilterId,
} from '../shared/portalCatalog';
import { getBreadcrumbTrail } from '../shared/portalShowcase';
import type { AccountCharacterSummary, PublicCharacterProfile } from '../shared/portalTypes';
import { portalApi } from '../services/portalApi';
import { ItemIcon } from '../components/ItemIcon';
import { MonsterPortrait } from '../components/MonsterPortrait';
import { QuestEmblemIllustration } from './PortalArtwork';
import { ItemInspectModal, ItemPreviewImage, ItemShowcaseCard } from './ItemPreview3D';
import {
  MonsterInspectModal,
  MonsterPreviewImage,
  getMonsterTierTheme,
} from './MonsterPreview3D';
import { PageBannerHeader } from './portalHelpers';

// ==================== CREATURES BESTIARY ====================
const REGION_FILTER_OPTIONS: { id: PortalRegionFilterId; label: string }[] = [
  { id: 'all', label: 'All Regions' },
  { id: 'forgotten_cathedral', label: 'Forgotten Cathedral' },
  { id: 'ironfist_camp', label: 'Ironfist Camp (Surface)' },
  { id: 'underworld_caves', label: 'Underground Caves' },
  { id: 'egypt_region', label: 'Egypt & North Desert' },
  { id: 'darkwood_frontier', label: 'Darkwood Frontier' },
  { id: 'aetherport', label: 'Aetherport' },
  { id: 'solis_sea', label: 'Azure Sea & Solis' },
  { id: 'eldoria_heartlands', label: 'Eldoria Heartlands' },
];

export const CreaturesPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  const [search, setSearch] = useState('');
  const [regionFilter, setRegionFilter] = useState<PortalRegionFilterId>('all');
  const [inspectedItem, setInspectedItem] = useState<ItemDef | null>(null);
  const [inspectedMonster, setInspectedMonster] = useState<MonsterTemplate | null>(null);
  const [levelBracket, setLevelBracket] = useState<'all' | '1-19' | '20-39' | '40-74' | '75+'>('all');
  const [combatFilter, setCombatFilter] = useState<'all' | 'bosses' | 'ranged' | 'melee' | 'conditions'>('all');
  const [spawns, setSpawns] = useState<
    Record<string, { spawnCount: number; coordinates: { x: number; z: number }[] }>
  >({});

  useEffect(() => {
    portalApi
      .getCreatureSpawns()
      .then((res) => setSpawns(res.spawns || {}))
      .catch(() => {});
  }, []);

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.values(MONSTER_TEMPLATES)
      .filter((m) => {
        if (regionFilter !== 'all') {
          const r = getMonsterRegionInfo(m.id, m.zone);
          if (r.filterId !== regionFilter) return false;
        }
        if (levelBracket === '1-19' && m.level >= 20) return false;
        if (levelBracket === '20-39' && (m.level < 20 || m.level >= 40)) return false;
        if (levelBracket === '40-74' && (m.level < 40 || m.level >= 75)) return false;
        if (levelBracket === '75+' && m.level < 75) return false;

        const profile = getMonsterCombatProfile(m);
        if (combatFilter === 'bosses' && !m.isBoss) return false;
        if (combatFilter === 'ranged' && profile.style !== 'Ranged') return false;
        if (combatFilter === 'melee' && profile.style !== 'Melee') return false;
        if (combatFilter === 'conditions' && !m.inflictsCondition) return false;

        if (q) {
          const matchesLoot = m.lootTable.some((d) =>
            ITEMS[d.itemId]?.name.toLowerCase().includes(q)
          );
          if (
            !m.name.toLowerCase().includes(q) &&
            !m.id.toLowerCase().includes(q) &&
            !matchesLoot
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => a.level - b.level);
  }, [search, regionFilter, levelBracket, combatFilter]);

  return (
    <div>
      <PageBannerHeader
        kicker="Bestiary"
        title="Creatures of Eternal Realms"
        subtitle={`All ${Object.keys(MONSTER_TEMPLATES).length} realm monsters with combat ranges, active world spawn counts, inflicted conditions, and complete drop tables.`}
        breadcrumbs={getBreadcrumbTrail('/creatures')}
        onNavigate={onNavigate}
      />

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <div className="space-y-3 rounded-xl border border-slate-800 bg-[#0e131d] p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {REGION_FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRegionFilter(opt.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  regionFilter === opt.id
                    ? 'bg-[#c5a059] text-[#0b0e14]'
                    : 'border border-slate-700 bg-[#0a0f17] text-slate-300 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#090d14] p-1">
                {(
                  [
                    { id: 'all', label: 'All Lv' },
                    { id: '1-19', label: '1–19' },
                    { id: '20-39', label: '20–39' },
                    { id: '40-74', label: '40–74' },
                    { id: '75+', label: '75+' },
                  ] as const
                ).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setLevelBracket(b.id)}
                    className={`rounded-md px-2.5 py-1 font-mono-num text-xs font-semibold whitespace-nowrap ${
                      levelBracket === b.id
                        ? 'bg-[#b8914c] text-[#090c12]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#090d14] p-1">
                {(
                  [
                    { id: 'all', label: 'All Types' },
                    { id: 'bosses', label: 'Bosses' },
                    { id: 'ranged', label: 'Ranged' },
                    { id: 'melee', label: 'Melee' },
                    { id: 'conditions', label: 'Status Effects' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setCombatFilter(t.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${
                      combatFilter === t.id
                        ? 'bg-[#b8914c] text-[#090c12]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search creature or drop..."
                className="w-full rounded-lg border border-slate-700 bg-[#080c13] py-2 pl-9 pr-3 text-sm text-white outline-none focus:border-[#c5a059]"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-400 font-mono-num">
          <span>
            Showing {list.length} of {Object.keys(MONSTER_TEMPLATES).length} creatures
          </span>
        </div>

        {list.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-8 text-center text-sm text-slate-400">
            No creatures match your active region, level, or search filters.
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {list.map((m) => {
              const sp = spawns[m.id];
              const region = getMonsterRegionInfo(m.id, m.zone);
              const profile = getMonsterCombatProfile(m);
              const tier = getMonsterTierTheme(m);
              return (
                <article
                  key={m.id}
                  style={{ boxShadow: tier.cardShadow }}
                  className={`overflow-hidden rounded-xl border ${tier.borderClass} bg-gradient-to-b from-[#111724] via-[#0c111b] to-[#080b11] flex flex-col`}
                >
                  <button
                    type="button"
                    data-testid={`bestiary-monster-preview-${m.id}`}
                    onClick={() => setInspectedMonster(m)}
                    className="group relative flex h-44 sm:h-48 w-full items-center justify-center overflow-hidden border-b border-slate-800/80 bg-[#080b11] transition-colors hover:border-[#c5a059]/60"
                    aria-label={`Inspect ${m.name} in 3D`}
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'radial-gradient(circle at 50% 48%, rgba(36,49,71,0.58), rgba(8,11,17,0.94) 76%)',
                      }}
                    />
                    <div className="relative z-10 transition-transform duration-200 group-hover:scale-105">
                      <MonsterPreviewImage monster={m} size={148} showIdleEffect />
                    </div>
                    <span className="absolute top-3 left-3 text-[11px] font-semibold tracking-wide rounded-md border border-slate-700/80 bg-[#080b11]/85 px-2 py-0.5 text-[#cbbda4]">
                      <span className={tier.textClass}>{tier.label}</span> · Lv.{m.level}
                    </span>
                    <span className="absolute bottom-2.5 right-3 text-[11px] font-medium text-[#f6d365] opacity-85 group-hover:opacity-100">
                      Inspect 3D
                    </span>
                  </button>

                  <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h2 className="font-display text-lg font-bold text-[#fff7e6] truncate">
                            {m.name}
                          </h2>
                          <p className="text-xs text-[#cbbda4]">
                            {region.label} · {profile.style} ({profile.rangeMeters}m)
                            {m.inflictsCondition ? ` · Inflicts ${m.inflictsCondition}` : ''}
                          </p>
                          <p className="text-[11px] text-slate-400">{region.floorLabel}</p>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-2 font-mono-num text-xs">
                        <div className="rounded bg-[#0a0f17] border border-slate-800/70 px-2.5 py-1.5">
                          <div className="text-[10px] text-slate-400">Health</div>
                          <div className="font-bold text-red-300">{m.maxHp.toLocaleString()} HP</div>
                        </div>
                        <div className="rounded bg-[#0a0f17] border border-slate-800/70 px-2.5 py-1.5">
                          <div className="text-[10px] text-slate-400">Experience</div>
                          <div className="font-bold text-[#f6d365]">{m.xpReward.toLocaleString()} XP</div>
                        </div>
                        <div className="rounded bg-[#0a0f17] border border-slate-800/70 px-2.5 py-1.5">
                          <div className="text-[10px] text-slate-400">Damage</div>
                          <div className="font-bold text-slate-200">
                            {m.attackMin}–{m.attackMax}
                          </div>
                        </div>
                      </div>
                    </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3 text-xs text-slate-400 font-mono-num">
                    <span>
                      Gold: {m.goldMin}–{m.goldMax} gp · {profile.dangerTier}
                    </span>
                    <div className="flex items-center gap-3">
                      <span>
                        Spawns: {sp ? sp.spawnCount : '—'} · Respawn: {Math.round(m.respawnMs / 1000)}s
                      </span>
                      {region.locationPath && region.locationPath !== '/world' && (
                        <button
                          type="button"
                          onClick={() => onNavigate(region.locationPath!)}
                          className="text-[#f6d365] hover:underline font-sans font-semibold"
                        >
                          Region Guide
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[#d5cab6]">Loot Table</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {m.lootTable.map((drop) => {
                        const def = ITEMS[drop.itemId];
                        if (!def) return null;
                        return (
                          <button
                            key={drop.itemId}
                            type="button"
                            onClick={() => setInspectedItem(def)}
                            className="flex items-center justify-between gap-2.5 rounded-lg border border-slate-800/90 bg-[#0a0f17] px-2.5 py-2 text-left text-xs hover:border-[#c5a059]/60 transition-colors"
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <span className="rounded-md border border-slate-700/70 bg-[#080b11] p-1 shrink-0">
                                <ItemPreviewImage itemId={def.id} size={36} />
                              </span>
                              <span className="truncate font-medium text-[#e6dfd1]">{def.name}</span>
                            </span>
                            <span className="font-mono-num text-[11px] text-[#c5a059] shrink-0">
                              {drop.chance * 100 < 10 && (drop.chance * 100) % 1 !== 0
                                ? `${(drop.chance * 100).toFixed(1)}%`
                                : `${Math.round(drop.chance * 100)}%`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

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

// ==================== ITEMS DATABASE ====================
const RARITY_COLOR: Record<ItemDef['rarity'], string> = {
  common: 'text-slate-300',
  uncommon: 'text-emerald-300',
  rare: 'text-sky-300',
  epic: 'text-purple-300',
  legendary: 'text-amber-300',
};

export const ItemsPage: React.FC<{ initialQuery?: string; onNavigate?: (path: string) => void }> = ({
  initialQuery = '',
  onNavigate,
}) => {
  const [search, setSearch] = useState(initialQuery);
  const [category, setCategory] = useState<string>('all');
  const [rarity, setRarity] = useState<string>('all');
  const [obtainFilter, setObtainFilter] = useState<'all' | 'shop' | 'loot_only'>('all');
  const [inspectedItem, setInspectedItem] = useState<ItemDef | null>(null);

  useEffect(() => {
    setSearch(initialQuery);
  }, [initialQuery]);

  const items = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.values(ITEMS)
      .filter((it) => (category === 'all' ? true : it.category === category))
      .filter((it) => (rarity === 'all' ? true : it.rarity === rarity))
      .filter((it) => {
        if (obtainFilter === 'all') return true;
        const obt = getItemObtainability(it.id);
        return obtainFilter === 'shop' ? obt.canBuyInShop : !obt.canBuyInShop;
      })
      .filter(
        (it) =>
          !q ||
          it.name.toLowerCase().includes(q) ||
          it.description.toLowerCase().includes(q) ||
          it.id.toLowerCase().includes(q)
      )
      .sort((a, b) => (a.minLevel || 1) - (b.minLevel || 1) || a.price - b.price);
  }, [search, category, rarity, obtainFilter]);

  return (
    <div>
      <PageBannerHeader
        kicker="Armory & Relics"
        title="Items Database"
        subtitle={`Complete catalog of all ${Object.keys(ITEMS).length} weapons, armor sets, shields, amulets, rings, potions, tools, and loot-only relics with class restrictions and drop sources.`}
        breadcrumbs={getBreadcrumbTrail('/items')}
        onNavigate={onNavigate}
      />

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0e131d] p-4">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter items by category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-xs text-white"
            >
              <option value="all">All Categories</option>
              <option value="weapon">Weapons</option>
              <option value="shield">Shields &amp; Ammo</option>
              <option value="head">Helmets</option>
              <option value="armor">Armor</option>
              <option value="legs">Legs</option>
              <option value="boots">Boots</option>
              <option value="amulet">Amulets</option>
              <option value="ring">Rings</option>
              <option value="backpack">Backpacks</option>
              <option value="potion">Potions &amp; Food</option>
              <option value="tool">Tools</option>
              <option value="loot">Creature Loot</option>
            </select>

            <select
              aria-label="Filter items by rarity"
              value={rarity}
              onChange={(e) => setRarity(e.target.value)}
              className="rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-xs text-white"
            >
              <option value="all">All Rarities</option>
              <option value="common">Common</option>
              <option value="uncommon">Uncommon</option>
              <option value="rare">Rare</option>
              <option value="epic">Epic</option>
              <option value="legendary">Legendary</option>
            </select>

            <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#090d14] p-1">
              {(
                [
                  { id: 'all', label: 'All Sources' },
                  { id: 'shop', label: 'Shop Available' },
                  { id: 'loot_only', label: 'Loot & Quest Only' },
                ] as const
              ).map((src) => (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => setObtainFilter(src.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${
                    obtainFilter === src.id
                      ? 'bg-[#c5a059] text-[#090c12]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {src.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search items..."
              className="w-full rounded-lg border border-slate-700 bg-[#080c13] py-2 pl-9 pr-3 text-sm text-white outline-none focus:border-[#c5a059]"
            />
          </div>
        </div>

        <div className="text-xs text-slate-400 font-mono-num">
          Showing {items.length} of {Object.keys(ITEMS).length} items
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((it) => (
            <ItemShowcaseCard
              key={it.id}
              item={it}
              onInspect={(selected) => setInspectedItem(selected)}
            />
          ))}
        </div>
      </div>

      <ItemInspectModal
        item={inspectedItem}
        onClose={() => setInspectedItem(null)}
        onNavigate={onNavigate}
      />
    </div>
  );
};

// ==================== QUESTS CODEX ====================
interface QuestsPageProps {
  accountCharacters: AccountCharacterSummary[];
  onNavigate?: (path: string) => void;
}

const QUEST_REGION_TABS: { id: PortalRegionFilterId; label: string }[] = [
  { id: 'all', label: 'All Quests' },
  { id: 'forgotten_cathedral', label: 'Forgotten Cathedral' },
  { id: 'ironfist_camp', label: 'Ironfist Camp (Surface)' },
  { id: 'egypt_region', label: 'Egypt & North Desert' },
  { id: 'eldoria_heartlands', label: 'Eldoria & Frontiers' },
];

export const QuestsPage: React.FC<QuestsPageProps> = ({ accountCharacters, onNavigate }) => {
  const [regionFilter, setRegionFilter] = useState<PortalRegionFilterId>('all');
  const [selectedCharName, setSelectedCharName] = useState('');
  const [charProfile, setCharProfile] = useState<PublicCharacterProfile | null>(null);

  useEffect(() => {
    if (!selectedCharName && accountCharacters.length > 0) {
      setSelectedCharName(accountCharacters[0].name);
    }
  }, [accountCharacters, selectedCharName]);

  useEffect(() => {
    if (!selectedCharName) {
      setCharProfile(null);
      return;
    }
    portalApi
      .getCharacterProfile(selectedCharName)
      .then((res) => setCharProfile(res.profile))
      .catch(() => setCharProfile(null));
  }, [selectedCharName]);

  const filteredQuests = useMemo(
    () =>
      QUESTS.filter((q) => {
        if (regionFilter === 'all') return true;
        return getQuestRegionInfo(q).filterKey === regionFilter;
      }),
    [regionFilter]
  );

  return (
    <div>
      <PageBannerHeader
        kicker="Campaigns & Trials"
        title="Quests of Eternal Realms"
        subtitle={`All ${QUESTS.length} multi-stage quests spanning Eldoria, North Desert & Egypt, The Forgotten Cathedral, and The Ironfist Giant Camp.`}
        breadcrumbs={getBreadcrumbTrail('/quests')}
        onNavigate={onNavigate}
      />

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0e131d] p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {QUEST_REGION_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRegionFilter(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  regionFilter === tab.id
                    ? 'bg-[#c5a059] text-[#0b0e14]'
                    : 'border border-slate-700 bg-[#0a0f17] text-slate-300 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {accountCharacters.length > 0 && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400">Progress for:</span>
              <select
                value={selectedCharName}
                onChange={(e) => setSelectedCharName(e.target.value)}
                className="rounded-lg border border-slate-700 bg-[#080c13] px-3 py-1.5 text-xs text-white"
              >
                {accountCharacters.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name} (Lv.{c.level})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="space-y-5">
          {filteredQuests.map((q) => {
            const rewardItem = ITEMS[q.rewardItemId];
            const regionInfo = getQuestRegionInfo(q);
            normalizeQuestProgress(q, undefined);

            return (
              <article
                key={q.id}
                className="rounded-xl border border-slate-800 bg-[#0e131d] p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-4 flex-1 min-w-[260px]">
                    <QuestEmblemIllustration filterKey={regionInfo.filterKey} />
                    <div>
                      <div className="text-xs text-[#c5a059] font-medium">
                        {regionInfo.label} · Recommended Lv.{q.minLevel}+ · Quest Giver: {q.giver}
                      </div>
                      <h2 className="mt-1 font-display text-xl font-bold text-[#fff7e6]">{q.title}</h2>
                      <p className="mt-2 max-w-3xl text-sm text-[#b9b2a4] leading-relaxed">{q.story}</p>
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0a0f17] px-3.5 py-2.5 text-xs space-y-1 shrink-0">
                    <div className="text-slate-400">Rewards</div>
                    <div className="font-mono-num font-bold text-[#f6d365]">
                      {q.rewardXp.toLocaleString()} XP · {q.rewardGold.toLocaleString()} gp
                    </div>
                    {rewardItem && (
                      <div className="flex items-center gap-1.5 text-[#e6dfd1]">
                        <ItemIcon itemId={rewardItem.id} size={18} />
                        <span>
                          {q.rewardItemQty}× {rewardItem.name}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="border-t border-slate-800/80 pt-4">
                  <div className="text-xs font-semibold text-[#d5cab6] mb-2.5">
                    Quest Stages ({q.steps.length})
                  </div>
                  <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                    {q.steps.map((st, idx) => (
                      <li
                        key={st.id}
                        className="rounded-lg border border-slate-800/90 bg-[#0a0f17] p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between text-[#c5a059] font-mono-num">
                          <span>Step {idx + 1}</span>
                          <span>{st.requiredCount}×</span>
                        </div>
                        <div className="font-semibold text-[#f0ece2]">{st.title}</div>
                        <p className="text-[11px] text-slate-400 leading-snug">{st.instruction}</p>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 pt-1">
                  <div className="flex items-center gap-4">
                    <span>Turn-in NPC: {q.turnInNpc}</span>
                    {onNavigate && (
                      <button
                        type="button"
                        onClick={() => onNavigate(regionInfo.locationPath)}
                        className="inline-flex items-center gap-1 text-[#f6d365] hover:underline font-medium"
                      >
                        <span>Inspect Region</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  {charProfile && (
                    <span className="inline-flex items-center gap-1.5 text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>
                        {charProfile.name} completed {charProfile.completedQuestsCount} of {QUESTS.length} realm quests
                      </span>
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
};
