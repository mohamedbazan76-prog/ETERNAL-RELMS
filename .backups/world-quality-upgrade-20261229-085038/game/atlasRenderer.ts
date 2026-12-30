import {
  GRID_HEIGHT,
  GRID_MIN_TX,
  GRID_MIN_TZ,
  GRID_WIDTH,
  TILE_SIZE,
  WORLD_MAX_X,
  WORLD_MAX_Z,
  WORLD_MIN_X,
  WORLD_MIN_Z,
  getGridCells,
  normalizeFloor,
  type FloorId,
  type TileKind,
} from '../shared/worldGrid';

export const ATLAS_CELL_PX = 3;

export const ATLAS_REGION_LABELS: {
  name: string;
  sub?: string;
  x: number;
  z: number;
  kind: 'city' | 'region' | 'poi';
  priority: number;
  minZoom?: number;
  accent?: string;
}[] = [
  // Tier 1: Major Cities (always visible)
  { name: 'ELDORIA', sub: 'Capital · Safe', x: 0, z: 0, kind: 'city', priority: 100, accent: '#fde68a' },
  { name: 'CITY OF EGYPT', sub: 'Safe Zone', x: 145, z: -478, kind: 'city', priority: 98, accent: '#fde68a' },
  { name: 'PORT SOLIS', sub: 'Safe Harbor', x: 172, z: 0, kind: 'city', priority: 96, accent: '#fde68a' },
  { name: 'AETHERPORT', sub: 'Safe City', x: 394, z: 0, kind: 'city', priority: 95, accent: '#fde68a' },
  { name: 'FROZEN HARBOR', sub: 'Safe · 30d Premium', x: 748, z: 1, kind: 'city', priority: 94, accent: '#7dd3fc' },
  { name: 'AURELION', sub: 'Safe · 30d Premium', x: 787, z: -439, kind: 'city', priority: 94, accent: '#fde68a' },
  { name: 'SYLVARIS', sub: 'Safe · 30d Premium', x: 1087, z: -395, kind: 'city', priority: 94, accent: '#6ee7b7' },
  { name: 'AZRAKAR', sub: 'Safe · 30d Premium', x: 1339, z: -395, kind: 'city', priority: 94, accent: '#fbbf24' },
  { name: 'FROSTHAVEN', sub: 'Safe · 30d Premium', x: 781, z: -223, kind: 'city', priority: 94, accent: '#bae6fd' },
  { name: 'DREADMOOR', sub: 'Safe · 30d Premium', x: 1087, z: -49, kind: 'city', priority: 94, accent: '#c4b5fd' },

  // Tier 2: Major Regions (always visible)
  { name: 'NORTH DESERT', sub: 'Lv.45–100', x: 178, z: -292, kind: 'region', priority: 86, accent: '#f6cf83' },
  { name: 'DARKWOOD', sub: 'Lv.50–60', x: 496, z: 18, kind: 'region', priority: 84, accent: '#86efac' },
  { name: 'IRONFIST CAMP', sub: 'Lv.20–40', x: 608, z: -12, kind: 'region', priority: 85, accent: '#fca5a5' },
  { name: 'GLACIAL RIDGE', sub: 'Lv.8–30', x: 780, z: -76, kind: 'region', priority: 83, accent: '#bae6fd' },
  { name: 'FROSTWOOD', sub: 'Lv.30–60', x: 836, z: 68, kind: 'region', priority: 83, accent: '#a5f3fc' },
  { name: 'ICE CITADEL', sub: 'Lv.60–90', x: 920, z: -64, kind: 'region', priority: 82, accent: '#93c5fd' },
  { name: 'FROST SANCTUM', sub: 'Lv.120–150', x: 944, z: 36, kind: 'region', priority: 84, accent: '#67e8f9' },
  { name: 'SUNCREST PLAINS', sub: 'Lv.10–44', x: 904, z: -468, kind: 'region', priority: 83, accent: '#fde68a' },
  { name: 'EMERALD GLADE', sub: 'Lv.20–64', x: 1185, z: -348, kind: 'region', priority: 83, accent: '#6ee7b7' },
  { name: 'TWIN PYRAMIDS', sub: 'Lv.40–94', x: 1437, z: -348, kind: 'region', priority: 83, accent: '#f6cf83' },
  { name: 'FROZEN LAKES', sub: 'Lv.50–108', x: 902, z: -235, kind: 'region', priority: 83, accent: '#bae6fd' },
  { name: 'HAUNTED STREETS', sub: 'Lv.65–122', x: 1245, z: -68, kind: 'region', priority: 83, accent: '#d8b4fe' },
  { name: 'FROSTPEAK', sub: 'Snow', x: -64, z: -64, kind: 'region', priority: 82, accent: '#bae6fd' },
  { name: 'VENOM MARSH', sub: 'Swamp', x: 66, z: -64, kind: 'region', priority: 80, accent: '#a3e635' },
  { name: 'CATACOMBS', x: -64, z: 68, kind: 'region', priority: 78, accent: '#d8b4fe' },
  { name: 'INFERNAL ABYSS', x: 66, z: 68, kind: 'region', priority: 76, accent: '#fca5a5' },

  // Tier 3: Iconic POIs & Sub-regions (revealed as zoom increases or if space permits)
  { name: 'RIMEPK CAVERNS', sub: 'Floors -1..-3', x: 904, z: 42, kind: 'poi', priority: 67, minZoom: 1.0, accent: '#67e8f9' },
  { name: 'NILE RIVER', x: 146, z: -546, kind: 'poi', priority: 66, minZoom: 1.0, accent: '#7dd3fc' },
  { name: 'GREAT PYRAMIDS', x: 358, z: -474, kind: 'poi', priority: 65, minZoom: 1.0, accent: '#fde68a' },
  { name: 'REST OASIS', sub: 'Safe Camp', x: 124, z: -238, kind: 'poi', priority: 64, minZoom: 1.0, accent: '#6ee7b7' },
  { name: 'ROAD TO EGYPT', sub: 'Lv.45–60', x: 148, z: -158, kind: 'poi', priority: 62, minZoom: 1.15, accent: '#fbbf24' },
  { name: 'WEST HARBOR', x: -114, z: -42, kind: 'poi', priority: 60, minZoom: 1.3, accent: '#bae6fd' },
  { name: 'SPHINX', x: 264, z: -424, kind: 'poi', priority: 58, minZoom: 1.35, accent: '#fde68a' },
  { name: 'CORAL SHORES', x: 192, z: -70, kind: 'poi', priority: 56, minZoom: 1.35, accent: '#67e8f9' },
  { name: 'CORSAIR COVE', x: 268, z: -8, kind: 'poi', priority: 54, minZoom: 1.45, accent: '#cbd5e1' },
  { name: 'ABYSSAL REEF', x: 256, z: 78, kind: 'poi', priority: 52, minZoom: 1.45, accent: '#7dd3fc' },
  { name: 'WADI OASIS', x: 193, z: -269, kind: 'poi', priority: 50, minZoom: 1.55, accent: '#6ee7b7' },
  { name: 'SCARAB BADLANDS', x: 152, z: -184, kind: 'poi', priority: 46, minZoom: 1.75, accent: '#f5c678' },
  { name: 'SCORPION GULCH', x: 352, z: -184, kind: 'poi', priority: 46, minZoom: 1.75, accent: '#f5c678' },
  { name: 'OBELISK TERRACE', x: 140, z: -344, kind: 'poi', priority: 45, minZoom: 1.75, accent: '#fde68a' },
  { name: 'NECROPOLIS', x: 296, z: -454, kind: 'poi', priority: 44, minZoom: 1.85, accent: '#fca5a5' },
  { name: 'ANUBIS PYRAMID', x: -24, z: -464, kind: 'poi', priority: 44, minZoom: 1.65, accent: '#fde68a' },
  { name: 'NILE MARSH', x: -16, z: -494, kind: 'poi', priority: 42, minZoom: 1.8, accent: '#86efac' },
];

