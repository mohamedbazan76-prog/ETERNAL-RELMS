import * as THREE from 'three';
import { ITEMS, type ItemDef } from '../shared/gameData';
import { createMaterialLibrary, type ProceduralMaterialLibrary } from './materials';
import { buildItemModel, ITEM_RARITY_COLOR } from './models';
import {
  applyUnifiedGameLightingRig,
  applyUnifiedGameRendererToneMapping,
  createUnifiedGameEnvironment,
  UNIFIED_GAME_CAMERA,
} from './unifiedItemLighting';

const PREVIEW_SIZE = 256;
const previewCache = new Map<string, string>();
const failedCache = new Set<string>();
const subscriberMap = new Map<string, Set<(url: string | null) => void>>();
const bakeQueue: Array<{ key: string; itemId: string; rarity: ItemDef['rarity'] }> = [];
const queuedSet = new Set<string>();

let activeRaf = 0;
let idleCleanupTimer: ReturnType<typeof setTimeout> | null = null;
let sharedRenderer: THREE.WebGLRenderer | null = null;
let sharedLibs: ProceduralMaterialLibrary | null = null;
let sharedScene: THREE.Scene | null = null;
let sharedCamera: THREE.PerspectiveCamera | null = null;
let sharedEnvRT: THREE.WebGLRenderTarget | null = null;
let sharedRarityLight: THREE.PointLight | null = null;

/** Cache key combining itemId and rarity so rarity-specific glows stay distinct. */
export function getItemPreviewCacheKey(itemId: string, rarity?: ItemDef['rarity']): string {
  const resolved = rarity ?? ITEMS[itemId]?.rarity ?? 'common';
  return `${itemId}::${resolved}`;
}

export interface ItemPreviewFraming {
  tiltX: number;
  tiltY: number;
  tiltZ: number;
  fov: number;
  padFactor: number;
  cameraDir: [number, number, number];
}

/**
 * Pure framing helper so weapons, shields, armor, potions, and relics
 * each present their clearest silhouette (blade/guard, emblem, flask, gem).
 */
export function resolveItemPreviewFraming(item?: ItemDef): ItemPreviewFraming {
  if (!item) {
    return {
      tiltX: 0.1,
      tiltY: 0.42,
      tiltZ: 0,
      fov: 32,
      padFactor: 1.18,
      cameraDir: [0.14, 0.2, 1.0],
    };
  }
  const sub = (item.subType || '').toLowerCase();
  const cat = (item.category || '').toLowerCase();
  const slot = (item.slot || '').toLowerCase();

  if (sub === 'sword' || sub === 'dagger') {
    // Shared buildWeaponMeshGroup blades run along +Z; pitching -PI/2 stands them upright.
    return {
      tiltX: -Math.PI / 2 + 0.16,
      tiltY: 0.24,
      tiltZ: -0.78,
      fov: 32,
      padFactor: 1.08,
      cameraDir: [0.06, 0.22, 1.0],
    };
  }
  if (sub === 'axe' || sub === 'club' || sub === 'mace' || sub === 'hammer') {
    return {
      tiltX: -Math.PI / 2 + 0.14,
      tiltY: 0.08,
      tiltZ: -0.52,
      fov: 32,
      padFactor: 1.1,
      cameraDir: [0.06, 0.24, 1.0],
    };
  }
  if (sub === 'staff' || sub === 'wand' || sub === 'rod' || sub === 'spear') {
    return {
      tiltX: -Math.PI / 2 + 0.14,
      tiltY: 0.22,
      tiltZ: -0.72,
      fov: 32,
      padFactor: 1.08,
      cameraDir: [0.06, 0.22, 1.0],
    };
  }
  if (sub === 'bow' || sub === 'crossbow') {
    return {
      tiltX: 0.06,
      tiltY: Math.PI / 2 - 0.16,
      tiltZ: -0.44,
      fov: 32,
      padFactor: 1.1,
      cameraDir: [0.06, 0.22, 1.0],
    };
  }
  if (slot === 'shield' || sub === 'shield' || cat === 'shield') {
    // Shield front emblem normal points along -X; rotating +PI/2 around Y faces camera directly.
    return {
      tiltX: -0.04,
      tiltY: Math.PI / 2 - 0.24,
      tiltZ: 0.02,
      fov: 32,
      padFactor: 1.12,
      cameraDir: [0.04, 0.2, 1.0],
    };
  }
  if (slot === 'armor' || slot === 'head' || slot === 'legs' || slot === 'boots' || cat === 'armor') {
    return {
      tiltX: -0.04,
      tiltY: 0.34,
      tiltZ: 0,
      fov: 32,
      padFactor: 1.14,
      cameraDir: [0.08, 0.24, 1.0],
    };
  }
  if (slot === 'amulet' || cat === 'amulet') {
    return {
      tiltX: 0.52,
      tiltY: 0.18,
      tiltZ: 0,
      fov: 32,
      padFactor: 1.16,
      cameraDir: [0.04, 0.28, 1.0],
    };
  }
  if (slot === 'ring' || cat === 'ring') {
    return {
      tiltX: 0.28,
      tiltY: 0.42,
      tiltZ: 0,
      fov: 32,
      padFactor: 1.16,
      cameraDir: [0.06, 0.3, 1.0],
    };
  }
  if (cat === 'potion' || sub === 'potion') {
    return {
      tiltX: 0.08,
      tiltY: 0.38,
      tiltZ: -0.08,
      fov: 32,
      padFactor: 1.16,
      cameraDir: [0.08, 0.26, 1.0],
    };
  }
  return {
    tiltX: 0.12,
    tiltY: 0.42,
    tiltZ: 0,
    fov: 32,
    padFactor: 1.15,
    cameraDir: [
      Math.sin(UNIFIED_GAME_CAMERA.yaw),
      0.28,
      Math.cos(UNIFIED_GAME_CAMERA.yaw),
    ],
  };
}

