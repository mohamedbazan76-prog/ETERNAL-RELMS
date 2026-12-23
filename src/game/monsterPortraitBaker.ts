import * as THREE from 'three';
import { createMaterialLibrary, type ProceduralMaterialLibrary } from './materials';
import { createMonsterModel, disposeActorRig, getGlobalMonsterStyle } from './models';
import {
  disposeMonsterPixelTextureSet,
  isRedesignedMonsterId,
} from './monsterTextures';
import { disposeRealisticMonsterMaterialPack } from './realisticMonsterTextures';

const PORTRAIT_SIZE = 144;
const portraitCache = new Map<string, string>();
const failedCache = new Set<string>();
const subscriberMap = new Map<string, Set<(url: string | null) => void>>();
const bakeQueue: string[] = [];
const queuedSet = new Set<string>();

let activeRaf = 0;
let idleCleanupTimer: ReturnType<typeof setTimeout> | null = null;
let sharedRenderer: THREE.WebGLRenderer | null = null;
let sharedLibs: ProceduralMaterialLibrary | null = null;
let sharedScene: THREE.Scene | null = null;
let sharedCamera: THREE.PerspectiveCamera | null = null;

function ensureBakerResources(): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') return false;
  if (sharedRenderer && sharedLibs && sharedScene && sharedCamera) return true;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = PORTRAIT_SIZE;
    canvas.height = PORTRAIT_SIZE;
    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: false,
      preserveDrawingBuffer: true,
      powerPreference: 'low-power',
    });
    renderer.setPixelRatio(1);
    renderer.setSize(PORTRAIT_SIZE, PORTRAIT_SIZE, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.setClearColor(0x000000, 0);

    const libs = createMaterialLibrary(renderer, false);
    const scene = new THREE.Scene();

    const hemi = new THREE.HemisphereLight(0xfef3c7, 0x1e293b, 1.35);
    const key = new THREE.DirectionalLight(0xfff1d6, 2.05);
    key.position.set(3.2, 5.4, 4.2);
    const rim = new THREE.DirectionalLight(0x60a5fa, 0.95);
    rim.position.set(-4.0, 2.8, -3.2);
    scene.add(hemi, key, rim);

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);

    sharedRenderer = renderer;
    sharedLibs = libs;
    sharedScene = scene;
    sharedCamera = camera;
    return true;
  } catch {
    disposeBakerResources();
    return false;
  }
}

function disposeBakerResources() {
  if (idleCleanupTimer !== null) {
    clearTimeout(idleCleanupTimer);
    idleCleanupTimer = null;
  }
  if (sharedLibs) {
    disposeRealisticMonsterMaterialPack(sharedLibs);
    disposeMonsterPixelTextureSet(sharedLibs);
    sharedLibs.dispose();
    sharedLibs = null;
  }
  if (sharedRenderer) {
    sharedRenderer.dispose();
    sharedRenderer = null;
  }
  sharedScene = null;
  sharedCamera = null;
}

export function clearMonsterPortraitCache(): void {
  portraitCache.clear();
  failedCache.clear();
}

