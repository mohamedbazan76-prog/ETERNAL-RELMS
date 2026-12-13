import * as THREE from 'three';
import { type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  getAssetLoaderCapabilities,
  loadOptionalGltfAsset,
  type AssetLoaderCapabilities,
} from './sculptGeo';

export type MonsterBloodType = 'red' | 'green' | 'ichor' | 'bone' | 'ash' | 'ice';
export type WeaponManifestFamily =
  | 'sword'
  | 'axe'
  | 'club'
  | 'spear'
  | 'bow'
  | 'crossbow'
  | 'wand'
  | 'rod'
  | 'staff'
  | 'shield';

export interface MonsterManifestEntry {
  templateId: string;
  url: string;
  /** True only when a validated GLB asset is shipped in public/assets/monsters/. */
  available: boolean;
  scale: number;
  yOffset: number;
  bloodType: MonsterBloodType;
  lodDistances: [number, number, number];
  clipMap: {
    idle: string;
    move: string;
    attack: string;
    hit: string;
    death: string;
    spawn?: string;
  };
}

export interface WeaponManifestEntry {
  weaponId: string;
  family: WeaponManifestFamily;
  url: string;
  /** True only when a validated GLB asset is shipped in public/assets/weapons/. */
  available: boolean;
  scale: number;
  hand: 'left' | 'right';
}

const DEFAULT_CLIP_MAP = {
  idle: 'Idle',
  move: 'Walk',
  attack: 'Attack',
  hit: 'Hit',
  death: 'Death',
  spawn: 'Spawn',
};

/**
 * Drop-in GLB/KTX2 monster manifest keyed by exact MONSTER_TEMPLATES IDs (plus legacy aliases).
 * When `available` is false, the engine skips network fetch cleanly (zero 404 console noise)
 * and renders the tiered procedural rig; flipping `available: true` enables instant GLB hydration.
 */
