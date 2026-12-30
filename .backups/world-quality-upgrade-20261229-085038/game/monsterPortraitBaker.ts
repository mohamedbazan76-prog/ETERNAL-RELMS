import * as THREE from 'three';
import { MONSTER_TEMPLATES } from '../shared/gameData';
import type { MonsterStyle } from './graphicsSettings';
import { createMaterialLibrary, type ProceduralMaterialLibrary } from './materials';
import { createMonsterModel, disposeActorRig, getGlobalMonsterStyle } from './models';
import { disposeMonsterPixelTextureSet } from './monsterTextures';
import { disposeRealisticMonsterMaterialPack } from './realisticMonsterTextures';

const PORTRAIT_SIZE = 256;
const portraitCache = new Map<string, string>();
const failedCache = new Set<string>();
const subscriberMap = new Map<string, Set<(url: string | null) => void>>();
const bakeQueue: Array<{ key: string; monsterId: string; style: MonsterStyle }> = [];
const queuedSet = new Set<string>();

let activeRaf = 0;
let idleCleanupTimer: ReturnType<typeof setTimeout> | null = null;
let sharedRenderer: THREE.WebGLRenderer | null = null;
let sharedLibs: ProceduralMaterialLibrary | null = null;
let sharedScene: THREE.Scene | null = null;
let sharedCamera: THREE.PerspectiveCamera | null = null;
let sharedEnvRT: THREE.WebGLRenderTarget | null = null;
let sharedBiomeLight: THREE.PointLight | null = null;

export type MonsterBiomeTone = 'desert' | 'cathedral' | 'ember' | 'ice' | 'toxic' | 'frontier';

export interface MonsterBiomeLightingInfo {
  tone: MonsterBiomeTone;
  label: string;
  rimHex: number;
  glowCss: string;
  borderHex: string;
}

/** Deterministic cache key combining monsterId and active style. */
export function getMonsterPortraitCacheKey(monsterId: string, style?: MonsterStyle): string {
  return `${monsterId}__${style ?? getGlobalMonsterStyle()}`;
}

/**
 * Maps any monsterId + zone into its matching in-game biome rim lighting tint
 * so bosses and creatures glow with their authentic realm atmosphere.
 */
export function resolveMonsterBiomeLighting(
  monsterId: string,
  zone?: string
): MonsterBiomeLightingInfo {
  const hay = `${monsterId} ${zone || ''}`.toLowerCase();
  if (/(ember|fire|pyre|ignis|magma|brimstone|lava|inferno|dragon|wyrm)/.test(hay)) {
    return {
      tone: 'ember',
      label: 'Ember',
      rimHex: 0xf97316,
      glowCss: 'rgba(249,115,22,0.34)',
      borderHex: 'rgba(251,146,60,0.55)',
    };
  }
  if (/(cathedral|abyss|vespera|lich|wraith|vampire|shadow|dread|void|sanguine|ossuary|ghost|spirit)/.test(hay)) {
    return {
      tone: 'cathedral',
      label: 'Sanctum',
      rimHex: 0xc084fc,
      glowCss: 'rgba(192,132,252,0.34)',
      borderHex: 'rgba(192,132,252,0.55)',
    };
  }
  if (/(ice|frost|boreal|glacier|rime|snow|tundra|frozen)/.test(hay)) {
    return {
      tone: 'ice',
      label: 'Glacial',
      rimHex: 0x38bdf8,
      glowCss: 'rgba(56,189,248,0.32)',
      borderHex: 'rgba(56,189,248,0.52)',
    };
  }
  if (/(egypt|desert|pharaoh|anubis|scarab|mummy|sphinx|khem|dune|nile|oasis|sand|scorpion)/.test(hay)) {
    return {
      tone: 'desert',
      label: 'Desert',
      rimHex: 0xfbbf24,
      glowCss: 'rgba(251,191,36,0.32)',
      borderHex: 'rgba(246,211,101,0.55)',
    };
  }
  if (/(mire|slime|poison|bog|venom|swamp|wetland|rotworm|hydra|spider|brood)/.test(hay)) {
    return {
      tone: 'toxic',
      label: 'Frontier',
      rimHex: 0x34d399,
      glowCss: 'rgba(52,211,153,0.28)',
      borderHex: 'rgba(52,211,153,0.48)',
    };
  }
  return {
    tone: 'frontier',
    label: 'Frontier',
    rimHex: 0xfde68a,
    glowCss: 'rgba(245,158,11,0.26)',
    borderHex: 'rgba(197,160,89,0.48)',
  };
}

