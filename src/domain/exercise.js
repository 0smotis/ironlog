/* ---------- exercise helpers ---------- */
function exById(id) { return S.exercises[id] || LIB[id] || { id, name: 'Unknown exercise', bodyPart: 'Other', category: 'Other', type: 'wr' }; }
function allExercises() { return Object.values(LIB).concat(Object.values(S.exercises)).sort((a, b) => a.name.localeCompare(b.name)); }
function bodyWeight() { const w = S.measurements.entries.filter(e => e.type === 'weight').sort((a, b) => b.date - a.date)[0]; return w ? w.value : S.settings.bodyWeight; }
function e1rm(w, r) { if (!r || r < 1 || !w) return 0; if (r === 1) return w; return w * (1 + r / 30); }
// at = when the set was done (the workout's start). Bodyweight lifts use the bodyweight logged at that time;
// leaving it out means "now" (latest log), which is how v1 counted every bodyweight set.
function effWeight(set, ex, at) { const t = ex.type; if (t === 'wr') return +set.weight || 0; if (t === 'bw') return bodyWeightAt(at); if (t === 'bww') return bodyWeightAt(at) + (+set.weight || 0); if (t === 'abw') return bodyWeightAt(at) - (+set.weight || 0); return 0; }
function setVolume(set, ex, at) { if (!set.done) return 0; if (!['wr', 'bw', 'bww', 'abw'].includes(ex.type)) return 0; return effWeight(set, ex, at) * (+set.reps || 0); }
function countsForPR(set, ex) { return set.done && set.type !== 'W' && ['wr', 'bw', 'bww', 'abw', 'reps', 'dur'].includes(ex.type); }
// workoutsSorted, exHistory and recordsFor are memoised in core/derived.js
function emptyRecords() { return { maxW: 0, max1rm: 0, maxVol: 0, maxReps: 0, maxDur: 0, reps: {} }; }
function foldRecord(rec, set, ex, at) {
  if (!countsForPR(set, ex)) return;
  const w = effWeight(set, ex, at), r = +set.reps || 0;
  if (['wr', 'bw', 'bww', 'abw'].includes(ex.type)) {
    const shown = ex.type === 'wr' ? (+set.weight || 0) : ex.type === 'bw' ? r : (+set.weight || 0);
    if (ex.type === 'wr' || ex.type === 'bww') { if (r > 0) rec.maxW = Math.max(rec.maxW, shown); }
    if (r > 0) { rec.max1rm = Math.max(rec.max1rm, e1rm(w, r)); rec.maxVol = Math.max(rec.maxVol, w * r); rec.maxReps = Math.max(rec.maxReps, r); if (r <= 12) rec.reps[r] = Math.max(rec.reps[r] || 0, shown); }
  } else if (ex.type === 'reps') rec.maxReps = Math.max(rec.maxReps, r);
  else if (ex.type === 'dur') rec.maxDur = Math.max(rec.maxDur, r);
}
/* PR detection for a set against a records object (which the caller advances as sets complete) */
function detectPRs(set, ex, rec, at) {
  const prs = [];
  if (!countsForPR(set, ex)) return prs;
  const w = effWeight(set, ex, at), r = +set.reps || 0;
  if (['wr', 'bw', 'bww', 'abw'].includes(ex.type) && r > 0) {
    const shown = ex.type === 'wr' || ex.type === 'bww' ? (+set.weight || 0) : 0;
    if ((ex.type === 'wr' || ex.type === 'bww') && shown > rec.maxW && shown > 0) prs.push('weight');
    if (e1rm(w, r) > rec.max1rm + 0.01 && rec.max1rm > 0) prs.push('1rm');
    else if (rec.max1rm === 0 && e1rm(w, r) > 0 && !prs.includes('weight')) prs.push('1rm');
    if (w * r > rec.maxVol && rec.maxVol > 0 && !prs.length) prs.push('volume');
    if (ex.type === 'bw' && r > rec.maxReps) prs.push('reps');
  } else if (ex.type === 'reps' && r > rec.maxReps && r > 0) prs.push('reps');
  else if (ex.type === 'dur' && r > rec.maxDur && r > 0) prs.push('duration');
  return prs;
}
const PR_LABEL = { weight: 'Max weight', '1rm': 'Est. 1RM', volume: 'Set volume', reps: 'Max reps', duration: 'Longest' };

