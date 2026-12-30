export type HudLayoutBucket = 'desktop' | 'mobile-portrait' | 'mobile-landscape';

export type HudPotionItemId =
  | 'health_potion'
  | 'greater_health_potion'
  | 'mana_potion'
  | 'greater_mana_potion';

export type HudWindowId =
  | 'win_inventory'
  | 'win_equipment'
  | 'win_backpack'
  | 'win_skills'
  | 'win_quests'
  | 'win_shop'
  | 'win_vault'
  | 'win_social'
  | 'win_settings';

export type HudElementId =
  | 'hero_status'
  | 'hp_bar'
  | 'mp_bar'
  | 'xp_bar'
  | 'food_bar'
  | 'target_frame'
  | 'top_actions'
  | 'minimap'
  | 'quest_tracker'
  | 'battle_list'
  | 'chat_window'
  | 'joystick'
  | 'action_bar'
  | 'perf_overlay'
  | 'game_clock'
  | 'potion_health_potion'
  | 'potion_greater_health_potion'
  | 'potion_mana_potion'
  | 'potion_greater_mana_potion'
  | 'quick_hotbar'
  | HudWindowId;

export interface HudElementLayout {
  id: HudElementId;
  x: number;
  y: number;
  w?: number;
  h?: number;
  size?: number;
  scale?: number;
  visible: boolean;
  minimized?: boolean;
  open?: boolean;
  zIndex: number;
}

export interface HudElementMeta {
  id: HudElementId;
  label: string;
  category: 'vitals' | 'hud' | 'potions' | 'windows';
  resizable?: boolean;
  scalable?: boolean;
  hideable?: boolean;
  minW?: number;
  maxW?: number;
  minH?: number;
  maxH?: number;
  minSize?: number;
  maxSize?: number;
  potionItemId?: HudPotionItemId;
}

export const AVAILABLE_POTION_IDS: HudPotionItemId[] = [
  'health_potion',
  'greater_health_potion',
  'mana_potion',
  'greater_mana_potion',
];

export const HUD_WINDOW_IDS: HudWindowId[] = [
  'win_inventory',
  'win_equipment',
  'win_backpack',
  'win_skills',
  'win_quests',
  'win_shop',
  'win_vault',
  'win_social',
  'win_settings',
];

