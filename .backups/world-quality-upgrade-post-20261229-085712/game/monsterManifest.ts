import * as THREE from 'three';
import { type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  getAssetLoaderCapabilities,
  loadOptionalGltfAsset,
  type AssetLoaderCapabilities,
} from './sculptGeo';

export type MonsterBloodType = 'red' | 'green' | 'ichor' | 'bone' | 'ash' | 'ice';
export type WeaponManifestFamily =
  | 'sword'
  | 'axe'
  | 'club'
  | 'spear'
  | 'bow'
  | 'crossbow'
  | 'wand'
  | 'rod'
  | 'staff'
  | 'shield';

export interface MonsterManifestEntry {
  templateId: string;
  url: string;
  /** True only when a validated GLB asset is shipped in public/assets/monsters/. */
  available: boolean;
  scale: number;
  yOffset: number;
  bloodType: MonsterBloodType;
  lodDistances: [number, number, number];
  clipMap: {
    idle: string;
    move: string;
    attack: string;
    hit: string;
    death: string;
    spawn?: string;
  };
}

export interface WeaponManifestEntry {
  weaponId: string;
  family: WeaponManifestFamily;
  url: string;
  /** True only when a validated GLB asset is shipped in public/assets/weapons/. */
  available: boolean;
  scale: number;
  hand: 'left' | 'right';
}

const DEFAULT_CLIP_MAP = {
  idle: 'Idle',
  move: 'Walk',
  attack: 'Attack',
  hit: 'Hit',
  death: 'Death',
  spawn: 'Spawn',
};

/**
 * Drop-in GLB/KTX2 monster manifest keyed by exact MONSTER_TEMPLATES IDs (plus legacy aliases).
 * When `available` is false, the engine skips network fetch cleanly (zero 404 console noise)
 * and renders the tiered procedural rig; flipping `available: true` enables instant GLB hydration.
 */
const mkMonsterManifest = (
  templateId: string,
  fileName: string,
  bloodType: MonsterBloodType = 'red',
  moveClip: 'Walk' | 'Run' | 'Fly' = 'Walk',
  lodDistances: [number, number, number] = [0, 18, 36],
  scale = 1
): MonsterManifestEntry => ({
  templateId,
  url: `/assets/monsters/${fileName}.glb`,
  available: false,
  scale,
  yOffset: 0,
  bloodType,
  lodDistances,
  clipMap: { ...DEFAULT_CLIP_MAP, move: moveClip },
});