export const MONSTER_ASSET_MANIFEST: Record<string, MonsterManifestEntry> = {
  rat: { templateId: 'rat', url: '/assets/monsters/sewer_rat.glb', available: false, scale: 1, yOffset: 0, bloodType: 'red', lodDistances: [0, 18, 36], clipMap: { ...DEFAULT_CLIP_MAP, move: 'Run' } },
  cave_rat: { templateId: 'cave_rat', url: '/assets/monsters/cave_rat.glb', available: false, scale: 1.08, yOffset: 0, bloodType: 'red', lodDistances: [0, 18, 36], clipMap: { ...DEFAULT_CLIP_MAP, move: 'Run' } },
  forest_wolf: { templateId: 'forest_wolf', url: '/assets/monsters/forest_wolf.glb', available: false, scale: 1, yOffset: 0, bloodType: 'red', lodDistances: [0, 18, 36], clipMap: { ...DEFAULT_CLIP_MAP, move: 'Run' } },
  wolf: { templateId: 'wolf', url: '/assets/monsters/forest_wolf.glb', available: false, scale: 1, yOffset: 0, bloodType: 'red', lodDistances: [0, 18, 36], clipMap: { ...DEFAULT_CLIP_MAP, move: 'Run' } },
  giant_spider: { templateId: 'giant_spider', url: '/assets/monsters/giant_spider.glb', available: false, scale: 1, yOffset: 0, bloodType: 'ichor', lodDistances: [0, 18, 36], clipMap: DEFAULT_CLIP_MAP },
  spider: { templateId: 'spider', url: '/assets/monsters/giant_spider.glb', available: false, scale: 1, yOffset: 0, bloodType: 'ichor', lodDistances: [0, 18, 36], clipMap: DEFAULT_CLIP_MAP },
  goblin_scavenger: { templateId: 'goblin_scavenger', url: '/assets/monsters/goblin_scavenger.glb', available: false, scale: 1, yOffset: 0, bloodType: 'green', lodDistances: [0, 18, 36], clipMap: DEFAULT_CLIP_MAP },
  cave_troll: { templateId: 'cave_troll', url: '/assets/monsters/cave_troll.glb', available: false, scale: 1, yOffset: 0, bloodType: 'green', lodDistances: [0, 19, 38], clipMap: DEFAULT_CLIP_MAP },
  orc_warrior: { templateId: 'orc_warrior', url: '/assets/monsters/orc_warrior.glb', available: false, scale: 1, yOffset: 0, bloodType: 'green', lodDistances: [0, 19, 38], clipMap: { ...DEFAULT_CLIP_MAP, move: 'Run' } },
  orc: { templateId: 'orc', url: '/assets/monsters/orc_warrior.glb', available: false, scale: 1, yOffset: 0, bloodType: 'green', lodDistances: [0, 19, 38], clipMap: { ...DEFAULT_CLIP_MAP, move: 'Run' } },
  orc_shaman: { templateId: 'orc_shaman', url: '/assets/monsters/orc_shaman.glb', available: false, scale: 1, yOffset: 0, bloodType: 'green', lodDistances: [0, 19, 38], clipMap: DEFAULT_CLIP_MAP },
  orc_warlord: { templateId: 'orc_warlord', url: '/assets/monsters/orc_warlord.glb', available: false, scale: 1.08, yOffset: 0, bloodType: 'green', lodDistances: [0, 21, 42], clipMap: DEFAULT_CLIP_MAP },
  aether_orc_warlord: { templateId: 'aether_orc_warlord', url: '/assets/monsters/aether_orc_warlord.glb', available: false, scale: 1.12, yOffset: 0, bloodType: 'ichor', lodDistances: [0, 22, 44], clipMap: DEFAULT_CLIP_MAP },
  orc_berserker: { templateId: 'orc_berserker', url: '/assets/monsters/orc_berserker.glb', available: false, scale: 1.08, yOffset: 0, bloodType: 'green', lodDistances: [0, 19, 38], clipMap: { ...DEFAULT_CLIP_MAP, move: 'Run' } },
  skeleton_warrior: { templateId: 'skeleton_warrior', url: '/assets/monsters/skeleton_warrior.glb', available: false, scale: 1, yOffset: 0, bloodType: 'bone', lodDistances: [0, 18, 36], clipMap: DEFAULT_CLIP_MAP },
  skeleton: { templateId: 'skeleton', url: '/assets/monsters/skeleton_warrior.glb', available: false, scale: 1, yOffset: 0, bloodType: 'bone', lodDistances: [0, 18, 36], clipMap: DEFAULT_CLIP_MAP },
  crypt_ghoul: { templateId: 'crypt_ghoul', url: '/assets/monsters/crypt_ghoul.glb', available: false, scale: 1, yOffset: 0, bloodType: 'ichor', lodDistances: [0, 18, 36], clipMap: DEFAULT_CLIP_MAP },
  mummy_guardian: { templateId: 'mummy_guardian', url: '/assets/monsters/mummy_guardian.glb', available: false, scale: 1, yOffset: 0, bloodType: 'ash', lodDistances: [0, 18, 36], clipMap: DEFAULT_CLIP_MAP },
  vampire_lord: { templateId: 'vampire_lord', url: '/assets/monsters/vampire_lord.glb', available: false, scale: 1, yOffset: 0, bloodType: 'red', lodDistances: [0, 20, 40], clipMap: DEFAULT_CLIP_MAP },
  undead_knight: { templateId: 'undead_knight', url: '/assets/monsters/undead_knight.glb', available: false, scale: 1, yOffset: 0, bloodType: 'bone', lodDistances: [0, 20, 40], clipMap: DEFAULT_CLIP_MAP },
  cyclops_brute: { templateId: 'cyclops_brute', url: '/assets/monsters/cyclops_brute.glb', available: false, scale: 1, yOffset: 0, bloodType: 'red', lodDistances: [0, 21, 42], clipMap: DEFAULT_CLIP_MAP },
  cyclops: { templateId: 'cyclops', url: '/assets/monsters/cyclops_brute.glb', available: false, scale: 1, yOffset: 0, bloodType: 'red', lodDistances: [0, 21, 42], clipMap: DEFAULT_CLIP_MAP },
  dragon_wyrm: { templateId: 'dragon_wyrm', url: '/assets/monsters/dragon_wyrm.glb', available: false, scale: 1, yOffset: 0, bloodType: 'ash', lodDistances: [0, 24, 48], clipMap: { ...DEFAULT_CLIP_MAP, move: 'Fly' } },
  dragon: { templateId: 'dragon', url: '/assets/monsters/dragon_wyrm.glb', available: false, scale: 1, yOffset: 0, bloodType: 'ash', lodDistances: [0, 24, 48], clipMap: { ...DEFAULT_CLIP_MAP, move: 'Fly' } },
  frost_dragon: { templateId: 'frost_dragon', url: '/assets/monsters/frost_dragon.glb', available: false, scale: 1, yOffset: 0, bloodType: 'ice', lodDistances: [0, 24, 48], clipMap: { ...DEFAULT_CLIP_MAP, move: 'Fly' } },
  shadow_demon: { templateId: 'shadow_demon', url: '/assets/monsters/shadow_demon.glb', available: false, scale: 1, yOffset: 0, bloodType: 'ichor', lodDistances: [0, 22, 44], clipMap: DEFAULT_CLIP_MAP },
  demon: { templateId: 'demon', url: '/assets/monsters/shadow_demon.glb', available: false, scale: 1, yOffset: 0, bloodType: 'ichor', lodDistances: [0, 22, 44], clipMap: DEFAULT_CLIP_MAP },
  stone_golem: { templateId: 'stone_golem', url: '/assets/monsters/stone_golem.glb', available: false, scale: 1, yOffset: 0, bloodType: 'ash', lodDistances: [0, 22, 44], clipMap: DEFAULT_CLIP_MAP },
};

