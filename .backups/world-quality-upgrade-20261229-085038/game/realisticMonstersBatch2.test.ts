import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import type { ProceduralMaterialLibrary } from './materials';
import { createMonsterModel, disposeActorRig } from './models';
import { disposeMonsterPixelTextureSet } from './monsterTextures';
import { REALISTIC_BATCH_1_IDS } from './realisticMonstersBatch1';
import {
  REALISTIC_BATCH_2_IDS,
  isRealisticBatch2MonsterId,
} from './realisticMonstersBatch2';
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

test('Batch 2 contains 10 distinct monsters with zero overlap against Batch 1', () => {
  assert.equal(REALISTIC_BATCH_2_IDS.length, 10);
  const b1 = new Set<string>(REALISTIC_BATCH_1_IDS);
  const seen = new Set<string>();
  for (const id of REALISTIC_BATCH_2_IDS) {
    assert.equal(b1.has(id), false, `${id} should not duplicate Batch 1`);
    assert.equal(seen.has(id), false, `${id} should not appear twice in Batch 2`);
    seen.add(id);
  }
});

test('Batch 2 shared PBR materials configure roughness and additive boss auras cleanly', () => {
  withMockDocument(() => {
    const libs = makeMockLibs();
    const pack = getRealisticMonsterMaterialPack(libs);
    assert.equal(pack.swampOozeMat.roughness, 0.08);
    assert.equal(pack.swampOozeMat.transparent, true);
    assert.equal(pack.arcaneVioletGlowMat.roughness, 0.06);
    assert.equal(pack.violetAuraMat.blending, THREE.AdditiveBlending);
    assert.equal(pack.emberAuraMat.blending, THREE.AdditiveBlending);
    disposeRealisticMonsterMaterialPack(libs);
  });
});

test('all 10 Batch 2 monsters build in realistic & classic modes with identical hitboxes and richer detail', () => {
  withMockDocument(() => {
    const libs = makeMockLibs();
    for (const id of REALISTIC_BATCH_2_IDS) {
      assert.equal(isRealisticBatch2MonsterId(id), true);

      const classicRig = createMonsterModel(id, libs, `${id}_classic`, true, 'high', 'classic');
      const realisticRig = createMonsterModel(id, libs, `${id}_realistic`, true, 'high', 'realistic');

      assert.deepEqual(
        realisticRig.hitProxy.scale.toArray(),
        classicRig.hitProxy.scale.toArray(),
        `${id}: hitProxy scale must not change`
      );
      assert.equal(
        realisticRig.speciesAnim,
        classicRig.speciesAnim,
        `${id}: speciesAnim must not change`
      );
      assert.equal(
        realisticRig.motionType,
        classicRig.motionType,
        `${id}: motionType must not change`
      );

      const classicTris = countBodyTriangles(classicRig.body);
      const realisticTris = countBodyTriangles(realisticRig.body);
      assert.ok(
        realisticTris > classicTris,
        `${id}: expected realistic tris (${realisticTris}) > classic tris (${classicTris})`
      );

      if (id === 'crypt_ghoul') {
        assert.ok(
          realisticRig.realisticExtras?.some((o) => o.name === 'realisticCloth'),
          'crypt_ghoul must expose realisticCloth shroud for live sway'
        );
      }
      if (id === 'troll_chieftain') {
        assert.ok(
          realisticRig.realisticExtras?.some((o) => o.name === 'realisticBossAura'),
          'troll_chieftain must expose realisticBossAura'
        );
        assert.ok(
          realisticRig.realisticExtras?.some((o) => o.name === 'realisticCloth'),
          'troll_chieftain must expose realisticCloth banner'
        );
      }
      if (id === 'necropolis_lich') {
        assert.ok(
          realisticRig.realisticExtras?.some((o) => o.name === 'realisticBossHalo'),
          'necropolis_lich must expose realisticBossHalo'
        );
        assert.ok(
          realisticRig.realisticExtras?.some((o) => o.name === 'realisticBossAura'),
          'necropolis_lich must expose realisticBossAura'
        );
      }
      if (id === 'elder_wyrm') {
        assert.ok(
          realisticRig.realisticExtras?.some((o) => o.name === 'realisticBossAura'),
          'elder_wyrm must expose realisticBossAura'
        );
      }
      if (id === 'pyre_lord_ignaroth') {
        assert.ok(
          realisticRig.realisticExtras?.some((o) => o.name === 'realisticBossHalo'),
          'pyre_lord_ignaroth must expose realisticBossHalo'
        );
        assert.ok(
          realisticRig.realisticExtras?.some((o) => o.name === 'realisticBossAura'),
          'pyre_lord_ignaroth must expose realisticBossAura'
        );
      }

      disposeActorRig(classicRig, libs);
      disposeActorRig(realisticRig, libs);
    }

    disposeRealisticMonsterMaterialPack(libs);
    disposeMonsterPixelTextureSet(libs);
  });
});
