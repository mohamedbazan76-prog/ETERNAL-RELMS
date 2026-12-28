import {
  ITEMS,
  canEquipItem,
  computeCarriedWeight,
  getItemMaxStack,
  getMaxBackpackSlots,
  getMaxCapacity,
  type BackpackSlot,
  type CharacterData,
  type EquipSlot,
} from './gameData.ts';

export const VALID_EQUIP_SLOTS: EquipSlot[] = [
  'head',
  'armor',
  'legs',
  'boots',
  'weapon',
  'shield',
  'amulet',
  'ring',
  'backpack',
  'ammo',
];

export type IdGenFn = (prefix: string) => string;

export interface InventoryOpResult {
  changed: boolean;
  messages: string[];
}

export function canFitItemsInList(
  list: BackpackSlot[],
  maxSlots: number,
  itemId: string,
  qty: number
): boolean {
  const def = ITEMS[itemId];
  if (!def || qty <= 0) return false;
  const maxStack = getItemMaxStack(def);
  let remaining = qty;
  if (def.stackable) {
    for (const s of list) {
      if (s.itemId === itemId && s.qty < maxStack) {
        const room = maxStack - s.qty;
        remaining -= Math.min(room, remaining);
        if (remaining <= 0) return true;
      }
    }
  }
  const neededSlots = def.stackable ? Math.ceil(remaining / maxStack) : remaining;
  return list.length + neededSlots <= maxSlots;
}

export function addItemToList(
  list: BackpackSlot[],
  maxSlots: number,
  itemId: string,
  qty: number,
  genId: IdGenFn,
  preserveUid?: string
): boolean {
  const def = ITEMS[itemId];
  if (!def || qty <= 0) return false;
  if (!canFitItemsInList(list, maxSlots, itemId, qty)) return false;

  const maxStack = getItemMaxStack(def);
  let remaining = qty;
  if (def.stackable) {
    for (const s of list) {
      if (s.itemId === itemId && s.qty < maxStack) {
        const add = Math.min(maxStack - s.qty, remaining);
        s.qty += add;
        remaining -= add;
        if (remaining <= 0) return true;
      }
    }
    while (remaining > 0) {
      const chunk = Math.min(maxStack, remaining);
      const uid =
        preserveUid && !list.some((x) => x.uid === preserveUid)
          ? preserveUid
          : genId('inst');
      list.push({ uid, itemId, qty: chunk });
      remaining -= chunk;
    }
    return true;
  }

  for (let i = 0; i < remaining; i++) {
    const uid =
      i === 0 && preserveUid && !list.some((x) => x.uid === preserveUid)
        ? preserveUid
        : genId('inst');
    list.push({ uid, itemId, qty: 1 });
  }
  return true;
}

