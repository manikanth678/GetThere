# GetThere — Asset Register (Phase 1 + M1-P spike)

Every third-party asset in GetThere Phase 1 comes from **Poly Haven** and is released under **CC0 1.0 (public domain)** — no attribution is legally required, but every source is recorded here. Fonts are under the **SIL Open Font License 1.1**. Everything else in the game is original work authored for this project (procedural geometry, shaders and canvas textures), with no third-party licences attached. The Phase 2 M1-P character comparison adds **Quaternius** CC0 test assets (§6) that are spike-only and not referenced by gameplay.

- **Runtime asset weight:** ~43 MB total in `public/assets/` (HDRI 4.4 MB, 12 texture sets 27 MB, 9 models 12 MB). Largest single file: `public/assets/hdri/belfast_sunset_puresky_2k.hdr` at **4.4 MB** (limit: 25 MiB).
- **Reproducible pipeline:** `npm run assets:fetch` downloads the raw Poly Haven files into `.asset-cache/` (git-ignored); `npm run assets:optimize` writes the compact runtime files in `public/assets/`. The raw cache is not needed to run or build the game.
- **Nothing has to be supplied manually.** All assets listed below were downloaded, optimised and visually verified in-game. To refresh them, run the two commands above with network access.

Runtime-format note: textures are shipped as **WebP** (diffuse sRGB, OpenGL normal maps, packed AO/Roughness/Metalness) and models as **optimised GLB** (welded, pruned, deduplicated, simplified, embedded 1K WebP textures). KTX2/Basis is deliberately *not* used at runtime in Phase 1 because the bundled KTX2 transcoder adds roughly 2 MB of WASM/JS and compressed-texture support is inconsistent on software WebGL; moving to KTX2 is a drop-in follow-up (the `ktx2-encoder` dev dependency is already installed) once real-GPU performance is profiled. See *Known limitations* in `README.md`.

---

## 1. Lighting — HDRI (Poly Haven, CC0)

| Asset | Poly Haven ID | Author(s) | Source resolution | Runtime file |
| --- | --- | --- | --- | --- |
| Belfast Sunset (Pure Sky) | `belfast_sunset_puresky` | Greg Zaal, Dimitrios Savva, Jarod Guest | 2K HDR | `public/assets/hdri/belfast_sunset_puresky_2k.hdr` |

Used for IBL (`scene.environment` through `PMREMGenerator`) and re-lit by the custom dusk sky dome (`src/world/Sky.tsx`). The HDRI sun is rotated to line up with the directional sun vector `SUN_DIR = (-0.62, 0.3, 0.72)`.

## 2. PBR Texture Sets (Poly Haven, CC0)

Each set ships as three WebP maps in `public/assets/textures/`: `<name>_diff.webp` (albedo, sRGB), `<name>_nor.webp` (OpenGL normal), `<name>_arm.webp` (R=AO, G=roughness, B=metalness). Source resolution is 2K (1K for cloth, wood, bark, citystone and roof); runtime maps are capped at 2048 px, quality 86 (92 for normals).

