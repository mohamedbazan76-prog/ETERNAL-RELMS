import type {
  CharacterAppearance,
  CharacterData,
  EquipmentMap,
  SkillEntry,
  SkillMap,
  VocationId,
  ZoneId,
} from './gameData.ts';

export type PortalRoute =
  | '/'
  | '/news'
  | '/register'
  | '/login'
  | '/account'
  | '/characters'
  | '/highscores'
  | '/guilds'
  | '/world'
  | '/creatures'
  | '/items'
  | '/quests'
  | '/support'
  | '/admin'
  | '/play';

export type AccountRole = 'player' | 'admin';

export interface AccountSecuritySettings {
  loginAlerts: boolean;
  recoveryHintSet: boolean;
  lastPasswordChangeAt: number | null;
}

export interface PublicAccount {
  id: string;
  email: string;
  username: string;
  role: AccountRole;
  emailVerified: boolean;
  googleLinked: boolean;
  maxCharacters: number;
  createdAt: number;
  lastLoginAt: number | null;
  lastLoginIp: string | null;
  bannedUntil: number | null;
  banReason: string | null;
  security: AccountSecuritySettings;
}

export interface CharacterPortalMeta {
  accountId: string | null;
  createdAt: number;
  lastLoginAt: number;
  fist: SkillEntry;
  deaths: number;
  monstersKilled: number;
  lastDeathAt: number | null;
  lastKiller: string | null;
  banReason?: string | null;
  bannedUntil?: number | null;
}

export interface AccountCharacterSummary {
  id: string;
  name: string;
  vocation: VocationId;
  level: number;
  xp: number;
  zone: ZoneId;
  floor?: number;
  guildId: string;
  guildTag?: string;
  guildName?: string;
  appearance?: CharacterAppearance;
  online: boolean;
  createdAt: number;
  lastLoginAt: number;
  achievementsCount: number;
  achievementPoints: number;
  fistLevel: number;
  deaths?: number;
  monstersKilled?: number;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  points: number;
}

export interface PublicCharacterProfile {
  id: string;
  name: string;
  vocation: VocationId;
  level: number;
  xp: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  zone: ZoneId;
  floor?: number;
  appearance?: CharacterAppearance;
  skills: SkillMap & { fist: SkillEntry };
  equipment: EquipmentMap;
  achievements: AchievementDef[];
  achievementPoints: number;
  completedQuestsCount: number;
  deaths: number;
  monstersKilled: number;
  lastDeathAt: number | null;
  lastKiller: string | null;
  guild: {
    id: string;
    name: string;
    tag: string;
    rank: 'leader' | 'officer' | 'member';
  } | null;
  online: boolean;
  createdAt: number;
  lastLoginAt: number;
}

export type HighscoreCategory =
  | 'experience'
  | 'level'
  | 'magic'
  | 'sword'
  | 'axe'
  | 'club'
  | 'distance'
  | 'shielding'
  | 'fishing'
  | 'fist'
  | 'achievements';

export interface AuditLogEntry {
  id: string;
  timestamp: number;
  event: string;
  actor: string;
  detail: string;
  severity: 'info' | 'warn' | 'security';
  category?: string;
  loginMethod?: string;
  isNewAccount?: boolean;
  isAdminNotification?: boolean;
  maskedAccount?: string;
}

export interface AdminPlayerNotificationSummary {
  newAccountsToday: number;
  nonAdminLoginsToday: number;
  guestCreatesToday: number;
  totalAlertsToday: number;
  recentAlerts: AuditLogEntry[];
}

export interface HighscoreEntry {
  rank: number;
  characterId: string;
  name: string;
  vocation: VocationId;
  level: number;
  xp: number;
  score: number;
  scoreLabel: string;
  guildName?: string;
  guildTag?: string;
  online: boolean;
  world: string;
}

export interface NewsArticle {
  id: string;
  title: string;
  category: 'Update' | 'World Event' | 'Patch Notes' | 'Community';
  summary: string;
  content: string;
  author: string;
  publishedAt: number;
  updatedAt: number;
  pinned?: boolean;
}

export type GuildRank = 'leader' | 'officer' | 'member';

export interface PortalGuildMember {
  charId: string;
  charName: string;
  vocation: VocationId;
  level: number;
  rank: GuildRank;
  joinedAt: number;
  online?: boolean;
}

export interface PortalGuildInvite {
  charId: string;
  charName: string;
  invitedBy: string;
  createdAt: number;
}

export interface PortalGuild {
  id: string;
  name: string;
  tag: string;
  description: string;
  motto: string;
  leaderCharId: string;
  leaderName: string;
  createdAt: number;
  updatedAt: number;
  members: PortalGuildMember[];
  invites: PortalGuildInvite[];
  totalLevel?: number;
  averageLevel?: number;
}

export interface SupportTicket {
  id: string;
  accountId: string | null;
  authorName: string;
  contactEmail: string;
  category: 'Account' | 'Gameplay' | 'Bug Report' | 'Payment / Billing' | 'Player Report';
  subject: string;
  message: string;
  status: 'open' | 'answered' | 'closed';
  adminReply?: string;
  createdAt: number;
  updatedAt: number;
}

