import React, { useEffect, useState } from 'react';
import type { GameEngine, PerfStats } from '../game/GameEngine';
import type { HudElementId, HudElementLayout } from '../game/hudLayout';
import { HudDraggableBox } from './HudWindow';

interface PerfMonitorOverlayProps {
  engineRef: React.RefObject<GameEngine | null>;
  visible: boolean;
  layout?: HudElementLayout;
  editMode?: boolean;
  selected?: boolean;
  onSelect?: (id: HudElementId) => void;
  onBringToFront?: (id: HudElementId) => void;
  onUpdateLayout?: (id: HudElementId, patch: Partial<HudElementLayout>) => void;
}

/**
 * Lightweight optional performance HUD (toggleable via HUD button, Config drawer, or F3).
 * Subscribes to GameEngine only while visible so it adds zero overhead when off.
 */
export const PerfMonitorOverlay: React.FC<PerfMonitorOverlayProps> = React.memo(
  ({
    engineRef,
    visible,
    layout,
    editMode = false,
    selected = false,
    onSelect,
    onBringToFront,
    onUpdateLayout,
  }) => {
    const [stats, setStats] = useState<PerfStats | null>(null);

    useEffect(() => {
      if (!visible) {
        setStats(null);
        return;
      }
      let unsub: (() => void) | null = null;
      let retryId: number | null = null;

      const attach = () => {
        const engine = engineRef.current;
        if (!engine) {
          retryId = window.setTimeout(attach, 80);
          return;
        }
        unsub = engine.subscribePerf((next) => {
          setStats(next);
        });
      };

      attach();
      return () => {
        if (retryId !== null) window.clearTimeout(retryId);
        if (unsub) unsub();
      };
    }, [engineRef, visible]);

    const showInEdit = editMode && layout;
    if (!visible && !showInEdit) return null;
    if (layout && !layout.visible && !editMode) return null;
    if (!stats && !editMode) return null;

    const fpsColor = !stats
      ? 'text-slate-300'
      : stats.fps >= 45 || (stats.fpsCap === 30 && stats.fps >= 27)
      ? 'text-emerald-300'
      : stats.fps >= 28
      ? 'text-amber-300'
      : 'text-red-400';

    const triLabel = !stats
      ? '0'
      : stats.triangles >= 1_000_000
      ? `${(stats.triangles / 1_000_000).toFixed(2)}M`
      : stats.triangles >= 1_000
      ? `${(stats.triangles / 1_000).toFixed(1)}k`
      : String(stats.triangles);

    const resPct = stats ? Math.round((stats.resolutionScale || 1) * 100) : 100;

    const content = (
      <div
        data-testid="perf-monitor-overlay"
        className="max-w-[calc(100vw-16px)] rounded-lg border border-[#c5a059]/55 bg-[#090d14]/94 px-2.5 py-1.5 font-mono-num text-[10px] leading-tight text-slate-100 shadow-lg"
      >
        {stats ? (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span data-testid="perf-fps-value" className={`font-bold ${fpsColor}`}>
              {stats.fps} FPS
            </span>
            <span data-testid="perf-frametime-value" className="text-slate-300">
              {stats.frameTimeMs} ms
            </span>
            <span data-testid="perf-dc-value" className="text-sky-300">
              DC {stats.drawCalls}
            </span>
            <span data-testid="perf-tris-value" className="text-amber-200">
              Tris {triLabel}
            </span>
            <span data-testid="perf-res-value" className="text-cyan-200">
              Res {resPct}% ({stats.width}x{stats.height})
            </span>
            <span data-testid="perf-lod-value" className="text-emerald-200">
              LOD {stats.lodCounts.lod0}/{stats.lodCounts.lod1}/{stats.lodCounts.lod2} C:{stats.lodCounts.culled}
            </span>
            <span
              data-testid="perf-tier-badge"
              className="uppercase rounded bg-[#182131] px-1 py-0.5 text-[9px] font-bold text-[#f6d365]"
            >
              {stats.quality}
            </span>
            <span className="uppercase rounded bg-slate-800/90 px-1 py-0.5 text-[9px] font-bold text-slate-200">
              CAP {stats.fpsCap}
            </span>
            <span
              className={`uppercase rounded px-1 py-0.5 text-[9px] font-bold ${
                stats.shadowsOn ? 'bg-indigo-950/80 text-indigo-200' : 'bg-slate-800 text-slate-400'
              }`}
            >
              SHD {stats.shadowsOn ? 'ON' : 'OFF'}
            </span>
            <span
              data-testid="perf-vfx-badge"
              className={`uppercase rounded px-1 py-0.5 text-[9px] font-bold ${
                !stats.effectsEnabled
                  ? 'bg-rose-950/80 text-rose-300'
                  : stats.effectsQuality === 'high'
                  ? 'bg-emerald-950/75 text-emerald-300'
                  : 'bg-amber-950/75 text-amber-300'
              }`}
            >
              FX {stats.effectsEnabled ? stats.effectsQuality : 'OFF'}
            </span>
            {stats.autoReducedStage !== 'none' && (
              <span
                data-testid="perf-autoscale-badge"
                className="uppercase rounded bg-amber-950/85 px-1 py-0.5 text-[9px] font-bold text-amber-300"
              >
                AUTO {stats.autoReducedStage}
              </span>
            )}
          </div>
        ) : (
          <div className="text-[10px] text-slate-400">FPS &amp; Draw Call Overlay (Off — toggle FPS)</div>
        )}
      </div>
    );

    if (layout && onUpdateLayout) {
      return (
        <HudDraggableBox
          id="perf_overlay"
          layout={layout}
          editMode={editMode}
          canDragAlways={false}
          selected={selected}
          onSelect={onSelect}
          onBringToFront={onBringToFront}
          onUpdateLayout={onUpdateLayout}
          testId="perf-monitor-wrap"
          className={!layout.visible && editMode ? 'opacity-45' : ''}
        >
          {content}
        </HudDraggableBox>
      );
    }

    return (
      <div className="pointer-events-none fixed bottom-[198px] left-2 sm:bottom-[136px] sm:left-4 z-20">
        {content}
      </div>
    );
  }
);

PerfMonitorOverlay.displayName = 'PerfMonitorOverlay';
