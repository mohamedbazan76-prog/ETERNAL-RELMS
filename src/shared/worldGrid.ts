/**
 * Deterministic Eternal Realms Multi-Floor 2D Tile Grid (-3..0),
 * Elevation Map, A* Pathfinder, Stair Portals, and Bresenham Line-of-Sight
 * shared by Server & Three.js Client.
 */

export const TILE_SIZE = 2; // 2 meters per world tile
import { applyUndergroundOverhaul, UNDERGROUND_OVERHAUL_CHESTS } from './undergroundOverhaul.ts';
import {
  applyForgottenCathedral,
  CATHEDRAL_LANDMARKS,
  CATHEDRAL_NPCS,
  CATHEDRAL_SECRET_PASSAGES,
  CATHEDRAL_TREASURE_CHESTS,
} from './forgottenCathedral.ts';
import {
  applyIronfistCamp,
  IRONFIST_LANDMARKS,
  IRONFIST_NPCS,
  IRONFIST_SECRET_PASSAGES,
  IRONFIST_TREASURE_CHESTS,
} from './ironfistCamp.ts';
import {
  applyIceContinentSurface,
  applyIceContinentUnderground,
  ICE_LANDMARKS,
  ICE_NPCS,
  ICE_SECRET_PASSAGES,
  ICE_SIGNPOSTS,
  ICE_TREASURE_CHESTS,
  isFrozenHarborSafeZone,
} from './iceContinent.ts';
import {
  applyFiveCitiesSurface,
  applyFiveCitiesUnderground,
  FIVE_CITIES_LANDMARKS,
  FIVE_CITIES_NPCS,
  FIVE_CITIES_SECRET_PASSAGES,
  FIVE_CITIES_SIGNPOSTS,
  FIVE_CITIES_TREASURE_CHESTS,
  getFiveCityAtWorld,
  isFiveCitiesSafeZone,
} from './premiumWorldExpansion.ts';

// Legacy square reference kept for backwards compatibility with older callers
export const GRID_HALF = 52;
export const GRID_SIZE = GRID_HALF * 2;

// Expanded rectangular world grid covering Eldoria + West Harbor + Azure Sea + Port Solis + Aetherport + Darkwood Forest + North Desert & Egypt + Ironfist Giant Camp + Premium Ice Continent + Five Premium Cities (Aurelion, Sylvaris, Azrakar, Frosthaven, Dreadmoor)
export const GRID_MIN_TX = -68; // -136m
export const GRID_MAX_TX = 755; // +1512m (expanded east for Five Premium Cities — zero shift to existing coordinates)
export const GRID_MIN_TZ = -280; // -560m (expands NORTH for North Desert & Egypt)
export const GRID_MAX_TZ = 55;  // +112m
export const LEGACY_MIN_TZ = -56; // Original northern boundary preserved for existing zones & PRNG trees
export const LEGACY_GRID_HEIGHT = GRID_MAX_TZ - LEGACY_MIN_TZ + 1; // 112 tiles (224m)
export const GRID_WIDTH = GRID_MAX_TX - GRID_MIN_TX + 1;  // 824 tiles (1648m)
export const GRID_HEIGHT = GRID_MAX_TZ - GRID_MIN_TZ + 1; // 336 tiles (672m)

export const WORLD_MIN_X = GRID_MIN_TX * TILE_SIZE;
export const WORLD_MAX_X = (GRID_MAX_TX + 1) * TILE_SIZE;
export const WORLD_MIN_Z = GRID_MIN_TZ * TILE_SIZE;
export const WORLD_MAX_Z = (GRID_MAX_TZ + 1) * TILE_SIZE;

export type FloorId = 0 | -1 | -2 | -3 | -4 | -5;
export const FLOOR_IDS: FloorId[] = [0, -1, -2, -3, -4, -5];

export function normalizeFloor(raw: unknown): FloorId {
  const n = Math.round(Number(raw) || 0);
  if (n <= -5) return -5;
  if (n === -4) return -4;
  if (n === -3) return -3;
  if (n === -2) return -2;
  if (n === -1) return -1;
  return 0;
}

export type TileKind =
  | 'cobble'
  | 'floor_wood'
  | 'grass'
  | 'dirt'
  | 'sandstone'
  | 'basalt'
  | 'stairs'
  | 'wall'
  | 'water'
  | 'tree';

export interface TileCell {
  kind: TileKind;
  level: -1 | 0 | 1; // local vertical relief on the active floor
  walkable: boolean;
  blocksSight: boolean;
  landmark?: string;
}

export interface GridPoint {
  gx: number;
  gz: number;
}

export interface StairPortal {
  id: string;
  fromX: number;
  fromZ: number;
  fromFloor: FloorId;
  toX: number;
  toZ: number;
  toFloor: FloorId;
  /** Walkable tile slightly away from return stair so stepping out never ping-pongs */
  exitX: number;
  exitZ: number;
  direction: 'down' | 'up';
  label: string;
  caveNetwork: string;
}

const floorGrids = new Map<FloorId, TileCell[]>();
const WORLD_STAIRS_INTERNAL: StairPortal[] = [];
const OPEN_SECRET_PASSAGES = new Set<string>();
let initialized = false;

export function worldToGrid(x: number, z: number): GridPoint {
  const gx = Math.max(0, Math.min(GRID_WIDTH - 1, Math.floor(x / TILE_SIZE) - GRID_MIN_TX));
  const gz = Math.max(0, Math.min(GRID_HEIGHT - 1, Math.floor(z / TILE_SIZE) - GRID_MIN_TZ));
  return { gx, gz };
}

export function gridToWorld(gx: number, gz: number): { x: number; z: number } {
  return {
    x: (gx + GRID_MIN_TX + 0.5) * TILE_SIZE,
    z: (gz + GRID_MIN_TZ + 0.5) * TILE_SIZE,
  };
}

export function tileToWorldCenter(tx: number, tz: number): { x: number; z: number } {
  return {
    x: (tx + 0.5) * TILE_SIZE,
    z: (tz + 0.5) * TILE_SIZE,
  };
}

function idxOf(gx: number, gz: number): number {
  return gz * GRID_WIDTH + gx;
}

function getFloorArray(floor: FloorId): TileCell[] {
  let arr = floorGrids.get(floor);
  if (!arr) {
    arr = new Array(GRID_WIDTH * GRID_HEIGHT);
    floorGrids.set(floor, arr);
  }
  return arr;
}

function setTileOn(
  floor: FloorId,
  tx: number,
  tz: number,
  kind: TileKind,
  level: -1 | 0 | 1 = 0,
  landmark?: string
) {
  const gx = tx - GRID_MIN_TX;
  const gz = tz - GRID_MIN_TZ;
  if (gx < 0 || gx >= GRID_WIDTH || gz < 0 || gz >= GRID_HEIGHT) return;
  const walkable = kind !== 'wall' && kind !== 'water' && kind !== 'tree';
  const blocksSight = kind === 'wall';
  getFloorArray(floor)[idxOf(gx, gz)] = { kind, level, walkable, blocksSight, landmark };
}

function setTile(
  tx: number,
  tz: number,
  kind: TileKind,
  level: -1 | 0 | 1 = 0,
  landmark?: string
) {
  setTileOn(0, tx, tz, kind, level, landmark);
}

function fillRectOn(
  floor: FloorId,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  kind: TileKind,
  level: -1 | 0 | 1 = 0,
  landmark?: string
) {
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minZ = Math.min(z1, z2);
  const maxZ = Math.max(z1, z2);
  for (let x = minX; x <= maxX; x++) {
    for (let z = minZ; z <= maxZ; z++) {
      setTileOn(floor, x, z, kind, level, landmark);
    }
  }
}

function fillRect(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  kind: TileKind,
  level: -1 | 0 | 1 = 0,
  landmark?: string
) {
  fillRectOn(0, x1, z1, x2, z2, kind, level, landmark);
}

function buildWalledRoom(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  doorSide: 'north' | 'south' | 'east' | 'west',
  level: -1 | 0 | 1,
  landmark: string,
  floor: FloorId = 0,
  floorKind: TileKind = 'floor_wood'
) {
  fillRectOn(floor, x1, z1, x2, z2, floorKind, level, landmark);
  for (let x = x1; x <= x2; x++) {
    setTileOn(floor, x, z1, 'wall', level, landmark);
    setTileOn(floor, x, z2, 'wall', level, landmark);
  }
  for (let z = z1; z <= z2; z++) {
    setTileOn(floor, x1, z, 'wall', level, landmark);
    setTileOn(floor, x2, z, 'wall', level, landmark);
  }
  const mx = Math.floor((x1 + x2) / 2);
  const mz = Math.floor((z1 + z2) / 2);
  const doorKind: TileKind = level !== 0 ? 'stairs' : 'cobble';
  if (doorSide === 'north') {
    setTileOn(floor, mx, z1, doorKind, level, landmark);
    setTileOn(floor, mx - 1, z1, doorKind, level, landmark);
  } else if (doorSide === 'south') {
    setTileOn(floor, mx, z2, doorKind, level, landmark);
    setTileOn(floor, mx - 1, z2, doorKind, level, landmark);
  } else if (doorSide === 'east') {
    setTileOn(floor, x2, mz, doorKind, level, landmark);
    setTileOn(floor, x2, mz - 1, doorKind, level, landmark);
  } else {
    setTileOn(floor, x1, mz, doorKind, level, landmark);
    setTileOn(floor, x1, mz - 1, doorKind, level, landmark);
  }
}

function carveCorridor(
  floor: FloorId,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  kind: TileKind,
  landmark: string,
  width = 1,
  level: -1 | 0 | 1 = 0
) {
  const sx = x1 <= x2 ? 1 : -1;
  for (let x = x1; x !== x2 + sx; x += sx) {
    for (let w = 0; w < width; w++) {
      setTileOn(floor, x, z1 + w, kind, level, landmark);
    }
  }
  const sz = z1 <= z2 ? 1 : -1;
  for (let z = z1; z !== z2 + sz; z += sz) {
    for (let w = 0; w < width; w++) {
      setTileOn(floor, x2 + w, z, kind, level, landmark);
    }
  }
}

function addStairLink(opts: {
  id: string;
  upperFloor: FloorId;
  lowerFloor: FloorId;
  tx: number;
  tz: number;
  exitOffsetTx?: number;
  exitOffsetTz?: number;
  label: string;
  caveNetwork: string;
}) {
  const {
    id,
    upperFloor,
    lowerFloor,
    tx,
    tz,
    exitOffsetTx = 0,
    exitOffsetTz = 1,
    label,
    caveNetwork,
  } = opts;
  const upperPos = tileToWorldCenter(tx, tz);
  const lowerPos = tileToWorldCenter(tx, tz);
  const lowerExit = tileToWorldCenter(tx + exitOffsetTx, tz + exitOffsetTz);
  const upperExit = tileToWorldCenter(tx - exitOffsetTx, tz - exitOffsetTz);

  // Mark stair tiles walkable on both floors
  const upperCell = getFloorArray(upperFloor)[idxOf(tx - GRID_MIN_TX, tz - GRID_MIN_TZ)];
  const lowerCell = getFloorArray(lowerFloor)[idxOf(tx - GRID_MIN_TX, tz - GRID_MIN_TZ)];
  setTileOn(upperFloor, tx, tz, 'stairs', upperCell?.level ?? 0, label);
  setTileOn(lowerFloor, tx, tz, 'stairs', lowerCell?.level ?? 0, label);

  // Ensure both exit landing tiles are walkable
  const lExitGx = tx + exitOffsetTx - GRID_MIN_TX;
  const lExitGz = tz + exitOffsetTz - GRID_MIN_TZ;
  const lExitCell = getFloorArray(lowerFloor)[idxOf(lExitGx, lExitGz)];
  if (!lExitCell || !lExitCell.walkable) {
    setTileOn(lowerFloor, tx + exitOffsetTx, tz + exitOffsetTz, 'dirt', 0, caveNetwork);
  }
  const uExitGx = tx - exitOffsetTx - GRID_MIN_TX;
  const uExitGz = tz - exitOffsetTz - GRID_MIN_TZ;
  const uExitCell = getFloorArray(upperFloor)[idxOf(uExitGx, uExitGz)];
  if (!uExitCell || !uExitCell.walkable) {
    setTileOn(upperFloor, tx - exitOffsetTx, tz - exitOffsetTz, upperFloor === 0 ? 'cobble' : 'dirt', 0, caveNetwork);
  }

  WORLD_STAIRS_INTERNAL.push(
    {
      id: `${id}_down`,
      fromX: upperPos.x,
      fromZ: upperPos.z,
      fromFloor: upperFloor,
      toX: lowerPos.x,
      toZ: lowerPos.z,
      toFloor: lowerFloor,
      exitX: lowerExit.x,
      exitZ: lowerExit.z,
      direction: 'down',
      label: `Descend: ${label}`,
      caveNetwork,
    },
    {
      id: `${id}_up`,
      fromX: lowerPos.x,
      fromZ: lowerPos.z,
      fromFloor: lowerFloor,
      toX: upperPos.x,
      toZ: upperPos.z,
      toFloor: upperFloor,
      exitX: upperExit.x,
      exitZ: upperExit.z,
      direction: 'up',
      label: `Ascend: ${label}`,
      caveNetwork,
    }
  );
}

