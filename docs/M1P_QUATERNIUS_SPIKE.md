# M1-P — Quaternius in-scene test (evidence for the Q10 character decision)

**Status:** spike complete; **closed — Q10 decided (rev 4): keep the current knight.** The Quaternius pack is **not adopted**, no face/hair/gender system is built in Phase 2, and the spike has been **removed from the production build** (test component, `?spike=quaternius` hook, conversion/capture scripts and `public/assets/spike/quaternius/` GLBs are deleted from the repo). This document and the five screenshots in `screenshots/spike-quaternius/` are kept only as the archived evidence behind that decision; nothing here is loaded by the game.

## Archived evidence (for reference only)

The sections below describe the test as it was run before the decision. Commands such as `node scripts/spike-quaternius.mjs` no longer exist in the repo; the raw CC0 zips remain only in the git-ignored `.asset-cache/quaternius/`.

## What was tested

The free **CC0** packs *Quaternius Universal Base Characters [Standard]* and *Universal Animation Library [Standard]* were downloaded programmatically from itch.io (no account), converted with `scripts/spike-quaternius-assets.mjs` to compact WebP-in-GLB files (1K textures), and placed in the live Awakening District through the throwaway `src/character/QuaterniusSpike.tsx`:

- Same scene, HDRI, sun, sky, height fog, shadows, N8AO, bloom, colour grade, ACES tone-mapping, vignette and cameras as the shipped game.
- Both Standard bases (masculine and feminine) play the library's `Idle_Loop` on the shared 65-joint humanoid rig via `AnimationMixer` (hair pieces cloned with `SkeletonUtils`, each playing the same clip so they follow the head).
- The current Wanderer stands next to them in the exact acceptance close-up framing.

## Screenshots (1440×900, `screenshots/spike-quaternius/`)

| File | What it shows |
| --- | --- |
| `01-closeup-wanderer-vs-quaternius-male.png` | Pilgrim-path close-up: Wanderer vs. Quaternius masculine base (short hair), same light |
| `02-closeup-wanderer-vs-quaternius-female.png` | Same framing: Wanderer vs. Quaternius feminine base (long hair) |
| `03-closeup-all-three.png` | Wanderer + masculine (short hair + beard) + feminine (buns) together |
| `04-path-trio-chapel-behind.png` | Full-body on the pilgrim path from behind, chapel, monument and Aetherion skyline behind |
| `05-sanctuary-interior-trio.png` | Sanctuary interior light (stained glass, candles, warm stone) |

Captured with `node scripts/spike-quaternius.mjs` on SwiftShader (the test machine has no GPU); the capture script exits non-zero on any page error or console error — it exited 0.

## Numbers

| File | Triangles | Joints | Embedded textures | Size |
| --- | --- | --- | --- | --- |
| `male.glb` | 14,318 | 65 | 7 × 1K WebP (~0.29 MB) | 1.0 MB |
| `female.glb` | 15,060 | 65 | 7 × 1K WebP (~0.32 MB) | 1.1 MB |
| hair ×5 (`short`, `buzzed`, `beard`, `long`, `buns`) | 830–3,284 each | 65 (shared rig) | 2 × 1K WebP each | 0.2–0.4 MB each |
| `animations.glb` (43 clips) | 13,744 (unused mannequin body) | 65 | none | 7.4 MB |
| **Total spike package** | | | | **10.65 MiB** |

Scene cost of the spike page with both Quaternius figures + two hair pieces visible: 185 geometries / 171 textures / 61 shader programs vs. 172 / 129 / 44 for the shipped High-quality title view (the spike also has the full gameplay scene, five extra skinned meshes and its hair textures). The current Wanderer adds no model or texture files of its own — it reuses the existing Poly Haven PBR sets.

## Honest assessment

