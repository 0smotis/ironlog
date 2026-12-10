/* ====================== EXERCISE PICKER ====================== */
/* ---- variation families in exercise lists ---- */
// A sorted exercise list → rows. A family with 2+ matching variations becomes one row that opens into them,
// grouped by equipment; everything else stays a plain row. open[famId]: true/false once tapped; until then
// a family opens by itself while searching for something that isn't the family's own word ("front" → Squat).
// rank(e): lower sorts first (the picker puts recent exercises first); rows then sort by their name.
function exRows(items, open, q, rank = () => 0) {
  const rows = [], seen = {};
  items.forEach(e => {
    const f = varFamilyOf(e.id);
    if (!f) { rows.push({ ex: e }); return; }
    if (seen[f.id]) { seen[f.id].items.push(e); return; }
    rows.push(seen[f.id] = { fam: f, items: [e] });
  });
  return rows.map(r => {
    if (!r.fam) return r;
    if (r.items.length < 2) return { ex: r.items[0] };
    const auto = !!q && !r.fam.name.toLowerCase().includes(q);
    return { fam: r.fam, members: varMembers(r.fam, r.items), open: open && open[r.fam.id] !== undefined ? open[r.fam.id] : auto };
  }).map(r => ({ ...r, k: r.fam ? Math.min(...r.members.map(rank)) : rank(r.ex), n: r.fam ? r.fam.name : r.ex.name }))
    .sort((a, b) => a.k - b.k || a.n.localeCompare(b.n));
}
function famRowHTML(r, toggle, memberHTML, extra = '') {
  const groups = varGroups(r.members);
  return `<button class="item famrow" onclick="${toggle}('${r.fam.id}',${r.open})"><div class="main"><div class="title">${esc(r.fam.name)} <span class="pill">${r.members.length} variations</span>${extra}</div><div class="sub">${groups.map(g => g[0]).join(' · ')}</div></div><span class="famchev ${r.open ? 'open' : ''}">${I.chev}</span></button>`
    + (r.open ? `<div class="famkids">${groups.map(([c, xs]) => `<div class="famcat">${c}</div>${xs.map(memberHTML).join('')}`).join('')}</div>` : '');
}
// Second line of a row: inside a family, what the variation is for; otherwise muscle · equipment.
function exSubText(e, inFam) { const f = inFam ? varFocus(e.id) : ''; return f || `${e.bodyPart} · ${e.category}`; }

function openPicker({ single = false, title = 'Add exercises', onPick, near = null }) {
  UI.picker = { q: '', bp: '', cat: '', sel: [], single, onPick, near, open: {} };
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
  const row = inFam => e => `<button class="item" onclick="A.pkSel('${e.id}')" style="${p.sel.includes(e.id) ? 'background:var(--accent-soft);margin:0 -8px;padding-left:8px;padding-right:8px;border-radius:8px' : ''}"><div class="main"><div class="title">${esc(e.name)}${e.builtin ? '' : ' <span class="pill">custom</span>'}${e.id === p.near ? ' <span class="pill">current</span>' : ''}${recent.has(e.id) ? ' <span class="pill">recent</span>' : ''}</div><div class="sub">${esc(exSubText(e, inFam))}</div></div>${p.sel.includes(e.id) ? `<span style="color:var(--accent)">${I.check}</span>` : ''}</button>`;
  const picked = r => { const n = r.members.filter(e => p.sel.includes(e.id)).length; return n ? ` <span class="pill" style="background:var(--accent);color:var(--accent-ink)">${n} picked</span>` : ''; };
  // Replacing an exercise that has variations: its family comes first, opened.
  const nf = p.near && !q ? varFamilyOf(p.near) : null, nm = nf ? varMembers(nf) : [];
  const nearHTML = nm.length > 1 ? `<div class="famcat" style="padding-top:2px">Switch to another ${esc(nf.name.toLowerCase())} variation</div><div class="famkids">${varGroups(nm).map(([c, xs]) => `<div class="famcat">${c}</div>${xs.map(row(true)).join('')}`).join('')}</div><div class="famcat">Or any exercise</div>` : '';
  list.innerHTML = items.length ? nearHTML + exRows(items, p.open, q, e => recent.has(e.id) ? 0 : 1).map(r => r.fam ? famRowHTML(r, 'A.pkFam', row(true), picked(r)) : row(false)(r.ex)).join('') : `<div class="empty">No matches. <button class="link" onclick="A.closeLayer();A.newExercise(${JSON.stringify(p.q).replace(/"/g, '&quot;')})">Create "${esc(p.q)}"</button></div>`;
  const add = $('#pk_add'); add.textContent = p.single ? 'Replace' : `Add ${p.sel.length ? p.sel.length + ' exercise' + (p.sel.length > 1 ? 's' : '') : ''}`; add.disabled = !p.sel.length;
}
A.pkQ = v => { UI.picker.q = v; renderPicker(); };
A.pkBp = v => { UI.picker.bp = v; renderPicker(); };
A.pkCat = v => { UI.picker.cat = v; renderPicker(); };
A.pkFam = (id, cur) => { UI.picker.open[id] = !cur; renderPicker(); };
A.pkSel = id => { const p = UI.picker; if (p.single) p.sel = [id]; else if (p.sel.includes(id)) p.sel = p.sel.filter(x => x !== id); else p.sel.push(id); renderPicker(); };
A.pkDone = () => { const p = UI.picker; if (!p.sel.length) return; closeLayer(); UI.picker = null; p.onPick(p.sel); };

