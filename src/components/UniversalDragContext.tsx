import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Lock } from 'lucide-react';
import { canSellInventoryItem } from '../server/joinSanitizer.ts';
import {
  ITEMS,
  RARITY_COLORS,
  canEquipItem,
  computeCarriedWeight,
  getMaxBackpackSlots,
  getMaxCapacity,
  type CharacterData,
  type EquipSlot,
  type TradeSession,
} from '../shared/gameData';
import { canFitItemsInList, isHotbarAssignableItem } from '../shared/inventoryOps';
import { soundEngine } from '../game/audio';
import { ItemIcon } from './ItemIcon';

export type UniversalDragItem =
  | { source: 'bag'; uid: string; itemId: string; qty: number }
  | { source: 'equip'; slot: EquipSlot; itemId: string }
  | { source: 'depot'; uid: string; itemId: string; qty: number }
  | { source: 'shop'; itemId: string; qty: number }
  | { source: 'hotbar'; slotIndex: number; itemId: string }
  | { source: 'corpse'; bagId: string; index: number; itemId: string; qty: number }
  | { source: 'ground_bag'; bagId: string; itemId: string; qty: number };

export type UniversalHoverTarget =
  | { kind: 'equip'; slot: EquipSlot }
  | { kind: 'bagCell'; index: number; origIdx: number; toUid?: string }
  | { kind: 'backpackArea' }
  | { kind: 'ground' }
  | { kind: 'world' }
  | { kind: 'depotVault' }
  | { kind: 'depotCell'; uid: string; index: number }
  | { kind: 'shop' }
  | { kind: 'trade' }
  | { kind: 'hotbarSlot'; slotIndex: number }
  | { kind: 'houseChest'; houseId: string }
  | null;

export interface UniversalDragCallbacks {
  onEquipItem: (uid: string, targetSlot: EquipSlot) => void;
  onUnequipSlot: (slot: EquipSlot) => void;
  onMoveBackpackSlot: (fromUid: string, toUid?: string, toIndex?: number) => void;
  onRequestDrop: (
    target:
      | { source: 'bag'; uid: string; qty?: number; targetX?: number; targetZ?: number }
      | { source: 'equip'; slot: EquipSlot; targetX?: number; targetZ?: number },
    itemId: string,
    qty: number
  ) => void;
  onDepotDeposit: (uid: string, qty?: number) => void;
  onDepotWithdraw: (uid: string, qty?: number) => void;
  onMoveDepotSlot: (fromUid: string, toUid?: string, toIndex?: number) => void;
  onShopBuy: (itemId: string, qty?: number) => void;
  onRequestSell: (
    source: 'bag' | 'equip',
    uid: string,
    slot: EquipSlot | undefined,
    itemId: string,
    qty: number
  ) => void;
  onTradeOfferItem: (uid: string, qty: number) => void;
  onAssignHotbarSlot: (slotIndex: number, itemId: string) => void;
  onSwapHotbarSlots: (fromIndex: number, toIndex: number) => void;
  onClearHotbarSlot: (slotIndex: number) => void;
  onCorpseTakeItem: (bagId: string, index: number) => void;
  onLootPickupBag: (bagId: string) => void;
  onLootEquipBag: (bagId: string, targetSlot: EquipSlot) => void;
  onLootMoveBag?: (bagId: string, x: number, z: number) => void;
  onRequestDropAtTile?: (
    target: { source: 'bag'; uid: string; qty?: number } | { source: 'equip'; slot: EquipSlot },
    itemId: string,
    qty: number,
    x: number,
    z: number
  ) => void;
  onHouseChestDeposit?: (
    houseId: string,
    source: 'bag' | 'ground_bag',
    id: string,
    itemId: string,
    qty: number
  ) => void;
  onResolveWorldTile?: (
    clientX: number,
    clientY: number,
    sourceBagId?: string
  ) => { x: number; z: number; valid: boolean; reason?: string } | null;
  onUpdateWorldDropHighlight?: (tile: { x: number; z: number; valid: boolean } | null) => void;
}

interface UniversalDragContextValue {
  dragItem: UniversalDragItem | null;
  hoverTarget: UniversalHoverTarget;
  hoverValid: boolean;
  isTouchDragging: boolean;
  isLifted: (
    matcher:
      | { source: 'bag'; uid: string }
      | { source: 'equip'; slot: EquipSlot }
      | { source: 'depot'; uid: string }
      | { source: 'shop'; itemId: string }
      | { source: 'hotbar'; slotIndex: number }
      | { source: 'corpse'; bagId: string; index: number }
      | { source: 'ground_bag'; bagId: string }
  ) => boolean;
  showDragNotice: (text: string) => void;
  beginMouseDrag: (
    e: React.DragEvent,
    item: UniversalDragItem
  ) => void;
  endMouseDrag: () => void;
  startTouchDrag: (
    e: React.TouchEvent,
    item: UniversalDragItem
  ) => void;
  moveTouchDrag: (e: React.TouchEvent) => void;
  endTouchDrag: (e: React.TouchEvent) => void;
  beginExternalDrag: (
    item: UniversalDragItem,
    clientX: number,
    clientY: number,
    isTouch?: boolean
  ) => void;
  updateExternalDrag: (clientX: number, clientY: number) => void;
  endExternalDrag: (clientX: number, clientY: number) => void;
  consumeSuppressedClick: () => boolean;
  updateHoverTargetFromPoint: (clientX: number, clientY: number) => UniversalHoverTarget;
  commitDropAtPoint: (clientX: number, clientY: number) => void;
  commitDropOnTarget: (target: Exclude<UniversalHoverTarget, null>, clientX?: number, clientY?: number) => void;
  triggerSnapBack: (itemId: string, fromX: number, fromY: number) => void;
  canUnequipSlotIntoBag: (slot: EquipSlot) => boolean;
}

