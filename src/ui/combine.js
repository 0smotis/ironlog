/* ====================== Combine routines / workouts (added 2026-12-14) ====================== */
// Routines: several routines become one new routine (the originals stay unless you choose to remove them).
// Workouts: several finished workouts become one (the earliest keeps its id; the others are replaced by it).
// Started from multi-select (hold a routine or workout, tap more, Combine) or from a routine's or workout's menu
// ("Combine with…"). The work is done by combineRoutines / combineWorkouts in domain/bulk.js.

function cmbRoutine(id) { return S.templates[id] || exampleTemplates().find(x => x.id === id) || null; }

// Pick the others to join with one routine or workout. kind: 'routine' | 'workout'
function combinePickSheet(kind, firstId) {
  const items = kind === 'routine'
    ? Object.values(S.templates).filter(t => t.id !== firstId && !t.example).sort((a, b) => (b.lastUsed || b.updatedAt || 0) - (a.lastUsed || a.updatedAt || 0)).map(t => ({ id: t.id, title: t.name, sub: `${t.exercises.length} exercises${t.folder ? ' · ' + t.folder : ''}` }))
    : workoutsSorted().filter(w => w.id !== firstId).slice(0, 40).map(w => ({ id: w.id, title: w.name, sub: `${fmtDate(w.start, { weekday: 'short', month: 'short', day: 'numeric' })} · ${fmtDurShort(workoutStats(w).duration)}` }));
  UI._cmb = { kind, ids: [firstId] };
  const first = kind === 'routine' ? cmbRoutine(firstId) : S.workouts[firstId];
  sheet(`<h2>Combine ${esc(first ? first.name : '')} with…</h2><div class="small muted" style="margin-top:-6px">${kind === 'routine' ? 'Pick routines, in the order they should follow it' : 'Pick workouts to join it; they go in time order'}</div>
    ${items.length ? `<div class="list" id="cmb_list">${items.map(it => `<button class="item" style="text-align:left" data-id="${it.id}" onclick="A.cmbToggle(this)"><span class="dchk"></span><div class="main"><div class="title">${esc(it.title)}</div><div class="sub">${esc(it.sub)}</div></div><span class="pill cmbn" hidden></span></button>`).join('')}</div>` : `<div class="empty">No other ${kind}s to combine with.</div>`}
    <button class="btn primary block" id="cmb_go" disabled onclick="A.cmbGo()">${I.link} Combine</button>`);
}
A.cmbToggle = el => {
  const c = UI._cmb; if (!c) return; const id = el.dataset.id, i = c.ids.indexOf(id);
  if (i >= 0) c.ids.splice(i, 1); else c.ids.push(id);
  $$('#cmb_list .item').forEach(b => { const k = c.ids.indexOf(b.dataset.id), on = k > 0, chk = b.querySelector('.dchk'), n = b.querySelector('.cmbn');
    chk.classList.toggle('on', on); chk.innerHTML = on ? I.check : ''; n.hidden = !on || c.kind !== 'routine'; n.textContent = on ? String(k + 1) : ''; });
  const go = $('#cmb_go'); if (go) { go.disabled = c.ids.length < 2; go.innerHTML = `${I.link} Combine ${c.ids.length >= 2 ? c.ids.length + ' ' + c.kind + 's' : ''}`; }
};
A.cmbGo = () => { const c = UI._cmb; UI._cmb = null; if (!c || c.ids.length < 2) return; closeLayer(); if (c.kind === 'routine') combineRoutinesDlg(c.ids); else combineWorkoutsDlg(c.ids); };
A.combineRoutineWith = id => combinePickSheet('routine', id);
A.combineWorkoutWith = id => combinePickSheet('workout', id);

function combineRoutinesDlg(ids) {
  const ts = ids.map(cmbRoutine).filter(Boolean); if (ts.length < 2) { toast('Pick at least two routines'); return; }
  const own = ts.filter(t => S.templates[t.id]).length, n = ts.reduce((a, t) => a + t.exercises.length, 0);
  const o = modal(`<h2>Combine ${ts.length} routines</h2>
    <div class="small muted" style="margin:0">${ts.map(t => esc(t.name)).join(' → ')} · ${n} exercises in this order. Sets, rest, supersets and blocks come along; move things around in the editor afterwards.</div>
    <div class="field"><label class="lab">Name</label><input class="f" id="cmb_name" value="${esc(bulkJoinNames(ts))}"></div>
    ${own ? `<label class="row" style="gap:10px;cursor:pointer"><input type="checkbox" id="cmb_rm" style="width:20px;height:20px"><span>Remove the ${own === ts.length ? 'original routines' : 'originals'}<div class="small muted">Your workout history stays either way</div></span></label>` : ''}
    <div class="row" style="justify-content:flex-end;gap:8px"><button class="btn ghost" id="cmb_no">Cancel</button><button class="btn primary" id="cmb_yes">Combine</button></div>`);
  o.querySelector('#cmb_no').onclick = () => o.remove();
  o.querySelector('#cmb_yes').onclick = () => {
    const name = o.querySelector('#cmb_name').value, rm = !!(o.querySelector('#cmb_rm') || {}).checked;
    const t = combineRoutines(ts, { name }); if (!t) return;
    undoName('Combined routines');
    S.templates[t.id] = t; save('templates', t.id);
    if (rm) ts.forEach(x => { if (S.templates[x.id]) { delete S.templates[x.id]; save('templates', x.id); } });
    o.remove(); checkAchievements(); render(); toast(`Combined into "${t.name}"`);
  };
}

function combineWorkoutsDlg(ids) {
  const ws = ids.map(id => S.workouts[id]).filter(w => w && w.end).sort((a, b) => a.start - b.start); if (ws.length < 2) { toast('Pick at least two finished workouts'); return; }
  const span = fmtDurShort((Math.max(...ws.map(w => w.end)) - ws[0].start) / 1000);
  const o = modal(`<h2>Combine ${ws.length} workouts</h2>
    <div class="small muted" style="margin:0">${ws.map(w => `${esc(w.name)} (${fmtDate(w.start, { month: 'short', day: 'numeric' })})`).join(' + ')} become one workout from the first start to the last finish (${span}), with every set. The separate entries are replaced by it. XP stays the same; PRs are checked again.</div>
    <div class="field"><label class="lab">Name</label><input class="f" id="cmw_name" value="${esc(bulkJoinNames(ws))}"></div>
    <div class="row" style="justify-content:flex-end;gap:8px"><button class="btn ghost" id="cmw_no">Cancel</button><button class="btn primary" id="cmw_yes">Combine</button></div>`);
  o.querySelector('#cmw_no').onclick = () => o.remove();
  o.querySelector('#cmw_yes').onclick = () => {
    const w = combineWorkouts(ws, { name: o.querySelector('#cmw_name').value }); if (!w) return;
    undoName('Combined workouts');
    ws.forEach(x => { if (x.id !== w.id) { delete S.workouts[x.id]; save('workouts', x.id); } });
    S.workouts[w.id] = w; recomputeWorkoutPRs(w); save('workouts', w.id); arRebuildSave();
    o.remove(); checkAchievements(); checkGoals(); toast(`Combined into "${w.name}"`);
    if (UI.view === 'workoutDetail') go('workoutDetail', { id: w.id }, false); else render();
  };
}
