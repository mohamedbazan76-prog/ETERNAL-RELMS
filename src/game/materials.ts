import * as THREE from 'three';
import type { GraphicsQuality } from '../shared/gameData';
import {
  computeHeightCacheKey,
  computeSobelNormalAndRoughnessBytes,
  getOrComputeHeightAoBytes,
} from './materialHeightGen';

export interface DamageWeatherUniformRef {
  value: THREE.Vector3; // x = blood/damage [0..1], y = battle grime/soot [0..1], z = wetness [0..1]
}

/**
 * Attaches a mobile-cheap per-material blood, battle-grime, and wetness shader modifier
 * via onBeforeCompile with customProgramCacheKey. Zero extra draw calls or meshes.
 */
export function applyDamageWeatherShader(
  mat: THREE.MeshStandardMaterial,
  sharedRef?: DamageWeatherUniformRef
): DamageWeatherUniformRef {
  if (mat.userData?.damageWeatherUniform) {
    return mat.userData.damageWeatherUniform as DamageWeatherUniformRef;
  }
  const uniformRef: DamageWeatherUniformRef = sharedRef ?? { value: new THREE.Vector3(0, 0, 0) };
  const prevCompile = mat.onBeforeCompile;
  const prevCacheKey = mat.customProgramCacheKey;

  mat.customProgramCacheKey = function () {
    const base = prevCacheKey ? prevCacheKey.call(this) : '';
    return base ? `${base}|er_dw_v1` : 'er_dw_v1';
  };

  mat.onBeforeCompile = function (shader, rendererRef) {
    try {
      if (prevCompile) prevCompile.call(this, shader, rendererRef);
      if (
        !shader.vertexShader.includes('#include <common>') ||
        !shader.vertexShader.includes('#include <begin_vertex>') ||
        !shader.fragmentShader.includes('#include <common>') ||
        !shader.fragmentShader.includes('#include <color_fragment>')
      ) {
        return;
      }
      shader.uniforms.uDamageWeather = uniformRef;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vDwPos;
varying vec3 vDwNorm;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vDwPos = position;
vDwNorm = normal;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uDamageWeather;
varying vec3 vDwPos;
varying vec3 vDwNorm;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
if (uDamageWeather.x + uDamageWeather.y + uDamageWeather.z > 0.01) {
  float dwSeed = sin(vDwPos.x * 19.7 + vDwPos.y * 13.3 + vDwPos.z * 23.1);
  float dwStreak = smoothstep(0.05, 0.78, 0.5 + 0.5 * sin(vDwPos.y * 9.5 + dwSeed * 2.4));
  // Battle grime/soot settles near lower body & crevices
  float grimeMask = clamp((1.0 - smoothstep(-0.1, 1.35, vDwPos.y)) * 0.68 + max(0.0, -vDwNorm.y) * 0.45 + dwSeed * 0.14, 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.46, 0.42, 0.36), uDamageWeather.y * grimeMask * 0.65);
  // Crimson-brown wound splatter streaks
  float bloodMask = smoothstep(0.32, 0.88, dwStreak * 0.72 + (0.5 + 0.5 * cos(vDwPos.x * 14.0 - vDwPos.z * 11.0)) * 0.35);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.035, 0.025), uDamageWeather.x * bloodMask * 0.78);
  // Rain/marsh wetness darkens porous albedo slightly
  diffuseColor.rgb *= (1.0 - uDamageWeather.z * 0.16);
}`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
if (uDamageWeather.z > 0.01 || uDamageWeather.x > 0.05) {
  float wetBoost = clamp(uDamageWeather.z * 0.55 + uDamageWeather.x * 0.2, 0.0, 0.72);
  roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.22), wetBoost);
}`
      );
    } catch (err) {
      console.warn('Skipped damage/weather shader patch:', err);
    }
  };

  mat.userData = { ...mat.userData, damageWeatherUniform: uniformRef };
  mat.needsUpdate = true;
  return uniformRef;
}

