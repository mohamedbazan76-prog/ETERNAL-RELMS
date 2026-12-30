import type { FloorId, MonsterTemplate } from './gameData.ts';
import { isInSafeZone } from './gameData.ts';
import { TILE_SIZE, getTileAtWorld, isWalkableWorld, normalizeFloor, tileToWorldCenter } from './worldGrid.ts';

export interface BaseSpawnDef {
  templateId: string;
  x: number;
  z: number;
  floor?: FloorId;
  nocturnalOnly?: boolean;
}

const FLOOR_EXTRA_TARGET: Record<FloorId, number> = {
  0: 0,
  [-1]: 1,
  [-2]: 2,
  [-3]: 2,
  [-4]: 0,
  [-5]: 0,
};

// Deterministic tile ring offsets (2m step, ordered ~2.8m to 8.0m) around a spawn anchor
const CANDIDATE_TILE_OFFSETS: readonly [number, number][] = [
  [2, 0],
  [-2, 0],
  [0, 2],
  [0, -2],
  [2, 2],
  [-2, 2],
  [2, -2],
  [-2, -2],
  [4, 0],
  [-4, 0],
  [0, 4],
  [0, -4],
  [3, 2],
  [-3, 2],
  [3, -2],
  [-3, -2],
  [2, 3],
  [-2, 3],
  [2, -3],
  [-2, -3],
  [4, 2],
  [-4, 2],
  [4, -2],
  [-4, -2],
  [5, 0],
  [-5, 0],
  [0, 5],
  [0, -5],
  [6, 0],
  [-6, 0],
  [0, 6],
  [0, -6],
];

function snapWalkableExact(x: number, z: number, floor: FloorId): { x: number; z: number } | null {
  const tx = Math.floor(x / TILE_SIZE);
  const tz = Math.floor(z / TILE_SIZE);
  const wc = tileToWorldCenter(tx, tz);
  if (isWalkableWorld(wc.x, wc.z, floor)) return wc;
  for (let r = 1; r <= 3; r++) {
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        const c = tileToWorldCenter(tx + dx, tz + dz);
        if (isWalkableWorld(c.x, c.z, floor)) return c;
      }
    }
  }
  return null;
}

/**
 * Deterministically generates additive cave/dungeon spawns around existing underground
 * spawn anchors without ever deleting, moving, or duplicating unique bosses (`isBoss`).
 * Density scales gently by cave floor tier (-1 < -2 <= -3).
 */
export function generateAdditionalCaveSpawns(
  baseSpawns: readonly BaseSpawnDef[],
  templates: Record<string, MonsterTemplate>
): BaseSpawnDef[] {
  const extras: BaseSpawnDef[] = [];
  const occupiedByFloor = new Map<FloorId, { x: number; z: number }[]>();

  const registerOccupied = (floor: FloorId, x: number, z: number) => {
    let arr = occupiedByFloor.get(floor);
    if (!arr) {
      arr = [];
      occupiedByFloor.set(floor, arr);
    }
    arr.push({ x, z });
  };

  for (let i = 0; i < baseSpawns.length; i++) {
    const sp = baseSpawns[i];
    const f = normalizeFloor(sp.floor ?? 0);
    registerOccupied(f, sp.x, sp.z);
  }

  const isFreeSpacing = (floor: FloorId, x: number, z: number, minDistSq = 4.84): boolean => {
    const arr = occupiedByFloor.get(floor);
    if (!arr) return true;
    for (let i = 0; i < arr.length; i++) {
      const dx = arr[i].x - x;
      const dz = arr[i].z - z;
      if (dx * dx + dz * dz < minDistSq) return false;
    }
    return true;
  };

  for (let i = 0; i < baseSpawns.length; i++) {
    const sp = baseSpawns[i];
    const floor = normalizeFloor(sp.floor ?? 0);
    if (floor >= 0) continue;

    const tpl = templates[sp.templateId];
    if (!tpl || tpl.isBoss) continue;

    // Floor -1: +1 every spawn; Floor -2: +1/+2 alternating (+1.5 avg); Floor -3: +2 every non-boss spawn
    const targetExtra =
      floor === -2 ? (i % 2 === 0 ? 2 : 1) : FLOOR_EXTRA_TARGET[floor];
    if (targetExtra <= 0) continue;

    const anchorCell = getTileAtWorld(sp.x, sp.z, floor);
    const startIdx = (i * 5) % CANDIDATE_TILE_OFFSETS.length;
    let addedForAnchor = 0;

    for (let step = 0; step < CANDIDATE_TILE_OFFSETS.length && addedForAnchor < targetExtra; step++) {
      const [ox, oz] = CANDIDATE_TILE_OFFSETS[(startIdx + step) % CANDIDATE_TILE_OFFSETS.length];
      const rawX = sp.x + ox;
      const rawZ = sp.z + oz;
      const snapped = tileToWorldCenter(Math.floor(rawX / TILE_SIZE), Math.floor(rawZ / TILE_SIZE));
      if (!isWalkableWorld(snapped.x, snapped.z, floor)) continue;
      const candCell = getTileAtWorld(snapped.x, snapped.z, floor);
      if (!candCell.walkable || candCell.kind === 'stairs') continue;
      if (candCell.level !== anchorCell.level) continue;
      if (isInSafeZone(snapped.x, snapped.z, floor)) continue;
      if (!isFreeSpacing(floor, snapped.x, snapped.z)) continue;

      extras.push({
        templateId: sp.templateId,
        x: snapped.x,
        z: snapped.z,
        floor,
      });
      registerOccupied(floor, snapped.x, snapped.z);
      addedForAnchor++;
    }
  }

  return extras;
}

