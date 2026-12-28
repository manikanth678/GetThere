import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { runtime } from '../character/runtime';
import { wind } from './Cloth';

const VERT = /* glsl */ `
attribute float aPhase;
attribute float aSize;
uniform float uTime;
uniform vec3 uCenter;
uniform float uRange;
uniform float uRise;
uniform float uPixelRatio;
varying float vAlpha;
varying float vPhase;
void main() {
  vec3 p = position;
  float sp = 0.5 + fract(aPhase * 7.13);
  p.x = mod(p.x * uRange + uTime * (0.25 + sp * 0.55) - uCenter.x + uRange * 0.5, uRange) - uRange * 0.5 + uCenter.x;
  p.z = mod(p.z * uRange + uTime * (0.16 + fract(aPhase * 3.7) * 0.4) - uCenter.z + uRange * 0.5, uRange) - uRange * 0.5 + uCenter.z;
  float ySpan = 15.0;
  p.y = mod(p.y * ySpan + uTime * uRise * (0.5 + sp) - (uCenter.y - 2.0), ySpan) - 2.0 + uCenter.y;
  p.x += sin(uTime * 0.7 + aPhase * 19.0) * 0.6;
  p.z += cos(uTime * 0.55 + aPhase * 23.0) * 0.6;
  vAlpha = 0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * (0.6 + sp) + aPhase * 31.0));
  vPhase = aPhase;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(aSize * uPixelRatio * (260.0 / max(2.0, -mv.z)), 1.0, 28.0);
}
`;

const FRAG = /* glsl */ `
precision highp float;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uOpacity;
varying float vAlpha;
varying float vPhase;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  if (d > 1.0) discard;
  float soft = pow(1.0 - d, 2.2);
  vec3 col = mix(uColorA, uColorB, fract(vPhase * 5.7));
  gl_FragColor = vec4(col, soft * uOpacity * vAlpha);
}
`;

interface LayerProps {
  count: number;
  range: number;
  rise: number;
  size: number;
  colorA: string;
  colorB: string;
  opacity: number;
  additive: boolean;
  seed: number;
}

function ParticleLayer({ count, range, rise, size, colorA, colorB, opacity, additive, seed }: LayerProps) {
  const dpr = useThree((s) => s.viewport.dpr);
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const { geo, mat } = useMemo(() => {
    let s = seed >>> 0 || 1;
    const r = () => {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return ((s >>> 0) % 100000) / 100000;
    };
    const pos = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    const sz = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = r();
      pos[i * 3 + 1] = r();
      pos[i * 3 + 2] = r();
      phase[i] = r();
      sz[i] = size * (0.45 + r() * 1.25);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    const m = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uCenter: { value: new THREE.Vector3() },
        uRange: { value: range },
        uRise: { value: rise },
        uPixelRatio: { value: Math.min(dpr, 2) },
        uColorA: { value: new THREE.Color(colorA) },
        uColorB: { value: new THREE.Color(colorB) },
        uOpacity: { value: opacity },
      },
    });
    return { geo: g, mat: m };
  }, [count, range, rise, size, colorA, colorB, opacity, additive, seed, dpr]);

  useFrame(() => {
    const m = matRef.current;
    if (!m) return;
    m.uniforms.uTime.value = wind.time.value;
    m.uniforms.uCenter.value.copy(runtime.player.pos);
  });

  return <points geometry={geo} material={mat} frustumCulled={false} ref={(p) => { if (p) matRef.current = mat; }} renderOrder={5} />;
}

/** Golden dust motes and drifting ash / leaves across the Awakening District. */
export default function Atmosphere({ lowQuality = false }: { lowQuality?: boolean }) {
  return (
    <group name="atmosphere">
      <ParticleLayer
        count={lowQuality ? 260 : 620}
        range={46}
        rise={0.28}
        size={0.42}
        colorA="#ffe3a3"
        colorB="#ffb65c"
        opacity={0.75}
        additive
        seed={17}
      />
      <ParticleLayer
        count={lowQuality ? 120 : 300}
        range={52}
        rise={-0.42}
        size={0.34}
        colorA="#b9b1a0"
        colorB="#6f6658"
        opacity={0.55}
        additive={false}
        seed={73}
      />
      <ParticleLayer
        count={lowQuality ? 60 : 130}
        range={60}
        rise={-0.2}
        size={0.55}
        colorA="#8d7a45"
        colorB="#5f4c2a"
        opacity={0.65}
        additive={false}
        seed={121}
      />
    </group>
  );
}
