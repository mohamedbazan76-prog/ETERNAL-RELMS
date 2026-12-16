import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_INITIAL_FEED_SECONDS,
  ITEMS,
  MAX_FEED_SECONDS,
  VOCATIONS,
  createStarterCharacter,
  isFoodItem,
  type BackpackSlot,
} from './gameData.ts';
import {
  countTotalFoodItems,
  eatFoodItem,
  getFoodStatusLabel,
  pickQuickEatSlot,
  tickFeedAndRegen,
} from './foodOps.ts';

test('food catalog covers meat, fish, bread, fruit, and mushrooms with distinct durations', () => {
  const expectedByGroup: Record<string, string[]> = {
    meat: ['rat_meat', 'meat', 'ham', 'dragon_ham'],
    fish: ['fish', 'cooked_fish', 'golden_fish'],
    bread: ['bread', 'brown_bread'],
    fruit: ['apple', 'blueberry', 'plum'],
    mushroom: ['brown_mushroom', 'red_mushroom'],
  };

  for (const [group, ids] of Object.entries(expectedByGroup)) {
    for (const id of ids) {
      const def = ITEMS[id];
      assert.ok(def, `Missing food item ${id}`);
      assert.equal(isFoodItem(def), true, `${id} should satisfy isFoodItem()`);
      assert.equal(def.foodGroup, group, `${id} should belong to food group ${group}`);
      assert.ok((def.feedDurationSec ?? 0) > 0, `${id} must have positive feedDurationSec`);
    }
  }
});

test('new starter characters begin fed and carry starter bread', () => {
  const knight = createStarterCharacter('hero_aldric', 'Aldric', 'knight');
  assert.equal(knight.feedSeconds, DEFAULT_INITIAL_FEED_SECONDS);
  assert.ok(knight.feedSeconds > 0);
  const foodCount = countTotalFoodItems(knight.backpack);
  assert.ok(foodCount >= 1, 'Starter backpack should contain food');
});

test('eating food stacks duration up to MAX_FEED_SECONDS and rejects when already full', () => {
  const bread = ITEMS.bread;
  const apple = ITEMS.apple;
  const dragonHam = ITEMS.dragon_ham;

  const r1 = eatFoodItem(0, bread);
  assert.equal(r1.ok, true);
  if (r1.ok) {
    assert.equal(r1.nextFeedSeconds, bread.feedDurationSec);
  }

  const r2 = eatFoodItem(bread.feedDurationSec, apple);
  assert.equal(r2.ok, true);
  if (r2.ok) {
    assert.equal(r2.nextFeedSeconds, (bread.feedDurationSec ?? 0) + (apple.feedDurationSec ?? 0));
  }

  // Near cap: eating clamps at MAX_FEED_SECONDS
  const nearCap = MAX_FEED_SECONDS - 60;
  const r3 = eatFoodItem(nearCap, dragonHam);
  assert.equal(r3.ok, true);
  if (r3.ok) {
    assert.equal(r3.nextFeedSeconds, MAX_FEED_SECONDS);
    assert.equal(r3.capped, true);
  }

  // Already at MAX_FEED_SECONDS: rejects without consuming
  const fullRes = eatFoodItem(MAX_FEED_SECONDS, bread);
  assert.equal(fullRes.ok, false);
  if (!fullRes.ok) {
    assert.equal(fullRes.reason, 'full');
    assert.equal(fullRes.message, 'You are full.');
  }
});

test('health and mana regenerate ONLY while fed, and hunger never damages or kills', () => {
  const voc = VOCATIONS.knight;

  // Fed state regenerates HP and MP
  const fedTick = tickFeedAndRegen(
    { hp: 100, maxHp: 200, mp: 20, maxMp: 80, feedSeconds: 120 },
    voc,
    { inSafe: false, ringBonus: false, elapsedSec: 1 }
  );
  assert.equal(fedTick.wasFed, true);
  assert.equal(fedTick.nextFeedSeconds, 119);
  assert.ok(fedTick.hpDelta > 0);
  assert.ok(fedTick.mpDelta > 0);
  assert.ok(fedTick.nextHp > 100);
  assert.ok(fedTick.nextMp > 20);

  // Legacy character (feedSeconds undefined) starts fed and regenerates
  const legacyTick = tickFeedAndRegen(
    { hp: 100, maxHp: 200, mp: 20, maxMp: 80, feedSeconds: undefined },
    voc,
    { inSafe: false, ringBonus: false, elapsedSec: 1 }
  );
  assert.equal(legacyTick.wasFed, true);
  assert.equal(legacyTick.previousFeedSeconds, DEFAULT_INITIAL_FEED_SECONDS);
  assert.equal(legacyTick.nextFeedSeconds, DEFAULT_INITIAL_FEED_SECONDS - 1);
  assert.ok(legacyTick.hpDelta > 0);

  // Hungry (0s) stops regeneration completely and NEVER damages or kills
  const hungryTick = tickFeedAndRegen(
    { hp: 100, maxHp: 200, mp: 20, maxMp: 80, feedSeconds: 0 },
    voc,
    { inSafe: true, ringBonus: true, elapsedSec: 5 }
  );
  assert.equal(hungryTick.wasFed, false);
  assert.equal(hungryTick.nextFeedSeconds, 0);
  assert.equal(hungryTick.hpDelta, 0);
  assert.equal(hungryTick.mpDelta, 0);
  assert.equal(hungryTick.nextHp, 100);
  assert.equal(hungryTick.nextMp, 20);

  // Even at 1 HP, hunger never kills
  const lowHpHungryTick = tickFeedAndRegen(
    { hp: 1, maxHp: 200, mp: 0, maxMp: 80, feedSeconds: 0 },
    voc,
    { inSafe: false, elapsedSec: 10 }
  );
  assert.equal(lowHpHungryTick.nextHp, 1);
});

test('pickQuickEatSlot prefers food fitting remaining capacity and getFoodStatusLabel reflects states', () => {
  const backpack: BackpackSlot[] = [
    { uid: 'p1', itemId: 'health_potion', qty: 3 },
    { uid: 'f1', itemId: 'dragon_ham', qty: 1 }, // 420s
    { uid: 'f2', itemId: 'apple', qty: 2 }, // 72s
  ];

  // With 100s room left, Quick Eat chooses apple (72s) rather than wasting dragon_ham (420s)
  const picked = pickQuickEatSlot(backpack, MAX_FEED_SECONDS - 100);
  assert.ok(picked);
  assert.equal(picked.slot.itemId, 'apple');
  assert.equal(countTotalFoodItems(backpack), 3);

  assert.equal(getFoodStatusLabel(0), 'Hungry');
  assert.equal(getFoodStatusLabel(300), 'Fed');
  assert.equal(getFoodStatusLabel(MAX_FEED_SECONDS), 'Full');
});
