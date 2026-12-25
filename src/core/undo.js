
/* ---------- undo / redo ---------- */
// One history for every change. All persisted changes already go through save(coll, id), so that is where they are
// noticed: UNDO.shadow holds each document as it was last recorded, and undoRecord() compares it with what is being
// saved. Everything saved by one tap (one task) becomes one step, so finishing a workout (the workout, the plan, XP,
// badges, goals) is taken back in one go. A new action needs no undo code of its own as long as it calls save().
//
// Edits that aren't saved yet live in a draft on UI (the routine editor, the flow editor, Plan my week). They are
// compared after every tap instead and recorded as documents of the pseudo-collection '~'.
//
// Scope: while an editor is open (a draft, or a past workout being edited) undo only reaches back to when it was
// opened. Saving folds the steps made in it into one ("Edited Push Day"); leaving without saving is a step too, and
// undoing it reopens the editor as it was.
//
// Memory only: the history lasts until the app is closed or reloads. Screens, buttons and toasts: ui/undo.js.
// What a step is called: domain/undo-text.js.
const UNDO = { on: false, busy: false, shadow: new Map(), past: [], next: [], open: null, timer: null, scope: null, input: null, label: '', seq: 0, onStep: null };
const UNDO_MAX = 100, UNDO_TYPING_MS = 4000;
const UNDO_DRAFTS = { tmplEdit: 'template', mobEdit: 'mobEdit', weekplan: null }; // draft on UI → the screen it belongs to (null: a sheet)

// Documents are kept as JSON. Pictures are big and never edited in place, so a shallow copy shares their data.
function undoPack(coll, v) { return v == null ? null : coll === 'exPics' ? { ...v } : JSON.stringify(v); }
function undoUnpack(coll, p) { return p == null ? null : coll === 'exPics' ? { ...p } : JSON.parse(p); }
function undoSame(coll, a, b) {
  if (a === b) return true; if (a == null || b == null) return false;
  if (coll === 'exPics') return a.src === b.src && JSON.stringify({ ...a, src: 0 }) === JSON.stringify({ ...b, src: 0 });
  if (coll === 'active') { const f = s => JSON.stringify({ ...JSON.parse(s), updatedAt: 0 }); return f(a) === f(b); } // every save stamps it
  return false;
}
function undoDocs() { const out = []; COLLS.forEach(c => { if (SINGLETONS.includes(c)) out.push([c, 'main']); else Object.keys(S[c] || {}).forEach(id => out.push([c, id])); }); return out; }
// Takes the data as it is now as the starting point and forgets the history (after loading, never after an edit).
function undoBaseline() {
  clearTimeout(UNDO.timer); UNDO.shadow.clear();
  Object.assign(UNDO, { on: true, busy: false, past: [], next: [], open: null, timer: null, scope: null, label: '' });
  undoDocs().forEach(([c, id]) => UNDO.shadow.set(c + '/' + id, undoPack(c, docData(c, id))));
}
// Documents that were loaded late (pictures from IndexedDB) and aren't anybody's change.
function undoAdopt(coll) { if (UNDO.on) Object.keys(S[coll] || {}).forEach(id => { const k = coll + '/' + id; if (!UNDO.shadow.has(k)) UNDO.shadow.set(k, undoPack(coll, S[coll][id])); }); }

