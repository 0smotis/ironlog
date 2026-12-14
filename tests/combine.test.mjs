// Dec 14 additions: combining routines and workouts (domain/bulk.js), example routines as your own (core/migrate.js),
// editable ready-made flows, "my Standard" pins and the runner's countdown settings (domain/mobility.js).
const ex = (exId, ss = 0, slotId = exId) => ({ exId, slotId, notes: '', restSec: 90, ss, sets: [{ type: 'N', weight: 100, reps: 5 }] });

export default t => {
  const { assert } = t;

  t.test('combine routines: exercises in order with fresh slot ids; supersets stay apart; blocks follow their exercises', ctx => {
    ctx.load('A', { id: 'a', name: 'Push', folder: 'PPL', exercises: [ex('b_bench-press-barbell'), ex('b_push-up', 1, 'p1'), ex('b_dip-chest', 1, 'p2')], mobility: { pre: 'auto' } });
    ctx.load('B', { id: 'b', name: 'Pull', folder: 'PPL', exercises: [ex('b_pull-up', 1, 'q1'), ex('b_face-pull', 1, 'q2'), ex('b_plank', 0, 'q3')], blocks: [{ id: 'bk', kind: 'circuit', rounds: 3, slotIds: ['q3'] }], capSec: 2700, auto: { steps: [] }, daily: true, mobility: { post: null } });
    ctx.run(`T = combineRoutines([A, B], { now: 5 })`);
    const T = ctx.get('T');
    assert.equal(T.name, 'Push + Pull'); assert.equal(T.folder, 'PPL', 'shared folder kept');
    assert.deepEqual(T.exercises.map(x => x.exId.slice(2)), ['bench-press-barbell', 'push-up', 'dip-chest', 'pull-up', 'face-pull', 'plank']);
    const ss = T.exercises.map(x => x.ss);
    assert.equal(ss[1], ss[2]); assert.equal(ss[3], ss[4]); assert.notEqual(ss[2], ss[3], 'two neighbouring groups never merge'); assert.equal(ss[0], 0);
    assert.equal(new Set(T.exercises.map(x => x.slotId)).size, 6); assert.ok(!T.exercises.some(x => ['p1', 'q3'].includes(x.slotId)), 'fresh slot ids');
    assert.equal(T.blocks.length, 1); assert.deepEqual(T.blocks[0].slotIds, [T.exercises[5].slotId]); assert.notEqual(T.blocks[0].id, 'bk');
    assert.equal(T.capSec, undefined); assert.equal(T.auto, undefined); assert.equal(T.daily, undefined);
    assert.deepEqual(T.mobility, { pre: 'auto', post: null });
    assert.equal(ctx.get('A.exercises[1].slotId'), 'p1', 'originals untouched');
    ctx.run(`B.folder = 'Other'; T2 = combineRoutines([A, B], { name: ' Upper ' })`);
    assert.equal(ctx.get('T2.folder'), ''); assert.equal(ctx.get('T2.name'), 'Upper');
    assert.equal(ctx.get('newWorkoutFromTemplate(T).exercises.length'), 6, 'a combined routine starts like any other');
  });

  t.test('combine workouts: one session from first start to last finish, XP kept, plan dropped, mobility drills stay out of volume', ctx => {
    ctx.run(`const d = Date.now() - 86400e3;
      S.workouts = {
        w1: { id: 'w1', name: 'Push', templateId: 't1', start: d, end: d + 3000e3, notes: 'felt good', xp: 120, xpBonus: 0, plan: { exercises: [] }, completion: 0.8, status: 'partial',
              exercises: [{ exId: 'b_bench-press-barbell', slotId: 's1', ss: 0, sets: [{ type: 'N', weight: 135, reps: 5, done: true, doneAt: d + 600e3, pr: [] }] }] },
        w2: { id: 'w2', name: 'Stretch', kind: 'mobility', start: d + 3600e3, end: d + 4200e3, xp: 30, xpBonus: 0,
              exercises: [{ exId: 'b_couch-stretch', slotId: 's1', role: 'mobility', ss: 0, sets: [{ type: 'N', weight: null, reps: 60, done: true, doneAt: d + 3700e3, pr: [] }] }] } };
      W = combineWorkouts([S.workouts.w2, S.workouts.w1], {})`);
    const W = ctx.get('W');
    assert.equal(W.id, 'w1'); assert.equal(W.name, 'Push + Stretch'); assert.equal(W.kind, undefined, 'lifting + mobility stays a strength session');
    assert.equal(W.end - W.start, 4200e3); assert.equal(W.xp, 150); assert.equal(W.templateId, 't1');
    assert.equal(W.plan, undefined); assert.equal(W.completion, undefined); assert.equal(W.status, undefined);
    assert.deepEqual(W.exercises.map(x => x.exId), ['b_bench-press-barbell', 'b_couch-stretch']);
    assert.notEqual(W.exercises[0].slotId, W.exercises[1].slotId, 'duplicate slot ids from two sessions are replaced');
    assert.equal(W.exercises[1].role, 'mobility'); assert.equal(W.notes, 'felt good'); assert.deepEqual(W.combinedFrom, ['w1', 'w2']);
    ctx.run(`delete S.workouts.w2; S.workouts.w1 = W`);
    assert.equal(ctx.get('workoutStats(S.workouts.w1).volume'), 675, 'only the bench press counts as volume');
    assert.equal(ctx.get('combineWorkouts([S.workouts.w1], {})'), null, 'needs two');
    ctx.run(`M = combineWorkouts([{ id: 'm1', name: 'A', kind: 'mobility', start: 1, end: 2, exercises: [] }, { id: 'm2', name: 'B', kind: 'mobility', start: 3, end: 4, exercises: [] }])`);
    assert.equal(ctx.get('M.kind'), 'mobility');
  });

  t.test('examples: become your own unorganized routines once, with their ids; hidden ones stay hidden; no duplicates', ctx => {
    ctx.run(`S.profile.seeded = ['daily-base-1', 'daily-base-flow-1']; S.profile.hiddenEx = ['ex_push-a']; S.templates = { 'ex_pull-a': { id: 'ex_pull-a', name: 'My Pull', folder: 'Mine', exercises: [] } }; runMigrate('local')`);
    const all = ctx.get('exampleTemplates().map(t => t.id)');
    assert.equal(ctx.get(`S.templates['ex_push-a']`), undefined, 'hidden stays hidden');
    assert.equal(ctx.get(`S.templates['ex_pull-a'].name`), 'My Pull', 'an example already copied is left alone');
    const conv = all.filter(id => !['ex_push-a', 'ex_pull-a'].includes(id));
    assert.ok(conv.length > 20);
    assert.ok(ctx.get(`${JSON.stringify(conv)}.every(id => { const t = S.templates[id]; return t && !t.example && t.folder === '' && t.exercises.every(x => x.slotId); })`), 'own routines, no folder, slot ids');
    assert.ok(ctx.get(`exampleTemplates().every(t => S.profile.hiddenEx.includes(t.id))`), 'no example is offered any more');
    ctx.run(`delete S.templates['ex_legs-a']; runMigrate('cloud')`);
    assert.equal(ctx.get(`S.templates['ex_legs-a']`), undefined, 'a deleted one does not come back');
  });

  t.test('ready-made flows edit in place, restore by archiving; saved list and presets stay separate', ctx => {
    const pid = ctx.get('mobPresets()[0].id'), name = ctx.get('mobPresets()[0].name');
    assert.ok(ctx.get(`mobIsPreset('${pid}')`)); assert.equal(ctx.get(`mobPresetEdited('${pid}')`), false);
    ctx.run(`const p = mobFlowById('${pid}'); saveMobFlow({ ...p, steps: p.steps.slice(1), name: p.name + ' mine' }, '${pid}')`);
    assert.equal(ctx.get(`S.mobilityRoutines['${pid}'].id`), pid, 'stored under the preset id');
    assert.equal(ctx.get(`mobFlowById('${pid}').name`), name + ' mine');
    assert.equal(ctx.get(`mobPresetsView().find(r => r.id === '${pid}').edited`), true);
    assert.equal(ctx.get(`mobSavedFlows().some(r => r.id === '${pid}')`), false, 'not listed twice');
    ctx.run(`S.mobilityRoutines['${pid}'].archived = true`);
    assert.equal(ctx.get(`mobFlowById('${pid}').name`), name, 'restored'); assert.equal(ctx.get(`mobPresetEdited('${pid}')`), false);
    ctx.run(`saveMobFlow({ ...mobFlowById('${pid}'), name: 'again' }, '${pid}')`);
    assert.equal(ctx.get(`mobFlowById('${pid}').name`), 'again', 'editing again brings the edit back');
    assert.ok(ctx.get(`saveMobFlow({ name: 'x', steps: [{ exId: 'b_couch-stretch', sec: 30 }] })`).startsWith('mf'), 'new flows still get their own id');
  });

  t.test('my Standard: pin a flow to a mode, one mode per flow, unpin', ctx => {
    ctx.run(`F = saveMobFlow({ name: 'My Standard', mode: 'standard', steps: [{ exId: 'b_couch-stretch', sec: 60, sides: 2 }] })`);
    const id = ctx.get('F');
    assert.equal(ctx.get(`mobMyFlow('standard')`), null);
    assert.equal(ctx.get(`mobSetMy('standard', F)`), true); assert.equal(ctx.get(`mobMyFlow('standard').id`), id);
    assert.equal(ctx.get(`mobSetMy('standard', F)`), false, 'no change');
    ctx.run(`mobSetMy('deep', F)`); assert.deepEqual(ctx.get(`mobMyModesOf(F)`), ['deep'], 'moving the pin');
    ctx.run(`mobSetMy('deep', null)`); assert.equal(ctx.get(`mobMyFlow('deep')`), null);
    assert.equal(ctx.get(`mergeSettings({ mobility: { my: { standard: 'x' } } }).mobility.my.standard`), 'x', 'kept through the settings merge');
  });

  t.test('countdown settings: get-ready and switch seconds (0 = none) and the no-timer mode', ctx => {
    assert.deepEqual(ctx.get(`[mobLeadSec('next'), mobLeadSec('switch'), mobTimerOff()]`), [5, 5, false]);
    ctx.run(`S.settings.mobility = { ...S.settings.mobility, lead: 0, switchLead: 12, timer: 'none' }`);
    assert.deepEqual(ctx.get(`[mobLeadSec('next'), mobLeadSec('switch'), mobTimerOff()]`), [0, 12, true]);
    ctx.run(`S.settings.mobility.lead = 'x'`); assert.equal(ctx.get(`mobLeadSec('next')`), 5, 'bad value falls back');
  });
};