export const MONSTER_ASSET_MANIFEST: Record<string, MonsterManifestEntry> = {
  // Core & Legacy Entries (preserved)
  rat: mkMonsterManifest('rat', 'sewer_rat', 'red', 'Run'),
  cave_rat: mkMonsterManifest('cave_rat', 'cave_rat', 'red', 'Run', [0, 18, 36], 1.08),
  rotworm: mkMonsterManifest('rotworm', 'rotworm', 'ichor', 'Walk'),
  cave_troll: mkMonsterManifest('cave_troll', 'cave_troll', 'green', 'Walk', [0, 19, 38]),
  forest_wolf: mkMonsterManifest('forest_wolf', 'forest_wolf', 'red', 'Run'),
  wolf: mkMonsterManifest('wolf', 'forest_wolf', 'red', 'Run'),
  goblin_raider: mkMonsterManifest('goblin_raider', 'goblin_raider', 'green', 'Run'),
  goblin_scavenger: mkMonsterManifest('goblin_scavenger', 'goblin_scavenger', 'green', 'Walk'),
  orc_warrior: mkMonsterManifest('orc_warrior', 'orc_warrior', 'green', 'Run', [0, 19, 38]),
  orc: mkMonsterManifest('orc', 'orc_warrior', 'green', 'Run', [0, 19, 38]),
  giant_spider: mkMonsterManifest('giant_spider', 'giant_spider', 'ichor', 'Walk'),
  spider: mkMonsterManifest('spider', 'giant_spider', 'ichor', 'Walk'),
  skeleton_warrior: mkMonsterManifest('skeleton_warrior', 'skeleton_warrior', 'bone', 'Walk'),
  skeleton: mkMonsterManifest('skeleton', 'skeleton_warrior', 'bone', 'Walk'),
  mummy_guardian: mkMonsterManifest('mummy_guardian', 'mummy_guardian', 'ash', 'Walk'),
  cyclops_titan: mkMonsterManifest('cyclops_titan', 'cyclops_titan', 'red', 'Walk', [0, 21, 42]),
  cyclops_brute: mkMonsterManifest('cyclops_brute', 'cyclops_brute', 'red', 'Walk', [0, 21, 42]),
  cyclops: mkMonsterManifest('cyclops', 'cyclops_brute', 'red', 'Walk', [0, 21, 42]),
  shadow_demon: mkMonsterManifest('shadow_demon', 'shadow_demon', 'ichor', 'Walk', [0, 22, 44]),
  demon: mkMonsterManifest('demon', 'shadow_demon', 'ichor', 'Walk', [0, 22, 44]),
  dragon_hatchling: mkMonsterManifest('dragon_hatchling', 'dragon_hatchling', 'ash', 'Fly', [0, 20, 40]),
  necropolis_lich: mkMonsterManifest('necropolis_lich', 'necropolis_lich', 'bone', 'Walk', [0, 22, 44]),
  elder_wyrm: mkMonsterManifest('elder_wyrm', 'elder_wyrm', 'ash', 'Fly', [0, 24, 48]),
  dragon_wyrm: mkMonsterManifest('dragon_wyrm', 'dragon_wyrm', 'ash', 'Fly', [0, 24, 48]),
  dragon: mkMonsterManifest('dragon', 'dragon_wyrm', 'ash', 'Fly', [0, 24, 48]),
  swamp_slime: mkMonsterManifest('swamp_slime', 'swamp_slime', 'green', 'Walk'),
  marsh_stalker: mkMonsterManifest('marsh_stalker', 'marsh_stalker', 'green', 'Run'),
  venom_hydra: mkMonsterManifest('venom_hydra', 'venom_hydra', 'green', 'Walk', [0, 22, 44]),
  broodmother_vileweb: mkMonsterManifest('broodmother_vileweb', 'broodmother_vileweb', 'ichor', 'Walk', [0, 22, 44]),
  frost_wolf: mkMonsterManifest('frost_wolf', 'frost_wolf', 'ice', 'Run'),
  ice_golem: mkMonsterManifest('ice_golem', 'ice_golem', 'ice', 'Walk', [0, 22, 44]),
  frost_drake: mkMonsterManifest('frost_drake', 'frost_drake', 'ice', 'Fly', [0, 22, 44]),
  frost_dragon: mkMonsterManifest('frost_dragon', 'frost_dragon', 'ice', 'Fly', [0, 24, 48]),
  frostpeak_king: mkMonsterManifest('frostpeak_king', 'frostpeak_king', 'ice', 'Walk', [0, 24, 48]),
  crypt_ghoul: mkMonsterManifest('crypt_ghoul', 'crypt_ghoul', 'ichor', 'Walk'),
  spectral_knight: mkMonsterManifest('spectral_knight', 'spectral_knight', 'bone', 'Walk', [0, 20, 40]),
  dread_executioner: mkMonsterManifest('dread_executioner', 'dread_executioner', 'bone', 'Walk', [0, 21, 42]),
  dread_lord_valthor: mkMonsterManifest('dread_lord_valthor', 'dread_lord_valthor', 'bone', 'Walk', [0, 24, 48]),
  fire_imp: mkMonsterManifest('fire_imp', 'fire_imp', 'ash', 'Fly'),
  magma_golem: mkMonsterManifest('magma_golem', 'magma_golem', 'ash', 'Walk', [0, 22, 44]),
  abyssal_fiend: mkMonsterManifest('abyssal_fiend', 'abyssal_fiend', 'ash', 'Run', [0, 20, 40]),
  pyre_lord_ignaroth: mkMonsterManifest('pyre_lord_ignaroth', 'pyre_lord_ignaroth', 'ash', 'Walk', [0, 24, 48]),
  ironjaw_champion: mkMonsterManifest('ironjaw_champion', 'ironjaw_champion', 'green', 'Walk', [0, 21, 42]),
  goblin_shaman: mkMonsterManifest('goblin_shaman', 'goblin_shaman', 'green', 'Walk'),
  troll_chieftain: mkMonsterManifest('troll_chieftain', 'troll_chieftain', 'green', 'Walk', [0, 21, 42]),
  orc_shaman: mkMonsterManifest('orc_shaman', 'orc_shaman', 'green', 'Walk', [0, 19, 38]),
  orc_warlord: mkMonsterManifest('orc_warlord', 'orc_warlord', 'green', 'Walk', [0, 21, 42], 1.08),
  orc_berserker: mkMonsterManifest('orc_berserker', 'orc_berserker', 'green', 'Run', [0, 19, 38], 1.08),
  minotaur_guard: mkMonsterManifest('minotaur_guard', 'minotaur_guard', 'red', 'Walk', [0, 19, 38]),
  minotaur_archer: mkMonsterManifest('minotaur_archer', 'minotaur_archer', 'red', 'Walk'),
  minotaur_mage: mkMonsterManifest('minotaur_mage', 'minotaur_mage', 'red', 'Walk'),
  minotaur_overlord: mkMonsterManifest('minotaur_overlord', 'minotaur_overlord', 'red', 'Walk', [0, 22, 44]),
  vampire_spawn: mkMonsterManifest('vampire_spawn', 'vampire_spawn', 'red', 'Walk'),
  vampire_lord: mkMonsterManifest('vampire_lord', 'vampire_lord', 'red', 'Walk', [0, 20, 40]),
  vampire_countess: mkMonsterManifest('vampire_countess', 'vampire_countess', 'red', 'Walk', [0, 22, 44]),
  arcane_sentinel: mkMonsterManifest('arcane_sentinel', 'arcane_sentinel', 'ash', 'Walk', [0, 21, 42]),
  spellweaver_lich: mkMonsterManifest('spellweaver_lich', 'spellweaver_lich', 'bone', 'Walk', [0, 22, 44]),
  sand_crab: mkMonsterManifest('sand_crab', 'sand_crab', 'ichor', 'Walk'),
  reef_stalker: mkMonsterManifest('reef_stalker', 'reef_stalker', 'ichor', 'Walk'),
  corsair_deckhand: mkMonsterManifest('corsair_deckhand', 'corsair_deckhand', 'red', 'Walk'),
  corsair_marauder: mkMonsterManifest('corsair_marauder', 'corsair_marauder', 'red', 'Walk'),
  siren_tidecaller: mkMonsterManifest('siren_tidecaller', 'siren_tidecaller', 'ice', 'Walk'),
  brine_golem: mkMonsterManifest('brine_golem', 'brine_golem', 'ice', 'Walk', [0, 22, 44]),
  abyssal_mermidon: mkMonsterManifest('abyssal_mermidon', 'abyssal_mermidon', 'ichor', 'Walk', [0, 20, 40]),
  reef_hydra: mkMonsterManifest('reef_hydra', 'reef_hydra', 'ice', 'Walk', [0, 22, 44]),
  charybdis_kraken: mkMonsterManifest('charybdis_kraken', 'charybdis_kraken', 'ichor', 'Walk', [0, 24, 48]),
  shadow_wolf: mkMonsterManifest('shadow_wolf', 'shadow_wolf', 'ichor', 'Run'),
  undead_knight: mkMonsterManifest('undead_knight', 'undead_knight', 'bone', 'Walk', [0, 20, 40]),
  aether_orc_warlord: mkMonsterManifest('aether_orc_warlord', 'aether_orc_warlord', 'ichor', 'Walk', [0, 22, 44], 1.12),
  stone_golem: mkMonsterManifest('stone_golem', 'stone_golem', 'ash', 'Walk', [0, 22, 44]),
  // Desert / Egypt & Subterranean Expansions
  desert_scarab: mkMonsterManifest('desert_scarab', 'desert_scarab', 'ichor', 'Walk'),
  sand_scorpion: mkMonsterManifest('sand_scorpion', 'sand_scorpion', 'ichor', 'Walk'),
  dune_nomad: mkMonsterManifest('dune_nomad', 'dune_nomad', 'red', 'Walk'),
  desert_jackal: mkMonsterManifest('desert_jackal', 'desert_jackal', 'red', 'Run'),
  mummy_stalker: mkMonsterManifest('mummy_stalker', 'mummy_stalker', 'ash', 'Walk'),
  anubis_guard: mkMonsterManifest('anubis_guard', 'anubis_guard', 'ash', 'Walk', [0, 20, 40]),
  sand_wraith: mkMonsterManifest('sand_wraith', 'sand_wraith', 'ash', 'Fly'),
  sun_priestess: mkMonsterManifest('sun_priestess', 'sun_priestess', 'red', 'Walk'),
  obsidian_scarab_elite: mkMonsterManifest('obsidian_scarab_elite', 'obsidian_scarab_elite', 'ichor', 'Walk', [0, 20, 40]),
  royal_mummy_elite: mkMonsterManifest('royal_mummy_elite', 'royal_mummy_elite', 'ash', 'Walk', [0, 20, 40]),
  sphinx_guardian_elite: mkMonsterManifest('sphinx_guardian_elite', 'sphinx_guardian_elite', 'ash', 'Walk', [0, 22, 44]),
  pharaoh_akhenor: mkMonsterManifest('pharaoh_akhenor', 'pharaoh_akhenor', 'ash', 'Walk', [0, 24, 48]),
  sunback_hyena: mkMonsterManifest('sunback_hyena', 'sunback_hyena', 'red', 'Run'),
  dustshell_scarab: mkMonsterManifest('dustshell_scarab', 'dustshell_scarab', 'ichor', 'Walk'),
  sandviper_stalker: mkMonsterManifest('sandviper_stalker', 'sandviper_stalker', 'green', 'Walk'),
  canyon_brigand: mkMonsterManifest('canyon_brigand', 'canyon_brigand', 'red', 'Walk'),
  sunfire_vulture: mkMonsterManifest('sunfire_vulture', 'sunfire_vulture', 'red', 'Fly'),
  mirage_nomad_marauder: mkMonsterManifest('mirage_nomad_marauder', 'mirage_nomad_marauder', 'red', 'Walk'),
  scorpion_carapace_ravager: mkMonsterManifest('scorpion_carapace_ravager', 'scorpion_carapace_ravager', 'ichor', 'Walk', [0, 20, 40]),
  khepri_tar_crusher: mkMonsterManifest('khepri_tar_crusher', 'khepri_tar_crusher', 'ichor', 'Walk', [0, 22, 44]),
  nile_reed_stalker: mkMonsterManifest('nile_reed_stalker', 'nile_reed_stalker', 'green', 'Walk'),
  delta_croc_snapper: mkMonsterManifest('delta_croc_snapper', 'delta_croc_snapper', 'green', 'Walk'),
  wetland_lotus_mage: mkMonsterManifest('wetland_lotus_mage', 'wetland_lotus_mage', 'green', 'Walk'),
  canyon_sling_raider: mkMonsterManifest('canyon_sling_raider', 'canyon_sling_raider', 'red', 'Walk'),
  redrock_golem: mkMonsterManifest('redrock_golem', 'redrock_golem', 'ash', 'Walk', [0, 22, 44]),
  canyon_dune_ambusher: mkMonsterManifest('canyon_dune_ambusher', 'canyon_dune_ambusher', 'red', 'Run'),
  crystal_tunnel_beetle: mkMonsterManifest('crystal_tunnel_beetle', 'crystal_tunnel_beetle', 'ichor', 'Walk'),
  subterranean_mirage_djinn: mkMonsterManifest('subterranean_mirage_djinn', 'subterranean_mirage_djinn', 'ash', 'Fly', [0, 22, 44]),
  sobek_warden_boss: mkMonsterManifest('sobek_warden_boss', 'sobek_warden_boss', 'green', 'Walk', [0, 24, 48]),
  soot_pick_goblin_sapper: mkMonsterManifest('soot_pick_goblin_sapper', 'soot_pick_goblin_sapper', 'green', 'Run'),
  orc_siege_arbalest: mkMonsterManifest('orc_siege_arbalest', 'orc_siege_arbalest', 'green', 'Walk'),
  ironforge_orc_cleaver: mkMonsterManifest('ironforge_orc_cleaver', 'ironforge_orc_cleaver', 'green', 'Run', [0, 19, 38]),
  silk_spitter_recluse: mkMonsterManifest('silk_spitter_recluse', 'silk_spitter_recluse', 'ichor', 'Walk'),
  chitin_broodguard: mkMonsterManifest('chitin_broodguard', 'chitin_broodguard', 'ichor', 'Walk', [0, 19, 38]),
  labyrinth_horn_lancer: mkMonsterManifest('labyrinth_horn_lancer', 'labyrinth_horn_lancer', 'red', 'Run', [0, 20, 40]),
  ossuary_acolyte: mkMonsterManifest('ossuary_acolyte', 'ossuary_acolyte', 'bone', 'Walk'),
  cinder_scale_drake: mkMonsterManifest('cinder_scale_drake', 'cinder_scale_drake', 'ash', 'Fly', [0, 22, 44]),
  rune_etched_gargoyle: mkMonsterManifest('rune_etched_gargoyle', 'rune_etched_gargoyle', 'ash', 'Fly', [0, 20, 40]),
  mirror_pool_arcanist: mkMonsterManifest('mirror_pool_arcanist', 'mirror_pool_arcanist', 'ice', 'Walk'),
  brimstone_pyromancer: mkMonsterManifest('brimstone_pyromancer', 'brimstone_pyromancer', 'ash', 'Walk'),
  obsidian_dread_knight: mkMonsterManifest('obsidian_dread_knight', 'obsidian_dread_knight', 'bone', 'Walk', [0, 21, 42]),
  mirage_tomb_looter: mkMonsterManifest('mirage_tomb_looter', 'mirage_tomb_looter', 'red', 'Run'),
  gilded_scarab_hatcher: mkMonsterManifest('gilded_scarab_hatcher', 'gilded_scarab_hatcher', 'ichor', 'Walk'),
  chasm_stalker_scorpion: mkMonsterManifest('chasm_stalker_scorpion', 'chasm_stalker_scorpion', 'ichor', 'Walk'),
  sunken_cistern_lurker: mkMonsterManifest('sunken_cistern_lurker', 'sunken_cistern_lurker', 'green', 'Walk'),
  vault_crossbow_construct: mkMonsterManifest('vault_crossbow_construct', 'vault_crossbow_construct', 'ash', 'Walk'),
  hieroglyph_spellguard: mkMonsterManifest('hieroglyph_spellguard', 'hieroglyph_spellguard', 'ash', 'Walk'),
  sun_king_honor_guard: mkMonsterManifest('sun_king_honor_guard', 'sun_king_honor_guard', 'red', 'Walk', [0, 20, 40]),
  scales_bearer_judge: mkMonsterManifest('scales_bearer_judge', 'scales_bearer_judge', 'ash', 'Walk', [0, 22, 44]),
};

