// Phase 2: data behind the Home chart carousel (bodyweight trend, weekly series, lift trends, pinned chart setting).
const SETUP = `
  var now = Date.now(), today = dateKey(now);
  var dayAt = (d, h = 9) => { const x = keyToDate(addDays(today, d)); x.setHours(h, 0, 0, 0); return x.getTime(); };
  var bw = (d, v) => { S.measurements.entries.push({ id: 'm' + d + '_' + v, type: 'weight', value: v, date: dayAt(d) }); derivedReset(); };
  var mkW = (id, d, sets, o = {}) => { const s = dayAt(d, o.h ?? 18); const w = { id, name: id, templateId: null, daily: !!o.daily, start: s, end: s + 3600000, notes: '', exercises: [{ exId: o.ex || 'b_bench-press-barbell', notes: '', restSec: 90, ss: 0, sets: sets.map(([weight, reps, type]) => ({ type: type || 'N', weight, reps, rpe: null, done: true, pr: [] })) }] }; if (o.kind) w.kind = o.kind; if (o.completion != null) w.completion = o.completion; S.workouts[id] = w; derivedReset(); return w; };
`;

export default t => {
  const { assert } = t;

  t.test('trends: bodyweight trend keeps the range, averages same-day logs, and reports a weekly rate', ctx => {
    ctx.run(SETUP + `bw(-30, 190); bw(-27, 186); bw(-20, 185); bw(-13, 184); bw(-6, 183); bw(-6, 182); bw(0, 182)`);
    const tr = ctx.get(`bwTrend('4w', now)`);
    assert.equal(tr.points.length, 5, 'the 30-day-old entry is outside 4 weeks; two logs on one day are one point');
    assert.equal(tr.points[3].y, 182.5);
    assert.ok(tr.ratePerWeek < -0.8 && tr.ratePerWeek > -1.3, 'about −1 lb a week, got ' + tr.ratePerWeek);
    assert.equal(tr.latest.value, 182);
    assert.equal(tr.change, -4);
    assert.equal(tr.ema7.length, tr.points.length);
    assert.ok(tr.ema7[0].y > tr.points[0].y, 'the average is settled by older history (190 lb)');
    assert.equal(tr.goal, null);
    ctx.run(`S.goals.g = { id: 'g', type: 'bodyweight', target: 175, done: false, createdAt: 1 }`);
    assert.equal(ctx.get(`bwTrend('4w', now).goal.target`), 175);
    assert.equal(ctx.get(`bwTrend('1y', now).points.length`), 6);
  });

  t.test('trends: no or one bodyweight log gives no rate; settings body weight still answers bodyWeightAt', ctx => {
    ctx.run(SETUP);
    let tr = ctx.get(`bwTrend('12w', now)`);
    assert.deepEqual([tr.points.length, tr.ratePerWeek, tr.latest], [0, null, null]);
    ctx.run('bw(-2, 170)'); tr = ctx.get(`bwTrend('12w', now)`);
    assert.deepEqual([tr.points.length, tr.ratePerWeek, tr.change], [1, null, null]);
    ctx.run('bw(3, 150)'); tr = ctx.get(`bwTrend('12w', now)`);
    assert.deepEqual([tr.points.length, tr.latest.value], [1, 170], 'an entry dated after today is left out of the trend');
  });

  t.test('trends: weekly tonnage and frequency leave out mobility; frequency leaves out dailies; completion averages per week', ctx => {
    ctx.run(SETUP + `mkW('a', 0, [[100, 10]]); mkW('b', 0, [[50, 10]], { kind: 'mobility' }); mkW('c', 0, [[10, 10]], { daily: true, completion: 1 }); mkW('d', -7, [[200, 5]], { completion: 0.5 }); mkW('e', -7, [[200, 5]], { completion: 1 })`);
    const ton = ctx.get(`weeklySeries('tonnage', '4w', now)`), fr = ctx.get(`weeklySeries('frequency', '4w', now)`), co = ctx.get(`weeklySeries('completion', '4w', now)`);
    assert.equal(ton.length, 4); assert.equal(fr.length, 4);
    const wk = ctx.get('startOfWeek(now)'), prev = ctx.get('startOfWeek(dayAt(-7))');
    const at = (s, x) => s.find(p => p.x === x);
    assert.equal(at(ton, wk).y, 1100, 'bench 1000 + daily 100; mobility left out');
    assert.equal(at(fr, wk).y, 1, 'daily routine and mobility do not count toward the weekly target');
    assert.equal(at(co, prev).y, 75); assert.equal(at(co, prev).n, 2);
    assert.equal(ctx.get(`weeklySeries('tonnage', '1y', now).length`), 52);
    assert.ok(ctx.get(`(() => { const w = weekStarts('6m', now); return w.every((x, i) => !i || x > w[i - 1]) && w.length === 26; })()`));
  });

  t.test('trends: week starts follow the week-start setting', ctx => {
    ctx.run(SETUP + `S.settings.weekStart = 0`);
    assert.equal(ctx.get(`new Date(weekStarts('4w', now)[0]).getDay()`), 0);
    ctx.run(`S.settings.weekStart = 1`);
    assert.equal(ctx.get(`new Date(weekStarts('4w', now)[3]).getDay()`), 1);
  });

  t.test('trends: lift trend gives best est. 1RM and volume per session, warm-ups excluded, one point per day', ctx => {
    ctx.run(SETUP + `mkW('x', -14, [[45, 10, 'W'], [100, 5], [110, 3]]); mkW('y', -7, [[120, 5]], { h: 8 }); mkW('z', -7, [[90, 10]], { h: 19 }); mkW('old', -200, [[300, 1]])`);
    const tr = ctx.get(`liftTrend('b_bench-press-barbell', rangeStart('12w', now))`);
    assert.equal(tr.length, 2);
    assert.equal(tr[0].best, Math.round(110 * (1 + 3 / 30) * 10) / 10);
    assert.equal(tr[0].vol, 45 * 10 + 500 + 330);
    assert.equal(tr[1].best, 140, '120×5 and 90×10 (both 140 e1RM) on one day → one point');
    assert.equal(tr[1].vol, 600 + 900);
    assert.equal(ctx.get(`liftMetric(exById('b_plank'))`), 'hold');
    assert.equal(ctx.get(`liftMetric(exById('b_push-up'))`), 'reps', 'plain bodyweight moves chart best reps');
    assert.equal(ctx.get(`liftMetric(exById('b_weighted-dip'))`), 'e1rm');
  });

  t.test('trends: the pinned chart and Home settings survive a save and reload', ctx => {
    ctx.run(`store.persist = true; S.settings.home.pinned = 'e1rm:b_squat-barbell'; S.settings.home.range = '6m'; S.settings.home.cal = 'month'; save('settings', 'main'); writeLocalNow()`);
    const v1 = JSON.parse(ctx.get(`localStorage.getItem('ironlog_v1')`));
    const c2 = t.fresh(); c2.load('V', v1); c2.run('mergeState(V)');
    assert.deepEqual(c2.get('[S.settings.home.pinned, S.settings.home.range, S.settings.home.cal]'), ['e1rm:b_squat-barbell', '6m', 'month']);
    c2.run(`mergeState({ settings: { home: { pinned: null } } })`);
    assert.equal(c2.get('S.settings.home.pinned'), null, 'unpinned stays unpinned');
    assert.equal(c2.get('S.settings.home.range'), '12w');
  });
};
