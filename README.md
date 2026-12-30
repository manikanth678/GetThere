# GetThere — *Your Destiny Awaits*

**Phase 1 · Vertical Slice: The Awakening District.** A browser-native, third-person dark-fantasy RPG built with React 19, TypeScript, Vite, Three.js / React Three Fiber, Rapier physics, Zustand, GSAP, Tailwind CSS and Dexie. It runs entirely in the browser as a static site, with no backend and no paid services.

You wake as the **Wanderer** on the pilgrim path of a shattered cliffside district at dusk. The ruined Chapel of First Light stands ahead, the colossal golden **Aurelian Crown** burns in the sky above the fallen city of Aetherion, and a cold shrine waits in the apse. Accept *The First Ember*, enter the chapel, rekindle three warding braziers, and return to the Shrine of First Light to confirm the deed — once.

---

## Quick start

```bash
npm install          # Node 18+ (tested on Node 18.19.1)
npm run dev          # http://localhost:5173
npm run build        # type-check + production build to dist/
npm run preview      # serve dist/ at http://localhost:4173
```

On Linux, if `npm install` hits the npm optional-dependency bug (`Cannot find native binding` from `@tailwindcss/oxide`), run `npm install @tailwindcss/oxide-linux-x64-gnu@4.3.5 --no-save` (the package is already listed under `optionalDependencies`).

### Test & capture scripts

```bash
npm run gpu:check -- --gpu        # confirm Chromium really renders on the hardware GPU
npm run test:smoke -- --fps 15    # 88 end-to-end checks + rAF benchmark on High and Low
npm run capture                   # writes screenshots/*.png from the production build
npm run capture:title -- --strict # title wordmark fit check at 7 window widths (390 → 1920 px)
```

All three scripts drive a headless Chromium through `window.__getthere` (a debug bridge exposing only the same runtime and store actions the UI uses) and share one launcher (`scripts/browser.mjs`). By default they **use the hardware GPU when Chromium can provide one** and only fall back to SwiftShader (software WebGL) when they cannot; the detected WebGL renderer is printed at startup. `--gpu` requires a real GPU (exits 1 instead of falling back) and `--swiftshader` forces software rendering. `CHROME_PATH` selects the browser executable; `GETTHERE_CHROME_ARGS` appends extra Chromium flags. See [`docs/GPU_VERIFICATION.md`](./docs/GPU_VERIFICATION.md) for the RTX 4050 verification steps.

---

## Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` | Move (camera-relative) |
| Mouse | Orbit camera (click the world to capture the pointer) |
| `←` / `→` | Orbit camera with the keyboard |
| `Shift` | Sprint (drains stamina, regenerates when resting) |
| `Space` | Jump |
| `E` | Interact — shrine, braziers, Warden's Rest |
| `Esc` | Close a dialog, or open the pause / character ledger |

The pause menu (`Esc`) contains Character, Journal, Inventory, Calling, Map, Achievements, Settings (High / Low quality, audio volumes, sensitivity, invert-Y) and Save & Exit (save, export, import, return to title, delete local save).

---

## What is in Phase 1

- **Awakening District** — a ~200 × 200 m cliff plateau: pilgrim path, chapel courtyard with statue and ruins, the ruined Chapel of First Light with a navigable nave, apse and altar, a graveyard with iron gate and watchtower, a ruined cloister, dead trees, boulders, fallen boughs, and the fallen city of Aetherion far below the cliff. The terrain is fully solid (Rapier trimesh) with static colliders for the chapel, shrine, braziers, checkpoint and major ruins.
- **The Wanderer** — a hand-built, equipment-aware armoured knight (great helm, cuirass, pauldrons, greaves, vambraces, wind-animated cloak, back-sheathed estoc). Procedural walk / run / idle / jump / land animation; kinematic capsule character controller with autostep, ground snapping, slope limits and slide, following third-person camera with ray-based wall collision.
- **One working quest, *The First Ember*** — accept it at the Shrine of First Light, enter the chapel, kindle the three warding braziers (courtyard + two in the nave), then confirm at the shrine. Awards **500 XP** (level 1 → 3), **+1 Strength**, the *Ember-Sigil* ring, the *Ember of Aetherion* amulet and the title *Warden of the First Light*. XP and items are granted exactly once: the store guards against double rewards and the shrine refuses a repeat confirmation with an in-world reason.
- **Progression & achievements** — XP curve `100 + 50 × level`, seven achievements, journal entries, live inventory with equip / unequip (the character model reacts to equipped gear), canvas minimap and a full district map.
- **Local persistence** — IndexedDB (Dexie, database `getthere`, table `saves`, primary slot) with a `localStorage` safety copy and an in-memory fallback. Debounced autosave, save on quest steps/rest/settings/manual, save on tab hide / unload, JSON export and validated import (`validateSave` sanitises untrusted data; corrupted saves never crash the game). Saves use **schema v2** (Phase 2 fields such as `journal`, `xpTotal`, `appearance` and item counts are additive); older v1 saves are backed up untouched as `primary-v1-backup`, migrated on boot (`src/persistence/migrate.ts`), and written back as v2 on the next save. Progress survives reload.
- **Presentation** — custom dusk sky dome with wind-blown cloud deck and solar bloom, HDRI image-based lighting, height/depth fog, layered silhouette mountain ranges, N8AO ambient occlusion, bloom, colour grade, vignette, ACES Filmic tone mapping applied once, instanced wind-swept grass, drifting motes/embers, god rays and the colossal original Aurelian Crown monument in the sky.
- **UI** — title screen with orbiting camera and Storybook **opening cinematic** (4 cards, skippable), HUD (character card, compass strip, quest tracker, minimap, toasts, interaction prompts, XP bar, region banner, autosave indicator), shrine dialog, quest cinematic banners, pause ledger, settings and save management.
- **Audio** — fully procedural Web Audio engine (ambient wind/bells, adaptive music pad, footsteps, UI, shrine, quest, level-up cues). The audio graph is created only after the first click or key press.

