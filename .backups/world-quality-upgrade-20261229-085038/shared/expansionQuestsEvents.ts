import type { FloorId, ZoneId } from './gameData.ts';

export interface ExpansionQuestDef {
  id: string;
  title: string;
  zone: ZoneId;
  floor: FloorId;
  minLevel: number;
  maxLevel: number;
  targetMonsterIds: string[];
  targetCount: number;
  objective: string;
  rewardXp: number;
  rewardGold: number;
  rewardItemId?: string;
  rewardItemQty?: number;
}

export interface RepeatableTaskDef {
  id: string;
  cadence: 'daily' | 'weekly';
  title: string;
  zone: ZoneId;
  minLevel: number;
  targetMonsterIds: string[];
  targetCount: number;
  rewardXp: number;
  rewardGold: number;
  rewardItemId?: string;
  rewardItemQty?: number;
}

export interface WorldEventDef {
  id: string;
  title: string;
  zone: ZoneId;
  floor: FloorId;
  description: string;
  cycleMinutes: number;
  activeMinutes: number;
  offsetMinutes: number;
  bonusXpMult: number;
  bonusGoldMult: number;
  featuredMonsterIds: string[];
}

export interface ActiveWorldEvent {
  def: WorldEventDef;
  active: boolean;
  remainingSec: number;
  startsInSec: number;
}

/**
 * 20 additive expansion quests spanning levels 1–120 across every major region.
 * Kept separate from the core `QUESTS` array so all existing 22 quests and their
 * progress keys/tests remain 100% untouched.
 */
