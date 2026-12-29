// Save migrations. Pure data transforms: validateSave() runs migrateSave() first and then
// sanitises/clamps every field, so migrated output is never trusted either.
//
// v1 → v2 is additive:
//   character: appearance (defaults), xpTotal (lifetime XP), createdAt
//   quests:    kind: 'main', category: attribute of the quest definition
//   inventory: count (1 owned / 0 unowned), seen: true
//   journal:   trackedQuestId (first-ember when present), empty period keys + cooldowns
import { DEFAULT_APPEARANCE, FIRST_EMBER_QUEST, QUESTS, SAVE_VERSION, xpToNext } from '../game/content';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Lifetime XP represented by a (level, xp-into-level) pair on the 100 + 50×level curve. */
export function lifetimeXpFor(level: number, xp: number): number {
  const l = Math.max(1, Math.floor(Number.isFinite(level) ? level : 1));
  let total = Math.max(0, Number.isFinite(xp) ? xp : 0);
  for (let i = 1; i < l; i++) total += xpToNext(i);
  return total;
}

export function migrateV1toV2(v1: Record<string, unknown>): Record<string, unknown> {
  const stats = isObj(v1.stats) ? v1.stats : {};
  const c = isObj(v1.character) ? v1.character : {};
  const migratedCharacter: Record<string, unknown> = {
    ...c,
    appearance: { ...DEFAULT_APPEARANCE, ...(isObj(c.appearance) ? c.appearance : {}) },
    xpTotal: typeof c.xpTotal === 'number' && Number.isFinite(c.xpTotal) ? c.xpTotal : lifetimeXpFor(Number(c.level), Number(c.xp)),
    createdAt:
      typeof c.createdAt === 'number' && Number.isFinite(c.createdAt)
        ? c.createdAt
        : typeof stats.gameStartedAt === 'number' && Number.isFinite(stats.gameStartedAt)
          ? stats.gameStartedAt
          : 0,
  };

  const rawQuests = isObj(v1.quests) ? v1.quests : {};
  const quests: Record<string, unknown> = {};
  for (const [id, q] of Object.entries(rawQuests)) {
    if (!isObj(q)) continue;
    const def = QUESTS[id];
    quests[id] = {
      ...q,
      kind: typeof q.kind === 'string' ? q.kind : 'main',
      category: typeof q.category === 'string' ? q.category : (def?.attribute ?? 'strength'),
    };
  }

  const rawInventory = isObj(v1.inventory) ? v1.inventory : {};
  const inventory: Record<string, unknown> = {};
  for (const [id, e] of Object.entries(rawInventory)) {
    if (!isObj(e)) continue;
    const owned = e.owned === true;
    inventory[id] = {
      ...e,
      count: typeof e.count === 'number' && Number.isFinite(e.count) ? e.count : owned ? 1 : 0,
      seen: typeof e.seen === 'boolean' ? e.seen : true,
    };
  }

  const mainId = FIRST_EMBER_QUEST.id;
  const tracked = mainId in quests ? mainId : Object.keys(quests)[0] ?? null;
  const journal: Record<string, unknown> = {
    trackedQuestId: tracked,
    dayKey: '',
    weekKey: '',
    customCooldowns: {},
  };

  return {
    ...v1,
    version: 2,
    character: migratedCharacter,
    quests,
    inventory,
    journal,
  };
}

/** Applies every migration needed to bring `source` (at `fromVersion`) up to SAVE_VERSION. */
export function migrateSave(source: Record<string, unknown>, fromVersion: number): Record<string, unknown> {
  let current: Record<string, unknown> = source;
  let version = Math.floor(fromVersion);
  while (version < SAVE_VERSION) {
    if (version === 1) {
      current = migrateV1toV2(current);
      version = 2;
    } else {
      // No migration path for this version — validateSave rejected it before calling us.
      break;
    }
  }
  return current;
}
