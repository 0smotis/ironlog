import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { loadBackup, routine, strip } from './helpers.mjs';

// a tap: run the code, then let the task end (undoTick closes the step)
const tap = (ctx, code) => { ctx.run(code); ctx.run('undoTick()'); };
const DATA = `Object.fromEntries(COLLS.map(c => [c, c === 'active' && S.active ? { ...S.active, updatedAt: 0 } : S[c]]))`;

export default t => {
  const { assert } = t;
  const sample = t.fixtures.json('v1-sample.json');
  const start = ctx => { loadBackup(ctx, sample); ctx.run(`runMigrate('local'); store.persist = true; undoBaseline()`); };

  t.test('undo: one change of every kind of document goes back and forth exactly', ctx => {
    start(ctx); ctx.load('R', routine('r1', ['b_bench-press-barbell', 'b_squat-barbell'])); ctx.run('ensureSlots(R.exercises)');
    const wid = ctx.get(`Object.keys(S.workouts)[0]`), tid = ctx.get(`Object.keys(S.templates)[0]`);
    const acts = [
      `S.templates.r1 = R; save('templates', 'r1')`,
      `delete S.templates['${tid}']; save('templates', '${tid}')`,
      `S.workouts['${wid}'].name = 'Renamed'; save('workouts', '${wid}')`,
      `delete S.workouts['${wid}']; save('workouts', '${wid}')`,
      `S.exercises.c_x = { id: 'c_x', name: 'X', type: 'wr', custom: true }; save('exercises', 'c_x')`,
      `S.goals.g = { id: 'g', type: 'workouts', target: 5, done: false }; save('goals', 'g')`,
      `S.measurements.entries.push({ id: 'm', type: 'weight', value: 180, date: 5 }); save('measurements', 'main')`,
      `S.measurements.entries = S.measurements.entries.filter(e => e.id !== 'm'); save('measurements', 'main')`,
      `S.settings.units = 'kg'; save('settings', 'main')`,
      `S.settings.xp.set = 9; save('settings', 'main')`,
      `S.profile.folders = ['New']; save('profile', 'main')`,
      `S.dailyGoals.d = { id: 'd', title: 'Protein', kind: 'check' }; save('dailyGoals', 'd')`,
      `save('dailyLog', toggleGoal(S.dailyGoals.d, '2026-12-22'))`,
      `archiveDailyGoal('d'); save('dailyGoals', 'd')`,
      `S.programs.p = { id: 'p', templateIds: [] }; save('programs', 'p')`,
      `S.mobilityRoutines.f = { id: 'f', name: 'Hips', steps: [] }; save('mobilityRoutines', 'f')`,
      `S.exPics.e = { id: 'e', exId: 'c_x', src: 'data:x' }; save('exPics', 'e')`,
      `S.exPics.e.cap = 'Bottom'; save('exPics', 'e')`,
      `S.active = newWorkoutFromTemplate(R); save('active', 'main')`,
      `S.active.exercises[0].sets[0].done = true; save('active', 'main')`,
      `S.active = null; save('active', 'main')`,
    ];
    const states = [ctx.get(DATA)];
    acts.forEach((a, i) => { tap(ctx, a); states.push(ctx.get(DATA)); assert.equal(ctx.get('UNDO.past.length'), i + 1, 'one step: ' + a); });
    for (let i = acts.length; i > 0; i--) { assert.ok(ctx.get('!!undoStep()')); assert.deepEqual(ctx.get(DATA), states[i - 1], 'undo ' + acts[i - 1]); }
    assert.equal(ctx.get('undoStep()'), null);
    for (let i = 1; i <= acts.length; i++) { assert.ok(ctx.get('!!redoStep()')); assert.deepEqual(ctx.get(DATA), states[i], 'redo ' + acts[i - 1]); }
    assert.equal(ctx.get('redoStep()'), null);
  });

  t.test('undo: what is restored is also stored, and a slower write queued earlier cannot undo the undo', ctx => {
    start(ctx); const wid = ctx.get(`Object.keys(S.workouts)[0]`), name = ctx.get(`S.workouts['${wid}'].name`);
    tap(ctx, `S.workouts['${wid}'].name = 'Oops'; save('workouts', '${wid}')`); ctx.run('undoStep()'); ctx.flushTimers();
    assert.equal(JSON.parse(ctx.run('localStorage.getItem(LS_KEY)')).workouts[wid].name, name);
  });

  t.test('undo: everything one tap saves is one step (finishing a workout), and nothing changed is no step', ctx => {
    start(ctx); ctx.load('R', routine('r1', ['b_bench-press-barbell']));
    tap(ctx, `S.active = newWorkoutFromTemplate(R); save('active', 'main')`);
    tap(ctx, `S.active.exercises[0].sets.forEach(s => { s.done = true; }); save('active', 'main')`);
    const before = ctx.get(DATA), n = ctx.get('UNDO.past.length');
    tap(ctx, `(() => { const w = S.active; dropUndone(w); w.end = Date.now(); w.xp = 100; S.workouts[w.id] = w; S.active = null; save('workouts', w.id); save('active', 'main'); S.profile.achievements.z = 1; save('profile', 'main'); })()`);
    assert.equal(ctx.get('UNDO.past.length'), n + 1); assert.match(ctx.get('undoText(undoPeek()).text'), /^Finished/);
    tap(ctx, `save('settings', 'main'); save('active', 'main')`);
    assert.equal(ctx.get('UNDO.past.length'), n + 1, 'saving without a change adds nothing');
    ctx.run('undoStep()'); assert.deepEqual(ctx.get(DATA), before);
  });

  t.test('undo: a new change clears redo; typing in one box is one step', ctx => {
    start(ctx);
    tap(ctx, `S.settings.name = 'A'; save('settings', 'main')`); ctx.run('undoStep()'); assert.equal(ctx.get('UNDO.next.length'), 1);
    tap(ctx, `S.settings.name = 'B'; save('settings', 'main')`); assert.equal(ctx.get('UNDO.next.length'), 0);
    const n = ctx.get('UNDO.past.length');
    ['P', 'Pu', 'Push'].forEach(v => tap(ctx, `UNDO.input = S.settings.xp; S.settings.name = '${v}'; save('settings', 'main')`));
    assert.equal(ctx.get('UNDO.past.length'), n + 1); ctx.run('undoStep()'); assert.equal(ctx.get('S.settings.name'), 'B');
  });

  t.test('undo: erase and import are recorded whole by undoScan', ctx => {
    start(ctx); const before = ctx.get(DATA);
    tap(ctx, `S.workouts = {}; S.templates = {}; S.settings = mergeSettings({}); Object.assign(S, emptyExt()); undoName('Erased all data'); undoScan()`);
    assert.equal(ctx.get('Object.keys(S.workouts).length'), 0); assert.equal(ctx.get('undoText(undoPeek()).text'), 'Erased all data');
    ctx.run('undoStep()'); assert.deepEqual(ctx.get(DATA), before);
  });

  t.test('undo: routine editor: steps inside it, folded away on save, and a way back in after leaving unsaved', ctx => {
    start(ctx); ctx.load('R', routine('r1', ['b_bench-press-barbell', 'b_squat-barbell']));
    tap(ctx, `S.templates.r1 = R; save('templates', 'r1')`);
    const open = `UI.tmplEdit = JSON.parse(JSON.stringify(S.templates.r1)); UI.view = 'template'`;
    tap(ctx, open); assert.equal(ctx.get('undoPeek()'), null, 'steps from before the editor opened are out of reach');
    tap(ctx, `UI.tmplEdit.exercises.splice(0, 1)`); assert.equal(ctx.get('undoText(undoPeek()).text.startsWith("Removed ")'), true);
    ctx.run('undoStep()'); assert.equal(ctx.get('UI.tmplEdit.exercises.length'), 2);
    ctx.run('redoStep()'); assert.equal(ctx.get('UI.tmplEdit.exercises.length'), 1);
    // leave without saving
    tap(ctx, `UI.view = 'home'`); assert.equal(ctx.get('UI.tmplEdit'), null); assert.match(ctx.get('undoText(undoPeek()).text'), /^Left/);
    ctx.run(`undoStep(); UI.view = 'template'; undoTick()`); assert.equal(ctx.get('UI.tmplEdit.exercises.length'), 1);
    ctx.run('undoStep()'); assert.equal(ctx.get('UI.tmplEdit.exercises.length'), 2, 'the steps made before leaving are still there');
    ctx.run('redoStep()');
    // save: one step for the whole edit
    const n = ctx.get('undoFloor()');
    tap(ctx, `S.templates.r1 = UI.tmplEdit; save('templates', 'r1'); UI.tmplEdit = null; UI.view = 'home'`);
    assert.equal(ctx.get('UNDO.past.length'), n + 1); ctx.run('undoStep()'); assert.equal(ctx.get('S.templates.r1.exercises.length'), 2);
    // opening and leaving without touching anything is not a step
    tap(ctx, open); tap(ctx, `UI.view = 'home'`); assert.equal(ctx.get('UNDO.past.length'), n);
  });

  t.test('undo: editing a past workout: saving folds into one step, discarding can be taken back', ctx => {
    start(ctx); const wid = ctx.get(`Object.keys(S.workouts)[0]`), orig = ctx.get(`S.workouts['${wid}']`);
    const open = `UI._editBackup = JSON.parse(JSON.stringify(S.workouts['${wid}'])); UI.editingWorkoutId = '${wid}'; UI.view = 'workout'`;
    const edit = n => `S.workouts['${wid}'].notes = '${n}'; save('workouts', '${wid}')`, close = `UI.editingWorkoutId = null; UI._editBackup = null; UI.view = 'workoutDetail'`;
    tap(ctx, open); tap(ctx, edit('one')); tap(ctx, edit('two')); assert.equal(ctx.get('UNDO.past.length'), 2);
    tap(ctx, `S.workouts['${wid}'] = UI._editBackup; save('workouts', '${wid}'); ${close}`);
    assert.match(ctx.get('undoText(undoPeek()).text'), /^Discarded your changes/);
    ctx.run('undoStep()'); assert.equal(ctx.get('UI.editingWorkoutId'), wid); assert.equal(ctx.get(`S.workouts['${wid}'].notes`), 'two');
    assert.deepEqual(ctx.get('UI._editBackup'), orig);
    tap(ctx, `UI.view = 'workout'`); tap(ctx, close); assert.equal(ctx.get('UNDO.past.length'), 1, 'saved: one step');
    ctx.run('undoStep()'); assert.deepEqual(ctx.get(`S.workouts['${wid}']`), orig); assert.equal(ctx.get('UI.editingWorkoutId'), null);
  });

  t.test('undo: the history is capped and never changes what is stored or exported', ctx => {
    start(ctx); for (let i = 0; i < 130; i++) tap(ctx, `S.settings.barWeight = ${i}; save('settings', 'main')`);
    assert.equal(ctx.get('UNDO.past.length'), ctx.get('UNDO_MAX')); assert.ok(!JSON.stringify(strip(ctx.get('S'))).includes('"past"'));
  });

  // The guarantee behind "every action has an undo": nothing writes data around save(), except where it is scanned.
  t.test('undo: no screen writes to storage without going through save()', () => {
    const files = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : p.endsWith('.js') ? [p] : []; });
    const src = join(t.root, 'src');
    ['ui', 'domain', 'platform'].flatMap(d => files(join(src, d))).forEach(p => {
      const s = readFileSync(p, 'utf8'); if (/\bdbWrite\(|localStorage\.(set|remove)Item/.test(s)) assert.ok(/undoScan\(\)/.test(s), p + ' writes directly but never calls undoScan()');
    });
  });
};
