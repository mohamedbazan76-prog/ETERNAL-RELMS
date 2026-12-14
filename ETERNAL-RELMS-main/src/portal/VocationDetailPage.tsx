import React, { useMemo, useState } from 'react';
import {
  Shield,
  Flame,
  Leaf,
  Crosshair,
  Search,
  Sparkles,
  Swords,
  ChevronRight,
  Zap,
  BookOpen,
  Anchor,
  Shirt,
  Info,
} from 'lucide-react';
import {
  ITEMS,
  MONSTER_TEMPLATES,
  RARITY_COLORS,
  SPELLS,
  VOCATIONS,
  type ItemDef,
  type SpellDef,
  type VocationId,
} from '../shared/gameData';
import { ItemIcon } from '../components/ItemIcon';
import { PageBannerHeader } from './portalHelpers';

interface VocationDetailPageProps {
  vocationId: VocationId;
  onNavigate: (path: string) => void;
  onPlayVoc: (voc: VocationId) => void;
}

type TabKey = 'overview' | 'spells' | 'weapons' | 'armor';

const VOC_ACCENTS: Record<VocationId, { badge: string; border: string; glow: string; text: string; bg: string }> = {
  knight: {
    badge: 'border-amber-500/50 bg-amber-950/50 text-amber-300',
    border: 'border-amber-500/40',
    glow: 'shadow-[0_0_25px_rgba(245,158,11,0.15)]',
    text: 'text-amber-300',
    bg: 'from-amber-950/25 via-[#0e131d] to-[#090c12]',
  },
  sorcerer: {
    badge: 'border-orange-500/50 bg-orange-950/50 text-orange-300',
    border: 'border-orange-500/40',
    glow: 'shadow-[0_0_25px_rgba(249,115,22,0.15)]',
    text: 'text-orange-400',
    bg: 'from-orange-950/25 via-[#0e131d] to-[#090c12]',
  },
  druid: {
    badge: 'border-emerald-500/50 bg-emerald-950/50 text-emerald-300',
    border: 'border-emerald-500/40',
    glow: 'shadow-[0_0_25px_rgba(16,185,129,0.15)]',
    text: 'text-emerald-400',
    bg: 'from-emerald-950/25 via-[#0e131d] to-[#090c12]',
  },
  paladin: {
    badge: 'border-yellow-500/50 bg-yellow-950/50 text-yellow-300',
    border: 'border-yellow-500/40',
    glow: 'shadow-[0_0_25px_rgba(234,179,8,0.15)]',
    text: 'text-yellow-300',
    bg: 'from-yellow-950/25 via-[#0e131d] to-[#090c12]',
  },
};

function getItemDropSources(itemId: string): { monsterName: string; area: string }[] {
  const drops: { monsterName: string; area: string }[] = [];
  for (const tpl of Object.values(MONSTER_TEMPLATES)) {
    if (tpl.lootTable && tpl.lootTable.some((l) => l.itemId === itemId)) {
      drops.push({ monsterName: tpl.name, area: tpl.zone || 'Eldoria Wilds' });
    }
  }
  return drops;
}

