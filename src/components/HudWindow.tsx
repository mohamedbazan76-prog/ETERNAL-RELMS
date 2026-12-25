import React, { useRef, useState } from 'react';
import { GripHorizontal, Maximize2, Minus, RotateCcw, X } from 'lucide-react';
import type { HudElementId, HudElementLayout } from '../game/hudLayout';
import { HUD_ELEMENT_META } from '../game/hudLayout';

interface HudDraggableBoxProps {
  id: HudElementId;
  layout: HudElementLayout;
  editMode: boolean;
  selected?: boolean;
  canDragAlways?: boolean;
  canResizeAlways?: boolean;
  onSelect?: (id: HudElementId) => void;
  onBringToFront?: (id: HudElementId) => void;
  onUpdateLayout: (id: HudElementId, patch: Partial<HudElementLayout>) => void;
  className?: string;
  style?: React.CSSProperties;
  testId?: string;
  children: React.ReactNode;
}

/**
 * Lightweight, pointer-captured HUD element wrapper supporting touch & mouse dragging
 * plus optional resizing without stealing pointer events from the 3D canvas or child buttons.
 */
export const HudDraggableBox: React.FC<HudDraggableBoxProps> = React.memo(
  ({
    id,
    layout,
    editMode,
    selected = false,
    canDragAlways = false,
    canResizeAlways = false,
    onSelect,
    onBringToFront,
    onUpdateLayout,
    className = '',
    style,
    testId,
    children,
  }) => {
    const meta = HUD_ELEMENT_META[id];
    const [dragging, setDragging] = useState(false);
    const [resizing, setResizing] = useState(false);
    const dragRef = useRef<{
      pointerId: number;
      startClientX: number;
      startClientY: number;
      startX: number;
      startY: number;
      moved: boolean;
    } | null>(null);
    const resizeRef = useRef<{
      pointerId: number;
      startClientX: number;
      startClientY: number;
      startW: number;
      startH: number;
      startSize: number;
    } | null>(null);

    const stopCanvasBleed = (e: React.SyntheticEvent) => {
      e.stopPropagation();
    };

    const startDrag = (e: React.PointerEvent<HTMLElement>) => {
      if (!editMode && !canDragAlways) return;
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      e.stopPropagation();
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      onBringToFront?.(id);
      onSelect?.(id);
      dragRef.current = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startX: layout.x,
        startY: layout.y,
        moved: false,
      };
      setDragging(true);
    };

    const moveDrag = (e: React.PointerEvent<HTMLElement>) => {
      const d = dragRef.current;
      if (!d || d.pointerId !== e.pointerId) return;
      e.stopPropagation();
      const dx = e.clientX - d.startClientX;
      const dy = e.clientY - d.startClientY;
      if (!d.moved && Math.hypot(dx, dy) > 3) d.moved = true;
      onUpdateLayout(id, {
        x: Math.round(d.startX + dx),
        y: Math.round(d.startY + dy),
      });
    };

    const endDrag = (e: React.PointerEvent<HTMLElement>) => {
      const d = dragRef.current;
      if (!d || d.pointerId !== e.pointerId) return;
      e.stopPropagation();
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }
      dragRef.current = null;
      setDragging(false);
    };

    const startResize = (e: React.PointerEvent<HTMLButtonElement>) => {
      if (!editMode && !canResizeAlways) return;
      e.stopPropagation();
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      onBringToFront?.(id);
      onSelect?.(id);
      const box = e.currentTarget.parentElement;
      resizeRef.current = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startW: layout.w ?? box?.offsetWidth ?? 200,
        startH: layout.h ?? box?.offsetHeight ?? 200,
        startSize: layout.size ?? 52,
      };
      setResizing(true);
    };

    const moveResize = (e: React.PointerEvent<HTMLButtonElement>) => {
      const r = resizeRef.current;
      if (!r || r.pointerId !== e.pointerId) return;
      e.stopPropagation();
      const dx = e.clientX - r.startClientX;
      const dy = e.clientY - r.startClientY;
      if (meta?.scalable && layout.size !== undefined) {
        const delta = Math.round((dx + dy) * 0.5);
        onUpdateLayout(id, { size: r.startSize + delta });
      } else {
        const patch: Partial<HudElementLayout> = {
          w: Math.round(r.startW + dx),
        };
        if (meta?.minH) {
          patch.h = Math.round(r.startH + dy);
        }
        onUpdateLayout(id, patch);
      }
    };

    const endResize = (e: React.PointerEvent<HTMLButtonElement>) => {
      const r = resizeRef.current;
      if (!r || r.pointerId !== e.pointerId) return;
      e.stopPropagation();
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      resizeRef.current = null;
      setResizing(false);
    };

    const showResizable = Boolean(
      (editMode || canResizeAlways) && !layout.minimized && (meta?.resizable || (meta?.scalable && layout.size !== undefined))
    );

    const useScaleTransform = Boolean(
      meta?.scalable && layout.size === undefined && layout.scale !== undefined && layout.scale !== 1
    );

    return (
      <div
        data-testid={testId || `hud-el-${id}`}
        data-hud-id={id}
        onPointerDown={(e) => {
          e.stopPropagation();
          onBringToFront?.(id);
          if (editMode) onSelect?.(id);
        }}
        onTouchStart={stopCanvasBleed}
        onTouchMove={stopCanvasBleed}
        onTouchEnd={stopCanvasBleed}
        onMouseDown={stopCanvasBleed}
        onWheel={stopCanvasBleed}
        style={{
          position: 'fixed',
          left: layout.x,
          top: layout.y,
          width: layout.w !== undefined ? layout.w : undefined,
          transform: useScaleTransform ? `scale(${layout.scale})` : undefined,
          transformOrigin: useScaleTransform ? 'top left' : undefined,
          zIndex: selected ? Math.max(layout.zIndex, 78) : layout.zIndex,
          ...style,
        }}
        className={`pointer-events-auto select-none ${
          editMode
            ? `rounded-lg ring-1 ${
                selected
                  ? 'ring-2 ring-[#f6d365] shadow-[0_0_0_2px_rgba(246,211,101,0.28)]'
                  : 'ring-dashed ring-[#f6d365]/65'
              }`
            : ''
        } ${dragging || resizing ? 'opacity-95' : ''} ${className}`}
      >
        {children}

        {/* Edit HUD Full-Surface Drag Overlay (keeps Edit mode effortless even on compact buttons/bars) */}
        {editMode && (
          <div
            data-testid={`hud-edit-handle-${id}`}
            title={`Drag ${meta?.label || id}`}
            onPointerDown={startDrag}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            className="touch-none absolute inset-0 z-20 flex items-start justify-start rounded-lg bg-[#0d1117]/20 cursor-grab active:cursor-grabbing"
          >
            <span className="pointer-events-none m-0.5 inline-flex items-center gap-0.5 rounded bg-[#0b0f17]/90 border border-[#f6d365]/60 px-1 py-px text-[8.5px] font-bold text-[#f6d365] shadow">
              <GripHorizontal className="h-2.5 w-2.5" />
              <span className="max-w-[78px] truncate">{meta?.label || id}</span>
            </span>
          </div>
        )}

        {/* Corner Resize Handle */}
        {showResizable && (
          <button
            type="button"
            data-testid={`hud-resize-${id}`}
            aria-label={`Resize ${meta?.label || id}`}
            onPointerDown={startResize}
            onPointerMove={moveResize}
            onPointerUp={endResize}
            onPointerCancel={endResize}
            className="touch-none absolute -bottom-1 -right-1 z-30 flex h-5 w-5 cursor-nwse-resize items-center justify-center rounded-tl-md rounded-br-md border border-[#f6d365]/80 bg-[#141c29] text-[#f6d365] shadow hover:bg-[#1f2c40]"
          >
            <span className="block h-2 w-2 border-b-2 border-r-2 border-[#f6d365]" />
          </button>
        )}
      </div>
    );
  }
);
HudDraggableBox.displayName = 'HudDraggableBox';

