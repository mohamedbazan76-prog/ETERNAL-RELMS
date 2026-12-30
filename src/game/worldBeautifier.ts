import * as THREE from 'three';
import type { GraphicsQuality } from '../shared/gameData';
import { WorldScenicExpansion } from './worldScenicExpansion';

/**
 * Pure visual beautification helpers for Eldoria & Egypt (Part b).
 * Strictly additive: zero collision, layout, coordinate, spawn, NPC, or gameplay edits.
 * Zero per-frame GC allocations, safe for mobile and software WebGL fallback.
 */

export interface EgyptMaterialPack {
  stoneMap: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  trimMap: THREE.CanvasTexture;
  duneMap: THREE.CanvasTexture;
  duneBump: THREE.CanvasTexture;
  pyramidMap: THREE.CanvasTexture;
  awningRedMap: THREE.CanvasTexture;
  awningBlueMap: THREE.CanvasTexture;
  awningGoldMap: THREE.CanvasTexture;
  carpetMap: THREE.CanvasTexture;
  hieroMap: THREE.CanvasTexture;
  hieroBump: THREE.CanvasTexture;
  foamMap: THREE.CanvasTexture;
  lanternPoolMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface LanternPoolEntry {
  x: number;
  y: number;
  z: number;
  radius: number;
}

// Reusable scratch objects for zero-GC updates
const _ambDummy = new THREE.Object3D();
const _ambColor = new THREE.Color();

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas2D(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function configureRepeatTex(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  isColor: boolean,
  rx = 1,
  ry = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, Math.min(8, maxAniso));
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates crisp procedural PBR CanvasTextures for Egypt architecture, dunes,
 * woven bazaar awnings, carved hieroglyphs, Nile foam, and warm lantern ground pools.
 */
export function createEgyptMaterialPack(maxAniso: number): EgyptMaterialPack {
  const created: THREE.Texture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    created.push(t);
    return t;
  };

  // 1. Carved limestone / sandstone ashlar masonry (albedo + bump)
  const [stC, stCtx] = makeCanvas2D(256, 256);
  const [stB, stBtx] = makeCanvas2D(256, 256);
  if (stCtx && stBtx) {
    const r = seededRand(44109);
    stCtx.fillStyle = '#d7b77e';
    stCtx.fillRect(0, 0, 256, 256);
    stBtx.fillStyle = '#b4b4b4';
    stBtx.fillRect(0, 0, 256, 256);
    const rows = 8;
    const rh = 256 / rows;
    for (let row = 0; row < rows; row++) {
      const y0 = row * rh;
      const cols = 4;
      const cw = 256 / cols;
      const offset = row % 2 === 0 ? 0 : cw * 0.5;
      for (let col = -1; col <= cols; col++) {
        const x0 = col * cw + offset;
        const delta = Math.floor((r() - 0.5) * 26);
        const rr = Math.min(255, Math.max(0, 218 + delta));
        const gg = Math.min(255, Math.max(0, 184 + Math.round(delta * 0.85)));
        const bb = Math.min(255, Math.max(0, 126 + Math.round(delta * 0.65)));
        stCtx.fillStyle = `rgb(${rr},${gg},${bb})`;
        stCtx.fillRect(x0 + 2, y0 + 2, cw - 4, rh - 4);
        // Subtle sunlit top lip on each sandstone block
        stCtx.fillStyle = 'rgba(255, 244, 212, 0.22)';
        stCtx.fillRect(x0 + 2, y0 + 2, cw - 4, 3);
        stCtx.fillStyle = 'rgba(92, 62, 26, 0.2)';
        stCtx.fillRect(x0 + 2, y0 + rh - 4, cw - 4, 2);
        // Mortar recessed in bump
        stBtx.fillStyle = `rgb(${150 + delta},${150 + delta},${150 + delta})`;
        stBtx.fillRect(x0 + 2, y0 + 2, cw - 4, rh - 4);
        stBtx.strokeStyle = '#3d3d3d';
        stBtx.lineWidth = 3;
        stBtx.strokeRect(x0 + 1, y0 + 1, cw - 2, rh - 2);
      }
    }
    // Fine desert wind-worn grain & pitting
    for (let i = 0; i < 650; i++) {
      const px = r() * 256;
      const py = r() * 256;
      const warm = r() > 0.5;
      stCtx.fillStyle = warm ? 'rgba(250, 232, 188, 0.14)' : 'rgba(116, 82, 38, 0.14)';
      stCtx.fillRect(px, py, 2 + r() * 3, 2);
      stBtx.fillStyle = warm ? 'rgba(210,210,210,0.2)' : 'rgba(72,72,72,0.22)';
      stBtx.fillRect(px, py, 2, 2);
    }
  }
  const stoneMap = track(configureRepeatTex(stC, maxAniso, true, 1.5, 1.5));
  const stoneBump = track(configureRepeatTex(stB, maxAniso, false, 1.5, 1.5));

  // 2. Darker carved sandstone cornice / frieze trim
  const [trC, trCtx] = makeCanvas2D(256, 128);
  if (trCtx) {
    const r = seededRand(88211);
    trCtx.fillStyle = '#9c7842';
    trCtx.fillRect(0, 0, 256, 128);
    // Cavetto lotus stripes
    for (let i = 0; i < 16; i++) {
      const x = i * 16;
      trCtx.fillStyle = i % 2 === 0 ? 'rgba(245, 208, 122, 0.25)' : 'rgba(54, 34, 12, 0.28)';
      trCtx.fillRect(x + 2, 8, 12, 42);
      trCtx.fillStyle = i % 3 === 0 ? 'rgba(29, 78, 216, 0.32)' : 'rgba(217, 119, 6, 0.28)';
      trCtx.fillRect(x + 3, 76, 10, 32);
    }
    trCtx.fillStyle = '#6f5126';
    trCtx.fillRect(0, 56, 256, 10);
    for (let i = 0; i < 240; i++) {
      trCtx.fillStyle = r() > 0.5 ? 'rgba(255,235,190,0.1)' : 'rgba(40,26,10,0.16)';
      trCtx.fillRect(r() * 256, r() * 128, 3, 2);
    }
  }
  const trimMap = track(configureRepeatTex(trC, maxAniso, true, 2, 1));

  // 3. Wind-rippled desert sand dunes (albedo + bump)
  const [dnC, dnCtx] = makeCanvas2D(256, 256);
  const [dnB, dnBtx] = makeCanvas2D(256, 256);
  if (dnCtx && dnBtx) {
    const r = seededRand(55901);
    dnCtx.fillStyle = '#e1bc74';
    dnCtx.fillRect(0, 0, 256, 256);
    dnBtx.fillStyle = '#808080';
    dnBtx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y++) {
      const wave = Math.sin((y / 256) * Math.PI * 16) * 0.5 + 0.5;
      const lum = Math.round(wave * 24 - 12);
      dnCtx.fillStyle = `rgb(${224 + lum},${186 + Math.round(lum * 0.85)},${112 + Math.round(lum * 0.6)})`;
      dnCtx.fillRect(0, y, 256, 1);
      const bv = Math.round(100 + wave * 64);
      dnBtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      dnBtx.fillRect(0, y, 256, 1);
    }
    // Slight diagonal wind ripples
    for (let i = 0; i < 42; i++) {
      const y0 = r() * 256;
      dnCtx.strokeStyle = 'rgba(255, 240, 200, 0.22)';
      dnCtx.lineWidth = 2;
      dnCtx.beginPath();
      dnCtx.moveTo(0, y0);
      dnCtx.bezierCurveTo(85, y0 + 8, 170, y0 - 8, 256, y0);
      dnCtx.stroke();
    }
    // Sunlit quartz sand sparkle specks
    for (let i = 0; i < 800; i++) {
      const px = r() * 256;
      const py = r() * 256;
      dnCtx.fillStyle = r() > 0.4 ? 'rgba(255,248,224,0.22)' : 'rgba(155,112,56,0.16)';
      dnCtx.fillRect(px, py, 2, 1.5);
    }
  }
  const duneMap = track(configureRepeatTex(dnC, maxAniso, true, 2, 2));
  const duneBump = track(configureRepeatTex(dnB, maxAniso, false, 2, 2));

  // 4. Stepped golden limestone blocks for the Great Pyramids
  const [pyC, pyCtx] = makeCanvas2D(256, 256);
  if (pyCtx) {
    const r = seededRand(61231);
    pyCtx.fillStyle = '#d9b26a';
    pyCtx.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 16; row++) {
      const y = row * 16;
      const tint = Math.round((r() - 0.5) * 20);
      pyCtx.fillStyle = `rgb(${216 + tint},${178 + Math.round(tint * 0.85)},${106 + Math.round(tint * 0.7)})`;
      pyCtx.fillRect(0, y, 256, 14);
      pyCtx.fillStyle = 'rgba(84, 58, 24, 0.28)';
      pyCtx.fillRect(0, y + 14, 256, 2);
      const off = (row % 2) * 16;
      for (let x = off; x < 256; x += 32) {
        pyCtx.fillStyle = 'rgba(92, 62, 26, 0.2)';
        pyCtx.fillRect(x, y, 2, 14);
      }
    }
  }
  const pyramidMap = track(configureRepeatTex(pyC, maxAniso, true, 3, 4));

  // 5. Woven striped bazaar fabric awnings
  const makeAwning = (c1: string, c2: string, trim: string, seed: number) => {
    const [ac, actx] = makeCanvas2D(128, 128);
    if (actx) {
      const r = seededRand(seed);
      const stripe = 16;
      for (let x = 0; x < 128; x += stripe) {
        actx.fillStyle = (x / stripe) % 2 === 0 ? c1 : c2;
        actx.fillRect(x, 0, stripe, 128);
      }
      // Woven linen cross-thread shading
      for (let y = 0; y < 128; y += 4) {
        actx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.09)';
        actx.fillRect(0, y, 128, 2);
      }
      // Gold stitched hem
      actx.fillStyle = trim;
      actx.fillRect(0, 0, 128, 8);
      actx.fillRect(0, 120, 128, 8);
      for (let i = 0; i < 140; i++) {
        actx.fillStyle = 'rgba(255,245,220,0.07)';
        actx.fillRect(r() * 128, r() * 128, 2, 2);
      }
    }
    return track(configureRepeatTex(ac, maxAniso, true, 1, 1));
  };
  const awningRedMap = makeAwning('#b91c1c', '#fef3c7', '#d97706', 1101);
  const awningBlueMap = makeAwning('#0369a1', '#e0f2fe', '#f59e0b', 2202);
  const awningGoldMap = makeAwning('#d97706', '#fef9c3', '#991b1b', 3303);

  // 6. Woven Kilim Bazaar Carpet (geometric diamond border in crimson, saffron & lapis)
  const [cpC, cpCtx] = makeCanvas2D(128, 128);
  if (cpCtx) {
    cpCtx.fillStyle = '#8b1d1d';
    cpCtx.fillRect(0, 0, 128, 128);
    cpCtx.strokeStyle = '#f59e0b';
    cpCtx.lineWidth = 6;
    cpCtx.strokeRect(7, 7, 114, 114);
    cpCtx.strokeStyle = '#1e3a8a';
    cpCtx.lineWidth = 5;
    cpCtx.strokeRect(15, 15, 98, 98);
    // Central medallion diamond
    cpCtx.fillStyle = '#d97706';
    cpCtx.beginPath();
    cpCtx.moveTo(64, 28);
    cpCtx.lineTo(96, 64);
    cpCtx.lineTo(64, 100);
    cpCtx.lineTo(32, 64);
    cpCtx.closePath();
    cpCtx.fill();
    cpCtx.fillStyle = '#1d4ed8';
    cpCtx.beginPath();
    cpCtx.moveTo(64, 42);
    cpCtx.lineTo(82, 64);
    cpCtx.lineTo(64, 86);
    cpCtx.lineTo(46, 64);
    cpCtx.closePath();
    cpCtx.fill();
    cpCtx.fillStyle = '#fde68a';
    cpCtx.fillRect(58, 58, 12, 12);
    for (let y = 0; y < 128; y += 3) {
      cpCtx.fillStyle = 'rgba(0,0,0,0.08)';
      cpCtx.fillRect(0, y, 128, 1);
    }
  }
  const carpetMap = track(configureRepeatTex(cpC, maxAniso, true, 1, 1));

  // 7. Rich Carved Hieroglyph Relief Wall (albedo + bump)
  const [hC, hCtx] = makeCanvas2D(512, 128);
  const [hB, hBtx] = makeCanvas2D(512, 128);
  if (hCtx && hBtx) {
    hCtx.fillStyle = '#c8a15e';
    hCtx.fillRect(0, 0, 512, 128);
    hBtx.fillStyle = '#a8a8a8';
    hBtx.fillRect(0, 0, 512, 128);
    // Carved stone panel seams
    hCtx.strokeStyle = '#7c5326';
    hCtx.lineWidth = 4;
    hCtx.strokeRect(4, 4, 504, 120);
    // Lapis & turquoise painted frieze bands
    hCtx.fillStyle = '#1d4ed8';
    hCtx.fillRect(8, 10, 496, 10);
    hCtx.fillRect(8, 108, 496, 10);
    hCtx.fillStyle = '#0891b2';
    for (let x = 12; x < 498; x += 24) {
      hCtx.fillRect(x, 12, 10, 6);
      hCtx.fillRect(x, 110, 10, 6);
    }
    hBtx.fillStyle = '#606060';
    hBtx.fillRect(8, 22, 496, 3);
    hBtx.fillRect(8, 103, 496, 3);
    // Detailed recessed glyphs: Sun disk, Ankh, Pillar, Eye-diamond
    for (let k = 0; k < 8; k++) {
      const gx = 32 + k * 62;
      // Cartouche divider
      hCtx.fillStyle = 'rgba(110, 72, 28, 0.35)';
      hCtx.fillRect(gx - 22, 28, 2, 72);
      // Ankh loop + arms
      hCtx.strokeStyle = '#f59e0b';
      hCtx.lineWidth = 3;
      hBtx.strokeStyle = '#424242';
      hBtx.lineWidth = 4;
      for (const ctx of [hCtx, hBtx]) {
        ctx.beginPath();
        ctx.arc(gx, 44, 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(gx, 54);
        ctx.lineTo(gx, 88);
        ctx.moveTo(gx - 12, 64);
        ctx.lineTo(gx + 12, 64);
        ctx.stroke();
      }
      // Sun disk & Djed pillar next to ankh
      hCtx.fillStyle = '#991b1b';
      hCtx.beginPath();
      hCtx.arc(gx + 26, 40, 6, 0, Math.PI * 2);
      hCtx.fill();
      hCtx.fillStyle = '#1e3a8a';
      hCtx.fillRect(gx + 21, 52, 10, 36);
      hCtx.fillStyle = '#fde68a';
      hCtx.fillRect(gx + 19, 55, 14, 4);
      hCtx.fillRect(gx + 19, 63, 14, 4);
      hBtx.fillStyle = '#484848';
      hBtx.fillRect(gx + 21, 52, 10, 36);
    }
  }
  const hieroMap = track(configureRepeatTex(hC, maxAniso, true, 1, 1));
  const hieroBump = track(configureRepeatTex(hB, maxAniso, false, 1, 1));

  // 8. Soft shoreline Nile foam strip
  const [fmC, fmCtx] = makeCanvas2D(256, 32);
  if (fmCtx) {
    fmCtx.clearRect(0, 0, 256, 32);
    const r = seededRand(77412);
    const grad = fmCtx.createLinearGradient(0, 0, 0, 32);
    grad.addColorStop(0.0, 'rgba(224, 247, 255, 0)');
    grad.addColorStop(0.4, 'rgba(224, 247, 255, 0.58)');
    grad.addColorStop(0.65, 'rgba(186, 230, 253, 0.35)');
    grad.addColorStop(1.0, 'rgba(125, 211, 252, 0)');
    fmCtx.fillStyle = grad;
    fmCtx.fillRect(0, 0, 256, 32);
    for (let i = 0; i < 60; i++) {
      fmCtx.fillStyle = 'rgba(255,255,255,0.45)';
      fmCtx.beginPath();
      fmCtx.ellipse(r() * 256, 12 + r() * 8, 4 + r() * 10, 1.5 + r() * 2.5, 0, 0, Math.PI * 2);
      fmCtx.fill();
    }
  }
  const foamMap = track(configureRepeatTex(fmC, maxAniso, true, 6, 1));

  // 9. Warm additive radial glow pool for town lanterns & Egypt braziers
  const [lpC, lpCtx] = makeCanvas2D(128, 128);
  if (lpCtx) {
    const grad = lpCtx.createRadialGradient(64, 64, 2, 64, 64, 64);
    grad.addColorStop(0.0, 'rgba(255, 206, 118, 0.72)');
    grad.addColorStop(0.32, 'rgba(255, 166, 72, 0.36)');
    grad.addColorStop(0.68, 'rgba(235, 120, 36, 0.11)');
    grad.addColorStop(1.0, 'rgba(200, 90, 20, 0)');
    lpCtx.fillStyle = grad;
    lpCtx.fillRect(0, 0, 128, 128);
  }
  const lanternPoolMap = track(new THREE.CanvasTexture(lpC));
  lanternPoolMap.colorSpace = THREE.SRGBColorSpace;
  lanternPoolMap.needsUpdate = true;

  return {
    stoneMap,
    stoneBump,
    trimMap,
    duneMap,
    duneBump,
    pyramidMap,
    awningRedMap,
    awningBlueMap,
    awningGoldMap,
    carpetMap,
    hieroMap,
    hieroBump,
    foamMap,
    lanternPoolMap,
    dispose: () => created.forEach((t) => t.dispose()),
  };
}

