export type DayNightPhase = 'dawn' | 'day' | 'dusk' | 'night';

export const DAY_NIGHT_CYCLE_SECONDS = 240;

export interface DayNightState {
  cycle01: number;
  phase: DayNightPhase;
  /** 0.16 at midnight .. 1.0 at noon */
  daylight: number;
  /** 0.0 at noon .. 1.0 at midnight */
  nightMix: number;
  /** Smooth bell peak around dawn (sunrise) */
  dawnMix: number;
  /** Smooth bell peak around dusk (sunset) */
  duskMix: number;
  /** Combined dawn + dusk warm horizon mix */
  twilightMix: number;
  /** Direction/offset vector from focus point for sun directional light */
  sunOffset: { x: number; y: number; z: number };
  /** Direction/offset vector for visible moon disc in sky */
  moonOffset: { x: number; y: number; z: number };
  /** Visibility opacity [0..1] for twinkling night starfield */
  starOpacity: number;
  /** Emissive intensity for glowing building windows */
  windowGlow: number;
  /** Emissive intensity for street lanterns & hanging lamps */
  lanternGlow: number;
  /** Emissive intensity for torches, candles & Egypt braziers */
  flameGlow: number;
  /** Additive ground light pool opacity under lamps/braziers */
  lampPoolOpacity: number;
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Computes the complete Tibia-inspired day/night cycle state for a given elapsed time.
 * Cycle progression (cycle01):
 *   0.00 = Dawn (sunrise)
 *   0.25 = Noon (peak bright day)
 *   0.50 = Dusk (sunset)
 *   0.75 = Midnight (moonlit night with glowing lamps, windows & stars)
 */
export function computeDayNightState(
  elapsedSec: number,
  options?: {
    cycleSeconds?: number;
    isSurface?: boolean;
    lampsEnabled?: boolean;
  }
): DayNightState {
  const cycleSec = Math.max(10, options?.cycleSeconds ?? DAY_NIGHT_CYCLE_SECONDS);
  const isSurface = options?.isSurface ?? true;
  const lampsEnabled = options?.lampsEnabled ?? true;

  const raw = (elapsedSec / cycleSec) % 1;
  const cycle01 = raw < 0 ? raw + 1 : raw;
  const theta = cycle01 * Math.PI * 2;
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);

  // Normalized sun height: -1 at midnight, 0 at dawn/dusk, +1 at noon
  const sunElev = isSurface ? sinT : 1;
  const daylight = isSurface ? 0.16 + 0.84 * (0.5 + 0.5 * sunElev) : 1;
  const nightMix = isSurface ? clamp01(1 - daylight) : 0;

  // Dawn peak around cycle01 = 0 (cosT = +1), Dusk peak around cycle01 = 0.5 (cosT = -1)
  const horizonBand = isSurface ? Math.max(0, 1 - Math.abs(sinT) / 0.42) : 0;
  const dawnMix = horizonBand * smoothstep(-0.15, 0.25, cosT);
  const duskMix = horizonBand * smoothstep(-0.15, 0.25, -cosT);
  const twilightMix = clamp01(dawnMix + duskMix);

  let phase: DayNightPhase = 'day';
  if (isSurface) {
    if (dawnMix > 0.28) phase = 'dawn';
    else if (duskMix > 0.28) phase = 'dusk';
    else if (sunElev < -0.18) phase = 'night';
    else phase = 'day';
  }

  // Sun sweeps East -> Overhead -> West during day; softly pulls up to moonlit high angle at night
  const useMoonShadowAngle = isSurface && sunElev < -0.1;
  const activeAngle = useMoonShadowAngle ? theta + Math.PI : theta;
  const arcX = Math.cos(activeAngle) * 34;
  const arcY = 20 + Math.max(0, Math.sin(activeAngle)) * 28;
  const arcZ = 18 + Math.cos(activeAngle * 0.5) * 8;

  // Celestial moon sits opposite the sun
  const moonElev = -sinT;
  const moonOffset = {
    x: -cosT * 140,
    y: Math.max(-25, moonElev * 95),
    z: -115,
  };

  // Night starfield fades in at dusk, shines strongly at midnight, fades out at dawn
  const starOpacity = isSurface ? (1 - smoothstep(-0.35, 0.08, sunElev)) * 0.92 : 0;

  // Flicker shimmer shared smoothly across flames/braziers
  const flamePulse = 0.92 + Math.sin(elapsedSec * 7.3) * 0.08 + Math.cos(elapsedSec * 12.1) * 0.05;

  if (!lampsEnabled) {
    return {
      cycle01,
      phase,
      daylight,
      nightMix,
      dawnMix,
      duskMix,
      twilightMix,
      sunOffset: { x: arcX, y: arcY, z: arcZ },
      moonOffset,
      starOpacity,
      windowGlow: 0.08,
      lanternGlow: 0.12,
      flameGlow: 0.22,
      lampPoolOpacity: 0,
    };
  }

  if (!isSurface) {
    // Underground caves: crisp, readable torches, braziers & lanterns at all times
    return {
      cycle01,
      phase: 'night',
      daylight: 0,
      nightMix: 1,
      dawnMix: 0,
      duskMix: 0,
      twilightMix: 0,
      sunOffset: { x: 26, y: 38, z: 20 },
      moonOffset,
      starOpacity: 0,
      windowGlow: 1.4,
      lanternGlow: 2.05,
      flameGlow: 2.35 * flamePulse,
      lampPoolOpacity: 0,
    };
  }

  // Smooth warm lamp ramp-up starting in dusk and glowing brightest through the night
  const lampFactor = 1 - smoothstep(-0.25, 0.45, sunElev);
  const windowGlow = 0.28 + lampFactor * 1.92;
  const lanternGlow = 0.65 + lampFactor * 1.85;
  const flameGlow = (1.15 + lampFactor * 1.55) * flamePulse;
  const lampPoolOpacity = 0.1 + lampFactor * 0.56;

  return {
    cycle01,
    phase,
    daylight,
    nightMix,
    dawnMix,
    duskMix,
    twilightMix,
    sunOffset: { x: arcX, y: arcY, z: arcZ },
    moonOffset,
    starOpacity,
    windowGlow,
    lanternGlow,
    flameGlow,
    lampPoolOpacity,
  };
}
