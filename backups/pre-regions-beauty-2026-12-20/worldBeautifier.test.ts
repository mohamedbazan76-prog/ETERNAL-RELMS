import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  AmbientWorldLife,
  buildLanternGlowPools,
  createEgyptMaterialPack,
  getEldoriaWildflowerCoords,
  getNileBankReedCoords,
} from './worldBeautifier';

function installCanvasStub() {
  const prev = (globalThis as { document?: unknown }).document;
  const noop = () => {};
  const grad = () => ({ addColorStop: noop });
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    fillRect: noop,
    strokeRect: noop,
    clearRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    bezierCurveTo: noop,
    arc: noop,
    ellipse: noop,
    fill: noop,
    stroke: noop,
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    createLinearGradient: grad,
    createRadialGradient: grad,
  };
  (globalThis as { document: unknown }).document = {
    createElement: () => ({ width: 256, height: 256, getContext: () => ctx }),
  };
  return () => {
    if (prev === undefined) delete (globalThis as { document?: unknown }).document;
    else (globalThis as { document: unknown }).document = prev;
  };
}

test('Eldoria wildflower placements stay clear of main cardinal roads', () => {
  const flowers = getEldoriaWildflowerCoords();
  assert.ok(flowers.length >= 40, `expected generous wildflower count, got ${flowers.length}`);
  for (const f of flowers) {
    assert.ok(Math.abs(f.x) >= 4.2 && Math.abs(f.z) >= 4.2, `flower on road: ${f.x}, ${f.z}`);
    assert.ok(f.scale >= 0.6 && f.scale <= 1.5, `bad scale: ${f.scale}`);
  }
});

test('Nile papyrus reeds stay on banks and clear of bridges and Pharos lighthouse', () => {
  const reeds = getNileBankReedCoords();
  assert.ok(reeds.length >= 25, `expected Nile reeds, got ${reeds.length}`);
  for (const rd of reeds) {
    assert.ok(rd.z >= -554.5 && rd.z <= -537.5, `reed off bank: ${rd.z}`);
    assert.ok(Math.abs(rd.x - 37) >= 8, `reed on west bridge: ${rd.x}`);
    assert.ok(Math.abs(rd.x - 96) >= 7, `reed on Pharos: ${rd.x}`);
    assert.ok(Math.abs(rd.x - 249) >= 8, `reed on east bridge: ${rd.x}`);
  }
});

test('Egypt material pack & lantern glow pools create and dispose cleanly', () => {
  const restore = installCanvasStub();
  try {
    const pack = createEgyptMaterialPack(4);
    assert.equal(pack.stoneMap.colorSpace, THREE.SRGBColorSpace);
    assert.equal(pack.duneMap.colorSpace, THREE.SRGBColorSpace);
    assert.equal(pack.stoneBump.colorSpace, THREE.NoColorSpace);
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];
    const pool = buildLanternGlowPools(
      [
        { x: 0, y: 0.05, z: 0, radius: 5 },
        { x: 130, y: 0.05, z: -486, radius: 5.2 },
      ],
      pack.lanternPoolMap,
      geos,
      mats
    );
    assert.ok(pool);
    assert.equal(pool.mesh.count, 2);
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    pack.dispose();
  } finally {
    restore();
  }
});

test('AmbientWorldLife adapts to quality, hides underground, and disposes cleanly', () => {
  const restore = installCanvasStub();
  try {
    const skyTint = new THREE.Color(0xffffff);
    for (const q of ['low', 'medium', 'high', 'ultra'] as const) {
      const life = new AmbientWorldLife(q);
      life.update(0, 0, 12.5, true, false, 0.1, skyTint);
      assert.equal(life.group.visible, true);
      life.update(140, -480, 18.0, true, true, 0.8, skyTint);
      assert.equal(life.group.visible, true);
      life.update(140, -480, 20.0, false, true, 0.9, skyTint);
      assert.equal(life.group.visible, false);
      life.dispose();
    }
  } finally {
    restore();
  }
});