**Style fit — the main concern.** The free Standard edition ships only the *Superhero* body types: barefoot, near-nude mannequins in plain grey underwear with exaggerated bodybuilder proportions and smooth, saturated skin. Next to the weathered, blocky, muted-tone Wanderer and the grimy stone/rust world they read as a clearly different art style (clean stylised-realistic hero bodies vs. hand-built dark-fantasy armoured knight). In the close-ups the skin looks bright orange-pink and almost plastic under the warm dusk sun; there is a visible mismatch in fidelity and mood. If adopted, they would only look right once fully dressed — plate cuirass, pauldrons, greaves, bracers, cloak and boots built over the rig — and even then the modern "superhero" silhouette (very wide V-taper, long muscular limbs) and smooth faces will remain visible at the head and hands. The feminine base would need at least as much armour coverage as the masculine one. The paid editions (not bought) offer more body types and hairstyles but are the same stylised-realistic style.

**Lighting response — good.** Materials are standard glTF PBR (base colour, normal, roughness; no metalness). They sit in the scene lighting correctly: warm low-sun key and rim on the pilgrim path, softer cool ambient and visible contact shadows, warm candlelit stone interior in the sanctuary. No blown-out or black materials, no missing textures, no wrong colour space. Hair and eyes shade properly. Emissive/vignette/post-processing affects them the same as the rest of the scene.

**Proportions / scale.** Barefoot Quaternius figures are roughly 1.85 m (masculine) and 1.77 m (feminine) — within a hand's width of the Wanderer (~1.8–1.85 m to the helm top), so scale 1.0 fits the world and the existing camera framing. Shoulders are noticeably wider than the current cuirass; the cloak, tabard and pauldron placement would need re-fitting. Feet ground correctly on the terrain and chapel cobbles at the tested spots.

**Hair.** All five free hairstyles plus beard and eyebrows work and follow the animated head. Out of the box the hair texture is near-white/silver — the character creator's hair colours would be implemented by tinting the hair material (or swapping base colour), which also explains the white hair in the screenshots. No clipping was visible at idle, including short hair + beard.

**Animation.** The Universal Animation Library plays cleanly on these meshes: `Idle_Loop` works on both bases and on the cloned hair. The library has 43 clips on the same skeleton, including `Walk_Loop`, `Jog_Fwd_Loop`, `Sprint_Loop`, `Jump_Start/Loop/Land`, `Sword_Idle/Attack`, `Interact`, `Roll`, `Sitting_*`, `Spell_*`, so replacing the procedural animation with mocap-style clips is feasible if the pack is adopted. The root-motion-free GLB is 7.4 MB and could be pruned to the clips actually used (it currently carries an unused mannequin mesh).

**Technical issues.** None that block: no z-fighting, no shadow acne or peter-panning beyond minor soft-shadow bias seen elsewhere in the scene, no skinning explosions, no console or page errors. Skinned meshes are rendered with `frustumCulled = false`. All measurements are on SwiftShader; real-GPU cost is unmeasured until the RTX 4050 pass.

## What each option means

1. **Adopt Quaternius (recommended only if dressed head-to-toe):** keep the CC0 rig and animations, re-fit the existing procedural armour pieces, cloak and estoc onto the 65-joint skeleton, hide the bare body under the plate except head/forearms where appropriate, tint hair colours. Cost: M1 grows (armour re-fit + animation state machine); the head/face is the only visible modern-styled part.
2. **Keep the current Wanderer:** stay with the procedural knight and add face/hair/gender presentation procedurally or find another licensed pack (you supply, or approve a search) — the current knight has no head under the helm, so face/hair work would mean building an original head/hair system.
3. **Supply your own pack:** you provide a licensed rigged character matching the dark-fantasy tone; M1-P would be repeated with it.

**Outcome (rev 4):** option 2 — keep the current Wanderer. Schema v2 `Appearance` was trimmed to match: it now stores only `cloak` (dye 0–3) and `patina` (0–1) — the fields M1 actually uses.
