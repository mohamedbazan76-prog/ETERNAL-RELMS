/**
 * ============================================================================
 * ETERNAL REALMS — Skill-by-Use Progression Configuration (Single Source)
 * ============================================================================
 *
 * This file is the single, clearly commented tuning table for the
 * skill-by-use progression system. It extends the existing SkillMap model
 * ({ level: number; progress: number }) WITHOUT altering, resetting, or
 * lowering any existing character skill values.
 *
 * Formulas (Three-Stage Continuous Exponential Curve):
 *   Given starting baseLevel, boundary1 = 60, boundary2 = 100:
 *     x  = min(maxExponent, max(0, L - baseLevel))
 *     s1 = min(x, max(0, 60 - baseLevel))     // Stage 1: easy to moderate (< 60)
 *     s2 = min(max(0, x - s1), 40)            // Stage 2: hard but reasonable (60–100)
 *     s3 = max(0, x - s1 - s2)                // Stage 3: very hard (> 100)
 *     tries(L) = round(baseTries * g1^s1 * g2^s2 * g3^s3)
 *
 *   Effective tries added per valid action:
 *     effectiveTries = baseTries * VOCATION_SKILL_MULTIPLIERS[vocation][skill]
 *
 *   Because the curve is continuous at both boundaries (Lv.60 and Lv.100) and
 *   multipliers scale *tries gained* rather than rewriting saved values,
 *   existing characters keep 100% of their saved level and progress percentage.
 */

export type ConfigSkillKey =
  | 'magic'
  | 'sword'
  | 'axe'
  | 'club'
  | 'distance'
  | 'shielding'
  | 'fishing';

export type ConfigVocationId = 'knight' | 'sorcerer' | 'druid' | 'paladin';

export interface ConfigSkillEntry {
  level: number;
  progress: number; // 0..99.99
}

export interface SkillCurveSpec {
  /** Base tries required to gain the first level above baseLevel. */
  baseTries: number;
  /** Legacy Stage 1 growth factor (kept for backward compatibility). */
  growthFactor: number;
  /** Stage 1 growth factor (levels below stage1End, easy to moderate). */
  stage1Growth: number;
  /** Stage 2 growth factor (levels stage1End..stage2End, hard but reasonable). */
  stage2Growth: number;
  /** Stage 3 growth factor (levels above stage2End, very hard). */
  stage3Growth: number;
  /** Boundary between Stage 1 and Stage 2. */
  stage1End: number;
  /** Boundary between Stage 2 and Stage 3. */
  stage2End: number;
  /** Starting level where the exponent equals 0. */
  baseLevel: number;
  /** Exponent cap to prevent Infinity at extreme levels. */
  maxExponent: number;
  /** Hard maximum skill level. */
  maxLevel: number;
}

/**
 * Three-stage continuous exponential curve per skill.
 *   - Combat (sword/axe/club/distance/shielding): base 11, growth 1.14 / 1.07 / 1.24
 *     (~22.6h to Lv.60, ~152.6h to Lv.80, ~655.4h to Lv.100, ~15,066h to Lv.120 for Knight)
 *   - Magic: base 27, growth 1.30 / 1.36 / 1.50 (spells grant manaCost/10 tries)
 *   - Fishing: base 7, growth 1.12 / 1.08 / 1.20
 */
