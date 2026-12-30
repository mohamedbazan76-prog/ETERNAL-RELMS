/**
 * FIVE PREMIUM CITIES & MASSIVE WORLD EXPANSION — Unified Aggregator
 *
 * Strictly additive: zero deletions, zero overwrites of existing zones, cities,
 * NPCs, monsters, items, quests, accounts, or saved player positions.
 *
 * Cities (ALL Premium-only, server-authoritative gated via existing canonical Premium system):
 *   1. Aurelion   — The Grand Capital      (tx 358..488, tz -274..-178 | Lv 10–138)
 *   2. Sylvaris   — The Emerald City       (tx 504..622, tz -272..-126 | Lv 20–118)
 *   3. Azrakar    — The Sunken Sands       (tx 630..750, tz -272..-126 | Lv 40–128)
 *   4. Frosthaven — The Northern Kingdom   (tx 358..488, tz -168..-68  | Lv 50–136)
 *   5. Dreadmoor  — The Cursed City        (tx 504..686, tz -116..50   | Lv 65–149)
 */

import type { ItemDef, MonsterTemplate, QuestDef, ZoneId, ZoneInfo } from './gameData.ts';
import type {
  FloorId,
  WorldLandmark,
  WorldNpcMarker,
  WorldSecretPassage,
  WorldSignpost,
  WorldTreasureChest,
} from './worldGrid.ts';
import {
  AURELION_BOUNDS,
  AURELION_DIALOGUES,
  AURELION_ITEMS,
  AURELION_LANDMARKS,
  AURELION_MONSTERS,
  AURELION_NPCS,
  AURELION_PACKS,
  AURELION_QUESTS,
  AURELION_SECRET_PASSAGES,
  AURELION_SIGNPOSTS,
  AURELION_TREASURE_CHESTS,
  AURELION_ZONES,
  applyAurelionSurface,
  applyAurelionUnderground,
} from './fiveCities/aurelion.ts';
import {
  SYLVARIS_BOUNDS,
  SYLVARIS_DIALOGUES,
  SYLVARIS_ITEMS,
  SYLVARIS_LANDMARKS,
  SYLVARIS_MONSTERS,
  SYLVARIS_NPCS,
  SYLVARIS_PACKS,
  SYLVARIS_QUESTS,
  SYLVARIS_SECRET_PASSAGES,
  SYLVARIS_SIGNPOSTS,
  SYLVARIS_TREASURE_CHESTS,
  SYLVARIS_ZONES,
  applySylvarisSurface,
  applySylvarisUnderground,
} from './fiveCities/sylvaris.ts';
import {
  AZRAKAR_BOUNDS,
  AZRAKAR_DIALOGUES,
  AZRAKAR_ITEMS,
  AZRAKAR_LANDMARKS,
  AZRAKAR_MONSTERS,
  AZRAKAR_NPCS,
  AZRAKAR_PACKS,
  AZRAKAR_QUESTS,
  AZRAKAR_SECRET_PASSAGES,
  AZRAKAR_SIGNPOSTS,
  AZRAKAR_TREASURE_CHESTS,
  AZRAKAR_ZONES,
  applyAzrakarSurface,
  applyAzrakarUnderground,
} from './fiveCities/azrakar.ts';
import {
  FROSTHAVEN_BOUNDS,
  FROSTHAVEN_DIALOGUES,
  FROSTHAVEN_ITEMS,
  FROSTHAVEN_LANDMARKS,
  FROSTHAVEN_MONSTERS,
  FROSTHAVEN_NPCS,
  FROSTHAVEN_PACKS,
  FROSTHAVEN_QUESTS,
  FROSTHAVEN_SECRET_PASSAGES,
  FROSTHAVEN_SIGNPOSTS,
  FROSTHAVEN_TREASURE_CHESTS,
  FROSTHAVEN_ZONES,
  applyFrosthavenSurface,
  applyFrosthavenUnderground,
} from './fiveCities/frosthaven.ts';
import {
  DREADMOOR_BOUNDS,
  DREADMOOR_DIALOGUES,
  DREADMOOR_ITEMS,
  DREADMOOR_LANDMARKS,
  DREADMOOR_MONSTERS,
  DREADMOOR_NPCS,
  DREADMOOR_PACKS,
  DREADMOOR_QUESTS,
  DREADMOOR_SECRET_PASSAGES,
  DREADMOOR_SIGNPOSTS,
  DREADMOOR_TREASURE_CHESTS,
  DREADMOOR_ZONES,
  applyDreadmoorSurface,
  applyDreadmoorUnderground,
} from './fiveCities/dreadmoor.ts';
import {
  txToX,
  tzToZ,
  type CityBounds,
  type CityNpcDialogueSpec,
  type CityPackSpawn,
  type CitySpawnDef,
  type FiveCityId,
  type FiveCitiesSurfaceContext,
  type FiveCitiesUndergroundContext,
} from './fiveCities/types.ts';