function bakeSinglePortrait(monsterId: string): string | null {
  const style = getGlobalMonsterStyle();
  const cacheKey = `${monsterId}__${style}`;
  if (portraitCache.has(cacheKey)) return portraitCache.get(cacheKey) ?? null;
  if (failedCache.has(cacheKey)) return null;
  if (!ensureBakerResources() || !sharedRenderer || !sharedLibs || !sharedScene || !sharedCamera) {
    failedCache.add(cacheKey);
    return null;
  }

  const rig = createMonsterModel(monsterId, sharedLibs, `portrait_${monsterId}`, true, 'high', style);
  try {
    const id = monsterId.toLowerCase();
    // 3/4 portrait presentation angle so weapon, face, eyes & back banner/wings all read at once
    rig.body.rotation.y =
      id === 'orc_warrior' || id.includes('orc') || id.includes('minotaur')
        ? 0.56
        : id.includes('spider') || id.includes('crab') || id.includes('scarab') || id.includes('scorpion')
        ? 0.34
        : id === 'rat' || id.includes('wolf') || id.includes('jackal') || id.includes('sphinx') || id.includes('dragon') || id.includes('wyrm') || id.includes('drake') || id.includes('hydra')
        ? 0.62
        : 0.42;

    // Slight dynamic ready pose
    if (rig.leftArm && (id.includes('mummy') || id === 'pharaoh_akhenor')) {
      rig.leftArm.rotation.x = -0.68;
    }
    if (
      rig.rightArm &&
      (id.includes('orc') ||
        id.includes('skeleton') ||
        id.includes('demon') ||
        id.includes('knight') ||
        id.includes('anubis') ||
        id.includes('corsair') ||
        id.includes('pharaoh') ||
        id.includes('lich'))
    ) {
      rig.rightArm.rotation.x = -0.28;
    }

    sharedScene.add(rig.group);
    rig.group.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(rig.body);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(0.75, size.x, size.y * 1.08, size.z);
    const halfFovRad = THREE.MathUtils.degToRad(sharedCamera.fov * 0.5);
    const dist = (maxDim * 0.62) / Math.tan(halfFovRad);

    const elevFactor =
      id.includes('scarab') || id.includes('crab') || id.includes('scorpion') || id.includes('slime') || id === 'rotworm'
        ? 0.68
        : id.includes('kraken')
        ? 0.58
        : 0.52;

    sharedCamera.position.set(
      center.x + dist * 0.18,
      center.y + dist * elevFactor,
      center.z + dist * 0.92
    );
    sharedCamera.lookAt(center.x, center.y + size.y * 0.04, center.z);
    sharedCamera.updateProjectionMatrix();

    sharedRenderer.render(sharedScene, sharedCamera);
    const url = sharedRenderer.domElement.toDataURL('image/png');
    portraitCache.set(cacheKey, url);
    return url;
  } catch {
    failedCache.add(cacheKey);
    return null;
  } finally {
    sharedScene.remove(rig.group);
    disposeActorRig(rig, sharedLibs);
  }
}

function flushQueueFrame() {
  activeRaf = 0;
  let processed = 0;
  while (bakeQueue.length > 0 && processed < 4) {
    const monsterId = bakeQueue.shift()!;
    queuedSet.delete(monsterId);
    const url = bakeSinglePortrait(monsterId);
    const subs = subscriberMap.get(monsterId);
    if (subs) {
      subs.forEach((cb) => cb(url));
      subscriberMap.delete(monsterId);
    }
    processed++;
  }

  if (bakeQueue.length > 0 && typeof requestAnimationFrame !== 'undefined') {
    activeRaf = requestAnimationFrame(flushQueueFrame);
  } else {
    if (idleCleanupTimer !== null) clearTimeout(idleCleanupTimer);
    idleCleanupTimer = setTimeout(() => {
      if (bakeQueue.length === 0) {
        disposeBakerResources();
      }
    }, 450);
  }
}

export function getCachedMonsterPortrait(monsterId: string): string | null {
  return portraitCache.get(`${monsterId}__${getGlobalMonsterStyle()}`) ?? null;
}

function renderPortraitIntoContext(
  monsterId: string,
  renderer: THREE.WebGLRenderer,
  libs: ProceduralMaterialLibrary,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera
): string | null {
  const style = getGlobalMonsterStyle();
  const rig = createMonsterModel(monsterId, libs, `static_portrait_${monsterId}`, true, 'high', style);
  try {
    const id = monsterId.toLowerCase();
    rig.body.rotation.y =
      id === 'orc_warrior' || id.includes('orc') || id.includes('minotaur')
        ? 0.56
        : id.includes('spider') || id.includes('crab') || id.includes('scarab') || id.includes('scorpion')
        ? 0.34
        : id === 'rat' || id.includes('wolf') || id.includes('jackal') || id.includes('sphinx') || id.includes('dragon') || id.includes('wyrm') || id.includes('drake') || id.includes('hydra')
        ? 0.62
        : 0.42;

    if (rig.leftArm && (id.includes('mummy') || id === 'pharaoh_akhenor')) {
      rig.leftArm.rotation.x = -0.68;
    }
    if (
      rig.rightArm &&
      (id.includes('orc') ||
        id.includes('skeleton') ||
        id.includes('demon') ||
        id.includes('knight') ||
        id.includes('anubis') ||
        id.includes('corsair') ||
        id.includes('pharaoh') ||
        id.includes('lich') ||
        id.includes('ironfist') ||
        id.includes('cathedral'))
    ) {
      rig.rightArm.rotation.x = -0.28;
    }

    scene.add(rig.group);
    rig.group.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(rig.body);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(0.75, size.x, size.y * 1.08, size.z);
    const halfFovRad = THREE.MathUtils.degToRad(camera.fov * 0.5);
    const dist = (maxDim * 0.62) / Math.tan(halfFovRad);

    const elevFactor =
      id.includes('scarab') || id.includes('crab') || id.includes('scorpion') || id.includes('slime') || id === 'rotworm'
        ? 0.68
        : id.includes('kraken')
        ? 0.58
        : 0.52;

    camera.position.set(
      center.x + dist * 0.18,
      center.y + dist * elevFactor,
      center.z + dist * 0.92
    );
    camera.lookAt(center.x, center.y + size.y * 0.04, center.z);
    camera.updateProjectionMatrix();

    renderer.render(scene, camera);
    return renderer.domElement.toDataURL('image/png');
  } finally {
    scene.remove(rig.group);
    disposeActorRig(rig, libs);
  }
}

