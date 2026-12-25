/* ====================== NEXT TIME (Phase 5B; MASTER_PLAN §4.2, §5) ====================== */
// What auto-regulation (domain/autoreg.js) took from a finished session, and the lifter's say on it.
//   NextTimeCard   under the review card on the summary and on the workout's History page: every change with its
//                  reason and Undo (or Apply in "ask first" mode), the time fit and the deload proposal
//   AutoBadge      under an exercise in the logger: what was changed for today; opens the LiftSheet
//   LiftSheet      the lift's next prescription, its last decisions, clear a hold, start over, lock in this routine
//   CapPrompt      at 85 % of the routine's time cap with planned sets left

/* ---- NextTimeCard ---- */
function nextTimeCardHTML(w) {
  const ar = w && w.autoreg; if (!ar || !arOn()) return '';
  const decs = (ar.decisions || []), ses = ar.session || [];
  const rows = decs.map(d => {
    const t = arDecisionText(d), latest = arIsLatest(w, d), moved = d.action !== 'hold' || !!d.set;
    if (!moved && !d.undone && ['R2', 'DL'].includes(d.ruleId)) return ''; // nothing to tell
    const btn = !latest ? '' : d.undone ? `<button class="btn xs" onclick="A.ntChoose('${w.id}','${d.slotId}',0)">Apply</button>` : moved ? `<button class="btn xs ghost" onclick="A.ntChoose('${w.id}','${d.slotId}',1)">Undo</button>` : '';
    const ic = d.undone ? '' : t.tone === 'up' ? `<span class="pill good">${I.up}</span>` : t.tone === 'down' ? `<span class="pill warn">${I.down}</span>` : '';
    const was = d.undone ? arValText(d, d.from) + ' → ' + arValText(d, d.to) : '';
    return `<div class="nextrow ${d.undone ? 'off' : ''}"><div class="nt"><div><b>${esc(t.name)}</b> ${ic}</div><div>${d.undone ? `<span class="nt">${esc(was)}</span>` : esc(t.text)}</div><div class="small muted">${esc(d.undone ? 'Kept as it was' : d.set ? 'Your choice' : d.reason)}${!latest ? ' · a later session has moved on from this' : ''}</div></div>${btn}</div>`;
  }).filter(Boolean);
  const srows = ses.map((it, i) => {
    const t = arSessionText(it), wait = !it.accepted && !it.undone && !it.declined;
    const btn = it.action === 'saveFirst' ? '' : it.accepted ? `<button class="btn xs ghost" onclick="A.ntSes('${w.id}',${i},0)">Undo</button>` : `<div class="row" style="gap:6px;flex:none"><button class="btn xs primary" onclick="A.ntSes('${w.id}',${i},1)">Apply</button>${wait ? `<button class="btn xs ghost" onclick="A.ntSes('${w.id}',${i},0)">Not now</button>` : ''}</div>`;
    return `<div class="nextrow"><div class="nt"><div><b>${esc(t.title)}</b>${it.accepted ? ' <span class="pill auto">Applied</span>' : ''}</div><div class="small muted">${esc(t.text)}</div></div>${btn}</div>`;
  });
  if (!rows.length && !srows.length) return '';
  const confirm = (S.settings.autoreg || {}).apply === 'confirm';
  return `<div class="card stack" id="ntcard_${w.id}" style="gap:10px;text-align:left"><div><div class="eyebrow">Next time</div><span class="small muted">${confirm ? 'Suggested from this session. Nothing changes until you apply it.' : 'Changed from this session. Undo any of it.'}</span></div>${rows.join('')}${srows.join('')}</div>`;
}
// Redraws the card where it is on screen; called by reviewCardSync after every answer.
function nextTimeSync(wid) {
  const w = S.workouts[wid]; if (!w) return;
  const el = document.getElementById('ntcard_' + wid), html = nextTimeCardHTML(w).trim(), tmp = document.createElement('div'); tmp.innerHTML = html;
  if (el) { if (tmp.firstElementChild) el.replaceWith(tmp.firstElementChild); else el.remove(); }
  else if (tmp.firstElementChild) { const rv = document.getElementById('rvcard_' + wid); if (rv) rv.after(tmp.firstElementChild); }
}
A.ntChoose = (wid, slotId, keep) => {
  const w = S.workouts[wid]; if (!w) return;
  if (!arChoose(w, slotId, keep ? { undone: true } : {})) return;
  undoName(keep ? 'Kept the lift as it was' : 'Applied the change for next time'); nextTimeSync(wid);
  toast(keep ? 'Next time stays as it was' : 'Applied for next time');
};
A.ntSes = (wid, i, yes) => {
  const w = S.workouts[wid], it = w && w.autoreg && (w.autoreg.session || [])[i]; if (!it) return;
  const was = it.accepted; if (!arAnswerSession(w, i, !!yes)) return;
  const t = arSessionText(it);
  undoName(yes ? t.title : was ? 'Undid: ' + t.title : 'Declined: ' + t.title); nextTimeSync(wid);
  toast(yes ? (it.ruleId === 'R10' ? 'Deload week set. Loads pick up where they were after it.' : 'Routine fitted') : was ? 'Taken back' : 'Left as it is');
};