/**
 * Lightweight procedural studio environment so monster armor, carapace, horns,
 * claws, and metallic weapons gleam brightly instead of appearing dark/muddy.
 */
export function createMonsterStudioEnvironment(
  renderer: THREE.WebGLRenderer
): THREE.WebGLRenderTarget | null {
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x212c3f);

    const addPanel = (
      color: number,
      intensity: number,
      size: [number, number],
      pos: [number, number, number]
    ) => {
      const geo = new THREE.PlaneGeometry(size[0], size[1]);
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(intensity),
        side: THREE.DoubleSide,
      });
      const panel = new THREE.Mesh(geo, mat);
      panel.position.set(pos[0], pos[1], pos[2]);
      panel.lookAt(0, 0, 0);
      envScene.add(panel);
    };

    addPanel(0xfffaf0, 2.8, [10, 10], [0, 8, 2]);
    addPanel(0xffe7bf, 2.7, [7, 6], [6, 4.2, 5]);
    addPanel(0x9cc5f4, 2.3, [7, 6], [-6.5, 3, 4.5]);
    addPanel(0xfbbf24, 1.9, [6, 5], [5.5, -1, -5.5]);
    addPanel(0x74a4e8, 2.2, [6, 5], [-5.5, 1.5, -5.5]);
    addPanel(0x424d3b, 1.25, [14, 14], [0, -7, 0]);

    const rt = pmrem.fromScene(envScene, 0.04);
    envScene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        (obj.material as THREE.Material).dispose();
      }
    });
    pmrem.dispose();
    return rt;
  } catch {
    return null;
  }
}

export interface InGameMonsterLightingRig {
  hemiLight: THREE.HemisphereLight;
  ambientLight: THREE.AmbientLight;
  sunLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
  biomeLight: THREE.PointLight;
}

/**
 * Matches GameEngine.ts's exact outdoor 3-point lighting hex palette + cave ambient
 * fill + biome-tinted rim PointLight so monsters look identical to in-game while staying crisp.
 */
export function createInGameMonsterLightingRig(
  scene: THREE.Scene,
  monsterId: string,
  zone?: string
): InGameMonsterLightingRig {
  const biome = resolveMonsterBiomeLighting(monsterId, zone);
  const hemiLight = new THREE.HemisphereLight(0x9cc5f4, 0x424d3b, 1.55);
  const ambientLight = new THREE.AmbientLight(0x557396, 0.72);
  const sunLight = new THREE.DirectionalLight(0xffe7bf, 2.7);
  sunLight.position.set(2.8, 4.2, 3.0);
  const rimLight = new THREE.DirectionalLight(0x74a4e8, 1.8);
  rimLight.position.set(-3.6, 2.6, -3.0);
  const frontFill = new THREE.DirectionalLight(0xf1f5f9, 1.05);
  frontFill.position.set(-1.4, 1.2, 4.8);
  const biomeLight = new THREE.PointLight(biome.rimHex, 3.2, 12, 1.3);
  biomeLight.position.set(2.2, 1.2, -1.8);

  scene.add(hemiLight, ambientLight, sunLight, rimLight, frontFill, biomeLight);
  return { hemiLight, ambientLight, sunLight, rimLight, biomeLight };
}

/**
 * Applies the shared 3/4 showcase angle and ready weapon/limb pose so both the
 * offscreen baker and the interactive 3D MonsterInspectModal present identical silhouettes.
 */
