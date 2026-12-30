import {
  TILE_SIZE,
  WORLD_MAX_X,
  WORLD_MAX_Z,
  WORLD_MIN_X,
  WORLD_MIN_Z,
  getTileAtWorld,
  type FloorId,
} from './worldGrid.ts';

export const GROUND_ITEM_INTERACT_RANGE = 6.8;
export const GROUND_ITEM_DECORATED_TTL_MS = 365 * 24 * 60 * 60 * 1000;

export interface GroundTilePlacementResult {
  x: number;
  z: number;
  valid: boolean;
  reason?: string;
}

/**
 * Snaps an arbitrary world coordinate to the center of its TILE_SIZE×TILE_SIZE tile,
 * clamped safely inside playable world bounds.
 */
export function snapWorldToTileCenter(x: number, z: number): { x: number; z: number } {
  const clampedX = Math.max(WORLD_MIN_X + 6, Math.min(WORLD_MAX_X - 6, x));
  const clampedZ = Math.max(WORLD_MIN_Z + 6, Math.min(WORLD_MAX_Z - 6, z));
  const tx = Math.floor(clampedX / TILE_SIZE);
  const tz = Math.floor(clampedZ / TILE_SIZE);
  return {
    x: Number((tx * TILE_SIZE + TILE_SIZE * 0.5).toFixed(2)),
    z: Number((tz * TILE_SIZE + TILE_SIZE * 0.5).toFixed(2)),
  };
}

/**
 * Validates whether a ground item can be dropped or repositioned onto a world tile.
 * Used identically by both the 3D client highlight preview and the authoritative server.
 */
export function validateGroundTilePlacement(params: {
  playerX: number;
  playerZ: number;
  floor: FloorId;
  targetX: number;
  targetZ: number;
  sourceX?: number;
  sourceZ?: number;
  isPlayerCorpse?: boolean;
  range?: number;
}): GroundTilePlacementResult {
  const {
    playerX,
    playerZ,
    floor,
    targetX,
    targetZ,
    sourceX,
    sourceZ,
    isPlayerCorpse = false,
    range = GROUND_ITEM_INTERACT_RANGE,
  } = params;

  if (!Number.isFinite(targetX) || !Number.isFinite(targetZ)) {
    return { x: playerX, z: playerZ, valid: false, reason: 'Invalid target tile.' };
  }

  const snapped = snapWorldToTileCenter(targetX, targetZ);

  if (isPlayerCorpse) {
    return { ...snapped, valid: false, reason: 'Player corpses cannot be moved.' };
  }

  if (sourceX !== undefined && sourceZ !== undefined) {
    if (Math.hypot(sourceX - playerX, sourceZ - playerZ) > range) {
      return { ...snapped, valid: false, reason: 'Move closer to move that item.' };
    }
  }

  if (Math.hypot(snapped.x - playerX, snapped.z - playerZ) > range) {
    return { ...snapped, valid: false, reason: 'Too far to place there.' };
  }

  const tile = getTileAtWorld(snapped.x, snapped.z, floor);
  if (!tile.walkable || tile.kind === 'water') {
    return { ...snapped, valid: false, reason: 'Cannot place items on blocked tiles.' };
  }

  return { ...snapped, valid: true };
}
