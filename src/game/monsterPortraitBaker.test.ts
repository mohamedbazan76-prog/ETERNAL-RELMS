import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  clearMonsterPortraitCache,
  createInGameMonsterLightingRig,
  getCachedMonsterPortrait,
  getMonsterPortraitCacheKey,
  requestMonsterPortraitBake,
  resolveMonsterBiomeLighting,
} from './monsterPortraitBaker';

test('getMonsterPortraitCacheKey produces deterministic monsterId+style keys', () => {
  assert.equal(getMonsterPortraitCacheKey('pharaoh_akhenor', 'realistic'), 'pharaoh_akhenor__realistic');
  assert.equal(getMonsterPortraitCacheKey('pharaoh_akhenor', 'classic'), 'pharaoh_akhenor__classic');
  assert.notEqual(
    getMonsterPortraitCacheKey('ignis_elder_wyrm', 'realistic'),
    getMonsterPortraitCacheKey('ignis_elder_wyrm', 'classic')
  );
});

test('resolveMonsterBiomeLighting maps each realm to its distinct biome rim tint', () => {
  assert.equal(resolveMonsterBiomeLighting('pharaoh_akhenor', 'egypt_region').tone, 'desert');
  assert.equal(resolveMonsterBiomeLighting('cathedral_arch_confessor', 'forgotten_cathedral').tone, 'cathedral');
  assert.equal(resolveMonsterBiomeLighting('ignis_elder_wyrm', 'embercrag').tone, 'ember');
  assert.equal(resolveMonsterBiomeLighting('frostpeak_king', 'ice_continent').tone, 'ice');
  assert.equal(resolveMonsterBiomeLighting('mireworm', 'eldoria').tone, 'toxic');
  assert.equal(resolveMonsterBiomeLighting('ironfist_forgehand', 'ironfist_camp').tone, 'frontier');
});

test('createInGameMonsterLightingRig mirrors GameEngine hex palette plus biome rim light', () => {
  const scene = new THREE.Scene();
  const rig = createInGameMonsterLightingRig(scene, 'pharaoh_akhenor', 'egypt_region');
  assert.equal(rig.hemiLight.color.getHex(), 0x9cc5f4);
  assert.equal(rig.hemiLight.groundColor.getHex(), 0x424d3b);
  assert.equal(rig.ambientLight.color.getHex(), 0x557396);
  assert.equal(rig.sunLight.color.getHex(), 0xffe7bf);
  assert.equal(rig.rimLight.color.getHex(), 0x74a4e8);
  assert.equal(rig.biomeLight.color.getHex(), 0xfbbf24);
});

test('requestMonsterPortraitBake safely falls back to null in headless Node without WebGL', () => {
  clearMonsterPortraitCache();
  assert.equal(getCachedMonsterPortrait('pharaoh_akhenor'), null);
  let resolved: string | null | undefined;
  const cancel = requestMonsterPortraitBake('pharaoh_akhenor', (url) => {
    resolved = url;
  });
  assert.equal(resolved, null);
  assert.doesNotThrow(() => cancel());
});