function buildSurfaceFloor() {
  // 1. Default grass wilderness across legacy Eldoria/Solis/Aetherport mainland (tz >= LEGACY_MIN_TZ)
  fillRect(GRID_MIN_TX, LEGACY_MIN_TZ, GRID_MAX_TX, GRID_MAX_TZ, 'grass', 0);

  // Outer perimeter borders: West sea (-68..-50), Legacy North/South mountain walls, Far East coast cliff (266..268)
  fillRect(GRID_MIN_TX, LEGACY_MIN_TZ, -50, GRID_MAX_TZ, 'water', 0, 'Western Sea');
  for (let tx = GRID_MIN_TX; tx <= GRID_MAX_TX; tx++) {
    for (let b = 0; b < 3; b++) {
      setTile(tx, LEGACY_MIN_TZ + b, 'wall', 1);
      setTile(tx, GRID_MAX_TZ - b, 'wall', 1);
    }
  }
  for (let tz = LEGACY_MIN_TZ; tz <= GRID_MAX_TZ; tz++) {
    setTile(GRID_MAX_TX - 1, tz, 'wall', 1);
    setTile(GRID_MAX_TX, tz, 'wall', 1);
  }
  fillRect(149, LEGACY_MIN_TZ, 168, GRID_MAX_TZ, 'water', 0, 'Aether Sea');

  // 2. CENTRAL CITADEL: ELDORIA (-13..13, -13..13) — PRESERVED EXACTLY
  fillRect(-13, -13, 13, 13, 'cobble', 0, 'Eldoria Citadel');
  for (let i = -13; i <= 13; i++) {
    if (Math.abs(i) > 1) {
      setTile(i, -13, 'wall', 0, 'City Wall');
      setTile(i, 13, 'wall', 0, 'City Wall');
      setTile(-13, i, 'wall', 0, 'City Wall');
      setTile(13, i, 'wall', 0, 'City Wall');
    }
  }
  // Cardinal highways
  fillRect(-1, -24, 1, -13, 'cobble', 0);
  fillRect(-1, 13, 1, 22, 'cobble', 0);
  fillRect(-24, -1, -13, 1, 'cobble', 0);
  fillRect(13, -1, 22, 1, 'cobble', 0);

  // Eldoria buildings
  buildWalledRoom(-11, -11, -4, -5, 'south', 1, 'Temple');
  setTile(-8, -4, 'stairs', 0, 'Temple');
  setTile(-7, -4, 'stairs', 0, 'Temple');
  buildWalledRoom(4, -11, 11, -5, 'south', 0, 'Armory Shop');
  buildWalledRoom(-11, 4, -4, 10, 'north', 0, 'Eldoria Vault');
  buildWalledRoom(-11, -3, -6, 2, 'east', 0, 'Royal Bank');
  buildWalledRoom(4, 4, 11, 11, 'north', 1, 'Guild Hall');
  setTile(7, 3, 'stairs', 0, 'Guild Hall');
  setTile(8, 3, 'stairs', 0, 'Guild Hall');
  fillRect(-1, -1, 0, 0, 'water', 0, 'Central Fountain');

  // 3. EAST HUNTING ZONE: MIREWORM HOLLOW
  fillRect(20, -16, 45, 16, 'dirt', -1, 'Mireworm Hollow');
  for (let x = 20; x <= 45; x++) {
    setTile(x, -16, 'wall', 0, 'Mireworm Hollow');
    setTile(x, 16, 'wall', 0, 'Mireworm Hollow');
  }
  for (let z = -16; z <= 16; z++) {
    if (Math.abs(z) > 2) setTile(20, z, 'wall', 0, 'Mireworm Hollow');
    setTile(45, z, 'wall', 0, 'Mireworm Hollow');
  }
  fillRect(19, -2, 21, 2, 'stairs', 0, 'Mireworm Hollow');
  fillRect(27, -15, 28, -4, 'wall', -1, 'Mireworm Hollow');
  fillRect(27, 4, 28, 15, 'wall', -1, 'Mireworm Hollow');
  fillRect(35, -8, 36, 7, 'wall', -1, 'Mireworm Hollow');
  fillRect(31, -2, 33, 1, 'wall', -1, 'Mireworm Hollow');

  // 4. NORTH HUNTING ZONE: IRONJAW BASTION
  fillRect(-20, -45, 20, -22, 'dirt', 0, 'Ironjaw Bastion');
  for (let x = -20; x <= 20; x++) {
    if (Math.abs(x) > 2) setTile(x, -22, 'wall', 0, 'Ironjaw Bastion');
    setTile(x, -45, 'wall', 0, 'Ironjaw Bastion');
  }
  for (let z = -45; z <= -22; z++) {
    setTile(-20, z, 'wall', 0, 'Ironjaw Bastion');
    setTile(20, z, 'wall', 0, 'Ironjaw Bastion');
  }
  fillRect(-10, -41, 10, -33, 'cobble', 1, 'Ironjaw Bastion');
  fillRect(-2, -32, 2, -31, 'stairs', 0, 'Ironjaw Bastion');
  fillRect(-14, -30, -8, -28, 'wall', 0, 'Ironjaw Bastion');
  fillRect(8, -30, 14, -28, 'wall', 0, 'Ironjaw Bastion');
  fillRect(-18, -21, -5, -19, 'water', 0, 'Bastion Moat');
  fillRect(5, -21, 18, -19, 'water', 0, 'Bastion Moat');

  // 5. WEST HUNTING ZONE: ASHEN NECROPOLIS
  fillRect(-45, -20, -21, 20, 'sandstone', 0, 'Ashen Necropolis');
  for (let x = -45; x <= -21; x++) {
    setTile(x, -20, 'wall', 0, 'Ashen Necropolis');
    setTile(x, 20, 'wall', 0, 'Ashen Necropolis');
  }
  for (let z = -20; z <= 20; z++) {
    setTile(-45, z, 'wall', 0, 'Ashen Necropolis');
    if (Math.abs(z) > 2) setTile(-21, z, 'wall', 0, 'Ashen Necropolis');
  }
  fillRect(-35, -12, -33, -10, 'wall', 0, 'Ashen Necropolis');
  fillRect(-35, 10, -33, 12, 'wall', 0, 'Ashen Necropolis');
  fillRect(-41, -4, -38, 4, 'cobble', 1, 'Ashen Necropolis');
  fillRect(-37, -1, -37, 1, 'stairs', 0, 'Ashen Necropolis');

  // 6. SOUTH HUNTING ZONE: EMBERCRAG CAVERN
  fillRect(-26, 20, 26, 22, 'water', 0, 'Ember River');
  fillRect(-2, 20, 2, 22, 'cobble', 0, 'Ember Span');
  fillRect(-22, 23, 22, 45, 'basalt', -1, 'Embercrag Cavern');
  fillRect(-2, 23, 2, 24, 'stairs', 0, 'Embercrag Cavern');
  fillRect(-14, 28, -11, 31, 'wall', -1, 'Embercrag Cavern');
  fillRect(11, 28, 14, 31, 'wall', -1, 'Embercrag Cavern');
  fillRect(-7, 36, 7, 42, 'basalt', 0, 'Embercrag Cavern');
  fillRect(-2, 35, 2, 35, 'stairs', -1, 'Embercrag Cavern');

  // 7. FROSTPEAK GLACIER
  fillRect(-45, -45, -23, -23, 'cobble', 1, 'Frostpeak Glacier');
  for (let x = -45; x <= -23; x++) {
    setTile(x, -45, 'wall', 1, 'Frostpeak Glacier');
    if (x > -37 && x < -33) {
      setTile(x, -23, 'stairs', 0, 'Frostpeak Glacier');
    } else {
      setTile(x, -23, 'wall', 1, 'Frostpeak Glacier');
    }
  }
  for (let z = -45; z <= -23; z++) {
    setTile(-45, z, 'wall', 1, 'Frostpeak Glacier');
    if (z > -37 && z < -33) {
      setTile(-23, z, 'stairs', 0, 'Frostpeak Glacier');
    } else {
      setTile(-23, z, 'wall', 1, 'Frostpeak Glacier');
    }
  }
  fillRect(-39, -39, -37, -31, 'wall', 1, 'Frostpeak Glacier');
  fillRect(-31, -39, -29, -31, 'wall', 1, 'Frostpeak Glacier');
  fillRect(-36, -43, -34, -40, 'cobble', 1, 'Throne of Ymir');

  // 8. VENOMFANG MARSH
  fillRect(23, -45, 45, -23, 'dirt', -1, 'Venomfang Marsh');
  for (let x = 23; x <= 45; x++) {
    setTile(x, -45, 'wall', 0, 'Venomfang Marsh');
    if (x > 33 && x < 37) {
      setTile(x, -23, 'stairs', 0, 'Venomfang Marsh');
    } else {
      setTile(x, -23, 'wall', 0, 'Venomfang Marsh');
    }
  }
  for (let z = -45; z <= -23; z++) {
    setTile(45, z, 'wall', 0, 'Venomfang Marsh');
    if (z > -37 && z < -33) {
      setTile(23, z, 'stairs', 0, 'Venomfang Marsh');
    } else {
      setTile(23, z, 'wall', 0, 'Venomfang Marsh');
    }
  }
  fillRect(28, -40, 31, -28, 'water', -1, 'Toxic Bog');
  fillRect(28, -35, 31, -34, 'floor_wood', -1, 'Sunken Plank Bridge');
  fillRect(36, -42, 43, -36, 'dirt', -1, 'Vileweb Nest');
  fillRect(35, -42, 35, -39, 'wall', -1, 'Vileweb Nest');

  // 9. CURSED CATACOMBS
  fillRect(-45, 23, -23, 45, 'sandstone', -1, 'Cursed Catacombs');
  for (let x = -45; x <= -23; x++) {
    setTile(x, 45, 'wall', 0, 'Cursed Catacombs');
    if (x > -37 && x < -33) {
      setTile(x, 23, 'stairs', 0, 'Cursed Catacombs');
    } else {
      setTile(x, 23, 'wall', 0, 'Cursed Catacombs');
    }
  }
  for (let z = 23; z <= 45; z++) {
    setTile(-45, z, 'wall', 0, 'Cursed Catacombs');
    if (z > 33 && z < 37) {
      setTile(-23, z, 'stairs', 0, 'Cursed Catacombs');
    } else {
      setTile(-23, z, 'wall', 0, 'Cursed Catacombs');
    }
  }
  fillRect(-39, 29, -37, 31, 'wall', -1, 'Cursed Catacombs');
  fillRect(-31, 29, -29, 31, 'wall', -1, 'Cursed Catacombs');
  fillRect(-39, 37, -37, 39, 'wall', -1, 'Cursed Catacombs');
  fillRect(-43, 35, -41, 43, 'cobble', -1, 'Sepulcher of Valthor');

  // 10. INFERNAL CALDERA
  fillRect(23, 23, 45, 45, 'basalt', -1, 'Infernal Caldera');
  for (let x = 23; x <= 45; x++) {
    setTile(x, 45, 'wall', 0, 'Infernal Caldera');
    if (x > 33 && x < 37) {
      setTile(x, 23, 'stairs', 0, 'Infernal Caldera');
    } else {
      setTile(x, 23, 'wall', 0, 'Infernal Caldera');
    }
  }
  for (let z = 23; z <= 45; z++) {
    setTile(45, z, 'wall', 0, 'Infernal Caldera');
    if (z > 33 && z < 37) {
      setTile(23, z, 'stairs', 0, 'Infernal Caldera');
    } else {
      setTile(23, z, 'wall', 0, 'Infernal Caldera');
    }
  }
  fillRect(28, 28, 32, 40, 'water', -1, 'Magma Fissure');
  fillRect(28, 33, 32, 35, 'basalt', -1, 'Magma Bridge');
  fillRect(36, 36, 43, 43, 'basalt', -1, 'Hellforge of Ignaroth');
  fillRect(39, 39, 41, 41, 'wall', -1, 'Hellforge Altar');

  // 11. ELDORIA WEST HARBOR & CAUSEWAY (tx: -65..-19, tz: -28..1)
  // Unobstructed paved highway from Eldoria West Road (-20, 0) north then west to Eldoria Harbor
  fillRect(-20, -22, -19, 0, 'cobble', 0, 'Harbor Causeway');
  fillRect(-52, -22, -19, -21, 'cobble', 0, 'Harbor Causeway');
  fillRect(-58, -26, -47, -14, 'cobble', 0, 'Eldoria Harbor');
  // Harbor seawall stone edging & lighthouse terrace
  buildWalledRoom(-53, -27, -48, -24, 'south', 0, 'Harbor Office');
  fillRect(-57, -18, -55, -15, 'cobble', 1, 'Harbor Lighthouse');
  setTile(-54, -17, 'stairs', 0, 'Harbor Lighthouse');
  // Wooden pier jutting into the Western Sea where the Eldoria Galleon moors
  fillRect(-66, -23, -58, -19, 'floor_wood', 0, 'Eldoria Pier');

  // 12. AZURE SEA CHANNEL (tx: 46..72, legacy latitude only) — separates Eldoria Mainland & Port Solis Continent
  fillRect(46, LEGACY_MIN_TZ, 72, GRID_MAX_TZ, 'water', 0, 'Azure Sea');

  // 13. SECOND CONTINENT: PORT SOLIS & COASTAL HUNTING LANDS (tx: 73..148, tz: -52..52)
  fillRect(73, -52, 148, 52, 'sandstone', 0, 'Solis Coast');
  fillRect(76, -48, 145, 48, 'grass', 0, 'Solis Wilds');

  // 13A. PORT SOLIS HARBOR CITY (tx: 75..102, tz: -18..18, Safe Zone)
  fillRect(75, -18, 102, 18, 'cobble', 0, 'Port Solis');
  for (let tx = 75; tx <= 102; tx++) {
    if (tx < 88 || tx > 90) {
      setTile(tx, -18, 'wall', 0, 'Solis Wall');
      setTile(tx, 18, 'wall', 0, 'Solis Wall');
    }
  }
  for (let tz = -18; tz <= 18; tz++) {
    if (Math.abs(tz) > 2) {
      setTile(75, tz, 'wall', 0, 'Solis Wall');
    }
    if (Math.abs(tz) > 1) {
      setTile(102, tz, 'wall', 0, 'Solis Wall');
    }
  }
  // Port Solis Wooden Pier jutting west into Azure Sea
  fillRect(67, -2, 75, 2, 'floor_wood', 0, 'Solis Pier');
  // City Avenues
  fillRect(75, -1, 102, 1, 'cobble', 0, 'Port Solis');
  fillRect(88, -18, 90, 18, 'cobble', 0, 'Port Solis');
  fillRect(88, -1, 89, 0, 'water', 0, 'Solis Fountain');

  // Solis City Buildings
  buildWalledRoom(78, -15, 85, -9, 'south', 1, 'Solis Sanctuary');
  setTile(81, -8, 'stairs', 0, 'Solis Sanctuary');
  setTile(82, -8, 'stairs', 0, 'Solis Sanctuary');

  buildWalledRoom(92, -15, 99, -9, 'south', 0, 'Solis Bazaar');
  buildWalledRoom(78, 9, 85, 15, 'north', 0, 'Solis Bank');
  buildWalledRoom(92, 9, 99, 15, 'north', 0, 'Solis Vault');

  // Solis Training Yard & Guild Terrace (East inner plaza)
  fillRect(94, -6, 100, 6, 'sandstone', 0, 'Solis Training Yard');
  buildWalledRoom(78, 3, 84, 7, 'east', 1, 'Solis Guild Hall');
  setTile(85, 5, 'stairs', 0, 'Solis Guild Hall');

  // Roads leading from Port Solis gates into the 3 coastal hunting zones
  fillRect(88, -42, 90, -18, 'cobble', 0, 'Coral Coast Road');
  fillRect(102, -1, 128, 1, 'cobble', 0, 'Corsair Trail');
  fillRect(88, 18, 90, 38, 'cobble', 0, 'Abyssal Causeway');

  // 13B. CORAL SHORES (Low-Level Lv.4-12: tx 75..124, tz -52..-20)
  fillRect(75, -52, 124, -20, 'sandstone', 0, 'Coral Shores');
  fillRect(88, -42, 90, -20, 'cobble', 0, 'Coral Shores'); // keep north road paved
  // Shallow tidepools & scenic rock ridges
  fillRect(79, -42, 83, -36, 'water', 0, 'Coral Tidepool');
  fillRect(96, -45, 103, -40, 'water', 0, 'Coral Lagoon');
  fillRect(108, -38, 114, -34, 'wall', 0, 'Coral Arch');
  fillRect(80, -30, 82, -26, 'wall', 0, 'Driftwood Cliff');

  // 13C. CORSAIR COVE & SUNKEN RUINS (Mid-Level Lv.12-22: tx 105..147, tz -19..20)
  fillRect(105, -19, 147, 20, 'dirt', 0, 'Corsair Cove');
  fillRect(105, -1, 128, 1, 'cobble', 0, 'Corsair Cove');
  fillRect(126, -15, 143, 15, 'sandstone', 0, 'Sunken Corsair Ruins');
  // Ruined pirate fortress walls with open breaches
  for (let tx = 126; tx <= 143; tx++) {
    if (Math.abs(tx - 134) > 2) {
      setTile(tx, -15, 'wall', 0, 'Sunken Corsair Ruins');
      setTile(tx, 15, 'wall', 0, 'Sunken Corsair Ruins');
    }
  }
  for (let tz = -15; tz <= 15; tz++) {
    if (Math.abs(tz) > 2) setTile(126, tz, 'wall', 0, 'Sunken Corsair Ruins');
    setTile(143, tz, 'wall', 0, 'Sunken Corsair Ruins');
  }
  fillRect(132, -7, 134, -5, 'wall', 0, 'Corsair Watchtower');
  fillRect(132, 5, 134, 7, 'wall', 0, 'Corsair Watchtower');
  fillRect(138, -4, 141, 4, 'cobble', 1, 'Corsair Quarterdeck');
  setTile(137, 0, 'stairs', 0, 'Corsair Quarterdeck');

  // 13D. ABYSSAL REEF & KRAKEN TRENCH (High-Level Lv.22-34 + Boss: tx 75..147, tz 22..51)
  fillRect(75, 22, 147, 51, 'basalt', 0, 'Abyssal Reef');
  fillRect(88, 22, 90, 38, 'cobble', 0, 'Abyssal Reef');
  // Reef chasms & stone causeways
  fillRect(96, 26, 102, 46, 'water', 0, 'Abyssal Trench');
  fillRect(96, 35, 102, 37, 'basalt', 0, 'Trench Bridge');
  fillRect(114, 28, 118, 32, 'wall', 0, 'Basalt Spire');
  fillRect(114, 42, 118, 46, 'wall', 0, 'Basalt Spire');
  // Kraken Boss Sanctum Arena (east trench)
  fillRect(120, 32, 136, 48, 'basalt', -1, 'Kraken Trench');
  fillRect(118, 38, 120, 41, 'stairs', 0, 'Kraken Trench');
  fillRect(126, 38, 130, 42, 'cobble', 0, 'Charybdis Altar');
  fillRect(125, 39, 125, 41, 'stairs', -1, 'Charybdis Altar');

  // 14. Deterministic Trees in open wilderness for Eldoria & Port Solis (seed-preserved)
  let seed = 4201;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const LEGACY_GRID_WIDTH = 220;
  for (let i = 0; i < 420; i++) {
    const tx = Math.floor(GRID_MIN_TX + 3 + rand() * (LEGACY_GRID_WIDTH - 6));
    const tz = Math.floor(LEGACY_MIN_TZ + 4 + rand() * (LEGACY_GRID_HEIGHT - 8));
    const gx = tx - GRID_MIN_TX;
    const gz = tz - GRID_MIN_TZ;
    const cell = getFloorArray(0)[idxOf(gx, gz)];
    if (!cell || cell.kind !== 'grass') continue;
    if (Math.abs(tx) <= 4 || Math.abs(tz) <= 4) continue;
    if (Math.abs(tx) <= 16 && Math.abs(tz) <= 16) continue;
    if (tx >= 74 && tx <= 104 && Math.abs(tz) <= 20) continue;
    if (tx >= 86 && tx <= 92 && Math.abs(tz) <= 44) continue;
    setTile(tx, tz, 'tree', 0);
  }

  // ============================================================================
  // 15. EASTERN CONTINENT: AETHERPORT SHOWCASE HARBOR & DARKWOOD FOREST (Lv 50+)
  // ============================================================================
  // 15A. Distant Sea Stack Islands in the Aether Sea channel (tx: 149..168)
  fillRect(154, -40, 159, -35, 'basalt', 1, 'North Sea Stack');
  fillRect(155, -39, 158, -36, 'grass', 1, 'North Sea Stack');
  setTile(156, -38, 'tree', 1, 'North Sea Stack');
  fillRect(154, 35, 159, 40, 'basalt', 1, 'South Sea Stack');
  fillRect(155, 36, 158, 39, 'sandstone', 1, 'South Sea Stack');

  // 15B. Aetherport Peninsula Base & Coastal Cliffs (tx: 169..218)
  fillRect(169, -52, 265, 52, 'grass', 0, 'Aetherport Peninsula');
  fillRect(169, -46, 173, -25, 'sandstone', 0, 'Aetherport North Cove');
  fillRect(169, 25, 173, 46, 'sandstone', 0, 'Aetherport South Cove');
  fillRect(169, -52, 217, -47, 'basalt', 1, 'North Coastal Cliffs');
  fillRect(169, 47, 217, 52, 'basalt', 1, 'South Coastal Cliffs');
  for (let tx = 171; tx <= 215; tx += 2) {
    setTile(tx, -50, 'wall', 1, 'North Coastal Cliffs');
    setTile(tx, 50, 'wall', 1, 'South Coastal Cliffs');
  }

  // 15C. Aetherport Grand Harbor Docks, Piers, Warehouse & Canal (tx: 161..184, tz: -24..24)
  fillRect(161, -15, 171, -12, 'floor_wood', 0, 'Aetherport North Pier');
  fillRect(162, -2, 171, 2, 'floor_wood', 0, 'Aetherport Admiral Quay');
  fillRect(161, 12, 171, 15, 'floor_wood', 0, 'Aetherport South Pier');
  fillRect(171, -24, 181, 24, 'cobble', 0, 'Aetherport Harbor');
  buildWalledRoom(173, -21, 179, -15, 'south', 0, 'Harbor Warehouse', 0, 'floor_wood');
  fillRect(173, 16, 177, 20, 'cobble', 1, 'Aetherport Beacon');
  setTile(178, 18, 'stairs', 0, 'Aetherport Beacon');
  setTile(178, 17, 'stairs', 0, 'Aetherport Beacon');

  // Grand Harbor Canal & Bridges connecting Harborfront to Central Square
  fillRect(182, -24, 184, 24, 'water', 0, 'Aetherport Canal');
  fillRect(182, -14, 184, -13, 'floor_wood', 0, 'North Canal Span');
  fillRect(182, -2, 184, 2, 'cobble', 0, 'Grand Canal Bridge');
  fillRect(182, 13, 184, 14, 'floor_wood', 0, 'South Canal Span');

  // 15D. Aetherport Showcase City & Central Square (tx: 185..217, tz: -25..25)
  fillRect(185, -25, 217, 25, 'cobble', 0, 'Aetherport Square');
  for (let tx = 185; tx <= 217; tx++) {
    if (tx < 199 || tx > 201) {
      setTile(tx, -25, 'wall', 0, 'Aetherport Wall');
      setTile(tx, 25, 'wall', 0, 'Aetherport Wall');
    }
  }
  for (let tz = -25; tz <= 25; tz++) {
    const westOpening = Math.abs(tz) <= 2 || (tz >= -14 && tz <= -13) || (tz >= 13 && tz <= 14);
    if (!westOpening) {
      setTile(185, tz, 'wall', 0, 'Aetherport Wall');
    }
    if (Math.abs(tz) > 2) {
      setTile(217, tz, 'wall', 0, 'Aetherport Wall');
    }
  }
  // Grand Avenues & Central Fountain
  fillRect(185, -2, 224, 2, 'cobble', 0, 'Aetherport Square');
  fillRect(199, -25, 201, 25, 'cobble', 0, 'Aetherport Square');
  fillRect(199, -1, 200, 0, 'water', 0, 'Aetherport Fountain');

  // Showcase Architecture with Walkable Interiors
  buildWalledRoom(187, -22, 195, -13, 'south', 1, 'Aetherport Cathedral');
  setTile(190, -12, 'stairs', 0, 'Aetherport Cathedral');
  setTile(191, -12, 'stairs', 0, 'Aetherport Cathedral');

  buildWalledRoom(204, -22, 213, -14, 'south', 0, 'Aetherport Market', 0, 'floor_wood');
  fillRect(204, -12, 213, -8, 'cobble', 0, 'Aetherport Market');

  buildWalledRoom(187, 13, 195, 22, 'north', 1, 'Aetherport Guildhall');
  setTile(190, 12, 'stairs', 0, 'Aetherport Guildhall');
  setTile(191, 12, 'stairs', 0, 'Aetherport Guildhall');

  buildWalledRoom(204, 13, 209, 21, 'north', 0, 'Aetherport Bank');
  buildWalledRoom(210, 13, 215, 21, 'north', 0, 'Aetherport Vault');

  // 15E. DARKWOOD FOREST (Lv 50+ Hunting Region: tx 220..265, tz -50..50)
  fillRect(220, -50, 265, 50, 'grass', 0, 'Darkwood Forest');
  // Winding dark-earth trails branching North (Wolves), East (Ruins/Knights), South (Warlord Camp)
  fillRect(218, -2, 243, 2, 'dirt', 0, 'Darkwood Trail');
  fillRect(227, -40, 230, 40, 'dirt', 0, 'Darkwood Trail');
  fillRect(227, -40, 256, -37, 'dirt', 0, 'Shadow Wolf Glade');
  fillRect(227, 36, 252, 39, 'dirt', 0, 'Ironcrown Approach');

  // Shadowed Forest Stream & Crossings
  fillRect(236, -48, 238, 48, 'water', 0, 'Darkwood Brook');
  fillRect(236, -40, 238, -37, 'floor_wood', 0, 'North Moss Bridge');
  fillRect(236, -2, 238, 2, 'cobble', 0, 'Old Stone Bridge');
  fillRect(236, 36, 238, 39, 'floor_wood', 0, 'South Timber Bridge');

  // Abandoned Sunken Ruins & Death Knight Bastion (tx: 244..260, tz: -16..16)
  fillRect(244, -16, 260, 16, 'sandstone', 0, 'Darkwood Ruins');
  fillRect(247, -12, 257, 12, 'basalt', 0, 'Oathbreaker Bastion');
  for (let tx = 244; tx <= 260; tx++) {
    if (Math.abs(tx - 252) > 2) {
      setTile(tx, -16, 'wall', 0, 'Darkwood Ruins');
      setTile(tx, 16, 'wall', 0, 'Darkwood Ruins');
    }
  }
  for (let tz = -16; tz <= 16; tz++) {
    if (Math.abs(tz) > 2) {
      setTile(244, tz, 'wall', 0, 'Darkwood Ruins');
      setTile(260, tz, 'wall', 0, 'Darkwood Ruins');
    }
  }
  fillRect(249, -7, 250, -5, 'wall', 0, 'Oathbreaker Bastion');
  fillRect(249, 5, 250, 7, 'wall', 0, 'Oathbreaker Bastion');
  fillRect(255, -7, 256, -5, 'wall', 0, 'Oathbreaker Bastion');
  fillRect(255, 5, 256, 7, 'wall', 0, 'Oathbreaker Bastion');

  // Southern Ironcrown Warlord Encampment (tx: 242..262, tz: 23..46)
  fillRect(242, 23, 262, 46, 'dirt', 0, 'Ironcrown Camp');
  for (let tx = 242; tx <= 262; tx++) {
    if (tx < 250 || tx > 253) setTile(tx, 23, 'wall', 0, 'Ironcrown Palisade');
    setTile(tx, 46, 'wall', 0, 'Ironcrown Palisade');
  }
  for (let tz = 23; tz <= 46; tz++) {
    if (tz < 36 || tz > 39) setTile(242, tz, 'wall', 0, 'Ironcrown Palisade');
    setTile(262, tz, 'wall', 0, 'Ironcrown Palisade');
  }
  fillRect(249, 32, 257, 40, 'cobble', 1, 'Ironcrown Warlord Dais');
  setTile(248, 35, 'stairs', 0, 'Ironcrown Warlord Dais');
  setTile(248, 36, 'stairs', 0, 'Ironcrown Warlord Dais');
  setTile(248, 37, 'stairs', 0, 'Ironcrown Warlord Dais');

  // Dense Ancient Darkwood Trees around glades & forest perimeter (never blocking trails/bridges/arenas)
  let dwSeed = 9103;
  const dwRand = () => {
    dwSeed = (dwSeed * 16807) % 2147483647;
    return (dwSeed - 1) / 2147483646;
  };
  for (let i = 0; i < 320; i++) {
    const tx = Math.floor(220 + dwRand() * 44);
    const tz = Math.floor(-50 + dwRand() * 100);
    const gx = tx - GRID_MIN_TX;
    const gz = tz - GRID_MIN_TZ;
    const cell = getFloorArray(0)[idxOf(gx, gz)];
    if (!cell || cell.kind !== 'grass') continue;
    if (Math.abs(tz) <= 4) continue;
    if (tx >= 225 && tx <= 232 && Math.abs(tz) <= 42) continue;
    if (tz >= -42 && tz <= -35) continue;
    if (tz >= 34 && tz <= 41) continue;
    if (tx >= 241 && tx <= 263 && tz >= -18 && tz <= 48) continue;
    // Keep wide forest clearings in northern wolf glade walkable
    if (tx >= 242 && tx <= 258 && tz >= -45 && tz <= -24) continue;
    setTile(tx, tz, 'tree', 0, 'Darkwood Forest');
  }

  // ============================================================================
  // 16. STAGE 1: GREAT NORTH DESERT & SAFE CITY "EGYPT" (tz: -280..-57)
  // Reached ONLY on foot from Eldoria via the Northern Desert Pass (tx: 21..22).
  // No existing city, monster arena, or legacy tile inside tz >= -53 is altered.
  // ============================================================================
  // 16A. Base endless golden sands across the entire northern expanse
  fillRect(GRID_MIN_TX, GRID_MIN_TZ, GRID_MAX_TX, LEGACY_MIN_TZ - 1, 'sandstone', 0, 'North Desert');

  // Outer perimeter cliffs sealing North Desert on West, East, and Far North
  fillRect(GRID_MIN_TX, GRID_MIN_TZ, GRID_MIN_TX + 2, LEGACY_MIN_TZ, 'wall', 1, 'Desert Cliff');
  fillRect(GRID_MAX_TX - 2, GRID_MIN_TZ, GRID_MAX_TX, LEGACY_MIN_TZ, 'wall', 1, 'Desert Cliff');
  fillRect(GRID_MIN_TX, GRID_MIN_TZ, GRID_MAX_TX, GRID_MIN_TZ + 2, 'wall', 1, 'Northern Escarpment');

  // Connecting foot trail from Eldoria North Gate (tx:1..22, tz:-18..-17) up the narrow
  // grass corridor BETWEEN Ironjaw Bastion (tx<=20) and Venomfang Marsh (tx>=23)
  for (let tx = 1; tx <= 22; tx++) {
    for (let tz = -18; tz <= -17; tz++) {
      const c = getFloorArray(0)[idxOf(tx - GRID_MIN_TX, tz - GRID_MIN_TZ)];
      if (c && (c.kind === 'grass' || c.kind === 'tree')) {
        setTile(tx, tz, 'cobble', 0, 'North Desert Road');
      }
    }
  }
  for (let tz = -53; tz <= -17; tz++) {
    for (let tx = 21; tx <= 22; tx++) {
      const c = getFloorArray(0)[idxOf(tx - GRID_MIN_TX, tz - GRID_MIN_TZ)];
      if (c && (c.kind === 'grass' || c.kind === 'tree')) {
        setTile(tx, tz, 'cobble', 0, 'North Desert Road');
      }
    }
  }
  // Narrow breach through the legacy north mountain wall ONLY at tx: 21..22 (tz: -56..-54)
  fillRect(21, -56, 22, -54, 'sandstone', 0, 'North Desert Pass');
  // Sandstone canyon flanks framing the desert entrance
  fillRect(19, -74, 20, -57, 'wall', 1, 'Pass Canyon Wall');
  fillRect(23, -74, 24, -57, 'wall', 1, 'Pass Canyon Wall');
  fillRect(21, -78, 22, -57, 'cobble', 0, 'Caravan Trail');

  // 16B. Grand Winding Caravan Trail (~2,156m / ~4m36s on foot at 7.8 m/s)
  // Terrace 1: Southern Dune Terrace (tz: -106..-76) — sweeps East (tx: 21 -> 240)
  fillRect(21, -81, 241, -79, 'cobble', 0, 'Southern Dune Trail');
  // Mesa wall 1 blocking shortcuts north except East canyon gap (tx: 236..244)
  fillRect(GRID_MIN_TX + 3, -109, 235, -107, 'wall', 1, 'Red Dune Ridge');
  fillRect(245, -109, GRID_MAX_TX - 3, -107, 'wall', 1, 'Red Dune Ridge');
  // First oasis along Southern Dune Terrace
  fillRect(118, -91, 124, -85, 'water', 0, 'Palm Oasis');
  fillRect(117, -84, 125, -82, 'grass', 0, 'Palm Oasis');
  setTile(116, -86, 'tree', 0, 'Palm Oasis');
  setTile(126, -88, 'tree', 0, 'Palm Oasis');
  // Small scenic rock outcrops on Terrace 1 (never blocking road)
  fillRect(62, -99, 69, -95, 'wall', 0, 'Sandstone Mesa');
  fillRect(168, -98, 176, -93, 'wall', 0, 'Sandstone Mesa');

  // East Canyon Pass connecting Terrace 1 -> Terrace 2
  fillRect(239, -129, 241, -79, 'cobble', 0, 'Eastern Canyon Pass');

  // Terrace 2: Middle Scorched Wadi (tz: -148..-110) — sweeps West (tx: 240 -> -42)
  fillRect(-43, -129, 241, -127, 'cobble', 0, 'Scorched Wadi Trail');
  // Mesa wall 2 blocking shortcuts north except West canyon gap (tx: -46..-38)
  fillRect(GRID_MIN_TX + 3, -151, -47, -149, 'wall', 1, 'Scorched Mesa Ridge');
  fillRect(-37, -151, GRID_MAX_TX - 3, -149, 'wall', 1, 'Scorched Mesa Ridge');
  // Wadi Oasis & Shovel Spot approach
  fillRect(92, -138, 100, -132, 'grass', 0, 'Wadi Oasis');
  fillRect(94, -137, 98, -135, 'water', 0, 'Wadi Oasis');
  setTile(91, -135, 'tree', 0, 'Wadi Oasis');
  setTile(101, -135, 'tree', 0, 'Wadi Oasis');
  // Shovel spot tile kept walkable sandstone at (96, -133)
  setTile(96, -133, 'sandstone', 0, 'Wadi Oasis Dig Spot');
  // Scenic outcrops on Terrace 2
  fillRect(150, -118, 158, -114, 'wall', 0, 'Wadi Outcrop');
  fillRect(20, -140, 29, -135, 'wall', 0, 'Wadi Outcrop');

  // West Canyon Pass connecting Terrace 2 -> Terrace 3
  fillRect(-43, -171, -41, -127, 'cobble', 0, 'Western Canyon Pass');

  // Terrace 3: High Red-Sand Plateau (tz: -188..-152) — sweeps East (tx: -42 -> 190)
  fillRect(-43, -171, 191, -169, 'cobble', 0, 'High Plateau Trail');
  // Mesa wall 3 blocking shortcuts north except East-Central gap (tx: 186..194)
  fillRect(GRID_MIN_TX + 3, -191, 185, -189, 'wall', 1, 'High Plateau Escarpment');
  fillRect(195, -191, GRID_MAX_TX - 3, -189, 'wall', 1, 'High Plateau Escarpment');
  // Mirage Pillar Shovel Spot at (32, -165)
  fillRect(30, -168, 34, -163, 'sandstone', 0, 'Mirage Pillar Ruins');
  setTile(30, -164, 'wall', 0, 'Mirage Pillar');
  setTile(34, -164, 'wall', 0, 'Mirage Pillar');
  // Secret Passage Illusion Wall & Hidden Treasure Alcove at (112, -182)
  fillRect(109, -187, 115, -182, 'wall', 0, 'Sandstone Cliff');
  fillRect(110, -186, 114, -183, 'sandstone', 0, 'Hidden Desert Alcove');
  // Secret door tile starts closed ('wall'), opened by toggle_secret_passage
  setTile(112, -182, 'wall', 0, 'Secret Desert Passage');
  // Connect plateau road to the secret wall face so players can reach it cleanly
  fillRect(111, -181, 113, -171, 'sandstone', 0, 'Desert Trail');
  // Scenic outcrops on Terrace 3
  fillRect(216, -176, 226, -164, 'wall', 0, 'Desert Spire');
  fillRect(148, -160, 156, -156, 'wall', 0, 'Desert Spire');

  // North-Central Pass connecting Terrace 3 -> Nile Approach Plains
  fillRect(189, -199, 191, -169, 'cobble', 0, 'Nile Approach Pass');
  // Terrace 4: Nile Approach Plains (tz: -205..-192) — sweeps West to Egypt South Gate
  fillRect(67, -199, 191, -197, 'cobble', 0, 'Nile Approach Road');
  fillRect(66, -206, 70, -197, 'cobble', 0, 'Egypt South Approach');

  // 16B-2. Part 3: Road to Egypt POIs (camps, ruined watchtowers, abandoned caravans, safe Rest Oasis, side-cave approaches)
  // Raider Camp 1 — Southern Dune Camp (off Terrace 1)
  fillRect(81, -78, 87, -71, 'dirt', 0, 'Southern Dune Camp');
  setTile(84, -74, 'wall', 0, 'Campfire Ring');
  // Caravan Wreck 1 — Broken Silk Caravan (off Terrace 1)
  fillRect(150, -78, 155, -72, 'sandstone', 0, 'Broken Silk Caravan');
  // Ruined Watchtower 1 — South Pass Watchtower (off Terrace 1)
  fillRect(189, -78, 195, -71, 'sandstone', 0, 'South Pass Watchtower');
  setTile(190, -72, 'wall', 1, 'Ruined Watchtower');
  setTile(194, -72, 'wall', 1, 'Ruined Watchtower');
  // Side Cave 1 Approach — Viper's Crevice
  fillRect(50, -78, 54, -73, 'dirt', 0, "Viper's Crevice Approach");

  // Halfway Safe Rest Oasis — Caravan Rest Oasis (just south of Terrace 2 road, safe zone x:112..136, z:-248..-232)
  fillRect(56, -126, 68, -116, 'grass', 0, 'Caravan Rest Oasis');
  fillRect(60, -122, 64, -120, 'water', 0, 'Caravan Rest Oasis');
  setTile(58, -122, 'tree', 0, 'Oasis Palm');
  setTile(66, -122, 'tree', 0, 'Oasis Palm');
  setTile(58, -118, 'tree', 0, 'Oasis Palm');
  setTile(66, -118, 'tree', 0, 'Oasis Palm');
  // Cobble stepping path connecting Terrace 2 trail directly into Rest Oasis
  fillRect(61, -127, 63, -123, 'cobble', 0, 'Caravan Rest Oasis');

  // Raider Camp 2 — Scorched Ridge Camp (off Terrace 2, west of oasis)
  fillRect(13, -126, 19, -118, 'dirt', 0, 'Scorched Ridge Camp');
  setTile(16, -121, 'wall', 0, 'Campfire Ring');

  // Ruined Watchtower 2 — North Gorge Watchtower (off Terrace 3)
  fillRect(25, -168, 31, -159, 'sandstone', 0, 'North Gorge Watchtower');
  setTile(26, -160, 'wall', 1, 'Ruined Watchtower');
  setTile(30, -160, 'wall', 1, 'Ruined Watchtower');
  // Caravan Wreck 2 — Sunken Spice Caravan (north of Terrace 3)
  fillRect(154, -178, 159, -172, 'sandstone', 0, 'Sunken Spice Caravan');
  // Side Cave 2 Approach — Nomad's Smuggler Den
  fillRect(-36, -168, -32, -161, 'dirt', 0, 'Smuggler Den Approach');

  // 16B-3. Extra Scenic Walkable Routes to Egypt (preserving shortest-path BFS & city isolation!)
  // Extra Route 1: Nile Reed & Wetland Bank Trail (East-flank alternate alongside East Canyon & North-Central Pass)
  fillRect(242, -81, 258, -79, 'sandstone', 0, 'Nile Wetland Trail');
  fillRect(256, -129, 258, -79, 'dirt', 0, 'Nile Wetland Trail');
  fillRect(242, -129, 258, -127, 'sandstone', 0, 'Nile Wetland Trail');
  fillRect(250, -118, 255, -90, 'grass', 0, 'Nile Reed Marsh');
  fillRect(251, -110, 254, -98, 'water', 0, 'Nile Marsh Pool');
  setTile(249, -104, 'tree', 0, 'Marsh Palm');
  setTile(259, -102, 'tree', 0, 'Marsh Palm');
  // Upper Wetland Loop (branches off High Plateau tx:191 -> tx:223 -> Nile Approach tx:191)
  fillRect(192, -171, 224, -169, 'sandstone', 0, 'Upper Nile Wetland Trail');
  fillRect(222, -199, 224, -169, 'dirt', 0, 'Upper Nile Wetland Trail');
  fillRect(192, -199, 224, -197, 'sandstone', 0, 'Upper Nile Wetland Trail');
  fillRect(225, -190, 229, -178, 'grass', 0, 'Papyrus Shallows');
  fillRect(226, -186, 228, -182, 'water', 0, 'Papyrus Pool');

  // Extra Route 2: Red Sandstone Canyon Pass (West-flank mountain switchback alongside West Canyon & Terrace 1)
  fillRect(-61, -129, -43, -127, 'sandstone', 0, 'Red Canyon Pass');
  fillRect(-61, -171, -59, -127, 'dirt', 0, 'Red Canyon Pass');
  fillRect(-61, -171, -43, -169, 'sandstone', 0, 'Red Canyon Pass');
  fillRect(-56, -158, -51, -152, 'wall', 1, 'Canyon Arch Butte');
  fillRect(-56, -142, -51, -138, 'wall', 1, 'Canyon Arch Butte');
  // South Canyon Switchback Loop (branches off Terrace 1 tx:21 West -> -23 -> back to tx:17)
  fillRect(-23, -81, 21, -79, 'sandstone', 0, 'South Canyon Switchback');
  fillRect(-24, -99, -22, -79, 'dirt', 0, 'South Canyon Switchback');
  fillRect(-24, -99, 18, -97, 'sandstone', 0, 'South Canyon Switchback');
  fillRect(16, -99, 18, -81, 'dirt', 0, 'South Canyon Switchback');
  fillRect(-14, -92, -6, -86, 'wall', 1, 'Redrock Spire');
  fillRect(4, -92, 10, -86, 'wall', 1, 'Redrock Spire');

  // 16C. BIG SAFE CITY "EGYPT" (tx: 26..118, tz: -268..-206; world x: 52..238, z: -536..-412)
  // Nile River Harbor Basin along the northern front of Egypt
  fillRect(2, -277, 144, -269, 'water', 0, 'Nile River');
  fillRect(2, -268, 25, -264, 'grass', 0, 'Nile Bank');
  fillRect(119, -268, 144, -264, 'grass', 0, 'Nile Bank');
  // Stage 2: Twin arched stone Nile bridges (west & east of Egypt) + narrow northern promenade bank
  fillRect(14, -277, 128, -276, 'sandstone', 0, 'North Nile Promenade');
  fillRect(16, -276, 20, -268, 'cobble', 0, 'Nile West Bridge');
  fillRect(122, -276, 126, -268, 'cobble', 0, 'Nile East Bridge');
  // Egypt City Sandstone Foundation Plaza (Protection Zone)
  fillRect(26, -268, 118, -206, 'sandstone', 0, 'Egypt');

  // Grand City Perimeter Walls with South, West, East, and North Harbor Gates
  for (let tx = 26; tx <= 118; tx++) {
    const southGate = tx >= 66 && tx <= 70;
    const northHarborOpen = tx >= 46 && tx <= 88;
    if (!southGate) setTile(tx, -206, 'wall', 0, 'Egypt Wall');
    if (!northHarborOpen) setTile(tx, -268, 'wall', 0, 'Egypt Wall');
  }
  for (let tz = -268; tz <= -206; tz++) {
    const sideGate = tz >= -241 && tz <= -238;
    if (!sideGate) {
      setTile(26, tz, 'wall', 0, 'Egypt Wall');
      setTile(118, tz, 'wall', 0, 'Egypt Wall');
    }
  }
  // Bastion corner towers
  fillRect(26, -208, 28, -206, 'wall', 1, 'Egypt Bastion');
  fillRect(116, -208, 118, -206, 'wall', 1, 'Egypt Bastion');
  fillRect(26, -268, 28, -266, 'wall', 1, 'Egypt Bastion');
  fillRect(116, -268, 118, -266, 'wall', 1, 'Egypt Bastion');

  // Grand Avenue (N-S), Cross Avenue (E-W), North Temple Boulevard & South Mosaic Streets
  fillRect(66, -268, 70, -206, 'cobble', 0, 'Grand Sun Avenue');
  fillRect(27, -242, 117, -238, 'cobble', 0, 'Nile Cross Avenue');
  fillRect(28, -258, 116, -257, 'cobble', 0, 'North Temple Avenue');
  fillRect(28, -222, 65, -218, 'cobble', 0, 'South Artisan Street');
  fillRect(71, -218, 104, -217, 'cobble', 0, 'South Bazaar Street');

  // Nile Harbor Quay, Pharos Lighthouse Mole & Wooden Piers jutting north into the Nile River
  fillRect(50, -268, 88, -259, 'cobble', 0, 'Nile Harbor');
  fillRect(46, -274, 51, -268, 'cobble', 0, 'Pharos Lighthouse Pier');
  fillRect(47, -274, 48, -273, 'wall', 1, 'Pharos Lighthouse');
  fillRect(54, -274, 60, -268, 'floor_wood', 0, 'Nile West Pier');
  fillRect(76, -274, 82, -268, 'floor_wood', 0, 'Nile East Pier');
  fillRect(65, -272, 71, -268, 'floor_wood', 0, 'Royal Harbor Quay');

  // 1. Royal Pharaoh's Palace (center-north, elevated terrace)
  buildWalledRoom(58, -256, 78, -244, 'south', 1, 'Royal Palace', 0, 'sandstone');
  setTile(67, -243, 'stairs', 0, 'Royal Palace');
  setTile(68, -243, 'stairs', 0, 'Royal Palace');

  // 2. Grand Temple of the Sun (west-north, respawn anchor)
  buildWalledRoom(32, -256, 48, -244, 'south', 1, 'Temple of the Sun', 0, 'sandstone');
  setTile(39, -243, 'stairs', 0, 'Temple of the Sun');
  setTile(40, -243, 'stairs', 0, 'Temple of the Sun');

  // 2b. Pharaoh's Lotus Garden with Fountains (between Sun Temple & Royal Palace)
  fillRect(50, -256, 56, -244, 'grass', 0, "Pharaoh's Lotus Garden");
  fillRect(52, -256, 54, -244, 'cobble', 0, "Pharaoh's Lotus Garden");
  setTile(51, -252, 'water', 0, 'Lotus Garden Fountain');
  setTile(55, -248, 'water', 0, 'Lotus Garden Fountain');

  // 2c. Anubis Temple & West Obelisk Square (Northwest Quarter)
  buildWalledRoom(31, -267, 41, -259, 'east', 1, 'Temple of Anubis', 0, 'sandstone');
  setTile(42, -264, 'stairs', 0, 'Temple of Anubis');
  setTile(42, -263, 'stairs', 0, 'Temple of Anubis');
  fillRect(43, -267, 49, -259, 'cobble', 0, 'West Obelisk Square');

  // 2d. Isis Temple & Grand Library of Khem (Northeast Quarter)
  buildWalledRoom(90, -267, 100, -259, 'south', 1, 'Temple of Isis', 0, 'sandstone');
  setTile(95, -258, 'stairs', 0, 'Temple of Isis');
  setTile(96, -258, 'stairs', 0, 'Temple of Isis');
  buildWalledRoom(103, -267, 113, -259, 'south', 0, 'Grand Library of Khem', 0, 'floor_wood');

  // 2e. Nile Harborfront Courtyard Villas
  buildWalledRoom(51, -267, 56, -262, 'east', 0, 'Nile Harbor Villa', 0, 'sandstone');
  buildWalledRoom(82, -267, 88, -262, 'west', 0, 'Harbor Master House', 0, 'sandstone');

  // 3. Egypt Royal Depot
  buildWalledRoom(32, -234, 44, -222, 'north', 0, 'Egypt Depot', 0, 'floor_wood');

  // 4. Egypt Royal Bank
  buildWalledRoom(48, -234, 58, -222, 'north', 0, 'Egypt Bank', 0, 'sandstone');

  // 4b. Order of the Golden Scarab Guild Hall (facing Grand Sun Avenue)
  buildWalledRoom(60, -233, 65, -223, 'east', 0, 'Scarab Guild Hall', 0, 'sandstone');

  // 5. Grand Market Square & Bazaar (open sandstone plaza + fountain + obelisk)
  fillRect(74, -234, 98, -219, 'cobble', 0, 'Egypt Market Square');
  fillRect(85, -227, 86, -226, 'water', 0, 'Lotus Fountain');
  setTile(85, -232, 'wall', 0, 'Bazaar Obelisk');

  // 6. Weapon & Armory Shop
  buildWalledRoom(84, -256, 96, -246, 'south', 0, 'Egypt Armory', 0, 'floor_wood');

  // 7. Magic & Alchemy Shop
  buildWalledRoom(100, -256, 112, -246, 'south', 0, 'Egypt Magic Shop', 0, 'sandstone');

  // 8. Food & Provision Shop
  buildWalledRoom(102, -234, 112, -224, 'west', 0, 'Egypt Bakery', 0, 'floor_wood');

  // 8b. Grand Sun Coliseum / Arena (Southeast Quarter)
  buildWalledRoom(105, -222, 116, -208, 'west', 0, 'Grand Sun Coliseum', 0, 'sandstone');
  fillRect(108, -218, 113, -212, 'sandstone', 0, 'Coliseum Sand Ring');

  // 9. Six Residential Courtyard Houses
  buildWalledRoom(32, -217, 39, -210, 'north', 0, 'Egypt Residence', 0, 'sandstone');
  buildWalledRoom(43, -217, 50, -210, 'north', 0, 'Egypt Residence', 0, 'sandstone');
  buildWalledRoom(54, -217, 61, -210, 'north', 0, 'Egypt Residence', 0, 'sandstone');
  buildWalledRoom(75, -216, 82, -210, 'north', 0, 'Egypt Residence', 0, 'sandstone');
  buildWalledRoom(86, -216, 93, -210, 'north', 0, 'Egypt Residence', 0, 'sandstone');
  buildWalledRoom(97, -216, 104, -210, 'north', 0, 'Egypt Residence', 0, 'sandstone');

  // Scenic Palm Trees along Egypt avenues & harbor (never blocking doors or roads)
  const egyptPalms: [number, number][] = [
    [64, -212], [72, -212], [64, -220], [72, -220], [64, -234], [72, -234],
    [52, -261], [85, -261], [30, -260], [114, -260], [30, -240], [114, -240],
    [51, -246], [55, -254], [29, -249], [114, -249], [100, -236],
  ];
  for (const [px, pz] of egyptPalms) {
    setTile(px, pz, 'tree', 0, 'Egypt Palm');
  }

  // 17. THE IRONFIST GIANT CAMP (Additive Outdoor Surface Highlands East of Darkwood Forest)
  applyIronfistCamp({
    setTile,
    fillRect,
    carveCorridor,
  });

  // 18. PREMIUM ICE CONTINENT (Frozen Harbor, Glacial Ridge, Frostwood, Citadel, Frost Sanctum)
  applyIceContinentSurface({
    setTile,
    fillRect,
    carveCorridor,
    buildWalledRoom,
  });

  // 19. FIVE PREMIUM CITIES & MASSIVE WORLD EXPANSION (Aurelion, Sylvaris, Azrakar, Frosthaven, Dreadmoor)
  applyFiveCitiesSurface({
    setTile,
    fillRect,
    carveCorridor,
    buildWalledRoom,
  });
}

