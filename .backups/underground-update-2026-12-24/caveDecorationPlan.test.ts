import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALL_CAVE_DECORATION_TYPES,
  DECORATION_CATEGORY_BY_TYPE,
  planCaveDecorations,
} from './caveDecorationPlan.ts';
import {
  GRID_HEIGHT,
  GRID_MIN_TX,
  GRID_MIN_TZ,
  GRID_WIDTH,
  TILE_SIZE,
  WORLD_NPCS,
  WORLD_ROPE_SPOTS,
  WORLD_SECRET_PASSAGES,
  WORLD_TRAPS,
  WORLD_TREASURE_CHESTS,
  getGridCells,
  getWorldStairs,
  type FloorId,
} from './worldGrid.ts';

function distSq2D(ax: number, az: number, bx: number, bz: number): number {
  const dx = ax - bx;
  const dz = az - bz;
  return dx * dx + dz * dz;
}

function getCellAtWorld(floorId: FloorId, x: number, z: number) {
  const tx = Math.floor(x / TILE_SIZE);
  const tz = Math.floor(z / TILE_SIZE);
  const col = tx - GRID_MIN_TX;
  const row = tz - GRID_MIN_TZ;
  if (col < 0 || col >= GRID_WIDTH || row < 0 || row >= GRID_HEIGHT) return null;
  return getGridCells(floorId)[row * GRID_WIDTH + col] ?? null;
}

test('surface floor 0 returns empty cave decoration plan', () => {
  const plan = planCaveDecorations(0, 'high');
  assert.equal(plan.items.length, 0);
  assert.equal(plan.keyLights.length, 0);
});

test('underground floors -1, -2, -3 each include all 28 decoration types and all 4 categories', () => {
  for (const floorId of [-1, -2, -3] as const) {
    const plan = planCaveDecorations(floorId, 'high');
    assert.ok(plan.items.length >= 100, `floor ${floorId} expected rich decoration count, got ${plan.items.length}`);

    for (const cat of ['egypt_ruins', 'dungeon_crypt', 'natural', 'lighting'] as const) {
      assert.ok(plan.categoryCounts[cat] > 0, `floor ${floorId} missing category ${cat}`);
    }

    for (const decoType of ALL_CAVE_DECORATION_TYPES) {
      const list = plan.byType[decoType];
      assert.ok(list.length > 0, `floor ${floorId} missing decoration type ${decoType}`);
      for (const item of list) {
        assert.equal(item.category, DECORATION_CATEGORY_BY_TYPE[decoType]);
        assert.ok(Number.isFinite(item.x) && Number.isFinite(item.y) && Number.isFinite(item.z));
        assert.ok(item.scale > 0);
      }
    }
  }
});

test('each floor exhibits distinct thematic weighting', () => {
  const p1 = planCaveDecorations(-1, 'high');
  const p2 = planCaveDecorations(-2, 'high');
  const p3 = planCaveDecorations(-3, 'high');

  assert.notEqual(p1.themeName, p2.themeName);
  assert.notEqual(p2.themeName, p3.themeName);
  assert.notEqual(p1.themeName, p3.themeName);

  // Floor -1 leans ancient Egyptian ruins/temple
  assert.ok(
    p1.categoryCounts.egypt_ruins > p3.categoryCounts.egypt_ruins,
    `expected floor -1 egypt_ruins (${p1.categoryCounts.egypt_ruins}) > floor -3 (${p3.categoryCounts.egypt_ruins})`
  );
  // Floor -2 leans crypt/tomb
  assert.ok(
    p2.categoryCounts.dungeon_crypt > p1.categoryCounts.dungeon_crypt,
    `expected floor -2 dungeon_crypt (${p2.categoryCounts.dungeon_crypt}) > floor -1 (${p1.categoryCounts.dungeon_crypt})`
  );
  // Floor -3 leans deep crystal/natural cavern
  assert.ok(
    p3.categoryCounts.natural > p1.categoryCounts.natural,
    `expected floor -3 natural (${p3.categoryCounts.natural}) > floor -1 (${p1.categoryCounts.natural})`
  );
  assert.ok(
    p3.categoryCounts.natural > p2.categoryCounts.natural,
    `expected floor -3 natural (${p3.categoryCounts.natural}) > floor -2 (${p2.categoryCounts.natural})`
  );
});

test('glowing crystals and mushrooms include teal, amber, and blue tones on every floor', () => {
  for (const floorId of [-1, -2, -3] as const) {
    const plan = planCaveDecorations(floorId, 'high');
    const glowTones = new Set([
      ...plan.byType.glow_crystal.map((i) => i.tone),
      ...plan.byType.glow_mushroom.map((i) => i.tone),
    ]);
    assert.ok(glowTones.has('teal'), `floor ${floorId} missing teal glow tone`);
    assert.ok(glowTones.has('amber'), `floor ${floorId} missing amber glow tone`);
    assert.ok(glowTones.has('blue'), `floor ${floorId} missing blue glow tone`);
  }
});