function undoPut(coll, id, before, after) {
  if (!UNDO.open) { UNDO.open = { docs: [], input: UNDO.input, at: Date.now(), resume: null }; clearTimeout(UNDO.timer); UNDO.timer = setTimeout(undoTick, 0); }
  const d = UNDO.open.docs.find(x => x.coll === coll && x.id === id);
  if (d) d.after = after; else UNDO.open.docs.push({ coll, id, before, after });
}
// Called by save() with the document already changed.
function undoRecord(coll, id) {
  if (!UNDO.on || UNDO.busy) return;
  const k = coll + '/' + id, before = UNDO.shadow.get(k) ?? null, after = undoPack(coll, docData(coll, id));
  UNDO.shadow.set(k, after);
  if (!undoSame(coll, before, after)) undoPut(coll, id, before, after);
}
// For code that replaces the data wholesale (erase, import): records every document that differs.
function undoScan() {
  if (!UNDO.on || UNDO.busy) return;
  const seen = new Set(); [...undoDocs(), ...[...UNDO.shadow.keys()].filter(k => k[0] !== '~').map(k => [k.slice(0, k.indexOf('/')), k.slice(k.indexOf('/') + 1)])]
    .forEach(([c, id]) => { const k = c + '/' + id; if (!seen.has(k)) { seen.add(k); undoRecord(c, id); } });
}
// For bookkeeping that isn't the lifter's change (a sheet was shown or closed): saved like anything else, but it is
// not an undo step of its own.
function saveQuiet(coll, id) {
  const was = UNDO.busy; UNDO.busy = true;
  try { save(coll, id); } finally { UNDO.busy = was; }
  if (UNDO.on && !was) UNDO.shadow.set(coll + '/' + id, undoPack(coll, docData(coll, id)));
}
// Names the step being made, where the documents alone don't tell the story ("Imported a backup").
function undoName(label) { UNDO.label = label; }

/* ---- editors ---- */
function undoScopeNow() {
  if (UI.editingWorkoutId) return { key: 'w:' + UI.editingWorkoutId, workout: UI.editingWorkoutId };
  for (const d in UNDO_DRAFTS) if (UI[d] && (!UNDO_DRAFTS[d] || UI.view === UNDO_DRAFTS[d])) return { key: '~' + d + ':' + (UI[d].id || ''), draft: d };
  return null;
}
function undoFloor() { return UNDO.scope ? UNDO.scope.floor : 0; }
// Several steps as one: first "before", last "after" of each document.
function undoMerge(steps) {
  const docs = [];
  steps.forEach(s => s.docs.forEach(d => { const o = docs.find(x => x.coll === d.coll && x.id === d.id); if (o) o.after = d.after; else docs.push({ ...d }); }));
  return { docs: docs.filter(d => !undoSame(d.coll, d.before, d.after)), at: Date.now(), input: null, resume: null };
}
function undoLeave(sc) {
  const tail = UNDO.past.splice(sc.floor); UNDO.scope = null; UNDO.next = [];
  if (sc.workout) {
    if (!tail.length) return;
    if (undoSame('workouts', UNDO.shadow.get('workouts/' + sc.workout) ?? null, sc.start)) { // discarded: undoing that reopens the edit
      const last = tail[tail.length - 1]; last.resume = sc; UNDO.past.push(...tail); undoNotify(last); return;
    }
    const m = undoMerge(tail); if (m.docs.length) { UNDO.past.push(m); undoNotify(m); }
    return;
  }
  const d = sc.draft, now = undoPack('~', UI[d] ?? null); UNDO.shadow.delete('~/' + d);
  if (now != null && now !== sc.start) { // left with unsaved edits
    UI[d] = null;
    const st = { docs: [{ coll: '~', id: d, before: now, after: null }], at: Date.now(), input: null, resume: sc };
    UNDO.past.push(...tail, st); undoNotify(st); return;
  }
  tail.forEach(s => { s.docs = s.docs.filter(x => x.coll !== '~'); }); UNDO.past.push(...tail.filter(s => s.docs.length));
}
function undoNotify(st) { st.label = st.label || UNDO.label; UNDO.last = st; }

