import type { GraphicsQuality } from '../shared/gameData';

export function normalizeGraphicsQuality(raw: string | null | undefined): GraphicsQuality {
  if (raw === 'low' || raw === 'medium' || raw === 'high' || raw === 'ultra') return raw;
  return 'high';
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
 * Automatically selects an optimal graphics preset for mobile & desktop GPUs.
 * Kept separate from Three.js so the website portal never pulls in WebGL at boot.
 */
export function detectRecommendedQuality(): GraphicsQuality {
  if (typeof window === 'undefined') return 'medium';
  const caps = probeGlCapabilities();
  const ua = navigator.userAgent || '';
  const isMobile =
    /Android|iPhone|iPad|iPod|Mobile/i.test(ua) ||
    (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
  const cores = navigator.hardwareConcurrency || 4;
  const memoryGb = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4;

  if (caps.maxTextureSize < 4096) return 'low';
  if (isMobile) {
    if (cores <= 4 || memoryGb <= 3 || /Mali-4|Mali-T|Adreno \(TM\) [345]/i.test(caps.renderer)) {
      return 'low';
    }
    return 'medium';
  }
  if (
    !caps.isSoftwareGl &&
    cores >= 8 &&
    memoryGb >= 8 &&
    !/Intel.*(UHD|HD|Iris)|AMD Radeon.*Graphics/i.test(caps.renderer)
  ) {
    return 'high';
  }
  return 'medium';
}

/**
 * Automatically chooses a 60 FPS cap on capable desktops/high-end devices
 * and a 30 FPS cap on weaker/budget mobile GPUs to keep thermals & frame pacing steady.
 */
export function detectRecommendedFpsCap(): 30 | 60 {
  if (typeof window === 'undefined') return 60;
  const caps = probeGlCapabilities();
  const ua = navigator.userAgent || '';
  const isMobile =
    /Android|iPhone|iPad|iPod|Mobile/i.test(ua) ||
    (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
  const cores = navigator.hardwareConcurrency || 4;
  const memoryGb = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4;

  if (caps.maxTextureSize < 4096) return 30;
  if (isMobile && (cores <= 6 || memoryGb <= 4 || /Mali-4|Mali-T|Adreno \(TM\) [345]/i.test(caps.renderer))) {
    return 30;
  }
  return 60;
}
