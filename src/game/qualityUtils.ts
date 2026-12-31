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

export interface HdrValidationResult {
  supported: boolean;
  colorBufferExt: boolean;
  linearFiltering: boolean;
  framebufferComplete: boolean;
  reason:
    | 'ok'
    | 'no_context'
    | 'disabled_by_budget'
    | 'missing_color_buffer_ext'
    | 'missing_linear_filtering'
    | 'framebuffer_incomplete'
    | 'exception';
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

const AMD_INTEGRATED_RE =
  /Vega\s*(?:7|8|9|10|11|\d\b)|Radeon\(TM\)\s*Graphics|Radeon\s*(?:6\d0M|7\d0M|8\d0M)\b/i;

const CAPABLE_INTEL_IGPU_RE =
  /Iris\s*(?:\(R\)\s*)?(?:Xe|Plus|Pro|\b)|UHD\s*(?:\(R\)\s*)?Graphics(?:\s*(?:6[1-9]\d|7\d{2}|[1-9]\d{3}))?|Arc\b/i;

const CAPABLE_AMD_IGPU_RE =
  /Radeon\s*(?:6[68]0M|7[468]0M|8[689]0M)\b|Vega\s*(?:7|8|9|10|11)\b|Radeon\(TM\)\s*Graphics|radeonsi/i;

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
    const likelyIntegrated = AMD_INTEGRATED_RE.test(r);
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
 * Returns true for modern capable PC integrated GPUs (Intel Iris Xe / Iris Plus / modern UHD,
 * AMD Radeon 660M/680M/740M/760M/780M/880M/890M / Vega 7-11 / Radeon(TM) Graphics)
 * strictly excluding software renderers.
 */
export function isCapableIntegratedGpu(
  caps: Pick<GlCapabilities, 'isHardwareAccelerated' | 'isSoftwareGl' | 'deviceClass' | 'vendorId' | 'renderer' | 'maxTextureSize'>
): boolean {
  if (caps.isSoftwareGl || !caps.isHardwareAccelerated || caps.maxTextureSize < 4096) return false;
  if (caps.deviceClass !== 'integrated-pc') return false;
  if (isSoftwareRendererString(caps.renderer)) return false;

  if (caps.vendorId === 'intel') {
    if (/HD\s*Graphics\s*(?:2\d{3}|3\d{3}|4\d{3}|5[0-2]\d)\b/i.test(caps.renderer)) {
      return false;
    }
    return CAPABLE_INTEL_IGPU_RE.test(caps.renderer);
  }
  if (caps.vendorId === 'amd') {
    return CAPABLE_AMD_IGPU_RE.test(caps.renderer);
  }
  return false;
}

/**
 * Returns true for any verified capable hardware PC/Apple GPU (discrete, Apple Silicon,
 * or modern capable integrated GPU). Evaluated strictly independently of CPU core count or RAM.
 */
export function isCapablePcGpu(
  caps: Pick<GlCapabilities, 'isHardwareAccelerated' | 'isSoftwareGl' | 'deviceClass' | 'vendorId' | 'renderer' | 'maxTextureSize'>
): boolean {
  if (caps.isSoftwareGl || !caps.isHardwareAccelerated || caps.maxTextureSize < 4096) return false;
  if (caps.deviceClass === 'discrete-pc' || caps.deviceClass === 'apple-gpu') return true;
  return isCapableIntegratedGpu(caps);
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
 * Validates HDR half-float render-target support before enabling EffectComposer bloom:
 * 1) required color-buffer extension (EXT_color_buffer_float / EXT_color_buffer_half_float)
 * 2) half-float linear texture filtering (native in WebGL 2, OES_texture_half_float_linear in WebGL 1)
 * 3) actual 1×1 RGBA16F / HALF_FLOAT_OES framebuffer completeness check (cleans up in finally).
 */
export function validateHdrHalfFloatSupport(
  gl: WebGLRenderingContext | WebGL2RenderingContext | null | undefined,
  isWebGL2: boolean
): HdrValidationResult {
  if (!gl) {
    return {
      supported: false,
      colorBufferExt: false,
      linearFiltering: false,
      framebufferComplete: false,
      reason: 'no_context',
    };
  }
  try {
    const colorBufferExt = isWebGL2
      ? Boolean(safeGetExt(gl, 'EXT_color_buffer_float') || safeGetExt(gl, 'EXT_color_buffer_half_float'))
      : Boolean(safeGetExt(gl, 'EXT_color_buffer_half_float'));
    if (!colorBufferExt) {
      return {
        supported: false,
        colorBufferExt: false,
        linearFiltering: false,
        framebufferComplete: false,
        reason: 'missing_color_buffer_ext',
      };
    }

    // Half-float textures are linearly filterable natively in WebGL 2; WebGL 1 requires OES_texture_half_float_linear.
    const halfFloatTexExt = !isWebGL2
      ? (safeGetExt(gl, 'OES_texture_half_float') as { HALF_FLOAT_OES?: number } | null)
      : null;
    const linearFiltering = isWebGL2
      ? true
      : Boolean(safeGetExt(gl, 'OES_texture_half_float_linear') && halfFloatTexExt);
    if (!linearFiltering) {
      return {
        supported: false,
        colorBufferExt: true,
        linearFiltering: false,
        framebufferComplete: false,
        reason: 'missing_linear_filtering',
      };
    }

    // If the context supports framebuffer creation/checking, verify real RGBA16F / HALF_FLOAT completeness.
    let fbComplete = true;
    if (
      typeof gl.createFramebuffer === 'function' &&
      typeof gl.createTexture === 'function' &&
      typeof gl.checkFramebufferStatus === 'function'
    ) {
      const prevFb = typeof gl.getParameter === 'function' ? gl.getParameter(gl.FRAMEBUFFER_BINDING) : null;
      const prevTex = typeof gl.getParameter === 'function' ? gl.getParameter(gl.TEXTURE_BINDING_2D) : null;
      const tex = gl.createTexture();
      const fb = gl.createFramebuffer();
      try {
        if (!tex || !fb) {
          fbComplete = false;
        } else {
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          if (isWebGL2) {
            const gl2 = gl as WebGL2RenderingContext;
            gl2.texImage2D(gl2.TEXTURE_2D, 0, gl2.RGBA16F, 1, 1, 0, gl2.RGBA, gl2.HALF_FLOAT, null);
          } else {
            const halfType = halfFloatTexExt?.HALF_FLOAT_OES ?? 0x8d61;
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, halfType, null);
          }
          gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
          const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
          fbComplete = status === gl.FRAMEBUFFER_COMPLETE;
        }
      } finally {
        gl.bindFramebuffer(gl.FRAMEBUFFER, prevFb as WebGLFramebuffer | null);
        gl.bindTexture(gl.TEXTURE_2D, prevTex as WebGLTexture | null);
        if (fb) gl.deleteFramebuffer(fb);
        if (tex) gl.deleteTexture(tex);
      }
    }

    if (!fbComplete) {
      return {
        supported: false,
        colorBufferExt: true,
        linearFiltering: true,
        framebufferComplete: false,
        reason: 'framebuffer_incomplete',
      };
    }

    return {
      supported: true,
      colorBufferExt: true,
      linearFiltering: true,
      framebufferComplete: true,
      reason: 'ok',
    };
  } catch {
    return {
      supported: false,
      colorBufferExt: false,
      linearFiltering: false,
      framebufferComplete: false,
      reason: 'exception',
    };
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
