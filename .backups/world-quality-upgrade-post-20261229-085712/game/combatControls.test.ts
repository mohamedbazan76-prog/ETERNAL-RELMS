import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ACTION_QUEUE_TTL_MS,
  DEFAULT_AUTO_POTION_PREFS,
  consumeReadyPotion,
  consumeReadySpell,
  createCombatActionQueue,
  pickAutoPotionToDrink,
  pickBestHealthPotion,
  pickBestManaPotion,
  pickQuickHealAction,
  queuePotionAction,
  queueSpellAction,
  sanitizeAutoPotionPrefs,
} from './combatControls';
import { ITEMS, SPELLS, type BackpackSlot } from '../shared/gameData';

function makeSlot(uid: string, itemId: string, qty: number): BackpackSlot {
  return { uid, itemId, qty };
}

test('auto-potion prefs default OFF and clamp thresholds safely', () => {
  assert.equal(DEFAULT_AUTO_POTION_PREFS.autoPotionEnabled, false);
  assert.equal(DEFAULT_AUTO_POTION_PREFS.autoPotionMpEnabled, false);
  assert.deepEqual(sanitizeAutoPotionPrefs(undefined), DEFAULT_AUTO_POTION_PREFS);

  const clamped = sanitizeAutoPotionPrefs({
    autoPotionEnabled: true,
    autoPotionHpPct: 99,
    autoPotionMpEnabled: true,
    autoPotionMpPct: 2,
  });
  assert.equal(clamped.autoPotionEnabled, true);
  assert.equal(clamped.autoPotionHpPct, 85);
  assert.equal(clamped.autoPotionMpEnabled, true);
  assert.equal(clamped.autoPotionMpPct, 10);
});

test('best potion selector chooses highest available tier and respects Level 50+ strong potion gating', () => {
  const bp: BackpackSlot[] = [
    makeSlot('a', 'health_potion', 5),
    makeSlot('b', 'greater_health_potion', 0),
    makeSlot('c', 'supreme_health_potion', 2),
    makeSlot('d', 'mana_potion', 4),
    makeSlot('e', 'greater_mana_potion', 3),
  ];
  // Below Level 50, strong potions are skipped in favor of basic potions
  assert.equal(pickBestHealthPotion(bp, 30)?.itemId, 'health_potion');
  assert.equal(pickBestManaPotion(bp, 30)?.itemId, 'mana_potion');
  // At Level 50+, strong potions are unlocked while skipping empty stacks
  assert.equal(pickBestHealthPotion(bp, 50)?.itemId, 'supreme_health_potion');
  assert.equal(pickBestManaPotion(bp, 50)?.itemId, 'greater_mana_potion');
  assert.equal(pickBestHealthPotion([makeSlot('x', 'health_potion', 0)], 10), null);
});

