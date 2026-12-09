import { loadBackup } from './helpers.mjs';

// a stand-in for the artifact database: collection(c).limit(n).get() and doc('c/id').set/delete
function fakeDb(docs, opts = {}) {
  const writes = [];
  const deepFreeze = o => { if (o && typeof o === 'object') { Object.values(o).forEach(deepFreeze); Object.freeze(o); } return o; };
  return {
    writes,
    collection: c => ({ limit: () => ({ get: async () => {
      if ((opts.fail || []).includes(c)) throw new Error('read failed: ' + c);
      const list = Object.entries(docs[c] || {}).map(([id, data]) => ({ id, exists: true, data: () => deepFreeze(JSON.parse(JSON.stringify(data))) }));
      return { empty: !list.length, docs: list };
    } }) }),
    doc: key => ({ set: async d => { writes.push(['set', key, d]); }, delete: async () => { writes.push(['delete', key]); } }),
  };
}

export default t => {
  const { assert } = t;
  const sample = t.fixtures.json('v1-sample.json');

  t.test('store: nothing is persisted before openPersist(); then everything pending is written', ctx => {
    ctx.load('BK', sample); ctx.run(`localStorage.setItem(LS_KEY, JSON.stringify(BK.data))`);
    const raw = ctx.run(`localStorage.getItem(LS_KEY)`);
    ctx.run(`mergeState(JSON.parse(localStorage.getItem(LS_KEY))); runMigrate('local')`);
    ctx.flushTimers();
    assert.equal(ctx.run(`localStorage.getItem(LS_KEY)`), raw, 'v1 data untouched before persistence opens');
    assert.equal(ctx.run(`localStorage.getItem(LS_EXT_KEY)`), null);
    assert.ok(ctx.run(`store.pending.size`) > 0);
    ctx.run('openPersist()'); ctx.flushTimers();
    const v1 = JSON.parse(ctx.run(`localStorage.getItem(LS_KEY)`)), ext = JSON.parse(ctx.run(`localStorage.getItem(LS_EXT_KEY)`));
    assert.deepEqual(Object.keys(v1), ['settings', 'exercises', 'templates', 'workouts', 'measurements', 'goals', 'profile', 'active']);
    assert.deepEqual(Object.keys(ext), ['dailyGoals', 'dailyLog', 'mobilityRoutines', 'programs', 'liftStates', 'audit', 'progression']);
    assert.equal(v1.profile.schemaVersion, 2);
    assert.deepEqual(v1.workouts, sample.data.workouts, 'finished workouts stored exactly as before');
  });

  t.test('store: pre-migration copy of the v1 data is made once', ctx => {
    ctx.load('BK', sample); ctx.run(`localStorage.setItem(LS_KEY, JSON.stringify(BK.data))`);
    const raw = ctx.run(`localStorage.getItem(LS_KEY)`);
    ctx.run(`mergeState(JSON.parse(localStorage.getItem(LS_KEY))); runMigrate('local')`);
    assert.equal(ctx.run(`localStorage.getItem(LS_PRE_V2_KEY)`), raw);
    assert.equal(ctx.run(`preV2Copy()`), 'exists');
  });

  t.test('store: storage full during the pre-migration copy does not stop the migration', ctx => {
    ctx.load('BK', sample); ctx.run(`localStorage.setItem(LS_KEY, JSON.stringify(BK.data)); mergeState(BK.data)`);
    ctx.run(`var toast = () => {}; localStorage.setItem = (k) => { throw new Error('QuotaExceededError') }`);
    assert.equal(ctx.run(`preV2Copy()`), 'full');
    ctx.run(`runMigrate('local')`);
    assert.equal(ctx.get('S.profile.schemaVersion'), 2);
    assert.ok(ctx.timers.length >= 1, 'a toast is scheduled');
  });

  t.test('store: reload from local storage gives the same state and a no-op migration', ctx => {
    loadBackup(ctx, sample); ctx.run(`runMigrate('local'); openPersist()`); ctx.flushTimers();
    ctx.run(`S.dailyGoals.g1 = { id: 'g1', title: 'Water', kind: 'check' }; save('dailyGoals', 'g1')`); ctx.flushTimers();
    const state = ctx.get('S'), v1 = ctx.run(`localStorage.getItem(LS_KEY)`), ext = ctx.run(`localStorage.getItem(LS_EXT_KEY)`);
    const b = t.fresh();
    b.load('A', v1); b.load('B', ext);
    b.run(`localStorage.setItem(LS_KEY, A); localStorage.setItem(LS_EXT_KEY, B); mergeState(JSON.parse(localStorage.getItem(LS_KEY))); mergeState(JSON.parse(localStorage.getItem(LS_EXT_KEY)))`);
    const r = b.get(`runMigrate('local')`);
    assert.deepEqual(r.changed, []);
    assert.deepEqual(b.get('S'), state);
  });

  t.test('store: the v1 key still loads in a v1-style mergeState (rollback)', ctx => {
    loadBackup(ctx, sample); ctx.run(`runMigrate('local'); openPersist(); S.dailyGoals.x = { id: 'x' }; save('dailyGoals', 'x')`); ctx.flushTimers();
    const v1 = JSON.parse(ctx.run(`localStorage.getItem(LS_KEY)`));
    assert.equal(v1.dailyGoals, undefined, 'v2 collections never go into the v1 key');
    // the old page copies documents whole, so fields added inside v1 documents survive a round trip through it
    const DEFAULT = { units: 'lbs', xp: {} };
    const oldMerged = { ...DEFAULT, ...v1.settings, xp: { ...DEFAULT.xp, ...(v1.settings.xp || {}) } };
    assert.deepEqual(oldMerged.home, v1.settings.home);
    assert.ok(Object.values(v1.templates).every(t => t.exercises.every(x => x.slotId)));
  });

  t.test('store: cloud load reads all collections in parallel, thaws frozen docs and migrates', async ctx => {
    const docs = { settings: { main: sample.data.settings }, profile: { main: sample.data.profile }, measurements: { main: sample.data.measurements }, active: {}, templates: sample.data.templates, workouts: sample.data.workouts, goals: sample.data.goals, exercises: sample.data.exercises };
    ctx.__db = fakeDb(docs, { fail: ['liftStates'] });
    ctx.run(`openPersist(); store.db = __db; S.liftStates.b_x = { id: 'b_x', scheme: 'double' }`);
    await ctx.run('loadFromDb()');
    assert.equal(ctx.get('S.profile.schemaVersion'), 2);
    assert.ok(ctx.get('Object.values(S.templates).every(t => t.exercises.every(x => x.slotId))'));
    assert.deepEqual(ctx.get('S.liftStates'), { b_x: { id: 'b_x', scheme: 'double' } }, 'a v2 collection that failed to load is kept');
    ctx.run(`S.templates.t_push.name = 'edited'`); assert.equal(ctx.get('S.templates.t_push.name'), 'edited', 'thawed (editable)');
    await new Promise(r => setTimeout(r, 0)); await ctx.run(`Promise.all(Object.values(store.queue))`);
    const keys = ctx.__db.writes.map(w => w[1]);
    assert.ok(keys.includes('profile/main') && keys.includes('progression/main') && keys.includes('templates/t_push'));
    assert.ok(!keys.some(k => k.startsWith('workouts/')), 'no finished workout is rewritten');
  });

  t.test('store: first cloud run pushes v2 collections too', async ctx => {
    loadBackup(ctx, sample); ctx.run(`runMigrate('local'); openPersist(); S.programs.p1 = { id: 'p1', name: 'Linear 5x5' }`);
    ctx.__db = fakeDb({});
    ctx.run('store.db = __db'); await ctx.run('loadFromDb()'); await ctx.run(`Promise.all(Object.values(store.queue))`);
    const keys = ctx.__db.writes.map(w => w[1]);
    assert.ok(keys.includes('programs/p1') && keys.includes('progression/main'));
  });

  t.test('store: save() while closed keeps only the key; the written data is the latest', ctx => {
    ctx.run(`S.goals.a = { id: 'a', target: 1 }; save('goals', 'a'); S.goals.a.target = 2; save('goals', 'a')`);
    assert.equal(ctx.run('store.pending.size'), 1);
    ctx.__db = fakeDb({}); ctx.run('store.db = __db; openPersist()');
    return ctx.run(`Promise.all(Object.values(store.queue))`).then(() => assert.deepEqual(JSON.parse(JSON.stringify(ctx.__db.writes)), [['set', 'goals/a', { id: 'a', target: 2 }]]));
  });
};
