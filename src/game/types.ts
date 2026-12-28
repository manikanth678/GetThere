export type Screen = 'title' | 'cinematic' | 'playing';
export type PauseTab =
  | 'character'
  | 'journal'
  | 'inventory'
  | 'skills'
  | 'map'
  | 'achievements'
  | 'settings'
  | 'save';

export type AttributeKey = 'strength' | 'intelligence' | 'dexterity' | 'endurance' | 'wisdom';
export type Attributes = Record<AttributeKey, number>;
export type ClassId = 'warrior' | 'scholar' | 'ranger' | 'guardian' | 'seeker';
export type ItemSlot = 'head' | 'chest' | 'cloak' | 'hands' | 'feet' | 'weapon' | 'ring' | 'title' | 'relic';
export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export interface ItemDef {
  id: string;
  name: string;
  slot: ItemSlot;
  rarity: ItemRarity;
  description: string;
  lore?: string;
  icon: string; // small inline key understood by the Icon component
  starting?: boolean;
  hiddenInInventory?: boolean;
}

export interface QuestObjectiveDef {
  id: string;
  text: string;
  kind: 'enter' | 'brazier' | 'shrine';
  target?: string;
  optional?: boolean;
}

export interface QuestDef {
  id: string;
  title: string;
  kind: 'main' | 'daily' | 'weekly' | 'side' | 'epic' | 'legendary';
  category: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  giver: string;
  location: string;
  summary: string;
  description: string;
  lore: string;
  objectives: QuestObjectiveDef[];
  optionalObjectives: QuestObjectiveDef[];
  reward: { xp: number; items: string[]; attribute?: AttributeKey; attributeAmount?: number };
}

export interface QuestState {
  status: 'available' | 'active' | 'completed';
  objectives: Record<string, boolean>;
  optional: Record<string, boolean>;
  acceptedAt?: number;
  completedAt?: number;
  /** Set once rewards are paid; the hard guard against double-awarding XP. */
  rewardGranted: boolean;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  icon: string;
}

export interface Settings {
  quality: 'high' | 'low';
  master: number;
  ambience: number;
  sfx: number;
  muted: boolean;
  sensitivity: number;
  invertY: boolean;
  showHud: boolean;
}

export interface PersistedState {
  version: number;
  character: {
    name: string;
    classId: ClassId;
    level: number;
    xp: number;
    attributes: Attributes;
    health: number;
    maxHealth: number;
  };
  quests: Record<string, QuestState>;
  inventory: Record<string, { owned: boolean; equipped: boolean; obtainedAt?: number }>;
  achievements: Record<string, number>;
  flags: {
    introSeen: boolean;
    visitedChapel: boolean;
    regionBannerSeen: boolean;
    questDialogSeen: boolean;
  };
  settings: Settings;
  stats: {
    playSeconds: number;
    distanceWalked: number;
    braziersLit: number;
    restsTaken: number;
    savesMade: number;
    gameStartedAt: number;
  };
}

export type CinematicKind =
  | 'opening'
  | 'awakening'
  | 'quest-accept'
  | 'quest-complete'
  | 'level-up'
  | 'region-unlock'
  | 'rest';

export interface CinematicState {
  kind: CinematicKind;
  id: number;
  title?: string;
  subtitle?: string;
  lines?: string[];
  skippable?: boolean;
}