/**
 * Builds the exact same RoomEnvironment PMREM environment map used by GameEngine.ts
 * so metallic reflections, steel sheen, obsidian grain, and colors match in-game 1:1.
 */
export function createItemStudioEnvironment(
  renderer: THREE.WebGLRenderer
): THREE.WebGLRenderTarget | null {
  return createUnifiedGameEnvironment(renderer);
}

export interface InGameItemLightingRig {
  hemiLight: THREE.HemisphereLight;
  ambientLight: THREE.AmbientLight;
  sunLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
  rarityLight: THREE.PointLight;
}

/**
 * Returns the rarity ground-ring/glow opacity scale matching GameEngine.ts loot drops.
 * (No separate studio PointLight is applied to item meshes so colors match in-game 1:1.)
 */
export function getRarityGlowIntensity(rarity?: ItemDef['rarity']): number {
  switch (rarity) {
    case 'legendary':
      return 0.96;
    case 'epic':
      return 0.96;
    case 'rare':
      return 0.96;
    case 'uncommon':
      return 0.84;
    default:
      return 0.84;
  }
}

/**
 * Attaches the EXACT GameEngine.ts surface-daylight 3-point lighting rig
 * (identical colors, directions, and intensities — zero extra studio fill lights
 * or fake glamour PointLights).
 */
export function createInGameItemLightingRig(
  scene: THREE.Scene,
  rarity?: ItemDef['rarity']
): InGameItemLightingRig {
  const { hemiLight, ambientLight, sunLight, rimLight } = applyUnifiedGameLightingRig(scene);
  const rarityHex = ITEM_RARITY_COLOR[rarity ?? 'common'] ?? ITEM_RARITY_COLOR.common;
  // Kept at intensity 0 so website item shading matches in-game 1:1 (no extra studio light).
  const rarityLight = new THREE.PointLight(rarityHex, 0, 1, 2);
  return { hemiLight, ambientLight, sunLight, rimLight, rarityLight };
}

/** Backwards-compatible alias delegating to the unified in-game lighting rig. */
export function addItemStudioLights(scene: THREE.Scene, rarity?: ItemDef['rarity']): void {
  createInGameItemLightingRig(scene, rarity);
}

/**
 * Builds the isolated item using the EXACT single-source-of-truth buildItemModel()
 * used in-game (no separate placeholder or approximate meshes).
 */
export function buildIsolatedItemPreviewGroup(
  itemId: string,
  libs: ProceduralMaterialLibrary,
  rarity?: ItemDef['rarity']
): { pivot: THREE.Group; model: THREE.Group; framing: ItemPreviewFraming; maxDim: number } {
  const itemDef = ITEMS[itemId];
  const framing = resolveItemPreviewFraming(itemDef);
  const model = buildItemModel(itemId, {
    libs,
    mode: 'studio',
    rarity: rarity ?? itemDef?.rarity,
    lowDetail: false,
  });
  model.position.set(0, 0, 0);

  model.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = false;
      obj.receiveShadow = false;
    }
  });

  // Apply category showcase tilt before computing bounding box so camera tightly frames the angled silhouette
  const tilted = new THREE.Group();
  tilted.rotation.set(framing.tiltX, framing.tiltY, framing.tiltZ);
  tilted.add(model);
  tilted.updateMatrixWorld(true);

  // Measure core item meshes (excluding floating rarity aura ring) so weapons/armor always stay prominent
  const box = new THREE.Box3();
  const tmpBox = new THREE.Box3();
  tilted.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.name !== 'itemRarityAura' && obj.name !== 'itemRarityMote') {
      tmpBox.setFromObject(obj);
      box.union(tmpBox);
    }
  });
  if (box.isEmpty()) {
    box.setFromObject(tilted);
  }
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const rawMax = Math.max(size.x, size.y, size.z, 0.25);
  const targetSpan = 1.78;
  const normScale = targetSpan / rawMax;

  const pivot = new THREE.Group();
  tilted.position.sub(center);
  pivot.scale.setScalar(normScale);
  pivot.add(tilted);
  pivot.userData = {
    builder: model.userData.builder,
    itemId,
    rarity: model.userData.rarity,
  };
  pivot.updateMatrixWorld(true);

  return { pivot, model, framing, maxDim: targetSpan };
}