function buildUndergroundFloors() {
  // Initialize all 3 underground floors (-1, -2, -3) filled with solid cave rock wall
  for (const f of [-1, -2, -3] as const) {
    fillRectOn(f, GRID_MIN_TX, GRID_MIN_TZ, GRID_MAX_TX, GRID_MAX_TZ, 'wall', 0, 'Solid Bedrock');
  }

  // ============================================================================
  // 1. GOBLIN & TROLL TUNNELS (tx 16..34, tz -20..-3) on Floor -1 & -2
  // ============================================================================
  const net1 = 'Goblin & Troll Tunnels';
  // Floor -1
  fillRectOn(-1, 17, -10, 23, -4, 'dirt', 0, net1);
  carveCorridor(-1, 22, -7, 30, -11, 'dirt', net1, 2);
  fillRectOn(-1, 27, -18, 33, -10, 'dirt', 0, net1);
  // Secret alcove behind rock pillar
  carveCorridor(-1, 18, -16, 22, -11, 'dirt', `${net1} (Secret Cache)`, 1);
  fillRectOn(-1, 16, -18, 20, -14, 'cobble', 0, `${net1} (Secret Cache)`);
  addStairLink({
    id: 'goblin_entry',
    upperFloor: 0,
    lowerFloor: -1,
    tx: 19,
    tz: -7,
    exitOffsetTx: 1,
    exitOffsetTz: 0,
    label: 'Goblin Tunnel Shaft',
    caveNetwork: net1,
  });

  // Floor -2 (Troll Den + Chieftain)
  fillRectOn(-2, 26, -18, 33, -10, 'dirt', 0, net1);
  carveCorridor(-2, 20, -16, 27, -14, 'dirt', net1, 2);
  fillRectOn(-2, 16, -18, 22, -10, 'basalt', 0, 'Troll Chieftain Hall');
  addStairLink({
    id: 'goblin_f1_f2',
    upperFloor: -1,
    lowerFloor: -2,
    tx: 30,
    tz: -14,
    exitOffsetTx: -1,
    exitOffsetTz: 0,
    label: 'Troll Chieftain Descent',
    caveNetwork: net1,
  });

  // ============================================================================
  // 2. ORC UNDERGROUND FORTRESS (tx -17..17, tz -44..-25) on Floor -1, -2, -3
  // ============================================================================
  const net2 = 'Orc Underground Fortress';
  // Floor -1
  fillRectOn(-1, -8, -42, 8, -34, 'cobble', 0, net2);
  fillRectOn(-1, -16, -33, -9, -26, 'dirt', 0, net2);
  fillRectOn(-1, 9, -33, 16, -26, 'dirt', 0, net2);
  carveCorridor(-1, -12, -34, -4, -34, 'cobble', net2, 2);
  carveCorridor(-1, 4, -34, 12, -34, 'cobble', net2, 2);
  setTileOn(-1, -2, -38, 'wall', 0, net2);
  setTileOn(-1, 2, -38, 'wall', 0, net2);
  addStairLink({
    id: 'orc_entry',
    upperFloor: 0,
    lowerFloor: -1,
    tx: 0,
    tz: -38,
    exitOffsetTx: 0,
    exitOffsetTz: 1,
    label: 'Ironjaw Fortress Stairwell',
    caveNetwork: net2,
  });

  // Floor -2
  fillRectOn(-2, -15, -43, 15, -26, 'dirt', 0, net2);
  fillRectOn(-2, -6, -38, 6, -30, 'wall', 0, net2); // central pillar forcing tactical corridor flank
  fillRectOn(-2, -2, -43, 2, -39, 'cobble', 0, 'Orc Barracks');
  addStairLink({
    id: 'orc_f1_f2',
    upperFloor: -1,
    lowerFloor: -2,
    tx: 13,
    tz: -29,
    exitOffsetTx: -1,
    exitOffsetTz: 0,
    label: 'Orc Barracks Descent',
    caveNetwork: net2,
  });

  // Floor -3 (Warlord Throne + Secret Armory)
  fillRectOn(-3, -13, -43, 13, -27, 'basalt', 0, 'Orc Warlord Vault');
  fillRectOn(-3, -5, -41, 5, -35, 'cobble', 1, 'Warlord Dais');
  setTileOn(-3, 0, -34, 'stairs', 0, 'Warlord Dais');
  // Secret treasury chamber behind north-west fissure
  fillRectOn(-3, -17, -43, -14, -39, 'cobble', 0, 'Orc Secret Treasury');
  setTileOn(-3, -14, -41, 'dirt', 0, 'Orc Secret Treasury');
  addStairLink({
    id: 'orc_f2_f3',
    upperFloor: -2,
    lowerFloor: -3,
    tx: -11,
    tz: -30,
    exitOffsetTx: 1,
    exitOffsetTz: 0,
    label: 'Warlord Sanctum Stair',
    caveNetwork: net2,
  });

  // ============================================================================
  // 3. SPIDER & POISONOUS CAVES (tx 24..44, tz -44..-24) on Floor -1, -2, -3
  // ============================================================================
  const net3 = 'Venomfang Spider Caves';
  // Floor -1
  fillRectOn(-1, 27, -38, 42, -26, 'dirt', 0, net3);
  fillRectOn(-1, 35, -35, 38, -31, 'water', -1, 'Venom Pool');
  addStairLink({
    id: 'spider_entry',
    upperFloor: 0,
    lowerFloor: -1,
    tx: 33,
    tz: -31,
    exitOffsetTx: -1,
    exitOffsetTz: 0,
    label: 'Venomfang Burrow',
    caveNetwork: net3,
  });

  // Floor -2
  fillRectOn(-2, 25, -43, 43, -25, 'dirt', 0, net3);
  fillRectOn(-2, 31, -39, 37, -31, 'wall', 0, net3);
  carveCorridor(-2, 26, -35, 30, -35, 'dirt', net3, 2);
  addStairLink({
    id: 'spider_f1_f2',
    upperFloor: -1,
    lowerFloor: -2,
    tx: 40,
    tz: -28,
    exitOffsetTx: -1,
    exitOffsetTz: 0,
    label: 'Brood Tunnels',
    caveNetwork: net3,
  });

  // Floor -3 (Broodmother Hive)
  fillRectOn(-3, 26, -43, 42, -26, 'dirt', 0, 'Vileweb Deep Hive');
  fillRectOn(-3, 30, -38, 38, -30, 'water', -1, 'Acid Pit');
  fillRectOn(-3, 32, -36, 36, -32, 'dirt', 0, 'Broodmother Nest');
  carveCorridor(-3, 28, -34, 32, -34, 'floor_wood', 'Webbed Bridge', 2);
  addStairLink({
    id: 'spider_f2_f3',
    upperFloor: -2,
    lowerFloor: -3,
    tx: 27,
    tz: -41,
    exitOffsetTx: 1,
    exitOffsetTz: 0,
    label: 'Broodmother Pit',
    caveNetwork: net3,
  });

  // ============================================================================
  // 4. MINOTAUR UNDERGROUND LABYRINTH (tx 20..42, tz 3..21) on Floor -1, -2, -3
  // ============================================================================
  const net4 = 'Minotaur Labyrinth';
  // Floor -1
  fillRectOn(-1, 22, 4, 40, 19, 'sandstone', 0, net4);
  fillRectOn(-1, 26, 6, 28, 15, 'wall', 0, net4);
  fillRectOn(-1, 32, 8, 34, 17, 'wall', 0, net4);
  addStairLink({
    id: 'mino_entry',
    upperFloor: 0,
    lowerFloor: -1,
    tx: 23,
    tz: 12,
    exitOffsetTx: 1,
    exitOffsetTz: 0,
    label: 'Minotaur Labyrinth Shaft',
    caveNetwork: net4,
  });

  // Floor -2
  fillRectOn(-2, 21, 3, 41, 20, 'sandstone', 0, net4);
  fillRectOn(-2, 25, 7, 37, 9, 'wall', 0, net4);
  fillRectOn(-2, 25, 13, 37, 15, 'wall', 0, net4);
  setTileOn(-2, 31, 8, 'sandstone', 0, net4);
  setTileOn(-2, 31, 14, 'sandstone', 0, net4);
  addStairLink({
    id: 'mino_f1_f2',
    upperFloor: -1,
    lowerFloor: -2,
    tx: 38,
    tz: 17,
    exitOffsetTx: -1,
    exitOffsetTz: 0,
    label: 'Minotaur Barracks',
    caveNetwork: net4,
  });

  // Floor -3 (Minotaur Mage & Overlord Citadel + Secret Vault)
  fillRectOn(-3, 22, 4, 41, 19, 'cobble', 0, 'Minotaur Overlord Hall');
  fillRectOn(-3, 36, 4, 41, 8, 'sandstone', 0, 'Minotaur Secret Vault');
  setTileOn(-3, 36, 6, 'cobble', 0, 'Minotaur Secret Vault');
  addStairLink({
    id: 'mino_f2_f3',
    upperFloor: -2,
    lowerFloor: -3,
    tx: 23,
    tz: 5,
    exitOffsetTx: 1,
    exitOffsetTz: 0,
    label: 'Overlord Sanctum',
    caveNetwork: net4,
  });

  // ============================================================================
  // 5. UNDEAD CRYPTS & VAMPIRE TOMBS (tx -44..-24, tz -18..40) on Floor -1, -2, -3
  // ============================================================================
  const net5 = 'Undead Crypts & Vampire Tombs';
  // Floor -1
  fillRectOn(-1, -43, -14, -25, 14, 'sandstone', 0, net5);
  fillRectOn(-1, -38, -8, -36, -4, 'wall', 0, net5);
  fillRectOn(-1, -38, 4, -36, 8, 'wall', 0, net5);
  addStairLink({
    id: 'undead_entry',
    upperFloor: 0,
    lowerFloor: -1,
    tx: -39,
    tz: 0,
    exitOffsetTx: 1,
    exitOffsetTz: 0,
    label: 'Necropolis Crypt Entrance',
    caveNetwork: net5,
  });

  // Floor -2 (Catacomb Passage extending south under Cursed Catacombs)
  fillRectOn(-2, -43, -12, -25, 36, 'sandstone', 0, net5);
  fillRectOn(-2, -40, 16, -28, 22, 'wall', 0, net5);
  carveCorridor(-2, -34, 15, -34, 23, 'cobble', net5, 2);
  addStairLink({
    id: 'undead_f1_f2',
    upperFloor: -1,
    lowerFloor: -2,
    tx: -28,
    tz: 12,
    exitOffsetTx: -1,
    exitOffsetTz: 0,
    label: 'Sunken Catacombs',
    caveNetwork: net5,
  });

  // Floor -3 (Vampire Crimson Tomb)
  fillRectOn(-3, -43, 22, -25, 42, 'cobble', 0, 'Crimson Vampire Tomb');
  fillRectOn(-3, -38, 28, -30, 36, 'basalt', 1, 'Vampire Altar');
  setTileOn(-3, -34, 27, 'stairs', 0, 'Vampire Altar');
  addStairLink({
    id: 'undead_f2_f3',
    upperFloor: -2,
    lowerFloor: -3,
    tx: -40,
    tz: 34,
    exitOffsetTx: 1,
    exitOffsetTz: 0,
    label: 'Vampire Tomb Descent',
    caveNetwork: net5,
  });

  // ============================================================================
  // 6. DRAGON LAIRS (tx -20..20, tz 24..44) on Floor -1, -2, -3
  // ============================================================================
  const net6 = 'Dragon Lairs';
  // Floor -1
  fillRectOn(-1, -16, 26, 16, 42, 'basalt', 0, net6);
  fillRectOn(-1, -8, 32, 8, 35, 'water', -1, 'Lava Pool');
  addStairLink({
    id: 'dragon_entry',
    upperFloor: 0,
    lowerFloor: -1,
    tx: 0,
    tz: 39,
    exitOffsetTx: 0,
    exitOffsetTz: -1,
    label: 'Embercrag Dragon Lair',
    caveNetwork: net6,
  });

  // Floor -2
  fillRectOn(-2, -18, 25, 18, 43, 'basalt', 0, net6);
  fillRectOn(-2, -12, 30, -8, 38, 'wall', 0, net6);
  fillRectOn(-2, 8, 30, 12, 38, 'wall', 0, net6);
  addStairLink({
    id: 'dragon_f1_f2',
    upperFloor: -1,
    lowerFloor: -2,
    tx: -14,
    tz: 28,
    exitOffsetTx: 1,
    exitOffsetTz: 0,
    label: 'Magma Wyrm Cavern',
    caveNetwork: net6,
  });

  // Floor -3 (Elder Dragon Hoard)
  fillRectOn(-3, -16, 26, 16, 43, 'basalt', 0, 'Elder Dragon Hoard');
  fillRectOn(-3, -5, 34, 5, 40, 'cobble', 1, 'Dragon Hoard Dais');
  setTileOn(-3, 0, 33, 'stairs', 0, 'Dragon Hoard Dais');
  addStairLink({
    id: 'dragon_f2_f3',
    upperFloor: -2,
    lowerFloor: -3,
    tx: 15,
    tz: 40,
    exitOffsetTx: -1,
    exitOffsetTz: 0,
    label: 'Ancient Dragon Sanctum',
    caveNetwork: net6,
  });

  // ============================================================================
  // 7. ANCIENT MAGICAL RUINS (tx -44..-24, tz -44..-24) on Floor -1 & -2
  // ============================================================================
  const net7 = 'Ancient Magical Ruins';
  // Floor -1
  fillRectOn(-1, -43, -43, -25, -25, 'cobble', 0, net7);
  fillRectOn(-1, -39, -39, -37, -31, 'wall', 0, net7);
  fillRectOn(-1, -31, -39, -29, -31, 'wall', 0, net7);
  addStairLink({
    id: 'arcane_entry',
    upperFloor: 0,
    lowerFloor: -1,
    tx: -35,
    tz: -37,
    exitOffsetTx: 0,
    exitOffsetTz: 1,
    label: 'Arcane Vault Stairwell',
    caveNetwork: net7,
  });

  // Floor -2 (Spellweaver Sanctum + Hidden Astral Library)
  fillRectOn(-2, -43, -43, -25, -25, 'cobble', 0, 'Arcane Archive');
  fillRectOn(-2, -43, -43, -39, -38, 'sandstone', 0, 'Hidden Astral Library');
  setTileOn(-2, -39, -40, 'cobble', 0, 'Hidden Astral Library');
  addStairLink({
    id: 'arcane_f1_f2',
    upperFloor: -1,
    lowerFloor: -2,
    tx: -27,
    tz: -27,
    exitOffsetTx: -1,
    exitOffsetTz: 0,
    label: 'Spellweaver Archive',
    caveNetwork: net7,
  });

  // ============================================================================
  // 8. DEEP DEMON CAVES (tx 24..44, tz 24..44) on Floor -1, -2, -3
  // ============================================================================
  const net8 = 'Deep Demon Caves';
  // Floor -1
  fillRectOn(-1, 25, 25, 43, 43, 'basalt', 0, net8);
  fillRectOn(-1, 31, 30, 34, 38, 'water', -1, 'Brimstone Fissure');
  addStairLink({
    id: 'demon_entry',
    upperFloor: 0,
    lowerFloor: -1,
    tx: 37,
    tz: 38,
    exitOffsetTx: 0,
    exitOffsetTz: -1,
    label: 'Infernal Pit Stair',
    caveNetwork: net8,
  });

  // Floor -2
  fillRectOn(-2, 24, 24, 44, 44, 'basalt', 0, net8);
  fillRectOn(-2, 30, 29, 38, 37, 'wall', 0, net8);
  carveCorridor(-2, 34, 25, 34, 42, 'basalt', net8, 2);
  addStairLink({
    id: 'demon_f1_f2',
    upperFloor: -1,
    lowerFloor: -2,
    tx: 27,
    tz: 27,
    exitOffsetTx: 1,
    exitOffsetTz: 0,
    label: 'Hellhound Chasm',
    caveNetwork: net8,
  });

  // Floor -3 (Demon Overlord Throne)
  fillRectOn(-3, 25, 25, 43, 43, 'basalt', 0, 'Abyssal Demon Throne');
  fillRectOn(-3, 31, 31, 37, 37, 'cobble', 1, 'Demon Overlord Altar');
  setTileOn(-3, 34, 30, 'stairs', 0, 'Demon Overlord Altar');
  addStairLink({
    id: 'demon_f2_f3',
    upperFloor: -2,
    lowerFloor: -3,
    tx: 41,
    tz: 41,
    exitOffsetTx: -1,
    exitOffsetTz: 0,
    label: 'Demon Throne Descent',
    caveNetwork: net8,
  });

  // ============================================================================
  // 9. COASTAL SEA CAVES (tx 106..138, tz -36..18) on Floor -1 & -2 (Port Solis)
  // ============================================================================
  const net9 = 'Coastal Sea Caves';
  // Floor -1 (connects Coral Shores down to Sunken Smuggler Grotto and out under Corsair Cove)
  fillRectOn(-1, 108, -34, 124, -18, 'sandstone', 0, net9);
  carveCorridor(-1, 114, -18, 114, 14, 'sandstone', net9, 3);
  fillRectOn(-1, 110, 4, 126, 16, 'dirt', 0, 'Smuggler Cavern');
  addStairLink({
    id: 'coastal_entry_north',
    upperFloor: 0,
    lowerFloor: -1,
    tx: 112,
    tz: -28,
    exitOffsetTx: 0,
    exitOffsetTz: 1,
    label: 'Coral Grotto Entrance',
    caveNetwork: net9,
  });
  addStairLink({
    id: 'coastal_entry_south',
    upperFloor: 0,
    lowerFloor: -1,
    tx: 116,
    tz: 9,
    exitOffsetTx: 1,
    exitOffsetTz: 0,
    label: 'Corsair Smuggler Tunnel',
    caveNetwork: net9,
  });

  // Floor -2 (Deep Reef Vault)
  fillRectOn(-2, 109, -12, 134, 18, 'basalt', 0, 'Deep Reef Vault');
  fillRectOn(-2, 122, -4, 128, 6, 'water', -1, 'Tidal Abyss');
  addStairLink({
    id: 'coastal_f1_f2',
    upperFloor: -1,
    lowerFloor: -2,
    tx: 121,
    tz: 12,
    exitOffsetTx: -1,
    exitOffsetTz: 0,
    label: 'Deep Reef Vault Stair',
    caveNetwork: net9,
  });

  // ============================================================================
  // 10. STAGE 1 NORTH DESERT & EGYPT HIDDEN CHAMBERS (Floor -1)
  // ============================================================================
  // 10A. Wadi Oasis Tomb (entered by SHOVEL at surface 96, -133; return via ROPE or stair)
  const net10 = 'Wadi Oasis Tomb';
  fillRectOn(-1, 91, -138, 101, -128, 'sandstone', 0, net10);
  fillRectOn(-1, 93, -131, 94, -130, 'wall', 0, net10);
  fillRectOn(-1, 98, -136, 99, -135, 'wall', 0, net10);
  // Stair fallback tucked in corner so players never get soft-locked without a rope
  addStairLink({
    id: 'wadi_tomb_escape',
    upperFloor: 0,
    lowerFloor: -1,
    tx: 100,
    tz: -129,
    exitOffsetTx: -1,
    exitOffsetTz: 0,
    label: 'Wadi Tomb Crawlout',
    caveNetwork: net10,
  });

  // 10B. Mirage Pillar Shaft (entered by SHOVEL at surface 32, -165; return via ROPE or stair)
  const net11 = 'Mirage Pillar Shaft';
  fillRectOn(-1, 28, -169, 36, -161, 'sandstone', 0, net11);
  addStairLink({
    id: 'mirage_shaft_escape',
    upperFloor: 0,
    lowerFloor: -1,
    tx: 35,
    tz: -162,
    exitOffsetTx: -1,
    exitOffsetTz: 0,
    label: 'Mirage Shaft Steps',
    caveNetwork: net11,
  });

  // 10C. Egypt Palace Crypt (entered by stair inside Royal Palace 60, -250; holds a secret wall chest)
  const net12 = 'Egypt Palace Crypt';
  fillRectOn(-1, 58, -256, 78, -246, 'sandstone', 0, net12);
  // Sealed treasure room behind east secret wall at (72, -251)
  fillRectOn(-1, 72, -256, 72, -246, 'wall', 0, 'Royal Crypt Wall');
  fillRectOn(-1, 73, -254, 77, -248, 'cobble', 0, 'Secret Pharaoh Vault');
  addStairLink({
    id: 'egypt_palace_crypt',
    upperFloor: 0,
    lowerFloor: -1,
    tx: 60,
    tz: -250,
    exitOffsetTx: 1,
    exitOffsetTz: 0,
    label: 'Royal Palace Crypt',
    caveNetwork: net12,
  });

  // 10D. Hidden Chamber of Anubis (beneath Anubis Temple 39, -265)
  const netAnubisVault = 'Chamber of Anubis';
  fillRectOn(-1, 30, -267, 42, -259, 'basalt', 0, netAnubisVault);
  fillRectOn(-1, 34, -267, 34, -259, 'wall', 0, 'Anubis Crypt Wall');
  fillRectOn(-1, 30, -266, 33, -260, 'cobble', 0, 'Anubis Reliquary Chamber');
  addStairLink({
    id: 'anubis_temple_crypt',
    upperFloor: 0,
    lowerFloor: -1,
    tx: 39,
    tz: -265,
    exitOffsetTx: -1,
    exitOffsetTz: 0,
    label: 'Anubis Temple Crypt',
    caveNetwork: netAnubisVault,
  });

  // 10E. Sunken Archive of Khem (beneath Grand Library 104, -261)
  const netLibraryArchive = 'Sunken Archive of Khem';
  fillRectOn(-1, 102, -267, 114, -259, 'floor_wood', 0, netLibraryArchive);
  fillRectOn(-1, 109, -267, 109, -259, 'wall', 0, 'Archive Bookcase Wall');
  fillRectOn(-1, 110, -266, 113, -260, 'cobble', 0, 'Lost Scrolls Vault');
  addStairLink({
    id: 'library_archive_stairs',
    upperFloor: 0,
    lowerFloor: -1,
    tx: 104,
    tz: -261,
    exitOffsetTx: 1,
    exitOffsetTz: 0,
    label: 'Sunken Archive Stairs',
    caveNetwork: netLibraryArchive,
  });

  // 10F. Coliseum Champion Vault (beneath Grand Sun Coliseum 114, -220)
  const netColiseumVault = 'Coliseum Champion Vault';
  fillRectOn(-1, 105, -222, 116, -208, 'basalt', 0, netColiseumVault);
  fillRectOn(-1, 105, -213, 116, -213, 'wall', 0, 'Arena Vault Wall');
  fillRectOn(-1, 106, -212, 115, -209, 'cobble', 0, 'Champion Golden Vault');
  addStairLink({
    id: 'coliseum_vault_stairs',
    upperFloor: 0,
    lowerFloor: -1,
    tx: 114,
    tz: -220,
    exitOffsetTx: -1,
    exitOffsetTz: 0,
    label: 'Coliseum Vault Steps',
    caveNetwork: netColiseumVault,
  });

  // 10G. Part 3 Side Cave 1 — Viper's Crevice (beneath Southern Pass tx:52, tz:-74)
  const netRoadSouth = "Viper's Crevice";
  fillRectOn(-1, 47, -76, 57, -68, 'dirt', 0, netRoadSouth);
  fillRectOn(-1, 50, -72, 51, -71, 'wall', 0, netRoadSouth);
  addStairLink({
    id: 'road_cave_south',
    upperFloor: 0,
    lowerFloor: -1,
    tx: 52,
    tz: -74,
    exitOffsetTx: 1,
    exitOffsetTz: 0,
    label: "Viper's Crevice Steps",
    caveNetwork: netRoadSouth,
  });

  // 10H. Part 3 Side Cave 2 — Nomad's Smuggler Den (beneath West Plateau tx:-34, tz:-162)
  const netRoadNorth = "Nomad's Smuggler Den";
  fillRectOn(-1, -39, -166, -29, -158, 'sandstone', 0, netRoadNorth);
  fillRectOn(-1, -35, -160, -34, -159, 'wall', 0, netRoadNorth);
  addStairLink({
    id: 'road_cave_north',
    upperFloor: 0,
    lowerFloor: -1,
    tx: -34,
    tz: -162,
    exitOffsetTx: 1,
    exitOffsetTz: 0,
    label: 'Smuggler Den Steps',
    caveNetwork: netRoadNorth,
  });

  // 10I. Extra Route 3: Under-Dune Crystal Tunnel (Continuous Floor -1 passage from Southern Dune Trail to Egypt South Approach)
  const netCrystalTunnel = 'Under-Dune Crystal Tunnel';
  fillRectOn(-1, 40, -198, 44, -79, 'sandstone', 0, netCrystalTunnel);
  // Amber Geode Gallery mid-chamber 1
  fillRectOn(-1, 38, -118, 48, -108, 'basalt', 0, `${netCrystalTunnel} — Geode Gallery`);
  fillRectOn(-1, 45, -114, 46, -112, 'wall', 0, 'Crystal Pillar');
  // Buried Wayfarer Shrine mid-chamber 2
  fillRectOn(-1, 38, -156, 48, -146, 'sandstone', 0, `${netCrystalTunnel} — Wayfarer Shrine`);
  fillRectOn(-1, 45, -152, 46, -150, 'wall', 0, 'Shrine Obelisk');
  // Northern underground avenue linking directly beneath Egypt South Approach
  fillRectOn(-1, 40, -200, 78, -194, 'sandstone', 0, `${netCrystalTunnel} — Egypt Gate Approach`);
  addStairLink({
    id: 'egypt_crystal_tunnel_south',
    upperFloor: 0,
    lowerFloor: -1,
    tx: 42,
    tz: -80,
    exitOffsetTx: 0,
    exitOffsetTz: -1,
    label: 'Under-Dune Tunnel Stairs',
    caveNetwork: netCrystalTunnel,
  });
  addStairLink({
    id: 'egypt_crystal_tunnel_north',
    upperFloor: 0,
    lowerFloor: -1,
    tx: 76,
    tz: -198,
    exitOffsetTx: 0,
    exitOffsetTz: 1,
    label: 'Egypt Gate Tunnel Ladder',
    caveNetwork: netCrystalTunnel,
  });

  // ============================================================================
  // 11. STAGE 3: 8 LARGE MULTI-FLOOR DESERT CAVE NETWORKS (Floors -1 to -3)
  // ============================================================================
  // 11A. Sunken Scarab Warren (F-1..F-2, tx 64..92, tz -102..-82)
  const netScarab = 'Sunken Scarab Warren';
  fillRectOn(-1, 66, -100, 90, -84, 'sandstone', 0, netScarab);
  fillRectOn(-1, 74, -96, 82, -90, 'wall', 0, netScarab);
  addStairLink({ id: 'scarab_warren_entry', upperFloor: 0, lowerFloor: -1, tx: 76, tz: -86, exitOffsetTx: 0, exitOffsetTz: 1, label: 'Scarab Warren Shaft', caveNetwork: netScarab });
  fillRectOn(-2, 65, -101, 91, -83, 'dirt', 0, `${netScarab} Depths`);
  fillRectOn(-2, 70, -98, 76, -93, 'wall', 0, netScarab);
  fillRectOn(-2, 82, -96, 88, -90, 'wall', 0, netScarab);
  // Secret loot chamber on F-2 behind secret wall at (89, -99)
  fillRectOn(-2, 85, -101, 91, -98, 'cobble', 0, 'Scarab Vault');
  fillRectOn(-2, 88, -101, 88, -98, 'wall', 0, netScarab);
  setTileOn(-2, 88, -99, 'wall', 0, 'Secret Scarab Wall');
  addStairLink({ id: 'scarab_warren_f1_f2', upperFloor: -1, lowerFloor: -2, tx: 86, tz: -86, exitOffsetTx: -1, exitOffsetTz: 0, label: 'Scarab Deep Descent', caveNetwork: netScarab });

  // 11B. Scorpion Chasm (F-1..F-2, tx 158..194, tz -102..-82)
  const netScorp = 'Scorpion Chasm';
  fillRectOn(-1, 160, -100, 192, -84, 'sandstone', 0, netScorp);
  fillRectOn(-1, 170, -96, 175, -88, 'wall', 0, netScorp);
  fillRectOn(-1, 182, -98, 186, -92, 'wall', 0, netScorp);
  addStairLink({ id: 'scorpion_chasm_entry', upperFloor: 0, lowerFloor: -1, tx: 176, tz: -86, exitOffsetTx: 0, exitOffsetTz: 1, label: 'Scorpion Chasm Entrance', caveNetwork: netScorp });
  fillRectOn(-2, 160, -101, 193, -83, 'basalt', 0, `${netScorp} Pit`);
  fillRectOn(-2, 166, -95, 188, -93, 'wall', 0, netScorp);
  fillRectOn(-2, 174, -95, 179, -93, 'basalt', 0, netScorp); // central choke bridge
  addStairLink({ id: 'scorpion_chasm_f1_f2', upperFloor: -1, lowerFloor: -2, tx: 190, tz: -98, exitOffsetTx: -1, exitOffsetTz: 0, label: 'Chasm Floor Descent', caveNetwork: netScorp });

  // 11C. Sunless Aquifer (F-1..F-2, tx -16..18, tz -146..-124)
  const netAqui = 'Sunless Aquifer';
  fillRectOn(-1, -14, -144, 16, -126, 'sandstone', 0, netAqui);
  fillRectOn(-1, -4, -138, 6, -132, 'water', 0, 'Underground Oasis Pool');
  addStairLink({ id: 'sunless_aquifer_entry', upperFloor: 0, lowerFloor: -1, tx: 2, tz: -138, exitOffsetTx: 0, exitOffsetTz: 1, label: 'Aquifer Sinkhole', caveNetwork: netAqui });
  fillRectOn(-2, -15, -145, 17, -125, 'dirt', 0, `${netAqui} Deep`);
  fillRectOn(-2, -8, -140, 10, -130, 'water', 0, 'Subterranean River');
  fillRectOn(-2, -1, -140, 2, -130, 'cobble', 0, 'Aquifer Bridge');
  addStairLink({ id: 'sunless_aquifer_f1_f2', upperFloor: -1, lowerFloor: -2, tx: -12, tz: -142, exitOffsetTx: 1, exitOffsetTz: 0, label: 'Aquifer Basin Steps', caveNetwork: netAqui });

  // 11D. Buried Treasury Labyrinth (F-1..F-3, tx 162..204, tz -146..-118)
  const netTreas = 'Buried Treasury Labyrinth';
  fillRectOn(-1, 164, -144, 202, -120, 'sandstone', 0, netTreas);
  fillRectOn(-1, 172, -140, 194, -138, 'wall', 0, netTreas);
  fillRectOn(-1, 172, -128, 194, -126, 'wall', 0, netTreas);
  addStairLink({ id: 'treasury_labyrinth_entry', upperFloor: 0, lowerFloor: -1, tx: 180, tz: -134, exitOffsetTx: 0, exitOffsetTz: 1, label: 'Treasury Ruins Stairs', caveNetwork: netTreas });
  fillRectOn(-2, 164, -144, 202, -120, 'cobble', 0, `${netTreas} Maze`);
  fillRectOn(-2, 170, -139, 174, -125, 'wall', 0, netTreas);
  fillRectOn(-2, 180, -142, 184, -130, 'wall', 0, netTreas);
  fillRectOn(-2, 190, -138, 194, -122, 'wall', 0, netTreas);
  addStairLink({ id: 'treasury_labyrinth_f1_f2', upperFloor: -1, lowerFloor: -2, tx: 198, tz: -142, exitOffsetTx: -1, exitOffsetTz: 0, label: 'Labyrinth Descent', caveNetwork: netTreas });
  fillRectOn(-3, 166, -142, 200, -122, 'cobble', 0, 'Gilded Vault Chamber');
  fillRectOn(-3, 176, -136, 188, -128, 'sandstone', 0, 'Royal Loot Room');
  addStairLink({ id: 'treasury_labyrinth_f2_f3', upperFloor: -2, lowerFloor: -3, tx: 168, tz: -124, exitOffsetTx: 1, exitOffsetTz: 0, label: 'Deep Treasury Stairs', caveNetwork: netTreas });

  // 11E. Obelisk Catacombs (F-1..F-3, tx 56..86, tz -184..-156)
  const netObelisk = 'Obelisk Catacombs';
  fillRectOn(-1, 58, -182, 84, -158, 'sandstone', 0, netObelisk);
  fillRectOn(-1, 66, -174, 76, -170, 'wall', 0, netObelisk);
  addStairLink({ id: 'obelisk_catacombs_entry', upperFloor: 0, lowerFloor: -1, tx: 70, tz: -162, exitOffsetTx: 0, exitOffsetTz: 1, label: 'Obelisk Crypt Stairs', caveNetwork: netObelisk });
  fillRectOn(-2, 58, -182, 84, -158, 'cobble', 0, `${netObelisk} Crypt`);
  fillRectOn(-2, 63, -177, 67, -163, 'wall', 0, netObelisk);
  fillRectOn(-2, 75, -177, 79, -163, 'wall', 0, netObelisk);
  addStairLink({ id: 'obelisk_catacombs_f1_f2', upperFloor: -1, lowerFloor: -2, tx: 80, tz: -180, exitOffsetTx: -1, exitOffsetTz: 0, label: 'Catacomb Deep Shaft', caveNetwork: netObelisk });
  fillRectOn(-3, 60, -180, 82, -160, 'basalt', 0, 'Catacomb Sanctum');
  addStairLink({ id: 'obelisk_catacombs_f2_f3', upperFloor: -2, lowerFloor: -3, tx: 60, tz: -160, exitOffsetTx: 1, exitOffsetTz: 0, label: 'Sanctum Descent', caveNetwork: netObelisk });

  // 11F. Sphinx Undervault (F-1..F-2, tx 124..148, tz -222..-198)
  const netSphinx = 'Sphinx Undervault';
  fillRectOn(-1, 126, -220, 146, -200, 'sandstone', 0, netSphinx);
  fillRectOn(-1, 132, -214, 140, -210, 'wall', 0, netSphinx);
  addStairLink({ id: 'sphinx_undervault_entry', upperFloor: 0, lowerFloor: -1, tx: 132, tz: -202, exitOffsetTx: 0, exitOffsetTz: 1, label: 'Sphinx Paw Passage', caveNetwork: netSphinx });
  fillRectOn(-2, 126, -220, 146, -200, 'cobble', 0, `${netSphinx} Hall`);
  fillRectOn(-2, 130, -216, 133, -213, 'wall', 0, netSphinx);
  fillRectOn(-2, 139, -216, 142, -213, 'wall', 0, netSphinx);
  addStairLink({ id: 'sphinx_undervault_f1_f2', upperFloor: -1, lowerFloor: -2, tx: 144, tz: -218, exitOffsetTx: -1, exitOffsetTz: 0, label: 'Undervault Descent', caveNetwork: netSphinx });

  // 11G. Great Pyramid Crypts (F-1..F-3, tx 150..186, tz -252..-216) — PHARAOH BOSS SANCTUM on F-3!
  const netPyramid = 'Great Pyramid Crypts';
  fillRectOn(-1, 152, -250, 184, -218, 'sandstone', 0, netPyramid);
  fillRectOn(-1, 160, -242, 166, -236, 'wall', 0, netPyramid);
  fillRectOn(-1, 170, -242, 176, -236, 'wall', 0, netPyramid);
  addStairLink({ id: 'great_pyramid_entry', upperFloor: 0, lowerFloor: -1, tx: 162, tz: -218, exitOffsetTx: 0, exitOffsetTz: 1, label: 'Great Pyramid Portal', caveNetwork: netPyramid });
  fillRectOn(-2, 152, -250, 184, -218, 'cobble', 0, 'Royal Mummification Hall');
  fillRectOn(-2, 164, -238, 172, -230, 'wall', 0, netPyramid);
  // Secret Treasury behind wall on F-2 at (180, -244)
  fillRectOn(-2, 180, -249, 180, -239, 'wall', 0, netPyramid);
  fillRectOn(-2, 181, -248, 184, -240, 'sandstone', 0, 'Pyramid Secret Reliquary');
  setTileOn(-2, 180, -244, 'wall', 0, 'Secret Pyramid Wall');
  addStairLink({ id: 'great_pyramid_f1_f2', upperFloor: -1, lowerFloor: -2, tx: 154, tz: -248, exitOffsetTx: 1, exitOffsetTz: 0, label: 'Mummy Hall Descent', caveNetwork: netPyramid });
  fillRectOn(-3, 152, -250, 184, -218, 'cobble', 0, 'Pharaoh Boss Sanctum');
  fillRectOn(-3, 160, -242, 162, -240, 'wall', 0, 'Pharaoh Sanctum Pillar');
  fillRectOn(-3, 174, -242, 176, -240, 'wall', 0, 'Pharaoh Sanctum Pillar');
  fillRectOn(-3, 160, -228, 162, -226, 'wall', 0, 'Pharaoh Sanctum Pillar');
  fillRectOn(-3, 174, -228, 176, -226, 'wall', 0, 'Pharaoh Sanctum Pillar');
  addStairLink({ id: 'great_pyramid_f2_f3', upperFloor: -2, lowerFloor: -3, tx: 168, tz: -220, exitOffsetTx: 0, exitOffsetTz: -1, label: 'Pharaoh Sanctum Stairs', caveNetwork: netPyramid });

  // 11H. Forgotten Tomb of Osiris (F-1..F-3, tx -26..10, tz -248..-216)
  const netOsiris = 'Forgotten Tomb of Osiris';
  fillRectOn(-1, -24, -246, 8, -218, 'sandstone', 0, netOsiris);
  fillRectOn(-1, -14, -236, -2, -230, 'wall', 0, netOsiris);
  addStairLink({ id: 'osiris_tomb_entry', upperFloor: 0, lowerFloor: -1, tx: -12, tz: -214, exitOffsetTx: 0, exitOffsetTz: 1, label: 'Anubis Pyramid Entry', caveNetwork: netOsiris });
  // Connect entry hallway straight north into chamber
  fillRectOn(-1, -13, -218, -11, -213, 'sandstone', 0, netOsiris);
  fillRectOn(-2, -24, -246, 8, -218, 'cobble', 0, `${netOsiris} Halls`);
  fillRectOn(-2, -18, -240, -14, -224, 'wall', 0, netOsiris);
  fillRectOn(-2, -2, -240, 2, -224, 'wall', 0, netOsiris);
  addStairLink({ id: 'osiris_tomb_f1_f2', upperFloor: -1, lowerFloor: -2, tx: 6, tz: -244, exitOffsetTx: -1, exitOffsetTz: 0, label: 'Osiris Deep Descent', caveNetwork: netOsiris });
  fillRectOn(-3, -22, -244, 6, -220, 'basalt', 0, 'Osiris Inner Sanctum');
  // Secret chamber at north edge of F-3
  fillRectOn(-3, -12, -244, -4, -240, 'cobble', 0, 'Osiris Reliquary');
  fillRectOn(-3, -12, -239, -4, -239, 'wall', 0, netOsiris);
  setTileOn(-3, -8, -239, 'wall', 0, 'Secret Osiris Gate');
  addStairLink({ id: 'osiris_tomb_f2_f3', upperFloor: -2, lowerFloor: -3, tx: -20, tz: -222, exitOffsetTx: 1, exitOffsetTz: 0, label: 'Osiris Sanctum Stairs', caveNetwork: netOsiris });

  // ============================================================================
  // 12. ADDITIVE CAVE EXPANSIONS (Floors -1 to -3 — zero changes to old rooms!)
  // ============================================================================
  buildAdditiveCaveExpansions();
}

