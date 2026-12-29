// Debug / test bridge: window.__getthere. Used by the capture and smoke-test scripts and handy in
// the browser console. It never runs game logic of its own — it only drives the same runtime and
// store actions the UI uses.
import { VIEWPOINTS } from './config/layout';
import { runtime, resetRuntimePlayer, setCameraOrbit } from './character/runtime';
import { useGameStore, extractPersisted } from './store/gameStore';
import { useUiStore } from './store/uiStore';
import { saveNow } from './systems/save';
import { validateSave } from './persistence/validate';
import { FIRST_EMBER_QUEST } from './game/content';
import type { PauseTab, Settings } from './game/types';

export type ViewpointName = keyof typeof VIEWPOINTS;

function applyViewpoint(pos: [number, number, number], look: [number, number, number], fov: number) {
  runtime.camera.mode = 'override';
  runtime.camera.overridePos.set(pos[0], pos[1], pos[2]);
  runtime.camera.overrideLook.set(look[0], look[1], look[2]);
  runtime.camera.overrideFov = fov;
}

const api = {
  version: '0.1.0',
  runtime,
  isReady: () => runtime.ready,

  getState() {
    const gs = useGameStore.getState();
    const ui = useUiStore.getState();
    return {
      screen: ui.screen,
      paused: ui.paused,
      pauseTab: ui.pauseTab,
      dialogOpen: ui.dialogOpen,
      cinematic: ui.cinematic,
      toasts: ui.toasts.map((t) => ({ title: t.title, detail: t.detail })),
      saveIndicator: ui.saveIndicator,
      hydrated: gs.hydrated,
      lastSavedAt: gs.lastSavedAt,
      character: gs.character,
      quest: gs.quests[FIRST_EMBER_QUEST.id],
      quests: gs.quests,
      journal: gs.journal,
      inventory: gs.inventory,
      achievements: gs.achievements,
      flags: gs.flags,
      settings: gs.settings,
      stats: gs.stats,
      lastReward: gs.lastReward,
      player: {
        pos: [runtime.player.pos.x, runtime.player.pos.y, runtime.player.pos.z],
        yaw: runtime.player.yaw,
        grounded: runtime.player.grounded,
        speed: runtime.player.speed,
        vy: runtime.player.vy,
        stamina: runtime.player.stamina,
        sprinting: runtime.player.sprinting,
        inChapel: runtime.player.inChapel,
        stepCount: runtime.player.stepCount,
      },
      camera: {
        mode: runtime.camera.mode,
        yaw: runtime.camera.yaw,
        pitch: runtime.camera.pitch,
        dist: runtime.camera.dist,
      },
      prompt: runtime.prompt,
      fps: runtime.fps,
      frame: runtime.frame,
      render: { ...runtime.render },
      ready: runtime.ready,
    };
  },

  getPersisted: () => extractPersisted(useGameStore.getState()),

  /**
   * Run an untrusted save payload (raw state, export file or stored record) through the real
   * validate → migrate → sanitise pipeline without touching the live store. Used by migration tests.
   */
  validateSave(raw: unknown) {
    const res = validateSave(raw);
    return res.ok
      ? { ok: true as const, data: res.data, warnings: res.warnings }
      : { ok: false as const, error: res.error };
  },

  teleport(x: number, z: number, yaw?: number) {
    if (runtime.teleport) runtime.teleport(x, z, yaw);
    else {
      resetRuntimePlayer(x, z, yaw ?? runtime.player.yaw);
      runtime.player.pos.set(x, 0, z);
    }
    // re-evaluate the interaction prompt immediately
    if (runtime.stepOnce) {
      runtime.input.fwd = runtime.input.back = runtime.input.left = runtime.input.right = false;
    }
    return runtime.player.pos.toArray();
  },

  /** Fixed camera framing used for the three acceptance screenshots. */
  viewpoint(name: ViewpointName | 'title') {
    if (name === 'title') {
      runtime.camera.mode = 'title';
      return;
    }
    const v = VIEWPOINTS[name];
    if (!v) throw new Error(`unknown viewpoint: ${name}`);
    applyViewpoint(v.pos as [number, number, number], v.look as [number, number, number], v.fov);
  },

  /** Free camera override: position + look-at target + field of view. */
  setView(pos: [number, number, number], look: [number, number, number], fov = 55) {
    applyViewpoint(pos, look, fov);
  },

  clearView() {
    runtime.camera.mode = 'follow';
  },

  setOrbit(yaw: number, pitch: number, dist?: number) {
    setCameraOrbit(yaw, pitch, dist);
  },

  /** Step the simulation deterministically at 60 Hz, independent of render frame rate. */
  simulate(seconds: number) {
    const step = runtime.stepOnce;
    if (!step) return false;
    const n = Math.max(1, Math.round(seconds * 60));
    for (let i = 0; i < n; i++) {
      step(1 / 60);
      runtime.rapierStep?.();
    }
    return true;
  },

  /** Queue an interaction (as if E were pressed) — process with simulate(). */
  pressInteract() {
    runtime.input.interact = true;
  },

  pressJump() {
    runtime.input.jump = true;
  },

  setInput(patch: Partial<typeof runtime.input>) {
    Object.assign(runtime.input, patch);
  },

  acceptQuest: () => useGameStore.getState().acceptQuest(FIRST_EMBER_QUEST.id),
  confirm: () => useGameStore.getState().confirmAtShrine(),
  kindle: (id: 'court' | 'west' | 'east') => useGameStore.getState().kindleBrazier(id),
  closeDialog() {
    useUiStore.getState().setDialogOpen(false);
    runtime.dialogOpen = false;
  },
  openPause(tab?: PauseTab) {
    useUiStore.getState().openPause(tab);
  },
  closePause() {
    useUiStore.getState().closePause();
  },
  setPauseTab(tab: PauseTab) {
    useUiStore.getState().setPauseTab(tab);
  },

  /** Toggle the HUD without touching saved settings. */
  hideHud(hide: boolean) {
    if (hide) document.documentElement.dataset.hud = 'off';
    else delete document.documentElement.dataset.hud;
  },

  setQuality(q: Settings['quality']) {
    useGameStore.getState().updateSettings({ quality: q });
  },

  resetPlayer(x?: number, z?: number, yaw?: number) {
    resetRuntimePlayer(x, z, yaw);
  },

  save: (reason: 'manual' | 'auto' = 'manual') => saveNow(reason),

  /** Wipe current in-memory runtime velocity (useful before teleporting in tests). */
  stop() {
    const inp = runtime.input;
    inp.fwd = inp.back = inp.left = inp.right = inp.sprint = inp.camLeft = inp.camRight = false;
    runtime.player.velocity.set(0, 0, 0);
    runtime.player.speed = 0;
  },
};

export type GetThereDebugApi = typeof api;

declare global {
  interface Window {
    __getthere?: GetThereDebugApi;
  }
}

export function installDebug() {
  window.__getthere = api;
  return () => {
    if (window.__getthere === api) delete window.__getthere;
  };
}

export default api;
