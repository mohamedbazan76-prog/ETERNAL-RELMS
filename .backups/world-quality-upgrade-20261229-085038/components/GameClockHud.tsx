import React, { useEffect, useState } from 'react';
import { Moon, Sun, Sunrise, Sunset } from 'lucide-react';
import {
  DEFAULT_DAY_NIGHT_CYCLE_SECONDS,
  formatGameTimeOfDay,
  type GameTimeOfDayInfo,
} from '../game/dayNightCycle';
import type { HudElementId, HudElementLayout } from '../game/hudLayout';
import { HudDraggableBox } from './HudWindow';

interface GameClockHudProps {
  serverClockOffsetMs: number;
  dayNightCycleSeconds: number;
  isUnderground: boolean;
  layout: HudElementLayout;
  editMode: boolean;
  selected?: boolean;
  onSelect?: (id: HudElementId) => void;
  onBringToFront?: (id: HudElementId) => void;
  onUpdateLayout: (id: HudElementId, patch: Partial<HudElementLayout>) => void;
}

/**
 * Self-contained in-game Day/Night HUD clock.
 * Runs its own lightweight 1s tick so the root App never re-renders for clock updates.
 */
export const GameClockHud: React.FC<GameClockHudProps> = React.memo(
  ({
    serverClockOffsetMs,
    dayNightCycleSeconds,
    isUnderground,
    layout,
    editMode,
    selected = false,
    onSelect,
    onBringToFront,
    onUpdateLayout,
  }) => {
    const safeCycle = dayNightCycleSeconds || DEFAULT_DAY_NIGHT_CYCLE_SECONDS;
    const [info, setInfo] = useState<GameTimeOfDayInfo>(() =>
      formatGameTimeOfDay(Date.now() + serverClockOffsetMs, safeCycle)
    );

    useEffect(() => {
      const sync = () => {
        const next = formatGameTimeOfDay(Date.now() + serverClockOffsetMs, safeCycle);
        setInfo((prev) =>
          prev.clockText === next.clockText && prev.phase === next.phase ? prev : next
        );
      };
      sync();
      const id = window.setInterval(sync, 1000);
      return () => window.clearInterval(id);
    }, [serverClockOffsetMs, safeCycle]);

    if (!layout.visible && !editMode) return null;

    const scale = Math.max(0.75, Math.min(1.35, layout.scale ?? 1));
    const accent =
      info.phase === 'dawn'
        ? {
            border: 'border-amber-400/45',
            bg: 'bg-[#1a1510]/85',
            icon: <Sunrise className="h-3.5 w-3.5 text-amber-300" />,
            phaseColor: 'text-amber-200',
          }
        : info.phase === 'dusk'
        ? {
            border: 'border-orange-400/45',
            bg: 'bg-[#1b1414]/85',
            icon: <Sunset className="h-3.5 w-3.5 text-orange-300" />,
            phaseColor: 'text-orange-200',
          }
        : info.phase === 'night'
        ? {
            border: 'border-sky-400/40',
            bg: 'bg-[#0c1526]/88',
            icon: <Moon className="h-3.5 w-3.5 text-sky-300" />,
            phaseColor: 'text-sky-200',
          }
        : {
            border: 'border-[#f6d365]/40',
            bg: 'bg-[#14171d]/86',
            icon: <Sun className="h-3.5 w-3.5 text-amber-300" />,
            phaseColor: 'text-amber-100',
          };

    return (
      <HudDraggableBox
        id="game_clock"
        layout={layout}
        editMode={editMode}
        selected={selected}
        onSelect={onSelect}
        onBringToFront={onBringToFront}
        onUpdateLayout={onUpdateLayout}
        testId="hud-game-clock"
        className={!layout.visible ? 'opacity-45' : ''}
      >
        <div
          className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 shadow-lg backdrop-blur-sm select-none ${accent.border} ${accent.bg}`}
          style={{ transform: `scale(${scale})`, transformOrigin: 'top left' }}
          title={
            isUnderground
              ? `Surface Time: ${info.label} (Underground stays torchlit)`
              : `World Time: ${info.label}`
          }
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-black/35">
            {accent.icon}
          </span>
          <div className="flex items-baseline gap-1.5 leading-none">
            <span
              className="font-mono-num text-[12.5px] font-bold tracking-wide text-slate-100"
              data-testid="game-clock-time"
            >
              {info.clockText}
            </span>
            <span
              className={`text-[10.5px] font-semibold uppercase tracking-wider ${accent.phaseColor}`}
              data-testid="game-clock-phase"
            >
              {info.phaseLabel}
            </span>
          </div>
          {isUnderground && (
            <span className="rounded border border-amber-500/35 bg-amber-950/50 px-1 py-0.5 text-[8.5px] font-semibold uppercase tracking-wider text-amber-200/90">
              Cave
            </span>
          )}
        </div>
      </HudDraggableBox>
    );
  }
);
