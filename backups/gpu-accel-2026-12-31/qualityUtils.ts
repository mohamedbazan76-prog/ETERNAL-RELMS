import type { EffectsQuality, GraphicsQuality } from '../shared/gameData';

export function normalizeGraphicsQuality(raw: string | null | undefined): GraphicsQuality {
  if (raw === 'low' || raw === 'medium' || raw === 'high' || raw === 'ultra') return raw;
  return 'ultra';
}

export interface GlCapabilities {
  isSoftwareGl: boolean;
  maxTextureSize: number;
  renderer: string;
}

const SOFTWARE_RENDERER_RE = /SwiftShader|llvmpipe|softpipe|Software|Basic Render|WARP|Mesa OffScreen/i;

export function isSoftwareRendererString(gpuRenderer: string | null | undefined): boolean {
  if (!gpuRenderer) return false;
  return SOFTWARE_RENDERER_RE.test(String(gpuRenderer));
}

let cachedGlCaps: GlCapabilities | null = null;

/**
 * Probes capabilities directly from an existing WebGL context without creating
 * and discarding an extra scratch WebGL2 context on startup.
 */
export function probeGlContextCapabilities(
  gl: WebGLRenderingContext | WebGL2RenderingContext | null | undefined
): GlCapabilities {
  if (!gl) {
    cachedGlCaps = { isSoftwareGl: true, maxTextureSize: 2048, renderer: 'none' };
    return cachedGlCaps;
  }
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    const maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096);
    cachedGlCaps = {
      isSoftwareGl: isSoftwareRendererString(gpu),
      maxTextureSize: Number.isFinite(maxTextureSize) && maxTextureSize > 0 ? maxTextureSize : 4096,
      renderer: gpu,
    };
  } catch {
    cachedGlCaps = { isSoftwareGl: true, maxTextureSize: 2048, renderer: 'unknown' };
  }
  return cachedGlCaps;
}

export function probeGlCapabilities(): GlCapabilities {
  if (cachedGlCaps) return cachedGlCaps;
  if (typeof document === 'undefined') {
    cachedGlCaps = { isSoftwareGl: false, maxTextureSize: 4096, renderer: '' };
    return cachedGlCaps;
  }
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
  const caps = probeGlContextCapabilities(gl);
  if (gl) {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
  return caps;
}

export interface SceneLightBudget {
  /** Whether the single flickering world torch PointLight should stay attached to the scene. */
  allowTorchPointLight: boolean;
  /** Maximum active combat VFX PointLights compiled into Three.js shaders (0 or 1). */
  maxVfxPointLights: number;
  /** Whether deferred off-startup RoomEnvironment PMREM may run after first frame. */
  allowPmrem: boolean;
  /** Whether EffectComposer post-processing (Bloom / Vignette) is eligible. */
  allowPostProcessing: boolean;
  /** Whether the player-following fill PointLight is enabled in caves & moonlit nights (always true). */
  allowPlayerFillLight: boolean;
  /** Pooled active placed cave PointLights nearest to player (4 on constrained/mobile, 5 on medium/high/ultra). */
  maxCavePointLights: number;
}

/**
 * Pure light & shader-feature budget resolver.
 * Keeps legacy surface torch/VFX flags conservative on software GL / weak / mobile / low tiers,
 * while guaranteeing 1 player-following fill PointLight + nearest 4-5 pooled cave PointLights
 * (total active cave PointLights strictly capped at 5-6 for readable mobile 60 FPS caves).
 */
export function resolveSceneLightBudget(opts: {
  quality: GraphicsQuality;
  isSoftwareGl: boolean;
  isWeakOrMobile: boolean;
  safeModeActive: boolean;
  lampsEnabled: boolean;
  effectsQuality?: EffectsQuality;
}): SceneLightBudget {
  const constrained =
    opts.safeModeActive ||
    opts.isSoftwareGl ||
    opts.isWeakOrMobile ||
    opts.quality === 'low';

  if (constrained) {
    return {
      allowTorchPointLight: false,
      maxVfxPointLights: 0,
      allowPmrem: false,
      allowPostProcessing: false,
      allowPlayerFillLight: true,
      maxCavePointLights: 4,
    };
  }

  return {
    allowTorchPointLight: Boolean(opts.lampsEnabled),
    maxVfxPointLights: opts.effectsQuality === 'low' ? 0 : 1,
    allowPmrem: opts.quality === 'high' || opts.quality === 'ultra',
    allowPostProcessing: opts.effectsQuality !== 'low',
    allowPlayerFillLight: true,
    maxCavePointLights: 5,
  };
}

/**
 * Always defaults to FULL quality (Ultra). Players control quality manually in Settings
 * with zero automatic downgrades.
 */
export function detectRecommendedQuality(): GraphicsQuality {
  return 'ultra';
}

/**
 * Default FPS cap helper kept for backwards compatibility; returns 60 when queried.
 */
export function detectRecommendedFpsCap(): 30 | 60 {
  return 60;
}