/**
 * Generates clean radial coordinates for Eldoria wildflower clusters avoiding roads & buildings.
 * Exposed for deterministic unit testing.
 */
export function getEldoriaWildflowerCoords(): { x: number; z: number; color: number; scale: number }[] {
  const out: { x: number; z: number; color: number; scale: number }[] = [];
  const palette = [0xfde047, 0xfb7185, 0xc084fc, 0xfef3c7, 0x38bdf8, 0xfbbf24];
  const r = seededRand(20261219);
  // Natural meadow pockets outside Eldoria's cobbled citadel walls (never bare plaza cobbles)
  const gardenCenters: [number, number, number][] = [
    [-30, -28, 3.2], [30, -28, 3.2], [-30, 28, 3.2], [30, 28, 3.2],
    [-38, -22, 3.8], [38, -22, 3.8], [-38, 22, 3.8], [38, 22, 3.8],
    [-32, -16, 4.5], [32, -16, 4.5], [-32, 16, 4.5], [32, 16, 4.5],
    [-16, -34, 4.8], [16, -34, 4.8], [-16, 34, 4.8], [16, 34, 4.8],
    [-40, -32, 5.0], [40, 32, 5.0], [-40, 32, 5.0], [40, -32, 5.0],
  ];
  for (const [cx, cz, rad] of gardenCenters) {
    const count = rad < 3 ? 4 : 6;
    for (let i = 0; i < count; i++) {
      const a = r() * Math.PI * 2;
      const d = 0.6 + r() * rad;
      const x = cx + Math.cos(a) * d;
      const z = cz + Math.sin(a) * d;
      // Keep main cardinal roads (|x|<4 or |z|<4) clear
      if (Math.abs(x) < 4.2 || Math.abs(z) < 4.2) continue;
      out.push({
        x,
        z,
        color: palette[Math.floor(r() * palette.length)],
        scale: 0.72 + r() * 0.62,
      });
    }
  }
  return out;
}

/**
 * Coordinates for Egypt's decorative Nile papyrus reed clusters & floating lotus blooms.
 * Kept strictly along the river banks (z = -553.5 and z = -538.5) away from bridge decks & Pharos.
 */
export function getNileBankReedCoords(): { x: number; z: number; scale: number }[] {
  const out: { x: number; z: number; scale: number }[] = [];
  const r = seededRand(99317);
  for (let x = 22; x <= 268; x += 7.5) {
    // Skip West Bridge (x~37), Pharos Lighthouse (x~96), and East Bridge (x~249)
    if (Math.abs(x - 37) < 8 || Math.abs(x - 96) < 7 || Math.abs(x - 249) < 8) continue;
    if (r() > 0.25) {
      out.push({ x: x + (r() - 0.5) * 2.4, z: -553.2 + (r() - 0.5) * 0.8, scale: 0.85 + r() * 0.55 });
    }
    if (r() > 0.22) {
      out.push({ x: x + (r() - 0.5) * 2.4, z: -538.6 + (r() - 0.5) * 0.8, scale: 0.8 + r() * 0.55 });
    }
  }
  return out;
}

/**
 * Populates Eldoria's additive instanced beautification props (wildflowers, lotus reeds,
 * decorative pennants) parented cleanly to `targetGroup` for automatic chunk culling.
 */
export function populateEldoriaBeautification(
  targetGroup: THREE.Group,
  quality: GraphicsQuality,
  disposableGeos: THREE.BufferGeometry[],
  disposableMats: THREE.Material[]
): void {
  const flowers = getEldoriaWildflowerCoords();
  const limit = quality === 'low' ? Math.floor(flowers.length * 0.45) : flowers.length;
  if (limit > 0) {
    const stemGeo = new THREE.CylinderGeometry(0.025, 0.03, 0.26, 4);
    stemGeo.translate(0, 0.13, 0);
    const blossomGeo = new THREE.DodecahedronGeometry(0.11, 0);
    blossomGeo.scale(1.15, 0.55, 1.15);
    blossomGeo.translate(0, 0.27, 0);
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x3b6e38, roughness: 0.88, metalness: 0.02 });
    const petalMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65, metalness: 0.04 });
    disposableGeos.push(stemGeo, blossomGeo);
    disposableMats.push(stemMat, petalMat);

    const stemInst = new THREE.InstancedMesh(stemGeo, stemMat, limit);
    const petalInst = new THREE.InstancedMesh(blossomGeo, petalMat, limit);
    for (let i = 0; i < limit; i++) {
      const fl = flowers[i];
      _ambDummy.position.set(fl.x, 0, fl.z);
      _ambDummy.rotation.set(0, i * 1.17, 0);
      _ambDummy.scale.setScalar(fl.scale);
      _ambDummy.updateMatrix();
      stemInst.setMatrixAt(i, _ambDummy.matrix);
      petalInst.setMatrixAt(i, _ambDummy.matrix);
      _ambColor.setHex(fl.color);
      petalInst.setColorAt(i, _ambColor);
    }
    stemInst.instanceMatrix.needsUpdate = true;
    petalInst.instanceMatrix.needsUpdate = true;
    if (petalInst.instanceColor) petalInst.instanceColor.needsUpdate = true;
    stemInst.computeBoundingSphere();
    petalInst.computeBoundingSphere();
    targetGroup.add(stemInst, petalInst);
  }

  // Soft decorative lotus pads resting on Eldoria's central fountain basin corners (zero collision)
  const padGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.03, 7);
  const padMat = new THREE.MeshStandardMaterial({ color: 0x2f855a, roughness: 0.72, metalness: 0.02 });
  disposableGeos.push(padGeo);
  disposableMats.push(padMat);
  const padAngles = [0.3, 1.35, 2.4, 3.6, 4.75, 5.65];
  const padInst = new THREE.InstancedMesh(padGeo, padMat, padAngles.length);
  for (let i = 0; i < padAngles.length; i++) {
    const a = padAngles[i];
    const rad = 1.68 + (i % 2) * 0.22;
    _ambDummy.position.set(Math.cos(a) * rad, 0.44, Math.sin(a) * rad);
    _ambDummy.rotation.set(0, a, 0);
    _ambDummy.scale.setScalar(0.85 + (i % 3) * 0.15);
    _ambDummy.updateMatrix();
    padInst.setMatrixAt(i, _ambDummy.matrix);
  }
  padInst.instanceMatrix.needsUpdate = true;
  padInst.computeBoundingSphere();
  targetGroup.add(padInst);
}

/**
 * Populates Egypt's additive instanced beautification props (kilim bazaar carpets,
 * Nile papyrus reeds, animated shoreline foam, terracotta amphora jars, and
 * gilded temple braziers feeding the single shared flame instanced pool).
 */