/**
 * Drop-in GLB weapon manifest (one line per item). Flip `available: true` when a `.glb` is added to `/public/assets/weapons/`.
 */
export const WEAPON_ASSET_MANIFEST: Record<string, WeaponManifestEntry> = {
  dagger: { weaponId: 'dagger', family: 'sword', url: '/assets/weapons/dagger.glb', available: false, scale: 1, hand: 'right' },
  venomfang_dagger: { weaponId: 'venomfang_dagger', family: 'sword', url: '/assets/weapons/venomfang_dagger.glb', available: false, scale: 1, hand: 'right' },
  short_sword: { weaponId: 'short_sword', family: 'sword', url: '/assets/weapons/short_sword.glb', available: false, scale: 1, hand: 'right' },
  corsair_cutlass: { weaponId: 'corsair_cutlass', family: 'sword', url: '/assets/weapons/corsair_cutlass.glb', available: false, scale: 1, hand: 'right' },
  long_sword: { weaponId: 'long_sword', family: 'sword', url: '/assets/weapons/long_sword.glb', available: false, scale: 1, hand: 'right' },
  spike_sword: { weaponId: 'spike_sword', family: 'sword', url: '/assets/weapons/spike_sword.glb', available: false, scale: 1, hand: 'right' },
  steel_sword: { weaponId: 'steel_sword', family: 'sword', url: '/assets/weapons/steel_sword.glb', available: false, scale: 1, hand: 'right' },
  knight_sword: { weaponId: 'knight_sword', family: 'sword', url: '/assets/weapons/knight_sword.glb', available: false, scale: 1, hand: 'right' },
  bright_sword: { weaponId: 'bright_sword', family: 'sword', url: '/assets/weapons/bright_sword.glb', available: false, scale: 1, hand: 'right' },
  vampire_fangblade: { weaponId: 'vampire_fangblade', family: 'sword', url: '/assets/weapons/vampire_fangblade.glb', available: false, scale: 1, hand: 'right' },
  two_handed_sword: { weaponId: 'two_handed_sword', family: 'sword', url: '/assets/weapons/two_handed_sword.glb', available: false, scale: 1, hand: 'right' },
  dragon_slayer: { weaponId: 'dragon_slayer', family: 'sword', url: '/assets/weapons/dragon_slayer.glb', available: false, scale: 1, hand: 'right' },
  frostfire_blade: { weaponId: 'frostfire_blade', family: 'sword', url: '/assets/weapons/frostfire_blade.glb', available: false, scale: 1, hand: 'right' },
  legendary_sword: { weaponId: 'legendary_sword', family: 'sword', url: '/assets/weapons/legendary_sword.glb', available: false, scale: 1, hand: 'right' },
  kraken_greatsword: { weaponId: 'kraken_greatsword', family: 'sword', url: '/assets/weapons/kraken_greatsword.glb', available: false, scale: 1, hand: 'right' },
  aethersteel_greatsword: { weaponId: 'aethersteel_greatsword', family: 'sword', url: '/assets/weapons/aethersteel_greatsword.glb', available: false, scale: 1, hand: 'right' },
  bow: { weaponId: 'bow', family: 'bow', url: '/assets/weapons/bow.glb', available: false, scale: 1, hand: 'left' },
  elvish_bow: { weaponId: 'elvish_bow', family: 'bow', url: '/assets/weapons/elvish_bow.glb', available: false, scale: 1, hand: 'left' },
  composite_hornbow: { weaponId: 'composite_hornbow', family: 'bow', url: '/assets/weapons/composite_hornbow.glb', available: false, scale: 1, hand: 'left' },
  windforce_longbow: { weaponId: 'windforce_longbow', family: 'bow', url: '/assets/weapons/windforce_longbow.glb', available: false, scale: 1, hand: 'left' },
  sovereign_warbow: { weaponId: 'sovereign_warbow', family: 'bow', url: '/assets/weapons/sovereign_warbow.glb', available: false, scale: 1, hand: 'left' },
  shadowfang_bow: { weaponId: 'shadowfang_bow', family: 'bow', url: '/assets/weapons/shadowfang_bow.glb', available: false, scale: 1, hand: 'left' },
  wand_of_vortex: { weaponId: 'wand_of_vortex', family: 'wand', url: '/assets/weapons/wand_of_vortex.glb', available: false, scale: 1, hand: 'right' },
  ember_wand: { weaponId: 'ember_wand', family: 'wand', url: '/assets/weapons/ember_wand.glb', available: false, scale: 1, hand: 'right' },
  wand_of_inferno: { weaponId: 'wand_of_inferno', family: 'wand', url: '/assets/weapons/wand_of_inferno.glb', available: false, scale: 1, hand: 'right' },
  chronoweaver_wand: { weaponId: 'chronoweaver_wand', family: 'wand', url: '/assets/weapons/chronoweaver_wand.glb', available: false, scale: 1, hand: 'right' },
  glacial_wand: { weaponId: 'glacial_wand', family: 'wand', url: '/assets/weapons/glacial_wand.glb', available: false, scale: 1, hand: 'right' },
  snakebite_rod: { weaponId: 'snakebite_rod', family: 'rod', url: '/assets/weapons/snakebite_rod.glb', available: false, scale: 1, hand: 'right' },
  verdant_rod: { weaponId: 'verdant_rod', family: 'rod', url: '/assets/weapons/verdant_rod.glb', available: false, scale: 1, hand: 'right' },
  hailstorm_rod: { weaponId: 'hailstorm_rod', family: 'rod', url: '/assets/weapons/hailstorm_rod.glb', available: false, scale: 1, hand: 'right' },
  astral_staff: { weaponId: 'astral_staff', family: 'staff', url: '/assets/weapons/astral_staff.glb', available: false, scale: 1, hand: 'right' },
  voidfire_archstaff: { weaponId: 'voidfire_archstaff', family: 'staff', url: '/assets/weapons/voidfire_archstaff.glb', available: false, scale: 1, hand: 'right' },
  elderbranch_staff: { weaponId: 'elderbranch_staff', family: 'staff', url: '/assets/weapons/elderbranch_staff.glb', available: false, scale: 1, hand: 'right' },
  frostbloom_staff: { weaponId: 'frostbloom_staff', family: 'staff', url: '/assets/weapons/frostbloom_staff.glb', available: false, scale: 1, hand: 'right' },
  yggdrasil_staff: { weaponId: 'yggdrasil_staff', family: 'staff', url: '/assets/weapons/yggdrasil_staff.glb', available: false, scale: 1, hand: 'right' },
  hellfire_staff: { weaponId: 'hellfire_staff', family: 'staff', url: '/assets/weapons/hellfire_staff.glb', available: false, scale: 1, hand: 'right' },
  voidcrest_staff: { weaponId: 'voidcrest_staff', family: 'staff', url: '/assets/weapons/voidcrest_staff.glb', available: false, scale: 1, hand: 'right' },
};

