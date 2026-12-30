import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Coins,
  Crown,
  GripVertical,
  Heart,
  Landmark,
  MessageCircle,
  PackageOpen,
  Scale,
  Shield,
  Ship,
  ShoppingBag,
  Skull,
  Sparkles,
  Swords,
  Vault,
  X,
} from 'lucide-react';
import type { HudElementId, HudElementLayout } from '../game/hudLayout';
import { HudDraggableBox } from './HudWindow';
import {
  ITEMS,
  RARITY_COLORS,
  computeCarriedWeight,
  getMaxCapacity,
  normalizeFloor,
  type CharacterData,
  type DeathSummary,
  type FloorId,
  type NetworkMonster,
  type NetworkPlayer,
  type NpcDialoguePacket,
  type WorldLootBag,
} from '../shared/gameData';
import { ItemIcon } from './ItemIcon';
import { useUniversalDrag } from './UniversalDragContext';

// ============================================================================
// BATTLE LIST PANEL (Nearby Creatures & Adventurers sorted by distance)
// ============================================================================
interface BattleListPanelProps {
  monsters: NetworkMonster[];
  players: NetworkPlayer[];
  selfId: string;
  playerX: number;
  playerZ: number;
  playerFloor: FloorId;
  targetId: string | null;
  open: boolean;
  onToggleOpen: () => void;
  onSelectMonster: (id: string) => void;
  onSelectPlayer: (id: string) => void;
  layout?: HudElementLayout;
  editMode?: boolean;
  selected?: boolean;
  onSelect?: (id: HudElementId) => void;
  onBringToFront?: (id: HudElementId) => void;
  onUpdateLayout?: (id: HudElementId, patch: Partial<HudElementLayout>) => void;
}

type BattleEntry =
  | { kind: 'monster'; monster: NetworkMonster; dist: number }
  | { kind: 'player'; player: NetworkPlayer; dist: number };

