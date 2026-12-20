import type { GraphicsQuality } from '../shared/gameData';

export function normalizeGraphicsQuality(raw: string | null | undefined): GraphicsQuality {
  if (raw === 'low' || raw === 'medium' || raw === 'high' || raw === 'ultra') return raw;
  return 'ultra';
}

let cachedGlCaps: { isSoftwareGl: boolean; maxTextureSize: number; renderer: string } | null = null;

export function probeGlCapabilities(): {
  isSoftwareGl: boolean;
  maxTextureSize: number;
  renderer: string;
} {
  if (cachedGlCaps) return cachedGlCaps;
  if (typeof document === 'undefined') {
    cachedGlCaps = { isSoftwareGl: false, maxTextureSize: 4096, renderer: '' };
    return cachedGlCaps;
  }
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) {
    cachedGlCaps = { isSoftwareGl: true, maxTextureSize: 2048, renderer: 'none' };
    return cachedGlCaps;
  }
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param) || '');
  const maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096);
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  cachedGlCaps = {
    isSoftwareGl: /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu),
    maxTextureSize,
    renderer: gpu,
  };
  return cachedGlCaps;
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
