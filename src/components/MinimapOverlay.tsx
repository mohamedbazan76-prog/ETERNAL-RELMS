import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Flag,
  Globe,
  GripVertical,
  Map as MapIcon,
  Maximize2,
  Minus,
  Moon,
  Navigation,
  Plus,
  Square,
  Sun,
  Sunrise,
  Sunset,
  X,
} from 'lucide-react';
import {
  DEFAULT_DAY_NIGHT_CYCLE_SECONDS,
  formatGameTimeOfDay,
  type GameTimeOfDayInfo,
} from '../game/dayNightCycle';
import type { HudElementId, HudElementLayout } from '../game/hudLayout';
import { HudDraggableBox } from './HudWindow';
import type {
  FloorId,
  NetworkMonster,
  NetworkPlayer,
  PartyState,
  WorldLootBag,
  ZoneId,
} from '../shared/gameData';
import {
  FLOOR_IDS,
  GRID_HEIGHT,
  GRID_MIN_TX,
  GRID_MIN_TZ,
  GRID_WIDTH,
  TILE_SIZE,
  WORLD_LANDMARKS,
  WORLD_MAX_X,
  WORLD_MAX_Z,
  WORLD_MIN_X,
  WORLD_MIN_Z,
  WORLD_NPCS,
  getGridCells,
  getLandmarkAt,
  getTileAtWorld,
  getWorldStairs,
  normalizeFloor,
  worldToGrid,
  type LandmarkCategory,
} from '../shared/worldGrid';
import {
  ATLAS_REGION_LABELS,
  clusterScreenPoints,
  drawCompassRose,
  drawLabelsWithCollision,
  drawParchmentBorder,
  getAtlasBackdropColor,
  getAtlasTerrainCanvas,
  type LabelPlacementItem,
} from '../game/atlasRenderer';

export interface CustomMapFlag {
  id: string;
  x: number;
  z: number;
  floor?: FloorId;
  label: string;
}

interface MinimapOverlayProps {
  characterId: string;
  playerX: number;
  playerZ: number;
  playerFloor: FloorId;
  playerRotY: number;
  currentZone: ZoneId;
  players: NetworkPlayer[];
  monsters: NetworkMonster[];
  lootBags: WorldLootBag[];
  party: PartyState | null;
  targetId: string | null;
  activeWalkPath: { x: number; z: number }[];
  questTarget?: { x: number; z: number; floor?: FloorId; label: string } | null;
  worldMapOpen: boolean;
  onSetWorldMapOpen: (open: boolean) => void;
  onWalkTo: (x: number, z: number) => void;
  onCancelWalk: () => void;
  layout?: HudElementLayout;
  editMode?: boolean;
  selected?: boolean;
  onSelect?: (id: HudElementId) => void;
  onBringToFront?: (id: HudElementId) => void;
  onUpdateLayout?: (id: HudElementId, patch: Partial<HudElementLayout>) => void;
  serverClockOffsetMs?: number;
  dayNightCycleSec?: number;
}

const WORLD_WIDTH_METERS = GRID_WIDTH * TILE_SIZE; // 674m (-136..538)
const WORLD_HEIGHT_METERS = GRID_HEIGHT * TILE_SIZE; // 672m (-560..112)
const WORLD_CENTER_X = (WORLD_MIN_X + WORLD_MAX_X) / 2; // 201
const WORLD_CENTER_Z = (WORLD_MIN_Z + WORLD_MAX_Z) / 2; // -224
const TACTICAL_MINI_SPAN = 224;
const ZOOM_LEVELS = [1.0, 1.55, 2.2, 3.0];

const FLOOR_TABS: { floor: FloorId; label: string; short: string }[] = [
  { floor: 0, label: 'Surface (0)', short: '0' },
  { floor: -1, label: 'Caves (-1)', short: '-1' },
  { floor: -2, label: 'Deep (-2)', short: '-2' },
  { floor: -3, label: 'Abyss (-3)', short: '-3' },
  { floor: -4, label: 'Catacombs (-4)', short: '-4' },
  { floor: -5, label: 'Sealed (-5)', short: '-5' },
];

const LANDMARK_COLOR: Record<LandmarkCategory, string> = {
  temple: '#facc15',
  vault: '#60a5fa',
  shop: '#34d399',
  bank: '#fbbf24',
  guild: '#c084fc',
  fountain: '#38bdf8',
  cave: '#fb923c',
  fort: '#f87171',
  graveyard: '#a78bfa',
  bridge: '#94a3b8',
  boss: '#ef4444',
  harbor: '#38bdf8',
};

function getTerrainCanvas(floor: FloorId): HTMLCanvasElement {
  return getAtlasTerrainCanvas(floor);
}

function revealTileRect(mask: Uint8Array, tx1: number, tz1: number, tx2: number, tz2: number) {
  for (let tz = tz1; tz <= tz2; tz++) {
    for (let tx = tx1; tx <= tx2; tx++) {
      const gx = tx - GRID_MIN_TX;
      const gz = tz - GRID_MIN_TZ;
      if (gx >= 0 && gx < GRID_WIDTH && gz >= 0 && gz < GRID_HEIGHT) {
        mask[gz * GRID_WIDTH + gx] = 1;
      }
    }
  }
}

function loadExploredMask(characterId: string, floor: FloorId): Uint8Array {
  const f = normalizeFloor(floor);
  const mask = new Uint8Array(GRID_WIDTH * GRID_HEIGHT);
  if (f === 0) {
    // Pre-reveal Eldoria Citadel, West Harbor Pier, Port Solis, Aetherport Showcase City, and Frozen Harbor Town
    revealTileRect(mask, -15, -15, 15, 15);
    revealTileRect(mask, -67, -28, -47, -14);
    revealTileRect(mask, 67, -18, 102, 18);
    revealTileRect(mask, 161, -25, 217, 25);
    revealTileRect(mask, 355, -22, 394, 22);
  }
  try {
    const raw = window.localStorage.getItem(`er_automap_v3_${characterId}_f${f}`);
    if (raw) {
      const decoded = atob(raw);
      for (let i = 0; i < Math.min(decoded.length, Math.ceil(mask.length / 8)); i++) {
        const byte = decoded.charCodeAt(i);
        for (let bit = 0; bit < 8; bit++) {
          const idx = i * 8 + bit;
          if (idx < mask.length && (byte & (1 << bit))) {
            mask[idx] = 1;
          }
        }
      }
    }
  } catch {
    // Ignore storage quota or malformed cache
  }
  return mask;
}

function saveExploredMask(characterId: string, floor: FloorId, mask: Uint8Array) {
  try {
    const byteLen = Math.ceil(mask.length / 8);
    let binary = '';
    for (let i = 0; i < byteLen; i++) {
      let byte = 0;
      for (let bit = 0; bit < 8; bit++) {
        const idx = i * 8 + bit;
        if (idx < mask.length && mask[idx]) {
          byte |= 1 << bit;
        }
      }
      binary += String.fromCharCode(byte);
    }
    window.localStorage.setItem(`er_automap_v3_${characterId}_f${floor}`, btoa(binary));
  } catch {
    // Ignore storage errors
  }
}