export const EXPANSION_QUESTS: ExpansionQuestDef[] = [
  {
    id: 'exp_cellar_sweep',
    title: 'Cellar Sweep',
    zone: 'eldoria',
    floor: -1,
    minLevel: 1,
    maxLevel: 8,
    targetMonsterIds: ['rat', 'rotworm'],
    targetCount: 8,
    objective: 'Clear 8 Rats or Rotworms beneath Eldoria.',
    rewardXp: 420,
    rewardGold: 160,
    rewardItemId: 'health_potion',
    rewardItemQty: 3,
  },
  {
    id: 'exp_greenwood_watch',
    title: 'Greenwood Watch',
    zone: 'greenwood',
    floor: 0,
    minLevel: 3,
    maxLevel: 12,
    targetMonsterIds: ['forest_wolf', 'goblin_raider'],
    targetCount: 10,
    objective: 'Defeat 10 Forest Wolves or Goblin Raiders patrolling Greenwood.',
    rewardXp: 780,
    rewardGold: 280,
    rewardItemId: 'mana_potion',
    rewardItemQty: 3,
  },
  {
    id: 'exp_troll_bridge_toll',
    title: 'Bridge Toll',
    zone: 'dark_cave',
    floor: -1,
    minLevel: 5,
    maxLevel: 16,
    targetMonsterIds: ['cave_troll', 'goblin_shaman'],
    targetCount: 9,
    objective: 'Slay 9 Cave Trolls or Goblin Shamans along the cave approaches.',
    rewardXp: 1150,
    rewardGold: 360,
    rewardItemId: 'steel_sword',
    rewardItemQty: 1,
  },
  {
    id: 'exp_smuggler_manifest',
    title: 'Smuggler Manifest',
    zone: 'solis_shores',
    floor: 0,
    minLevel: 6,
    maxLevel: 18,
    targetMonsterIds: ['sand_crab', 'corsair_deckhand'],
    targetCount: 12,
    objective: 'Thin out 12 Coral Pinchcrabs or Corsair Deckhands along Solis Shores.',
    rewardXp: 1450,
    rewardGold: 420,
    rewardItemId: 'health_potion',
    rewardItemQty: 4,
  },
  {
    id: 'exp_sunken_cove_clearance',
    title: 'Sunken Cove Clearance',
    zone: 'solis_cove',
    floor: -1,
    minLevel: 10,
    maxLevel: 24,
    targetMonsterIds: ['reef_stalker', 'corsair_marauder'],
    targetCount: 12,
    objective: 'Defeat 12 Reef Stalkers or Corsair Marauders in Solis Cove.',
    rewardXp: 2100,
    rewardGold: 620,
    rewardItemId: 'silver_ring',
    rewardItemQty: 1,
  },
  {
    id: 'exp_ruins_boneguard',
    title: 'Ruins Boneguard',
    zone: 'ruins',
    floor: 0,
    minLevel: 12,
    maxLevel: 28,
    targetMonsterIds: ['skeleton_warrior', 'mummy_guardian'],
    targetCount: 12,
    objective: 'Shatter 12 Skeleton Warriors or Mummy Guardians in the Ancient Ruins.',
    rewardXp: 2600,
    rewardGold: 750,
    rewardItemId: 'steel_shield',
    rewardItemQty: 1,
  },
  {
    id: 'exp_orc_banner_raid',
    title: 'Broken Banner Raid',
    zone: 'dark_cave',
    floor: -2,
    minLevel: 14,
    maxLevel: 32,
    targetMonsterIds: ['orc_warrior', 'orc_shaman'],
    targetCount: 14,
    objective: 'Defeat 14 Orc Warriors or Orc Shamans guarding the deep halls.',
    rewardXp: 3400,
    rewardGold: 980,
    rewardItemId: 'battle_axe',
    rewardItemQty: 1,
  },
  {
    id: 'exp_venom_mist_cull',
    title: 'Venom Mist Cull',
    zone: 'venom_marsh',
    floor: 0,
    minLevel: 16,
    maxLevel: 35,
    targetMonsterIds: ['swamp_slime', 'marsh_stalker'],
    targetCount: 14,
    objective: 'Cull 14 Swamp Slimes or Marsh Stalkers inside Venom Marsh.',
    rewardXp: 4100,
    rewardGold: 1180,
    rewardItemId: 'mana_potion',
    rewardItemQty: 6,
  },
  {
    id: 'exp_web_of_shadows',
    title: 'Web of Shadows',
    zone: 'dark_cave',
    floor: -2,
    minLevel: 18,
    maxLevel: 38,
    targetMonsterIds: ['giant_spider', 'crypt_ghoul'],
    targetCount: 12,
    objective: 'Hunt 12 Giant Spiders or Crypt Ghouls in the lower caverns.',
    rewardXp: 4950,
    rewardGold: 1420,
    rewardItemId: 'dwarven_shield',
    rewardItemQty: 1,
  },
  {
    id: 'exp_darkwood_howl',
    title: 'Darkwood Howl',
    zone: 'darkwood_forest',
    floor: 0,
    minLevel: 20,
    maxLevel: 42,
    targetMonsterIds: ['shadow_wolf', 'undead_knight'],
    targetCount: 14,
    objective: 'Silence 14 Shadow Wolves or Undead Knights across Darkwood Forest.',
    rewardXp: 5800,
    rewardGold: 1650,
    rewardItemId: 'ring_of_healing',
    rewardItemQty: 1,
  },
  {
    id: 'exp_tideguard_break',
    title: 'Tideguard Reckoning',
    zone: 'solis_abyss',
    floor: -2,
    minLevel: 24,
    maxLevel: 48,
    targetMonsterIds: ['abyssal_mermidon', 'siren_tidecaller', 'brine_golem'],
    targetCount: 14,
    objective: 'Break 14 Abyssal Tideguards, Siren Tidecallers, or Brine Golems in the Reef Vault.',
    rewardXp: 7600,
    rewardGold: 2200,
    rewardItemId: 'power_ring',
    rewardItemQty: 1,
  },
  {
    id: 'exp_minotaur_labyrinth',
    title: 'Labyrinth Watch',
    zone: 'underworld_caves',
    floor: -2,
    minLevel: 26,
    maxLevel: 50,
    targetMonsterIds: ['minotaur_guard', 'minotaur_archer', 'minotaur_mage'],
    targetCount: 16,
    objective: 'Clear 16 Minotaur Guards, Archers, or Mages in the Underworld Caves.',
    rewardXp: 8800,
    rewardGold: 2500,
    rewardItemId: 'knight_shield',
    rewardItemQty: 1,
  },
  {
    id: 'exp_frostpeak_trial',
    title: 'Frostpeak Trial',
    zone: 'frostpeak',
    floor: 0,
    minLevel: 30,
    maxLevel: 56,
    targetMonsterIds: ['frost_wolf', 'ice_golem'],
    targetCount: 14,
    objective: 'Overcome 14 Frost Wolves or Ice Golems across Frostpeak.',
    rewardXp: 11200,
    rewardGold: 3100,
    rewardItemId: 'platinum_amulet',
    rewardItemQty: 1,
  },
  {
    id: 'exp_desert_sun_oath',
    title: 'Sun-Baked Oath',
    zone: 'north_desert',
    floor: 0,
    minLevel: 32,
    maxLevel: 60,
    targetMonsterIds: ['mummy_guardian', 'cyclops_titan'],
    targetCount: 12,
    objective: 'Subdue 12 Mummy Guardians or Cyclops Titans prowling the dunes.',
    rewardXp: 12800,
    rewardGold: 3450,
    rewardItemId: 'ankh_amulet',
    rewardItemQty: 1,
  },
  {
    id: 'exp_catacombs_vigil',
    title: 'Catacombs Vigil',
    zone: 'catacombs',
    floor: -4,
    minLevel: 36,
    maxLevel: 66,
    targetMonsterIds: ['spectral_knight', 'vampire_spawn'],
    targetCount: 14,
    objective: 'Banish 14 Spectral Knights or Vampire Spawn in the deep Catacombs.',
    rewardXp: 15600,
    rewardGold: 4200,
    rewardItemId: 'supreme_health_potion',
    rewardItemQty: 5,
  },
  {
    id: 'exp_hydra_surge',
    title: 'Hydra Surge',
    zone: 'venom_marsh',
    floor: 0,
    minLevel: 40,
    maxLevel: 72,
    targetMonsterIds: ['venom_hydra', 'reef_hydra'],
    targetCount: 8,
    objective: 'Fell 8 Venom Hydras or Reef Hydras threatening the coasts.',
    rewardXp: 18500,
    rewardGold: 5200,
    rewardItemId: 'supreme_mana_potion',
    rewardItemQty: 6,
  },
  {
    id: 'exp_drake_horizon',
    title: 'Drake Horizon',
    zone: 'frostpeak',
    floor: 0,
    minLevel: 45,
    maxLevel: 80,
    targetMonsterIds: ['frost_drake', 'dragon_hatchling'],
    targetCount: 10,
    objective: 'Slay 10 Frost Drakes or Dragon Hatchlings.',
    rewardXp: 23000,
    rewardGold: 6400,
    rewardItemId: 'dragon_shield',
    rewardItemQty: 1,
  },
  {
    id: 'exp_infernal_advance',
    title: 'Infernal Advance',
    zone: 'infernal_abyss',
    floor: -5,
    minLevel: 52,
    maxLevel: 95,
    targetMonsterIds: ['fire_imp', 'magma_golem', 'abyssal_fiend'],
    targetCount: 16,
    objective: 'Drive back 16 Fire Imps, Magma Golems, or Abyssal Fiends.',
    rewardXp: 31000,
    rewardGold: 8600,
    rewardItemId: 'dragon_amulet',
    rewardItemQty: 1,
  },
  {
    id: 'exp_warlord_reckoning',
    title: 'Warlord Reckoning',
    zone: 'darkwood_forest',
    floor: 0,
    minLevel: 58,
    maxLevel: 105,
    targetMonsterIds: ['aether_orc_warlord', 'orc_warlord', 'minotaur_overlord'],
    targetCount: 6,
    objective: 'Topple 6 Warlords commanding the outer legions.',
    rewardXp: 38000,
    rewardGold: 10500,
    rewardItemId: 'bright_sword',
    rewardItemQty: 1,
  },
  {
    id: 'exp_abyssal_crown',
    title: 'Crown of the Abyss',
    zone: 'infernal_abyss',
    floor: -5,
    minLevel: 70,
    maxLevel: 140,
    targetMonsterIds: ['shadow_demon', 'dread_executioner', 'arcane_sentinel'],
    targetCount: 12,
    objective: 'Conquer 12 Shadow Demons, Dread Executioners, or Arcane Sentinels.',
    rewardXp: 52000,
    rewardGold: 14000,
    rewardItemId: 'mastermind_shield',
    rewardItemQty: 1,
  },
];