/* ---- AutoBadge (logger) ---- */
function autoBadgeHTML(w, x) {
  if (UI.editingWorkoutId || !arOn()) return '';
  const px = w && w.plan && x.slotId ? (w.plan.exercises || []).find(p => p.slotId === x.slotId) : null; if (!px || !arActive(px.rx)) return '';
  const key = px.base || px.exId, st = S.liftStates[key], adj = px.adj;
  if (!adj && !st) return '';
  return `<div class="small"><button class="pill auto" style="border:0" onclick="A.liftSheet('${key}','${x.slotId}')">Auto</button>${adj && adj.text ? ` <span class="muted">${esc(adj.text)}</span>` : adj ? ' <span class="muted">set from your last session</span>' : ''}</div>`;
}

/* ---- LiftSheet ---- */
A.liftSheet = (exId, slotId) => {
  const st = S.liftStates[exId], ex = exById(exId), w = S.active, t = w && w.templateId ? S.templates[w.templateId] : null;
  const tx = t && slotId ? (t.exercises || []).find(e => e.slotId === slotId) : null;
  const vs = st ? Object.entries(st.v || {}) : [];
  const next = vs.map(([k, v]) => {
    const [scheme, lo, hi] = k.split(':'), d = { mode: arMode({ scheme }, exById(v.tier || exId)), exId, done: exId };
    const val = scheme === 'dup' ? Object.entries(v.zones || {}).map(([z, o]) => `${z} ${evLoadText(ex.type, o.weight)} × ${o.reps}`).join(' · ') : arValText(d, v);
    return `<div class="row between"><span class="small muted">${esc((RX_SCHEMES[scheme] || {}).label || scheme)}${lo ? ` · ${lo}${hi && hi !== lo ? '–' + hi : ''}` : ''}</span><b>${esc(val || 'as written')}</b></div>${v.stall ? `<div class="small muted">Stalled ${v.stall} time${v.stall > 1 ? 's' : ''} running</div>` : ''}`;
  }).join('');
  const log = st ? (st.log || []).slice().reverse().map(l => { const d = { mode: arMode({ scheme: l.variant.split(':')[0] }, exById(exId)), exId, done: exId }, a = arValText(d, l.from), b = arValText(d, l.to); return `<div class="row between small"><span class="muted">${fmtDate(l.at, { month: 'short', day: 'numeric' })}</span><span>${esc(a === b ? b + ' again' : a + ' → ' + b)}${l.action === 'kept' ? ' <span class="muted">(kept)</span>' : ''}</span></div>`; }).join('') : '';
  const hold = st && st.hold ? `<div class="card stack" style="gap:6px"><div class="small">${st.hold.reason === 'pain' ? 'On a pain hold since' : 'Holding for form since'} ${fmtDate(st.hold.since, { month: 'short', day: 'numeric' })}: no increases until you clear it.${st.hold.reason === 'pain' && Date.now() - st.hold.since > 14 * DAY ? ' Two weeks on, it\'s worth having a professional look at it.' : ''}</div><button class="btn sm" onclick="A.liftMark('${exId}','clear')">Clear the hold</button></div>` : '';
  sheet(`<h2>${esc(ex.name)}</h2><div class="small muted" style="margin:-4px 0 4px">Auto-regulation · what your next session starts from</div>
    ${next || '<div class="small muted">Nothing yet: it starts from the routine as written.</div>'}${hold}
    ${log ? `<div class="eyebrow" style="margin-top:6px">Last sessions</div>${log}` : ''}
    <div class="row" style="gap:8px;flex-wrap:wrap">${st ? `<button class="btn sm ghost" onclick="A.liftMark('${exId}','reset')">Start over from the routine</button>` : ''}${tx && tx.rx ? `<button class="btn sm ghost" onclick="A.liftLock('${t.id}','${slotId}')">Lock it in this routine</button>` : ''}<button class="btn sm primary" style="margin-left:auto" onclick="A.closeLayer()">Done</button></div>`);
};
A.liftMark = (exId, kind) => { arMark(exId, kind); undoName(kind === 'clear' ? 'Cleared the hold' : 'Started the lift over'); closeLayer(); toast(kind === 'clear' ? 'Hold cleared' : `${exById(exId).name} starts over from the routine`); render(); };
A.liftLock = (tid, slotId) => {
  const t = S.templates[tid], x = t && (t.exercises || []).find(e => e.slotId === slotId); if (!x || !x.rx) return;
  x.rx.lock = true; t.updatedAt = Date.now(); save('templates', tid); undoName('Locked the lift'); closeLayer(); toast('Locked: auto-regulation leaves it alone in this routine. Unlock it in the routine editor.', 4000);
};

