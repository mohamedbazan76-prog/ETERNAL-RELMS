import {
  ITEMS,
  MONSTER_TEMPLATES,
  QUESTS,
  SPELLS,
  VOCATIONS,
  ZONES,
  type SpellDef,
  type VocationId,
} from './gameData.ts';
import {
  PLAYABLE_VOCATION_ORDER,
  getMonsterRegionInfo,
  getQuestRegionInfo,
  getVocationDisplayName,
} from './portalCatalog.ts';
import { WORLD_LANDMARKS } from './worldGrid.ts';

export interface VocationStatBar {
  id: 'survivability' | 'mana' | 'reach' | 'capacity';
  label: string;
  pct: number;
  valueLabel: string;
}

export function computeVocationProfileBars(vocationId: VocationId): VocationStatBar[] {
  const voc = VOCATIONS[vocationId] || VOCATIONS.knight;
  const maxHp = Math.max(...PLAYABLE_VOCATION_ORDER.map((id) => VOCATIONS[id].baseHp + VOCATIONS[id].hpPerLevel * 50));
  const maxMp = Math.max(...PLAYABLE_VOCATION_ORDER.map((id) => VOCATIONS[id].baseMp + VOCATIONS[id].mpPerLevel * 50));
  const maxCap = Math.max(...PLAYABLE_VOCATION_ORDER.map((id) => VOCATIONS[id].baseCap + VOCATIONS[id].capPerLevel * 50));
  const maxRange = Math.max(...PLAYABLE_VOCATION_ORDER.map((id) => VOCATIONS[id].attackRange));

  const vocHp50 = voc.baseHp + voc.hpPerLevel * 50;
  const vocMp50 = voc.baseMp + voc.mpPerLevel * 50;
  const vocCap50 = voc.baseCap + voc.capPerLevel * 50;

  return [
    {
      id: 'survivability',
      label: 'Survivability',
      pct: Math.round((vocHp50 / maxHp) * 100),
      valueLabel: `${voc.baseHp} (+${voc.hpPerLevel}/lv)`,
    },
    {
      id: 'mana',
      label: 'Mana Pool',
      pct: Math.round((vocMp50 / maxMp) * 100),
      valueLabel: `${voc.baseMp} (+${voc.mpPerLevel}/lv)`,
    },
    {
      id: 'reach',
      label: 'Attack Reach',
      pct: Math.round((voc.attackRange / maxRange) * 100),
      valueLabel: `${voc.attackRange.toFixed(1)} m`,
    },
    {
      id: 'capacity',
      label: 'Carry Capacity',
      pct: Math.round((vocCap50 / maxCap) * 100),
      valueLabel: `${voc.baseCap} oz (+${voc.capPerLevel}/lv)`,
    },
  ];
}

export type CodexSearchResultKind = 'location' | 'creature' | 'item' | 'quest' | 'class';

export interface CodexSearchResult {
  id: string;
  kind: CodexSearchResultKind;
  title: string;
  subtitle: string;
  meta: string;
  routePath: string;
  score: number;
}

const FEATURED_DESTINATION_LINKS: CodexSearchResult[] = [
  {
    id: 'dest-world',
    kind: 'location',
    title: 'Interactive World Atlas',
    subtitle: 'Full 6-floor continent map, waypoints, spawns & NPCs',
    meta: 'World Map',
    routePath: '/world',
    score: 0,
  },
  {
    id: 'dest-cathedral',
    kind: 'location',
    title: 'The Forgotten Cathedral',
    subtitle: 'Subterranean 5-floor dungeon (Lv. 20–108) beneath Darkwood Forest',
    meta: 'Dungeon Guide',
    routePath: '/locations/forgotten-cathedral',
    score: 0,
  },
  {
    id: 'dest-ironfist',
    kind: 'location',
    title: 'The Ironfist Giant Camp',
    subtitle: '100% outdoor surface hunting camp (Floor 0, Lv. 20–40)',
    meta: 'Region Guide',
    routePath: '/locations/ironfist-camp',
    score: 0,
  },
];

function scoreTextMatch(query: string, primary: string, secondary: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  const p = primary.toLowerCase();
  const s = secondary.toLowerCase();
  if (p === q) return 120;
  if (p.startsWith(q)) return 95;
  if (p.includes(q)) return 75;
  if (s.includes(q)) return 45;
  return 0;
}

