import {
  DEFAULT_INITIAL_FEED_SECONDS,
  ITEMS,
  MAX_FEED_SECONDS,
  type CharacterData,
  type BackpackSlot,
  type ItemDef,
  type VocationConfig,
  getEffectiveFeedSeconds,
  isFoodItem,
} from './gameData.ts';

export type EatFoodResult =
  | {
      ok: true;
      addedSec: number;
      previousFeedSeconds: number;
      nextFeedSeconds: number;
      capped: boolean;
      message: string;
    }
  | {
      ok: false;
      reason: 'not_food' | 'full';
      currentFeedSeconds: number;
      message: string;
    };

export function eatFoodItem(
  currentFeedSeconds: number | undefined,
  def: ItemDef | undefined | null
): EatFoodResult {
  if (!isFoodItem(def) || !def?.feedDurationSec) {
    return {
      ok: false,
      reason: 'not_food',
      currentFeedSeconds: getEffectiveFeedSeconds(
        currentFeedSeconds === undefined ? undefined : { feedSeconds: currentFeedSeconds }
      ),
      message: 'This item cannot be eaten.',
    };
  }

  const current =
    currentFeedSeconds === undefined
      ? DEFAULT_INITIAL_FEED_SECONDS
      : Math.max(0, Math.min(MAX_FEED_SECONDS, Math.floor(currentFeedSeconds)));

  if (current >= MAX_FEED_SECONDS) {
    return {
      ok: false,
      reason: 'full',
      currentFeedSeconds: MAX_FEED_SECONDS,
      message: 'You are full.',
    };
  }

  const rawNext = current + Math.max(1, Math.floor(def.feedDurationSec));
  const nextFeedSeconds = Math.min(MAX_FEED_SECONDS, rawNext);
  const addedSec = nextFeedSeconds - current;
  const capped = rawNext >= MAX_FEED_SECONDS;

  return {
    ok: true,
    addedSec,
    previousFeedSeconds: current,
    nextFeedSeconds,
    capped,
    message: `You eat ${def.name}.`,
  };
}

export interface RegenTickOptions {
  inSafe: boolean;
  ringBonus?: boolean;
  elapsedSec?: number;
}

export interface RegenTickResult {
  wasFed: boolean;
  previousFeedSeconds: number;
  nextFeedSeconds: number;
  hpDelta: number;
  mpDelta: number;
  nextHp: number;
  nextMp: number;
  becameHungry: boolean;
}

/**
 * Tibia-style regeneration:
 * - Health & Mana regenerate ONLY while the character is fed (`feedSeconds > 0`).
 * - Hunger NEVER deals damage or kills the character (`hpDelta >= 0`).
 * - Existing / legacy characters with `feedSeconds === undefined` start fed (`DEFAULT_INITIAL_FEED_SECONDS`).
 */
export function tickFeedAndRegen(
  char: Pick<CharacterData, 'hp' | 'maxHp' | 'mp' | 'maxMp' | 'feedSeconds'>,
  voc: Pick<VocationConfig, 'hpRegenPerSec' | 'mpRegenPerSec'>,
  opts: RegenTickOptions
): RegenTickResult {
  const elapsed = Math.max(1, Math.floor(opts.elapsedSec ?? 1));
  const currentFeed =
    char.feedSeconds === undefined
      ? DEFAULT_INITIAL_FEED_SECONDS
      : Math.max(0, Math.min(MAX_FEED_SECONDS, Math.floor(char.feedSeconds)));

  const wasFed = currentFeed > 0;
  const nextFeedSeconds = Math.max(0, currentFeed - elapsed);
  const becameHungry = wasFed && nextFeedSeconds === 0;

  let nextHp = char.hp;
  let nextMp = char.mp;

  if (wasFed && char.hp > 0) {
    const mult = opts.inSafe ? 2.8 : 1.0;
    const ringFlat = opts.ringBonus ? 2.5 : 0;
    if (char.hp < char.maxHp) {
      nextHp = Math.min(char.maxHp, char.hp + (voc.hpRegenPerSec + ringFlat) * mult * elapsed);
    }
    if (char.mp < char.maxMp) {
      nextMp = Math.min(char.maxMp, char.mp + (voc.mpRegenPerSec + ringFlat) * mult * elapsed);
    }
  }

  return {
    wasFed,
    previousFeedSeconds: currentFeed,
    nextFeedSeconds,
    hpDelta: nextHp - char.hp,
    mpDelta: nextMp - char.mp,
    nextHp,
    nextMp,
    becameHungry,
  };
}

export function getFoodStatusLabel(feedSeconds: number | undefined): 'Full' | 'Fed' | 'Hungry' {
  const sec = getEffectiveFeedSeconds(
    feedSeconds === undefined ? undefined : { feedSeconds }
  );
  if (sec <= 0) return 'Hungry';
  if (sec >= MAX_FEED_SECONDS - 120) return 'Full';
  return 'Fed';
}

export function countTotalFoodItems(backpack: BackpackSlot[]): number {
  let total = 0;
  for (const slot of backpack) {
    const def = ITEMS[slot.itemId];
    if (isFoodItem(def)) {
      total += Math.max(1, Math.floor(slot.qty || 1));
    }
  }
  return total;
}

/**
 * Selects the best food stack for Quick Eat.
 * Prefers food whose duration fits inside remaining capacity without waste,
 * otherwise picks the shortest-duration food item available.
 */
export function pickQuickEatSlot(
  backpack: BackpackSlot[],
  currentFeedSeconds?: number
): { index: number; slot: BackpackSlot; def: ItemDef } | null {
  const current =
    currentFeedSeconds === undefined
      ? DEFAULT_INITIAL_FEED_SECONDS
      : Math.max(0, Math.min(MAX_FEED_SECONDS, Math.floor(currentFeedSeconds)));
  const remainingRoom = Math.max(0, MAX_FEED_SECONDS - current);

  let best: { index: number; slot: BackpackSlot; def: ItemDef; score: number } | null = null;
  for (let i = 0; i < backpack.length; i++) {
    const slot = backpack[i];
    const def = ITEMS[slot.itemId];
    if (!isFoodItem(def) || !def.feedDurationSec) continue;
    const dur = def.feedDurationSec;
    const fitsCleanly = dur <= remainingRoom ? 0 : 10_000;
    const score = fitsCleanly + dur;
    if (!best || score < best.score) {
      best = { index: i, slot, def, score };
    }
  }

  return best ? { index: best.index, slot: best.slot, def: best.def } : null;
}