function buildAdditiveCaveExpansions() {
  // 12.1 Goblin & Troll Tunnels (East miner loop + north cache on F-1; West boss hall & East bone pit on F-2)
  fillRectOn(-1, 35, -18, 46, -4, 'dirt', 0, 'Goblin Miner Loop');
  fillRectOn(-1, 38, -14, 42, -10, 'wall', 0, 'Goblin Miner Loop');
  carveCorridor(-1, 32, -13, 36, -13, 'dirt', 'Goblin Miner Loop', 2);
  fillRectOn(-1, 20, -23, 36, -20, 'dirt', 0, 'Goblin Cart Tunnel');
  carveCorridor(-1, 29, -20, 29, -17, 'dirt', 'Goblin Cart Tunnel', 2);
  fillRectOn(-1, 41, -18, 45, -15, 'cobble', 0, 'Goblin Stash Room');
  setTileOn(-1, 40, -16, 'dirt', 0, 'Goblin Stash Room');

  fillRectOn(-2, 2, -20, 15, -4, 'basalt', 0, 'Troll Elder Hall');
  fillRectOn(-2, 6, -15, 9, -11, 'wall', 0, 'Troll Elder Hall');
  carveCorridor(-2, 14, -14, 17, -14, 'basalt', 'Troll Elder Hall', 2);
  fillRectOn(-2, 34, -20, 48, -8, 'dirt', 0, 'Troll Bone Pit');
  fillRectOn(-2, 39, -16, 43, -12, 'water', -1, 'Underground Seep Pool');
  carveCorridor(-2, 32, -14, 35, -14, 'dirt', 'Troll Bone Pit', 2);

  // 12.2 Orc Underground Fortress (West forge, East barracks & North gatehouse F-1; North siege gallery F-2; Grand arena F-3)
  fillRectOn(-1, -23, -42, -17, -27, 'dirt', 0, 'Orc Iron Forge');
  carveCorridor(-1, -18, -30, -15, -30, 'cobble', 'Orc Iron Forge', 2);
  fillRectOn(-1, 17, -42, 23, -27, 'dirt', 0, 'Orc War Barracks');
  carveCorridor(-1, 15, -30, 18, -30, 'cobble', 'Orc War Barracks', 2);
  fillRectOn(-1, -12, -53, 12, -44, 'cobble', 0, 'Orc North Gatehouse');
  carveCorridor(-1, 0, -45, 0, -41, 'cobble', 'Orc North Gatehouse', 2);

  fillRectOn(-2, -16, -54, 16, -45, 'dirt', 0, 'Orc Siege Gallery');
  fillRectOn(-2, -6, -51, 6, -48, 'wall', 0, 'Orc Siege Gallery');
  carveCorridor(-2, -9, -46, -9, -42, 'cobble', 'Orc Siege Gallery', 2);
  carveCorridor(-2, 9, -46, 9, -42, 'cobble', 'Orc Siege Gallery', 2);

  fillRectOn(-3, -14, -55, 14, -45, 'basalt', 0, 'Orc Grand War Arena');
  fillRectOn(-3, -6, -52, 6, -48, 'cobble', 1, 'Arena Blood Dais');
  setTileOn(-3, 0, -47, 'stairs', 0, 'Arena Blood Dais');
  carveCorridor(-3, 0, -46, 0, -42, 'basalt', 'Orc Grand War Arena', 2);
  // Secret East Orc Armory behind toggleable wall at (14, -50)
  fillRectOn(-3, 15, -53, 21, -47, 'cobble', 0, 'Orc Secret War-Vault');
  setTileOn(-3, 14, -50, 'wall', 0, 'Secret Orc Armory Wall');

  // 12.3 Venomfang Spider Caves (East swamp/egg grottos & chasm bridge F-1..-3)
  fillRectOn(-1, 44, -42, 60, -26, 'dirt', 0, 'Spider Egg-Sac Grotto');
  fillRectOn(-1, 49, -37, 55, -31, 'water', -1, 'Murky Venom Lagoon');
  fillRectOn(-1, 49, -35, 55, -33, 'floor_wood', 0, 'Webbed Crossing');
  carveCorridor(-1, 41, -32, 45, -32, 'dirt', 'Spider Egg-Sac Grotto', 2);

  fillRectOn(-2, 45, -43, 62, -25, 'dirt', 0, 'Silk Weaver Loop');
  fillRectOn(-2, 51, -38, 56, -30, 'wall', 0, 'Silk Weaver Loop');
  carveCorridor(-2, 42, -36, 46, -36, 'dirt', 'Silk Weaver Loop', 2);
  carveCorridor(-2, 42, -28, 46, -28, 'dirt', 'Silk Weaver Loop', 2);

  fillRectOn(-3, 44, -43, 60, -25, 'dirt', 0, 'Brood Queen Outer Hive');
  fillRectOn(-3, 48, -38, 56, -30, 'water', -1, 'Spore Acid Chasm');
  fillRectOn(-3, 48, -35, 56, -33, 'floor_wood', 0, 'Broken Hive Bridge');
  carveCorridor(-3, 41, -34, 45, -34, 'dirt', 'Brood Queen Outer Hive', 2);

  // 12.4 Minotaur Labyrinth (East maze wings & colonnade F-1..-3)
  fillRectOn(-1, 42, 4, 58, 20, 'sandstone', 0, 'Minotaur East Maze');
  fillRectOn(-1, 46, 8, 49, 16, 'wall', 0, 'Minotaur East Maze');
  fillRectOn(-1, 52, 6, 54, 13, 'wall', 0, 'Minotaur East Maze');
  carveCorridor(-1, 39, 12, 43, 12, 'sandstone', 'Minotaur East Maze', 2);

  fillRectOn(-2, 43, 3, 60, 20, 'sandstone', 0, 'Minotaur War-Maze');
  fillRectOn(-2, 48, 7, 55, 10, 'wall', 0, 'Minotaur War-Maze');
  fillRectOn(-2, 48, 13, 55, 16, 'wall', 0, 'Minotaur War-Maze');
  carveCorridor(-2, 40, 9, 44, 9, 'sandstone', 'Minotaur War-Maze', 2);
  carveCorridor(-2, 40, 16, 44, 16, 'sandstone', 'Minotaur War-Maze', 2);

  fillRectOn(-3, 43, 4, 59, 19, 'cobble', 0, 'Minotaur Grand Colonnade');
  fillRectOn(-3, 48, 8, 50, 10, 'wall', 0, 'Colonnade Pillar');
  fillRectOn(-3, 48, 14, 50, 16, 'wall', 0, 'Colonnade Pillar');
  fillRectOn(-3, 54, 8, 56, 10, 'wall', 0, 'Colonnade Pillar');
  fillRectOn(-3, 54, 14, 56, 16, 'wall', 0, 'Colonnade Pillar');
  carveCorridor(-3, 40, 12, 44, 12, 'cobble', 'Minotaur Grand Colonnade', 2);

  // 12.5 Undead Crypts & Vampire Tombs (West ossuary, catacomb loop & blood hall F-1..-3)
  fillRectOn(-1, -61, -14, -45, 14, 'sandstone', 0, 'West Bone Ossuary');
  fillRectOn(-1, -56, -8, -51, -2, 'wall', 0, 'Sarcophagus Block');
  fillRectOn(-1, -56, 4, -51, 10, 'wall', 0, 'Sarcophagus Block');
  carveCorridor(-1, -46, -1, -42, -1, 'sandstone', 'West Bone Ossuary', 2);
  carveCorridor(-1, -46, 9, -42, 9, 'sandstone', 'West Bone Ossuary', 2);

  fillRectOn(-2, -61, -10, -45, 34, 'sandstone', 0, 'Sunken Bone Gallery');
  fillRectOn(-2, -57, 2, -50, 10, 'wall', 0, 'Catacomb Wall');
  fillRectOn(-2, -57, 18, -50, 26, 'wall', 0, 'Catacomb Wall');
  carveCorridor(-2, -46, 5, -42, 5, 'cobble', 'Sunken Bone Gallery', 2);
  carveCorridor(-2, -46, 27, -42, 27, 'cobble', 'Sunken Bone Gallery', 2);

  fillRectOn(-3, -61, 22, -45, 42, 'cobble', 0, 'Vampire Blood-Hall');
  fillRectOn(-3, -55, 29, -51, 35, 'basalt', 1, 'Crimson Sarcophagus Dais');
  setTileOn(-3, -53, 28, 'stairs', 0, 'Crimson Sarcophagus Dais');
  carveCorridor(-3, -46, 31, -42, 31, 'cobble', 'Vampire Blood-Hall', 2);

  // 12.6 Dragon Lairs (South magma caldera, wyrm loop & elder sanctum bridge F-1..-3)
  fillRectOn(-1, -16, 44, 16, 53, 'basalt', 0, 'Ember Caldera Wing');
  fillRectOn(-1, -10, 47, 10, 50, 'water', -1, 'Magma River');
  fillRectOn(-1, -2, 46, 2, 51, 'cobble', 0, 'Scorched Stone Bridge');
  carveCorridor(-1, 0, 41, 0, 45, 'basalt', 'Ember Caldera Wing', 2);

  fillRectOn(-2, -18, 45, 18, 53, 'basalt', 0, 'Magma Wyrm Loop');
  fillRectOn(-2, -8, 48, 8, 50, 'water', -1, 'Lava Chasm');
  carveCorridor(-2, -11, 42, -11, 46, 'basalt', 'Magma Wyrm Loop', 2);
  carveCorridor(-2, 11, 42, 11, 46, 'basalt', 'Magma Wyrm Loop', 2);

  fillRectOn(-3, -16, 45, 16, 53, 'basalt', 0, 'Elder Dragon Grand Sanctum');
  fillRectOn(-3, -12, 47, 12, 50, 'water', -1, 'Molten Moat');
  fillRectOn(-3, -2, 46, 2, 51, 'cobble', 0, 'Obsidian Hoard Bridge');
  carveCorridor(-3, 0, 42, 0, 46, 'basalt', 'Elder Dragon Grand Sanctum', 2);

  // 12.7 Ancient Magical Ruins (West crystal library & north rune rotunda F-1; Astral observatory F-2)
  fillRectOn(-1, -61, -43, -45, -25, 'cobble', 0, 'West Crystal Library');
  fillRectOn(-1, -56, -38, -51, -30, 'water', 0, 'Arcane Mirror Pool');
  fillRectOn(-1, -55, -36, -52, -32, 'cobble', 0, 'Rune Sanctum Isle');
  carveCorridor(-1, -46, -35, -42, -35, 'cobble', 'West Crystal Library', 2);
  fillRectOn(-1, -42, -55, -26, -45, 'sandstone', 0, 'North Rune Rotunda');
  carveCorridor(-1, -34, -46, -34, -42, 'cobble', 'North Rune Rotunda', 2);

  fillRectOn(-2, -61, -43, -45, -25, 'cobble', 0, 'Astral Observatory Hall');
  fillRectOn(-2, -55, -37, -51, -31, 'sandstone', 1, 'Starlight Altar Dais');
  setTileOn(-2, -53, -30, 'stairs', 0, 'Starlight Altar Dais');
  carveCorridor(-2, -46, -31, -42, -31, 'cobble', 'Astral Observatory Hall', 2);

  // 12.8 Deep Demon Caves (East brimstone gallery, hellfire loop & abyssal war-hall F-1..-3)
  fillRectOn(-1, 45, 25, 64, 43, 'basalt', 0, 'Brimstone Fissure Gallery');
  fillRectOn(-1, 51, 30, 58, 38, 'water', -1, 'Lava Abyss');
  fillRectOn(-1, 51, 33, 58, 35, 'cobble', 0, 'Brimstone Bridge');
  carveCorridor(-1, 42, 34, 46, 34, 'basalt', 'Brimstone Fissure Gallery', 2);

  fillRectOn(-2, 46, 24, 64, 44, 'basalt', 0, 'Hellfire War Loop');
  fillRectOn(-2, 52, 29, 59, 39, 'wall', 0, 'Obsidian Citadel Pillar');
  carveCorridor(-2, 43, 31, 47, 31, 'basalt', 'Hellfire War Loop', 2);
  carveCorridor(-2, 43, 39, 47, 39, 'basalt', 'Hellfire War Loop', 2);

  fillRectOn(-3, 45, 25, 64, 43, 'basalt', 0, 'Abyssal Demon War-Hall');
  fillRectOn(-3, 51, 30, 59, 38, 'cobble', 1, 'Obsidian War Dais');
  setTileOn(-3, 55, 29, 'stairs', 0, 'Obsidian War Dais');
  carveCorridor(-3, 42, 34, 46, 34, 'basalt', 'Abyssal Demon War-Hall', 2);

  // 12.9 Coastal Sea Caves (East coral grotto & smuggler cove F-1; Sunken reef cathedral F-2)
  fillRectOn(-1, 126, -32, 152, -16, 'sandstone', 0, 'East Coral Grotto');
  fillRectOn(-1, 134, -27, 144, -21, 'water', -1, 'Bioluminescent Tidepool');
  carveCorridor(-1, 123, -25, 127, -25, 'sandstone', 'East Coral Grotto', 2);
  fillRectOn(-1, 128, 3, 152, 16, 'dirt', 0, 'East Smuggler Cove');
  carveCorridor(-1, 125, 9, 129, 9, 'sandstone', 'East Smuggler Cove', 2);

  fillRectOn(-2, 136, -12, 160, 18, 'basalt', 0, 'Sunken Reef Cathedral');
  fillRectOn(-2, 144, -5, 152, 7, 'water', -1, 'Deep Tidal Chasm');
  fillRectOn(-2, 144, 0, 152, 2, 'floor_wood', 0, 'Broken Pier Bridge');
  carveCorridor(-2, 133, 2, 137, 2, 'basalt', 'Sunken Reef Cathedral', 2);

  // 12.10 Older Egypt Side Tombs & Crypt Extensions (Floor -1)
  fillRectOn(-1, 102, -138, 114, -128, 'sandstone', 0, 'Wadi Tomb Side Gallery');
  carveCorridor(-1, 100, -133, 103, -133, 'sandstone', 'Wadi Tomb Side Gallery', 2);
  fillRectOn(-1, 16, -169, 27, -161, 'sandstone', 0, 'Mirage Outer Alcove');
  carveCorridor(-1, 26, -165, 29, -165, 'sandstone', 'Mirage Outer Alcove', 2);
  fillRectOn(-1, 58, -76, 65, -66, 'dirt', 0, "Viper's Deep Nest");
  carveCorridor(-1, 56, -72, 59, -72, 'dirt', "Viper's Deep Nest", 2);
  fillRectOn(-1, -50, -166, -40, -158, 'sandstone', 0, 'Smuggler Back Vault');
  carveCorridor(-1, -41, -162, -38, -162, 'sandstone', 'Smuggler Back Vault', 2);

  // 12.11 Sunken Scarab Warren (East brood gallery F-1; Chitin boss hall F-2)
  fillRectOn(-1, 92, -100, 114, -84, 'sandstone', 0, 'Scarab Brood Gallery');
  fillRectOn(-1, 99, -95, 106, -89, 'wall', 0, 'Scarab Pillar');
  carveCorridor(-1, 89, -92, 93, -92, 'sandstone', 'Scarab Brood Gallery', 2);
  fillRectOn(-2, 93, -101, 118, -83, 'dirt', 0, 'Scarab Queen Boss Hall');
  fillRectOn(-2, 101, -96, 109, -88, 'cobble', 1, 'Chitin Nest Dais');
  setTileOn(-2, 105, -87, 'stairs', 0, 'Chitin Nest Dais');
  carveCorridor(-2, 90, -91, 94, -91, 'dirt', 'Scarab Queen Boss Hall', 2);

  // 12.12 Scorpion Chasm (East venom gallery F-1; Scorpion abyss hall & bridge F-2)
  fillRectOn(-1, 194, -100, 220, -84, 'sandstone', 0, 'Scorpion Venom Gallery');
  fillRectOn(-1, 203, -96, 210, -88, 'wall', 0, 'Venom Rock Pillar');
  carveCorridor(-1, 191, -92, 195, -92, 'sandstone', 'Scorpion Venom Gallery', 2);
  fillRectOn(-2, 195, -101, 222, -83, 'basalt', 0, 'Scorpion Abyss Hall');
  fillRectOn(-2, 202, -96, 214, -88, 'water', -1, 'Scorpion Chasm Pool');
  fillRectOn(-2, 202, -93, 214, -91, 'sandstone', 0, 'Chasm Arch Bridge');
  carveCorridor(-2, 192, -92, 196, -92, 'basalt', 'Scorpion Abyss Hall', 2);

  // 12.13 Sunless Aquifer (West canal wing F-1; Flooded ruins F-2)
  fillRectOn(-1, -38, -144, -16, -126, 'sandstone', 0, 'Aquifer West Canal');
  fillRectOn(-1, -31, -139, -22, -131, 'water', 0, 'Subterranean Canal');
  fillRectOn(-1, -31, -136, -22, -134, 'cobble', 0, 'Canal Footbridge');
  carveCorridor(-1, -17, -135, -13, -135, 'sandstone', 'Aquifer West Canal', 2);
  fillRectOn(-2, -40, -145, -17, -125, 'dirt', 0, 'Flooded Cistern Ruins');
  fillRectOn(-2, -33, -139, -23, -131, 'water', 0, 'Flooded Cistern');
  fillRectOn(-2, -29, -139, -27, -131, 'cobble', 0, 'Cistern Crossing');
  carveCorridor(-2, -18, -134, -14, -134, 'dirt', 'Flooded Cistern Ruins', 2);

  // 12.14 Buried Treasury Labyrinth (East pillared vault F-1; Golden maze loop F-2; Boss sanctum F-3)
  fillRectOn(-1, 204, -144, 232, -120, 'sandstone', 0, 'Treasury Pillared Vault');
  fillRectOn(-1, 212, -138, 224, -135, 'wall', 0, 'Vault Wall');
  fillRectOn(-1, 212, -129, 224, -126, 'wall', 0, 'Vault Wall');
  carveCorridor(-1, 201, -132, 205, -132, 'sandstone', 'Treasury Pillared Vault', 2);
  fillRectOn(-2, 204, -144, 234, -120, 'cobble', 0, 'Treasury Golden Maze');
  fillRectOn(-2, 214, -139, 222, -125, 'wall', 0, 'Vault Block');
  carveCorridor(-2, 201, -135, 205, -135, 'cobble', 'Treasury Golden Maze', 2);
  carveCorridor(-2, 201, -125, 205, -125, 'cobble', 'Treasury Golden Maze', 2);
  fillRectOn(-3, 202, -142, 232, -122, 'cobble', 0, 'Treasury Boss Sanctum');
  fillRectOn(-3, 212, -137, 222, -127, 'sandstone', 1, 'Sovereign Gold Dais');
  setTileOn(-3, 217, -126, 'stairs', 0, 'Sovereign Gold Dais');
  carveCorridor(-3, 199, -132, 203, -132, 'cobble', 'Treasury Boss Sanctum', 2);

  // 12.15 Obelisk Catacombs (East hieroglyph hall F-1; Sarcophagus gallery F-2; High sanctum F-3)
  fillRectOn(-1, 86, -182, 112, -158, 'sandstone', 0, 'Hieroglyph Obelisk Hall');
  fillRectOn(-1, 94, -175, 102, -165, 'wall', 0, 'Carved Obelisk Pillar');
  carveCorridor(-1, 83, -170, 87, -170, 'sandstone', 'Hieroglyph Obelisk Hall', 2);
  fillRectOn(-2, 86, -182, 114, -158, 'cobble', 0, 'Sarcophagus Catacomb Gallery');
  fillRectOn(-2, 93, -176, 98, -164, 'wall', 0, 'Tomb Pillar');
  fillRectOn(-2, 103, -176, 108, -164, 'wall', 0, 'Tomb Pillar');
  carveCorridor(-2, 83, -169, 87, -169, 'cobble', 'Sarcophagus Catacomb Gallery', 2);
  fillRectOn(-3, 84, -180, 112, -160, 'basalt', 0, 'Obelisk High Sanctum');
  carveCorridor(-3, 81, -170, 85, -170, 'basalt', 'Obelisk High Sanctum', 2);

  // 12.16 Sphinx Undervault (South Riddle Hall F-1 & South Guardian Wing F-2 — keeps Coliseum vault untouched!)
  fillRectOn(-1, 126, -198, 146, -176, 'sandstone', 0, 'Sphinx Riddle Hall');
  fillRectOn(-1, 132, -190, 140, -184, 'wall', 0, 'Sphinx Pillar');
  carveCorridor(-1, 135, -201, 135, -197, 'sandstone', 'Sphinx Riddle Hall', 2);
  fillRectOn(-2, 126, -198, 146, -176, 'cobble', 0, 'Sphinx Guardian Wing');
  fillRectOn(-2, 132, -191, 140, -185, 'wall', 0, 'Sphinx Pillar');
  carveCorridor(-2, 135, -201, 135, -197, 'cobble', 'Sphinx Guardian Wing', 2);

  // 12.17 Great Pyramid Crypts (East Sun Gallery F-1; Grand Embalming Hall F-2; Pharaoh Grand Colonnade F-3)
  fillRectOn(-1, 186, -250, 218, -218, 'sandstone', 0, 'Pyramid Sun Gallery');
  fillRectOn(-1, 195, -242, 200, -236, 'wall', 0, 'Pyramid Pillar');
  fillRectOn(-1, 206, -242, 211, -236, 'wall', 0, 'Pyramid Pillar');
  fillRectOn(-1, 195, -228, 200, -222, 'wall', 0, 'Pyramid Pillar');
  fillRectOn(-1, 206, -228, 211, -222, 'wall', 0, 'Pyramid Pillar');
  carveCorridor(-1, 183, -234, 187, -234, 'sandstone', 'Pyramid Sun Gallery', 2);

  // F-2 connects east at tz:-232..-230 (stays 100% clear of Secret Pyramid Reliquary at 180..-244!)
  fillRectOn(-2, 186, -250, 220, -218, 'cobble', 0, 'Grand Embalming Hall');
  fillRectOn(-2, 196, -241, 208, -229, 'wall', 0, 'Embalming Sanctum');
  carveCorridor(-2, 183, -231, 187, -231, 'cobble', 'Grand Embalming Hall', 2);

  fillRectOn(-3, 186, -250, 220, -218, 'cobble', 0, 'Pharaoh Grand Colonnade');
  fillRectOn(-3, 194, -243, 197, -240, 'wall', 0, 'Pharaoh Colonnade Pillar');
  fillRectOn(-3, 208, -243, 211, -240, 'wall', 0, 'Pharaoh Colonnade Pillar');
  fillRectOn(-3, 194, -228, 197, -225, 'wall', 0, 'Pharaoh Colonnade Pillar');
  fillRectOn(-3, 208, -228, 211, -225, 'wall', 0, 'Pharaoh Colonnade Pillar');
  fillRectOn(-3, 200, -237, 206, -231, 'sandstone', 1, 'Sun-King Dais');
  setTileOn(-3, 203, -230, 'stairs', 0, 'Sun-King Dais');
  carveCorridor(-3, 183, -234, 187, -234, 'cobble', 'Pharaoh Grand Colonnade', 2);

  // 12.18 Forgotten Tomb of Osiris (West Judgment Hall F-1; Eternal Gallery F-2; Grand Hall F-3)
  fillRectOn(-1, -52, -246, -26, -218, 'sandstone', 0, 'Osiris Judgment Hall');
  fillRectOn(-1, -43, -237, -35, -227, 'wall', 0, 'Judgment Pillar');
  carveCorridor(-1, -27, -232, -23, -232, 'sandstone', 'Osiris Judgment Hall', 2);
  fillRectOn(-2, -54, -246, -26, -218, 'cobble', 0, 'Osiris Eternal Gallery');
  fillRectOn(-2, -45, -238, -35, -226, 'wall', 0, 'Eternal Pillar');
  carveCorridor(-2, -27, -232, -23, -232, 'cobble', 'Osiris Eternal Gallery', 2);
  fillRectOn(-3, -52, -244, -24, -220, 'basalt', 0, 'Osiris Grand Sanctum');
  fillRectOn(-3, -43, -235, -35, -229, 'cobble', 1, 'Scales of Judgment Dais');
  setTileOn(-3, -39, -228, 'stairs', 0, 'Scales of Judgment Dais');
  carveCorridor(-3, -25, -232, -21, -232, 'basalt', 'Osiris Grand Sanctum', 2);

  // =========================================================================
  // 13. MAJOR UNDERGROUND WORLD EXPANSION (Additive, Organic & Connected)
  // =========================================================================
  const protectedCoords = new Set<string>();
  for (const sp of WORLD_SECRET_PASSAGES) {
    protectedCoords.add(`${sp.floor}:${sp.tx}:${sp.tz}`);
  }
  for (const ch of WORLD_TREASURE_CHESTS) {
    if (!ch.id.startsWith('ug_chest_')) {
      protectedCoords.add(`${ch.floor}:${ch.tx}:${ch.tz}`);
    }
  }
  applyUndergroundOverhaul({
    setTileOn,
    getTileKindOn: (floor, tx, tz) => {
      const gx = tx - GRID_MIN_TX;
      const gz = tz - GRID_MIN_TZ;
      if (gx < 0 || gx >= GRID_WIDTH || gz < 0 || gz >= GRID_HEIGHT) return 'wall';
      return getFloorArray(floor)[idxOf(gx, gz)]?.kind ?? 'wall';
    },
    isProtectedTile: (floor, tx, tz) => protectedCoords.has(`${floor}:${tx}:${tz}`),
    addStairLink,
  });

  // =========================================================================
  // 14. THE FORGOTTEN CATHEDRAL (Additive 5-Floor Dungeon, F-1..-5 + Courtyard)
  // =========================================================================
  applyForgottenCathedral({
    setTileOn,
    fillRectOn,
    carveCorridor,
    addStairLink: (opts) =>
      addStairLink({
        id: opts.id,
        upperFloor: opts.upperFloor,
        lowerFloor: opts.lowerFloor,
        tx: opts.tx,
        tz: opts.tz,
        label: opts.label,
        caveNetwork: 'forgotten_cathedral',
      }),
  });

  // =========================================================================
  // 15. PREMIUM ICE CONTINENT — RIMEPEAK CAVERNS (Floors -1, -2, -3)
  // =========================================================================
  applyIceContinentUnderground({
    setTileOn,
    fillRectOn,
    carveCorridor,
    addStairLink,
  });

  // =========================================================================
  // 16. FIVE PREMIUM CITIES — CRYPT, ROOT, TOMB, GLACIER & DREAD DUNGEONS (-1..-3)
  // =========================================================================
  applyFiveCitiesUnderground({
    setTileOn,
    fillRectOn,
    carveCorridor,
    addStairLink,
  });
}

