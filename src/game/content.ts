import type {
  AchievementDef,
  Appearance,
  AttributeKey,
  Attributes,
  ClassId,
  CustomTier,
  ItemDef,
  ItemSlot,
  JournalState,
  PersistedState,
  QuestDef,
  QuestState,
} from './types';

export const SAVE_VERSION = 2;

/** Default look for saves migrated from v1 (helm on = the Phase 1 knight look) and new characters. */
export const DEFAULT_APPEARANCE: Appearance = {
  presentation: 'masculine',
  skinTone: 1,
  hair: 'short',
  hairColor: 0,
  cloak: 0,
  patina: 0,
  helm: true,
};

export const HOUR_MS = 3_600_000;
export const DAY_MS = 86_400_000;

export interface CustomTierDef {
  id: CustomTier;
  label: string;
  xp: number;
  attributeGain: number;
  minObjectives: number;
  maxObjectives: number;
  /** Deadline must fall between createdAt + minDeadlineMs and createdAt + maxDeadlineMs. */
  minDeadlineMs: number;
  maxDeadlineMs: number;
  /** Minimum time between confirmations of two custom quests of this tier. */
  cooldownMs: number;
}

/**
 * Custom quest tiers (Q11). Rewards are always recomputed from the tier id, never trusted from a save.
 * Anti-farming: per-tier confirm cooldown here + MAX_ACTIVE_CUSTOM_QUESTS below + tier objective/deadline shape.
 */
export const CUSTOM_TIERS: Record<CustomTier, CustomTierDef> = {
  light: { id: 'light', label: 'Light', xp: 50, attributeGain: 1, minObjectives: 1, maxObjectives: 5, minDeadlineMs: HOUR_MS, maxDeadlineMs: 90 * DAY_MS, cooldownMs: 24 * HOUR_MS },
  standard: { id: 'standard', label: 'Standard', xp: 100, attributeGain: 1, minObjectives: 1, maxObjectives: 5, minDeadlineMs: HOUR_MS, maxDeadlineMs: 90 * DAY_MS, cooldownMs: 24 * HOUR_MS },
  ambitious: { id: 'ambitious', label: 'Ambitious', xp: 250, attributeGain: 1, minObjectives: 1, maxObjectives: 5, minDeadlineMs: HOUR_MS, maxDeadlineMs: 90 * DAY_MS, cooldownMs: 24 * HOUR_MS },
  great: { id: 'great', label: 'Great', xp: 500, attributeGain: 2, minObjectives: 1, maxObjectives: 5, minDeadlineMs: HOUR_MS, maxDeadlineMs: 90 * DAY_MS, cooldownMs: 3 * DAY_MS },
  epic: { id: 'epic', label: 'Epic', xp: 2000, attributeGain: 3, minObjectives: 3, maxObjectives: 5, minDeadlineMs: 7 * DAY_MS, maxDeadlineMs: 90 * DAY_MS, cooldownMs: 7 * DAY_MS },
  legendary: { id: 'legendary', label: 'Legendary', xp: 5000, attributeGain: 5, minObjectives: 3, maxObjectives: 5, minDeadlineMs: 30 * DAY_MS, maxDeadlineMs: 365 * DAY_MS, cooldownMs: 30 * DAY_MS },
};

export const CUSTOM_TIER_IDS: CustomTier[] = ['light', 'standard', 'ambitious', 'great', 'epic', 'legendary'];
/** Anti-farming: at most this many custom quests may be active (not completed/expired/abandoned) at once. */
export const MAX_ACTIVE_CUSTOM_QUESTS = 3;

export function defaultJournal(trackedQuestId: string | null = FIRST_EMBER_QUEST.id): JournalState {
  return { trackedQuestId, dayKey: '', weekKey: '', customCooldowns: {} };
}
export const GAME_TITLE = 'GetThere';
export const GAME_SUBTITLE = 'Your Destiny Awaits';
export const REGION_NAME = 'Awakening District';
export const REGION_SUBTITLE = 'Where the fallen first remember the light';

