import React, { useEffect, useRef, useState } from 'react';
import { GripVertical, Utensils } from 'lucide-react';
import { MAX_FEED_SECONDS, formatFeedDuration } from '../shared/gameData';
import { getFoodStatusLabel } from '../shared/foodOps';
import { shouldWarnLowFood } from '../game/targetGuard';
import type { HudElementId, HudElementLayout } from '../game/hudLayout';
import { HudDraggableBox } from './HudWindow';

export interface FeedSyncAnchor {
  feedSeconds: number;
  atMs: number;
}

interface FoodBarHudProps {
  enteredWorld: boolean;
  feedSyncAnchor: FeedSyncAnchor;
  totalFoodCount: number;
  eatButtonPulse: boolean;
  layout: HudElementLayout | undefined;
  editMode: boolean;
  selected: boolean;
  onSelect: (id: HudElementId) => void;
  onBringToFront: (id: HudElementId) => void;
  onUpdateLayout: (id: HudElementId, patch: Partial<HudElementLayout>) => void;
  dragHandlers: React.HTMLAttributes<HTMLDivElement>;
  onEatClick: (isFull: boolean) => void;
  onLowFoodWarning: (remainingSeconds: number) => void;
}

function computeLiveFeed(anchor: FeedSyncAnchor, nowMs: number): number {
  return Math.max(
    0,
    anchor.feedSeconds - Math.max(0, Math.floor((nowMs - anchor.atMs) / 1000))
  );
}

/**
 * Self-contained Tibia-style food timer & Quick Eat HUD widget.
 * Owns its own 1s countdown interval so root App never re-renders on food timer ticks.
 */
export const FoodBarHud: React.FC<FoodBarHudProps> = React.memo(
  ({
    enteredWorld,
    feedSyncAnchor,
    totalFoodCount,
    eatButtonPulse,
    layout,
    editMode,
    selected,
    onSelect,
    onBringToFront,
    onUpdateLayout,
    dragHandlers,
    onEatClick,
    onLowFoodWarning,
  }) => {
    const [liveFeedSeconds, setLiveFeedSeconds] = useState(() =>
      computeLiveFeed(feedSyncAnchor, Date.now())
    );
    const lowFoodWarnedRef = useRef(false);

    useEffect(() => {
      const next = computeLiveFeed(feedSyncAnchor, Date.now());
      setLiveFeedSeconds(next);
    }, [feedSyncAnchor]);

    useEffect(() => {
      if (!enteredWorld) return;
      const id = window.setInterval(() => {
        const next = computeLiveFeed(feedSyncAnchor, Date.now());
        setLiveFeedSeconds((prev) => (prev === next ? prev : next));
      }, 1000);
      return () => window.clearInterval(id);
    }, [enteredWorld, feedSyncAnchor]);

    const isLowFoodWarning = shouldWarnLowFood(liveFeedSeconds, 60);

    useEffect(() => {
      if (!enteredWorld) return;
      if (isLowFoodWarning && !lowFoodWarnedRef.current) {
        lowFoodWarnedRef.current = true;
        onLowFoodWarning(liveFeedSeconds);
      } else if (liveFeedSeconds > 60) {
        lowFoodWarnedRef.current = false;
      }
    }, [enteredWorld, isLowFoodWarning, liveFeedSeconds, onLowFoodWarning]);

    if (!layout || (!layout.visible && !editMode)) return null;

    const foodPct = Math.max(0, Math.min(100, (liveFeedSeconds / MAX_FEED_SECONDS) * 100));
    const foodStatus = getFoodStatusLabel(liveFeedSeconds);

    return (
      <HudDraggableBox
        id="food_bar"
        layout={layout}
        editMode={editMode}
        selected={selected}
        onSelect={onSelect}
        onBringToFront={onBringToFront}
        onUpdateLayout={onUpdateLayout}
        testId="hud-food-bar"
        className={!layout.visible ? 'opacity-45' : ''}
      >
        <div
          {...dragHandlers}
          className={`er-hud-panel touch-none flex items-center gap-1 rounded-md border bg-[#0b0f17]/92 px-1.5 py-1 shadow-lg cursor-grab active:cursor-grabbing ${
            liveFeedSeconds <= 0
              ? 'border-amber-600/80'
              : isLowFoodWarning
              ? 'border-amber-400/95 ring-1 ring-amber-400/50'
              : 'border-emerald-900/75'
          }`}
        >
          <GripVertical className="h-3 w-3 shrink-0 text-amber-400/75" />
          <div className="relative h-5 flex-1 overflow-hidden rounded-sm bg-[#16130d] border border-amber-950/80">
            <div
              className={`h-full transition-all duration-200 ${
                liveFeedSeconds <= 0
                  ? 'bg-slate-800/70'
                  : isLowFoodWarning
                  ? 'bg-gradient-to-r from-[#dc2626] to-[#f59e0b]'
                  : liveFeedSeconds >= MAX_FEED_SECONDS - 120
                  ? 'bg-gradient-to-r from-[#047857] to-[#10b981]'
                  : 'bg-gradient-to-r from-[#b45309] to-[#f59e0b]'
              }`}
              style={{ width: `${foodPct}%` }}
            />
            <span className="absolute inset-0 flex items-center justify-between px-1.5 font-mono-num text-[9px] font-bold text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)]">
              <span className="flex items-center gap-1 truncate">
                <Utensils className="h-2.5 w-2.5 shrink-0 text-amber-200" />
                <span data-testid="hud-food-status">
                  {liveFeedSeconds <= 0
                    ? 'Hungry (No Regen)'
                    : isLowFoodWarning
                    ? 'Low Food!'
                    : foodStatus}
                </span>
              </span>
              <span data-testid="hud-food-timer" className="tabular-nums text-amber-100">
                {formatFeedDuration(liveFeedSeconds)}
              </span>
            </span>
          </div>
          <button
            type="button"
            data-testid="hud-quick-eat-btn"
            title={
              totalFoodCount > 0
                ? liveFeedSeconds >= MAX_FEED_SECONDS
                  ? 'You are full'
                  : `Quick Eat (${totalFoodCount} food left)`
                : 'No food in backpack'
            }
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              if (editMode) return;
              onEatClick(liveFeedSeconds >= MAX_FEED_SECONDS);
            }}
            className={`flex h-5 shrink-0 items-center gap-1 rounded border px-1.5 font-mono-num text-[9px] font-bold transition-transform ${
              eatButtonPulse ? 'scale-90 ring-1 ring-emerald-400/80' : 'scale-100'
            } ${
              totalFoodCount > 0
                ? 'border-amber-500/70 bg-amber-950/80 text-amber-200 hover:bg-amber-900/90 active:scale-95'
                : 'border-slate-700 bg-slate-900/80 text-slate-500'
            }`}
          >
            <span>Eat</span>
            <span data-testid="hud-quick-eat-count" className="text-[8.5px] text-amber-300">
              {totalFoodCount}
            </span>
          </button>
        </div>
      </HudDraggableBox>
    );
  }
);
