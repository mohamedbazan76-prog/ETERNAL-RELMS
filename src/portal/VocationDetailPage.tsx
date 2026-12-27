import React, { useMemo, useState } from 'react';
import {
  Info,
  Lock,
  Search,
  Shield,
  Sparkles,
  Swords,
} from 'lucide-react';
import {
  ITEMS,
  RARITY_COLORS,
  SPELLS,
  VOCATIONS,
  type VocationId,
} from '../shared/gameData';
import {
  PLAYABLE_VOCATION_ORDER,
  getItemDropSources,
  getItemObtainability,
  getVocationDisplayName,
} from '../shared/portalCatalog';
import { getBreadcrumbTrail } from '../shared/portalShowcase';
import { ItemDef } from '../shared/gameData';
import { ItemInspectModal, ItemPreviewImage } from './ItemPreview3D';
import { VocationIllustration } from './PortalArtwork';
import { PageBannerHeader } from './portalHelpers';

interface VocationDetailPageProps {
  vocationId: VocationId;
  onNavigate: (path: string) => void;
  onPlayVoc: (voc: VocationId) => void;
}

type TabKey = 'overview' | 'spells' | 'weapons' | 'armor';

const VOC_ACCENTS: Record<VocationId, { border: string; text: string; bg: string }> = {
  knight: {
    border: 'border-amber-500/40',
    text: 'text-amber-300',
    bg: 'from-amber-950/20 via-[#0e131d] to-[#090c12]',
  },
  sorcerer: {
    border: 'border-orange-500/40',
    text: 'text-orange-400',
    bg: 'from-orange-950/20 via-[#0e131d] to-[#090c12]',
  },
  druid: {
    border: 'border-emerald-500/40',
    text: 'text-emerald-400',
    bg: 'from-emerald-950/20 via-[#0e131d] to-[#090c12]',
  },
  paladin: {
    border: 'border-yellow-500/40',
    text: 'text-yellow-300',
    bg: 'from-yellow-950/20 via-[#0e131d] to-[#090c12]',
  },
};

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
  const [inspectItem, setInspectItem] = useState<ItemDef | null>(null);

  const voc = VOCATIONS[vocationId] || VOCATIONS.knight;
  const displayName = getVocationDisplayName(vocationId);
  const accent = VOC_ACCENTS[vocationId] || VOC_ACCENTS.knight;

  const vocationSpells = useMemo(() => {
    return Object.values(SPELLS)
      .filter((s) => s.vocations.includes(vocationId))
      .sort((a, b) => a.minLevel - b.minLevel);
  }, [vocationId]);

  const vocationWeapons = useMemo(() => {
    const q = weaponSearch.trim().toLowerCase();
    return Object.values(ITEMS)
      .filter((it) => it.category === 'weapon')
      .filter((it) => {
        if (it.allowedVocations && it.allowedVocations.length > 0) {
          return it.allowedVocations.includes(vocationId);
        }
        const sub = it.subType as string;
        const skill = it.weaponSkill as string;
        if (vocationId === 'knight') {
          return skill === 'sword' || skill === 'axe' || skill === 'club';
        }
        if (vocationId === 'paladin') {
          return skill === 'distance' || sub === 'bow' || sub === 'crossbow' || sub === 'spear' || sub === 'ammo';
        }
        if (vocationId === 'sorcerer') {
          return skill === 'magic' || sub === 'wand' || sub === 'staff';
        }
        if (vocationId === 'druid') {
          return skill === 'magic' || sub === 'rod' || sub === 'staff';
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
        if (it.allowedVocations && it.allowedVocations.length > 0) {
          return it.allowedVocations.includes(vocationId);
        }
        return true;
      })
      .filter((it) => (armorSlot === 'all' ? true : it.slot === armorSlot || it.category === armorSlot))
      .filter((it) => (!q ? true : it.name.toLowerCase().includes(q) || it.id.includes(q)))
      .sort((a, b) => (a.minLevel || 1) - (b.minLevel || 1));
  }, [vocationId, armorSearch, armorSlot]);

  return (
    <div>
      <PageBannerHeader
        kicker="Class Codex"
        title={displayName}
        subtitle={voc.title}
        breadcrumbs={getBreadcrumbTrail(`/vocations/${vocationId}`)}
        onNavigate={onNavigate}
      />

      {/* Tab Bar */}
      <div className="sticky top-[57px] z-30 border-b border-[#c5a059]/25 bg-[#090c12]">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 overflow-x-auto py-2.5">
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
                className={`flex items-center gap-2 rounded-lg px-4 py-2 font-display text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tab.key
                    ? 'bg-[#c5a059] text-[#090c12]'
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
              className="rounded-lg bg-gradient-to-r from-[#f6d365] to-[#c5a059] px-4 py-2 font-display text-xs font-bold text-[#090c12] hover:from-[#ffe189] hover:to-[#d4af37] whitespace-nowrap shrink-0"
            >
              Play as {displayName}
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-8">
            <div className={`relative overflow-hidden rounded-xl border ${accent.border} bg-gradient-to-br ${accent.bg} p-6 sm:p-8`}>
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                <div className="flex items-center gap-5">
                  <VocationIllustration vocationId={vocationId} className="h-20 w-20 shrink-0" />
                  <div>
                    <h2 className="font-display text-2xl sm:text-4xl font-bold text-[#fff7e6]">
                      {displayName}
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
                  className="w-full md:w-auto rounded-lg bg-gradient-to-r from-[#f6d365] to-[#c5a059] px-6 py-3 font-display text-sm font-bold text-[#090c12] hover:from-[#ffe189] hover:to-[#d4af37] text-center whitespace-nowrap"
                >
                  Play as {displayName}
                </button>
              </div>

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
                  <div className="text-xs text-slate-400">Primary Combat</div>
                  <div className="mt-1 text-xl font-bold uppercase text-[#f6d365]">
                    {voc.primaryWeaponLabel || voc.primarySkill}
                  </div>
                  <div className="text-[11px] text-slate-500">{voc.primaryArchetypeLabel || 'Combat Focus'}</div>
                </div>
              </div>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-6 space-y-4">
                <h3 className="font-display text-lg font-bold text-[#fff7e6]">
                  Role &amp; Combat Style
                </h3>
                <p className="text-sm text-[#d5cab6] leading-relaxed">
                  {vocationId === 'knight' &&
                    'Knights form the unbreakable vanguard of Eldoria. Mastering all melee disciplines — swords, axes, and clubs/maces — alongside heavy plate mail, shield walls, and multi-target cleaves (Exori, Exori Gran), they absorb crushing boss strikes and hold cave chokepoints.'}
                  {vocationId === 'sorcerer' &&
                    'Mages command devastating pyromantic and volatile arcane energy. Maintaining a safe 6–7m casting distance, they obliterate monster groups with Pyreblast and Inferno while kiting through dungeon chambers.'}
                  {vocationId === 'druid' &&
                    'Druids channel primordial frost and earth spirits to protect the realm. They hold mid-range control with Blizzard and Wrath while preserving party survival through Grace and Sanctuary Bloom.'}
                  {vocationId === 'paladin' &&
                    'Paladins are peerless marksmen commanding supreme attack range (7.6–8.4m). Utilizing enchanted bows, throwing spears, and holy solar bolts, they skirmish relentlessly across open ground.'}
                </p>
                <div className="border-t border-slate-800 pt-3 text-xs text-[#cbbda4] font-mono-num flex justify-between">
                  <span>Attack Interval: {voc.attackIntervalMs}ms</span>
                  <span>Attack Range: {voc.attackRange}m</span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-6 space-y-4">
                <h3 className="font-display text-lg font-bold text-[#fff7e6]">
                  Strengths &amp; Trade-offs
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
                        <span className="text-emerald-400 font-bold">+</span> Strong kiting potential with ranged spells, staves, and wands.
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
                        <span className="text-emerald-400 font-bold">+</span> Essential presence in party expeditions and multi-floor boss fights.
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-rose-400 font-bold">-</span> Moderate base armor requiring safe distance from heavy boss cleaves.
                      </li>
                    </>
                  )}
                  {vocationId === 'paladin' && (
                    <>
                      <li className="flex items-start gap-2">
                        <span className="text-emerald-400 font-bold">+</span> Longest attack range and balanced progression across HP, MP, and distance combat.
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-emerald-400 font-bold">+</span> Exceptional single-target burst and holy damage bonuses against undead.
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-rose-400 font-bold">-</span> Requires ammunition supply planning for extended hunts.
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
          <div className="space-y-6">
            <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-5">
              <h3 className="font-display text-lg font-bold text-[#fff7e6]">
                {displayName} Grimoire ({vocationSpells.length} Spells)
              </h3>
              <p className="text-xs text-[#cbbda4] mt-0.5">
                Spells usable by {displayName} ordered by required level. Cast in-game with quick-cast buttons or incantation words.
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {vocationSpells.map((sp) => (
                <div
                  key={sp.id}
                  className="rounded-xl border border-slate-800 bg-[#0e131d] p-4 space-y-3"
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
                    <span className="font-mono-num text-xs font-bold text-amber-300 shrink-0">
                      Lv. {sp.minLevel}
                    </span>
                  </div>

                  <p className="text-xs text-[#d5cab6] leading-relaxed">
                    {sp.description}
                  </p>

                  <div className="grid grid-cols-3 gap-2 border-t border-slate-800/80 pt-3 font-mono-num text-[11px]">
                    <div>
                      <span className="text-slate-400">Mana </span>
                      <span className="text-sky-300 font-bold">{sp.manaCost}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">CD </span>
                      <span className="text-amber-200 font-bold">{(sp.cooldownMs / 1000).toFixed(1)}s</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Rng </span>
                      <span className="text-emerald-300 font-bold">{sp.range}m</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: WEAPONS */}
        {activeTab === 'weapons' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0e131d] p-4">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-semibold text-[#cbbda4] mr-1">Min Level:</span>
                {[0, 10, 20, 40, 75].map((lvl) => (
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

            <div className="grid gap-4 md:grid-cols-2">
              {vocationWeapons.map((w) => {
                const drops = getItemDropSources(w.id);
                const obt = getItemObtainability(w.id);
                const rarityColor = RARITY_COLORS[w.rarity || 'common'] || '#94a3b8';
                return (
                  <div
                    key={w.id}
                    className="rounded-xl border border-slate-800 bg-[#0e131d] p-4 space-y-3"
                  >
                    <div className="flex items-start gap-3.5">
                      <button
                        type="button"
                        onClick={() => setInspectItem(w)}
                        aria-label={`Inspect ${w.name}`}
                        className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-slate-700/90 bg-[#080c13] hover:border-[#c5a059] transition-colors"
                      >
                        <ItemPreviewImage itemId={w.id} size={56} showIdleEffect />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="font-display text-base font-bold truncate" style={{ color: rarityColor }}>
                            {w.name}
                          </h4>
                          <span className="font-mono-num text-xs font-bold text-amber-300 shrink-0">
                            Lv. {w.minLevel || 1}
                          </span>
                        </div>
                        <p className="text-xs text-[#cbbda4] capitalize">
                          {w.subType || w.category} · {w.weight} oz
                        </p>
                      </div>
                    </div>

                    <p className="text-xs text-[#d5cab6]">{w.description}</p>

                    <div className="flex flex-wrap gap-4 border-t border-slate-800/80 pt-2.5 font-mono-num text-xs">
                      <span className="text-amber-300 font-semibold">Atk +{w.attack || 0}</span>
                      <span className="text-sky-300 font-semibold">Def +{w.defense || 0}</span>
                      {w.magicBonus ? <span className="text-purple-300 font-semibold">+{w.magicBonus} ML</span> : null}
                      {obt.canBuyInShop && <span className="text-emerald-300">{w.price} gp</span>}
                    </div>

                    <div className="border-t border-slate-800 pt-2 text-xs text-slate-300 flex items-center justify-between gap-2">
                      {drops.length > 0 ? (
                        <span className="text-amber-200 truncate">
                          Drops: {drops.slice(0, 2).map((d) => `${d.monsterName} (${d.regionLabel})`).join(', ')}
                        </span>
                      ) : (
                        <span className={obt.canBuyInShop ? 'text-emerald-300' : 'inline-flex items-center gap-1 text-amber-200'}>
                          {!obt.canBuyInShop && <Lock className="h-3 w-3 shrink-0" />}
                          <span>{obt.canBuyInShop ? 'Realm Merchant Shop' : obt.mode}</span>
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
          <div className="space-y-6">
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

            <div className="grid gap-4 md:grid-cols-2">
              {vocationArmor.map((it) => {
                const drops = getItemDropSources(it.id);
                const obt = getItemObtainability(it.id);
                const rarityColor = RARITY_COLORS[it.rarity || 'common'] || '#94a3b8';
                return (
                  <div
                    key={it.id}
                    className="rounded-xl border border-slate-800 bg-[#0e131d] p-4 space-y-3"
                  >
                    <div className="flex items-start gap-3.5">
                      <button
                        type="button"
                        onClick={() => setInspectItem(it)}
                        aria-label={`Inspect ${it.name}`}
                        className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-slate-700/90 bg-[#080c13] hover:border-[#c5a059] transition-colors"
                      >
                        <ItemPreviewImage itemId={it.id} size={56} showIdleEffect />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="font-display text-base font-bold truncate" style={{ color: rarityColor }}>
                            {it.name}
                          </h4>
                          <span className="font-mono-num text-xs font-bold text-amber-300 shrink-0">
                            Lv. {it.minLevel || 1}
                          </span>
                        </div>
                        <p className="text-xs text-[#cbbda4] capitalize">
                          {it.slot || it.category} · {it.weight} oz
                        </p>
                      </div>
                    </div>

                    <p className="text-xs text-[#d5cab6]">{it.description}</p>

                    <div className="flex flex-wrap gap-4 border-t border-slate-800/80 pt-2.5 font-mono-num text-xs">
                      <span className="text-emerald-300 font-semibold">Arm/Def +{it.armor || it.defense || 0}</span>
                      {it.magicBonus ? <span className="text-sky-300 font-semibold">+{it.magicBonus} ML</span> : null}
                      {obt.canBuyInShop && <span className="text-amber-200">{it.price} gp</span>}
                    </div>

                    <div className="border-t border-slate-800 pt-2 text-xs text-slate-300 flex items-center justify-between gap-2">
                      {drops.length > 0 ? (
                        <span className="text-amber-200 truncate">
                          Drops: {drops.slice(0, 2).map((d) => `${d.monsterName} (${d.regionLabel})`).join(', ')}
                        </span>
                      ) : (
                        <span className={obt.canBuyInShop ? 'text-emerald-300' : 'inline-flex items-center gap-1 text-amber-200'}>
                          {!obt.canBuyInShop && <Lock className="h-3 w-3 shrink-0" />}
                          <span>{obt.canBuyInShop ? 'Realm Merchant Shop' : obt.mode}</span>
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Switcher Footer */}
        <div className="border-t border-slate-800 pt-8 mt-12 space-y-6">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <h3 className="font-display text-lg font-bold text-[#fff7e6]">
                Explore All Four Classes
              </h3>
              <p className="text-xs text-[#cbbda4]">
                Compare stats, spell grimoires, and gear progression across Knight, Mage, Druid, and Paladin.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/vocations')}
              className="rounded-lg border border-[#c5a059]/40 bg-[#121926] px-4 py-2 font-display text-xs font-bold text-[#f6d365] hover:bg-[#1a2333]"
            >
              View All Classes
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {PLAYABLE_VOCATION_ORDER.map((vid) => {
              const v = VOCATIONS[vid];
              const isCurrent = vid === vocationId;
              return (
                <button
                  key={vid}
                  type="button"
                  onClick={() => onNavigate(`/vocations/${vid}`)}
                  className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                    isCurrent
                      ? 'border-[#c5a059] bg-[#1a2333]'
                      : 'border-slate-800 bg-[#0e131d] hover:border-slate-700'
                  }`}
                >
                  <VocationIllustration vocationId={vid} className="h-10 w-10 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-display text-sm font-bold text-[#fff7e6] truncate">
                      {getVocationDisplayName(vid)}
                    </div>
                    <div className="text-[10px] text-[#cbbda4] truncate">
                      {v.primaryWeaponLabel || v.primarySkill.toUpperCase()}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <ItemInspectModal item={inspectItem} onClose={() => setInspectItem(null)} onNavigate={onNavigate} />
    </div>
  );
};