Screenshots of the acceptance views are in `screenshots/` (see below).

---

## Acceptance screenshots

| # | File | View |
| --- | --- | --- |
| 1 | `screenshots/01-spawn-vista.png` | Spawn vista: the Wanderer on the pilgrim path facing the Chapel of First Light, with the Aurelian Crown in the sky |
| 2 | `screenshots/02-sanctuary-interior.png` | Sanctuary interior: the apse, altar, chandelier, stained glass and the Shrine of First Light (all three braziers lit) |
| 3 | `screenshots/03-character-closeup.png` | Character close-up: the Wanderer in full armour, front three-quarter view |
| + | `screenshots/04-title.png`, `05-opening-cinematic.png`, `06-hud-gameplay.png`, `07-shrine-dialog.png` | Title screen, opening cinematic, in-game HUD and shrine dialog |

Diagnostic views are opt-in so the default `npm run capture` still writes exactly these 7 shots: `node scripts/capture.mjs ruins` writes `08-ruins-cloister.png` (western cloister from the pilgrim path, used for the ruins shadow-lift check), and `CAPTURE_QUALITY=low node scripts/capture.mjs vista sanctuary` captures any view on the Low preset (before/after Low-pass captures are in `screenshots/perf/low-preset/`).

Regenerate with `npm run capture` (add shot names to limit: `npm run capture -- vista closeup`).

---

## Project structure

```
src/
  App.tsx                 boot/load, autosave, audio unlock, screen composition, error boundary
  main.tsx                React root
  index.css               Tailwind v4 theme, fonts, panels, buttons, HUD/dialog/pause styling
  debug.ts                window.__getthere debug/test bridge
  config/layout.ts        world coordinates, colliders, viewpoints, spawn, braziers, shrine
  game/
    content.ts            classes, items, quests, achievements, shrines, regions
    types.ts              shared game/persistence types
    GameCanvas.tsx        <Canvas>, Rapier <Physics>, post-processing, render probe
    Scene.tsx             lighting rig, sky, fog, world composition, physics colliders, player
  store/gameStore.ts      Zustand game state + all gameplay actions and guards
  store/uiStore.ts        screen, pause, dialogs, toasts, cinematics, fade
  persistence/            Dexie database, save validation/sanitising
  systems/save.ts         boot load, autosave, export/import, wipe
  systems/audio.ts        procedural Web Audio engine
  character/              runtime singletons, Player controller/camera, CharacterRig model
  world/
    terrainMath.ts, terrainGeometry.ts, Terrain.tsx   analytic terrain + mesh + collider data
    Sky.tsx, fog.ts, Atmosphere.tsx, Effects.tsx      sky dome/HDRI, height fog, particles, post FX
    Chapel.tsx, Interactives.tsx, worldPropsParts.tsx  architecture, shrine, braziers, rest site, props, city
    Monument.tsx, Vegetation.tsx, Cloth.tsx, procedural.ts, tex.ts, geo.ts
  ui/                     TitleScreen, Cinematic, HUD, ShrineDialog, PauseMenu, SettingsFields, Icon
scripts/
  fetch-assets.mjs        downloads CC0 Poly Haven sources into .asset-cache/
  optimize-assets.mjs     WebP textures + optimised GLB output in public/assets/
  browser.mjs             shared Chromium launcher: hardware GPU first, SwiftShader fallback
  gpu-check.mjs           fast check that Chromium really uses the hardware GPU
  capture.mjs             acceptance screenshots
  capture-title-widths.mjs title wordmark fit check across window widths
  smoke-test.mjs          end-to-end gameplay/persistence/UI/FPS checks
docs/
  GPU_VERIFICATION.md     step-by-step real-GPU smoke test / capture guide (RTX 4050)
  PHASE2_ROADMAP.md       Phase 2 plan: character creation, levelling, journal, inventory, saves
  M1P_QUATERNIUS_SPIKE.md M1-P character-asset test: screenshots, cost, honest assessment (Q10)
public/assets/            runtime HDRI, textures and models (see ASSETS.md)
screenshots/              acceptance and UI screenshots (spike-quaternius/ = archived M1-P evidence, not built)
```