export interface ProceduralMaterialLibrary {
  cobblestone: THREE.MeshStandardMaterial;
  stoneWall: THREE.MeshStandardMaterial;
  timber: THREE.MeshStandardMaterial;
  woodFloor: THREE.MeshStandardMaterial;
  roofTile: THREE.MeshStandardMaterial;
  roofSlate: THREE.MeshStandardMaterial;
  ruinSandstone: THREE.MeshStandardMaterial;
  caveObsidian: THREE.MeshStandardMaterial;
  bark: THREE.MeshStandardMaterial;
  grassGround: THREE.MeshStandardMaterial;
  dirtGround: THREE.MeshStandardMaterial;
  sandGround: THREE.MeshStandardMaterial;
  basaltGround: THREE.MeshStandardMaterial;
  stoneStairs: THREE.MeshStandardMaterial;
  rockMat: THREE.MeshStandardMaterial;
  water: THREE.MeshPhysicalMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  goldMetal: THREE.MeshStandardMaterial;
  steelMetal: THREE.MeshStandardMaterial;
  darkIron: THREE.MeshStandardMaterial;
  bladeDamascusMat: THREE.MeshStandardMaterial;
  furMat: THREE.MeshStandardMaterial;
  ratSkinMat: THREE.MeshStandardMaterial;
  trollHideMat: THREE.MeshStandardMaterial;
  orcSkinMat: THREE.MeshStandardMaterial;
  leatherMat: THREE.MeshStandardMaterial;
  chainmailMat: THREE.MeshStandardMaterial;
  clothMat: THREE.MeshStandardMaterial;
  plasterTimberMat: THREE.MeshStandardMaterial;
  litWindowMat: THREE.MeshStandardMaterial;
  leafFoliageMat: THREE.MeshStandardMaterial;
  caveRockMat: THREE.MeshStandardMaterial;
  lanternGlowMat: THREE.MeshStandardMaterial;
  flameGlowMat: THREE.MeshStandardMaterial;
  carvedStoneMat: THREE.MeshStandardMaterial;
  carvedTrimMat: THREE.MeshStandardMaterial;
  worldTimber: THREE.MeshStandardMaterial;
  worldBark: THREE.MeshStandardMaterial;
  caveCeilingMat: THREE.MeshStandardMaterial;
  bronzeMetal: THREE.MeshStandardMaterial;
  crimsonSteel: THREE.MeshStandardMaterial;
  emeraldScaleMat: THREE.MeshStandardMaterial;
  silverSteel: THREE.MeshStandardMaterial;
  obsidianSteel: THREE.MeshStandardMaterial;
  darkLeatherMat: THREE.MeshStandardMaterial;
  boneMat: THREE.MeshStandardMaterial;
  weatheredBoneMat: THREE.MeshStandardMaterial;
  skinTemplateMat: THREE.MeshStandardMaterial;
  hairTemplateMat: THREE.MeshStandardMaterial;
  velvetClothMat: THREE.MeshStandardMaterial;
  aetherMarbleMat: THREE.MeshStandardMaterial;
  aetherRoofAzureMat: THREE.MeshStandardMaterial;
  mossBarkMat: THREE.MeshStandardMaterial;
  frostRockMat: THREE.MeshStandardMaterial;
  frostSnowFloor: THREE.MeshStandardMaterial;
  magmaRockMat: THREE.MeshStandardMaterial;
  updateOcclusionUniforms: (
    camX: number,
    camY: number,
    camZ: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    isUnderground: boolean,
    enabled: boolean
  ) => void;
  updateWaterUniforms: (
    elapsedSec: number,
    skyColor?: THREE.Color,
    sunColor?: THREE.Color
  ) => void;
  getQuality: () => GraphicsQuality;
  applyQualityMapToMaterial: (mat: THREE.MeshStandardMaterial) => void;
  applyQuality: (quality: GraphicsQuality) => void;
  disableCustomShaders: () => void;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

// Deterministic pseudo-random for rich, repeatable organic procedural noise
function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function configureTexture(
  tex: THREE.CanvasTexture,
  maxAniso: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const _generatedAoByNormal = new WeakMap<THREE.Texture, THREE.CanvasTexture>();

/**
 * Synthesizes seamless periodic tangent-space normalMap + calibrated roughnessMap
 * + crevice ambient occlusion aoMap (bound on UV channel 0 so every existing geometry
 * gains contact/mortar depth with zero extra uv2 buffer allocation).
 */
interface PendingAoSpec {
  src: Uint8ClampedArray;
  width: number;
  height: number;
  maxAniso: number;
  repeatX: number;
  repeatY: number;
  cacheKey: string;
}

const _pendingAoByNormal = new WeakMap<THREE.Texture, PendingAoSpec>();

function createNormalAndRoughnessFromHeight(
  heightCanvas: HTMLCanvasElement,
  normalStrength: number,
  baseRoughness: number,
  roughnessRange: number,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
  invertRoughness = false
): { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture; aoMap: THREE.CanvasTexture | null } {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const [nCan, nCtx] = makeCanvas(w, h);
  const [rCan, rCtx] = makeCanvas(w, h);
  const nImg = nCtx.createImageData(w, h);
  const rImg = rCtx.createImageData(w, h);

  const { normalBytes, roughnessBytes } = computeSobelNormalAndRoughnessBytes(
    src,
    w,
    h,
    normalStrength,
    baseRoughness,
    roughnessRange,
    invertRoughness
  );

  nImg.data.set(normalBytes);
  rImg.data.set(roughnessBytes);

  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const normalMap = configureTexture(new THREE.CanvasTexture(nCan), maxAniso, false, repeatX, repeatY);
  const roughnessMap = configureTexture(new THREE.CanvasTexture(rCan), maxAniso, false, repeatX, repeatY);

  // Defer crevice AO map generation off the synchronous startup critical path.
  // Staged worker inside createMaterialLibrary computes, caches, and attaches each aoMap cleanly.
  _pendingAoByNormal.set(normalMap, {
    src: new Uint8ClampedArray(src),
    width: w,
    height: h,
    maxAniso,
    repeatX,
    repeatY,
    cacheKey: computeHeightCacheKey(src, w, h, 0.72, 0.36),
  });

  return { normalMap, roughnessMap, aoMap: null };
}

function createCobbleTextures(maxAniso: number) {
  const [c, ctx] = makeCanvas(256, 256);
  const [b, bctx] = makeCanvas(256, 256);

  // Recessed earthy sandy-slate mortar bed
  ctx.fillStyle = '#38352f';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#242424';
  bctx.fillRect(0, 0, 256, 256);

  // Subtle damp moss & soil variation inside mortar seams
  for (let i = 0; i < 85; i++) {
    const mx = hash2(i, 1) * 256;
    const my = hash2(i, 2) * 256;
    const isMoss = i % 3 === 0;
    ctx.fillStyle = isMoss
      ? `rgba(54, 70, 44, ${0.16 + hash2(i, 3) * 0.22})`
      : `rgba(74, 65, 52, ${0.18 + hash2(i, 3) * 0.2})`;
    ctx.beginPath();
    ctx.arc(mx, my, 4 + hash2(i, 4) * 10, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hand-laid irregular medieval granite & limestone cobble courses (varied block widths & jittered corners)
  const rows = 7;
  const rowH = 256 / rows;
  const drawIrregularStone = (
    targetCtx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    seed: number
  ) => {
    const j = (n: number) => (hash2(seed, n) - 0.5) * 3.4;
    const ch = 3.5;
    targetCtx.beginPath();
    targetCtx.moveTo(x + ch + j(1), y + j(2));
    targetCtx.lineTo(x + w - ch + j(3), y + j(4));
    targetCtx.lineTo(x + w + j(5), y + ch + j(6));
    targetCtx.lineTo(x + w + j(7), y + h - ch + j(8));
    targetCtx.lineTo(x + w - ch + j(9), y + h + j(10));
    targetCtx.lineTo(x + ch + j(11), y + h + j(12));
    targetCtx.lineTo(x + j(13), y + h - ch + j(14));
    targetCtx.lineTo(x + j(15), y + ch + j(16));
    targetCtx.closePath();
  };

  for (let r = 0; r < rows; r++) {
    let cursorX = -((r * 29) % 44);
    let colIdx = 0;
    while (cursorX < 256) {
      const seed = r * 31 + colIdx * 17 + 5;
      const stoneW = 28 + Math.floor(hash2(seed, 21) * 28);
      const x = cursorX + 2.2;
      const y = r * rowH + 2.2 + (hash2(seed, 22) - 0.5) * 1.8;
      const w = stoneW - 4.4;
      const h = rowH - 4.6;

      // Natural muted granite / weathered limestone / slate stone palette
      const lum = 78 + Math.floor(hash2(seed, 23) * 34);
      const warm = Math.floor((hash2(seed, 24) - 0.45) * 16);
      const cool = Math.floor((hash2(seed, 25) - 0.5) * 10);
      const r0 = Math.max(42, Math.min(150, lum + warm));
      const g0 = Math.max(42, Math.min(148, lum + Math.floor(warm * 0.65)));
      const b0 = Math.max(40, Math.min(145, lum - Math.floor(warm * 0.4) + cool));

      // Paint across periodic wrap seam so texture tiles seamlessly
      for (const wrapX of [0, -256, 256]) {
        const sx = x + wrapX;
        if (sx + w < -4 || sx > 260) continue;

        const grad = ctx.createLinearGradient(sx, y, sx + w * 0.65, y + h);
        grad.addColorStop(0, `rgb(${Math.min(255, r0 + 13)}, ${Math.min(255, g0 + 11)}, ${Math.min(255, b0 + 8)})`);
        grad.addColorStop(0.55, `rgb(${r0}, ${g0}, ${b0})`);
        grad.addColorStop(1, `rgb(${Math.max(18, r0 - 16)}, ${Math.max(18, g0 - 16)}, ${Math.max(18, b0 - 15)})`);

        drawIrregularStone(ctx, sx, y, w, h, seed);
        ctx.fillStyle = grad;
        ctx.fill();

        // Subtle chiseled top-edge catchlight & recessed bottom shadow
        ctx.strokeStyle = 'rgba(218, 210, 194, 0.13)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Mineral speckle & surface pitting inside each cobble
        for (let s = 0; s < 10; s++) {
          const px = sx + 3 + hash2(seed + s * 3, 41) * Math.max(2, w - 6);
          const py = y + 3 + hash2(seed + s * 5, 43) * Math.max(2, h - 6);
          ctx.fillStyle = s % 2 === 0 ? 'rgba(18, 16, 14, 0.17)' : 'rgba(220, 214, 200, 0.11)';
          ctx.fillRect(px, py, 2, 1.5);
        }

        // Occasional fine stone hairline crack
        if (hash2(seed, 51) > 0.72) {
          ctx.strokeStyle = 'rgba(28, 25, 22, 0.28)';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(sx + w * 0.25, y + h * 0.2);
          ctx.lineTo(sx + w * 0.52, y + h * 0.55);
          ctx.lineTo(sx + w * 0.72, y + h * 0.78);
          ctx.stroke();
        }

        // Height bump per stone (center slightly crowned for realistic angled light catch)
        const bh = 148 + Math.floor(hash2(seed, 33) * 68);
        drawIrregularStone(bctx, sx, y, w, h, seed);
        bctx.fillStyle = `rgb(${bh}, ${bh}, ${bh})`;
        bctx.fill();
        bctx.strokeStyle = 'rgba(70, 70, 70, 0.65)';
        bctx.lineWidth = 1.5;
        bctx.stroke();
      }

      cursorX += stoneW;
      colIdx++;
    }
  }

  return {
    map: configureTexture(new THREE.CanvasTexture(c), maxAniso, true, 1, 1),
    bumpMap: configureTexture(new THREE.CanvasTexture(b), maxAniso, false, 1, 1),
  };
}

function createStoneBrickTextures(
  maxAniso: number,
  baseHue: [number, number, number],
  mortarColor = '#23201c',
  weatheringTint?: string
) {
  const [c, ctx] = makeCanvas(256, 256);
  const [b, bctx] = makeCanvas(256, 256);
  ctx.fillStyle = mortarColor;
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#181818';
  bctx.fillRect(0, 0, 256, 256);

  // Irregular dressed ashlar medieval masonry courses (varied lengths + chiseled bevels)
  const rows = 8;
  const rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    let cursorX = -((r * 37) % 52);
    let k = 0;
    while (cursorX < 256) {
      const seed = r * 29 + k * 13 + 7;
      const bw = 42 + Math.floor(hash2(seed, 3) * 34);
      const x = cursorX + 2;
      const y = r * rh + 2;
      const w = bw - 4;
      const h = rh - 4;
      const v = Math.floor((hash2(seed, 7) - 0.5) * 34);
      const warm = Math.floor((hash2(seed, 9) - 0.5) * 12);
      const rC = Math.max(16, Math.min(238, baseHue[0] + v + warm));
      const gC = Math.max(16, Math.min(238, baseHue[1] + v + Math.floor(warm * 0.6)));
      const bC = Math.max(16, Math.min(238, baseHue[2] + v - Math.floor(warm * 0.3)));

      for (const wrapX of [0, -256, 256]) {
        const sx = x + wrapX;
        if (sx + w < -4 || sx > 260) continue;

        const grad = ctx.createLinearGradient(sx, y, sx, y + h);
        grad.addColorStop(0, `rgb(${Math.min(255, rC + 12)}, ${Math.min(255, gC + 11)}, ${Math.min(255, bC + 9)})`);
        grad.addColorStop(0.7, `rgb(${rC}, ${gC}, ${bC})`);
        grad.addColorStop(1, `rgb(${Math.max(0, rC - 18)}, ${Math.max(0, gC - 18)}, ${Math.max(0, bC - 16)})`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(sx, y, w, h, 2.5);
        ctx.fill();

        // Subtle chiseled face pitting & mortar edge dust
        for (let s = 0; s < 14; s++) {
          const px = sx + 2 + hash2(seed + s * 3, 19) * Math.max(2, w - 4);
          const py = y + 2 + hash2(seed + s * 7, 23) * Math.max(2, h - 4);
          ctx.fillStyle = s % 2 === 0 ? 'rgba(0,0,0,0.14)' : 'rgba(235,228,214,0.09)';
          ctx.fillRect(px, py, 2.2, 1.8);
        }

        const bh = 165 + Math.floor(hash2(seed, 17) * 65);
        bctx.fillStyle = `rgb(${bh},${bh},${bh})`;
        bctx.beginPath();
        bctx.roundRect(sx, y, w, h, 2.5);
        bctx.fill();
      }
      cursorX += bw;
      k++;
    }
  }

  // Vertical rain-streak weathering & mossy dampness
  for (let i = 0; i < 24; i++) {
    const wx = hash2(i, 61) * 256;
    const wy = hash2(i, 63) * 180;
    const wh = 24 + hash2(i, 67) * 70;
    ctx.fillStyle = 'rgba(28, 26, 22, 0.12)';
    ctx.fillRect(wx, wy, 3 + hash2(i, 71) * 5, wh);
  }

  if (weatheringTint) {
    for (let i = 0; i < 48; i++) {
      ctx.fillStyle = weatheringTint;
      ctx.beginPath();
      ctx.arc(hash2(i, 31) * 256, hash2(i, 47) * 256, 6 + hash2(i, 53) * 14, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return {
    map: configureTexture(new THREE.CanvasTexture(c), maxAniso, true, 1.5, 1.5),
    bumpMap: configureTexture(new THREE.CanvasTexture(b), maxAniso, false, 1.5, 1.5),
  };
}

function createOrganicGroundTextures(
  maxAniso: number,
  baseRgb: [number, number, number],
  accentRgb: [number, number, number],
  darkRgb: [number, number, number],
  speckleCount = 1400
) {
  const [c, ctx] = makeCanvas(256, 256);
  const [b, bctx] = makeCanvas(256, 256);

  ctx.fillStyle = `rgb(${baseRgb[0]}, ${baseRgb[1]}, ${baseRgb[2]})`;
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);

  // Soft mottled organic biome patches
  for (let i = 0; i < 95; i++) {
    const px = hash2(i, 10) * 256;
    const py = hash2(i, 20) * 256;
    const rad = 10 + hash2(i, 30) * 28;
    const useAccent = i % 2 === 0;
    const col = useAccent ? accentRgb : darkRgb;
    const grad = ctx.createRadialGradient(px, py, 1, px, py, rad);
    grad.addColorStop(0, `rgba(${col[0]}, ${col[1]}, ${col[2]}, 0.36)`);
    grad.addColorStop(1, `rgba(${col[0]}, ${col[1]}, ${col[2]}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();

    const bv = useAccent ? 158 : 98;
    bctx.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.28)`;
    bctx.beginPath();
    bctx.arc(px, py, rad * 0.75, 0, Math.PI * 2);
    bctx.fill();
  }

  // Fine natural grain / grass blades / pebbles
  for (let i = 0; i < speckleCount; i++) {
    const sx = hash2(i * 3, 7) * 256;
    const sy = hash2(i * 5, 13) * 256;
    const bright = hash2(i, 17) > 0.5;
    const col = bright ? accentRgb : darkRgb;
    ctx.fillStyle = `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${0.24 + hash2(i, 23) * 0.34})`;
    ctx.fillRect(sx, sy, 2 + Math.floor(hash2(i, 29) * 3), 2 + Math.floor(hash2(i, 37) * 2));

    const bv = bright ? 195 : 70;
    bctx.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
    bctx.fillRect(sx, sy, 2, 2);
  }

  return {
    map: configureTexture(new THREE.CanvasTexture(c), maxAniso, true, 1, 1),
    bumpMap: configureTexture(new THREE.CanvasTexture(b), maxAniso, false, 1, 1),
  };
}

function createWoodPlankTextures(maxAniso: number, baseRgb: [number, number, number]) {
  const [c, ctx] = makeCanvas(256, 256);
  const [b, bctx] = makeCanvas(256, 256);
  ctx.fillStyle = `rgb(${baseRgb[0]}, ${baseRgb[1]}, ${baseRgb[2]})`;
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, 256, 256);

  const planks = 6;
  const ph = 256 / planks;
  for (let p = 0; p < planks; p++) {
    const y0 = p * ph;
    const delta = Math.floor((hash2(p, 4) - 0.5) * 26);
    ctx.fillStyle = `rgb(${baseRgb[0] + delta}, ${baseRgb[1] + delta}, ${baseRgb[2] + Math.floor(delta * 0.7)})`;
    ctx.fillRect(0, y0 + 1, 256, ph - 2);

    // Grain streaks
    for (let g = 0; g < 18; g++) {
      const gy = y0 + 2 + hash2(p * 19, g) * (ph - 4);
      ctx.fillStyle = g % 2 === 0 ? 'rgba(24, 12, 4, 0.18)' : 'rgba(255, 224, 180, 0.08)';
      ctx.fillRect(0, gy, 256, 1.5);
    }

    // Plank seam
    ctx.fillStyle = 'rgba(18, 10, 5, 0.75)';
    ctx.fillRect(0, y0, 256, 2);
    bctx.fillStyle = '#242424';
    bctx.fillRect(0, y0, 256, 2);
  }

  return {
    map: configureTexture(new THREE.CanvasTexture(c), maxAniso, true, 1.5, 1.5),
    bumpMap: configureTexture(new THREE.CanvasTexture(b), maxAniso, false, 1.5, 1.5),
  };
}

function createRoofShingleTextures(
  maxAniso: number,
  palette: { base: [number, number, number]; shadow: string; mossAlpha: number } = {
    base: [98, 48, 38],
    shadow: '#271411',
    mossAlpha: 0.16,
  }
) {
  const [c, ctx] = makeCanvas(256, 256);
  const [b, bctx] = makeCanvas(256, 256);
  ctx.fillStyle = palette.shadow;
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#1e1e1e';
  bctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const rh = 32;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * 16;
    for (let k = -1; k < 9; k++) {
      const x = k * 32 + off;
      const y = r * rh;
      const seed = r * 19 + k * 7;
      const v = Math.floor((hash2(seed, 1) - 0.5) * 30);
      const rC = Math.max(20, Math.min(220, palette.base[0] + v));
      const gC = Math.max(20, Math.min(220, palette.base[1] + Math.floor(v * 0.72)));
      const bC = Math.max(20, Math.min(220, palette.base[2] + Math.floor(v * 0.65)));

      const grad = ctx.createLinearGradient(x, y, x, y + 30);
      grad.addColorStop(0, `rgb(${Math.max(12, rC - 22)}, ${Math.max(12, gC - 16)}, ${Math.max(12, bC - 14)})`);
      grad.addColorStop(0.35, `rgb(${rC}, ${gC}, ${bC})`);
      grad.addColorStop(1, `rgb(${Math.min(240, rC + 12)}, ${Math.min(240, gC + 10)}, ${Math.min(240, bC + 8)})`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(x + 1, y + 1, 30, 30, [2, 2, 7, 7]);
      ctx.fill();

      // Overlap drop shadow at shingle butt edge
      ctx.fillStyle = 'rgba(12, 8, 6, 0.34)';
      ctx.fillRect(x + 1, y + 29, 30, 3);

      // Subtle shingle surface grain
      for (let g = 0; g < 4; g++) {
        ctx.fillStyle = g % 2 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,245,230,0.06)';
        ctx.fillRect(x + 4 + hash2(seed, g + 5) * 22, y + 5 + hash2(seed, g + 11) * 20, 2, 6);
      }

      const bGrad = bctx.createLinearGradient(x, y, x, y + 30);
      const bh = 155 + Math.floor(v * 0.8);
      bGrad.addColorStop(0, `rgb(${Math.max(50, bh - 45)}, ${Math.max(50, bh - 45)}, ${Math.max(50, bh - 45)})`);
      bGrad.addColorStop(1, `rgb(${Math.min(245, bh + 35)}, ${Math.min(245, bh + 35)}, ${Math.min(245, bh + 35)})`);
      bctx.fillStyle = bGrad;
      bctx.beginPath();
      bctx.roundRect(x + 1, y + 1, 30, 29, [2, 2, 7, 7]);
      bctx.fill();
    }
  }

  // Subtle weathered lichen / moss patina on aged roof courses
  for (let i = 0; i < 36; i++) {
    const mx = hash2(i, 31) * 256;
    const my = hash2(i, 37) * 256;
    ctx.fillStyle = `rgba(62, 78, 48, ${palette.mossAlpha * (0.5 + hash2(i, 41))})`;
    ctx.beginPath();
    ctx.arc(mx, my, 4 + hash2(i, 43) * 11, 0, Math.PI * 2);
    ctx.fill();
  }

  return {
    map: configureTexture(new THREE.CanvasTexture(c), maxAniso, true, 2, 2),
    bumpMap: configureTexture(new THREE.CanvasTexture(b), maxAniso, false, 2, 2),
  };
}

function createForgedMetalTextures(maxAniso: number) {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const [b, bctx] = makeCanvas(size, size);

  // Neutral forged metallic albedo (cleanly tinted by material.color for steel, silver, gold, bronze, crimson, dark iron)
  const baseGrad = ctx.createLinearGradient(0, 0, size, size);
  baseGrad.addColorStop(0, '#dde2e8');
  baseGrad.addColorStop(0.5, '#cdd3dc');
  baseGrad.addColorStop(1, '#dce1e7');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Hand-hammered planishing dimples & subtle heat-treat patina variation
  for (let i = 0; i < 280; i++) {
    const x = hash2(i, 2) * size;
    const y = hash2(i, 5) * size;
    const rad = 8 + hash2(i, 8) * 24;
    const light = i % 2 === 0;
    const grad = ctx.createRadialGradient(x, y, 1, x, y, rad);
    grad.addColorStop(0, light ? 'rgba(255, 255, 255, 0.2)' : 'rgba(62, 68, 80, 0.26)');
    grad.addColorStop(0.7, light ? 'rgba(220, 226, 235, 0.08)' : 'rgba(92, 98, 112, 0.1)');
    grad.addColorStop(1, 'rgba(180, 184, 190, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();

    const bv = light ? 168 : 88;
    const bGrad = bctx.createRadialGradient(x, y, 1, x, y, rad * 0.85);
    bGrad.addColorStop(0, `rgba(${bv}, ${bv}, ${bv}, 0.42)`);
    bGrad.addColorStop(1, 'rgba(128, 128, 128, 0)');
    bctx.fillStyle = bGrad;
    bctx.beginPath();
    bctx.arc(x, y, rad * 0.85, 0, Math.PI * 2);
    bctx.fill();
  }

  // Anisotropic brushed-steel grain (fine parallel polish streaks)
  for (let i = 0; i < 640; i++) {
    const y = hash2(i * 5, 3) * size;
    const x = hash2(i * 3, 7) * size;
    const len = 36 + hash2(i, 12) * 110;
    const bright = hash2(i, 15) > 0.44;
    ctx.strokeStyle = bright ? 'rgba(255,255,255,0.12)' : 'rgba(54,60,72,0.12)';
    ctx.lineWidth = 0.7 + hash2(i, 18) * 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + (hash2(i, 21) - 0.5) * 1.4);
    ctx.stroke();

    bctx.strokeStyle = bright ? 'rgba(164,164,164,0.35)' : 'rgba(96,96,96,0.35)';
    bctx.lineWidth = 0.8;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.lineTo(x + len, y + (hash2(i, 21) - 0.5) * 1.4);
    bctx.stroke();
  }

  // Authentic combat micro-scratches & bright edge gouges
  for (let i = 0; i < 720; i++) {
    const x = hash2(i * 3, 11) * size;
    const y = hash2(i * 7, 13) * size;
    const len = 12 + hash2(i, 17) * 42;
    const angle = (hash2(i, 19) - 0.5) * 0.9;
    const ex = x + Math.cos(angle) * len;
    const ey = y + Math.sin(angle) * len;
    const bright = hash2(i, 23) > 0.42;
    ctx.strokeStyle = bright ? 'rgba(255, 255, 255, 0.22)' : 'rgba(38, 42, 50, 0.26)';
    ctx.lineWidth = 0.65 + hash2(i, 29) * 1.05;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    bctx.strokeStyle = bright ? 'rgba(196,196,196,0.62)' : 'rgba(72,72,72,0.62)';
    bctx.lineWidth = 1.05;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.lineTo(ex, ey);
    bctx.stroke();
  }

  // Tiny forged micro-pits & carbon slag specks
  for (let i = 0; i < 480; i++) {
    const x = hash2(i * 7, 31) * size;
    const y = hash2(i * 11, 37) * size;
    const r = 0.7 + hash2(i, 41) * 1.6;
    ctx.fillStyle = 'rgba(36, 40, 48, 0.22)';
    ctx.fillRect(x, y, r, r);
    bctx.fillStyle = 'rgba(64, 64, 64, 0.6)';
    bctx.fillRect(x, y, r, r);
  }

  // Tighter roughness range so specular reflections gleam realistically off forged plates
  const pbr = createNormalAndRoughnessFromHeight(b, 2.55, 0.58, 0.24, maxAniso, 1.5, 1.5);
  return {
    map: configureTexture(new THREE.CanvasTexture(c), maxAniso, true, 1.5, 1.5),
    bumpMap: configureTexture(new THREE.CanvasTexture(b), maxAniso, false, 1.5, 1.5),
    normalMap: pbr.normalMap,
    roughnessMap: pbr.roughnessMap,
  };
}

function createContactShadowTexture() {
  const [c, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  grad.addColorStop(0.5, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFurTextures(maxAniso: number) {
  const [c, ctx] = makeCanvas(256, 256);
  const [b, bctx] = makeCanvas(256, 256);

  // Neutral mottled ash-umber pelt base (allows natural tinting without looking toy brown)
  ctx.fillStyle = '#5e564e';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#4e4e4e';
  bctx.fillRect(0, 0, 256, 256);

  // Organic mottled dark/light undercoat fur patches
  for (let i = 0; i < 64; i++) {
    const px = hash2(i, 4) * 256;
    const py = hash2(i, 9) * 256;
    const rad = 14 + hash2(i, 15) * 30;
    const grad = ctx.createRadialGradient(px, py, 2, px, py, rad);
    const light = i % 2 === 0;
    grad.addColorStop(0, light ? 'rgba(154, 142, 128, 0.36)' : 'rgba(38, 34, 30, 0.42)');
    grad.addColorStop(1, 'rgba(72, 66, 58, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dense layered feral guard-hair & fine underfur strokes (seamless wrapped)
  for (let i = 0; i < 2800; i++) {
    const x = hash2(i * 3, 1) * 256;
    const y = hash2(i * 5, 2) * 256;
    const len = 6 + hash2(i, 3) * 14;
    const sway = (hash2(i, 6) - 0.5) * 4.2;
    const tone = hash2(i, 8);
    const silverTip = tone > 0.86 ? 26 : 0;
    const r = Math.min(230, Math.round(58 + tone * 92 + silverTip));
    const g = Math.min(225, Math.round(54 + tone * 84 + silverTip));
    const bl = Math.min(220, Math.round(48 + tone * 76 + silverTip));
    ctx.strokeStyle = `rgba(${r}, ${g}, ${bl}, 0.74)`;
    ctx.lineWidth = 0.85 + hash2(i, 11) * 0.95;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + sway, y + len);
    ctx.stroke();

    const bv = Math.round(78 + tone * 162);
    bctx.strokeStyle = `rgb(${bv}, ${bv}, ${bv})`;
    bctx.lineWidth = 1.1;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.lineTo(x + sway, y + len);
    bctx.stroke();
  }

  return {
    map: configureTexture(new THREE.CanvasTexture(c), maxAniso, true, 2, 2),
    bumpMap: configureTexture(new THREE.CanvasTexture(b), maxAniso, false, 2, 2),
  };
}

function createTrollHideTextures(maxAniso: number) {
  const [c, ctx] = makeCanvas(256, 256);
  const [b, bctx] = makeCanvas(256, 256);

  ctx.fillStyle = '#5c6655';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#7c7c7c';
  bctx.fillRect(0, 0, 256, 256);

  // Mottled weathered stone-hide & moss blotches
  for (let i = 0; i < 90; i++) {
    const x = hash2(i, 12) * 256;
    const y = hash2(i, 18) * 256;
    const r = 10 + hash2(i, 24) * 26;
    const type = i % 3;
    const col =
      type === 0 ? 'rgba(66, 84, 52, 0.35)' : type === 1 ? 'rgba(116, 124, 106, 0.28)' : 'rgba(46, 52, 44, 0.35)';
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, col);
    grad.addColorStop(1, 'rgba(60,65,55,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Deep skin creases & rough warts
  for (let i = 0; i < 140; i++) {
    const x = hash2(i * 7, 5) * 256;
    const y = hash2(i * 11, 9) * 256;
    const rad = 2 + hash2(i, 13) * 5.5;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(138, 146, 124, 0.38)' : 'rgba(38, 44, 34, 0.42)';
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();

    const bv = i % 2 === 0 ? 220 : 40;
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.beginPath();
    bctx.arc(x, y, rad, 0, Math.PI * 2);
    bctx.fill();
  }

  for (let i = 0; i < 55; i++) {
    const x = hash2(i, 31) * 256;
    const y = hash2(i, 37) * 256;
    ctx.strokeStyle = 'rgba(30, 34, 28, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 12, y + 5, x + 24, y - 3);
    ctx.stroke();

    bctx.strokeStyle = '#222222';
    bctx.lineWidth = 2;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.quadraticCurveTo(x + 12, y + 5, x + 24, y - 3);
    bctx.stroke();
  }

  return {
    map: configureTexture(new THREE.CanvasTexture(c), maxAniso, true, 1.6, 1.6),
    bumpMap: configureTexture(new THREE.CanvasTexture(b), maxAniso, false, 1.6, 1.6),
  };
}

function createOrcSkinTextures(maxAniso: number) {
  const [c, ctx] = makeCanvas(256, 256);
  const [b, bctx] = makeCanvas(256, 256);

  ctx.fillStyle = '#4c6d39';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);

  // Muscular olive-green skin tone variation
  for (let i = 0; i < 80; i++) {
    const x = hash2(i, 2) * 256;
    const y = hash2(i, 7) * 256;
    const r = 12 + hash2(i, 14) * 28;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, i % 2 === 0 ? 'rgba(104, 134, 72, 0.34)' : 'rgba(42, 62, 30, 0.36)');
    grad.addColorStop(1, 'rgba(68, 98, 52, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine weathered pores + subtle pale battle scars
  for (let i = 0; i < 650; i++) {
    const x = hash2(i * 3, 19) * 256;
    const y = hash2(i * 5, 23) * 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(26, 40, 18, 0.22)' : 'rgba(136, 162, 98, 0.16)';
    ctx.fillRect(x, y, 2, 2);
    bctx.fillStyle = i % 2 === 0 ? '#686868' : '#9c9c9c';
    bctx.fillRect(x, y, 2, 2);
  }
  for (let i = 0; i < 10; i++) {
    const sx = hash2(i, 41) * 220 + 18;
    const sy = hash2(i, 43) * 220 + 18;
    ctx.strokeStyle = 'rgba(154, 164, 128, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 16, sy + (i % 2 === 0 ? 9 : -8));
    ctx.stroke();
    bctx.strokeStyle = '#383838';
    bctx.lineWidth = 2.2;
    bctx.beginPath();
    bctx.moveTo(sx, sy);
    bctx.lineTo(sx + 16, sy + (i % 2 === 0 ? 9 : -8));
    bctx.stroke();
  }

  return {
    map: configureTexture(new THREE.CanvasTexture(c), maxAniso, true, 1.5, 1.5),
    bumpMap: configureTexture(new THREE.CanvasTexture(b), maxAniso, false, 1.5, 1.5),
  };
}

function createLeatherTextures(maxAniso: number) {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const [b, bctx] = makeCanvas(size, size);

  ctx.fillStyle = '#5a3a26';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Supple organic mottling
  for (let i = 0; i < 95; i++) {
    const px = hash2(i, 11) * size;
    const py = hash2(i, 17) * size;
    const rad = 18 + hash2(i, 23) * 42;
    const grad = ctx.createRadialGradient(px, py, 2, px, py, rad);
    grad.addColorStop(0, i % 2 === 0 ? 'rgba(128, 86, 56, 0.24)' : 'rgba(34, 19, 10, 0.28)');
    grad.addColorStop(1, 'rgba(90, 58, 38, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine pebble grain leather cells + creases
  for (let i = 0; i < 3600; i++) {
    const x = hash2(i * 3, 2) * size;
    const y = hash2(i * 7, 5) * size;
    const tone = hash2(i, 9);
    ctx.fillStyle = tone > 0.5 ? 'rgba(126, 86, 56, 0.26)' : 'rgba(28, 16, 8, 0.28)';
    ctx.fillRect(x, y, 3, 3);
    const bv = tone > 0.5 ? 174 : 84;
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 3, 3);
  }

  // Subtle natural leather creases & saddle stitching lines
  for (let i = 0; i < 40; i++) {
    const sx = hash2(i, 31) * size;
    const sy = hash2(i, 37) * size;
    ctx.strokeStyle = 'rgba(26, 14, 8, 0.22)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx + 18, sy + 9, sx + 38, sy - 5);
    ctx.stroke();
    bctx.strokeStyle = '#525252';
    bctx.lineWidth = 1.6;
    bctx.beginPath();
    bctx.moveTo(sx, sy);
    bctx.quadraticCurveTo(sx + 18, sy + 9, sx + 38, sy - 5);
    bctx.stroke();
  }

  ctx.strokeStyle = 'rgba(196, 152, 98, 0.52)';
  ctx.setLineDash([7, 5]);
  ctx.lineWidth = 2.2;
  ctx.strokeRect(18, 18, size - 36, size - 36);
  ctx.setLineDash([]);
  // Subtle inner waxed double-stitch border
  ctx.strokeStyle = 'rgba(30, 18, 9, 0.42)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(12, 12, size - 24, size - 24);

  const pbr = createNormalAndRoughnessFromHeight(b, 2.25, 0.72, 0.3, maxAniso, 1.5, 1.5);
  return {
    map: configureTexture(new THREE.CanvasTexture(c), maxAniso, true, 1.5, 1.5),
    bumpMap: configureTexture(new THREE.CanvasTexture(b), maxAniso, false, 1.5, 1.5),
    normalMap: pbr.normalMap,
    roughnessMap: pbr.roughnessMap,
  };
}

function createChainmailTextures(maxAniso: number) {
  const [c, ctx] = makeCanvas(256, 256);
  const [b, bctx] = makeCanvas(256, 256);

  // Deep darkened backing between riveted rings so mail pops sharply from distance
  ctx.fillStyle = '#151920';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#101010';
  bctx.fillRect(0, 0, 256, 256);

  const step = 16;
  for (let y = 0; y < 256 + step; y += step * 0.65) {
    const row = Math.round(y / (step * 0.65));
    const xOff = (row % 2) * (step * 0.5);
    for (let x = -step; x < 256 + step; x += step) {
      // Base forged iron ring
      ctx.strokeStyle = '#8b99aa';
      ctx.lineWidth = 3.1;
      ctx.beginPath();
      ctx.arc(x + xOff, y, 6.2, 0, Math.PI * 2);
      ctx.stroke();

      // Burnished upper specular glint on each interlocking link
      ctx.strokeStyle = '#eef4fc';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(x + xOff, y - 0.9, 5.9, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();

      // Tiny rivet stud dot
      ctx.fillStyle = '#dce6f2';
      ctx.fillRect(x + xOff - 0.8, y + 5.2, 1.6, 1.6);

      bctx.strokeStyle = '#e6e6e6';
      bctx.lineWidth = 3.2;
      bctx.beginPath();
      bctx.arc(x + xOff, y, 6.2, 0, Math.PI * 2);
      bctx.stroke();
    }
  }

  const pbr = createNormalAndRoughnessFromHeight(b, 3.2, 0.64, 0.28, maxAniso, 2.5, 2.5);
  return {
    map: configureTexture(new THREE.CanvasTexture(c), maxAniso, true, 2.5, 2.5),
    bumpMap: configureTexture(new THREE.CanvasTexture(b), maxAniso, false, 2.5, 2.5),
    normalMap: pbr.normalMap,
    roughnessMap: pbr.roughnessMap,
  };
}

function createClothTextures(maxAniso: number) {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [b, bctx] = makeCanvas(size, size);

  // Heavy medieval linen/twill wool weave with natural fiber slubs
  ctx.fillStyle = '#e0dbd1';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#7e7e7e';
  bctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const diag = ((x + y) >> 1) % 3;
      const jitter = (hash2(x, y) - 0.5) * 16;
      const v = diag === 0 ? 228 + jitter : diag === 1 ? 206 + jitter : 188 + jitter;
      ctx.fillStyle = `rgb(${Math.round(v)}, ${Math.round(v - 4)}, ${Math.round(v - 9)})`;
      ctx.fillRect(x, y, 2, 2);
      const bv = diag === 0 ? 174 : diag === 1 ? 128 : 84;
      bctx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
      bctx.fillRect(x, y, 2, 2);
    }
  }

  // Subtle woven drape shading & organic fabric dust
  for (let i = 0; i < 48; i++) {
    const x = hash2(i, 3) * size;
    const y = hash2(i, 7) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,250,240,0.08)' : 'rgba(24,20,16,0.12)';
    ctx.beginPath();
    ctx.arc(x, y, 10 + hash2(i, 11) * 22, 0, Math.PI * 2);
    ctx.fill();
  }

  const pbr = createNormalAndRoughnessFromHeight(b, 1.5, 0.88, 0.2, maxAniso, 3, 3);
  return {
    map: configureTexture(new THREE.CanvasTexture(c), maxAniso, true, 3, 3),
    bumpMap: configureTexture(new THREE.CanvasTexture(b), maxAniso, false, 3, 3),
    normalMap: pbr.normalMap,
    roughnessMap: pbr.roughnessMap,
  };
}

function createSkinTextures(maxAniso: number) {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [b, bctx] = makeCanvas(size, size);

  // Neutral warm alabaster-skin multiplier so skinTone colors tint with lifelike depth (never plastic!)
  ctx.fillStyle = '#f2e8e2';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Subtle organic capillary warmth / natural mottled tone
  for (let i = 0; i < 65; i++) {
    const x = hash2(i, 4) * size;
    const y = hash2(i, 9) * size;
    const r = 14 + hash2(i, 13) * 32;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(
      0,
      i % 2 === 0 ? 'rgba(235, 198, 184, 0.14)' : 'rgba(255, 248, 242, 0.12)'
    );
    grad.addColorStop(1, 'rgba(242, 232, 226, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Micro skin pores for natural specular breakup
  for (let i = 0; i < 1400; i++) {
    const x = hash2(i * 3, 17) * size;
    const y = hash2(i * 5, 23) * size;
    const light = hash2(i, 29) > 0.52;
    ctx.fillStyle = light ? 'rgba(255, 246, 240, 0.08)' : 'rgba(186, 152, 136, 0.1)';
    ctx.fillRect(x, y, 2, 2);
    const bv = light ? 142 : 112;
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 2, 2);
  }

  const pbr = createNormalAndRoughnessFromHeight(b, 0.9, 0.72, 0.18, maxAniso, 2, 2);
  return {
    map: configureTexture(new THREE.CanvasTexture(c), maxAniso, true, 2, 2),
    normalMap: pbr.normalMap,
    roughnessMap: pbr.roughnessMap,
  };
}

function createHairTextures(maxAniso: number) {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [b, bctx] = makeCanvas(size, size);

  ctx.fillStyle = '#c8c4be';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#767676';
  bctx.fillRect(0, 0, size, size);

  // Layered fibrous hair strands (vertical UV flow)
  for (let i = 0; i < 1900; i++) {
    const x = hash2(i * 3, 7) * size;
    const y = hash2(i * 5, 11) * size;
    const len = 16 + hash2(i, 13) * 42;
    const sway = (hash2(i, 19) - 0.5) * 4.5;
    const tone = hash2(i, 23);
    const v = Math.round(136 + tone * 112);
    ctx.strokeStyle = `rgba(${v}, ${Math.round(v * 0.98)}, ${Math.round(v * 0.95)}, 0.55)`;
    ctx.lineWidth = 0.8 + hash2(i, 29) * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + sway, y + len);
    ctx.stroke();

    const bv = Math.round(64 + tone * 165);
    bctx.strokeStyle = `rgb(${bv},${bv},${bv})`;
    bctx.lineWidth = 1.1;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.lineTo(x + sway, y + len);
    bctx.stroke();
  }

  const pbr = createNormalAndRoughnessFromHeight(b, 1.85, 0.58, 0.28, maxAniso, 2, 2);
  return {
    map: configureTexture(new THREE.CanvasTexture(c), maxAniso, true, 2, 2),
    normalMap: pbr.normalMap,
    roughnessMap: pbr.roughnessMap,
  };
}

function createBoneHornTextures(maxAniso: number) {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [b, bctx] = makeCanvas(size, size);

  ctx.fillStyle = '#cfc3a7';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Subtle organic ochre & marrow aging blotches so bone never reads like white plastic
  for (let i = 0; i < 48; i++) {
    const px = hash2(i, 4) * size;
    const py = hash2(i, 9) * size;
    const r = 12 + hash2(i, 15) * 28;
    const grad = ctx.createRadialGradient(px, py, 2, px, py, r);
    grad.addColorStop(0, i % 2 === 0 ? 'rgba(134, 108, 72, 0.24)' : 'rgba(226, 218, 198, 0.18)');
    grad.addColorStop(1, 'rgba(207, 195, 167, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 520; i++) {
    const x = hash2(i * 3, 5) * size;
    const y = hash2(i * 7, 13) * size;
    const len = 16 + hash2(i, 19) * 48;
    const bright = hash2(i, 23) > 0.48;
    ctx.strokeStyle = bright ? 'rgba(242, 236, 222, 0.26)' : 'rgba(98, 82, 62, 0.28)';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (hash2(i, 31) - 0.5) * 6, y + len);
    ctx.stroke();

    const bv = bright ? 162 : 96;
    bctx.strokeStyle = `rgb(${bv},${bv},${bv})`;
    bctx.lineWidth = 1.2;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.lineTo(x + (hash2(i, 31) - 0.5) * 6, y + len);
    bctx.stroke();
  }

  // Fine hairline bone fractures & osteon pitting
  for (let i = 0; i < 22; i++) {
    let cx = hash2(i, 41) * size;
    let cy = hash2(i, 43) * size;
    ctx.strokeStyle = 'rgba(72, 58, 44, 0.44)';
    ctx.lineWidth = 1.1;
    bctx.strokeStyle = '#363636';
    bctx.lineWidth = 1.4;
    ctx.beginPath();
    bctx.beginPath();
    ctx.moveTo(cx, cy);
    bctx.moveTo(cx, cy);
    for (let s = 0; s < 3; s++) {
      cx += (hash2(i, s + 51) - 0.5) * 18;
      cy += 6 + hash2(i, s + 61) * 14;
      ctx.lineTo(cx, cy);
      bctx.lineTo(cx, cy);
    }
    ctx.stroke();
    bctx.stroke();
  }

  const pbr = createNormalAndRoughnessFromHeight(b, 1.85, 0.72, 0.28, maxAniso, 1.5, 1.5);
  return {
    map: configureTexture(new THREE.CanvasTexture(c), maxAniso, true, 1.5, 1.5),
    normalMap: pbr.normalMap,
    roughnessMap: pbr.roughnessMap,
  };
}

function createBladeDamascusTextures(maxAniso: number) {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [b, bctx] = makeCanvas(size, size);

  ctx.fillStyle = '#c4cdd8';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Contrasting acid-etched folded Damascus steel bands
  for (let i = 0; i < 72; i++) {
    const y = (i / 72) * size;
    const wave = Math.sin(i * 0.48) * 14;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(248, 251, 255, 0.28)' : 'rgba(54, 62, 76, 0.34)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(size * 0.33, y + wave, size * 0.66, y - wave, size, y);
    ctx.stroke();

    bctx.strokeStyle = i % 2 === 0 ? 'rgba(170,170,170,0.52)' : 'rgba(86,86,86,0.52)';
    bctx.lineWidth = 2.2;
    bctx.beginPath();
    bctx.moveTo(0, y);
    bctx.bezierCurveTo(size * 0.33, y + wave, size * 0.66, y - wave, size, y);
    bctx.stroke();
  }

  // Mirror-honed bright cutting edges along left & right borders + subtle fuller depth down center
  const leftEdge = ctx.createLinearGradient(0, 0, size * 0.22, 0);
  leftEdge.addColorStop(0, 'rgba(255,255,255,0.42)');
  leftEdge.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = leftEdge;
  ctx.fillRect(0, 0, size * 0.22, size);
  const rightEdge = ctx.createLinearGradient(size * 0.78, 0, size, 0);
  rightEdge.addColorStop(0, 'rgba(255,255,255,0)');
  rightEdge.addColorStop(1, 'rgba(255,255,255,0.42)');
  ctx.fillStyle = rightEdge;
  ctx.fillRect(size * 0.78, 0, size * 0.22, size);

  const fullerGrad = ctx.createLinearGradient(size * 0.36, 0, size * 0.64, 0);
  fullerGrad.addColorStop(0, 'rgba(40,48,60,0)');
  fullerGrad.addColorStop(0.5, 'rgba(40,48,60,0.22)');
  fullerGrad.addColorStop(1, 'rgba(40,48,60,0)');
  ctx.fillStyle = fullerGrad;
  ctx.fillRect(size * 0.36, 0, size * 0.28, size);

  // Fine whetstone striations & combat battle nicks
  for (let i = 0; i < 480; i++) {
    const x = hash2(i * 3, 7) * size;
    const y = hash2(i * 5, 11) * size;
    const len = 12 + hash2(i, 13) * 32;
    const bright = hash2(i, 17) > 0.44;
    ctx.strokeStyle = bright ? 'rgba(255,255,255,0.24)' : 'rgba(38,44,56,0.24)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + (hash2(i, 19) - 0.5) * 5);
    ctx.stroke();

    bctx.strokeStyle = bright ? 'rgba(196,196,196,0.58)' : 'rgba(74,74,74,0.58)';
    bctx.lineWidth = 0.95;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.lineTo(x + len, y + (hash2(i, 19) - 0.5) * 5);
    bctx.stroke();
  }

  const pbr = createNormalAndRoughnessFromHeight(b, 2.15, 0.24, 0.2, maxAniso, 1.5, 1.5);
  return {
    map: configureTexture(new THREE.CanvasTexture(c), maxAniso, true, 1.5, 1.5),
    normalMap: pbr.normalMap,
    roughnessMap: pbr.roughnessMap,
  };
}

function createRatSkinTextures(maxAniso: number) {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [b, bctx] = makeCanvas(size, size);

  // Smoky brown-taupe dermal hide with fine scaly rings (for tail, ears, snout, paws)
  ctx.fillStyle = '#755c52';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#787878';
  bctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 8) {
    const shade = (hash2(y, 3) - 0.5) * 18;
    ctx.fillStyle = `rgba(${Math.round(108 + shade)}, ${Math.round(82 + shade)}, ${Math.round(74 + shade)}, 0.45)`;
    ctx.fillRect(0, y, size, 6);
    ctx.fillStyle = 'rgba(42, 30, 26, 0.32)';
    ctx.fillRect(0, y + 6, size, 2);

    bctx.fillStyle = '#a4a4a4';
    bctx.fillRect(0, y, size, 6);
    bctx.fillStyle = '#4a4a4a';
    bctx.fillRect(0, y + 6, size, 2);
  }
  for (let i = 0; i < 650; i++) {
    const x = hash2(i * 3, 17) * size;
    const y = hash2(i * 5, 23) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(46, 34, 30, 0.25)' : 'rgba(148, 122, 112, 0.2)';
    ctx.fillRect(x, y, 2, 2);
  }

  const pbr = createNormalAndRoughnessFromHeight(b, 1.65, 0.78, 0.22, maxAniso, 2, 2);
  return {
    map: configureTexture(new THREE.CanvasTexture(c), maxAniso, true, 2, 2),
    normalMap: pbr.normalMap,
    roughnessMap: pbr.roughnessMap,
  };
}

function createPlasterHalfTimberTextures(maxAniso: number) {
  const [c, ctx] = makeCanvas(256, 256);
  const [b, bctx] = makeCanvas(256, 256);

  // Aged medieval limewash wattle-and-daub plaster (muted warm parchment, not flat white)
  ctx.fillStyle = '#c8bca4';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#6c6c6c';
  bctx.fillRect(0, 0, 256, 256);

  // Trowel texture, subtle damp patina & aged lime mottling
  for (let i = 0; i < 460; i++) {
    const x = hash2(i * 3, 11) * 256;
    const y = hash2(i * 5, 17) * 256;
    const r = 3 + hash2(i, 21) * 11;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(226, 216, 194, 0.22)' : 'rgba(116, 102, 82, 0.2)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const bv = i % 2 === 0 ? 128 : 94;
    bctx.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.24)`;
    bctx.beginPath();
    bctx.arc(x, y, r * 0.7, 0, Math.PI * 2);
    bctx.fill();
  }

  // Subtle vertical rain stains beneath eaves
  for (let i = 0; i < 18; i++) {
    const sx = hash2(i, 41) * 256;
    ctx.fillStyle = 'rgba(78, 66, 52, 0.14)';
    ctx.fillRect(sx, 24, 3 + hash2(i, 43) * 6, 36 + hash2(i, 47) * 64);
  }

  // Dark weathered oak half-timber frame + wood grain streaks + iron pegs
  const drawBeam = (x1: number, y1: number, x2: number, y2: number, width: number) => {
    // Contact shadow halo on plaster beside beam
    ctx.strokeStyle = 'rgba(24, 16, 10, 0.34)';
    ctx.lineWidth = width + 5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Base aged dark oak
    ctx.strokeStyle = '#382518';
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Highlighted grain rib along beam center
    ctx.strokeStyle = 'rgba(92, 62, 40, 0.45)';
    ctx.lineWidth = Math.max(2, width * 0.28);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Dark recessed edge crack
    ctx.strokeStyle = 'rgba(18, 10, 5, 0.58)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    bctx.strokeStyle = '#e8e8e8';
    bctx.lineWidth = width;
    bctx.beginPath();
    bctx.moveTo(x1, y1);
    bctx.lineTo(x2, y2);
    bctx.stroke();
  };

  drawBeam(0, 14, 256, 14, 26);
  drawBeam(0, 242, 256, 242, 26);
  drawBeam(14, 0, 14, 256, 24);
  drawBeam(128, 0, 128, 256, 20);
  drawBeam(242, 0, 242, 256, 24);
  drawBeam(14, 242, 128, 14, 15);
  drawBeam(242, 242, 128, 14, 15);

  return {
    map: configureTexture(new THREE.CanvasTexture(c), maxAniso, true, 1, 1),
    bumpMap: configureTexture(new THREE.CanvasTexture(b), maxAniso, false, 1, 1),
  };
}

function createLitWindowTexture(maxAniso: number) {
  const [c, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 58, 8, 64, 64, 68);
  grad.addColorStop(0, '#fff4b8');
  grad.addColorStop(0.55, '#f59e0b');
  grad.addColorStop(1, '#92400e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  // Diamond leaded mullions
  ctx.strokeStyle = '#291c14';
  ctx.lineWidth = 4;
  for (let i = -128; i <= 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, 128);
    ctx.lineTo(i + 128, 0);
    ctx.stroke();
  }
  // Outer timber frame
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#3b2416';
  ctx.strokeRect(0, 0, 128, 128);
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(64, 0);
  ctx.lineTo(64, 128);
  ctx.moveTo(0, 64);
  ctx.lineTo(128, 64);
  ctx.stroke();

  return configureTexture(new THREE.CanvasTexture(c), maxAniso, true, 1, 1);
}

function createLeafFoliageTextures(maxAniso: number) {
  const [c, ctx] = makeCanvas(256, 256);
  const [b, bctx] = makeCanvas(256, 256);

  // Neutral grayscale-white painterly leaf clusters so instanceColor tints cleanly
  ctx.fillStyle = '#9aa094';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#606060';
  bctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 420; i++) {
    const x = hash2(i * 3, 1) * 256;
    const y = hash2(i * 5, 2) * 256;
    const ang = hash2(i, 4) * Math.PI * 2;
    const rx = 6 + hash2(i, 7) * 9;
    const ry = 3.5 + hash2(i, 9) * 4.5;
    const shade = Math.round(138 + hash2(i, 12) * 112);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.fillStyle = `rgb(${shade}, ${Math.min(255, shade + 8)}, ${Math.max(0, shade - 8)})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    bctx.save();
    bctx.translate(x, y);
    bctx.rotate(ang);
    bctx.fillStyle = `rgb(${shade}, ${shade}, ${shade})`;
    bctx.beginPath();
    bctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    bctx.fill();
    bctx.restore();
  }

  return {
    map: configureTexture(new THREE.CanvasTexture(c), maxAniso, true, 2, 2),
    bumpMap: configureTexture(new THREE.CanvasTexture(b), maxAniso, false, 2, 2),
  };
}

function createCaveRockTextures(maxAniso: number) {
  const S = 512;
  const [c, ctx] = makeCanvas(S, S);
  const [b, bctx] = makeCanvas(S, S);

  // Neutral-warm cavern stone base (tinted cleanly per floor & biome via setColorAt)
  ctx.fillStyle = '#8b8f96';
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, S, S);

  const drawWrappedCircle = (
    target: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    fill: string
  ) => {
    target.fillStyle = fill;
    for (const ox of [-S, 0, S]) {
      for (const oy of [-S, 0, S]) {
        if (x + ox + r < 0 || x + ox - r > S || y + oy + r < 0 || y + oy - r > S) continue;
        target.beginPath();
        target.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        target.fill();
      }
    }
  };

  // Broad organic rock massing (soft radial gradients for sculpted, non-striped facets)
  for (let i = 0; i < 110; i++) {
    const x = hash2(i, 11) * S;
    const y = hash2(i, 17) * S;
    const r = 34 + hash2(i, 23) * 76;
    const v = Math.round(98 + hash2(i, 29) * 72);
    const warm = Math.round((hash2(i, 37) - 0.5) * 14);
    const bv = Math.round(78 + hash2(i, 41) * 116);
    for (const ox of [-S, 0, S]) {
      for (const oy of [-S, 0, S]) {
        if (x + ox + r < 0 || x + ox - r > S || y + oy + r < 0 || y + oy - r > S) continue;
        const grad = ctx.createRadialGradient(x + ox, y + oy, r * 0.1, x + ox, y + oy, r);
        grad.addColorStop(0, `rgba(${v + warm}, ${v + 1}, ${v - warm + 4}, 0.34)`);
        grad.addColorStop(1, `rgba(${v + warm}, ${v + 1}, ${v - warm + 4}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();

        const bgrad = bctx.createRadialGradient(x + ox, y + oy, r * 0.08, x + ox, y + oy, r);
        bgrad.addColorStop(0, `rgba(${bv}, ${bv}, ${bv}, 0.42)`);
        bgrad.addColorStop(1, `rgba(${bv}, ${bv}, ${bv}, 0)`);
        bctx.fillStyle = bgrad;
        bctx.beginPath();
        bctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        bctx.fill();
      }
    }
  }

  // Irregular fractured limestone / basalt plates (soft polygons with bevel-like rim highlights)
  for (let i = 0; i < 48; i++) {
    const cx = hash2(i, 53) * S;
    const cy = hash2(i, 59) * S;
    const rx = 28 + hash2(i, 61) * 58;
    const ry = 18 + hash2(i, 67) * 38;
    const sides = 5 + (i % 3);
    const v = Math.round(108 + hash2(i, 71) * 58);
    const bv = Math.round(108 + hash2(i, 73) * 90);
    const rot = (hash2(i, 79) - 0.5) * 0.9;
    const drawPoly = (target: CanvasRenderingContext2D, ox: number, oy: number) => {
      target.beginPath();
      for (let s = 0; s < sides; s++) {
        const a = rot + (s / sides) * Math.PI * 2;
        const wob = 0.78 + hash2(i * 13 + s, 83) * 0.4;
        const px = cx + ox + Math.cos(a) * rx * wob;
        const py = cy + oy + Math.sin(a) * ry * wob;
        if (s === 0) target.moveTo(px, py);
        else target.lineTo(px, py);
      }
      target.closePath();
    };
    for (const ox of [-S, 0, S]) {
      for (const oy of [-S, 0, S]) {
        if (cx + ox + rx * 1.4 < 0 || cx + ox - rx * 1.4 > S || cy + oy + ry * 1.4 < 0 || cy + oy - ry * 1.4 > S) {
          continue;
        }
        drawPoly(ctx, ox, oy);
        ctx.fillStyle = `rgba(${v + 4}, ${v + 2}, ${v + 6}, 0.22)`;
        ctx.fill();
        ctx.strokeStyle = 'rgba(42, 46, 54, 0.20)';
        ctx.lineWidth = 2.0;
        ctx.stroke();

        drawPoly(bctx, ox, oy);
        bctx.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.25)`;
        bctx.fill();
        bctx.strokeStyle = 'rgba(40, 40, 40, 0.28)';
        bctx.lineWidth = 2.4;
        bctx.stroke();
      }
    }
  }

  // Subtle recessed organic bedding seams (mostly gentle diagonal/horizontal, low alpha — never harsh black scribbles)
  for (let i = 0; i < 20; i++) {
    let x = hash2(i, 101) * S;
    let y = hash2(i, 103) * S;
    ctx.strokeStyle = 'rgba(40, 44, 52, 0.24)';
    ctx.lineWidth = 1.6 + hash2(i, 107) * 2.0;
    ctx.lineCap = 'round';
    bctx.strokeStyle = 'rgba(42, 42, 42, 0.36)';
    bctx.lineWidth = 2.8 + hash2(i, 109) * 2.2;
    bctx.lineCap = 'round';
    const segs = 5;
    const pts: [number, number][] = [[x, y]];
    for (let s = 0; s < segs; s++) {
      x += 22 + hash2(i, s + 115) * 32;
      y += (hash2(i, s + 127) - 0.48) * 26;
      pts.push([x, y]);
    }
    for (const ox of [-S, 0, S]) {
      ctx.beginPath();
      bctx.beginPath();
      for (let p = 0; p < pts.length; p++) {
        if (p === 0) {
          ctx.moveTo(pts[p][0] + ox, pts[p][1]);
          bctx.moveTo(pts[p][0] + ox, pts[p][1]);
        } else {
          ctx.lineTo(pts[p][0] + ox, pts[p][1]);
          bctx.lineTo(pts[p][0] + ox, pts[p][1]);
        }
      }
      ctx.stroke();
      bctx.stroke();
    }
  }

  // Fine mineral grain, damp lichen speckles & micro-pits for tactile close-up PBR detail
  for (let i = 0; i < 650; i++) {
    const x = hash2(i, 211) * S;
    const y = hash2(i, 223) * S;
    const r = 1.2 + hash2(i, 227) * 4.2;
    const mode = i % 5;
    const col =
      mode === 0
        ? 'rgba(182, 186, 192, 0.16)'
        : mode === 1
        ? 'rgba(118, 128, 114, 0.14)'
        : mode === 2
        ? 'rgba(62, 66, 74, 0.18)'
        : 'rgba(142, 138, 132, 0.13)';
    drawWrappedCircle(ctx, x, y, r, col);
    drawWrappedCircle(bctx, x, y, r * 0.9, mode === 0 ? 'rgba(205,205,205,0.18)' : 'rgba(64,64,64,0.20)');
  }

  return {
    map: configureTexture(new THREE.CanvasTexture(c), maxAniso, true, 1.0, 1.0),
    bumpMap: configureTexture(new THREE.CanvasTexture(b), maxAniso, false, 1.0, 1.0),
  };
}

function createMossBarkTextures(maxAniso: number) {
  const [c, ctx] = makeCanvas(256, 256);
  const [b, bctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#3c3128';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, 256, 256);

  // Vertical gnarled bark ridges
  for (let i = 0; i < 42; i++) {
    const x = (i / 42) * 256;
    const w = 3 + hash2(i, 4) * 5;
    const tone = Math.floor((hash2(i, 9) - 0.5) * 24);
    ctx.fillStyle = `rgb(${58 + tone}, ${46 + tone}, ${36 + Math.floor(tone * 0.7)})`;
    ctx.fillRect(x, 0, w, 256);
    const bv = 128 + Math.floor(tone * 2.2);
    bctx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
    bctx.fillRect(x, 0, w, 256);

    ctx.fillStyle = 'rgba(18, 13, 9, 0.72)';
    ctx.fillRect(x, 0, 1.4, 256);
    bctx.fillStyle = '#202020';
    bctx.fillRect(x, 0, 1.6, 256);
  }

  // Deep forest lichen & mossy bark blotches
  for (let i = 0; i < 55; i++) {
    const mx = hash2(i, 19) * 256;
    const my = hash2(i, 23) * 256;
    const rad = 5 + hash2(i, 29) * 14;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(54, 82, 46, 0.36)' : 'rgba(38, 62, 34, 0.28)';
    ctx.beginPath();
    ctx.arc(mx, my, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const pbr = createNormalAndRoughnessFromHeight(b, 2.1, 0.92, 0.24, maxAniso, 1.5, 1.5);
  return {
    map: configureTexture(new THREE.CanvasTexture(c), maxAniso, true, 1.5, 1.5),
    bumpMap: configureTexture(new THREE.CanvasTexture(b), maxAniso, false, 1.5, 1.5),
    normalMap: pbr.normalMap,
    roughnessMap: pbr.roughnessMap,
  };
}

export function createMaterialLibrary(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean
): ProceduralMaterialLibrary {
  const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];

  const cobble = createCobbleTextures(maxAniso);
  const cobblePbr = createNormalAndRoughnessFromHeight(
    cobble.bumpMap.image as HTMLCanvasElement,
    2.1,
    0.85,
    0.26,
    maxAniso,
    1,
    1
  );
  textures.push(cobble.map, cobble.bumpMap, cobblePbr.normalMap, cobblePbr.roughnessMap);
  const cobblestone = new THREE.MeshStandardMaterial({
    map: cobble.map,
    bumpMap: cobble.bumpMap,
    bumpScale: 0.11,
    normalMap: cobblePbr.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: cobblePbr.roughnessMap,
    roughness: 0.86,
    metalness: 0.05,
  });

  const wallTex = createStoneBrickTextures(maxAniso, [132, 126, 116], '#221f1c', 'rgba(42, 54, 34, 0.14)');
  const wallPbr = createNormalAndRoughnessFromHeight(
    wallTex.bumpMap.image as HTMLCanvasElement,
    2.2,
    0.86,
    0.24,
    maxAniso,
    1.5,
    1.5
  );
  textures.push(wallTex.map, wallTex.bumpMap, wallPbr.normalMap, wallPbr.roughnessMap);
  const stoneWall = new THREE.MeshStandardMaterial({
    map: wallTex.map,
    bumpMap: wallTex.bumpMap,
    bumpScale: 0.14,
    normalMap: wallPbr.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: wallPbr.roughnessMap,
    roughness: 0.88,
    metalness: 0.06,
  });

  const ruinTex = createStoneBrickTextures(maxAniso, [162, 134, 96], '#33281b', 'rgba(72, 58, 36, 0.18)');
  const ruinPbr = createNormalAndRoughnessFromHeight(
    ruinTex.bumpMap.image as HTMLCanvasElement,
    2.25,
    0.88,
    0.24,
    maxAniso,
    1.5,
    1.5
  );
  textures.push(ruinTex.map, ruinTex.bumpMap, ruinPbr.normalMap, ruinPbr.roughnessMap);
  const ruinSandstone = new THREE.MeshStandardMaterial({
    map: ruinTex.map,
    bumpMap: ruinTex.bumpMap,
    bumpScale: 0.16,
    normalMap: ruinPbr.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: ruinPbr.roughnessMap,
    roughness: 0.91,
    metalness: 0.04,
  });

  const caveTex = createStoneBrickTextures(maxAniso, [76, 70, 90], '#241f30', 'rgba(196, 86, 36, 0.10)');
  const cavePbr = createNormalAndRoughnessFromHeight(
    caveTex.bumpMap.image as HTMLCanvasElement,
    2.4,
    0.58,
    0.32,
    maxAniso,
    1.5,
    1.5
  );
  textures.push(caveTex.map, caveTex.bumpMap, cavePbr.normalMap, cavePbr.roughnessMap);
  const caveObsidian = new THREE.MeshStandardMaterial({
    map: caveTex.map,
    bumpMap: caveTex.bumpMap,
    bumpScale: 0.18,
    normalMap: cavePbr.normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: cavePbr.roughnessMap,
    roughness: 0.56,
    metalness: 0.28,
  });

  const woodTex = createWoodPlankTextures(maxAniso, [92, 60, 36]);
  const woodPbr = createNormalAndRoughnessFromHeight(
    woodTex.bumpMap.image as HTMLCanvasElement,
    1.75,
    0.82,
    0.24,
    maxAniso,
    1.5,
    1.5
  );
  textures.push(woodTex.map, woodTex.bumpMap, woodPbr.normalMap, woodPbr.roughnessMap);
  const timber = new THREE.MeshStandardMaterial({
    map: woodTex.map,
    bumpMap: woodTex.bumpMap,
    bumpScale: 0.08,
    normalMap: woodPbr.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: woodPbr.roughnessMap,
    roughness: 0.82,
    metalness: 0.04,
  });

  const floorWoodTex = createWoodPlankTextures(maxAniso, [122, 86, 54]);
  const floorWoodPbr = createNormalAndRoughnessFromHeight(
    floorWoodTex.bumpMap.image as HTMLCanvasElement,
    1.6,
    0.78,
    0.22,
    maxAniso,
    1.5,
    1.5
  );
  textures.push(floorWoodTex.map, floorWoodTex.bumpMap, floorWoodPbr.normalMap, floorWoodPbr.roughnessMap);
  const woodFloor = new THREE.MeshStandardMaterial({
    map: floorWoodTex.map,
    bumpMap: floorWoodTex.bumpMap,
    bumpScale: 0.06,
    normalMap: floorWoodPbr.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: floorWoodPbr.roughnessMap,
    roughness: 0.78,
    metalness: 0.04,
  });

  const bark = new THREE.MeshStandardMaterial({
    map: woodTex.map,
    bumpMap: woodTex.bumpMap,
    bumpScale: 0.14,
    normalMap: woodPbr.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: woodPbr.roughnessMap,
    color: 0x6b4c33,
    roughness: 0.94,
    metalness: 0.02,
  });

  const roofTex = createRoofShingleTextures(maxAniso, {
    base: [104, 52, 40],
    shadow: '#271310',
    mossAlpha: 0.16,
  });
  const roofPbr = createNormalAndRoughnessFromHeight(
    roofTex.bumpMap.image as HTMLCanvasElement,
    2.1,
    0.78,
    0.24,
    maxAniso,
    2,
    2
  );
  textures.push(roofTex.map, roofTex.bumpMap, roofPbr.normalMap, roofPbr.roughnessMap);
  const roofTile = new THREE.MeshStandardMaterial({
    map: roofTex.map,
    bumpMap: roofTex.bumpMap,
    bumpScale: 0.14,
    normalMap: roofPbr.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: roofPbr.roughnessMap,
    roughness: 0.78,
    metalness: 0.05,
  });

  // Cool weathered medieval slate roof variant for architectural variety across Eldoria buildings
  const roofSlateTex = createRoofShingleTextures(maxAniso, {
    base: [66, 74, 84],
    shadow: '#1a1e24',
    mossAlpha: 0.14,
  });
  const roofSlatePbr = createNormalAndRoughnessFromHeight(
    roofSlateTex.bumpMap.image as HTMLCanvasElement,
    2.1,
    0.72,
    0.26,
    maxAniso,
    2,
    2
  );
  textures.push(roofSlateTex.map, roofSlateTex.bumpMap, roofSlatePbr.normalMap, roofSlatePbr.roughnessMap);
  const roofSlate = new THREE.MeshStandardMaterial({
    map: roofSlateTex.map,
    bumpMap: roofSlateTex.bumpMap,
    bumpScale: 0.14,
    normalMap: roofSlatePbr.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: roofSlatePbr.roughnessMap,
    roughness: 0.72,
    metalness: 0.12,
  });

  // Natural dark-fantasy terrain floor textures (tinted per-instance subtly for organic variety)
  const grassTex = createOrganicGroundTextures(maxAniso, [54, 88, 46], [76, 114, 56], [34, 62, 32], 1600);
  const grassPbr = createNormalAndRoughnessFromHeight(
    grassTex.bumpMap.image as HTMLCanvasElement,
    1.35,
    0.92,
    0.16,
    maxAniso,
    1,
    1
  );
  textures.push(grassTex.map, grassTex.bumpMap, grassPbr.normalMap, grassPbr.roughnessMap);
  const grassGround = new THREE.MeshStandardMaterial({
    map: grassTex.map,
    bumpMap: grassTex.bumpMap,
    bumpScale: 0.07,
    normalMap: grassPbr.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: grassPbr.roughnessMap,
    roughness: 0.94,
    metalness: 0.02,
  });

  const dirtTex = createOrganicGroundTextures(maxAniso, [96, 72, 50], [122, 96, 68], [66, 48, 34], 1500);
  const dirtPbr = createNormalAndRoughnessFromHeight(
    dirtTex.bumpMap.image as HTMLCanvasElement,
    1.5,
    0.93,
    0.16,
    maxAniso,
    1,
    1
  );
  textures.push(dirtTex.map, dirtTex.bumpMap, dirtPbr.normalMap, dirtPbr.roughnessMap);
  const dirtGround = new THREE.MeshStandardMaterial({
    map: dirtTex.map,
    bumpMap: dirtTex.bumpMap,
    bumpScale: 0.09,
    normalMap: dirtPbr.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: dirtPbr.roughnessMap,
    roughness: 0.95,
    metalness: 0.02,
  });

  const sandTex = createOrganicGroundTextures(maxAniso, [148, 128, 92], [174, 152, 112], [116, 98, 68], 1300);
  const sandPbr = createNormalAndRoughnessFromHeight(
    sandTex.bumpMap.image as HTMLCanvasElement,
    1.3,
    0.9,
    0.18,
    maxAniso,
    1,
    1
  );
  textures.push(sandTex.map, sandTex.bumpMap, sandPbr.normalMap, sandPbr.roughnessMap);
  const sandGround = new THREE.MeshStandardMaterial({
    map: sandTex.map,
    bumpMap: sandTex.bumpMap,
    bumpScale: 0.08,
    normalMap: sandPbr.normalMap,
    normalScale: new THREE.Vector2(0.62, 0.62),
    roughnessMap: sandPbr.roughnessMap,
    roughness: 0.91,
    metalness: 0.03,
  });

  const basaltTex = createOrganicGroundTextures(maxAniso, [74, 72, 88], [102, 96, 118], [46, 44, 58], 1300);
  const basaltPbr = createNormalAndRoughnessFromHeight(
    basaltTex.bumpMap.image as HTMLCanvasElement,
    1.85,
    0.82,
    0.26,
    maxAniso,
    1,
    1
  );
  textures.push(basaltTex.map, basaltTex.bumpMap, basaltPbr.normalMap, basaltPbr.roughnessMap);
  const basaltGround = new THREE.MeshStandardMaterial({
    map: basaltTex.map,
    bumpMap: basaltTex.bumpMap,
    bumpScale: 0.12,
    normalMap: basaltPbr.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: basaltPbr.roughnessMap,
    roughness: 0.84,
    metalness: 0.16,
  });

  const stoneStairs = new THREE.MeshStandardMaterial({
    map: wallTex.map,
    bumpMap: wallTex.bumpMap,
    bumpScale: 0.1,
    normalMap: wallPbr.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: wallPbr.roughnessMap,
    color: 0xbcb2a0,
    roughness: 0.84,
    metalness: 0.06,
  });

  const rockMat = new THREE.MeshStandardMaterial({
    map: basaltTex.map,
    bumpMap: basaltTex.bumpMap,
    bumpScale: 0.16,
    normalMap: basaltPbr.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: basaltPbr.roughnessMap,
    color: 0x7e8288,
    roughness: 0.9,
    metalness: 0.08,
  });

  // Avoid transmission > 0 because Three.js renders an entire second opaque scene pass per frame for transmission!
  // Premium single-pass reflective fantasy water: clearcoat + dynamic sky/sun Fresnel + dual Voronoi caustics + wave normals.
  void isSoftwareGl;
  const waterUniforms = {
    uWaterTime: { value: 0 },
    uWaterDetail: { value: 1.0 },
    uWaterSkyColor: { value: new THREE.Color(0x88b8e6) },
    uWaterSunColor: { value: new THREE.Color(0xffe7bf) },
  };
  const water = new THREE.MeshPhysicalMaterial({
    color: 0x165a75,
    roughness: 0.12,
    metalness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.38,
    transmission: 0,
    transparent: true,
    opacity: 0.89,
  });
  water.customProgramCacheKey = () => 'er_water_ripple_v5';
  water.onBeforeCompile = (shader) => {
    try {
      if (
        !shader.vertexShader.includes('#include <begin_vertex>') ||
        !shader.fragmentShader.includes('#include <color_fragment>')
      ) {
        return;
      }
      shader.uniforms.uWaterTime = waterUniforms.uWaterTime;
      shader.uniforms.uWaterDetail = waterUniforms.uWaterDetail;
      shader.uniforms.uWaterSkyColor = waterUniforms.uWaterSkyColor;
      shader.uniforms.uWaterSunColor = waterUniforms.uWaterSunColor;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uWaterTime;
uniform float uWaterDetail;
varying vec3 vWaterWorldPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vec4 wPos0 = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  wPos0 = instanceMatrix * wPos0;
#endif
wPos0 = modelMatrix * wPos0;
float waveAmp = uWaterDetail * 0.052;
float wv1 = sin(dot(wPos0.xz, vec2(0.58, 0.42)) + uWaterTime * 1.4);
float wv2 = sin(dot(wPos0.xz, vec2(-0.48, 0.72)) - uWaterTime * 1.18);
float wv3 = cos(dot(wPos0.xz, vec2(0.22, -0.94)) + uWaterTime * 1.75);
transformed.y += (wv1 * 0.5 + wv2 * 0.34 + wv3 * 0.16) * waveAmp;
vWaterWorldPos = wPos0.xyz;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uWaterTime;
uniform float uWaterDetail;
uniform vec3 uWaterSkyColor;
uniform vec3 uWaterSunColor;
varying vec3 vWaterWorldPos;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
if (uWaterDetail > 0.05) {
  float p1 = dot(vWaterWorldPos.xz, vec2(0.84, 0.54));
  float p2 = dot(vWaterWorldPos.xz, vec2(-0.52, 0.85));
  float p3 = dot(vWaterWorldPos.xz, vec2(0.28, -0.96));
  float w1 = sin(p1 * 1.25 + uWaterTime * 1.42 + sin(p2 * 0.48 - uWaterTime * 0.72));
  float w2 = sin(p2 * 1.68 - uWaterTime * 1.22 + cos(p3 * 0.58 + uWaterTime * 0.84));
  float w3 = sin(p3 * 2.45 + uWaterTime * 1.95);
  float swell = (w1 * 0.44 + w2 * 0.34 + w3 * 0.22);
  // Dual-layer animated interference caustics
  float ca1 = abs(sin(p1 * 2.75 + w2 * 1.15 + uWaterTime * 1.25));
  float ca2 = abs(cos(p2 * 3.15 - w1 * 1.1 - uWaterTime * 1.08));
  float ca3 = abs(sin((p1 + p3) * 2.1 - uWaterTime * 0.92));
  float caustic = pow(clamp(1.0 - min(min(ca1, ca2), ca3 * 1.18), 0.0, 1.0), 3.4);
  float band = smoothstep(0.24, 0.88, swell);
  float glint = smoothstep(0.70, 0.98, swell) * pow(0.5 + 0.5 * sin(p1 * 4.8 - uWaterTime * 2.9 + p2 * 2.1), 2.0);
  float trough = smoothstep(-0.16, -0.88, swell);
  float foam = smoothstep(0.68, 0.96, swell) * (0.5 + 0.5 * sin(p2 * 3.4 + uWaterTime * 1.85));
  vec3 viewDirW = normalize(cameraPosition - vWaterWorldPos);
  float fresnel = pow(clamp(1.0 - abs(viewDirW.y), 0.0, 1.0), 3.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.17, 0.29), trough * 0.42 * uWaterDetail);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.14, 0.58, 0.74), band * 0.28 * uWaterDetail);
  diffuseColor.rgb += mix(vec3(0.12, 0.36, 0.44), uWaterSunColor * 0.36, 0.32) * caustic * 0.34 * uWaterDetail;
  diffuseColor.rgb = mix(diffuseColor.rgb, uWaterSkyColor * 0.92, clamp(fresnel * 0.48, 0.0, 0.56) * uWaterDetail);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.92, 0.96), foam * 0.22 * uWaterDetail);
  diffuseColor.rgb += uWaterSunColor * glint * 0.56 * uWaterDetail;
}`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
if (uWaterDetail > 0.05) {
  float roughRipple = sin(dot(vWaterWorldPos.xz, vec2(0.74, 0.62)) + uWaterTime * 1.35);
  roughnessFactor = clamp(roughnessFactor + (0.015 + 0.03 * (0.5 + 0.5 * roughRipple)) * uWaterDetail, 0.04, 0.32);
}`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
if (uWaterDetail > 0.05) {
  float np1 = dot(vWaterWorldPos.xz, vec2(0.84, 0.54));
  float np2 = dot(vWaterWorldPos.xz, vec2(-0.52, 0.85));
  float np3 = dot(vWaterWorldPos.xz, vec2(0.32, 0.94));
  float nx = cos(np1 * 1.48 + uWaterTime * 1.58) * 0.072 + cos(np3 * 3.1 - uWaterTime * 2.15) * 0.032;
  float nz = sin(np2 * 1.78 - uWaterTime * 1.38) * 0.072 + sin(np1 * 2.55 + uWaterTime * 1.92) * 0.032;
  normal = normalize(normal + vec3(nx * uWaterDetail, 0.0, nz * uWaterDetail));
}`
      );
    } catch (err) {
      console.warn('Skipped custom water shader patch:', err);
    }
  };

  const shadowTex = createContactShadowTexture();
  textures.push(shadowTex);
  const contactShadow = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.58,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  // Shared forged hammered/brushed metallic PBR texture reused across gold, steel, and dark iron (zero extra draw calls!)
  const forgedMetalTex = createForgedMetalTextures(maxAniso);
  textures.push(
    forgedMetalTex.map,
    forgedMetalTex.bumpMap,
    forgedMetalTex.normalMap,
    forgedMetalTex.roughnessMap
  );

  const goldMetal = new THREE.MeshStandardMaterial({
    color: 0xd4a448,
    map: forgedMetalTex.map,
    bumpMap: forgedMetalTex.bumpMap,
    bumpScale: 0.036,
    normalMap: forgedMetalTex.normalMap,
    normalScale: new THREE.Vector2(0.82, 0.82),
    roughnessMap: forgedMetalTex.roughnessMap,
    roughness: 0.24,
    metalness: 0.95,
    envMapIntensity: 1.25,
  });

  const steelMetal = new THREE.MeshStandardMaterial({
    color: 0xa4b0bf,
    map: forgedMetalTex.map,
    bumpMap: forgedMetalTex.bumpMap,
    bumpScale: 0.048,
    normalMap: forgedMetalTex.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: forgedMetalTex.roughnessMap,
    roughness: 0.29,
    metalness: 0.92,
    envMapIntensity: 1.22,
  });

  const darkIron = new THREE.MeshStandardMaterial({
    color: 0x383f4a,
    map: forgedMetalTex.map,
    bumpMap: forgedMetalTex.bumpMap,
    bumpScale: 0.06,
    normalMap: forgedMetalTex.normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: forgedMetalTex.roughnessMap,
    roughness: 0.44,
    metalness: 0.86,
    envMapIntensity: 1.05,
  });

  const furTex = createFurTextures(maxAniso);
  const furPbr = createNormalAndRoughnessFromHeight(
    furTex.bumpMap.image as HTMLCanvasElement,
    1.8,
    0.92,
    0.2,
    maxAniso,
    2,
    2
  );
  textures.push(furTex.map, furTex.bumpMap, furPbr.normalMap, furPbr.roughnessMap);
  const furMat = new THREE.MeshStandardMaterial({
    map: furTex.map,
    bumpMap: furTex.bumpMap,
    bumpScale: 0.16,
    normalMap: furPbr.normalMap,
    normalScale: new THREE.Vector2(0.82, 0.82),
    roughnessMap: furPbr.roughnessMap,
    roughness: 0.94,
    metalness: 0.01,
  });

  const trollTex = createTrollHideTextures(maxAniso);
  const trollPbr = createNormalAndRoughnessFromHeight(
    trollTex.bumpMap.image as HTMLCanvasElement,
    2.1,
    0.86,
    0.24,
    maxAniso,
    1.6,
    1.6
  );
  textures.push(trollTex.map, trollTex.bumpMap, trollPbr.normalMap, trollPbr.roughnessMap);
  const trollHideMat = new THREE.MeshStandardMaterial({
    map: trollTex.map,
    bumpMap: trollTex.bumpMap,
    bumpScale: 0.22,
    normalMap: trollPbr.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: trollPbr.roughnessMap,
    roughness: 0.88,
    metalness: 0.04,
  });

  const orcTex = createOrcSkinTextures(maxAniso);
  const orcPbr = createNormalAndRoughnessFromHeight(
    orcTex.bumpMap.image as HTMLCanvasElement,
    1.6,
    0.76,
    0.24,
    maxAniso,
    1.5,
    1.5
  );
  textures.push(orcTex.map, orcTex.bumpMap, orcPbr.normalMap, orcPbr.roughnessMap);
  const orcSkinMat = new THREE.MeshStandardMaterial({
    map: orcTex.map,
    bumpMap: orcTex.bumpMap,
    bumpScale: 0.12,
    normalMap: orcPbr.normalMap,
    normalScale: new THREE.Vector2(0.72, 0.72),
    roughnessMap: orcPbr.roughnessMap,
    roughness: 0.78,
    metalness: 0.05,
  });

  const leatherTex = createLeatherTextures(maxAniso);
  textures.push(leatherTex.map, leatherTex.bumpMap, leatherTex.normalMap, leatherTex.roughnessMap);
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x8d6346,
    map: leatherTex.map,
    bumpMap: leatherTex.bumpMap,
    bumpScale: 0.11,
    normalMap: leatherTex.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: leatherTex.roughnessMap,
    roughness: 0.74,
    metalness: 0.06,
  });

  const chainTex = createChainmailTextures(maxAniso);
  textures.push(chainTex.map, chainTex.bumpMap, chainTex.normalMap, chainTex.roughnessMap);
  const chainmailMat = new THREE.MeshStandardMaterial({
    map: chainTex.map,
    bumpMap: chainTex.bumpMap,
    bumpScale: 0.16,
    normalMap: chainTex.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: chainTex.roughnessMap,
    roughness: 0.36,
    metalness: 0.89,
    envMapIntensity: 1.18,
  });

  const clothTex = createClothTextures(maxAniso);
  textures.push(clothTex.map, clothTex.bumpMap, clothTex.normalMap, clothTex.roughnessMap);
  const clothMat = new THREE.MeshStandardMaterial({
    map: clothTex.map,
    bumpMap: clothTex.bumpMap,
    bumpScale: 0.06,
    normalMap: clothTex.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: clothTex.roughnessMap,
    roughness: 0.9,
    metalness: 0.03,
    side: THREE.DoubleSide,
  });

  const velvetClothMat = new THREE.MeshStandardMaterial({
    map: clothTex.map,
    bumpMap: clothTex.bumpMap,
    bumpScale: 0.05,
    normalMap: clothTex.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: clothTex.roughnessMap,
    roughness: 0.82,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });

  const skinTex = createSkinTextures(maxAniso);
  textures.push(skinTex.map, skinTex.normalMap, skinTex.roughnessMap);
  const skinTemplateMat = new THREE.MeshStandardMaterial({
    color: 0xd8ad8e,
    map: skinTex.map,
    normalMap: skinTex.normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: skinTex.roughnessMap,
    roughness: 0.72,
    metalness: 0.02,
  });

  const hairTex = createHairTextures(maxAniso);
  textures.push(hairTex.map, hairTex.normalMap, hairTex.roughnessMap);
  const hairTemplateMat = new THREE.MeshStandardMaterial({
    color: 0x4b2d1b,
    map: hairTex.map,
    normalMap: hairTex.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: hairTex.roughnessMap,
    roughness: 0.68,
    metalness: 0.04,
  });

  const plasterTex = createPlasterHalfTimberTextures(maxAniso);
  const plasterPbr = createNormalAndRoughnessFromHeight(
    plasterTex.bumpMap.image as HTMLCanvasElement,
    1.95,
    0.84,
    0.24,
    maxAniso,
    1,
    1
  );
  textures.push(plasterTex.map, plasterTex.bumpMap, plasterPbr.normalMap, plasterPbr.roughnessMap);
  const plasterTimberMat = new THREE.MeshStandardMaterial({
    map: plasterTex.map,
    bumpMap: plasterTex.bumpMap,
    bumpScale: 0.14,
    normalMap: plasterPbr.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: plasterPbr.roughnessMap,
    roughness: 0.84,
    metalness: 0.03,
  });

  const windowTex = createLitWindowTexture(maxAniso);
  textures.push(windowTex);
  const litWindowMat = new THREE.MeshStandardMaterial({
    map: windowTex,
    emissiveMap: windowTex,
    emissive: new THREE.Color(0xffb84d),
    emissiveIntensity: 0.95,
    roughness: 0.25,
    metalness: 0.1,
  });

  const leafTex = createLeafFoliageTextures(maxAniso);
  const leafPbr = createNormalAndRoughnessFromHeight(
    leafTex.bumpMap.image as HTMLCanvasElement,
    1.65,
    0.88,
    0.18,
    maxAniso,
    2,
    2
  );
  textures.push(leafTex.map, leafTex.bumpMap, leafPbr.normalMap, leafPbr.roughnessMap);
  const leafFoliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: leafTex.map,
    bumpMap: leafTex.bumpMap,
    bumpScale: 0.16,
    normalMap: leafPbr.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: leafPbr.roughnessMap,
    roughness: 0.88,
    metalness: 0.02,
  });

  const caveRockTex = createCaveRockTextures(maxAniso);
  const caveRockPbr = createNormalAndRoughnessFromHeight(
    caveRockTex.bumpMap.image as HTMLCanvasElement,
    1.85,
    0.76,
    0.22,
    maxAniso,
    1.0,
    1.0
  );
  textures.push(caveRockTex.map, caveRockTex.bumpMap, caveRockPbr.normalMap, caveRockPbr.roughnessMap);
  const caveRockMat = new THREE.MeshStandardMaterial({
    map: caveRockTex.map,
    bumpMap: caveRockTex.bumpMap,
    bumpScale: 0.14,
    normalMap: caveRockPbr.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: caveRockPbr.roughnessMap,
    roughness: 0.72,
    metalness: 0.16,
  });

  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.85,
    roughness: 0.2,
  });

  const flameGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    emissive: 0xf97316,
    emissiveIntensity: 2.0,
    roughness: 0.18,
  });

  const carvedStoneMat = new THREE.MeshStandardMaterial({
    map: cobble.map,
    bumpMap: cobble.bumpMap,
    bumpScale: 0.1,
    normalMap: cobblePbr.normalMap,
    normalScale: new THREE.Vector2(0.78, 0.78),
    roughnessMap: cobblePbr.roughnessMap,
    color: 0xb9b0a1,
    roughness: 0.85,
    metalness: 0.05,
  });

  const carvedTrimMat = new THREE.MeshStandardMaterial({
    map: wallTex.map,
    bumpMap: wallTex.bumpMap,
    bumpScale: 0.12,
    normalMap: wallPbr.normalMap,
    normalScale: new THREE.Vector2(0.82, 0.82),
    roughnessMap: wallPbr.roughnessMap,
    color: 0x8f887b,
    roughness: 0.86,
    metalness: 0.06,
  });

  const bronzeMetal = new THREE.MeshStandardMaterial({
    color: 0xb17c3f,
    map: forgedMetalTex.map,
    bumpMap: forgedMetalTex.bumpMap,
    bumpScale: 0.044,
    normalMap: forgedMetalTex.normalMap,
    normalScale: new THREE.Vector2(0.88, 0.88),
    roughnessMap: forgedMetalTex.roughnessMap,
    roughness: 0.3,
    metalness: 0.9,
    envMapIntensity: 1.18,
  });

  const crimsonSteel = new THREE.MeshStandardMaterial({
    color: 0x861e1e,
    map: forgedMetalTex.map,
    bumpMap: forgedMetalTex.bumpMap,
    bumpScale: 0.048,
    normalMap: forgedMetalTex.normalMap,
    normalScale: new THREE.Vector2(0.88, 0.88),
    roughnessMap: forgedMetalTex.roughnessMap,
    roughness: 0.26,
    metalness: 0.86,
    envMapIntensity: 1.2,
  });

  const emeraldScaleMat = new THREE.MeshStandardMaterial({
    color: 0x19653a,
    map: forgedMetalTex.map,
    bumpMap: forgedMetalTex.bumpMap,
    bumpScale: 0.065,
    normalMap: forgedMetalTex.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: forgedMetalTex.roughnessMap,
    roughness: 0.28,
    metalness: 0.76,
    envMapIntensity: 1.15,
  });

  const silverSteel = new THREE.MeshStandardMaterial({
    color: 0xd9e3ee,
    map: forgedMetalTex.map,
    bumpMap: forgedMetalTex.bumpMap,
    bumpScale: 0.036,
    normalMap: forgedMetalTex.normalMap,
    normalScale: new THREE.Vector2(0.78, 0.78),
    roughnessMap: forgedMetalTex.roughnessMap,
    roughness: 0.17,
    metalness: 0.96,
    envMapIntensity: 1.32,
  });

  const obsidianSteel = new THREE.MeshStandardMaterial({
    color: 0x222833,
    map: forgedMetalTex.map,
    bumpMap: forgedMetalTex.bumpMap,
    bumpScale: 0.055,
    normalMap: forgedMetalTex.normalMap,
    normalScale: new THREE.Vector2(0.98, 0.98),
    roughnessMap: forgedMetalTex.roughnessMap,
    roughness: 0.25,
    metalness: 0.92,
    envMapIntensity: 1.24,
  });

  const darkLeatherMat = new THREE.MeshStandardMaterial({
    color: 0x4e3221,
    map: leatherTex.map,
    bumpMap: leatherTex.bumpMap,
    bumpScale: 0.12,
    normalMap: leatherTex.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: leatherTex.roughnessMap,
    roughness: 0.76,
    metalness: 0.06,
  });

  const boneTex = createBoneHornTextures(maxAniso);
  textures.push(boneTex.map, boneTex.normalMap, boneTex.roughnessMap);
  const boneMat = new THREE.MeshStandardMaterial({
    color: 0xd8ceb4,
    map: boneTex.map,
    normalMap: boneTex.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: boneTex.roughnessMap,
    roughness: 0.68,
    metalness: 0.04,
  });

  const weatheredBoneMat = new THREE.MeshStandardMaterial({
    color: 0xbda98a,
    map: boneTex.map,
    normalMap: boneTex.normalMap,
    normalScale: new THREE.Vector2(0.98, 0.98),
    roughnessMap: boneTex.roughnessMap,
    roughness: 0.78,
    metalness: 0.04,
  });

  const bladeDamascusTex = createBladeDamascusTextures(maxAniso);
  textures.push(bladeDamascusTex.map, bladeDamascusTex.normalMap, bladeDamascusTex.roughnessMap);
  const bladeDamascusMat = new THREE.MeshStandardMaterial({
    color: 0xc9d3de,
    map: bladeDamascusTex.map,
    normalMap: bladeDamascusTex.normalMap,
    normalScale: new THREE.Vector2(0.94, 0.94),
    roughnessMap: bladeDamascusTex.roughnessMap,
    roughness: 0.19,
    metalness: 0.96,
    envMapIntensity: 1.32,
  });

  const ratSkinTex = createRatSkinTextures(maxAniso);
  textures.push(ratSkinTex.map, ratSkinTex.normalMap, ratSkinTex.roughnessMap);
  const ratSkinMat = new THREE.MeshStandardMaterial({
    color: 0x876b60,
    map: ratSkinTex.map,
    normalMap: ratSkinTex.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: ratSkinTex.roughnessMap,
    roughness: 0.78,
    metalness: 0.03,
  });

  const aetherMarbleTex = createStoneBrickTextures(
    maxAniso,
    [214, 210, 200],
    '#5e6772',
    'rgba(128, 148, 162, 0.08)'
  );
  const aetherMarblePbr = createNormalAndRoughnessFromHeight(
    aetherMarbleTex.bumpMap.image as HTMLCanvasElement,
    1.85,
    0.72,
    0.26,
    maxAniso,
    1.5,
    1.5
  );
  textures.push(
    aetherMarbleTex.map,
    aetherMarbleTex.bumpMap,
    aetherMarblePbr.normalMap,
    aetherMarblePbr.roughnessMap
  );
  const aetherMarbleMat = new THREE.MeshStandardMaterial({
    map: aetherMarbleTex.map,
    bumpMap: aetherMarbleTex.bumpMap,
    bumpScale: 0.09,
    normalMap: aetherMarblePbr.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: aetherMarblePbr.roughnessMap,
    roughness: 0.72,
    metalness: 0.06,
  });

  const aetherRoofTex = createRoofShingleTextures(maxAniso, {
    base: [44, 88, 138],
    shadow: '#142438',
    mossAlpha: 0.06,
  });
  const aetherRoofPbr = createNormalAndRoughnessFromHeight(
    aetherRoofTex.bumpMap.image as HTMLCanvasElement,
    2.0,
    0.6,
    0.28,
    maxAniso,
    2,
    2
  );
  textures.push(
    aetherRoofTex.map,
    aetherRoofTex.bumpMap,
    aetherRoofPbr.normalMap,
    aetherRoofPbr.roughnessMap
  );
  const aetherRoofAzureMat = new THREE.MeshStandardMaterial({
    map: aetherRoofTex.map,
    bumpMap: aetherRoofTex.bumpMap,
    bumpScale: 0.13,
    normalMap: aetherRoofPbr.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: aetherRoofPbr.roughnessMap,
    roughness: 0.58,
    metalness: 0.16,
  });

  const mossBarkTex = createMossBarkTextures(maxAniso);
  textures.push(mossBarkTex.map, mossBarkTex.bumpMap, mossBarkTex.normalMap, mossBarkTex.roughnessMap);
  const mossBarkMat = new THREE.MeshStandardMaterial({
    map: mossBarkTex.map,
    bumpMap: mossBarkTex.bumpMap,
    bumpScale: 0.16,
    normalMap: mossBarkTex.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: mossBarkTex.roughnessMap,
    roughness: 0.94,
    metalness: 0.02,
  });

  const frostRockMat = new THREE.MeshStandardMaterial({
    color: 0xaed4f2,
    map: caveRockTex.map,
    bumpMap: caveRockTex.bumpMap,
    bumpScale: 0.18,
    normalMap: caveRockPbr.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: caveRockPbr.roughnessMap,
    emissive: 0x164e63,
    emissiveIntensity: 0.22,
    roughness: 0.38,
    metalness: 0.18,
  });

  // Dedicated Frostpeak Glacier snow & glacial-ice floor (replaces grey cobblestone visually only)
  const frostSnowTex = createOrganicGroundTextures(maxAniso, [208, 226, 244], [238, 246, 255], [148, 184, 218], 1400);
  const frostSnowPbr = createNormalAndRoughnessFromHeight(
    frostSnowTex.bumpMap.image as HTMLCanvasElement,
    1.55,
    0.84,
    0.28,
    maxAniso,
    1,
    1
  );
  textures.push(frostSnowTex.map, frostSnowTex.bumpMap, frostSnowPbr.normalMap, frostSnowPbr.roughnessMap);
  const frostSnowFloor = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: frostSnowTex.map,
    bumpMap: frostSnowTex.bumpMap,
    bumpScale: 0.09,
    normalMap: frostSnowPbr.normalMap,
    normalScale: new THREE.Vector2(0.72, 0.72),
    roughnessMap: frostSnowPbr.roughnessMap,
    emissive: 0x0c2d48,
    emissiveIntensity: 0.08,
    roughness: 0.68,
    metalness: 0.08,
  });

  // Lightweight world-space macro breakup to eliminate flat ground & visible tile repetition
  const attachMacroTerrainVariation = (
    mat: THREE.MeshStandardMaterial,
    tintWarm: string,
    tintCool: string,
    strength: number,
    cacheKey: string
  ) => {
    const prevCompile = mat.onBeforeCompile;
    const prevCacheKey = mat.customProgramCacheKey;
    mat.onBeforeCompile = (shader, renderer) => {
      if (prevCompile) prevCompile(shader, renderer);
      if (
        !shader.vertexShader.includes('#include <begin_vertex>') ||
        !shader.fragmentShader.includes('#include <color_fragment>')
      ) {
        return;
      }
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec3 vErMacroPos;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
vec4 erMPos = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  erMPos = instanceMatrix * erMPos;
#endif
erMPos = modelMatrix * erMPos;
vErMacroPos = erMPos.xyz;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec3 vErMacroPos;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
// Rotated multi-octave world-space breakup + subtle depth micro-contrast (kills flat repeated tile seams on mobile & desktop)
float erRx = vErMacroPos.x * 0.866 - vErMacroPos.z * 0.5;
float erRz = vErMacroPos.x * 0.5 + vErMacroPos.z * 0.866;
float erMac1 = sin(erRx * 0.11 + sin(erRz * 0.08) * 1.65) * cos(erRz * 0.12 - cos(erRx * 0.07) * 1.1);
float erMac2 = sin(vErMacroPos.x * 0.29 - vErMacroPos.z * 0.27 + sin(erRx * 0.19)) * 0.5 + 0.5;
float erMac3 = cos(vErMacroPos.x * 0.055 + vErMacroPos.z * 0.068) * 0.5 + 0.5;
float erCrack = smoothstep(0.68, 0.96, abs(sin(erRx * 0.62 + erRz * 0.44)));
float erBlend = clamp((erMac1 * 0.48 + 0.5) * 0.52 + erMac2 * 0.28 + erMac3 * 0.20, 0.0, 1.0);
vec3 erMacroTint = mix(vec3(${tintCool}), vec3(${tintWarm}), erBlend);
diffuseColor.rgb *= mix(vec3(1.0), erMacroTint, ${strength.toFixed(3)});
diffuseColor.rgb *= mix(0.82, 1.14, erMac2) * mix(1.0, 0.84, erCrack * 0.48);`
        );
      if (shader.fragmentShader.includes('#include <roughnessmap_fragment>')) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
float erWet = smoothstep(0.56, 0.92, sin(vErMacroPos.x * 0.18 + vErMacroPos.z * 0.22) * 0.5 + 0.5);
roughnessFactor = clamp(roughnessFactor + mix(0.08, -0.22, erWet), 0.14, 0.98);`
        );
      }
    };
    mat.customProgramCacheKey = function () {
      const base = prevCacheKey ? prevCacheKey.call(this) : '';
      return base ? `${base}|${cacheKey}_v3` : `${cacheKey}_v3`;
    };
  };

  attachMacroTerrainVariation(grassGround, '1.12, 1.15, 0.86', '0.80, 0.92, 0.76', 0.48, 'er_macro_grass_v1');
  attachMacroTerrainVariation(dirtGround, '1.14, 1.00, 0.82', '0.74, 0.66, 0.56', 0.50, 'er_macro_dirt_v1');
  attachMacroTerrainVariation(sandGround, '1.15, 1.07, 0.85', '0.86, 0.74, 0.54', 0.48, 'er_macro_sand_v1');
  attachMacroTerrainVariation(cobblestone, '1.10, 1.05, 0.98', '0.80, 0.86, 0.82', 0.38, 'er_macro_cobble_v1');
  attachMacroTerrainVariation(basaltGround, '1.18, 0.96, 0.88', '0.74, 0.80, 0.98', 0.44, 'er_macro_basalt_v1');
  attachMacroTerrainVariation(frostSnowFloor, '1.06, 1.09, 1.14', '0.68, 0.84, 1.06', 0.54, 'er_macro_frost_v1');
  attachMacroTerrainVariation(woodFloor, '1.09, 1.01, 0.92', '0.80, 0.72, 0.62', 0.30, 'er_macro_wood_v1');
  attachMacroTerrainVariation(stoneWall, '1.08, 1.05, 0.98', '0.78, 0.82, 0.86', 0.34, 'er_macro_swall_v1');
  attachMacroTerrainVariation(ruinSandstone, '1.12, 1.02, 0.88', '0.76, 0.68, 0.54', 0.40, 'er_macro_ruin_v1');
  attachMacroTerrainVariation(caveObsidian, '1.08, 0.98, 1.14', '0.72, 0.80, 0.96', 0.42, 'er_macro_cobs_v1');
  attachMacroTerrainVariation(caveRockMat, '1.10, 1.04, 0.98', '0.72, 0.82, 0.96', 0.46, 'er_macro_crock_v1');
  attachMacroTerrainVariation(frostRockMat, '1.08, 1.10, 1.16', '0.68, 0.84, 1.04', 0.46, 'er_macro_frock_v1');

  const magmaRockMat = new THREE.MeshStandardMaterial({
    color: 0x3b282b,
    map: caveRockTex.map,
    bumpMap: caveRockTex.bumpMap,
    bumpScale: 0.18,
    normalMap: caveRockPbr.normalMap,
    normalScale: new THREE.Vector2(0.98, 0.98),
    roughnessMap: caveRockPbr.roughnessMap,
    emissive: 0xe8590c,
    emissiveIntensity: 0.48,
    roughness: 0.58,
    metalness: 0.24,
  });

  const worldTimber = timber.clone();
  const worldBark = bark.clone();
  const caveCeilingMat = caveRockMat.clone();

  const occlusionUniforms = {
    uOcclCamPos: { value: new THREE.Vector3(0, 18, 12) },
    uOcclPlayerPos: { value: new THREE.Vector3(0, 1, 0) },
    uOcclEnabled: { value: 0.0 },
    uOcclUnderground: { value: 0.0 },
  };

  const occlusionPatchedMaterials: THREE.MeshStandardMaterial[] = [];
  let customShadersDisabled = false;
  const attachOcclusionFade = (mat: THREE.MeshStandardMaterial, isCeiling = false) => {
    occlusionPatchedMaterials.push(mat);
    const prevOnBeforeCompile = mat.onBeforeCompile;
    const prevCacheKey = mat.customProgramCacheKey;
    const occlKey = isCeiling ? 'er_occl_ceil_v1' : 'er_occl_wall_v1';
    mat.customProgramCacheKey = function () {
      const base = prevCacheKey ? prevCacheKey.call(this) : '';
      return base ? `${base}|${occlKey}` : occlKey;
    };
    mat.onBeforeCompile = (shader, rendererRef) => {
      try {
        if (customShadersDisabled) return;
        if (prevOnBeforeCompile) prevOnBeforeCompile(shader, rendererRef);
        if (
          !shader.vertexShader.includes('#include <worldpos_vertex>') ||
          !shader.fragmentShader.includes('#include <clipping_planes_fragment>')
        ) {
          return;
        }
        shader.uniforms.uOcclCamPos = occlusionUniforms.uOcclCamPos;
        shader.uniforms.uOcclPlayerPos = occlusionUniforms.uOcclPlayerPos;
        shader.uniforms.uOcclEnabled = occlusionUniforms.uOcclEnabled;
        shader.uniforms.uOcclUnderground = occlusionUniforms.uOcclUnderground;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vOcclWorldPos;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
vec4 occlWp = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  occlWp = instanceMatrix * occlWp;
#endif
occlWp = modelMatrix * occlWp;
vOcclWorldPos = occlWp.xyz;`
        );

      const ceilingGlsl = isCeiling
        ? `
  if (uOcclUnderground > 0.5 && vOcclWorldPos.y > uOcclPlayerPos.y + 1.85) {
    float horizDist = length(vOcclWorldPos.xz - uOcclPlayerPos.xz);
    float ceilFade = 1.0 - smoothstep(18.0, 26.0, horizDist);
    occlFade = max(occlFade, ceilFade);
  }`
        : '';

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform vec3 uOcclCamPos;
uniform vec3 uOcclPlayerPos;
uniform float uOcclEnabled;
uniform float uOcclUnderground;
varying vec3 vOcclWorldPos;`
        )
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
if (uOcclEnabled > 0.5) {
  vec3 occlCP = uOcclPlayerPos - uOcclCamPos;
  float occlLen = length(occlCP);
  vec3 occlDir = occlCP / max(occlLen, 0.001);
  vec3 occlCW = vOcclWorldPos - uOcclCamPos;
  float occlT = dot(occlCW, occlDir);
  float occlFade = 0.0;
  if (occlT > 1.0 && occlT < occlLen + 0.6) {
    float occlClampedT = clamp(occlT, 1.0, occlLen);
    vec3 occlClosest = uOcclCamPos + occlDir * occlClampedT;
    float occlPerp = length(vOcclWorldPos - occlClosest);
    float occlDepth = 1.0 - smoothstep(occlLen - 1.1, occlLen + 0.5, occlT);
    float occlRad = 1.0 - smoothstep(3.4, 5.8, occlPerp);
    float occlHeight = smoothstep(uOcclPlayerPos.y - 0.9, uOcclPlayerPos.y - 0.1, vOcclWorldPos.y);
    occlFade = max(occlFade, occlDepth * occlRad * occlHeight * 0.80);
  }${ceilingGlsl}
  if (occlFade > 0.02) {
    vec2 b0 = mod(floor(gl_FragCoord.xy), 2.0);
    vec2 b1 = mod(floor(gl_FragCoord.xy * 0.5), 2.0);
    float occlBayer = (abs(b0.x - b0.y) * 8.0 + b0.y * 4.0 + abs(b1.x - b1.y) * 2.0 + b1.y + 0.5) / 16.0;
    if (occlFade >= occlBayer) discard;
  }
}`
        );
      } catch (err) {
        console.warn('Skipped occlusion fade shader patch:', err);
      }
    };
    mat.needsUpdate = true;
  };

