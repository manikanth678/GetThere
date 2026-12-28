// IndexedDB persistence through Dexie. One primary slot; export/import handled in save.ts.
import Dexie, { type Table } from 'dexie';
import { SAVE_VERSION } from '../game/content';
import type { PersistedState } from '../game/types';

export interface SaveRecord {
  id: string;
  version: number;
  savedAt: number;
  data: PersistedState;
}

export const PRIMARY_SLOT = 'primary';
const FALLBACK_KEY = 'getthere-fallback-save';

class GetThereDB extends Dexie {
  saves!: Table<SaveRecord, string>;
  constructor() {
    super('getthere');
    this.version(1).stores({ saves: 'id, savedAt' });
  }
}

export const db = new GetThereDB();

function fallbackWrite(record: SaveRecord) {
  try {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(record));
  } catch {
    /* storage full or disabled */
  }
}
function fallbackRead(): SaveRecord | null {
  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SaveRecord;
    return parsed && parsed.id ? parsed : null;
  } catch {
    return null;
  }
}

export async function readPrimarySave(): Promise<SaveRecord | null> {
  try {
    const rec = await db.saves.get(PRIMARY_SLOT);
    if (rec) return rec;
  } catch (e) {
    console.warn('[getthere] IndexedDB unavailable, using localStorage fallback', e);
  }
  return fallbackRead();
}

export async function writePrimarySave(data: PersistedState, now = Date.now()): Promise<SaveRecord> {
  const record: SaveRecord = { id: PRIMARY_SLOT, version: SAVE_VERSION, savedAt: now, data };
  try {
    await db.saves.put(record);
  } catch (e) {
    console.warn('[getthere] IndexedDB write failed, using localStorage fallback', e);
    fallbackWrite(record);
  }
  return record;
}

export async function deletePrimarySave(): Promise<void> {
  try {
    await db.saves.delete(PRIMARY_SLOT);
  } catch {
    /* ignore */
  }
  try {
    localStorage.removeItem(FALLBACK_KEY);
  } catch {
    /* ignore */
  }
}
