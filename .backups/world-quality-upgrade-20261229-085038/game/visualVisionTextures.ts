import * as THREE from 'three';

/**
 * Procedural PBR CanvasTexture Surface Library for Eternal Realms "Visual Vision".
 *
 * - 100% runtime-generated (zero external files / zero 404s).
 * - Proper Three.js color spaces:
 *   - `map` (albedo/color) -> THREE.SRGBColorSpace
 *   - `bumpMap` & `roughnessMap` (data) -> THREE.NoColorSpace (linear)
 * - Cached singletons for mobile GPU memory & 60 FPS budget.
 * - Safe headless/SSR fallback (returns null when `document` is unavailable).
 */

export type VisualVisionSurfaceId =
  | 'scale'
  | 'stone_rune'
  | 'hieroglyph'
  | 'ice_frost'
  | 'magma_vein'
  | 'fabric_weave'
  | 'bone_carved'
  | 'wet_cobble';

export interface VisualVisionTextureSet {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  colorDetailMap: THREE.CanvasTexture;
}

const TEX_SIZE = 128; // Crisp detail with tiny VRAM footprint for mobile 60 FPS
const cache = new Map<VisualVisionSurfaceId, VisualVisionTextureSet>();

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = TEX_SIZE;
  c.height = TEX_SIZE;
  const ctx = c.getContext('2d');
  if (
    !ctx ||
    typeof ctx.beginPath !== 'function' ||
    typeof ctx.arc !== 'function' ||
    typeof ctx.ellipse !== 'function' ||
    typeof ctx.createRadialGradient !== 'function'
  ) {
    return null;
  }
  return [c, ctx];
}

function finishTexture(canvas: HTMLCanvasElement, isColor: boolean, repeat = 2): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 2; // Mobile-safe crisp grazing sharpness
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function drawScales(ctxB: CanvasRenderingContext2D, ctxR: CanvasRenderingContext2D, ctxC: CanvasRenderingContext2D) {
  ctxB.fillStyle = '#404040';
  ctxB.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctxR.fillStyle = '#999999';
  ctxR.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctxC.fillStyle = '#dcdcdc';
  ctxC.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

  const rand = seededRand(101);
  const cols = 8;
  const rows = 8;
  const cw = TEX_SIZE / cols;
  const rh = TEX_SIZE / rows;
  for (let row = -1; row <= rows; row++) {
    for (let col = -1; col <= cols; col++) {
      const cx = col * cw + (row % 2 === 0 ? 0 : cw * 0.5);
      const cy = row * rh;
      const shade = 0.85 + rand() * 0.3;

      // Height / bump mound
      const grad = ctxB.createRadialGradient(cx, cy - rh * 0.12, 1, cx, cy, cw * 0.62);
      grad.addColorStop(0, '#f4f4f4');
      grad.addColorStop(0.7, '#9c9c9c');
      grad.addColorStop(1, '#262626');
      ctxB.fillStyle = grad;
      ctxB.beginPath();
      ctxB.arc(cx, cy, cw * 0.58, 0, Math.PI * 2);
      ctxB.fill();

      // Specular sheen center (lower roughness value = shinier scale crown)
      const rGrad = ctxR.createRadialGradient(cx, cy - rh * 0.1, 1, cx, cy, cw * 0.56);
      rGrad.addColorStop(0, '#444444');
      rGrad.addColorStop(0.65, '#8a8a8a');
      rGrad.addColorStop(1, '#d8d8d8');
      ctxR.fillStyle = rGrad;
      ctxR.beginPath();
      ctxR.arc(cx, cy, cw * 0.56, 0, Math.PI * 2);
      ctxR.fill();

      // Subtle color darkening around scale seams
      ctxC.strokeStyle = 'rgba(20,20,20,0.34)';
      ctxC.lineWidth = 1.4;
      ctxC.fillStyle = `rgb(${Math.round(215 * shade)}, ${Math.round(215 * shade)}, ${Math.round(220 * shade)})`;
      ctxC.beginPath();
      ctxC.arc(cx, cy, cw * 0.52, 0, Math.PI);
      ctxC.fill();
      ctxC.stroke();
    }
  }
}

