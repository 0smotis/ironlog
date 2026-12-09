/* ---------- derived data: memoised selectors over S ---------- */
// History-wide values (sorted workouts, per-exercise history, records, week and day maps) are computed once and
// reused until something they depend on changes. save() of a collection in DERIVED_COLLS and mergeState() clear
// the cache. As a second guard the cache is also dropped when S.workouts or the measurement list is replaced or
// gains/loses an entry, so code that adds a workout and reads stats before calling save() (A.finish) stays correct.
const DERIVED_COLLS = ['workouts', 'exercises', 'measurements', 'settings'];
const DERIVED = { rev: 0, key: '', ws: null, me: null, c: {} };
function derivedReset() { DERIVED.rev++; }
function derivedCache() {
  const ws = S.workouts, me = S.measurements && S.measurements.entries;
  let n = 0; for (const k in ws) n++;
  const key = DERIVED.rev + '|' + n + '|' + (me ? me.length : 0);
  if (key !== DERIVED.key || ws !== DERIVED.ws || me !== DERIVED.me) { DERIVED.key = key; DERIVED.ws = ws; DERIVED.me = me; DERIVED.c = {}; }
  return DERIVED.c;
}
// Finished workouts, newest first. derivedSorted() is the shared array (read-only); workoutsSorted() hands out a copy.
function derivedSorted() { const c = derivedCache(); if (!c.ws) c.ws = Object.values(S.workouts).filter(w => w.end).sort((a, b) => b.start - a.start); return c.ws; }
function workoutsSorted() { return derivedSorted().slice(); }
// exId → [{ workout, ex, sets(done only) }], newest first
function derivedByEx() {
  const c = derivedCache(); if (c.byEx) return c.byEx;
  const m = new Map();
  derivedSorted().forEach(w => (w.exercises || []).forEach(x => { let a = m.get(x.exId); if (!a) m.set(x.exId, a = []); a.push({ workout: w, ex: x, sets: x.sets.filter(s => s.done) }); }));
  return (c.byEx = m);
}
function exHistory(exId, before = Infinity, excludeId = null) {
  const all = derivedByEx().get(exId) || [];
  return all.filter(h => !(h.workout.start >= before || h.workout.id === excludeId));
}
// Callers advance the returned records as sets complete, so each call gets its own copy.
function recordsFor(exId, before = Infinity, excludeId = null) {
  const c = derivedCache(), m = c.rec || (c.rec = new Map()), k = exId + '|' + before + '|' + excludeId;
  let rec = m.get(k);
  if (!rec) {
    rec = emptyRecords(); const ex = exById(exId);
    exHistory(exId, before, excludeId).forEach(h => h.sets.forEach(s => foldRecord(rec, s, ex, h.workout.start)));
    m.set(k, rec);
  }
  return { ...rec, reps: { ...rec.reps } };
}
// 'YYYY-MM-DD' → finished workouts that started that day (newest first). Shared by History and, from Phase 2, the Home calendar.
function dayMap() {
  const c = derivedCache(); if (c.dayMap) return c.dayMap;
  const m = {}; derivedSorted().forEach(w => { const k = dateKey(w.start); (m[k] = m[k] || []).push(w); });
  return (c.dayMap = m);
}
// week start (ms) → { workouts, training, volume, sets } over finished workouts. training/volume/sets leave out mobility sessions.
function weekBuckets() {
  const c = derivedCache(); if (c.weeks) return c.weeks;
  const m = {};
  derivedSorted().forEach(w => {
    const k = startOfWeek(w.start), b = m[k] || (m[k] = { workouts: 0, training: 0, volume: 0, sets: 0 });
    b.workouts++;
    if (!countsAsTraining(w)) return;
    const st = workoutStats(w); b.training++; b.volume += st.volume; b.sets += st.sets;
  });
  return (c.weeks = m);
}