export function moveBackpackSlot(
  char: Pick<CharacterData, 'backpack' | 'equipment'>,
  opts: {
    fromUid: string;
    toUid?: string;
    toIndex?: number;
    isTradeLocked?: (uid: string) => boolean;
  }
): InventoryOpResult {
  const { fromUid, toUid, toIndex, isTradeLocked } = opts;
  if (!fromUid) return { changed: false, messages: [] };
  if (isTradeLocked?.(fromUid) || (toUid && isTradeLocked?.(toUid))) {
    return { changed: false, messages: ['Cannot move items locked in an active trade.'] };
  }

  const fromIdx = char.backpack.findIndex((s) => s.uid === fromUid);
  if (fromIdx === -1) return { changed: false, messages: [] };

  const maxSlots = getMaxBackpackSlots(char);
  const targetByUid = toUid ? char.backpack.findIndex((s) => s.uid === toUid) : -1;

  if (toUid) {
    if (targetByUid === -1 || targetByUid === fromIdx) {
      return { changed: false, messages: [] };
    }
    const fromSlot = char.backpack[fromIdx];
    const toSlot = char.backpack[targetByUid];
    const def = ITEMS[fromSlot.itemId];
    if (def?.stackable && fromSlot.itemId === toSlot.itemId) {
      const maxStack = getItemMaxStack(def);
      const room = maxStack - toSlot.qty;
      if (room > 0) {
        const moved = Math.min(room, fromSlot.qty);
        toSlot.qty += moved;
        fromSlot.qty -= moved;
        if (fromSlot.qty <= 0) {
          char.backpack.splice(fromIdx, 1);
        }
        return { changed: true, messages: [] };
      }
    }
    char.backpack[fromIdx] = toSlot;
    char.backpack[targetByUid] = fromSlot;
    return { changed: true, messages: [] };
  }

  if (toIndex === undefined || !Number.isFinite(toIndex)) {
    return { changed: false, messages: [] };
  }

  const rawIdx = Math.floor(toIndex);
  if (rawIdx < 0 || rawIdx >= maxSlots) {
    return { changed: false, messages: [] };
  }

  // Dropping onto an empty trailing grid slot moves item to end of backpack
  if (rawIdx >= char.backpack.length) {
    if (fromIdx === char.backpack.length - 1) {
      return { changed: false, messages: [] };
    }
    const [movedSlot] = char.backpack.splice(fromIdx, 1);
    char.backpack.push(movedSlot);
    return { changed: true, messages: [] };
  }

  if (rawIdx === fromIdx) return { changed: false, messages: [] };

  const fromSlot = char.backpack[fromIdx];
  const toSlot = char.backpack[rawIdx];
  const def = ITEMS[fromSlot.itemId];
  if (def?.stackable && fromSlot.itemId === toSlot.itemId) {
    const maxStack = getItemMaxStack(def);
    const room = maxStack - toSlot.qty;
    if (room > 0) {
      const moved = Math.min(room, fromSlot.qty);
      toSlot.qty += moved;
      fromSlot.qty -= moved;
      if (fromSlot.qty <= 0) {
        char.backpack.splice(fromIdx, 1);
      }
      return { changed: true, messages: [] };
    }
  }
  char.backpack[fromIdx] = toSlot;
  char.backpack[rawIdx] = fromSlot;
  return { changed: true, messages: [] };
}

export function isHotbarAssignableItem(
  def: Pick<import('./gameData.ts').ItemDef, 'id' | 'category' | 'subType' | 'slot' | 'healHp' | 'healMp' | 'feedDurationSec'> | null | undefined
): boolean {
  if (!def) return false;
  if (def.slot) return false;
  if (def.category === 'potion' || def.category === 'tool') return true;
  if (def.subType === 'consumable') return true;
  if ((def.healHp ?? 0) > 0 || (def.healMp ?? 0) > 0) return true;
  if ((def.feedDurationSec ?? 0) > 0) return true;
  return false;
}

