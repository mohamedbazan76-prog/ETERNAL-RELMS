import type { FloorId, MonsterTemplate } from './gameData.ts';

/** Physical body collision radius for players (world units). */
export const PLAYER_COLLISION_RADIUS = 0.56;

/** Default physical collision radius for standard monsters when no template info is present. */
export const DEFAULT_MONSTER_COLLISION_RADIUS = 0.56;

/** Minimum separation buffer added when checking free spawn/separation spots. */
export const SPAWN_SEPARATION_BUFFER = 0.08;

/** Narrow corridor clearance threshold (two players side-by-side cannot pass inside <= 2.2 units). */
export const PLAYER_PAIR_DIAMETER = PLAYER_COLLISION_RADIUS * 2;

export interface BlockingEntity {
  id: string;
  kind: 'player' | 'monster';
  x: number;
  z: number;
  floor: FloorId;
  radius: number;
  alive: boolean;
}

const SMALL_CREATURE_TOKENS = [
  'rat',
  'cave_rat',
  'spider',
  'bat',
  'beetle',
  'scarab',
  'bug',
  'wasp',
  'snake',
  'crab',
  'frog',
  'slime',
  'imp',
  'wisp',
];

const LARGE_CREATURE_TOKENS = [
  'dragon',
  'wyrm',
  'hydra',
  'golem',
  'cyclops',
  'giant',
  'titan',
  'behemoth',
  'demon',
  'minotaur',
  'executioner',
  'colossus',
  'kraken',
  'pharaoh',
  'mammoth',
  'drake',
  'fiend',
  'broodmother',
  'warden',
  'lord',
  'king',
  'emperor',
  'sobek',
];

/**
 * Computes a fair physical collision radius for a monster template based on
 * boss status, model scale (if provided), and creature archetype.
 */
export function getMonsterCollisionRadius(
  tpl?: Pick<MonsterTemplate, 'id' | 'isBoss'> & { scale?: number }
): number {
  if (!tpl) return DEFAULT_MONSTER_COLLISION_RADIUS;
  const id = (tpl.id || '').toLowerCase();
  const scaleMult =
    typeof tpl.scale === 'number' && Number.isFinite(tpl.scale) && tpl.scale > 0
      ? Math.max(0.75, Math.min(1.6, tpl.scale))
      : 1;

  if (tpl.isBoss) {
    return Math.min(1.18, Number((0.92 * scaleMult).toFixed(2)));
  }

  for (let i = 0; i < LARGE_CREATURE_TOKENS.length; i++) {
    if (id.includes(LARGE_CREATURE_TOKENS[i])) {
      return Math.min(0.96, Number((0.76 * scaleMult).toFixed(2)));
    }
  }

  for (let i = 0; i < SMALL_CREATURE_TOKENS.length; i++) {
    if (id.includes(SMALL_CREATURE_TOKENS[i]) && !id.includes('giant_spider')) {
      return Math.max(0.38, Number((0.44 * scaleMult).toFixed(2)));
    }
  }

  if (id.includes('giant_spider')) {
    return 0.68;
  }

  return Math.max(0.42, Math.min(0.85, Number((DEFAULT_MONSTER_COLLISION_RADIUS * scaleMult).toFixed(2))));
}

/**
 * Checks whether moving an actor from (fromX, fromZ) to (toX, toZ) with radius `actorRadius`
 * collides with any living blocking entity on the same floor.
 *
 * Anti-stuck guarantee:
 * If the actor is ALREADY overlapping a blocker at (fromX, fromZ), movement that strictly
 * increases distance away from that blocker is permitted so entities can never permanently
 * trap each other after a login/respawn edge case.
 */
export function canStepPastEntities(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  actorRadius: number,
  floor: FloorId,
  blockers: readonly BlockingEntity[],
  ignoreId?: string
): boolean {
  for (let i = 0; i < blockers.length; i++) {
    const b = blockers[i];
    if (!b.alive) continue;
    if (b.floor !== floor) continue;
    if (ignoreId && b.id === ignoreId) continue;

    const minDist = actorRadius + b.radius;
    const minDistSq = minDist * minDist;
    const ndx = toX - b.x;
    const ndz = toZ - b.z;
    const newDistSq = ndx * ndx + ndz * ndz;

    if (newDistSq < minDistSq) {
      const cdx = fromX - b.x;
      const cdz = fromZ - b.z;
      const curDistSq = cdx * cdx + cdz * cdz;
      // Allow moving strictly away if already overlapping
      if (curDistSq < minDistSq && newDistSq > curDistSq + 1e-4) {
        continue;
      }
      return false;
    }
  }
  return true;
}

/**
 * Checks whether a single point (x, z) is physically unoccupied by any living blocker on `floor`.
 */
export function isSpotFreeOfEntities(
  x: number,
  z: number,
  actorRadius: number,
  floor: FloorId,
  blockers: readonly BlockingEntity[],
  ignoreId?: string,
  extraPadding = 0
): boolean {
  for (let i = 0; i < blockers.length; i++) {
    const b = blockers[i];
    if (!b.alive) continue;
    if (b.floor !== floor) continue;
    if (ignoreId && b.id === ignoreId) continue;

    const minDist = actorRadius + b.radius + extraPadding;
    const dx = x - b.x;
    const dz = z - b.z;
    if (dx * dx + dz * dz < minDist * minDist) {
      return false;
    }
  }
  return true;
}

/**
 * Resolves a movement step against both terrain walkability and living entity collision,
 * providing smooth axis-sliding around corners and entities without clipping through bodies.
 */
