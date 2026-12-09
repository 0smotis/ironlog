import { loadBackup, strip } from './helpers.mjs';

// Phase 4A: time estimator, fit ladder (F1–F5), compose at workout start, restore (MASTER_PLAN §4.1).
const S_ = (exId, n, reps, restSec, extra = {}) => ({ exId, notes: '', restSec, ss: 0, sets: Array.from({ length: n }, () => ({ type: 'N', weight: 100, reps })), ...extra });
// About 75 minutes: two barbell main lifts, a secondary, six accessories.
const LONG = () => ({ id: 'long', name: 'Long day', folder: '', createdAt: 1, updatedAt: 1, exercises: [
  { ...S_('b_squat-barbell', 4, 5, 150), sets: [{ type: 'W', weight: 135, reps: 5 }, ...Array.from({ length: 4 }, () => ({ type: 'N', weight: 225, reps: 5 }))] },
  S_('b_bench-press-barbell', 4, 5, 150),
  S_('b_pull-up', 3, 8, 120),
  S_('b_lateral-raise-dumbbell', 3, 12, 60),
  S_('b_bicep-curl-dumbbell', 3, 12, 60),
  S_('b_triceps-rope-pushdown', 3, 12, 60),
  S_('b_leg-curl-lying', 3, 12, 60),
  S_('b_standing-calf-raise', 3, 15, 60),
  S_('b_hanging-leg-raise', 3, 12, 60),
] });