/**
 * Drop-in GLB weapon manifest (one line per item). Flip `available: true` when a `.glb` is added to `/public/assets/weapons/`.
 */
export const WEAPON_ASSET_MANIFEST: Record<string, WeaponManifestEntry> = {
  dagger: { weaponId: 'dagger', family: 'sword', url: '/assets/weapons/dagger.glb', available: false, scale: 1, hand: 'right' },
  venomfang_dagger: { weaponId: 'venomfang_dagger', family: 'sword', url: '/assets/weapons/venomfang_dagger.glb', available: false, scale: 1, hand: 'right' },
  short_sword: { weaponId: 'short_sword', family: 'sword', url: '/assets/weapons/short_sword.glb', available: false, scale: 1, hand: 'right' },
  corsair_cutlass: { weaponId: 'corsair_cutlass', family: 'sword', url: '/assets/weapons/corsair_cutlass.glb', available: false, scale: 1, hand: 'right' },
  long_sword: { weaponId: 'long_sword', family: 'sword', url: '/assets/weapons/long_sword.glb', available: false, scale: 1, hand: 'right' },
  spike_sword: { weaponId: 'spike_sword', family: 'sword', url: '/assets/weapons/spike_sword.glb', available: false, scale: 1, hand: 'right' },
  steel_sword: { weaponId: 'steel_sword', family: 'sword', url: '/assets/weapons/steel_sword.glb', available: false, scale: 1, hand: 'right' },
  knight_sword: { weaponId: 'knight_sword', family: 'sword', url: '/assets/weapons/knight_sword.glb', available: false, scale: 1, hand: 'right' },
  bright_sword: { weaponId: 'bright_sword', family: 'sword', url: '/assets/weapons/bright_sword.glb', available: false, scale: 1, hand: 'right' },
  vampire_fangblade: { weaponId: 'vampire_fangblade', family: 'sword', url: '/assets/weapons/vampire_fangblade.glb', available: false, scale: 1, hand: 'right' },
  two_handed_sword: { weaponId: 'two_handed_sword', family: 'sword', url: '/assets/weapons/two_handed_sword.glb', available: false, scale: 1, hand: 'right' },
  dragon_slayer: { weaponId: 'dragon_slayer', family: 'sword', url: '/assets/weapons/dragon_slayer.glb', available: false, scale: 1, hand: 'right' },
  frostfire_blade: { weaponId: 'frostfire_blade', family: 'sword', url: '/assets/weapons/frostfire_blade.glb', available: false, scale: 1, hand: 'right' },
  legendary_sword: { weaponId: 'legendary_sword', family: 'sword', url: '/assets/weapons/legendary_sword.glb', available: false, scale: 1, hand: 'right' },
  kraken_greatsword: { weaponId: 'kraken_greatsword', family: 'sword', url: '/assets/weapons/kraken_greatsword.glb', available: false, scale: 1, hand: 'right' },
  aethersteel_greatsword: { weaponId: 'aethersteel_greatsword', family: 'sword', url: '/assets/weapons/aethersteel_greatsword.glb', available: false, scale: 1, hand: 'right' },
  bow: { weaponId: 'bow', family: 'bow', url: '/assets/weapons/bow.glb', available: false, scale: 1, hand: 'left' },
  elvish_bow: { weaponId: 'elvish_bow', family: 'bow', url: '/assets/weapons/elvish_bow.glb', available: false, scale: 1, hand: 'left' },
  composite_hornbow: { weaponId: 'composite_hornbow', family: 'bow', url: '/assets/weapons/composite_hornbow.glb', available: false, scale: 1, hand: 'left' },
  windforce_longbow: { weaponId: 'windforce_longbow', family: 'bow', url: '/assets/weapons/windforce_longbow.glb', available: false, scale: 1, hand: 'left' },
  sovereign_warbow: { weaponId: 'sovereign_warbow', family: 'bow', url: '/assets/weapons/sovereign_warbow.glb', available: false, scale: 1, hand: 'left' },
  shadowfang_bow: { weaponId: 'shadowfang_bow', family: 'bow', url: '/assets/weapons/shadowfang_bow.glb', available: false, scale: 1, hand: 'left' },
  wand_of_vortex: { weaponId: 'wand_of_vortex', family: 'wand', url: '/assets/weapons/wand_of_vortex.glb', available: false, scale: 1, hand: 'right' },
  ember_wand: { weaponId: 'ember_wand', family: 'wand', url: '/assets/weapons/ember_wand.glb', available: false, scale: 1, hand: 'right' },
  wand_of_inferno: { weaponId: 'wand_of_inferno', family: 'wand', url: '/assets/weapons/wand_of_inferno.glb', available: false, scale: 1, hand: 'right' },
  chronoweaver_wand: { weaponId: 'chronoweaver_wand', family: 'wand', url: '/assets/weapons/chronoweaver_wand.glb', available: false, scale: 1, hand: 'right' },
  glacial_wand: { weaponId: 'glacial_wand', family: 'wand', url: '/assets/weapons/glacial_wand.glb', available: false, scale: 1, hand: 'right' },
  snakebite_rod: { weaponId: 'snakebite_rod', family: 'rod', url: '/assets/weapons/snakebite_rod.glb', available: false, scale: 1, hand: 'right' },
  verdant_rod: { weaponId: 'verdant_rod', family: 'rod', url: '/assets/weapons/verdant_rod.glb', available: false, scale: 1, hand: 'right' },
  hailstorm_rod: { weaponId: 'hailstorm_rod', family: 'rod', url: '/assets/weapons/hailstorm_rod.glb', available: false, scale: 1, hand: 'right' },
  astral_staff: { weaponId: 'astral_staff', family: 'staff', url: '/assets/weapons/astral_staff.glb', available: false, scale: 1, hand: 'right' },
  voidfire_archstaff: { weaponId: 'voidfire_archstaff', family: 'staff', url: '/assets/weapons/voidfire_archstaff.glb', available: false, scale: 1, hand: 'right' },
  elderbranch_staff: { weaponId: 'elderbranch_staff', family: 'staff', url: '/assets/weapons/elderbranch_staff.glb', available: false, scale: 1, hand: 'right' },
  frostbloom_staff: { weaponId: 'frostbloom_staff', family: 'staff', url: '/assets/weapons/frostbloom_staff.glb', available: false, scale: 1, hand: 'right' },
  yggdrasil_staff: { weaponId: 'yggdrasil_staff', family: 'staff', url: '/assets/weapons/yggdrasil_staff.glb', available: false, scale: 1, hand: 'right' },
  hellfire_staff: { weaponId: 'hellfire_staff', family: 'staff', url: '/assets/weapons/hellfire_staff.glb', available: false, scale: 1, hand: 'right' },
  voidcrest_staff: { weaponId: 'voidcrest_staff', family: 'staff', url: '/assets/weapons/voidcrest_staff.glb', available: false, scale: 1, hand: 'right' },
};