export function resolveEntityStep(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  actorRadius: number,
  floor: FloorId,
  canTerrainStep: (fx: number, fz: number, tx: number, tz: number) => boolean,
  blockers: readonly BlockingEntity[],
  ignoreId?: string
): { x: number; z: number; blocked: boolean; blockedByEntity: boolean } {
  const terrainFull = canTerrainStep(fromX, fromZ, toX, toZ);
  const entityFull = canStepPastEntities(fromX, fromZ, toX, toZ, actorRadius, floor, blockers, ignoreId);
  if (terrainFull && entityFull) {
    return { x: toX, z: toZ, blocked: false, blockedByEntity: false };
  }

  const terrainX = canTerrainStep(fromX, fromZ, toX, fromZ);
  const entityX = canStepPastEntities(fromX, fromZ, toX, fromZ, actorRadius, floor, blockers, ignoreId);
  if (terrainX && entityX && Math.abs(toX - fromX) > 1e-4) {
    return { x: toX, z: fromZ, blocked: false, blockedByEntity: !entityFull };
  }

  const terrainZ = canTerrainStep(fromX, fromZ, fromX, toZ);
  const entityZ = canStepPastEntities(fromX, fromZ, fromX, toZ, actorRadius, floor, blockers, ignoreId);
  if (terrainZ && entityZ && Math.abs(toZ - fromZ) > 1e-4) {
    return { x: fromX, z: toZ, blocked: false, blockedByEntity: !entityFull };
  }

  return {
    x: fromX,
    z: fromZ,
    blocked: true,
    blockedByEntity: terrainFull && !entityFull,
  };
}

/**
 * Builds a fast dynamic obstacle predicate for A* pathfinding (`findPathWorld`)
 * so click-to-move and chase paths actively route around living players and monsters.
 *
 * The actor's own starting coordinates and optional `ignoreId` are always exempt so
 * the search can begin cleanly.
 */
export function createEntityObstaclePredicate(
  blockers: readonly BlockingEntity[],
  actorRadius: number,
  floor: FloorId,
  options?: {
    ignoreId?: string;
    ignoreIds?: ReadonlySet<string>;
    allowStartX?: number;
    allowStartZ?: number;
  }
): (worldX: number, worldZ: number) => boolean {
  const active: BlockingEntity[] = [];
  for (let i = 0; i < blockers.length; i++) {
    const b = blockers[i];
    if (!b.alive || b.floor !== floor) continue;
    if (options?.ignoreId && b.id === options.ignoreId) continue;
    if (options?.ignoreIds && options.ignoreIds.has(b.id)) continue;
    active.push(b);
  }
  if (active.length === 0) {
    return () => false;
  }
  const startX = options?.allowStartX;
  const startZ = options?.allowStartZ;
  const hasStart = typeof startX === 'number' && typeof startZ === 'number';

  return (wx: number, wz: number): boolean => {
    if (hasStart) {
      const sdx = wx - startX;
      const sdz = wz - startZ;
      if (sdx * sdx + sdz * sdz < 0.04) return false;
    }
    for (let i = 0; i < active.length; i++) {
      const b = active[i];
      const minDist = actorRadius + b.radius * 0.92;
      const dx = wx - b.x;
      const dz = wz - b.z;
      if (dx * dx + dz * dz < minDist * minDist) {
        return true;
      }
    }
    return false;
  };
}

/**
 * Finds the nearest walkable and entity-free position near (targetX, targetZ),
 * used to prevent players or respawning monsters from stacking directly on top of
 * an already occupied position.
 */
export function findNearestFreeEntitySpot(
  targetX: number,
  targetZ: number,
  actorRadius: number,
  floor: FloorId,
  isWalkable: (x: number, z: number) => boolean,
  blockers: readonly BlockingEntity[],
  ignoreId?: string,
  maxRadius = 6,
  step = 0.75
): { x: number; z: number } | null {
  if (
    isWalkable(targetX, targetZ) &&
    isSpotFreeOfEntities(targetX, targetZ, actorRadius, floor, blockers, ignoreId, SPAWN_SEPARATION_BUFFER)
  ) {
    return { x: targetX, z: targetZ };
  }

  for (let r = step; r <= maxRadius; r += step) {
    const samples = Math.max(8, Math.round((Math.PI * 2 * r) / step));
    for (let i = 0; i < samples; i++) {
      const a = (i / samples) * Math.PI * 2;
      const cx = targetX + Math.cos(a) * r;
      const cz = targetZ + Math.sin(a) * r;
      if (
        isWalkable(cx, cz) &&
        isSpotFreeOfEntities(cx, cz, actorRadius, floor, blockers, ignoreId, SPAWN_SEPARATION_BUFFER)
      ) {
        return { x: cx, z: cz };
      }
    }
  }

  return null;
}

/**
 * Helper to check if a destination tile is occupied by a blocker near (toX, toZ).
 */
export function findBlockingEntityAt(
  x: number,
  z: number,
  actorRadius: number,
  floor: FloorId,
  blockers: readonly BlockingEntity[],
  ignoreId?: string
): BlockingEntity | null {
  for (let i = 0; i < blockers.length; i++) {
    const b = blockers[i];
    if (!b.alive || b.floor !== floor) continue;
    if (ignoreId && b.id === ignoreId) continue;
    const minDist = actorRadius + b.radius;
    const dx = x - b.x;
    const dz = z - b.z;
    if (dx * dx + dz * dz < minDist * minDist) {
      return b;
    }
  }
  return null;
}