function buildGrid() {
  if (initialized) return;
  initialized = true;
  WORLD_STAIRS_INTERNAL.length = 0;
  buildSurfaceFloor();
  buildUndergroundFloors();
  // Re-apply any previously opened secret passages
  for (const sp of WORLD_SECRET_PASSAGES) {
    if (OPEN_SECRET_PASSAGES.has(sp.id)) {
      applySecretPassageTile(sp, true);
    }
  }
}

function applySecretPassageTile(sp: WorldSecretPassage, open: boolean) {
  const gx = sp.tx - GRID_MIN_TX;
  const gz = sp.tz - GRID_MIN_TZ;
  if (gx < 0 || gx >= GRID_WIDTH || gz < 0 || gz >= GRID_HEIGHT) return;
  const arr = getFloorArray(sp.floor);
  const idx = idxOf(gx, gz);
  const existing = arr[idx];
  arr[idx] = {
    kind: open ? 'sandstone' : 'wall',
    level: existing?.level ?? 0,
    walkable: open,
    blocksSight: !open,
    landmark: existing?.landmark ?? sp.name,
  };
}

export function setSecretPassageState(id: string, open: boolean): boolean {
  const sp = WORLD_SECRET_PASSAGES.find((p) => p.id === id);
  if (!sp) return false;
  if (open) OPEN_SECRET_PASSAGES.add(id);
  else OPEN_SECRET_PASSAGES.delete(id);
  if (initialized) {
    applySecretPassageTile(sp, open);
  }
  return true;
}