export const HUD_ELEMENT_META: Record<HudElementId, HudElementMeta> = {
  hero_status: {
    id: 'hero_status',
    label: 'Character Status',
    category: 'vitals',
    resizable: true,
    hideable: true,
    minW: 150,
    maxW: 340,
  },
  hp_bar: {
    id: 'hp_bar',
    label: 'Health Bar',
    category: 'vitals',
    resizable: true,
    hideable: true,
    minW: 120,
    maxW: 360,
  },
  mp_bar: {
    id: 'mp_bar',
    label: 'Mana Bar',
    category: 'vitals',
    resizable: true,
    hideable: true,
    minW: 120,
    maxW: 360,
  },
  xp_bar: {
    id: 'xp_bar',
    label: 'Experience & %',
    category: 'vitals',
    resizable: true,
    hideable: true,
    minW: 130,
    maxW: 420,
  },
  food_bar: {
    id: 'food_bar',
    label: 'Food Timer & Quick Eat',
    category: 'vitals',
    resizable: true,
    hideable: true,
    minW: 150,
    maxW: 380,
  },
  target_frame: {
    id: 'target_frame',
    label: 'Target Frame',
    category: 'hud',
    resizable: true,
    hideable: true,
    minW: 170,
    maxW: 320,
  },
  top_actions: {
    id: 'top_actions',
    label: 'Quick Menu Bar',
    category: 'hud',
    scalable: true,
    hideable: false,
  },
  minimap: {
    id: 'minimap',
    label: 'Minimap',
    category: 'hud',
    resizable: true,
    hideable: true,
    minW: 140,
    maxW: 320,
  },
  quest_tracker: {
    id: 'quest_tracker',
    label: 'Quest Tracker',
    category: 'hud',
    resizable: true,
    hideable: true,
    minW: 156,
    maxW: 340,
  },
  battle_list: {
    id: 'battle_list',
    label: 'Battle List',
    category: 'hud',
    resizable: true,
    hideable: true,
    minW: 162,
    maxW: 340,
    minH: 130,
    maxH: 420,
  },
  chat_window: {
    id: 'chat_window',
    label: 'Chat Window',
    category: 'hud',
    resizable: true,
    hideable: true,
    minW: 220,
    maxW: 620,
    minH: 140,
    maxH: 380,
  },
  joystick: {
    id: 'joystick',
    label: 'Move Joystick',
    category: 'hud',
    scalable: true,
    hideable: true,
    minSize: 76,
    maxSize: 136,
  },
  action_bar: {
    id: 'action_bar',
    label: 'Spell & Action Bar',
    category: 'hud',
    scalable: true,
    hideable: false,
  },
  perf_overlay: {
    id: 'perf_overlay',
    label: 'FPS & Stats',
    category: 'hud',
    hideable: true,
  },
  game_clock: {
    id: 'game_clock',
    label: 'Day/Night Clock',
    category: 'hud',
    scalable: true,
    hideable: true,
  },
  potion_health_potion: {
    id: 'potion_health_potion',
    label: 'Health Potion',
    category: 'potions',
    scalable: true,
    hideable: true,
    minSize: 42,
    maxSize: 84,
    potionItemId: 'health_potion',
  },
  potion_greater_health_potion: {
    id: 'potion_greater_health_potion',
    label: 'Greater Health Potion',
    category: 'potions',
    scalable: true,
    hideable: true,
    minSize: 42,
    maxSize: 84,
    potionItemId: 'greater_health_potion',
  },
  potion_mana_potion: {
    id: 'potion_mana_potion',
    label: 'Mana Potion',
    category: 'potions',
    scalable: true,
    hideable: true,
    minSize: 42,
    maxSize: 84,
    potionItemId: 'mana_potion',
  },
  potion_greater_mana_potion: {
    id: 'potion_greater_mana_potion',
    label: 'Greater Mana Potion',
    category: 'potions',
    scalable: true,
    hideable: true,
    minSize: 42,
    maxSize: 84,
    potionItemId: 'greater_mana_potion',
  },
  quick_hotbar: {
    id: 'quick_hotbar',
    label: 'Quick Item Hotbar',
    category: 'potions',
    scalable: true,
    hideable: true,
  },
  win_inventory: {
    id: 'win_inventory',
    label: 'Inventory & Gear',
    category: 'windows',
    resizable: true,
    hideable: false,
    minW: 300,
    maxW: 860,
    minH: 260,
    maxH: 780,
  },
  win_equipment: {
    id: 'win_equipment',
    label: 'Equipment Window',
    category: 'windows',
    resizable: true,
    hideable: false,
    minW: 236,
    maxW: 480,
    minH: 260,
    maxH: 720,
  },
  win_backpack: {
    id: 'win_backpack',
    label: 'Backpack Window',
    category: 'windows',
    resizable: true,
    hideable: false,
    minW: 250,
    maxW: 640,
    minH: 240,
    maxH: 740,
  },
  win_skills: {
    id: 'win_skills',
    label: 'Skills & Spellbook',
    category: 'windows',
    resizable: true,
    hideable: false,
    minW: 270,
    maxW: 680,
    minH: 250,
    maxH: 760,
  },
  win_quests: {
    id: 'win_quests',
    label: 'Quest Log',
    category: 'windows',
    resizable: true,
    hideable: false,
    minW: 280,
    maxW: 720,
    minH: 260,
    maxH: 760,
  },
  win_shop: {
    id: 'win_shop',
    label: 'Armory & Shop',
    category: 'windows',
    resizable: true,
    hideable: false,
    minW: 280,
    maxW: 760,
    minH: 260,
    maxH: 760,
  },
  win_vault: {
    id: 'win_vault',
    label: 'Bank & Depot Vault',
    category: 'windows',
    resizable: true,
    hideable: false,
    minW: 280,
    maxW: 740,
    minH: 260,
    maxH: 760,
  },
  win_social: {
    id: 'win_social',
    label: 'Social & Guilds',
    category: 'windows',
    resizable: true,
    hideable: false,
    minW: 280,
    maxW: 720,
    minH: 260,
    maxH: 760,
  },
  win_settings: {
    id: 'win_settings',
    label: 'Settings & HUD',
    category: 'windows',
    resizable: true,
    hideable: false,
    minW: 280,
    maxW: 700,
    minH: 280,
    maxH: 780,
  },
};

