# GetThere — Phase 2 roadmap (rev 4 — Q10 decided: keep the knight; M0 done, M1 blocked on RTX 4050 results)

**Status:** rev 4. **M0 (save schema v2 + migration harness) is done.** **M1-P is closed:** after seeing the side-by-side screenshots you chose to **keep the current knight** — Quaternius is not adopted, no face/hair system is built in Phase 2, and the spike is removed from the production build. **M1 is blocked until you send the RTX 4050 results** (`docs/GPU_VERIFICATION.md`); any fixes they require happen first. **M3 is gated on your approval of the custom-tier / anti-farming proposal (§4.3)**, which I will put to you before M3 starts.

**Scope:** character creation (name, Calling, attributes, cloak dye and armour patina only), levelling, quest journal with **real-world daily / weekly / custom quests** as its core, inventory and saves.

**Explicitly out of scope for Phase 2:** replacing or re-rigging the Wanderer (no Quaternius pack, no new character model, no face/hair/gender-presentation system, no animation replacement), new districts or regions, combat, NPCs / dialogue trees, crafting, vendors / currency, key rebinding, gamepad, cloud saves, real-time cutscenes, new world art. The Awakening District is unchanged; the only Phase 1 visual work that may still happen is whatever the RTX 4050 verification pass (`docs/GPU_VERIFICATION.md`) turns up.

---

## 0. What changed in rev 2 (your feedback)

| Item | Rev 1 | Rev 2 |
| --- | --- | --- |
| M3 quests | Journal for one in-world quest + 2 optional exploration side quests | **Real-world daily, weekly and custom quests are the core of M3** (deadlines, categories, user confirmation, XP, resets, no duplicate rewards). Side quests removed. |
| Q2 levelling | +1 spendable attribute point per level | **No spendable points.** Each completed quest raises the attribute matching its category. Levels add max HP only. |
| Q5 side quests | Add two exploration side quests | **Skipped.** *The First Ember* remains the only in-world quest. |
| M1 appearance | Name, Calling, attributes, cloak dye, patina | **Adds face, hair and gender presentation using free, licensed assets** (see §5 M1 and §6). Cloak dye + patina stay as extras. |
| Q1, Q4, Q6, Q7, Q8, Q9 | — | Accepted as previously proposed (defaults kept). |

Everything else from rev 1 (save-first design, milestones, slot saves, tests, zero-cost rule) is carried over.

### Rev 3 — approved with changes

| Item | Decision |
| --- | --- |
| **Q10 — character assets** | **Do not replace the knight yet.** First build a small test (**M1-P**) that puts the Quaternius character in the current scene and lighting and produces side-by-side screenshots against the current Wanderer. You decide after seeing them; armour re-fit and animation changes only happen after that. |
| **Q11 — custom tiers** | Add **Epic (2,000 XP)** and **Legendary (5,000 XP)** custom tiers. Both require **at least 3 objectives**. Legendary deadlines may run up to **365 days**. Attribute gains and the anti-farming limit are proposed in §4.3 and are now part of the plan (change them if you prefer). |
| **Q12** | Weekly reset = **Monday 00:00 local time** (ISO week). |
| **Q13** | **Great helm off by default; toggleable cosmetic** in the Character tab (applies once the face/hair model work in M1 ships). |
| **M0** | **Approved to start now.** |
| **RTX 4050 results** | Any performance or visual problems they reveal are fixed **before M1** begins. |

### Rev 4 — Q10 decided (your feedback)

| Item | Decision |
| --- | --- |
| **Q10 — character assets** | **Keep the current knight.** Quaternius is **not adopted**; M1-P is closed (screenshots and write-up archived in `screenshots/spike-quaternius/` and [`M1P_QUATERNIUS_SPIKE.md`](./M1P_QUATERNIUS_SPIKE.md) as evidence only). |
| **No face / hair / gender system** | Phase 2 does **not** build a face, hair, skin-tone, presentation or helm-off system. The Wanderer stays the closed-helm knight with its procedural animation. |
| **M1 scope (trimmed)** | Character creation covers **name, Calling, attributes (spread + 4 free points), cloak dye (4) and armour patina (2)** only. `Appearance` in schema v2 is trimmed to `cloak` and `patina`. |
| **Spike out of the production build** | The `?spike=quaternius` component, `Scene.tsx` hook, spike scripts and `public/assets/spike/quaternius/` GLBs are deleted from the repo; `npm run build` / `dist/` contains no Quaternius code or assets. Only the archived screenshots and doc remain (not built). |
| **Q13 — great helm** | Moot without a face/hair system: the great helm stays an equippable item exactly as in Phase 1 (equip/unequip toggles the helm mesh); no off-by-default cosmetic. |
| **Custom quest tiers (Q11)** | Roadmap keeps **Epic (2,000 XP, +3)** and **Legendary (5,000 XP, +5)** custom quests, **at least 3 objectives each** (3–5 in the form), **Legendary deadlines up to 365 days** (30–365 d; Epic 7–90 d), and the **anti-farming limit**: max **3 active custom quests** + per-tier **confirm cooldown** (24 h Light/Standard/Ambitious, 3 d Great, **7 d Epic**, **30 d Legendary**). **These exact numbers are proposed to you for approval before M3 starts** — see §4.3. |
| **M1 start** | **Do not start M1 until the RTX 4050 results arrive** and any fixes they require are done. |

---

## 1. Where Phase 1 leaves us

Phase 1 has working single-instance versions of most systems; Phase 2 turns them into real systems.