  attachOcclusionFade(stoneWall, false);
  attachOcclusionFade(roofTile, false);
  attachOcclusionFade(roofSlate, false);
  attachOcclusionFade(plasterTimberMat, false);
  attachOcclusionFade(litWindowMat, false);
  attachOcclusionFade(leafFoliageMat, false);
  attachOcclusionFade(caveRockMat, false);
  attachOcclusionFade(ruinSandstone, false);
  attachOcclusionFade(carvedStoneMat, false);
  attachOcclusionFade(carvedTrimMat, false);
  attachOcclusionFade(worldTimber, false);
  attachOcclusionFade(worldBark, false);
  attachOcclusionFade(aetherMarbleMat, false);
  attachOcclusionFade(aetherRoofAzureMat, false);
  attachOcclusionFade(mossBarkMat, false);
  attachOcclusionFade(caveCeilingMat, true);
  attachOcclusionFade(caveObsidian, true);

  materials.push(
    cobblestone,
    stoneWall,
    timber,
    woodFloor,
    roofTile,
    roofSlate,
    ruinSandstone,
    caveObsidian,
    bark,
    grassGround,
    dirtGround,
    sandGround,
    basaltGround,
    stoneStairs,
    rockMat,
    water,
    contactShadow,
    goldMetal,
    steelMetal,
    darkIron,
    bladeDamascusMat,
    furMat,
    ratSkinMat,
    trollHideMat,
    orcSkinMat,
    leatherMat,
    chainmailMat,
    clothMat,
    velvetClothMat,
    skinTemplateMat,
    hairTemplateMat,
    plasterTimberMat,
    litWindowMat,
    leafFoliageMat,
    caveRockMat,
    lanternGlowMat,
    flameGlowMat,
    carvedStoneMat,
    carvedTrimMat,
    worldTimber,
    worldBark,
    caveCeilingMat,
    bronzeMetal,
    crimsonSteel,
    emeraldScaleMat,
    silverSteel,
    obsidianSteel,
    darkLeatherMat,
    boneMat,
    weatheredBoneMat,
    aetherMarbleMat,
    aetherRoofAzureMat,
    mossBarkMat,
    frostRockMat,
    frostSnowFloor,
    magmaRockMat
  );