export interface MonsterAssetResolution {
  templateId: string;
  source: 'glb' | 'procedural_fallback';
  entry: MonsterManifestEntry | null;
  gltf: GLTF | null;
  capabilities: AssetLoaderCapabilities;
}

export interface WeaponAssetResolution {
  weaponId: string;
  source: 'glb' | 'procedural_fallback';
  entry: WeaponManifestEntry | null;
  gltf: GLTF | null;
  capabilities: AssetLoaderCapabilities;
}

export function getMonsterManifestEntry(templateId: string): MonsterManifestEntry | null {
  return MONSTER_ASSET_MANIFEST[templateId] ?? null;
}

export function getWeaponManifestEntry(weaponId: string): WeaponManifestEntry | null {
  return WEAPON_ASSET_MANIFEST[weaponId] ?? null;
}

/**
 * Attempts to load a manifest-registered GLB model (with Draco/Meshopt/KTX2 support).
 * Falls back immediately to procedural models when the manifest marks the file absent
 * or when a file fails to load, avoiding 404 console errors.
 */
export async function resolveMonsterAsset(
  templateId: string,
  options?: { allowNetworkProbe?: boolean }
): Promise<MonsterAssetResolution> {
  const entry = getMonsterManifestEntry(templateId);
  const capabilities = getAssetLoaderCapabilities();
  if (!entry || (!entry.available && !options?.allowNetworkProbe)) {
    return {
      templateId,
      source: 'procedural_fallback',
      entry,
      gltf: null,
      capabilities,
    };
  }
  const gltf = await loadOptionalGltfAsset(entry.url);
  if (!gltf) {
    return {
      templateId,
      source: 'procedural_fallback',
      entry,
      gltf: null,
      capabilities,
    };
  }
  return {
    templateId,
    source: 'glb',
    entry,
    gltf,
    capabilities,
  };
}

