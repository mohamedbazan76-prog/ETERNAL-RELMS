import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CSM } from 'three/addons/csm/CSM.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SSRPass } from 'three/addons/postprocessing/SSRPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  detectRecommendedQuality,
  isCapableMobileGpu,
  isCapablePcGpu,
  normalizeGraphicsQuality,
  probeGlContextCapabilities,
  resolveSceneLightBudget,
  validateHdrHalfFloatSupport,
  type CompressedTextureFormatSupport,
  type GlCapabilities,
  type GpuDeviceClass,
  type GpuVendor,
  type HdrValidationResult,
} from './qualityUtils';
import {
  clampDayNightCycleSeconds,
  computeDayNightState,
  computeServerCycleElapsedSec,
  DEFAULT_DAY_NIGHT_CYCLE_SECONDS,
  getNightBrightnessProfile,
} from './dayNightCycle';
import {
  PLAYER_COLLISION_RADIUS,
  canStepPastEntities,
  computeGentleSeparation,
  createEntityObstaclePredicate,
  getMonsterCollisionRadius,
  resolveSmoothPlayerStep,
  type BlockingEntity,
} from '../shared/entityCollision';
import { BloodDecalPool } from './bloodDecals';
import {
  computeAudioImpactWeight,
  computeDamageNumberScale,
  computeDamageRatio,
  computeHitFlashRgb,
  computeHitStopSec,
  computeKnockbackDist,
  computeScreenShakeOffset,
  computeSquashStretch,
  computeSwingArcCurve,
  isBossTemplateId,
} from './combatImpact';
export { detectRecommendedQuality, normalizeGraphicsQuality };
import {
  CAMERA_ZOOM_DEFAULT_DIST,
  CAMERA_ZOOM_MAX_DIST,
  CAMERA_ZOOM_MIN_DIST,
  DEFAULT_CAMERA_SETTINGS,
  ITEMS,
  MONSTER_TEMPLATES,
  SCENE_BUDGETS,
  VOCATIONS,
  getZoneAt,
  groundHeightAt,
  sanitizeCameraSettings,
  type CameraSettings,
  type CharacterAppearance,
  type CharacterData,
  type CombatEffectEvent,
  type DamageElement,
  type EffectsQuality,
  type EquipSlot,
  type FloorId,
  type FpsCapOption,
  type GraphicsQuality,
  type ItemRarity,
  type NetworkMonster,
  type NetworkPlayer,
  type SkullTier,
  type VocationId,
  type WorldLootBag,
} from '../shared/gameData';
import {
  FLOOR_IDS,
  WORLD_MAX_X,
  WORLD_MAX_Z,
  WORLD_MIN_X,
  WORLD_MIN_Z,
  WORLD_NPCS,
  WORLD_SECRET_PASSAGES,
  findPathWorld,
  getLandmarkAt,
  getTileAtWorld,
  isWalkableWorld,
  normalizeFloor,
  setSecretPassageState,
  tileElevationY,
  type TileKind,
} from '../shared/worldGrid';
import { isInsideForgottenCathedral } from '../shared/forgottenCathedral';
import type { CaveLightNode } from '../shared/caveDecorationPlan';
import { soundEngine, type ArmorAudioTier } from './audio';
import { createMaterialLibrary, type ProceduralMaterialLibrary } from './materials';
import {
  createCharacterModel,
  createLootBagModel,
  createMonsterModel,
  disposeActorRig,
  ITEM_RARITY_COLOR,
  prewarmMonsterPrototype,
  setGlobalMonsterStyle,
  type AnimatedActorRig,
} from './models';
import {
  getRarityVisualConfig,
} from './itemPbrMaterials';
import {
  UNIFIED_GAME_CAMERA,
  UNIFIED_GAME_LIGHTING,
  UNIFIED_GAME_RENDERER_CONFIG,
} from './unifiedItemLighting';
import { BackgroundPreloadScheduler, type PreloadTask } from './preloadQueue';
import {
  createPlayerMovementState,
  reconcileServerClickPath,
  stepCameraElevationY,
  stepPlayerMovementFrame,
  type MovementPoint,
  type PlayerMovementState,
} from './playerMovement';
import { disposeMonsterPixelTextureSet } from './monsterTextures';
import { clearMonsterPortraitCache } from './monsterPortraitBaker';
import { disposeRealisticMonsterMaterialPack } from './realisticMonsterTextures';
import { buildFantasyWorld, type BuiltWorld } from './worldBuilder';
import { AmbientWorldLife, type AmbientRegionMood } from './worldBeautifier';
import {
  computeNextFrameAnchor,
  computeSmoothedDt,
  snapShadowAnchor,
} from './frameSmoothing';
import {
  validateGroundTilePlacement,
  type GroundTilePlacementResult,
} from '../shared/groundDragRules';
import {
  EntitySnapshotBuffer,
  dampRemoteRenderPosition,
  sampleInterpolatedEntity,
  stepEntityAnimMotion,
  wrapAngleRad,
} from './entityInterpolation';
import { computeRemoteInterpDelayMs } from '../shared/reconnectPolicy';
import {
  computeCappedPixelRatio,
  computeHardwareDprCap,
  createAutoQualityScalerState,
  isWeakOrMobileDevice,
  stepAutoQualityScaler,
  stepFrameTimeEma,
  type AutoQualityScalerState,
} from './autoQualityScaler';
import {
  DEFAULT_MANUAL_GRAPHICS_SETTINGS,
  VIEW_DISTANCE_PROFILES,
  sanitizeManualGraphicsSettings,
  type BloodMode,
  type ManualGraphicsSettings,
} from './graphicsSettings';
import {
  configureGltfAssetPipeline,
  disposeGltfAssetPipeline,
  getAssetLoaderCapabilities,
} from './sculptGeo';
import {
  CombatVfxSystem,
  isHeavyHitFx,
  resolveSpellVfxLook,
  type VfxStatsSnapshot,
} from './vfxSystem';
import {
  HpDrainTracker,
  drawNameplateOverlay,
  readNameplateSettings,
  shouldIncludeNameplate,
  solveNameplateLayout,
  type NameplateEntityKind,
  type NameplateItem,
  type NameplateSettings,
  type OverlayFloaterDraw,
  type OverlayQuestDraw,
  type OverlaySpeechDraw,
} from './nameplateRenderer';

export type FloatingCombatVariant = 'normal' | 'crit' | 'miss' | 'blocked' | 'heal' | 'info';

export interface FloatingCombatText {
  id: string;
  text: string;
  color: string;
  variant: FloatingCombatVariant;
  screenX: number;
  screenY: number;
  age: number;
  duration: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  sizeScale?: number;
  critBurst?: boolean;
}

export interface ProjectedLabel {
  id: string;
  name: string;
  sub?: string;
  hpRatio: number;
  color: string;
  screenX: number;
  screenY: number;
  isTarget: boolean;
  skull?: SkullTier;
  respawnProtected?: boolean;
  disconnected?: boolean;
}

export interface QuestGuideTarget {
  x: number;
  z: number;
  floor?: FloorId;
  label: string;
  color?: number;
}

export interface QuestGuideProjection {
  distMeters: number;
  nearTarget: boolean;
  arrowLabelPos: { screenX: number; screenY: number } | null;
  edgeArrow: {
    screenX: number;
    screenY: number;
    angleDeg: number;
    distMeters: number;
    label: string;
  } | null;
}

export interface LodCounts {
  lod0: number;
  lod1: number;
  lod2: number;
  culled: number;
}

export interface PerfStats {
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  visibleEntities: number;
  totalEntities: number;
  width: number;
  height: number;
  dpr: number;
  resolutionScale: number;
  fpsCap: FpsCapOption;
  shadowsOn: boolean;
  autoReducedStage: string;
  lodCounts: LodCounts;
  quality: GraphicsQuality;
  effectsQuality: EffectsQuality;
  effectsEnabled: boolean;
  vfx: VfxStatsSnapshot;
}

export interface FloatingSpeechBubble {
  id: string;
  entityId: string;
  text: string;
  isSpellWords?: boolean;
  screenX: number;
  screenY: number;
  age: number;
  duration: number;
}

export type OverlayFrameListener = (
  labels: ProjectedLabel[],
  floaters: FloatingCombatText[],
  questGuide: QuestGuideProjection | null,
  speechBubbles: FloatingSpeechBubble[]
) => void;

export type PerfStatsListener = (stats: PerfStats) => void;

export interface EngineCallbacks {
  onMove: (x: number, z: number, rotY: number, moving: boolean, seq?: number) => void;
  onSelectEntity: (
    entityType: 'monster' | 'player' | 'loot' | 'npc',
    entityId: string,
    startAttack: boolean
  ) => void;
  onGroundClick: (x: number, z: number) => void;
  onGroundDragStart?: (info: {
    bagId: string;
    itemId: string;
    qty: number;
    clientX: number;
    clientY: number;
    isTouch: boolean;
  }) => void;
  onGroundDragMove?: (clientX: number, clientY: number) => void;
  onGroundDragEnd?: (clientX: number, clientY: number) => void;
  onLootMove?: (bagId: string, x: number, z: number) => void;
  onMovePlaceSelectChange?: (bagId: string | null) => void;
  onGroundDragNotice?: (reason: string) => void;
  onOverlayFrame?: OverlayFrameListener;
  onFirstFrameRendered?: (info: { elapsedMs: number; safeMode: boolean }) => void;
  onHitMarker?: (info: { isCrit: boolean; isPvp: boolean; amount: number; blocked: boolean }) => void;
}

interface QualityProfile {
  maxDpr: number;
  shadows: boolean;
  shadowType: THREE.ShadowMapType;
  shadowMapSize: number;
  shadowFrustum: number;
  shadowUpdateInterval: number;
  shadowMoveThreshold: number;
  rimLight: boolean;
  torchLight: boolean;
  camFar: number;
  actorCullDist: number;
  buildingCullDist: number;
  actorShadowDist: number;
  animLodDist: number;
  labelDist: number;
  overlayIntervalMs: number;
}

function getMonsterLodDistances(q: GraphicsQuality): [number, number] {
  if (q === 'low') return [15, 24];
  if (q === 'medium') return [15, 25];
  if (q === 'ultra') return [26, 44];
  return [20, 34];
}

function applyMonsterLodDistances(lod: THREE.LOD | undefined, q: GraphicsQuality): void {
  if (!lod || lod.levels.length < 3) return;
  const [d1, d2] = getMonsterLodDistances(q);
  lod.levels[1].distance = d1;
  lod.levels[2].distance = d2;
}

/** Dedicated minimum chunk/building cull distance for the character showcase so courtyard walls stay visible on Low/Medium. */
export const SHOWCASE_MIN_BUILDING_CULL_DIST = 92;

const _pmremCacheByRenderer = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();

const QUALITY_PROFILES: Record<GraphicsQuality, QualityProfile> = {
  low: {
    maxDpr: 1.0,
    shadows: false,
    shadowType: THREE.BasicShadowMap,
    shadowMapSize: 512,
    shadowFrustum: 22,
    shadowUpdateInterval: 5,
    shadowMoveThreshold: 0.8,
    rimLight: false,
    torchLight: false,
    camFar: 135,
    actorCullDist: 36,
    buildingCullDist: 56,
    actorShadowDist: 0,
    animLodDist: 16,
    labelDist: 22,
    overlayIntervalMs: 80,
  },
  medium: {
    maxDpr: 1.5,
    shadows: true,
    shadowType: THREE.PCFSoftShadowMap,
    shadowMapSize: 1024,
    shadowFrustum: 26,
    shadowUpdateInterval: 3,
    shadowMoveThreshold: 0.4,
    rimLight: true,
    torchLight: true,
    camFar: 135,
    actorCullDist: 42,
    buildingCullDist: 78,
    actorShadowDist: 16,
    animLodDist: 20,
    labelDist: 26,
    overlayIntervalMs: 66,
  },
  high: {
    maxDpr: 1.75,
    shadows: true,
    shadowType: THREE.PCFSoftShadowMap,
    shadowMapSize: 1024,
    shadowFrustum: 28,
    shadowUpdateInterval: 2,
    shadowMoveThreshold: 0.3,
    rimLight: true,
    torchLight: true,
    camFar: 165,
    actorCullDist: 56,
    buildingCullDist: 125,
    actorShadowDist: 22,
    animLodDist: 26,
    labelDist: 30,
    overlayIntervalMs: 55,
  },
  ultra: {
    maxDpr: 2.0,
    shadows: true,
    shadowType: THREE.PCFSoftShadowMap,
    shadowMapSize: 2048,
    shadowFrustum: 34,
    shadowUpdateInterval: 1,
    shadowMoveThreshold: 0.2,
    rimLight: true,
    torchLight: true,
    camFar: 210,
    actorCullDist: 72,
    buildingCullDist: 150,
    actorShadowDist: 28,
    animLodDist: 34,
    labelDist: 36,
    overlayIntervalMs: 50,
  },
};

const ELEMENT_FLASH_RGB: Record<DamageElement, [number, number, number]> = {
  physical: [0.65, 0.1, 0.06],
  fire: [0.85, 0.32, 0.05],
  ice: [0.18, 0.56, 0.85],
  death: [0.54, 0.12, 0.78],
  holy: [0.82, 0.68, 0.14],
  earth: [0.16, 0.68, 0.24],
  energy: [0.18, 0.62, 0.85],
  heal: [0.16, 0.72, 0.42],
};

const ELEMENT_CSS: Record<DamageElement, string> = {
  physical: '#f8fafc',
  fire: '#fb923c',
  energy: '#38bdf8',
  ice: '#7dd3fc',
  earth: '#4ade80',
  holy: '#facc15',
  death: '#c084fc',
  heal: '#34d399',
};

const ML_CAM_YAW = UNIFIED_GAME_CAMERA.yaw;
const ML_CAM_PITCH = UNIFIED_GAME_CAMERA.pitch;
const ML_CAM_COS_PITCH = UNIFIED_GAME_CAMERA.cosPitch;
const ML_CAM_SIN_PITCH = UNIFIED_GAME_CAMERA.sinPitch;
const ML_CAM_FOV_BASE = UNIFIED_GAME_CAMERA.fovBase;
const ML_CAM_FOV_NARROW_MAX = UNIFIED_GAME_CAMERA.fovNarrowMax;
const SHOWCASE_FOV = UNIFIED_GAME_CAMERA.showcaseFov;

function getAdaptiveGameplayFov(aspect: number): number {
  const safeAspect = Number.isFinite(aspect) && aspect > 0.2 ? aspect : 16 / 9;
  if (safeAspect >= 1.15) return ML_CAM_FOV_BASE;
  return THREE.MathUtils.clamp(
    ML_CAM_FOV_BASE + (1.15 - safeAspect) * 18,
    ML_CAM_FOV_BASE,
    ML_CAM_FOV_NARROW_MAX
  );
}

// Pre-allocated scratch math helpers (zero GC inside animation tick)
const _camTarget = new THREE.Vector3();
const _desiredCam = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _rayMouse = new THREE.Vector2();
const _torchTarget = new THREE.Vector3();
const _frustum = new THREE.Frustum();
const _projScreenMatrix = new THREE.Matrix4();
const _cullSphere = new THREE.Sphere();
const _dayFog = new THREE.Color(0x46516b);
const _portSolisFog = new THREE.Color(0x355b7a);
const _aetherportFog = new THREE.Color(0x3d6e92);
const _darkwoodFog = new THREE.Color(0x162624);
const _desertFog = new THREE.Color(0xc79a58);
const _frostpeakFog = new THREE.Color(0x4b6a8a);
const _venomMarshFog = new THREE.Color(0x1f3629);
const _calderaFog = new THREE.Color(0x381c18);
const _caveFog = new THREE.Color(0x1d1422);
const _undergroundFog = new THREE.Color(0x203242);
const _ugF2Fog = new THREE.Color(0x1c3448);
const _ugF3Fog = new THREE.Color(0x2f1e35);
const _ugF4Fog = new THREE.Color(0x2a1f42);
const _ugF5Fog = new THREE.Color(0x36193b);
const _ugCathedralFog = new THREE.Color(0x342345);
const _ugEgyptFog = new THREE.Color(0x3d2c1e);
const _ugReefFog = new THREE.Color(0x133547);
const _ugRimepeakFog = new THREE.Color(0x18344c);
const _ruinsFog = new THREE.Color(0x4c3d32);
const _aurelionFog = new THREE.Color(0x6f8fb0);
const _sylvarisFog = new THREE.Color(0x285648);
const _dreadmoorFog = new THREE.Color(0x2f2546);
const _curFog = new THREE.Color(0x46516b);
const _daySkyTint = new THREE.Color(0xffffff);
const _aetherSkyTint = new THREE.Color(0xf2f8ff);
const _darkwoodSkyTint = new THREE.Color(0x526e68);
const _desertSkyTint = new THREE.Color(0xffefd0);
const _frostSkyTint = new THREE.Color(0xd2e9ff);
const _venomSkyTint = new THREE.Color(0x6b8f72);
const _calderaSkyTint = new THREE.Color(0x7c4638);
const _caveSkyTint = new THREE.Color(0x30475c);
const _ugF2SkyTint = new THREE.Color(0x2a4663);
const _ugF3SkyTint = new THREE.Color(0x522a3a);
const _ugF4SkyTint = new THREE.Color(0x4a3166);
const _ugF5SkyTint = new THREE.Color(0x6b2654);
const _ugCathedralSkyTint = new THREE.Color(0x593c6e);
const _ugEgyptSkyTint = new THREE.Color(0x664930);
const _ugReefSkyTint = new THREE.Color(0x266575);
const _ugRimepeakSkyTint = new THREE.Color(0x2b5a82);
const _ruinsSkyTint = new THREE.Color(0xd1b89a);
const _aurelionSkyTint = new THREE.Color(0xfff6e0);
const _sylvarisSkyTint = new THREE.Color(0xbce8d4);
const _dreadmoorSkyTint = new THREE.Color(0x8872ad);
const _curSkyTint = new THREE.Color(0xffffff);

const _eldoriaSunCol = new THREE.Color(0xffe7bf);
const _desertSunCol = new THREE.Color(0xffdfa1);
const _aetherSunCol = new THREE.Color(0xfff4de);
const _solisSunCol = new THREE.Color(0xfff0d1);
const _darkwoodSunCol = new THREE.Color(0x9bc4b2);
const _frostSunCol = new THREE.Color(0xcce7ff);
const _venomSunCol = new THREE.Color(0xb6db9c);
const _calderaSunCol = new THREE.Color(0xff9d6e);
const _ruinsSunCol = new THREE.Color(0xebcba1);
const _ugSunCol = new THREE.Color(0xffe0b2);
const _ugF2SunCol = new THREE.Color(0x9be2ff);
const _ugF3SunCol = new THREE.Color(0xff9e70);
const _ugF4SunCol = new THREE.Color(0xd8b4fe);
const _ugF5SunCol = new THREE.Color(0xfca5a5);
const _ugEgyptSunCol = new THREE.Color(0xffdf9e);
const _ugReefSunCol = new THREE.Color(0x99f6e4);
const _ugRimepeakSunCol = new THREE.Color(0xb8ecff);
const _aurelionSunCol = new THREE.Color(0xfff0c8);
const _sylvarisSunCol = new THREE.Color(0xcff7db);
const _dreadmoorSunCol = new THREE.Color(0xbda6e8);
const _curSunCol = new THREE.Color(0xffe7bf);

const _eldoriaHemiSky = new THREE.Color(0x9cc5f4);
const _desertHemiSky = new THREE.Color(0xf7dcb0);
const _aetherHemiSky = new THREE.Color(0xabd6f8);
const _darkwoodHemiSky = new THREE.Color(0x4d736e);
const _frostHemiSky = new THREE.Color(0xb6dcf9);
const _venomHemiSky = new THREE.Color(0x628c68);
const _calderaHemiSky = new THREE.Color(0x8c5646);
const _ruinsHemiSky = new THREE.Color(0xb09983);
const _ugHemiSky = new THREE.Color(0x6b8eb5);
const _ugF2HemiSky = new THREE.Color(0x6ba6cf);
const _ugF3HemiSky = new THREE.Color(0xb88492);
const _ugF4HemiSky = new THREE.Color(0x9a88c2);
const _ugF5HemiSky = new THREE.Color(0xb5729a);
const _ugEgyptHemiSky = new THREE.Color(0xd9b88c);
const _ugReefHemiSky = new THREE.Color(0x52c7d4);
const _ugRimepeakHemiSky = new THREE.Color(0x7cc8f8);
const _aurelionHemiSky = new THREE.Color(0xbadcff);
const _sylvarisHemiSky = new THREE.Color(0x76cca6);
const _dreadmoorHemiSky = new THREE.Color(0x6d5896);
const _curHemiSky = new THREE.Color(0x9cc5f4);

const _eldoriaHemiGnd = new THREE.Color(0x424d3b);
const _desertHemiGnd = new THREE.Color(0x6b4c24);
const _aetherHemiGnd = new THREE.Color(0x3a352c);
const _darkwoodHemiGnd = new THREE.Color(0x243b2e);
const _frostHemiGnd = new THREE.Color(0x3a526a);
const _venomHemiGnd = new THREE.Color(0x2d442b);
const _calderaHemiGnd = new THREE.Color(0x56261d);
const _ugHemiGnd = new THREE.Color(0x996b38);
const _ugF2HemiGnd = new THREE.Color(0x876a46);
const _ugF3HemiGnd = new THREE.Color(0xa8663d);
const _ugF4HemiGnd = new THREE.Color(0x7c5a6e);
const _ugF5HemiGnd = new THREE.Color(0x8c4a56);
const _ugEgyptHemiGnd = new THREE.Color(0xa87a3d);
const _ugReefHemiGnd = new THREE.Color(0x5e7d6c);
const _aurelionHemiGnd = new THREE.Color(0x6a634c);
const _sylvarisHemiGnd = new THREE.Color(0x284d3a);
const _dreadmoorHemiGnd = new THREE.Color(0x2a2238);
const _curHemiGnd = new THREE.Color(0x2e261d);

const _eldoriaRimCol = new THREE.Color(0x74a4e8);
const _desertRimCol = new THREE.Color(0xffca6b);
const _aetherRimCol = new THREE.Color(0x93d5ff);
const _darkwoodRimCol = new THREE.Color(0x52c7a4);
const _frostRimCol = new THREE.Color(0x9be2ff);
const _venomRimCol = new THREE.Color(0x6ee788);
const _calderaRimCol = new THREE.Color(0xff7738);
const _ruinsRimCol = new THREE.Color(0xc49a76);
const _aurelionRimCol = new THREE.Color(0xfde68a);
const _sylvarisRimCol = new THREE.Color(0x6ee7b7);
const _dreadmoorRimCol = new THREE.Color(0xc084fc);
const _ugF2RimCol = new THREE.Color(0x38bdf8);
const _ugReefRimCol = new THREE.Color(0x2dd4bf);
const _ugF3RimCol = new THREE.Color(0xf97316);
const _ugF4RimCol = new THREE.Color(0xc084fc);
const _ugF5RimCol = new THREE.Color(0xf43f5e);
const _curRimCol = new THREE.Color(0x74a4e8);
const _nightFog = new THREE.Color(0x284068);
const _nightSun = new THREE.Color(0x88aae0);
const _nightHemiSky = new THREE.Color(0x6388c4);
const _dawnSun = new THREE.Color(0xff9f6b);
const _seenPlayers = new Set<string>();
const _seenMonsters = new Set<string>();
const _seenBags = new Set<string>();
const _emptyFloaters: FloatingCombatText[] = [];
const _emptyBubbles: FloatingSpeechBubble[] = [];
const _shadowDummy = new THREE.Object3D();
const _batchDummy = new THREE.Object3D();
const _flameDummy = new THREE.Object3D();
const _sunScreenPos = new THREE.Vector3();
const _csmLightDirection = new THREE.Vector3();
const MAX_POOLED_CONTACT_SHADOWS = 160;
const MAX_BATCHED_MONSTERS_PER_GROUP = 48;
const _sharedHasteRingGeo = new THREE.RingGeometry(0.68, 0.88, 18);
const _sharedShieldShellGeo = new THREE.IcosahedronGeometry(1.08, 1);
const _sharedHasteRingMat = new THREE.MeshBasicMaterial({
  color: 0x38bdf8,
  transparent: true,
  opacity: 0.65,
  side: THREE.DoubleSide,
  depthWrite: false,
});
const _sharedSacredRingMat = new THREE.MeshBasicMaterial({
  color: 0xfde047,
  transparent: true,
  opacity: 0.65,
  side: THREE.DoubleSide,
  depthWrite: false,
});
const _sharedShieldShellMat = new THREE.MeshBasicMaterial({
  color: 0x60a5fa,
  transparent: true,
  opacity: 0.34,
  wireframe: true,
  depthWrite: false,
});
const _sharedIronShellMat = new THREE.MeshBasicMaterial({
  color: 0xfbbf24,
  transparent: true,
  opacity: 0.34,
  wireframe: true,
  depthWrite: false,
});

const NPC_FLOOR_BY_ID = new Map<string, FloorId>(WORLD_NPCS.map((n) => [n.id, n.floor]));

function npcLabelColor(_id: string): string {
  // Unified cyan for NPCs per visual readability spec
  return '#22d3ee';
}

const WORLD_NPC_LABELS: {
  id: string;
  name: string;
  sub: string;
  x: number;
  y: number;
  z: number;
  floor: FloorId;
  color: string;
}[] = WORLD_NPCS.map((npc) => ({
  id: npc.id,
  name: npc.name,
  sub: npc.role,
  x: npc.x,
  y: tileElevationY(npc.x, npc.z, npc.floor) + 2.95,
  z: npc.z,
  floor: npc.floor,
  color: npcLabelColor(npc.id),
}));

function equipMatches(a: NetworkPlayer, b: NetworkPlayer): boolean {
  return (
    a.vocation === b.vocation &&
    a.weaponId === b.weaponId &&
    a.shieldId === b.shieldId &&
    a.armorId === b.armorId &&
    a.headId === b.headId &&
    a.legsId === b.legsId &&
    a.bootsId === b.bootsId &&
    a.amuletId === b.amuletId &&
    a.ringId === b.ringId &&
    a.backpackId === b.backpackId &&
    a.ammoId === b.ammoId &&
    a.appearance?.skinTone === b.appearance?.skinTone &&
    a.appearance?.hairColor === b.appearance?.hairColor &&
    a.appearance?.cloakAccent === b.appearance?.cloakAccent
  );
}

function buildEquipSig(p: NetworkPlayer): string {
  return `${p.vocation}|${p.weaponId ?? ''}|${p.shieldId ?? ''}|${p.armorId ?? ''}|${p.headId ?? ''}|${p.legsId ?? ''}|${p.bootsId ?? ''}|${p.amuletId ?? ''}|${p.ringId ?? ''}|${p.backpackId ?? ''}|${p.ammoId ?? ''}|${p.appearance?.skinTone ?? ''}|${p.appearance?.hairColor ?? ''}|${p.appearance?.cloakAccent ?? ''}`;
}

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

function createSkyDome(): { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; tex: THREE.CanvasTexture } {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Richer Rayleigh-to-Mie atmospheric gradient for crisp depth & warm horizon glow
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#091224');
  grad.addColorStop(0.18, '#14294a');
  grad.addColorStop(0.36, '#2d5584');
  grad.addColorStop(0.49, '#5e7fa3');
  grad.addColorStop(0.56, '#b09a8e');
  grad.addColorStop(0.62, '#d89d68');
  grad.addColorStop(0.72, '#4d3e3a');
  grad.addColorStop(1.0, '#121822');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal solar scattering glow band near the horizon
  const scatter = ctx.createRadialGradient(w * 0.28, h * 0.60, 12, w * 0.28, h * 0.60, 290);
  scatter.addColorStop(0, 'rgba(255, 224, 168, 0.34)');
  scatter.addColorStop(0.45, 'rgba(235, 168, 112, 0.14)');
  scatter.addColorStop(1, 'rgba(120, 110, 130, 0)');
  ctx.fillStyle = scatter;
  ctx.fillRect(0, 0, w, h);

  // Deterministic multi-magnitude twilight stars + faint nebula wash in upper dome
  let s = 91823;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 6; i++) {
    const nx = rand() * w;
    const ny = 40 + rand() * 140;
    const nr = 90 + rand() * 140;
    const nGrad = ctx.createRadialGradient(nx, ny, 8, nx, ny, nr);
    nGrad.addColorStop(0, i % 2 === 0 ? 'rgba(98, 138, 214, 0.08)' : 'rgba(148, 118, 204, 0.06)');
    nGrad.addColorStop(1, 'rgba(30, 50, 90, 0)');
    ctx.fillStyle = nGrad;
    ctx.beginPath();
    ctx.arc(nx, ny, nr, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 280; i++) {
    const x = rand() * w;
    const y = rand() * 204;
    const a = 0.14 + rand() * 0.62;
    const r = rand() > 0.90 ? 1.8 : rand() > 0.65 ? 1.25 : 0.85;
    const warm = rand() > 0.78;
    ctx.fillStyle = warm
      ? `rgba(255,238,210,${a.toFixed(2)})`
      : `rgba(220,236,255,${a.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Luminous crescent moon + layered atmospheric corona halo
  const moonX = Math.round(w * 0.72);
  const moonY = 122;
  const halo = ctx.createRadialGradient(moonX, moonY, 6, moonX, moonY, 82);
  halo.addColorStop(0, 'rgba(242, 248, 255, 0.56)');
  halo.addColorStop(0.28, 'rgba(176, 210, 252, 0.24)');
  halo.addColorStop(0.65, 'rgba(120, 162, 224, 0.08)');
  halo.addColorStop(1, 'rgba(120, 160, 220, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(moonX, moonY, 82, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(248, 252, 255, 0.95)';
  ctx.beginPath();
  ctx.arc(moonX, moonY, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#162d52';
  ctx.beginPath();
  ctx.arc(moonX + 6.5, moonY - 3.5, 13.2, 0, Math.PI * 2);
  ctx.fill();

  // Layered painterly volumetric cloud banks along upper horizon
  for (let i = 0; i < 62; i++) {
    const cx = rand() * w;
    const cy = 212 + rand() * 88;
    const rx = 42 + rand() * 92;
    const ry = 8 + rand() * 20;
    const warm = cy > 262;
    const alpha = 0.09 + rand() * 0.14;
    for (const wrap of [0, -w, w]) {
      const cGrad = ctx.createRadialGradient(cx + wrap, cy, 2, cx + wrap, cy, rx);
      cGrad.addColorStop(0, warm ? `rgba(248, 200, 156, ${alpha.toFixed(3)})` : `rgba(182, 208, 240, ${alpha.toFixed(3)})`);
      cGrad.addColorStop(0.55, warm ? `rgba(194, 156, 136, ${(alpha * 0.5).toFixed(3)})` : `rgba(124, 154, 198, ${(alpha * 0.45).toFixed(3)})`);
      cGrad.addColorStop(1, 'rgba(120, 135, 165, 0)');
      ctx.fillStyle = cGrad;
      ctx.save();
      ctx.translate(cx + wrap, cy);
      ctx.scale(1, ry / rx);
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;

  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(225, 36, 20), mat);
  mesh.frustumCulled = false;
  return { mesh, mat, tex };
}

function setRigShadowCasting(rig: AnimatedActorRig, enabled: boolean) {
  rig.group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && obj !== rig.hitProxy) {
      obj.castShadow = enabled;
    }
  });
}

export class GameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private quality: GraphicsQuality;
  private profile: QualityProfile;
  private cameraSensitivity = 1.0;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private hemiLight: THREE.HemisphereLight;
  private caveAmbientLight: THREE.AmbientLight;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private torchLight: THREE.PointLight;
  private playerFillLight: THREE.PointLight;
  private cavePointLightPool: THREE.PointLight[] = [];
  private cavePoolTargets: Array<CaveLightNode | null> = [];
  private cavePoolBestDistSq: number[] = [];
  private lastCavePoolScanFloor: FloorId = 0;
  private lastCavePoolScanFrame = -99;
  private skyDome: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; tex: THREE.CanvasTexture };
  private celestialGroup: THREE.Group;
  private sunDisc: THREE.Mesh;
  private moonDisc: THREE.Mesh;
  private starField: THREE.Points;
  private starMat: THREE.PointsMaterial;
  private currentSunOffset = { x: 26, y: 38, z: 20 };
  private fog: THREE.FogExp2;
  private libs: ProceduralMaterialLibrary;
  private world: BuiltWorld;
  private ambientLife: AmbientWorldLife | null = null;
  private raycaster = new THREE.Raycaster();
  private rayTargets: THREE.Object3D[] = [];
  private timer = new THREE.Timer();
  private contextLost = false;
  private paused = false;

  private selfId: string | null = null;
  private selfFloor: FloorId = 0;
  private selfPos = new THREE.Vector3(0, 0, 8);
  private selfRotY = Math.PI;
  private moveState: PlayerMovementState = createPlayerMovementState(0, 8, Math.PI);
  private predictedClickPath: MovementPoint[] = [];
  private selfServerSnapAt = 0;
  private lastCameraFocusPos = new THREE.Vector3(0, 0, 8);
  private selfSpeedBonus = false;
  private selfSlowed = false;
  private lastMoveSend = 0;
  private lastManualMoveAt = 0;
  private wasManualMoving = false;
  private moveSeq = 0;
  private clickMoveReqSeq = 0;
  private lastMoveAckSeq = 0;
  private latencyProvider: () => { pingMs: number; jitterMs: number; mode: string } = () => ({
    pingMs: 0,
    jitterMs: 0,
    mode: 'ws',
  });

  // Live Character Selection Showcase Mode
  private showcaseActive = true;
  private showcaseVocation: VocationId = 'knight';
  private showcaseAppearance?: CharacterAppearance;
  private showcaseAppearanceSig = '';
  private showcaseEquipment?: Partial<Record<EquipSlot, string>>;
  private showcaseEquipSig = '';
  private showcaseAngle = 0.25;
  private previewRig: AnimatedActorRig | null = null;

  // Fixed Mobile Legends-Style High-Angle Top-Down Camera (Zoom configured exclusively in Options)
  private cameraSettings: CameraSettings = { ...DEFAULT_CAMERA_SETTINGS };
  private camYaw = ML_CAM_YAW;
  private camPitch = ML_CAM_PITCH;
  private camDist = CAMERA_ZOOM_DEFAULT_DIST;
  private targetCamDist = CAMERA_ZOOM_DEFAULT_DIST;
  private camLookAt = new THREE.Vector3(0, 1.8, 6);

  // Inputs
  private joyX = 0;
  private joyY = 0;
  private keys = new Set<string>();
  private activeTouchId: number | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private lastDragX = 0;
  private lastDragY = 0;
  private dragMoved = false;
  private mouseDownButton: number | null = null;
  private pendingGroundDrag: {
    bagId: string;
    itemId: string;
    qty: number;
    startX: number;
    startY: number;
    started: boolean;
  } | null = null;
  private groundTouchDragTimer: number | null = null;
  private movePlaceMode = false;
  private movePlaceSelectedBagId: string | null = null;

  // Dynamic Scene Entities
  private playerRigs = new Map<
    string,
    {
      rig: AnimatedActorRig;
      data: NetworkPlayer;
      equipSig: string;
      speed: number;
      animMoving: boolean;
      snapshots: EntitySnapshotBuffer;
      shadowsActive: boolean;
      animAccumDt: number;
      animTickOffset: number;
      lastStepIndex: number;
      knockbackX: number;
      knockbackZ: number;
      hitStopTimer: number;
      hitFlashColor: [number, number, number];
    }
  >();
  private monsterRigs = new Map<
    string,
    {
      rig: AnimatedActorRig;
      data: NetworkMonster;
      lodKey1: string;
      lodKey2: string;
      deathTimer: number;
      speed: number;
      animMoving: boolean;
      snapshots: EntitySnapshotBuffer;
      shadowsActive: boolean;
      animAccumDt: number;
      animTickOffset: number;
      lastStepIndex: number;
      nextIdleSoundAt: number;
      knockbackX: number;
      knockbackZ: number;
      hitStopTimer: number;
      hitFlashColor: [number, number, number];
    }
  >();
  private pendingMeleeImpacts: Array<{
    remainingS: number;
    floor: FloorId;
    fx: CombatEffectEvent;
    toY: number;
    toGroundY: number;
    aimYaw: number;
  }> = [];
  private monsterBatches = new Map<
    string,
    {
      inst: THREE.InstancedMesh;
      entries: Array<{
        rig: AnimatedActorRig;
        data: NetworkMonster;
      }>;
    }
  >();
  private monsterBatchKeys: string[] = [];
  private lootMeshes = new Map<
    string,
    {
      group: THREE.Group;
      hitProxy: THREE.Mesh;
      ring: THREE.Mesh;
      itemVisual: THREE.Group;
      beam: THREE.Mesh;
      baseVisualY: number;
      baseScale: number;
      popTimer: number;
      data: WorldLootBag;
    }
  >();
  private lootBeamCandidates: Array<{
    beam: THREE.Mesh;
    dSq: number;
    hasItemOrRare: boolean;
  }> = [];
  private nearbyLootOverlayCandidates: Array<{
    id: string;
    name: string;
    rarity: ItemRarity | undefined;
    gx: number;
    gy: number;
    gz: number;
    dSq: number;
    isHovered: boolean;
  }> = [];
  private targetRing: THREE.Group;
  private targetOuterMat: THREE.MeshBasicMaterial;
  private targetInnerMat: THREE.MeshBasicMaterial;
  private moveMarkerRing: THREE.Mesh;
  private moveMarkerTimer = 0;
  private groundDropHighlightGroup: THREE.Group;
  private groundDropHighlightRingMat: THREE.MeshBasicMaterial;
  private groundDropHighlightFillMat: THREE.MeshBasicMaterial;
  private questGuideTarget: QuestGuideTarget | null = null;
  private questArrowGroup: THREE.Group;
  private questBeaconGroup: THREE.Group;
  private questBeaconDiamond: THREE.Mesh;
  private questBeaconRing: THREE.Mesh;
  private selectedTargetId: string | null = null;
  private hoveredEntityId: string | null = null;
  private lastHoverCastAt = 0;
  private selfPartyId: string | null = null;
  private nameplateSettings: NameplateSettings = readNameplateSettings();
  private hpDrainTracker = new HpDrainTracker();
  private overlayCanvas: HTMLCanvasElement | null = null;
  private overlayCtx: CanvasRenderingContext2D | null = null;
  private overlayNameplatePool: NameplateItem[] = [];
  private overlayNameplateActive: NameplateItem[] = [];
  private overlayFloaterPool: OverlayFloaterDraw[] = [];
  private overlayFloaterActive: OverlayFloaterDraw[] = [];
  private overlaySpeechPool: OverlaySpeechDraw[] = [];
  private overlaySpeechActive: OverlaySpeechDraw[] = [];
  private floaters: FloatingCombatText[] = [];
  private speechBubbles: FloatingSpeechBubble[] = [];
  private speechSeq = 0;
  private lastOverlayEmit = 0;

  // Decoupled overlay & optional perf telemetry subscribers (zero root React re-renders)
  private overlayListeners = new Set<OverlayFrameListener>();
  private perfListeners = new Set<PerfStatsListener>();
  private effectsQualityListeners = new Set<(quality: EffectsQuality, autoReduced: boolean) => void>();
  private autoQualityListeners = new Set<
    (state: {
      quality: GraphicsQuality;
      effectsQuality: EffectsQuality;
      effectsAutoReduced: boolean;
      resolutionScale: number;
      shadowsOn: boolean;
      stage: string;
    }) => void
  >();
  private frameCount = 0;
  private lastShadowPosX = 9999;
  private lastShadowPosZ = 9999;
  private lastShadowFrame = -99;
  private forceShadowUpdate = true;
  private visibleEntitiesCount = 0;
  private lodCounts: LodCounts = { lod0: 0, lod1: 0, lod2: 0, culled: 0 };
  private lastPerfSampleAt = 0;
  private lastPerfEmitAt = 0;
  private perfNotifyQueued = false;
  private frameTimeEmaMs = 16.6;
  private entityOffsetSeed = 0;
  private lastRenderTickAt = 0;
  private cachedBestTorch = new THREE.Vector3(4, 3.2, 6);
  private cachedNearestTorchDistSq = Infinity;
  private lastTorchScanFloor: FloorId = 0;
  private lastTorchScanFrame = -99;
  private cachedAudioZone = getZoneAt(0, 0, 0);
  private cachedAudioLandmark = getLandmarkAt(0, 0, 0);
  private lastZoneQueryX = 9999;
  private lastZoneQueryZ = 9999;
  private lastZoneQueryFloor: FloorId = 0;

  private frameId = 0;
  private disposed = false;
  private combatShakeEnabled = false;
  private showDamageNumbers = true;
  private shakeIntensity = 0;
  private camKickX = 0;
  private camKickZ = 0;
  private screenFlashOpacity = 0;
  private screenFlashEl: HTMLDivElement | null = null;
  private biomeGradeEl: HTMLDivElement | null = null;
  private lastBiomeGradeKey = '';
  private bossDeathSlowMoTimer = 0;
  private lootSparkleAccum = 0;
  private smoothedDt = 1 / 60;
  private openedChestIds = new Set<string>();
  private chestsInitialized = false;
  private lastFootTileKind: TileKind = 'cobble';

  // Pooled Combat VFX System, Auto-Quality Escalation, Resolution Scaling & FPS Cap
  private effectsQuality: EffectsQuality = 'high';
  private effectsAutoReduced = false;
  private cinematicEnabled = false;
  private daylightFactor = 0.5;
  private serverClockOffsetMs = 0;
  private dayNightCycleSeconds = DEFAULT_DAY_NIGHT_CYCLE_SECONDS;
  private surfaceNightMix = 0;
  private fpsCap: FpsCapOption = 'auto';
  private resolutionScale = 1.0;
  private manualGraphics: ManualGraphicsSettings = { ...DEFAULT_MANUAL_GRAPHICS_SETTINGS };
  private autoShadowsDisabled = false;
  private autoMonsterShadowsDisabled = false;
  private autoReducedStage: 'none' | 'effects' | 'res85' | 'res72' | 'shadows' | 'tier' = 'none';
  private autoScalerState: AutoQualityScalerState = createAutoQualityScalerState();
  private autoCeilingQuality: GraphicsQuality = 'ultra';
  private lowFpsAccumMs = 0;
  private readonly isMobileDevice: boolean;
  private readonly isWeakOrMobile: boolean;
  private glCaps: GlCapabilities;
  private capableMobileGpu = false;
  private contextLossCount = 0;
  private hdrValidation: HdrValidationResult = {
    supported: false,
    colorBufferExt: false,
    linearFiltering: false,
    framebufferComplete: false,
    reason: 'disabled_by_budget',
  };
  private vfx: CombatVfxSystem;
  private contactShadowGeo: THREE.PlaneGeometry;
  private contactShadowInst: THREE.InstancedMesh;
  private playerCaveGlowGeo: THREE.PlaneGeometry;
  private playerCaveGlowTex: THREE.CanvasTexture;
  private playerCaveGlowMat: THREE.MeshBasicMaterial;
  private playerCaveGlowMesh: THREE.Mesh;
  private bloodDecals: BloodDecalPool;
  private buffAuras = new Map<string, { hasteRing: THREE.Mesh; shieldShell: THREE.Mesh }>();
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private vignettePass: ShaderPass | null = null;
  private csm: CSM | null = null;
  private ssaoPass: SSAOPass | null = null;
  private ssrPass: SSRPass | null = null;
  private godRaysPass: ShaderPass | null = null;
  private csmMaterialStates = new Map<
    THREE.Material,
    {
      onBeforeCompile: THREE.Material['onBeforeCompile'];
      customProgramCacheKey: THREE.Material['customProgramCacheKey'];
      defines: THREE.Material['defines'];
    }
  >();
  private composerFailed = false;
  private csmFailed = false;
  private safeModeActive = false;
  private shaderErrorLogCount = 0;
  private lastTickErrorAt = 0;
  private preloadScheduler: BackgroundPreloadScheduler;
  private shaderWarmInFlight = false;
  private warmedMaterials: THREE.Material[] = [];
  private warmedGeometries: THREE.BufferGeometry[] = [];
  private preloadGeneration = 0;
  private lastTickCpuMs = 0;
  private pmremGenerated = false;
  private pmremTimerId = 0;
  private compileTimerId = 0;
  private firstFrameDone = false;
  private firstFrameRenderMs = 0;
  private slowFrameStreak = 0;
  private deferredWarmupScheduled = false;
  private lastTorchAudioScanFrame = -99;

  constructor(
    container: HTMLElement,
    callbacks: EngineCallbacks,
    initialQuality: GraphicsQuality = detectRecommendedQuality(),
    initialEffectsQuality: EffectsQuality = 'high',
    initialFpsCap: FpsCapOption = 'auto',
    initialCinematicEnabled = false
  ) {
    const ctorStartMs = performance.now();
    this.container = container;
    this.callbacks = callbacks;
    const normalizedQuality = normalizeGraphicsQuality(initialQuality);
    this.quality = normalizedQuality;
    this.autoCeilingQuality = normalizedQuality;
    this.profile = QUALITY_PROFILES[normalizedQuality];
    this.effectsQuality = initialEffectsQuality;
    this.cinematicEnabled = initialCinematicEnabled;
    this.fpsCap = initialFpsCap;
    this.isMobileDevice =
      typeof window !== 'undefined' &&
      (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') ||
        (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches));
    const earlyHardwareWeak = isWeakOrMobileDevice({
      isMobileDevice: this.isMobileDevice,
      isSoftwareGl: false,
      hardwareConcurrency: typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : undefined,
      deviceMemoryGb:
        typeof navigator !== 'undefined'
          ? (navigator as unknown as { deviceMemory?: number }).deviceMemory
          : undefined,
    });

    // Prefer hardware-accelerated WebGL 2 on BOTH PC (discrete NVIDIA/AMD/Intel Arc & iGPU)
    // and Android (Qualcomm Adreno / ARM Mali / Immortalis) with an opaque backbuffer
    // so the compositor skips unnecessary per-frame alpha blending.
    const wantAntialias = !this.isMobileDevice && !earlyHardwareWeak && normalizedQuality !== 'low';
    try {
      const glCanvas = document.createElement('canvas');
      const contextAttrs: WebGLContextAttributes = {
        antialias: wantAntialias,
        alpha: false,
        depth: true,
        stencil: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
        failIfMajorPerformanceCaveat: false,
      };
      const preferredGl =
        (glCanvas.getContext('webgl2', contextAttrs) as WebGL2RenderingContext | null) ||
        (glCanvas.getContext('webgl', contextAttrs) as WebGLRenderingContext | null);
      if (preferredGl) {
        this.renderer = new THREE.WebGLRenderer({
          canvas: glCanvas,
          context: preferredGl,
          antialias: wantAntialias,
          alpha: false,
          powerPreference: 'high-performance',
        });
      } else {
        this.renderer = new THREE.WebGLRenderer({
          antialias: wantAntialias,
          alpha: false,
          powerPreference: 'high-performance',
        });
      }
    } catch (err) {
      console.warn('High-performance WebGL2 context failed; retrying safe WebGL fallback:', err);
      this.renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: false,
        powerPreference: 'default',
      });
      this.safeModeActive = true;
    }

    // Inspect the newly created renderer context directly (avoids creating & losing a throwaway WebGL2 context!)
    const glCaps = probeGlContextCapabilities(this.renderer.getContext(), {
      isMobileHint: this.isMobileDevice,
    });
    this.glCaps = glCaps;
    this.isSoftwareGl = glCaps.isSoftwareGl;
    this.capableMobileGpu = this.isMobileDevice && isCapableMobileGpu(glCaps);
    this.isWeakOrMobile = isWeakOrMobileDevice({
      isMobileDevice: this.isMobileDevice,
      isSoftwareGl: this.isSoftwareGl,
      isCapableHardwareGpu: isCapablePcGpu(glCaps),
      hardwareConcurrency: typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : undefined,
      deviceMemoryGb:
        typeof navigator !== 'undefined'
          ? (navigator as unknown as { deviceMemory?: number }).deviceMemory
          : undefined,
    });
    if (this.isSoftwareGl && typeof performance !== 'undefined') {
      // Keep preview software-GL lightweight from frame 1 while preserving day/night mood & caves
      this.autoShadowsDisabled = true;
      this.quality = 'low';
      this.profile = QUALITY_PROFILES.low;
      this.resolutionScale = 0.5;
      this.effectsQuality = 'low';
    }

    this.renderer.outputColorSpace = UNIFIED_GAME_RENDERER_CONFIG.outputColorSpace;
    this.renderer.toneMapping = UNIFIED_GAME_RENDERER_CONFIG.toneMapping;
    this.renderer.toneMappingExposure = UNIFIED_GAME_RENDERER_CONFIG.toneMappingExposure;
    this.renderer.debug.checkShaderErrors = !this.isSoftwareGl;
    this.renderer.debug.onShaderError = (gl, _program, vs, fs) => {
      if (this.shaderErrorLogCount < 4) {
        this.shaderErrorLogCount++;
        const vsLog = gl.getShaderInfoLog(vs) || '';
        const fsLog = gl.getShaderInfoLog(fs) || '';
        console.error('WebGL shader compile error — activating safe fallback:', { vsLog, fsLog });
      }
      this.activateSafeRenderFallback('shader compile error');
    };
    this.applyQualityPixelRatio();
    configureGltfAssetPipeline(this.renderer);
    const shadowsOn = !this.isSoftwareGl && !this.safeModeActive && this.profile.shadows;
    this.renderer.shadowMap.enabled = shadowsOn;
    this.renderer.shadowMap.type = this.profile.shadowType;
    // Always use texel-snapped cadence updates so stationary scenes don't re-render shadow maps needlessly
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = shadowsOn;
    const initW = Math.max(1, container.clientWidth || window.innerWidth || 1);
    const initH = Math.max(1, container.clientHeight || window.innerHeight || 1);
    this.renderer.setSize(initW, initH);

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    const flashEl = document.createElement('div');
    flashEl.style.position = 'absolute';
    flashEl.style.inset = '0';
    flashEl.style.pointerEvents = 'none';
    flashEl.style.opacity = '0';
    flashEl.style.zIndex = '2';
    container.appendChild(flashEl);
    this.screenFlashEl = flashEl;

    // Zero-cost mobile-friendly cinematic vignette & subtle biome color grade (no backdrop-filter / no extra WebGL pass)
    const gradeEl = document.createElement('div');
    gradeEl.style.position = 'absolute';
    gradeEl.style.inset = '0';
    gradeEl.style.pointerEvents = 'none';
    gradeEl.style.zIndex = '1';
    gradeEl.style.transition = 'opacity 600ms ease';
    gradeEl.style.background =
      'radial-gradient(ellipse at 50% 48%, rgba(0,0,0,0) 56%, rgba(8,14,24,0.34) 100%)';
    gradeEl.style.opacity = '1';
    container.appendChild(gradeEl);
    this.biomeGradeEl = gradeEl;

    this.scene = new THREE.Scene();
    this.scene.background = _curFog;
    this.fog = new THREE.FogExp2(0x46516b, 0.0062);
    this.scene.fog = this.fog;

    // Atmospheric twilight sky dome
    this.skyDome = createSkyDome();
    this.scene.add(this.skyDome.mesh);

    // Lightweight Celestial Rig (sun disc, glowing moon disc, twinkling starfield — zero real lights)
    this.celestialGroup = new THREE.Group();
    const sunGeo = new THREE.CircleGeometry(7.5, 24);
    const sunMat = new THREE.MeshBasicMaterial({
      color: 0xfff3c4,
      transparent: true,
      opacity: 0.92,
      fog: false,
      depthWrite: false,
    });
    this.sunDisc = new THREE.Mesh(sunGeo, sunMat);
    const moonGeo = new THREE.CircleGeometry(5.6, 20);
    const moonMat = new THREE.MeshBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.88,
      fog: false,
      depthWrite: false,
    });
    this.moonDisc = new THREE.Mesh(moonGeo, moonMat);
    const starCount = 140;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const u = ((i * 73.13 + 17.7) % 100) / 100;
      const v = ((i * 41.37 + 9.3) % 100) / 100;
      const az = u * Math.PI * 2;
      const el = 0.2 + v * 1.15;
      const rad = 165;
      starPositions[i * 3] = Math.cos(az) * Math.cos(el) * rad;
      starPositions[i * 3 + 1] = Math.sin(el) * rad;
      starPositions[i * 3 + 2] = Math.sin(az) * Math.cos(el) * rad;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xe2e8f0,
      size: 1.9,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    this.starField = new THREE.Points(starGeo, this.starMat);
    this.celestialGroup.add(this.sunDisc, this.moonDisc, this.starField);
    this.celestialGroup.visible = false;
    this.sunDisc.visible = false;
    this.moonDisc.visible = false;
    this.starField.visible = false;
    this.scene.add(this.celestialGroup);

    // Schedule RoomEnvironment PMREM outside the synchronous constructor so startup stays responsive
    // while ensuring every device (including Showcase & software GL) still gets cached metallic reflections.
    const cachedEnv = _pmremCacheByRenderer.get(this.renderer);
    if (cachedEnv) {
      this.scene.environment = cachedEnv;
      this.scene.environmentIntensity = 0.42;
      this.pmremGenerated = true;
    } else {
      this.scene.environmentIntensity = 0.42;
      this.scheduleDeferredPmrem(60);
    }

    const initAspect = initW / initH;
    this.camera = new THREE.PerspectiveCamera(
      SHOWCASE_FOV,
      Number.isFinite(initAspect) && initAspect > 0 ? initAspect : 16 / 9,
      0.25,
      this.profile.camFar
    );
    const previewY = groundHeightAt(0, 6.2);
    const initPortrait = this.camera.aspect < 0.85;
    const initDist = initPortrait ? 6.2 : 4.45;
    this.camLookAt.set(0, previewY + (initPortrait ? 1.02 : 1.08), 6.05);
    this.camera.position.set(
      Math.sin(this.showcaseAngle) * initDist,
      previewY + (initPortrait ? 1.85 : 1.72),
      6.2 + Math.cos(this.showcaseAngle) * initDist
    );
    this.camera.lookAt(this.camLookAt);

    // 3-Point Stylized Fantasy Outdoor Rig + Dedicated Cave Ambient & Pooled PointLight Rig
    this.hemiLight = new THREE.HemisphereLight(
      UNIFIED_GAME_LIGHTING.hemiSkyHex,
      UNIFIED_GAME_LIGHTING.hemiGroundHex,
      UNIFIED_GAME_LIGHTING.hemiIntensity
    );
    this.scene.add(this.hemiLight);

    // Readable dark-slate cave ambient fill (0 during surface day, lifts shadow faces underground & at night)
    this.caveAmbientLight = new THREE.AmbientLight(
      UNIFIED_GAME_LIGHTING.ambientHex,
      UNIFIED_GAME_LIGHTING.ambientIntensity
    );
    this.scene.add(this.caveAmbientLight);

    this.sunLight = new THREE.DirectionalLight(
      UNIFIED_GAME_LIGHTING.sunHex,
      UNIFIED_GAME_LIGHTING.sunIntensity
    );
    this.sunLight.position.set(
      UNIFIED_GAME_LIGHTING.sunPosition[0],
      UNIFIED_GAME_LIGHTING.sunPosition[1],
      UNIFIED_GAME_LIGHTING.sunPosition[2]
    );
    this.sunLight.castShadow = shadowsOn;
    this.sunLight.shadow.mapSize.set(this.profile.shadowMapSize, this.profile.shadowMapSize);
    const d = this.profile.shadowFrustum;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 120;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.028;
    this.sunLight.shadow.radius = 2.6;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(
      UNIFIED_GAME_LIGHTING.rimHex,
      UNIFIED_GAME_LIGHTING.rimIntensity
    );
    this.rimLight.position.set(
      UNIFIED_GAME_LIGHTING.rimPosition[0],
      UNIFIED_GAME_LIGHTING.rimPosition[1],
      UNIFIED_GAME_LIGHTING.rimPosition[2]
    );
    this.rimLight.visible = !this.safeModeActive && this.profile.rimLight;
    this.scene.add(this.rimLight);

    // Legacy single flickering surface torch light (kept on capable desktop hardware GPUs only)
    this.torchLight = new THREE.PointLight(0xff9b3d, 2.6, 17, 1.75);
    this.torchLight.position.set(4, 3.2, 6);
    this.syncTorchLightAttachment();

    // Always-on player-following fill PointLight (9.5 tiles = 19m radius) for caves & moonlit nights
    this.playerFillLight = new THREE.PointLight(0xffdfb0, 0, 19, 1.35);
    this.playerFillLight.castShadow = false;
    this.playerFillLight.position.set(0, 3.2, 8);
    this.scene.add(this.playerFillLight);

    // Fixed pool of cave PointLights pre-attached once (zero dynamic add/remove shader recompiles!)
    // Hardware GPUs & mobile drive up to 5 lights; software GL keeps 2 lights to trim per-pixel shader loops.
    const cavePoolCount = this.isSoftwareGl ? 2 : 5;
    for (let i = 0; i < cavePoolCount; i++) {
      const pl = new THREE.PointLight(0xffa64d, 0, 20, 1.45);
      pl.castShadow = false;
      pl.position.set(0, -100, 0);
      this.scene.add(pl);
      this.cavePointLightPool.push(pl);
      this.cavePoolTargets.push(null);
      this.cavePoolBestDistSq.push(Infinity);
    }

    this.libs = createMaterialLibrary(this.renderer, this.isSoftwareGl);
    this.libs.applyQuality(this.quality);
    if (this.isSoftwareGl) {
      this.libs.disableCustomShaders();
    }
    this.world = buildFantasyWorld(this.renderer, this.libs, this.quality);
    this.scene.add(this.world.group);

    try {
      this.ambientLife = new AmbientWorldLife(this.quality);
      this.scene.add(this.ambientLife.group);
      this.scene.add(this.ambientLife.caveGroup);
    } catch (err) {
      console.warn('Skipped ambient world life layer:', err);
      this.ambientLife = null;
    }

    this.contactShadowGeo = new THREE.PlaneGeometry(2, 2);
    this.contactShadowGeo.rotateX(-Math.PI / 2);
    this.contactShadowInst = new THREE.InstancedMesh(
      this.contactShadowGeo,
      this.libs.contactShadow,
      MAX_POOLED_CONTACT_SHADOWS
    );
    this.contactShadowInst.count = 0;
    this.contactShadowInst.frustumCulled = false;
    this.contactShadowInst.renderOrder = 1;
    this.scene.add(this.contactShadowInst);

    // Lightweight soft radial glow beneath the player (0 PointLights) so caves and moonlit nights stay readable
    this.playerCaveGlowGeo = new THREE.PlaneGeometry(18.0, 18.0);
    this.playerCaveGlowGeo.rotateX(-Math.PI / 2);
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 128;
    glowCanvas.height = 128;
    const gctx = glowCanvas.getContext('2d');
    if (gctx) {
      const grad = gctx.createRadialGradient(64, 64, 4, 64, 64, 62);
      grad.addColorStop(0.0, 'rgba(255, 232, 186, 0.95)');
      grad.addColorStop(0.32, 'rgba(235, 214, 178, 0.56)');
      grad.addColorStop(0.66, 'rgba(155, 186, 230, 0.20)');
      grad.addColorStop(1.0, 'rgba(120, 155, 210, 0.0)');
      gctx.fillStyle = grad;
      gctx.fillRect(0, 0, 128, 128);
    }
    this.playerCaveGlowTex = new THREE.CanvasTexture(glowCanvas);
    this.playerCaveGlowMat = new THREE.MeshBasicMaterial({
      map: this.playerCaveGlowTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.playerCaveGlowMesh = new THREE.Mesh(this.playerCaveGlowGeo, this.playerCaveGlowMat);
    this.playerCaveGlowMesh.renderOrder = 2;
    this.playerCaveGlowMesh.visible = false;
    this.scene.add(this.playerCaveGlowMesh);

    this.bloodDecals = new BloodDecalPool();
    this.scene.add(this.bloodDecals.mesh);

    this.updateWorldFloorVisibility();

    // Target Selection Ring (multi-layer Tibia-style diamond lock frame + soft inner aura)
    this.targetRing = new THREE.Group();
    this.targetOuterMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const outerFrame = new THREE.Mesh(new THREE.RingGeometry(1.06, 1.26, 4), this.targetOuterMat);
    outerFrame.rotation.x = -Math.PI / 2;
    outerFrame.rotation.z = Math.PI / 4;
    this.targetRing.add(outerFrame);

    this.targetInnerMat = new THREE.MeshBasicMaterial({
      color: 0xf87171,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const innerAura = new THREE.Mesh(new THREE.RingGeometry(0.76, 1.02, 24), this.targetInnerMat);
    innerAura.rotation.x = -Math.PI / 2;
    innerAura.position.y = -0.01;
    this.targetRing.add(innerAura);

    this.targetRing.visible = false;
    this.targetRing.renderOrder = 3;
    this.scene.add(this.targetRing);

    // Click-to-Move Destination Tile Ring (emerald floor marker)
    this.moveMarkerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.72, 24),
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    this.moveMarkerRing.rotation.x = -Math.PI / 2;
    this.moveMarkerRing.visible = false;
    this.scene.add(this.moveMarkerRing);

    // Static Ground Item Drop / Move Tile Highlight Ring (emerald valid / red blocked)
    this.groundDropHighlightGroup = new THREE.Group();
    this.groundDropHighlightRingMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.groundDropHighlightFillMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const dropRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.84, 1.02, 4),
      this.groundDropHighlightRingMat
    );
    dropRingMesh.rotation.x = -Math.PI / 2;
    dropRingMesh.rotation.z = Math.PI / 4;
    const dropFillMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 1.9),
      this.groundDropHighlightFillMat
    );
    dropFillMesh.rotation.x = -Math.PI / 2;
    dropFillMesh.position.y = -0.005;
    this.groundDropHighlightGroup.add(dropFillMesh, dropRingMesh);
    this.groundDropHighlightGroup.visible = false;
    this.groundDropHighlightGroup.renderOrder = 4;
    this.scene.add(this.groundDropHighlightGroup);

    // 3D Quest Guidance Arrow
    this.questArrowGroup = new THREE.Group();
    const arrowGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.65,
      metalness: 0.55,
      roughness: 0.25,
    });
    const arrowCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.92,
    });
    const arrowHead = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.72, 4), arrowGoldMat);
    arrowHead.rotation.x = Math.PI / 2;
    arrowHead.position.z = 0.42;
    const arrowShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.64, 8), arrowGoldMat);
    arrowShaft.rotation.x = Math.PI / 2;
    arrowShaft.position.z = -0.18;
    const arrowTailFins = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.22), arrowGoldMat);
    arrowTailFins.position.z = -0.44;
    const arrowHalo = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.04, 8, 24), arrowCoreMat);
    arrowHalo.rotation.x = Math.PI / 2;
    arrowHalo.position.y = -0.05;
    this.questArrowGroup.add(arrowHead, arrowShaft, arrowTailFins, arrowHalo);
    this.questArrowGroup.visible = false;
    this.scene.add(this.questArrowGroup);

    // 3D Quest Target Beacon
    this.questBeaconGroup = new THREE.Group();
    const beaconBeamMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beaconBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.62, 3.2, 16, 1, true), beaconBeamMat);
    beaconBeam.position.y = 1.65;
    this.questBeaconRing = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.22, 32),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    this.questBeaconRing.rotation.x = -Math.PI / 2;
    this.questBeaconRing.position.y = 0.1;
    this.questBeaconDiamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.34, 0),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.85,
        metalness: 0.4,
        roughness: 0.2,
      })
    );
    this.questBeaconDiamond.position.y = 2.75;
    this.questBeaconGroup.add(beaconBeam, this.questBeaconRing, this.questBeaconDiamond);
    this.questBeaconGroup.visible = false;
    this.scene.add(this.questBeaconGroup);

    this.raycaster.layers.set(1);

    const initBudget = this.getCurrentLightBudget();
    this.vfx = new CombatVfxSystem(this.scene, this.effectsQuality, {
      disableLights: initBudget.maxVfxPointLights === 0,
    });

    // Keep HDR post-processing off software renderers, weak/mobile GPUs, safe mode, or GPUs failing
    // extension, linear filtering, or real RGBA16F/HALF_FLOAT framebuffer completeness checks.
    // Failing HDR validation disables ONLY EffectComposer bloom (preserving PBR, PMREM, shadows, water, sky, VFX).
    const hdrCheck: HdrValidationResult = initBudget.allowPostProcessing
      ? validateHdrHalfFloatSupport(this.renderer.getContext(), this.renderer.capabilities.isWebGL2)
      : {
          supported: false,
          colorBufferExt: false,
          linearFiltering: false,
          framebufferComplete: false,
          reason: 'disabled_by_budget',
        };
    this.hdrValidation = hdrCheck;
    const canUsePostProcessing = hdrCheck.supported;

    if (canUsePostProcessing) {
      try {
        const gl = this.renderer.getContext();
        const isWebGL2 = this.renderer.capabilities.isWebGL2;
        const maxSamples = isWebGL2 && gl ? Number(gl.getParameter((gl as WebGL2RenderingContext).MAX_SAMPLES) || 0) : 0;
        const hdrTarget = new THREE.WebGLRenderTarget(
          Math.max(1, initW),
          Math.max(1, initH),
          {
            type: THREE.HalfFloatType,
            samples: !this.isMobileDevice && maxSamples >= 4 ? 4 : 0,
          }
        );
        this.composer = new EffectComposer(this.renderer, hdrTarget);
        this.composer.setPixelRatio(this.renderer.getPixelRatio());
        this.composer.setSize(initW, initH);
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        this.bloomPass = new UnrealBloomPass(
          new THREE.Vector2(Math.max(1, Math.floor(initW * 0.5)), Math.max(1, Math.floor(initH * 0.5))),
          0.28,
          0.38,
          1.02
        );
        this.composer.addPass(this.bloomPass);
        this.vignettePass = new ShaderPass({
            uniforms: {
              tDiffuse: { value: null },
              darkness: { value: this.manualGraphics.cinematicToneAndVignette !== false ? 0.14 : 0 },
            },
            vertexShader: `
              varying vec2 vUv;
              void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
              }
            `,
            fragmentShader: `
              uniform sampler2D tDiffuse;
              uniform float darkness;
              varying vec2 vUv;
              void main() {
                vec4 color = texture2D(tDiffuse, vUv);
                float vignette = smoothstep(0.38, 0.96, length((vUv - 0.5) * 1.4142));
                color.rgb *= 1.0 - vignette * darkness;
                gl_FragColor = color;
              }
            `,
          });
        this.composer.addPass(this.vignettePass);
        this.composer.addPass(new OutputPass());
      } catch (err) {
        console.warn('EffectComposer disabled; falling back to direct WebGL rendering:', err);
        this.disableComposer();
      }
    }

    // Mount live 3D preview hero in Eldoria courtyard for character selection screen
    try {
      this.rebuildPreviewHero('knight', undefined, undefined, true);
    } catch (err) {
      console.warn('Preview hero build skipped:', err);
    }
    this.syncCinematicRendering();

    const ctorElapsedMs = performance.now() - ctorStartMs;
    // Never falsely banish real hardware GPUs into safe/low mode due to cold JS startup or texture bake time.
    if ((this.isSoftwareGl && ctorElapsedMs > 1200) || ctorElapsedMs > 15000) {
      if (!this.safeModeActive) {
        this.activateSafeRenderFallback(`slow startup (${Math.round(ctorElapsedMs)}ms)`);
      }
    }

    this.preloadScheduler = new BackgroundPreloadScheduler(Object.keys(MONSTER_TEMPLATES));
    this.preloadScheduler.reset(Object.keys(MONSTER_TEMPLATES), performance.now());

    if (typeof window !== 'undefined') {
      (window as unknown as { __eternalGameEngine?: GameEngine }).__eternalGameEngine = this;
    }

    this.timer.connect(document);
    this.bindEvents();
    this.frameId = requestAnimationFrame(this.tick);
  }

  private formatShowcaseEquipSig(eq?: Partial<Record<EquipSlot, string>>): string {
    if (!eq) return 'default';
    return `${eq.head ?? ''}|${eq.armor ?? ''}|${eq.weapon ?? ''}|${eq.shield ?? ''}|${eq.legs ?? ''}|${eq.boots ?? ''}|${eq.amulet ?? ''}|${eq.ring ?? ''}|${eq.backpack ?? ''}|${eq.ammo ?? ''}`;
  }

  private getCurrentLightBudget() {
    return resolveSceneLightBudget({
      quality: this.quality,
      isSoftwareGl: this.isSoftwareGl,
      isWeakOrMobile: this.isWeakOrMobile,
      safeModeActive: this.safeModeActive,
      lampsEnabled: this.manualGraphics.lightingAndLamps,
      effectsQuality: this.effectsQuality,
      capableMobileGpu: this.capableMobileGpu,
    });
  }

  /**
   * Read-only GPU & rendering diagnostics snapshot for PC/Android hardware verification.
   * Zero per-frame overhead and zero UI clutter.
   */
  public getGpuDiagnostics(): {
    vendor: string;
    vendorId: GpuVendor;
    renderer: string;
    deviceClass: GpuDeviceClass;
    isHardwareAccelerated: boolean;
    isSoftwareGl: boolean;
    webglVersion: 'webgl2' | 'webgl1' | 'none';
    maxTextureSize: number;
    maxCubeMapSize: number;
    maxRenderbufferSize: number;
    maxSamples: number;
    maxAnisotropy: number;
    maxTextureImageUnits: number;
    floatColorBuffer: boolean;
    halfFloatColorBuffer: boolean;
    compressedTextures: CompressedTextureFormatSupport;
    quality: GraphicsQuality;
    effectsQuality: EffectsQuality;
    safeModeActive: boolean;
    isMobileDevice: boolean;
    isWeakOrMobile: boolean;
    capableMobileGpu: boolean;
    pixelRatio: number;
    resolutionScale: number;
    canvasWidth: number;
    canvasHeight: number;
    shadowsEnabled: boolean;
    shadowType: number;
    shadowMapSize: number;
    shadowAutoUpdate: boolean;
    hasEnvMap: boolean;
    environmentIntensity: number;
    hasComposer: boolean;
    hdrValidation: HdrValidationResult;
    contextLossCount: number;
    drawCalls: number;
    triangles: number;
    geometries: number;
    textures: number;
    programs: number | null;
    emaFrameTimeMs: number;
    estimatedFps: number;
  } {
    const info = this.renderer.info;
    const ema = Number.isFinite(this.frameTimeEmaMs) && this.frameTimeEmaMs > 0 ? this.frameTimeEmaMs : 0;
    return {
      vendor: this.glCaps.vendor,
      vendorId: this.glCaps.vendorId,
      renderer: this.glCaps.renderer,
      deviceClass: this.glCaps.deviceClass,
      isHardwareAccelerated: this.glCaps.isHardwareAccelerated,
      isSoftwareGl: this.isSoftwareGl,
      webglVersion: this.glCaps.webglVersion,
      maxTextureSize: this.glCaps.maxTextureSize,
      maxCubeMapSize: this.glCaps.maxCubeMapSize,
      maxRenderbufferSize: this.glCaps.maxRenderbufferSize,
      maxSamples: this.glCaps.maxSamples,
      maxAnisotropy: this.glCaps.maxAnisotropy,
      maxTextureImageUnits: this.glCaps.maxTextureImageUnits,
      floatColorBuffer: this.glCaps.floatColorBuffer,
      halfFloatColorBuffer: this.glCaps.halfFloatColorBuffer,
      compressedTextures: { ...this.glCaps.compressedTextures },
      quality: this.quality,
      effectsQuality: this.effectsQuality,
      safeModeActive: this.safeModeActive,
      isMobileDevice: this.isMobileDevice,
      isWeakOrMobile: this.isWeakOrMobile,
      capableMobileGpu: this.capableMobileGpu,
      pixelRatio: this.renderer.getPixelRatio(),
      resolutionScale: this.resolutionScale,
      canvasWidth: this.renderer.domElement.width,
      canvasHeight: this.renderer.domElement.height,
      shadowsEnabled: this.renderer.shadowMap.enabled,
      shadowType: this.renderer.shadowMap.type,
      shadowMapSize: this.sunLight?.shadow?.mapSize?.x ?? 0,
      shadowAutoUpdate: this.renderer.shadowMap.autoUpdate,
      hasEnvMap: Boolean(this.scene.environment),
      environmentIntensity: this.scene.environmentIntensity,
      hasComposer: Boolean(this.composer),
      hdrValidation: { ...this.hdrValidation },
      contextLossCount: this.contextLossCount,
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      programs: info.programs?.length ?? null,
      emaFrameTimeMs: Number(ema.toFixed(2)),
      estimatedFps: ema > 0 ? Number((1000 / ema).toFixed(1)) : 0,
    };
  }

  private syncCaveKeyLightsBudget() {
    if (!this.world?.caveLampGroups) return;
    const budget = this.getCurrentLightBudget();
    const allowRealCaveKeyLights =
      budget.allowTorchPointLight && this.manualGraphics.lightingAndLamps && this.quality !== 'low';
    for (const grp of Object.values(this.world.caveLampGroups)) {
      if (!grp) continue;
      for (let i = 0; i < grp.children.length; i++) {
        const child = grp.children[i];
        if ((child as THREE.PointLight).isLight && (child as THREE.PointLight).isPointLight) {
          child.visible = allowRealCaveKeyLights;
        }
      }
    }
  }

  private syncTorchLightAttachment() {
    this.syncCaveKeyLightsBudget();
    if (!this.torchLight) return;
    const budget = this.getCurrentLightBudget();
    const shouldAttach = budget.allowTorchPointLight && this.profile.torchLight;
    if (shouldAttach) {
      if (!this.torchLight.parent) {
        this.scene.add(this.torchLight);
      }
      this.torchLight.visible = true;
    } else {
      this.torchLight.visible = false;
      this.torchLight.intensity = 0;
      if (this.torchLight.parent) {
        this.scene.remove(this.torchLight);
      }
    }
  }

  private scheduleDeferredPmrem(delayMs = 80) {
    if (this.disposed || this.pmremGenerated || this.pmremTimerId) return;
    const cached = _pmremCacheByRenderer.get(this.renderer);
    if (cached) {
      this.scene.environment = cached;
      this.scene.environmentIntensity = 0.42;
      this.pmremGenerated = true;
      return;
    }
    this.pmremTimerId = window.setTimeout(() => {
      this.pmremTimerId = 0;
      if (this.disposed || this.contextLost || this.pmremGenerated) return;
      const existing = _pmremCacheByRenderer.get(this.renderer);
      if (existing) {
        this.scene.environment = existing;
        this.scene.environmentIntensity = 0.42;
        this.pmremGenerated = true;
        return;
      }
      let pmrem: THREE.PMREMGenerator | null = null;
      try {
        pmrem = new THREE.PMREMGenerator(this.renderer);
        const envTex = pmrem.fromScene(
          new RoomEnvironment(),
          UNIFIED_GAME_RENDERER_CONFIG.pmremBlur
        ).texture;
        _pmremCacheByRenderer.set(this.renderer, envTex);
        this.scene.environment = envTex;
        this.scene.environmentIntensity = 0.42;
        this.pmremGenerated = true;
      } catch (err) {
        console.warn('Skipped deferred RoomEnvironment PMREM:', err);
        this.scene.environment = null;
      } finally {
        pmrem?.dispose();
      }
    }, delayMs);
  }

  private resetFrameTimeBaseline(warmupMs = 1500) {
    this.frameTimeEmaMs = 16.6;
    this.slowFrameStreak = 0;
    this.lowFpsAccumMs = 0;
    this.autoScalerState.lowFpsAccumMs = 0;
    this.autoScalerState.severeFpsAccumMs = 0;
    this.autoScalerState.highFpsAccumMs = 0;
    this.autoScalerState.warmupRemainingMs = Math.max(
      this.autoScalerState.warmupRemainingMs,
      warmupMs
    );
    this.timer.reset();
  }

  private scheduleDeferredGpuWarmup() {
    if (
      this.deferredWarmupScheduled ||
      this.disposed ||
      this.safeModeActive ||
      this.isSoftwareGl ||
      this.isWeakOrMobile
    ) {
      return;
    }
    this.deferredWarmupScheduled = true;
    const budget = this.getCurrentLightBudget();
    if (budget.allowPmrem && !this.pmremGenerated && !this.pmremTimerId) {
      this.scheduleDeferredPmrem(450);
    }
    if (typeof this.renderer.compileAsync === 'function') {
      this.compileTimerId = window.setTimeout(() => {
        this.compileTimerId = 0;
        if (this.disposed || this.contextLost || this.safeModeActive) return;
        void this.renderer.compileAsync(this.scene, this.camera).catch(() => {});
      }, 850);
    }
  }

  public isSafeFallbackActive(): boolean {
    return this.safeModeActive;
  }

  public isFirstFrameRendered(): boolean {
    return this.firstFrameDone;
  }

  private rebuildPreviewHero(
    vocation: VocationId,
    appearance?: CharacterAppearance,
    equipment?: Partial<Record<EquipSlot, string>>,
    skipImmediateRender = false
  ) {
    if (this.previewRig) {
      this.scene.remove(this.previewRig.group);
      this.unregisterCsmMaterials(this.previewRig.group);
      disposeActorRig(this.previewRig, this.libs);
      this.previewRig = null;
    }
    this.showcaseVocation = vocation;
    this.showcaseAppearance = appearance;
    this.showcaseAppearanceSig = `${appearance?.skinTone ?? ''}|${appearance?.hairColor ?? ''}|${appearance?.cloakAccent ?? ''}`;
    this.showcaseEquipment = equipment;
    this.showcaseEquipSig = this.formatShowcaseEquipSig(equipment);
    const voc = VOCATIONS[vocation];
    const eq = equipment ?? {
      weapon: voc.startingWeapon,
      shield: voc.startingShield,
      armor: voc.startingArmor,
      ammo: vocation === 'paladin' ? 'arrows' : undefined,
    };
    const rig = createCharacterModel(vocation, this.libs, 'preview-hero', true, {
      weaponId: eq.weapon,
      shieldId: eq.shield,
      armorId: eq.armor,
      headId: eq.head,
      legsId: eq.legs,
      bootsId: eq.boots,
      amuletId: eq.amulet,
      ringId: eq.ring,
      backpackId: eq.backpack,
      ammoId: eq.ammo,
      appearance,
      lowDetail: this.quality === 'low',
    });
    const py = groundHeightAt(0, 6.2);
    rig.group.position.set(0, py, 6.2);
    rig.group.rotation.y = 0.22;
    rig.attackAnim = 0;
    this.scene.add(rig.group);
    this.previewRig = rig;
    this.registerCsmMaterials(rig.group);
    if (this.showcaseActive && !this.contextLost) {
      const isPortrait = this.camera.aspect < 0.85;
      const orbitDist = isPortrait ? 6.2 : 4.45;
      this.camLookAt.set(0, py + (isPortrait ? 1.02 : 1.08), 6.05);
      this.camera.position.set(
        Math.sin(this.showcaseAngle) * orbitDist,
        py + (isPortrait ? 1.85 : 1.72),
        6.2 + Math.cos(this.showcaseAngle) * orbitDist
      );
      this.camera.lookAt(this.camLookAt);
      if (!skipImmediateRender) {
        this.renderActiveFrame();
      }
    }
  }

  private disableComposer() {
    this.composerFailed = true;
    this.disposeCinematicPass(this.ssaoPass);
    this.disposeCinematicPass(this.ssrPass);
    this.disposeCinematicPass(this.godRaysPass);
    this.ssaoPass = null;
    this.ssrPass = null;
    this.godRaysPass = null;
    if (this.composer) {
      try {
        this.composer.dispose();
      } catch {
        // ignore dispose errors during fallback
      }
      this.composer = null;
      this.bloomPass = null;
    }
  }

  private activateSafeRenderFallback(reason: string) {
    if (this.safeModeActive) return;
    this.safeModeActive = true;
    console.warn(`GameEngine entering safe render fallback (${reason})`);
    if (this.pmremTimerId) {
      clearTimeout(this.pmremTimerId);
      this.pmremTimerId = 0;
    }
    if (this.compileTimerId) {
      clearTimeout(this.compileTimerId);
      this.compileTimerId = 0;
    }
    this.disableComposer();
    this.csmFailed = true;
    try {
      this.disposeCsm();
    } catch {
      this.csm = null;
    }
    this.autoShadowsDisabled = true;
    this.autoMonsterShadowsDisabled = true;
    this.renderer.shadowMap.enabled = false;
    this.sunLight.castShadow = false;
    this.rimLight.visible = false;
    this.torchLight.visible = false;
    this.torchLight.intensity = 0;
    if (this.torchLight.parent) {
      this.scene.remove(this.torchLight);
    }
    try {
      this.vfx.disableLights();
    } catch {
      // ignore VFX light cleanup errors
    }
    this.syncCaveKeyLightsBudget();
    // Preserve RoomEnvironment PMREM unless a shader compile or direct render exception occurred
    if (reason === 'shader compile error' || reason === 'direct render exception') {
      this.scene.environment = null;
    }
    try {
      this.libs.disableCustomShaders();
    } catch {
      // ignore custom shader disable errors
    }
    // Strip custom onBeforeCompile only where actually attached before applying low PBR maps
    const defaultCompile = THREE.Material.prototype.onBeforeCompile;
    try {
      this.scene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial && m.onBeforeCompile !== defaultCompile) {
            m.onBeforeCompile = defaultCompile;
            m.customProgramCacheKey = () => 'er_safe_std_v1';
            m.needsUpdate = true;
          }
        }
      });
    } catch {
      // ignore traverse errors during emergency fallback
    }
    try {
      this.libs.applyQuality('low');
    } catch {
      // ignore material preset errors during emergency fallback
    }
    this.quality = 'low';
    this.profile = QUALITY_PROFILES.low;
    this.resolutionScale = Math.min(this.resolutionScale, 0.5);
    this.effectsQuality = 'low';
    this.vfx.setQuality('low');
    this.applyQualityPixelRatio();
    if (this.camera) {
      const nextFar = Math.min(this.camera.far, this.profile.camFar);
      if (this.camera.far !== nextFar) {
        this.camera.far = nextFar;
        this.camera.updateProjectionMatrix();
      }
    }
    for (const entry of this.monsterRigs.values()) {
      setRigShadowCasting(entry.rig, false);
      applyMonsterLodDistances(entry.rig.lod, 'low');
      entry.shadowsActive = false;
    }
    for (const entry of this.playerRigs.values()) {
      setRigShadowCasting(entry.rig, false);
      entry.shadowsActive = false;
    }
    this.updateWorldFloorVisibility();
    this.notifyAutoQuality();
  }

  private isPostProcessingActive(): boolean {
    return Boolean(
      this.composer &&
        !this.composerFailed &&
        !this.safeModeActive &&
        !this.isSoftwareGl &&
        this.quality !== 'low' &&
        this.effectsQuality !== 'low' &&
        !this.effectsAutoReduced
    );
  }

  private isBloomActive(): boolean {
    return this.isPostProcessingActive() && this.vfx.isEnabled();
  }

  private isCinematicRenderingEligible(): boolean {
    return Boolean(
      this.cinematicEnabled &&
        this.composer &&
        !this.composerFailed &&
        !this.csmFailed &&
        !this.safeModeActive &&
        !this.isSoftwareGl &&
        this.effectsQuality === 'high' &&
        !this.effectsAutoReduced &&
        (this.quality === 'high' || this.quality === 'ultra')
    );
  }

  private registerCsmMaterials(root: THREE.Object3D) {
    const csm = this.csm;
    if (!csm) return;

    root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (!(material instanceof THREE.MeshStandardMaterial) || this.csmMaterialStates.has(material)) {
          continue;
        }

        const original = {
          onBeforeCompile: material.onBeforeCompile,
          customProgramCacheKey: material.customProgramCacheKey,
          defines: material.defines ? { ...material.defines } : undefined,
        };
        csm.setupMaterial(material);
        const csmOnBeforeCompile = material.onBeforeCompile;
        material.onBeforeCompile = function (shader, renderer) {
          csmOnBeforeCompile.call(this, shader, renderer);
          original.onBeforeCompile.call(this, shader, renderer);
        };
        material.customProgramCacheKey = function () {
          return `${original.customProgramCacheKey.call(this)}|csm-v1`;
        };
        material.needsUpdate = true;
        this.csmMaterialStates.set(material, original);
      }
    });
  }

  private createCsm() {
    if (this.csm || this.csmFailed || this.safeModeActive) return;

    try {
      this.scene.remove(this.sunLight, this.sunLight.target, this.rimLight);
      this.csm = new CSM({
        camera: this.camera,
        parent: this.scene,
        cascades: 3,
        maxFar: Math.min(this.profile.camFar, this.quality === 'ultra' ? 110 : 80),
        mode: 'practical',
        shadowMapSize: this.quality === 'ultra' ? 1024 : 768,
        lightNear: 2,
        lightFar: 110,
        lightDirection: _csmLightDirection
          .copy(this.sunLight.target.position)
          .sub(this.sunLight.position)
          .normalize(),
        lightIntensity: this.sunLight.intensity,
      });
      this.csm.fade = true;
      this.csm.updateFrustums();
      for (const light of this.csm.lights) {
        light.color.copy(this.sunLight.color);
        light.shadow.bias = -0.0005;
        light.shadow.normalBias = 0.02;
        light.shadow.mapSize.set(this.csm.shadowMapSize, this.csm.shadowMapSize);
        light.castShadow = this.renderer.shadowMap.enabled && !this.autoShadowsDisabled;
      }
      this.registerCsmMaterials(this.scene);
    } catch (err) {
      console.warn('CSM disabled; falling back to single directional sun light:', err);
      this.csmFailed = true;
      this.csm = null;
      this.scene.add(this.sunLight, this.sunLight.target, this.rimLight);
      this.sunLight.visible = true;
      this.rimLight.visible = !this.safeModeActive && this.profile.rimLight;
    }
  }

  private createSsaoPass() {
    if (!this.composer || this.ssaoPass) return;
    const width = Math.max(1, Math.floor((this.container.clientWidth || window.innerWidth) * 0.5));
    const height = Math.max(1, Math.floor((this.container.clientHeight || window.innerHeight) * 0.5));
    this.ssaoPass = new SSAOPass(this.scene, this.camera, width, height, 12);
    this.ssaoPass.kernelRadius = 4;
    this.ssaoPass.minDistance = 0.005;
    this.ssaoPass.maxDistance = 0.08;
    this.composer.insertPass(this.ssaoPass, 1);
  }

  private createSsrPass() {
    if (!this.composer || this.ssrPass) return;
    const waterMeshes: THREE.Mesh[] = [];
    this.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      if (
        object.userData.wetSurface === true ||
        materials.some(
          (material) => material === this.libs.water || material.userData.wetSurface === true
        )
      ) {
        waterMeshes.push(object);
      }
    });
    if (waterMeshes.length === 0) return;

    this.ssrPass = new SSRPass({
      renderer: this.renderer,
      scene: this.scene,
      camera: this.camera,
      width: this.container.clientWidth || window.innerWidth,
      height: this.container.clientHeight || window.innerHeight,
      selects: waterMeshes,
      isPerspectiveCamera: true,
      isBouncing: false,
      groundReflector: null,
    });
    this.ssrPass.resolutionScale = 0.4;
    this.ssrPass.maxDistance = 8;
    this.ssrPass.thickness = 0.08;
    this.ssrPass.opacity = 0.35;
    this.ssrPass.blur = true;
    this.ssrPass.distanceAttenuation = true;
    this.ssrPass.fresnel = true;
    this.composer.insertPass(this.ssrPass, 2);
  }

  private createGodRaysPass() {
    if (!this.composer || this.godRaysPass) return;
    this.godRaysPass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        sunPosition: { value: new THREE.Vector2(0.5, 0.75) },
        strength: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform vec2 sunPosition;
        uniform float strength;
        varying vec2 vUv;
        void main() {
          vec4 color = texture2D(tDiffuse, vUv);
          if (strength <= 0.002) {
            gl_FragColor = color;
            return;
          }
          vec2 stepUv = (sunPosition - vUv) * (0.14 / 6.0);
          vec2 sampleUv = vUv;
          float decay = 1.0;
          vec3 shafts = vec3(0.0);
          for (int i = 0; i < 6; i++) {
            sampleUv = clamp(sampleUv + stepUv, vec2(0.001), vec2(0.999));
            vec3 sampleColor = texture2D(tDiffuse, sampleUv).rgb;
            float luminance = dot(sampleColor, vec3(0.2126, 0.7152, 0.0722));
            shafts += sampleColor * max(luminance - 0.65, 0.0) * decay;
            decay *= 0.82;
          }
          color.rgb += shafts * strength * vec3(0.18, 0.11, 0.045);
          gl_FragColor = color;
        }
      `,
    });
    this.composer.insertPass(this.godRaysPass, 3);
  }

  private restoreCsmMaterial(
    material: THREE.Material,
    original: {
      onBeforeCompile: THREE.Material['onBeforeCompile'];
      customProgramCacheKey: THREE.Material['customProgramCacheKey'];
      defines: THREE.Material['defines'];
    }
  ) {
    material.onBeforeCompile = original.onBeforeCompile;
    material.customProgramCacheKey = original.customProgramCacheKey;
    if (original.defines) {
      material.defines = { ...original.defines };
    } else {
      delete material.defines;
    }
    material.needsUpdate = true;
  }

  private unregisterCsmMaterials(root: THREE.Object3D) {
    const csm = this.csm;
    if (!csm || this.csmMaterialStates.size === 0) return;

    const candidates = new Set<THREE.Material>();
    root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (this.csmMaterialStates.has(material)) candidates.add(material);
      }
    });
    if (candidates.size === 0) return;

    const stillUsed = new Set<THREE.Material>();
    this.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (candidates.has(material)) stillUsed.add(material);
      }
    });
    for (const material of candidates) {
      if (stillUsed.has(material)) continue;
      const original = this.csmMaterialStates.get(material);
      if (!original) continue;
      csm.shaders.delete(material);
      this.restoreCsmMaterial(material, original);
      this.csmMaterialStates.delete(material);
    }
  }

  private disposeCinematicPass(renderPass: Pass | null) {
    if (!renderPass || !this.composer) return;
    this.composer.removePass(renderPass);
    renderPass.dispose();
  }

  private disposeCsm() {
    const csm = this.csm;
    if (!csm) return;

    csm.remove();
    for (const light of csm.lights) {
      light.shadow.map?.dispose();
      light.shadow.map = null;
    }
    csm.dispose();
    for (const [material, original] of this.csmMaterialStates) {
      this.restoreCsmMaterial(material, original);
    }
    this.csmMaterialStates.clear();
    this.csm = null;

    this.scene.add(this.sunLight, this.sunLight.target, this.rimLight);
    this.sunLight.visible = true;
    this.rimLight.visible = this.profile.rimLight;
    this.sunLight.castShadow =
      !this.isSoftwareGl && this.profile.shadows && !this.autoShadowsDisabled;
  }

  private syncCinematicRendering() {
    if (!this.isCinematicRenderingEligible()) {
      this.disposeCinematicPass(this.ssaoPass);
      this.disposeCinematicPass(this.ssrPass);
      this.disposeCinematicPass(this.godRaysPass);
      this.ssaoPass = null;
      this.ssrPass = null;
      this.godRaysPass = null;
      this.disposeCsm();
      return;
    }

    try {
      this.createCsm();
      this.createSsaoPass();
      if (this.quality === 'ultra') {
        this.createSsrPass();
        this.createGodRaysPass();
      } else {
        this.disposeCinematicPass(this.ssrPass);
        this.disposeCinematicPass(this.godRaysPass);
        this.ssrPass = null;
        this.godRaysPass = null;
      }

      if (this.csm) {
        this.csm.maxFar = Math.min(this.profile.camFar, this.quality === 'ultra' ? 110 : 80);
        this.csm.shadowMapSize = this.quality === 'ultra' ? 1024 : 768;
        for (const light of this.csm.lights) {
          light.shadow.mapSize.set(this.csm.shadowMapSize, this.csm.shadowMapSize);
          light.castShadow = this.renderer.shadowMap.enabled && !this.autoShadowsDisabled;
        }
        this.csm.updateFrustums();
        this.registerCsmMaterials(this.scene);
      }
    } catch (err) {
      console.warn('Cinematic rendering pass failed; skipping cinematic effects:', err);
      this.disposeCinematicPass(this.ssaoPass);
      this.disposeCinematicPass(this.ssrPass);
      this.disposeCinematicPass(this.godRaysPass);
      this.ssaoPass = null;
      this.ssrPass = null;
      this.godRaysPass = null;
      this.csmFailed = true;
      this.disposeCsm();
    }
  }

  public setCinematicEnabled(enabled: boolean) {
    if (this.cinematicEnabled === enabled) return;
    this.cinematicEnabled = enabled;
    this.syncCinematicRendering();
    this.renderActiveFrame();
  }

  private renderActiveFrame() {
    if (this.contextLost) return;
    const renderStartMs = performance.now();
    if (this.csm) {
      try {
        this.csm.lightDirection
          .copy(this.sunLight.target.position)
          .sub(this.sunLight.position)
          .normalize();
        this.csm.update();
        for (const light of this.csm.lights) {
          light.color.copy(this.sunLight.color);
          light.intensity = this.sunLight.intensity;
        }
      } catch (err) {
        console.warn('CSM update failed; reverting to standard sun light:', err);
        this.csmFailed = true;
        this.disposeCsm();
      }
    }
    if (this.godRaysPass) {
      _sunScreenPos.copy(this.sunLight.position).project(this.camera);
      const onScreen =
        this.selfFloor === 0 &&
        this.daylightFactor > 0.05 &&
        _sunScreenPos.z > -1 &&
        _sunScreenPos.z < 1 &&
        _sunScreenPos.x > -1.2 &&
        _sunScreenPos.x < 1.2 &&
        _sunScreenPos.y > -1.2 &&
        _sunScreenPos.y < 1.2;
      this.godRaysPass.uniforms.sunPosition.value.set(
        (_sunScreenPos.x + 1) * 0.5,
        (_sunScreenPos.y + 1) * 0.5
      );
      this.godRaysPass.uniforms.strength.value = onScreen ? this.daylightFactor * 0.08 : 0;
    }
    let rendered = false;
    if (this.isPostProcessingActive() && this.composer) {
      try {
        if (this.bloomPass) {
          this.bloomPass.enabled = this.isBloomActive();
        }
        this.composer.render();
        const gl = this.renderer.getContext();
        if (gl && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
          throw new Error('Incomplete WebGL framebuffer after composer render');
        }
        rendered = true;
      } catch (err) {
        console.warn('Post-processing render failed; falling back to direct render:', err);
        this.disableComposer();
      }
    }
    if (!rendered) {
      try {
        this.renderer.setRenderTarget(null);
        this.renderer.render(this.scene, this.camera);
      } catch (err) {
        console.error('Direct WebGL render failed:', err);
        this.activateSafeRenderFallback('direct render exception');
      }
    }

    const renderMs = performance.now() - renderStartMs;
    if (!this.firstFrameDone) {
      this.firstFrameDone = true;
      this.firstFrameRenderMs = renderMs;
      // Only trigger fallback on slow software GL or truly catastrophic render stalls (never real GPU shader warmup!)
      if ((this.isSoftwareGl && renderMs > 450) || renderMs > 2200) {
        if (!this.safeModeActive) {
          this.activateSafeRenderFallback(`slow first WebGL frame (${Math.round(renderMs)}ms)`);
        }
      } else {
        this.scheduleDeferredGpuWarmup();
      }
      this.callbacks.onFirstFrameRendered?.({
        elapsedMs: renderMs,
        safeMode: this.safeModeActive,
      });
    } else if (!this.safeModeActive) {
      const slowMsThreshold = this.isSoftwareGl ? 320 : 1200;
      const slowStreakLimit = this.isSoftwareGl ? 3 : 6;
      if (renderMs > slowMsThreshold) {
        this.slowFrameStreak++;
        if (this.slowFrameStreak >= slowStreakLimit) {
          this.activateSafeRenderFallback(`sustained slow WebGL frames (${Math.round(renderMs)}ms)`);
        }
      } else {
        this.slowFrameStreak = 0;
      }
    }
  }

  private updateCameraFov() {
    const nextFov = this.showcaseActive
      ? SHOWCASE_FOV
      : getAdaptiveGameplayFov(this.camera.aspect);
    if (Math.abs(this.camera.fov - nextFov) > 0.05) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private snapGameplayCamera(focusX: number, focusY: number, focusZ: number) {
    this.camYaw = ML_CAM_YAW;
    this.camPitch = ML_CAM_PITCH;
    this.camDist = this.targetCamDist;
    const forwardLead = this.camDist * 0.085;
    this.camLookAt.set(focusX, focusY + 1.15, focusZ - forwardLead);
    this.lastCameraFocusPos.set(focusX, focusY, focusZ);
    const dirX = Math.sin(ML_CAM_YAW) * ML_CAM_COS_PITCH;
    const dirY = ML_CAM_SIN_PITCH;
    const dirZ = Math.cos(ML_CAM_YAW) * ML_CAM_COS_PITCH;
    this.camera.position.set(
      this.camLookAt.x + dirX * this.camDist,
      this.camLookAt.y + dirY * this.camDist,
      this.camLookAt.z + dirZ * this.camDist
    );
    this.camera.lookAt(this.camLookAt);
    this.camera.updateMatrixWorld();
  }

  public setShowcaseMode(
    active: boolean,
    vocation?: VocationId,
    appearance?: CharacterAppearance,
    equipment?: Partial<Record<EquipSlot, string>>
  ) {
    const nextVoc = vocation ?? this.showcaseVocation;
    const nextAppSig = `${appearance?.skinTone ?? ''}|${appearance?.hairColor ?? ''}|${appearance?.cloakAccent ?? ''}`;
    const nextEqSig = this.formatShowcaseEquipSig(equipment);
    const wasShowcase = this.showcaseActive;
    this.showcaseActive = active;
    this.updateCameraFov();
    if (active) {
      if (
        !this.previewRig ||
        this.showcaseVocation !== nextVoc ||
        this.showcaseAppearanceSig !== nextAppSig ||
        this.showcaseEquipSig !== nextEqSig
      ) {
        this.rebuildPreviewHero(nextVoc, appearance, equipment);
      }
    } else {
      if (this.previewRig) {
        this.scene.remove(this.previewRig.group);
        this.unregisterCsmMaterials(this.previewRig.group);
        disposeActorRig(this.previewRig, this.libs);
        this.previewRig = null;
      }
      if (wasShowcase) {
        this.resetFrameTimeBaseline(1800);
        const fx = this.selfId ? this.selfPos.x : 0;
        const fz = this.selfId ? this.selfPos.z : 8;
        const fy = groundHeightAt(fx, fz, this.selfFloor);
        this.snapGameplayCamera(fx, fy, fz);
      }
    }
  }

  public setPaused(paused: boolean) {
    if (this.disposed || this.paused === paused) return;
    this.paused = paused;
    if (paused) {
      cancelAnimationFrame(this.frameId);
      clearTimeout(this.frameId);
      this.frameId = 0;
    } else {
      this.resetFrameTimeBaseline(1200);
      this.tick();
    }
  }

  private applyQualityPixelRatio() {
    const hwCap = computeHardwareDprCap({
      profileMaxDpr: this.profile.maxDpr,
      isMobileDevice: this.isMobileDevice,
      isCapableMobileGpu: this.capableMobileGpu,
      isSoftwareGl: this.isSoftwareGl,
    });
    const nextPr = computeCappedPixelRatio({
      devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
      profileMaxDpr: hwCap,
      resolutionScale: this.resolutionScale,
      isMobileOrWeak: this.isWeakOrMobile && !this.capableMobileGpu,
      isSoftwareGl: this.isSoftwareGl,
    });
    this.renderer.setPixelRatio(nextPr);
    if (this.composer) {
      this.composer.setPixelRatio(nextPr);
    }
  }

  public getManualGraphicsSettings(): ManualGraphicsSettings {
    return { ...this.manualGraphics };
  }

  public getBloodMode(): BloodMode {
    return this.manualGraphics.bloodMode;
  }

  public applyManualGraphicsSettings(
    patch: Partial<ManualGraphicsSettings>,
    opts?: { preserveAdaptiveCaps?: boolean }
  ) {
    const prevMonsterStyle = this.manualGraphics.monsterStyle;
    this.manualGraphics = sanitizeManualGraphicsSettings({ ...this.manualGraphics, ...patch });
    const preserveCaps = Boolean(opts?.preserveAdaptiveCaps) && (this.safeModeActive || this.isSoftwareGl);
    if (preserveCaps) {
      this.resolutionScale = Math.min(this.manualGraphics.resolutionScale, this.resolutionScale);
      this.effectsQuality = 'low';
      this.vfx.setQuality('low');
    } else {
      this.resolutionScale = this.manualGraphics.resolutionScale;
      this.autoShadowsDisabled = false;
      this.autoMonsterShadowsDisabled = false;
      this.autoReducedStage = 'none';
      this.autoScalerState = createAutoQualityScalerState(6000);
    }
    this.applyQualityPixelRatio();

    const vd = VIEW_DISTANCE_PROFILES[this.manualGraphics.viewDistance];
    this.camera.far = preserveCaps ? Math.min(vd.camFar, this.profile.camFar + 12) : vd.camFar;
    this.camera.updateProjectionMatrix();

    const shadowsOn =
      !this.isSoftwareGl &&
      !this.safeModeActive &&
      this.manualGraphics.shadows;
    this.applyEffectiveShadowState(shadowsOn);

    setGlobalMonsterStyle(this.manualGraphics.monsterStyle);
    this.vfx.setEffectsIntensity(preserveCaps ? 'low' : this.manualGraphics.effectsIntensity);
    this.vfx.setCombatStyle(this.manualGraphics.combatStyle);
    this.combatShakeEnabled = this.manualGraphics.screenShake !== 'off';
    if (!this.combatShakeEnabled) {
      this.shakeIntensity = 0;
    }
    const cinematicOn = this.manualGraphics.cinematicToneAndVignette !== false;
    this.renderer.toneMapping = cinematicOn ? UNIFIED_GAME_RENDERER_CONFIG.toneMapping : THREE.NoToneMapping;
    this.renderer.toneMappingExposure =
      this.selfFloor < 0
        ? cinematicOn
          ? 1.28
          : UNIFIED_GAME_RENDERER_CONFIG.toneMappingExposure
        : cinematicOn
        ? UNIFIED_GAME_RENDERER_CONFIG.toneMappingExposure
        : 1.0;
    if (this.vignettePass?.uniforms?.darkness) {
      this.vignettePass.uniforms.darkness.value = cinematicOn ? (this.selfFloor < 0 ? 0.08 : 0.14) : 0;
    }
    if (this.manualGraphics.monsterStyle !== prevMonsterStyle) {
      clearMonsterPortraitCache();
      for (const [mid, entry] of this.monsterRigs.entries()) {
        const m = entry.data;
        const pos = entry.rig.group.position.clone();
        const rotY = entry.rig.group.rotation.y;
        const wasVisible = entry.rig.group.visible;
        const lastHp = entry.rig.lastHp;
        const attackAnim = entry.rig.attackAnim;
        const hitAnim = entry.rig.hitAnim;
        const deathAnim = entry.rig.deathAnim;
        const spawnAnim = entry.rig.spawnAnim ?? 0;

        this.scene.remove(entry.rig.group);
        this.unregisterCsmMaterials(entry.rig.group);
        disposeActorRig(entry.rig, this.libs);

        const rebuilt = createMonsterModel(
          m.templateId,
          this.libs,
          m.id,
          true,
          this.quality,
          this.manualGraphics.monsterStyle
        );
        applyMonsterLodDistances(rebuilt.lod, this.quality);
        rebuilt.lastHp = lastHp;
        rebuilt.attackAnim = attackAnim;
        rebuilt.hitAnim = hitAnim;
        rebuilt.deathAnim = deathAnim;
        rebuilt.spawnAnim = spawnAnim;
        rebuilt.group.position.copy(pos);
        rebuilt.group.rotation.y = rotY;
        rebuilt.group.visible = wasVisible;
        setRigShadowCasting(rebuilt, shadowsOn);
        this.scene.add(rebuilt.group);
        this.registerCsmMaterials(rebuilt.group);
        this.monsterRigs.set(mid, {
          ...entry,
          rig: rebuilt,
          shadowsActive: shadowsOn,
        });
      }
      for (const batch of this.monsterBatches.values()) {
        this.scene.remove(batch.inst);
        batch.inst.dispose();
      }
      this.monsterBatches.clear();
      this.monsterBatchKeys.length = 0;
      this.resetBackgroundPreload(performance.now());
    }

    this.vfx.setEnabled(this.manualGraphics.particles);

    const lampsOn = this.manualGraphics.lightingAndLamps;
    this.syncTorchLightAttachment();
    if (this.world.instancedFlames) {
      this.world.instancedFlames.mesh.visible = lampsOn;
    }
    if (this.world.lanternPoolMat && !lampsOn) {
      this.world.lanternPoolMat.opacity = 0;
    }
    if (this.world.caveLampGroups) {
      for (const grp of Object.values(this.world.caveLampGroups)) {
        if (grp) grp.visible = lampsOn;
      }
    }

    this.syncCinematicRendering();
    this.schedulePerfNotify();
  }

  public getQuality(): GraphicsQuality {
    return this.quality;
  }

  public getFpsCap(): FpsCapOption {
    return this.fpsCap;
  }

  public setFpsCap(cap: FpsCapOption) {
    if (this.fpsCap === cap) return;
    this.fpsCap = cap;
    this.lowFpsAccumMs = 0;
    this.lastRenderTickAt = 0;
    this.schedulePerfNotify();
  }

  public getSceneBudgets() {
    return SCENE_BUDGETS[this.quality];
  }

  public getLoaderCapabilities() {
    return getAssetLoaderCapabilities();
  }

  public setOverlayCanvas(canvas: HTMLCanvasElement | null) {
    this.overlayCanvas = canvas;
    this.overlayCtx = canvas ? canvas.getContext('2d') : null;
  }

  public setNameplateSettings(settings: NameplateSettings) {
    this.nameplateSettings = { ...settings };
  }

  public setPartyId(partyId: string | null) {
    this.selfPartyId = partyId || null;
  }

  public subscribeOverlay(listener: OverlayFrameListener): () => void {
    this.overlayListeners.add(listener);
    return () => {
      this.overlayListeners.delete(listener);
    };
  }

  private schedulePerfNotify() {
    if (this.disposed || this.perfListeners.size === 0 || this.perfNotifyQueued) return;
    this.perfNotifyQueued = true;
    queueMicrotask(() => {
      this.perfNotifyQueued = false;
      if (this.disposed || this.perfListeners.size === 0) return;
      const snap = this.getPerfSnapshot();
      for (const listener of this.perfListeners) {
        listener(snap);
      }
    });
  }

  public subscribePerf(listener: PerfStatsListener): () => void {
    this.perfListeners.add(listener);
    this.lastPerfSampleAt = performance.now();
    this.lastPerfEmitAt = 0;
    listener(this.getPerfSnapshot());
    return () => {
      this.perfListeners.delete(listener);
    };
  }

  public subscribeAutoQuality(
    listener: (state: {
      quality: GraphicsQuality;
      effectsQuality: EffectsQuality;
      effectsAutoReduced: boolean;
      resolutionScale: number;
      shadowsOn: boolean;
      stage: string;
    }) => void
  ): () => void {
    this.autoQualityListeners.add(listener);
    return () => {
      this.autoQualityListeners.delete(listener);
    };
  }

  private notifyAutoQuality() {
    const payload = {
      quality: this.quality,
      effectsQuality: this.effectsQuality,
      effectsAutoReduced: this.effectsAutoReduced,
      resolutionScale: this.resolutionScale,
      shadowsOn: this.renderer.shadowMap.enabled,
      stage: this.autoReducedStage,
    };
    for (const listener of this.autoQualityListeners) {
      listener(payload);
    }
  }

  public getPerfSnapshot(): PerfStats {
    const info = this.renderer.info;
    const dpr = this.renderer.getPixelRatio();
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const fps = this.frameTimeEmaMs > 0.1 ? Math.min(240, Math.round(1000 / this.frameTimeEmaMs)) : 60;
    return {
      fps,
      frameTimeMs: Number(this.frameTimeEmaMs.toFixed(1)),
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      visibleEntities: this.visibleEntitiesCount,
      totalEntities: this.playerRigs.size + this.monsterRigs.size + this.lootMeshes.size,
      width: Math.round(w * dpr),
      height: Math.round(h * dpr),
      dpr: Number(dpr.toFixed(2)),
      resolutionScale: this.resolutionScale,
      fpsCap: this.fpsCap,
      shadowsOn: this.renderer.shadowMap.enabled,
      autoReducedStage: this.autoReducedStage,
      lodCounts: { ...this.lodCounts },
      quality: this.quality,
      effectsQuality: this.effectsQuality,
      effectsEnabled: this.vfx.isEnabled(),
      vfx: this.vfx.getStats(),
    };
  }

  public setEffectsQuality(q: EffectsQuality, _isAuto = false) {
    const prevQ = this.effectsQuality;
    this.effectsQuality = q;
    this.vfx.setQuality(q);
    this.effectsAutoReduced = false;
    this.autoReducedStage = 'none';
    this.lowFpsAccumMs = 0;
    this.syncCinematicRendering();
    if (prevQ !== q) {
      for (const listener of this.effectsQualityListeners) {
        listener(this.effectsQuality, this.effectsAutoReduced);
      }
      this.notifyAutoQuality();
      this.schedulePerfNotify();
    }
  }

  public getEffectsQuality(): EffectsQuality {
    return this.effectsQuality;
  }

  public isEffectsAutoReduced(): boolean {
    return this.effectsAutoReduced;
  }

  public setEffectsEnabled(enabled: boolean) {
    this.vfx.setEnabled(enabled);
    this.schedulePerfNotify();
  }

  public isEffectsEnabled(): boolean {
    return this.vfx.isEnabled();
  }

  public getVfxStats(): VfxStatsSnapshot {
    return this.vfx.getStats();
  }

  public subscribeEffectsQuality(
    listener: (quality: EffectsQuality, autoReduced: boolean) => void
  ): () => void {
    this.effectsQualityListeners.add(listener);
    return () => {
      this.effectsQualityListeners.delete(listener);
    };
  }

  private applyEffectiveShadowState(shadowsOn: boolean) {
    this.renderer.shadowMap.enabled = shadowsOn;
    this.sunLight.castShadow = shadowsOn;
    if (this.csm) {
      for (const light of this.csm.lights) light.castShadow = shadowsOn;
    }
    this.forceShadowUpdate = true;
    for (const entry of this.playerRigs.values()) {
      setRigShadowCasting(entry.rig, shadowsOn);
      entry.shadowsActive = shadowsOn;
    }
    if (this.previewRig) {
      setRigShadowCasting(this.previewRig, shadowsOn);
    }
    for (const entry of this.monsterRigs.values()) {
      setRigShadowCasting(entry.rig, shadowsOn);
      entry.shadowsActive = shadowsOn;
    }
    if (shadowsOn) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  /** Deterministic test hook for verifying FPS-based auto quality scaling. */
  public injectLowFpsSampleForTest(fps: number, durationMs = 2400) {
    const safeFps = Math.max(5, Math.min(120, fps));
    this.frameTimeEmaMs = 1000 / safeFps;
    this.autoScalerState.warmupRemainingMs = 0;
    this.autoScalerState.cooldownRemainingMs = 0;
    const stepMs = 40;
    const steps = Math.max(1, Math.ceil(durationMs / stepMs));
    for (let i = 0; i < steps; i++) {
      this.evaluateAutoReduce(stepMs);
    }
  }

  private evaluateAutoReduce(frameDeltaMs: number) {
    if (!this.firstFrameDone) {
      return;
    }
    const emaFps = this.frameTimeEmaMs > 0.1 ? 1000 / this.frameTimeEmaMs : 60;
    const dec = stepAutoQualityScaler(this.autoScalerState, {
      frameDeltaMs,
      emaFps,
      currentQuality: this.quality,
      currentResolutionScale: this.resolutionScale,
      isPausedOrShowcase: this.paused || this.showcaseActive || this.contextLost,
      fpsCap: this.fpsCap,
      ceilingQuality: this.autoCeilingQuality,
    });
    if (dec.action === 'none') return;

    this.autoReducedStage = dec.nextStage;
    if (dec.disableMonsterShadows) {
      this.autoMonsterShadowsDisabled = true;
    }
    if (dec.restoreShadows) {
      this.autoShadowsDisabled = false;
      this.autoMonsterShadowsDisabled = false;
    }

    if (dec.action === 'step_down_high' || dec.action === 'step_down_medium') {
      this.setQuality(dec.nextQuality, true);
    } else if (dec.action === 'switch_low') {
      this.autoShadowsDisabled = true;
      this.setQuality('low', true);
    } else if (dec.action === 'step_up') {
      this.setQuality(dec.nextQuality, true);
    } else if ((dec.action === 'trim_low_res' || dec.action === 'restore_res') && dec.nextResolutionScale) {
      this.resolutionScale = dec.nextResolutionScale;
      this.applyQualityPixelRatio();
      this.applyEffectiveShadowState(
        !this.isSoftwareGl && !this.safeModeActive && !this.autoShadowsDisabled && this.manualGraphics.shadows && this.profile.shadows
      );
      this.notifyAutoQuality();
      this.schedulePerfNotify();
    }
  }

  private evaluateDynamicResolution(_frameDeltaMs: number) {
    // Handled cleanly inside evaluateAutoReduce with gradual transitions and hysteresis.
  }

  public syncSecretPassages(openIds: string[]) {
    const openSet = new Set(openIds);
    for (const sp of WORLD_SECRET_PASSAGES) {
      const isOpen = openSet.has(sp.id);
      setSecretPassageState(sp.id, isOpen);
      this.world.setSecretPassageVisual(sp.id, isOpen);
    }
  }

  public setQuality(rawQ: GraphicsQuality, isAuto = false) {
    const q = normalizeGraphicsQuality(rawQ);
    if (!isAuto) {
      this.autoCeilingQuality = q;
      this.resolutionScale = this.manualGraphics.resolutionScale;
      this.autoShadowsDisabled = false;
      this.autoMonsterShadowsDisabled = false;
      this.autoReducedStage = 'none';
      this.autoScalerState = createAutoQualityScalerState(6000);
      this.lowFpsAccumMs = 0;
    }
    if (this.quality === q) {
      this.applyQualityPixelRatio();
      this.applyEffectiveShadowState(
        !this.isSoftwareGl && !this.safeModeActive && !this.autoShadowsDisabled && this.manualGraphics.shadows && this.profile.shadows
      );
      this.syncCinematicRendering();
      this.notifyAutoQuality();
      return;
    }
    const prevQuality = this.quality;
    if (prevQuality === q) return;
    this.quality = q;
    this.profile = QUALITY_PROFILES[q];
    this.applyQualityPixelRatio();

    const vd = VIEW_DISTANCE_PROFILES[this.manualGraphics.viewDistance];
    this.camera.far = isAuto ? Math.min(vd.camFar, this.profile.camFar + 24) : vd.camFar;
    this.camera.updateProjectionMatrix();

    const shadowsOn =
      !this.isSoftwareGl &&
      !this.safeModeActive &&
      !this.autoShadowsDisabled &&
      this.manualGraphics.shadows &&
      this.profile.shadows;
    this.renderer.shadowMap.enabled = shadowsOn;
    this.renderer.shadowMap.type = this.profile.shadowType;
    this.renderer.shadowMap.autoUpdate = false;
    this.sunLight.castShadow = shadowsOn;

    const d = this.profile.shadowFrustum;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.updateProjectionMatrix();

    this.rimLight.visible = !this.safeModeActive && this.profile.rimLight;
    this.syncTorchLightAttachment();
    this.forceShadowUpdate = shadowsOn;

    // Auto step-down adjusts runtime DPR, cull distances, LOD thresholds, lights, and shadow cadence
    // smoothly with zero world rebuild or shader recompilation freeze.
    if (isAuto) {
      for (const entry of this.playerRigs.values()) {
        setRigShadowCasting(entry.rig, shadowsOn);
        entry.shadowsActive = shadowsOn;
      }
      if (this.previewRig) {
        setRigShadowCasting(this.previewRig, shadowsOn);
      }
      for (const entry of this.monsterRigs.values()) {
        setRigShadowCasting(entry.rig, shadowsOn && !this.autoMonsterShadowsDisabled);
        applyMonsterLodDistances(entry.rig.lod, q);
        entry.shadowsActive = shadowsOn && !this.autoMonsterShadowsDisabled;
      }
      this.updateWorldFloorVisibility();
      this.syncCinematicRendering();
      this.renderer.shadowMap.needsUpdate = shadowsOn;
      this.notifyAutoQuality();
      this.schedulePerfNotify();
      return;
    }

    this.libs.applyQuality(q);
    if (this.sunLight.shadow.map) {
      this.sunLight.shadow.map.dispose();
      this.sunLight.shadow.map = null;
    }
    this.sunLight.shadow.mapSize.set(this.profile.shadowMapSize, this.profile.shadowMapSize);

    const crossedLowDetail = (prevQuality === 'low') !== (q === 'low');

    // Reset actor shadow flags & refresh dynamic character PBR maps (rebuild player rigs if crossing Low LOD0 tier)
    for (const [pid, entry] of this.playerRigs.entries()) {
      if (crossedLowDetail) {
        const p = entry.data;
        const pos = entry.rig.group.position.clone();
        const rotY = entry.rig.group.rotation.y;
        const lastHp = entry.rig.lastHp;
        this.scene.remove(entry.rig.group);
        this.unregisterCsmMaterials(entry.rig.group);
        disposeActorRig(entry.rig, this.libs);
        const rebuilt = createCharacterModel(p.vocation, this.libs, p.id, p.id === this.selfId, {
          weaponId: p.weaponId,
          shieldId: p.shieldId,
          armorId: p.armorId,
          headId: p.headId,
          legsId: p.legsId,
          bootsId: p.bootsId,
          amuletId: p.amuletId,
          ringId: p.ringId,
          backpackId: p.backpackId,
          ammoId: p.ammoId,
          appearance: p.appearance,
          skipContactShadow: true,
          lowDetail: q === 'low',
        });
        rebuilt.lastHp = lastHp;
        rebuilt.group.position.copy(pos);
        rebuilt.group.rotation.y = rotY;
        setRigShadowCasting(rebuilt, shadowsOn);
        this.scene.add(rebuilt.group);
        this.registerCsmMaterials(rebuilt.group);
        this.playerRigs.set(pid, {
          ...entry,
          rig: rebuilt,
          shadowsActive: shadowsOn,
        });
      } else {
        setRigShadowCasting(entry.rig, shadowsOn);
        entry.shadowsActive = shadowsOn;
        if (entry.rig.dynamicMaterials) {
          for (const m of entry.rig.dynamicMaterials) {
            this.libs.applyQualityMapToMaterial(m);
          }
        }
      }
    }
    if (this.previewRig) {
      if (crossedLowDetail && this.showcaseActive) {
        this.rebuildPreviewHero(this.showcaseVocation, this.showcaseAppearance, this.showcaseEquipment);
      } else {
        setRigShadowCasting(this.previewRig, shadowsOn);
        if (this.previewRig.dynamicMaterials) {
          for (const m of this.previewRig.dynamicMaterials) {
            this.libs.applyQualityMapToMaterial(m);
          }
        }
      }
    }
    for (const [mid, entry] of this.monsterRigs.entries()) {
      const m = entry.data;
      const pos = entry.rig.group.position.clone();
      const rotY = entry.rig.group.rotation.y;
      const wasVisible = entry.rig.group.visible;
      const lastHp = entry.rig.lastHp;
      const attackAnim = entry.rig.attackAnim;
      const hitAnim = entry.rig.hitAnim;
      const deathAnim = entry.rig.deathAnim;
      const spawnAnim = entry.rig.spawnAnim ?? 0;

      this.scene.remove(entry.rig.group);
      this.unregisterCsmMaterials(entry.rig.group);
      disposeActorRig(entry.rig, this.libs);

      const rebuilt = createMonsterModel(m.templateId, this.libs, m.id, true, q);
      applyMonsterLodDistances(rebuilt.lod, q);
      rebuilt.lastHp = lastHp;
      rebuilt.attackAnim = attackAnim;
      rebuilt.hitAnim = hitAnim;
      rebuilt.deathAnim = deathAnim;
      rebuilt.spawnAnim = spawnAnim;
      rebuilt.group.position.copy(pos);
      rebuilt.group.rotation.y = rotY;
      rebuilt.group.visible = wasVisible;
      setRigShadowCasting(rebuilt, shadowsOn);
      this.scene.add(rebuilt.group);
      this.registerCsmMaterials(rebuilt.group);
      this.monsterRigs.set(mid, {
        ...entry,
        rig: rebuilt,
        shadowsActive: shadowsOn,
      });
    }
    for (const batch of this.monsterBatches.values()) {
      this.scene.remove(batch.inst);
      batch.inst.dispose();
    }
    this.monsterBatches.clear();
    this.monsterBatchKeys.length = 0;

    this.disposeCinematicPass(this.ssrPass);
    this.ssrPass = null;
    this.scene.remove(this.world.group);
    this.unregisterCsmMaterials(this.world.group);
    if (this.ambientLife) {
      this.scene.remove(this.ambientLife.group);
      this.scene.remove(this.ambientLife.caveGroup);
      this.ambientLife.dispose();
      this.ambientLife = null;
    }
    this.world.dispose();
    this.world = buildFantasyWorld(this.renderer, this.libs, q);
    this.scene.add(this.world.group);
    try {
      this.ambientLife = new AmbientWorldLife(q);
      this.scene.add(this.ambientLife.group);
      this.scene.add(this.ambientLife.caveGroup);
    } catch (err) {
      console.warn('Skipped ambient world life layer:', err);
      this.ambientLife = null;
    }
    this.registerCsmMaterials(this.world.group);
    this.syncCinematicRendering();
    this.updateWorldFloorVisibility();
    this.renderer.shadowMap.needsUpdate = shadowsOn;
    this.resetBackgroundPreload(performance.now());
    this.notifyAutoQuality();
    this.schedulePerfNotify();
  }

  private clearWarmedShaderHolders() {
    this.preloadGeneration++;
    this.shaderWarmInFlight = false;
    for (let i = 0; i < this.warmedMaterials.length; i++) {
      const mat = this.warmedMaterials[i];
      if (this.csmMaterialStates.has(mat)) {
        const orig = this.csmMaterialStates.get(mat);
        if (orig) this.restoreCsmMaterial(mat, orig);
        this.csmMaterialStates.delete(mat);
      }
      mat.dispose();
    }
    this.warmedMaterials.length = 0;
    for (let i = 0; i < this.warmedGeometries.length; i++) {
      this.warmedGeometries[i].dispose();
    }
    this.warmedGeometries.length = 0;
  }

  private resetBackgroundPreload(nowMs: number) {
    this.clearWarmedShaderHolders();
    this.preloadScheduler.reset(Object.keys(MONSTER_TEMPLATES), nowMs);
  }

  private compileWarmGroupAsync(
    warmGroup: THREE.Group,
    scratchGeos?: THREE.BufferGeometry[]
  ): boolean {
    if (
      this.disposed ||
      this.contextLost ||
      this.safeModeActive ||
      this.isSoftwareGl ||
      this.isWeakOrMobile
    ) {
      if (scratchGeos) scratchGeos.forEach((g) => g.dispose());
      return false;
    }
    if (typeof this.renderer.compileAsync !== 'function') {
      if (scratchGeos) scratchGeos.forEach((g) => g.dispose());
      return false;
    }
    const gen = this.preloadGeneration;
    this.shaderWarmInFlight = true;
    void this.renderer
      .compileAsync(warmGroup, this.camera, this.scene)
      .catch(() => {})
      .finally(() => {
        if (scratchGeos) {
          for (let i = 0; i < scratchGeos.length; i++) scratchGeos[i].dispose();
        }
        if (gen === this.preloadGeneration) {
          this.shaderWarmInFlight = false;
        }
      });
    return true;
  }

  private runPreloadTask = (task: PreloadTask): { asyncStarted?: boolean } | void => {
    if (this.disposed || this.contextLost) return;
    if (task.kind === 'world_shaders') {
      if (this.safeModeActive) return;
      const warmGroup = new THREE.Group();
      const boxGeo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
      const planeGeo = new THREE.PlaneGeometry(0.1, 0.1);
      const caveMats: THREE.Material[] = [
        this.libs.caveRockMat,
        this.libs.frostRockMat,
        this.libs.magmaRockMat,
        this.libs.caveCeilingMat,
        this.libs.caveObsidian,
        this.libs.stoneStairs,
        this.libs.ruinSandstone,
        this.libs.rockMat,
        this.libs.lanternGlowMat,
        this.libs.flameGlowMat,
      ];
      for (let i = 0; i < caveMats.length; i++) {
        const inst = new THREE.InstancedMesh(boxGeo, caveMats[i], 1);
        inst.frustumCulled = false;
        warmGroup.add(inst);
        const mesh = new THREE.Mesh(planeGeo, caveMats[i]);
        mesh.frustumCulled = false;
        warmGroup.add(mesh);
      }
      this.registerCsmMaterials(warmGroup);
      const asyncStarted = this.compileWarmGroupAsync(warmGroup, [boxGeo, planeGeo]);
      return { asyncStarted };
    }

    const { createWarmGroup } = prewarmMonsterPrototype(
      task.id,
      this.libs,
      this.quality,
      this.manualGraphics.monsterStyle
    );
    if (!this.safeModeActive) {
      const { group, ownedMaterials } = createWarmGroup();
      for (let i = 0; i < ownedMaterials.length; i++) {
        this.warmedMaterials.push(ownedMaterials[i]);
      }
      this.registerCsmMaterials(group);
      const asyncStarted = this.compileWarmGroupAsync(group);
      return { asyncStarted };
    }
  };

  private stepBackgroundPreload(nowMs: number, lastFrameMs: number) {
    if (this.disposed || this.paused || this.contextLost || this.preloadScheduler.isDone()) return;
    this.preloadScheduler.step(
      {
        nowMs,
        lastFrameMs,
        hasInFlightAsync: this.shaderWarmInFlight,
      },
      this.runPreloadTask,
      () => performance.now()
    );
  }

  private updateWorldFloorVisibility() {
    const activeFloor: FloorId = this.showcaseActive ? 0 : this.selfFloor;
    if (this.world.ensureFloorBuilt(activeFloor)) {
      const builtGroup = this.world.floorGroups[activeFloor];
      if (builtGroup) {
        this.registerCsmMaterials(builtGroup);
        if (
          !this.safeModeActive &&
          !this.isSoftwareGl &&
          !this.isWeakOrMobile &&
          typeof this.renderer.compileAsync === 'function'
        ) {
          void this.renderer.compileAsync(builtGroup, this.camera, this.scene).catch(() => {});
        }
      }
    }
    for (let i = 0; i < FLOOR_IDS.length; i++) {
      const fid = FLOOR_IDS[i];
      const fg = this.world.floorGroups[fid];
      if (fg) fg.visible = fid === activeFloor;
    }
    const isSurface = activeFloor === 0;
    this.skyDome.mesh.visible = isSurface;
    this.celestialGroup.visible = isSurface;
    if (isSurface) {
      this.sunLight.intensity = 2.05;
      this.hemiLight.intensity = 0.85;
      this.torchLight.distance = 17;
    } else {
      // Subterranean cave floors: atmospheric lantern/torch ambience while keeping monsters & paths crisp
      this.sunLight.intensity = 1.08 * (!this.rimLight.visible ? 1.32 : 1.0);
      this.hemiLight.intensity = 1.40 * (!this.rimLight.visible ? 1.32 : 1.0);
      this.torchLight.distance = 28;
    }
    this.syncCaveKeyLightsBudget();
  }

  public setFloor(floor: FloorId) {
    const nextFloor = normalizeFloor(floor);
    if (this.selfFloor === nextFloor) return;
    this.selfFloor = nextFloor;
    this.selfPos.y = groundHeightAt(this.selfPos.x, this.selfPos.z, nextFloor);
    this.predictedClickPath.length = 0;
    this.moveState.vx = 0;
    this.moveState.vz = 0;
    this.moveState.accumulator = 0;
    this.moveMarkerRing.visible = false;
    this.moveMarkerTimer = 0;
    this.floaters.length = 0;
    this.pendingMeleeImpacts.length = 0;
    this.camKickX = 0;
    this.camKickZ = 0;
    this.lastFootTileKind = getTileAtWorld(this.selfPos.x, this.selfPos.z, nextFloor).kind;
    this.updateWorldFloorVisibility();
    this.resetFrameTimeBaseline(1800);
    this.forceShadowUpdate = true;
    if (nextFloor < 0 && isInsideForgottenCathedral(this.selfPos.x, this.selfPos.z, nextFloor)) {
      soundEngine.playCathedralBell(nextFloor <= -4);
    }
  }

  public getFloor(): FloorId {
    return this.selfFloor;
  }

  public applyCameraSettings(raw: Partial<CameraSettings>) {
    const next = sanitizeCameraSettings({ ...this.cameraSettings, ...raw });
    this.cameraSettings = next;
    this.cameraSensitivity = next.cameraSensitivity;
    this.combatShakeEnabled = false;
    this.shakeIntensity = 0;
    this.camYaw = ML_CAM_YAW;
    this.camPitch = ML_CAM_PITCH;
    this.targetCamDist = THREE.MathUtils.clamp(
      next.cameraDistance,
      CAMERA_ZOOM_MIN_DIST,
      CAMERA_ZOOM_MAX_DIST
    );
  }

  public getCameraSettings(): CameraSettings {
    return { ...this.cameraSettings };
  }

  public setCameraSensitivity(_val: number) {
    this.cameraSensitivity = 1.0;
    this.cameraSettings.cameraSensitivity = 1.0;
  }

  public setCombatShakeEnabled(_enabled: boolean) {
    this.combatShakeEnabled = false;
    this.cameraSettings.combatShake = false;
    this.shakeIntensity = 0;
  }

  public setShowDamageNumbers(enabled: boolean) {
    this.showDamageNumbers = enabled;
    if (!enabled) this.floaters.length = 0;
  }

  public resetCamera() {
    this.camYaw = ML_CAM_YAW;
    this.camPitch = ML_CAM_PITCH;
    this.targetCamDist = this.cameraSettings.cameraDistance;
    this.camDist = this.targetCamDist;
    const fx = this.selfId ? this.selfPos.x : 0;
    const fz = this.selfId ? this.selfPos.z : 8;
    const fy = groundHeightAt(fx, fz, this.selfFloor);
    this.snapGameplayCamera(fx, fy, fz);
  }

  public resetIsometricCamera() {
    this.resetCamera();
  }

  public rotateCameraStep(_deltaYaw: number) {
    // Manual camera rotation is disabled in fixed Mobile Legends camera mode
  }

  public zoomCamera(_deltaDist: number) {
    // Gameplay zoom controls are disabled; camera zoom is adjusted only via Options
  }

  public setJoystick(dx: number, dy: number) {
    this.joyX = dx;
    this.joyY = dy;
  }

  public setSelfIdentity(id: string, _vocation: VocationId, x: number, z: number, floor: FloorId = 0) {
    const wasSameSelf = this.selfId === id;
    const horizJump = Math.hypot(x - this.selfPos.x, z - this.selfPos.z);
    this.selfId = id;
    this.selfFloor = normalizeFloor(floor);
    const gy = groundHeightAt(x, z, this.selfFloor);
    this.selfPos.set(x, gy, z);
    this.moveState.x = x;
    this.moveState.z = z;
    this.moveState.prevX = x;
    this.moveState.prevZ = z;
    this.moveState.renderX = x;
    this.moveState.renderZ = z;
    this.moveState.vx = 0;
    this.moveState.vz = 0;
    this.moveState.accumulator = 0;
    this.predictedClickPath.length = 0;
    this.selfServerSnapAt = performance.now();
    this.updateWorldFloorVisibility();
    // Preserve smooth camera Y glide on stair transitions (<12m horizontal), snap only on login/ship/respawn
    if (!wasSameSelf || horizJump > 12) {
      this.snapGameplayCamera(x, gy, z);
    }
  }

  private autoAttackActive = false;

  public setServerClockOffsetMs(offsetMs: number) {
    if (typeof offsetMs === 'number' && Number.isFinite(offsetMs)) {
      this.serverClockOffsetMs = offsetMs;
    }
  }

  public setDayNightCycleSeconds(cycleSeconds: number) {
    this.dayNightCycleSeconds = clampDayNightCycleSeconds(cycleSeconds);
  }

  public setTargetId(id: string | null) {
    this.selectedTargetId = id;
  }

  public setAutoAttack(active: boolean) {
    this.autoAttackActive = active;
  }

  public setQuestGuideTarget(target: QuestGuideTarget | null) {
    this.questGuideTarget = target;
    if (!target) {
      this.questArrowGroup.visible = false;
      this.questBeaconGroup.visible = false;
    }
  }

  public setLatencyProvider(
    provider: () => { pingMs: number; jitterMs: number; mode: string }
  ) {
    this.latencyProvider = provider;
  }

  public nextClickMoveReqSeq(): number {
    this.clickMoveReqSeq += 1;
    return this.clickMoveReqSeq;
  }

  public applyMoveAck(seq: number, x: number, z: number, rotY: number, corrected: boolean) {
    if (seq > 0 && seq < this.lastMoveAckSeq) return;
    if (seq > this.lastMoveAckSeq) this.lastMoveAckSeq = seq;
    if (!this.selfId) return;
    const entry = this.playerRigs.get(this.selfId);
    if (entry) {
      entry.data.x = x;
      entry.data.z = z;
      if (Number.isFinite(rotY)) entry.data.rotY = rotY;
      this.selfServerSnapAt = performance.now();
    }
    if (!corrected) return;
    const err = Math.hypot(x - this.moveState.x, z - this.moveState.z);
    if (err > 10.5) {
      // Only hard-snap true teleports / floor jumps; normal RTT jitter reconciles smoothly inside RAF.
      this.selfPos.x = x;
      this.selfPos.z = z;
      this.selfPos.y = groundHeightAt(x, z, this.selfFloor);
      this.moveState.x = x;
      this.moveState.z = z;
      this.moveState.prevX = x;
      this.moveState.prevZ = z;
      this.moveState.renderX = x;
      this.moveState.renderZ = z;
      this.moveState.vx = 0;
      this.moveState.vz = 0;
    }
  }

  private collectLocalBlockers(floor: FloorId, range = 20): BlockingEntity[] {
    const blockers: BlockingEntity[] = [];
    const cx = this.selfPos.x;
    const cz = this.selfPos.z;
    const rangeSq = range * range;
    for (const [pid, entry] of this.playerRigs) {
      if (pid === this.selfId) continue;
      if (entry.data.floor !== floor || entry.data.hp <= 0) continue;
      const dx = entry.data.x - cx;
      const dz = entry.data.z - cz;
      if (dx * dx + dz * dz > rangeSq) continue;
      blockers.push({
        id: pid,
        kind: 'player',
        x: entry.data.x,
        z: entry.data.z,
        floor,
        radius: PLAYER_COLLISION_RADIUS,
        alive: true,
      });
    }
    for (const [mid, entry] of this.monsterRigs) {
      if (entry.data.floor !== floor || entry.data.hp <= 0 || entry.data.state === 'dead') continue;
      const dx = entry.data.x - cx;
      const dz = entry.data.z - cz;
      if (dx * dx + dz * dz > rangeSq) continue;
      const tpl = MONSTER_TEMPLATES[entry.data.templateId];
      blockers.push({
        id: mid,
        kind: 'monster',
        x: entry.data.x,
        z: entry.data.z,
        floor,
        radius: getMonsterCollisionRadius(tpl ? { id: tpl.id, isBoss: tpl.isBoss } : undefined),
        alive: true,
      });
    }
    return blockers;
  }

  public startClickMovePrediction(x: number, z: number) {
    const gx = THREE.MathUtils.clamp(x, WORLD_MIN_X + 6, WORLD_MAX_X - 6);
    const gz = THREE.MathUtils.clamp(z, WORLD_MIN_Z + 6, WORLD_MAX_Z - 6);
    this.moveMarkerRing.position.set(gx, groundHeightAt(gx, gz, this.selfFloor) + 0.08, gz);
    this.moveMarkerRing.visible = true;
    this.moveMarkerTimer = 2.4;
    if (!isWalkableWorld(gx, gz, this.selfFloor)) {
      return;
    }
    const blockers = this.collectLocalBlockers(this.selfFloor, 26);
    const isBlocked = createEntityObstaclePredicate(blockers, PLAYER_COLLISION_RADIUS, this.selfFloor, {
      ignoreId: this.selfId ?? undefined,
      allowStartX: this.selfPos.x,
      allowStartZ: this.selfPos.z,
    });
    const localPath = findPathWorld(this.selfPos.x, this.selfPos.z, gx, gz, 1200, this.selfFloor, isBlocked);
    if (localPath.length > 0) {
      this.predictedClickPath = reconcileServerClickPath(this.selfPos.x, this.selfPos.z, localPath);
    } else {
      this.predictedClickPath = [];
    }
  }

  public setServerClickPath(path: readonly MovementPoint[], rejected?: string, reqSeq?: number) {
    if (typeof reqSeq === 'number' && reqSeq < this.clickMoveReqSeq) {
      // Ignore stale path_preview from an earlier click so newer predicted paths never get wiped
      return;
    }
    if (rejected || !path || path.length === 0) {
      this.predictedClickPath.length = 0;
      return;
    }
    this.predictedClickPath = reconcileServerClickPath(this.selfPos.x, this.selfPos.z, path);
  }

  public clearPredictedClickPath() {
    this.predictedClickPath.length = 0;
  }

  public showMoveMarker(x: number, z: number) {
    this.startClickMovePrediction(x, z);
  }

  public setHasteActive(active: boolean) {
    this.selfSpeedBonus = active;
  }

  public syncSelfEquipment(char: CharacterData) {
    if (!this.selfId) return;
    const entry = this.playerRigs.get(this.selfId);
    if (!entry) return;
    const nextPlayer: NetworkPlayer = {
      ...entry.data,
      vocation: char.vocation,
      weaponId: char.equipment.weapon,
      shieldId: char.equipment.shield,
      armorId: char.equipment.armor,
      headId: char.equipment.head,
      legsId: char.equipment.legs,
      bootsId: char.equipment.boots,
      amuletId: char.equipment.amulet,
      ringId: char.equipment.ring,
      backpackId: char.equipment.backpack,
      ammoId: char.equipment.ammo,
      appearance: char.appearance ?? entry.data.appearance,
    };
    if (equipMatches(entry.data, nextPlayer)) return;
    const equipSig = buildEquipSig(nextPlayer);
    const prevData = entry.data;
    const prevPos = entry.rig.group.position.clone();
    const prevRotY = entry.rig.group.rotation.y;
    const prevHp = entry.rig.lastHp;
    const prevStepIdx = entry.lastStepIndex;
    const changedSlot: EquipSlot =
      prevData.weaponId !== nextPlayer.weaponId
        ? 'weapon'
        : prevData.shieldId !== nextPlayer.shieldId
        ? 'shield'
        : prevData.armorId !== nextPlayer.armorId
        ? 'armor'
        : prevData.headId !== nextPlayer.headId
        ? 'head'
        : prevData.legsId !== nextPlayer.legsId
        ? 'legs'
        : prevData.bootsId !== nextPlayer.bootsId
        ? 'boots'
        : prevData.amuletId !== nextPlayer.amuletId
        ? 'amulet'
        : prevData.backpackId !== nextPlayer.backpackId
        ? 'backpack'
        : prevData.ammoId !== nextPlayer.ammoId
        ? 'ammo'
        : 'ring';
    soundEngine.playEquip(changedSlot);
    const equippedId =
      changedSlot === 'weapon'
        ? nextPlayer.weaponId
        : changedSlot === 'shield'
        ? nextPlayer.shieldId
        : changedSlot === 'armor'
        ? nextPlayer.armorId
        : changedSlot === 'head'
        ? nextPlayer.headId
        : changedSlot === 'legs'
        ? nextPlayer.legsId
        : changedSlot === 'boots'
        ? nextPlayer.bootsId
        : changedSlot === 'amulet'
        ? nextPlayer.amuletId
        : changedSlot === 'backpack'
        ? nextPlayer.backpackId
        : changedSlot === 'ammo'
        ? nextPlayer.ammoId
        : nextPlayer.ringId;
    const eqRarity = equippedId ? ITEMS[equippedId]?.rarity : undefined;
    this.vfx.spawnEquipGlint(
      prevPos.x,
      prevPos.y,
      prevPos.z,
      eqRarity ? (ITEM_RARITY_COLOR[eqRarity] ?? 0xe2e8f0) : 0xe2e8f0
    );
    this.scene.remove(entry.rig.group);
    this.unregisterCsmMaterials(entry.rig.group);
    disposeActorRig(entry.rig, this.libs);
    const rig = createCharacterModel(nextPlayer.vocation, this.libs, nextPlayer.id, true, {
      weaponId: nextPlayer.weaponId,
      shieldId: nextPlayer.shieldId,
      armorId: nextPlayer.armorId,
      headId: nextPlayer.headId,
      legsId: nextPlayer.legsId,
      bootsId: nextPlayer.bootsId,
      amuletId: nextPlayer.amuletId,
      ringId: nextPlayer.ringId,
      backpackId: nextPlayer.backpackId,
      ammoId: nextPlayer.ammoId,
      appearance: nextPlayer.appearance,
      skipContactShadow: true,
      lowDetail: this.quality === 'low',
    });
    rig.lastHp = prevHp;
    rig.group.position.copy(prevPos);
    rig.group.rotation.y = prevRotY;
    const shadowsOn = this.renderer.shadowMap.enabled;
    if (!shadowsOn) setRigShadowCasting(rig, false);
    this.scene.add(rig.group);
    this.registerCsmMaterials(rig.group);
    this.playerRigs.set(this.selfId, {
      ...entry,
      rig,
      data: nextPlayer,
      equipSig,
      shadowsActive: shadowsOn,
      lastStepIndex: prevStepIdx,
    });
  }

  public syncWorldState(
    players: NetworkPlayer[],
    monsters: NetworkMonster[],
    lootBags?: WorldLootBag[]
  ) {
    const wallNow = Date.now();
    const snapNow = performance.now();
    _seenPlayers.clear();
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      _seenPlayers.add(p.id);
      const isSelf = p.id === this.selfId;
      const pFloor = normalizeFloor(p.floor);
      let entry = this.playerRigs.get(p.id);
      if (!entry || !equipMatches(entry.data, p)) {
        const equipSig = buildEquipSig(p);
        const prevData = entry ? entry.data : null;
        const prevPos = entry ? entry.rig.group.position.clone() : null;
        const prevRotY = entry ? entry.rig.group.rotation.y : p.rotY;
        const prevHp = entry ? entry.rig.lastHp : p.hp;
        const prevStepIdx = entry ? entry.lastStepIndex : 0;
        const prevSnapshots = entry ? entry.snapshots : null;
        const prevAnimMoving = entry ? entry.animMoving : false;
        if (entry) {
          if (isSelf && prevData) {
            const changedSlot =
              prevData.weaponId !== p.weaponId
                ? 'weapon'
                : prevData.shieldId !== p.shieldId
                ? 'shield'
                : prevData.armorId !== p.armorId
                ? 'armor'
                : prevData.headId !== p.headId
                ? 'head'
                : prevData.legsId !== p.legsId
                ? 'legs'
                : prevData.bootsId !== p.bootsId
                ? 'boots'
                : prevData.amuletId !== p.amuletId
                ? 'amulet'
                : prevData.backpackId !== p.backpackId
                ? 'backpack'
                : prevData.ammoId !== p.ammoId
                ? 'ammo'
                : 'ring';
            soundEngine.playEquip(changedSlot);
            const eqId =
              changedSlot === 'weapon'
                ? p.weaponId
                : changedSlot === 'shield'
                ? p.shieldId
                : changedSlot === 'armor'
                ? p.armorId
                : changedSlot === 'head'
                ? p.headId
                : changedSlot === 'legs'
                ? p.legsId
                : changedSlot === 'boots'
                ? p.bootsId
                : changedSlot === 'amulet'
                ? p.amuletId
                : changedSlot === 'backpack'
                ? p.backpackId
                : changedSlot === 'ammo'
                ? p.ammoId
                : p.ringId;
            const eqRar = eqId ? ITEMS[eqId]?.rarity : undefined;
            if (prevPos) {
              this.vfx.spawnEquipGlint(
                prevPos.x,
                prevPos.y,
                prevPos.z,
                eqRar ? (ITEM_RARITY_COLOR[eqRar] ?? 0xe2e8f0) : 0xe2e8f0
              );
            }
          }
          this.scene.remove(entry.rig.group);
          this.unregisterCsmMaterials(entry.rig.group);
          disposeActorRig(entry.rig, this.libs);
        }
        const rig = createCharacterModel(p.vocation, this.libs, p.id, isSelf, {
          weaponId: p.weaponId,
          shieldId: p.shieldId,
          armorId: p.armorId,
          headId: p.headId,
          legsId: p.legsId,
          bootsId: p.bootsId,
          amuletId: p.amuletId,
          ringId: p.ringId,
          backpackId: p.backpackId,
          ammoId: p.ammoId,
          appearance: p.appearance,
          skipContactShadow: true,
          lowDetail: this.quality === 'low',
        });
        rig.lastHp = prevHp;
        if (prevPos) {
          rig.group.position.copy(prevPos);
        } else {
          rig.group.position.set(p.x, groundHeightAt(p.x, p.z, pFloor), p.z);
        }
        rig.group.rotation.y = prevRotY;
        const shadowsOn = this.renderer.shadowMap.enabled;
        if (!shadowsOn) setRigShadowCasting(rig, false);
        this.scene.add(rig.group);
        this.registerCsmMaterials(rig.group);
        const snapshots = prevSnapshots ?? new EntitySnapshotBuffer();
        snapshots.push(snapNow, p.x, p.z, p.rotY, pFloor, Boolean(p.moving));
        entry = {
          rig,
          data: p,
          equipSig,
          speed: entry ? entry.speed : 0,
          animMoving: prevAnimMoving,
          snapshots,
          shadowsActive: shadowsOn,
          animAccumDt: 0,
          animTickOffset: this.entityOffsetSeed++ & 3,
          lastStepIndex: prevStepIdx,
          knockbackX: 0,
          knockbackZ: 0,
          hitStopTimer: 0,
          hitFlashColor: [0.65, 0.06, 0.04],
        };
        this.playerRigs.set(p.id, entry);
      } else {
        if (entry.rig.lastHp !== undefined && p.hp < entry.rig.lastHp) {
          entry.rig.hitAnim = 1.0;
        }
        entry.rig.lastHp = p.hp;
        entry.data = p;
        if (!isSelf) {
          entry.snapshots.push(snapNow, p.x, p.z, p.rotY, pFloor, Boolean(p.moving));
        }
      }

      if (isSelf) {
        this.selfServerSnapAt = snapNow;
        if (pFloor !== this.selfFloor) {
          this.setFloor(pFloor);
        }
        const drift = Math.hypot(p.x - this.moveState.x, p.z - this.moveState.z);
        if (drift > 10.5) {
          this.selfPos.set(p.x, groundHeightAt(p.x, p.z, this.selfFloor), p.z);
          this.moveState.x = p.x;
          this.moveState.z = p.z;
          this.moveState.prevX = p.x;
          this.moveState.prevZ = p.z;
          this.moveState.renderX = p.x;
          this.moveState.renderZ = p.z;
          this.moveState.vx = 0;
          this.moveState.vz = 0;
          this.moveState.rotY = p.rotY;
          this.predictedClickPath.length = 0;
        }
        this.selfSpeedBonus = p.hasteUntil > wallNow;
        this.selfSlowed = Boolean(p.conditions && p.conditions.length > 0 && p.conditions.some((c) => c.id === 'slow'));
      }
    }
    for (const [id, entry] of this.playerRigs) {
      if (!_seenPlayers.has(id)) {
        const aura = this.buffAuras.get(id);
        if (aura) {
          this.scene.remove(aura.hasteRing);
          this.scene.remove(aura.shieldShell);
          this.buffAuras.delete(id);
        }
        this.scene.remove(entry.rig.group);
        this.unregisterCsmMaterials(entry.rig.group);
        disposeActorRig(entry.rig, this.libs);
        this.playerRigs.delete(id);
      }
    }

    _seenMonsters.clear();
    for (let i = 0; i < monsters.length; i++) {
      const m = monsters[i];
      _seenMonsters.add(m.id);
      const mFloor = normalizeFloor(m.floor);
      let entry = this.monsterRigs.get(m.id);
      if (!entry) {
        const rig = createMonsterModel(m.templateId, this.libs, m.id, true, this.quality);
        applyMonsterLodDistances(rig.lod, this.quality);
        rig.lastHp = m.hp;
        rig.group.position.set(m.x, groundHeightAt(m.x, m.z, mFloor), m.z);
        rig.group.rotation.y = m.rotY;
        rig.group.visible = m.state !== 'dead' && mFloor === this.selfFloor;
        const shadowsOn = this.renderer.shadowMap.enabled;
        if (!shadowsOn) setRigShadowCasting(rig, false);
        this.scene.add(rig.group);
        this.registerCsmMaterials(rig.group);
        const snapshots = new EntitySnapshotBuffer();
        snapshots.push(snapNow, m.x, m.z, m.rotY, mFloor, m.state === 'chase');
        entry = {
          rig,
          data: m,
          lodKey1: `${m.templateId}__1`,
          lodKey2: `${m.templateId}__2`,
          deathTimer: m.state === 'dead' ? 2.0 : 0,
          speed: 0,
          animMoving: false,
          snapshots,
          shadowsActive: shadowsOn,
          animAccumDt: 0,
          animTickOffset: this.entityOffsetSeed++ & 3,
          lastStepIndex: 0,
          nextIdleSoundAt: performance.now() + 2500 + Math.random() * 6500,
          knockbackX: 0,
          knockbackZ: 0,
          hitStopTimer: 0,
          hitFlashColor: [0.65, 0.06, 0.04],
        };
        this.monsterRigs.set(m.id, entry);
      } else {
        const wasDead = entry.data.state === 'dead';
        const isDead = m.state === 'dead';
        if (!isDead && entry.rig.lastHp !== undefined && m.hp < entry.rig.lastHp) {
          entry.rig.hitAnim = 1.0;
        }
        if (!wasDead && isDead) {
          entry.deathTimer = 0.001;
          entry.rig.hitAnim = 1.0;
          entry.hitStopTimer = 0;
          this.forceShadowUpdate = true;
          if (mFloor === this.selfFloor) {
            const isBoss = isBossTemplateId(m.templateId, Boolean(m.isBoss || MONSTER_TEMPLATES[m.templateId]?.isBoss));
            const gy = groundHeightAt(m.x, m.z, mFloor);
            soundEngine.playMonsterDeath(m.templateId, m.x, m.z);
            this.vfx.spawnKillBurst(m.x, gy, m.z, isBoss, 'death');
            this.bloodDecals.spawn(
              m.templateId,
              m.x,
              gy,
              m.z,
              mFloor,
              true,
              this.getBloodMode()
            );
            // Freeze + kill shake + dramatic boss slow-motion shockwave
            const killStop = computeHitStopSec({
              isKill: true,
              isBossKill: isBoss,
              combatStyle: this.manualGraphics.combatStyle,
            });
            if (killStop > 0 && this.selfId) {
              const selfEntry = this.playerRigs.get(this.selfId);
              if (selfEntry && Math.hypot(selfEntry.rig.group.position.x - m.x, selfEntry.rig.group.position.z - m.z) < 7.5) {
                selfEntry.hitStopTimer = Math.max(selfEntry.hitStopTimer, killStop);
              }
            }
            if (this.manualGraphics.screenShake !== 'off' && Math.hypot(this.selfPos.x - m.x, this.selfPos.z - m.z) < 22) {
              this.shakeIntensity = Math.min(0.45, this.shakeIntensity + (isBoss ? 0.36 : 0.16));
            }
            if (isBoss && this.manualGraphics.combatStyle === 'enhanced') {
              this.bossDeathSlowMoTimer = 0.48;
              soundEngine.playBossDeathShockwave(m.x, m.z);
              if (Math.hypot(this.selfPos.x - m.x, this.selfPos.z - m.z) < 24) {
                this.triggerScreenFlash(0xfacc15, 0.18);
              }
            }
          }
        } else if (wasDead && !isDead) {
          // Respawn cleanly
          entry.deathTimer = 0;
          entry.rig.deathAnim = 0;
          entry.speed = 0;
          entry.animMoving = false;
          entry.knockbackX = 0;
          entry.knockbackZ = 0;
          entry.hitStopTimer = 0;
          entry.rig.body.rotation.set(0, 0, 0);
          entry.rig.body.position.set(0, 0, 0);
          entry.rig.body.scale.setScalar(entry.rig.baseScale);
          entry.rig.group.position.set(m.x, groundHeightAt(m.x, m.z, mFloor), m.z);
          entry.rig.group.rotation.y = m.rotY;
          entry.rig.group.visible = mFloor === this.selfFloor;
          entry.snapshots.reset(snapNow, m.x, m.z, m.rotY, mFloor, false);
          this.forceShadowUpdate = true;
        } else if (!isDead) {
          entry.snapshots.push(snapNow, m.x, m.z, m.rotY, mFloor, m.state === 'chase');
        }
        entry.rig.lastHp = m.hp;
        entry.data = m;
      }
      entry.rig.hitProxy.visible = false;
    }
    for (const [id, entry] of this.monsterRigs) {
      if (!_seenMonsters.has(id)) {
        this.scene.remove(entry.rig.group);
        this.unregisterCsmMaterials(entry.rig.group);
        disposeActorRig(entry.rig, this.libs);
        this.monsterRigs.delete(id);
      }
    }

    if (lootBags) {
      _seenBags.clear();
      for (let i = 0; i < lootBags.length; i++) {
        const b = lootBags[i];
        _seenBags.add(b.id);
        this.updateLootBag(b);
      }
      for (const id of this.lootMeshes.keys()) {
        if (!_seenBags.has(id)) this.removeLootBag(id);
      }
    }
  }

  private disposeLootGroup(group: THREE.Group) {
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

  private resolveBagDropItemId(bag: WorldLootBag): string | undefined {
    if (bag.droppedItemId && ITEMS[bag.droppedItemId]) return bag.droppedItemId;
    if ((bag.isDroppedItem || bag.id.startsWith('drop_')) && bag.items?.[0]?.itemId && ITEMS[bag.items[0].itemId]) {
      return bag.items[0].itemId;
    }
    return undefined;
  }

  private resolveArmorTier(armorId?: string): ArmorAudioTier {
    if (
      armorId === 'scale_armor' ||
      armorId === 'plate_armor' ||
      armorId === 'knight_armor' ||
      armorId === 'dragon_armor' ||
      armorId === 'dragon_scale_mail' ||
      armorId === 'sovereign_plate' ||
      armorId === 'aetherforged_plate' ||
      armorId === 'shadow_mail' ||
      armorId === 'sunfire_cuirass'
    ) {
      return 'plate';
    }
    if (
      armorId === 'leather_armor' ||
      armorId === 'studded_armor' ||
      armorId === 'chain_armor' ||
      armorId === 'ranger_scale_hauberk' ||
      armorId === 'celestial_hunter_mail' ||
      armorId === 'darkwood_warden_mantle'
    ) {
      return 'leather';
    }
    return 'cloth';
  }

  public syncOpenedChests(quests?: Record<string, { claimed?: boolean }> | null) {
    if (!quests) return;
    const chests = this.world.treasureChests;
    let openedAnyNew = false;
    for (let i = 0; i < chests.length; i++) {
      const ch = chests[i];
      const claimed = Boolean(quests[`chest_${ch.id}`]?.claimed);
      if (claimed && !this.openedChestIds.has(ch.id)) {
        this.openedChestIds.add(ch.id);
        ch.opened = true;
        if (!this.chestsInitialized) {
          ch.openProgress = 1;
          ch.lidPivot.rotation.x = -1.22;
          ch.glowMesh.visible = true;
          (ch.glowMesh.material as THREE.MeshBasicMaterial).opacity = 0.42;
        } else {
          openedAnyNew = true;
          if (ch.floor === this.selfFloor) {
            const gy = groundHeightAt(ch.x, ch.z, ch.floor);
            this.vfx.spawnStatusFlash(ch.x, gy, ch.z, 0xfacc15, 0xfef08a, 2.2, 16);
          }
        }
      }
    }
    if (openedAnyNew) {
      soundEngine.playChestOpen();
    }
    this.chestsInitialized = true;
  }

  public triggerEatConsumeEffect() {
    if (!this.selfId) return;
    const gy = groundHeightAt(this.selfPos.x, this.selfPos.z, this.selfFloor);
    this.vfx.spawnStatusFlash(this.selfPos.x, gy, this.selfPos.z, 0x34d399, 0xfde047, 1.45, 9);
  }

  public triggerPotionVisual(kind: 'health' | 'mana') {
    if (!this.selfId) return;
    const gy = groundHeightAt(this.selfPos.x, this.selfPos.z, this.selfFloor);
    if (kind === 'mana') {
      this.vfx.spawnStatusFlash(this.selfPos.x, gy, this.selfPos.z, 0x38bdf8, 0xa5f3fc, 1.75, 12);
      this.triggerScreenFlash(0x38bdf8, 0.08);
    } else {
      this.vfx.spawnStatusFlash(this.selfPos.x, gy, this.selfPos.z, 0xf43f5e, 0xfca5a5, 1.75, 12);
      this.triggerScreenFlash(0xf43f5e, 0.08);
    }
  }

  public triggerLevelUpVisual() {
    if (!this.selfId) return;
    const gy = groundHeightAt(this.selfPos.x, this.selfPos.z, this.selfFloor);
    this.vfx.spawnStatusFlash(this.selfPos.x, gy, this.selfPos.z, 0xfacc15, 0xfef9c3, 3.2, 22);
    this.triggerScreenFlash(0xfacc15, 0.16);
  }

  public addLootBag(bag: WorldLootBag) {
    if (this.lootMeshes.has(bag.id)) return;
    const resolvedDropItemId = this.resolveBagDropItemId(bag);
    const built = createLootBagModel(
      this.libs,
      bag.id,
      Boolean(bag.hasRare),
      resolvedDropItemId,
      Boolean(bag.isPlayerCorpse)
    );
    const bagFloor = normalizeFloor(bag.floor);
    built.group.position.set(bag.x, groundHeightAt(bag.x, bag.z, bagFloor), bag.z);
    built.group.visible = bagFloor === this.selfFloor;
    this.scene.add(built.group);
    const shouldPop = !bag.isPlayerCorpse && this.frameCount > 8 && bagFloor === this.selfFloor;
    this.lootMeshes.set(bag.id, { ...built, popTimer: shouldPop ? 0.36 : 0, data: bag });
  }

  public updateLootBag(bag: WorldLootBag) {
    const existing = this.lootMeshes.get(bag.id);
    if (!existing) {
      this.addLootBag(bag);
      return;
    }
    const prevDropId = this.resolveBagDropItemId(existing.data);
    const nextDropId = this.resolveBagDropItemId(bag);
    if (
      Boolean(existing.data.hasRare) !== Boolean(bag.hasRare) ||
      Boolean(existing.data.isPlayerCorpse) !== Boolean(bag.isPlayerCorpse) ||
      prevDropId !== nextDropId ||
      normalizeFloor(existing.data.floor) !== normalizeFloor(bag.floor)
    ) {
      this.removeLootBag(bag.id, true);
      this.addLootBag(bag);
    } else {
      existing.data = bag;
      const bagFloor = normalizeFloor(bag.floor);
      existing.group.position.set(bag.x, groundHeightAt(bag.x, bag.z, bagFloor), bag.z);
      existing.group.visible = bagFloor === this.selfFloor;
    }
  }

  public setMovePlaceMode(enabled: boolean) {
    this.movePlaceMode = enabled;
    if (!enabled) {
      this.movePlaceSelectedBagId = null;
      this.setGroundDropHighlight(null);
      this.callbacks.onMovePlaceSelectChange?.(null);
    }
  }

  public setMovePlaceSelectedBag(bagId: string | null) {
    this.movePlaceSelectedBagId = bagId;
    if (!bagId && this.movePlaceMode) {
      this.setGroundDropHighlight(null);
    }
  }

  public setGroundDropHighlight(tile: { x: number; z: number; valid: boolean } | null) {
    if (!tile) {
      this.groundDropHighlightGroup.visible = false;
      return;
    }
    const color = tile.valid ? 0x34d399 : 0xef4444;
    this.groundDropHighlightRingMat.color.setHex(color);
    this.groundDropHighlightFillMat.color.setHex(color);
    this.groundDropHighlightGroup.position.set(
      tile.x,
      groundHeightAt(tile.x, tile.z, this.selfFloor) + 0.09,
      tile.z
    );
    this.groundDropHighlightGroup.visible = true;
  }

  public raycastGroundTile(
    clientX: number,
    clientY: number,
    sourceBagId?: string
  ): GroundTilePlacementResult | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom ||
      rect.width <= 0 ||
      rect.height <= 0
    ) {
      return null;
    }
    _rayMouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _rayMouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_rayMouse, this.camera);
    this.raycaster.layers.set(2);
    const groundHits = this.raycaster.intersectObject(this.world.groundPlane, false);
    this.raycaster.layers.set(1);
    if (groundHits.length === 0) return null;
    const pt = groundHits[0].point;
    const sourceBag = sourceBagId ? this.lootMeshes.get(sourceBagId)?.data : undefined;
    return validateGroundTilePlacement({
      playerX: this.selfPos.x,
      playerZ: this.selfPos.z,
      floor: this.selfFloor,
      targetX: pt.x,
      targetZ: pt.z,
      sourceX: sourceBag?.x,
      sourceZ: sourceBag?.z,
      isPlayerCorpse: Boolean(sourceBag?.isPlayerCorpse),
    });
  }

  private pickLootBagAtPoint(
    clientX: number,
    clientY: number
  ): { bagId: string; itemId: string; qty: number; data: WorldLootBag } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom ||
      rect.width <= 0 ||
      rect.height <= 0
    ) {
      return null;
    }
    _rayMouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _rayMouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_rayMouse, this.camera);
    this.raycaster.layers.set(1);
    const targets: THREE.Object3D[] = [];
    for (const l of this.lootMeshes.values()) {
      if (
        normalizeFloor(l.data.floor) === this.selfFloor &&
        l.group.visible &&
        !l.data.isPlayerCorpse
      ) {
        targets.push(l.hitProxy);
      }
    }
    if (targets.length === 0) return null;
    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return null;
    const bagId = String(hits[0].object.userData?.entityId || '');
    const entry = this.lootMeshes.get(bagId);
    if (!entry) return null;
    const itemId = entry.data.droppedItemId || entry.data.items?.[0]?.itemId || '';
    const qty = Math.max(1, entry.data.items?.[0]?.qty || 1);
    return { bagId, itemId, qty, data: entry.data };
  }

  private clearGroundTouchTimer() {
    if (this.groundTouchDragTimer !== null) {
      window.clearTimeout(this.groundTouchDragTimer);
      this.groundTouchDragTimer = null;
    }
  }

  public removeLootBag(bagId: string, suppressMagnet = false) {
    const existing = this.lootMeshes.get(bagId);
    if (!existing) return;
    if (!suppressMagnet && normalizeFloor(existing.data.floor) === this.selfFloor) {
      const bx = existing.group.position.x;
      const by = existing.group.position.y;
      const bz = existing.group.position.z;
      const dx = bx - this.selfPos.x;
      const dz = bz - this.selfPos.z;
      if (dx * dx + dz * dz < 36) {
        this.vfx.spawnPickupMagnet(
          bx,
          by,
          bz,
          this.selfPos.x,
          this.selfPos.y,
          this.selfPos.z,
          Boolean(existing.data.hasRare)
        );
        soundEngine.playPickupPop();
      }
    }
    this.scene.remove(existing.group);
    this.disposeLootGroup(existing.group);
    this.lootMeshes.delete(bagId);
    if (this.movePlaceSelectedBagId === bagId) {
      this.movePlaceSelectedBagId = null;
      this.setGroundDropHighlight(null);
      this.callbacks.onMovePlaceSelectChange?.(null);
    }
  }

  public emitSpeechBubble(entityId: string, text: string, isSpellWords = false) {
    if (!entityId || !text) return;
    const existingIdx = this.speechBubbles.findIndex((b) => b.entityId === entityId);
    if (existingIdx >= 0) {
      this.speechBubbles.splice(existingIdx, 1);
    }
    if (this.speechBubbles.length >= 12) {
      this.speechBubbles.shift();
    }
    this.speechBubbles.push({
      id: `sb_${++this.speechSeq}`,
      entityId,
      text: text.slice(0, 72),
      isSpellWords,
      screenX: 0,
      screenY: 0,
      age: 0,
      duration: isSpellWords ? 2.0 : 3.6,
    });
  }

  public isNearWater(radius = 6.5): boolean {
    const px = this.selfPos.x;
    const pz = this.selfPos.z;
    for (let dx = -6; dx <= 6; dx += 2) {
      for (let dz = -6; dz <= 6; dz += 2) {
        if (Math.hypot(dx, dz) <= radius && getTileAtWorld(px + dx, pz + dz, this.selfFloor).kind === 'water') {
          return true;
        }
      }
    }
    return false;
  }

  private getSelfRelation(fx: CombatEffectEvent): { isSelfSource: boolean; isSelfTarget: boolean } {
    const selfEntry = this.selfId ? this.playerRigs.get(this.selfId) : undefined;
    const sx = selfEntry ? selfEntry.rig.group.position.x : this.selfPos.x;
    const sz = selfEntry ? selfEntry.rig.group.position.z : this.selfPos.z;
    const isSelfSource = Math.hypot(fx.fromX - sx, fx.fromZ - sz) < 1.8;
    const isSelfTarget = fx.targetId === this.selfId || Math.hypot(fx.toX - sx, fx.toZ - sz) < 1.6;
    return { isSelfSource, isSelfTarget };
  }

  private applyTargetHitReaction(
    fx: CombatEffectEvent,
    isSelfSource: boolean,
    isSelfTarget: boolean
  ) {
    const isMiss =
      fx.text === 'MISS' || (fx.amount === 0 && !fx.blocked && fx.kind !== 'heal' && fx.kind !== 'aoe');
    if (isMiss) return;

    const heavy = isHeavyHitFx(fx);
    const dmgRatio = computeDamageRatio(fx.amount, fx.isCrit);
    const combatStyle = this.manualGraphics.combatStyle;
    const dx = fx.toX - fx.fromX;
    const dz = fx.toZ - fx.fromZ;
    const dLen = Math.hypot(dx, dz) || 1;
    const nx = dx / dLen;
    const nz = dz / dLen;
    const kbDist = computeKnockbackDist({
      blocked: fx.blocked,
      isCrit: fx.isCrit,
      isHeavy: heavy,
      damageRatio: dmgRatio,
      combatStyle,
    });
    const flashRgb: [number, number, number] = fx.isCrit
      ? [0.98, 0.78, 0.16]
      : ELEMENT_FLASH_RGB[fx.element] ?? ELEMENT_FLASH_RGB.physical;
    const hitStopSec = computeHitStopSec({
      isCrit: fx.isCrit,
      isHeavy: heavy,
      blocked: fx.blocked,
      damageRatio: dmgRatio,
      combatStyle,
    });

    // Freeze attacker briefly alongside target on contact for crisp, weighted hit-stop
    const freezeAttacker = () => {
      if (hitStopSec <= 0) return;
      if (fx.combatSource !== 'monster_hit') {
        for (const p of this.playerRigs.values()) {
          if (normalizeFloor(p.data.floor) !== this.selfFloor || p.data.hp <= 0) continue;
          if (Math.hypot(p.rig.group.position.x - fx.fromX, p.rig.group.position.z - fx.fromZ) < 2.6) {
            p.hitStopTimer = Math.max(p.hitStopTimer, hitStopSec);
            break;
          }
        }
      } else {
        for (const m of this.monsterRigs.values()) {
          if (normalizeFloor(m.data.floor) !== this.selfFloor || m.data.state === 'dead') continue;
          if (fx.attackerTemplateId && m.data.templateId !== fx.attackerTemplateId) continue;
          if (Math.hypot(m.rig.group.position.x - fx.fromX, m.rig.group.position.z - fx.fromZ) < 3.0) {
            m.hitStopTimer = Math.max(m.hitStopTimer, hitStopSec);
            break;
          }
        }
      }
    };

    // Trigger target hit flash, squash/stretch reaction, damage-scaled knockback, and both-actor hit-stop
    if (fx.combatSource === 'monster_hit' || fx.kind === 'heal') {
      for (const entry of this.playerRigs.values()) {
        const match = fx.targetId
          ? entry.data.id === fx.targetId
          : Math.hypot(entry.rig.group.position.x - fx.toX, entry.rig.group.position.z - fx.toZ) < 1.7;
        if (match) {
          if (fx.combatSource === 'monster_hit') {
            entry.rig.hitAnim = 1.0;
            entry.hitFlashColor = flashRgb;
            entry.knockbackX = nx * kbDist;
            entry.knockbackZ = nz * kbDist;
            if (hitStopSec > 0) {
              entry.hitStopTimer = Math.max(entry.hitStopTimer, hitStopSec);
              freezeAttacker();
            }
            if (fx.blocked) {
              this.vfx.spawnShieldBlockFlash(
                entry.rig.group.position.x,
                entry.rig.group.position.y + 1.15,
                entry.rig.group.position.z,
                fx.text === 'PARRY'
              );
            }
          }
          break;
        }
      }
    }

    if (fx.combatSource === 'player_hit' || fx.kind === 'hit' || fx.kind === 'projectile') {
      for (const entry of this.monsterRigs.values()) {
        const match = fx.targetId
          ? entry.data.id === fx.targetId
          : Math.hypot(entry.rig.group.position.x - fx.toX, entry.rig.group.position.z - fx.toZ) < 1.9;
        if (match) {
          entry.rig.hitAnim = 1.0;
          entry.hitFlashColor = flashRgb;
          entry.knockbackX = nx * kbDist;
          entry.knockbackZ = nz * kbDist;
          if (hitStopSec > 0) {
            entry.hitStopTimer = Math.max(entry.hitStopTimer, hitStopSec);
            freezeAttacker();
          }
          soundEngine.playMonsterHurt(entry.data.templateId, fx.toX, fx.toZ);
          this.bloodDecals.spawn(
            entry.data.templateId,
            entry.rig.group.position.x,
            groundHeightAt(entry.rig.group.position.x, entry.rig.group.position.z, this.selfFloor),
            entry.rig.group.position.z,
            this.selfFloor,
            false,
            this.getBloodMode()
          );
          break;
        }
      }
      let hitPlayerTarget = false;
      for (const entry of this.playerRigs.values()) {
        if (fx.targetId && entry.data.id === fx.targetId && fx.combatSource === 'player_hit') {
          hitPlayerTarget = true;
          entry.rig.hitAnim = 1.0;
          entry.hitFlashColor = flashRgb;
          if (entry.data.id !== this.selfId) {
            entry.knockbackX = nx * kbDist;
            entry.knockbackZ = nz * kbDist;
          }
          if (hitStopSec > 0) {
            entry.hitStopTimer = Math.max(entry.hitStopTimer, hitStopSec);
            freezeAttacker();
          }
          break;
        }
      }
      if (isSelfSource && !isSelfTarget) {
        this.callbacks.onHitMarker?.({
          isCrit: Boolean(fx.isCrit),
          isPvp: hitPlayerTarget,
          amount: typeof fx.amount === 'number' ? fx.amount : 0,
          blocked: Boolean(fx.blocked),
        });
      }
    }

    // Subtle screen shake + directional camera kick ONLY on heavy hits, crits, and kills, controlled by manual setting
    if ((isSelfSource || isSelfTarget) && this.manualGraphics.screenShake !== 'off') {
      const weight = computeAudioImpactWeight(dmgRatio, Boolean(fx.isCrit));
      if (heavy || fx.isCrit) {
        this.shakeIntensity = Math.min(
          0.42,
          this.shakeIntensity + (fx.isCrit ? 0.24 : 0.14) * weight.gainScale
        );
      }
      if (heavy || fx.isCrit || this.manualGraphics.combatStyle === 'enhanced') {
        const kickMag = (fx.isCrit ? 0.16 : heavy ? 0.11 : 0.055) * (isSelfTarget ? 1.15 : 0.85);
        this.camKickX = THREE.MathUtils.clamp(this.camKickX + nx * kickMag, -0.24, 0.24);
        this.camKickZ = THREE.MathUtils.clamp(this.camKickZ + nz * kickMag, -0.24, 0.24);
      }
    }
  }

  private pushFloatingCombatText(fx: CombatEffectEvent, toY: number) {
    const isImportantMsg = fx.kind === 'levelup' || fx.kind === 'skillup';
    if (!this.showDamageNumbers && !isImportantMsg) return;

    const isMiss =
      fx.text === 'MISS' || (fx.amount === 0 && !fx.blocked && fx.kind !== 'heal' && fx.kind !== 'aoe' && !isImportantMsg);
    const variant: FloatingCombatVariant = isImportantMsg
      ? 'info'
      : fx.kind === 'heal'
      ? 'heal'
      : fx.blocked
      ? 'blocked'
      : isMiss
      ? 'miss'
      : fx.isCrit
      ? 'crit'
      : 'normal';

    let labelText =
      fx.text || (typeof fx.amount === 'number' ? (fx.kind === 'heal' ? `+${fx.amount}` : `-${fx.amount}`) : '');
    if (variant === 'miss') {
      labelText = 'MISS';
    } else if (variant === 'blocked' && typeof fx.amount === 'number') {
      const tag = fx.text === 'PARRY' ? 'PARRY' : 'BLK';
      labelText = fx.amount > 0 ? `-${fx.amount} ${tag}` : tag;
    } else if (variant === 'crit' && typeof fx.amount === 'number') {
      labelText = `-${fx.amount} CRIT!`;
    } else if (fx.text === 'WEAK' && typeof fx.amount === 'number') {
      labelText = `-${fx.amount} WEAK`;
    }

    if (!labelText) return;

    const cssColor =
      variant === 'heal'
        ? '#34d399'
        : variant === 'miss'
        ? '#cbd5e1'
        : variant === 'blocked'
        ? '#93c5fd'
        : variant === 'crit'
        ? '#fde047'
        : fx.combatSource === 'monster_hit'
        ? '#ef4444'
        : fx.combatSource === 'player_hit' && fx.element === 'physical'
        ? '#facc15'
        : ELEMENT_CSS[fx.element] ?? '#f8fafc';

    if (this.floaters.length >= 28) {
      this.floaters.shift();
    }
    const sizeScale = computeDamageNumberScale(
      fx.amount,
      Boolean(fx.isCrit),
      variant,
      this.manualGraphics.combatStyle
    );
    this.floaters.push({
      id: `${fx.id}_${this.floaters.length}`,
      text: labelText,
      color: cssColor,
      variant,
      screenX: 0,
      screenY: 0,
      age: 0,
      duration: fx.kind === 'levelup' ? 1.8 : variant === 'crit' ? 1.32 : 1.05,
      worldX: fx.toX + (Math.random() - 0.5) * 0.45,
      worldY: toY + (variant === 'crit' ? 0.72 : 0.5),
      worldZ: fx.toZ + (Math.random() - 0.5) * 0.45,
      sizeScale,
      critBurst: this.manualGraphics.combatStyle === 'enhanced' && variant === 'crit',
    });
  }

  private handleVfxImpact = (
    fx: CombatEffectEvent,
    impactX: number,
    impactY: number,
    impactZ: number,
    fromProjectile: boolean
  ) => {
    const fxFloor = normalizeFloor(fx.floor);
    if (fxFloor !== this.selfFloor) return;
    const toGroundY = groundHeightAt(impactX, impactZ, fxFloor);
    const aimYaw = Math.atan2(impactX - fx.fromX, impactZ - fx.fromZ);
    const { isSelfSource, isSelfTarget } = this.getSelfRelation(fx);

    const isMiss =
      fx.text === 'MISS' || (fx.amount === 0 && !fx.blocked && fx.kind !== 'heal' && fx.kind !== 'aoe');
    if (isMiss) {
      if (fromProjectile) {
        this.pushFloatingCombatText(fx, impactY);
      }
      return;
    }

    const targetTemplateId = fx.targetId ? this.monsterRigs.get(fx.targetId)?.data.templateId : undefined;
    this.vfx.spawnImpactBurst(fx, toGroundY, impactY, aimYaw, targetTemplateId);
    soundEngine.playSpellImpact(fx, isSelfSource, isSelfTarget);

    if (fromProjectile) {
      this.applyTargetHitReaction(fx, isSelfSource, isSelfTarget);
      this.pushFloatingCombatText(fx, impactY);
    } else if (
      (isSelfSource || isSelfTarget) &&
      fx.spellId !== 'utani_hur' &&
      fx.spellId !== 'utamo_vita' &&
      fx.spellId !== 'utamo_tempo' &&
      fx.spellId !== 'utamo_san' &&
      fx.spellId !== 'exura_gran_mas_res' &&
      this.manualGraphics.screenShake !== 'off'
    ) {
      const look = resolveSpellVfxLook(fx.spellId, fx.element);
      const boost = look.heavyHitStop || fx.isCrit ? 0.24 : 0.14;
      this.shakeIntensity = Math.min(0.42, this.shakeIntensity + boost);
      if (
        this.manualGraphics.combatStyle === 'enhanced' &&
        (look.heavyHitStop || fx.isCrit || fx.element === 'energy' || fx.element === 'fire')
      ) {
        this.triggerScreenFlash(look.primaryColor, look.heavyHitStop || fx.isCrit ? 0.16 : 0.1);
      }
    }
  };

  private triggerScreenFlash(colorHex: number, peakOpacity: number) {
    if (!this.screenFlashEl || this.manualGraphics.combatStyle !== 'enhanced') return;
    if (this.manualGraphics.screenShake === 'off') return;
    const r = (colorHex >> 16) & 0xff;
    const g = (colorHex >> 8) & 0xff;
    const b = colorHex & 0xff;
    this.screenFlashEl.style.background = `radial-gradient(circle at 50% 50%, rgba(${r},${g},${b},0.35) 0%, rgba(${r},${g},${b},0.9) 100%)`;
    this.screenFlashOpacity = Math.max(this.screenFlashOpacity, Math.min(0.18, peakOpacity));
    this.screenFlashEl.style.opacity = this.screenFlashOpacity.toFixed(3);
  }

  private triggerAttackerSwing(fx: CombatEffectEvent) {
    const checkPlayers = fx.combatSource !== 'monster_hit';
    const checkMonsters = fx.combatSource !== 'player_hit';
    let bestPlayer: { rig: AnimatedActorRig } | null = null;
    let bestPlayerDist = 3.2;
    if (checkPlayers) {
      for (const entry of this.playerRigs.values()) {
        if (normalizeFloor(entry.data.floor) !== this.selfFloor || entry.data.hp <= 0) continue;
        const d = Math.hypot(entry.rig.group.position.x - fx.fromX, entry.rig.group.position.z - fx.fromZ);
        if (d < bestPlayerDist) {
          bestPlayerDist = d;
          bestPlayer = entry;
        }
      }
      if (bestPlayer) {
        bestPlayer.rig.attackAnim = 1.0;
        bestPlayer.rig.attackVariant = ((bestPlayer.rig.attackVariant ?? 0) + 1) & 1;
        if (!fx.spellId && fx.weaponCategory !== 'bow' && fx.weaponCategory !== 'wand') {
          const swingYaw = Math.atan2(fx.toX - fx.fromX, fx.toZ - fx.fromZ);
          const attackerData = (bestPlayer as { data?: NetworkPlayer }).data;
          const wepRarity = attackerData?.weaponId ? ITEMS[attackerData.weaponId]?.rarity : undefined;
          const rarityTrailHex = wepRarity ? getRarityVisualConfig(wepRarity).swingTrailHex : undefined;
          this.vfx.spawnSwingTrail(
            bestPlayer.rig.group.position.x,
            bestPlayer.rig.group.position.y + 1.15,
            bestPlayer.rig.group.position.z,
            swingYaw,
            fx.weaponCategory,
            Boolean(fx.isCrit),
            rarityTrailHex
          );
        }
      }
    }
    if (checkMonsters) {
      let bestMonster: { rig: AnimatedActorRig; data: NetworkMonster } | null = null;
      let bestMonsterDist = 3.4;
      for (const entry of this.monsterRigs.values()) {
        if (normalizeFloor(entry.data.floor) !== this.selfFloor || entry.data.state === 'dead') continue;
        if (fx.attackerTemplateId && entry.data.templateId !== fx.attackerTemplateId) continue;
        const d = Math.hypot(entry.rig.group.position.x - fx.fromX, entry.rig.group.position.z - fx.fromZ);
        if (d < bestMonsterDist) {
          bestMonsterDist = d;
          bestMonster = entry;
        }
      }
      if (bestMonster) {
        bestMonster.rig.attackAnim = 1.0;
        bestMonster.rig.attackVariant = ((bestMonster.rig.attackVariant ?? 0) + 1) & 1;
        const isBoss = isBossTemplateId(
          bestMonster.data.templateId,
          Boolean(bestMonster.data.isBoss || MONSTER_TEMPLATES[bestMonster.data.templateId]?.isBoss)
        );
        const targetGy = groundHeightAt(fx.toX, fx.toZ, this.selfFloor);
        this.vfx.spawnMonsterWindupTelegraph(fx.toX, targetGy, fx.toZ, isBoss ? 2.3 : 1.25, isBoss);
        if (
          isBoss &&
          this.manualGraphics.screenShake !== 'off' &&
          Math.hypot(this.selfPos.x - fx.fromX, this.selfPos.z - fx.fromZ) < 12
        ) {
          this.shakeIntensity = Math.min(0.35, this.shakeIntensity + 0.1);
        }
        soundEngine.playMonsterAttack(
          bestMonster.data.templateId,
          bestMonster.rig.group.position.x,
          bestMonster.rig.group.position.z
        );
      }
    }
  }

  public spawnCombatEffects(effects: CombatEffectEvent[]) {
    for (const fx of effects) {
      const fxFloor = normalizeFloor(fx.floor);
      if (fxFloor !== this.selfFloor) continue;

      const fromGroundY = groundHeightAt(fx.fromX, fx.fromZ, fxFloor);
      const fromY = fromGroundY + 1.35;
      const toGroundY = groundHeightAt(fx.toX, fx.toZ, fxFloor);
      const toY = toGroundY + 1.45;
      const { isSelfSource, isSelfTarget } = this.getSelfRelation(fx);
      const aimYaw = Math.atan2(fx.toX - fx.fromX, fx.toZ - fx.fromZ);
      const travelDist = Math.hypot(fx.toX - fx.fromX, fx.toZ - fx.fromZ);

      if (fx.kind === 'projectile') {
        this.triggerAttackerSwing(fx);
        this.vfx.spawnCastGlowForFx(fx, fromGroundY);
        soundEngine.playSpellCast(fx, isSelfSource, isSelfTarget);
        if (this.vfx.isEnabled()) {
          this.vfx.launchProjectile(fx, fx.fromX, fromY, fx.fromZ, fx.toX, toY, fx.toZ, false);
        } else {
          // Even with VFX toggled off, damage floaters, hit anims, and impact sound still trigger immediately
          this.handleVfxImpact(fx, fx.toX, toY, fx.toZ, true);
        }
        continue;
      }

      if (fx.kind === 'aoe') {
        this.triggerAttackerSwing(fx);
        this.vfx.spawnCastGlowForFx(fx, fromGroundY);
        soundEngine.playSpellCast(fx, isSelfSource, isSelfTarget);

        if (travelDist > 1.6 && this.vfx.isEnabled()) {
          const look = resolveSpellVfxLook(fx.spellId, fx.element);
          this.vfx.spawnTelegraphRing(
            fx.toX,
            toGroundY,
            fx.toZ,
            look.primaryColor,
            fx.radius ?? look.shockwaveScale,
            0.24
          );
          this.vfx.launchProjectile(fx, fx.fromX, fromY, fx.fromZ, fx.toX, toGroundY + 0.9, fx.toZ, true);
        } else {
          this.handleVfxImpact(fx, fx.toX, toGroundY + 0.9, fx.toZ, false);
        }
        continue;
      }

      if (fx.kind === 'heal' || fx.kind === 'levelup' || fx.kind === 'skillup') {
        if (fx.kind === 'heal') {
          this.triggerAttackerSwing(fx);
          this.vfx.spawnCastGlowForFx(fx, fromGroundY);
        }
        this.vfx.spawnImpactBurst(fx, toGroundY, toY, aimYaw);
        soundEngine.playCombatEffect(fx, isSelfSource, isSelfTarget);
        this.pushFloatingCombatText(fx, toY);
        continue;
      }

      // Direct Hit (`fx.kind === 'hit'`)
      if (fx.spellId) {
        // AoE secondary target or spell direct hit: apply hit reaction + floater + lightweight burst without double-casting SFX
        const look = resolveSpellVfxLook(fx.spellId, fx.element);
        this.vfx.emitElementalBurst(
          fx.toX,
          toY,
          fx.toZ,
          fx.element,
          fx.isCrit ? 0xfacc15 : look.primaryColor,
          look.secondaryColor,
          fx.isCrit ? 10 : 6,
          fx.isCrit ? 4.2 : 3.0,
          fx.isCrit ? 1.25 : 0.85,
          aimYaw
        );
        this.applyTargetHitReaction(fx, isSelfSource, isSelfTarget);
        this.pushFloatingCombatText(fx, toY);
      } else {
        // Physical melee swing begins immediately, then impact VFX/SFX/hit-flash/damage number fire on the exact contact frame
        this.triggerAttackerSwing(fx);
        this.pendingMeleeImpacts.push({
          remainingS: this.manualGraphics.combatStyle === 'enhanced' ? 0.115 : 0.095,
          floor: fxFloor,
          fx,
          toY,
          toGroundY,
          aimYaw,
        });
      }
    }
  }

  private performTapRaycast(clientX: number, clientY: number, isRightClick: boolean) {
    if (this.showcaseActive) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    _rayMouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _rayMouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_rayMouse, this.camera);

    // 1. Check interactive entities first (layer 1) using reusable target list filtered to active floor
    this.raycaster.layers.set(1);
    const targets = this.rayTargets;
    targets.length = 0;
    for (const m of this.monsterRigs.values()) {
      if (m.data.state !== 'dead' && normalizeFloor(m.data.floor) === this.selfFloor && m.rig.group.visible) {
        targets.push(m.rig.hitProxy);
      }
    }
    for (const l of this.lootMeshes.values()) {
      if (normalizeFloor(l.data.floor) === this.selfFloor && l.group.visible) {
        targets.push(l.hitProxy);
      }
    }
    for (const p of this.playerRigs.values()) {
      if (p.data.id !== this.selfId && normalizeFloor(p.data.floor) === this.selfFloor && p.rig.group.visible) {
        targets.push(p.rig.hitProxy);
      }
    }
    for (const npc of this.world.npcHitProxies) {
      const npcFloor = NPC_FLOOR_BY_ID.get(npc.userData.entityId) ?? 0;
      if (npcFloor === this.selfFloor) {
        targets.push(npc);
      }
    }

    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length > 0) {
      const ud = hits[0].object.userData;
      if (ud.entityType && ud.entityId) {
        // Move/Place mode: first click/tap selects a movable ground item instead of picking it up
        if (this.movePlaceMode && ud.entityType === 'loot') {
          const entry = this.lootMeshes.get(String(ud.entityId));
          if (entry && !entry.data.isPlayerCorpse) {
            this.movePlaceSelectedBagId = entry.data.id;
            this.callbacks.onMovePlaceSelectChange?.(entry.data.id);
            this.setGroundDropHighlight({
              x: entry.data.x,
              z: entry.data.z,
              valid: true,
            });
            return;
          }
        }
        // If player is already auto-attacking or right-clicked, seamlessly continue/start attacking clicked entity
        const startAttack = isRightClick || (ud.entityType === 'monster' && this.autoAttackActive);
        this.callbacks.onSelectEntity(ud.entityType, ud.entityId, startAttack);
        return;
      }
    }

    // Move/Place mode: second click/tap on any ground tile repositions the selected item there
    if (this.movePlaceMode && this.movePlaceSelectedBagId) {
      const placement = this.raycastGroundTile(clientX, clientY, this.movePlaceSelectedBagId);
      if (placement) {
        if (placement.valid) {
          this.callbacks.onLootMove?.(this.movePlaceSelectedBagId, placement.x, placement.z);
          this.movePlaceSelectedBagId = null;
          this.callbacks.onMovePlaceSelectChange?.(null);
          this.setGroundDropHighlight(null);
        } else {
          this.setGroundDropHighlight(placement);
          if (placement.reason) {
            this.callbacks.onGroundDragNotice?.(placement.reason);
          }
        }
        return;
      }
    }

    // 2. No entity hit -> Click-to-Move on Ground Plane (layer 2)
    this.raycaster.layers.set(2);
    const groundHits = this.raycaster.intersectObject(this.world.groundPlane, false);
    this.raycaster.layers.set(1);
    if (groundHits.length > 0) {
      const pt = groundHits[0].point;
      const gx = THREE.MathUtils.clamp(pt.x, WORLD_MIN_X + 6, WORLD_MAX_X - 6);
      const gz = THREE.MathUtils.clamp(pt.z, WORLD_MIN_Z + 6, WORLD_MAX_Z - 6);
      this.startClickMovePrediction(gx, gz);
      this.moveMarkerTimer = 1.4;
      this.callbacks.onGroundClick(gx, gz);
    }
  }

  private canTerrainStepLocal(fromX: number, fromZ: number, toX: number, toZ: number): boolean {
    const fromCell = getTileAtWorld(fromX, fromZ, this.selfFloor);
    const toCell = getTileAtWorld(toX, toZ, this.selfFloor);
    if (!toCell.walkable) return false;
    if (fromCell.level !== toCell.level && fromCell.kind !== 'stairs' && toCell.kind !== 'stairs') {
      return false;
    }
    return true;
  }

  private canStepLocal(fromX: number, fromZ: number, toX: number, toZ: number): boolean {
    if (!this.canTerrainStepLocal(fromX, fromZ, toX, toZ)) return false;
    const blockers = this.collectLocalBlockers(this.selfFloor, 8);
    if (
      blockers.length > 0 &&
      !canStepPastEntities(
        fromX,
        fromZ,
        toX,
        toZ,
        PLAYER_COLLISION_RADIUS,
        this.selfFloor,
        blockers,
        this.selfId ?? undefined
      )
    ) {
      return false;
    }
    return true;
  }

  private resolveStepLocal(
    fromX: number,
    fromZ: number,
    toX: number,
    toZ: number
  ): { x: number; z: number; blocked: boolean } {
    const blockers = this.collectLocalBlockers(this.selfFloor, 8);
    return resolveSmoothPlayerStep(
      fromX,
      fromZ,
      toX,
      toZ,
      PLAYER_COLLISION_RADIUS,
      this.selfFloor,
      (fx, fz, tx, tz) => this.canTerrainStepLocal(fx, fz, tx, tz),
      blockers,
      this.selfId ?? undefined
    );
  }

  private onResize = () => {
    const w = Math.max(1, this.container.clientWidth || window.innerWidth || 1);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight || 1);
    this.camera.aspect = w / h;
    this.updateCameraFov();
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.applyQualityPixelRatio();
    if (this.composer) {
      this.composer.setSize(w, h);
      this.bloomPass?.resolution.set(
        Math.max(1, Math.floor(w * 0.5)),
        Math.max(1, Math.floor(h * 0.5))
      );
    }
    if (!this.contextLost && !this.paused) {
      this.renderActiveFrame();
    }
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    this.contextLossCount++;
    console.warn(`WebGL context lost (count: ${this.contextLossCount}); awaiting restoration.`);
  };

  private onContextRestored = () => {
    this.contextLost = false;
    this.glCaps = probeGlContextCapabilities(this.renderer.getContext(), {
      isMobileHint: this.isMobileDevice,
    });
    this.capableMobileGpu = this.isMobileDevice && isCapableMobileGpu(this.glCaps);
    this.resetFrameTimeBaseline(1200);
    this.applyQualityPixelRatio();
    this.forceShadowUpdate = !this.safeModeActive && this.renderer.shadowMap.enabled;
    this.renderActiveFrame();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') {
      return;
    }
    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onWindowBlur = () => {
    this.keys.clear();
    this.joyX = 0;
    this.joyY = 0;
  };

  private onTouchStart = (e: TouchEvent) => {
    this.clearGroundTouchTimer();
    if (e.touches.length === 1 && this.activeTouchId === null) {
      const t = e.touches[0];
      this.activeTouchId = t.identifier;
      this.dragStartX = t.clientX;
      this.dragStartY = t.clientY;
      this.lastDragX = t.clientX;
      this.lastDragY = t.clientY;
      this.dragMoved = false;
      this.pendingGroundDrag = null;

      if (!this.showcaseActive && this.callbacks.onGroundDragStart) {
        const hitBag = this.pickLootBagAtPoint(t.clientX, t.clientY);
        if (hitBag && hitBag.itemId) {
          this.pendingGroundDrag = {
            bagId: hitBag.bagId,
            itemId: hitBag.itemId,
            qty: hitBag.qty,
            startX: t.clientX,
            startY: t.clientY,
            started: false,
          };
          this.groundTouchDragTimer = window.setTimeout(() => {
            this.groundTouchDragTimer = null;
            const pending = this.pendingGroundDrag;
            if (!pending || pending.started) return;
            pending.started = true;
            this.dragMoved = true;
            this.callbacks.onGroundDragStart?.({
              bagId: pending.bagId,
              itemId: pending.itemId,
              qty: pending.qty,
              clientX: pending.startX,
              clientY: pending.startY,
              isTouch: true,
            });
            const tile = this.raycastGroundTile(pending.startX, pending.startY, pending.bagId);
            this.setGroundDropHighlight(tile);
          }, 240);
        }
      }
    } else if (e.touches.length >= 2) {
      // Pinch zoom and multi-finger camera gestures are disabled
      this.dragMoved = true;
      this.pendingGroundDrag = null;
    }
  };

  private onTouchMove = (e: TouchEvent) => {
    if (e.touches.length >= 2) {
      this.clearGroundTouchTimer();
      return;
    }
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.activeTouchId) {
        const dx = t.clientX - this.lastDragX;
        const movedDist = Math.hypot(t.clientX - this.dragStartX, t.clientY - this.dragStartY);
        if (this.pendingGroundDrag?.started) {
          this.callbacks.onGroundDragMove?.(t.clientX, t.clientY);
          this.lastDragX = t.clientX;
          this.lastDragY = t.clientY;
          return;
        }
        if (movedDist > 10) {
          this.dragMoved = true;
          this.clearGroundTouchTimer();
          this.pendingGroundDrag = null;
        }
        if (this.dragMoved && this.showcaseActive) {
          this.showcaseAngle -= dx * 0.008;
        }
        this.lastDragX = t.clientX;
        this.lastDragY = t.clientY;
      }
    }
  };

  private onTouchEnd = (e: TouchEvent) => {
    this.clearGroundTouchTimer();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.activeTouchId) {
        if (this.pendingGroundDrag?.started) {
          this.callbacks.onGroundDragEnd?.(t.clientX, t.clientY);
          this.setGroundDropHighlight(null);
          this.pendingGroundDrag = null;
        } else {
          this.pendingGroundDrag = null;
          if (!this.dragMoved) {
            this.performTapRaycast(t.clientX, t.clientY, false);
          }
        }
        this.activeTouchId = null;
      }
    }
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onMouseDown = (e: MouseEvent) => {
    if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;
    this.mouseDownButton = e.button;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
    this.lastDragX = e.clientX;
    this.lastDragY = e.clientY;
    this.dragMoved = false;
    this.pendingGroundDrag = null;

    if (e.button === 0 && !this.showcaseActive && this.callbacks.onGroundDragStart) {
      const hitBag = this.pickLootBagAtPoint(e.clientX, e.clientY);
      if (hitBag && hitBag.itemId) {
        this.pendingGroundDrag = {
          bagId: hitBag.bagId,
          itemId: hitBag.itemId,
          qty: hitBag.qty,
          startX: e.clientX,
          startY: e.clientY,
          started: false,
        };
      }
    }
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.mouseDownButton !== null) {
      const dx = e.clientX - this.lastDragX;
      const movedDist = Math.hypot(e.clientX - this.dragStartX, e.clientY - this.dragStartY);
      if (this.pendingGroundDrag) {
        if (!this.pendingGroundDrag.started && movedDist > 8) {
          this.pendingGroundDrag.started = true;
          this.dragMoved = true;
          this.callbacks.onGroundDragStart?.({
            bagId: this.pendingGroundDrag.bagId,
            itemId: this.pendingGroundDrag.itemId,
            qty: this.pendingGroundDrag.qty,
            clientX: e.clientX,
            clientY: e.clientY,
            isTouch: false,
          });
        }
        if (this.pendingGroundDrag.started) {
          this.callbacks.onGroundDragMove?.(e.clientX, e.clientY);
          this.lastDragX = e.clientX;
          this.lastDragY = e.clientY;
          return;
        }
      }
      if (movedDist > 8) {
        this.dragMoved = true;
      }
      if (this.dragMoved && this.showcaseActive) {
        this.showcaseAngle -= dx * 0.008;
      }
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      return;
    }

    // Live tile highlight while an item is selected in Move/Place mode
    if (this.movePlaceMode && this.movePlaceSelectedBagId && !this.showcaseActive) {
      const tile = this.raycastGroundTile(e.clientX, e.clientY, this.movePlaceSelectedBagId);
      this.setGroundDropHighlight(tile);
      this.renderer.domElement.style.cursor = tile?.valid ? 'copy' : 'not-allowed';
      return;
    }

    // Lightweight throttled hover detection for nameplates & interactive ground items
    if (this.showcaseActive || this.nameplateSettings.mode === 'off') {
      this.hoveredEntityId = null;
      this.renderer.domElement.style.cursor = '';
      return;
    }
    const now = performance.now();
    if (now - this.lastHoverCastAt < 65) return;
    this.lastHoverCastAt = now;
    this.hoveredEntityId = this.pickHoveredEntityId(e.clientX, e.clientY);
    this.renderer.domElement.style.cursor = this.hoveredEntityId ? 'pointer' : '';
  };

  private onMouseLeave = () => {
    this.hoveredEntityId = null;
    this.renderer.domElement.style.cursor = '';
  };

  private pickHoveredEntityId(clientX: number, clientY: number): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom ||
      rect.width <= 0 ||
      rect.height <= 0
    ) {
      return null;
    }
    _rayMouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _rayMouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_rayMouse, this.camera);
    this.raycaster.layers.set(1);
    const targets = this.rayTargets;
    targets.length = 0;
    for (const m of this.monsterRigs.values()) {
      if (m.data.state !== 'dead' && normalizeFloor(m.data.floor) === this.selfFloor && m.rig.group.visible) {
        targets.push(m.rig.hitProxy);
      }
    }
    for (const l of this.lootMeshes.values()) {
      if (normalizeFloor(l.data.floor) === this.selfFloor && l.group.visible) {
        targets.push(l.hitProxy);
      }
    }
    for (const p of this.playerRigs.values()) {
      if (p.data.id !== this.selfId && normalizeFloor(p.data.floor) === this.selfFloor && p.rig.group.visible) {
        targets.push(p.rig.hitProxy);
      }
    }
    for (const npc of this.world.npcHitProxies) {
      const npcFloor = NPC_FLOOR_BY_ID.get(npc.userData.entityId) ?? 0;
      if (npcFloor === this.selfFloor) {
        targets.push(npc);
      }
    }
    if (targets.length === 0) return null;
    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length > 0 && hits[0].object.userData?.entityId) {
      return String(hits[0].object.userData.entityId);
    }
    return null;
  }

  private onMouseUp = (e: MouseEvent) => {
    if (this.mouseDownButton === null) return;
    const btn = this.mouseDownButton;
    this.mouseDownButton = null;
    if (this.pendingGroundDrag?.started) {
      this.callbacks.onGroundDragEnd?.(e.clientX, e.clientY);
      this.setGroundDropHighlight(null);
      this.pendingGroundDrag = null;
      return;
    }
    this.pendingGroundDrag = null;
    if (!this.dragMoved && (btn === 0 || btn === 2)) {
      this.performTapRaycast(e.clientX, e.clientY, btn === 2);
    }
  };

  private onVisibilityChange = () => {
    if (this.disposed) return;
    if (document.visibilityState === 'hidden') {
      this.setPaused(true);
    } else {
      this.lastRenderTickAt = 0;
      this.setPaused(false);
      if (!this.disposed && !this.paused && !this.frameId) {
        this.frameId = requestAnimationFrame(this.tick);
      }
    }
  };

  private bindEvents() {
    const dom = this.renderer.domElement;
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    dom.addEventListener('webglcontextlost', this.onContextLost);
    dom.addEventListener('webglcontextrestored', this.onContextRestored);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    dom.addEventListener('contextmenu', this.onContextMenu);
    dom.addEventListener('touchstart', this.onTouchStart, { passive: true });
    dom.addEventListener('touchmove', this.onTouchMove, { passive: true });
    dom.addEventListener('touchend', this.onTouchEnd, { passive: true });
    dom.addEventListener('mousedown', this.onMouseDown);
    dom.addEventListener('mouseleave', this.onMouseLeave);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
  }

  /**
   * Blended 6-state animation engine:
   * Idle -> Walk -> Run + Attack + Hit Reaction + Death collapse
   */
  private animateRig(
    rig: AnimatedActorRig,
    moving: boolean,
    speed: number,
    isDead: boolean,
    time: number,
    dt: number,
    hitFlashColor: [number, number, number] = [0.65, 0.06, 0.04],
    hpRatio = 1,
    wetnessTarget = 0,
    armorTier: ArmorAudioTier = 'cloth'
  ) {
    const blendDamp = 1 - Math.exp(-12 * dt);

    if (rig.mixer && dt > 0) {
      rig.mixer.update(dt);
    }

    // 0. Smooth Spawn / Emerge Blend + Per-Instance Damage/Grime/Wetness Uniform Update (zero alloc)
    if (rig.spawnAnim && rig.spawnAnim > 0) {
      rig.spawnAnim = Math.max(0, rig.spawnAnim - dt * 2.8);
    }
    if (rig.damageWeatherUniform) {
      const dw = rig.damageWeatherUniform.value;
      const targetBlood = isDead
        ? 0.9
        : Math.min(1, Math.max(0, (1 - hpRatio) * 0.85 + rig.hitAnim * 0.45));
      const targetGrime = Math.min(0.8, 0.14 + (1 - hpRatio) * 0.35);
      dw.x += (targetBlood - dw.x) * Math.min(1, dt * 8);
      dw.y += (targetGrime - dw.y) * Math.min(1, dt * 3);
      dw.z += (wetnessTarget - dw.z) * Math.min(1, dt * 4);
    }

    // 1. Hit reaction decay + crisp white peak flash -> damage-type tint + squash & stretch
    if (rig.hitAnim > 0) {
      if (dt > 0) {
        rig.hitAnim = Math.max(0, rig.hitAnim - dt * 4.5);
      }
      const isCritRgb = hitFlashColor[0] > 0.9 && hitFlashColor[1] > 0.65 && hitFlashColor[2] < 0.35;
      const [fr, fg, fb] = computeHitFlashRgb(
        hitFlashColor,
        rig.hitAnim,
        isCritRgb,
        this.manualGraphics.combatStyle
      );
      for (let i = 0; i < rig.hitMaterials.length; i++) {
        const m = rig.hitMaterials[i];
        if (rig.hitAnim > 0.02) {
          m.emissive.setRGB(fr, fg, fb);
        } else {
          m.emissive.setRGB(0, 0, 0);
        }
      }
      if (!isDead) {
        const sq = computeSquashStretch(rig.hitAnim, isCritRgb ? 1.25 : 1.0, this.manualGraphics.combatStyle);
        rig.body.scale.set(
          rig.baseScale * sq.scaleX,
          rig.baseScale * sq.scaleY,
          rig.baseScale * sq.scaleZ
        );
      }
    } else if (!isDead && rig.body.scale.x !== rig.baseScale) {
      rig.body.scale.setScalar(rig.baseScale);
    }

    // 2. Death Collapse state (per-species distinctive death choreography)
    if (isDead) {
      rig.deathAnim = Math.min(1, rig.deathAnim + dt * 2.2);
      const ease = 1 - Math.pow(1 - rig.deathAnim, 3);
      const sp = rig.speciesAnim;
      if (sp === 'spider') {
        // Flip & curl legs inward onto carapace back
        rig.body.rotation.z = ease * 2.85;
        rig.body.rotation.x = -ease * 0.25;
        rig.body.position.y = ease * 0.12;
        if (rig.leftLeg) rig.leftLeg.rotation.z += (-0.75 * ease - rig.leftLeg.rotation.z) * blendDamp;
        if (rig.rightLeg) rig.rightLeg.rotation.z += (0.75 * ease - rig.rightLeg.rotation.z) * blendDamp;
        if (rig.leftArm) rig.leftArm.rotation.x += (0.8 * ease - rig.leftArm.rotation.x) * blendDamp;
        if (rig.rightArm) rig.rightArm.rotation.x += (0.8 * ease - rig.rightArm.rotation.x) * blendDamp;
      } else if (sp === 'rat') {
        // Roll abruptly sideways with tail going slack
        rig.body.rotation.z = ease * 1.42;
        rig.body.rotation.x = -ease * 0.35;
        rig.body.position.y = -ease * 0.24;
        if (rig.head) rig.head.rotation.x += (0.35 * ease - rig.head.rotation.x) * blendDamp;
        if (rig.tail) rig.tail.rotation.y += (0.45 * ease - rig.tail.rotation.y) * blendDamp;
      } else if (sp === 'wolf') {
        // Collapse sideways onto ribs with tucked tail
        rig.body.rotation.z = -ease * 1.48;
        rig.body.rotation.x = -ease * 0.18;
        rig.body.position.y = -ease * 0.34;
        if (rig.tail) rig.tail.rotation.x += (-0.42 * ease - rig.tail.rotation.x) * blendDamp;
      } else if (sp === 'skeleton') {
        // Scatter into a collapsed bone pile
        rig.body.rotation.x = -ease * 1.48;
        rig.body.position.y = -ease * 0.68;
        if (rig.leftLeg) rig.leftLeg.rotation.z += (0.55 * ease - rig.leftLeg.rotation.z) * blendDamp;
        if (rig.rightLeg) rig.rightLeg.rotation.z += (-0.55 * ease - rig.rightLeg.rotation.z) * blendDamp;
        if (rig.leftArm) rig.leftArm.rotation.z += (1.05 * ease - rig.leftArm.rotation.z) * blendDamp;
        if (rig.rightArm) rig.rightArm.rotation.z += (-1.05 * ease - rig.rightArm.rotation.z) * blendDamp;
      } else if (sp === 'mummy') {
        // Stiffly topple straight backward like a wrapped tomb statue
        rig.body.rotation.x = ease * 1.46;
        rig.body.rotation.z = ease * 0.12;
        rig.body.position.y = -ease * 0.36;
        if (rig.leftArm) rig.leftArm.rotation.x += (-0.35 * ease - rig.leftArm.rotation.x) * blendDamp;
        if (rig.rightArm) rig.rightArm.rotation.x += (-0.25 * ease - rig.rightArm.rotation.x) * blendDamp;
      } else if (sp === 'demon') {
        // Drop to knees, fold wings inward, slam chest-first
        rig.body.rotation.x = -ease * 1.38;
        rig.body.position.y = -ease * 0.48;
        if (rig.wings) {
          rig.wings[0].rotation.z += (-1.15 * ease - rig.wings[0].rotation.z) * blendDamp;
          rig.wings[1].rotation.z += (1.15 * ease - rig.wings[1].rotation.z) * blendDamp;
        }
        if (rig.leftArm) rig.leftArm.rotation.x += (-0.9 * ease - rig.leftArm.rotation.x) * blendDamp;
        if (rig.rightArm) rig.rightArm.rotation.x += (-0.5 * ease - rig.rightArm.rotation.x) * blendDamp;
      } else if (sp === 'orc') {
        // Stagger back briefly before face-planting forward
        const orcPitch = ease < 0.32 ? (ease / 0.32) * 0.28 : 0.28 - ((ease - 0.32) / 0.68) * 1.72;
        rig.body.rotation.x = orcPitch;
        rig.body.rotation.z = ease * 0.34;
        rig.body.position.y = -Math.max(0, ease - 0.2) * 0.52;
        if (rig.leftArm) rig.leftArm.rotation.z += (0.55 * ease - rig.leftArm.rotation.z) * blendDamp;
        if (rig.rightArm) rig.rightArm.rotation.x += (-0.85 * ease - rig.rightArm.rotation.x) * blendDamp;
      } else if (sp === 'troll' || sp === 'giant') {
        // Heavy timber collapse onto belly
        rig.body.rotation.x = -ease * 1.44;
        rig.body.position.y = -ease * (sp === 'giant' ? 0.58 : 0.5);
        if (rig.leftArm) rig.leftArm.rotation.x += (-0.95 * ease - rig.leftArm.rotation.x) * blendDamp;
        if (rig.rightArm) rig.rightArm.rotation.x += (-0.95 * ease - rig.rightArm.rotation.x) * blendDamp;
      } else if (sp === 'crab' || sp === 'beetle' || sp === 'scorpion') {
        // Flipped armored carapace death with curled legs & slack tail/pincers
        rig.body.rotation.z = ease * (sp === 'scorpion' ? 2.45 : 2.95);
        rig.body.rotation.x = -ease * 0.22;
        rig.body.position.y = ease * 0.14;
        if (rig.leftLeg) rig.leftLeg.rotation.z += (-0.65 * ease - rig.leftLeg.rotation.z) * blendDamp;
        if (rig.rightLeg) rig.rightLeg.rotation.z += (0.65 * ease - rig.rightLeg.rotation.z) * blendDamp;
        if (rig.tail && sp === 'scorpion') rig.tail.rotation.x += (-0.85 * ease - rig.tail.rotation.x) * blendDamp;
      } else if (sp === 'worm' || sp === 'slime') {
        // Deflate flat into the mud/sand
        rig.body.scale.set(
          rig.baseScale * (1 + ease * 0.42),
          rig.baseScale * Math.max(0.22, 1 - ease * 0.78),
          rig.baseScale * (1 + ease * 0.42)
        );
        rig.body.position.y = -ease * 0.18;
      } else if (sp === 'dragon' || sp === 'sphinx') {
        // Winged beast crashes onto side with splayed neck & wings
        rig.body.rotation.z = ease * 1.48;
        rig.body.rotation.x = -ease * 0.18;
        rig.body.position.y = -ease * 0.42;
        if (rig.wings) {
          rig.wings[0].rotation.z += (-0.85 * ease - rig.wings[0].rotation.z) * blendDamp;
          rig.wings[1].rotation.z += (0.85 * ease - rig.wings[1].rotation.z) * blendDamp;
        }
        if (rig.head) rig.head.rotation.x += (0.35 * ease - rig.head.rotation.x) * blendDamp;
      } else if (sp === 'kraken') {
        // Mantle sinks flat while tentacles sprawl outward
        rig.body.position.y = -ease * 0.65;
        rig.body.rotation.x = ease * 0.55;
        if (rig.leftArm) rig.leftArm.rotation.z += (-0.85 * ease - rig.leftArm.rotation.z) * blendDamp;
        if (rig.rightArm) rig.rightArm.rotation.z += (0.85 * ease - rig.rightArm.rotation.z) * blendDamp;
      } else if (sp === 'wraith' || sp === 'caster' || sp === 'pharaoh') {
        // Arcane collapse down into robes/shroud
        rig.body.rotation.x = ease * 1.38;
        rig.body.rotation.z = ease * 0.24;
        rig.body.position.y = -ease * 0.52;
        if (rig.leftArm) rig.leftArm.rotation.x += (-0.55 * ease - rig.leftArm.rotation.x) * blendDamp;
        if (rig.rightArm) rig.rightArm.rotation.x += (-0.65 * ease - rig.rightArm.rotation.x) * blendDamp;
      } else if (sp === 'golem' || sp === 'minotaur') {
        // Shattering / horn-first forward slam
        rig.body.rotation.x = -ease * 1.48;
        rig.body.rotation.z = -ease * 0.16;
        rig.body.position.y = -ease * 0.52;
        if (rig.leftArm) rig.leftArm.rotation.z += (0.72 * ease - rig.leftArm.rotation.z) * blendDamp;
        if (rig.rightArm) rig.rightArm.rotation.z += (-0.72 * ease - rig.rightArm.rotation.z) * blendDamp;
      } else {
        rig.body.rotation.x = -ease * 1.42;
        rig.body.rotation.z = ease * 0.25;
        rig.body.position.y = -ease * 0.42;
        if (rig.leftLeg) rig.leftLeg.rotation.x += (-0.35 * ease - rig.leftLeg.rotation.x) * blendDamp;
        if (rig.rightLeg) rig.rightLeg.rotation.x += (-0.25 * ease - rig.rightLeg.rotation.x) * blendDamp;
        if (rig.leftKnee) rig.leftKnee.rotation.x += (0.55 * ease - rig.leftKnee.rotation.x) * blendDamp;
        if (rig.rightKnee) rig.rightKnee.rotation.x += (0.42 * ease - rig.rightKnee.rotation.x) * blendDamp;
        if (rig.leftArm) rig.leftArm.rotation.x += (-0.8 * ease - rig.leftArm.rotation.x) * blendDamp;
        if (rig.rightArm) rig.rightArm.rotation.x += (-0.6 * ease - rig.rightArm.rotation.x) * blendDamp;
      }
      return;
    }

    if (rig.deathAnim > 0) {
      rig.deathAnim = Math.max(0, rig.deathAnim - dt * 4.0);
    }
    if (Math.abs(rig.body.rotation.x) > 0.0005 || Math.abs(rig.body.rotation.z) > 0.0005) {
      rig.body.rotation.x *= 1 - blendDamp;
      rig.body.rotation.z *= 1 - blendDamp;
    }

    // 3. Attack swing decay
    if (rig.attackAnim > 0) {
      rig.attackAnim = Math.max(0, rig.attackAnim - dt * 3.4);
    }

    // 4. Smooth Idle <-> Walk <-> Run blending (velocity-locked stride to eliminate foot sliding)
    const motion = rig.motionType ?? (rig.isQuadruped ? 'quadruped' : 'default');
    const isQuad = motion === 'quadruped';
    const isArachnid = motion === 'arachnid';
    const isHover = motion === 'hover';
    const isSlime = motion === 'slime';
    const isDragon = motion === 'dragon';
    const isKraken = motion === 'kraken';

    const targetMove = moving ? 1 : 0;
    const targetRun = moving && speed > 5.8 ? Math.min(1, (speed - 5.2) / 3.2) : 0;
    rig.moveBlend += (targetMove - rig.moveBlend) * blendDamp;
    rig.runBlend += (targetRun - rig.runBlend) * (1 - Math.exp(-8 * dt));

    const effectiveSpeed = speed > 0.35 ? speed : isArachnid ? 5.6 : isQuad ? 5.2 : 4.2;
    const strideFreqScale = isArachnid ? 2.1 : isQuad ? 1.85 : 1.48;
    if (rig.moveBlend > 0.02) {
      rig.animPhase += dt * effectiveSpeed * strideFreqScale * (0.45 + 0.55 * rig.moveBlend);
    }

    const strideAmp = (isQuad ? 0.56 + rig.runBlend * 0.28 : isArachnid ? 0.34 + rig.runBlend * 0.16 : isHover ? 0.14 : 0.44 + rig.runBlend * 0.32) * rig.moveBlend;
    const stride = Math.sin(rig.animPhase) * strideAmp;
    const breath = Math.sin(time * (isQuad || isArachnid ? 3.8 : 2.3)) * (1 - rig.moveBlend * 0.6);
    const hitRecoil = rig.hitAnim > 0 ? Math.sin(rig.hitAnim * Math.PI) : 0;
    const atkVariant = rig.attackVariant ?? 0;

    // Two-bone legs + knee/elbow/hock flexion (quadrupeds map front wrists to knees & hind hocks to elbows)
    if (rig.leftLeg) {
      const lTargetX = isArachnid ? Math.sin(rig.animPhase) * strideAmp : stride;
      rig.leftLeg.rotation.x += (lTargetX - rig.leftLeg.rotation.x) * blendDamp;
      if (isArachnid) {
        const lTargetZ = Math.cos(rig.animPhase) * 0.14 * rig.moveBlend;
        rig.leftLeg.rotation.z += (lTargetZ - rig.leftLeg.rotation.z) * blendDamp;
      }
    }
    if (rig.rightLeg) {
      const rightTarget = isQuad
        ? Math.sin(rig.animPhase + 0.85) * strideAmp
        : isArachnid
        ? Math.sin(rig.animPhase + Math.PI) * strideAmp
        : rig.speciesAnim === 'mummy'
        ? -Math.sin(rig.animPhase + 0.45) * strideAmp * 0.58
        : -stride;
      rig.rightLeg.rotation.x += (rightTarget - rig.rightLeg.rotation.x) * blendDamp;
      if (isArachnid) {
        const rTargetZ = -Math.cos(rig.animPhase + Math.PI) * 0.14 * rig.moveBlend;
        rig.rightLeg.rotation.z += (rTargetZ - rig.rightLeg.rotation.z) * blendDamp;
      }
    }
    if (rig.leftKnee) {
      const lKneeTarget = isQuad
        ? rig.moveBlend * Math.max(0, -Math.cos(rig.animPhase)) * 0.48
        : rig.moveBlend * Math.max(0, -Math.cos(rig.animPhase)) * (0.65 + rig.runBlend * 0.35);
      rig.leftKnee.rotation.x += (lKneeTarget - rig.leftKnee.rotation.x) * blendDamp;
    }
    if (rig.rightKnee) {
      const rKneeTarget = isQuad
        ? rig.moveBlend * Math.max(0, -Math.cos(rig.animPhase + 0.85)) * 0.48
        : rig.moveBlend * Math.max(0, Math.cos(rig.animPhase)) * (0.65 + rig.runBlend * 0.35);
      rig.rightKnee.rotation.x += (rKneeTarget - rig.rightKnee.rotation.x) * blendDamp;
    }

    // Torso lean & archetype/species squash/stretch/sway + crisp wind-up/snap/follow-through swing curve
    const sp = rig.speciesAnim;
    const atkSin = rig.attackAnim > 0 ? Math.sin(rig.attackAnim * Math.PI) : 0;
    const atkSlash =
      rig.attackAnim > 0
        ? this.manualGraphics.combatStyle === 'enhanced'
          ? computeSwingArcCurve(rig.attackAnim)
          : Math.sin((1 - rig.attackAnim) * Math.PI * 1.15)
        : 0;
    if (rig.torso) {
      let targetTorsoX = isQuad
        ? Math.sin(rig.animPhase) * 0.1 * rig.moveBlend - hitRecoil * 0.18 + atkSin * (atkVariant === 1 ? 0.14 : 0.24)
        : isArachnid
        ? Math.sin(rig.animPhase * 2) * 0.05 * rig.moveBlend - hitRecoil * 0.14 + atkSin * 0.28
        : isHover
        ? -0.06 + rig.moveBlend * 0.16 - hitRecoil * 0.16 + atkSin * 0.18
        : isSlime
        ? rig.moveBlend * 0.18 - hitRecoil * 0.24 + atkSin * 0.32
        : rig.runBlend * 0.15 + rig.moveBlend * 0.04 - hitRecoil * 0.22 + (rig.vocation ? atkSin * 0.11 : atkSin * (atkVariant === 1 ? 0.14 : 0.26));
      let targetTorsoY = isQuad
        ? Math.cos(rig.animPhase) * 0.08 * rig.moveBlend + (atkVariant === 1 ? atkSin * 0.28 : 0)
        : isHover
        ? Math.sin(time * 1.6) * 0.08
        : isKraken
        ? Math.sin(time * 2.1) * 0.14
        : rig.vocation === 'knight'
        ? (0.5 - rig.attackAnim) * atkSin * (atkVariant === 1 ? -0.58 : 0.52)
        : rig.vocation === 'paladin'
        ? -atkSin * 0.38
        : Math.sin(rig.animPhase) * 0.06 * rig.moveBlend + (rig.attackAnim > 0 ? (atkVariant === 1 ? -0.42 : 0.16) * atkSin : 0);
      let targetTorsoZ = 0;

      if (sp === 'spider' || sp === 'beetle') {
        // Threatening rear-up windup before slam during attack + stalking weave
        const rearBack = rig.attackAnim > 0.52 ? -Math.sin(((rig.attackAnim - 0.52) / 0.48) * Math.PI) * 0.46 : atkSlash * 0.34;
        targetTorsoX = Math.sin(rig.animPhase * 2) * 0.07 * rig.moveBlend - hitRecoil * 0.16 + rearBack;
        targetTorsoZ = Math.cos(rig.animPhase) * 0.08 * rig.moveBlend;
      } else if (sp === 'crab') {
        // Side-to-side armored scuttle roll + idle breathing sway + snap telegraph lunge
        const crabTelegraph =
          rig.attackAnim > 0.56
            ? -Math.sin(((rig.attackAnim - 0.56) / 0.44) * Math.PI) * 0.22
            : atkSlash * 0.34;
        targetTorsoZ =
          Math.sin(rig.animPhase) * 0.16 * rig.moveBlend +
          Math.sin(time * 1.9) * 0.032 * (1 - rig.moveBlend * 0.65);
        targetTorsoX = -0.06 + crabTelegraph - hitRecoil * 0.14;
      } else if (sp === 'scorpion') {
        // Low coiled desert ambush stance with lunge forward
        targetTorsoX = -0.04 + rig.moveBlend * 0.08 + atkSin * 0.32 - hitRecoil * 0.16;
        targetTorsoZ = Math.sin(rig.animPhase) * 0.09 * rig.moveBlend;
      } else if (sp === 'worm') {
        // Serpentine burrowing weave
        targetTorsoY = Math.sin(time * 3.8 + rig.animPhase * 1.4) * (0.14 + rig.moveBlend * 0.22);
        targetTorsoX = Math.cos(time * 3.8 + rig.animPhase * 1.4) * 0.12 * rig.moveBlend + atkSin * 0.42 - hitRecoil * 0.18;
      } else if (sp === 'troll' || sp === 'giant') {
        // Heavy weight shift idle & lumbering ground-shaking roll on walk
        targetTorsoZ = Math.sin(time * 1.35) * 0.065 * (1 - rig.moveBlend * 0.4) + Math.cos(rig.animPhase) * 0.12 * rig.moveBlend;
        targetTorsoX = (sp === 'giant' ? 0.04 : 0.08) + rig.moveBlend * 0.12 - hitRecoil * 0.14 + atkSlash * 0.38;
      } else if (sp === 'golem') {
        // Rigid heavy piston-like stone rotation
        targetTorsoZ = Math.cos(rig.animPhase) * 0.075 * rig.moveBlend;
        targetTorsoY = Math.sin(rig.animPhase) * 0.12 * rig.moveBlend + (rig.attackAnim > 0 ? atkSin * 0.45 : 0);
      } else if (sp === 'minotaur') {
        // Bull-headed lowering charge lean
        targetTorsoX = 0.08 + rig.moveBlend * 0.2 + atkSin * 0.46 - hitRecoil * 0.14;
        targetTorsoZ = Math.cos(rig.animPhase) * 0.08 * rig.moveBlend;
      } else if (sp === 'goblin' || sp === 'lizard') {
        // Crouched darting scavenger hunch
        targetTorsoX = 0.16 + rig.moveBlend * 0.14 + atkSlash * 0.32 - hitRecoil * 0.18;
        targetTorsoY = Math.sin(rig.animPhase) * 0.14 * rig.moveBlend;
      } else if (sp === 'caster' || sp === 'pharaoh' || sp === 'wraith') {
        // Regally upright spellcasting poise with subtle surge on attack
        targetTorsoX = -0.04 + rig.moveBlend * 0.1 + atkSin * 0.22 - hitRecoil * 0.14;
        targetTorsoZ = Math.sin(time * 1.8) * 0.045;
      } else if (sp === 'orc') {
        // Heavy rolling battle swagger + torso cleave twist
        targetTorsoZ = Math.cos(rig.animPhase) * 0.085 * rig.moveBlend;
        targetTorsoY = Math.sin(rig.animPhase) * 0.09 * rig.moveBlend + (rig.attackAnim > 0 ? (0.45 - rig.attackAnim) * atkSin * -0.75 : 0);
      } else if (sp === 'mummy') {
        // Asymmetric limping tomb shamble sway
        targetTorsoZ = 0.1 * rig.moveBlend + Math.sin(rig.animPhase) * 0.085 * rig.moveBlend + Math.sin(time * 1.5) * 0.045;
        targetTorsoX = 0.09 + rig.moveBlend * 0.14 - hitRecoil * 0.14 + atkSin * 0.28;
      } else if (sp === 'demon') {
        // Upright menacing hover lean & diving cleave pitch
        targetTorsoX = -0.05 + rig.moveBlend * 0.14 - hitRecoil * 0.14 + atkSlash * 0.36;
      }

      rig.torso.rotation.x += (targetTorsoX - rig.torso.rotation.x) * blendDamp;
      rig.torso.rotation.y += (targetTorsoY - rig.torso.rotation.y) * blendDamp;
      rig.torso.rotation.z += (targetTorsoZ - rig.torso.rotation.z) * blendDamp;

      if (isSlime) {
        const pulse = Math.sin(time * 4.2 + rig.animPhase * 1.35);
        const sqY = 1 + pulse * (0.09 + rig.moveBlend * 0.12) + atkSin * 0.22 - hitRecoil * 0.14;
        const sqXZ = 1 / Math.sqrt(Math.max(0.65, sqY));
        rig.torso.scale.set(sqXZ, sqY, sqXZ);
      } else if (isKraken) {
        const mantlePulse = Math.sin(time * 2.8);
        rig.torso.scale.set(1 + mantlePulse * 0.045, 1 - mantlePulse * 0.04, 1 + mantlePulse * 0.045);
      } else if (sp === 'spider' || sp === 'beetle') {
        const abdPulse = Math.sin(time * 4.6) * 0.04;
        rig.torso.scale.set(1 + abdPulse, 1 - abdPulse * 0.5, 1 + abdPulse);
      } else if (sp === 'crab') {
        const shellPulse = Math.sin(time * 2.8) * 0.028;
        rig.torso.scale.set(1 + shellPulse * 0.85, 1 - shellPulse * 0.45, 1 + shellPulse);
      } else if (!rig.vocation) {
        const bAmp = isQuad ? 0.028 : 0.022;
        const atkSquash =
          this.manualGraphics.combatStyle === 'enhanced' && rig.attackAnim > 0
            ? rig.attackAnim > 0.62
              ? 0.065 * Math.sin(((rig.attackAnim - 0.62) / 0.38) * Math.PI)
              : -0.075 * Math.sin((rig.attackAnim / 0.62) * Math.PI)
            : 0;
        const sy = Math.max(0.84, Math.min(1.16, 1 + breath * bAmp + atkSquash));
        const sxz = 1 / Math.sqrt(sy);
        rig.torso.scale.set(
          sxz * (1 + breath * bAmp * 0.25),
          sy,
          sxz * (1 + breath * bAmp * 0.32)
        );
      } else {
        rig.torso.scale.y = 1 + breath * (isQuad ? 0.025 : 0.018);
      }
    }

    // Head subtle alive motion + species-distinct idle/attack behaviors
    if (rig.head) {
      const idleFactor = 1 - rig.moveBlend;
      let targetHeadX = -hitRecoil * 0.18 + breath * 0.018;
      let targetHeadY = Math.sin(time * 1.1) * 0.055 * idleFactor;
      let targetHeadZ = 0;

      if (sp === 'rat' || sp === 'goblin') {
        // Rapid twitchy nose-sniffing / cunning darts when idle, biting snap on attack
        targetHeadX = (Math.sin(time * 11.5) * 0.065 + Math.sin(time * 2.7) * 0.09) * idleFactor - rig.moveBlend * 0.12 + atkSin * 0.34 - hitRecoil * 0.15;
        targetHeadY = Math.sin(time * 2.4) * 0.24 * idleFactor + Math.sin(time * 7.8) * 0.07 * idleFactor;
      } else if (sp === 'wolf' || sp === 'lizard') {
        // Alert prowling scan idle + ferocious tear-shake during bite attack
        targetHeadX = -rig.moveBlend * 0.14 + Math.sin(time * 2.1) * 0.05 * idleFactor + atkSin * 0.28 - hitRecoil * 0.15;
        targetHeadY = Math.sin(time * 1.8) * 0.26 * idleFactor;
        targetHeadZ = rig.attackAnim > 0 ? Math.sin(rig.attackAnim * Math.PI * 3) * 0.32 : 0;
      } else if (sp === 'skeleton') {
        // Jerky uncanny mechanical skull ticks when idle
        const tick = Math.round(Math.sin(time * 2.2) * 2) * 0.12 * idleFactor;
        targetHeadY = tick;
        targetHeadZ = Math.round(Math.cos(time * 1.7) * 1.5) * 0.05 * idleFactor;
      } else if (sp === 'spider' || sp === 'crab' || sp === 'beetle' || sp === 'scorpion') {
        targetHeadX = Math.sin(time * 6.5) * 0.08 * idleFactor + atkSin * 0.38;
        targetHeadY = Math.cos(time * 3.1) * 0.14 * idleFactor;
      } else if (sp === 'minotaur') {
        // Bull snort head nod idle + lowered gore thrust on attack
        targetHeadX = Math.sin(time * 2.4) * 0.08 * idleFactor + atkSin * 0.45;
        targetHeadY = Math.sin(time * 1.2) * 0.16 * idleFactor;
      } else if (sp === 'mummy') {
        targetHeadZ = -0.14 * (1 - atkSin);
        targetHeadX = 0.06 + atkSin * 0.26;
      } else if (sp === 'sphinx') {
        // Regally calm desert sphinx gaze
        targetHeadY = Math.sin(time * 0.85) * 0.18 * idleFactor;
        targetHeadX = breath * 0.02 + atkSin * 0.24;
      } else if (sp === 'worm') {
        targetHeadX = Math.sin(time * 4.5) * 0.18 + atkSin * 0.52;
        targetHeadY = Math.cos(time * 3.4) * 0.22;
      } else if (isQuad) {
        targetHeadX = (Math.sin(time * 9.5) * 0.045 + Math.sin(time * 2.3) * 0.08) * idleFactor - rig.moveBlend * 0.08 + atkSin * 0.18 - hitRecoil * 0.18;
        targetHeadY = Math.sin(time * 2.1) * 0.18 * idleFactor + Math.sin(time * 6.4) * 0.04 * idleFactor + (atkVariant === 1 ? atkSin * 0.24 : 0);
      } else if (isDragon) {
        targetHeadX = Math.sin(time * 2.6) * 0.05 + atkSin * 0.28 - hitRecoil * 0.18;
        targetHeadY = Math.sin(time * 1.9 + rig.animPhase * 0.25) * 0.16;
      }

      rig.head.rotation.x += (targetHeadX - rig.head.rotation.x) * blendDamp;
      rig.head.rotation.y += (targetHeadY + (rig.realisticHeadYaw ?? 0) - rig.head.rotation.y) * blendDamp;
      rig.head.rotation.z += (targetHeadZ - rig.head.rotation.z) * blendDamp;
    }

    // Secondary motion for realistic boss halos, rotating auras, and swaying cloth banners
    if (rig.realisticExtras && rig.realisticExtras.length > 0) {
      for (let ei = 0; ei < rig.realisticExtras.length; ei++) {
        const ex = rig.realisticExtras[ei];
        if (ex.name === 'realisticBossAura' || ex.name === 'realisticBossHalo') {
          const spin = (ex.userData.spinSpeed as number) || 0.5;
          ex.rotation.z += spin * dt;
        } else if (ex.name === 'realisticCloth') {
          if (ex.userData.baseRotX === undefined) {
            ex.userData.baseRotX = ex.rotation.x;
          }
          const baseRotX = ex.userData.baseRotX as number;
          ex.rotation.x =
            baseRotX +
            Math.sin(time * 2.8 + rig.animPhase) * (0.06 + rig.moveBlend * 0.14);
        }
      }
    }

    // Two-segment flowing cape wave
    if (rig.cape) {
      const targetCapeX =
        0.06 +
        rig.moveBlend * 0.2 +
        rig.runBlend * 0.34 +
        Math.sin(time * 3.8 + rig.animPhase * 0.5) * (0.045 + rig.moveBlend * 0.075);
      rig.cape.rotation.x += (targetCapeX - rig.cape.rotation.x) * blendDamp;
    }
    if (rig.cloakLower) {
      const targetLowerCapeX =
        0.04 +
        rig.moveBlend * 0.14 +
        rig.runBlend * 0.22 +
        Math.sin(time * 3.8 + rig.animPhase * 0.5 - 0.9) * (0.04 + rig.moveBlend * 0.065);
      rig.cloakLower.rotation.x += (targetLowerCapeX - rig.cloakLower.rotation.x) * blendDamp;
    }

    // Left shoulder + left elbow (two-bone arm swing / hind leg hock on quadrupeds / species stances)
    let targetLeftElbowX = isQuad
      ? -rig.moveBlend * Math.max(0, Math.cos(rig.animPhase + 0.3)) * 0.55
      : -0.18 - Math.max(0, -stride) * 0.42;
    let targetLeftHandX = 0;
    if (rig.leftArm) {
      let targetLeftX =
        isQuad || isDragon
          ? -Math.sin(rig.animPhase + 0.3) * strideAmp
          : isKraken
          ? Math.sin(time * 2.4) * 0.18
          : isHover
          ? -0.22 + Math.sin(time * 2.4) * 0.08
          : -stride * (0.64 + rig.runBlend * 0.22) - hitRecoil * 0.25;
      let targetLeftZ = rig.vocation ? -0.06 : isKraken ? Math.cos(time * 2.1) * 0.14 : 0;

      if (sp === 'spider' || sp === 'crab' || sp === 'scorpion') {
        // Snapping pincers/chelicerae idle wave + anticipation pull-back & snap follow-through
        const clawDrive = sp === 'crab' && rig.attackAnim > 0 ? atkSlash * 0.96 : atkSin * (sp === 'crab' || sp === 'scorpion' ? 0.72 : 0.55);
        const clawWind = sp === 'crab' && rig.attackAnim > 0.58 ? 0.34 * Math.sin(((rig.attackAnim - 0.58) / 0.42) * Math.PI) : 0;
        targetLeftX = Math.sin(time * 5.2) * 0.16 - clawDrive + clawWind;
        targetLeftZ = -0.14 - clawDrive * 0.52 - clawWind * 0.45;
      } else if (sp === 'mummy') {
        // Outstretched mummy curse-arm raised forward
        targetLeftX = -0.82 + Math.sin(time * 2.2) * 0.1 - stride * 0.28 - atkSin * 0.48;
        targetLeftZ = -0.08;
      } else if (sp === 'troll' || sp === 'giant' || sp === 'golem') {
        // Heavy hanging pendulum arm
        targetLeftX = -0.12 - stride * 0.72 + Math.sin(time * 1.45) * 0.08;
        targetLeftZ = -0.14;
      } else if (sp === 'caster' || sp === 'pharaoh' || sp === 'wraith') {
        targetLeftX = -0.45 + Math.sin(time * 2.0) * 0.1 - atkSin * 0.95;
        targetLeftZ = -0.16;
      } else if (sp === 'skeleton' && rig.attackAnim === 0) {
        // Raised shield guard posture
        targetLeftX = -0.58 - stride * 0.32;
        targetLeftZ = 0.22;
      } else if ((sp === 'orc' || sp === 'minotaur') && rig.attackAnim === 0) {
        targetLeftX = -0.45 - stride * 0.38;
        targetLeftZ = 0.18;
      }

      if (rig.attackAnim > 0) {
        if (rig.vocation === 'paladin') {
          targetLeftX = -1.32 * atkSin;
          targetLeftZ = -0.08 * atkSin;
          targetLeftElbowX = -0.22 * atkSin;
          targetLeftHandX = 1.24 * atkSin;
        } else if (rig.vocation === 'knight') {
          targetLeftX = -0.52 * atkSin;
          targetLeftZ = 0.2 * atkSin;
          targetLeftElbowX = -0.92 * atkSin;
        } else if (sp === 'skeleton') {
          // Shield bash punch before sword cross-slash
          targetLeftX = -1.28 * atkSin;
          targetLeftZ = -0.15 * atkSin;
          targetLeftElbowX = -0.45 * atkSin;
        } else if (sp === 'troll') {
          // Both massive arms haul overhead & smash
          targetLeftX = rig.attackAnim > 0.48 ? -2.05 * atkSin : -1.85 * atkSlash + 0.55;
        } else if (isKraken) {
          targetLeftX = -0.78 * atkSin;
          targetLeftZ = -0.32 * atkSin;
        } else if (!rig.vocation && !isQuad && sp !== 'spider') {
          targetLeftX = atkVariant === 1 ? -0.62 * atkSin : -1.05 * atkSin;
          targetLeftZ = 0.18 * atkSin;
          targetLeftElbowX = -0.78 * atkSin;
        }
      }
      rig.leftArm.rotation.x += (targetLeftX - rig.leftArm.rotation.x) * blendDamp;
      rig.leftArm.rotation.z += (targetLeftZ - rig.leftArm.rotation.z) * blendDamp;
    }
    if (rig.leftElbow) {
      rig.leftElbow.rotation.x += (targetLeftElbowX - rig.leftElbow.rotation.x) * blendDamp;
    }
    if (rig.leftHand) {
      rig.leftHand.rotation.x += (targetLeftHandX - rig.leftHand.rotation.x) * blendDamp;
    }

    // Right shoulder + right elbow
    let targetRightElbowX = isQuad
      ? -rig.moveBlend * Math.max(0, Math.cos(rig.animPhase + 1.15)) * 0.55
      : -0.22 - Math.max(0, stride) * 0.42;
    let targetRightHandX = 0;
    if (rig.rightArm) {
      let targetRightX =
        isQuad || isDragon
          ? -Math.sin(rig.animPhase + 1.15) * strideAmp
          : isKraken
          ? -Math.sin(time * 2.4 + 1.4) * 0.18
          : isHover
          ? -0.28 + Math.cos(time * 2.4) * 0.08
          : stride * (0.64 + rig.runBlend * 0.22) - hitRecoil * 0.2;
      let targetRightZ = rig.vocation ? 0.06 : isKraken ? -Math.cos(time * 2.1 + 1.4) * 0.14 : 0;

      if (sp === 'spider' || sp === 'crab' || sp === 'scorpion') {
        const clawDriveR = sp === 'crab' && rig.attackAnim > 0 ? atkSlash * 1.02 : atkSin * (sp === 'crab' || sp === 'scorpion' ? 0.76 : 0.55);
        const clawWindR = sp === 'crab' && rig.attackAnim > 0.58 ? 0.38 * Math.sin(((rig.attackAnim - 0.58) / 0.42) * Math.PI) : 0;
        targetRightX = Math.cos(time * 5.2) * 0.16 - clawDriveR + clawWindR;
        targetRightZ = 0.14 + clawDriveR * 0.54 + clawWindR * 0.45;
      } else if (sp === 'mummy') {
        targetRightX = -0.58 + Math.cos(time * 2.2) * 0.08 + stride * 0.25;
        targetRightZ = 0.1;
      } else if (sp === 'troll' || sp === 'giant' || sp === 'golem') {
        targetRightX = -0.18 + stride * 0.72 + Math.cos(time * 1.45) * 0.08;
        targetRightZ = 0.14;
      } else if (sp === 'caster' || sp === 'pharaoh') {
        // Raised staff/ankh arcane channel
        targetRightX = -0.64 + Math.cos(time * 2.0) * 0.08 - atkSin * 1.15;
        targetRightZ = 0.12;
      } else if ((sp === 'orc' || sp === 'minotaur' || sp === 'lizard') && rig.attackAnim === 0) {
        // Restless war-cleaver heft
        targetRightX = -0.35 + Math.sin(time * 2.8) * 0.06 + stride * 0.55;
      }

      if (rig.attackAnim > 0) {
        if (rig.vocation === 'knight') {
          if (atkVariant === 1) {
            targetRightX = -0.92 * atkSin;
            targetRightZ = (0.65 - 1.35 * atkSlash) * atkSin;
            targetRightElbowX = -0.35 * atkSin;
            targetRightHandX = 0.28 * atkSlash;
          } else {
            targetRightX = -1.72 * atkSlash + 0.3;
            targetRightZ = -0.32 * atkSin;
            targetRightElbowX = -0.48 * atkSin - 0.16;
            targetRightHandX = 0.25 * atkSlash;
          }
        } else if (rig.vocation === 'paladin') {
          targetRightX = -1.06 * atkSin;
          targetRightZ = -0.14 * atkSin;
          targetRightElbowX = -1.18 * atkSin;
        } else if (rig.vocation === 'sorcerer' || rig.vocation === 'druid') {
          targetRightX = -1.32 * atkSin;
          targetRightZ = -0.12 * atkSin;
          targetRightElbowX = -0.45 * atkSin - 0.28;
        } else if (sp === 'troll') {
          // Colossal overhead stone maul windup & smash slam
          targetRightX = rig.attackAnim > 0.45 ? -2.25 * atkSin : -2.05 * atkSlash + 0.62;
          targetRightZ = -0.12 * atkSin;
        } else if (sp === 'mummy') {
          // Sweeping cursed khopesh cleave
          targetRightX = -1.35 * atkSin;
          targetRightZ = (0.75 - 1.55 * atkSlash) * atkSin;
        } else if (sp === 'demon') {
          // Overhead fiery runeblade slam
          targetRightX = -1.95 * atkSlash + 0.35;
          targetRightZ = -0.22 * atkSin;
        } else if (sp === 'orc') {
          targetRightX = -1.85 * atkSlash + 0.25;
          targetRightZ = (0.55 - 1.15 * atkSlash) * atkSin;
          targetRightElbowX = -0.52 * atkSin;
        } else if (isKraken) {
          targetRightX = -0.82 * atkSin;
          targetRightZ = 0.34 * atkSin;
        } else if (!isQuad && sp !== 'spider') {
          if (atkVariant === 1) {
            targetRightX = -0.95 * atkSin;
            targetRightZ = (0.55 - 1.2 * atkSlash) * atkSin;
            targetRightElbowX = -0.45 * atkSin;
            targetRightHandX = 0.25 * atkSlash;
          } else {
            targetRightX = -1.52 * atkSlash + 0.22;
            targetRightZ = -0.24 * atkSin;
            targetRightElbowX = -0.48 * atkSin - 0.14;
            targetRightHandX = 0.2 * atkSlash;
          }
        }
      }
      rig.rightArm.rotation.x += (targetRightX - rig.rightArm.rotation.x) * blendDamp;
      rig.rightArm.rotation.z += (targetRightZ - rig.rightArm.rotation.z) * blendDamp;
    }
    if (rig.rightElbow) {
      rig.rightElbow.rotation.x += (targetRightElbowX - rig.rightElbow.rotation.x) * blendDamp;
    }
    if (rig.rightHand) {
      rig.rightHand.rotation.x += (targetRightHandX - rig.rightHand.rotation.x) * blendDamp;
    }

    // Paladin bowstring + nocked arrow draw & snap release
    const bowPull = rig.vocation === 'paladin' && rig.attackAnim > 0 ? Math.sin(rig.attackAnim * Math.PI) : 0;
    if (rig.bowString) {
      const targetStrZ = -bowPull * 0.08;
      rig.bowString.position.z += (targetStrZ - rig.bowString.position.z) * blendDamp;
    }
    if (rig.drawnAmmo) {
      const targetAmmoZ = -bowPull * 0.15;
      rig.drawnAmmo.position.z += (targetAmmoZ - rig.drawnAmmo.position.z) * blendDamp;
    }

    // Wings / Dangling Mummy Bandage Ribbons / Tails / Orc War-Banner
    if (rig.wings) {
      if (sp === 'mummy') {
        const drag = 0.18 + rig.moveBlend * 0.42 + atkSin * 0.55;
        const sway = Math.sin(time * 3.4 + rig.animPhase) * (0.14 + rig.moveBlend * 0.22);
        rig.wings[0].rotation.x = drag + sway;
        rig.wings[1].rotation.x = drag - sway;
        rig.wings[0].rotation.z = 0.08 + sway * 0.4;
        rig.wings[1].rotation.z = -0.08 - sway * 0.4;
      } else if (sp === 'demon') {
        const flapFreq = 5.4 + rig.moveBlend * 3.2 + (rig.attackAnim > 0 ? 5.5 : 0);
        const flap = Math.sin(time * flapFreq) * (0.34 + rig.moveBlend * 0.22) - atkSin * 0.52;
        rig.wings[0].rotation.z = flap;
        rig.wings[1].rotation.z = -flap;
      } else {
        const flapFreq = (isDragon ? 6.4 : 5.8) + rig.moveBlend * 3.0 + (rig.attackAnim > 0 ? 4.2 : 0);
        const flap = Math.sin(time * flapFreq) * ((isDragon ? 0.44 : 0.36) + rig.moveBlend * 0.18);
        rig.wings[0].rotation.z = flap;
        rig.wings[1].rotation.z = -flap;
      }
    }
    if (rig.tail) {
      if (sp === 'orc') {
        // War-banner cloth wind & battle whip flutter
        rig.tail.rotation.x = 0.12 + rig.moveBlend * 0.35 + Math.sin(time * 6.5) * 0.12 + atkSin * 0.42;
        rig.tail.rotation.z = Math.cos(time * 5.2 + rig.animPhase) * (0.08 + rig.moveBlend * 0.12);
      } else if (sp === 'scorpion') {
        // Coiled stinger sway idle & lethal overhead whip strike
        rig.tail.rotation.x = Math.sin(time * 3.8) * 0.1 + atkSlash * 0.92;
        rig.tail.rotation.z = Math.cos(time * 2.4) * 0.14;
      } else if (sp === 'mummy' || sp === 'pharaoh') {
        rig.tail.rotation.x = 0.1 + rig.moveBlend * 0.38 + Math.sin(time * 4.2) * 0.14;
        rig.tail.rotation.z = Math.sin(time * 3.1) * 0.12;
      } else if (sp === 'rat') {
        rig.tail.rotation.y = Math.sin(time * (7.5 + rig.moveBlend * 5.5)) * (0.28 + rig.moveBlend * 0.24);
      } else if (sp === 'demon' || sp === 'lizard') {
        rig.tail.rotation.y = Math.sin(time * (5.2 + rig.moveBlend * 3.2)) * 0.38;
        rig.tail.rotation.x = Math.cos(time * 3.6) * 0.16 + atkSin * 0.28;
      } else {
        const tailFreq = isQuad ? 5.2 + rig.moveBlend * 4.5 : isDragon ? 4.8 + rig.moveBlend * 2.5 : 4.2 + rig.moveBlend * 2.2;
        const tailAmp = isQuad ? 0.16 + rig.moveBlend * 0.24 : isDragon ? 0.32 : 0.26;
        rig.tail.rotation.y = Math.sin(time * tailFreq) * tailAmp;
        if (isQuad || isDragon) {
          rig.tail.rotation.x = Math.cos(time * tailFreq * 0.5) * (isDragon ? 0.09 : 0.06);
        }
      }
    }

    // Vertical stride bounce / species leap / settle
    const spawnFactor = rig.spawnAnim ?? 0;
    const spawnScale = 1 - spawnFactor * 0.14;
    rig.body.scale.setScalar(rig.baseScale * spawnScale);
    if (isHover) {
      rig.body.position.y = 0.22 + Math.sin(time * 2.5) * 0.13 + Math.abs(Math.sin(rig.animPhase)) * 0.03 * rig.moveBlend;
    } else if (isSlime) {
      rig.body.position.y = Math.abs(Math.sin(rig.animPhase)) * (0.14 * rig.moveBlend) + atkSin * 0.18;
    } else {
      const speciesLeapY =
        sp === 'rat' || sp === 'wolf'
          ? atkSin * 0.24
          : sp === 'demon'
          ? atkSin * 0.2 + Math.sin(time * 2.4) * 0.04
          : 0;
      const armorBobMult = rig.vocation
        ? armorTier === 'plate'
          ? 0.82
          : armorTier === 'leather'
          ? 0.96
          : 1.06
        : 1.0;
      const walkBobAmp =
        (sp === 'rat' ? 0.085 : sp === 'troll' ? 0.09 : isQuad || isArachnid ? 0.055 : 0.065 + rig.runBlend * 0.045) *
        armorBobMult;
      const walkBob = Math.abs(Math.sin(rig.animPhase)) * walkBobAmp * rig.moveBlend;
      const idleBob = breath * (isQuad ? 0.015 : 0.018);
      rig.body.position.y = walkBob + idleBob + speciesLeapY - spawnFactor * 0.08;
    }
  }



  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 16);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 4);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 16);
      }
    };
    this.frameId = window.setTimeout(poll, 4);
  }

  private updateShadowCadence(focusX: number, focusY: number, focusZ: number) {
    if (!this.renderer.shadowMap.enabled) return;
    const shadowAnchor = snapShadowAnchor(
      focusX,
      focusZ,
      this.sunLight.shadow.camera.right,
      this.sunLight.shadow.mapSize.x
    );
    this.sunLight.position.set(
      shadowAnchor.x + this.currentSunOffset.x,
      focusY + this.currentSunOffset.y,
      shadowAnchor.z + this.currentSunOffset.z
    );
    this.sunLight.target.position.set(shadowAnchor.x, focusY, shadowAnchor.z);
    if (this.renderer.shadowMap.autoUpdate) return;

    const movedDist = Math.hypot(
      shadowAnchor.x - this.lastShadowPosX,
      shadowAnchor.z - this.lastShadowPosZ
    );
    if (
      this.forceShadowUpdate ||
      movedDist >= this.profile.shadowMoveThreshold ||
      this.frameCount - this.lastShadowFrame >= this.profile.shadowUpdateInterval
    ) {
      this.renderer.shadowMap.needsUpdate = true;
      this.lastShadowPosX = shadowAnchor.x;
      this.lastShadowPosZ = shadowAnchor.z;
      this.lastShadowFrame = this.frameCount;
      this.forceShadowUpdate = false;
    }
  }

  private samplePerf(now: number) {
    if (!this.paused && !this.showcaseActive && !this.contextLost) {
      if (this.lastPerfSampleAt > 0) {
        const frameDelta = now - this.lastPerfSampleAt;
        if (frameDelta > 0.5 && frameDelta < 4500) {
          this.frameTimeEmaMs = stepFrameTimeEma(this.frameTimeEmaMs, frameDelta);
          this.evaluateAutoReduce(Math.min(250, frameDelta));
        }
      }
      this.lastPerfSampleAt = now;
    }
    if (this.perfListeners.size === 0) return;
    if (now - this.lastPerfEmitAt >= 480) {
      this.lastPerfEmitAt = now;
      const snap = this.getPerfSnapshot();
      for (const listener of this.perfListeners) {
        listener(snap);
      }
    }
  }

  private updateBuildingLodsAndFlames(
    focusX: number,
    focusZ: number,
    elapsed: number,
    inShowcase: boolean
  ) {
    const activeFloor: FloorId = inShowcase ? 0 : this.selfFloor;

    // Distance + frustum cull 36m x 36m terrain/prop chunks on the active floor
    const floorChunks = this.world.chunksByFloor[activeFloor];
    if (floorChunks) {
      const vdCullMult = VIEW_DISTANCE_PROFILES[this.manualGraphics.viewDistance].cullMult;
      const baseDist =
        (inShowcase ? Math.max(SHOWCASE_MIN_BUILDING_CULL_DIST, this.profile.buildingCullDist) : this.profile.buildingCullDist) *
        (this.isSoftwareGl || this.safeModeActive ? Math.min(1.0, vdCullMult) : vdCullMult);
      const chunkBaseY = activeFloor * -4;
      for (let i = 0; i < floorChunks.length; i++) {
        const chunk = floorChunks[i];
        const dx = chunk.cx - focusX;
        const dz = chunk.cz - focusZ;
        const maxDist = baseDist + chunk.radius;
        if (dx * dx + dz * dz > maxDist * maxDist) {
          chunk.group.visible = false;
          continue;
        }
        _cullSphere.center.set(chunk.cx, chunkBaseY, chunk.cz);
        _cullSphere.radius = chunk.radius + 24;
        chunk.group.visible = _frustum.intersectsSphere(_cullSphere);
      }
    }

    // In showcase mode (early return in tick), update distance culling for background courtyard NPCs.
    // During normal gameplay, tick() performs combined distance + frustum culling & contact shadows in one pass.
    if (inShowcase) {
      const npcCullDist = this.profile.actorCullDist + 10;
      const npcCullSq = npcCullDist * npcCullDist;
      const npcs = this.world.npcRigs;
      for (let i = 0; i < npcs.length; i++) {
        const npc = npcs[i];
        if (npc.floor !== 0) {
          npc.group.visible = false;
          continue;
        }
        const dx = npc.x - focusX;
        const dz = npc.z - focusZ;
        npc.group.visible = dx * dx + dz * dz <= npcCullSq;
      }
    }

    if (inShowcase || this.selfFloor === 0) {
      const regions = this.world.regionArchGroups;
      if (regions) {
        const regReach =
          this.profile.buildingCullDist * VIEW_DISTANCE_PROFILES[this.manualGraphics.viewDistance].cullMult + 48;
        regions.harbor.visible = focusX <= -65 + regReach;
        regions.static.visible = focusX >= -45 - regReach && focusX <= 95 + regReach;
        regions.far.visible = focusX >= -105 - regReach && focusX <= 105 + regReach;
        regions.solis.visible = focusX >= 100 - regReach && focusX <= 295 + regReach;
        regions.aether.visible = focusX >= 285 - regReach && focusX <= 445 + regReach;
        regions.darkwood.visible = focusX >= 435 - regReach && focusX <= 712 + regReach;
        if (regions.iceContinent) {
          regions.iceContinent.visible = focusX >= 700 - regReach;
        }
        const egyptVisible = focusZ <= -114 + regReach;
        regions.egypt.visible = egyptVisible;
        if (egyptVisible) {
          regions.egyptSouth.visible = focusZ >= -290 - regReach;
          regions.egyptMid.visible = focusZ >= -415 - regReach && focusZ <= -290 + regReach;
          regions.egyptNorth.visible = focusZ <= -415 + regReach;
        }
      }

      const bCullSq = this.profile.buildingCullDist * this.profile.buildingCullDist;
      const bLods = this.world.buildingLods;
      for (let i = 0; i < bLods.length; i++) {
        const b = bLods[i];
        const dx = b.x - focusX;
        const dz = b.z - focusZ;
        if (dx * dx + dz * dz > bCullSq) {
          b.lod.visible = false;
          this.lodCounts.culled++;
          continue;
        }
        b.lod.visible = true;
        b.lod.update(this.camera);
        const lvl = b.lod.getCurrentLevel();
        if (lvl === 0) this.lodCounts.lod0++;
        else if (lvl === 1) this.lodCounts.lod1++;
        else this.lodCounts.lod2++;
      }

      if (
        this.manualGraphics.lightingAndLamps &&
        this.world.instancedFlames &&
        this.frameCount % 3 === 0
      ) {
        const { mesh, entries } = this.world.instancedFlames;
        for (let i = 0; i < entries.length; i++) {
          const fe = entries[i];
          const flicker = 0.88 + Math.sin(elapsed * 8.5 + i * 1.1) * 0.14;
          _flameDummy.position.set(fe.x, fe.y + Math.sin(elapsed * 3.1 + i) * 0.04, fe.z);
          _flameDummy.rotation.set(0, elapsed * 1.5 + i, 0);
          _flameDummy.scale.set(fe.scale, fe.scale * flicker, fe.scale);
          _flameDummy.updateMatrix();
          mesh.setMatrixAt(i, _flameDummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  private pushPooledContactShadow(
    shadowIdx: number,
    x: number,
    y: number,
    z: number,
    radius: number
  ): number {
    if (shadowIdx >= MAX_POOLED_CONTACT_SHADOWS) return shadowIdx;
    _shadowDummy.position.set(x, y + 0.03, z);
    _shadowDummy.rotation.set(0, 0, 0);
    _shadowDummy.scale.set(radius, 1, radius);
    _shadowDummy.updateMatrix();
    this.contactShadowInst.setMatrixAt(shadowIdx, _shadowDummy.matrix);
    return shadowIdx + 1;
  }

  private tick = (timestamp?: number) => {
    if (this.disposed || this.paused) return;
    if (this.contextLost) {
      this.frameId = window.setTimeout(this.tick, 200);
      return;
    }

    const now = performance.now();
    if (!this.showcaseActive && this.fpsCap !== 'auto') {
      const exactIntervalMs = 1000 / this.fpsCap;
      const targetIntervalMs = exactIntervalMs - 1.2;
      if (this.lastRenderTickAt > 0 && now - this.lastRenderTickAt < targetIntervalMs) {
        this.frameId = requestAnimationFrame(this.tick);
        return;
      }
      this.lastRenderTickAt = computeNextFrameAnchor(now, this.lastRenderTickAt, exactIntervalMs);
    } else {
      this.lastRenderTickAt = now;
    }

    try {
      this.frameCount++;
      this.timer.update(timestamp);
      const rawDt = Math.min(0.045, Math.max(0, this.timer.getDelta() || 0));
      let simScale = 1.0;
      if (this.bossDeathSlowMoTimer > 0) {
        this.bossDeathSlowMoTimer = Math.max(0, this.bossDeathSlowMoTimer - rawDt);
        const recovery = 1 - this.bossDeathSlowMoTimer / 0.48;
        simScale = 0.34 + 0.66 * (recovery * recovery);
      }
      const dt = rawDt * simScale;
      this.smoothedDt = computeSmoothedDt(rawDt, this.smoothedDt);
      const elapsed = this.timer.getElapsed();
      this.libs.updateWaterUniforms(elapsed, _curHemiSky, _curSunCol);
      this.lodCounts.lod0 = 0;
      this.lodCounts.lod1 = 0;
      this.lodCounts.lod2 = 0;
      this.lodCounts.culled = 0;

    // Animate world crystals, beacons, Nile props, aurora & fountain water ripples (skip culled & off-floor regions!)
    const animProps = this.world.animatedProps;
    const isSurfaceActive = this.showcaseActive || this.selfFloor === 0;
    if (isSurfaceActive && (this.world.regionArchGroups?.iceContinent?.visible ?? true)) {
      this.world.updateAurora?.(elapsed);
    }
    const egyptVis = isSurfaceActive && (this.world.regionArchGroups?.egypt.visible ?? true);
    const waterQ = this.manualGraphics.waterQuality;
    for (let i = 0; i < animProps.length; i++) {
      const prop = animProps[i];
      if (!prop.parent?.visible) continue;
      const pName = prop.name;
      if (!isSurfaceActive && pName !== 'stairBeacon' && pName !== '' && pName !== 'npcMarker') {
        continue;
      }
      if (pName === 'fountainRipple') {
        prop.visible = isSurfaceActive && waterQ !== 'low';
        if (!prop.visible) continue;
        const pulse = ((elapsed * 0.65) % 1);
        const s = 0.72 + pulse * 0.85;
        prop.scale.set(s, s, 1);
        ((prop as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity =
          (1 - pulse) * (waterQ === 'high' ? 0.45 : 0.28);
      } else if (prop.name === 'nileBoat') {
        if (!egyptVis) continue;
        const baseX = prop.userData.baseX as number;
        const baseY = prop.userData.baseY as number;
        const phase = prop.userData.phase as number;
        const drift = prop.userData.drift as number;
        const speed = prop.userData.speed as number;
        const dx = Math.sin(elapsed * speed + phase) * drift;
        prop.position.x = baseX + dx;
        prop.position.y = baseY + Math.sin(elapsed * 1.6 + phase) * 0.11;
        prop.rotation.z = Math.sin(elapsed * 1.2 + phase) * 0.045;
        prop.rotation.x = Math.cos(elapsed * 0.9 + phase) * 0.025;
        prop.rotation.y = Math.cos(elapsed * speed + phase) >= 0 ? 0 : Math.PI;
      } else if (prop.name === 'nileRipple') {
        prop.visible = egyptVis && waterQ === 'high';
        if (!prop.visible) continue;
        const baseX = prop.userData.baseX as number;
        const phase = prop.userData.phase as number;
        prop.position.x = baseX + Math.sin(elapsed * 0.55 + phase) * 2.6;
        const sc = 0.88 + 0.14 * Math.sin(elapsed * 1.5 + phase);
        prop.scale.set(sc, 1, sc);
      } else if (prop.name === 'nileFoam') {
        prop.visible = egyptVis && waterQ !== 'low';
        if (!prop.visible) continue;
        const baseZ = prop.userData.baseZ as number;
        const phase = prop.userData.phase as number;
        prop.position.z = baseZ + Math.sin(elapsed * 0.95 + phase) * (waterQ === 'high' ? 0.28 : 0.14);
        prop.position.x = 146 + Math.sin(elapsed * 0.22 + phase) * (waterQ === 'high' ? 2.2 : 0.9);
      } else if (prop.name === 'seaFoam') {
        prop.visible = isSurfaceActive && waterQ !== 'low';
        if (!prop.visible) continue;
        const baseX = prop.userData.baseX as number;
        const phase = prop.userData.phase as number;
        prop.position.x = baseX + Math.sin(elapsed * 0.85 + phase) * (waterQ === 'high' ? 0.32 : 0.15);
      } else if (prop.name === 'palmSway') {
        if (!egyptVis) continue;
        const phase = prop.userData.phase as number;
        prop.rotation.z = Math.sin(elapsed * 1.15 + phase) * 0.055;
        prop.rotation.x = Math.cos(elapsed * 0.9 + phase * 1.2) * 0.032;
      } else if (prop.name === 'beaconPivot') {
        if (!egyptVis) continue;
        prop.rotation.y = elapsed * 0.75;
      } else if (prop.name === 'bannerSway') {
        const phase = (prop.userData.phase as number) || 0;
        prop.rotation.x = Math.sin(elapsed * 2.3 + phase) * 0.085;
        prop.rotation.z = Math.cos(elapsed * 1.85 + phase) * 0.055;
      } else if (prop.name === 'stairBeacon' && prop.userData.isRingMarker) {
        const pulse = 1 + Math.sin(elapsed * 2.4 + i) * 0.065;
        prop.scale.set(pulse, pulse, 1);
        const baseY =
          typeof prop.userData.baseY === 'number'
            ? (prop.userData.baseY as number)
            : ((prop.userData.baseY = prop.position.y) as number);
        prop.position.y = baseY + Math.sin(elapsed * 2.4 + i) * 0.025;
      } else {
        prop.rotation.y = elapsed * 1.4;
        const baseY =
          typeof prop.userData.baseY === 'number'
            ? (prop.userData.baseY as number)
            : ((prop.userData.baseY = prop.position.y) as number);
        prop.position.y = baseY + Math.sin(elapsed * 2.8 + i * 0.7) * 0.08;
      }
    }

    // Smoothly animate opened treasure chest lids & interior golden glow
    const chests = this.world.treasureChests;
    for (let i = 0; i < chests.length; i++) {
      const ch = chests[i];
      if (!ch.opened || ch.floor !== this.selfFloor) continue;
      if (ch.openProgress < 1) {
        ch.openProgress = Math.min(1, ch.openProgress + dt * 2.8);
        const ease = 1 - Math.pow(1 - ch.openProgress, 3);
        ch.lidPivot.rotation.x = -ease * 1.22;
        ch.glowMesh.visible = true;
      }
      const gMat = ch.glowMesh.material as THREE.MeshBasicMaterial;
      gMat.opacity = (0.34 + Math.sin(elapsed * 3.8 + i) * 0.1) * ch.openProgress;
    }

    // SHOWCASE MODE (Character Selection over Live 3D Eldoria Courtyard)
    if (this.showcaseActive) {
      this.contactShadowInst.count = 0;
      this.visibleEntitiesCount = this.previewRig ? 1 : 0;
      this.showcaseAngle += dt * 0.14;
      if (this.previewRig) {
        this.lodCounts.lod0 = 1;
        this.previewRig.group.rotation.y = 0.24 + Math.sin(elapsed * 0.45) * 0.24;
        this.animateRig(this.previewRig, false, 0, false, elapsed, dt);
        if (this.previewRig.attackAnim <= 0.05) {
          const armDamp = 1 - Math.exp(-8 * dt);
          const voc = this.previewRig.vocation;
          const rShX = voc === 'sorcerer' || voc === 'druid' ? -0.36 : voc === 'paladin' ? -0.14 : -0.24;
          const rShZ = voc === 'paladin' ? 0.09 : 0.14;
          const rElX = voc === 'sorcerer' || voc === 'druid' ? -0.78 : voc === 'paladin' ? -0.45 : -0.48;
          const lShX = voc === 'paladin' ? -0.34 : voc === 'knight' ? -0.22 : -0.16;
          const lShZ = -0.1;
          const lElX = voc === 'knight' ? -0.66 : voc === 'paladin' ? -0.42 : -0.52;
          if (this.previewRig.rightArm) {
            this.previewRig.rightArm.rotation.x += (rShX - this.previewRig.rightArm.rotation.x) * armDamp;
            this.previewRig.rightArm.rotation.z += (rShZ - this.previewRig.rightArm.rotation.z) * armDamp;
          }
          if (this.previewRig.rightElbow) {
            this.previewRig.rightElbow.rotation.x += (rElX - this.previewRig.rightElbow.rotation.x) * armDamp;
          }
          if (this.previewRig.leftArm) {
            this.previewRig.leftArm.rotation.x += (lShX - this.previewRig.leftArm.rotation.x) * armDamp;
            this.previewRig.leftArm.rotation.z += (lShZ - this.previewRig.leftArm.rotation.z) * armDamp;
          }
          if (this.previewRig.leftElbow) {
            this.previewRig.leftElbow.rotation.x += (lElX - this.previewRig.leftElbow.rotation.x) * armDamp;
          }
        }
      }

      const heroX = 0;
      const heroZ = 6.2;
      const heroY = groundHeightAt(heroX, heroZ);
      const isPortrait = this.camera.aspect < 0.85;
      _camTarget.set(heroX, heroY + (isPortrait ? 1.02 : 1.08), heroZ - 0.15);

      const orbitDist = isPortrait ? 6.2 : 4.45;
      _desiredCam.set(
        heroX + Math.sin(this.showcaseAngle) * orbitDist,
        heroY + (isPortrait ? 1.85 : 1.72) + Math.sin(elapsed * 0.5) * 0.08,
        heroZ + Math.cos(this.showcaseAngle) * orbitDist
      );
      const damp = 1 - Math.exp(-6.5 * dt);
      this.camera.position.lerp(_desiredCam, damp);
      this.camLookAt.lerp(_camTarget, damp);
      this.camera.lookAt(this.camLookAt);
      this.camera.updateMatrixWorld();
      _projScreenMatrix.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
      _frustum.setFromProjectionMatrix(_projScreenMatrix);
      this.updateBuildingLodsAndFlames(heroX, heroZ, elapsed, true);
      this.libs.updateOcclusionUniforms(
        this.camera.position.x,
        this.camera.position.y,
        this.camera.position.z,
        heroX,
        heroY + 1.0,
        heroZ,
        false,
        false
      );

      this.updateShadowCadence(0, 0, 0);
      if (this.torchLight.visible && this.torchLight.parent === this.scene) {
        this.torchLight.position.set(3.8, 3.0, 7.2);
        this.torchLight.intensity = 2.6 + Math.sin(elapsed * 9.5) * 0.35;
      }
      this.caveAmbientLight.intensity = 0;
      this.playerFillLight.intensity = 0;
      for (let i = 0; i < this.cavePointLightPool.length; i++) {
        this.cavePointLightPool[i].intensity = 0;
      }
      this.skyDome.mesh.position.copy(this.camera.position);
      this.celestialGroup.visible = false;
      this.ambientLife?.update(heroX, heroZ, elapsed, true, false, 0.25, _daySkyTint);

      this.renderActiveFrame();
      this.samplePerf(now);
      return;
    }

    // 1. Local Fixed-Timestep Movement (Keyboard, Virtual Joystick, & Predicted Click-to-Walk)
    let inputX = this.joyX;
    let inputY = this.joyY;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputY -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputY += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputX += 1;

    const mag = Math.hypot(inputX, inputY);
    const isMoving = mag > 0.08;
    const selfEntry = this.selfId ? this.playerRigs.get(this.selfId) : undefined;
    let selfAnimMoving = false;
    let selfMoveSpeed = 0;

    if (this.selfId) {
      let manualDirX = 0;
      let manualDirZ = 0;
      if (isMoving) {
        this.lastManualMoveAt = now;
        this.moveMarkerRing.visible = false;
        const nx = inputX / Math.max(1, mag);
        const ny = inputY / Math.max(1, mag);
        const sinY = Math.sin(this.camYaw);
        const cosY = Math.cos(this.camYaw);
        manualDirX = -sinY * (-ny) + cosY * nx;
        manualDirZ = -cosY * (-ny) - sinY * nx;
      }

      const baseSpeed = this.selfSpeedBonus ? 10.6 : 7.8;
      const maxSpeed = baseSpeed * (this.selfSlowed ? 0.7 : 1.0);

      const netLat = this.latencyProvider();
      const stepRes = stepPlayerMovementFrame(
        this.moveState,
        {
          dtSec: dt,
          nowMs: now,
          maxSpeed,
          manualActive: isMoving,
          manualDirX,
          manualDirZ,
          manualMag: Math.min(1, mag),
          clickPath: this.predictedClickPath,
          minX: WORLD_MIN_X + 6,
          maxX: WORLD_MAX_X - 6,
          minZ: WORLD_MIN_Z + 6,
          maxZ: WORLD_MAX_Z - 6,
          pingMs: netLat.pingMs,
          jitterMs: netLat.jitterMs,
          serverPos: selfEntry
            ? {
                x: selfEntry.data.x,
                z: selfEntry.data.z,
                rotY: selfEntry.data.rotY,
                moving: selfEntry.data.moving,
                snapshotAtMs: this.selfServerSnapAt,
              }
            : undefined,
        },
        (fx, fz, tx, tz) => this.canStepLocal(fx, fz, tx, tz),
        (fx, fz, tx, tz) => this.resolveStepLocal(fx, fz, tx, tz)
      );

      // Gentle anti-overlap separation if another player briefly overlaps after lag/respawn
      if (this.selfId && !isMoving && this.predictedClickPath.length === 0) {
        const nearby = this.collectLocalBlockers(this.selfFloor, 4);
        const sep = computeGentleSeparation(
          this.selfId,
          this.moveState.x,
          this.moveState.z,
          PLAYER_COLLISION_RADIUS,
          this.selfFloor,
          nearby,
          (fx, fz, tx, tz) => this.canTerrainStepLocal(fx, fz, tx, tz),
          0.09
        );
        if (sep.separated) {
          this.moveState.x = sep.x;
          this.moveState.z = sep.z;
          this.moveState.renderX += (sep.x - this.moveState.renderX) * 0.45;
          this.moveState.renderZ += (sep.z - this.moveState.renderZ) * 0.45;
        }
      }

      this.selfPos.x = this.moveState.renderX;
      this.selfPos.z = this.moveState.renderZ;
      this.selfPos.y = groundHeightAt(this.selfPos.x, this.selfPos.z, this.selfFloor);
      this.selfRotY = this.moveState.rotY;
      selfMoveSpeed = this.moveState.speed;
      selfAnimMoving = this.moveState.animMoving;

      const manualJustStarted = isMoving && !this.wasManualMoving;
      const manualJustStopped = !isMoving && this.wasManualMoving;
      this.wasManualMoving = isMoving;
      const sendIntervalMs = netLat.mode === 'http_fallback' ? 110 : 60;
      const flushFinalStopStep =
        !isMoving && stepRes.movedThisFrame && this.predictedClickPath.length === 0 && now - this.lastMoveSend >= 45;
      if (manualJustStarted || manualJustStopped || flushFinalStopStep || (isMoving && now - this.lastMoveSend >= sendIntervalMs)) {
        this.lastMoveSend = now;
        this.moveSeq += 1;
        this.callbacks.onMove(this.moveState.x, this.moveState.z, this.selfRotY, isMoving, this.moveSeq);
      }
    }

    // Animate click-to-move emerald tile marker
    if (this.moveMarkerTimer > 0) {
      this.moveMarkerTimer = Math.max(0, this.moveMarkerTimer - dt);
      const s = 0.85 + Math.sin(elapsed * 8) * 0.12;
      this.moveMarkerRing.scale.set(s, s, 1);
      if (this.moveMarkerTimer === 0 && this.predictedClickPath.length === 0) {
        this.moveMarkerRing.visible = false;
      }
    } else if (this.predictedClickPath.length > 0 && this.moveMarkerRing.visible) {
      const s = 0.85 + Math.sin(elapsed * 8) * 0.12;
      this.moveMarkerRing.scale.set(s, s, 1);
    }

    if (
      !Number.isFinite(this.selfPos.x) ||
      !Number.isFinite(this.selfPos.y) ||
      !Number.isFinite(this.selfPos.z)
    ) {
      this.selfPos.set(0, groundHeightAt(0, 8, this.selfFloor), 8);
      this.moveState.x = this.selfPos.x;
      this.moveState.z = this.selfPos.z;
      this.moveState.prevX = this.selfPos.x;
      this.moveState.prevZ = this.selfPos.z;
      this.moveState.renderX = this.selfPos.x;
      this.moveState.renderZ = this.selfPos.z;
    }
    // 2. Fixed Mobile Legends-Style Elevated Top-Down Camera + Selective Occlusion Visibility
    const focusX = this.selfId ? this.selfPos.x : 0;
    const focusZ = this.selfId ? this.selfPos.z : 8;
    const focusY = groundHeightAt(focusX, focusZ, this.selfFloor);

    this.camYaw = ML_CAM_YAW;
    this.camPitch = ML_CAM_PITCH;
    const zoomDamp = 1 - Math.exp(-12 * dt);
    this.camDist += (this.targetCamDist - this.camDist) * zoomDamp;

    // Position player slightly below screen center so more world ahead (-Z) is clearly visible
    const forwardLead = this.camDist * 0.085;
    _camTarget.set(focusX, focusY + 1.15, focusZ - forwardLead);

    // Rigidly lock X/Z to player while smoothly easing Y across stairs, ramps & floor drops
    const horizCamJump = Math.hypot(focusX - this.lastCameraFocusPos.x, focusZ - this.lastCameraFocusPos.z);
    this.lastCameraFocusPos.set(focusX, focusY, focusZ);
    this.camLookAt.x = _camTarget.x;
    this.camLookAt.z = _camTarget.z;
    this.camLookAt.y = stepCameraElevationY(this.camLookAt.y, _camTarget.y, horizCamJump, dt);

    const dirX = Math.sin(ML_CAM_YAW) * ML_CAM_COS_PITCH;
    const dirY = ML_CAM_SIN_PITCH;
    const dirZ = Math.cos(ML_CAM_YAW) * ML_CAM_COS_PITCH;

    // Subtle clamped translational screen shake (NEVER modifies camDist, yaw, pitch, or FOV)
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeIntensity > 0.002) {
      const off = computeScreenShakeOffset(
        this.shakeIntensity,
        this.manualGraphics.screenShake,
        elapsed
      );
      shakeX = off.x;
      shakeY = off.y;
      this.shakeIntensity = Math.max(0, this.shakeIntensity * Math.exp(-14 * rawDt) - 0.001);
    } else {
      this.shakeIntensity = 0;
    }
    if (this.screenFlashEl && this.screenFlashOpacity > 0.002) {
      this.screenFlashOpacity *= Math.exp(-18 * rawDt);
      this.screenFlashEl.style.opacity = this.screenFlashOpacity > 0.003 ? this.screenFlashOpacity.toFixed(3) : '0';
    } else if (this.screenFlashEl && this.screenFlashOpacity !== 0) {
      this.screenFlashOpacity = 0;
      this.screenFlashEl.style.opacity = '0';
    }

    if (Math.abs(this.camKickX) > 0.001 || Math.abs(this.camKickZ) > 0.001) {
      const kickDecay = Math.exp(-18 * rawDt);
      this.camKickX *= kickDecay;
      this.camKickZ *= kickDecay;
    } else {
      this.camKickX = 0;
      this.camKickZ = 0;
    }

    this.camera.position.set(
      this.camLookAt.x + dirX * this.camDist + shakeX + this.camKickX,
      this.camLookAt.y + dirY * this.camDist + shakeY,
      this.camLookAt.z + dirZ * this.camDist + this.camKickZ
    );
    _desiredCam.set(
      this.camLookAt.x + shakeX + this.camKickX,
      this.camLookAt.y + shakeY,
      this.camLookAt.z + this.camKickZ
    );
    this.camera.lookAt(_desiredCam);
    this.camera.updateMatrixWorld();
    _projScreenMatrix.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_projScreenMatrix);
    this.skyDome.mesh.position.copy(this.camera.position);

    this.libs.updateOcclusionUniforms(
      this.camera.position.x,
      this.camera.position.y,
      this.camera.position.z,
      focusX,
      focusY + 1.05,
      focusZ,
      this.selfFloor < 0,
      true
    );

    // Keep tight directional shadow frustum centered on player with throttled updates
    this.updateShadowCadence(focusX, focusY, focusZ);
    this.updateBuildingLodsAndFlames(focusX, focusZ, elapsed, false);

    // Scan nearest torch every 12 frames (or 24 frames for audio crackle when PointLight is detached)
    const floorTorches = this.world.torchPositionsByFloor[this.selfFloor] ?? this.world.torchPositions;
    const torchPointLightActive = this.torchLight.visible && this.torchLight.parent === this.scene;
    if (floorTorches.length > 0 && (torchPointLightActive || !soundEngine.getSettings().muted)) {
      const scanPeriod = torchPointLightActive ? 12 : 24;
      const lastScanFrame = torchPointLightActive ? this.lastTorchScanFrame : this.lastTorchAudioScanFrame;
      if (this.selfFloor !== this.lastTorchScanFloor || this.frameCount - lastScanFrame >= scanPeriod) {
        this.lastTorchScanFloor = this.selfFloor;
        if (torchPointLightActive) this.lastTorchScanFrame = this.frameCount;
        this.lastTorchAudioScanFrame = this.frameCount;
        let nearestSq = Infinity;
        let bestTorch = floorTorches[0];
        for (let i = 0; i < floorTorches.length; i++) {
          const tp = floorTorches[i];
          const dx = tp.x - focusX;
          const dz = tp.z - focusZ;
          const dSq = dx * dx + dz * dz;
          if (dSq < nearestSq) {
            nearestSq = dSq;
            bestTorch = tp;
          }
        }
        this.cachedBestTorch.copy(bestTorch);
        this.cachedNearestTorchDistSq = nearestSq;
      } else {
        const dx = this.cachedBestTorch.x - focusX;
        const dz = this.cachedBestTorch.z - focusZ;
        this.cachedNearestTorchDistSq = dx * dx + dz * dz;
      }
      if (torchPointLightActive) {
        _torchTarget.copy(this.cachedBestTorch);
        this.torchLight.position.lerp(_torchTarget, 1 - Math.exp(-6 * dt));
        const flicker = Math.sin(elapsed * 11.3) * 0.28 + Math.sin(elapsed * 17.7) * 0.16;
        if (this.selfFloor < 0) {
          this.torchLight.distance = 28;
          this.torchLight.intensity =
            this.cachedNearestTorchDistSq < 780 ? 3.6 + flicker : 1.8;
        } else {
          this.torchLight.distance = 17 + this.surfaceNightMix * 6;
          const surfaceBase = 0.68 + this.surfaceNightMix * 2.45;
          this.torchLight.intensity =
            this.cachedNearestTorchDistSq < 720 ? surfaceBase + flicker : 0;
        }
      }
    } else {
      this.cachedNearestTorchDistSq = Infinity;
    }
    const nearestTorchDistSq = this.cachedNearestTorchDistSq;

    // Dynamic biome & underground floor atmosphere grading across every hunting region
    const inUnderground = this.selfFloor < 0;
    const inAurelion = !inUnderground && focusX >= 708 && focusX <= 984 && focusZ <= -348;
    const inSylvaris = !inUnderground && focusX >= 1000 && focusX <= 1250 && focusZ <= -244;
    const inAzrakar = !inUnderground && focusX >= 1252 && focusZ <= -244;
    const inFrosthaven = !inUnderground && focusX >= 708 && focusX <= 984 && focusZ > -348 && focusZ <= -128;
    const inDreadmoor = !inUnderground && focusX >= 1000 && focusZ > -244;
    const inIceContinent = !inUnderground && focusX >= 706 && focusX <= 992 && focusZ > -114;
    const inDarkwood = !inUnderground && !inIceContinent && !inDreadmoor && !inSylvaris && !inAzrakar && !inAurelion && !inFrosthaven && focusX >= 438;
    const inAetherport = !inUnderground && !inIceContinent && !inDarkwood && !inDreadmoor && !inSylvaris && !inAzrakar && !inAurelion && !inFrosthaven && focusX >= 295;
    const inPortSolisCoast = !inUnderground && !inIceContinent && !inAetherport && !inDarkwood && !inDreadmoor && !inSylvaris && !inAzrakar && !inAurelion && !inFrosthaven && focusX >= 100;
    const inFrostpeak = !inUnderground && !inIceContinent && !inFrosthaven && focusX <= -30 && focusZ <= -30;
    const inVenomMarsh = !inUnderground && !inPortSolisCoast && !inAetherport && !inDarkwood && !inIceContinent && !inDreadmoor && focusX >= 30 && focusZ <= -30 && focusX < 706;
    const inCaldera =
      !inUnderground &&
      !inPortSolisCoast &&
      !inAetherport &&
      !inDarkwood &&
      !inIceContinent &&
      !inDreadmoor &&
      ((focusX >= 30 && focusZ >= 30) || focusZ >= 40);
    const inRuins = !inUnderground && !inFrostpeak && !inCaldera && focusX <= -36 && Math.abs(focusZ) <= 44;
    const inDesert = !inUnderground && ((focusZ <= -114 && focusX < 706) || inAzrakar);

    const inEgyptTomb = inUnderground && ((focusZ <= -114 && focusX < 706) || (focusX >= 1252 && focusZ <= -244));
    const inRimepeakCave = inUnderground && ((focusX >= 706 && focusX <= 992 && focusZ > -114) || (focusX >= 708 && focusX <= 984 && focusZ > -348 && focusZ <= -128));
    const inCathedral = inUnderground && isInsideForgottenCathedral(focusX, focusZ, this.selfFloor);
    const inReefVault =
      inUnderground &&
      this.selfFloor <= -2 &&
      focusX >= 205 &&
      focusX <= 332 &&
      focusZ >= -80 &&
      focusZ <= 48;
    const desiredFog = inUnderground
      ? inEgyptTomb
        ? _ugEgyptFog
        : inRimepeakCave
        ? _ugRimepeakFog
        : inReefVault
        ? _ugReefFog
        : this.selfFloor <= -5
        ? _ugF5Fog
        : this.selfFloor === -4
        ? _ugF4Fog
        : inCathedral
        ? _ugCathedralFog
        : this.selfFloor === -3
        ? _ugF3Fog
        : this.selfFloor === -2
        ? _ugF2Fog
        : _undergroundFog
      : inDesert
      ? _desertFog
      : inAurelion
      ? _aurelionFog
      : inSylvaris
      ? _sylvarisFog
      : inDreadmoor
      ? _dreadmoorFog
      : inIceContinent || inFrosthaven
      ? _frostpeakFog
      : inDarkwood
      ? _darkwoodFog
      : inAetherport
      ? _aetherportFog
      : inPortSolisCoast
      ? _portSolisFog
      : inFrostpeak
      ? _frostpeakFog
      : inVenomMarsh
      ? _venomMarshFog
      : inCaldera
      ? _calderaFog
      : inRuins
      ? _ruinsFog
      : _dayFog;

    const baseDensity = inUnderground
      ? inEgyptTomb
        ? 0.0096
        : inRimepeakCave
        ? 0.0086
        : inReefVault
        ? 0.0102
        : this.selfFloor <= -5
        ? 0.0118
        : this.selfFloor === -4
        ? 0.0114
        : inCathedral
        ? 0.0110
        : this.selfFloor === -3
        ? 0.0124
        : this.selfFloor === -2
        ? 0.0112
        : 0.0102
      : inAurelion
      ? 0.0052
      : inSylvaris
      ? 0.0072
      : inDreadmoor
      ? 0.0084
      : inIceContinent || inFrosthaven
      ? 0.0068
      : inDarkwood
      ? 0.0114
      : inCaldera
      ? 0.0106
      : inVenomMarsh
      ? 0.0098
      : inFrostpeak
      ? 0.0074
      : inAetherport
      ? 0.0048
      : inRuins
      ? 0.0082
      : 0.0062;

    const fogQualityMult = inUnderground
      ? this.quality === 'low'
        ? 1.12
        : this.quality === 'medium'
        ? 1.06
        : 1.0
      : this.quality === 'low'
      ? 1.55
      : this.quality === 'medium'
      ? 1.18
      : 1.0;
    const desiredDensity =
      baseDensity *
      fogQualityMult *
      VIEW_DISTANCE_PROFILES[this.manualGraphics.viewDistance].fogMult;

    const desiredTint = inUnderground
      ? inEgyptTomb
        ? _ugEgyptSkyTint
        : inRimepeakCave
        ? _ugRimepeakSkyTint
        : inReefVault
        ? _ugReefSkyTint
        : this.selfFloor <= -5
        ? _ugF5SkyTint
        : this.selfFloor === -4
        ? _ugF4SkyTint
        : inCathedral
        ? _ugCathedralSkyTint
        : this.selfFloor === -3
        ? _ugF3SkyTint
        : this.selfFloor === -2
        ? _ugF2SkyTint
        : _caveSkyTint
      : inDesert
      ? _desertSkyTint
      : inAurelion
      ? _aurelionSkyTint
      : inSylvaris
      ? _sylvarisSkyTint
      : inDreadmoor
      ? _dreadmoorSkyTint
      : inIceContinent || inFrosthaven
      ? _frostSkyTint
      : inDarkwood
      ? _darkwoodSkyTint
      : inAetherport
      ? _aetherSkyTint
      : inFrostpeak
      ? _frostSkyTint
      : inVenomMarsh
      ? _venomSkyTint
      : inCaldera
      ? _calderaSkyTint
      : inRuins
      ? _ruinsSkyTint
      : _daySkyTint;

    const desiredSun = inUnderground
      ? inEgyptTomb
        ? _ugEgyptSunCol
        : inRimepeakCave
        ? _ugRimepeakSunCol
        : inReefVault
        ? _ugReefSunCol
        : this.selfFloor <= -5
        ? _ugF5SunCol
        : this.selfFloor === -4
        ? _ugF4SunCol
        : this.selfFloor === -3
        ? _ugF3SunCol
        : this.selfFloor === -2
        ? _ugF2SunCol
        : _ugSunCol
      : inDesert
      ? _desertSunCol
      : inAurelion
      ? _aurelionSunCol
      : inSylvaris
      ? _sylvarisSunCol
      : inDreadmoor
      ? _dreadmoorSunCol
      : inIceContinent || inFrosthaven
      ? _frostSunCol
      : inDarkwood
      ? _darkwoodSunCol
      : inAetherport
      ? _aetherSunCol
      : inPortSolisCoast
      ? _solisSunCol
      : inFrostpeak
      ? _frostSunCol
      : inVenomMarsh
      ? _venomSunCol
      : inCaldera
      ? _calderaSunCol
      : inRuins
      ? _ruinsSunCol
      : _eldoriaSunCol;

    const desiredHemiSky = inUnderground
      ? inEgyptTomb
        ? _ugEgyptHemiSky
        : inRimepeakCave
        ? _ugRimepeakHemiSky
        : inReefVault
        ? _ugReefHemiSky
        : this.selfFloor <= -5
        ? _ugF5HemiSky
        : this.selfFloor === -4
        ? _ugF4HemiSky
        : this.selfFloor === -3
        ? _ugF3HemiSky
        : this.selfFloor === -2
        ? _ugF2HemiSky
        : _ugHemiSky
      : inDesert
      ? _desertHemiSky
      : inAurelion
      ? _aurelionHemiSky
      : inSylvaris
      ? _sylvarisHemiSky
      : inDreadmoor
      ? _dreadmoorHemiSky
      : inIceContinent || inFrosthaven
      ? _frostHemiSky
      : inDarkwood
      ? _darkwoodHemiSky
      : inAetherport
      ? _aetherHemiSky
      : inFrostpeak
      ? _frostHemiSky
      : inVenomMarsh
      ? _venomHemiSky
      : inCaldera
      ? _calderaHemiSky
      : inRuins
      ? _ruinsHemiSky
      : _eldoriaHemiSky;

    const desiredHemiGnd = inUnderground
      ? inEgyptTomb
        ? _ugEgyptHemiGnd
        : inRimepeakCave
        ? _ugF2HemiGnd
        : inReefVault
        ? _ugReefHemiGnd
        : this.selfFloor <= -5
        ? _ugF5HemiGnd
        : this.selfFloor === -4
        ? _ugF4HemiGnd
        : this.selfFloor === -3
        ? _ugF3HemiGnd
        : this.selfFloor === -2
        ? _ugF2HemiGnd
        : _ugHemiGnd
      : inDesert
      ? _desertHemiGnd
      : inAurelion
      ? _aurelionHemiGnd
      : inSylvaris
      ? _sylvarisHemiGnd
      : inDreadmoor
      ? _dreadmoorHemiGnd
      : inIceContinent || inFrosthaven
      ? _frostHemiGnd
      : inDarkwood
      ? _darkwoodHemiGnd
      : inAetherport
      ? _aetherHemiGnd
      : inFrostpeak
      ? _frostHemiGnd
      : inVenomMarsh
      ? _venomHemiGnd
      : inCaldera
      ? _calderaHemiGnd
      : _eldoriaHemiGnd;

    const desiredRim = inUnderground
      ? inRimepeakCave
        ? _frostRimCol
        : inReefVault
        ? _ugReefRimCol
        : this.selfFloor <= -5
        ? _ugF5RimCol
        : this.selfFloor === -4
        ? _ugF4RimCol
        : this.selfFloor === -3
        ? _ugF3RimCol
        : this.selfFloor === -2
        ? _ugF2RimCol
        : inEgyptTomb
        ? _desertRimCol
        : _eldoriaRimCol
      : inDesert
      ? _desertRimCol
      : inAurelion
      ? _aurelionRimCol
      : inSylvaris
      ? _sylvarisRimCol
      : inDreadmoor
      ? _dreadmoorRimCol
      : inIceContinent || inFrosthaven
      ? _frostRimCol
      : inDarkwood
      ? _darkwoodRimCol
      : inAetherport
      ? _aetherRimCol
      : inFrostpeak
      ? _frostRimCol
      : inVenomMarsh
      ? _venomRimCol
      : inCaldera
      ? _calderaRimCol
      : inRuins
      ? _ruinsRimCol
      : _eldoriaRimCol;

    const atmoLerp = 1 - Math.exp(-2.4 * dt);
    _curFog.lerp(desiredFog, atmoLerp);
    _curSkyTint.lerp(desiredTint, atmoLerp);
    _curSunCol.lerp(desiredSun, atmoLerp);
    _curHemiSky.lerp(desiredHemiSky, atmoLerp);
    _curHemiGnd.lerp(desiredHemiGnd, atmoLerp);
    _curRimCol.lerp(desiredRim, atmoLerp);

    this.fog.color.copy(_curFog);
    this.fog.density += (desiredDensity - this.fog.density) * atmoLerp;
    this.skyDome.mat.color.copy(_curSkyTint);
    this.sunLight.color.copy(_curSunCol);
    this.hemiLight.color.copy(_curHemiSky);
    this.hemiLight.groundColor.copy(_curHemiGnd);
    this.rimLight.color.copy(_curRimCol);

    const syncedNowMs = Date.now() + this.serverClockOffsetMs;
    const worldCycleSec = this.dayNightCycleSeconds;
    const syncedCycleElapsedSec = computeServerCycleElapsedSec(syncedNowMs, worldCycleSec);
    const dn = computeDayNightState(syncedCycleElapsedSec, {
      cycleSeconds: worldCycleSec,
      isSurface: this.selfFloor === 0,
      lampsEnabled: this.manualGraphics.lightingAndLamps,
      flickerSec: elapsed,
    });
    this.currentSunOffset = dn.sunOffset;
    this.daylightFactor = this.selfFloor === 0 ? dn.daylight : 0;
    this.surfaceNightMix = this.selfFloor === 0 ? dn.nightMix : 1;
    const nightMix = dn.nightMix;
    const sunsetMix = dn.twilightMix;

    const nbProfile = getNightBrightnessProfile(this.manualGraphics.nightBrightness);
    const cinematicOnNow = this.manualGraphics.cinematicToneAndVignette !== false;
    const desiredExposure = inUnderground
      ? cinematicOnNow
        ? 1.28
        : UNIFIED_GAME_RENDERER_CONFIG.toneMappingExposure
      : cinematicOnNow
      ? UNIFIED_GAME_RENDERER_CONFIG.toneMappingExposure
      : 1.0;
    if (Math.abs(this.renderer.toneMappingExposure - desiredExposure) > 0.005) {
      this.renderer.toneMappingExposure = desiredExposure;
    }
    if (this.vignettePass?.uniforms?.darkness) {
      this.vignettePass.uniforms.darkness.value = cinematicOnNow ? (inUnderground ? 0.08 : 0.14) : 0;
    }
    if (this.biomeGradeEl) {
      const gradeKey = !cinematicOnNow
        ? 'off'
        : inUnderground
        ? inEgyptTomb
          ? 'cave_egypt'
          : inRimepeakCave
          ? 'cave_ice'
          : this.selfFloor === -2
          ? 'cave_reef'
          : this.selfFloor <= -3
          ? 'cave_deep'
          : 'cave_std'
        : inIceContinent
        ? 'surf_ice'
        : inDesert
        ? 'surf_desert'
        : nightMix > 0.55
        ? 'surf_night'
        : 'surf_day';
      if (gradeKey !== this.lastBiomeGradeKey) {
        this.lastBiomeGradeKey = gradeKey;
        const map: Record<string, string> = {
          off: 'none',
          cave_egypt: 'radial-gradient(ellipse at 50% 48%, rgba(255,200,120,0.03) 50%, rgba(28,18,8,0.42) 100%)',
          cave_ice: 'radial-gradient(ellipse at 50% 48%, rgba(120,210,255,0.04) 50%, rgba(8,22,42,0.42) 100%)',
          cave_reef: 'radial-gradient(ellipse at 50% 48%, rgba(56,189,248,0.05) 50%, rgba(6,24,38,0.40) 100%)',
          cave_deep: 'radial-gradient(ellipse at 50% 48%, rgba(249,115,22,0.04) 50%, rgba(24,8,10,0.46) 100%)',
          cave_std: 'radial-gradient(ellipse at 50% 48%, rgba(0,0,0,0) 52%, rgba(8,14,24,0.38) 100%)',
          surf_ice: 'radial-gradient(ellipse at 50% 48%, rgba(186,230,253,0.04) 56%, rgba(12,30,54,0.30) 100%)',
          surf_desert: 'radial-gradient(ellipse at 50% 48%, rgba(251,191,36,0.04) 58%, rgba(36,20,8,0.28) 100%)',
          surf_night: 'radial-gradient(ellipse at 50% 48%, rgba(0,0,0,0) 54%, rgba(8,12,26,0.38) 100%)',
          surf_day: 'radial-gradient(ellipse at 50% 48%, rgba(255,240,210,0.03) 62%, rgba(10,16,24,0.24) 100%)',
        };
        this.biomeGradeEl.style.background = map[gradeKey] || map.surf_day;
        this.biomeGradeEl.style.opacity = gradeKey === 'off' ? '0' : '1';
      }
    }

    const activeLightBudget = this.getCurrentLightBudget();
    if (inUnderground) {
      // Caves keep rich depth-coded moody slate/amber atmosphere while staying clearly readable on mobile
      const noRimComp = !this.rimLight.visible ? 1.26 : 1.0;
      this.sunLight.intensity = nbProfile.caveSunIntensity * noRimComp;
      this.hemiLight.intensity = nbProfile.caveHemiIntensity * noRimComp;
      this.scene.environmentIntensity = 0.3;
      this.caveAmbientLight.color.setHex(
        inEgyptTomb
          ? 0x7a654a
          : inRimepeakCave
          ? 0x4c78a8
          : inReefVault
          ? 0x3b7a8c
          : this.selfFloor <= -5
          ? 0x6b4560
          : this.selfFloor === -4
          ? 0x5c4d78
          : this.selfFloor === -3
          ? 0x73524d
          : 0x516e8f
      );
      this.caveAmbientLight.intensity = nbProfile.caveAmbientIntensity;
      this.rimLight.color.lerp(_nightSun, 0.14);

      // Always-on player-following fill PointLight (9.5 tiles = 19m radius) for caves on every tier/mobile
      this.playerFillLight.color.setHex(
        inEgyptTomb
          ? 0xffdf9e
          : inRimepeakCave
          ? 0x8be2ff
          : inReefVault
          ? 0x8ef5eb
          : this.selfFloor <= -5
          ? 0xffb3c6
          : this.selfFloor === -4
          ? 0xe2ccff
          : this.selfFloor === -3
          ? 0xffc694
          : this.selfFloor === -2
          ? 0xb5e6ff
          : 0xffdeb0
      );
      this.playerFillLight.distance = 19;
      this.playerFillLight.position.set(focusX, focusY + 2.85, focusZ);
      this.playerFillLight.intensity = activeLightBudget.allowPlayerFillLight
        ? nbProfile.cavePlayerFillIntensity * (0.96 + Math.sin(elapsed * 2.4) * 0.04)
        : 0;

      // Pooled nearest 4 (constrained/mobile/low) to 5 (medium/high/ultra) placed cave PointLights
      const poolCap = Math.min(this.cavePointLightPool.length, activeLightBudget.maxCavePointLights);
      const nodes = this.world.caveLightNodesByFloor[this.selfFloor] ?? [];
      if (
        this.selfFloor !== this.lastCavePoolScanFloor ||
        this.frameCount - this.lastCavePoolScanFrame >= 8
      ) {
        this.lastCavePoolScanFloor = this.selfFloor;
        this.lastCavePoolScanFrame = this.frameCount;
        for (let slot = 0; slot < this.cavePointLightPool.length; slot++) {
          this.cavePoolTargets[slot] = null;
          this.cavePoolBestDistSq[slot] = Infinity;
        }
        const maxRangeSq = 36 * 36;
        for (let i = 0; i < nodes.length; i++) {
          const nd = nodes[i];
          const dx = nd.x - focusX;
          const dz = nd.z - focusZ;
          const dSq = dx * dx + dz * dz;
          if (dSq > maxRangeSq) continue;
          // Insert into small sorted top-K (poolCap <= 5, zero heap allocations)
          for (let slot = 0; slot < poolCap; slot++) {
            if (dSq < this.cavePoolBestDistSq[slot]) {
              for (let s = poolCap - 1; s > slot; s--) {
                this.cavePoolBestDistSq[s] = this.cavePoolBestDistSq[s - 1];
                this.cavePoolTargets[s] = this.cavePoolTargets[s - 1];
              }
              this.cavePoolBestDistSq[slot] = dSq;
              this.cavePoolTargets[slot] = nd;
              break;
            }
          }
        }
      }
      const lampsActive = this.manualGraphics.lightingAndLamps;
      for (let slot = 0; slot < this.cavePointLightPool.length; slot++) {
        const pl = this.cavePointLightPool[slot];
        const nd = slot < poolCap && lampsActive ? this.cavePoolTargets[slot] : null;
        if (!nd) {
          pl.intensity = 0;
          continue;
        }
        _torchTarget.set(nd.x, nd.y, nd.z);
        if (pl.position.y < -50 || pl.position.distanceToSquared(_torchTarget) > 64) {
          pl.position.copy(_torchTarget);
        } else {
          pl.position.lerp(_torchTarget, 1 - Math.exp(-8 * dt));
        }
        pl.color.setHex(nd.colorHex);
        pl.distance = nd.distance;
        const flick =
          nd.kind === 'torch' || nd.kind === 'brazier' || nd.kind === 'candle' || nd.kind === 'magma'
            ? 0.92 + Math.sin(elapsed * 8.7 + slot * 2.1) * 0.06 + Math.cos(elapsed * 13.4 + slot) * 0.04
            : 0.95 + Math.sin(elapsed * 2.2 + slot * 1.7) * 0.05;
        pl.intensity = nd.intensity * flick;
      }

      this.playerCaveGlowMesh.visible = true;
      this.playerCaveGlowMesh.position.set(focusX, focusY + 0.055, focusZ);
      this.playerCaveGlowMat.color.setHex(
        inEgyptTomb
          ? 0xffe4ad
          : inRimepeakCave
          ? 0x7dd3fc
          : inReefVault
          ? 0x7ef5eb
          : this.selfFloor <= -5
          ? 0xffb3c6
          : this.selfFloor === -4
          ? 0xe9d5ff
          : this.selfFloor === -3
          ? 0xffccaa
          : this.selfFloor === -2
          ? 0xbae6fd
          : 0xffe8c2
      );
      this.playerCaveGlowMat.opacity =
        Math.max(nbProfile.playerCaveGlowOpacity, 0.36) * (0.94 + Math.sin(elapsed * 2.8) * 0.06);
    } else {
      this.sunLight.color
        .lerp(_nightSun, nightMix * nbProfile.sunTintLerp)
        .lerp(_dawnSun, sunsetMix * (inDesert ? 0.34 : 0.28));
      this.sunLight.intensity =
        (inDesert ? 2.42 : 2.32) * (nbProfile.minSunFloor + dn.daylight * (1 - nbProfile.minSunFloor)) +
        sunsetMix * 0.12;
      this.hemiLight.color.lerp(_nightHemiSky, nightMix * nbProfile.hemiSkyTintLerp);
      this.hemiLight.groundColor.lerp(_nightFog, nightMix * nbProfile.hemiGndTintLerp);
      const baseHemi = inDesert ? 0.90 : 0.86;
      this.hemiLight.intensity = baseHemi * (1 - nightMix * (1 - nbProfile.hemiRetain));
      this.scene.environmentIntensity = 0.3 + 0.28 * dn.daylight;
      this.caveAmbientLight.color.setHex(0x5273a0);
      this.caveAmbientLight.intensity = nbProfile.surfaceNightAmbientIntensity * nightMix;
      this.playerFillLight.color.setHex(0xdde8ff);
      this.playerFillLight.distance = 16;
      this.playerFillLight.position.set(focusX, focusY + 2.85, focusZ);
      this.playerFillLight.intensity = activeLightBudget.allowPlayerFillLight
        ? nightMix * 1.45
        : 0;
      for (let slot = 0; slot < this.cavePointLightPool.length; slot++) {
        this.cavePointLightPool[slot].intensity = 0;
      }
      this.rimLight.color
        .lerp(_nightSun, nightMix * 0.44)
        .lerp(_dawnSun, sunsetMix * 0.14);
      this.fog.color
        .lerp(_nightFog, nightMix * nbProfile.fogTintLerp)
        .lerp(_dawnSun, sunsetMix * 0.12);
      this.skyDome.mat.color
        .lerp(_nightFog, nightMix * nbProfile.skyTintLerp)
        .lerp(_dawnSun, sunsetMix * 0.16);
      const nightGlowOpacity = nbProfile.playerNightGlowOpacity * nightMix;
      this.playerCaveGlowMesh.visible = nightGlowOpacity > 0.015;
      if (this.playerCaveGlowMesh.visible) {
        this.playerCaveGlowMesh.position.set(focusX, focusY + 0.045, focusZ);
        this.playerCaveGlowMat.color.setHex(0xd6e6ff);
        this.playerCaveGlowMat.opacity = nightGlowOpacity;
      }
    }

    // Position visible sun, moon, and twinkling stars around focus point on surface
    if (this.selfFloor === 0) {
      this.celestialGroup.visible = true;
      this.celestialGroup.position.set(focusX, 0, focusZ);
      this.sunDisc.position.set(dn.sunOffset.x * 3.8, Math.max(-18, (dn.daylight - 0.32) * 145), -130);
      this.sunDisc.visible = dn.daylight > 0.22;
      this.sunDisc.lookAt(this.camera.position);
      this.moonDisc.position.set(dn.moonOffset.x, dn.moonOffset.y, dn.moonOffset.z);
      this.moonDisc.visible = dn.moonOffset.y > -6;
      this.moonDisc.lookAt(this.camera.position);
      this.starMat.opacity = dn.starOpacity * (0.86 + Math.sin(elapsed * 2.1) * 0.14);
      this.starField.visible = dn.starOpacity > 0.02;
    } else {
      this.celestialGroup.visible = false;
    }

    // Drive shared emissive materials for windows, street lamps, braziers & torches
    this.libs.litWindowMat.emissiveIntensity = dn.windowGlow;
    this.libs.lanternGlowMat.emissiveIntensity = dn.lanternGlow;
    this.libs.flameGlowMat.emissiveIntensity = dn.flameGlow;
    if (this.world.lanternPoolMat) {
      this.world.lanternPoolMat.opacity = dn.lampPoolOpacity;
    }
    if (this.world.instancedFlames) {
      this.world.instancedFlames.mesh.visible = this.manualGraphics.lightingAndLamps;
    }
    if (this.world.caveLampGroups) {
      const grp = this.world.caveLampGroups[this.selfFloor];
      if (grp) grp.visible = this.manualGraphics.lightingAndLamps;
    }
    const regionMood: AmbientRegionMood = inDesert
      ? 'desert'
      : inAurelion
      ? 'aurelion'
      : inSylvaris
      ? 'sylvaris'
      : inDreadmoor
      ? 'dreadmoor'
      : inIceContinent || inFrosthaven
      ? 'frostpeak'
      : inDarkwood
      ? 'darkwood'
      : inAetherport
      ? 'aetherport'
      : inPortSolisCoast
      ? 'solis'
      : inFrostpeak
      ? 'frostpeak'
      : inVenomMarsh
      ? 'marsh'
      : inCaldera
      ? 'caldera'
      : inRuins
      ? 'ruins'
      : 'eldoria';
    this.ambientLife?.update(
      focusX,
      focusZ,
      elapsed,
      this.selfFloor === 0,
      inDesert,
      nightMix,
      _curSkyTint,
      regionMood,
      this.selfFloor,
      {
        ambientLife: this.manualGraphics.ambientLife,
        weather: this.manualGraphics.weather,
      },
      this.smoothedDt
    );
    this.bloodDecals.update(dt, this.selfFloor, this.getBloodMode());
    // Keep rim light active underground on every tier so monster silhouettes always separate from cave walls
    this.rimLight.visible = this.selfFloor < 0 || (!this.safeModeActive && this.profile.rimLight);
    this.rimLight.intensity =
      this.selfFloor < 0
        ? nbProfile.caveRimIntensity
        : 0.62 * (1 - nightMix * (1 - nbProfile.rimNightMin));

    // 3. Smoothly update all player rigs with floor filter, distance/frustum culling, shared contact shadows & shadow gating
    const cullDistSq = this.profile.actorCullDist * this.profile.actorCullDist;
    const shadowDistSq = this.profile.actorShadowDist * this.profile.actorShadowDist;
    const monsterShadowDist = Math.min(this.profile.actorShadowDist, 14);
    const monsterShadowDistSq = monsterShadowDist * monsterShadowDist;
    const monsterShadowOffSq =
      monsterShadowDist > 0 ? (monsterShadowDist + 2.8) * (monsterShadowDist + 2.8) : 0;
    const shadowOffSq =
      this.profile.actorShadowDist > 0
        ? (this.profile.actorShadowDist + 3.2) * (this.profile.actorShadowDist + 3.2)
        : 0;
    const animLodSq = this.profile.animLodDist * this.profile.animLodDist;
    const animFarLodSq = (this.profile.animLodDist * 1.65) * (this.profile.animLodDist * 1.65);
    const shadowsEnabled = this.renderer.shadowMap.enabled && shadowDistSq > 0 && !this.autoShadowsDisabled;
    const monsterShadowsEnabled = shadowsEnabled && !this.autoMonsterShadowsDisabled && monsterShadowDistSq > 0;
    const wallNow = Date.now();
    let visibleCount = 0;
    let shadowIdx = 0;

    let inActiveCombat = false;
    let isBossPresent = false;
    const frameNetLatency = this.latencyProvider();
    const adaptiveInterpDelayMs = computeRemoteInterpDelayMs(
      frameNetLatency.pingMs,
      frameNetLatency.jitterMs
    );

    for (const [id, entry] of this.playerRigs) {
      const isDead = entry.data.hp <= 0;
      const pFloor = normalizeFloor(entry.data.floor);
      if (id === this.selfId) {
        entry.rig.group.visible = true;
        entry.rig.group.position.copy(this.selfPos);
        entry.rig.group.rotation.y = this.selfRotY;
        if (entry.shadowsActive !== shadowsEnabled) {
          setRigShadowCasting(entry.rig, shadowsEnabled);
          entry.shadowsActive = shadowsEnabled;
        }
        if (entry.hitStopTimer > 0) {
          entry.hitStopTimer = Math.max(0, entry.hitStopTimer - dt);
        }
        const animDt = entry.hitStopTimer > 0 ? 0 : dt;
        const selfArmorTier = this.resolveArmorTier(entry.data.armorId);
        this.animateRig(
          entry.rig,
          selfAnimMoving,
          selfMoveSpeed,
          isDead,
          elapsed,
          animDt,
          entry.hitFlashColor,
          1,
          0,
          selfArmorTier
        );
        if (!isDead && (Math.abs(entry.knockbackX) > 0.002 || Math.abs(entry.knockbackZ) > 0.002)) {
          const decay = Math.exp(-16 * dt);
          entry.knockbackX *= decay;
          entry.knockbackZ *= decay;
          const cosR = Math.cos(-this.selfRotY);
          const sinR = Math.sin(-this.selfRotY);
          entry.rig.body.position.x = entry.knockbackX * cosR - entry.knockbackZ * sinR;
          entry.rig.body.position.z = entry.knockbackX * sinR + entry.knockbackZ * cosR;
        } else {
          entry.knockbackX = 0;
          entry.knockbackZ = 0;
          entry.rig.body.position.x = 0;
          entry.rig.body.position.z = 0;
        }
        const stepIdx = Math.floor(entry.rig.animPhase / Math.PI);
        if (!isDead && entry.rig.moveBlend > 0.25 && stepIdx !== entry.lastStepIndex) {
          entry.lastStepIndex = stepIdx;
          const tile = getTileAtWorld(this.selfPos.x, this.selfPos.z, this.selfFloor);
          if (
            tile.kind !== this.lastFootTileKind &&
            (tile.kind === 'floor_wood' || this.lastFootTileKind === 'floor_wood')
          ) {
            soundEngine.playDoorCreak();
          }
          this.lastFootTileKind = tile.kind;
          const zId = this.cachedAudioZone;
          const isFrostBiome =
            zId === 'frostpeak' ||
            zId === 'frozen_harbor' ||
            zId === 'glacial_ridge' ||
            zId === 'frostwood_forest' ||
            zId === 'frozen_citadel_ruins' ||
            zId === 'rimepeak_caverns' ||
            zId === 'frost_sanctum';
          const isDesertBiome = zId === 'north_desert' || zId === 'egypt';
          const isShoreWater =
            tile.kind === 'water' ||
            ((zId === 'solis_shores' || zId === 'solis_cove' || zId === 'eldoria_harbor') &&
              (getTileAtWorld(this.selfPos.x + 1.2, this.selfPos.z, this.selfFloor).kind === 'water' ||
                getTileAtWorld(this.selfPos.x - 1.2, this.selfPos.z, this.selfFloor).kind === 'water' ||
                getTileAtWorld(this.selfPos.x, this.selfPos.z + 1.2, this.selfFloor).kind === 'water' ||
                getTileAtWorld(this.selfPos.x, this.selfPos.z - 1.2, this.selfFloor).kind === 'water'));
          const surfaceHint: 'snow' | 'water' | undefined = isShoreWater
            ? 'water'
            : isFrostBiome && tile.kind !== 'floor_wood' && tile.kind !== 'cobble'
            ? 'snow'
            : undefined;
          const puffSurface =
            surfaceHint === 'water'
              ? 'water'
              : surfaceHint === 'snow'
              ? 'snow'
              : tile.kind === 'sandstone' || (isDesertBiome && tile.kind === 'dirt')
              ? 'sand'
              : tile.kind === 'grass'
              ? 'grass'
              : tile.kind === 'dirt' || tile.kind === 'basalt'
              ? 'dirt'
              : 'stone';
          this.vfx.spawnFootstepPuff(
            this.selfPos.x,
            this.selfPos.y,
            this.selfPos.z,
            puffSurface,
            selfArmorTier
          );
          soundEngine.playFootstep(
            tile.kind,
            entry.rig.runBlend > 0.3,
            selfArmorTier,
            Boolean(entry.data.shieldId),
            this.selfPos.x,
            this.selfPos.z,
            true,
            surfaceHint
          );
        }
        visibleCount++;
        this.lodCounts.lod0++;
        shadowIdx = this.pushPooledContactShadow(shadowIdx, this.selfPos.x, this.selfPos.y, this.selfPos.z, 0.78);
      } else {
        const g = entry.rig.group;
        if (pFloor !== this.selfFloor) {
          g.visible = false;
          const aura = this.buffAuras.get(id);
          if (aura) {
            aura.hasteRing.visible = false;
            aura.shieldShell.visible = false;
          }
          continue;
        }
        const interpSample = sampleInterpolatedEntity(entry.snapshots, now, {
          interpDelayMs: adaptiveInterpDelayMs,
        });
        const targetX = interpSample ? interpSample.x : entry.data.x;
        const targetZ = interpSample ? interpSample.z : entry.data.z;
        const targetRotY = interpSample ? interpSample.rotY : entry.data.rotY;
        const dx = targetX - focusX;
        const dz = targetZ - focusZ;
        const distSq = dx * dx + dz * dz;

        if (distSq > cullDistSq) {
          g.position.set(targetX, groundHeightAt(targetX, targetZ, pFloor), targetZ);
          g.visible = false;
          this.lodCounts.culled++;
          continue;
        }

        const ty = groundHeightAt(targetX, targetZ, pFloor);
        const dampedPos = dampRemoteRenderPosition(
          g.position.x,
          g.position.y,
          g.position.z,
          targetX,
          ty,
          targetZ,
          dt,
          Boolean(interpSample?.snapped)
        );
        g.position.set(dampedPos.x, dampedPos.y, dampedPos.z);
        if (interpSample?.snapped) {
          g.rotation.y = targetRotY;
        } else {
          g.rotation.y = dampAngle(g.rotation.y, targetRotY, 16, dt);
        }

        _cullSphere.center.set(g.position.x, g.position.y + 1.3, g.position.z);
        _cullSphere.radius = 2.6;
        const nextShadowsActive = shadowsEnabled && (entry.shadowsActive ? distSq <= shadowOffSq : distSq <= shadowDistSq);
        const inView = _frustum.intersectsSphere(_cullSphere);
        if (!inView && !nextShadowsActive) {
          g.visible = false;
          this.lodCounts.culled++;
          continue;
        }

        g.visible = true;
        visibleCount++;
        this.lodCounts.lod0++;
        shadowIdx = this.pushPooledContactShadow(shadowIdx, g.position.x, g.position.y, g.position.z, 0.78);
        if (entry.shadowsActive !== nextShadowsActive) {
          setRigShadowCasting(entry.rig, nextShadowsActive);
          entry.shadowsActive = nextShadowsActive;
        }

        const animMotion = stepEntityAnimMotion(
          entry.speed,
          entry.animMoving,
          interpSample ? interpSample.speed : 0,
          interpSample ? interpSample.moving : Boolean(entry.data.moving),
          dt
        );
        entry.speed = animMotion.speed;
        entry.animMoving = animMotion.moving;
        if (entry.hitStopTimer > 0) {
          entry.hitStopTimer = Math.max(0, entry.hitStopTimer - dt);
        }
        const urgentAnim = isDead || entry.rig.attackAnim > 0 || entry.rig.hitAnim > 0 || entry.hitStopTimer > 0;
        if (!urgentAnim && distSq > animLodSq) {
          entry.animAccumDt += dt;
          if (((this.frameCount + entry.animTickOffset) & 1) === 0) {
            this.animateRig(entry.rig, entry.animMoving, entry.speed, isDead, elapsed, entry.animAccumDt, entry.hitFlashColor);
            entry.animAccumDt = 0;
          }
        } else {
          const animDt = entry.hitStopTimer > 0 ? 0 : dt + entry.animAccumDt;
          this.animateRig(entry.rig, entry.animMoving, entry.speed, isDead, elapsed, animDt, entry.hitFlashColor);
          entry.animAccumDt = 0;
        }
        if (!isDead && (Math.abs(entry.knockbackX) > 0.002 || Math.abs(entry.knockbackZ) > 0.002)) {
          const decay = Math.exp(-16 * dt);
          entry.knockbackX *= decay;
          entry.knockbackZ *= decay;
          const cosR = Math.cos(-g.rotation.y);
          const sinR = Math.sin(-g.rotation.y);
          entry.rig.body.position.x = entry.knockbackX * cosR - entry.knockbackZ * sinR;
          entry.rig.body.position.z = entry.knockbackX * sinR + entry.knockbackZ * cosR;
        } else {
          entry.knockbackX = 0;
          entry.knockbackZ = 0;
          entry.rig.body.position.x = 0;
          entry.rig.body.position.z = 0;
        }
      }

      // Sync persistent Haste, Mana Shield, Iron Bastion & Sacred Sanctuary buff auras (zero per-frame closures)
      let hasIronBastion = false;
      let hasSacredWard = false;
      const conds = entry.data.conditions;
      if (!isDead && conds && conds.length > 0) {
        for (let ci = 0; ci < conds.length; ci++) {
          const c = conds[ci];
          if (c.expiresAt > wallNow) {
            if (c.id === 'iron_stance') hasIronBastion = true;
            else if (c.id === 'sacred_ward') hasSacredWard = true;
          }
        }
      }
      const hasHaste = !isDead && (entry.data.hasteUntil > wallNow || entry.data.bootsId === 'boots_of_haste' || hasSacredWard);
      const hasShield = !isDead && (entry.data.manaShieldUntil > wallNow || hasIronBastion);
      let aura = this.buffAuras.get(id);
      if ((hasHaste || hasShield) && !aura && entry.rig.group.visible) {
        const hasteRing = new THREE.Mesh(_sharedHasteRingGeo, _sharedHasteRingMat);
        hasteRing.rotation.x = -Math.PI / 2;
        const shieldShell = new THREE.Mesh(_sharedShieldShellGeo, _sharedShieldShellMat);
        this.scene.add(hasteRing, shieldShell);
        aura = { hasteRing, shieldShell };
        this.buffAuras.set(id, aura);
      }
      if (aura) {
        const rigPos = entry.rig.group.position;
        aura.hasteRing.visible = entry.rig.group.visible && hasHaste;
        if (aura.hasteRing.visible) {
          aura.hasteRing.material = hasSacredWard ? _sharedSacredRingMat : _sharedHasteRingMat;
          aura.hasteRing.position.set(rigPos.x, rigPos.y + 0.12, rigPos.z);
          aura.hasteRing.rotation.z = elapsed * 4.5;
          const hs = 0.94 + Math.sin(elapsed * 7) * 0.08;
          aura.hasteRing.scale.set(hs, hs, 1);
        }
        aura.shieldShell.visible = entry.rig.group.visible && hasShield;
        if (aura.shieldShell.visible) {
          aura.shieldShell.material = hasIronBastion ? _sharedIronShellMat : _sharedShieldShellMat;
          aura.shieldShell.position.set(rigPos.x, rigPos.y + 1.25, rigPos.z);
          aura.shieldShell.rotation.y = elapsed * 1.6;
        }
      }
    }

    // 4. Reset reusable distant monster batch queues (zero per-frame heap allocations)
    for (let bi = 0; bi < this.monsterBatchKeys.length; bi++) {
      const b = this.monsterBatches.get(this.monsterBatchKeys[bi]);
      if (b) {
        b.entries.length = 0;
        b.inst.count = 0;
        b.inst.visible = false;
      }
    }

    // Smoothly update all monsters with Floor Filter, Distance + Frustum Culling, Animation LOD, Instanced LOD1/LOD2 Batching & Shadow Gating
    for (const [id, entry] of this.monsterRigs) {
      const g = entry.rig.group;
      const mFloor = normalizeFloor(entry.data.floor);
      if (mFloor !== this.selfFloor) {
        g.visible = false;
        continue;
      }
      const isDead = entry.data.state === 'dead';
      if (isDead) {
        if (entry.deathTimer > 0 && entry.deathTimer < 1.35) {
          entry.deathTimer += dt;
          const dx = g.position.x - focusX;
          const dz = g.position.z - focusZ;
          if (dx * dx + dz * dz <= cullDistSq) {
            g.visible = true;
            visibleCount++;
            if (entry.rig.lod) {
              entry.rig.lod.visible = true;
              entry.rig.body.visible = true;
              if (entry.rig.lod1Object) entry.rig.lod1Object.visible = false;
              if (entry.rig.lod2Object) entry.rig.lod2Object.visible = false;
            }
            this.animateRig(entry.rig, false, 0, true, elapsed, dt, entry.hitFlashColor, 0, 0);
          } else {
            g.visible = false;
          }
        } else {
          g.visible = false;
        }
        continue;
      }

      const interpSample = sampleInterpolatedEntity(entry.snapshots, now, {
        interpDelayMs: adaptiveInterpDelayMs,
      });
      const targetX = interpSample ? interpSample.x : entry.data.x;
      const targetZ = interpSample ? interpSample.z : entry.data.z;
      const targetRotY = interpSample ? interpSample.rotY : entry.data.rotY;
      const dx = targetX - focusX;
      const dz = targetZ - focusZ;
      const distSq = dx * dx + dz * dz;
      const isSelected = id === this.selectedTargetId;

      if (
        (entry.data.targetPlayerId === this.selfId || isSelected) &&
        distSq <= 260 &&
        (entry.data.state === 'chase' || entry.data.state === 'attack')
      ) {
        inActiveCombat = true;
        const tplId = entry.data.templateId;
        if (
          tplId === 'cyclops_titan' ||
          tplId === 'shadow_demon' ||
          tplId === 'dragon_hatchling' ||
          tplId === 'necropolis_lich' ||
          tplId === 'elder_wyrm' ||
          tplId === 'charybdis_kraken' ||
          tplId === 'frost_giant_ymir' ||
          tplId === 'broodmother_queen' ||
          tplId === 'dread_lord_valthor' ||
          tplId === 'pyre_lord_ignaroth' ||
          tplId === 'aether_orc_warlord'
        ) {
          isBossPresent = true;
        }
      }

      if (distSq > cullDistSq && !isSelected) {
        g.position.set(targetX, groundHeightAt(targetX, targetZ, mFloor), targetZ);
        g.visible = false;
        this.lodCounts.culled++;
        continue;
      }

      const targetGroundY = groundHeightAt(targetX, targetZ, mFloor);
      const dampedM = dampRemoteRenderPosition(
        g.position.x,
        g.position.y,
        g.position.z,
        targetX,
        targetGroundY,
        targetZ,
        dt,
        Boolean(interpSample?.snapped)
      );
      g.position.set(dampedM.x, dampedM.y, dampedM.z);
      if (interpSample?.snapped) {
        g.rotation.y = targetRotY;
      } else {
        g.rotation.y = dampAngle(g.rotation.y, targetRotY, 14, dt);
      }

      _cullSphere.center.set(g.position.x, g.position.y + 1.2 * entry.rig.baseScale, g.position.z);
      _cullSphere.radius = 2.8 * entry.rig.baseScale;
      const nextShadowsActive =
        monsterShadowsEnabled &&
        (entry.shadowsActive ? distSq <= monsterShadowOffSq : distSq <= monsterShadowDistSq);
      const inView = isSelected || _frustum.intersectsSphere(_cullSphere);
      if (!inView && !nextShadowsActive) {
        g.visible = false;
        this.lodCounts.culled++;
        continue;
      }

      g.visible = true;
      visibleCount++;
      shadowIdx = this.pushPooledContactShadow(
        shadowIdx,
        g.position.x,
        g.position.y,
        g.position.z,
        0.92 * entry.rig.baseScale
      );

      let monsterLodLevel = 0;
      if (entry.rig.lod) {
        entry.rig.lod.visible = true;
        entry.rig.lod.update(this.camera);
        monsterLodLevel = entry.rig.lod.getCurrentLevel();
      }
      if (monsterLodLevel === 0) this.lodCounts.lod0++;
      else if (monsterLodLevel === 1) this.lodCounts.lod1++;
      else this.lodCounts.lod2++;

      if (entry.shadowsActive !== nextShadowsActive) {
        setRigShadowCasting(entry.rig, nextShadowsActive);
        entry.shadowsActive = nextShadowsActive;
      }

      const hpRatio = entry.data.maxHp > 0 ? entry.data.hp / entry.data.maxHp : 1;
      const tileKind = getTileAtWorld(g.position.x, g.position.z, mFloor).kind;
      const wetnessTarget = tileKind === 'water' ? 0.45 : 0;

      // Queue distant static-pose LOD1/LOD2 monsters for InstancedMesh batching when repeated
      if (monsterLodLevel > 0 && !isSelected && entry.rig.hitAnim <= 0 && entry.rig.attackAnim <= 0) {
        const lodMeshObj = monsterLodLevel === 1 ? entry.rig.lod1Object : entry.rig.lod2Object;
        if (lodMeshObj instanceof THREE.Mesh) {
          const bKey = monsterLodLevel === 1 ? entry.lodKey1 : entry.lodKey2;
          let batch = this.monsterBatches.get(bKey);
          if (!batch) {
            const inst = new THREE.InstancedMesh(
              lodMeshObj.geometry,
              lodMeshObj.material as THREE.Material,
              MAX_BATCHED_MONSTERS_PER_GROUP
            );
            inst.frustumCulled = false;
            inst.castShadow = false;
            inst.receiveShadow = false;
            this.scene.add(inst);
            batch = { inst, entries: [] };
            this.monsterBatches.set(bKey, batch);
            this.monsterBatchKeys.push(bKey);
          }
          if (batch.entries.length < MAX_BATCHED_MONSTERS_PER_GROUP) {
            batch.entries.push(entry);
          }
        }
        entry.animAccumDt = 0;
        continue;
      }

      const animMotion = stepEntityAnimMotion(
        entry.speed,
        entry.animMoving,
        interpSample ? interpSample.speed : 0,
        interpSample ? interpSample.moving : entry.data.state === 'chase',
        dt
      );
      entry.speed = animMotion.speed;
      entry.animMoving = animMotion.moving;
      const moved = entry.animMoving;
      if (entry.hitStopTimer > 0) {
        entry.hitStopTimer = Math.max(0, entry.hitStopTimer - dt);
      }
      const urgentAnim = isSelected || entry.rig.attackAnim > 0 || entry.rig.hitAnim > 0 || entry.hitStopTimer > 0;

      // Subtle predator head-tracking toward player when close, alive, and not mid-attack
      if (this.selfId && entry.data.hp > 0 && entry.rig.head) {
        let targetYaw = 0;
        if (distSq < 324 && entry.rig.attackAnim <= 0.01) {
          const desiredWorldYaw = Math.atan2(
            this.selfPos.x - g.position.x,
            this.selfPos.z - g.position.z
          );
          let relYaw = desiredWorldYaw - g.rotation.y;
          while (relYaw > Math.PI) relYaw -= Math.PI * 2;
          while (relYaw < -Math.PI) relYaw += Math.PI * 2;
          targetYaw = Math.max(-0.52, Math.min(0.52, relYaw));
        }
        const curYaw = entry.rig.realisticHeadYaw ?? 0;
        entry.rig.realisticHeadYaw = curYaw + (targetYaw - curYaw) * (1 - Math.exp(-7 * dt));
      }

      if (monsterLodLevel > 0 && !urgentAnim) {
        if (entry.rig.hitAnim > 0) entry.rig.hitAnim = Math.max(0, entry.rig.hitAnim - dt * 4.5);
        if (entry.rig.attackAnim > 0) entry.rig.attackAnim = Math.max(0, entry.rig.attackAnim - dt * 3.4);
        entry.animAccumDt = 0;
      } else if (!urgentAnim && distSq > animFarLodSq) {
        entry.animAccumDt += dt;
        if ((this.frameCount + entry.animTickOffset) % 3 === 0) {
          this.animateRig(entry.rig, moved, entry.speed, false, elapsed, entry.animAccumDt, entry.hitFlashColor, hpRatio, wetnessTarget);
          entry.animAccumDt = 0;
        }
      } else if (!urgentAnim && distSq > animLodSq) {
        entry.animAccumDt += dt;
        if (((this.frameCount + entry.animTickOffset) & 1) === 0) {
          this.animateRig(entry.rig, moved, entry.speed, false, elapsed, entry.animAccumDt, entry.hitFlashColor, hpRatio, wetnessTarget);
          entry.animAccumDt = 0;
        }
      } else {
        const animDt = entry.hitStopTimer > 0 ? 0 : dt + entry.animAccumDt;
        this.animateRig(entry.rig, moved, entry.speed, false, elapsed, animDt, entry.hitFlashColor, hpRatio, wetnessTarget);
        entry.animAccumDt = 0;
      }

      if (Math.abs(entry.knockbackX) > 0.002 || Math.abs(entry.knockbackZ) > 0.002) {
        const decay = Math.exp(-16 * dt);
        entry.knockbackX *= decay;
        entry.knockbackZ *= decay;
        const cosR = Math.cos(-g.rotation.y);
        const sinR = Math.sin(-g.rotation.y);
        entry.rig.body.position.x = entry.knockbackX * cosR - entry.knockbackZ * sinR;
        entry.rig.body.position.z = entry.knockbackX * sinR + entry.knockbackZ * cosR;
      } else {
        entry.knockbackX = 0;
        entry.knockbackZ = 0;
        entry.rig.body.position.x = 0;
        entry.rig.body.position.z = 0;
      }

      // Pulse lightweight boss/elite aura ring (zero per-frame allocations)
      const auraObj = g.userData.bossAura as THREE.Mesh | undefined;
      if (auraObj && auraObj.visible) {
        const baseScale = (auraObj.userData.baseScale as number) || 1.15;
        const pulse = baseScale * (0.94 + Math.sin(elapsed * 3.8 + entry.animTickOffset) * 0.08);
        auraObj.scale.set(pulse, pulse, 1);
        auraObj.rotation.z = elapsed * 0.85;
      }

      // Boss footsteps & sparse ambient creature vocalization
      if (moved && entry.speed > 0.5 && monsterLodLevel === 0) {
        const mStepIdx = Math.floor(entry.rig.animPhase / Math.PI);
        if (mStepIdx !== entry.lastStepIndex) {
          entry.lastStepIndex = mStepIdx;
          soundEngine.playMonsterStep(entry.data.templateId, g.position.x, g.position.z);
        }
      }
      if (now >= entry.nextIdleSoundAt && distSq <= 169) {
        entry.nextIdleSoundAt = now + 8500 + Math.random() * 6500;
        soundEngine.playMonsterIdle(id, entry.data.templateId, g.position.x, g.position.z);
      }
    }

    // Flush distant repeated LOD1/LOD2 monster batches (>= 2 identical creatures -> 1 draw call)
    for (let bi = 0; bi < this.monsterBatchKeys.length; bi++) {
      const batch = this.monsterBatches.get(this.monsterBatchKeys[bi]);
      if (!batch) continue;
      const count = batch.entries.length;
      if (count >= 2) {
        for (let i = 0; i < count; i++) {
          const be = batch.entries[i];
          if (be.rig.lod) be.rig.lod.visible = false;
          _batchDummy.position.copy(be.rig.group.position);
          _batchDummy.rotation.set(0, be.rig.group.rotation.y, 0);
          _batchDummy.scale.setScalar(be.rig.baseScale);
          _batchDummy.updateMatrix();
          batch.inst.setMatrixAt(i, _batchDummy.matrix);
        }
        batch.inst.count = count;
        batch.inst.instanceMatrix.needsUpdate = true;
        batch.inst.visible = true;
      }
    }

    // Distance/Frustum cull World NPCs on active floor + push pooled contact shadow
    for (let i = 0; i < this.world.npcRigs.length; i++) {
      const npc = this.world.npcRigs[i];
      if (npc.floor !== this.selfFloor) {
        npc.group.visible = false;
        continue;
      }
      const dx = npc.x - focusX;
      const dz = npc.z - focusZ;
      const distSq = dx * dx + dz * dz;
      if (distSq > cullDistSq) {
        npc.group.visible = false;
        this.lodCounts.culled++;
        continue;
      }
      _cullSphere.center.set(npc.x, npc.group.position.y + 1.2, npc.z);
      _cullSphere.radius = 2.4;
      if (!_frustum.intersectsSphere(_cullSphere)) {
        npc.group.visible = false;
        this.lodCounts.culled++;
        continue;
      }
      npc.group.visible = true;
      if (this.selfId && distSq <= 30.25) {
        const desiredNpcYaw = Math.atan2(focusX - npc.x, focusZ - npc.z);
        npc.group.rotation.y = dampAngle(npc.group.rotation.y, desiredNpcYaw, 6, dt);
      } else if (Math.abs(wrapAngleRad(npc.group.rotation.y - npc.baseRotY)) > 0.003) {
        npc.group.rotation.y = dampAngle(npc.group.rotation.y, npc.baseRotY, 4.5, dt);
      }
      this.lodCounts.lod0++;
      shadowIdx = this.pushPooledContactShadow(shadowIdx, npc.x, npc.group.position.y, npc.z, 0.78);
    }

    // Distance-cull, floor-filter, render static ground/dropped items & cap active beams
    this.lootSparkleAccum += dt;
    const emitSparkleNow = this.lootSparkleAccum >= 0.28;
    if (emitSparkleNow) {
      this.lootSparkleAccum = 0;
    }
    this.lootBeamCandidates.length = 0;
    for (const bag of this.lootMeshes.values()) {
      if (normalizeFloor(bag.data.floor) !== this.selfFloor) {
        bag.group.visible = false;
        bag.beam.visible = false;
        continue;
      }
      const dx = bag.group.position.x - focusX;
      const dz = bag.group.position.z - focusZ;
      const dSq = dx * dx + dz * dz;
      const inRange = dSq <= cullDistSq;
      bag.group.visible = inRange;
      if (inRange) {
        const isHovered = bag.data.id === this.hoveredEntityId;
        const resolvedDropId = this.resolveBagDropItemId(bag.data);
        const isDroppedVisual = Boolean(resolvedDropId || bag.data.isDroppedItem);

        // Static rarity ring (no spinning or pulsing animation), sized cleanly around enlarged items
        const isSelectedForMove = this.movePlaceMode && this.movePlaceSelectedBagId === bag.data.id;
        bag.ring.rotation.z = 0;
        const baseRingScale = isDroppedVisual ? 1.32 : 1.0;
        const rs =
          baseRingScale *
          (this.selfFloor < 0 ? 1.08 : 1.0) *
          (isSelectedForMove ? 1.15 : isHovered ? 1.1 : 1.0);
        bag.ring.scale.set(rs, rs, 1);
        const rMat = bag.ring.material as THREE.MeshBasicMaterial;
        if (rMat && typeof rMat.opacity === 'number') {
          rMat.opacity = isSelectedForMove
            ? 0.98
            : isHovered
            ? 0.95
            : bag.data.isPlayerCorpse
            ? 0.88
            : this.selfFloor < 0
            ? 0.82
            : bag.data.hasRare || bag.data.items.length >= 2 || bag.data.gold >= 40
            ? 0.78
            : isDroppedVisual
            ? 0.64
            : 0.56;
        }

        if (isDroppedVisual) {
          // Completely static resting item — zero spin, zero bob, zero pulse
          bag.popTimer = 0;
          bag.itemVisual.position.y = bag.baseVisualY;
          bag.itemVisual.rotation.y = 0;
          bag.itemVisual.scale.setScalar(bag.baseScale * (isHovered ? 1.08 : 1.0));
        } else {
          let popY = 0;
          let popScale = 1;
          if (bag.popTimer > 0) {
            bag.popTimer = Math.max(0, bag.popTimer - dt);
            const t = 1 - bag.popTimer / 0.36;
            popY = Math.sin(t * Math.PI) * 0.42;
            popScale = 1 + Math.sin(t * Math.PI) * 0.24;
          }
          bag.itemVisual.position.y = bag.baseVisualY + popY;
          bag.itemVisual.rotation.y = 0;
          bag.itemVisual.scale.setScalar(bag.baseScale * (isHovered ? 1.1 : 1.0) * popScale);
        }

        const hasItemOrRare = Boolean(resolvedDropId || bag.data.isPlayerCorpse || bag.data.hasRare);
        bag.beam.visible = false;
        if (hasItemOrRare) {
          this.lootBeamCandidates.push({ beam: bag.beam, dSq, hasItemOrRare });
        }

        // Only emit subtle sparkles for rare/rich monster corpses; dropped items rest completely still
        if (!isDroppedVisual && emitSparkleNow && dSq < 900 && Math.random() < 0.65) {
          this.vfx.spawnLootSparkle(
            bag.group.position.x,
            bag.group.position.y,
            bag.group.position.z,
            Boolean(bag.data.hasRare) || bag.data.items.length >= 2 || bag.data.gold >= 40
          );
        }
        visibleCount++;
      } else {
        bag.beam.visible = false;
      }
    }
    if (this.lootBeamCandidates.length > 0) {
      if (this.lootBeamCandidates.length > 24) {
        this.lootBeamCandidates.sort((a, b) => a.dSq - b.dSq);
      }
      const beamLimit = Math.min(24, this.lootBeamCandidates.length);
      for (let i = 0; i < beamLimit; i++) {
        this.lootBeamCandidates[i].beam.visible = true;
      }
    }

    this.contactShadowInst.count = shadowIdx;
    if (shadowIdx > 0) {
      this.contactShadowInst.instanceMatrix.needsUpdate = true;
    }

    this.visibleEntitiesCount = visibleCount;

    // Sync Spatial Audio Listener, Zone Ambience, Torch Crackle, Cave Reverb & Adaptive Music (zero heap alloc)
    if (
      this.selfFloor !== this.lastZoneQueryFloor ||
      Math.abs(focusX - this.lastZoneQueryX) >= 1.2 ||
      Math.abs(focusZ - this.lastZoneQueryZ) >= 1.2 ||
      (this.frameCount & 7) === 0
    ) {
      this.lastZoneQueryX = focusX;
      this.lastZoneQueryZ = focusZ;
      this.lastZoneQueryFloor = this.selfFloor;
      this.cachedAudioZone = getZoneAt(focusX, focusZ, this.selfFloor);
      this.cachedAudioLandmark = getLandmarkAt(focusX, focusZ, this.selfFloor);
    }
    soundEngine.updateFrame(
      focusX,
      focusZ,
      this.camYaw,
      this.cachedAudioZone,
      this.cachedAudioLandmark,
      inActiveCombat,
      isBossPresent,
      nearestTorchDistSq
    );

    // 5. Update Multi-Layer Target Selection Ring (color-coded for monsters, bosses, players)
    let targetPos: THREE.Vector3 | null = null;
    let targetScale = 1.0;
    let outerColor = 0xef4444;
    let innerColor = 0xf87171;
    if (this.selectedTargetId) {
      const tm = this.monsterRigs.get(this.selectedTargetId);
      if (tm && tm.data.state !== 'dead' && tm.rig.group.visible) {
        targetPos = tm.rig.group.position;
        targetScale = Math.max(0.85, Math.min(2.1, tm.rig.baseScale));
        const isBoss = Boolean(tm.data.isBoss || MONSTER_TEMPLATES[tm.data.templateId]?.isBoss);
        if (isBoss) {
          outerColor = 0xfbbf24;
          innerColor = 0xfde047;
        }
      } else {
        const tp = this.playerRigs.get(this.selectedTargetId);
        if (tp && tp.rig.group.visible) {
          targetPos = tp.rig.group.position;
          outerColor = 0xf43f5e;
          innerColor = 0xfb7185;
        }
      }
    }
    if (targetPos) {
      this.targetRing.visible = true;
      this.targetRing.position.set(targetPos.x, targetPos.y + 0.08, targetPos.z);
      const pulse = (1 + Math.sin(elapsed * 5.8) * 0.065) * targetScale;
      this.targetRing.scale.set(pulse, 1, pulse);
      this.targetOuterMat.color.setHex(outerColor);
      this.targetInnerMat.color.setHex(innerColor);
      this.targetInnerMat.opacity = 0.28 + Math.sin(elapsed * 5.8) * 0.1;
    } else {
      this.targetRing.visible = false;
    }

    // 6. Update 3D Quest Guidance Arrow & Glowing Target Beacon
    if (this.questGuideTarget && this.selfId) {
      const qFloor = normalizeFloor(this.questGuideTarget.floor);
      const qtx = this.questGuideTarget.x;
      const qtz = this.questGuideTarget.z;
      const qdx = qtx - this.selfPos.x;
      const qdz = qtz - this.selfPos.z;
      const qDist = Math.hypot(qdx, qdz);
      const sameFloor = qFloor === this.selfFloor;
      const isNear = sameFloor && qDist <= 3.2;

      if (!isNear && qDist > 0.05) {
        const dirX = qdx / qDist;
        const dirZ = qdz / qDist;
        const bob = Math.sin(elapsed * 4.2) * 0.16;
        this.questArrowGroup.visible = true;
        this.questArrowGroup.position.set(
          this.selfPos.x + dirX * 0.55,
          this.selfPos.y + 3.05 + bob,
          this.selfPos.z + dirZ * 0.55
        );
        this.questArrowGroup.rotation.y = Math.atan2(qdx, qdz);
        this.questArrowGroup.rotation.x = Math.sin(elapsed * 4.2) * 0.08;
      } else {
        this.questArrowGroup.visible = false;
      }

      if (sameFloor && (isNear || qDist <= 28)) {
        this.questBeaconGroup.visible = true;
        const groundY = groundHeightAt(qtx, qtz, qFloor);
        this.questBeaconGroup.position.set(qtx, groundY, qtz);
        const beaconScale = isNear ? 1.0 : 0.78;
        this.questBeaconGroup.scale.setScalar(beaconScale);
        this.questBeaconDiamond.rotation.y = elapsed * 2.4;
        this.questBeaconDiamond.position.y = 2.75 + Math.sin(elapsed * 4.0) * 0.22;
        const rPulse = 1 + Math.sin(elapsed * 5.2) * 0.12;
        this.questBeaconRing.scale.set(rPulse, rPulse, 1);
      } else {
        this.questBeaconGroup.visible = false;
      }
    } else {
      this.questArrowGroup.visible = false;
      this.questBeaconGroup.visible = false;
    }

    // Flush strike-timed melee impacts in sync with attacker swing apex
    if (this.pendingMeleeImpacts.length > 0) {
      let writeIdx = 0;
      for (let i = 0; i < this.pendingMeleeImpacts.length; i++) {
        const item = this.pendingMeleeImpacts[i];
        item.remainingS -= dt;
        if (item.remainingS <= 0) {
          if (item.floor === this.selfFloor) {
            const { isSelfSource, isSelfTarget } = this.getSelfRelation(item.fx);
            const targetTpl = item.fx.targetId ? this.monsterRigs.get(item.fx.targetId)?.data.templateId : undefined;
            this.vfx.spawnImpactBurst(item.fx, item.toGroundY, item.toY, item.aimYaw, targetTpl);
            soundEngine.playCombatEffect(item.fx, isSelfSource, isSelfTarget);
            this.applyTargetHitReaction(item.fx, isSelfSource, isSelfTarget);
            this.pushFloatingCombatText(item.fx, item.toY);
          }
        } else {
          this.pendingMeleeImpacts[writeIdx++] = item;
        }
      }
      this.pendingMeleeImpacts.length = writeIdx;
    }

    // 7. Update Pooled Combat VFX System (Instanced Particles, Projectiles, Shockwaves, Cast Glows & Lights)
    try {
      this.vfx.update(dt, this.handleVfxImpact);
    } catch (err) {
      if (now - this.lastTickErrorAt > 3000) {
        this.lastTickErrorAt = now;
        console.warn('VFX update skipped this frame:', err);
      }
    }

    // 8. Render Shared HiDPI Canvas2D Nameplates, Health Bars & Floating Combat Text (zero React re-renders)
    this.renderActiveFrame();
    if (this.overlayCtx && this.overlayCanvas && !this.showcaseActive) {
      try {
        this.renderOverlayCanvas(dt, elapsed);
      } catch (err) {
        if (now - this.lastTickErrorAt > 3000) {
          this.lastTickErrorAt = now;
          console.warn('Overlay render skipped this frame:', err);
        }
      }
    } else if (
      (this.overlayListeners.size > 0 || this.callbacks.onOverlayFrame) &&
      now - this.lastOverlayEmit >= this.profile.overlayIntervalMs
    ) {
      const stepSec = Math.min(0.15, (now - this.lastOverlayEmit) / 1000 || 0.055);
      this.lastOverlayEmit = now;
      this.emitProjectedOverlays(stepSec);
    }
    this.samplePerf(now);
    this.stepBackgroundPreload(now, this.lastTickCpuMs);
    this.lastTickCpuMs = performance.now() - now;
    } catch (err) {
      if (now - this.lastTickErrorAt > 2000) {
        this.lastTickErrorAt = now;
        console.error('Render loop frame error caught (skipping frame safely):', err);
      }
      this.renderActiveFrame();
    } finally {
      if (!this.disposed && !this.paused && !this.contextLost) {
        if (this.isSoftwareGl) {
          this.afterDraw(this.tick);
        } else {
          this.frameId = requestAnimationFrame(this.tick);
        }
      }
    }
  };

  private acquireNameplateSlot(idx: number): NameplateItem {
    let slot = this.overlayNameplatePool[idx];
    if (!slot) {
      slot = {
        id: '',
        kind: 'monster',
        name: '',
        hpRatio: 1,
        displayHpRatio: 1,
        hitFlash: 0,
        isTarget: false,
        isHovered: false,
        screenX: 0,
        screenY: 0,
        camDist: 20,
        priority: 0,
        scale: 1,
        drawX: 0,
        drawY: 0,
        barW: 44,
        barH: 5,
        fontSize: 11,
        alpha: 1,
        showName: true,
        showLevel: false,
        showBar: true,
      };
      this.overlayNameplatePool.push(slot);
    }
    return slot;
  }

  private renderOverlayCanvas(dt: number, elapsed: number) {
    const canvas = this.overlayCanvas;
    const ctx = this.overlayCtx;
    if (!canvas || !ctx) return;

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    const maxOverlayDpr =
      this.quality === 'low' ? 1 : this.isMobileDevice ? 1.25 : this.profile.maxDpr;
    const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, maxOverlayDpr));
    const targetBufW = Math.round(w * dpr);
    const targetBufH = Math.round(h * dpr);
    if (canvas.width !== targetBufW || canvas.height !== targetBufH) {
      canvas.width = targetBufW;
      canvas.height = targetBufH;
    }

    const mode = this.nameplateSettings.mode;
    const largeMobile = this.nameplateSettings.largeMobile;
    const labelDistSq = this.profile.labelDist * this.profile.labelDist;
    const bossDistSq = (this.profile.labelDist * 1.45) * (this.profile.labelDist * 1.45);
    const nowMs = Date.now();
    const camX = this.camera.position.x;
    const camY = this.camera.position.y;
    const camZ = this.camera.position.z;
    const refDist = Math.max(12, this.cameraSettings.cameraDistance || 22);

    const activeItems = this.overlayNameplateActive;
    activeItems.length = 0;
    let poolIdx = 0;

    if (mode !== 'off') {
      // Monsters
      for (const [id, entry] of this.monsterRigs) {
        if (entry.data.state === 'dead' || !entry.rig.group.visible) continue;
        const gx = entry.rig.group.position.x;
        const gy = entry.rig.group.position.y;
        const gz = entry.rig.group.position.z;
        const isTarget = id === this.selectedTargetId;
        const isHovered = id === this.hoveredEntityId;
        const tpl = MONSTER_TEMPLATES[entry.data.templateId];
        const isBoss = Boolean(entry.data.isBoss || tpl?.isBoss);
        const dx = gx - this.selfPos.x;
        const dz = gz - this.selfPos.z;
        const dSq = dx * dx + dz * dz;
        if (!isTarget && !isHovered && dSq > (isBoss ? bossDistSq : labelDistSq)) continue;

        const hpRatio = entry.data.maxHp > 0 ? Math.max(0, Math.min(1, entry.data.hp / entry.data.maxHp)) : 0;
        const kind: NameplateEntityKind = isBoss ? 'boss' : 'monster';
        if (!shouldIncludeNameplate(mode, { kind, isTarget, isHovered, hpRatio })) continue;

        _projVec.set(gx, gy + 2.55 * entry.rig.baseScale, gz);
        _projVec.project(this.camera);
        if (_projVec.z > 1 || _projVec.z < -1) continue;

        const drain = this.hpDrainTracker.update(id, hpRatio, dt, nowMs);
        const slot = this.acquireNameplateSlot(poolIdx++);
        slot.id = id;
        slot.kind = kind;
        slot.name = entry.data.name;
        slot.vocation = undefined;
        slot.guildTag = undefined;
        slot.sub = undefined;
        slot.level = entry.data.level;
        slot.hpRatio = hpRatio;
        slot.displayHpRatio = drain.displayRatio;
        slot.hitFlash = drain.hitFlash;
        slot.isElite = !isBoss && (entry.data.level >= 75 || entry.data.templateId.includes('elite'));
        slot.isTarget = isTarget;
        slot.isHovered = isHovered;
        slot.isPartyMember = false;
        slot.skull = 'none';
        slot.respawnProtected = false;
        slot.disconnected = false;
        slot.screenX = ((_projVec.x + 1) * 0.5) * w;
        slot.screenY = ((-_projVec.y + 1) * 0.5) * h;
        slot.camDist = Math.hypot(gx - camX, gy - camY, gz - camZ);
        activeItems.push(slot);
      }

      // Players (including self, with distinct highlight!)
      for (const [id, entry] of this.playerRigs) {
        if (!entry.rig.group.visible) continue;
        const isSelf = id === this.selfId;
        const gx = entry.rig.group.position.x;
        const gy = entry.rig.group.position.y;
        const gz = entry.rig.group.position.z;
        const isTarget = id === this.selectedTargetId;
        const isHovered = id === this.hoveredEntityId;
        if (!isSelf && !isTarget && !isHovered) {
          const dx = gx - this.selfPos.x;
          const dz = gz - this.selfPos.z;
          if (dx * dx + dz * dz > labelDistSq * 1.25) continue;
        }
        const hpRatio = entry.data.maxHp > 0 ? Math.max(0, Math.min(1, entry.data.hp / entry.data.maxHp)) : 1;
        const kind: NameplateEntityKind = isSelf ? 'self' : 'player';
        if (!shouldIncludeNameplate(mode, { kind, isTarget, isHovered, hpRatio })) continue;

        _projVec.set(gx, gy + 2.68, gz);
        _projVec.project(this.camera);
        if (_projVec.z > 1 || _projVec.z < -1) continue;

        const drain = this.hpDrainTracker.update(id, hpRatio, dt, nowMs);
        const slot = this.acquireNameplateSlot(poolIdx++);
        slot.id = id;
        slot.kind = kind;
        slot.name = entry.data.name;
        slot.vocation = entry.data.vocation;
        slot.guildTag = entry.data.guildTag || undefined;
        slot.sub = undefined;
        slot.level = entry.data.level;
        slot.hpRatio = hpRatio;
        slot.displayHpRatio = drain.displayRatio;
        slot.hitFlash = drain.hitFlash;
        slot.isElite = false;
        slot.isTarget = isTarget;
        slot.isHovered = isHovered;
        slot.isPartyMember = Boolean(
          !isSelf && this.selfPartyId && entry.data.partyId && entry.data.partyId === this.selfPartyId
        );
        slot.skull = entry.data.skull || 'none';
        slot.respawnProtected = Boolean(
          entry.data.respawnProtectedUntil && entry.data.respawnProtectedUntil > nowMs
        );
        slot.disconnected = Boolean(entry.data.disconnected);
        slot.screenX = ((_projVec.x + 1) * 0.5) * w;
        slot.screenY = ((-_projVec.y + 1) * 0.5) * h;
        slot.camDist = Math.hypot(gx - camX, gy - camY, gz - camZ);
        activeItems.push(slot);
      }

      // NPCs (cyan name + sleek thin cyan bar)
      for (let i = 0; i < WORLD_NPC_LABELS.length; i++) {
        const npc = WORLD_NPC_LABELS[i];
        if (npc.floor !== this.selfFloor) continue;
        const isHovered = npc.id === this.hoveredEntityId;
        const dx = npc.x - this.selfPos.x;
        const dz = npc.z - this.selfPos.z;
        if (!isHovered && dx * dx + dz * dz > labelDistSq) continue;
        if (!shouldIncludeNameplate(mode, { kind: 'npc', isTarget: false, isHovered, hpRatio: 1 })) continue;

        _projVec.set(npc.x, npc.y, npc.z);
        _projVec.project(this.camera);
        if (_projVec.z > 1 || _projVec.z < -1) continue;

        const slot = this.acquireNameplateSlot(poolIdx++);
        slot.id = npc.id;
        slot.kind = 'npc';
        slot.name = npc.name;
        slot.vocation = undefined;
        slot.guildTag = undefined;
        slot.sub = npc.sub;
        slot.level = undefined;
        slot.hpRatio = 1;
        slot.displayHpRatio = 1;
        slot.hitFlash = 0;
        slot.isElite = false;
        slot.isTarget = false;
        slot.isHovered = isHovered;
        slot.isPartyMember = false;
        slot.skull = 'none';
        slot.respawnProtected = false;
        slot.disconnected = false;
        slot.screenX = ((_projVec.x + 1) * 0.5) * w;
        slot.screenY = ((-_projVec.y + 1) * 0.5) * h;
        slot.camDist = Math.hypot(npc.x - camX, npc.y - camY, npc.z - camZ);
        activeItems.push(slot);
      }

      // Ground Dropped Items & Rare Loot Bags (hovered + nearest 4 within 6.5m, no clutter)
      this.nearbyLootOverlayCandidates.length = 0;
      for (const [id, bag] of this.lootMeshes) {
        if (!bag.group.visible || normalizeFloor(bag.data.floor) !== this.selfFloor) continue;
        const resolvedDropId = this.resolveBagDropItemId(bag.data);
        const isHovered = id === this.hoveredEntityId;
        if (!resolvedDropId && !isHovered && !bag.data.hasRare && !bag.data.isPlayerCorpse) continue;
        const gx = bag.group.position.x;
        const gy = bag.group.position.y;
        const gz = bag.group.position.z;
        const dx = gx - this.selfPos.x;
        const dz = gz - this.selfPos.z;
        const dSq = dx * dx + dz * dz;
        if (!isHovered && dSq > 42.25) continue;
        if (isHovered && dSq > 576) continue;
        const itemDef = resolvedDropId ? ITEMS[resolvedDropId] : undefined;
        const labelName = itemDef
          ? bag.data.items?.[0]?.qty && bag.data.items[0].qty > 1
            ? `${itemDef.name} x${bag.data.items[0].qty}`
            : itemDef.name
          : bag.data.monsterName || 'Loot Bag';
        const rarity: ItemRarity | undefined = itemDef?.rarity ?? (bag.data.hasRare ? 'epic' : undefined);
        this.nearbyLootOverlayCandidates.push({
          id,
          name: labelName,
          rarity,
          gx,
          gy,
          gz,
          dSq,
          isHovered,
        });
      }
      if (this.nearbyLootOverlayCandidates.length > 0) {
        this.nearbyLootOverlayCandidates.sort((a, b) => {
          if (a.isHovered !== b.isHovered) return a.isHovered ? -1 : 1;
          return a.dSq - b.dSq;
        });
        const lootLabelCap = Math.min(5, this.nearbyLootOverlayCandidates.length);
        for (let i = 0; i < lootLabelCap; i++) {
          const lc = this.nearbyLootOverlayCandidates[i];
          if (!lc.isHovered && i >= 4) break;
          _projVec.set(lc.gx, lc.gy + 1.08, lc.gz);
          _projVec.project(this.camera);
          if (_projVec.z > 1 || _projVec.z < -1) continue;
          const slot = this.acquireNameplateSlot(poolIdx++);
          slot.id = lc.id;
          slot.kind = 'loot';
          slot.name = lc.name;
          slot.vocation = undefined;
          slot.rarity = lc.rarity;
          slot.guildTag = undefined;
          slot.sub = undefined;
          slot.level = undefined;
          slot.hpRatio = 1;
          slot.displayHpRatio = 1;
          slot.hitFlash = 0;
          slot.isElite = false;
          slot.isTarget = false;
          slot.isHovered = lc.isHovered;
          slot.isPartyMember = false;
          slot.skull = 'none';
          slot.respawnProtected = false;
          slot.disconnected = false;
          slot.screenX = ((_projVec.x + 1) * 0.5) * w;
          slot.screenY = ((-_projVec.y + 1) * 0.5) * h;
          slot.camDist = Math.hypot(lc.gx - camX, lc.gy - camY, lc.gz - camZ);
          activeItems.push(slot);
        }
      }

      solveNameplateLayout(activeItems, w, h, refDist, largeMobile);
      if ((this.frameCount & 15) === 0) {
        this.hpDrainTracker.prune(nowMs);
      }
    }

    // Floating Damage & Heal Numbers (always active when showDamageNumbers is on, even if bars are 'off')
    const activeFloaters = this.overlayFloaterActive;
    activeFloaters.length = 0;
    let fPoolIdx = 0;
    const floaterBaseScale = largeMobile ? 1.18 : 1.0;
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.age += dt;
      if (f.age >= f.duration) {
        this.floaters.splice(i, 1);
        continue;
      }
      const rise = f.age * 1.65;
      _projVec.set(f.worldX, f.worldY + rise, f.worldZ);
      _projVec.project(this.camera);
      if (_projVec.z <= 1 && _projVec.z >= -1) {
        let fSlot = this.overlayFloaterPool[fPoolIdx++];
        if (!fSlot) {
          fSlot = {
            text: '',
            color: '#fff',
            variant: 'normal',
            screenX: 0,
            screenY: 0,
            age: 0,
            duration: 1,
            scale: 1,
          };
          this.overlayFloaterPool.push(fSlot);
        }
        fSlot.text = f.text;
        fSlot.color = f.color;
        fSlot.variant = f.variant;
        fSlot.screenX = ((_projVec.x + 1) * 0.5) * w;
        fSlot.screenY = ((-_projVec.y + 1) * 0.5) * h;
        fSlot.age = f.age;
        fSlot.duration = f.duration;
        fSlot.scale = floaterBaseScale;
        fSlot.sizeScale = f.sizeScale ?? 1;
        fSlot.critBurst = f.critBurst;
        activeFloaters.push(fSlot);
      }
    }

    // Speech Bubbles
    const activeSpeech = this.overlaySpeechActive;
    activeSpeech.length = 0;
    let sPoolIdx = 0;
    for (let i = this.speechBubbles.length - 1; i >= 0; i--) {
      const b = this.speechBubbles[i];
      b.age += dt;
      if (b.age >= b.duration) {
        this.speechBubbles.splice(i, 1);
        continue;
      }
      const pEntry = this.playerRigs.get(b.entityId);
      if (!pEntry || !pEntry.rig.group.visible) continue;
      _projVec.set(
        pEntry.rig.group.position.x,
        pEntry.rig.group.position.y + 3.25,
        pEntry.rig.group.position.z
      );
      _projVec.project(this.camera);
      if (_projVec.z <= 1 && _projVec.z >= -1) {
        let sSlot = this.overlaySpeechPool[sPoolIdx++];
        if (!sSlot) {
          sSlot = { text: '', isSpellWords: false, screenX: 0, screenY: 0, alpha: 1 };
          this.overlaySpeechPool.push(sSlot);
        }
        sSlot.text = b.text;
        sSlot.isSpellWords = b.isSpellWords;
        sSlot.screenX = ((_projVec.x + 1) * 0.5) * w;
        sSlot.screenY = ((-_projVec.y + 1) * 0.5) * h;
        sSlot.alpha = Math.min(1, Math.max(0, (b.duration - b.age) * 1.4));
        activeSpeech.push(sSlot);
      }
    }

    // Quest Guide Badge & Edge Arrow
    let questGuide: OverlayQuestDraw | null = null;
    if (this.questGuideTarget && this.selfId) {
      const qtx = this.questGuideTarget.x;
      const qtz = this.questGuideTarget.z;
      const qFloor = normalizeFloor(this.questGuideTarget.floor);
      const qDist = Math.hypot(qtx - this.selfPos.x, qtz - this.selfPos.z);
      const distMeters = Math.round(qDist);
      const nearTarget = qFloor === this.selfFloor && qDist <= 3.2;

      let arrowLabelPos: { screenX: number; screenY: number } | null = null;
      if (!nearTarget && this.questArrowGroup.visible) {
        _projVec.set(
          this.questArrowGroup.position.x,
          this.questArrowGroup.position.y + 0.62,
          this.questArrowGroup.position.z
        );
        _projVec.project(this.camera);
        if (_projVec.z <= 1 && _projVec.z >= -1) {
          arrowLabelPos = {
            screenX: ((_projVec.x + 1) * 0.5) * w,
            screenY: ((-_projVec.y + 1) * 0.5) * h,
          };
        }
      }

      let edgeArrow: OverlayQuestDraw['edgeArrow'] = null;
      if (!nearTarget) {
        const qty = groundHeightAt(qtx, qtz, qFloor) + 1.5;
        _projVec.set(qtx, qty, qtz);
        _projVec.project(this.camera);
        const behind = _projVec.z > 1;
        const ndcX = behind ? -_projVec.x : _projVec.x;
        const ndcY = behind ? -_projVec.y : _projVec.y;
        const offScreen = behind || Math.abs(ndcX) > 0.88 || Math.abs(ndcY) > 0.88;
        if (offScreen) {
          const cx = w * 0.5;
          const cy = h * 0.5;
          const vx = ndcX;
          const vy = -ndcY;
          const len = Math.hypot(vx, vy) || 1;
          const ux = vx / len;
          const uy = vy / len;
          const maxLeft = cx - 34;
          const maxRight = w - 34 - cx;
          const maxTop = cy - 78;
          const maxBottom = h - 118 - cy;
          const txScale = ux > 0.0001 ? maxRight / ux : ux < -0.0001 ? maxLeft / -ux : 1e9;
          const tyScale = uy > 0.0001 ? maxBottom / uy : uy < -0.0001 ? maxTop / -uy : 1e9;
          const tEdge = Math.max(0, Math.min(txScale, tyScale));
          edgeArrow = {
            screenX: cx + ux * tEdge,
            screenY: cy + uy * tEdge,
            angleDeg: (Math.atan2(uy, ux) * 180) / Math.PI,
            distMeters,
          };
        }
      }
      questGuide = { distMeters, nearTarget, arrowLabelPos, edgeArrow };
    }

    drawNameplateOverlay(ctx, w, h, dpr, activeItems, activeFloaters, activeSpeech, questGuide, elapsed);
  }

  private emitProjectedOverlays(dtStep: number) {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const labelDistSq = this.profile.labelDist * this.profile.labelDist;
    const labels: ProjectedLabel[] = [];

    for (const [id, entry] of this.monsterRigs) {
      if (entry.data.state === 'dead' || !entry.rig.group.visible) continue;
      const dx = entry.rig.group.position.x - this.selfPos.x;
      const dz = entry.rig.group.position.z - this.selfPos.z;
      if (dx * dx + dz * dz > labelDistSq && id !== this.selectedTargetId) continue;
      _projVec.set(
        entry.rig.group.position.x,
        entry.rig.group.position.y + 2.55 * entry.rig.baseScale,
        entry.rig.group.position.z
      );
      _projVec.project(this.camera);
      if (_projVec.z > 1) continue;
      labels.push({
        id,
        name: entry.data.name,
        sub: `Lv ${entry.data.level}`,
        hpRatio: entry.data.maxHp > 0 ? entry.data.hp / entry.data.maxHp : 0,
        color: id === this.selectedTargetId ? '#ef4444' : '#f87171',
        screenX: ((_projVec.x + 1) * 0.5) * w,
        screenY: ((-_projVec.y + 1) * 0.5) * h,
        isTarget: id === this.selectedTargetId,
      });
    }

    const nowMs = Date.now();
    for (const [id, entry] of this.playerRigs) {
      if (id === this.selfId || !entry.rig.group.visible) continue;
      _projVec.set(entry.rig.group.position.x, entry.rig.group.position.y + 2.65, entry.rig.group.position.z);
      _projVec.project(this.camera);
      if (_projVec.z > 1) continue;
      const prefix = entry.data.guildTag ? `[${entry.data.guildTag}] ` : '';
      const sk = entry.data.skull || 'none';
      const labelColor =
        sk === 'black'
          ? '#a855f7'
          : sk === 'red'
          ? '#ef4444'
          : sk === 'white'
          ? '#f8fafc'
          : '#38bdf8';
      labels.push({
        id,
        name: `${prefix}${entry.data.name}`,
        sub: `Lv ${entry.data.level}`,
        hpRatio: entry.data.maxHp > 0 ? entry.data.hp / entry.data.maxHp : 1,
        color: labelColor,
        screenX: ((_projVec.x + 1) * 0.5) * w,
        screenY: ((-_projVec.y + 1) * 0.5) * h,
        isTarget: id === this.selectedTargetId,
        skull: sk,
        respawnProtected: Boolean(entry.data.respawnProtectedUntil && entry.data.respawnProtectedUntil > nowMs),
        disconnected: Boolean(entry.data.disconnected),
      });
    }

    for (let i = 0; i < WORLD_NPC_LABELS.length; i++) {
      const npc = WORLD_NPC_LABELS[i];
      if (npc.floor !== this.selfFloor) continue;
      const dx = npc.x - this.selfPos.x;
      const dz = npc.z - this.selfPos.z;
      if (dx * dx + dz * dz > labelDistSq) continue;
      _projVec.set(npc.x, npc.y, npc.z);
      _projVec.project(this.camera);
      if (_projVec.z > 1) continue;
      labels.push({
        id: npc.id,
        name: npc.name,
        sub: npc.sub,
        hpRatio: 1,
        color: npc.color,
        screenX: ((_projVec.x + 1) * 0.5) * w,
        screenY: ((-_projVec.y + 1) * 0.5) * h,
        isTarget: false,
      });
    }

    const activeFloaters: FloatingCombatText[] = this.floaters.length > 0 ? [] : _emptyFloaters;
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.age += dtStep;
      if (f.age >= f.duration) {
        this.floaters.splice(i, 1);
        continue;
      }
      _projVec.set(f.worldX, f.worldY + f.age * 1.45, f.worldZ);
      _projVec.project(this.camera);
      if (_projVec.z <= 1) {
        f.screenX = ((_projVec.x + 1) * 0.5) * w;
        f.screenY = ((-_projVec.y + 1) * 0.5) * h;
        activeFloaters.push({ ...f });
      }
    }

    let questGuide: QuestGuideProjection | null = null;
    if (this.questGuideTarget && this.selfId) {
      const qtx = this.questGuideTarget.x;
      const qtz = this.questGuideTarget.z;
      const qFloor = normalizeFloor(this.questGuideTarget.floor);
      const qDist = Math.hypot(qtx - this.selfPos.x, qtz - this.selfPos.z);
      const distMeters = Math.round(qDist);
      const nearTarget = qFloor === this.selfFloor && qDist <= 3.2;

      let arrowLabelPos: { screenX: number; screenY: number } | null = null;
      if (!nearTarget && this.questArrowGroup.visible) {
        _projVec.set(
          this.questArrowGroup.position.x,
          this.questArrowGroup.position.y + 0.62,
          this.questArrowGroup.position.z
        );
        _projVec.project(this.camera);
        if (_projVec.z <= 1) {
          arrowLabelPos = {
            screenX: ((_projVec.x + 1) * 0.5) * w,
            screenY: ((-_projVec.y + 1) * 0.5) * h,
          };
        }
      }

      let edgeArrow: QuestGuideProjection['edgeArrow'] = null;
      if (!nearTarget) {
        const qty = groundHeightAt(qtx, qtz, qFloor) + 1.5;
        _projVec.set(qtx, qty, qtz);
        _projVec.project(this.camera);
        const behind = _projVec.z > 1;
        const ndcX = behind ? -_projVec.x : _projVec.x;
        const ndcY = behind ? -_projVec.y : _projVec.y;
        const offScreen = behind || Math.abs(ndcX) > 0.88 || Math.abs(ndcY) > 0.88;
        if (offScreen) {
          const cx = w * 0.5;
          const cy = h * 0.5;
          const vx = ndcX;
          const vy = -ndcY;
          const len = Math.hypot(vx, vy) || 1;
          const ux = vx / len;
          const uy = vy / len;
          const maxLeft = cx - 34;
          const maxRight = w - 34 - cx;
          const maxTop = cy - 78;
          const maxBottom = h - 118 - cy;
          const txScale = ux > 0.0001 ? maxRight / ux : ux < -0.0001 ? maxLeft / -ux : 1e9;
          const tyScale = uy > 0.0001 ? maxBottom / uy : uy < -0.0001 ? maxTop / -uy : 1e9;
          const tEdge = Math.max(0, Math.min(txScale, tyScale));
          edgeArrow = {
            screenX: cx + ux * tEdge,
            screenY: cy + uy * tEdge,
            angleDeg: (Math.atan2(uy, ux) * 180) / Math.PI,
            distMeters,
            label: this.questGuideTarget.label,
          };
        }
      }

      questGuide = {
        distMeters,
        nearTarget,
        arrowLabelPos,
        edgeArrow,
      };
    }

    const activeBubbles: FloatingSpeechBubble[] = this.speechBubbles.length > 0 ? [] : _emptyBubbles;
    for (let i = this.speechBubbles.length - 1; i >= 0; i--) {
      const b = this.speechBubbles[i];
      b.age += dtStep;
      if (b.age >= b.duration) {
        this.speechBubbles.splice(i, 1);
        continue;
      }
      const pEntry = this.playerRigs.get(b.entityId);
      if (!pEntry || !pEntry.rig.group.visible) continue;
      _projVec.set(
        pEntry.rig.group.position.x,
        pEntry.rig.group.position.y + 3.05,
        pEntry.rig.group.position.z
      );
      _projVec.project(this.camera);
      if (_projVec.z <= 1) {
        b.screenX = ((_projVec.x + 1) * 0.5) * w;
        b.screenY = ((-_projVec.y + 1) * 0.5) * h;
        activeBubbles.push({ ...b });
      }
    }

    this.callbacks.onOverlayFrame?.(labels, activeFloaters, questGuide, activeBubbles);
    for (const listener of this.overlayListeners) {
      listener(labels, activeFloaters, questGuide, activeBubbles);
    }
  }

  public dispose() {
    this.disposed = true;
    this.timer.dispose();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    if (this.pmremTimerId) clearTimeout(this.pmremTimerId);
    if (this.compileTimerId) clearTimeout(this.compileTimerId);
    this.overlayListeners.clear();
    this.perfListeners.clear();
    this.effectsQualityListeners.clear();
    this.autoQualityListeners.clear();

    if (
      typeof window !== 'undefined' &&
      (window as unknown as { __eternalGameEngine?: GameEngine }).__eternalGameEngine === this
    ) {
      delete (window as unknown as { __eternalGameEngine?: GameEngine }).__eternalGameEngine;
    }

    const dom = this.renderer.domElement;
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    dom.removeEventListener('webglcontextrestored', this.onContextRestored);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    dom.removeEventListener('touchstart', this.onTouchStart);
    dom.removeEventListener('touchmove', this.onTouchMove);
    dom.removeEventListener('touchend', this.onTouchEnd);
    dom.removeEventListener('mousedown', this.onMouseDown);
    dom.removeEventListener('mouseleave', this.onMouseLeave);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);

    this.disposeCinematicPass(this.ssaoPass);
    this.disposeCinematicPass(this.ssrPass);
    this.disposeCinematicPass(this.godRaysPass);
    this.ssaoPass = null;
    this.ssrPass = null;
    this.godRaysPass = null;
    this.disposeCsm();

    if (this.previewRig) {
      this.scene.remove(this.previewRig.group);
      disposeActorRig(this.previewRig, this.libs);
      this.previewRig = null;
    }
    for (const entry of this.playerRigs.values()) {
      disposeActorRig(entry.rig, this.libs);
    }
    this.playerRigs.clear();
    for (const entry of this.monsterRigs.values()) {
      disposeActorRig(entry.rig, this.libs);
    }
    this.monsterRigs.clear();
    for (const batch of this.monsterBatches.values()) {
      this.scene.remove(batch.inst);
      batch.inst.dispose();
    }
    this.monsterBatches.clear();
    this.monsterBatchKeys.length = 0;
    for (const bag of this.lootMeshes.values()) {
      this.scene.remove(bag.group);
      this.disposeLootGroup(bag.group);
    }
    this.lootMeshes.clear();

    this.vfx.dispose();

    for (const aura of this.buffAuras.values()) {
      this.scene.remove(aura.hasteRing);
      this.scene.remove(aura.shieldShell);
    }
    this.buffAuras.clear();

    const disposeGroupMeshes = (grp: THREE.Object3D) => {
      const seenMats = new Set<THREE.Material>();
      grp.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => seenMats.add(m));
          } else if (mesh.material) {
            seenMats.add(mesh.material);
          }
        }
      });
      seenMats.forEach((m) => m.dispose());
    };
    disposeGroupMeshes(this.questArrowGroup);
    disposeGroupMeshes(this.questBeaconGroup);
    this.scene.remove(this.contactShadowInst);
    this.contactShadowGeo.dispose();
    this.scene.remove(this.playerCaveGlowMesh);
    this.playerCaveGlowGeo.dispose();
    this.playerCaveGlowMat.dispose();
    this.playerCaveGlowTex.dispose();
    this.scene.remove(this.caveAmbientLight);
    this.caveAmbientLight.dispose();
    this.scene.remove(this.playerFillLight);
    this.playerFillLight.dispose();
    for (let i = 0; i < this.cavePointLightPool.length; i++) {
      this.scene.remove(this.cavePointLightPool[i]);
      this.cavePointLightPool[i].dispose();
    }
    this.cavePointLightPool.length = 0;
    this.cavePoolTargets.length = 0;
    this.scene.remove(this.bloodDecals.mesh);
    this.bloodDecals.dispose();
    this.skyDome.mesh.geometry.dispose();
    this.skyDome.mat.dispose();
    this.skyDome.tex.dispose();
    this.scene.remove(this.celestialGroup);
    this.sunDisc.geometry.dispose();
    (this.sunDisc.material as THREE.Material).dispose();
    this.moonDisc.geometry.dispose();
    (this.moonDisc.material as THREE.Material).dispose();
    this.starField.geometry.dispose();
    this.starMat.dispose();
    disposeGroupMeshes(this.targetRing);
    this.overlayCanvas = null;
    this.overlayCtx = null;
    this.hpDrainTracker.clear();
    this.clearGroundTouchTimer();
    this.moveMarkerRing.geometry.dispose();
    (this.moveMarkerRing.material as THREE.Material).dispose();
    this.scene.remove(this.groundDropHighlightGroup);
    disposeGroupMeshes(this.groundDropHighlightGroup);
    this.clearWarmedShaderHolders();
    this.world.dispose();
    if (this.ambientLife) {
      this.scene.remove(this.ambientLife.group);
      this.scene.remove(this.ambientLife.caveGroup);
      this.ambientLife.dispose();
      this.ambientLife = null;
    }
    disposeRealisticMonsterMaterialPack(this.libs);
    disposeMonsterPixelTextureSet(this.libs);
    this.libs.dispose();
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
      this.bloomPass = null;
    }
    disposeGltfAssetPipeline();
    this.renderer.dispose();
    if (this.screenFlashEl?.parentElement) {
      this.screenFlashEl.parentElement.removeChild(this.screenFlashEl);
    }
    this.screenFlashEl = null;
    if (this.biomeGradeEl?.parentElement) {
      this.biomeGradeEl.parentElement.removeChild(this.biomeGradeEl);
    }
    this.biomeGradeEl = null;
    if (dom.parentElement) dom.parentElement.removeChild(dom);
  }
}