export const VocationDetailPage: React.FC<VocationDetailPageProps> = ({
  vocationId,
  onNavigate,
  onPlayVoc,
}) => {
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [weaponSearch, setWeaponSearch] = useState('');
  const [weaponMinLevel, setWeaponMinLevel] = useState<number>(0);
  const [armorSearch, setArmorSearch] = useState('');
  const [armorSlot, setArmorSlot] = useState<string>('all');
  const [armorMinLevel, setArmorMinLevel] = useState<number>(0);

  const voc = VOCATIONS[vocationId] || VOCATIONS.knight;
  const accent = VOC_ACCENTS[vocationId] || VOC_ACCENTS.knight;

  const vocationSpells = useMemo(() => {
    return Object.values(SPELLS)
      .filter((s) => s.vocations.includes(vocationId))
      .sort((a, b) => a.requiredLevel - b.requiredLevel);
  }, [vocationId]);

  const vocationWeapons = useMemo(() => {
    const q = weaponSearch.trim().toLowerCase();
    return Object.values(ITEMS)
      .filter((it) => it.category === 'weapon')
      .filter((it) => {
        const sub = it.subType as string;
        const skill = it.weaponSkill as string;
        if (vocationId === 'knight') {
          return skill === 'sword' || skill === 'axe' || skill === 'club';
        }
        if (vocationId === 'paladin') {
          return skill === 'distance' || sub === 'bow' || sub === 'crossbow' || sub === 'spear' || sub === 'ammo';
        }
        if (vocationId === 'sorcerer') {
          return skill === 'magic' || sub === 'wand';
        }
        if (vocationId === 'druid') {
          return skill === 'magic' || sub === 'rod';
        }
        return false;
      })
      .filter((it) => (it.minLevel || 1) >= weaponMinLevel)
      .filter((it) => (!q ? true : it.name.toLowerCase().includes(q) || it.id.includes(q)))
      .sort((a, b) => (a.minLevel || 1) - (b.minLevel || 1));
  }, [vocationId, weaponSearch, weaponMinLevel]);

  const vocationArmor = useMemo(() => {
    const q = armorSearch.trim().toLowerCase();
    return Object.values(ITEMS)
      .filter((it) => ['armor', 'head', 'legs', 'boots', 'shield', 'amulet', 'ring'].includes(it.category))
      .filter((it) => {
        if (it.allowedVocations) {
          return it.allowedVocations.includes(vocationId);
        }
        // Universal items (no allowedVocations restriction)
        return true;
      })
      .filter((it) => (armorSlot === 'all' ? true : it.slot === armorSlot || it.category === armorSlot))
      .filter((it) => (it.minLevel || 1) >= armorMinLevel)
      .filter((it) => (!q ? true : it.name.toLowerCase().includes(q) || it.id.includes(q)))
      .sort((a, b) => (a.minLevel || 1) - (b.minLevel || 1));
  }, [vocationId, armorSearch, armorSlot, armorMinLevel]);

  const getVocationIcon = () => {
    switch (vocationId) {
      case 'knight': return <Shield className={`h-8 w-8 ${accent.text}`} />;
      case 'sorcerer': return <Flame className={`h-8 w-8 ${accent.text}`} />;
      case 'druid': return <Leaf className={`h-8 w-8 ${accent.text}`} />;
      case 'paladin': return <Crosshair className={`h-8 w-8 ${accent.text}`} />;
    }
  };

  return (
    <div>
      <PageBannerHeader
        kicker="Vocation Codex"
        title={voc.name}
        subtitle={voc.title}
      />

      {/* Sticky Tab Bar */}
      <div className="sticky top-[57px] z-30 border-b border-[#c5a059]/25 bg-[#090c12]">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 overflow-x-auto py-2.5 scrollbar-none">
            {(
              [
                { key: 'overview', label: 'Overview', icon: <Info className="h-4 w-4" /> },
                { key: 'spells', label: `Spells (${vocationSpells.length})`, icon: <Sparkles className="h-4 w-4" /> },
                { key: 'weapons', label: `Weapons (${vocationWeapons.length})`, icon: <Swords className="h-4 w-4" /> },
                { key: 'armor', label: `Armor & Gear (${vocationArmor.length})`, icon: <Shield className="h-4 w-4" /> },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-2 rounded-xl px-4 py-2 font-display text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${
                  activeTab === tab.key
                    ? 'bg-[#c5a059] text-[#090c12] shadow-lg'
                    : 'bg-[#121926] text-[#cbbda4] hover:bg-[#1a2333] hover:text-white'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          <div className="hidden md:flex items-center gap-3">
            <button
              type="button"
              onClick={() => onPlayVoc(vocationId)}
              className="rounded-xl bg-gradient-to-r from-[#f6d365] to-[#c5a059] px-4 py-2 font-display text-xs font-bold text-[#090c12] shadow-lg hover:from-[#ffe189] hover:to-[#d4af37]"
            >
              Play as {voc.name}
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-8 animate-fadeIn">
            {/* Vocation Header Card */}
            <div className={`relative overflow-hidden rounded-2xl border ${accent.border} bg-gradient-to-br ${accent.bg} p-6 sm:p-8 ${accent.glow}`}>
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                <div className="flex items-center gap-5">
                  <div className={`flex h-16 w-16 sm:h-20 sm:w-20 shrink-0 items-center justify-center rounded-2xl border ${accent.badge} shadow-2xl`}>
                    {getVocationIcon()}
                  </div>
                  <div>
                    <h2 className="font-display text-2xl sm:text-4xl font-bold text-[#fff7e6]">
                      {voc.name}
                    </h2>
                    <p className="text-sm font-semibold tracking-wide text-[#f6d365]">
                      {voc.title}
                    </p>
                    <p className="mt-2 text-xs sm:text-sm text-[#d5cab6] max-w-2xl leading-relaxed">
                      {voc.description}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onPlayVoc(vocationId)}
                  className="w-full md:w-auto rounded-xl bg-gradient-to-r from-[#f6d365] to-[#c5a059] px-6 py-3 font-display text-sm font-bold text-[#090c12] shadow-xl hover:from-[#ffe189] hover:to-[#d4af37] text-center"
                >
                  Play as {voc.name}
                </button>
              </div>

              {/* Stat Growth Grid */}
              <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-num">
                <div className="rounded-xl border border-slate-800 bg-[#080c13] p-4 text-center">
                  <div className="text-xs text-slate-400">Starting HP</div>
                  <div className="mt-1 text-xl font-bold text-red-400">{voc.baseHp}</div>
                  <div className="text-[11px] text-slate-500">+{voc.hpPerLevel} HP / level</div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#080c13] p-4 text-center">
                  <div className="text-xs text-slate-400">Starting Mana</div>
                  <div className="mt-1 text-xl font-bold text-sky-400">{voc.baseMp}</div>
                  <div className="text-[11px] text-slate-500">+{voc.mpPerLevel} MP / level</div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#080c13] p-4 text-center">
                  <div className="text-xs text-slate-400">Capacity</div>
                  <div className="mt-1 text-xl font-bold text-amber-300">{voc.baseCap} oz</div>
                  <div className="text-[11px] text-slate-500">+{voc.capPerLevel} oz / level</div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#080c13] p-4 text-center">
                  <div className="text-xs text-slate-400">Primary Skill</div>
                  <div className="mt-1 text-xl font-bold uppercase text-[#f6d365]">{voc.primarySkill}</div>
                  <div className="text-[11px] text-slate-500">Combat Focus</div>
                </div>
              </div>
            </div>

            {/* Role, Strengths & Weaknesses */}
            <div className="grid gap-6 md:grid-cols-2">
              <div className="rounded-2xl border border-slate-800 bg-[#0e131d] p-6 space-y-4">
                <h3 className="font-display text-lg font-bold text-[#fff7e6] flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-[#f6d365]" />
                  <span>Role &amp; Combat Style</span>
                </h3>
                <p className="text-sm text-[#d5cab6] leading-relaxed">
                  {vocationId === 'knight' &&
                    'Knights form the unbreakable vanguard of Eldoria. Armed with heavy plate mail, shield walls, and multi-target cleaves (Exori, Exori Gran), they absorb crushing boss strikes and hold cave chokepoints.'}
                  {vocationId === 'sorcerer' &&
                    'Sorcerers command devastating pyromantic and volatile arcane energy. Maintaining a safe 6–7m casting distance, they obliterate monster groups with Pyreblast and Inferno while kiting.'}
                  {vocationId === 'druid' &&
                    'Druids channel primordial frost and earth spirits to protect the realm. They hold mid-range control with Blizzard and Wrath while preserving party survival through Grace and Sanctuary Bloom.'}
                  {vocationId === 'paladin' &&
                    'Paladins are peerless marksmen commanding supreme attack range (7.6–8.4m). Utilizing enchanted bows, throwing spears, and holy solar bolts, they skirmish relentlessly without slowing.'}
                </p>
                <div className="border-t border-slate-800 pt-3 text-xs text-[#cbbda4] font-mono-num flex justify-between">
                  <span>Attack Interval: {voc.attackIntervalMs}ms</span>
                  <span>Attack Range: {voc.attackRange}m</span>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-[#0e131d] p-6 space-y-4">
                <h3 className="font-display text-lg font-bold text-[#fff7e6] flex items-center gap-2">
                  <Shield className="h-5 w-5 text-emerald-400" />
                  <span>Strengths &amp; Weaknesses</span>
                </h3>
                <ul className="space-y-2.5 text-xs sm:text-sm text-[#d5cab6]">
                  {vocationId === 'knight' && (
                    <>
                      <li className="flex items-start gap-2">
                        <span className="text-emerald-400 font-bold">+</span> Highest HP pool and carry capacity for dense loot hoarding.
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-emerald-400 font-bold">+</span> Excellent defensive mitigation with shields and plate armor.
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-rose-400 font-bold">-</span> Dependent on melee proximity; lower mana pool for sustained casting.
                      </li>
                    </>
                  )}
                  {vocationId === 'sorcerer' && (
                    <>
                      <li className="flex items-start gap-2">
                        <span className="text-emerald-400 font-bold">+</span> Devastating area-of-effect elemental burst and highest mana regeneration.
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-emerald-400 font-bold">+</span> Excellent kiting potential with ranged spells and wands.
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-rose-400 font-bold">-</span> Fragile physical defenses requiring careful positioning and defensive magic (Utamo Vita).
                      </li>
                    </>
                  )}
                  {vocationId === 'druid' && (
                    <>
                      <li className="flex items-start gap-2">
                        <span className="text-emerald-400 font-bold">+</span> Versatile mastery of ice crowd control, earth damage, and powerful party healing.
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-emerald-400 font-bold">+</span> High demand in party hunts and difficult dungeon explorations.
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-rose-400 font-bold">-</span> Moderate base armor and reliance on positioning away from boss melee arcs.
                      </li>
                    </>
                  )}
                  {vocationId === 'paladin' && (
                    <>
                      <li className="flex items-start gap-2">
                        <span className="text-emerald-400 font-bold">+</span> Longest attack range and excellent balanced progression across HP, MP, and distance combat.
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-emerald-400 font-bold">+</span> Exceptional single-target burst and holy damage bonuses against undead and demons.
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-rose-400 font-bold">-</span> Requires constant ammunition management and storage capacity for arrows/spears.
                      </li>
                    </>
                  )}
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: SPELLS */}
        {activeTab === 'spells' && (
          <div className="space-y-6 animate-fadeIn">
            <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-5">
              <h3 className="font-display text-lg font-bold text-[#fff7e6]">
                {voc.name} Grimoire ({vocationSpells.length} Spells)
              </h3>
              <p className="text-xs text-[#cbbda4] mt-0.5">
                Spells usable by {voc.name} ordered by required character level. Type spell words in chat (e.g. <span className="text-[#f6d365] font-mono">exori flam</span>) to cast in-game.
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {vocationSpells.map((sp) => (
                <div
                  key={sp.id}
                  className="rounded-xl border border-slate-800 bg-[#0e131d] p-4 space-y-3 shadow-lg hover:border-[#c5a059]/40 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-display text-base font-bold text-[#fff7e6]">
                        {sp.shortLabel || sp.id}
                      </h4>
                      <p className="font-mono text-xs text-[#f6d365]">
                        &quot;{sp.words}&quot;
                      </p>
                    </div>
                    <span className="rounded-md border border-slate-700 bg-[#090e14] px-2.5 py-1 font-mono-num text-xs font-bold text-amber-300">
                      Lv. {sp.requiredLevel}
                    </span>
                  </div>

                  <p className="text-xs text-[#d5cab6] leading-relaxed">
                    {sp.description}
                  </p>

                  <div className="grid grid-cols-3 gap-2 border-t border-slate-800/80 pt-3 font-mono-num text-[11px]">
                    <div className="rounded bg-[#080c13] px-2 py-1">
                      <span className="text-slate-400">Mana:</span> <span className="text-sky-300 font-bold">{sp.manaCost}</span>
                    </div>
                    <div className="rounded bg-[#080c13] px-2 py-1">
                      <span className="text-slate-400">CD:</span> <span className="text-amber-200 font-bold">{(sp.cooldownMs / 1000).toFixed(1)}s</span>
                    </div>
                    <div className="rounded bg-[#080c13] px-2 py-1">
                      <span className="text-slate-400">Range:</span> <span className="text-emerald-300 font-bold">{sp.range}m</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: WEAPONS */}
        {activeTab === 'weapons' && (
          <div className="space-y-6 animate-fadeIn">
            {/* Filters Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0e131d] p-4">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[#cbbda4]">Min Level:</span>
                {[0, 5, 10, 15, 20].map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setWeaponMinLevel(lvl)}
                    className={`rounded-lg px-3 py-1 font-mono-num text-xs font-semibold transition-colors ${
                      weaponMinLevel === lvl
                        ? 'bg-[#c5a059] text-[#090c12]'
                        : 'border border-slate-700 bg-[#0a0f17] text-slate-300 hover:text-white'
                    }`}
                  >
                    {lvl === 0 ? 'All' : `${lvl}+`}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={weaponSearch}
                  onChange={(e) => setWeaponSearch(e.target.value)}
                  placeholder="Search weapon..."
                  className="w-full rounded-lg border border-slate-700 bg-[#080c13] py-2 pl-9 pr-3 text-sm text-white outline-none focus:border-[#c5a059]"
                />
              </div>
            </div>

            {/* Weapons Table / Cards */}
            <div className="grid gap-4 md:grid-cols-2">
              {vocationWeapons.map((w) => {
                const drops = getItemDropSources(w.id);
                const rarityColor = RARITY_COLORS[w.rarity || 'common'] || '#94a3b8';
                return (
                  <div
                    key={w.id}
                    className="rounded-xl border border-slate-800 bg-[#0e131d] p-4 space-y-3 shadow-lg"
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-[#080c13] shadow-inner">
                        <ItemIcon itemId={w.id} size={36} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="font-display text-base font-bold truncate" style={{ color: rarityColor }}>
                            {w.name}
                          </h4>
                          <span className="rounded border border-slate-700 px-2 py-0.5 font-mono-num text-[10px] font-bold text-amber-300">
                            Lv. {w.minLevel || 1}
                          </span>
                        </div>
                        <p className="text-xs text-[#cbbda4] capitalize">
                          {w.subType || w.category} · {w.weight} oz
                        </p>
                      </div>
                    </div>

                    <p className="text-xs text-[#d5cab6]">
                      {w.description}
                    </p>

                    <div className="grid grid-cols-3 gap-2 font-mono-num text-xs border-t border-slate-800/80 pt-2.5">
                      <div className="rounded bg-[#080c13] px-2 py-1.5">
                        <div className="text-[10px] text-slate-400">Attack</div>
                        <div className="font-bold text-amber-400">+{w.attack || 0}</div>
                      </div>
                      <div className="rounded bg-[#080c13] px-2 py-1.5">
                        <div className="text-[10px] text-slate-400">Defense</div>
                        <div className="font-bold text-sky-300">+{w.defense || 0}</div>
                      </div>
                      <div className="rounded bg-[#080c13] px-2 py-1.5">
                        <div className="text-[10px] text-slate-400">Value</div>
                        <div className="font-bold text-emerald-300">{w.price || 0} gp</div>
                      </div>
                    </div>

                    <div className="border-t border-slate-800 pt-2.5 text-xs text-slate-300 flex items-center justify-between">
                      <span className="font-semibold text-[#cbbda4]">Source:</span>
                      {drops.length > 0 ? (
                        <span className="text-amber-200 truncate max-w-[260px]">
                          Drops from: {drops.map((d) => `${d.monsterName} (${d.area})`).join(', ')}
                        </span>
                      ) : w.price ? (
                        <span className="text-emerald-300">Eldoria Merchant Shop</span>
                      ) : (
                        <span className="rounded bg-rose-950 px-2 py-0.5 font-bold text-rose-300 border border-rose-500/40">
                          Drop only
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 4: ARMOR & GEAR */}
        {activeTab === 'armor' && (
          <div className="space-y-6 animate-fadeIn">
            {/* Filters Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0e131d] p-4">
              <div className="flex flex-wrap items-center gap-1.5">
                {['all', 'head', 'armor', 'legs', 'boots', 'shield', 'amulet', 'ring'].map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setArmorSlot(slot)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold uppercase transition-colors ${
                      armorSlot === slot
                        ? 'bg-[#c5a059] text-[#090c12]'
                        : 'border border-slate-700 bg-[#0a0f17] text-slate-300 hover:text-white'
                    }`}
                  >
                    {slot}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={armorSearch}
                  onChange={(e) => setArmorSearch(e.target.value)}
                  placeholder="Search armor & gear..."
                  className="w-full rounded-lg border border-slate-700 bg-[#080c13] py-2 pl-9 pr-3 text-sm text-white outline-none focus:border-[#c5a059]"
                />
              </div>
            </div>

            {/* Armor Cards Grid */}
            <div className="grid gap-4 md:grid-cols-2">
              {vocationArmor.map((it) => {
                const drops = getItemDropSources(it.id);
                const rarityColor = RARITY_COLORS[it.rarity || 'common'] || '#94a3b8';
                return (
                  <div
                    key={it.id}
                    className="rounded-xl border border-slate-800 bg-[#0e131d] p-4 space-y-3 shadow-lg"
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-[#080c13] shadow-inner">
                        <ItemIcon itemId={it.id} size={36} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="font-display text-base font-bold truncate" style={{ color: rarityColor }}>
                            {it.name}
                          </h4>
                          <span className="rounded border border-slate-700 px-2 py-0.5 font-mono-num text-[10px] font-bold text-amber-300">
                            Lv. {it.minLevel || 1}
                          </span>
                        </div>
                        <p className="text-xs text-[#cbbda4] capitalize">
                          {it.slot || it.category} · {it.weight} oz
                        </p>
                      </div>
                    </div>

                    <p className="text-xs text-[#d5cab6]">
                      {it.description}
                    </p>

                    <div className="grid grid-cols-3 gap-2 font-mono-num text-xs border-t border-slate-800/80 pt-2.5">
                      <div className="rounded bg-[#080c13] px-2 py-1.5">
                        <div className="text-[10px] text-slate-400">Armor / Def</div>
                        <div className="font-bold text-emerald-400">+{it.armor || it.defense || 0}</div>
                      </div>
                      <div className="rounded bg-[#080c13] px-2 py-1.5">
                        <div className="text-[10px] text-slate-400">Magic Bonus</div>
                        <div className="font-bold text-sky-300">+{it.magicBonus || 0}</div>
                      </div>
                      <div className="rounded bg-[#080c13] px-2 py-1.5">
                        <div className="text-[10px] text-slate-400">Value</div>
                        <div className="font-bold text-amber-200">{it.price || 0} gp</div>
                      </div>
                    </div>

                    <div className="border-t border-slate-800 pt-2.5 text-xs text-slate-300 flex items-center justify-between">
                      <span className="font-semibold text-[#cbbda4]">Source:</span>
                      {drops.length > 0 ? (
                        <span className="text-amber-200 truncate max-w-[260px]">
                          Drops from: {drops.map((d) => `${d.monsterName} (${d.area})`).join(', ')}
                        </span>
                      ) : it.price ? (
                        <span className="text-emerald-300">Eldoria Merchant Shop</span>
                      ) : (
                        <span className="rounded bg-rose-950 px-2 py-0.5 font-bold text-rose-300 border border-rose-500/40">
                          Drop only
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* BOTTOM: Vocation Switcher & Play CTA */}
        <div className="border-t border-slate-800 pt-8 mt-12 space-y-6">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <h3 className="font-display text-lg font-bold text-[#fff7e6]">
                Explore Other Vocations
              </h3>
              <p className="text-xs text-[#cbbda4]">
                Compare stats, grimoires, and gear requirements across all four realm classes.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/vocations')}
              className="rounded-xl border border-[#c5a059]/40 bg-[#121926] px-4 py-2 font-display text-xs font-bold text-[#f6d365] hover:bg-[#1a2333]"
            >
              View All Vocations
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {(['knight', 'sorcerer', 'druid', 'paladin'] as const).map((vid) => {
              const v = VOCATIONS[vid];
              const isCurrent = vid === vocationId;
              return (
                <button
                  key={vid}
                  type="button"
                  onClick={() => onNavigate(`/vocations/${vid}`)}
                  className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition-all ${
                    isCurrent
                      ? 'border-[#c5a059] bg-[#1a2333] shadow-lg'
                      : 'border-slate-800 bg-[#0e131d] hover:border-slate-700'
                  }`}
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-[#080c13]">
                    {vid === 'knight' && <Shield className="h-5 w-5 text-amber-300" />}
                    {vid === 'sorcerer' && <Flame className="h-5 w-5 text-orange-400" />}
                    {vid === 'druid' && <Leaf className="h-5 w-5 text-emerald-400" />}
                    {vid === 'paladin' && <Crosshair className="h-5 w-5 text-yellow-300" />}
                  </div>
                  <div className="min-w-0">
                    <div className="font-display text-sm font-bold text-[#fff7e6] truncate">
                      {v.name}
                    </div>
                    <div className="text-[10px] text-[#cbbda4] truncate">
                      {v.primarySkill.toUpperCase()}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