export function isSecretPassageOpen(id: string): boolean {
  return OPEN_SECRET_PASSAGES.has(id);
}

export function getOpenSecretPassageIds(): string[] {
  return Array.from(OPEN_SECRET_PASSAGES);
}

export const WORLD_STAIRS: StairPortal[] = new Proxy([] as StairPortal[], {
  get(_target, prop) {
    buildGrid();
    const val = Reflect.get(WORLD_STAIRS_INTERNAL, prop);
    return typeof val === 'function' ? val.bind(WORLD_STAIRS_INTERNAL) : val;
  },
});

export function getWorldStairs(floor?: FloorId): StairPortal[] {
  buildGrid();
  if (typeof floor === 'number') {
    return WORLD_STAIRS_INTERNAL.filter((s) => s.fromFloor === floor);
  }
  return WORLD_STAIRS_INTERNAL;
}

export function findStairPortalNear(
  x: number,
  z: number,
  floor: FloorId,
  maxRadius = 1.65
): StairPortal | null {
  buildGrid();
  let best: StairPortal | null = null;
  let bestD = maxRadius;
  for (const s of WORLD_STAIRS_INTERNAL) {
    if (s.fromFloor !== floor) continue;
    const d = Math.hypot(s.fromX - x, s.fromZ - z);
    if (d <= bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

export function getGridCells(floor: FloorId = 0): TileCell[] {
  buildGrid();
  return getFloorArray(normalizeFloor(floor));
}

export function getTileAtGrid(gx: number, gz: number, floor: FloorId = 0): TileCell {
  buildGrid();
  if (gx < 0 || gx >= GRID_WIDTH || gz < 0 || gz >= GRID_HEIGHT) {
    return { kind: 'wall', level: 1, walkable: false, blocksSight: true };
  }
  return getFloorArray(normalizeFloor(floor))[idxOf(gx, gz)];
}

export function getTileAtWorld(x: number, z: number, floor: FloorId = 0): TileCell {
  const { gx, gz } = worldToGrid(x, z);
  return getTileAtGrid(gx, gz, floor);
}

export function isWalkableWorld(x: number, z: number, floor: FloorId = 0): boolean {
  return getTileAtWorld(x, z, floor).walkable;
}

export function tileElevationY(x: number, z: number, floor: FloorId = 0): number {
  const cell = getTileAtWorld(x, z, floor);
  if (cell.level === 1) return 1.5;
  if (cell.level === -1) return -1.2;
  return 0;
}

export type LandmarkCategory =
  | 'temple'
  | 'vault'
  | 'shop'
  | 'bank'
  | 'guild'
  | 'fountain'
  | 'cave'
  | 'fort'
  | 'graveyard'
  | 'bridge'
  | 'boss'
  | 'harbor';

export interface WorldLandmark {
  id: string;
  name: string;
  shortLabel: string;
  x: number;
  z: number;
  floor: FloorId;
  zone: import('./gameData.ts').ZoneId;
  category: LandmarkCategory;
  levelHint: string;
}

export interface WorldNpcMarker {
  id: string;
  name: string;
  role: string;
  x: number;
  z: number;
  floor: FloorId;
}

export const WORLD_LANDMARKS: WorldLandmark[] = [
  { id: 'temple', name: 'Eldoria Temple', shortLabel: 'Temple', x: -15, z: -15, floor: 0, zone: 'eldoria', category: 'temple', levelHint: 'Safe · Respawn' },
  { id: 'shop', name: 'Armory Shop', shortLabel: 'Shop', x: 15, z: -15, floor: 0, zone: 'eldoria', category: 'shop', levelHint: 'Safe · Gear & Potions' },
  { id: 'vault', name: 'Eldoria Vault', shortLabel: 'Vault', x: -15, z: 14, floor: 0, zone: 'eldoria', category: 'vault', levelHint: 'Safe · Storage' },
  { id: 'bank', name: 'Royal Bank', shortLabel: 'Bank', x: -17, z: -1, floor: 0, zone: 'eldoria', category: 'bank', levelHint: 'Safe · Treasury' },
  { id: 'guild_hall', name: 'Guild Hall', shortLabel: 'Guild', x: 15, z: 15, floor: 0, zone: 'eldoria', category: 'guild', levelHint: 'Safe · Terrace +1' },
  { id: 'fountain', name: 'Central Plaza', shortLabel: 'Plaza', x: 3, z: 5, floor: 0, zone: 'eldoria', category: 'fountain', levelHint: 'Safe · City Center' },
  { id: 'eldoria_harbor', name: 'Eldoria West Harbor', shortLabel: 'Harbor', x: -121, z: -41, floor: 0, zone: 'eldoria_harbor', category: 'harbor', levelHint: 'Safe · Ship to Port Solis' },
  { id: 'mireworm_hollow', name: 'Mireworm Hollow', shortLabel: 'Mireworms', x: 43, z: 0, floor: 0, zone: 'greenwood', category: 'cave', levelHint: 'Cave -1 · Lv.5–18' },
  { id: 'ironjaw_bastion', name: 'Ironjaw Bastion', shortLabel: 'Bastion', x: 0, z: -60, floor: 0, zone: 'greenwood', category: 'fort', levelHint: 'North · Lv.8–22' },
  { id: 'ashen_necropolis', name: 'Ashen Necropolis', shortLabel: 'Necropolis', x: -58, z: 0, floor: 0, zone: 'ruins', category: 'graveyard', levelHint: 'West · Lv.14–30' },
  { id: 'ember_span', name: 'Ember Span', shortLabel: 'Ember Span', x: 0, z: 42, floor: 0, zone: 'dark_cave', category: 'bridge', levelHint: 'South Crossing' },
  { id: 'embercrag_cavern', name: 'Embercrag Cavern', shortLabel: 'Embercrag', x: 0, z: 72, floor: 0, zone: 'dark_cave', category: 'boss', levelHint: 'Cave -1 · Lv.25+' },
  { id: 'frostpeak_summit', name: 'Frostpeak Glacier', shortLabel: 'Frostpeak', x: -70, z: -70, floor: 0, zone: 'frostpeak', category: 'boss', levelHint: 'Peak +1 · Lv.18–26' },
  { id: 'venomfang_marsh', name: 'Venomfang Marsh', shortLabel: 'Venomfang', x: 70, z: -70, floor: 0, zone: 'venom_marsh', category: 'cave', levelHint: 'Bog -1 · Lv.6–22' },
  { id: 'cursed_catacombs', name: 'Cursed Catacombs', shortLabel: 'Catacombs', x: -70, z: 70, floor: 0, zone: 'catacombs', category: 'graveyard', levelHint: 'Crypt -1 · Lv.12–28' },
  { id: 'infernal_caldera', name: 'Infernal Caldera', shortLabel: 'Caldera', x: 70, z: 70, floor: 0, zone: 'infernal_abyss', category: 'boss', levelHint: 'Abyss -1 · Lv.20–32' },

  // Port Solis & Coastal Continent (Surface)
  { id: 'port_solis_harbor', name: 'Port Solis Harbor', shortLabel: 'Solis Pier', x: 143, z: 1, floor: 0, zone: 'port_solis', category: 'harbor', levelHint: 'Safe · Ship to Eldoria' },
  { id: 'port_solis_plaza', name: 'Port Solis Sanctuary', shortLabel: 'Solis Temple', x: 163, z: -23, floor: 0, zone: 'port_solis', category: 'temple', levelHint: 'Safe · Coastal City' },
  { id: 'port_solis_bazaar', name: 'Solis Grand Bazaar', shortLabel: 'Bazaar', x: 191, z: -23, floor: 0, zone: 'port_solis', category: 'shop', levelHint: 'Safe · Coastal Gear' },
  { id: 'port_solis_bank', name: 'Solis Maritime Bank', shortLabel: 'Solis Bank', x: 163, z: 23, floor: 0, zone: 'port_solis', category: 'bank', levelHint: 'Safe · Treasury' },
  { id: 'port_solis_vault', name: 'Solis Harbor Vault', shortLabel: 'Solis Vault', x: 191, z: 23, floor: 0, zone: 'port_solis', category: 'vault', levelHint: 'Safe · Storage' },
  { id: 'coral_shores', name: 'Coral Shores', shortLabel: 'Coral Shores', x: 185, z: -72, floor: 0, zone: 'solis_shores', category: 'cave', levelHint: 'Coast · Lv.4–12' },
  { id: 'corsair_cove', name: 'Corsair Cove Ruins', shortLabel: 'Corsair Cove', x: 266, z: 0, floor: 0, zone: 'solis_cove', category: 'fort', levelHint: 'Ruins · Lv.12–22' },
  { id: 'abyssal_reef', name: 'Abyssal Reef & Kraken', shortLabel: 'Kraken Trench', x: 254, z: 80, floor: 0, zone: 'solis_abyss', category: 'boss', levelHint: 'Trench · Lv.22–34' },

  // Aetherport Showcase City & Darkwood Forest (Lv 50+ Prototype)
  { id: 'aetherport_harbor', name: 'Aetherport Grand Harbor', shortLabel: 'Aether Harbor', x: 345, z: 0, floor: 0, zone: 'aetherport', category: 'harbor', levelHint: 'Safe · Galleon Quays' },
  { id: 'aetherport_plaza', name: 'Aetherport Central Square', shortLabel: 'Aether Plaza', x: 400, z: 0, floor: 0, zone: 'aetherport', category: 'fountain', levelHint: 'Safe · Showcase City' },
  { id: 'aetherport_cathedral', name: 'Cathedral of Aether', shortLabel: 'Cathedral', x: 383, z: -35, floor: 0, zone: 'aetherport', category: 'temple', levelHint: 'Safe · Blessings & Quests' },
  { id: 'aetherport_market', name: 'Aetherport Marketplace', shortLabel: 'Market', x: 417, z: -23, floor: 0, zone: 'aetherport', category: 'shop', levelHint: 'Safe · Bazaar Stalls' },
  { id: 'aetherport_guildhall', name: 'Royal Maritime Guildhall', shortLabel: 'Guildhall', x: 383, z: 35, floor: 0, zone: 'aetherport', category: 'guild', levelHint: 'Safe · Balcony +1' },
  { id: 'aetherport_bank', name: 'Aetherport Treasury & Vault', shortLabel: 'Treasury', x: 419, z: 34, floor: 0, zone: 'aetherport', category: 'bank', levelHint: 'Safe · Bank & Depot' },
  { id: 'darkwood_forest', name: 'Darkwood Forest', shortLabel: 'Darkwood', x: 486, z: -68, floor: 0, zone: 'darkwood_forest', category: 'cave', levelHint: 'Lv.50+ · Shadow Wolves' },
  { id: 'darkwood_ruins', name: 'Oathbreaker Bastion', shortLabel: 'Bastion Ruins', x: 504, z: 0, floor: 0, zone: 'darkwood_forest', category: 'graveyard', levelHint: 'Lv.52+ · Undead Knights' },
  { id: 'ironcrown_camp', name: 'Ironcrown Warlord Camp', shortLabel: 'Ironcrown', x: 506, z: 72, floor: 0, zone: 'darkwood_forest', category: 'boss', levelHint: 'Lv.56 Boss · Warlord Vorak' },

  // Subterranean Floor Landmarks
  { id: 'ug_goblin_tunnels', name: 'Goblin & Troll Tunnels', shortLabel: 'Goblin Caves', x: 52, z: -20, floor: -1, zone: 'underworld_caves', category: 'cave', levelHint: 'Floor -1/-2 · Lv.4–14' },
  { id: 'ug_orc_fortress', name: 'Orc Underground Fortress', shortLabel: 'Orc Fortress', x: 0, z: -68, floor: -2, zone: 'underworld_caves', category: 'fort', levelHint: 'Floor -1..-3 · Lv.10–22' },
  { id: 'ug_spider_caves', name: 'Venomfang Deep Hive', shortLabel: 'Spider Caves', x: 68, z: -68, floor: -2, zone: 'underworld_caves', category: 'boss', levelHint: 'Floor -1..-3 · Lv.8–24' },
  { id: 'ug_minotaur_labyrinth', name: 'Minotaur Labyrinth', shortLabel: 'Minotaur Maze', x: 62, z: 24, floor: -2, zone: 'underworld_caves', category: 'fort', levelHint: 'Floor -1..-3 · Lv.10–24' },
  { id: 'ug_vampire_tombs', name: 'Undead Crypts & Vampire Tomb', shortLabel: 'Vampire Tomb', x: -68, z: 66, floor: -3, zone: 'underworld_caves', category: 'graveyard', levelHint: 'Floor -1..-3 · Lv.14–28' },
  { id: 'ug_dragon_lairs', name: 'Ancient Dragon Lairs', shortLabel: 'Dragon Lair', x: 0, z: 72, floor: -3, zone: 'underworld_caves', category: 'boss', levelHint: 'Floor -1..-3 · Lv.20–34' },
  { id: 'ug_arcane_ruins', name: 'Ancient Magical Ruins', shortLabel: 'Arcane Ruins', x: -68, z: -68, floor: -2, zone: 'underworld_caves', category: 'cave', levelHint: 'Floor -1/-2 · Lv.16–28' },
  { id: 'ug_demon_caves', name: 'Deep Demon Caves', shortLabel: 'Demon Caves', x: 68, z: 68, floor: -3, zone: 'underworld_caves', category: 'boss', levelHint: 'Floor -1..-3 · Lv.24–36' },
  { id: 'ug_coastal_caves', name: 'Coastal Sea Caves', shortLabel: 'Sea Caves', x: 234, z: 12, floor: -2, zone: 'underworld_caves', category: 'cave', levelHint: 'Floor -1/-2 · Lv.12–26' },

  // Stage 1: Great North Desert & Safe City "Egypt"
  { id: 'north_desert_gate', name: 'North Desert Pass', shortLabel: 'Desert Pass', x: 43, z: -119, floor: 0, zone: 'north_desert', category: 'cave', levelHint: 'Recommended Lv.50+' },
  { id: 'wadi_oasis', name: 'Wadi Oasis', shortLabel: 'Wadi Oasis', x: 193, z: -269, floor: 0, zone: 'north_desert', category: 'fountain', levelHint: 'Desert · Shovel Spot' },
  { id: 'egypt_city', name: 'City of Egypt', shortLabel: 'Egypt', x: 137, z: -475, floor: 0, zone: 'egypt', category: 'fort', levelHint: 'Safe · Great Desert City' },
  { id: 'egypt_temple', name: 'Temple of the Sun', shortLabel: 'Sun Temple', x: 81, z: -487, floor: 0, zone: 'egypt', category: 'temple', levelHint: 'Safe · Respawn & Quests' },
  { id: 'egypt_palace', name: 'Royal Pharaoh Palace', shortLabel: 'Palace', x: 137, z: -487, floor: 0, zone: 'egypt', category: 'guild', levelHint: 'Safe · Royal Seat' },
  { id: 'egypt_depot', name: 'Egypt Royal Depot', shortLabel: 'Egypt Depot', x: 77, z: -463, floor: 0, zone: 'egypt', category: 'vault', levelHint: 'Safe · Storage' },
  { id: 'egypt_bank', name: 'Egypt Royal Bank', shortLabel: 'Egypt Bank', x: 107, z: -463, floor: 0, zone: 'egypt', category: 'bank', levelHint: 'Safe · Treasury' },
  { id: 'egypt_market', name: 'Egypt Market Square', shortLabel: 'Bazaar', x: 173, z: -453, floor: 0, zone: 'egypt', category: 'shop', levelHint: 'Safe · Bazaar & Shops' },
  { id: 'egypt_harbor', name: 'Nile River Harbor', shortLabel: 'Nile Harbor', x: 137, z: -527, floor: 0, zone: 'egypt', category: 'harbor', levelHint: 'Safe · Nile Docks' },
  { id: 'egypt_anubis_temple', name: 'Temple of Anubis', shortLabel: 'Anubis Temple', x: 73, z: -525, floor: 0, zone: 'egypt', category: 'temple', levelHint: 'Safe · Obsidian Sanctuary' },
  { id: 'egypt_isis_temple', name: 'Temple of Isis', shortLabel: 'Isis Temple', x: 191, z: -525, floor: 0, zone: 'egypt', category: 'temple', levelHint: 'Safe · Healing & Quests' },
  { id: 'egypt_library', name: 'Grand Library of Khem', shortLabel: 'Grand Library', x: 217, z: -525, floor: 0, zone: 'egypt', category: 'guild', levelHint: 'Safe · Ancient Scrolls' },
  { id: 'egypt_lighthouse', name: 'Pharos Nile Lighthouse', shortLabel: 'Nile Lighthouse', x: 99, z: -539, floor: 0, zone: 'egypt', category: 'harbor', levelHint: 'Safe · Nile Beacon' },
  { id: 'egypt_garden', name: "Pharaoh's Lotus Garden", shortLabel: 'Lotus Garden', x: 107, z: -499, floor: 0, zone: 'egypt', category: 'fountain', levelHint: 'Safe · Twin Fountains' },
  { id: 'egypt_guild_hall', name: 'Scarab Guild Hall', shortLabel: 'Guild Hall', x: 125, z: -455, floor: 0, zone: 'egypt', category: 'guild', levelHint: 'Safe · Vanguard Hall' },
  { id: 'egypt_coliseum', name: 'Grand Sun Coliseum', shortLabel: 'Sun Coliseum', x: 221, z: -431, floor: 0, zone: 'egypt', category: 'fort', levelHint: 'Safe · Champion Arena' },
  { id: 'ug_wadi_tomb', name: 'Wadi Oasis Tomb', shortLabel: 'Wadi Tomb', x: 193, z: -265, floor: -1, zone: 'north_desert', category: 'cave', levelHint: 'Floor -1 · Rope & Chest' },
  { id: 'ug_egypt_crypt', name: 'Egypt Palace Crypt', shortLabel: 'Palace Crypt', x: 137, z: -501, floor: -1, zone: 'egypt', category: 'vault', levelHint: 'Floor -1 · Secret Wall' },
  { id: 'ug_anubis_vault', name: 'Chamber of Anubis', shortLabel: 'Anubis Vault', x: 69, z: -525, floor: -1, zone: 'egypt', category: 'vault', levelHint: 'Floor -1 · Hidden Vault' },
  { id: 'ug_library_archive', name: 'Sunken Archive of Khem', shortLabel: 'Secret Archive', x: 225, z: -525, floor: -1, zone: 'egypt', category: 'vault', levelHint: 'Floor -1 · Hidden Vault' },
  { id: 'ug_coliseum_vault', name: 'Coliseum Champion Vault', shortLabel: 'Arena Vault', x: 221, z: -419, floor: -1, zone: 'egypt', category: 'vault', levelHint: 'Floor -1 · Hidden Vault' },
  // Stage 2: Nile Bridges, Pyramids, Sphinx & Desert Ruins
  { id: 'nile_west_bridge', name: 'Nile West Bridge', shortLabel: 'West Bridge', x: 36, z: -544, floor: 0, zone: 'north_desert', category: 'bridge', levelHint: 'Desert · Nile Crossing' },
  { id: 'nile_east_bridge', name: 'Nile East Bridge', shortLabel: 'East Bridge', x: 248, z: -544, floor: 0, zone: 'north_desert', category: 'bridge', levelHint: 'Desert · Nile Crossing' },
  { id: 'great_pyramid_horus', name: 'Great Pyramid of Horus', shortLabel: 'Horus Pyramid', x: 324, z: -464, floor: 0, zone: 'north_desert', category: 'boss', levelHint: 'Monument · Tomb Entrance' },
  { id: 'pyramid_anubis', name: 'Middle Pyramid of Anubis', shortLabel: 'Anubis Pyramid', x: -24, z: -464, floor: 0, zone: 'north_desert', category: 'graveyard', levelHint: 'Monument · West Desert' },
  { id: 'twin_sun_pyramid', name: 'Twin Sun Pyramid', shortLabel: 'Sun Pyramid', x: 408, z: -444, floor: 0, zone: 'north_desert', category: 'fort', levelHint: 'Monument · East Plateau' },
  { id: 'great_desert_sphinx', name: 'Great Desert Sphinx', shortLabel: 'Sphinx', x: 264, z: -424, floor: 0, zone: 'north_desert', category: 'fort', levelHint: 'Monument · Guardian' },
  { id: 'sunstone_ruins', name: 'Sunstone Colonnade Ruins', shortLabel: 'Sunstone Ruins', x: 132, z: -324, floor: 0, zone: 'north_desert', category: 'graveyard', levelHint: 'Ruins · Desert Terrace' },
  // Stage 3: 8 Surface Desert Hunting Grounds & 8 Large Multi-Floor Cave Networks
  { id: 'hg_scarab_badlands', name: 'Scarab Badlands', shortLabel: 'Scarab Badlands', x: 152, z: -184, floor: 0, zone: 'north_desert', category: 'cave', levelHint: 'Hunt · Lv.50–56' },
  { id: 'hg_scorpion_gulch', name: 'Scorpion Gulch', shortLabel: 'Scorpion Gulch', x: 352, z: -184, floor: 0, zone: 'north_desert', category: 'cave', levelHint: 'Hunt · Lv.52–60' },
  { id: 'hg_sun_bleached_ruins', name: 'Sun-Bleached Ruins', shortLabel: 'Sun Ruins', x: 360, z: -268, floor: 0, zone: 'north_desert', category: 'graveyard', levelHint: 'Hunt · Lv.56–68' },
  { id: 'hg_nomad_oasis', name: 'Nomad Oasis Camp', shortLabel: 'Nomad Oasis', x: 24, z: -276, floor: 0, zone: 'north_desert', category: 'fort', levelHint: 'Hunt · Lv.54–62' },
  { id: 'hg_jackal_ridge', name: 'Jackal Ridge', shortLabel: 'Jackal Ridge', x: 320, z: -340, floor: 0, zone: 'north_desert', category: 'cave', levelHint: 'Hunt · Lv.58–66' },
  { id: 'hg_obelisk_terrace', name: 'Obelisk Terrace', shortLabel: 'Obelisks', x: 140, z: -340, floor: 0, zone: 'north_desert', category: 'graveyard', levelHint: 'Hunt · Lv.62–72' },
  { id: 'hg_sphinx_necropolis', name: 'Sphinx Necropolis', shortLabel: 'Necropolis', x: 296, z: -460, floor: 0, zone: 'north_desert', category: 'boss', levelHint: 'Hunt · Lv.68–92' },
  { id: 'hg_royal_nile_marsh', name: 'Royal Nile Marsh', shortLabel: 'Nile Marsh', x: -16, z: -492, floor: 0, zone: 'north_desert', category: 'cave', levelHint: 'Hunt · Lv.60–75' },
  { id: 'ug_scarab_warren', name: 'Sunken Scarab Warren', shortLabel: 'Scarab Warren', x: 152, z: -172, floor: -1, zone: 'north_desert', category: 'cave', levelHint: 'Floor -1/-2 · Lv.50–80' },
  { id: 'ug_scorpion_chasm', name: 'Scorpion Chasm', shortLabel: 'Scorpion Chasm', x: 352, z: -172, floor: -1, zone: 'north_desert', category: 'cave', levelHint: 'Floor -1/-2 · Lv.53–72' },
  { id: 'ug_sunless_aquifer', name: 'Sunless Aquifer', shortLabel: 'Aquifer', x: 4, z: -276, floor: -1, zone: 'north_desert', category: 'cave', levelHint: 'Floor -1/-2 · Lv.58–75' },
  { id: 'ug_treasury_labyrinth', name: 'Buried Treasury Labyrinth', shortLabel: 'Treasury Maze', x: 360, z: -268, floor: -2, zone: 'north_desert', category: 'vault', levelHint: 'Floor -1..-3 · Lv.62–85' },
  { id: 'ug_obelisk_catacombs', name: 'Obelisk Catacombs', shortLabel: 'Catacombs', x: 140, z: -324, floor: -2, zone: 'north_desert', category: 'graveyard', levelHint: 'Floor -1..-3 · Lv.62–85' },
  { id: 'ug_sphinx_undervault', name: 'Sphinx Undervault', shortLabel: 'Sphinx Vault', x: 264, z: -404, floor: -1, zone: 'north_desert', category: 'fort', levelHint: 'Floor -1/-2 · Lv.72–92' },
  { id: 'ug_great_pyramid_crypts', name: 'Great Pyramid Crypts', shortLabel: 'Pharaoh Sanctum', x: 336, z: -468, floor: -3, zone: 'north_desert', category: 'boss', levelHint: 'Floor -1..-3 · Boss Lv.100' },
  { id: 'ug_osiris_tomb', name: 'Forgotten Tomb of Osiris', shortLabel: 'Osiris Tomb', x: -24, z: -464, floor: -3, zone: 'north_desert', category: 'boss', levelHint: 'Floor -1..-3 · Lv.72–92' },
  // Major Underground World Expansion Landmarks
  { id: 'ug_f1_grotto', name: 'Subterranean Spring Grotto', shortLabel: 'Spring Grotto', x: 153, z: -135, floor: -1, zone: 'dark_cave', category: 'fountain', levelHint: 'Floor -1 · Flooded Cavern' },
  { id: 'ug_f1_mine', name: 'Abandoned Iron Mine', shortLabel: 'Iron Mine', x: 69, z: -203, floor: -1, zone: 'dark_cave', category: 'cave', levelHint: 'Floor -1 · Mine Drift' },
  { id: 'ug_f2_mirror_lake', name: 'Subterranean Mirror Lake', shortLabel: 'Mirror Lake', x: 133, z: -279, floor: -2, zone: 'north_desert', category: 'fountain', levelHint: 'Floor -2 · Underground Lake' },
  { id: 'ug_f2_deep_mine', name: 'Forgotten Dwarven Mine Drift', shortLabel: 'Deep Mine', x: -35, z: -183, floor: -2, zone: 'catacombs', category: 'cave', levelHint: 'Floor -2 · Deep Mine' },
  { id: 'ug_f2_sunken_river', name: 'Sunken River Channel', shortLabel: 'Sunken River', x: 177, z: -111, floor: -2, zone: 'catacombs', category: 'fountain', levelHint: 'Floor -2 · Crossings' },
  { id: 'ug_f2_buried_temple', name: 'Ancient Buried Temple', shortLabel: 'Buried Temple', x: 313, z: -279, floor: -2, zone: 'north_desert', category: 'graveyard', levelHint: 'Floor -2 · Temple Loop' },
  { id: 'ug_f3_abyss_sea', name: 'Subterranean Abyss Sea', shortLabel: 'Abyss Sea', x: 149, z: -271, floor: -3, zone: 'north_desert', category: 'fountain', levelHint: 'Floor -3 · Abyss Lake' },
  { id: 'ug_f3_abyss_spine', name: 'Grand Abyss Spine', shortLabel: 'Abyss Spine', x: 69, z: -135, floor: -3, zone: 'infernal_abyss', category: 'cave', levelHint: 'Floor -3 · Deep Artery' },
  { id: 'ug_f3_underworld_temple', name: 'Forgotten Underworld Temple', shortLabel: 'Underworld Temple', x: 277, z: -455, floor: -3, zone: 'north_desert', category: 'vault', levelHint: 'Floor -3 · Elite Crypt' },
  // Part 3: Road to Egypt Landmarks
  { id: 'road_rest_oasis', name: 'Caravan Rest Oasis', shortLabel: 'Rest Oasis', x: 125, z: -241, floor: 0, zone: 'north_desert', category: 'fountain', levelHint: 'Safe · Healer & Supplies' },
  { id: 'road_camp_south', name: 'Southern Dune Camp', shortLabel: 'Dune Camp', x: 169, z: -145, floor: 0, zone: 'north_desert', category: 'fort', levelHint: 'Raiders · Lv.52' },
  { id: 'road_camp_north', name: 'Scorched Ridge Camp', shortLabel: 'Ridge Camp', x: 33, z: -239, floor: 0, zone: 'north_desert', category: 'fort', levelHint: 'Raiders · Lv.52–57' },
  { id: 'road_tower_south', name: 'South Pass Watchtower', shortLabel: 'South Tower', x: 385, z: -147, floor: 0, zone: 'north_desert', category: 'fort', levelHint: 'Ruins · Lv.47–52' },
  { id: 'road_tower_north', name: 'North Gorge Watchtower', shortLabel: 'Gorge Tower', x: 57, z: -323, floor: 0, zone: 'north_desert', category: 'fort', levelHint: 'Ruins · Lv.54–57' },
  { id: 'road_caravan_south', name: 'Broken Silk Caravan', shortLabel: 'Silk Caravan', x: 305, z: -147, floor: 0, zone: 'north_desert', category: 'vault', levelHint: 'Wreck · Loot Chest' },
  { id: 'road_caravan_north', name: 'Sunken Spice Caravan', shortLabel: 'Spice Caravan', x: 313, z: -351, floor: 0, zone: 'north_desert', category: 'vault', levelHint: 'Wreck · Loot Chest' },
  { id: 'ug_road_cave_south', name: "Viper's Crevice", shortLabel: 'Viper Cave', x: 105, z: -147, floor: -1, zone: 'north_desert', category: 'cave', levelHint: 'Floor -1 · Lv.47–49' },
  { id: 'ug_road_cave_north', name: "Nomad's Smuggler Den", shortLabel: 'Smuggler Den', x: -67, z: -323, floor: -1, zone: 'north_desert', category: 'cave', levelHint: 'Floor -1 · Lv.52–57' },
  // The Forgotten Cathedral (14 unique Atlas landmarks across Surface + Floors -1..-5)
  ...CATHEDRAL_LANDMARKS,
  // The Ironfist Giant Camp (8 unique outdoor surface landmarks)
  ...IRONFIST_LANDMARKS,
  // Premium Ice Continent (8 unique surface & underground landmarks)
  ...ICE_LANDMARKS,
  // Five Premium Cities (Aurelion, Sylvaris, Azrakar, Frosthaven, Dreadmoor)
  ...FIVE_CITIES_LANDMARKS,
];

export const WORLD_NPCS: WorldNpcMarker[] = [
  // Eldoria Citadel & West Harbor
  { id: 'npc-quest', name: 'Master Aldric', role: 'Temple Quests', x: -15, z: -15, floor: 0 },
  { id: 'npc-merchant', name: 'Merchant Elara', role: 'Armory Shop', x: 15, z: -15, floor: 0 },
  { id: 'npc-banker', name: 'Treasurer Thorne', role: 'Royal Bank', x: -17, z: -1, floor: 0 },
  { id: 'npc-depot', name: 'Vaultkeeper Garrik', role: 'Eldoria Vault', x: -15, z: 14, floor: 0 },
  { id: 'npc-captain-eldoria', name: 'Captain Aldemar', role: 'Ship Captain', x: -121, z: -41, floor: 0 },

  // Port Solis Coastal City
  { id: 'npc-captain-solis', name: 'Captain Mirella', role: 'Ship Captain', x: 143, z: 1, floor: 0 },
  { id: 'npc-solis-quest', name: 'Harbormaster Cassian', role: 'Solis Quests', x: 163, z: -23, floor: 0 },
  { id: 'npc-solis-merchant', name: 'Merchant Lyra', role: 'Solis Bazaar', x: 191, z: -23, floor: 0 },
  { id: 'npc-solis-banker', name: 'Banker Aurelius', role: 'Solis Bank', x: 163, z: 23, floor: 0 },
  { id: 'npc-solis-depot', name: 'Vaultkeeper Dorian', role: 'Solis Vault', x: 191, z: 23, floor: 0 },
  { id: 'npc-solis-trainer', name: 'Drillmaster Korr', role: 'Combat Trainer', x: 195, z: 1, floor: 0 },

  // Aetherport Visual Showcase City
  { id: 'npc-captain-aetherport', name: 'Admiral Vane', role: 'Ship Captain', x: 339, z: 1, floor: 0 },
  { id: 'npc-aether-quest', name: 'Archon Lyraen', role: 'Cathedral Quests', x: 383, z: -31, floor: 0 },
  { id: 'npc-aether-merchant', name: 'Merchant Seraphina', role: 'Aetherport Market', x: 417, z: -23, floor: 0 },
  { id: 'npc-aether-banker', name: 'Banker Valerius', role: 'Aether Treasury', x: 413, z: 31, floor: 0 },
  { id: 'npc-aether-depot', name: 'Vaultkeeper Orin', role: 'Mariner Vault', x: 425, z: 31, floor: 0 },
  { id: 'npc-aether-trainer', name: 'Marshal Vaelen', role: 'Guild Commander', x: 383, z: 31, floor: 0 },

  // Stage 1: Safe City "Egypt" NPCs
  { id: 'npc-egypt-quest', name: 'High Priest Amenhotep', role: 'Temple of the Sun', x: 81, z: -481, floor: 0 },
  { id: 'npc-egypt-palace', name: 'Vizier Tarek', role: 'Royal Palace', x: 137, z: -481, floor: 0 },
  { id: 'npc-egypt-depot', name: 'Vaultkeeper Imhotep', role: 'Egypt Depot', x: 77, z: -471, floor: 0 },
  { id: 'npc-egypt-banker', name: 'Treasurer Senmut', role: 'Egypt Bank', x: 107, z: -471, floor: 0 },
  { id: 'npc-egypt-merchant', name: 'Merchant Neferet', role: 'Armory Shop', x: 181, z: -487, floor: 0 },
  { id: 'npc-egypt-magic', name: 'Alchemist Khonsu', role: 'Magic & Alchemy', x: 213, z: -487, floor: 0 },
  { id: 'npc-egypt-food', name: 'Baker Hathor', role: 'Food & Provisions', x: 201, z: -457, floor: 0 },
  { id: 'npc-egypt-harbor', name: 'Harbormaster Seti', role: 'Nile Harbor', x: 137, z: -525, floor: 0 },
  { id: 'npc-egypt-guard', name: 'Captain Khenti', role: 'Gate Captain', x: 131, z: -415, floor: 0 },

  // Expanded Egypt Citizens: Temples, Grand Library, Coliseum, Garden, Guild Hall, Bazaar, Lighthouse & Gates
  { id: 'npc-nile-anubis', name: 'High Priest Setnakht', role: 'Temple of Anubis', x: 73, z: -525, floor: 0 },
  { id: 'npc-nile-isis', name: 'High Priestess Neith', role: 'Temple of Isis', x: 191, z: -525, floor: 0 },
  { id: 'npc-nile-scribe', name: 'Royal Scribe Paser', role: 'Grand Library', x: 217, z: -525, floor: 0 },
  { id: 'npc-nile-arena', name: 'Arena Master Horus', role: 'Sun Coliseum', x: 221, z: -431, floor: 0 },
  { id: 'npc-nile-guild', name: 'Guild Steward Ahmose', role: 'Scarab Guild Hall', x: 125, z: -455, floor: 0 },
  { id: 'npc-nile-bazaar', name: 'Relic Merchant Meret', role: 'Grand Bazaar', x: 163, z: -445, floor: 0 },
  { id: 'npc-nile-lighthouse', name: 'Keeper Khaem', role: 'Nile Lighthouse', x: 99, z: -539, floor: 0 },
  { id: 'npc-nile-gardener', name: 'Royal Gardener Baket', role: 'Lotus Garden', x: 107, z: -499, floor: 0 },
  { id: 'npc-nile-guard-w', name: 'Warden Neferu', role: 'West Nile Gate', x: 57, z: -479, floor: 0 },
  { id: 'npc-nile-guard-e', name: 'Warden Khepri', role: 'East Sphinx Gate', x: 231, z: -479, floor: 0 },

  // Part 3: Road to Egypt Rest Oasis Nomad NPCs (Safe Zone)
  { id: 'npc-road-healer', name: 'Nomad Elder Rashid', role: 'Oasis Healer', x: 121, z: -245, floor: 0 },
  { id: 'npc-road-trader', name: 'Caravan Peddler Samira', role: 'Oasis Supplies', x: 129, z: -245, floor: 0 },

  // City Safe-Zone Practice Dummies (Skill-by-Use Training)
  { id: 'npc-dummy-eldoria', name: 'Training Dummy', role: 'Practice Dummy', x: 11, z: -11, floor: 0 },
  { id: 'npc-dummy-solis', name: 'Training Dummy', role: 'Practice Dummy', x: 199, z: 1, floor: 0 },
  { id: 'npc-dummy-aetherport', name: 'Training Dummy', role: 'Practice Dummy', x: 387, z: 31, floor: 0 },
  { id: 'npc-dummy-egypt', name: 'Coliseum Dummy', role: 'Practice Dummy', x: 225, z: -431, floor: 0 },
  // The Forgotten Cathedral Entrance Chronicler (Safe Surface Courtyard)
  ...CATHEDRAL_NPCS,
  // The Ironfist Giant Camp Scout (Safe Outpost)
  ...IRONFIST_NPCS,
  // Frozen Harbor Town Safe-Zone NPCs (Premium Ice Continent Hub)
  ...ICE_NPCS,
  // Five Premium Cities Safe-Zone NPCs
  ...FIVE_CITIES_NPCS,
];

export interface WorldSignpost {
  id: string;
  tx: number;
  tz: number;
  x: number;
  z: number;
  floor: FloorId;
  title: string;
  body: string;
}

export interface WorldDigSpot {
  id: string;
  name: string;
  tx: number;
  tz: number;
  x: number;
  z: number;
  floor: FloorId;
  toX: number;
  toZ: number;
  toFloor: FloorId;
}

export interface WorldRopeSpot {
  id: string;
  name: string;
  tx: number;
  tz: number;
  x: number;
  z: number;
  floor: FloorId;
  toX: number;
  toZ: number;
  toFloor: FloorId;
}

export interface WorldSecretPassage {
  id: string;
  name: string;
  tx: number;
  tz: number;
  x: number;
  z: number;
  floor: FloorId;
  hint: string;
}

export interface WorldTreasureChest {
  id: string;
  name: string;
  tx: number;
  tz: number;
  x: number;
  z: number;
  floor: FloorId;
  gold: number;
  items: { itemId: string; qty: number }[];
  questId?: string;
}

export const WORLD_SIGNPOSTS: WorldSignpost[] = [
  {
    id: 'sign_desert_entrance',
    tx: 21,
    tz: -59,
    x: 43,
    z: -117,
    floor: 0,
    title: 'Recommended level 50+',
    body: 'Great North Desert ahead. Follow the winding caravan trail north to the safe city of Egypt. Bring a shovel and rope for hidden tombs.',
  },
  {
    id: 'sign_rest_oasis',
    tx: 62,
    tz: -125,
    x: 125,
    z: -249,
    floor: 0,
    title: 'Rest Oasis · Safe',
    body: 'Caravan Rest Oasis offers shelter, healing, and travel supplies halfway to Egypt. Beware Khepri-Tar lurking west along the ambush pass!',
  },
  {
    id: 'sign_eldoria_north_road',
    tx: 2,
    tz: -17,
    x: 5,
    z: -33,
    floor: 0,
    title: 'North Desert ->',
    body: 'East past Ironjaw Bastion lies the Northern Pass to the Great Desert and Egypt (Recommended level 50+, ~4-5 min on foot).',
  },
  {
    id: 'sign_wadi_oasis',
    tx: 95,
    tz: -130,
    x: 191,
    z: -259,
    floor: 0,
    title: 'Wadi Oasis',
    body: 'Halfway to Egypt! Loose sand south of the spring hides a sunken vault — try using a shovel.',
  },
  {
    id: 'sign_egypt_gate',
    tx: 70,
    tz: -204,
    x: 141,
    z: -407,
    floor: 0,
    title: 'City of Egypt',
    body: 'Welcome traveler! Protection Zone ahead: Temple of the Sun, Royal Palace, Depot, Bank, Market, Shops, and Nile Harbor.',
  },
  ...ICE_SIGNPOSTS,
  ...FIVE_CITIES_SIGNPOSTS,
];

export const WORLD_DIG_SPOTS: WorldDigSpot[] = [
  {
    id: 'dig_wadi_tomb',
    name: 'Loose Sand Seam (Wadi Oasis)',
    tx: 96,
    tz: -133,
    x: 193,
    z: -265,
    floor: 0,
    toX: 193,
    toZ: -263,
    toFloor: -1,
  },
  {
    id: 'dig_mirage_shaft',
    name: 'Cracked Flagstone (Mirage Pillar)',
    tx: 32,
    tz: -165,
    x: 65,
    z: -329,
    floor: 0,
    toX: 65,
    toZ: -327,
    toFloor: -1,
  },
];

export const WORLD_ROPE_SPOTS: WorldRopeSpot[] = [
  {
    id: 'rope_wadi_tomb',
    name: 'Sunlit Rope Shaft (Wadi Tomb)',
    tx: 96,
    tz: -133,
    x: 193,
    z: -265,
    floor: -1,
    toX: 193,
    toZ: -265,
    toFloor: 0,
  },
  {
    id: 'rope_mirage_shaft',
    name: 'Sunlit Rope Shaft (Mirage Pillar)',
    tx: 32,
    tz: -165,
    x: 65,
    z: -329,
    floor: -1,
    toX: 65,
    toZ: -329,
    toFloor: 0,
  },
];

export const WORLD_SECRET_PASSAGES: WorldSecretPassage[] = [
  {
    id: 'secret_desert_alcove',
    name: 'Shifting Sandstone Block',
    tx: 112,
    tz: -182,
    x: 225,
    z: -363,
    floor: 0,
    hint: 'A carved sandstone slab here sits slightly ajar — press it to reveal a hidden alcove.',
  },
  {
    id: 'secret_palace_crypt',
    name: 'Royal Scarab Wall',
    tx: 72,
    tz: -251,
    x: 145,
    z: -501,
    floor: -1,
    hint: 'An inlaid scarab frieze conceals a vault latch beneath the Royal Palace.',
  },
  // Stage 3: Cave Secret Walls
  {
    id: 'secret_scarab_vault',
    name: 'Cracked Chitin Seal',
    tx: 88,
    tz: -99,
    x: 177,
    z: -197,
    floor: -2,
    hint: 'Hollow scraping echoes from behind this cracked scarab-etched stone.',
  },
  {
    id: 'secret_pyramid_treasury',
    name: 'Sun-Glyph Seal',
    tx: 180,
    tz: -244,
    x: 361,
    z: -487,
    floor: -2,
    hint: 'Golden sun glyphs line the seam of a concealed pyramid reliquary.',
  },
  {
    id: 'secret_osiris_sanctum',
    name: 'Obsidian Ankh Gate',
    tx: -8,
    tz: -239,
    x: -15,
    z: -477,
    floor: -3,
    hint: 'An obsidian slab hides the inner reliquary of Osiris.',
  },
  // Hidden Egypt City Treasure Vaults
  {
    id: 'secret_anubis_vault',
    name: 'Jackal Seal Wall',
    tx: 34,
    tz: -263,
    x: 69,
    z: -525,
    floor: -1,
    hint: 'Twin jackal glyphs conceal the Chamber of Anubis behind this basalt wall.',
  },
  {
    id: 'secret_library_archive',
    name: 'Sliding Papyrus Bookcase',
    tx: 109,
    tz: -263,
    x: 219,
    z: -525,
    floor: -1,
    hint: 'A carved cedar bookcase beneath the Grand Library hides an archive vault.',
  },
  {
    id: 'secret_coliseum_vault',
    name: 'Gladiator Portcullis Slab',
    tx: 110,
    tz: -213,
    x: 221,
    z: -425,
    floor: -1,
    hint: 'A weighted sandstone slab blocks the Sun Coliseum champion treasury.',
  },
  // Additive Cave Expansion Secret Passages
  {
    id: 'secret_orc_war_vault',
    name: 'Iron-Bound War-Vault Seal',
    tx: 14,
    tz: -50,
    x: 29,
    z: -99,
    floor: -3,
    hint: 'Iron-studded stonework conceals an Orc war-vault behind the arena wall.',
  },
  // The Forgotten Cathedral Secret Walls, Four Seals & Sealed Abyss Gate
  ...CATHEDRAL_SECRET_PASSAGES,
  // The Ironfist Giant Camp Hidden Boulder Passage
  ...IRONFIST_SECRET_PASSAGES,
  // Premium Ice Continent Crystal Secret Wall
  ...ICE_SECRET_PASSAGES,
  // Five Premium Cities Secret Passages
  ...FIVE_CITIES_SECRET_PASSAGES,
];

export const WORLD_TREASURE_CHESTS: WorldTreasureChest[] = [
  {
    id: 'wadi_tomb_chest',
    name: 'Sunken Caravan Chest',
    tx: 96,
    tz: -136,
    x: 193,
    z: -271,
    floor: -1,
    gold: 2500,
    items: [
      { itemId: 'health_potion', qty: 5 },
      { itemId: 'rope', qty: 1 },
    ],
  },
  {
    id: 'mirage_alcove_chest',
    name: 'Mirage Nomad Cache',
    tx: 112,
    tz: -185,
    x: 225,
    z: -369,
    floor: 0,
    gold: 3500,
    items: [
      { itemId: 'mana_potion', qty: 5 },
    ],
  },
  {
    id: 'mirage_shaft_chest',
    name: 'Buried Surveyor Chest',
    tx: 32,
    tz: -167,
    x: 65,
    z: -333,
    floor: -1,
    gold: 3000,
    items: [
      { itemId: 'health_potion', qty: 4 },
      { itemId: 'mana_potion', qty: 4 },
    ],
  },
  {
    id: 'palace_crypt_chest',
    name: 'Hidden Royal Reliquary',
    tx: 75,
    tz: -251,
    x: 151,
    z: -501,
    floor: -1,
    gold: 5000,
    items: [
      { itemId: 'health_potion', qty: 6 },
      { itemId: 'mana_potion', qty: 6 },
    ],
  },
  // Stage 3: Desert Cave Loot Rooms & Chests
  {
    id: 'scarab_warren_chest',
    name: 'Scarab Queen Cache',
    tx: 90,
    tz: -99,
    x: 181,
    z: -197,
    floor: -2,
    gold: 6000,
    items: [{ itemId: 'health_potion', qty: 8 }, { itemId: 'mana_potion', qty: 6 }],
  },
  {
    id: 'scorpion_chasm_chest',
    name: 'Venomlord Coffer',
    tx: 162,
    tz: -99,
    x: 325,
    z: -197,
    floor: -2,
    gold: 6500,
    items: [{ itemId: 'health_potion', qty: 8 }, { itemId: 'mana_potion', qty: 8 }],
  },
  {
    id: 'obelisk_catacombs_chest',
    name: 'High Priest Urn Chest',
    tx: 78,
    tz: -176,
    x: 157,
    z: -351,
    floor: -3,
    gold: 8500,
    items: [{ itemId: 'health_potion', qty: 10 }, { itemId: 'mana_potion', qty: 10 }],
  },
  {
    id: 'treasury_labyrinth_chest',
    name: 'Labyrinth Vault Chest',
    tx: 182,
    tz: -132,
    x: 365,
    z: -263,
    floor: -3,
    gold: 11000,
    items: [{ itemId: 'health_potion', qty: 12 }, { itemId: 'mana_potion', qty: 12 }],
  },
  {
    id: 'pyramid_sanctum_chest',
    name: 'Pyramid Secret Reliquary',
    tx: 182,
    tz: -244,
    x: 365,
    z: -487,
    floor: -2,
    gold: 14000,
    items: [{ itemId: 'health_potion', qty: 14 }, { itemId: 'mana_potion', qty: 14 }],
  },
  {
    id: 'osiris_tomb_chest',
    name: 'Reliquary of Osiris',
    tx: -8,
    tz: -242,
    x: -15,
    z: -483,
    floor: -3,
    gold: 15000,
    items: [{ itemId: 'health_potion', qty: 15 }, { itemId: 'mana_potion', qty: 15 }],
  },
  // Hidden Egypt City Treasure Vault Chests
  {
    id: 'anubis_vault_chest',
    name: 'Obsidian Chest of Anubis',
    tx: 31,
    tz: -263,
    x: 63,
    z: -525,
    floor: -1,
    gold: 6500,
    items: [
      { itemId: 'greater_health_potion', qty: 8 },
      { itemId: 'greater_mana_potion', qty: 8 },
    ],
  },
  {
    id: 'library_archive_chest',
    name: 'Lost Scrolls Coffer',
    tx: 112,
    tz: -263,
    x: 225,
    z: -525,
    floor: -1,
    gold: 7500,
    items: [
      { itemId: 'supreme_health_potion', qty: 4 },
      { itemId: 'supreme_mana_potion', qty: 4 },
      { itemId: 'scarab_gem', qty: 1 },
    ],
  },
  {
    id: 'coliseum_vault_chest',
    name: "Champion's Golden Coffer",
    tx: 110,
    tz: -210,
    x: 221,
    z: -419,
    floor: -1,
    gold: 8500,
    items: [
      { itemId: 'supreme_health_potion', qty: 5 },
      { itemId: 'supreme_mana_potion', qty: 5 },
      { itemId: 'canopic_urn', qty: 1 },
    ],
  },
  // Part 3: Road to Egypt Abandoned Caravan & Side-Cave Chests
  {
    id: 'caravan_south_chest',
    name: 'Broken Silk Caravan Crate',
    tx: 152,
    tz: -74,
    x: 305,
    z: -147,
    floor: 0,
    gold: 3200,
    items: [
      { itemId: 'greater_health_potion', qty: 5 },
      { itemId: 'greater_mana_potion', qty: 4 },
    ],
  },
  {
    id: 'caravan_north_chest',
    name: 'Sunken Spice Caravan Coffer',
    tx: 156,
    tz: -176,
    x: 313,
    z: -351,
    floor: 0,
    gold: 4400,
    items: [
      { itemId: 'supreme_health_potion', qty: 3 },
      { itemId: 'supreme_mana_potion', qty: 3 },
    ],
  },
  {
    id: 'road_cave_south_chest',
    name: 'Viper Crevice Stash',
    tx: 49,
    tz: -70,
    x: 99,
    z: -139,
    floor: -1,
    gold: 3600,
    items: [
      { itemId: 'greater_health_potion', qty: 6 },
      { itemId: 'venom_sac', qty: 4 },
    ],
  },
  {
    id: 'road_cave_north_chest',
    name: "Smuggler's Hidden Chest",
    tx: -31,
    tz: -164,
    x: -61,
    z: -327,
    floor: -1,
    gold: 4800,
    items: [
      { itemId: 'supreme_health_potion', qty: 4 },
      { itemId: 'scarab_gem', qty: 1 },
    ],
  },
  // Additive Cave Expansion Moderate-Reward Hidden Chests
  {
    id: 'goblin_stash_chest',
    name: 'Goblin Miner Strongbox',
    tx: 43,
    tz: -17,
    x: 87,
    z: -33,
    floor: -1,
    gold: 1800,
    items: [
      { itemId: 'health_potion', qty: 5 },
      { itemId: 'mana_potion', qty: 4 },
    ],
  },
  {
    id: 'troll_elder_chest',
    name: 'Troll Elder Bone Coffer',
    tx: 4,
    tz: -17,
    x: 9,
    z: -33,
    floor: -2,
    gold: 2600,
    items: [
      { itemId: 'health_potion', qty: 6 },
      { itemId: 'mana_potion', qty: 5 },
    ],
  },
  {
    id: 'orc_war_vault_chest',
    name: 'Orc War-Vault Chest',
    tx: 18,
    tz: -50,
    x: 37,
    z: -99,
    floor: -3,
    gold: 5200,
    items: [
      { itemId: 'greater_health_potion', qty: 6 },
      { itemId: 'greater_mana_potion', qty: 6 },
    ],
  },
  {
    id: 'spider_egg_grotto_chest',
    name: 'Webbed Explorer Chest',
    tx: 57,
    tz: -39,
    x: 115,
    z: -77,
    floor: -1,
    gold: 2900,
    items: [
      { itemId: 'greater_health_potion', qty: 4 },
      { itemId: 'mana_potion', qty: 6 },
    ],
  },
  {
    id: 'minotaur_colonnade_chest',
    name: 'Minotaur Colonnade Coffer',
    tx: 57,
    tz: 17,
    x: 115,
    z: 35,
    floor: -3,
    gold: 4800,
    items: [
      { itemId: 'greater_health_potion', qty: 6 },
      { itemId: 'greater_mana_potion', qty: 5 },
    ],
  },
  {
    id: 'vampire_blood_hall_chest',
    name: 'Crimson Reliquary Box',
    tx: -58,
    tz: 39,
    x: -115,
    z: 79,
    floor: -3,
    gold: 6400,
    items: [
      { itemId: 'greater_health_potion', qty: 7 },
      { itemId: 'greater_mana_potion', qty: 7 },
    ],
  },
  {
    id: 'dragon_sanctum_chest',
    name: 'Scorched Wyrm Coffer',
    tx: 13,
    tz: 52,
    x: 27,
    z: 105,
    floor: -3,
    gold: 7800,
    items: [
      { itemId: 'greater_health_potion', qty: 8 },
      { itemId: 'greater_mana_potion', qty: 8 },
    ],
  },
  {
    id: 'astral_observatory_chest',
    name: 'Starlight Scholar Chest',
    tx: -58,
    tz: -40,
    x: -115,
    z: -79,
    floor: -2,
    gold: 5400,
    items: [
      { itemId: 'greater_mana_potion', qty: 8 },
      { itemId: 'scarab_gem', qty: 1 },
    ],
  },
  {
    id: 'coastal_reef_cathedral_chest',
    name: 'Sunken Captain Strongbox',
    tx: 156,
    tz: 14,
    x: 313,
    z: 29,
    floor: -2,
    gold: 4200,
    items: [
      { itemId: 'greater_health_potion', qty: 6 },
      { itemId: 'greater_mana_potion', qty: 5 },
    ],
  },
  {
    id: 'scarab_queen_hall_chest',
    name: 'Gilded Chitin Coffer',
    tx: 114,
    tz: -98,
    x: 229,
    z: -195,
    floor: -2,
    gold: 6800,
    items: [
      { itemId: 'greater_health_potion', qty: 8 },
      { itemId: 'scarab_gem', qty: 1 },
    ],
  },
  {
    id: 'pyramid_colonnade_chest',
    name: 'Sun-King Tribute Chest',
    tx: 215,
    tz: -246,
    x: 431,
    z: -491,
    floor: -3,
    gold: 9500,
    items: [
      { itemId: 'supreme_health_potion', qty: 5 },
      { itemId: 'supreme_mana_potion', qty: 5 },
      { itemId: 'scarab_gem', qty: 1 },
    ],
  },
  {
    id: 'osiris_grand_hall_chest',
    name: 'Scales of Osiris Coffer',
    tx: -49,
    tz: -241,
    x: -97,
    z: -481,
    floor: -3,
    gold: 9200,
    items: [
      { itemId: 'supreme_health_potion', qty: 5 },
      { itemId: 'supreme_mana_potion', qty: 5 },
      { itemId: 'canopic_urn', qty: 1 },
    ],
  },
  ...UNDERGROUND_OVERHAUL_CHESTS.map((c) => ({
    id: c.id,
    name: c.name,
    tx: c.tx,
    tz: c.tz,
    x: c.tx * TILE_SIZE + 1,
    z: c.tz * TILE_SIZE + 1,
    floor: c.floor,
    gold: c.gold,
    items: c.items,
  })),
  // The Forgotten Cathedral Treasure Chests (7 coffers across Floors -1..-5)
  ...CATHEDRAL_TREASURE_CHESTS,
  // The Ironfist Giant Camp Outdoor Treasure Chests (4 chests)
  ...IRONFIST_TREASURE_CHESTS,
  // Premium Ice Continent Treasure Chests (4 chests)
  ...ICE_TREASURE_CHESTS,
  // Five Premium Cities Treasure Chests (10 chests)
  ...FIVE_CITIES_TREASURE_CHESTS,
];

// Stage 3: Authoritative Cave Traps (Spike Plates & Poison Dart Vents on Floors -1..-3)
export interface WorldTrap {
  id: string;
  name: string;
  kind: 'spikes' | 'poison_dart';
  tx: number;
  tz: number;
  x: number;
  z: number;
  floor: FloorId;
  damageMin: number;
  damageMax: number;
}

export const WORLD_TRAPS: WorldTrap[] = [
  { id: 'trap_scarab_1', name: 'Buried Spike Plate', kind: 'spikes', tx: 78, tz: -92, x: 157, z: -183, floor: -2, damageMin: 28, damageMax: 52 },
  { id: 'trap_scarab_2', name: 'Venom Dart Vent', kind: 'poison_dart', tx: 84, tz: -99, x: 169, z: -197, floor: -2, damageMin: 32, damageMax: 58 },
  { id: 'trap_scorp_1', name: 'Chasm Spike Grate', kind: 'spikes', tx: 176, tz: -94, x: 353, z: -187, floor: -2, damageMin: 35, damageMax: 65 },
  { id: 'trap_scorp_2', name: 'Scorpion Poison Vent', kind: 'poison_dart', tx: 180, tz: -88, x: 361, z: -175, floor: -2, damageMin: 36, damageMax: 68 },
  { id: 'trap_aqui_1', name: 'Sunken Spike Plate', kind: 'spikes', tx: 0, tz: -135, x: 1, z: -269, floor: -2, damageMin: 30, damageMax: 55 },
  { id: 'trap_treas_1', name: 'Vault Spike Trap', kind: 'spikes', tx: 177, tz: -132, x: 355, z: -263, floor: -3, damageMin: 45, damageMax: 85 },
  { id: 'trap_treas_2', name: 'Gilded Dart Vent', kind: 'poison_dart', tx: 186, tz: -132, x: 373, z: -263, floor: -3, damageMin: 45, damageMax: 85 },
  { id: 'trap_obelisk_1', name: 'Catacomb Spike Plate', kind: 'spikes', tx: 71, tz: -172, x: 143, z: -343, floor: -2, damageMin: 40, damageMax: 74 },
  { id: 'trap_obelisk_2', name: 'Curse Dart Vent', kind: 'poison_dart', tx: 71, tz: -170, x: 143, z: -339, floor: -3, damageMin: 48, damageMax: 90 },
  { id: 'trap_sphinx_1', name: 'Sphinx Spike Grate', kind: 'spikes', tx: 136, tz: -210, x: 273, z: -419, floor: -2, damageMin: 50, damageMax: 92 },
  { id: 'trap_pyramid_1', name: 'Pharaoh Spike Grate', kind: 'spikes', tx: 168, tz: -244, x: 337, z: -487, floor: -2, damageMin: 55, damageMax: 105 },
  { id: 'trap_pyramid_2', name: 'Royal Venom Vent', kind: 'poison_dart', tx: 168, tz: -228, x: 337, z: -455, floor: -3, damageMin: 60, damageMax: 115 },
  { id: 'trap_osiris_1', name: 'Osiris Spike Trap', kind: 'spikes', tx: -8, tz: -236, x: -15, z: -471, floor: -2, damageMin: 52, damageMax: 98 },
  { id: 'trap_osiris_2', name: 'Tomb Dart Vent', kind: 'poison_dart', tx: -8, tz: -234, x: -15, z: -467, floor: -3, damageMin: 58, damageMax: 110 },
];

export function findTrapAt(x: number, z: number, floor: FloorId, radius = 1.25): WorldTrap | null {
  for (const t of WORLD_TRAPS) {
    if (t.floor !== floor) continue;
    if (Math.hypot(t.x - x, t.z - z) <= radius) return t;
  }
  return null;
}

export function findSignpostNear(x: number, z: number, floor: FloorId, maxRadius = 4.5): WorldSignpost | null {
  let best: WorldSignpost | null = null;
  let bestD = maxRadius;
  for (const s of WORLD_SIGNPOSTS) {
    if (s.floor !== floor) continue;
    const d = Math.hypot(s.x - x, s.z - z);
    if (d <= bestD) { bestD = d; best = s; }
  }
  return best;
}

export function findDigSpotNear(x: number, z: number, floor: FloorId, maxRadius = 3.8): WorldDigSpot | null {
  let best: WorldDigSpot | null = null;
  let bestD = maxRadius;
  for (const s of WORLD_DIG_SPOTS) {
    if (s.floor !== floor) continue;
    const d = Math.hypot(s.x - x, s.z - z);
    if (d <= bestD) { bestD = d; best = s; }
  }
  return best;
}

export function findRopeSpotNear(x: number, z: number, floor: FloorId, maxRadius = 3.8): WorldRopeSpot | null {
  let best: WorldRopeSpot | null = null;
  let bestD = maxRadius;
  for (const s of WORLD_ROPE_SPOTS) {
    if (s.floor !== floor) continue;
    const d = Math.hypot(s.x - x, s.z - z);
    if (d <= bestD) { bestD = d; best = s; }
  }
  return best;
}

export function findSecretPassageNear(x: number, z: number, floor: FloorId, maxRadius = 4.2): WorldSecretPassage | null {
  let best: WorldSecretPassage | null = null;
  let bestD = maxRadius;
  for (const s of WORLD_SECRET_PASSAGES) {
    if (s.floor !== floor) continue;
    const d = Math.hypot(s.x - x, s.z - z);
    if (d <= bestD) { bestD = d; best = s; }
  }
  return best;
}

export function findTreasureChestNear(x: number, z: number, floor: FloorId, maxRadius = 3.8): WorldTreasureChest | null {
  let best: WorldTreasureChest | null = null;
  let bestD = maxRadius;
  for (const s of WORLD_TREASURE_CHESTS) {
    if (s.floor !== floor) continue;
    const d = Math.hypot(s.x - x, s.z - z);
    if (d <= bestD) { bestD = d; best = s; }
  }
  return best;
}

export function isInCitySafeZone(x: number, z: number, floor: FloorId = 0): boolean {
  if (floor !== 0) return false;
  // Eldoria Citadel
  if (Math.abs(x) <= 26 && Math.abs(z) <= 26) return true;
  // Eldoria West Harbor Pier & Dockyard
  if (x >= -134 && x <= -94 && z >= -56 && z <= -28) return true;
  // Port Solis Coastal City & Pier
  if (x >= 134 && x <= 205 && z >= -36 && z <= 36) return true;
  // Aetherport Grand Harbor & City Square
  if (x >= 322 && x <= 436 && z >= -52 && z <= 52) return true;
  // Stage 1: Safe City "Egypt" & Nile Harbor Piers
  if (x >= 52 && x <= 238 && z >= -550 && z <= -412) return true;
  // Part 3: Road to Egypt Halfway Rest Oasis (safe haven with Nomad Healer & Trader)
  if (x >= 112 && x <= 136 && z >= -248 && z <= -232) return true;
  // Premium Ice Continent: Frozen Harbor Town Safe Hub
  if (isFrozenHarborSafeZone(x, z, floor)) return true;
  // Five Premium Cities Safe Hubs & Piers
  if (isFiveCitiesSafeZone(x, z, floor)) return true;
  return false;
}

/**
 * Exact Eternal Realms sub-region name for HUD display.
 */
export function getLandmarkAt(x: number, z: number, floor: FloorId = 0): string {
  const f = normalizeFloor(floor);
  const cell = getTileAtWorld(x, z, f);
  if (cell.landmark) return f < 0 ? `${cell.landmark} (Floor ${f})` : cell.landmark;
  const fiveCity = getFiveCityAtWorld(x, z);
  if (fiveCity) {
    if (f < 0) return `${fiveCity.name} Depths (Floor ${f})`;
    return isFiveCitiesSafeZone(x, z, 0) ? `${fiveCity.name} — ${fiveCity.title}` : `${fiveCity.name} Outer Realms`;
  }
  if (f < 0 && x >= 706) return `Rimepeak Caverns (Floor ${f})`;
  if (f < 0) return `Subterranean Caverns (Floor ${f})`;
  if (x >= 706 && z > -114) {
    if (isFrozenHarborSafeZone(x, z, 0)) return 'Frozen Harbor Town';
    if (x <= 852 && z < -44) return 'Glacial Ridge';
    if (x > 852 && z <= -12) return 'Frozen Citadel Ruins';
    if (x >= 892 && z > -12) return "Frost Sovereign's Sanctum";
    return 'Frostwood Forest';
  }
  if (z <= -114) {
    if (x >= 52 && x <= 238 && z >= -550 && z <= -412) return 'Egypt';
    return 'North Desert';
  }
  if (x >= 440) {
    if (z >= 40) return 'Ironcrown Warlord Camp';
    if (Math.abs(z) <= 32 && x >= 486) return 'Oathbreaker Bastion Ruins';
    return 'Darkwood Forest';
  }
  if (x >= 322 && x <= 438 && Math.abs(z) <= 52) return 'Aetherport Harbor';
  if (x >= 134 && x <= 205 && Math.abs(z) <= 36) return 'Port Solis Harbor';
  if (x >= 146 && z <= -38) return 'Coral Shores';
  if (x >= 206 && Math.abs(z) <= 40) return 'Corsair Cove';
  if (x >= 146 && z >= 42) return 'Abyssal Reef';
  if (x >= -134 && x <= -94 && z >= -56 && z <= -28) return 'Eldoria West Harbor';
  if (Math.abs(x) <= 26 && Math.abs(z) <= 26) return 'Eldoria Citadel';
  if (x <= -30 && z <= -30) return 'Frostpeak Glacier';
  if (x >= 30 && z <= -30) return 'Venomfang Marsh';
  if (x <= -30 && z >= 30) return 'Cursed Catacombs';
  if (x >= 30 && z >= 30) return 'Infernal Caldera';
  if (x >= 36 && Math.abs(z) <= 36) return 'Mireworm Hollow';
  if (z <= -36) return 'Ironjaw Bastion';
  if (x <= -36 && Math.abs(z) <= 44) return 'Ashen Necropolis';
  if (z >= 40) return 'Embercrag Cavern';
  return 'Greenwood Wilds';
}

/**
 * Bresenham Grid Line-of-Sight check (server-authoritative validation for ranged attacks & spells).
 */
export function hasLineOfSight(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  floor: FloorId = 0
): boolean {
  buildGrid();
  const f = normalizeFloor(floor);
  const a = worldToGrid(x1, z1);
  const b = worldToGrid(x2, z2);
  let x = a.gx;
  let y = a.gz;
  const dx = Math.abs(b.gx - a.gx);
  const dy = Math.abs(b.gz - a.gz);
  const sx = a.gx < b.gx ? 1 : -1;
  const sy = a.gz < b.gz ? 1 : -1;
  let err = dx - dy;

  let steps = 0;
  while (steps < 90) {
    if (x === b.gx && y === b.gz) return true;
    if (!(x === a.gx && y === a.gz)) {
      if (getTileAtGrid(x, y, f).blocksSight) return false;
    }
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
    steps++;
  }
  return true;
}

// Pre-allocated A* scratch buffers
const ASTAR_CELL_COUNT = GRID_WIDTH * GRID_HEIGHT;
const _astarStamp = new Uint32Array(ASTAR_CELL_COUNT);
const _astarClosed = new Uint32Array(ASTAR_CELL_COUNT);
const _astarG = new Float32Array(ASTAR_CELL_COUNT);
const _astarCameFrom = new Int32Array(ASTAR_CELL_COUNT);
const _astarHeapKeys: number[] = [];
const _astarHeapF: number[] = [];
let _astarRunId = 1;

const ASTAR_DIRS: [number, number, number][] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, 1.414],
  [1, -1, 1.414],
  [-1, 1, 1.414],
  [-1, -1, 1.414],
];

function pushAstarHeap(key: number, f: number) {
  _astarHeapKeys.push(key);
  _astarHeapF.push(f);
  let i = _astarHeapKeys.length - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (_astarHeapF[p] <= _astarHeapF[i]) break;
    const tk = _astarHeapKeys[p];
    _astarHeapKeys[p] = _astarHeapKeys[i];
    _astarHeapKeys[i] = tk;
    const tf = _astarHeapF[p];
    _astarHeapF[p] = _astarHeapF[i];
    _astarHeapF[i] = tf;
    i = p;
  }
}