export function poseMonsterForShowcase(
  rig: ReturnType<typeof createMonsterModel>,
  monsterId: string
): { elevFactor: number; yaw: number } {
  const id = monsterId.toLowerCase();
  const yaw =
    id === 'orc_warrior' || id.includes('orc') || id.includes('minotaur') || id.includes('ironfist')
      ? 0.52
      : id.includes('spider') || id.includes('crab') || id.includes('scarab') || id.includes('scorpion')
      ? 0.34
      : id === 'rat' ||
        id.includes('wolf') ||
        id.includes('jackal') ||
        id.includes('sphinx') ||
        id.includes('dragon') ||
        id.includes('wyrm') ||
        id.includes('drake') ||
        id.includes('hydra')
      ? 0.58
      : 0.42;

  rig.body.rotation.y = yaw;
  rig.group.userData = {
    ...rig.group.userData,
    builder: 'shared:createMonsterModel',
    monsterId,
  };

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

  const elevFactor =
    id.includes('scarab') ||
    id.includes('crab') ||
    id.includes('scorpion') ||
    id.includes('slime') ||
    id === 'rotworm' ||
    id === 'mireworm'
      ? 0.62
      : id.includes('kraken')
      ? 0.52
      : 0.38;

  return { elevFactor, yaw };
}

function ensureBakerResources(): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') return false;
  if (sharedRenderer && sharedLibs && sharedScene && sharedCamera && sharedBiomeLight) return true;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = PORTRAIT_SIZE;
    canvas.height = PORTRAIT_SIZE;
    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'low-power',
    });
    renderer.setPixelRatio(1);
    renderer.setSize(PORTRAIT_SIZE, PORTRAIT_SIZE, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.setClearColor(0x000000, 0);

    const libs = createMaterialLibrary(renderer, false);
    const scene = new THREE.Scene();
    const rig = createInGameMonsterLightingRig(scene, 'default');
    sharedBiomeLight = rig.biomeLight;
    sharedEnvRT = createMonsterStudioEnvironment(renderer);
    if (sharedEnvRT) {
      scene.environment = sharedEnvRT.texture;
    }

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);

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
  if (sharedEnvRT) {
    sharedEnvRT.dispose();
    sharedEnvRT = null;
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
  sharedBiomeLight = null;
}

export function clearMonsterPortraitCache(): void {
  portraitCache.clear();
  failedCache.clear();
}

function renderMonsterIntoContext(
  monsterId: string,
  renderer: THREE.WebGLRenderer,
  libs: ProceduralMaterialLibrary,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  style: MonsterStyle
): string | null {
  const rig = createMonsterModel(monsterId, libs, `portrait_${monsterId}`, true, 'high', style);
  try {
    const { elevFactor } = poseMonsterForShowcase(rig, monsterId);

    scene.add(rig.group);
    rig.group.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(rig.body);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(0.35, size.x, size.y * 1.06, size.z);
    const halfFovRad = THREE.MathUtils.degToRad(camera.fov * 0.5);
    const dist = (maxDim * 0.56) / Math.tan(halfFovRad);

    camera.position.set(
      center.x + dist * 0.14,
      center.y + dist * elevFactor,
      center.z + dist * 0.94
    );
    camera.lookAt(center.x, center.y + size.y * 0.03, center.z);
    camera.updateProjectionMatrix();

    renderer.render(scene, camera);
    return renderer.domElement.toDataURL('image/png');
  } finally {
    scene.remove(rig.group);
    disposeActorRig(rig, libs);
  }
}

function bakeSinglePortrait(monsterId: string, style: MonsterStyle): string | null {
  const cacheKey = getMonsterPortraitCacheKey(monsterId, style);
  if (portraitCache.has(cacheKey)) return portraitCache.get(cacheKey) ?? null;
  if (failedCache.has(cacheKey)) return null;
  if (!MONSTER_TEMPLATES[monsterId]) {
    failedCache.add(cacheKey);
    return null;
  }
  if (!ensureBakerResources() || !sharedRenderer || !sharedLibs || !sharedScene || !sharedCamera) {
    failedCache.add(cacheKey);
    return null;
  }

  try {
    if (sharedBiomeLight) {
      const info = resolveMonsterBiomeLighting(monsterId, MONSTER_TEMPLATES[monsterId]?.zone);
      sharedBiomeLight.color.setHex(info.rimHex);
    }
    const url = renderMonsterIntoContext(
      monsterId,
      sharedRenderer,
      sharedLibs,
      sharedScene,
      sharedCamera,
      style
    );
    if (url) {
      portraitCache.set(cacheKey, url);
    } else {
      failedCache.add(cacheKey);
    }
    return url;
  } catch {
    failedCache.add(cacheKey);
    return null;
  }
}

