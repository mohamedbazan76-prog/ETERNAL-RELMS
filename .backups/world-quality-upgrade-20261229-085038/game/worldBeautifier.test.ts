import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  AmbientWorldLife,
  buildLanternGlowPools,
  classifyCaveTheme,
  createEgyptMaterialPack,
  getAetherportGardenCoords,
  getCaveDepthPalette,
  getCaveThemePalette,
  getDarkwoodMushroomCoords,
  getEldoriaWildflowerCoords,
  getFarRegionAccentCoords,
  getNileBankReedCoords,
  getPortSolisGardenCoords,
  populateCaveBeautification,
  type AmbientRegionMood,
  type CaveTheme,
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

test('Port Solis and Aetherport garden placements stay clear of roads, fountains, and stalls', () => {
  const solis = getPortSolisGardenCoords();
  assert.ok(solis.length >= 20, `expected Port Solis gardens, got ${solis.length}`);
  for (const f of solis) {
    assert.ok(Math.abs(f.z) >= 4.5, `Solis flower on east-west road: ${f.x}, ${f.z}`);
    assert.ok(Math.abs(f.x - 178) >= 4.5, `Solis flower on north-south road: ${f.x}, ${f.z}`);
    assert.ok(Math.hypot(f.x - 178, f.z) >= 8.5, `Solis flower on fountain: ${f.x}, ${f.z}`);
  }

  const aether = getAetherportGardenCoords();
  assert.ok(aether.length >= 20, `expected Aetherport gardens, got ${aether.length}`);
  for (const f of aether) {
    assert.ok(Math.abs(f.z) >= 4.5, `Aether flower on east-west road: ${f.x}, ${f.z}`);
    assert.ok(Math.abs(f.x - 400) >= 4.5, `Aether flower on north-south road: ${f.x}, ${f.z}`);
    assert.ok(Math.hypot(f.x - 399, f.z + 1) >= 8.5, `Aether flower on fountain: ${f.x}, ${f.z}`);
    assert.ok(
      !(Math.abs(f.z + 21) < 3.5 && f.x >= 407 && f.x <= 427),
      `Aether flower on market stall: ${f.x}, ${f.z}`
    );
  }
});

test('Darkwood mushrooms stay clear of main path and campfires', () => {
  const mushrooms = getDarkwoodMushroomCoords();
  const campfires: [number, number][] = [
    [496, 74], [511, 62], [495, -2], [512, 10],
  ];
  assert.ok(mushrooms.length >= 20, `expected Darkwood mushrooms, got ${mushrooms.length}`);
  for (const m of mushrooms) {
    assert.ok(!(Math.abs(m.z) < 3.5 && m.x >= 475 && m.x <= 505), `mushroom on path: ${m.x}, ${m.z}`);
    for (const [fx, fz] of campfires) {
      assert.ok(Math.hypot(m.x - fx, m.z - fz) >= 3.2, `mushroom near campfire: ${m.x}, ${m.z}`);
    }
  }
});

test('Far region accents stay within each biome footprint', () => {
  const far = getFarRegionAccentCoords();
  assert.equal(far.frostShards.length, 10);
  assert.equal(far.marshPods.length, 20);
  assert.equal(far.calderaEmbers.length, 6);
  assert.equal(far.ruinStones.length, 9);
  for (const s of far.frostShards) {
    assert.ok(s.x < -30 && s.z < -30, `frost shard out of bounds: ${s.x}, ${s.z}`);
  }
  for (const p of far.marshPods) {
    assert.ok(p.x > 30 && p.z < -30, `marsh pod out of bounds: ${p.x}, ${p.z}`);
  }
  for (const e of far.calderaEmbers) {
    assert.ok(e.z >= 55 && e.radius > 3, `caldera ember out of bounds: ${e.x}, ${e.z}`);
  }
  for (const r of far.ruinStones) {
    assert.ok(r.x <= -50 && Math.abs(r.z) <= 25, `ruin stone out of bounds: ${r.x}, ${r.z}`);
  }
});