export const DAILY_TASKS: RepeatableTaskDef[] = [
  {
    id: 'daily_patrol_eldoria',
    cadence: 'daily',
    title: 'Daily Border Patrol',
    zone: 'greenwood',
    minLevel: 1,
    targetMonsterIds: ['rat', 'forest_wolf', 'goblin_raider'],
    targetCount: 10,
    rewardXp: 900,
    rewardGold: 350,
    rewardItemId: 'health_potion',
    rewardItemQty: 4,
  },
  {
    id: 'daily_reef_bounty',
    cadence: 'daily',
    title: 'Daily Reef Bounty',
    zone: 'solis_shores',
    minLevel: 8,
    targetMonsterIds: ['sand_crab', 'corsair_deckhand', 'reef_stalker'],
    targetCount: 12,
    rewardXp: 2400,
    rewardGold: 780,
    rewardItemId: 'mana_potion',
    rewardItemQty: 4,
  },
  {
    id: 'daily_undead_purge',
    cadence: 'daily',
    title: 'Daily Tomb Purge',
    zone: 'ruins',
    minLevel: 18,
    targetMonsterIds: ['skeleton_warrior', 'mummy_guardian', 'crypt_ghoul'],
    targetCount: 15,
    rewardXp: 5200,
    rewardGold: 1450,
    rewardItemId: 'supreme_health_potion',
    rewardItemQty: 2,
  },
  {
    id: 'daily_abyss_watch',
    cadence: 'daily',
    title: 'Daily Abyss Watch',
    zone: 'infernal_abyss',
    minLevel: 40,
    targetMonsterIds: ['fire_imp', 'magma_golem', 'abyssal_fiend', 'shadow_demon'],
    targetCount: 14,
    rewardXp: 16000,
    rewardGold: 4200,
    rewardItemId: 'supreme_mana_potion',
    rewardItemQty: 4,
  },
  {
    id: 'daily_glacial_ridge_hunt',
    cadence: 'daily',
    title: 'Daily Glacial Ridge Patrol',
    zone: 'glacial_ridge',
    minLevel: 10,
    targetMonsterIds: ['snow_hare_fiend', 'glacial_frost_wolf', 'snow_stalker', 'rime_kobold_skirmisher'],
    targetCount: 12,
    rewardXp: 4600,
    rewardGold: 1600,
    rewardItemId: 'frost_shards_ammo',
    rewardItemQty: 25,
  },
  {
    id: 'daily_rimepeak_delve',
    cadence: 'daily',
    title: 'Daily Rimepeak Delve',
    zone: 'rimepeak_caverns',
    minLevel: 90,
    targetMonsterIds: ['crystalline_serpent', 'rimepeak_crystal_spider', 'frost_lich_acolyte'],
    targetCount: 14,
    rewardXp: 64000,
    rewardGold: 18500,
    rewardItemId: 'supreme_health_potion',
    rewardItemQty: 6,
  },
];

