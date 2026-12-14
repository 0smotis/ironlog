/* ---------- schema migration (MASTER_PLAN §3.11) ---------- */
// migrate() runs after every load or import (local storage, cloud, backup file, changes file). It only adds:
// no v1 field is renamed, retyped or removed, and nothing inside S.workouts is rewritten. Running it twice
// changes nothing the second time. It works in memory and returns the documents it changed; the caller saves them.
const SCHEMA_VERSION = 2;

// Lifts to show as e1RM slides on Home by default: the three with the most completed working sets.
function topLiftIds(state, n = 3) {
  const count = {};
  Object.values(state.workouts || {}).forEach(w => {
    if (!w || !w.end) return;
    (w.exercises || []).forEach(x => {
      const ex = state.exercises && state.exercises[x.exId] || LIB[x.exId];
      if (!ex || !['wr', 'bww', 'bw', 'abw'].includes(ex.type)) return;
      count[x.exId] = (count[x.exId] || 0) + (x.sets || []).filter(s => s.done && s.type !== 'W').length;
    });
  });
  return Object.keys(count).filter(id => count[id] > 0).sort((a, b) => count[b] - count[a] || a.localeCompare(b)).slice(0, n);
}

function migrate(state = S) {
  const changed = [], mark = (c, id) => { if (!changed.some(x => x[0] === c && x[1] === id)) changed.push([c, id]); };
  if (!state.profile || typeof state.profile !== 'object') state.profile = { achievements: {}, folders: [] };
  // M1: version check
  const from = +state.profile.schemaVersion || 1;
  if (from >= SCHEMA_VERSION) return { from, to: from, changed };
  // M2: every exercise in every saved routine, and in a workout in progress, gets a slotId
  Object.values(state.templates || {}).forEach(t => { if (t && ensureSlots(t.exercises)) mark('templates', t.id); });
  if (state.active && ensureSlots(state.active.exercises)) mark('active', 'main');
  // M3: v2 collections and nested settings defaults
  EXT_MAPS.forEach(k => { if (!state[k] || typeof state[k] !== 'object' || Array.isArray(state[k])) state[k] = {}; });
  if (state.audit === undefined) state.audit = null;
  state.progression = { ...defaultProgression(), ...(state.progression || {}) };
  mark('progression', 'main');
  state.settings = mergeSettings(state.settings);
  if (state.settings.home.slides.join() === DEFAULT_SETTINGS.home.slides.join()) state.settings.home.slides = ['bw', 'tonnage', ...topLiftIds(state).map(id => 'e1rm:' + id), 'frequency'];
  mark('settings', 'main');
  // M4: done
  state.profile.schemaVersion = SCHEMA_VERSION;
  mark('profile', 'main');
  return { from, to: SCHEMA_VERSION, changed };
}

// One-time additions as the user's own (profile.seeded lists the ones already done, so something the user deletes or
// renames is never added back). Each seed returns the [collection, id] documents it changed.
//   daily-base-1       (Dec 10) added Daily Base as a daily routine. No longer adds anything: daily-base-flow-1 does
//                      the job on the Mobility tab. Kept as a key so an older page never adds the routine again.
//   daily-base-flow-1  (Dec 11) moves Daily Base to the Mobility tab: a saved flow (from the user's routine if it is
//                      still there, edits included, else the definition) and a mobility daily goal that starts it,
//                      with the routine's reminder time; then removes the seeded routine. Workout history is untouched.
//                      Skipped parts: a flow or goal already named Daily Base, or a routine the user renamed;
//                      no goal when the user had deleted the routine.
//   examples-own-1     (Dec 14) the example routines become the user's own routines with no folder (shown under
//                      "Unorganized" on Home), keeping their ids so a weekly plan that named one still finds it.
//                      Examples already copied or hidden are left alone; every example id goes into
//                      profile.hiddenEx, so a converted routine the user later deletes doesn't come back as an example.
const SEEDS = [['daily-base-1', () => []], ['daily-base-flow-1', (state, was) => seedDailyBaseFlow(state, !was.includes('daily-base-1'))],
  ['examples-own-1', state => seedExamplesAsOwn(state)]];
