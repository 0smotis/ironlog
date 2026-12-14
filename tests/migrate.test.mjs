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
    assert.deepEqual(S.settings.mobility, { pre: 'ask', post: 'off', screen: 'standard', guided: true, sound: 'same', vibe: 'same', ticks: 'same', lead: 5, switchLead: 5, timer: 'count' });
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
    assert.deepEqual(ctx.get('Object.keys(S.dailyGoals)'), ['seed_daily-base-goal'], 'only the Daily Base goal a fresh import gets'); assert.equal(ctx.get('S.progression.rev'), 0);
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

  t.test('seed: Daily Base moves from the routines to the Mobility tab: a saved flow plus a daily goal with the reminder', (ctx, tt) => {
    loadBackup(ctx, sample);
    // the state the Dec 10 page left: the routine, seeded once, with a reminder
    ctx.run(`S.profile.seeded = ['daily-base-1']; S.templates[DAILY_BASE_ID] = { ...dailyBaseRoutine(1), remindAt: '07:30' }; runMigrate('local')`);
    assert.equal(ctx.get('S.templates[DAILY_BASE_ID]'), undefined, 'no longer a routine');
    assert.equal(ctx.get('Object.values(S.templates).filter(t => t.daily && t.name === "Daily Base").length'), 0);
    const f = ctx.get('S.mobilityRoutines[DAILY_BASE_FLOW_ID]');
    assert.ok(f && f.name === 'Daily Base' && f.context === 'standalone' && !f.builtin);
    assert.ok(ctx.get('mobSavedFlows().some(r => r.id === DAILY_BASE_FLOW_ID)'), 'listed under Saved flows');
    assert.deepEqual(f.steps.map(s => s.exId.slice(2)), ['chin-tucks', 'neck-cars', 'wall-slides', '90-90-hip-switch', 'side-plank', 'side-plank', 'bird-dog', 'single-leg-romanian-deadlift-bodyweight', 'quadruped-wrist-rocks', 'quadruped-wrist-rocks', 'upper-trap-stretch', 'levator-scapulae-stretch']);
    const by = id => f.steps.find(s => s.exId === 'b_' + id);
    assert.deepEqual([by('side-plank').sec, by('side-plank').sides, by('side-plank').reps], [20, 2, undefined], 'side plank: 20 s a side, two rounds');
    assert.deepEqual([by('bird-dog').reps, by('bird-dog').sides], [6, 2]);
    assert.deepEqual([by('single-leg-romanian-deadlift-bodyweight').reps, by('single-leg-romanian-deadlift-bodyweight').sides], [6, 2]);
    assert.deepEqual([by('neck-cars').sec, by('neck-cars').sides], [40, 1], 'neck CARs mention left and right but are one set');
    assert.deepEqual([by('quadruped-wrist-rocks').sides, by('levator-scapulae-stretch').sides, by('upper-trap-stretch').sides], [1, 2, 2]);
    assert.equal(by('chin-tucks').reps, 12); assert.ok(by('chin-tucks').note.includes('Glide'), 'notes come along');
    assert.ok(f.estSec >= 480 && f.estSec <= 900, 'estimate ' + f.estSec);
    const g = ctx.get('S.dailyGoals[DAILY_BASE_GOAL_ID]');
    assert.ok(g && g.kind === 'mobility' && g.title === 'Daily Base' && g.mobility.flowId === 'seed_daily-base-flow' && g.remindAt === '07:30' && g.days === null);
    assert.ok(g.mobility.minMin >= 5 && g.mobility.minMin * 60 < f.estSec);
    assert.equal(ctx.get('goalMobLabel(S.dailyGoals[DAILY_BASE_GOAL_ID])'), 'Daily Base', 'Start runs the flow');
    assert.deepEqual(ctx.get('S.profile.seeded'), ['daily-base-1', 'daily-base-flow-1', 'examples-own-1']);
    assert.deepEqual(ctx.get('seedRoutines(S)'), [], 'a second run (or another device) adds nothing');
    // deleting the flow or goal later: not added back
    ctx.run(`delete S.mobilityRoutines[DAILY_BASE_FLOW_ID]; delete S.dailyGoals[DAILY_BASE_GOAL_ID]; runMigrate('cloud')`);
    assert.equal(ctx.get('S.mobilityRoutines[DAILY_BASE_FLOW_ID]'), undefined);
    assert.equal(ctx.get('S.dailyGoals[DAILY_BASE_GOAL_ID]'), undefined);

    // the user's edits to the routine carry over
    const e = tt.fresh(); loadBackup(e, sample);
    e.run(`S.profile.seeded = ['daily-base-1']; var t = dailyBaseRoutine(1); t.exercises[0].sets = [{ type: 'N', weight: null, reps: 15 }]; t.exercises.pop(); S.templates[t.id] = t; runMigrate('local')`);
    assert.equal(e.get('S.mobilityRoutines[DAILY_BASE_FLOW_ID].steps[0].reps'), 15);
    assert.equal(e.get('S.mobilityRoutines[DAILY_BASE_FLOW_ID].steps.some(s => s.exId === "b_levator-scapulae-stretch")'), false);

    // deleted the routine before: the flow is there to use, but no daily goal
    const d = tt.fresh(); loadBackup(d, sample);
    d.run(`S.profile.seeded = ['daily-base-1']; runMigrate('local')`);
    assert.ok(d.get('!!S.mobilityRoutines[DAILY_BASE_FLOW_ID]')); assert.equal(d.get('S.dailyGoals[DAILY_BASE_GOAL_ID]'), undefined);

    // renamed the routine: it stays a routine, the flow comes from the definition, no goal
    const r = tt.fresh(); loadBackup(r, sample);
    r.run(`S.profile.seeded = ['daily-base-1']; S.templates[DAILY_BASE_ID] = { ...dailyBaseRoutine(1), name: 'Morning' }; runMigrate('local')`);
    assert.equal(r.get('S.templates[DAILY_BASE_ID].name'), 'Morning'); assert.equal(r.get('S.mobilityRoutines[DAILY_BASE_FLOW_ID].steps.length'), 12);
    assert.equal(r.get('S.dailyGoals[DAILY_BASE_GOAL_ID]'), undefined);

    // a new install: the flow and the goal, never the routine; a flow and goal already named Daily Base block the copies
    const n = tt.fresh(); loadBackup(n, sample);
    n.run(`S.mobilityRoutines.mine = { id: 'mine', name: 'daily base', mode: 'express', context: 'standalone', steps: [], estSec: 0 }; runMigrate('local')`);
    assert.equal(n.get('S.templates[DAILY_BASE_ID]'), undefined);
    assert.equal(n.get('S.mobilityRoutines[DAILY_BASE_FLOW_ID]'), undefined, 'own flow named Daily Base kept, no copy');
    assert.equal(n.get('S.dailyGoals[DAILY_BASE_GOAL_ID]'), undefined);
    const n2 = tt.fresh(); loadBackup(n2, sample); n2.run(`runMigrate('local')`);
    assert.ok(n2.get('!!S.mobilityRoutines[DAILY_BASE_FLOW_ID] && !!S.dailyGoals[DAILY_BASE_GOAL_ID] && !S.templates[DAILY_BASE_ID]'));
  });

  t.test('seed: the Daily Base flow runs as a mobility session with its own timing and leaves training stats alone', ctx => {
    loadBackup(ctx, sample);
    const before = ctx.get(TOTALS);
    ctx.run(`runMigrate('local')`);
    assert.deepEqual(ctx.get(TOTALS), before);
    ctx.run(`var f = S.mobilityRoutines[DAILY_BASE_FLOW_ID], w = newWorkoutFromTemplate(flowAsRoutine(f)); flowTagSteps(w.exercises, f.steps); w.kind = 'mobility'`);
    assert.ok(ctx.get('w.exercises.every((x, i) => x.step && x.step.sec === f.steps[i].sec && x.step.sides === f.steps[i].sides)'));
    assert.deepEqual(ctx.get('w.exercises[6].sets.map(s => s.reps)'), [6, 6], 'bird dog: one set a side');
    assert.equal(ctx.get('workoutKind(w)'), 'mobility');
    assert.ok(ctx.get('flowExercises(f, "prep").every(x => x.step)'), 'as a warm-up too');
  });

  t.test('mobility tab: opens on the mode picked there (settings.mobility.screen)', ctx => {
    assert.equal(ctx.get(`mobDefaultMode('standalone')`), 'standard');
    ctx.run(`S.settings.mobility.screen = 'express'`); assert.equal(ctx.get(`mobDefaultMode('standalone')`), 'express');
    assert.equal(ctx.get(`mobDefaultMode('pre')`), 'express', 'pre still follows its own setting (ask → express)');
    ctx.run(`S.settings.mobility.screen = 'nope'`); assert.equal(ctx.get(`mobDefaultMode('standalone')`), 'standard');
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
