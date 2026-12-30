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
import { REALISTIC_BATCH_6_IDS } from './realisticMonstersBatch6';
import { REALISTIC_BATCH_7_IDS } from './realisticMonstersBatch7';
import { REALISTIC_BATCH_8_IDS } from './realisticMonstersBatch8';
import { REALISTIC_BATCH_9_IDS } from './realisticMonstersBatch9';
import {
  REALISTIC_BATCH_10_IDS,
  isRealisticBatch10MonsterId,
} from './realisticMonstersBatch10';
import { CATHEDRAL_MONSTERS } from '../shared/forgottenCathedral';
import { EGYPT_CAVE_RESCULPT_SPECS } from './egyptCaveModels';
import { ICE_CONTINENT_RESCULPT_SPECS } from './iceContinentModels';
import { IRONFIST_RESCULPT_SPECS } from './ironfistModels';
import { FIVE_CITIES_RESCULPT_SPECS } from './fiveCitiesModels';
import { disposeRealisticMonsterMaterialPack } from './realisticMonsterTextures';

const KNOWN_ALIASES: Record<string, string> = {
  cave_rat: 'rat',
  wolf: 'forest_wolf',
  spider: 'giant_spider',
  orc: 'orc_warrior',
  skeleton: 'skeleton_warrior',
  demon: 'shadow_demon',
  cyclops: 'cyclops_titan',
  silk_spitter_recluse: 'giant_spider',
  chitin_broodguard: 'broodmother_vileweb',
  cinder_scale_drake: 'elder_wyrm',
  gilded_scarab_hatcher: 'desert_scarab',
  chasm_stalker_scorpion: 'sand_scorpion',
};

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

test('Batch 10 contains 9 distinct monsters and completes 100% coverage of every MONSTER_TEMPLATES entry', () => {
  assert.equal(REALISTIC_BATCH_10_IDS.length, 9);
  const prior = new Set<string>([
    ...REALISTIC_BATCH_1_IDS,
    ...REALISTIC_BATCH_2_IDS,
    ...REALISTIC_BATCH_3_IDS,
    ...REALISTIC_BATCH_4_IDS,
    ...REALISTIC_BATCH_5_IDS,
    ...REALISTIC_BATCH_6_IDS,
    ...REALISTIC_BATCH_7_IDS,
    ...REALISTIC_BATCH_8_IDS,
    ...REALISTIC_BATCH_9_IDS,
  ]);
  const seen = new Set<string>();
  for (const id of REALISTIC_BATCH_10_IDS) {
    assert.equal(prior.has(id), false, `${id} should not duplicate Batches 1–9`);
    assert.equal(seen.has(id), false, `${id} should not appear twice in Batch 10`);
    seen.add(id);
  }
  const all99 = new Set<string>([...prior, ...REALISTIC_BATCH_10_IDS]);
  assert.equal(all99.size, 99, 'Expected all 99 canonical monster IDs across Batches 1–10');

  const expansionIds = [
    ...EGYPT_CAVE_RESCULPT_SPECS.map((s) => s.id),
    ...IRONFIST_RESCULPT_SPECS.map((s) => s.id),
    ...ICE_CONTINENT_RESCULPT_SPECS.map((s) => s.id),
    ...FIVE_CITIES_RESCULPT_SPECS.map((s) => s.id),
    ...Object.keys(CATHEDRAL_MONSTERS),
  ];
  const expansionSeen = new Set<string>();
  for (const id of expansionIds) {
    assert.equal(all99.has(id), false, `Expansion monster ${id} must not duplicate Batches 1–10`);
    assert.equal(expansionSeen.has(id), false, `Expansion monster ${id} must not be registered twice`);
    expansionSeen.add(id);
  }
  const allCovered = new Set<string>([...all99, ...expansionIds]);

  for (const id of Object.keys(MONSTER_TEMPLATES)) {
    const canonical = KNOWN_ALIASES[id] ?? id;
    assert.ok(allCovered.has(canonical), `Monster template ${id} (canonical: ${canonical}) is missing realistic upgrade`);
  }
});

test('all 9 Batch 10 monsters and every remaining template build with preserved hitboxes & classic parity', () => {
  withMockDocument(() => {
    const libs = makeMockLibs();
    for (const id of REALISTIC_BATCH_10_IDS) {
      assert.equal(isRealisticBatch10MonsterId(id), true);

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

      if (
        id === 'subterranean_mirage_djinn' ||
        id === 'vault_crossbow_construct' ||
        id === 'sun_priestess' ||
        id === 'hieroglyph_spellguard' ||
        id === 'sphinx_guardian_elite'
      ) {
        assert.ok(realisticRig.realisticExtras?.some((o) => o.name === 'realisticBossHalo'));
      }
      if (id === 'obsidian_scarab_elite' || id === 'royal_mummy_elite' || id === 'sphinx_guardian_elite') {
        assert.ok(realisticRig.realisticExtras?.some((o) => o.name === 'realisticBossAura'));
      }
      if (id === 'sphinx_guardian_elite') {
        assert.equal(realisticRig.isQuadruped, true);
      }

      disposeActorRig(classicRig, libs);
      disposeActorRig(realisticRig, libs);
    }

    disposeRealisticMonsterMaterialPack(libs);
    disposeMonsterPixelTextureSet(libs);
  });
});
