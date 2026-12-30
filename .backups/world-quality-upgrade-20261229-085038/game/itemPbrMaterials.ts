import * as THREE from 'three';
import type { ItemDef } from '../shared/gameData';

export type ItemRarityKey = ItemDef['rarity'];

export interface RarityVisualConfig {
  rarity: ItemRarityKey;
  label: string;
  colorHex: number;
  emissiveHex: number;
  roughnessDelta: number;
  metalnessBoost: number;
  emissiveIntensity: number;
  bumpScale: number;
  pulseAmplitude: number;
  pulseSpeed: number;
  auraRing: boolean;
  orbitMotes: number;
  swingTrailHex?: number;
}

export const ITEM_RARITY_VISUALS: Record<ItemRarityKey, RarityVisualConfig> = {
  common: {
    rarity: 'common',
    label: 'Common',
    colorHex: 0xf8fafc,
    emissiveHex: 0x000000,
    roughnessDelta: 0.12,
    metalnessBoost: -0.04,
    emissiveIntensity: 0,
    bumpScale: 0.012,
    pulseAmplitude: 0,
    pulseSpeed: 0,
    auraRing: false,
    orbitMotes: 0,
  },
  uncommon: {
    rarity: 'uncommon',
    label: 'Uncommon',
    colorHex: 0x22c55e,
    emissiveHex: 0x10b981,
    roughnessDelta: -0.06,
    metalnessBoost: 0.05,
    emissiveIntensity: 0.04,
    bumpScale: 0.009,
    pulseAmplitude: 0.03,
    pulseSpeed: 2.0,
    auraRing: false,
    orbitMotes: 0,
  },
  rare: {
    rarity: 'rare',
    label: 'Rare',
    colorHex: 0x38bdf8,
    emissiveHex: 0x0ea5e9,
    roughnessDelta: -0.1,
    metalnessBoost: 0.08,
    emissiveIntensity: 0.09,
    bumpScale: 0.008,
    pulseAmplitude: 0.06,
    pulseSpeed: 2.6,
    auraRing: false,
    orbitMotes: 0,
    swingTrailHex: 0x38bdf8,
  },
  epic: {
    rarity: 'epic',
    label: 'Epic',
    colorHex: 0xc084fc,
    emissiveHex: 0xa855f7,
    roughnessDelta: -0.13,
    metalnessBoost: 0.1,
    emissiveIntensity: 0.13,
    bumpScale: 0.007,
    pulseAmplitude: 0.11,
    pulseSpeed: 3.1,
    auraRing: true,
    orbitMotes: 2,
    swingTrailHex: 0xc084fc,
  },
  legendary: {
    rarity: 'legendary',
    label: 'Legendary',
    colorHex: 0xfbbf24,
    emissiveHex: 0xf59e0b,
    roughnessDelta: -0.16,
    metalnessBoost: 0.12,
    emissiveIntensity: 0.2,
    bumpScale: 0.007,
    pulseAmplitude: 0.18,
    pulseSpeed: 3.6,
    auraRing: true,
    orbitMotes: 4,
    swingTrailHex: 0xfbbf24,
  },
};

export function getRarityVisualConfig(rarity?: ItemRarityKey): RarityVisualConfig {
  return (rarity && ITEM_RARITY_VISUALS[rarity]) || ITEM_RARITY_VISUALS.common;
}

export interface ItemPbrTextureSet {
  steelScratch: THREE.CanvasTexture;
  obsidianGrain: THREE.CanvasTexture;
  brassPatina: THREE.CanvasTexture;
  leatherWeave: THREE.CanvasTexture;
}

let cachedTextureSet: ItemPbrTextureSet | null = null;
let textureInitAttempted = false;

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function finalizeTiledTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  tex.userData = { sharedCached: true };
  return tex;
}

function makeCanvas(size = 128): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

function buildSteelScratchTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(128);
  if (!c) return null;
  const { canvas, ctx } = c;
  const rand = seededRand(104729);
  ctx.fillStyle = '#9298a2';
  ctx.fillRect(0, 0, 128, 128);

  // Fine directional forging grain
  for (let i = 0; i < 220; i++) {
    const y = rand() * 128;
    const alpha = 0.06 + rand() * 0.14;
    const bright = rand() > 0.45 ? 230 : 52;
    ctx.strokeStyle = `rgba(${bright},${bright},${bright + 10},${alpha.toFixed(3)})`;
    ctx.lineWidth = rand() > 0.85 ? 1.4 : 0.7;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(128, y + (rand() - 0.5) * 4);
    ctx.stroke();
  }

  // Diagonal worn battle nicks / scratches
  for (let i = 0; i < 38; i++) {
    const x = rand() * 128;
    const y = rand() * 128;
    const len = 8 + rand() * 26;
    const ang = -0.55 + rand() * 1.1;
    const isHighlight = rand() > 0.5;
    ctx.strokeStyle = isHighlight
      ? `rgba(248,250,252,${(0.18 + rand() * 0.25).toFixed(2)})`
      : `rgba(30,36,44,${(0.2 + rand() * 0.24).toFixed(2)})`;
    ctx.lineWidth = 0.7 + rand() * 1.0;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Subtle hammered dents
  for (let i = 0; i < 16; i++) {
    const x = rand() * 128;
    const y = rand() * 128;
    const r = 2 + rand() * 4.5;
    const g = ctx.createRadialGradient(x, y, 0.2, x, y, r);
    g.addColorStop(0, 'rgba(35,40,48,0.26)');
    g.addColorStop(1, 'rgba(146,152,162,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTiledTexture(canvas);
}

function buildObsidianGrainTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(128);
  if (!c) return null;
  const { canvas, ctx } = c;
  const rand = seededRand(21107);
  ctx.fillStyle = '#5c616c';
  ctx.fillRect(0, 0, 128, 128);

  // Conchoidal volcanic micro-fractures & glassy shards
  for (let i = 0; i < 85; i++) {
    const x = rand() * 128;
    const y = rand() * 128;
    const r = 4 + rand() * 12;
    ctx.fillStyle =
      rand() > 0.5
        ? `rgba(180,195,215,${(0.06 + rand() * 0.1).toFixed(2)})`
        : `rgba(18,20,28,${(0.12 + rand() * 0.16).toFixed(2)})`;
    ctx.beginPath();
    ctx.moveTo(x, y - r * 0.5);
    ctx.lineTo(x + r * 0.65, y + r * 0.1);
    ctx.lineTo(x - r * 0.15, y + r * 0.55);
    ctx.closePath();
    ctx.fill();
  }
  return finalizeTiledTexture(canvas);
}

function buildBrassPatinaTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(128);
  if (!c) return null;
  const { canvas, ctx } = c;
  const rand = seededRand(77313);
  ctx.fillStyle = '#a89674';
  ctx.fillRect(0, 0, 128, 128);

  // Hammered dimples
  for (let i = 0; i < 90; i++) {
    const x = rand() * 128;
    const y = rand() * 128;
    const r = 3 + rand() * 6;
    const g = ctx.createRadialGradient(x, y, 0.5, x, y, r);
    g.addColorStop(0, rand() > 0.4 ? 'rgba(245,222,165,0.22)' : 'rgba(65,52,32,0.24)');
    g.addColorStop(1, 'rgba(168,150,116,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Aged patina specks
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = `rgba(60,92,78,${(0.08 + rand() * 0.16).toFixed(2)})`;
    ctx.fillRect(rand() * 128, rand() * 128, 2 + rand() * 3, 1 + rand() * 2);
  }
  return finalizeTiledTexture(canvas);
}

function buildLeatherWeaveTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(128);
  if (!c) return null;
  const { canvas, ctx } = c;
  const rand = seededRand(44921);
  ctx.fillStyle = '#7e6d5b';
  ctx.fillRect(0, 0, 128, 128);

  // Diagonal woven grain
  for (let y = -128; y < 256; y += 8) {
    ctx.strokeStyle = 'rgba(42,30,18,0.24)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(128, y + 64);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(195,168,132,0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y + 3);
    ctx.lineTo(128, y + 67);
    ctx.stroke();
  }
  for (let y = -128; y < 256; y += 8) {
    ctx.strokeStyle = 'rgba(32,22,12,0.18)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, y + 64);
    ctx.lineTo(128, y);
    ctx.stroke();
  }
  // Pore noise
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(35,24,14,0.18)' : 'rgba(215,190,152,0.12)';
    ctx.fillRect(rand() * 128, rand() * 128, 1.5, 1.5);
  }
  return finalizeTiledTexture(canvas);
}

