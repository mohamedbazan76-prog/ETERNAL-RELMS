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

test('underground floors -1, -2, -3 each include all 38 decoration types and all 4 categories', () => {
  for (const floorId of [-1, -2, -3] as const) {
    const plan = planCaveDecorations(floorId, 'high');
    assert.ok(plan.items.length >= 900, `floor ${floorId} expected rich decoration count, got ${plan.items.length}`);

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

test('Catacombs (-4) and Forbidden Sanctum (-5) receive rich themed perimeter decorations', () => {
  const p4 = planCaveDecorations(-4, 'high');
  const p5 = planCaveDecorations(-5, 'high');

  assert.ok(p4.items.length >= 120, `floor -4 expected >=120 props, got ${p4.items.length}`);
  assert.ok(p5.items.length >= 60, `floor -5 expected >=60 props, got ${p5.items.length}`);
  assert.equal(p4.themeName, 'Ancient Catacombs');
  assert.equal(p5.themeName, 'Forbidden Sanctum');

  for (const req of ['sarcophagus', 'ossuary_alcove', 'candle_cluster', 'standing_brazier', 'hanging_chain', 'iron_cage', 'skull_pile', 'rune_stone', 'cobweb'] as const) {
    assert.ok(p4.byType[req].length > 0, `floor -4 missing ${req}`);
    assert.ok(p5.byType[req].length > 0, `floor -5 missing ${req}`);
  }
  // Central mausoleum / witness dais stay clear
  for (const item of p4.items) {
    assert.ok(Math.hypot(item.x - 441, item.z - 5) >= 9.0, `floor -4 prop encroaches central mausoleum`);
  }
  for (const item of p5.items) {
    assert.ok(Math.hypot(item.x - 441, item.z - 58) >= 10.0, `floor -5 prop encroaches Witness dais`);
  }
});

test('each floor exhibits distinct thematic weighting', () => {
  const p1 = planCaveDecorations(-1, 'high');
  const p2 = planCaveDecorations(-2, 'high');
  const p3 = planCaveDecorations(-3, 'high');

  assert.notEqual(p1.themeName, p2.themeName);
  assert.notEqual(p2.themeName, p3.themeName);
  assert.notEqual(p1.themeName, p3.themeName);

  assert.ok(p1.categoryCounts.egypt_ruins > p3.categoryCounts.egypt_ruins);
  assert.ok(p2.categoryCounts.dungeon_crypt > p1.categoryCounts.dungeon_crypt);
  assert.ok(p3.categoryCounts.natural > p1.categoryCounts.natural);
  assert.ok(p3.categoryCounts.natural > p2.categoryCounts.natural);
});

test('decorations avoid blocking stairs, NPCs, treasure chests, traps, rope spots, and secret passages across all 5 floors', () => {
  const stairs = getWorldStairs();
  const wallHugging = new Set([
    'wall_relief',
    'hieroglyph_panel',
    'ossuary_alcove',
    'ore_vein',
    'wall_torch',
    'cobweb',
    'hanging_root',
    'moss_drape',
    'stalactite',
    'hanging_chain',
    'hanging_lantern',
  ]);

  for (const floorId of [-1, -2, -3, -4, -5] as const) {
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

    for (const item of plan.items) {
      if (!wallHugging.has(item.type)) {
        for (const s of stairPoints) {
          assert.ok(
            distSq2D(item.x, item.z, s.x, s.z) >= s.r * s.r * 0.65,
            `floor ${floorId} ${item.type} too close to stair at (${s.x}, ${s.z})`
          );
        }
        // Floor-standing props must sit squarely on walkable tiles (zero wall clipping)
        const cell = getCellAtWorld(floorId, item.x, item.z);
        assert.ok(
          cell?.walkable,
          `floor ${floorId} ${item.type} landed on non-walkable tile at (${item.x.toFixed(2)}, ${item.z.toFixed(2)})`
        );
      }
      for (const n of npcPoints) {
        assert.ok(distSq2D(item.x, item.z, n.x, n.z) >= n.r * n.r * 0.65);
      }
      for (const c of chestPoints) {
        assert.ok(distSq2D(item.x, item.z, c.x, c.z) >= c.r * c.r * 0.65);
      }
      for (const t of trapPoints) {
        assert.ok(distSq2D(item.x, item.z, t.x, t.z) >= t.r * t.r * 0.65);
      }
      for (const r of ropePoints) {
        assert.ok(distSq2D(item.x, item.z, r.x, r.z) >= r.r * r.r * 0.65);
      }
      for (const s of secretPoints) {
        assert.ok(distSq2D(item.x, item.z, s.x, s.z) >= s.r * s.r * 0.65);
      }
    }
  }
});

test('key point lights respect budget and minimum spacing across all 5 floors', () => {
  for (const floorId of [-1, -2, -3, -4, -5] as const) {
    assert.equal(planCaveDecorations(floorId, 'low').keyLights.length, 0);
    const med = planCaveDecorations(floorId, 'medium').keyLights;
    assert.ok(med.length <= 2);
    const high = planCaveDecorations(floorId, 'high').keyLights;
    assert.ok(high.length >= 1 && high.length <= 3, `floor ${floorId} expected 1..3 keyLights, got ${high.length}`);
    for (let i = 0; i < high.length; i++) {
      for (let j = i + 1; j < high.length; j++) {
        assert.ok(Math.hypot(high[i].x - high[j].x, high[i].z - high[j].z) >= 28);
      }
    }
  }
});

test('planCaveDecorations is deterministic across all 5 floors', () => {
  for (const floorId of [-1, -2, -3, -4, -5] as const) {
    const a = planCaveDecorations(floorId, 'high');
    const b = planCaveDecorations(floorId, 'high');
    assert.equal(a.items.length, b.items.length);
    assert.equal(a.keyLights.length, b.keyLights.length);
    assert.deepEqual(a.categoryCounts, b.categoryCounts);
    assert.deepEqual(a.items[0], b.items[0]);
    assert.deepEqual(a.items[a.items.length - 1], b.items[b.items.length - 1]);
  }
});
