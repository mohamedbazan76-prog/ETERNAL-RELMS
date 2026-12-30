import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { MONSTER_TEMPLATES } from '../shared/gameData';
import type { ProceduralMaterialLibrary } from './materials';
import { createMonsterModel, disposeActorRig } from './models';
import {
  REDESIGNED_8_MONSTER_IDS,
  disposeMonsterPixelTextureSet,
  getMonsterPixelTextureSet,
  isRedesigned8MonsterId,
  isRedesignedMonsterId,
} from './monsterTextures';

function withMockDocument<T>(fn: () => T): T {
  const prevDoc = (globalThis as { document?: unknown }).document;
  (globalThis as { document?: unknown }).document = {
    createElement: (tag: string) => {
      assert.equal(tag, 'canvas');
      const pixels = new Set<string>();
      const canvas = {
        width: 16,
        height: 16,
        getContext: () => ({
          imageSmoothingEnabled: true,
          fillStyle: '#000000',
          fillRect: (x: number, y: number) => {
            pixels.add(`${x},${y}`);
          },
          _pixelCount: () => pixels.size,
        }),
      };
      return canvas;
    },
  };
  try {
    return fn();
  } finally {
    if (prevDoc === undefined) {
      delete (globalThis as { document?: unknown }).document;
    } else {
      (globalThis as { document?: unknown }).document = prevDoc;
    }
  }
}

function makeMockLibs(): ProceduralMaterialLibrary {
  const contactShadow = new THREE.MeshBasicMaterial({ visible: false });
  const timber = new THREE.MeshStandardMaterial({ color: 0x6b4c35 });
  const bark = new THREE.MeshStandardMaterial({ color: 0x5c4033 });
  const furMat = new THREE.MeshStandardMaterial({ color: 0x776655 });
  const ratSkinMat = new THREE.MeshStandardMaterial({ color: 0x997777 });
  const steelMetal = new THREE.MeshStandardMaterial({ color: 0x8899aa });
  const darkIron = new THREE.MeshStandardMaterial({ color: 0x22262e });
  const goldMetal = new THREE.MeshStandardMaterial({ color: 0xd97706 });
  const clothMat = new THREE.MeshStandardMaterial({ color: 0x334155 });
  const velvetClothMat = new THREE.MeshStandardMaterial({ color: 0x4c1d95 });
  const weatheredBoneMat = new THREE.MeshStandardMaterial({ color: 0xcfc4ab });
  const flameGlowMat = new THREE.MeshStandardMaterial({ color: 0xff6b1a, emissive: 0xff4500 });
  return {
    contactShadow,
    timber,
    bark,
    furMat,
    ratSkinMat,
    steelMetal,
    darkIron,
    goldMetal,
    clothMat,
    velvetClothMat,
    weatheredBoneMat,
    flameGlowMat,
  } as unknown as ProceduralMaterialLibrary;
}

test('full bestiary leaves all stats, loot, and Tibia cave_troll < giant_spider hierarchy untouched', () => {
  assert.deepEqual([...REDESIGNED_8_MONSTER_IDS], [
    'rat',
    'giant_spider',
    'forest_wolf',
    'orc_warrior',
    'cave_troll',
    'skeleton_warrior',
    'mummy_guardian',
    'shadow_demon',
  ]);
  const allIds = Object.keys(MONSTER_TEMPLATES);
  assert.ok(allIds.length >= 67, `Expected >= 67 monster templates, got ${allIds.length}`);

  for (const id of allIds) {
    assert.equal(isRedesignedMonsterId(id), true);
    assert.ok(MONSTER_TEMPLATES[id], `Missing template for ${id}`);
    assert.ok(MONSTER_TEMPLATES[id].maxHp > 0);
    assert.ok(MONSTER_TEMPLATES[id].lootTable.length > 0);
  }
  assert.equal(isRedesigned8MonsterId('pharaoh_akhenor'), false);
  assert.equal(isRedesignedMonsterId('pharaoh_akhenor'), true);

  // Verify Tibia-faithful relative weakness: Cave Troll (Lv 3) < Giant Spider (Lv 12)
  const troll = MONSTER_TEMPLATES.cave_troll;
  const spider = MONSTER_TEMPLATES.giant_spider;
  assert.equal(troll.name, 'Cave Troll');
  assert.equal(spider.name, 'Giant Spider');
  assert.ok(troll.level < spider.level, 'Cave Troll level must stay lower than Giant Spider');
  assert.ok(troll.maxHp < spider.maxHp, 'Cave Troll HP must stay lower than Giant Spider');
  assert.ok(troll.attackMax < spider.attackMax, 'Cave Troll attack must stay lower than Giant Spider');
  assert.ok(troll.xpReward < spider.xpReward, 'Cave Troll XP must stay lower than Giant Spider');
});