  // Stage synthesized crevice Ambient Occlusion (AO) maps on UV channel 0 asynchronously
  // so startup completes immediately while preserving identical full AO quality once attached.
  const aoSeen = new Set<THREE.CanvasTexture>();
  const aoTexCache = new Map<string, THREE.CanvasTexture>();
  const pendingAoJobs: Array<{ mat: THREE.MeshStandardMaterial; normalMap: THREE.Texture; spec: PendingAoSpec }> = [];
  for (const m of materials) {
    if (!(m instanceof THREE.MeshStandardMaterial) || !m.normalMap || m.aoMap) continue;
    const cached = _generatedAoByNormal.get(m.normalMap);
    if (cached) {
      m.aoMap = cached;
      m.aoMapIntensity = m.metalness >= 0.6 ? 0.52 : 0.78;
      if (!aoSeen.has(cached)) {
        aoSeen.add(cached);
        textures.push(cached);
      }
      continue;
    }
    const spec = _pendingAoByNormal.get(m.normalMap);
    if (spec) {
      pendingAoJobs.push({ mat: m, normalMap: m.normalMap, spec });
    }
  }

  for (const m of materials) {
    m.userData = { ...m.userData, sharedCached: true };
  }

  let aoTimerId = 0;
  let libDisposed = false;
  const attachAoToMaterial = (mat: THREE.MeshStandardMaterial, aoTex: THREE.CanvasTexture) => {
    originalAoMaps.set(mat, aoTex);
    if (currentQuality !== 'low' && !mat.aoMap) {
      mat.aoMap = aoTex;
      mat.aoMapIntensity = mat.metalness >= 0.6 ? 0.52 : 0.78;
      mat.needsUpdate = true;
    }
  };
  const processNextAoBatch = () => {
    aoTimerId = 0;
    if (libDisposed || pendingAoJobs.length === 0) return;
    const batchSize = 2;
    for (let i = 0; i < batchSize && pendingAoJobs.length > 0; i++) {
      const job = pendingAoJobs.shift()!;
      const { mat, normalMap, spec } = job;
      let aoTex = _generatedAoByNormal.get(normalMap) ?? aoTexCache.get(`${spec.cacheKey}|${spec.repeatX}|${spec.repeatY}`);
      if (!aoTex) {
        const aoBytes = getOrComputeHeightAoBytes(spec.src, spec.width, spec.height, 0.72, 0.36);
        const [aCan, aCtx] = makeCanvas(spec.width, spec.height);
        const aImg = aCtx.createImageData(spec.width, spec.height);
        aImg.data.set(aoBytes);
        aCtx.putImageData(aImg, 0, 0);
        aoTex = configureTexture(new THREE.CanvasTexture(aCan), spec.maxAniso, false, spec.repeatX, spec.repeatY);
        aoTex.channel = 0;
        _generatedAoByNormal.set(normalMap, aoTex);
        aoTexCache.set(`${spec.cacheKey}|${spec.repeatX}|${spec.repeatY}`, aoTex);
        if (!aoSeen.has(aoTex)) {
          aoSeen.add(aoTex);
          textures.push(aoTex);
        }
      }
      attachAoToMaterial(mat, aoTex);
    }
    if (pendingAoJobs.length > 0 && !libDisposed && typeof window !== 'undefined') {
      aoTimerId = window.setTimeout(processNextAoBatch, 16);
    }
  };
  if (pendingAoJobs.length > 0 && typeof window !== 'undefined') {
    aoTimerId = window.setTimeout(processNextAoBatch, 120);
  }

