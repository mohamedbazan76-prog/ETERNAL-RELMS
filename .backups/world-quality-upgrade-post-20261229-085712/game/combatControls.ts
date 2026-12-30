import { ITEMS, SPELLS, type BackpackSlot } from '../shared/gameData';

export const ACTION_QUEUE_TTL_MS = 650;

export const HEALTH_POTION_PRIORITY = [
  'supreme_health_potion',
  'greater_health_potion',
  'health_potion',
] as const;

export const MANA_POTION_PRIORITY = [
  'supreme_mana_potion',
  'greater_mana_potion',
  'mana_potion',
] as const;

export type UsablePotionItemId =
  | (typeof HEALTH_POTION_PRIORITY)[number]
  | (typeof MANA_POTION_PRIORITY)[number];

export interface AutoPotionPrefs {
  autoPotionEnabled: boolean;
  autoPotionHpPct: number;
  autoPotionMpEnabled: boolean;
  autoPotionMpPct: number;
}

export const DEFAULT_AUTO_POTION_PREFS: AutoPotionPrefs = {
  autoPotionEnabled: false,
  autoPotionHpPct: 45,
  autoPotionMpEnabled: false,
  autoPotionMpPct: 30,
};

export function clampPercent(val: unknown, fallback: number, min: number, max: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

export function sanitizeAutoPotionPrefs(raw: Partial<AutoPotionPrefs> | null | undefined): AutoPotionPrefs {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_AUTO_POTION_PREFS };
  }
  return {
    autoPotionEnabled: typeof raw.autoPotionEnabled === 'boolean' ? raw.autoPotionEnabled : false,
    autoPotionHpPct: clampPercent(raw.autoPotionHpPct, DEFAULT_AUTO_POTION_PREFS.autoPotionHpPct, 15, 85),
    autoPotionMpEnabled: typeof raw.autoPotionMpEnabled === 'boolean' ? raw.autoPotionMpEnabled : false,
    autoPotionMpPct: clampPercent(raw.autoPotionMpPct, DEFAULT_AUTO_POTION_PREFS.autoPotionMpPct, 10, 80),
  };
}

export function pickBestPotionSlot(
  backpack: readonly BackpackSlot[],
  level: number,
  priorityList: readonly UsablePotionItemId[]
): { itemId: UsablePotionItemId; slot: BackpackSlot } | null {
  for (let i = 0; i < priorityList.length; i++) {
    const itemId = priorityList[i];
    const def = ITEMS[itemId];
    if (!def) continue;
    if (def.minLevel && level < def.minLevel) continue;
    const slot = backpack.find((s) => s.itemId === itemId && s.qty > 0);
    if (slot) {
      return { itemId, slot };
    }
  }
  return null;
}

export function pickBestHealthPotion(
  backpack: readonly BackpackSlot[],
  level: number
): { itemId: UsablePotionItemId; slot: BackpackSlot } | null {
  return pickBestPotionSlot(backpack, level, HEALTH_POTION_PRIORITY);
}

export function pickBestManaPotion(
  backpack: readonly BackpackSlot[],
  level: number
): { itemId: UsablePotionItemId; slot: BackpackSlot } | null {
  return pickBestPotionSlot(backpack, level, MANA_POTION_PRIORITY);
}

export interface QuickHealInput {
  hp: number;
  maxHp: number;
  mp: number;
  level: number;
  backpack: readonly BackpackSlot[];
  spellCooldowns: Record<string, number>;
  groupCooldowns: Record<string, number>;
  serverNowMs: number;
  clientNowMs: number;
  potionCooldownUntilMs: number;
}

export type QuickHealDecision =
  | { kind: 'spell'; spellId: 'exura' }
  | { kind: 'potion'; itemId: UsablePotionItemId; uid: string }
  | { kind: 'queue_spell'; spellId: 'exura'; readyInMs: number }
  | { kind: 'queue_potion'; itemId: UsablePotionItemId; readyInMs: number }
  | { kind: 'none'; reason: 'no_heal_available' | 'low_mana' };

export function pickQuickHealAction(input: QuickHealInput): QuickHealDecision {
  const exura = SPELLS.exura;
  const exuraReadyAt = Math.max(
    input.spellCooldowns.exura || 0,
    input.groupCooldowns[exura.cooldownGroup] || 0
  );
  const exuraReadyInMs = Math.max(0, exuraReadyAt - input.serverNowMs);
  const canCastExura = input.level >= exura.minLevel && input.mp >= exura.manaCost;
  const bestHpPot = pickBestHealthPotion(input.backpack, input.level);
  const potionReadyInMs = Math.max(0, input.potionCooldownUntilMs - input.clientNowMs);

  // If exura is ready right now, cast it immediately (shares no cooldown with potions).
  if (canCastExura && exuraReadyInMs <= 0) {
    return { kind: 'spell', spellId: 'exura' };
  }

  // Otherwise if a health potion is ready right now, drink it immediately.
  if (bestHpPot && potionReadyInMs <= 0) {
    return { kind: 'potion', itemId: bestHpPot.itemId, uid: bestHpPot.slot.uid };
  }

  // Neither is ready this exact instant — queue whichever becomes ready first within the buffer window.
  const canQueueExura = canCastExura && exuraReadyInMs <= ACTION_QUEUE_TTL_MS;
  const canQueuePotion = Boolean(bestHpPot && potionReadyInMs <= ACTION_QUEUE_TTL_MS);

  if (canQueueExura && (!canQueuePotion || exuraReadyInMs <= potionReadyInMs)) {
    return { kind: 'queue_spell', spellId: 'exura', readyInMs: exuraReadyInMs };
  }
  if (canQueuePotion && bestHpPot) {
    return { kind: 'queue_potion', itemId: bestHpPot.itemId, readyInMs: potionReadyInMs };
  }

  if (bestHpPot) {
    return { kind: 'queue_potion', itemId: bestHpPot.itemId, readyInMs: potionReadyInMs };
  }
  if (canCastExura) {
    return { kind: 'queue_spell', spellId: 'exura', readyInMs: exuraReadyInMs };
  }
  return {
    kind: 'none',
    reason: input.mp < exura.manaCost ? 'low_mana' : 'no_heal_available',
  };
}

