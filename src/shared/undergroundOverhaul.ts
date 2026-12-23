import type { FloorId, TileKind } from './worldGrid.ts';
import type { MonsterTemplate } from './gameData.ts';
import type { BaseSpawnDef } from './caveDensity.ts';

/**
 * ============================================================================
 * ETERNAL REALMS — Major Underground World Expansion (Additive Only)
 * ============================================================================
 *
 * Connects the isolated underground pockets on Floors -1, -2, and -3 into
 * sweeping, organic, classic-Tibia-style cave networks featuring:
 *   - Sinusoidal winding tunnels & branching exploration loops
 *   - Organic wide caverns with carved rock-pillar islands
 *   - Underground lakes, rivers, flooded ruins & stone causeway bridges
 *   - Abandoned deep mines, crypt galleries & forgotten subterranean temples
 *   - Dangerous dead-end alcoves guarding rare treasure chests
 *   - New vertical stair shafts linking Floors -1 <-> -2 and -2 <-> -3
 *   - Depth-scaled mixed monster packs (no duplicate bosses, no wall spawns)
 *
 * Strictly additive: NEVER deletes, moves, or overwrites existing stairs,
 * secret passage seals, quests, NPCs, or player data.
 */

export interface UndergroundCarveContext {
  setTileOn: (
    floor: FloorId,
    tx: number,
    tz: number,
    kind: TileKind,
    level?: -1 | 0 | 1,
    landmark?: string
  ) => void;
  getTileKindOn: (floor: FloorId, tx: number, tz: number) => TileKind;
  isProtectedTile: (floor: FloorId, tx: number, tz: number) => boolean;
  addStairLink: (opts: {
    id: string;
    upperFloor: FloorId;
    lowerFloor: FloorId;
    tx: number;
    tz: number;
    label: string;
    caveNetwork: string;
    exitOffsetTx?: number;
    exitOffsetTz?: number;
  }) => void;
}

export interface UndergroundChestSeed {
  id: string;
  name: string;
  tx: number;
  tz: number;
  floor: FloorId;
  gold: number;
  items: { itemId: string; qty: number }[];
}

export interface UndergroundEncounterZone {
  id: string;
  floor: FloorId;
  tx: number;
  tz: number;
  radiusTx: number;
  packCount: number;
  templates: readonly string[];
  landmark: string;
}

function deterministicNoise(a: number, b: number, seed = 17): number {
  const n = Math.sin(a * 127.1 + b * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function safeSet(
  ctx: UndergroundCarveContext,
  floor: FloorId,
  tx: number,
  tz: number,
  kind: TileKind,
  landmark: string,
  level: -1 | 0 | 1 = 0,
  preserveExistingFloor = true
) {
  if (ctx.isProtectedTile(floor, tx, tz)) return;
  const cur = ctx.getTileKindOn(floor, tx, tz);
  if (cur === 'stairs') return;
  if (preserveExistingFloor && cur !== 'wall') return;
  ctx.setTileOn(floor, tx, tz, kind, level, landmark);
}

/** Carves a naturally winding, sinusoidal cavern tunnel between two points. */
function carveOrganicTunnel(
  ctx: UndergroundCarveContext,
  floor: FloorId,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  kind: TileKind,
  landmark: string,
  baseRadius = 2.0,
  meander = 3.2,
  seed = 1
) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.max(1, Math.hypot(dx, dz));
  const nx = -dz / len;
  const nz = dx / len;
  const steps = Math.ceil(len * 1.4);

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const fade = Math.sin(t * Math.PI); // 0 at endpoints so links hit targets accurately
    const wave =
      (Math.sin(t * Math.PI * 3 + seed * 1.7) * 0.65 +
        Math.sin(t * Math.PI * 7 + seed * 2.9) * 0.35) *
      meander *
      fade;
    const cx = x1 + dx * t + nx * wave;
    const cz = z1 + dz * t + nz * wave;
    const r =
      baseRadius +
      Math.sin(t * Math.PI * 5 + seed * 1.1) * 0.55 +
      (deterministicNoise(Math.round(cx), Math.round(cz), seed) - 0.5) * 0.45;
    const ir = Math.ceil(r + 1);
    const itx = Math.round(cx);
    const itz = Math.round(cz);
    for (let ox = -ir; ox <= ir; ox++) {
      for (let oz = -ir; oz <= ir; oz++) {
        if (ox * ox + oz * oz <= r * r) {
          safeSet(ctx, floor, itx + ox, itz + oz, kind, landmark, 0, true);
        }
      }
    }
  }
}

/** Carves an irregular organic cavern chamber with optional natural rock pillars. */
function carveOrganicChamber(
  ctx: UndergroundCarveContext,
  floor: FloorId,
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  kind: TileKind,
  landmark: string,
  seed: number,
  pillars: readonly [number, number][] = []
) {
  const mx = Math.ceil(rx + 3);
  const mz = Math.ceil(rz + 3);
  for (let ox = -mx; ox <= mx; ox++) {
    for (let oz = -mz; oz <= mz; oz++) {
      const ang = Math.atan2(oz, ox);
      const lobe =
        1 +
        0.16 * Math.sin(ang * 3 + seed) +
        0.1 * Math.cos(ang * 5 - seed * 1.4) +
        (deterministicNoise(cx + ox, cz + oz, seed) - 0.5) * 0.08;
      const dist = (ox * ox) / (rx * rx) + (oz * oz) / (rz * rz);
      if (dist <= lobe * lobe) {
        safeSet(ctx, floor, cx + ox, cz + oz, kind, landmark, 0, true);
      }
    }
  }
  for (const [px, pz] of pillars) {
    for (let ox = 0; ox <= 1; ox++) {
      for (let oz = 0; oz <= 1; oz++) {
        if (!ctx.isProtectedTile(floor, cx + px + ox, cz + pz + oz)) {
          const cur = ctx.getTileKindOn(floor, cx + px + ox, cz + pz + oz);
          if (cur !== 'stairs') {
            ctx.setTileOn(floor, cx + px + ox, cz + pz + oz, 'wall', 0, landmark);
          }
        }
      }
    }
  }
}

