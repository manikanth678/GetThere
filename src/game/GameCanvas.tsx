import { Suspense } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import * as THREE from 'three';
import Scene from './Scene';
import Effects from '../world/Effects';
import { useGameStore } from '../store/gameStore';
import { useUiStore } from '../store/uiStore';
import { runtime } from '../character/runtime';
import { SUN_DIR } from '../world/Sky';

/** Copies three.js renderer counters into the runtime for diagnostics and the smoke test. */
function RenderProbe() {
  const gl = useThree((s) => s.gl);
  useFrame(() => {
    // Memory counters only: gl.info.render is reset per pass and the final post-processing quad
    // would always report 1 draw call, which says nothing useful about the scene.
    const r = runtime.render;
    r.geometries = gl.info.memory.geometries;
    r.textures = gl.info.memory.textures;
    r.programs = gl.info.programs?.length ?? 0;
  });
  return null;
}

export default function GameCanvas() {
  const quality = useGameStore((s) => s.settings.quality);
  const lowQuality = quality === 'low';

  return (
    <Canvas
      shadows={!lowQuality}
      // Low renders at 0.5–0.66× device pixels (always 0.66 on DPR ≥ 0.66 screens): 56% fewer shaded
      // pixels than the old 1.0× internal render at 1280×800, and a hard 0.66× cap on HiDPI laptops.
      dpr={lowQuality ? [0.5, 0.66] : [1, 1.75]}
      camera={{ fov: 52, near: 0.08, far: 1500, position: [-6, 5.3, 33.5] }}
      gl={{
        antialias: false,
        alpha: false,
        powerPreference: 'high-performance',
        stencil: false,
        depth: true,
        preserveDrawingBuffer: false,
      }}
      onCreated={({ gl, scene }) => {
        gl.toneMapping = THREE.NoToneMapping;
        gl.outputColorSpace = THREE.SRGBColorSpace;
        gl.shadowMap.enabled = !lowQuality;
        gl.shadowMap.type = THREE.PCFSoftShadowMap;
        scene.background = new THREE.Color('#1a1f29');
      }}
      onPointerDown={() => {
        const ui = useUiStore.getState();
        if (ui.screen === 'playing' && !ui.paused && !ui.dialogOpen && runtime.requestPointerLock) {
          runtime.requestPointerLock();
        }
      }}
      style={{ position: 'fixed', inset: 0, width: '100%', height: '100%' }}
    >
      <Suspense fallback={null}>
        <Physics gravity={[0, -9.81, 0]} timeStep="vary" interpolate={false}>
          <Scene lowQuality={lowQuality} />
        </Physics>
      </Suspense>
      <RenderProbe />
      {new URLSearchParams(window.location.search).has('nofx') ? null : <Effects lowQuality={lowQuality} />}
    </Canvas>
  );
}

export { SUN_DIR };