  // Remember original bump/normal/roughness/ao maps so emergency Low mode stays fast while Medium/High/Ultra render full PBR relief + AO
  const originalBumpMaps = new Map<THREE.MeshStandardMaterial, THREE.Texture | null>();
  const originalNormalMaps = new Map<THREE.MeshStandardMaterial, THREE.Texture | null>();
  const originalRoughMaps = new Map<THREE.MeshStandardMaterial, THREE.Texture | null>();
  const originalAoMaps = new Map<THREE.MeshStandardMaterial, THREE.Texture | null>();
  const originalNormalScales = new Map<THREE.MeshStandardMaterial, THREE.Vector2>();
  const originalEnvIntensity = new Map<THREE.MeshStandardMaterial, number>();
  for (const m of materials) {
    if (m instanceof THREE.MeshStandardMaterial) {
      if (m.bumpMap) originalBumpMaps.set(m, m.bumpMap);
      if (m.normalMap) {
        originalNormalMaps.set(m, m.normalMap);
        originalNormalScales.set(m, m.normalScale.clone());
      }
      if (m.roughnessMap) originalRoughMaps.set(m, m.roughnessMap);
      if (m.aoMap) originalAoMaps.set(m, m.aoMap);
      originalEnvIntensity.set(m, m.envMapIntensity);
    }
  }

