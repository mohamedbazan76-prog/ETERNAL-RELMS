import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, MONSTER_TEMPLATES, QUESTS } from './gameData.ts';
import {
  DAILY_TASKS,
  EXPANSION_QUESTS,
  WEEKLY_TASKS,
  WORLD_EVENTS,
  computeActiveEventMultipliers,
  getActiveWorldEvents,
  getUtcDayKey,
  getUtcWeekKey,
} from './expansionQuestsEvents.ts';
import {
  FURNITURE_CATALOG,
  HOUSE_DEFINITIONS,
  PREMIUM_DEFAULT_DAYS,
  canEnterPremiumSanctum,
  computeHouseSellRefund,
  computeMerchantSellPrice,
  grantPremiumDays,
  isPremiumActive,
  revokePremium,
  validateHouseFurnitureList,
} from './housingPremium.ts';
import { CLASS_BALANCED_BONUS_LOOT, rollClassBalancedBonusLoot } from './lootBalance.ts';

test('preserves existing 22 core quests + 3 Ice quests + 10 Five Premium Cities quests + 20 expansion quests + Ice/core daily/weekly tasks + world events', () => {
  assert.equal(QUESTS.length, 35);
  assert.equal(EXPANSION_QUESTS.length, 20);
  assert.equal(DAILY_TASKS.length, 6);
  assert.equal(WEEKLY_TASKS.length, 4);
  assert.equal(WORLD_EVENTS.length, 4);

  const ids = new Set<string>();
  for (const q of EXPANSION_QUESTS) {
    assert.equal(ids.has(q.id), false, `Duplicate expansion quest id: ${q.id}`);
    ids.add(q.id);
    assert.ok(q.targetCount >= 1);
    for (const mId of q.targetMonsterIds) {
      assert.ok(MONSTER_TEMPLATES[mId], `Unknown monster template ${mId} in ${q.id}`);
    }
    if (q.rewardItemId) {
      assert.ok(ITEMS[q.rewardItemId], `Unknown reward item ${q.rewardItemId} in ${q.id}`);
    }
  }

  for (const task of [...DAILY_TASKS, ...WEEKLY_TASKS]) {
    assert.equal(ids.has(task.id), false);
    ids.add(task.id);
    for (const mId of task.targetMonsterIds) {
      assert.ok(MONSTER_TEMPLATES[mId], `Unknown monster template ${mId} in ${task.id}`);
    }
  }

  assert.equal(getUtcDayKey(Date.UTC(2026, 11, 25, 12, 0, 0)), '2026-12-25');
  assert.match(getUtcWeekKey(Date.UTC(2026, 11, 25, 12, 0, 0)), /^2026-W\d{2}$/);

  const t0 = Date.UTC(2026, 11, 25, 0, 5, 0);
  const eventsAt5 = getActiveWorldEvents(t0);
  assert.equal(eventsAt5[0].active, true);
  assert.equal(eventsAt5[0].def.id, 'evt_crimson_tide');
  const mult = computeActiveEventMultipliers('solis_abyss', -2, t0);
  assert.ok(mult.xpMult > 1 && mult.goldMult > 1);
  assert.equal(mult.activeEventTitle, 'Crimson Tide Surge');
});

test('server-authoritative 30-day Premium grants, extends, revokes, and gates Sanctum entrance', () => {
  const now = 1_700_000_000_000;
  assert.equal(isPremiumActive(null, now), false);
  assert.equal(canEnterPremiumSanctum(null, now).allowed, false);

  const granted = grantPremiumDays(null, 'acc_test', PREMIUM_DEFAULT_DAYS, 'admin@test', now);
  assert.equal(isPremiumActive(granted, now), true);
  assert.equal(canEnterPremiumSanctum(granted, now).allowed, true);
  assert.equal(granted.expiresAtMs, now + 30 * 86_400_000);

  const extended = grantPremiumDays(granted, 'acc_test', 30, 'admin@test', now + 1000);
  assert.equal(extended.expiresAtMs, now + 60 * 86_400_000);

  const revoked = revokePremium('acc_test', 'admin@test', now + 2000);
  assert.equal(isPremiumActive(revoked, now + 2000), false);
  assert.equal(canEnterPremiumSanctum(revoked, now + 2000).allowed, false);
});

test('Tibia-style houses, furniture bounds/rotation validation, and economy helpers behave safely', () => {
  assert.equal(HOUSE_DEFINITIONS.length, 11);
  assert.ok(FURNITURE_CATALOG.length >= 15, `Expected at least 15 furniture items, got ${FURNITURE_CATALOG.length}`);
  const h = HOUSE_DEFINITIONS[0];

  const valid = validateHouseFurnitureList(h, [
    { uid: 'f1', itemId: FURNITURE_CATALOG[0].id, x: h.minX + 2, z: h.minZ + 2, rotationDeg: 89 },
  ]);
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.items[0].rotationDeg, 90);
  }

  const outOfBounds = validateHouseFurnitureList(h, [
    { uid: 'f1', itemId: FURNITURE_CATALOG[0].id, x: h.maxX + 5, z: h.minZ + 2, rotationDeg: 0 },
  ]);
  assert.equal(outOfBounds.ok, false);

  const unknownItem = validateHouseFurnitureList(h, [
    { uid: 'f1', itemId: 'nonexistent_chair', x: h.minX + 1, z: h.minZ + 1, rotationDeg: 0 },
  ]);
  assert.equal(unknownItem.ok, false);

  assert.ok(computeHouseSellRefund(h) > 0 && computeHouseSellRefund(h) < h.priceGold);
  assert.equal(computeMerchantSellPrice(100, 2), 90);
});

test('class-balanced bonus loot only references valid ITEMS and awards appropriate vocation drops', () => {
  for (const entry of CLASS_BALANCED_BONUS_LOOT) {
    assert.ok(ITEMS[entry.itemId], `Unknown bonus loot itemId: ${entry.itemId}`);
  }
  const knightDrops = rollClassBalancedBonusLoot(10, 'knight', false, () => 0.01);
  assert.ok(knightDrops.length >= 1);
  const sorcererDrops = rollClassBalancedBonusLoot(45, 'sorcerer', true, () => 0.01);
  assert.ok(sorcererDrops.some((d) => d.itemId === 'supreme_mana_potion' || d.itemId === 'spellfire_ring'));
});
