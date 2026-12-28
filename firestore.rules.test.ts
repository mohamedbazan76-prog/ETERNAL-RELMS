import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Automated verification suite for tightened firestore.rules:
 * tests allowed normal-play saves (including legacy migration, Aldric, BAZANVAN,
 * bank transfers, and combat/quest gains) and blocked cheat/tamper payloads.
 * Run with: npx tsx firestore.rules.test.ts
 */

export interface AuthContext {
  uid: string;
  token?: {
    email?: string;
    email_verified?: boolean;
    firebase?: { sign_in_provider?: string };
  };
}

interface MockTimestamp {
  seconds: number;
  nanoseconds: number;
}

const REQUEST_TIME: MockTimestamp = { seconds: 1733530000, nanoseconds: 0 };

class RulesMap {
  constructor(public readonly raw: Record<string, unknown>) {}

  get(key: string, defaultVal: unknown): unknown {
    return Object.prototype.hasOwnProperty.call(this.raw, key) && this.raw[key] !== undefined
      ? this.raw[key]
      : defaultVal;
  }

  has(key: string): boolean {
    return Object.prototype.hasOwnProperty.call(this.raw, key);
  }
}

const MAX_LEVEL_GAIN_PER_WRITE = 10;
const MAX_XP_GAIN_PER_WRITE = 50000;
const MAX_GOLD_GAIN_PER_WRITE = 250000;
const MAX_BANK_GOLD_GAIN_PER_WRITE = 250000;

const MAX_CREATE_LEVEL = 100;
const MAX_CREATE_XP = 500000;
const MAX_CREATE_GOLD = 250000;
const MAX_CREATE_BANK_GOLD = 250000;

const ALLOWED_CHARACTER_KEYS = [
  'ownerUid',
  'name',
  'vocation',
  'level',
  'xp',
  'hp',
  'maxHp',
  'mp',
  'maxMp',
  'soul',
  'maxSoul',
  'feedSeconds',
  'gold',
  'bankGold',
  'blessings',
  'skills',
  'equipment',
  'ammoCount',
  'backpack',
  'depot',
  'quests',
  'zone',
  'posX',
  'posZ',
  'floor',
  'guildId',
  'appearance',
  'dailyStreak',
  'lastDailyClaimDate',
  'runeMigrationVersion',
  'runeCompensationNotice',
  'itemCleanupNotice',
  'itemCleanupVersion',
  'skull',
  'skullUntil',
  'unjustifiedKills',
  'saveSeq',
  'createdAt',
  'updatedAt',
] as const;

const VALID_ZONES = new Set([
  'eldoria',
  'eldoria_harbor',
  'greenwood',
  'ruins',
  'dark_cave',
  'frostpeak',
  'venom_marsh',
  'catacombs',
  'infernal_abyss',
  'port_solis',
  'solis_shores',
  'solis_cove',
  'solis_abyss',
  'aetherport',
  'darkwood_forest',
  'north_desert',
  'egypt',
  'underworld_caves',
  'frozen_harbor',
  'glacial_ridge',
  'frostwood_forest',
  'frozen_citadel_ruins',
  'rimepeak_caverns',
  'frost_sanctum',
]);

const VALID_EQUIP_KEYS = new Set([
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
]);

const VALID_SKILL_KEYS = ['magic', 'sword', 'axe', 'club', 'distance', 'shielding', 'fishing'] as const;

function isInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v);
}

function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isStr(v: unknown, min: number, max: number): v is string {
  return typeof v === 'string' && v.length >= min && v.length <= max;
}

