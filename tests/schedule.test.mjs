import { routine } from './helpers.mjs';

// Phase 2: the weekly plan (programs), the calendar's day states and today's training focus.
// Dates are built relative to "today" inside the context, so the tests pass on any day and in any time zone.
const SETUP = `
  var today = dateKey(Date.now()), dow = k => keyDow(k);
  var at = (k, h = 18, m = 0) => { const d = keyToDate(k); d.setHours(h, m, 0, 0); return d.getTime(); };
  var mkW = (id, k, o = {}) => { const s = at(k, o.h ?? 18, o.m ?? 0); const w = { id, name: o.name || 'W ' + id, templateId: o.t ?? null, daily: !!o.daily, start: s, end: o.end ?? s + 3600000, notes: '', exercises: [{ exId: 'b_bench-press-barbell', notes: '', restSec: 90, ss: 0, sets: [{ type: 'N', weight: 100, reps: 5, rpe: null, done: true, pr: [] }] }] }; if (o.kind) w.kind = o.kind; S.workouts[id] = w; derivedReset(); return w; };
`;

export default t => {
  const { assert } = t;
  const setup = ctx => {
    ['A', 'B', 'C'].forEach(id => { ctx.load('R', routine(id, ['b_squat-barbell', 'b_bench-press-barbell'], 3)); ctx.run(`S.templates[R.id] = R`); });
    ctx.run(SETUP);
  };

  t.test('schedule: weekday plan puts routines on their weekdays, from today on; other days are rest', ctx => {
    setup(ctx);
    ctx.run(`ids = upsertManualProgram({ mode: 'weekday', map: { [dow(today)]: 'A', [dow(addDays(today, 2))]: 'B' } })`);
    assert.equal(ctx.get('ids.length'), 1);
    const r = ctx.get(`scheduleRange(addDays(today, -3), addDays(today, 6))`), k = d => ctx.get(`addDays(today, ${d})`);
    assert.equal(r[k(0)].state, 'scheduled'); assert.equal(r[k(0)].plannedId, 'A');
    assert.equal(r[k(2)].state, 'scheduled'); assert.equal(r[k(2)].plannedId, 'B');
    assert.equal(r[k(1)].state, 'rest');
    assert.equal(r[k(-1)].state, 'none', 'the plan starts today: earlier days are not turned into misses');
    assert.equal(ctx.get(`scheduleRange(addDays(today, 7), addDays(today, 7))[addDays(today, 7)].plannedId`), 'A', 'repeats every week');
  });

  t.test('schedule: past planned days with no training are missed; logged days show what was logged', ctx => {
    setup(ctx);
    ctx.run(`upsertManualProgram({ mode: 'weekday', map: { 0: 'A', 1: 'A', 2: 'A', 3: 'A', 4: 'A', 5: 'A', 6: 'A' } }); activeProgram().startDate = addDays(today, -7);
      mkW('w1', addDays(today, -2), { t: 'B' }); mkW('w2', addDays(today, -3), { daily: true, t: 'C' })`);
    const r = ctx.get(`scheduleRange(addDays(today, -4), addDays(today, -1))`), k = d => ctx.get(`addDays(today, ${d})`);
    assert.equal(r[k(-1)].state, 'missed');
    assert.equal(r[k(-2)].state, 'done'); assert.deepEqual(r[k(-2)].workouts.map(w => w.id), ['w1']);
    assert.equal(r[k(-3)].state, 'done', 'a daily routine still shows as logged');
    assert.equal(r[k(-3)].missedTraining, true, '…but the planned training was missed');
    assert.equal(r[k(-4)].state, 'missed');
  });

  t.test('schedule: past days list exactly the workouts History shows (shared day map), several per day, start day wins', ctx => {
    setup(ctx);
    ctx.run(`mkW('a', addDays(today, -1), { h: 7 }); mkW('b', addDays(today, -1), { h: 19 });
      var late = mkW('c', addDays(today, -2), { h: 23, m: 30, end: at(addDays(today, -1), 0, 40) })`);
    const r = ctx.get(`scheduleRange(addDays(today, -3), today)`), dm = ctx.get('dayMap()');
    Object.keys(r).forEach(k => assert.deepEqual(r[k].workouts.map(w => w.id), (dm[k] || []).map(w => w.id)));
    assert.equal(r[ctx.get('addDays(today, -1)')].workouts.length, 2);
    assert.deepEqual(r[ctx.get('addDays(today, -2)')].workouts.map(w => w.id), ['c'], 'a workout past midnight belongs to the day it started');
    assert.equal(r[ctx.get('today')].state, 'none');
  });

  t.test('schedule: rotation runs in order on training days; finishing advances the cursor; a missed day slides', ctx => {
    setup(ctx);
    ctx.run(`upsertManualProgram({ mode: 'rotation', days: [0, 1, 2, 3, 4, 5, 6], order: ['A', 'B', 'C'], cursor: 0 })`);
    const plan = () => [0, 1, 2, 3].map(d => ctx.get(`scheduleRange(today, addDays(today, 3))[addDays(today, ${d})].plannedId`));
    assert.deepEqual(plan(), ['A', 'B', 'C', 'A']);
    // nothing done today: tomorrow still gets B only after A is done (a missed day slides, nothing is skipped)
    ctx.run(`var w = mkW('r1', today, { t: 'A' }); var pid = programOnFinish(w)`);
    assert.equal(ctx.get('pid'), ctx.get('activeProgram().id'));
    assert.equal(ctx.get('w.programId'), ctx.get('activeProgram().id'));
    assert.equal(ctx.get('activeProgram().schedule.cursor'), 1);
    const r = ctx.get(`scheduleRange(today, addDays(today, 2))`);
    assert.equal(r[ctx.get('today')].state, 'done');
    assert.equal(r[ctx.get('addDays(today, 1)')].plannedId, 'B');
    assert.equal(r[ctx.get('addDays(today, 2)')].plannedId, 'C');
  });

  t.test('schedule: rotation on chosen weekdays only; finishing a later routine out of turn moves the cursor past it', ctx => {
    setup(ctx);
    ctx.run(`var td = [dow(today), dow(addDays(today, 2)), dow(addDays(today, 4))]; upsertManualProgram({ mode: 'rotation', days: td, order: ['A', 'B', 'C'], cursor: 1 })`);
    const r = ctx.get(`scheduleRange(today, addDays(today, 4))`), k = d => ctx.get(`addDays(today, ${d})`);
    assert.equal(r[k(0)].plannedId, 'B'); assert.equal(r[k(1)].state, 'rest'); assert.equal(r[k(2)].plannedId, 'C'); assert.equal(r[k(4)].plannedId, 'A');
    ctx.run(`programOnFinish(mkW('x', today, { t: 'C' }))`);
    assert.equal(ctx.get('activeProgram().schedule.cursor'), 0);
    ctx.run(`programOnFinish(mkW('y', today, { t: null }))`);
    assert.equal(ctx.get('activeProgram().schedule.cursor'), 0, 'an empty workout is not a program workout');
  });

  t.test('schedule: skip, move and plan-a-day overrides; a moved rotation session does not repeat', ctx => {
    setup(ctx);
    ctx.run(`upsertManualProgram({ mode: 'weekday', map: { [dow(today)]: 'A' } }); setDayOverride(today, { skip: true })`);
    let r = ctx.get(`scheduleRange(today, today)[today]`);
    assert.equal(r.state, 'rest'); assert.equal(r.skipped, true);
    ctx.run(`setDayOverride(today, null); moveSession(today, addDays(today, 1))`);
    r = ctx.get(`scheduleRange(today, addDays(today, 1))`);
    assert.equal(r[ctx.get('today')].state, 'rest'); assert.equal(r[ctx.get('addDays(today, 1)')].plannedId, 'A');
    ctx.run(`setDayOverride(addDays(today, 3), { templateId: 'C' })`);
    assert.equal(ctx.get(`scheduleRange(addDays(today, 3), addDays(today, 3))[addDays(today, 3)].plannedId`), 'C');
    assert.ok(ctx.get(`activeProgram().templateIds.includes('C')`));
    // rotation: move today's A to tomorrow → tomorrow A, the day after B (A took its turn)
    ctx.run(`activeProgram().overrides = {}; upsertManualProgram({ mode: 'rotation', days: [0, 1, 2, 3, 4, 5, 6], order: ['A', 'B'], cursor: 0 }); var mv = moveSession(today, addDays(today, 1))`);
    assert.equal(ctx.get('mv.length'), 1);
    r = ctx.get(`scheduleRange(today, addDays(today, 2))`);
    assert.equal(r[ctx.get('today')].state, 'rest');
    assert.equal(r[ctx.get('addDays(today, 1)')].plannedId, 'A');
    assert.equal(r[ctx.get('addDays(today, 2)')].plannedId, 'B');
  });

  t.test('schedule: a deleted routine shows as missing; replanning keeps one active program and drops past overrides', ctx => {
    setup(ctx);
    ctx.run(`upsertManualProgram({ mode: 'weekday', map: { [dow(today)]: 'A' } }); activeProgram().overrides[addDays(today, -3)] = { skip: true }; delete S.templates.A`);
    assert.equal(ctx.get(`scheduleRange(today, today)[today].missing`), true);
    assert.deepEqual(ctx.get('todayFocus()'), { state: 'scheduled', templateId: 'A', missing: true });
    ctx.run(`S.programs.gen = { id: 'gen', source: 'generator', active: true, updatedAt: 1, schedule: { mode: 'weekday', map: {} }, templateIds: [] };
      upsertManualProgram({ mode: 'weekday', map: { [dow(today)]: 'B' } })`);
    assert.equal(ctx.get('Object.values(S.programs).filter(p => p.active).length'), 1);
    assert.equal(ctx.get('S.programs.gen.active'), false, 'the other program is paused, not deleted');
    assert.deepEqual(ctx.get('Object.keys(activeProgram().overrides)'), []);
    assert.equal(ctx.get('Object.values(S.programs).filter(p => p.source === "manual").length'), 1, 'the manual program is reused');
  });

  t.test('schedule: today focus is done by the planned routine or any training session; daily routines and mobility do not count', ctx => {
    setup(ctx);
    assert.deepEqual(ctx.get('todayFocus()'), { state: 'noplan' });
    ctx.run(`upsertManualProgram({ mode: 'weekday', map: { [dow(today)]: 'A' } })`);
    assert.equal(ctx.get('todayFocus().state'), 'scheduled');
    ctx.run(`mkW('d', today, { daily: true, t: 'C' }); mkW('m', today, { kind: 'mobility' })`);
    assert.equal(ctx.get('todayFocus().state'), 'scheduled');
    ctx.run(`mkW('s', today, { t: 'B' })`);
    const f = ctx.get('todayFocus()');
    assert.equal(f.state, 'done'); assert.equal(f.templateId, 'A'); assert.equal(f.workout.id, 's');
    ctx.run(`setDayOverride(addDays(today, 1), { skip: true })`);
    assert.equal(ctx.get('nextPlanned(today, 14).plannedId'), 'A');
  });

  t.test('schedule: day keys step correctly across daylight-saving changes and month ends', ctx => {
    ctx.run(SETUP);
    const seq = (from, n) => ctx.get(`Array.from({ length: ${n} }, (_, i) => addDays('${from}', i))`);
    assert.deepEqual(seq('2026-03-07', 3), ['2026-03-07', '2026-03-08', '2026-03-09']);
    assert.deepEqual(seq('2026-10-31', 3), ['2026-10-31', '2026-11-01', '2026-11-02']);
    assert.deepEqual(seq('2028-02-28', 3), ['2028-02-28', '2028-02-29', '2028-03-01']);
    assert.equal(ctx.get(`addDays('2026-01-01', -1)`), '2025-12-31');
    assert.equal(ctx.get(`keyDow('2026-12-08')`), 2);
  });

  t.test('schedule: plan and overrides survive a save and reload (ext storage), and the v1 key never holds them', ctx => {
    setup(ctx);
    ctx.run(`store.persist = true; upsertManualProgram({ mode: 'rotation', days: [1, 3, 5], order: ['A', 'B'], cursor: 1 }).forEach(id => save('programs', id)); writeLocalNow()`);
    const ext = JSON.parse(ctx.get(`localStorage.getItem('ironlog_ext_v1')`)), v1 = JSON.parse(ctx.get(`localStorage.getItem('ironlog_v1')`));
    assert.equal(Object.values(ext.programs)[0].schedule.cursor, 1);
    assert.equal(v1.programs, undefined);
    const c2 = t.fresh(); c2.load('E', ext); c2.run('mergeState(E)');
    assert.deepEqual(c2.get('activeProgram().schedule.order'), ['A', 'B']);
  });
};
