import { useMemo } from 'react';
import * as THREE from 'three';
import { useTexture, useGLTF } from '@react-three/drei';

const TEX_BASE = './assets/textures/';

export interface TexSet {
  diff: THREE.Texture;
  nor: THREE.Texture;
  arm: THREE.Texture;
}

const configured = new WeakSet<THREE.Texture>();

function configure(t: THREE.Texture, srgb: boolean, aniso: number) {
  if (!configured.has(t)) {
    configured.add(t);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = aniso;
    t.needsUpdate = true;
  }
}

/** Loads one Poly Haven PBR set (albedo / normal GL / AO-Rough-Metal) as WebP. */
export function useTexSet(key: string, aniso = 8): TexSet {
  const [diff, nor, arm] = useTexture([`${TEX_BASE}${key}_diff.webp`, `${TEX_BASE}${key}_nor.webp`, `${TEX_BASE}${key}_arm.webp`]);
  return useMemo(() => {
    configure(diff, true, aniso);
    configure(nor, false, aniso);
    configure(arm, false, aniso);
    return { diff, nor, arm };
  }, [diff, nor, arm, aniso]);
}

export const MODEL_IDS = [
  'gothic_statue',
  'dead_tree_trunk_02',
  'rock_moss_set_01',
  'large_castle_door',
  'stone_fire_pit',
  'brass_candleholders',
  'antique_estoc',
  'lantern_chandelier_01',
  'large_iron_gate',
] as const;

export function useModel(id: string, clone = true): THREE.Group {
  const gltf = useGLTF(`./assets/models/${id}.glb`);
  return useMemo(() => {
    const src = gltf.scene;
    const scene = clone ? src.clone(true) : src;
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
    return scene as THREE.Group;
  }, [gltf, clone]);
}

/** Raw gltf scene (not cloned) for cases that need to clone and customise nodes themselves. */
export function useModelRaw(id: string): THREE.Group {
  const gltf = useGLTF(`./assets/models/${id}.glb`);
  return gltf.scene;
}

for (const id of MODEL_IDS) useGLTF.preload(`./assets/models/${id}.glb`);
