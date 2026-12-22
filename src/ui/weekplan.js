/* ---------- Plan my week: weekday → routine, or a rotation over chosen days (MASTER_PLAN §5, AD-10) ---------- */
// Writes the manual program in programs/{id}. The draft lives in UI.weekplan while the sheet is open;
// edits redraw only the sheet's body, so the sheet doesn't jump.
A.planWeek = () => {
  const p = activeProgram(), sc = p && p.schedule;
  UI.weekplan = sc && sc.mode === 'rotation'
    ? { mode: 'rotation', map: {}, days: (sc.days || []).slice(), order: (sc.order || []).slice(), cursor: +sc.cursor || 0 }
    : { mode: 'weekday', map: { ...((sc && sc.map) || {}) }, days: [1, 3, 5], order: [], cursor: 0 };
  if (UI.weekplan.mode === 'weekday' && sc && sc.mode !== 'weekday') UI.weekplan.map = {};
  sheet(`<div class="row"><h2 style="flex:1">Plan my week</h2>${undoBtns()}</div><p class="small muted" style="margin:0">Your plan shows on the Home calendar and as today's training in Daily goals. Past days always show what you logged.</p>
    <div class="seg" id="wp_mode"></div><div class="stack" id="wp_body" style="gap:10px"></div>
    <button class="btn primary block" onclick="A.wpSave()">Save plan</button>
    ${p ? `<button class="btn ghost block" onclick="A.wpStop()">Turn off the plan</button>` : ''}`, { onClose: () => { UI.weekplan = null; } });
  wpDraw();
};
function wpName(id) { const t = routineById(id); return t ? t.name : 'Routine removed'; }
function wpDraw() {
  const d = UI.weekplan; if (!d) return;
  const order = Array.from({ length: 7 }, (_, i) => (S.settings.weekStart + i) % 7);
  $('#wp_mode').innerHTML = `<button class="${d.mode === 'weekday' ? 'on' : ''}" onclick="A.wpMode('weekday')">Same days each week</button><button class="${d.mode === 'rotation' ? 'on' : ''}" onclick="A.wpMode('rotation')">Rotation</button>`;
  const anyRoutine = planRoutineOptions() !== '';
  if (!anyRoutine) { $('#wp_body').innerHTML = `<div class="empty">Make a routine first, then plan it here.</div>`; return; }
  if (d.mode === 'weekday') {
    $('#wp_body').innerHTML = `<div class="small muted">Pick a routine for each training day. A missed day stays missed; the week carries on.</div>
      ${order.map(dow => { const id = d.map[dow] || ''; return `<div class="row" style="gap:10px"><b style="width:40px">${DOW_NAME[dow]}</b><select class="f" style="min-height:38px" onchange="A.wpDay(${dow},this.value)"><option value="">Rest</option>${planRoutineOptions(id)}${id && !routineById(id) ? `<option value="${id}" selected>Routine removed</option>` : ''}</select></div>`; }).join('')}`;
    return;
  }
  const cur = clamp(d.cursor, 0, Math.max(0, d.order.length - 1));
  $('#wp_body').innerHTML = `<div class="small muted">Routines run in this order on your training days. A missed day just slides to the next one.</div>
    <div><div class="small" style="margin-bottom:6px">Training days</div><div class="chips">${order.map(dow => `<button class="chip ${d.days.includes(dow) ? 'on' : ''}" onclick="A.wpToggleDay(${dow})">${DOW_NAME[dow]}</button>`).join('')}</div></div>
    <div><div class="small" style="margin-bottom:6px">Order <span class="muted">· tap a routine to make it next up</span></div>
    ${d.order.length ? `<div class="list">${d.order.map((id, i) => `<div class="item"><button class="main" style="text-align:left" onclick="A.wpNext(${i})"><div class="title">${i + 1}. ${esc(wpName(id))}</div>${i === cur ? '<div class="sub" style="color:var(--accent-text)">Next up</div>' : ''}</button>
      <button class="iconbtn" onclick="A.wpMove(${i},-1)" ${i === 0 ? 'disabled' : ''} aria-label="Move up">${I.up}</button><button class="iconbtn" onclick="A.wpMove(${i},1)" ${i === d.order.length - 1 ? 'disabled' : ''} aria-label="Move down">${I.down}</button><button class="iconbtn" onclick="A.wpDel(${i})" aria-label="Remove">${I.x}</button></div>`).join('')}</div>` : '<div class="empty" style="padding:14px">Add the routines you rotate through.</div>'}</div>
    <div class="row" style="gap:8px"><select class="f" id="wp_add" style="min-height:38px">${planRoutineOptions()}</select><button class="btn sm" onclick="A.wpAdd(document.getElementById('wp_add').value)">${I.plus} Add</button></div>`;
}
A.wpMode = m => { UI.weekplan.mode = m; wpDraw(); };
A.wpDay = (dow, id) => { if (id) UI.weekplan.map[dow] = id; else delete UI.weekplan.map[dow]; };
A.wpToggleDay = dow => { const d = UI.weekplan; d.days = d.days.includes(dow) ? d.days.filter(x => x !== dow) : d.days.concat(dow); wpDraw(); };
A.wpAdd = id => { if (!id) return; UI.weekplan.order.push(id); wpDraw(); };
A.wpDel = i => { const d = UI.weekplan; d.order.splice(i, 1); if (d.cursor > i || d.cursor >= d.order.length) d.cursor = Math.max(0, d.cursor - 1); wpDraw(); };
A.wpMove = (i, dir) => { const d = UI.weekplan, j = i + dir; if (j < 0 || j >= d.order.length) return; [d.order[i], d.order[j]] = [d.order[j], d.order[i]]; if (d.cursor === i) d.cursor = j; else if (d.cursor === j) d.cursor = i; wpDraw(); };
A.wpNext = i => { UI.weekplan.cursor = i; wpDraw(); };
A.wpSave = () => {
  const d = UI.weekplan; if (!d) return;
  if (d.mode === 'weekday' && !Object.values(d.map).some(Boolean)) { toast('Pick a routine for at least one day'); return; }
  if (d.mode === 'rotation' && (!d.days.length || !d.order.length)) { toast(!d.order.length ? 'Add at least one routine' : 'Pick your training days'); return; }
  upsertManualProgram(d).forEach(id => save('programs', id));
  UI.weekplan = null; closeLayer(); toast('Plan saved'); render();
};
A.wpStop = async () => {
  const p = activeProgram(); if (!p) return; closeLayer();
  if (!(await confirmDlg('Turn off the plan?', 'Home stops showing planned days. Your routines and history stay as they are.', 'Turn off'))) return;
  stopProgram(p.id).forEach(id => save('programs', id)); toast('Plan turned off'); render();
};