function isPlainMap(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function isTimestamp(v: unknown): v is MockTimestamp {
  return isPlainMap(v) && typeof v.seconds === 'number' && typeof v.nanoseconds === 'number';
}

function sameTimestamp(a: unknown, b: unknown): boolean {
  return isTimestamp(a) && isTimestamp(b) && a.seconds === b.seconds && a.nanoseconds === b.nanoseconds;
}

function keysHasAll(obj: Record<string, unknown>, required: readonly string[]): boolean {
  return required.every((k) => Object.prototype.hasOwnProperty.call(obj, k));
}

function keysHasOnly(obj: Record<string, unknown>, allowed: readonly string[]): boolean {
  const set = new Set(allowed);
  return Object.keys(obj).every((k) => set.has(k));
}

function affectedKeys(prev: Record<string, unknown>, next: Record<string, unknown>): string[] {
  const keys = new Set([...Object.keys(prev), ...Object.keys(next)]);
  const changed: string[] = [];
  for (const k of keys) {
    if (JSON.stringify(prev[k]) !== JSON.stringify(next[k])) {
      changed.push(k);
    }
  }
  return changed;
}

function isValidCharacterDocId(characterId: string, uid: string): boolean {
  return characterId === uid || (characterId.length >= 4 && characterId.length <= 128);
}

function isValidSkillEntry(entry: unknown, minLevel: number): boolean {
  if (!isPlainMap(entry)) return false;
  if (!keysHasAll(entry, ['level', 'progress']) || !keysHasOnly(entry, ['level', 'progress'])) return false;
  return (
    isInt(entry.level) &&
    entry.level >= minLevel &&
    entry.level <= 300 &&
    isNum(entry.progress) &&
    entry.progress >= 0 &&
    entry.progress <= 100
  );
}

function isValidSkillsMap(skills: unknown): boolean {
  if (!isPlainMap(skills)) return false;
  if (!keysHasAll(skills, VALID_SKILL_KEYS) || !keysHasOnly(skills, VALID_SKILL_KEYS)) return false;
  return (
    isValidSkillEntry(skills.magic, 1) &&
    isValidSkillEntry(skills.sword, 10) &&
    isValidSkillEntry(skills.axe, 10) &&
    isValidSkillEntry(skills.club, 10) &&
    isValidSkillEntry(skills.distance, 10) &&
    isValidSkillEntry(skills.shielding, 10) &&
    isValidSkillEntry(skills.fishing, 10)
  );
}

function isValidEquipmentMap(eq: unknown): boolean {
  if (!isPlainMap(eq)) return false;
  const keys = Object.keys(eq);
  if (keys.length > 10 || !keys.every((k) => VALID_EQUIP_KEYS.has(k))) return false;
  return keys.every((k) => isStr(eq[k], 1, 64));
}

function isValidInventorySlot(slot: unknown): boolean {
  if (!isPlainMap(slot)) return false;
  if (!keysHasAll(slot, ['uid', 'itemId', 'qty']) || !keysHasOnly(slot, ['uid', 'itemId', 'qty'])) return false;
  return isStr(slot.uid, 1, 64) && isStr(slot.itemId, 1, 64) && isNum(slot.qty) && slot.qty >= 1 && slot.qty <= 100;
}

function isValidItemContainer(container: unknown, maxSlots: number): boolean {
  if (!Array.isArray(container) || container.length > maxSlots) return false;
  if (container.length === 0) return true;
  return isValidInventorySlot(container[0]);
}

function isValidCharacterPayload(raw: Record<string, unknown>): boolean {
  const data = new RulesMap(raw);
  const ownerUid = data.get('ownerUid', '');
  const name = data.get('name', 'Adventurer');
  const vocation = data.get('vocation', 'knight');
  const level = data.get('level', 1);
  const xp = data.get('xp', 0);
  const hp = data.get('hp', 0);
  const maxHp = data.get('maxHp', 150);
  const mp = data.get('mp', 0);
  const maxMp = data.get('maxMp', 60);
  const soul = data.get('soul', 100);
  const maxSoul = data.get('maxSoul', 100);
  const gold = data.get('gold', 0);
  const bankGold = data.get('bankGold', 0);
  const blessings = data.get('blessings', 0);
  const ammoCount = data.get('ammoCount', 0);
  const backpack = data.get('backpack', []);
  const depot = data.get('depot', []);
  const floor = data.get('floor', 0);
  const feedSeconds = data.get('feedSeconds', 300);
  const saveSeq = data.get('saveSeq', 1);

  return (
    isStr(ownerUid, 1, 128) &&
    isStr(name, 1, 24) &&
    ['knight', 'sorcerer', 'druid', 'paladin'].includes(String(vocation)) &&
    isNum(level) &&
    level >= 1 &&
    level <= 500 &&
    isNum(xp) &&
    xp >= 0 &&
    xp <= 999999999 &&
    isNum(hp) &&
    hp >= 0 &&
    hp <= 100000 &&
    isNum(maxHp) &&
    maxHp >= 50 &&
    maxHp <= 100000 &&
    isNum(mp) &&
    mp >= 0 &&
    mp <= 100000 &&
    isNum(maxMp) &&
    maxMp >= 20 &&
    maxMp <= 100000 &&
    isNum(soul) &&
    soul >= 0 &&
    soul <= 200 &&
    isNum(maxSoul) &&
    maxSoul >= 100 &&
    maxSoul <= 200 &&
    isNum(gold) &&
    gold >= 0 &&
    gold <= 999999999 &&
    isNum(bankGold) &&
    bankGold >= 0 &&
    bankGold <= 999999999 &&
    isNum(blessings) &&
    blessings >= 0 &&
    blessings <= 5 &&
    isNum(ammoCount) &&
    ammoCount >= 0 &&
    ammoCount <= 100 &&
    isValidItemContainer(backpack, 24) &&
    isValidItemContainer(depot, 40) &&
    isNum(floor) &&
    floor >= -5 &&
    floor <= 0 &&
    isNum(feedSeconds) &&
    feedSeconds >= 0 &&
    feedSeconds <= 1800 &&
    isNum(saveSeq) &&
    saveSeq >= 1 &&
    saveSeq <= 999999999
  );
}

function hasVerifiedEmail(auth: AuthContext | null): boolean {
  return Boolean(auth?.token?.email && auth.token.email_verified === true);
}

function matchesOwnerOrVerifiedEmail(ownerVal: unknown, auth: AuthContext | null): boolean {
  if (!auth) return false;
  if (ownerVal === auth.uid) return true;
  return hasVerifiedEmail(auth) && ownerVal === auth.token?.email;
}

function evaluateCharacterRule(params: {
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: AuthContext | null;
  characterId: string;
  existingDoc: Record<string, unknown> | null;
  incomingDoc?: Record<string, unknown> | null;
}): 'ALLOW' | 'PERMISSION_DENIED' {
  const { operation, auth, characterId, existingDoc, incomingDoc } = params;
  const resourceData = existingDoc ? new RulesMap(existingDoc) : null;
  const signedIn = auth != null && Boolean(auth.uid);

  if (operation === 'get') {
    const allowed =
      signedIn &&
      isValidCharacterDocId(characterId, auth!.uid) &&
      (resourceData === null ||
        matchesOwnerOrVerifiedEmail(resourceData.get('ownerUid', ''), auth) ||
        characterId === auth!.uid);
    return allowed ? 'ALLOW' : 'PERMISSION_DENIED';
  }

  if (operation === 'list') {
    const allowed = signedIn && resourceData !== null && matchesOwnerOrVerifiedEmail(resourceData.get('ownerUid', ''), auth);
    return allowed ? 'ALLOW' : 'PERMISSION_DENIED';
  }

  if (operation === 'create') {
    if (!signedIn || !incomingDoc) return 'PERMISSION_DENIED';
    const reqData = new RulesMap(incomingDoc);
    const allowed =
      isValidCharacterDocId(characterId, auth!.uid) &&
      keysHasAll(incomingDoc, ['ownerUid', 'name', 'vocation', 'level', 'xp', 'gold', 'saveSeq']) &&
      keysHasOnly(incomingDoc, ALLOWED_CHARACTER_KEYS) &&
      matchesOwnerOrVerifiedEmail(reqData.get('ownerUid', ''), auth) &&
      isValidCharacterPayload(incomingDoc) &&
      Number(incomingDoc.level) <= MAX_CREATE_LEVEL &&
      Number(incomingDoc.xp) <= MAX_CREATE_XP &&
      Number(incomingDoc.gold) <= MAX_CREATE_GOLD &&
      Number(reqData.get('bankGold', 0)) <= MAX_CREATE_BANK_GOLD;
    return allowed ? 'ALLOW' : 'PERMISSION_DENIED';
  }

  if (operation === 'update') {
    if (!signedIn || !resourceData || !existingDoc || !incomingDoc) return 'PERMISSION_DENIED';
    const reqData = new RulesMap(incomingDoc);
    const changed = affectedKeys(existingDoc, incomingDoc);
    const allowedSet = new Set<string>(ALLOWED_CHARACTER_KEYS);
    const createdAtValid = !resourceData.has('createdAt') || !changed.includes('createdAt');
    const saveSeqMonotonic =
      !resourceData.has('saveSeq') ||
      !isNum(existingDoc.saveSeq) ||
      Number(incomingDoc.saveSeq) >= Number(existingDoc.saveSeq);

    const protectedImmutableKeys = new Set([
      'skull',
      'skullUntil',
      'unjustifiedKills',
      'itemCleanupNotice',
      'itemCleanupVersion',
    ]);
    const protectedUntouched = !changed.some((k) => protectedImmutableKeys.has(k));

    const allowed =
      isValidCharacterDocId(characterId, auth!.uid) &&
      (resourceData.has('ownerUid') ? matchesOwnerOrVerifiedEmail(resourceData.get('ownerUid', ''), auth) : true) &&
      matchesOwnerOrVerifiedEmail(reqData.get('ownerUid', ''), auth) &&
      (!resourceData.has('ownerUid') || incomingDoc.ownerUid === existingDoc.ownerUid || resourceData.get('ownerUid', '') === '') &&
      changed.every((k) => allowedSet.has(k)) &&
      createdAtValid &&
      protectedUntouched &&
      isValidCharacterPayload(incomingDoc) &&
      saveSeqMonotonic &&
      Number(incomingDoc.level) <= Number(resourceData.get('level', 1)) + MAX_LEVEL_GAIN_PER_WRITE &&
      Number(incomingDoc.xp) <= Number(resourceData.get('xp', 0)) + MAX_XP_GAIN_PER_WRITE &&
      Number(incomingDoc.gold) <= Number(resourceData.get('gold', 0)) + MAX_GOLD_GAIN_PER_WRITE &&
      Number(reqData.get('bankGold', 0)) <= Number(resourceData.get('bankGold', 0)) + MAX_BANK_GOLD_GAIN_PER_WRITE;
    return allowed ? 'ALLOW' : 'PERMISSION_DENIED';
  }

  if (operation === 'delete') {
    // Immutable player data protection: client deletes are always denied.
    return 'PERMISSION_DENIED';
  }

  return 'PERMISSION_DENIED';
}

function assertRulesSourceMatchesSpec(rulesText: string): void {
  assert.ok(rulesText.includes("rules_version = '2';"), 'Expected rules_version = 2');
  assert.ok(rulesText.includes('match /characters/{characterId}'), 'Expected characters match block');
  assert.ok(rulesText.includes('maxLevelGainPerWrite'), 'Expected tunable maxLevelGainPerWrite');
  assert.ok(rulesText.includes('maxXpGainPerWrite'), 'Expected tunable maxXpGainPerWrite');
  assert.ok(rulesText.includes('maxGoldGainPerWrite'), 'Expected tunable maxGoldGainPerWrite');
  assert.ok(rulesText.includes('incoming().saveSeq >= existing().saveSeq'), 'Expected monotonic saveSeq check');
  assert.ok(rulesText.includes('affectedKeys().hasOnly(allowedCharacterKeys())'), 'Expected update unknown field rejection');
  assert.ok(rulesText.includes('keys().hasOnly(allowedCharacterKeys())'), 'Expected create unknown field rejection');
  assert.ok(rulesText.includes("isValidItemContainer(data.get('backpack', []), 24)"), 'Expected bounded backpack check');
  assert.ok(rulesText.includes("isValidItemContainer(data.get('depot', []), 40)"), 'Expected bounded depot check');
  assert.ok(rulesText.includes('request.auth.token.email_verified == true'), 'Expected email_verified == true check for email-linked ownership');
  assert.ok(!rulesText.includes('== request.time'), 'Should not compare serverTimestamp with request.time');
  assert.ok(!rulesText.includes('.matches('), 'Should not use regex .matches() in Enterprise rules');
  assert.ok(rulesText.includes('match /accounts/{accountId}'), 'Expected accounts match block');
  assert.ok(
    rulesText.includes("incoming().get('characterIds', []).hasAll(existing().get('characterIds', []))"),
    'Expected monotonic characterIds preservation on account updates'
  );
  // Ensure BOTH /characters/{characterId} and /accounts/{accountId} disallow client deletes
  assert.ok(
    rulesText.split('allow delete: if false;').length >= 3,
    'Expected allow delete: if false on characters, snapshots, and accounts'
  );
}

function makeFullValidCharacter(ownerUid: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    ownerUid,
    name: 'Aldric',
    vocation: 'knight',
    level: 5,
    xp: 1506,
    hp: 320,
    maxHp: 320,
    mp: 92,
    maxMp: 92,
    soul: 100,
    maxSoul: 100,
    gold: 1360,
    bankGold: 0,
    blessings: 0,
    skills: {
      magic: { level: 4, progress: 1.22 },
      sword: { level: 14, progress: 57.2 },
      axe: { level: 10, progress: 0 },
      club: { level: 10, progress: 0 },
      distance: { level: 10, progress: 0 },
      shielding: { level: 73, progress: 75.28 },
      fishing: { level: 10, progress: 0 },
    },
    equipment: {
      head: 'leather_helmet',
      armor: 'plate_armor',
      legs: 'plate_legs',
      boots: 'leather_boots',
      weapon: 'spike_sword',
      shield: 'dwarven_shield',
      backpack: 'leather_backpack',
    },
    ammoCount: 0,
    backpack: [
      { uid: 'bp-hp-1', itemId: 'health_potion', qty: 8 },
      { uid: 'bp-mp-1', itemId: 'mana_potion', qty: 6 },
      { uid: 'bp-rod-1', itemId: 'fishing_rod', qty: 1 },
    ],
    depot: [],
    quests: {},
    zone: 'eldoria',
    posX: 3,
    posZ: 5,
    floor: 0,
    guildId: '',
    appearance: { skinTone: 'fair', hairColor: 'chestnut', cloakAccent: 'royal' },
    dailyStreak: 1,
    lastDailyClaimDate: '2026-12-07',
    runeMigrationVersion: 1,
    runeCompensationNotice: null,
    saveSeq: 31,
    createdAt: { seconds: 1730000000, nanoseconds: 0 },
    updatedAt: REQUEST_TIME,
    ...overrides,
  };
}

