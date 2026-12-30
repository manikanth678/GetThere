// Weathered masonry material for chapel and world walls.
//
// Built on MeshStandardMaterial + the Poly Haven PBR maps, with a small world-space shader patch that
// breaks up visible texture tiling and adds damp dirt streaks and moss islands. Everything is driven
// by one shared procedural noise texture, so the extra cost is a single texture lookup set and one
// extra shader program for all stone materials (uniforms only differ per material).
import * as THREE from 'three';
import type { TexSet } from './tex';

let noiseTexture: THREE.CanvasTexture | null = null;

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

/** Tileable value noise on a cellsX x cellsY lattice. */
function valueNoise(cellsX: number, cellsY: number, seed: number) {
  const r = rng(seed);
  const grid = new Float32Array(cellsX * cellsY);
  for (let i = 0; i < grid.length; i++) grid[i] = r();
  const wrap = (v: number, m: number) => ((v % m) + m) % m;
  return (u: number, v: number) => {
    const x = u * cellsX;
    const y = v * cellsY;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const ix0 = wrap(x0, cellsX);
    const ix1 = wrap(x0 + 1, cellsX);
    const iy0 = wrap(y0, cellsY);
    const iy1 = wrap(y0 + 1, cellsY);
    const a = grid[iy0 * cellsX + ix0];
    const b = grid[iy0 * cellsX + ix1];
    const c = grid[iy1 * cellsX + ix0];
    const d = grid[iy1 * cellsX + ix1];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}

function fbm(channel: (u: number, v: number) => number, u: number, v: number, octaves: number) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let f = 1;
  for (let o = 0; o < octaves; o++) {
    sum += channel(u * f + o * 0.173, v * f + o * 0.419) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2;
  }
  return sum / norm;
}

/**
 * 256 px RGB tileable noise atlas (linear data):
 *   R = broad low-frequency fbm (patches / macro luminance),
 *   G = medium-frequency fbm (moss islands, grit),
 *   B = anisotropic streaks (vertical damp run-off).
 */
export function getStoneNoise(): THREE.CanvasTexture {
  if (noiseTexture) return noiseTexture;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const img = g.createImageData(S, S);
  const lowA = valueNoise(5, 5, 1337);
  const lowB = valueNoise(10, 10, 7331);
  const medA = valueNoise(13, 13, 4241);
  const medB = valueNoise(26, 26, 9187);
  const strA = valueNoise(24, 3, 5521);
  const strB = valueNoise(48, 6, 8117);
  const raw: [number, number, number][] = [];
  let minR = 1, maxR = 0, minG = 1, maxG = 0, minB = 1, maxB = 0;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      const r = fbm(lowA, u, v, 1) * 0.68 + fbm(lowB, u, v, 1) * 0.32;
      const gr = fbm(medA, u, v, 1) * 0.66 + fbm(medB, u, v, 1) * 0.34;
      const b = fbm(strA, u, v, 1) * 0.7 + fbm(strB, u, v, 1) * 0.3;
      raw.push([r, gr, b]);
      if (r < minR) minR = r;
      if (r > maxR) maxR = r;
      if (gr < minG) minG = gr;
      if (gr > maxG) maxG = gr;
      if (b < minB) minB = b;
      if (b > maxB) maxB = b;
    }
  }
  const norm = (val: number, lo: number, hi: number) => Math.max(0, Math.min(255, Math.round(((val - lo) / (hi - lo)) * 255)));
  let i = 0;
  for (let p = 0; p < S * S; p++) {
    img.data[i++] = norm(raw[p][0], minR, maxR);
    img.data[i++] = norm(raw[p][1], minG, maxG);
    img.data[i++] = norm(raw[p][2], minB, maxB);
    img.data[i++] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  noiseTexture = t;
  return t;
}

export interface StoneOptions extends THREE.MeshStandardMaterialParameters {
  /** 0..1 strength of moss islands (default 0.6). */
  moss?: number;
  /** 0..1 strength of dirt streaks and ground grime (default 0.6). */
  dirt?: number;
  /** 0..1 strength of macro luminance / hue variation that hides tiling (default 0.8). */
  variation?: number;
  /** Lower/upper smoothstep thresholds of the moss field (default 0.64, 0.86). */
  mossRange?: [number, number];
  /** Linear RGB multiplier blended over the albedo in moss patches (default muted moss green). */
  mossTint?: [number, number, number];
  /** Linear RGB multiplier for dirt (default cool damp umber-grey). */
  dirtTint?: [number, number, number];
}

const VERT_PARS = /* glsl */ `
varying vec3 vStonePos;
`;

const VERT_WORLD = /* glsl */ `
#include <begin_vertex>
vStonePos = (modelMatrix * vec4(transformed, 1.0)).xyz;
`;

const FRAG_PARS = /* glsl */ `
uniform sampler2D uStoneNoise;
uniform vec3 uMossTint;
uniform vec3 uDirtTint;
uniform float uMoss;
uniform float uDirt;
uniform float uVar;
uniform vec2 uMossRange;
varying vec3 vStonePos;
float gStoneMoss = 0.0;
float gStoneDirt = 0.0;
`;

