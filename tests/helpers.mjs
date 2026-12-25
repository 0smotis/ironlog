// Shared helpers for the Node tests (see tools/test.mjs).

// Totals that a migration must not change, computed inside a test context.
export const TOTALS = `(() => {
  const ws = workoutsSorted(); let prs = 0, sets = 0, wrVolume = 0, volume = 0;
  ws.forEach(w => { const st = workoutStats(w); prs += st.prs; sets += st.sets; volume += st.volume;
    w.exercises.forEach(x => { const ex = exById(x.exId); if (ex.type === 'wr') x.sets.forEach(s => { if (s.done) wrVolume += (+s.weight || 0) * (+s.reps || 0); }); }); });
  const st = streakInfo();
  return { workouts: ws.length, xp: totalXP(), prs, sets, streakCurrent: st.current, streakBest: st.best, thisWeek: st.thisWeek, wrVolume: Math.round(wrVolume), volume: Math.round(volume) };
})()`;

// Loads a backup ({ data } or a bare state) into a context the way local storage loading does: mergeState, nothing else.
export function loadBackup(ctx, backup) { ctx.load('__bk', backup.data || backup); ctx.run('mergeState(__bk)'); }

// A routine-shaped object with n working sets per exercise (plus one warm-up on the first).
export function routine(id, exIds, n = 3) {
  return { id, name: 'R ' + id, folder: '', createdAt: 1, updatedAt: 1, exercises: exIds.map((exId, i) => ({ exId, notes: '', restSec: 90, ss: 0, sets: [...(i === 0 ? [{ type: 'W', weight: 45, reps: 10 }] : []), ...Array.from({ length: n }, () => ({ type: 'N', weight: 100, reps: 8 }))] })) };
}

export const strip = v => JSON.parse(JSON.stringify(v));

// Session review tests (evaluate, review, autoreg): helpers that run inside a test context.
//   mkRoutine(id, spec, extra)   spec: [{ ex, sets: [[weight, reps, type?]…], role?, rx?, rest?, ss? }]
//   runW(id, logs, opts)         starts the routine, logs it and finishes it the way A.finish does.
//       logs[i]: undefined or 'ok' = that exercise done exactly as planned · null = not touched ·
//                [[weight, reps, rpe?, type?] | null per planned set] (null = that set not done)
//       opts: { start, gap (seconds between ticks, default 150), end, mut(w) before finishing, keep: false = not stored }
export const REVIEW_KIT = `
var T0 = Date.now() - 2 * 3600e3;
function mkRoutine(id, spec, extra) {
  const t = { id, name: 'R ' + id, folder: '', createdAt: 1, updatedAt: 1, exercises: spec.map(s => { const x = { exId: s.ex, notes: '', restSec: s.rest ?? 90, ss: s.ss || 0, sets: s.sets.map(a => ({ type: a[2] || 'N', weight: a[0], reps: a[1] })) }; if (s.role) x.role = s.role; if (s.rx) x.rx = s.rx; return x; }) };
  Object.assign(t, extra || {}); S.templates[id] = t; ensureSlots(t.exercises); return t;
}
function runW(id, logs, o) {
  o = o || {}; const w = newWorkoutFromTemplate(typeof id === 'string' ? S.templates[id] : id); w.start = o.start ?? T0; let t = w.start;
  w.exercises.forEach((x, i) => { const L = logs ? logs[i] : undefined; x.sets.forEach((s, j) => {
    const l = L === undefined || L === 'ok' ? [s.weight, s.reps] : L === null ? null : L[j]; if (!l) return;
    s.weight = l[0]; s.reps = l[1]; if (l[2] != null) s.rpe = l[2]; if (l[3]) s.type = l[3];
    s.done = true; t += (o.gap ?? 150) * 1000; s.doneAt = t; }); });
  if (o.mut) o.mut(w);
  dropUndone(w); w.end = o.end ?? Math.max(t, w.start + 1000); finishPlanFields(w);
  if (o.keep !== false) { S.workouts[w.id] = w; derivedReset(); }
  return w;
}
function fOf(w, code, i) { const id = i == null ? null : w.plan.exercises[i].slotId; return (w.review.findings || []).find(f => f.code === code && (id == null ? true : f.slotId === id)) || null; }
function codes(w) { return w.review.findings.map(f => f.code).sort(); }
`;
