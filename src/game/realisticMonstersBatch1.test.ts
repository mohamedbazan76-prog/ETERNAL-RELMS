import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  DEFAULT_MANUAL_GRAPHICS_SETTINGS,
  sanitizeManualGraphicsSettings,
} from './graphicsSettings';
import type { ProceduralMaterialLibrary } from './materials';
import {
  createMonsterModel,
  disposeActorRig,
  getGlobalMonsterStyle,
  setGlobalMonsterStyle,
} from './models';
import { disposeMonsterPixelTextureSet } from './monsterTextures';
import {
  REALISTIC_BATCH_1_IDS,
  isRealisticBatch1MonsterId,
} from './realisticMonstersBatch1';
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

test('monsterStyle defaults to realistic and sanitizes invalid values safely', () => {
  assert.equal(DEFAULT_MANUAL_GRAPHICS_SETTINGS.monsterStyle, 'realistic');
  assert.equal(sanitizeManualGraphicsSettings({}).monsterStyle, 'realistic');
  assert.equal(sanitizeManualGraphicsSettings({ monsterStyle: 'classic' }).monsterStyle, 'classic');
  assert.equal(
    sanitizeManualGraphicsSettings({ monsterStyle: 'invalid' as never }).monsterStyle,
    'realistic'
  );
  setGlobalMonsterStyle('classic');
  assert.equal(getGlobalMonsterStyle(), 'classic');
  setGlobalMonsterStyle('realistic');
  assert.equal(getGlobalMonsterStyle(), 'realistic');
});

test('realistic PBR texture pack enforces NoColorSpace on linear bump maps and SRGBColorSpace on detail maps', () => {
  withMockDocument(() => {
    const libs = makeMockLibs();
    const pack = getRealisticMonsterMaterialPack(libs);
    assert.equal(pack.textures.length, 9);
    // First 5 are linear bump maps; remaining 4 are SRGB detail/emissive maps
    for (let i = 0; i < 5; i++) {
      assert.equal(pack.textures[i].colorSpace, THREE.NoColorSpace);
    }
    for (let i = 5; i < 9; i++) {
      assert.equal(pack.textures[i].colorSpace, THREE.SRGBColorSpace);
    }
    assert.equal(pack.crimsonGlowMat.roughness, 0.06);
    assert.equal(pack.cyanSoulGlowMat.roughness, 0.06);
    assert.equal(pack.amberGlintMat.roughness, 0.06);
    assert.equal(getRealisticMonsterMaterialPack(libs), pack, 'pack should be WeakMap-cached');
    disposeRealisticMonsterMaterialPack(libs);
  });
});

test('all 10 Batch 1 monsters build in realistic & classic modes with identical hitboxes and richer detail', () => {
  assert.equal(REALISTIC_BATCH_1_IDS.length, 10);
  withMockDocument(() => {
    const libs = makeMockLibs();
    for (const id of REALISTIC_BATCH_1_IDS) {
      assert.equal(isRealisticBatch1MonsterId(id), true);

      const classicRig = createMonsterModel(id, libs, `${id}_classic`, true, 'high', 'classic');
      const realisticRig = createMonsterModel(id, libs, `${id}_realistic`, true, 'high', 'realistic');

      // Hitbox & animation identity must be 100% preserved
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

      // Realistic mode must add strictly more geometric detail
      const classicTris = countBodyTriangles(classicRig.body);
      const realisticTris = countBodyTriangles(realisticRig.body);
      assert.ok(
        realisticTris > classicTris,
        `${id}: expected realistic tris (${realisticTris}) > classic tris (${classicTris})`
      );

      // Bosses & bannered warriors keep animated extras separate from static merges
      if (id === 'shadow_demon') {
        assert.ok(
          realisticRig.realisticExtras?.some((o) => o.name === 'realisticBossAura'),
          'shadow_demon must expose realisticBossAura for live rotation'
        );
      }
      if (id === 'pharaoh_akhenor') {
        assert.ok(
          realisticRig.realisticExtras?.some((o) => o.name === 'realisticBossHalo'),
          'pharaoh_akhenor must expose realisticBossHalo for live rotation'
        );
        assert.ok(
          realisticRig.realisticExtras?.some((o) => o.name === 'realisticBossAura'),
          'pharaoh_akhenor must expose realisticBossAura for live rotation'
        );
      }
      if (id === 'orc_warrior') {
        assert.ok(
          realisticRig.realisticExtras?.some((o) => o.name === 'realisticCloth'),
          'orc_warrior must expose realisticCloth banner for live sway'
        );
      }

      disposeActorRig(classicRig, libs);
      disposeActorRig(realisticRig, libs);
    }

    disposeRealisticMonsterMaterialPack(libs);
    disposeMonsterPixelTextureSet(libs);
  });
});