export interface HudLayoutState {
  version: number;
  bucket: HudLayoutBucket;
  topZ: number;
  items: Record<HudElementId, HudElementLayout>;
}

const HUD_LAYOUT_VERSION = 1;
const STORAGE_PREFIX = 'er_hud_layout_v1_';

export function getHudPotionElementId(itemId: HudPotionItemId): HudElementId {
  return `potion_${itemId}` as HudElementId;
}

export function detectHudBucket(vw: number, vh: number): HudLayoutBucket {
  if (vw >= 1024 && vh >= 520) return 'desktop';
  if (vw > vh) return 'mobile-landscape';
  return 'mobile-portrait';
}

export function getDefaultHudLayout(
  bucket: HudLayoutBucket,
  vw: number,
  vh: number
): HudLayoutState {
  const safeW = Math.max(320, Math.round(vw));
  const safeH = Math.max(320, Math.round(vh));

  if (bucket === 'desktop') {
    const winW = Math.min(660, safeW - 40);
    const winH = Math.min(580, safeH - 80);
    const potY = safeH - 68;
    const items: Record<HudElementId, HudElementLayout> = {
      hero_status: { id: 'hero_status', x: 14, y: 14, w: 236, visible: true, minimized: false, zIndex: 20 },
      hp_bar: { id: 'hp_bar', x: 14, y: 78, w: 236, visible: true, zIndex: 20 },
      mp_bar: { id: 'mp_bar', x: 14, y: 112, w: 236, visible: true, zIndex: 20 },
      xp_bar: { id: 'xp_bar', x: 14, y: 146, w: 236, visible: true, zIndex: 20 },
      food_bar: { id: 'food_bar', x: 14, y: 180, w: 236, visible: true, zIndex: 20 },
      quest_tracker: { id: 'quest_tracker', x: 14, y: 218, w: 236, visible: true, minimized: false, zIndex: 21 },
      battle_list: { id: 'battle_list', x: 14, y: 412, w: 236, h: 224, visible: true, minimized: false, zIndex: 22 },
      perf_overlay: {
        id: 'perf_overlay',
        x: safeW >= 1280 ? 260 : 14,
        y: safeW >= 1280 ? 14 : safeH - 186,
        visible: true,
        zIndex: 22,
      },
      game_clock: {
        id: 'game_clock',
        x: safeW >= 1380 ? Math.round((safeW - 144) / 2) : Math.max(574, safeW - 566 - 148),
        y: 14,
        scale: 1,
        visible: true,
        zIndex: 23,
      },
      target_frame: { id: 'target_frame', x: Math.round((safeW - 236) / 2), y: 66, w: 236, visible: true, zIndex: 21 },
      top_actions: { id: 'top_actions', x: Math.max(270, safeW - 566), y: 14, scale: 1, visible: true, zIndex: 24 },
      minimap: { id: 'minimap', x: safeW - 216, y: 66, w: 202, visible: true, minimized: false, zIndex: 23 },
      joystick: { id: 'joystick', x: 16, y: safeH - 118, size: 100, scale: 1, visible: true, zIndex: 20 },
      potion_health_potion: { id: 'potion_health_potion', x: 132, y: potY, size: 52, visible: true, zIndex: 25 },
      potion_greater_health_potion: { id: 'potion_greater_health_potion', x: 190, y: potY, size: 52, visible: true, zIndex: 25 },
      potion_mana_potion: { id: 'potion_mana_potion', x: 248, y: potY, size: 52, visible: true, zIndex: 25 },
      potion_greater_mana_potion: { id: 'potion_greater_mana_potion', x: 306, y: potY, size: 52, visible: true, zIndex: 25 },
      quick_hotbar: { id: 'quick_hotbar', x: 132, y: Math.max(40, potY - 56), scale: 1, visible: false, zIndex: 25 },
      chat_window: {
        id: 'chat_window',
        x: Math.round((safeW - 430) / 2),
        y: safeH - 156,
        w: 430,
        h: 142,
        visible: true,
        minimized: false,
        zIndex: 24,
      },
      action_bar: {
        id: 'action_bar',
        x: Math.max(safeW - 344, Math.round(safeW / 2 + 225)),
        y: safeH - 182,
        scale: 1,
        visible: true,
        zIndex: 25,
      },
      win_inventory: {
        id: 'win_inventory',
        x: Math.round((safeW - winW) / 2),
        y: 74,
        w: winW,
        h: winH,
        visible: true,
        open: false,
        minimized: false,
        zIndex: 42,
      },
      win_equipment: {
        id: 'win_equipment',
        x: Math.max(266, Math.round(safeW * 0.2)),
        y: 80,
        w: 278,
        h: Math.min(520, safeH - 120),
        visible: true,
        open: false,
        minimized: false,
        zIndex: 43,
      },
      win_backpack: {
        id: 'win_backpack',
        x: Math.min(safeW - 390, Math.round(safeW * 0.2) + 292),
        y: 80,
        w: 368,
        h: Math.min(520, safeH - 120),
        visible: true,
        open: false,
        minimized: false,
        zIndex: 44,
      },
      win_skills: {
        id: 'win_skills',
        x: Math.min(safeW - 410, Math.round(safeW * 0.56)),
        y: 96,
        w: 390,
        h: Math.min(500, safeH - 140),
        visible: true,
        open: false,
        minimized: false,
        zIndex: 45,
      },
      win_quests: {
        id: 'win_quests',
        x: Math.round((safeW - 560) / 2),
        y: 84,
        w: Math.min(560, safeW - 40),
        h: Math.min(540, safeH - 120),
        visible: true,
        open: false,
        minimized: false,
        zIndex: 46,
      },
      win_shop: {
        id: 'win_shop',
        x: Math.round((safeW - 600) / 2),
        y: 84,
        w: Math.min(600, safeW - 40),
        h: Math.min(560, safeH - 120),
        visible: true,
        open: false,
        minimized: false,
        zIndex: 47,
      },
      win_vault: {
        id: 'win_vault',
        x: Math.round((safeW - 580) / 2),
        y: 84,
        w: Math.min(580, safeW - 40),
        h: Math.min(540, safeH - 120),
        visible: true,
        open: false,
        minimized: false,
        zIndex: 48,
      },
      win_social: {
        id: 'win_social',
        x: Math.round((safeW - 560) / 2),
        y: 84,
        w: Math.min(560, safeW - 40),
        h: Math.min(540, safeH - 120),
        visible: true,
        open: false,
        minimized: false,
        zIndex: 49,
      },
      win_settings: {
        id: 'win_settings',
        x: Math.round((safeW - 540) / 2),
        y: 78,
        w: Math.min(540, safeW - 40),
        h: Math.min(580, safeH - 110),
        visible: true,
        open: false,
        minimized: false,
        zIndex: 50,
      },
    };
    return clampLayoutState({ version: HUD_LAYOUT_VERSION, bucket, topZ: 52, items }, safeW, safeH);
  }

  if (bucket === 'mobile-landscape') {
    const winW = Math.min(480, safeW - 28);
    const winH = Math.min(340, safeH - 52);
    const potY = safeH - 54;
    const items: Record<HudElementId, HudElementLayout> = {
      hero_status: { id: 'hero_status', x: 8, y: 6, w: 192, visible: true, minimized: false, zIndex: 20 },
      hp_bar: { id: 'hp_bar', x: 8, y: 58, w: 136, visible: true, zIndex: 20 },
      mp_bar: { id: 'mp_bar', x: 148, y: 58, w: 136, visible: true, zIndex: 20 },
      xp_bar: { id: 'xp_bar', x: 8, y: 88, w: 276, visible: true, zIndex: 20 },
      food_bar: { id: 'food_bar', x: 8, y: 118, w: 276, visible: true, zIndex: 20 },
      quest_tracker: { id: 'quest_tracker', x: 8, y: 152, w: 176, visible: true, minimized: true, zIndex: 21 },
      battle_list: { id: 'battle_list', x: 8, y: 186, w: 176, h: 170, visible: true, minimized: true, zIndex: 22 },
      perf_overlay: { id: 'perf_overlay', x: 8, y: 220, visible: true, zIndex: 22 },
      game_clock: { id: 'game_clock', x: Math.max(198, safeW - 294), y: 46, scale: 0.92, visible: true, zIndex: 23 },
      target_frame: { id: 'target_frame', x: 300, y: 6, w: 184, visible: true, zIndex: 21 },
      top_actions: { id: 'top_actions', x: Math.max(420, safeW - 394), y: 6, scale: 0.92, visible: true, zIndex: 24 },
      minimap: { id: 'minimap', x: safeW - 154, y: 46, w: 146, visible: true, minimized: false, zIndex: 23 },
      joystick: { id: 'joystick', x: 10, y: safeH - 104, size: 92, scale: 1, visible: true, zIndex: 20 },
      potion_health_potion: { id: 'potion_health_potion', x: 114, y: potY, size: 46, visible: true, zIndex: 25 },
      potion_greater_health_potion: { id: 'potion_greater_health_potion', x: 164, y: potY, size: 46, visible: true, zIndex: 25 },
      potion_mana_potion: { id: 'potion_mana_potion', x: 214, y: potY, size: 46, visible: true, zIndex: 25 },
      potion_greater_mana_potion: { id: 'potion_greater_mana_potion', x: 264, y: potY, size: 46, visible: true, zIndex: 25 },
      quick_hotbar: { id: 'quick_hotbar', x: 114, y: Math.max(40, potY - 48), scale: 0.9, visible: false, zIndex: 25 },
      chat_window: {
        id: 'chat_window',
        x: 320,
        y: safeH - 44,
        w: Math.min(310, Math.max(220, safeW - 560)),
        h: 164,
        visible: true,
        minimized: true,
        zIndex: 24,
      },
      action_bar: {
        id: 'action_bar',
        x: Math.max(326, safeW - 296),
        y: safeH - 148,
        scale: 0.9,
        visible: true,
        zIndex: 25,
      },
      win_inventory: { id: 'win_inventory', x: Math.round((safeW - winW) / 2), y: 42, w: winW, h: winH, visible: true, open: false, minimized: false, zIndex: 42 },
      win_equipment: { id: 'win_equipment', x: 24, y: 42, w: 272, h: winH, visible: true, open: false, minimized: false, zIndex: 43 },
      win_backpack: { id: 'win_backpack', x: Math.max(40, safeW - 344), y: 42, w: 320, h: winH, visible: true, open: false, minimized: false, zIndex: 44 },
      win_skills: { id: 'win_skills', x: Math.round((safeW - 360) / 2), y: 42, w: 360, h: winH, visible: true, open: false, minimized: false, zIndex: 45 },
      win_quests: { id: 'win_quests', x: Math.round((safeW - winW) / 2), y: 42, w: winW, h: winH, visible: true, open: false, minimized: false, zIndex: 46 },
      win_shop: { id: 'win_shop', x: Math.round((safeW - winW) / 2), y: 42, w: winW, h: winH, visible: true, open: false, minimized: false, zIndex: 47 },
      win_vault: { id: 'win_vault', x: Math.round((safeW - winW) / 2), y: 42, w: winW, h: winH, visible: true, open: false, minimized: false, zIndex: 48 },
      win_social: { id: 'win_social', x: Math.round((safeW - winW) / 2), y: 42, w: winW, h: winH, visible: true, open: false, minimized: false, zIndex: 49 },
      win_settings: { id: 'win_settings', x: Math.round((safeW - winW) / 2), y: 42, w: winW, h: winH, visible: true, open: false, minimized: false, zIndex: 50 },
    };
    return clampLayoutState({ version: HUD_LAYOUT_VERSION, bucket, topZ: 52, items }, safeW, safeH);
  }

  // Mobile Portrait (default e.g. 390x844)
  const leftW = Math.min(184, Math.max(154, Math.floor((safeW - 24) * 0.48)));
  const rightColX = leftW + 16;
  const miniW = Math.min(164, safeW - rightColX - 8);
  const winW = Math.min(460, safeW - 16);
  const winH = Math.min(540, safeH - 108);
  const potY = safeH - 196;
  const items: Record<HudElementId, HudElementLayout> = {
    hero_status: { id: 'hero_status', x: 8, y: 8, w: leftW, visible: true, minimized: false, zIndex: 20 },
    hp_bar: { id: 'hp_bar', x: 8, y: 66, w: leftW, visible: true, zIndex: 20 },
    mp_bar: { id: 'mp_bar', x: 8, y: 98, w: leftW, visible: true, zIndex: 20 },
    xp_bar: { id: 'xp_bar', x: 8, y: 130, w: leftW, visible: true, zIndex: 20 },
    food_bar: { id: 'food_bar', x: 8, y: 162, w: leftW, visible: true, zIndex: 20 },
    quest_tracker: { id: 'quest_tracker', x: 8, y: 198, w: leftW, visible: true, minimized: true, zIndex: 21 },
    battle_list: { id: 'battle_list', x: 8, y: 236, w: leftW, h: 196, visible: true, minimized: true, zIndex: 22 },
    perf_overlay: { id: 'perf_overlay', x: 8, y: 274, visible: true, zIndex: 22 },
    game_clock: { id: 'game_clock', x: Math.max(8, safeW - 134), y: 268, scale: 0.92, visible: true, zIndex: 23 },
    top_actions: { id: 'top_actions', x: Math.max(rightColX - 24, safeW - 216), y: 8, scale: 1, visible: true, zIndex: 24 },
    minimap: { id: 'minimap', x: safeW - miniW - 8, y: 82, w: miniW, visible: true, minimized: false, zIndex: 23 },
    target_frame: { id: 'target_frame', x: Math.round((safeW - 208) / 2), y: safeH - 254, w: 208, visible: true, zIndex: 21 },
    joystick: { id: 'joystick', x: 8, y: safeH - 110, size: 96, scale: 1, visible: true, zIndex: 20 },
    potion_health_potion: { id: 'potion_health_potion', x: 8, y: potY, size: 46, visible: true, zIndex: 25 },
    potion_mana_potion: { id: 'potion_mana_potion', x: 58, y: potY, size: 46, visible: true, zIndex: 25 },
    potion_greater_health_potion: { id: 'potion_greater_health_potion', x: 108, y: potY, size: 46, visible: true, zIndex: 25 },
    potion_greater_mana_potion: { id: 'potion_greater_mana_potion', x: 158, y: potY, size: 46, visible: true, zIndex: 25 },
    quick_hotbar: { id: 'quick_hotbar', x: 8, y: Math.max(40, potY - 48), scale: 0.9, visible: false, zIndex: 25 },
    chat_window: {
      id: 'chat_window',
      x: 8,
      y: safeH - 306,
      w: Math.min(320, safeW - 16),
      h: 178,
      visible: true,
      minimized: true,
      zIndex: 24,
    },
    action_bar: {
      id: 'action_bar',
      x: Math.max(114, safeW - 248),
      y: safeH - 146,
      scale: safeW < 380 ? 0.82 : 0.85,
      visible: true,
      zIndex: 25,
    },
    win_inventory: { id: 'win_inventory', x: 8, y: 54, w: winW, h: winH, visible: true, open: false, minimized: false, zIndex: 42 },
    win_equipment: { id: 'win_equipment', x: 8, y: 54, w: Math.min(300, winW), h: Math.min(480, winH), visible: true, open: false, minimized: false, zIndex: 43 },
    win_backpack: { id: 'win_backpack', x: 8, y: 110, w: Math.min(350, winW), h: Math.min(440, winH), visible: true, open: false, minimized: false, zIndex: 44 },
    win_skills: { id: 'win_skills', x: 8, y: 60, w: winW, h: Math.min(480, winH), visible: true, open: false, minimized: false, zIndex: 45 },
    win_quests: { id: 'win_quests', x: 8, y: 60, w: winW, h: winH, visible: true, open: false, minimized: false, zIndex: 46 },
    win_shop: { id: 'win_shop', x: 8, y: 56, w: winW, h: winH, visible: true, open: false, minimized: false, zIndex: 47 },
    win_vault: { id: 'win_vault', x: 8, y: 56, w: winW, h: winH, visible: true, open: false, minimized: false, zIndex: 48 },
    win_social: { id: 'win_social', x: 8, y: 56, w: winW, h: winH, visible: true, open: false, minimized: false, zIndex: 49 },
    win_settings: { id: 'win_settings', x: 8, y: 54, w: winW, h: winH, visible: true, open: false, minimized: false, zIndex: 50 },
  };
  return clampLayoutState({ version: HUD_LAYOUT_VERSION, bucket, topZ: 52, items }, safeW, safeH);
}

