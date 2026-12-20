/**
 * Deterministic Eternal Realms Multi-Floor 2D Tile Grid (-3..0),
 * Elevation Map, A* Pathfinder, Stair Portals, and Bresenham Line-of-Sight
 * shared by Server & Three.js Client.
 */

export const TILE_SIZE = 2; // 2 meters per world tile

// Legacy square reference kept for backwards compatibility with older callers
export const GRID_HALF = 52;
export const GRID_SIZE = GRID_HALF * 2;

// Expanded rectangular world grid covering Eldoria + West Harbor + Azure Sea + Port Solis + Aetherport + Darkwood Forest
export const GRID_MIN_TX = -68; // -136m
export const GRID_MAX_TX = 268; // +538m
export const GRID_MIN_TZ = -56; // -112m
export const GRID_MAX_TZ = 55;  // +112m
export const GRID_WIDTH = GRID_MAX_TX - GRID_MIN_TX + 1;  // 337 tiles (674m)
export const GRID_HEIGHT = GRID_MAX_TZ - GRID_MIN_TZ + 1; // 112 tiles (224m)

export const WORLD_MIN_X = GRID_MIN_TX * TILE_SIZE;
export const WORLD_MAX_X = (GRID_MAX_TX + 1) * TILE_SIZE;
export const WORLD_MIN_Z = GRID_MIN_TZ * TILE_SIZE;
export const WORLD_MAX_Z = (GRID_MAX_TZ + 1) * TILE_SIZE;

export type FloorId = 0 | -1 | -2 | -3;
export const FLOOR_IDS: FloorId[] = [0, -1, -2, -3];

export function normalizeFloor(raw: unknown): FloorId {
  const n = Math.round(Number(raw) || 0);
  if (n <= -3) return -3;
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
  // 1. Default grass wilderness across Eldoria mainland
  fillRect(GRID_MIN_TX, GRID_MIN_TZ, GRID_MAX_TX, GRID_MAX_TZ, 'grass', 0);

  // Outer perimeter borders: West sea (-68..-50), North/South mountain walls, Far East coast cliff (266..268)
  fillRect(GRID_MIN_TX, GRID_MIN_TZ, -50, GRID_MAX_TZ, 'water', 0, 'Western Sea');
  for (let tx = GRID_MIN_TX; tx <= GRID_MAX_TX; tx++) {
    for (let b = 0; b < 3; b++) {
      setTile(tx, GRID_MIN_TZ + b, 'wall', 1);
      setTile(tx, GRID_MAX_TZ - b, 'wall', 1);
    }
  }
  for (let tz = GRID_MIN_TZ; tz <= GRID_MAX_TZ; tz++) {
    setTile(GRID_MAX_TX - 1, tz, 'wall', 1);
    setTile(GRID_MAX_TX, tz, 'wall', 1);
  }
  fillRect(149, GRID_MIN_TZ, 168, GRID_MAX_TZ, 'water', 0, 'Aether Sea');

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

  // 12. AZURE SEA CHANNEL (tx: 46..72) — separates Eldoria Mainland & Port Solis Continent
  fillRect(46, GRID_MIN_TZ, 72, GRID_MAX_TZ, 'water', 0, 'Azure Sea');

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
    const tz = Math.floor(GRID_MIN_TZ + 4 + rand() * (GRID_HEIGHT - 8));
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
}

function buildGrid() {
  if (initialized) return;
  initialized = true;
  WORLD_STAIRS_INTERNAL.length = 0;
  buildSurfaceFloor();
  buildUndergroundFloors();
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
  zone: import('./gameData').ZoneId;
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
];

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
  return false;
}

/**
 * Exact Eternal Realms sub-region name for HUD display.
 */
export function getLandmarkAt(x: number, z: number, floor: FloorId = 0): string {
  const f = normalizeFloor(floor);
  const cell = getTileAtWorld(x, z, f);
  if (cell.landmark) return f < 0 ? `${cell.landmark} (Floor ${f})` : cell.landmark;
  if (f < 0) return `Subterranean Caverns (Floor ${f})`;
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
  floor: FloorId = 0
): { x: number; z: number }[] {
  buildGrid();
  const f = normalizeFloor(floor);
  const floorCells = getFloorArray(f);
  const start = worldToGrid(fromX, fromZ);
  let goal = worldToGrid(toX, toZ);

  if (start.gx === goal.gx && start.gz === goal.gz) return [];

  // If goal tile is blocked, snap to closest walkable neighbor
  if (!getTileAtGrid(goal.gx, goal.gz, f).walkable) {
    let best: GridPoint | null = null;
    let bestD = Infinity;
    for (let r = 1; r <= 6 && !best; r++) {
      for (let ox = -r; ox <= r; ox++) {
        for (let oz = -r; oz <= r; oz++) {
          const nx = goal.gx + ox;
          const nz = goal.gz + oz;
          if (!getTileAtGrid(nx, nz, f).walkable) continue;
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

      if (dx !== 0 && dz !== 0) {
        if (!getTileAtGrid(cgx + dx, cgz, f).walkable || !getTileAtGrid(cgx, cgz + dz, f).walkable) {
          continue;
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