| Runtime name | Poly Haven ID | Original name | Author(s) | Used for |
| --- | --- | --- | --- | --- |
| `chapel_wall` | `medieval_blocks_02` | Medieval Blocks 02 | Rob Tuytel | Chapel walls, towers, shrine stele, braziers, ruins, graveyard stone |
| `cliff` | `cliff_side` | Cliff Side | James Ray Cock, Jenelle van Heerden, Dario Barresi | Plateau cliff faces and rock outcrops |
| `rock` | `mossy_rock` | Mossy Rock | Rob Tuytel | Mossy boulders and scattered stones |
| `ground` | `grass_path_2` | Grass Path 2 | Rob Tuytel | Plateau soil under the grass |
| `path` | `stony_dirt_path` | Stony Dirt Path | eye-candy.xyz | Pilgrim path and chapel apron |
| `cobble` | `mossy_cobblestone` | Mossy Cobblestone | Sơn Nguyễn | Chapel floor, apse steps, courtyard paving |
| `cloth` | `rough_linen` | Rough Linen | colormass, Rico Cilliers | Banners, character cloak, tabard, leather |
| `metal` | `rusty_metal_02` | Rusty Metal 02 | Rob Tuytel | Knight armour, weapons, iron bowls, gate, chandelier |
| `wood` | `weathered_planks` | Weathered Planks | Dario Barresi, Dimitrios Savva | Doors, pews, beams, debris |
| `bark` | `bark_brown_02` | Bark Brown 02 | Rob Tuytel | Procedural dead trees |
| `citystone` | `castle_wall_slates` | Castle Wall Slates | Rob Tuytel | Fallen city Aetherion, watchtower, cloister |
| `roof` | `red_slate_roof_tiles_01` | Red Slate Roof Tiles 01 | Rob Tuytel | Ruined roofs, cloister, watchtower cap |

## 3. 3D Models (Poly Haven, CC0)

Optimised to GLB in `public/assets/models/` with `@gltf-transform` (weld, dedup, prune, simplify, 1K embedded WebP textures).

| Runtime file | Poly Haven ID | Original name | Author(s) | Runtime role |
| --- | --- | --- | --- | --- |
| `gothic_statue.glb` | `gothic_statue` | Gothic Statue | Benny Weimer | Weeping Sentinel shrine in the western ruins / graveyard |
| `dead_tree_trunk_02.glb` | `dead_tree_trunk_02` | Dead Tree Trunk 02 | Jenelle van Heerden, Rico Cilliers | Fallen boughs lying across the district |
| `rock_moss_set_01.glb` | `rock_moss_set_01` | Rock Moss Set 01 | Kless Gyzen | Six mossy rocks scattered over the plateau |
| `large_castle_door.glb` | `large_castle_door` | Large Castle Door | Tina | Chapel entrance doors (frame, left and right leaves) |
| `stone_fire_pit.glb` | `stone_fire_pit` | Stone Fire Pit | Sebastian Platen | Warden's Rest checkpoint fire pit |
| `brass_candleholders.glb` | `brass_candleholders` | Brass Candleholders | Tina | Candle clusters on the altar and nave |
| `antique_estoc.glb` | `antique_estoc` | Antique Estoc | James Ray Cock, Ulan Cabanilla | Greatsword sheathed across the Wanderer's back |
| `lantern_chandelier_01.glb` | `lantern_chandelier_01` | Lantern Chandelier 01 | Kirill Sannikov | Hanging sanctuary chandelier |
| `large_iron_gate.glb` | `large_iron_gate` | Large Iron Gate | Josh Dean | Wrought-iron graveyard gate (two leaves + bolt) |

## 4. Fonts (SIL Open Font License 1.1)

Bundled as woff2 in `src/fonts/` and emitted by Vite with content hashes; CSS declares one variable weight range per family (`src/index.css`).

| Family | Designer / source | Files | Used for |
| --- | --- | --- | --- |
| Cinzel | Natanael Gama (Google Fonts) | `Cinzel.woff2` | Display headings, buttons, numerals, title logo |
| Cormorant Garamond | Christian Thalmann, Catharsis Fonts (Google Fonts) | `CormorantGaramond.woff2`, `CormorantGaramond-Italic.woff2` | Body copy and italic flavour text |

## 5. Original / Procedural Assets (authored for GetThere)

These files were written from scratch for this project; no external models, images or audio are used.