export interface MonsterAssetResolution {
  templateId: string;
  source: 'glb' | 'procedural_fallback';
  entry: MonsterManifestEntry | null;
  gltf: GLTF | null;
  capabilities: AssetLoaderCapabilities;
}

export interface WeaponAssetResolution {
  weaponId: string;
  source: 'glb' | 'procedural_fallback';
  entry: WeaponManifestEntry | null;
  gltf: GLTF | null;
  capabilities: AssetLoaderCapabilities;
}

export function getMonsterManifestEntry(templateId: string): MonsterManifestEntry | null {
  return MONSTER_ASSET_MANIFEST[templateId] ?? null;
}

export function getWeaponManifestEntry(weaponId: string): WeaponManifestEntry | null {
  return WEAPON_ASSET_MANIFEST[weaponId] ?? null;
}

/**
 * Attempts to load a manifest-registered GLB model (with Draco/Meshopt/KTX2 support).
 * Falls back immediately to procedural models when the manifest marks the file absent
 * or when a file fails to load, avoiding 404 console errors.
 */
export async function resolveMonsterAsset(
  templateId: string,
  options?: { allowNetworkProbe?: boolean }
): Promise<MonsterAssetResolution> {
  const entry = getMonsterManifestEntry(templateId);
  const capabilities = getAssetLoaderCapabilities();
  if (!entry || (!entry.available && !options?.allowNetworkProbe)) {
    return {
      templateId,
      source: 'procedural_fallback',
      entry,
      gltf: null,
      capabilities,
    };
  }
  const gltf = await loadOptionalGltfAsset(entry.url);
  if (!gltf) {
    return {
      templateId,
      source: 'procedural_fallback',
      entry,
      gltf: null,
      capabilities,
    };
  }
  return {
    templateId,
    source: 'glb',
    entry,
    gltf,
    capabilities,
  };
}

