/* ====================== TEMPLATE EDITOR ====================== */
A.newTemplate = () => { UI.tmplEdit = { id: uid(), name: '', folder: '', exercises: [], createdAt: Date.now(), isNew: true }; go('template'); };
A.editTemplate = id => { const t = S.templates[id] || exampleTemplates().find(x => x.id === id); const c = JSON.parse(JSON.stringify(t)); if (t.example && !S.templates[id]) { c.id = uid(); c.example = false; c.folder = ''; c.isNew = true; } delete c.example; ensureSlots(c.exercises); UI.tmplEdit = c; go('template'); };
function vTemplate() {
  const t = UI.tmplEdit; if (!t) { UI.view = 'home'; return vHome(); }
  const folders = [...new Set([...(S.profile.folders || []), ...Object.values(S.templates).map(x => x.folder).filter(Boolean)])];
  ensureSlots(t.exercises); const roles = slotRoles(t.exercises, t.blocks); // Phase 4A: roles, blocks, time fit
  return `${topbar(t.isNew ? 'New routine' : 'Edit routine', { back: true, right: `<button class="btn primary sm" onclick="A.saveTemplate()">Save</button>` })}
  <div class="field"><label class="lab">Routine name</label><input class="f" value="${esc(t.name)}" placeholder="e.g. Push Day" oninput="UI.tmplEdit.name=this.value"></div>
  <div class="field"><label class="lab">Folder</label><input class="f" list="folders" value="${esc(t.folder || '')}" placeholder="Optional" oninput="UI.tmplEdit.folder=this.value"><datalist id="folders">${folders.map(f => `<option value="${esc(f)}">`).join('')}</datalist></div>
  ${t.exercises.map((x, i) => { const ex = exById(x.exId), inB = !!blockOf(x.slotId, t.blocks); return `${tBlockHead(t, x, i)}<div class="exblock ${x.ss ? 'ss' + x.ss : ''} ${inB ? 'inblock' : ''}"><div class="exhead"><span class="name">${esc(ex.name)}</span><button class="btn xs" onclick="A.tMove(${i},-1)" ${i === 0 ? 'disabled' : ''}>${I.up}</button><button class="btn xs" onclick="A.tMove(${i},1)" ${i === t.exercises.length - 1 ? 'disabled' : ''}>${I.down}</button><button class="btn xs" onclick="A.tReplace(${i})" title="Replace exercise">${I.swap}</button><button class="btn xs" onclick="A.tSS(${i})" title="Superset with next" ${inB ? 'disabled' : ''}>${I.link}</button><button class="btn xs danger" onclick="A.tDel(${i})">${I.trash}</button></div>
    <div class="row small muted" style="gap:8px">${I.timer} Rest <input class="f" type="number" style="width:80px;min-height:32px;padding:4px 8px" value="${x.restSec ?? S.settings.restDefault}" onchange="UI.tmplEdit.exercises[${i}].restSec=+this.value;render()"> sec</div>
    ${slotRxHTML(x, i, roles[i])}
    <div class="sets norpe" style="grid-template-columns:40px 72px 72px 44px"><div class="h">Set</div><div class="h">${ex.type === 'dur' || ex.type === 'dd' ? 'Time' : unit()}</div><div class="h">Reps</div><div class="h"></div>
    ${x.sets.map((s, j) => `<div class="setrow"><button class="sn ${s.type}" onclick="A.tType(${i},${j})">${setLabel(s, j, x.sets)}</button><input type="number" inputmode="decimal" placeholder="0" value="${s.weight == null ? '' : (ex.type === 'dd' ? s.weight : toDisp(s.weight))}" onchange="A.tSet(${i},${j},'weight',this.value)"><input type="number" inputmode="numeric" placeholder="0" value="${s.reps ?? ''}" onchange="A.tSet(${i},${j},'reps',this.value)"><button class="ck" onclick="A.tDelSet(${i},${j})">${I.x}</button></div>`).join('')}</div>
    <button class="btn sm block" onclick="A.tAddSet(${i})">${I.plus} Add set</button></div>`; }).join('')}
  <button class="btn soft block" onclick="A.tAdd()">${I.plus} Add exercises</button>
  ${blockEditorHTML(t)}
  ${timeBarHTML(t)}
  ${mobAttachHTML(t)}`;
}
A.tAdd = () => openPicker({ onPick: ids => { ids.forEach(id => UI.tmplEdit.exercises.push({ exId: id, slotId: newSlotId(), restSec: S.settings.restDefault, notes: '', ss: 0, sets: [{ type: 'N', weight: null, reps: null }, { type: 'N', weight: null, reps: null }, { type: 'N', weight: null, reps: null }] })); render(); } });
A.tMove = (i, d) => { const xs = UI.tmplEdit.exercises; const j = i + d; if (j < 0 || j >= xs.length) return; [xs[i], xs[j]] = [xs[j], xs[i]]; render(); };
A.tDel = i => { UI.tmplEdit.exercises.splice(i, 1); tBlockSync(UI.tmplEdit); render(); };
// Replace keeps the slot (its id, role, place in a block and any priority/lock); a chain target that no longer fits goes.
A.tReplace = i => openPicker({ single: true, title: 'Replace with', near: (UI.tmplEdit.exercises[i] || {}).exId, onPick: ids => {
  const x = UI.tmplEdit.exercises[i]; if (!x || !ids[0]) return; x.exId = ids[0];
  if (x.rx && (x.rx.scheme === 'chain' || x.rx.chainId)) { const ch = chainOf(x.exId); if (!ch) { const { priority, lock } = x.rx; x.rx = rxClean({ scheme: 'none', priority, lock }); if (x.rx.scheme === 'none' && !x.rx.priority && !x.rx.lock) delete x.rx; } else x.rx.chainId = ch[0]; }
  render(); } });
