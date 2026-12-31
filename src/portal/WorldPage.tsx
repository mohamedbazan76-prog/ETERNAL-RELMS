import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  Compass,
  Globe,
  Layers,
  MapPin,
  Maximize2,
  Minimize2,
  Minus,
  Move,
  Plus,
  Shield,
  Skull,
} from 'lucide-react';
import { MONSTER_TEMPLATES, ZONES, type ZoneId } from '../shared/gameData';
import { isIceContinentZone } from '../shared/iceContinent';
import { isFiveCitiesZone } from '../shared/premiumWorldExpansion';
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
  type FloorId,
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
import { portalApi } from '../services/portalApi';
import {
  WORLD_REGION_PRESETS,
  getBreadcrumbTrail,
  type WorldRegionPreset,
} from '../shared/portalShowcase';
import type { RealmSummary } from '../shared/portalTypes';
import { PORTAL_MEDIA } from './mediaLibrary';
import { ArtworkFrame } from './PortalArtwork';
import { PageBannerHeader } from './portalHelpers';

interface WorldPageProps {
  summary: RealmSummary | null;
  onNavigate: (path: string) => void;
  onPlayNow: () => void;
}

const FLOOR_LABELS: Record<FloorId, string> = {
  0: 'Surface (0)',
  [-1]: 'Depth -1',
  [-2]: 'Depth -2',
  [-3]: 'Depth -3',
  [-4]: 'Catacombs (-4)',
  [-5]: 'Sealed Abyss (-5)',
};

const WORLD_WIDTH_M = WORLD_MAX_X - WORLD_MIN_X;
const WORLD_HEIGHT_M = WORLD_MAX_Z - WORLD_MIN_Z;
const WORLD_CENTER_X = (WORLD_MIN_X + WORLD_MAX_X) * 0.5;
const WORLD_CENTER_Z = (WORLD_MIN_Z + WORLD_MAX_Z) * 0.5;

const UNDERGROUND_ZONES = new Set<ZoneId>([
  'dark_cave',
  'catacombs',
  'infernal_abyss',
  'solis_abyss',
  'underworld_caves',
  'rimepeak_caverns',
]);

function parseMinZoneLevel(rec: string): number {
  const m = /\d+/.exec(rec);
  return m ? Number(m[0]) : 1;
}

