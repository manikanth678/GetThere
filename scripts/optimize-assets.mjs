// Converts the raw Poly Haven cache (.asset-cache) into compact runtime assets under
// public/assets: WebP PBR texture sets, WebP-in-GLB models (weld + simplify + prune) and the HDRI.
import { copyFile, mkdir, readFile, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { dedup, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(ROOT, '.asset-cache');
const OUT = join(ROOT, 'public', 'assets');
const { HDRI, TEXTURES, MODELS } = JSON.parse(await readFile(join(CACHE, 'manifest.json'), 'utf8'));

await mkdir(join(OUT, 'hdri'), { recursive: true });
await mkdir(join(OUT, 'textures'), { recursive: true });
await mkdir(join(OUT, 'models'), { recursive: true });

await copyFile(join(CACHE, 'hdri', HDRI.out), join(OUT, 'hdri', HDRI.out));
console.log('hdri copied');

for (const t of TEXTURES) {
  for (const map of ['diff', 'nor', 'arm']) {
    const src = join(CACHE, 'textures', `${t.out}_${map}.jpg`);
    const dst = join(OUT, 'textures', `${t.out}_${map}.webp`);
    const size = t.size ?? 2048;
    const img = sharp(src).resize(size, size, { fit: 'inside', withoutEnlargement: true });
    await img.webp({ quality: map === 'nor' ? 92 : 86 }).toFile(dst);
  }
  console.log('texture set', t.out);
}

const io = new NodeIO();
for (const m of MODELS) {
  const src = join(CACHE, 'models', m.id, `${m.id}.gltf`);
  const dst = join(OUT, 'models', `${m.id}.glb`);
  const doc = await io.read(src);
  await doc.transform(
    weld(),
    simplify({ simplifier: MeshoptSimplifier, ratio: m.ratio, error: 0.001 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 84 }),
    dedup(),
    prune(),
  );
  await io.write(dst, doc);
  const s = await stat(dst);
  console.log('model', m.id, (s.size / 1024 / 1024).toFixed(2) + ' MiB');
}
console.log('optimize complete');
