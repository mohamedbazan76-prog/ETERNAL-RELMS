import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyGpuInfo,
  isCapableMobileGpu,
  isSoftwareRendererString,
  probeGlContextCapabilities,
  resolveSceneLightBudget,
} from './qualityUtils.ts';

test('isSoftwareRendererString detects SwiftShader, llvmpipe, softpipe, and WARP without flagging real hardware GPUs', () => {
  assert.equal(isSoftwareRendererString('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)'), true);
  assert.equal(isSoftwareRendererString('llvmpipe (LLVM 15.0.7, 256 bits)'), true);
  assert.equal(isSoftwareRendererString('softpipe'), true);
  assert.equal(isSoftwareRendererString('Microsoft Basic Render Driver'), true);
  assert.equal(isSoftwareRendererString('Mesa Intel(R) Iris(R) Xe Graphics (ADL GT2)'), false);
  assert.equal(isSoftwareRendererString('AMD Radeon RX 6600 (radeonsi, navi23, LLVM 16.0.6, DRM 3.54)'), false);
  assert.equal(isSoftwareRendererString('Adreno (TM) 740'), false);
  assert.equal(isSoftwareRendererString('Mali-G715 MC7'), false);
  assert.equal(isSoftwareRendererString('NVIDIA GeForce RTX 4070/PCIe/SSE2'), false);
  assert.equal(isSoftwareRendererString('Apple M3 Pro'), false);
  assert.equal(isSoftwareRendererString(''), false);
});

test('classifyGpuInfo accurately classifies PC discrete/integrated, Android Adreno/Mali, Apple, and software GPUs', () => {
  assert.deepEqual(classifyGpuInfo('ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11)', 'Google Inc. (NVIDIA)'), {
    vendorId: 'nvidia',
    deviceClass: 'discrete-pc',
    isSoftwareGl: false,
  });
  assert.deepEqual(classifyGpuInfo('AMD Radeon RX 6600 (radeonsi, navi23)', 'AMD'), {
    vendorId: 'amd',
    deviceClass: 'discrete-pc',
    isSoftwareGl: false,
  });
  assert.deepEqual(classifyGpuInfo('AMD Radeon 780M Graphics', 'AMD'), {
    vendorId: 'amd',
    deviceClass: 'integrated-pc',
    isSoftwareGl: false,
  });
  assert.deepEqual(classifyGpuInfo('Intel(R) Arc(TM) A770 Graphics', 'Intel'), {
    vendorId: 'intel',
    deviceClass: 'discrete-pc',
    isSoftwareGl: false,
  });
  assert.deepEqual(classifyGpuInfo('Mesa Intel(R) Iris(R) Xe Graphics (ADL GT2)', 'Intel'), {
    vendorId: 'intel',
    deviceClass: 'integrated-pc',
    isSoftwareGl: false,
  });
  assert.deepEqual(classifyGpuInfo('Adreno (TM) 740', 'Qualcomm', true), {
    vendorId: 'qualcomm',
    deviceClass: 'android-adreno',
    isSoftwareGl: false,
  });
  assert.deepEqual(classifyGpuInfo('Mali-G715-Immortalis MC11', 'ARM', true), {
    vendorId: 'arm',
    deviceClass: 'android-mali',
    isSoftwareGl: false,
  });
  assert.deepEqual(classifyGpuInfo('Apple M3 Pro', 'Apple'), {
    vendorId: 'apple',
    deviceClass: 'apple-gpu',
    isSoftwareGl: false,
  });
  assert.deepEqual(classifyGpuInfo('Google SwiftShader', 'Google Inc.'), {
    vendorId: 'google',
    deviceClass: 'software',
    isSoftwareGl: true,
  });
});

