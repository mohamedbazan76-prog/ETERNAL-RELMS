import {
  ARENA_DAILY_OPPONENT_CAP,
  ARENA_MAX_LEVEL_SPREAD,
  ARENA_STARTING_ELO,
} from './commercialSystems.ts';
import {
  PVP_CONFIG,
  levelFromXp,
  resolveDeathAmuletProtection,
  xpForLevel,
  type SkullTier,
} from './gameData.ts';

export interface PvpSkullRule {
  tier: SkullTier;
  label: string;
  trigger: string;
  durationMs: number;
  durationLabel: string;
  fragThreshold?: number;
  fragWindowMs?: number;
  colorHex: string;
  summary: string;
  effects: string[];
}

export interface PvpSafeZoneInfo {
  id: string;
  name: string;
  region: string;
  floor: number;
  note: string;
  arenaRankedExcluded: boolean;
}

export interface PvpDeathEstimateInput {
  level: number;
  blessings: number;
  skull: SkullTier;
  amuletItemId: 'none' | 'amulet_of_safeguard' | 'amulet_of_loss';
}

export interface PvpDeathEstimateResult {
  level: number;
  baselineXp: number;
  xpLost: number;
  projectedXp: number;
  projectedLevel: number;
  deLeveled: boolean;
  skillLossPct: number;
  blessingsUsed: number;
  equipDropChancePct: number;
  backpackDrops: boolean;
  carriedGoldDrops: boolean;
  bankGoldSafe: boolean;
  amuletConsumed: 'amulet_of_safeguard' | 'amulet_of_loss' | null;
  amuletLabel: string;
  corpseBagMinutes: number;
  respawnHp: number;
}

export function formatDurationLabel(ms: number): string {
  if (ms <= 0) return 'None';
  const totalSeconds = Math.round(ms / 1000);
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const totalMinutes = Math.round(totalSeconds / 60);
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const totalHours = Math.round(totalMinutes / 60);
  if (totalHours < 24) return `${totalHours} hr`;
  const totalDays = Math.round(totalHours / 24);
  return totalDays === 1 ? '1 day' : `${totalDays} days`;
}

export const PVP_SKULL_RULES: PvpSkullRule[] = [
  {
    tier: 'none',
    label: 'No Skull',
    trigger: 'Default lawful standing',
    durationMs: 0,
    durationLabel: 'Permanent',
    colorHex: '#94a3b8',
    summary: 'Standard open-world state. Attacking you marks the aggressor with a White Skull.',
    effects: [
      'Can enter all Protection Zones freely unless carrying an active combat lock.',
      'Defending yourself against a skulled attacker never counts as unjustified.',
      'Eligible for normal blessing and amulet death protection.',
    ],
  },
  {
    tier: 'white',
    label: 'White Skull',
    trigger: 'Initiating PvP attack against an unskulled player',
    durationMs: PVP_CONFIG.whiteSkullDurationMs,
    durationLabel: formatDurationLabel(PVP_CONFIG.whiteSkullDurationMs),
    colorHex: '#f8fafc',
    summary: 'Temporary aggressor mark refreshed while PvP combat continues.',
    effects: [
      `Lasts ${formatDurationLabel(PVP_CONFIG.whiteSkullDurationMs)} after your last PvP aggression.`,
      `Carries a ${formatDurationLabel(PVP_CONFIG.combatLockDurationMs)} Protection Zone lock after hitting or being hit.`,
      'Other players may strike back without gaining a skull or frag penalty.',
    ],
  },
  {
    tier: 'red',
    label: 'Red Skull',
    trigger: `${PVP_CONFIG.redSkullFragThreshold} unjustified kills within ${formatDurationLabel(PVP_CONFIG.redSkullWindowMs)}`,
    durationMs: PVP_CONFIG.redSkullDurationMs,
    durationLabel: formatDurationLabel(PVP_CONFIG.redSkullDurationMs),
    fragThreshold: PVP_CONFIG.redSkullFragThreshold,
    fragWindowMs: PVP_CONFIG.redSkullWindowMs,
    colorHex: '#f87171',
    summary: 'Notorious outlaw mark tracked across a rolling 24-hour unjustified kill window.',
    effects: [
      `Triggered at ${PVP_CONFIG.redSkullFragThreshold} unjustified kills in ${formatDurationLabel(PVP_CONFIG.redSkullWindowMs)}.`,
      `Persists for ${formatDurationLabel(PVP_CONFIG.redSkullDurationMs)} across logins and deaths.`,
      'Visible warning skull displayed overhead to all nearby players.',
    ],
  },
  {
    tier: 'black',
    label: 'Black Skull',
    trigger: `${PVP_CONFIG.blackSkullFragThreshold} unjustified kills within ${formatDurationLabel(PVP_CONFIG.blackSkullWindowMs)}`,
    durationMs: PVP_CONFIG.blackSkullDurationMs,
    durationLabel: formatDurationLabel(PVP_CONFIG.blackSkullDurationMs),
    fragThreshold: PVP_CONFIG.blackSkullFragThreshold,
    fragWindowMs: PVP_CONFIG.blackSkullWindowMs,
    colorHex: '#a78bfa',
    summary: 'Highest outlaw tier issued to repeat killers over a rolling 7-day frag window.',
    effects: [
      `Triggered at ${PVP_CONFIG.blackSkullFragThreshold} unjustified kills in ${formatDurationLabel(PVP_CONFIG.blackSkullWindowMs)}.`,
      `Persists for ${formatDurationLabel(PVP_CONFIG.blackSkullDurationMs)} across logins and deaths.`,
      'Highest-priority outlaw emblem visible above your name and level.',
    ],
  },
];

