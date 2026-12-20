import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Compass, Globe, Layers, MapPin, Minus, Move, Plus, Shield, Skull } from 'lucide-react';
import { MONSTER_TEMPLATES, ZONES } from '../shared/gameData';
import {
  FLOOR_IDS,
  GRID_HEIGHT,
  GRID_WIDTH,
  TILE_SIZE,
  WORLD_LANDMARKS,
  WORLD_MAX_X,
  WORLD_MAX_Z,
  WORLD_MIN_X,
  WORLD_MIN_Z,
  WORLD_NPCS,
  getGridCells,
  type FloorId,
  type TileKind,
} from '../shared/worldGrid';
import { portalApi } from '../services/portalApi';
import type { RealmSummary } from '../shared/portalTypes';
import { PageBannerHeader } from './portalHelpers';

interface WorldPageProps {
  summary: RealmSummary | null;
  onNavigate: (path: string) => void;
  onPlayNow: () => void;
}

const TILE_COLORS: Record<TileKind, string> = {
  cobble: '#848078',
  floor_wood: '#755336',
  grass: '#2d5736',
  dirt: '#6d5137',
  sandstone: '#918569',
  basalt: '#3c3844',
  stairs: '#f59e0b',
  wall: '#181c24',
  water: '#1d4f8a',
  tree: '#163820',
};

const FLOOR_LABELS: Record<FloorId, string> = {
  0: 'Surface (0)',
  [-1]: 'Depth -1',
  [-2]: 'Depth -2',
  [-3]: 'Depth -3',
};

const WORLD_WIDTH_M = WORLD_MAX_X - WORLD_MIN_X;
const WORLD_HEIGHT_M = WORLD_MAX_Z - WORLD_MIN_Z;
const WORLD_CENTER_X = (WORLD_MIN_X + WORLD_MAX_X) * 0.5;
const WORLD_CENTER_Z = (WORLD_MIN_Z + WORLD_MAX_Z) * 0.5;

const SURFACE_REGION_LABELS: {
  name: string;
  sub?: string;
  x: number;
  z: number;
  kind: 'city' | 'region';
  minZoom?: number;
}[] = [
  { name: 'CITY OF EGYPT', sub: 'Safe Zone', x: 145, z: -480, kind: 'city' },
  { name: 'NORTH DESERT', sub: 'Lv.45–100', x: 175, z: -292, kind: 'region' },
  { name: 'REST OASIS', sub: 'Safe Camp', x: 124, z: -240, kind: 'region', minZoom: 1.0 },
  { name: 'ROAD TO EGYPT', sub: 'Lv.45–60', x: 132, z: -158, kind: 'region', minZoom: 1.15 },
  { name: 'GREAT PYRAMIDS', x: 350, z: -460, kind: 'region', minZoom: 1.0 },
  { name: 'ELDORIA', sub: 'Capital · Safe', x: 0, z: 0, kind: 'city' },
  { name: 'WEST HARBOR', x: -114, z: -42, kind: 'city', minZoom: 1.3 },
  { name: 'PORT SOLIS', sub: 'Safe Harbor', x: 172, z: 0, kind: 'city' },
  { name: 'AETHERPORT', sub: 'Safe', x: 398, z: 0, kind: 'city' },
  { name: 'DARKWOOD', sub: 'Lv.50–60', x: 502, z: 18, kind: 'region' },
  { name: 'FROSTPEAK', x: -64, z: -64, kind: 'region' },
  { name: 'VENOM MARSH', x: 66, z: -64, kind: 'region' },
  { name: 'CATACOMBS', x: -64, z: 68, kind: 'region' },
  { name: 'INFERNAL ABYSS', x: 66, z: 68, kind: 'region' },
  { name: 'CORAL SHORES', x: 185, z: -72, kind: 'region', minZoom: 1.35 },
  { name: 'CORSAIR COVE', x: 266, z: -8, kind: 'region', minZoom: 1.35 },
  { name: 'ABYSSAL REEF', x: 254, z: 78, kind: 'region', minZoom: 1.35 },
];

