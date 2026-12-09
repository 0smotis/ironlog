/* ---------- workout stats ---------- */
function workoutStats(w) {
  let volume = 0, sets = 0, prs = 0, reps = 0;
  // mobility drills done as warm-up / cool-down (role prep / mobility) add no volume (MASTER_PLAN §4.3)
  w.exercises.forEach(x => { const ex = exById(x.exId), mob = isMobRole(x); x.sets.forEach(s => { if (s.done) { sets++; reps += +s.reps || 0; if (!mob) volume += setVolume(s, ex, w.start); if (s.pr && s.pr.length) prs++; } }); });
  return { volume, sets, prs, reps, duration: ((w.end || Date.now()) - w.start) / 1000 };
}
// Mobility earns xp.mobility once (a mobility session, or warm-up / cool-down drills inside a lifting session) plus
// minutes; the drills themselves earn no per-set or per-rep XP. Workouts without mobility are scored exactly as before.
function xpFor(w) {
  const st = workoutStats(w), X = S.settings.xp, mobX = X.mobility ?? 15;
  const minCount = clamp(Math.round(((w.end || Date.now()) - w.start) / 60000), 0, 180);
  if (workoutKind(w) === 'mobility') {
    const p = { workout: mobX, sets: 0, prs: 0, volume: 0, reps: 0, mobility: 0, minutes: minCount * (X.minute ?? 2), repCount: 0, minCount, setCount: 0 };
    return { ...p, base: p.workout + p.minutes };
  }
  let repCount = 0, setCount = 0, mobDone = false;
  w.exercises.forEach(x => { const ex = exById(x.exId), mob = isMobRole(x); x.sets.forEach(s => { if (!s.done) return; if (mob) { mobDone = true; return; } setCount++; const v = Math.max(0, +s.reps || 0); if (ex.type === 'dur') repCount += Math.floor(v / 5); else if (ex.type !== 'dd') repCount += v; }); });
  const p = { workout: X.workout, sets: setCount * X.set, prs: st.prs * X.pr, volume: Math.floor(st.volume / 1000) * X.volumePer1k, reps: repCount * (X.rep ?? 1), mobility: mobDone ? mobX : 0, minutes: minCount * (X.minute ?? 2), repCount, minCount, setCount };
  return { ...p, base: p.workout + p.sets + p.prs + p.volume + p.reps + p.mobility + p.minutes };
}
function totalXP() { let t = 0; workoutsSorted().forEach(w => t += w.xp || 0); Object.values(S.goals).forEach(g => { if (g.done) t += S.settings.xp.goal; }); return t; }
const LEVEL_TITLES = ['Rookie', 'Regular', 'Grinder', 'Iron Apprentice', 'Plate Pusher', 'Bar Bender', 'Iron Veteran', 'Powerhouse', 'Titan', 'Legend'];
function xpForLevel(L) { return Math.round(200 * Math.pow(L - 1, 1.55)); }
function levelInfo(xp) { let L = 1; while (xpForLevel(L + 1) <= xp && L < 99) L++; const cur = xpForLevel(L), next = xpForLevel(L + 1); return { level: L, cur, next, pct: clamp((xp - cur) / (next - cur), 0, 1), title: LEVEL_TITLES[Math.min(LEVEL_TITLES.length - 1, Math.floor((L - 1) / 3))], xp }; }