export const WorldPage: React.FC<WorldPageProps> = ({ summary, onNavigate, onPlayNow }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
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
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [resizeTick, setResizeTick] = useState(0);
  const [zoom, setZoom] = useState<number>(1.0);
  const [panCenter, setPanCenter] = useState<{ cx: number; cz: number }>({
    cx: WORLD_CENTER_X,
    cz: WORLD_CENTER_Z,
  });
  const [isDragging, setIsDragging] = useState(false);
  const [surfaceFilter, setSurfaceFilter] = useState<'all' | 'surface' | 'underground'>('all');
  const [levelBracket, setLevelBracket] = useState<'all' | 'starter' | 'mid' | 'high'>('all');
  const [spawns, setSpawns] = useState<
    Record<string, { spawnCount: number; coordinates: { x: number; z: number }[] }>
  >({});

  useEffect(() => {
    portalApi
      .getCreatureSpawns()
      .then((res) => setSpawns(res.spawns || {}))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const el = canvasWrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      canvasSizeRef.current = { w: el.clientWidth, h: el.clientHeight };
      setResizeTick((t) => t + 1);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [isFullscreen]);

  const computeViewWindow = useCallback(
    (zLevel: number, center: { cx: number; cz: number }, canvasW: number, canvasH: number) => {
      const safeW = Math.max(1, canvasW);
      const safeH = Math.max(1, canvasH);
      const aspectHOverW = Math.max(0.32, safeH / safeW);
      const zClamped = Math.max(1.0, Math.min(5.0, zLevel));
      const fitWidth = Math.max(WORLD_WIDTH_M * 1.03, (WORLD_HEIGHT_M * 1.03) / aspectHOverW);
      const halfSpanX = (fitWidth * 0.5) / zClamped;
      const halfSpanZ = halfSpanX * aspectHOverW;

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

  const handleSelectPreset = useCallback(
    (preset: WorldRegionPreset) => {
      setSelectedFloor(preset.floor);
      setSelectedLandmarkId(preset.landmarkId);
      if (preset.resetFullWorld) {
        setZoom(1.0);
        setPanCenter({ cx: WORLD_CENTER_X, cz: WORLD_CENTER_Z });
        return;
      }
      const lm = WORLD_LANDMARKS.find((item) => item.id === preset.landmarkId);
      const targetCenter = lm ? { cx: lm.x, cz: lm.z } : { cx: WORLD_CENTER_X, cz: WORLD_CENTER_Z };
      const { w, h } = canvasSizeRef.current;
      const win = computeViewWindow(preset.zoom, targetCenter, w || 900, h || 620);
      setZoom(win.zClamped);
      setPanCenter({ cx: win.cx, cz: win.cz });
    },
    [computeViewWindow]
  );

  const adjustZoom = useCallback(
    (delta: number) => {
      setZoom((prev) => {
        const next = Math.max(1.0, Math.min(5.0, Number((prev + delta).toFixed(2))));
        if (next <= 1.01) {
          setPanCenter({ cx: WORLD_CENTER_X, cz: WORLD_CENTER_Z });
        } else {
          const { w, h } = canvasSizeRef.current;
          setPanCenter((cur) => {
            const win = computeViewWindow(next, cur, w || 900, h || 650);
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
    const wrap = canvasWrapRef.current;
    if (!canvas || !wrap) return;
    const cssW = Math.max(280, wrap.clientWidth || 900);
    const cssH = Math.max(260, wrap.clientHeight || 620);
    canvasSizeRef.current = { w: cssW, h: cssH };

    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    const { cx, cz, halfSpanX, halfSpanZ, zClamped } = computeViewWindow(zoom, panCenter, cssW, cssH);
    const minX = cx - halfSpanX;
    const minZ = cz - halfSpanZ;
    const spanX = halfSpanX * 2;
    const spanZ = halfSpanZ * 2;

    ctx.fillStyle = getAtlasBackdropColor(selectedFloor);
    ctx.fillRect(0, 0, cssW, cssH);

    if (selectedFloor === 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(130, 185, 224, 0.08)';
      ctx.lineWidth = 1;
      for (let gx = 40; gx < cssW; gx += 64) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, cssH);
        ctx.stroke();
      }
      for (let gy = 40; gy < cssH; gy += 64) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(cssW, gy);
        ctx.stroke();
      }
      ctx.restore();
    }

    const bitmap = getAtlasTerrainCanvas(selectedFloor);
    const sx = ((minX - WORLD_MIN_X) / WORLD_WIDTH_M) * bitmap.width;
    const sy = ((minZ - WORLD_MIN_Z) / WORLD_HEIGHT_M) * bitmap.height;
    const sw = (spanX / WORLD_WIDTH_M) * bitmap.width;
    const sh = (spanZ / WORLD_HEIGHT_M) * bitmap.height;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, cssW, cssH);

    const toPx = (wx: number, wz: number) => ({
      px: ((wx - minX) / spanX) * cssW,
      py: ((wz - minZ) / spanZ) * cssH,
    });

    const iconAvoidBoxes: { x1: number; y1: number; x2: number; y2: number }[] = [];

    if (showSpawns && selectedFloor === 0) {
      const spawnPoints: { data: { isBoss: boolean }; px: number; py: number }[] = [];
      for (const [tid, info] of Object.entries(spawns)) {
        const tpl = MONSTER_TEMPLATES[tid];
        if (!tpl) continue;
        for (const c of info.coordinates) {
          const { px, py } = toPx(c.x, c.z);
          if (px < -16 || px > cssW + 16 || py < -16 || py > cssH + 16) continue;
          spawnPoints.push({ data: { isBoss: Boolean(tpl.isBoss) }, px, py });
        }
      }
      const clusterCell = zClamped >= 2.2 ? 0 : zClamped >= 1.5 ? 16 : 24;
      const clusters = clusterScreenPoints(spawnPoints, clusterCell);
      for (const cl of clusters) {
        const hasBoss = cl.items.some((i) => i.isBoss);
        const count = cl.items.length;
        if (count > 1 && clusterCell > 0) {
          const r = Math.min(9, 5.2 + Math.log2(count) * 1.4);
          ctx.beginPath();
          ctx.arc(cl.px, cl.py, r, 0, Math.PI * 2);
          ctx.fillStyle = hasBoss ? 'rgba(225, 29, 72, 0.88)' : 'rgba(234, 88, 12, 0.84)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(10, 12, 18, 0.92)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.font = '700 8.5px ui-sans-serif, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#fff7ed';
          ctx.fillText(String(count), cl.px, cl.py + 0.5);
        } else {
          ctx.beginPath();
          ctx.arc(cl.px, cl.py, hasBoss ? 4.8 : 2.9, 0, Math.PI * 2);
          ctx.fillStyle = hasBoss ? '#f43f5e' : '#f97316';
          ctx.fill();
          ctx.strokeStyle = '#090c12';
          ctx.lineWidth = 1.0;
          ctx.stroke();
        }
      }
    }

    if (showNpcs) {
      const npcPts: { data: string; px: number; py: number }[] = [];
      for (const npc of WORLD_NPCS) {
        if (npc.floor !== selectedFloor) continue;
        const { px, py } = toPx(npc.x, npc.z);
        if (px < -16 || px > cssW + 16 || py < -16 || py > cssH + 16) continue;
        npcPts.push({ data: npc.name, px, py });
      }
      const npcCell = zClamped >= 2.1 ? 0 : zClamped >= 1.45 ? 14 : 22;
      const npcClusters = clusterScreenPoints(npcPts, npcCell);
      for (const cl of npcClusters) {
        const count = cl.items.length;
        if (count > 1 && npcCell > 0) {
          const r = Math.min(8.5, 4.8 + Math.log2(count) * 1.3);
          ctx.beginPath();
          ctx.arc(cl.px, cl.py, r, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(14, 165, 233, 0.9)';
          ctx.fill();
          ctx.strokeStyle = '#090c12';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.font = '700 8px ui-sans-serif, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#f0f9ff';
          ctx.fillText(String(count), cl.px, cl.py + 0.5);
        } else {
          ctx.beginPath();
          ctx.arc(cl.px, cl.py, 3.4, 0, Math.PI * 2);
          ctx.fillStyle = '#38bdf8';
          ctx.fill();
          ctx.strokeStyle = '#090c12';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }
    }

    const labelItems: LabelPlacementItem[] = [];
    for (const lm of WORLD_LANDMARKS) {
      if (lm.floor !== selectedFloor) continue;
      const { px, py } = toPx(lm.x, lm.z);
      if (px < -20 || px > cssW + 20 || py < -20 || py > cssH + 20) continue;
      const isSelected = lm.id === selectedLandmarkId;
      const r = isSelected ? 7 : 4.2;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(px, py - r);
      ctx.lineTo(px + r, py);
      ctx.lineTo(px, py + r);
      ctx.lineTo(px - r, py);
      ctx.closePath();
      ctx.fillStyle = isSelected ? '#fde047' : '#f1f5f9';
      ctx.fill();
      ctx.strokeStyle = isSelected ? '#78350f' : '#090c12';
      ctx.lineWidth = isSelected ? 2 : 1.3;
      ctx.stroke();
      ctx.restore();

      if (isSelected) {
        iconAvoidBoxes.push({ x1: px - 9, y1: py - 9, x2: px + 9, y2: py + 9 });
      }

      if (isSelected || zClamped >= 1.55 || selectedFloor < 0) {
        labelItems.push({
          text: zClamped >= 2.1 || isSelected ? lm.name : lm.shortLabel,
          px,
          py: py - (isSelected ? 12 : 9),
          kind: 'landmark',
          priority: isSelected ? 90 : selectedFloor < 0 ? 55 : 40,
          color: isSelected ? '#fef08a' : '#f1f5f9',
          fontSize: isSelected ? 11.5 : 9.5,
        });
      }
    }

    if (selectedFloor === 0) {
      const mobileScale = cssW < 520 ? 0.86 : 1.0;
      for (const lbl of ATLAS_REGION_LABELS) {
        if (lbl.minZoom && zClamped < lbl.minZoom) continue;
        const { px, py } = toPx(lbl.x, lbl.z);
        labelItems.push({
          text: lbl.name,
          sub: zClamped >= 1.0 || lbl.kind === 'city' ? lbl.sub : undefined,
          px,
          py,
          kind: lbl.kind,
          priority: lbl.priority,
          color: lbl.accent || (lbl.kind === 'city' ? '#fde68a' : '#e2e8f0'),
          subColor: lbl.sub?.includes('Safe') ? '#6ee7b7' : '#fcd34d',
          fontSize: Math.round(
            (lbl.kind === 'city' ? 15.5 : lbl.kind === 'region' ? 11.5 : 9.8) * mobileScale
          ),
        });
      }
    }

    const compassR = Math.max(20, Math.min(30, cssW * 0.036));
    const compassX = cssW - compassR - 22;
    const compassY = cssH - compassR - 22;
    iconAvoidBoxes.push({
      x1: compassX - compassR - 12,
      y1: compassY - compassR - 22,
      x2: compassX + compassR + 12,
      y2: compassY + compassR + 12,
    });

    drawLabelsWithCollision(ctx, labelItems, iconAvoidBoxes, cssW, cssH);
    drawParchmentBorder(ctx, cssW, cssH, true);
    drawCompassRose(ctx, compassX, compassY, compassR);

    ctx.restore();
  }, [
    spawns,
    showSpawns,
    showNpcs,
    selectedLandmarkId,
    selectedFloor,
    zoom,
    panCenter,
    resizeTick,
    computeViewWindow,
  ]);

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
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic events
    }
    const { w, h } = canvasSizeRef.current;
    const win = computeViewWindow(zoom, panCenter, w || 900, h || 650);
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
    const win = computeViewWindow(zoom, { cx: drag.startCx, cz: drag.startCz }, rect.width, rect.height);
    const worldPerPxX = (win.halfSpanX * 2) / rect.width;
    const worldPerPxZ = (win.halfSpanZ * 2) / rect.height;
    const next = computeViewWindow(
      zoom,
      {
        cx: drag.startCx - dxPx * worldPerPxX,
        cz: drag.startCz - dyPx * worldPerPxZ,
      },
      rect.width,
      rect.height
    );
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
        const { w, h } = canvasSizeRef.current;
        setPanCenter((cur) => {
          const win = computeViewWindow(next, cur, w || 900, h || 650);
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
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const { cx, cz, halfSpanX, halfSpanZ } = computeViewWindow(zoom, panCenter, rect.width, rect.height);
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

  const filteredZones = useMemo(() => {
    return Object.values(ZONES).filter((z) => {
      const isUnder = UNDERGROUND_ZONES.has(z.id);
      if (surfaceFilter === 'surface' && isUnder) return false;
      if (surfaceFilter === 'underground' && !isUnder) return false;
      if (levelBracket !== 'all') {
        const lvl = z.safeZone ? 1 : parseMinZoneLevel(z.recommendedLevel);
        if (levelBracket === 'starter' && lvl >= 20) return false;
        if (levelBracket === 'mid' && (lvl < 20 || lvl >= 45)) return false;
        if (levelBracket === 'high' && lvl < 45) return false;
      }
      return true;
    });
  }, [surfaceFilter, levelBracket]);

  const totalMetersW = GRID_WIDTH * TILE_SIZE;
  const totalMetersH = GRID_HEIGHT * TILE_SIZE;

  const atlasFrameClass = isFullscreen
    ? 'fixed inset-0 z-[95] flex flex-col bg-[#080d14] p-2 sm:p-3 gap-2'
    : 'rounded-xl border border-[#c5a059]/40 bg-[#0e131d] p-2.5 sm:p-3.5 space-y-2.5';

  const landmarkGuidePath = activeLandmark.id.startsWith('cathedral_')
    ? '/locations/forgotten-cathedral'
    : activeLandmark.id.startsWith('ironfist_')
      ? '/locations/ironfist-camp'
      : null;

  return (
    <div>
      <PageBannerHeader
        kicker="Atlas & Lore"
        title="World Information"
        subtitle={`Explore the ${GRID_WIDTH}×${GRID_HEIGHT} tile (${totalMetersW}m × ${totalMetersH}m) continent of Eternal Realms across ${FLOOR_IDS.length} vertical floors (Surface 0 down to Abyss -5), safe harbor cities, and high-level hunting grounds.`}
        breadcrumbs={getBreadcrumbTrail('/world')}
        onNavigate={onNavigate}
        rightSlot={
          <button
            type="button"
            onClick={onPlayNow}
            className="rounded-lg bg-gradient-to-b from-[#f0cd7e] to-[#c49744] px-4 py-2 text-xs font-semibold text-[#080b10] transition-all hover:from-[#f7da95] hover:to-[#d2a552] whitespace-nowrap"
          >
            Enter World
          </button>
        }
      />

      <div className="mx-auto max-w-[1600px] px-2.5 py-5 sm:px-5 lg:px-6 space-y-8">
        {/* Realm Mechanics Strip */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-3.5">
            <div className="text-xs text-slate-400">Active Server</div>
            <div className="mt-0.5 font-display text-lg font-bold text-[#f6d365]">
              {summary?.worldName || 'Eldoria'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/pvp')}
            className="rounded-xl border border-slate-800 bg-[#0e131d] p-3.5 text-left transition-colors hover:border-[#c5a059]/60"
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>PvP Ruleset</span>
              <span className="text-[#c5a059]">Guide</span>
            </div>
            <div className="mt-0.5 font-display text-lg font-bold text-[#fff7e6]">
              {summary?.pvpMode || 'Open PvP'}
            </div>
          </button>
          <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-3.5">
            <div className="text-xs text-slate-400">Experience / Loot</div>
            <div className="mt-0.5 font-mono-num text-lg font-bold text-emerald-300">
              {summary?.xpRate ?? 1}x / {summary?.lootRate ?? 1}x
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-3.5">
            <div className="text-xs text-slate-400">World Scale</div>
            <div className="mt-0.5 font-mono-num text-lg font-bold text-[#f0ece2]">
              {GRID_WIDTH} × {GRID_HEIGHT} ({FLOOR_IDS.length} Floors)
            </div>
          </div>
        </section>

        {/* Featured Regional Expansion Guides */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => onNavigate('/locations/forgotten-cathedral')}
            className="group overflow-hidden rounded-xl border border-slate-800 bg-[#0e131d] text-left hover:border-[#c5a059]/60 transition-colors"
          >
            <ArtworkFrame
              src={PORTAL_MEDIA.cathedralExterior.src}
              alt={PORTAL_MEDIA.cathedralExterior.alt}
              mediaType="concept"
              showMediaTag
              scrim
              aspectClass="aspect-[16/9]"
              imgClassName="transition-transform duration-300 group-hover:scale-[1.03]"
            />
            <div className="p-4 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] text-[#c5a059]">Subterranean · Floors 0 to -5</div>
                <div className="font-display text-sm font-bold text-[#fff7e6]">
                  The Forgotten Cathedral
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[#f6d365] shrink-0" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/locations/ironfist-camp')}
            className="group overflow-hidden rounded-xl border border-slate-800 bg-[#0e131d] text-left hover:border-[#c5a059]/60 transition-colors"
          >
            <ArtworkFrame
              src={PORTAL_MEDIA.ironfistPanorama.src}
              alt={PORTAL_MEDIA.ironfistPanorama.alt}
              mediaType="concept"
              showMediaTag
              scrim
              aspectClass="aspect-[16/9]"
              imgClassName="transition-transform duration-300 group-hover:scale-[1.03]"
            />
            <div className="p-4 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] text-emerald-300">Outdoor Surface · Floor 0</div>
                <div className="font-display text-sm font-bold text-[#fff7e6]">
                  Ironfist Giant Camp
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[#f6d365] shrink-0" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/creatures')}
            className="group overflow-hidden rounded-xl border border-slate-800 bg-[#0e131d] text-left hover:border-[#c5a059]/60 transition-colors"
          >
            <ArtworkFrame
              src={PORTAL_MEDIA.egyptSandsPhoto.src}
              alt={PORTAL_MEDIA.egyptSandsPhoto.alt}
              mediaType="photo"
              showMediaTag
              scrim
              aspectClass="aspect-[16/9]"
              imgClassName="transition-transform duration-300 group-hover:scale-[1.03]"
            />
            <div className="p-4 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] text-amber-300">North Desert · Lv. 50–100</div>
                <div className="font-display text-sm font-bold text-[#fff7e6]">
                  City of Egypt &amp; Tombs
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[#f6d365] shrink-0" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/creatures')}
            className="group overflow-hidden rounded-xl border border-slate-800 bg-[#0e131d] text-left hover:border-[#c5a059]/60 transition-colors"
          >
            <ArtworkFrame
              src={PORTAL_MEDIA.deepCrystalGrotto.src}
              alt={PORTAL_MEDIA.deepCrystalGrotto.alt}
              mediaType="photo"
              showMediaTag
              scrim
              aspectClass="aspect-[16/9]"
              imgClassName="transition-transform duration-300 group-hover:scale-[1.03]"
            />
            <div className="p-4 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] text-sky-300">Deep Caves · Floors -1 to -5</div>
                <div className="font-display text-sm font-bold text-[#fff7e6]">
                  Underground Bestiary
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[#f6d365] shrink-0" />
            </div>
          </button>
        </section>

        {/* Interactive World Map (Edge-to-Edge Atlas) */}
        <section className="space-y-6">
          <div className={atlasFrameClass}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-display font-bold text-[#fff7e6]">
                <Compass className="h-4 w-4 text-[#f6d365]" />
                <span>Interactive Continent Atlas</span>
                {zoom > 1.01 && (
                  <span className="ml-1 inline-flex items-center gap-1 text-[11px] font-normal text-slate-400">
                    <Move className="h-3 w-3" /> Drag to pan
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#090d14] p-1 overflow-x-auto max-w-full">
                  <Layers className="h-3.5 w-3.5 text-[#c5a059] ml-1 mr-0.5 shrink-0" />
                  {FLOOR_IDS.map((fid) => (
                    <button
                      key={fid}
                      type="button"
                      onClick={() => setSelectedFloor(fid)}
                      className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        selectedFloor === fid
                          ? 'bg-[#c5a059] text-[#090c12]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {FLOOR_LABELS[fid]}
                    </button>
                  ))}
                </div>

                <div className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#090d14] p-1">
                  <button
                    type="button"
                    onClick={handleResetFullWorld}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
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

                <button
                  type="button"
                  onClick={() => setIsFullscreen((v) => !v)}
                  aria-label={isFullscreen ? 'Exit fullscreen atlas' : 'Expand atlas fullscreen'}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#c5a059]/45 bg-[#121926] px-2 text-[11px] font-semibold text-[#f6d365] hover:bg-[#1c2638]"
                >
                  {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                  <span className="hidden sm:inline">{isFullscreen ? 'Exit' : 'Fullscreen'}</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-[11px]">
              <span className="text-slate-400 shrink-0 mr-1">Jump to:</span>
              {WORLD_REGION_PRESETS.map((preset) => {
                const active =
                  preset.resetFullWorld
                    ? zoom <= 1.01 && selectedFloor === 0
                    : selectedLandmarkId === preset.landmarkId &&
                      selectedFloor === preset.floor &&
                      zoom > 1.25;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`atlas-preset-${preset.id}`}
                    onClick={() => handleSelectPreset(preset)}
                    title={preset.subtitle}
                    className={`rounded-md border px-2.5 py-1 font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-[#d4af6a] bg-[#1a2230] text-[#f0cd7e]'
                        : 'border-slate-800 bg-[#090d14] text-slate-300 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div
              ref={canvasWrapRef}
              className={`relative w-full overflow-hidden rounded-lg border border-[#c5a059]/45 shadow-inner ${
                isFullscreen ? 'flex-1 min-h-0' : 'h-[62vh] sm:h-[74vh] lg:h-[min(82vh,880px)]'
              }`}
              style={{ backgroundColor: getAtlasBackdropColor(selectedFloor) }}
            >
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
                className={`block h-full w-full touch-none select-none ${
                  isDragging ? 'cursor-grabbing' : zoom > 1.01 ? 'cursor-grab' : 'cursor-crosshair'
                }`}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rotate-45 bg-[#fde047] border border-amber-800" /> Landmark
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#38bdf8]" /> NPC / Cluster
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#f97316]" /> Hunting Spawn
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#f43f5e]" /> World Boss
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-[#f8d78b]" /> Road to Egypt
                </span>
              </div>
              <span className="font-mono-num text-[10.5px] text-slate-400">
                Pinch / scroll to zoom · drag to pan · click any pin for details
              </span>
            </div>
          </div>

          {/* Selected Landmark & Directory */}
          <div className="grid gap-5 lg:grid-cols-12 items-start">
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
              {landmarkGuidePath && (
                <button
                  type="button"
                  onClick={() => onNavigate(landmarkGuidePath)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#f6d365] hover:underline"
                >
                  <span>Open Regional Guide</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}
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

        {/* All Regions Breakdown with Filter Controls */}
        <section className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
            <h2 className="font-display text-2xl font-bold text-[#fff7e6]">
              Regions &amp; Hunting Grounds ({filteredZones.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0e131d] p-1">
                {(
                  [
                    { id: 'all', label: 'All Elevation' },
                    { id: 'surface', label: 'Surface' },
                    { id: 'underground', label: 'Underground' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSurfaceFilter(tab.id)}
                    className={`rounded-md px-2.5 py-1 font-semibold transition-colors whitespace-nowrap ${
                      surfaceFilter === tab.id
                        ? 'bg-[#c5a059] text-[#090c12]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0e131d] p-1">
                {(
                  [
                    { id: 'all', label: 'All Levels' },
                    { id: 'starter', label: '1–19' },
                    { id: 'mid', label: '20–44' },
                    { id: 'high', label: '45+' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setLevelBracket(tab.id)}
                    className={`rounded-md px-2.5 py-1 font-mono-num font-semibold transition-colors whitespace-nowrap ${
                      levelBracket === tab.id
                        ? 'bg-[#c5a059] text-[#090c12]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredZones.map((z) => (
              <div
                key={z.id}
                className="rounded-xl border border-slate-800 bg-[#0e131d] p-5 space-y-2 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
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
                    {(isIceContinentZone(z.id) || isFiveCitiesZone(z.id)) && (
                      <span className="shrink-0 rounded border border-sky-400/50 bg-sky-950/70 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                        30d Premium
                      </span>
                    )}
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#fff7e6] leading-snug">{z.name}</h3>
                  <p className="text-sm text-[#b9b2a4]">{z.subtitle}</p>
                </div>
                <div className="pt-2 flex items-center justify-between text-xs text-slate-400">
                  <span className="font-mono-num">
                    Center: X:{z.center[0]} / Z:{z.center[1]}
                  </span>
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
