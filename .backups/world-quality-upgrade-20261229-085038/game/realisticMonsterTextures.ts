import * as THREE from 'three';
import type { ProceduralMaterialLibrary } from './materials';

/**
 * Shared procedural PBR texture & material library for realistic monster upgrades.
 * Uses paired linear bump/roughness maps (NoColorSpace) and SRGBColorSpace detail maps,
 * cached per ProceduralMaterialLibrary via WeakMap for smooth 100+ monster rendering.
 */
export interface RealisticMonsterMaterialPack {
  textures: THREE.CanvasTexture[];
  materials: THREE.MeshStandardMaterial[];
  scarredHideMat: THREE.MeshStandardMaterial;
  mattedFurMat: THREE.MeshStandardMaterial;
  glossyChitinMat: THREE.MeshStandardMaterial;
  rustedIronMat: THREE.MeshStandardMaterial;
  agedBoneMat: THREE.MeshStandardMaterial;
  frayedLinenMat: THREE.MeshStandardMaterial;
  obsidianCrackMat: THREE.MeshStandardMaterial;
  gildedBronzeMat: THREE.MeshStandardMaterial;
  venomSlimeMat: THREE.MeshStandardMaterial;
  driedWoundMat: THREE.MeshStandardMaterial;
  tornBannerMat: THREE.MeshStandardMaterial;
  darkChainMat: THREE.MeshStandardMaterial;
  trollMossMat: THREE.MeshStandardMaterial;
  fangIvoryMat: THREE.MeshStandardMaterial;
  yellowToothMat: THREE.MeshStandardMaterial;
  crimsonGlowMat: THREE.MeshStandardMaterial;
  cyanSoulGlowMat: THREE.MeshStandardMaterial;
  amberGlintMat: THREE.MeshStandardMaterial;
  solarGoldGlowMat: THREE.MeshStandardMaterial;
  venomGlowMat: THREE.MeshStandardMaterial;
  swampOozeMat: THREE.MeshStandardMaterial;
  crustaceanShellMat: THREE.MeshStandardMaterial;
  arcaneVioletGlowMat: THREE.MeshStandardMaterial;
  wyrmGoldScaleMat: THREE.MeshStandardMaterial;
  frostCrystalMat: THREE.MeshStandardMaterial;
  crimsonVelvetMat: THREE.MeshStandardMaterial;
  reefScaleMat: THREE.MeshStandardMaterial;
  spectralMistMat: THREE.MeshStandardMaterial;
  aetherPlateMat: THREE.MeshStandardMaterial;
  aetherBlueGlowMat: THREE.MeshStandardMaterial;
  lapisEnamelMat: THREE.MeshStandardMaterial;
  shadowAuraMat: THREE.MeshBasicMaterial;
  solarHaloMat: THREE.MeshBasicMaterial;
  violetAuraMat: THREE.MeshBasicMaterial;
  emberAuraMat: THREE.MeshBasicMaterial;
  frostAuraMat: THREE.MeshBasicMaterial;
  seaDepthAuraMat: THREE.MeshBasicMaterial;
  emeraldAuraMat: THREE.MeshBasicMaterial;
}

const packCache = new WeakMap<ProceduralMaterialLibrary, RealisticMonsterMaterialPack>();