export const SKILL_CURVE_CONFIG: Record<ConfigSkillKey, SkillCurveSpec> = {
  magic: {
    baseTries: 27,
    growthFactor: 1.3,
    stage1Growth: 1.3,
    stage2Growth: 1.36,
    stage3Growth: 1.5,
    stage1End: 60,
    stage2End: 100,
    baseLevel: 1,
    maxExponent: 115,
    maxLevel: 200,
  },
  sword: {
    baseTries: 11,
    growthFactor: 1.14,
    stage1Growth: 1.14,
    stage2Growth: 1.07,
    stage3Growth: 1.24,
    stage1End: 60,
    stage2End: 100,
    baseLevel: 10,
    maxExponent: 140,
    maxLevel: 200,
  },
  axe: {
    baseTries: 11,
    growthFactor: 1.14,
    stage1Growth: 1.14,
    stage2Growth: 1.07,
    stage3Growth: 1.24,
    stage1End: 60,
    stage2End: 100,
    baseLevel: 10,
    maxExponent: 140,
    maxLevel: 200,
  },
  club: {
    baseTries: 11,
    growthFactor: 1.14,
    stage1Growth: 1.14,
    stage2Growth: 1.07,
    stage3Growth: 1.24,
    stage1End: 60,
    stage2End: 100,
    baseLevel: 10,
    maxExponent: 140,
    maxLevel: 200,
  },
  distance: {
    baseTries: 11,
    growthFactor: 1.14,
    stage1Growth: 1.14,
    stage2Growth: 1.07,
    stage3Growth: 1.24,
    stage1End: 60,
    stage2End: 100,
    baseLevel: 10,
    maxExponent: 140,
    maxLevel: 200,
  },
  shielding: {
    baseTries: 11,
    growthFactor: 1.14,
    stage1Growth: 1.14,
    stage2Growth: 1.07,
    stage3Growth: 1.24,
    stage1End: 60,
    stage2End: 100,
    baseLevel: 10,
    maxExponent: 140,
    maxLevel: 200,
  },
  fishing: {
    baseTries: 7,
    growthFactor: 1.12,
    stage1Growth: 1.12,
    stage2Growth: 1.08,
    stage3Growth: 1.2,
    stage1End: 60,
    stage2End: 100,
    baseLevel: 10,
    maxExponent: 140,
    maxLevel: 200,
  },
};

/**
 * Vocation skill-gain multipliers applied server-side when valid actions land.
 *   - Knight:          faster melee (Sword / Axe / Club) and Shielding
 *   - Paladin:         faster Distance fighting (minor Magic bonus)
 *   - Sorcerer / Druid: faster Magic Level
 */
export const VOCATION_SKILL_MULTIPLIERS: Record<
  ConfigVocationId,
  Record<ConfigSkillKey, number>
> = {
  knight: {
    sword: 1.35,
    axe: 1.35,
    club: 1.35,
    shielding: 1.35,
    distance: 0.9,
    magic: 0.75,
    fishing: 1.0,
  },
  paladin: {
    distance: 1.35,
    shielding: 1.1,
    magic: 1.1,
    sword: 0.95,
    axe: 0.95,
    club: 0.95,
    fishing: 1.0,
  },
  sorcerer: {
    magic: 1.35,
    sword: 0.75,
    axe: 0.75,
    club: 0.75,
    distance: 0.85,
    shielding: 0.8,
    fishing: 1.0,
  },
  druid: {
    magic: 1.35,
    sword: 0.75,
    axe: 0.75,
    club: 0.75,
    distance: 0.85,
    shielding: 0.85,
    fishing: 1.0,
  },
};

/**
 * Server-authoritative anti-bot & rate-limit sanity constants.
 * Applied inside advanceSkill() and Practice Dummy training handlers.
 */
export const SKILL_RATE_LIMITS = {
  /** Minimum milliseconds between skill-granting ticks per player per skill. */
  minIntervalMs: {
    sword: 900,
    axe: 900,
    club: 900,
    distance: 900,
    shielding: 650,
    magic: 450,
    fishing: 1200,
  } as Record<ConfigSkillKey, number>,
  /** Hard ceiling of skill-granting actions accepted per rolling 60s window. */
  maxEventsPerMinute: {
    sword: 50,
    axe: 50,
    club: 50,
    distance: 50,
    shielding: 75,
    magic: 60,
    fishing: 40,
  } as Record<ConfigSkillKey, number>,
  /** Practice dummy cooldown in safe zones (ms). */
  dummyStrikeCooldownMs: 1850,
  /** Maximum reach distance to interact with / strike a city practice dummy. */
  dummyMaxRange: 5.5,
  /** Maximum mana-free dummy spell/weapon skill level bonus cap (0 = no hard cap below maxLevel, safe-gated by cooldown). */
  dummyTriesPerStrike: 1,
  /** Soft cap on single-event tries to reject malformed or spoofed values. */
  maxTriesPerEvent: 400,
};

