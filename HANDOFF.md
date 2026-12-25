# IronLog — Handoff Note

_Last updated: December 25, 2026 (Phase 5: session review and auto-regulation); earlier: December 22, 2026 (undo and redo for every change); earlier: December 14, 2026 (mobility countdown/no-timer, editable mode and ready-made flows, examples as own routines, combine routines/workouts); earlier: December 9, 2026 (Phases 1–3 and 4A of MASTER_PLAN.md: modular source, schema v2, Home dashboard, mobility, prescriptions + session time + interval blocks)_

IronLog is Noah's personal workout tracker. It's modeled on the STRONG app, with more customization and more incentives: XP, streaks, goals, badges and figurines. Calisthenics and hybrid training are first-class, alongside barbell work.

The app is **one self-contained HTML page**. It runs in two places:

1. **Claude artifact (web):** a private artifact that syncs through the artifact database.
2. **Android app (APK):** the same page inside a Capacitor shell, plus native code for the lock-screen banner, alarms, reminders and live updates.

---

## 1. Where things live

| What | Location |
|---|---|
| Git repo (PC) | `C:\Users\nibas\OneDrive\Apps\Documents\Iron Log\IronLog Android\ironlog\ironlog` (the inner `ironlog` folder is the repo root) |
| GitHub repo | `github.com/0smotis/ironlog`, **private**, branch `main` |
| Web artifact | claude.ai artifact `GxR1TqTX4gaEMxYdEJmQ7h`. Update it in place by publishing to that URL |
| Signing key and secrets | `...\Iron Log\IronLog Android\setup (keep private)\`. Never commit these |
| Old pre-GitHub build | `...\Iron Log\IronLog Android\IronLog-Android-1.2.zip` (archive only) |
| Phone install | Obtainium tracks the GitHub releases, using a read-only GitHub token |

---

## 2. File structure

```
ironlog/                                   ← repo root
├── README.md                              update pipeline + one-time setup
├── HANDOFF.md                             this file
├── MASTER_PLAN.md                         phased build plan (architect's blueprint)
├── .gitattributes                         www/** and src/** -text  (keeps the page byte-exact for the SHA-256 check)
├── .gitignore
├── package.json / package-lock.json       @capacitor/android, core, cli 8.6.0
├── capacitor.config.json                  appId com.ironlog.app, webDir www
├── src/                                   THE SOURCE: the page cut into modules (edit these, never www/index.html)
│   ├── manifest.json                      build order: which files go into which <style>/<script> block
│   ├── shell/                             doctype wrapper, head, CSS, static DOM
│   ├── assets/                            generated data: figurines, exercise art, sounds (never hand-edited)
│   ├── core/                              util, state, store (persistence), migrate, derived (memoised selectors), undo (history), units
│   ├── data/                              icons, exercise library, mobility drills + flows, chains, exercise meta, figures, videos, example routines
│   ├── domain/                            exercise maths, stats, achievements, goals, plan, bodyweight, schedule, mobility builder, daily goals, interval blocks, time fit, session review (evaluate, review), auto-regulation (rules, autoreg) (no DOM)
│   ├── platform/                          theme, audio, native bridge, errors, app updates
│   ├── ui/                                one file per screen or feature; ui/home/ holds the Home dashboard cards
│   └── boot.js
├── tools/
│   ├── build.mjs                          src/ → www/index.html + dist/artifact.html  (--check compares without writing)
│   ├── test.mjs                           Node tests: core/data/domain in a DOM-free vm (--baseline <old page> compares engines)
│   └── stamp-version.mjs                  writes www/version.json {version, size, sha256, notes}
├── tests/                                 *.test.mjs, helpers, fixtures/ (v1-sample.json; private/ is git-ignored for real backups)
├── dist/                                  build output for the artifact (git-ignored)
├── www/
│   ├── index.html                         THE APP, built from src/ (≈8.7 MB single file: HTML+CSS+JS+art+sounds)
│   └── version.json                       live-update manifest (see the file for the current version)
├── .github/workflows/android.yml          builds signed APK → GitHub release v1.3.N
└── android/                               Capacitor 8 Android project
    ├── variables.gradle                   minSdk 24, compile/target 36
    ├── app/build.gradle                   versionCode 100+run#, versionName 1.3.<run#>, release signing from env
    └── app/src/main/
        ├── AndroidManifest.xml            WorkoutReceiver (BOOT_COMPLETED, MY_PACKAGE_REPLACED); notif/alarm/vibrate perms
        ├── res/raw/*.mp3                  22 sounds: rest_*, cd_* (3-2-1 + bell), tick, set, pr, levelup, sparkle, finish
        └── java/com/ironlog/app/
            ├── MainActivity.java          registers plugin, runs WebUpdater.onLaunch, takes routine-reminder extra
            ├── WorkoutNotificationPlugin.java   JS ↔ native bridge ("WorkoutNotification")
            ├── WorkoutCore.java           channels, banner, alarms, sound/vibration, reminders
            ├── WorkoutReceiver.java       banner buttons, rest alarm, re-post, reminders, boot reschedule
            └── WebUpdater.java            downloads/verifies/stages new www pages from GitHub, rollback
```

**Inside `www/index.html`**: three `<script>` blocks: figurines, exercise art, then the app. The app block is the files listed in `src/manifest.json`, joined in that order (one shared global scope, as before).

---

## 3. Data schema

All weights are **stored in lbs** and converted only for display (`toDisp` / `fromDisp`). Durations are stored in **seconds** in the `reps` field. Timestamps are **epoch milliseconds**.

### 3.1 Storage

- **Primary:** the artifact database, through `window.claude` with the `db` capability. Each collection is a set of documents, and each document is saved as `coll/id`.
- **Fallback and offline:** `localStorage['ironlog_v1']` holds the v1 collections (`settings … active`), the same shape as before. The schema v2 collections (`dailyGoals, dailyLog, mobilityRoutines, programs, liftStates, audit, progression`) are kept in `localStorage['ironlog_ext_v1']`, which the previous page never touches, so an updater rollback loses nothing. Both are written 250 ms after any save and flushed when the page is hidden.
- **Nothing is saved until the page has started:** after the first render in a browser, after `webReady` in the Android app (5 s fallback). A page that crashes on start writes nothing.
- **Schema version:** `profile.schemaVersion` (missing = 1). `migrate()` in `src/core/migrate.js` runs after every load and import; it only adds (slot ids on routines, v2 collections, nested settings defaults). The first time it runs on a device it keeps a raw copy of the v1 data in `localStorage['ironlog_pre_v2']`.
- **Seeded routines:** `profile.seeded` (optional, array of keys) records one-time routine additions (`SEEDS` in `core/migrate.js`).
- **Singleton documents** use the id `main`: `settings/main`, `profile/main`, `measurements/main`, `active/main`, `audit/main` and `progression/main`.
- **Backup format:** `{ app: 'IronLog', version: 2, exported: ISO, data: S }` (includes the v2 collections). Import accepts versions 1 and 2; a version 1 backup clears the v2 collections and is migrated.
- **Schema v2 fields** (all optional, MASTER_PLAN.md §3): routine exercises get `slotId`; a workout started from a routine gets a frozen `plan`, each planned set gets `p`, and Finish stores `completion` (0–1) and `status`. Bodyweight-lift volume and e1RM use the bodyweight logged at the time of the workout (`bodyWeightAt`). Mobility (Phase 3): a standalone session is a workout with `kind: 'mobility'`; warm-up / cool-down drills inside a lifting workout carry `role: 'prep'` / `role: 'mobility'`. Saved flows live in `mobilityRoutines/{id}`; a routine can carry `mobility: { pre, post }`. Phase 4A: routine exercises can carry `role` and `rx` (target and progression scheme, priority, lock); a routine can carry `kind`, `capSec` (session time cap), `auto` (its time fit: ordered `steps` plus the rest/trim/drop/pairs they add up to) and `blocks` (circuit / intervals / Tabata / EMOM / AMRAP over its slot ids). A workout from such a routine starts from the fitted version and copies `kind` and `blocks`; its plan also holds `capSec`, `estSec` and `blocks`. Sets inside a block stay ordinary sets, one per round.

### 3.2 State tree `S`

```js
S = {
  settings:     { ...DEFAULT_SETTINGS },          // settings/main
  exercises:    { [id]: CustomExercise },         // custom only; built-ins live in LIB (code)
  templates:    { [id]: Routine },
  workouts:     { [id]: Workout },                // finished workouts
  goals:        { [id]: Goal },
  measurements: { entries: Measurement[] },       // measurements/main
  profile:      { achievements: {}, folders: [], figs: { owned: {}, opened: 0 }, hiddenEx: [] },
  active:       Workout | null                    // workout in progress (active/main)
}
```

### 3.3 Exercise

Built-in exercises are generated from `LIB_RAW` (≈354 exercises) and are never stored. Their ids are `b_<slug of name>`, for example `b_bench-press-barbell`. Custom exercises are stored in `S.exercises` with ids `c_<uid>`.

| Field | Type | Notes |
|---|---|---|
| `id` | string | `b_…` built-in, `c_…` custom |
| `name` | string | |
| `bodyPart` | enum | Chest, Back, Shoulders, Biceps, Triceps, Forearms, Quads, Hamstrings, Glutes, Calves, Core, Skills, Full Body, Cardio |
| `category` | enum | Barbell, Dumbbell, Machine, Cable, Bodyweight, Rings, Parallettes, Kettlebell, Band, Cardio, Other |
| `type` | enum | `wr` weight+reps · `bw` bodyweight reps · `bww` weighted BW · `abw` assisted BW · `dur` duration · `dd` distance+duration · `reps` reps only |
| `notes`, `custom`, `createdAt` | | custom exercises only |

### 3.4 Workout (finished, or `S.active`)

```js
Workout = {
  id, name, templateId: string|null, daily: bool,
  start: ms, end: ms|null, notes: string, updatedAt?: ms,
  xp?: number, xpBonus?: number,                 // set on finish
  exercises: [{
    exId, notes, restSec, ss: 0|1|2…,              // ss = superset group
    sets: [Set]
  }]
}
Set = {
  type: 'N'|'W'|'D'|'F',     // normal, warm-up (excluded from PRs), drop, failure
  weight: lbs|null,           // for dd: distance in miles
  reps: int|null,             // for dur/dd: seconds
  rpe: 1–10|null,
  done: bool, doneAt?: ms,
  pr: ['weight'|'1rm'|'volume'|'reps'|'duration']   // PR kinds hit by this set
}
```

When a workout is finished, incomplete sets and empty exercises are dropped from `exercises` (so it still holds done sets only) and remembered beside them, for History to show greyed out: `exercise.undone = [{ type, weight, reps, at }]` (`at` = done sets before it) and `workout.undone = [{ exId, at, sets }]` for exercises with no done set (`at` = kept exercises before it). Both are optional and only History reads them (`dropUndone`, `setsWithUndone`, `exercisesWithUndone` in `domain/plan.js`); workouts saved before 2026-12-20 have neither. PRs and XP are recomputed whenever a past workout is edited.

### 3.5 Routine (template)

```js
Routine = {
  id, name, folder: string, example?: bool,
  daily?: bool, remindAt?: 'HH:MM',              // daily-routine checklist + phone reminder
  exercises: [{ exId, notes, restSec, ss, sets: [{ type, weight, reps }] }],
  createdAt, updatedAt, lastUsed?
}
```

The built-in example routines come from `exampleTemplates()`. Hiding one adds its id to `profile.hiddenEx`.

### 3.6 Goal

```js
Goal = { id, type: 'e1rm'|'weightReps'|'weekly'|'workouts'|'volume'|'bodyweight',
         exId?, target, reps?, deadline: ms|null, note, start?, done, createdAt }
```

### 3.7 Measurement

```js
{ id, type: 'weight'|'bodyfat'|'neck'|'shoulders'|'chest'|'bicepL'|'bicepR'|'forearmL'|'forearmR'|'waist'|'hips'|'thighL'|'thighR'|…, value, date: ms }
```

### 3.8 Settings (`DEFAULT_SETTINGS`, merged over saved values on load)

| Group | Keys |
|---|---|
| General | `name`, `units` ('lbs'\|'kg'), `weekStart`, `theme`, `accent`, `showRPE`, `bodyWeight`, `keepAwake`, `tapClears`, `prevAutofill` |
| Rest | `restDefault` (90), `autoRest` |
| Plates | `barWeight` (45), `plates` [45, 35, 25, 10, 5, 2.5] |
| Goals and XP | `weeklyTarget` (4), `xp: { set, workout, pr, volumePer1k, streakWeek, goal, rep, minute, streakStep, perFig }` |
| Sound and haptics | `sound`, `soundVolume`, `restSound` (chime/bell/boxing/digital/whistle/gong/marimba/arcade), `countdownTicks`, `setSound`, `celebrateSounds`, `vibrate`, `vibePattern` (triple/short/long/heartbeat/ramp/off) |
| Phone (APK) | `workoutNotif`, `dailyNotif`, `alarmStream`, `lockDetails`, `pinBanner` (keep banner from being swiped away) |
| Timers | `holdLeadIn` (0/3/5/10 s, default 3) |
| Videos | `myVideos: { [exId]: url }`, the user-pinned form videos |

**Rule for future changes:** add new fields as **optional with defaults** (through `DEFAULT_SETTINGS` or `?? fallback`). Never rename or remove existing fields, or old workouts and backups will stop loading.

---

## 4. Native bridge (APK only)

**Calls from the page:** `Capacitor.nativePromise('WorkoutNotification', method, opts)`
**Events to the page:** `Capacitor.addListener('WorkoutNotification', 'action', cb)`

| Method | Purpose |
|---|---|
| `update(state)` | Shows or refreshes the lock-screen banner and schedules the rest alarm and the idle nudge |
| `stop()` | Clears the banner and alarms |
| `setDailyReminders({reminders})` | Exact-time daily routine reminders, rescheduled after a reboot |
| `takeLaunchRoutine()` | The routine id from a tapped reminder |
| `test(opts)` | "Test lock-screen alert" from Settings |
| `webReady()` / `checkUpdate()` / `applyUpdate()` / `setToken({token})` / `webInfo()` | The live-update system |

**Fields in `update()`:**

| Group | Fields |
|---|---|
| Banner text | `title`, `text`, `workoutName`, `startMs` |
| Rest timer | `restEndMs`, `restTotalMs`, `restTitle`, `restOverTitle`, `restOverText` |
| Complete set from the banner | `canComplete`, `completeRestSec`, `restTitleAfter`, `restOverTextAfter` |
| Sound, vibration and display | `sound`, `soundId`, `volume`, `countdown`, `vibrate`, `vibePattern`, `alarmStream`, `lockDetails`, `pinBanner` |
| Idle nudge | `remindAfterMs` |

**Actions sent back to the page:** `restMinus`, `restPlus`, `restSkip`, `restSync`, `complete`. Each carries `{restEndMs, restTotalMs, at}`. Actions tapped while the app was closed are queued in SharedPreferences (`pendingActions`).

**Native state:** SharedPreferences `ironlog_native` (keys `state`, `dailies`, `dailyIds`, `test`, `pendingActions`) and the WebUpdater preferences.

---

## 5. Working features

### Workout logging (STRONG parity)

- **Starting:** start an empty workout, or start from a routine.
- **Set table:**
  - Each row has a Previous column (tap it to copy last time's values) and weight/reps/time inputs that replace their value when tapped.
  - RPE column (can be turned off).
  - Set types: W (warm-up), D (drop), F (failure).
  - Add or remove sets.
- **Exercise options:** supersets, move up/down, replace, remove, per-exercise rest time, and per-exercise and workout notes.
- **Rest timer:**
  - Starts automatically after each set.
  - ±15 s and Skip.
  - 3-2-1 ticks and a choice of 8 bell sounds.
- **Timed-set timer** (all `dur` exercises: planks, hangs, L-sits, wall sits…):
  - Each set has a ⏱ button. Tapping it runs an optional lead-in, then counts down and **completes the set automatically**.
  - Pause, +15, Done (logs the time actually held) and Cancel.
  - The countdown and alarm also show on the lock screen.
- **Other tools:** plate calculator, keep-screen-awake, and a "workout still running" bar on the other screens.
- **Finishing:** shows a summary with XP, PRs, streak and goals. Past workouts can be edited, which recomputes PRs and XP.

### Exercises

- **Library:** about 354 built-in exercises, covering a full gym library, an extensive calisthenics set (push, pull, legs, core, statics and skills), ATG / Knee Ability Zero and the Hybrid Calisthenics progressions. Custom exercises can be added.
- **Joint isometrics, balance, posture, neck and low back** (`src/data/joint-iso.js`, `posture.js`, `balance.js`, loaded after `exercise-meta.js`; they only append to `LIB`/`EX_META`): wrist, elbow and knee isometric holds (no-equipment hand/table/chair presses and gym versions), 34 balance moves, neck and posture work. How-to cues show on the About tab (`notes` on the built-in). Example-routine folders **Posture** (8: daily reset, desk break, gym A/B, home, low back support, neck, neck gym) and **Balance** (4: basics, moving, athletic, gym).
- **Search and filters:** filter by muscle group and by equipment.
- **Variation families** (`src/data/variations.js`): 20 one-word families (Squat, Deadlift, Bench press, Row, Pull-up, Curl…). Lists and the picker show "Squat · 33 variations"; tap it to open the variations grouped by equipment, each with a short note on what it's for (e.g. Wide Stance Squat: glute & adductor focus). Replacing an exercise in a workout or routine offers its own family first. Custom exercises can join a family ("Variation of", stored as optional `family`). Added 9 barbell variations (low-bar, wide-stance, heels-elevated, pin, Zercher, safety-bar squat; deficit deadlift; paused bench; Larsen press).
- **Exercise page:**
  - Tabs: History, Records (est. 1RM, max weight, best set volume, rep records, %1RM table), Charts and About.
  - Pictures: every exercise has at least two (test-enforced): the Everkinetic animation plus its 3 poses as stills (~300), Free Exercise DB photos (public domain, 90), or two pose drawings (start/finish or entry/hold). A gallery with a full-size viewer. "Add my picture" on every exercise: your own photos, stored in IndexedDB on the device (`exPics`, never in localStorage) and in the cloud db on the web, included in backups. See EXERCISE_PICTURES notes in the Claude project.
- **Form videos:**
  - Direct videos from Jeff Nippard (about 85 exercises) and Jeremy Ethier (about 35), with a YouTube channel search as the fallback for everything else.
  - "Pin my own video" for any exercise.
  - A ▶ button in each workout exercise header opens the same list.

### Routines

- Folders and a routine editor. The former example routines are now ordinary routines of your own (Dec 14, see below); routines with no folder show under "Unorganized". Combine routines into one from the menu or multi-select.
- **Daily routines:** listed in the Home Daily goals card with streaks, and phone reminders at a set time.
- **Daily Base** (Dec 10, moved Dec 11): a ~10-min flow for neck, posture, hips, core, low back, balance and wrists (Chin Tucks, Neck CARs, Wall Slides, 90/90 Hip Switch, Side Plank ×2 rounds, Bird Dog, single-leg RDL, wrist rocks ×2, upper trap and levator scapulae stretches). It lives on the **Mobility tab**: a saved flow (`mobilityRoutines/seed_daily-base-flow`) and a mobility daily goal that starts it (`dailyGoals/seed_daily-base-goal`, `mobility.flowId`), shown in the Daily card at the top of the Mobility tab and in Home's Daily goals. Seeding is in `seedRoutines()` (`core/migrate.js`, run from `runMigrate`): `daily-base-1` (Dec 10, added it as a daily routine) now adds nothing; `daily-base-flow-1` converts the user's routine `seed_daily-base` (edits included, via `routineToFlowSteps()`) or the definition into the flow, adds the goal with the routine's reminder time, then removes the routine. History is untouched. `profile.seeded` (optional array) lists seeds already done, so a deleted flow or goal never comes back; a flow/goal already named Daily Base, or a renamed routine, blocks that part; no goal if the user had deleted the routine.
- **Import from text:** smart alias matching, so pasted routines map to library exercises.
- Export a routine.
- **Patch files ("IronLog changes file"):** apply `upsertRoutine`, `deleteRoutine` and `addWorkout` with a preview first. "Copy context for Claude" helps Claude write these patches.

### Home dashboard (Phase 2)

- **Daily goals card** (replaced "Today's dailies"): today's training from the weekly plan (Start / Resume / Done / Rest day), your own daily goals (tick, count toward a target with a +step button, or log body weight), then the daily routines. Goals are stored in `dailyGoals/{id}`, each day's ticks in `dailyLog/{YYYY-MM-DD}`. Goals with a reminder time are sent to the phone with the routine reminders as `goal_<id>`.
- **Progress carousel:** swipeable charts (bodyweight trend with 7-day average, weekly rate and goal line; weekly tonnage; workouts per week; completion rate; any lift's est. 1RM / best reps / hold, or volume). Range chips 4W/12W/6M/1Y. Each chart has a Pin button: the pinned chart is always first, so Home opens on it. Chart list and pin are in `settings.home`.
- **Workout calendar:** week strip or month grid. Past days show what was logged (same data as History); today and later show the plan. Tap a day: a finished session's summary, or the planned routine with Start / Move to a free day / Skip.
- **Plan my week:** weekday → routine, or a rotation over chosen training days (the next routine only moves on when you finish one). Stored as the manual program in `programs/{id}`.

### Mobility (Phase 3)

- **Three time modes:** Express (3–5 min: 4–5 dynamic drills for today's prime movers, or desk decompression on a rest day), Standard (10–12 min: 4-min dynamic warm-up, then joint work on two areas) and Deep Recovery (20+ min: long holds from decompression through hips, upper body, ankles/wrists, ending with breathing).
- **Mobility tab** (bottom bar, second; Dec 11 — it was a Home button): a Daily card with today's mobility goals (Start), then pick the mode, what it's for (today's planned or running session, a rest day, or any routine), tweak the areas, Shuffle, Start or Save. 8 ready-made flows and your own saved flows, with an editor (seconds or reps, once or each side, reorder). The tab opens on the last mode picked there (`settings.mobility.screen`, default Standard; also in Settings → Mobility). A flow's seconds and sides travel with the workout exercises as an optional `step: { sec, sides }`, so the runner follows the saved flow (time box for rep drills, each side vs rounds) even for drills without mobility data.
- **Guided runner:** drill name, illustration, cue, side, a big countdown ring with a 5-s lead-in and side switch, Pause / +15 / Done / Skip, next-up. **Back** (under the controls, in the wait view and on "Flow complete") returns to the previous side or drill and un-logs it if it had been ticked off; it steps back as far as you like (`F.hist`, runner memory only, not stored).
- **Mobility alerts** (Settings → Mobility): drill-end sound, vibration pattern and 3-2-1 ticks of their own (`settings.mobility.sound/vibe/ticks`, default "Same as rest"), used by the lock-screen alarm at the end of each drill or side and on screen. Page-only; the current APK already supports it. Runs on its own; the phone's lock-screen alarm rings at the end of each drill and the next one starts when you open the app. The rest timer never fires during a flow.
- **Around lifting:** starting a routine asks "Warm up first?" (default) with the three modes built for that session; the warm-up drills go at the top of the workout, tagged Warm-up. A Mobility button on the workout screen adds a warm-up (or a cool-down once you've lifted). Finish can offer a cool-down (Settings → Mobility; off by default). Each routine can override this in its editor.
- **Saved flows instead of a mode:** a mobility daily goal can run one of your saved flows (or a ready-made one) in place of Express/Standard/Deep (`g.mobility.flowId`, optional). The "Warm up first?" and cool-down sheets list your saved flows under the three modes.
- **Logging:** a standalone flow is saved as a mobility session: `xp.mobility` + minutes, green on the calendars, never counts toward the weekly target, tonnage or sets-by-muscle. Ending early offers "Save what I did". A mobility daily goal ticks itself from the minutes logged.
- **Library:** 38 new drills under the Mobility body part (plus mobility data on 24 existing stretches and activation drills).

### Added 2026-12-14 (Noah's requests)

- **Countdown in the guided runner** (`settings.mobility.lead` = get-ready seconds before each drill, default 5, 0 = none; `.switchLead` = between sides, default 5; `.timer` = `'count'` | `'none'`). With **No timer** a drill's clock counts up from 0 with "aim 0:45" under it and only moves on when you tap Done (a hold logs the time actually held); no +15, and the phone's alarm isn't set. Controls: the timer button at the top of the runner (switching timer mode applies to the drill on screen at once; countdown lengths from the next drill) and Settings → Mobility → Countdown. `ui/sequence.js`: `flowOpenStep/flowSegPause/flowSegSetOpen`, `mobTimingHTML`. The hold timer and interval blocks are unchanged.
- **Edit the daily mobility flow:** a pencil on every mobility daily goal (Home and the Mobility tab's Daily card) opens its drills in the flow editor (`A.mobGoalEdit`). A goal that builds a mode gets its own saved flow on Save (`g.mobility.flowId`).
- **Edit Express / Standard / Deep and the ready-made flows:** the Mobility tab's preview has **Edit**: change, swap (new ⇄ button per drill), reorder, add or remove drills, then Start without saving, Save, or tick **Use as my Standard** (`settings.mobility.my = { standard: flowId }`, optional). With a pin the tab shows "My Standard" for that mode (link to build one from the session for this visit, or stop using it), and a mobility goal set to that mode runs it. Ready-made flows now edit **in place**: the edit is stored in `mobilityRoutines` under the preset's own id (which `mobFlowById` already preferred); **Restore the original** archives it. `mobSavedFlows()` leaves those out; `mobPresetsView()` is the ready-made list with your edits. Editor also has a time box for rep drills.
- **Example routines are gone:** seed `examples-own-1` (`core/migrate.js` `seedExamplesAsOwn`) turns every example routine that wasn't hidden or already copied into your own routine with no folder, keeping its id (so a week plan naming one still works), and lists every example id in `profile.hiddenEx` so a deleted one never comes back. Home has no Example section; routines without a folder show under **Unorganized**.
- **Combine:** routines (hold → Combine, or a routine's menu → Combine with…) make a new routine in the picked order: sets, rest, roles/targets, supersets (renumbered so neighbours never merge) and interval blocks come along; cap/fit, daily and reminders don't; option to remove the originals. Workouts (History: hold → Combine, or a workout's menu → Combine with…) become one workout from the first start to the last finish, keeping the earliest id, the summed XP and all sets; plan/completion/status are dropped; PRs are re-checked; mobility drills from a mobility session joined to lifting keep `role: 'mobility'`. Optional new field `combinedFrom` (ids). `domain/bulk.js` `combineRoutines`, `combineWorkouts`, `bulkJoin`; UI in `ui/combine.js`.
- Tests: `tests/combine.test.mjs` (6).

### Prescriptions & session time (Phase 4A)

- **Role and target per exercise** (routine editor): a role chip (Automatic, Main, Secondary, Accessory, Skill, Conditioning, Warm-up, Mobility) and a "Target & progression" sheet: scheme (linear, double progression, undulating H/M/L, RPE-based, calisthenics chain, timed holds, density), rep or hold range, target RPE/RIR, increment, priority 1–3 and lock. The workout shows "Target 6–10 reps @ RPE 8" under the exercise. Auto-regulation itself (changing loads from these) is Phase 5.
- **RPE or RIR** (Settings → Training): the effort column takes reps in reserve if you prefer; it's saved as RPE (RIR = 10 − RPE).
- **Session time:** every routine shows an estimate (sets × (work + rest), transitions, your own pace on that routine from its last 5 runs). Pick a cap (20–90 min) and the routine is fitted to it: shorter accessory rests, antagonist supersets, fewer accessory sets (never below 2), then dropping the lowest-priority accessories. Main lifts are never cut, secondary lifts never dropped, locked/priority-1 exercises untouched. The editor lists each change; your sets stay as written and the fit is applied when the workout starts. "Reset fit" turns it off. After two sessions that finish with 10 % of the cap to spare, the most recent change is given back. Home cards and the warm-up budget use the same estimate.
- **Cap meter:** a thin bar under the workout clock: minutes against the cap and the estimate; gold from 85 %, red past the cap.
- **Interval blocks:** in the routine editor, "New block" wraps exercises into a circuit, intervals, Tabata (8 × 20/10), EMOM or AMRAP. The workout shows the block with a Start button; the runner times every round (lead-in, work/rest ring, Pause / +15 / Done / Skip, next up, lock-screen alarm) and logs one set per exercise per round. EMOM never waits: a minute you don't tap is logged as missed and you can type the reps you got afterwards. AMRAP adds a round of sets each time you tap Round done. The summary lets you correct reps per round.
- **Changes files** can now set `role`, `rx`, `kind`, `capMin` and `blocks` (see PATCH_GUIDE); old files work as before.

### Undo and redo (added 2026-12-22)

- **Where:** a ↶ arrow in the top bar of every screen (hidden when there is nothing to undo) takes back the last change, step by step, up to 100 steps; ↷ repeats it. Whatever deletes, removes or replaces something also shows a toast with **Undo**. Ctrl+Z / Ctrl+Shift+Z on a computer. The workout summary has "Finished by mistake? Undo and keep going".
- **What it covers:** everything that is saved, including finish / cancel workout, delete, combine, changes files, import and erase. One tap is one step, however many documents it touches; typing in one box is one step.
- **How it works:** `save(coll, id)` calls `undoRecord()` (`src/core/undo.js`), which compares the document with the last recorded copy. **A new action needs no undo code as long as it changes `S` and calls `save()`.** Code that replaces data wholesale (erase, import) calls `undoScan()`; `undoName('…')` names a step. Never call `dbWrite` from a screen (a test checks this). Step names are worked out from the change in `src/domain/undo-text.js`; buttons and toasts are in `src/ui/undo.js`.
- **Editors:** the routine editor, flow editor and Plan my week have their own steps while open (`UNDO_DRAFTS`: drafts on `UI`), as does editing a past workout. Undo inside them doesn't reach further back than when they were opened. Saving folds those steps into one; leaving without saving can be undone, which reopens the editor with the edits.
- **Runners:** the mobility flow keeps its Back button; interval blocks now have one too (`A.ivBack`, `UI.iv.hist`) for a mistaken Done, Round done or Skip. Skipping a rest and cancelling a timed-set timer offer Undo in the toast.
- **Limits:** the history is in memory only, so it ends when the app closes or reloads (a page update reloads it). Not covered: the GitHub token, and view state such as filters or the month shown. No schema change.

### Session review and auto-regulation (Phase 5, added 2026-12-25)

- **Session review (5A).** At Finish the app compares the workout with its frozen plan: sets done, reps against the planned reps or rep range, weight against the planned weight. The summary and the workout's History page show a **Session review** card with a verdict (Above plan, On plan, Below plan, Well below plan) and one sentence per flag, for example "Bench Press (Barbell): 15 of 30 planned reps at 135 lbs". Sets that fell short are marked in History ("10 → 5"); History cards carry a flag pill.
- **Questions only about the flags.** When something was flagged, a sheet asks up to 3 questions, worst first ("What happened?" with Too heavy / Ran out of gas / Pain / Form broke down / Meant to / Logged it wrong, and so on). Pain asks where and how bad, out of time asks how long there was. A workout done as written asks nothing. Evidence in the log can settle a flag without a question (a set taken to failure, the time cap reached). Skipped questions stay answerable from History for 7 days. Daily routines ask at most one question; mobility flows never ask.
- **Settings → Training → Session review:** Ask when something's off (default) · Always ask (adds one effort question after a clean session) · Flags only.
- **Next time in the logger:** a note under the exercise says how it went last time ("Last time: 5, 5, 5 of 10 · too heavy").
- **Auto-regulation (5B).** For lifts that have a **Target & progression** (routine editor), the next session starts from what was done and what the review was told: up one step when on target, a bigger step when it was easy, the same again after a grind or a small miss, 5 % lighter after a big miss, 5 % then 10 % lighter after repeated stalls, held after a form or pain answer (pain also takes 10 % off and stays held until cleared), no penalty when time ran out or it was an off day. **Lifts without a target are never changed, and the routine itself is never edited.**
- **Next time card** (summary and workout page): every change with its reason and **Undo**; in "Ask first" mode each one waits for **Apply**. In the logger an **Auto** pill under the lift opens a sheet with the next prescription, the last decisions, "Clear the hold", "Start over from the routine" and "Lock it in this routine".
- **Time:** stopping for lack of time fits the routine to the time there was (Undo on the card). At 85 % of a routine's cap with sets left, a time check offers Superset what's left / Drop to 2 sets each / Keep going.
- **Deload and breaks:** two hard or off sessions in the last three, or three lifts missed in one session, propose a deload week (−10 % load, fewer accessory sets, progression paused); it is never applied without a yes. After more than 14 days away from a lift it starts 10 % lighter, after 28 days 20 %.
- **Settings → Training:** Auto-regulation On / Off · Changes Automatic / Ask first · Smallest jump (bar upper, bar lower, dumbbell, machine).
- **How it works:** `domain/evaluate.js` writes `workout.review`; `domain/review.js` picks the questions and turns the answers into `workout.checkin` (`src: 'review'`); `domain/autoreg.js` replays every finished workout that has a plan into `S.liftStates` (a cache, rebuilt by `arRebuildSave()` after finish, edit, delete, combine, import and every answer), records what it decided on `workout.autoreg`, and `arCompose()` applies the lift state when `newWorkoutFromTemplate` starts a workout. Rules and thresholds are tables: `EV_RULES` (evaluate), `AR_RULES` (rules.js); `progression.overrides` replaces single values. Schema: MASTER_PLAN §3.1 and §3.12. All new fields are optional; the page before it loads and saves the same storage (checked).

### Multi-select

- Press and hold a routine, workout, exercise, set, goal, measurement or saved flow to start selecting; tap more of the same kind; act on all of them from the bar at the bottom: delete, move routines to a folder, duplicate, superset or ungroup exercises, wrap them in an interval block, change set types, start a workout or a routine from library exercises. X or Escape ends it; right-click starts it on a computer. (`ui/select.js`, `domain/bulk.js`.)

### History and progress

- **History:** list view and a calendar view with monthly totals.
- **Progress tabs:**
  - Overview: workouts per week, volume per week, sets by muscle group over the last 30 days, Big 3 est.-1RM total, and a 26-week consistency heat-map.
  - Goals: 6 goal types, with deadlines.
  - Records.
  - Badges.
  - Body measurements: weight, body fat and 11 tape measurements.

### Incentives

- **XP:** earned per set, rep, minute, workout, PR, 1k volume, goal and weekly streak. The amounts are configurable.
- **Levels:** levels 1–99 with titles from Rookie to Legend.
- **Weekly streaks:** a workouts-per-week target, with a bonus that grows the longer the streak runs.
- **Achievements:** 42 badges.
- **Figurines:** about 3,000 collectible figurines across 20 collections, shared with the Study Quest Anki add-on. One drop per 250 XP, with rarity odds.

### Settings and data

- Profile, units (lbs/kg), theme and accent, rest, plates, XP rewards, sounds and alerts, and phone options.
- JSON backup export and import (import replaces all data).
- App updates panel (APK): token, "Check now", and status.

### Android-only features

- **Lock-screen banner:**
  - Shows the live workout timer, the current exercise and set, and what's next.
  - During rest it becomes a countdown with −15s / +15s / Skip; otherwise it shows a **Complete set** button.
- **Rest-over alarm:** rings with the screen off. It can ring through silent mode, ducks music, and uses vibration patterns.
- **Swipe-proof banner** (`pinBanner`): the banner is ongoing and can't be cleared with "Clear all". If it gets swiped away, it's posted again until the workout ends.
- **Reminders:** a "workout still running" nudge after 30 minutes with no sets, and daily routine reminders that survive a reboot.
- **Live page updates from the private GitHub repo:** checked at most every 30 minutes; the download is verified by size and SHA-256, switched in when the app goes to the background, and rolled back after 2 failed starts.

---

## 6. How to ship changes

### Page change (most features). No reinstall needed.

1. Edit files in `src/` (a new file must also be added to `src/manifest.json`).
2. `node tools/build.mjs` writes `www/index.html` and `dist/artifact.html` (the artifact body: the same page without the doctype/viewport/safe-area wrapper).
3. `node tools/test.mjs` (add `--baseline <previous www/index.html>` to compare old and new engines on the same data).
4. Republish `dist/artifact.html` to the artifact URL.
5. Run `node tools/stamp-version.mjs "what changed"`.
6. Commit and push in GitHub Desktop. Phones pick up the new page on their own.

### Android change (`android/**`, `package*.json`, `capacitor.config.json`, the workflow)

1. Commit and push.
2. GitHub Actions builds a signed APK and publishes the release `v1.3.<run>` with the asset `IronLog-1.3.<run>.apk`.
3. Obtainium offers the update. Data is kept, because the signing key is the same.

### Required GitHub secrets

- `IRONLOG_KEYSTORE_BASE64`
- `IRONLOG_KEYSTORE_PASSWORD`

The key is a PKCS12 file with alias `ironlog`. The values are in the private setup folder; never paste them anywhere else.

### Testing

`node tools/test.mjs` runs the DOM-free tests in `tests/` (migration, persistence, plan/completion, selectors, exercise meta, build, schedule, daily goals, chart trends, mobility, time fit, interval blocks, undo, session review: `evaluate` and `review`, auto-regulation: `autoreg`; `tests/helpers.mjs` has `REVIEW_KIT` for building a routine and logging a session in one line). Put a real exported backup in `tests/fixtures/private/` to run the migration tests on real data. For the UI, the test setup is Playwright with a mocked `window.Capacitor`. It uses `nativePromise` to record payloads and `addListener` to simulate banner taps. The Android Java is checked by compiling it against stubs, because the cloud workspace can't reach Google or Maven to build an APK. Real APK builds only happen in GitHub Actions.

---

## 7. Status and open items

- **Plan test flake:** `plan.test.mjs` "kind: mobility sessions stay out of the weekly count…" fails when run in the first ~2.5 hours of the week (its sample workouts are dated 1–2.5 h ago and land in last week). Not a code bug.
- **Web artifact behind GitHub (2026-12-10, still held 2026-12-14):** commit `ab60b2a` (joint isometrics, balance, posture/neck/low-back routines) is pushed and the phone page updates itself, but the artifact was not republished: the live artifact was larger than any GitHub build, so it may hold unshipped work from another session. Republish `dist/artifact.html` once that work is merged.
- **Waiting to ship:**
  - The timed-set timer and the swipe-proof banner are written to the repo; they need **Commit → Push**.
  - The banner change needs the new APK build. Its behavior on a real phone hasn't been tested yet.
- **Never tested on a real phone:** the lock-screen banner, the live updater and the Obtainium flow have been built and tested with mocks only. Report anything odd.
- **Lock-screen button label:** during a timed set, the native **"Skip rest"** button acts as **Done**. Its label can only be changed in an APK update.
- **Workflow warning:** GitHub warns that `actions/checkout@v4`, `actions/setup-java@v4` and `actions/setup-node@v4` target Node 20, which is deprecated. They still work; move them to v5 on the next workflow edit.
- **Planning doc:** `MASTER_PLAN.md`. Phases 1–3, 4A and 5 are built (build notes are under each phase's checklist); Phase 4B (goal audit wizard + program generator) is next.
- **Phase 5 built (2026-12-25):** session review (5A, commit `9ef6476`) and auto-regulation (5B, commit `498b60b`) are on `main`; see "Session review and auto-regulation" in section 5 and the build notes in `MASTER_PLAN.md` Phase 5. The plan's open decisions D4–D7 were built with their defaults (changes apply automatically with Undo; daily routines ask at most one question; at most 3 questions per workout). Not built: a calibration first session for a lift with no history. Not tried on a real phone or on Noah's real history yet: the first Finish after the update replays every past workout that has a plan, so lifts that already have a target may start their next session changed (shown with the Auto pill and on the Next time card).
- **The 2026-12-09 auto-regulation build is recovered:** the web artifact held an engine that was never in the repo (the "unshipped work" below). Its rules and engine are now in `src/domain/rules.js` and `src/domain/autoreg.js`. Its tap check-in screen was deliberately left behind (replaced by the session review). The artifact itself is still not republished.
- **Estimator check on real data:** MASTER_PLAN asks for the time estimate to land within ±15 % of 5 real sessions. Only synthetic data was available (the web database has 2 workouts; the phone's data isn't in the repo). Export a backup from the phone, drop it in `tests/fixtures/private/` and run `node tools/test.mjs`: the timefit test prints each session's estimate vs actual.
- **Interval blocks on a locked phone:** the alarm rings at the end of the current segment only; segments that pass while locked are logged when IronLog is opened (EMOM rounds not tapped count as missed). Ringing every segment would need an APK change.
- **Mobility on a locked phone:** a flow doesn't move to the next drill while the phone is locked; the alarm rings at the end of the current drill and the next starts when IronLog is opened. Auto-advancing while locked would need an APK change. During a flow, the banner's "Skip rest" button acts as Done.
- **Goal reminders on off days:** the phone repeats reminders daily; a weekday-only goal can ring on an off day if IronLog wasn't opened that day. Fixing that needs an APK change.
- **Domain gaps against the project brief:** not yet built:
  - Goal audit and program generator (Phase 4B).

  Done since: completion rate (Phase 1B), time caps and fit, RIR input, EMOM/Tabata/circuits/AMRAP (Phase 4A), session review and auto-regulated progression (Phase 5).

  These are good candidates for the first `MASTER_PLAN.md` phases. Add new fields as optional (section 3.8) so existing logs keep loading.
