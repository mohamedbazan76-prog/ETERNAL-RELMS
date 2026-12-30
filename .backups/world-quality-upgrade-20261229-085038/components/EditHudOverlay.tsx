import React, { useState } from 'react';
import { Check, Eye, EyeOff, Layers, RotateCcw, Sliders } from 'lucide-react';
import {
  AVAILABLE_POTION_IDS,
  HUD_ELEMENT_META,
  getHudPotionElementId,
  type HudElementId,
  type HudElementLayout,
  type HudLayoutState,
} from '../game/hudLayout';

interface EditHudOverlayProps {
  layoutState: HudLayoutState;
  selectedId: HudElementId | null;
  onSelectId: (id: HudElementId | null) => void;
  onUpdateLayout: (id: HudElementId, patch: Partial<HudElementLayout>) => void;
  onResetElement: (id: HudElementId) => void;
  onResetAll: () => void;
  onDone: () => void;
}

const BUCKET_LABEL: Record<HudLayoutState['bucket'], string> = {
  desktop: 'Desktop',
  'mobile-portrait': 'Mobile Portrait',
  'mobile-landscape': 'Mobile Landscape',
};

const EDITABLE_LIST: HudElementId[] = [
  'hero_status',
  'hp_bar',
  'mp_bar',
  'xp_bar',
  'food_bar',
  'target_frame',
  'top_actions',
  'minimap',
  'quest_tracker',
  'battle_list',
  'chat_window',
  'joystick',
  'action_bar',
  'perf_overlay',
  ...AVAILABLE_POTION_IDS.map((id) => getHudPotionElementId(id)),
];