const UniversalDragContext = createContext<UniversalDragContextValue | null>(null);

export function useUniversalDrag(): UniversalDragContextValue {
  const ctx = useContext(UniversalDragContext);
  if (!ctx) {
    throw new Error('useUniversalDrag must be used inside UniversalDragProvider');
  }
  return ctx;
}

interface ProviderProps {
  character: CharacterData;
  selfId: string;
  nearDepot: boolean;
  trade: TradeSession | null;
  callbacksRef: React.MutableRefObject<UniversalDragCallbacks>;
  children: React.ReactNode;
}

let cachedBlankDragCanvas: HTMLCanvasElement | null = null;
function getBlankDragCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!cachedBlankDragCanvas) {
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    cachedBlankDragCanvas = c;
  }
  return cachedBlankDragCanvas;
}

export const UniversalDragProvider: React.FC<ProviderProps> = ({
  character,
  selfId,
  nearDepot,
  trade,
  callbacksRef,
  children,
}) => {
  const [dragItem, setDragItem] = useState<UniversalDragItem | null>(null);
  const dragItemRef = useRef<UniversalDragItem | null>(null);

  const [hoverTarget, setHoverTarget] = useState<UniversalHoverTarget>(null);
  const hoverTargetRef = useRef<UniversalHoverTarget>(null);
  const [worldTileValid, setWorldTileValid] = useState<{ valid: boolean; reason?: string } | null>(null);

  const [ghostPos, setGhostPos] = useState<{ x: number; y: number } | null>(null);
  const [isTouchDragging, setIsTouchDragging] = useState(false);
  const isTouchDraggingRef = useRef(false);

  const [snapBackGhost, setSnapBackGhost] = useState<{
    itemId: string;
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    phase: 'start' | 'anim';
  } | null>(null);

  const [dragNotice, setDragNotice] = useState<{ text: string; key: number } | null>(null);

  const originCenterRef = useRef<{ x: number; y: number } | null>(null);
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const touchPressTimerRef = useRef<number | null>(null);
  const suppressNextClickRef = useRef(false);
  const snapBackTimerRef = useRef<number | null>(null);
  const dragNoticeTimerRef = useRef<number | null>(null);

  const maxBagSlots = useMemo(() => getMaxBackpackSlots(character), [character]);
  const usedCap = useMemo(() => computeCarriedWeight(character), [character]);
  const maxCap = useMemo(
    () => getMaxCapacity(character.vocation, character.level),
    [character.vocation, character.level]
  );

  const lockedTradeUid = useMemo(() => {
    if (!trade) return null;
    if (trade.fromId === selfId) return trade.fromItemUid;
    if (trade.toId === selfId) return trade.toItemUid;
    return null;
  }, [trade, selfId]);

  const showDragNotice = useCallback((text: string) => {
    if (dragNoticeTimerRef.current !== null) {
      window.clearTimeout(dragNoticeTimerRef.current);
    }
    setDragNotice({ text, key: Date.now() });
    dragNoticeTimerRef.current = window.setTimeout(() => {
      setDragNotice(null);
      dragNoticeTimerRef.current = null;
    }, 2400);
  }, []);

  const triggerSnapBack = useCallback((itemId: string, fromX: number, fromY: number) => {
    const origin = originCenterRef.current || touchStartPosRef.current;
    if (!origin) return;
    if (snapBackTimerRef.current !== null) {
      window.clearTimeout(snapBackTimerRef.current);
    }
    setSnapBackGhost({ itemId, fromX, fromY, toX: origin.x, toY: origin.y, phase: 'start' });
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setSnapBackGhost((prev) => (prev ? { ...prev, phase: 'anim' } : null));
      });
    });
    snapBackTimerRef.current = window.setTimeout(() => {
      setSnapBackGhost(null);
      snapBackTimerRef.current = null;
    }, 230);
  }, []);

  const canUnequipSlotIntoBag = useCallback(
    (slotName: EquipSlot): boolean => {
      const itemId = character.equipment[slotName];
      if (!itemId) return false;
      const qtyToReturn = slotName === 'ammo' ? Math.max(1, character.ammoCount || 1) : 1;
      const nextMaxSlots = slotName === 'backpack' ? 12 : maxBagSlots;
      return canFitItemsInList(character.backpack, nextMaxSlots, itemId, qtyToReturn);
    },
    [character.equipment, character.ammoCount, character.backpack, maxBagSlots]
  );

  const evaluateDrop = useCallback(
    (
      active: UniversalDragItem | null,
      target: UniversalHoverTarget
    ): { valid: boolean; reason?: string; isNeutral?: boolean } => {
      if (!active || !target) return { valid: false };
      const def = ITEMS[active.itemId];
      if (!def) return { valid: false, reason: 'Unknown item.' };

      if (target.kind === 'equip') {
        if (active.source === 'equip') {
          if (active.slot === target.slot) return { valid: true, isNeutral: true };
          return {
            valid: false,
            reason: 'Unequip to Backpack first — equipment slots cannot swap directly.',
          };
        }
        if (active.source !== 'bag' && active.source !== 'ground_bag') {
          return { valid: false, reason: 'Move item to your Backpack before equipping.' };
        }
        if (active.source === 'bag' && lockedTradeUid === active.uid) {
          return { valid: false, reason: 'Item is locked in an active trade.' };
        }
        if (def.slot !== target.slot) {
          return { valid: false, reason: `${def.name} cannot go in the ${target.slot} slot.` };
        }
        const eqCheck = canEquipItem(character, def);
        if (!eqCheck.ok) {
          return { valid: false, reason: eqCheck.reason || `Cannot equip ${def.name}.` };
        }
        if (active.source === 'ground_bag') {
          const moveQty =
            def.slot === 'ammo' && def.stackable
              ? Math.max(1, Math.min(active.qty, 100))
              : 1;
          const addOz = (def.weight || 0) * moveQty;
          if (usedCap + addOz > maxCap + 0.01) {
            return { valid: false, reason: 'Too heavy! Free some Capacity first.' };
          }
          const prevItemId = character.equipment[target.slot];
          if (prevItemId && def.slot !== 'ammo') {
            if (!canFitItemsInList(character.backpack, maxBagSlots, prevItemId, 1)) {
              return { valid: false, reason: 'Not enough Backpack space to swap equipment.' };
            }
          }
        }
        return { valid: true };
      }

      if (target.kind === 'bagCell' || target.kind === 'backpackArea') {
        if (active.source === 'bag') {
          if (target.kind === 'backpackArea') return { valid: true, isNeutral: true };
          if (lockedTradeUid === active.uid) {
            return { valid: false, reason: 'Locked in an active trade.' };
          }
          return { valid: true };
        }
        if (active.source === 'equip') {
          if (!canUnequipSlotIntoBag(active.slot)) {
            return {
              valid: false,
              reason:
                active.slot === 'backpack'
                  ? 'Free slots (<=12) before removing your Backpack.'
                  : 'Not enough room in Backpack!',
            };
          }
          return { valid: true };
        }
        if (active.source === 'depot') {
          if (!nearDepot) {
            return { valid: false, reason: 'Visit a Vaultkeeper to withdraw items.' };
          }
          const addOz = (def.weight || 0) * active.qty;
          if (usedCap + addOz > maxCap + 0.01) {
            return { valid: false, reason: 'Too heavy! Free some Capacity first.' };
          }
          if (!canFitItemsInList(character.backpack, maxBagSlots, active.itemId, active.qty)) {
            return { valid: false, reason: 'Backpack is full!' };
          }
          return { valid: true };
        }
        if (active.source === 'shop') {
          const cost = def.price * active.qty;
          if (character.gold < cost) {
            return { valid: false, reason: `Not enough gold (need ${cost} gp).` };
          }
          const addOz = (def.weight || 0) * active.qty;
          if (usedCap + addOz > maxCap + 0.01) {
            return { valid: false, reason: 'Too heavy for your Capacity!' };
          }
          if (!canFitItemsInList(character.backpack, maxBagSlots, active.itemId, active.qty)) {
            return { valid: false, reason: 'Backpack is full!' };
          }
          return { valid: true };
        }
        if (active.source === 'corpse' || active.source === 'ground_bag') {
          const addOz = (def.weight || 0) * active.qty;
          if (usedCap + addOz > maxCap + 0.01) {
            return { valid: false, reason: 'Too heavy! Free some Capacity first.' };
          }
          if (!canFitItemsInList(character.backpack, maxBagSlots, active.itemId, active.qty)) {
            return { valid: false, reason: 'Backpack is full!' };
          }
          return { valid: true };
        }
        return { valid: false, reason: 'Drag hotbar items off-bar to unassign.' };
      }

      if (target.kind === 'ground' || target.kind === 'world') {
        if (active.source === 'hotbar') {
          return { valid: true };
        }
        if (active.source === 'ground_bag') {
          if (target.kind === 'world' && worldTileValid && !worldTileValid.valid) {
            return { valid: false, reason: worldTileValid.reason };
          }
          return { valid: true };
        }
        if (active.source !== 'bag' && active.source !== 'equip') {
          return { valid: false };
        }
        if (def.droppable === false) {
          return { valid: false, reason: `${def.name} cannot be dropped.` };
        }
        if (active.source === 'bag' && lockedTradeUid === active.uid) {
          return { valid: false, reason: 'Cannot drop an item locked in an active trade.' };
        }
        if (
          active.source === 'equip' &&
          active.slot === 'backpack' &&
          character.backpack.length > 12
        ) {
          return {
            valid: false,
            reason: 'Store or drop items (<=12 slots) before dropping your Backpack.',
          };
        }
        if (target.kind === 'world' && worldTileValid && !worldTileValid.valid) {
          return { valid: false, reason: worldTileValid.reason };
        }
        return { valid: true };
      }

      if (target.kind === 'houseChest') {
        if (active.source === 'bag' && lockedTradeUid === active.uid) {
          return { valid: false, reason: 'Cannot store an item locked in trade.' };
        }
        if (active.source === 'bag' || active.source === 'ground_bag') {
          return { valid: true };
        }
        return { valid: false, reason: 'Drag from Backpack or ground to store in House Chest.' };
      }

      if (target.kind === 'depotVault' || target.kind === 'depotCell') {
        if (!nearDepot) {
          return { valid: false, reason: 'Move closer to a Vaultkeeper to access Depot.' };
        }
        if (active.source === 'depot') {
          return target.kind === 'depotCell'
            ? { valid: true }
            : { valid: true, isNeutral: true };
        }
        if (active.source === 'bag') {
          if (lockedTradeUid === active.uid) {
            return { valid: false, reason: 'Cannot store an item locked in trade.' };
          }
          if (!canFitItemsInList(character.depot || [], 40, active.itemId, active.qty)) {
            return { valid: false, reason: 'Vault Locker is full (40 stacks max)!' };
          }
          return { valid: true };
        }
        return { valid: false, reason: 'Move item to Backpack before storing in Depot.' };
      }

      if (target.kind === 'shop') {
        if (active.source === 'shop') return { valid: true, isNeutral: true };
        if (active.source !== 'bag' && active.source !== 'equip') {
          return { valid: false, reason: 'Move item to Backpack before selling.' };
        }
        if (active.source === 'bag' && lockedTradeUid === active.uid) {
          return { valid: false, reason: 'Cannot sell an item locked in trade.' };
        }
        if (
          active.source === 'equip' &&
          active.slot === 'backpack' &&
          character.backpack.length > 0
        ) {
          return { valid: false, reason: 'Empty your backpack before selling it.' };
        }
        const sellCheck = canSellInventoryItem(def);
        if (!sellCheck.allowed) {
          return { valid: false, reason: sellCheck.reason || `${def.name} cannot be sold.` };
        }
        return { valid: true };
      }

      if (target.kind === 'trade') {
        if (!trade) return { valid: false, reason: 'No active trade session.' };
        if (active.source !== 'bag') {
          return { valid: false, reason: 'Move item to Backpack first to offer in trade.' };
        }
        if (def.tradeable === false) {
          return { valid: false, reason: `${def.name} cannot be traded.` };
        }
        return { valid: true };
      }

      if (target.kind === 'hotbarSlot') {
        if (active.source === 'hotbar') return { valid: true };
        if (active.source !== 'bag') {
          return { valid: false, reason: 'Drag usable items from your Backpack to assign.' };
        }
        if (!isHotbarAssignableItem(def)) {
          return {
            valid: false,
            reason: 'Only potions, food, or tools can be assigned to the Quick Hotbar.',
          };
        }
        return { valid: true };
      }

      return { valid: false };
    },
    [
      character,
      lockedTradeUid,
      nearDepot,
      usedCap,
      maxCap,
      maxBagSlots,
      trade,
      canUnequipSlotIntoBag,
      worldTileValid,
    ]
  );

  const resolveHoverTargetFromPoint = useCallback(
    (clientX: number, clientY: number): UniversalHoverTarget => {
      if (typeof document === 'undefined') return null;
      const hit = document.elementFromPoint(clientX, clientY) as HTMLElement | null;
      if (!hit) return { kind: 'world' };

      const dropEl = hit.closest(
        '[data-drop-hotbar-slot],[data-drop-ground],[data-drop-slot],[data-drop-cell],[data-drop-backpack],[data-drop-depot-uid],[data-drop-depot-vault],[data-drop-trade-offer],[data-drop-shop],[data-drop-house-chest]'
      ) as HTMLElement | null;

      if (dropEl) {
        if (dropEl.dataset.dropHotbarSlot !== undefined) {
          return { kind: 'hotbarSlot', slotIndex: Number(dropEl.dataset.dropHotbarSlot) };
        }
        if (dropEl.dataset.dropHouseChest) {
          return { kind: 'houseChest', houseId: dropEl.dataset.dropHouseChest };
        }
        if (dropEl.dataset.dropGround) {
          return { kind: 'ground' };
        }
        if (dropEl.dataset.dropSlot) {
          return { kind: 'equip', slot: dropEl.dataset.dropSlot as EquipSlot };
        }
        if (dropEl.dataset.dropCell !== undefined) {
          const idx = Number(dropEl.dataset.dropCell);
          const origIdx =
            dropEl.dataset.dropOrigIdx !== undefined ? Number(dropEl.dataset.dropOrigIdx) : idx;
          const toUid = dropEl.dataset.dropUid || undefined;
          return { kind: 'bagCell', index: idx, origIdx, toUid };
        }
        if (dropEl.dataset.dropBackpack) {
          return { kind: 'backpackArea' };
        }
        if (dropEl.dataset.dropDepotUid !== undefined) {
          return {
            kind: 'depotCell',
            uid: dropEl.dataset.dropDepotUid,
            index: Number(dropEl.dataset.dropDepotIdx ?? 0),
          };
        }
        if (dropEl.dataset.dropDepotVault) {
          return { kind: 'depotVault' };
        }
        if (dropEl.dataset.dropTradeOffer) {
          return { kind: 'trade' };
        }
        if (dropEl.dataset.dropShop) {
          return { kind: 'shop' };
        }
      }

      // Check if released over any HUD window / panel / modal (not valid drop unless it matched above)
      const insideUi = hit.closest(
        '.er-hud-panel, [data-hud-id], [role="dialog"], [data-testid="corpse-loot-modal"], [data-ui-interactive="1"]'
      );
      if (!insideUi) {
        return { kind: 'world' };
      }

      return null;
    },
    []
  );

  const finishDrag = useCallback(() => {
    dragItemRef.current = null;
    hoverTargetRef.current = null;
    isTouchDraggingRef.current = false;
    setDragItem(null);
    setHoverTarget(null);
    setWorldTileValid(null);
    setGhostPos(null);
    setIsTouchDragging(false);
    callbacksRef.current.onUpdateWorldDropHighlight?.(null);
  }, [callbacksRef]);

  const commitDropOnTarget = useCallback(
    (target: Exclude<UniversalHoverTarget, null>, clientX?: number, clientY?: number) => {
      const active = dragItemRef.current;
      if (!active) return;

      const evalRes = evaluateDrop(active, target);
      if (!evalRes.valid) {
        soundEngine.playError();
        if (evalRes.reason) showDragNotice(evalRes.reason);
        if (typeof clientX === 'number' && typeof clientY === 'number') {
          triggerSnapBack(active.itemId, clientX, clientY);
        }
        finishDrag();
        return;
      }
      if (evalRes.isNeutral) {
        finishDrag();
        return;
      }
      if (target.kind === 'hotbarSlot' || target.kind === 'bagCell' || target.kind === 'backpackArea' || target.kind === 'trade' || target.kind === 'depotVault' || target.kind === 'depotCell') {
        soundEngine.playConfirmThump();
      }

      const cbs = callbacksRef.current;

      if (target.kind === 'equip' && active.source === 'bag') {
        cbs.onEquipItem(active.uid, target.slot);
      } else if (target.kind === 'equip' && active.source === 'ground_bag') {
        cbs.onLootEquipBag(active.bagId, target.slot);
      } else if (target.kind === 'bagCell' || target.kind === 'backpackArea') {
        if (active.source === 'bag' && target.kind === 'bagCell') {
          if (target.toUid && target.toUid !== active.uid) {
            cbs.onMoveBackpackSlot(active.uid, target.toUid, target.origIdx);
          } else if (!target.toUid) {
            cbs.onMoveBackpackSlot(active.uid, undefined, Math.min(target.origIdx, maxBagSlots - 1));
          }
        } else if (active.source === 'equip') {
          cbs.onUnequipSlot(active.slot);
        } else if (active.source === 'depot') {
          cbs.onDepotWithdraw(active.uid, active.qty);
        } else if (active.source === 'shop') {
          cbs.onShopBuy(active.itemId, active.qty);
        } else if (active.source === 'corpse') {
          cbs.onCorpseTakeItem(active.bagId, active.index);
        } else if (active.source === 'ground_bag') {
          cbs.onLootPickupBag(active.bagId);
        }
      } else if (target.kind === 'ground' || target.kind === 'world') {
        if (active.source === 'hotbar') {
          cbs.onClearHotbarSlot(active.slotIndex);
        } else if (active.source === 'ground_bag') {
          if (typeof clientX === 'number' && typeof clientY === 'number' && cbs.onResolveWorldTile && cbs.onLootMoveBag) {
            const tile = cbs.onResolveWorldTile(clientX, clientY, active.bagId);
            if (tile && tile.valid) {
              soundEngine.playConfirmThump();
              cbs.onLootMoveBag(active.bagId, tile.x, tile.z);
            } else if (tile && !tile.valid) {
              soundEngine.playError();
              if (tile.reason) showDragNotice(tile.reason);
              triggerSnapBack(active.itemId, clientX, clientY);
            }
          }
        } else if (active.source === 'bag') {
          const tile =
            target.kind === 'world' &&
            typeof clientX === 'number' &&
            typeof clientY === 'number' &&
            cbs.onResolveWorldTile
              ? cbs.onResolveWorldTile(clientX, clientY)
              : null;
          if (tile && tile.valid && cbs.onRequestDropAtTile) {
            cbs.onRequestDropAtTile({ source: 'bag', uid: active.uid, qty: active.qty }, active.itemId, active.qty, tile.x, tile.z);
          } else {
            cbs.onRequestDrop({ source: 'bag', uid: active.uid, qty: active.qty }, active.itemId, active.qty);
          }
        } else if (active.source === 'equip') {
          const qty = active.slot === 'ammo' ? Math.max(1, character.ammoCount || 1) : 1;
          const tile =
            target.kind === 'world' &&
            typeof clientX === 'number' &&
            typeof clientY === 'number' &&
            cbs.onResolveWorldTile
              ? cbs.onResolveWorldTile(clientX, clientY)
              : null;
          if (tile && tile.valid && cbs.onRequestDropAtTile) {
            cbs.onRequestDropAtTile({ source: 'equip', slot: active.slot }, active.itemId, qty, tile.x, tile.z);
          } else {
            cbs.onRequestDrop({ source: 'equip', slot: active.slot }, active.itemId, qty);
          }
        }
      } else if (target.kind === 'houseChest') {
        if (active.source === 'bag') {
          soundEngine.playConfirmThump();
          cbs.onHouseChestDeposit?.(target.houseId, 'bag', active.uid, active.itemId, active.qty);
        } else if (active.source === 'ground_bag') {
          soundEngine.playConfirmThump();
          cbs.onHouseChestDeposit?.(target.houseId, 'ground_bag', active.bagId, active.itemId, active.qty);
        }
      } else if (target.kind === 'depotVault' || target.kind === 'depotCell') {
        if (active.source === 'bag') {
          cbs.onDepotDeposit(active.uid, active.qty);
        } else if (active.source === 'depot' && target.kind === 'depotCell' && target.uid !== active.uid) {
          cbs.onMoveDepotSlot(active.uid, target.uid, target.index);
        }
      } else if (target.kind === 'shop') {
        if (active.source === 'bag') {
          cbs.onRequestSell('bag', active.uid, undefined, active.itemId, 1);
        } else if (active.source === 'equip') {
          cbs.onRequestSell('equip', '', active.slot, active.itemId, 1);
        }
      } else if (target.kind === 'trade' && active.source === 'bag') {
        cbs.onTradeOfferItem(active.uid, active.qty);
      } else if (target.kind === 'hotbarSlot') {
        if (active.source === 'bag') {
          cbs.onAssignHotbarSlot(target.slotIndex, active.itemId);
        } else if (active.source === 'hotbar' && active.slotIndex !== target.slotIndex) {
          cbs.onSwapHotbarSlots(active.slotIndex, target.slotIndex);
        }
      }

      finishDrag();
    },
    [callbacksRef, character.ammoCount, evaluateDrop, finishDrag, maxBagSlots, showDragNotice, triggerSnapBack]
  );

  const lastHoverCueRef = useRef<string>('');

  const updateHoverTargetFromPoint = useCallback(
    (clientX: number, clientY: number): UniversalHoverTarget => {
      const next = resolveHoverTargetFromPoint(clientX, clientY);
      const prev = hoverTargetRef.current;
      hoverTargetRef.current = next;
      setHoverTarget(next);
      const active = dragItemRef.current;
      if (active && next && next.kind === 'world' && callbacksRef.current.onResolveWorldTile) {
        const srcBagId = active.source === 'ground_bag' ? active.bagId : undefined;
        const tile = callbacksRef.current.onResolveWorldTile(clientX, clientY, srcBagId);
        callbacksRef.current.onUpdateWorldDropHighlight?.(tile);
        setWorldTileValid(tile ? { valid: tile.valid, reason: tile.reason } : null);
      } else {
        callbacksRef.current.onUpdateWorldDropHighlight?.(null);
        setWorldTileValid(null);
      }
      if (active && next && next.kind !== 'world') {
        const nextKey = JSON.stringify(next);
        if (nextKey !== lastHoverCueRef.current) {
          lastHoverCueRef.current = nextKey;
          const ev = evaluateDrop(active, next);
          if (ev.valid && !ev.isNeutral && prev !== next) {
            soundEngine.playUiClick();
          }
        }
      } else {
        lastHoverCueRef.current = '';
      }
      return next;
    },
    [callbacksRef, evaluateDrop, resolveHoverTargetFromPoint]
  );

  const commitDropAtPoint = useCallback(
    (clientX: number, clientY: number) => {
      const active = dragItemRef.current;
      if (!active) return;
      const target = resolveHoverTargetFromPoint(clientX, clientY);
      if (target) {
        commitDropOnTarget(target, clientX, clientY);
      } else {
        // Released inside UI panel that isn't a drop zone: unassign hotbar if hotbar drag, else snap-back
        if (active.source === 'hotbar') {
          soundEngine.playUiClick();
          callbacksRef.current.onClearHotbarSlot(active.slotIndex);
        } else {
          soundEngine.playError();
          triggerSnapBack(active.itemId, clientX, clientY);
        }
        finishDrag();
      }
    },
    [callbacksRef, commitDropOnTarget, finishDrag, resolveHoverTargetFromPoint, triggerSnapBack]
  );

  const beginMouseDrag = useCallback((e: React.DragEvent, item: UniversalDragItem) => {
    e.stopPropagation();
    soundEngine.playUiClick();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    originCenterRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    dragItemRef.current = item;
    isTouchDraggingRef.current = false;
    setDragItem(item);
    setIsTouchDragging(false);
    setGhostPos({ x: e.clientX || originCenterRef.current.x, y: e.clientY || originCenterRef.current.y });
    try {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', item.itemId);
      const blank = getBlankDragCanvas();
      if (blank && typeof e.dataTransfer.setDragImage === 'function') {
        e.dataTransfer.setDragImage(blank, 0, 0);
      }
    } catch {
      // ignore synthetic test DragEvents without dataTransfer
    }
  }, []);

  const endMouseDrag = useCallback(() => {
    lastHoverCueRef.current = '';
    finishDrag();
  }, [finishDrag]);

  const clearTouchPress = () => {
    if (touchPressTimerRef.current !== null) {
      window.clearTimeout(touchPressTimerRef.current);
      touchPressTimerRef.current = null;
    }
  };

  const startTouchDrag = useCallback((e: React.TouchEvent, item: UniversalDragItem) => {
    const t = e.touches[0];
    if (!t) return;
    clearTouchPress();
    isTouchDraggingRef.current = false;
    touchStartPosRef.current = { x: t.clientX, y: t.clientY };
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    originCenterRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    touchPressTimerRef.current = window.setTimeout(() => {
      isTouchDraggingRef.current = true;
      suppressNextClickRef.current = true;
      dragItemRef.current = item;
      setDragItem(item);
      setIsTouchDragging(true);
      setGhostPos({ x: t.clientX, y: t.clientY });
      soundEngine.playUiClick();
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(14);
        } catch {
          // ignore
        }
      }
    }, 240);
  }, []);

  const moveTouchDrag = useCallback(
    (e: React.TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      if (!isTouchDraggingRef.current) {
        const start = touchStartPosRef.current;
        if (start && Math.hypot(t.clientX - start.x, t.clientY - start.y) > 10) {
          clearTouchPress();
        }
        return;
      }
      setGhostPos({ x: t.clientX, y: t.clientY });
      updateHoverTargetFromPoint(t.clientX, t.clientY);
    },
    [updateHoverTargetFromPoint]
  );

  const endTouchDrag = useCallback(
    (e: React.TouchEvent) => {
      clearTouchPress();
      if (!isTouchDraggingRef.current) return;
      const t = e.changedTouches[0];
      if (t) {
        commitDropAtPoint(t.clientX, t.clientY);
      } else {
        finishDrag();
      }
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 280);
    },
    [commitDropAtPoint, finishDrag]
  );

  const beginExternalDrag = useCallback(
    (item: UniversalDragItem, clientX: number, clientY: number, isTouch = false) => {
      soundEngine.playUiClick();
      originCenterRef.current = { x: clientX, y: clientY };
      dragItemRef.current = item;
      isTouchDraggingRef.current = isTouch;
      setDragItem(item);
      setIsTouchDragging(isTouch);
      setGhostPos({ x: clientX, y: clientY });
      updateHoverTargetFromPoint(clientX, clientY);
    },
    [updateHoverTargetFromPoint]
  );

  const updateExternalDrag = useCallback(
    (clientX: number, clientY: number) => {
      if (!dragItemRef.current) return;
      setGhostPos({ x: clientX, y: clientY });
      updateHoverTargetFromPoint(clientX, clientY);
    },
    [updateHoverTargetFromPoint]
  );

  const endExternalDrag = useCallback(
    (clientX: number, clientY: number) => {
      if (!dragItemRef.current) return;
      commitDropAtPoint(clientX, clientY);
    },
    [commitDropAtPoint]
  );

  const consumeSuppressedClick = useCallback(() => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return true;
    }
    return false;
  }, []);

  // Prevent scroll during active touch drag
  useEffect(() => {
    if (!isTouchDragging) return;
    const preventScroll = (ev: TouchEvent) => {
      if (isTouchDraggingRef.current) ev.preventDefault();
    };
    document.addEventListener('touchmove', preventScroll, { passive: false });
    return () => document.removeEventListener('touchmove', preventScroll);
  }, [isTouchDragging]);

  // Global mouse HTML5 drag tracking so cursor-follow ghost + dropping on 3D world canvas works anywhere
  useEffect(() => {
    if (!dragItem || isTouchDragging) return;
    const onDocDragOver = (ev: DragEvent) => {
      if (!dragItemRef.current) return;
      ev.preventDefault();
      if (ev.clientX !== 0 || ev.clientY !== 0) {
        setGhostPos({ x: ev.clientX, y: ev.clientY });
        updateHoverTargetFromPoint(ev.clientX, ev.clientY);
      }
    };
    const onDocDrop = (ev: DragEvent) => {
      if (!dragItemRef.current) return;
      ev.preventDefault();
      commitDropAtPoint(ev.clientX, ev.clientY);
    };
    document.addEventListener('dragover', onDocDragOver);
    document.addEventListener('drop', onDocDrop);
    return () => {
      document.removeEventListener('dragover', onDocDragOver);
      document.removeEventListener('drop', onDocDrop);
    };
  }, [dragItem, isTouchDragging, commitDropAtPoint, updateHoverTargetFromPoint]);

  useEffect(() => {
    return () => {
      clearTouchPress();
      if (snapBackTimerRef.current !== null) window.clearTimeout(snapBackTimerRef.current);
      if (dragNoticeTimerRef.current !== null) window.clearTimeout(dragNoticeTimerRef.current);
    };
  }, []);

  const isLifted = useCallback(
    (
      matcher:
        | { source: 'bag'; uid: string }
        | { source: 'equip'; slot: EquipSlot }
        | { source: 'depot'; uid: string }
        | { source: 'shop'; itemId: string }
        | { source: 'hotbar'; slotIndex: number }
        | { source: 'corpse'; bagId: string; index: number }
        | { source: 'ground_bag'; bagId: string }
    ): boolean => {
      if (!dragItem || dragItem.source !== matcher.source) return false;
      switch (matcher.source) {
        case 'bag':
          return dragItem.source === 'bag' && dragItem.uid === matcher.uid;
        case 'equip':
          return dragItem.source === 'equip' && dragItem.slot === matcher.slot;
        case 'depot':
          return dragItem.source === 'depot' && dragItem.uid === matcher.uid;
        case 'shop':
          return dragItem.source === 'shop' && dragItem.itemId === matcher.itemId;
        case 'hotbar':
          return dragItem.source === 'hotbar' && dragItem.slotIndex === matcher.slotIndex;
        case 'corpse':
          return (
            dragItem.source === 'corpse' &&
            dragItem.bagId === matcher.bagId &&
            dragItem.index === matcher.index
          );
        case 'ground_bag':
          return dragItem.source === 'ground_bag' && dragItem.bagId === matcher.bagId;
      }
    },
    [dragItem]
  );

  const hoverEval = useMemo(
    () => evaluateDrop(dragItem, hoverTarget),
    [dragItem, hoverTarget, evaluateDrop]
  );

  const ctxValue = useMemo<UniversalDragContextValue>(
    () => ({
      dragItem,
      hoverTarget,
      hoverValid: hoverEval.valid,
      isTouchDragging,
      isLifted,
      showDragNotice,
      beginMouseDrag,
      endMouseDrag,
      startTouchDrag,
      moveTouchDrag,
      endTouchDrag,
      beginExternalDrag,
      updateExternalDrag,
      endExternalDrag,
      consumeSuppressedClick,
      updateHoverTargetFromPoint,
      commitDropAtPoint,
      commitDropOnTarget,
      triggerSnapBack,
      canUnequipSlotIntoBag,
    }),
    [
      dragItem,
      hoverTarget,
      hoverEval.valid,
      isTouchDragging,
      isLifted,
      showDragNotice,
      beginMouseDrag,
      endMouseDrag,
      startTouchDrag,
      moveTouchDrag,
      endTouchDrag,
      beginExternalDrag,
      updateExternalDrag,
      endExternalDrag,
      consumeSuppressedClick,
      updateHoverTargetFromPoint,
      commitDropAtPoint,
      commitDropOnTarget,
      triggerSnapBack,
      canUnequipSlotIntoBag,
    ]
  );

  const ghostQty =
    dragItem && 'qty' in dragItem && typeof dragItem.qty === 'number' ? dragItem.qty : 1;
  const ghostDef = dragItem ? ITEMS[dragItem.itemId] : undefined;

  return (
    <UniversalDragContext.Provider value={ctxValue}>
      {children}

      {/* Floating Custom Drag Ghost (Touch offset above finger so thumb never obscures icon; cursor-follow on Desktop) */}
      {dragItem && ghostPos && (() => {
        const isInvalid = Boolean(hoverTarget && !hoverEval.valid);
        const isValid = Boolean(hoverTarget && hoverEval.valid && !hoverEval.isNeutral);
        const offsetX = isTouchDragging ? 28 : 22;
        const offsetY = isTouchDragging ? 58 : 30;
        const actionBadge =
          hoverTarget?.kind === 'world' || hoverTarget?.kind === 'ground'
            ? dragItem.source === 'hotbar'
              ? 'Remove'
              : dragItem.source === 'ground_bag'
              ? 'Move'
              : hoverTarget?.kind === 'world'
              ? 'Place'
              : 'Drop'
            : hoverTarget?.kind === 'houseChest' && isValid
            ? 'Chest'
            : hoverTarget?.kind === 'shop' && isValid
            ? 'Sell'
            : hoverTarget?.kind === 'depotVault' || hoverTarget?.kind === 'depotCell'
            ? isValid && dragItem.source === 'bag'
              ? 'Store'
              : null
            : hoverTarget?.kind === 'trade' && isValid
            ? 'Offer'
            : hoverTarget?.kind === 'hotbarSlot' && isValid
            ? 'Bind'
            : (hoverTarget?.kind === 'bagCell' || hoverTarget?.kind === 'backpackArea') &&
              (dragItem.source === 'shop' || dragItem.source === 'depot' || dragItem.source === 'corpse' || dragItem.source === 'ground_bag') &&
              isValid
            ? dragItem.source === 'shop'
              ? 'Buy'
              : 'Take'
            : null;

        return (
          <div
            data-testid="universal-drag-ghost"
            style={{
              left: Math.max(4, Math.min((typeof window !== 'undefined' ? window.innerWidth : 1200) - 58, ghostPos.x - offsetX)),
              top: Math.max(4, Math.min((typeof window !== 'undefined' ? window.innerHeight : 800) - 58, ghostPos.y - offsetY)),
            }}
            className={`pointer-events-none fixed z-[145] flex h-[54px] w-[54px] items-center justify-center rounded-xl border-2 shadow-[0_12px_28px_rgba(0,0,0,0.85)] transition-transform scale-105 ${
              isInvalid
                ? 'border-red-400 bg-red-950/92'
                : isValid
                ? 'border-emerald-400 bg-emerald-950/92 ring-2 ring-emerald-400/50'
                : 'border-[#f6d365] bg-[#121a2a]/94'
            }`}
          >
            <ItemIcon itemId={dragItem.itemId} size={36} />
            {ghostQty > 1 && (
              <span className="absolute bottom-0.5 right-1 rounded bg-black/85 px-1 font-mono-num text-[9px] font-bold text-amber-200 leading-tight">
                {ghostQty}
              </span>
            )}
            {actionBadge && (
              <span className="absolute -bottom-3 left-1/2 -translate-x-1/2 rounded bg-emerald-500 px-1.5 py-px text-[8.5px] font-extrabold uppercase text-[#051810] shadow whitespace-nowrap">
                {actionBadge}
              </span>
            )}
            {!actionBadge && ghostDef && isValid && (
              <span
                className="pointer-events-none absolute inset-0 rounded-xl opacity-20"
                style={{ backgroundColor: RARITY_COLORS[ghostDef.rarity] }}
              />
            )}
            {isInvalid && (
              <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-red-300 bg-red-900 text-red-100 shadow">
                <Lock className="h-3 w-3" />
              </span>
            )}
          </div>
        );
      })()}

      {/* Invalid Drop Snap-Back Animation Ghost */}
      {snapBackGhost && (
        <div
          style={{
            left: snapBackGhost.fromX - 24,
            top: snapBackGhost.fromY - 24,
            transform:
              snapBackGhost.phase === 'anim'
                ? `translate(${snapBackGhost.toX - snapBackGhost.fromX}px, ${snapBackGhost.toY - snapBackGhost.fromY}px) scale(0.82)`
                : 'translate(0px, 0px) scale(1)',
            opacity: snapBackGhost.phase === 'anim' ? 0.3 : 0.95,
            transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease-out',
          }}
          className="pointer-events-none fixed z-[145] flex h-12 w-12 items-center justify-center rounded-xl border-2 border-red-400 bg-red-950/85 shadow-2xl"
        >
          <ItemIcon itemId={snapBackGhost.itemId} size={32} />
        </div>
      )}

      {/* Brief Non-Blocking Drag Rejection Notice */}
      {dragNotice && (
        <div
          key={dragNotice.key}
          data-testid="drag-rejection-notice"
          className="pointer-events-none fixed bottom-20 left-1/2 z-[150] -translate-x-1/2 flex items-center gap-2 rounded-xl border border-red-500/75 bg-red-950/95 px-3.5 py-2 text-xs font-semibold text-red-100 shadow-2xl"
        >
          <Lock className="h-3.5 w-3.5 text-red-300 shrink-0" />
          <span>{dragNotice.text}</span>
        </div>
      )}
    </UniversalDragContext.Provider>
  );
};