export function bakeMonsterPortraitBatch(
  monsterIds: string[],
  targetSize = 256
): Record<string, string> {
  const out: Record<string, string> = {};
  if (typeof document === 'undefined' || monsterIds.length === 0) return out;
  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;
  let renderer: THREE.WebGLRenderer | null = null;
  let libs: ProceduralMaterialLibrary | null = null;
  const scene = new THREE.Scene();
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'default',
    });
    renderer.setPixelRatio(1);
    renderer.setSize(targetSize, targetSize, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.3;
    renderer.setClearColor(0x000000, 0);

    libs = createMaterialLibrary(renderer, false);
    const hemi = new THREE.HemisphereLight(0xfef3c7, 0x1e293b, 1.45);
    const key = new THREE.DirectionalLight(0xfff1d6, 2.2);
    key.position.set(3.2, 5.4, 4.2);
    const rim = new THREE.DirectionalLight(0x7dd3fc, 1.15);
    rim.position.set(-4.2, 3.0, -3.4);
    const fill = new THREE.DirectionalLight(0xfde68a, 0.75);
    fill.position.set(-2.2, 1.4, 4.0);
    scene.add(hemi, key, rim, fill);

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);
    for (const mid of monsterIds) {
      if (!isRedesignedMonsterId(mid)) continue;
      try {
        const url = renderPortraitIntoContext(mid, renderer, libs, scene, camera);
        if (url) out[mid] = url;
      } catch {
        // skip failed individual model
      }
    }
  } finally {
    if (libs) {
      disposeRealisticMonsterMaterialPack(libs);
      disposeMonsterPixelTextureSet(libs);
      libs.dispose();
    }
    renderer?.dispose();
  }
  return out;
}

/**
 * Renders a deterministic high-resolution (default 256x256) 3D studio portrait
 * from the creature's real Three.js model for static portrait asset generation.
 */
export function bakeMonsterPortraitAtSize(monsterId: string, targetSize = 256): string | null {
  return bakeMonsterPortraitBatch([monsterId], targetSize)[monsterId] ?? null;
}

/**
 * Queues a 3D offscreen snapshot bake for redesigned monster portraits so /creatures
 * renders straight from the actual in-game 3D models.
 */
export function requestMonsterPortraitBake(
  monsterId: string,
  onReady: (dataUrl: string | null) => void
): () => void {
  if (!isRedesignedMonsterId(monsterId) || typeof document === 'undefined') {
    return () => {};
  }
  const cacheKey = `${monsterId}__${getGlobalMonsterStyle()}`;
  const cached = portraitCache.get(cacheKey);
  if (cached) {
    onReady(cached);
    return () => {};
  }
  if (failedCache.has(cacheKey)) {
    onReady(null);
    return () => {};
  }

  let subs = subscriberMap.get(monsterId);
  if (!subs) {
    subs = new Set();
    subscriberMap.set(monsterId, subs);
  }
  subs.add(onReady);

  if (idleCleanupTimer !== null) {
    clearTimeout(idleCleanupTimer);
    idleCleanupTimer = null;
  }

  if (!queuedSet.has(monsterId)) {
    queuedSet.add(monsterId);
    bakeQueue.push(monsterId);
  }

  if (!activeRaf) {
    if (typeof requestAnimationFrame !== 'undefined') {
      activeRaf = requestAnimationFrame(flushQueueFrame);
    } else {
      flushQueueFrame();
    }
  }

  return () => {
    const curSubs = subscriberMap.get(monsterId);
    if (curSubs) {
      curSubs.delete(onReady);
      if (curSubs.size === 0) subscriberMap.delete(monsterId);
    }
  };
}