test('quick heal prefers exura, falls back to HP potion, and queues when both are on cooldown', () => {
  const bp = [makeSlot('hp1', 'health_potion', 3)];
  const now = 10_000;

  // 1. Exura ready + enough mana -> cast exura
  const d1 = pickQuickHealAction({
    hp: 100,
    maxHp: 200,
    mp: 40,
    level: 10,
    backpack: bp,
    spellCooldowns: {},
    groupCooldowns: {},
    serverNowMs: now,
    clientNowMs: now,
    potionCooldownUntilMs: 0,
  });
  assert.deepEqual(d1, { kind: 'spell', spellId: 'exura' });

  // 2. Exura on CD -> drink HP potion immediately
  const d2 = pickQuickHealAction({
    hp: 100,
    maxHp: 200,
    mp: 40,
    level: 10,
    backpack: bp,
    spellCooldowns: { exura: now + 600 },
    groupCooldowns: {},
    serverNowMs: now,
    clientNowMs: now,
    potionCooldownUntilMs: 0,
  });
  assert.deepEqual(d2, { kind: 'potion', itemId: 'health_potion', uid: 'hp1' });

  // 3. Low mana -> drink HP potion immediately
  const d3 = pickQuickHealAction({
    hp: 100,
    maxHp: 200,
    mp: 5,
    level: 10,
    backpack: bp,
    spellCooldowns: {},
    groupCooldowns: {},
    serverNowMs: now,
    clientNowMs: now,
    potionCooldownUntilMs: 0,
  });
  assert.deepEqual(d3, { kind: 'potion', itemId: 'health_potion', uid: 'hp1' });

  // 4. Both on CD within queue window -> queue whichever expires first
  const d4 = pickQuickHealAction({
    hp: 100,
    maxHp: 200,
    mp: 40,
    level: 10,
    backpack: bp,
    spellCooldowns: { exura: now + 250 },
    groupCooldowns: {},
    serverNowMs: now,
    clientNowMs: now,
    potionCooldownUntilMs: now + 450,
  });
  assert.equal(d4.kind, 'queue_spell');

  const d5 = pickQuickHealAction({
    hp: 100,
    maxHp: 200,
    mp: 40,
    level: 10,
    backpack: bp,
    spellCooldowns: { exura: now + 500 },
    groupCooldowns: {},
    serverNowMs: now,
    clientNowMs: now,
    potionCooldownUntilMs: now + 180,
  });
  assert.equal(d5.kind, 'queue_potion');

  // 5. Nothing available
  const d6 = pickQuickHealAction({
    hp: 100,
    maxHp: 200,
    mp: 0,
    level: 10,
    backpack: [],
    spellCooldowns: {},
    groupCooldowns: {},
    serverNowMs: now,
    clientNowMs: now,
    potionCooldownUntilMs: 0,
  });
  assert.deepEqual(d6, { kind: 'none', reason: 'low_mana' });
});

test('auto-potion triggers only when enabled, alive, off cooldown, and below threshold', () => {
  const bp = [makeSlot('hp1', 'health_potion', 2), makeSlot('mp1', 'mana_potion', 2)];
  const now = 5_000;

  assert.equal(
    pickAutoPotionToDrink({
      prefs: DEFAULT_AUTO_POTION_PREFS,
      hp: 10,
      maxHp: 100,
      mp: 10,
      maxMp: 100,
      level: 10,
      backpack: bp,
      nowMs: now,
      potionCooldownUntilMs: 0,
    }),
    null
  );

  const prefs = {
    autoPotionEnabled: true,
    autoPotionHpPct: 45,
    autoPotionMpEnabled: true,
    autoPotionMpPct: 30,
  };

  assert.equal(
    pickAutoPotionToDrink({
      prefs,
      hp: 40,
      maxHp: 100,
      mp: 10,
      maxMp: 100,
      level: 10,
      backpack: bp,
      nowMs: now,
      potionCooldownUntilMs: 0,
    })?.itemId,
    'health_potion'
  );

  assert.equal(
    pickAutoPotionToDrink({
      prefs,
      hp: 90,
      maxHp: 100,
      mp: 25,
      maxMp: 100,
      level: 10,
      backpack: bp,
      nowMs: now,
      potionCooldownUntilMs: 0,
    })?.itemId,
    'mana_potion'
  );

  assert.equal(
    pickAutoPotionToDrink({
      prefs,
      hp: 30,
      maxHp: 100,
      mp: 20,
      maxMp: 100,
      level: 10,
      backpack: bp,
      nowMs: now,
      potionCooldownUntilMs: now + 500,
    }),
    null
  );

  assert.equal(
    pickAutoPotionToDrink({
      prefs,
      hp: 0,
      maxHp: 100,
      mp: 0,
      maxMp: 100,
      level: 10,
      backpack: bp,
      nowMs: now,
      potionCooldownUntilMs: 0,
    }),
    null
  );
});