export default t => {
  const { assert, fixtures } = t;
  const setup = (ctx, r = LONG()) => { ctx.load('R', r); ctx.run(`S.templates[R.id] = R; ensureSlots(R.exercises);`); };

  t.test('timefit: per-set work is reps × 3 s + 15 s clamped 20–75 s; timed sets take their time; transitions and bar setup', ctx => {
    ctx.run(`var x = { exId: 'b_bench-press-barbell', restSec: 120, sets: [] }, h = { exId: 'b_plank', restSec: 60, sets: [] }`);
    assert.equal(ctx.get(`tfSetWork({ reps: 5 }, x)`), 30);
    assert.equal(ctx.get(`tfSetWork({ reps: 1 }, x)`), 20, 'floor 20 s');
    assert.equal(ctx.get(`tfSetWork({ reps: 30 }, x)`), 75, 'cap 75 s');
    assert.equal(ctx.get(`tfSetWork({ reps: null }, x)`), 39, 'no reps: 8');
    assert.equal(ctx.get(`tfSetWork({ reps: null }, { exId: 'b_bench-press-barbell', rx: { repMin: 8, repMax: 12 } })`), 45, 'no reps: middle of the rx range');
    assert.equal(ctx.get(`tfSetWork({ reps: 45 }, h)`), 45);
    // bench main with no warm-up: 120 s setup + 3 × (30 + 120); then a 45 s transition + 2 × (60 + 60) plank
    const e = ctx.get(`tfEstimate([{ slotId: 'a', exId: 'b_bench-press-barbell', restSec: 120, sets: [{ reps: 5 }, { reps: 5 }, { reps: 5 }] }, { slotId: 'b', exId: 'b_plank', restSec: 60, sets: [{ reps: 60 }, { reps: 60 }] }])`);
    assert.equal(e.sec, 120 + 3 * 150 + 45 + 2 * 120);
    assert.deepEqual(e.items.map(i => i.kind), ['slot', 'slot']);
  });

  t.test('timefit: a superset pair counts rest once per round', ctx => {
    const one = ctx.get(`tfEstimate([{ slotId: 'a', exId: 'b_bicep-curl-dumbbell', restSec: 60, ss: 1, sets: [{ reps: 10 }, { reps: 10 }] }, { slotId: 'b', exId: 'b_triceps-rope-pushdown', restSec: 90, ss: 1, sets: [{ reps: 10 }, { reps: 10 }, { reps: 10 }] }])`);
    // 3 rounds: (45 + 45 + 90), (45 + 45 + 90), (45 + 90)
    assert.equal(one.sec, 180 + 180 + 135);
    assert.equal(one.items.length, 1); assert.equal(one.items[0].kind, 'group');
  });

  t.test('timefit: no history gives pace 1; pace is the clamped median of the last 5 runs', ctx => {
    setup(ctx);
    assert.equal(ctx.get(`templatePace('long')`), 1);
    // six runs: ratios 1.1, 1.2, 1.3, 2.0 (clamped later), 0.5, and one too short to judge; only the 5 latest count
    ctx.run(`var est = tfEstimate(S.templates.long.exercises).sec, mk = (k, ratio, mins) => { const w = newWorkoutFromTemplate(S.templates.long); w.id = 'w' + k; w.start = 1e12 + k * 1e8; w.exercises.forEach(x => x.sets.forEach(s => { s.done = true; })); w.end = w.start + (mins ? mins * 60000 : est * ratio * 1000); S.workouts[w.id] = w; };
      mk(1, 0.5); mk(2, 2.0); mk(3, 1.3); mk(4, 1.2); mk(5, 1.1); mk(6, 1, 2); derivedReset();`);
    assert.equal(ctx.get(`templatePace('long')`), 1.2, 'median of 1.1, 1.2, 1.3, 2.0, 0.5');
    ctx.run(`delete S.workouts.w3; delete S.workouts.w4; delete S.workouts.w5; delete S.workouts.w1`);
    assert.equal(ctx.get(`templatePace('long')`), 1.4, 'clamped to 1.4');
  });

  t.test('timefit: estimator within ±15 % of 5 real past sessions (private backups, else the sample)', (ctx, tt) => {
    const sets = tt.fixtures.private(); const sources = sets.length ? sets.map(p => ({ name: 'private/' + p.name, data: p.data })) : [{ name: 'v1-sample.json (synthetic)', data: fixtures.json('v1-sample.json') }];
    for (const src of sources) {
      const c = tt.fresh(); loadBackup(c, src.data); c.run(`runMigrate('import')`);
      // the synthetic fixture times every set as rest + 40 s, which can't stand for a 12-minute run or a timed hold, so
      // there only sessions of rep sets are compared; real backups use every session
      const synth = !sets.length ? `&& !w.exercises.some(x => ['dur', 'dd'].includes(exById(x.exId).type))` : '';
      const rows = c.get(`workoutsSorted().filter(w => w.end > w.start && !w.daily && workoutKind(w) !== 'mobility' && tfWorkoutEstSec(w) >= 600 && (w.end - w.start) < 4 * 3600e3 ${synth}).slice(0, 5)
        .map(w => ({ name: w.name, actual: Math.round((w.end - w.start) / 1000), est: tfWorkoutEstSec(w) }))`);
      console.log(`       ${src.name}: ` + rows.map(r => `${r.name} ${Math.round(r.actual / 60)}m vs est ${Math.round(r.est / 60)}m (${Math.round((r.est / r.actual - 1) * 100)}%)`).join(' · '));
      assert.equal(rows.length, 5, 'needs 5 sessions');
      rows.forEach(r => assert.ok(Math.abs(r.est / r.actual - 1) <= 0.15, `${r.name}: estimate ${r.est}s vs actual ${r.actual}s`));
    }
    if (!sets.length) console.log('       (real-data check pending: put an exported IronLog backup in tests/fixtures/private/)');
  });

  t.test('fit: a 75-min routine fitted to 45 min keeps every main set and lists each step', ctx => {
    setup(ctx);
    const base = ctx.get(`tfEstimate(S.templates.long.exercises).sec`);
    assert.ok(base >= 70 * 60 && base <= 80 * 60, `about 75 min (${Math.round(base / 60)})`);
    const r = ctx.get(`(fr = fitRoutine(S.templates.long, 45 * 60, 1, 5))`);
    assert.equal(r.fits, true); assert.ok(r.estSec <= 45 * 60, `fits: ${r.estSec}`); assert.equal(r.baseSec, base);
    assert.ok(r.auto.steps.length > 0);
    const fs = r.auto.steps.map(s => s.f);
    assert.deepEqual(fs, fs.slice().sort(), 'ladder order F1 → F2 → F3 → F4');
    ctx.run(`S.templates.long.capSec = 45 * 60; S.templates.long.auto = fr.auto; var w = newWorkoutFromTemplate(S.templates.long)`);
    const tmpl = ctx.get(`S.templates.long`), w = ctx.get('w');
    ['b_squat-barbell', 'b_bench-press-barbell'].forEach(id => {
      const a = tmpl.exercises.find(x => x.exId === id), b = w.exercises.find(x => x.exId === id);
      assert.deepEqual(b.sets.map(s => [s.type, s.weight, s.reps]), a.sets.map(s => [s.type, s.weight, s.reps]), id + ' keeps all sets');
      assert.equal(b.restSec, a.restSec, id + ' keeps its rest');
    });
    assert.ok(w.exercises.some(x => x.exId === 'b_pull-up'), 'secondary never dropped');
    assert.equal(w.plan.capSec, 45 * 60);
    assert.ok(w.plan.estSec <= 45 * 60, 'plan estimate fits');
    assert.equal(w.plan.exercises.length, w.exercises.length, 'plan is the fitted prescription');
    // the routine's own sets are untouched
    assert.deepEqual(tmpl.exercises.map(x => x.sets.length), LONG().exercises.map(x => x.sets.length));
    const text = ctx.get(`tfStepsText(fr.auto, S.templates.long.exercises).map(s => s.text)`);
    assert.ok(text.length >= 1 && text.every(s => typeof s === 'string' && s.length > 5));
    console.log('       steps: ' + text.join(' · '));
  });

  t.test('fit: F1 floors (60 s compound accessory, 45 s isolation), never below 2 working sets, locked and priority-1 slots untouched', ctx => {
    const r = LONG(); r.exercises[3].rx = { scheme: 'none', priority: 1 }; r.exercises[4].rx = { scheme: 'none', lock: true };
    setup(ctx, r);
    const res = ctx.get(`(fr = fitRoutine(S.templates.long, 30 * 60, 1, 5))`);
    const ids = ctx.get(`S.templates.long.exercises.map(x => x.slotId)`);
    res.auto.steps.filter(s => s.f === 'F1').forEach(s => assert.ok(s.to === 45 || s.to === 60));
    assert.ok(!res.auto.steps.some(s => s.slotId === ids[4] || s.a === ids[4] || s.b === ids[4]), 'locked slot untouched');
    assert.ok(!res.auto.steps.some(s => (s.f === 'F3' || s.f === 'F4') && s.slotId === ids[3]), 'priority 1 never trimmed or dropped');
    const w = ctx.get(`(S.templates.long.capSec = 1800, S.templates.long.auto = fr.auto, newWorkoutFromTemplate(S.templates.long))`);
    w.exercises.forEach(x => assert.ok(x.sets.filter(s => s.type !== 'W').length >= 2, 'min 2 working sets'));
    assert.ok(w.exercises.some(x => x.exId === 'b_squat-barbell') && w.exercises.some(x => x.exId === 'b_bench-press-barbell'));
  });

  t.test('fit: F2 pairs antagonists next to each other and never pairs core before a later squat/hinge', ctx => {
    // rests already at the 45 s floor, so F1 has nothing to give and F2 runs
    const r = { id: 'p', name: 'P', folder: '', exercises: [S_('b_lateral-raise-dumbbell', 3, 12, 45), S_('b_hanging-leg-raise', 3, 12, 45), S_('b_bicep-curl-dumbbell', 3, 12, 45), S_('b_deadlift-barbell', 3, 5, 180), S_('b_triceps-rope-pushdown', 3, 12, 45)] };
    setup(ctx, r);
    const res = ctx.get(`fitRoutine(S.templates.p, tfEstimate(S.templates.p.exercises).sec - 60, 1, 5)`);
    const ids = ctx.get(`S.templates.p.exercises.map(x => x.slotId)`);
    const pair = res.auto.steps.find(s => s.f === 'F2');
    assert.ok(pair, 'a pair was made');
    assert.deepEqual([pair.a, pair.b], [ids[2], ids[4]], 'curl with pushdown');
    assert.ok(!res.auto.steps.some(s => s.f === 'F2' && (s.a === ids[1] || s.b === ids[1])), 'core before the deadlift is not paired');
    ctx.load('A', res.auto);
    const out = ctx.get(`applyAuto(S.templates.p.exercises, A)`);
    const ci = out.findIndex(x => x.slotId === ids[2]);
    assert.equal(out[ci + 1].slotId, ids[4]); assert.ok(out[ci].ss && out[ci].ss === out[ci + 1].ss);
  });

  t.test('fit: ladder exhausted (F5) marks cannotFit and still never drops a main or secondary lift', ctx => {
    setup(ctx);
    const res = ctx.get(`fitRoutine(S.templates.long, 10 * 60, 1, 5)`);
    assert.equal(res.fits, false); assert.equal(res.auto.cannotFit, true);
    ctx.load('A', res.auto);
    const out = ctx.get(`applyAuto(S.templates.long.exercises, A).map(x => x.exId)`);
    ['b_squat-barbell', 'b_bench-press-barbell', 'b_pull-up'].forEach(id => assert.ok(out.includes(id), id));
  });

  t.test('fit: a routine that already fits gets no steps; no cap means no fit is applied', ctx => {
    setup(ctx);
    const res = ctx.get(`fitRoutine(S.templates.long, 3 * 3600, 1, 5)`);
    assert.equal(res.fits, true); assert.equal(res.auto.steps.length, 0);
    ctx.run(`S.templates.long.auto = fitRoutine(S.templates.long, 1800, 1, 5).auto`);
    assert.equal(ctx.get(`composeRoutine(S.templates.long).exercises.length`), 9, 'auto without capSec is ignored');
  });

  t.test('restore: two sessions with ≥ 10 % of the budget spare undo the most recent step', ctx => {
    setup(ctx);
    ctx.run(`S.templates.long.capSec = 2700; S.templates.long.auto = fitRoutine(S.templates.long, 2700, 1, 5).auto; var n0 = S.templates.long.auto.steps.length, last = S.templates.long.auto.steps[n0 - 1];
      var fin = mins => { const w = newWorkoutFromTemplate(S.templates.long); w.exercises.forEach(x => x.sets.forEach(s => { s.done = true; })); w.end = w.start + mins * 60000; finishPlanFields(w); return timefitAfterFinish(w, S.templates.long); };`);
    const a = ctx.get(`fin(38)`); assert.equal(a.changed, true); assert.equal(ctx.get('S.templates.long.auto.spare'), 1);
    const b = ctx.get(`fin(44)`); assert.equal(ctx.get('S.templates.long.auto.spare'), 0, 'less than 10 % spare resets the count');
    ctx.run('fin(30)');
    const c = ctx.get(`fin(30)`);
    assert.deepEqual(c.restored, ctx.get('last'));
    assert.equal(ctx.get('S.templates.long.auto.steps.length'), ctx.get('n0') - 1);
    assert.equal(ctx.get('S.templates.long.auto.spare'), 0);
    // a session that left planned sets undone earns no spare credit
    ctx.run(`var w2 = newWorkoutFromTemplate(S.templates.long); w2.exercises[0].sets.forEach(s => { s.done = true; }); w2.exercises = [w2.exercises[0]]; w2.end = w2.start + 600000; finishPlanFields(w2); timefitAfterFinish(w2, S.templates.long)`);
    assert.equal(ctx.get('S.templates.long.auto.spare'), 0);
    assert.equal(b.changed, true);
  });

  t.test('compose: workouts from routines without a fit are unchanged (kind, blocks, plan estimate added)', ctx => {
    setup(ctx);
    const w = ctx.get(`newWorkoutFromTemplate(S.templates.long)`);
    assert.equal(w.exercises.length, 9); assert.equal(w.kind, undefined); assert.equal(w.blocks, undefined);
    assert.ok(w.plan.estSec > 0); assert.equal(w.plan.capSec, undefined);
    ctx.run(`S.templates.long.kind = 'conditioning'`);
    assert.equal(ctx.get(`newWorkoutFromTemplate(S.templates.long).kind`), 'conditioning');
    assert.equal(ctx.get(`routineMinutes(S.templates.long)`), Math.round(ctx.get(`routineEstSec(S.templates.long)`) / 60));
    assert.ok(strip(w));
  });
};