A.tSS = i => { const xs = UI.tmplEdit.exercises; const x = xs[i]; if (blockOf(x.slotId, UI.tmplEdit.blocks)) return; if (x.ss) { const g = x.ss; xs.forEach(y => { if (y.ss === g) y.ss = 0; }); } else { const n = xs[i + 1]; if (!n) { toast('Add another exercise below first'); return; } const g = n.ss || (Math.max(0, ...xs.map(y => y.ss || 0)) % 3) + 1; x.ss = g; n.ss = g; } render(); };
A.tAddSet = i => { const x = UI.tmplEdit.exercises[i]; const l = x.sets[x.sets.length - 1]; x.sets.push({ type: 'N', weight: l ? l.weight : null, reps: l ? l.reps : null }); render(); };
A.tDelSet = (i, j) => { UI.tmplEdit.exercises[i].sets.splice(j, 1); render(); };
A.tType = (i, j) => { const s = UI.tmplEdit.exercises[i].sets[j]; const order = ['N', 'W', 'D', 'F']; s.type = order[(order.indexOf(s.type) + 1) % 4]; render(); };
A.tSet = (i, j, k, v) => { const x = UI.tmplEdit.exercises[i]; const ex = exById(x.exId); if (k === 'reps') x.sets[j].reps = v === '' ? null : +v; else x.sets[j].weight = ex.type === 'dd' ? (v === '' ? null : +v) : fromDisp(v); };
A.saveTemplate = () => {
  const t = UI.tmplEdit; if (!t.name.trim()) { toast('Name your routine'); return; } if (!t.exercises.length) { toast('Add at least one exercise'); return; }
  tBlockSync(t); tfEditorSync(t); if (t.auto) t.auto.estSec = routineEstSec(t); else delete t.auto;
  delete t.isNew; t.updatedAt = Date.now(); S.templates[t.id] = t; save('templates', t.id); UI.tmplEdit = null; checkAchievements(); toast('Routine saved'); UI.stack = []; go('home', {}, false);
};

