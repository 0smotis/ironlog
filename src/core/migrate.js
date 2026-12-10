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

// One-time additions of ready-made routines as the user's own (profile.seeded lists the ones already offered, so a
// routine the user deletes or renames is never added back). Skipped when a routine with the same name exists.
const SEEDS = [['daily-base-1', () => dailyBaseRoutine()]];
function seedRoutines(state = S) {
  const changed = [];
  if (!state.profile || typeof state.profile !== 'object') return changed;
  const done = Array.isArray(state.profile.seeded) ? state.profile.seeded : [];
  SEEDS.forEach(([key, make]) => {
    if (done.includes(key)) return;
    const t = make(), name = t.name.toLowerCase();
    state.templates = state.templates || {};
    if (!state.templates[t.id] && !Object.values(state.templates).some(x => x && (x.name || '').trim().toLowerCase() === name)) {
      state.templates[t.id] = t; changed.push(['templates', t.id]);
    }
    done.push(key); state.profile.seeded = done; if (!changed.some(c => c[0] === 'profile')) changed.push(['profile', 'main']);
  });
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