export function moveDepotSlot(
  char: Pick<CharacterData, 'depot'>,
  opts: {
    fromUid: string;
    toUid?: string;
    toIndex?: number;
  }
): InventoryOpResult {
  if (!Array.isArray(char.depot)) return { changed: false, messages: [] };
  const { fromUid, toUid, toIndex } = opts;
  if (!fromUid) return { changed: false, messages: [] };

  const fromIdx = char.depot.findIndex((s) => s.uid === fromUid);
  if (fromIdx === -1) return { changed: false, messages: [] };

  const maxSlots = 40;
  const targetByUid = toUid ? char.depot.findIndex((s) => s.uid === toUid) : -1;

  if (toUid) {
    if (targetByUid === -1 || targetByUid === fromIdx) {
      return { changed: false, messages: [] };
    }
    const fromSlot = char.depot[fromIdx];
    const toSlot = char.depot[targetByUid];
    const def = ITEMS[fromSlot.itemId];
    if (def?.stackable && fromSlot.itemId === toSlot.itemId) {
      const maxStack = getItemMaxStack(def);
      const room = maxStack - toSlot.qty;
      if (room > 0) {
        const moved = Math.min(room, fromSlot.qty);
        toSlot.qty += moved;
        fromSlot.qty -= moved;
        if (fromSlot.qty <= 0) {
          char.depot.splice(fromIdx, 1);
        }
        return { changed: true, messages: [] };
      }
    }
    char.depot[fromIdx] = toSlot;
    char.depot[targetByUid] = fromSlot;
    return { changed: true, messages: [] };
  }

  if (toIndex === undefined || !Number.isFinite(toIndex)) {
    return { changed: false, messages: [] };
  }
  const rawIdx = Math.floor(toIndex);
  if (rawIdx < 0 || rawIdx >= maxSlots) {
    return { changed: false, messages: [] };
  }
  if (rawIdx >= char.depot.length) {
    if (fromIdx === char.depot.length - 1) return { changed: false, messages: [] };
    const [movedSlot] = char.depot.splice(fromIdx, 1);
    char.depot.push(movedSlot);
    return { changed: true, messages: [] };
  }
  if (rawIdx === fromIdx) return { changed: false, messages: [] };

  const fromSlot = char.depot[fromIdx];
  const toSlot = char.depot[rawIdx];
  const def = ITEMS[fromSlot.itemId];
  if (def?.stackable && fromSlot.itemId === toSlot.itemId) {
    const maxStack = getItemMaxStack(def);
    const room = maxStack - toSlot.qty;
    if (room > 0) {
      const moved = Math.min(room, fromSlot.qty);
      toSlot.qty += moved;
      fromSlot.qty -= moved;
      if (fromSlot.qty <= 0) {
        char.depot.splice(fromIdx, 1);
      }
      return { changed: true, messages: [] };
    }
  }
  char.depot[fromIdx] = toSlot;
  char.depot[rawIdx] = fromSlot;
  return { changed: true, messages: [] };
}

export function splitBackpackStack(
  char: Pick<CharacterData, 'backpack' | 'equipment'>,
  opts: {
    uid: string;
    qty?: number;
    genId: IdGenFn;
    isTradeLocked?: (uid: string) => boolean;
  }
): InventoryOpResult {
  const { uid, qty, genId, isTradeLocked } = opts;
  if (!uid) return { changed: false, messages: [] };
  if (isTradeLocked?.(uid)) {
    return { changed: false, messages: ['Cannot split an item locked in an active trade.'] };
  }
  const idx = char.backpack.findIndex((s) => s.uid === uid);
  if (idx === -1) return { changed: false, messages: [] };
  const slot = char.backpack[idx];
  const def = ITEMS[slot.itemId];
  if (!def || !def.stackable || slot.qty < 2) {
    return { changed: false, messages: ['Need at least 2 stacked items to split.'] };
  }
  const maxSlots = getMaxBackpackSlots(char);
  if (char.backpack.length >= maxSlots) {
    return { changed: false, messages: [`Backpack is full (${maxSlots} slots).`] };
  }
  const reqQty = Math.floor(Number(qty));
  const splitQty =
    Number.isFinite(reqQty) && reqQty >= 1 && reqQty < slot.qty
      ? reqQty
      : Math.floor(slot.qty / 2);
  if (splitQty < 1 || splitQty >= slot.qty) {
    return { changed: false, messages: [] };
  }
  slot.qty -= splitQty;
  char.backpack.splice(idx + 1, 0, {
    uid: genId('inst'),
    itemId: slot.itemId,
    qty: splitQty,
  });
  return { changed: true, messages: [`Split ${splitQty}x ${def.name} into a separate stack.`] };
}

export function checkEquipWeightCapacity(
  char: Pick<CharacterData, 'equipment' | 'ammoCount' | 'backpack' | 'vocation' | 'level'>,
  extraOz = 0
): { ok: boolean; usedOz: number; maxOz: number; reason?: string } {
  const usedOz = computeCarriedWeight(char);
  const maxOz = getMaxCapacity(char.vocation, char.level);
  if (extraOz > 0 && usedOz + extraOz > maxOz + 0.001) {
    return {
      ok: false,
      usedOz,
      maxOz,
      reason: `Not enough capacity (${usedOz.toFixed(1)} / ${maxOz} oz).`,
    };
  }
  return { ok: true, usedOz, maxOz };
}

