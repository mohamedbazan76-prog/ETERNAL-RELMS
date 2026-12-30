import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createStarterCharacter, type CharacterData } from '../shared/gameData.ts';
import {
  canSellInventoryItem,
  filterJunkInventorySlots,
  inspectRawJoinCharacterPayload,
  isUnsellableOrJunkItem,
  sanitizeCharacterOnJoin,
} from './joinSanitizer.ts';

function runTests(): void {
  const auditEvents: { event: string; actor: string; detail: string; severity?: string }[] = [];
  const captureAudit = (
    event: string,
    actor: string,
    detail: string,
    severity?: 'info' | 'warn' | 'security'
  ) => {
    auditEvents.push({ event, actor, detail, severity });
  };

  // 1. All 4 vocations starter characters pass with ZERO findings
  for (const voc of ['knight', 'sorcerer', 'druid', 'paladin'] as const) {
    const starter = createStarterCharacter(`test_${voc}`, 'StarterHero', voc);
    const before = JSON.stringify(starter);
    const { findings } = sanitizeCharacterOnJoin({ char: starter, playerId: starter.id, onAudit: captureAudit });
    assert.equal(findings.length, 0, `Starter ${voc} should produce 0 findings: ${findings.join('; ')}`);
    assert.equal(JSON.stringify(starter), before, `Starter ${voc} should be untouched`);
  }

  // 2. Existing BAZANVAN & Aldric in data/world-state.json pass with ZERO findings and ZERO mutations
  const wsPath = path.resolve(process.cwd(), 'data/world-state.json');
  const ws = JSON.parse(fs.readFileSync(wsPath, 'utf8')) as { sessions?: Record<string, CharacterData> };
  for (const id of ['ch_mx1l2c7k_4db0de', 'MldX8WXNCce0FdrqvrCf6HINrkd2']) {
    const original = ws.sessions?.[id];
    assert.ok(original, `Expected ${id} in data/world-state.json`);
    const clone = JSON.parse(JSON.stringify(original)) as CharacterData;
    const before = JSON.stringify(clone);
    const { findings } = sanitizeCharacterOnJoin({ char: clone, playerId: id, onAudit: captureAudit });
    assert.equal(findings.length, 0, `${original.name} (${id}) should produce 0 findings: ${findings.join('; ')}`);
    assert.equal(JSON.stringify(clone), before, `${original.name} (${id}) must remain byte-for-byte identical`);
  }
  assert.equal(auditEvents.length, 0, 'No audit logs should be emitted for clean characters');

  // 3. Forged / impossible values are removed/reset and audited
  const hacked = createStarterCharacter('cheater_1', 'Hacker', 'knight');
  hacked.level = 99; // impossible vs xp=0
  hacked.xp = 0;
  hacked.gold = -500;
  hacked.bankGold = 5_000_000_000;
  hacked.blessings = 9;
  hacked.ammoCount = 250; // orphaned & >100
  hacked.equipment = {
    weapon: 'sovereign_warbow', // paladin-only & lv28!
    armor: 'plate_armor',
    head: 'fake_hacked_helmet', // unknown item ID
    legs: 'spike_sword', // wrong slot (weapon in legs)
    backpack: 'leather_backpack',
  };
  hacked.backpack = [
    { uid: 'bp-1', itemId: 'health_potion', qty: 999 }, // stack > 100
    { uid: 'bp-2', itemId: 'spike_sword', qty: 5 }, // non-stackable > 1
    { uid: 'bp-3', itemId: 'nonexistent_item', qty: 1 }, // unknown item ID
    { uid: 'bp-4', itemId: 'mana_potion', qty: 0 }, // invalid qty <= 0
  ];
  hacked.depot = new Array(42).fill(null).map((_, i) => ({
    uid: `dp-${i}`,
    itemId: 'health_potion',
    qty: 1,
  }));

  // Inspect raw client payload first
  const rawFindings = inspectRawJoinCharacterPayload(hacked);
  assert.ok(rawFindings.length >= 8, `Expected multiple raw payload findings, got ${rawFindings.length}`);

  const { sanitized, findings } = sanitizeCharacterOnJoin({
    char: hacked,
    playerId: 'cheater_1',
    onAudit: captureAudit,
  });
  assert.ok(findings.length >= 10, `Expected >= 10 sanitization fixes, got ${findings.length}`);
  assert.equal(sanitized.level, 1, 'Level must be reset to match xp=0');
  assert.equal(sanitized.gold, 0, 'Negative gold must be reset to 0');
  assert.equal(sanitized.bankGold, 999_999_999, 'Excessive bankGold must be clamped');
  assert.equal(sanitized.blessings, 5, 'Blessings must be clamped to 5');
  assert.equal(sanitized.ammoCount, 0, 'Orphaned ammoCount must be reset to 0');
  assert.equal(sanitized.equipment.weapon, undefined, 'Wrong-vocation/over-level weapon must be removed');
  assert.equal(sanitized.equipment.head, undefined, 'Unknown head item must be removed');
  assert.equal(sanitized.equipment.legs, undefined, 'Slot-mismatched legs item must be removed');
  assert.equal(sanitized.equipment.armor, 'plate_armor', 'Valid plate_armor for knight Lv1 stays equipped');
  assert.equal(sanitized.backpack.length, 2, 'Unknown & qty<=0 items removed; valid items kept');
  assert.equal(sanitized.backpack[0].qty, 100, 'Potion stack clamped to maxStack=100');
  assert.equal(sanitized.backpack[1].qty, 1, 'Non-stackable sword stack clamped to maxStack=1');
  assert.equal(sanitized.depot.length, 40, 'Depot truncated to 40 slots');

  assert.equal(auditEvents.length, 1, 'Exactly 1 security audit event should be emitted');
  assert.equal(auditEvents[0].event, 'ws_join_sanitized');
  assert.equal(auditEvents[0].severity, 'security');

  // 4. High XP with lower level syncs upward accurately
  const underLeveled = createStarterCharacter('xp_sync', 'SyncHero', 'paladin');
  underLeveled.xp = 183830; // level 60 XP
  underLeveled.level = 1;
  const resXp = sanitizeCharacterOnJoin({ char: underLeveled, playerId: 'xp_sync', onAudit: captureAudit });
  assert.equal(resXp.sanitized.level, 60);
  assert.equal(resXp.sanitized.maxHp, 1247);
  assert.equal(resXp.sanitized.maxMp, 1054);

  // 5. Junk filtering and sell prevention
  // Willow fishing rod is detected as junk/protected tool and cannot be sold
  assert.equal(isUnsellableOrJunkItem('fishing_rod'), true, 'fishing_rod must be unsellable junk');
  const rodSell = canSellInventoryItem('fishing_rod');
  assert.equal(rodSell.allowed, false, 'fishing_rod sale must be prevented');

  // Monster trophies/loot cannot be sold
  assert.equal(isUnsellableOrJunkItem('rat_tail'), true, 'rat_tail is trophy junk');
  assert.equal(isUnsellableOrJunkItem('wolf_pelt'), true, 'wolf_pelt is trophy junk');
  assert.equal(canSellInventoryItem('rat_tail').allowed, false, 'rat_tail sale must be prevented');
  assert.equal(canSellInventoryItem('wolf_pelt').allowed, false, 'wolf_pelt sale must be prevented');

  // Combat equipment and consumables are NOT unsellable junk
  assert.equal(isUnsellableOrJunkItem('plate_armor'), false, 'plate_armor is combat gear');
  assert.equal(isUnsellableOrJunkItem('spike_sword'), false, 'spike_sword is weapon');
  assert.equal(isUnsellableOrJunkItem('cooked_fish'), false, 'cooked_fish is food consumable');
  assert.equal(isUnsellableOrJunkItem('health_potion'), false, 'health_potion is consumable');
  assert.equal(isUnsellableOrJunkItem('mana_potion'), false, 'mana_potion is consumable');
  assert.equal(canSellInventoryItem('plate_armor').allowed, true, 'plate_armor can be sold');
  assert.equal(
    canSellInventoryItem({
      id: 'quest_relic_test',
      name: 'Quest Relic',
      category: 'weapon',
      price: 100,
      weight: 1,
      rarity: 'rare',
      tradeable: false,
      description: 'Test bound item',
    }).allowed,
    false,
    'non-tradeable item sale must be prevented'
  );
  assert.equal(
    canSellInventoryItem({
      id: 'zero_value_test',
      name: 'Worthless Token',
      category: 'weapon',
      price: 0,
      sellValue: 0,
      weight: 1,
      rarity: 'common',
      description: 'Test zero value item',
    }).allowed,
    false,
    'zero-value item sale must be prevented'
  );

  // filterJunkInventorySlots filters out willow rod and trophies, keeps gear and consumables
  const mixedBackpack = [
    { uid: 's1', itemId: 'fishing_rod', qty: 1 },
    { uid: 's2', itemId: 'health_potion', qty: 5 },
    { uid: 's3', itemId: 'cooked_fish', qty: 2 },
    { uid: 's4', itemId: 'rat_tail', qty: 10 },
    { uid: 's5', itemId: 'spike_sword', qty: 1 },
  ];
  const filtered = filterJunkInventorySlots(mixedBackpack);
  assert.equal(filtered.length, 3, 'Filtered backpack should keep 3 non-junk items');
  assert.deepEqual(filtered.map((s) => s.itemId), ['health_potion', 'cooked_fish', 'spike_sword']);

  console.log('PASS: joinSanitizer verified against BAZANVAN, Aldric, all 4 starters, forged join cheat cases, and junk sell prevention.');
}

runTests();