  let currentQuality: GraphicsQuality = 'high';

  const applyTextureMaxSize = (tex: THREE.Texture, maxSize: number) => {
    const img = (tex.userData?.origImage as HTMLCanvasElement | undefined) ?? (tex.image as HTMLCanvasElement | undefined);
    if (!img || typeof img.width !== 'number' || typeof img.height !== 'number') return;
    if (!tex.userData.origImage) {
      tex.userData.origImage = img;
    }
    const origW = img.width;
    const origH = img.height;
    let targetImg: HTMLCanvasElement = img;
    if (origW > maxSize || origH > maxSize) {
      const cacheKey = `scaled_${maxSize}`;
      let scaled = tex.userData[cacheKey] as HTMLCanvasElement | undefined;
      if (!scaled) {
        const scale = Math.min(maxSize / origW, maxSize / origH);
        const [c, cCtx] = makeCanvas(Math.max(16, Math.round(origW * scale)), Math.max(16, Math.round(origH * scale)));
        cCtx.drawImage(img, 0, 0, c.width, c.height);
        scaled = c;
        tex.userData[cacheKey] = scaled;
      }
      targetImg = scaled;
    }
    if (tex.image !== targetImg) {
      tex.image = targetImg;
      tex.needsUpdate = true;
    }
  };

