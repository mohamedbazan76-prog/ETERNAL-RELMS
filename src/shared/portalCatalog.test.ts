import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ITEMS, MONSTER_TEMPLATES, QUESTS } from './gameData.ts';
import { CATHEDRAL_ITEMS, CATHEDRAL_MONSTERS } from './forgottenCathedral.ts';
import { IRONFIST_ITEMS, IRONFIST_MONSTERS } from './ironfistCamp.ts';
import {
  formatVocationsLabel,
  getItemChestSources,
  getItemDropSources,
  getItemObtainability,
  getMonsterCombatProfile,
  getMonsterRegionInfo,
  getQuestRegionInfo,
  getVocationDisplayName,
  PLAYABLE_VOCATION_ORDER,
} from './portalCatalog.ts';

test('vocation display names present Knight, Mage, Druid, and Paladin consistently', () => {
  assert.deepEqual(
    PLAYABLE_VOCATION_ORDER.map((id) => getVocationDisplayName(id)),
    ['Knight', 'Mage', 'Druid', 'Paladin']
  );
  assert.equal(formatVocationsLabel(['sorcerer']), 'Mage');
  assert.equal(formatVocationsLabel(['sorcerer', 'druid']), 'Mage · Druid');
  assert.equal(formatVocationsLabel(undefined), 'All Classes');
  assert.equal(formatVocationsLabel(['knight', 'sorcerer', 'druid', 'paladin']), 'All Classes');
});

test('all 131 monsters map accurately to regions and combat profiles, distinguishing Cathedral vs Ironfist Surface', () => {
  const monsters = Object.values(MONSTER_TEMPLATES);
  assert.equal(monsters.length, 131);

  let cathedralCount = 0;
  let ironfistCount = 0;

  for (const m of monsters) {
    const region = getMonsterRegionInfo(m.id, m.zone);
    const profile = getMonsterCombatProfile(m);
    assert.ok(region.label.length > 0);
    assert.ok(profile.rangeMeters > 0);

    if (m.id in CATHEDRAL_MONSTERS) {
      cathedralCount++;
      assert.equal(region.filterId, 'forgotten_cathedral');
      assert.equal(region.isSurface, false);
      assert.equal(region.locationPath, '/locations/forgotten-cathedral');
    }
    if (m.id in IRONFIST_MONSTERS) {
      ironfistCount++;
      assert.equal(region.filterId, 'ironfist_camp');
      assert.equal(region.isSurface, true);
      assert.equal(region.locationPath, '/locations/ironfist-camp');
    }
  }

  assert.equal(cathedralCount, 10);
  assert.equal(ironfistCount, 7);
});

test('all 242 items derive accurate shop vs loot obtainability and drop/chest references', () => {
  const allItems = Object.values(ITEMS);
  assert.equal(allItems.length, 242);

  for (const id of Object.keys(CATHEDRAL_ITEMS)) {
    const obt = getItemObtainability(id);
    assert.equal(obt.canBuyInShop, false, `Cathedral item ${id} must not be shop-buyable`);
    assert.equal(obt.isShopBlocked, true);
  }

  for (const id of Object.keys(IRONFIST_ITEMS)) {
    const obt = getItemObtainability(id);
    assert.equal(obt.canBuyInShop, false, `Ironfist item ${id} must not be shop-buyable`);
    assert.equal(obt.isShopBlocked, true);
  }

  // Known world drops and chests resolve properly
  assert.ok(getItemDropSources('cathedral_vesper_staff').length > 0);
  assert.ok(getItemChestSources('ironfist_rivet_bow').length > 0);
});

test('every quest maps to a valid region and location route', () => {
  assert.equal(QUESTS.length, 22);
  for (const q of QUESTS) {
    const info = getQuestRegionInfo(q);
    assert.ok(info.label.length > 0);
    assert.ok(info.locationPath.startsWith('/'));
  }
});

test('100% of ITEMS have explicit bespoke icon handlers in ItemIcon.tsx', () => {
  const src = fs.readFileSync(path.resolve('src/components/ItemIcon.tsx'), 'utf8');
  const missing: string[] = [];
  for (const id of Object.keys(ITEMS)) {
    if (!src.includes(`case '${id}':`)) {
      missing.push(id);
    }
  }
  assert.deepEqual(missing, [], `Items missing bespoke SVG cases: ${missing.join(', ')}`);
});