/** Carves an organic underground lake surrounded by walkable shore & stone arch bridge. */
function carveUndergroundLakeWithBridge(
  ctx: UndergroundCarveContext,
  floor: FloorId,
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  shoreKind: TileKind,
  bridgeKind: TileKind,
  landmark: string,
  seed: number,
  horizontalBridge = true
) {
  // Walkable shore cavern around the lake
  carveOrganicChamber(ctx, floor, cx, cz, rx + 5, rz + 5, shoreKind, landmark, seed);
  // Organic water basin inside
  for (let ox = -rx; ox <= rx; ox++) {
    for (let oz = -rz; oz <= rz; oz++) {
      const ang = Math.atan2(oz, ox);
      const lobe =
        1 + 0.18 * Math.sin(ang * 3 + seed * 0.9) + 0.1 * Math.cos(ang * 4 + seed);
      const dist = (ox * ox) / (rx * rx) + (oz * oz) / (rz * rz);
      if (dist <= lobe * lobe * 0.86) {
        if (!ctx.isProtectedTile(floor, cx + ox, cz + oz)) {
          const cur = ctx.getTileKindOn(floor, cx + ox, cz + oz);
          if (cur !== 'stairs') {
            ctx.setTileOn(floor, cx + ox, cz + oz, 'water', -1, landmark);
          }
        }
      }
    }
  }
  // Arched stone causeway bridge + central island platform
  if (horizontalBridge) {
    for (let ox = -rx - 4; ox <= rx + 4; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        if (!ctx.isProtectedTile(floor, cx + ox, cz + oz)) {
          ctx.setTileOn(floor, cx + ox, cz + oz, bridgeKind, 0, landmark);
        }
      }
    }
  } else {
    for (let oz = -rz - 4; oz <= rz + 4; oz++) {
      for (let ox = -1; ox <= 1; ox++) {
        if (!ctx.isProtectedTile(floor, cx + ox, cz + oz)) {
          ctx.setTileOn(floor, cx + ox, cz + oz, bridgeKind, 0, landmark);
        }
      }
    }
  }
  // Central shrine / stepping island
  for (let ox = -3; ox <= 3; ox++) {
    for (let oz = -3; oz <= 3; oz++) {
      if (ox * ox + oz * oz <= 9 && !ctx.isProtectedTile(floor, cx + ox, cz + oz)) {
        ctx.setTileOn(floor, cx + ox, cz + oz, bridgeKind, 0, landmark);
      }
    }
  }
}

/** Dangerous branching dead-end alcove holding a rare chest. */
export const UNDERGROUND_OVERHAUL_CHESTS: readonly UndergroundChestSeed[] = [
  {
    id: 'ug_chest_f1_grotto',
    name: 'Flooded Smuggler Strongbox',
    tx: 84,
    tz: -68,
    floor: -1,
    gold: 2800,
    items: [
      { itemId: 'health_potion', qty: 6 },
      { itemId: 'mana_potion', qty: 6 },
    ],
  },
  {
    id: 'ug_chest_f1_mine',
    name: 'Foreman Ore Coffer',
    tx: 40,
    tz: -102,
    floor: -1,
    gold: 3400,
    items: [
      { itemId: 'sunfire_arrows', qty: 40 },
      { itemId: 'health_potion', qty: 5 },
    ],
  },
  {
    id: 'ug_chest_f2_mirror_island',
    name: 'Sunken Mirror Reliquary',
    tx: 66,
    tz: -140,
    floor: -2,
    gold: 5200,
    items: [
      { itemId: 'platinum_amulet', qty: 1 },
      { itemId: 'mana_potion', qty: 8 },
    ],
  },
  {
    id: 'ug_chest_f2_deep_mine',
    name: 'Lost Prospector Vault',
    tx: -22,
    tz: -100,
    floor: -2,
    gold: 4800,
    items: [
      { itemId: 'adamant_bolts', qty: 40 },
      { itemId: 'health_potion', qty: 8 },
    ],
  },
  {
    id: 'ug_chest_f2_east_crypt',
    name: 'Forgotten Sun Sarcophagus',
    tx: 162,
    tz: -144,
    floor: -2,
    gold: 6400,
    items: [
      { itemId: 'knight_armor', qty: 1 },
      { itemId: 'mana_potion', qty: 8 },
    ],
  },
  {
    id: 'ug_chest_f3_abyss_island',
    name: 'Abyssal Sea Offering',
    tx: 74,
    tz: -136,
    floor: -3,
    gold: 8500,
    items: [
      { itemId: 'dragon_amulet', qty: 1 },
      { itemId: 'health_potion', qty: 10 },
    ],
  },
  {
    id: 'ug_chest_f3_basalt_niche',
    name: 'Obsidian Rift Hoard',
    tx: 34,
    tz: -200,
    floor: -3,
    gold: 9500,
    items: [
      { itemId: 'bright_sword', qty: 1 },
      { itemId: 'mana_potion', qty: 10 },
    ],
  },
  {
    id: 'ug_chest_f3_pharaoh_spur',
    name: 'Buried Vizier Cache',
    tx: 138,
    tz: -234,
    floor: -3,
    gold: 11000,
    items: [
      { itemId: 'boots_of_haste', qty: 1 },
      { itemId: 'health_potion', qty: 10 },
    ],
  },
];

