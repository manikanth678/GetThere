import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useTexSet } from './tex';
import { makeBannerTexture } from './procedural';

/** Shared wind clock for cloth, grass and particles (no React state, no per-frame allocations). */
export const wind = {
  time: { value: 0 },
  gust: { value: 1 },
};

export function WindTicker() {
  useFrame((_, dt) => {
    const d = Math.min(dt, 0.05);
    wind.time.value += d;
    wind.gust.value = 0.78 + 0.3 * Math.sin(wind.time.value * 0.21) + 0.12 * Math.sin(wind.time.value * 0.57);
  });
  return null;
}

interface BannerProps {
  position: [number, number, number];
  rotationY?: number;
  width?: number;
  height?: number;
  variant?: 'olive' | 'umber';
  phase?: number;
  tint?: string;
}

/** Hanging tattered banner with baked-original sigil artwork and vertex-shader wind. */
export function Banner({ position, rotationY = 0, width = 1.5, height = 4.8, variant = 'olive', phase = 0, tint = '#d8cfc0' }: BannerProps) {
  const cloth = useTexSet('cloth');
  const { map, alphaMap } = useMemo(() => makeBannerTexture(variant), [variant]);

  const material = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      map,
      alphaMap,
      normalMap: cloth.nor,
      roughnessMap: cloth.arm,
      roughness: 1,
      metalness: 0,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      color: new THREE.Color(tint),
      envMapIntensity: 0.35,
    });
    const uniforms = {
      uWindTime: wind.time,
      uWindPhase: { value: phase },
      uBannerH: { value: height },
    };
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader =
        /* glsl */ `
uniform float uWindTime;
uniform float uWindPhase;
uniform float uBannerH;
` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          /* glsl */ `#include <begin_vertex>
  float bW = clamp(-position.y / uBannerH, 0.0, 1.0);
  bW = bW * bW;
  float bT = uWindTime * 1.7 + uWindPhase;
  transformed.x += sin(bT + position.y * 1.4 + position.x * 1.1) * 0.17 * bW;
  transformed.z += (cos(bT * 0.83 + position.y * 1.1) * 0.34 + 0.16) * bW;
  transformed.y += sin(bT * 0.6 + position.x * 1.7) * 0.04 * bW;
`,
        );
    };
    mat.customProgramCacheKey = () => 'getthere-banner-v1';
    return mat;
  }, [map, alphaMap, cloth, height, phase, tint]);

  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(width, height, 8, 22);
    g.translate(0, -height / 2, 0); // pivot at the top so it hangs from its rod
    return g;
  }, [width, height]);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* iron hanging rod */}
      <mesh position={[0, 0.04, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.045, 0.045, width + 0.3, 6]} />
        <meshStandardMaterial color="#2c2a27" roughness={0.55} metalness={0.85} />
      </mesh>
      <mesh geometry={geometry} material={material} castShadow />
    </group>
  );
}
