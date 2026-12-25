import fs from 'node:fs';
import path from 'node:path';
import {
  DAILY_TASKS,
  EXPANSION_QUESTS,
  WEEKLY_TASKS,
  getUtcDayKey,
  getUtcWeekKey,
} from '../shared/expansionQuestsEvents.ts';
import {
  HOUSE_DEFINITIONS,
  type HouseOwnershipRecord,
  type PremiumRecord,
} from '../shared/housingPremium.ts';

export interface ExpansionProgressBucket {
  kills: number;
  claimed: boolean;
}

export interface PlayerExpansionProgress {
  quests: Record<string, ExpansionProgressBucket>;
  dailyKey: string;
  daily: Record<string, ExpansionProgressBucket>;
  weeklyKey: string;
  weekly: Record<string, ExpansionProgressBucket>;
}

interface ExpansionStateFile {
  version: 1;
  premiumAccounts: Record<string, PremiumRecord>;
  houses: Record<string, HouseOwnershipRecord>;
  progress: Record<string, PlayerExpansionProgress>;
}

const DATA_DIR = process.env.ER_DATA_DIR
  ? path.resolve(process.env.ER_DATA_DIR)
  : path.resolve('data');
const STATE_PATH = path.join(DATA_DIR, 'expansion_state.json');

let state: ExpansionStateFile = {
  version: 1,
  premiumAccounts: {},
  houses: {},
  progress: {},
};

let flushTimer: ReturnType<typeof setTimeout> | null = null;

function ensureDefaultHouses() {
  const now = Date.now();
  for (const h of HOUSE_DEFINITIONS) {
    if (!state.houses[h.id]) {
      state.houses[h.id] = {
        houseId: h.id,
        ownerAccountId: null,
        ownerCharacterId: null,
        ownerName: null,
        purchasedAtMs: 0,
        furniture: [],
        updatedAtMs: now,
      };
    }
  }
}

export function loadExpansionState(): void {
  try {
    if (fs.existsSync(STATE_PATH)) {
      const raw = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8')) as Partial<ExpansionStateFile>;
      state = {
        version: 1,
        premiumAccounts: raw.premiumAccounts && typeof raw.premiumAccounts === 'object' ? raw.premiumAccounts : {},
        houses: raw.houses && typeof raw.houses === 'object' ? raw.houses : {},
        progress: raw.progress && typeof raw.progress === 'object' ? raw.progress : {},
      };
    }
  } catch {
    // Keep safe empty expansion state without ever touching player saves
    state = { version: 1, premiumAccounts: {}, houses: {}, progress: {} };
  }
  ensureDefaultHouses();
}

export function flushExpansionStateSync(): void {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${STATE_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmp, STATE_PATH);
  } catch {
    // Ignore transient disk errors in read-only test sandboxes
  }
}

function scheduleFlush(): void {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flushExpansionStateSync();
  }, 500);
}

export function getPremiumRecord(accountId: string): PremiumRecord | undefined {
  return state.premiumAccounts[accountId];
}

export function setPremiumRecord(record: PremiumRecord): void {
  state.premiumAccounts[record.accountId] = record;
  scheduleFlush();
}

export function listHouseRecords(): HouseOwnershipRecord[] {
  ensureDefaultHouses();
  return HOUSE_DEFINITIONS.map((h) => state.houses[h.id]);
}

export function getHouseRecord(houseId: string): HouseOwnershipRecord | undefined {
  ensureDefaultHouses();
  return state.houses[houseId];
}

export function setHouseRecord(record: HouseOwnershipRecord): void {
  state.houses[record.houseId] = record;
  scheduleFlush();
}

export function getPlayerExpansionProgress(key: string, nowMs = Date.now()): PlayerExpansionProgress {
  const dayKey = getUtcDayKey(nowMs);
  const weekKey = getUtcWeekKey(nowMs);
  let rec = state.progress[key];
  if (!rec) {
    rec = {
      quests: {},
      dailyKey: dayKey,
      daily: {},
      weeklyKey: weekKey,
      weekly: {},
    };
    state.progress[key] = rec;
  }
  if (rec.dailyKey !== dayKey) {
    rec.dailyKey = dayKey;
    rec.daily = {};
  }
  if (rec.weeklyKey !== weekKey) {
    rec.weeklyKey = weekKey;
    rec.weekly = {};
  }
  return rec;
}

export function recordExpansionMonsterKill(
  key: string,
  monsterTemplateId: string,
  nowMs = Date.now()
): void {
  if (!key || !monsterTemplateId) return;
  const rec = getPlayerExpansionProgress(key, nowMs);
  let changed = false;

  for (const q of EXPANSION_QUESTS) {
    if (!q.targetMonsterIds.includes(monsterTemplateId)) continue;
    const b = rec.quests[q.id] || { kills: 0, claimed: false };
    if (!b.claimed && b.kills < q.targetCount) {
      b.kills += 1;
      rec.quests[q.id] = b;
      changed = true;
    }
  }
  for (const t of DAILY_TASKS) {
    if (!t.targetMonsterIds.includes(monsterTemplateId)) continue;
    const b = rec.daily[t.id] || { kills: 0, claimed: false };
    if (!b.claimed && b.kills < t.targetCount) {
      b.kills += 1;
      rec.daily[t.id] = b;
      changed = true;
    }
  }
  for (const t of WEEKLY_TASKS) {
    if (!t.targetMonsterIds.includes(monsterTemplateId)) continue;
    const b = rec.weekly[t.id] || { kills: 0, claimed: false };
    if (!b.claimed && b.kills < t.targetCount) {
      b.kills += 1;
      rec.weekly[t.id] = b;
      changed = true;
    }
  }

  if (changed) scheduleFlush();
}

export function saveExpansionProgress(): void {
  scheduleFlush();
}

loadExpansionState();
