import React, { useRef } from 'react';
import {
  Backpack,
  ChevronDown,
  ChevronUp,
  Compass,
  Footprints,
  GripVertical,
  MessageCircle,
  ScrollText,
} from 'lucide-react';
import {
  QUESTS,
  getActiveQuestStep,
  getCompassDirection,
  normalizeFloor,
  normalizeQuestProgress,
  type CharacterData,
  type FloorId,
} from '../shared/gameData';
import type { HudElementId, HudElementLayout } from '../game/hudLayout';
import { HudDraggableBox } from './HudWindow';

interface QuestTrackerHUDProps {
  character: CharacterData;
  playerX: number;
  playerZ: number;
  playerFloor: FloorId;
  trackedQuestId: string | null;
  isAutoWalking: boolean;
  onAcceptQuest: (questId: string) => void;
  onTrackQuest: (questId: string) => void;
  onWalkToTarget: (x: number, z: number) => void;
  onTalkToNpc: (npcId: string) => void;
  onOpenBag: () => void;
  onOpenQuestLog: () => void;
  layout: HudElementLayout;
  editMode: boolean;
  selected?: boolean;
  onSelect?: (id: HudElementId) => void;
  onBringToFront: (id: HudElementId) => void;
  onUpdateLayout: (id: HudElementId, patch: Partial<HudElementLayout>) => void;
}

