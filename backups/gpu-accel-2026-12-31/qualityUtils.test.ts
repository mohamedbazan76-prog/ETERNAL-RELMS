import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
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
  assert.equal(isSoftwareRendererString('NVIDIA GeForce RTX 4070/PCIe/SSE2'), false);
  assert.equal(isSoftwareRendererString('Apple M3 Pro'), false);
  assert.equal(isSoftwareRendererString(''), false);
});

test('probeGlContextCapabilities inspects existing GL context safely without extra canvas', () => {
  const nullCaps = probeGlContextCapabilities(null);
  assert.equal(nullCaps.isSoftwareGl, true);
  assert.equal(nullCaps.renderer, 'none');

  const fakeSwiftGl = {
    RENDERER: 0x1f01,
    MAX_TEXTURE_SIZE: 0x0d33,
    getExtension: (name: string) =>
      name === 'WEBGL_debug_renderer_info' ? { UNMASKED_RENDERER_WEBGL: 0x9246 } : null,
    getParameter: (pname: number) =>
      pname === 0x9246 ? 'Google SwiftShader' : pname === 0x0d33 ? 8192 : 'WebGL',
  } as unknown as WebGL2RenderingContext;

  const swiftCaps = probeGlContextCapabilities(fakeSwiftGl);
  assert.equal(swiftCaps.isSoftwareGl, true);
  assert.equal(swiftCaps.maxTextureSize, 8192);

  const fakeHwGl = {
    RENDERER: 0x1f01,
    MAX_TEXTURE_SIZE: 0x0d33,
    getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 0x9246 }),
    getParameter: (pname: number) =>
      pname === 0x9246 ? 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)' : 16384,
  } as unknown as WebGL2RenderingContext;

  const hwCaps = probeGlContextCapabilities(fakeHwGl);
  assert.equal(hwCaps.isSoftwareGl, false);
  assert.equal(hwCaps.maxTextureSize, 16384);
});

test('resolveSceneLightBudget keeps 0 PointLights on software GL, weak/mobile, low, and safeMode', () => {
  const swBudget = resolveSceneLightBudget({
    quality: 'ultra',
    isSoftwareGl: true,
    isWeakOrMobile: true,
    safeModeActive: false,
    lampsEnabled: true,
    effectsQuality: 'high',
  });
  assert.equal(swBudget.allowTorchPointLight, false);
  assert.equal(swBudget.maxVfxPointLights, 0);
  assert.equal(swBudget.allowPmrem, false);
  assert.equal(swBudget.allowPostProcessing, false);
  assert.equal(swBudget.allowPlayerFillLight, true);
  assert.equal(swBudget.maxCavePointLights, 4);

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
