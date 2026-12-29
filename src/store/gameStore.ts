import { create } from 'zustand';
import {
  ACHIEVEMENTS,
  BASE_ATTRIBUTES,
  FIRST_EMBER_QUEST,
  ITEMS,
  QUESTS,
  applyXp,
  createInitialState,
  initialInventory,
  initialQuestStates,
  maxHealthFor,
} from '../game/content';
import type { BrazierId as BrazierIdLike } from '../config/layout';
import type { AttributeKey, ItemSlot, PersistedState, QuestState, Settings } from '../game/types';
import { useUiStore } from './uiStore';

export interface RewardSummary {
  questId: string;
  questTitle: string;
  xp: number;
  levelsGained: number;
  oldLevel: number;
  newLevel: number;
  newXp: number;
  xpForNext: number;
  items: string[];
  attribute?: AttributeKey;
  attributeAmount?: number;
}

export interface GameStore extends PersistedState {
  hydrated: boolean;
  lastSavedAt: number | null;
  lastReward: RewardSummary | null;

  hydrate: (data: PersistedState, savedAt: number | null) => void;
  resetToNew: () => void;
  replacePersisted: (data: PersistedState) => void;
  markSaved: (at: number) => void;
  markIntroSeen: () => void;

  acceptQuest: (id?: string) => boolean;
  enterChapel: () => void;
  kindleBrazier: (id: BrazierIdLike) => boolean;
  restAtCheckpoint: () => void;
  confirmAtShrine: () => { ok: boolean; reason?: string; reward?: RewardSummary };
  equipItem: (id: string) => void;
  unequipSlot: (slot: ItemSlot) => void;
  unlockAchievement: (id: string) => void;
  addDistance: (metres: number) => void;
  addPlayTime: (seconds: number) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  heal: (amount: number) => void;
  setHealth: (value: number) => void;
}

export function extractPersisted(s: GameStore | PersistedState): PersistedState {
  return {
    version: s.version,
    character: s.character,
    quests: s.quests,
    journal: s.journal,
    inventory: s.inventory,
    achievements: s.achievements,
    flags: s.flags,
    settings: s.settings,
    stats: s.stats,
  };
}

function toast(title: string, detail?: string, tone: 'gold' | 'neutral' | 'xp' = 'gold') {
  useUiStore.getState().pushToast({ title, detail, tone });
}