function seedRoutines(state = S) {
  const changed = [];
  if (!state.profile || typeof state.profile !== 'object') return changed;
  const done = Array.isArray(state.profile.seeded) ? state.profile.seeded : [], was = done.slice();
  SEEDS.forEach(([key, run]) => {
    if (done.includes(key)) return;
    run(state, was).forEach(c => { if (!changed.some(x => x[0] === c[0] && x[1] === c[1])) changed.push(c); });
    done.push(key); state.profile.seeded = done; if (!changed.some(c => c[0] === 'profile')) changed.push(['profile', 'main']);
  });
  return changed;
}
// fresh: Daily Base was never offered as a routine (a new install). The daily goal is added for a new install or in
// place of the user's routine, not when they had deleted that routine.
function seedDailyBaseFlow(state, fresh) {
  const changed = [], named = (o, n) => Object.values(o || {}).some(x => x && !x.archived && (x.name || x.title || '').trim().toLowerCase() === n);
  state.templates = state.templates || {}; state.mobilityRoutines = state.mobilityRoutines || {}; state.dailyGoals = state.dailyGoals || {};
  const t = state.templates[DAILY_BASE_ID], mine = t && (t.name || '').trim().toLowerCase() === 'daily base' ? t : null;
  let flowId = state.mobilityRoutines[DAILY_BASE_FLOW_ID] ? DAILY_BASE_FLOW_ID : null;
  if (!flowId && !named(state.mobilityRoutines, 'daily base')) {
    const steps = routineToFlowSteps(mine || dailyBaseRoutine()), est = flowEstSec(steps), now = Date.now();
    // same shape saveMobFlow stores
    state.mobilityRoutines[DAILY_BASE_FLOW_ID] = { id: DAILY_BASE_FLOW_ID, createdAt: now, name: 'Daily Base', mode: mobModeFor(est), context: 'standalone',
      targets: ['neck', 'tspine', 'shoulders', 'hips', 'glutes', 'lumbar', 'hamstrings', 'wrists'], steps, estSec: est, updatedAt: now };
    flowId = DAILY_BASE_FLOW_ID; changed.push(['mobilityRoutines', flowId]);
  }
  if (flowId && (mine || fresh) && !state.dailyGoals[DAILY_BASE_GOAL_ID] && !named(state.dailyGoals, 'daily base')) {
    const est = (state.mobilityRoutines[flowId] || {}).estSec || 600, now = Date.now();
    const order = Object.values(state.dailyGoals).reduce((m, x) => Math.max(m, ((x && x.order) ?? 0) + 1), 0);
    state.dailyGoals[DAILY_BASE_GOAL_ID] = { id: DAILY_BASE_GOAL_ID, title: 'Daily Base', kind: 'mobility', createdAt: now, updatedAt: now, order, days: null,
      mobility: { mode: (state.mobilityRoutines[flowId] || {}).mode || 'standard', minMin: Math.max(5, Math.floor(est * 0.75 / 60)), flowId } };
    const at = mine && (mine.remindAt || mine.dailyTime); if (/^\d{2}:\d{2}$/.test(at || '')) state.dailyGoals[DAILY_BASE_GOAL_ID].remindAt = at;
    changed.push(['dailyGoals', DAILY_BASE_GOAL_ID]);
  }
  if (mine && flowId) { delete state.templates[DAILY_BASE_ID]; changed.push(['templates', DAILY_BASE_ID]); }
  return changed;
}

function seedExamplesAsOwn(state, now = Date.now()) {
  const changed = []; state.templates = state.templates || {};
  const hidden = Array.isArray(state.profile.hiddenEx) ? state.profile.hiddenEx.slice() : [];
  exampleTemplates().forEach(t => {
    if (!state.templates[t.id] && !hidden.includes(t.id)) {
      const c = JSON.parse(JSON.stringify(t)); delete c.example; c.folder = ''; c.createdAt = c.updatedAt = now;
      c.exercises.forEach(x => { if (x.ss == null) x.ss = 0; }); ensureSlots(c.exercises);
      state.templates[c.id] = c; changed.push(['templates', c.id]);
    }
    if (!hidden.includes(t.id)) hidden.push(t.id);
  });
  if (hidden.length !== (state.profile.hiddenEx || []).length) { state.profile.hiddenEx = hidden; changed.push(['profile', 'main']); }
  return changed;
}

// Keep a raw copy of the v1 data once per device, before the first migration touches it.
function preV2Copy() {
  try {
    if (localStorage.getItem(LS_PRE_V2_KEY) != null) return 'exists';
    const raw = localStorage.getItem(LS_KEY); if (raw == null) return 'none';
    localStorage.setItem(LS_PRE_V2_KEY, raw); return 'copied';
  } catch (e) { return 'full'; }
}

// source: 'local' | 'cloud' | 'import' | 'patch'
function runMigrate(source) {
  const before = +(S.profile && S.profile.schemaVersion) || 1;
  if (source === 'local' && before < SCHEMA_VERSION && preV2Copy() === 'full' && typeof toast === 'function')
    setTimeout(() => toast('Storage is almost full: export a backup in Settings → Data', 7000), 1500);
  const r = migrate(S);
  seedRoutines(S).forEach(c => { if (!r.changed.some(x => x[0] === c[0] && x[1] === c[1])) r.changed.push(c); });
  r.changed.forEach(([c, id]) => save(c, id, { keepStamp: true }));
  return r;
}
