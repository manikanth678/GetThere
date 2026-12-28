import { Component, useCallback, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
import gsap from 'gsap';
import GameCanvas from './game/GameCanvas';
import { bootLoad, installAutosave, saveNow, wipeSave } from './systems/save';
import { audio } from './systems/audio';
import { useGameStore } from './store/gameStore';
import { useUiStore } from './store/uiStore';
import { resetRuntimePlayer, runtime } from './character/runtime';
import { installDebug } from './debug';
import TitleScreen from './ui/TitleScreen';
import HUD from './ui/HUD';
import ShrineDialog from './ui/ShrineDialog';
import PauseMenu from './ui/PauseMenu';
import OpeningOverlay from './ui/Cinematic';
import { FirstLightSigil } from './ui/Icon';

class CanvasBoundary extends Component<{ children: ReactNode }, { failed: string | null }> {
  state = { failed: null as string | null };
  static getDerivedStateFromError(err: unknown) {
    return { failed: err instanceof Error ? err.message : String(err) };
  }
  componentDidCatch(err: Error, info: ErrorInfo) {
    console.error('[getthere] 3D scene failed', err, info);
  }
  render() {
    if (this.state.failed) {
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#07090c] p-6">
          <div className="panel corner-ornament max-w-[560px] p-8 text-center">
            <div className="eyebrow mb-2">Renderer unavailable</div>
            <h1 className="font-display text-2xl gold-text mb-3">The world could not be drawn</h1>
            <p className="text-[#c9c0af] text-[1.05rem] leading-relaxed">
              GetThere needs WebGL 2 with hardware acceleration. Please enable it in your browser and reload the page.
            </p>
            <p className="mt-3 text-[0.86rem] text-[#8f8a7e] break-words">{this.state.failed}</p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function BootScreen() {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#07090c]">
      <FirstLightSigil size={96} className="title-sigil anim-float opacity-90" />
      <h1 className="title-logo gold-text mt-4" style={{ fontSize: 'clamp(2.6rem, 6vw, 4.6rem)' }}>GetThere</h1>
      <div className="mt-6 flex items-center gap-3 text-[#c8bda8]">
        <span className="loading-ring !w-5 !h-5" />
        <span className="font-display text-[0.62rem] tracking-[0.28em] uppercase">Kindling the Awakening District</span>
      </div>
    </div>
  );
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [hasSave, setHasSave] = useState(false);
  const screen = useUiStore((s) => s.screen);
  const fadeKey = useUiStore((s) => s.fadeKey);

  // ---- boot: load save, install autosave, audio unlock, debug bridge ----
  useEffect(() => {
    let alive = true;
    const uninstallDebug = installDebug();
    const uninstallAutosave = installAutosave();
    const unlock = () => {
      audio.init(useGameStore.getState().settings);
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);

    (async () => {
      const res = await bootLoad();
      if (!alive) return;
      useGameStore.getState().hydrate(res.data, res.savedAt);
      setHasSave(res.savedAt !== null);
      if (res.corrupted) {
        useUiStore.getState().pushToast({
          title: 'Previous save could not be read',
          detail: 'A fresh journey was prepared instead. The old record was left untouched.',
          tone: 'neutral',
        });
      }
      setBooting(false);
    })();

    return () => {
      alive = false;
      uninstallDebug();
      uninstallAutosave();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // ---- opening cinematic camera sweep (GSAP) ----
  useEffect(() => {
    if (screen !== 'cinematic') return undefined;
    const cam = runtime.camera;
    cam.freePos.set(10.5, 4.4, 37);
    cam.freeLook.set(2, 10, -70);
    cam.freeFov = 46;
    const t1 = gsap.to(cam.freePos, { x: 2.2, y: 3.1, z: 17.5, duration: 12.5, ease: 'power1.inOut' });
    const t2 = gsap.to(cam.freeLook, { x: 0.4, y: 6.2, z: -22, duration: 12.5, ease: 'power2.inOut' });
    const t3 = gsap.to(cam, { freeFov: 54, duration: 12.5, ease: 'sine.inOut' });
    return () => {
      t1.kill();
      t2.kill();
      t3.kill();
    };
  }, [screen]);

  const startNewJourney = useCallback(() => {
    const ui = useUiStore.getState();
    audio.init(useGameStore.getState().settings);
    audio.sfx('ui');
    void wipeSave();
    useGameStore.getState().resetToNew();
    setHasSave(false);
    useUiStore.setState({ toasts: [], cinematic: null, dialogOpen: false });
    resetRuntimePlayer();
    runtime.camera.mode = 'follow';
    ui.setScreen('cinematic');
  }, []);

  const finishOpening = useCallback(() => {
    const store = useGameStore.getState();
    const ui = useUiStore.getState();
    store.markIntroSeen();
    runtime.camera.mode = 'follow';
    ui.triggerFade();
    ui.setScreen('playing');
    setHasSave(true);
    runtime.requestPointerLock?.();
    void saveNow('auto');
  }, []);

  const continueJourney = useCallback(() => {
    const ui = useUiStore.getState();
    audio.init(useGameStore.getState().settings);
    audio.sfx('open');
    resetRuntimePlayer();
    runtime.camera.mode = 'follow';
    ui.triggerFade();
    ui.setScreen('playing');
    runtime.requestPointerLock?.();
  }, []);

  if (booting) return <BootScreen />;

  return (
    <>
      <CanvasBoundary>
        <GameCanvas />
      </CanvasBoundary>
      <div className="grain" style={{ zIndex: 5 }} />

      {screen === 'playing' && <HUD />}
      <ShrineDialog />
      <PauseMenu />

      {screen === 'title' && <TitleScreen hasSave={hasSave} onContinue={continueJourney} onNewJourney={startNewJourney} />}
      {screen === 'cinematic' && <OpeningOverlay onDone={finishOpening} />}

      {fadeKey > 0 && <div key={fadeKey} className="fade-layer" />}
    </>
  );
}
