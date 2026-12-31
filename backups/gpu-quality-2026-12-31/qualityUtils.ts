import type { EffectsQuality, GraphicsQuality } from '../shared/gameData';

export function normalizeGraphicsQuality(raw: string | null | undefined): GraphicsQuality {
  if (raw === 'low' || raw === 'medium' || raw === 'high' || raw === 'ultra') return raw;
  return 'ultra';
}

export type GpuVendor =
  | 'nvidia'
  | 'amd'
  | 'intel'
  | 'qualcomm'
  | 'arm'
  | 'apple'
  | 'google'
  | 'microsoft'
  | 'unknown';

export type GpuDeviceClass =
  | 'discrete-pc'
  | 'integrated-pc'
  | 'android-adreno'
  | 'android-mali'
  | 'android-other'
  | 'apple-gpu'
  | 'software'
  | 'unknown';

export interface CompressedTextureFormatSupport {
  astc: boolean;
  etc2: boolean;
  s3tc: boolean;
  bptc: boolean;
}

export interface GlCapabilities {
  isSoftwareGl: boolean;
  isHardwareAccelerated: boolean;
  webglVersion: 'webgl2' | 'webgl1' | 'none';
  maxTextureSize: number;
  maxCubeMapSize: number;
  maxRenderbufferSize: number;
  maxSamples: number;
  maxAnisotropy: number;
  maxTextureImageUnits: number;
  floatColorBuffer: boolean;
  halfFloatColorBuffer: boolean;
  compressedTextures: CompressedTextureFormatSupport;
  vendor: string;
  vendorId: GpuVendor;
  deviceClass: GpuDeviceClass;
  renderer: string;
}

const SOFTWARE_RENDERER_RE = /SwiftShader|llvmpipe|softpipe|Software|Basic Render|WARP|Mesa OffScreen/i;

export function isSoftwareRendererString(gpuRenderer: string | null | undefined): boolean {
  if (!gpuRenderer) return false;
  return SOFTWARE_RENDERER_RE.test(String(gpuRenderer));
}

export function classifyGpuInfo(
  gpuRenderer: string | null | undefined,
  gpuVendor?: string | null | undefined,
  isMobileHint = false
): { vendorId: GpuVendor; deviceClass: GpuDeviceClass; isSoftwareGl: boolean } {
  const r = String(gpuRenderer || '');
  const v = String(gpuVendor || '');
  const combined = `${v} ${r}`;

  if (!r && !v) {
    return { vendorId: 'unknown', deviceClass: 'unknown', isSoftwareGl: false };
  }
  if (isSoftwareRendererString(r) || isSoftwareRendererString(v)) {
    const swVendor: GpuVendor = /SwiftShader|Google/i.test(combined)
      ? 'google'
      : /Microsoft|Basic Render|WARP/i.test(combined)
      ? 'microsoft'
      : 'unknown';
    return { vendorId: swVendor, deviceClass: 'software', isSoftwareGl: true };
  }

  if (/Adreno/i.test(combined)) {
    return { vendorId: 'qualcomm', deviceClass: 'android-adreno', isSoftwareGl: false };
  }
  if (/Mali|Immortalis/i.test(combined)) {
    return { vendorId: 'arm', deviceClass: 'android-mali', isSoftwareGl: false };
  }
  if (/NVIDIA|GeForce|Quadro|RTX\b|GTX\b/i.test(combined)) {
    return { vendorId: 'nvidia', deviceClass: 'discrete-pc', isSoftwareGl: false };
  }
  if (/Apple\s*(M\d|GPU|A\d)/i.test(combined)) {
    return { vendorId: 'apple', deviceClass: 'apple-gpu', isSoftwareGl: false };
  }
  if (/AMD|Radeon|radeonsi/i.test(combined)) {
    const likelyIntegrated = /Vega\s*\d\b|Radeon\(TM\)\s*Graphics|Radeon\s*7\d0M|Radeon\s*6\d0M/i.test(r);
    return {
      vendorId: 'amd',
      deviceClass: likelyIntegrated ? 'integrated-pc' : 'discrete-pc',
      isSoftwareGl: false,
    };
  }
  if (/Intel/i.test(combined)) {
    const isDiscrete = /\bArc\b/i.test(r);
    return {
      vendorId: 'intel',
      deviceClass: isDiscrete ? 'discrete-pc' : 'integrated-pc',
      isSoftwareGl: false,
    };
  }
  if (isMobileHint || /PowerVR|Xclipse|Maleoon|Tegra/i.test(combined)) {
    return { vendorId: 'unknown', deviceClass: 'android-other', isSoftwareGl: false };
  }
  return { vendorId: 'unknown', deviceClass: 'unknown', isSoftwareGl: false };
}

