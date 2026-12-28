import { create } from 'zustand';
import type { CinematicKind, CinematicState, PauseTab, Screen } from '../game/types';

export interface Toast {
  id: number;
  title: string;
  detail?: string;
  tone?: 'gold' | 'neutral' | 'xp';
}

interface UiStore {
  screen: Screen;
  paused: boolean;
  pauseTab: PauseTab;
  cinematic: CinematicState | null;
  toasts: Toast[];
  dialogOpen: boolean;
  saveIndicator: 'idle' | 'saving' | 'saved';
  fadeKey: number;
  fadeLabel: string | null;
  setScreen: (s: Screen) => void;
  openPause: (tab?: PauseTab) => void;
  closePause: () => void;
  setPauseTab: (tab: PauseTab) => void;
  showCinematic: (kind: CinematicKind, payload?: Omit<CinematicState, 'kind' | 'id'>, durationMs?: number) => number;
  clearCinematic: (id?: number) => void;
  pushToast: (t: Omit<Toast, 'id'>) => void;
  dismissToast: (id: number) => void;
  setDialogOpen: (open: boolean) => void;
  setSaveIndicator: (s: UiStore['saveIndicator']) => void;
  triggerFade: (label?: string) => void;
}

let toastSeq = 1;
let cineSeq = 1;
const toastTimers = new Map<number, ReturnType<typeof setTimeout>>();

export const useUiStore = create<UiStore>()((set, get) => ({
  screen: 'title',
  paused: false,
  pauseTab: 'character',
  cinematic: null,
  toasts: [],
  dialogOpen: false,
  saveIndicator: 'idle',
  fadeKey: 0,
  fadeLabel: null,
  setScreen: (screen) => set({ screen }),
  openPause: (tab) => {
    if (get().paused) {
      if (tab) set({ pauseTab: tab });
      return;
    }
    set({ paused: true, pauseTab: tab ?? get().pauseTab });
    if (document.pointerLockElement) document.exitPointerLock();
  },
  closePause: () => set({ paused: false }),
  setPauseTab: (pauseTab) => set({ pauseTab }),
  showCinematic: (kind, payload = {}, durationMs = 3200) => {
    const id = cineSeq++;
    set({ cinematic: { kind, id, ...payload } });
    if (durationMs > 0) {
      setTimeout(() => {
        if (get().cinematic?.id === id) set({ cinematic: null });
      }, durationMs);
    }
    return id;
  },
  clearCinematic: (id) => {
    const cur = get().cinematic;
    if (!cur) return;
    if (id === undefined || cur.id === id) set({ cinematic: null });
  },
  pushToast: (t) => {
    const id = toastSeq++;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...t, id }] }));
    const timer = setTimeout(() => {
      get().dismissToast(id);
    }, 4600);
    toastTimers.set(id, timer);
  },
  dismissToast: (id) => {
    const timer = toastTimers.get(id);
    if (timer) clearTimeout(timer);
    toastTimers.delete(id);
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },
  setDialogOpen: (dialogOpen) => set({ dialogOpen }),
  setSaveIndicator: (saveIndicator) => set({ saveIndicator }),
  triggerFade: (label) => set((s) => ({ fadeKey: s.fadeKey + 1, fadeLabel: label ?? null })),
}));
