// Pure, zero-DOM combat impact & juice helpers for Eternal Realms.
// Decoupled from Three.js so hit-stop, knockback, flash, squash/stretch,
// screen shake, damage scaling, and VFX intensity caps are unit-testable.

export type CombatImpactStyle = 'enhanced' | 'classic';
export type ScreenShakeMode = 'off' | 'low' | 'normal';
export type EffectsIntensity = 'low' | 'normal' | 'high';

export interface HitStopOptions {
  isCrit?: boolean;
  isKill?: boolean;
  isBossKill?: boolean;
  isHeavy?: boolean;
  blocked?: boolean;
  damageRatio?: number;
  combatStyle?: CombatImpactStyle;
}

/**
 * Returns the freeze duration in seconds applied to BOTH attacker and target.
 * - Classic mode: 0 (no hit-stop freeze)
 * - Regular hit: 0.040 - 0.075 s (scales subtly with hit size)
 * - Heavy hit: 0.068 - 0.090 s
 * - Crit hit: 0.095 - 0.125 s
 * - Kill: 0.115 - 0.145 s
 * - Boss kill: 0.160 s (followed by dramatic boss slow-motion)
 */
export function computeHitStopSec(opts: HitStopOptions): number {
  if (opts.combatStyle === 'classic') return 0;
  if (opts.isBossKill) return 0.16;
  const r = Math.max(0, Math.min(1, opts.damageRatio ?? 0.35));
  if (opts.isKill) return 0.115 + r * 0.03;
  if (opts.isCrit) return 0.095 + r * 0.03;
  if (opts.blocked) return 0.035;
  if (opts.isHeavy) return 0.068 + r * 0.022;
  return 0.04 + r * 0.032;
}

export interface KnockbackOptions {
  blocked?: boolean;
  isCrit?: boolean;
  isHeavy?: boolean;
  damageRatio?: number;
  combatStyle?: CombatImpactStyle;
}

/**
 * Returns knockback displacement distance (world meters) scaling smoothly with hit size.
 */
export function computeKnockbackDist(opts: KnockbackOptions): number {
  const r = Math.max(0, Math.min(1, opts.damageRatio ?? 0.35));
  if (opts.combatStyle === 'classic') {
    if (opts.blocked) return 0.14;
    return opts.isCrit ? 0.42 : opts.isHeavy ? 0.32 : 0.2;
  }
  if (opts.blocked) return 0.16 + r * 0.08;
  if (opts.isCrit) return 0.48 + r * 0.28;
  if (opts.isHeavy) return 0.34 + r * 0.22;
  return 0.18 + r * 0.18;
}

export interface SquashStretchScale {
  scaleX: number;
  scaleY: number;
  scaleZ: number;
}

/**
 * Volume-preserving squash-and-stretch factor driven by hitAnim [1..0].
 * At impact peak (hitAnim ~ 0.85..1.0), entity squashes vertically & widens briefly,
 * then rebounds slightly tall before settling to (1,1,1).
 */
export function computeSquashStretch(
  hitAnim: number,
  strength = 1,
  combatStyle: CombatImpactStyle = 'enhanced'
): SquashStretchScale {
  if (combatStyle === 'classic' || hitAnim <= 0.001) {
    return { scaleX: 1, scaleY: 1, scaleZ: 1 };
  }
  const h = Math.max(0, Math.min(1, hitAnim));
  const amp = Math.max(0, Math.min(1.6, strength));
  // Impact squash (h near 1) transitioning smoothly to quick stretch rebound (h ~ 0.35)
  const squash = h > 0.45 ? Math.sin(((h - 0.45) / 0.55) * Math.PI) * 0.17 * amp : 0;
  const rebound = h <= 0.55 ? Math.sin((h / 0.55) * Math.PI) * 0.09 * amp : 0;
  const sy = Math.max(0.76, Math.min(1.2, 1 - squash + rebound));
  const sxz = 1 / Math.sqrt(sy);
  return { scaleX: sxz, scaleY: sy, scaleZ: sxz };
}

