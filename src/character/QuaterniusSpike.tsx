// M1-P SPIKE (throwaway, not gameplay code).
//
// Mounted only when the page is opened with `?spike=quaternius`. Loads the free CC0 Quaternius
// Universal Base Characters (+ hairstyles) and plays the CC0 Universal Animation Library "Idle_Loop"
// on them, inside the live scene, camera, fog, lighting and post-processing stack, so they can be
// compared side by side with the current Wanderer before any armour/animation re-fit is approved.
//
// Driven from scripts/spike-quaternius.mjs through `window.__spike` (poses are plain mutable numbers,
// applied every frame — no React state, no store, no save changes).
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { SPAWN_POINT } from '../config/layout';
import { terrainHeight } from '../world/terrainMath';

const BASE = './assets/spike/quaternius/';
export const SPIKE_ENABLED = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('spike') === 'quaternius';

export type HairKey = 'short' | 'buzzed' | 'beard' | 'long' | 'buns';
export type SpikeVariant = 'male' | 'female';

export interface SpikePose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  visible: boolean;
  /** Hair pieces shown on this figure (they render together, e.g. short hair + beard). */
  hair: HairKey[];
}

const CLOSEUP_YAW = -0.592; // faces the close-up camera on the pilgrim path

export const spikeState: { loaded: boolean; clip: string; poses: Record<SpikeVariant, SpikePose> } = {
  loaded: false,
  clip: 'Idle_Loop',
  poses: {
    male: { x: SPAWN_POINT.x + 0.5, y: terrainHeight(SPAWN_POINT.x + 0.5, SPAWN_POINT.z + 0.74), z: SPAWN_POINT.z + 0.74, yaw: CLOSEUP_YAW, visible: true, hair: ['short'] },
    female: { x: SPAWN_POINT.x + 0.5, y: terrainHeight(SPAWN_POINT.x + 0.5, SPAWN_POINT.z + 0.74), z: SPAWN_POINT.z + 0.74, yaw: CLOSEUP_YAW, visible: false, hair: ['long'] },
  },
};

declare global {
  interface Window {
    __spike?: typeof spikeState;
  }
}

const HAIR_URLS: Record<HairKey, string> = {
  short: `${BASE}hair-short.glb`,
  buzzed: `${BASE}hair-buzzed.glb`,
  beard: `${BASE}hair-beard.glb`,
  long: `${BASE}hair-long.glb`,
  buns: `${BASE}hair-buns.glb`,
};

function prepare(root: THREE.Object3D): THREE.Object3D {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false; // skinned bounds are rest-pose only
    }
  });
  return root;
}

function SpikeCharacter({ variant }: { variant: SpikeVariant }) {
  const base = useGLTF(`${BASE}${variant}.glb`);
  const anim = useGLTF(`${BASE}animations.glb`);
  const hairGltfs = {
    short: useGLTF(HAIR_URLS.short),
    buzzed: useGLTF(HAIR_URLS.buzzed),
    beard: useGLTF(HAIR_URLS.beard),
    long: useGLTF(HAIR_URLS.long),
    buns: useGLTF(HAIR_URLS.buns),
  };
  const rootRef = useRef<THREE.Group>(null!);

  const built = useMemo(() => {
    const idle = anim.animations.find((a) => a.name === 'Idle_Loop') ?? anim.animations[0];
    const make = (src: THREE.Object3D) => {
      const scene = cloneSkeleton(src);
      prepare(scene);
      const mixer = new THREE.AnimationMixer(scene);
      if (idle) mixer.clipAction(idle).play();
      return { scene, mixer };
    };
    const body = make(base.scene);
    const hair = Object.fromEntries(
      (Object.keys(hairGltfs) as HairKey[]).map((k) => [k, make(hairGltfs[k].scene)]),
    ) as Record<HairKey, { scene: THREE.Object3D; mixer: THREE.AnimationMixer }>;
    return { body, hair };
  }, [base, anim, hairGltfs]);

  useEffect(() => {
    const mats = new Set<string>();
    let meshes = 0;
    built.body.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        meshes++;
        mats.add((m.material as THREE.Material).name);
      }
    });
    console.info(`[spike] ${variant}: ${meshes} body mesh(es); materials: ${[...mats].join(', ')}`);
  }, [built, variant]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const pose = spikeState.poses[variant];
    const root = rootRef.current;
    if (root) {
      root.visible = pose.visible;
      root.position.set(pose.x, pose.y, pose.z);
      root.rotation.y = pose.yaw;
    }
    if (!pose.visible) return;
    built.body.mixer.update(dt);
    for (const k of Object.keys(built.hair) as HairKey[]) {
      const h = built.hair[k];
      const active = pose.hair.includes(k);
      h.scene.visible = active;
      if (active) h.mixer.update(dt);
    }
  });

  return (
    <group ref={rootRef} name={`spike-${variant}`}>
      <primitive object={built.body.scene} />
      {(Object.keys(built.hair) as HairKey[]).map((k) => (
        <primitive key={k} object={built.hair[k].scene} />
      ))}
    </group>
  );
}

export default function QuaterniusSpike() {
  useEffect(() => {
    // Reached only after the Suspense boundary resolved (all spike GLBs parsed).
    spikeState.loaded = true;
    return () => {
      spikeState.loaded = false;
    };
  }, []);
  return (
    <>
      <SpikeCharacter variant="male" />
      <SpikeCharacter variant="female" />
    </>
  );
}

if (SPIKE_ENABLED) window.__spike = spikeState;

// Preload the spike assets only when the spike is requested.
if (SPIKE_ENABLED) {
  useGLTF.preload(`${BASE}male.glb`);
  useGLTF.preload(`${BASE}female.glb`);
  useGLTF.preload(`${BASE}animations.glb`);
  for (const u of Object.values(HAIR_URLS)) useGLTF.preload(u);
}