export async function resolveWeaponAsset(
  weaponId: string,
  options?: { allowNetworkProbe?: boolean }
): Promise<WeaponAssetResolution> {
  const entry = getWeaponManifestEntry(weaponId);
  const capabilities = getAssetLoaderCapabilities();
  if (!entry || (!entry.available && !options?.allowNetworkProbe)) {
    return {
      weaponId,
      source: 'procedural_fallback',
      entry,
      gltf: null,
      capabilities,
    };
  }
  const gltf = await loadOptionalGltfAsset(entry.url);
  if (!gltf) {
    return {
      weaponId,
      source: 'procedural_fallback',
      entry,
      gltf: null,
      capabilities,
    };
  }
  return {
    weaponId,
    source: 'glb',
    entry,
    gltf,
    capabilities,
  };
}

export interface HydratedGltfRigState {
  mixer: THREE.AnimationMixer;
  actions: Record<string, THREE.AnimationAction>;
  activeKey: string;
}

/**
 * Optional runtime GLB hydrator for monsters: if a shipped `.glb` exists in the manifest,
 * replaces the procedural children inside `bodyGroup` and binds `THREE.AnimationMixer` actions
 * using `entry.clipMap`. Silently keeps the procedural rig whenever fallback applies.
 */
export function tryHydrateMonsterGltfRig(
  templateId: string,
  bodyGroup: THREE.Group,
  onHydrated?: (state: HydratedGltfRigState) => void
) {
  const entry = getMonsterManifestEntry(templateId);
  if (!entry || !entry.available) return;
  void resolveMonsterAsset(templateId).then((res) => {
    if (res.source !== 'glb' || !res.gltf || !bodyGroup.parent) return;
    const gltfRoot = res.gltf.scene.clone(true);
    gltfRoot.scale.setScalar(entry.scale);
    gltfRoot.position.y = entry.yOffset;
    gltfRoot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    while (bodyGroup.children.length > 0) {
      bodyGroup.remove(bodyGroup.children[0]);
    }
    bodyGroup.add(gltfRoot);

    const mixer = new THREE.AnimationMixer(gltfRoot);
    const actions: Record<string, THREE.AnimationAction> = {};
    const clips = res.gltf.animations;
    for (const [key, clipName] of Object.entries(entry.clipMap)) {
      if (!clipName) continue;
      const clip = THREE.AnimationClip.findByName(clips, clipName) ?? clips[0];
      if (clip) {
        const action = mixer.clipAction(clip);
        if (key === 'attack' || key === 'hit' || key === 'death' || key === 'spawn') {
          action.loop = THREE.LoopOnce;
          action.clampWhenFinished = true;
        }
        actions[key] = action;
      }
    }
    if (actions.idle) {
      actions.idle.play();
    }
    onHydrated?.({ mixer, actions, activeKey: 'idle' });
  });
}