// Runs after every tap and after every task that saved something: closes the open step and keeps up with the editors.
function undoTick() {
  if (!UNDO.on || UNDO.busy) return;
  clearTimeout(UNDO.timer); UNDO.timer = null; UNDO.last = null;
  const cur = undoScopeNow(), prev = UNDO.scope, same = !!(cur && prev && cur.key === prev.key);
  if (same && cur.draft) {
    const k = '~/' + cur.draft, before = UNDO.shadow.get(k) ?? null, after = undoPack('~', UI[cur.draft]);
    if (before !== after) { UNDO.shadow.set(k, after); undoPut('~', cur.draft, before, after); clearTimeout(UNDO.timer); UNDO.timer = null; }
  }
  const st = UNDO.open; UNDO.open = null;
  if (st) { st.docs = st.docs.filter(d => !undoSame(d.coll, d.before, d.after)); if (st.docs.length) undoPush(st); }
  if (prev && !same) undoLeave(prev);
  if (cur && !same) {
    const start = cur.draft ? undoPack('~', UI[cur.draft]) : UNDO.shadow.get('workouts/' + cur.workout) ?? null;
    UNDO.scope = { ...cur, floor: UNDO.past.length, start }; UNDO.next = []; if (cur.draft) UNDO.shadow.set('~/' + cur.draft, start);
  }
  UNDO.label = ''; UNDO.input = null;
  if (UNDO.onStep) UNDO.onStep(UNDO.last);
}
function undoPush(st) {
  const top = UNDO.past.length > undoFloor() ? UNDO.past[UNDO.past.length - 1] : null;
  UNDO.next = [];
  // typing in one box is one step, not one per letter
  if (top && st.input && top.input === st.input && st.at - top.at < UNDO_TYPING_MS && top.docs.length === st.docs.length && st.docs.every(d => top.docs.some(x => x.coll === d.coll && x.id === d.id))) {
    st.docs.forEach(d => { top.docs.find(x => x.coll === d.coll && x.id === d.id).after = d.after; }); top.at = st.at; return;
  }
  UNDO.past.push(st); undoNotify(st);
  if (UNDO.past.length > UNDO_MAX) {
    UNDO.past.shift(); const down = sc => { if (sc) sc.floor = Math.max(0, sc.floor - 1); };
    down(UNDO.scope); UNDO.past.forEach(s => { if (s.resume !== UNDO.scope) down(s.resume); });
  }
}

/* ---- stepping back and forth ---- */
function undoPeek() { return UNDO.past.length > undoFloor() ? UNDO.past[UNDO.past.length - 1] : null; }
function redoPeek() { return UNDO.next.length ? UNDO.next[UNDO.next.length - 1] : null; }
function undoApply(st, side) {
  UNDO.busy = true;
  try {
    st.docs.forEach(({ coll, id, [side]: p }) => {
      const v = undoUnpack(coll, p), k = coll + '/' + id;
      if (coll === '~') { UI[id] = v; if (v) UNDO.shadow.set(k, p); else UNDO.shadow.delete(k); return; }
      if (SINGLETONS.includes(coll)) S[coll] = v; else if (v) S[coll][id] = v; else delete S[coll][id];
      UNDO.shadow.set(k, p);
    });
    // an entry that comes back goes back to its old place (the shadow map keeps the order), so lists don't reshuffle
    new Set(st.docs.filter(d => MAP_COLLS.includes(d.coll) && (d.before == null || d.after == null) && d[side] != null).map(d => d.coll)).forEach(c => {
      const o = {}; UNDO.shadow.forEach((p, k) => { if (p != null && k.startsWith(c + '/')) { const id = k.slice(c.length + 1); o[id] = S[c][id]; } }); S[c] = o;
    });
    st.docs.forEach(d => { if (d.coll !== '~') save(d.coll, d.id); });
    if (st.docs.some(d => d.coll === 'active')) UNDO.shadow.set('active/main', undoPack('active', S.active));
    const sc = st.resume;
    if (sc && sc.workout) { UI.editingWorkoutId = side === 'before' ? sc.workout : null; UI._editBackup = side === 'before' ? undoUnpack('workouts', sc.start) : null; }
    if (sc) UNDO.scope = side === 'before' ? sc : null;
  } finally { UNDO.busy = false; }
}
// Take back (or repeat) the last step. Returns it, or null when there is nothing left in reach.
function undoStep() { undoTick(); const st = undoPeek(); if (!st) return null; UNDO.past.pop(); undoApply(st, 'before'); UNDO.next.push(st); return st; }
function redoStep() { undoTick(); const st = redoPeek(); if (!st) return null; UNDO.next.pop(); undoApply(st, 'after'); UNDO.past.push(st); return st; }