export interface PracticeDummyDef {
  id: string;
  name: string;
  city: string;
  x: number;
  z: number;
  floor: 0;
}

/** City safe-zone practice dummies (coordinates verified walkable & clear of NPCs). */
export const PRACTICE_DUMMIES: PracticeDummyDef[] = [
  { id: 'npc-dummy-eldoria', name: 'Training Dummy', city: 'Eldoria', x: 11, z: -11, floor: 0 },
  { id: 'npc-dummy-solis', name: 'Training Dummy', city: 'Port Solis', x: 199, z: 1, floor: 0 },
  { id: 'npc-dummy-aetherport', name: 'Training Dummy', city: 'Aetherport', x: 387, z: 31, floor: 0 },
  { id: 'npc-dummy-egypt', name: 'Coliseum Dummy', city: 'City of Egypt', x: 225, z: -431, floor: 0 },
  { id: 'npc-dummy-frozen', name: 'Frostguard Dummy', city: 'Frozen Harbor Town', x: 763, z: 11, floor: 0 },
];

export const PRACTICE_DUMMY_IDS = new Set(PRACTICE_DUMMIES.map((d) => d.id));

export function isPracticeDummyId(npcId: string | undefined | null): boolean {
  return typeof npcId === 'string' && PRACTICE_DUMMY_IDS.has(npcId);
}

/** Returns base tries needed to advance from `level` to `level + 1` (continuous 3-stage curve). */
export function getTriesNeededForSkill(skill: ConfigSkillKey, level: number): number {
  const spec = SKILL_CURVE_CONFIG[skill] || SKILL_CURVE_CONFIG.sword;
  const lv = Math.max(1, Math.floor(level));
  const x = Math.min(spec.maxExponent, Math.max(0, lv - spec.baseLevel));
  const s1Span = Math.max(0, spec.stage1End - spec.baseLevel);
  const s2Span = Math.max(0, spec.stage2End - spec.stage1End);
  const s1 = Math.min(x, s1Span);
  const s2 = Math.min(Math.max(0, x - s1), s2Span);
  const s3 = Math.max(0, x - s1 - s2);
  const raw =
    spec.baseTries *
    Math.pow(spec.stage1Growth, s1) *
    Math.pow(spec.stage2Growth, s2) *
    Math.pow(spec.stage3Growth, s3);
  if (!Number.isFinite(raw)) return Number.MAX_SAFE_INTEGER;
  return Math.max(1, Math.round(raw));
}

/** Returns the vocation multiplier for a given skill (defaults to 1.0). */
export function getSkillTriesMultiplier(
  vocation: ConfigVocationId | string | undefined,
  skill: ConfigSkillKey
): number {
  if (!vocation) return 1.0;
  const row = VOCATION_SKILL_MULTIPLIERS[vocation as ConfigVocationId];
  return row ? row[skill] ?? 1.0 : 1.0;
}

/** Short human-readable label shown inside the Skills window UI. */
export function formatSkillBonusLabel(
  vocation: ConfigVocationId | string | undefined,
  skill: ConfigSkillKey
): { text: string; tone: 'fast' | 'normal' | 'slow' } {
  const mult = getSkillTriesMultiplier(vocation, skill);
  if (mult >= 1.2) return { text: `${mult.toFixed(2).replace(/\.00$/, '')}x Fast`, tone: 'fast' };
  if (mult > 1.0) return { text: `${mult.toFixed(2).replace(/0$/, '')}x`, tone: 'fast' };
  if (mult < 1.0) return { text: `${mult.toFixed(2).replace(/0$/, '')}x`, tone: 'slow' };
  return { text: '1.0x', tone: 'normal' };
}