function popAstarHeap(): number {
  const top = _astarHeapKeys[0];
  const lastK = _astarHeapKeys.pop()!;
  const lastF = _astarHeapF.pop()!;
  const n = _astarHeapKeys.length;
  if (n > 0) {
    _astarHeapKeys[0] = lastK;
    _astarHeapF[0] = lastF;
    let i = 0;
    while (true) {
      const l = i * 2 + 1;
      const r = l + 1;
      let sm = i;
      if (l < n && _astarHeapF[l] < _astarHeapF[sm]) sm = l;
      if (r < n && _astarHeapF[r] < _astarHeapF[sm]) sm = r;
      if (sm === i) break;
      const tk = _astarHeapKeys[i];
      _astarHeapKeys[i] = _astarHeapKeys[sm];
      _astarHeapKeys[sm] = tk;
      const tf = _astarHeapF[i];
      _astarHeapF[i] = _astarHeapF[sm];
      _astarHeapF[sm] = tf;
      i = sm;
    }
  }
  return top;
}

/**
 * Fast 8-directional A* Pathfinder over the active floor tile grid with corner-cutting prevention.
 */
export function findPathWorld(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  maxExpanded = 480,
  floor: FloorId = 0,
  isDynamicallyBlocked?: (worldX: number, worldZ: number) => boolean
): { x: number; z: number }[] {
  buildGrid();
  const f = normalizeFloor(floor);
  const floorCells = getFloorArray(f);
  const start = worldToGrid(fromX, fromZ);
  let goal = worldToGrid(toX, toZ);

  if (start.gx === goal.gx && start.gz === goal.gz) return [];

  const isTileBlocked = (gx: number, gz: number): boolean => {
    const cell = getTileAtGrid(gx, gz, f);
    if (!cell.walkable) return true;
    if (isDynamicallyBlocked) {
      const wp = gridToWorld(gx, gz);
      if (isDynamicallyBlocked(wp.x, wp.z)) return true;
    }
    return false;
  };

  // If goal tile is blocked by terrain or a blocking entity, snap to closest open neighbor
  if (isTileBlocked(goal.gx, goal.gz)) {
    let best: GridPoint | null = null;
    let bestD = Infinity;
    for (let r = 1; r <= 6 && !best; r++) {
      for (let ox = -r; ox <= r; ox++) {
        for (let oz = -r; oz <= r; oz++) {
          const nx = goal.gx + ox;
          const nz = goal.gz + oz;
          if (isTileBlocked(nx, nz)) continue;
          const d = Math.hypot(nx - start.gx, nz - start.gz);
          if (d < bestD) {
            bestD = d;
            best = { gx: nx, gz: nz };
          }
        }
      }
    }
    if (!best) return [];
    goal = best;
    if (start.gx === goal.gx && start.gz === goal.gz) return [];
  }

  const startKey = idxOf(start.gx, start.gz);
  const goalKey = idxOf(goal.gx, goal.gz);

  _astarRunId++;
  if (_astarRunId >= 0x7fffffff) {
    _astarStamp.fill(0);
    _astarClosed.fill(0);
    _astarRunId = 1;
  }
  const runId = _astarRunId;

  _astarHeapKeys.length = 0;
  _astarHeapF.length = 0;
  _astarStamp[startKey] = runId;
  _astarG[startKey] = 0;
  _astarCameFrom[startKey] = -1;
  pushAstarHeap(startKey, Math.hypot(goal.gx - start.gx, goal.gz - start.gz));

  let expanded = 0;
  let bestClosestKey = startKey;
  let bestClosestH = Math.hypot(goal.gx - start.gx, goal.gz - start.gz);

  while (_astarHeapKeys.length > 0 && expanded < maxExpanded) {
    const cur = popAstarHeap();
    if (_astarClosed[cur] === runId) continue;
    _astarClosed[cur] = runId;
    expanded++;

    if (cur === goalKey) {
      bestClosestKey = cur;
      break;
    }

    const cgx = cur % GRID_WIDTH;
    const cgz = Math.floor(cur / GRID_WIDTH);
    const curH = Math.hypot(goal.gx - cgx, goal.gz - cgz);
    if (curH < bestClosestH) {
      bestClosestH = curH;
      bestClosestKey = cur;
    }

    const curCell = floorCells[cur];
    const curG = _astarG[cur];

    for (let i = 0; i < ASTAR_DIRS.length; i++) {
      const dir = ASTAR_DIRS[i];
      const dx = dir[0];
      const dz = dir[1];
      const cost = dir[2];
      const ngx = cgx + dx;
      const ngz = cgz + dz;
      if (ngx < 0 || ngx >= GRID_WIDTH || ngz < 0 || ngz >= GRID_HEIGHT) continue;
      const nKey = idxOf(ngx, ngz);
      if (_astarClosed[nKey] === runId) continue;

      const nCell = floorCells[nKey];
      if (!nCell || !nCell.walkable) continue;
      if (isDynamicallyBlocked && nKey !== goalKey) {
        const wp = gridToWorld(ngx, ngz);
        if (isDynamicallyBlocked(wp.x, wp.z)) continue;
      }

      if (dx !== 0 && dz !== 0) {
        if (
          !getTileAtGrid(cgx + dx, cgz, f).walkable ||
          !getTileAtGrid(cgx, cgz + dz, f).walkable
        ) {
          continue;
        }
        if (isDynamicallyBlocked) {
          const wpX = gridToWorld(cgx + dx, cgz);
          const wpZ = gridToWorld(cgx, cgz + dz);
          if (isDynamicallyBlocked(wpX.x, wpX.z) && isDynamicallyBlocked(wpZ.x, wpZ.z)) {
            continue;
          }
        }
      }

      if (nCell.level !== curCell.level && curCell.kind !== 'stairs' && nCell.kind !== 'stairs') {
        continue;
      }

      const tentativeG = curG + cost;
      const prevG = _astarStamp[nKey] === runId ? _astarG[nKey] : 1e9;
      if (tentativeG < prevG) {
        _astarStamp[nKey] = runId;
        _astarCameFrom[nKey] = cur;
        _astarG[nKey] = tentativeG;
        const h = Math.hypot(goal.gx - ngx, goal.gz - ngz);
        pushAstarHeap(nKey, tentativeG + h);
      }
    }
  }

  const result: { x: number; z: number }[] = [];
  let trace = bestClosestKey;
  while (trace !== -1 && trace !== startKey && _astarStamp[trace] === runId) {
    const gx = trace % GRID_WIDTH;
    const gz = Math.floor(trace / GRID_WIDTH);
    result.push(gridToWorld(gx, gz));
    trace = _astarCameFrom[trace];
  }
  result.reverse();
  return result;
}