export async function resolveWeaponAsset(
  weaponId: string,
  options?: { allowNetworkProbe?: boolean }
): Promise<WeaponAssetResolution> {
  const entry = getWeaponManifestEntry(weaponId);
  const capabilities = getAssetLoaderCapabilities();
  if (!entry || (!entry.available && !options?.allowNetworkProbe)) {
    return {
      weaponId,
      source: 'procedural_fallback',
      entry,
      gltf: null,
      capabilities,
    };
  }
  const gltf = await loadOptionalGltfAsset(entry.url);
  if (!gltf) {
    return {
      weaponId,
      source: 'procedural_fallback',
      entry,
      gltf: null,
      capabilities,
    };
  }
  return {
    weaponId,
    source: 'glb',
    entry,
    gltf,
    capabilities,
  };
}

export interface HydratedGltfRigState {
  mixer: THREE.AnimationMixer;
  actions: Record<string, THREE.AnimationAction>;
  activeKey: string;
}

/**
 * Optional runtime GLB hydrator for monsters: if a shipped `.glb` exists in the manifest,
 * replaces the procedural children inside `bodyGroup` and binds `THREE.AnimationMixer` actions
 * using `entry.clipMap`. Silently keeps the procedural rig whenever fallback applies.
 */
export function tryHydrateMonsterGltfRig(
  templateId: string,
  bodyGroup: THREE.Group,
  onHydrated?: (state: HydratedGltfRigState) => void
) {
  const entry = getMonsterManifestEntry(templateId);
  if (!entry || !entry.available) return;
  void resolveMonsterAsset(templateId).then((res) => {
    if (res.source !== 'glb' || !res.gltf || !bodyGroup.parent) return;
    const gltfRoot = res.gltf.scene.clone(true);
    gltfRoot.scale.setScalar(entry.scale);
    gltfRoot.position.y = entry.yOffset;
    gltfRoot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    while (bodyGroup.children.length > 0) {
      bodyGroup.remove(bodyGroup.children[0]);
    }
    bodyGroup.add(gltfRoot);

    const mixer = new THREE.AnimationMixer(gltfRoot);
    const actions: Record<string, THREE.AnimationAction> = {};
    const clips = res.gltf.animations;
    for (const [key, clipName] of Object.entries(entry.clipMap)) {
      if (!clipName) continue;
      const clip = THREE.AnimationClip.findByName(clips, clipName) ?? clips[0];
      if (clip) {
        const action = mixer.clipAction(clip);
        if (key === 'attack' || key === 'hit' || key === 'death' || key === 'spawn') {
          action.loop = THREE.LoopOnce;
          action.clampWhenFinished = true;
        }
        actions[key] = action;
      }
    }
    if (actions.idle) {
      actions.idle.play();
    }
    onHydrated?.({ mixer, actions, activeKey: 'idle' });
  });
}

/**
 * Optional runtime GLB hydrator for weapons: swaps procedural weapon group when a shipped `.glb` is active.
 */
export function tryHydrateWeaponGltf(weaponId: string, targetGroup: THREE.Group) {
  const entry = getWeaponManifestEntry(weaponId);
  if (!entry || !entry.available) return;
  void resolveWeaponAsset(weaponId).then((res) => {
    if (res.source !== 'glb' || !res.gltf || !targetGroup.parent) return;
    const gltfRoot = res.gltf.scene.clone(true);
    gltfRoot.scale.setScalar(entry.scale);
    gltfRoot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
      }
    });
    while (targetGroup.children.length > 0) {
      targetGroup.remove(targetGroup.children[0]);
    }
    targetGroup.add(gltfRoot);
  });
}

/** Counts triangles inside a Three.js Object3D hierarchy (supports indexed, non-indexed & InstancedMesh). */
export function countObjectTriangles(root: THREE.Object3D): number {
  let tris = 0;
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      const geo = mesh.geometry;
      if (!geo) return;
      const baseTris = geo.index
        ? Math.floor(geo.index.count / 3)
        : geo.attributes.position
        ? Math.floor(geo.attributes.position.count / 3)
        : 0;
      const mult = (obj as THREE.InstancedMesh).isInstancedMesh
        ? (obj as THREE.InstancedMesh).count
        : 1;
      tris += baseTris * mult;
    }
  });
  return tris;
}
