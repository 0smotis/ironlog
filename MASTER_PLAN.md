# IronLog — MASTER_PLAN.md

_Architect: Fable 5.2 · Written 2026-12-08 · Baseline: page version `202612081945`, APK `v1.3.4`, artifact `GxR1TqTX4gaEMxYdEJmQ7h`_

This is the blueprint for refactoring IronLog into modules and adding four feature groups: the Home dashboard, time-adaptive mobility, the goal audit + program generator, and the post-workout auto-regulation loop. It contains no application code. Each phase in section 6 is sized to be built and tested in its own Opus 5.5 thread.

**Status:** Phase 1 (1A + 1B) built 2026-12-09, page `202612090118`. Phase 2 built 2026-12-09, page `202612090140`. D1 answered: yes, replace the dailies card. Phase 3 built 2026-12-09, page `202612090557`. Phase 4A built 2026-12-09, page `202612090626`. Phase 5 redesigned 2026-12-25: the tap check-in is replaced by an automatic session review (§3.12, §4.6) and the phase is split into 5A (evaluate, flag, ask) and 5B (act on it). Next: Phase 5A or 4B, in either order.

---

## 0. Rules of engagement (apply to every phase)

| # | Guardrail |
|---|---|
| G1 | **Additive schema only.** New fields are optional with a `?? default`. Never rename, retype or remove a v1 field. No phase in this plan contains a destructive migration. |
| G2 | **One shipped page.** The app still ships as a single `www/index.html` (the Android updater downloads exactly that file and checks its size and SHA-256) plus the same body published to the artifact. Modules exist only in `src/`; a build step joins them. |
| G3 | **No native changes.** Every phase is page-only, so it reaches the phone through the live updater with no APK build. Anything that would need `android/**` is listed as out of scope. |
| G4 | **Old page must survive new data.** The updater rolls back a page that fails to start twice. Data written by a new phase must therefore load in the previous page without loss. Section 3.11 defines how. |
| G5 | **Pure domain, thin UI.** Engine, generator, time-fit, mobility builder and migrations are DOM-free functions so they run under Node tests. |
| G6 | **Canonical units stay.** Weights in lbs, durations in seconds, timestamps in epoch ms, days as local `YYYY-MM-DD` keys (`dateKey`). |
| G7 | **No silent prescription changes.** Every automatic change is recorded with a reason and can be undone or locked per exercise. |
| G8 | **Follow the phase, nothing extra.** If a phase seems to need something not written here, stop and ask rather than invent it. |

Definition of done for every phase: `node tools/build.mjs` succeeds · `node tools/test.mjs` passes · a real exported backup imports and migrates cleanly · the rollback check in 3.11 passes · artifact republished · `stamp-version` run · manual smoke list for the phase ticked.

---

## 1. Current State Audit

### 1.1 What was reviewed

Project Knowledge is empty, so the audit was done on the repo folder itself plus `HANDOFF.md` (2026-12-08).

| Item | Finding |
|---|---|
| `www/index.html` | 8.66 MB, one file. Three `<script>` blocks: figurine data 1.05 MB · exercise art 7.08 MB · app logic 0.50 MB (of which 0.25 MB is embedded sounds). CSS 24 KB. |
| App logic | Vanilla JS, global scope, ~2,190 lines. 183 functions, 114 `A.*` actions, 159 inline `onclick` handlers, about 60 `render()` call sites. |
| Library | 483 built-in exercises (handoff says ≈354; it predates the 128 `WG_NEW` additions). Types: `bw` 192 · `wr` 151 · `dur` 88 · `bww` 22 · `dd` 16 · `reps` 11 · `abw` 3. |
| Native | Capacitor 8.6.0 shell; 5 Java classes (notification banner, alarms, reminders, updater). Not touched by this plan. |
| Web artifact | Live, same version as the repo. Declares `db` + `downloads`, contract 0.2.52, **default db rules** — so new collections need no rule changes. |
| Tests | The Playwright + mocked-Capacitor setup described in the handoff is not in the repo. |

### 1.2 Architecture as-is

- **State:** one global `S` (`settings, exercises, templates, workouts, measurements, goals, profile, active`) and one global `UI`.
- **Persistence:** `save(coll, id)` → whole-state JSON to `localStorage['ironlog_v1']` (250 ms debounce) **and**, in the artifact only, one document per item in the artifact database. The APK has no `window.claude`, so **the phone is local-only**; phone and web are separate datasets bridged by backup/patch files.
- **Rendering:** `render()` rebuilds the whole screen with `innerHTML` from a view function (`vHome`, `vWorkout`, …). Sheets and modals stack in `#layer`.
- **Shipping:** edit page → republish artifact → `stamp-version` → push. Phones self-update; a page that fails to call `webReady` twice is rolled back.

### 1.3 What works and must be preserved

| Area | Keep as-is | Reused by |
|---|---|---|
| Workout logger (sets, types W/N/D/F, RPE column, supersets, replace/move, notes) | Yes | Generator output, mobility flows, check-in |
| Rest timer + **hold timer** for `dur` sets (lead-in, pause, auto-log, lock-screen alarm) | Yes — generalise, don't rewrite | Mobility flows, intervals |
| Native bridge contract (`update`, `stop`, `setDailyReminders`, `takeLaunchRoutine`, action events) | Frozen | Daily-goal reminders reuse `setDailyReminders` |
| PR detection, Epley e1RM, records, XP/levels/streaks, 42 badges, figurines | Yes | Charts, engine inputs |
| Daily routines (`template.daily`, `remindAt`, streaks) | Data yes; card is absorbed (needs OK, §8) | Daily Goals card |
| History calendar (month grid) and 26-week heat-map | Yes | Home calendar shares the day-map selector |
| SVG charts (`chartLine`, `chartBars`, tooltip wiring) | Extend | Carousel |
| Body measurements incl. `weight`, `bodyWeight()`, bodyweight goal type | Yes — this **is** the bodyweight log | Bodyweight Trend |
| Routine text import, JSON backup, changes-file patches | Yes — extend the patch grammar | Generator, cross-device |
| Error pill (`reportErr`), `thaw()` for frozen cloud docs, `pickActive()` | Yes | — |

### 1.4 What needs refactoring, and why

| # | Finding | Blocks | Fix | Phase |
|---|---|---|---|---|
| A1 | Single 8.66 MB hand-edited file; every change risks unrelated code, and threads must load megabytes of base64 to edit logic | Everything | `src/` modules + deterministic build (§2) | 1A |
| A2 | **`A.finish` deletes unfinished sets and empty exercises.** The plan is lost, so completion rate, missed reps and "ran out of time" cannot be computed | Auto-regulation | Snapshot the plan onto the workout at start (`w.plan`); leave `finish` behaviour unchanged | 1B |
| A3 | Templates carry only `{type, weight, reps}` per set: no rep range, target RPE, role, or progression scheme | Generator, engine | Optional `rx`, `role`, `slotId` on template exercises (§3.7) | 1B (schema), 4A (editor) |
| A4 | Exercises have only `bodyPart / category / type`: no movement pattern, region, prime movers, or progression chain | Mobility targeting, antagonist supersets, upper/lower increments, calisthenics tiers | Static `EX_META` + `CHAINS` tables with rule-based defaults (§3.2) | 1B |
| A5 | No schema version, no migration hook; `mergeState` is the only gate and shallow-merges settings | Safe evolution | `profile.schemaVersion` + idempotent `migrate()` run after every load/import (§3.11) | 1B |
| A6 | Whole-state `JSON.stringify` on every save; old page's `snapshotLocal` would **erase unknown top-level collections** after an updater rollback | G4 | New collections live in a second key `ironlog_ext_v1` that the old page never touches | 1B |
| A7 | `workoutsSorted()` re-sorts all workouts on every call (17 call sites); `recordsFor()` runs per exercise per render | Home with several charts + calendar | Memoised selectors invalidated by `save()` (`core/derived`) | 1B |
| A8 | Full-screen `innerHTML` re-render resets scroll/swipe position | Carousel, calendar | Region re-render helper + preserve `UI.home.slide` | 2 |
| A9 | `effWeight()` uses **today's** bodyweight for every historical bodyweight set, so past volume/e1RM shift whenever weight is logged | Bodyweight and tonnage charts | `bodyWeightAt(t)` (nearest earlier log). Changes displayed history for BW lifts — more correct, needs OK (§8) | 1B |
| A10 | No session kind. Mobility would count toward the weekly lifting target and muscle-group stats; only `w.daily` is excluded today | Mobility, calendar colours | Optional `w.kind`; selectors treat missing as `strength` | 1B |
| A11 | No interval/circuit structure; supersets use only 3 group ids (`ss` cycles 1–3) | HIIT/EMOM/Tabata | Optional `blocks[]` on templates/workouts (§3.1); sets stay in `exercises[]` so every reader still works | 4A |
| A12 | Cloud load uses `.limit(1000)` per collection and "cloud wins" for templates/exercises/goals | Long-term history, two-device edits | Keep; engine state is a rebuildable cache so last-write-wins is safe. Flagged in §7 | — |
| A13 | `render` is monkey-patched at the end of the file to add keep-awake and the workout bar | Module order | Fold both into `afterRender()` | 1B |
| A14 | Repo hygiene: stray `.github/workflows/.github/workflows/android.yml`; `package.json` says 1.2.0 while releases are 1.3.x; `HANDOFF.md` and the tests are not in the repo | — | Delete stray file (needs OK, §8); add `HANDOFF.md`, `tests/` | 1A |

### 1.5 Schema v1 (the contract that must keep loading)

```ts
S = { settings, exercises:{[id]}, templates:{[id]}, workouts:{[id]}, goals:{[id]},
      measurements:{ entries:[] }, profile:{ achievements, folders, figs, hiddenEx }, active }

Workout  = { id, name, templateId|null, daily, start, end|null, notes, updatedAt?, xp?, xpBonus?,
             exercises:[{ exId, notes, restSec, ss, sets:[Set] }] }
Set      = { type:'N'|'W'|'D'|'F', weight:lbs|null /* dd: miles */, reps:int|null /* dur,dd: seconds */,
             rpe:1..10|null, done, doneAt?, pr:[] }
Routine  = { id, name, folder, example?, daily?, remindAt?, createdAt, updatedAt, lastUsed?,
             exercises:[{ exId, notes, restSec, ss, sets:[{ type, weight, reps }] }] }
Exercise = { id:'b_<slug>'|'c_<uid>', name, bodyPart, category, type, notes?, custom?, createdAt? }
Goal     = { id, type, exId?, target, reps?, deadline, note, start?, done, doneAt?, createdAt }
Measurement = { id, type:'weight'|'bodyfat'|<girth>, value, date }
```

Singletons are stored as `<coll>/main`. Backup format: `{ app:'IronLog', version:1, exported, data:S }`.

---

## 2. Target Architecture

### 2.1 Decisions

| ID | Decision | Reason |
|---|---|---|
| AD-1 | Stay vanilla JS, global scope, inline handlers. Split by **file concatenation**, not ES modules or a bundler | Zero behaviour change, no new dependencies, and Phase 1A can be proven byte-identical |
| AD-2 | Layers: `assets → core → data → domain → platform → ui → boot`. `domain/*` never touches `document` | Node-testable engine (G5) |
| AD-3 | The plan is frozen on the workout at start (`w.plan`); `w.exercises` keeps its v1 meaning (what was done) | All v1 readers keep working |
| AD-4 | Prescription = template baseline + **progression state**. The engine never edits template sets; `newWorkoutFromTemplate` composes baseline ⊕ state | Reversible, auditable, user edits always win |
| AD-5 | Load progression is **per exercise** (`liftStates`); time/volume fitting is **per template** (`template.auto`) | Bench progresses the same in "Push A" and "Upper"; trims belong to one routine |
| AD-6 | `liftStates` is a cache rebuilt by replaying workouts that carry `plan` + `checkin` | Safe under edits, deletes, imports, two devices |
| AD-7 | Mobility and conditioning sessions are ordinary workouts with `kind`, built from ordinary exercises | One logger, one history, one calendar |
| AD-8 | Bodyweight stays in `measurements.entries` (`type:'weight'`); "BodyweightLogs" is a selector over it | A second store would fork the value used by volume, PRs and goals |
| AD-9 | RPE is the single stored effort field; RIR is an input/display mode (`RIR = 10 − RPE`) | Two stored fields would drift; old logs stay comparable |
| AD-10 | One schedule model (`programs`), written by both the manual "Plan my week" sheet and the generator | Calendar and Daily Goals have one source |

### 2.2 Module map (`src/`)

Existing code, moved verbatim in Phase 1A:

