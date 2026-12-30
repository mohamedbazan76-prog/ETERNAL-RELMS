import {
  ITEMS,
  MAX_FEED_SECONDS,
  VOCATIONS,
  canEquipItem,
  getItemMaxStack,
  getMaxBackpackSlots,
  isJunkItem,
  levelFromXp,
  type BackpackSlot,
  type CharacterData,
  type EquipSlot,
  type ItemDef,
  type VocationId,
} from '../shared/gameData.ts';

export type JoinAuditCallback = (
  event: string,
  actor: string,
  detail: string,
  severity?: 'info' | 'warn' | 'security'
) => void;

const EQUIP_SLOTS: EquipSlot[] = [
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

const MAX_GOLD = 999_999_999;
const MAX_XP = 999_999_999;
const MAX_DEPOT_SLOTS = 40;
const LEGACY_MIGRATED_IDS = new Set(['sd_rune', 'gfb_rune']);

/**
 * Inspects a raw client-supplied `msg.character` payload on WebSocket join without mutating it,
 * returning human-readable audit findings for any impossible or forged values.
 */
export function inspectRawJoinCharacterPayload(raw: Partial<CharacterData> | null | undefined): string[] {
  if (!raw || typeof raw !== 'object') return [];
  const findings: string[] = [];

  const voc: VocationId =
    typeof raw.vocation === 'string' && raw.vocation in VOCATIONS ? (raw.vocation as VocationId) : 'knight';
  if (raw.vocation !== undefined && !(String(raw.vocation) in VOCATIONS)) {
    findings.push(`invalid vocation '${String(raw.vocation)}'`);
  }

  if (raw.gold !== undefined) {
    if (typeof raw.gold !== 'number' || !Number.isFinite(raw.gold) || raw.gold < 0 || raw.gold > MAX_GOLD) {
      findings.push(`impossible gold=${String(raw.gold)}`);
    }
  }
  if (raw.bankGold !== undefined) {
    if (
      typeof raw.bankGold !== 'number' ||
      !Number.isFinite(raw.bankGold) ||
      raw.bankGold < 0 ||
      raw.bankGold > MAX_GOLD
    ) {
      findings.push(`impossible bankGold=${String(raw.bankGold)}`);
    }
  }
  if (raw.blessings !== undefined) {
    if (
      typeof raw.blessings !== 'number' ||
      !Number.isFinite(raw.blessings) ||
      raw.blessings < 0 ||
      raw.blessings > 5
    ) {
      findings.push(`impossible blessings=${String(raw.blessings)}`);
    }
  }

  let effectiveLevel = 1;
  if (raw.xp !== undefined) {
    if (typeof raw.xp !== 'number' || !Number.isFinite(raw.xp) || raw.xp < 0 || raw.xp > MAX_XP) {
      findings.push(`impossible xp=${String(raw.xp)}`);
    } else {
      effectiveLevel = levelFromXp(Math.floor(raw.xp));
    }
  }
  if (raw.level !== undefined) {
    if (
      typeof raw.level !== 'number' ||
      !Number.isFinite(raw.level) ||
      raw.level < 1 ||
      raw.level > 500
    ) {
      findings.push(`impossible level=${String(raw.level)}`);
    } else if (raw.xp !== undefined && Number.isFinite(raw.xp) && raw.xp >= 0 && Math.floor(raw.level) !== effectiveLevel) {
      findings.push(`level=${Math.floor(raw.level)} mismatches xp=${Math.floor(raw.xp)} (expected lv=${effectiveLevel})`);
      effectiveLevel = Math.floor(raw.level);
    } else {
      effectiveLevel = Math.floor(raw.level);
    }
  }

  const eq = raw.equipment;
  if (eq && typeof eq === 'object') {
    for (const [slot, val] of Object.entries(eq as Record<string, unknown>)) {
      if (!EQUIP_SLOTS.includes(slot as EquipSlot)) {
        findings.push(`invalid equip slot '${slot}'`);
        continue;
      }
      if (val == null || val === '') continue;
      if (typeof val !== 'string') {
        findings.push(`non-string item in equip.${slot}`);
        continue;
      }
      const def = ITEMS[val];
      if (!def) {
        findings.push(`unknown equip item '${val}' in ${slot}`);
        continue;
      }
      const isLegacyAmmoInShield =
        slot === 'shield' && (def.subType === 'arrow' || def.subType === 'bolt');
      if (def.slot !== slot && !isLegacyAmmoInShield) {
        findings.push(`slot mismatch for '${val}' in ${slot} (expects ${def.slot})`);
        continue;
      }
      const eqCheck = canEquipItem({ level: effectiveLevel, vocation: voc }, def);
      if (!eqCheck.ok) {
        findings.push(`illegal equip '${val}' in ${slot}: ${eqCheck.reason}`);
      }
    }
  }

  if (raw.ammoCount !== undefined) {
    if (
      typeof raw.ammoCount !== 'number' ||
      !Number.isFinite(raw.ammoCount) ||
      raw.ammoCount < 0 ||
      raw.ammoCount > 100
    ) {
      findings.push(`impossible ammoCount=${String(raw.ammoCount)}`);
    }
  }

  const inspectContainer = (list: unknown, label: string, maxSlots: number) => {
    if (!Array.isArray(list)) return;
    if (list.length > maxSlots) {
      findings.push(`${label} overflow (${list.length} > ${maxSlots})`);
    }
    for (let i = 0; i < list.length; i++) {
      const entry = list[i] as Record<string, unknown> | null | undefined;
      if (!entry || typeof entry !== 'object') {
        findings.push(`${label}[${i}] malformed entry`);
        continue;
      }
      const itemId = typeof entry.itemId === 'string' ? entry.itemId.trim() : '';
      if (LEGACY_MIGRATED_IDS.has(itemId)) continue;
      const def = ITEMS[itemId];
      if (!def) {
        findings.push(`${label}[${i}] unknown item '${itemId}'`);
        continue;
      }
      const maxStack = getItemMaxStack(def);
      const qty = Number(entry.qty);
      if (!Number.isFinite(qty) || Math.floor(qty) !== qty || qty < 1 || qty > maxStack) {
        findings.push(`${label}[${i}] invalid qty=${String(entry.qty)} for '${itemId}' (allowed 1..${maxStack})`);
      }
    }
  };

  inspectContainer(raw.backpack, 'backpack', 24);
  inspectContainer(raw.depot, 'depot', MAX_DEPOT_SLOTS);

  return findings;
}

/**
 * Authoritatively validates and sanitizes a CharacterData object right before the player
 * spawns into the world on WebSocket join:
 * - Validates vocation, XP/level consistency, and derived maxHp/maxMp
 * - Bounds gold, bankGold, blessings, and ammoCount
 * - Validates equipment item IDs, slot match, vocation, and level requirements
 * - Validates backpack & depot item IDs, stack sizes, and container slot caps
 * Resets/removes any impossible values and emits a security audit log when anything is corrected.
 */
export function sanitizeCharacterOnJoin(params: {
  char: CharacterData;
  playerId: string;
  onAudit?: JoinAuditCallback;
  filterJunk?: boolean;
}): { sanitized: CharacterData; findings: string[] } {
  const { char, playerId, onAudit, filterJunk } = params;
  const findings: string[] = [];

  // 1. Vocation
  if (!char.vocation || !(char.vocation in VOCATIONS)) {
    findings.push(`invalid vocation '${String(char.vocation)}' reset to 'knight'`);
    char.vocation = 'knight';
  }
  const vocCfg = VOCATIONS[char.vocation];

  // 2. XP vs Level consistency & HP/MP bounds
  const rawXp = char.xp;
  const cleanXp =
    typeof rawXp === 'number' && Number.isFinite(rawXp)
      ? Math.max(0, Math.min(MAX_XP, Math.floor(rawXp)))
      : 0;
  if (rawXp !== cleanXp) {
    findings.push(`invalid xp=${String(rawXp)} reset to ${cleanXp}`);
    char.xp = cleanXp;
  }

  const expectedLevel = levelFromXp(char.xp);
  if (typeof char.level !== 'number' || !Number.isFinite(char.level) || Math.floor(char.level) !== expectedLevel) {
    findings.push(`level=${String(char.level)} inconsistent with xp=${char.xp}; reset to ${expectedLevel}`);
    char.level = expectedLevel;
  }

  const expectedMaxHp = vocCfg.baseHp + (char.level - 1) * vocCfg.hpPerLevel;
  const expectedMaxMp = vocCfg.baseMp + (char.level - 1) * vocCfg.mpPerLevel;
  if (char.maxHp !== expectedMaxHp) {
    findings.push(`maxHp=${String(char.maxHp)} reset to ${expectedMaxHp}`);
    char.maxHp = expectedMaxHp;
  }
  if (char.maxMp !== expectedMaxMp) {
    findings.push(`maxMp=${String(char.maxMp)} reset to ${expectedMaxMp}`);
    char.maxMp = expectedMaxMp;
  }
  if (typeof char.hp !== 'number' || !Number.isFinite(char.hp) || char.hp < 1 || char.hp > char.maxHp) {
    const cleanHp =
      typeof char.hp === 'number' && Number.isFinite(char.hp)
        ? Math.max(1, Math.min(char.maxHp, Math.floor(char.hp)))
        : char.maxHp;
    findings.push(`hp=${String(char.hp)} clamped to ${cleanHp}`);
    char.hp = cleanHp;
  }
  if (typeof char.mp !== 'number' || !Number.isFinite(char.mp) || char.mp < 0 || char.mp > char.maxMp) {
    const cleanMp =
      typeof char.mp === 'number' && Number.isFinite(char.mp)
        ? Math.max(0, Math.min(char.maxMp, Math.floor(char.mp)))
        : char.maxMp;
    findings.push(`mp=${String(char.mp)} clamped to ${cleanMp}`);
    char.mp = cleanMp;
  }

  if (char.feedSeconds !== undefined) {
    const cleanFeed =
      typeof char.feedSeconds === 'number' && Number.isFinite(char.feedSeconds)
        ? Math.max(0, Math.min(MAX_FEED_SECONDS, Math.floor(char.feedSeconds)))
        : 0;
    if (char.feedSeconds !== cleanFeed) {
      findings.push(`feedSeconds=${String(char.feedSeconds)} clamped to ${cleanFeed}`);
      char.feedSeconds = cleanFeed;
    }
  }

  // 3. Gold, bankGold, blessings
  const cleanGold =
    typeof char.gold === 'number' && Number.isFinite(char.gold)
      ? Math.max(0, Math.min(MAX_GOLD, Math.floor(char.gold)))
      : 0;
  if (char.gold !== cleanGold) {
    findings.push(`invalid gold=${String(char.gold)} reset to ${cleanGold}`);
    char.gold = cleanGold;
  }

  const cleanBankGold =
    typeof char.bankGold === 'number' && Number.isFinite(char.bankGold)
      ? Math.max(0, Math.min(MAX_GOLD, Math.floor(char.bankGold)))
      : 0;
  if (char.bankGold !== cleanBankGold) {
    findings.push(`invalid bankGold=${String(char.bankGold)} reset to ${cleanBankGold}`);
    char.bankGold = cleanBankGold;
  }

  const cleanBlessings =
    typeof char.blessings === 'number' && Number.isFinite(char.blessings)
      ? Math.max(0, Math.min(5, Math.floor(char.blessings)))
      : 0;
  if (char.blessings !== cleanBlessings) {
    findings.push(`invalid blessings=${String(char.blessings)} reset to ${cleanBlessings}`);
    char.blessings = cleanBlessings;
  }

  // 4. Equipment validation (item ID, slot, vocation, minLevel)
  if (!char.equipment || typeof char.equipment !== 'object') {
    char.equipment = {};
  }
  for (const [slot, itemId] of Object.entries(char.equipment as Record<string, unknown>)) {
    if (!EQUIP_SLOTS.includes(slot as EquipSlot)) {
      delete (char.equipment as Record<string, unknown>)[slot];
      findings.push(`removed unknown equipment slot '${slot}'`);
      continue;
    }
    if (itemId === undefined) continue;
    if (typeof itemId !== 'string' || !ITEMS[itemId]) {
      delete char.equipment[slot as EquipSlot];
      findings.push(`removed unknown equipped item '${String(itemId)}' from ${slot}`);
      continue;
    }
    const def = ITEMS[itemId];
    if (def.slot !== slot) {
      delete char.equipment[slot as EquipSlot];
      findings.push(`removed slot-mismatched equipped item '${itemId}' (expects ${def.slot}) from ${slot}`);
      continue;
    }
    const check = canEquipItem({ level: char.level, vocation: char.vocation }, def);
    if (!check.ok) {
      delete char.equipment[slot as EquipSlot];
      findings.push(`removed invalid equipped item '${itemId}' from ${slot} (${check.reason})`);
    }
  }

  // Validate ammoCount against equipped ammo
  const ammoId = char.equipment.ammo;
  if (!ammoId || !ITEMS[ammoId]) {
    if (char.ammoCount !== undefined && char.ammoCount !== 0) {
      findings.push(`reset orphaned ammoCount=${String(char.ammoCount)} to 0`);
    }
    char.ammoCount = 0;
  } else {
    const ammoMax = Math.min(100, getItemMaxStack(ITEMS[ammoId]));
    const cleanAmmo =
      typeof char.ammoCount === 'number' && Number.isFinite(char.ammoCount) && char.ammoCount >= 1
        ? Math.min(ammoMax, Math.floor(char.ammoCount))
        : 1;
    if (char.ammoCount !== cleanAmmo) {
      findings.push(`clamped ammoCount=${String(char.ammoCount)} to ${cleanAmmo}`);
      char.ammoCount = cleanAmmo;
    }
  }

  // 5. Backpack & Depot validation (item IDs, stack sizes, slot caps)
  const sanitizeContainer = (rawList: unknown, maxSlots: number, label: string): BackpackSlot[] => {
    if (!Array.isArray(rawList)) {
      if (rawList !== undefined) findings.push(`${label} was not an array; reset to empty`);
      return [];
    }
    const out: BackpackSlot[] = [];
    const seenUids = new Set<string>();
    for (let i = 0; i < rawList.length; i++) {
      const entry = rawList[i] as Record<string, unknown> | null | undefined;
      if (out.length >= maxSlots) {
        findings.push(`${label} truncated at max ${maxSlots} slots (had ${rawList.length})`);
        break;
      }
      if (!entry || typeof entry !== 'object') {
        findings.push(`removed malformed ${label}[${i}] entry`);
        continue;
      }
      const itemId = typeof entry.itemId === 'string' ? entry.itemId.trim() : '';
      const def = ITEMS[itemId];
      const isLegacy = LEGACY_MIGRATED_IDS.has(itemId);
      if (!def && !isLegacy) {
        findings.push(`removed unknown item '${itemId}' from ${label}[${i}]`);
        continue;
      }
      const maxStack = def ? getItemMaxStack(def) : 100;
      const rawQty = Number(entry.qty);
      if (!Number.isFinite(rawQty) || rawQty < 1) {
        findings.push(`removed ${label}[${i}] '${itemId}' with invalid qty=${String(entry.qty)}`);
        continue;
      }
      let qty = Math.floor(rawQty);
      if (qty > maxStack || qty !== rawQty) {
        const clamped = Math.max(1, Math.min(maxStack, qty));
        findings.push(`clamped ${label}[${i}] '${itemId}' qty ${String(entry.qty)} -> ${clamped}`);
        qty = clamped;
      }
      const rawUid = typeof entry.uid === 'string' ? entry.uid.trim().slice(0, 64) : '';
      const uid = rawUid && !seenUids.has(rawUid) ? rawUid : `san_${Date.now().toString(36)}_${out.length}`;
      if (!rawUid || uid !== rawUid) {
        findings.push(`repaired ${label}[${i}] uid for '${itemId}'`);
      }
      seenUids.add(uid);
      out.push({ uid, itemId, qty });
    }
    return out;
  };

  const maxBpSlots = getMaxBackpackSlots({ equipment: char.equipment });
  char.backpack = sanitizeContainer(char.backpack, maxBpSlots, 'backpack');
  char.depot = sanitizeContainer(char.depot, MAX_DEPOT_SLOTS, 'depot');

  // 6. Optional Junk & Trophy filtering if requested
  if (filterJunk) {
    const originalCount = char.backpack.length;
    char.backpack = filterJunkInventorySlots(char.backpack);
    const filteredCount = originalCount - char.backpack.length;
    if (filteredCount > 0) {
      findings.push(`filtered ${filteredCount} junk/trophy item(s) from backpack`);
    }
  }

  if (findings.length > 0 && onAudit) {
    onAudit('ws_join_sanitized', playerId, findings.join(' | '), 'security');
  }

  return { sanitized: char, findings };
}

/**
 * Checks whether an item is considered a junk item, tool (like Willow Fishing Rod), or trophy
 * that should be protected from being sold and filtered out of primary combat/gear inventory.
 */
export function isUnsellableOrJunkItem(item: ItemDef | string | undefined | null): boolean {
  if (!item) return false;
  const def = typeof item === 'string' ? ITEMS[item] : item;
  if (!def) return false;
  // Willow fishing rod & all tools
  if (def.id === 'fishing_rod' || def.category === 'tool') return true;
  // Creature trophies & loot
  if (def.category === 'loot' || def.subType === 'loot') return true;
  // General junk
  return isJunkItem(def);
}

/**
 * Validates whether an item is permitted to be sold to vendors or merchants.
 * Junk items (Willow Fishing Rod, tools, trophies) are strictly prevented from being sold.
 */
export function canSellInventoryItem(item: ItemDef | string | undefined | null): { allowed: boolean; reason?: string } {
  if (!item) return { allowed: false, reason: 'Item not found' };
  const def = typeof item === 'string' ? ITEMS[item] : item;
  if (!def) return { allowed: false, reason: 'Unknown item' };

  if (def.id === 'fishing_rod') {
    return { allowed: false, reason: 'Willow Fishing Rod is a protected tool' };
  }
  if (def.category === 'tool') {
    return { allowed: false, reason: 'Tools cannot be sold' };
  }
  if (def.category === 'loot' || def.subType === 'loot') {
    return { allowed: false, reason: 'Creature trophies cannot be sold' };
  }
  if (def.tradeable === false) {
    return { allowed: false, reason: 'Bound or non-tradeable items cannot be sold' };
  }
  if (isJunkItem(def)) {
    return { allowed: false, reason: 'Junk items cannot be sold' };
  }
  if (def.sellValue !== undefined && def.sellValue <= 0) {
    return { allowed: false, reason: 'Item has no vendor value' };
  }
  return { allowed: true };
}

/**
 * Filters out junk items (Willow Fishing Rod, tools, trophies) from an inventory slot array.
 */
export function filterJunkInventorySlots(slots: BackpackSlot[]): BackpackSlot[] {
  if (!Array.isArray(slots)) return [];
  return slots.filter((slot) => {
    const def = ITEMS[slot.itemId];
    if (!def) return false;
    return !isUnsellableOrJunkItem(def);
  });
}

