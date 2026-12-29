import {
  ACHIEVEMENTS,
  BASE_ATTRIBUTES,
  CUSTOM_TIER_IDS,
  DEFAULT_APPEARANCE,
  FIRST_EMBER_QUEST,
  ITEMS,
  QUESTS,
  SAVE_VERSION,
  createInitialState,
  initialQuestStates,
  maxHealthFor,
  xpToNext,
} from '../game/content';
import type { Appearance, AttributeCategory, CustomTier, JournalState, PersistedState, QuestState, QuestStatus, Settings } from '../game/types';
import { lifetimeXpFor, migrateSave } from './migrate';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, fallback: number, min = -Infinity, max = Infinity) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const int = (v: unknown, fallback: number, min: number, max: number) => Math.round(num(v, fallback, min, max));
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
const str = (v: unknown, fallback: string, maxLen = 200) => (typeof v === 'string' ? v.slice(0, maxLen) : fallback);

const PRESENTATIONS: Appearance['presentation'][] = ['feminine', 'masculine', 'androgynous'];
const HAIR_RE = /^[A-Za-z0-9_-]{1,40}$/;
const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const WEEK_KEY_RE = /^\d{4}-W\d{2}$/;

export type ValidationResult =
  | { ok: true; data: PersistedState; warnings: string[] }
  | { ok: false; error: string };

function parseAppearance(raw: unknown): Appearance {
  const a = isObj(raw) ? raw : {};
  return {
    presentation: PRESENTATIONS.includes(a.presentation as Appearance['presentation']) ? (a.presentation as Appearance['presentation']) : DEFAULT_APPEARANCE.presentation,
    skinTone: int(a.skinTone, DEFAULT_APPEARANCE.skinTone, 0, 4) as Appearance['skinTone'],
    hair: typeof a.hair === 'string' && HAIR_RE.test(a.hair) ? a.hair : DEFAULT_APPEARANCE.hair,
    hairColor: int(a.hairColor, DEFAULT_APPEARANCE.hairColor, 0, 4) as Appearance['hairColor'],
    cloak: int(a.cloak, DEFAULT_APPEARANCE.cloak, 0, 3) as Appearance['cloak'],
    patina: int(a.patina, DEFAULT_APPEARANCE.patina, 0, 1) as Appearance['patina'],
    helm: bool(a.helm, DEFAULT_APPEARANCE.helm),
  };
}

function parseJournal(raw: unknown, quests: Record<string, QuestState>): JournalState {
  const j = isObj(raw) ? raw : {};
  // An explicit null means "nothing tracked"; a missing key defaults to the main quest.
  const trackedQuestId =
    'trackedQuestId' in j
      ? typeof j.trackedQuestId === 'string' && quests[j.trackedQuestId]
        ? j.trackedQuestId
        : null
      : quests[FIRST_EMBER_QUEST.id]
        ? FIRST_EMBER_QUEST.id
        : null;
  const customCooldowns: Partial<Record<CustomTier, number>> = {};
  if (isObj(j.customCooldowns)) {
    for (const tier of CUSTOM_TIER_IDS) {
      const t = j.customCooldowns[tier];
      if (typeof t === 'number' && Number.isFinite(t) && t >= 0) customCooldowns[tier] = Math.min(1e15, Math.round(t));
    }
  }
  return {
    trackedQuestId,
    dayKey: typeof j.dayKey === 'string' && DAY_KEY_RE.test(j.dayKey) ? j.dayKey : '',
    weekKey: typeof j.weekKey === 'string' && WEEK_KEY_RE.test(j.weekKey) ? j.weekKey : '',
    customCooldowns,
  };
}

/**
 * Validates and sanitises an untrusted save payload (from IndexedDB, localStorage or an imported file).
 * Older versions are migrated first (v1 → v2). Unknown fields are dropped, out-of-range values are
 * clamped, missing fields get defaults, and the result is always at SAVE_VERSION.
 */
export function validateSave(raw: unknown): ValidationResult {
  const warnings: string[] = [];
  let unwrapped: unknown = raw;
  // Accept three shapes: a raw PersistedState, an exported file ({ app, version, savedAt, data }),
  // or a stored IndexedDB record ({ id, version, savedAt, data }).
  if (isObj(unwrapped) && isObj(unwrapped.data) && ('app' in unwrapped || 'id' in unwrapped || !('character' in unwrapped))) {
    unwrapped = unwrapped.data;
  }
  if (!isObj(unwrapped)) return { ok: false, error: 'Save data is not an object.' };

  const fromVersion = num(unwrapped.version, NaN);
  if (!Number.isFinite(fromVersion)) return { ok: false, error: 'Save is missing a version number.' };
  if (fromVersion > SAVE_VERSION) return { ok: false, error: `Save version ${fromVersion} is newer than this build (${SAVE_VERSION}).` };
  if (fromVersion < 1) return { ok: false, error: `Unsupported save version ${fromVersion}.` };

  let source: Record<string, unknown> = unwrapped;
  if (fromVersion < SAVE_VERSION) {
    source = migrateSave(unwrapped, fromVersion);
    warnings.push(`Save migrated from version ${fromVersion} to ${SAVE_VERSION}.`);
  }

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
  const st = isObj(source.stats) ? source.stats : {};
  const character: PersistedState['character'] = {
    name: str(c.name, 'Wanderer', 24).trim() || 'Wanderer',
    classId: cls,
    level,
    xp,
    xpTotal: Math.max(lifetimeXpFor(level, xp), Math.round(num(c.xpTotal, 0, 0, 1e12))),
    attributes,
    maxHealth,
    health: num(c.health, maxHealth, 0, maxHealth),
    createdAt: Math.round(num(c.createdAt, num(st.gameStartedAt, 0, 0, 1e15), 0, 1e15)),
    appearance: parseAppearance(c.appearance),
  };

  // quests (in-world quests defined in QUESTS; real-world instances are added by M3)
  const quests: Record<string, QuestState> = initialQuestStates();
  const rawQuests = isObj(source.quests) ? source.quests : {};
  for (const [id, def] of Object.entries(QUESTS)) {
    const rq = isObj(rawQuests[id]) ? (rawQuests[id] as Record<string, unknown>) : null;
    if (!rq) continue;
    const allowed: QuestStatus[] = ['available', 'active', 'completed'];
    const status = allowed.includes(rq.status as QuestStatus) ? (rq.status as QuestStatus) : 'available';
    const ro = isObj(rq.objectives) ? rq.objectives : {};
    const rOpt = isObj(rq.optional) ? rq.optional : {};
    const qs: QuestState = {
      status,
      objectives: Object.fromEntries(def.objectives.map((o) => [o.id, bool(ro[o.id], false)])),
      optional: Object.fromEntries(def.optionalObjectives.map((o) => [o.id, bool(rOpt[o.id], false)])),
      rewardGranted: bool(rq.rewardGranted, false),
      acceptedAt: typeof rq.acceptedAt === 'number' ? rq.acceptedAt : undefined,
      completedAt: typeof rq.completedAt === 'number' ? rq.completedAt : undefined,
      kind: 'main',
      category: def.attribute as AttributeCategory,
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
      count: owned ? int(ri?.count, 1, 1, 99) : 0,
      seen: ri ? bool(ri.seen, true) : true,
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

  const journal = parseJournal(source.journal, quests);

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
    data: { version: SAVE_VERSION, character, quests, journal, inventory, achievements, flags, settings, stats },
  };
}