test('isCapableMobileGpu unlocks flagship Android Adreno/Mali and Apple GPUs while excluding software/low-end GPUs', () => {
  assert.equal(
    isCapableMobileGpu({ isHardwareAccelerated: true, deviceClass: 'android-adreno', renderer: 'Adreno (TM) 740', maxTextureSize: 8192 }),
    true
  );
  assert.equal(
    isCapableMobileGpu({ isHardwareAccelerated: true, deviceClass: 'android-adreno', renderer: 'Adreno (TM) 506', maxTextureSize: 4096 }),
    false
  );
  assert.equal(
    isCapableMobileGpu({ isHardwareAccelerated: true, deviceClass: 'android-mali', renderer: 'Mali-G715 MC7', maxTextureSize: 8192 }),
    true
  );
  assert.equal(
    isCapableMobileGpu({ isHardwareAccelerated: true, deviceClass: 'android-mali', renderer: 'Mali-G52', maxTextureSize: 4096 }),
    false
  );
  assert.equal(
    isCapableMobileGpu({ isHardwareAccelerated: false, deviceClass: 'software', renderer: 'SwiftShader', maxTextureSize: 8192 }),
    false
  );
});

test('probeGlContextCapabilities inspects WebGL2, vendor, MSAA, anisotropy, and compressed formats safely', () => {
  const nullCaps = probeGlContextCapabilities(null);
  assert.equal(nullCaps.isSoftwareGl, true);
  assert.equal(nullCaps.isHardwareAccelerated, false);
  assert.equal(nullCaps.webglVersion, 'none');
  assert.equal(nullCaps.renderer, 'none');

  const fakeSwiftGl = {
    RENDERER: 0x1f01,
    VENDOR: 0x1f00,
    MAX_TEXTURE_SIZE: 0x0d33,
    MAX_CUBE_MAP_TEXTURE_SIZE: 0x851c,
    MAX_RENDERBUFFER_SIZE: 0x84e8,
    MAX_TEXTURE_IMAGE_UNITS: 0x8872,
    getExtension: (name: string) =>
      name === 'WEBGL_debug_renderer_info'
        ? { UNMASKED_RENDERER_WEBGL: 0x9246, UNMASKED_VENDOR_WEBGL: 0x9245 }
        : null,
    getParameter: (pname: number) =>
      pname === 0x9246
        ? 'Google SwiftShader'
        : pname === 0x9245
        ? 'Google Inc.'
        : pname === 0x0d33
        ? 8192
        : 4096,
  } as unknown as WebGL2RenderingContext;

  const swiftCaps = probeGlContextCapabilities(fakeSwiftGl);
  assert.equal(swiftCaps.isSoftwareGl, true);
  assert.equal(swiftCaps.isHardwareAccelerated, false);
  assert.equal(swiftCaps.deviceClass, 'software');
  assert.equal(swiftCaps.maxTextureSize, 8192);

  const fakeHwGl = {
    RENDERER: 0x1f01,
    VENDOR: 0x1f00,
    MAX_TEXTURE_SIZE: 0x0d33,
    MAX_CUBE_MAP_TEXTURE_SIZE: 0x851c,
    MAX_RENDERBUFFER_SIZE: 0x84e8,
    MAX_TEXTURE_IMAGE_UNITS: 0x8872,
    MAX_SAMPLES: 0x8d57,
    createVertexArray: () => ({}),
    getExtension: (name: string) => {
      if (name === 'WEBGL_debug_renderer_info') {
        return { UNMASKED_RENDERER_WEBGL: 0x9246, UNMASKED_VENDOR_WEBGL: 0x9245 };
      }
      if (name === 'EXT_texture_filter_anisotropic') {
        return { MAX_TEXTURE_MAX_ANISOTROPY_EXT: 0x84ff };
      }
      if (name === 'EXT_color_buffer_float' || name === 'WEBGL_compressed_texture_astc' || name === 'WEBGL_compressed_texture_etc') {
        return {};
      }
      return null;
    },
    getParameter: (pname: number) => {
      if (pname === 0x9246) return 'Adreno (TM) 740';
      if (pname === 0x9245) return 'Qualcomm';
      if (pname === 0x0d33) return 16384;
      if (pname === 0x8d57) return 4;
      if (pname === 0x84ff) return 16;
      return 16;
    },
  } as unknown as WebGL2RenderingContext;

  const hwCaps = probeGlContextCapabilities(fakeHwGl, { isMobileHint: true });
  assert.equal(hwCaps.isSoftwareGl, false);
  assert.equal(hwCaps.isHardwareAccelerated, true);
  assert.equal(hwCaps.webglVersion, 'webgl2');
  assert.equal(hwCaps.deviceClass, 'android-adreno');
  assert.equal(hwCaps.vendorId, 'qualcomm');
  assert.equal(hwCaps.maxSamples, 4);
  assert.equal(hwCaps.maxAnisotropy, 16);
  assert.equal(hwCaps.floatColorBuffer, true);
  assert.equal(hwCaps.compressedTextures.astc, true);
  assert.equal(hwCaps.compressedTextures.etc2, true);
  assert.equal(hwCaps.maxTextureSize, 16384);
});