export type { FiveCityId, CityBounds, CityNpcDialogueSpec, CitySpawnDef };

export const FIVE_CITIES_BOUNDS_LIST: readonly CityBounds[] = [
  AURELION_BOUNDS,
  SYLVARIS_BOUNDS,
  AZRAKAR_BOUNDS,
  FROSTHAVEN_BOUNDS,
  DREADMOOR_BOUNDS,
];

export const FIVE_CITIES_BOUNDS_BY_ID: Record<FiveCityId, CityBounds> = {
  aurelion: AURELION_BOUNDS,
  sylvaris: SYLVARIS_BOUNDS,
  azrakar: AZRAKAR_BOUNDS,
  frosthaven: FROSTHAVEN_BOUNDS,
  dreadmoor: DREADMOOR_BOUNDS,
};

export const FIVE_CITIES_ZONE_IDS: readonly ZoneId[] = [
  'aurelion_city',
  'aurelion_plains',
  'aurelion_crypts',
  'sylvaris_city',
  'sylvaris_glade',
  'sylvaris_roots',
  'azrakar_city',
  'azrakar_dunes',
  'azrakar_tombs',
  'frosthaven_city',
  'frosthaven_glaciers',
  'frosthaven_caves',
  'dreadmoor_city',
  'dreadmoor_streets',
  'dreadmoor_crypts',
] as const;

const FIVE_CITIES_ZONE_SET = new Set<string>(FIVE_CITIES_ZONE_IDS);

export function isFiveCitiesZone(zone: ZoneId | string | null | undefined): boolean {
  return Boolean(zone && FIVE_CITIES_ZONE_SET.has(zone));
}

export const FIVE_CITIES_PORT_IDS = [
  'aurelion',
  'sylvaris',
  'azrakar',
  'frosthaven',
  'dreadmoor',
] as const;

export type FiveCityPortId = (typeof FIVE_CITIES_PORT_IDS)[number];

export function isFiveCityPortId(id: string): id is FiveCityPortId {
  return (FIVE_CITIES_PORT_IDS as readonly string[]).includes(id);
}

export const FIVE_CITIES_PORT_DESTINATIONS: Record<
  FiveCityPortId,
  { id: FiveCityPortId; name: string; subtitle: string; x: number; z: number; captainNpcId: string }
> = {
  aurelion: {
    id: 'aurelion',
    name: 'Aurelion — Grand Capital',
    subtitle: 'Royal Castle & Crypts · Lv 10–138 (Premium)',
    x: txToX(AURELION_BOUNDS.spawnTx),
    z: tzToZ(AURELION_BOUNDS.spawnTz),
    captainNpcId: 'npc-captain-aurelion',
  },
  sylvaris: {
    id: 'sylvaris',
    name: 'Sylvaris — Emerald City',
    subtitle: 'Living Trees & Roots · Lv 20–118 (Premium)',
    x: txToX(SYLVARIS_BOUNDS.spawnTx),
    z: tzToZ(SYLVARIS_BOUNDS.spawnTz),
    captainNpcId: 'npc-captain-sylvaris',
  },
  azrakar: {
    id: 'azrakar',
    name: 'Azrakar — Sunken Sands',
    subtitle: 'Pyramids & Tombs · Lv 40–128 (Premium)',
    x: txToX(AZRAKAR_BOUNDS.spawnTx),
    z: tzToZ(AZRAKAR_BOUNDS.spawnTz),
    captainNpcId: 'npc-captain-azrakar',
  },
  frosthaven: {
    id: 'frosthaven',
    name: 'Frosthaven — Northern Kingdom',
    subtitle: 'Snowy Fortress & Glaciers · Lv 50–136 (Premium)',
    x: txToX(FROSTHAVEN_BOUNDS.spawnTx),
    z: tzToZ(FROSTHAVEN_BOUNDS.spawnTz),
    captainNpcId: 'npc-captain-frosthaven',
  },
  dreadmoor: {
    id: 'dreadmoor',
    name: 'Dreadmoor — Cursed City',
    subtitle: 'Gothic Cathedral & Crypts · Lv 65–149 (Premium)',
    x: txToX(DREADMOOR_BOUNDS.spawnTx),
    z: tzToZ(DREADMOOR_BOUNDS.spawnTz),
    captainNpcId: 'npc-captain-dreadmoor',
  },
};