| Area | Exists in Phase 1 | Missing / hard-coded |
| --- | --- | --- |
| Character | `name` ("Wanderer"), `classId` (`warrior`), attributes, level, XP, health; five callings in `content.ts`; Calling tab passives | No creation flow; four callings never selectable; character is a **hand-built primitive knight under a closed great helm** — no visible face, no hair, no gender presentation, no skeleton (procedural animation only) |
| Levelling | `xpToNext = 100 + 50 × level`, `applyXp()` overflow, HUD XP bar, `level-up` cinematic kind defined | XP only from `confirmAtShrine`; no shared `grantXp`; levels give no max-HP/heal step; no level-up banner |
| Quest journal | `QUESTS` map, `QuestState`, journal tab for *The First Ember* | Store hard-codes one quest id in every action; no list/filters/tracking; no real-world quests, deadlines, categories or resets |
| Inventory | 9 items, 9 slots, equip/unequip with exclusive slots, model reacts, relic shelf | No counts/stacks, categories, filters, detail/compare pane, NEW markers |
| Saves | One IndexedDB slot (`primary`), `localStorage` fallback, debounced autosave, validated JSON export/import, corrupt-save rejection, `SAVE_VERSION = 1` | Only one character; no slot picker/metadata, no delete-one-slot, no migration harness |

**Baseline to protect:** 70/70 smoke checks, 7 screenshots, deterministic `simulate()` tests, zero-cost static build, validated untrusted saves.

**Accepted Phase 1 behaviour to preserve:** *The First Ember* pays 500 XP, +1 Strength, the Ember-Sigil, the Ember of Aetherion and the title, exactly once. Under the new rule its category is **Strength**, so "+1 Strength" is simply the category attribute gain.

---

## 2. Design principles

1. **Save-first.** Every new state lands in `PersistedState` with validation, clamping, a version bump and migration tests before the UI that edits it is built.
2. **No hard-coded ids in the store.** Quest/item/XP actions become generic (`acceptQuest(id)`, `grantXp`, `grantItem`, `confirmQuest(id)`); *The First Ember* is data + world wiring.
3. **Old saves never break.** A v1 save always imports and opens in Phase 2; a non-destructive copy is kept under a backup key.
4. **Real-world quests are honour-based.** The player ticks progress and explicitly confirms completion; the game never auto-claims a reward. The store still guards every reward so the same quest instance can never pay twice.
5. **Time is explicit and testable.** Period math and confirmation functions take an injectable `now`; the debug bridge can roll the journal clock forward to test daily/weekly resets deterministically without touching the system clock.
6. **Same visual language** (ledger styling, existing components and test ids), **small reversible commits** (one milestone = one local commit, `tsc` + build + smoke green).
7. **Spike code never ships.** Experimental routes/assets stay out of the production build; after the Q10 decision the M1-P spike was deleted from the repo.

---

## 3. Save schema v2 (foundation)

`SAVE_VERSION: 1 → 2`. Additive; everything new gets a default on load.

```ts
type AttributeCategory = 'strength' | 'intelligence' | 'dexterity' | 'endurance' | 'wisdom';
type QuestKind = 'main' | 'daily' | 'weekly' | 'custom';
type CustomTier = 'light' | 'standard' | 'ambitious' | 'great' | 'epic' | 'legendary';

interface QuestState {
  status: 'available' | 'active' | 'completed' | 'expired' | 'abandoned';
  objectives: Record<string, boolean>;   // in-world quests (unchanged)
  optional: Record<string, boolean>;     // in-world quests (unchanged)
  acceptedAt?: number; completedAt?: number; rewardGranted: boolean;

  // Phase 2 — real-world quest instances (daily / weekly / custom)
  kind: QuestKind;                       // 'main' for first-ember
  category?: AttributeCategory;          // first-ember → 'strength'
  title?: string; summary?: string;      // snapshot so history survives template edits
  objectiveList?: { id: string; text: string; target: number }[];
  progress?: Record<string, number>;     // 0..target per objective
  reward?: { xp: number; attribute: AttributeCategory; amount: number };
  deadlineAt?: number;                   // epoch ms
  periodKey?: string;                    // '2026-12-29' (daily) | '2026-W01' (weekly)
  templateId?: string; tier?: CustomTier; createdAt?: number;
}

interface PersistedStateV2 {
  version: 2;
  character: {
    name: string; classId: ClassId; level: number; xp: number; xpTotal: number;
    attributes: Attributes; health: number; maxHealth: number; createdAt: number;
    appearance: {
      cloak: 0 | 1 | 2 | 3;       // cloak dye preset (umber / moss / slate / ash)
      patina: 0 | 1;              // armour finish (worn steel / dark iron)
    };
  };
  quests: Record<string, QuestState>;     // 'first-ember' + dynamic instance ids
  journal: {
    trackedQuestId: string | null; dayKey: string; weekKey: string;
    customCooldowns: Partial<Record<CustomTier, number>>;   // last confirmed time per custom tier (anti-farming, §4.3)
  };
  inventory: Record<string, { owned: boolean; equipped: boolean; obtainedAt?: number; count: number; seen: boolean }>;
  // achievements, flags, settings, stats: unchanged (new achievement ids appended)
}
```