export function populateEgyptBeautification(
  egyptNorthGroup: THREE.Group,
  egyptPack: EgyptMaterialPack,
  goldMat: THREE.Material,
  darkTrimMat: THREE.Material,
  quality: GraphicsQuality,
  flameEntries: { x: number; y: number; z: number; scale: number }[],
  lanternPools: LanternPoolEntry[],
  registerAnimProp: (obj: THREE.Object3D) => void,
  disposableGeos: THREE.BufferGeometry[],
  disposableMats: THREE.Material[]
): void {
  // 1. Woven Kilim Carpets laid cleanly under the 12 bazaar stalls (1 single draw call!)
  const rugCoords: [number, number][] = [
    [154, -460], [162, -460], [182, -460], [190, -460],
    [154, -452], [162, -452], [182, -452], [190, -452],
    [154, -444], [162, -444], [182, -444], [190, -444],
  ];
  const rugGeo = new THREE.PlaneGeometry(5.6, 3.8);
  rugGeo.rotateX(-Math.PI / 2);
  const rugMat = new THREE.MeshStandardMaterial({
    map: egyptPack.carpetMap,
    roughness: 0.92,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  disposableGeos.push(rugGeo);
  disposableMats.push(rugMat);
  const rugInst = new THREE.InstancedMesh(rugGeo, rugMat, rugCoords.length);
  for (let i = 0; i < rugCoords.length; i++) {
    _ambDummy.position.set(rugCoords[i][0], 0.035, rugCoords[i][1]);
    _ambDummy.rotation.set(0, 0, 0);
    _ambDummy.scale.set(1, 1, 1);
    _ambDummy.updateMatrix();
    rugInst.setMatrixAt(i, _ambDummy.matrix);
  }
  rugInst.instanceMatrix.needsUpdate = true;
  rugInst.computeBoundingSphere();
  egyptNorthGroup.add(rugInst);

  // 2. Decorative Terracotta Amphora Jars beside Bazaar Stalls & Temple Forecourts (1 draw call)
  const jarProfile = [
    new THREE.Vector2(0.14, 0.0),
    new THREE.Vector2(0.28, 0.18),
    new THREE.Vector2(0.32, 0.42),
    new THREE.Vector2(0.16, 0.68),
    new THREE.Vector2(0.22, 0.8),
  ];
  const jarGeo = new THREE.LatheGeometry(jarProfile, quality === 'low' ? 7 : 10);
  const jarMat = new THREE.MeshStandardMaterial({ color: 0xb46238, roughness: 0.78, metalness: 0.05 });
  disposableGeos.push(jarGeo);
  disposableMats.push(jarMat);
  const jarSpots: [number, number, number][] = [
    [151.4, -459.4, 0.95], [156.6, -458.8, 0.8], [164.6, -459.2, 1.05],
    [179.4, -459.4, 0.9], [184.6, -459.0, 1.1], [192.6, -459.4, 0.85],
    [151.4, -451.4, 1.0], [164.6, -451.2, 0.82], [179.4, -451.4, 0.95],
    [192.6, -451.2, 0.88], [151.4, -443.2, 0.9], [184.6, -443.4, 1.05],
    [126.5, -488.5, 1.15], [147.5, -488.5, 1.15],
  ];
  const jarInst = new THREE.InstancedMesh(jarGeo, jarMat, jarSpots.length);
  for (let i = 0; i < jarSpots.length; i++) {
    const [jx, jz, sc] = jarSpots[i];
    _ambDummy.position.set(jx, 0, jz);
    _ambDummy.rotation.set(0, i * 0.7, 0);
    _ambDummy.scale.setScalar(sc);
    _ambDummy.updateMatrix();
    jarInst.setMatrixAt(i, _ambDummy.matrix);
  }
  jarInst.instanceMatrix.needsUpdate = true;
  jarInst.computeBoundingSphere();
  egyptNorthGroup.add(jarInst);

  // 3. Nile Riverbank Papyrus Reeds & Animated Shoreline Foam Strips
  const reeds = getNileBankReedCoords();
  const reedLimit = quality === 'low' ? Math.floor(reeds.length * 0.55) : reeds.length;
  if (reedLimit > 0) {
    const stalkGeo = new THREE.CylinderGeometry(0.035, 0.055, 1.35, 4);
    stalkGeo.translate(0, 0.675, 0);
    const plumeGeo = new THREE.ConeGeometry(0.16, 0.42, 5);
    plumeGeo.translate(0, 1.38, 0);
    const stalkMat = new THREE.MeshStandardMaterial({ color: 0x3b7a48, roughness: 0.86, metalness: 0.02 });
    const plumeMat = new THREE.MeshStandardMaterial({ color: 0xb79b5b, roughness: 0.9, metalness: 0.02 });
    disposableGeos.push(stalkGeo, plumeGeo);
    disposableMats.push(stalkMat, plumeMat);
    const stalkInst = new THREE.InstancedMesh(stalkGeo, stalkMat, reedLimit * 2);
    const plumeInst = new THREE.InstancedMesh(plumeGeo, plumeMat, reedLimit * 2);
    for (let i = 0; i < reedLimit; i++) {
      const rd = reeds[i];
      for (let s = 0; s < 2; s++) {
        const idx = i * 2 + s;
        _ambDummy.position.set(rd.x + (s === 0 ? -0.22 : 0.24), -0.08, rd.z + (s === 0 ? 0.14 : -0.16));
        _ambDummy.rotation.set((s - 0.5) * 0.12, i * 1.3 + s, (s - 0.5) * 0.14);
        _ambDummy.scale.setScalar(rd.scale * (s === 0 ? 1.0 : 0.82));
        _ambDummy.updateMatrix();
        stalkInst.setMatrixAt(idx, _ambDummy.matrix);
        plumeInst.setMatrixAt(idx, _ambDummy.matrix);
      }
    }
    stalkInst.instanceMatrix.needsUpdate = true;
    plumeInst.instanceMatrix.needsUpdate = true;
    stalkInst.computeBoundingSphere();
    plumeInst.computeBoundingSphere();
    egyptNorthGroup.add(stalkInst, plumeInst);
  }

  // Soft shoreline Nile foam strips running smoothly along north & south riverbanks
  const foamGeo = new THREE.PlaneGeometry(240, 2.8);
  foamGeo.rotateX(-Math.PI / 2);
  const foamMat = new THREE.MeshBasicMaterial({
    map: egyptPack.foamMap,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposableGeos.push(foamGeo);
  disposableMats.push(foamMat);
  for (const [fz, phase] of [[-552.8, 0.2], [-539.1, 2.4]] as [number, number][]) {
    const fm = new THREE.Mesh(foamGeo, foamMat);
    fm.name = 'nileFoam';
    fm.position.set(146, 0.055, fz);
    fm.userData.baseZ = fz;
    fm.userData.phase = phase;
    registerAnimProp(fm);
    egyptNorthGroup.add(fm);
  }

  // 4. Warm Gilded Temple & Bazaar Braziers (0 extra real PointLights! Uses instanced flame + soft glow pools)
  const brazierCoords: [number, number][] = [
    [130, -486], [144, -486], // Royal Palace steps
    [85, -523], [85, -527], // Anubis Temple approach
    [189, -520], [193, -520], // Isis Temple approach
    [171, -460], [171, -445], // Grand Bazaar promenade
    [131, -419], [143, -419], // South Gate welcome braziers
    [103, -497], [111, -501], // Pharaoh's Lotus Garden
    [211, -432], [211, -428], // Sun Coliseum gate
  ];
  const brBaseGeo = new THREE.CylinderGeometry(0.28, 0.44, 0.92, 6);
  brBaseGeo.translate(0, 0.46, 0);
  const brBowlGeo = new THREE.CylinderGeometry(0.56, 0.28, 0.34, 8);
  brBowlGeo.translate(0, 1.08, 0);
  disposableGeos.push(brBaseGeo, brBowlGeo);
  const brBaseInst = new THREE.InstancedMesh(brBaseGeo, darkTrimMat, brazierCoords.length);
  const brBowlInst = new THREE.InstancedMesh(brBowlGeo, goldMat, brazierCoords.length);
  for (let i = 0; i < brazierCoords.length; i++) {
    const [bx, bz] = brazierCoords[i];
    _ambDummy.position.set(bx, 0, bz);
    _ambDummy.rotation.set(0, i * 0.5, 0);
    _ambDummy.scale.set(1, 1, 1);
    _ambDummy.updateMatrix();
    brBaseInst.setMatrixAt(i, _ambDummy.matrix);
    brBowlInst.setMatrixAt(i, _ambDummy.matrix);
    flameEntries.push({ x: bx, y: 1.42, z: bz, scale: 0.95 });
    lanternPools.push({ x: bx, y: 0.05, z: bz, radius: 5.2 });
  }
  brBaseInst.instanceMatrix.needsUpdate = true;
  brBowlInst.instanceMatrix.needsUpdate = true;
  brBaseInst.computeBoundingSphere();
  brBowlInst.computeBoundingSphere();
  egyptNorthGroup.add(brBaseInst, brBowlInst);
}

/**
 * Builds a single InstancedMesh of warm soft additive ground light pools under
 * lanterns & braziers. Brightens smoothly at dusk/night in the render loop with zero real lights.
 */
export function buildLanternGlowPools(
  pools: LanternPoolEntry[],
  lanternPoolMap: THREE.CanvasTexture,
  disposableGeos: THREE.BufferGeometry[],
  disposableMats: THREE.Material[]
): { mesh: THREE.InstancedMesh; mat: THREE.MeshBasicMaterial } | undefined {
  if (pools.length === 0) return undefined;
  const poolGeo = new THREE.PlaneGeometry(1, 1);
  poolGeo.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshBasicMaterial({
    map: lanternPoolMap,
    transparent: true,
    opacity: 0.35,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  disposableGeos.push(poolGeo);
  disposableMats.push(poolMat);
  const mesh = new THREE.InstancedMesh(poolGeo, poolMat, pools.length);
  for (let i = 0; i < pools.length; i++) {
    const p = pools[i];
    _ambDummy.position.set(p.x, p.y, p.z);
    _ambDummy.rotation.set(0, 0, 0);
    _ambDummy.scale.set(p.radius * 2, 1, p.radius * 2);
    _ambDummy.updateMatrix();
    mesh.setMatrixAt(i, _ambDummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  return { mesh, mat: poolMat };
}

export interface FarRegionAccentCoords {
  frostShards: { x: number; z: number; scale: number; rot: number }[];
  marshPods: { x: number; z: number; scale: number }[];
  calderaEmbers: { x: number; z: number; radius: number }[];
  ruinStones: { x: number; z: number; scale: number; rot: number }[];
}

export type AmbientRegionMood =
  | 'eldoria'
  | 'desert'
  | 'solis'
  | 'aetherport'
  | 'darkwood'
  | 'frostpeak'
  | 'marsh'
  | 'caldera'
  | 'ruins'
  | 'aurelion'
  | 'sylvaris'
  | 'dreadmoor';

/**
 * Coastal flowerbeds for Port Solis keeping main roads, gates & fountain clear.
 */
export function getPortSolisGardenCoords(): { x: number; z: number; color: number; scale: number }[] {
  const out: { x: number; z: number; color: number; scale: number }[] = [];
  const palette = [0xfb7185, 0xfbbf24, 0x38bdf8, 0xfef3c7, 0xf97316];
  const r = seededRand(515021);
  const pockets: [number, number, number][] = [
    [164, -18, 2.5], [192, -18, 2.5], [164, 18, 2.5], [192, 18, 2.5],
    [156, -28, 3.0], [198, -28, 2.8], [156, 28, 3.0], [198, 28, 2.8],
    [172, -11, 2.0], [186, 11, 2.0],
  ];
  for (const [cx, cz, rad] of pockets) {
    for (let i = 0; i < 4; i++) {
      const a = r() * Math.PI * 2;
      const d = 0.6 + r() * rad;
      const x = cx + Math.cos(a) * d;
      const z = cz + Math.sin(a) * d;
      // Keep Port Solis central cross-roads (z≈0, x≈178) & fountain clear
      if (Math.abs(z) < 4.5 || Math.abs(x - 178) < 4.5) continue;
      if (Math.hypot(x - 178, z) < 8.5) continue;
      out.push({ x, z, color: palette[Math.floor(r() * palette.length)], scale: 0.72 + r() * 0.52 });
    }
  }
  return out;
}

/**
 * Celestial marble plaza gardens for Aetherport keeping main roads, market & fountain clear.
 */
export function getAetherportGardenCoords(): { x: number; z: number; color: number; scale: number }[] {
  const out: { x: number; z: number; color: number; scale: number }[] = [];
  const palette = [0x38bdf8, 0xe0f2fe, 0xfde047, 0x818cf8, 0xfef3c7];
  const r = seededRand(727031);
  const pockets: [number, number, number][] = [
    [388, -14, 2.4], [412, -14, 2.4], [388, 14, 2.4], [412, 14, 2.4],
    [378, -32, 3.0], [422, -32, 3.0], [378, 32, 3.0], [422, 32, 3.0],
    [362, -18, 2.2], [362, 18, 2.2],
  ];
  for (const [cx, cz, rad] of pockets) {
    for (let i = 0; i < 4; i++) {
      const a = r() * Math.PI * 2;
      const d = 0.6 + r() * rad;
      const x = cx + Math.cos(a) * d;
      const z = cz + Math.sin(a) * d;
      // Keep Aetherport main roads (z≈0, x≈400) & fountain (399,-1) & market stalls (z≈-21, x=411..423) clear
      if (Math.abs(z) < 4.5 || Math.abs(x - 400) < 4.5) continue;
      if (Math.hypot(x - 399, z + 1) < 8.5) continue;
      if (Math.abs(z + 21) < 3.5 && x >= 407 && x <= 427) continue;
      out.push({ x, z, color: palette[Math.floor(r() * palette.length)], scale: 0.78 + r() * 0.56 });
    }
  }
  return out;
}

/**
 * Bioluminescent mushroom & moss clusters for Darkwood Forest, clear of main paths & campfires.
 */
export function getDarkwoodMushroomCoords(): { x: number; z: number; color: number; scale: number }[] {
  const out: { x: number; z: number; color: number; scale: number }[] = [];
  const palette = [0x34d399, 0x2dd4bf, 0xa78bfa, 0x6ee7b7];
  const campfires: [number, number][] = [
    [496, 74], [511, 62], [495, -2], [512, 10],
  ];
  const r = seededRand(884421);
  const clusters: [number, number][] = [
    [472, -18], [472, 18], [492, -24], [492, 24], [506, -18], [506, 26],
    [522, -10], [524, 16], [486, 54], [518, 52], [504, 84], [488, 78],
  ];
  for (const [cx, cz] of clusters) {
    for (let i = 0; i < 4; i++) {
      const a = r() * Math.PI * 2;
      const d = 1.1 + r() * 3.8;
      const x = cx + Math.cos(a) * d;
      const z = cz + Math.sin(a) * d;
      if (Math.abs(z) < 3.5 && x >= 475 && x <= 505) continue;
      if (campfires.some(([fx, fz]) => Math.hypot(x - fx, z - fz) < 3.2)) continue;
      out.push({ x, z, color: palette[Math.floor(r() * palette.length)], scale: 0.72 + r() * 0.75 });
    }
  }
  return out;
}

/**
 * Coordinates for visual biome accents across Frostpeak, Venomfang Marsh, Infernal Caldera, and Ashen Ruins.
 */
export function getFarRegionAccentCoords(): FarRegionAccentCoords {
  const r = seededRand(640129);
  const frostShards: { x: number; z: number; scale: number; rot: number }[] = [];
  const frostSpots: [number, number][] = [
    [-46, -42], [-58, -48], [-64, -36], [-72, -56], [-48, -64], [-82, -46],
    [-38, -52], [-66, -72], [-54, -78], [-86, -64],
  ];
  for (const [fx, fz] of frostSpots) {
    frostShards.push({
      x: fx + (r() - 0.5) * 4,
      z: fz + (r() - 0.5) * 4,
      scale: 0.8 + r() * 0.85,
      rot: r() * Math.PI * 2,
    });
  }

  const marshPods: { x: number; z: number; scale: number }[] = [];
  const marshSpots: [number, number][] = [
    [42, -42], [54, -46], [62, -38], [72, -52], [48, -60], [66, -66],
    [78, -42], [86, -58], [56, -74], [38, -54],
  ];
  for (const [mx, mz] of marshSpots) {
    for (let i = 0; i < 2; i++) {
      marshPods.push({
        x: mx + (r() - 0.5) * 4.5,
        z: mz + (r() - 0.5) * 4.5,
        scale: 0.72 + r() * 0.65,
      });
    }
  }

  const calderaEmbers: { x: number; z: number; radius: number }[] = [
    { x: -12, z: 74, radius: 4.8 },
    { x: 12, z: 74, radius: 4.8 },
    { x: -16, z: 60, radius: 4.4 },
    { x: 16, z: 60, radius: 4.4 },
    { x: -22, z: 84, radius: 5.4 },
    { x: 22, z: 84, radius: 5.4 },
  ];

  const ruinStones: { x: number; z: number; scale: number; rot: number }[] = [];
  const ruinSpots: [number, number][] = [
    [-70, -10], [-70, 10], [-88, -12], [-88, 12], [-64, -20], [-64, 20],
    [-92, 0], [-56, -8], [-56, 8],
  ];
  for (const [rx, rz] of ruinSpots) {
    ruinStones.push({ x: rx, z: rz, scale: 0.78 + r() * 0.52, rot: r() * Math.PI * 2 });
  }

  return { frostShards, marshPods, calderaEmbers, ruinStones };
}

/**
 * Populates Part (c) additive instanced visual beautification across Port Solis,
 * Aetherport, Eldoria West Harbor, Darkwood, Frostpeak, Venomfang Marsh, Infernal Caldera,
 * and Ashen Ruins — zero collisions, zero NPC/layout changes, minimal draw calls.
 */
export function populateOtherRegionsBeautification(
  groups: {
    solis: THREE.Group;
    aether: THREE.Group;
    harbor: THREE.Group;
    darkwood: THREE.Group;
    far: THREE.Group;
  },
  egyptPack: EgyptMaterialPack | null,
  goldMat: THREE.Material,
  darkTrimMat: THREE.Material,
  quality: GraphicsQuality,
  flameEntries: { x: number; y: number; z: number; scale: number }[],
  lanternPools: LanternPoolEntry[],
  registerAnimProp: (obj: THREE.Object3D) => void,
  disposableGeos: THREE.BufferGeometry[],
  disposableMats: THREE.Material[]
): void {
  const addFlowerBeds = (
    target: THREE.Group,
    coords: { x: number; z: number; color: number; scale: number }[]
  ) => {
    const limit = quality === 'low' ? Math.max(8, Math.floor(coords.length * 0.5)) : coords.length;
    if (limit <= 0) return;
    const stemGeo = new THREE.CylinderGeometry(0.025, 0.032, 0.28, 4);
    stemGeo.translate(0, 0.14, 0);
    const blossomGeo = new THREE.DodecahedronGeometry(0.115, 0);
    blossomGeo.scale(1.15, 0.55, 1.15);
    blossomGeo.translate(0, 0.29, 0);
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x3b6e38, roughness: 0.88, metalness: 0.02 });
    const petalMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.05 });
    disposableGeos.push(stemGeo, blossomGeo);
    disposableMats.push(stemMat, petalMat);
    const stemInst = new THREE.InstancedMesh(stemGeo, stemMat, limit);
    const petalInst = new THREE.InstancedMesh(blossomGeo, petalMat, limit);
    for (let i = 0; i < limit; i++) {
      const f = coords[i];
      _ambDummy.position.set(f.x, 0, f.z);
      _ambDummy.rotation.set(0, i * 1.29, 0);
      _ambDummy.scale.setScalar(f.scale);
      _ambDummy.updateMatrix();
      stemInst.setMatrixAt(i, _ambDummy.matrix);
      petalInst.setMatrixAt(i, _ambDummy.matrix);
      _ambColor.setHex(f.color);
      petalInst.setColorAt(i, _ambColor);
    }
    stemInst.instanceMatrix.needsUpdate = true;
    petalInst.instanceMatrix.needsUpdate = true;
    if (petalInst.instanceColor) petalInst.instanceColor.needsUpdate = true;
    stemInst.computeBoundingSphere();
    petalInst.computeBoundingSphere();
    target.add(stemInst, petalInst);
  };

  const addFountainLotusPads = (target: THREE.Group, cx: number, cz: number, radius: number) => {
    const padGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.03, 7);
    const padMat = new THREE.MeshStandardMaterial({ color: 0x2f855a, roughness: 0.72, metalness: 0.02 });
    disposableGeos.push(padGeo);
    disposableMats.push(padMat);
    const angles = [0.25, 1.35, 2.45, 3.65, 4.7, 5.7];
    const padInst = new THREE.InstancedMesh(padGeo, padMat, angles.length);
    for (let i = 0; i < angles.length; i++) {
      const a = angles[i];
      const rad = radius + (i % 2) * 0.2;
      _ambDummy.position.set(cx + Math.cos(a) * rad, 0.44, cz + Math.sin(a) * rad);
      _ambDummy.rotation.set(0, a, 0);
      _ambDummy.scale.setScalar(0.85 + (i % 3) * 0.15);
      _ambDummy.updateMatrix();
      padInst.setMatrixAt(i, _ambDummy.matrix);
    }
    padInst.instanceMatrix.needsUpdate = true;
    padInst.computeBoundingSphere();
    target.add(padInst);
  };

  const addShoreFoamStrip = (
    target: THREE.Group,
    x: number,
    z: number,
    lenZ: number,
    phase: number
  ) => {
    if (!egyptPack) return;
    const foamGeo = new THREE.PlaneGeometry(lenZ, 2.8);
    foamGeo.rotateX(-Math.PI / 2);
    foamGeo.rotateY(Math.PI / 2);
    const foamMat = new THREE.MeshBasicMaterial({
      map: egyptPack.foamMap,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    disposableGeos.push(foamGeo);
    disposableMats.push(foamMat);
    const strip = new THREE.Mesh(foamGeo, foamMat);
    strip.name = 'seaFoam';
    strip.position.set(x, 0.045, z);
    strip.userData.baseX = x;
    strip.userData.phase = phase;
    registerAnimProp(strip);
    target.add(strip);
  };

  // --- PORT SOLIS ---
  addFlowerBeds(groups.solis, getPortSolisGardenCoords());
  addFountainLotusPads(groups.solis, 178, 0, 1.65);
  addShoreFoamStrip(groups.solis, 132.4, 0, 74, 0.8);
  if (egyptPack) {
    const solisRugGeo = new THREE.PlaneGeometry(4.8, 3.2);
    solisRugGeo.rotateX(-Math.PI / 2);
    const solisRugMat = new THREE.MeshStandardMaterial({
      map: egyptPack.carpetMap,
      color: 0xbde8ff,
      roughness: 0.92,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    disposableGeos.push(solisRugGeo);
    disposableMats.push(solisRugMat);
    const solisRug = new THREE.Mesh(solisRugGeo, solisRugMat);
    solisRug.position.set(191, 0.035, -25.6);
    groups.solis.add(solisRug);
  }

  // --- AETHERPORT ---
  addFlowerBeds(groups.aether, getAetherportGardenCoords());
  addFountainLotusPads(groups.aether, 399, -1, 1.72);
  addShoreFoamStrip(groups.aether, 333.2, 0, 96, 2.2);
  if (egyptPack) {
    const aRugGeo = new THREE.PlaneGeometry(4.8, 3.2);
    aRugGeo.rotateX(-Math.PI / 2);
    const aRugMat = new THREE.MeshStandardMaterial({
      map: egyptPack.carpetMap,
      color: 0xdbeafe,
      roughness: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    disposableGeos.push(aRugGeo);
    disposableMats.push(aRugMat);
    const aRugInst = new THREE.InstancedMesh(aRugGeo, aRugMat, 3);
    const aStalls: [number, number][] = [[411, -21], [417, -21], [423, -21]];
    for (let i = 0; i < aStalls.length; i++) {
      _ambDummy.position.set(aStalls[i][0], 0.035, aStalls[i][1]);
      _ambDummy.rotation.set(0, 0, 0);
      _ambDummy.scale.set(1, 1, 1);
      _ambDummy.updateMatrix();
      aRugInst.setMatrixAt(i, _ambDummy.matrix);
    }
    aRugInst.instanceMatrix.needsUpdate = true;
    aRugInst.computeBoundingSphere();
    groups.aether.add(aRugInst);
  }
  // Gilded harbor/bridge braziers at Aetherport (feeds existing single flame & pool instances)
  const aetherBraziers: [number, number][] = [
    [362, -5.5], [362, 5.5], [370, -5.5], [370, 5.5],
    [390, -10], [408, -10], [390, 10], [408, 10],
  ];
  const abBaseGeo = new THREE.CylinderGeometry(0.24, 0.36, 0.85, 6);
  abBaseGeo.translate(0, 0.425, 0);
  const abBowlGeo = new THREE.CylinderGeometry(0.46, 0.24, 0.28, 8);
  abBowlGeo.translate(0, 0.98, 0);
  disposableGeos.push(abBaseGeo, abBowlGeo);
  const abBaseInst = new THREE.InstancedMesh(abBaseGeo, darkTrimMat, aetherBraziers.length);
  const abBowlInst = new THREE.InstancedMesh(abBowlGeo, goldMat, aetherBraziers.length);
  for (let i = 0; i < aetherBraziers.length; i++) {
    const [bx, bz] = aetherBraziers[i];
    _ambDummy.position.set(bx, 0, bz);
    _ambDummy.rotation.set(0, i * 0.4, 0);
    _ambDummy.scale.set(1, 1, 1);
    _ambDummy.updateMatrix();
    abBaseInst.setMatrixAt(i, _ambDummy.matrix);
    abBowlInst.setMatrixAt(i, _ambDummy.matrix);
    flameEntries.push({ x: bx, y: 1.28, z: bz, scale: 0.82 });
    lanternPools.push({ x: bx, y: 0.055, z: bz, radius: 4.8 });
  }
  abBaseInst.instanceMatrix.needsUpdate = true;
  abBowlInst.instanceMatrix.needsUpdate = true;
  abBaseInst.computeBoundingSphere();
  abBowlInst.computeBoundingSphere();
  groups.aether.add(abBaseInst, abBowlInst);

  // --- ELDORIA WEST HARBOR (+ shared dock rope coils assigned to each owning city group so culling works accurately) ---
  addShoreFoamStrip(groups.harbor, -132.2, -42, 34, 4.1);
  const ropeGeo = new THREE.TorusGeometry(0.38, 0.11, 5, 10);
  ropeGeo.rotateX(Math.PI / 2);
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xa68352, roughness: 0.92, metalness: 0.02 });
  disposableGeos.push(ropeGeo);
  disposableMats.push(ropeMat);
  const addRopeCoils = (target: THREE.Group, coords: [number, number][]) => {
    const inst = new THREE.InstancedMesh(ropeGeo, ropeMat, coords.length);
    for (let i = 0; i < coords.length; i++) {
      _ambDummy.position.set(coords[i][0], 0.09, coords[i][1]);
      _ambDummy.rotation.set(0, i * 1.1, 0);
      _ambDummy.scale.set(1, 1, 1);
      _ambDummy.updateMatrix();
      inst.setMatrixAt(i, _ambDummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    target.add(inst);
  };
  addRopeCoils(groups.harbor, [[-128.5, -39], [-128.5, -45.5]]);
  addRopeCoils(groups.solis, [[137.5, -6]]);
  addRopeCoils(groups.aether, [[344.5, -26]]);

  // --- DARKWOOD ---
  const dwMushrooms = getDarkwoodMushroomCoords();
  const dwLimit = quality === 'low' ? Math.floor(dwMushrooms.length * 0.5) : dwMushrooms.length;
  if (dwLimit > 0) {
    const mStemGeo = new THREE.CylinderGeometry(0.05, 0.07, 0.34, 5);
    mStemGeo.translate(0, 0.17, 0);
    const mCapGeo = new THREE.ConeGeometry(0.24, 0.22, 6);
    mCapGeo.translate(0, 0.42, 0);
    const mStemMat = new THREE.MeshStandardMaterial({ color: 0x3b4744, roughness: 0.9 });
    const mCapMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    disposableGeos.push(mStemGeo, mCapGeo);
    disposableMats.push(mStemMat, mCapMat);
    const mStemInst = new THREE.InstancedMesh(mStemGeo, mStemMat, dwLimit);
    const mCapInst = new THREE.InstancedMesh(mCapGeo, mCapMat, dwLimit);
    for (let i = 0; i < dwLimit; i++) {
      const m = dwMushrooms[i];
      _ambDummy.position.set(m.x, 0, m.z);
      _ambDummy.rotation.set(0, i * 0.9, 0);
      _ambDummy.scale.setScalar(m.scale);
      _ambDummy.updateMatrix();
      mStemInst.setMatrixAt(i, _ambDummy.matrix);
      mCapInst.setMatrixAt(i, _ambDummy.matrix);
      _ambColor.setHex(m.color);
      mCapInst.setColorAt(i, _ambColor);
    }
    mStemInst.instanceMatrix.needsUpdate = true;
    mCapInst.instanceMatrix.needsUpdate = true;
    if (mCapInst.instanceColor) mCapInst.instanceColor.needsUpdate = true;
    mStemInst.computeBoundingSphere();
    mCapInst.computeBoundingSphere();
    groups.darkwood.add(mStemInst, mCapInst);
  }
  // Warm glow pools around Darkwood campfires
  for (const [fx, fz] of [[496, 74], [511, 62], [495, -2], [512, 10]] as [number, number][]) {
    lanternPools.push({ x: fx, y: 0.055, z: fz, radius: 5.5 });
  }

  // --- FAR REGIONS (Frostpeak, Venomfang Marsh, Infernal Caldera, Ashen Ruins) ---
  const far = getFarRegionAccentCoords();
  // Frostpeak Glacial Ice Crystal Shards
  const shardGeo = new THREE.OctahedronGeometry(0.62, 0);
  shardGeo.scale(0.58, 2.35, 0.58);
  shardGeo.translate(0, 1.05, 0);
  const shardMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    emissive: 0x0284c7,
    emissiveIntensity: 0.45,
    roughness: 0.14,
    metalness: 0.22,
  });
  disposableGeos.push(shardGeo);
  disposableMats.push(shardMat);
  const shardInst = new THREE.InstancedMesh(shardGeo, shardMat, far.frostShards.length);
  for (let i = 0; i < far.frostShards.length; i++) {
    const s = far.frostShards[i];
    _ambDummy.position.set(s.x, 0, s.z);
    _ambDummy.rotation.set(0.12, s.rot, 0.16);
    _ambDummy.scale.setScalar(s.scale);
    _ambDummy.updateMatrix();
    shardInst.setMatrixAt(i, _ambDummy.matrix);
  }
  shardInst.instanceMatrix.needsUpdate = true;
  shardInst.computeBoundingSphere();
  groups.far.add(shardInst);

  // Venomfang Marsh glowing spore pods
  const podGeo = new THREE.DodecahedronGeometry(0.28, 0);
  podGeo.scale(1.0, 1.25, 1.0);
  podGeo.translate(0, 0.28, 0);
  const podMat = new THREE.MeshStandardMaterial({
    color: 0x84cc16,
    emissive: 0x4d7c0f,
    emissiveIntensity: 0.85,
    roughness: 0.42,
  });
  disposableGeos.push(podGeo);
  disposableMats.push(podMat);
  const podInst = new THREE.InstancedMesh(podGeo, podMat, far.marshPods.length);
  for (let i = 0; i < far.marshPods.length; i++) {
    const p = far.marshPods[i];
    _ambDummy.position.set(p.x, 0, p.z);
    _ambDummy.rotation.set(0, i * 1.1, 0);
    _ambDummy.scale.setScalar(p.scale);
    _ambDummy.updateMatrix();
    podInst.setMatrixAt(i, _ambDummy.matrix);
  }
  podInst.instanceMatrix.needsUpdate = true;
  podInst.computeBoundingSphere();
  groups.far.add(podInst);

  // Infernal Caldera warm ember ground glow pools under existing magma clusters
  for (const ce of far.calderaEmbers) {
    lanternPools.push({ x: ce.x, y: 0.06, z: ce.z, radius: ce.radius });
  }

  // Ashen Ruins ghostly cyan rune stones around the Runic Obelisk
  const rGeo = new THREE.BoxGeometry(0.55, 1.55, 0.35);
  rGeo.translate(0, 0.72, 0);
  const rMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.35,
    roughness: 0.84,
  });
  disposableGeos.push(rGeo);
  disposableMats.push(rMat);
  const rInst = new THREE.InstancedMesh(rGeo, rMat, far.ruinStones.length);
  for (let i = 0; i < far.ruinStones.length; i++) {
    const rs = far.ruinStones[i];
    _ambDummy.position.set(rs.x, 0, rs.z);
    _ambDummy.rotation.set(0.08, rs.rot, (i % 2 === 0 ? 1 : -1) * 0.07);
    _ambDummy.scale.setScalar(rs.scale);
    _ambDummy.updateMatrix();
    rInst.setMatrixAt(i, _ambDummy.matrix);
  }
  rInst.instanceMatrix.needsUpdate = true;
  rInst.computeBoundingSphere();
  groups.far.add(rInst);
}

interface AmbientActor {
  ox: number;
  oy: number;
  oz: number;
  speed: number;
  phase: number;
  radius: number;
  scale: number;
}

/**
 * Lightweight instanced ambient world life + regional weather & sky clouds:
 * - Soaring birds, fluttering butterflies, night fireflies
 * - Golden desert dust (Egypt & North Desert), falling leaves (Eldoria)
 * - Frostpeak snow flurries, Caldera rising embers, Marsh/Darkwood spores, coastal sea-mist drizzle
 * Zero per-frame heap allocations, zero shader risk, quality-adaptive.
 */
export class AmbientWorldLife {
  public readonly group = new THREE.Group();
  public readonly caveGroup = new THREE.Group();
  private caveMotes?: THREE.InstancedMesh;
  private caveMoteMat?: THREE.MeshBasicMaterial;
  private lastCaveMoteHex = -1;
  private caveMoteActors: AmbientActor[] = [];
  private caveDrips?: THREE.InstancedMesh;
  private caveDripActors: AmbientActor[] = [];
  private birds?: THREE.InstancedMesh;
  private birdActors: AmbientActor[] = [];
  private butterflies?: THREE.InstancedMesh;
  private butterflyActors: AmbientActor[] = [];
  private fireflies?: THREE.InstancedMesh;
  private fireflyMat?: THREE.MeshBasicMaterial;
  private fireflyActors: AmbientActor[] = [];
  private desertDust?: THREE.InstancedMesh;
  private desertDustMat?: THREE.MeshBasicMaterial;
  private dustActors: AmbientActor[] = [];
  private leaves?: THREE.InstancedMesh;
  private leafMat?: THREE.MeshBasicMaterial;
  private leafActors: AmbientActor[] = [];
  private clouds?: THREE.Group;
  private cloudMat?: THREE.MeshBasicMaterial;
  private snow?: THREE.InstancedMesh;
  private snowMat?: THREE.MeshBasicMaterial;
  private snowActors: AmbientActor[] = [];
  private embers?: THREE.InstancedMesh;
  private emberMat?: THREE.MeshBasicMaterial;
  private emberActors: AmbientActor[] = [];
  private spores?: THREE.InstancedMesh;
  private sporeMat?: THREE.MeshBasicMaterial;
  private lastSporeHex = -1;
  private sporeActors: AmbientActor[] = [];
  private drizzle?: THREE.InstancedMesh;
  private drizzleMat?: THREE.MeshBasicMaterial;
  private drizzleActors: AmbientActor[] = [];
  private scenicExpansion: WorldScenicExpansion;
  private disposables: { geo: THREE.BufferGeometry[]; mat: THREE.Material[]; tex: THREE.Texture[] } = {
    geo: [],
    mat: [],
    tex: [],
  };

  constructor(quality: GraphicsQuality) {
    this.group.name = 'ambientWorldLife';
    this.caveGroup.name = 'ambientCaveLife';
    this.caveGroup.visible = false;
    const r = seededRand(314159);
    const scaleCount = (n: number) =>
      quality === 'low' ? Math.max(4, Math.floor(n * 0.4)) : quality === 'medium' ? Math.floor(n * 0.72) : n;

    // 1. Soaring V-Wing Birds (1 draw call)
    const birdCount = scaleCount(16);
    const birdGeo = new THREE.BufferGeometry();
    birdGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array([
          // Left wing
          0, 0, 0.25, -0.75, 0.14, -0.1, 0, 0, -0.22,
          // Right wing
          0, 0, 0.25, 0, 0, -0.22, 0.75, 0.14, -0.1,
        ]),
        3
      )
    );
    birdGeo.computeVertexNormals();
    const birdMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, side: THREE.DoubleSide });
    this.disposables.geo.push(birdGeo);
    this.disposables.mat.push(birdMat);
    this.birds = new THREE.InstancedMesh(birdGeo, birdMat, birdCount);
    this.birds.frustumCulled = false;
    for (let i = 0; i < birdCount; i++) {
      this.birdActors.push({
        ox: (r() - 0.5) * 34,
        oy: 26 + r() * 12,
        oz: (r() - 0.5) * 34,
        speed: 0.24 + r() * 0.22,
        phase: r() * Math.PI * 2,
        radius: 10 + r() * 18,
        scale: 0.65 + r() * 0.5,
      });
    }
    this.group.add(this.birds);

    // 2. Fluttering Butterflies (alpha-cutout wing silhouette, 1 draw call, per-instance natural colors)
    const [bflyCanvas, bflyCtx] = makeCanvas2D(64, 64);
    if (bflyCtx) {
      bflyCtx.clearRect(0, 0, 64, 64);
      bflyCtx.fillStyle = '#ffffff';
      // Forewings
      bflyCtx.beginPath();
      bflyCtx.ellipse(19, 25, 13, 10, -0.45, 0, Math.PI * 2);
      bflyCtx.ellipse(45, 25, 13, 10, 0.45, 0, Math.PI * 2);
      bflyCtx.fill();
      // Hindwings
      bflyCtx.beginPath();
      bflyCtx.ellipse(22, 42, 9, 8, 0.35, 0, Math.PI * 2);
      bflyCtx.ellipse(42, 42, 9, 8, -0.35, 0, Math.PI * 2);
      bflyCtx.fill();
      // Slender body
      bflyCtx.fillStyle = 'rgba(30, 30, 35, 0.9)';
      bflyCtx.beginPath();
      bflyCtx.ellipse(32, 33, 2.2, 13, 0, 0, Math.PI * 2);
      bflyCtx.fill();
    }
    const bflyTex = new THREE.CanvasTexture(bflyCanvas);
    bflyTex.colorSpace = THREE.SRGBColorSpace;
    this.disposables.tex.push(bflyTex);

    const bflyCount = scaleCount(18);
    const bflyGeo = new THREE.PlaneGeometry(0.22, 0.16);
    const bflyMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: bflyTex,
      transparent: true,
      alphaTest: 0.35,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.disposables.geo.push(bflyGeo);
    this.disposables.mat.push(bflyMat);
    this.butterflies = new THREE.InstancedMesh(bflyGeo, bflyMat, bflyCount);
    this.butterflies.frustumCulled = false;
    const bflyCols = [0xfef08a, 0xbae6fd, 0xfed7aa, 0xfbcfe8, 0xfef9c3];
    for (let i = 0; i < bflyCount; i++) {
      this.butterflyActors.push({
        ox: (r() - 0.5) * 30,
        oy: 1.05 + r() * 2.0,
        oz: (r() - 0.5) * 30,
        speed: 0.65 + r() * 0.55,
        phase: r() * Math.PI * 2,
        radius: 2.4 + r() * 4.8,
        scale: 0.72 + r() * 0.45,
      });
      _ambColor.setHex(bflyCols[i % bflyCols.length]);
      this.butterflies.setColorAt(i, _ambColor);
    }
    if (this.butterflies.instanceColor) this.butterflies.instanceColor.needsUpdate = true;
    this.group.add(this.butterflies);

    // 3. Glowing Night Fireflies (soft additive dots, hidden during bright noon)
    const fflyCount = scaleCount(34);
    const fflyGeo = new THREE.OctahedronGeometry(0.085, 0);
    this.fireflyMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposables.geo.push(fflyGeo);
    this.disposables.mat.push(this.fireflyMat);
    this.fireflies = new THREE.InstancedMesh(fflyGeo, this.fireflyMat, fflyCount);
    this.fireflies.frustumCulled = false;
    for (let i = 0; i < fflyCount; i++) {
      this.fireflyActors.push({
        ox: (r() - 0.5) * 38,
        oy: 0.6 + r() * 3.4,
        oz: (r() - 0.5) * 38,
        speed: 0.45 + r() * 0.45,
        phase: r() * Math.PI * 2,
        radius: 2.0 + r() * 4.0,
        scale: 0.65 + r() * 0.75,
      });
    }
    this.group.add(this.fireflies);

    // 4. Drifting Golden Desert Dust Motes (Egypt & North Desert)
    const [moteCanvas, moteCtx] = makeCanvas2D(32, 32);
    if (moteCtx) {
      moteCtx.clearRect(0, 0, 32, 32);
      const mg = moteCtx.createRadialGradient(16, 16, 1, 16, 16, 14);
      mg.addColorStop(0, 'rgba(255,255,255,0.95)');
      mg.addColorStop(0.55, 'rgba(255,255,255,0.45)');
      mg.addColorStop(1, 'rgba(255,255,255,0)');
      moteCtx.fillStyle = mg;
      moteCtx.fillRect(0, 0, 32, 32);
    }
    const moteTex = new THREE.CanvasTexture(moteCanvas);
    moteTex.colorSpace = THREE.SRGBColorSpace;
    this.disposables.tex.push(moteTex);

    const dustCount = scaleCount(44);
    const dustGeo = new THREE.PlaneGeometry(0.18, 0.14);
    this.desertDustMat = new THREE.MeshBasicMaterial({
      color: 0xf7d89c,
      map: moteTex,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.disposables.geo.push(dustGeo);
    this.disposables.mat.push(this.desertDustMat);
    this.desertDust = new THREE.InstancedMesh(dustGeo, this.desertDustMat, dustCount);
    this.desertDust.frustumCulled = false;
    for (let i = 0; i < dustCount; i++) {
      this.dustActors.push({
        ox: (r() - 0.5) * 44,
        oy: 0.4 + r() * 4.8,
        oz: (r() - 0.5) * 44,
        speed: 1.8 + r() * 2.2,
        phase: r() * Math.PI * 2,
        radius: 22,
        scale: 0.7 + r() * 0.9,
      });
    }
    this.group.add(this.desertDust);

    // 5. Gentle Falling Meadow Leaves (alpha-cutout leaf silhouette, never squares)
    const [leafCanvas, leafCtx] = makeCanvas2D(64, 64);
    if (leafCtx) {
      leafCtx.clearRect(0, 0, 64, 64);
      leafCtx.fillStyle = '#ffffff';
      leafCtx.beginPath();
      leafCtx.moveTo(8, 34);
      leafCtx.bezierCurveTo(20, 14, 44, 14, 56, 32);
      leafCtx.bezierCurveTo(44, 50, 20, 48, 8, 34);
      leafCtx.closePath();
      leafCtx.fill();
    }
    const leafTex = new THREE.CanvasTexture(leafCanvas);
    leafTex.colorSpace = THREE.SRGBColorSpace;
    this.disposables.tex.push(leafTex);

    const leafCount = scaleCount(20);
    const leafGeo = new THREE.PlaneGeometry(0.16, 0.1);
    this.leafMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: leafTex,
      transparent: true,
      alphaTest: 0.25,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.disposables.geo.push(leafGeo);
    this.disposables.mat.push(this.leafMat);
    this.leaves = new THREE.InstancedMesh(leafGeo, this.leafMat, leafCount);
    this.leaves.frustumCulled = false;
    const leafCols = [0x86efac, 0xfde047, 0x4ade80, 0xfdba74];
    for (let i = 0; i < leafCount; i++) {
      this.leafActors.push({
        ox: (r() - 0.5) * 32,
        oy: r() * 8.5,
        oz: (r() - 0.5) * 32,
        speed: 0.75 + r() * 0.65,
        phase: r() * Math.PI * 2,
        radius: 16,
        scale: 0.75 + r() * 0.55,
      });
      _ambColor.setHex(leafCols[i % leafCols.length]);
      this.leaves.setColorAt(i, _ambColor);
    }
    if (this.leaves.instanceColor) this.leaves.instanceColor.needsUpdate = true;
    this.group.add(this.leaves);

    // 6. High-altitude drifting soft sky clouds around camera horizon
    const [clC, clCtx] = makeCanvas2D(256, 96);
    if (clCtx) {
      clCtx.clearRect(0, 0, 256, 96);
      const puffs: [number, number, number, number][] = [
        [72, 54, 48, 22], [116, 40, 56, 26], [166, 52, 52, 24], [202, 60, 36, 16],
      ];
      for (const [cx, cy, rx, ry] of puffs) {
        const g = clCtx.createRadialGradient(cx, cy, 4, cx, cy, rx);
        g.addColorStop(0, 'rgba(255, 252, 245, 0.78)');
        g.addColorStop(0.55, 'rgba(232, 240, 252, 0.34)');
        g.addColorStop(1, 'rgba(220, 232, 248, 0)');
        clCtx.save();
        clCtx.translate(cx, cy);
        clCtx.scale(1, ry / rx);
        clCtx.fillStyle = g;
        clCtx.beginPath();
        clCtx.arc(0, 0, rx, 0, Math.PI * 2);
        clCtx.fill();
        clCtx.restore();
      }
    }
    const cloudTex = new THREE.CanvasTexture(clC);
    cloudTex.colorSpace = THREE.SRGBColorSpace;
    this.disposables.tex.push(cloudTex);
    this.cloudMat = new THREE.MeshBasicMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    const cloudGeo = new THREE.PlaneGeometry(62, 22);
    this.disposables.geo.push(cloudGeo);
    this.disposables.mat.push(this.cloudMat);
    this.clouds = new THREE.Group();
    const cloudCount = quality === 'low' ? 4 : 7;
    for (let i = 0; i < cloudCount; i++) {
      const m = new THREE.Mesh(cloudGeo, this.cloudMat);
      const a = (i / cloudCount) * Math.PI * 2;
      const dist = 105 + (i % 2) * 28;
      m.position.set(Math.cos(a) * dist, 42 + (i % 3) * 7, Math.sin(a) * dist);
      m.lookAt(0, 40, 0);
      m.scale.set(0.85 + (i % 3) * 0.28, 0.9 + (i % 2) * 0.2, 1);
      this.clouds.add(m);
    }
    this.group.add(this.clouds);

    // 7. Frostpeak Snow Flurries
    const snowCount = scaleCount(56);
    const snowGeo = new THREE.OctahedronGeometry(0.08, 0);
    this.snowMat = new THREE.MeshBasicMaterial({
      color: 0xf0f9ff,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.disposables.geo.push(snowGeo);
    this.disposables.mat.push(this.snowMat);
    this.snow = new THREE.InstancedMesh(snowGeo, this.snowMat, snowCount);
    this.snow.frustumCulled = false;
    for (let i = 0; i < snowCount; i++) {
      this.snowActors.push({
        ox: (r() - 0.5) * 38,
        oy: r() * 12,
        oz: (r() - 0.5) * 38,
        speed: 1.6 + r() * 1.4,
        phase: r() * Math.PI * 2,
        radius: 19,
        scale: 0.7 + r() * 0.9,
      });
    }
    this.group.add(this.snow);

    // 8. Infernal Caldera Rising Volcanic Embers
    const emberCount = scaleCount(38);
    const emberGeo = new THREE.OctahedronGeometry(0.09, 0);
    this.emberMat = new THREE.MeshBasicMaterial({
      color: 0xfb923c,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposables.geo.push(emberGeo);
    this.disposables.mat.push(this.emberMat);
    this.embers = new THREE.InstancedMesh(emberGeo, this.emberMat, emberCount);
    this.embers.frustumCulled = false;
    for (let i = 0; i < emberCount; i++) {
      this.emberActors.push({
        ox: (r() - 0.5) * 34,
        oy: r() * 9,
        oz: (r() - 0.5) * 34,
        speed: 1.4 + r() * 1.8,
        phase: r() * Math.PI * 2,
        radius: 17,
        scale: 0.65 + r() * 0.85,
      });
    }
    this.group.add(this.embers);

    // 9. Venomfang Marsh & Darkwood Luminous Spores
    const sporeCount = scaleCount(36);
    const sporeGeo = new THREE.OctahedronGeometry(0.075, 0);
    this.sporeMat = new THREE.MeshBasicMaterial({
      color: 0x86efac,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposables.geo.push(sporeGeo);
    this.disposables.mat.push(this.sporeMat);
    this.spores = new THREE.InstancedMesh(sporeGeo, this.sporeMat, sporeCount);
    this.spores.frustumCulled = false;
    for (let i = 0; i < sporeCount; i++) {
      this.sporeActors.push({
        ox: (r() - 0.5) * 34,
        oy: 0.5 + r() * 4.5,
        oz: (r() - 0.5) * 34,
        speed: 0.35 + r() * 0.45,
        phase: r() * Math.PI * 2,
        radius: 2.5 + r() * 4,
        scale: 0.7 + r() * 0.85,
      });
    }
    this.group.add(this.spores);

    // 10. Light Coastal Sea-Mist / Breeze Drizzle (Port Solis & Aetherport docks)
    const drizCount = scaleCount(40);
    const drizGeo = new THREE.BoxGeometry(0.025, 0.75, 0.025);
    this.drizzleMat = new THREE.MeshBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.disposables.geo.push(drizGeo);
    this.disposables.mat.push(this.drizzleMat);
    this.drizzle = new THREE.InstancedMesh(drizGeo, this.drizzleMat, drizCount);
    this.drizzle.frustumCulled = false;
    for (let i = 0; i < drizCount; i++) {
      this.drizzleActors.push({
        ox: (r() - 0.5) * 36,
        oy: r() * 14,
        oz: (r() - 0.5) * 36,
        speed: 9 + r() * 5,
        phase: r() * Math.PI * 2,
        radius: 18,
        scale: 0.7 + r() * 0.6,
      });
    }
    this.group.add(this.drizzle);

    // 11. Underground Cave Luminous Dust & Spore Motes (kept in caveGroup so surface group stays hidden underground)
    const caveMoteCount = scaleCount(44);
    const caveMoteGeo = new THREE.OctahedronGeometry(0.068, 0);
    this.caveMoteMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposables.geo.push(caveMoteGeo);
    this.disposables.mat.push(this.caveMoteMat);
    this.caveMotes = new THREE.InstancedMesh(caveMoteGeo, this.caveMoteMat, caveMoteCount);
    this.caveMotes.frustumCulled = false;
    for (let i = 0; i < caveMoteCount; i++) {
      this.caveMoteActors.push({
        ox: (r() - 0.5) * 32,
        oy: 0.4 + r() * 4.2,
        oz: (r() - 0.5) * 32,
        speed: 0.25 + r() * 0.42,
        phase: r() * Math.PI * 2,
        radius: 1.6 + r() * 3.2,
        scale: 0.65 + r() * 0.9,
      });
    }
    this.caveGroup.add(this.caveMotes);

    // 11b. Underground Cave Dripping Water Droplets (1 instanced draw call, GC-free)
    const dripCount = scaleCount(24);
    const dripGeo = new THREE.ConeGeometry(0.032, 0.19, 5);
    dripGeo.rotateX(Math.PI);
    const dripMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.disposables.geo.push(dripGeo);
    this.disposables.mat.push(dripMat);
    this.caveDrips = new THREE.InstancedMesh(dripGeo, dripMat, dripCount);
    this.caveDrips.frustumCulled = false;
    for (let i = 0; i < dripCount; i++) {
      this.caveDripActors.push({
        ox: (r() - 0.5) * 30,
        oy: r() * 6.5,
        oz: (r() - 0.5) * 30,
        speed: 3.4 + r() * 2.2,
        phase: r() * Math.PI * 2,
        radius: 0,
        scale: 0.75 + r() * 0.55,
      });
    }
    this.caveGroup.add(this.caveDrips);

    // 12. Part 6 Scenic Horizon Peaks, Sun Rays, Town Banners & Cave Crystal Shimmer
    this.scenicExpansion = new WorldScenicExpansion(quality);
    this.group.add(this.scenicExpansion.surfaceGroup);
    this.caveGroup.add(this.scenicExpansion.caveGroup);
  }

  public update(
    focusX: number,
    focusZ: number,
    elapsed: number,
    isSurface: boolean,
    inDesert: boolean,
    nightMix: number,
    skyTint: THREE.Color,
    mood: AmbientRegionMood = inDesert ? 'desert' : 'eldoria',
    floorId = 0,
    flags?: { ambientLife?: boolean; weather?: boolean },
    dt = 1 / 60
  ): void {
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(0.05, dt) : 1 / 60;
    const weatherFade = 1 - Math.exp(-4.8 * safeDt);
    const rainFade = 1 - Math.exp(-3.6 * safeDt);
    const showLife = flags?.ambientLife !== false;
    const showWeather = flags?.weather !== false;
    this.group.visible = isSurface && (showLife || showWeather);
    this.caveGroup.visible = !isSurface && showLife;
    if (!isSurface) {
      if (showLife && this.caveMotes && this.caveMoteMat) {
        const inEgyptTomb = focusZ <= -114;
        const moteHex = inEgyptTomb
          ? 0xfbbf24
          : floorId <= -3
          ? 0xfb923c
          : floorId === -2
          ? 0xc4b5fd
          : 0x7dd3fc;
        if (this.lastCaveMoteHex !== moteHex) {
          this.lastCaveMoteHex = moteHex;
          this.caveMoteMat.color.setHex(moteHex);
        }
        this.caveMoteMat.opacity = inEgyptTomb ? 0.56 : 0.64;
        for (let i = 0; i < this.caveMoteActors.length; i++) {
          const a = this.caveMoteActors[i];
          const t = elapsed * a.speed + a.phase;
          _ambDummy.position.set(
            focusX + a.ox + Math.sin(t) * a.radius,
            a.oy + Math.cos(t * 1.3) * 0.55,
            focusZ + a.oz + Math.cos(t * 0.85) * a.radius
          );
          _ambDummy.rotation.set(0, t, 0);
          _ambDummy.scale.setScalar(a.scale * (0.65 + Math.sin(elapsed * 2.4 + a.phase) * 0.35));
          _ambDummy.updateMatrix();
          this.caveMotes.setMatrixAt(i, _ambDummy.matrix);
        }
        this.caveMotes.instanceMatrix.needsUpdate = true;
      }
      if (showLife && this.caveDrips) {
        for (let i = 0; i < this.caveDripActors.length; i++) {
          const d = this.caveDripActors[i];
          const fall = ((d.oy - elapsed * d.speed) % 6.8 + 6.8) % 6.8;
          _ambDummy.position.set(focusX + d.ox, 0.12 + fall, focusZ + d.oz);
          _ambDummy.rotation.set(0, 0, 0);
          _ambDummy.scale.set(d.scale, d.scale * (fall < 0.35 ? 0.5 : 1.15), d.scale);
          _ambDummy.updateMatrix();
          this.caveDrips.setMatrixAt(i, _ambDummy.matrix);
        }
        this.caveDrips.instanceMatrix.needsUpdate = true;
      }
      return;
    }

    // Birds circle high gently (roost during deep night)
    if (this.birds) {
      this.birds.visible = showLife && nightMix < 0.72;
      if (this.birds.visible) {
        for (let i = 0; i < this.birdActors.length; i++) {
          const a = this.birdActors[i];
          const ang = elapsed * a.speed + a.phase;
          const px = focusX + a.ox + Math.cos(ang) * a.radius;
          const pz = focusZ + a.oz + Math.sin(ang) * a.radius;
          const flap = 0.72 + Math.sin(elapsed * 7.5 + a.phase * 3) * 0.42;
          _ambDummy.position.set(px, a.oy + Math.sin(elapsed * 1.1 + a.phase) * 0.8, pz);
          _ambDummy.rotation.set(0, -ang, Math.sin(ang) * 0.14);
          _ambDummy.scale.set(a.scale, a.scale * flap, a.scale);
          _ambDummy.updateMatrix();
          this.birds.setMatrixAt(i, _ambDummy.matrix);
        }
        this.birds.instanceMatrix.needsUpdate = true;
      }
    }

    // Butterflies visible during day (less at deep night)
    if (this.butterflies) {
      this.butterflies.visible = showLife && nightMix < 0.72;
      if (this.butterflies.visible) {
        for (let i = 0; i < this.butterflyActors.length; i++) {
          const a = this.butterflyActors[i];
          const t = elapsed * a.speed + a.phase;
          const px = focusX + a.ox + Math.sin(t) * a.radius;
          const pz = focusZ + a.oz + Math.cos(t * 1.3) * a.radius;
          const py = a.oy + Math.sin(t * 2.4) * 0.45;
          const flutter = 0.35 + Math.abs(Math.sin(elapsed * 16 + a.phase)) * 0.75;
          _ambDummy.position.set(px, py, pz);
          _ambDummy.rotation.set(0.2, t, 0.25);
          _ambDummy.scale.set(a.scale * flutter, a.scale, a.scale);
          _ambDummy.updateMatrix();
          this.butterflies.setMatrixAt(i, _ambDummy.matrix);
        }
        this.butterflies.instanceMatrix.needsUpdate = true;
      }
    }

    // Fireflies emerge gently at dusk/night
    if (this.fireflies && this.fireflyMat) {
      const fOp = showLife ? Math.max(0, Math.min(0.88, (nightMix - 0.18) * 1.35)) : 0;
      this.fireflyMat.opacity = fOp;
      this.fireflies.visible = showLife && fOp > 0.03;
      if (this.fireflies.visible) {
        for (let i = 0; i < this.fireflyActors.length; i++) {
          const a = this.fireflyActors[i];
          const t = elapsed * a.speed + a.phase;
          const pulse = 0.55 + Math.sin(elapsed * 3.8 + a.phase * 2.7) * 0.45;
          _ambDummy.position.set(
            focusX + a.ox + Math.sin(t) * a.radius,
            a.oy + Math.cos(t * 1.6) * 0.65,
            focusZ + a.oz + Math.cos(t * 0.8) * a.radius
          );
          _ambDummy.rotation.set(0, t, 0);
          _ambDummy.scale.setScalar(a.scale * pulse);
          _ambDummy.updateMatrix();
          this.fireflies.setMatrixAt(i, _ambDummy.matrix);
        }
        this.fireflies.instanceMatrix.needsUpdate = true;
      }
    }

    // Drifting golden desert dust motes (Egypt & North Desert)
    if (this.desertDust && this.desertDustMat) {
      const dOp = showWeather && inDesert ? 0.42 : 0.0;
      if (dOp > 0 || this.desertDustMat.opacity > 0.005) {
        this.desertDustMat.opacity += (dOp - this.desertDustMat.opacity) * weatherFade;
      } else {
        this.desertDustMat.opacity = 0;
      }
      this.desertDust.visible = showWeather && this.desertDustMat.opacity > 0.02;
      if (this.desertDust.visible) {
        for (let i = 0; i < this.dustActors.length; i++) {
          const a = this.dustActors[i];
          const span = 44;
          const dx = ((a.ox + elapsed * a.speed) % span + span) % span - span * 0.5;
          const dz = ((a.oz + elapsed * a.speed * 0.35) % span + span) % span - span * 0.5;
          _ambDummy.position.set(
            focusX + dx,
            a.oy + Math.sin(elapsed * 0.9 + a.phase) * 0.55,
            focusZ + dz
          );
          _ambDummy.rotation.set(0, elapsed * 0.8 + a.phase, 0.3);
          _ambDummy.scale.setScalar(a.scale);
          _ambDummy.updateMatrix();
          this.desertDust.setMatrixAt(i, _ambDummy.matrix);
        }
        this.desertDust.instanceMatrix.needsUpdate = true;
      }
    }

    // Falling sunlit meadow/canopy leaves in Eldoria, Sylvaris & golden Aurelion gardens
    if (this.leaves && this.leafMat) {
      const inLeafyArea =
        showLife &&
        ((mood === 'eldoria' && Math.hypot(focusX, focusZ) < 110) ||
          mood === 'sylvaris' ||
          mood === 'aurelion');
      const lOp = inLeafyArea ? (mood === 'sylvaris' ? 0.82 : 0.72) * (1 - nightMix * 0.5) : 0.0;
      this.leafMat.color.setHex(
        mood === 'aurelion' ? 0xfde68a : mood === 'sylvaris' ? 0x6ee7b7 : 0xa8c66c
      );
      if (lOp > 0 || this.leafMat.opacity > 0.005) {
        this.leafMat.opacity += (lOp - this.leafMat.opacity) * weatherFade;
      } else {
        this.leafMat.opacity = 0;
      }
      this.leaves.visible = showLife && this.leafMat.opacity > 0.02;
      if (this.leaves.visible) {
        for (let i = 0; i < this.leafActors.length; i++) {
          const a = this.leafActors[i];
          const drop = ((a.oy - elapsed * a.speed) % 8.5 + 8.5) % 8.5;
          const swayX = Math.sin(elapsed * 1.4 + a.phase) * 1.1;
          const swayZ = Math.cos(elapsed * 1.1 + a.phase) * 0.9;
          _ambDummy.position.set(focusX + a.ox + swayX, 0.2 + drop, focusZ + a.oz + swayZ);
          _ambDummy.rotation.set(elapsed * 1.8 + a.phase, elapsed * 1.3, Math.sin(elapsed * 2 + a.phase));
          _ambDummy.scale.setScalar(a.scale);
          _ambDummy.updateMatrix();
          this.leaves.setMatrixAt(i, _ambDummy.matrix);
        }
        this.leaves.instanceMatrix.needsUpdate = true;
      }
    }

    // High-altitude drifting clouds ring tracks camera XZ and shifts softly with time/biome
    if (this.clouds && this.cloudMat) {
      this.clouds.visible = showWeather;
      if (showWeather) {
        this.clouds.position.set(focusX, 0, focusZ);
        this.clouds.rotation.y = elapsed * 0.008;
        this.cloudMat.color.copy(skyTint);
        this.cloudMat.opacity =
          mood === 'desert' ? 0.28 : mood === 'darkwood' || mood === 'marsh' ? 0.34 : 0.42 * (1 - nightMix * 0.35);
      }
    }

    // Snow flurries strictly in Frostpeak, Ice Continent & Frosthaven (never in sunny/desert/emerald/gothic regions)
    if (this.snow && this.snowMat) {
      const inIceBiome =
        mood === 'frostpeak' ||
        (focusX >= 680 && focusX <= 996 && focusZ > -114) ||
        (focusX >= 708 && focusX <= 984 && focusZ >= -344 && focusZ <= -128);
      const targetOp = showWeather && inIceBiome ? 0.88 : 0.0;
      if (targetOp > 0 || this.snowMat.opacity > 0.005) {
        this.snowMat.opacity += (targetOp - this.snowMat.opacity) * weatherFade;
      } else {
        this.snowMat.opacity = 0;
      }
      this.snow.visible = showWeather && this.snowMat.opacity > 0.02;
      if (this.snow.visible) {
        for (let i = 0; i < this.snowActors.length; i++) {
          const a = this.snowActors[i];
          const drop = ((a.oy - elapsed * a.speed) % 12 + 12) % 12;
          _ambDummy.position.set(
            focusX + a.ox + Math.sin(elapsed * 1.1 + a.phase) * 1.6,
            0.3 + drop,
            focusZ + a.oz + Math.cos(elapsed * 0.9 + a.phase) * 1.4
          );
          _ambDummy.rotation.set(elapsed + a.phase, elapsed * 0.6, 0);
          _ambDummy.scale.setScalar(a.scale);
          _ambDummy.updateMatrix();
          this.snow.setMatrixAt(i, _ambDummy.matrix);
        }
        this.snow.instanceMatrix.needsUpdate = true;
      }
    }

    // Rising embers in Infernal Caldera
    if (this.embers && this.emberMat) {
      const targetOp = showWeather && mood === 'caldera' ? 0.88 : 0.0;
      if (targetOp > 0 || this.emberMat.opacity > 0.005) {
        this.emberMat.opacity += (targetOp - this.emberMat.opacity) * weatherFade;
      } else {
        this.emberMat.opacity = 0;
      }
      this.embers.visible = showWeather && this.emberMat.opacity > 0.02;
      if (this.embers.visible) {
        for (let i = 0; i < this.emberActors.length; i++) {
          const a = this.emberActors[i];
          const rise = ((a.oy + elapsed * a.speed) % 9 + 9) % 9;
          _ambDummy.position.set(
            focusX + a.ox + Math.sin(elapsed * 1.8 + a.phase) * 1.2,
            0.3 + rise,
            focusZ + a.oz + Math.cos(elapsed * 1.4 + a.phase) * 1.1
          );
          _ambDummy.rotation.set(0, elapsed * 2 + a.phase, 0);
          _ambDummy.scale.setScalar(a.scale * (0.65 + (1 - rise / 9) * 0.6));
          _ambDummy.updateMatrix();
          this.embers.setMatrixAt(i, _ambDummy.matrix);
        }
        this.embers.instanceMatrix.needsUpdate = true;
      }
    }

    // Luminous drifting spores / wisps in Venomfang Marsh, Darkwood, Sylvaris & haunted Dreadmoor
    if (this.spores && this.sporeMat) {
      const targetOp = showWeather
        ? mood === 'marsh'
          ? 0.78
          : mood === 'dreadmoor'
          ? 0.72
          : mood === 'darkwood'
          ? 0.65
          : mood === 'sylvaris'
          ? 0.42
          : 0.0
        : 0.0;
      if (targetOp > 0 || this.sporeMat.opacity > 0.005) {
        this.sporeMat.opacity += (targetOp - this.sporeMat.opacity) * weatherFade;
      } else {
        this.sporeMat.opacity = 0;
      }
      this.spores.visible = showWeather && this.sporeMat.opacity > 0.02;
      if (this.spores.visible) {
        const spHex =
          mood === 'marsh'
            ? 0xa3e635
            : mood === 'dreadmoor'
            ? 0xc084fc
            : mood === 'sylvaris'
            ? 0x6ee7b7
            : 0x5eead4;
        if (this.lastSporeHex !== spHex) {
          this.lastSporeHex = spHex;
          this.sporeMat.color.setHex(spHex);
        }
        for (let i = 0; i < this.sporeActors.length; i++) {
          const a = this.sporeActors[i];
          const t = elapsed * a.speed + a.phase;
          _ambDummy.position.set(
            focusX + a.ox + Math.sin(t) * a.radius,
            a.oy + Math.cos(t * 1.2) * 0.75,
            focusZ + a.oz + Math.cos(t * 0.9) * a.radius
          );
          _ambDummy.rotation.set(0, t, 0);
          _ambDummy.scale.setScalar(a.scale * (0.7 + Math.sin(elapsed * 2.6 + a.phase) * 0.3));
          _ambDummy.updateMatrix();
          this.spores.setMatrixAt(i, _ambDummy.matrix);
        }
        this.spores.instanceMatrix.needsUpdate = true;
      }
    }

    // Light coastal sea-mist breeze / drizzle on open harbor regions (subtle, never obstructive)
    if (this.drizzle && this.drizzleMat) {
      const isCoastalRain =
        showWeather && (mood === 'solis' || mood === 'aetherport') && Math.sin(elapsed * 0.045) > 0.45;
      const targetOp = isCoastalRain ? 0.24 : 0.0;
      if (targetOp > 0 || this.drizzleMat.opacity > 0.005) {
        this.drizzleMat.opacity += (targetOp - this.drizzleMat.opacity) * rainFade;
      } else {
        this.drizzleMat.opacity = 0;
      }
      this.drizzle.visible = showWeather && this.drizzleMat.opacity > 0.02;
      if (this.drizzle.visible) {
        for (let i = 0; i < this.drizzleActors.length; i++) {
          const a = this.drizzleActors[i];
          const drop = ((a.oy - elapsed * a.speed) % 14 + 14) % 14;
          _ambDummy.position.set(focusX + a.ox, 0.5 + drop, focusZ + a.oz);
          _ambDummy.rotation.set(0, 0, 0.14);
          _ambDummy.scale.setScalar(a.scale);
          _ambDummy.updateMatrix();
          this.drizzle.setMatrixAt(i, _ambDummy.matrix);
        }
        this.drizzle.instanceMatrix.needsUpdate = true;
      }
    }

    this.scenicExpansion.update(
      focusX,
      focusZ,
      elapsed,
      isSurface,
      inDesert,
      nightMix,
      skyTint,
      showLife,
      showWeather,
      mood
    );
  }

  public dispose(): void {
    this.scenicExpansion.dispose();
    this.disposables.geo.forEach((g) => g.dispose());
    this.disposables.mat.forEach((m) => m.dispose());
    this.disposables.tex.forEach((t) => t.dispose());
  }
}

export interface CaveDepthPalette {
  mushroomColors: [number, number, number];
  glowColor: number;
  glowOpacity: number;
  moteColor: number;
}

/**
 * Distinct bioluminescent & ambient color grading per underground floor depth.
 */
export function getCaveDepthPalette(floorId: number): CaveDepthPalette {
  if (floorId <= -3) {
    return {
      mushroomColors: [0xf59e0b, 0xfb7185, 0xc084fc],
      glowColor: 0xf59e0b,
      glowOpacity: 0.46,
      moteColor: 0xfb923c,
    };
  }
  if (floorId === -2) {
    return {
      mushroomColors: [0x2dd4bf, 0xa78bfa, 0x67e8f9],
      glowColor: 0x8b5cf6,
      glowOpacity: 0.44,
      moteColor: 0xc4b5fd,
    };
  }
  return {
    mushroomColors: [0x34d399, 0x38bdf8, 0x6ee7b7],
    glowColor: 0x38bdf8,
    glowOpacity: 0.42,
    moteColor: 0x7dd3fc,
  };
}

/**
 * Standalone radial glow texture for underground additive crystal/torch pools.
 */
export function createCaveGlowPoolTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas2D(128, 128);
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    g.addColorStop(0.35, 'rgba(255, 255, 255, 0.45)');
    g.addColorStop(0.75, 'rgba(255, 255, 255, 0.12)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export type CaveTheme = 'egypt_tomb' | 'lava' | 'swamp' | 'bone_crypt' | 'crystal' | 'mine';

export interface CaveThemePalette {
  crystalHex: number;
  glowHex: number;
  rockTintHex: number;
  bannerHex: number;
  runeHex: number;
}

/**
 * Classifies an underground coordinate (world x, z) into its visual cave theme.
 * Used purely for additive decoration/lighting — never modifies layout or gameplay.
 */
export function classifyCaveTheme(x: number, z: number): CaveTheme {
  if (z <= -114) {
    // Under-Dune Crystal Tunnel (world x: 76..96) gets shimmering crystal accents
    if (x >= 72 && x <= 100 && z <= -155 && z >= -392) return 'crystal';
    return 'egypt_tomb';
  }
  // Dragon Lairs (x: -40..40, z: 48..110) & Deep Demon Caves (x: 48..132, z: 48..92)
  if (z >= 46 && x >= -44 && x <= 136) return 'lava';
  // Undead Crypts & Vampire Tombs (west side x <= -48)
  if (x <= -48 && z >= -32) return 'bone_crypt';
  // Ancient Magical Ruins (northwest x <= -48, z <= -48)
  if (x <= -48 && z < -32) return 'crystal';
  // Venomfang Spider Caves (northeast x >= 48, z <= -44) & Coastal Sea Caves (x >= 210)
  if ((x >= 46 && z <= -44) || x >= 205) return 'swamp';
  // Goblin, Troll, Orc & Minotaur tunnels
  return 'mine';
}

export function getCaveThemePalette(theme: CaveTheme): CaveThemePalette {
  switch (theme) {
    case 'egypt_tomb':
      return {
        crystalHex: 0xfbbf24,
        glowHex: 0xffb347,
        rockTintHex: 0xd4a66a,
        bannerHex: 0xd97706,
        runeHex: 0xfde68a,
      };
    case 'lava':
      return {
        crystalHex: 0xf97316,
        glowHex: 0xff6b2b,
        rockTintHex: 0x5c3832,
        bannerHex: 0x991b1b,
        runeHex: 0xfb923c,
      };
    case 'swamp':
      return {
        crystalHex: 0x34d399,
        glowHex: 0x2dd4bf,
        rockTintHex: 0x456254,
        bannerHex: 0x166534,
        runeHex: 0x86efac,
      };
    case 'bone_crypt':
      return {
        crystalHex: 0xc084fc,
        glowHex: 0x9d7ae8,
        rockTintHex: 0x6b7280,
        bannerHex: 0x7f1d1d,
        runeHex: 0xe2e8f0,
      };
    case 'crystal':
      return {
        crystalHex: 0x38bdf8,
        glowHex: 0x60a5fa,
        rockTintHex: 0x475569,
        bannerHex: 0x1d4ed8,
        runeHex: 0x67e8f9,
      };
    case 'mine':
    default:
      return {
        crystalHex: 0xfbbf24,
        glowHex: 0xffa94d,
        rockTintHex: 0x6d5a4a,
        bannerHex: 0xb45309,
        runeHex: 0xfcd34d,
      };
  }
}

export interface CaveBeautifyOptions {
  floorId: number;
  targetGroup: THREE.Group;
  /** Optional group receiving emissive flames, torches, candles & glow pools so Lighting toggle hides them cleanly */
  lampTargetGroup?: THREE.Group;
  caveWalls: { x: number; y: number; z: number; h?: number; rot?: number; scale?: number }[];
  bioCrystals: { x: number; y: number; z: number; rot?: number; scale?: number }[];
  torchPositions: THREE.Vector3[];
  quality: GraphicsQuality;
  rockMat: THREE.Material;
  disposableGeos: THREE.BufferGeometry[];
  disposableMats: THREE.Material[];
  disposableTexs?: THREE.Texture[];
}

export interface CaveBeautifyResult {
  mushrooms: number;
  stalactites: number;
  rubble: number;
  glowPools: number;
  tombBraziers: number;
  stalagmites: number;
  torches: number;
  candles: number;
  sarcophagi: number;
  hieroglyphs: number;
  pillars: number;
  props: number;
  cobwebs: number;
  hangingRoots: number;
  runes: number;
}

/**
 * Populates additive, zero-collision instanced cave scenery for an underground floor:
 * - Depth-coded glowing mushroom clusters beside crystals
 * - High-rim hanging stalactites & wall-edge stalagmites (never blocking paths)
 * - Subtle floor rubble pebbles along cavern edges
 * - Soft additive ground glow pools (zero real lights) under crystals & torches
 * - Warm Egyptian tomb gilded braziers, hieroglyph wall tablets & sarcophagi
 * - Standing iron torches, candle clusters, carved pillars, crates/barrels/urns,
 *   cobwebs, hanging roots & arcane rune circles themed per cave network
 */
export function populateCaveBeautification(opts: CaveBeautifyOptions): CaveBeautifyResult {
  const {
    floorId,
    targetGroup,
    lampTargetGroup,
    caveWalls,
    bioCrystals,
    torchPositions,
    quality,
    rockMat,
    disposableGeos,
    disposableMats,
    disposableTexs,
  } = opts;
  const lampGroup = lampTargetGroup ?? targetGroup;
  const palette = getCaveDepthPalette(floorId);
  const r = seededRand(90017 + Math.abs(floorId) * 4129);
  let mushroomsCount = 0;
  let stalactitesCount = 0;
  let rubbleCount = 0;
  let glowPoolsCount = 0;
  let tombBraziersCount = 0;
  let stalagmitesCount = 0;
  let torchesCount = 0;
  let candlesCount = 0;
  let sarcophagiCount = 0;
  let hieroglyphsCount = 0;
  let pillarsCount = 0;
  let propsCount = 0;
  let cobwebsCount = 0;
  let hangingRootsCount = 0;
  let runesCount = 0;

  // 1. Depth-coded & theme-tinted glowing mushroom clusters hugging crystal bases (zero collision)
  const mushCap =
    quality === 'low'
      ? Math.min(72, bioCrystals.length)
      : quality === 'medium'
      ? Math.min(180, bioCrystals.length * 2)
      : Math.min(320, bioCrystals.length * 2);
  if (mushCap > 0 && bioCrystals.length > 0) {
    const stemGeo = new THREE.CylinderGeometry(0.032, 0.046, 0.24, 5);
    stemGeo.translate(0, 0.12, 0);
    const capGeo = new THREE.ConeGeometry(0.14, 0.13, 6);
    capGeo.translate(0, 0.26, 0);
    const stemMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85, metalness: 0.02 });
    const capMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    disposableGeos.push(stemGeo, capGeo);
    disposableMats.push(stemMat, capMat);
    const stemInst = new THREE.InstancedMesh(stemGeo, stemMat, mushCap);
    const capInst = new THREE.InstancedMesh(capGeo, capMat, mushCap);
    for (let i = 0; i < mushCap; i++) {
      const bc = bioCrystals[i % bioCrystals.length];
      const theme = classifyCaveTheme(bc.x, bc.z);
      const tPal = getCaveThemePalette(theme);
      const ang = r() * Math.PI * 2;
      const dist = 0.22 + r() * 0.42;
      const sc = 0.65 + r() * 0.72;
      _ambDummy.position.set(bc.x + Math.cos(ang) * dist, 0, bc.z + Math.sin(ang) * dist);
      _ambDummy.rotation.set((r() - 0.5) * 0.14, ang, (r() - 0.5) * 0.14);
      _ambDummy.scale.setScalar(sc);
      _ambDummy.updateMatrix();
      stemInst.setMatrixAt(i, _ambDummy.matrix);
      capInst.setMatrixAt(i, _ambDummy.matrix);
      _ambColor.setHex(
        theme === 'egypt_tomb'
          ? i % 2 === 0
            ? 0xfbbf24
            : 0xd97706
          : i % 3 === 0
          ? tPal.crystalHex
          : palette.mushroomColors[i % palette.mushroomColors.length]
      );
      capInst.setColorAt(i, _ambColor);
    }
    stemInst.instanceMatrix.needsUpdate = true;
    capInst.instanceMatrix.needsUpdate = true;
    if (capInst.instanceColor) capInst.instanceColor.needsUpdate = true;
    stemInst.computeBoundingSphere();
    capInst.computeBoundingSphere();
    targetGroup.add(stemInst, capInst);
    mushroomsCount = mushCap;
  }

  // 2. High hanging stalactites along cave wall tops (tips stay >= 3.2m high)
  if (quality !== 'low' && caveWalls.length > 0) {
    const maxStal = quality === 'medium' ? 180 : 380;
    const stride = Math.max(1, Math.floor(caveWalls.length / maxStal));
    const chosen: { x: number; y: number; z: number; h: number }[] = [];
    for (let i = 0; i < caveWalls.length && chosen.length < maxStal; i += stride) {
      chosen.push({
        x: caveWalls[i].x,
        y: caveWalls[i].y,
        z: caveWalls[i].z,
        h: caveWalls[i].h ?? 4.35,
      });
    }
    if (chosen.length > 0) {
      const stalGeo = new THREE.ConeGeometry(0.22, 1.0, 5);
      stalGeo.rotateX(Math.PI);
      stalGeo.translate(0, -0.5, 0);
      disposableGeos.push(stalGeo);
      const stalInst = new THREE.InstancedMesh(stalGeo, rockMat, chosen.length);
      for (let i = 0; i < chosen.length; i++) {
        const w = chosen[i];
        const len = 0.55 + r() * 0.7;
        _ambDummy.position.set(w.x + (r() - 0.5) * 0.65, w.y + w.h + 0.12, w.z + (r() - 0.5) * 0.65);
        _ambDummy.rotation.set(0, r() * Math.PI * 2, 0);
        _ambDummy.scale.set(0.75 + r() * 0.55, len, 0.75 + r() * 0.55);
        _ambDummy.updateMatrix();
        stalInst.setMatrixAt(i, _ambDummy.matrix);
      }
      stalInst.instanceMatrix.needsUpdate = true;
      stalInst.computeBoundingSphere();
      targetGroup.add(stalInst);
      stalactitesCount = chosen.length;
    }
  }

  // 2B. Wall-hugging stalagmites (tinted per cave theme, never blocking center paths)
  if (quality !== 'low' && bioCrystals.length > 0) {
    const stagCap = Math.min(quality === 'medium' ? 110 : 210, bioCrystals.length * 2);
    const stagGeo = new THREE.ConeGeometry(0.2, 1.0, 5);
    stagGeo.translate(0, 0.5, 0);
    const stagMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.04 });
    disposableGeos.push(stagGeo);
    disposableMats.push(stagMat);
    const stagInst = new THREE.InstancedMesh(stagGeo, stagMat, stagCap);
    for (let i = 0; i < stagCap; i++) {
      const bc = bioCrystals[i % bioCrystals.length];
      const theme = classifyCaveTheme(bc.x, bc.z);
      const tPal = getCaveThemePalette(theme);
      const rot = bc.rot ?? r() * Math.PI * 2;
      const side = i % 2 === 0 ? 1 : -1;
      _ambDummy.position.set(bc.x + Math.cos(rot) * 0.55 * side, 0, bc.z - Math.sin(rot) * 0.55 * side);
      _ambDummy.rotation.set((r() - 0.5) * 0.08, r() * Math.PI * 2, (r() - 0.5) * 0.08);
      _ambDummy.scale.set(0.75 + r() * 0.65, 0.45 + r() * 0.9, 0.75 + r() * 0.65);
      _ambDummy.updateMatrix();
      stagInst.setMatrixAt(i, _ambDummy.matrix);
      _ambColor.setHex(tPal.rockTintHex);
      stagInst.setColorAt(i, _ambColor);
    }
    stagInst.instanceMatrix.needsUpdate = true;
    if (stagInst.instanceColor) stagInst.instanceColor.needsUpdate = true;
    stagInst.computeBoundingSphere();
    targetGroup.add(stagInst);
    stalagmitesCount = stagCap;
  }

  // 3. Flattened rubble pebbles along cavern crystal bases for tactile ground variation
  if (quality !== 'low' && bioCrystals.length > 0) {
    const rubCap = Math.min(quality === 'medium' ? 160 : 280, bioCrystals.length * 2);
    const rubGeo = new THREE.DodecahedronGeometry(0.18, 0);
    rubGeo.scale(1.25, 0.34, 1.05);
    disposableGeos.push(rubGeo);
    const rubInst = new THREE.InstancedMesh(rubGeo, rockMat, rubCap);
    for (let i = 0; i < rubCap; i++) {
      const bc = bioCrystals[i % bioCrystals.length];
      const ang = r() * Math.PI * 2;
      const d = 0.3 + r() * 0.68;
      _ambDummy.position.set(bc.x + Math.cos(ang) * d, 0.03, bc.z + Math.sin(ang) * d);
      _ambDummy.rotation.set(0, r() * Math.PI * 2, 0);
      _ambDummy.scale.setScalar(0.65 + r() * 0.95);
      _ambDummy.updateMatrix();
      rubInst.setMatrixAt(i, _ambDummy.matrix);
    }
    rubInst.instanceMatrix.needsUpdate = true;
    rubInst.computeBoundingSphere();
    targetGroup.add(rubInst);
    rubbleCount = rubCap;
  }

  // 4. Egyptian Tomb gilded braziers, hieroglyph wall tablets & sarcophagi (z <= -114)
  const egyptSpots = bioCrystals.filter((bc) => bc.z <= -114);
  if (egyptSpots.length > 0) {
    const brCap = Math.min(quality === 'low' ? 12 : 34, egyptSpots.length);
    const stride = Math.max(1, Math.floor(egyptSpots.length / brCap));
    const chosen: typeof egyptSpots = [];
    for (let i = 0; i < egyptSpots.length && chosen.length < brCap; i += stride) {
      chosen.push(egyptSpots[i]);
    }
    const baseGeo = new THREE.CylinderGeometry(0.18, 0.28, 0.72, 6);
    baseGeo.translate(0, 0.36, 0);
    const bowlGeo = new THREE.CylinderGeometry(0.36, 0.18, 0.24, 6);
    bowlGeo.translate(0, 0.84, 0);
    const flameGeo = new THREE.OctahedronGeometry(0.18, 0);
    flameGeo.translate(0, 1.06, 0);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x8b6b3e, roughness: 0.82, metalness: 0.12 });
    const bowlMat = new THREE.MeshStandardMaterial({ color: 0xd4a64a, roughness: 0.42, metalness: 0.65 });
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
    disposableGeos.push(baseGeo, bowlGeo, flameGeo);
    disposableMats.push(baseMat, bowlMat, flameMat);
    const baseInst = new THREE.InstancedMesh(baseGeo, baseMat, chosen.length);
    const bowlInst = new THREE.InstancedMesh(bowlGeo, bowlMat, chosen.length);
    const flameInst = new THREE.InstancedMesh(flameGeo, flameMat, chosen.length);
    for (let i = 0; i < chosen.length; i++) {
      const sp = chosen[i];
      const rot = sp.rot ?? 0;
      const side = i % 2 === 0 ? 1 : -1;
      const bx = sp.x + Math.cos(rot) * 0.62 * side;
      const bz = sp.z - Math.sin(rot) * 0.62 * side;
      _ambDummy.position.set(bx, 0, bz);
      _ambDummy.rotation.set(0, rot, 0);
      _ambDummy.scale.setScalar(1);
      _ambDummy.updateMatrix();
      baseInst.setMatrixAt(i, _ambDummy.matrix);
      bowlInst.setMatrixAt(i, _ambDummy.matrix);
      flameInst.setMatrixAt(i, _ambDummy.matrix);
    }
    baseInst.instanceMatrix.needsUpdate = true;
    bowlInst.instanceMatrix.needsUpdate = true;
    flameInst.instanceMatrix.needsUpdate = true;
    baseInst.computeBoundingSphere();
    bowlInst.computeBoundingSphere();
    flameInst.computeBoundingSphere();
    targetGroup.add(baseInst, bowlInst);
    lampGroup.add(flameInst);
    tombBraziersCount = chosen.length;

    // 4B. Carved Hieroglyph Wall Tablets (gold-etched sandstone panels mounted high beside tomb walls)
    const tabletCap = Math.min(quality === 'low' ? 10 : 32, egyptSpots.length);
    const tabGeo = new THREE.BoxGeometry(0.95, 1.35, 0.12);
    const tabMat = new THREE.MeshStandardMaterial({ color: 0xc8a464, roughness: 0.72, metalness: 0.18 });
    const glyphGeo = new THREE.BoxGeometry(0.68, 0.92, 0.14);
    const glyphMat = new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xd97706,
      emissiveIntensity: 0.45,
      roughness: 0.4,
      metalness: 0.55,
    });
    disposableGeos.push(tabGeo, glyphGeo);
    disposableMats.push(tabMat, glyphMat);
    const tabInst = new THREE.InstancedMesh(tabGeo, tabMat, tabletCap);
    const glyphInst = new THREE.InstancedMesh(glyphGeo, glyphMat, tabletCap);
    for (let i = 0; i < tabletCap; i++) {
      const sp = egyptSpots[Math.floor((i * egyptSpots.length) / tabletCap)];
      _ambDummy.position.set(sp.x, 1.9, sp.z);
      _ambDummy.rotation.set(0, sp.rot ?? 0, 0);
      _ambDummy.scale.setScalar(1);
      _ambDummy.updateMatrix();
      tabInst.setMatrixAt(i, _ambDummy.matrix);
      glyphInst.setMatrixAt(i, _ambDummy.matrix);
    }
    tabInst.instanceMatrix.needsUpdate = true;
    glyphInst.instanceMatrix.needsUpdate = true;
    tabInst.computeBoundingSphere();
    glyphInst.computeBoundingSphere();
    targetGroup.add(tabInst, glyphInst);
    hieroglyphsCount = tabletCap;
  }

  // 4C. Standing Iron Torches & Candle Clusters along tunnels (zero real lights, instanced!)
  if (bioCrystals.length > 0) {
    const torchCap = Math.min(quality === 'low' ? 12 : quality === 'medium' ? 28 : 48, bioCrystals.length);
    const tPostGeo = new THREE.CylinderGeometry(0.045, 0.065, 1.48, 6);
    tPostGeo.translate(0, 0.74, 0);
    const tCupGeo = new THREE.CylinderGeometry(0.14, 0.07, 0.16, 6);
    tCupGeo.translate(0, 1.54, 0);
    const tFlameGeo = new THREE.ConeGeometry(0.11, 0.28, 6);
    tFlameGeo.translate(0, 1.72, 0);
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x262932, roughness: 0.72, metalness: 0.45 });
    const tFlameMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
    disposableGeos.push(tPostGeo, tCupGeo, tFlameGeo);
    disposableMats.push(ironMat, tFlameMat);
    const tPostInst = new THREE.InstancedMesh(tPostGeo, ironMat, torchCap);
    const tCupInst = new THREE.InstancedMesh(tCupGeo, ironMat, torchCap);
    const tFlameInst = new THREE.InstancedMesh(tFlameGeo, tFlameMat, torchCap);
    const stride = Math.max(1, Math.floor(bioCrystals.length / torchCap));
    for (let i = 0; i < torchCap; i++) {
      const bc = bioCrystals[(i * stride) % bioCrystals.length];
      const rot = bc.rot ?? 0;
      const side = i % 2 === 0 ? -1 : 1;
      _ambDummy.position.set(bc.x + Math.cos(rot) * 0.48 * side, 0, bc.z - Math.sin(rot) * 0.48 * side);
      _ambDummy.rotation.set(0, rot, 0);
      _ambDummy.scale.setScalar(1);
      _ambDummy.updateMatrix();
      tPostInst.setMatrixAt(i, _ambDummy.matrix);
      tCupInst.setMatrixAt(i, _ambDummy.matrix);
      tFlameInst.setMatrixAt(i, _ambDummy.matrix);
    }
    tPostInst.instanceMatrix.needsUpdate = true;
    tCupInst.instanceMatrix.needsUpdate = true;
    tFlameInst.instanceMatrix.needsUpdate = true;
    tPostInst.computeBoundingSphere();
    tCupInst.computeBoundingSphere();
    tFlameInst.computeBoundingSphere();
    targetGroup.add(tPostInst, tCupInst);
    lampGroup.add(tFlameInst);
    torchesCount = torchCap;

    // Candle clusters hugging floor edges
    const candleCap = Math.min(quality === 'low' ? 14 : 36, bioCrystals.length);
    const cWaxGeo = new THREE.CylinderGeometry(0.055, 0.06, 0.28, 6);
    cWaxGeo.translate(0, 0.14, 0);
    const cFlameGeo = new THREE.SphereGeometry(0.055, 6, 5);
    cFlameGeo.translate(0, 0.34, 0);
    const waxMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.68, metalness: 0.02 });
    const cFlameMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    disposableGeos.push(cWaxGeo, cFlameGeo);
    disposableMats.push(waxMat, cFlameMat);
    const waxInst = new THREE.InstancedMesh(cWaxGeo, waxMat, candleCap);
    const cFlameInst = new THREE.InstancedMesh(cFlameGeo, cFlameMat, candleCap);
    for (let i = 0; i < candleCap; i++) {
      const bc = bioCrystals[(i * Math.max(1, Math.floor(bioCrystals.length / candleCap))) % bioCrystals.length];
      const ang = r() * Math.PI * 2;
      _ambDummy.position.set(bc.x + Math.cos(ang) * 0.42, 0, bc.z + Math.sin(ang) * 0.42);
      _ambDummy.rotation.set(0, ang, 0);
      _ambDummy.scale.set(0.9 + r() * 0.3, 0.75 + r() * 0.55, 0.9 + r() * 0.3);
      _ambDummy.updateMatrix();
      waxInst.setMatrixAt(i, _ambDummy.matrix);
      cFlameInst.setMatrixAt(i, _ambDummy.matrix);
    }
    waxInst.instanceMatrix.needsUpdate = true;
    cFlameInst.instanceMatrix.needsUpdate = true;
    waxInst.computeBoundingSphere();
    cFlameInst.computeBoundingSphere();
    targetGroup.add(waxInst);
    lampGroup.add(cFlameInst);
    candlesCount = candleCap;
  }

  // 4D. Sarcophagi (in Egypt tombs & Undead Crypts) + Carved Stone Pillars + Barrels/Crates/Urns
  if (quality !== 'low' && bioCrystals.length > 0) {
    const tombSpots = bioCrystals.filter((bc) => {
      const t = classifyCaveTheme(bc.x, bc.z);
      return t === 'egypt_tomb' || t === 'bone_crypt';
    });
    if (tombSpots.length > 0) {
      const sarcCap = Math.min(20, tombSpots.length);
      const sarcGeo = new THREE.BoxGeometry(0.76, 0.58, 1.56);
      sarcGeo.translate(0, 0.29, 0);
      const lidGeo = new THREE.BoxGeometry(0.84, 0.16, 1.64);
      lidGeo.translate(0, 0.64, 0);
      const sarcMat = new THREE.MeshStandardMaterial({ color: 0xa8926d, roughness: 0.78, metalness: 0.08 });
      const lidMat = new THREE.MeshStandardMaterial({ color: 0xd4a64a, roughness: 0.48, metalness: 0.38 });
      disposableGeos.push(sarcGeo, lidGeo);
      disposableMats.push(sarcMat, lidMat);
      const sarcInst = new THREE.InstancedMesh(sarcGeo, sarcMat, sarcCap);
      const lidInst = new THREE.InstancedMesh(lidGeo, lidMat, sarcCap);
      const stride = Math.max(1, Math.floor(tombSpots.length / sarcCap));
      for (let i = 0; i < sarcCap; i++) {
        const sp = tombSpots[(i * stride) % tombSpots.length];
        const rot = sp.rot ?? 0;
        _ambDummy.position.set(sp.x + Math.cos(rot) * 0.78, 0, sp.z - Math.sin(rot) * 0.78);
        _ambDummy.rotation.set(0, rot, 0);
        _ambDummy.scale.setScalar(1);
        _ambDummy.updateMatrix();
        sarcInst.setMatrixAt(i, _ambDummy.matrix);
        lidInst.setMatrixAt(i, _ambDummy.matrix);
      }
      sarcInst.instanceMatrix.needsUpdate = true;
      lidInst.instanceMatrix.needsUpdate = true;
      sarcInst.computeBoundingSphere();
      lidInst.computeBoundingSphere();
      targetGroup.add(sarcInst, lidInst);
      sarcophagiCount = sarcCap;
    }

    // Carved decorative wall pillars
    const pilCap = Math.min(quality === 'medium' ? 20 : 42, bioCrystals.length);
    const pilGeo = new THREE.CylinderGeometry(0.24, 0.3, 3.8, 6);
    pilGeo.translate(0, 1.9, 0);
    const pilMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.05 });
    disposableGeos.push(pilGeo);
    disposableMats.push(pilMat);
    const pilInst = new THREE.InstancedMesh(pilGeo, pilMat, pilCap);
    for (let i = 0; i < pilCap; i++) {
      const bc = bioCrystals[(i * Math.max(1, Math.floor(bioCrystals.length / pilCap))) % bioCrystals.length];
      const theme = classifyCaveTheme(bc.x, bc.z);
      _ambDummy.position.set(bc.x, 0, bc.z);
      _ambDummy.rotation.set(0, bc.rot ?? 0, 0);
      _ambDummy.scale.setScalar(1);
      _ambDummy.updateMatrix();
      pilInst.setMatrixAt(i, _ambDummy.matrix);
      _ambColor.setHex(getCaveThemePalette(theme).rockTintHex);
      pilInst.setColorAt(i, _ambColor);
    }
    pilInst.instanceMatrix.needsUpdate = true;
    if (pilInst.instanceColor) pilInst.instanceColor.needsUpdate = true;
    pilInst.computeBoundingSphere();
    targetGroup.add(pilInst);
    pillarsCount = pilCap;

    // Scattered barrels, crates & clay urns hugging wall edges
    const propCap = Math.min(quality === 'medium' ? 32 : 68, bioCrystals.length);
    const urnGeo = new THREE.CylinderGeometry(0.18, 0.14, 0.58, 7);
    urnGeo.translate(0, 0.29, 0);
    const crateGeo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
    crateGeo.translate(0, 0.25, 0);
    const urnMat = new THREE.MeshStandardMaterial({ color: 0x9c6644, roughness: 0.78, metalness: 0.06 });
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x6f4e37, roughness: 0.88, metalness: 0.02 });
    disposableGeos.push(urnGeo, crateGeo);
    disposableMats.push(urnMat, crateMat);
    const urnCount = Math.ceil(propCap / 2);
    const crateCount = propCap - urnCount;
    const urnInst = new THREE.InstancedMesh(urnGeo, urnMat, urnCount);
    const crateInst = new THREE.InstancedMesh(crateGeo, crateMat, Math.max(1, crateCount));
    for (let i = 0; i < urnCount; i++) {
      const bc = bioCrystals[(i * 2) % bioCrystals.length];
      const ang = r() * Math.PI * 2;
      _ambDummy.position.set(bc.x + Math.cos(ang) * 0.62, 0, bc.z + Math.sin(ang) * 0.62);
      _ambDummy.rotation.set(0, ang, 0);
      _ambDummy.scale.setScalar(0.85 + r() * 0.35);
      _ambDummy.updateMatrix();
      urnInst.setMatrixAt(i, _ambDummy.matrix);
    }
    for (let i = 0; i < crateCount; i++) {
      const bc = bioCrystals[(i * 2 + 1) % bioCrystals.length];
      const ang = r() * Math.PI * 2;
      _ambDummy.position.set(bc.x + Math.cos(ang) * 0.66, 0, bc.z + Math.sin(ang) * 0.66);
      _ambDummy.rotation.set(0, ang * 0.5, 0);
      _ambDummy.scale.setScalar(0.82 + r() * 0.32);
      _ambDummy.updateMatrix();
      crateInst.setMatrixAt(i, _ambDummy.matrix);
    }
    urnInst.instanceMatrix.needsUpdate = true;
    crateInst.instanceMatrix.needsUpdate = true;
    crateInst.count = crateCount;
    urnInst.computeBoundingSphere();
    crateInst.computeBoundingSphere();
    targetGroup.add(urnInst, crateInst);
    propsCount = propCap;

    // Hanging roots & upper-rim cobwebs (swamp, coastal & crypt caves)
    const webSpots = bioCrystals.filter((bc) => {
      const t = classifyCaveTheme(bc.x, bc.z);
      return t === 'swamp' || t === 'bone_crypt' || t === 'mine';
    });
    if (webSpots.length > 0) {
      const webCap = Math.min(28, webSpots.length);
      const webGeo = new THREE.PlaneGeometry(0.95, 0.95);
      const webMat = new THREE.MeshBasicMaterial({
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      disposableGeos.push(webGeo);
      disposableMats.push(webMat);
      const webInst = new THREE.InstancedMesh(webGeo, webMat, webCap);
      for (let i = 0; i < webCap; i++) {
        const sp = webSpots[i % webSpots.length];
        _ambDummy.position.set(sp.x, 3.1 + (i % 3) * 0.28, sp.z);
        _ambDummy.rotation.set(0.35, sp.rot ?? r() * Math.PI, 0.78);
        _ambDummy.scale.setScalar(0.9 + r() * 0.45);
        _ambDummy.updateMatrix();
        webInst.setMatrixAt(i, _ambDummy.matrix);
      }
      webInst.instanceMatrix.needsUpdate = true;
      webInst.computeBoundingSphere();
      targetGroup.add(webInst);
      cobwebsCount = webCap;

      const rootCap = Math.min(24, webSpots.length);
      const rootGeo = new THREE.CylinderGeometry(0.025, 0.055, 1.6, 5);
      rootGeo.translate(0, -0.8, 0);
      const rootMat = new THREE.MeshStandardMaterial({ color: 0x3f4e32, roughness: 0.94, metalness: 0.0 });
      disposableGeos.push(rootGeo);
      disposableMats.push(rootMat);
      const rootInst = new THREE.InstancedMesh(rootGeo, rootMat, rootCap);
      for (let i = 0; i < rootCap; i++) {
        const sp = webSpots[i % webSpots.length];
        _ambDummy.position.set(sp.x + (r() - 0.5) * 0.6, 4.25, sp.z + (r() - 0.5) * 0.6);
        _ambDummy.rotation.set(0, r() * Math.PI * 2, (r() - 0.5) * 0.14);
        _ambDummy.scale.set(1, 0.7 + r() * 0.55, 1);
        _ambDummy.updateMatrix();
        rootInst.setMatrixAt(i, _ambDummy.matrix);
      }
      rootInst.instanceMatrix.needsUpdate = true;
      rootInst.computeBoundingSphere();
      targetGroup.add(rootInst);
      hangingRootsCount = rootCap;
    }

    // Subtle glowing floor rune circles near crystal sanctums & tombs
    const runeCap = Math.min(18, bioCrystals.length);
    const runeGeo = new THREE.RingGeometry(0.75, 0.94, 18);
    runeGeo.rotateX(-Math.PI / 2);
    const runeMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    disposableGeos.push(runeGeo);
    disposableMats.push(runeMat);
    const runeInst = new THREE.InstancedMesh(runeGeo, runeMat, runeCap);
    for (let i = 0; i < runeCap; i++) {
      const bc = bioCrystals[(i * Math.max(1, Math.floor(bioCrystals.length / runeCap))) % bioCrystals.length];
      const theme = classifyCaveTheme(bc.x, bc.z);
      _ambDummy.position.set(bc.x, 0.052, bc.z);
      _ambDummy.rotation.set(0, i * 0.7, 0);
      _ambDummy.scale.setScalar(0.95 + (i % 3) * 0.25);
      _ambDummy.updateMatrix();
      runeInst.setMatrixAt(i, _ambDummy.matrix);
      _ambColor.setHex(getCaveThemePalette(theme).runeHex);
      runeInst.setColorAt(i, _ambColor);
    }
    runeInst.instanceMatrix.needsUpdate = true;
    if (runeInst.instanceColor) runeInst.instanceColor.needsUpdate = true;
    runeInst.computeBoundingSphere();
    lampGroup.add(runeInst);
    runesCount = runeCap;
  }

  // 5. Soft additive glow pools under crystals & torches (single InstancedMesh, zero real lights!)
  const poolCoords: { x: number; z: number; radius: number; color: number }[] = [];
  const maxCrystalPools = quality === 'low' ? 48 : quality === 'medium' ? 76 : 120;
  const cStride = bioCrystals.length > 0 ? Math.max(1, Math.floor(bioCrystals.length / maxCrystalPools)) : 1;
  for (let i = 0; i < bioCrystals.length && poolCoords.length < maxCrystalPools; i += cStride) {
    const bc = bioCrystals[i];
    const theme = classifyCaveTheme(bc.x, bc.z);
    poolCoords.push({
      x: bc.x,
      z: bc.z,
      radius: 3.4 + (i % 3) * 0.75,
      color: theme === 'egypt_tomb' ? 0xffb347 : getCaveThemePalette(theme).glowHex,
    });
  }
  const maxTorchPools = Math.min(64, torchPositions.length);
  let addedTorchPools = 0;
  for (let i = 0; i < torchPositions.length && addedTorchPools < maxTorchPools; i++) {
    const t = torchPositions[i];
    let overlaps = false;
    for (let j = 0; j < poolCoords.length; j++) {
      if (Math.hypot(t.x - poolCoords[j].x, t.z - poolCoords[j].z) < 1.2) {
        overlaps = true;
        break;
      }
    }
    if (overlaps) continue;
    poolCoords.push({ x: t.x, z: t.z, radius: 6.0, color: 0xffb05c });
    addedTorchPools++;
  }
  if (poolCoords.length > 0) {
    const tex = createCaveGlowPoolTexture();
    if (disposableTexs) disposableTexs.push(tex);
    const poolGeo = new THREE.PlaneGeometry(1, 1);
    poolGeo.rotateX(-Math.PI / 2);
    const poolMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: tex,
      transparent: true,
      opacity: palette.glowOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    disposableGeos.push(poolGeo);
    disposableMats.push(poolMat);
    const poolInst = new THREE.InstancedMesh(poolGeo, poolMat, poolCoords.length);
    for (let i = 0; i < poolCoords.length; i++) {
      const p = poolCoords[i];
      _ambDummy.position.set(p.x, 0.045, p.z);
      _ambDummy.rotation.set(0, 0, 0);
      _ambDummy.scale.set(p.radius * 2, 1, p.radius * 2);
      _ambDummy.updateMatrix();
      poolInst.setMatrixAt(i, _ambDummy.matrix);
      _ambColor.setHex(p.color);
      poolInst.setColorAt(i, _ambColor);
    }
    poolInst.instanceMatrix.needsUpdate = true;
    if (poolInst.instanceColor) poolInst.instanceColor.needsUpdate = true;
    poolInst.frustumCulled = false;
    lampGroup.add(poolInst);
    glowPoolsCount = poolCoords.length;
  }

  return {
    mushrooms: mushroomsCount,
    stalactites: stalactitesCount,
    rubble: rubbleCount,
    glowPools: glowPoolsCount,
    tombBraziers: tombBraziersCount,
    stalagmites: stalagmitesCount,
    torches: torchesCount,
    candles: candlesCount,
    sarcophagi: sarcophagiCount,
    hieroglyphs: hieroglyphsCount,
    pillars: pillarsCount,
    props: propsCount,
    cobwebs: cobwebsCount,
    hangingRoots: hangingRootsCount,
    runes: runesCount,
  };
}


