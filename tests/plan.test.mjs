import { routine } from './helpers.mjs';

// What A.finish does to the sets before it stores the workout (ui/workout.js), then the plan fields.
const FINISH = `w => { dropUndone(w); finishPlanFields(w); return w; }`;

export default t => {
  const { assert } = t;
  const setup = ctx => { ctx.load('R', routine('r1', ['b_squat-barbell', 'b_bench-press-barbell', 'b_pull-up'], 3)); ctx.run(`S.templates.r1 = R; var finish = ${FINISH};`); };

  t.test('plan: a workout from a routine carries a frozen plan, slot ids and p on every set', ctx => {
    setup(ctx);
    const w = ctx.get(`(w = newWorkoutFromTemplate(S.templates.r1))`);
    assert.equal(w.plan.exercises.length, 3);
    w.exercises.forEach((x, i) => {
      assert.equal(x.slotId, w.plan.exercises[i].slotId); assert.equal(x.exId, w.plan.exercises[i].exId);
      x.sets.forEach((s, j) => { assert.equal(s.p, j); assert.equal(s.done, false); });
      assert.deepEqual(w.plan.exercises[i].sets, x.sets.map(s => ({ type: s.type, weight: s.weight, reps: s.reps })));
    });
    assert.deepEqual(ctx.get('S.templates.r1.exercises.map(x => x.slotId)'), w.plan.exercises.map(x => x.slotId), 'saved routine keeps the same slot ids');
    ctx.run(`w.exercises[0].sets[1].weight = 999; w.exercises[0].sets.push({ type: 'N', weight: 1, reps: 1 })`);
    assert.equal(ctx.get('w.plan.exercises[0].sets[1].weight'), 100, 'plan is a copy');
    assert.equal(ctx.get('w.plan.exercises[0].sets.length'), 4);
  });

  t.test('undone: Finish keeps done sets only and remembers the rest, in place', ctx => {
    setup(ctx);
    ctx.run(`w = newWorkoutFromTemplate(S.templates.r1);
      w.exercises[0].sets.forEach((s, j) => { s.done = j !== 2; });   // W, 1 done; 2nd working set skipped; 3rd done
      w.exercises[2].sets[0].done = true;                             // pull-up: first only; bench: nothing
      w.exercises[2].sets[2].weight = null; w.exercises[2].sets[2].reps = null;
      w = finish(w)`);
    const w = ctx.get('w');
    assert.deepEqual(w.exercises.map(x => x.exId), ['b_squat-barbell', 'b_pull-up']);
    assert.ok(w.exercises.every(x => x.sets.every(s => s.done)), 'w.exercises holds done sets only');
    assert.deepEqual(w.exercises[0].undone, [{ type: 'N', weight: 100, reps: 8, at: 2 }]);
    assert.deepEqual(w.exercises[1].undone.map(u => u.at), [1, 1]);
    assert.deepEqual(w.undone, [{ exId: 'b_bench-press-barbell', at: 1, sets: [{ type: 'N', weight: 100, reps: 8 }, { type: 'N', weight: 100, reps: 8 }, { type: 'N', weight: 100, reps: 8 }] }]);
    assert.deepEqual(ctx.get('setsWithUndone(w.exercises[0]).map(r => r.undone)'), [false, false, true, false]);
    assert.deepEqual(ctx.get('exercisesWithUndone(w).map(r => [r.x.exId, r.undone])'), [['b_squat-barbell', false], ['b_bench-press-barbell', true], ['b_pull-up', false]]);
    assert.equal(ctx.get('workoutStats(w).sets'), 4, 'stats count done sets only');
  });

  t.test('undone: a workout with everything done, or saved before this, has no undone fields', ctx => {
    setup(ctx);
    ctx.run(`w = newWorkoutFromTemplate(S.templates.r1); w.exercises.forEach(x => x.sets.forEach(s => { s.done = true; })); w = finish(w)`);
    assert.equal(ctx.get(`'undone' in w || w.exercises.some(x => 'undone' in x)`), false);
    assert.deepEqual(ctx.get('setsWithUndone({ sets: [{ done: true }, { done: true }] }).map(r => r.undone)'), [false, false]);
    assert.deepEqual(ctx.get('exercisesWithUndone({ exercises: [{ exId: "a", sets: [] }] }).map(r => r.undone)'), [false]);
  });

  t.test('undone: saving an edit keeps what was recorded and adds what is unticked now', ctx => {
    setup(ctx);
    ctx.run(`w = newWorkoutFromTemplate(S.templates.r1); w.exercises.forEach((x, i) => x.sets.forEach((s, j) => { s.done = i !== 1 && j !== 1; })); w = finish(w);
      w.exercises[1].sets[0].done = false;   // edit: untick pull-up's first set
      w = dropUndone(w)`);
    const w = ctx.get('w');
    assert.deepEqual(w.exercises[0].undone.map(u => u.at), [1]);
    assert.deepEqual(w.exercises[1].undone.map(u => u.at), [0, 0]);
    assert.equal(w.exercises[1].sets.length, 1);
    assert.deepEqual(w.undone.map(u => [u.exId, u.at]), [['b_bench-press-barbell', 1]]);
    ctx.run(`w.exercises[0].sets.forEach(s => { s.done = false; }); w = dropUndone(w)`); // then untick all of squat
    assert.deepEqual(ctx.get('w.undone.map(u => [u.exId, u.at, u.sets.length])'), [['b_squat-barbell', 0, 4], ['b_bench-press-barbell', 0, 3]]);
    assert.deepEqual(ctx.get('w.exercises.map(x => x.exId)'), ['b_pull-up']);
  });

  t.test('undone: combining workouts keeps the exercises nobody got to', ctx => {
    setup(ctx);
    ctx.run(`var mk = (start, skip) => { const w = newWorkoutFromTemplate(S.templates.r1); w.start = start; w.exercises.forEach((x, i) => x.sets.forEach(s => { s.done = i !== skip; })); finish(w); w.end = start + 1000; return w; };
      c = combineWorkouts([mk(1000, 0), mk(5000, 2)])`);
    assert.deepEqual(ctx.get('exercisesWithUndone(c).map(r => r.undone)'), [true, false, false, false, false, true]);
  });

  t.test('plan: finishing with 2 planned sets undone gives the right completion', ctx => {
    setup(ctx);
    ctx.run(`w = newWorkoutFromTemplate(S.templates.r1); w.exercises.forEach(x => x.sets.forEach(s => { s.done = true; s.doneAt = 1; }));
      w.exercises[1].sets[2].done = false; w.exercises[2].sets[0].done = false; finish(w)`);
    assert.equal(ctx.get('w.completion'), Math.round(7 / 9 * 1000) / 1000);
    assert.equal(ctx.get('w.status'), 'partial');
    assert.equal(ctx.get('completionOf(w)'), 7 / 9);
  });

  t.test('plan: warm-ups, extra sets and added exercises are not counted; all planned done = completed', ctx => {
    setup(ctx);
    ctx.run(`w = newWorkoutFromTemplate(S.templates.r1); w.exercises.forEach(x => x.sets.forEach(s => { s.done = s.type !== 'W'; }));
      w.exercises[0].sets.push({ type: 'N', weight: 100, reps: 8, rpe: null, done: true, pr: [] });
      w.exercises.push({ exId: 'b_plank', notes: '', restSec: 60, ss: 0, sets: [{ type: 'N', weight: 0, reps: 60, done: true, pr: [] }] }); finish(w)`);
    assert.equal(ctx.get('w.completion'), 1); assert.equal(ctx.get('w.status'), 'completed');
  });

  t.test('plan: replaced or moved exercises still count; a removed one counts as not done', ctx => {
    setup(ctx);
    ctx.run(`w = newWorkoutFromTemplate(S.templates.r1); w.exercises.forEach(x => x.sets.forEach(s => { s.done = true; }));
      w.exercises[1].exId = 'b_bench-press-dumbbell'; w.exercises.reverse(); w.exercises.splice(0, 1); finish(w)`);
    assert.equal(ctx.get('w.completion'), Math.round(6 / 9 * 1000) / 1000);
  });

  t.test('plan: empty workouts and workouts without a plan get no completion', ctx => {
    const e = ctx.get(`newWorkoutFromTemplate(null)`);
    assert.equal(e.plan, undefined);
    ctx.run(`v = { id: 'old', exercises: [{ exId: 'b_push-up', slotId: 'x', sets: [{ type: 'N', reps: 5, done: true }] }] }; finishPlanFields(v)`);
    assert.equal(ctx.get('v.completion'), undefined); assert.equal(ctx.get('v.status'), undefined);
  });

  t.test('plan: example routines are not modified; repeats get fresh slot ids', ctx => {
    const ex = ctx.get(`(ex = exampleTemplates()[0])`);
    const w = ctx.get(`newWorkoutFromTemplate(ex)`);
    assert.ok(w.plan && w.exercises.every(x => x.slotId));
    assert.ok(ctx.get('ex.exercises.every(x => !x.slotId)'));
    const w2 = ctx.get(`newWorkoutFromTemplate(ex)`);
    assert.notEqual(w2.exercises[0].slotId, w.exercises[0].slotId);
  });

  t.test('plan: role and rx on routine exercises are copied into the plan', ctx => {
    ctx.load('R', { id: 'r2', name: 'R2', exercises: [{ exId: 'b_squat-barbell', role: 'main', rx: { scheme: 'double', repMin: 5, repMax: 8 }, restSec: 180, ss: 0, sets: [{ type: 'N', weight: 200, reps: 5 }] }] });
    ctx.run('S.templates.r2 = R');
    const w = ctx.get('newWorkoutFromTemplate(S.templates.r2)');
    assert.equal(w.exercises[0].role, 'main'); assert.equal(w.plan.exercises[0].role, 'main');
    assert.deepEqual(w.plan.exercises[0].rx, { scheme: 'double', repMin: 5, repMax: 8 });
  });

  t.test('plan: an in-progress workout from before the update finishes normally', ctx => {
    ctx.load('A', { id: 'a', name: 'Push', templateId: null, start: 1, end: null, exercises: [{ exId: 'b_push-up', sets: [{ type: 'N', reps: 10, done: true, pr: [] }, { type: 'N', reps: 10, done: false, pr: [] }] }] });
    ctx.run(`var finish = ${FINISH}; S.active = A; migrate(S); w = finish(S.active)`);
    assert.ok(ctx.get('w.exercises[0].slotId')); assert.equal(ctx.get('w.completion'), undefined);
    assert.equal(ctx.get('w.exercises[0].sets.length'), 1);
  });

  t.test('kind: mobility sessions stay out of the weekly count, tonnage and sets-by-muscle helpers', ctx => {
    ctx.run(`const now = Date.now(); S.workouts = {
      a: { id: 'a', name: 'Lift', start: now - 3600e3, end: now - 1800e3, exercises: [{ exId: 'b_bench-press-barbell', sets: [{ type: 'N', weight: 100, reps: 10, done: true, pr: [] }] }] },
      b: { id: 'b', name: 'Mob', kind: 'mobility', start: now - 7200e3, end: now - 7000e3, exercises: [{ exId: 'b_couch-stretch', sets: [{ type: 'N', weight: 0, reps: 60, done: true, pr: [] }] }] },
      c: { id: 'c', name: 'Cond', kind: 'conditioning', start: now - 9000e3, end: now - 8000e3, exercises: [] } }`);
    assert.equal(ctx.get('streakInfo().thisWeek'), 2, 'strength and conditioning count, mobility does not');
    assert.equal(ctx.get('workoutsSorted().length'), 3, 'history still lists every session');
    assert.equal(ctx.get(`workoutKind(S.workouts.a)`), 'strength');
    const wk = ctx.get('weekBuckets()'); const b = Object.values(wk)[0];
    assert.equal(b.workouts, 3); assert.equal(b.training, 2); assert.equal(b.volume, 1000);
  });
};