  const applyQualityToSingleMat = (mat: THREE.MeshStandardMaterial, quality: GraphicsQuality) => {
    const isHighPlus = quality === 'high' || quality === 'ultra';
    const useNormal = isHighPlus;
    const useBump = quality !== 'low';
    const useRough = quality !== 'low';
    const useAo = quality !== 'low';
    const origNormal = originalNormalMaps.get(mat) ?? mat.userData?.origNormalMap ?? null;
    const origBump = originalBumpMaps.get(mat) ?? mat.userData?.origBumpMap ?? null;
    const origRough = originalRoughMaps.get(mat) ?? mat.userData?.origRoughMap ?? null;
    const origAo = originalAoMaps.get(mat) ?? mat.userData?.origAoMap ?? null;
    const origScale: THREE.Vector2 | undefined =
      originalNormalScales.get(mat) ?? mat.userData?.origNormalScale;
    const baseEnv: number = originalEnvIntensity.get(mat) ?? mat.userData?.origEnvIntensity ?? 1.0;

    if (!mat.userData?.pbrCached) {
      mat.userData = {
        ...mat.userData,
        pbrCached: true,
        origNormalMap: mat.normalMap,
        origBumpMap: mat.bumpMap,
        origRoughMap: mat.roughnessMap,
        origAoMap: mat.aoMap,
        origNormalScale: mat.normalScale.clone(),
        origEnvIntensity: mat.envMapIntensity,
      };
    }

    const targetNormal = useNormal ? origNormal : null;
    // When tangent-space normalMap is active, omit duplicate bumpMap derivatives for cleaner lighting & higher FPS
    const targetBump = targetNormal ? null : useBump ? origBump : null;
    const targetRough = useRough ? origRough : null;
    const targetAo = useAo ? origAo : null;

    let changed = false;
    if (mat.normalMap !== targetNormal) {
      mat.normalMap = targetNormal;
      changed = true;
    }
    if (mat.bumpMap !== targetBump) {
      mat.bumpMap = targetBump;
      changed = true;
    }
    if (mat.roughnessMap !== targetRough) {
      mat.roughnessMap = targetRough;
      changed = true;
    }
    if (mat.aoMap !== targetAo) {
      mat.aoMap = targetAo;
      changed = true;
    }
    if (origScale && targetNormal) {
      const mul = quality === 'ultra' ? 1.18 : 1.06;
      mat.normalScale.set(origScale.x * mul, origScale.y * mul);
    }
    const targetEnv =
      quality === 'ultra'
        ? baseEnv * (mat.metalness >= 0.6 ? 1.38 : 1.14)
        : quality === 'high'
        ? baseEnv * (mat.metalness >= 0.6 ? 1.24 : 1.08)
        : baseEnv * 0.95;
    if (Math.abs(mat.envMapIntensity - targetEnv) > 0.01) {
      mat.envMapIntensity = targetEnv;
    }
    if (changed) mat.needsUpdate = true;
  };

