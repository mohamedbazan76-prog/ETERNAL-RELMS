import {
  GRID_HEIGHT,
  GRID_MIN_TX,
  GRID_MIN_TZ,
  GRID_WIDTH,
  TILE_SIZE,
  WORLD_NPCS,
  WORLD_ROPE_SPOTS,
  WORLD_SECRET_PASSAGES,
  WORLD_TRAPS,
  WORLD_TREASURE_CHESTS,
  getGridCells,
  getWorldStairs,
  gridToWorld,
  type FloorId,
  type TileCell,
} from './worldGrid.ts';
import { isInsideForgottenCathedral } from './forgottenCathedral.ts';

export type CaveDecorationQuality = 'low' | 'medium' | 'high' | 'ultra';

export type CaveDecorationCategory = 'egypt_ruins' | 'dungeon_crypt' | 'natural' | 'lighting';

export type CaveDecorationType =
  // Ancient Egyptian Ruins
  | 'broken_column'
  | 'fallen_obelisk'
  | 'wall_relief'
  | 'hieroglyph_panel'
  | 'cracked_statue'
  | 'sarcophagus'
  | 'urn_cluster'
  // Dungeon / Crypt Props
  | 'iron_cage'
  | 'hanging_chain'
  | 'skull_pile'
  | 'bone_heap'
  | 'weapon_rack'
  | 'prop_chest_closed'
  | 'prop_chest_open'
  | 'wooden_crate'
  | 'wooden_barrel'
  // Natural Cave Features
  | 'stalagmite'
  | 'stalactite'
  | 'glow_crystal'
  | 'glow_mushroom'
  | 'rock_pile'
  | 'shallow_puddle'
  | 'hanging_root'
  | 'cobweb'
  // Lighting Props
  | 'wall_torch'
  | 'standing_brazier'
  | 'hanging_lantern'
  | 'rune_stone'
  // Extended Biome Props (Additive)
  | 'lava_fissure'
  | 'magma_pool'
  | 'demonic_monolith'
  | 'crystal_spire'
  | 'moss_drape'
  | 'mine_track'
  | 'mine_support'
  | 'ore_vein'
  | 'candle_cluster'
  | 'ossuary_alcove';

export type CaveAccentTone = 'teal' | 'amber' | 'blue' | 'crimson' | 'violet';

export interface CaveDecorationPlacement {
  type: CaveDecorationType;
  category: CaveDecorationCategory;
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
  variant: number;
  tone: CaveAccentTone;
  tiltX: number;
  tiltZ: number;
  /** Optional wall-facing normal X/Z (points from wall into open room) */
  nx: number;
  nz: number;
}

export interface CaveKeyLightPlacement {
  x: number;
  y: number;
  z: number;
  colorHex: number;
  intensity: number;
  distance: number;
  tone: CaveAccentTone;
}

export interface CaveLightNode {
  x: number;
  y: number;
  z: number;
  colorHex: number;
  intensity: number;
  distance: number;
  kind: 'torch' | 'brazier' | 'lantern' | 'candle' | 'crystal' | 'rune' | 'magma' | 'obelisk';
}

export interface CaveDecorationPlan {
  floorId: FloorId;
  themeName: string;
  items: CaveDecorationPlacement[];
  byType: Record<CaveDecorationType, CaveDecorationPlacement[]>;
  keyLights: CaveKeyLightPlacement[];
  categoryCounts: Record<CaveDecorationCategory, number>;
}

export const ALL_CAVE_DECORATION_TYPES: readonly CaveDecorationType[] = [
  'broken_column',
  'fallen_obelisk',
  'wall_relief',
  'hieroglyph_panel',
  'cracked_statue',
  'sarcophagus',
  'urn_cluster',
  'iron_cage',
  'hanging_chain',
  'skull_pile',
  'bone_heap',
  'weapon_rack',
  'prop_chest_closed',
  'prop_chest_open',
  'wooden_crate',
  'wooden_barrel',
  'stalagmite',
  'stalactite',
  'glow_crystal',
  'glow_mushroom',
  'rock_pile',
  'shallow_puddle',
  'hanging_root',
  'cobweb',
  'wall_torch',
  'standing_brazier',
  'hanging_lantern',
  'rune_stone',
  'lava_fissure',
  'magma_pool',
  'demonic_monolith',
  'crystal_spire',
  'moss_drape',
  'mine_track',
  'mine_support',
  'ore_vein',
  'candle_cluster',
  'ossuary_alcove',
];