let cachedContactShadowTex: THREE.CanvasTexture | null = null;
function getSoftContactShadowTexture(): THREE.CanvasTexture | null {
  if (cachedContactShadowTex) return cachedContactShadowTex;
  if (typeof document === 'undefined') return null;
  try {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    grad.addColorStop(0, 'rgba(0,0,0,0.62)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.userData = { sharedCached: true };
    cachedContactShadowTex = tex;
    return tex;
  } catch {
    return null;
  }
}

/** Creates a neutral soft contact shadow ellipse under the item (no fake studio glow tint). */
export function createItemContactShadowMesh(_rarity?: ItemDef['rarity']): THREE.Mesh | null {
  const tex = getSoftContactShadowTexture();
  if (!tex) return null;
  const geo = new THREE.PlaneGeometry(1.9, 1.9);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, -1.04, 0);
  return mesh;
}

/**
 * Creates a sleek, grounded rarity ring matching GameEngine.ts ITEM_RARITY_COLOR
 * under inspected items (proportioned so it stays fully framed even when zoomed in).
 */
export function createInGameGroundRingMesh(rarity?: ItemDef['rarity']): THREE.Mesh {
  const isRare = rarity === 'rare' || rarity === 'epic' || rarity === 'legendary';
  const colorHex = ITEM_RARITY_COLOR[rarity ?? 'common'] ?? ITEM_RARITY_COLOR.common;
  const geo = isRare
    ? new THREE.RingGeometry(0.62, 0.7, 48)
    : new THREE.RingGeometry(0.56, 0.63, 48);
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: getRarityGlowIntensity(rarity) * (isRare ? 0.56 : 0.42),
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, -1.0, 0);
  mesh.scale.setScalar(0.92);
  return mesh;
}

function disposePreviewResources() {
  if (idleCleanupTimer !== null) {
    clearTimeout(idleCleanupTimer);
    idleCleanupTimer = null;
  }
  if (sharedEnvRT) {
    sharedEnvRT.dispose();
    sharedEnvRT = null;
  }
  if (sharedLibs) {
    sharedLibs.dispose();
    sharedLibs = null;
  }
  if (sharedRenderer) {
    sharedRenderer.dispose();
    sharedRenderer = null;
  }
  sharedScene = null;
  sharedCamera = null;
  sharedRarityLight = null;
}

function ensureBakerResources(): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') return false;
  if (sharedRenderer && sharedLibs && sharedScene && sharedCamera && sharedRarityLight) return true;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = PREVIEW_SIZE;
    canvas.height = PREVIEW_SIZE;
    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'low-power',
    });
    renderer.setPixelRatio(1);
    renderer.setSize(PREVIEW_SIZE, PREVIEW_SIZE, false);
    applyUnifiedGameRendererToneMapping(renderer);
    renderer.setClearColor(0x000000, 0);

    const libs = createMaterialLibrary(renderer, false);
    const scene = new THREE.Scene();
    const rig = createInGameItemLightingRig(scene, 'common');
    sharedRarityLight = rig.rarityLight;
    sharedEnvRT = createItemStudioEnvironment(renderer);
    if (sharedEnvRT) {
      scene.environment = sharedEnvRT.texture;
    }
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 40);

    sharedRenderer = renderer;
    sharedLibs = libs;
    sharedScene = scene;
    sharedCamera = camera;
    return true;
  } catch {
    disposePreviewResources();
    return false;
  }
}

export function disposeIsolatedGroup(group: THREE.Object3D): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry && !obj.geometry.userData?.sharedCached) {
        obj.geometry.dispose();
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && !m.userData?.sharedCached) {
          m.dispose();
        }
      }
    }
  });
}