export const WEEKLY_TASKS: RepeatableTaskDef[] = [
  {
    id: 'weekly_cave_cleanser',
    cadence: 'weekly',
    title: 'Weekly Subterranean Campaign',
    zone: 'dark_cave',
    minLevel: 10,
    targetMonsterIds: ['orc_warrior', 'orc_shaman', 'giant_spider', 'minotaur_guard'],
    targetCount: 45,
    rewardXp: 14000,
    rewardGold: 4200,
    rewardItemId: 'ring_of_healing',
    rewardItemQty: 1,
  },
  {
    id: 'weekly_tidal_war',
    cadence: 'weekly',
    title: 'Weekly Tideguard Campaign',
    zone: 'solis_abyss',
    minLevel: 24,
    targetMonsterIds: ['abyssal_mermidon', 'siren_tidecaller', 'brine_golem', 'reef_hydra'],
    targetCount: 40,
    rewardXp: 28000,
    rewardGold: 8500,
    rewardItemId: 'platinum_amulet',
    rewardItemQty: 1,
  },
  {
    id: 'weekly_elder_hunt',
    cadence: 'weekly',
    title: 'Weekly Apex Monster Hunt',
    zone: 'catacombs',
    minLevel: 45,
    targetMonsterIds: ['frost_drake', 'venom_hydra', 'shadow_demon', 'dread_executioner'],
    targetCount: 30,
    rewardXp: 58000,
    rewardGold: 16500,
    rewardItemId: 'dragon_amulet',
    rewardItemQty: 1,
  },
  {
    id: 'weekly_frost_sovereign_campaign',
    cadence: 'weekly',
    title: 'Weekly Ice Continent Campaign',
    zone: 'frost_sanctum',
    minLevel: 70,
    targetMonsterIds: ['citadel_cryo_knight', 'frozen_valkyrie', 'sanctum_frost_templar', 'boreal_behemoth'],
    targetCount: 32,
    rewardXp: 135000,
    rewardGold: 36000,
    rewardItemId: 'frostheart_amulet',
    rewardItemQty: 1,
  },
];