export const DECORATION_CATEGORY_BY_TYPE: Record<CaveDecorationType, CaveDecorationCategory> = {
  broken_column: 'egypt_ruins',
  fallen_obelisk: 'egypt_ruins',
  wall_relief: 'egypt_ruins',
  hieroglyph_panel: 'egypt_ruins',
  cracked_statue: 'egypt_ruins',
  sarcophagus: 'egypt_ruins',
  urn_cluster: 'egypt_ruins',
  iron_cage: 'dungeon_crypt',
  hanging_chain: 'dungeon_crypt',
  skull_pile: 'dungeon_crypt',
  bone_heap: 'dungeon_crypt',
  weapon_rack: 'dungeon_crypt',
  prop_chest_closed: 'dungeon_crypt',
  prop_chest_open: 'dungeon_crypt',
  wooden_crate: 'dungeon_crypt',
  wooden_barrel: 'dungeon_crypt',
  stalagmite: 'natural',
  stalactite: 'natural',
  glow_crystal: 'natural',
  glow_mushroom: 'natural',
  rock_pile: 'natural',
  shallow_puddle: 'natural',
  hanging_root: 'natural',
  cobweb: 'natural',
  wall_torch: 'lighting',
  standing_brazier: 'lighting',
  hanging_lantern: 'lighting',
  rune_stone: 'lighting',
  lava_fissure: 'natural',
  magma_pool: 'natural',
  demonic_monolith: 'dungeon_crypt',
  crystal_spire: 'natural',
  moss_drape: 'natural',
  mine_track: 'dungeon_crypt',
  mine_support: 'dungeon_crypt',
  ore_vein: 'natural',
  candle_cluster: 'lighting',
  ossuary_alcove: 'dungeon_crypt',
};

const TONE_HEX: Record<CaveAccentTone, number> = {
  teal: 0x2dd4bf,
  amber: 0xf59e0b,
  blue: 0x38bdf8,
  crimson: 0xf43f5e,
  violet: 0xc084fc,
};

