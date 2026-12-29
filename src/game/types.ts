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
/** A quest's category is the attribute its completion raises. */
export type AttributeCategory = AttributeKey;
export type ClassId = 'warrior' | 'scholar' | 'ranger' | 'guardian' | 'seeker';
export type ItemSlot = 'head' | 'chest' | 'cloak' | 'hands' | 'feet' | 'weapon' | 'ring' | 'title' | 'relic';
export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export type ItemCategory = 'equipment' | 'relic' | 'quest';

/** Quest instance kinds. Real-world quests (daily / weekly / custom) are self-reported and time-boxed. */
export type QuestKind = 'main' | 'daily' | 'weekly' | 'custom';
export type CustomTier = 'light' | 'standard' | 'ambitious' | 'great' | 'epic' | 'legendary';
export type GenderPresentation = 'feminine' | 'masculine' | 'androgynous';

/** Cosmetic character appearance chosen at creation (persisted; cosmetic only). */
export interface Appearance {
  presentation: GenderPresentation;
  skinTone: 0 | 1 | 2 | 3 | 4;
  hair: string;
  hairColor: 0 | 1 | 2 | 3 | 4;
  cloak: 0 | 1 | 2 | 3;
  patina: 0 | 1;
  /** Great helm visible (true) or off so face and hair show (false). */
  helm: boolean;
}

export interface ItemDef {
  id: string;
  name: string;
  slot: ItemSlot;
  category: ItemCategory;
  rarity: ItemRarity;
  description: string;
  lore?: string;
  icon: string; // small inline key understood by the Icon component
  starting?: boolean;
  hiddenInInventory?: boolean;
}

export interface InventoryEntry {
  owned: boolean;
  equipped: boolean;
  obtainedAt?: number;
  /** Stack size; 1 for unique gear. 0 while not owned. */
  count: number;
  /** False until a newly obtained item has been inspected (drives the NEW marker). */
  seen: boolean;
}

/** Real-world objective: self-reported counter (a simple checkbox is target 1). */
export interface RealObjectiveDef {
  id: string;
  text: string;
  target: number;
}

export interface JournalState {
  /** Quest shown by the HUD tracker (any quest id in `quests`), or null. */
  trackedQuestId: string | null;
  /** Local-time period keys of the journal's current instances: 'YYYY-MM-DD' and 'YYYY-Www'. */
  dayKey: string;
  weekKey: string;
  /** Last confirmed time per custom tier — enforces the anti-farming confirm cooldown. */
  customCooldowns: Partial<Record<CustomTier, number>>;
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
  /** Display category shown in the journal header (e.g. "Awakening District · Main Journey"). */
  category: string;
  /** Attribute raised when this quest is completed (its journal category). */
  attribute: AttributeCategory;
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

export type QuestStatus = 'available' | 'active' | 'completed' | 'expired' | 'abandoned';

export interface QuestState {
  status: QuestStatus;
  /** In-world quests: done flag per objective id. */
  objectives: Record<string, boolean>;
  optional: Record<string, boolean>;
  acceptedAt?: number;
  completedAt?: number;
  /** Set once rewards are paid; the hard guard against double-awarding XP. */
  rewardGranted: boolean;

  // ---- Phase 2: kind + real-world quest instance fields (daily / weekly / custom) ----
  kind: QuestKind;
  /** Attribute raised on completion (the quest's category). */
  category?: AttributeCategory;
  /** Snapshot of the real-world quest so history survives template edits. */
  title?: string;
  summary?: string;
  objectiveList?: RealObjectiveDef[];
  /** Current self-reported count per objective id, clamped to 0..target. */
  progress?: Record<string, number>;
  /** Rewards are recomputed from templateId / tier on load, never trusted from disk. */
  reward?: { xp: number; attribute: AttributeCategory; amount: number };
  /** Deadline (epoch ms): end of local day / ISO week, or the custom quest's chosen time. */
  deadlineAt?: number;
  /** Period key for generated instances: 'YYYY-MM-DD' (daily) or 'YYYY-Www' (weekly). */
  periodKey?: string;
  templateId?: string;
  tier?: CustomTier;
  createdAt?: number;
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
    /** Lifetime XP earned (never decreases). */
    xpTotal: number;
    attributes: Attributes;
    health: number;
    maxHealth: number;
    createdAt: number;
    appearance: Appearance;
  };
  quests: Record<string, QuestState>;
  journal: JournalState;
  inventory: Record<string, InventoryEntry>;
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