export const useGameStore = create<GameStore>()((set, get) => ({
  ...createInitialState(),
  hydrated: false,
  lastSavedAt: null,
  lastReward: null,

  hydrate: (data, savedAt) => set({ ...data, hydrated: true, lastSavedAt: savedAt, lastReward: null }),

  resetToNew: () => {
    const fresh = createInitialState();
    set({ ...fresh, hydrated: true, lastSavedAt: null, lastReward: null });
  },

  replacePersisted: (data) => set({ ...data, hydrated: true }),

  markSaved: (at) => set({ lastSavedAt: at }),

  markIntroSeen: () =>
    set((s) => {
      if (s.flags.introSeen) return s;
      return {
        flags: { ...s.flags, introSeen: true },
        achievements: s.achievements.awakened ? s.achievements : { ...s.achievements, awakened: Date.now() },
      };
    }),

  acceptQuest: (id = FIRST_EMBER_QUEST.id) => {
    const s = get();
    const q = s.quests[id];
    if (!q || q.status !== 'available') return false;
    const next: QuestState = { ...q, status: 'active', acceptedAt: Date.now() };
    set({ quests: { ...s.quests, [id]: next }, flags: { ...s.flags, questDialogSeen: true } });
    return true;
  },

  enterChapel: () => {
    const s = get();
    const patch: Partial<GameStore> = {};
    if (!s.flags.visitedChapel) patch.flags = { ...s.flags, visitedChapel: true };
    const q = s.quests[FIRST_EMBER_QUEST.id];
    if (q && q.status === 'active' && !q.objectives.enter) {
      patch.quests = {
        ...s.quests,
        [FIRST_EMBER_QUEST.id]: { ...q, objectives: { ...q.objectives, enter: true } },
      };
    }
    if (Object.keys(patch).length) set(patch);
    if (!s.flags.visitedChapel) {
      toast('Chapel of First Light', 'A ruined sanctuary on the edge of the world.', 'gold');
      get().unlockAchievement('chapel');
    }
  },

  kindleBrazier: (id) => {
    const s = get();
    const q = s.quests[FIRST_EMBER_QUEST.id];
    if (!q || q.status !== 'active') return false;
    const key = `brazier-${id}`;
    if (q.objectives[key]) return false;
    const objectives = { ...q.objectives, [key]: true };
    const lit = ['brazier-court', 'brazier-west', 'brazier-east'].filter((k) => objectives[k]).length;
    set({
      quests: { ...s.quests, [FIRST_EMBER_QUEST.id]: { ...q, objectives } },
      stats: { ...s.stats, braziersLit: Math.min(3, lit) },
    });
    if (lit >= 3) {
      get().unlockAchievement('flames');
      toast('The wards awaken', 'All three braziers burn. Return to the Shrine of First Light.', 'gold');
    } else {
      toast('Brazier kindled', `${lit} of 3 warding flames now burn.`, 'neutral');
    }
    return true;
  },

  restAtCheckpoint: () => {
    const s = get();
    const patch: Partial<GameStore> = {
      stats: { ...s.stats, restsTaken: s.stats.restsTaken + 1 },
      character: { ...s.character, health: s.character.maxHealth },
    };
    const q = s.quests[FIRST_EMBER_QUEST.id];
    if (q && q.status === 'active' && !q.optional.rest) {
      patch.quests = {
        ...s.quests,
        [FIRST_EMBER_QUEST.id]: { ...q, optional: { ...q.optional, rest: true } },
      };
    }
    set(patch);
    get().unlockAchievement('rested');
    toast('Warden’s Rest', 'Strength returns to weary bones.', 'neutral');
  },

  confirmAtShrine: () => {
    const s = get();
    const id = FIRST_EMBER_QUEST.id;
    const def = QUESTS[id];
    const q = s.quests[id];
    if (!q) return { ok: false, reason: 'No quest found.' };
    if (q.status === 'completed' || q.rewardGranted) {
      return { ok: false, reason: 'This quest has already been confirmed. Its reward cannot be claimed twice.' };
    }
    if (q.status !== 'active') {
      return { ok: false, reason: 'The quest has not been accepted yet.' };
    }
    const missing = def.objectives.filter((o) => o.kind === 'brazier' && !q.objectives[o.id]);
    if (missing.length) {
      return { ok: false, reason: `The wards are not yet whole: ${missing.length} brazier${missing.length > 1 ? 's remain' : ' remains'} cold.` };
    }

    // --- pay reward exactly once ---
    const oldLevel = s.character.level;
    const gained = applyXp(s.character.level, s.character.xp, def.reward.xp);
    const attributes = { ...s.character.attributes };
    if (def.reward.attribute) {
      attributes[def.reward.attribute] = (attributes[def.reward.attribute] ?? 0) + (def.reward.attributeAmount ?? 1);
    }
    const maxHealth = maxHealthFor(gained.level, attributes.endurance);
    const inventory = { ...s.inventory };
    const now = Date.now();
    for (const itemId of def.reward.items) {
      const def2 = ITEMS[itemId];
      if (!def2) continue;
      const prev = inventory[itemId] ?? { owned: false, equipped: false, count: 0, seen: true };
      // Titles equip automatically when first earned; other rewards go to the pack.
      const autoEquip = def2.slot === 'title' && !prev.owned;
      if (autoEquip) {
        for (const other of Object.values(ITEMS)) {
          if (other.slot === def2.slot && inventory[other.id]?.equipped) {
            inventory[other.id] = { ...inventory[other.id], equipped: false };
          }
        }
      }
      inventory[itemId] = {
        owned: true,
        equipped: autoEquip ? true : prev.equipped,
        obtainedAt: prev.owned ? prev.obtainedAt : now,
        count: prev.owned ? Math.max(1, prev.count) : 1,
        // Newly obtained items carry the NEW marker until inspected; already-owned stacks stay seen.
        seen: prev.owned ? prev.seen : false,
      };
    }

    const quests: Record<string, QuestState> = {
      ...s.quests,
      [id]: {
        ...q,
        status: 'completed',
        objectives: { ...q.objectives, confirm: true, enter: true },
        completedAt: now,
        rewardGranted: true,
      },
    };
    const achievements = { ...s.achievements };
    if (!achievements['first-ember']) achievements['first-ember'] = now;
    if (gained.level >= 2 && !achievements['ascendant']) achievements['ascendant'] = now;

    const reward: RewardSummary = {
      questId: id,
      questTitle: def.title,
      xp: def.reward.xp,
      levelsGained: gained.levelsGained,
      oldLevel,
      newLevel: gained.level,
      newXp: gained.xp,
      xpForNext: 100 + 50 * gained.level,
      items: def.reward.items,
      attribute: def.reward.attribute,
      attributeAmount: def.reward.attributeAmount,
    };

    set({
      character: {
        ...s.character,
        level: gained.level,
        xp: gained.xp,
        xpTotal: s.character.xpTotal + def.reward.xp,
        attributes,
        maxHealth,
        health: maxHealth,
      },
      quests,
      inventory,
      achievements,
      lastReward: reward,
    });
    return { ok: true, reward };
  },

  equipItem: (id) => {
    const s = get();
    const item = ITEMS[id];
    const inv = s.inventory[id];
    if (!item || !inv?.owned || item.slot === 'relic') return;
    const next = { ...s.inventory };
    for (const other of Object.values(ITEMS)) {
      if (other.slot === item.slot && other.id !== id && next[other.id]?.equipped) {
        next[other.id] = { ...next[other.id], equipped: false };
      }
    }
    next[id] = { ...inv, equipped: true };
    set({ inventory: next });
  },

  unequipSlot: (slot) => {
    const s = get();
    if (slot === 'relic') return;
    const next = { ...s.inventory };
    let changed = false;
    for (const item of Object.values(ITEMS)) {
      if (item.slot === slot && next[item.id]?.equipped) {
        next[item.id] = { ...next[item.id], equipped: false };
        changed = true;
      }
    }
    if (changed) set({ inventory: next });
  },

  unlockAchievement: (id) => {
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) return;
    const s = get();
    if (s.achievements[id]) return;
    set({ achievements: { ...s.achievements, [id]: Date.now() } });
    toast(`Achievement — ${def.title}`, def.description, 'gold');
  },

  addDistance: (m) => {
    if (!Number.isFinite(m) || m <= 0) return;
    const s = get();
    const total = s.stats.distanceWalked + m;
    set({ stats: { ...s.stats, distanceWalked: total } });
    if (total >= 50 && !s.achievements.pilgrim) get().unlockAchievement('pilgrim');
  },

  addPlayTime: (sec) => {
    if (!Number.isFinite(sec) || sec <= 0) return;
    const s = get();
    set({ stats: { ...s.stats, playSeconds: s.stats.playSeconds + sec } });
  },

  updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),

  heal: (amount) => {
    const s = get();
    const health = Math.min(s.character.maxHealth, s.character.health + Math.max(0, amount));
    set({ character: { ...s.character, health } });
  },

  setHealth: (value) => {
    const s = get();
    const health = Math.max(0, Math.min(s.character.maxHealth, value));
    set({ character: { ...s.character, health } });
  },
}));

// ---------- selectors ----------
export function primaryQuest(s: GameStore | PersistedState): QuestState {
  return s.quests[FIRST_EMBER_QUEST.id];
}
export function equippedItemId(s: Pick<GameStore, 'inventory'>, slot: ItemSlot): string | null {
  for (const item of Object.values(ITEMS)) {
    if (item.slot === slot && s.inventory[item.id]?.equipped) return item.id;
  }
  return null;
}
export function getBrazierLit(s: Pick<GameStore, 'quests'>, id: BrazierIdLike): boolean {
  return !!s.quests[FIRST_EMBER_QUEST.id]?.objectives[`brazier-${id}`];
}
export function resetInventoryForTests(): PersistedState['inventory'] {
  return initialInventory();
}
export function resetQuestsForTests(): Record<string, QuestState> {
  return initialQuestStates();
}
export { BASE_ATTRIBUTES };