/** Curated underground encounter zones (mixed packs placed organically on walkable tiles). */
export const UNDERGROUND_ENCOUNTER_ZONES: readonly UndergroundEncounterZone[] = [
  // ==================== FLOOR -1 (Upper Caverns & Underways) ====================
  {
    id: 'ug_f1_west_spine_s',
    floor: -1,
    tx: -28,
    tz: -20,
    radiusTx: 8,
    packCount: 5,
    templates: ['rotworm', 'skeleton_warrior', 'crypt_ghoul', 'cave_troll'],
    landmark: 'West Catacomb Spine',
  },
  {
    id: 'ug_f1_west_spine_n',
    floor: -1,
    tx: -28,
    tz: -84,
    radiusTx: 9,
    packCount: 6,
    templates: ['skeleton_warrior', 'crypt_ghoul', 'giant_spider', 'minotaur_guard'],
    landmark: 'Frostpeak Smuggler Pass',
  },
  {
    id: 'ug_f1_west_desert_link',
    floor: -1,
    tx: -36,
    tz: -176,
    radiusTx: 10,
    packCount: 6,
    templates: ['dustshell_scarab', 'crystal_tunnel_beetle', 'sandviper_stalker', 'desert_scarab'],
    landmark: 'Redrock Underpass',
  },
  {
    id: 'ug_f1_central_grotto',
    floor: -1,
    tx: 76,
    tz: -68,
    radiusTx: 10,
    packCount: 6,
    templates: ['swamp_slime', 'marsh_stalker', 'giant_spider', 'orc_warrior', 'cave_troll'],
    landmark: 'Subterranean Spring Grotto',
  },
  {
    id: 'ug_f1_central_mine',
    floor: -1,
    tx: 34,
    tz: -102,
    radiusTx: 9,
    packCount: 6,
    templates: ['goblin_raider', 'soot_pick_goblin_sapper', 'orc_warrior', 'orc_siege_arbalest'],
    landmark: 'Abandoned Iron Mine',
  },
  {
    id: 'ug_f1_east_artery_s',
    floor: -1,
    tx: 136,
    tz: -32,
    radiusTx: 10,
    packCount: 6,
    templates: ['reef_stalker', 'corsair_deckhand', 'minotaur_guard', 'minotaur_archer'],
    landmark: 'Coastal Sea-Cave Artery',
  },
  {
    id: 'ug_f1_east_artery_n',
    floor: -1,
    tx: 158,
    tz: -118,
    radiusTx: 10,
    packCount: 6,
    templates: ['dustshell_scarab', 'crystal_tunnel_beetle', 'sand_scorpion', 'mirage_tomb_looter'],
    landmark: 'Caravan Relic Tunnel',
  },
  {
    id: 'ug_f1_egypt_artery',
    floor: -1,
    tx: 108,
    tz: -222,
    radiusTx: 12,
    packCount: 6,
    templates: ['mummy_stalker', 'lapis_scarab_swarmer', 'khem_tomb_guardian', 'desert_scarab'],
    landmark: 'Sub-Nile Underway',
  },

  // ==================== FLOOR -2 (Mid Depths — Lakes, Mines & Ruined Crypts) ====================
  {
    id: 'ug_f2_mirror_lake_w',
    floor: -2,
    tx: 54,
    tz: -140,
    radiusTx: 10,
    packCount: 7,
    templates: ['sunken_cistern_lurker', 'brine_golem', 'mirror_pool_arcanist', 'vampire_spawn'],
    landmark: 'Subterranean Mirror Lake',
  },
  {
    id: 'ug_f2_mirror_lake_e',
    floor: -2,
    tx: 80,
    tz: -140,
    radiusTx: 10,
    packCount: 7,
    templates: ['sunken_cistern_lurker', 'spectral_knight', 'rune_etched_gargoyle', 'chasm_stalker_scorpion'],
    landmark: 'Subterranean Mirror Lake',
  },
  {
    id: 'ug_f2_deep_mine',
    floor: -2,
    tx: -18,
    tz: -92,
    radiusTx: 10,
    packCount: 7,
    templates: ['ironforge_orc_cleaver', 'orc_shaman', 'cyclops_titan', 'silk_spitter_recluse'],
    landmark: 'Forgotten Dwarven Mine Drift',
  },
  {
    id: 'ug_f2_sunken_river_mid',
    floor: -2,
    tx: 88,
    tz: -58,
    radiusTx: 11,
    packCount: 7,
    templates: ['brine_golem', 'spectral_knight', 'vampire_spawn', 'arcane_sentinel', 'reef_stalker'],
    landmark: 'Sunken River Channel',
  },
  {
    id: 'ug_f2_west_loop',
    floor: -2,
    tx: -28,
    tz: -42,
    radiusTx: 9,
    packCount: 6,
    templates: ['spectral_knight', 'vampire_spawn', 'ossuary_acolyte', 'rune_etched_gargoyle'],
    landmark: 'Cursed Aqueduct Loop',
  },
  {
    id: 'ug_f2_south_marsh_bridge',
    floor: -2,
    tx: 26,
    tz: 18,
    radiusTx: 9,
    packCount: 6,
    templates: ['venom_hydra', 'silk_spitter_recluse', 'ironforge_orc_cleaver', 'labyrinth_horn_lancer'],
    landmark: 'Mossy Chasm Crossing',
  },
  {
    id: 'ug_f2_east_temple_loop',
    floor: -2,
    tx: 156,
    tz: -140,
    radiusTx: 11,
    packCount: 7,
    templates: ['khem_tomb_guardian', 'subterranean_mirage_djinn', 'chasm_stalker_scorpion', 'gilded_scarab_hatcher'],
    landmark: 'Ancient Buried Temple Loop',
  },
  {
    id: 'ug_f2_east_passage',
    floor: -2,
    tx: 148,
    tz: -68,
    radiusTx: 10,
    packCount: 6,
    templates: ['siren_tidecaller', 'corsair_marauder', 'brine_golem', 'arcane_sentinel'],
    landmark: 'Tidal Relic Corridor',
  },
  {
    id: 'ug_f2_north_crypt_ring',
    floor: -2,
    tx: 106,
    tz: -220,
    radiusTx: 12,
    packCount: 7,
    templates: ['khem_tomb_guardian', 'canopic_jar_spirit', 'anubis_guard', 'turquoise_crystal_driller'],
    landmark: 'Grand Crypt Ring',
  },

  // ==================== FLOOR -3 (Deep Abyss & Forgotten Underworld) ====================
  {
    id: 'ug_f3_abyss_sea_w',
    floor: -3,
    tx: 60,
    tz: -136,
    radiusTx: 11,
    packCount: 8,
    templates: ['abyssal_fiend', 'reef_hydra', 'shadow_demon', 'dread_executioner'],
    landmark: 'Subterranean Abyss Sea',
  },
  {
    id: 'ug_f3_abyss_sea_e',
    floor: -3,
    tx: 90,
    tz: -136,
    radiusTx: 11,
    packCount: 8,
    templates: ['abyssal_fiend', 'magma_golem', 'brimstone_pyromancer', 'chitin_broodguard'],
    landmark: 'Subterranean Abyss Sea',
  },
  {
    id: 'ug_f3_south_artery',
    floor: -3,
    tx: 12,
    tz: 12,
    radiusTx: 10,
    packCount: 8,
    templates: ['shadow_demon', 'dread_executioner', 'magma_golem', 'frost_drake'],
    landmark: 'Abyssal Basalt Artery',
  },
  {
    id: 'ug_f3_south_east_rift',
    floor: -3,
    tx: 84,
    tz: 0,
    radiusTx: 10,
    packCount: 7,
    templates: ['reef_hydra', 'abyssal_mermidon', 'brimstone_pyromancer', 'chitin_broodguard'],
    landmark: 'Kraken Basalt Rift',
  },
  {
    id: 'ug_f3_central_spine',
    floor: -3,
    tx: 34,
    tz: -68,
    radiusTx: 11,
    packCount: 8,
    templates: ['shadow_demon', 'magma_golem', 'dread_executioner', 'frost_drake', 'brimstone_pyromancer'],
    landmark: 'Grand Abyss Spine',
  },
  {
    id: 'ug_f3_west_deep_crypt',
    floor: -3,
    tx: -16,
    tz: -162,
    radiusTx: 10,
    packCount: 7,
    templates: ['khem_crypt_wraith', 'cursed_sarcophagus_knight', 'shadow_demon', 'abyssal_fiend'],
    landmark: 'Wraith Obsidian Trench',
  },
  {
    id: 'ug_f3_basalt_alcove',
    floor: -3,
    tx: 34,
    tz: -196,
    radiusTx: 9,
    packCount: 6,
    templates: ['golden_sand_golem', 'hieroglyph_spellguard', 'obsidian_scarab_elite'],
    landmark: 'Obsidian Rift Dead End',
  },
  {
    id: 'ug_f3_pharaoh_loop_w',
    floor: -3,
    tx: 56,
    tz: -228,
    radiusTx: 11,
    packCount: 7,
    templates: ['khem_crypt_wraith', 'cursed_sarcophagus_knight', 'golden_sand_golem', 'obsidian_scarab_elite'],
    landmark: 'Underworld Pharaoh Causeway',
  },
  {
    id: 'ug_f3_pharaoh_loop_e',
    floor: -3,
    tx: 138,
    tz: -228,
    radiusTx: 11,
    packCount: 8,
    templates: ['hieroglyph_spellguard', 'royal_mummy_elite', 'sphinx_guardian_elite', 'golden_sand_golem'],
    landmark: 'Forgotten Underworld Temple',
  },
  {
    id: 'ug_f3_east_bridge',
    floor: -3,
    tx: 168,
    tz: -176,
    radiusTx: 10,
    packCount: 7,
    templates: ['obsidian_scarab_elite', 'cursed_sarcophagus_knight', 'hieroglyph_spellguard', 'abyssal_fiend'],
    landmark: 'Abyssal Tomb Crossing',
  },
];