test('action queue fires spell and potion immediately when cooldown clears and drops expired entries', () => {
  const q = createCombatActionQueue();
  const t0 = 20_000;
  const exura = SPELLS.exura;

  queueSpellAction(q, 'exura', t0);
  // Still on cooldown -> keep queued
  assert.equal(
    consumeReadySpell(q, t0 + 100, t0 + 100, { exura: t0 + 250 }, {}, exura.manaCost + 10, 10),
    null
  );
  assert.equal(q.spell?.spellId, 'exura');
  // Cooldown cleared -> fires and clears queue
  assert.equal(
    consumeReadySpell(q, t0 + 260, t0 + 260, { exura: t0 + 250 }, {}, exura.manaCost + 10, 10),
    'exura'
  );
  assert.equal(q.spell, null);

  // Stale spell expires cleanly
  queueSpellAction(q, 'exura', t0);
  assert.equal(
    consumeReadySpell(q, t0 + ACTION_QUEUE_TTL_MS + 1, t0 + ACTION_QUEUE_TTL_MS + 1, {}, {}, 100, 10),
    null
  );
  assert.equal(q.spell, null);

  // Potion queue wait + fire + expiry
  queuePotionAction(q, 'health_potion', t0);
  assert.equal(consumeReadyPotion(q, t0 + 150, t0 + 300), null);
  assert.equal(consumeReadyPotion(q, t0 + 310, t0 + 300), 'health_potion');
  assert.equal(q.potion, null);

  queuePotionAction(q, 'mana_potion', t0);
  assert.equal(consumeReadyPotion(q, t0 + ACTION_QUEUE_TTL_MS + 5, t0), null);
  assert.equal(q.potion, null);
});

test('server keeps authoritative cooldowns while allowing auto-attack during manual movement', () => {
  const serverSrc = fs.readFileSync('server.ts', 'utf8');
  // Server still enforces spell cooldowns and potion cooldown authoritatively
  assert.match(serverSrc, /if \(now < readyAt \|\| now < groupReadyAt\)/);
  assert.match(serverSrc, /if \(now - p\.lastPotionAt < 900\)/);
  // Auto-attack loop must not be blocked by manualMovePauseUntil
  const autoAtkBlock = serverSrc.match(/\/\/ Auto-Attack Loop[\s\S]{0,220}?\)/);
  assert.ok(autoAtkBlock, 'Auto-Attack Loop block should exist');
  assert.ok(!autoAtkBlock[0].includes('manualMovePauseUntil'), 'Auto-attack must fire while moving');
});

test('strong spells across all vocations and greater/supreme potions require Level 50+ while basic tiers remain accessible', () => {
  const strongSpellIds = [
    'exori_gran',
    'exori_mort',
    'exevo_gran_mas_flam',
    'exura_gran_mas_res',
    'exevo_mas_frigo',
    'exevo_gran_mas_tera',
    'exori_gran_con',
  ];
  for (const id of strongSpellIds) {
    assert.ok(SPELLS[id], `Spell ${id} should still exist`);
    assert.equal(SPELLS[id].minLevel, 50, `${id} should require Level 50`);
  }

  // Starter / basic spells remain accessible below Level 50
  assert.ok(SPELLS.exura.minLevel < 50);
  assert.ok(SPELLS.exori.minLevel < 50);
  assert.ok(SPELLS.exori_flam.minLevel < 50);
  assert.ok(SPELLS.exori_frigo.minLevel < 50);
  assert.ok(SPELLS.exori_san.minLevel < 50);

  // Strong potions require Level 50+ and preserve their exact heal stats
  assert.equal(ITEMS.greater_health_potion.minLevel, 50);
  assert.equal(ITEMS.greater_health_potion.healHp, 320);
  assert.equal(ITEMS.greater_mana_potion.minLevel, 50);
  assert.equal(ITEMS.greater_mana_potion.healMp, 240);
  assert.equal(ITEMS.supreme_health_potion.minLevel, 50);
  assert.equal(ITEMS.supreme_health_potion.healHp, 580);
  assert.equal(ITEMS.supreme_mana_potion.minLevel, 50);
  assert.equal(ITEMS.supreme_mana_potion.healMp, 420);

  // Basic potions remain usable below Level 50 with original stats
  assert.ok(!ITEMS.health_potion.minLevel || ITEMS.health_potion.minLevel < 50);
  assert.equal(ITEMS.health_potion.healHp, 110);
  assert.ok(!ITEMS.mana_potion.minLevel || ITEMS.mana_potion.minLevel < 50);
  assert.equal(ITEMS.mana_potion.healMp, 85);
});