export interface WorldServerConfig {
  worldName: string;
  maxCharactersPerAccount: number;
  xpRate: number;
  lootRate: number;
  respawnRate?: number;
  dayNightCycleSeconds?: number;
  shipTravelFee: number;
  pvpMode: 'Optional PvP' | 'Open PvP' | 'Hardcore PvP';
  motd: string;
  registrationsOpen: boolean;
  maintenanceMode: boolean;
}

export interface RealmSummary {
  worldName: string;
  playersOnline: number;
  activeMonsters: number;
  worldLootBags: number;
  tradeHistoryCount: number;
  totalAccounts: number;
  totalCharacters: number;
  totalGuilds: number;
  pvpMode: string;
  xpRate: number;
  lootRate: number;
  respawnRate?: number;
  dayNightCycleSeconds?: number;
  shipTravelFee: number;
  motd: string;
  maintenanceMode: boolean;
  registrationsOpen: boolean;
  recentNews: NewsArticle[];
}

export const ACHIEVEMENT_CATALOG: AchievementDef[] = [
  { id: 'ach_lv2', title: 'Apprentice of Eldoria', description: 'Reach Experience Level 2.', points: 10 },
  { id: 'ach_lv5', title: 'Seasoned Adventurer', description: 'Reach Experience Level 5.', points: 20 },
  { id: 'ach_lv10', title: 'Vanguard Hero', description: 'Reach Experience Level 10.', points: 40 },
  { id: 'ach_lv20', title: 'Legend of the Realm', description: 'Reach Experience Level 20.', points: 80 },
  { id: 'ach_quest_rat', title: 'Gatekeeper', description: 'Complete the Clear Eldoria Outskirts quest.', points: 15 },
  { id: 'ach_quest_wolf', title: 'Greenwood Tracker', description: 'Complete the Mire & Ironjaw Threat quest.', points: 25 },
  { id: 'ach_quest_ruins', title: 'Necropolis Purifier', description: 'Complete the Silence the Ashen Necropolis quest.', points: 40 },
  { id: 'ach_quest_cavern', title: 'Wyrmbane Veteran', description: 'Complete the Trial of Embercrag Cavern quest.', points: 75 },
  { id: 'ach_martial', title: 'Master of Arms', description: 'Train Sword, Axe, Club, Distance, or Magic to Level 20+.', points: 30 },
  { id: 'ach_guild', title: 'Sworn Banner', description: 'Join or lead an official Eternal Realms Guild.', points: 15 },
  { id: 'ach_wealth', title: 'Royal Patron', description: 'Hold at least 1,000 gold across purse and Royal Bank.', points: 20 },
  { id: 'ach_blessed', title: 'Sanctified Soul', description: 'Carry 3 or more sacred temple blessings.', points: 25 },
  { id: 'ach_angler', title: 'River Angler', description: 'Train Fishing skill to Level 15 or higher.', points: 15 },
];

export function evaluateAchievements(char: CharacterData): {
  unlocked: AchievementDef[];
  points: number;
  completedQuestsCount: number;
} {
  const unlockedIds = new Set<string>();
  if (char.level >= 2) unlockedIds.add('ach_lv2');
  if (char.level >= 5) unlockedIds.add('ach_lv5');
  if (char.level >= 10) unlockedIds.add('ach_lv10');
  if (char.level >= 20) unlockedIds.add('ach_lv20');

  let completedQuestsCount = 0;
  for (const [qid, qp] of Object.entries(char.quests || {})) {
    if (qp?.claimed || qp?.status === 'completed') {
      completedQuestsCount += 1;
      if (qid === 'pest_control') unlockedIds.add('ach_quest_rat');
      if (qid === 'greenwood_hunt') unlockedIds.add('ach_quest_wolf');
      if (qid === 'ruins_purge') unlockedIds.add('ach_quest_ruins');
      if (qid === 'cavern_depths') unlockedIds.add('ach_quest_cavern');
    }
  }

  const sk = char.skills;
  if (
    sk &&
    (sk.sword?.level >= 20 ||
      sk.axe?.level >= 20 ||
      sk.club?.level >= 20 ||
      sk.distance?.level >= 20 ||
      sk.magic?.level >= 15)
  ) {
    unlockedIds.add('ach_martial');
  }
  if (sk?.fishing?.level >= 15) unlockedIds.add('ach_angler');
  if (char.guildId && char.guildId.length > 0) unlockedIds.add('ach_guild');
  if ((char.gold || 0) + (char.bankGold || 0) >= 1000) unlockedIds.add('ach_wealth');
  if ((char.blessings || 0) >= 3) unlockedIds.add('ach_blessed');

  const unlocked = ACHIEVEMENT_CATALOG.filter((a) => unlockedIds.has(a.id));
  const points = unlocked.reduce((sum, a) => sum + a.points, 0);
  return { unlocked, points, completedQuestsCount };
}
