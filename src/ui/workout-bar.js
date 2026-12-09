/* ---------- what you're on right now (shared by the in-app bar and the phone notification) ---------- */
function wnStatus() {
  const w = S.active; if (!w) return null;
  const exs = w.exercises || []; let ci = -1, cj = -1;
  for (let i = 0; i < exs.length && ci < 0; i++) { const j = exs[i].sets.findIndex(z => !z.done); if (j >= 0) { ci = i; cj = j; } }
  const done = exs.reduce((n, x) => n + x.sets.filter(z => z.done).length, 0), total = exs.reduce((n, x) => n + x.sets.length, 0);
  const name = w.name || 'Workout';
  if (ci < 0) return { startMs: w.start, workoutName: name, title: total ? 'All sets done — tap to finish' : name, text: total ? `${done} sets logged` : 'Add an exercise to get started', restTitle: 'Resting', restOverTitle: 'Rest over', restOverText: 'Tap to finish your workout', short: total ? 'All sets done' : name };
  const x = exs[ci], exName = exById(x.exId).name, setTxt = `Set ${cj + 1} of ${x.sets.length}`;
  const nx = exs.slice(ci + 1).find(y => y.sets.some(z => !z.done));
  const text = [nx ? `Next: ${exById(nx.exId).name}` : 'Last exercise', `${done}/${total} sets`].join(' · ');
  return { startMs: w.start, workoutName: name, title: `${exName} · ${setTxt}`, text, restTitle: `Rest · then ${exName}, ${setTxt.toLowerCase()}`, restOverTitle: 'Rest over — next set', restOverText: `${exName} · ${setTxt}`, short: `${exName} · ${setTxt}` };
}

/* ---------- "workout still running" bar on the other screens ---------- */
function wbar() {
  let el = document.getElementById('wbar');
  const show = !!S.active && !UI.editingWorkoutId && !['workout', 'home', 'flow', 'iv'].includes(UI.view);
  if (!show) { if (el) el.remove(); document.body.classList.remove('has-wbar'); clearInterval(wbar.t); wbar.t = null; return; }
  if (!el) {
    el = document.createElement('button'); el.id = 'wbar'; el.className = 'wbar'; el.setAttribute('aria-label', 'Workout in progress — resume');
    el.onclick = () => A.resume();
    el.innerHTML = '<span class="dot"></span><span class="t" id="wbar_t"></span><span class="m" id="wbar_m"></span><span class="go">Resume</span>';
    const rest = document.getElementById('rest'); rest.parentNode.insertBefore(el, rest.nextSibling);
  }
  document.body.classList.add('has-wbar');
  const tick = () => { const w = S.active; const t = document.getElementById('wbar_t'), m = document.getElementById('wbar_m'); if (!w || !t) return; t.textContent = fmtDur((Date.now() - w.start) / 1000); const st = wnStatus(); m.textContent = st ? st.short : ''; };
  tick(); if (!wbar.t) wbar.t = setInterval(tick, 1000);
}