test('decorations avoid blocking stairs, NPCs, treasure chests, traps, rope spots, and secret passages', () => {
  const stairs = getWorldStairs();

  for (const floorId of [-1, -2, -3] as const) {
    const plan = planCaveDecorations(floorId, 'high');

    const stairPoints: Array<{ x: number; z: number; r: number }> = [];
    for (const st of stairs) {
      if (st.fromFloor === floorId) stairPoints.push({ x: st.fromX, z: st.fromZ, r: 2.0 });
      if (st.toFloor === floorId) stairPoints.push({ x: st.toX, z: st.toZ, r: 2.0 });
    }
    const npcPoints = WORLD_NPCS.filter((n) => n.floor === floorId).map((n) => ({ x: n.x, z: n.z, r: 2.0 }));
    const chestPoints = WORLD_TREASURE_CHESTS.filter((c) => c.floor === floorId).map((c) => ({ x: c.x, z: c.z, r: 1.7 }));
    const trapPoints = WORLD_TRAPS.filter((t) => t.floor === floorId).map((t) => ({ x: t.x, z: t.z, r: 1.6 }));
    const ropePoints: Array<{ x: number; z: number; r: number }> = [];
    for (const r of WORLD_ROPE_SPOTS) {
      if (r.floor === floorId) ropePoints.push({ x: r.x, z: r.z, r: 1.8 });
      if (r.toFloor === floorId) ropePoints.push({ x: r.toX, z: r.toZ, r: 1.8 });
    }
    const secretPoints = WORLD_SECRET_PASSAGES.filter((s) => s.floor === floorId).map((s) => ({
      x: s.x,
      z: s.z,
      r: 1.8,
    }));

    const wallHugging = new Set([
      'wall_relief',
      'hieroglyph_panel',
      'wall_torch',
      'cobweb',
      'hanging_root',
      'stalactite',
      'hanging_chain',
      'hanging_lantern',
    ]);

    for (const item of plan.items) {
      // Stair landings must stay clear for floor-mounted props (wall torches/braziers may sit just outside)
      if (!wallHugging.has(item.type)) {
        for (const s of stairPoints) {
          assert.ok(
            distSq2D(item.x, item.z, s.x, s.z) >= s.r * s.r * 0.65,
            `floor ${floorId} ${item.type} too close to stair at (${s.x}, ${s.z}): (${item.x.toFixed(2)}, ${item.z.toFixed(2)})`
          );
        }
      }
      for (const n of npcPoints) {
        assert.ok(
          distSq2D(item.x, item.z, n.x, n.z) >= n.r * n.r * 0.65,
          `floor ${floorId} ${item.type} too close to NPC at (${n.x}, ${n.z})`
        );
      }
      for (const c of chestPoints) {
        assert.ok(
          distSq2D(item.x, item.z, c.x, c.z) >= c.r * c.r * 0.65,
          `floor ${floorId} ${item.type} too close to chest at (${c.x}, ${c.z})`
        );
      }
      for (const t of trapPoints) {
        assert.ok(
          distSq2D(item.x, item.z, t.x, t.z) >= t.r * t.r * 0.65,
          `floor ${floorId} ${item.type} too close to trap at (${t.x}, ${t.z})`
        );
      }
      for (const r of ropePoints) {
        assert.ok(
          distSq2D(item.x, item.z, r.x, r.z) >= r.r * r.r * 0.65,
          `floor ${floorId} ${item.type} too close to rope spot at (${r.x}, ${r.z})`
        );
      }
      for (const s of secretPoints) {
        assert.ok(
          distSq2D(item.x, item.z, s.x, s.z) >= s.r * s.r * 0.65,
          `floor ${floorId} ${item.type} too close to secret passage at (${s.x}, ${s.z})`
        );
      }

      // Every decoration should sit on or adjacent to a walkable cave tile
      const cell = getCellAtWorld(floorId, item.x, item.z);
      if (cell && !cell.walkable) {
        const offsets = [
          [TILE_SIZE, 0],
          [-TILE_SIZE, 0],
          [0, TILE_SIZE],
          [0, -TILE_SIZE],
        ];
        const nearWalkable = offsets.some(([ox, oz]) => getCellAtWorld(floorId, item.x + ox, item.z + oz)?.walkable);
        assert.ok(
          nearWalkable,
          `floor ${floorId} ${item.type} stranded inside solid rock at (${item.x.toFixed(1)}, ${item.z.toFixed(1)})`
        );
      }
    }
  }
});

test('key point lights respect quality budget and minimum spacing', () => {
  for (const floorId of [-1, -2, -3] as const) {
    assert.equal(planCaveDecorations(floorId, 'low').keyLights.length, 0);
    const med = planCaveDecorations(floorId, 'medium').keyLights;
    assert.ok(med.length <= 2, `medium quality should use <=2 key lights, got ${med.length}`);
    const high = planCaveDecorations(floorId, 'high').keyLights;
    assert.ok(high.length >= 1 && high.length <= 3, `high quality should use 1..3 key lights, got ${high.length}`);
    const ultra = planCaveDecorations(floorId, 'ultra').keyLights;
    assert.ok(ultra.length >= 1 && ultra.length <= 3, `ultra quality should use 1..3 key lights, got ${ultra.length}`);

    for (let i = 0; i < high.length; i++) {
      for (let j = i + 1; j < high.length; j++) {
        const d = Math.hypot(high[i].x - high[j].x, high[i].z - high[j].z);
        assert.ok(d >= 28, `floor ${floorId} key lights too close (${d.toFixed(1)}m < 28m)`);
      }
    }
  }
});

test('planCaveDecorations is deterministic', () => {
  for (const floorId of [-1, -2, -3] as const) {
    const a = planCaveDecorations(floorId, 'high');
    const b = planCaveDecorations(floorId, 'high');
    assert.equal(a.items.length, b.items.length);
    assert.equal(a.keyLights.length, b.keyLights.length);
    assert.deepEqual(a.categoryCounts, b.categoryCounts);
    assert.deepEqual(a.items[0], b.items[0]);
    assert.deepEqual(a.items[a.items.length - 1], b.items[b.items.length - 1]);
  }
});
