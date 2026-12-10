import { TOTALS, loadBackup, strip } from './helpers.mjs';

export default t => {
  const { assert } = t;
  const sample = t.fixtures.json('v1-sample.json');

  function migrateAndCompare(ctx, backup, label) {
    loadBackup(ctx, backup);
    const before = ctx.get(TOTALS), workoutsBefore = ctx.get('S.workouts');
    const r = ctx.get(`migrate(S)`);
    const after = ctx.get(TOTALS);
    console.log(`       ${label} before: ${JSON.stringify(before)}\n       ${label} after:  ${JSON.stringify(after)}`);
    for (const k of ['workouts', 'xp', 'prs', 'sets', 'streakCurrent', 'streakBest', 'thisWeek', 'wrVolume', 'volume']) assert.equal(after[k], before[k], `${label}: ${k} changed`);
    assert.deepEqual(ctx.get('S.workouts'), workoutsBefore, `${label}: finished workouts were rewritten`);
    return r;
  }

  t.test('migrate: v1 sample keeps workout, XP, PR and streak totals', ctx => {
    const r = migrateAndCompare(ctx, sample, 'sample');
    assert.equal(r.from, 1); assert.equal(r.to, 2);
    assert.equal(ctx.get('S.profile.schemaVersion'), 2);
  });

  t.test('migrate: real backups in tests/fixtures/private keep their totals', ctx => {
    const list = t.fixtures.private();
    if (!list.length) { console.log('       (no private backups: put an exported IronLog backup in tests/fixtures/private/ to run this on real data)'); return; }
    list.forEach(({ name, data }, i) => migrateAndCompare(i ? t.fresh() : ctx, data, name));
  });

  t.test('migrate: slot ids on saved routines and the workout in progress, nothing else touched', ctx => {
    loadBackup(ctx, sample);
    const tBefore = ctx.get('S.templates'), aBefore = ctx.get('S.active');
    const r = ctx.get('migrate(S)');
    const tAfter = ctx.get('S.templates'), aAfter = ctx.get('S.active');
    for (const id of Object.keys(tBefore)) {
      tAfter[id].exercises.forEach((x, i) => { assert.match(x.slotId, /^s/); const { slotId, ...rest } = x; assert.deepEqual(rest, tBefore[id].exercises[i]); });
      const { exercises: a, ...ta } = tAfter[id], { exercises: b, ...tb } = tBefore[id]; assert.deepEqual(ta, tb, 'routine fields changed');
    }
    aAfter.exercises.forEach((x, i) => { assert.ok(x.slotId); const { slotId, ...rest } = x; assert.deepEqual(rest, aBefore.exercises[i]); });
    assert.equal(aAfter.plan, undefined, 'a workout in progress gets no plan');
    const all = new Set(Object.values(tAfter).flatMap(t => t.exercises.map(x => x.slotId)));
    assert.equal(all.size, Object.values(tAfter).reduce((a, t) => a + t.exercises.length, 0), 'slot ids are unique');
    const changed = r.changed.map(c => c.join('/')).sort();
    assert.deepEqual(changed, ['active/main', 'profile/main', 'progression/main', 'settings/main', ...Object.keys(tBefore).map(id => 'templates/' + id)].sort());
  });

  t.test('migrate: idempotent (second run changes nothing)', ctx => {
    loadBackup(ctx, sample);
    ctx.run('migrate(S)');
    const once = ctx.get('S');
    const r2 = ctx.get('migrate(S)');
    assert.deepEqual(r2.changed, []); assert.equal(r2.from, 2);
    assert.deepEqual(ctx.get('S'), once);
  });

  t.test('migrate: v2 collections and settings defaults appear, saved settings are kept', ctx => {
    loadBackup(ctx, sample);
    ctx.run('migrate(S)');
    const S = ctx.get('S');
    for (const k of ['dailyGoals', 'dailyLog', 'mobilityRoutines', 'programs', 'liftStates']) assert.deepEqual(S[k], {}, k);
    assert.equal(S.audit, null); assert.deepEqual(S.progression, { rev: 0, overrides: {}, fatigue: [] });
    assert.equal(S.settings.restDefault, 120); assert.equal(S.settings.xp.set, 6); assert.equal(S.settings.xp.mobility, 15);
    assert.equal(S.settings.restSound, 'gong'); assert.deepEqual(S.settings.plates, [45, 25, 10, 5, 2.5]);
    assert.deepEqual(S.settings.myVideos, { 'b_pull-up': 'https://example.com/pullup' });
    assert.deepEqual(S.settings.autoreg, { on: true, apply: 'auto', checkin: 'smart' });
    assert.deepEqual(S.settings.increments, { upper: 5, lower: 5, dumbbell: 5, machine: 5 });
    assert.deepEqual(S.settings.mobility, { pre: 'ask', post: 'off', guided: true, sound: 'same', vibe: 'same', ticks: 'same' });
    assert.equal(S.settings.effortMode, 'rpe');
    assert.equal(S.settings.home.pinned, 'bw'); assert.equal(S.settings.home.range, '12w');
    const sl = S.settings.home.slides;
    assert.equal(sl[0], 'bw'); assert.equal(sl[1], 'tonnage'); assert.equal(sl[sl.length - 1], 'frequency');
    assert.equal(sl.filter(x => x.startsWith('e1rm:')).length, 3);
    assert.ok(sl.includes('e1rm:b_bench-press-barbell'));
  });

  t.test('migrate: fresh install (nothing stored) migrates cleanly', ctx => {
    const r = ctx.get('migrate(S)');
    assert.equal(r.to, 2); assert.deepEqual(ctx.get('S.settings.home.slides'), ['bw', 'tonnage', 'frequency']);
  });

  t.test('migrate: existing slot ids are kept, missing ones added', ctx => {
    ctx.load('T', { id: 'a', name: 'A', exercises: [{ exId: 'b_push-up', slotId: 'keep-me', sets: [] }, { exId: 'b_pull-up', sets: [] }] });
    ctx.run('S.templates.a = T; migrate(S)');
    const xs = ctx.get('S.templates.a.exercises');
    assert.equal(xs[0].slotId, 'keep-me'); assert.ok(xs[1].slotId && xs[1].slotId !== 'keep-me');
  });

  t.test('import: a v1 backup after migrating replaces v2 collections and migrates again', ctx => {
    loadBackup(ctx, sample); ctx.run('migrate(S)');
    ctx.run(`S.dailyGoals.g = { id: 'g', title: 'Protein' }; S.progression.rev = 4;`);
    ctx.load('BK', sample);
    ctx.run(`mergeState({ ...emptyExt(), ...BK.data }); runMigrate('import')`);
    assert.deepEqual(ctx.get('S.dailyGoals'), {}); assert.equal(ctx.get('S.progression.rev'), 0);
    assert.equal(ctx.get('S.profile.schemaVersion'), 2);
    assert.ok(ctx.get('Object.values(S.templates).every(t => t.exercises.every(x => x.slotId))'));
  });

  t.test('import: a v2 backup round-trips the v2 collections', ctx => {
    loadBackup(ctx, sample); ctx.run('migrate(S); seedRoutines(S)');
    ctx.run(`S.dailyGoals.g = { id: 'g', title: 'Protein', kind: 'count', target: 160 }; S.audit = { rev: 1, answers: { goal: 'hybrid' } };`);
    const exported = ctx.get(`({ app: 'IronLog', version: 2, exported: 'x', data: S })`);
    const b = t.fresh();
    b.load('BK', exported); b.run(`mergeState({ ...emptyExt(), ...BK.data }); runMigrate('import')`);
    assert.deepEqual(b.get('S'), ctx.get('S'));
  });

  t.test('seed: Daily Base is added once as a daily routine; never twice, never over a same-name routine, never back after deleting', (ctx, tt) => {
    loadBackup(ctx, sample);
    ctx.run(`runMigrate('local')`);
    const t = ctx.get('S.templates[DAILY_BASE_ID]');
    assert.ok(t && t.daily && !t.example && t.folder === 'Daily' && t.name === 'Daily Base');
    assert.equal(t.exercises.length, 10);
    assert.ok(ctx.get('S.templates[DAILY_BASE_ID].exercises.every(x => LIB[x.exId] && x.slotId)'), 'every exercise is a built-in');
    assert.deepEqual(ctx.get('S.profile.seeded'), ['daily-base-1']);
    assert.ok(ctx.get('dailyBaseRoutine().exercises.map(x => x.slotId).join()') === t.exercises.map(x => x.slotId).join(), 'fixed slot ids');
    // a second run (or another device) adds nothing
    assert.deepEqual(ctx.get('seedRoutines(S)'), []);
    // deleted by the user: not added back
    ctx.run('delete S.templates[DAILY_BASE_ID]'); ctx.run(`runMigrate('cloud')`);
    assert.equal(ctx.get('S.templates[DAILY_BASE_ID]'), undefined);
    // a routine already named Daily Base (from a changes file) is left alone and no copy is made
    const b = tt.fresh(); loadBackup(b, sample);
    b.run(`S.templates.mine = { id: 'mine', name: 'daily base ', folder: '', exercises: [] }; runMigrate('local')`);
    assert.equal(b.get('Object.values(S.templates).filter(t => t.name.trim().toLowerCase() === "daily base").length'), 1);
    assert.deepEqual(b.get('S.profile.seeded'), ['daily-base-1']);
  });

  t.test('seed: Daily Base fits a short session and leaves training stats alone', ctx => {
    loadBackup(ctx, sample);
    const before = ctx.get(TOTALS);
    ctx.run(`runMigrate('local')`);
    assert.deepEqual(ctx.get(TOTALS), before);
    const min = ctx.get('routineEstSec(S.templates[DAILY_BASE_ID], 1)') / 60;
    assert.ok(min > 8 && min < 25, 'estimate ' + min);
    assert.ok(ctx.get('!!LIB["b_levator-scapulae-stretch"]'));
  });

  t.test('compare: old page engine and new engine agree on totals (--baseline)', (ctx, tt) => {
    const old = tt.baseline(); if (!old) { console.log('       (skipped)'); return; }
    const backups = [{ name: 'sample', data: sample }, ...tt.fixtures.private()];
    for (const { name, data } of backups) {
      const a = tt.fresh(), b = tt.baseline();
      loadBackup(a, data); a.run('migrate(S)'); loadBackup(b, data);
      const na = a.get(TOTALS), ob = b.get(TOTALS);
      console.log(`       ${name} v1 page: ${JSON.stringify(ob)}\n       ${name} v2 page: ${JSON.stringify(na)}`);
      for (const k of ['workouts', 'xp', 'prs', 'sets', 'streakCurrent', 'streakBest', 'thisWeek', 'wrVolume']) assert.equal(na[k], ob[k], `${name}: ${k}`);
      if (na.volume !== ob.volume) console.log(`       ${name}: lifetime volume ${ob.volume} → ${na.volume} (bodyweight lifts now use the bodyweight logged at the time, decision D3)`);
    }
  });
};