### Architecture notes

- **Gameplay state** (Zustand, persisted subset) and **runtime state** (mutable singletons for player, camera, input, prompts, FPS) are separate so per-frame motion never causes React re-renders. HUD, minimap and prompts poll runtime at ~8–12 Hz.
- **Simulation is deterministic under test**: `window.__getthere.simulate(seconds)` steps the 60 Hz character controller and Rapier world directly, so movement/jump/quest checks do not depend on render frame rate (important on software WebGL).
- **Rendering**: `gl.toneMapping = THREE.NoToneMapping`; a single ACES Filmic tone-mapping pass in the `EffectComposer` (`src/world/Effects.tsx`) handles the whole frame. High quality = N8AO + bloom + grade + ACES + vignette + 2048 shadow maps + 24 000 grass instances + DPR up to 1.75. Low quality = grade + ACES + vignette only (no AO, bloom, SMAA or shadow maps), 3 200 grass instances, DPR capped at 0.66 (range 0.5–0.66).
- **Debug/diagnostic URL parameters**: `?fx=bloom,tone` restricts the post chain (diagnostics only), `?nofx` disables it.
- **Assets** are documented in [`ASSETS.md`](./ASSETS.md).

---

## Performance (measured)

The development and test machine has **no GPU**: headless Chromium falls back to **SwiftShader** (CPU rasterisation, ANGLE/Vulkan SwiftShader). Hardware figures below were run by the project owner with `npm run test:smoke -- --fps 20 --gpu` on a real laptop GPU (88/88 checks pass); SwiftShader figures are real measurements too, but describe software rendering, *not* GPU performance, and are used only as a relative signal.

| Preset | Hardware rAF FPS (1280×800, title view, vsync-capped) | SwiftShader rAF FPS (1280×800, title view) | Scene cost (SwiftShader probe) |
| --- | --- | --- | --- |
| High | 60.02 fps (RTX 4050 Laptop) | 0.42 fps (5 frames in 12.0 s) | 172 geometries / 129 textures / 44 shader programs |
| Low, before Low-preset pass | 60.00 fps (RTX 4050 Laptop) | 0.65 fps (13 frames in 20.0 s, warm) | 161 geometries / 129 textures / 51 shader programs |
| Low, after Low-preset pass | awaiting Intel iGPU re-run (was 29.4 fps) | 1.10–1.20 fps (22–24 frames in 20.0 s, warm) | 181 geometries / 106 textures / 62 shader programs |

Low-preset pass: render scale 0.75–1 → 0.5–0.66 (0.66 at DPR 1: 1280×800 → 845×528, −56 % shaded pixels), Bloom and SMAA dropped from Low (grade → brightness/contrast → ACES → vignette kept), grass 8 000 → 3 200 instances. N8AO and shadow maps were already off on Low and remain off. The RTX 4050 reports 60 fps on both presets only because vsync caps rAF; the Low pass is aimed at the Intel iGPU, which recorded HIGH 18.00 fps / LOW 27.30 fps in `intel-smoke.txt` (29.4 fps was reported by the owner before the pass).

Scene cost is read from `renderer.info` via the runtime `RenderProbe` (geometries, textures, shader programs). Draw-call and triangle counts are not reported by the probe. On CPU rendering the FPS depends heavily on machine load and warm-up (the first 20 s window can include shader compilation); the SwiftShader Low figures above are warm samples from a dedicated 20 s × 3 probe of the same title view before and after the Low pass (`screenshots/perf/low-preset/`).

What this means:

