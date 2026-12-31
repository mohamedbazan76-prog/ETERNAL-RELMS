import * as THREE from 'three';
import {
  groundHeightAt,
  normalizeFloor,
  type CombatEffectEvent,
  type DamageElement,
  type EffectsQuality,
  type FloorId,
} from '../shared/gameData';
import {
  resolveVfxIntensityProfile,
  type CombatImpactStyle,
  type EffectsIntensity,
} from './combatImpact';

export type ImpactCallback = (
  fx: CombatEffectEvent,
  impactX: number,
  impactY: number,
  impactZ: number,
  fromProjectile: boolean
) => void;

export interface VfxStatsSnapshot {
  enabled: boolean;
  quality: EffectsQuality;
  activeParticles: number;
  maxParticles: number;
  activeLights: number;
  maxLights: number;
  activeProjectiles: number;
  activeRings: number;
  activeBeams: number;
  activeCastGlows: number;
  prewarmed: boolean;
}

type ParticleBucket = 'ember' | 'shard' | 'wisp';
type ProjectileShape = 'orb' | 'spear' | 'shard' | 'bolt';
type BeamMode = 'slash' | 'pillar' | 'spike' | 'dome';

interface SpellVfxLook {
  primaryColor: number;
  secondaryColor: number;
  trailColor: number;
  particleBucket: ParticleBucket;
  projectileShape: ProjectileShape;
  projectileSpeedSec: number;
  castRingScale: number;
  shockwaveScale: number;
  doubleShockwave: boolean;
  lingerCount: number;
  trailRate: number; // particles per second
  pillarCount: number;
  pillarHeight: number;
  spikeCount: number;
  slashCount: number;
  dome: boolean;
  lightIntensity: number;
  lightDistance: number;
  heavyHitStop: boolean;
}

const DEFAULT_LOOK_BY_ELEMENT: Record<DamageElement, SpellVfxLook> = {
  fire: {
    primaryColor: 0xf97316,
    secondaryColor: 0xfbbf24,
    trailColor: 0xfb923c,
    particleBucket: 'ember',
    projectileShape: 'orb',
    projectileSpeedSec: 0.22,
    castRingScale: 1.4,
    shockwaveScale: 2.3,
    doubleShockwave: false,
    lingerCount: 12,
    trailRate: 42,
    pillarCount: 1,
    pillarHeight: 2.8,
    spikeCount: 0,
    slashCount: 0,
    dome: false,
    lightIntensity: 3.4,
    lightDistance: 10,
    heavyHitStop: false,
  },
  ice: {
    primaryColor: 0x38bdf8,
    secondaryColor: 0xbae6fd,
    trailColor: 0x7dd3fc,
    particleBucket: 'shard',
    projectileShape: 'shard',
    projectileSpeedSec: 0.22,
    castRingScale: 1.35,
    shockwaveScale: 2.2,
    doubleShockwave: false,
    lingerCount: 12,
    trailRate: 38,
    pillarCount: 0,
    pillarHeight: 0,
    spikeCount: 2,
    slashCount: 0,
    dome: false,
    lightIntensity: 3.0,
    lightDistance: 9.5,
    heavyHitStop: false,
  },
  death: {
    primaryColor: 0x9333ea,
    secondaryColor: 0x581c87,
    trailColor: 0xa855f7,
    particleBucket: 'wisp',
    projectileShape: 'orb',
    projectileSpeedSec: 0.23,
    castRingScale: 1.55,
    shockwaveScale: 2.6,
    doubleShockwave: true,
    lingerCount: 16,
    trailRate: 48,
    pillarCount: 1,
    pillarHeight: 3.4,
    spikeCount: 0,
    slashCount: 0,
    dome: false,
    lightIntensity: 3.8,
    lightDistance: 11,
    heavyHitStop: true,
  },
  holy: {
    primaryColor: 0xfacc15,
    secondaryColor: 0xfef08a,
    trailColor: 0xfde047,
    particleBucket: 'ember',
    projectileShape: 'spear',
    projectileSpeedSec: 0.19,
    castRingScale: 1.45,
    shockwaveScale: 2.4,
    doubleShockwave: true,
    lingerCount: 13,
    trailRate: 40,
    pillarCount: 1,
    pillarHeight: 3.6,
    spikeCount: 0,
    slashCount: 0,
    dome: false,
    lightIntensity: 3.6,
    lightDistance: 10.5,
    heavyHitStop: false,
  },
  earth: {
    primaryColor: 0x22c55e,
    secondaryColor: 0x15803d,
    trailColor: 0x4ade80,
    particleBucket: 'shard',
    projectileShape: 'orb',
    projectileSpeedSec: 0.23,
    castRingScale: 1.45,
    shockwaveScale: 2.4,
    doubleShockwave: false,
    lingerCount: 12,
    trailRate: 34,
    pillarCount: 0,
    pillarHeight: 0,
    spikeCount: 4,
    slashCount: 0,
    dome: false,
    lightIntensity: 2.9,
    lightDistance: 9.5,
    heavyHitStop: false,
  },
  energy: {
    primaryColor: 0x38bdf8,
    secondaryColor: 0xa5f3fc,
    trailColor: 0x7dd3fc,
    particleBucket: 'wisp',
    projectileShape: 'bolt',
    projectileSpeedSec: 0.17,
    castRingScale: 1.35,
    shockwaveScale: 2.2,
    doubleShockwave: false,
    lingerCount: 11,
    trailRate: 45,
    pillarCount: 1,
    pillarHeight: 4.5,
    spikeCount: 0,
    slashCount: 0,
    dome: false,
    lightIntensity: 3.4,
    lightDistance: 10,
    heavyHitStop: false,
  },
  heal: {
    primaryColor: 0x34d399,
    secondaryColor: 0xa7f3d0,
    trailColor: 0x6ee7b7,
    particleBucket: 'ember',
    projectileShape: 'orb',
    projectileSpeedSec: 0.24,
    castRingScale: 1.45,
    shockwaveScale: 2.2,
    doubleShockwave: false,
    lingerCount: 10,
    trailRate: 28,
    pillarCount: 0,
    pillarHeight: 0,
    spikeCount: 0,
    slashCount: 0,
    dome: false,
    lightIntensity: 2.6,
    lightDistance: 8.5,
    heavyHitStop: false,
  },
  physical: {
    primaryColor: 0xfef3c7,
    secondaryColor: 0xfacc15,
    trailColor: 0xfde68a,
    particleBucket: 'ember',
    projectileShape: 'spear',
    projectileSpeedSec: 0.18,
    castRingScale: 1.15,
    shockwaveScale: 1.5,
    doubleShockwave: false,
    lingerCount: 7,
    trailRate: 24,
    pillarCount: 0,
    pillarHeight: 0,
    spikeCount: 0,
    slashCount: 1,
    dome: false,
    lightIntensity: 1.8,
    lightDistance: 7.0,
    heavyHitStop: false,
  },
};

function makeLook(element: DamageElement, patch: Partial<SpellVfxLook>): SpellVfxLook {
  return { ...DEFAULT_LOOK_BY_ELEMENT[element], ...patch };
}

const SPELL_VFX_LOOKS: Record<string, SpellVfxLook> = {
  // Universal Heal
  exura: makeLook('heal', {
    castRingScale: 1.35,
    shockwaveScale: 2.1,
    lingerCount: 10,
    lightIntensity: 2.5,
  }),
  // Knight
  exori_ico: makeLook('physical', {
    primaryColor: 0xfbbf24,
    secondaryColor: 0xf8fafc,
    castRingScale: 1.3,
    shockwaveScale: 1.9,
    lingerCount: 10,
    slashCount: 1,
    lightIntensity: 2.6,
    heavyHitStop: false,
  }),
  utani_hur: makeLook('energy', {
    primaryColor: 0x38bdf8,
    secondaryColor: 0xbae6fd,
    castRingScale: 1.45,
    shockwaveScale: 2.1,
    doubleShockwave: true,
    lingerCount: 10,
    pillarCount: 0,
    lightIntensity: 2.4,
  }),
  exori_hur: makeLook('physical', {
    primaryColor: 0xfacc15,
    secondaryColor: 0xf97316,
    trailColor: 0xfef08a,
    castRingScale: 1.5,
    shockwaveScale: 2.8,
    doubleShockwave: true,
    lingerCount: 14,
    pillarCount: 1,
    pillarHeight: 3.2,
    slashCount: 2,
    lightIntensity: 3.4,
    heavyHitStop: true,
  }),
  exori: makeLook('physical', {
    primaryColor: 0xfef08a,
    secondaryColor: 0xf8fafc,
    castRingScale: 1.6,
    shockwaveScale: 4.5,
    doubleShockwave: false,
    lingerCount: 14,
    slashCount: 2,
    lightIntensity: 3.0,
  }),
  exeta_res: makeLook('holy', {
    primaryColor: 0xfacc15,
    secondaryColor: 0xfef9c3,
    castRingScale: 1.7,
    shockwaveScale: 6.5,
    doubleShockwave: true,
    lingerCount: 12,
    pillarCount: 1,
    pillarHeight: 4.4,
    lightIntensity: 3.4,
  }),
  utamo_tempo: makeLook('holy', {
    primaryColor: 0xfbbf24,
    secondaryColor: 0xf59e0b,
    castRingScale: 1.6,
    shockwaveScale: 2.8,
    doubleShockwave: true,
    lingerCount: 12,
    pillarCount: 0,
    dome: true,
    lightIntensity: 3.2,
  }),
  exori_gran: makeLook('physical', {
    primaryColor: 0xfacc15,
    secondaryColor: 0xf97316,
    castRingScale: 1.9,
    shockwaveScale: 5.5,
    doubleShockwave: true,
    lingerCount: 20,
    pillarCount: 1,
    pillarHeight: 4.8,
    slashCount: 3,
    lightIntensity: 4.4,
    lightDistance: 13,
    heavyHitStop: true,
  }),
  // Sorcerer
  exori_vis: makeLook('energy', {
    projectileShape: 'bolt',
    projectileSpeedSec: 0.16,
    shockwaveScale: 2.2,
    pillarCount: 1,
    pillarHeight: 5.2,
    lingerCount: 11,
    lightIntensity: 3.5,
  }),
  exori_flam: makeLook('fire', {
    projectileShape: 'spear',
    projectileSpeedSec: 0.19,
    shockwaveScale: 2.2,
    pillarCount: 1,
    pillarHeight: 3.1,
    lingerCount: 14,
    trailRate: 48,
    lightIntensity: 3.6,
  }),
  utamo_vita: makeLook('energy', {
    primaryColor: 0x38bdf8,
    secondaryColor: 0x60a5fa,
    castRingScale: 1.5,
    shockwaveScale: 2.6,
    lingerCount: 12,
    pillarCount: 0,
    dome: true,
    lightIntensity: 3.2,
  }),
  exevo_flam_hur: makeLook('fire', {
    projectileShape: 'orb',
    projectileSpeedSec: 0.14,
    castRingScale: 1.65,
    shockwaveScale: 5.5,
    doubleShockwave: true,
    lingerCount: 18,
    pillarCount: 4,
    pillarHeight: 3.6,
    lightIntensity: 4.0,
    lightDistance: 12,
  }),
  exevo_mas_flam: makeLook('fire', {
    primaryColor: 0xf97316,
    secondaryColor: 0xef4444,
    trailColor: 0xfbbf24,
    projectileShape: 'orb',
    projectileSpeedSec: 0.21,
    castRingScale: 1.75,
    shockwaveScale: 6.2,
    doubleShockwave: true,
    lingerCount: 22,
    trailRate: 56,
    pillarCount: 5,
    pillarHeight: 4.6,
    lightIntensity: 4.5,
    lightDistance: 13.5,
    heavyHitStop: true,
  }),
  exevo_vis_lux: makeLook('energy', {
    primaryColor: 0x38bdf8,
    secondaryColor: 0xe0f2fe,
    trailColor: 0x7dd3fc,
    projectileShape: 'bolt',
    projectileSpeedSec: 0.15,
    castRingScale: 1.65,
    shockwaveScale: 2.9,
    doubleShockwave: true,
    lingerCount: 15,
    trailRate: 56,
    pillarCount: 1,
    pillarHeight: 6.4,
    lightIntensity: 4.2,
    lightDistance: 12.5,
    heavyHitStop: true,
  }),
  exori_mort: makeLook('death', {
    primaryColor: 0xa855f7,
    secondaryColor: 0x4c1d95,
    trailColor: 0x9333ea,
    projectileShape: 'orb',
    projectileSpeedSec: 0.21,
    castRingScale: 1.7,
    shockwaveScale: 2.9,
    doubleShockwave: true,
    lingerCount: 18,
    trailRate: 54,
    pillarCount: 1,
    pillarHeight: 3.8,
    lightIntensity: 4.2,
    lightDistance: 12,
    heavyHitStop: true,
  }),
  exevo_gran_mas_flam: makeLook('fire', {
    primaryColor: 0xf97316,
    secondaryColor: 0xdc2626,
    trailColor: 0xfbbf24,
    castRingScale: 2.2,
    shockwaveScale: 7.2,
    doubleShockwave: true,
    lingerCount: 28,
    pillarCount: 7,
    pillarHeight: 5.8,
    lightIntensity: 5.0,
    lightDistance: 15,
    heavyHitStop: true,
  }),
  // Druid
  exori_frigo: makeLook('ice', {
    projectileShape: 'shard',
    projectileSpeedSec: 0.21,
    shockwaveScale: 2.1,
    spikeCount: 2,
    lingerCount: 13,
    trailRate: 42,
    lightIntensity: 3.2,
  }),
  exevo_frigo_hur: makeLook('ice', {
    projectileShape: 'shard',
    projectileSpeedSec: 0.15,
    castRingScale: 1.65,
    shockwaveScale: 5.5,
    doubleShockwave: true,
    lingerCount: 18,
    spikeCount: 6,
    lightIntensity: 3.8,
    lightDistance: 12,
  }),
  exura_sio: makeLook('heal', {
    primaryColor: 0x34d399,
    secondaryColor: 0xa7f3d0,
    castRingScale: 1.6,
    shockwaveScale: 2.7,
    doubleShockwave: true,
    lingerCount: 14,
    pillarCount: 1,
    pillarHeight: 3.2,
    lightIntensity: 3.2,
  }),
  exevo_tera_hur: makeLook('earth', {
    projectileShape: 'orb',
    projectileSpeedSec: 0.16,
    castRingScale: 1.65,
    shockwaveScale: 5.8,
    doubleShockwave: false,
    lingerCount: 16,
    spikeCount: 6,
    lightIntensity: 3.4,
    lightDistance: 11.5,
  }),
  exura_gran_mas_res: makeLook('heal', {
    primaryColor: 0x34d399,
    secondaryColor: 0xfef08a,
    castRingScale: 1.9,
    shockwaveScale: 7.5,
    doubleShockwave: true,
    lingerCount: 20,
    pillarCount: 1,
    pillarHeight: 5.2,
    lightIntensity: 3.8,
    lightDistance: 13,
  }),
  exevo_mas_frigo: makeLook('ice', {
    primaryColor: 0x38bdf8,
    secondaryColor: 0xe0f2fe,
    trailColor: 0x7dd3fc,
    projectileShape: 'shard',
    projectileSpeedSec: 0.2,
    castRingScale: 1.8,
    shockwaveScale: 6.2,
    doubleShockwave: true,
    lingerCount: 22,
    trailRate: 52,
    spikeCount: 7,
    lightIntensity: 4.3,
    lightDistance: 13.5,
    heavyHitStop: true,
  }),
  exevo_gran_mas_tera: makeLook('earth', {
    primaryColor: 0x22c55e,
    secondaryColor: 0x166534,
    castRingScale: 2.1,
    shockwaveScale: 7.2,
    doubleShockwave: true,
    lingerCount: 26,
    pillarCount: 1,
    pillarHeight: 4.8,
    spikeCount: 8,
    lightIntensity: 4.2,
    lightDistance: 14,
    heavyHitStop: true,
  }),
  // Paladin
  exori_con: makeLook('physical', {
    primaryColor: 0xfef08a,
    secondaryColor: 0xe2e8f0,
    trailColor: 0xfde047,
    projectileShape: 'spear',
    projectileSpeedSec: 0.17,
    castRingScale: 1.3,
    shockwaveScale: 1.9,
    lingerCount: 10,
    trailRate: 40,
    slashCount: 1,
    lightIntensity: 2.6,
  }),
  exori_san: makeLook('holy', {
    projectileShape: 'spear',
    projectileSpeedSec: 0.18,
    castRingScale: 1.45,
    shockwaveScale: 2.3,
    doubleShockwave: true,
    lingerCount: 14,
    trailRate: 44,
    pillarCount: 1,
    pillarHeight: 3.4,
    lightIntensity: 3.6,
  }),
  exevo_mas_san: makeLook('holy', {
    projectileShape: 'orb',
    projectileSpeedSec: 0.15,
    castRingScale: 1.8,
    shockwaveScale: 6.0,
    doubleShockwave: true,
    lingerCount: 22,
    pillarCount: 1,
    pillarHeight: 5.6,
    lightIntensity: 4.4,
    lightDistance: 13.5,
    heavyHitStop: true,
  }),
  utamo_san: makeLook('holy', {
    primaryColor: 0xfde047,
    secondaryColor: 0xfef9c3,
    castRingScale: 1.65,
    shockwaveScale: 2.8,
    doubleShockwave: true,
    lingerCount: 14,
    pillarCount: 0,
    dome: true,
    lightIntensity: 3.4,
  }),
  exori_gran_con: makeLook('holy', {
    primaryColor: 0xfacc15,
    secondaryColor: 0xfef08a,
    trailColor: 0xfde047,
    projectileShape: 'spear',
    projectileSpeedSec: 0.17,
    castRingScale: 1.75,
    shockwaveScale: 2.7,
    doubleShockwave: true,
    lingerCount: 16,
    trailRate: 52,
    pillarCount: 1,
    pillarHeight: 4.0,
    slashCount: 2,
    lightIntensity: 4.2,
    lightDistance: 12.5,
    heavyHitStop: true,
  }),
};