// workouts per week toward the weekly target: daily routines and mobility sessions don't count
function weekMap() { const c = derivedCache(); if (!c.weekMap) { const m = {}; derivedSorted().forEach(w => { if (w.daily || !countsAsTraining(w)) return; const k = startOfWeek(w.start); m[k] = (m[k] || 0) + 1; }); c.weekMap = m; } return { ...c.weekMap }; }
function streakInfo() {
  const target = Math.max(1, Math.round(+S.settings.weeklyTarget) || 4), m = weekMap(); const thisWeek = startOfWeek(Date.now());
  const prevWeek = t => startOfWeek(t - 1); // step back one calendar week; safe across daylight-saving changes
  let cur = 0; const thisCount = m[thisWeek] || 0; if (thisCount >= target) cur = 1;
  let wk = prevWeek(thisWeek), guard = 0;
  while ((m[wk] || 0) >= target && guard++ < 1000) { cur++; wk = prevWeek(wk); }
  const weeks = Object.keys(m).map(Number).sort((a, b) => a - b); let best = 0, run = 0, prev = null;
  weeks.forEach(k => { if ((m[k] || 0) >= target) { run = (prev !== null && prevWeek(k) === prev) ? run + 1 : 1; best = Math.max(best, run); } else run = 0; prev = k; });
  best = Math.max(best, cur);
  return { current: cur, best, thisWeek: thisCount, target, alive: thisCount >= target || (m[prevWeek(thisWeek)] || 0) >= target };
}


/* ---- trend series for the Home charts (MASTER_PLAN §3.9 ChartId) ---- */
const RANGE_WEEKS = { '4w': 4, '12w': 12, '6m': 26, '1y': 52 };
// Week starts (ms), oldest first, ending with the current week. Steps back one calendar week at a time (DST-safe).
function weekStarts(range, now = Date.now()) { const n = RANGE_WEEKS[range] || 12, out = [startOfWeek(now)]; while (out.length < n) out.unshift(startOfWeek(out[0] - 1)); return out; }
// metric: 'tonnage' (lbs of training volume) · 'frequency' (sessions toward the weekly target) · 'completion' (mean % of planned sets done)
function weeklySeries(metric, range, now = Date.now()) {
  const weeks = weekStarts(range, now);
  if (metric === 'frequency') { const m = weekMap(); return weeks.map(x => ({ x, y: m[x] || 0 })); }
  if (metric === 'completion') {
    const acc = {}; derivedSorted().forEach(w => { if (w.completion == null || !countsAsTraining(w)) return; const k = startOfWeek(w.start); (acc[k] = acc[k] || []).push(+w.completion); });
    return weeks.map(x => ({ x, y: acc[x] ? Math.round(acc[x].reduce((a, b) => a + b, 0) / acc[x].length * 100) : 0, n: acc[x] ? acc[x].length : 0 }));
  }
  const b = weekBuckets(); return weeks.map(x => ({ x, y: Math.round((b[x] && b[x].volume) || 0) }));
}
// What a lift's trend measures, by exercise type: est. 1RM when a load is logged (weight, weighted or assisted bodyweight),
// best reps for plain bodyweight moves (their "1RM" would only track body weight), else longest hold / distance.
function liftMetric(ex) { return ['wr', 'bww', 'abw'].includes(ex.type) ? 'e1rm' : ex.type === 'dur' ? 'hold' : ex.type === 'dd' ? 'distance' : 'reps'; }
// One point per session of a lift since `from`, oldest first: { x: workout start, best (metric above, lbs/sec/reps/mi), vol (lbs) }
function liftTrend(exId, from = 0) {
  const ex = exById(exId), metric = liftMetric(ex), out = [];
  exHistory(exId).forEach(h => {
    const w = h.workout; if (w.start < from) return;
    let best = 0, vol = 0;
    h.sets.forEach(s => {
      vol += setVolume(s, ex, w.start);
      if (s.type === 'W') return;
      const r = +s.reps || 0;
      const v = metric === 'e1rm' ? e1rm(effWeight(s, ex, w.start), r) : metric === 'distance' ? (+s.weight || 0) : r;
      if (v > best) best = v;
    });
    const prev = out[out.length - 1];
    if (prev && dateKey(prev.x) === dateKey(w.start)) { prev.best = Math.max(prev.best, best); prev.vol += vol; } // two sessions one day → one point
    else out.push({ x: w.start, best: Math.round(best * 10) / 10, vol: Math.round(vol) });
  });
  return out.reverse().filter(p => p.best > 0 || p.vol > 0);
}