test('AmbientWorldLife handles all 9 regional moods cleanly', () => {
  const restore = installCanvasStub();
  try {
    const moods: AmbientRegionMood[] = [
      'eldoria',
      'desert',
      'solis',
      'aetherport',
      'darkwood',
      'frostpeak',
      'marsh',
      'caldera',
      'ruins',
    ];
    const skyTint = new THREE.Color(0xffffff);
    const life = new AmbientWorldLife('high');
    let t = 5;
    for (const mood of moods) {
      life.update(0, 0, t, true, mood === 'desert', 0.35, skyTint, mood);
      assert.equal(life.group.visible, true);
      t += 4;
    }
    life.update(0, 0, t, false, false, 0.8, skyTint, 'frostpeak');
    assert.equal(life.group.visible, false);
    assert.equal(life.caveGroup.visible, true);
    life.dispose();
  } finally {
    restore();
  }
});

test('Cave depth palettes are distinct for F-1, F-2, and F-3', () => {
  const f1 = getCaveDepthPalette(-1);
  const f2 = getCaveDepthPalette(-2);
  const f3 = getCaveDepthPalette(-3);
  assert.notEqual(f1.glowColor, f2.glowColor);
  assert.notEqual(f2.glowColor, f3.glowColor);
  assert.notEqual(f1.moteColor, f3.moteColor);
});

test('populateCaveBeautification builds depth props, tomb braziers, and disposes cleanly', () => {
  const restore = installCanvasStub();
  try {
    const caveWalls = [
      { x: 10, y: 0, z: 10, h: 4.35 },
      { x: 12, y: 0, z: 10, h: 4.35 },
      { x: 140, y: 0, z: -260, h: 4.35 },
    ];
    const bioCrystals = [
      { x: 11, y: 1.0, z: 11, rot: 0.4, scale: 0.9 },
      { x: 13, y: 1.1, z: 11, rot: 0.8, scale: 0.85 },
      { x: 140, y: 1.0, z: -259, rot: 0.2, scale: 1.0 },
      { x: 145, y: 1.0, z: -264, rot: 1.1, scale: 0.95 },
    ];
    const torchPositions = [new THREE.Vector3(10, 2.3, 12), new THREE.Vector3(141, 2.3, -258)];
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x555555 });

    const lowGroup = new THREE.Group();
    const lowGeos: THREE.BufferGeometry[] = [];
    const lowMats: THREE.Material[] = [];
    const lowTexs: THREE.Texture[] = [];
    const lowRes = populateCaveBeautification({
      floorId: -1,
      targetGroup: lowGroup,
      caveWalls,
      bioCrystals,
      torchPositions,
      quality: 'low',
      rockMat,
      disposableGeos: lowGeos,
      disposableMats: lowMats,
      disposableTexs: lowTexs,
    });
    assert.ok(lowRes.mushrooms > 0);
    assert.equal(lowRes.stalactites, 0);
    assert.ok(lowRes.glowPools > 0);
    assert.ok(lowRes.tombBraziers > 0);
    lowGeos.forEach((g) => g.dispose());
    lowMats.forEach((m) => m.dispose());
    lowTexs.forEach((t) => t.dispose());

    const highGroup = new THREE.Group();
    const highGeos: THREE.BufferGeometry[] = [];
    const highMats: THREE.Material[] = [];
    const highTexs: THREE.Texture[] = [];
    const highRes = populateCaveBeautification({
      floorId: -3,
      targetGroup: highGroup,
      caveWalls,
      bioCrystals,
      torchPositions,
      quality: 'high',
      rockMat,
      disposableGeos: highGeos,
      disposableMats: highMats,
      disposableTexs: highTexs,
    });
    assert.ok(highRes.mushrooms > lowRes.mushrooms);
    assert.ok(highRes.stalactites > 0);
    assert.ok(highRes.rubble > 0);
    assert.ok(highRes.glowPools > 0);
    assert.ok(highRes.tombBraziers > 0);
    highGeos.forEach((g) => g.dispose());
    highMats.forEach((m) => m.dispose());
    highTexs.forEach((t) => t.dispose());
    rockMat.dispose();
  } finally {
    restore();
  }
});