interface ParticleSlot {
  active: boolean;
  bucket: ParticleBucket;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  swirl: number;
  drag: number;
  rotX: number;
  rotY: number;
  spinSpeed: number;
  elapsed: number;
  duration: number;
  startScale: number;
  r: number;
  g: number;
  b: number;
}

interface ProjectileSlot {
  active: boolean;
  mesh: THREE.Mesh;
  shape: ProjectileShape;
  from: THREE.Vector3;
  to: THREE.Vector3;
  elapsed: number;
  duration: number;
  arcHeight: number;
  spin: boolean;
  trailColor: number;
  trailRate: number;
  trailAccum: number;
  lightSlotIdx: number;
  hasPayload: boolean;
  isAoeArrival: boolean;
  payloadFx: CombatEffectEvent | null;
}

interface RingSlot {
  active: boolean;
  mesh: THREE.Mesh;
  elapsed: number;
  duration: number;
  startScale: number;
  maxScale: number;
  startOpacity: number;
  tiltX: number;
}

interface CastGlowSlot {
  active: boolean;
  mesh: THREE.Mesh;
  elapsed: number;
  duration: number;
  baseScale: number;
  spinSpeed: number;
}

interface BeamSlot {
  active: boolean;
  mesh: THREE.Mesh;
  mode: BeamMode;
  elapsed: number;
  duration: number;
  baseScale: number;
  baseScaleY: number;
  spinSpeed: number;
  baseOpacity: number;
}

interface LightSlot {
  light: THREE.PointLight;
  active: boolean;
  elapsed: number;
  duration: number;
  peakIntensity: number;
  followProjIdx: number;
}

interface DecalSlot {
  active: boolean;
  mesh: THREE.Mesh;
  elapsed: number;
  duration: number;
  baseOpacity: number;
  targetScale: number;
}

interface WaveSlot {
  active: boolean;
  mesh: THREE.Mesh;
  originX: number;
  originZ: number;
  dirX: number;
  dirZ: number;
  groundY: number;
  range: number;
  elapsed: number;
  duration: number;
  baseScale: number;
  baseOpacity: number;
}

interface LightningSlot {
  active: boolean;
  mesh: THREE.Mesh;
  elapsed: number;
  duration: number;
  baseOpacity: number;
}

interface SmokeSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  elapsed: number;
  duration: number;
  startScale: number;
  shade: number;
}

const MAX_PARTICLES_PER_BUCKET_HIGH = 64;
const MAX_PARTICLES_TOTAL_HIGH = 128;
const MAX_PARTICLES_TOTAL_LOW = 36;
const MAX_LIGHTS_HIGH = 1;
const MAX_LIGHTS_LOW = 0;
const MAX_PROJECTILES_HIGH = 24;
const MAX_PROJECTILES_LOW = 10;
const MAX_RINGS_HIGH = 28;
const MAX_RINGS_LOW = 10;
const MAX_BEAMS_HIGH = 36;
const MAX_BEAMS_LOW = 14;
const MAX_CAST_GLOWS_HIGH = 16;
const MAX_CAST_GLOWS_LOW = 6;
const MAX_DECALS_HIGH = 22;
const MAX_DECALS_LOW = 8;
const MAX_WAVES_HIGH = 10;
const MAX_WAVES_LOW = 4;
const MAX_LIGHTNING_HIGH = 6;
const MAX_LIGHTNING_LOW = 3;
const MAX_SMOKE_HIGH = 32;
const MAX_SMOKE_LOW = 10;

// Pre-allocated scratch helpers (zero per-frame allocations)
const _dummyObj = new THREE.Object3D();
const _tmpColor = new THREE.Color();
const _tmpPos = new THREE.Vector3();
const _prevPos = new THREE.Vector3();
const _identityMat = new THREE.Matrix4();
const _whiteColor = new THREE.Color(0xffffff);

export function resolveSpellVfxLook(spellId: string | undefined, element: DamageElement): SpellVfxLook {
  if (spellId && SPELL_VFX_LOOKS[spellId]) {
    return SPELL_VFX_LOOKS[spellId];
  }
  return DEFAULT_LOOK_BY_ELEMENT[element] ?? DEFAULT_LOOK_BY_ELEMENT.physical;
}

export function isHeavyHitFx(fx: CombatEffectEvent): boolean {
  if (fx.isCrit) return true;
  if (!fx.spellId) return false;
  return Boolean(SPELL_VFX_LOOKS[fx.spellId]?.heavyHitStop);
}