function drawStoneRune(ctxB: CanvasRenderingContext2D, ctxR: CanvasRenderingContext2D, ctxC: CanvasRenderingContext2D) {
  const rand = seededRand(202);
  ctxB.fillStyle = '#909090';
  ctxB.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctxR.fillStyle = '#c8c8c8';
  ctxR.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctxC.fillStyle = '#dcdcdc';
  ctxC.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

  // Carved stone masonry courses
  ctxB.strokeStyle = '#242424';
  ctxB.lineWidth = 3;
  ctxC.strokeStyle = 'rgba(25,25,30,0.45)';
  ctxC.lineWidth = 2.5;
  for (let y = 0; y < TEX_SIZE; y += 32) {
    ctxB.beginPath();
    ctxB.moveTo(0, y);
    ctxB.lineTo(TEX_SIZE, y);
    ctxB.stroke();
    ctxC.beginPath();
    ctxC.moveTo(0, y);
    ctxC.lineTo(TEX_SIZE, y);
    ctxC.stroke();
    const offset = (y / 32) % 2 === 0 ? 0 : 32;
    for (let x = offset; x < TEX_SIZE; x += 64) {
      ctxB.beginPath();
      ctxB.moveTo(x, y);
      ctxB.lineTo(x, y + 32);
      ctxB.stroke();
      ctxC.beginPath();
      ctxC.moveTo(x, y);
      ctxC.lineTo(x, y + 32);
      ctxC.stroke();
    }
  }

  // Pitting & hairline cracks
  for (let i = 0; i < 65; i++) {
    const px = rand() * TEX_SIZE;
    const py = rand() * TEX_SIZE;
    const v = 90 + Math.floor(rand() * 90);
    ctxB.fillStyle = `rgb(${v},${v},${v})`;
    ctxB.fillRect(px, py, 2 + rand() * 3, 2 + rand() * 3);
    ctxC.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.12)';
    ctxC.fillRect(px, py, 3, 2);
  }

  // Etched rune glyphs
  ctxB.strokeStyle = '#ececec';
  ctxB.lineWidth = 1.6;
  ctxR.strokeStyle = '#383838';
  ctxR.lineWidth = 2;
  const runeCoords = [
    [32, 16],
    [96, 48],
    [32, 80],
    [96, 112],
  ];
  for (const [rx, ry] of runeCoords) {
    ctxB.beginPath();
    ctxB.moveTo(rx, ry - 9);
    ctxB.lineTo(rx, ry + 9);
    ctxB.moveTo(rx - 5, ry - 3);
    ctxB.lineTo(rx, ry - 9);
    ctxB.lineTo(rx + 5, ry - 2);
    ctxB.moveTo(rx - 4, ry + 4);
    ctxB.lineTo(rx + 4, ry - 1);
    ctxB.stroke();

    ctxR.beginPath();
    ctxR.moveTo(rx, ry - 9);
    ctxR.lineTo(rx, ry + 9);
    ctxR.stroke();
  }
}

function drawIceFrost(ctxB: CanvasRenderingContext2D, ctxR: CanvasRenderingContext2D, ctxC: CanvasRenderingContext2D) {
  const rand = seededRand(303);
  ctxB.fillStyle = '#a8a8a8';
  ctxB.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctxR.fillStyle = '#404040'; // Glossy glacial ice base
  ctxR.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctxC.fillStyle = '#eefaff';
  ctxC.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

  // Crystalline angular facet planes
  for (let i = 0; i < 18; i++) {
    const x = rand() * TEX_SIZE;
    const y = rand() * TEX_SIZE;
    const s = 16 + rand() * 34;
    const bVal = 120 + Math.floor(rand() * 115);
    const rVal = 24 + Math.floor(rand() * 90);
    ctxB.fillStyle = `rgba(${bVal},${bVal},${bVal},0.55)`;
    ctxR.fillStyle = `rgba(${rVal},${rVal},${rVal},0.55)`;
    ctxC.fillStyle = rand() > 0.45 ? 'rgba(186,230,253,0.34)' : 'rgba(255,255,255,0.45)';
    ctxB.beginPath();
    ctxR.beginPath();
    ctxC.beginPath();
    ctxB.moveTo(x, y);
    ctxR.moveTo(x, y);
    ctxC.moveTo(x, y);
    const p1x = x + (rand() - 0.5) * s * 1.4;
    const p1y = y + (rand() - 0.5) * s * 1.4;
    const p2x = x + (rand() - 0.5) * s * 1.4;
    const p2y = y + (rand() - 0.5) * s * 1.4;
    ctxB.lineTo(p1x, p1y);
    ctxB.lineTo(p2x, p2y);
    ctxR.lineTo(p1x, p1y);
    ctxR.lineTo(p2x, p2y);
    ctxC.lineTo(p1x, p1y);
    ctxC.lineTo(p2x, p2y);
    ctxB.closePath();
    ctxR.closePath();
    ctxC.closePath();
    ctxB.fill();
    ctxR.fill();
    ctxC.fill();
  }

  // White frost fractures
  ctxB.strokeStyle = '#ffffff';
  ctxB.lineWidth = 1.2;
  ctxC.strokeStyle = 'rgba(255,255,255,0.85)';
  ctxC.lineWidth = 1.2;
  for (let i = 0; i < 12; i++) {
    let fx = rand() * TEX_SIZE;
    let fy = rand() * TEX_SIZE;
    ctxB.beginPath();
    ctxC.beginPath();
    ctxB.moveTo(fx, fy);
    ctxC.moveTo(fx, fy);
    for (let s = 0; s < 4; s++) {
      fx += (rand() - 0.5) * 26;
      fy += (rand() - 0.5) * 26;
      ctxB.lineTo(fx, fy);
      ctxC.lineTo(fx, fy);
    }
    ctxB.stroke();
    ctxC.stroke();
  }
}