- **No `attributePoints` field** — Q2 says no spendable points. Attributes rise only from quest completion (creation's 4 free points from Q1 are applied once at creation and stored in `attributes`).
- **Migration (`src/persistence/migrate.ts`, new):** `1 → 2` fills `appearance` defaults (`cloak: 0`, `patina: 0` — the existing save looks exactly like the Phase 1 knight; there is no rename/restyle flow in Phase 2), `xpTotal = cumulative XP`, `journal` initialised, inventory `count: 1`, `seen: true` for owned items, `kind: 'main'`, `category: 'strength'` on existing quest states.
- **Backup:** before the first v2 write, `primary` is copied to `primary-v1-backup` (never read by the game).
- **Export/import wrapper** gains a display `meta` block (name, calling, level, play time) and keeps accepting the three legacy shapes; `validateSave` always runs *migrate → validate*.

---

## 4. Real-world quests — the core of M3

### 4.1 Quest kinds living together in the journal

| Kind | Source | When available | Deadline | Reward on confirmed completion |
| --- | --- | --- | --- | --- |
| **Main** | *The First Ember* (in-world, unchanged mechanics) | At the Shrine of First Light | none | 500 XP, +1 Strength (category: Strength), items, title |
| **Daily** | 5 curated templates, one per category | Automatically, every local day | End of the local day (next 00:00) | 100 XP, +1 to the template's category attribute |
| **Weekly** | 5 curated templates, one per category | Automatically, every local week | Next Monday 00:00 local | 500 XP, +2 to the template's category attribute |
| **Custom** | Written by the player | When created | Player-set deadline (tier-dependent bounds) | Tier XP (50 → 5,000) and tier attribute gain (see §4.3) |

**Category = the attribute raised.** Categories are Strength, Intelligence, Dexterity, Endurance and Wisdom (same icons/labels as the Character tab). Every completed quest raises the attribute matching its category through one generic `grantAttribute(category, amount)` call.

### 4.2 Curated templates (real-world objectives)

Five dailies and five weeklies, stored in `src/game/realworld.ts` as data (easy to reword/rebalance; texts below are proposals):

| Category | Daily (100 XP, +1) | Weekly (500 XP, +2) |
| --- | --- | --- |
| **Strength** | *Twentyfold* — "Do 20 push-ups, or 3 × 8 of any strength exercise." | *Iron Week* — "Complete three 25-minute workouts on separate days." (counter 0/3) |
| **Intelligence** | *Fifteen Pages* — "Read 15 pages of a book and note one idea." | *One Chapter Down* — "Finish one chapter, then summarise it in five sentences." |
| **Dexterity** | *Ten Skilled Minutes* — "Practise a manual skill for 10 minutes (instrument, drawing, craft, typing)." | *Practice Week* — "Practise your chosen skill on four separate days." (counter 0/4) |
| **Endurance** | *The Long Walk* — "Take a brisk 20-minute walk." | *Fifteen Kilometres* — "Walk or run 15 km in total this week." (counter 0/3 · 5 km) |
| **Wisdom** | *Three Quiet Lines* — "Write three lines of reflection on your day." | *Tidy the Inner Keep* — "Sit in reflection or meditation for 10 minutes on three separate days." (counter 0/3) |

- Each instance is created automatically at the start of its period — no "accept" step for dailies/weeklies; they appear in the journal under **Today** / **This Week**.
- Objectives are self-reported counters (`target` ≥ 1; a simple checkbox is a counter with target 1). Tapping increments; a long-press / small "−" decrements until confirmed.

### 4.3 Custom quests

> **Proposal to approve before M3 starts (Q11, rev 3–4).** The table below is the complete custom-tier proposal: **Epic = 2,000 XP / +3 attribute**, **Legendary = 5,000 XP / +5 attribute**; **both require 3–5 objectives and a real time horizon** (Epic deadline 7–90 days; **Legendary deadline 30–365 days**); **anti-farming limit = at most 3 active custom quests + per-tier confirm cooldown** (`journal.customCooldowns`: 24 h for Light/Standard/Ambitious, 3 d for Great, **7 d for Epic**, **30 d for Legendary**), checked at confirmation only. I will put these numbers to you for explicit sign-off **before M3 begins**; say so earlier if you want any of them changed.

- **Creation form** (in the Journal tab → *New Quest*):
  - Title (3–60 characters) and optional one-line intention (≤ 120 characters).
  - Category: one of the five attributes.
  - Objectives: 1–5 steps (Epic and Legendary: 3–5, i.e. at least three), each 2–80 characters, each with a target count 1–20 (e.g. "Run — 3 times").
  - Tier: chosen by the player; the reward is recomputed from the tier id on load, never trusted from the save file. Tier also constrains the form (objectives, deadline):

| Tier | XP | Attribute gain | Objectives | Deadline window (local time) | Confirm cooldown |
| --- | --- | --- | --- | --- | --- |
| Light | 50 | +1 | 1–5 | 1 hour – 90 days | 24 hours |
| Standard | 100 | +1 | 1–5 | 1 hour – 90 days | 24 hours |
| Ambitious | 250 | +1 | 1–5 | 1 hour – 90 days | 24 hours |
| Great | 500 | +2 | 1–5 | 1 hour – 90 days | 3 days |
| **Epic** | **2,000** | **+3** | **3–5** | **at least 7 days**, at most 90 days | **7 days** |
| **Legendary** | **5,000** | **+5** | **3–5** | **at least 30 days**, at most **365 days** | **30 days** |

  - Deadline default: 7 days ahead at 23:59 local (Epic/Legendary default to their minimum: 7 / 30 days). The form shows the valid range for the selected tier and rejects out-of-range dates with an inline reason.
  - **Anti-farming limit (simple, enforced in the store):**
    1. **Active cap:** at most **3 active custom quests** at any time (creating a fourth is refused until one is completed or abandoned). Daily/weekly quests do not count.
    2. **Tier cooldown:** after confirming a custom quest of a tier, the next custom quest of the *same tier* cannot be confirmed until the cooldown above has elapsed (`journal.customCooldowns[tier]`, persisted; shown in the form and detail view as "Next Epic reward available in 5d 3h"). Lower tiers have their own cooldowns, so a player cannot farm Legendary rewards by writing short quests: Legendary pays at most once per 30 days, Epic at most once per 7 days.
    3. **Tier shape:** Epic and Legendary require 3–5 objectives and a real time horizon (≥ 7 / ≥ 30 days).
    Cooldown is checked at confirmation time only (not at creation), so the player can draft ahead; an elapsed cooldown simply unlocks the next confirm. This is a local honour system — the limits prevent accidental and trivial farming, not deliberate save editing.
- **Lifecycle:** `active` → (all objectives complete + player confirms, cooldown elapsed) → `completed`; deadline passes → `expired` (no reward); player may `abandon` an active quest → `abandoned` (no reward). No editing after creation in Phase 2 (abandon and recreate — keeps rewards unambiguous).
- **History:** completed, expired and abandoned custom quests stay in the journal (capped at the 100 most recent terminal entries) with their ticks, timestamps and optional note.

### 4.4 User confirmation and "no duplicate rewards"

1. The player ticks objectives (progress is saved immediately; ticking never grants a reward).
2. Once **all** objectives of a real-world quest are complete, **Confirm completion** becomes enabled. Pressing it opens a confirmation dialog: quest title, category, what will be granted (XP + attribute), and "I have truly finished this" / Cancel.
3. Confirming calls one store action, `confirmRealWorldQuest(id)`, which:
   - rejects unless `status === 'active'`, all counters are at target, `now <= deadlineAt`, `rewardGranted === false`, and (for custom quests) the tier cooldown has elapsed (returns `{ ok: false, reason }` otherwise);
   - pays XP once through `grantXp(xp, 'quest')` (levels may increase → +10 max HP each, full heal);
   - pays the attribute once through `grantAttribute(category, amount)`;
   - sets `status: 'completed'`, `completedAt: now`, `rewardGranted: true` atomically in one store update (and, for custom quests, `journal.customCooldowns[tier] = now`);
   - returns a reward summary for the existing reward/cinematic UI.
4. **Guards against duplicates:**
   - `rewardGranted` + `status` are persisted; a second confirm (UI double-click, debug call, reload, re-import) returns `{ ok: false }`.
   - Daily/weekly instance ids embed the period: `daily:<templateId>:<YYYY-MM-DD>`, `weekly:<templateId>:<YYYY-Www>`. A reset creates **new** ids for the new period; the old period's completed instances can never be confirmed again. If the clock is set back, the same period's existing instances are reused — already-confirmed ones stay `completed`.
   - Expired quests are rejected at confirmation time even if the UI is stale.
   - Validation on load/import re-derives XP and attribute amounts from the template id / tier (clamped), drops unknown template ids, clamps counters to `0..target`, and enforces `completed ⇒ rewardGranted`.
   - Export → import is a snapshot, never additive, so it cannot duplicate a reward.
   - This is a local, offline honour system; a player who deliberately edits their save file can of course grant themselves rewards. That is accepted and documented as a limitation.

### 4.5 Deadlines, resets and history

- **Calendar:** local time only. `dayKey = YYYY-MM-DD` (local date). `weekKey = YYYY-Www` (ISO week, weeks start **Monday 00:00 local**). Stored as `journal.dayKey` / `journal.weekKey`.
- **Rollover (`rolloverJournal(now)`):** runs after hydration, on window focus / `visibilitychange`, every 60 s while the app is open, and on every quest action. If the day key or week key changed:
  - every still-`active` instance of the previous period becomes `expired`;
  - new instances for the current period are generated from templates with `deadlineAt` = next local midnight / next Monday 00:00;
  - it is idempotent: running it twice for the same period creates nothing new.
- **Missed periods:** if the game is closed for days/weeks, missed periods are not generated retroactively and pay nothing; the player simply gets the current period's quests when they return.
- **Retention:** keep the last 14 daily periods and 8 weekly periods of instances (plus active ones); prune older ones on rollover. Hard cap of 600 quest instances in a save; validation drops the oldest terminal instances beyond the cap.
- **UI countdowns:** "Resets in 7h 12m" on Today, "Resets Monday 00:00 (in 3d 4h)" on This Week; exact local deadline on every detail view.

### 4.6 Journal and HUD

- **Journal tab** (ledger style, replaces the single-quest view):
  - **Sections/filters:** All · Main · Today (daily) · This week (weekly) · Custom · History (completed/expired/abandoned). Count chips per section.
  - **List (left):** title, kind chip, category chip (attribute icon + colour), progress ring/`n/m`, deadline countdown, tracked pin. Sorted: tracked first, then active by deadline, then history by completion time.
  - **Detail (right):** title, kind, category, summary/lore, deadline line, objective checklist with tick/counter controls (active real-world quests only), reward preview (XP, category attribute +amount), **Confirm completion** (enabled only when all objectives are complete), **Abandon** (custom only), timestamps and entry id; for *The First Ember* the existing detail layout and shrine flow stay as they are.
  - **New Quest** button opens the custom quest form (modal/panel in the same visual language).
  - **Empty states** per section (e.g. "No custom quests yet — write the next promise you intend to keep.").
- **Tracking:** pinning a quest sets `journal.trackedQuestId` (persisted). The HUD tracker shows the tracked quest for any kind, with objective progress and, for real-world quests, the deadline chip ("Today · 7h left"). On completion/expiry the pin moves to the next active quest (preferring main, then daily, then weekly, then custom) or clears.
- **HUD toast/cue:** completing an objective ticks a small progress toast; confirming uses the existing reward banner + audio cue; level-up after confirmation uses the M2 banner.

### 4.7 What M3 explicitly does not do

No notifications/reminders outside the game, no background tracking when the game is closed, no cloud sync between devices (resets are computed locally on next open), no accountability partners, no streak system (can be Phase 3). Q5 side quests are skipped.

---

## 5. Milestones

Order: **M0 → M1 → M2 → M3 → M4 → M5 → M6.** Each milestone ships on its own and ends with `tsc`, production build, green smoke run and a local commit.

### M0 — Save schema v2 + migration harness  *(~0.5 day)*

- `SAVE_VERSION = 2`, new types, `migrate.ts`, updated `validate.ts` (migrate-then-sanitise), `createInitialState()`, `extractPersisted()`.
- Storage stays on the single `primary` slot (slots are M5).
- Fixtures for v1 (fresh, mid-quest, completed/rewarded, corrupted, export wrapper) migrated and asserted in the smoke test.
- **Done when:** a Phase 1 save loads unchanged, completes *The First Ember* and reloads under v2. — **Done:** 88 smoke checks green (incl. v1 fresh/completed fixtures, corrupted/newer rejection, v2 sanitising and a full v1 boot → migrate → play → save v2 → reload run).

### M1-P — Quaternius in-scene test (pre-M1 spike)  *(~0.5 day) — DONE, CLOSED (Q10: keep the knight)*

- Ran as planned: free CC0 Quaternius Standard bases, hair and animations in the live scene, five 1440×900 side-by-side screenshots (`screenshots/spike-quaternius/`), write-up in [`M1P_QUATERNIUS_SPIKE.md`](./M1P_QUATERNIUS_SPIKE.md).
- **Outcome:** you chose to keep the current knight. Quaternius is not adopted; **no face/hair/gender system in Phase 2**.
- **Clean-up (done):** the spike component, `?spike=quaternius` hook in `Scene.tsx`, conversion/capture scripts and `public/assets/spike/quaternius/` were removed from the repo and production build. Only the archived screenshots and doc remain.

### M1 — Character creation: identity, Calling, attributes, cloak dye & patina  *(~1–1.5 days — blocked until RTX 4050 results arrive)*

**Flow:** Title → *Begin New Journey* → **Character Creation** → Confirm → existing opening cinematic → gameplay. Continue skips creation.

1. **Identity** — name (2–20 chars, trimmed, placeholder "Wanderer", inline validation).
2. **Calling** — one of the five existing callings with title, blurb, creed, favoured attribute and starting attribute array (Q1): each Calling starts with its spread plus **4 free points**, min 8 / max 16 per attribute, unspent points allowed with a confirm warning. Sets `classId`.
3. **Extras (Q3)** — **cloak dye** (4 muted presets: umber, moss, slate, ash) and **armour patina** (worn steel / dark iron), applied to the existing cloak and armour materials on the current Wanderer (`CharacterRig`). The knight model, helmet, equipment reactions and procedural animation are unchanged.
4. **Preview** — a lit card showing the current knight with the chosen cloak dye and patina (a live 3D preview is a stretch goal per Q4; cut to the static/gear card if it costs more than ~0.5 day). No face, hair, skin-tone, gender-presentation or face close-up steps exist.
5. **Confirm** calls `startNewJourney(draft)` → builds initial state, autosaves after the cinematic; cancelling writes nothing; reload during creation returns to the title. Existing save protection as in rev 1 (explicit "replace your chronicle" warning).
6. **Tests:** creation screen only for new profiles; every Calling/category combination valid; free points constraints (min 8 / max 16 / 4 points); name validation; cloak dye and patina saved, clamped (`cloak` 0–3, `patina` 0–1) and reflected on the knight's materials in the character close-up; cancel writes no save; legacy v1/v2 saves skip creation; *The First Ember* still completable with the same Phase 1 appearance.

#### Character decision (Q10 — settled)

The M1-P test showed the free Quaternius Standard bases (superhero-proportioned barefoot mannequins) clash with the dark-fantasy look and would replace the body/rig rather than add parts to the knight. **Decision: keep the hand-built Wanderer** — no CC0 character pack, no new rig, no face/hair/gender system, no animation replacement in Phase 2. The spike is removed from the production build (archived evidence only). The great helm remains an equippable item as in Phase 1.

### M2 — Levelling & quest-driven attributes  *(~0.75 day)*

1. **One XP entry point:** `grantXp(amount, source)` → `{ oldLevel, newLevel, levelsGained, xp, newXp, xpForNext }`; *The First Ember* and all real-world confirmations use it. `applyXp` stays pure.
2. **Level rewards (Q2 — no spendable points):** each level gained adds **+10 max HP** (existing `maxHealthFor` formula) and restores health to full on level-up. No attribute points exist. Endurance gains from Wisdom/Endurance-category quests also raise max HP through the existing formula.
3. **Attribute gains from quests only:** `grantAttribute(category, amount)` is called by every confirmed quest (main: +1 Strength; daily: +1; weekly: +2; custom: tier-based). The Character tab shows attributes and their sources, with no "+" buttons.
4. **Level-up presentation:** reuse `CinematicKind = 'level-up'` — short non-blocking ledger card ("Level 4 — +10 max health") with the existing audio cue; skippable.
5. **Refactor the reward pipeline:** `grantItem(id, count)`, `grantAttribute`, `grantXp`; `confirmAtShrine` becomes validation + calls; `rewardGranted` guard unchanged.
6. **Achievements (Q9):** keep the 7 existing ids; append `level-5` and `level-10`.
7. **Tests:** *The First Ember* still yields level 3 / 150 XP / Strength 13 / items / title once; overflow across multiple levels grants the right max HP; level-up restores health; no attribute changes without a quest; repeated confirm refused; reload preserves everything.

### M3 — Real-world quests and journal (daily / weekly / custom)  *(~3 days — starts after the custom-tier / anti-farming proposal in §4.3 is approved)*

Core of Phase 2's quest work — full spec in §4. Before writing M3 code I re-send the §4.3 proposal (Epic 2,000 XP / +3, Legendary 5,000 XP / +5, ≥ 3 objectives each, Legendary deadline up to 365 days, max 3 active custom quests, per-tier confirm cooldowns 24 h / 3 d / 7 d / 30 d) for explicit approval.

1. **Quest engine:** generic `acceptQuest(id)`, `completeObjective(id, objectiveId)` (in-world), `tickObjective(id, objectiveId, delta)`, `confirmQuest(id)` (main → shrine path), `confirmRealWorldQuest(id)`, `abandonQuest(id)`, `trackQuest(id)`, `rolloverJournal(now)`; all quest actions call `rolloverJournal()` first.
2. **Templates & period math** (`src/game/realworld.ts`): 5 daily + 5 weekly templates, `dayKeyOf(date)`, `weekKeyOf(date)`, `deadlineFor(kind, now)`, tier table, instance factory (`daily:<templateId>:<dayKey>`, `weekly:<templateId>:<weekKey>`, `custom:<id>`).
3. **Custom quests:** validation (including Epic/Legendary ≥ 3 objectives, deadline windows, Legendary max 365 days), creation, ticking, deadline expiry, abandon, history; reward derived from tier/template on every load; active cap of 3; per-tier confirm cooldowns (`journal.customCooldowns`).
4. **Journal UI:** sections/filters, list + detail, tick/counter controls, confirm dialog, abandon, countdowns, New Quest form, history, empty states; *The First Ember* detail preserved.
5. **HUD tracker:** any tracked quest kind, progress and deadline chip.
6. **Rollover scheduling:** after hydration, on focus/visibility, every 60 s, and inside quest actions; idempotent.
7. **Retention & validation:** prune to 14 daily / 8 weekly periods; cap 600 quest instances; sanitise dynamic instances (ids, targets, counters, deadlines, rewards recomputed).
8. **Tests (with injectable `now` via debug bridge):**
   - fresh day creates 5 dailies + 5 weeklies, each with the right category, deadline and reward preview;
   - ticking never grants XP/attributes; incomplete confirm rejected with a reason; complete confirm pays 100/500 XP and +1/+2 to the matching attribute exactly once;
   - second confirm (UI and store) rejected; failed confirm pays nothing; expired quest rejected even if fully ticked;
   - advancing `now` past local midnight expires yesterday's unfinished dailies, creates a fresh set with new ids, leaves weeklies alone; advancing past Monday 00:00 resets weeklies; rollover twice is idempotent; moving the clock back to a completed period does not recreate or re-pay it;
   - custom quest validation (title/objective/deadline/tier bounds, Epic + Legendary need ≥ 3 objectives, Legendary deadline up to 365 days), creation, completion, expiry, abandon, history cap;
   - anti-farming: a 4th active custom quest is refused; after confirming a tier, a second quest of the same tier is refused with the remaining cooldown; it succeeds once `now` passes the cooldown (24 h / 3 d / 7 d / 30 d); other tiers are unaffected; cooldown survives reload; Epic pays +3 and Legendary +5 to their category attribute;
   - tracking persists across reload; HUD tracker follows it; legacy *The First Ember* checks all still pass.

### M4 — Inventory  *(~1 day)*

Unchanged in scope from rev 1 (Q8: no consumable):

1. **Data:** `ItemDef.category` (`equipment | relic | quest`), plus `count`/`seen` in persisted inventory (from M0).
2. **Inventory tab:** filter chips **All / Equipment / Relics & Titles / Quest**; grid of owned items with rarity border, count badge and NEW dot (cleared on inspection); detail pane with description, lore, obtained date, equip/unequip rules and comparison against the currently equipped piece; relic shelf and equipped-loadout summary kept; sorting (recent / rarity / name).
3. **No economy:** no gold, vendors, crafting or dropping key items.
4. **Tests:** filters, NEW marker persistence, equip exclusivity, counts across reload and export/import, unknown item ids dropped, model reacts to equipped gear.

### M5 — Saves: slots, metadata, migration UX  *(~1 day)*

Same as rev 1 (Q6: autosave + 3 manual character slots):

1. **Storage:** Dexie `saves` table with ids `auto`, `slot-1 … slot-3`; active-slot pointer; `SaveRecord.meta` = `{ name, classId, level, playSeconds, region, trackedQuestId, savedAt }`.
2. **Title screen:** Continue (most recent) + **Chronicles** list of up to 3 slots (Calling glyph, name, Calling, level, play time, active/tracked quest, saved date) with Play / Delete (confirm) / Export / New Journey into slot; no-character state shows only *Begin New Journey* (+ Settings).
3. **Migration:** v1 `primary` → `slot-1` (backup kept), active slot = `slot-1`.
4. **Export/import:** filenames `getthere-<name>-<calling>-lvl<N>-<date>.json`; import shows a preview and target-slot choice; validation/migration runs on import.
5. **Save & Exit tab:** active slot indicator, manual save, autosave status, export, import, return to title, delete this slot.
6. **Tests:** slot isolation, switching, deleting, reload; autosave never leaks; v1 migration; import into another slot; corrupted slot doesn't affect others; journal/real-world quest state travels with its slot and resets correctly per slot.

### M6 — QA, docs, screenshots, sign-off  *(~1 day)*

- Extend smoke suite from the current 88 to roughly 140–170 checks covering M1–M5 (creation, Calling/attributes/dye/patina, levelling, real-world quests/resets/guards, journal, inventory, slots, migration).
- Extend `window.__getthere` with deterministic helpers (draft creation, `rolloverAt(ts)`, `tickObjective`, `confirmRealWorldQuest`, `createCustomQuest`, `grantXp`, slot switching) and document them.
- Refresh the 7 screenshots and add new ones: character creation (identity, Calling, attributes, cloak dye, patina), journal Today/This Week, New Quest form, confirm dialog, inventory filters, chronicle slot list. No character-model changes.
- Update README (features, controls, architecture, limitations, measured FPS from the RTX 4050 pass), `ASSETS.md` (Quaternius stays recorded as evaluated/rejected, not used), docs.
- Performance/visual check on High and Low against the GPU numbers; keep the new UI off the per-frame render path. Confirm `dist/` contains no spike files and gameplay scene cost is unchanged from Phase 1.
- Final local commit; nothing pushed.

---

## 6. Sequencing, effort and dependencies

```text
M0 Save v2 ──▶ M1 Creation + appearance ──▶ M2 Levelling ──▶ M3 Real-world quests & journal ──▶ M6 QA / docs
                     │                                                │
                     └──────────────▶ M4 Inventory ──────────────────┤
                                                                      ▼
                                                          M5 Save slots ──▶ M6 QA / docs
```

| Milestone | Estimate | Depends on | Ships something playable on its own? |
| --- | --- | --- | --- |
| M0 Save schema v2 + migration | 0.5 day | — | Yes (invisible; old saves safe) — **done** |
| M1-P Quaternius in-scene test + side-by-side screenshots | 0.5 day | asset download | No — decision material for Q10 — **done, closed (keep the knight); spike removed from the build** |
| M1 Creation: name, Calling, attributes, cloak dye, patina | 1–1.5 days | M0, **RTX 4050 results + fixes** | Yes — create any Calling; brighter/darker cloak and armour finish; knight model unchanged |
| M2 Levelling & quest-driven attributes | 0.75 day | M1, M0 | Yes — level-up HP and attribute grants |
| M3 Real-world quests & journal | 3 days | M2, M0, **§4.3 tier/anti-farm proposal approved** | Yes — daily/weekly/custom quests, resets, history |
| M4 Inventory | 1 day | M0 | Yes — filters, detail, counts, NEW markers |
| M5 Save slots & metadata | 1 day | M0, M1 | Yes — 3 characters + autosave |
| M6 QA, docs, sign-off | 1 day | all | Release candidate |

**Total ≈ 8.75–9.25 working days** including the 0.5-day M1-P spike already spent (about two working weeks). Committed locally per milestone; nothing pushed.

---

## 7. File-level impact map

| File | Change |
| --- | --- |
| `src/game/types.ts` | v2 fields (`appearance`, `journal`, `xpTotal`, `QuestState` real-world fields, inventory `count`/`seen`), `ItemDef.category`, `AttributeCategory`, `CustomTier`, `SessionMeta` |
| `src/game/content.ts` | `SAVE_VERSION = 2`, calling starting spreads, item categories, achievements `level-5`/`level-10`, `createInitialState()` |
| `src/game/realworld.ts` *(new)* | daily/weekly templates, tier table, period key + deadline math, instance factory |
| `src/persistence/migrate.ts` *(new)* | `migrateV1toV2`, version dispatch |
| `src/persistence/validate.ts` | migrate-then-sanitise, dynamic quest validation/reward recomputation, retention caps |
| `src/persistence/db.ts` | slot ids, metadata writes, `primary` → `slot-1` migration, backup record |
| `src/systems/save.ts` | active slot, autosave to active slot, export filename/meta, import preview |
| `src/store/gameStore.ts` | generic quest/item/XP/attribute actions, confirmation guards, rollover, tracking, custom quests, draft creation |
| `src/ui/CharacterCreation.tsx` *(new)* | identity → Calling → attributes (spread + 4 points) → cloak dye & patina → confirm |
| `src/ui/tabs/*` *(new, split from PauseMenu)* | Character, Journal (list/detail/new quest/confirm), Inventory (filters/detail); existing test ids kept |
| `src/ui/TitleScreen.tsx` | chronicle slots, creation entry, empty state |
| `src/ui/HUD.tsx` | tracked quest of any kind, deadline chip, level-up banner |
| `src/ui/Cinematic.tsx` | level-up card if the existing banner is not reusable |
| `src/character/CharacterRig.tsx` | cloak dye + armour patina material tinting only; knight geometry, equipment reactions and procedural animation unchanged (no new model/rig) |
| `src/config/layout.ts` | starting attribute spreads / dye & patina defaults if shared with creation |
| `src/game/Scene.tsx`, `src/world/Interactives.tsx` | quest/location ids generic; nothing new in the world |
| `src/debug.ts` | creation, rollover clock, objective ticking, confirm, custom quest, slots |
| `scripts/smoke-test.mjs`, `scripts/capture.mjs` | new sections/checks, migration fixtures, new screenshots |
| `README.md`, `docs/PHASE2_ROADMAP.md`, `ASSETS.md` | documentation; Quaternius recorded as evaluated and rejected (not used, not in build) |

---

## 8. Save compatibility & safety rules

- **Never destructive:** v1 `primary` is copied to `primary-v1-backup` before the first v2 write; slot deletion keeps a backup until the next save in that slot.
- **Everything is migrated then validated:** new fields clamped (attributes 1–999, counts, deadlines finite and ≤ 1 year ahead, appearance `cloak` 0–3 and `patina` 0–1, tracked quest must exist).
- **Rewards are never trusted from disk:** template/tier ids determine XP and attribute amounts; unknown ids are dropped; `completed ⇒ rewardGranted`.
- **Idempotent guards stay:** `rewardGranted` is the single source of truth for "paid once" for every quest kind.
- **Storage failures degrade gracefully:** IndexedDB errors fall back to `localStorage`; quota errors surface as a toast and never crash the game.
- **Version gate:** saves newer than the build are rejected with a clear message before any migration.

---

## 9. Out of scope for Phase 2

- No character-model replacement, re-rigging or animation replacement; no face, hair, skin-tone or gender-presentation system (Q10 — keep the knight; Quaternius rejected and removed from the build). No new character-creation assets; `CharacterRig` only gains cloak-dye and patina material options.
- No new districts, terrain, buildings or props; the Awakening District and its in-world quest are unchanged.
- No combat, enemies, damage, death loop or weapon arts.
- No NPCs, dialogue trees, vendors, currency, crafting or usable consumables.
- No cloud saves / accounts / Supabase; local saves + JSON export/import only.
- No notifications, reminders, background tracking or streak systems for real-world quests.
- No Mixamo / Ready Player Me / any account-bound or hosted asset service.
- No character re-customisation or renaming after creation (Q7).
- No key rebinding or gamepad.

---

## 10. Acceptance criteria for Phase 2 (release candidate)

1. A new player creates a named character of any Calling with a valid attribute spread (Q1: spread + 4 free points, min 8 / max 16), and chooses cloak dye (4) and armour patina (2); the chosen dye and patina are visible on the existing knight in-game and survive reload. The knight model and its closed helm are unchanged — there is no face, hair or gender-presentation step in Phase 2, and the production build contains no Quaternius or spike code/assets.
2. Levels add max HP (+10 per level, full heal) and nothing else; the only way attributes increase is completing a quest, which raises the attribute matching the quest's category by the specified amount; *The First Ember* still pays level 3 / 150 XP / Strength +1 / items / title exactly once.
3. Daily and weekly quests appear automatically each local day / ISO week (Monday 00:00), show category, objectives, deadline and rewards, expire at their deadline, reset into fresh instances, and pay out only after the player confirms a fully completed quest — never twice, never for expired quests, never retroactively after missed periods.
4. Custom quests can be created with title, category, objectives, deadline and tier from Light to Legendary (Epic and Legendary require ≥ 3 objectives; Legendary deadlines up to 365 days); they can be ticked, confirmed, abandoned, expire correctly and are kept in history; at most 3 are active; per-tier confirm cooldowns (24 h / 3 d / 7 d / 30 d) and the single-payment guards are enforced; creating, ticking or confirming never pays twice.
5. The journal lists, filters, tracks and details main, daily, weekly and custom quests; the HUD tracker follows the tracked quest for any kind and persists across reload.
6. Inventory supports filters, detail/compare, equip/unequip, counts and NEW markers, all persisted and validated; no economy.
7. Autosave + 3 character slots: create, play, switch, export, import into a slot, delete, reload with full isolation; v1 saves migrate without data loss.
8. `npx tsc --noEmit` clean, `npm run build` passes, smoke suite (~140–170 checks) passes with 0 errors, screenshots refreshed, README/docs updated, all commits local.
9. No regression in scene cost / FPS versus the Phase 1 / RTX 4050 measurements on the same hardware; gameplay scene cost is unchanged from Phase 1 (no character-model swap, no spike assets).

---

## 11. Decisions and approval

### Settled (your instruction or accepted defaults)

| # | Decision |
| --- | --- |
| Q1 | Starting attributes: Calling spread + 4 free points, min 8, max 16 |
| Q2 | **No spendable points.** Each completed quest raises the attribute matching its category (+1 Strength for *The First Ember*). Levels add +10 max HP and a full heal only. |
| Q3 | Cloak dye (4) and armour patina (2) kept as extras — and, per rev 4, they are the **only** appearance choices in Phase 2 (no face/hair/gender presentation) |
| Q4 | 3D preview: stretch goal, cut if it costs more than ~0.5 day |
| Q5 | The two exploration side quests are **skipped**; real-world daily/weekly/custom quests are the core of M3 |
| Q6 | Autosave + 3 manual character slots |
| Q7 | No renaming after creation |
| Q8 | No consumables/economy in Phase 2 |
| Q9 | Add `level-5` and `level-10` achievements |
| Q10 | **Keep the current knight** (rev 4). Quaternius not adopted; no face/hair/gender system in Phase 2; M1 = name, Calling, attributes, cloak dye, patina only. The M1-P spike is removed from the production build (screenshots/docs kept as archived evidence). |
| Q11 | Reward schedule: daily 100 XP / +1 · weekly 500 XP / +2. **Custom quest tiers — proposal to approve before M3:** Light 50 / +1 (24 h cooldown) · Standard 100 / +1 (24 h) · Ambitious 250 / +1 (24 h) · Great 500 / +2 (3 d) · **Epic 2,000 XP / +3** (7 d cooldown, **3–5 objectives**, deadline 7–90 days) · **Legendary 5,000 XP / +5** (30 d cooldown, **3–5 objectives**, deadline 30–**365 days**). **Anti-farming limit:** at most **3 active custom quests** + per-tier confirm cooldown (checked at confirmation only, persisted in `journal.customCooldowns`). |
| Q12 | Weekly reset: Monday 00:00 local time (ISO week) |
| Q13 | Moot without a face/hair system: great helm stays an equippable item as in Phase 1 (no off-by-default cosmetic). |
| M1 start | **Blocked until the RTX 4050 results are received and any required fixes are made.** |

### Gating items (not open design questions)

| Item | What happens next |
| --- | --- |
| **RTX 4050 results** | You run `docs/GPU_VERIFICATION.md` steps 2–4 and send `gpu-smoke.txt`, `gpu:check` output and the 7 screenshots. **M1 does not start until these arrive**; I fix any performance/visual problems they reveal first. |
| **Q11 custom-tier / anti-farm proposal** | Before M3 starts I re-send the §4.3 numbers (Epic 2,000 XP / +3, Legendary 5,000 XP / +5, ≥ 3 objectives each, Legendary deadlines up to 365 days, max 3 active custom quests, per-tier confirm cooldowns 7 d Epic / 30 d Legendary etc.) for your approval. No M3 code before that sign-off. |
| **Q10 — character assets** | **Closed (rev 4): keep the current knight.** Quaternius rejected; M1-P spike removed from the production build. |

**Approval status:** rev 4; **M0 done**; M1-P closed (keep the knight, spike removed from build); **M1 blocked on RTX 4050 results**; **M3 gated on §4.3 proposal approval**.
