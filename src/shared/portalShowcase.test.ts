import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORLD_REGION_PRESETS,
  computeVocationProfileBars,
  filterSpellsByQueryAndVocation,
  getBreadcrumbTrail,
  searchRealmCodex,
} from './portalShowcase.ts';
import { WORLD_LANDMARKS } from './worldGrid.ts';

test('computeVocationProfileBars produces bounded 0-100 comparative stats from real vocation data', () => {
  const knightBars = computeVocationProfileBars('knight');
  const sorcererBars = computeVocationProfileBars('sorcerer');
  const paladinBars = computeVocationProfileBars('paladin');

  assert.equal(knightBars.length, 4);
  for (const bar of [...knightBars, ...sorcererBars, ...paladinBars]) {
    assert.ok(bar.pct > 0 && bar.pct <= 100, `${bar.id} pct ${bar.pct} out of range`);
    assert.ok(bar.valueLabel.length > 0);
  }

  const kSurv = knightBars.find((b) => b.id === 'survivability')!;
  const sSurv = sorcererBars.find((b) => b.id === 'survivability')!;
  assert.ok(kSurv.pct > sSurv.pct, 'Knight survivability should exceed Sorcerer survivability');

  const kMana = knightBars.find((b) => b.id === 'mana')!;
  const sMana = sorcererBars.find((b) => b.id === 'mana')!;
  assert.ok(sMana.pct > kMana.pct, 'Sorcerer mana pool should exceed Knight mana pool');

  const pReach = paladinBars.find((b) => b.id === 'reach')!;
  const kReach = knightBars.find((b) => b.id === 'reach')!;
  assert.ok(pReach.pct > kReach.pct, 'Paladin attack reach should exceed Knight reach');
});

test('searchRealmCodex finds bosses, items, quests, and locations with exact priority ranking', () => {
  const warlord = searchRealmCodex('Ironfist Warlord', 10);
  assert.ok(warlord.length > 0);
  assert.equal(warlord[0].kind, 'creature');
  assert.equal(warlord[0].title, 'Ironfist Warlord');

  const cathedral = searchRealmCodex('Forgotten Cathedral', 10);
  assert.ok(cathedral.some((r) => r.routePath === '/locations/forgotten-cathedral'));

  const exDefaults = searchRealmCodex('', 6);
  assert.equal(exDefaults.length, 6);
  assert.equal(exDefaults[0].routePath, '/world');
});

test('filterSpellsByQueryAndVocation filters by vocation and incantation words', () => {
  const exura = filterSpellsByQueryAndVocation('all', 'exura');
  assert.ok(exura.length >= 1);
  assert.ok(exura.some((s) => s.words.toLowerCase().includes('exura')));

  const knightSpells = filterSpellsByQueryAndVocation('knight', '');
  assert.ok(knightSpells.length > 0);
  assert.ok(knightSpells.every((s) => s.vocations.includes('knight')));
});

test('getBreadcrumbTrail returns clean navigational paths for nested routes', () => {
  const cath = getBreadcrumbTrail('/locations/forgotten-cathedral');
  assert.deepEqual(cath, [
    { label: 'Home', path: '/' },
    { label: 'World Atlas', path: '/world' },
    { label: 'The Forgotten Cathedral' },
  ]);

  const charTrail = getBreadcrumbTrail('/characters/Sir%20Aldric');
  assert.equal(charTrail[2].label, 'Sir Aldric');
});

test('WORLD_REGION_PRESETS every preset targets a real landmark with valid zoom and floor', () => {
  assert.ok(WORLD_REGION_PRESETS.length >= 6);
  const byId = new Map(WORLD_LANDMARKS.map((lm) => [lm.id, lm]));
  for (const preset of WORLD_REGION_PRESETS) {
    const lm = byId.get(preset.landmarkId);
    assert.ok(lm, `Missing landmark ${preset.landmarkId} for preset ${preset.id}`);
    assert.equal(lm.floor, preset.floor, `Floor mismatch on preset ${preset.id}`);
    assert.ok(preset.zoom >= 1.0 && preset.zoom <= 5.0, `Zoom out of bounds on preset ${preset.id}`);
  }
});
