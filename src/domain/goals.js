/* ---------- goals ---------- */
const GOAL_TYPES = { e1rm: 'Exercise est. 1RM', weightReps: 'Exercise weight × reps', weekly: 'Workouts this week', workouts: 'Total workouts', volume: 'Lifetime volume', bodyweight: 'Body weight' };
function goalProgress(g) {
  let cur = 0, target = g.target, label = '';
  if (g.type === 'e1rm') { cur = recordsFor(g.exId).max1rm; label = `${fmtW(cur)} / ${fmtW(target)}`; }
  else if (g.type === 'weightReps') { const rec = recordsFor(g.exId); let best = 0; Object.entries(rec.reps).forEach(([r, w]) => { if (+r >= g.reps) best = Math.max(best, w); }); cur = best; label = `${fmtW(cur)} × ${g.reps} / ${fmtW(target)} × ${g.reps}`; }
  else if (g.type === 'weekly') { cur = streakInfo().thisWeek; label = `${cur} / ${target} this week`; }
  else if (g.type === 'workouts') { cur = workoutsSorted().length; label = `${cur} / ${target} workouts`; }
  else if (g.type === 'volume') { cur = lifetimeStats().volume; label = `${fmtVol(cur)} / ${fmtVol(target)} ${unit()}`; }
  else if (g.type === 'bodyweight') { const bw = bodyWeight(); const start = g.start ?? bw; cur = bw; const dist = Math.abs(target - start) || 1; const done = clamp((start > target ? start - bw : bw - start) / dist, 0, 1); label = `${fmtW(bw)} → ${fmtW(target)}`; return { pct: done, label, cur, reached: start > target ? bw <= target : bw >= target }; }
  const pct = target ? clamp(cur / target, 0, 1) : 0;
  return { pct, label, cur, reached: cur >= target && target > 0 };
}
function checkGoals() {
  const done = [];
  Object.values(S.goals).forEach(g => { if (!g.done && goalProgress(g).reached) { g.done = true; g.doneAt = Date.now(); save('goals', g.id); done.push(g); } });
  return done;
}
function goalTitle(g) { if (g.type === 'e1rm') return `${exById(g.exId).name} 1RM ${fmtW(g.target)}`; if (g.type === 'weightReps') return `${exById(g.exId).name} ${fmtW(g.target)} × ${g.reps}`; if (g.type === 'weekly') return `${g.target} workouts per week`; if (g.type === 'workouts') return `${g.target} total workouts`; if (g.type === 'volume') return `${fmtVol(g.target)} ${unit()} lifetime volume`; if (g.type === 'bodyweight') return `Body weight ${fmtW(g.target)}`; return 'Goal'; }