test('AmbientWorldLife switches cleanly between surface group and caveGroup motes', () => {
  const restore = installCanvasStub();
  try {
    const skyTint = new THREE.Color(0xffffff);
    const life = new AmbientWorldLife('medium');
    life.update(0, 0, 2, true, false, 0.2, skyTint, 'eldoria', 0);
    assert.equal(life.group.visible, true);
    assert.equal(life.caveGroup.visible, false);

    for (const [fx, fz, fid] of [
      [10, 10, -1],
      [10, 10, -2],
      [10, 10, -3],
      [140, -260, -2],
    ] as [number, number, number][]) {
      life.update(fx, fz, 6, false, fz <= -114, 0.9, skyTint, 'eldoria', fid);
      assert.equal(life.group.visible, false);
      assert.equal(life.caveGroup.visible, true);
    }
    life.dispose();
  } finally {
    restore();
  }
});

test('classifyCaveTheme covers all 6 distinct themes and lampTargetGroup isolates cave lighting', () => {
  const restore = installCanvasStub();
  try {
    const themeSamples: [number, number, CaveTheme][] = [
      [350, -470, 'egypt_tomb'], // Great Pyramid
      [0, 96, 'lava'], // Dragon Lair
      [100, -70, 'swamp'], // Spider Caves
      [-100, 20, 'bone_crypt'], // Undead Crypts
      [-100, -70, 'crystal'], // Ancient Magical Ruins
      [50, -25, 'mine'], // Goblin/Troll Tunnels
    ];
    for (const [x, z, expected] of themeSamples) {
      const got = classifyCaveTheme(x, z);
      assert.equal(got, expected, `expected ${expected} at (${x},${z}), got ${got}`);
      const pal = getCaveThemePalette(got);
      assert.ok(pal.glowHex >= 0 && pal.crystalHex >= 0 && pal.runeHex >= 0);
    }

    const caveWalls = [
      { x: 10, y: 0, z: 10, h: 4.35 },
      { x: 12, y: 0, z: 10, h: 4.35 },
      { x: 350, y: 0, z: -470, h: 4.35 },
      { x: 352, y: 0, z: -470, h: 4.35 },
      { x: -100, y: 0, z: 20, h: 4.35 },
      { x: 100, y: 0, z: -70, h: 4.35 },
      { x: 0, y: 0, z: 96, h: 4.35 },
      { x: -100, y: 0, z: -70, h: 4.35 },
    ];
    const bioCrystals = [
      { x: 11, y: 1.0, z: 11, rot: 0.4, scale: 0.9 },
      { x: 350, y: 1.0, z: -469, rot: 0.2, scale: 1.0 },
      { x: -99, y: 1.0, z: 21, rot: 0.5, scale: 1.0 },
      { x: -99, y: 1.0, z: -69, rot: 0.3, scale: 1.0 },
    ];
    const torchPositions = [
      new THREE.Vector3(10, 2.3, 12),
      new THREE.Vector3(351, 2.3, -468),
      new THREE.Vector3(-99, 2.3, 22),
      new THREE.Vector3(101, 2.3, -68),
    ];
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x555555 });
    const targetGroup = new THREE.Group();
    const lampGroup = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];
    const texs: THREE.Texture[] = [];

    const res = populateCaveBeautification({
      floorId: -2,
      targetGroup,
      lampTargetGroup: lampGroup,
      caveWalls,
      bioCrystals,
      torchPositions,
      quality: 'ultra',
      rockMat,
      disposableGeos: geos,
      disposableMats: mats,
      disposableTexs: texs,
    });

    assert.ok(lampGroup.children.length > 0, 'lampTargetGroup should receive emissive flames/glows');
    assert.ok(res.stalagmites > 0, 'expected stalagmites');
    assert.ok(res.torches > 0, 'expected standing torches');
    assert.ok(res.candles > 0, 'expected candle clusters');
    assert.ok(res.sarcophagi >= 0, 'expected sarcophagi count');
    assert.ok(res.hieroglyphs >= 0, 'expected hieroglyphs count');
    assert.ok(res.pillars >= 0, 'expected pillars count');
    assert.ok(res.props >= 0, 'expected props count');
    assert.ok(res.cobwebs >= 0, 'expected cobwebs count');
    assert.ok(res.hangingRoots >= 0, 'expected hanging roots count');
    assert.ok(res.runes >= 0, 'expected runes count');

    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    texs.forEach((t) => t.dispose());
    rockMat.dispose();
  } finally {
    restore();
  }
});