/**
 * Computes the RGB emissive flash color during hitAnim [1..0]:
 * - Enhanced: starts with a crisp bright white impact peak, then quickly blends into the damage-type tint.
 * - Classic: direct elemental tint pulse.
 */
export function computeHitFlashRgb(
  elementColor: [number, number, number],
  hitAnim: number,
  isCrit = false,
  combatStyle: CombatImpactStyle = 'enhanced'
): [number, number, number] {
  if (hitAnim <= 0.02) return [0, 0, 0];
  const h = Math.max(0, Math.min(1, hitAnim));
  const flash = Math.sin(h * Math.PI);
  if (combatStyle === 'classic') {
    return [elementColor[0] * flash, elementColor[1] * flash, elementColor[2] * flash];
  }
  // Brief crisp white peak flash during first ~35% of hitAnim (h from 1.0 down to 0.65)
  const whiteMix = h > 0.65 ? (h - 0.65) / 0.35 : 0;
  const peakBoost = isCrit ? 1.05 : 0.92;
  const wr = peakBoost * whiteMix + elementColor[0] * (1 - whiteMix) * (isCrit ? 1.25 : 1.05);
  const wg = peakBoost * whiteMix + elementColor[1] * (1 - whiteMix) * (isCrit ? 1.15 : 1.0);
  const wb = peakBoost * whiteMix + elementColor[2] * (1 - whiteMix) * (isCrit ? 0.95 : 1.0);
  const gain = Math.min(1.15, flash * 1.15 + whiteMix * 0.45);
  return [
    Math.min(1.2, wr * gain),
    Math.min(1.2, wg * gain),
    Math.min(1.2, wb * gain),
  ];
}

/**
 * Subtle translational screen-shake offset in world units (never changes zoom, FOV, yaw, or pitch).
 */
export function computeScreenShakeOffset(
  intensity: number,
  mode: ScreenShakeMode,
  timeSec: number
): { x: number; y: number } {
  if (mode === 'off' || intensity <= 0.002) {
    return { x: 0, y: 0 };
  }
  const scale = mode === 'low' ? 0.42 : 0.85;
  const clamped = Math.min(0.45, Math.max(0, intensity)) * scale;
  // Deterministic high-frequency pseudo-noise combining incommensurate sines
  const x = (Math.sin(timeSec * 67.3) * 0.65 + Math.sin(timeSec * 113.7) * 0.35) * clamped;
  const y = (Math.cos(timeSec * 59.1) * 0.6 + Math.sin(timeSec * 97.3) * 0.4) * clamped * 0.72;
  return { x, y };
}

/**
 * Computes normalized damage ratio [0..1] for scaling hit-stop, knockback, VFX, sound, and font size.
 */
export function computeDamageRatio(amount: number | undefined, isCrit = false): number {
  const dmg = typeof amount === 'number' && Number.isFinite(amount) ? Math.max(0, amount) : 0;
  if (dmg <= 0) return 0;
  // Log-like gentle curve so early hits (10-40) and late hits (200-1500+) both read expressively
  const norm = Math.min(1, Math.log1p(dmg / 18) / Math.log1p(80));
  return Math.min(1, isCrit ? Math.max(0.65, norm * 1.18) : norm);
}

/**
 * Font size multiplier for floating damage numbers, scaled by hit size.
 */
export function computeDamageNumberScale(
  amount: number | undefined,
  isCrit: boolean,
  variant: 'normal' | 'crit' | 'heal' | 'miss' | 'blocked' | 'info',
  combatStyle: CombatImpactStyle = 'enhanced'
): number {
  if (combatStyle === 'classic') return 1;
  if (variant === 'miss' || variant === 'blocked') return 0.96;
  if (variant === 'info') return 1.1;
  const r = computeDamageRatio(amount, isCrit);
  if (variant === 'heal') return 1.05 + r * 0.25;
  if (variant === 'crit') return 1.28 + r * 0.38;
  return 1.0 + r * 0.36;
}

export interface VfxIntensityProfile {
  particleMult: number;
  ringCapMult: number;
  trailOpacityMult: number;
  trailScaleMult: number;
  maxLights: number;
  allowLootSparkles: boolean;
}

