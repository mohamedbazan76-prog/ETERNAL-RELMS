export type DayNightPhase = 'dawn' | 'day' | 'dusk' | 'night';

export const MIN_DAY_NIGHT_CYCLE_SECONDS = 600;
export const MAX_DAY_NIGHT_CYCLE_SECONDS = 1200;
export const DEFAULT_DAY_NIGHT_CYCLE_SECONDS = 900; // 15 minutes full cycle (configurable 10-20 min)
export const DAY_NIGHT_CYCLE_SECONDS = DEFAULT_DAY_NIGHT_CYCLE_SECONDS;

export function clampDayNightCycleSeconds(raw?: number | null): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return DEFAULT_DAY_NIGHT_CYCLE_SECONDS;
  }
  return Math.round(
    Math.max(MIN_DAY_NIGHT_CYCLE_SECONDS, Math.min(MAX_DAY_NIGHT_CYCLE_SECONDS, raw))
  );
}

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

export interface GameTimeOfDayInfo {
  cycle01: number;
  phase: DayNightPhase;
  phaseLabel: 'Dawn' | 'Day' | 'Dusk' | 'Night';
  hours: number;
  minutes: number;
  clockText: string;
  label: string;
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Converts authoritative server epoch timestamp (ms) into normalized cycle seconds
 * shared by all connected clients regardless of client login time.
 */
export function computeServerCycleElapsedSec(
  serverNowMs: number,
  cycleSeconds = DEFAULT_DAY_NIGHT_CYCLE_SECONDS
): number {
  const safeCycle = Math.max(10, cycleSeconds);
  const rawSec = (serverNowMs / 1000) % safeCycle;
  return rawSec < 0 ? rawSec + safeCycle : rawSec;
}

export const DAY_PHASE_DAWN_END = 0.05;
export const DAY_PHASE_DAY_END = 0.75;
export const DAY_PHASE_DUSK_END = 0.80;
export const DAY_PHASE_NOON = 0.40;
export const DAY_PHASE_MIDNIGHT = 0.90;

/**
 * Piecewise maps cycle01 [0..1) into game clock hours [0..24) so the 80% day / 20% night
 * cycle aligns naturally with expected fantasy clock times:
 *   0.00 -> 06:00 (Dawn)
 *   0.05 -> 07:00 (Morning / Day)
 *   0.40 -> 12:00 (Noon)
 *   0.75 -> 18:00 (Dusk)
 *   0.80 -> 19:00 (Night)
 *   0.90 -> 00:00 (Midnight)
 *   1.00 -> 06:00 (Dawn)
 */
function cycle01ToClockHours(cycle01: number): number {
  const c = ((cycle01 % 1) + 1) % 1;
  if (c < DAY_PHASE_DAWN_END) {
    return 6 + (c / DAY_PHASE_DAWN_END) * 1.0; // 06:00 -> 07:00
  }
  if (c < DAY_PHASE_NOON) {
    return 7 + ((c - DAY_PHASE_DAWN_END) / (DAY_PHASE_NOON - DAY_PHASE_DAWN_END)) * 5.0; // 07:00 -> 12:00
  }
  if (c < DAY_PHASE_DAY_END) {
    return 12 + ((c - DAY_PHASE_NOON) / (DAY_PHASE_DAY_END - DAY_PHASE_NOON)) * 6.0; // 12:00 -> 18:00
  }
  if (c < DAY_PHASE_DUSK_END) {
    return 18 + ((c - DAY_PHASE_DAY_END) / (DAY_PHASE_DUSK_END - DAY_PHASE_DAY_END)) * 1.0; // 18:00 -> 19:00
  }
  if (c < DAY_PHASE_MIDNIGHT) {
    return 19 + ((c - DAY_PHASE_DUSK_END) / (DAY_PHASE_MIDNIGHT - DAY_PHASE_DUSK_END)) * 5.0; // 19:00 -> 24:00
  }
  return ((c - DAY_PHASE_MIDNIGHT) / (1 - DAY_PHASE_MIDNIGHT)) * 6.0; // 00:00 -> 06:00
}

/**
 * Computes human-readable Tibia-style time of day from authoritative server timestamp:
 *   ~80% sunlit world (Dawn 5% + Day 70% + Dusk 5%) / ~20% moonlit Night.
 */
export function formatGameTimeOfDay(
  serverNowMs: number,
  cycleSeconds = DEFAULT_DAY_NIGHT_CYCLE_SECONDS
): GameTimeOfDayInfo {
  const safeCycle = Math.max(10, cycleSeconds);
  const elapsedSec = computeServerCycleElapsedSec(serverNowMs, safeCycle);
  const st = computeDayNightState(elapsedSec, { cycleSeconds: safeCycle, isSurface: true });
  const clockHours = cycle01ToClockHours(st.cycle01) % 24;
  const totalMinutes = Math.floor(clockHours * 60 + 1e-6) % (24 * 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const clockText = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  const phaseLabel =
    st.phase === 'dawn'
      ? 'Dawn'
      : st.phase === 'dusk'
      ? 'Dusk'
      : st.phase === 'night'
      ? 'Night'
      : 'Day';
  return {
    cycle01: st.cycle01,
    phase: st.phase,
    phaseLabel,
    hours,
    minutes,
    clockText,
    label: `${phaseLabel} ${clockText}`,
  };
}

/**
 * Computes the complete daylight-dominant day/night cycle state for a given elapsed time.
 * Cycle progression (cycle01) — ~80% sunlit / ~20% night:
 *   0.00 - 0.05 = Dawn (sunrise, 5% of cycle)
 *   0.05 - 0.75 = Day (bright natural sunlight, 70% of cycle; noon at 0.40)
 *   0.75 - 0.80 = Dusk (golden sunset, 5% of cycle)
 *   0.80 - 1.00 = Night (readable moonlit night with lamps & stars, 20% of cycle; midnight at 0.90)
 */
export function computeDayNightState(
  elapsedSec: number,
  options?: {
    cycleSeconds?: number;
    isSurface?: boolean;
    lampsEnabled?: boolean;
    flickerSec?: number;
  }
): DayNightState {
  const cycleSec = Math.max(10, options?.cycleSeconds ?? DAY_NIGHT_CYCLE_SECONDS);
  const isSurface = options?.isSurface ?? true;
  const lampsEnabled = options?.lampsEnabled ?? true;
  const flickerT = options?.flickerSec ?? elapsedSec;

  const raw = (elapsedSec / cycleSec) % 1;
  const cycle01 = raw < 0 ? raw + 1 : raw;

  // Remap non-linear solar phase angle so the sun spends 80% of the cycle above/at horizon
  // and 20% below horizon (night).
  // solarPhase01 in [0..0.5] -> daytime arc (0=sunrise, 0.25=noon, 0.5=sunset)
  // solarPhase01 in [0.5..1.0] -> night arc (0.75=midnight)
  let solarPhase01: number;
  if (cycle01 < DAY_PHASE_DUSK_END) {
    solarPhase01 = (cycle01 / DAY_PHASE_DUSK_END) * 0.5;
  } else {
    solarPhase01 = 0.5 + ((cycle01 - DAY_PHASE_DUSK_END) / (1 - DAY_PHASE_DUSK_END)) * 0.5;
  }
  const theta = solarPhase01 * Math.PI * 2;
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);

  // Normalized sun height: -1 at midnight, 0 at dawn/dusk horizon, +1 at noon
  // Slightly lift the daytime plateau so most of the 70% Day feels brightly sunlit without harsh noon clipping.
  const shapedDaySin = sinT >= 0 ? Math.pow(sinT, 0.72) : sinT;
  const sunElev = isSurface ? shapedDaySin : 1;
  const daylight = isSurface
    ? cycle01 < DAY_PHASE_DUSK_END
      ? 0.52 + 0.48 * Math.max(0, shapedDaySin)
      : 0.16 + 0.36 * (1 + sinT)
    : 1;
  const nightMix = isSurface ? clamp01((0.92 - daylight) / 0.76) : 0;

  // Smooth twilight peaks strictly inside the Dawn (0.00-0.05) and Dusk (0.75-0.80) windows
  let dawnMix = 0;
  let duskMix = 0;
  if (isSurface) {
    if (cycle01 < DAY_PHASE_DAWN_END) {
      // Peak smoothly at start of dawn, tapering softly into crisp morning day
      dawnMix = Math.cos((cycle01 / DAY_PHASE_DAWN_END) * (Math.PI * 0.5));
    } else if (cycle01 > 0.96) {
      // Gentle pre-dawn horizon glow leading into 0.00 sunrise
      dawnMix = smoothstep(0.96, 1.0, cycle01);
    }
    if (cycle01 >= DAY_PHASE_DAY_END && cycle01 <= DAY_PHASE_DUSK_END) {
      const t = (cycle01 - DAY_PHASE_DAY_END) / (DAY_PHASE_DUSK_END - DAY_PHASE_DAY_END);
      duskMix = Math.sin(t * Math.PI);
    } else if (cycle01 > DAY_PHASE_DAY_END - 0.025 && cycle01 < DAY_PHASE_DAY_END) {
      duskMix = smoothstep(DAY_PHASE_DAY_END - 0.025, DAY_PHASE_DAY_END, cycle01) * 0.35;
    } else if (cycle01 > DAY_PHASE_DUSK_END && cycle01 < DAY_PHASE_DUSK_END + 0.02) {
      duskMix = (1 - smoothstep(DAY_PHASE_DUSK_END, DAY_PHASE_DUSK_END + 0.02, cycle01)) * 0.35;
    }
  }
  const twilightMix = clamp01(dawnMix + duskMix);

  let phase: DayNightPhase = 'day';
  if (isSurface) {
    if (cycle01 < DAY_PHASE_DAWN_END) phase = 'dawn';
    else if (cycle01 < DAY_PHASE_DAY_END) phase = 'day';
    else if (cycle01 < DAY_PHASE_DUSK_END) phase = 'dusk';
    else phase = 'night';
  }

  // Sun sweeps East -> Overhead -> West during day; softly pulls up to moonlit high angle at night
  const useMoonShadowAngle = isSurface && cycle01 >= DAY_PHASE_DUSK_END;
  const activeAngle = useMoonShadowAngle ? theta + Math.PI : theta;
  const arcX = Math.cos(activeAngle) * 34;
  const arcY = 22 + Math.max(0, Math.sin(activeAngle)) * 28;
  const arcZ = 18 + Math.cos(activeAngle * 0.5) * 8;

  // Celestial moon sits opposite the sun
  const moonElev = -sinT;
  const moonOffset = {
    x: -cosT * 140,
    y: Math.max(-25, moonElev * 95),
    z: -115,
  };

  // Night starfield fades in at dusk, shines strongly through the 20% night, fades out at dawn
  const starOpacity = isSurface ? (1 - smoothstep(-0.28, 0.05, sinT)) * 0.92 : 0;

  // Flicker shimmer shared smoothly across flames/braziers
  const flamePulse = 0.92 + Math.sin(flickerT * 7.3) * 0.08 + Math.cos(flickerT * 12.1) * 0.05;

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
    // Underground caves: crisp, dark-lit torches, braziers & lanterns at all times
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
      windowGlow: 1.45,
      lanternGlow: 2.2,
      flameGlow: 2.45 * flamePulse,
      lampPoolOpacity: 0,
    };
  }

  // Smooth warm lamp ramp-up starting in dusk and glowing brightest through the night
  const lampFactor = 1 - smoothstep(-0.22, 0.35, sunElev);
  const windowGlow = 0.22 + lampFactor * 2.15;
  const lanternGlow = 0.56 + lampFactor * 2.18;
  const flameGlow = (1.05 + lampFactor * 1.85) * flamePulse;
  const lampPoolOpacity = 0.06 + lampFactor * 0.68;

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