function bakeSingleItemPreview(itemId: string, rarity?: ItemDef['rarity']): string | null {
  const resolvedRarity = rarity ?? ITEMS[itemId]?.rarity ?? 'common';
  const cacheKey = getItemPreviewCacheKey(itemId, resolvedRarity);
  if (previewCache.has(cacheKey)) return previewCache.get(cacheKey) ?? null;
  if (failedCache.has(cacheKey)) return null;
  if (!ITEMS[itemId]) {
    failedCache.add(cacheKey);
    return null;
  }
  if (!ensureBakerResources() || !sharedRenderer || !sharedLibs || !sharedScene || !sharedCamera) {
    failedCache.add(cacheKey);
    return null;
  }

  let pivot: THREE.Group | null = null;
  try {
    // Keep lighting identical to in-game surface daylight (no per-rarity fake studio PointLight)
    if (sharedRarityLight) {
      sharedRarityLight.color.setHex(ITEM_RARITY_COLOR[resolvedRarity] ?? ITEM_RARITY_COLOR.common);
      sharedRarityLight.intensity = 0;
    }

    const built = buildIsolatedItemPreviewGroup(itemId, sharedLibs, resolvedRarity);
    pivot = built.pivot;
    sharedScene.add(pivot);

    const coreRadius = built.maxDim * 0.52;
    const fovRad = (built.framing.fov * Math.PI) / 180;
    const dist = Math.max(2.15, (coreRadius / Math.sin(fovRad / 2)) * built.framing.padFactor);

    const dir = new THREE.Vector3(
      built.framing.cameraDir[0],
      built.framing.cameraDir[1],
      built.framing.cameraDir[2]
    ).normalize();

    sharedCamera.fov = built.framing.fov;
    sharedCamera.updateProjectionMatrix();
    sharedCamera.position.copy(dir.multiplyScalar(dist));
    sharedCamera.lookAt(0, 0, 0);

    sharedRenderer.render(sharedScene, sharedCamera);
    const dataUrl = sharedRenderer.domElement.toDataURL('image/png');
    previewCache.set(cacheKey, dataUrl);
    return dataUrl;
  } catch {
    failedCache.add(cacheKey);
    return null;
  } finally {
    if (pivot && sharedScene) {
      sharedScene.remove(pivot);
      disposeIsolatedGroup(pivot);
    }
  }
}

function scheduleNextTick() {
  if (activeRaf || bakeQueue.length === 0) return;
  if (idleCleanupTimer !== null) {
    clearTimeout(idleCleanupTimer);
    idleCleanupTimer = null;
  }
  activeRaf = requestAnimationFrame(() => {
    activeRaf = 0;
    const next = bakeQueue.shift();
    if (next) {
      queuedSet.delete(next.key);
      const url = bakeSingleItemPreview(next.itemId, next.rarity);
      const subs = subscriberMap.get(next.key);
      if (subs) {
        for (const cb of subs) cb(url);
        subscriberMap.delete(next.key);
      }
    }
    if (bakeQueue.length > 0) {
      scheduleNextTick();
    } else {
      // Release idle WebGL context after 12s so mobile memory stays light
      idleCleanupTimer = setTimeout(() => {
        if (bakeQueue.length === 0) disposePreviewResources();
      }, 12000);
    }
  });
}

export function getCachedItemPreview(
  itemId: string,
  rarity?: ItemDef['rarity']
): string | null | undefined {
  const key = getItemPreviewCacheKey(itemId, rarity);
  if (previewCache.has(key)) return previewCache.get(key) ?? null;
  if (failedCache.has(key)) return null;
  return undefined;
}

export function requestItemPreview(
  itemId: string,
  onReady: (url: string | null) => void,
  rarity?: ItemDef['rarity']
): () => void {
  const resolvedRarity = rarity ?? ITEMS[itemId]?.rarity ?? 'common';
  const key = getItemPreviewCacheKey(itemId, resolvedRarity);
  if (previewCache.has(key)) {
    onReady(previewCache.get(key) ?? null);
    return () => {};
  }
  if (failedCache.has(key)) {
    onReady(null);
    return () => {};
  }
  if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') {
    onReady(null);
    return () => {};
  }

  let subs = subscriberMap.get(key);
  if (!subs) {
    subs = new Set();
    subscriberMap.set(key, subs);
  }
  subs.add(onReady);

  if (!queuedSet.has(key)) {
    queuedSet.add(key);
    bakeQueue.push({ key, itemId, rarity: resolvedRarity });
    scheduleNextTick();
  }

  return () => {
    const s = subscriberMap.get(key);
    if (s) {
      s.delete(onReady);
      if (s.size === 0) subscriberMap.delete(key);
    }
  };
}

export function clearItemPreviewCache(): void {
  previewCache.clear();
  failedCache.clear();
}