- On SwiftShader every frame of the title view takes roughly 0.7–2.5 seconds; the smoke test and captures therefore rely on `simulate()` and frame-count waits rather than wall-clock waits.
- The scene is deliberately budgeted for integrated and mid-range GPUs: one instanced grass mesh, merged static geometry, one shadow-casting directional light on High, 14 texture sets, 9 optimised GLBs, no real-time reflections or screen-space reflections, no per-frame allocations in the heavy loops.
- **On real hardware**: the RTX 4050 Laptop run is done (88/88 checks, High 60.02 fps, Low 60.00 fps; see `gpu-smoke.txt`). The Intel iGPU run recorded High 18.00 fps and Low 27.30 fps before the Low-preset pass; re-run `npm run test:smoke -- --fps 20 --gpu` on that machine after pulling the Low pass to confirm the ≥ 35 fps target. `npm run gpu:check -- --gpu` proves Chromium is on the GPU and `--gpu` makes any silent SwiftShader fallback fail loudly; exact steps are in [`docs/GPU_VERIFICATION.md`](./docs/GPU_VERIFICATION.md).

---

## Deploying (zero cost, Cloudflare Pages Free)

1. `npm run build` → static site in `dist/` with relative asset paths (`base: './'`), so it works from any path.
2. Cloudflare Pages → *Create project* → *Direct Upload*: upload the `dist/` folder (drag & drop in the dashboard or `npx wrangler pages deploy dist --project-name getthere`). No build command, functions, environment variables or server are required.
3. Any other static host (GitHub Pages, Netlify, S3, a local `npx serve dist`) works identically.

The project has no paid dependencies, no metered APIs, no AI calls and no server runtime. Assets are CC0 (Poly Haven) or original; fonts are OFL. Local saves live only in the player's browser.

---

## Known limitations (Phase 1)

- **Real-GPU coverage is partial.** The RTX 4050 Laptop run passed 88/88 checks at the 60 fps vsync cap (see above), but the Low preset was retuned for integrated GPUs after the Intel iGPU measured 29.4 fps, and the confirmation run on that iGPU is still pending. Visual tuning and the after-pass reference screenshots were judged from SwiftShader renders.
- **Textures use WebP, not KTX2.** Practical, sharp and GPU-decodable on every browser, but compressed GPU textures (KTX2/Basis) would cut VRAM and upload time; the pipeline is prepared (`ktx2-encoder`) but not wired into the runtime loader.
- **Character animation is procedural**, not skeletal: the Wanderer is assembled from primitives and animated in code (walk/run cycles, bob, arm swing, cloak wind, jump pose). It reads clearly in motion but is stylised and blocky up close; there are no authored animation clips, blend trees or facial animation. The great helm face is a static visor.
- **Partial collision coverage.** Terrain, chapel shell and floors, doors/gate posts, shrine, braziers, checkpoint fire pit, statue pedestal and major ruins are solid. Graveyard headstones, some low rubble, the ruined cloister and the far watchtower are visual only — the character can pass through those pieces. The plateau edge is guarded by steep slopes and low invisible limits rather than a visible fence everywhere.
- **A single quest, single district, no combat or inventory management beyond equip/unequip.** Classes, attributes, callings and future disciplines are presented and persisted, but character creation and combat are out of scope for Phase 1.
- **No real-time cutscenes.** The opening is a skippable four-card overlay with a drifting camera; quest completion uses banner cinematics.
- **The sky/HDRI sun alignment is hand-tuned.** The dusk dome, HDRI IBL rotation and directional sun are aligned by constants in `src/world/Sky.tsx`; large changes to sun direction require re-tuning `HDRI_ROTATION_Y`.
- **Save storage is per browser profile.** IndexedDB + `localStorage` fallback are local-only; moving progress requires the JSON export/import buttons. Clearing site data deletes the save.
- **Audio is synthesised**, limited to ambience, pad, footsteps and cues; there are no voiced lines or recorded music, and browsers suspend audio until the first user gesture.
- **Headless captures are slow** on SwiftShader (~1–2 minutes for all screenshots), and pointer lock cannot be exercised in headless Chromium — mouse-look is implemented with the standard Pointer Lock API and keyboard camera orbit is used in automated checks.
- **Bundle size.** The single JS chunk is ~4.2 MB minified (~1.5 MB gzipped), dominated by three.js, Rapier WASM and postprocessing. Code-splitting and lazy loading the renderer are sensible next steps for slow connections.
- **Out of scope for Phase 1 (roadmap):** additional districts/regions, combat, NPCs and dialogue trees, additional quests, crafted items/currency, character creation, settings for key rebinding, gamepad support, cloud saves (optional Supabase), photoreal animation and KTX2/Meshopt delivery tuning.

---

## Licences

- Code: original work for this project.
- Third-party assets: Poly Haven (CC0) and Google Fonts (OFL) — see [`ASSETS.md`](./ASSETS.md) for every asset ID, author and licence.