/**
 * Carves all organic interconnected cave systems, subterranean lakes, rivers,
 * abandoned mines, forgotten temples, dead-end treasure alcoves, and vertical
 * shafts across Floors -1, -2, and -3.
 */
export function applyUndergroundOverhaul(ctx: UndergroundCarveContext): void {
  // =========================================================================
  // FLOOR -1 — Connected Continental Underways & Subterranean Spring Grotto
  // =========================================================================
  // West Catacomb Spine (connects Necropolis -> Frostpeak -> Canyon -> Egypt West)
  carveOrganicTunnel(ctx, -1, -28, -10, -28, -58, 'cobble', 'West Catacomb Spine', 2.4, 3.0, 11);
  carveOrganicTunnel(ctx, -1, -28, -58, -32, -130, 'dirt', 'Frostpeak Smuggler Pass', 2.6, 4.2, 12);
  carveOrganicTunnel(ctx, -1, -32, -130, -36, -220, 'sandstone', 'Redrock Underpass', 2.6, 4.0, 13);

  // Central Rift Gallery & Subterranean Spring Grotto (adds living water to F-1!)
  carveOrganicTunnel(ctx, -1, 24, -14, 54, -56, 'dirt', 'Central Rift Gallery', 2.5, 3.4, 14);
  carveUndergroundLakeWithBridge(
    ctx,
    -1,
    76,
    -68,
    9,
    7,
    'dirt',
    'cobble',
    'Subterranean Spring Grotto',
    15,
    true
  );
  // Dead-end treasure spur off the grotto
  carveOrganicTunnel(ctx, -1, 82, -68, 86, -68, 'cobble', 'Flooded Smuggler Cache', 1.8, 1.0, 16);

  // Abandoned Iron Mine (connects Central Rift to Sunless Aquifer & Obelisk)
  carveOrganicChamber(ctx, -1, 34, -102, 11, 8, 'dirt', 'Abandoned Iron Mine', 17, [[-4, -2], [4, 2]]);
  carveOrganicTunnel(ctx, -1, 54, -56, 36, -98, 'dirt', 'Abandoned Iron Mine', 2.3, 3.5, 18);
  carveOrganicTunnel(ctx, -1, 34, -102, -18, -132, 'dirt', 'Aquifer Mining Drift', 2.3, 3.2, 19);
  carveOrganicTunnel(ctx, -1, 34, -102, 86, -168, 'sandstone', 'Obelisk Mine Link', 2.4, 4.0, 20);
  // Dead-end ore vault spur
  carveOrganicTunnel(ctx, -1, 36, -102, 42, -102, 'cobble', 'Foreman Ore Alcove', 1.6, 0.8, 21);

  // Eastern Coastal Sea-Cave Artery & Relic Tunnel
  carveOrganicTunnel(ctx, -1, 108, -14, 146, -42, 'sandstone', 'Coastal Sea-Cave Artery', 2.6, 3.8, 22);
  carveOrganicTunnel(ctx, -1, 146, -42, 158, -118, 'sandstone', 'Caravan Relic Tunnel', 2.6, 4.4, 23);
  carveOrganicTunnel(ctx, -1, 158, -118, 206, -132, 'sandstone', 'Treasury Smuggler Link', 2.4, 2.8, 24);
  carveOrganicTunnel(ctx, -1, 158, -118, 192, -222, 'sandstone', 'Pyramid Pilgrim Tunnel', 2.6, 4.5, 25);

  // Cross-continental Sub-Nile Underway linking West Egypt -> Sphinx -> Pyramid
  carveOrganicTunnel(ctx, -1, -36, -224, 134, -210, 'sandstone', 'Sub-Nile Underway', 2.6, 4.2, 26);
  carveOrganicTunnel(ctx, -1, 134, -210, 190, -224, 'sandstone', 'Sub-Nile Underway', 2.6, 3.6, 27);

  // Connect Central Grotto north-east into East Artery
  carveOrganicTunnel(ctx, -1, 86, -72, 146, -46, 'dirt', 'Mossy Smuggler Loop', 2.3, 3.5, 28);

  // =========================================================================
  // FLOOR -2 — Mirror Lake, Sunken River, Deep Mine & Ancient Temple Loop
  // =========================================================================
  // Huge organic Subterranean Mirror Lake with stone causeway bridges
  carveUndergroundLakeWithBridge(
    ctx,
    -2,
    66,
    -140,
    18,
    13,
    'dirt',
    'cobble',
    'Subterranean Mirror Lake',
    31,
    true
  );
  // North-south bridge across Mirror Lake too for looping tactics
  for (let oz = -17; oz <= 17; oz++) {
    for (let ox = -1; ox <= 1; ox++) {
      if (!ctx.isProtectedTile(-2, 66 + ox, -140 + oz)) {
        ctx.setTileOn(-2, 66 + ox, -140 + oz, 'cobble', 0, 'Subterranean Mirror Lake');
      }
    }
  }
  // Connect Mirror Lake to Aquifer West, Obelisk East, and Treasury East
  carveOrganicTunnel(ctx, -2, 46, -140, -18, -135, 'dirt', 'Flooded Aquifer Conduit', 2.8, 3.4, 32);
  carveOrganicTunnel(ctx, -2, 84, -144, 96, -166, 'cobble', 'Obelisk Flooded Approach', 2.6, 2.8, 33);
  carveOrganicTunnel(ctx, -2, 84, -138, 156, -140, 'cobble', 'Ancient Buried Temple Loop', 2.8, 3.8, 34);
  carveOrganicChamber(
    ctx,
    -2,
    156,
    -140,
    12,
    10,
    'sandstone',
    'Ancient Buried Temple Loop',
    35,
    [[-5, -4], [4, -4], [-5, 4], [4, 4]]
  );
  // Dead-end eastern temple crypt alcove
  carveOrganicTunnel(ctx, -2, 160, -142, 164, -144, 'cobble', 'Forgotten Sun Niche', 1.8, 0.8, 36);
  carveOrganicTunnel(ctx, -2, 166, -138, 206, -132, 'cobble', 'Treasury Goldway', 2.6, 2.8, 37);

  // Sunken River Channel running south -> north linking Eldoria/Marsh/Mirror Lake
  carveOrganicTunnel(ctx, -2, 88, -8, 88, -96, 'water', 'Sunken River Channel', 1.6, 4.0, 38);
  carveOrganicTunnel(ctx, -2, 88, -8, 88, -96, 'dirt', 'Sunken River Channel', 3.4, 4.0, 38);
  // Stone crossing bridges over Sunken River
  for (const bz of [-28, -56, -84]) {
    for (let bx = 76; bx <= 100; bx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (!ctx.isProtectedTile(-2, bx, bz + dz)) {
          ctx.setTileOn(-2, bx, bz + dz, 'cobble', 0, 'Sunken River Crossing');
        }
      }
    }
  }
  carveOrganicTunnel(ctx, -2, 84, -96, 66, -124, 'dirt', 'Mirror River Outlet', 2.8, 3.0, 39);

  // Forgotten Dwarven Mine Drift (west mid-depth network)
  carveOrganicChamber(
    ctx,
    -2,
    -18,
    -92,
    13,
    10,
    'dirt',
    'Forgotten Dwarven Mine Drift',
    40,
    [[-6, -2], [2, 3], [5, -4]]
  );
  carveOrganicTunnel(ctx, -2, -18, -92, -22, -102, 'cobble', 'Lost Prospector Dead End', 1.8, 0.7, 41);
  carveOrganicTunnel(ctx, -2, -28, -14, -26, -86, 'dirt', 'Cursed Aqueduct Loop', 2.5, 3.6, 42);
  carveOrganicTunnel(ctx, -2, -18, -92, -26, -132, 'dirt', 'Mine-to-Cistern Drift', 2.5, 3.2, 43);
  carveOrganicTunnel(ctx, -2, -26, -132, -32, -220, 'cobble', 'Osiris Deep Tunnel', 2.6, 3.8, 44);

  // South Marsh / Basalt Loop linking Eldoria South -> East Solis
  carveOrganicTunnel(ctx, -2, -24, 18, 86, 18, 'dirt', 'Mossy Chasm Crossing', 2.6, 3.5, 45);
  carveOrganicTunnel(ctx, -2, 86, 18, 138, 0, 'cobble', 'Coastal Mid-Depth Loop', 2.6, 3.4, 46);
  carveOrganicTunnel(ctx, -2, 138, 0, 152, -132, 'cobble', 'Tidal Relic Corridor', 2.7, 4.5, 47);

  // Grand Northern Crypt Ring connecting Osiris -> Obelisk -> Sphinx -> Pyramid
  carveOrganicTunnel(ctx, -2, -30, -226, 98, -214, 'cobble', 'Grand Crypt Ring', 2.8, 3.6, 48);
  carveOrganicTunnel(ctx, -2, 98, -214, 192, -228, 'cobble', 'Grand Crypt Ring', 2.8, 3.6, 49);
  carveOrganicTunnel(ctx, -2, 102, -172, 102, -214, 'cobble', 'Obelisk North Shaft', 2.6, 2.5, 50);

  // =========================================================================
  // FLOOR -3 — Deep Abyss Mega-Dungeon (Doubles Walkable Footprint!)
  // =========================================================================
  // Massive Subterranean Abyss Sea with Obsidian Bridges & Central Shrine
  carveUndergroundLakeWithBridge(
    ctx,
    -3,
    74,
    -136,
    22,
    16,
    'basalt',
    'cobble',
    'Subterranean Abyss Sea',
    61,
    true
  );
  for (let oz = -21; oz <= 21; oz++) {
    for (let ox = -1; ox <= 1; ox++) {
      if (!ctx.isProtectedTile(-3, 74 + ox, -136 + oz)) {
        ctx.setTileOn(-3, 74 + ox, -136 + oz, 'cobble', 0, 'Subterranean Abyss Sea');
      }
    }
  }

  // Grand North-South Abyss Spine linking Southern Sanctums -> Abyss Sea -> Pharaoh Underworld
  carveOrganicTunnel(ctx, -3, 12, 26, 34, -44, 'basalt', 'Abyssal Basalt Artery', 3.0, 4.2, 62);
  carveOrganicChamber(
    ctx,
    -3,
    34,
    -68,
    14,
    11,
    'basalt',
    'Grand Abyss Spine',
    63,
    [[-6, -3], [5, -3], [0, 4]]
  );
  carveOrganicTunnel(ctx, -3, 34, -44, 34, -68, 'basalt', 'Grand Abyss Spine', 3.0, 2.8, 64);
  carveOrganicTunnel(ctx, -3, 34, -76, 56, -132, 'basalt', 'Abyss Sea Descent', 3.0, 3.8, 65);

  // Connect all southern F-3 sanctums into one sweeping loop!
  carveOrganicTunnel(ctx, -3, -44, 28, 12, 26, 'basalt', 'Abyssal Basalt Artery', 2.8, 3.5, 66);
  carveOrganicTunnel(ctx, -3, 12, 26, 86, 20, 'basalt', 'Kraken Basalt Rift', 2.8, 3.8, 67);
  carveOrganicTunnel(ctx, -3, 86, 20, 122, -46, 'basalt', 'Kraken Basalt Rift', 2.8, 4.0, 68);
  carveOrganicTunnel(ctx, -3, 122, -46, 94, -128, 'basalt', 'Deep East Trench', 2.8, 4.2, 69);

  // Connect Abyss Sea to Obelisk High Sanctum, Treasury Sanctum & West Osiris Trench
  carveOrganicTunnel(ctx, -3, 84, -150, 96, -168, 'basalt', 'Obelisk Deep Causeway', 2.8, 2.6, 70);
  carveOrganicTunnel(ctx, -3, 96, -134, 206, -132, 'basalt', 'Treasury Deep Causeway', 3.0, 3.6, 71);
  carveOrganicTunnel(ctx, -3, 52, -136, -16, -164, 'basalt', 'Wraith Obsidian Trench', 2.8, 4.0, 72);
  carveOrganicTunnel(ctx, -3, -16, -164, -30, -228, 'basalt', 'Osiris Deep Descent', 2.8, 3.5, 73);

  // Dangerous dead-end Obsidian Rift Treasure Alcove (north of central spine)
  carveOrganicChamber(ctx, -3, 34, -196, 8, 7, 'basalt', 'Obsidian Rift Dead End', 74);
  carveOrganicTunnel(ctx, -3, 52, -148, 34, -196, 'basalt', 'Obsidian Rift Dead End', 2.2, 3.0, 75);

  // Forgotten Underworld Pharaoh Loop connecting Osiris -> Pharaoh -> Treasury
  carveOrganicTunnel(ctx, -3, -24, -228, 138, -228, 'cobble', 'Underworld Pharaoh Causeway', 3.0, 4.0, 76);
  carveOrganicChamber(
    ctx,
    -3,
    138,
    -228,
    14,
    11,
    'sandstone',
    'Forgotten Underworld Temple',
    77,
    [[-6, -4], [5, -4], [-6, 4], [5, 4]]
  );
  carveOrganicTunnel(ctx, -3, 148, -228, 192, -234, 'cobble', 'Pharaoh West Gate', 3.0, 2.8, 78);
  carveOrganicTunnel(ctx, -3, 144, -218, 186, -142, 'basalt', 'Abyssal Tomb Crossing', 2.8, 4.2, 79);

  // =========================================================================
  // NEW VERTICAL CONNECTIONS (Floors -1 <-> -2 and -2 <-> -3)
  // =========================================================================
  const stairLinks: Parameters<UndergroundCarveContext['addStairLink']>[0][] = [
    // F-1 <-> F-2
    { id: 'ug_shaft_f1f2_west', upperFloor: -1, lowerFloor: -2, tx: -28, tz: -62, label: 'West Catacomb Shaft', caveNetwork: 'West Catacomb Spine', exitOffsetTx: 1 },
    { id: 'ug_shaft_f1f2_grotto', upperFloor: -1, lowerFloor: -2, tx: 76, tz: -60, label: 'Spring Grotto Descent', caveNetwork: 'Subterranean Spring Grotto', exitOffsetTz: 1 },
    { id: 'ug_shaft_f1f2_mine', upperFloor: -1, lowerFloor: -2, tx: 30, tz: -102, label: 'Deep Mine Shaft', caveNetwork: 'Abandoned Iron Mine', exitOffsetTx: -1 },
    { id: 'ug_shaft_f1f2_east', upperFloor: -1, lowerFloor: -2, tx: 152, tz: -66, label: 'Relic Tunnel Descent', caveNetwork: 'Caravan Relic Tunnel', exitOffsetTx: 1 },
    { id: 'ug_shaft_f1f2_egypt', upperFloor: -1, lowerFloor: -2, tx: 108, tz: -214, label: 'Sub-Nile Crypt Shaft', caveNetwork: 'Sub-Nile Underway', exitOffsetTz: 1 },
    // F-2 <-> F-3 (more than doubles F-3 vertical entry/escape routes!)
    { id: 'ug_shaft_f2f3_mirror_n', upperFloor: -2, lowerFloor: -3, tx: 66, tz: -140, label: 'Abyss Sea Descent', caveNetwork: 'Subterranean Abyss Sea', exitOffsetTx: 1 },
    { id: 'ug_shaft_f2f3_mine', upperFloor: -2, lowerFloor: -3, tx: -18, tz: -86, label: 'Dwarven Chasm Shaft', caveNetwork: 'Forgotten Dwarven Mine Drift', exitOffsetTx: 1 },
    { id: 'ug_shaft_f2f3_river', upperFloor: -2, lowerFloor: -3, tx: 88, tz: -56, label: 'Sunken River Pit', caveNetwork: 'Sunken River Crossing', exitOffsetTx: -1 },
    { id: 'ug_shaft_f2f3_south', upperFloor: -2, lowerFloor: -3, tx: 12, tz: 18, label: 'Basalt Artery Stairs', caveNetwork: 'Abyssal Basalt Artery', exitOffsetTx: 1 },
    { id: 'ug_shaft_f2f3_east_t', upperFloor: -2, lowerFloor: -3, tx: 156, tz: -136, label: 'Buried Temple Vault Stairs', caveNetwork: 'Ancient Buried Temple Loop', exitOffsetTx: 1 },
    { id: 'ug_shaft_f2f3_west_o', upperFloor: -2, lowerFloor: -3, tx: -26, tz: -164, label: 'Wraith Trench Stairs', caveNetwork: 'Wraith Obsidian Trench', exitOffsetTx: 1 },
    { id: 'ug_shaft_f2f3_pharaoh', upperFloor: -2, lowerFloor: -3, tx: 138, tz: -222, label: 'Underworld Temple Descent', caveNetwork: 'Forgotten Underworld Temple', exitOffsetTz: -1 },
  ];

  for (const s of stairLinks) {
    // Ensure a clean small landing pad exists on BOTH floors before linking
    safeSet(ctx, s.upperFloor, s.tx, s.tz, 'cobble', s.caveNetwork, 0, false);
    safeSet(ctx, s.lowerFloor, s.tx, s.tz, 'cobble', s.caveNetwork, 0, false);
    const ox = s.exitOffsetTx ?? 0;
    const oz = s.exitOffsetTz ?? 0;
    safeSet(ctx, s.lowerFloor, s.tx + ox, s.tz + oz, 'cobble', s.caveNetwork, 0, false);
    safeSet(ctx, s.upperFloor, s.tx - ox, s.tz - oz, 'cobble', s.caveNetwork, 0, false);
    ctx.addStairLink(s);
  }

  // Guarantee walkable cobble pedestals under every new dead-end treasure chest
  for (const ch of UNDERGROUND_OVERHAUL_CHESTS) {
    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        if (!ctx.isProtectedTile(ch.floor, ch.tx + ox, ch.tz + oz)) {
          const cur = ctx.getTileKindOn(ch.floor, ch.tx + ox, ch.tz + oz);
          if (cur !== 'stairs') {
            ctx.setTileOn(ch.floor, ch.tx + ox, ch.tz + oz, 'cobble', 0, ch.name);
          }
        }
      }
    }
  }
}

