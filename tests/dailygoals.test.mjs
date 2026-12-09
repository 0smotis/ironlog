// Phase 2: daily goals and the day log (MASTER_PLAN §3.4).
const SETUP = `var today = dateKey(Date.now()), dow = keyDow(today);`;

export default t => {
  const { assert } = t;

  t.test('daily goals: tick a check goal; the day log records it per goal with a time', ctx => {
    ctx.run(SETUP + `var id = saveDailyGoal({ title: 'Stretch', kind: 'check' }); var g = S.dailyGoals[id];`);
    assert.equal(ctx.get('goalStatus(g, today).done'), false);
    assert.equal(ctx.get('toggleGoal(g, today)'), ctx.get('today'));
    assert.equal(ctx.get('goalStatus(g, today).done'), true);
    const log = ctx.get('S.dailyLog[today]');
    assert.equal(log.id, ctx.get('today')); assert.equal(log.checks[ctx.get('id')].done, true); assert.ok(log.checks[ctx.get('id')].at > 0);
    ctx.run('toggleGoal(g, today)');
    assert.equal(ctx.get('goalStatus(g, today).done'), false, 'ticking again unticks');
  });

  t.test('daily goals: count goals step toward the target, may go over it, and can be set exactly', ctx => {
    ctx.run(SETUP + `var g = S.dailyGoals[saveDailyGoal({ title: 'Protein', kind: 'count', target: 160, unit: 'g', step: 40 })]`);
    ctx.run('stepGoal(g, today, 1); stepGoal(g, today, 1); stepGoal(g, today, 1)');
    assert.deepEqual(ctx.get('goalStatus(g, today)'), { done: false, value: 120, target: 160, pct: 0.75 });
    ctx.run('stepGoal(g, today, 1); stepGoal(g, today, 1)');
    const st = ctx.get('goalStatus(g, today)');
    assert.equal(st.value, 200); assert.equal(st.done, true); assert.equal(st.pct, 1, 'the bar stops at full');
    ctx.run('stepGoal(g, today, -1)'); assert.equal(ctx.get('goalStatus(g, today).value'), 160);
    ctx.run('setGoalValue(g, today, 12.5)'); assert.equal(ctx.get('goalStatus(g, today).value'), 12.5);
    ctx.run('for (let i = 0; i < 5; i++) stepGoal(g, today, -1)'); assert.equal(ctx.get('goalStatus(g, today).value'), 0, 'never below zero');
    ctx.run('toggleGoal(g, today)'); assert.equal(ctx.get('goalStatus(g, today).value'), 160, 'ticking a count goal fills it');
  });

  t.test('daily goals: editing a goal mid-day keeps today\'s log; a new target re-judges done', ctx => {
    ctx.run(SETUP + `var id = saveDailyGoal({ title: 'Water', kind: 'count', target: 8, unit: 'cups' }); var g = S.dailyGoals[id]; setGoalValue(g, today, 6)`);
    ctx.run(`saveDailyGoal({ title: 'Water (cups)', kind: 'count', target: 6, unit: 'cups', step: 1 }, id)`);
    assert.equal(ctx.get('S.dailyGoals[id].title'), 'Water (cups)');
    assert.deepEqual(ctx.get('goalStatus(S.dailyGoals[id], today)'), { done: true, value: 6, target: 6, pct: 1 });
    assert.equal(ctx.get('Object.keys(S.dailyGoals).length'), 1);
  });

  t.test('daily goals: weekday goals only show on their days; null or all 7 days = every day', ctx => {
    ctx.run(SETUP + `var a = saveDailyGoal({ title: 'Today only', kind: 'check', days: [dow] }), b = saveDailyGoal({ title: 'Not today', kind: 'check', days: [(dow + 1) % 7] }),
      c = saveDailyGoal({ title: 'Every day', kind: 'check', days: [0, 1, 2, 3, 4, 5, 6] })`);
    assert.deepEqual(ctx.get('goalsForDay(today).map(g => g.title)'), ['Today only', 'Every day']);
    assert.equal(ctx.get('S.dailyGoals[c].days'), null);
    assert.deepEqual(ctx.get('goalsForDay(addDays(today, 1)).map(g => g.title)'), ['Not today', 'Every day']);
  });

  t.test('daily goals: a body-weight goal ticks itself when a weight is logged today', ctx => {
    ctx.run(SETUP + `var g = S.dailyGoals[saveDailyGoal({ kind: 'bodyweight' })]`);
    assert.equal(ctx.get('g.title'), 'Log body weight');
    assert.equal(ctx.get('goalStatus(g, today).done'), false);
    ctx.run(`S.measurements.entries.push({ id: 'm1', type: 'weight', value: 181.4, date: Date.now() }); derivedReset()`);
    assert.deepEqual(ctx.get('goalStatus(g, today)'), { done: true, auto: true, value: 181.4 });
    assert.equal(ctx.get('toggleGoal(g, today)'), null, 'cannot be unticked while the log exists');
  });

  t.test('daily goals: archive hides a goal but keeps its log; reorder rewrites order', ctx => {
    ctx.run(SETUP + `var a = saveDailyGoal({ title: 'A', kind: 'check' }), b = saveDailyGoal({ title: 'B', kind: 'check' }), c = saveDailyGoal({ title: 'C', kind: 'check' }); toggleGoal(S.dailyGoals[a], today)`);
    assert.deepEqual(ctx.get('dailyGoalList().map(g => g.title)'), ['A', 'B', 'C']);
    ctx.run('moveDailyGoal(c, -1)'); assert.deepEqual(ctx.get('dailyGoalList().map(g => g.title)'), ['A', 'C', 'B']);
    assert.deepEqual(ctx.get('moveDailyGoal(a, -1)'), [], 'first goal cannot move up');
    ctx.run('archiveDailyGoal(a)');
    assert.deepEqual(ctx.get('dailyGoalList().map(g => g.title)'), ['C', 'B']);
    assert.equal(ctx.get('S.dailyLog[today].checks[a].done'), true);
  });

  t.test('daily goals: phone reminders get goal_ ids and skip today when done or not due', ctx => {
    ctx.run(SETUP + `var a = saveDailyGoal({ title: 'Stretch', kind: 'check', remindAt: '20:30' }), b = saveDailyGoal({ title: 'Protein', kind: 'count', target: 100, unit: 'g', step: 25, remindAt: '21:00' }),
      c = saveDailyGoal({ title: 'Off day', kind: 'check', days: [(dow + 3) % 7], remindAt: '07:00' }), d = saveDailyGoal({ title: 'No reminder', kind: 'check' })`);
    let r = ctx.get('goalReminders(today)');
    assert.deepEqual(r.map(x => x.id), ['goal_' + ctx.get('a'), 'goal_' + ctx.get('b'), 'goal_' + ctx.get('c')]);
    assert.deepEqual(r.map(x => x.lastDone), ['', '', ctx.get('today')]);
    assert.equal(r[1].text, '0 / 100 g so far');
    ctx.run('toggleGoal(S.dailyGoals[a], today)');
    assert.equal(ctx.get('goalReminders(today)[0].lastDone'), ctx.get('today'));
    ctx.run(`saveDailyGoal({ title: 'Stretch', kind: 'check', remindAt: 'bad' }, a)`);
    assert.equal(ctx.get('S.dailyGoals[a].remindAt'), undefined);
  });

  t.test('daily goals: merging two copies of the day log keeps the newer entry per goal', ctx => {
    const local = { '2026-12-08': { id: '2026-12-08', checks: { g1: { done: true, at: 200 }, g2: { value: 40, done: false, at: 50 } }, updatedAt: 200 }, '2026-12-09': { id: '2026-12-09', checks: { g1: { done: true, at: 300 } }, updatedAt: 300 } };
    const remote = { '2026-12-08': { id: '2026-12-08', checks: { g1: { done: false, at: 100 }, g2: { value: 80, done: false, at: 90 }, g3: { done: true, at: 10 } }, updatedAt: 100 }, '2026-12-07': { id: '2026-12-07', checks: {}, updatedAt: 1 } };
    ctx.load('L', local); ctx.load('R', remote);
    const m = ctx.get('mergeDailyLogs(L, R)');
    assert.deepEqual(m.merged['2026-12-08'].checks, { g1: { done: true, at: 200 }, g2: { value: 80, done: false, at: 90 }, g3: { done: true, at: 10 } });
    assert.equal(m.merged['2026-12-08'].updatedAt, 200);
    assert.ok(m.merged['2026-12-07'] && m.merged['2026-12-09']);
    assert.deepEqual(m.push.sort(), ['2026-12-08', '2026-12-09']);
  });

  t.test('daily goals: goals and day logs persist in the ext key and come back after a reload', ctx => {
    ctx.run(SETUP + `store.persist = true; var id = saveDailyGoal({ title: 'Walk', kind: 'check' }); save('dailyGoals', id); save('dailyLog', toggleGoal(S.dailyGoals[id], today)); writeLocalNow()`);
    const ext = JSON.parse(ctx.get(`localStorage.getItem('ironlog_ext_v1')`));
    assert.equal(Object.values(ext.dailyGoals)[0].title, 'Walk');
    assert.equal(JSON.parse(ctx.get(`localStorage.getItem('ironlog_v1')`)).dailyGoals, undefined);
    const c2 = t.fresh(); c2.load('E', ext); c2.run(SETUP + 'mergeState(E)');
    assert.equal(c2.get(`goalStatus(dailyGoalList()[0], today).done`), true);
  });
};