export const WorldPage: React.FC<WorldPageProps> = ({ summary, onNavigate, onPlayNow }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const floorBitmapCacheRef = useRef<Map<FloorId, HTMLCanvasElement>>(new Map());
  const dragStateRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startCx: number;
    startCz: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const pinchRef = useRef<{ startDist: number; startZoom: number } | null>(null);

  const [selectedFloor, setSelectedFloor] = useState<FloorId>(0);
  const [selectedLandmarkId, setSelectedLandmarkId] = useState<string>('egypt_city');
  const [showSpawns, setShowSpawns] = useState(true);
  const [showNpcs, setShowNpcs] = useState(true);
  const [zoom, setZoom] = useState<number>(1.0);
  const [panCenter, setPanCenter] = useState<{ cx: number; cz: number }>({
    cx: WORLD_CENTER_X,
    cz: WORLD_CENTER_Z,
  });
  const [isDragging, setIsDragging] = useState(false);
  const [spawns, setSpawns] = useState<
    Record<string, { spawnCount: number; coordinates: { x: number; z: number }[] }>
  >({});

  useEffect(() => {
    portalApi
      .getCreatureSpawns()
      .then((res) => setSpawns(res.spawns || {}))
      .catch(() => {});
  }, []);

  const getFloorBitmap = useCallback((floor: FloorId): HTMLCanvasElement => {
    const existing = floorBitmapCacheRef.current.get(floor);
    if (existing) return existing;
    const cellPx = 3;
    const wPx = GRID_WIDTH * cellPx;
    const hPx = GRID_HEIGHT * cellPx;
    const off = document.createElement('canvas');
    off.width = wPx;
    off.height = hPx;
    const ctx = off.getContext('2d');
    if (ctx) {
      const cells = getGridCells(floor);
      for (let gz = 0; gz < GRID_HEIGHT; gz++) {
        for (let gx = 0; gx < GRID_WIDTH; gx++) {
          const cell = cells[gz * GRID_WIDTH + gx];
          if (!cell) continue;
          ctx.fillStyle = TILE_COLORS[cell.kind] || '#2d5736';
          ctx.fillRect(gx * cellPx, gz * cellPx, cellPx, cellPx);
          if (cell.walkable && cell.level === 1 && cell.kind !== 'stairs') {
            ctx.fillStyle = 'rgba(255,240,195,0.16)';
            ctx.fillRect(gx * cellPx, gz * cellPx, cellPx, cellPx);
          } else if (cell.walkable && cell.level === -1 && cell.kind !== 'stairs') {
            ctx.fillStyle = 'rgba(0,0,0,0.24)';
            ctx.fillRect(gx * cellPx, gz * cellPx, cellPx, cellPx);
          }
        }
      }
    }
    floorBitmapCacheRef.current.set(floor, off);
    return off;
  }, []);

  const computeViewWindow = useCallback(
    (zLevel: number, center: { cx: number; cz: number }) => {
      const zClamped = Math.max(1.0, Math.min(5.0, zLevel));
      const halfSpanX = (WORLD_WIDTH_M * 0.5) / zClamped;
      const halfSpanZ = (WORLD_HEIGHT_M * 0.5) / zClamped;
      const cx =
        halfSpanX * 2 >= WORLD_WIDTH_M
          ? WORLD_CENTER_X
          : Math.max(WORLD_MIN_X + halfSpanX, Math.min(WORLD_MAX_X - halfSpanX, center.cx));
      const cz =
        halfSpanZ * 2 >= WORLD_HEIGHT_M
          ? WORLD_CENTER_Z
          : Math.max(WORLD_MIN_Z + halfSpanZ, Math.min(WORLD_MAX_Z - halfSpanZ, center.cz));
      return { cx, cz, halfSpanX, halfSpanZ, zClamped };
    },
    []
  );

  const handleResetFullWorld = useCallback(() => {
    setZoom(1.0);
    setPanCenter({ cx: WORLD_CENTER_X, cz: WORLD_CENTER_Z });
  }, []);

  const adjustZoom = useCallback(
    (delta: number) => {
      setZoom((prev) => {
        const next = Math.max(1.0, Math.min(5.0, Number((prev + delta).toFixed(2))));
        if (next <= 1.01) {
          setPanCenter({ cx: WORLD_CENTER_X, cz: WORLD_CENTER_Z });
        } else {
          setPanCenter((cur) => {
            const win = computeViewWindow(next, cur);
            return { cx: win.cx, cz: win.cz };
          });
        }
        return next;
      });
    },
    [computeViewWindow]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cellPx = 3;
    const wPx = GRID_WIDTH * cellPx;
    const hPx = GRID_HEIGHT * cellPx;
    if (canvas.width !== wPx) canvas.width = wPx;
    if (canvas.height !== hPx) canvas.height = hPx;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { cx, cz, halfSpanX, halfSpanZ, zClamped } = computeViewWindow(zoom, panCenter);
    const minX = cx - halfSpanX;
    const minZ = cz - halfSpanZ;
    const spanX = halfSpanX * 2;
    const spanZ = halfSpanZ * 2;

    const bitmap = getFloorBitmap(selectedFloor);
    const sx = ((minX - WORLD_MIN_X) / WORLD_WIDTH_M) * bitmap.width;
    const sy = ((minZ - WORLD_MIN_Z) / WORLD_HEIGHT_M) * bitmap.height;
    const sw = (spanX / WORLD_WIDTH_M) * bitmap.width;
    const sh = (spanZ / WORLD_HEIGHT_M) * bitmap.height;

    ctx.fillStyle = '#070a10';
    ctx.fillRect(0, 0, wPx, hPx);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, wPx, hPx);
    ctx.imageSmoothingEnabled = true;

    const toPx = (wx: number, wz: number) => ({
      px: ((wx - minX) / spanX) * wPx,
      py: ((wz - minZ) / spanZ) * hPx,
    });

    // Safe Protection Zone Borders on Surface
    if (selectedFloor === 0) {
      const safeZones: [number, number, number, number][] = [
        [-26, -26, 26, 26], // Eldoria Citadel
        [-134, -56, -94, -28], // Eldoria West Harbor
        [134, -36, 205, 36], // Port Solis
        [322, -52, 436, 52], // Aetherport Showcase City
        [52, -550, 238, -412], // Safe City of Egypt & Nile Harbor
        [112, -248, 136, -232], // Caravan Rest Oasis
      ];
      ctx.strokeStyle = 'rgba(246, 211, 101, 0.65)';
      ctx.lineWidth = Math.max(1.5, Math.min(2.8, 1.5 * zClamped));
      ctx.setLineDash([7, 5]);
      for (const [x1, z1, x2, z2] of safeZones) {
        const min = toPx(x1, z1);
        const max = toPx(x2, z2);
        ctx.strokeRect(min.px, min.py, max.px - min.px, max.py - min.py);
      }
      ctx.setLineDash([]);
    }

    // Creature Spawns
    if (showSpawns && selectedFloor === 0) {
      for (const [tid, info] of Object.entries(spawns)) {
        const tpl = MONSTER_TEMPLATES[tid];
        if (!tpl) continue;
        for (const c of info.coordinates) {
          const { px, py } = toPx(c.x, c.z);
          if (px < -12 || px > wPx + 12 || py < -12 || py > hPx + 12) continue;
          ctx.beginPath();
          ctx.arc(px, py, tpl.isBoss ? 5.2 : 3.1, 0, Math.PI * 2);
          ctx.fillStyle = tpl.isBoss ? '#f43f5e' : '#f97316';
          ctx.fill();
          ctx.strokeStyle = '#090c12';
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
      }
    }

    // NPC Markers on Active Floor
    if (showNpcs) {
      for (const npc of WORLD_NPCS) {
        if (npc.floor !== selectedFloor) continue;
        const { px, py } = toPx(npc.x, npc.z);
        if (px < -12 || px > wPx + 12 || py < -12 || py > hPx + 12) continue;
        ctx.beginPath();
        ctx.arc(px, py, Math.min(6, 4.0 * Math.sqrt(zClamped)), 0, Math.PI * 2);
        ctx.fillStyle = '#38bdf8';
        ctx.fill();
        ctx.strokeStyle = '#090c12';
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
    }

    // Landmarks on Active Floor
    for (const lm of WORLD_LANDMARKS) {
      if (lm.floor !== selectedFloor) continue;
      const { px, py } = toPx(lm.x, lm.z);
      if (px < -24 || px > wPx + 24 || py < -24 || py > hPx + 24) continue;
      const isSelected = lm.id === selectedLandmarkId;
      ctx.beginPath();
      ctx.arc(px, py, isSelected ? 7.5 : 4.6, 0, Math.PI * 2);
      ctx.fillStyle = isSelected ? '#f6d365' : '#e2e8f0';
      ctx.fill();
      ctx.strokeStyle = '#090c12';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      if (zClamped >= 1.55 || isSelected || selectedFloor < 0) {
        ctx.save();
        ctx.font = isSelected ? 'bold 13px sans-serif' : '600 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(7, 10, 16, 0.94)';
        ctx.strokeText(lm.shortLabel, px, py - (isSelected ? 9 : 7));
        ctx.fillStyle = isSelected ? '#fde68a' : '#f1f5f9';
        ctx.fillText(lm.shortLabel, px, py - (isSelected ? 9 : 7));
        ctx.restore();
      }
    }

    // Crisp City & Region Labels (always legible on Full World view and zoomed in)
    if (selectedFloor === 0) {
      for (const lbl of SURFACE_REGION_LABELS) {
        if (lbl.minZoom && zClamped < lbl.minZoom) continue;
        const { px, py } = toPx(lbl.x, lbl.z);
        if (px < -60 || px > wPx + 60 || py < -40 || py > hPx + 40) continue;
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const isCity = lbl.kind === 'city';
        ctx.font = isCity ? '700 16px Georgia, serif' : '700 13px sans-serif';
        ctx.lineWidth = 4.5;
        ctx.strokeStyle = 'rgba(6, 9, 15, 0.94)';
        ctx.strokeText(lbl.name, px, py - (lbl.sub ? 8 : 0));
        ctx.fillStyle = isCity ? '#fde68a' : '#cbd5e1';
        ctx.fillText(lbl.name, px, py - (lbl.sub ? 8 : 0));

        if (lbl.sub) {
          ctx.font = '600 11px sans-serif';
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = 'rgba(6, 9, 15, 0.94)';
          ctx.strokeText(lbl.sub, px, py + 9);
          ctx.fillStyle = lbl.sub.includes('Safe') ? '#6ee7b7' : '#fbbf24';
          ctx.fillText(lbl.sub, px, py + 9);
        }
        ctx.restore();
      }
    }
  }, [spawns, showSpawns, showNpcs, selectedLandmarkId, selectedFloor, zoom, panCenter, getFloorBitmap, computeViewWindow]);

  const activeLandmark =
    WORLD_LANDMARKS.find((l) => l.id === selectedLandmarkId) || WORLD_LANDMARKS[0];

  const handleSelectLandmark = (lmId: string) => {
    setSelectedLandmarkId(lmId);
    const lm = WORLD_LANDMARKS.find((item) => item.id === lmId);
    if (lm) {
      if (lm.floor !== selectedFloor) {
        setSelectedFloor(lm.floor);
      }
      if (zoom > 1.05) {
        setPanCenter({ cx: lm.x, cz: lm.z });
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const win = computeViewWindow(zoom, panCenter);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCx: win.cx,
      startCz: win.cz,
      moved: false,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dxPx = e.clientX - drag.startClientX;
    const dyPx = e.clientY - drag.startClientY;
    if (Math.hypot(dxPx, dyPx) > 5) {
      drag.moved = true;
    }
    if (!drag.moved) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const win = computeViewWindow(zoom, { cx: drag.startCx, cz: drag.startCz });
    const worldPerPxX = (win.halfSpanX * 2) / rect.width;
    const worldPerPxZ = (win.halfSpanZ * 2) / rect.height;
    const next = computeViewWindow(zoom, {
      cx: drag.startCx - dxPx * worldPerPxX,
      cz: drag.startCz - dyPx * worldPerPxZ,
    });
    setPanCenter({ cx: next.cx, cz: next.cz });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (drag.moved) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 60);
    }
    dragStateRef.current = null;
    setIsDragging(false);
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.35 : -0.35;
    adjustZoom(delta);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 2) {
      const a = e.touches[0];
      const b = e.touches[1];
      const dist = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
      if (dist > 8) {
        pinchRef.current = { startDist: dist, startZoom: zoom };
        dragStateRef.current = null;
        setIsDragging(false);
        suppressClickRef.current = true;
      }
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 2 && pinchRef.current) {
      e.preventDefault();
      const a = e.touches[0];
      const b = e.touches[1];
      const dist = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
      if (dist <= 8) return;
      const ratio = dist / pinchRef.current.startDist;
      const next = Math.max(1.0, Math.min(5.0, Number((pinchRef.current.startZoom * ratio).toFixed(2))));
      setZoom(next);
      if (next <= 1.01) {
        setPanCenter({ cx: WORLD_CENTER_X, cz: WORLD_CENTER_Z });
      } else {
        setPanCenter((cur) => {
          const win = computeViewWindow(next, cur);
          return { cx: win.cx, cz: win.cz };
        });
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length < 2 && pinchRef.current) {
      pinchRef.current = null;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 140);
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (suppressClickRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const { cx, cz, halfSpanX, halfSpanZ } = computeViewWindow(zoom, panCenter);
    const wx = cx - halfSpanX + nx * (halfSpanX * 2);
    const wz = cz - halfSpanZ + ny * (halfSpanZ * 2);

    const pool = WORLD_LANDMARKS.filter((lm) => lm.floor === selectedFloor);
    const searchList = pool.length > 0 ? pool : WORLD_LANDMARKS;
    let closest = searchList[0];
    let bestD = Infinity;
    for (const lm of searchList) {
      const d = Math.hypot(lm.x - wx, lm.z - wz);
      if (d < bestD) {
        bestD = d;
        closest = lm;
      }
    }
    if (closest) setSelectedLandmarkId(closest.id);
  };

  const totalMetersW = GRID_WIDTH * TILE_SIZE;
  const totalMetersH = GRID_HEIGHT * TILE_SIZE;

  return (
    <div>
      <PageBannerHeader
        kicker="Atlas & Lore"
        title="World Information"
        subtitle={`Explore the ${GRID_WIDTH}×${GRID_HEIGHT} tile (${totalMetersW}m × ${totalMetersH}m) continent of Eternal Realms across four vertical floors, safe harbor cities, and high-level hunting grounds.`}
        rightSlot={
          <button
            type="button"
            onClick={onPlayNow}
            className="rounded-lg bg-gradient-to-b from-[#e4be6d] to-[#b4893d] px-4 py-2 font-display text-xs font-bold text-[#0b0e14] whitespace-nowrap"
          >
            Enter World
          </button>
        }
      />

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-10">
        {/* Realm Mechanics Strip */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-4">
            <div className="text-xs text-slate-400">Active Server</div>
            <div className="mt-1 font-display text-lg font-bold text-[#f6d365]">
              {summary?.worldName || 'Eldoria'}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-4">
            <div className="text-xs text-slate-400">PvP Ruleset</div>
            <div className="mt-1 font-display text-lg font-bold text-[#fff7e6]">
              {summary?.pvpMode || 'Open PvP'}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-4">
            <div className="text-xs text-slate-400">Experience / Loot</div>
            <div className="mt-1 font-mono-num text-lg font-bold text-emerald-300">
              {summary?.xpRate ?? 1}x / {summary?.lootRate ?? 1}x
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-4">
            <div className="text-xs text-slate-400">World Scale</div>
            <div className="mt-1 font-mono-num text-lg font-bold text-[#f0ece2]">
              {GRID_WIDTH} × {GRID_HEIGHT} ({FLOOR_IDS.length} Floors)
            </div>
          </div>
        </section>

        {/* Interactive World Map */}
        <section className="space-y-6">
          <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-display font-bold text-[#fff7e6]">
                <Compass className="h-4 w-4 text-[#f6d365]" />
                <span>Interactive Continent Atlas</span>
                {zoom > 1.01 && (
                  <span className="ml-1 inline-flex items-center gap-1 text-[11px] font-normal text-slate-400">
                    <Move className="h-3 w-3" /> Drag to pan
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <div className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#090d14] p-1">
                  <Layers className="h-3.5 w-3.5 text-[#c5a059] ml-1.5 mr-0.5" />
                  {FLOOR_IDS.map((fid) => (
                    <button
                      key={fid}
                      type="button"
                      onClick={() => setSelectedFloor(fid)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        selectedFloor === fid
                          ? 'bg-[#c5a059] text-[#090c12]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {FLOOR_LABELS[fid]}
                    </button>
                  ))}
                </div>

                {/* Full World Fit-to-Screen + Zoom Controls */}
                <div className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#090d14] p-1">
                  <button
                    type="button"
                    onClick={handleResetFullWorld}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                      zoom <= 1.01
                        ? 'bg-[#f6d365] text-[#090c12]'
                        : 'text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <Globe className="h-3 w-3" />
                    <span>Full World</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustZoom(-0.45)}
                    disabled={zoom <= 1.0}
                    aria-label="Zoom out atlas"
                    className="flex h-6 w-6 items-center justify-center rounded text-slate-200 hover:bg-slate-800 disabled:opacity-40"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-10 text-center font-mono-num text-[11px] text-[#f6d365]">
                    {zoom.toFixed(1)}x
                  </span>
                  <button
                    type="button"
                    onClick={() => adjustZoom(0.45)}
                    disabled={zoom >= 5.0}
                    aria-label="Zoom in atlas"
                    className="flex h-6 w-6 items-center justify-center rounded text-slate-200 hover:bg-slate-800 disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showNpcs}
                    onChange={(e) => setShowNpcs(e.target.checked)}
                    className="accent-[#38bdf8]"
                  />
                  <span>NPCs</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showSpawns}
                    onChange={(e) => setShowSpawns(e.target.checked)}
                    className="accent-[#f97316]"
                  />
                  <span>Spawns</span>
                </label>
              </div>
            </div>

            <div className="flex justify-center overflow-hidden rounded-lg border border-slate-800 bg-[#070a10] p-2">
              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
                onTouchCancel={handleTouchEnd}
                onWheel={handleCanvasWheel}
                onClick={handleCanvasClick}
                style={{ aspectRatio: `${GRID_WIDTH} / ${GRID_HEIGHT}` }}
                className={`block w-full max-w-[780px] max-h-[76vh] touch-none select-none ${
                  isDragging ? 'cursor-grabbing' : zoom > 1.01 ? 'cursor-grab' : 'cursor-crosshair'
                }`}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-400">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#f6d365]" /> Selected Landmark
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#38bdf8]" /> Citizen NPC
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#f97316]" /> Hunting Spawn
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#f43f5e]" /> World Boss
                </span>
              </div>
              <span className="font-mono-num text-slate-400">
                Eldoria (0,0) · Port Solis (+170,0) · Aetherport (+400,0) · North Desert &amp; Egypt (+137,-475)
              </span>
            </div>
          </div>

          {/* Selected Landmark & Directory */}
          <div className="grid gap-6 lg:grid-cols-12 items-start">
            <div className="lg:col-span-4 rounded-xl border border-[#c5a059]/35 bg-[#0e131d] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs uppercase tracking-wider text-[#c5a059]">
                  {ZONES[activeLandmark.zone]?.name || activeLandmark.zone}
                </span>
                <span className="font-mono-num text-xs text-slate-400">
                  Floor {activeLandmark.floor} · X:{activeLandmark.x} · Z:{activeLandmark.z}
                </span>
              </div>
              <h2 className="font-display text-xl font-bold text-[#fff7e6]">{activeLandmark.name}</h2>
              <p className="text-sm text-[#cbbda4]">{activeLandmark.levelHint}</p>
            </div>

            <div className="lg:col-span-8 rounded-xl border border-slate-800 bg-[#0e131d] p-5 space-y-3">
              <h3 className="font-display text-base font-bold text-[#fff7e6]">
                Landmarks &amp; Waypoints ({WORLD_LANDMARKS.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[290px] overflow-y-auto pr-1">
                {WORLD_LANDMARKS.map((lm) => (
                  <button
                    key={lm.id}
                    type="button"
                    onClick={() => handleSelectLandmark(lm.id)}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                      lm.id === selectedLandmarkId
                        ? 'border-[#f6d365] bg-[#192132] text-[#f6d365]'
                        : 'border-slate-800 bg-[#0b1019] text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <span className="truncate font-medium">{lm.name}</span>
                    <span className="font-mono-num text-[10px] text-slate-400 shrink-0">
                      F{lm.floor} {lm.x},{lm.z}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* All Regions Breakdown */}
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-bold text-[#fff7e6]">
            Regions &amp; Hunting Grounds ({Object.keys(ZONES).length})
          </h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {Object.values(ZONES).map((z) => (
              <div key={z.id} className="rounded-xl border border-slate-800 bg-[#0e131d] p-5 space-y-2 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-lg font-bold text-[#fff7e6]">{z.name}</h3>
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono-num text-[#cbbda4] shrink-0">
                      {z.safeZone ? (
                        <>
                          <Shield className="h-3.5 w-3.5 text-emerald-400" />
                          <span className="text-emerald-300">Protection Zone</span>
                        </>
                      ) : (
                        <>
                          <Skull className="h-3.5 w-3.5 text-amber-400" />
                          <span>{z.recommendedLevel}</span>
                        </>
                      )}
                    </span>
                  </div>
                  <p className="text-sm text-[#b9b2a4]">{z.subtitle}</p>
                </div>
                <div className="pt-2 flex items-center justify-between text-xs text-slate-400">
                  <span className="font-mono-num">Center: X:{z.center[0]} / Z:{z.center[1]}</span>
                  <button
                    type="button"
                    onClick={() => onNavigate('/creatures')}
                    className="text-[#f6d365] hover:underline"
                  >
                    View Bestiary
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Citizens & NPCs */}
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-bold text-[#fff7e6]">
            Realm Citizens &amp; Ship Captains ({WORLD_NPCS.length})
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {WORLD_NPCS.map((npc) => (
              <div key={npc.id} className="rounded-xl border border-slate-800 bg-[#0e131d] p-4 space-y-1.5">
                <div className="flex items-center gap-2 font-display text-base font-bold text-[#fff7e6]">
                  <MapPin className="h-4 w-4 text-sky-400 shrink-0" />
                  <span>{npc.name}</span>
                </div>
                <p className="text-xs text-[#cbbda4]">{npc.role}</p>
                <p className="font-mono-num text-[11px] text-slate-400">
                  Floor {npc.floor} · X:{npc.x} · Z:{npc.z}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