export function clampHudElementLayout(
  item: HudElementLayout,
  vw: number,
  vh: number
): HudElementLayout {
  const meta = HUD_ELEMENT_META[item.id];
  const safeW = Math.max(320, Math.round(vw));
  const safeH = Math.max(320, Math.round(vh));
  const next: HudElementLayout = { ...item };

  if (meta?.minW && next.w !== undefined) {
    const maxAllowedW = Math.min(meta.maxW ?? safeW, safeW - 8);
    next.w = Math.max(Math.min(meta.minW, maxAllowedW), Math.min(maxAllowedW, Math.round(next.w)));
  }
  if (meta?.minH && next.h !== undefined) {
    const maxAllowedH = Math.min(meta.maxH ?? safeH, safeH - 16);
    next.h = Math.max(Math.min(meta.minH, maxAllowedH), Math.min(maxAllowedH, Math.round(next.h)));
  }
  if (meta?.minSize && next.size !== undefined) {
    next.size = Math.max(meta.minSize, Math.min(meta.maxSize ?? 140, Math.round(next.size)));
  }

  const scale = next.scale ?? 1;
  const approxW =
    next.size !== undefined
      ? next.size * scale
      : next.w !== undefined
      ? next.w
      : item.id === 'top_actions'
      ? (safeW >= 1024 ? 562 : safeW >= 640 ? 416 : 208) * scale
      : item.id === 'action_bar'
      ? (safeW >= 1024 ? 336 : 272) * scale
      : item.id === 'game_clock'
      ? 144 * scale
      : item.id === 'quick_hotbar'
      ? 230 * scale
      : item.id === 'perf_overlay'
      ? (safeW >= 1280 ? 316 : 280)
      : 160;
  const approxH =
    next.minimized
      ? 44
      : next.h !== undefined
      ? next.h
      : next.size !== undefined
      ? next.size * scale
      : item.id === 'minimap'
      ? (next.w ?? 202) + 52
      : item.id === 'action_bar'
      ? (safeW >= 1024 ? 174 : 156) * scale
      : item.id === 'quick_hotbar'
      ? 46 * scale
      : item.id === 'top_actions'
      ? (safeW >= 640 ? 44 : 68) * scale
      : item.id === 'perf_overlay'
      ? 48
      : item.id === 'quest_tracker'
      ? 160
      : item.id === 'target_frame'
      ? 84
      : item.id === 'hero_status'
      ? 60
      : 40;

  const maxX = Math.max(4, safeW - Math.round(approxW) - 4);
  const maxY = Math.max(4, safeH - Math.round(approxH) - 4);

  next.x = Math.max(4, Math.min(maxX, Math.round(next.x)));
  next.y = Math.max(4, Math.min(maxY, Math.round(next.y)));
  return next;
}