export const PVP_TIMING_RULES = [
  {
    id: 'damage_scale',
    label: 'PvP Damage Scaling',
    value: `${Math.round(PVP_CONFIG.pvpDamageScale * 100)}%`,
    detail: 'Balanced hit scaling applied when players damage other players.',
  },
  {
    id: 'combat_lock',
    label: 'Combat / PZ Lock',
    value: formatDurationLabel(PVP_CONFIG.combatLockDurationMs),
    detail: 'Applied after PvP aggression or taking PvP hits; blocks entering safe shelter.',
  },
  {
    id: 'respawn_shield',
    label: 'Login & Respawn Shield',
    value: formatDurationLabel(PVP_CONFIG.respawnProtectionMs),
    detail: 'Brief spawn protection cancelled immediately if you attack.',
  },
  {
    id: 'disconnect_linger',
    label: 'Disconnect Linger',
    value: formatDurationLabel(PVP_CONFIG.disconnectStayInWorldMs),
    detail: 'Characters remain in the world briefly if disconnected mid-fight.',
  },
  {
    id: 'corpse_bag',
    label: 'Corpse Loot Bag Timer',
    value: formatDurationLabel(PVP_CONFIG.deathBagExpireMs),
    detail: 'Dropped items and carried backpack gold remain lootable until expiry.',
  },
  {
    id: 'temple_respawn',
    label: 'Temple Respawn HP',
    value: `${PVP_CONFIG.respawnHp} HP`,
    detail: 'Restored upon returning to Eldoria Temple after death.',
  },
] as const;