function createVfxAlphaTexture(size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    draw(ctx, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createLightningBoltGeo(): THREE.BufferGeometry {
  // Single compact vertical jagged ribbon cross-pair (~36 tris) for crisp 3D lightning read from any angle
  const segs = 7;
  const height = 7.4;
  const offsets: Array<[number, number]> = [
    [0, 0],
    [0.34, -0.18],
    [-0.28, 0.22],
    [0.42, 0.12],
    [-0.24, -0.2],
    [0.18, 0.15],
    [-0.1, -0.06],
    [0, 0],
  ];
  const positions: number[] = [];
  const uvs: number[] = [];
  const width = 0.22;
  for (let i = 0; i < segs; i++) {
    const y0 = (i / segs) * height;
    const y1 = ((i + 1) / segs) * height;
    const [x0, z0] = offsets[i];
    const [x1, z1] = offsets[i + 1];
    const w0 = width * (0.55 + (i / segs) * 0.55);
    const w1 = width * (0.55 + ((i + 1) / segs) * 0.55);
    // X-facing quad
    positions.push(
      x0 - w0, y0, z0, x0 + w0, y0, z0, x1 + w1, y1, z1,
      x0 - w0, y0, z0, x1 + w1, y1, z1, x1 - w1, y1, z1
    );
    uvs.push(0, i / segs, 1, i / segs, 1, (i + 1) / segs, 0, i / segs, 1, (i + 1) / segs, 0, (i + 1) / segs);
    // Z-facing quad
    positions.push(
      x0, y0, z0 - w0, x0, y0, z0 + w0, x1, y1, z1 + w1,
      x0, y0, z0 - w0, x1, y1, z1 + w1, x1, y1, z1 - w1
    );
    uvs.push(0, i / segs, 1, i / segs, 1, (i + 1) / segs, 0, i / segs, 1, (i + 1) / segs, 0, (i + 1) / segs);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function resolveElementDecalColor(element: DamageElement): { hex: number; opacity: number; duration: number } {
  switch (element) {
    case 'fire':
      return { hex: 0x261810, opacity: 0.78, duration: 3.2 };
    case 'ice':
      return { hex: 0xbae6fd, opacity: 0.58, duration: 2.8 };
    case 'earth':
      return { hex: 0x2f7a2d, opacity: 0.64, duration: 3.0 };
    case 'death':
      return { hex: 0x2e1042, opacity: 0.72, duration: 3.0 };
    case 'energy':
      return { hex: 0x1e3a5f, opacity: 0.66, duration: 2.2 };
    case 'holy':
      return { hex: 0xfde047, opacity: 0.52, duration: 2.4 };
    default:
      return { hex: 0x1f2937, opacity: 0.44, duration: 1.8 };
  }
}

export function isWaveSpellId(spellId: string | undefined): boolean {
  if (!spellId) return false;
  return (
    spellId === 'exevo_flam_hur' ||
    spellId === 'exevo_frigo_hur' ||
    spellId === 'exevo_tera_hur' ||
    spellId === 'exevo_mas_flam' ||
    spellId === 'exevo_mas_frigo' ||
    spellId === 'exevo_mas_san' ||
    spellId === 'exevo_vis_lux' ||
    spellId === 'exevo_gran_mas_flam' ||
    spellId === 'exevo_gran_mas_tera'
  );
}

export class CombatVfxSystem {
  private scene: THREE.Scene;
  private quality: EffectsQuality = 'high';
  private effectsIntensity: EffectsIntensity = 'high';
  private combatStyle: CombatImpactStyle = 'enhanced';
  private enabled = true;
  private prewarmed = false;

  // Procedural CanvasTextures (disposed in dispose())
  private softRingTex: THREE.CanvasTexture;
  private arcaneSigilTex: THREE.CanvasTexture;
  private slashArcTex: THREE.CanvasTexture;
  private pillarGlowTex: THREE.CanvasTexture;
  private decalBlastTex: THREE.CanvasTexture;
  private waveFrontTex: THREE.CanvasTexture;

  // Shared static geometries (zero runtime allocations, disposed in dispose())
  private orbGeo = new THREE.SphereGeometry(0.23, 8, 8);
  private spearGeo = new THREE.ConeGeometry(0.11, 0.86, 6);
  private shardGeo = new THREE.OctahedronGeometry(0.25, 0);
  private boltGeo = new THREE.OctahedronGeometry(0.22, 0);
  private ringGeo = new THREE.PlaneGeometry(2.05, 2.05);
  private castSigilGeo = new THREE.PlaneGeometry(2.15, 2.15);
  private slashGeo = new THREE.RingGeometry(0.76, 1.42, 22, 1, -Math.PI * 0.44, Math.PI * 0.88);
  private pillarGeo = new THREE.CylinderGeometry(0.26, 0.56, 1.0, 8, 1, true);
  private spikeGeo = new THREE.ConeGeometry(0.28, 1.45, 5);
  private domeGeo = new THREE.IcosahedronGeometry(1.16, 1);
  private decalGeo = new THREE.PlaneGeometry(2.2, 2.2);
  private waveConeGeo = new THREE.RingGeometry(0.55, 1.65, 18, 1, -Math.PI * 0.36, Math.PI * 0.72);
  private lightningGeo = createLightningBoltGeo();
  private smokeGeo = new THREE.IcosahedronGeometry(0.32, 0);

  private emberGeo = new THREE.OctahedronGeometry(0.15, 0);
  private crystalGeo = new THREE.TetrahedronGeometry(0.19, 0);
  private wispGeo = new THREE.BoxGeometry(0.12, 0.12, 0.34);

  private emberMat: THREE.MeshBasicMaterial;
  private crystalMat: THREE.MeshBasicMaterial;
  private wispMat: THREE.MeshBasicMaterial;
  private smokeMat: THREE.MeshBasicMaterial;

  private emberInstMesh: THREE.InstancedMesh;
  private shardInstMesh: THREE.InstancedMesh;
  private wispInstMesh: THREE.InstancedMesh;
  private smokeInstMesh: THREE.InstancedMesh;

  // Fixed pre-allocated slots (no per-frame heap allocations)
  private emberSlots: ParticleSlot[] = [];
  private shardSlots: ParticleSlot[] = [];
  private wispSlots: ParticleSlot[] = [];
  private smokeSlots: SmokeSlot[] = [];

  private projSlots: ProjectileSlot[] = [];
  private ringSlots: RingSlot[] = [];
  private castGlowSlots: CastGlowSlot[] = [];
  private beamSlots: BeamSlot[] = [];
  private decalSlots: DecalSlot[] = [];
  private waveSlots: WaveSlot[] = [];
  private lightningSlots: LightningSlot[] = [];
  private lightSlots: LightSlot[] = [];
  private lightsDisabled: boolean;

  constructor(
    scene: THREE.Scene,
    initialQuality: EffectsQuality = 'high',
    options?: { disableLights?: boolean }
  ) {
    this.scene = scene;
    this.quality = initialQuality;
    this.lightsDisabled = Boolean(options?.disableLights);

    this.spearGeo.rotateX(Math.PI / 2);
    this.boltGeo.scale(0.65, 0.65, 1.9);
    this.pillarGeo.translate(0, 0.5, 0);
    this.spikeGeo.translate(0, 0.72, 0);

    this.softRingTex = createVfxAlphaTexture(128, (ctx, s) => {
      const c = s * 0.5;
      const g = ctx.createRadialGradient(c, c, s * 0.24, c, c, s * 0.5);
      g.addColorStop(0.0, 'rgba(255,255,255,0)');
      g.addColorStop(0.52, 'rgba(255,255,255,0.22)');
      g.addColorStop(0.76, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.88, 'rgba(255,255,255,0.6)');
      g.addColorStop(1.0, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    });

    this.arcaneSigilTex = createVfxAlphaTexture(128, (ctx, s) => {
      const c = s * 0.5;
      const glow = ctx.createRadialGradient(c, c, s * 0.05, c, c, s * 0.49);
      glow.addColorStop(0.0, 'rgba(255,255,255,0.34)');
      glow.addColorStop(0.55, 'rgba(255,255,255,0.16)');
      glow.addColorStop(0.85, 'rgba(255,255,255,0.06)');
      glow.addColorStop(1.0, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, s, s);

      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(c, c, s * 0.43, 0, Math.PI * 2);
      ctx.stroke();

      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(c, c, s * 0.35, 0, Math.PI * 2);
      ctx.stroke();

      // Interlocking rotated squares (8-point arcane star)
      for (const rot of [0, Math.PI / 4]) {
        ctx.save();
        ctx.translate(c, c);
        ctx.rotate(rot);
        const r = s * 0.255;
        ctx.strokeRect(-r, -r, r * 2, r * 2);
        ctx.restore();
      }
      // Runic tick marks around outer circle
      ctx.lineWidth = 2.0;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(c + Math.cos(a) * s * 0.36, c + Math.sin(a) * s * 0.36);
        ctx.lineTo(c + Math.cos(a) * s * 0.42, c + Math.sin(a) * s * 0.42);
        ctx.stroke();
      }
    });

    this.slashArcTex = createVfxAlphaTexture(64, (ctx, s) => {
      const g = ctx.createLinearGradient(0, 0, 0, s);
      g.addColorStop(0.0, 'rgba(255,255,255,0.15)');
      g.addColorStop(0.38, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.65, 'rgba(255,255,255,0.85)');
      g.addColorStop(1.0, 'rgba(255,255,255,0.1)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    });

    this.pillarGlowTex = createVfxAlphaTexture(64, (ctx, s) => {
      const vg = ctx.createLinearGradient(0, s, 0, 0);
      vg.addColorStop(0.0, 'rgba(255,255,255,0.95)');
      vg.addColorStop(0.35, 'rgba(255,255,255,0.75)');
      vg.addColorStop(0.78, 'rgba(255,255,255,0.28)');
      vg.addColorStop(1.0, 'rgba(255,255,255,0)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, s, s);
      // Soft vertical light streaks
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(s * 0.16, 0, s * 0.12, s);
      ctx.fillRect(s * 0.54, 0, s * 0.14, s);
    });

    this.decalBlastTex = createVfxAlphaTexture(128, (ctx, s) => {
      const c = s * 0.5;
      const g = ctx.createRadialGradient(c, c, s * 0.04, c, c, s * 0.48);
      g.addColorStop(0.0, 'rgba(255,255,255,0.92)');
      g.addColorStop(0.55, 'rgba(255,255,255,0.68)');
      g.addColorStop(0.84, 'rgba(255,255,255,0.22)');
      g.addColorStop(1.0, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      // Irregular radial fissures for scorch / frost / acid crack readability
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + (i % 2) * 0.18;
        ctx.beginPath();
        ctx.moveTo(c + Math.cos(a) * s * 0.08, c + Math.sin(a) * s * 0.08);
        ctx.lineTo(c + Math.cos(a + 0.12) * s * 0.28, c + Math.sin(a + 0.12) * s * 0.28);
        ctx.lineTo(c + Math.cos(a - 0.06) * s * 0.44, c + Math.sin(a - 0.06) * s * 0.44);
        ctx.stroke();
      }
    });

    this.waveFrontTex = createVfxAlphaTexture(64, (ctx, s) => {
      const g = ctx.createLinearGradient(0, 0, s, 0);
      g.addColorStop(0.0, 'rgba(255,255,255,0.0)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.42)');
      g.addColorStop(0.75, 'rgba(255,255,255,0.96)');
      g.addColorStop(1.0, 'rgba(255,255,255,0.18)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    });

    const makeInstMat = () =>
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });

    this.emberMat = makeInstMat();
    this.crystalMat = makeInstMat();
    this.wispMat = makeInstMat();
    this.smokeMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.62,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });

    this.emberInstMesh = new THREE.InstancedMesh(this.emberGeo, this.emberMat, MAX_PARTICLES_PER_BUCKET_HIGH);
    this.shardInstMesh = new THREE.InstancedMesh(this.crystalGeo, this.crystalMat, MAX_PARTICLES_PER_BUCKET_HIGH);
    this.wispInstMesh = new THREE.InstancedMesh(this.wispGeo, this.wispMat, MAX_PARTICLES_PER_BUCKET_HIGH);
    this.smokeInstMesh = new THREE.InstancedMesh(this.smokeGeo, this.smokeMat, MAX_SMOKE_HIGH);

    for (const im of [this.emberInstMesh, this.shardInstMesh, this.wispInstMesh, this.smokeInstMesh]) {
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.setMatrixAt(0, _identityMat);
      im.setColorAt(0, _whiteColor);
      if (im.instanceColor) im.instanceColor.setUsage(THREE.DynamicDrawUsage);
      im.count = 0;
      im.frustumCulled = false;
      this.scene.add(im);
    }

    this.prewarmPools();
  }

  private prewarmPools() {
    const initParticles = (arr: ParticleSlot[], bucket: ParticleBucket) => {
      for (let i = 0; i < MAX_PARTICLES_PER_BUCKET_HIGH; i++) {
        arr.push({
          active: false,
          bucket,
          x: 0,
          y: 0,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          gravity: 4,
          swirl: 0,
          drag: 1.5,
          rotX: 0,
          rotY: 0,
          spinSpeed: 4,
          elapsed: 0,
          duration: 0.5,
          startScale: 1,
          r: 1,
          g: 1,
          b: 1,
        });
      }
    };
    initParticles(this.emberSlots, 'ember');
    initParticles(this.shardSlots, 'shard');
    initParticles(this.wispSlots, 'wisp');

    // Pre-warm fixed projectile slots (orb, spear, shard, bolt)
    const projShapes: ProjectileShape[] = [
      'orb', 'orb', 'orb', 'orb', 'orb', 'orb', 'orb', 'orb',
      'spear', 'spear', 'spear', 'spear', 'spear', 'spear',
      'shard', 'shard', 'shard', 'shard', 'shard',
      'bolt', 'bolt', 'bolt', 'bolt', 'bolt',
    ];
    for (let i = 0; i < projShapes.length; i++) {
      const shape = projShapes[i];
      const geo =
        shape === 'spear'
          ? this.spearGeo
          : shape === 'shard'
          ? this.shardGeo
          : shape === 'bolt'
          ? this.boltGeo
          : this.orbGeo;
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.96,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.projSlots.push({
        active: false,
        mesh,
        shape,
        from: new THREE.Vector3(),
        to: new THREE.Vector3(),
        elapsed: 0,
        duration: 0.2,
        arcHeight: 0.6,
        spin: false,
        trailColor: 0xffffff,
        trailRate: 30,
        trailAccum: 0,
        lightSlotIdx: -1,
        hasPayload: false,
        isAoeArrival: false,
        payloadFx: null,
      });
    }

    // Pre-warm shockwave ring slots
    for (let i = 0; i < MAX_RINGS_HIGH; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        map: this.softRingTex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(this.ringGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.ringSlots.push({
        active: false,
        mesh,
        elapsed: 0,
        duration: 0.45,
        startScale: 0.4,
        maxScale: 2.5,
        startOpacity: 0.85,
        tiltX: -Math.PI / 2,
      });
    }

    // Pre-warm cast glow sigil slots
    for (let i = 0; i < MAX_CAST_GLOWS_HIGH; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        map: this.arcaneSigilTex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(this.castSigilGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.castGlowSlots.push({
        active: false,
        mesh,
        elapsed: 0,
        duration: 0.36,
        baseScale: 1.4,
        spinSpeed: 4.5,
      });
    }

    // Pre-warm beam/slash/pillar/spike/dome slots
    const beamModes: BeamMode[] = [
      ...Array<BeamMode>(10).fill('slash'),
      ...Array<BeamMode>(12).fill('pillar'),
      ...Array<BeamMode>(10).fill('spike'),
      ...Array<BeamMode>(4).fill('dome'),
    ];
    for (let i = 0; i < beamModes.length; i++) {
      const mode = beamModes[i];
      const geo =
        mode === 'slash'
          ? this.slashGeo
          : mode === 'pillar'
          ? this.pillarGeo
          : mode === 'spike'
          ? this.spikeGeo
          : this.domeGeo;
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        map: mode === 'pillar' ? this.pillarGlowTex : mode === 'slash' ? this.slashArcTex : null,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        blending: mode === 'spike' ? THREE.NormalBlending : THREE.AdditiveBlending,
        depthWrite: false,
        wireframe: mode === 'dome',
        toneMapped: mode === 'spike',
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.beamSlots.push({
        active: false,
        mesh,
        mode,
        elapsed: 0,
        duration: 0.45,
        baseScale: 1,
        baseScaleY: 1,
        spinSpeed: 0,
        baseOpacity: 0.85,
      });
    }

    // Pre-warm pooled ground elemental decals (scorch / frost / acid / void / storm)
    for (let i = 0; i < MAX_DECALS_HIGH; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x261810,
        map: this.decalBlastTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const mesh = new THREE.Mesh(this.decalGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.decalSlots.push({
        active: false,
        mesh,
        elapsed: 0,
        duration: 2.8,
        baseOpacity: 0.72,
        targetScale: 1.0,
      });
    }

    // Pre-warm directional wave cones (flame wave, ice wave, venom wave, holy wave)
    for (let i = 0; i < MAX_WAVES_HIGH; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xf97316,
        map: this.waveFrontTex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(this.waveConeGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.waveSlots.push({
        active: false,
        mesh,
        originX: 0,
        originZ: 0,
        dirX: 0,
        dirZ: 1,
        groundY: 0,
        range: 4,
        elapsed: 0,
        duration: 0.44,
        baseScale: 1.1,
        baseOpacity: 0.85,
      });
    }

    // Pre-warm vertical jagged 3D lightning bolts
    for (let i = 0; i < MAX_LIGHTNING_HIGH; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xbae6fd,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(this.lightningGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.lightningSlots.push({
        active: false,
        mesh,
        elapsed: 0,
        duration: 0.24,
        baseOpacity: 0.96,
      });
    }

    // Pre-warm charcoal rising smoke slots (for fire/explosion contrast)
    for (let i = 0; i < MAX_SMOKE_HIGH; i++) {
      this.smokeSlots.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        elapsed: 0,
        duration: 0.9,
        startScale: 0.65,
        shade: 0.22,
      });
    }

    // Pre-warm hard-capped dynamic FX PointLight (at most 1; skipped cleanly in software/weak/low mode so NUM_POINT_LIGHTS stays 0)
    if (!this.lightsDisabled && this.quality !== 'low') {
      for (let i = 0; i < MAX_LIGHTS_HIGH; i++) {
        const light = new THREE.PointLight(0xffffff, 0, 11, 1.8);
        light.position.set(0, -50, 0);
        this.scene.add(light);
        this.lightSlots.push({
          light,
          active: false,
          elapsed: 0,
          duration: 0.35,
          peakIntensity: 3.0,
          followProjIdx: -1,
        });
      }
    }

    this.prewarmed = true;
  }

  public disableLights() {
    if (this.lightsDisabled) return;
    this.lightsDisabled = true;
    for (let i = 0; i < this.lightSlots.length; i++) {
      const ls = this.lightSlots[i];
      ls.active = false;
      ls.followProjIdx = -1;
      ls.light.intensity = 0;
      ls.light.visible = false;
      this.scene.remove(ls.light);
    }
  }

  public setQuality(q: EffectsQuality) {
    this.quality = q;
    if (q === 'low') {
      // Trim active light count immediately to respect Low cap
      const maxL = MAX_LIGHTS_LOW;
      let seen = 0;
      for (let i = 0; i < this.lightSlots.length; i++) {
        const ls = this.lightSlots[i];
        if (ls.active) {
          seen++;
          if (seen > maxL) {
            ls.active = false;
            ls.light.intensity = 0;
            ls.followProjIdx = -1;
          }
        }
      }

      // Trim active particles immediately to respect Low cap
      let seenParticles = 0;
      const trimBucket = (slots: ParticleSlot[], mesh: THREE.InstancedMesh) => {
        let bucketActive = 0;
        for (let i = 0; i < slots.length; i++) {
          const s = slots[i];
          if (!s.active) continue;
          seenParticles++;
          if (seenParticles > MAX_PARTICLES_TOTAL_LOW) {
            s.active = false;
          } else {
            bucketActive++;
          }
        }
        if (mesh.count > bucketActive) {
          mesh.count = bucketActive;
        }
      };
      trimBucket(this.emberSlots, this.emberInstMesh);
      trimBucket(this.shardSlots, this.shardInstMesh);
      trimBucket(this.wispSlots, this.wispInstMesh);
    }
  }

  public setEffectsIntensity(intensity: EffectsIntensity) {
    this.effectsIntensity = intensity;
    this.setQuality(intensity === 'low' ? 'low' : 'high');
  }

  public getEffectsIntensity(): EffectsIntensity {
    return this.effectsIntensity;
  }

  public setCombatStyle(style: CombatImpactStyle) {
    this.combatStyle = style;
  }

  public getCombatStyle(): CombatImpactStyle {
    return this.combatStyle;
  }

  public getQuality(): EffectsQuality {
    return this.quality;
  }

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled) {
      this.clearActiveEffects();
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public clearActiveEffects() {
    for (let i = 0; i < this.emberSlots.length; i++) this.emberSlots[i].active = false;
    for (let i = 0; i < this.shardSlots.length; i++) this.shardSlots[i].active = false;
    for (let i = 0; i < this.wispSlots.length; i++) this.wispSlots[i].active = false;
    this.emberInstMesh.count = 0;
    this.shardInstMesh.count = 0;
    this.wispInstMesh.count = 0;

    for (let i = 0; i < this.projSlots.length; i++) {
      this.projSlots[i].active = false;
      this.projSlots[i].mesh.visible = false;
      this.projSlots[i].payloadFx = null;
    }
    for (let i = 0; i < this.ringSlots.length; i++) {
      this.ringSlots[i].active = false;
      this.ringSlots[i].mesh.visible = false;
    }
    for (let i = 0; i < this.castGlowSlots.length; i++) {
      this.castGlowSlots[i].active = false;
      this.castGlowSlots[i].mesh.visible = false;
    }
    for (let i = 0; i < this.beamSlots.length; i++) {
      this.beamSlots[i].active = false;
      this.beamSlots[i].mesh.visible = false;
    }
    for (let i = 0; i < this.decalSlots.length; i++) {
      this.decalSlots[i].active = false;
      this.decalSlots[i].mesh.visible = false;
    }
    for (let i = 0; i < this.waveSlots.length; i++) {
      this.waveSlots[i].active = false;
      this.waveSlots[i].mesh.visible = false;
    }
    for (let i = 0; i < this.lightningSlots.length; i++) {
      this.lightningSlots[i].active = false;
      this.lightningSlots[i].mesh.visible = false;
    }
    for (let i = 0; i < this.smokeSlots.length; i++) this.smokeSlots[i].active = false;
    this.smokeInstMesh.count = 0;
    for (let i = 0; i < this.lightSlots.length; i++) {
      this.lightSlots[i].active = false;
      this.lightSlots[i].light.intensity = 0;
      this.lightSlots[i].followProjIdx = -1;
    }
  }

  private getMaxParticles(): number {
    if (this.quality === 'low' || this.effectsIntensity === 'low') {
      return MAX_PARTICLES_TOTAL_LOW;
    }
    if (this.effectsIntensity === 'normal') {
      return Math.round((MAX_PARTICLES_TOTAL_LOW + MAX_PARTICLES_TOTAL_HIGH) * 0.52);
    }
    return MAX_PARTICLES_TOTAL_HIGH;
  }

  private getMaxLights(): number {
    if (this.lightsDisabled) return 0;
    const profile = resolveVfxIntensityProfile(this.effectsIntensity);
    const baseMax = this.quality === 'low' ? MAX_LIGHTS_LOW : MAX_LIGHTS_HIGH;
    return Math.min(baseMax, profile.maxLights);
  }

  private countActiveParticles(): number {
    let n = 0;
    for (let i = 0; i < this.emberSlots.length; i++) if (this.emberSlots[i].active) n++;
    for (let i = 0; i < this.shardSlots.length; i++) if (this.shardSlots[i].active) n++;
    for (let i = 0; i < this.wispSlots.length; i++) if (this.wispSlots[i].active) n++;
    return n;
  }

  public getStats(): VfxStatsSnapshot {
    let activeLights = 0;
    for (let i = 0; i < this.lightSlots.length; i++) if (this.lightSlots[i].active) activeLights++;
    let activeProjectiles = 0;
    for (let i = 0; i < this.projSlots.length; i++) if (this.projSlots[i].active) activeProjectiles++;
    let activeRings = 0;
    for (let i = 0; i < this.ringSlots.length; i++) if (this.ringSlots[i].active) activeRings++;
    let activeBeams = 0;
    for (let i = 0; i < this.beamSlots.length; i++) if (this.beamSlots[i].active) activeBeams++;
    let activeCastGlows = 0;
    for (let i = 0; i < this.castGlowSlots.length; i++) if (this.castGlowSlots[i].active) activeCastGlows++;

    return {
      enabled: this.enabled,
      quality: this.quality,
      activeParticles: this.countActiveParticles(),
      maxParticles: this.getMaxParticles(),
      activeLights,
      maxLights: this.getMaxLights(),
      activeProjectiles,
      activeRings,
      activeBeams,
      activeCastGlows,
      prewarmed: this.prewarmed,
    };
  }

  private acquireLight(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    peakIntensity: number,
    distance: number,
    duration: number,
    followProjIdx = -1
  ): number {
    if (!this.enabled) return -1;
    const cap = this.getMaxLights();
    if (cap <= 0) return -1;

    let chosenIdx = -1;
    let maxRemainingRatio = -1;
    let activeCount = 0;

    for (let i = 0; i < cap; i++) {
      const ls = this.lightSlots[i];
      if (!ls.active) {
        chosenIdx = i;
        break;
      }
      activeCount++;
      const progress = ls.elapsed / Math.max(0.05, ls.duration);
      if (progress > maxRemainingRatio) {
        maxRemainingRatio = progress;
        chosenIdx = i;
      }
    }

    if (chosenIdx < 0 && activeCount >= cap) chosenIdx = 0;
    if (chosenIdx < 0) return -1;

    const slot = this.lightSlots[chosenIdx];
    slot.active = true;
    slot.elapsed = 0;
    slot.duration = duration;
    slot.peakIntensity = this.quality === 'low' ? peakIntensity * 0.72 : peakIntensity;
    slot.followProjIdx = followProjIdx;
    slot.light.color.setHex(colorHex);
    slot.light.distance = distance;
    slot.light.intensity = slot.peakIntensity;
    slot.light.position.set(x, y, z);
    return chosenIdx;
  }

  private spawnCastGlow(x: number, groundY: number, z: number, colorHex: number, scale: number, duration = 0.36) {
    if (!this.enabled) return;
    const maxCap = this.quality === 'low' ? MAX_CAST_GLOWS_LOW : MAX_CAST_GLOWS_HIGH;
    let slot: CastGlowSlot | null = null;
    let activeCount = 0;
    for (let i = 0; i < this.castGlowSlots.length; i++) {
      if (this.castGlowSlots[i].active) {
        activeCount++;
      } else if (!slot) {
        slot = this.castGlowSlots[i];
      }
    }
    if (!slot || activeCount >= maxCap) return;
    slot.active = true;
    slot.elapsed = 0;
    slot.duration = duration;
    slot.baseScale = scale;
    slot.spinSpeed = 4.6;
    slot.mesh.position.set(x, groundY + 0.12, z);
    slot.mesh.rotation.set(-Math.PI / 2, 0, Math.random() * Math.PI);
    slot.mesh.scale.set(scale * 0.65, scale * 0.65, 1);
    const mat = slot.mesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(colorHex);
    if (this.quality !== 'low') mat.color.multiplyScalar(1.28);
    mat.opacity = 0.88;
    slot.mesh.visible = true;
  }

  private spawnRing(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    maxScale: number,
    duration = 0.45,
    startScale = 0.35,
    opacity = 0.86,
    tiltX = -Math.PI / 2
  ) {
    if (!this.enabled) return;
    const maxCap = this.quality === 'low' ? MAX_RINGS_LOW : MAX_RINGS_HIGH;
    let slot: RingSlot | null = null;
    let activeCount = 0;
    for (let i = 0; i < this.ringSlots.length; i++) {
      if (this.ringSlots[i].active) activeCount++;
      else if (!slot) slot = this.ringSlots[i];
    }
    if (!slot || activeCount >= maxCap) return;
    slot.active = true;
    slot.elapsed = 0;
    slot.duration = duration;
    slot.startScale = startScale;
    slot.maxScale = maxScale;
    slot.startOpacity = opacity;
    slot.tiltX = tiltX;
    slot.mesh.position.set(x, y, z);
    slot.mesh.rotation.set(tiltX, 0, Math.random() * Math.PI * 0.5);
    slot.mesh.scale.set(startScale, startScale, 1);
    const mat = slot.mesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(colorHex);
    if (this.quality !== 'low') mat.color.multiplyScalar(1.32);
    mat.opacity = opacity;
    slot.mesh.visible = true;
  }

  private spawnBeam(
    mode: BeamMode,
    x: number,
    y: number,
    z: number,
    yaw: number,
    colorHex: number,
    scaleXZ: number,
    scaleY: number,
    duration: number,
    spinSpeed: number,
    opacity = 0.86
  ) {
    if (!this.enabled) return;
    const maxCap = this.quality === 'low' ? MAX_BEAMS_LOW : MAX_BEAMS_HIGH;
    let slot: BeamSlot | null = null;
    let activeCount = 0;
    for (let i = 0; i < this.beamSlots.length; i++) {
      const bs = this.beamSlots[i];
      if (bs.active) activeCount++;
      else if (!slot && bs.mode === mode) slot = bs;
    }
    if (!slot || activeCount >= maxCap) return;

    slot.active = true;
    slot.elapsed = 0;
    slot.duration = duration;
    slot.baseScale = scaleXZ;
    slot.baseScaleY = scaleY;
    slot.spinSpeed = spinSpeed;
    slot.baseOpacity = opacity;
    slot.mesh.position.set(x, y, z);
    if (mode === 'slash') {
      slot.mesh.rotation.set(-Math.PI * 0.42, yaw, 0);
      slot.mesh.scale.setScalar(scaleXZ);
    } else if (mode === 'pillar') {
      slot.mesh.rotation.set(0, Math.random() * Math.PI, 0);
      slot.mesh.scale.set(scaleXZ, scaleY, scaleXZ);
    } else if (mode === 'spike') {
      slot.mesh.rotation.set((Math.random() - 0.5) * 0.3, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.3);
      slot.mesh.scale.set(scaleXZ, scaleY, scaleXZ);
    } else {
      slot.mesh.rotation.set(0, yaw, 0);
      slot.mesh.scale.setScalar(scaleXZ);
    }
    const mat = slot.mesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(colorHex);
    if (this.quality !== 'low' && mode !== 'spike') {
      mat.color.multiplyScalar(mode === 'pillar' ? 1.48 : 1.38);
    }
    mat.opacity = opacity;
    slot.mesh.visible = true;
  }

  private emitParticle(
    bucket: ParticleBucket,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: number,
    gravity: number,
    duration: number,
    startScale: number,
    swirl = 0,
    drag = 1.6
  ) {
    if (!this.enabled) return;
    const totalCap = this.getMaxParticles();
    if (this.countActiveParticles() >= totalCap) return;

    const list =
      bucket === 'shard' ? this.shardSlots : bucket === 'wisp' ? this.wispSlots : this.emberSlots;
    let slot: ParticleSlot | null = null;
    for (let i = 0; i < list.length; i++) {
      if (!list[i].active) {
        slot = list[i];
        break;
      }
    }
    if (!slot) return;

    _tmpColor.setHex(colorHex);
    if (this.quality !== 'low') _tmpColor.multiplyScalar(bucket === 'ember' ? 1.38 : 1.28);
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.gravity = gravity;
    slot.swirl = swirl;
    slot.drag = drag;
    slot.rotX = Math.random() * Math.PI * 2;
    slot.rotY = Math.random() * Math.PI * 2;
    slot.spinSpeed = bucket === 'shard' ? 9.5 : 4.2;
    slot.elapsed = 0;
    slot.duration = duration;
    slot.startScale = startScale;
    slot.r = _tmpColor.r;
    slot.g = _tmpColor.g;
    slot.b = _tmpColor.b;
  }

  /**
   * Emits elemental lingering particles tailored to each damage element:
   * - fire: buoyant rising embers
   * - ice: spinning crystalline blue shards
   * - death: swirling dark-purple void wisps
   * - holy: ascending radiant gold motes
   * - earth: heavy green stone/spore burst
   * - energy: crisp crackling cyan arcs
   * - heal: gentle rising emerald mist
   * - physical: directional steel/gold impact sparks
   */
  public emitElementalBurst(
    x: number,
    y: number,
    z: number,
    element: DamageElement,
    primaryHex: number,
    secondaryHex: number,
    count: number,
    spreadSpeed = 3.2,
    scaleMult = 1.0,
    dirYaw?: number
  ): void {
    if (!this.enabled) return;
    const profile = resolveVfxIntensityProfile(this.effectsIntensity);
    const styleMult = this.combatStyle === 'enhanced' ? 1.12 : 0.78;
    const effMult = (this.quality === 'low' ? 0.45 : profile.particleMult) * styleMult;
    const capped = Math.max(2, Math.min(28, Math.ceil(count * effMult)));
    const isFire = element === 'fire';
    const isIce = element === 'ice';
    const isDeath = element === 'death';
    const isHoly = element === 'holy';
    const isEarth = element === 'earth';
    const isHeal = element === 'heal';

    const bucket: ParticleBucket = isIce || isEarth ? 'shard' : isDeath || element === 'energy' ? 'wisp' : 'ember';

    for (let i = 0; i < capped; i++) {
      const ang =
        dirYaw !== undefined && element === 'physical'
          ? dirYaw + (Math.random() - 0.5) * 1.45
          : (i / capped) * Math.PI * 2 + Math.random() * 0.65;
      const spd = spreadSpeed * (0.45 + Math.random() * 0.75);
      const col = i % 3 === 0 ? secondaryHex : primaryHex;

      if (isFire) {
        // Buoyant rising fire embers
        this.emitParticle(
          'ember',
          x + (Math.random() - 0.5) * 0.45,
          y + Math.random() * 0.35,
          z + (Math.random() - 0.5) * 0.45,
          Math.cos(ang) * spd * 0.55,
          2.2 + Math.random() * 2.4,
          Math.sin(ang) * spd * 0.55,
          col,
          -2.4,
          0.55 + Math.random() * 0.32,
          (0.75 + Math.random() * 0.45) * scaleMult,
          1.4,
          1.8
        );
      } else if (isIce) {
        // Spinning crystalline blue shards
        this.emitParticle(
          'shard',
          x + (Math.random() - 0.5) * 0.4,
          y + Math.random() * 0.4,
          z + (Math.random() - 0.5) * 0.4,
          Math.cos(ang) * spd * 0.9,
          2.0 + Math.random() * 2.2,
          Math.sin(ang) * spd * 0.9,
          col,
          6.8,
          0.52 + Math.random() * 0.28,
          (0.85 + Math.random() * 0.4) * scaleMult,
          0,
          1.4
        );
      } else if (isDeath) {
        // Swirling dark-purple void wisps
        this.emitParticle(
          'wisp',
          x + Math.cos(ang) * 0.35,
          y + 0.15 + Math.random() * 0.4,
          z + Math.sin(ang) * 0.35,
          Math.cos(ang) * spd * 0.5,
          0.9 + Math.random() * 1.6,
          Math.sin(ang) * spd * 0.5,
          col,
          -0.6,
          0.62 + Math.random() * 0.32,
          (0.85 + Math.random() * 0.45) * scaleMult,
          5.2,
          1.2
        );
      } else if (isHoly || isHeal) {
        // Radiant ascending golden / emerald motes
        this.emitParticle(
          'ember',
          x + (Math.random() - 0.5) * 0.5,
          y + Math.random() * 0.3,
          z + (Math.random() - 0.5) * 0.5,
          Math.cos(ang) * spd * 0.42,
          2.5 + Math.random() * 2.2,
          Math.sin(ang) * spd * 0.42,
          col,
          -1.6,
          0.58 + Math.random() * 0.28,
          (0.7 + Math.random() * 0.4) * scaleMult,
          2.2,
          1.9
        );
      } else if (isEarth) {
        // Poison green cloud wisps + emerald shards
        const isCloud = i % 2 === 1;
        this.emitParticle(
          isCloud ? 'wisp' : 'shard',
          x + (Math.random() - 0.5) * 0.5,
          y + (isCloud ? 0.2 : 0),
          z + (Math.random() - 0.5) * 0.5,
          Math.cos(ang) * spd * (isCloud ? 0.42 : 0.85),
          isCloud ? 0.75 + Math.random() * 1.1 : 2.8 + Math.random() * 2.4,
          Math.sin(ang) * spd * (isCloud ? 0.42 : 0.85),
          isCloud ? 0x22c55e : col,
          isCloud ? -0.5 : 7.6,
          isCloud ? 0.62 + Math.random() * 0.28 : 0.52 + Math.random() * 0.25,
          (isCloud ? 1.05 + Math.random() * 0.4 : 0.8 + Math.random() * 0.4) * scaleMult,
          isCloud ? 2.4 : 0,
          isCloud ? 1.05 : 1.5
        );
      } else {
        // Electric arcs or sharp physical impact sparks
        this.emitParticle(
          bucket,
          x,
          y,
          z,
          Math.cos(ang) * spd * 1.15,
          1.6 + Math.random() * 2.1,
          Math.sin(ang) * spd * 1.15,
          col,
          element === 'energy' ? 1.8 : 6.4,
          0.34 + Math.random() * 0.18,
          (0.75 + Math.random() * 0.38) * scaleMult,
          element === 'energy' ? 3.5 : 0,
          2.1
        );
      }
    }
  }

  public spawnCastGlowForFx(fx: CombatEffectEvent, fromGroundY: number) {
    if (!this.enabled) return;
    const look = resolveSpellVfxLook(fx.spellId, fx.element);
    const enhanced = this.combatStyle === 'enhanced';
    if (fx.spellId || fx.element !== 'physical') {
      const ringScale = look.castRingScale * (enhanced ? 1.24 : 1.0);
      this.spawnCastGlow(fx.fromX, fromGroundY, fx.fromZ, look.primaryColor, ringScale, enhanced ? 0.48 : 0.38);
      if (enhanced) {
        this.spawnRing(fx.fromX, fromGroundY + 0.16, fx.fromZ, look.secondaryColor, ringScale * 1.18, 0.34, 0.28, 0.72);
      }
      this.emitElementalBurst(
        fx.fromX,
        fromGroundY + 0.9,
        fx.fromZ,
        fx.element,
        look.primaryColor,
        look.secondaryColor,
        this.quality === 'low' ? 3 : enhanced ? 8 : 6,
        enhanced ? 1.85 : 1.4,
        enhanced ? 0.82 : 0.65
      );
    }
  }

  /** Pooled death smoke burst; bosses trigger a dramatic multi-ring shockwave & pillar. */
  public spawnKillBurst(
    x: number,
    groundY: number,
    z: number,
    isBoss: boolean,
    element: DamageElement = 'death'
  ) {
    if (!this.enabled) return;
    const enhanced = this.combatStyle === 'enhanced';
    const profile = resolveVfxIntensityProfile(this.effectsIntensity);
    const smokeCount = Math.max(4, Math.ceil((isBoss ? 22 : 10) * profile.particleMult));

    // Rising smoke puffs (charcoal/slate-gray blended with faint element tint)
    for (let i = 0; i < smokeCount; i++) {
      const ang = (i / smokeCount) * Math.PI * 2 + Math.random() * 0.5;
      const spd = (isBoss ? 3.8 : 2.1) * (0.4 + Math.random() * 0.75);
      const col = i % 3 === 0 ? 0x64748b : i % 3 === 1 ? 0x475569 : isBoss ? 0xf59e0b : 0x94a3b8;
      this.emitParticle(
        'wisp',
        x + Math.cos(ang) * (isBoss ? 0.65 : 0.28),
        groundY + 0.35 + Math.random() * 0.5,
        z + Math.sin(ang) * (isBoss ? 0.65 : 0.28),
        Math.cos(ang) * spd * 0.65,
        (isBoss ? 1.8 : 1.1) + Math.random() * 1.4,
        Math.sin(ang) * spd * 0.65,
        col,
        -0.4,
        isBoss ? 0.95 + Math.random() * 0.5 : 0.58 + Math.random() * 0.28,
        (isBoss ? 1.55 : 0.95) * (enhanced ? 1.1 : 0.85),
        isBoss ? 3.8 : 2.0,
        1.0
      );
    }

    if (isBoss) {
      this.spawnRing(x, groundY + 0.2, z, 0xfacc15, 7.6, 0.95, 0.6, 0.95);
      this.spawnRing(x, groundY + 0.28, z, 0xf97316, 5.8, 0.78, 0.45, 0.9);
      this.spawnRing(x, groundY + 0.36, z, 0xfef08a, 9.2, 1.18, 0.5, 0.78);
      this.spawnBeam('pillar', x, groundY + 0.1, z, 0, 0xfacc15, 1.75, 5.4, 0.95, 3.0, 0.88);
      this.emitElementalBurst(x, groundY + 1.0, z, 'fire', 0xfacc15, 0xef4444, 22, 5.8, 1.32);
      this.acquireLight(x, groundY + 2.4, z, 0xfacc15, 5.2, 16, 0.85);
    } else if (enhanced) {
      const look = resolveSpellVfxLook(undefined, element);
      this.spawnRing(x, groundY + 0.16, z, look.secondaryColor, 2.25, 0.46, 0.32, 0.72);
      this.emitElementalBurst(x, groundY + 0.75, z, element === 'physical' ? 'fire' : element, 0xfde68a, 0x94a3b8, 6, 2.6, 0.85);
      this.acquireLight(x, groundY + 1.4, z, look.primaryColor, 2.0, 8, 0.28);
    }
  }

  /** Pooled gentle loot sparkle rising from corpses/loot bags. */
  public spawnLootSparkle(x: number, y: number, z: number, isRare = false) {
    if (!this.enabled) return;
    const profile = resolveVfxIntensityProfile(this.effectsIntensity);
    if (!profile.allowLootSparkles) return;
    const ang = Math.random() * Math.PI * 2;
    const rad = Math.random() * 0.38;
    this.emitParticle(
      'ember',
      x + Math.cos(ang) * rad,
      y + 0.12 + Math.random() * 0.25,
      z + Math.sin(ang) * rad,
      (Math.random() - 0.5) * 0.28,
      0.85 + Math.random() * 0.65,
      (Math.random() - 0.5) * 0.28,
      isRare ? 0xfacc15 : 0xfef08a,
      -0.35,
      0.5 + Math.random() * 0.35,
      isRare ? 0.68 : 0.48,
      0,
      1.6
    );
  }

  /** Pooled lightweight biome footstep puff (dirt dust, snow puff, water splash + ripple ring). */
  public spawnFootstepPuff(
    x: number,
    groundY: number,
    z: number,
    surface: 'dirt' | 'grass' | 'sand' | 'snow' | 'water' | 'stone',
    armorTier: 'cloth' | 'leather' | 'plate' = 'cloth'
  ) {
    if (!this.enabled) return;
    if (this.quality === 'low' && surface !== 'water' && surface !== 'snow') return;
    const count =
      this.quality === 'low'
        ? 1
        : armorTier === 'plate' || surface === 'water' || surface === 'snow'
        ? 3
        : 2;

    const hex =
      surface === 'snow'
        ? 0xe0f2fe
        : surface === 'water'
        ? 0xbae6fd
        : surface === 'sand'
        ? 0xe7c68c
        : surface === 'grass'
        ? 0x86efac
        : 0xa8a29e;

    if (surface === 'water' && this.quality !== 'low') {
      this.spawnRing(x, groundY + 0.08, z, 0x93c5fd, 0.95, 0.34, 0.22, 0.55);
    }

    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (surface === 'water' ? 1.55 : 0.9) * (0.55 + Math.random() * 0.55);
      this.emitParticle(
        surface === 'water' || surface === 'snow' ? 'shard' : 'wisp',
        x + Math.cos(ang) * 0.14,
        groundY + 0.09,
        z + Math.sin(ang) * 0.14,
        Math.cos(ang) * spd,
        surface === 'water' ? 1.35 + Math.random() * 0.8 : 0.5 + Math.random() * 0.45,
        Math.sin(ang) * spd,
        hex,
        surface === 'water' ? 5.6 : 1.2,
        0.24 + Math.random() * 0.14,
        armorTier === 'plate' ? 0.52 : 0.4,
        0,
        2.4
      );
    }
  }

  /** Pooled directional weapon swing arc emitted right as a melee attack begins. */
  public spawnSwingTrail(
    x: number,
    y: number,
    z: number,
    aimYaw: number,
    weaponCategory?: 'sword' | 'axe' | 'club' | 'bow' | 'wand',
    isCrit = false,
    rarityHex?: number
  ) {
    if (!this.enabled) return;
    if (weaponCategory === 'bow' || weaponCategory === 'wand') return;
    const hex = isCrit
      ? 0xfacc15
      : rarityHex
      ? rarityHex
      : weaponCategory === 'axe'
      ? 0xfb923c
      : weaponCategory === 'club'
      ? 0xfde047
      : 0xe2e8f0;
    const scale = (isCrit ? 1.35 : 1.05) * (weaponCategory === 'axe' ? 1.12 : 1.0) * (rarityHex ? 1.08 : 1.0);
    this.spawnBeam('slash', x, y, z, aimYaw, hex, scale, scale, 0.2, 10.5, isCrit ? 0.92 : rarityHex ? 0.8 : 0.68);
  }

  /** Ground danger ring alerting player right as a monster or boss strikes. */
  public spawnMonsterWindupTelegraph(
    x: number,
    groundY: number,
    z: number,
    radius: number,
    isBoss: boolean
  ) {
    if (!this.enabled) return;
    const col = isBoss ? 0xf97316 : 0xef4444;
    const r = Math.max(1.15, Math.min(4.2, radius));
    this.spawnRing(x, groundY + 0.11, z, col, r * 1.15, isBoss ? 0.34 : 0.22, r * 0.55, isBoss ? 0.85 : 0.62);
    if (isBoss) {
      this.spawnRing(x, groundY + 0.15, z, 0xfacc15, r * 1.45, 0.42, r * 0.4, 0.72);
    }
  }

  /** Pooled loot-magnet wisp burst flying from ground bag toward the looting player + golden pop ring. */
  public spawnPickupMagnet(
    fromX: number,
    fromY: number,
    fromZ: number,
    toX: number,
    toY: number,
    toZ: number,
    isRare = false
  ) {
    if (!this.enabled) return;
    const hex = isRare ? 0xfacc15 : 0xfef08a;
    this.spawnRing(fromX, fromY + 0.12, fromZ, hex, isRare ? 1.65 : 1.15, 0.28, 0.25, 0.78);
    const dx = toX - fromX;
    const dy = toY + 0.85 - fromY;
    const dz = toZ - fromZ;
    const count = this.quality === 'low' ? 2 : isRare ? 6 : 4;
    const dur = 0.26;
    for (let i = 0; i < count; i++) {
      this.emitParticle(
        'ember',
        fromX + (Math.random() - 0.5) * 0.24,
        fromY + 0.2 + Math.random() * 0.2,
        fromZ + (Math.random() - 0.5) * 0.24,
        (dx / dur) * (0.85 + Math.random() * 0.3),
        (dy / dur) + 0.8 + Math.random() * 0.6,
        (dz / dur) * (0.85 + Math.random() * 0.3),
        hex,
        0.5,
        dur + Math.random() * 0.08,
        isRare ? 0.72 : 0.54,
        2.5,
        0.8
      );
    }
  }

  /** Pooled metallic glint ring + crisp sparks emitted when equipping/swapping weapons or armor. */
  public spawnEquipGlint(x: number, groundY: number, z: number, colorHex = 0xe2e8f0) {
    if (!this.enabled) return;
    this.spawnRing(x, groundY + 0.16, z, colorHex, 1.35, 0.28, 0.42, 0.72);
    const count = this.quality === 'low' ? 3 : 6;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      this.emitParticle(
        'ember',
        x + Math.cos(ang) * 0.26,
        groundY + 0.85 + Math.random() * 0.55,
        z + Math.sin(ang) * 0.26,
        Math.cos(ang) * 0.85,
        1.15 + Math.random() * 0.9,
        Math.sin(ang) * 0.85,
        colorHex,
        0.34,
        0.32 + Math.random() * 0.12,
        0.66,
        0.8,
        0.65
      );
    }
  }

  /** Pooled metallic spark burst + rim flash ring when a shield blocks or parries an attack. */
  public spawnShieldBlockFlash(x: number, hitY: number, z: number, isParry = false) {
    if (!this.enabled) return;
    const hex = isParry ? 0xfbbf24 : 0xbae6fd;
    this.spawnRing(x, hitY, z, hex, isParry ? 1.55 : 1.18, 0.2, 0.35, isParry ? 0.92 : 0.76);
    const count = this.quality === 'low' ? 3 : isParry ? 8 : 5;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 2.1;
      this.emitParticle(
        'ember',
        x,
        hitY,
        z,
        Math.cos(ang) * spd,
        1.2 + Math.random() * 1.8,
        Math.sin(ang) * spd,
        i % 2 === 0 ? 0xffffff : hex,
        0.32,
        0.22 + Math.random() * 0.1,
        0.72,
        2.2,
        0.88
      );
    }
  }

  /** Pooled burst halo for eat food / potion / chest open / level-up cues. */
  public spawnStatusFlash(
    x: number,
    groundY: number,
    z: number,
    primaryHex: number,
    secondaryHex: number,
    radius = 1.6,
    particleCount = 10
  ) {
    if (!this.enabled) return;
    this.spawnRing(x, groundY + 0.16, z, primaryHex, radius, 0.44, 0.3, 0.82);
    this.emitElementalBurst(x, groundY + 0.85, z, 'heal', primaryHex, secondaryHex, particleCount, 2.2, 0.82);
  }

  public launchProjectile(
    fx: CombatEffectEvent,
    fromX: number,
    fromY: number,
    fromZ: number,
    toX: number,
    toY: number,
    toZ: number,
    isAoeArrival = false
  ) {
    if (!this.enabled) return;
    const look = resolveSpellVfxLook(fx.spellId, fx.element);
    const shape: ProjectileShape =
      fx.spellId
        ? look.projectileShape
        : fx.weaponCategory === 'bow'
        ? 'spear'
        : fx.element === 'ice'
        ? 'shard'
        : fx.element === 'energy'
        ? 'bolt'
        : 'orb';

    const maxProjCap = this.quality === 'low' ? MAX_PROJECTILES_LOW : MAX_PROJECTILES_HIGH;
    let slot: ProjectileSlot | null = null;
    let activeCount = 0;
    let idx = -1;
    for (let i = 0; i < this.projSlots.length; i++) {
      const ps = this.projSlots[i];
      if (ps.active) {
        activeCount++;
      } else if (!slot && ps.shape === shape) {
        slot = ps;
        idx = i;
      }
    }
    if (!slot || activeCount >= maxProjCap) {
      // Fallback: pick any inactive projectile slot
      for (let i = 0; i < this.projSlots.length; i++) {
        if (!this.projSlots[i].active) {
          slot = this.projSlots[i];
          idx = i;
          break;
        }
      }
    }
    if (!slot || activeCount >= maxProjCap) return;

    const colorHex = look.primaryColor;
    slot.active = true;
    slot.from.set(fromX, fromY, fromZ);
    slot.to.set(toX, toY, toZ);
    slot.elapsed = 0;
    slot.duration = isAoeArrival
      ? 0.14
      : fx.spellId
      ? look.projectileSpeedSec
      : fx.weaponCategory === 'bow'
      ? 0.17
      : 0.22;
    slot.arcHeight = shape === 'spear' ? 0.34 : shape === 'bolt' ? 0.18 : 0.65;
    slot.spin = shape === 'shard';
    slot.trailColor = look.trailColor;
    slot.trailRate = fx.spellId ? look.trailRate : 26;
    slot.trailAccum = 0;
    slot.hasPayload = true;
    slot.isAoeArrival = isAoeArrival;
    slot.payloadFx = fx;

    slot.mesh.position.copy(slot.from);
    if (shape === 'spear' || shape === 'bolt' || shape === 'shard') {
      slot.mesh.lookAt(slot.to);
    }
    slot.mesh.scale.setScalar(fx.spellId ? 1.08 : 0.9);
    const projMat = slot.mesh.material as THREE.MeshBasicMaterial;
    projMat.color.setHex(colorHex);
    if (this.quality !== 'low') {
      projMat.color.multiplyScalar(fx.spellId || fx.element !== 'physical' ? 1.52 : 1.15);
    }
    slot.mesh.visible = true;

    // Attach dynamic point light to magic/spell projectiles
    if (fx.spellId || fx.element !== 'physical') {
      slot.lightSlotIdx = this.acquireLight(
        fromX,
        fromY,
        fromZ,
        colorHex,
        look.lightIntensity * 0.85,
        look.lightDistance * 0.85,
        slot.duration + 0.18,
        idx
      );
    } else {
      slot.lightSlotIdx = -1;
    }
  }

  /** Spawns a readable ground telegraph ring before AoE/wave impacts arrive. */
  public spawnTelegraphRing(
    x: number,
    groundY: number,
    z: number,
    colorHex: number,
    radius: number,
    duration = 0.28
  ) {
    if (!this.enabled) return;
    this.spawnRing(x, groundY + 0.12, z, colorHex, Math.max(1.2, radius * 0.92), duration, Math.max(1.1, radius * 0.88), 0.78);
  }

  /** Spawns a ground elemental decal (scorch mark, frost patch, acid puddle, void stain, storm burn). */
  public spawnGroundDecal(
    x: number,
    groundY: number,
    z: number,
    element: DamageElement,
    scale = 1.0
  ) {
    if (!this.enabled || element === 'heal' || element === 'physical') return;
    const maxCap = this.quality === 'low' ? MAX_DECALS_LOW : MAX_DECALS_HIGH;
    let slot: DecalSlot | null = null;
    let oldestIdx = 0;
    let oldestElapsed = -1;
    let activeCount = 0;
    for (let i = 0; i < this.decalSlots.length; i++) {
      const d = this.decalSlots[i];
      if (d.active) {
        activeCount++;
        if (d.elapsed > oldestElapsed) {
          oldestElapsed = d.elapsed;
          oldestIdx = i;
        }
      } else if (!slot) {
        slot = d;
      }
    }
    if (!slot || activeCount >= maxCap) {
      slot = this.decalSlots[oldestIdx];
    }
    const spec = resolveElementDecalColor(element);
    slot.active = true;
    slot.elapsed = 0;
    slot.duration = spec.duration;
    slot.baseOpacity = spec.opacity;
    slot.targetScale = Math.max(0.65, Math.min(2.6, scale));
    slot.mesh.position.set(x, groundY + 0.05, z);
    slot.mesh.rotation.set(-Math.PI / 2, 0, Math.random() * Math.PI * 2);
    slot.mesh.scale.set(slot.targetScale * 0.75, slot.targetScale * 0.75, 1);
    const mat = slot.mesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(spec.hex);
    mat.opacity = spec.opacity;
    slot.mesh.visible = true;
  }

  /** Spawns a sweeping directional 3D elemental wave front along cast yaw. */
  public spawnWaveFront(
    fromX: number,
    groundY: number,
    fromZ: number,
    aimYaw: number,
    element: DamageElement,
    range = 4.6
  ) {
    if (!this.enabled) return;
    const maxCap = this.quality === 'low' ? MAX_WAVES_LOW : MAX_WAVES_HIGH;
    let slot: WaveSlot | null = null;
    let activeCount = 0;
    for (let i = 0; i < this.waveSlots.length; i++) {
      if (this.waveSlots[i].active) activeCount++;
      else if (!slot) slot = this.waveSlots[i];
    }
    if (!slot || activeCount >= maxCap) return;
    const look = resolveSpellVfxLook(undefined, element);
    slot.active = true;
    slot.originX = fromX;
    slot.originZ = fromZ;
    slot.dirX = Math.sin(aimYaw);
    slot.dirZ = Math.cos(aimYaw);
    slot.groundY = groundY;
    slot.range = Math.max(2.6, Math.min(8.5, range));
    slot.elapsed = 0;
    slot.duration = 0.42;
    slot.baseScale = Math.max(1.05, range * 0.42);
    slot.baseOpacity = 0.88;
    slot.mesh.position.set(fromX + slot.dirX * 0.5, groundY + 0.58, fromZ + slot.dirZ * 0.5);
    // Align ring arc opening with cast direction in XZ plane
    slot.mesh.rotation.set(-Math.PI / 2, 0, aimYaw - Math.PI * 0.5);
    slot.mesh.scale.setScalar(slot.baseScale * 0.55);
    const mat = slot.mesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(look.primaryColor);
    if (this.quality !== 'low') mat.color.multiplyScalar(1.42);
    mat.opacity = slot.baseOpacity;
    slot.mesh.visible = true;
  }

  /** Spawns a crisp vertical jagged 3D lightning bolt strike from above. */
  public spawnLightningBolt(x: number, groundY: number, z: number, colorHex = 0xbae6fd) {
    if (!this.enabled) return;
    const maxCap = this.quality === 'low' ? MAX_LIGHTNING_LOW : MAX_LIGHTNING_HIGH;
    let slot: LightningSlot | null = null;
    let activeCount = 0;
    for (let i = 0; i < this.lightningSlots.length; i++) {
      if (this.lightningSlots[i].active) activeCount++;
      else if (!slot) slot = this.lightningSlots[i];
    }
    if (!slot || activeCount >= maxCap) return;
    slot.active = true;
    slot.elapsed = 0;
    slot.duration = 0.24;
    slot.baseOpacity = 0.96;
    slot.mesh.position.set(x, groundY + 0.05, z);
    slot.mesh.rotation.set(0, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.14);
    slot.mesh.scale.set(1 + Math.random() * 0.4, 1.0, 1 + Math.random() * 0.4);
    const mat = slot.mesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(colorHex);
    if (this.quality !== 'low') mat.color.multiplyScalar(1.85);
    mat.opacity = slot.baseOpacity;
    slot.mesh.visible = true;
  }

  /** Emits dark rising charcoal smoke puffs for bold fire/explosion contrast. */
  public spawnSmokePlume(x: number, groundY: number, z: number, count: number, scale = 0.72) {
    if (!this.enabled) return;
    const cap = this.quality === 'low' ? MAX_SMOKE_LOW : MAX_SMOKE_HIGH;
    let activeNow = 0;
    for (let i = 0; i < this.smokeSlots.length; i++) if (this.smokeSlots[i].active) activeNow++;
    const toSpawn = Math.min(count, Math.max(0, cap - activeNow));
    let spawned = 0;
    for (let i = 0; i < this.smokeSlots.length && spawned < toSpawn; i++) {
      const s = this.smokeSlots[i];
      if (s.active) continue;
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.45 + Math.random() * 1.1;
      s.active = true;
      s.x = x + Math.cos(ang) * 0.28;
      s.y = groundY + 0.35 + Math.random() * 0.3;
      s.z = z + Math.sin(ang) * 0.28;
      s.vx = Math.cos(ang) * spd;
      s.vy = 1.15 + Math.random() * 1.25;
      s.vz = Math.sin(ang) * spd;
      s.elapsed = 0;
      s.duration = 0.72 + Math.random() * 0.45;
      s.startScale = scale * (0.75 + Math.random() * 0.5);
      s.shade = 0.14 + Math.random() * 0.16;
      spawned++;
    }
  }

  public spawnImpactBurst(
    fx: CombatEffectEvent,
    toGroundY: number,
    toY: number,
    aimYaw: number,
    targetTemplateId?: string
  ) {
    if (!this.enabled) return;
    const look = resolveSpellVfxLook(fx.spellId, fx.element);
    const fxFloor = normalizeFloor(fx.floor);
    const colorHex = fx.isCrit && fx.element === 'physical' ? 0xfacc15 : look.primaryColor;
    const secHex = look.secondaryColor;

    if (fx.kind === 'aoe') {
      const radius = fx.radius ?? look.shockwaveScale;
      this.spawnRing(fx.toX, toGroundY + 0.14, fx.toZ, colorHex, radius, 0.56, 0.45, 0.9);
      if (look.doubleShockwave) {
        this.spawnRing(fx.toX, toGroundY + 0.2, fx.toZ, secHex, radius * 1.16, 0.64, 0.3, 0.82);
      }

      // Crescent slashes (Knight Whirlwind / Fierce Berserk / Charge)
      if (look.slashCount > 0) {
        const arcScale = Math.max(1.25, radius * 0.48);
        for (let s = 0; s < look.slashCount; s++) {
          this.spawnBeam(
            'slash',
            fx.toX,
            toGroundY + 1.12 + s * 0.14,
            fx.toZ,
            aimYaw + (s * Math.PI * 2) / Math.max(2, look.slashCount),
            s % 2 === 0 ? colorHex : secHex,
            arcScale * (1 + s * 0.06),
            arcScale,
            0.32,
            9.2
          );
        }
      }

      // Elemental pillars (Flame Wave, Pyreblast, Hellfire, Berserk, Caldera, Bloom, Provoke)
      if (look.pillarCount > 0) {
        this.spawnBeam(
          'pillar',
          fx.toX,
          toGroundY + 0.08,
          fx.toZ,
          0,
          colorHex,
          radius > 5 ? 1.55 : 1.1,
          look.pillarHeight,
          0.6,
          3.8,
          0.82
        );
        if (look.pillarCount > 1) {
          const ringP = look.pillarCount - 1;
          for (let p = 0; p < ringP; p++) {
            const ang = (p / ringP) * Math.PI * 2 + 0.35;
            const px = fx.toX + Math.cos(ang) * (radius * 0.54);
            const pz = fx.toZ + Math.sin(ang) * (radius * 0.54);
            this.spawnBeam(
              'pillar',
              px,
              groundHeightAt(px, pz, fxFloor) + 0.08,
              pz,
              ang,
              p % 2 === 0 ? secHex : colorHex,
              0.92,
              look.pillarHeight * 0.72,
              0.52,
              3.2,
              0.76
            );
          }
        }
      }

      // Ice / Earth erupting spikes
      if (look.spikeCount > 0) {
        for (let s = 0; s < look.spikeCount; s++) {
          const ang = (s / look.spikeCount) * Math.PI * 2;
          const px = fx.toX + Math.cos(ang) * (radius * 0.52);
          const pz = fx.toZ + Math.sin(ang) * (radius * 0.52);
          this.spawnBeam(
            'spike',
            px,
            groundHeightAt(px, pz, fxFloor) - 0.14,
            pz,
            ang,
            s % 2 === 0 ? colorHex : secHex,
            radius > 6 ? 1.4 : 1.15,
            radius > 6 ? 1.45 : 1.18,
            0.54,
            0,
            0.9
          );
        }
      }

      // Protective Sanctuary / Bastion / Arcane Barrier domes
      if (look.dome) {
        this.spawnBeam('dome', fx.toX, toGroundY + 1.25, fx.toZ, 0, colorHex, 1.08, 1.08, 0.64, 2.5, 0.8);
      }

      this.emitElementalBurst(
        fx.toX,
        toGroundY + 0.85,
        fx.toZ,
        fx.element,
        colorHex,
        secHex,
        look.lingerCount,
        radius > 5 ? 5.2 : 3.8,
        radius > 5 ? 1.15 : 0.95
      );
      this.spawnGroundDecal(fx.toX, toGroundY, fx.toZ, fx.element, Math.max(1.15, radius * 0.42));
      if (fx.element === 'fire' || fx.element === 'death') {
        this.spawnSmokePlume(fx.toX, toGroundY, fx.toZ, this.quality === 'low' ? 3 : 7, radius > 5 ? 1.1 : 0.82);
      }
      if (fx.element === 'energy') {
        this.spawnLightningBolt(fx.toX, toGroundY, fx.toZ, 0xe0f2fe);
      }
      if (isWaveSpellId(fx.spellId) || fx.element === 'fire' || fx.element === 'ice' || fx.element === 'earth') {
        this.spawnWaveFront(fx.fromX, toGroundY, fx.fromZ, aimYaw, fx.element, Math.max(3.6, radius * 0.95));
      }
      this.acquireLight(fx.toX, toGroundY + 1.8, fx.toZ, colorHex, look.lightIntensity, look.lightDistance, 0.48);
      return;
    }

    if (fx.kind === 'heal') {
      this.spawnRing(fx.toX, toGroundY + 0.16, fx.toZ, colorHex, look.shockwaveScale, 0.52, 0.4, 0.88);
      this.emitElementalBurst(fx.toX, toGroundY + 0.7, fx.toZ, 'heal', colorHex, secHex, look.lingerCount, 1.8, 0.9);
      this.acquireLight(fx.toX, toGroundY + 1.6, fx.toZ, colorHex, look.lightIntensity, look.lightDistance, 0.4);
      return;
    }

    if (fx.kind === 'levelup' || fx.kind === 'skillup') {
      this.spawnRing(fx.toX, toGroundY + 0.18, fx.toZ, 0xfacc15, 3.4, 0.8, 0.4, 0.92);
      this.spawnRing(fx.toX, toGroundY + 0.24, fx.toZ, 0xfef08a, 2.4, 0.65, 0.3, 0.88);
      this.spawnBeam('pillar', fx.toX, toGroundY + 0.08, fx.toZ, 0, 0xfacc15, 0.95, 4.4, 0.74, 3.2, 0.84);
      this.emitElementalBurst(fx.toX, toGroundY + 0.9, fx.toZ, 'holy', 0xfacc15, 0xfef08a, 18, 2.6, 1.05);
      this.acquireLight(fx.toX, toGroundY + 2.0, fx.toZ, 0xfacc15, 4.2, 12, 0.65);
      return;
    }

    // Projectile / Direct Hit Impact Burst
    if (fx.blocked) {
      this.spawnRing(fx.toX, toY, fx.toZ, 0x93c5fd, 1.25, 0.26, 0.25, 0.85, -Math.PI * 0.25);
      this.emitElementalBurst(fx.toX, toY, fx.toZ, 'physical', 0x93c5fd, 0xe2e8f0, 6, 2.6, 0.75, aimYaw + Math.PI);
      return;
    }

    const critMult = fx.isCrit ? 1.32 : 1.0;
    this.spawnRing(
      fx.toX,
      toGroundY + 0.14,
      fx.toZ,
      colorHex,
      look.shockwaveScale * critMult,
      0.38,
      0.32,
      0.88
    );
    if (look.doubleShockwave || fx.isCrit) {
      this.spawnRing(
        fx.toX,
        toGroundY + 0.2,
        fx.toZ,
        fx.isCrit ? 0xfacc15 : secHex,
        look.shockwaveScale * 1.25 * critMult,
        0.46,
        0.28,
        0.8
      );
    }

    if (look.pillarCount > 0 && fx.spellId) {
      this.spawnBeam('pillar', fx.toX, toGroundY + 0.08, fx.toZ, aimYaw, colorHex, 0.8 * critMult, look.pillarHeight, 0.38, 4.2, 0.82);
    }
    if (look.spikeCount > 0 && fx.spellId) {
      const nSpikes = Math.min(3, look.spikeCount);
      for (let s = 0; s < nSpikes; s++) {
        const ang = aimYaw + (s - 1) * 0.9;
        this.spawnBeam(
          'spike',
          fx.toX + Math.cos(ang) * 0.42,
          toGroundY - 0.12,
          fx.toZ + Math.sin(ang) * 0.42,
          ang,
          s % 2 === 0 ? colorHex : secHex,
          0.95 * critMult,
          0.95 * critMult,
          0.42,
          0,
          0.88
        );
      }
    }
    if (fx.combatSource === 'player_hit' && (!fx.spellId || look.slashCount > 0)) {
      const slashes = fx.isCrit ? Math.max(1, look.slashCount || 1) : look.slashCount || (fx.weaponCategory !== 'bow' && fx.weaponCategory !== 'wand' ? 1 : 0);
      for (let s = 0; s < slashes; s++) {
        this.spawnBeam(
          'slash',
          fx.toX,
          toY + s * 0.12,
          fx.toZ,
          aimYaw + s * 1.25,
          fx.isCrit ? 0xfacc15 : colorHex,
          1.15 * critMult,
          1.15 * critMult,
          0.28,
          9.4,
          0.92
        );
      }
    }

    const burstCount = fx.spellId ? look.lingerCount : fx.isCrit ? 11 : 6;
    // Target-material-specific impact particles (bone dust / armor sparks / blood droplets)
    let targetPrim = fx.isCrit ? 0xfacc15 : colorHex;
    let targetSec = secHex;
    const matTemplate = targetTemplateId ?? fx.attackerTemplateId;
    if (fx.element === 'physical' && !fx.spellId && matTemplate) {
      const tpl = matTemplate.toLowerCase();
      if (tpl.includes('skeleton') || tpl.includes('lich') || tpl.includes('mummy')) {
        targetPrim = fx.isCrit ? 0xfacc15 : 0xe7e5e4;
        targetSec = 0xd6d3d1;
      } else if (tpl.includes('golem') || tpl.includes('cyclops') || tpl.includes('orc') || tpl.includes('crab') || tpl.includes('beetle')) {
        targetPrim = fx.isCrit ? 0xfef08a : 0xfbbf24;
        targetSec = 0xf8fafc;
      } else if (tpl.includes('slime') || tpl.includes('spider') || tpl.includes('viper')) {
        targetPrim = fx.isCrit ? 0xfacc15 : 0x4ade80;
        targetSec = 0x16a34a;
      } else {
        targetPrim = fx.isCrit ? 0xfacc15 : 0xf87171;
        targetSec = 0xfef08a;
      }
    }
    this.emitElementalBurst(
      fx.toX,
      toY,
      fx.toZ,
      fx.element,
      targetPrim,
      targetSec,
      burstCount,
      fx.isCrit ? 4.4 : 3.2,
      critMult,
      aimYaw
    );

    if (fx.element === 'fire' || fx.element === 'ice' || fx.element === 'earth' || fx.element === 'death' || fx.element === 'energy') {
      this.spawnGroundDecal(fx.toX, toGroundY, fx.toZ, fx.element, fx.isCrit ? 1.15 : 0.78);
    }
    if (fx.element === 'fire') {
      this.spawnSmokePlume(fx.toX, toGroundY, fx.toZ, this.quality === 'low' ? 2 : 4, fx.isCrit ? 0.85 : 0.62);
    }
    if (fx.element === 'energy' && (fx.spellId || fx.isCrit)) {
      this.spawnLightningBolt(fx.toX, toGroundY, fx.toZ, fx.isCrit ? 0xfef08a : 0xbae6fd);
    }

    if (fx.spellId || fx.isCrit || fx.element !== 'physical') {
      this.acquireLight(
        fx.toX,
        toY + 0.4,
        fx.toZ,
        fx.isCrit ? 0xfacc15 : colorHex,
        look.lightIntensity * critMult,
        look.lightDistance,
        0.34
      );
    }
  }

  public update(dt: number, onProjectileImpact: ImpactCallback) {
    if (!this.enabled) return;

    // 1. Update Projectiles + Trail Particles + Projectile PointLights
    for (let i = 0; i < this.projSlots.length; i++) {
      const p = this.projSlots[i];
      if (!p.active) continue;
      p.elapsed += dt;
      const t = Math.min(1, p.elapsed / p.duration);

      _prevPos.copy(p.mesh.position);
      _tmpPos.lerpVectors(p.from, p.to, t);
      _tmpPos.y += Math.sin(t * Math.PI) * p.arcHeight;
      p.mesh.position.copy(_tmpPos);

      if (p.spin) {
        p.mesh.rotation.x += dt * 11;
        p.mesh.rotation.y += dt * 9;
      } else if (p.shape === 'spear' || p.shape === 'bolt') {
        const nextT = Math.min(1, t + 0.05);
        _prevPos.lerpVectors(p.from, p.to, nextT);
        _prevPos.y += Math.sin(nextT * Math.PI) * p.arcHeight;
        p.mesh.lookAt(_prevPos);
      }

      // Trail emission along flight (bolder in enhanced mode, scaled by effectsIntensity)
      const profile = resolveVfxIntensityProfile(this.effectsIntensity);
      const styleTrailMult = this.combatStyle === 'enhanced' ? 1.38 : 0.9;
      const effRate = (this.quality === 'low' ? p.trailRate * 0.4 : p.trailRate * profile.trailOpacityMult) * styleTrailMult;
      p.trailAccum += dt * effRate;
      while (p.trailAccum >= 1) {
        p.trailAccum -= 1;
        const bucket: ParticleBucket =
          p.shape === 'shard' ? 'shard' : p.shape === 'bolt' ? 'wisp' : 'ember';
        this.emitParticle(
          bucket,
          _tmpPos.x + (Math.random() - 0.5) * 0.16,
          _tmpPos.y + (Math.random() - 0.5) * 0.16,
          _tmpPos.z + (Math.random() - 0.5) * 0.16,
          (Math.random() - 0.5) * 0.72,
          0.35 + Math.random() * 0.55,
          (Math.random() - 0.5) * 0.72,
          p.trailColor,
          bucket === 'shard' ? 2.5 : -0.8,
          (this.combatStyle === 'enhanced' ? 0.28 : 0.22) + Math.random() * 0.12,
          0.55 * profile.trailScaleMult * (this.combatStyle === 'enhanced' ? 1.18 : 0.95),
          0,
          2.2
        );
      }

      if (p.lightSlotIdx >= 0) {
        const ls = this.lightSlots[p.lightSlotIdx];
        if (ls && ls.active && ls.followProjIdx === i) {
          ls.light.position.copy(_tmpPos);
        }
      }

      if (t >= 1) {
        p.active = false;
        p.mesh.visible = false;
        if (p.lightSlotIdx >= 0) {
          const ls = this.lightSlots[p.lightSlotIdx];
          if (ls && ls.followProjIdx === i) ls.followProjIdx = -1;
          p.lightSlotIdx = -1;
        }
        const fx = p.payloadFx;
        const fromProj = !p.isAoeArrival;
        p.payloadFx = null;
        p.hasPayload = false;
        if (fx) {
          onProjectileImpact(fx, p.to.x, p.to.y, p.to.z, fromProj);
        }
      }
    }

    // 2. Update Cast Glow Sigils
    for (let i = 0; i < this.castGlowSlots.length; i++) {
      const cg = this.castGlowSlots[i];
      if (!cg.active) continue;
      cg.elapsed += dt;
      const t = Math.min(1, cg.elapsed / cg.duration);
      cg.mesh.rotation.z += cg.spinSpeed * dt;
      const sc = cg.baseScale * (0.65 + Math.sin(t * Math.PI * 0.5) * 0.45);
      cg.mesh.scale.set(sc, sc, 1);
      (cg.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.88;
      if (t >= 1) {
        cg.active = false;
        cg.mesh.visible = false;
      }
    }

    // 3. Update Shockwave Rings
    for (let i = 0; i < this.ringSlots.length; i++) {
      const r = this.ringSlots[i];
      if (!r.active) continue;
      r.elapsed += dt;
      const t = Math.min(1, r.elapsed / r.duration);
      const easeOut = 1 - (1 - t) * (1 - t);
      const s = r.startScale + easeOut * (r.maxScale - r.startScale);
      r.mesh.scale.set(s, s, 1);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * r.startOpacity;
      if (t >= 1) {
        r.active = false;
        r.mesh.visible = false;
      }
    }

    // 4. Update Slashes / Pillars / Spikes / Domes
    for (let i = 0; i < this.beamSlots.length; i++) {
      const bs = this.beamSlots[i];
      if (!bs.active) continue;
      bs.elapsed += dt;
      const t = Math.min(1, bs.elapsed / bs.duration);
      const mat = bs.mesh.material as THREE.MeshBasicMaterial;
      if (bs.mode === 'slash') {
        bs.mesh.rotation.z += bs.spinSpeed * dt;
        const sc = bs.baseScale * (0.85 + t * 0.52);
        bs.mesh.scale.setScalar(sc);
        mat.opacity = (1 - t) * bs.baseOpacity;
      } else if (bs.mode === 'pillar') {
        bs.mesh.rotation.y += bs.spinSpeed * dt;
        const fade = Math.sin(t * Math.PI);
        bs.mesh.scale.y = bs.baseScaleY * (0.42 + Math.sin(t * Math.PI * 0.5) * 0.78);
        mat.opacity = fade * bs.baseOpacity;
      } else if (bs.mode === 'spike') {
        const emerge = Math.min(1, t * 4.2);
        const retract = t > 0.68 ? 1 - (t - 0.68) / 0.32 : 1;
        bs.mesh.scale.y = bs.baseScaleY * emerge * retract;
        mat.opacity = retract * bs.baseOpacity;
      } else {
        bs.mesh.rotation.y += bs.spinSpeed * dt;
        const sc = bs.baseScale * (0.86 + Math.sin(t * Math.PI * 0.5) * 0.38);
        bs.mesh.scale.setScalar(sc);
        mat.opacity = (1 - t) * bs.baseOpacity;
      }
      if (t >= 1) {
        bs.active = false;
        bs.mesh.visible = false;
      }
    }

    // 5. Update Dynamic FX PointLights
    for (let i = 0; i < this.lightSlots.length; i++) {
      const ls = this.lightSlots[i];
      if (!ls.active) continue;
      ls.elapsed += dt;
      const t = Math.min(1, ls.elapsed / ls.duration);
      ls.light.intensity = ls.peakIntensity * (1 - t) * (1 - t * 0.35);
      if (t >= 1) {
        ls.active = false;
        ls.light.intensity = 0;
        ls.followProjIdx = -1;
      }
    }

    // 5b. Update Ground Elemental Decals
    for (let i = 0; i < this.decalSlots.length; i++) {
      const d = this.decalSlots[i];
      if (!d.active) continue;
      d.elapsed += dt;
      const t = Math.min(1, d.elapsed / d.duration);
      const grow = Math.min(1, t * 5.0);
      const sc = d.targetScale * (0.75 + grow * 0.25);
      d.mesh.scale.set(sc, sc, 1);
      const fade = t > 0.45 ? 1 - (t - 0.45) / 0.55 : 1;
      (d.mesh.material as THREE.MeshBasicMaterial).opacity = d.baseOpacity * fade;
      if (t >= 1) {
        d.active = false;
        d.mesh.visible = false;
      }
    }

    // 5c. Update Directional Wave Cones
    for (let i = 0; i < this.waveSlots.length; i++) {
      const w = this.waveSlots[i];
      if (!w.active) continue;
      w.elapsed += dt;
      const t = Math.min(1, w.elapsed / w.duration);
      const easeOut = 1 - (1 - t) * (1 - t);
      const dist = 0.5 + easeOut * w.range * 0.72;
      w.mesh.position.set(w.originX + w.dirX * dist, w.groundY + 0.58 + easeOut * 0.14, w.originZ + w.dirZ * dist);
      w.mesh.scale.setScalar(w.baseScale * (0.55 + easeOut * 0.95));
      (w.mesh.material as THREE.MeshBasicMaterial).opacity = w.baseOpacity * (1 - t);
      if (t >= 1) {
        w.active = false;
        w.mesh.visible = false;
      }
    }

    // 5d. Update Jagged 3D Lightning Bolts
    for (let i = 0; i < this.lightningSlots.length; i++) {
      const l = this.lightningSlots[i];
      if (!l.active) continue;
      l.elapsed += dt;
      const t = Math.min(1, l.elapsed / l.duration);
      const flicker = Math.sin(l.elapsed * 95) > 0 ? 1.0 : 0.45;
      (l.mesh.material as THREE.MeshBasicMaterial).opacity = l.baseOpacity * (1 - t) * flicker;
      l.mesh.scale.x = 1.0 + t * 0.45;
      l.mesh.scale.z = 1.0 + t * 0.45;
      if (t >= 1) {
        l.active = false;
        l.mesh.visible = false;
      }
    }

    // 6. Update Instanced Particle Buckets (zero draw-call bloat, zero heap allocations)
    this.updateParticleBucket(this.emberSlots, this.emberInstMesh, dt);
    this.updateParticleBucket(this.shardSlots, this.shardInstMesh, dt);
    this.updateParticleBucket(this.wispSlots, this.wispInstMesh, dt);

    // 6b. Update Charcoal Smoke Plumes
    let smokeCount = 0;
    for (let i = 0; i < this.smokeSlots.length; i++) {
      const s = this.smokeSlots[i];
      if (!s.active) continue;
      s.elapsed += dt;
      const t = s.elapsed / s.duration;
      if (t >= 1) {
        s.active = false;
        continue;
      }
      s.vx *= Math.exp(-1.5 * dt);
      s.vz *= Math.exp(-1.5 * dt);
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      const sc = s.startScale * (0.65 + t * 1.35) * (1 - t * 0.35);
      _dummyObj.position.set(s.x, s.y, s.z);
      _dummyObj.rotation.set(s.elapsed * 1.2, s.elapsed * 0.8, 0);
      _dummyObj.scale.setScalar(Math.max(0.05, sc));
      _dummyObj.updateMatrix();
      this.smokeInstMesh.setMatrixAt(smokeCount, _dummyObj.matrix);
      const lum = s.shade * (1 - t * 0.4);
      _tmpColor.setRGB(lum, lum * 0.96, lum * 0.92);
      this.smokeInstMesh.setColorAt(smokeCount, _tmpColor);
      smokeCount++;
    }
    this.smokeInstMesh.count = smokeCount;
    if (smokeCount > 0) {
      this.smokeInstMesh.instanceMatrix.needsUpdate = true;
      if (this.smokeInstMesh.instanceColor) this.smokeInstMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateParticleBucket(slots: ParticleSlot[], instMesh: THREE.InstancedMesh, dt: number) {
    let instanceCount = 0;
    const damp = Math.exp(-2.0 * dt);
    for (let i = 0; i < slots.length; i++) {
      const pt = slots[i];
      if (!pt.active) continue;
      pt.elapsed += dt;
      const t = pt.elapsed / pt.duration;
      if (t >= 1) {
        pt.active = false;
        continue;
      }

      if (pt.swirl !== 0) {
        const prevVx = pt.vx;
        const angDelta = pt.swirl * dt;
        const c = Math.cos(angDelta);
        const s = Math.sin(angDelta);
        pt.vx = prevVx * c - pt.vz * s;
        pt.vz = prevVx * s + pt.vz * c;
      }
      pt.vx *= damp;
      pt.vz *= damp;
      pt.vy -= pt.gravity * dt;

      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      pt.rotX += pt.spinSpeed * dt;
      pt.rotY += pt.spinSpeed * 1.15 * dt;

      const fade = 1 - t;
      const sc = Math.max(0.02, pt.startScale * (0.25 + fade * 0.85));
      _dummyObj.position.set(pt.x, pt.y, pt.z);
      _dummyObj.rotation.set(pt.rotX, pt.rotY, 0);
      _dummyObj.scale.setScalar(sc);
      _dummyObj.updateMatrix();
      instMesh.setMatrixAt(instanceCount, _dummyObj.matrix);

      // Additive fade via RGB brightness attenuation
      _tmpColor.setRGB(pt.r * fade, pt.g * fade, pt.b * fade);
      instMesh.setColorAt(instanceCount, _tmpColor);
      instanceCount++;
    }

    instMesh.count = instanceCount;
    if (instanceCount > 0) {
      instMesh.instanceMatrix.needsUpdate = true;
      if (instMesh.instanceColor) instMesh.instanceColor.needsUpdate = true;
    }
  }

  public dispose() {
    for (const im of [this.emberInstMesh, this.shardInstMesh, this.wispInstMesh]) {
      this.scene.remove(im);
      im.dispose();
    }
    this.emberMat.dispose();
    this.crystalMat.dispose();
    this.wispMat.dispose();

    for (const ps of this.projSlots) {
      this.scene.remove(ps.mesh);
      (ps.mesh.material as THREE.Material).dispose();
    }
    this.projSlots.length = 0;

    for (const rs of this.ringSlots) {
      this.scene.remove(rs.mesh);
      (rs.mesh.material as THREE.Material).dispose();
    }
    this.ringSlots.length = 0;

    for (const cg of this.castGlowSlots) {
      this.scene.remove(cg.mesh);
      (cg.mesh.material as THREE.Material).dispose();
    }
    this.castGlowSlots.length = 0;

    for (const bs of this.beamSlots) {
      this.scene.remove(bs.mesh);
      (bs.mesh.material as THREE.Material).dispose();
    }
    this.beamSlots.length = 0;

    for (const ds of this.decalSlots) {
      this.scene.remove(ds.mesh);
      (ds.mesh.material as THREE.Material).dispose();
    }
    this.decalSlots.length = 0;

    for (const ws of this.waveSlots) {
      this.scene.remove(ws.mesh);
      (ws.mesh.material as THREE.Material).dispose();
    }
    this.waveSlots.length = 0;

    for (const ls of this.lightningSlots) {
      this.scene.remove(ls.mesh);
      (ls.mesh.material as THREE.Material).dispose();
    }
    this.lightningSlots.length = 0;

    this.scene.remove(this.smokeInstMesh);
    this.smokeInstMesh.dispose();
    this.smokeMat.dispose();

    for (const ls of this.lightSlots) {
      this.scene.remove(ls.light);
      ls.light.dispose();
    }
    this.lightSlots.length = 0;

    this.orbGeo.dispose();
    this.spearGeo.dispose();
    this.shardGeo.dispose();
    this.boltGeo.dispose();
    this.ringGeo.dispose();
    this.castSigilGeo.dispose();
    this.slashGeo.dispose();
    this.pillarGeo.dispose();
    this.spikeGeo.dispose();
    this.domeGeo.dispose();
    this.decalGeo.dispose();
    this.waveConeGeo.dispose();
    this.lightningGeo.dispose();
    this.smokeGeo.dispose();
    this.emberGeo.dispose();
    this.crystalGeo.dispose();
    this.wispGeo.dispose();

    this.softRingTex.dispose();
    this.arcaneSigilTex.dispose();
    this.slashArcTex.dispose();
    this.pillarGlowTex.dispose();
    this.decalBlastTex.dispose();
    this.waveFrontTex.dispose();
  }
}