export function getFiveCityAtWorld(x: number, z: number): CityBounds | null {
  const tx = Math.floor(x / 2);
  const tz = Math.floor(z / 2);
  for (const b of FIVE_CITIES_BOUNDS_LIST) {
    if (tx >= b.minTx - 6 && tx <= b.maxTx && tz >= b.minTz && tz <= b.maxTz) {
      return b;
    }
  }
  return null;
}

export function isInsideFiveCitiesWorld(x: number, z: number): boolean {
  return getFiveCityAtWorld(x, z) !== null;
}

export function isFiveCitiesSafeZone(x: number, z: number, floor: FloorId = 0): boolean {
  if (floor !== 0) return false;
  const tx = Math.floor(x / 2);
  const tz = Math.floor(z / 2);
  for (const b of FIVE_CITIES_BOUNDS_LIST) {
    // Include harbor pier approach inside safe zone
    if (tx >= b.minTx - 5 && tx <= b.safeMaxTx && tz >= b.safeMinTz && tz <= b.safeMaxTz) {
      return true;
    }
  }
  return false;
}

export function getFiveCitiesZoneAt(x: number, z: number, floor: FloorId = 0): ZoneId | null {
  const b = getFiveCityAtWorld(x, z);
  if (!b) return null;
  if (b.id === 'aurelion') {
    if (floor < 0) return 'aurelion_crypts';
    return isFiveCitiesSafeZone(x, z, 0) ? 'aurelion_city' : 'aurelion_plains';
  }
  if (b.id === 'sylvaris') {
    if (floor < 0) return 'sylvaris_roots';
    return isFiveCitiesSafeZone(x, z, 0) ? 'sylvaris_city' : 'sylvaris_glade';
  }
  if (b.id === 'azrakar') {
    if (floor < 0) return 'azrakar_tombs';
    return isFiveCitiesSafeZone(x, z, 0) ? 'azrakar_city' : 'azrakar_dunes';
  }
  if (b.id === 'frosthaven') {
    if (floor < 0) return 'frosthaven_caves';
    return isFiveCitiesSafeZone(x, z, 0) ? 'frosthaven_city' : 'frosthaven_glaciers';
  }
  if (floor < 0) return 'dreadmoor_crypts';
  return isFiveCitiesSafeZone(x, z, 0) ? 'dreadmoor_city' : 'dreadmoor_streets';
}

export const FIVE_CITIES_ZONES: Record<string, ZoneInfo> = {
  ...AURELION_ZONES,
  ...SYLVARIS_ZONES,
  ...AZRAKAR_ZONES,
  ...FROSTHAVEN_ZONES,
  ...DREADMOOR_ZONES,
};

export const FIVE_CITIES_ITEMS: Record<string, ItemDef> = {
  ...AURELION_ITEMS,
  ...SYLVARIS_ITEMS,
  ...AZRAKAR_ITEMS,
  ...FROSTHAVEN_ITEMS,
  ...DREADMOOR_ITEMS,
};

export const FIVE_CITIES_MONSTERS: Record<string, MonsterTemplate> = {
  ...AURELION_MONSTERS,
  ...SYLVARIS_MONSTERS,
  ...AZRAKAR_MONSTERS,
  ...FROSTHAVEN_MONSTERS,
  ...DREADMOOR_MONSTERS,
};

export const FIVE_CITIES_QUESTS: QuestDef[] = [
  ...AURELION_QUESTS,
  ...SYLVARIS_QUESTS,
  ...AZRAKAR_QUESTS,
  ...FROSTHAVEN_QUESTS,
  ...DREADMOOR_QUESTS,
];

export const FIVE_CITIES_LANDMARKS: WorldLandmark[] = [
  ...AURELION_LANDMARKS,
  ...SYLVARIS_LANDMARKS,
  ...AZRAKAR_LANDMARKS,
  ...FROSTHAVEN_LANDMARKS,
  ...DREADMOOR_LANDMARKS,
];

export const FIVE_CITIES_NPCS: WorldNpcMarker[] = [
  ...AURELION_NPCS,
  ...SYLVARIS_NPCS,
  ...AZRAKAR_NPCS,
  ...FROSTHAVEN_NPCS,
  ...DREADMOOR_NPCS,
];