export const PVP_SAFE_ZONES: PvpSafeZoneInfo[] = [
  {
    id: 'eldoria',
    name: 'Eldoria Citadel',
    region: 'Central Capital',
    floor: 0,
    note: 'Temple, Vault, Bank, Armory, and central plaza.',
    arenaRankedExcluded: true,
  },
  {
    id: 'eldoria_harbor',
    name: 'Eldoria West Harbor',
    region: 'Western Coast',
    floor: 0,
    note: 'Royal Galleon pier linking to Port Solis.',
    arenaRankedExcluded: true,
  },
  {
    id: 'port_solis',
    name: 'Port Solis',
    region: 'Azure Sea Gateway',
    floor: 0,
    note: 'Safe harbor docks and coastal merchant quay.',
    arenaRankedExcluded: true,
  },
  {
    id: 'aetherport',
    name: 'Aetherport',
    region: 'Eastern Maritime City',
    floor: 0,
    note: 'Marketplace, cathedral spire, docks, and royal guildhall.',
    arenaRankedExcluded: true,
  },
  {
    id: 'frozen_harbor',
    name: 'Frozen Harbor',
    region: 'Ice Continent Landing',
    floor: 0,
    note: 'Sheltered northern port before entering frost hunting grounds.',
    arenaRankedExcluded: true,
  },
  {
    id: 'egypt_city',
    name: 'City of Egypt & Caravan Oasis',
    region: 'Great North Desert',
    floor: 0,
    note: 'Temple of the Sun, Palace, Bank, Depot, Market, Nile Harbor, and halfway oasis.',
    arenaRankedExcluded: false,
  },
  {
    id: 'sun_coliseum',
    name: 'Grand Sun Coliseum',
    region: 'City of Egypt (SE)',
    floor: 0,
    note: 'Champion arena hosted by Arena Master Horus.',
    arenaRankedExcluded: false,
  },
];

export const PVP_ARENA_RULES = {
  startingElo: ARENA_STARTING_ELO,
  maxLevelSpread: ARENA_MAX_LEVEL_SPREAD,
  dailyOpponentCap: ARENA_DAILY_OPPONENT_CAP,
  kFactor: 28,
} as const;

/**
 * Pure mirror of the server's death-loss & protection math (`server.ts`).
 * Used by the website PvP Guide interactive calculator.
 */
export function computeDeathLossEstimate(input: PvpDeathEstimateInput): PvpDeathEstimateResult {
  const level = Math.max(1, Math.min(200, Math.floor(Number.isFinite(input.level) ? input.level : 1)));
  const blessingsUsed = Math.max(
    0,
    Math.min(5, Math.floor(Number.isFinite(input.blessings) ? input.blessings : 0))
  );

  const baselineXp = Math.max(0, Math.floor(xpForLevel(level)));
  const xpLost = Math.floor(baselineXp * PVP_CONFIG.deathXpLossRatio);
  const projectedXp = Math.max(0, baselineXp - xpLost);
  const projectedLevel = Math.max(1, levelFromXp(projectedXp));

  const amuletArg = input.amuletItemId === 'none' ? null : input.amuletItemId;
  const amuletProt = resolveDeathAmuletProtection(amuletArg);

  const rawEquipChance =
    blessingsUsed > 0
      ? Math.max(0, PVP_CONFIG.deathEquipDropChance * (1 - blessingsUsed * 0.16))
      : PVP_CONFIG.deathEquipDropChance;

  const equipDropChancePct = amuletProt.protected
    ? 0
    : Number((rawEquipChance * 100).toFixed(1));

  const amuletLabel =
    amuletProt.consumedItemId === 'amulet_of_safeguard'
      ? 'Amulet of Safeguard (consumed)'
      : amuletProt.consumedItemId === 'amulet_of_loss'
      ? 'Amulet of Loss (consumed)'
      : 'None equipped';

  return {
    level,
    baselineXp,
    xpLost,
    projectedXp,
    projectedLevel,
    deLeveled: projectedLevel < level,
    skillLossPct: Math.round(PVP_CONFIG.deathSkillLossRatio * 100),
    blessingsUsed,
    equipDropChancePct,
    backpackDrops: !amuletProt.protected,
    carriedGoldDrops: !amuletProt.protected,
    bankGoldSafe: true,
    amuletConsumed: amuletProt.consumedItemId,
    amuletLabel,
    corpseBagMinutes: Math.round(PVP_CONFIG.deathBagExpireMs / 60000),
    respawnHp: PVP_CONFIG.respawnHp,
  };
}