/**
 * Returns the lazily created, shared procedural PBR texture maps for weapons,
 * armor, shields, and relics. Safely returns null in headless Node environments.
 */
export function getItemPbrTextureSet(): ItemPbrTextureSet | null {
  if (cachedTextureSet) return cachedTextureSet;
  if (textureInitAttempted) return null;
  textureInitAttempted = true;
  if (typeof document === 'undefined') return null;

  try {
    const steelScratch = buildSteelScratchTexture();
    const obsidianGrain = buildObsidianGrainTexture();
    const brassPatina = buildBrassPatinaTexture();
    const leatherWeave = buildLeatherWeaveTexture();
    if (!steelScratch || !obsidianGrain || !brassPatina || !leatherWeave) return null;
    cachedTextureSet = { steelScratch, obsidianGrain, brassPatina, leatherWeave };
    return cachedTextureSet;
  } catch {
    return null;
  }
}

export type ItemSurfaceKind = 'steel' | 'obsidian' | 'brass' | 'leather' | 'gem' | 'glass';

/** Infers the physical surface class of a MeshStandardMaterial for PBR texture selection. */
export function classifyItemMaterialSurface(mat: THREE.MeshStandardMaterial): ItemSurfaceKind {
  if (mat.transparent && mat.opacity < 0.75) return 'glass';
  const lum = mat.color.r * 0.299 + mat.color.g * 0.587 + mat.color.b * 0.114;
  const emissiveLum = mat.emissive.r * 0.299 + mat.emissive.g * 0.587 + mat.emissive.b * 0.114;
  if (emissiveLum > 0.08 && mat.emissiveIntensity >= 0.7 && mat.metalness < 0.55) return 'gem';
  if (mat.metalness >= 0.6) {
    if (lum < 0.24) return 'obsidian';
    if (mat.color.r > mat.color.b * 1.25 && mat.color.g > mat.color.b * 1.05) return 'brass';
    return 'steel';
  }
  if (mat.roughness >= 0.65 || (mat.color.r > mat.color.b * 1.15 && lum < 0.55)) return 'leather';
  return 'steel';
}

// Per-source-material cache keyed by `${rarity}` so ALL 269 items reuse only a tiny pool of PBR materials.
const rarityMatCache = new WeakMap<THREE.MeshStandardMaterial, Map<string, THREE.MeshStandardMaterial>>();

