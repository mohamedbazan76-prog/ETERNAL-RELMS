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
  | 'rune_stone';

export type CaveAccentTone = 'teal' | 'amber' | 'blue';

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
};

const TONE_HEX: Record<CaveAccentTone, number> = {
  teal: 0x2dd4bf,
  amber: 0xf59e0b,
  blue: 0x38bdf8,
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
        ['stalactite', 18],
        ['glow_crystal', 14],
        ['glow_mushroom', 16],
        ['rock_pile', 18],
        ['shallow_puddle', 16],
        ['hanging_root', 14],
        ['cobweb', 16],
      ],
      lighting: [
        ['wall_torch', 32],
        ['standing_brazier', 24],
        ['hanging_lantern', 18],
        ['rune_stone', 14],
      ],
      categoryRoll: [
        ['egypt_ruins', 34],
        ['natural', 28],
        ['dungeon_crypt', 20],
        ['lighting', 18],
      ],
      budgetHigh: 980,
    };
  }
  if (floorId === -2) {
    // Crypt & Tomb theme with strong dungeon/sarcophagi/chains/skulls + rich mix
    return {
      themeName: 'Crypt & Tomb',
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
        ['iron_cage', 18],
        ['hanging_chain', 20],
        ['skull_pile', 22],
        ['bone_heap', 22],
        ['weapon_rack', 15],
        ['wooden_crate', 14],
        ['wooden_barrel', 14],
        ['prop_chest_closed', 10],
        ['prop_chest_open', 7],
      ],
      natural: [
        ['cobweb', 24],
        ['shallow_puddle', 16],
        ['stalagmite', 16],
        ['stalactite', 16],
        ['glow_crystal', 16],
        ['glow_mushroom', 15],
        ['rock_pile', 16],
        ['hanging_root', 12],
      ],
      lighting: [
        ['hanging_lantern', 28],
        ['wall_torch', 26],
        ['standing_brazier', 20],
        ['rune_stone', 18],
      ],
      categoryRoll: [
        ['dungeon_crypt', 34],
        ['egypt_ruins', 25],
        ['natural', 23],
        ['lighting', 18],
      ],
      budgetHigh: 1080,
    };
  }
  // Floor -3 (and deeper): Deep Crystal / Magma Cavern theme + rich ruins & crypt mix
  return {
    themeName: 'Deep Crystal & Magma Cavern',
    tones: ['teal', 'amber', 'blue', 'teal'],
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
      ['prop_chest_open', 10],
      ['prop_chest_closed', 11],
      ['skull_pile', 16],
      ['bone_heap', 15],
      ['iron_cage', 13],
      ['hanging_chain', 16],
      ['weapon_rack', 10],
      ['wooden_crate', 9],
      ['wooden_barrel', 9],
    ],
    natural: [
      ['glow_crystal', 30],
      ['glow_mushroom', 24],
      ['stalagmite', 24],
      ['stalactite', 22],
      ['rock_pile', 20],
      ['hanging_root', 14],
      ['shallow_puddle', 12],
      ['cobweb', 12],
    ],
    lighting: [
      ['rune_stone', 32],
      ['standing_brazier', 28],
      ['wall_torch', 18],
      ['hanging_lantern', 14],
    ],
    categoryRoll: [
      ['natural', 38],
      ['lighting', 22],
      ['egypt_ruins', 20],
      ['dungeon_crypt', 20],
    ],
    budgetHigh: 1120,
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
  'cobweb',
  'hanging_lantern',
]);

const WALL_MOUNT_TYPES = new Set<CaveDecorationType>([
  'wall_relief',
  'hieroglyph_panel',
  'wall_torch',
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
      if (isInsideForgottenCathedral(wx, wz, floorId)) continue;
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
    if (type === 'wall_relief' || type === 'hieroglyph_panel') wallPush = 0.84;
    else if (type === 'wall_torch') wallPush = 0.74;
    else if (type === 'cobweb') wallPush = 0.82;
    else if (type === 'shallow_puddle') wallPush = 0.08 + rng() * 0.20;
    else if (type === 'fallen_obelisk') wallPush = 0.22;
    else if (type === 'sarcophagus') wallPush = 0.30;
    else if (type === 'weapon_rack') wallPush = 0.56;
    else if (type === 'prop_chest_closed' || type === 'prop_chest_open') wallPush = 0.44;
    else if (isHanging) wallPush = 0.46 + rng() * 0.18;
    else if (isLarge) wallPush = 0.28;

    const px = slot.wx + slot.wallDirX * wallPush;
    const pz = slot.wz + slot.wallDirZ * wallPush;

    let py = slot.wy;
    if (type === 'wall_relief' || type === 'hieroglyph_panel') py = slot.wy + 1.85 + rng() * 0.28;
    else if (type === 'wall_torch') py = slot.wy + 2.05;
    else if (type === 'cobweb') py = slot.wy + 3.25 + rng() * 0.45;
    else if (type === 'stalactite') py = slot.wy + 4.25;
    else if (type === 'hanging_root') py = slot.wy + 4.2;
    else if (type === 'hanging_chain') py = slot.wy + 4.22;
    else if (type === 'iron_cage') py = slot.wy + 3.95;
    else if (type === 'hanging_lantern') py = slot.wy + 3.55;
    else if (type === 'shallow_puddle') py = slot.wy + 0.032;

    const tone: CaveAccentTone = weights.tones[Math.floor(rng() * weights.tones.length)];
    const variant = Math.floor(rng() * 4);
    const alignOffset = type === 'sarcophagus' ? Math.PI / 2 : 0;
    const rotJitter =
      isWallMount || type === 'weapon_rack' || type === 'sarcophagus'
        ? alignOffset + (rng() - 0.5) * 0.08
        : type === 'broken_column' || type === 'cracked_statue' || type === 'prop_chest_closed' || type === 'prop_chest_open'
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
    // Boost Egyptian ruins inside northern Egypt tomb chambers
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

  // Phase 3: Guarantee every single decoration type appears at least once on every floor (-1, -2, -3)
  // so every cave offers a memorable mix of ruins, crypt props, natural wonders, and lighting props.
  let fillCursor = 0;
  for (const requiredType of ALL_CAVE_DECORATION_TYPES) {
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
    const lightCandidates = [...byType.rune_stone, ...byType.standing_brazier];
    for (let i = 0; i < lightCandidates.length && keyLights.length < maxKeyLights; i++) {
      const c = lightCandidates[i];
      const tooClose = keyLights.some((kl) => Math.hypot(kl.x - c.x, kl.z - c.z) < 28);
      if (tooClose) continue;
      keyLights.push({
        x: c.x + c.nx * 0.4,
        y: c.y + 1.55,
        z: c.z + c.nz * 0.4,
        colorHex: c.type === 'rune_stone' ? TONE_HEX[c.tone] : 0xff9b3d,
        intensity: c.type === 'rune_stone' ? 3.4 : 3.2,
        distance: 15,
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