/* ---- custom exercise editor ---- */
A.newExercise = (name = '', editId = null) => {
  const e = editId ? S.exercises[editId] : { name, bodyPart: 'Chest', category: 'Barbell', type: 'wr', notes: '' };
  modal(`<h2>${editId ? 'Edit exercise' : 'New exercise'}</h2>
    <div class="field"><label class="lab">Name</label><input class="f" id="ne_name" value="${esc(e.name)}" autofocus></div>
    <div class="grid2"><div class="field"><label class="lab">Muscle group</label><select class="f" id="ne_bp">${BODY_PARTS.map(b => `<option ${e.bodyPart === b ? 'selected' : ''}>${b}</option>`).join('')}</select></div>
    <div class="field"><label class="lab">Equipment</label><select class="f" id="ne_cat">${CATEGORIES.map(c => `<option ${e.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div></div>
    <div class="field"><label class="lab">Variation of <span class="muted">· groups it with those exercises</span></label><select class="f" id="ne_fam"><option value="">None</option>${VAR_FAMILIES.map(f => `<option value="${f.id}" ${e.family === f.id ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></div>
    <div class="field"><label class="lab">Tracking type</label><select class="f" id="ne_type">${Object.entries(EX_TYPES).map(([k, v]) => `<option value="${k}" ${e.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    <div class="field"><label class="lab">Notes / cues</label><textarea class="f" id="ne_notes">${esc(e.notes || '')}</textarea></div>
    <div class="row" style="justify-content:flex-end"><button class="btn ghost" onclick="A.closeLayer()">Cancel</button><button class="btn primary" onclick="A.saveExercise(${editId ? `'${editId}'` : 'null'})">Save</button></div>`);
};
A.saveExercise = id => {
  const name = $('#ne_name').value.trim(); if (!name) { toast('Give the exercise a name'); return; }
  const ex = id ? S.exercises[id] : { id: 'c_' + uid(), createdAt: Date.now() };
  Object.assign(ex, { name, bodyPart: $('#ne_bp').value, category: $('#ne_cat').value, type: $('#ne_type').value, notes: $('#ne_notes').value, custom: true });
  const fam = $('#ne_fam').value; if (varFamily(fam)) ex.family = fam; else delete ex.family;
  S.exercises[ex.id] = ex; save('exercises', ex.id); closeLayer(); checkAchievements(); toast(id ? 'Exercise updated' : 'Exercise created');
  if (UI.picker) { UI.picker.sel = UI.picker.single ? [ex.id] : [...UI.picker.sel, ex.id]; } render();
};
A.delExercise = async id => { if (await confirmDlg('Delete exercise?', 'Past workouts that used it will show "Unknown exercise".', 'Delete', true)) { delete S.exercises[id]; save('exercises', id); back(); } };

