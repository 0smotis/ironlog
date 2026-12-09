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