function drawMagmaVein(ctxB: CanvasRenderingContext2D, ctxR: CanvasRenderingContext2D, ctxC: CanvasRenderingContext2D) {
  const rand = seededRand(404);
  ctxB.fillStyle = '#c8c8c8';
  ctxB.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctxR.fillStyle = '#b4b4b4';
  ctxR.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctxC.fillStyle = '#cfcfcf';
  ctxC.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

  // Basalt plate cracks with hot glossy magma troughs
  for (let i = 0; i < 14; i++) {
    let mx = rand() * TEX_SIZE;
    let my = rand() * TEX_SIZE;
    ctxB.strokeStyle = '#1d1d1d';
    ctxB.lineWidth = 2.6;
    ctxR.strokeStyle = '#242424';
    ctxR.lineWidth = 3.2;
    ctxC.strokeStyle = 'rgba(255,140,40,0.68)';
    ctxC.lineWidth = 2.2;
    ctxB.beginPath();
    ctxR.beginPath();
    ctxC.beginPath();
    ctxB.moveTo(mx, my);
    ctxR.moveTo(mx, my);
    ctxC.moveTo(mx, my);
    for (let s = 0; s < 5; s++) {
      mx += (rand() - 0.5) * 32;
      my += (rand() - 0.5) * 32;
      ctxB.lineTo(mx, my);
      ctxR.lineTo(mx, my);
      ctxC.lineTo(mx, my);
    }
    ctxB.stroke();
    ctxR.stroke();
    ctxC.stroke();
  }
}

function drawFabricWeave(ctxB: CanvasRenderingContext2D, ctxR: CanvasRenderingContext2D, ctxC: CanvasRenderingContext2D) {
  ctxB.fillStyle = '#7c7c7c';
  ctxB.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctxR.fillStyle = '#dedede';
  ctxR.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctxC.fillStyle = '#e6e6e6';
  ctxC.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

  for (let y = 0; y < TEX_SIZE; y += 6) {
    for (let x = 0; x < TEX_SIZE; x += 6) {
      const over = ((x + y) / 6) % 2 === 0;
      ctxB.fillStyle = over ? '#cfcfcf' : '#595959';
      ctxB.fillRect(x, y, 5, 2.5);
      ctxC.fillStyle = over ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)';
      ctxC.fillRect(x, y, 5, 3);
    }
  }
}

function drawBoneCarved(ctxB: CanvasRenderingContext2D, ctxR: CanvasRenderingContext2D, ctxC: CanvasRenderingContext2D) {
  const rand = seededRand(606);
  ctxB.fillStyle = '#a0a0a0';
  ctxB.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctxR.fillStyle = '#9c9c9c';
  ctxR.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctxC.fillStyle = '#f2ede0';
  ctxC.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

  for (let i = 0; i < 42; i++) {
    const x = rand() * TEX_SIZE;
    ctxB.strokeStyle = rand() > 0.5 ? '#c6c6c6' : '#6e6e6e';
    ctxB.lineWidth = 1;
    ctxB.beginPath();
    ctxB.moveTo(x, 0);
    ctxB.lineTo(x + (rand() - 0.5) * 6, TEX_SIZE);
    ctxB.stroke();

    ctxC.strokeStyle = 'rgba(90,72,48,0.18)';
    ctxC.beginPath();
    ctxC.moveTo(x, 0);
    ctxC.lineTo(x + (rand() - 0.5) * 4, TEX_SIZE);
    ctxC.stroke();
  }
}

