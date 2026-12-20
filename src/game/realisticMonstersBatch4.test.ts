import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import type { ProceduralMaterialLibrary } from './materials';
import { createMonsterModel, disposeActorRig } from './models';
import { disposeMonsterPixelTextureSet } from './monsterTextures';
import { REALISTIC_BATCH_1_IDS } from './realisticMonstersBatch1';
import { REALISTIC_BATCH_2_IDS } from './realisticMonstersBatch2';
import { REALISTIC_BATCH_3_IDS } from './realisticMonstersBatch3';
import {
  REALISTIC_BATCH_4_IDS,
  isRealisticBatch4MonsterId,
} from './realisticMonstersBatch4';
import {
  disposeRealisticMonsterMaterialPack,
  getRealisticMonsterMaterialPack,
} from './realisticMonsterTextures';

function withMockDocument<T>(fn: () => T): T {
  const prevDoc = (globalThis as { document?: unknown }).document;
  (globalThis as { document?: unknown }).document = {
    createElement: (tag: string) => {
      assert.equal(tag, 'canvas');
      return {
        width: 32,
        height: 32,
        getContext: () => ({
          imageSmoothingEnabled: true,
          fillStyle: '#000000',
          fillRect: () => {},
        }),
      };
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
  return {
    contactShadow: new THREE.MeshBasicMaterial({ visible: false }),
    timber: new THREE.MeshStandardMaterial({ color: 0x6b4c35 }),
    bark: new THREE.MeshStandardMaterial({ color: 0x5c4033 }),
    furMat: new THREE.MeshStandardMaterial({ color: 0x776655 }),
    ratSkinMat: new THREE.MeshStandardMaterial({ color: 0x997777 }),
    steelMetal: new THREE.MeshStandardMaterial({ color: 0x8899aa }),
    darkIron: new THREE.MeshStandardMaterial({ color: 0x22262e }),
    goldMetal: new THREE.MeshStandardMaterial({ color: 0xd97706 }),
    clothMat: new THREE.MeshStandardMaterial({ color: 0x334155 }),
    velvetClothMat: new THREE.MeshStandardMaterial({ color: 0x4c1d95 }),
    weatheredBoneMat: new THREE.MeshStandardMaterial({ color: 0xcfc4ab }),
    flameGlowMat: new THREE.MeshStandardMaterial({ color: 0xff6b1a, emissive: 0xff4500 }),
  } as unknown as ProceduralMaterialLibrary;
}

function countBodyTriangles(root: THREE.Object3D): number {
  let tris = 0;
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry) {
      const geo = obj.geometry;
      if (geo.index) {
        tris += geo.index.count / 3;
      } else {
        const pos = geo.attributes.position;
        if (pos) tris += pos.count / 3;
      }
    }
  });
  return Math.round(tris);
}

test('Batch 4 contains 10 distinct monsters with zero overlap against Batches 1–3', () => {
  assert.equal(REALISTIC_BATCH_4_IDS.length, 10);
  const prior = new Set<string>([
    ...REALISTIC_BATCH_1_IDS,
    ...REALISTIC_BATCH_2_IDS,
    ...REALISTIC_BATCH_3_IDS,
  ]);
  const seen = new Set<string>();
  for (const id of REALISTIC_BATCH_4_IDS) {
    assert.equal(prior.has(id), false, `${id} should not duplicate Batches 1–3`);
    assert.equal(seen.has(id), false, `${id} should not appear twice in Batch 4`);
    seen.add(id);
  }
});

test('Batch 4 shared PBR materials configure reef scales and spectral mist cleanly', () => {
  withMockDocument(() => {
    const libs = makeMockLibs();
    const pack = getRealisticMonsterMaterialPack(libs);
    assert.equal(pack.reefScaleMat.roughness, 0.24);
    assert.equal(pack.spectralMistMat.transparent, true);
    assert.equal(pack.spectralMistMat.side, THREE.DoubleSide);
    disposeRealisticMonsterMaterialPack(libs);
  });
});

test('all 10 Batch 4 monsters build in realistic & classic modes with identical hitboxes and richer detail', () => {
  withMockDocument(() => {
    const libs = makeMockLibs();
    for (const id of REALISTIC_BATCH_4_IDS) {
      assert.equal(isRealisticBatch4MonsterId(id), true);

      const classicRig = createMonsterModel(id, libs, `${id}_classic`, true, 'high', 'classic');
      const realisticRig = createMonsterModel(id, libs, `${id}_realistic`, true, 'high', 'realistic');

      assert.deepEqual(
        realisticRig.hitProxy.scale.toArray(),
        classicRig.hitProxy.scale.toArray(),
        `${id}: hitProxy scale must not change`
      );
      assert.equal(realisticRig.speciesAnim, classicRig.speciesAnim, `${id}: speciesAnim must not change`);
      assert.equal(realisticRig.motionType, classicRig.motionType, `${id}: motionType must not change`);

      const classicTris = countBodyTriangles(classicRig.body);
      const realisticTris = countBodyTriangles(realisticRig.body);
      assert.ok(
        realisticTris > classicTris,
        `${id}: expected realistic tris (${realisticTris}) > classic tris (${classicTris})`
      );

      if (id === 'corsair_deckhand' || id === 'minotaur_mage' || id === 'spectral_knight') {
        assert.ok(realisticRig.realisticExtras?.some((o) => o.name === 'realisticCloth'));
      }
      if (id === 'ironjaw_champion') {
        assert.ok(realisticRig.realisticExtras?.some((o) => o.name === 'realisticBossAura'));
      }
      if (id === 'orc_warlord' || id === 'minotaur_overlord') {
        assert.ok(realisticRig.realisticExtras?.some((o) => o.name === 'realisticBossAura'));
        assert.ok(realisticRig.realisticExtras?.some((o) => o.name === 'realisticCloth'));
      }
      if (id === 'dread_lord_valthor') {
        assert.ok(realisticRig.realisticExtras?.some((o) => o.name === 'realisticBossHalo'));
        assert.ok(realisticRig.realisticExtras?.some((o) => o.name === 'realisticBossAura'));
        assert.ok(realisticRig.realisticExtras?.some((o) => o.name === 'realisticCloth'));
      }

      disposeActorRig(classicRig, libs);
      disposeActorRig(realisticRig, libs);
    }

    disposeRealisticMonsterMaterialPack(libs);
    disposeMonsterPixelTextureSet(libs);
  });
});