export function searchRealmCodex(query: string, limit = 14): CodexSearchResult[] {
  const trimmed = query.trim();
  if (!trimmed) {
    return [
      ...FEATURED_DESTINATION_LINKS,
      ...PLAYABLE_VOCATION_ORDER.map((vid) => ({
        id: `voc-${vid}`,
        kind: 'class' as const,
        title: getVocationDisplayName(vid),
        subtitle: VOCATIONS[vid].title,
        meta: `${VOCATIONS[vid].spells.length} Spells`,
        routePath: `/vocations/${vid}`,
        score: 80,
      })),
    ].slice(0, limit);
  }

  const results: CodexSearchResult[] = [];

  for (const dest of FEATURED_DESTINATION_LINKS) {
    const score = scoreTextMatch(trimmed, dest.title, dest.subtitle);
    if (score > 0) results.push({ ...dest, score: score + 10 });
  }

  for (const vid of PLAYABLE_VOCATION_ORDER) {
    const voc = VOCATIONS[vid];
    const name = getVocationDisplayName(vid);
    const score = scoreTextMatch(trimmed, name, `${voc.title} ${voc.description}`);
    if (score > 0) {
      results.push({
        id: `voc-${vid}`,
        kind: 'class',
        title: name,
        subtitle: voc.title,
        meta: `${voc.attackRange.toFixed(1)}m · ${voc.spells.length} Spells`,
        routePath: `/vocations/${vid}`,
        score: score + 6,
      });
    }
  }

  for (const lm of WORLD_LANDMARKS) {
    const zoneName = ZONES[lm.zone]?.name || lm.zone;
    const score = scoreTextMatch(trimmed, lm.name, `${zoneName} ${lm.levelHint}`);
    if (score > 0) {
      const routePath = lm.id.startsWith('cathedral_')
        ? '/locations/forgotten-cathedral'
        : lm.id.startsWith('ironfist_')
          ? '/locations/ironfist-camp'
          : '/world';
      results.push({
        id: `lm-${lm.id}`,
        kind: 'location',
        title: lm.name,
        subtitle: `${zoneName} · ${lm.levelHint}`,
        meta: `Floor ${lm.floor} · ${lm.x},${lm.z}`,
        routePath,
        score,
      });
    }
  }

  for (const m of Object.values(MONSTER_TEMPLATES)) {
    const reg = getMonsterRegionInfo(m.id, m.zone);
    const score = scoreTextMatch(trimmed, m.name, `${reg.label} ${m.id}`);
    if (score > 0) {
      results.push({
        id: `mon-${m.id}`,
        kind: 'creature',
        title: m.name,
        subtitle: `Lv.${m.level} · ${reg.label}`,
        meta: m.isBoss ? `Boss · ${m.maxHp.toLocaleString()} HP` : `${m.maxHp.toLocaleString()} HP`,
        routePath: '/creatures',
        score,
      });
    }
  }

  for (const it of Object.values(ITEMS)) {
    const score = scoreTextMatch(trimmed, it.name, `${it.category} ${it.description} ${it.id}`);
    if (score > 0) {
      results.push({
        id: `item-${it.id}`,
        kind: 'item',
        title: it.name,
        subtitle: `${it.rarity} · ${it.slot || it.category}`,
        meta: it.minLevel ? `Lv.${it.minLevel}+` : `${it.weight} oz`,
        routePath: `/items?q=${encodeURIComponent(it.name)}`,
        score,
      });
    }
  }

  for (const q of QUESTS) {
    const reg = getQuestRegionInfo(q);
    const score = scoreTextMatch(trimmed, q.title, `${reg.label} ${q.giver} ${q.story}`);
    if (score > 0) {
      results.push({
        id: `quest-${q.id}`,
        kind: 'quest',
        title: q.title,
        subtitle: `${reg.label} · ${q.giver}`,
        meta: `Lv.${q.minLevel}+ · ${q.steps.length} steps`,
        routePath: '/quests',
        score,
      });
    }
  }

  const pvpScore = scoreTextMatch(
    trimmed,
    'Open PvP Rules & Skulls',
    'pvp white skull red skull black skull frag blessing protection zone pz lock arena elo death loss amulet'
  );
  if (pvpScore > 0) {
    results.push({
      id: 'guide-pvp',
      kind: 'location',
      title: 'Open PvP Rules & Skulls',
      subtitle: 'Skulls, Frags, Safe Zones & Arena ELO',
      meta: 'Guide & Calculator',
      routePath: '/pvp',
      score: pvpScore + 4,
    });
  }

  return results
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
    .slice(0, limit);
}

