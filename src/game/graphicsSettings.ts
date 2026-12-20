export type WaterQuality = 'low' | 'medium' | 'high';
export type ViewDistanceOption = 'near' | 'normal' | 'far' | 'ultra';
export type ResolutionScaleOption = 0.5 | 0.75 | 0.85 | 1.0;
export type BloodMode = 'on' | 'reduced' | 'off';
export type MonsterStyle = 'realistic' | 'classic';

export interface ManualGraphicsSettings {
  shadows: boolean;
  lightingAndLamps: boolean;
  particles: boolean;
  ambientLife: boolean;
  weather: boolean;
  waterQuality: WaterQuality;
  viewDistance: ViewDistanceOption;
  resolutionScale: ResolutionScaleOption;
  bloodMode: BloodMode;
  monsterStyle: MonsterStyle;
}

export const MANUAL_GRAPHICS_STORAGE_KEY = 'eternal_realms_manual_graphics_v1';

export const DEFAULT_MANUAL_GRAPHICS_SETTINGS: ManualGraphicsSettings = {
  shadows: true,
  lightingAndLamps: true,
  particles: true,
  ambientLife: true,
  weather: true,
  waterQuality: 'high',
  viewDistance: 'ultra',
  resolutionScale: 1.0,
  bloodMode: 'on',
  monsterStyle: 'realistic',
};

export interface ViewDistanceProfile {
  camFar: number;
  fogMult: number;
  cullMult: number;
}

export const VIEW_DISTANCE_PROFILES: Record<ViewDistanceOption, ViewDistanceProfile> = {
  near: { camFar: 170, fogMult: 1.32, cullMult: 0.72 },
  normal: { camFar: 230, fogMult: 1.06, cullMult: 0.92 },
  far: { camFar: 300, fogMult: 0.88, cullMult: 1.15 },
  ultra: { camFar: 390, fogMult: 0.76, cullMult: 1.38 },
};

const VALID_WATER = new Set<WaterQuality>(['low', 'medium', 'high']);
const VALID_VIEW_DIST = new Set<ViewDistanceOption>(['near', 'normal', 'far', 'ultra']);
const VALID_RES_SCALES: ResolutionScaleOption[] = [0.5, 0.75, 0.85, 1.0];
const VALID_BLOOD = new Set<BloodMode>(['on', 'reduced', 'off']);
const VALID_MONSTER_STYLE = new Set<MonsterStyle>(['realistic', 'classic']);

export function sanitizeResolutionScale(raw: unknown): ResolutionScaleOption {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (Number.isFinite(num)) {
    let best: ResolutionScaleOption = 1.0;
    let bestDiff = Infinity;
    for (const opt of VALID_RES_SCALES) {
      const diff = Math.abs(num - opt);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = opt;
      }
    }
    return best;
  }
  return 1.0;
}

export function sanitizeManualGraphicsSettings(
  raw?: Partial<ManualGraphicsSettings> | null
): ManualGraphicsSettings {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    shadows: typeof src.shadows === 'boolean' ? src.shadows : DEFAULT_MANUAL_GRAPHICS_SETTINGS.shadows,
    lightingAndLamps:
      typeof src.lightingAndLamps === 'boolean'
        ? src.lightingAndLamps
        : DEFAULT_MANUAL_GRAPHICS_SETTINGS.lightingAndLamps,
    particles:
      typeof src.particles === 'boolean' ? src.particles : DEFAULT_MANUAL_GRAPHICS_SETTINGS.particles,
    ambientLife:
      typeof src.ambientLife === 'boolean'
        ? src.ambientLife
        : DEFAULT_MANUAL_GRAPHICS_SETTINGS.ambientLife,
    weather: typeof src.weather === 'boolean' ? src.weather : DEFAULT_MANUAL_GRAPHICS_SETTINGS.weather,
    waterQuality:
      typeof src.waterQuality === 'string' && VALID_WATER.has(src.waterQuality as WaterQuality)
        ? (src.waterQuality as WaterQuality)
        : DEFAULT_MANUAL_GRAPHICS_SETTINGS.waterQuality,
    viewDistance:
      typeof src.viewDistance === 'string' && VALID_VIEW_DIST.has(src.viewDistance as ViewDistanceOption)
        ? (src.viewDistance as ViewDistanceOption)
        : DEFAULT_MANUAL_GRAPHICS_SETTINGS.viewDistance,
    resolutionScale:
      src.resolutionScale !== undefined
        ? sanitizeResolutionScale(src.resolutionScale)
        : DEFAULT_MANUAL_GRAPHICS_SETTINGS.resolutionScale,
    bloodMode:
      typeof src.bloodMode === 'string' && VALID_BLOOD.has(src.bloodMode as BloodMode)
        ? (src.bloodMode as BloodMode)
        : DEFAULT_MANUAL_GRAPHICS_SETTINGS.bloodMode,
    monsterStyle:
      typeof src.monsterStyle === 'string' &&
      VALID_MONSTER_STYLE.has(src.monsterStyle as MonsterStyle)
        ? (src.monsterStyle as MonsterStyle)
        : DEFAULT_MANUAL_GRAPHICS_SETTINGS.monsterStyle,
  };
}

export function readManualGraphicsSettings(): ManualGraphicsSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_MANUAL_GRAPHICS_SETTINGS };
  try {
    const raw = window.localStorage.getItem(MANUAL_GRAPHICS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_MANUAL_GRAPHICS_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<ManualGraphicsSettings>;
    return sanitizeManualGraphicsSettings(parsed);
  } catch {
    return { ...DEFAULT_MANUAL_GRAPHICS_SETTINGS };
  }
}

export function writeManualGraphicsSettings(settings: ManualGraphicsSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      MANUAL_GRAPHICS_STORAGE_KEY,
      JSON.stringify(sanitizeManualGraphicsSettings(settings))
    );
  } catch {
    // ignore storage errors
  }
}