/**
 * Returns true for hardware-accelerated mobile GPUs capable of full PBR + PMREM
 * and smooth half-float bloom (without desktop MSAA).
 */
export function isCapableMobileGpu(caps: Pick<GlCapabilities, 'isHardwareAccelerated' | 'deviceClass' | 'renderer' | 'maxTextureSize'>): boolean {
  if (!caps.isHardwareAccelerated || caps.maxTextureSize < 4096) return false;
  if (caps.deviceClass === 'apple-gpu') return true;
  if (caps.deviceClass === 'android-adreno') {
    const m = /Adreno[^\d]*(\d{3,4})/i.exec(caps.renderer);
    if (!m) return true;
    const model = Number(m[1]);
    return Number.isFinite(model) ? model >= 610 : true;
  }
  if (caps.deviceClass === 'android-mali') {
    if (/Immortalis/i.test(caps.renderer)) return true;
    const m = /Mali-G(\d{2,3})/i.exec(caps.renderer);
    if (!m) return false;
    const model = Number(m[1]);
    return Number.isFinite(model) ? model >= 57 : false;
  }
  if (/Xclipse/i.test(caps.renderer)) return true;
  return false;
}

const DEFAULT_COMPRESSED: CompressedTextureFormatSupport = {
  astc: false,
  etc2: false,
  s3tc: false,
  bptc: false,
};

let cachedGlCaps: GlCapabilities | null = null;

function safeGetParam(gl: WebGLRenderingContext | WebGL2RenderingContext, pname: number | undefined, fallback: number): number {
  if (pname === undefined) return fallback;
  try {
    const v = Number(gl.getParameter(pname));
    return Number.isFinite(v) && v > 0 ? v : fallback;
  } catch {
    return fallback;
  }
}

function safeGetExt(gl: WebGLRenderingContext | WebGL2RenderingContext, name: string): unknown {
  try {
    return gl.getExtension(name);
  } catch {
    return null;
  }
}

/**
 * Probes capabilities directly from an existing WebGL context without creating
 * and discarding an extra scratch WebGL2 context on startup.
 */