- **The Aurelian Crown** (`src/world/Monument.tsx`): the colossal golden monument in the sky — crown rings, faceted lathe spire, drifting shards, additive halo sprite, god-ray planes streaming toward the district. It is an original design, not derived from any existing game or artwork.
- **The Wanderer** (`src/character/CharacterRig.tsx`): hand-built armoured knight assembled from procedural primitives (great helm, cuirass, pauldrons, greaves, gauntlets, layered cape) using the licensed PBR textures; the wind-animated cloak uses a vertex shader shared with the banners (`src/world/Cloth.tsx`). Equipment-aware: the estoc, helmet, cuirass, cloak, vambraces and greaves toggle with equipped items and the ember-sigil ring appears when equipped.
- **Stained glass, rose window, banners, ivy, shrine sigils, flame sprites, halo/beam textures** (`src/world/procedural.ts`, `src/world/Interactives.tsx`): generated to canvas at load.
- **Sky dome shader and height fog** (`src/world/Sky.tsx`, `src/world/fog.ts`): custom GLSL dusk sky, cloud deck, solar bloom and altitude-dependent fog patched into three.js fog chunks.
- **Terrain, grass, dead trees, ruins, far ridges, valley mist, particles** (`src/world/terrainGeometry.ts`, `Vegetation.tsx`, `worldPropsParts.tsx`, `Atmosphere.tsx`): procedural geometry with seeded randomness; grass is a single instanced mesh deformed in the vertex shader.
- **Audio** (`src/systems/audio.ts`): all ambience, music drone and sound effects are synthesised live with the Web Audio API. No audio files exist, and the audio graph is only created after the first user gesture.

## 6. Spike-only assets (M1-P character test — not used by gameplay)

For the Phase 2 character-asset comparison (roadmap §M1-P) two free **Quaternius** packs released under **CC0 1.0 (public domain)** were converted and placed under `public/assets/spike/quaternius/`. **Nothing in the normal game references this folder**; it is loaded only when the game is opened with `?spike=quaternius` (see `src/character/QuaterniusSpike.tsx`), and can be deleted without affecting gameplay.

| Source pack (itch.io, free Standard edition, CC0 1.0) | Original files used | Runtime file(s) in `public/assets/spike/quaternius/` | Cost |
| --- | --- | --- | --- |
| Universal Base Characters [Standard] — quaternius.itch.io/universal-base-characters | `Base Characters/Godot - UE/Superhero_Male_FullBody.gltf` | `male.glb` (7 embedded 1K WebP textures) | 14,318 tris, 65 joints, 1.0 MB |
| (same pack) | `…/Superhero_Female_FullBody.gltf` | `female.glb` | 15,060 tris, 65 joints, 1.1 MB |
| (same pack, Hairstyles / Rigged to Head Bone) | `Hair_SimpleParted`, `Hair_Buzzed`, `Hair_Beard`, `Hair_Long`, `Hair_Buns` | `hair-short.glb`, `hair-buzzed.glb`, `hair-beard.glb`, `hair-long.glb`, `hair-buns.glb` | 830–3,284 tris each, 0.2–0.4 MB each |
| Universal Animation Library [Standard] — quaternius.itch.io/universal-animation-library | `Unreal-Godot/UAL1_Standard.glb` (root-motion-free) | `animations.glb` (43 clips incl. Idle, Walk, Jog, Sprint, Jump, Sword, Interact, Spell, Sitting, Roll) | 7.4 MB, 13,744 tris of mannequin body (unused — only clips are played) |

License texts from the zips are kept alongside the files (`LICENSE-quaternius-cc0.txt`, `LICENSE-quaternius-ual-cc0.txt`). The conversion script is `scripts/spike-quaternius-assets.mjs` (raw zips live in the git-ignored `.asset-cache/quaternius/`); the capture script is `scripts/spike-quaternius.mjs` (output: `screenshots/spike-quaternius/`). Both packs are also available in paid Pro/Source editions with more bases and hairstyles — not purchased and not needed for the spike.

## 7. Zero-cost compliance

- No paid, metered or subscription APIs, no cloud services, no server runtime: the build is a static bundle (`dist/`) deployable on Cloudflare Pages Free.
- No AI-generation services are called at build time or runtime.
- All assets were downloaded once from Poly Haven (CC0) and are committed under `public/assets/` / `src/fonts/`; fonts are open source (OFL).
