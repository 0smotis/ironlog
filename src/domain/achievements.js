/* ---------- achievements ---------- */
function lifetimeStats() {
  const ws = workoutsSorted(); let volume = 0, sets = 0, prs = 0, longest = 0, early = 0, late = 0, weekend = 0; const exSet = new Set();
  ws.forEach(w => { const st = workoutStats(w); volume += st.volume; sets += st.sets; prs += st.prs; longest = Math.max(longest, st.duration); const h = new Date(w.start).getHours(); if (h < 7) early++; if (h >= 21) late++; const d = new Date(w.start).getDay(); if (d === 0 || d === 6) weekend++; w.exercises.forEach(x => exSet.add(x.exId)); });
  const big3 = ['b_bench-press-barbell', 'b_squat-barbell', 'b_deadlift-barbell'].map(id => recordsFor(id).max1rm);
  return { workouts: ws.length, volume, sets, prs, longest, early, late, weekend, uniqueEx: exSet.size, bench: big3[0], squat: big3[1], dead: big3[2], total: big3[0] + big3[1] + big3[2], streak: streakInfo(), goals: Object.values(S.goals).filter(g => g.done).length, custom: Object.keys(S.exercises).length, measurements: S.measurements.entries.length, templates: Object.values(S.templates).filter(t => !t.example).length };
}
const ACH = [
  ['first', 'First Rep', 'Finish your first workout', s => s.workouts >= 1, 'medal'],
  ['w10', 'Ten Down', '10 workouts logged', s => s.workouts >= 10, 'medal'],
  ['w25', 'Quarter Century', '25 workouts', s => s.workouts >= 25, 'medal'],
  ['w50', 'Half Hundred', '50 workouts', s => s.workouts >= 50, 'medal'],
  ['w100', 'Centurion', '100 workouts', s => s.workouts >= 100, 'medal'],
  ['w250', 'Iron Habit', '250 workouts', s => s.workouts >= 250, 'medal'],
  ['w500', 'Lifer', '500 workouts', s => s.workouts >= 500, 'medal'],
  ['v100k', '100k Club', '100,000 lb lifetime volume', s => s.volume >= 100000, 'bell'],
  ['v500k', 'Half Million', '500,000 lb lifetime volume', s => s.volume >= 500000, 'bell'],
  ['v1m', 'Million Pound', '1,000,000 lb lifetime volume', s => s.volume >= 1e6, 'bell'],
  ['v5m', 'Five Million', '5,000,000 lb lifetime volume', s => s.volume >= 5e6, 'bell'],
  ['s500', 'Set Machine', '500 sets completed', s => s.sets >= 500, 'check'],
  ['s2500', 'Volume Dealer', '2,500 sets completed', s => s.sets >= 2500, 'check'],
  ['pr1', 'Record Breaker', 'Hit your first PR', s => s.prs >= 1, 'trophy'],
  ['pr25', 'Trophy Case', '25 PRs', s => s.prs >= 25, 'trophy'],
  ['pr100', 'PR Hunter', '100 PRs', s => s.prs >= 100, 'trophy'],
  ['b135', 'One Plate Bench', 'Bench est. 1RM ≥ 135 lb', s => s.bench >= 135, 'bell'],
  ['b225', 'Two Plate Bench', 'Bench est. 1RM ≥ 225 lb', s => s.bench >= 225, 'bell'],
  ['b315', 'Three Plate Bench', 'Bench est. 1RM ≥ 315 lb', s => s.bench >= 315, 'bell'],
  ['sq225', 'Two Plate Squat', 'Squat est. 1RM ≥ 225 lb', s => s.squat >= 225, 'bell'],
  ['sq315', 'Three Plate Squat', 'Squat est. 1RM ≥ 315 lb', s => s.squat >= 315, 'bell'],
  ['sq405', 'Four Plate Squat', 'Squat est. 1RM ≥ 405 lb', s => s.squat >= 405, 'bell'],
  ['d315', 'Three Plate Pull', 'Deadlift est. 1RM ≥ 315 lb', s => s.dead >= 315, 'bell'],
  ['d405', 'Four Plate Pull', 'Deadlift est. 1RM ≥ 405 lb', s => s.dead >= 405, 'bell'],
  ['d495', 'Five Plate Pull', 'Deadlift est. 1RM ≥ 495 lb', s => s.dead >= 495, 'bell'],
  ['t1000', '1000 lb Club', 'Bench + squat + deadlift ≥ 1000 lb', s => s.total >= 1000, 'star'],
  ['t1200', '1200 lb Club', 'Bench + squat + deadlift ≥ 1200 lb', s => s.total >= 1200, 'star'],
  ['st4', 'On a Roll', '4-week streak at your weekly target', s => s.streak.best >= 4, 'flame'],
  ['st12', 'Quarter Grind', '12-week streak', s => s.streak.best >= 12, 'flame'],
  ['st26', 'Half Year Strong', '26-week streak', s => s.streak.best >= 26, 'flame'],
  ['st52', 'Year of Iron', '52-week streak', s => s.streak.best >= 52, 'flame'],
  ['early', 'Early Bird', 'Start a workout before 7 AM', s => s.early >= 1, 'clock'],
  ['late', 'Night Owl', 'Start a workout after 9 PM', s => s.late >= 1, 'clock'],
  ['weekend10', 'Weekend Warrior', '10 weekend workouts', s => s.weekend >= 10, 'clock'],
  ['long', 'Marathon Session', 'A workout over 2 hours', s => s.longest >= 7200, 'timer'],
  ['ex25', 'Explorer', '25 different exercises used', s => s.uniqueEx >= 25, 'swap'],
  ['ex50', 'Movement Library', '50 different exercises used', s => s.uniqueEx >= 50, 'swap'],
  ['goal1', 'Goal Getter', 'Complete a goal', s => s.goals >= 1, 'target'],
  ['goal5', 'Serial Achiever', 'Complete 5 goals', s => s.goals >= 5, 'target'],
  ['custom', 'Inventor', 'Create a custom exercise', s => s.custom >= 1, 'edit'],
  ['tmpl', 'Architect', 'Build your own routine', s => s.templates >= 1, 'note'],
  ['measure', 'Data Driven', 'Log 10 body measurements', s => s.measurements >= 10, 'scale'],
];
function checkAchievements() {
  const st = lifetimeStats(); const fresh = [];
  ACH.forEach(([id, name, desc, fn]) => { if (!S.profile.achievements[id] && fn(st)) { S.profile.achievements[id] = Date.now(); fresh.push({ id, name, desc }); } });
  if (fresh.length) save('profile', 'main');
  return fresh;
}