export function probeGlContextCapabilities(
  gl: WebGLRenderingContext | WebGL2RenderingContext | null | undefined,
  opts?: { isMobileHint?: boolean }
): GlCapabilities {
  if (!gl) {
    cachedGlCaps = {
      isSoftwareGl: true,
      isHardwareAccelerated: false,
      webglVersion: 'none',
      maxTextureSize: 2048,
      maxCubeMapSize: 2048,
      maxRenderbufferSize: 2048,
      maxSamples: 0,
      maxAnisotropy: 1,
      maxTextureImageUnits: 8,
      floatColorBuffer: false,
      halfFloatColorBuffer: false,
      compressedTextures: { ...DEFAULT_COMPRESSED },
      vendor: 'none',
      vendorId: 'unknown',
      deviceClass: 'software',
      renderer: 'none',
    };
    return cachedGlCaps;
  }
  try {
    const isWebGL2 =
      (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) ||
      typeof (gl as WebGL2RenderingContext).createVertexArray === 'function';
    const dbgExt = safeGetExt(gl, 'WEBGL_debug_renderer_info') as {
      UNMASKED_RENDERER_WEBGL?: number;
      UNMASKED_VENDOR_WEBGL?: number;
    } | null;
    const rendererParam = dbgExt?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER;
    const vendorParam = dbgExt?.UNMASKED_VENDOR_WEBGL ?? gl.VENDOR;
    const gpu = String(gl.getParameter(rendererParam) || '');
    const vendor = String(gl.getParameter(vendorParam) || '');
    const classified = classifyGpuInfo(gpu, vendor, Boolean(opts?.isMobileHint));

    const maxTextureSize = safeGetParam(gl, gl.MAX_TEXTURE_SIZE, 4096);
    const maxCubeMapSize = safeGetParam(gl, gl.MAX_CUBE_MAP_TEXTURE_SIZE, maxTextureSize);
    const maxRenderbufferSize = safeGetParam(gl, gl.MAX_RENDERBUFFER_SIZE, maxTextureSize);
    const maxTextureImageUnits = safeGetParam(gl, gl.MAX_TEXTURE_IMAGE_UNITS, 16);
    const maxSamples = isWebGL2
      ? safeGetParam(gl, (gl as WebGL2RenderingContext).MAX_SAMPLES, 0)
      : 0;

    const anisoExt = safeGetExt(gl, 'EXT_texture_filter_anisotropic') as {
      MAX_TEXTURE_MAX_ANISOTROPY_EXT?: number;
    } | null;
    const maxAnisotropy = anisoExt?.MAX_TEXTURE_MAX_ANISOTROPY_EXT
      ? safeGetParam(gl, anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT, 1)
      : 1;

    const floatColorBuffer = Boolean(safeGetExt(gl, 'EXT_color_buffer_float'));
    const halfFloatColorBuffer = Boolean(safeGetExt(gl, 'EXT_color_buffer_half_float'));

    const compressedTextures: CompressedTextureFormatSupport = {
      astc: Boolean(safeGetExt(gl, 'WEBGL_compressed_texture_astc')),
      etc2: Boolean(safeGetExt(gl, 'WEBGL_compressed_texture_etc')),
      s3tc: Boolean(safeGetExt(gl, 'WEBGL_compressed_texture_s3tc')),
      bptc: Boolean(safeGetExt(gl, 'EXT_texture_compression_bptc')),
    };

    cachedGlCaps = {
      isSoftwareGl: classified.isSoftwareGl,
      isHardwareAccelerated: !classified.isSoftwareGl && gpu !== 'none' && gpu !== 'unknown',
      webglVersion: isWebGL2 ? 'webgl2' : 'webgl1',
      maxTextureSize,
      maxCubeMapSize,
      maxRenderbufferSize,
      maxSamples,
      maxAnisotropy,
      maxTextureImageUnits,
      floatColorBuffer,
      halfFloatColorBuffer,
      compressedTextures,
      vendor,
      vendorId: classified.vendorId,
      deviceClass: classified.deviceClass,
      renderer: gpu,
    };
  } catch {
    cachedGlCaps = {
      isSoftwareGl: true,
      isHardwareAccelerated: false,
      webglVersion: 'none',
      maxTextureSize: 2048,
      maxCubeMapSize: 2048,
      maxRenderbufferSize: 2048,
      maxSamples: 0,
      maxAnisotropy: 1,
      maxTextureImageUnits: 8,
      floatColorBuffer: false,
      halfFloatColorBuffer: false,
      compressedTextures: { ...DEFAULT_COMPRESSED },
      vendor: 'unknown',
      vendorId: 'unknown',
      deviceClass: 'software',
      renderer: 'unknown',
    };
  }
  return cachedGlCaps;
}

export function probeGlCapabilities(): GlCapabilities {
  if (cachedGlCaps) return cachedGlCaps;
  if (typeof document === 'undefined') {
    cachedGlCaps = {
      isSoftwareGl: false,
      isHardwareAccelerated: false,
      webglVersion: 'none',
      maxTextureSize: 4096,
      maxCubeMapSize: 4096,
      maxRenderbufferSize: 4096,
      maxSamples: 0,
      maxAnisotropy: 1,
      maxTextureImageUnits: 16,
      floatColorBuffer: false,
      halfFloatColorBuffer: false,
      compressedTextures: { ...DEFAULT_COMPRESSED },
      vendor: '',
      vendorId: 'unknown',
      deviceClass: 'unknown',
      renderer: '',
    };
    return cachedGlCaps;
  }
  const canvas = document.createElement('canvas');
  const gl =
    canvas.getContext('webgl2', { powerPreference: 'high-performance', alpha: false }) ||
    canvas.getContext('webgl', { powerPreference: 'high-performance', alpha: false });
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
  capableMobileGpu?: boolean;
}): SceneLightBudget {
  const constrained =
    opts.safeModeActive ||
    opts.isSoftwareGl ||
    opts.quality === 'low' ||
    (opts.isWeakOrMobile && !opts.capableMobileGpu);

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