function flushQueueFrame() {
  activeRaf = 0;
  const next = bakeQueue.shift();
  if (next) {
    queuedSet.delete(next.key);
    const url = bakeSinglePortrait(next.monsterId, next.style);
    const subs = subscriberMap.get(next.key);
    if (subs) {
      subs.forEach((cb) => cb(url));
      subscriberMap.delete(next.key);
    }
  }

  if (bakeQueue.length > 0 && typeof requestAnimationFrame !== 'undefined') {
    activeRaf = requestAnimationFrame(flushQueueFrame);
  } else {
    if (idleCleanupTimer !== null) clearTimeout(idleCleanupTimer);
    idleCleanupTimer = setTimeout(() => {
      if (bakeQueue.length === 0) {
        disposeBakerResources();
      }
    }, 10000);
  }
}

export function getCachedMonsterPortrait(monsterId: string): string | null {
  return portraitCache.get(getMonsterPortraitCacheKey(monsterId)) ?? null;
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
  let envRT: THREE.WebGLRenderTarget | null = null;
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
    renderer.toneMappingExposure = 1.22;
    renderer.setClearColor(0x000000, 0);

    libs = createMaterialLibrary(renderer, false);
    const rig = createInGameMonsterLightingRig(scene, 'default');
    envRT = createMonsterStudioEnvironment(renderer);
    if (envRT) scene.environment = envRT.texture;

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
    const style = getGlobalMonsterStyle();
    for (const mid of monsterIds) {
      if (!MONSTER_TEMPLATES[mid]) continue;
      try {
        rig.biomeLight.color.setHex(
          resolveMonsterBiomeLighting(mid, MONSTER_TEMPLATES[mid]?.zone).rimHex
        );
        const url = renderMonsterIntoContext(mid, renderer, libs, scene, camera, style);
        if (url) out[mid] = url;
      } catch {
        // skip failed individual model
      }
    }
  } finally {
    envRT?.dispose();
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
 * Renders a deterministic high-resolution (default 256×256) 3D studio portrait
 * straight from the creature's shared in-game Three.js model builder.
 */
export function bakeMonsterPortraitAtSize(monsterId: string, targetSize = 256): string | null {
  return bakeMonsterPortraitBatch([monsterId], targetSize)[monsterId] ?? null;
}

/**
 * Queues a 3D offscreen snapshot bake for ANY monster/boss template so all
 * portal cards and Bestiary entries render straight from createMonsterModel.
 */
export function requestMonsterPortraitBake(
  monsterId: string,
  onReady: (dataUrl: string | null) => void
): () => void {
  if (typeof document === 'undefined' || !MONSTER_TEMPLATES[monsterId]) {
    onReady(null);
    return () => {};
  }
  const style = getGlobalMonsterStyle();
  const cacheKey = getMonsterPortraitCacheKey(monsterId, style);
  const cached = portraitCache.get(cacheKey);
  if (cached) {
    onReady(cached);
    return () => {};
  }
  if (failedCache.has(cacheKey)) {
    onReady(null);
    return () => {};
  }

  let subs = subscriberMap.get(cacheKey);
  if (!subs) {
    subs = new Set();
    subscriberMap.set(cacheKey, subs);
  }
  subs.add(onReady);

  if (idleCleanupTimer !== null) {
    clearTimeout(idleCleanupTimer);
    idleCleanupTimer = null;
  }

  if (!queuedSet.has(cacheKey)) {
    queuedSet.add(cacheKey);
    bakeQueue.push({ key: cacheKey, monsterId, style });
  }

  if (!activeRaf) {
    if (typeof requestAnimationFrame !== 'undefined') {
      activeRaf = requestAnimationFrame(flushQueueFrame);
    } else {
      flushQueueFrame();
    }
  }

  return () => {
    const curSubs = subscriberMap.get(cacheKey);
    if (curSubs) {
      curSubs.delete(onReady);
      if (curSubs.size === 0) subscriberMap.delete(cacheKey);
    }
  };
}
