import test from 'node:test';
import assert from 'node:assert/strict';
import { detectRecommendedFpsCap, detectRecommendedQuality, normalizeGraphicsQuality } from './qualityUtils';
import {
  DEFAULT_MANUAL_GRAPHICS_SETTINGS,
  MANUAL_GRAPHICS_STORAGE_KEY,
  VIEW_DISTANCE_PROFILES,
  readManualGraphicsSettings,
  sanitizeManualGraphicsSettings,
  sanitizeResolutionScale,
  writeManualGraphicsSettings,
} from './graphicsSettings';

function installLocalStorageStub() {
  const store = new Map<string, string>();
  const prevWin = (globalThis as { window?: unknown }).window;
  (globalThis as { window: unknown }).window = {
    localStorage: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    },
  };
  return () => {
    if (prevWin === undefined) delete (globalThis as { window?: unknown }).window;
    else (globalThis as { window?: unknown }).window = prevWin;
  };
}

test('Quality defaults strictly to FULL quality (Ultra) with no automatic downgrades', () => {
  assert.equal(detectRecommendedQuality(), 'ultra');
  assert.equal(normalizeGraphicsQuality(undefined), 'ultra');
  assert.equal(normalizeGraphicsQuality(null), 'ultra');
  assert.equal(normalizeGraphicsQuality('invalid'), 'ultra');
  assert.equal(normalizeGraphicsQuality('low'), 'low');
  assert.equal(normalizeGraphicsQuality('medium'), 'medium');
  assert.equal(normalizeGraphicsQuality('high'), 'high');
  assert.equal(normalizeGraphicsQuality('ultra'), 'ultra');
  assert.equal(detectRecommendedFpsCap(), 60);
});

test('Manual graphics settings default to full quality and sanitize invalid inputs safely', () => {
  assert.equal(DEFAULT_MANUAL_GRAPHICS_SETTINGS.shadows, true);
  assert.equal(DEFAULT_MANUAL_GRAPHICS_SETTINGS.lightingAndLamps, true);
  assert.equal(DEFAULT_MANUAL_GRAPHICS_SETTINGS.particles, true);
  assert.equal(DEFAULT_MANUAL_GRAPHICS_SETTINGS.ambientLife, true);
  assert.equal(DEFAULT_MANUAL_GRAPHICS_SETTINGS.weather, true);
  assert.equal(DEFAULT_MANUAL_GRAPHICS_SETTINGS.waterQuality, 'high');
  assert.equal(DEFAULT_MANUAL_GRAPHICS_SETTINGS.viewDistance, 'ultra');
  assert.equal(DEFAULT_MANUAL_GRAPHICS_SETTINGS.resolutionScale, 1.0);
  assert.equal(DEFAULT_MANUAL_GRAPHICS_SETTINGS.bloodMode, 'on');

  assert.equal(sanitizeResolutionScale(0.49), 0.5);
  assert.equal(sanitizeResolutionScale(0.76), 0.75);
  assert.equal(sanitizeResolutionScale(0.84), 0.85);
  assert.equal(sanitizeResolutionScale(1.2), 1.0);
  assert.equal(sanitizeResolutionScale('bad'), 1.0);

  const sanitized = sanitizeManualGraphicsSettings({
    waterQuality: 'invalid' as never,
    viewDistance: 'invalid' as never,
    bloodMode: 'invalid' as never,
    resolutionScale: 0.75,
    shadows: false,
  });
  assert.equal(sanitized.waterQuality, 'high');
  assert.equal(sanitized.viewDistance, 'ultra');
  assert.equal(sanitized.bloodMode, 'on');
  assert.equal(sanitized.resolutionScale, 0.75);
  assert.equal(sanitized.shadows, false);
});

test('Manual graphics settings persist to and load from localStorage', () => {
  const restore = installLocalStorageStub();
  try {
    const custom = {
      ...DEFAULT_MANUAL_GRAPHICS_SETTINGS,
      shadows: false,
      lightingAndLamps: true,
      particles: true,
      ambientLife: false,
      weather: false,
      waterQuality: 'medium' as const,
      viewDistance: 'far' as const,
      resolutionScale: 0.85 as const,
      bloodMode: 'reduced' as const,
    };
    writeManualGraphicsSettings(custom);
    const raw = (globalThis as unknown as { window: { localStorage: { getItem: (k: string) => string | null } } })
      .window.localStorage.getItem(MANUAL_GRAPHICS_STORAGE_KEY);
    assert.ok(raw, 'expected settings saved under storage key');
    const loaded = readManualGraphicsSettings();
    assert.deepEqual(loaded, custom);
  } finally {
    restore();
  }
});

test('View distance profiles increase camera far plane and cull reach monotonically', () => {
  assert.ok(VIEW_DISTANCE_PROFILES.near.camFar < VIEW_DISTANCE_PROFILES.normal.camFar);
  assert.ok(VIEW_DISTANCE_PROFILES.normal.camFar < VIEW_DISTANCE_PROFILES.far.camFar);
  assert.ok(VIEW_DISTANCE_PROFILES.far.camFar < VIEW_DISTANCE_PROFILES.ultra.camFar);
  assert.ok(VIEW_DISTANCE_PROFILES.near.cullMult < VIEW_DISTANCE_PROFILES.ultra.cullMult);
});