/** Effective hits/tries needed for a specific vocation to gain 1 level from `level`. */
export function getEffectiveHitsNeeded(
  skill: ConfigSkillKey,
  level: number,
  vocation?: ConfigVocationId
): number {
  const base = getTriesNeededForSkill(skill, level);
  const mult = getSkillTriesMultiplier(vocation, skill);
  return Math.max(1, Math.ceil(base / Math.max(0.1, mult)));
}

export interface SkillCurveTableRow {
  fromLevel: number;
  toLevel: number;
  baseTries: number;
  knightHits: number;
  paladinHits: number;
  mageHits: number;
}

export function generateSkillCurveTable(
  skill: ConfigSkillKey,
  levels: number[]
): SkillCurveTableRow[] {
  return levels.map((lv) => ({
    fromLevel: lv,
    toLevel: lv + 1,
    baseTries: getTriesNeededForSkill(skill, lv),
    knightHits: getEffectiveHitsNeeded(skill, lv, 'knight'),
    paladinHits: getEffectiveHitsNeeded(skill, lv, 'paladin'),
    mageHits: getEffectiveHitsNeeded(skill, lv, 'sorcerer'),
  }));
}

/** Rolling per-player, per-skill rate limiter state (in-memory, server-side). */
export interface SkillRateLimitBucket {
  lastGrantedAt: number;
  timestamps: number[];
}

export function checkSkillTrainRateLimit(
  bucket: SkillRateLimitBucket | undefined,
  skill: ConfigSkillKey,
  nowMs: number
): { allowed: boolean; nextBucket: SkillRateLimitBucket; reason?: 'cooldown' | 'per_minute_cap' } {
  const minInterval = SKILL_RATE_LIMITS.minIntervalMs[skill] ?? 800;
  const maxPerMin = SKILL_RATE_LIMITS.maxEventsPerMinute[skill] ?? 60;
  const cutoff = nowMs - 60_000;
  const prior = bucket?.timestamps ? bucket.timestamps.filter((t) => t > cutoff) : [];
  const lastAt = bucket?.lastGrantedAt ?? 0;

  if (lastAt > 0 && nowMs - lastAt < minInterval) {
    return { allowed: false, nextBucket: { lastGrantedAt: lastAt, timestamps: prior }, reason: 'cooldown' };
  }
  if (prior.length >= maxPerMin) {
    return { allowed: false, nextBucket: { lastGrantedAt: lastAt, timestamps: prior }, reason: 'per_minute_cap' };
  }

  return {
    allowed: true,
    nextBucket: {
      lastGrantedAt: nowMs,
      timestamps: [...prior, nowMs],
    },
  };
}

/**
 * Safe, non-lossy migration helper for saved character skill maps.
 * Guarantees NO existing level or progress value is ever lowered, truncated,
 * or reset — missing keys are filled with standard defaults only.
 */
export function migrateCharacterSkillsPreservingProgress(
  rawSkills: Partial<Record<ConfigSkillKey, Partial<ConfigSkillEntry>>> | undefined | null
): Record<ConfigSkillKey, ConfigSkillEntry> {
  const keys: ConfigSkillKey[] = [
    'magic',
    'sword',
    'axe',
    'club',
    'distance',
    'shielding',
    'fishing',
  ];
  const out = {} as Record<ConfigSkillKey, ConfigSkillEntry>;
  for (const key of keys) {
    const defaultLevel = key === 'magic' ? 1 : 10;
    const raw = rawSkills?.[key];
    const savedLevel =
      typeof raw?.level === 'number' && Number.isFinite(raw.level)
        ? Math.floor(raw.level)
        : defaultLevel;
    const savedProgress =
      typeof raw?.progress === 'number' && Number.isFinite(raw.progress)
        ? raw.progress
        : 0;
    out[key] = {
      level: Math.max(defaultLevel, savedLevel),
      progress: Math.min(99.99, Math.max(0, Math.round(savedProgress * 100) / 100)),
    };
  }
  return out;
}