function getOrCreateRarityVariant(
  base: THREE.MeshStandardMaterial,
  rarity: ItemRarityKey
): THREE.MeshStandardMaterial {
  const texSet = getItemPbrTextureSet();
  const key = `${rarity}_${texSet ? 'tx' : 'ntx'}`;
  let byKey = rarityMatCache.get(base);
  if (!byKey) {
    byKey = new Map();
    rarityMatCache.set(base, byKey);
  }
  const existing = byKey.get(key);
  if (existing) return existing;

  const cfg = getRarityVisualConfig(rarity);
  const surface = classifyItemMaterialSurface(base);
  const cloned = base.clone();
  cloned.userData = {
    ...base.userData,
    sharedCached: true,
    itemPbrSurface: surface,
    itemRarity: rarity,
    baseEmissiveIntensity: cloned.emissiveIntensity,
  };

  if (surface !== 'glass' && surface !== 'gem') {
    if (texSet) {
      const map =
        surface === 'obsidian'
          ? texSet.obsidianGrain
          : surface === 'brass'
          ? texSet.brassPatina
          : surface === 'leather'
          ? texSet.leatherWeave
          : texSet.steelScratch;
      if (!cloned.bumpMap) {
        cloned.bumpMap = map;
        cloned.bumpScale =
          surface === 'leather' ? cfg.bumpScale * 1.35 : surface === 'obsidian' ? cfg.bumpScale * 1.15 : cfg.bumpScale;
      }
    }

    if (surface === 'steel' || surface === 'obsidian' || surface === 'brass') {
      cloned.roughness = THREE.MathUtils.clamp(cloned.roughness + cfg.roughnessDelta, 0.08, 0.88);
      cloned.metalness = THREE.MathUtils.clamp(cloned.metalness + cfg.metalnessBoost, 0.2, 1.0);
    }

    // Engraved/glowing emissive treatment for Rare+ weapons/armor without washing out base hue
    if (cfg.emissiveIntensity > 0) {
      const baseEmissiveLum = base.emissive.r * 0.299 + base.emissive.g * 0.587 + base.emissive.b * 0.114;
      const baseHasStrongGlow = baseEmissiveLum > 0.08 && base.emissiveIntensity >= 0.35;
      if (!baseHasStrongGlow) {
        cloned.emissive = new THREE.Color(cfg.emissiveHex);
        cloned.emissiveIntensity = surface === 'leather' ? cfg.emissiveIntensity * 0.45 : cfg.emissiveIntensity;
        cloned.userData.baseEmissiveIntensity = cloned.emissiveIntensity;
      } else {
        cloned.emissiveIntensity = base.emissiveIntensity + cfg.emissiveIntensity * 0.55;
        cloned.userData.baseEmissiveIntensity = cloned.emissiveIntensity;
      }
    }
  } else if (surface === 'gem' && cfg.emissiveIntensity > 0) {
    cloned.emissiveIntensity = Math.min(2.1, base.emissiveIntensity + cfg.emissiveIntensity * 0.8);
    cloned.userData.baseEmissiveIntensity = cloned.emissiveIntensity;
  }

  byKey.set(key, cloned);
  return cloned;
}

/**
 * Applies cached PBR micro-texture + rarity visual treatment to every mesh inside an item group
 * without mutating any shared global materials owned by `ProceduralMaterialLibrary`.
 */
export function applyItemPbrAndRarity(
  root: THREE.Object3D,
  rarity?: ItemRarityKey,
  lowDetail = false
): THREE.MeshStandardMaterial[] {
  const resolved = rarity ?? 'common';
  if (lowDetail) return [];
  const pulseMats: THREE.MeshStandardMaterial[] = [];
  const seen = new Set<THREE.MeshStandardMaterial>();
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.name === 'itemRarityAura' || obj.name === 'itemRarityMote') return;
    const mat = obj.material;
    if (Array.isArray(mat) || !(mat instanceof THREE.MeshStandardMaterial)) return;
    const variant = getOrCreateRarityVariant(mat, resolved);
    obj.material = variant;
    if (
      (resolved === 'epic' || resolved === 'legendary' || resolved === 'rare') &&
      variant.emissiveIntensity > 0 &&
      !seen.has(variant)
    ) {
      seen.add(variant);
      pulseMats.push(variant);
    }
  });
  return pulseMats;
}

const auraGeoCache = new Map<string, THREE.BufferGeometry>();
const auraMatCache = new Map<string, THREE.Material>();

function getSharedAuraGeo(key: string, factory: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = auraGeoCache.get(key);
  if (!g) {
    g = factory();
    g.userData = { sharedCached: true };
    auraGeoCache.set(key, g);
  }
  return g;
}

function getSharedAuraMat(key: string, factory: () => THREE.Material): THREE.Material {
  let m = auraMatCache.get(key);
  if (!m) {
    m = factory();
    m.userData = { sharedCached: true };
    auraMatCache.set(key, m);
  }
  return m;
}

/**
 * Attaches lightweight shared-geometry floating rune ring & orbiting motes for Epic / Legendary items.
 * Automatically skipped in lowDetail mode so mobile/Low GFX stays locked at 60 FPS.
 */