// Exact world-coordinate waypoints matching the winding Caravan Road to Egypt in worldGrid.ts
export const ROAD_TO_EGYPT_WAYPOINTS: readonly [number, number][] = [
  [2, -35],
  [43, -35],
  [43, -112],
  [43, -160],
  [480, -160],
  [480, -256],
  [-84, -256],
  [-84, -340],
  [380, -340],
  [380, -396],
  [136, -396],
  [136, -414],
];

const SAFE_ZONE_RECTS: readonly [number, number, number, number][] = [
  [-26, -26, 26, 26], // Eldoria Citadel
  [-134, -56, -94, -28], // Eldoria West Harbor
  [134, -36, 205, 36], // Port Solis
  [322, -52, 436, 52], // Aetherport Showcase City
  [52, -550, 238, -412], // City of Egypt & Nile Harbor
  [112, -248, 136, -232], // Caravan Rest Oasis
  [710, -44, 790, 44], // Frozen Harbor Town (Premium Ice Hub)
];

type RGB = [number, number, number];

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function mixRgb(a: RGB, b: RGB, t: number): RGB {
  const k = t < 0 ? 0 : t > 1 ? 1 : t;
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1)));
  return t * t * (3 - 2 * t);
}

// Fast deterministic integer hash for procedural micro-texture & dune shading
function hash2(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

// Biome region weights using smooth blended edges (visual only — zero world changes)
function sampleBiomeWeights(wx: number, wz: number) {
  const desert = smoothstep(-95, -135, wz) * (1 - smoothstep(696, 712, wx));
  const frost = Math.max(0, 1 - Math.hypot(wx + 66, wz + 64) / 76) * (1 - desert * 0.85);
  const marsh = Math.max(0, 1 - Math.hypot(wx - 66, wz + 64) / 70) * (1 - desert * 0.85);
  const catacomb = Math.max(0, 1 - Math.hypot(wx + 66, wz - 68) / 74);
  const infernal = Math.max(0, 1 - Math.hypot(wx - 66, wz - 68) / 74);
  const darkwood = smoothstep(415, 468, wx) * (1 - smoothstep(524, 540, wx)) * (1 - desert * 0.9);
  const ironfist = smoothstep(526, 544, wx) * (1 - smoothstep(684, 704, wx)) * (1 - desert * 0.95);
  const iceContinent = smoothstep(696, 712, wx) * (1 - smoothstep(992, 1004, wx)) * (wz > -120 ? 1 : 0);
  const nileBank =
    wx > -8 && wx < 310 && wz > -562 && wz < -516
      ? Math.max(0, 1 - Math.abs(wz + 544) / 28)
      : 0;
  return { desert, frost, marsh, catacomb, infernal, darkwood, ironfist, iceContinent, nileBank };
}

function getFiveCityAtlasColor(kind: TileKind, wx: number, wz: number): RGB | null {
  if (kind === 'water' || kind === 'stairs') return null;
  // Aurelion (Gold & Sunlit Marble Capital)
  if (wx >= 706 && wx <= 982 && wz >= -554 && wz <= -352) {
    if (kind === 'wall') return [184, 152, 88];
    if (kind === 'cobble') return [228, 214, 182];
    if (kind === 'sandstone') return [236, 198, 112];
    if (kind === 'grass') return [114, 162, 86];
    if (kind === 'tree') return [48, 104, 56];
    return [198, 178, 134];
  }
  // Sylvaris (Emerald Canopy Sanctuary)
  if (wx >= 996 && wx <= 1250 && wz >= -550 && wz <= -248) {
    if (kind === 'wall') return [32, 92, 68];
    if (kind === 'grass') return [34, 156, 108];
    if (kind === 'tree') return [18, 112, 74];
    if (kind === 'floor_wood') return [126, 98, 64];
    return [68, 148, 104];
  }
  // Azrakar (Warm Sunken Sands & Amber Sandstone)
  if (wx >= 1252 && wx <= 1510 && wz >= -550 && wz <= -248) {
    if (kind === 'wall') return [168, 104, 48];
    if (kind === 'sandstone') return [232, 174, 92];
    if (kind === 'cobble') return [214, 162, 98];
    if (kind === 'tree') return [56, 122, 58];
    return [218, 162, 86];
  }
  // Frosthaven (Snowy Northern Fortress)
  if (wx >= 706 && wx <= 982 && wz >= -344 && wz <= -132) {
    if (kind === 'wall') return [92, 136, 178];
    if (kind === 'grass') return [218, 236, 250];
    if (kind === 'cobble') return [176, 206, 232];
    if (kind === 'sandstone') return [192, 224, 246];
    if (kind === 'tree') return [94, 146, 176];
    return [154, 192, 222];
  }
  // Dreadmoor (Gothic Obsidian & Haunted Violet)
  if (wx >= 996 && wx <= 1384 && wz >= -240 && wz <= 112) {
    if (kind === 'wall') return [48, 34, 64];
    if (kind === 'basalt') return [62, 48, 78];
    if (kind === 'cobble') return [98, 82, 118];
    if (kind === 'tree') return [42, 32, 54];
    return [76, 58, 94];
  }
  return null;
}

function getBaseTileColor(
  kind: TileKind,
  floor: FloorId,
  wx: number,
  wz: number,
  w: ReturnType<typeof sampleBiomeWeights>
): RGB {
  if (floor < 0) {
    // Underground themed stone palettes (warm sandstone crypts beneath Egypt, gothic violet-slate beneath Forgotten Cathedral, glacial blue beneath Rimepeak)
    const isRimepeak = wx >= 706 && wz > -114;
    const isDesertCrypt = !isRimepeak && wz < -118;
    const isCathedral = !isRimepeak && (floor <= -4 || (wx >= 348 && wx <= 526 && wz >= -96 && wz <= 102));
    const depthShade = floor <= -5 ? 0.72 : floor === -4 ? 0.76 : floor === -3 ? 0.78 : floor === -2 ? 0.88 : 1.0;
    let c: RGB;
    switch (kind) {
      case 'cobble':
        c = isRimepeak ? [138, 178, 212] : isDesertCrypt ? [168, 134, 86] : isCathedral ? [122, 102, 146] : [112, 108, 120];
        break;
      case 'sandstone':
        c = isRimepeak ? [174, 214, 238] : [184, 144, 92];
        break;
      case 'basalt':
        c = isRimepeak ? [78, 114, 152] : isDesertCrypt ? [98, 78, 66] : isCathedral ? [82, 56, 104] : [68, 60, 82];
        break;
      case 'dirt':
        c = isRimepeak ? [102, 138, 172] : isDesertCrypt ? [136, 98, 60] : isCathedral ? [96, 68, 90] : [92, 74, 62];
        break;
      case 'floor_wood':
        c = isRimepeak ? [116, 134, 154] : [124, 86, 52];
        break;
      case 'water':
        c = isRimepeak ? [38, 144, 198] : isDesertCrypt ? [32, 108, 128] : isCathedral ? [56, 38, 108] : [28, 72, 118];
        break;
      case 'stairs':
        c = [245, 178, 48];
        break;
      case 'wall':
        c = isRimepeak ? [34, 58, 92] : isDesertCrypt ? [56, 42, 30] : isCathedral ? [24, 16, 36] : [28, 26, 38];
        break;
      default:
        c = isRimepeak ? [96, 138, 176] : isDesertCrypt ? [116, 88, 56] : [64, 60, 74];
    }
    return [c[0] * depthShade, c[1] * depthShade, c[2] * depthShade];
  }

  // Surface Floor 0 rich regional palettes
  if (kind === 'water') {
    const isNile = wz < -515;
    if (isNile) return [28, 126, 152];
    const isOasis = wz < -118 && wz >= -515;
    if (isOasis) return [42, 152, 162];
    if (w.iceContinent > 0.1) return mixRgb([20, 68, 122], [32, 118, 168], w.iceContinent);
    // Coral Shores turquoise tint near (192, -70)
    const coral = Math.max(0, 1 - Math.hypot(wx - 190, wz + 68) / 115);
    return mixRgb([20, 68, 122], [38, 142, 164], coral);
  }

  if (kind === 'stairs') return [245, 178, 48];

  const fiveCityColor = getFiveCityAtlasColor(kind, wx, wz);
  if (fiveCityColor) return fiveCityColor;

  if (kind === 'grass') {
    let c: RGB = [72, 126, 66]; // sunlit Eldoria meadow
    if (w.nileBank > 0) c = mixRgb(c, [76, 142, 70], w.nileBank * 0.9);
    if (w.desert > 0) c = mixRgb(c, [94, 144, 72], w.desert * 0.6); // oases
    if (w.frost > 0) c = mixRgb(c, [202, 224, 240], smoothstep(0.08, 0.65, w.frost));
    if (w.marsh > 0) c = mixRgb(c, [58, 92, 54], smoothstep(0.08, 0.65, w.marsh));
    if (w.catacomb > 0) c = mixRgb(c, [76, 70, 84], smoothstep(0.08, 0.65, w.catacomb));
    if (w.infernal > 0) c = mixRgb(c, [86, 54, 44], smoothstep(0.08, 0.65, w.infernal));
    if (w.darkwood > 0) c = mixRgb(c, [34, 76, 48], w.darkwood * 0.9);
    if (w.ironfist > 0) c = mixRgb(c, [88, 132, 60], w.ironfist * 0.9);
    if (w.iceContinent > 0) c = mixRgb(c, [214, 234, 248], w.iceContinent);
    return c;
  }

  if (kind === 'tree') {
    let c: RGB = [34, 80, 42];
    if (w.frost > 0) c = mixRgb(c, [132, 164, 184], smoothstep(0.1, 0.65, w.frost));
    if (w.marsh > 0) c = mixRgb(c, [38, 66, 40], smoothstep(0.1, 0.65, w.marsh));
    if (w.darkwood > 0) c = mixRgb(c, [20, 52, 34], w.darkwood);
    if (w.desert > 0) c = mixRgb(c, [52, 108, 48], w.desert * 0.8); // date palms
    if (w.infernal > 0) c = mixRgb(c, [58, 34, 28], w.infernal * 0.8);
    if (w.iceContinent > 0) c = mixRgb(c, [122, 168, 198], w.iceContinent);
    return c;
  }

  if (kind === 'sandstone') {
    let c: RGB = [196, 174, 128];
    if (w.desert > 0) c = mixRgb(c, [218, 178, 108], w.desert * 0.85);
    if (w.frost > 0) c = mixRgb(c, [208, 224, 236], w.frost * 0.7);
    if (wx > 120 && wx < 445 && wz > -60 && wz < 60) {
      // Port Solis / Aetherport sunlit Mediterranean limestone
      c = mixRgb(c, [206, 194, 168], 0.7);
    }
    if (w.iceContinent > 0) c = mixRgb(c, [186, 224, 246], w.iceContinent * 0.92);
    return c;
  }

  if (kind === 'cobble') {
    let c: RGB = [152, 146, 134];
    if (w.desert > 0) c = mixRgb(c, [196, 166, 114], w.desert * 0.65);
    if (w.frost > 0) c = mixRgb(c, [168, 184, 198], w.frost * 0.55);
    if (wx > 125 && wx < 680 && wz > -60 && wz < 60) {
      c = mixRgb(c, [182, 172, 152], 0.55);
    }
    if (w.iceContinent > 0) c = mixRgb(c, [172, 202, 226], w.iceContinent * 0.9);
    return c;
  }

  if (kind === 'dirt') {
    let c: RGB = [132, 100, 68];
    if (w.desert > 0) c = mixRgb(c, [178, 128, 72], w.desert * 0.75);
    if (w.marsh > 0) c = mixRgb(c, [84, 78, 52], w.marsh * 0.65);
    if (w.infernal > 0) c = mixRgb(c, [96, 52, 38], w.infernal * 0.75);
    if (w.iceContinent > 0) c = mixRgb(c, [146, 174, 198], w.iceContinent * 0.92);
    return c;
  }

  if (kind === 'floor_wood') return w.iceContinent > 0.3 ? [116, 132, 148] : [134, 94, 56];

  if (kind === 'basalt') {
    let c: RGB = [74, 68, 82];
    if (w.infernal > 0) c = mixRgb(c, [96, 46, 36], w.infernal * 0.65);
    if (w.iceContinent > 0) c = mixRgb(c, [86, 126, 168], w.iceContinent * 0.9);
    return c;
  }

  // Wall / mountain / mesa ridge
  let c: RGB = [54, 56, 66];
  if (w.desert > 0) c = mixRgb(c, [138, 92, 54], w.desert * 0.85); // red sandstone mesas
  if (w.frost > 0) c = mixRgb(c, [112, 134, 156], smoothstep(0.1, 0.7, w.frost));
  if (w.marsh > 0) c = mixRgb(c, [44, 54, 42], w.marsh * 0.7);
  if (w.infernal > 0) c = mixRgb(c, [58, 30, 26], w.infernal * 0.75);
  if (w.catacomb > 0) c = mixRgb(c, [52, 46, 64], w.catacomb * 0.7);
  if (w.iceContinent > 0) c = mixRgb(c, [94, 138, 178], w.iceContinent * 0.95);
  return c;
}

export function getAtlasBackdropColor(floor: FloorId): string {
  return normalizeFloor(floor) < 0 ? '#09080f' : '#0f2c4a';
}

const atlasBitmapCache = new Map<FloorId, HTMLCanvasElement>();

function drawPyramidGraphic(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  radius: number,
  highlightColor: string
) {
  // Ground cast shadow (SE)
  ctx.fillStyle = 'rgba(28, 16, 6, 0.42)';
  ctx.beginPath();
  ctx.moveTo(px + radius * 0.9, py - radius * 0.3);
  ctx.lineTo(px + radius * 1.45, py + radius * 0.35);
  ctx.lineTo(px + radius * 0.3, py + radius * 1.3);
  ctx.lineTo(px - radius * 0.6, py + radius * 0.95);
  ctx.closePath();
  ctx.fill();

  const nw: [number, number] = [px - radius, py - radius];
  const ne: [number, number] = [px + radius, py - radius];
  const se: [number, number] = [px + radius, py + radius];
  const sw: [number, number] = [px - radius, py + radius];
  const apex: [number, number] = [px - radius * 0.06, py - radius * 0.14];

  // 4 shaded pyramid faces (NW sunlit, SW warm, NE mid, SE shadowed)
  const faces: [[number, number], [number, number], string][] = [
    [nw, ne, '#f4d998'],
    [sw, nw, '#e3be76'],
    [ne, se, '#ba8b46'],
    [se, sw, '#8c612a'],
  ];
  for (const [p1, p2, col] of faces) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(apex[0], apex[1]);
    ctx.lineTo(p1[0], p1[1]);
    ctx.lineTo(p2[0], p2[1]);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(54, 34, 12, 0.72)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(nw[0], nw[1], radius * 2, radius * 2);

  // Subtle gilded pyramidion capstone
  ctx.fillStyle = highlightColor;
  ctx.beginPath();
  ctx.arc(apex[0], apex[1], Math.max(1.8, radius * 0.12), 0, Math.PI * 2);
  ctx.fill();
}

function drawSphinxGraphic(ctx: CanvasRenderingContext2D, px: number, py: number, s: number) {
  ctx.save();
  ctx.translate(px, py);
  ctx.fillStyle = 'rgba(28, 16, 6, 0.4)';
  ctx.fillRect(-s * 1.15 + 2, -s * 0.45 + 2, s * 2.3, s * 0.9);
  ctx.fillStyle = '#dcb572';
  ctx.strokeStyle = 'rgba(54, 34, 12, 0.78)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(-s * 1.15, -s * 0.45, s * 2.3, s * 0.9, 2);
  ctx.fill();
  ctx.stroke();
  // Head & nemes silhouette
  ctx.fillStyle = '#f3d58d';
  ctx.beginPath();
  ctx.arc(-s * 0.7, 0, s * 0.48, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function getAtlasTerrainCanvas(floor: FloorId): HTMLCanvasElement {
  const f = normalizeFloor(floor);
  const existing = atlasBitmapCache.get(f);
  if (existing) return existing;

  const scale = ATLAS_CELL_PX;
  const wPx = GRID_WIDTH * scale;
  const hPx = GRID_HEIGHT * scale;
  const canvas = document.createElement('canvas');
  canvas.width = wPx;
  canvas.height = hPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const cells = getGridCells(f);
  const img = ctx.createImageData(wPx, hPx);
  const data = img.data;

  // Pre-build a compact float height/water lookup for fast relief shading & shore foam
  const nCells = GRID_WIDTH * GRID_HEIGHT;
  const waterMask = new Uint8Array(nCells);
  const wallMask = new Uint8Array(nCells);
  const levelArr = new Int8Array(nCells);
  for (let i = 0; i < nCells; i++) {
    const c = cells[i];
    if (!c) continue;
    waterMask[i] = c.kind === 'water' ? 1 : 0;
    wallMask[i] = c.kind === 'wall' ? 1 : 0;
    levelArr[i] = c.level || 0;
  }

  for (let gz = 0; gz < GRID_HEIGHT; gz++) {
    const rowOff = gz * GRID_WIDTH;
    const wz = (GRID_MIN_TZ + gz + 0.5) * TILE_SIZE;
    for (let gx = 0; gx < GRID_WIDTH; gx++) {
      const idx = rowOff + gx;
      const cell = cells[idx];
      if (!cell) continue;
      const wx = (GRID_MIN_TX + gx + 0.5) * TILE_SIZE;
      const bio = sampleBiomeWeights(wx, wz);

      let rgb = getBaseTileColor(cell.kind, f, wx, wz, bio);

      // Soft neighbor blending on non-wall, non-water tiles to eliminate hard biome seams
      if (cell.kind !== 'wall' && cell.kind !== 'water' && cell.kind !== 'stairs') {
        let rr = rgb[0] * 2.0;
        let gg = rgb[1] * 2.0;
        let bb = rgb[2] * 2.0;
        let wt = 2.0;
        const dirs = [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ];
        for (let d = 0; d < 4; d++) {
          const nx = gx + dirs[d][0];
          const nz = gz + dirs[d][1];
          if (nx < 0 || nx >= GRID_WIDTH || nz < 0 || nz >= GRID_HEIGHT) continue;
          const nc = cells[nz * GRID_WIDTH + nx];
          if (!nc || nc.kind === 'wall' || nc.kind === 'water' || nc.kind === 'stairs') continue;
          if (nc.kind !== cell.kind) {
            const nwx = (GRID_MIN_TX + nx + 0.5) * TILE_SIZE;
            const nwz = (GRID_MIN_TZ + nz + 0.5) * TILE_SIZE;
            const nRgb = getBaseTileColor(nc.kind, f, nwx, nwz, sampleBiomeWeights(nwx, nwz));
            rr += nRgb[0] * 0.45;
            gg += nRgb[1] * 0.45;
            bb += nRgb[2] * 0.45;
            wt += 0.45;
          }
        }
        rgb = [rr / wt, gg / wt, bb / wt];
      }

      // Check water distance for shoreline foam & depth shading
      let nearLand = false;
      let deepWater = false;
      if (cell.kind === 'water') {
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = gx + dx;
            const nz = gz + dz;
            if (nx < 0 || nx >= GRID_WIDTH || nz < 0 || nz >= GRID_HEIGHT) continue;
            if (!waterMask[nz * GRID_WIDTH + nx]) nearLand = true;
          }
        }
        if (!nearLand) {
          let allWater2 = true;
          for (let dz = -2; dz <= 2 && allWater2; dz += 2) {
            for (let dx = -2; dx <= 2; dx += 2) {
              const nx = gx + dx;
              const nz = gz + dz;
              if (nx >= 0 && nx < GRID_WIDTH && nz >= 0 && nz < GRID_HEIGHT) {
                if (!waterMask[nz * GRID_WIDTH + nx]) {
                  allWater2 = false;
                  break;
                }
              }
            }
          }
          deepWater = allWater2;
        }
      }

      // Neighbor height for NW->SE cartographic hillshade
      const hC = levelArr[idx] * 1.4 + wallMask[idx] * 2.2;
      const hW = gx > 0 ? levelArr[idx - 1] * 1.4 + wallMask[idx - 1] * 2.2 : hC;
      const hN = gz > 0 ? levelArr[idx - GRID_WIDTH] * 1.4 + wallMask[idx - GRID_WIDTH] * 2.2 : hC;
      const hE = gx < GRID_WIDTH - 1 ? levelArr[idx + 1] * 1.4 + wallMask[idx + 1] * 2.2 : hC;
      const hS = gz < GRID_HEIGHT - 1 ? levelArr[idx + GRID_WIDTH] * 1.4 + wallMask[idx + GRID_WIDTH] * 2.2 : hC;
      let shade = 1.0 + (hW - hE + (hN - hS)) * 0.08;

      // Cast subtle drop-shadow southeast of walls/cliffs
      if (!wallMask[idx] && cell.kind !== 'water') {
        const wNW = gx > 0 && gz > 0 ? wallMask[idx - GRID_WIDTH - 1] : 0;
        const wN = gz > 0 ? wallMask[idx - GRID_WIDTH] : 0;
        const wW = gx > 0 ? wallMask[idx - 1] : 0;
        if (wNW || wN || wW) {
          shade -= 0.16;
        }
      }

      // Subtle procedural surface micro-detail (dune ripples, snow drifts, wave sheen, cave stone)
      const nMacro = smoothNoise(gx * 0.09, gz * 0.09);
      const duneRipple =
        f === 0 && bio.desert > 0.25 && cell.kind === 'sandstone'
          ? Math.sin(gx * 0.36 + gz * 0.22 + nMacro * 3.8) * 0.075 * bio.desert
          : 0;
      const waveRipple =
        cell.kind === 'water'
          ? Math.sin(gx * 0.42 + gz * 0.26 + nMacro * 3.0) * 0.045
          : 0;

      for (let py = 0; py < scale; py++) {
        const iy = gz * scale + py;
        const yOff = iy * wPx * 4;
        for (let px = 0; px < scale; px++) {
          const ix = gx * scale + px;
          const micro = (hash2(ix, iy) - 0.5) * 0.09;
          let mul = shade + duneRipple + waveRipple + (nMacro - 0.5) * 0.1 + micro;

          let r = rgb[0] * mul;
          let g = rgb[1] * mul;
          let b = rgb[2] * mul;

          if (cell.kind === 'water') {
            if (nearLand) {
              // Shallow coastal turquoise + soft shore foam on tile edge
              r = r * 0.65 + 148 * 0.35;
              g = g * 0.62 + 206 * 0.38;
              b = b * 0.65 + 224 * 0.35;
            } else if (deepWater) {
              r *= 0.84;
              g *= 0.88;
              b *= 0.96;
            }
          } else if (cell.kind === 'wall' && py === 0) {
            // Crisp lit top ridge on walls/cliffs
            r += 22;
            g += 20;
            b += 18;
          } else if (cell.kind === 'tree') {
            // Soft canopy crown highlight NW / shadow SE
            const crown = px === 0 && py === 0 ? 18 : px === scale - 1 && py === scale - 1 ? -18 : 0;
            r += crown;
            g += crown * 1.1;
            b += crown * 0.7;
          }

          const o = yOff + ix * 4;
          data[o] = clamp255(r);
          data[o + 1] = clamp255(g);
          data[o + 2] = clamp255(b);
          data[o + 3] = 255;
        }
      }
    }
  }

  ctx.putImageData(img, 0, 0);

  // Handcrafted cartographic vector layer baked onto the cached terrain bitmap
  const worldToBmpX = (wx: number) => ((wx - WORLD_MIN_X) / (WORLD_MAX_X - WORLD_MIN_X)) * wPx;
  const worldToBmpY = (wz: number) => ((wz - WORLD_MIN_Z) / (WORLD_MAX_Z - WORLD_MIN_Z)) * hPx;

  // Subtle cartographic graticule lines
  ctx.save();
  ctx.strokeStyle = f === 0 ? 'rgba(255, 240, 200, 0.08)' : 'rgba(180, 195, 220, 0.06)';
  ctx.lineWidth = 1;
  for (let wx = -100; wx <= 900; wx += 100) {
    const bx = Math.round(worldToBmpX(wx)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(bx, 0);
    ctx.lineTo(bx, hPx);
    ctx.stroke();
  }
  for (let wz = -500; wz <= 100; wz += 100) {
    const by = Math.round(worldToBmpY(wz)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(0, by);
    ctx.lineTo(wPx, by);
    ctx.stroke();
  }
  ctx.restore();

  if (f === 0) {
    // 1. Dotted Caravan Road to Egypt, East Frontier Road & Boreal Highroad (Ice Continent)
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ROAD_TO_EGYPT_WAYPOINTS.forEach(([wx, wz], idx) => {
      const bx = worldToBmpX(wx);
      const by = worldToBmpY(wz);
      if (idx === 0) ctx.moveTo(bx, by);
      else ctx.lineTo(bx, by);
    });
    ctx.strokeStyle = 'rgba(42, 24, 8, 0.58)';
    ctx.lineWidth = 5.0;
    ctx.setLineDash([7, 6]);
    ctx.stroke();
    ctx.strokeStyle = '#f8d78b';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([5, 8]);
    ctx.stroke();

    // East approach road from Oathbreaker Bastion -> Ironfist Camp -> Warlord Stronghold
    ctx.beginPath();
    ctx.moveTo(worldToBmpX(504), worldToBmpY(-1));
    ctx.lineTo(worldToBmpX(651), worldToBmpY(0));
    ctx.strokeStyle = 'rgba(42, 24, 8, 0.58)';
    ctx.lineWidth = 4.5;
    ctx.setLineDash([6, 6]);
    ctx.stroke();
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([4, 7]);
    ctx.stroke();

    // Boreal Highroad across Frozen Harbor -> Frostwood -> Frost Sovereign's Sanctum
    ctx.beginPath();
    ctx.moveTo(worldToBmpX(718), worldToBmpY(0));
    ctx.lineTo(worldToBmpX(856), worldToBmpY(0));
    ctx.lineTo(worldToBmpX(944), worldToBmpY(36));
    ctx.strokeStyle = 'rgba(10, 26, 48, 0.62)';
    ctx.lineWidth = 4.5;
    ctx.setLineDash([6, 6]);
    ctx.stroke();
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([4, 7]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 2. Shaded Golden Monuments: Great Pyramids & Sphinx
    drawPyramidGraphic(ctx, worldToBmpX(324), worldToBmpY(-464), 22, '#fef08a'); // Great Pyramid of Horus
    drawPyramidGraphic(ctx, worldToBmpX(-24), worldToBmpY(-464), 16, '#fde68a'); // Pyramid of Anubis
    drawPyramidGraphic(ctx, worldToBmpX(408), worldToBmpY(-444), 14, '#fde68a'); // Twin Sun Pyramid
    drawSphinxGraphic(ctx, worldToBmpX(264), worldToBmpY(-424), 11);

    // 3. Subtle Gilded Safe-Zone Cartouche Outlines
    ctx.save();
    ctx.strokeStyle = 'rgba(246, 211, 101, 0.58)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 5]);
    for (const [x1, z1, x2, z2] of SAFE_ZONE_RECTS) {
      const bx1 = worldToBmpX(x1);
      const by1 = worldToBmpY(z1);
      const bx2 = worldToBmpX(x2);
      const by2 = worldToBmpY(z2);
      ctx.strokeRect(bx1, by1, bx2 - bx1, by2 - by1);
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Soft warm parchment inner shade along edges for classic atlas depth
  const vig = ctx.createRadialGradient(
    wPx * 0.5,
    hPx * 0.5,
    Math.min(wPx, hPx) * 0.36,
    wPx * 0.5,
    hPx * 0.5,
    Math.max(wPx, hPx) * 0.72
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, f === 0 ? 'rgba(26, 18, 8, 0.32)' : 'rgba(6, 5, 12, 0.45)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, wPx, hPx);

  atlasBitmapCache.set(f, canvas);
  return canvas;
}

export interface LabelPlacementItem {
  text: string;
  sub?: string;
  px: number;
  py: number;
  kind: 'city' | 'region' | 'poi' | 'landmark';
  priority: number;
  color: string;
  subColor?: string;
  fontSize?: number;
}

interface Box {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function overlapsAny(box: Box, list: Box[]): boolean {
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (box.x1 < b.x2 && box.x2 > b.x1 && box.y1 < b.y2 && box.y2 > b.y1) {
      return true;
    }
  }
  return false;
}

export function drawLabelsWithCollision(
  ctx: CanvasRenderingContext2D,
  items: LabelPlacementItem[],
  avoidBoxes: Box[],
  canvasW: number,
  canvasH: number
): Box[] {
  const placed: Box[] = avoidBoxes.slice();
  const sorted = items.slice().sort((a, b) => b.priority - a.priority);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < sorted.length; i++) {
    const item = sorted[i];
    if (item.px < 12 || item.px > canvasW - 12 || item.py < 10 || item.py > canvasH - 10) {
      continue;
    }
    const isCity = item.kind === 'city';
    const isRegion = item.kind === 'region';
    const fSize =
      item.fontSize ?? (isCity ? 14 : isRegion ? 11 : item.kind === 'poi' ? 9.5 : 9);
    const font = isCity
      ? `700 ${fSize}px Georgia, "Times New Roman", serif`
      : isRegion
      ? `700 ${fSize}px ui-sans-serif, system-ui, sans-serif`
      : `600 ${fSize}px ui-sans-serif, system-ui, sans-serif`;

    ctx.font = font;
    const textW = ctx.measureText(item.text).width;
    const subSize = Math.max(8, fSize - 3.2);
    let subW = 0;
    if (item.sub) {
      ctx.font = `600 ${subSize}px ui-sans-serif, system-ui, sans-serif`;
      subW = ctx.measureText(item.sub).width;
    }
    const boxW = Math.max(textW, subW) + 8;
    const boxH = item.sub ? fSize + subSize + 6 : fSize + 5;

    // Try ideal spot, then slight vertical nudges so important labels don't hide under icons
    const offsets = isCity || isRegion ? [0, -14, 14, -22, 22] : [-10, 10, 0, -20, 20];
    let chosenY: number | null = null;
    let chosenBox: Box | null = null;

    for (const dy of offsets) {
      const cy = Math.max(boxH * 0.5 + 4, Math.min(canvasH - boxH * 0.5 - 4, item.py + dy));
      const candidate: Box = {
        x1: item.px - boxW * 0.5,
        y1: cy - boxH * 0.5,
        x2: item.px + boxW * 0.5,
        y2: cy + boxH * 0.5,
      };
      if (candidate.x1 < 4 || candidate.x2 > canvasW - 4) continue;
      if (!overlapsAny(candidate, placed)) {
        chosenY = cy;
        chosenBox = candidate;
        break;
      }
    }

    // Always place Tier-1 cities even on tiny phone screens if all nudges collide
    if (chosenY === null) {
      if (isCity) {
        chosenY = Math.max(boxH * 0.5 + 4, Math.min(canvasH - boxH * 0.5 - 4, item.py));
        chosenBox = {
          x1: item.px - boxW * 0.5,
          y1: chosenY - boxH * 0.5,
          x2: item.px + boxW * 0.5,
          y2: chosenY + boxH * 0.5,
        };
      } else {
        continue;
      }
    }

    placed.push(chosenBox!);

    const titleY = item.sub ? chosenY - subSize * 0.5 - 1 : chosenY;
    ctx.font = font;
    ctx.lineJoin = 'round';
    ctx.lineWidth = isCity ? 4.4 : isRegion ? 3.6 : 3.0;
    ctx.strokeStyle = 'rgba(7, 9, 14, 0.96)';
    ctx.strokeText(item.text, item.px, titleY);
    ctx.fillStyle = item.color;
    ctx.fillText(item.text, item.px, titleY);

    if (item.sub) {
      const subY = chosenY + fSize * 0.45 + 1;
      ctx.font = `600 ${subSize}px ui-sans-serif, system-ui, sans-serif`;
      ctx.lineWidth = 3.0;
      ctx.strokeStyle = 'rgba(7, 9, 14, 0.96)';
      ctx.strokeText(item.sub, item.px, subY);
      ctx.fillStyle = item.subColor ?? '#cbd5e1';
      ctx.fillText(item.sub, item.px, subY);
    }
  }

  ctx.restore();
  return placed;
}

export interface PointCluster<T> {
  px: number;
  py: number;
  items: T[];
}

export function clusterScreenPoints<T>(
  items: { data: T; px: number; py: number }[],
  cellPx: number
): PointCluster<T>[] {
  if (cellPx <= 0 || items.length <= 1) {
    return items.map((it) => ({ px: it.px, py: it.py, items: [it.data] }));
  }
  const buckets = new Map<string, PointCluster<T>>();
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const bx = Math.floor(it.px / cellPx);
    const by = Math.floor(it.py / cellPx);
    const key = `${bx},${by}`;
    const cur = buckets.get(key);
    if (!cur) {
      buckets.set(key, { px: it.px, py: it.py, items: [it.data] });
    } else {
      const n = cur.items.length;
      cur.px = (cur.px * n + it.px) / (n + 1);
      cur.py = (cur.py * n + it.py) / (n + 1);
      cur.items.push(it.data);
    }
  }
  return Array.from(buckets.values());
}

export function drawCompassRose(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number
): void {
  ctx.save();
  ctx.translate(cx, cy);

  // Subtle dark parchment backing disc for crisp readability over ocean or sand
  ctx.beginPath();
  ctx.arc(0, 0, radius + 5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(13, 18, 28, 0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(218, 179, 102, 0.78)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, radius + 1.5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(218, 179, 102, 0.32)';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  // Intercardinal points
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate(Math.PI / 4 + (i * Math.PI) / 2);
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.68);
    ctx.lineTo(radius * 0.14, 0);
    ctx.lineTo(-radius * 0.14, 0);
    ctx.closePath();
    ctx.fillStyle = 'rgba(204, 170, 104, 0.72)';
    ctx.fill();
    ctx.restore();
  }

  // Cardinal points (North highlighted bright gold/crimson tip)
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 2);
    ctx.beginPath();
    ctx.moveTo(0, -radius);
    ctx.lineTo(radius * 0.2, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = i === 0 ? '#fde68a' : '#d4af63';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, -radius);
    ctx.lineTo(-radius * 0.2, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = i === 0 ? '#b45309' : '#6e5628';
    ctx.fill();
    ctx.restore();
  }

  ctx.beginPath();
  ctx.arc(0, 0, Math.max(2, radius * 0.14), 0, Math.PI * 2);
  ctx.fillStyle = '#fde68a';
  ctx.fill();

  ctx.font = `700 ${Math.max(8, Math.round(radius * 0.36))}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.strokeStyle = 'rgba(7, 10, 16, 0.95)';
  ctx.lineWidth = 2.6;
  ctx.strokeText('N', 0, -radius - 3);
  ctx.fillStyle = '#fde68a';
  ctx.fillText('N', 0, -radius - 3);

  ctx.restore();
}

export function drawParchmentBorder(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  isFullMap: boolean
): void {
  ctx.save();
  // Soft inner antique edge vignette
  const inset = isFullMap ? 8 : 4;
  ctx.strokeStyle = 'rgba(218, 179, 102, 0.65)';
  ctx.lineWidth = isFullMap ? 2 : 1.25;
  ctx.strokeRect(inset, inset, Math.max(0, w - inset * 2), Math.max(0, h - inset * 2));

  if (isFullMap) {
    const inner = inset + 4;
    ctx.strokeStyle = 'rgba(246, 211, 101, 0.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(inner, inner, Math.max(0, w - inner * 2), Math.max(0, h - inner * 2));

    // Corner filigree ticks
    const cLen = 18;
    ctx.strokeStyle = 'rgba(246, 211, 101, 0.85)';
    ctx.lineWidth = 2;
    const corners: [number, number, number, number][] = [
      [inset, inset, 1, 1],
      [w - inset, inset, -1, 1],
      [inset, h - inset, 1, -1],
      [w - inset, h - inset, -1, -1],
    ];
    for (const [x, y, sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(x, y + sy * cLen);
      ctx.lineTo(x, y);
      ctx.lineTo(x + sx * cLen, y);
      ctx.stroke();
    }
  }
  ctx.restore();
}