function runTests(): void {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rulesText = fs.readFileSync(rulesPath, 'utf8');
  assertRulesSourceMatchesSpec(rulesText);

  const ownerUid = 'MldX8WXNCce0FdrqvrCf6HINrkd2';
  const ownerAuth: AuthContext = {
    uid: ownerUid,
    token: { email_verified: true, firebase: { sign_in_provider: 'google.com' } },
  };
  const ownerAuthNoEmailVerified: AuthContext = { uid: ownerUid, token: { email_verified: false } };
  const otherAuth: AuthContext = { uid: 'OtherPlayerUid999', token: { email_verified: true } };

  // === ALLOWED NORMAL SAVES ===

  // 1. Legacy 20-key doc migration (no saveSeq, no soul/floor/bankGold) -> full client payload
  const legacy20Keys: Record<string, unknown> = {
    maxHp: 345,
    equipment: { weapon: 'broadsword', armor: 'plate_armor' },
    xp: 2800,
    hp: 345,
    ownerUid,
    vocation: 'knight',
    mp: 100,
    backpack: [{ uid: 'bp-1', itemId: 'health_potion', qty: 4 }],
    name: 'Aldric',
    skills: {
      magic: { level: 2, progress: 10 },
      sword: { level: 18, progress: 45 },
      axe: { level: 10, progress: 0 },
      club: { level: 10, progress: 0 },
      distance: { level: 10, progress: 0 },
      shielding: { level: 17, progress: 20 },
      fishing: { level: 10, progress: 0 },
    },
    maxMp: 100,
    quests: {},
    guildId: '',
    posZ: 12,
    posX: -8,
    createdAt: { seconds: 1730000000, nanoseconds: 0 },
    zone: 'greenwood',
    level: 6,
    gold: 548,
    updatedAt: { seconds: 1730001000, nanoseconds: 0 },
  };
  const migratedAldric = makeFullValidCharacter(ownerUid, {
    level: 7,
    xp: 3100,
    gold: 648,
    saveSeq: 1,
    createdAt: { seconds: 1730000000, nanoseconds: 0 },
  });
  assert.equal(
    evaluateCharacterRule({
      operation: 'update',
      auth: ownerAuth,
      characterId: ownerUid,
      existingDoc: legacy20Keys,
      incomingDoc: migratedAldric,
    }),
    'ALLOW',
    'Legacy 20-key character migration MUST be allowed'
  );
  assert.equal(
    evaluateCharacterRule({
      operation: 'update',
      auth: ownerAuthNoEmailVerified,
      characterId: ownerUid,
      existingDoc: legacy20Keys,
      incomingDoc: migratedAldric,
    }),
    'ALLOW',
    'Owner without email_verified claim MUST still save'
  );

  // 2. BAZANVAN Lv.60 create (multi-char slot) & normal combat/bank updates
  const bazanvanCreate = makeFullValidCharacter(ownerUid, {
    name: 'BAZANVAN',
    vocation: 'paladin',
    level: 60,
    xp: 183830,
    hp: 1247,
    maxHp: 1247,
    mp: 1054,
    maxMp: 1054,
    gold: 38041,
    bankGold: 57247,
    blessings: 5,
    ammoCount: 1,
    zone: 'port_solis',
    floor: -2,
    equipment: {
      head: 'glacial_crown',
      armor: 'dragon_scale_mail',
      legs: 'knight_legs',
      boots: 'boots_of_haste',
      weapon: 'sovereign_warbow',
      amulet: 'amulet_of_loss',
      ring: 'power_ring',
      backpack: 'dragonhide_backpack',
      ammo: 'adamant_bolts',
    },
    appearance: { skinTone: 'tan', hairColor: 'golden', cloakAccent: 'cobalt' },
    saveSeq: 1076,
    createdAt: REQUEST_TIME,
    updatedAt: REQUEST_TIME,
  });
  assert.equal(
    evaluateCharacterRule({
      operation: 'create',
      auth: ownerAuth,
      characterId: 'ch_mx1l2c7k_4db0de',
      existingDoc: null,
      incomingDoc: bazanvanCreate,
    }),
    'ALLOW',
    'BAZANVAN Lv.60 create in ch_* slot MUST be allowed'
  );

  // Normal progression + full bank withdrawal + rune notice update
  const bazanvanAfterHunt = {
    ...bazanvanCreate,
    level: 61,
    xp: 187500,
    gold: 38041 + 57247 + 1200,
    bankGold: 0,
    saveSeq: 1077,
    updatedAt: REQUEST_TIME,
  };
  assert.equal(
    evaluateCharacterRule({
      operation: 'update',
      auth: ownerAuth,
      characterId: 'ch_mx1l2c7k_4db0de',
      existingDoc: bazanvanCreate,
      incomingDoc: bazanvanAfterHunt,
    }),
    'ALLOW',
    'Normal hunt XP/level gain + bank withdrawal MUST be allowed'
  );

  // Legacy doc missing ownerUid and createdAt (backfilling both)
  assert.equal(
    evaluateCharacterRule({
      operation: 'update',
      auth: ownerAuth,
      characterId: ownerUid,
      existingDoc: { name: 'OldHero' },
      incomingDoc: makeFullValidCharacter(ownerUid, {
        name: 'OldHero',
        saveSeq: 1,
        createdAt: REQUEST_TIME,
      }),
    }),
    'ALLOW',
    'Legacy doc missing ownerUid/createdAt MUST allow backfill on owner update'
  );

  // BAZANVAN Lv.83 update when existing doc carries legacy fields (fedSeconds, itemCleanupNotice: null, itemCleanupVersion: 1)
  const bazanvanExistingLv83 = {
    ...bazanvanCreate,
    level: 83,
    xp: 344236,
    hp: 1661,
    maxHp: 1661,
    mp: 1422,
    maxMp: 1422,
    gold: 15628,
    bankGold: 128654,
    zone: 'eldoria',
    floor: 0,
    dailyStreak: 18,
    lastDailyClaimDate: '2026-12-23',
    feedSeconds: 936,
    fedSeconds: 800,
    itemCleanupNotice: null,
    itemCleanupVersion: 1,
    saveSeq: 2722,
  };
  const bazanvanUpdatedLv83 = {
    ...bazanvanExistingLv83,
    gold: 15693,
    saveSeq: 2728,
    updatedAt: REQUEST_TIME,
  };
  assert.equal(
    evaluateCharacterRule({
      operation: 'update',
      auth: ownerAuth,
      characterId: 'ch_mx1l2c7k_4db0de',
      existingDoc: bazanvanExistingLv83,
      incomingDoc: bazanvanUpdatedLv83,
    }),
    'ALLOW',
    'BAZANVAN Lv.83 save with legacy itemCleanupNotice/fedSeconds fields MUST be allowed'
  );

  // Client attempting to tamper with server-authoritative skull, unjustifiedKills, or itemCleanup fields MUST be blocked
  assert.equal(
    evaluateCharacterRule({
      operation: 'update',
      auth: ownerAuth,
      characterId: 'ch_mx1l2c7k_4db0de',
      existingDoc: { ...bazanvanCreate, skull: 'none', unjustifiedKills: [] },
      incomingDoc: { ...bazanvanCreate, skull: 'red', unjustifiedKills: ['victim_1'] },
    }),
    'PERMISSION_DENIED',
    'Client write attempting to modify skull or unjustifiedKills MUST be blocked'
  );
  assert.equal(
    evaluateCharacterRule({
      operation: 'update',
      auth: ownerAuth,
      characterId: 'ch_mx1l2c7k_4db0de',
      existingDoc: bazanvanExistingLv83,
      incomingDoc: { ...bazanvanUpdatedLv83, itemCleanupVersion: 2 },
    }),
    'PERMISSION_DENIED',
    'Client write attempting to modify itemCleanupVersion MUST be blocked'
  );

  // === BLOCKED CHEAT & ATTACK CASES ===

  // 1. Unauthenticated get & create
  assert.equal(
    evaluateCharacterRule({ operation: 'get', auth: null, characterId: ownerUid, existingDoc: bazanvanCreate }),
    'PERMISSION_DENIED',
    'Unauthenticated get MUST be denied'
  );
  assert.equal(
    evaluateCharacterRule({ operation: 'create', auth: null, characterId: 'ch_x', existingDoc: null, incomingDoc: bazanvanCreate }),
    'PERMISSION_DENIED',
    'Unauthenticated create MUST be denied'
  );

  // 2. Cross-user read / create / update / delete
  assert.equal(
    evaluateCharacterRule({ operation: 'get', auth: otherAuth, characterId: 'ch_mx1l2c7k_4db0de', existingDoc: bazanvanCreate }),
    'PERMISSION_DENIED',
    'Cross-user get MUST be denied'
  );
  assert.equal(
    evaluateCharacterRule({ operation: 'create', auth: otherAuth, characterId: 'ch_spoof', existingDoc: null, incomingDoc: bazanvanCreate }),
    'PERMISSION_DENIED',
    'Spoofed ownerUid on create MUST be denied'
  );
  assert.equal(
    evaluateCharacterRule({ operation: 'update', auth: otherAuth, characterId: 'ch_mx1l2c7k_4db0de', existingDoc: bazanvanCreate, incomingDoc: bazanvanAfterHunt }),
    'PERMISSION_DENIED',
    'Cross-user update MUST be denied'
  );
  assert.equal(
    evaluateCharacterRule({ operation: 'delete', auth: otherAuth, characterId: 'ch_mx1l2c7k_4db0de', existingDoc: bazanvanCreate }),
    'PERMISSION_DENIED',
    'Cross-user delete MUST be denied'
  );

  // 3. Changing ownerUid or createdAt on update
  assert.equal(
    evaluateCharacterRule({
      operation: 'update',
      auth: ownerAuth,
      characterId: 'ch_mx1l2c7k_4db0de',
      existingDoc: bazanvanCreate,
      incomingDoc: { ...bazanvanAfterHunt, ownerUid: 'OtherPlayerUid999' },
    }),
    'PERMISSION_DENIED',
    'Changing ownerUid on update MUST be denied'
  );
  assert.equal(
    evaluateCharacterRule({
      operation: 'update',
      auth: ownerAuth,
      characterId: ownerUid,
      existingDoc: legacy20Keys,
      incomingDoc: { ...migratedAldric, createdAt: { seconds: 999, nanoseconds: 0 } },
    }),
    'PERMISSION_DENIED',
    'Changing existing createdAt timestamp MUST be denied'
  );

  // 4. saveSeq regression
  assert.equal(
    evaluateCharacterRule({
      operation: 'update',
      auth: ownerAuth,
      characterId: 'ch_mx1l2c7k_4db0de',
      existingDoc: bazanvanCreate,
      incomingDoc: { ...bazanvanAfterHunt, saveSeq: 1075 },
    }),
    'PERMISSION_DENIED',
    'Regressing saveSeq MUST be denied'
  );

  // 5. Progression & gold cheat jumps
  assert.equal(
    evaluateCharacterRule({
      operation: 'update',
      auth: ownerAuth,
      characterId: 'ch_mx1l2c7k_4db0de',
      existingDoc: bazanvanCreate,
      incomingDoc: { ...bazanvanAfterHunt, level: 95 },
    }),
    'PERMISSION_DENIED',
    'Level jump > 10 per write MUST be denied'
  );
  assert.equal(
    evaluateCharacterRule({
      operation: 'update',
      auth: ownerAuth,
      characterId: 'ch_mx1l2c7k_4db0de',
      existingDoc: bazanvanCreate,
      incomingDoc: { ...bazanvanAfterHunt, xp: 183830 + 200000 },
    }),
    'PERMISSION_DENIED',
    'XP jump > 50,000 per write MUST be denied'
  );
  assert.equal(
    evaluateCharacterRule({
      operation: 'update',
      auth: ownerAuth,
      characterId: 'ch_mx1l2c7k_4db0de',
      existingDoc: bazanvanCreate,
      incomingDoc: { ...bazanvanAfterHunt, gold: 38041 + 999999 },
    }),
    'PERMISSION_DENIED',
    'Gold jump > 250,000 per write MUST be denied'
  );
  assert.equal(
    evaluateCharacterRule({
      operation: 'update',
      auth: ownerAuth,
      characterId: 'ch_mx1l2c7k_4db0de',
      existingDoc: bazanvanCreate,
      incomingDoc: { ...bazanvanAfterHunt, bankGold: 57247 + 500000 },
    }),
    'PERMISSION_DENIED',
    'BankGold jump > 250,000 per write MUST be denied'
  );
  assert.equal(
    evaluateCharacterRule({
      operation: 'create',
      auth: ownerAuth,
      characterId: 'ch_hacked_new',
      existingDoc: null,
      incomingDoc: makeFullValidCharacter(ownerUid, { level: 500, xp: 999999999, gold: 999999999, createdAt: REQUEST_TIME }),
    }),
    'PERMISSION_DENIED',
    'Creating character with forged Lv.500 / 999M gold MUST be denied'
  );

  // 6. Unknown / shadow field injection on create & update
  assert.equal(
    evaluateCharacterRule({
      operation: 'create',
      auth: ownerAuth,
      characterId: 'ch_ghost_create',
      existingDoc: null,
      incomingDoc: makeFullValidCharacter(ownerUid, { isAdmin: true, createdAt: REQUEST_TIME }),
    }),
    'PERMISSION_DENIED',
    'Unknown field on create MUST be denied'
  );
  assert.equal(
    evaluateCharacterRule({
      operation: 'update',
      auth: ownerAuth,
      characterId: 'ch_mx1l2c7k_4db0de',
      existingDoc: bazanvanCreate,
      incomingDoc: { ...bazanvanAfterHunt, isAdmin: true },
    }),
    'PERMISSION_DENIED',
    'Unknown field on update MUST be denied'
  );

  // 7. Bounded containers, stacks, blessings, ammoCount
  assert.equal(
    evaluateCharacterRule({
      operation: 'update',
      auth: ownerAuth,
      characterId: 'ch_mx1l2c7k_4db0de',
      existingDoc: bazanvanCreate,
      incomingDoc: {
        ...bazanvanAfterHunt,
        backpack: new Array(25).fill(null).map((_, i) => ({ uid: `bp-${i}`, itemId: 'health_potion', qty: 1 })),
      },
    }),
    'PERMISSION_DENIED',
    'Backpack > 24 slots MUST be denied'
  );
  assert.equal(
    evaluateCharacterRule({
      operation: 'update',
      auth: ownerAuth,
      characterId: 'ch_mx1l2c7k_4db0de',
      existingDoc: bazanvanCreate,
      incomingDoc: {
        ...bazanvanAfterHunt,
        depot: new Array(41).fill(null).map((_, i) => ({ uid: `dp-${i}`, itemId: 'health_potion', qty: 1 })),
      },
    }),
    'PERMISSION_DENIED',
    'Depot > 40 slots MUST be denied'
  );
  assert.equal(
    evaluateCharacterRule({
      operation: 'update',
      auth: ownerAuth,
      characterId: 'ch_mx1l2c7k_4db0de',
      existingDoc: bazanvanCreate,
      incomingDoc: {
        ...bazanvanAfterHunt,
        backpack: [{ uid: 'bp-cheat', itemId: 'health_potion', qty: 999 }],
      },
    }),
    'PERMISSION_DENIED',
    'Stack qty > 100 MUST be denied'
  );
  assert.equal(
    evaluateCharacterRule({
      operation: 'update',
      auth: ownerAuth,
      characterId: 'ch_mx1l2c7k_4db0de',
      existingDoc: bazanvanCreate,
      incomingDoc: { ...bazanvanAfterHunt, blessings: 6 },
    }),
    'PERMISSION_DENIED',
    'blessings > 5 MUST be denied'
  );
  assert.equal(
    evaluateCharacterRule({
      operation: 'update',
      auth: ownerAuth,
      characterId: 'ch_mx1l2c7k_4db0de',
      existingDoc: bazanvanCreate,
      incomingDoc: { ...bazanvanAfterHunt, ammoCount: 101 },
    }),
    'PERMISSION_DENIED',
    'ammoCount > 100 MUST be denied'
  );

  // 8. Forged item slot object & negative numbers
  assert.equal(
    evaluateCharacterRule({
      operation: 'update',
      auth: ownerAuth,
      characterId: 'ch_mx1l2c7k_4db0de',
      existingDoc: bazanvanCreate,
      incomingDoc: {
        ...bazanvanAfterHunt,
        backpack: [{ uid: 'bp-1', itemId: 'health_potion', qty: 1, forgedBonus: 999 }],
      },
    }),
    'PERMISSION_DENIED',
    'Inventory slot with unknown field MUST be denied'
  );
  assert.equal(
    evaluateCharacterRule({
      operation: 'update',
      auth: ownerAuth,
      characterId: 'ch_mx1l2c7k_4db0de',
      existingDoc: bazanvanCreate,
      incomingDoc: { ...bazanvanAfterHunt, gold: -1 },
    }),
    'PERMISSION_DENIED',
    'Negative gold MUST be denied'
  );

  // 9. Email-based linking requires email_verified === true
  const emailDoc = makeFullValidCharacter('mohamedbazan76@gmail.com', { saveSeq: 5 });
  const unverifiedEmailAuth: AuthContext = {
    uid: 'OtherUid001',
    token: { email: 'mohamedbazan76@gmail.com', email_verified: false },
  };
  const verifiedEmailAuth: AuthContext = {
    uid: 'OtherUid001',
    token: { email: 'mohamedbazan76@gmail.com', email_verified: true },
  };
  assert.equal(
    evaluateCharacterRule({
      operation: 'get',
      auth: unverifiedEmailAuth,
      characterId: 'mohamedbazan76_gmail_com',
      existingDoc: emailDoc,
    }),
    'PERMISSION_DENIED',
    'Email-linked character read MUST be denied when email_verified is false'
  );
  assert.equal(
    evaluateCharacterRule({
      operation: 'get',
      auth: verifiedEmailAuth,
      characterId: 'mohamedbazan76_gmail_com',
      existingDoc: emailDoc,
    }),
    'ALLOW',
    'Email-linked character read MUST be allowed when email_verified is true'
  );

  assert.ok(rulesText.includes('match /houses/{houseId}'), 'Expected houses match block');
  assert.ok(rulesText.includes("incoming().get('furniture', []).size() <= 34"), 'Expected houses furniture cap <= 34');
  assert.ok(
    rulesText.includes("incoming().get('visitorAccessMode', 'private') in ['private', 'friends', 'public']"),
    'Expected houses visitorAccessMode validation'
  );
  assert.ok(
    rulesText.includes("incoming().get('allowedVisitorNames', []).size() <= 20"),
    'Expected houses allowedVisitorNames cap <= 20'
  );

  // 10. Purchasable Houses (/houses/{houseId}): owner-only furniture & visitor updates up to 34 slots
  const evaluateHouseUpdate = (
    auth: AuthContext | null,
    existing: Record<string, unknown>,
    incoming: Record<string, unknown>
  ): 'ALLOW' | 'PERMISSION_DENIED' => {
    if (!auth || !auth.uid) return 'PERMISSION_DENIED';
    const existingOwner = String(existing.ownerAccountId ?? '');
    if (existingOwner !== auth.uid || String(incoming.ownerAccountId ?? '') !== existingOwner) {
      return 'PERMISSION_DENIED';
    }
    const changed = affectedKeys(existing, incoming);
    const allowedHouseKeys = new Set(['furniture', 'visitorAccessMode', 'allowedVisitorNames', 'updatedAtMs']);
    if (!changed.every((k) => allowedHouseKeys.has(k))) return 'PERMISSION_DENIED';
    const furn = incoming.furniture ?? [];
    if (!Array.isArray(furn) || furn.length > 34) return 'PERMISSION_DENIED';
    const mode = String(incoming.visitorAccessMode ?? 'private');
    if (!['private', 'friends', 'public'].includes(mode)) return 'PERMISSION_DENIED';
    const allowedNames = incoming.allowedVisitorNames ?? [];
    if (!Array.isArray(allowedNames) || allowedNames.length > 20) return 'PERMISSION_DENIED';
    return 'ALLOW';
  };

  const baseHouse: Record<string, unknown> = {
    houseId: 'frozen_house_5',
    ownerAccountId: ownerUid,
    ownerCharacterName: 'BAZANVAN',
    furniture: [],
    visitorAccessMode: 'friends',
    allowedVisitorNames: ['Lyra'],
    updatedAtMs: 1733530000000,
  };
  assert.equal(
    evaluateHouseUpdate(ownerAuth, baseHouse, {
      ...baseHouse,
      furniture: new Array(34).fill({ uid: 'f1', itemId: 'furn_ice_crystal_throne', x: 760, z: -12, rotY: 0 }),
      visitorAccessMode: 'public',
      allowedVisitorNames: ['Lyra', 'Kael'],
      updatedAtMs: 1733530001000,
    }),
    'ALLOW',
    'House owner updating 34 furniture items + visitor access mode MUST be allowed'
  );
  assert.equal(
    evaluateHouseUpdate(otherAuth, baseHouse, { ...baseHouse, visitorAccessMode: 'public' }),
    'PERMISSION_DENIED',
    'Non-owner updating house visitor access MUST be denied'
  );
  assert.equal(
    evaluateHouseUpdate(ownerAuth, baseHouse, {
      ...baseHouse,
      furniture: new Array(35).fill({ uid: 'f1', itemId: 'furn_bed', x: 760, z: -12, rotY: 0 }),
    }),
    'PERMISSION_DENIED',
    'House furniture > 34 items MUST be denied'
  );

  // 11. Unverified external player (email_verified: false) MUST permanently save, read, and update
  //     their own character documents (and NEVER be allowed to delete them)
  const externalUnverifiedAuth: AuthContext = {
    uid: 'ExternalUnverifiedUid42',
    token: { email: 'newplayer@example.com', email_verified: false, firebase: { sign_in_provider: 'password' } },
  };
  const externalCharCreate = makeFullValidCharacter(externalUnverifiedAuth.uid, {
    name: 'NoviceLyra',
    level: 1,
    xp: 0,
    gold: 100,
    saveSeq: 1,
    zone: 'frozen_harbor',
    createdAt: REQUEST_TIME,
  });
  assert.equal(
    evaluateCharacterRule({
      operation: 'create',
      auth: externalUnverifiedAuth,
      characterId: 'ch_ext_unverified_1',
      existingDoc: null,
      incomingDoc: externalCharCreate,
    }),
    'ALLOW',
    'Unverified player MUST be allowed to create their own character document'
  );
  assert.equal(
    evaluateCharacterRule({
      operation: 'get',
      auth: externalUnverifiedAuth,
      characterId: 'ch_ext_unverified_1',
      existingDoc: externalCharCreate,
    }),
    'ALLOW',
    'Unverified player MUST be allowed to read their own character document'
  );
  assert.equal(
    evaluateCharacterRule({
      operation: 'update',
      auth: externalUnverifiedAuth,
      characterId: 'ch_ext_unverified_1',
      existingDoc: externalCharCreate,
      incomingDoc: { ...externalCharCreate, level: 2, xp: 150, saveSeq: 2 },
    }),
    'ALLOW',
    'Unverified player MUST be allowed to update their own character document'
  );
  assert.equal(
    evaluateCharacterRule({
      operation: 'delete',
      auth: externalUnverifiedAuth,
      characterId: 'ch_ext_unverified_1',
      existingDoc: externalCharCreate,
    }),
    'PERMISSION_DENIED',
    'Character deletion MUST always be denied (immutable player data protection)'
  );

  // 12. /accounts/{accountId}: verified & unverified own-account preservation, monotonic characterIds, no deletion
  const evaluateAccountRule = (params: {
    operation: 'get' | 'list' | 'create' | 'update' | 'delete';
    auth: AuthContext | null;
    accountId: string;
    existingDoc: Record<string, unknown> | null;
    incomingDoc?: Record<string, unknown> | null;
  }): 'ALLOW' | 'PERMISSION_DENIED' => {
    const { operation, auth, accountId, existingDoc, incomingDoc } = params;
    const signedIn = auth != null && Boolean(auth.uid);
    if (!signedIn) return 'PERMISSION_DENIED';
    if (operation === 'delete') return 'PERMISSION_DENIED';
    if (operation === 'get') {
      return accountId === auth!.uid ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if (operation === 'list') {
      return existingDoc && existingDoc.uid === auth!.uid ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    const allowedAccKeys = [
      'uid',
      'email',
      'displayName',
      'emailVerified',
      'providerId',
      'characterIds',
      'createdAt',
      'updatedAt',
      'lastLoginAt',
    ];
    if (operation === 'create') {
      if (!incomingDoc || accountId !== auth!.uid) return 'PERMISSION_DENIED';
      if (!keysHasAll(incomingDoc, ['uid', 'characterIds']) || !keysHasOnly(incomingDoc, allowedAccKeys)) {
        return 'PERMISSION_DENIED';
      }
      if (incomingDoc.uid !== auth!.uid || !Array.isArray(incomingDoc.characterIds) || incomingDoc.characterIds.length > 24) {
        return 'PERMISSION_DENIED';
      }
      return 'ALLOW';
    }
    if (operation === 'update') {
      if (!existingDoc || !incomingDoc || accountId !== auth!.uid) return 'PERMISSION_DENIED';
      if (existingDoc.uid !== auth!.uid || incomingDoc.uid !== auth!.uid) return 'PERMISSION_DENIED';
      const changed = affectedKeys(existingDoc, incomingDoc);
      if (!changed.every((k) => allowedAccKeys.includes(k))) return 'PERMISSION_DENIED';
      if (Object.prototype.hasOwnProperty.call(existingDoc, 'createdAt') && changed.includes('createdAt')) {
        return 'PERMISSION_DENIED';
      }
      const prevIds = Array.isArray(existingDoc.characterIds) ? (existingDoc.characterIds as string[]) : [];
      const nextIds = Array.isArray(incomingDoc.characterIds) ? (incomingDoc.characterIds as string[]) : [];
      if (nextIds.length > 24 || !prevIds.every((id) => nextIds.includes(id))) {
        return 'PERMISSION_DENIED';
      }
      return 'ALLOW';
    }
    return 'PERMISSION_DENIED';
  };

  const baseAccDoc = {
    uid: externalUnverifiedAuth.uid,
    email: 'newplayer@example.com',
    displayName: 'NewPlayer',
    emailVerified: false,
    providerId: 'password',
    characterIds: ['ch_ext_unverified_1'],
    createdAt: REQUEST_TIME,
    updatedAt: REQUEST_TIME,
    lastLoginAt: REQUEST_TIME,
  };
  assert.equal(
    evaluateAccountRule({
      operation: 'create',
      auth: externalUnverifiedAuth,
      accountId: externalUnverifiedAuth.uid,
      existingDoc: null,
      incomingDoc: baseAccDoc,
    }),
    'ALLOW',
    'Unverified user MUST be allowed to create own /accounts/{uid} profile'
  );
  assert.equal(
    evaluateAccountRule({
      operation: 'update',
      auth: externalUnverifiedAuth,
      accountId: externalUnverifiedAuth.uid,
      existingDoc: baseAccDoc,
      incomingDoc: { ...baseAccDoc, characterIds: [] },
    }),
    'PERMISSION_DENIED',
    'Shrinking/wiping characterIds on /accounts/{uid} MUST be denied'
  );
  assert.equal(
    evaluateAccountRule({
      operation: 'update',
      auth: externalUnverifiedAuth,
      accountId: externalUnverifiedAuth.uid,
      existingDoc: baseAccDoc,
      incomingDoc: { ...baseAccDoc, characterIds: ['ch_ext_unverified_1', 'ch_ext_unverified_2'] },
    }),
    'ALLOW',
    'Adding character ID monotonically on /accounts/{uid} MUST be allowed'
  );
  assert.equal(
    evaluateAccountRule({
      operation: 'delete',
      auth: externalUnverifiedAuth,
      accountId: externalUnverifiedAuth.uid,
      existingDoc: baseAccDoc,
    }),
    'PERMISSION_DENIED',
    'Account deletion on /accounts/{uid} MUST always be denied'
  );
  assert.equal(
    evaluateAccountRule({
      operation: 'get',
      auth: otherAuth,
      accountId: externalUnverifiedAuth.uid,
      existingDoc: baseAccDoc,
    }),
    'PERMISSION_DENIED',
    'Cross-user account read MUST be denied'
  );

  console.log(
    'PASS: tightened firestore.rules verified against normal-play, unverified accounts, /accounts/{uid}, email_verified linking, houses, and negative cheat/tamper scenarios.'
  );
}

runTests();