export function attachRarityAuraToItem(
  itemVisual: THREE.Group,
  rarity?: ItemRarityKey,
  lowDetail = false
): void {
  const cfg = getRarityVisualConfig(rarity);
  if (lowDetail || !cfg.auraRing) return;

  const isLeg = cfg.rarity === 'legendary';
  const ringGeo = getSharedAuraGeo(isLeg ? 'aura_ring_leg' : 'aura_ring_epic', () =>
    new THREE.TorusGeometry(isLeg ? 0.56 : 0.48, isLeg ? 0.014 : 0.01, 5, 24)
  );
  const ringMat = getSharedAuraMat(`aura_ring_mat_${cfg.rarity}`, () =>
    new THREE.MeshBasicMaterial({
      color: cfg.colorHex,
      transparent: true,
      opacity: isLeg ? 0.46 : 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const auraGroup = new THREE.Group();
  auraGroup.name = 'itemRarityAura';
  auraGroup.position.set(0, 0.24, 0);

  const outerRing = new THREE.Mesh(ringGeo, ringMat);
  outerRing.name = 'itemRarityAura';
  outerRing.rotation.x = Math.PI / 2 - 0.18;
  auraGroup.add(outerRing);

  const motes: THREE.Mesh[] = [];
  if (cfg.orbitMotes > 0) {
    const moteGeo = getSharedAuraGeo('aura_mote_diamond', () => new THREE.OctahedronGeometry(0.036, 0));
    const moteMat = getSharedAuraMat(`aura_mote_mat_${cfg.rarity}`, () =>
      new THREE.MeshBasicMaterial({
        color: isLeg ? 0xfef08a : 0xe9d5ff,
        transparent: true,
        opacity: isLeg ? 0.85 : 0.68,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const orbitRadius = isLeg ? 0.56 : 0.48;
    for (let i = 0; i < cfg.orbitMotes; i++) {
      const ang = (i / cfg.orbitMotes) * Math.PI * 2;
      const mote = new THREE.Mesh(moteGeo, moteMat);
      mote.name = 'itemRarityMote';
      mote.position.set(Math.cos(ang) * orbitRadius, (i % 2 === 0 ? 1 : -1) * 0.08, Math.sin(ang) * orbitRadius);
      auraGroup.add(mote);
      motes.push(mote);
    }
  }

  itemVisual.add(auraGroup);
  itemVisual.userData.rarityAura = auraGroup;
  itemVisual.userData.rarityMotes = motes;
  itemVisual.userData.rarityConfig = cfg;
}

/** O(1) per-frame animation for item rarity aura ring + orbiting motes + subtle emissive pulse. */
export function animateItemRarityAura(itemVisual: THREE.Object3D, elapsedSec: number): void {
  const aura = itemVisual.userData?.rarityAura as THREE.Object3D | undefined;
  const cfg = itemVisual.userData?.rarityConfig as RarityVisualConfig | undefined;
  if (aura && cfg) {
    aura.rotation.y = elapsedSec * (cfg.rarity === 'legendary' ? 0.9 : 0.62);
    aura.rotation.z = Math.sin(elapsedSec * 0.7) * 0.14;
    const motes = itemVisual.userData?.rarityMotes as THREE.Mesh[] | undefined;
    if (motes && motes.length > 0) {
      const r = cfg.rarity === 'legendary' ? 0.56 : 0.48;
      for (let i = 0; i < motes.length; i++) {
        const ang = (i / motes.length) * Math.PI * 2 + elapsedSec * 1.1;
        motes[i].position.set(
          Math.cos(ang) * r,
          Math.sin(elapsedSec * 2.2 + i * 1.7) * 0.11,
          Math.sin(ang) * r
        );
        motes[i].rotation.y = elapsedSec * 2.4 + i;
      }
    }
  }
}

/**
 * Computes subtle emissive pulse factor for inspecting rare/epic/legendary items on the turntable.
 * Never mutates shared material base permanently; callers pass `elapsedSec`.
 */
export function computeRarityPulseFactor(rarity: ItemRarityKey | undefined, elapsedSec: number): number {
  const cfg = getRarityVisualConfig(rarity);
  if (cfg.pulseAmplitude <= 0) return 1.0;
  return 1.0 + Math.sin(elapsedSec * cfg.pulseSpeed) * cfg.pulseAmplitude;
}
