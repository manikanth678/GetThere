import { SAVE_VERSION, createInitialState } from '../game/content';
import type { PersistedState } from '../game/types';
import { readPrimarySave, writePrimarySave, deletePrimarySave, backupLegacyRecord } from '../persistence/db';
import { validateSave } from '../persistence/validate';
import { extractPersisted, useGameStore } from '../store/gameStore';
import { useUiStore } from '../store/uiStore';

export interface BootResult {
  data: PersistedState;
  savedAt: number | null;
  corrupted: boolean;
  message?: string;
}

export async function bootLoad(): Promise<BootResult> {
  const record = await readPrimarySave();
  if (!record) {
    return { data: createInitialState(), savedAt: null, corrupted: false };
  }
  // Older saves get an untouched backup before anything is migrated or overwritten.
  if (typeof record.version === 'number' && record.version < SAVE_VERSION) {
    await backupLegacyRecord(record);
  }
  const result = validateSave(record);
  if (!result.ok) {
    console.warn('[getthere] save rejected:', result.error);
    return { data: createInitialState(), savedAt: null, corrupted: true, message: result.error };
  }
  return { data: result.data, savedAt: record.savedAt, corrupted: false, message: result.warnings.join(' ') };
}

let saving = false;
let pendingSave = false;
let lastAutoAt = 0;

/** Writes the current persisted game state to IndexedDB. Returns the save timestamp. */
export async function saveNow(reason: 'auto' | 'manual' | 'quest' | 'rest' | 'unload' = 'auto'): Promise<number | null> {
  const store = useGameStore.getState();
  if (!store.hydrated) return null;
  if (saving) {
    pendingSave = true;
    return null;
  }
  saving = true;
  const ui = useUiStore.getState();
  if (reason === 'manual' || reason === 'quest' || reason === 'rest') ui.setSaveIndicator('saving');
  try {
    const data = extractPersisted(store);
    const now = Date.now();
    const record = await writePrimarySave(data, now);
    saving = false;
    useGameStore.getState().markSaved(now);
    const ui2 = useUiStore.getState();
    ui2.setSaveIndicator('saved');
    setTimeout(() => {
      if (useUiStore.getState().saveIndicator === 'saved') useUiStore.getState().setSaveIndicator('idle');
    }, 2200);
    if (pendingSave) {
      pendingSave = false;
      void saveNow('auto');
    }
    return record.savedAt;
  } catch (e) {
    saving = false;
    console.warn('[getthere] save failed', e);
    useUiStore.getState().setSaveIndicator('idle');
    return null;
  }
  void lastAutoAt;
}

let debounceTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleSave(delay = 900) {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    if (useUiStore.getState().screen !== 'title') void saveNow('auto');
  }, delay);
}

/** Subscribes to persisted-slice changes and wires page lifecycle saves. Returns unsubscribe. */
export function installAutosave(): () => void {
  const unsub = useGameStore.subscribe((s, prev) => {
    if (!s.hydrated || !prev.hydrated) return;
    const changed =
      s.character !== prev.character ||
      s.quests !== prev.quests ||
      s.journal !== prev.journal ||
      s.inventory !== prev.inventory ||
      s.achievements !== prev.achievements ||
      s.flags !== prev.flags ||
      s.settings !== prev.settings ||
      s.stats !== prev.stats;
    if (changed) scheduleSave();
  });

  const onVisibility = () => {
    if (document.visibilityState === 'hidden' && useUiStore.getState().screen !== 'title') void saveNow('auto');
  };
  const onBeforeUnload = () => {
    if (useUiStore.getState().screen === 'title') return;
    // best-effort synchronous mirror: IndexedDB writes are async, so keep the localStorage mirror in sync
    try {
      const data = extractPersisted(useGameStore.getState());
      localStorage.setItem('getthere-fallback-save', JSON.stringify({ id: 'primary', version: SAVE_VERSION, savedAt: Date.now(), data }));
    } catch {
      /* ignore */
    }
  };
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('beforeunload', onBeforeUnload);
  return () => {
    unsub();
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('beforeunload', onBeforeUnload);
  };
}

export function exportSaveJson(): string {
  return JSON.stringify(
    {
      app: 'getthere',
      version: SAVE_VERSION,
      savedAt: Date.now(),
      data: extractPersisted(useGameStore.getState()),
    },
    null,
    2,
  );
}

export function downloadSave(): void {
  const blob = new Blob([exportSaveJson()], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
  a.href = url;
  a.download = `getthere-save-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function parseImportedSave(text: string): { ok: true; data: PersistedState; warnings: string[] } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That file is not valid JSON.' };
  }
  const res = validateSave(parsed);
  if (!res.ok) return { ok: false, error: res.error };
  return { ok: true, data: res.data, warnings: res.warnings };
}

export async function wipeSave(): Promise<void> {
  await deletePrimarySave();
}