| Path | Contents (from today's file) |
|---|---|
| `shell/head.html`, `shell/app.css`, `shell/body.html` | Doctype/meta/icons, styles, static DOM (`#screen`, tab bar, `#rest`, `#hold`, `#layer`, toasts, confetti) |
| `assets/figurines.js`, `assets/exercise-art.js`, `assets/sounds.js` | `FIG_*`; `WG_ART/META/MAP/NEW`; `SND_DATA`. Generated data — never hand-edited |
| `core/util.js`, `core/units.js` | `$`, `uid`, `esc`, `clamp`, date helpers; `toDisp/fromDisp/fmt*` |
| `core/state.js`, `core/store.js` | `DEFAULT_SETTINGS`, `S`, `UI`; `save`, `mergeState`, `loadFromDb`, `pickActive`, `initStore` |
| `data/icons.js`, `data/library.js`, `data/exercise-figs.js`, `data/videos.js`, `data/example-templates.js` | `I`; `LIB_RAW/CALI_RAW/ATG_RAW`, `LIB`, enums; `FIGS`; `EX_VIDEOS`; `exampleTemplates()` |
| `domain/exercise.js`, `domain/stats.js`, `domain/achievements.js`, `domain/goals.js` | `exById`, `e1rm`, `effWeight`, records, PRs; `workoutStats`, XP, levels, streaks; `ACH`; goals |
| `platform/theme.js`, `platform/audio.js`, `platform/native.js`, `platform/errors.js` | Theme; sounds/haptics; `wn*`, daily reminders, updater bridge; `reportErr` |
| `ui/kit.js`, `ui/charts.js` | Router (`go/back/render`), top bar, toast/sheet/modal/dialogs, confetti; charts |
| `ui/home.js`, `ui/workout.js`, `ui/timers.js`, `ui/picker.js`, `ui/template.js`, `ui/exercises.js`, `ui/history.js`, `ui/progress.js`, `ui/settings.js`, `ui/figurines.js`, `ui/importexport.js` | One file per screen/feature |
| `boot.js` | Key handler, `initStore()` |

Added by later phases:

| Phase | New modules |
|---|---|
| 1B | `core/migrate.js`, `core/derived.js`, `data/exercise-meta.js`, `data/chains.js`, `domain/plan.js`, `domain/bodyweight.js` |
| 2 | `domain/schedule.js`, `domain/dailygoals.js`, `ui/home/carousel.js`, `ui/home/calendar.js`, `ui/home/dailygoals.js`, `ui/weekplan.js` |
| 3 | `data/mobility-lib.js`, `domain/mobility.js`, `ui/sequence.js` (queue timer), `ui/mobility.js` |
| 4A | `domain/timefit.js`, `domain/blocks.js`, `ui/rx-editor.js`, `ui/intervals.js` |
| 4B | `data/program-blueprints.js`, `domain/generator.js`, `ui/audit.js`, `ui/program.js` |
| 5A | `domain/evaluate.js`, `domain/review.js`, `ui/review.js` |
| 5B | `domain/rules.js`, `domain/autoreg.js`, `ui/nexttime.js` (`ui/checkin.js` is dropped: §4.6 replaces it) |

### 2.3 Build, test and ship

| Tool | Does |
|---|---|
| `tools/build.mjs` | Reads `src/manifest.json` (ordered file list per `<script>`), writes `www/index.html` (with doctype wrapper) and `dist/artifact.html` (body only, for the artifact). No minification, no transforms. |
| `tools/test.mjs` | Loads `core`, `data`, `domain` files into a Node `vm` context (no DOM) and runs `tests/*.test.mjs`. Fixtures in `tests/fixtures/`; a real backup goes in `tests/fixtures/private/` (git-ignored). |
| `tools/stamp-version.mjs` | Unchanged. |

Ship order: build → test → republish `dist/artifact.html` to the artifact → stamp → commit → push.

---

## 3. Unified Data Schema (v2)

### 3.0 Store map

| Requested store | Physical store | Kind | Local key | New? |
|---|---|---|---|---|
| **Workouts** | `workouts/{id}`, `active/main` | map, singleton | `ironlog_v1` | extended |
| **Exercises** | `LIB` + `EX_META` + `CHAINS` (code) · `exercises/{id}` (custom) | code, map | `ironlog_v1` | extended |
| **BodyweightLogs** | `measurements/main` → `entries[type==='weight']` | selector | `ironlog_v1` | extended |
| **DailyGoals** | `dailyGoals/{id}` + `dailyLog/{YYYY-MM-DD}` | maps | `ironlog_ext_v1` | new |
| **MobilityRoutines** | `MOB_PRESETS` (code) + `mobilityRoutines/{id}` | code, map | `ironlog_ext_v1` | new |
| **UserAuditProfile** | `audit/main` | singleton | `ironlog_ext_v1` | new |
| **ProgressionRules** | `DEFAULT_RULES` (code) + `progression/main` (overrides) + `liftStates/{exId}` + `template.auto` | code, singleton, map, field | `ironlog_ext_v1` / `ironlog_v1` | new |
| (schedule) | `programs/{id}` | map | `ironlog_ext_v1` | new |

`COLLS` gains `dailyGoals, dailyLog, mobilityRoutines, audit, progression, liftStates, programs`. Document ids never contain `/`.

### 3.1 Workouts

```ts
Workout += {
  kind?:      'strength' | 'mobility' | 'conditioning',   // missing ⇒ 'strength'
  programId?: string,
  plan?: {                               // frozen at start; never edited afterwards
    capSec?:  number,                    // session time cap used for this session
    estSec?:  number,                    // estimator's prediction at start
    exercises: [{ slotId, exId, role, rx?, restSec, ss,
                  sets:[{ type, weight, reps }],           // what was prescribed
                  tsig?: string,                           // 5B: signature of the routine's own sets for this slot
                  base?: exId,                             // 5B: the routine's lift, when a chain step replaced it
                  zone?: 'H' | 'M' | 'L',                  // 5B: undulating day
                  adj?: { rules: string[], text: string }  // 5B: what auto-regulation changed for today
               }],
    blocks?:  Block[],
    deload?:  true                       // 5B: started during an accepted deload week
  },
  capPrompt?: { at, choice: 'superset' | 'drop' | 'keep' },   // 5B: the 85 % time check was shown
  status?:     'completed' | 'partial' | 'cutShort',       // missing ⇒ 'completed'
  completion?: number,                   // done planned working sets ÷ planned working sets, 0..1
  checkin?: {
    at, effort: 1..10,                   // session RPE
    body: 0 | 1 | 2,                     // fresh / normal / beat up (systemic fatigue)
    joints?: [{ area: JointArea, sev: 1 | 2 | 3 }],
    flags?:  [{ slotId, exId, tag: 'tooEasy' | 'tooHeavy' | 'tooTechnical' | 'pain' }],
    stop?:   'time' | 'fatigue' | 'pain' | 'equipment' | 'other',   // only when sets were left undone
    hadMin?: number,                     // minutes actually available, when stop==='time'
    note?: string, skipped?: true
  },
  autoreg?: { rev: number, at,           // rules revision that produced the decisions
              decisions: [{ slotId, exId, done: exId, variant, mode, ruleId, action, from, to, reason,
                            suggest?, soft?: true,          // soft = held without counting as a stall
                            undone?: true,                  // the lifter kept the lift as it was
                            set?: { weight?, reps?, secs? } }],   // the lifter's own numbers
              session?:  [{ ruleId: 'R9' | 'R10', action: 'fit' | 'cap' | 'saveFirst' | 'deload', detail,
                            accepted: boolean, auto?: true, undone?: true, declined?: true }] },
  blocks?: Block[]
}
Workout.exercises[] += { slotId?: string, role?: Role }
Set += { p?: number }                    // index of the planned set this row came from; absent = added mid-session

Block = { id, kind: 'circuit' | 'emom' | 'amrap' | 'intervals' | 'tabata',
          slotIds: string[], rounds?: number, workSec?: number, restSec?: number,
          roundRestSec?: number, capSec?: number }
Role  = 'main' | 'secondary' | 'accessory' | 'skill' | 'prep' | 'mobility' | 'conditioning'
JointArea = 'neck'|'shoulder'|'elbow'|'wrist'|'upperBack'|'lowerBack'|'hip'|'knee'|'ankle'
```

Rules:
- Sets stay flat inside `exercises[]` even inside a block: one set per round. `workoutStats`, `exHistory`, PRs and history cards need no change.
- `finish` still strips undone sets. Completion, misses and time-outs are derived from `plan` vs `exercises` by `p`.
- A workout without `plan` (all history to date, empty workouts, patch-file imports) is valid and produces no engine decisions.
- From Phase 5A, `checkin` is not typed in by the user: it is derived from the session review (`Workout.review`, §3.12 and §4.6). Its shape stays as above, with the optional additions listed in §3.12.

### 3.2 Exercises

```ts
// code table, keyed by exercise id; custom exercises may carry the same object in `meta`
ExMeta = {
  pattern: 'squat'|'hinge'|'lunge'|'hpush'|'vpush'|'hpull'|'vpull'|'elbowFlex'|'elbowExt'|
           'kneeFlex'|'kneeExt'|'calf'|'core'|'carry'|'iso'|'power'|'cardio'|'mobility',
  region:  'upper' | 'lower' | 'core' | 'full',
  compound: boolean,
  load:    'barbell'|'dumbbell'|'machine'|'cable'|'kettlebell'|'band'|'bodyweight'|'none',
  movers:  JointArea[],                  // joints doing the work; drives mobility targeting and pain rules
  unilateral?: boolean,
  chain?:  [chainId: string, step: number],
  mob?:    { targets: MobTarget[], style: 'dynamic'|'activation'|'capsule'|'static'|'decompress',
             sec: number, perSide?: boolean, pre: boolean }      // mobility drills only
}
CustomExercise += { meta?: Partial<ExMeta>, family?: string }   // family: a VAR_FAMILIES id (added 2026-12-10)
CHAINS = { [chainId]: { name, steps: exId[], repMin, repMax, timed?: boolean } }
MobTarget = 'ankles'|'calves'|'hips'|'hipFlexors'|'adductors'|'hamstrings'|'glutes'|'lumbar'|
            'tspine'|'lats'|'pecs'|'shoulders'|'wrists'|'neck'
```

- `exMeta(id)` resolves in order: explicit table → custom `meta` → derived defaults (`region` from `bodyPart`, `load` from `category`, `pattern` from name rules then `bodyPart`).
- Chains seeded from what the library already holds: push, pull, row, dip, squat (to pistol), leg raise (to L-sit), bridge, twist, handstand push-up, planche, front lever, back lever, plus the ATG steps.
- `BODY_PARTS` gains `'Mobility'`. About 40 mobility drills are added to the library as normal `dur`/`reps` exercises; the five that exist (Couch Stretch, Elephant Walk, Dead Hang, Stretching, Foam Rolling) keep their ids.

### 3.3 BodyweightLogs

```ts
Measurement += { note?: string, src?: 'manual' | 'home' | 'import' }
// selectors (no storage)
bodyweightLogs(): [{ date, value }]      // type==='weight', sorted; several on one day → mean
bodyWeightAt(t):  lbs                    // latest log ≤ t, else earliest log, else settings.bodyWeight
bwTrend(range):   { points, ema7, ratePerWeek, goalLine? }
```

### 3.4 DailyGoals

```ts
DailyGoal = {                            // dailyGoals/{id}
  id, title,
  kind: 'check' | 'count' | 'mobility' | 'bodyweight',
  target?: number, unit?: string, step?: number,           // count: e.g. 160 g protein, +20 per tap
  days: number[] | null,                 // 0–6; null = every day
  remindAt?: 'HH:MM',
  mobility?: { mode: MobMode, minMin: number, targets?: MobTarget[],
               flowId?: string },        // a saved flow (own or ready-made) Start runs instead of building `mode`
  order: number, archived?: boolean, createdAt, updatedAt
}
DailyLog = {                             // dailyLog/{YYYY-MM-DD}
  id: 'YYYY-MM-DD',
  checks: { [goalId]: { done: boolean, value?: number, at: number } },
  updatedAt
}
```

Three item types appear in the card without being stored as goals:

| Virtual item | Source | Auto-checks when |
|---|---|---|
| Today's training (e.g. "Complete Push A") | active program schedule | a workout with that `templateId` (or any strength session, if the routine was swapped) finishes today |
| Daily routines | existing `template.daily` | existing `dailyDone(t)` |
| Bodyweight | `kind:'bodyweight'` goal | a `weight` measurement exists for today |

Reminders reuse `setDailyReminders`; goal reminder ids are prefixed `goal_` and `A.openDaily` routes them to Home.

### 3.5 MobilityRoutines

```ts
MobMode = 'express' | 'standard' | 'deep'
MobilityRoutine = {                      // mobilityRoutines/{id}; presets ship in code with builtin:true
  id, name, mode: MobMode, context: 'pre' | 'post' | 'standalone',
  targets: MobTarget[],
  steps: [{ exId, sec?: number, reps?: number, sides: 1 | 2, note?: string }],
  estSec: number, builtin?: true, createdAt, updatedAt
}
Routine += { mobility?: { pre?: 'auto' | string | null, post?: 'auto' | string | null } }
```

A generated flow is a transient routine-shaped object started through `newWorkoutFromTemplate` with `kind:'mobility'`; pre/post flows attached to a lifting session are inserted as `role:'prep'|'mobility'` exercises in that workout.

### 3.6 UserAuditProfile

```ts
Audit = {                                // audit/main
  rev: number, completedAt,
  answers: {
    goal:        'strength' | 'muscle' | 'hybrid' | 'conditioning' | 'general',
    experience:  'new' | 'returning' | 'intermediate' | 'advanced',
    equipment:   EquipKey[],             // barbellRack, bench, dumbbells, pullupBar, dipStation, rings,
                                         // parallettes, bands, kettlebell, machines, cables, cardio, none
    daysPerWeek: 2..6, weekdays: number[],
    capMin:      20 | 30 | 45 | 60 | 75 | 90,
    modality:    'strength' | 'hybrid' | 'conditioning',
    strengthStyle?: 'linear' | 'undulating',
    emphasis?:   string[],               // body parts or lifts
    skills?:     ('muscleUp'|'handstand'|'pistol'|'lsit'|'frontLever'|'planche')[],
    limitations: [{ area: JointArea, note?: string }],
    mobility:    0 | 1 | 2
  },
  derived: { level: 1 | 2 | 3, hiDaysMax: number, setsPerSession: number },
  history: [{ rev, at, answers }]        // last 5
}
```

### 3.7 ProgressionRules

```ts
Rx = {                                   // on a template exercise
  scheme: 'none' | 'linear' | 'double' | 'dup' | 'rpe' | 'chain' | 'timed' | 'density',
  repMin?, repMax?, targetRpe?: number,
  incr?: number | null,                  // lbs; null ⇒ rules default
  chainId?: string,
  zones?: [{ key: 'H'|'M'|'L', sets, repMin, repMax, pct }],   // dup only
  priority?: 1 | 2 | 3,                  // trim order; 1 is never trimmed
  lock?: boolean                         // engine may not change this slot
}
LiftState = {                            // liftStates/{exId} — rebuildable cache (as built in 5B)
  id: exId,
  v: { [variant]: {                      // variant = `${scheme}:${repMin}:${repMax}`: one prescription of the lift
    scheme, weight?: lbs, reps?: number, secs?: number, tier?: exId, sets?: number, rest?: number,
    stall: 0..3, grind: 0..2, easy: 0..2, topRuns: number,
    zones?: { [key]: { weight, reps } }, zoneNext?: key, tm?: lbs,
    tmpl: { [templateId]: tsig },        // the routine's own sets when this was decided: an edit since then wins
    at, workoutId
  } },
  hold?: { reason: 'pain' | 'technical', since },
  bw?: lbs,                              // bodyweight at the last session (bodyweight lifts)
  lastWorkoutId, lastAt, rev,
  log: [{ at, workoutId, ruleId, action, variant, from, to }]   // last 6; action 'kept' = the lifter undid it
}
Routine += {
  programId?, kind?, capSec?, blocks?: Block[],
  auto?: {                               // per-template fit state
    budgetSec: number, pace: number,     // pace = median(actual ÷ estimated), clamp 0.8–1.4
    rest?:  { [slotId]: number },        // shortened rests
    trim?:  { [slotId]: number },        // sets removed (negative)
    drop?:  string[],                    // slotIds dropped
    pairs?: [string, string][],          // supersets added
    spare:  0..2, rev, at
  }
}
Routine.exercises[] += { slotId: string, role?: Role, rx?: Rx }
Progression = {                          // progression/main
  rev: number,
  overrides: { [ruleKey]: number | boolean },
  deload?: { from: 'YYYY-MM-DD', to: 'YYYY-MM-DD', reason, accepted: boolean } | null,
  fatigue: [{ at, effort, body, off?: true }],   // last 10 sessions that said something about fatigue
  marks?:  { [exId]: { clear?: ms, reset?: ms } }   // 5B: a hold cleared by hand; a lift started over
}
```

`DEFAULT_RULES` (code) holds every threshold in §4.2 under a stable key; `progression.overrides` replaces single values.

### 3.8 Programs (schedule)

```ts
Program = {                              // programs/{id}; at most one active
  id, name, source: 'manual' | 'generator', auditRev?: number,
  modality: 'strength_linear' | 'strength_dup' | 'hybrid' | 'conditioning' | 'custom',
  templateIds: string[],
  schedule: { mode: 'weekday', map: { [dow: number]: templateId } }
          | { mode: 'rotation', days: number[], order: templateId[], cursor: number },
  overrides: { [dateKey]: { templateId?: string, skip?: true } },
  startDate: 'YYYY-MM-DD', deloadEvery?: number, active: boolean, createdAt, updatedAt
}
```

- Past days always show what was logged. Projection applies to today and later only.
- `weekday` mode: a missed day is shown as missed; nothing cascades. `rotation` mode: the cursor advances only when a program workout finishes, so a missed day just slides.

### 3.9 Settings additions

```ts
settings += {
  home:       { pinned: ChartId | null, slides: ChartId[], range: '4w'|'12w'|'6m'|'1y', cal: 'week'|'month' },
  effortMode: 'rpe' | 'rir',
  autoreg:    { on: boolean, apply: 'auto' | 'confirm', checkin: 'always' | 'smart' | 'off' },
  increments: { upper: number, lower: number, dumbbell: number, machine: number },   // lbs
  mobility:   { pre: MobMode | 'ask' | 'off', post: MobMode | 'ask' | 'off', guided: boolean,
                sound?: 'same' | RestSoundId | 'off', vibe?: 'same' | VibePattern | 'off', ticks?: 'same' | 'on' | 'off' },  // added 2026-12-10, default 'same'
  xp += { mobility: number }
}
ChartId = 'bw' | 'tonnage' | 'frequency' | 'completion' | `e1rm:${exId}` | `vol:${exId}`
```

Defaults: `home.pinned:'bw'`, `slides:['bw','tonnage','e1rm:<3 most-trained lifts>','frequency']`, `range:'12w'`, `cal:'week'`; `effortMode:'rpe'`; `autoreg:{on:true, apply:'auto', checkin:'smart'}`; `increments:{upper:5, lower:5, dumbbell:5, machine:5}` (upper becomes 2.5 once plates below 2.5 lb are listed); `mobility:{pre:'ask', post:'off', guided:true}`; `xp.mobility:15`. `mergeState` deep-merges these nested objects the way it already does for `xp`.

From Phase 5A `autoreg.checkin` controls the session review's questions (§4.6): `smart` asks only when something was flagged, `always` also asks one effort question after a clean session, `off` shows flags and never asks.

### 3.10 State tree after v2

```
S
├─ settings            (+ home, effortMode, autoreg, increments, mobility)
├─ exercises{}         (+ meta)
├─ templates{}         (+ slotId, role, rx, mobility, auto, programId, kind, capSec, blocks)
├─ workouts{}          (+ kind, programId, plan, status, completion, review, checkin, autoreg, blocks)
├─ goals{}
├─ measurements        (+ note, src on entries)
├─ profile             (+ schemaVersion)
├─ active              (same additions as a workout)
└─ ext  ── stored in ironlog_ext_v1 ──
   ├─ dailyGoals{}   ├─ dailyLog{}   ├─ mobilityRoutines{}   ├─ programs{}
   ├─ liftStates{}   ├─ audit        └─ progression

UI
├─ view, stack, params, …existing
├─ home     { slide, calCursor, daySheet }
├─ flow     { queue[], idx, phase, endsAt, paused }       // sequence timer
├─ audit    { step, draft }
└─ review   { workoutId, queue[], idx, draft[] }      // ReviewSheet: questions picked, position, answers so far (replaces checkin)
```

In memory the ext collections sit directly on `S` (`S.dailyGoals`, …); only the local-storage key differs.

### 3.11 Migration v1 → v2 and rollback safety

`migrate(S)` runs after every `mergeState` (local load, cloud load, backup import, patch import). It is idempotent and only adds.

| Step | Action |
|---|---|
| M1 | `profile.schemaVersion ?? 1`. If already 2, stop. |
| M2 | Give every exercise in every stored template a `slotId` (uid). Same for `S.active`. |
| M3 | Create empty ext collections; fill nested settings defaults. |
| M4 | Set `profile.schemaVersion = 2`. |

Nothing in `workouts` is rewritten: `kind`, `status`, `plan` are read with defaults.

Safety rules:
1. Before M2 on a device, copy the raw `ironlog_v1` string to `ironlog_pre_v2` once (skip silently if storage is full, then show a one-time "export a backup" toast).
2. Migration runs in memory. Nothing is persisted until the first render has completed (and, in the APK, `webReady` has been called). A crash therefore leaves v1 data untouched and the updater rolls the page back.
3. Ext collections are written only to `ironlog_ext_v1`. The old page neither reads nor overwrites that key, so a rollback loses nothing; fields added inside v1 documents survive the old page because it copies those documents whole.
4. Backup export becomes `version: 2` and includes ext collections; import accepts 1 and 2.

**Rollback check (every phase):** load the new page, use the new feature, then open the previous commit's `www/index.html` on the same storage → no error pill, history intact; reopen the new page → new data still there.

### 3.12 Session review (added 2026-12-25, Phase 5A)

Inspected first: `Workout`, `Set`, `plan`, `undone`, `checkin` and `settings.autoreg` as they are on `main` (HANDOFF §3). Everything below is optional and additive (G1). No new collection, no new settings group, no migration step.

```ts
Workout += {
  review?: {                             // written at Finish; rewritten when the workout is edited and saved
    rev:     number,                     // EV_RULES revision that produced the findings
    at:      number,
    verdict: 'above' | 'onPlan' | 'below' | 'wellBelow',
    work:    number | null,              // plan adherence 0..1 (§4.6.2); null when nothing could be scored
    findings: Finding[],                 // [] = nothing to report; at most 12, highest severity first
    asked?:   QuestionId[],              // questions shown, in order
    answers?: Answer[],
    skipped?: true,                      // the sheet was closed with questions still open
    closedAt?: number
  }
}
Finding = {
  key:  string,                          // `${code}:${slotId}` or `${code}:session`; stable across re-evaluation
  code: FindingCode,
  sev:  1 | 2 | 3,                       // 1 note · 2 watch · 3 flag
  slotId?: string, exId?: string,        // exId = the lift actually done
  n?:  { sets?: [done, planned], reps?: [done, planned], load?: [done, planned], basis?: 'plan' | 'last',
         q?: number[], at?: lbs, slots?: number, sec?: [actual, planned], rpe?: number, runs?: number },   // as built
  block?: true,                          // the slot is inside an interval block: shown, never asked about per lift
  ev?: Evidence[],                       // what the log already shows (§4.6.4)
  cause?: Cause,
  src?: 'answer' | 'evidence' | 'session'   // session = explained by the session-level answer
}
FindingCode = 'skipped' | 'setsShort' | 'repsShort' | 'repsHalf' | 'loadDown' | 'swapped' | 'grind'
            | 'easy' | 'above' | 'repeatShort' | 'repeatSkip'                        // per slot
            | 'cutShort' | 'lowCompletion' | 'systemic' | 'overTime' | 'strongDay'   // per session
Evidence    = 'firstSetMiss' | 'fade' | 'toFailure' | 'lowRpe' | 'tail' | 'capHit' | 'restLong' | 'restShort'
            | 'layoff' | 'bwUp' | 'jointHold' | 'deload' | 'noTiming'
Cause       = 'tooHeavy' | 'fatigue' | 'offDay' | 'pain' | 'form' | 'time' | 'equipment' | 'onPurpose' | 'layoff'
            | 'tooEasy' | 'goodDay' | 'logging' | 'other'
QuestionId  = 'stopEarly' | 'sessionDown' | 'liftShort' | 'liftSkipped' | 'loadDown' | 'liftAbove' | 'swapped'
            | 'repeatShort' | 'repeatSkip' | 'effort'
Answer = {
  q: QuestionId, key: string,            // key = the finding it answers
  cause?: Cause, at: number,             // absent when the option only picks an action or "keep"
  effort?: number,                                    // 'effort' question only (session RPE)
  joints?: [{ area: JointArea, sev: 1 | 2 | 3 }],     // follow-up to 'pain'
  hadMin?: number,                                    // follow-up to 'time'
  body?:   0 | 1 | 2,                                 // follow-up to 'fatigue' on a session question
  act?:    'adoptLoad' | 'adoptReps' | 'keepSwap' | 'removeSlot' | 'lower5' | 'lower10' | 'swapVariation'
}

Workout.checkin += { src?: 'review', offDay?: true, ignore?: string[] }   // ignore: slotIds the engine must skip
// checkin.effort and checkin.body become optional: the review fills them only when the log or an answer supplies them.
```

Rules:
- `review` sits inside the workout document (the `ironlog_v1` key), so the previous page keeps it on rollback (§3.11 rule 3) and it travels in backups, changes files and cloud saves.
- `findings` is a snapshot of what was flagged at the time. `evaluate()` is a pure function of the workout, earlier workouts and `EV_RULES`, so it can be re-run on any workout that has a `plan`; trends over older sessions are computed that way and never stored.
- `checkin` is no longer typed in by the user. `resolveAnswers()` derives it from the answers (§4.6.7), in the §3.1 shape, so the §4.2 engine reads the same fields it was designed for.
- Workouts without `plan` (history before Phase 1B, empty workouts, patch-file imports) get no `review`.
- Settings reuse `autoreg.checkin`, which is already on `main`: `'smart'` (default) asks only when something was flagged; `'always'` also asks one effort question on a clean session; `'off'` shows flags and never asks.
- Size: about 0.3–0.6 KB per flagged workout, nothing for a clean one beyond `{ rev, at, verdict, work, findings: [] }` (X2).

---

## 4. Domain Specifications

### 4.1 Time estimator and time-fit (`domain/timefit`)

Estimate for a session = Σ over slots of `sets × (work + rest)` + transitions, × `auto.pace`.

| Quantity | Default (rule key) |
|---|---|
| Work time, rep sets | `reps × 3 s + 15 s`, clamped 20–75 s (`est.repSec`, `est.setup`) |
| Work time, timed sets | target seconds (× 2 if per side) |
| Transition between exercises | 45 s; 120 s before a barbell `main` slot with no `W` sets (`est.transition`, `est.mainSetup`) |
| Superset pair | rest counted once per round |
| Personal pace | median of actual ÷ estimated over the last 5 runs of the template, clamp 0.8–1.4 |

Fit ladder — apply in order until estimate ≤ budget; each step is recorded in `template.auto`:

| Step | Action | Floor |
|---|---|---|
| F1 | Shorten accessory rests | accessory 60 s, isolation/prep 45 s; `main` rest is never cut below 120 s (150 s when reps ≤ 5) |
| F2 | Pair accessories into antagonist supersets: `hpush↔hpull`, `vpush↔vpull`, `elbowFlex↔elbowExt`, `kneeExt↔kneeFlex`, `calf↔core`, any accessory ↔ `core` | never pair a `main` slot; no core pairing before a later heavy squat/hinge |
| F3 | Remove one set from the lowest-priority accessory, repeat round-robin | minimum 2 sets per exercise |
| F4 | Drop the lowest-priority accessory entirely | `main` and `secondary` slots are never dropped |
| F5 | Still over budget → no further automatic change; tell the user the routine cannot fit and offer to split it | — |

Restore: after 2 consecutive sessions that finish with ≥ 10 % of the budget unused (`auto.spare`), undo the most recent fit step.

### 4.2 Auto-regulation rules (`domain/rules`, `domain/autoreg`)

Evaluated per slot over **working sets only** (`W` and `D` excluded; an `F` set counts as RPE 10). "Target reps" = planned reps (or `repMin` for range schemes). Missing RPE is treated as on-target. Sets left undone with `checkin.stop === 'time'` are ignored, not counted as misses.

| Rule | Condition | Next-session action |
|---|---|---|
| R1 Easy | All sets ≥ target reps and highest RPE ≤ target − 2, or flagged `tooEasy` | Weighted: 2 × increment, capped at +5 %. Calisthenics: jump to `repMax`, or next tier if already there. Timed: +10 s |
| R2 On target | All sets ≥ target reps and highest RPE ≤ target + 0.5 | Scheme step (table below) |
| R3 Grind | All reps made but last-set RPE ≥ target + 1 (or ≥ 9.5) | Hold. Second grind in a row counts as one stall |
| R4 Minor miss | Short by ≤ 2 reps in total | Hold and repeat; `stall + 1` |
| R5 Major miss | Short by ≥ 3 reps, or ≥ 2 sets failed, or flagged `tooHeavy` | `stall + 1` and −5 % now |
| R6 Stall | `stall = 2` → −5 %. `stall = 3` → −10 %, reset stall, range schemes return to `repMin`; suggest a scheme change (never automatic) | — |
| R7 Technical | Flagged `tooTechnical` | Hold load, show form video; calisthenics: back one tier. No increase until one clean session |
| R8 Pain | `pain` flag, or a joint with `sev ≥ 2` that is in the slot's `movers` | −10 % or back one tier, no increases, suggest a same-pattern swap; persists until cleared by the user |
| R9 Time | Slot unfinished because of time | No load change, no stall. Triggers time-fit (4.1) with `budget = min(capSec, hadMin × 60)` |
| R10 Fatigue | Effort ≥ 9 and body = "beat up" in 2 of the last 3 sessions, or ≥ 3 slots hit R4/R5 in one session | **Propose** a deload week: −10 % load, −40 % accessory sets. Requires confirmation |
| R11 Layoff | Lift not trained for > 14 days → −10 %; > 28 days → −20 % | Applied when the workout is built |

Scheme step for R2:

| Scheme | Step |
|---|---|
| `linear` | + increment every successful session |
| `double` | If every set reached `repMax`: + increment and reps back to `repMin`; otherwise +1 rep (lowest sets first) |
| `dup` | Each zone (H/M/L) runs its own `double` state off a training max of 90 % e1RM |
| `rpe` | Next load = `e1RM ÷ (1 + (reps + (10 − targetRpe)) / 30)`, e1RM from the best set with RIR-adjusted Epley |
| `chain` | +1 rep per set to `repMax`; two consecutive sessions at `repMax` → next tier at `repMin`. Weighted bodyweight (`bww`) uses `double` on the added load |
| `timed` | +5 s per set to the chain's top hold, then next tier |
| `density` | Effort ≤ 7 → +1 round or −5 s rest; 8–9 → hold; ≥ 9.5 or incomplete → −1 round |

Increments and rounding:

| Case | Increment |
|---|---|
| Barbell, `region: upper` | `increments.upper`, but never less than 2 × smallest plate |
| Barbell, `region: lower` | `increments.lower`; 10 lb for deadlift patterns under `linear` while `stall = 0` |
| Dumbbell / machine / cable | `increments.dumbbell` / `increments.machine` |
| If the smallest possible jump exceeds 4 % of the load | Switch that slot's step to `double` (add reps first) |
| Rounding | Increases round to the nearest loadable weight; decreases round down; never below the bar |

Precedence when several apply: R8 → R7 → R9 → R5 → R4 → R3 → R1 → R2. `rx.lock` or `autoreg.on === false` suppresses everything except recording.

### 4.3 Mobility builder (`domain/mobility`)

| Mode | Length | Structure | Selection |
|---|---|---|---|
| Express | 3–5 min | 4–5 drills × 40–60 s | `dynamic` / `activation` only; targets = prime movers of today's session |
| Standard | 10–12 min | 4 min dynamic warm-up + 6–8 min targeted work on 2 areas | `dynamic` then `capsule`; targets = today's movers + top audit limitation |
| Deep Recovery | 20+ min | decompression → hips/hamstrings → t-spine/shoulders → ankles/wrists → breathing | `decompress` + `static`, 60–120 s holds, full body, weighted toward audit limitations |

- Today's movers: `main`/`secondary` slots of the scheduled (or just-started) routine → `ExMeta.movers` → `MobTarget` via a fixed map (squat → ankles, hips, tspine; hinge → hamstrings, hips; push → shoulders, tspine, wrists; pull → lats, shoulders, tspine). No session today → balanced default.
- Before lifting, drills with `mob.pre === false` (long static holds) are excluded for the day's prime movers; they are allowed post-workout and standalone.
- Mode suggestion: budget left after the lifting estimate, else `settings.mobility.pre`.
- Sessions earn `xp.mobility` + minutes, do not count toward `weeklyTarget`, and are excluded from tonnage and sets-by-muscle.

### 4.4 Program generator (`domain/generator`)

Deterministic and rule-based: `generate(audit, records, lib) → { program, templates[] }`.

1. **Blueprint** from `data/program-blueprints` by modality × days:

| Modality | Days | Blueprint |
|---|---|---|
| Pure strength, linear ("Linear 5×5") | 2–3 | A/B rotation: squat · bench · row / squat · press · deadlift |
| Pure strength, linear | 4 | Upper/Lower × 2 |
| Pure strength, undulating | 3–4 | Heavy / Moderate / Light full-body (`dup`) |
| Hybrid strength + calisthenics + hypertrophy | 3 | Full body: skill → main lift → weighted calisthenics → accessories → core |
| Hybrid | 4–5 | Upper/Lower or Push+Squat / Pull+Core, with a skill slot on fresh days |
| HIIT / conditioning + athletic circuits | 2–5 | Power primer → strength circuit → intervals → finisher; at most `hiDaysMax` hard days, never back to back; remaining days zone-2 or mobility |

2. **Fill slots** by pattern: filter library by equipment → by level → prefer audit emphasis and skill chains → avoid `movers` in limitations.
3. **Prescribe**: sets/reps/rest/`rx` per role and goal (strength main 3–5 × 3–5 @ RPE 8, 150–180 s; hypertrophy 3–4 × 8–12 @ RPE 8–9, 60–90 s; skill 3–5 low-fatigue sets; conditioning `density`).
4. **Starting loads**: from records using the `rpe` formula; no history → the first session is a calibration (work up to RPE 7), which seeds `liftStates`.
5. **Fit** every routine to `capMin` with the 4.1 ladder; attach `mobility.pre:'auto'`.
6. **Output**: routines in a folder named after the program (ordinary, fully editable), one `Program` with the schedule, previous program set inactive (never deleted).

Re-running the audit creates a new program; existing routines and history are untouched.

### 4.5 Check-in flow (`ui/checkin`) — superseded by §4.6 on 2026-12-25

_Kept for reference only. Do not build this sheet. Its fields (`effort`, `body`, `joints`, `flags`, `stop`, `hadMin`) are still what the engine reads; §4.6 fills them from the log and from targeted questions instead of asking for them after every workout._

Trigger: `A.finish` on a live workout (not when editing history). In `smart` mode the full card shows only when sets were left undone, an RPE is missing on a `main` slot, or effort was high last time; otherwise a one-tap effort row.

| Step | Control | Writes |
|---|---|---|
| 1 Effort | 4 buttons: Easy · Solid · Hard · Maxed (5 / 7 / 9 / 10), long-press for 1–10 | `checkin.effort` |
| 2 Body | Fresh · Normal · Beat up; optional joint chips with severity | `body`, `joints` |
| 3 Anything off? | Chips: a lift felt too easy / too heavy / awkward · pain → pick the lift | `flags` |
| 4 Stopped early (only if planned sets were undone) | Out of time · Too fatigued · Pain · Equipment · Other; "How long did you have?" for time | `stop`, `hadMin`, `status` |
| Skip | Always available | `skipped: true` — engine uses logged data only |

Then: engine runs → decisions saved on the workout → existing summary modal gains a **Next time** card listing each change with reason and Undo.

### 4.6 Session review: evaluate → flag → ask (`domain/evaluate`, `domain/review`)

_Added 2026-12-25 at Noah's request. Replaces the tap check-in of §4.5: the app works out how the session went from reps, weight and completion, flags what was off, and asks only about what it flagged. A session that went to plan asks nothing._

```
Finish ─► evaluate(w, ctx) ─► verdict + findings ─► pickQuestions() ─► ReviewSheet (0–3 questions)
           pure, no DOM        saved on w.review     pure                │ answers
                                                                         ▼
                                              resolveAnswers() ─► w.review.answers, finding.cause, w.checkin
                                                                         └─► Phase 5B: engine (§4.2)
```

`ctx` = earlier workouts (through `core/derived`), `exMeta`, `bodyWeightAt`, `EV_RULES`. Thresholds live in `EV_RULES` under `ev.*` keys, read through `evRule(k)` the way `tfRule` reads `EST_RULES` (so `progression.overrides` can replace single values). Phase 5B folds both tables into `DEFAULT_RULES`.

#### 4.6.1 What is compared

Planned values come from `w.plan` (frozen at start); done values from `w.exercises`, matched by `slotId` + `p`. Working sets only: `W` and `D` sets are left out, as in §4.2.

| Quantity | Planned | Done | Notes |
|---|---|---|---|
| Sets | planned working sets of the slot | done sets carrying that `p` | Extra sets never make up for a missing planned set |
| Reps / seconds | the set's planned reps; blank → `rx.repMin`; neither → not scored | reps of the done set | Range schemes: floor = `repMin`, ceiling = `repMax`, so anything inside the range is on plan. Otherwise floor = ceiling = planned reps. `dur`: seconds. `dd`: distance when planned, else seconds |
| Load | the set's planned weight; blank → the same set the last time this lift was done (`basis: 'last'`); neither → not scored | weight of the done set | `bw` / `bww` / `abw` through `effWeight` at the workout's time; on `abw` more assistance is lighter. A difference counts only at ≥ 5 % **and** at least one loadable step, so kg rounding never flags |
| Effort | `rx.targetRpe` | highest RPE logged on the slot's working sets; an `F` set = 10 | Never required. No RPE means no effort finding |
| Time | `plan.capSec`, `plan.estSec`, the slot's `restSec` | `end − start`; gaps between `doneAt` | A gap over 15 min is a break, not rest. Sets ticked in a burst give `noTiming` and no time evidence |

#### 4.6.2 Scores and verdict

- Set score = `min(done, floor) ÷ floor`; 0 for a planned set not done; 1 for a done set with nothing to score.
- Slot `work` = mean of its set scores. Session `work` = mean over every planned working set. Half the designed reps on every set gives 0.5; so does skipping half the sets.
- A slot has a **shortfall** when it carries `skipped`, `setsShort`, `repsShort`, `repsHalf` or `loadDown`.

| Verdict | When |
|---|---|
| `wellBelow` | `work` ≤ 0.60 (`ev.wellBelow`) |
| `below` | `work` < 0.90 (`ev.below`), or any severity-3 shortfall |
| `above` | no shortfall, and at least half the scored slots are `above` or `easy` |
| `onPlan` | everything else |

#### 4.6.3 Findings

Per slot:

| Code | Condition | Severity |
|---|---|---|
| `skipped` | No planned working set done | 3 on main / secondary / skill slots, else 2 |
| `setsShort` | Some planned working sets not done | 2; 3 when half or fewer were done |
| `repsShort` | Done sets fell short of the floor. Minor: one set, 1–2 reps in total (R4). Major: 3+ reps in total, or 2+ sets short (R5). Timed sets: minor up to 10 % of the planned seconds | minor 2, major 3 |
| `repsHalf` | Reps on the done sets ≤ 50 % of planned (`ev.half`) and at least 3 reps short. Replaces `repsShort` | 3 |
| `loadDown` | Lighter than planned (see Load above) on at least half the done sets | 2; 3 at ≥ 10 % (`ev.loadFlag`) |
| `swapped` | The lift done isn't the lift planned (replaced mid-session). Sets are compared; reps and load are not | 1; 2 the second session running |
| `grind` | Every floor met, last-set RPE ≥ target + 1 (or ≥ 9.5, or an `F` set) | 2 |
| `easy` | Every floor met, highest RPE ≤ target − 2 | 1 |
| `above` | Every done set ≥ ceiling + 2 reps (`ev.overReps`), or load ≥ planned + 5 % with every floor met | 1 |
| `repeatShort` | A severity-3 shortfall on this lift now and in the 2 sessions before it that planned it (`ev.repeatN` 3), none of them explained by `time`, `equipment` or `onPurpose` | 3 |
| `repeatSkip` | `skipped` now and in the previous 2 runs of the same routine | 3 |

Per session:

| Code | Condition | Severity |
|---|---|---|
| `cutShort` | At least one slot skipped, and every undone planned set comes after the last done set (`tail`) | 3 |
| `lowCompletion` | Completion < 0.8 (`ev.compWatch`) without the tail pattern | 2; 3 at ≤ 0.5 |
| `systemic` | 3+ slots with a shortfall (`ev.sysSlots`) and they are at least half of the slots started | 3 |
| `overTime` | Duration ≥ the cap, or ≥ 115 % of `plan.estSec` when there is no cap | 2 |
| `strongDay` | Verdict `above` | 1 |

#### 4.6.4 Evidence: what the log answers by itself

Evidence tags are attached to findings. They either settle the cause without a question or decide which option is offered first.

| Tag | Detected when | Effect |
|---|---|---|
| `firstSetMiss` | The first working set was already short | "Too heavy" is the first option |
| `fade` | First set met its floor; the last done set has ≤ 70 % of its reps | "Ran out of gas" first |
| `toFailure` | A short set is type `F` or RPE ≥ 9.5 | Cause `tooHeavy` from evidence, no question (still asked on `repsHalf`) |
| `lowRpe` | A short set was logged at RPE ≤ 7 | Stopped with reps in hand: ask, "Meant to" and "Pain" first |
| `tail` | Undone sets all sit at the end of the session | One session question replaces the per-lift ones |
| `capHit` | Elapsed time ≥ 95 % of the cap at the last done set | With `tail`: cause `time` from evidence, shown as a statement with "Not right?" |
| `restLong` | Median rest ≥ 150 % of the planned rest | Shown on `overTime`; no question |
| `restShort` | Median rest ≤ 60 % of the planned rest | Shown on `fade`; "Rushed it" first |
| `layoff` | Lift not trained for more than 14 days | Severity-2 shortfalls get cause `layoff`, no question |
| `bwUp` | Bodyweight up ≥ 3 % since the lift's last session (`bw` / `bww` / `abw`) | Shown; first option reads "Heavier bodyweight" (→ `tooHeavy`) |
| `jointHold` | A `pain` answer in the last 14 days (`ev.painDays`) named a joint in this slot's `movers` | "Pain" first, that joint pre-selected |
| `deload` | `plan.deload` | Shortfalls drop one severity; `above` is not raised |
| `noTiming` | Half or more of the `doneAt` gaps are under 5 s | Rest and cap evidence not computed |

#### 4.6.5 Which questions get asked

1. Candidates: findings of severity 2–3 with no cause yet, plus at most one `above` on a slot that has an `rx` target.
2. Session first: `cutShort` asks `stopEarly`; otherwise `systemic` asks `sessionDown`. The answer spreads to the slots it explains (table below) before any per-lift question is picked.
3. One question per slot, for its worst finding: `repeatSkip` › `repeatShort` › `skipped` › `repsHalf` › `repsShort` › `setsShort` › `loadDown` › `swapped` › `above`.
4. Order: severity, then role (main, secondary, skill, accessory, conditioning), then size of the shortfall.
5. At most 3 questions per workout (`ev.maxQ`); each has at most one follow-up, which doesn't count. Whatever is left stays an open flag and can be answered from the workout's History page for 7 days (`ev.askDays`).
6. No nagging: when the same slot gets `onPurpose` or `equipment` for the same finding two sessions running, the matching "make this the plan?" action is offered once; if declined, that finding is muted on that slot for 30 days (`ev.muteDays`). This is derived from earlier reviews, not stored.

| Session answer | Slots that take the cause | Still asked individually |
|---|---|---|
| Out of time | every tail slot and every `setsShort` slot | none |
| Too tired · Off day | every slot with a shortfall | a main lift with both `firstSetMiss` and `repsHalf` |
| Pain (joint) | slots whose `movers` include that joint | the others |
| Equipment | skipped and swapped slots | slots with rep shortfalls |
| Weights set too high | every slot with a rep shortfall | none |
| Meant to | all | none |

#### 4.6.6 Question catalog

Prompts are built from the finding's numbers. Every question has Skip.

| Id | Asked on | Example prompt | Options → cause | Follow-up |
|---|---|---|---|---|
| `stopEarly` | `cutShort` | "You stopped with 7 sets left (Row and Curl not started). What happened?" | Out of time → `time` · Too tired → `fatigue` · Pain → `pain` · Equipment taken → `equipment` · Meant to → `onPurpose` | time: "How long did you have?" (± 5 min, starts at the session's length) → `hadMin` · fatigue: Fresh / Normal / Beat up → `body` · pain: joint and severity |
| `sessionDown` | `systemic` | "4 of 6 lifts came in under plan. What was going on?" | Off day (sleep, food, stress) → `offDay` · Still worn out from training → `fatigue` · Pain → `pain` · Weights are set too high → `tooHeavy` · Rushed it → `fatigue` | fatigue: body · pain: joint and severity |
| `liftShort` | `repsHalf`, major `repsShort`, `setsShort` | "Bench Press: 15 of 30 planned reps at 135 lb. What happened?" | Too heavy → `tooHeavy` · Ran out of gas → `fatigue` · Pain → `pain` · Form broke down → `form` · Meant to → `onPurpose` · Logged it wrong → `logging` (opens the workout editor) | pain: joint and severity |
| `liftSkipped` | `skipped` | "Face Pull wasn't done. Why?" | No time → `time` · Equipment taken → `equipment` · Pain → `pain` · Too tired → `fatigue` · Didn't want it → `onPurpose` | pain: joint and severity |
| `loadDown` | `loadDown` | "Squat: 205 lb instead of the planned 225 lb. Why?" | Planned weight is too heavy → `tooHeavy` · Off day → `offDay` · Pain → `pain` · Weights not available → `equipment` · Meant to → `onPurpose` | onPurpose: "Make 205 lb the plan?" → `adoptLoad` |
| `liftAbove` | `above` | "Pull-up: every set beat the plan by 3 reps. Was the plan…" | Too easy, raise it → `tooEasy` · Good day, keep it → `goodDay` | tooEasy: "Use today's numbers as the plan?" → `adoptLoad` / `adoptReps` (5A only; in 5B rule R1 does this) |
| `swapped` | `swapped` at severity 2 | "You did Dumbbell Press instead of Bench Press again. Why?" | Equipment → `equipment` · Pain → `pain` · Like it better → `onPurpose` | onPurpose: "Use it in this routine from now on?" → `keepSwap` |
| `repeatShort` | `repeatShort` | "Overhead Press has come up short 3 sessions running. Change something?" | Lower the weight 5 % → `lower5` · Lower it 10 % → `lower10` · Aim for fewer reps → `adoptReps` · Try a variation → `swapVariation` (picker opens on its family) · Keep trying | — |
| `repeatSkip` | `repeatSkip` | "You've skipped Copenhagen Plank 3 times in a row. Keep it?" | Remove it from the routine → `removeSlot` · Swap it → `swapVariation` · Keep it | — |
| `effort` | A clean session, only in `always` mode | "How hard was that?" | Easy · Solid · Hard · Maxed → `effort` 5 / 7 / 9 / 10 | — |

- **Causes on the pattern questions:** on `repeatShort`, lowering the weight or the reps records cause `tooHeavy`; "Try a variation" and "Keep trying" record none. On `repeatSkip`, Remove and Swap record `onPurpose`; "Keep it" records none and the question waits 30 days before it can come back.
- **Pain follow-up:** joint chips (the slot's `movers` first; all nine on a session question) and severity: 1 noticed it · 2 it limited the lift · 3 had to stop. Wording per X6: at severity 3, or the same joint in 3 sessions within 14 days, the card adds one line suggesting a professional look at it. No diagnosis.
- **Actions (`act`)** are the user's own routine edits, made with the normal `save()` so Undo covers them: `adoptLoad` / `adoptReps` / `lower5` / `lower10` rewrite the planned weight or reps of that slot's working sets (decreases round down to a loadable weight, never below the bar); `keepSwap` and `swapVariation` change the slot's exercise and keep its `slotId`; `removeSlot` removes it. An example routine is saved as your own first. From 5B on, a slot that has an `rx` takes load changes in its lift state instead of the routine (AD-4).

#### 4.6.7 Cause → what it changes

Phase 5A records the cause and shows it. Phase 5B feeds it to the §4.2 engine through `checkin`.

| Cause | Written to `checkin` | Engine effect in 5B |
|---|---|---|
| `tooHeavy` | `flags += { slotId, exId, tag: 'tooHeavy' }` | R5 |
| `tooEasy` | `flags += tooEasy` | R1 |
| `form` | `flags += tooTechnical` | R7 |
| `pain` | `flags += pain`, `joints` | R8 |
| `time` | `stop: 'time'`, `hadMin` | R9: no stall, time-fit |
| `fatigue` on the session | `stop: 'fatigue'` when sets were left, `body` | Undone sets count as misses; input to R10 |
| `fatigue` on one lift | — | R4 hold. With `restShort`: no stall, and a suggestion to lengthen the rest |
| `offDay` | `offDay: true` | Hold every short slot, no stall. A second off day within 3 sessions counts toward R10 |
| `equipment` | `stop: 'equipment'`, or `ignore += slotId` | Slot ignored |
| `onPurpose`, `logging`, `other` | `ignore += slotId` | Slot ignored: no progress, no stall |
| `goodDay` | — | R2 as logged |
| `layoff` (evidence) | — | R11 |
| No answer | — | Data only: R1–R5 as written in §4.2 |

`checkin.effort` = the `effort` answer when there is one; else the mean of the highest logged RPE of each main and secondary slot when at least two have one; otherwise left out. `checkin.at` = `review.closedAt`.

#### 4.6.8 By kind of session

| Session | Evaluated | Questions |
|---|---|---|
| Strength routine | Everything above | Up to 3 |
| Daily routine (`w.daily`, e.g. Daily Base) | Completion, `skipped`, `repeatSkip` | At most 1, and only at completion ≤ 0.5 or on `repeatSkip` |
| Mobility flow (`kind: 'mobility'`); warm-up and cool-down drills inside a lifting session | Completion only (those drills aren't in `plan`) | None |
| Interval blocks | Per block: rounds done ÷ rounds planned as `setsShort`. A missed EMOM round is an undone set. AMRAP is never short | `stopEarly` only |
| Repeat of a past workout | Same as a routine; the plan is what was done last time | Up to 3 |
| Empty workout, patch-file import, history before Phase 1B | Not evaluated | None |

---

## 5. UI Component Hierarchy

Tabs: Start · Mobility · History · Exercises · Progress · Settings (Mobility added 2026-12-11). New views register in the router: `mobility`, `flow`, `audit`, `program`.

```
HomeScreen (ui/home)
├─ Greeting top bar
├─ LevelCard                         existing (ring, XP, streak pills)
├─ DailyGoalsCard                    replaces dailyCard
│  ├─ FocusRow                       today's scheduled routine → Start / Done / Rest day
│  ├─ GoalRow × n                    check · count (+step stepper) · mobility (Start) · bodyweight (Log)
│  ├─ DailyRoutineRow × n            existing dailies, unchanged behaviour
│  └─ Footer                         "n to go" · Edit goals → GoalEditorSheet
├─ ChartCarousel
│  ├─ SlideTrack (scroll-snap)       slide 0 = pinned chart
│  │  └─ ChartSlide × n              BodyweightTrend · WeeklyTonnage · LiftE1RM · LiftVolume · Frequency · Completion
│  ├─ Dots · RangeChips (4w/12w/6m/1y)
│  ├─ PinToggle                      "Pin to top" on the visible slide
│  └─ ManageSlidesSheet              add/remove/reorder, pick lifts
├─ WorkoutCalendar
│  ├─ WeekStrip (default) ⇄ MonthGrid
│  │  └─ DayCell                     done (by kind) · scheduled · missed · rest · today
│  └─ DaySheet                       past: workout cards → detail; future: Start / Move / Skip / Rest
├─ ActiveWorkoutCard | StartEmptyButton     existing
├─ QuickActions                      Mobility · Plan my week · My program
├─ FigurineCard                      existing
└─ Routines (folders, examples)      existing

MobilityScreen (ui/mobility)
├─ ModePicker                        Express · Standard · Deep Recovery (shows minutes)
├─ TargetChips                       auto from today's session, editable
├─ FlowPreview                       ordered steps with seconds → Start
├─ SavedFlows                        presets + custom → MobilityEditor
└─ FlowRunner (ui/sequence)          step name + figure · countdown · next up · side-switch cue · pause/skip/+15

RoutineEditor (ui/template) +
├─ SlotRow += RoleChip · RxSummary → RxEditorSheet (scheme, rep range, target RPE, increment, priority, lock)
├─ BlockEditor                       wrap slots into circuit / EMOM / AMRAP / intervals / Tabata
├─ TimeBar                           estimate vs cap, with applied fit steps and "Reset fit"
└─ MobilityAttach                    pre / post: auto · saved flow · off

WorkoutScreen (ui/workout) +
├─ TopBar += CapMeter                elapsed vs cap
├─ ExBlock += TargetHint             "Target 8–12 @ RPE 8" · auto badge when the engine changed it
│            += LastTimeNote          "Last time: 5, 5, 5 of 10 · too heavy" when the lift was flagged in its last session (5A)
├─ IntervalRunner (ui/intervals)     round n/N · work/rest clock · logs one set per round
└─ Finish → Summary
   ├─ ReviewCard (ui/review, 5A)     verdict line · finding rows by severity, each with its cause once known · "Answer n questions"
   ├─ ReviewSheet (5A)               opens over the summary when questions were picked
   │  └─ QuestionCard × ≤3           prompt with the numbers · option chips · one follow-up (joint + severity · minutes · body · action) · Skip
   └─ NextTimeCard (5B)

History (ui/history) +
├─ WorkoutCard += FlagPill           "Below plan · 2 flags" · "Cut short" · nothing when on plan
└─ WorkoutDetail += ReviewCard       findings, causes, open questions (answerable for 7 days)
                  += SetMarker       planned → done on each short or lighter set ("10 → 5"), ▲ on sets above plan

AuditWizard (ui/audit)               7 steps + review
├─ Goal · Experience · Equipment · Schedule · TimeCap · Modality · Limits & skills
└─ ProgramPreview                    week layout, per-day routine with time estimate → Edit / Regenerate / Save

ProgramScreen (ui/program)
├─ Header                            name, modality, week n
├─ WeekLayout                        weekday → routine (drag or pick), rotation order
├─ RoutineList                       → RoutineEditor
└─ Actions                           Re-run audit · Pause program · Deload week (when proposed)

Settings +
├─ Training                          effort mode (RPE/RIR), auto-regulation on/off, auto vs confirm, check-in mode, increments
├─ Mobility                          default pre/post mode, guided mode
└─ Data                              schema version, backup v2

Progress +
└─ Body tab                          BodyweightTrend (EMA + rate) reuses the carousel slide
```

---

## 6. Phased Build Roadmap

Dependency order: **1A → 1B → 2 → 3 → 4A → 4B → 5A → 5B**. 5A needs only 1B and 4A, so it can be built before 4B. Each phase leaves the app shippable.

### Phase 1 — Foundation (two threads)

**1A · Modular split, no behaviour change**

- [x] Create `src/` per §2.2 by cutting the current file at function boundaries; no edits inside the pieces.
- [x] `tools/build.mjs` + `src/manifest.json`; outputs `www/index.html` and `dist/artifact.html`.
- [x] `tools/test.mjs` harness; first test: build output is identical to the baseline.
- [x] Add `HANDOFF.md` to the repo; update README "Layout"; `.gitignore` `dist/` and `tests/fixtures/private/`.
- **Accept:** SHA-256 of the built `www/index.html` equals `9276aad4…05869` (the current `version.json`). No version stamp needed, because nothing changed.
- **Do not:** rename anything, reorder code, reformat, or fix bugs.

**1B · Schema v2 and shared services**

- [x] `core/migrate`: version field, M1–M4, pre-migration copy, persist-after-`webReady` ordering (§3.11).
- [x] `core/store`: ext collections, `ironlog_ext_v1`, deep-merge for new nested settings, backup v2 export/import, parallel cloud reads.
- [x] `core/derived`: memoised `workoutsSorted`, `exHistory`, `recordsFor`, day-map, weekly buckets; invalidated in `save()`.
- [x] `data/exercise-meta`, `data/chains`: `exMeta()` resolver + explicit entries for compound lifts and all chain members; `'Mobility'` body part.
- [x] `domain/plan`: write `w.plan` and `Set.p` in `newWorkoutFromTemplate`; `completionOf(w)`; on finish store `completion` and provisional `status`.
- [x] `domain/bodyweight`: `bodyWeightAt`; `effWeight`/`setVolume` take the workout time (see §8).
- [x] `w.kind` awareness in `weekMap`, muscle-group stats, tonnage.
- [x] Fold the `render` monkey-patch into `afterRender`.
- **Edge cases:** active workout in progress during the update (gets `slotId`s, no `plan`, finishes normally) · example routines (not stored, so no `slotId` until copied; slot ids are generated at start) · importing a v1 backup after migrating · storage full during the pre-migration copy · cloud returns frozen objects (`thaw` before migrate).
- **Accept:** real backup migrates with identical workout/XP/PR/streak totals before and after (test prints both) · every library id resolves a `pattern` · rollback check passes · a new workout from a routine has `plan`, and finishing with 2 sets undone gives the right `completion`.
- **Visible change:** none, except corrected historical volume for bodyweight lifts.

### Phase 2 — Home dashboard

Depends on 1B. Stores first used: `dailyGoals`, `dailyLog`, `programs` (manual), `settings.home`.

- [x] `ui/charts`: multi-series line, target line, range window (optional arguments; existing calls unchanged).
- [x] `ChartCarousel` with pin, range, slide manager; restore slide position after re-render (`UI.home.slide`).
- [x] `BodyweightTrend`: raw points, 7-day EMA, lb/week over the range, goal line from an open bodyweight goal, quick "Log weight".
- [x] `domain/schedule` + `ui/weekplan` ("Plan my week": weekday → routine, or rotation).
- [x] `WorkoutCalendar`: week strip ⇄ month grid, day states, `DaySheet`; shares the day-map with History.
- [x] `domain/dailygoals` + `DailyGoalsCard` + `GoalEditorSheet`; virtual items (§3.4); reminders through `setDailyReminders` with `goal_` ids.
- [x] Region re-render helper so ticking a goal does not rebuild the whole screen.
- **Edge cases:** no data yet (each slide and the calendar need an empty state) · one bodyweight point · several workouts in one day · workout that crosses midnight (belongs to its start day) · week-start setting · DST week · routine referenced by the schedule was deleted (show "routine removed", offer to re-plan) · `count` goal over target · goal edited mid-day keeps today's log · reminder tapped for an archived goal.
- **Accept:** pin survives restart and stays at slide 0 · swiping then ticking a goal keeps the slide · calendar past days match History exactly · existing dailies behave exactly as before inside the new card · phone reminder for a habit opens Home.
- **Needs OK:** replacing `dailyCard` (§8). → Answered yes (D1).
- **Built (2026-12-09), notes for later phases:**
  - Files: `domain/schedule.js`, `domain/dailygoals.js`, `ui/home/{dailygoals,carousel,calendar}.js`, `ui/weekplan.js`; `bwTrend` added to `domain/bodyweight.js`; `weeklySeries`, `weekStarts`, `liftTrend`, `liftMetric` added to `domain/stats.js`; `renderRegion()` in `ui/kit.js`; `UI.home` in `core/state.js`. Tests: `schedule`, `dailygoals`, `trends` (25 new, 67 total).
  - Goal kinds built: `check`, `count`, `bodyweight`. `mobility` goals render as a tick until Phase 3 adds the kind to the editor and the Start button (§6 Phase 3 checklist).
  - QuickActions row not added: "Plan my week" sits in the calendar card and the Daily goals card; "Mobility" (Phase 3) and "My program" (4B) add their own entry points.
  - Rotation cursor: finishing a program routine moves the cursor past that routine (`programOnFinish`), and stamps `w.programId`. Overrides don't take a rotation turn, except a moved session (override naming the routine whose turn it is).
  - Moving a session only offers free days (no planned session, no training logged), so nothing is silently replaced.
  - Lift slides chart est. 1RM for `wr`/`bww`/`abw`, best reps for plain `bw`, longest hold for `dur`, distance for `dd`.
  - `dailyLog` cloud merge per goal by `at` is done in `loadFromDb` (X5).
  - Goal reminders go through `setDailyReminders` as `goal_<id>`; the phone repeats them daily, so a weekday-only goal can still ring on an off day if the app wasn't opened that day (the app marks today as skipped whenever it syncs). Exact weekday scheduling needs native work (out of scope, G3).
  - The History calendar now reads the shared `dayMap()`.

### Phase 3 — Time-adaptive mobility

Depends on 1B (meta) and 2 (schedule for "today's movers", mobility goal kind).

- [x] `data/mobility-lib`: ~40 drills as library exercises with `mob` meta; 6–8 preset flows.
- [x] `domain/mobility`: builder per §4.3, mode suggestion, target mapping.
- [x] `ui/sequence`: queue timer generalised from the hold timer (lead-in, per-side switch, auto-advance, pause/skip/+15); the single-set hold timer keeps working through it.
- [x] `MobilityScreen`, `MobilityEditor`, pre/post prompt on Start routine, `MobilityAttach` in the routine editor.
- [x] Daily goal `kind:'mobility'`; XP rule `xp.mobility`; calendar colour for `kind:'mobility'`.
- **Edge cases:** phone locks mid-flow (the native alarm rings for the current step; the next step starts when the app is foregrounded — auto-advance while locked would need native work and is out of scope) · pre-flow longer than the remaining time budget (downgrade the mode, say so) · per-side drills double the time · a lifting session with a pre-flow is still `kind:'strength'` · rest timer must not fire between flow steps · cancelling a standalone flow after some steps (offer "save what I did").
- **Accept:** each mode lands inside its time window for 5 different target sets · Express before a squat day picks ankles/hips/t-spine and no long static holds · a completed Standard flow ticks the mobility goal, shows on the calendar, and leaves the weekly lifting count unchanged.
- **Built (2026-12-09), notes for later phases:**
  - Files: `data/mobility-lib.js` (38 new drills + `mob` meta on 24 existing ones by id, 8 presets), `domain/mobility.js`, `ui/sequence.js`, `ui/mobility.js`; `exMeta()` merges `MOB_META` before `EX_META`. Tests: `tests/mobility.test.mjs` (15 new, 82 total) plus a Playwright smoke run (flows, prompts, hold timer, banner payload, rollback to the Phase 2 page).
  - Mode windows (`MOB_MODES`): Express 180–300 s (4–5 drills, 40–60 s each), Standard 600–720 s (4 dynamic drills ≈ 4 min, then 2 areas × 2 capsule drills), Deep 1200–1500 s (decompress → hips → upper → ankles/wrists → breathing). Estimate = holds × sides + 5 s lead-in per drill + 5 s per side switch (`flowEstSec`).
  - Sequence timer: `cdBegin/cdStep/cdPause/cdAdj` hold the countdown logic; the hold timer (`HT`) now runs through them with its fields unchanged (the native banner still reads `HT.end/total/leadEnd/paused`). The 4A `IntervalRunner` should reuse these plus the flow queue pattern.
  - Flow state is `UI.flow` (not persisted). Queue items point at workout exercises by `slotId`; each set is one side/round. Reloading mid-flow keeps what was logged; the workout screen offers "Resume the warm-up/flow".
  - Roles: standalone flows are `kind:'mobility'` workouts whose exercises carry `role:'mobility'`; warm-ups insert `role:'prep'` exercises before the lifting, cool-downs `role:'mobility'` at the end. Prep/cool-down exercises are not in `w.plan`, so completion ignores them. `workoutStats` volume and `xpFor` set/rep XP skip them; `xpFor` adds `xp.mobility` once. Sets logged by the runner get `pr: []`.
  - Settings `mobility.pre`: `'ask'` shows the 3-mode prompt; a mode builds it straight away; `'off'`. `mobility.post`: any value but `'off'` offers a cool-down at Finish with that mode highlighted (Finish never launches a 10-min flow unasked). Routine `mobility.pre/post`: `undefined` = settings, `'auto'`, a flow id (preset or saved), `null` = off. Daily routines and `kind:'mobility'` routines get no prompt unless attached.
  - Time budget: `preBudgetSec(t)` = `capSec` − `routineMinutes(t)`; dormant until 4A adds a cap editor and the real estimator (swap `routineMinutes` for `timefit`).
  - Locked phone: the native alarm rings at the drill's end (`restEndMs` = segment end); a late tick while hidden logs that drill at its end time and waits; the next drill starts on `visibilitychange`. Banner Skip = Done, ±15 adjusts. With `mobility.guided` off, every step waits for Start.
  - Mobility goal: `g.mobility = { mode, minMin, targets? }`; done when `mobilityMinutesOn(day)` ≥ `minMin` (session duration for mobility sessions, held seconds / reps × 4 s for warm-up drills); `minMin` 0 = any mobility. Home row has Start (builds that mode).
  - Calendar: Home already coloured `k-mobility`; added the legend entry and the History month grid colour. History cards show a Mobility pill instead of volume. Sets-by-muscle skips prep/cool-down drills.
  - Repeat workout copies `kind`. A finished mobility session offers "Save as flow" instead of "Save as routine".
  - **Added 2026-12-10 (Noah's request):** a mobility goal can run a saved flow instead of a built mode: optional `g.mobility.flowId` (`mode` follows the flow, `minMin` defaults to its length; a deleted flow falls back to building `mode`, with a toast). The goal editor's "Flow when you tap Start" lists the three modes, then My saved flows and Ready-made. The "Warm up first?" / cool-down sheet lists your own saved flows (context matching or standalone) under the three modes. Helpers `goalMobFlow`, `goalMobLabel` in `domain/dailygoals.js`. Test in `tests/mobility.test.mjs` (103 total).

### Added 2026-12-10 — Exercise variation families (Noah's request, outside the phase plan)

- `data/variations.js` (in the manifest before `data/library-index.js`): `VAR_FAMILIES` = 20 families keyed by one word (Squat, Lunge & split squat, Deadlift, Hip thrust & bridge, Bench press, Overhead press, Row, Pull-up, Lat pulldown, Push-up, Dip, Curl, Triceps extension, Leg curl, Calf raise, Shoulder raise, Chest fly, Plank, Leg raise), each member `[slug, focus note]`; an exercise is in at most one family. Selectors: `varFamilyOf(exId)`, `varFamily(id)`, `varFocus(exId)`, `varMembers(fam, pool)`, `varGroups(members)` (by equipment, `CATEGORIES` order). Code-only data, no stored schema except the optional `CustomExercise.family`.
- 9 built-in exercises added (new ids, additive): Low Bar Squat, Wide Stance Squat, Heels Elevated Squat, Pin Squat (all "(Barbell)"), Zercher Squat, Safety Bar Squat, Deficit Deadlift (Barbell), Paused Bench Press (Barbell), Larsen Press (Barbell). The previous page shows them as unknown exercises after a rollback (same as the Phase 3 drills); no data is lost.
- UI (`ui/picker.js` `exRows`, `famRowHTML`, `exSubText`): the picker and the Exercises tab show a family with 2+ matching variations as one row ("Squat · 33 variations") that opens into equipment groups, each variation with its focus note. Searching a word that isn't the family's own name opens the family on its own ("front" → Front Squat inside Squat). Replacing an exercise (workout menu "Switch variation or replace", routine editor swap) opens the picker with that exercise's family first (`openPicker({ near })`). The exercise page has a variations chip row. Custom exercise editor: "Variation of".
- Tests: `tests/variations.test.mjs` (3; 106 total).

### Added 2026-12-10 — Back in the mobility runner (Noah's request)

- `ui/sequence.js`: every step the runner leaves is pushed to `UI.flow.hist` (`{ idx, j, snap }`, max 60; `snap` = the set's `reps/doneAt/pr` before it was logged, absent for Skip). `A.flowBack` pops entries until it reaches a drill with something left, restores a logged set to undone (reps back to the plan, `doneAt` removed), and restarts that side with the lead-in. Shown as "Back" under the controls, in the wait view and on the "Flow complete" screen. Not persisted: a reload or leaving via "Start lifting" clears it. Playwright smoke: Done → Back, Skip → Back, Back from the complete screen.

### Added 2026-12-10 — Mobility sound, vibration and ticks (Noah's request)

- `settings.mobility.sound / vibe / ticks` (defaults `'same'` = follow the rest-timer settings; filled in for existing users by the settings deep-merge). Settings → Mobility: Drill-end sound (Same as rest, the 8 rest sounds, Off), Drill-end vibration (Same as rest, the 5 patterns, Off), 3-2-1 ticks (Same as rest / On / Off), and "Test mobility lock-screen alert".
- `ui/sequence.js` `mobAlert()` turns them into the native fields `sound, soundId, countdown, vibrate, vibePattern`; `flowNative` puts them on the banner payload while a drill runs, so the phone's alarm at the end of each drill or side uses them with the screen locked. Page-only (G3): the APK already reads these per update. A sound or pattern picked here plays even if the general Sound / Vibrate switch is off; "Ring through silent mode" still comes from Sounds & alerts.
- On screen: `mobDrillEndCue()` keeps the old short buzz for "Same as rest" and plays the picked sound/pattern otherwise; a segment's `ticks` (true/false/null) overrides the general tick setting for flows only (the hold timer is unchanged). `tests/migrate.test.mjs` expects the new defaults; Playwright with a mocked bridge checks the payload for each setting.

### Added 2026-12-10 — Touch-and-hold multi-select (Noah's request)

- `ui/select.js` (manifest: just before `boot.js`) and `domain/bulk.js` (after `domain/blocks.js`). Hold a row 450 ms (moving more than 10 px cancels; right-click on a computer) to start selecting; taps on rows of the same kind toggle them; a top bar shows the count, Select all and X (Escape); the actions bar covers the tab bar. Selection is in memory only and ends when the view changes.
- Rows are found after every render (MutationObserver on `#screen`) by the handler they already carry and tagged `data-sel="kind:id"`, so the screens' own code is unchanged; the only edit is `data-goal` on Progress goal cards. Kinds and actions: routines (Folder incl. new folder, Duplicate, Delete; examples are copied as your own when moved, hidden on Delete) · daily goals (Remove) · history workouts (Delete) · Exercises tab (Start workout / Add to workout, New routine, Delete custom) · workout exercises, held on the name row (Superset, Ungroup, Remove) · workout sets, held on the set number or Previous (Set type, Delete) · routine editor exercises (Superset, Ungroup, Block → block sheet with them ticked, Remove) and sets · Progress goals and measurements (Delete) · saved mobility flows (Delete).
- `bulkSuperset` moves the chosen exercises next to each other at the first one's position, leaves interval-block members out, takes a free `ss` 1–3 and clears groups of one. No schema change: every action is the same write the single-item menus make.
- Tests: `tests/bulk.test.mjs` (4; 110 total). Playwright smoke at 400×860 touch: 31 checks, incl. plain taps still open rows, holds inside inputs and scroll drags don't select.

### Added 2026-12-14 — Mobility countdown, editable flows, examples as own routines, combine (Noah's request, outside the phase plan)

- Settings (additive, deep-merged): `mobility.lead` (5), `mobility.switchLead` (5), `mobility.timer` ('count' | 'none'), optional `mobility.my: { [MobMode]: flowId }`.
- A ready-made flow's edit is a `mobilityRoutines/{presetId}` document; archived = original restored. Rollback: the previous page lists it under Saved flows (no loss).
- Seed `examples-own-1`: example routines become stored routines (same ids, `folder: ''`), all example ids added to `profile.hiddenEx`.
- `combineRoutines` / `combineWorkouts` in `domain/bulk.js`; a combined workout may carry optional `combinedFrom: string[]`. No v1 field changed.
- Details in HANDOFF §5 "Added 2026-12-14".

### Added 2026-12-22 — Undo and redo for every change (Noah's request, outside the phase plan)

- `core/undo.js`: one history fed by `save()`; steps are before/after copies of the documents one tap changed. `domain/undo-text.js` names them, `ui/undo.js` has the buttons, toast and keys. No schema change; memory only.
- The changes file's own undo list (`UI.patchUndo`, `A.undoPatch`) was replaced by it. Interval blocks got a Back button (`A.ivBack`).
- Phase 5's "Next time" Undo per decision stays a separate thing: it takes back one automatic change, not the last tap.
- Tests: `tests/undo.test.mjs` (9; 137 total). Details in HANDOFF §5 "Undo and redo".

### Phase 4 — Goal audit and hybrid generator (two threads)

**4A · Prescription editing, time-fit, intervals** (depends on 1B, 3)

- [x] `RxEditorSheet`, `RoleChip`, `TargetHint` in the logger; `effortMode` RPE/RIR input.
- [x] `domain/timefit`: estimator, fit ladder, restore; `TimeBar` and `CapMeter`.
- [x] `domain/blocks` + `BlockEditor` + `IntervalRunner` on top of `ui/sequence`.
- [x] Extend the changes-file grammar and `PATCH_GUIDE` with optional `role`, `rx`, `kind`, `capSec`, `blocks` (old files stay valid).
- **Edge cases:** AMRAP adds sets as rounds complete · EMOM round missed (log reps achieved, do not block the clock) · block containing a timed exercise · replacing an exercise inside a block keeps the `slotId` · estimator with no history (`pace = 1`) · fit ladder exhausted (F5).
- **Accept:** estimator within ±15 % on 5 real past sessions from the backup · a 75-min routine fitted to 45 min keeps all `main` sets and lists each step taken · Tabata block logs 8 sets and the correct duration.
- **Built (2026-12-09), notes for later phases:**
  - Files: `domain/blocks.js`, `domain/timefit.js`, `ui/rx-editor.js` (RoleChip, RxEditorSheet, TargetHint, TimeBar, CapMeter, effort mode, Settings → Training), `ui/intervals.js` (BlockEditor, IntervalRunner). Changed: `domain/plan.js` (`newWorkoutFromTemplate` starts from `composeRoutine(t)`, copies `kind`, maps `blocks` to the workout's slot ids, writes `plan.blocks`, `plan.capSec`, `plan.estSec`), `domain/schedule.js` (`routineMinutes` = estimator), `domain/mobility.js` (`preBudgetSec` = cap − estimator, as Phase 3 asked), `ui/workout.js`, `ui/template.js`, `ui/importexport.js`, `ui/kit.js` (view `iv`), `platform/native.js` (`ivNative`/`ivAction` hooks, like the flow runner), `ui/settings.js`, `ui/workout-bar.js`, `shell/app.css`. Tests: `tests/timefit.test.mjs` (11), `tests/blocks.test.mjs` (9), 102 total; the Phase 3 budget test now expects the real estimate. Playwright smoke: 32 checks incl. the rollback to the Phase 3 page.
  - **Schema detail added inside `Routine.auto`** (optional, additive): `steps: [{ f:'F1', slotId, from, to } | { f:'F2', a, b } | { f:'F3', slotId } | { f:'F4', slotId }]` in ladder order, so a restore can undo "the most recent step"; `rest/trim/drop/pairs` are rebuilt from it (`tfRebuild`). Also `sig` (fingerprint of the routine + budget the fit was made for), `estSec`, `cannotFit`. Rule keys for the estimator and ladder live in `EST_RULES` (`est.*`, `fit.*`) and read `progression.overrides` — Phase 5 should fold them into `DEFAULT_RULES`.
  - Estimate = Σ sets × (work + rest) per slot, a transition before each slot (none before the first, 120 s bar setup before a barbell main lift with no warm-up set), superset groups (adjacent, same `ss`) rest once per round, blocks as one item. Reps unknown → middle of the rx range, else 8. Timed sets × 2 only for unilateral non-mobility holds (mobility drills already log each side as its own set). `tfWorkoutEstSec(w)` estimates what was actually done; pace = median actual ÷ that over the last 5 runs (runs under 5 min or over 4 h skipped).
  - Roles: explicit `role`, else inferred (`slotRoles`): barbell compounds → main (if the routine has none, its first compound), other compounds → secondary, Skills → skill, mobility pattern → prep/mobility, cardio and block slots → conditioning, the rest accessory. Priority defaults: main 1, secondary/skill/conditioning 2, accessory 3. Locked and priority-1 slots are never trimmed or dropped; block slots are never touched by the ladder.
  - When fitting happens: in the routine editor when a cap is picked, on "Fit to cap", and automatically again whenever the routine changes while a fit is on (signature changed); a changes file with `capMin` fits on import. **Not** at workout start (that would undo restores). "Reset fit" clears `auto` and it stays off until Fit/cap change. Restore runs in `A.finish` (`timefitAfterFinish`): a complete session (completion 1 or no plan) ending ≥ 10 % under budget counts as spare; 2 in a row pop the last step, with a toast.
  - Blocks: intervals/Tabata run every slot each round (two exercises in an 8-round Tabata = 16 sets, 8 min); EMOM does every slot's set r inside minute r (Round done logs them, the rest of the minute is rest, an untapped minute is logged as missed); AMRAP adds a set per slot each Round done; circuit rep sets are open (tap Done), timed sets count down. A Tabata block takes exactly rounds × (work + rest) = 4:00 (the last rest is played). Rep exercises in timed blocks log their prescribed reps; the block summary shows reps per round to correct and to fill in missed EMOM rounds.
  - Runner clock runs on absolute times (each segment starts at the previous one's end), so after the phone sleeps it catches up and logs elapsed segments at their own end times. Locked phone: the native alarm only rings at the end of the current segment (same limitation as mobility flows; ringing every segment would need APK work).
  - Settings: only the effort mode (RPE/RIR) was added, in a new Training card. Auto-regulation switches, check-in mode and increments are Phase 5. No routine `kind` picker in the editor (set by changes files now, by the 4B generator next).
  - TargetHint reads the `rx` frozen in `w.plan` (range, target RPE/RIR, role pill for main/secondary/skill). The "auto" badge is Phase 5. CapMeter turns gold at 85 % and red past the cap; the 85 % prompt is Phase 5.
  - Changes files: EX gets optional `role` and `rx`; routines `kind`, `capMin`/`capSec`, `blocks` (exercises by 1-based position). Updating a routine keeps the slot id of each exercise already in it (first unused match by exercise), drops the old fit and refits when there is a cap. `addWorkout` takes `kind`.
  - **Accept status:** 75 → 45 min keeps every main set and lists its steps ✅ · Tabata logs 8 sets in 4:00 (estimate and runner agree) ✅ · estimator ±15 % on 5 real sessions: **pending real data** — the web database holds only 2 workouts and the phone data isn't in the repo; on the synthetic fixture the 5 newest rep-set sessions land at −3 % to −10 %. Put an exported phone backup in `tests/fixtures/private/` and run `node tools/test.mjs` to close it.

**4B · Audit wizard and generator** (depends on 4A, 2)

- [ ] `AuditWizard` (resume draft, back/forward, prefill from records and settings).
- [ ] `data/program-blueprints`, `domain/generator` per §4.4; calibration session flag.
- [ ] `ProgramPreview`, `ProgramScreen`; program activation writes `programs` and the schedule.
- **Edge cases:** no equipment at all · 2 days with a 20-min cap (must still produce a valid plan) · a limitation removes every candidate for a pattern (fall back to the nearest pattern, flag it in the preview) · skill selected without the needed equipment · re-running the audit with a program active · user deletes a generated routine (program shows the gap) · kg users (loads rounded in kg plates).
- **Accept:** every modality × days (2–6) × cap combination generates without error in tests and fits the cap · generated routines open and run in the existing logger with no special casing · "Linear 5×5" day A/B alternate correctly on the calendar across a missed day.

### Phase 5 — Session review and auto-regulation (two threads)

_Redesigned 2026-12-25 (Noah's request). The tap check-in of §4.5 is replaced by the automatic session review of §4.6. 5A can ship and be used by itself; 5B makes the app act on it._

**Built 2026-12-25, both parts, on `main`:** 5A in commit `9ef6476`, 5B in commit `498b60b`. Build notes are under each checklist. Decisions D4–D7 (§8) were not answered before the build, so their defaults were used.

**5A · Session review: evaluate, flag, ask** (depends on 1B `plan`; uses 4A `rx` when a slot has one, but works without)

- [x] `domain/evaluate.js` (manifest: after `domain/timefit.js`): `EV_RULES` and `evRule(k)`; `evTargets(planSlot)` (floor, ceiling, load basis per set); `evaluate(w, ctx) → { verdict, work, findings }` per §4.6.1–4.6.4 and §4.6.8; `evTrend(exId, before)` re-evaluates the 2 earlier sessions that planned the lift, memoised in `core/derived`.
- [x] `domain/review.js`: `QUESTIONS` (§4.6.6); `pickQuestions(review, ctx)` per §4.6.5; `resolveAnswers(w, answers)` (sets causes, spreads the session answer, writes `checkin` per §4.6.7); `findingText(f)` (one plain sentence per finding, used by every card); `applyReviewAct(answer)` for the routine edits.
- [x] `domain/plan.js`: `finishPlanFields` stores `w.review`. `status` becomes `cutShort` when `stopEarly` is answered with a reason or `capHit` settles it; otherwise `completed` / `partial` as today.
- [x] `ui/review.js`: `ReviewCard`, `ReviewSheet`, `FlagPill`, `SetMarker`, `LastTimeNote` (§5).
- [x] `ui/workout.js`: Finish shows the summary with the `ReviewCard` on top; when questions were picked and `autoreg.checkin !== 'off'`, the `ReviewSheet` opens over it. Saving an edited past workout re-evaluates and keeps the answers whose finding `key` still exists.
- [x] `ui/history.js`: `FlagPill` on workout cards; `ReviewCard` and `SetMarker`s on the workout page; open questions answerable there for 7 days.
- [x] Settings → Training: "Session review" with three choices on the existing `autoreg.checkin`: Ask when something's off (`smart`) · Always ask (`always`) · Flags only (`off`).
- [x] `domain/undo-text.js`: names for "Answered session review" and each `act`.
- [x] Tests: `tests/evaluate.test.mjs`, `tests/review.test.mjs`; Playwright smoke incl. the rollback check.
- **No change to:** stored v1 fields, `dropUndone` / `undone`, `completionOf`, XP, PRs, the native bridge, the changes-file grammar. No routine or prescription changes except an `act` the user taps.
- **Edge cases:**
  - Planned reps blank: use `rx.repMin`; with neither, the slot is scored on sets only. Planned weight blank: compare with the same set last time (`basis: 'last'`); a lift never done before has no load finding.
  - Routine reps are prefilled in the logger, so a set ticked without correcting the number logs the planned reps and reads as on plan. Not detectable; "Logged it wrong" and editing the workout are the way back.
  - Extra sets and added exercises (no `p`): never offset a shortfall; they count toward `above` only when every planned set met its floor.
  - A planned set deleted mid-session, or an exercise removed: counts as not done. Replaced exercise: `swapped`, `slotId` kept, reps and load not compared.
  - Same lift in two slots: each slot is judged by itself; `repeatShort` follows the lift, `repeatSkip` the slot.
  - Low-rep sets: 1 rep short on one heavy triple is minor, not `repsHalf` (needs 3+ reps short).
  - Rep ranges: 8 reps logged against "8–12" is on plan even when 10 was prefilled.
  - `F` sets and RPE ≥ 9.5 on a short set settle the cause without a question; RPE ≤ 7 on a short set forces one.
  - kg users: the 5 % + one-step tolerance must not flag 60 kg against a planned 135 lb.
  - `abw` lifts (more assistance = lighter), `bww` with 0 planned added load, `bw` after a ≥ 3 % bodyweight change.
  - Timed holds and `dd` sets; interval blocks (EMOM missed rounds, AMRAP never short, Tabata by sets).
  - Sets ticked in a burst at the end: `noTiming`, no rest or cap evidence, no `overTime`.
  - Session with a warm-up flow or cool-down: those drills are outside `plan` and are ignored.
  - Daily routines and mobility flows follow §4.6.8, so Daily Base never becomes a questionnaire.
  - Deload sessions (`plan.deload`, 5B) drop one severity.
  - Finish with no sets done: verdict `wellBelow`, `cutShort`, one `stopEarly` question.
  - Sheet closed or app killed mid-questions: `skipped: true`, findings kept, questions stay open in History.
  - "Finished by mistake? Undo and keep going": the review leaves with the undo; finishing again re-evaluates and keeps answers by `key`.
  - Editing a past workout so a finding disappears drops that finding and its answer; a new finding on an old workout is shown but not asked.
  - `logging` answer: opens the editor on that workout; saving re-evaluates.
  - `act` on an example routine, on a routine deleted since, or on a workout with no routine (repeat, empty): offer "Save as routine" or hide the action.
  - History before this phase: no `review`; trends re-evaluate those workouts when they have a `plan`.
  - Backup import, cloud load, changes files: `review` travels inside the workout; nothing to rebuild.
- **Accept:**
  - Noah's example: a slot planned 3 × 10 at 135 lb, logged 5, 5, 5 → slot `work` 0.5, `repsHalf` at severity 3, verdict `below` (`wellBelow` when it is the routine's only lift), `liftShort` asked with "15 of 30 planned reps at 135 lb"; answering Too heavy stores the cause and `checkin.flags` gets `tooHeavy`.
  - A session logged exactly to plan → no findings, no sheet, the summary says "On plan".
  - Stopping after 3 of 6 exercises at 58 min of a 60-min cap → `cutShort` with cause `time` from evidence and no per-lift question.
  - Table-driven tests cover every row of §4.6.3, §4.6.4, the spread table of §4.6.5 and §4.6.7; never more than `ev.maxQ` questions; `evaluate` run twice gives identical output.
  - Fixing the reps of a flagged workout in History removes the finding and its answer.
  - A Daily routine at 100 % asks nothing; at 40 % it asks exactly one question.
  - Workouts without `plan` get no `review`; all existing tests still pass; rollback check passes with a reviewed workout in storage.
- **Ships as:** page only (G3). Push to `main`; the artifact republish stays on hold for the reason in HANDOFF §7.
- **Build notes (5A, 2026-12-25, `9ef6476`):**
  - Files as planned: `domain/evaluate.js`, `domain/review.js`, `ui/review.js`; hooks in `domain/plan.js` (`finishPlanFields` → `reviewRefresh`), `ui/workout.js`, `ui/history.js`, `ui/rx-editor.js` (Settings row). `core/undo.js` gained `saveQuiet` (save without an undo step, for the sheet's close stamp).
  - `Finding.n` also carries `q` (reps per set as logged), `at` (load), `slots`, `sec`, `rpe`, `runs` where a sentence needs them; a finding inside an interval block has `block: true` and is never asked about per lift (§3.12 updated).
  - Questions come out worst first with the session question leading. When the session was cut short, lifts in the untouched tail are not asked about one by one: the cut-short answer covers them.
  - "Finished by mistake? Undo and keep going" is on the summary; it uses the ordinary undo step of Finish.
  - Tests: `tests/evaluate.test.mjs` (13), `tests/review.test.mjs` (11). Playwright run: 30 checks, including the rollback check against the page before it.

**5B · Act on the review: auto-regulation** (depends on 5A, 4A `rx`, time-fit)

- [x] First step: find out whether the web artifact still holds the 2026-12-09 Phase 5 build (`PHASE5_NOTES.md` in the project files). If it does, port `domain/rules`, `domain/autoreg`, `ui/nexttime` and `tests/autoreg.test.mjs` from it and leave `ui/checkin` behind. If not, build them from §4.2.
- [x] `domain/rules` (`DEFAULT_RULES` = `EST_RULES` + `EV_RULES` + `ar.*`, overrides) and `domain/autoreg`: `evaluate(workout, liftStates, rules) → decisions`, `rebuildLiftStates(workouts)`, compose in `newWorkoutFromTemplate`.
- [x] Engine input is `checkin` as written by `resolveAnswers` (§4.6.7), including the new `offDay` and `ignore`. Unanswered findings fall back to the data-only rules.
- [x] `NextTimeCard` with per-decision Undo; auto badge in the logger; per-slot lock; `confirm` mode.
- [x] Time loop: R9 → fit ladder → restore after 2 spare sessions; live prompt at 85 % of cap with sets remaining ("Superset the rest / drop to 2 sets / keep going").
- [x] Deload proposal (R10) and layoff ramp (R11).
- [x] `repeatShort` answers (`lower5`, `lower10`) and `adoptLoad` go to the lift state for slots with an `rx`, not the routine.
- [x] Recompute when the most recent session of a lift is edited or deleted, or its review is answered later from History.
- **Edge cases:** review skipped · no RPE logged anywhere · user did more than planned (extra sets, heavier load: evaluate planned sets, then adopt the heavier load as the new baseline if R2 holds) · exercise replaced mid-session (decisions go to the lift actually done) · same lift twice in one session · same lift in two routines · bodyweight change ≥ 3 % between sessions for `bw`/`bww` lifts · deload rounds below the bar · example routine (lift-level progression works; time-fit asks to save it as your own first) · workouts imported by patch file (no `plan`, ignored) · undo after the next session has already started · a question answered days later changes a decision the next session already used (that session keeps its sets; the change applies from the one after).
- **Accept:** table-driven tests cover every rule row and the precedence order · replaying the full history twice yields identical `liftStates` · deleting the latest session restores the previous prescription · a session stopped for time produces no stall and a fitted next session · an `offDay` answer holds without a stall · nothing changes for routines without `rx`.
- **Build notes (5B, 2026-12-25, `498b60b`):**
  - The web artifact still held the 2026-12-09 build, so `domain/rules.js` and `domain/autoreg.js` were ported from it and changed to read the session review (`checkin.src === 'review'`, `checkin.ignore`, `checkin.offDay`, the causes on the findings) instead of the tap check-in. `ui/nexttime.js` and `tests/autoreg.test.mjs` were written fresh. `ui/checkin` was not carried over.
  - **Only lifts with an `rx` are ever changed.** A routine whose lifts have no "Target & progression" starts exactly as written, and nothing is stored for it. The routine is never edited: the next prescription lives in `liftStates/{exId}` per variant (`scheme:repMin:repMax`) and is composed in by `arCompose` inside `newWorkoutFromTemplate`. Editing the routine's own sets afterwards wins (compared by `tsig`).
  - Review causes → rules (§4.6.7): too heavy → R5 · too easy → R1 · form → R7 hold, cleared by one clean session · pain or a joint at "limited the lift" or worse → R8, −10 % and a hold until cleared by hand · out of time → R9, no stall · off day, first session back, ≥ 3 % heavier on a bodyweight lift, rests cut short → held, not a stall · "ran out of gas" on one lift → repeat (R4), never a cut · "meant to", "logged it wrong", equipment → the session says nothing about that lift · "good day, keep it" → the ordinary step, not the bigger jump.
  - A lift replaced mid-session is judged from what was lifted, not from the planned load of the other lift.
  - Out of time: in `apply: 'auto'` the routine is fitted to the time there was straight away (shown on the Next time card with Undo); in `'confirm'` it waits for Apply. A deload week is always only proposed. The restore-after-two-spare-sessions loop is Phase 4A's `timefit` code, unchanged.
  - `lower5` / `lower10` / `adoptLoad` / `adoptReps` on a lift with an `rx` are stored as the lifter's own choice on that session's decision (`decisions[].set`), so they survive every replay.
  - Recompute (`arRebuildSave`) runs after Finish, saving an edited workout, a review answer, delete (single and multi-select), combine, backup import and a changes file.
  - Settings → Training: Auto-regulation On / Off, Changes Automatic / Ask first, Smallest jump per kind of load.
  - Tests: `tests/autoreg.test.mjs` (14 groups: every rule row, precedence, causes, schemes, rounding, time, deload, layoff, undo/apply/ask-first, replay, edge cases, review actions, overrides and storage). 175 tests pass. Playwright run: 37 checks, including the rollback check against the 5A page.
  - Not built: a calibration first session for a lift with no history (§4.2 "Starting loads"). A lift starts from the routine's own sets.

### Kickoff prompt for each Opus thread

> Read `MASTER_PLAN.md`. Build **Phase _N_** only: every checklist item, its edge cases, and its acceptance tests. Follow guardrails G1–G8. Work in `src/`, never edit `www/index.html` by hand. Finish each file completely. Ask before deleting a component or changing a v1 field. When done, run build + tests and list what to check by hand.

---

## 7. Risks and cross-phase notes

| # | Risk | Handling |
|---|---|---|
| X1 | Phone and web are separate datasets | Unchanged. Backup v2 carries everything; `liftStates` rebuild after import. Automatic sync is out of scope |
| X2 | Local storage is one growing JSON blob (plans add ~1 KB per workout) | Fine for years at current volume. Add a size readout in Settings → Data and an export nudge above 2.5 MB. Moving to IndexedDB is a separate future item |
| X3 | Artifact database documents are size-capped; `measurements/main` is one growing document | Watch only. Daily logs were made one document per day for this reason |
| X4 | Cloud `.limit(1000)` per collection | Reached at roughly 4–5 years of workouts; add paging before then |
| X5 | Two devices editing the same day | `dailyLog` merges per goal by latest `at`; `liftStates` rebuilds; everything else keeps today's cloud-wins rule |
| X6 | Engine advice on pain | Wording stays "reduce and consider swapping"; no diagnosis. Persisting pain shows a line suggesting a professional |
| X7 | Program naming | Use descriptive names ("Linear 5×5"), not third-party program brand names |
| X8 | Page size (8.66 MB re-downloaded on each update) | Unchanged by this plan; splitting assets would need updater (native) changes |

Out of scope for all five phases: native Android changes, automatic phone↔web sync, nutrition tracking beyond a countable daily goal, wearable/heart-rate input, AI-written programs.

Not in 5A or 5B: prompts during the workout itself (for example offering a lighter weight straight after a set comes in at half its reps). A candidate for a later phase once the review's flags have been in use for a few weeks.

---

## 8. Decisions needed before building

_✅ = answered by Noah. ◻ default used = built with the default; it can still be changed (D4 is a switch in Settings → Training; D6 and D7 are the rules `ev.maxQ`, `ev.dailyAsk` in `domain/evaluate.js`)._

| # | Question | Default if you say nothing |
|---|---|---|
| D1 ✅ yes (2026-12-09) | Phase 2 removes the "Today's dailies" card and shows the same routines inside the new Daily Goals card. Data and reminders are untouched. OK to replace the component? | Wait for your yes (project rule on deleting components) |
| D2 | Delete the stray duplicate `.github/workflows/.github/workflows/android.yml`? | Leave it |
| D3 | Use bodyweight **at the time of each workout** for bodyweight-lift volume and e1RM. Stored data does not change, but past charts and lifetime volume for those lifts will shift | Yes |
| D4 ◻ default used (built 2026-12-25) | Auto-regulation applies changes automatically with Undo (`apply:'auto'`), rather than asking each time | Auto |
| D5 ◻ default used: 5A then 5B, both built 2026-12-25 (Noah: "Build everything") | After the review flags and asks (5A), should the app also change the next session's weights and reps from the answers (5B)? | Build 5A first; 5B follows as planned |
| D6 ◻ default used (built 2026-12-25) | Daily routines such as Daily Base: at most one question, only when half or less was done or a drill was skipped 3 times running. Mobility flows never ask | Yes |
| D7 ◻ default used (built 2026-12-25) | At most 3 questions per workout; a workout that went to plan asks nothing | Yes |