const RAW_NOCTURNAL_OUTDOOR_SPOTS: readonly BaseSpawnDef[] = [
  // Eldoria dusk/night outskirts (outside safe zone)
  { templateId: 'forest_wolf', x: -18, z: -40, floor: 0, nocturnalOnly: true },
  { templateId: 'forest_wolf', x: 22, z: -40, floor: 0, nocturnalOnly: true },
  { templateId: 'forest_wolf', x: 42, z: -18, floor: 0, nocturnalOnly: true },
  // Ashen Necropolis / Cursed Catacombs night undead surge
  { templateId: 'skeleton_warrior', x: -56, z: -18, floor: 0, nocturnalOnly: true },
  { templateId: 'crypt_ghoul', x: -60, z: 46, floor: 0, nocturnalOnly: true },
  { templateId: 'crypt_ghoul', x: -70, z: 50, floor: 0, nocturnalOnly: true },
  // Venomfang Marsh & Frostpeak night stalkers
  { templateId: 'marsh_stalker', x: 60, z: -48, floor: 0, nocturnalOnly: true },
  { templateId: 'frost_wolf', x: -58, z: -48, floor: 0, nocturnalOnly: true },
  // Darkwood nocturnal wolves
  { templateId: 'shadow_wolf', x: 470, z: -60, floor: 0, nocturnalOnly: true },
  { templateId: 'shadow_wolf', x: 502, z: -56, floor: 0, nocturnalOnly: true },
  // North Desert & Egypt night wraiths & jackals (far outside safe oasis)
  { templateId: 'desert_jackal', x: 158, z: -178, floor: 0, nocturnalOnly: true },
  { templateId: 'sand_wraith', x: 138, z: -360, floor: 0, nocturnalOnly: true },
  { templateId: 'sand_wraith', x: 298, z: -440, floor: 0, nocturnalOnly: true },
];

/**
 * Generates validated additive nocturnal-only surface spawns that emerge during nightfall
 * without modifying or deleting any existing daytime spawns.
 */
export function buildNocturnalOutdoorSpawns(
  templates: Record<string, MonsterTemplate>
): BaseSpawnDef[] {
  const out: BaseSpawnDef[] = [];
  for (let i = 0; i < RAW_NOCTURNAL_OUTDOOR_SPOTS.length; i++) {
    const raw = RAW_NOCTURNAL_OUTDOOR_SPOTS[i];
    const tpl = templates[raw.templateId];
    if (!tpl || tpl.isBoss) continue;
    const pos = snapWalkableExact(raw.x, raw.z, 0);
    if (!pos) continue;
    if (isInSafeZone(pos.x, pos.z, 0)) continue;
    out.push({
      templateId: raw.templateId,
      x: pos.x,
      z: pos.z,
      floor: 0,
      nocturnalOnly: true,
    });
  }
  return out;
}
