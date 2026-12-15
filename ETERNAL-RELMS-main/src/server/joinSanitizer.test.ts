import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createStarterCharacter, ITEMS, isAllowedGameplayRewardItem, type CharacterData } from '../shared/gameData.ts';
import { inspectRawJoinCharacterPayload, sanitizeCharacterOnJoin } from './joinSanitizer.ts';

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

  const junkInventory = createStarterCharacter('junk_inventory', 'JunkHero', 'knight');
  junkInventory.backpack = [
    { uid: 'junk-rod', itemId: 'fishing_rod', qty: 1 },
    { uid: 'junk-pack', itemId: 'leather_backpack', qty: 1 },
    { uid: 'junk-trophy', itemId: 'rat_tail', qty: 1 },
    { uid: 'junk-food', itemId: 'fish', qty: 1 },
    { uid: 'allowed-hp', itemId: 'health_potion', qty: 1 },
    { uid: 'allowed-shield', itemId: 'dwarven_shield', qty: 1 },
  ];
  const sanitizedJunk = sanitizeCharacterOnJoin({
    char: junkInventory,
    playerId: 'junk_inventory',
    onAudit: captureAudit,
  });
  assert.deepEqual(
    sanitizedJunk.sanitized.backpack.map(({ itemId }) => itemId),
    ['health_potion', 'dwarven_shield'],
    'Only health/mana potions and stat-bearing weapon, shield, and armor items stay in inventory'
  );
  assert.equal(isAllowedGameplayRewardItem(ITEMS.fishing_rod), false);
  assert.equal(isAllowedGameplayRewardItem(ITEMS.rat_meat), false);
  assert.equal(isAllowedGameplayRewardItem(ITEMS.arrows), false);
  assert.ok(
    Object.values(ITEMS)
      .filter((item) => ['weapon', 'shield', 'armor'].includes(item.category))
      .every((item) => (item.attack ?? 0) > 0 || (item.defense ?? 0) > 0 || (item.armor ?? 0) > 0),
    'Every weapon, shield, and armor definition must have a positive combat stat'
  );

  assert.equal(auditEvents.length, 2, 'Forged and junk inventories should each emit a security audit event');
  assert.equal(auditEvents[0].event, 'ws_join_sanitized');
  assert.equal(auditEvents[0].severity, 'security');
  assert.equal(auditEvents[1].event, 'ws_join_sanitized');
  assert.equal(auditEvents[1].severity, 'security');

  // 4. High XP with lower level syncs upward accurately
  const underLeveled = createStarterCharacter('xp_sync', 'SyncHero', 'paladin');
  underLeveled.xp = 183830; // level 60 XP
  underLeveled.level = 1;
  const resXp = sanitizeCharacterOnJoin({ char: underLeveled, playerId: 'xp_sync', onAudit: captureAudit });
  assert.equal(resXp.sanitized.level, 60);
  assert.equal(resXp.sanitized.maxHp, 1247);
  assert.equal(resXp.sanitized.maxMp, 1054);

  console.log('PASS: joinSanitizer verified against BAZANVAN, Aldric, all 4 starters, and forged join cheat cases.');
}

runTests();
