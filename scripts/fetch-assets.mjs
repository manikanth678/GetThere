// Downloads every third-party asset used by GetThere Phase 1 from Poly Haven (CC0).
// Raw downloads go to .asset-cache/ (git-ignored); `npm run assets:optimize` turns them
// into the compact runtime files under public/assets/. Every asset is recorded in ASSETS.md.
import { mkdir, writeFile, readFile, access } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(ROOT, '.asset-cache');
const UA = { 'User-Agent': 'GetTherePhase1/0.1 (asset fetcher)' };

export const HDRI = { id: 'belfast_sunset_puresky', res: '2k', out: 'belfast_sunset_puresky_2k.hdr' };

// name -> { res, maps: { diff, nor_gl, arm } }. `size` is the runtime WebP cap in px (default 2048).
// Physical patch sizes (Poly Haven metadata) live beside the runtime names in src/world/tex.ts.
export const TEXTURES = [
  { id: 'castle_wall_varriation', res: '2k', out: 'castle_wall' }, // 2.0 m cool grey/brown castle rubble wall
  { id: 'stone_wall_05', res: '2k', out: 'castle_ashlar', size: 1024 }, // 2.055 m dressed ashlar blocks
  { id: 'mossy_stone_wall', res: '2k', out: 'castle_ruin', size: 1024 }, // 2.0 m mossy fortress stone
  { id: 'cliff_side', res: '2k', out: 'cliff' },
  { id: 'mossy_rock', res: '2k', out: 'rock' },
  { id: 'grass_path_2', res: '2k', out: 'ground' },
  { id: 'stony_dirt_path', res: '2k', out: 'path' },
  { id: 'mossy_cobblestone', res: '2k', out: 'cobble' },
  { id: 'rough_linen', res: '1k', out: 'cloth' },
  { id: 'rusty_metal_02', res: '2k', out: 'metal' },
  { id: 'weathered_planks', res: '1k', out: 'wood' },
  { id: 'bark_brown_02', res: '1k', out: 'bark' },
  { id: 'castle_wall_slates', res: '1k', out: 'citystone' },
  { id: 'red_slate_roof_tiles_01', res: '1k', out: 'roof' },
];

export const MODELS = [
  { id: 'gothic_statue', res: '1k', ratio: 0.6 },
  { id: 'dead_tree_trunk_02', res: '1k', ratio: 0.45 },
  { id: 'rock_moss_set_01', res: '1k', ratio: 0.5 },
  { id: 'large_castle_door', res: '1k', ratio: 0.8 },
  { id: 'stone_fire_pit', res: '1k', ratio: 0.8 },
  { id: 'brass_candleholders', res: '1k', ratio: 0.6 },
  { id: 'antique_estoc', res: '1k', ratio: 0.7 },
  { id: 'lantern_chandelier_01', res: '1k', ratio: 0.6 },
  { id: 'large_iron_gate', res: '1k', ratio: 0.6 },
];

const exists = (p) => access(p).then(() => true, () => false);

async function getJSON(url) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
}

async function download(url, dest) {
  if (await exists(dest)) return;
  await mkdir(dirname(dest), { recursive: true });
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  await pipeline(Readable.fromWeb(r.body), createWriteStream(dest));
}

async function fetchHdri() {
  const files = await getJSON(`https://api.polyhaven.com/files/${HDRI.id}`);
  const url = files.hdri[HDRI.res].hdr.url;
  await download(url, join(CACHE, 'hdri', HDRI.out));
  console.log('hdri', HDRI.id);
}

async function fetchTexture(t) {
  const files = await getJSON(`https://api.polyhaven.com/files/${t.id}`);
  const mapNames = { diff: 'Diffuse', nor: 'nor_gl', arm: 'arm' };
  for (const [short, key] of Object.entries(mapNames)) {
    const entry = files[key]?.[t.res]?.jpg;
    if (!entry) { console.warn('missing map', t.id, key); continue; }
    await download(entry.url, join(CACHE, 'textures', `${t.out}_${short}.jpg`));
  }
  console.log('texture', t.id, '->', t.out);
}

async function fetchModel(m) {
  const files = await getJSON(`https://api.polyhaven.com/files/${m.id}`);
  const entry = files.gltf[m.res].gltf;
  const base = join(CACHE, 'models', m.id);
  const gltfPath = join(base, `${m.id}.gltf`);
  await download(entry.url, gltfPath);
  for (const [rel, info] of Object.entries(entry.include ?? {})) {
    await download(info.url, join(base, rel));
  }
  console.log('model', m.id);
}

const only = process.argv.slice(2);
const tasks = [];
if (!only.length || only.includes('hdri')) tasks.push(fetchHdri());
if (!only.length || only.includes('textures')) {
  for (const t of TEXTURES) tasks.push(fetchTexture(t));
}
if (!only.length || only.includes('models')) {
  for (const m of MODELS) tasks.push(fetchModel(m));
}
// limited concurrency so the free CDN is treated politely
const queue = [...tasks];
await Promise.all(Array.from({ length: 4 }, async () => {
  while (queue.length) {
    const job = queue.shift();
    try { await job; } catch (e) { console.error('FAILED', e.message); process.exitCode = 1; }
  }
}));
await writeFile(join(CACHE, 'manifest.json'), JSON.stringify({ HDRI, TEXTURES, MODELS }, null, 2));
console.log('done');