interface HudWindowProps {
  id: HudWindowIdTag;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  layout: HudElementLayout;
  editMode: boolean;
  selected?: boolean;
  onSelect?: (id: HudElementId) => void;
  onBringToFront: (id: HudElementId) => void;
  onUpdateLayout: (id: HudElementId, patch: Partial<HudElementLayout>) => void;
  onClose: () => void;
  onResetWindow?: () => void;
  headerExtra?: React.ReactNode;
  testId?: string;
  children: React.ReactNode;
}

type HudWindowIdTag = HudElementId;

/**
 * Classic MMORPG floating window: draggable title bar (mouse + touch), minimize/restore,
 * close, corner resize handle, active z-index bringToFront, and touch-safe scrolling inside.
 */
export const HudWindow: React.FC<HudWindowProps> = ({
  id,
  title,
  subtitle,
  icon,
  layout,
  editMode,
  selected = false,
  onSelect,
  onBringToFront,
  onUpdateLayout,
  onClose,
  onResetWindow,
  headerExtra,
  testId,
  children,
}) => {
  const meta = HUD_ELEMENT_META[id];
  const dragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
  } | null>(null);
  const resizeRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startW: number;
    startH: number;
  } | null>(null);

  if (!layout.open) return null;

  const minimized = Boolean(layout.minimized);

  const onTitlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    onBringToFront(id);
    onSelect?.(id);
    dragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: layout.x,
      startY: layout.y,
    };
  };

  const onTitlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    e.stopPropagation();
    onUpdateLayout(id, {
      x: Math.round(d.startX + (e.clientX - d.startClientX)),
      y: Math.round(d.startY + (e.clientY - d.startClientY)),
    });
  };

  const onTitlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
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

  const onResizePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    onBringToFront(id);
    resizeRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startW: layout.w ?? 380,
      startH: layout.h ?? 420,
    };
  };

  const onResizePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const r = resizeRef.current;
    if (!r || r.pointerId !== e.pointerId) return;
    e.stopPropagation();
    onUpdateLayout(id, {
      w: Math.round(r.startW + (e.clientX - r.startClientX)),
      h: Math.round(r.startH + (e.clientY - r.startClientY)),
    });
  };

  const onResizePointerEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    const r = resizeRef.current;
    if (!r || r.pointerId !== e.pointerId) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    resizeRef.current = null;
  };

  const stopAll = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <section
      data-testid={testId || `hud-window-${id}`}
      data-hud-id={id}
      aria-label={title}
      onPointerDown={(e) => {
        e.stopPropagation();
        onBringToFront(id);
        if (editMode) onSelect?.(id);
      }}
      onTouchStart={stopAll}
      onMouseDown={stopAll}
      onWheel={stopAll}
      style={{
        position: 'fixed',
        left: layout.x,
        top: layout.y,
        width: layout.w ?? 380,
        height: minimized ? undefined : layout.h ?? 440,
        zIndex: selected ? Math.max(layout.zIndex, 78) : layout.zIndex,
      }}
      className={`er-hud-panel pointer-events-auto flex flex-col overflow-hidden rounded-xl border bg-[#0f1520]/96 text-[#f0ece2] shadow-[0_18px_46px_rgba(0,0,0,0.78)] ${
        editMode && selected
          ? 'border-[#f6d365] ring-2 ring-[#f6d365]/60'
          : 'border-[#b8914c]/55'
      }`}
    >
      {/* Dedicated Draggable Title Bar */}
      <div
        data-testid={`hud-window-title-${id}`}
        onPointerDown={onTitlePointerDown}
        onPointerMove={onTitlePointerMove}
        onPointerUp={onTitlePointerEnd}
        onPointerCancel={onTitlePointerEnd}
        className="touch-none select-none flex items-center justify-between gap-2 border-b border-[#b8914c]/30 bg-gradient-to-r from-[#172031] via-[#131b29] to-[#172031] px-3 py-2 cursor-grab active:cursor-grabbing shrink-0"
      >
        <div className="flex min-w-0 items-center gap-2">
          <GripHorizontal className="h-3.5 w-3.5 shrink-0 text-[#b8914c]" />
          {icon && <span className="shrink-0 text-[#f6d365]">{icon}</span>}
          <div className="min-w-0">
            <h2 className="truncate font-display text-xs sm:text-sm font-bold text-[#f6d365] leading-tight">
              {title}
            </h2>
            {subtitle && !minimized && (
              <p className="truncate text-[10px] text-slate-400 leading-tight">{subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {headerExtra}
          {onResetWindow && (
            <button
              type="button"
              title="Reset window position & size"
              aria-label={`Reset ${title} position`}
              onClick={onResetWindow}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700/80 bg-[#151e2d] text-slate-300 hover:border-[#b8914c]/60 hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          )}
          <button
            type="button"
            data-testid={`hud-window-minimize-${id}`}
            title={minimized ? 'Restore window' : 'Minimize window'}
            aria-label={minimized ? `Restore ${title}` : `Minimize ${title}`}
            onClick={() => onUpdateLayout(id, { minimized: !minimized })}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700/80 bg-[#151e2d] text-slate-300 hover:border-[#b8914c]/60 hover:text-white"
          >
            {minimized ? <Maximize2 className="h-3 w-3" /> : <Minus className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            data-testid={`hud-window-close-${id}`}
            title="Close window"
            aria-label={`Close ${title}`}
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700/80 bg-[#151e2d] text-slate-300 hover:border-red-500/70 hover:bg-red-950/50 hover:text-red-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Window Body */}
      {!minimized && (
        <div
          className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3"
          style={{ touchAction: 'pan-y' }}
        >
          {children}
        </div>
      )}

      {/* Corner Resize Handle */}
      {!minimized && meta?.resizable && (
        <button
          type="button"
          data-testid={`hud-window-resize-${id}`}
          aria-label={`Resize ${title}`}
          title="Drag to resize window"
          onPointerDown={onResizePointerDown}
          onPointerMove={onResizePointerMove}
          onPointerUp={onResizePointerEnd}
          onPointerCancel={onResizePointerEnd}
          className="touch-none absolute bottom-0.5 right-0.5 z-20 flex h-5 w-5 cursor-nwse-resize items-center justify-center rounded-tl-md text-[#f6d365]/80 hover:text-[#f6d365]"
        >
          <span className="block h-2.5 w-2.5 border-b-2 border-r-2 border-current" />
        </button>
      )}
    </section>
  );
};