export function clampLayoutState(
  state: HudLayoutState,
  vw: number,
  vh: number
): HudLayoutState {
  const nextItems = { ...state.items };
  for (const key of Object.keys(nextItems) as HudElementId[]) {
    nextItems[key] = clampHudElementLayout(nextItems[key], vw, vh);
  }
  if (
    state.bucket === 'desktop' &&
    nextItems.game_clock &&
    nextItems.top_actions &&
    nextItems.game_clock.y < 60 &&
    nextItems.top_actions.y < 60 &&
    nextItems.game_clock.x >= 500
  ) {
    const clockMaxX = Math.max(264, nextItems.top_actions.x - 140);
    if (nextItems.game_clock.x > clockMaxX) {
      nextItems.game_clock = { ...nextItems.game_clock, x: clockMaxX };
    }
  }
  return {
    ...state,
    items: nextItems,
  };
}

export function loadHudLayout(
  bucket: HudLayoutBucket,
  vw: number,
  vh: number
): HudLayoutState {
  const defaults = getDefaultHudLayout(bucket, vw, vh);
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${bucket}`);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<HudLayoutState> | null;
    if (!parsed || typeof parsed !== 'object' || !parsed.items) return defaults;

    const hadFoodBar = Boolean(parsed.items.food_bar);
    const mergedItems: Record<HudElementId, HudElementLayout> = { ...defaults.items };
    for (const key of Object.keys(defaults.items) as HudElementId[]) {
      const saved = parsed.items[key];
      if (saved && typeof saved === 'object') {
        const shiftY =
          !hadFoodBar && (key === 'quest_tracker' || key === 'battle_list' || key === 'perf_overlay') &&
          typeof saved.y === 'number' &&
          saved.y <= defaults.items.food_bar.y + 38
            ? 36
            : 0;
        mergedItems[key] = {
          ...defaults.items[key],
          x: typeof saved.x === 'number' && Number.isFinite(saved.x) ? saved.x : defaults.items[key].x,
          y:
            typeof saved.y === 'number' && Number.isFinite(saved.y)
              ? saved.y + shiftY
              : defaults.items[key].y,
          w: typeof saved.w === 'number' && Number.isFinite(saved.w) ? saved.w : defaults.items[key].w,
          h: typeof saved.h === 'number' && Number.isFinite(saved.h) ? saved.h : defaults.items[key].h,
          size: typeof saved.size === 'number' && Number.isFinite(saved.size) ? saved.size : defaults.items[key].size,
          scale: typeof saved.scale === 'number' && Number.isFinite(saved.scale) ? saved.scale : defaults.items[key].scale,
          visible: typeof saved.visible === 'boolean' ? saved.visible : defaults.items[key].visible,
          minimized: typeof saved.minimized === 'boolean' ? saved.minimized : defaults.items[key].minimized,
          open: typeof saved.open === 'boolean' ? saved.open : defaults.items[key].open,
          zIndex: typeof saved.zIndex === 'number' && Number.isFinite(saved.zIndex) ? saved.zIndex : defaults.items[key].zIndex,
        };
      }
    }

    const maxZ = Math.max(
      52,
      ...Object.values(mergedItems).map((it) => (typeof it.zIndex === 'number' ? it.zIndex : 20))
    );
    return clampLayoutState(
      {
        version: HUD_LAYOUT_VERSION,
        bucket,
        topZ: Math.min(76, maxZ + 1),
        items: mergedItems,
      },
      vw,
      vh
    );
  } catch {
    return defaults;
  }
}

export function saveHudLayout(state: HudLayoutState): void {
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${state.bucket}`, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function clearAllSavedHudLayouts(): void {
  try {
    window.localStorage.removeItem(`${STORAGE_PREFIX}desktop`);
    window.localStorage.removeItem(`${STORAGE_PREFIX}mobile-portrait`);
    window.localStorage.removeItem(`${STORAGE_PREFIX}mobile-landscape`);
  } catch {
    // ignore
  }
}
