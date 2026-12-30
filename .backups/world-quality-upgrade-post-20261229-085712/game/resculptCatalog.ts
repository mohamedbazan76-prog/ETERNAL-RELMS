import type { MonsterResculptSpec } from './resculptGeo';

/**
 * Full 98-monster geometry re-sculpt catalog organized into 10 batches (weakest silhouettes first,
 * starting with Glacial Rimefang / frost_wolf). Combined with the 6 prior hero re-sculpts
 * (rat, rotworm, skeleton_warrior, ice_golem, sand_crab, shadow_demon), all 104 monsters have
 * dedicated sculpted 3D geometry in Realistic mode while Classic mode stays 100% untouched.
 */
export const RESCULPT_BATCHES: MonsterResculptSpec[] = [
  // ============================================================================
  // BATCH 1 (10) — Wolves, Jackal, Hyena, Hellhound, Slime, Giants, Goblin
  // ============================================================================
  { id: 'frost_wolf', batch: 1, archetype: 'canine', primary: 0xcbe4f5, secondary: 0x5c94bd, belly: 0xf1f8fe, accent: 0x38bdf8, eye: 0x7dd3fc, roughness: 0.58, scaleX: 1.08, scaleY: 1.05, scaleZ: 1.06, backSpikes: true, tailStyle: 'bushy', emissiveVeins: true },
  { id: 'forest_wolf', batch: 1, archetype: 'canine', primary: 0x5a4c3e, secondary: 0x352c24, belly: 0xa89b8a, accent: 0xd97706, eye: 0xfbbf24, scaleX: 1.0, scaleY: 1.0, scaleZ: 1.0, tailStyle: 'bushy' },
  { id: 'shadow_wolf', batch: 1, archetype: 'canine', primary: 0x1e192a, secondary: 0x36244f, belly: 0x120f1a, accent: 0xa855f7, eye: 0xd8b4fe, roughness: 0.48, scaleX: 1.06, scaleY: 1.04, scaleZ: 1.1, backSpikes: true, tailStyle: 'bushy', emissiveVeins: true },
  { id: 'desert_jackal', batch: 1, archetype: 'canine', primary: 0xaa8048, secondary: 0x6e4b22, belly: 0xe3ca99, accent: 0xf59e0b, eye: 0xfde047, scaleX: 0.9, scaleY: 1.06, scaleZ: 1.04, tailStyle: 'whip' },
  { id: 'sunback_hyena', batch: 1, archetype: 'canine', primary: 0x9b7242, secondary: 0x452f1b, belly: 0xcfb084, accent: 0xea580c, eye: 0xfef08a, scaleX: 1.04, scaleY: 1.08, scaleZ: 0.98, backSpikes: true, tailStyle: 'bushy' },
  { id: 'abyssal_fiend', batch: 1, archetype: 'canine', primary: 0x261515, secondary: 0x521614, belly: 0x7c2d12, accent: 0xff5a1f, eye: 0xfbbf24, roughness: 0.44, scaleX: 1.16, scaleY: 1.12, scaleZ: 1.1, backSpikes: true, tailStyle: 'whip', emissiveVeins: true, isBoss: true },
  { id: 'swamp_slime', batch: 1, archetype: 'slime', primary: 0x22c55e, secondary: 0x0f3b24, accent: 0x86efac, eye: 0xfef9c3, scaleX: 1.08, scaleY: 0.96 },
  { id: 'cyclops_titan', batch: 1, archetype: 'brute', primary: 0x7a6554, secondary: 0x3b2c22, armor: 0x4a4e57, accent: 0xf59e0b, eye: 0xfbbf24, scaleX: 1.24, scaleY: 1.24, scaleZ: 1.18, weapon: 'greatclub', headgear: 'cyclops' },
  { id: 'cave_troll', batch: 1, archetype: 'brute', primary: 0x4d6044, secondary: 0x334029, armor: 0x57534e, accent: 0x84cc16, eye: 0xfde047, scaleX: 1.12, scaleY: 1.08, scaleZ: 1.1, weapon: 'greatclub', headgear: 'none', backSpikes: true },
  { id: 'goblin_raider', batch: 1, archetype: 'brute', primary: 0x4b7734, secondary: 0x4a311c, armor: 0x5c6370, accent: 0xd97706, eye: 0xfacc15, scaleX: 0.78, scaleY: 0.74, scaleZ: 0.8, weapon: 'scimitar', shield: true, headgear: 'none' },

  // ============================================================================
  // BATCH 2 (10) — Spiders, Scorpions & Scarabs
  // ============================================================================
  { id: 'giant_spider', batch: 2, archetype: 'arachnid', primary: 0x2d1f2d, secondary: 0x1a131c, accent: 0x4ade80, eye: 0xef4444, scaleX: 1.08, scaleY: 1.0, scaleZ: 1.06 },
  { id: 'silk_spitter_recluse', batch: 2, archetype: 'arachnid', primary: 0x4f3e59, secondary: 0x261d2b, accent: 0xe2e8f0, eye: 0xc084fc, scaleX: 0.96, scaleY: 0.95, scaleZ: 1.0 },
  { id: 'chitin_broodguard', batch: 2, archetype: 'arachnid', primary: 0x3d241c, secondary: 0x1f110c, accent: 0xf97316, eye: 0xfbbf24, roughness: 0.28, metalness: 0.34, scaleX: 1.18, scaleY: 1.06, scaleZ: 1.12 },
  { id: 'broodmother_vileweb', batch: 2, archetype: 'arachnid', primary: 0x271033, secondary: 0x13081a, accent: 0x4ade80, eye: 0xa3e635, scaleX: 1.38, scaleY: 1.24, scaleZ: 1.34, isBoss: true },
  { id: 'sand_scorpion', batch: 2, archetype: 'arachnid', primary: 0xa14924, secondary: 0x5c240e, accent: 0xf59e0b, eye: 0xfef08a, scaleX: 1.02, scaleY: 0.98, scaleZ: 1.06 },
  { id: 'scorpion_carapace_ravager', batch: 2, archetype: 'arachnid', primary: 0x61261a, secondary: 0x2b100b, accent: 0xef4444, eye: 0xfca5a5, roughness: 0.28, metalness: 0.32, scaleX: 1.16, scaleY: 1.12, scaleZ: 1.16 },
  { id: 'chasm_stalker_scorpion', batch: 2, archetype: 'arachnid', primary: 0x1c2533, secondary: 0x0f1520, accent: 0x38bdf8, eye: 0x7dd3fc, roughness: 0.3, metalness: 0.38, scaleX: 1.12, scaleY: 1.06, scaleZ: 1.12 },
  { id: 'desert_scarab', batch: 2, archetype: 'arachnid', primary: 0x0e4f7a, secondary: 0x14334d, accent: 0xf59e0b, eye: 0xfde047, roughness: 0.22, metalness: 0.56, scaleX: 1.0, scaleY: 0.94, scaleZ: 1.04 },
  { id: 'dustshell_scarab', batch: 2, archetype: 'arachnid', primary: 0x9c7f52, secondary: 0x5e4a2b, accent: 0xeab308, eye: 0xfef08a, roughness: 0.38, metalness: 0.26, scaleX: 0.94, scaleY: 0.9, scaleZ: 0.98 },
  { id: 'obsidian_scarab_elite', batch: 2, archetype: 'arachnid', primary: 0x18181f, secondary: 0x323242, accent: 0xf59e0b, eye: 0xfb923c, roughness: 0.18, metalness: 0.72, scaleX: 1.24, scaleY: 1.12, scaleZ: 1.2, isBoss: true },

  // ============================================================================
  // BATCH 3 (10) — Beetles, Vipers, Crocs, Stalkers & Kraken
  // ============================================================================
  { id: 'gilded_scarab_hatcher', batch: 3, archetype: 'arachnid', primary: 0xc28a24, secondary: 0x5c3e0d, accent: 0x38bdf8, eye: 0x7dd3fc, roughness: 0.2, metalness: 0.78, scaleX: 1.14, scaleY: 1.06, scaleZ: 1.12 },
  { id: 'crystal_tunnel_beetle', batch: 3, archetype: 'arachnid', primary: 0x1e3a5f, secondary: 0x0e7490, accent: 0x67e8f9, eye: 0xcffafe, roughness: 0.16, metalness: 0.62, scaleX: 1.08, scaleY: 1.02, scaleZ: 1.08 },
  { id: 'sandviper_stalker', batch: 3, archetype: 'reptile', primary: 0xa6834c, secondary: 0x523c1b, accent: 0x84cc16, eye: 0xfacc15, roughness: 0.36, scaleX: 0.92, scaleY: 1.06, scaleZ: 1.12 },
  { id: 'delta_croc_snapper', batch: 3, archetype: 'reptile', primary: 0x3b593a, secondary: 0x6d7a52, accent: 0xd97706, eye: 0xfde047, roughness: 0.44, scaleX: 1.12, scaleY: 0.92, scaleZ: 1.22 },
  { id: 'marsh_stalker', batch: 3, archetype: 'reptile', primary: 0x2d5a43, secondary: 0x1a3829, accent: 0x4ade80, eye: 0xfef08a, scaleX: 0.98, scaleY: 0.96, scaleZ: 1.08 },
  { id: 'reef_stalker', batch: 3, archetype: 'reptile', primary: 0x1d6f7a, secondary: 0x0f3b47, accent: 0xf472b6, eye: 0x67e8f9, roughness: 0.28, scaleX: 1.0, scaleY: 0.96, scaleZ: 1.08 },
  { id: 'nile_reed_stalker', batch: 3, archetype: 'reptile', primary: 0x4c6e3b, secondary: 0x2e4522, accent: 0xfacc15, eye: 0xfde047, scaleX: 0.96, scaleY: 0.94, scaleZ: 1.1 },
  { id: 'sunken_cistern_lurker', batch: 3, archetype: 'reptile', primary: 0x1f4742, secondary: 0x132b28, accent: 0x2dd4bf, eye: 0x99f6e4, roughness: 0.24, scaleX: 1.06, scaleY: 0.98, scaleZ: 1.14 },
  { id: 'sobek_warden_boss', batch: 3, archetype: 'reptile', primary: 0x2f5233, secondary: 0xb45309, accent: 0xfacc15, eye: 0xfde047, roughness: 0.34, metalness: 0.22, scaleX: 1.34, scaleY: 1.22, scaleZ: 1.36, isBoss: true },
  { id: 'charybdis_kraken', batch: 3, archetype: 'kraken', primary: 0x1b3a54, secondary: 0x3b6e8c, accent: 0x22d3ee, eye: 0xfef08a, roughness: 0.26, scaleX: 1.32, scaleY: 1.34, scaleZ: 1.32, isBoss: true },

  // ============================================================================
  // BATCH 4 (10) — Dragons, Drakes, Hydras, Gargoyle, Vulture, Imp & Sphinx
  // ============================================================================
  { id: 'dragon_hatchling', batch: 4, archetype: 'dragon', primary: 0x7f1d1d, secondary: 0x451212, accent: 0xf97316, eye: 0xfde047, scaleX: 0.88, scaleY: 0.88, scaleZ: 0.92, wings: 'bat' },
  { id: 'cinder_scale_drake', batch: 4, archetype: 'dragon', primary: 0x3b1f1c, secondary: 0x7c2d12, accent: 0xff6b1a, eye: 0xfbbf24, roughness: 0.34, metalness: 0.24, scaleX: 1.08, scaleY: 1.06, scaleZ: 1.1, wings: 'ember' },
  { id: 'frost_drake', batch: 4, archetype: 'dragon', primary: 0x1e4f73, secondary: 0x93c5fd, accent: 0x38bdf8, eye: 0xe0f2fe, roughness: 0.22, metalness: 0.3, scaleX: 1.12, scaleY: 1.08, scaleZ: 1.14, wings: 'ice' },
  { id: 'elder_wyrm', batch: 4, archetype: 'dragon', primary: 0x5c1414, secondary: 0x2e0b0b, accent: 0xf97316, eye: 0xfef08a, roughness: 0.34, metalness: 0.28, scaleX: 1.34, scaleY: 1.28, scaleZ: 1.36, wings: 'ember', isBoss: true },
  { id: 'venom_hydra', batch: 4, archetype: 'dragon', primary: 0x1f5c3a, secondary: 0x123823, accent: 0x4ade80, eye: 0xfde047, heads: 3, scaleX: 1.16, scaleY: 1.14, scaleZ: 1.18, wings: 'none', isBoss: true },
  { id: 'reef_hydra', batch: 4, archetype: 'dragon', primary: 0x0e5e6f, secondary: 0x1b3c59, accent: 0x2dd4bf, eye: 0x99f6e4, heads: 3, scaleX: 1.18, scaleY: 1.16, scaleZ: 1.2, wings: 'none', isBoss: true },
  { id: 'rune_etched_gargoyle', batch: 4, archetype: 'dragon', primary: 0x52525b, secondary: 0x27272a, accent: 0x38bdf8, eye: 0x7dd3fc, roughness: 0.68, metalness: 0.22, scaleX: 1.02, scaleY: 1.06, scaleZ: 0.96, wings: 'bat' },
  { id: 'sunfire_vulture', batch: 4, archetype: 'bird', primary: 0x6b3a1f, secondary: 0xd97706, accent: 0xf59e0b, eye: 0xfef08a, scaleX: 0.98, scaleY: 1.0, scaleZ: 0.96, wings: 'feather' },
  { id: 'fire_imp', batch: 4, archetype: 'dragon', primary: 0x991b1b, secondary: 0x450a0a, accent: 0xfb923c, eye: 0xfef08a, scaleX: 0.7, scaleY: 0.74, scaleZ: 0.72, wings: 'ember' },
  { id: 'sphinx_guardian_elite', batch: 4, archetype: 'canine', primary: 0xc29b59, secondary: 0x854d0e, belly: 0xe6cfa1, accent: 0x38bdf8, eye: 0xfde047, roughness: 0.42, metalness: 0.28, scaleX: 1.26, scaleY: 1.22, scaleZ: 1.28, headgear: 'nemes', wings: 'feather', isBoss: true },

  // ============================================================================
  // BATCH 5 (10) — Golems, Sentinels, Constructs & Sovereign Bosses
  // ============================================================================
  { id: 'magma_golem', batch: 5, archetype: 'golem', primary: 0x261d1d, secondary: 0x4a1d14, accent: 0xff5e14, eye: 0xfde047, roughness: 0.58, metalness: 0.22, scaleX: 1.18, scaleY: 1.16, scaleZ: 1.14, weapon: 'hammer' },
  { id: 'brine_golem', batch: 5, archetype: 'golem', primary: 0x255b5e, secondary: 0x16383b, accent: 0xf472b6, eye: 0x67e8f9, roughness: 0.46, metalness: 0.24, scaleX: 1.2, scaleY: 1.18, scaleZ: 1.16, weapon: 'greatclub' },
  { id: 'redrock_golem', batch: 5, archetype: 'golem', primary: 0x8c442c, secondary: 0x542617, accent: 0xf59e0b, eye: 0xfef08a, roughness: 0.78, metalness: 0.08, scaleX: 1.16, scaleY: 1.14, scaleZ: 1.12, weapon: 'greatclub' },
  { id: 'arcane_sentinel', batch: 5, archetype: 'golem', primary: 0x3730a3, secondary: 0x1e1b4b, accent: 0x38bdf8, eye: 0x7dd3fc, roughness: 0.28, metalness: 0.68, scaleX: 1.08, scaleY: 1.12, scaleZ: 1.06, weapon: 'spear', headgear: 'crown' },
  { id: 'frostpeak_king', batch: 5, archetype: 'golem', primary: 0x8bc9eb, secondary: 0x1e4f73, accent: 0x38bdf8, eye: 0xe0f2fe, roughness: 0.2, metalness: 0.42, scaleX: 1.32, scaleY: 1.34, scaleZ: 1.26, weapon: 'greatsword', headgear: 'ice_crown', isBoss: true },
  { id: 'pyre_lord_ignaroth', batch: 5, archetype: 'golem', primary: 0x2c1010, secondary: 0x7c2d12, accent: 0xff6b1a, eye: 0xfef08a, roughness: 0.36, metalness: 0.46, scaleX: 1.34, scaleY: 1.36, scaleZ: 1.28, weapon: 'greatsword', headgear: 'crown', isBoss: true },
  { id: 'khepri_tar_crusher', batch: 5, archetype: 'golem', primary: 0x241d19, secondary: 0x5c3e1c, accent: 0xf59e0b, eye: 0xfbbf24, roughness: 0.32, metalness: 0.38, scaleX: 1.22, scaleY: 1.14, scaleZ: 1.18, weapon: 'greatclub', isBoss: true },
  { id: 'vault_crossbow_construct', batch: 5, archetype: 'golem', primary: 0xb08230, secondary: 0x45351a, accent: 0x38bdf8, eye: 0x7dd3fc, roughness: 0.28, metalness: 0.78, scaleX: 1.06, scaleY: 1.04, scaleZ: 1.06, weapon: 'crossbow' },
  { id: 'dread_lord_valthor', batch: 5, archetype: 'golem', primary: 0x1f1c2e, secondary: 0x4c1d95, accent: 0xef4444, eye: 0xfca5a5, roughness: 0.28, metalness: 0.76, scaleX: 1.28, scaleY: 1.32, scaleZ: 1.22, weapon: 'greatsword', headgear: 'crown', isBoss: true },
  { id: 'scales_bearer_judge', batch: 5, archetype: 'golem', primary: 0x3c3426, secondary: 0xc29332, accent: 0xfde047, eye: 0x7dd3fc, roughness: 0.28, metalness: 0.72, scaleX: 1.24, scaleY: 1.26, scaleZ: 1.2, weapon: 'scales', headgear: 'crown', isBoss: true },

  // ============================================================================
  // BATCH 6 (10) — Orcs, Trolls & Goblins
  // ============================================================================
  { id: 'orc_warrior', batch: 6, archetype: 'brute', primary: 0x3f6e33, secondary: 0x3b2a1d, armor: 0x525866, accent: 0xef4444, eye: 0xfde047, scaleX: 1.04, scaleY: 1.02, scaleZ: 1.0, weapon: 'axe', shield: true, headgear: 'helm' },
  { id: 'orc_shaman', batch: 6, archetype: 'brute', primary: 0x355e2d, secondary: 0x4a1d1d, armor: 0x574838, accent: 0xf97316, eye: 0xfbbf24, scaleX: 0.96, scaleY: 1.0, scaleZ: 0.96, weapon: 'staff', headgear: 'horns' },
  { id: 'orc_warlord', batch: 6, archetype: 'brute', primary: 0x2e5427, secondary: 0x2b1d15, armor: 0x2e3440, accent: 0xef4444, eye: 0xfca5a5, scaleX: 1.2, scaleY: 1.18, scaleZ: 1.16, weapon: 'axe', headgear: 'crown', backSpikes: true, isBoss: true },
  { id: 'orc_siege_arbalest', batch: 6, archetype: 'brute', primary: 0x456b38, secondary: 0x402f1f, armor: 0x5b626e, accent: 0xf59e0b, eye: 0xfde047, scaleX: 1.0, scaleY: 0.98, scaleZ: 0.98, weapon: 'crossbow', headgear: 'helm' },
  { id: 'ironforge_orc_cleaver', batch: 6, archetype: 'brute', primary: 0x3a5430, secondary: 0x2c2420, armor: 0x3f434a, accent: 0xf97316, eye: 0xfb923c, scaleX: 1.1, scaleY: 1.06, scaleZ: 1.08, weapon: 'cleaver', headgear: 'helm' },
  { id: 'aether_orc_warlord', batch: 6, archetype: 'brute', primary: 0x2b453b, secondary: 0x1e293b, armor: 0x334155, accent: 0x38bdf8, eye: 0x7dd3fc, armorMetalness: 0.88, scaleX: 1.24, scaleY: 1.22, scaleZ: 1.18, weapon: 'greatsword', headgear: 'crown', isBoss: true },
  { id: 'ironjaw_champion', batch: 6, archetype: 'brute', primary: 0x406134, secondary: 0x38281c, armor: 0x475569, accent: 0xd97706, eye: 0xfef08a, scaleX: 1.18, scaleY: 1.16, scaleZ: 1.14, weapon: 'hammer', headgear: 'horns', isBoss: true },
  { id: 'troll_chieftain', batch: 6, archetype: 'brute', primary: 0x3f5438, secondary: 0x2f3b26, armor: 0x57534e, accent: 0x4ade80, eye: 0xfde047, scaleX: 1.24, scaleY: 1.2, scaleZ: 1.18, weapon: 'greatclub', headgear: 'horns', backSpikes: true, isBoss: true },
  { id: 'goblin_shaman', batch: 6, archetype: 'brute', primary: 0x4e7a37, secondary: 0x3b2a4a, armor: 0x6b4c35, accent: 0xc084fc, eye: 0xfef08a, scaleX: 0.78, scaleY: 0.76, scaleZ: 0.78, weapon: 'staff', headgear: 'horns' },
  { id: 'soot_pick_goblin_sapper', batch: 6, archetype: 'brute', primary: 0x435733, secondary: 0x2e2620, armor: 0x52525b, accent: 0xf97316, eye: 0xfbbf24, scaleX: 0.8, scaleY: 0.76, scaleZ: 0.8, weapon: 'hammer', headgear: 'helm' },

  // ============================================================================
  // BATCH 7 (10) — Minotaurs & Undead Knights
  // ============================================================================
  { id: 'minotaur_guard', batch: 7, archetype: 'brute', primary: 0x6e3b24, secondary: 0x361e12, armor: 0x9c6e2f, accent: 0xf59e0b, eye: 0xfde047, scaleX: 1.12, scaleY: 1.12, scaleZ: 1.08, weapon: 'axe', shield: true, headgear: 'bull_horns' },
  { id: 'minotaur_archer', batch: 7, archetype: 'brute', primary: 0x7d482d, secondary: 0x3d2417, armor: 0x6b4c35, accent: 0xd97706, eye: 0xfde047, scaleX: 1.04, scaleY: 1.06, scaleZ: 1.02, weapon: 'crossbow', headgear: 'bull_horns' },
  { id: 'minotaur_mage', batch: 7, archetype: 'brute', primary: 0x5e3026, secondary: 0x3b1d52, armor: 0xb08230, accent: 0x38bdf8, eye: 0x7dd3fc, scaleX: 1.06, scaleY: 1.08, scaleZ: 1.04, weapon: 'staff', headgear: 'bull_horns' },
  { id: 'minotaur_overlord', batch: 7, archetype: 'brute', primary: 0x4f2418, secondary: 0x29110a, armor: 0xb45309, accent: 0xef4444, eye: 0xfca5a5, scaleX: 1.28, scaleY: 1.28, scaleZ: 1.22, weapon: 'axe', headgear: 'bull_horns', backSpikes: true, isBoss: true },
  { id: 'labyrinth_horn_lancer', batch: 7, archetype: 'brute', primary: 0x663621, secondary: 0x331c12, armor: 0x64748b, accent: 0xf59e0b, eye: 0xfde047, scaleX: 1.12, scaleY: 1.12, scaleZ: 1.08, weapon: 'spear', headgear: 'bull_horns' },
  { id: 'crypt_ghoul', batch: 7, archetype: 'humanoid', primary: 0x4e634c, secondary: 0x2b302a, armor: 0x3c403a, accent: 0x84cc16, eye: 0xfef08a, cape: false, scaleX: 0.94, scaleY: 0.92, scaleZ: 0.94, weapon: 'none', headgear: 'none' },
  { id: 'spectral_knight', batch: 7, archetype: 'humanoid', primary: 0x164e63, secondary: 0x0e7490, armor: 0x67e8f9, accent: 0x2dd4bf, eye: 0xcffafe, floating: true, scaleX: 1.08, scaleY: 1.1, scaleZ: 1.06, weapon: 'greatsword', shield: true, headgear: 'helm' },
  { id: 'undead_knight', batch: 7, archetype: 'humanoid', primary: 0x2c303b, secondary: 0x1a1e26, armor: 0x475569, accent: 0x38bdf8, eye: 0x7dd3fc, scaleX: 1.1, scaleY: 1.12, scaleZ: 1.08, weapon: 'greatsword', shield: true, headgear: 'horns' },
  { id: 'obsidian_dread_knight', batch: 7, archetype: 'humanoid', primary: 0x18181f, secondary: 0x3f1219, armor: 0x27272a, accent: 0xef4444, eye: 0xfca5a5, armorMetalness: 0.85, scaleX: 1.18, scaleY: 1.2, scaleZ: 1.14, weapon: 'greatsword', headgear: 'horns', isBoss: true },
  { id: 'dread_executioner', batch: 7, archetype: 'humanoid', primary: 0x27242c, secondary: 0x450a0a, armor: 0x3f3f46, accent: 0xef4444, eye: 0xfca5a5, scaleX: 1.2, scaleY: 1.18, scaleZ: 1.16, weapon: 'axe', headgear: 'hood', isBoss: true },

  // ============================================================================
  // BATCH 8 (10) — Mummies, Pharaoh, Anubis, Liches & Vampires
  // ============================================================================
  { id: 'mummy_guardian', batch: 8, archetype: 'humanoid', primary: 0xc4b082, secondary: 0x6e5835, armor: 0xc29332, accent: 0x38bdf8, eye: 0x7dd3fc, cape: false, scaleX: 1.02, scaleY: 1.02, scaleZ: 1.0, weapon: 'khopesh', headgear: 'nemes' },
  { id: 'mummy_stalker', batch: 8, archetype: 'humanoid', primary: 0xb0996c, secondary: 0x524024, armor: 0x8f6b24, accent: 0x4ade80, eye: 0xa3e635, cape: false, scaleX: 0.98, scaleY: 1.0, scaleZ: 0.98, weapon: 'scimitar', headgear: 'hood' },
  { id: 'royal_mummy_elite', batch: 8, archetype: 'humanoid', primary: 0xd4c294, secondary: 0x1e3a8a, armor: 0xd99b26, accent: 0x38bdf8, eye: 0xfde047, scaleX: 1.14, scaleY: 1.14, scaleZ: 1.1, weapon: 'khopesh', headgear: 'nemes', isBoss: true },
  { id: 'pharaoh_akhenor', batch: 8, archetype: 'humanoid', primary: 0x1e293b, secondary: 0x1e40af, armor: 0xf5b324, accent: 0x38bdf8, eye: 0xfef08a, scaleX: 1.26, scaleY: 1.28, scaleZ: 1.2, weapon: 'staff', headgear: 'nemes', isBoss: true },
  { id: 'anubis_guard', batch: 8, archetype: 'humanoid', primary: 0x24242e, secondary: 0x1e3a8a, armor: 0xd49a2a, accent: 0x38bdf8, eye: 0xfde047, scaleX: 1.1, scaleY: 1.14, scaleZ: 1.06, weapon: 'spear', headgear: 'jackal_mask' },
  { id: 'sun_king_honor_guard', batch: 8, archetype: 'humanoid', primary: 0x4a3119, secondary: 0x991b1b, armor: 0xe6a825, accent: 0xfef08a, eye: 0xfde047, scaleX: 1.14, scaleY: 1.16, scaleZ: 1.1, weapon: 'khopesh', shield: true, headgear: 'nemes' },
  { id: 'necropolis_lich', batch: 8, archetype: 'humanoid', primary: 0x2e1652, secondary: 0x1a0b33, armor: 0xc29332, accent: 0x4ade80, eye: 0x86efac, floating: true, scaleX: 1.12, scaleY: 1.16, scaleZ: 1.08, weapon: 'scythe', headgear: 'crown', isBoss: true },
  { id: 'spellweaver_lich', batch: 8, archetype: 'humanoid', primary: 0x1e293b, secondary: 0x312e81, armor: 0xd97706, accent: 0x38bdf8, eye: 0x7dd3fc, floating: true, scaleX: 1.14, scaleY: 1.18, scaleZ: 1.1, weapon: 'staff', headgear: 'crown', isBoss: true },
  { id: 'vampire_spawn', batch: 8, archetype: 'humanoid', primary: 0xd8d0cc, secondary: 0x5c1118, armor: 0x241d24, accent: 0xef4444, eye: 0xf87171, scaleX: 1.0, scaleY: 1.04, scaleZ: 0.96, weapon: 'twin_blades', headgear: 'none', wings: 'bat' },
  { id: 'vampire_countess', batch: 8, archetype: 'humanoid', primary: 0xe3dada, secondary: 0x7f1d1d, armor: 0x1f141e, accent: 0xf43f5e, eye: 0xfca5a5, scaleX: 1.08, scaleY: 1.14, scaleZ: 1.04, weapon: 'staff', headgear: 'crown', wings: 'bat', isBoss: true },

  // ============================================================================
  // BATCH 9 (10) — Wraiths, Djinn, Mages, Sirens & Tideguards
  // ============================================================================
  { id: 'sand_wraith', batch: 9, archetype: 'humanoid', primary: 0xb08f56, secondary: 0x785b2c, armor: 0xd97706, accent: 0xfde047, eye: 0xfef08a, floating: true, scaleX: 1.04, scaleY: 1.08, scaleZ: 1.02, weapon: 'scythe', headgear: 'hood' },
  { id: 'subterranean_mirage_djinn', batch: 9, archetype: 'humanoid', primary: 0x0e7490, secondary: 0x1e3a8a, armor: 0xeab308, accent: 0x67e8f9, eye: 0xfef08a, floating: true, scaleX: 1.12, scaleY: 1.16, scaleZ: 1.08, weapon: 'scimitar', headgear: 'turban' },
  { id: 'sun_priestess', batch: 9, archetype: 'humanoid', primary: 0xc8a17a, secondary: 0xb45309, armor: 0xf5b324, accent: 0xfef08a, eye: 0xfde047, scaleX: 0.96, scaleY: 1.04, scaleZ: 0.96, weapon: 'staff', headgear: 'nemes' },
  { id: 'wetland_lotus_mage', batch: 9, archetype: 'humanoid', primary: 0x2f5e4e, secondary: 0x14532d, armor: 0xa3e635, accent: 0xf472b6, eye: 0xfde047, scaleX: 0.96, scaleY: 1.02, scaleZ: 0.96, weapon: 'staff', headgear: 'hood' },
  { id: 'mirror_pool_arcanist', batch: 9, archetype: 'humanoid', primary: 0x1e3a8a, secondary: 0x0e7490, armor: 0x94a3b8, accent: 0x67e8f9, eye: 0xe0f2fe, scaleX: 0.98, scaleY: 1.04, scaleZ: 0.98, weapon: 'staff', headgear: 'hood' },
  { id: 'brimstone_pyromancer', batch: 9, archetype: 'humanoid', primary: 0x5c1a14, secondary: 0x7c2d12, armor: 0x27272a, accent: 0xff6b1a, eye: 0xfde047, scaleX: 1.0, scaleY: 1.04, scaleZ: 0.98, weapon: 'staff', headgear: 'hood' },
  { id: 'ossuary_acolyte', batch: 9, archetype: 'humanoid', primary: 0x27242c, secondary: 0x3b3640, armor: 0xd6cfc2, accent: 0x4ade80, eye: 0x86efac, scaleX: 0.96, scaleY: 1.0, scaleZ: 0.96, weapon: 'staff', headgear: 'hood' },
  { id: 'hieroglyph_spellguard', batch: 9, archetype: 'humanoid', primary: 0x1e3a5f, secondary: 0x1e293b, armor: 0xd99b26, accent: 0x38bdf8, eye: 0x7dd3fc, scaleX: 1.04, scaleY: 1.06, scaleZ: 1.02, weapon: 'spear', shield: true, headgear: 'nemes' },
  { id: 'siren_tidecaller', batch: 9, archetype: 'humanoid', primary: 0x2dd4bf, secondary: 0x0f766e, armor: 0x67e8f9, accent: 0xf472b6, eye: 0xe0f2fe, floating: true, scaleX: 0.98, scaleY: 1.06, scaleZ: 0.96, weapon: 'trident', headgear: 'fin_crest' },
  { id: 'abyssal_mermidon', batch: 9, archetype: 'humanoid', primary: 0x155e75, secondary: 0x0f3d4c, armor: 0x475569, accent: 0x2dd4bf, eye: 0x99f6e4, scaleX: 1.1, scaleY: 1.1, scaleZ: 1.08, weapon: 'trident', shield: true, headgear: 'fin_crest' },

  // ============================================================================
  // BATCH 10 (8) — Corsairs, Nomads, Brigands & Raiders
  // ============================================================================
  { id: 'corsair_deckhand', batch: 10, archetype: 'humanoid', primary: 0x8c6852, secondary: 0x1e3a8a, armor: 0x475569, accent: 0xf59e0b, eye: 0xfef08a, cape: false, scaleX: 1.0, scaleY: 1.0, scaleZ: 0.98, weapon: 'scimitar', headgear: 'tricorn' },
  { id: 'corsair_marauder', batch: 10, archetype: 'humanoid', primary: 0x7a5642, secondary: 0x7f1d1d, armor: 0xd99b26, accent: 0xfbbf24, eye: 0xfef08a, scaleX: 1.08, scaleY: 1.08, scaleZ: 1.04, weapon: 'twin_blades', headgear: 'tricorn' },
  { id: 'dune_nomad', batch: 10, archetype: 'humanoid', primary: 0x9e7152, secondary: 0xb45309, armor: 0x5c432b, accent: 0xf59e0b, eye: 0xfde047, scaleX: 0.98, scaleY: 1.0, scaleZ: 0.98, weapon: 'scimitar', headgear: 'turban' },
  { id: 'mirage_nomad_marauder', batch: 10, archetype: 'humanoid', primary: 0x8f6246, secondary: 0x1e3a8a, armor: 0x78552b, accent: 0x38bdf8, eye: 0x7dd3fc, scaleX: 1.04, scaleY: 1.04, scaleZ: 1.02, weapon: 'twin_blades', headgear: 'turban' },
  { id: 'canyon_brigand', batch: 10, archetype: 'humanoid', primary: 0x916448, secondary: 0x7c2d12, armor: 0x52525b, accent: 0xf97316, eye: 0xfde047, cape: false, scaleX: 1.0, scaleY: 1.0, scaleZ: 0.98, weapon: 'scimitar', headgear: 'hood' },
  { id: 'canyon_sling_raider', batch: 10, archetype: 'humanoid', primary: 0x9c7256, secondary: 0x854d0e, armor: 0x57534e, accent: 0xfacc15, eye: 0xfef08a, cape: false, scaleX: 0.94, scaleY: 0.96, scaleZ: 0.94, weapon: 'crossbow', headgear: 'turban' },
  { id: 'canyon_dune_ambusher', batch: 10, archetype: 'humanoid', primary: 0x7d533c, secondary: 0x3f2e22, armor: 0x3f3f46, accent: 0xef4444, eye: 0xfca5a5, scaleX: 0.98, scaleY: 1.0, scaleZ: 0.96, weapon: 'twin_blades', headgear: 'hood' },
  { id: 'mirage_tomb_looter', batch: 10, archetype: 'humanoid', primary: 0x8a6149, secondary: 0x451a03, armor: 0xb08230, accent: 0x38bdf8, eye: 0xfde047, scaleX: 0.98, scaleY: 1.0, scaleZ: 0.98, weapon: 'khopesh', headgear: 'turban' },
];

export const RESCULPT_MAP: Record<string, MonsterResculptSpec> = Object.fromEntries(
  RESCULPT_BATCHES.map((s) => [s.id, s])
);

export function getResculptSpec(templateId: string): MonsterResculptSpec | null {
  return RESCULPT_MAP[templateId] ?? null;
}