export function getCaveAccentHex(tone: CaveAccentTone): number {
  return TONE_HEX[tone];
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function levelToY(level: -1 | 0 | 1): number {
  if (level === 1) return 1.5;
  if (level === -1) return -1.2;
  return 0;
}

function createEmptyByType(): Record<CaveDecorationType, CaveDecorationPlacement[]> {
  const out = {} as Record<CaveDecorationType, CaveDecorationPlacement[]>;
  for (const t of ALL_CAVE_DECORATION_TYPES) out[t] = [];
  return out;
}

interface FloorWeights {
  themeName: string;
  tones: readonly CaveAccentTone[];
  egypt: readonly [CaveDecorationType, number][];
  crypt: readonly [CaveDecorationType, number][];
  natural: readonly [CaveDecorationType, number][];
  lighting: readonly [CaveDecorationType, number][];
  categoryRoll: readonly [CaveDecorationCategory, number][];
  /** Target total placements budget scaled by quality */
  budgetHigh: number;
}

function getFloorThemeWeights(floorId: FloorId): FloorWeights {
  if (floorId === -1) {
    // Ruins & Temple theme with strong Egyptian flavor + rich crypt/natural mix
    return {
      themeName: 'Ruins & Temple',
      tones: ['amber', 'amber', 'teal', 'blue'],
      egypt: [
        ['broken_column', 20],
        ['urn_cluster', 22],
        ['wall_relief', 18],
        ['hieroglyph_panel', 18],
        ['fallen_obelisk', 10],
        ['cracked_statue', 12],
        ['sarcophagus', 9],
      ],
      crypt: [
        ['wooden_crate', 18],
        ['wooden_barrel', 18],
        ['skull_pile', 12],
        ['bone_heap', 12],
        ['weapon_rack', 9],
        ['prop_chest_closed', 7],
        ['prop_chest_open', 5],
        ['iron_cage', 6],
        ['hanging_chain', 8],
      ],
      natural: [
        ['stalagmite', 16],
        ['stalactite', 16],
        ['glow_crystal', 14],
        ['glow_mushroom', 18],
        ['rock_pile', 16],
        ['shallow_puddle', 16],
        ['hanging_root', 18],
        ['moss_drape', 18],
        ['ore_vein', 10],
        ['cobweb', 14],
      ],
      lighting: [
        ['wall_torch', 32],
        ['standing_brazier', 24],
        ['hanging_lantern', 18],
        ['candle_cluster', 12],
        ['rune_stone', 12],
      ],
      categoryRoll: [
        ['egypt_ruins', 32],
        ['natural', 26],
        ['dungeon_crypt', 18],
        ['lighting', 24],
      ],
      budgetHigh: 1080,
    };
  }
  if (floorId === -2) {
    // Deep Crystal & Crypt/Tomb theme
    return {
      themeName: 'Crypt & Deep Crystal Caves',
      tones: ['blue', 'teal', 'blue', 'amber'],
      egypt: [
        ['sarcophagus', 26],
        ['cracked_statue', 16],
        ['urn_cluster', 16],
        ['broken_column', 14],
        ['wall_relief', 12],
        ['hieroglyph_panel', 12],
        ['fallen_obelisk', 7],
      ],
      crypt: [
        ['iron_cage', 16],
        ['hanging_chain', 18],
        ['skull_pile', 20],
        ['bone_heap', 20],
        ['ossuary_alcove', 14],
        ['weapon_rack', 13],
        ['wooden_crate', 12],
        ['wooden_barrel', 12],
        ['prop_chest_closed', 10],
        ['prop_chest_open', 7],
      ],
      natural: [
        ['crystal_spire', 20],
        ['glow_crystal', 18],
        ['glow_mushroom', 16],
        ['shallow_puddle', 16],
        ['stalagmite', 16],
        ['stalactite', 16],
        ['rock_pile', 14],
        ['moss_drape', 10],
        ['hanging_root', 10],
        ['cobweb', 20],
      ],
      lighting: [
        ['hanging_lantern', 26],
        ['wall_torch', 24],
        ['standing_brazier', 22],
        ['candle_cluster', 16],
        ['rune_stone', 20],
      ],
      categoryRoll: [
        ['dungeon_crypt', 32],
        ['egypt_ruins', 23],
        ['natural', 21],
        ['lighting', 24],
      ],
      budgetHigh: 1180,
    };
  }
  if (floorId === -3) {
    // Abyss / Deep Crystal & Magma Cavern theme
    return {
      themeName: 'Abyss — Volcanic & Crystal Cavern',
      tones: ['teal', 'amber', 'blue', 'crimson', 'violet'],
      egypt: [
        ['fallen_obelisk', 18],
        ['broken_column', 18],
        ['cracked_statue', 15],
        ['sarcophagus', 12],
        ['hieroglyph_panel', 11],
        ['wall_relief', 10],
        ['urn_cluster', 12],
      ],
      crypt: [
        ['demonic_monolith', 20],
        ['prop_chest_open', 10],
        ['prop_chest_closed', 10],
        ['skull_pile', 15],
        ['bone_heap', 14],
        ['iron_cage', 13],
        ['hanging_chain', 16],
        ['weapon_rack', 9],
        ['wooden_crate', 7],
        ['wooden_barrel', 7],
      ],
      natural: [
        ['glow_crystal', 24],
        ['crystal_spire', 18],
        ['lava_fissure', 18],
        ['magma_pool', 14],
        ['glow_mushroom', 20],
        ['stalagmite', 20],
        ['stalactite', 18],
        ['rock_pile', 18],
        ['hanging_root', 10],
        ['shallow_puddle', 8],
        ['cobweb', 10],
      ],
      lighting: [
        ['rune_stone', 30],
        ['standing_brazier', 30],
        ['wall_torch', 20],
        ['candle_cluster', 14],
        ['hanging_lantern', 14],
      ],
      categoryRoll: [
        ['natural', 35],
        ['lighting', 26],
        ['egypt_ruins', 19],
        ['dungeon_crypt', 20],
      ],
      budgetHigh: 1240,
    };
  }
  if (floorId === -4) {
    // Ancient Catacombs (Burial Rings, Ossuaries, Candles & Tombs)
    return {
      themeName: 'Ancient Catacombs',
      tones: ['violet', 'amber', 'crimson', 'blue'],
      egypt: [
        ['sarcophagus', 30],
        ['cracked_statue', 20],
        ['broken_column', 18],
        ['urn_cluster', 16],
        ['wall_relief', 12],
        ['hieroglyph_panel', 10],
        ['fallen_obelisk', 8],
      ],
      crypt: [
        ['ossuary_alcove', 28],
        ['skull_pile', 26],
        ['bone_heap', 24],
        ['iron_cage', 18],
        ['hanging_chain', 22],
        ['weapon_rack', 12],
        ['prop_chest_closed', 10],
        ['prop_chest_open', 8],
        ['demonic_monolith', 12],
      ],
      natural: [
        ['cobweb', 26],
        ['rock_pile', 14],
        ['stalagmite', 12],
        ['stalactite', 16],
        ['shallow_puddle', 12],
        ['glow_crystal', 10],
        ['glow_mushroom', 8],
      ],
      lighting: [
        ['candle_cluster', 34],
        ['standing_brazier', 28],
        ['hanging_lantern', 24],
        ['wall_torch', 22],
        ['rune_stone', 16],
      ],
      categoryRoll: [
        ['dungeon_crypt', 40],
        ['lighting', 26],
        ['egypt_ruins', 22],
        ['natural', 12],
      ],
      budgetHigh: 420,
    };
  }
  // Floor -5: Forbidden Sanctum (Obsidian, Blood-Amethyst, Demonic Monoliths)
  return {
    themeName: 'Forbidden Sanctum',
    tones: ['crimson', 'violet', 'amber', 'crimson'],
    egypt: [
      ['fallen_obelisk', 22],
      ['cracked_statue', 22],
      ['broken_column', 18],
      ['sarcophagus', 16],
      ['wall_relief', 10],
      ['hieroglyph_panel', 10],
    ],
    crypt: [
      ['demonic_monolith', 32],
      ['hanging_chain', 24],
      ['iron_cage', 20],
      ['ossuary_alcove', 18],
      ['skull_pile', 18],
      ['bone_heap', 16],
      ['prop_chest_closed', 8],
      ['prop_chest_open', 6],
    ],
    natural: [
      ['lava_fissure', 20],
      ['magma_pool', 16],
      ['crystal_spire', 16],
      ['glow_crystal', 14],
      ['stalagmite', 16],
      ['stalactite', 16],
      ['cobweb', 14],
      ['rock_pile', 12],
    ],
    lighting: [
      ['standing_brazier', 32],
      ['rune_stone', 30],
      ['candle_cluster', 24],
      ['wall_torch', 18],
      ['hanging_lantern', 14],
    ],
    categoryRoll: [
      ['dungeon_crypt', 32],
      ['lighting', 28],
      ['natural', 24],
      ['egypt_ruins', 16],
    ],
    budgetHigh: 260,
  };
}

function pickWeighted<T extends string>(
  entries: readonly [T, number][],
  rng: () => number
): T {
  let total = 0;
  for (let i = 0; i < entries.length; i++) total += entries[i][1];
  let roll = rng() * total;
  for (let i = 0; i < entries.length; i++) {
    roll -= entries[i][1];
    if (roll <= 0) return entries[i][0];
  }
  return entries[entries.length - 1][0];
}

function qualityMultiplier(quality: CaveDecorationQuality): number {
  if (quality === 'low') return 0.34;
  if (quality === 'medium') return 0.64;
  if (quality === 'ultra') return 1.15;
  return 1.0;
}

const CARDINAL_DIRS: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const HANGING_TYPES = new Set<CaveDecorationType>([
  'stalactite',
  'iron_cage',
  'hanging_chain',
  'hanging_root',
  'moss_drape',
  'cobweb',
  'hanging_lantern',
]);

const WALL_MOUNT_TYPES = new Set<CaveDecorationType>([
  'wall_relief',
  'hieroglyph_panel',
  'wall_torch',
  'ossuary_alcove',
  'cobweb',
]);

const LARGE_PROP_TYPES = new Set<CaveDecorationType>([
  'broken_column',
  'fallen_obelisk',
  'cracked_statue',
  'sarcophagus',
  'weapon_rack',
  'prop_chest_closed',
  'prop_chest_open',
  'rune_stone',
  'demonic_monolith',
  'crystal_spire',
  'mine_support',
]);

interface CandidateSlot {
  gx: number;
  gz: number;
  wx: number;
  wz: number;
  wy: number;
  wallDirX: number; // points from tile toward adjacent wall
  wallDirZ: number;
  isCorner: boolean;
  isEgyptArea: boolean;
  isNearStair: boolean;
  openNeighbors: number;
  cellKind: TileCell['kind'];
}

/**
 * Generates a deterministic, non-blocking, wall/pillar/corner-anchored decoration plan
 * for any underground floor (-1, -2, -3). Pure logic — zero Three.js dependencies.
 */
export function planCaveDecorations(
  floorId: FloorId,
  quality: CaveDecorationQuality = 'high',
  /** Optional extra exclusion points (e.g. spawn points) in world coords */
  extraExclusions: readonly { x: number; z: number; radius?: number }[] = []
): CaveDecorationPlan {
  const byType = createEmptyByType();
  const categoryCounts: Record<CaveDecorationCategory, number> = {
    egypt_ruins: 0,
    dungeon_crypt: 0,
    natural: 0,
    lighting: 0,
  };
  const weights = getFloorThemeWeights(floorId);
  if (floorId >= 0) {
    return {
      floorId,
      themeName: weights.themeName,
      items: [],
      byType,
      keyLights: [],
      categoryCounts,
    };
  }

  const cells = getGridCells(floorId);
  const rng = seededRand(402109 + Math.abs(floorId) * 19739);
  const mult = qualityMultiplier(quality);
  const budget = Math.max(120, Math.round(weights.budgetHigh * mult));

  // Build spatial exclusion list (stairs, NPCs, chests, traps, rope spots, secret passages)
  const exclusions: { x: number; z: number; rSq: number }[] = [];
  const stairZones: { x: number; z: number }[] = [];
  for (const s of getWorldStairs(floorId)) {
    stairZones.push({ x: s.fromX, z: s.fromZ });
    exclusions.push({ x: s.fromX, z: s.fromZ, rSq: 2.8 * 2.8 });
    exclusions.push({ x: s.exitX, z: s.exitZ, rSq: 2.5 * 2.5 });
  }
  for (const npc of WORLD_NPCS) {
    if (npc.floor === floorId) exclusions.push({ x: npc.x, z: npc.z, rSq: 3.0 * 3.0 });
  }
  for (const ch of WORLD_TREASURE_CHESTS) {
    if (ch.floor === floorId) exclusions.push({ x: ch.x, z: ch.z, rSq: 2.5 * 2.5 });
  }
  for (const tr of WORLD_TRAPS) {
    if (tr.floor === floorId) exclusions.push({ x: tr.x, z: tr.z, rSq: 1.9 * 1.9 });
  }
  for (const rs of WORLD_ROPE_SPOTS) {
    if (rs.floor === floorId) exclusions.push({ x: rs.x, z: rs.z, rSq: 2.4 * 2.4 });
  }
  for (const sp of WORLD_SECRET_PASSAGES) {
    if (sp.floor === floorId) exclusions.push({ x: sp.x, z: sp.z, rSq: 2.6 * 2.6 });
  }
  for (const ex of extraExclusions) {
    const r = ex.radius ?? 1.8;
    exclusions.push({ x: ex.x, z: ex.z, rSq: r * r });
  }

  const isExcluded = (wx: number, wz: number): boolean => {
    for (let i = 0; i < exclusions.length; i++) {
      const e = exclusions[i];
      const dx = wx - e.x;
      const dz = wz - e.z;
      if (dx * dx + dz * dz < e.rSq) return true;
    }
    return false;
  };

  const isNearStair = (wx: number, wz: number): boolean => {
    for (let i = 0; i < stairZones.length; i++) {
      const s = stairZones[i];
      const dx = wx - s.x;
      const dz = wz - s.z;
      if (dx * dx + dz * dz < 6.5 * 6.5) return true;
    }
    return false;
  };

  const slots: CandidateSlot[] = [];
  const usedTileKeys = new Set<number>();

  for (let gz = 1; gz < GRID_HEIGHT - 1; gz++) {
    for (let gx = 1; gx < GRID_WIDTH - 1; gx++) {
      const cell = cells[gz * GRID_WIDTH + gx];
      if (!cell || !cell.walkable || cell.kind === 'stairs' || cell.kind === 'water') continue;

      const { x: wx, z: wz } = gridToWorld(gx, gz);
      // On Floors -1..-3, skip the Forgotten Cathedral interior (cathedralProps owns it).
      // On Floors -4 (Catacombs) & -5 (Forbidden Sanctum), allow rich perimeter wall-hugging props
      // while keeping the central mausoleum/boss daises completely unobstructed.
      if (floorId >= -3 && isInsideForgottenCathedral(wx, wz, floorId)) continue;
      if (floorId === -4 && Math.hypot(wx - 441, wz - 5) < 10) continue;
      if (floorId === -5 && (Math.hypot(wx - 441, wz - 58) < 11 || Math.hypot(wx - 441, wz - 1) < 8)) continue;
      if (isExcluded(wx, wz)) continue;

      // Count adjacent walls & open walkable neighbors
      let wallCount = 0;
      let openNeighbors = 0;
      let wallSumX = 0;
      let wallSumZ = 0;
      let hasWallX = false;
      let hasWallZ = false;
      let primaryWallX = 0;
      let primaryWallZ = 0;

      for (const [dx, dz] of CARDINAL_DIRS) {
        const nb = cells[(gz + dz) * GRID_WIDTH + (gx + dx)];
        if (!nb || nb.kind === 'wall') {
          wallCount++;
          wallSumX += dx;
          wallSumZ += dz;
          if (dx !== 0) hasWallX = true;
          if (dz !== 0) hasWallZ = true;
          if (primaryWallX === 0 && primaryWallZ === 0) {
            primaryWallX = dx;
            primaryWallZ = dz;
          }
        } else if (nb.walkable && nb.kind !== 'stairs') {
          openNeighbors++;
        }
      }

      // Only decorate wall-hugging, pillar-hugging, corner, or wide-chamber edge tiles
      if (wallCount === 0) continue;
      // Keep tight 1-tile bottlenecks completely clear of obstructions
      if (openNeighbors < 2) continue;

      const isCorner = hasWallX && hasWallZ;
      const mag = Math.hypot(wallSumX, wallSumZ) || 1;
      const wallDirX = isCorner ? primaryWallX : wallSumX / mag;
      const wallDirZ = isCorner ? primaryWallZ : wallSumZ / mag;

      slots.push({
        gx,
        gz,
        wx,
        wz,
        wy: levelToY(cell.level),
        wallDirX,
        wallDirZ,
        isCorner,
        isEgyptArea: wz <= -114 || cell.kind === 'sandstone',
        isNearStair: isNearStair(wx, wz),
        openNeighbors,
        cellKind: cell.kind,
      });
    }
  }

  // Deterministic Fisher-Yates shuffle so decorations spread evenly across ALL cave networks
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = slots[i];
    slots[i] = slots[j];
    slots[j] = tmp;
  }

  const items: CaveDecorationPlacement[] = [];
  const pushPlacement = (p: CaveDecorationPlacement) => {
    items.push(p);
    byType[p.type].push(p);
    categoryCounts[p.category]++;
  };

  // Spatial occupancy buckets (simple grid cell map to avoid overlapping larger props)
  const occupiedLarge = new Map<string, number>();
  const canPlaceLargeAt = (wx: number, wz: number, minDist = 3.2): boolean => {
    const cx = Math.floor(wx / 4);
    const cz = Math.floor(wz / 4);
    const rSq = minDist * minDist;
    for (let oz = -1; oz <= 1; oz++) {
      for (let ox = -1; ox <= 1; ox++) {
        const key = `${cx + ox},${cz + oz}`;
        if (!occupiedLarge.has(key)) continue;
        const packed = occupiedLarge.get(key)!;
        const px = Math.floor(packed / 10000) - 5000;
        const pz = (packed % 10000) - 5000;
        const dx = wx - px;
        const dz = wz - pz;
        if (dx * dx + dz * dz < rSq) return false;
      }
    }
    return true;
  };
  const markLargeAt = (wx: number, wz: number) => {
    const cx = Math.floor(wx / 4);
    const cz = Math.floor(wz / 4);
    const key = `${cx},${cz}`;
    const px = Math.round(wx) + 5000;
    const pz = Math.round(wz) + 5000;
    occupiedLarge.set(key, px * 10000 + pz);
  };

  const makePlacement = (slot: CandidateSlot, type: CaveDecorationType): CaveDecorationPlacement => {
    // Outward normal points from wall into open room
    const nx = -slot.wallDirX;
    const nz = -slot.wallDirZ;
    const baseRotY = Math.atan2(nx, nz);

    const isHanging = HANGING_TYPES.has(type);
    const isWallMount = WALL_MOUNT_TYPES.has(type);
    const isLarge = LARGE_PROP_TYPES.has(type);

    // Offset prop snugly in front of adjacent wall (plus cave rock relief thickness)
    // so floor props never clip into walls while keeping corridor centers open.
    let wallPush = 0.40 + rng() * 0.10;
    if (type === 'wall_relief' || type === 'hieroglyph_panel' || type === 'ossuary_alcove') wallPush = 0.84;
    else if (type === 'wall_torch') wallPush = 0.74;
    else if (type === 'cobweb') wallPush = 0.82;
    else if (type === 'shallow_puddle' || type === 'lava_fissure' || type === 'magma_pool' || type === 'mine_track') wallPush = 0.06 + rng() * 0.16;
    else if (type === 'fallen_obelisk') wallPush = 0.22;
    else if (type === 'sarcophagus') wallPush = 0.30;
    else if (type === 'weapon_rack') wallPush = 0.56;
    else if (type === 'prop_chest_closed' || type === 'prop_chest_open') wallPush = 0.44;
    else if (type === 'ore_vein') wallPush = 0.68;
    else if (type === 'mine_support') wallPush = 0.34;
    else if (isHanging) wallPush = 0.46 + rng() * 0.18;
    else if (isLarge) wallPush = 0.28;

    const px = slot.wx + slot.wallDirX * wallPush;
    const pz = slot.wz + slot.wallDirZ * wallPush;

    let py = slot.wy;
    if (type === 'wall_relief' || type === 'hieroglyph_panel') py = slot.wy + 1.85 + rng() * 0.28;
    else if (type === 'ossuary_alcove') py = slot.wy + 1.35;
    else if (type === 'wall_torch') py = slot.wy + 2.05;
    else if (type === 'ore_vein') py = slot.wy + 1.05 + rng() * 0.65;
    else if (type === 'cobweb') py = slot.wy + 3.25 + rng() * 0.45;
    else if (type === 'stalactite') py = slot.wy + 4.25;
    else if (type === 'hanging_root' || type === 'moss_drape') py = slot.wy + 4.2;
    else if (type === 'hanging_chain') py = slot.wy + 4.22;
    else if (type === 'iron_cage') py = slot.wy + 3.95;
    else if (type === 'hanging_lantern') py = slot.wy + 3.55;
    else if (type === 'shallow_puddle' || type === 'lava_fissure' || type === 'magma_pool' || type === 'mine_track') py = slot.wy + 0.036;

    const tone: CaveAccentTone = weights.tones[Math.floor(rng() * weights.tones.length)];
    const variant = Math.floor(rng() * 4);
    const alignOffset = type === 'sarcophagus' ? Math.PI / 2 : 0;
    const rotJitter =
      isWallMount ||
      type === 'weapon_rack' ||
      type === 'sarcophagus' ||
      type === 'mine_support' ||
      type === 'mine_track' ||
      type === 'ore_vein'
        ? alignOffset + (rng() - 0.5) * 0.08
        : type === 'broken_column' ||
          type === 'cracked_statue' ||
          type === 'prop_chest_closed' ||
          type === 'prop_chest_open' ||
          type === 'demonic_monolith'
        ? (rng() - 0.5) * 0.35
        : rng() * Math.PI * 2;

    let scale = 0.84 + rng() * 0.36;
    if (type === 'shallow_puddle') scale = 0.85 + rng() * 0.65;
    else if (type === 'glow_crystal') scale = 0.78 + rng() * 0.62;
    else if (type === 'stalagmite') scale = 0.75 + rng() * 0.7;
    else if (type === 'broken_column') scale = 0.85 + rng() * 0.42;

    const tiltX =
      type === 'fallen_obelisk'
        ? 0.04
        : type === 'broken_column'
        ? (rng() - 0.5) * 0.11
        : type === 'stalagmite' || type === 'rock_pile'
        ? (rng() - 0.5) * 0.09
        : 0;
    const tiltZ =
      type === 'broken_column'
        ? (rng() - 0.5) * 0.11
        : type === 'cracked_statue'
        ? (rng() - 0.5) * 0.08
        : 0;

    return {
      type,
      category: DECORATION_CATEGORY_BY_TYPE[type],
      x: px,
      y: py,
      z: pz,
      rotY: baseRotY + rotJitter,
      scale,
      variant,
      tone,
      tiltX,
      tiltZ,
      nx,
      nz,
    };
  };

  // Phase 1: Frame stair entrances gently with torches or braziers (high visual landmark value!)
  let entranceCount = 0;
  for (let i = 0; i < slots.length && entranceCount < Math.round(budget * 0.1); i++) {
    const slot = slots[i];
    if (!slot.isNearStair) continue;
    const key = slot.gz * GRID_WIDTH + slot.gx;
    if (usedTileKeys.has(key)) continue;
    const type: CaveDecorationType =
      rng() < 0.55 ? 'wall_torch' : floorId === -3 ? 'rune_stone' : 'standing_brazier';
    pushPlacement(makePlacement(slot, type));
    usedTileKeys.add(key);
    entranceCount++;
  }

  // Phase 2: Main thematic + mixed pass across all shuffled wall/pillar/corner slots
  for (let i = 0; i < slots.length && items.length < budget; i++) {
    const slot = slots[i];
    const key = slot.gz * GRID_WIDTH + slot.gx;
    if (usedTileKeys.has(key)) continue;

    // Slight natural clustering bias so corners feel cozy & chambers feel curated
    if (!slot.isCorner && slot.openNeighbors === 2 && rng() < 0.45) continue;

    let cat = pickWeighted(weights.categoryRoll, rng);
    // Boost biome-authentic props by world region
    const inLavaRegion = slot.wz >= 46 && slot.wx >= -44 && slot.wx <= 136;
    const inCrystalRegion = (slot.wx >= 72 && slot.wx <= 100 && slot.wz <= -155 && slot.wz >= -392) || (slot.wx <= -48 && slot.wz < -32);
    const inMineRegion = !slot.isEgyptArea && !inLavaRegion && slot.wx > -48 && slot.wx < 48 && slot.wz > -44 && slot.wz < 46;
    const inSwampRegion = (slot.wx >= 46 && slot.wz <= -44 && !slot.isEgyptArea) || slot.wx >= 205;

    if (slot.isEgyptArea && rng() < 0.34) {
      cat = 'egypt_ruins';
    }

    let type: CaveDecorationType;
    if (cat === 'egypt_ruins') {
      type = pickWeighted(weights.egypt, rng);
    } else if (cat === 'dungeon_crypt') {
      type = pickWeighted(weights.crypt, rng);
    } else if (cat === 'natural') {
      type = pickWeighted(weights.natural, rng);
    } else {
      type = pickWeighted(weights.lighting, rng);
    }

    // Subtle biome accents so mines, lava lairs, crystal rifts & grottos each feel unmistakable
    if (inLavaRegion && rng() < 0.38) {
      const lavaChoices: CaveDecorationType[] = ['lava_fissure', 'magma_pool', 'demonic_monolith', 'standing_brazier'];
      type = lavaChoices[Math.floor(rng() * lavaChoices.length)];
    } else if (inCrystalRegion && rng() < 0.36) {
      const cryChoices: CaveDecorationType[] = ['crystal_spire', 'glow_crystal', 'glow_mushroom', 'rune_stone'];
      type = cryChoices[Math.floor(rng() * cryChoices.length)];
    } else if (inMineRegion && rng() < 0.38) {
      const mineChoices: CaveDecorationType[] = ['mine_track', 'mine_support', 'ore_vein', 'wooden_crate', 'wooden_barrel'];
      type = mineChoices[Math.floor(rng() * mineChoices.length)];
    } else if (inSwampRegion && rng() < 0.34) {
      const swampChoices: CaveDecorationType[] = ['moss_drape', 'hanging_root', 'glow_mushroom', 'shallow_puddle'];
      type = swampChoices[Math.floor(rng() * swampChoices.length)];
    }

    // Refine placement fit so props always look physically grounded
    if (slot.isCorner && cat === 'dungeon_crypt' && rng() < 0.48) {
      const cornerChoices: CaveDecorationType[] = ['wooden_barrel', 'wooden_crate', 'skull_pile', 'bone_heap'];
      type = cornerChoices[Math.floor(rng() * cornerChoices.length)];
    } else if (slot.isCorner && cat === 'natural' && rng() < 0.45) {
      const cornerNat: CaveDecorationType[] = ['cobweb', 'rock_pile', 'glow_mushroom', 'glow_crystal'];
      type = cornerNat[Math.floor(rng() * cornerNat.length)];
    }

    if (LARGE_PROP_TYPES.has(type)) {
      if (slot.openNeighbors < 3 && type !== 'rune_stone' && type !== 'sarcophagus') {
        type = cat === 'egypt_ruins' ? 'urn_cluster' : 'wooden_crate';
      } else if (!canPlaceLargeAt(slot.wx, slot.wz, 4.2)) {
        type =
          cat === 'egypt_ruins'
            ? 'urn_cluster'
            : cat === 'dungeon_crypt'
            ? 'skull_pile'
            : cat === 'natural'
            ? 'glow_crystal'
            : 'standing_brazier';
      }
    }

    const placement = makePlacement(slot, type);
    pushPlacement(placement);
    usedTileKeys.add(key);
    if (LARGE_PROP_TYPES.has(type)) {
      markLargeAt(slot.wx, slot.wz);
    }
  }

  // Phase 3: Guarantee every floor -1..-3 gets all 28 core types + biome extras;
  // F-4/F-5 get guaranteed catacomb/sanctum essentials without overcrowding small rooms.
  const requiredTypes =
    floorId <= -4
      ? (['sarcophagus', 'ossuary_alcove', 'candle_cluster', 'standing_brazier', 'hanging_chain', 'iron_cage', 'skull_pile', 'rune_stone', 'cobweb'] as CaveDecorationType[])
      : ALL_CAVE_DECORATION_TYPES;
  let fillCursor = 0;
  for (const requiredType of requiredTypes) {
    if (byType[requiredType].length > 0) continue;
    while (fillCursor < slots.length) {
      const slot = slots[fillCursor++];
      const key = slot.gz * GRID_WIDTH + slot.gx;
      if (usedTileKeys.has(key)) continue;
      if (LARGE_PROP_TYPES.has(requiredType) && slot.openNeighbors < 2) continue;
      pushPlacement(makePlacement(slot, requiredType));
      usedTileKeys.add(key);
      break;
    }
  }

  // Phase 4: Select up to 3 well-spaced key PointLights on glowing rune stones / hero braziers
  const maxKeyLights = quality === 'low' ? 0 : quality === 'medium' ? 2 : 3;
  const keyLights: CaveKeyLightPlacement[] = [];
  if (maxKeyLights > 0) {
    const lightCandidates = [
      ...byType.demonic_monolith,
      ...byType.rune_stone,
      ...byType.crystal_spire,
      ...byType.standing_brazier,
    ];
    for (let i = 0; i < lightCandidates.length && keyLights.length < maxKeyLights; i++) {
      const c = lightCandidates[i];
      const tooClose = keyLights.some((kl) => Math.hypot(kl.x - c.x, kl.z - c.z) < 28);
      if (tooClose) continue;
      const defaultCol =
        floorId === -5
          ? 0xf43f5e
          : floorId === -4
          ? 0xc084fc
          : floorId === -3
          ? 0xf97316
          : floorId === -2
          ? 0x38bdf8
          : 0xffa64d;
      keyLights.push({
        x: c.x + c.nx * 0.45,
        y: c.y + 1.65,
        z: c.z + c.nz * 0.45,
        colorHex:
          c.type === 'rune_stone' || c.type === 'crystal_spire'
            ? TONE_HEX[c.tone]
            : c.type === 'demonic_monolith'
            ? 0xf43f5e
            : defaultCol,
        intensity: c.type === 'standing_brazier' ? 3.8 : 4.2,
        distance: 18,
        tone: c.tone,
      });
    }
  }

  return {
    floorId,
    themeName: weights.themeName,
    items,
    byType,
    keyLights,
    categoryCounts,
  };
}

// Re-export tile constants for tests
export { GRID_MIN_TX, GRID_MIN_TZ, TILE_SIZE };