/* ---- Settings → Training ---- */
function arSettingsRows() {
  const a = S.settings.autoreg || {}, on = a.on !== false, mode = a.apply === 'confirm' ? 'confirm' : 'auto', inc = arIncs();
  const seg = (cur, key, opts) => `<div class="seg" style="width:auto">${opts.map(([v, l]) => `<button class="${cur === v ? 'on' : ''}" onclick="A.arSet('${key}',${typeof v === 'string' ? `'${v}'` : v})">${l}</button>`).join('')}</div>`;
  const num = (k, l) => `<label class="small" style="display:flex;flex-direction:column;gap:2px;flex:1;min-width:0">${l}<input class="input" style="padding:6px 8px" inputmode="decimal" value="${toDisp(inc[k])}" onchange="A.arInc('${k}',this.value)"></label>`;
  return `<div class="row between"><span>Auto-regulation<div class="small muted">Adjusts the next session of lifts that have a target &amp; progression, from what you did and what you told the review. Every change is shown with Undo.</div></span>${seg(on, 'on', [[true, 'On'], [false, 'Off']])}</div>
    ${on ? `<div class="row between"><span>Changes<div class="small muted">${mode === 'auto' ? 'Applied by themselves; undo any of them on the Next time card.' : 'Shown as suggestions; nothing changes until you apply it.'}</div></span>${seg(mode, 'apply', [['auto', 'Automatic'], ['confirm', 'Ask first']])}</div>
    <div class="stack" style="gap:6px"><div>Smallest jump (${unit()})</div><div class="row" style="gap:6px">${num('upper', 'Bar, upper')}${num('lower', 'Bar, lower')}${num('dumbbell', 'Dumbbell')}${num('machine', 'Machine')}</div></div>` : ''}`;
}
A.arSet = (k, v) => { S.settings.autoreg = { ...(S.settings.autoreg || {}), [k]: v }; save('settings', 'main'); if (k === 'on') arRebuildSave(); render(); };
A.arInc = (k, v) => { const n = fromDisp(parseFloat(v)); if (!(n > 0)) { render(); return; } S.settings.increments = { ...arIncs(), [k]: Math.round(n * 100) / 100 }; save('settings', 'main'); render(); };

/* ---- CapPrompt: 85 % of the time cap with planned sets left ---- */
function capPromptTick(w) {
  if (!w || UI.editingWorkoutId || w.capPrompt || !w.plan || !(+w.plan.capSec > 0) || !arOn() || workoutKind(w) === 'mobility') return;
  const p = (Date.now() - w.start) / 1000 / w.plan.capSec; if (p < rule('ar.capPrompt') || p > 1.5) return;
  const left = arUndonePlanned(w); if (!left || document.querySelector('#layer').lastElementChild || UI.view !== 'workout') return;
  const mins = Math.max(0, Math.round((w.plan.capSec - (Date.now() - w.start) / 1000) / 60));
  w.capPrompt = { at: Date.now(), choice: 'keep' }; save('active', 'main');
  sheet(`<div class="eyebrow">Time check</div><h2 style="margin:2px 0 0;line-height:1.25">${mins ? `${mins} min left of your ${Math.round(w.plan.capSec / 60)}-min cap` : `That's your ${Math.round(w.plan.capSec / 60)}-min cap`}, ${left} set${left > 1 ? 's' : ''} to go</h2>
    <div class="menu rvopts"><button onclick="A.capPrompt('superset')">Superset what's left</button><button onclick="A.capPrompt('drop')">Drop to 2 sets each</button><button onclick="A.capPrompt('keep')">Keep going</button></div>`);
}
A.capPrompt = choice => {
  const w = S.active; closeLayer(); if (!w || !w.plan) return;
  const roles = slotRoles(w.plan.exercises, w.plan.blocks || []), roleOf = {}; w.plan.exercises.forEach((p, i) => { roleOf[p.slotId] = roles[i]; });
  const blocks = w.blocks || [], open = x => x.sets.some(s => !s.done) && !blockOf(x.slotId, blocks);
  let n = 0;
  if (choice === 'superset') {
    const idle = w.exercises.filter(x => open(x) && !x.ss && !x.sets.some(s => s.done)); let g = Math.max(0, ...w.exercises.map(x => +x.ss || 0));
    for (let k = 0; k + 1 < idle.length; k += 2) { const a = idle[k], b = idle[k + 1]; if (w.exercises.indexOf(b) !== w.exercises.indexOf(a) + 1) { k--; continue; } g++; a.ss = g; b.ss = g; n++; }
  } else if (choice === 'drop') {
    w.exercises.forEach(x => { if (!open(x) || roleOf[x.slotId] === 'main') return; let work = x.sets.filter(isWorkingSet).length; for (let k = x.sets.length - 1; k >= 0 && work > 2; k--) { const s = x.sets[k]; if (isWorkingSet(s) && !s.done) { x.sets.splice(k, 1); work--; n++; } } });
  }
  w.capPrompt = { at: Date.now(), choice }; save('active', 'main'); render();
  toast(choice === 'keep' ? 'Carry on' : n ? (choice === 'superset' ? `${n} superset${n > 1 ? 's' : ''} made from what's left` : `${n} set${n > 1 ? 's' : ''} dropped; main lifts untouched`) : 'Nothing left to change');
};
