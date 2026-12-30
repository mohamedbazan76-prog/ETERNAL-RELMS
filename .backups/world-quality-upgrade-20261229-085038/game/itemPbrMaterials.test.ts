import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { ITEMS } from '../shared/gameData';
import type { ProceduralMaterialLibrary } from './materials';
import { buildItemModel } from './equipmentModels';
import {
  animateItemRarityAura,
  applyItemPbrAndRarity,
  classifyItemMaterialSurface,
  computeRarityPulseFactor,
  getItemPbrTextureSet,
  getRarityVisualConfig,
} from './itemPbrMaterials';

function createMockLibs(): ProceduralMaterialLibrary {
  const cache = new Map<string | symbol, THREE.MeshStandardMaterial>();
  return new Proxy(
    {
      dispose: () => {},
    },
    {
      get(target, prop) {
        if (prop in target) return (target as Record<PropertyKey, unknown>)[prop];
        if (!cache.has(prop)) {
          const isDark = String(prop).toLowerCase().includes('obsidian') || String(prop).toLowerCase().includes('darkiron');
          const isGold = String(prop).toLowerCase().includes('gold') || String(prop).toLowerCase().includes('bronze');
          const isLeather = String(prop).toLowerCase().includes('leather') || String(prop).toLowerCase().includes('bark');
          cache.set(
            prop,
            new THREE.MeshStandardMaterial({
              color: isDark ? 0x1a1f28 : isGold ? 0xd9a441 : isLeather ? 0x6b4423 : 0xcbd5e1,
              metalness: isLeather ? 0.08 : 0.85,
              roughness: isLeather ? 0.82 : 0.28,
            })
          );
        }
        return cache.get(prop)!;
      },
    }
  ) as unknown as ProceduralMaterialLibrary;
}

test('rarity visual configs scale sheen, glow, aura, and orbit motes cleanly from common to legendary', () => {
  const common = getRarityVisualConfig('common');
  const uncommon = getRarityVisualConfig('uncommon');
  const rare = getRarityVisualConfig('rare');
  const epic = getRarityVisualConfig('epic');
  const legendary = getRarityVisualConfig('legendary');

  assert.ok(common.roughnessDelta > 0, 'common items should look slightly worn');
  assert.ok(uncommon.roughnessDelta < 0, 'uncommon items should look more polished');
  assert.ok(rare.emissiveIntensity > uncommon.emissiveIntensity);
  assert.ok(epic.emissiveIntensity > rare.emissiveIntensity);
  assert.ok(legendary.emissiveIntensity > epic.emissiveIntensity);
  assert.equal(common.auraRing, false);
  assert.equal(rare.auraRing, false);
  assert.equal(epic.auraRing, true);
  assert.equal(legendary.auraRing, true);
  assert.ok(legendary.orbitMotes > epic.orbitMotes);
  assert.equal(legendary.swingTrailHex, 0xfbbf24);
});

test('classifyItemMaterialSurface distinguishes steel, obsidian, brass, leather, gem, and glass', () => {
  assert.equal(
    classifyItemMaterialSurface(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.22 })),
    'steel'
  );
  assert.equal(
    classifyItemMaterialSurface(new THREE.MeshStandardMaterial({ color: 0x181c24, metalness: 0.82, roughness: 0.25 })),
    'obsidian'
  );
  assert.equal(
    classifyItemMaterialSurface(new THREE.MeshStandardMaterial({ color: 0xd4a238, metalness: 0.88, roughness: 0.24 })),
    'brass'
  );
  assert.equal(
    classifyItemMaterialSurface(new THREE.MeshStandardMaterial({ color: 0x6b4423, metalness: 0.05, roughness: 0.85 })),
    'leather'
  );
  assert.equal(
    classifyItemMaterialSurface(
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.2, emissive: 0x0284c7, emissiveIntensity: 1.2 })
    ),
    'gem'
  );
  assert.equal(
    classifyItemMaterialSurface(new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.3 })),
    'glass'
  );
});

test('applyItemPbrAndRarity reuses cached variants and never mutates source library materials', () => {
  const srcMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.8, roughness: 0.3 });
  const m1 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), srcMat);
  const m2 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), srcMat);
  const g1 = new THREE.Group().add(m1);
  const g2 = new THREE.Group().add(m2);

  applyItemPbrAndRarity(g1, 'legendary', false);
  applyItemPbrAndRarity(g2, 'legendary', false);

  assert.equal(srcMat.emissive.getHex(), 0, 'source material emissive color must remain unmutated');
  assert.equal(srcMat.emissiveIntensity, 1, 'source material emissiveIntensity must remain unmutated');
  assert.equal(m1.material, m2.material, 'identical source+rarity must share the same cached PBR variant');
  assert.equal((m1.material as THREE.MeshStandardMaterial).userData.sharedCached, true);
  assert.ok((m1.material as THREE.MeshStandardMaterial).emissive.getHex() !== 0);
  assert.ok((m1.material as THREE.MeshStandardMaterial).emissiveIntensity > 0);
});

test('buildItemModel attaches craftsmanship + floating rune auras on legendary items and omits them in lowDetail', () => {
  const libs = createMockLibs();
  const itemId = ITEMS.ironfist_war_cleaver ? 'ironfist_war_cleaver' : Object.keys(ITEMS).find((k) => ITEMS[k].category === 'weapon')!;
  const hi = buildItemModel(itemId, { libs, mode: 'studio', rarity: 'legendary', lowDetail: false });
  const lo = buildItemModel(itemId, { libs, mode: 'studio', rarity: 'legendary', lowDetail: true });

  assert.ok(hi.userData.rarityAura, 'legendary studio/ground item must attach floating rune aura');
  assert.equal(hi.userData.rarityMotes.length, 4, 'legendary item must attach 4 orbiting motes');
  assert.equal(lo.userData.rarityAura, undefined, 'lowDetail mode must skip aura for 60 FPS mobile fallback');

  // Verify O(1) animation updates aura rotation cleanly without throwing
  assert.doesNotThrow(() => animateItemRarityAura(hi, 1.25));
  assert.notEqual((hi.userData.rarityAura as THREE.Object3D).rotation.y, 0);

  // Pulse helper returns 1.0 for common and oscillates for legendary
  assert.equal(computeRarityPulseFactor('common', 1.2), 1.0);
  assert.notEqual(computeRarityPulseFactor('legendary', 0.4), computeRarityPulseFactor('legendary', 1.3));
  assert.equal(getItemPbrTextureSet(), null, 'headless Node texture init must safely return null');
});