export const QuestTrackerHUD: React.FC<QuestTrackerHUDProps> = React.memo(({
  character,
  playerX,
  playerZ,
  playerFloor,
  trackedQuestId,
  isAutoWalking,
  onAcceptQuest,
  onTrackQuest,
  onWalkToTarget,
  onTalkToNpc,
  onOpenBag,
  onOpenQuestLog,
  layout,
  editMode,
  selected = false,
  onSelect,
  onBringToFront,
  onUpdateLayout,
}) => {
  const dragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
  } | null>(null);

  if (!layout.visible && !editMode) {
    return null;
  }

  const collapsed = Boolean(layout.minimized);
  const toggleCollapsed = () => onUpdateLayout('quest_tracker', { minimized: !collapsed });

  const trackedDef = trackedQuestId ? QUESTS.find((q) => q.id === trackedQuestId) || null : null;
  const trackedActive = trackedDef
    ? getActiveQuestStep(trackedDef, character.quests[trackedDef.id])
    : null;

  const activeQuest =
    trackedDef && trackedActive && trackedActive.progress.status === 'in_progress' && trackedActive.step
      ? { def: trackedDef, progress: trackedActive.progress, step: trackedActive.step }
      : null;

  const nextAvailable = !activeQuest
    ? QUESTS.find((q) => {
        const norm = normalizeQuestProgress(q, character.quests[q.id]);
        return norm.status === 'available' && character.level >= q.minLevel;
      }) || null
    : null;

  const nextInProgress = !activeQuest
    ? QUESTS.find((q) => normalizeQuestProgress(q, character.quests[q.id]).status === 'in_progress') || null
    : null;

  if (!activeQuest && !nextAvailable && !nextInProgress && !editMode) {
    return null;
  }

  const onHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    onBringToFront('quest_tracker');
    dragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: layout.x,
      startY: layout.y,
    };
  };

  const onHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    e.stopPropagation();
    onUpdateLayout('quest_tracker', {
      x: Math.round(d.startX + (e.clientX - d.startClientX)),
      y: Math.round(d.startY + (e.clientY - d.startClientY)),
    });
  };

  const onHeaderPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    dragRef.current = null;
  };

  if (!activeQuest) {
    const suggested = nextInProgress || nextAvailable;
    const isAlreadyActive = Boolean(nextInProgress);
    return (
      <HudDraggableBox
        id="quest_tracker"
        layout={layout}
        editMode={editMode}
        selected={selected}
        onSelect={onSelect}
        onBringToFront={onBringToFront}
        onUpdateLayout={onUpdateLayout}
        testId="quest-tracker-hud"
        className={!layout.visible && editMode ? 'opacity-45' : ''}
      >
        <div className="w-full overflow-hidden rounded-lg border border-[#c5a059]/45 bg-[#0b0f17]/92 shadow-lg">
          <div
            onPointerDown={onHeaderPointerDown}
            onPointerMove={onHeaderPointerMove}
            onPointerUp={onHeaderPointerEnd}
            onPointerCancel={onHeaderPointerEnd}
            className="touch-none flex items-center justify-between gap-1 px-2 py-1.5 border-b border-[#c5a059]/20 cursor-grab active:cursor-grabbing"
          >
            <div className="flex min-w-0 flex-1 items-center gap-1">
              <GripVertical className="h-3 w-3 shrink-0 text-[#c5a059]/70" />
              <button
                type="button"
                onClick={toggleCollapsed}
                className="flex min-w-0 flex-1 items-center gap-1 text-left"
              >
                <ScrollText className="h-3.5 w-3.5 shrink-0 text-[#f6d365]" />
                <span className="truncate text-[10.5px] font-bold text-[#f6d365]">
                  {suggested
                    ? collapsed
                      ? suggested.title
                      : isAlreadyActive
                      ? 'Track Quest'
                      : 'Quest Available'
                    : 'Quest Tracker'}
                </span>
              </button>
            </div>
            <button
              type="button"
              aria-label={collapsed ? 'Expand quest tracker' : 'Collapse quest tracker'}
              onClick={toggleCollapsed}
              className="flex h-5 w-5 items-center justify-center rounded bg-[#161e2c] text-slate-300 hover:text-white"
            >
              {collapsed ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
            </button>
          </div>
          {!collapsed && suggested && (
            <div className="p-2 space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-100 leading-tight truncate">
                {suggested.title}
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    if (isAlreadyActive) {
                      onTrackQuest(suggested.id);
                    } else {
                      onAcceptQuest(suggested.id);
                    }
                  }}
                  className="flex-1 rounded bg-[#c5a059] px-2 py-1 text-[10.5px] font-bold text-[#0b0f17] hover:bg-[#d8b46d] active:scale-95"
                >
                  {isAlreadyActive ? 'Track' : 'Start Quest'}
                </button>
                <button
                  type="button"
                  onClick={onOpenQuestLog}
                  className="rounded border border-slate-700 bg-[#141c29] px-2 py-1 text-[10.5px] font-semibold text-slate-200 hover:bg-[#1e2a3d]"
                >
                  Log
                </button>
              </div>
            </div>
          )}
          {!collapsed && !suggested && (
            <div className="p-2 text-[10.5px] text-slate-400">
              All available quests completed.
            </div>
          )}
        </div>
      </HudDraggableBox>
    );
  }

  const { def, progress, step } = activeQuest;
  const activeFloor = normalizeFloor(playerFloor);
  const targetOnSolis = step.targetX >= 134;
  const playerOnSolis = playerX >= 110;
  const needsShip = activeFloor === 0 && targetOnSolis !== playerOnSolis && step.type !== 'use_item';
  const harborDest = playerOnSolis ? { x: 143, z: 1 } : { x: -121, z: -41 };
  const effectiveTargetX = needsShip ? harborDest.x : step.targetX;
  const effectiveTargetZ = needsShip ? harborDest.z : step.targetZ;
  const dist = Math.hypot(step.targetX - playerX, step.targetZ - playerZ);
  const distMeters = Math.round(dist);
  const compass = getCompassDirection(playerX, playerZ, effectiveTargetX, effectiveTargetZ);
  const isNearTarget = activeFloor === 0 && !needsShip && dist <= 3.2;
  const canTalkNow =
    activeFloor === 0 &&
    !needsShip &&
    (step.type === 'talk_to_npc' || step.type === 'deliver_item') &&
    Boolean(step.targetNpcId) &&
    dist <= 6.8;

  return (
    <HudDraggableBox
      id="quest_tracker"
      layout={layout}
      editMode={editMode}
      selected={selected}
      onSelect={onSelect}
      onBringToFront={onBringToFront}
      onUpdateLayout={onUpdateLayout}
      testId="quest-tracker-hud"
      className={!layout.visible && editMode ? 'opacity-45' : ''}
    >
      <div className="w-full overflow-hidden rounded-lg border border-[#c5a059]/45 bg-[#0b0f17]/92 shadow-xl">
        <div
          onPointerDown={onHeaderPointerDown}
          onPointerMove={onHeaderPointerMove}
          onPointerUp={onHeaderPointerEnd}
          onPointerCancel={onHeaderPointerEnd}
          className="touch-none flex items-center justify-between gap-1 border-b border-[#c5a059]/20 px-2 py-1.5 cursor-grab active:cursor-grabbing"
        >
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <GripVertical className="h-3 w-3 shrink-0 text-[#c5a059]/70" />
            <button
              type="button"
              onClick={() => (collapsed ? toggleCollapsed() : onOpenQuestLog())}
              className="flex min-w-0 flex-1 items-center gap-1 text-left hover:opacity-90"
            >
              <ScrollText className="h-3.5 w-3.5 shrink-0 text-[#f6d365]" />
              <span className="truncate text-[10.5px] sm:text-[11px] font-bold text-[#f6d365]">
                {def.title}
              </span>
            </button>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <span className="font-mono-num text-[9.5px] font-semibold text-amber-200/90">
              {collapsed
                ? step.type === 'use_item'
                  ? 'Bag'
                  : `${distMeters}m`
                : `${progress.stepIndex + 1}/${def.steps.length}`}
            </span>
            <button
              type="button"
              aria-label={collapsed ? 'Expand quest tracker' : 'Collapse quest tracker'}
              onClick={toggleCollapsed}
              className="flex h-5 w-5 items-center justify-center rounded bg-[#161e2c] text-slate-300 hover:text-white"
            >
              {collapsed ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
            </button>
          </div>
        </div>

        {!collapsed && (
          <div className="p-2 space-y-1.5">
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-[10.5px] sm:text-[11px] font-bold text-slate-100">
                {step.title}
              </span>
              <span className="shrink-0 font-mono-num text-[10px] font-bold text-amber-300">
                {progress.stepProgress}/{step.requiredCount}
              </span>
            </div>

            <p className="text-[10px] sm:text-[10.5px] leading-snug text-slate-300">
              {step.instruction}
            </p>

            {(activeFloor < 0 || needsShip) && step.type !== 'use_item' && (
              <div className="rounded bg-[#1a2232] px-1.5 py-0.5 text-[9.5px] font-semibold text-sky-300">
                {activeFloor < 0
                  ? `Floor ${activeFloor}: Ascend stairs to Surface`
                  : playerOnSolis
                  ? 'Sail back to Eldoria via Captain Mirella'
                  : 'Sail to Port Solis via West Harbor'}
              </div>
            )}

            <div className="flex items-center justify-between text-[10px] font-mono-num">
              <span className="flex items-center gap-1 text-amber-200">
                <Compass className="h-3 w-3 text-[#f6d365]" />
                {step.type === 'use_item'
                  ? 'In Backpack'
                  : isNearTarget
                  ? 'At Target'
                  : `${compass} · ${distMeters}m`}
              </span>
              <span className="truncate max-w-[82px] text-slate-400">{step.targetLabel}</span>
            </div>

            <div className="flex items-center gap-1 pt-0.5">
              {canTalkNow && step.targetNpcId ? (
                <button
                  type="button"
                  data-testid="quest-talk-btn"
                  onClick={() => onTalkToNpc(step.targetNpcId!)}
                  className="flex flex-1 items-center justify-center gap-1 rounded bg-emerald-500 px-2 py-1 text-[10.5px] font-bold text-[#051810] hover:bg-emerald-400 active:scale-95 whitespace-nowrap"
                >
                  <MessageCircle className="h-3 w-3" />
                  <span>{step.type === 'deliver_item' ? 'Deliver' : 'Speak'}</span>
                </button>
              ) : step.type === 'use_item' ? (
                <button
                  type="button"
                  data-testid="quest-open-bag-btn"
                  onClick={onOpenBag}
                  className="flex flex-1 items-center justify-center gap-1 rounded bg-[#c5a059] px-2 py-1 text-[10.5px] font-bold text-[#0b0f17] hover:bg-[#d8b46d] active:scale-95 whitespace-nowrap"
                >
                  <Backpack className="h-3 w-3" />
                  <span>Open Bag</span>
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="quest-walk-btn"
                  onClick={() => onWalkToTarget(effectiveTargetX, effectiveTargetZ)}
                  className={`flex flex-1 items-center justify-center gap-1 rounded px-2 py-1 text-[10.5px] font-bold active:scale-95 whitespace-nowrap ${
                    isAutoWalking
                      ? 'border border-emerald-500/60 bg-emerald-950/85 text-emerald-200'
                      : 'bg-[#c5a059] text-[#0b0f17] hover:bg-[#d8b46d]'
                  }`}
                >
                  <Footprints className="h-3 w-3" />
                  <span>{needsShip ? 'To Harbor' : 'Walk there'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onOpenQuestLog}
                className="rounded border border-slate-700 bg-[#141c29] px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-[#1e2a3d]"
              >
                Log
              </button>
            </div>
          </div>
        )}
      </div>
    </HudDraggableBox>
  );
});

QuestTrackerHUD.displayName = 'QuestTrackerHUD';
