import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { wind } from './Cloth';
import { plateauR, pathWeight, terrainHeight, SPAWN } from './terrainMath';

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

function makeBladeGeometry(): THREE.BufferGeometry {
  // tapered blade with a slight natural curve; 5 cross-sections × 2 verts
  const levels = 5;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < levels; i++) {
    const t = i / (levels - 1);
    const half = 0.055 * (1 - t * 0.92);
    const curveZ = t * t * 0.16;
    const y = t;
    positions.push(-half, y, curveZ, half, y, curveZ);
    uvs.push(0, t, 1, t);
    if (i < levels - 1) {
      const k = i * 2;
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(positions.length).fill(0).map((_, i) => (i % 3 === 1 ? 0.35 : i % 3 === 2 ? 1 : 0)), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.normalizeNormals();
  return g;
}

/** Instanced wind-swept grass covering the plateau top (vertex-shader wind, no per-frame CPU work). */
export default function Grass({ lowQuality = false }: { lowQuality?: boolean }) {
  // Low keeps the meadow readable near the path with ~1/7th of High's blades (was 8 000).
  const count = lowQuality ? 3200 : 24000;
  const data = useMemo(() => {
    const base = makeBladeGeometry();
    const r = rng(lowQuality ? 404 : 202);
    const phases = new Float32Array(count);
    const heights = new Float32Array(count);
    const matrices: number[] = [];
    const colors: number[] = [];
    const dummy = new THREE.Object3D();
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < count * 12) {
      guard++;
      const x = (r() - 0.5) * 118;
      const z = -6 + (r() - 0.5) * 102;
      const pr = plateauR(x, z);
      if (pr > 0.935) continue;
      // thinner grass where the ground is bare path / courtyard apron
      const pw = pathWeight(x, z);
      if (pw > 0.42 && r() < 0.94) continue;
      if (pw > 0.2 && r() < 0.45) continue;
      // keep the chapel footprint, courtyard paving and the spawn close-up clear
      if (Math.abs(x) < 8.6 && z < -1.8 && z > -40) continue;
      if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 2.3) continue;
      // graveyard interior: sparse
      if (Math.hypot(x - 26, z - 9) < 13 && r() < 0.72) continue;
      // clear the ring around the checkpoint fire
      if (Math.hypot(x - 11.5, z - 5.2) < 2.4) continue;
      // random clumping: reject more in some patches
      const clump = Math.sin(x * 0.21 + 1.3) * Math.cos(z * 0.17 - 0.6);
      if (clump < -0.45 && r() < 0.6) continue;
      const y = terrainHeight(x, z) - 0.04;
      const nearPath = pw > 0.12 ? 0.55 : 1;
      const h = (0.32 + r() * 0.44 + (clump > 0.35 ? 0.16 : 0)) * nearPath * (lowQuality ? 1.15 : 1);
      const w = (0.75 + r() * 0.7) * (0.8 + h * 0.4);
      dummy.position.set(x, y, z);
      dummy.rotation.set((r() - 0.5) * 0.24, r() * Math.PI * 2, (r() - 0.5) * 0.2);
      dummy.scale.set(w, h, w);
      dummy.updateMatrix();
      matrices.push(...dummy.matrix.elements);
      phases[placed] = r() * Math.PI * 2;
      heights[placed] = h;
      // olive green to dry golden / umber variation
      const dry = Math.min(1, Math.max(0, 0.35 + 0.45 * Math.sin(x * 0.11 + z * 0.07) + (r() - 0.5) * 0.5));
      const shade = 0.72 + r() * 0.42;
      // deep olive green in damp hollows -> dry umber-gold on exposed crests
      const cr = (0.085 + dry * 0.15) * shade;
      const cg = (0.105 + dry * 0.095) * shade;
      const cb = (0.05 + dry * 0.03) * shade;
      colors.push(cr, cg, cb);
      placed++;
    }
    base.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases.subarray(0, placed), 1));
    base.setAttribute('aHeight', new THREE.InstancedBufferAttribute(heights.subarray(0, placed), 1));

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.3,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = wind.time;
      shader.uniforms.uWindGust = wind.gust;
      shader.vertexShader =
        /* glsl */ `
attribute float aPhase;
attribute float aHeight;
uniform float uWindTime;
uniform float uWindGust;
varying float vGrassH;
varying float vGrassPh;
` +
        shader.vertexShader
          .replace(
            '#include <beginnormal_vertex>',
            /* glsl */ `#include <beginnormal_vertex>
  float gT0 = uv.y;
  float gBend0 = gT0 * gT0;
  vec3 gtWp0 = vec3(0.0);
  #ifdef USE_INSTANCING
    gtWp0 = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  #else
    gtWp0 = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  #endif
  float gPh0 = gtWp0.x * 0.36 + gtWp0.z * 0.29 + aPhase;
  float gWave0 = sin(uWindTime * 1.9 + gPh0) * 0.6 + sin(uWindTime * 3.6 + gPh0 * 1.7) * 0.24;
  objectNormal = normalize(vec3(objectNormal.x + gWave0 * gBend0 * 0.55, objectNormal.y, objectNormal.z + 0.25 * gBend0));
`,
          )
          .replace(
            '#include <begin_vertex>',
            /* glsl */ `
  vec3 transformed = vec3(position);
  vGrassH = uv.y;
  vGrassPh = gPh0;
  float gBend = gT0 * gT0;
  float gGust = sin(uWindTime * 0.52 + gtWp0.x * 0.055 - gtWp0.z * 0.04) * 0.5 + 0.5;
  float gWind = (0.32 + 0.68 * gGust) * uWindGust;
  transformed.x += (sin(uWindTime * 1.9 + gPh0) * 0.62 + sin(uWindTime * 3.7 + gPh0 * 1.7) * 0.26) * gBend * aHeight * gWind;
  transformed.z += cos(uWindTime * 1.3 + gPh0 * 1.15) * gBend * aHeight * 0.26 * gWind;
  transformed.y -= abs(gWave0) * gBend * aHeight * 0.2 * gWind;
  transformed.x *= 1.0 + gBend * 0.25;
`,
          );
    };
    mat.customProgramCacheKey = () => 'getthere-grass-v3';

    const geo = base.clone();
    // instancedMesh needs its own geometry clone to carry instanced attributes safely
    geo.setAttribute('aPhase', base.getAttribute('aPhase'));
    geo.setAttribute('aHeight', base.getAttribute('aHeight'));
    return { baseGeo: geo, material: mat, matrices, colors, placed, count };
  }, [count, lowQuality]);

  // Fill instance buffers in a layout effect (runs after commit, before paint). A ref callback
  // would race with R3F's arg reconstruction when the quality preset swaps the instance count.
  const meshRef = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const el = meshRef.current;
    if (!el) return;
    const arr = el.instanceMatrix.array as Float32Array;
    const n = Math.min(data.placed, Math.floor(arr.length / 16));
    arr.set(n * 16 === data.matrices.length ? data.matrices : data.matrices.slice(0, n * 16));
    el.count = n;
    el.instanceMatrix.needsUpdate = true;
    const cols = n * 3 === data.colors.length ? data.colors : data.colors.slice(0, n * 3);
    el.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cols), 3);
    el.instanceColor.needsUpdate = true;
    el.frustumCulled = false;
  }, [data]);

  return (
    <instancedMesh ref={meshRef} args={[data.baseGeo, data.material, data.count]} receiveShadow frustumCulled={false} name="grass" />
  );
}