export function equipBackpackItem(
  char: CharacterData,
  opts: {
    backpackIdx: number;
    equipUids: Partial<Record<EquipSlot, string>>;
    genId: IdGenFn;
    targetSlot?: EquipSlot;
  }
): InventoryOpResult {
  const { backpackIdx, equipUids, genId, targetSlot: requestedSlot } = opts;
  const slot = char.backpack[backpackIdx];
  if (!slot) return { changed: false, messages: [] };
  const def = ITEMS[slot.itemId];
  if (!def || !def.slot) {
    return { changed: false, messages: [def ? `${def.name} cannot be equipped.` : 'Item cannot be equipped.'] };
  }

  if (requestedSlot && (!VALID_EQUIP_SLOTS.includes(requestedSlot) || def.slot !== requestedSlot)) {
    return {
      changed: false,
      messages: [`${def.name} cannot be equipped in the ${requestedSlot} slot.`],
    };
  }

  const check = canEquipItem(char, def);
  if (!check.ok) {
    return { changed: false, messages: [check.reason || `Cannot equip ${def.name}.`] };
  }

  const capCheck = checkEquipWeightCapacity(char, 0);
  if (!capCheck.ok) {
    return { changed: false, messages: [capCheck.reason || 'Not enough capacity.'] };
  }

  const targetSlot = def.slot;
  const prevItemId = char.equipment[targetSlot];
  const prevItemUid = equipUids[targetSlot];
  const prevAmmoCount = Math.max(1, char.ammoCount || 1);

  if (targetSlot === 'ammo' && def.stackable) {
    const maxStack = getItemMaxStack(def);
    if (prevItemId === def.id) {
      const room = maxStack - prevAmmoCount;
      if (room <= 0) {
        return {
          changed: false,
          messages: [`${def.name} stack in Ammunition slot is already full (${maxStack}).`],
        };
      }
      const moved = Math.min(room, slot.qty);
      char.ammoCount = prevAmmoCount + moved;
      slot.qty -= moved;
      if (slot.qty <= 0) char.backpack.splice(backpackIdx, 1);
      return {
        changed: true,
        messages: [`Loaded +${moved} ${def.name} (${char.ammoCount} equipped).`],
      };
    }

    const moveQty = Math.min(maxStack, slot.qty);
    const freeingSlot = slot.qty <= moveQty ? 1 : 0;
    const projectedAfter = char.backpack.length - freeingSlot;
    if (
      prevItemId &&
      !canFitItemsInList(
        char.backpack.filter((_, bIdx) => !(freeingSlot === 1 && bIdx === backpackIdx)),
        getMaxBackpackSlots(char),
        prevItemId,
        prevAmmoCount
      )
    ) {
      return {
        changed: false,
        messages: ['Not enough Backpack space to swap ammunition.'],
      };
    }
    if (projectedAfter < 0) return { changed: false, messages: [] };

    const equippedInstanceUid = slot.qty === moveQty ? slot.uid : genId('inst');
    char.equipment.ammo = def.id;
    char.ammoCount = moveQty;
    equipUids.ammo = equippedInstanceUid;
    slot.qty -= moveQty;
    if (slot.qty <= 0) char.backpack.splice(backpackIdx, 1);

    if (prevItemId) {
      addItemToList(char.backpack, getMaxBackpackSlots(char), prevItemId, prevAmmoCount, genId, prevItemUid);
    }
    return {
      changed: true,
      messages: [`Equipped ${moveQty}x ${def.name} in Ammunition slot.`],
    };
  }

  const currentWeaponId = char.equipment.weapon;
  const currentWeapon = currentWeaponId ? ITEMS[currentWeaponId] : undefined;
  const currentShieldId = char.equipment.shield;
  const currentShield = currentShieldId ? ITEMS[currentShieldId] : undefined;
  const currentShieldUid = equipUids.shield;
  const currentWeaponUid = equipUids.weapon;

  const shouldUnequipShield =
    targetSlot === 'weapon' &&
    Boolean(def.twoHanded) &&
    Boolean(currentShieldId);
  const shouldUnequipTwoHanded =
    targetSlot === 'shield' &&
    Boolean(currentWeapon?.twoHanded);

  const freeingSlot = slot.qty === 1 ? 1 : 0;
  let extraBackpackEntries = 0;
  if (
    prevItemId &&
    !(ITEMS[prevItemId]?.stackable && char.backpack.some((b) => b.itemId === prevItemId))
  ) {
    extraBackpackEntries += 1;
  }
  if (
    shouldUnequipShield &&
    currentShieldId &&
    !(ITEMS[currentShieldId]?.stackable && char.backpack.some((b) => b.itemId === currentShieldId))
  ) {
    extraBackpackEntries += 1;
  }
  if (shouldUnequipTwoHanded && currentWeaponId) {
    extraBackpackEntries += 1;
  }

  const nextMaxSlots =
    targetSlot === 'backpack'
      ? Math.max(12, Math.min(24, def.bagSlots ?? 12))
      : getMaxBackpackSlots(char);
  const projectedCount = char.backpack.length - freeingSlot + extraBackpackEntries;
  if (projectedCount > nextMaxSlots) {
    return {
      changed: false,
      messages: [
        targetSlot === 'backpack'
          ? `Free ${projectedCount - nextMaxSlots} backpack slot(s) before switching to ${def.name}.`
          : 'Not enough Backpack space to swap equipment.',
      ],
    };
  }

  const equippedInstanceUid = slot.qty === 1 ? slot.uid : genId('inst');
  char.equipment[targetSlot] = def.id;
  equipUids[targetSlot] = equippedInstanceUid;
  slot.qty -= 1;
  if (slot.qty <= 0) char.backpack.splice(backpackIdx, 1);

  const finalMaxSlots = getMaxBackpackSlots(char);
  if (prevItemId) {
    addItemToList(char.backpack, finalMaxSlots, prevItemId, 1, genId, prevItemUid);
  }
  const messages: string[] = [];
  if (shouldUnequipShield && currentShieldId) {
    delete char.equipment.shield;
    delete equipUids.shield;
    addItemToList(char.backpack, finalMaxSlots, currentShieldId, 1, genId, currentShieldUid);
    messages.push(`Unequipped ${currentShield?.name || currentShieldId} to wield ${def.name}.`);
  }
  if (shouldUnequipTwoHanded && currentWeaponId) {
    delete char.equipment.weapon;
    delete equipUids.weapon;
    addItemToList(char.backpack, finalMaxSlots, currentWeaponId, 1, genId, currentWeaponUid);
    messages.push(`Unequipped two-handed ${currentWeapon?.name || currentWeaponId} to equip ${def.name}.`);
  }
  messages.push(`Equipped ${def.name}.`);
  return { changed: true, messages };
}