/**
 * Optional runtime GLB hydrator for weapons: swaps procedural weapon group when a shipped `.glb` is active.
 */
export function tryHydrateWeaponGltf(weaponId: string, targetGroup: THREE.Group) {
  const entry = getWeaponManifestEntry(weaponId);
  if (!entry || !entry.available) return;
  void resolveWeaponAsset(weaponId).then((res) => {
    if (res.source !== 'glb' || !res.gltf || !targetGroup.parent) return;
    const gltfRoot = res.gltf.scene.clone(true);
    gltfRoot.scale.setScalar(entry.scale);
    gltfRoot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
      }
    });
    while (targetGroup.children.length > 0) {
      targetGroup.remove(targetGroup.children[0]);
    }
    targetGroup.add(gltfRoot);
  });
}

/** Counts triangles inside a Three.js Object3D hierarchy (supports indexed, non-indexed & InstancedMesh). */
export function countObjectTriangles(root: THREE.Object3D): number {
  let tris = 0;
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      const geo = mesh.geometry;
      if (!geo) return;
      const baseTris = geo.index
        ? Math.floor(geo.index.count / 3)
        : geo.attributes.position
        ? Math.floor(geo.attributes.position.count / 3)
        : 0;
      const mult = (obj as THREE.InstancedMesh).isInstancedMesh
        ? (obj as THREE.InstancedMesh).count
        : 1;
      tris += baseTris * mult;
    }
  });
  return tris;
}