export const EditHudOverlay: React.FC<EditHudOverlayProps> = ({
  layoutState,
  selectedId,
  onSelectId,
  onUpdateLayout,
  onResetElement,
  onResetAll,
  onDone,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const selectedLayout = selectedId ? layoutState.items[selectedId] : null;
  const selectedMeta = selectedId ? HUD_ELEMENT_META[selectedId] : null;

  const stopAll = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <div
      data-testid="edit-hud-toolbar"
      onPointerDown={stopAll}
      onTouchStart={stopAll}
      onMouseDown={stopAll}
      onWheel={stopAll}
      className="pointer-events-auto fixed top-2 left-1/2 z-[95] -translate-x-1/2 w-[min(96vw,560px)] rounded-xl border border-[#f6d365]/80 bg-[#0b1019]/96 px-3 py-2 text-[#f0ece2] shadow-[0_18px_48px_rgba(0,0,0,0.85)] space-y-2"
    >
      {/* Top Control Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Sliders className="h-4 w-4 shrink-0 text-[#f6d365]" />
          <div className="min-w-0">
            <div className="font-display text-xs font-bold text-[#f6d365] leading-tight">
              Edit HUD · {BUCKET_LABEL[layoutState.bucket]}
            </div>
            <div className="truncate text-[10px] text-slate-400 leading-tight">
              Drag any outline to move · Tap a box to resize or toggle
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="edit-hud-elements-btn"
            onClick={() => setDrawerOpen((v) => !v)}
            className={`flex min-h-[36px] items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold ${
              drawerOpen
                ? 'border-[#f6d365] bg-[#2a2112] text-[#f6d365]'
                : 'border-slate-700 bg-[#151e2d] text-slate-200 hover:border-slate-500'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Elements</span>
          </button>
          <button
            type="button"
            data-testid="edit-hud-reset-btn"
            onClick={onResetAll}
            className="flex min-h-[36px] items-center gap-1 rounded-lg border border-red-500/50 bg-red-950/35 px-2.5 text-[11px] font-semibold text-red-200 hover:bg-red-950/60"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Layout</span>
          </button>
          <button
            type="button"
            data-testid="edit-hud-done-btn"
            onClick={onDone}
            className="flex min-h-[36px] items-center gap-1 rounded-lg bg-[#b8914c] px-3 text-[11px] font-bold text-[#0d1117] hover:bg-[#d0a85f]"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Done</span>
          </button>
        </div>
      </div>

      {/* Selected Element Inspector */}
      {selectedId && selectedLayout && selectedMeta && (
        <div
          data-testid="edit-hud-inspector"
          className="rounded-lg border border-[#b8914c]/40 bg-[#131b29] px-2.5 py-2 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-bold text-[#f6d365]">{selectedMeta.label}</span>
              <span className="font-mono-num text-[10px] text-slate-400">
                X {selectedLayout.x} · Y {selectedLayout.y}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {selectedMeta.hideable !== false && (
                <button
                  type="button"
                  data-testid="edit-hud-toggle-visible"
                  onClick={() => onUpdateLayout(selectedId, { visible: !selectedLayout.visible })}
                  className={`flex h-7 items-center gap-1 rounded-md border px-2 text-[10.5px] font-semibold ${
                    selectedLayout.visible
                      ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-200'
                      : 'border-slate-600 bg-slate-800 text-slate-300'
                  }`}
                >
                  {selectedLayout.visible ? (
                    <>
                      <Eye className="h-3 w-3" />
                      <span>Visible</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-3 w-3" />
                      <span>Hidden</span>
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                data-testid="edit-hud-reset-item"
                onClick={() => onResetElement(selectedId)}
                className="flex h-7 items-center gap-1 rounded-md border border-slate-700 bg-[#0d131d] px-2 text-[10.5px] font-semibold text-amber-200 hover:border-[#b8914c]"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset Item</span>
              </button>
            </div>
          </div>

          {/* Size / Width / Scale Sliders */}
          {selectedLayout.size !== undefined && (
            <div className="flex items-center gap-2 text-[11px]">
              <span className="w-16 text-slate-300 shrink-0">Size</span>
              <input
                type="range"
                data-testid="edit-hud-size-slider"
                min={selectedMeta.minSize ?? 42}
                max={selectedMeta.maxSize ?? 88}
                step={2}
                value={selectedLayout.size}
                onChange={(e) => onUpdateLayout(selectedId, { size: Number(e.target.value) })}
                className="flex-1 accent-[#b8914c]"
              />
              <span className="w-10 text-right font-mono-num text-[#f6d365]">
                {selectedLayout.size}px
              </span>
            </div>
          )}

          {selectedLayout.w !== undefined && selectedMeta.resizable && (
            <div className="flex items-center gap-2 text-[11px]">
              <span className="w-16 text-slate-300 shrink-0">Width</span>
              <input
                type="range"
                data-testid="edit-hud-width-slider"
                min={selectedMeta.minW ?? 140}
                max={selectedMeta.maxW ?? 440}
                step={4}
                value={selectedLayout.w}
                onChange={(e) => onUpdateLayout(selectedId, { w: Number(e.target.value) })}
                className="flex-1 accent-[#b8914c]"
              />
              <span className="w-10 text-right font-mono-num text-[#f6d365]">
                {selectedLayout.w}px
              </span>
            </div>
          )}

          {selectedMeta.scalable && selectedLayout.scale !== undefined && (
            <div className="flex items-center gap-2 text-[11px]">
              <span className="w-16 text-slate-300 shrink-0">Scale</span>
              <input
                type="range"
                data-testid="edit-hud-scale-slider"
                min={0.75}
                max={1.25}
                step={0.05}
                value={selectedLayout.scale}
                onChange={(e) => onUpdateLayout(selectedId, { scale: Number(e.target.value) })}
                className="flex-1 accent-[#b8914c]"
              />
              <span className="w-10 text-right font-mono-num text-[#f6d365]">
                {Math.round(selectedLayout.scale * 100)}%
              </span>
            </div>
          )}
        </div>
      )}

      {/* Show/Hide Elements & Potion Toggles Tray */}
      {drawerOpen && (
        <div
          data-testid="edit-hud-elements-tray"
          className="max-h-48 overflow-y-auto rounded-lg border border-slate-800 bg-[#0d121c] p-2 grid grid-cols-2 sm:grid-cols-3 gap-1.5"
          style={{ touchAction: 'pan-y' }}
        >
          {EDITABLE_LIST.map((elId) => {
            const meta = HUD_ELEMENT_META[elId];
            const item = layoutState.items[elId];
            if (!meta || !item) return null;
            const isSel = selectedId === elId;
            return (
              <div
                key={elId}
                className={`flex items-center justify-between gap-1 rounded-md border px-2 py-1 text-[10.5px] ${
                  isSel
                    ? 'border-[#f6d365] bg-[#211c11]'
                    : 'border-slate-800 bg-[#141c29]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectId(elId)}
                  className="truncate text-left font-medium text-slate-200 hover:text-[#f6d365] flex-1"
                >
                  {meta.label}
                </button>
                {meta.hideable !== false && (
                  <button
                    type="button"
                    aria-label={item.visible ? `Hide ${meta.label}` : `Show ${meta.label}`}
                    onClick={() => onUpdateLayout(elId, { visible: !item.visible })}
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
                      item.visible
                        ? 'bg-emerald-950/70 text-emerald-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {item.visible ? 'ON' : 'OFF'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
