import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, MONSTER_TEMPLATES } from './gameData';
import {
  GRID_MAX_TX,
  GRID_MAX_TZ,
  GRID_MIN_TX,
  GRID_MIN_TZ,
  GRID_WIDTH,
  TILE_SIZE,
  getWorldStairs,
  isWalkableWorld,
  type FloorId,
} from './worldGrid';

function bfsReachable(startX: number, startZ: number, endX: number, endZ: number, floor: FloorId): boolean {
  const sTx = Math.floor(startX / TILE_SIZE);
  const sTz = Math.floor(startZ / TILE_SIZE);
  const eTx = Math.floor(endX / TILE_SIZE);
  const eTz = Math.floor(endZ / TILE_SIZE);
  const h = GRID_MAX_TZ - GRID_MIN_TZ + 1;
  const visited = new Uint8Array(GRID_WIDTH * h);
  const idx = (tx: number, tz: number) => (tz - GRID_MIN_TZ) * GRID_WIDTH + (tx - GRID_MIN_TX);
  const qx = new Int16Array(GRID_WIDTH * h);
  const qz = new Int16Array(GRID_WIDTH * h);
  let head = 0;
  let tail = 0;
  qx[tail] = sTx;
  qz[tail] = sTz;
  tail++;
  visited[idx(sTx, sTz)] = 1;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  while (head < tail) {
    const cx = qx[head];
    const cz = qz[head];
    head++;
    if (cx === eTx && cz === eTz) return true;
    for (const [dx, dz] of dirs) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < GRID_MIN_TX || nx > GRID_MAX_TX || nz < GRID_MIN_TZ || nz > GRID_MAX_TZ) continue;
      const ni = idx(nx, nz);
      if (visited[ni]) continue;
      if (!isWalkableWorld(nx * TILE_SIZE + 0.5, nz * TILE_SIZE + 0.5, floor)) continue;
      visited[ni] = 1;
      qx[tail] = nx;
      qz[tail] = nz;
      tail++;
    }
  }
  return false;
}

test('3 extra Egypt routes are walkable end-to-end including underground Floor -1 Crystal Tunnel', () => {
  // Route 1: Nile Reed & Wetland Bank Trail (lower & upper loops)
  assert.equal(isWalkableWorld(514, -192, 0), true, 'Lower Wetland Trail must be walkable');
  assert.equal(isWalkableWorld(446, -372, 0), true, 'Upper Wetland Trail must be walkable');
  assert.equal(bfsReachable(482, -160, 514, -228, 0), true, 'Lower Wetland loops from East Canyon');
  assert.equal(bfsReachable(380, -340, 446, -388, 0), true, 'Upper Wetland loops to Nile Approach');

  // Route 2: Red Sandstone Canyon Pass (south & west loops)
  assert.equal(isWalkableWorld(-46, -180, 0), true, 'South Canyon Switchback must be walkable');
  assert.equal(isWalkableWorld(-120, -304, 0), true, 'West Red Canyon Pass must be walkable');
  assert.equal(bfsReachable(42, -160, -46, -180, 0), true, 'South Canyon connects to Terrace 1');
  assert.equal(bfsReachable(-84, -256, -120, -304, 0), true, 'Red Canyon Pass connects to Terrace 2');

  // Route 3: Under-Dune Crystal Tunnel (Floor -1 stairs connect Southern Dune Trail -> Egypt South Approach)
  const stairs = getWorldStairs();
  const southStair = stairs.find((s) => s.id === 'egypt_crystal_tunnel_south_down');
  const northStair = stairs.find((s) => s.id === 'egypt_crystal_tunnel_north_up');
  assert.ok(southStair, 'Missing Under-Dune Tunnel south stair');
  assert.ok(northStair, 'Missing Egypt Gate Tunnel north ladder');
  assert.equal(
    bfsReachable(southStair.toX, southStair.toZ, northStair.fromX, northStair.fromZ, -1),
    true,
    'Floor -1 Under-Dune Crystal Tunnel must be continuously walkable end-to-end'
  );
});

test('all 9 extra Egypt route monsters exist with Lv.40–68 moderate stats and valid loot tables', () => {
  const expectedIds = [
    'nile_reed_stalker',
    'delta_croc_snapper',
    'wetland_lotus_mage',
    'canyon_sling_raider',
    'redrock_golem',
    'canyon_dune_ambusher',
    'crystal_tunnel_beetle',
    'subterranean_mirage_djinn',
    'sobek_warden_boss',
  ];
  for (const id of expectedIds) {
    const m = MONSTER_TEMPLATES[id];
    assert.ok(m, `Missing monster template ${id}`);
    assert.ok(m.level >= 40 && m.level <= 70, `${id} level ${m.level} out of Lv.40-70 range`);
    assert.ok(m.maxHp > 0 && m.xpReward > 0);
    assert.ok(m.attackMin > 0 && m.attackMax >= m.attackMin);
    assert.ok(m.lootTable.length >= 2, `${id} should have at least 2 loot drops`);
    for (const drop of m.lootTable) {
      assert.ok(ITEMS[drop.itemId], `Invalid loot item ${drop.itemId} on ${id}`);
    }
  }
});