test('all monster pixel textures enforce NearestFilter, no mipmaps, and clean disposal', () => {
  withMockDocument(() => {
    const libs = makeMockLibs();
    const setA = getMonsterPixelTextureSet(libs);
    const setB = getMonsterPixelTextureSet(libs);
    assert.equal(setA, setB, 'pixel texture set must be cached per libs');
    assert.ok(setA.textures.length >= 35, `Expected expanded shared pixel textures, got ${setA.textures.length}`);

    for (const tex of setA.textures) {
      assert.equal(tex.magFilter, THREE.NearestFilter);
      assert.equal(tex.minFilter, THREE.NearestFilter);
      assert.equal(tex.generateMipmaps, false);
      assert.equal(tex.colorSpace, THREE.SRGBColorSpace);
    }

    disposeMonsterPixelTextureSet(libs);
    const setC = getMonsterPixelTextureSet(libs);
    assert.notEqual(setC, setA, 'disposeMonsterPixelTextureSet must clear cache');
    disposeMonsterPixelTextureSet(libs);
  });
});

test('all 67 monsters and legacy aliases build articulated rigs, distinct speciesAnim, and 3-level LOD meshes', () => {
  withMockDocument(() => {
    const libs = makeMockLibs();
    const flagshipAnim: Record<string, string> = {
      rat: 'rat',
      giant_spider: 'spider',
      forest_wolf: 'wolf',
      orc_warrior: 'orc',
      cave_troll: 'troll',
      skeleton_warrior: 'skeleton',
      mummy_guardian: 'mummy',
      shadow_demon: 'demon',
    };

    const allIdsAndAliases = [
      ...Object.keys(MONSTER_TEMPLATES),
      'cave_rat',
      'wolf',
      'spider',
      'orc',
      'skeleton',
      'demon',
      'cyclops',
    ];

    const speciesSeen = new Set<string>();

    for (const id of allIdsAndAliases) {
      const rigA = createMonsterModel(id, libs, `${id}_a`, false, 'high');
      const rigB = createMonsterModel(id, libs, `${id}_b`, false, 'high');

      assert.ok(rigA.speciesAnim, `${id} missing speciesAnim`);
      speciesSeen.add(rigA.speciesAnim!);
      if (flagshipAnim[id]) {
        assert.equal(rigA.speciesAnim, flagshipAnim[id]);
      }
      assert.ok(rigA.torso, `${id} missing torso`);
      assert.ok(rigA.head, `${id} missing head`);
      assert.ok(rigA.lod instanceof THREE.LOD, `${id} missing 3-level LOD`);
      assert.equal(rigA.lod!.levels.length, 3);
      assert.ok(rigA.lod1Object instanceof THREE.Mesh, `${id} missing lod1Object mesh for instancing`);
      assert.ok(rigA.lod2Object instanceof THREE.Mesh, `${id} missing lod2Object mesh for instancing`);
      assert.ok(rigA.hitMaterials.length >= 1, `${id} should support per-instance hit flashes`);

      // Geometry should stay shared across clones while hitMaterials are isolated per instance
      assert.equal(
        (rigA.lod1Object as THREE.Mesh).geometry,
        (rigB.lod1Object as THREE.Mesh).geometry
      );
      assert.notEqual(rigA.hitMaterials[0], rigB.hitMaterials[0]);

      disposeActorRig(rigA, libs);
      disposeActorRig(rigB, libs);
    }

    // Also verify cyclops alias resolves cleanly to redesigned giant rig
    const cyclops = createMonsterModel('cyclops', libs, 'cyc_1', false, 'high');
    assert.equal(cyclops.speciesAnim, 'giant');
    disposeActorRig(cyclops, libs);

    // Ensure rich diversity of species animation archetypes across all 67 monsters
    assert.ok(speciesSeen.size >= 20, `Expected >= 20 distinct speciesAnim types, got ${speciesSeen.size}`);

    disposeMonsterPixelTextureSet(libs);
  });
});
