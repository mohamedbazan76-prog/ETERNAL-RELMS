import React, { useMemo } from 'react';
import { GripVertical, Lock, Plus } from 'lucide-react';
import { ITEMS, RARITY_COLORS, type CharacterData } from '../shared/gameData';
import { isHotbarAssignableItem } from '../shared/inventoryOps';
import type { HudElementId, HudElementLayout } from '../game/hudLayout';
import { HudDraggableBox } from './HudWindow';
import { ItemIcon } from './ItemIcon';
import { useUniversalDrag } from './UniversalDragContext';

export const HOTBAR_SLOT_COUNT = 5;

export function getHotbarStorageKey(characterId: string): string {
  return `er_quick_hotbar_v1_${characterId}`;
}

export function loadHotbarBindings(characterId: string): (string | null)[] {
  const empty = Array.from({ length: HOTBAR_SLOT_COUNT }, () => null as string | null);
  if (typeof window === 'undefined' || !characterId) return empty;
  try {
    const raw = window.localStorage.getItem(getHotbarStorageKey(characterId));
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return empty;
    return empty.map((_, idx) => {
      const val = parsed[idx];
      return typeof val === 'string' && ITEMS[val] && isHotbarAssignableItem(ITEMS[val]) ? val : null;
    });
  } catch {
    return empty;
  }
}

export function saveHotbarBindings(characterId: string, slots: (string | null)[]): void {
  if (typeof window === 'undefined' || !characterId) return;
  try {
    const normalized = Array.from({ length: HOTBAR_SLOT_COUNT }, (_, idx) => {
      const val = slots[idx];
      return typeof val === 'string' && ITEMS[val] ? val : null;
    });
    window.localStorage.setItem(getHotbarStorageKey(characterId), JSON.stringify(normalized));
  } catch {
    // ignore storage failures
  }
}

interface QuickItemHotbarProps {
  character: CharacterData;
  slots: (string | null)[];
  layout: HudElementLayout;
  editMode: boolean;
  selected: boolean;
  onSelect: (id: HudElementId) => void;
  onBringToFront: (id: HudElementId) => void;
  onUpdateLayout: (id: HudElementId, patch: Partial<HudElementLayout>) => void;
  onUseHotbarItem: (itemId: string) => void;
  makeDragHandlers: (
    id: HudElementId,
    layout: HudElementLayout
  ) => {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => void;
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => void;
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => void;
    onPointerCancel: (e: React.PointerEvent<HTMLElement>) => void;
  };
}

