import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/**
 * Single source of truth for renderer tone mapping, lighting rig, PMREM environment,
 * and base camera angles shared identically between the in-game engine (GameEngine.ts)
 * and website 3D item previews (itemPreviewBaker.ts & ItemPreview3D.tsx).
 */
export const UNIFIED_GAME_RENDERER_CONFIG = {
  outputColorSpace: THREE.SRGBColorSpace,
  toneMapping: THREE.ACESFilmicToneMapping,
  toneMappingExposure: 1.12,
  pmremBlur: 0.04,
} as const;

export const UNIFIED_GAME_LIGHTING = {
  hemiSkyHex: 0x9cc5f4,
  hemiGroundHex: 0x424d3b,
  hemiIntensity: 0.86,
  ambientHex: 0x557396,
  ambientIntensity: 0,
  sunHex: 0xffe7bf,
  sunIntensity: 2.3,
  sunPosition: [28, 38, 22] as readonly [number, number, number],
  rimHex: 0x74a4e8,
  rimIntensity: 0.55,
  rimPosition: [-30, 18, -26] as readonly [number, number, number],
} as const;

export const UNIFIED_GAME_CAMERA = {
  yaw: 0,
  pitch: 0.98,
  cosPitch: Math.cos(0.98),
  sinPitch: Math.sin(0.98),
  fovBase: 56,
  fovNarrowMax: 68,
  showcaseFov: 48,
} as const;

export interface UnifiedGameLightingRig {
  hemiLight: THREE.HemisphereLight;
  ambientLight: THREE.AmbientLight;
  sunLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
}

/**
 * Applies the exact GameEngine.ts surface-daylight 3-point lighting rig to a scene
 * (identical colors, directions, and intensities — zero extra studio fill lights).
 */
export function applyUnifiedGameLightingRig(scene: THREE.Scene): UnifiedGameLightingRig {
  const hemiLight = new THREE.HemisphereLight(
    UNIFIED_GAME_LIGHTING.hemiSkyHex,
    UNIFIED_GAME_LIGHTING.hemiGroundHex,
    UNIFIED_GAME_LIGHTING.hemiIntensity
  );

  const ambientLight = new THREE.AmbientLight(
    UNIFIED_GAME_LIGHTING.ambientHex,
    UNIFIED_GAME_LIGHTING.ambientIntensity
  );

  const sunLight = new THREE.DirectionalLight(
    UNIFIED_GAME_LIGHTING.sunHex,
    UNIFIED_GAME_LIGHTING.sunIntensity
  );
  sunLight.position.set(
    UNIFIED_GAME_LIGHTING.sunPosition[0],
    UNIFIED_GAME_LIGHTING.sunPosition[1],
    UNIFIED_GAME_LIGHTING.sunPosition[2]
  );

  const rimLight = new THREE.DirectionalLight(
    UNIFIED_GAME_LIGHTING.rimHex,
    UNIFIED_GAME_LIGHTING.rimIntensity
  );
  rimLight.position.set(
    UNIFIED_GAME_LIGHTING.rimPosition[0],
    UNIFIED_GAME_LIGHTING.rimPosition[1],
    UNIFIED_GAME_LIGHTING.rimPosition[2]
  );

  scene.add(hemiLight, ambientLight, sunLight, rimLight);
  return { hemiLight, ambientLight, sunLight, rimLight };
}

/**
 * Builds the exact RoomEnvironment PMREM environment map used by GameEngine.ts
 * so metallic reflections, steel sheen, and dark obsidian tones match 1:1.
 */
export function createUnifiedGameEnvironment(
  renderer: THREE.WebGLRenderer
): THREE.WebGLRenderTarget | null {
  let pmrem: THREE.PMREMGenerator | null = null;
  try {
    pmrem = new THREE.PMREMGenerator(renderer);
    return pmrem.fromScene(new RoomEnvironment(), UNIFIED_GAME_RENDERER_CONFIG.pmremBlur);
  } catch {
    return null;
  } finally {
    pmrem?.dispose();
  }
}

/**
 * Configures output color space, ACESFilmic tone mapping, and exposure identically
 * across both in-game WebGLRenderer and website preview WebGLRenderers.
 */
export function applyUnifiedGameRendererToneMapping(renderer: THREE.WebGLRenderer): void {
  renderer.outputColorSpace = UNIFIED_GAME_RENDERER_CONFIG.outputColorSpace;
  renderer.toneMapping = UNIFIED_GAME_RENDERER_CONFIG.toneMapping;
  renderer.toneMappingExposure = UNIFIED_GAME_RENDERER_CONFIG.toneMappingExposure;
}
