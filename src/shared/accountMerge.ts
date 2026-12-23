import type {
  BackpackSlot,
  CharacterData,
  EquipSlot,
  QuestProgress,
  QuestStatus,
  SkillMap,
  VocationId,
} from './gameData.ts';
import { isCandidateNewerThanLocal } from './cloudSyncGuard.ts';

const EQUIP_SLOTS: EquipSlot[] = [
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
];

const QUEST_STATUS_RANK: Record<QuestStatus, number> = {
  available: 0,
  in_progress: 1,
  completed: 2,
};

function mergeInventorySlotArrays(
  primary: BackpackSlot[] | undefined,
  secondary: BackpackSlot[] | undefined,
  maxSlots: number
): BackpackSlot[] {
  const byUid = new Map<string, BackpackSlot>();
  const addAll = (list: BackpackSlot[] | undefined, preferIncoming: boolean) => {
    if (!Array.isArray(list)) return;
    for (const raw of list) {
      if (!raw || typeof raw !== 'object' || !raw.itemId) continue;
      const uid = String(raw.uid || '').trim();
      const qty = Math.max(1, Math.floor(Number(raw.qty) || 1));
      if (!uid) continue;
      const existing = byUid.get(uid);
      if (!existing) {
        byUid.set(uid, { uid, itemId: raw.itemId, qty });
      } else if (preferIncoming) {
        byUid.set(uid, {
          uid,
          itemId: raw.itemId,
          qty: Math.max(existing.qty, qty),
        });
      }
    }
  };
  addAll(primary, true);
  addAll(secondary, false);
  return Array.from(byUid.values()).slice(0, maxSlots);
}

function mergeSkills(
  primary: SkillMap,
  secondary: SkillMap
): SkillMap {
  const keys: (keyof SkillMap)[] = ['magic', 'sword', 'axe', 'club', 'distance', 'shielding', 'fishing'];
  const out = { ...primary };
  for (const k of keys) {
    const a = primary?.[k] || { level: k === 'magic' ? 1 : 10, progress: 0 };
    const b = secondary?.[k] || { level: k === 'magic' ? 1 : 10, progress: 0 };
    if (b.level > a.level || (b.level === a.level && b.progress > a.progress)) {
      out[k] = { level: b.level, progress: b.progress };
    } else {
      out[k] = { level: a.level, progress: a.progress };
    }
  }
  return out;
}

function mergeQuests(
  primary: Record<string, QuestProgress> | undefined,
  secondary: Record<string, QuestProgress> | undefined
): Record<string, QuestProgress> {
  const out: Record<string, QuestProgress> = {};
  const keys = new Set([
    ...Object.keys(primary || {}),
    ...Object.keys(secondary || {}),
  ]);
  for (const qid of keys) {
    const a = primary?.[qid];
    const b = secondary?.[qid];
    if (!a && b) {
      out[qid] = { ...b };
      continue;
    }
    if (a && !b) {
      out[qid] = { ...a };
      continue;
    }
    if (a && b) {
      const statusA: QuestStatus = a.claimed ? 'completed' : a.status || 'available';
      const statusB: QuestStatus = b.claimed ? 'completed' : b.status || 'available';
      const rankA = QUEST_STATUS_RANK[statusA] ?? 0;
      const rankB = QUEST_STATUS_RANK[statusB] ?? 0;
      const better = rankB > rankA ? b : a;
      out[qid] = {
        kills: Math.max(a.kills || 0, b.kills || 0),
        claimed: Boolean(a.claimed || b.claimed),
        status: rankB > rankA ? statusB : statusA,
        stepIndex: Math.max(a.stepIndex || 0, b.stepIndex || 0),
        stepProgress:
          (b.stepIndex || 0) > (a.stepIndex || 0)
            ? b.stepProgress || 0
            : (a.stepIndex || 0) > (b.stepIndex || 0)
            ? a.stepProgress || 0
            : Math.max(a.stepProgress || 0, b.stepProgress || 0),
      };
      if (better === b && rankB === rankA && (b.kills || 0) > (a.kills || 0)) {
        out[qid].status = statusB;
      }
    }
  }
  return out;
}

/**
 * Resolves two snapshots of the SAME character ID field-by-field without ever
 * discarding higher valid progression, gold, bank, depot, skills, items, or quests.
 */
export function mergeCharacterRecordsPreservingProgress(
  existing: CharacterData,
  incoming: CharacterData,
  canonicalOwnerUid: string
): CharacterData {
  const incomingIsNewer = isCandidateNewerThanLocal(incoming, existing);
  const newer = incomingIsNewer ? incoming : existing;
  const older = incomingIsNewer ? existing : incoming;

  const mergedEquipment = { ...(older.equipment || {}) };
  for (const slot of EQUIP_SLOTS) {
    const newerVal = newer.equipment?.[slot];
    if (typeof newerVal === 'string' && newerVal.trim()) {
      mergedEquipment[slot] = newerVal;
    }
  }

  const maxSaveSeq = Math.max(Number(existing.saveSeq || 0), Number(incoming.saveSeq || 0));
  const useHigherLevel = Math.max(existing.level || 1, incoming.level || 1);
  const useHigherXp = Math.max(existing.xp || 0, incoming.xp || 0);
  const useMaxHp = Math.max(existing.maxHp || 150, incoming.maxHp || 150);
  const useMaxMp = Math.max(existing.maxMp || 60, incoming.maxMp || 60);

  return {
    ...older,
    ...newer,
    id: existing.id || incoming.id,
    ownerUid: canonicalOwnerUid,
    vocation: (newer.vocation || older.vocation) as VocationId,
    level: useHigherLevel,
    xp: useHigherXp,
    maxHp: useMaxHp,
    hp: Math.min(useMaxHp, Math.max(1, newer.hp || older.hp || useMaxHp)),
    maxMp: useMaxMp,
    mp: Math.min(useMaxMp, Math.max(0, newer.mp ?? older.mp ?? useMaxMp)),
    gold: Math.max(existing.gold || 0, incoming.gold || 0),
    bankGold: Math.max(existing.bankGold || 0, incoming.bankGold || 0),
    blessings: Math.max(existing.blessings || 0, incoming.blessings || 0),
    skills: mergeSkills(newer.skills, older.skills),
    equipment: mergedEquipment,
    backpack: mergeInventorySlotArrays(newer.backpack, older.backpack, 24),
    depot: mergeInventorySlotArrays(newer.depot, older.depot, 40),
    quests: mergeQuests(newer.quests, older.quests),
    dailyStreak: Math.max(existing.dailyStreak || 0, incoming.dailyStreak || 0),
    saveSeq: maxSaveSeq > 0 ? maxSaveSeq : undefined,
  };
}
