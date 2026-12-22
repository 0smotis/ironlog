
/* ---------- undo / redo: buttons, toast and keys (the history itself is core/undo.js) ---------- */
// The arrow in every screen's top bar takes back the last change; after that a second arrow repeats it. Whatever
// removes or replaces something also offers Undo in a toast. The runners (mobility flow, interval block) step back
// with their own Back button, because their clock has to follow.
I.undo = '<svg class="i" viewBox="0 0 24 24"><path d="M8 5L4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11H9"/></svg>';
I.redo = '<svg class="i" viewBox="0 0 24 24"><path d="M16 5l4 4-4 4M20 9H10a5.5 5.5 0 0 0 0 11h5"/></svg>';
const undoTip = (verb, st) => st ? `${verb}: ${undoText(st).text}` : verb;
function undoBtns(redo = true) {
  const u = undoPeek(), r = redoPeek();
  return `<button class="iconbtn" data-undo="undo" onclick="A.undo()" ${u ? '' : 'hidden'} aria-label="${esc(undoTip('Undo', u))}" title="${esc(undoTip('Undo', u))}">${I.undo}</button>${redo ? `<button class="iconbtn" data-undo="redo" onclick="A.redo()" ${r ? '' : 'hidden'} aria-label="${esc(undoTip('Redo', r))}" title="${esc(undoTip('Redo', r))}">${I.redo}</button>` : ''}`;
}
function undoPaint() {
  $$('[data-undo]').forEach(b => { const re = b.dataset.undo === 'redo', st = re ? redoPeek() : undoPeek(), tip = undoTip(re ? 'Redo' : 'Undo', st); b.hidden = !st; b.title = tip; b.setAttribute('aria-label', tip); });
}
// Puts a button on a toast and keeps it up long enough to use.
function toastAct(t, label, fn, ms = 6000) {
  clearTimeout(t._t); t.classList.add('act');
  const b = document.createElement('button'); b.textContent = label; b.onclick = () => { t.remove(); fn(); }; t.appendChild(b);
  t._t = setTimeout(() => t.remove(), ms);
}
UNDO.onStep = st => {
  undoPaint(); if (!st) return;
  $$('#toasts .toast.act').forEach(t => t.remove()); // its Undo would now take back something else
  st.rest = RT.end && RT.at >= st.at - 50 ? RT.at : 0; // the rest timer this step started
  const { text, keep, quiet } = undoText(st), said = toast.last;
  if (said && said.isConnected && !quiet) toastAct(said, 'Undo', A.undo, st.label ? 10000 : 6000);
  else if (keep) toastAct(toast(text), 'Undo', A.undo, st.label ? 10000 : 6000);
};

function undoRun(dir) {
  if (UI.view === 'flow' || UI.view === 'iv') { if (dir === 'undo') (UI.view === 'flow' ? A.flowBack : A.ivBack)(); return; }
  undoTick();
  const peek = dir === 'undo' ? undoPeek() : redoPeek();
  if (!peek) { undoPaint(); toast(dir === 'undo' ? 'Nothing to undo' : 'Nothing to redo'); return; }
  const { text } = undoText(peek), inSheet = peek.docs.some(d => d.coll === '~' && !UNDO_DRAFTS[d.id]);
  if (!inSheet) while ($('#layer').lastElementChild) closeLayer();
  const was = S.active && S.active.id, hold = holdFind();
  const st = dir === 'undo' ? undoStep() : redoStep(); if (!st) return;
  const now = S.active && S.active.id, moved = was !== now;
  if (moved) { if (UI.flow) flowStop(true); if (UI.iv) ivStop(true); if (holdOn()) holdClear(); }
  else if (hold && holdOn()) { // the running hold timer points at a set object: hand it the restored one
    const x = S.active.exercises[hold.i], s = x && x.exId === HT.exId ? x.sets[hold.j] : null;
    if (s && !s.done) HT.s = s; else holdClear();
  }
  if (RT.end && ((moved && !UI.editingWorkoutId) || (dir === 'undo' && st.rest && st.rest === RT.at))) stopRest();
  applyTheme();
  const sc = st.resume, open = sc && (dir === 'undo') ? (sc.workout ? 'workout' : UNDO_DRAFTS[sc.draft]) : null;
  if (inSheet) wpDraw();
  else if (open) go(open);
  else if (sc) { UI.stack = []; if (sc.workout) go('workoutDetail', { id: sc.workout }, false); else go(sc.draft === 'mobEdit' ? 'mobility' : 'home', {}, false); }
  else if (moved && !UI.editingWorkoutId && !UNDO.scope) { UI.stack = []; go(now ? 'workout' : UI.view === 'workout' ? 'home' : UI.view, now || UI.view === 'workout' ? {} : UI.params, false); }
  else render();
  undoPaint(); WN.last = ''; wnSync(true); dailySync(true);
  const back = dir === 'undo';
  toastAct(toast(`${back ? 'Undone' : 'Redone'}: ${text}`), back ? 'Redo' : 'Undo', back ? A.redo : A.undo, 5000);
}
A.undo = () => undoRun('undo');
A.redo = () => undoRun('redo');

// Drafts change without saving anything, so look after every tap and edit. "input" also marks typing, which is
// recorded per box instead of per letter.
['click', 'change', 'input', 'keydown'].forEach(ev => window.addEventListener(ev, e => { if (ev === 'input') UNDO.input = e.target; clearTimeout(undoRun.t); undoRun.t = setTimeout(undoTick, 0); }, true));
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 'z' && e.key.toLowerCase() !== 'y') return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; // the box's own undo
  e.preventDefault(); undoRun(e.shiftKey || e.key.toLowerCase() === 'y' ? 'redo' : 'undo');
});
