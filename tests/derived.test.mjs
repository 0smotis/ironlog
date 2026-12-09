import { loadBackup } from './helpers.mjs';

export default t => {
  const { assert } = t;
  const sample = t.fixtures.json('v1-sample.json');
  const RAW = `Object.values(S.workouts).filter(w => w.end).sort((a, b) => b.start - a.start).map(w => w.id)`;

  t.test('derived: memoised selectors return what the v1 code computed', ctx => {
    loadBackup(ctx, sample);
    assert.deepEqual(ctx.get('workoutsSorted().map(w => w.id)'), ctx.get(RAW));
    const raw = ctx.get(`(() => { const out = []; Object.values(S.workouts).filter(w => w.end).sort((a, b) => b.start - a.start).forEach(w => w.exercises.forEach(x => { if (x.exId === 'b_pull-up') out.push([w.id, x.sets.filter(s => s.done).length]); })); return out; })()`);
    assert.deepEqual(ctx.get(`exHistory('b_pull-up').map(h => [h.workout.id, h.sets.length])`), raw);
    const cut = ctx.get(`workoutsSorted()[10]`);
    assert.ok(ctx.get(`exHistory('b_pull-up', ${cut.start}).every(h => h.workout.start < ${cut.start})`));
  });

  t.test('derived: callers get copies (sorting or advancing records cannot corrupt the cache)', ctx => {
    loadBackup(ctx, sample);
    ctx.run(`workoutsSorted().reverse(); const r = recordsFor('b_bench-press-barbell'); r.max1rm = 9999; r.reps[5] = 9999;`);
    assert.deepEqual(ctx.get('workoutsSorted().map(w => w.id)'), ctx.get(RAW));
    assert.ok(ctx.get(`recordsFor('b_bench-press-barbell').max1rm`) < 9999);
    assert.ok(ctx.get(`(recordsFor('b_bench-press-barbell').reps[5] || 0)`) < 9999);
  });

  t.test('derived: adding a workout without save() is still seen (A.finish streak bonus)', ctx => {
    loadBackup(ctx, sample);
    const n = ctx.get('workoutsSorted().length'), wk = ctx.get('streakInfo().thisWeek');
    ctx.run(`S.workouts.z = { id: 'z', name: 'New', start: Date.now() - 1000, end: Date.now(), exercises: [] }`);
    assert.equal(ctx.get('workoutsSorted().length'), n + 1);
    assert.equal(ctx.get('streakInfo().thisWeek'), wk + 1);
  });

  t.test('derived: edits followed by save() are seen; deleting a workout is seen', ctx => {
    loadBackup(ctx, sample);
    const ids = ctx.get(RAW);
    ctx.run(`S.workouts['${ids[5]}'].start = Date.now() + 1e9; save('workouts', '${ids[5]}')`);
    assert.equal(ctx.get('workoutsSorted()[0].id'), ids[5]);
    ctx.run(`delete S.workouts['${ids[5]}']`);
    assert.ok(!ctx.get('workoutsSorted().map(w => w.id)').includes(ids[5]));
  });

  t.test('derived: day map groups finished workouts by local day', ctx => {
    loadBackup(ctx, sample);
    const dm = ctx.get('dayMap()'), n = Object.values(dm).reduce((a, l) => a + l.length, 0);
    assert.equal(n, ctx.get('workoutsSorted().length'));
    const late = ctx.get(`Object.values(S.workouts).find(w => w.name === 'Late push')`);
    assert.ok(ctx.get(`dayMap()[dateKey(${late.start})].some(w => w.id === '${late.id}')`), 'a session that runs past midnight belongs to its start day');
  });

  t.test('bodyweight: bodyWeightAt() uses the log at that time; no time = latest = bodyWeight()', ctx => {
    ctx.run(`S.measurements.entries = [
      { id: 'a', type: 'weight', value: 180, date: 1000 }, { id: 'b', type: 'weight', value: 175, date: 2000 }, { id: 'b2', type: 'weight', value: 176, date: 2000 },
      { id: 'c', type: 'weight', value: 170, date: 3000 }, { id: 'f', type: 'bodyfat', value: 15, date: 2500 }]; S.settings.bodyWeight = 160;`);
    assert.equal(ctx.get('bodyWeightAt(500)'), 180, 'before the first log: earliest log');
    assert.equal(ctx.get('bodyWeightAt(1999)'), 180); assert.equal(ctx.get('bodyWeightAt(2000)'), 175); assert.equal(ctx.get('bodyWeightAt(2999)'), 175);
    assert.equal(ctx.get('bodyWeightAt()'), ctx.get('bodyWeight()')); assert.equal(ctx.get('bodyWeightAt(Infinity)'), 170);
    ctx.run(`S.measurements.entries = [{ id: 'x', type: 'weight', value: 190, date: 5 }, { id: 'y', type: 'weight', value: 191, date: 5 }]; save('measurements', 'main')`);
    assert.equal(ctx.get('bodyWeightAt()'), ctx.get('bodyWeight()'), 'same tie-break as bodyWeight()');
    ctx.run(`S.measurements.entries = []; save('measurements', 'main')`);
    assert.equal(ctx.get('bodyWeightAt(1)'), 160, 'no logs: Settings → body weight');
  });

  t.test('bodyweight: one point per day (mean); bodyweight-lift volume uses bodyweight at the workout', ctx => {
    ctx.run(`const d = new Date(2026, 5, 1, 8).getTime(); S.measurements.entries = [{ id: 'a', type: 'weight', value: 180, date: d }, { id: 'b', type: 'weight', value: 181, date: d + 3600e3 }, { id: 'c', type: 'weight', value: 170, date: d + 30 * 86400e3 }];
      S.workouts = { w1: { id: 'w1', start: d + 7200e3, end: d + 9000e3, exercises: [{ exId: 'b_pull-up', sets: [{ type: 'N', weight: 0, reps: 10, done: true, pr: [] }] }] } };`);
    const logs = ctx.get('bodyweightLogs()');
    assert.equal(logs.length, 2); assert.equal(logs[0].value, 180.5); assert.equal(logs[0].n, 2);
    assert.equal(ctx.get('workoutStats(S.workouts.w1).volume'), 1810, 'pull-ups at 181 lb (logged that morning), not the 170 logged later');
    assert.equal(ctx.get(`recordsFor('b_pull-up').max1rm`), 181 * (1 + 10 / 30));
  });
};