const FRAG_MAP = /* glsl */ `
#include <map_fragment>
{
  vec3 sp = vStonePos;
  float n1 = texture2D(uStoneNoise, vec2(sp.x * 0.031 + sp.z * 0.019, sp.y * 0.041 + sp.z * 0.009)).r;
  float n2 = texture2D(uStoneNoise, vec2(sp.x * 0.047 - sp.z * 0.053 + 0.37, sp.y * 0.063 + sp.x * 0.012 + 0.11)).g;
  float st = texture2D(uStoneNoise, vec2((sp.x + sp.z) * 0.29, sp.y * 0.036 + 0.2)).b;
  float macro = n1 * 0.62 + n2 * 0.38;

  // Large-scale luminance and cool/warm drift so the repeating brick pattern reads as one wall.
  float lum = mix(1.0 - 0.15 * uVar, 1.0 + 0.14 * uVar, smoothstep(0.18, 0.82, macro));
  diffuseColor.rgb *= lum;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.88, 0.94, 1.02), smoothstep(0.52, 0.86, n1) * 0.55 * uVar);

  // Damp run-off streaks and grime gathered near the ground.
  float low = 1.0 - smoothstep(-0.5, 2.8, sp.y);
  float dirt = clamp((low * (0.45 + 0.6 * n2) + smoothstep(0.56, 0.84, st) * 0.42 * (0.35 + 0.65 * n2)) * uDirt, 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uDirtTint, dirt);

  // Moss islands that favour low, damp courses of stone; multiply keeps the stone texture detail.
  float lowMoss = 1.0 - smoothstep(0.1, 5.5, sp.y);
  float field = macro * 0.66 + n2 * 0.24 + st * 0.10 + lowMoss * 0.20;
  float moss = clamp(smoothstep(uMossRange.x, uMossRange.y, field) * uMoss, 0.0, 1.0);
  vec3 mossMul = uMossTint * mix(0.72, 1.08, n2);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mossMul + vec3(0.008, 0.014, 0.006), moss * 0.9);

  gStoneMoss = moss;
  gStoneDirt = dirt;
}
`;

const FRAG_ROUGH = /* glsl */ `
#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 1.0, clamp(gStoneMoss * 0.75 + gStoneDirt * 0.45, 0.0, 1.0));
`;

// Shared (module-level) function so three.js derives one program cache key for every stone material.
function injectStoneShader(shader: { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> }) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
    .replace('#include <begin_vertex>', VERT_WORLD);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
    .replace('#include <map_fragment>', FRAG_MAP)
    .replace('#include <roughnessmap_fragment>', FRAG_ROUGH);
}

/** PBR masonry material with world-space anti-tiling variation, moss and dirt. */
export function pbrStone(set: TexSet, opts: StoneOptions = {}): THREE.MeshStandardMaterial {
  const {
    moss = 0.6,
    dirt = 0.6,
    variation = 0.8,
    mossRange = [0.64, 0.86] as [number, number],
    mossTint = [0.62, 0.80, 0.54] as [number, number, number],
    dirtTint = [0.55, 0.50, 0.44] as [number, number, number],
    ...matOpts
  } = opts;
  const mat = new THREE.MeshStandardMaterial({
    map: set.diff,
    normalMap: set.nor,
    roughnessMap: set.arm,
    metalnessMap: set.arm,
    aoMap: set.arm,
    aoMapIntensity: 0.85,
    roughness: 1,
    metalness: 0,
    ...matOpts,
  });
  const noise = getStoneNoise();
  const uniforms = {
    uStoneNoise: { value: noise },
    uMossTint: { value: new THREE.Color(mossTint[0], mossTint[1], mossTint[2]) },
    uDirtTint: { value: new THREE.Color(dirtTint[0], dirtTint[1], dirtTint[2]) },
    uMoss: { value: moss },
    uDirt: { value: dirt },
    uVar: { value: variation },
    uMossRange: { value: new THREE.Vector2(mossRange[0], mossRange[1]) },
  };
  mat.onBeforeCompile = (shader) => {
    injectStoneShader(shader);
    Object.assign(shader.uniforms, uniforms);
  };
  mat.customProgramCacheKey = () => `getthere-stone-v1`;
  return mat;
}

/**
 * Physical patch size (metres) of each Poly Haven wall set (from the Poly Haven metadata used at
 * fetch time). Geometry UVs throughout the world are authored in 2.4 m tiles, so the texture repeat
 * is 2.4 / patch to keep brick courses at their true real-world scale.
 */
export const STONE_PATCH_METRES = {
  castle_wall: 2.0,
  castle_ashlar: 2.055,
  castle_ruin: 2.0,
} as const;

export type StoneSetName = keyof typeof STONE_PATCH_METRES;

/** Texture repeat factor for useTexSet() so a set's physical patch size is respected. */
export function stoneRepeat(setName: StoneSetName): number {
  return 2.4 / STONE_PATCH_METRES[setName];
}