export function resolveVfxIntensityProfile(intensity: EffectsIntensity): VfxIntensityProfile {
  switch (intensity) {
    case 'low':
      return {
        particleMult: 0.45,
        ringCapMult: 0.65,
        trailOpacityMult: 0.65,
        trailScaleMult: 0.8,
        maxLights: 2,
        allowLootSparkles: false,
      };
    case 'normal':
      return {
        particleMult: 0.78,
        ringCapMult: 0.9,
        trailOpacityMult: 0.92,
        trailScaleMult: 1.0,
        maxLights: 4,
        allowLootSparkles: true,
      };
    case 'high':
    default:
      return {
        particleMult: 1.15,
        ringCapMult: 1.15,
        trailOpacityMult: 1.12,
        trailScaleMult: 1.22,
        maxLights: 6,
        allowLootSparkles: true,
      };
  }
}

/**
 * Returns subtle audio pitch drop and gain boost so bigger hits sound deeper and heavier.
 */
export function computeAudioImpactWeight(
  damageRatio: number,
  isCrit: boolean
): { pitchScale: number; gainScale: number } {
  const r = Math.max(0, Math.min(1, damageRatio));
  const pitchScale = (1.04 - r * 0.16) * (isCrit ? 0.92 : 1.0);
  const gainScale = 0.94 + r * 0.24 + (isCrit ? 0.16 : 0);
  return {
    pitchScale: Math.max(0.72, Math.min(1.08, pitchScale)),
    gainScale: Math.max(0.85, Math.min(1.38, gainScale)),
  };
}

/**
 * Evaluates a crisp wind-up -> snap-contact -> follow-through swing curve for attackAnim [1..0].
 * Phase guide:
 * - attackAnim 1.0 -> 0.68: quick wind-up pull back (negative)
 * - attackAnim 0.68 -> 0.42: explosive forward strike crossing 0 to +1.0 at exact contact
 * - attackAnim 0.42 -> 0.0: follow-through hold and smooth recovery back to 0
 */
export function computeSwingArcCurve(attackAnim: number): number {
  const a = Math.max(0, Math.min(1, attackAnim));
  if (a <= 0) return 0;
  if (a > 0.68) {
    const t = (1 - a) / 0.32;
    return -0.34 * Math.sin(t * Math.PI * 0.85);
  }
  if (a > 0.42) {
    const t = (0.68 - a) / 0.26;
    const ease = t * t * (3 - 2 * t);
    return -0.15 + ease * 1.15;
  }
  const t = a / 0.42;
  return Math.sin(t * Math.PI * 0.5) * 1.0;
}

/**
 * Checks whether a monster template ID represents a boss encounter.
 */
const BOSS_TEMPLATE_IDS = new Set<string>([
  'cyclops_titan',
  'shadow_demon',
  'dragon_hatchling',
  'necropolis_lich',
  'elder_wyrm',
  'broodmother_vileweb',
  'frostpeak_king',
  'dread_lord_valthor',
  'pyre_lord_ignaroth',
  'ironjaw_champion',
  'troll_chieftain',
  'orc_warlord',
  'minotaur_overlord',
  'vampire_countess',
  'spellweaver_lich',
  'charybdis_kraken',
  'aether_orc_warlord',
  'pharaoh_akhenor',
  'pharaoh_amenhotep',
  'khepri_tar_crusher',
  'sobek_warden_boss',
  'cinder_scale_drake',
  'obsidian_dread_knight',
  'sun_king_honor_guard',
  'scales_bearer_judge',
  'vizier_amenhotep_miniboss',
  'serket_scorpion_king',
  'cathedral_arch_confessor',
  'ironfist_warlord',
  'glacial_jarl',
  'frostwood_warden',
  'citadel_cryo_commander',
  'rimepeak_elder_wyrm',
  'frost_sovereign',
  'anubis_warden',
  'kraken_lord',
]);

export function isBossTemplateId(templateId: string | undefined, explicitFlag?: boolean): boolean {
  if (explicitFlag) return true;
  if (!templateId) return false;
  return BOSS_TEMPLATE_IDS.has(templateId);
}
