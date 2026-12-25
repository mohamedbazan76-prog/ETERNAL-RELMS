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
 * Smooth player-vs-player / player-vs-entity movement step with circular tangent sliding.
 * Prevents hard snagging/rubber-banding when players brush past each other diagonally,
 * while strictly keeping narrow corridors single-file and blocking walk-through overlap.
 */
export function resolveSmoothPlayerStep(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  actorRadius: number,
  floor: FloorId,
  canTerrainStep: (fx: number, fz: number, tx: number, tz: number) => boolean,
  blockers: readonly BlockingEntity[],
  ignoreId?: string
): { x: number; z: number; blocked: boolean; blockedByEntity: boolean; slid: boolean } {
  const base = resolveEntityStep(
    fromX,
    fromZ,
    toX,
    toZ,
    actorRadius,
    floor,
    canTerrainStep,
    blockers,
    ignoreId
  );
  if (!base.blocked) {
    return { ...base, slid: base.blockedByEntity };
  }
  if (!base.blockedByEntity) {
    return { ...base, slid: false };
  }

  // Compute movement vector and find the closest blocking entity causing the collision
  const mvX = toX - fromX;
  const mvZ = toZ - fromZ;
  const mvLen = Math.hypot(mvX, mvZ);
  if (mvLen < 1e-5) {
    return { ...base, slid: false };
  }

  const blocker = findBlockingEntityAt(toX, toZ, actorRadius, floor, blockers, ignoreId);
  if (!blocker) {
    return { ...base, slid: false };
  }

  // Unit normal pointing from blocker center toward actor
  let nx = fromX - blocker.x;
  let nz = fromZ - blocker.z;
  const nLen = Math.hypot(nx, nz);
  if (nLen < 1e-5) {
    nx = 1;
    nz = 0;
  } else {
    nx /= nLen;
    nz /= nLen;
  }

  // Project intended movement onto the tangent perpendicular to normal
  const dot = mvX * nx + mvZ * nz;
  const tx = mvX - nx * dot;
  const tz = mvZ - nz * dot;
  const tLen = Math.hypot(tx, tz);
  if (tLen < mvLen * 0.08) {
    return { ...base, slid: false };
  }

  // Slide smoothly at up to 85% of intended step length along the tangent
  const slideLen = Math.min(mvLen * 0.85, tLen);
  const slideX = fromX + (tx / tLen) * slideLen;
  const slideZ = fromZ + (tz / tLen) * slideLen;
  if (
    canTerrainStep(fromX, fromZ, slideX, slideZ) &&
    canStepPastEntities(fromX, fromZ, slideX, slideZ, actorRadius, floor, blockers, ignoreId)
  ) {
    return { x: slideX, z: slideZ, blocked: false, blockedByEntity: true, slid: true };
  }

  // Try half-slide for tight angled brushes near corners
  const halfX = fromX + (tx / tLen) * (slideLen * 0.5);
  const halfZ = fromZ + (tz / tLen) * (slideLen * 0.5);
  if (
    canTerrainStep(fromX, fromZ, halfX, halfZ) &&
    canStepPastEntities(fromX, fromZ, halfX, halfZ, actorRadius, floor, blockers, ignoreId)
  ) {
    return { x: halfX, z: halfZ, blocked: false, blockedByEntity: true, slid: true };
  }

  return { ...base, slid: false };
}

/**
 * Computes a gentle, capped push-apart separation delta when an actor slightly overlaps
 * another living player (e.g., after a reconnect, respawn, or latency spike).
 * Keeps movement smooth (no hard teleport snaps) and strictly respects walkability.
 */
export function computeGentleSeparation(
  actorId: string,
  x: number,
  z: number,
  actorRadius: number,
  floor: FloorId,
  blockers: readonly BlockingEntity[],
  canTerrainStep: (fx: number, fz: number, tx: number, tz: number) => boolean,
  maxPushPerTick = 0.14
): { x: number; z: number; separated: boolean } {
  let pushX = 0;
  let pushZ = 0;
  let overlapCount = 0;

  for (let i = 0; i < blockers.length; i++) {
    const b = blockers[i];
    if (!b.alive || b.floor !== floor || b.id === actorId || b.kind !== 'player') continue;
    const minDist = actorRadius + b.radius;
    const dx = x - b.x;
    const dz = z - b.z;
    const dist = Math.hypot(dx, dz);
    if (dist < minDist - 0.005) {
      overlapCount++;
      const depth = minDist - dist;
      if (dist < 1e-4) {
        // Deterministic opposite sign derived from ID comparison so both players split apart cleanly
        const sign = actorId < b.id ? -1 : 1;
        pushX += sign * depth * 0.55;
      } else {
        pushX += (dx / dist) * depth * 0.55;
        pushZ += (dz / dist) * depth * 0.55;
      }
    }
  }

  if (overlapCount === 0) {
    return { x, z, separated: false };
  }

  const pLen = Math.hypot(pushX, pushZ);
  if (pLen < 1e-4) {
    return { x, z, separated: false };
  }

  const clampedLen = Math.min(maxPushPerTick, pLen);
  const nx = x + (pushX / pLen) * clampedLen;
  const nz = z + (pushZ / pLen) * clampedLen;
  if (canTerrainStep(x, z, nx, nz)) {
    return { x: nx, z: nz, separated: true };
  }
  if (canTerrainStep(x, z, nx, z)) {
    return { x: nx, z, separated: true };
  }
  if (canTerrainStep(x, z, x, nz)) {
    return { x, z: nz, separated: true };
  }
  return { x, z, separated: false };
}

/**
 * Sanity check for server-authoritative combat & movement bounds to block speed/teleport/range/damage exploits.
 */
export function isReasonablePvpDamage(
  rawDamage: number,
  attackerLevel: number,
  maxPossibleMultiplier = 12
): boolean {
  if (!Number.isFinite(rawDamage) || rawDamage < 0) return false;
  const safeLv = Math.max(1, Math.min(500, attackerLevel));
  const maxAllowed = 260 + safeLv * maxPossibleMultiplier;
  return rawDamage <= maxAllowed;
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