test('resolveSceneLightBudget keeps conservative caps on software GL / low / weak while unlocking capable mobile GPUs', () => {
  const swBudget = resolveSceneLightBudget({
    quality: 'ultra',
    isSoftwareGl: true,
    isWeakOrMobile: true,
    safeModeActive: false,
    lampsEnabled: true,
    effectsQuality: 'high',
    capableMobileGpu: false,
  });
  assert.equal(swBudget.allowTorchPointLight, false);
  assert.equal(swBudget.maxVfxPointLights, 0);
  assert.equal(swBudget.allowPmrem, false);
  assert.equal(swBudget.allowPostProcessing, false);
  assert.equal(swBudget.allowPlayerFillLight, true);
  assert.equal(swBudget.maxCavePointLights, 4);

  const flagshipMobileBudget = resolveSceneLightBudget({
    quality: 'ultra',
    isSoftwareGl: false,
    isWeakOrMobile: true,
    safeModeActive: false,
    lampsEnabled: true,
    effectsQuality: 'high',
    capableMobileGpu: true,
  });
  assert.equal(flagshipMobileBudget.allowPmrem, true);
  assert.equal(flagshipMobileBudget.allowPostProcessing, true);
  assert.equal(flagshipMobileBudget.maxVfxPointLights, 1);
  assert.equal(flagshipMobileBudget.maxCavePointLights, 5);

  const lowBudget = resolveSceneLightBudget({
    quality: 'low',
    isSoftwareGl: false,
    isWeakOrMobile: false,
    safeModeActive: false,
    lampsEnabled: true,
    effectsQuality: 'high',
  });
  assert.equal(lowBudget.allowTorchPointLight, false);
  assert.equal(lowBudget.maxVfxPointLights, 0);
  assert.equal(lowBudget.allowPlayerFillLight, true);
  assert.equal(lowBudget.maxCavePointLights, 4);

  const hwUltraBudget = resolveSceneLightBudget({
    quality: 'ultra',
    isSoftwareGl: false,
    isWeakOrMobile: false,
    safeModeActive: false,
    lampsEnabled: true,
    effectsQuality: 'high',
  });
  assert.equal(hwUltraBudget.allowTorchPointLight, true);
  assert.equal(hwUltraBudget.maxVfxPointLights, 1);
  assert.equal(hwUltraBudget.allowPmrem, true);
  assert.equal(hwUltraBudget.allowPostProcessing, true);
  assert.equal(hwUltraBudget.allowPlayerFillLight, true);
  assert.equal(hwUltraBudget.maxCavePointLights, 5);

  const hwTotalPointLights = (hwUltraBudget.allowTorchPointLight ? 1 : 0) + hwUltraBudget.maxVfxPointLights;
  assert.ok(hwTotalPointLights <= 2, `Hardware scene PointLights must stay capped <= 2, got ${hwTotalPointLights}`);
  assert.ok(
    hwUltraBudget.maxCavePointLights >= 4 && hwUltraBudget.maxCavePointLights <= 6,
    `Cave PointLight pool must stay capped within 4-6, got ${hwUltraBudget.maxCavePointLights}`
  );
});
