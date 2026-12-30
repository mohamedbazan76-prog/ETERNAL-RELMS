import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MONSTER_TEMPLATES, isInSafeZone } from './gameData.ts';
import { getTileAtWorld, isWalkableWorld, type FloorId } from './worldGrid.ts';
import {
  buildNocturnalOutdoorSpawns,
  generateAdditionalCaveSpawns,
  type BaseSpawnDef,
} from './caveDensity.ts';

function extractServerBaseSpawns(): BaseSpawnDef[] {
  const src = fs.readFileSync('server.ts', 'utf8');
  const start = src.indexOf('const SPAWN_DEFINITIONS:');
  const end = src.indexOf('];', start);
  assert.ok(start > 0 && end > start, 'SPAWN_DEFINITIONS block should exist in server.ts');
  const block = src.slice(start, end);
  const re =
    /\{\s*templateId:\s*'([^']+)'\s*,\s*x:\s*(-?\d+)\s*,\s*z:\s*(-?\d+)(?:\s*,\s*floor:\s*(-?\d+))?\s*\}/g;
  const out: BaseSpawnDef[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(block)) !== null) {
    out.push({
      templateId: match[1],
      x: Number(match[2]),
      z: Number(match[3]),
      floor: (match[4] !== undefined ? Number(match[4]) : 0) as FloorId,
    });
  }
  return out;
}

test('generateAdditionalCaveSpawns scales cave density across F-1..-3 on walkable tiles without duplicating bosses', () => {
  const baseSpawns = extractServerBaseSpawns();
  const baseUnderground = baseSpawns.filter((s) => (s.floor ?? 0) < 0);
  const baseBossCount = baseUnderground.filter(
    (s) => MONSTER_TEMPLATES[s.templateId]?.isBoss
  ).length;

  const extras = generateAdditionalCaveSpawns(baseSpawns, MONSTER_TEMPLATES);
  assert.ok(extras.length >= 120, `Expected substantial cave density boost, got ${extras.length}`);

  let f1 = 0;
  let f2 = 0;
  let f3 = 0;
  for (const sp of extras) {
    const tpl = MONSTER_TEMPLATES[sp.templateId];
    assert.ok(tpl, `Unknown template ${sp.templateId}`);
    assert.equal(Boolean(tpl.isBoss), false, `Boss ${sp.templateId} must NOT be duplicated!`);
    const floor = (sp.floor ?? 0) as FloorId;
    assert.ok(floor < 0, `Extra cave spawn must be underground, got floor ${floor}`);
    assert.equal(isInSafeZone(sp.x, sp.z, floor), false, 'Cave spawn cannot sit in safe zone');
    assert.equal(
      isWalkableWorld(sp.x, sp.z, floor),
      true,
      `Extra cave spawn ${sp.templateId} (${sp.x},${sp.z}) F${floor} is not walkable`
    );
    assert.notEqual(
      getTileAtWorld(sp.x, sp.z, floor).kind,
      'stairs',
      'Extra cave spawn must not sit on stairs'
    );
    if (floor === -1) f1++;
    if (floor === -2) f2++;
    if (floor === -3) f3++;
  }

  assert.ok(f1 > 0 && f2 > 0 && f3 > 0, `Expected extra spawns on all cave tiers (-1,-2,-3)`);
  const combinedUnderground = [...baseUnderground, ...extras];
  const combinedBossCount = combinedUnderground.filter(
    (s) => MONSTER_TEMPLATES[s.templateId]?.isBoss
  ).length;
  assert.equal(combinedBossCount, baseBossCount, 'Total underground boss count must remain unchanged');
});

test('buildNocturnalOutdoorSpawns places valid non-boss surface monsters outside safe zones', () => {
  const nocturnals = buildNocturnalOutdoorSpawns(MONSTER_TEMPLATES);
  assert.ok(nocturnals.length >= 8);
  for (const sp of nocturnals) {
    const tpl = MONSTER_TEMPLATES[sp.templateId];
    assert.ok(tpl && !tpl.isBoss);
    assert.equal(sp.floor, 0);
    assert.equal(sp.nocturnalOnly, true);
    assert.equal(isInSafeZone(sp.x, sp.z, 0), false);
    assert.equal(isWalkableWorld(sp.x, sp.z, 0), true);
  }
});
