import React, { useEffect, useRef, useState } from 'react';
import { Compass, Layers, MapPin, Shield, Skull } from 'lucide-react';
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

export const WorldPage: React.FC<WorldPageProps> = ({ summary, onNavigate, onPlayNow }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [selectedFloor, setSelectedFloor] = useState<FloorId>(0);
  const [selectedLandmarkId, setSelectedLandmarkId] = useState<string>('aetherport_plaza');
  const [showSpawns, setShowSpawns] = useState(true);
  const [showNpcs, setShowNpcs] = useState(true);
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
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cellPx = 3;
    const wPx = GRID_WIDTH * cellPx;
    const hPx = GRID_HEIGHT * cellPx;
    canvas.width = wPx;
    canvas.height = hPx;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cells = getGridCells(selectedFloor);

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

    const toPx = (wx: number, wz: number) => ({
      px: ((wx - WORLD_MIN_X) / WORLD_WIDTH_M) * wPx,
      py: ((wz - WORLD_MIN_Z) / WORLD_HEIGHT_M) * hPx,
    });

    // Safe Protection Zone Borders on Surface
    if (selectedFloor === 0) {
      const safeZones: [number, number, number, number][] = [
        [-26, -26, 26, 26], // Eldoria Citadel
        [-134, -56, -94, -28], // Eldoria West Harbor
        [134, -36, 205, 36], // Port Solis
        [322, -52, 436, 52], // Aetherport Showcase City
        [52, -550, 238, -412], // Stage 1-2: Safe City of Egypt & Nile Harbor
      ];
      ctx.strokeStyle = 'rgba(246, 211, 101, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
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
          ctx.beginPath();
          ctx.arc(px, py, tpl.isBoss ? 4.2 : 2.6, 0, Math.PI * 2);
          ctx.fillStyle = tpl.isBoss ? '#f43f5e' : '#f97316';
          ctx.fill();
          ctx.strokeStyle = '#090c12';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    }

    // NPC Markers on Active Floor
    if (showNpcs) {
      for (const npc of WORLD_NPCS) {
        if (npc.floor !== selectedFloor) continue;
        const { px, py } = toPx(npc.x, npc.z);
        ctx.beginPath();
        ctx.arc(px, py, 3.8, 0, Math.PI * 2);
        ctx.fillStyle = '#38bdf8';
        ctx.fill();
        ctx.strokeStyle = '#090c12';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }

    // Landmarks on Active Floor
    for (const lm of WORLD_LANDMARKS) {
      if (lm.floor !== selectedFloor) continue;
      const { px, py } = toPx(lm.x, lm.z);
      const isSelected = lm.id === selectedLandmarkId;
      ctx.beginPath();
      ctx.arc(px, py, isSelected ? 6.5 : 4.2, 0, Math.PI * 2);
      ctx.fillStyle = isSelected ? '#f6d365' : '#e2e8f0';
      ctx.fill();
      ctx.strokeStyle = '#090c12';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }, [spawns, showSpawns, showNpcs, selectedLandmarkId, selectedFloor]);

  const activeLandmark =
    WORLD_LANDMARKS.find((l) => l.id === selectedLandmarkId) || WORLD_LANDMARKS[0];

  const handleSelectLandmark = (lmId: string) => {
    setSelectedLandmarkId(lmId);
    const lm = WORLD_LANDMARKS.find((item) => item.id === lmId);
    if (lm && lm.floor !== selectedFloor) {
      setSelectedFloor(lm.floor);
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const wx = WORLD_MIN_X + nx * WORLD_WIDTH_M;
    const wz = WORLD_MIN_Z + ny * WORLD_HEIGHT_M;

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
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs">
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

            <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#070a10]">
              <canvas
                ref={canvasRef}
                onClick={handleCanvasClick}
                style={{ aspectRatio: `${GRID_WIDTH} / ${GRID_HEIGHT}` }}
                className="w-full block cursor-crosshair"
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
