import {
  ACHIEVEMENTS,
  BASE_ATTRIBUTES,
  ITEMS,
  QUESTS,
  SAVE_VERSION,
  createInitialState,
  initialQuestStates,
  maxHealthFor,
  xpToNext,
} from '../game/content';
import type { PersistedState, QuestState, Settings } from '../game/types';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, fallback: number, min = -Infinity, max = Infinity) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
const str = (v: unknown, fallback: string, maxLen = 200) =>
  typeof v === 'string' ? v.slice(0, maxLen) : fallback;

export type ValidationResult =
  | { ok: true; data: PersistedState; warnings: string[] }
  | { ok: false; error: string };

/**
 * Validates and sanitises an untrusted save payload (from IndexedDB or an imported file).
 * Unknown fields are dropped, out-of-range values are clamped, missing fields get defaults.
 */
export function validateSave(raw: unknown): ValidationResult {
  const warnings: string[] = [];
  let source: unknown = raw;
  // Accept three shapes: a raw PersistedState, an exported file ({ app, version, savedAt, data }),
  // or a stored IndexedDB record ({ id, version, savedAt, data }).
  if (isObj(source) && isObj(source.data) && ('app' in source || 'id' in source || !('character' in source))) {
    source = source.data;
  }
  if (!isObj(source)) return { ok: false, error: 'Save data is not an object.' };

  const version = num(source.version, NaN);
  if (!Number.isFinite(version)) return { ok: false, error: 'Save is missing a version number.' };
  if (version > SAVE_VERSION) return { ok: false, error: `Save version ${version} is newer than this build (${SAVE_VERSION}).` };
  if (version < 1) return { ok: false, error: `Unsupported save version ${version}.` };

  const base = createInitialState(0);
  const c = isObj(source.character) ? source.character : {};
  const cls = typeof c.classId === 'string' && ['warrior', 'scholar', 'ranger', 'guardian', 'seeker'].includes(c.classId)
    ? (c.classId as PersistedState['character']['classId'])
    : base.character.classId;
  const rawAttr = isObj(c.attributes) ? c.attributes : {};
  const attributes = {
    strength: Math.round(num(rawAttr.strength, BASE_ATTRIBUTES.strength, 1, 999)),
    intelligence: Math.round(num(rawAttr.intelligence, BASE_ATTRIBUTES.intelligence, 1, 999)),
    dexterity: Math.round(num(rawAttr.dexterity, BASE_ATTRIBUTES.dexterity, 1, 999)),
    endurance: Math.round(num(rawAttr.endurance, BASE_ATTRIBUTES.endurance, 1, 999)),
    wisdom: Math.round(num(rawAttr.wisdom, BASE_ATTRIBUTES.wisdom, 1, 999)),
  };
  let level = Math.round(num(c.level, 1, 1, 99));
  let xp = Math.round(num(c.xp, 0, 0, 1e9));
  // normalise XP if inconsistent
  while (xp >= xpToNext(level) && level < 99) {
    xp -= xpToNext(level);
    level += 1;
  }
  const maxHealth = maxHealthFor(level, attributes.endurance);
  const character: PersistedState['character'] = {
    name: str(c.name, 'Wanderer', 24).trim() || 'Wanderer',
    classId: cls,
    level,
    xp,
    attributes,
    maxHealth,
    health: num(c.health, maxHealth, 0, maxHealth),
  };

  // quests
  const quests: Record<string, QuestState> = initialQuestStates();
  const rawQuests = isObj(source.quests) ? source.quests : {};
  for (const [id, def] of Object.entries(QUESTS)) {
    const rq = isObj(rawQuests[id]) ? (rawQuests[id] as Record<string, unknown>) : null;
    if (!rq) continue;
    const status = rq.status === 'active' || rq.status === 'completed' ? rq.status : 'available';
    const ro = isObj(rq.objectives) ? rq.objectives : {};
    const rOpt = isObj(rq.optional) ? rq.optional : {};
    const qs: QuestState = {
      status,
      objectives: Object.fromEntries(def.objectives.map((o) => [o.id, bool(ro[o.id], false)])),
      optional: Object.fromEntries(def.optionalObjectives.map((o) => [o.id, bool(rOpt[o.id], false)])),
      rewardGranted: bool(rq.rewardGranted, false),
      acceptedAt: typeof rq.acceptedAt === 'number' ? rq.acceptedAt : undefined,
      completedAt: typeof rq.completedAt === 'number' ? rq.completedAt : undefined,
    };
    // A completed quest must always carry its reward flag. Active/completed quests must have acceptance time.
    if (status === 'completed') qs.rewardGranted = true;
    if (status !== 'available' && !qs.acceptedAt) qs.acceptedAt = Date.now();
    quests[id] = qs;
  }

  // inventory
  const inventory: PersistedState['inventory'] = {};
  const rawInv = isObj(source.inventory) ? source.inventory : {};
  for (const item of Object.values(ITEMS)) {
    const ri = isObj(rawInv[item.id]) ? (rawInv[item.id] as Record<string, unknown>) : null;
    const owned = ri ? bool(ri.owned, !!item.starting) : !!item.starting;
    inventory[item.id] = {
      owned,
      equipped: owned && ri ? bool(ri.equipped, !!item.starting) : !!item.starting,
      obtainedAt: ri && typeof ri.obtainedAt === 'number' ? ri.obtainedAt : undefined,
    };
  }
  // one equipped item per slot
  for (const slot of new Set(Object.values(ITEMS).map((i) => i.slot))) {
    let found = false;
    for (const item of Object.values(ITEMS)) {
      if (item.slot !== slot) continue;
      if (inventory[item.id].equipped) {
        if (found) inventory[item.id].equipped = false;
        found = true;
      }
    }
  }

  const achievements: Record<string, number> = {};
  const rawAch = isObj(source.achievements) ? source.achievements : {};
  for (const a of ACHIEVEMENTS) {
    if (typeof rawAch[a.id] === 'number' && Number.isFinite(rawAch[a.id] as number)) {
      achievements[a.id] = rawAch[a.id] as number;
    }
  }

  const f = isObj(source.flags) ? source.flags : {};
  const flags = {
    introSeen: bool(f.introSeen, false),
    visitedChapel: bool(f.visitedChapel, false),
    regionBannerSeen: bool(f.regionBannerSeen, false),
    questDialogSeen: bool(f.questDialogSeen, false),
  };
  // Older saves that already finished the opening earn the "Awakened" achievement retroactively.
  if (flags.introSeen && !achievements.awakened) achievements.awakened = Date.now();

  const rs = isObj(source.settings) ? source.settings : {};
  const settings: Settings = {
    quality: rs.quality === 'low' ? 'low' : 'high',
    master: num(rs.master, base.settings.master, 0, 1),
    ambience: num(rs.ambience, base.settings.ambience, 0, 1),
    sfx: num(rs.sfx, base.settings.sfx, 0, 1),
    muted: bool(rs.muted, false),
    sensitivity: num(rs.sensitivity, base.settings.sensitivity, 0.2, 3),
    invertY: bool(rs.invertY, false),
    showHud: bool(rs.showHud, true),
  };

  const st = isObj(source.stats) ? source.stats : {};
  const stats: PersistedState['stats'] = {
    playSeconds: num(st.playSeconds, 0, 0, 1e9),
    distanceWalked: num(st.distanceWalked, 0, 0, 1e9),
    braziersLit: Math.round(num(st.braziersLit, 0, 0, 3)),
    restsTaken: Math.round(num(st.restsTaken, 0, 0, 1e6)),
    savesMade: Math.round(num(st.savesMade, 0, 0, 1e7)),
    gameStartedAt: num(st.gameStartedAt, Date.now(), 0, 1e15),
  };

  if (!isObj(source.character)) warnings.push('Character block was missing; defaults restored.');
  if (!isObj(source.quests)) warnings.push('Quest log was missing; reset to initial state.');

  return {
    ok: true,
    warnings,
    data: { version: SAVE_VERSION, character, quests, inventory, achievements, flags, settings, stats },
  };
}