/** XP required to advance from `level` to `level + 1`: 100 + 50 × current level. */
export function xpToNext(level: number): number {
  return 100 + 50 * level;
}

/** Configured starting rewards per quest kind. */
export const QUEST_REWARDS = {
  daily: 100,
  weekly: 500,
  main: 500,
  side: 250,
  epic: 2000,
  legendary: 5000,
} as const;

export function applyXp(level: number, xp: number, gain: number) {
  let l = level;
  let x = xp + Math.max(0, Math.floor(gain));
  let levelsGained = 0;
  while (x >= xpToNext(l) && l < 99) {
    x -= xpToNext(l);
    l += 1;
    levelsGained += 1;
  }
  return { level: l, xp: x, levelsGained };
}

export const CLASSES: Record<
  ClassId,
  {
    id: ClassId;
    name: string;
    title: string;
    attribute: AttributeKey;
    blurb: string;
    creed: string;
  }
> = {
  warrior: {
    id: 'warrior',
    name: 'Warrior',
    title: 'Oathbound of the Iron Vow',
    attribute: 'strength',
    blurb: 'Strength is their birthright. They meet every trial head-on and grow through endurance in the fray.',
    creed: '“A vow kept is a blade sharpened.”',
  },
  scholar: {
    id: 'scholar',
    name: 'Scholar',
    title: 'Keeper of the Embered Archive',
    attribute: 'intelligence',
    blurb: 'Intelligence guides them. They unravel the world one truth at a time.',
    creed: '“What is learned cannot be taken.”',
  },
  ranger: {
    id: 'ranger',
    name: 'Ranger',
    title: 'Wayfarer of the Grey Marches',
    attribute: 'dexterity',
    blurb: 'Dexterity defines them. Swift, precise and relentless in motion.',
    creed: '“The path remembers every step.”',
  },
  guardian: {
    id: 'guardian',
    name: 'Guardian',
    title: 'Bulwark of the Broken Gate',
    attribute: 'endurance',
    blurb: 'Endurance is their shield. They outlast what would break others.',
    creed: '“Stand. Then stand again.”',
  },
  seeker: {
    id: 'seeker',
    name: 'Seeker',
    title: 'Pilgrim of the Unseen Flame',
    attribute: 'wisdom',
    blurb: 'Wisdom lights their way. They ask better questions than the realm can answer.',
    creed: '“To seek is already to arrive.”',
  },
};

export const ATTRIBUTE_META: Record<AttributeKey, { label: string; blurb: string }> = {
  strength: { label: 'Strength', blurb: 'Vigour of arm and will.' },
  intelligence: { label: 'Intelligence', blurb: 'Clarity of thought and study.' },
  dexterity: { label: 'Dexterity', blurb: 'Precision, speed and craft.' },
  endurance: { label: 'Endurance', blurb: 'The body’s resolve to continue.' },
  wisdom: { label: 'Wisdom', blurb: 'Insight earned through reflection.' },
};

export const BASE_ATTRIBUTES: Attributes = {
  strength: 12,
  intelligence: 10,
  dexterity: 10,
  endurance: 12,
  wisdom: 10,
};

export function maxHealthFor(level: number, endurance: number): number {
  return 100 + (level - 1) * 10 + Math.max(0, endurance - 12) * 5;
}

