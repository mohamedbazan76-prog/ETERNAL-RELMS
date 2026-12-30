import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { MONSTER_TEMPLATES } from '../shared/gameData';
import type { ProceduralMaterialLibrary } from './materials';
import { createMonsterModel, disposeActorRig } from './models';
import { disposeMonsterPixelTextureSet } from './monsterTextures';
import { REALISTIC_BATCH_1_IDS } from './realisticMonstersBatch1';
import { REALISTIC_BATCH_2_IDS } from './realisticMonstersBatch2';
import { REALISTIC_BATCH_3_IDS } from './realisticMonstersBatch3';
import { REALISTIC_BATCH_4_IDS } from './realisticMonstersBatch4';
import { REALISTIC_BATCH_5_IDS } from './realisticMonstersBatch5';
import {
  REALISTIC_BATCH_6_IDS,
  isRealisticBatch6MonsterId,
} from './realisticMonstersBatch6';
import { CATHEDRAL_MONSTERS } from '../shared/forgottenCathedral';
import { EGYPT_CAVE_RESCULPT_SPECS } from './egyptCaveModels';
import { ICE_CONTINENT_RESCULPT_SPECS } from './iceContinentModels';
import { IRONFIST_RESCULPT_SPECS } from './ironfistModels';
import { FIVE_CITIES_RESCULPT_SPECS } from './fiveCitiesModels';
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

test('Batch 6 contains 10 distinct monsters with zero overlap against Batches 1–5 and covers every remaining boss', () => {
  assert.equal(REALISTIC_BATCH_6_IDS.length, 10);
  const prior = new Set<string>([
    ...REALISTIC_BATCH_1_IDS,
    ...REALISTIC_BATCH_2_IDS,
    ...REALISTIC_BATCH_3_IDS,
    ...REALISTIC_BATCH_4_IDS,
    ...REALISTIC_BATCH_5_IDS,
  ]);
  const seen = new Set<string>();
  for (const id of REALISTIC_BATCH_6_IDS) {
    assert.equal(prior.has(id), false, `${id} should not duplicate Batches 1–5`);
    assert.equal(seen.has(id), false, `${id} should not appear twice in Batch 6`);
    seen.add(id);
  }
  const allUpgraded = new Set<string>([
    ...prior,
    ...REALISTIC_BATCH_6_IDS,
    ...EGYPT_CAVE_RESCULPT_SPECS.map((s) => s.id),
    ...IRONFIST_RESCULPT_SPECS.map((s) => s.id),
    ...ICE_CONTINENT_RESCULPT_SPECS.map((s) => s.id),
    ...FIVE_CITIES_RESCULPT_SPECS.map((s) => s.id),
    ...Object.keys(CATHEDRAL_MONSTERS),
  ]);
  for (const [id, tpl] of Object.entries(MONSTER_TEMPLATES)) {
    if (tpl.isBoss && id !== 'cinder_scale_drake') {
      assert.ok(allUpgraded.has(id), `Boss ${id} must now have realistic upgrade`);
    }
  }
});

test('Batch 6 shared PBR materials configure lapis enamel and additive emerald aura cleanly', () => {
  withMockDocument(() => {
    const libs = makeMockLibs();
    const pack = getRealisticMonsterMaterialPack(libs);
    assert.equal(pack.lapisEnamelMat.roughness, 0.22);
    assert.equal(pack.emeraldAuraMat.blending, THREE.AdditiveBlending);
    disposeRealisticMonsterMaterialPack(libs);
  });
});

test('all 10 Batch 6 monsters build in realistic & classic modes with identical hitboxes and richer detail', () => {
  withMockDocument(() => {
    const libs = makeMockLibs();
    for (const id of REALISTIC_BATCH_6_IDS) {
      assert.equal(isRealisticBatch6MonsterId(id), true);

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

      if (id === 'ossuary_acolyte' || id === 'corsair_marauder' || id === 'siren_tidecaller') {
        assert.ok(realisticRig.realisticExtras?.some((o) => o.name === 'realisticCloth'));
      }
      if (id === 'arcane_sentinel') {
        assert.ok(realisticRig.realisticExtras?.some((o) => o.name === 'realisticBossHalo'));
      }
      if (id === 'reef_hydra') {
        assert.ok(realisticRig.realisticExtras?.some((o) => o.name === 'realisticBossAura'));
      }
      if (
        id === 'khepri_tar_crusher' ||
        id === 'sobek_warden_boss' ||
        id === 'sun_king_honor_guard' ||
        id === 'scales_bearer_judge'
      ) {
        assert.ok(realisticRig.realisticExtras?.some((o) => o.name === 'realisticBossHalo'));
        assert.ok(realisticRig.realisticExtras?.some((o) => o.name === 'realisticBossAura'));
      }

      disposeActorRig(classicRig, libs);
      disposeActorRig(realisticRig, libs);
    }

    disposeRealisticMonsterMaterialPack(libs);
    disposeMonsterPixelTextureSet(libs);
  });
});