export const WORLD_EVENTS: WorldEventDef[] = [
  {
    id: 'evt_crimson_tide',
    title: 'Crimson Tide Surge',
    zone: 'solis_abyss',
    floor: -2,
    description: 'Bioluminescent currents empower Sunken Reef creatures — double gold and bonus XP across the reef!',
    cycleMinutes: 60,
    activeMinutes: 15,
    offsetMinutes: 0,
    bonusXpMult: 1.35,
    bonusGoldMult: 1.6,
    featuredMonsterIds: ['sand_crab', 'abyssal_mermidon', 'reef_hydra'],
  },
  {
    id: 'evt_pharos_ambush',
    title: 'Pharos Caravan Ambush',
    zone: 'north_desert',
    floor: 0,
    description: 'Desert raiders gather beyond the Nile gates — extra XP and treasure drops for defenders!',
    cycleMinutes: 60,
    activeMinutes: 15,
    offsetMinutes: 20,
    bonusXpMult: 1.4,
    bonusGoldMult: 1.4,
    featuredMonsterIds: ['mummy_guardian', 'cyclops_titan'],
  },
  {
    id: 'evt_abyssal_rift',
    title: 'Abyssal Rift Convergence',
    zone: 'infernal_abyss',
    floor: -5,
    description: 'Deep cathedral rifts flare with ember magic — elite rewards for brave delving parties!',
    cycleMinutes: 60,
    activeMinutes: 15,
    offsetMinutes: 40,
    bonusXpMult: 1.5,
    bonusGoldMult: 1.5,
    featuredMonsterIds: ['fire_imp', 'magma_golem', 'shadow_demon'],
  },
  {
    id: 'evt_aurora_convergence',
    title: 'Boreal Aurora Surge',
    zone: 'glacial_ridge',
    floor: 0,
    description: 'Polar auroras ignite across the Ice Continent — bonus XP and winter treasure drops!',
    cycleMinutes: 60,
    activeMinutes: 15,
    offsetMinutes: 10,
    bonusXpMult: 1.45,
    bonusGoldMult: 1.5,
    featuredMonsterIds: ['glacial_frost_wolf', 'snow_stalker', 'glacial_jarl'],
  },
];

export function getUtcDayKey(nowMs = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function getUtcWeekKey(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const utcDay = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - utcDay);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getActiveWorldEvents(nowMs = Date.now()): ActiveWorldEvent[] {
  const minuteOfEpoch = nowMs / 60000;
  return WORLD_EVENTS.map((def) => {
    const pos = ((minuteOfEpoch - def.offsetMinutes) % def.cycleMinutes + def.cycleMinutes) % def.cycleMinutes;
    const active = pos < def.activeMinutes;
    const remainingSec = active ? Math.max(0, Math.round((def.activeMinutes - pos) * 60)) : 0;
    const startsInSec = active ? 0 : Math.max(0, Math.round((def.cycleMinutes - pos) * 60));
    return { def, active, remainingSec, startsInSec };
  });
}

export function computeActiveEventMultipliers(
  zone: ZoneId,
  floor: FloorId,
  nowMs = Date.now()
): { xpMult: number; goldMult: number; activeEventTitle: string | null } {
  const events = getActiveWorldEvents(nowMs);
  let xpMult = 1;
  let goldMult = 1;
  let activeEventTitle: string | null = null;
  for (const ev of events) {
    if (!ev.active) continue;
    if (ev.def.zone === zone && ev.def.floor === floor) {
      xpMult = Math.max(xpMult, ev.def.bonusXpMult);
      goldMult = Math.max(goldMult, ev.def.bonusGoldMult);
      activeEventTitle = ev.def.title;
    }
  }
  return { xpMult, goldMult, activeEventTitle };
}
