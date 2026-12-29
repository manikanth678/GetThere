# GetThere — Phase 2 roadmap (DRAFT, awaiting approval)

**Status:** proposal only — no Phase 2 code has been written. Nothing in this document should be built until the open questions in [§10](#10-decisions-i-need-from-you) are answered / approved.

**Scope requested:** character creation, levelling, quest journal, inventory and saves.

**Explicitly out of scope for Phase 2:** new districts or regions, combat (enemies, damage, weapons arts), NPCs / dialogue trees, crafting, vendors / economy, key rebinding, gamepad, cloud saves, real-time cutscenes, new world art. The Awakening District stays exactly as it is; the only Phase 1 visual work that may still happen is whatever comes out of the RTX 4050 verification pass (`docs/GPU_VERIFICATION.md`).

---

## 1. Where Phase 1 leaves us

Phase 1 already has working — but **single-instance / single-quest** — versions of most of these systems. Phase 2 turns them into real systems rather than adding new screens.

| Area | Exists in Phase 1 | What is missing / hard-coded |
| --- | --- | --- |
| Character | `name` (always "Wanderer"), `classId` (always `warrior`), attributes, level, XP, health; five callings defined in `content.ts`; Calling tab shows passives | No creation flow; the other four callings are never selectable; attributes can only change via quest reward; no level-up reward loop; character name is not editable anywhere |
| Levelling | `xpToNext(level) = 100 + 50 × level`, `applyXp()` with multi-level overflow, HUD XP bar, `level-up` cinematic kind defined | XP only comes from `confirmAtShrine` for one quest; no shared `grantXp` action; no per-level rewards, no attribute points, no level-up summary panel; level-up banner is never triggered |
| Quest journal | `QUESTS` map, `QuestState` with objectives/optional/timestamps, journal tab with full detail for *The First Ember* | `gameStore` hard-codes `FIRST_EMBER_QUEST.id` in every action; journal tab renders exactly one quest; no list, filters, tracking, or discovery log |
| Inventory | `ITEMS` registry (9 items, 9 slots), equip/unequip with exclusive slots, model reacts to equipped gear, inventory tab, relic shelf | No quantities/stacks, no categories/filters, no detail/compare pane beyond a single grid, hard-coded slot order, no "new item" marker, no use/drop rules; item logic is spread across store actions and `validate.ts` |
| Saves | One IndexedDB slot (`primary`) via Dexie + `localStorage` fallback, autosave (debounced + on quest/rest/settings/unload), manual save, validated JSON export/import, corrupt-save rejection, reload persistence, `SAVE_VERSION = 1` | Only one character can exist; no slot picker, no slot metadata preview, no delete-one-slot flow, no migration harness for future schema versions |

**Baseline to protect:** 70/70 smoke checks, 7 screenshots, deterministic `simulate()` tests, zero-cost static build, save validation sanitising untrusted imports.

---

## 2. Design principles for Phase 2

1. **Save-first.** Every new piece of state lands in `PersistedState` with validation, clamping, a version bump and a migration test before the UI that edits it is built.
2. **No hard-coded ids in the store.** Quest and item actions become generic (`acceptQuest(id)`, `completeObjective(id, objectiveId)`, `grantItem(id, count)`), with *The First Ember* expressed as data + wiring in the world components.
3. **Old saves never break.** A v1 save (including the current local save) always imports and opens in Phase 2, with a non-destructive copy kept under a backup key.
4. **Deterministic tests stay deterministic.** New gameplay logic is store-level and exercised through `window.__getthere` plus DOM checks, so the suite keeps running on SwiftShader as well as on the RTX 4050.
5. **Same visual language.** New screens reuse the ledger styling, test ids and components from the pause menu / title / shrine dialog; no new UI framework or dependency.
6. **Small reversible commits.** One milestone = one local commit, `tsc` + production build + smoke test green.

---

## 3. Save schema v2 (foundation for everything else)

`SAVE_VERSION: 1 → 2`. Shape changes (additive; all new fields optional with defaults on load):

```ts
interface PersistedStateV2 {
  version: 2;
  character: {
    name: string;                 // 2–20 chars, chosen at creation
    classId: ClassId;             // chosen at creation
    appearance: { cloak: 0 | 1 | 2 | 3; patina: 0 | 1 };   // cheap tint presets
    level: number; xp: number; xpTotal: number;            // xpTotal = lifetime XP (stats / display)
    attributePoints: number;      // unspent points earned from level-ups
    attributes: Attributes;
    health: number; maxHealth: number;
    createdAt: number;
  };
  quests: Record<string, QuestState>;          // unchanged shape, no longer limited to one id
  journal: {
    trackedQuestId: string | null;             // shown by the HUD tracker
    discovered: string[];                      // quest ids that have ever been offered/unlocked
  };
  inventory: Record<string, {
    owned: boolean; equipped: boolean; obtainedAt?: number;
    count: number;                            // stack size for stackable items (default 1)
    seen: boolean;                            // "new" marker until the item is inspected
  }>;
  // achievements, flags, settings, stats: unchanged in Phase 2.0 (new achievements appended)
  meta: { ... } // stored on the SaveRecord, not inside PersistedState (see §7)
}
```

**Migration harness (`src/persistence/migrate.ts`, new):**

- `migrate(raw): unknown` switches on `raw.version`: `1 → 2` fills in `appearance` defaults, `xpTotal`, `attributePoints: 0`, `journal` (tracked = first active quest, discovered = quests not `available`), `count: 1`, `seen: true` for owned items; leaves everything else untouched.
- `validateSave` runs *migrate first, then validate/clamp*, and always returns `version: SAVE_VERSION`.
- Import/export wrapper gains `characterMeta` (name, calling, level, play time) so the title/preview can show it without trusting the file; `validateSave` still accepts the three legacy shapes.
- **Backup:** before the first v2 write, the existing `primary` record is copied to `primary-v1-backup` (IndexedDB record id, never read by the game). Nothing is deleted.
- Tests: committed fixture JSONs for v1 (fresh, mid-quest, completed/rewarded, corrupted) migrated and asserted; round-trip export → import → reload.

---

## 4. Milestones

Order is dependency-driven: **M0 → M1 → M2 → M3 → M4 → M5 → M6**. Each milestone is independently shippable and ends with a green build, an extended smoke test, and a local commit. Estimates assume one developer familiar with the codebase.

### M0 — Save schema v2 + migration harness  *(~0.5 day)*

- Add `SAVE_VERSION = 2`, new types, `migrate.ts`, updated `validate.ts`, `createInitialState()`, `extractPersisted()`.
- Keep the storage layer on the single `primary` slot for now — slot management is M5, so M0 does not touch the UI.
- Add migration fixtures + unit-style checks to the smoke test (fresh v1, completed-quest v1, export wrapper v1, bogus v2).
- **Done when:** a Phase 1 save loads unchanged in the Phase 2 build, completes *The First Ember* and reloads; smoke suite passes.

### M1 — Character creation  *(~1.5 days)*

**Flow:** Title → *Begin New Journey* → **Character Creation** screen → *Confirm* → existing opening cinematic → gameplay. *Continue* skips creation, as today.

1. **Identity** — name input (2–20 characters, trimmed, default placeholder "Wanderer", inline validation; no profanity filter beyond length/whitespace normalisation), live preview of the character card in the existing ledger style.
2. **Calling** — pick one of the five existing callings (Warrior / Scholar / Ranger / Guardian / Seeker), each presented with title, blurb, creed, favoured attribute and its starting attribute array. The model's armour is unchanged; the Calling choice sets `classId` and the passive text already rendered by the Calling tab.
3. **Attributes** — each Calling has a starting spread (e.g. Warrior 14/9/10/13/9) plus **4 free points** at creation; min 8, max 16 per attribute, all points may be left unspent (with a confirm warning). Reuses the attribute cards from the Character tab.
4. **Appearance** — cloak dye (4 muted presets: umber, moss, slate, ash) and armour patina (worn steel / dark iron); applied to the existing `CharacterRig` materials via a small `appearance` prop. No new meshes or textures.
5. **3D preview (stretch, cut first if it costs more than ~0.5 day)** — the existing knight on a small lit turntable on the creation screen using the same rig; if skipped, show the character card + equipped starting gear list instead.
6. **Data:** `setCharacterDraft(...)` in the store (in-memory until confirmed); confirmation calls a new `startNewJourney(draft)` that builds the initial state, marks intro seen on cinematic end as today, and autosaves. Cancelling returns to the title with no save written.
7. **Edge cases:** "New Journey" with an existing save is impossible to do by accident — in M1 the title keeps the current behaviour (existing save stays until confirmed; confirmation overwrites only after an explicit "This will replace your existing chronicle" warning; M5 adds real slots). Reload during creation returns to the title (creation is not persisted until confirmed).
8. **Tests:** creation screen appears for new profiles only; each Calling selectable; free points cannot exceed pool or drop an attribute below 8; confirm creates a level 1 character with the chosen name/calling/attributes; cancel writes no save; a created character appears correctly in Character/Calling tabs and survives reload.

**Done when:** a fresh player can create a named character of any Calling with a valid attribute spread, play through *The First Ember* and reload with everything intact.

### M2 — Levelling & character progression  *(~1 day)*

1. **One XP entry point:** `grantXp(amount, source)` returns `{ oldLevel, newLevel, levelsGained, xp, newXp, xpForNext }`; `confirmAtShrine` and every future reward call it. `applyXp` stays pure in `content.ts`.
2. **Per-level reward:** every level gained grants **+1 attribute point** and **+10 max HP** (formula already in `maxHealthFor`) and restores health to full. Attribute points are spent in the Character tab (`+` button per attribute, disabled at 0 points) — Strength/Endurance also raise current/max health via the existing formula when Endurance increases.
3. **Level-up presentation:** reuse `CinematicKind = 'level-up'` — a short non-blocking banner/ledger card ("Level 4 — +1 attribute point, +10 max health", new title at levels 2/5/10 if approved) plus the existing audio cue. Skippable; never blocks movement longer than ~2.5 s.
4. **Refactor the reward pipeline:** extract `grantItem(id, count)` and `grantAttribute(key, n)`; `confirmAtShrine` shrinks to validation + calling them. The "reward granted once" guard (`rewardGranted`) stays exactly as is.
5. **Achievements:** keep existing 7; append `level-5` and `level-10` only if approved (no change to existing ids so old saves keep them).
6. **HUD/Character tab:** XP bar already reads `xp / xpToNext(level)`; add "Attribute points available" pill and lifetime XP on the Character tab. Optional cosmetic: show the equipped title in the HUD name plate.
7. **Tests:** claiming *The First Ember* still yields level 3 / 150 XP / Strength 13 exactly as in Phase 1 when no points are spent; overflow across two levels grants 2 points; spending a point updates attributes and max HP; points cannot go negative; reload preserves spent/unspent points; repeated confirm still refused.

### M3 — Quest journal  *(~1 day, plus ~0.5 day if the two side quests are approved)*

1. **Generic quest engine in the store:** replace the `FIRST_EMBER_QUEST` hard-coding with `acceptQuest(id)`, `completeObjective(id, objectiveId)`, `completeOptional(id, objectiveId)`, `trackQuest(id)`, `confirmQuest(id)` driven by `QUESTS[id]` (objective kinds stay `enter | brazier | shrine`). World components (`Interactives.tsx`, `Player.tsx` chapel trigger, debug bridge) pass ids; *The First Ember* behaves identically.
2. **Journal tab redesign (ledger style):**
   - Left column: quest list grouped **In Progress / Available / Completed**, with category chip, difficulty stars, and a tracked pin. Selecting an entry shows its detail.
   - Right column: the existing detail view (summary, description, lore, objectives with ticks, optional objectives, rewards preview, giver/location, accepted/completed timestamps from `QuestState`).
   - Filters (All / Main / Side) and an empty state ("No chronicle entries yet — seek the Shrine of First Light").
   - **Tracked quest** is persisted (`journal.trackedQuestId`); the HUD tracker follows it instead of always showing *The First Ember*. When a quest completes, tracking moves to the next active quest, or clears.
3. **HUD tracker polish:** status per objective, "Tracked" pin in the journal, click-to-track is not needed on the HUD.
4. **Content to exercise the system (needs approval, see §10 Q5):** two exploration-only side quests in the existing district with no combat and no new geometry:
   - *The Silent Bells* — visit the graveyard iron gate, the watchtower and the cloister ruin (three `enter`-style location triggers on existing colliders).
   - *A Pilgrim's Rest* — rest at the Warden's Rest and return to the shrine (reuses existing interactables).
   Both are accepted at the Shrine of First Light (extended dialog with a quest list) and use the same reward/validation path (XP + a small relic each, e.g. "Pilgrim's Knot" charm and "Bell-Token" relic).
5. **Tests:** accept/complete each quest; tracking persists across reload; journal list ordering and filter results; completing a side quest grants XP once and cannot be repeated; *The First Ember* checks remain unchanged.

### M4 — Inventory  *(~1 day)*

1. **Data:** add `category: 'equipment' | 'relic' | 'quest' | 'consumable'` and `stackable?: boolean`, `maxStack?: number` to `ItemDef`; `count`/`seen` in persisted inventory (from M0). Starting gear, Ember-Sigil, Ember of Aetherion, title and the two optional side-quest rewards are classified.
2. **Inventory tab redesign:**
   - Left: filter chips **All / Equipment / Relics & Titles / Quest** + item grid (owned only) with rarity border, stack count, "NEW" dot (cleared on inspection).
   - Right: item detail pane — name, slot, rarity, description, lore, obtained date, current-vs-selected comparison for equippables, and actions **Equip / Unequip** (disabled rules per slot as today; relics cannot be unequipped).
   - Keep the existing relic shelf for `relic` items and the equipped-loadout summary; equipped items show an "Equipped" ribbon in the grid.
   - Sorting: recently obtained / rarity / name.
3. **No economy in Phase 2:** no gold, vendors, crafting or dropping of key items; stackable items exist so Phase 3 can add consumables/currency without another schema break. If you want one usable consumable to prove stacks (e.g. "Warden's Draught" — restores stamina), say so in §10.
4. **Tests:** filters return the right sets; inspecting clears the NEW marker and persists; equip/unequip exclusivity per slot; item counts survive reload and export/import; unknown/duplicate item ids in imports are dropped/clamped safely; the character model still reacts to equipped gear.

### M5 — Saves: slots, metadata, migration UX  *(~1 day)*

1. **Storage model:** same Dexie `saves` table, ids become `auto` (autosave) and `slot-1 … slot-3` (manual character slots) plus a small `meta` row or `localStorage` key for the active slot. `SaveRecord` gains `meta: { name, classId, level, playSeconds, region, questTitle, trackedQuestId }` computed on every write; `savedAt` drives "last played".
2. **Autosave vs slots:** autosave writes to the active slot only; the title screen shows **Continue** (most recent slot) plus a **Chronicles** list with up to 3 slots: portrait glyph (Calling icon), name, Calling, level, play time, last quest, saved date. Actions per slot: **Play**, **Load** (with unsaved-progress warning if not the active slot), **Delete** (confirm dialog, backup copy kept until the next save), **Export**, and **New Journey into this slot** (only when empty or after confirm).
3. **Migration:** the v1 `primary` record becomes `slot-1` on first boot (with `primary-v1-backup` kept as in M0); active slot = `slot-1`; title "Continue" keeps working.
4. **New Journey with existing characters:** never silently overwrites — if all slots are full the player is asked to choose a slot to replace and confirm.
5. **Import/export:** filenames include character name, Calling and level (`getthere-<name>-<calling>-lvl<N>-<date>.json`); import shows a preview (name/Calling/level/savedAt) and asks whether to import into a chosen slot; validation/migration from M0 runs on import.
6. **Save & Exit tab:** manual save, active slot indicator, autosave status, export, import, return to title, delete this slot.
7. **Title screen:** when no characters exist, shows only *Begin New Journey* (+ Settings); with characters, shows Continue + Chronicles + New Journey.
8. **Tests:** three slots isolate state (create A, create B, switch, delete A, reload — B intact); autosave never leaks into another slot; v1 `primary` migrates to `slot-1`; deleting the last slot returns the title to the empty state; export → import into another slot works; corrupted slot does not affect the others.

### M6 — QA, docs, screenshots, sign-off  *(~1 day)*

- Extend the smoke test from 70 to roughly 110–130 checks covering M1–M5 (creation, points, multi-quest, filters, slots, migration, import preview).
- Update `window.__getthere` with deterministic helpers for the new flows (create character with draft, grant XP, switch slot, spend point) and document them.
- Regenerate the 7 screenshots and add 3–4 new ones (creation screen, journal with 2+ quests, inventory filters, chronicle slot list).
- Update README (feature list, controls, architecture notes, known limitations) and `docs/`; keep `ASSETS.md` accurate (no new external assets expected).
- Performance check on both quality presets (High and Low) against the RTX 4050 numbers; keep UI additions off the per-frame path.
- Final local commit; nothing pushed.

---

## 5. Sequencing, effort and dependencies

```text
M0 Save v2 ──▶ M1 Character creation ──▶ M2 Levelling ──▶ M3 Quest journal ──▶ M6 QA / docs
                    │                                            │
                    └────────────▶ M4 Inventory ─────────────────┤
                                                                 ▼
                                                       M5 Save slots ──▶ M6
```

| Milestone | Estimate | Depends on | Ships something playable on its own? |
| --- | --- | --- | --- |
| M0 Save schema v2 + migration | 0.5 day | — | Yes (no visible change, old saves safe) |
| M1 Character creation | 1.5 days | M0 | Yes — create & play any Calling |
| M2 Levelling | 1 day | M1, M0 | Yes — level-up rewards & attribute points |
| M3 Quest journal | 1–1.5 days | M2 (XP), M0 | Yes — multi-quest journal + tracking (+ side quests if approved) |
| M4 Inventory | 1 day | M0 | Yes — filters, detail, stacks, NEW markers |
| M5 Save slots & metadata | 1 day | M0, M1 | Yes — 3 characters, slot preview, import into slot |
| M6 QA, docs, sign-off | 1 day | all | Release candidate |

**Total ≈ 7–7.5 working days.** Each milestone is committed locally when its checks pass; nothing is pushed.

---

## 6. File-level impact map

| File | Change |
| --- | --- |
| `src/game/types.ts` | v2 fields (`appearance`, `journal`, `attributePoints`, `xpTotal`, inventory `count`/`seen`), `ItemDef.category`, `SaveRecordMeta`, new quest ids, appearance types |
| `src/game/content.ts` | `SAVE_VERSION = 2`, calling starting spreads, new items/quests (if approved), new achievements, category tags, updated `createInitialState()` |
| `src/persistence/migrate.ts` *(new)* | `migrateV1toV2`, version dispatch |
| `src/persistence/validate.ts` | migrate-then-sanitise, new field clamping, backup-aware validation |
| `src/persistence/db.ts` | slot ids (`auto`, `slot-1..3`), metadata writes, migration of `primary`, backup record |
| `src/systems/save.ts` | active-slot tracking, autosave to active slot, export filename/meta, import preview helper |
| `src/store/gameStore.ts` | generic quest/item/XP actions, draft creation, spend attribute point, tracking, slot state |
| `src/ui/CharacterCreation.tsx` *(new)* | creation flow (identity → calling → attributes → appearance → confirm) |
| `src/ui/PauseMenu.tsx` | split into `src/ui/tabs/*` (Character, Journal, Inventory) while keeping test ids; attribute-point controls; journal list/filters; inventory filters/detail |
| `src/ui/TitleScreen.tsx` | chronicle slots list, creation entry point, no-character state |
| `src/ui/HUD.tsx` | tracked-quest driven tracker, level-up banner/pill |
| `src/ui/Cinematic.tsx` | level-up presentation if it cannot reuse the existing banner |
| `src/character/CharacterRig.tsx` | optional `appearance` tint props (cloak dye, patina) |
| `src/game/Scene.tsx`, `src/character/Player.tsx`, `src/world/Interactives.tsx` | pass quest/location ids generally; optional side-quest location triggers (if approved) |
| `src/debug.ts` | test helpers for creation, points, tracking, slots |
| `scripts/smoke-test.mjs` | new sections/checks, migration fixtures |
| `scripts/capture.mjs` | new UI screenshots |
| `README.md`, `docs/PHASE2_ROADMAP.md`, `ASSETS.md` | documentation |

---

## 7. Save compatibility & safety rules

- **Never destructive:** v1 `primary` is copied to `primary-v1-backup` before the first v2 write; slot deletion keeps a backup copy until the next save in that slot.
- **Validate everything that enters the game:** IndexedDB records, imported files and localStorage fallbacks all go through `migrate → validateSave`, with new fields clamped (attribute points 0–495, counts 1–99, appearance enums, journal ids restricted to `QUESTS`).
- **Idempotent guards stay:** `rewardGranted` remains the single source of truth for "paid once"; new quests use the same `confirmQuest` path — no per-quest special cases.
- **Storage failures degrade gracefully:** IndexedDB errors fall back to `localStorage`; quota errors surface as a toast and never crash the game.
- **Version gate:** a save newer than the build is rejected with a clear message (already implemented; keep the check before migration).

---

## 8. What Phase 2 will *not* do

- No new districts, terrain, buildings or props; the Awakening District is unchanged.
- No combat, enemies, health loss, death loop, weapon arts or damage formulas.
- No NPCs, voice, dialogue trees, vendors or currency.
- No cloud saves / accounts / Supabase; saves stay local with JSON export/import.
- No new external assets expected; any visual additions are colour tints on existing materials.
- No changes to pointer lock/camera controls or key bindings (unless the GPU pass surfaces a bug).

---

## 9. Acceptance criteria for Phase 2 (release candidate)

1. A new player can create a named character of any of the five Callings, with a valid attribute spread and a cloak/patina choice; the choice is reflected in gameplay and survives reload.
2. Levelling up through quest XP grants attribute points and max-health increases; points are spendable and persist; *The First Ember* still pays level 3 / 150 XP / Strength +1 exactly once.
3. The journal lists, filters, tracks and details multiple quests; tracking drives the HUD and survives reload; side quests (if approved) pay once.
4. Inventory supports filters, detail/compare, equip/unequip, stack counts and NEW markers, all persisted and validated.
5. Three character slots + autosave: create, play, switch, export, import into a slot, delete, and reload with full isolation; v1 saves migrate without data loss.
6. `npx tsc --noEmit` clean, `npm run build` passes, smoke suite (~110–130 checks) passes with 0 errors, screenshots refreshed, README/docs updated, all commits local.
7. No regression in scene cost / FPS versus the Phase 1 measurement on the same hardware.

---

## 10. Decisions I need from you

Please reply with approvals/edits (defaults in **bold**):

| # | Question | Options (default first) | Why it matters |
| --- | --- | --- | --- |
| Q1 | Starting attributes | **Calling spread + 4 free points (min 8, max 16)**, or fixed arrays only | Affects creation UI and validation |
| Q2 | Level-up reward | **+1 attribute point per level (+10 max HP, full heal) spent manually**, or auto-assign to favoured attribute | Affects Character tab and balance |
| Q3 | Appearance in creation | **Cloak dye (4 muted presets) + patina (2 presets)**, or skip appearance entirely | Small scope; cut first if you want it minimal |
| Q4 | 3D preview on creation screen | **Stretch goal — cut if it costs more than ~0.5 day**, or skip | Performance and effort on SwiftShader |
| Q5 | Extra side quests to exercise the journal | **Add the two exploration-only quests** (*The Silent Bells*, *A Pilgrim's Rest*), or keep the single quest and build the journal for one entry | Only "new content" in the plan; no new district/combat either way |
| Q6 | Save slots | **Autosave + 3 manual character slots**, or autosave + 1 manual slot | Affects title screen, storage and tests |
| Q7 | Character renaming | **No renaming in Phase 2** (name fixed at creation), or allow rename in the Character tab | Minor, easy either way |
| Q8 | Stackable consumable | **Skip in Phase 2** (counts only, no usable items), or add one "Warden's Draught" stamina tonic | Proves the stack + use path |
| Q9 | New achievements | **Add `level-5` and `level-10` only**, or keep the existing 7 untouched | Small content addition |

**Approval:** reply "approved" (the bold defaults will be implemented) or list the Q-numbers you want changed. I will not start M0 until you approve.