export const QuickItemHotbar: React.FC<QuickItemHotbarProps> = React.memo(
  ({
    character,
    slots,
    layout,
    editMode,
    selected,
    onSelect,
    onBringToFront,
    onUpdateLayout,
    onUseHotbarItem,
    makeDragHandlers,
  }) => {
    const {
      dragItem,
      hoverTarget,
      hoverValid,
      isLifted,
      beginMouseDrag,
      endMouseDrag,
      startTouchDrag,
      moveTouchDrag,
      endTouchDrag,
      consumeSuppressedClick,
      updateHoverTargetFromPoint,
      commitDropOnTarget,
    } = useUniversalDrag();

    const lastTouchTapRef = React.useRef<Record<number, number>>({});

    const counts = useMemo(() => {
      const map: Record<string, number> = {};
      for (const s of character.backpack) {
        map[s.itemId] = (map[s.itemId] || 0) + Math.max(0, s.qty || 0);
      }
      return map;
    }, [character.backpack]);

    if (!layout || (!layout.visible && !editMode)) return null;

    const dragDef = dragItem ? ITEMS[dragItem.itemId] : undefined;
    const isDraggingAssignable =
      dragItem?.source === 'hotbar' ||
      (dragItem?.source === 'bag' && Boolean(dragDef && isHotbarAssignableItem(dragDef)));

    return (
      <HudDraggableBox
        id="quick_hotbar"
        layout={layout}
        editMode={editMode}
        selected={selected}
        onSelect={onSelect}
        onBringToFront={onBringToFront}
        onUpdateLayout={onUpdateLayout}
        testId="quick-item-hotbar"
        className={!layout.visible ? 'opacity-45' : ''}
      >
        <div
          data-ui-interactive="1"
          className="er-hud-panel flex items-center gap-1 rounded-xl border border-[#c5a059]/45 bg-[#0b0f17]/92 px-1.5 py-1 shadow-[0_8px_22px_rgba(0,0,0,0.72)]"
        >
          <div
            {...makeDragHandlers('quick_hotbar', layout)}
            title="Drag Quick Hotbar"
            className="touch-none flex h-9 items-center px-0.5 text-[#c5a059]/75 cursor-grab active:cursor-grabbing"
          >
            <GripVertical className="h-3.5 w-3.5" />
          </div>

          {Array.from({ length: HOTBAR_SLOT_COUNT }, (_, idx) => {
            const itemId = slots[idx] || null;
            const def = itemId ? ITEMS[itemId] : undefined;
            const qty = itemId ? counts[itemId] || 0 : 0;
            const isHover = hoverTarget?.kind === 'hotbarSlot' && hoverTarget.slotIndex === idx;
            const lifted = isLifted({ source: 'hotbar', slotIndex: idx });
            const levelLocked = Boolean(
              def && def.category === 'potion' && !def.feedDurationSec && def.minLevel && character.level < def.minLevel
            );

            return (
              <button
                key={idx}
                type="button"
                data-testid={`quick-hotbar-slot-${idx}`}
                data-drop-hotbar-slot={idx}
                aria-label={
                  def
                    ? `Quick slot ${idx + 1}: ${def.name} (${qty} in backpack)`
                    : `Quick slot ${idx + 1}: empty`
                }
                title={
                  def
                    ? levelLocked && def.minLevel
                      ? `${def.name} (${qty} in bag) · Requires Level ${def.minLevel}`
                      : `${def.name} (${qty} in bag) · Tap to use · Drag off bar to unassign`
                    : `Quick Slot ${idx + 1} · Drag potion, food, or tool here`
                }
                draggable={Boolean(def) && !editMode}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (editMode || !def) return;
                  if (e.pointerType !== 'mouse') {
                    lastTouchTapRef.current[idx] = Date.now();
                  }
                }}
                onTouchStart={(e) => {
                  e.stopPropagation();
                  if (editMode || !itemId) return;
                  startTouchDrag(e, { source: 'hotbar', slotIndex: idx, itemId });
                }}
                onTouchMove={moveTouchDrag}
                onTouchEnd={endTouchDrag}
                onTouchCancel={endTouchDrag}
                onDragStart={(e) => {
                  if (editMode || !itemId) return;
                  beginMouseDrag(e, { source: 'hotbar', slotIndex: idx, itemId });
                }}
                onDragEnd={endMouseDrag}
                onDragEnter={(e) => {
                  if (!dragItem) return;
                  e.preventDefault();
                  updateHoverTargetFromPoint(e.clientX, e.clientY);
                }}
                onDragOver={(e) => {
                  if (!dragItem) return;
                  e.preventDefault();
                  updateHoverTargetFromPoint(e.clientX, e.clientY);
                }}
                onDrop={(e) => {
                  if (!dragItem) return;
                  e.preventDefault();
                  e.stopPropagation();
                  commitDropOnTarget({ kind: 'hotbarSlot', slotIndex: idx }, e.clientX, e.clientY);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (consumeSuppressedClick()) return;
                  if (editMode) {
                    onSelect('quick_hotbar');
                    return;
                  }
                  if (itemId) {
                    onUseHotbarItem(itemId);
                  }
                }}
                className={`relative flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-lg border transition-all select-none touch-manipulation ${
                  lifted
                    ? 'opacity-30 grayscale border-dashed border-amber-300/70 bg-[#0c111b]'
                    : isHover
                    ? hoverValid
                      ? 'border-emerald-400 bg-emerald-950/60 ring-2 ring-emerald-400/80'
                      : 'border-red-500 bg-red-950/60 ring-2 ring-red-400/80'
                    : isDraggingAssignable
                    ? 'border-emerald-500/60 bg-emerald-950/20'
                    : levelLocked
                    ? 'border-amber-500/45 bg-[#121622] opacity-70'
                    : def
                    ? 'border-slate-600/85 bg-[#121a28] hover:border-[#c5a059]'
                    : 'border-dashed border-slate-700/75 bg-[#0c111b]/80 text-slate-600'
                }`}
                style={{
                  borderColor:
                    !lifted && !isHover && !isDraggingAssignable && def
                      ? `${RARITY_COLORS[def.rarity]}66`
                      : undefined,
                }}
              >
                {def && itemId ? (
                  <>
                    <ItemIcon itemId={itemId} size={26} />
                    <span
                      className={`pointer-events-none absolute top-0.5 right-0.5 rounded px-1 py-px font-mono-num text-[8.5px] font-bold leading-none ${
                        qty <= 0 ? 'bg-red-950/90 text-red-300' : 'bg-black/85 text-amber-200'
                      }`}
                    >
                      {qty}
                    </span>
                  </>
                ) : (
                  <Plus className="h-3.5 w-3.5 opacity-60" />
                )}

                <span className="pointer-events-none absolute bottom-0.5 left-1 font-mono-num text-[7.5px] font-bold leading-none text-slate-400">
                  {idx + 1}
                </span>

                {levelLocked && def?.minLevel && (
                  <span
                    data-testid={`hotbar-lock-${idx}`}
                    className="pointer-events-none absolute bottom-0.5 right-0.5 inline-flex items-center gap-0.5 rounded bg-amber-950/95 px-1 py-px font-mono-num text-[7px] font-bold leading-none text-amber-300"
                  >
                    <Lock className="h-2 w-2" />
                    Lv.{def.minLevel}
                  </span>
                )}

                {isHover && !hoverValid && (
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-lg bg-red-950/55">
                    <Lock className="h-4 w-4 text-red-300" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </HudDraggableBox>
    );
  }
);

QuickItemHotbar.displayName = 'QuickItemHotbar';
