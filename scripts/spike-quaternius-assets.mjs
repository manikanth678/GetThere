// M1-P spike only: turns the free CC0 Quaternius packs into compact WebP-in-GLB files under
// public/assets/spike/quaternius/ for the in-scene comparison against the Wanderer
// (open the game with ?spike=quaternius). Nothing in the normal game build references these files.
//
// Raw zips (CC0, .asset-cache is git-ignored) are expected at:
//   .asset-cache/quaternius/universal-base-characters-standard.zip   (itch.io: quaternius/universal-base-characters, free Standard)
//   .asset-cache/quaternius/universal-animation-library-standard.zip (itch.io: quaternius/universal-animation-library, free Standard)
// Extract both into .asset-cache/quaternius/extracted/ first, then run:
//   node scripts/spike-quaternius-assets.mjs
import { access, copyFile, mkdir, readdir, rm, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { dedup, prune, textureCompress } from '@gltf-transform/functions';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(ROOT, '.asset-cache', 'quaternius');
const EXTRACT = join(CACHE, 'extracted');
const OUT = join(ROOT, 'public', 'assets', 'spike', 'quaternius');

const ZIPS = ['universal-base-characters-standard.zip', 'universal-animation-library-standard.zip'];
for (const z of ZIPS) await access(join(CACHE, z)).catch(() => {
  console.error(`Missing ${join(CACHE, z)} — download the free Standard zip from itch.io (see header of this file).`);
  process.exit(1);
});

// fresh extraction so stale files can never leak into the build
await rm(EXTRACT, { recursive: true, force: true });
await mkdir(EXTRACT, { recursive: true });
for (const z of ZIPS) execFileSync('unzip', ['-q', '-o', join(CACHE, z), '-d', EXTRACT]);

const UBC = join(EXTRACT, 'Universal Base Characters[Standard]');
const UAL = join(EXTRACT, 'Universal Animation Library[Standard]');

// The free Standard zip ships T_Eye_Normal.png / T_Hair_1_Normal.png, but the base .gltf files
// reference them with a `_png` suffix. Alias the two names so the glTF readers can resolve them.
const GODOT_DIR = join(UBC, 'Base Characters/Godot - UE');
for (const [from, to] of [['T_Eye_Normal.png', 'T_Eye_Normal_png.png'], ['T_Hair_1_Normal.png', 'T_Hair_1_Normal_png.png']]) {
  await copyFile(join(GODOT_DIR, from), join(GODOT_DIR, to));
}

const OUTPUTS = [
  { out: 'male.glb', src: join(UBC, 'Base Characters/Godot - UE/Superhero_Male_FullBody.gltf') },
  { out: 'female.glb', src: join(UBC, 'Base Characters/Godot - UE/Superhero_Female_FullBody.gltf') },
  { out: 'hair-short.glb', src: join(UBC, 'Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/Hair_SimpleParted.gltf') },
  { out: 'hair-buzzed.glb', src: join(UBC, 'Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/Hair_Buzzed.gltf') },
  { out: 'hair-beard.glb', src: join(UBC, 'Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/Hair_Beard.gltf') },
  { out: 'hair-long.glb', src: join(UBC, 'Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/Hair_Long.gltf') },
  { out: 'hair-buns.glb', src: join(UBC, 'Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/Hair_Buns.gltf') },
];

await mkdir(OUT, { recursive: true });
for (const f of await readdir(OUT)) await rm(join(OUT, f), { force: true });

const io = new NodeIO();
let total = 0;
for (const { out, src } of OUTPUTS) {
  const doc = await io.read(src);
  await doc.transform(
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 86 }),
    dedup(),
    prune(),
  );
  const dst = join(OUT, out);
  await io.write(dst, doc);
  const s = await stat(dst);
  total += s.size;
  // triangle + joint stats for the spike report
  let tris = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices();
      const pos = prim.getAttribute('POSITION');
      tris += idx ? idx.getCount() / 3 : (pos?.getCount() ?? 0) / 3;
    }
  }
  console.log(`${out.padEnd(15)} ${(s.size / 1024).toFixed(0).padStart(5)} KB  ${Math.round(tris)} tris  ${doc.getRoot().listSkins()[0]?.listJoints().length ?? 0} joints`);
}

// Universal Animation Library (root motion disabled variant, shared humanoid rig)
const animSrc = join(UAL, 'Unreal-Godot/UAL1_Standard.glb');
await copyFile(animSrc, join(OUT, 'animations.glb'));
const animSize = (await stat(join(OUT, 'animations.glb'))).size;
total += animSize;
console.log(`animations.glb  ${(animSize / 1024).toFixed(0).padStart(5)} KB  (43 clips, root motion off)`);

await copyFile(join(UBC, 'License_Standard.txt'), join(OUT, 'LICENSE-quaternius-cc0.txt'));
await copyFile(join(UAL, 'License.txt'), join(OUT, 'LICENSE-quaternius-ual-cc0.txt'));
console.log(`spike assets total: ${(total / 1024 / 1024).toFixed(2)} MiB -> public/assets/spike/quaternius/`);