function hash2(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function makeCanvas(size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

function makeLinearDataTexture(
  size: number,
  draw: (x: number, y: number) => number
): THREE.CanvasTexture {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d')!;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = Math.max(0, Math.min(255, Math.round(draw(x, y))));
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = false;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function makeSrgbDetailTexture(
  size: number,
  draw: (x: number, y: number) => [number, number, number]
): THREE.CanvasTexture {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d')!;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [r, g, b] = draw(x, y);
      ctx.fillStyle = `rgb(${Math.max(0, Math.min(255, Math.round(r)))},${Math.max(
        0,
        Math.min(255, Math.round(g))
      )},${Math.max(0, Math.min(255, Math.round(b)))})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function getRealisticMonsterMaterialPack(
  libs: ProceduralMaterialLibrary
): RealisticMonsterMaterialPack {
  const existing = packCache.get(libs);
  if (existing) return existing;

  const textures: THREE.CanvasTexture[] = [];
  const materials: THREE.MeshStandardMaterial[] = [];

  // Shared 32x32 clean, broad painted bump & albedo maps (zero fine pixel noise; crisp top-down read)
  const hideBump = makeLinearDataTexture(32, (x, y) => {
    const wave = Math.sin((x / 32) * Math.PI * 2) * 18 + Math.cos((y / 32) * Math.PI * 2) * 24;
    const lobe = Math.sin(((x + y * 0.5) / 16) * Math.PI) * 16;
    return 146 + wave + lobe;
  });
  const furBump = makeLinearDataTexture(32, (x, y) => {
    const tuft = Math.sin((x / 32) * Math.PI * 6) * 26;
    const flow = Math.cos(((y + Math.sin(x * 0.25) * 3) / 32) * Math.PI * 4) * 22;
    return 132 + tuft + flow;
  });
  const metalBump = makeLinearDataTexture(32, (x, y) => {
    const bevel = Math.abs(Math.sin((y / 32) * Math.PI * 2)) * 28;
    const sheen = Math.cos(((x + y) / 32) * Math.PI * 2) * 14;
    return 154 + bevel + sheen;
  });
  const boneBump = makeLinearDataTexture(32, (x, y) => {
    const ridge = Math.sin((y / 32) * Math.PI * 2) * 22;
    const smooth = Math.cos((x / 32) * Math.PI * 2) * 14;
    return 172 + ridge + smooth;
  });
  const chitinBump = makeLinearDataTexture(32, (x, y) => {
    // Broad overlapping carapace bands instead of noisy speckles
    const bandPhase = (y % 16) / 16;
    const arch = Math.sin(bandPhase * Math.PI) * 58;
    const seam = bandPhase < 0.14 ? -48 : 0;
    const crown = Math.sin((x / 32) * Math.PI) * 14;
    return 142 + arch + seam + crown;
  });
  const obsidianEmissive = makeSrgbDetailTexture(32, (x, y) => {
    const vein = Math.sin(x * 0.28 + Math.sin(y * 0.22) * 2.2);
    const crack = Math.abs(vein) < 0.18;
    return crack ? [255, 96, 24] : [8, 5, 10];
  });
  const rustedMetalAlbedo = makeSrgbDetailTexture(32, (x, y) => {
    const grad = 0.85 + 0.15 * Math.sin((y / 32) * Math.PI * 2);
    const warmBand = y > 22 || y < 5;
    if (warmBand) {
      return [118 * grad, 64 * grad, 40 * grad];
    }
    return [84 * grad, 90 * grad, 102 * grad];
  });
  const linenAlbedo = makeSrgbDetailTexture(32, (x, y) => {
    const wrapBand = Math.sin((y / 32) * Math.PI * 4) * 18;
    const edgeDark = y % 8 < 2 ? -22 : 0;
    const v = 184 + wrapBand + edgeDark;
    return [v, v * 0.9, v * 0.72];
  });
  const gildedAlbedo = makeSrgbDetailTexture(32, (x, y) => {
    const sheen = Math.sin(((x * 0.7 + y) / 32) * Math.PI * 2) * 22;
    const border = y < 4 || y > 28;
    if (border) {
      return [154, 108, 38];
    }
    return [228 + sheen * 0.6, 178 + sheen * 0.5, 68 + sheen * 0.3];
  });
  textures.push(
    hideBump,
    furBump,
    metalBump,
    boneBump,
    chitinBump,
    obsidianEmissive,
    rustedMetalAlbedo,
    linenAlbedo,
    gildedAlbedo
  );

  const track = (m: THREE.MeshStandardMaterial) => {
    m.userData = { ...m.userData, sharedCached: true };
    materials.push(m);
    return m;
  };

  const scarredHideMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x5f4e43,
      roughness: 0.88,
      metalness: 0.04,
      bumpMap: hideBump,
      bumpScale: 0.045,
    })
  );
  const mattedFurMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x4b423b,
      roughness: 0.94,
      metalness: 0.02,
      bumpMap: furBump,
      bumpScale: 0.055,
    })
  );
  const glossyChitinMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1b2621,
      roughness: 0.24,
      metalness: 0.32,
      bumpMap: chitinBump,
      bumpScale: 0.045,
    })
  );
  const rustedIronMat = track(
    new THREE.MeshStandardMaterial({
      map: rustedMetalAlbedo,
      roughness: 0.52,
      metalness: 0.84,
      bumpMap: metalBump,
      bumpScale: 0.04,
    })
  );
  const agedBoneMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xcfc2a4,
      roughness: 0.78,
      metalness: 0.04,
      bumpMap: boneBump,
      bumpScale: 0.04,
    })
  );
  const frayedLinenMat = track(
    new THREE.MeshStandardMaterial({
      map: linenAlbedo,
      roughness: 0.92,
      metalness: 0.02,
      bumpMap: hideBump,
      bumpScale: 0.035,
      side: THREE.DoubleSide,
    })
  );
  const obsidianCrackMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x18151d,
      emissive: 0xff4d12,
      emissiveMap: obsidianEmissive,
      emissiveIntensity: 1.65,
      roughness: 0.42,
      metalness: 0.28,
      bumpMap: hideBump,
      bumpScale: 0.055,
    })
  );
  const gildedBronzeMat = track(
    new THREE.MeshStandardMaterial({
      map: gildedAlbedo,
      roughness: 0.24,
      metalness: 0.92,
      bumpMap: metalBump,
      bumpScale: 0.03,
    })
  );
  const venomSlimeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x65a30d,
      emissive: 0x84cc16,
      emissiveIntensity: 0.85,
      roughness: 0.12,
      metalness: 0.06,
      transparent: true,
      opacity: 0.9,
    })
  );
  const driedWoundMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x4c1d24,
      roughness: 0.62,
      metalness: 0.05,
    })
  );
  const tornBannerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x7f1d1d,
      roughness: 0.88,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );
  const darkChainMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2f333a,
      roughness: 0.36,
      metalness: 0.88,
      bumpMap: metalBump,
      bumpScale: 0.025,
    })
  );
  const trollMossMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b5230,
      roughness: 0.96,
      metalness: 0.0,
      bumpMap: furBump,
      bumpScale: 0.06,
    })
  );
  const fangIvoryMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf5efe0,
      roughness: 0.18,
      metalness: 0.06,
    })
  );
  const yellowToothMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd6c385,
      roughness: 0.28,
      metalness: 0.04,
    })
  );
  const crimsonGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xff2d2d,
      emissive: 0xff1a1a,
      emissiveIntensity: 2.3,
      roughness: 0.06,
      metalness: 0.1,
    })
  );
  const cyanSoulGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0ea5e9,
      emissiveIntensity: 2.2,
      roughness: 0.06,
      metalness: 0.12,
    })
  );
  const amberGlintMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.1,
      roughness: 0.06,
      metalness: 0.1,
    })
  );
  const solarGoldGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 2.4,
      roughness: 0.1,
      metalness: 0.25,
    })
  );
  const venomGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xbef264,
      emissive: 0x84cc16,
      emissiveIntensity: 2.0,
      roughness: 0.08,
      metalness: 0.08,
    })
  );
  const swampOozeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e4d2b,
      emissive: 0x22c55e,
      emissiveIntensity: 0.45,
      roughness: 0.08,
      metalness: 0.12,
      transparent: true,
      opacity: 0.78,
      bumpMap: hideBump,
      bumpScale: 0.05,
    })
  );
  const crustaceanShellMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x8b3a2b,
      roughness: 0.26,
      metalness: 0.22,
      bumpMap: chitinBump,
      bumpScale: 0.055,
    })
  );
  const arcaneVioletGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe9d5ff,
      emissive: 0x9333ea,
      emissiveIntensity: 2.35,
      roughness: 0.06,
      metalness: 0.15,
    })
  );
  const wyrmGoldScaleMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xb5883b,
      roughness: 0.34,
      metalness: 0.72,
      bumpMap: chitinBump,
      bumpScale: 0.06,
    })
  );
  const shadowAuraMat = new THREE.MeshBasicMaterial({
    color: 0xff4500,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  shadowAuraMat.userData = { sharedCached: true };
  const solarHaloMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  solarHaloMat.userData = { sharedCached: true };
  const violetAuraMat = new THREE.MeshBasicMaterial({
    color: 0xa855f7,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  violetAuraMat.userData = { sharedCached: true };
  const emberAuraMat = new THREE.MeshBasicMaterial({
    color: 0xff5e00,
    transparent: true,
    opacity: 0.38,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  emberAuraMat.userData = { sharedCached: true };
  const frostCrystalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.65,
      roughness: 0.14,
      metalness: 0.28,
      transparent: true,
      opacity: 0.88,
    })
  );
  const crimsonVelvetMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x5c0d1b,
      roughness: 0.72,
      metalness: 0.08,
      bumpMap: hideBump,
      bumpScale: 0.035,
      side: THREE.DoubleSide,
    })
  );
  const reefScaleMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x164e63,
      roughness: 0.24,
      metalness: 0.28,
      bumpMap: chitinBump,
      bumpScale: 0.05,
    })
  );
  const spectralMistMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x5eead4,
      emissive: 0x14b8a6,
      emissiveIntensity: 0.85,
      roughness: 0.14,
      metalness: 0.1,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    })
  );
  const aetherPlateMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x312e81,
      roughness: 0.28,
      metalness: 0.88,
      bumpMap: metalBump,
      bumpScale: 0.035,
    })
  );
  const aetherBlueGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 2.35,
      roughness: 0.06,
      metalness: 0.2,
    })
  );
  const lapisEnamelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      roughness: 0.22,
      metalness: 0.45,
      bumpMap: chitinBump,
      bumpScale: 0.04,
    })
  );
  const frostAuraMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  frostAuraMat.userData = { sharedCached: true };
  const seaDepthAuraMat = new THREE.MeshBasicMaterial({
    color: 0x0ea5e9,
    transparent: true,
    opacity: 0.38,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  seaDepthAuraMat.userData = { sharedCached: true };
  const emeraldAuraMat = new THREE.MeshBasicMaterial({
    color: 0x22c55e,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  emeraldAuraMat.userData = { sharedCached: true };

  const pack: RealisticMonsterMaterialPack = {
    textures,
    materials,
    scarredHideMat,
    mattedFurMat,
    glossyChitinMat,
    rustedIronMat,
    agedBoneMat,
    frayedLinenMat,
    obsidianCrackMat,
    gildedBronzeMat,
    venomSlimeMat,
    driedWoundMat,
    tornBannerMat,
    darkChainMat,
    trollMossMat,
    fangIvoryMat,
    yellowToothMat,
    crimsonGlowMat,
    cyanSoulGlowMat,
    amberGlintMat,
    solarGoldGlowMat,
    venomGlowMat,
    swampOozeMat,
    crustaceanShellMat,
    arcaneVioletGlowMat,
    wyrmGoldScaleMat,
    frostCrystalMat,
    crimsonVelvetMat,
    reefScaleMat,
    spectralMistMat,
    aetherPlateMat,
    aetherBlueGlowMat,
    lapisEnamelMat,
    shadowAuraMat,
    solarHaloMat,
    violetAuraMat,
    emberAuraMat,
    frostAuraMat,
    seaDepthAuraMat,
    emeraldAuraMat,
  };
  packCache.set(libs, pack);
  return pack;
}

export function disposeRealisticMonsterMaterialPack(libs: ProceduralMaterialLibrary): void {
  const pack = packCache.get(libs);
  if (!pack) return;
  pack.materials.forEach((m) => m.dispose());
  pack.shadowAuraMat.dispose();
  pack.solarHaloMat.dispose();
  pack.violetAuraMat.dispose();
  pack.emberAuraMat.dispose();
  pack.frostAuraMat.dispose();
  pack.seaDepthAuraMat.dispose();
  pack.emeraldAuraMat.dispose();
  pack.textures.forEach((t) => t.dispose());
  packCache.delete(libs);
}