export type NightBrightnessLevel = 'low' | 'normal' | 'bright';

export interface NightBrightnessProfile {
  /** Minimum multiplier on surface sun/moon directional light at midnight */
  minSunFloor: number;
  /** Ambient hemisphere light minimum retained fraction at midnight (higher = brighter night) */
  hemiRetain: number;
  /** Color lerp caps toward cool night fog/sky/sun tints (lower = brighter moonlit blue instead of black) */
  sunTintLerp: number;
  hemiSkyTintLerp: number;
  hemiGndTintLerp: number;
  fogTintLerp: number;
  skyTintLerp: number;
  /** Underground cave base light intensities (readable yet atmospheric) */
  caveSunIntensity: number;
  caveHemiIntensity: number;
  caveRimIntensity: number;
  caveAmbientIntensity: number;
  cavePlayerFillIntensity: number;
  surfaceNightAmbientIntensity: number;
  /** Soft zero-PointLight player glow aura opacity (cave / night) */
  playerCaveGlowOpacity: number;
  playerNightGlowOpacity: number;
  /** Surface rim light retained intensity at midnight */
  rimNightMin: number;
}

export const NIGHT_BRIGHTNESS_PROFILES: Record<NightBrightnessLevel, NightBrightnessProfile> = {
  low: {
    minSunFloor: 0.28,
    hemiRetain: 0.56,
    sunTintLerp: 0.62,
    hemiSkyTintLerp: 0.56,
    hemiGndTintLerp: 0.40,
    fogTintLerp: 0.56,
    skyTintLerp: 0.60,
    caveSunIntensity: 1.08,
    caveHemiIntensity: 1.42,
    caveRimIntensity: 1.38,
    caveAmbientIntensity: 0.62,
    cavePlayerFillIntensity: 2.45,
    surfaceNightAmbientIntensity: 0.16,
    playerCaveGlowOpacity: 0.36,
    playerNightGlowOpacity: 0.10,
    rimNightMin: 0.74,
  },
  normal: {
    minSunFloor: 0.44,
    hemiRetain: 0.76,
    sunTintLerp: 0.48,
    hemiSkyTintLerp: 0.48,
    hemiGndTintLerp: 0.28,
    fogTintLerp: 0.42,
    skyTintLerp: 0.48,
    caveSunIntensity: 1.24,
    caveHemiIntensity: 1.62,
    caveRimIntensity: 1.56,
    caveAmbientIntensity: 0.78,
    cavePlayerFillIntensity: 2.85,
    surfaceNightAmbientIntensity: 0.22,
    playerCaveGlowOpacity: 0.44,
    playerNightGlowOpacity: 0.16,
    rimNightMin: 0.88,
  },
  bright: {
    minSunFloor: 0.60,
    hemiRetain: 0.92,
    sunTintLerp: 0.36,
    hemiSkyTintLerp: 0.42,
    hemiGndTintLerp: 0.20,
    fogTintLerp: 0.32,
    skyTintLerp: 0.38,
    caveSunIntensity: 1.40,
    caveHemiIntensity: 1.82,
    caveRimIntensity: 1.74,
    caveAmbientIntensity: 0.94,
    cavePlayerFillIntensity: 3.25,
    surfaceNightAmbientIntensity: 0.28,
    playerCaveGlowOpacity: 0.52,
    playerNightGlowOpacity: 0.22,
    rimNightMin: 1.0,
  },
};

export function getNightBrightnessProfile(level?: string | null): NightBrightnessProfile {
  if (level === 'low' || level === 'normal' || level === 'bright') {
    return NIGHT_BRIGHTNESS_PROFILES[level];
  }
  return NIGHT_BRIGHTNESS_PROFILES.bright;
}