export interface AutoPotionCheckInput {
  prefs: AutoPotionPrefs;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  level: number;
  backpack: readonly BackpackSlot[];
  nowMs: number;
  potionCooldownUntilMs: number;
}

export function pickAutoPotionToDrink(input: AutoPotionCheckInput): { itemId: UsablePotionItemId; uid: string; kind: 'hp' | 'mp' } | null {
  if (input.hp <= 0 || input.maxHp <= 0) return null;
  if (input.nowMs < input.potionCooldownUntilMs) return null;

  if (input.prefs.autoPotionEnabled) {
    const hpPct = (input.hp / input.maxHp) * 100;
    if (hpPct <= input.prefs.autoPotionHpPct) {
      const pot = pickBestHealthPotion(input.backpack, input.level);
      if (pot) {
        return { itemId: pot.itemId, uid: pot.slot.uid, kind: 'hp' };
      }
    }
  }

  if (input.prefs.autoPotionMpEnabled && input.maxMp > 0) {
    const mpPct = (input.mp / input.maxMp) * 100;
    if (mpPct <= input.prefs.autoPotionMpPct) {
      const pot = pickBestManaPotion(input.backpack, input.level);
      if (pot) {
        return { itemId: pot.itemId, uid: pot.slot.uid, kind: 'mp' };
      }
    }
  }

  return null;
}

export interface QueuedSpellEntry {
  spellId: string;
  queuedAt: number;
  expiresAt: number;
}

export interface QueuedPotionEntry {
  itemId: UsablePotionItemId;
  queuedAt: number;
  expiresAt: number;
}

export interface CombatActionQueueState {
  spell: QueuedSpellEntry | null;
  potion: QueuedPotionEntry | null;
}

export function createCombatActionQueue(): CombatActionQueueState {
  return { spell: null, potion: null };
}

export function queueSpellAction(
  queue: CombatActionQueueState,
  spellId: string,
  nowMs: number,
  ttlMs = ACTION_QUEUE_TTL_MS
): void {
  queue.spell = { spellId, queuedAt: nowMs, expiresAt: nowMs + ttlMs };
}

export function queuePotionAction(
  queue: CombatActionQueueState,
  itemId: UsablePotionItemId,
  nowMs: number,
  ttlMs = ACTION_QUEUE_TTL_MS
): void {
  queue.potion = { itemId, queuedAt: nowMs, expiresAt: nowMs + ttlMs };
}

export function consumeReadySpell(
  queue: CombatActionQueueState,
  clientNowMs: number,
  serverNowMs: number,
  spellCooldowns: Record<string, number>,
  groupCooldowns: Record<string, number>,
  mp: number,
  level: number
): string | null {
  const entry = queue.spell;
  if (!entry) return null;
  if (clientNowMs > entry.expiresAt) {
    queue.spell = null;
    return null;
  }
  const spell = SPELLS[entry.spellId];
  if (!spell) {
    queue.spell = null;
    return null;
  }
  if (level < spell.minLevel) {
    queue.spell = null;
    return null;
  }
  const readyAt = Math.max(
    spellCooldowns[spell.id] || 0,
    groupCooldowns[spell.cooldownGroup] || 0
  );
  if (serverNowMs < readyAt) {
    return null;
  }
  if (mp < spell.manaCost) {
    queue.spell = null;
    return null;
  }
  queue.spell = null;
  return spell.id;
}

export function consumeReadyPotion(
  queue: CombatActionQueueState,
  clientNowMs: number,
  potionCooldownUntilMs: number
): UsablePotionItemId | null {
  const entry = queue.potion;
  if (!entry) return null;
  if (clientNowMs > entry.expiresAt) {
    queue.potion = null;
    return null;
  }
  if (clientNowMs < potionCooldownUntilMs) {
    return null;
  }
  queue.potion = null;
  return entry.itemId;
}

export function getSpellReadyAt(
  spellId: string,
  spellCooldowns: Record<string, number>,
  groupCooldowns: Record<string, number>
): number {
  const spell = SPELLS[spellId];
  if (!spell) return 0;
  return Math.max(spellCooldowns[spellId] || 0, groupCooldowns[spell.cooldownGroup] || 0);
}