export const ITEMS: Record<string, ItemDef> = {
  'great-helm': {
    id: 'great-helm',
    name: 'Warden’s Great Helm',
    slot: 'head',
    category: 'equipment',
    rarity: 'uncommon',
    description: 'A visored great helm of blackened iron, dented by old vows.',
    lore: 'Worn by those who stood watch when the bells fell silent.',
    icon: 'helm',
    starting: true,
  },
  'plate-cuirass': {
    id: 'plate-cuirass',
    name: 'Worn Plate Cuirass',
    slot: 'chest',
    category: 'equipment',
    rarity: 'common',
    description: 'Weathered steel breastplate bound with bronze rivets.',
    icon: 'cuirass',
    starting: true,
  },
  'tattered-cloak': {
    id: 'tattered-cloak',
    name: 'Tattered Wayfarer’s Cloak',
    slot: 'cloak',
    category: 'equipment',
    rarity: 'common',
    description: 'A wind-torn cloak of umber wool that has seen every road.',
    icon: 'cloak',
    starting: true,
  },
  vambraces: {
    id: 'vambraces',
    name: 'Iron Vambraces',
    slot: 'hands',
    category: 'equipment',
    rarity: 'common',
    description: 'Scarred forearm plates strapped over worn leather.',
    icon: 'gauntlet',
    starting: true,
  },
  greaves: {
    id: 'greaves',
    name: 'Scuffed Greaves',
    slot: 'feet',
    category: 'equipment',
    rarity: 'common',
    description: 'Heavy steel greaves and sabatons, scuffed by long pilgrimage.',
    icon: 'boot',
    starting: true,
  },
  'antique-estoc': {
    id: 'antique-estoc',
    name: 'Antique Estoc',
    slot: 'weapon',
    category: 'equipment',
    rarity: 'uncommon',
    description: 'A long thrusting sword of tarnished steel, carried across the back.',
    icon: 'sword',
    starting: true,
  },
  'ember-sigil': {
    id: 'ember-sigil',
    name: 'Ember-Sigil Ring',
    slot: 'ring',
    category: 'equipment',
    rarity: 'rare',
    description: 'A band of pale gold set with a living ember. It warms in the presence of kept oaths.',
    lore: 'Granted for rekindling the wards of the Chapel of First Light.',
    icon: 'ring',
  },
  'ember-of-aetherion': {
    id: 'ember-of-aetherion',
    name: 'Ember of Aetherion',
    slot: 'relic',
    category: 'relic',
    rarity: 'epic',
    description: 'A mote of the First Light, gathered at the shrine. A collectible of the Awakening District.',
    icon: 'ember',
  },
  'title-warden': {
    id: 'title-warden',
    name: 'Warden of the First Light',
    slot: 'title',
    category: 'relic',
    rarity: 'rare',
    description: 'A title earned, not given. Displayed beneath your name.',
    icon: 'laurel',
  },
};

export const EQUIP_SLOTS: { slot: ItemSlot; label: string }[] = [
  { slot: 'head', label: 'Head' },
  { slot: 'chest', label: 'Chest' },
  { slot: 'cloak', label: 'Cloak' },
  { slot: 'hands', label: 'Hands' },
  { slot: 'feet', label: 'Feet' },
  { slot: 'weapon', label: 'Weapon' },
  { slot: 'ring', label: 'Ring' },
  { slot: 'title', label: 'Title' },
];

export const ITEM_RARITY_COLOR: Record<ItemDef['rarity'], string> = {
  common: '#b9b2a4',
  uncommon: '#9fb07a',
  rare: '#7fa7c9',
  epic: '#d7a6e0',
  legendary: '#f0c36a',
};

export const FIRST_EMBER_QUEST: QuestDef = {
  id: 'first-ember',
  title: 'The First Ember',
  kind: 'main',
  category: 'Awakening District · Main Journey',
  attribute: 'strength',
  difficulty: 2,
  giver: 'Shrine of First Light',
  location: 'Chapel of First Light',
  summary: 'Rekindle the three warding braziers of the ruined chapel and confirm your deed at the shrine.',
  description:
    'When the people of Aetherion forsook knowledge, discipline and creation, the ward-fires of the Awakening District guttered out. Three braziers still stand about the Chapel of First Light — cold, waiting for a hand that keeps its word. Kindle them, then return to the Shrine of First Light and confirm what you have done.',
  lore: 'The shrine asks no oath of blood. Only that you finish what you begin.',
  objectives: [
    { id: 'enter', text: 'Enter the ruined Chapel of First Light', kind: 'enter' },
    { id: 'brazier-court', text: 'Kindle the Courtyard Brazier', kind: 'brazier', target: 'court' },
    { id: 'brazier-west', text: 'Kindle the Western Nave Brazier', kind: 'brazier', target: 'west' },
    { id: 'brazier-east', text: 'Kindle the Eastern Nave Brazier', kind: 'brazier', target: 'east' },
    { id: 'confirm', text: 'Confirm your deed at the Shrine of First Light', kind: 'shrine' },
  ],
  optionalObjectives: [
    { id: 'rest', text: 'Rest at the Warden’s Rest', kind: 'enter', optional: true },
  ],
  reward: {
    xp: QUEST_REWARDS.main,
    items: ['ember-sigil', 'ember-of-aetherion', 'title-warden'],
    attribute: 'strength',
    attributeAmount: 1,
  },
};