  const applyQualityMapToMaterial = (mat: THREE.MeshStandardMaterial) => {
    applyQualityToSingleMat(mat, currentQuality);
  };

  const activeColorMaps = new Set<THREE.Texture>();
  for (const m of materials) {
    if (m instanceof THREE.MeshStandardMaterial && m.map) {
      activeColorMaps.add(m.map);
    }
  }

  const applyQuality = (quality: GraphicsQuality) => {
    currentQuality = quality;
    const aniso = quality === 'low' ? 1 : quality === 'medium' ? Math.min(8, maxAniso) : maxAniso;
    const maxTexSize =
      quality === 'low' ? 128 : quality === 'medium' ? 256 : quality === 'ultra' ? 1024 : 512;
    for (const m of materials) {
      if (m instanceof THREE.MeshStandardMaterial) {
        applyQualityToSingleMat(m, quality);
      }
    }
    for (let i = 0; i < textures.length; i++) {
      const tex = textures[i];
      if (quality === 'low' && !activeColorMaps.has(tex)) {
        continue;
      }
      applyTextureMaxSize(tex, maxTexSize);
      if (tex.anisotropy !== aniso) {
        tex.anisotropy = aniso;
        tex.needsUpdate = true;
      }
    }
    const targetClearcoat =
      customShadersDisabled
        ? 0.0
        : quality === 'high' || quality === 'ultra'
        ? 1.0
        : quality === 'medium'
        ? 0.35
        : 0.0;
    waterUniforms.uWaterDetail.value =
      customShadersDisabled || quality === 'low' ? 0.0 : quality === 'medium' ? 0.6 : 1.0;
    if (water.clearcoat !== targetClearcoat) {
      water.clearcoat = targetClearcoat;
      water.needsUpdate = true;
    }
  };

  const disableCustomShaders = () => {
    if (customShadersDisabled) return;
    customShadersDisabled = true;
    occlusionUniforms.uOcclEnabled.value = 0.0;
    waterUniforms.uWaterDetail.value = 0.0;
    water.clearcoat = 0.0;
    water.onBeforeCompile = () => {};
    water.customProgramCacheKey = () => 'er_water_safe';
    water.needsUpdate = true;
    for (let i = 0; i < occlusionPatchedMaterials.length; i++) {
      const m = occlusionPatchedMaterials[i];
      m.onBeforeCompile = () => {};
      m.customProgramCacheKey = () => 'er_occl_safe';
      m.needsUpdate = true;
    }
  };

  return {
    cobblestone,
    stoneWall,
    timber,
    woodFloor,
    roofTile,
    roofSlate,
    ruinSandstone,
    caveObsidian,
    bark,
    grassGround,
    dirtGround,
    sandGround,
    basaltGround,
    stoneStairs,
    rockMat,
    water,
    contactShadow,
    goldMetal,
    steelMetal,
    darkIron,
    bladeDamascusMat,
    furMat,
    ratSkinMat,
    trollHideMat,
    orcSkinMat,
    leatherMat,
    chainmailMat,
    clothMat,
    velvetClothMat,
    skinTemplateMat,
    hairTemplateMat,
    plasterTimberMat,
    litWindowMat,
    leafFoliageMat,
    caveRockMat,
    lanternGlowMat,
    flameGlowMat,
    carvedStoneMat,
    carvedTrimMat,
    worldTimber,
    worldBark,
    caveCeilingMat,
    bronzeMetal,
    crimsonSteel,
    emeraldScaleMat,
    silverSteel,
    obsidianSteel,
    darkLeatherMat,
    boneMat,
    weatheredBoneMat,
    aetherMarbleMat,
    aetherRoofAzureMat,
    mossBarkMat,
    frostRockMat,
    frostSnowFloor,
    magmaRockMat,
    updateOcclusionUniforms: (
      camX: number,
      camY: number,
      camZ: number,
      playerX: number,
      playerY: number,
      playerZ: number,
      isUnderground: boolean,
      enabled: boolean
    ) => {
      occlusionUniforms.uOcclCamPos.value.set(camX, camY, camZ);
      occlusionUniforms.uOcclPlayerPos.value.set(playerX, playerY, playerZ);
      occlusionUniforms.uOcclUnderground.value = isUnderground ? 1.0 : 0.0;
      occlusionUniforms.uOcclEnabled.value = enabled ? 1.0 : 0.0;
    },
    updateWaterUniforms: (
      elapsedSec: number,
      skyColor?: THREE.Color,
      sunColor?: THREE.Color
    ) => {
      waterUniforms.uWaterTime.value = elapsedSec;
      if (skyColor) waterUniforms.uWaterSkyColor.value.copy(skyColor);
      if (sunColor) waterUniforms.uWaterSunColor.value.copy(sunColor);
    },
    getQuality: () => currentQuality,
    applyQualityMapToMaterial,
    applyQuality,
    disableCustomShaders,
    dispose: () => {
      libDisposed = true;
      if (aoTimerId) {
        clearTimeout(aoTimerId);
        aoTimerId = 0;
      }
      pendingAoJobs.length = 0;
      aoTexCache.clear();
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