/**
 * Generates deterministic, walkable, depth-scaled mixed monster packs across
 * all newly carved underground tunnels, lakes, mines, ruins, and deep sanctums.
 * Pure helper — never modifies existing spawns or duplicates unique bosses.
 */
export function buildUndergroundOverhaulSpawns(
  existingSpawns: readonly BaseSpawnDef[],
  templates: Record<string, MonsterTemplate>,
  isWalkableWorld: (x: number, z: number, floor: FloorId) => boolean,
  getTileKindAtWorld: (x: number, z: number, floor: FloorId) => TileKind,
  isInSafeZone: (x: number, z: number, floor: FloorId) => boolean
): BaseSpawnDef[] {
  const occupiedByFloor = new Map<FloorId, { x: number; z: number }[]>();
  const register = (floor: FloorId, x: number, z: number) => {
    let arr = occupiedByFloor.get(floor);
    if (!arr) {
      arr = [];
      occupiedByFloor.set(floor, arr);
    }
    arr.push({ x, z });
  };
  const isClear = (floor: FloorId, x: number, z: number, minDistSq = 6.76): boolean => {
    const arr = occupiedByFloor.get(floor);
    if (!arr) return true;
    for (let i = 0; i < arr.length; i++) {
      const dx = arr[i].x - x;
      const dz = arr[i].z - z;
      if (dx * dx + dz * dz < minDistSq) return false;
    }
    return true;
  };

  for (const sp of existingSpawns) {
    register((sp.floor ?? 0) as FloorId, sp.x, sp.z);
  }

  const out: BaseSpawnDef[] = [];
  for (let zi = 0; zi < UNDERGROUND_ENCOUNTER_ZONES.length; zi++) {
    const zone = UNDERGROUND_ENCOUNTER_ZONES[zi];
    const validTemplates = zone.templates.filter((tid) => {
      const tpl = templates[tid];
      return Boolean(tpl && !tpl.isBoss);
    });
    if (validTemplates.length === 0) continue;

    let placed = 0;
    const maxAttempts = zone.packCount * 22;
    for (let attempt = 0; attempt < maxAttempts && placed < zone.packCount; attempt++) {
      const angle = deterministicNoise(zi + 1, attempt + 1, 91) * Math.PI * 2;
      const dist = Math.sqrt(deterministicNoise(attempt + 3, zi + 7, 137)) * zone.radiusTx;
      const tx = Math.round(zone.tx + Math.cos(angle) * dist);
      const tz = Math.round(zone.tz + Math.sin(angle) * dist);
      const wx = tx * 2 + 1;
      const wz = tz * 2 + 1;
      if (!isWalkableWorld(wx, wz, zone.floor)) continue;
      if (getTileKindAtWorld(wx, wz, zone.floor) === 'stairs') continue;
      if (isInSafeZone(wx, wz, zone.floor)) continue;
      if (!isClear(zone.floor, wx, wz)) continue;

      const templateId = validTemplates[(zi + placed) % validTemplates.length];
      out.push({
        templateId,
        x: wx,
        z: wz,
        floor: zone.floor,
      });
      register(zone.floor, wx, wz);
      placed++;
    }
  }

  return out;
}
