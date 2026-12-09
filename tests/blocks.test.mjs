// Phase 4A: interval blocks (circuit, intervals, Tabata, EMOM, AMRAP) — MASTER_PLAN §3.1.
const ex = (exId, n, reps, extra = {}) => ({ exId, notes: '', restSec: 0, ss: 0, sets: Array.from({ length: n }, () => ({ type: 'N', weight: null, reps })), ...extra });

export default t => {
  const { assert } = t;
  // A routine with a lift, then a block over the next exercises; returns the routine's block.
  const setup = (ctx, kind, exs, opts = {}) => {
    ctx.load('R', { id: 'r', name: 'HIIT', folder: '', createdAt: 1, updatedAt: 1, exercises: [ex('b_squat-barbell', 3, 5, { restSec: 150 }), ...exs] });
    ctx.load('O', opts);
    ctx.run(`S.templates.r = R; ensureSlots(R.exercises); R.blocks = [normBlock({ kind: '${kind}', slotIds: R.exercises.slice(1).map(x => x.slotId), ...O })]; syncBlockSets(R.blocks[0], R.exercises);`);
  };

  t.test('blocks: defaults per kind and clamping', ctx => {
    assert.deepEqual(ctx.get(`(b = normBlock({ kind: 'tabata', id: 'b1', slotIds: ['a', 'a', 'b'] }), [b.rounds, b.workSec, b.restSec, b.slotIds])`), [8, 20, 10, ['a', 'b']]);
    assert.deepEqual(ctx.get(`(b = normBlock({ kind: 'emom', rounds: 0, workSec: 'x' }), [b.rounds, b.workSec, b.restSec])`), [10, 60, null]);
    assert.deepEqual(ctx.get(`(b = normBlock({ kind: 'amrap', capSec: 20 }), [b.capSec, b.rounds])`), [600, null]);
    assert.equal(ctx.get(`normBlock({ kind: 'nope' }).kind`), 'circuit');
    assert.equal(ctx.get(`blockLabel(normBlock({ kind: 'tabata' }))`), 'Tabata · 8 × 20 s / 10 s');
  });

  t.test('tabata: a Tabata block logs 8 sets and runs 4:00', ctx => {
    setup(ctx, 'tabata', [ex('b_burpee', 1, 10)]);
    assert.equal(ctx.get(`S.templates.r.exercises[1].sets.length`), 8, 'one set per round in the routine');
    ctx.run(`w = newWorkoutFromTemplate(S.templates.r); b = w.blocks[0]; segs = blockSegments(b, w.exercises)`);
    assert.equal(ctx.get(`b.slotIds[0]`), ctx.get(`w.exercises[1].slotId`), 'block follows the workout slot ids');
    assert.deepEqual(ctx.get(`w.plan.blocks`), ctx.get(`w.blocks`));
    const segs = ctx.get('segs');
    assert.equal(segs.filter(s => s.t === 'work').length, 8);
    assert.equal(segs.reduce((a, s) => a + s.sec, 0), 240, '8 × (20 + 10) s');
    assert.equal(ctx.get(`blockSec(b, w.exercises)`), 240, 'estimate agrees');
    // the runner logs one set per work segment, at its end
    ctx.run(`var t0 = w.start; segs.forEach((s, i) => { t0 += s.sec * 1000; if (s.t === 'work') blockMarkSet(w, w.exercises.find(x => x.slotId === s.slotId), s.r, t0); })`);
    assert.equal(ctx.get(`w.exercises[1].sets.filter(s => s.done).length`), 8);
    assert.equal(ctx.get(`blockRoundsDone(b, w.exercises)`), 8);
    assert.equal(ctx.get(`(w.exercises[1].sets[7].doneAt - w.start) / 1000`), 230, 'last work ends at 3:50; the final rest takes it to 4:00');
    // finishing keeps the 8 sets; workout stats see them like any other sets
    ctx.run(`w.exercises.forEach(x => { x.sets = x.sets.filter(s => s.done); }); w.exercises = w.exercises.filter(x => x.sets.length); w.end = w.start + 240000; finishPlanFields(w)`);
    assert.equal(ctx.get(`workoutStats(w).sets`), 8);
    assert.equal(ctx.get(`w.completion`), Math.round(8 / 11 * 1000) / 1000, 'the squat sets were not done');
  });

  t.test('tabata: a timed exercise logs the seconds worked; several exercises each work every round', ctx => {
    setup(ctx, 'tabata', [ex('b_plank', 1, 20), ex('b_mountain-climber', 1, null)], { rounds: 4 });
    ctx.run(`w = newWorkoutFromTemplate(S.templates.r); b = w.blocks[0]; segs = blockSegments(b, w.exercises)`);
    assert.equal(ctx.get(`segs.filter(s => s.t === 'work').length`), 8, '4 rounds × 2 exercises');
    assert.deepEqual(ctx.get(`segs.slice(0, 4).map(s => s.t + (s.slotId === w.exercises[1].slotId ? 'A' : s.slotId ? 'B' : ''))`), ['workA', 'rest', 'workB', 'rest']);
    ctx.run(`blockMarkSet(w, w.exercises[1], 0, w.start + 20000, 18)`);
    assert.equal(ctx.get(`w.exercises[1].sets[0].reps`), 18);
    assert.ok(ctx.get(`w.exercises[1].sets[0].done`));
  });

  t.test('circuit: open rep sets, rest between exercises, round rest between rounds; estimate counts it all', ctx => {
    setup(ctx, 'circuit', [ex('b_push-up', 1, 15), ex('b_plank', 1, 40)], { rounds: 3, restSec: 15, roundRestSec: 60 });
    ctx.run(`w = newWorkoutFromTemplate(S.templates.r); b = w.blocks[0]; segs = blockSegments(b, w.exercises)`);
    const segs = ctx.get('segs');
    assert.deepEqual(segs.map(s => s.t === 'work' ? (s.sec == null ? 'open' : 'timed') : s.label), ['open', 'Next exercise', 'timed', 'Round rest', 'open', 'Next exercise', 'timed', 'Round rest', 'open', 'Next exercise', 'timed']);
    assert.equal(segs.find(s => s.sec === 40 && s.t === 'work').sec, 40, 'timed set counts down its own time');
    // push-ups 15 reps → 60 s, plank 40 s; 3 rounds + 3 × 15 s + 2 × 60 s
    assert.equal(ctx.get(`blockSec(b, w.exercises)`), 3 * (60 + 40) + 3 * 15 + 2 * 60);
    // the block is one item of the session estimate, with a transition before it
    const e = ctx.get(`tfEstimate(w.exercises, w.blocks)`);
    assert.deepEqual(e.items.map(i => i.kind), ['slot', 'block']);
    assert.equal(e.items[1].sec, 3 * 100 + 45 + 120 + 45);
  });

  t.test('emom: one segment per minute; a missed round stays open and the clock moves on', ctx => {
    setup(ctx, 'emom', [ex('b_kettlebell-swing', 1, 15), ex('b_push-up', 1, 10)], { rounds: 6 });
    ctx.run(`w = newWorkoutFromTemplate(S.templates.r); b = w.blocks[0]; segs = blockSegments(b, w.exercises)`);
    assert.equal(ctx.get('segs.length'), 6); assert.equal(ctx.get('segs.every(s => s.t === "emom" && s.sec === 60 && s.slotIds.length === 2)'), true);
    assert.equal(ctx.get(`blockSec(b, w.exercises)`), 360);
    // rounds 1–2 done, round 3 missed (reps achieved logged later), round 4 done
    ctx.run(`[0, 1, 3].forEach(r => b.slotIds.forEach(id => blockMarkSet(w, w.exercises.find(x => x.slotId === id), r, w.start + (r + 1) * 60000)));`);
    assert.deepEqual(ctx.get(`w.exercises[1].sets.map(s => s.done)`), [true, true, false, true, false, false]);
    ctx.run(`blockMarkSet(w, w.exercises[1], 2, w.start + 180000, 9)`);
    assert.equal(ctx.get(`w.exercises[1].sets[2].reps`), 9, 'reps achieved on the missed round');
  });

  t.test('amrap: rounds add sets as they are completed', ctx => {
    setup(ctx, 'amrap', [ex('b_pull-up', 1, 5), ex('b_push-up', 1, 10), ex('b_bodyweight-squat', 1, 15)], { capSec: 720 });
    ctx.run(`w = newWorkoutFromTemplate(S.templates.r); b = w.blocks[0]`);
    assert.equal(ctx.get(`S.templates.r.exercises[1].sets.length`), 1, 'AMRAP routines keep one set per exercise');
    assert.deepEqual(ctx.get(`blockSegments(b, w.exercises).map(s => [s.t, s.sec])`), [['amrap', 720]]);
    ctx.run(`for (let i = 0; i < 4; i++) amrapRound(w, b, w.start + (i + 1) * 150000)`);
    assert.deepEqual(ctx.get(`b.slotIds.map(id => w.exercises.find(x => x.slotId === id).sets.length)`), [4, 4, 4]);
    assert.ok(ctx.get(`b.slotIds.every(id => w.exercises.find(x => x.slotId === id).sets.every(s => s.done && s.reps > 0))`));
    assert.equal(ctx.get(`blockRoundsDone(b, w.exercises)`), 4);
    assert.equal(ctx.get(`blockSec(b, w.exercises)`), 720);
    // completion counts the first planned set of each AMRAP slot; extra rounds are extra sets
    assert.equal(ctx.get(`(w.exercises[0].sets.forEach(s => { s.done = true; }), completionOf(w))`), 1);
  });

  t.test('blocks: replacing an exercise keeps it in its block (slot id stays); a removed one just leaves the block', ctx => {
    setup(ctx, 'intervals', [ex('b_burpee', 1, 10), ex('b_mountain-climber', 1, 20)]);
    ctx.run(`w = newWorkoutFromTemplate(S.templates.r); b = w.blocks[0]; w.exercises[1].exId = 'b_jumping-jack';`);
    assert.equal(ctx.get(`blockSlots(b, w.exercises)[0].exId`), 'b_jumping-jack');
    ctx.run(`w.exercises.splice(2, 1)`);
    assert.equal(ctx.get(`blockSlots(b, w.exercises).length`), 1);
    assert.equal(ctx.get(`blockSegments(b, w.exercises).filter(s => s.t === 'work').length`), 6);
  });

  t.test('blocks: sync adds or trims undone sets to the round count, never done ones', ctx => {
    setup(ctx, 'circuit', [ex('b_push-up', 5, 10)], { rounds: 3 });
    assert.equal(ctx.get(`S.templates.r.exercises[1].sets.length`), 3);
    ctx.run(`w = newWorkoutFromTemplate(S.templates.r); b = w.blocks[0]; w.exercises[1].sets.forEach(s => { s.done = true; }); b.rounds = 2; syncBlockSets(b, w.exercises, true)`);
    assert.equal(ctx.get(`w.exercises[1].sets.length`), 3, 'done sets are kept');
    ctx.run(`b.rounds = 5; syncBlockSets(b, w.exercises, true)`);
    assert.deepEqual(ctx.get(`w.exercises[1].sets.map(s => s.done)`), [true, true, true, false, false]);
    assert.equal(ctx.get(`w.exercises[1].sets[4].pr.length`), 0);
  });

  t.test('blocks: the fit ladder never touches slots inside a block', ctx => {
    setup(ctx, 'circuit', [ex('b_bicep-curl-dumbbell', 3, 12, { restSec: 90 }), ex('b_triceps-rope-pushdown', 3, 12, { restSec: 90 })], { rounds: 3 });
    const res = ctx.get(`fitRoutine(S.templates.r, 300, 1, 5)`);
    const ids = ctx.get(`S.templates.r.exercises.slice(1).map(x => x.slotId)`);
    assert.ok(!res.auto.steps.some(s => ids.includes(s.slotId) || ids.includes(s.a)), 'block slots untouched');
    assert.equal(res.fits, false);
  });
};