export function filterSpellsByQueryAndVocation(
  vocationFilter: 'all' | VocationId,
  query: string,
  spells: SpellDef[] = Object.values(SPELLS)
): SpellDef[] {
  const q = query.trim().toLowerCase();
  return spells
    .filter((sp) => (vocationFilter === 'all' ? true : sp.vocations.includes(vocationFilter)))
    .filter((sp) => {
      if (!q) return true;
      return (
        sp.name.toLowerCase().includes(q) ||
        sp.words.toLowerCase().includes(q) ||
        sp.description.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => a.minLevel - b.minLevel || a.manaCost - b.manaCost);
}

export interface BreadcrumbItem {
  label: string;
  path?: string;
}

export function getBreadcrumbTrail(pathname: string): BreadcrumbItem[] {
  const clean = pathname || '/';
  if (clean === '/') return [{ label: 'Home' }];
  if (clean === '/news') return [{ label: 'Home', path: '/' }, { label: 'News & Chronicles' }];
  if (clean === '/world') return [{ label: 'Home', path: '/' }, { label: 'World Atlas' }];
  if (clean === '/locations/forgotten-cathedral') {
    return [
      { label: 'Home', path: '/' },
      { label: 'World Atlas', path: '/world' },
      { label: 'The Forgotten Cathedral' },
    ];
  }
  if (clean === '/locations/ironfist-camp') {
    return [
      { label: 'Home', path: '/' },
      { label: 'World Atlas', path: '/world' },
      { label: 'Ironfist Giant Camp' },
    ];
  }
  if (clean === '/vocations') return [{ label: 'Home', path: '/' }, { label: 'Playable Classes' }];
  if (clean.startsWith('/vocations/')) {
    const vocId = clean.slice('/vocations/'.length) as VocationId;
    return [
      { label: 'Home', path: '/' },
      { label: 'Classes', path: '/vocations' },
      { label: getVocationDisplayName(vocId) },
    ];
  }
  if (clean === '/creatures') return [{ label: 'Home', path: '/' }, { label: 'Creatures Bestiary' }];
  if (clean === '/items') return [{ label: 'Home', path: '/' }, { label: 'Items Database' }];
  if (clean === '/quests') return [{ label: 'Home', path: '/' }, { label: 'Quests Codex' }];
  if (clean === '/characters') return [{ label: 'Home', path: '/' }, { label: 'Characters' }];
  if (clean.startsWith('/characters/')) {
    const name = decodeURIComponent(clean.slice('/characters/'.length));
    return [
      { label: 'Home', path: '/' },
      { label: 'Characters', path: '/characters' },
      { label: name },
    ];
  }
  if (clean === '/highscores') return [{ label: 'Home', path: '/' }, { label: 'Highscores' }];
  if (clean === '/guilds') return [{ label: 'Home', path: '/' }, { label: 'Guilds' }];
  if (clean.startsWith('/guilds/')) {
    return [
      { label: 'Home', path: '/' },
      { label: 'Guilds', path: '/guilds' },
      { label: 'Guild Charter' },
    ];
  }
  if (clean === '/support') return [{ label: 'Home', path: '/' }, { label: 'Support & Spells' }];
  if (clean === '/pvp') return [{ label: 'Home', path: '/' }, { label: 'PvP Rules & Arena' }];
  if (clean === '/account') return [{ label: 'Home', path: '/' }, { label: 'Account Management' }];
  if (clean === '/login') return [{ label: 'Home', path: '/' }, { label: 'Sign In' }];
  if (clean === '/register') return [{ label: 'Home', path: '/' }, { label: 'Create Account' }];
  if (clean === '/admin') return [{ label: 'Home', path: '/' }, { label: 'Administration' }];
  return [{ label: 'Home', path: '/' }, { label: 'Portal' }];
}

export interface WorldRegionPreset {
  id: string;
  label: string;
  subtitle: string;
  floor: -5 | -4 | -3 | -2 | -1 | 0;
  landmarkId: string;
  zoom: number;
  resetFullWorld?: boolean;
}

export const WORLD_REGION_PRESETS: WorldRegionPreset[] = [
  {
    id: 'full',
    label: 'Full Continent',
    subtitle: 'Complete surface panorama',
    floor: 0,
    landmarkId: 'egypt_city',
    zoom: 1.0,
    resetFullWorld: true,
  },
  {
    id: 'eldoria',
    label: 'Eldoria Citadel',
    subtitle: 'Safe starting capital',
    floor: 0,
    landmarkId: 'fountain',
    zoom: 2.35,
  },
  {
    id: 'port_solis',
    label: 'Port Solis',
    subtitle: 'Coastal harbor gateway',
    floor: 0,
    landmarkId: 'port_solis_harbor',
    zoom: 2.4,
  },
  {
    id: 'aetherport',
    label: 'Aetherport',
    subtitle: 'Maritime showcase city',
    floor: 0,
    landmarkId: 'aetherport_plaza',
    zoom: 2.4,
  },
  {
    id: 'egypt',
    label: 'Egypt & Dunes',
    subtitle: 'Northern desert kingdom',
    floor: 0,
    landmarkId: 'egypt_city',
    zoom: 2.2,
  },
  {
    id: 'ironfist',
    label: 'Ironfist Camp',
    subtitle: 'Outdoor giant highlands',
    floor: 0,
    landmarkId: 'ironfist_central_camp',
    zoom: 2.75,
  },
  {
    id: 'cathedral_gate',
    label: 'Cathedral Gate',
    subtitle: 'Darkwood ruin entrance',
    floor: 0,
    landmarkId: 'cathedral_courtyard_gate',
    zoom: 2.6,
  },
  {
    id: 'cathedral_abyss',
    label: 'Sealed Abyss (-5)',
    subtitle: 'Arch-Confessor sanctum',
    floor: -5,
    landmarkId: 'cathedral_f5_boss_sanctum',
    zoom: 2.5,
  },
];

