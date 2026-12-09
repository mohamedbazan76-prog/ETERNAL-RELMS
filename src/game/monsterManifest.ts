import * as THREE from 'three';
import { type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  getAssetLoaderCapabilities,
  loadOptionalGltfAsset,
  type AssetLoaderCapabilities,
} from './sculptGeo';

export type MonsterBloodType = 'red' | 'green' | 'ichor' | 'bone' | 'ash' | 'ice';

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
  };
}

/**
 * Manifest for drop-in GLB/KTX2 monster assets (Phases C & E).
 * In Phase A, `available` stays false so the loader exercises manifest resolution
 * and falls back cleanly to procedural models with zero 404 console noise.
 */
export const MONSTER_ASSET_MANIFEST: Record<string, MonsterManifestEntry> = {
  rat: {
    templateId: 'rat',
    url: '/assets/monsters/sewer_rat.glb',
    available: false,
    scale: 1,
    yOffset: 0,
    bloodType: 'red',
    lodDistances: [0, 18, 36],
    clipMap: { idle: 'Idle', move: 'Run', attack: 'Attack', hit: 'Hit', death: 'Death' },
  },
  cave_rat: {
    templateId: 'cave_rat',
    url: '/assets/monsters/cave_rat.glb',
    available: false,
    scale: 1.05,
    yOffset: 0,
    bloodType: 'red',
    lodDistances: [0, 18, 36],
    clipMap: { idle: 'Idle', move: 'Run', attack: 'Attack', hit: 'Hit', death: 'Death' },
  },
  orc: {
    templateId: 'orc',
    url: '/assets/monsters/orc_warrior.glb',
    available: false,
    scale: 1,
    yOffset: 0,
    bloodType: 'green',
    lodDistances: [0, 18, 36],
    clipMap: { idle: 'Idle', move: 'Run', attack: 'Attack', hit: 'Hit', death: 'Death' },
  },
  orc_berserker: {
    templateId: 'orc_berserker',
    url: '/assets/monsters/orc_berserker.glb',
    available: false,
    scale: 1.08,
    yOffset: 0,
    bloodType: 'green',
    lodDistances: [0, 18, 36],
    clipMap: { idle: 'Idle', move: 'Run', attack: 'Attack', hit: 'Hit', death: 'Death' },
  },
  wolf: {
    templateId: 'wolf',
    url: '/assets/monsters/forest_wolf.glb',
    available: false,
    scale: 1,
    yOffset: 0,
    bloodType: 'red',
    lodDistances: [0, 18, 36],
    clipMap: { idle: 'Idle', move: 'Run', attack: 'Attack', hit: 'Hit', death: 'Death' },
  },
  spider: {
    templateId: 'spider',
    url: '/assets/monsters/giant_spider.glb',
    available: false,
    scale: 1,
    yOffset: 0,
    bloodType: 'ichor',
    lodDistances: [0, 18, 36],
    clipMap: { idle: 'Idle', move: 'Walk', attack: 'Attack', hit: 'Hit', death: 'Death' },
  },
  skeleton: {
    templateId: 'skeleton',
    url: '/assets/monsters/skeleton_warrior.glb',
    available: false,
    scale: 1,
    yOffset: 0,
    bloodType: 'bone',
    lodDistances: [0, 18, 36],
    clipMap: { idle: 'Idle', move: 'Walk', attack: 'Attack', hit: 'Hit', death: 'Death' },
  },
  cyclops: {
    templateId: 'cyclops',
    url: '/assets/monsters/cyclops_brute.glb',
    available: false,
    scale: 1,
    yOffset: 0,
    bloodType: 'red',
    lodDistances: [0, 20, 40],
    clipMap: { idle: 'Idle', move: 'Walk', attack: 'Attack', hit: 'Hit', death: 'Death' },
  },
  dragon: {
    templateId: 'dragon',
    url: '/assets/monsters/dragon_wyrm.glb',
    available: false,
    scale: 1,
    yOffset: 0,
    bloodType: 'ash',
    lodDistances: [0, 22, 44],
    clipMap: { idle: 'Idle', move: 'Fly', attack: 'Attack', hit: 'Hit', death: 'Death' },
  },
  demon: {
    templateId: 'demon',
    url: '/assets/monsters/shadow_demon.glb',
    available: false,
    scale: 1,
    yOffset: 0,
    bloodType: 'ichor',
    lodDistances: [0, 22, 44],
    clipMap: { idle: 'Idle', move: 'Walk', attack: 'Attack', hit: 'Hit', death: 'Death' },
  },
};

export interface MonsterAssetResolution {
  templateId: string;
  source: 'glb' | 'procedural_fallback';
  entry: MonsterManifestEntry | null;
  gltf: GLTF | null;
  capabilities: AssetLoaderCapabilities;
}

export function getMonsterManifestEntry(templateId: string): MonsterManifestEntry | null {
  return MONSTER_ASSET_MANIFEST[templateId] ?? null;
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