function drawHieroglyph(ctxB: CanvasRenderingContext2D, ctxR: CanvasRenderingContext2D, ctxC: CanvasRenderingContext2D) {
  ctxB.fillStyle = '#a8a8a8';
  ctxB.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctxR.fillStyle = '#cfcfcf';
  ctxR.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctxC.fillStyle = '#ead9b7';
  ctxC.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

  // Horizontal frieze bands
  ctxB.strokeStyle = '#333333';
  ctxB.lineWidth = 2;
  ctxC.strokeStyle = 'rgba(90,62,28,0.4)';
  ctxC.lineWidth = 2;
  for (let y = 16; y < TEX_SIZE; y += 32) {
    ctxB.beginPath();
    ctxB.moveTo(0, y);
    ctxB.lineTo(TEX_SIZE, y);
    ctxB.stroke();
    ctxC.beginPath();
    ctxC.moveTo(0, y);
    ctxC.lineTo(TEX_SIZE, y);
    ctxC.stroke();
  }
  // Stylized carved eye/sun motifs
  for (let y = 32; y < TEX_SIZE; y += 64) {
    for (let x = 24; x < TEX_SIZE; x += 48) {
      ctxB.beginPath();
      ctxB.ellipse(x, y, 8, 4.5, 0, 0, Math.PI * 2);
      ctxB.stroke();
      ctxC.beginPath();
      ctxC.ellipse(x, y, 8, 4.5, 0, 0, Math.PI * 2);
      ctxC.stroke();
      ctxB.beginPath();
      ctxB.arc(x, y, 2.2, 0, Math.PI * 2);
      ctxB.fillStyle = '#2a2a2a';
      ctxB.fill();
    }
  }
}

function drawWetCobble(ctxB: CanvasRenderingContext2D, ctxR: CanvasRenderingContext2D, ctxC: CanvasRenderingContext2D) {
  const rand = seededRand(808);
  ctxB.fillStyle = '#2e2e2e';
  ctxB.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctxR.fillStyle = '#222222'; // Wet mortar gleam
  ctxR.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctxC.fillStyle = '#c8d2dc';
  ctxC.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

  for (let y = 0; y < TEX_SIZE; y += 22) {
    const rowOff = ((y / 22) % 2) * 14;
    for (let x = -14; x < TEX_SIZE + 14; x += 28) {
      const rx = x + rowOff + (rand() - 0.5) * 3;
      const ry = y + 2;
      ctxB.fillStyle = '#c9c9c9';
      ctxB.fillRect(rx, ry, 24, 18);
      const rough = rand() > 0.65 ? '#363636' : '#8e8e8e';
      ctxR.fillStyle = rough;
      ctxR.fillRect(rx, ry, 24, 18);
      ctxC.fillStyle = rand() > 0.6 ? 'rgba(180,210,235,0.28)' : 'rgba(20,25,32,0.16)';
      ctxC.fillRect(rx, ry, 24, 18);
    }
  }
}

export function getVisualVisionTextureSet(surface: VisualVisionSurfaceId): VisualVisionTextureSet | null {
  const existing = cache.get(surface);
  if (existing) return existing;

  const b = makeCanvas();
  const r = makeCanvas();
  const c = makeCanvas();
  if (!b || !r || !c) return null;

  switch (surface) {
    case 'scale':
      drawScales(b[1], r[1], c[1]);
      break;
    case 'stone_rune':
      drawStoneRune(b[1], r[1], c[1]);
      break;
    case 'hieroglyph':
      drawHieroglyph(b[1], r[1], c[1]);
      break;
    case 'ice_frost':
      drawIceFrost(b[1], r[1], c[1]);
      break;
    case 'magma_vein':
      drawMagmaVein(b[1], r[1], c[1]);
      break;
    case 'fabric_weave':
      drawFabricWeave(b[1], r[1], c[1]);
      break;
    case 'bone_carved':
      drawBoneCarved(b[1], r[1], c[1]);
      break;
    case 'wet_cobble':
      drawWetCobble(b[1], r[1], c[1]);
      break;
  }

  const repeat = surface === 'fabric_weave' ? 3 : 2;
  const set: VisualVisionTextureSet = {
    bumpMap: finishTexture(b[0], false, repeat),
    roughnessMap: finishTexture(r[0], false, repeat),
    colorDetailMap: finishTexture(c[0], true, repeat),
  };
  cache.set(surface, set);
  return set;
}

/**
 * Enhances an existing MeshStandardMaterial with procedural bump + roughness variation
 * (preserving existing albedo color, emissive, metalness, and custom shaders).
 */
export function applyVisualVisionSurfaceToMat(
  mat: THREE.MeshStandardMaterial,
  surface: VisualVisionSurfaceId,
  bumpScale = 0.045
): void {
  if (mat.userData?.vvSurfaceApplied) return;
  const set = getVisualVisionTextureSet(surface);
  if (!set) return;
  if (!mat.bumpMap) {
    mat.bumpMap = set.bumpMap;
    mat.bumpScale = bumpScale;
  }
  if (!mat.roughnessMap) {
    mat.roughnessMap = set.roughnessMap;
  }
  mat.userData = { ...mat.userData, vvSurfaceApplied: surface };
  mat.needsUpdate = true;
}

export function disposeVisualVisionTextures(): void {
  for (const set of cache.values()) {
    set.bumpMap.dispose();
    set.roughnessMap.dispose();
    set.colorDetailMap.dispose();
  }
  cache.clear();
}
