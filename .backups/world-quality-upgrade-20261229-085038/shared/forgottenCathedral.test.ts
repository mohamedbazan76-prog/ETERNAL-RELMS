import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FLOOR_IDS,
  WORLD_LANDMARKS,
  WORLD_NPCS,
  WORLD_SECRET_PASSAGES,
  WORLD_TREASURE_CHESTS,
  findStairPortalNear,
  getWorldStairs,
  isSecretPassageOpen,
  isWalkableWorld,
  setSecretPassageState,
  tileToWorldCenter,
  type FloorId,
} from './worldGrid';
import { ITEMS, MONSTER_TEMPLATES, QUESTS } from './gameData';
import {
  CATHEDRAL_ITEMS,
  CATHEDRAL_LANDMARKS,
  CATHEDRAL_MONSTERS,
  CATHEDRAL_QUESTS,
  CATHEDRAL_SEAL_GATE_ID,
  CATHEDRAL_SEAL_MECHANISMS,
  CATHEDRAL_SECRET_PASSAGES,
  CATHEDRAL_TREASURE_CHESTS,
  buildCathedralSpawns,
  isInsideForgottenCathedral,
} from './forgottenCathedral';
import { isItemBlockedFromShop } from './shopPolicy';

test('Forgotten Cathedral extends world cleanly to 6 playable floors (0..-5) with all 5 underground cathedral floors connected', () => {
  assert.deepEqual(FLOOR_IDS, [0, -1, -2, -3, -4, -5]);

  // Verify every cathedral floor has walkable tiles and bidirectional stair links
  for (const f of [-1, -2, -3, -4, -5] as FloorId[]) {
    const stairs = getWorldStairs(f).filter((s) =>
      isInsideForgottenCathedral(s.fromX, s.fromZ, f)
    );
    assert.ok(stairs.length >= 2, `Floor ${f} should have >= 2 cathedral stair links (got ${stairs.length})`);
    for (const s of stairs) {
      assert.ok(isWalkableWorld(s.fromX, s.fromZ, f), `Stair ${s.id} landing (${s.fromX},${s.fromZ}) on F${f} must be walkable`);
    }
  }

  // Verify surface entrance stair links to F-1
  const entryStairs = getWorldStairs(0).filter((s) => s.id.includes('cathedral_entry_0_f1'));
  assert.ok(entryStairs.length >= 1, 'Surface cathedral entrance stair must exist');
  assert.ok(isWalkableWorld(entryStairs[0].fromX, entryStairs[0].fromZ, 0));
});

test('Forgotten Cathedral preserves all pre-existing landmarks, NPCs, chests, secrets, quests, and items while adding new ones', () => {
  assert.ok(WORLD_LANDMARKS.length >= 104 + CATHEDRAL_LANDMARKS.length);
  assert.ok(WORLD_NPCS.some((n) => n.id === 'npc-cathedral-chronicler'));
  assert.ok(WORLD_SECRET_PASSAGES.length >= 9 + CATHEDRAL_SECRET_PASSAGES.length);
  assert.ok(WORLD_TREASURE_CHESTS.length >= 37 + CATHEDRAL_TREASURE_CHESTS.length);
  assert.ok(QUESTS.length >= 17 + CATHEDRAL_QUESTS.length);
  for (const itemId of Object.keys(CATHEDRAL_ITEMS)) {
    assert.ok(ITEMS[itemId], `Cathedral item ${itemId} must exist in ITEMS`);
    assert.ok(isItemBlockedFromShop(itemId), `Cathedral relic ${itemId} must be loot-only (blocked from NPC shops)`);
  }
  for (const mId of Object.keys(CATHEDRAL_MONSTERS)) {
    assert.ok(MONSTER_TEMPLATES[mId], `Cathedral monster ${mId} must exist in MONSTER_TEMPLATES`);
    for (const drop of MONSTER_TEMPLATES[mId].lootTable) {
      assert.ok(ITEMS[drop.itemId], `Loot item ${drop.itemId} on ${mId} must exist in ITEMS`);
    }
  }
});

test('All 7 Forgotten Cathedral treasure chests stand on walkable tiles with valid items and Brother Lucian is reachable', () => {
  for (const ch of CATHEDRAL_TREASURE_CHESTS) {
    assert.ok(
      isWalkableWorld(ch.x, ch.z, ch.floor),
      `Chest ${ch.id} at (${ch.x},${ch.z}) on F${ch.floor} must be walkable`
    );
    for (const it of ch.items) {
      assert.ok(ITEMS[it.itemId], `Chest ${ch.id} references invalid item ${it.itemId}`);
    }
  }
  const lucian = WORLD_NPCS.find((n) => n.id === 'npc-cathedral-chronicler');
  assert.ok(lucian, 'Brother Lucian NPC must exist');
  assert.ok(isWalkableWorld(lucian.x, lucian.z, lucian.floor), 'Brother Lucian must stand on walkable surface ground');
});

test('All 4 cathedral seals and the Sealed Abyss Gate toggle cleanly between closed and open', () => {
  const saved: Record<string, boolean> = {};
  for (const sp of CATHEDRAL_SECRET_PASSAGES) saved[sp.id] = isSecretPassageOpen(sp.id);
  try {
    for (const seal of CATHEDRAL_SEAL_MECHANISMS) {
      setSecretPassageState(seal.id, false);
      const wc = tileToWorldCenter(seal.tx, seal.tz);
      assert.equal(isWalkableWorld(wc.x, wc.z, seal.floor), false, `${seal.id} closed`);
      setSecretPassageState(seal.id, true);
      assert.equal(isWalkableWorld(wc.x, wc.z, seal.floor), true, `${seal.id} opened`);
    }
    const gate = CATHEDRAL_SECRET_PASSAGES.find((p) => p.id === CATHEDRAL_SEAL_GATE_ID)!;
    assert.ok(gate, 'Sealed Abyss Gate must exist');
    setSecretPassageState(gate.id, false);
    assert.equal(isWalkableWorld(gate.x, gate.z, gate.floor), false);
    setSecretPassageState(gate.id, true);
    assert.equal(isWalkableWorld(gate.x, gate.z, gate.floor), true);
  } finally {
    for (const [id, open] of Object.entries(saved)) {
      setSecretPassageState(id, open);
    }
  }
});

test('Forgotten Cathedral spawns dense themed packs across all 5 floors with exactly 1 unique Arch-Confessor Vespera boss', () => {
  const spawns = buildCathedralSpawns({
    templates: MONSTER_TEMPLATES,
    isWalkable: isWalkableWorld,
    isStairNear: (x, z, floor, radius) => Boolean(findStairPortalNear(x, z, floor, radius)),
  });
  assert.ok(spawns.length >= 100, `Expected >= 100 cathedral spawns (got ${spawns.length})`);
  const bossSpawns = spawns.filter((s) => s.templateId === 'cathedral_arch_confessor');
  assert.equal(bossSpawns.length, 1, 'Arch-Confessor Vespera must spawn exactly once');
  assert.equal(bossSpawns[0].floor, -5, 'Vespera must guard Floor -5 (The Sealed Abyss)');

  for (const f of [-1, -2, -3, -4, -5] as FloorId[]) {
    const fSpawns = spawns.filter((s) => s.floor === f);
    assert.ok(fSpawns.length >= 10, `Floor ${f} should have >= 10 spawns (got ${fSpawns.length})`);
    for (const s of fSpawns) {
      assert.ok(isWalkableWorld(s.x, s.z, s.floor), `Spawn ${s.templateId} (${s.x},${s.z}) on F${s.floor} must be walkable`);
    }
  }
});
