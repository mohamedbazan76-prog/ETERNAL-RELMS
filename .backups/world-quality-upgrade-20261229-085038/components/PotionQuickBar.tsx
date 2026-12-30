import React, { useEffect, useMemo, useState } from 'react';
import { Lock } from 'lucide-react';
import { ITEMS, type CharacterData } from '../shared/gameData';
import {
  AVAILABLE_POTION_IDS,
  getHudPotionElementId,
  type HudElementId,
  type HudElementLayout,
  type HudLayoutState,
  type HudPotionItemId,
} from '../game/hudLayout';
import { ItemIcon } from './ItemIcon';
import { HudDraggableBox } from './HudWindow';

interface PotionQuickBarProps {
  character: CharacterData;
  layoutState: HudLayoutState;
  editMode: boolean;
  selectedHudId: HudElementId | null;
  cooldownUntilMs: number;
  cooldownDurationMs: number;
  queuedPotionId?: string | null;
  onSelectHudId: (id: HudElementId) => void;
  onBringToFront: (id: HudElementId) => void;
  onUpdateLayout: (id: HudElementId, patch: Partial<HudElementLayout>) => void;
  onUsePotion: (itemId: HudPotionItemId) => void;
}

const POTION_SHORT_LABEL: Record<HudPotionItemId, string> = {
  health_potion: 'HP',
  greater_health_potion: 'G.HP',
  mana_potion: 'MP',
  greater_mana_potion: 'G.MP',
};