function loadFlags(characterId: string): CustomMapFlag[] {
  try {
    const raw = window.localStorage.getItem(`er_mapflags_v1_${characterId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (f) =>
          f &&
          typeof f.id === 'string' &&
          typeof f.x === 'number' &&
          typeof f.z === 'number' &&
          typeof f.label === 'string'
      );
    }
  } catch {
    // Ignore malformed flags
  }
  return [];
}

function saveFlags(characterId: string, flags: CustomMapFlag[]) {
  try {
    window.localStorage.setItem(`er_mapflags_v1_${characterId}`, JSON.stringify(flags.slice(0, 12)));
  } catch {
    // Ignore storage errors
  }
}

export const MinimapOverlay: React.FC<MinimapOverlayProps> = React.memo(({
  characterId,
  playerX,
  playerZ,
  playerFloor,
  playerRotY,
  currentZone,
  players,
  monsters,
  lootBags,
  party,
  targetId,
  activeWalkPath,
  questTarget,
  worldMapOpen,
  onSetWorldMapOpen,
  onWalkTo,
  onCancelWalk,
  layout,
  editMode = false,
  selected = false,
  onSelect,
  onBringToFront,
  onUpdateLayout,
  serverClockOffsetMs = 0,
  dayNightCycleSec = DEFAULT_DAY_NIGHT_CYCLE_SECONDS,
}) => {
  const activePlayerFloor = normalizeFloor(playerFloor);
  const miniCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fullCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const miniSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const fullSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const lastDrawAtRef = useRef<number>(0);
  const pendingDrawRef = useRef<number | null>(null);
  const fogCanvasesRef = useRef<Map<FloorId, HTMLCanvasElement>>(new Map());
  const exploredMasksRef = useRef<Map<FloorId, Uint8Array>>(new Map());
  const exploredDirtyFloorsRef = useRef<Set<FloorId>>(new Set());
  const lastRevealTileRef = useRef<string>('');
  const miniHeaderDragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
  } | null>(null);

  const [localCollapsed, setLocalCollapsed] = useState(false);
  const collapsed = layout ? Boolean(layout.minimized) : localCollapsed;
  const toggleCollapsed = () => {
    if (layout && onUpdateLayout) {
      onUpdateLayout('minimap', { minimized: !collapsed });
    } else {
      setLocalCollapsed((c) => !c);
    }
  };
  const [zoomIdx, setZoomIdx] = useState(2); // 2.2x default tactical zone view
  const [fullZoom, setFullZoom] = useState(1.0);
  const [fullPan, setFullPan] = useState<{ cx: number; cz: number } | null>(null);
  const [fullDragging, setFullDragging] = useState(false);
  const [inspectFloor, setInspectFloor] = useState<FloorId>(activePlayerFloor);
  const [flagMode, setFlagMode] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [flags, setFlags] = useState<CustomMapFlag[]>(() => loadFlags(characterId));
  const [hoverInfo, setHoverInfo] = useState<{ x: number; z: number; label: string } | null>(null);
  const [fullHoverInfo, setFullHoverInfo] = useState<{ x: number; z: number; label: string } | null>(null);
  const touchTapRef = useRef<{ x: number; y: number } | null>(null);
  const suppressClickUntilRef = useRef<number>(0);
  const fullPinchRef = useRef<{ startDist: number; startZoom: number } | null>(null);
  const fullDragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startCx: number;
    startCz: number;
    moved: boolean;
  } | null>(null);

  // Sync explored masks & flags when switching character/account
  useEffect(() => {
    const nextMasks = new Map<FloorId, Uint8Array>();
    for (const fl of FLOOR_IDS) {
      nextMasks.set(fl, loadExploredMask(characterId, fl));
    }
    exploredMasksRef.current = nextMasks;
    fogCanvasesRef.current.clear();
    exploredDirtyFloorsRef.current.clear();
    setFlags(loadFlags(characterId));
    lastRevealTileRef.current = '';
  }, [characterId]);

  // Keep modal inspection floor synced and start on Full World fit-to-screen when opened
  useEffect(() => {
    setInspectFloor(activePlayerFloor);
    if (worldMapOpen) {
      setFullZoom(1.0);
      setFullPan(null);
    }
  }, [activePlayerFloor, worldMapOpen]);

  const getFloorMask = useCallback(
    (floor: FloorId): Uint8Array => {
      const f = normalizeFloor(floor);
      let mask = exploredMasksRef.current.get(f);
      if (!mask) {
        mask = loadExploredMask(characterId, f);
        exploredMasksRef.current.set(f, mask);
      }
      return mask;
    },
    [characterId]
  );

  // Build / update fog-of-war canvas lazily per floor
  const ensureFogCanvas = useCallback(
    (floor: FloorId): HTMLCanvasElement => {
      const f = normalizeFloor(floor);
      const existing = fogCanvasesRef.current.get(f);
      if (existing) return existing;

      const c = document.createElement('canvas');
      c.width = GRID_WIDTH;
      c.height = GRID_HEIGHT;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.fillStyle = 'rgba(8, 12, 20, 0.58)';
        ctx.fillRect(0, 0, GRID_WIDTH, GRID_HEIGHT);
        const mask = getFloorMask(f);
        for (let gz = 0; gz < GRID_HEIGHT; gz++) {
          for (let gx = 0; gx < GRID_WIDTH; gx++) {
            if (mask[gz * GRID_WIDTH + gx]) {
              ctx.clearRect(gx, gz, 1, 1);
            }
          }
        }
      }
      fogCanvasesRef.current.set(f, c);
      return c;
    },
    [getFloorMask]
  );

  // Auto-explore fog around player's live tile on current floor
  useEffect(() => {
    const { gx, gz } = worldToGrid(playerX, playerZ);
    const key = `${activePlayerFloor}:${gx},${gz}`;
    if (lastRevealTileRef.current === key) return;
    lastRevealTileRef.current = key;

    const fogCanvas = ensureFogCanvas(activePlayerFloor);
    const fogCtx = fogCanvas.getContext('2d');
    const mask = getFloorMask(activePlayerFloor);
    const radius = activePlayerFloor < 0 ? 9 : 11;
    let changed = false;

    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dz * dz > radius * radius) continue;
        const nx = gx + dx;
        const nz = gz + dz;
        if (nx < 0 || nx >= GRID_WIDTH || nz < 0 || nz >= GRID_HEIGHT) continue;
        const idx = nz * GRID_WIDTH + nx;
        if (!mask[idx]) {
          mask[idx] = 1;
          changed = true;
          fogCtx?.clearRect(nx, nz, 1, 1);
        }
      }
    }
    if (changed) {
      exploredDirtyFloorsRef.current.add(activePlayerFloor);
    }
  }, [playerX, playerZ, activePlayerFloor, ensureFogCanvas, getFloorMask]);

  // Periodically save explored automap masks to localStorage
  useEffect(() => {
    const flush = () => {
      if (exploredDirtyFloorsRef.current.size === 0) return;
      for (const fl of exploredDirtyFloorsRef.current) {
        const mask = exploredMasksRef.current.get(fl);
        if (mask) saveExploredMask(characterId, fl, mask);
      }
      exploredDirtyFloorsRef.current.clear();
    };
    const id = window.setInterval(flush, 2500);
    return () => {
      window.clearInterval(id);
      flush();
    };
  }, [characterId]);

  const partyIds = useMemo(() => {
    const s = new Set<string>();
    if (party) {
      for (const m of party.members) s.add(m.id);
    }
    return s;
  }, [party]);

  const [worldTimeInfo, setWorldTimeInfo] = useState<GameTimeOfDayInfo>(() =>
    formatGameTimeOfDay(Date.now() + serverClockOffsetMs, dayNightCycleSec)
  );

  useEffect(() => {
    const updateClock = () => {
      const next = formatGameTimeOfDay(Date.now() + serverClockOffsetMs, dayNightCycleSec);
      setWorldTimeInfo((prev) => (prev.label === next.label ? prev : next));
    };
    updateClock();
    const id = window.setInterval(updateClock, 1500);
    return () => window.clearInterval(id);
  }, [serverClockOffsetMs, dayNightCycleSec]);

  const timePhaseStyle =
    worldTimeInfo.phase === 'dawn'
      ? { Icon: Sunrise, cls: 'text-amber-300' }
      : worldTimeInfo.phase === 'dusk'
      ? { Icon: Sunset, cls: 'text-orange-300' }
      : worldTimeInfo.phase === 'night'
      ? { Icon: Moon, cls: 'text-sky-300' }
      : { Icon: Sun, cls: 'text-yellow-300' };
  const TimePhaseIcon = timePhaseStyle.Icon;

  const surfaceRelief = getTileAtWorld(playerX, playerZ, activePlayerFloor).level;
  const floorLabel =
    activePlayerFloor < 0
      ? `Floor ${activePlayerFloor}`
      : surfaceRelief === 1
      ? 'Terrace +1'
      : surfaceRelief === -1
      ? 'Basin -1'
      : 'Surface 0';
  const currentLandmark = getLandmarkAt(playerX, playerZ, activePlayerFloor);

  const computeViewport = useCallback(
    (zoom: number, centerOnPlayer: boolean, isFullMap: boolean, canvasW: number, canvasH: number) => {
      const safeW = Math.max(1, canvasW);
      const safeH = Math.max(1, canvasH);
      const aspectHOverW = Math.max(0.35, safeH / safeW);
      const zVal = Math.max(1.0, zoom);
      let halfSpanX: number;
      let halfSpanZ: number;

      if (isFullMap) {
        // Fit the entire continent width AND height inside the canvas at zoom = 1.0
        const fitWidth = Math.max(WORLD_WIDTH_METERS, WORLD_HEIGHT_METERS / aspectHOverW);
        halfSpanX = (fitWidth * 0.5) / zVal;
        halfSpanZ = halfSpanX * aspectHOverW;
      } else {
        halfSpanX = (TACTICAL_MINI_SPAN * 0.5) / zVal;
        halfSpanZ = halfSpanX * aspectHOverW;
      }

      const desiredX = isFullMap && fullPan ? fullPan.cx : centerOnPlayer ? playerX : WORLD_CENTER_X;
      const desiredZ = isFullMap && fullPan ? fullPan.cz : centerOnPlayer ? playerZ : WORLD_CENTER_Z;

      let cx: number;
      if (halfSpanX * 2 >= WORLD_WIDTH_METERS || (isFullMap && !fullPan && !centerOnPlayer)) {
        cx = WORLD_CENTER_X;
      } else {
        cx = Math.max(WORLD_MIN_X + halfSpanX, Math.min(WORLD_MAX_X - halfSpanX, desiredX));
      }

      let cz: number;
      if (halfSpanZ * 2 >= WORLD_HEIGHT_METERS || (isFullMap && !fullPan && !centerOnPlayer)) {
        cz = WORLD_CENTER_Z;
      } else {
        cz = Math.max(WORLD_MIN_Z + halfSpanZ, Math.min(WORLD_MAX_Z - halfSpanZ, desiredZ));
      }

      return { cx, cz, halfSpanX, halfSpanZ };
    },
    [playerX, playerZ, fullPan]
  );

  // Track minimap/worldmap canvas CSS sizes without forcing per-tick layout reflows
  useEffect(() => {
    const observe = (
      el: HTMLCanvasElement | null,
      target: React.MutableRefObject<{ w: number; h: number }>
    ) => {
      if (!el) return null;
      const update = () => {
        const prevW = target.current.w;
        const prevH = target.current.h;
        target.current.w = el.clientWidth;
        target.current.h = el.clientHeight;
        if ((prevW <= 0 || prevH <= 0) && target.current.w > 0 && target.current.h > 0) {
          pulseRenderRef.current();
        }
      };
      update();
      if (typeof ResizeObserver === 'undefined') return null;
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return ro;
    };
    const roMini = observe(miniCanvasRef.current, miniSizeRef);
    const roFull = observe(fullCanvasRef.current, fullSizeRef);
    return () => {
      roMini?.disconnect();
      roFull?.disconnect();
    };
  }, [collapsed, worldMapOpen, layout?.w]);

  // Shared canvas renderer for both top-right Minimap & Full World Map
  const renderMapCanvas = useCallback(
    (
      canvas: HTMLCanvasElement | null,
      zoom: number,
      centerOnPlayer: boolean,
      isFullMap: boolean,
      activeFloor: FloorId
    ) => {
      if (!canvas) return;
      const cachedSize = isFullMap ? fullSizeRef.current : miniSizeRef.current;
      let w = cachedSize.w;
      let h = cachedSize.h;
      if (w <= 0 || h <= 0) {
        w = canvas.clientWidth;
        h = canvas.clientHeight;
        cachedSize.w = w;
        cachedSize.h = h;
      }
      if (w <= 0 || h <= 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);

      const { cx, cz, halfSpanX, halfSpanZ } = computeViewport(
        zoom,
        centerOnPlayer && activeFloor === activePlayerFloor,
        isFullMap,
        w,
        h
      );
      const minX = cx - halfSpanX;
      const minZ = cz - halfSpanZ;
      const spanX = halfSpanX * 2;
      const spanZ = halfSpanZ * 2;

      const worldToPx = (wx: number, wz: number) => ({
        px: ((wx - minX) / spanX) * w,
        py: ((wz - minZ) / spanZ) * h,
      });

      // 1. Living ocean / cavern backdrop fill (no dead black margins)
      ctx.fillStyle = getAtlasBackdropColor(activeFloor);
      ctx.fillRect(0, 0, w, h);

      // 2. Blit cached rich cartographic terrain bitmap cropped to active viewport (1:1 aspect ratio)
      const terrain = getTerrainCanvas(activeFloor);
      const sx = ((minX - WORLD_MIN_X) / WORLD_WIDTH_METERS) * terrain.width;
      const sy = ((minZ - WORLD_MIN_Z) / WORLD_HEIGHT_METERS) * terrain.height;
      const sw = (spanX / WORLD_WIDTH_METERS) * terrain.width;
      const sh = (spanZ / WORLD_HEIGHT_METERS) * terrain.height;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(terrain, sx, sy, sw, sh, 0, 0, w, h);

      // 3. Blit Fog-of-War layer for active floor
      const fogCanvas = ensureFogCanvas(activeFloor);
      const fx = ((minX - WORLD_MIN_X) / WORLD_WIDTH_METERS) * fogCanvas.width;
      const fy = ((minZ - WORLD_MIN_Z) / WORLD_HEIGHT_METERS) * fogCanvas.height;
      const fw = (spanX / WORLD_WIDTH_METERS) * fogCanvas.width;
      const fh = (spanZ / WORLD_HEIGHT_METERS) * fogCanvas.height;
      ctx.drawImage(fogCanvas, fx, fy, fw, fh, 0, 0, w, h);

      // 4. Active A* Auto-Walk Path & Destination Waypoint (when viewing player's floor)
      if (activeFloor === activePlayerFloor && activeWalkPath.length > 0) {
        ctx.save();
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = isFullMap ? 2.6 : 2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        const startPt = worldToPx(playerX, playerZ);
        ctx.moveTo(startPt.px, startPt.py);
        for (const wp of activeWalkPath) {
          const pt = worldToPx(wp.x, wp.z);
          ctx.lineTo(pt.px, pt.py);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        const dest = activeWalkPath[activeWalkPath.length - 1];
        const dPt = worldToPx(dest.x, dest.z);
        ctx.beginPath();
        ctx.arc(dPt.px, dPt.py, isFullMap ? 6 : 4.5, 0, Math.PI * 2);
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(dPt.px, dPt.py, isFullMap ? 2.5 : 2, 0, Math.PI * 2);
        ctx.fillStyle = '#a7f3d0';
        ctx.fill();
        ctx.restore();
      }

      // 4b. Stair Portals on active floor (amber ▲ up / ▼ down triangles)
      {
        const r = isFullMap ? 4.8 : 3.6;
        ctx.fillStyle = '#f59e0b';
        ctx.strokeStyle = '#090d14';
        ctx.lineWidth = 1.2;
        for (const stair of getWorldStairs(activeFloor)) {
          const pt = worldToPx(stair.fromX, stair.fromZ);
          if (pt.px < -12 || pt.px > w + 12 || pt.py < -12 || pt.py > h + 12) continue;
          ctx.beginPath();
          if (stair.direction === 'down') {
            ctx.moveTo(pt.px - r, pt.py - r * 0.7);
            ctx.lineTo(pt.px + r, pt.py - r * 0.7);
            ctx.lineTo(pt.px, pt.py + r);
          } else {
            ctx.moveTo(pt.px, pt.py - r);
            ctx.lineTo(pt.px + r, pt.py + r * 0.7);
            ctx.lineTo(pt.px - r, pt.py + r * 0.7);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }

      // 5. Key Landmarks & importance-tiered collision-free labels on active floor
      const mapLabelItems: LabelPlacementItem[] = [];
      const avoidLabelBoxes: { x1: number; y1: number; x2: number; y2: number }[] = [];

      for (const lm of WORLD_LANDMARKS) {
        if (lm.floor !== activeFloor) continue;
        const pt = worldToPx(lm.x, lm.z);
        if (pt.px < -18 || pt.px > w + 18 || pt.py < -18 || pt.py > h + 18) continue;
        const inCurrentZone = lm.zone === currentZone;
        const col = LANDMARK_COLOR[lm.category];

        ctx.save();
        const r = isFullMap ? 4.4 : inCurrentZone ? 3.5 : 2.8;
        ctx.fillStyle = col;
        ctx.strokeStyle = '#090d14';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(pt.px, pt.py - r);
        ctx.lineTo(pt.px + r, pt.py);
        ctx.lineTo(pt.px, pt.py + r);
        ctx.lineTo(pt.px - r, pt.py);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        if (!isFullMap || zoom >= 1.5 || activeFloor < 0) {
          mapLabelItems.push({
            text: isFullMap && zoom >= 2.0 ? lm.name : lm.shortLabel,
            px: pt.px,
            py: pt.py - r - 7,
            kind: 'landmark',
            priority: inCurrentZone ? 58 : 42,
            color: inCurrentZone || isFullMap ? '#f8fafc' : '#cbd5e1',
            fontSize: isFullMap ? 9.5 : 8.5,
          });
        }
      }

      // 5b. Tiered City & Region Labels on Full World Map (Surface Floor 0)
      if (isFullMap && activeFloor === 0) {
        const mobileScale = w < 500 ? 0.85 : 1.0;
        for (const lbl of ATLAS_REGION_LABELS) {
          if (lbl.minZoom && zoom < lbl.minZoom) continue;
          const pt = worldToPx(lbl.x, lbl.z);
          mapLabelItems.push({
            text: lbl.name,
            sub: lbl.kind === 'city' ? lbl.sub : undefined,
            px: pt.px,
            py: pt.py,
            kind: lbl.kind,
            priority: lbl.priority,
            color: lbl.accent || (lbl.kind === 'city' ? '#fde68a' : '#e2e8f0'),
            subColor: lbl.sub?.includes('Safe') ? '#6ee7b7' : '#fcd34d',
            fontSize: Math.round(
              (lbl.kind === 'city' ? 14 : lbl.kind === 'region' ? 10.5 : 9.2) * mobileScale
            ),
          });
        }
      }

      // 6. NPCs on active floor (clustered on Full World view when zoomed out so labels stay crisp)
      {
        const npcPts: { data: string; px: number; py: number }[] = [];
        for (const npc of WORLD_NPCS) {
          if (npc.floor !== activeFloor) continue;
          const pt = worldToPx(npc.x, npc.z);
          if (pt.px < -10 || pt.px > w + 10 || pt.py < -10 || pt.py > h + 10) continue;
          npcPts.push({ data: npc.name, px: pt.px, py: pt.py });
        }
        const npcCell = isFullMap && zoom < 1.9 ? (zoom < 1.4 ? 22 : 14) : 0;
        const clusters = clusterScreenPoints(npcPts, npcCell);
        for (const cl of clusters) {
          if (cl.items.length > 1 && npcCell > 0) {
            const r = Math.min(8, 4.6 + Math.log2(cl.items.length) * 1.2);
            ctx.beginPath();
            ctx.arc(cl.px, cl.py, r, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(14, 165, 233, 0.9)';
            ctx.fill();
            ctx.strokeStyle = '#090d14';
            ctx.lineWidth = 1.1;
            ctx.stroke();
            ctx.font = '700 8px ui-sans-serif, system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#f0f9ff';
            ctx.fillText(String(cl.items.length), cl.px, cl.py + 0.5);
          } else {
            const npcR = isFullMap ? 3.5 : 2.8;
            ctx.beginPath();
            ctx.arc(cl.px, cl.py, npcR, 0, Math.PI * 2);
            ctx.fillStyle = '#38bdf8';
            ctx.fill();
            ctx.strokeStyle = '#090d14';
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }

      // Draw collision-free outlined labels after icons (reserve compass corner on full map top-right over sea)
      if (isFullMap) {
        const cr = Math.max(18, Math.min(28, w * 0.036));
        const cxR = w - cr - 18;
        const cyR = cr + 18;
        avoidLabelBoxes.push({
          x1: cxR - cr - 12,
          y1: cyR - cr - 22,
          x2: cxR + cr + 12,
          y2: cyR + cr + 12,
        });
      }
      if (mapLabelItems.length > 0) {
        drawLabelsWithCollision(ctx, mapLabelItems, avoidLabelBoxes, w, h);
      }

      // 7. World Loot Bags on active floor
      ctx.fillStyle = '#f59e0b';
      for (const bag of lootBags) {
        if (normalizeFloor(bag.floor) !== activeFloor) continue;
        const pt = worldToPx(bag.x, bag.z);
        if (pt.px < -6 || pt.px > w + 6 || pt.py < -6 || pt.py > h + 6) continue;
        ctx.fillRect(pt.px - 2, pt.py - 2, 4, 4);
      }

      // 8. Nearby Alive Monsters on active floor
      {
        const baseR = isFullMap ? 3 : 2.3;
        const targetR = isFullMap ? 4 : 3.2;
        const ringR = isFullMap ? 7 : 5.5;
        ctx.fillStyle = '#ef4444';
        ctx.strokeStyle = '#14070a';
        ctx.lineWidth = 0.9;
        for (const m of monsters) {
          if (m.state === 'dead' || normalizeFloor(m.floor) !== activeFloor) continue;
          const pt = worldToPx(m.x, m.z);
          if (pt.px < -6 || pt.px > w + 6 || pt.py < -6 || pt.py > h + 6) continue;
          if (m.id === targetId) {
            ctx.beginPath();
            ctx.arc(pt.px, pt.py, ringR, 0, Math.PI * 2);
            ctx.strokeStyle = '#fca5a5';
            ctx.lineWidth = 1.6;
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(pt.px, pt.py, targetR, 0, Math.PI * 2);
            ctx.fillStyle = '#ff2d2d';
            ctx.fill();
            ctx.strokeStyle = '#14070a';
            ctx.lineWidth = 0.9;
            ctx.stroke();
            ctx.fillStyle = '#ef4444';
          } else {
            ctx.beginPath();
            ctx.arc(pt.px, pt.py, baseR, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        }
      }

      // 9. Other Online Players on active floor
      {
        const plR = isFullMap ? 4.2 : 3.1;
        ctx.strokeStyle = '#0a0f18';
        ctx.lineWidth = 1.2;
        for (const pl of players) {
          if (pl.id === characterId || normalizeFloor(pl.floor) !== activeFloor) continue;
          const pt = worldToPx(pl.x, pl.z);
          if (pt.px < -6 || pt.px > w + 6 || pt.py < -6 || pt.py > h + 6) continue;
          const isParty = partyIds.has(pl.id);
          ctx.beginPath();
          ctx.arc(pt.px, pt.py, plR, 0, Math.PI * 2);
          ctx.fillStyle = isParty ? '#ffffff' : '#38bdf8';
          ctx.fill();
          ctx.stroke();
          if (isFullMap && isParty) {
            ctx.font = '600 9.5px sans-serif';
            ctx.textAlign = 'center';
            ctx.strokeStyle = 'rgba(7,10,16,0.9)';
            ctx.lineWidth = 2.4;
            ctx.strokeText(pl.name, pt.px, pt.py - 6);
            ctx.fillStyle = '#ffffff';
            ctx.fillText(pl.name, pt.px, pt.py - 6);
            ctx.strokeStyle = '#0a0f18';
            ctx.lineWidth = 1.2;
          }
        }
      }

      // 10. Custom Player-Placed Map Flags on active floor
      for (const fl of flags) {
        if (normalizeFloor(fl.floor) !== activeFloor) continue;
        const pt = worldToPx(fl.x, fl.z);
        if (pt.px < -10 || pt.px > w + 10 || pt.py < -10 || pt.py > h + 10) continue;
        ctx.save();
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(pt.px, pt.py);
        ctx.lineTo(pt.px, pt.py - 9);
        ctx.stroke();
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(pt.px, pt.py - 9);
        ctx.lineTo(pt.px + 6.5, pt.py - 6.5);
        ctx.lineTo(pt.px, pt.py - 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // 10b. Tracked Quest Target Marker (only when target is on active floor)
      if (questTarget && normalizeFloor(questTarget.floor) === activeFloor) {
        const qPt = worldToPx(questTarget.x, questTarget.z);
        const pulsePhase = (performance.now() % 1600) / 1600;
        const inView = qPt.px >= 6 && qPt.px <= w - 6 && qPt.py >= 6 && qPt.py <= h - 6;

        ctx.save();
        if (inView) {
          const ringR = (isFullMap ? 8 : 6) + pulsePhase * (isFullMap ? 12 : 9);
          ctx.beginPath();
          ctx.arc(qPt.px, qPt.py, ringR, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(250, 204, 21, ${(1 - pulsePhase) * 0.9})`;
          ctx.lineWidth = isFullMap ? 2.2 : 1.7;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(qPt.px, qPt.py, isFullMap ? 7 : 5.5, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
          ctx.fill();
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 1.6;
          ctx.stroke();

          const sr = isFullMap ? 6.5 : 5;
          ctx.beginPath();
          for (let i = 0; i < 8; i++) {
            const rad = i % 2 === 0 ? sr : sr * 0.42;
            const a = (i * Math.PI) / 4 - Math.PI / 2;
            const sx2 = qPt.px + Math.cos(a) * rad;
            const sy2 = qPt.py + Math.sin(a) * rad;
            if (i === 0) ctx.moveTo(sx2, sy2);
            else ctx.lineTo(sx2, sy2);
          }
          ctx.closePath();
          ctx.fillStyle = '#fef08a';
          ctx.fill();
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 1.2;
          ctx.stroke();

          if (isFullMap) {
            ctx.font = '700 10.5px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.strokeStyle = 'rgba(7, 10, 16, 0.95)';
            ctx.lineWidth = 2.8;
            ctx.strokeText(`★ ${questTarget.label}`, qPt.px, qPt.py - 10);
            ctx.fillStyle = '#fef08a';
            ctx.fillText(`★ ${questTarget.label}`, qPt.px, qPt.py - 10);
          }
        } else {
          const vx = qPt.px - w / 2;
          const vy = qPt.py - h / 2;
          const len = Math.hypot(vx, vy) || 1;
          const ux = vx / len;
          const uy = vy / len;
          const pad = 9;
          const tx = ux !== 0 ? ((ux > 0 ? w - pad : pad) - w / 2) / ux : 1e9;
          const ty = uy !== 0 ? ((uy > 0 ? h - pad : pad) - h / 2) / uy : 1e9;
          const t = Math.min(Math.abs(tx), Math.abs(ty));
          const ex = w / 2 + ux * t;
          const ey = h / 2 + uy * t;
          ctx.translate(ex, ey);
          ctx.rotate(Math.atan2(uy, ux));
          ctx.beginPath();
          ctx.moveTo(6, 0);
          ctx.lineTo(-4.5, -4.5);
          ctx.lineTo(-2, 0);
          ctx.lineTo(-4.5, 4.5);
          ctx.closePath();
          ctx.fillStyle = '#facc15';
          ctx.fill();
          ctx.strokeStyle = '#090d14';
          ctx.lineWidth = 1.3;
          ctx.stroke();
        }
        ctx.restore();
      }

      // 11. Local Player (Yellow directional chevron when viewing active floor)
      if (activeFloor === activePlayerFloor) {
        const selfPt = worldToPx(playerX, playerZ);
        const angle = Math.atan2(Math.cos(playerRotY), Math.sin(playerRotY));
        ctx.save();
        ctx.translate(selfPt.px, selfPt.py);
        ctx.rotate(angle);
        const sz = isFullMap ? 7 : 5.5;
        ctx.beginPath();
        ctx.moveTo(sz, 0);
        ctx.lineTo(-sz * 0.72, -sz * 0.68);
        ctx.lineTo(-sz * 0.32, 0);
        ctx.lineTo(-sz * 0.72, sz * 0.68);
        ctx.closePath();
        ctx.fillStyle = '#facc15';
        ctx.fill();
        ctx.strokeStyle = '#090d14';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }

      // 12. Parchment-style cartographic border & compass rose
      drawParchmentBorder(ctx, w, h, isFullMap);
      if (isFullMap) {
        const cr = Math.max(18, Math.min(28, w * 0.036));
        drawCompassRose(ctx, w - cr - 18, cr + 18, cr);
      } else {
        ctx.save();
        ctx.font = '700 9px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.strokeStyle = 'rgba(7,10,16,0.92)';
        ctx.lineWidth = 2.6;
        ctx.strokeText('N', w / 2, 5);
        ctx.fillStyle = '#fde68a';
        ctx.fillText('N', w / 2, 5);
        ctx.restore();
      }

      ctx.restore();
    },
    [
      activePlayerFloor,
      activeWalkPath,
      characterId,
      computeViewport,
      currentZone,
      ensureFogCanvas,
      flags,
      lootBags,
      monsters,
      partyIds,
      playerRotY,
      playerX,
      playerZ,
      players,
      questTarget,
      targetId,
    ]
  );

  // Keep latest render callback & zoom refs so quest pulse timer doesn't restart on every world_tick
  const pulseRenderRef = useRef<() => void>(() => {});
  pulseRenderRef.current = () => {
    if (!collapsed) {
      renderMapCanvas(miniCanvasRef.current, ZOOM_LEVELS[zoomIdx], true, false, activePlayerFloor);
    }
    if (worldMapOpen) {
      renderMapCanvas(
        fullCanvasRef.current,
        fullZoom,
        fullZoom > 1.05 && inspectFloor === activePlayerFloor,
        true,
        inspectFloor
      );
    }
  };

  // Throttled redraw of minimap & full world map (coalesces rapid state ticks into ~8Hz)
  useEffect(() => {
    if (collapsed && !worldMapOpen) return;
    const drawNow = () => {
      pendingDrawRef.current = null;
      lastDrawAtRef.current = performance.now();
      pulseRenderRef.current();
    };

    const elapsed = performance.now() - lastDrawAtRef.current;
    if (elapsed >= 120) {
      drawNow();
    } else if (pendingDrawRef.current === null) {
      pendingDrawRef.current = window.setTimeout(drawNow, 120 - elapsed);
    }

    return () => {
      if (pendingDrawRef.current !== null) {
        window.clearTimeout(pendingDrawRef.current);
        pendingDrawRef.current = null;
      }
    };
  }, [collapsed, worldMapOpen, zoomIdx, fullZoom, inspectFloor, renderMapCanvas]);

  // Immediate crisp redraw when opening full map, toggling floor tabs, panning, or changing zoom
  useEffect(() => {
    if (!worldMapOpen) return;
    lastDrawAtRef.current = performance.now();
    pulseRenderRef.current();
  }, [worldMapOpen, inspectFloor, fullZoom, fullPan]);

  // Lightweight pulsing ring redraw on canvas while a quest target is tracked
  useEffect(() => {
    if (!questTarget) return;
    if (collapsed && !worldMapOpen) return;
    const id = window.setInterval(() => {
      if (performance.now() - lastDrawAtRef.current >= 220) {
        lastDrawAtRef.current = performance.now();
        pulseRenderRef.current();
      }
    }, 280);
    return () => window.clearInterval(id);
  }, [questTarget, collapsed, worldMapOpen]);

  // Convert client coordinates on a map canvas -> world coordinates (x, z)
  const clientToWorld = useCallback(
    (
      canvas: HTMLCanvasElement,
      clientX: number,
      clientY: number,
      zoom: number,
      centerOnPlayer: boolean,
      isFullMap: boolean,
      activeFloor: FloorId
    ): { x: number; z: number } | null => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      const { cx, cz, halfSpanX, halfSpanZ } = computeViewport(
        zoom,
        centerOnPlayer && activeFloor === activePlayerFloor,
        isFullMap,
        rect.width,
        rect.height
      );
      const wx = cx - halfSpanX + (px / rect.width) * (halfSpanX * 2);
      const wz = cz - halfSpanZ + (py / rect.height) * (halfSpanZ * 2);
      return {
        x: Math.max(WORLD_MIN_X + 4, Math.min(WORLD_MAX_X - 4, wx)),
        z: Math.max(WORLD_MIN_Z + 4, Math.min(WORLD_MAX_Z - 4, wz)),
      };
    },
    [computeViewport, activePlayerFloor]
  );

  const toggleFlagAt = useCallback(
    (x: number, z: number, floor: FloorId) => {
      const f = normalizeFloor(floor);
      setFlags((prev) => {
        const existingIdx = prev.findIndex(
          (fl) => normalizeFloor(fl.floor) === f && Math.hypot(fl.x - x, fl.z - z) < 7
        );
        let next: CustomMapFlag[];
        if (existingIdx >= 0) {
          next = prev.filter((_, idx) => idx !== existingIdx);
        } else {
          const label = getLandmarkAt(x, z, f);
          next = [
            ...prev.slice(-11),
            {
              id: `flag-${Date.now().toString(36)}`,
              x: Math.round(x),
              z: Math.round(z),
              floor: f,
              label,
            },
          ];
        }
        saveFlags(characterId, next);
        return next;
      });
    },
    [characterId]
  );

  const triggerMapPoint = (
    canvas: HTMLCanvasElement,
    clientX: number,
    clientY: number,
    zoom: number,
    centerOnPlayer: boolean,
    isFullMap: boolean,
    activeFloor: FloorId,
    shiftKey: boolean
  ) => {
    const coords = clientToWorld(canvas, clientX, clientY, zoom, centerOnPlayer, isFullMap, activeFloor);
    if (!coords) return;
    if (flagMode || shiftKey) {
      toggleFlagAt(coords.x, coords.z, activeFloor);
      return;
    }
    if (activeFloor === activePlayerFloor) {
      onWalkTo(coords.x, coords.z);
    }
  };

  const handleMiniClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    if (performance.now() < suppressClickUntilRef.current) return;
    triggerMapPoint(e.currentTarget, e.clientX, e.clientY, ZOOM_LEVELS[zoomIdx], true, false, activePlayerFloor, e.shiftKey);
  };

  const handleMiniTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    if (e.touches.length === 1) {
      touchTapRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
  };

  const handleMiniTouchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    const start = touchTapRef.current;
    touchTapRef.current = null;
    if (!start || e.changedTouches.length === 0) return;
    const t = e.changedTouches[0];
    if (Math.hypot(t.clientX - start.x, t.clientY - start.y) <= 12) {
      suppressClickUntilRef.current = performance.now() + 450;
      triggerMapPoint(e.currentTarget, t.clientX, t.clientY, ZOOM_LEVELS[zoomIdx], true, false, activePlayerFloor, false);
    }
  };

  const handleMiniContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const coords = clientToWorld(
      e.currentTarget,
      e.clientX,
      e.clientY,
      ZOOM_LEVELS[zoomIdx],
      true,
      false,
      activePlayerFloor
    );
    if (coords) toggleFlagAt(coords.x, coords.z, activePlayerFloor);
  };

  const handleMiniMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const coords = clientToWorld(
      e.currentTarget,
      e.clientX,
      e.clientY,
      ZOOM_LEVELS[zoomIdx],
      true,
      false,
      activePlayerFloor
    );
    if (!coords) {
      setHoverInfo(null);
      return;
    }
    setHoverInfo({
      x: Math.round(coords.x),
      z: Math.round(coords.z),
      label: getLandmarkAt(coords.x, coords.z, activePlayerFloor),
    });
  };

  const handleFullPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const { cx, cz } = computeViewport(
      fullZoom,
      fullZoom > 1.05 && inspectFloor === activePlayerFloor,
      true,
      el.clientWidth || 500,
      el.clientHeight || 500
    );
    fullDragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCx: cx,
      startCz: cz,
      moved: false,
    };
    setFullDragging(true);
  };

  const handleFullPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = fullDragRef.current;
    if (drag && drag.pointerId === e.pointerId) {
      const dxPx = e.clientX - drag.startClientX;
      const dyPx = e.clientY - drag.startClientY;
      if (Math.hypot(dxPx, dyPx) > 6) {
        drag.moved = true;
      }
      if (drag.moved && fullZoom > 1.01) {
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const { halfSpanX, halfSpanZ } = computeViewport(fullZoom, false, true, rect.width, rect.height);
          const worldPerPxX = (halfSpanX * 2) / rect.width;
          const worldPerPxZ = (halfSpanZ * 2) / rect.height;
          const nextCx = Math.max(
            WORLD_MIN_X + halfSpanX,
            Math.min(WORLD_MAX_X - halfSpanX, drag.startCx - dxPx * worldPerPxX)
          );
          const nextCz = Math.max(
            WORLD_MIN_Z + halfSpanZ,
            Math.min(WORLD_MAX_Z - halfSpanZ, drag.startCz - dyPx * worldPerPxZ)
          );
          setFullPan({ cx: nextCx, cz: nextCz });
        }
      }
    }
    const coords = clientToWorld(e.currentTarget, e.clientX, e.clientY, fullZoom, fullZoom > 1.05, true, inspectFloor);
    if (!coords) {
      setFullHoverInfo(null);
      return;
    }
    setFullHoverInfo({
      x: Math.round(coords.x),
      z: Math.round(coords.z),
      label: getLandmarkAt(coords.x, coords.z, inspectFloor),
    });
  };

  const handleFullPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = fullDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (drag.moved) {
      suppressClickUntilRef.current = performance.now() + 260;
    }
    fullDragRef.current = null;
    setFullDragging(false);
  };

  const handleFullWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const delta = e.deltaY < 0 ? 0.45 : -0.45;
    setFullZoom((prev) => {
      const next = Math.max(1.0, Math.min(5.0, Number((prev + delta).toFixed(2))));
      if (next <= 1.01) setFullPan(null);
      return next;
    });
  };

  const handleFullClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    if (performance.now() < suppressClickUntilRef.current) return;
    triggerMapPoint(
      e.currentTarget,
      e.clientX,
      e.clientY,
      fullZoom,
      fullZoom > 1.05,
      true,
      inspectFloor,
      e.shiftKey
    );
  };

  const handleFullTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    if (e.touches.length === 2) {
      const a = e.touches[0];
      const b = e.touches[1];
      const dist = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
      if (dist > 8) {
        fullPinchRef.current = { startDist: dist, startZoom: fullZoom };
        fullDragRef.current = null;
        touchTapRef.current = null;
        setFullDragging(false);
        suppressClickUntilRef.current = performance.now() + 500;
      }
    } else if (e.touches.length === 1) {
      touchTapRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
  };

  const handleFullTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    if (e.touches.length === 2 && fullPinchRef.current) {
      const a = e.touches[0];
      const b = e.touches[1];
      const dist = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
      if (dist <= 8) return;
      const ratio = dist / fullPinchRef.current.startDist;
      const next = Math.max(1.0, Math.min(5.0, Number((fullPinchRef.current.startZoom * ratio).toFixed(2))));
      setFullZoom(next);
      if (next <= 1.01) setFullPan(null);
      suppressClickUntilRef.current = performance.now() + 450;
    }
  };

  const handleFullTouchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    if (fullPinchRef.current) {
      if (e.touches.length < 2) {
        fullPinchRef.current = null;
        suppressClickUntilRef.current = performance.now() + 300;
      }
      return;
    }
    const start = touchTapRef.current;
    touchTapRef.current = null;
    if (!start || e.changedTouches.length === 0) return;
    const t = e.changedTouches[0];
    if (Math.hypot(t.clientX - start.x, t.clientY - start.y) <= 10 && performance.now() >= suppressClickUntilRef.current) {
      suppressClickUntilRef.current = performance.now() + 450;
      triggerMapPoint(e.currentTarget, t.clientX, t.clientY, fullZoom, fullZoom > 1.05, true, inspectFloor, false);
    }
  };

  const handleFullContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const coords = clientToWorld(e.currentTarget, e.clientX, e.clientY, fullZoom, fullZoom > 1.05, true, inspectFloor);
    if (coords) toggleFlagAt(coords.x, coords.z, inspectFloor);
  };

  const nearbyMonsterCount = useMemo(
    () =>
      monsters.filter(
        (m) =>
          m.state !== 'dead' &&
          normalizeFloor(m.floor) === activePlayerFloor &&
          Math.hypot(m.x - playerX, m.z - playerZ) <= 42
      ).length,
    [monsters, playerX, playerZ, activePlayerFloor]
  );

  const isAutoWalking = activeWalkPath.length > 0;
  const miniCanvasPx = Math.max(122, Math.min(304, (layout?.w ?? 182) - 14));
  const hideMinimapWidget = Boolean(layout && !layout.visible && !editMode);

  const onHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!layout || !onUpdateLayout) return;
    if ((e.target as HTMLElement).closest('button')) return;
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    onBringToFront?.('minimap');
    miniHeaderDragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: layout.x,
      startY: layout.y,
    };
  };

  const onHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = miniHeaderDragRef.current;
    if (!d || d.pointerId !== e.pointerId || !onUpdateLayout) return;
    e.stopPropagation();
    onUpdateLayout('minimap', {
      x: Math.round(d.startX + (e.clientX - d.startClientX)),
      y: Math.round(d.startY + (e.clientY - d.startClientY)),
    });
  };

  const onHeaderPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = miniHeaderDragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    miniHeaderDragRef.current = null;
  };

  const miniCard = (
    <div
      className="pointer-events-auto touch-none select-none flex flex-col overflow-hidden rounded-xl border border-[#b8914c]/45 bg-[#0d121a]/94 shadow-xl"
      onTouchStart={(e) => e.stopPropagation()}
      onTouchMove={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      {/* Minimap Draggable Header */}
      <div
        onPointerDown={onHeaderPointerDown}
        onPointerMove={onHeaderPointerMove}
        onPointerUp={onHeaderPointerEnd}
        onPointerCancel={onHeaderPointerEnd}
        className={`touch-none flex items-center justify-between gap-1 border-b border-[#b8914c]/25 px-2 py-1.5 ${
          layout ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
      >
        <div className="flex min-w-0 items-center gap-1">
          {layout && <GripVertical className="h-3 w-3 shrink-0 text-[#c5a059]/70" />}
          <Compass className="h-3.5 w-3.5 shrink-0 text-[#f6d365]" />
          <span className="truncate text-[10.5px] font-bold text-[#f6d365]">
            {currentLandmark}
          </span>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            title="Open Full World Map (M)"
            aria-label="Open Full World Map"
            onClick={() => onSetWorldMapOpen(true)}
            className="flex h-6 w-6 items-center justify-center rounded bg-[#172030] text-slate-200 hover:bg-[#233148] hover:text-white"
          >
            <Maximize2 className="h-3 w-3" />
          </button>
          <button
            type="button"
            title={collapsed ? 'Show Minimap' : 'Minimize Minimap'}
            aria-label={collapsed ? 'Show Minimap' : 'Minimize Minimap'}
            onClick={toggleCollapsed}
            className="flex h-6 w-6 items-center justify-center rounded bg-[#172030] text-slate-300 hover:bg-[#233148] hover:text-white"
          >
            {collapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Minimap Live Canvas */}
      {!collapsed && (
        <div className="relative p-1.5">
          <div
            style={{ width: miniCanvasPx, height: miniCanvasPx }}
            className="relative overflow-hidden rounded-lg border border-[#b8914c]/35 bg-[#080c12]"
          >
            <canvas
              ref={miniCanvasRef}
              onClick={handleMiniClick}
              onTouchStart={handleMiniTouchStart}
              onTouchMove={(e) => e.stopPropagation()}
              onTouchEnd={handleMiniTouchEnd}
              onContextMenu={handleMiniContextMenu}
              onMouseMove={handleMiniMove}
              onMouseLeave={() => setHoverInfo(null)}
              className={`h-full w-full block touch-none ${flagMode ? 'cursor-crosshair' : 'cursor-pointer'}`}
            />

            {/* Compact Zoom & Flag controls overlaid along bottom-right edge */}
            <div className="pointer-events-auto absolute bottom-1 right-1 flex flex-col gap-0.5">
              <button
                type="button"
                title="Zoom In"
                aria-label="Zoom in minimap"
                onClick={(e) => {
                  e.stopPropagation();
                  setZoomIdx((z) => Math.min(ZOOM_LEVELS.length - 1, z + 1));
                }}
                className="flex h-5 w-5 items-center justify-center rounded bg-[#0d121a]/88 border border-slate-700/80 text-slate-200 hover:text-white"
              >
                <Plus className="h-3 w-3" />
              </button>
              <button
                type="button"
                title="Zoom Out"
                aria-label="Zoom out minimap"
                onClick={(e) => {
                  e.stopPropagation();
                  setZoomIdx((z) => Math.max(0, z - 1));
                }}
                className="flex h-5 w-5 items-center justify-center rounded bg-[#0d121a]/88 border border-slate-700/80 text-slate-200 hover:text-white"
              >
                <Minus className="h-3 w-3" />
              </button>
              <button
                type="button"
                title={flagMode ? 'Flag Mode ON (Click to place/remove pin)' : 'Place Map Flag (or Right-Click)'}
                aria-label="Toggle map flag placement"
                onClick={(e) => {
                  e.stopPropagation();
                  setFlagMode((f) => !f);
                }}
                className={`flex h-5 w-5 items-center justify-center rounded border ${
                  flagMode
                    ? 'border-orange-400 bg-orange-500/85 text-white'
                    : 'border-slate-700/80 bg-[#0d121a]/88 text-slate-300 hover:text-white'
                }`}
              >
                <Flag className="h-2.5 w-2.5" />
              </button>
            </div>

            {hoverInfo && (
              <div className="pointer-events-none absolute top-1 left-1 rounded bg-[#0a0f17]/90 px-1.5 py-0.5 text-[9px] font-mono-num text-slate-200">
                {hoverInfo.label} ({hoverInfo.x}, {hoverInfo.z})
              </div>
            )}
          </div>

          <div className="mt-1 flex items-center justify-between gap-1 text-[9.5px] font-mono-num text-slate-300">
            <span className="truncate">
              {Math.round(playerX)}, {Math.round(playerZ)} · {floorLabel}
            </span>
            <span className="text-red-300 shrink-0">{nearbyMonsterCount} foes</span>
          </div>
          <div className="mt-0.5 flex items-center justify-between gap-1 text-[9.5px] font-mono-num text-slate-300">
            <span
              data-testid="world-clock-badge"
              title={`World Time: ${worldTimeInfo.label}${activePlayerFloor < 0 ? ' (Underground caves remain dark)' : ''}`}
              className="inline-flex items-center gap-1 text-slate-200"
            >
              <TimePhaseIcon className={`h-3 w-3 shrink-0 ${timePhaseStyle.cls}`} />
              <span>{worldTimeInfo.label}</span>
            </span>
            {activePlayerFloor < 0 && (
              <span className="text-[9px] text-amber-300/85 shrink-0">Cave Dark</span>
            )}
          </div>

          {isAutoWalking ? (
            <button
              type="button"
              onClick={onCancelWalk}
              className="mt-1 flex w-full items-center justify-between rounded-md border border-emerald-500/45 bg-emerald-950/75 px-2 py-1 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-900/75"
            >
              <span className="flex items-center gap-1">
                <Navigation className="h-3 w-3 text-emerald-400" />
                Auto-walking
              </span>
              <span className="flex items-center gap-0.5 text-amber-300">
                <Square className="h-2.5 w-2.5 fill-current" />
                Stop
              </span>
            </button>
          ) : (
            <div className="mt-0.5 truncate text-center text-[9px] text-slate-400">
              Tap map to walk · M for Full
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      {!hideMinimapWidget &&
        (layout && onUpdateLayout ? (
          <HudDraggableBox
            id="minimap"
            layout={layout}
            editMode={editMode}
            selected={selected}
            onSelect={onSelect}
            onBringToFront={onBringToFront}
            onUpdateLayout={onUpdateLayout}
            testId="minimap-hud-wrap"
            className={!layout.visible && editMode ? 'opacity-45' : ''}
          >
            {miniCard}
          </HudDraggableBox>
        ) : (
          miniCard
        ))}

      {/* FULL-SCREEN ZOOMABLE WORLD MAP MODAL (Ctrl+M / M / Expand) */}
      {worldMapOpen && (
        <div
          className="fixed inset-0 z-[90] flex flex-col bg-[#070d16] touch-none"
          onClick={() => onSetWorldMapOpen(false)}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
        >
          <div
            className="flex h-full w-full flex-col overflow-hidden bg-[#0b121c]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Compact Full-Screen Modal Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#b8914c]/35 bg-[#0d121a] px-3 py-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <MapIcon className="h-4.5 w-4.5 shrink-0 text-[#f6d365]" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="truncate font-display text-sm sm:text-base font-bold text-[#f6d365] leading-tight">
                      Eternal Realms Atlas
                    </h2>
                    <span className="inline-flex items-center gap-1 rounded border border-slate-700/80 bg-[#121a26] px-1.5 py-0.5 text-[10.5px] font-mono-num text-slate-200 shrink-0">
                      <TimePhaseIcon className={`h-3 w-3 ${timePhaseStyle.cls}`} />
                      <span>{worldTimeInfo.label}</span>
                    </span>
                  </div>
                  <p className="hidden sm:block truncate text-[10.5px] text-slate-400">
                    Eldoria, Port Solis, Aetherport, Darkwood, North Desert &amp; Egypt · Floors 0 to -3
                  </p>
                </div>
              </div>

              {/* Floor Selector Tabs */}
              <div className="flex items-center gap-1 rounded-lg border border-slate-700/80 bg-[#080c12] p-1">
                {FLOOR_TABS.map((ft) => (
                  <button
                    key={ft.floor}
                    type="button"
                    data-testid={`worldmap-floor-${ft.floor}`}
                    onClick={() => setInspectFloor(ft.floor)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      inspectFloor === ft.floor
                        ? 'bg-[#b8914c] text-[#0d1117]'
                        : 'text-slate-300 hover:bg-[#172030]'
                    }`}
                  >
                    {ft.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setFullZoom(1.0);
                    setFullPan(null);
                  }}
                  className={`flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-semibold whitespace-nowrap ${
                    fullZoom <= 1.01
                      ? 'border-[#f6d365] bg-[#f6d365] text-[#0d1117]'
                      : 'border-slate-700 bg-[#151e2c] text-slate-200 hover:bg-[#1e2a3d]'
                  }`}
                  title="Fit entire world on screen"
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>Full World</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setFullZoom((z) => {
                      const next = Math.max(1.0, Number((z - 0.45).toFixed(2)));
                      if (next <= 1.01) setFullPan(null);
                      return next;
                    })
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-[#151e2c] text-slate-200 hover:bg-[#1e2a3d]"
                  aria-label="Zoom out world map"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-10 text-center font-mono-num text-xs text-slate-300">
                  {fullZoom.toFixed(1)}x
                </span>
                <button
                  type="button"
                  onClick={() => setFullZoom((z) => Math.min(5.0, Number((z + 0.45).toFixed(2))))}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-[#151e2c] text-slate-200 hover:bg-[#1e2a3d]"
                  aria-label="Zoom in world map"
                >
                  <Plus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setFlagMode((f) => !f)}
                  className={`flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold ${
                    flagMode
                      ? 'border-orange-400 bg-orange-600/80 text-white'
                      : 'border-slate-700 bg-[#151e2c] text-slate-200 hover:bg-[#1e2a3d]'
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" />
                  <span>{flagMode ? 'Placing Flags' : 'Flag'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSetWorldMapOpen(false)}
                  aria-label="Close world map"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-[#151e2c] text-slate-300 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Modal Body: Edge-to-Edge Full-Screen Map Canvas + Collapsible Mobile Directory */}
            <div className="relative flex flex-1 min-h-0 flex-col md:flex-row overflow-hidden">
              <div
                className="relative flex-1 min-h-0 overflow-hidden"
                style={{ backgroundColor: getAtlasBackdropColor(inspectFloor) }}
              >
                <canvas
                  ref={fullCanvasRef}
                  onPointerDown={handleFullPointerDown}
                  onPointerMove={handleFullPointerMove}
                  onPointerUp={handleFullPointerUp}
                  onPointerCancel={handleFullPointerUp}
                  onWheel={handleFullWheel}
                  onClick={handleFullClick}
                  onTouchStart={handleFullTouchStart}
                  onTouchMove={handleFullTouchMove}
                  onTouchEnd={handleFullTouchEnd}
                  onTouchCancel={handleFullTouchEnd}
                  onContextMenu={handleFullContextMenu}
                  onMouseLeave={() => setFullHoverInfo(null)}
                  className={`h-full w-full block touch-none select-none ${
                    flagMode ? 'cursor-crosshair' : fullDragging ? 'cursor-grabbing' : fullZoom > 1.01 ? 'cursor-grab' : 'cursor-pointer'
                  }`}
                />
                {fullHoverInfo && (
                  <div className="pointer-events-none absolute top-2.5 left-2.5 rounded-md border border-[#b8914c]/45 bg-[#0b1019]/92 px-2.5 py-1 text-xs text-slate-100 shadow-lg">
                    <span className="font-semibold text-[#f6d365]">{fullHoverInfo.label}</span>
                    <span className="ml-2 font-mono-num text-slate-400">
                      ({fullHoverInfo.x}, {fullHoverInfo.z}) · F{inspectFloor}
                    </span>
                  </div>
                )}
                {inspectFloor !== activePlayerFloor && (
                  <div className="pointer-events-none absolute top-2.5 right-2.5 rounded-md border border-amber-400/50 bg-[#1c160b]/92 px-2.5 py-1 text-[11px] font-semibold text-amber-200">
                    Inspecting Floor {inspectFloor} (You: F{activePlayerFloor})
                  </div>
                )}

                {/* Mobile floating toggle for collapsible Fast Navigation & Legend */}
                <button
                  type="button"
                  data-testid="worldmap-mobile-nav-toggle"
                  onClick={() => setMobileNavOpen((v) => !v)}
                  className="md:hidden absolute bottom-3 left-3 z-20 flex items-center gap-1.5 rounded-lg border border-[#c5a059]/65 bg-[#0d121a]/92 px-3 py-2 text-xs font-bold text-[#f6d365] shadow-xl"
                >
                  <MapIcon className="h-3.5 w-3.5" />
                  <span>{mobileNavOpen ? 'Hide Places' : 'Places & Legend'}</span>
                  {mobileNavOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
                </button>

                {isAutoWalking && inspectFloor === activePlayerFloor && (
                  <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 rounded-lg border border-emerald-500/50 bg-emerald-950/92 px-3 py-1.5 text-xs text-emerald-100 shadow-xl whitespace-nowrap">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <Navigation className="h-3.5 w-3.5 text-emerald-400" />
                      Walking ({activeWalkPath.length} tiles)
                    </span>
                    <button
                      type="button"
                      onClick={onCancelWalk}
                      className="rounded bg-emerald-800/80 px-2 py-0.5 text-[11px] font-semibold text-amber-200 hover:bg-emerald-700"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>

              {/* Landmark Quick-Walk Directory & Legend (collapsible bottom drawer on mobile, slim sidebar on desktop) */}
              <div
                className={`${
                  mobileNavOpen ? 'flex max-h-[54vh]' : 'hidden'
                } md:flex md:max-h-none md:w-64 w-full flex-col justify-between border-t md:border-t-0 md:border-l border-slate-800 bg-[#0b1018] p-3 overflow-y-auto shrink-0`}
              >
                <div>
                  {questTarget && (
                    <button
                      type="button"
                      onClick={() => {
                        if (normalizeFloor(questTarget.floor) === activePlayerFloor) {
                          onWalkTo(questTarget.x, questTarget.z);
                          onSetWorldMapOpen(false);
                        } else {
                          setInspectFloor(normalizeFloor(questTarget.floor));
                        }
                      }}
                      className="mb-3 flex w-full items-center justify-between rounded-lg border border-amber-400/70 bg-amber-950/60 px-2.5 py-2 text-left hover:bg-amber-900/60"
                    >
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold text-amber-300">
                          Tracked Quest Target
                        </div>
                        <div className="truncate text-xs font-bold text-white">
                          ★ {questTarget.label}
                        </div>
                      </div>
                      <span className="ml-2 shrink-0 font-mono-num text-[11px] font-bold text-amber-300">
                        {normalizeFloor(questTarget.floor) === activePlayerFloor
                          ? `${Math.round(Math.hypot(questTarget.x - playerX, questTarget.z - playerZ))}m`
                          : `F${normalizeFloor(questTarget.floor)}`}
                      </span>
                    </button>
                  )}
                  <div className="text-xs font-semibold text-slate-300">
                    {inspectFloor === activePlayerFloor
                      ? 'Fast Navigation (Click to Walk)'
                      : `Floor ${inspectFloor} Landmarks`}
                  </div>
                  <div className="mt-2 grid grid-cols-2 md:grid-cols-1 gap-1.5">
                    {WORLD_LANDMARKS.filter((lm) =>
                      inspectFloor === 0 ? lm.floor === 0 : lm.floor === inspectFloor
                    ).map((lm) => {
                      const dist = Math.round(Math.hypot(lm.x - playerX, lm.z - playerZ));
                      const canWalkDirectly = lm.floor === activePlayerFloor;
                      return (
                        <button
                          key={lm.id}
                          type="button"
                          onClick={() => {
                            if (canWalkDirectly) {
                              onWalkTo(lm.x, lm.z);
                              onSetWorldMapOpen(false);
                            } else {
                              setInspectFloor(lm.floor);
                            }
                          }}
                          className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#121926] px-2.5 py-1.5 text-left transition-colors hover:border-[#b8914c]/60 hover:bg-[#192336]"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="inline-block h-2 w-2 shrink-0 rotate-45"
                                style={{ backgroundColor: LANDMARK_COLOR[lm.category] }}
                              />
                              <span className="truncate text-xs font-semibold text-slate-100">
                                {lm.name}
                              </span>
                            </div>
                            <div className="truncate text-[10px] text-slate-400">{lm.levelHint}</div>
                          </div>
                          <span className="ml-2 shrink-0 font-mono-num text-[10px] text-slate-400">
                            {canWalkDirectly ? `${dist}m` : `F${lm.floor}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Map Legend */}
                <div className="mt-4 border-t border-slate-800 pt-3">
                  <div className="grid grid-cols-2 gap-y-1.5 gap-x-2 text-[11px] text-slate-300">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-[#facc15]" /> You
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-white" /> Party
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#ef4444]" /> Monsters
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#3b82f6]" /> NPCs
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-[#f59e0b]" /> Stairs / Loot
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#34d399]" /> Walk Path
                    </span>
                    <span className="flex items-center gap-1.5 text-amber-200">
                      <span className="h-2.5 w-2.5 rotate-45 bg-[#fef08a] border border-amber-500" /> Quest Target
                    </span>
                  </div>
                  {flags.length > 0 && (
                    <div className="mt-2.5 flex items-center justify-between text-[10px] text-slate-400">
                      <span>{flags.length} custom flag(s) placed</span>
                      <button
                        type="button"
                        onClick={() => {
                          setFlags([]);
                          saveFlags(characterId, []);
                        }}
                        className="text-orange-300 hover:underline"
                      >
                        Clear flags
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
});

MinimapOverlay.displayName = 'MinimapOverlay';
