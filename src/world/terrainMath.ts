// Deterministic terrain model shared by the visual mesh, the physics collider and gameplay
// (spawn height, minimap, camera ground clamp). The Awakening District is a 260 m plate
// whose walkable top is roughly 100 × 90 m, ringed by unclimbable cliffs.
import { createNoise2D } from 'simplex-noise';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const noiseA = createNoise2D(mulberry32(1337));
const noiseB = createNoise2D(mulberry32(7331));

export const TERRAIN_SIZE = 300;
export const TERRAIN_SEGMENTS = 170;
export const TERRAIN_HALF = TERRAIN_SIZE / 2;
export const PLATEAU_CENTER = { x: 0, z: -6 };

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function fbm(n: (x: number, y: number) => number, x: number, y: number, octaves = 4): number {
  let amp = 0.5;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * n(x * freq, y * freq);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

/** Centre line of the pilgrim path from the spawn clearing to the chapel doors. */
export function pathX(z: number): number {
  if (z <= -8) return 0;
  return 2.2 * Math.sin((z + 8) * 0.06);
}

/** Superellipse radius: < 1 on the plateau top, 1 at the cliff lip, > 1 on the drop. */
export function plateauR(x: number, z: number): number {
  const px = (x - PLATEAU_CENTER.x) / 58;
  const pz = (z - PLATEAU_CENTER.z) / 49;
  let r = Math.pow(Math.pow(Math.abs(px), 3) + Math.pow(Math.abs(pz), 3), 1 / 3);
  // break the regularity of the rim
  const edgeNoise = fbm(noiseA, x * 0.045 + 11, z * 0.045 - 7, 3);
  r += edgeNoise * 0.085;
  // carve a wider shelf on the south-east for the graveyard terrace
  const gx = (x - 26) / 22;
  const gz = (z - 10) / 22;
  const terrace = 1 - Math.max(0, Math.sqrt(gx * gx + gz * gz) - 0.35);
  r -= Math.max(0, terrace) * 0.08;
  return r;
}

function plateauRolling(x: number, z: number): number {
  const big = fbm(noiseA, x * 0.028 + 3.2, z * 0.028 - 1.7, 4);
  const small = noiseB(x * 0.16, z * 0.16);
  return big * 1.9 + small * 0.22 - 0.25;
}

/** 1 where the terrain is flattened to y = 0 (chapel footprint, courtyard, path, spawn). */
function flatWeight(x: number, z: number): number {
  // chapel + courtyard apron
  const dx = Math.max(0, Math.abs(x) - 9.5);
  const dz = Math.max(0, -41.5 - z, z + 3.0);
  const dChapel = Math.sqrt(dx * dx + dz * dz);
  let w = 1 - smoothstep(1.5, 9, dChapel);

  // pilgrim path (grass worn to dirt)
  if (z > -14 && z < 52) {
    const px = pathX(Math.max(-8, z));
    const dPath = Math.abs(x - (z < -8 ? px * 0 + px : px));
    w = Math.max(w, 1 - smoothstep(2.2, 7.5, dPath));
  }
  // spawn clearing
  const dSpawn = Math.hypot(x - pathX(26), z - 26);
  w = Math.max(w, (1 - smoothstep(5, 12, dSpawn)) * 0.92);
  return clamp(w, 0, 1);
}

export function terrainHeight(x: number, z: number): number {
  const r = plateauR(x, z);
  const rolling = plateauRolling(x, z);
  const w = flatWeight(x, z);
  const top = lerp(rolling, 0, w);

  if (r <= 1.0) return top;

  // cliff drop
  const t = smoothstep(1.0, 1.36, r);
  const rim = lerp(rolling, 0, flatWeight(x, z));
  const crag =
    fbm(noiseB, x * 0.16, z * 0.16, 3) * 7 +
    fbm(noiseA, x * 0.5, z * 0.5, 2) * 2.2 +
    Math.sin(z * 0.09 + x * 0.03) * 1.6;
  const valley =
    -62 +
    fbm(noiseA, x * 0.012 + 40, z * 0.012, 3) * 5 -
    smoothstep(-55, -150, z) * 5 +
    fbm(noiseB, x * 0.05, z * 0.05, 2) * 1.5;
  let y = lerp(rim, valley, t);
  y += crag * 4.0 * t * (1 - t) * (0.55 + 0.45 * smoothstep(1.0, 1.25, r));
  return y;
}

/** Ground height when standing inside the chapel (its floor slab sits slightly above terrain). */
export const CHAPEL_FLOOR_Y = 0.14;

export function playerGroundY(x: number, z: number): number {
  const h = terrainHeight(x, z);
  const inside = Math.abs(x) < 6.6 && z < -8.6 && z > -37.4;
  return inside ? Math.max(h, CHAPEL_FLOOR_Y) : h;
}

export function isOnPlateau(x: number, z: number, margin = 0.955): boolean {
  return plateauR(x, z) < margin;
}

/** Clamp a position back inside the playable plateau if it has strayed past the cliff lip. */
export function clampToPlateau(pos: { x: number; z: number }): boolean {
  if (plateauR(pos.x, pos.z) <= 0.955) return false;
  let lo = 0;
  let hi = 1;
  const cx = PLATEAU_CENTER.x;
  const cz = PLATEAU_CENTER.z;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    const x = lerp(pos.x, cx, mid);
    const z = lerp(pos.z, cz, mid);
    if (plateauR(x, z) <= 0.95) hi = mid;
    else lo = mid;
  }
  pos.x = lerp(pos.x, cx, hi);
  pos.z = lerp(pos.z, cz, hi);
  return true;
}

/** 0..1 path weight used for the terrain splat shader (dirt path vs grass). */
export function pathWeight(x: number, z: number): number {
  let w = 0;
  if (z > -9 && z < 50) {
    const px = pathX(Math.max(-8, z));
    w = Math.max(w, 1 - smoothstep(1.9, 3.6, Math.abs(x - px)));
  }
  // chapel courtyard gravel apron
  const dx = Math.max(0, Math.abs(x) - 8.8);
  const dz = Math.max(0, -41.5 - z, z + 3.4);
  const d = Math.hypot(dx, dz);
  w = Math.max(w, 1 - smoothstep(0.0, 5.5, d));
  // spawn clearing
  w = Math.max(w, (1 - smoothstep(3.0, 7.5, Math.hypot(x - pathX(26), z - 26))) * 0.85);
  return clamp(w, 0, 1);
}

export const SPAWN = { x: pathX(26), z: 26 };