export const PotionQuickButtons: React.FC<PotionQuickBarProps> = React.memo(
  ({
    character,
    layoutState,
    editMode,
    selectedHudId,
    cooldownUntilMs,
    cooldownDurationMs,
    queuedPotionId = null,
    onSelectHudId,
    onBringToFront,
    onUpdateLayout,
    onUsePotion,
  }) => {
    const [nowMs, setNowMs] = useState(() => Date.now());
    const lastTouchTriggerRef = React.useRef<Record<string, number>>({});

    useEffect(() => {
      const cur = Date.now();
      setNowMs(cur);
      if (cooldownUntilMs <= cur) return;
      const id = window.setInterval(() => {
        const nextNow = Date.now();
        setNowMs(nextNow);
        if (cooldownUntilMs <= nextNow) {
          window.clearInterval(id);
        }
      }, 80);
      return () => window.clearInterval(id);
    }, [cooldownUntilMs]);

    const quantities = useMemo(() => {
      const counts: Record<HudPotionItemId, number> = {
        health_potion: 0,
        greater_health_potion: 0,
        mana_potion: 0,
        greater_mana_potion: 0,
      };
      for (const slot of character.backpack) {
        if (slot.itemId in counts) {
          counts[slot.itemId as HudPotionItemId] += Math.max(0, slot.qty || 0);
        }
      }
      return counts;
    }, [character.backpack]);

    const remMs = Math.max(0, cooldownUntilMs - nowMs);
    const onCooldown = remMs > 0;
    const cdSecLabel = `${(remMs / 1000).toFixed(1)}s`;
    const cdPct = onCooldown
      ? Math.min(100, Math.max(0, (remMs / Math.max(1, cooldownDurationMs)) * 100))
      : 0;

    return (
      <>
        {AVAILABLE_POTION_IDS.map((itemId) => {
          const def = ITEMS[itemId];
          if (!def) return null;
          const hudId = getHudPotionElementId(itemId);
          const layout = layoutState.items[hudId];
          if (!layout || (!layout.visible && !editMode)) return null;

          const qty = quantities[itemId];
          const size = Math.max(editMode ? 40 : 46, layout.size ?? 50);
          const isHealth = Boolean(def.healHp);
          const isGreater = itemId.startsWith('greater_');
          const levelLocked = Boolean(def.minLevel && character.level < def.minLevel);
          const isEmpty = qty <= 0;
          const isQueued = queuedPotionId === itemId;
          const hiddenInLive = !layout.visible;

          const borderAccent = isQueued
            ? 'border-amber-300 ring-2 ring-amber-400/70 bg-gradient-to-b from-[#33270f] to-[#1a1306] text-amber-100'
            : isEmpty
            ? 'border-slate-700/80 bg-[#0d121a]/85 text-slate-400'
            : isHealth
            ? isGreater
              ? 'border-rose-400/80 bg-gradient-to-b from-[#33131b] to-[#1a0a0e] text-rose-100'
              : 'border-red-500/75 bg-gradient-to-b from-[#2b1216] to-[#160a0c] text-red-100'
            : isGreater
            ? 'border-cyan-400/80 bg-gradient-to-b from-[#11293a] to-[#091622] text-cyan-100'
            : 'border-sky-500/75 bg-gradient-to-b from-[#112136] to-[#09121e] text-sky-100';

          return (
            <HudDraggableBox
              key={hudId}
              id={hudId}
              layout={layout}
              editMode={editMode}
              selected={selectedHudId === hudId}
              onSelect={onSelectHudId}
              onBringToFront={onBringToFront}
              onUpdateLayout={onUpdateLayout}
              testId={`potion-quick-wrap-${itemId}`}
              className={hiddenInLive ? 'opacity-45' : ''}
            >
              <button
                type="button"
                data-testid={`potion-quick-${itemId}`}
                aria-label={`${def.name} (${qty} remaining)`}
                title={`${def.name} · ${def.description} · Remaining: ${qty}${isQueued ? ' · Queued' : ''}`}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (editMode) return;
                  if (e.pointerType !== 'mouse') {
                    lastTouchTriggerRef.current[itemId] = Date.now();
                    onUsePotion(itemId);
                  }
                }}
                onTouchStart={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  if (editMode) {
                    onSelectHudId(hudId);
                    return;
                  }
                  const lastTouch = lastTouchTriggerRef.current[itemId] || 0;
                  if (Date.now() - lastTouch < 380) return;
                  onUsePotion(itemId);
                }}
                style={{ width: size, height: size }}
                className={`relative flex flex-col items-center justify-center rounded-xl border-2 shadow-[0_6px_16px_rgba(0,0,0,0.65)] transition-transform active:scale-95 overflow-hidden touch-manipulation select-none ${borderAccent} ${
                  (isEmpty || levelLocked) && !editMode ? 'opacity-65' : onCooldown && !isQueued ? 'opacity-85' : ''
                }`}
              >
                <ItemIcon itemId={itemId} size={Math.max(22, Math.round(size * 0.56))} />

                {/* Short type tag (bottom-left) */}
                <span className="pointer-events-none absolute bottom-0.5 left-1 font-mono-num text-[8px] font-bold leading-none text-white/90 drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)]">
                  {POTION_SHORT_LABEL[itemId]}
                </span>

                {/* Level lock badge if potion has minLevel */}
                {levelLocked && def.minLevel && (
                  <span
                    data-testid={`potion-lock-${itemId}`}
                    className="pointer-events-none absolute bottom-0.5 right-0.5 inline-flex items-center gap-0.5 rounded bg-amber-950/95 px-1 py-px font-mono-num text-[7.5px] font-bold leading-none text-amber-300"
                  >
                    <Lock className="h-2 w-2" />
                    Lv.{def.minLevel}
                  </span>
                )}

                {/* Quantity Badge (top-right) */}
                <span
                  data-testid={`potion-qty-${itemId}`}
                  className={`pointer-events-none absolute top-0.5 right-0.5 rounded px-1 py-px font-mono-num text-[9.5px] font-extrabold leading-none ${
                    isEmpty
                      ? 'bg-red-950/90 text-red-300'
                      : 'bg-black/80 text-amber-200'
                  }`}
                >
                  {qty}
                </span>

                {/* Hidden-in-gameplay indicator during Edit HUD */}
                {hiddenInLive && editMode && (
                  <span className="pointer-events-none absolute top-0.5 left-0.5 rounded bg-slate-900/90 px-1 text-[7.5px] font-bold uppercase text-slate-300">
                    Hidden
                  </span>
                )}

                {/* Queued Badge */}
                {isQueued && !isEmpty && (
                  <span className="pointer-events-none absolute top-0.5 left-0.5 rounded bg-amber-500/95 px-1 py-px text-[7px] font-extrabold uppercase leading-none text-[#1a1102]">
                    Next
                  </span>
                )}

                {/* Cooldown Curtain & Timer */}
                {onCooldown && !isEmpty && (
                  <>
                    <span
                      className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/70 transition-all duration-75"
                      style={{ height: `${cdPct}%` }}
                    />
                    <span className="pointer-events-none absolute inset-0 flex items-center justify-center font-mono-num text-[10.5px] font-extrabold text-amber-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                      {cdSecLabel}
                    </span>
                  </>
                )}
              </button>
            </HudDraggableBox>
          );
        })}
      </>
    );
  }
);

PotionQuickButtons.displayName = 'PotionQuickButtons';