export function equipGroundItem(
  char: CharacterData,
  opts: {
    item: { itemId: string; qty: number; uid?: string };
    equipUids: Partial<Record<EquipSlot, string>>;
    genId: IdGenFn;
    targetSlot?: EquipSlot;
  }
): InventoryOpResult & { consumedQty: number } {
  const { item, equipUids, genId, targetSlot: requestedSlot } = opts;
  const availableQty = Math.floor(item.qty || 0);
  if (!item.itemId || availableQty <= 0) {
    return { changed: false, consumedQty: 0, messages: [] };
  }
  const def = ITEMS[item.itemId];
  if (!def || !def.slot) {
    return {
      changed: false,
      consumedQty: 0,
      messages: [def ? `${def.name} cannot be equipped.` : 'Item cannot be equipped.'],
    };
  }

  if (requestedSlot && (!VALID_EQUIP_SLOTS.includes(requestedSlot) || def.slot !== requestedSlot)) {
    return {
      changed: false,
      consumedQty: 0,
      messages: [`${def.name} cannot be equipped in the ${requestedSlot} slot.`],
    };
  }

  const check = canEquipItem(char, def);
  if (!check.ok) {
    return { changed: false, consumedQty: 0, messages: [check.reason || `Cannot equip ${def.name}.`] };
  }

  const targetSlot = def.slot;
  const prevItemId = char.equipment[targetSlot];
  const prevItemUid = equipUids[targetSlot];
  const prevAmmoCount = Math.max(1, char.ammoCount || 1);

  if (targetSlot === 'ammo' && def.stackable) {
    const maxStack = getItemMaxStack(def);
    if (prevItemId === def.id) {
      const room = maxStack - prevAmmoCount;
      if (room <= 0) {
        return {
          changed: false,
          consumedQty: 0,
          messages: [`${def.name} stack in Ammunition slot is already full (${maxStack}).`],
        };
      }
      const moved = Math.min(room, availableQty);
      const capCheck = checkEquipWeightCapacity(char, (def.weight || 0) * moved);
      if (!capCheck.ok) {
        return {
          changed: false,
          consumedQty: 0,
          messages: [capCheck.reason || 'Not enough capacity.'],
        };
      }
      char.ammoCount = prevAmmoCount + moved;
      return {
        changed: true,
        consumedQty: moved,
        messages: [`Equipped +${moved} ${def.name} from the ground (${char.ammoCount} equipped).`],
      };
    }

    const moveQty = Math.min(maxStack, availableQty);
    const capCheck = checkEquipWeightCapacity(char, (def.weight || 0) * moveQty);
    if (!capCheck.ok) {
      return {
        changed: false,
        consumedQty: 0,
        messages: [capCheck.reason || 'Not enough capacity.'],
      };
    }
    if (
      prevItemId &&
      !canFitItemsInList(char.backpack, getMaxBackpackSlots(char), prevItemId, prevAmmoCount)
    ) {
      return {
        changed: false,
        consumedQty: 0,
        messages: ['Not enough Backpack space to swap ammunition.'],
      };
    }

    const equippedInstanceUid = availableQty === moveQty && item.uid ? item.uid : genId('inst');
    char.equipment.ammo = def.id;
    char.ammoCount = moveQty;
    equipUids.ammo = equippedInstanceUid;
    if (prevItemId) {
      addItemToList(char.backpack, getMaxBackpackSlots(char), prevItemId, prevAmmoCount, genId, prevItemUid);
    }
    return {
      changed: true,
      consumedQty: moveQty,
      messages: [`Equipped ${moveQty}x ${def.name} from the ground.`],
    };
  }

  const capCheck = checkEquipWeightCapacity(char, def.weight || 0);
  if (!capCheck.ok) {
    return {
      changed: false,
      consumedQty: 0,
      messages: [capCheck.reason || 'Not enough capacity.'],
    };
  }

  const currentWeaponId = char.equipment.weapon;
  const currentWeapon = currentWeaponId ? ITEMS[currentWeaponId] : undefined;
  const currentShieldId = char.equipment.shield;
  const currentShield = currentShieldId ? ITEMS[currentShieldId] : undefined;
  const currentShieldUid = equipUids.shield;
  const currentWeaponUid = equipUids.weapon;

  const shouldUnequipShield =
    targetSlot === 'weapon' && Boolean(def.twoHanded) && Boolean(currentShieldId);
  const shouldUnequipTwoHanded =
    targetSlot === 'shield' && Boolean(currentWeapon?.twoHanded);

  const nextMaxSlots =
    targetSlot === 'backpack'
      ? Math.max(12, Math.min(24, def.bagSlots ?? 12))
      : getMaxBackpackSlots(char);

  const simBag = char.backpack.map((s) => ({ ...s }));
  const simGen: IdGenFn = (p) => `${p}_sim_${Math.random()}`;
  if (prevItemId && !addItemToList(simBag, nextMaxSlots, prevItemId, 1, simGen, prevItemUid)) {
    return {
      changed: false,
      consumedQty: 0,
      messages: [
        targetSlot === 'backpack'
          ? `Free backpack slots before equipping ${def.name}.`
          : 'Not enough Backpack space to swap equipment.',
      ],
    };
  }
  if (
    shouldUnequipShield &&
    currentShieldId &&
    !addItemToList(simBag, nextMaxSlots, currentShieldId, 1, simGen, currentShieldUid)
  ) {
    return {
      changed: false,
      consumedQty: 0,
      messages: ['Not enough Backpack space to unequip your shield.'],
    };
  }
  if (
    shouldUnequipTwoHanded &&
    currentWeaponId &&
    !addItemToList(simBag, nextMaxSlots, currentWeaponId, 1, simGen, currentWeaponUid)
  ) {
    return {
      changed: false,
      consumedQty: 0,
      messages: ['Not enough Backpack space to unequip your two-handed weapon.'],
    };
  }

  const equippedInstanceUid = availableQty === 1 && item.uid ? item.uid : genId('inst');
  char.equipment[targetSlot] = def.id;
  equipUids[targetSlot] = equippedInstanceUid;

  const finalMaxSlots = getMaxBackpackSlots(char);
  if (prevItemId) {
    addItemToList(char.backpack, finalMaxSlots, prevItemId, 1, genId, prevItemUid);
  }
  const messages: string[] = [];
  if (shouldUnequipShield && currentShieldId) {
    delete char.equipment.shield;
    delete equipUids.shield;
    addItemToList(char.backpack, finalMaxSlots, currentShieldId, 1, genId, currentShieldUid);
    messages.push(`Unequipped ${currentShield?.name || currentShieldId} to wield ${def.name}.`);
  }
  if (shouldUnequipTwoHanded && currentWeaponId) {
    delete char.equipment.weapon;
    delete equipUids.weapon;
    addItemToList(char.backpack, finalMaxSlots, currentWeaponId, 1, genId, currentWeaponUid);
    messages.push(`Unequipped two-handed ${currentWeapon?.name || currentWeaponId} to equip ${def.name}.`);
  }
  messages.push(`Equipped ${def.name}.`);
  return { changed: true, consumedQty: 1, messages };
}