export const FIVE_CITIES_DIALOGUES: CityNpcDialogueSpec[] = [
  ...AURELION_DIALOGUES,
  ...SYLVARIS_DIALOGUES,
  ...AZRAKAR_DIALOGUES,
  ...FROSTHAVEN_DIALOGUES,
  ...DREADMOOR_DIALOGUES,
];

export const FIVE_CITIES_DIALOGUE_MAP = new Map<string, CityNpcDialogueSpec>(
  FIVE_CITIES_DIALOGUES.map((d) => [d.id, d])
);

export const FIVE_CITIES_SIGNPOSTS: WorldSignpost[] = [
  ...AURELION_SIGNPOSTS,
  ...SYLVARIS_SIGNPOSTS,
  ...AZRAKAR_SIGNPOSTS,
  ...FROSTHAVEN_SIGNPOSTS,
  ...DREADMOOR_SIGNPOSTS,
];

export const FIVE_CITIES_SECRET_PASSAGES: WorldSecretPassage[] = [
  ...AURELION_SECRET_PASSAGES,
  ...SYLVARIS_SECRET_PASSAGES,
  ...AZRAKAR_SECRET_PASSAGES,
  ...FROSTHAVEN_SECRET_PASSAGES,
  ...DREADMOOR_SECRET_PASSAGES,
];

export const FIVE_CITIES_TREASURE_CHESTS: WorldTreasureChest[] = [
  ...AURELION_TREASURE_CHESTS,
  ...SYLVARIS_TREASURE_CHESTS,
  ...AZRAKAR_TREASURE_CHESTS,
  ...FROSTHAVEN_TREASURE_CHESTS,
  ...DREADMOOR_TREASURE_CHESTS,
];

export function applyFiveCitiesSurface(ctx: FiveCitiesSurfaceContext): void {
  // Fill brand-new eastern ocean expansion cleanly with water before carving landmasses
  ctx.fillRect(496, -280, 755, 55, 'water', 0, 'Eastern Premium Ocean');
  // Carve each of the 5 massive Premium continents inside non-overlapping bounds
  applyAurelionSurface(ctx);
  applyFrosthavenSurface(ctx);
  applySylvarisSurface(ctx);
  applyAzrakarSurface(ctx);
  applyDreadmoorSurface(ctx);
}

export function applyFiveCitiesUnderground(ctx: FiveCitiesUndergroundContext): void {
  applyAurelionUnderground(ctx);
  applyFrosthavenUnderground(ctx);
  applySylvarisUnderground(ctx);
  applyAzrakarUnderground(ctx);
  applyDreadmoorUnderground(ctx);
}

const ALL_FIVE_CITY_PACKS: readonly CityPackSpawn[] = [
  ...AURELION_PACKS,
  ...SYLVARIS_PACKS,
  ...AZRAKAR_PACKS,
  ...FROSTHAVEN_PACKS,
  ...DREADMOOR_PACKS,
];

export function buildFiveCitiesSpawns(opts: {
  templates: Record<string, MonsterTemplate>;
  isWalkable: (x: number, z: number, floor: FloorId) => boolean;
}): CitySpawnDef[] {
  const out: CitySpawnDef[] = [];
  for (const pack of ALL_FIVE_CITY_PACKS) {
    pack.members.forEach((templateId, idx) => {
      if (!opts.templates[templateId]) return;
      const angle = (idx / Math.max(1, pack.members.length)) * Math.PI * 2;
      const dist = idx === 0 ? 0 : Math.min(pack.radius, 3 + idx * 1.4);
      let x = Math.round(pack.cx + Math.cos(angle) * dist);
      let z = Math.round(pack.cz + Math.sin(angle) * dist);
      // Ensure every spawn lands on a real walkable tile outside safe zones
      if (!opts.isWalkable(x, z, pack.floor)) {
        for (let r = 1; r <= 8; r++) {
          let found = false;
          for (const [dx, dz] of [
            [r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, r], [r, -r], [-r, -r],
          ]) {
            const cx = x + dx * 2;
            const cz = z + dz * 2;
            if (opts.isWalkable(cx, cz, pack.floor) && !isFiveCitiesSafeZone(cx, cz, pack.floor)) {
              x = cx;
              z = cz;
              found = true;
              break;
            }
          }
          if (found) break;
        }
      }
      out.push({ templateId, x, z, floor: pack.floor });
    });
  }
  return out;
}
