import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Coins, Search, Shield, Sparkles, Swords } from 'lucide-react';
import {
  ITEMS,
  MONSTER_TEMPLATES,
  QUESTS,
  ZONES,
  getItemSellValue,
  normalizeQuestProgress,
  type ItemDef,
  type ZoneId,
} from '../shared/gameData';
import type { AccountCharacterSummary, PublicCharacterProfile } from '../shared/portalTypes';
import { portalApi } from '../services/portalApi';
import { ItemIcon } from '../components/ItemIcon';
import { MonsterPortrait } from '../components/MonsterPortrait';
import { PageBannerHeader } from './portalHelpers';

// ==================== CREATURES BESTIARY ====================
export const CreaturesPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  const [search, setSearch] = useState('');
  const [zone, setZone] = useState<'all' | ZoneId>('all');
  const [spawns, setSpawns] = useState<
    Record<string, { spawnCount: number; coordinates: { x: number; z: number }[] }>
  >({});

  useEffect(() => {
    portalApi
      .getCreatureSpawns()
      .then((res) => setSpawns(res.spawns || {}))
      .catch(() => {});
  }, []);

  const activeZoneIds = useMemo(() => {
    const populated = new Set(Object.values(MONSTER_TEMPLATES).map((m) => m.zone));
    return (Object.keys(ZONES) as ZoneId[]).filter((zid) => populated.has(zid));
  }, []);

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.values(MONSTER_TEMPLATES)
      .filter((m) => (zone === 'all' ? true : m.zone === zone))
      .filter((m) => (!q ? true : m.name.toLowerCase().includes(q) || m.id.includes(q)))
      .sort((a, b) => a.level - b.level);
  }, [search, zone]);

  return (
    <div>
      <PageBannerHeader
        kicker="Bestiary"
        title="Creatures of Eternal Realms"
        subtitle="Complete monster stats, active world spawn counts, inflicted conditions, and verified drop tables."
      />

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0e131d] p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', ...activeZoneIds] as const).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZone(z)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  zone === z
                    ? 'bg-[#c5a059] text-[#0b0e14]'
                    : 'border border-slate-700 bg-[#0a0f17] text-slate-300 hover:text-white'
                }`}
              >
                {z === 'all' ? 'All Zones' : ZONES[z].name}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search creature..."
              className="w-full rounded-lg border border-slate-700 bg-[#080c13] py-2 pl-9 pr-3 text-sm text-white outline-none focus:border-[#c5a059]"
            />
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          {list.map((m) => {
            const sp = spawns[m.id];
            return (
              <article
                key={m.id}
                className="rounded-xl border border-slate-800 bg-[#0e131d] p-5 space-y-4"
              >
                <div className="flex items-start gap-4">
                  <MonsterPortrait monsterId={m.id} size={68} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-display text-lg font-bold text-[#fff7e6] truncate">
                        {m.name}
                      </h2>
                      {m.isBoss && (
                        <span className="text-xs font-semibold text-rose-300 whitespace-nowrap">
                          Realm Boss
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#cbbda4]">
                      Level {m.level} · {ZONES[m.zone]?.name || m.zone}
                      {m.inflictsCondition ? ` · Inflicts ${m.inflictsCondition}` : ''}
                    </p>
                    <div className="mt-2 grid grid-cols-3 gap-2 font-mono-num text-xs">
                      <div className="rounded bg-[#0a0f17] px-2.5 py-1.5">
                        <div className="text-[10px] text-slate-400">Health</div>
                        <div className="font-bold text-red-300">{m.maxHp} HP</div>
                      </div>
                      <div className="rounded bg-[#0a0f17] px-2.5 py-1.5">
                        <div className="text-[10px] text-slate-400">Experience</div>
                        <div className="font-bold text-[#f6d365]">{m.xpReward} XP</div>
                      </div>
                      <div className="rounded bg-[#0a0f17] px-2.5 py-1.5">
                        <div className="text-[10px] text-slate-400">Damage</div>
                        <div className="font-bold text-slate-200">
                          {m.attackMin}–{m.attackMax}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3 text-xs text-slate-400 font-mono-num">
                  <span>
                    Gold: {m.goldMin}–{m.goldMax} gp
                  </span>
                  <span>
                    Spawns: {sp ? sp.spawnCount : '—'} · Respawn: {Math.round(m.respawnMs / 1000)}s
                  </span>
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
                          onClick={() => onNavigate('/items')}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/90 bg-[#0a0f17] px-2.5 py-1.5 text-left text-xs hover:border-[#c5a059]/50"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <ItemIcon itemId={def.id} size={22} />
                            <span className="truncate text-[#e6dfd1]">{def.name}</span>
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
              </article>
            );
          })}
        </div>
      </div>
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

export const ItemsPage: React.FC = () => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [rarity, setRarity] = useState<string>('all');

  const items = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.values(ITEMS)
      .filter((it) => (category === 'all' ? true : it.category === category))
      .filter((it) => (rarity === 'all' ? true : it.rarity === rarity))
      .filter(
        (it) =>
          !q ||
          it.name.toLowerCase().includes(q) ||
          it.description.toLowerCase().includes(q) ||
          it.id.toLowerCase().includes(q)
      )
      .sort((a, b) => (a.minLevel || 1) - (b.minLevel || 1) || a.price - b.price);
  }, [search, category, rarity]);

  return (
    <div>
      <PageBannerHeader
        kicker="Armory & Relics"
        title="Items Database"
        subtitle="Inspect every weapon, armor piece, shield, amulet, ring, backpack, consumable, and trophy in Eternal Realms."
      />

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0e131d] p-4">
          <div className="flex flex-wrap items-center gap-2">
            <select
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

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((it) => (
            <div key={it.id} className="rounded-xl border border-slate-800 bg-[#0e131d] p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-start gap-3">
                  <div className="rounded-lg border border-slate-700/80 bg-[#090d14] p-1.5 shrink-0">
                    <ItemIcon itemId={it.id} size={38} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display text-base font-bold text-[#fff7e6] truncate">
                      {it.name}
                    </h2>
                    <div className="text-xs">
                      <span className={`capitalize font-semibold ${RARITY_COLOR[it.rarity]}`}>
                        {it.rarity}
                      </span>
                      <span className="text-slate-500"> · </span>
                      <span className="capitalize text-slate-400">
                        {it.slot ? `${it.slot} slot` : it.category}
                      </span>
                    </div>
                  </div>
                </div>
                <p className="mt-2.5 text-xs text-[#b9b2a4] leading-relaxed">{it.description}</p>
              </div>

              <div className="space-y-2 border-t border-slate-800/80 pt-2.5 text-xs">
                <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono-num text-[#e5dcc9]">
                  {it.attack !== undefined && <span>Atk {it.attack}</span>}
                  {it.defense !== undefined && <span>Def {it.defense}</span>}
                  {it.armor !== undefined && <span>Arm {it.armor}</span>}
                  {it.magicBonus !== undefined && <span className="text-sky-300">+{it.magicBonus} ML</span>}
                  {it.bagSlots !== undefined && <span>{it.bagSlots} Slots</span>}
                  {it.healHp !== undefined && <span className="text-emerald-300">+{it.healHp} HP</span>}
                  {it.healMp !== undefined && <span className="text-sky-300">+{it.healMp} MP</span>}
                  {it.range !== undefined && <span>Rng {it.range}m</span>}
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono-num">
                  <span>
                    {it.minLevel ? `Lv.${it.minLevel}+` : 'Any Lv'} · {it.weight} oz
                  </span>
                  <span>
                    Buy {it.price} gp · Sell {getItemSellValue(it)} gp
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// ==================== QUESTS CODEX ====================
interface QuestsPageProps {
  accountCharacters: AccountCharacterSummary[];
}

export const QuestsPage: React.FC<QuestsPageProps> = ({ accountCharacters }) => {
  const [zone, setZone] = useState<'all' | ZoneId>('all');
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
    () => QUESTS.filter((q) => (zone === 'all' ? true : q.zone === zone)),
    [zone]
  );

  return (
    <div>
      <PageBannerHeader
        kicker="Campaigns & Trials"
        title="Quests of Eternal Realms"
        subtitle="Multi-stage story quests spanning Eldoria Temple, Mireworm Hollow, Ashen Necropolis, and Embercrag Cavern."
      />

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0e131d] p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'eldoria', 'greenwood', 'ruins', 'dark_cave', 'frostpeak', 'venom_marsh', 'catacombs', 'infernal_abyss'] as const).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZone(z)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  zone === z
                    ? 'bg-[#c5a059] text-[#0b0e14]'
                    : 'border border-slate-700 bg-[#0a0f17] text-slate-300 hover:text-white'
                }`}
              >
                {z === 'all' ? 'All Quests' : ZONES[z].name}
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
            const charDone =
              charProfile && charProfile.completedQuestsCount > 0
                ? null
                : null;
            void charDone;
            // PublicCharacterProfile gives completedQuestsCount; detailed per-quest progress shows on in-game drawer
            const previewProgress = normalizeQuestProgress(q, undefined);
            void previewProgress;

            return (
              <article
                key={q.id}
                className="rounded-xl border border-slate-800 bg-[#0e131d] p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-[#c5a059] font-medium">
                      {ZONES[q.zone]?.name || q.zone} · Recommended Lv.{q.minLevel}+ · Quest Giver: {q.giver}
                    </div>
                    <h2 className="mt-1 font-display text-xl font-bold text-[#fff7e6]">{q.title}</h2>
                    <p className="mt-2 max-w-3xl text-sm text-[#b9b2a4] leading-relaxed">{q.story}</p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0a0f17] px-3.5 py-2.5 text-xs space-y-1 shrink-0">
                    <div className="text-slate-400">Rewards</div>
                    <div className="font-mono-num font-bold text-[#f6d365]">
                      {q.rewardXp} XP · {q.rewardGold} gp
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
                  <span>Turn-in NPC: {q.turnInNpc}</span>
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
