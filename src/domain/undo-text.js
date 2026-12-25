
/* ---------- what an undo step is called ---------- */
// undoText(step) → { text, keep }. The text is worked out from the documents themselves, so a new action gets a
// sensible name without registering one. keep: something was removed or replaced, worth offering Undo on the spot.
const UNDO_NOUN = { workouts: 'workout', templates: 'routine', mobilityRoutines: 'flow', exercises: 'exercise', dailyGoals: 'daily goal', goals: 'goal', programs: 'weekly plan', exPics: 'picture' };
const UNDO_SETTING = { units: 'weight units', theme: 'the theme', accent: 'the accent color', name: 'your name', bodyWeight: 'body weight', weeklyTarget: 'the weekly target', restDefault: 'the default rest', plates: 'your plates', barWeight: 'the bar weight', xp: 'XP rewards', mobility: 'mobility settings', myVideos: 'a form video', home: 'Home charts', effortMode: 'effort input', restSound: 'the rest sound', soundVolume: 'the volume', vibePattern: 'the vibration' };
const undoQ = s => `“${s}”`;

// Two versions of an exercise list (a workout, a routine, or a flow's steps)
function undoListText(b, a) {
  const nm = x => exById(x.exId).name, j = JSON.stringify, n = Math.abs(a.length - b.length);
  if (n) {
    const long = a.length < b.length ? b : a, short = long === b ? a : b, i = long.findIndex((x, k) => !short[k] || short[k].exId !== x.exId || short[k].slotId !== x.slotId);
    return { text: `${long === b ? 'Removed' : 'Added'} ${n === 1 ? nm(long[Math.max(0, i)]) : n + ' exercises'}`, keep: long === b };
  }
  const i = b.findIndex((x, k) => j(x) !== j(a[k])); if (i < 0) return null;
  const x = b[i], y = a[i], ids = l => l.map(z => z.exId).sort().join();
  if (x.exId !== y.exId) return ids(a) === ids(b) ? { text: 'Moved ' + nm(x) } : { text: `Replaced ${nm(x)} with ${nm(y)}`, keep: true };
  const xs = x.sets || [], ys = y.sets || [], done = l => l.filter(s => s.done).length;
  if (ys.length < xs.length) return { text: `Removed ${xs.length - ys.length === 1 ? 'a set' : xs.length - ys.length + ' sets'} of ${nm(x)}`, keep: true };
  if (ys.length > xs.length) return { text: `Added a set of ${nm(x)}` };
  if (done(ys) !== done(xs)) return { text: `${done(ys) > done(xs) ? 'Completed' : 'Unticked'} a set of ${nm(x)}` };
  if ((x.ss || 0) !== (y.ss || 0)) return { text: 'Changed a superset' };
  return { text: 'Changed ' + nm(x) };
}
function undoText(st) {
  if (st.label) return { text: st.label, keep: true };
  const of = c => st.docs.filter(d => d.coll === c).map(d => ({ id: d.id, b: undoUnpack(c, d.before), a: undoUnpack(c, d.after) }));

  const [dr] = of('~');
  if (dr) {
    if (dr.id === 'weekplan') return { text: 'Changed the week plan' };
    const nm = (dr.b || dr.a || {}).name, what = dr.id === 'tmplEdit' ? 'routine' : 'flow';
    if (!dr.a) return { text: `Left ${nm ? undoQ(nm) : 'the new ' + what} without saving`, keep: true };
    const k = what === 'routine' ? 'exercises' : 'steps', nb = (dr.b.blocks || []).length, na = (dr.a.blocks || []).length;
    if (nb !== na && dr.b[k].length === dr.a[k].length) return { text: `${na > nb ? 'Added' : 'Removed'} an interval block`, keep: na < nb };
    return undoListText(dr.b[k] || [], dr.a[k] || []) || { text: `Edited the ${what}` };
  }

  const ws = of('workouts');
  if (st.resume) return { text: `Discarded your changes to ${undoQ((ws[0] && ws[0].b || {}).name || 'the workout')}`, keep: true };
  const [ac] = of('active');
  if (ac) {
    const { b, a } = ac;
    if (b && ws.some(w => w.id === b.id && !w.b)) return { text: `Finished ${undoQ(b.name || 'Workout')}` };
    if (!a) return { text: `Discarded ${undoQ(b.name || 'Workout')}`, keep: true };
    if (!b) return { text: `Started ${undoQ(a.name || 'Workout')}` };
    if (b.id !== a.id) return { text: `Discarded ${undoQ(b.name || 'Workout')} for a new workout`, keep: true };
    return { text: 'Edited the workout', ...(undoListText(b.exercises || [], a.exercises || []) || {}), quiet: true };
  }

  // an answer to a session review question (a routine edit made from one is named by the action itself)
  if (ws.length === 1 && ws[0].b && ws[0].a && ws[0].a.review && JSON.stringify((ws[0].b.review || {}).answers || []) !== JSON.stringify(ws[0].a.review.answers || [])) return { text: 'Answered session review' };

  for (const c in UNDO_NOUN) {
    const ds = of(c); if (!ds.length) continue;
    const gone = v => !v || !!v.archived, noun = UNDO_NOUN[c];
    const name = v => v && (v.name || v.title || (c === 'goals' ? goalTitle(v) : ''));
    const say = (verb, l) => l.length > 1 ? `${verb} ${l.length} ${noun}s` : (n => `${verb} ${n && c !== 'programs' ? undoQ(n) : (c === 'programs' ? 'the ' : 'a ') + noun}`)(name(l[0].a) || name(l[0].b));
    const del = ds.filter(d => !gone(d.b) && gone(d.a)), add = ds.filter(d => gone(d.b) && !gone(d.a));
    if (c === 'programs') return { text: say('Changed', ds.slice(0, 1)), keep: del.length > 0 && !add.length };
    if (del.length) return { text: say('Deleted', del), keep: true };
    if (add.length) return { text: say('Added', add) };
    return { text: say('Changed', ds) };
  }
  const [me] = of('measurements');
  if (me) { const n = ((me.a || {}).entries || []).length - ((me.b || {}).entries || []).length; return n < 0 ? { text: `Deleted ${n === -1 ? 'a measurement' : -n + ' measurements'}`, keep: true } : { text: n ? 'Logged a measurement' : 'Changed a measurement' }; }
  const [dl] = of('dailyLog');
  if (dl) {
    const cb = (dl.b || {}).checks || {}, ca = (dl.a || {}).checks || {}, id = [...new Set([...Object.keys(ca), ...Object.keys(cb)])].find(k => JSON.stringify(ca[k]) !== JSON.stringify(cb[k])), g = S.dailyGoals[id];
    return { text: `Updated ${g ? undoQ(g.title) : 'a daily goal'}` };
  }
  const [se] = of('settings');
  if (se) {
    const b = se.b || {}, a = se.a || {}, k = [...new Set([...Object.keys(a), ...Object.keys(b)])].find(x => JSON.stringify(a[x]) !== JSON.stringify(b[x]));
    const less = k === 'myVideos' ? Object.keys(a[k] || {}).length < Object.keys(b[k] || {}).length : k === 'home' && a.home.slides.length < b.home.slides.length;
    return { text: 'Changed ' + (UNDO_SETTING[k] || 'a setting'), keep: less };
  }
  const [pr] = of('profile');
  if (pr) {
    const b = pr.b || {}, a = pr.a || {}, diff = k => JSON.stringify(a[k]) !== JSON.stringify(b[k]);
    if (diff('figs') && ((a.figs || {}).opened || 0) !== ((b.figs || {}).opened || 0)) return { text: 'Opened figurines' };
    if (diff('hiddenEx')) return { text: 'Hid a routine', keep: true };
    if (diff('folders')) return { text: 'Added a folder' };
  }
  return { text: 'Last change' };
}