export const QUESTS: Record<string, QuestDef> = { [FIRST_EMBER_QUEST.id]: FIRST_EMBER_QUEST };

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'awakened', title: 'Awakened', description: 'Set foot in the Awakening District.', icon: 'sun' },
  { id: 'pilgrim', title: 'Pilgrim’s Pace', description: 'Walk 50 metres across Aetherion.', icon: 'boot' },
  { id: 'chapel', title: 'Threshold', description: 'Enter the ruined Chapel of First Light.', icon: 'arch' },
  { id: 'flames', title: 'Keeper of Small Flames', description: 'Kindle all three warding braziers.', icon: 'flame' },
  { id: 'first-ember', title: 'The First Ember', description: 'Complete “The First Ember” and confirm it at the shrine.', icon: 'ember' },
  { id: 'ascendant', title: 'Ascendant', description: 'Reach level 2 through confirmed deeds.', icon: 'laurel' },
  { id: 'rested', title: 'Respite', description: 'Rest at the Warden’s Rest.', icon: 'moon' },
];

export function initialQuestStates(): Record<string, QuestState> {
  const out: Record<string, QuestState> = {};
  for (const q of Object.values(QUESTS)) {
    out[q.id] = {
      status: 'available',
      objectives: Object.fromEntries(q.objectives.map((o) => [o.id, false])),
      optional: Object.fromEntries(q.optionalObjectives.map((o) => [o.id, false])),
      rewardGranted: false,
      kind: 'main',
      category: q.attribute,
    };
  }
  return out;
}

export function initialInventory(): PersistedState['inventory'] {
  const inv: PersistedState['inventory'] = {};
  for (const item of Object.values(ITEMS)) {
    if (item.starting) inv[item.id] = { owned: true, equipped: true, obtainedAt: 0, count: 1, seen: true };
    else inv[item.id] = { owned: false, equipped: false, count: 0, seen: true };
  }
  return inv;
}

export function createInitialState(now = Date.now()): PersistedState {
  const attributes = { ...BASE_ATTRIBUTES };
  return {
    version: SAVE_VERSION,
    character: {
      name: 'Wanderer',
      classId: 'warrior',
      level: 1,
      xp: 0,
      xpTotal: 0,
      attributes,
      health: maxHealthFor(1, attributes.endurance),
      maxHealth: maxHealthFor(1, attributes.endurance),
      createdAt: now,
      appearance: { ...DEFAULT_APPEARANCE },
    },
    quests: initialQuestStates(),
    journal: defaultJournal(FIRST_EMBER_QUEST.id),
    inventory: initialInventory(),
    achievements: {},
    flags: {
      introSeen: false,
      visitedChapel: false,
      regionBannerSeen: false,
      questDialogSeen: false,
    },
    settings: {
      quality: 'high',
      master: 0.8,
      ambience: 0.7,
      sfx: 0.85,
      muted: false,
      sensitivity: 1,
      invertY: false,
      showHud: true,
    },
    stats: {
      playSeconds: 0,
      distanceWalked: 0,
      braziersLit: 0,
      restsTaken: 0,
      savesMade: 0,
      gameStartedAt: now,
    },
  };
}