export function unequipEquipmentSlot(
  char: CharacterData,
  opts: {
    slotName: EquipSlot;
    equipUids: Partial<Record<EquipSlot, string>>;
    genId: IdGenFn;
  }
): InventoryOpResult {
  const { slotName, equipUids, genId } = opts;
  if (!VALID_EQUIP_SLOTS.includes(slotName)) return { changed: false, messages: [] };
  const itemId = char.equipment[slotName];
  if (!itemId) return { changed: false, messages: [] };

  const itemUid = equipUids[slotName];
  const qtyToReturn = slotName === 'ammo' ? Math.max(1, char.ammoCount || 1) : 1;
  const nextMaxSlots = slotName === 'backpack' ? 12 : getMaxBackpackSlots(char);
  if (!canFitItemsInList(char.backpack, nextMaxSlots, itemId, qtyToReturn)) {
    return {
      changed: false,
      messages: [
        slotName === 'backpack'
          ? 'Not enough room: store or drop items so at most 12 slots are used before removing your Backpack.'
          : 'Not enough room in Backpack!',
      ],
    };
  }

  delete char.equipment[slotName];
  delete equipUids[slotName];
  if (slotName === 'ammo') char.ammoCount = 0;

  addItemToList(char.backpack, nextMaxSlots, itemId, qtyToReturn, genId, itemUid);
  return {
    changed: true,
    messages: [
      qtyToReturn > 1
        ? `Unequipped ${qtyToReturn}x ${ITEMS[itemId]?.name || itemId}.`
        : `Unequipped ${ITEMS[itemId]?.name || itemId}.`,
    ],
  };
}
