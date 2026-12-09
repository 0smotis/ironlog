/* ====================== EXERCISE PICKER ====================== */
function openPicker({ single = false, title = 'Add exercises', onPick }) {
  UI.picker = { q: '', bp: '', cat: '', sel: [], single, onPick };
  const o = sheet(`<div class="row"><h2 style="flex:1">${esc(title)}</h2><button class="btn xs soft" onclick="A.closeLayer();A.newExercise()">${I.plus} New</button></div>
    <input class="f" placeholder="Search exercises" id="pk_q" autofocus oninput="A.pkQ(this.value)">
    <div class="chipbar" id="pk_bp"></div><div class="chipbar" id="pk_cat"></div>
    <div class="list" id="pk_list" style="flex:1;overflow:auto"></div>
    <button class="btn primary block" id="pk_add" onclick="A.pkDone()">Add</button>`);
  o.querySelector('.sheet').style.height = '88vh'; renderPicker();
}
function renderPicker() {
  const p = UI.picker; if (!p) return;
  const bpEl = $('#pk_bp'), catEl = $('#pk_cat'), list = $('#pk_list'); if (!list) return;
  bpEl.innerHTML = `<button class="chip ${!p.bp ? 'on' : ''}" onclick="A.pkBp('')">All muscles</button>` + BODY_PARTS.map(b => `<button class="chip ${p.bp === b ? 'on' : ''}" onclick="A.pkBp('${b}')">${b}</button>`).join('');
  catEl.innerHTML = `<button class="chip ${!p.cat ? 'on' : ''}" onclick="A.pkCat('')">All equipment</button>` + CATEGORIES.map(c => `<button class="chip ${p.cat === c ? 'on' : ''}" onclick="A.pkCat('${c}')">${c}</button>`).join('');
  const q = p.q.toLowerCase(); const recent = new Set(); workoutsSorted().slice(0, 10).forEach(w => w.exercises.forEach(x => recent.add(x.exId)));
  const items = allExercises().filter(e => (!q || e.name.toLowerCase().includes(q) || e.bodyPart.toLowerCase().includes(q)) && (!p.bp || e.bodyPart === p.bp) && (!p.cat || e.category === p.cat));
  items.sort((a, b) => (recent.has(b.id) - recent.has(a.id)) || a.name.localeCompare(b.name));
  list.innerHTML = items.length ? items.map(e => `<button class="item" onclick="A.pkSel('${e.id}')" style="${p.sel.includes(e.id) ? 'background:var(--accent-soft);margin:0 -8px;padding-left:8px;padding-right:8px;border-radius:8px' : ''}"><div class="main"><div class="title">${esc(e.name)}${e.builtin ? '' : ' <span class="pill">custom</span>'}${recent.has(e.id) ? ' <span class="pill">recent</span>' : ''}</div><div class="sub">${e.bodyPart} · ${e.category}</div></div>${p.sel.includes(e.id) ? `<span style="color:var(--accent)">${I.check}</span>` : ''}</button>`).join('') : `<div class="empty">No matches. <button class="link" onclick="A.closeLayer();A.newExercise(${JSON.stringify(p.q).replace(/"/g, '&quot;')})">Create "${esc(p.q)}"</button></div>`;
  const add = $('#pk_add'); add.textContent = p.single ? 'Replace' : `Add ${p.sel.length ? p.sel.length + ' exercise' + (p.sel.length > 1 ? 's' : '') : ''}`; add.disabled = !p.sel.length;
}
A.pkQ = v => { UI.picker.q = v; renderPicker(); };
A.pkBp = v => { UI.picker.bp = v; renderPicker(); };
A.pkCat = v => { UI.picker.cat = v; renderPicker(); };
A.pkSel = id => { const p = UI.picker; if (p.single) p.sel = [id]; else if (p.sel.includes(id)) p.sel = p.sel.filter(x => x !== id); else p.sel.push(id); renderPicker(); };
A.pkDone = () => { const p = UI.picker; if (!p.sel.length) return; closeLayer(); UI.picker = null; p.onPick(p.sel); };

/* ---- custom exercise editor ---- */
A.newExercise = (name = '', editId = null) => {
  const e = editId ? S.exercises[editId] : { name, bodyPart: 'Chest', category: 'Barbell', type: 'wr', notes: '' };
  modal(`<h2>${editId ? 'Edit exercise' : 'New exercise'}</h2>
    <div class="field"><label class="lab">Name</label><input class="f" id="ne_name" value="${esc(e.name)}" autofocus></div>
    <div class="grid2"><div class="field"><label class="lab">Muscle group</label><select class="f" id="ne_bp">${BODY_PARTS.map(b => `<option ${e.bodyPart === b ? 'selected' : ''}>${b}</option>`).join('')}</select></div>
    <div class="field"><label class="lab">Equipment</label><select class="f" id="ne_cat">${CATEGORIES.map(c => `<option ${e.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div></div>
    <div class="field"><label class="lab">Tracking type</label><select class="f" id="ne_type">${Object.entries(EX_TYPES).map(([k, v]) => `<option value="${k}" ${e.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    <div class="field"><label class="lab">Notes / cues</label><textarea class="f" id="ne_notes">${esc(e.notes || '')}</textarea></div>
    <div class="row" style="justify-content:flex-end"><button class="btn ghost" onclick="A.closeLayer()">Cancel</button><button class="btn primary" onclick="A.saveExercise(${editId ? `'${editId}'` : 'null'})">Save</button></div>`);
};
A.saveExercise = id => {
  const name = $('#ne_name').value.trim(); if (!name) { toast('Give the exercise a name'); return; }
  const ex = id ? S.exercises[id] : { id: 'c_' + uid(), createdAt: Date.now() };
  Object.assign(ex, { name, bodyPart: $('#ne_bp').value, category: $('#ne_cat').value, type: $('#ne_type').value, notes: $('#ne_notes').value, custom: true });
  S.exercises[ex.id] = ex; save('exercises', ex.id); closeLayer(); checkAchievements(); toast(id ? 'Exercise updated' : 'Exercise created');
  if (UI.picker) { UI.picker.sel = UI.picker.single ? [ex.id] : [...UI.picker.sel, ex.id]; } render();
};
A.delExercise = async id => { if (await confirmDlg('Delete exercise?', 'Past workouts that used it will show "Unknown exercise".', 'Delete', true)) { delete S.exercises[id]; save('exercises', id); back(); } };

