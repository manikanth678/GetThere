import { Suspense, useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CuboidCollider, CylinderCollider, RigidBody, TrimeshCollider } from '@react-three/rapier';
import * as THREE from 'three';
import { COLLIDERS } from '../config/layout';
import { CHAPEL_FLOOR_Y } from '../world/terrainMath';
import { installHeightFog, FOG_COLOR, FOG_DENSITY } from '../world/fog';
import { getTerrainColliderData } from '../world/terrainGeometry';
import Sky, { SUN_DIR } from '../world/Sky';
import Terrain from '../world/Terrain';
import Chapel from '../world/Chapel';
import Monument from '../world/Monument';
import { Braziers, RestSite, Shrine, WeepingSentinel } from '../world/Interactives';
import { DeadTrees, DistantCity, FallenBoughs, FarRidges, Graveyard, Rocks, Ruins, ValleyMist } from '../world/worldPropsParts';
import Grass from '../world/Vegetation';
import Atmosphere from '../world/Atmosphere';
import { WindTicker } from '../world/Cloth';
import Player from '../character/Player';
import QuaterniusSpike, { SPIKE_ENABLED } from '../character/QuaterniusSpike';
import { runtime } from '../character/runtime';
import { useUiStore } from '../store/uiStore';
import { useGameStore } from '../store/gameStore';

/** Let the UI/debug hooks know the whole world has finished loading. */
function ReadyGate() {
  useEffect(() => {
    runtime.ready = true;
    return () => {
      runtime.ready = false;
    };
  }, []);
  return null;
}

/** Additional solid floor slabs of the chapel (visual meshes live in Chapel.tsx). */
const FLOOR_COLLIDERS: { pos: [number, number, number]; half: [number, number, number] }[] = [
  { pos: [0, 0.07, -22.9], half: [6.5, 0.07, 14.7] },
  { pos: [0, 0.22, -34.2], half: [3.8, 0.08, 3.0] },
  { pos: [0, 0.02, -4.8], half: [3.7, 0.06, 2.5] },
  { pos: [0, 0.03, -7.6], half: [4.2, 0.09, 1.2] },
];

export function StaticWorld() {
  const terrain = useMemo(() => getTerrainColliderData(), []);
  return (
    <>
      <RigidBody type="fixed" colliders={false} name="terrain-body">
        <TrimeshCollider args={[terrain.vertices, terrain.indices]} friction={0.9} restitution={0} />
      </RigidBody>
      <RigidBody type="fixed" colliders={false} name="structures-body">
        {COLLIDERS.map((c, i) =>
          c.type === 'box' ? (
            <CuboidCollider key={i} args={c.half} position={c.pos} rotation={[0, c.rotY ?? 0, 0]} friction={0.6} />
          ) : (
            <CylinderCollider key={i} args={[c.halfHeight, c.radius]} position={c.pos} friction={0.6} />
          ),
        )}
        {FLOOR_COLLIDERS.map((f, i) => (
          <CuboidCollider key={`floor-${i}`} args={f.half} position={f.pos} friction={0.8} />
        ))}
      </RigidBody>
    </>
  );
}

/** Lighting rig: low golden sun with long shadows, cold sky fill, hemisphere bounce. */
export function Lighting({ lowQuality = false }: { lowQuality?: boolean }) {
  const sunPos: [number, number, number] = [SUN_DIR.x * 130, SUN_DIR.y * 130 + 10, SUN_DIR.z * 130];
  const shadowSize = lowQuality ? 1024 : 2048;
  return (
    <>
      <hemisphereLight args={['#6e8cc0', '#241d14', lowQuality ? 0.42 : 0.3]} />
      <directionalLight
        position={sunPos}
        intensity={lowQuality ? 3.5 : 4.2}
        color="#ffb878"
        castShadow={!lowQuality}
        shadow-mapSize-width={shadowSize}
        shadow-mapSize-height={shadowSize}
        shadow-camera-left={-58}
        shadow-camera-right={58}
        shadow-camera-top={58}
        shadow-camera-bottom={-58}
        shadow-camera-near={1}
        shadow-camera-far={380}
        shadow-bias={-0.00035}
        shadow-normalBias={0.055}
        shadow-radius={2.2}
      />
      {/* cool counter-fill from the eastern sky to keep shadow sides readable and blue */}
      <directionalLight position={[70, 42, -20]} intensity={lowQuality ? 0.55 : 0.68} color="#5f86c8" />
      <directionalLight position={[-20, 16, -80]} intensity={0.18} color="#9bb2d6" />
    </>
  );
}

/** Slow cinematic orbit used behind the title screen menu. */
export function TitleCamera() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  useFrame((state) => {
    const ui = useUiStore.getState();
    if (ui.screen !== 'title') return;
    const t = state.clock.elapsedTime;
    const x = -6.2 + Math.sin(t * 0.045) * 3.2;
    const y = 5.3 + Math.sin(t * 0.075) * 0.45;
    const z = 33.5 + Math.cos(t * 0.038) * 1.6;
    camera.position.set(x, y, z);
    camera.lookAt(2.4, 3.2, -46);
    if (Math.abs(camera.fov - 52) > 0.01) {
      camera.fov = 52;
      camera.updateProjectionMatrix();
    }
  });
  return null;
}

export default function Scene({ lowQuality = false }: { lowQuality?: boolean }) {
  const quality = useGameStore((s) => s.settings.quality);
  void quality;
  return (
    <>
      <ReadyGate />
      <WindTicker />
      <TitleCamera />
      <Lighting lowQuality={lowQuality} />
      <Sky lowQuality={lowQuality} />
      <fogExp2 attach="fog" args={[FOG_COLOR, FOG_DENSITY]} />

      <Suspense fallback={null}>
        <Terrain />
        <Chapel lowQuality={lowQuality} />
        <Braziers lowQuality={lowQuality} />
        <Shrine lowQuality={lowQuality} />
        <RestSite />
        <WeepingSentinel />
        <Ruins />
        <Graveyard lowQuality={lowQuality} />
        <DeadTrees />
        <Rocks />
        <FallenBoughs />
        <DistantCity lowQuality={lowQuality} />
        <FarRidges />
        <ValleyMist />
        <Monument lowQuality={lowQuality} />
        <Grass lowQuality={lowQuality} />
        <Atmosphere lowQuality={lowQuality} />
      </Suspense>

      <StaticWorld />
      <Player />
      {/* M1-P spike: only when opened with ?spike=quaternius; never part of normal gameplay. */}
      {SPIKE_ENABLED && (
        <Suspense fallback={null}>
          <QuaterniusSpike />
        </Suspense>
      )}
    </>
  );
}

// Patch three's shared fog chunks once, before any world material compiles.
installHeightFog();

export const CHAPEL_FLOOR = CHAPEL_FLOOR_Y;