export const BattleListPanel: React.FC<BattleListPanelProps> = React.memo(
  ({
    monsters,
    players,
    selfId,
    playerX,
    playerZ,
    playerFloor,
    targetId,
    open,
    onToggleOpen,
    onSelectMonster,
    onSelectPlayer,
    layout,
    editMode = false,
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
    const activeFloor = normalizeFloor(playerFloor);
    const nearby = useMemo(() => {
      const list: BattleEntry[] = [];
      for (const pl of players) {
        if (pl.id === selfId || pl.hp <= 0) continue;
        if (normalizeFloor(pl.floor) !== activeFloor) continue;
        const d = Math.hypot(pl.x - playerX, pl.z - playerZ);
        if (d <= 28) {
          list.push({ kind: 'player', player: pl, dist: d });
        }
      }
      for (const m of monsters) {
        if (m.state === 'dead') continue;
        if (normalizeFloor(m.floor) !== activeFloor) continue;
        const d = Math.hypot(m.x - playerX, m.z - playerZ);
        if (d <= 28) {
          list.push({ kind: 'monster', monster: m, dist: d });
        }
      }
      list.sort((a, b) => a.dist - b.dist);
      return list.slice(0, 12);
    }, [monsters, players, selfId, playerX, playerZ, activeFloor]);

    if (layout && !layout.visible && !editMode) {
      return null;
    }

    const isExpanded = layout ? !layout.minimized : open;
    const handleToggle = () => {
      if (layout && onUpdateLayout) {
        onUpdateLayout('battle_list', { minimized: !layout.minimized });
      } else {
        onToggleOpen();
      }
    };

    const onHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (!layout || !onUpdateLayout) return;
      if ((e.target as HTMLElement).closest('button')) return;
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      e.stopPropagation();
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      onBringToFront?.('battle_list');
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
      if (!d || d.pointerId !== e.pointerId || !onUpdateLayout) return;
      e.stopPropagation();
      onUpdateLayout('battle_list', {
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

    const bodyMaxH = Math.max(96, (layout?.h ?? 220) - 36);

    const panelContent = (
      <div className="w-full overflow-hidden rounded-lg border border-[#c5a059]/45 bg-[#0b0f17]/94 shadow-xl">
        <div
          onPointerDown={onHeaderPointerDown}
          onPointerMove={onHeaderPointerMove}
          onPointerUp={onHeaderPointerEnd}
          onPointerCancel={onHeaderPointerEnd}
          className={`touch-none flex items-center justify-between gap-1 px-2 py-1.5 ${
            isExpanded ? 'border-b border-[#c5a059]/20' : ''
          } ${layout ? 'cursor-grab active:cursor-grabbing' : ''}`}
        >
          <div className="flex min-w-0 flex-1 items-center gap-1">
            {layout && <GripVertical className="h-3 w-3 shrink-0 text-[#c5a059]/70" />}
            <button
              type="button"
              data-testid="battle-list-toggle"
              onClick={handleToggle}
              className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[11px] font-bold text-[#f6d365]"
            >
              <Swords className="h-3.5 w-3.5 shrink-0 text-red-400" />
              <span className="truncate">Battle ({nearby.length})</span>
            </button>
          </div>
          <button
            type="button"
            aria-label={isExpanded ? 'Collapse battle list' : 'Expand battle list'}
            onClick={handleToggle}
            className="flex h-5 w-5 items-center justify-center rounded bg-[#161e2c] text-slate-300 hover:text-white"
          >
            {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
        </div>

        {isExpanded && (
          <div
            data-testid="battle-list-panel"
            style={{ maxHeight: bodyMaxH, touchAction: 'pan-y' }}
            className="overflow-y-auto p-1.5 space-y-1"
          >
            {nearby.length === 0 ? (
              <p className="px-2 py-2 text-[10.5px] text-slate-400 text-center">
                No targets within 28m
              </p>
            ) : (
              nearby.map((entry) => {
                if (entry.kind === 'player') {
                  const pl = entry.player;
                  const isSelected = targetId === pl.id;
                  const hpPct = Math.max(
                    0,
                    Math.min(100, Math.round((pl.hp / Math.max(1, pl.maxHp)) * 100))
                  );
                  const skullColorClass =
                    pl.skull === 'red'
                      ? 'text-red-500'
                      : pl.skull === 'black'
                      ? 'text-purple-400 fill-zinc-950'
                      : pl.skull === 'white'
                      ? 'text-white'
                      : '';
                  return (
                    <button
                      key={`pl-${pl.id}`}
                      type="button"
                      data-testid={`battle-row-player-${pl.id}`}
                      onClick={() => onSelectPlayer(pl.id)}
                      className={`w-full rounded-md border px-2 py-1.5 text-left transition-colors ${
                        isSelected
                          ? 'border-red-500 bg-[#2a1015]'
                          : 'border-sky-900/70 bg-[#101a28] hover:border-sky-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-[10.5px]">
                        <span className="flex items-center gap-1 truncate font-semibold text-sky-200">
                          {pl.skull !== 'none' && (
                            <Skull className={`h-3 w-3 shrink-0 ${skullColorClass}`} />
                          )}
                          <span className="truncate">{pl.name}</span>
                          <span className="text-[9px] font-mono-num text-slate-400">
                            Lv.{pl.level}
                          </span>
                          {pl.disconnected && (
                            <span className="rounded bg-amber-950/80 px-1 text-[8px] text-amber-300">
                              DC
                            </span>
                          )}
                        </span>
                        <span className="shrink-0 font-mono-num text-[9.5px] text-slate-400">
                          {Math.round(entry.dist)}m
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-sm bg-black/75">
                        <div
                          className="h-full bg-sky-400 transition-all duration-100"
                          style={{ width: `${hpPct}%` }}
                        />
                      </div>
                    </button>
                  );
                }

                const { monster, dist } = entry;
                const isSelected = targetId === monster.id;
                const hpPct = Math.max(
                  0,
                  Math.min(100, Math.round((monster.hp / Math.max(1, monster.maxHp)) * 100))
                );
                return (
                  <button
                    key={monster.id}
                    type="button"
                    data-testid={`battle-row-${monster.id}`}
                    onClick={() => onSelectMonster(monster.id)}
                    className={`w-full rounded-md border px-2 py-2 text-left transition-colors ${
                      isSelected
                        ? 'border-red-500 bg-[#2a1015]'
                        : 'border-slate-800 bg-[#121925] hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[10.5px]">
                      <span className="flex items-center gap-1 truncate font-semibold text-slate-100">
                        {monster.isBoss && (
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-amber-500/20 px-1 py-px text-[8px] font-bold uppercase text-amber-300 border border-amber-400/40">
                            <Crown className="h-2.5 w-2.5" />
                            Boss
                          </span>
                        )}
                        <span className="truncate">{monster.name}</span>
                      </span>
                      <span className="shrink-0 font-mono-num text-[9.5px] text-slate-400">
                        {hpPct}% · {Math.round(dist)}m
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-sm bg-black/75">
                      <div
                        className={`h-full transition-all duration-100 ${
                          monster.isBoss ? 'bg-amber-500' : 'bg-red-500'
                        }`}
                        style={{ width: `${hpPct}%` }}
                      />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>
    );

    if (layout && onUpdateLayout) {
      return (
        <HudDraggableBox
          id="battle_list"
          layout={layout}
          editMode={editMode}
          selected={selected}
          onSelect={onSelect}
          onBringToFront={onBringToFront}
          onUpdateLayout={onUpdateLayout}
          testId="battle-list-wrap"
          className={!layout.visible && editMode ? 'opacity-45' : ''}
        >
          {panelContent}
        </HudDraggableBox>
      );
    }

    return (
      <div className="pointer-events-auto fixed left-2 sm:left-3 bottom-[148px] sm:bottom-auto sm:top-[238px] z-20 w-[186px] sm:w-[214px]">
        {panelContent}
      </div>
    );
  }
);
BattleListPanel.displayName = 'BattleListPanel';

// ============================================================================
// CORPSE LOOT CONTAINER MODAL
// ============================================================================
interface CorpseLootModalProps {
  bag: WorldLootBag | null;
  character: CharacterData;
  onClose: () => void;
  onTakeGold: (bagId: string) => void;
  onTakeItem: (bagId: string, index: number) => void;
  onTakeAll: (bagId: string) => void;
}

export const CorpseLootModal: React.FC<CorpseLootModalProps> = ({
  bag,
  character,
  onClose,
  onTakeGold,
  onTakeItem,
  onTakeAll,
}) => {
  const [nowMs, setNowMs] = React.useState(() => Date.now());
  const {
    dragItem,
    isLifted,
    beginMouseDrag,
    endMouseDrag,
    startTouchDrag,
    moveTouchDrag,
    endTouchDrag,
    consumeSuppressedClick,
  } = useUniversalDrag();

  React.useEffect(() => {
    if (!bag) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [bag]);

  if (!bag) return null;
  const usedCap = computeCarriedWeight(character);
  const maxCap = getMaxCapacity(character.vocation, character.level);
  const secsLeft = Math.max(0, Math.ceil((bag.expiresAt - nowMs) / 1000));
  const isDraggingCorpse = dragItem?.source === 'corpse';

  return (
    <div
      className={`fixed inset-0 z-[85] flex items-center justify-center p-4 transition-colors ${
        isDraggingCorpse ? 'pointer-events-none bg-black/25' : 'bg-black/65'
      }`}
      onClick={onClose}
    >
      <div
        data-testid="corpse-loot-modal"
        className="pointer-events-auto w-full max-w-md rounded-2xl border border-[#c5a059]/55 bg-[#101620] p-4 text-[#f0ece2] shadow-2xl space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-2.5">
          <div>
            <div className="flex items-center gap-2">
              <PackageOpen className="h-4 w-4 text-[#f6d365]" />
              <h2 className="font-display text-sm sm:text-base font-bold text-[#f6d365]">
                {bag.isDroppedItem ? `Dropped: ${bag.monsterName}` : `Corpse of ${bag.monsterName}`}
              </h2>
              {bag.hasRare && (
                <span className="rounded bg-purple-600/35 border border-purple-400/60 px-1.5 py-0.5 text-[10px] font-bold text-purple-200">
                  Rare Drop
                </span>
              )}
            </div>
            <div className="mt-0.5 flex items-center gap-3 text-[11px] text-slate-400 font-mono-num">
              <span>Decays in {secsLeft}s</span>
              <span className="flex items-center gap-1">
                <Scale className="h-3 w-3 text-amber-300" />
                Cap {usedCap.toFixed(1)} / {maxCap} oz
              </span>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close corpse"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-[#161e2b] text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2 max-h-[260px] overflow-y-auto">
          {bag.gold > 0 && (
            <div className="flex items-center justify-between rounded-xl border border-amber-500/40 bg-[#1a160c] px-3 py-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                <Coins className="h-4 w-4" />
                <span className="font-mono-num">{bag.gold} Gold Coins</span>
              </div>
              <button
                type="button"
                data-testid="corpse-take-gold"
                onClick={() => onTakeGold(bag.id)}
                className="min-h-[36px] rounded-lg bg-[#b8914c] px-3 text-xs font-bold text-[#0d1117]"
              >
                Take Gold
              </button>
            </div>
          )}

          {bag.items.map((it, idx) => {
            const def = ITEMS[it.itemId];
            if (!def) return null;
            const totalOz = Math.round((def.weight || 0) * it.qty * 10) / 10;
            const tooHeavy = usedCap + totalOz > maxCap + 0.01;
            const lifted = isLifted({ source: 'corpse', bagId: bag.id, index: idx });
            const dragPayload = {
              source: 'corpse' as const,
              bagId: bag.id,
              index: idx,
              itemId: it.itemId,
              qty: it.qty,
            };
            return (
              <div
                key={`${it.itemId}-${idx}`}
                draggable
                onPointerDown={(e) => e.stopPropagation()}
                onDragStart={(e) => beginMouseDrag(e, dragPayload)}
                onDragEnd={endMouseDrag}
                onTouchStart={(e) => {
                  e.stopPropagation();
                  startTouchDrag(e, dragPayload);
                }}
                onTouchMove={moveTouchDrag}
                onTouchEnd={endTouchDrag}
                onTouchCancel={endTouchDrag}
                title="Drag to Backpack or tap Take"
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-all cursor-grab active:cursor-grabbing ${
                  lifted
                    ? 'opacity-30 grayscale border-dashed border-amber-300/70 bg-[#101622]'
                    : 'border-slate-700/80 bg-[#151d2b]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <ItemIcon itemId={it.itemId} size={28} />
                  <div className="min-w-0">
                    <div
                      className="truncate text-xs font-semibold"
                      style={{ color: RARITY_COLORS[def.rarity] }}
                    >
                      {def.name} {it.qty > 1 ? `x${it.qty}` : ''}
                    </div>
                    <div className="text-[10.5px] text-slate-400 font-mono-num">
                      {totalOz.toFixed(1)} oz · {def.rarity}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={tooHeavy}
                  data-testid={`corpse-take-item-${idx}`}
                  onClick={() => {
                    if (consumeSuppressedClick()) return;
                    onTakeItem(bag.id, idx);
                  }}
                  className="min-h-[36px] rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white disabled:bg-slate-700 disabled:text-slate-400"
                >
                  {tooHeavy ? 'Too Heavy' : 'Take'}
                </button>
              </div>
            );
          })}

          {bag.gold <= 0 && bag.items.length === 0 && (
            <p className="py-4 text-center text-xs text-slate-400">This corpse is empty.</p>
          )}
        </div>

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            data-testid="corpse-take-all"
            onClick={() => onTakeAll(bag.id)}
            className="min-h-[42px] flex-1 rounded-xl bg-[#b8914c] px-4 text-xs font-bold text-[#0d1117]"
          >
            Take All
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-xl border border-slate-700 bg-[#161e2b] px-4 text-xs font-semibold text-slate-300"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// NPC KEYWORD DIALOGUE MODAL
// ============================================================================
interface NpcDialogueModalProps {
  dialogue: NpcDialoguePacket | null;
  playerGold: number;
  onClose: () => void;
  onSendKeyword: (npcId: string, keyword: string) => void;
  onBuyBlessing: () => void;
  onOpenShop: () => void;
  onOpenVault: () => void;
  onShipTravel: (destination?: string) => void;
}

export const NpcDialogueModal: React.FC<NpcDialogueModalProps> = ({
  dialogue,
  playerGold,
  onClose,
  onSendKeyword,
  onBuyBlessing,
  onOpenShop,
  onOpenVault,
  onShipTravel,
}) => {
  const [kwInput, setKwInput] = useState('');
  if (!dialogue) return null;

  const submitKw = (e: React.FormEvent) => {
    e.preventDefault();
    const t = kwInput.trim();
    if (!t) return;
    onSendKeyword(dialogue.npcId, t);
    setKwInput('');
  };

  return (
    <div
      className="fixed inset-0 z-[85] flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        data-testid="npc-dialogue-modal"
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[#c5a059]/55 bg-[#101620] p-4 pb-safe text-[#f0ece2] shadow-2xl space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-slate-800 pb-2.5">
          <div>
            <div className="flex items-center gap-2">
              <MessageCircle className="h-4 w-4 text-[#f6d365]" />
              <h2 className="font-display text-base font-bold text-[#f6d365]">{dialogue.npcName}</h2>
            </div>
            <p className="text-[11px] text-slate-400">{dialogue.npcRole}</p>
          </div>
          <button
            type="button"
            aria-label="Close dialogue"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-[#161e2b] text-slate-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-xl border border-[#b8914c]/30 bg-[#151d2b] p-3 text-xs leading-relaxed text-slate-100">
          {dialogue.reply}
        </div>

        {/* Clickable Classic Tibia Keyword Chips */}
        <div className="flex flex-wrap gap-1.5">
          {dialogue.keywords.map((kw) => (
            <button
              key={kw}
              type="button"
              data-testid={`npc-kw-${kw}`}
              onClick={() => {
                if (kw === 'bye') {
                  onClose();
                } else {
                  onSendKeyword(dialogue.npcId, kw);
                }
              }}
              className="min-h-[34px] rounded-lg border border-[#b8914c]/45 bg-[#192334] px-3 text-xs font-semibold capitalize text-[#fde68a] hover:bg-[#233147]"
            >
              {kw}
            </button>
          ))}
        </div>

        {/* Contextual NPC Service Buttons */}
        <div className="flex flex-wrap gap-2">
          {(dialogue.npcId === 'npc-quest' ||
            dialogue.npcId === 'npc-solis-quest' ||
            dialogue.npcId === 'npc-aether-quest' ||
            dialogue.npcId === 'npc-egypt-quest' ||
            dialogue.npcId === 'npc-nile-isis' ||
            dialogue.npcId === 'npc-nile-anubis' ||
            dialogue.npcId === 'npc-road-healer') && (
            <>
              <button
                type="button"
                data-testid="npc-temple-heal"
                onClick={() => onSendKeyword(dialogue.npcId, 'heal')}
                className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white whitespace-nowrap"
              >
                <Heart className="h-3.5 w-3.5" />
                <span>Heal &amp; Cleanse</span>
              </button>
              {dialogue.npcId !== 'npc-road-healer' && (
              <button
                type="button"
                data-testid="npc-buy-blessing"
                disabled={
                  (dialogue.currentBlessings || 0) >= 5 ||
                  playerGold < (dialogue.blessingCost || 150)
                }
                onClick={onBuyBlessing}
                className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#b8914c] px-3 text-xs font-bold text-[#0d1117] disabled:opacity-45 whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {(dialogue.currentBlessings || 0) >= 5
                    ? 'Blessed (5/5)'
                    : `Bless (${dialogue.blessingCost || 150} gp)`}
                </span>
              </button>
              )}
            </>
          )}

          {(dialogue.actionHint === 'open_shop' ||
            dialogue.npcId === 'npc-merchant' ||
            dialogue.npcId === 'npc-solis-merchant' ||
            dialogue.npcId === 'npc-aether-merchant' ||
            dialogue.npcId === 'npc-egypt-merchant' ||
            dialogue.npcId === 'npc-egypt-magic' ||
            dialogue.npcId === 'npc-egypt-food' ||
            dialogue.npcId === 'npc-nile-bazaar' ||
            dialogue.npcId === 'npc-road-trader') && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenShop();
              }}
              className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#b8914c] px-3 text-xs font-bold text-[#0d1117] whitespace-nowrap"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>
                {dialogue.npcId === 'npc-solis-merchant'
                  ? 'Open Coastal Bazaar'
                  : dialogue.npcId === 'npc-aether-merchant'
                    ? 'Open Grand Market'
                    : dialogue.npcId === 'npc-nile-bazaar'
                      ? 'Open Grand Bazaar'
                      : dialogue.npcId === 'npc-road-trader'
                        ? 'Open Caravan Supplies'
                        : dialogue.npcId === 'npc-egypt-magic'
                          ? 'Open Magic Shop'
                          : dialogue.npcId === 'npc-egypt-food'
                            ? 'Open Bakery Shop'
                            : dialogue.npcId === 'npc-egypt-merchant'
                              ? 'Open Egypt Armory'
                              : 'Open Armory Shop'}
              </span>
            </button>
          )}

          {(dialogue.actionHint === 'open_bank' ||
            dialogue.actionHint === 'open_depot' ||
            dialogue.npcId === 'npc-banker' ||
            dialogue.npcId === 'npc-depot' ||
            dialogue.npcId === 'npc-solis-banker' ||
            dialogue.npcId === 'npc-solis-depot' ||
            dialogue.npcId === 'npc-aether-banker' ||
            dialogue.npcId === 'npc-aether-depot' ||
            dialogue.npcId === 'npc-egypt-banker' ||
            dialogue.npcId === 'npc-egypt-depot') && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenVault();
              }}
              className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#b8914c] px-3 text-xs font-bold text-[#0d1117] whitespace-nowrap"
            >
              {dialogue.actionHint === 'open_bank' ||
              dialogue.npcId === 'npc-banker' ||
              dialogue.npcId === 'npc-solis-banker' ||
              dialogue.npcId === 'npc-aether-banker' ||
              dialogue.npcId === 'npc-egypt-banker' ||
              dialogue.npcId === 'npc-frozen-banker' ? (
                <Landmark className="h-4 w-4" />
              ) : (
                <Vault className="h-4 w-4" />
              )}
              <span>
                {dialogue.actionHint === 'open_bank' ||
                dialogue.npcId === 'npc-banker' ||
                dialogue.npcId === 'npc-solis-banker' ||
                dialogue.npcId === 'npc-aether-banker' ||
                dialogue.npcId === 'npc-egypt-banker' ||
                dialogue.npcId === 'npc-frozen-banker'
                  ? 'Open Bank'
                  : 'Open Depot Vault'}
              </span>
            </button>
          )}

          {(dialogue.isShipCaptain || dialogue.actionHint === 'ship_travel') &&
            (dialogue.shipDestinations && dialogue.shipDestinations.length > 0 ? (
              <div className="flex w-full flex-col gap-2">
                {dialogue.shipDestinations.map((dest) => {
                  const fee = dest.fee ?? dialogue.shipTravelFee ?? 0;
                  const isPremiumLocked = Boolean(dest.premiumRequired && dest.locked);
                  return (
                    <button
                      key={dest.id}
                      type="button"
                      data-testid={`npc-ship-travel-${dest.id}`}
                      disabled={playerGold < fee}
                      onClick={() => onShipTravel(dest.id)}
                      className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-left text-xs font-bold shadow-md disabled:opacity-45 ${
                        isPremiumLocked
                          ? 'border border-sky-400/60 bg-gradient-to-r from-[#132238] to-[#1b3352] text-sky-100'
                          : 'bg-gradient-to-r from-[#b8914c] to-[#e4be6d] text-[#0d1117]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Ship className="h-4 w-4 shrink-0" />
                        <span className="truncate">
                          Sail to {dest.name}
                          {dest.subtitle ? ` — ${dest.subtitle}` : ''}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5 font-extrabold">
                        {isPremiumLocked && (
                          <span className="rounded border border-amber-400/60 bg-amber-950/80 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-200">
                            LOCKED · 30D PREMIUM
                          </span>
                        )}
                        <span>{fee > 0 ? `${fee} gp` : 'Free'}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <button
                type="button"
                data-testid="npc-ship-travel-btn"
                disabled={playerGold < (dialogue.shipTravelFee ?? 0)}
                onClick={() => onShipTravel()}
                className="flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#b8914c] to-[#e4be6d] px-3.5 text-xs font-bold text-[#0d1117] shadow-md disabled:opacity-45 whitespace-nowrap"
              >
                <Ship className="h-4 w-4" />
                <span>
                  Sail to {dialogue.shipDestinationName || 'Port Solis'} (
                  {(dialogue.shipTravelFee ?? 0) > 0 ? `${dialogue.shipTravelFee} gp` : 'Free'})
                </span>
              </button>
            ))}
        </div>

        <form onSubmit={submitKw} className="flex gap-2">
          <input
            type="text"
            maxLength={60}
            value={kwInput}
            onChange={(e) => setKwInput(e.target.value)}
            placeholder="Say keyword (e.g. heal, blessings, trade, bank)..."
            className="min-h-[40px] flex-1 rounded-xl border border-slate-700 bg-[#080c12] px-3 text-xs text-white outline-none focus:border-[#c5a059]"
          />
          <button
            type="submit"
            className="min-h-[40px] rounded-xl border border-[#c5a059]/60 bg-[#1a2232] px-3.5 text-xs font-bold text-[#f6d365]"
          >
            Say
          </button>
        </form>
      </div>
    </div>
  );
};

// ============================================================================
// DEATH SCREEN MODAL
// ============================================================================
interface DeathScreenModalProps {
  summary: DeathSummary | null;
  onAcknowledge: () => void;
}

export const DeathScreenModal: React.FC<DeathScreenModalProps> = ({
  summary,
  onAcknowledge,
}) => {
  if (!summary) return null;

  const totalDroppedStacks = summary.droppedItems.reduce((acc, it) => acc + Math.max(1, it.qty), 0);

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/88 p-4">
      <div
        data-testid="death-screen-modal"
        className="w-full max-w-md rounded-2xl border-2 border-red-700/75 bg-gradient-to-b from-[#1e0b0f] to-[#0e0a0d] p-5 text-[#f0ece2] shadow-[0_24px_60px_rgba(0,0,0,0.9)] space-y-4"
      >
        <div className="flex flex-col items-center text-center gap-2">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-red-500/60 bg-red-950/80 text-red-400">
            <Skull className="h-6 w-6" />
          </div>
          <h2 className="font-display text-xl font-bold tracking-wide text-red-300">
            You Are Dead
          </h2>
          <p className="text-xs font-semibold text-amber-200" data-testid="death-bag-summary">
            You died. {summary.droppedItems.length} dropped items in the bag.
          </p>
          <p className="text-xs text-slate-300">
            Slain by <span className="font-bold text-red-200">{summary.killerName}</span>
            {totalDroppedStacks > summary.droppedItems.length ? ` (${totalDroppedStacks} total units)` : ''}
          </p>
        </div>

        <div className="rounded-xl border border-red-900/60 bg-black/45 p-3.5 space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-400">Experience Lost</span>
            <span className="font-mono-num font-bold text-red-300">
              -{summary.xpLost.toLocaleString()} XP
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Skill Progress Penalty</span>
            <span className="font-mono-num font-bold text-amber-300">
              -{summary.skillLossPct}%
            </span>
          </div>
          {summary.skillsDropped.length > 0 && (
            <div className="text-[11px] text-red-300">
              Skill levels reduced: {summary.skillsDropped.join(', ')}
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-slate-400">Gold Dropped from Backpack</span>
            <span className="font-mono-num font-bold text-amber-300">
              {(summary.droppedGold || 0).toLocaleString()} gp
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Sacred Blessings Consumed</span>
            <span className="font-mono-num font-bold text-sky-300 flex items-center gap-1">
              <Shield className="h-3.5 w-3.5" />
              {summary.blessingsUsed}
            </span>
          </div>
          {summary.amuletOfSafeguardUsed && (
            <div className="rounded-lg border border-sky-400/50 bg-sky-950/45 px-2.5 py-1.5 text-[11px] font-semibold text-sky-200">
              Amulet of Safeguard shattered — your equipped gear, backpack &amp; carried gold were saved!
            </div>
          )}
          {summary.amuletOfLossUsed && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/35 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300">
              Amulet of Loss consumed — equipment, backpack &amp; carried gold were saved!
            </div>
          )}
          <div className="border-t border-slate-800 pt-2">
            <div className="text-slate-400 mb-1">Dropped Items</div>
            {summary.droppedItems.length === 0 ? (
              <div className="text-emerald-300 text-[11px]">
                No items dropped
                {summary.amuletOfSafeguardUsed
                  ? ' (Amulet of Safeguard protection)'
                  : summary.amuletOfLossUsed
                  ? ' (Amulet of Loss protection)'
                  : summary.blessingsUsed > 0
                  ? ' (Blessing protection)'
                  : ''}
                .
              </div>
            ) : (
              <div className="space-y-0.5 text-red-200 text-[11px]">
                {summary.droppedItems.map((d, idx) => (
                  <div key={`${d.itemId}-${idx}`}>
                    • {d.qty}x {d.name}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          data-testid="death-respawn-btn"
          onClick={onAcknowledge}
          className="min-h-[46px] w-full rounded-xl bg-gradient-to-r from-[#b8914c] to-[#e4be6d] text-sm font-bold text-[#0d1117] shadow-lg"
        >
          Respawn at Eldoria Temple (150 HP)
        </button>
      </div>
    </div>
  );
};
