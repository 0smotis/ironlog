/* ====================== SESSION REVIEW (Phase 5A; MASTER_PLAN §4.6, §5) ====================== */
// What the app worked out about a finished workout (domain/evaluate.js) and the questions about it (domain/review.js).
//   ReviewCard    verdict + findings, on the workout summary and on the workout's History page
//   ReviewSheet   one question at a time, at most ev.maxQ per sitting, only about what was flagged
//   FlagPill      on History cards · SetMarker on History sets · LastTimeNote under an exercise in the logger
// UI.review = { wid, q, more, step: 'ask' | 'pain' | 'time' | 'body' | 'act', opt, joints, sev, hadMin, skip: Set, n, layer }

function reviewMode() { return (S.settings.autoreg || {}).checkin || 'smart'; }

/* ---- ReviewCard ---- */
function reviewCardHTML(w) {
  const rv = w && w.review; if (!rv) return '';
  const v = verdictText(rv), fs = rv.findings || [], open = reviewOpenCount(w), tone = rv.verdict === 'above' ? 'good' : rv.verdict === 'onPlan' ? '' : 'warn';
  const row = f => {
    const ev = f.cause ? '' : evidenceText(f);
    return `<div class="rvf s${f.sev}"><i></i><div><div>${esc(findingText(f, w))}${f.cause ? ` <span class="pill">${esc(CAUSE_LABEL[f.cause] || f.cause)}</span>` : ''}</div>${ev ? `<div class="small muted">${esc(ev)}</div>` : ''}</div></div>`;
  };
  return `<div class="card stack rvcard ${tone}" id="rvcard_${w.id}" style="gap:8px;text-align:left">
    <div class="row between"><div><div class="eyebrow">Session review</div><b>${esc(v.label)}</b>${v.detail ? ` <span class="small muted">· ${esc(v.detail)}</span>` : ''}</div>${rv.verdict === 'above' ? `<span class="pill good">${I.up}</span>` : tone === 'warn' ? `<span class="pill warn">${I.flag}</span>` : ''}</div>
    ${fs.length ? `<div class="stack" style="gap:6px">${fs.map(row).join('')}</div>` : ''}
    ${open ? `<button class="btn sm primary block" onclick="A.reviewOpen('${w.id}')">Answer ${open} question${open > 1 ? 's' : ''}</button>` : ''}
  </div>`;
}
// Redraws the card wherever it is on screen (the summary modal, the workout page).
function reviewCardSync(wid) {
  const el = document.getElementById('rvcard_' + wid), w = S.workouts[wid];
  if (el && w) { const tmp = document.createElement('div'); tmp.innerHTML = reviewCardHTML(w).trim(); if (tmp.firstElementChild) el.replaceWith(tmp.firstElementChild); else el.remove(); }
  if (typeof nextTimeSync === 'function') nextTimeSync(wid); // Phase 5B card under it
}

/* ---- FlagPill, SetMarker, LastTimeNote ---- */
function flagPillHTML(w) { const p = reviewPill(w); return p ? `<span class="pill ${p.tone}">${p.tone === 'warn' ? I.flag : I.up} ${esc(p.text)}</span>` : ''; }
function setMarkHTML(marks, x, s) { const m = s.p != null && x.slotId ? marks.get(x.slotId + ':' + s.p) : null; return m ? `<span class="setmark ${m.kind}">${esc(m.text)}</span>` : ''; }
function lastTimeNoteHTML(w, x) { if (UI.editingWorkoutId) return ''; const t = lastTimeNote(x.exId, w); return t ? `<div class="small lastnote">${I.flag}<span>${esc(t)}</span></div>` : ''; }

/* ---- Settings → Training ---- */
function reviewSettingsRow() {
  const m = reviewMode(), opt = (v, l) => `<button class="${m === v ? 'on' : ''}" onclick="A.reviewMode('${v}')">${l}</button>`;
  const hint = m === 'off' ? 'Flags what was off after each workout and never asks.' : m === 'always' ? 'Asks about what was flagged, and how hard it was after a clean session.' : 'Asks only when something was off. A workout that went to plan asks nothing.';
  return `<div class="stack" style="gap:6px"><div>Session review<div class="small muted">${hint}</div></div><div class="seg">${opt('smart', "When something's off")}${opt('always', 'Always ask')}${opt('off', 'Flags only')}</div></div>`;
}
A.reviewMode = v => { S.settings.autoreg = { ...(S.settings.autoreg || {}), checkin: v }; save('settings', 'main'); render(); };

/* ---- ReviewSheet ---- */
A.reviewOpen = wid => {
  const w = S.workouts[wid]; if (!w || !w.review) return;
  UI.review = { wid, skip: new Set(), n: 0, layer: null };
  if (!reviewNext()) { UI.review = null; toast('Nothing left to answer'); }
};
// Opens the sheet after Finish when there is something to ask (not in "Flags only" mode).
function reviewAfterFinish(w) { if (w && w.review && reviewMode() !== 'off' && pickQuestions(w).length) setTimeout(() => { if (S.workouts[w.id] && !UI.review) A.reviewOpen(w.id); }, 900); }
// Shows the next question; false when there is none (the sitting is over).
function reviewNext() {
  const R = UI.review, w = R && S.workouts[R.wid]; if (!w) return false;
  const qs = pickQuestions(w, { skip: R.skip, max: evRule('ev.maxQ') - R.n });
  if (!qs.length) { reviewEnd(); return false; }
  Object.assign(R, { q: qs[0], more: qs.length - 1, step: 'ask', opt: null, joints: [], sev: 2, hadMin: 0, n: R.n + 1 });
  reviewAsked(w, R.q); reviewDraw(); return true;
}
function reviewDraw() {
  const R = UI.review; if (!R) return;
  if (R.layer && R.layer.isConnected) { R.layer._onClose = null; R.layer.remove(); }
  R.layer = sheet(reviewSheetHTML(), { onClose: () => reviewEnd(true) });
}
function reviewSheetHTML() {
  const R = UI.review, w = S.workouts[R.wid], q = R.q, o = R.opt != null ? q.options[R.opt] : null;
  const head = `<div class="eyebrow">Session review${R.more ? ` · ${R.more} more after this` : ''}</div><h2 style="margin:2px 0 0;line-height:1.25">${esc(q.prompt)}</h2>`;
  const back = `<button class="btn ghost" onclick="A.reviewBack()">Back</button>`;
  if (R.step === 'pain') {
    const f = (w.review.findings || []).find(x => x.key === q.key), first = f && f.exId && q.slotId ? exMeta(f.exId).movers || [] : [];
    const areas = first.concat(JOINT_AREAS.filter(a => !first.includes(a))), on = a => R.joints.includes(a), note = reviewPainNote(w, R.joints.map(area => ({ area, sev: R.sev })));
    return `${head}<div class="small muted">Where? Tap all that apply.</div><div class="chips">${areas.map(a => `<button class="chip ${on(a) ? 'on' : ''}" onclick="A.reviewJoint('${a}')">${JOINT_LABEL[a]}</button>`).join('')}</div>
      <div class="small muted">How bad?</div><div class="seg">${[[1, 'Noticed it'], [2, 'It limited the lift'], [3, 'Had to stop']].map(([v, l]) => `<button class="${R.sev === v ? 'on' : ''}" onclick="A.reviewSev(${v})">${l}</button>`).join('')}</div>
      ${note ? `<div class="small" style="color:var(--warn)">${esc(note)}</div>` : ''}
      <div class="row" style="gap:8px">${back}<button class="btn primary block" onclick="A.reviewFollowDone()">Save</button></div>`;
  }
  if (R.step === 'time') return `${head}<div class="small muted">How long did you have?</div>
      <div class="row" style="justify-content:center;gap:14px"><button class="btn" onclick="A.reviewMin(-5)">−5</button><b class="tnum" style="font-size:26px;min-width:96px;text-align:center">${R.hadMin} min</b><button class="btn" onclick="A.reviewMin(5)">+5</button></div>
      <div class="row" style="gap:8px">${back}<button class="btn primary block" onclick="A.reviewFollowDone()">Save</button></div>`;
  if (R.step === 'body') return `${head}<div class="small muted">How does your body feel overall?</div>
      <div class="menu rvopts">${['Fresh', 'Normal', 'Beat up'].map((l, i) => `<button onclick="A.reviewBody(${i})">${l}</button>`).join('')}</div>${back}`;
  if (R.step === 'act') return `${head}<div class="small muted">You said: ${esc(o.label)}</div>
      <div class="menu rvopts">${o.acts.map((a, i) => `<button onclick="A.reviewAct(${i})">${esc(a.label)}</button>`).join('')}<button onclick="A.reviewAct(-1)">No, leave the routine as it is</button></div>${back}`;
  return `${head}${q.hint ? `<div class="small muted">From your log: ${esc(q.hint)}</div>` : ''}
    <div class="menu rvopts">${q.options.map((x, i) => `<button onclick="A.reviewPick(${i})">${esc(x.label)}</button>`).join('')}</div>
    <button class="link" style="align-self:center" onclick="A.reviewSkip()">Skip</button>`;
}
A.reviewPick = i => {
  const R = UI.review; if (!R || !R.q) return; const o = R.q.options[i], w = S.workouts[R.wid]; if (!o || !w) return;
  R.opt = i;
  if (o.follow === 'pain') { R.step = 'pain'; R.joints = R.q.joint ? [R.q.joint] : []; reviewDraw(); }
  else if (o.follow === 'time') { R.step = 'time'; R.hadMin = Math.max(5, Math.round((w.end - w.start) / 300000) * 5); reviewDraw(); }
  else if (o.follow === 'body') { R.step = 'body'; reviewDraw(); }
  else if (o.follow === 'act') { R.step = 'act'; reviewDraw(); }
  else if (o.act === 'swapVariation') reviewSwapPick(o);
  else reviewCommit(o, {});
};
A.reviewBack = () => { const R = UI.review; if (!R) return; R.step = 'ask'; R.opt = null; reviewDraw(); };
A.reviewSkip = () => { const R = UI.review; if (!R) return; R.skip.add(R.q.key); reviewNext(); };
A.reviewJoint = a => { const R = UI.review; if (!R) return; R.joints = R.joints.includes(a) ? R.joints.filter(x => x !== a) : R.joints.concat([a]); reviewDraw(); };
A.reviewSev = v => { const R = UI.review; if (!R) return; R.sev = v; reviewDraw(); };
A.reviewMin = d => { const R = UI.review; if (!R) return; R.hadMin = clamp(R.hadMin + d, 5, 240); reviewDraw(); };
A.reviewBody = v => { const R = UI.review; if (!R) return; reviewCommit(R.q.options[R.opt], { body: v }); };
A.reviewAct = i => { const R = UI.review; if (!R) return; const o = R.q.options[R.opt]; reviewCommit(o, i >= 0 ? { act: o.acts[i].act } : {}); };
A.reviewFollowDone = () => {
  const R = UI.review; if (!R) return; const o = R.q.options[R.opt];
  reviewCommit(o, R.step === 'pain' ? { joints: R.joints.map(area => ({ area, sev: R.sev })) } : { hadMin: R.hadMin });
};
// "Swap it" / "Try a variation": the picker opens over the sheet, on the lift's own family.
function reviewSwapPick(o) {
  const R = UI.review, w = S.workouts[R.wid], px = evPlanSlot(w, R.q.slotId);
  openPicker({ single: true, title: 'Replace with', near: px ? px.exId : null, onPick: ids => { if (UI.review === R) reviewCommit(o, {}, ids[0]); } });
}
// Stores the answer, makes the routine edit it asked for, and moves on.
function reviewCommit(o, more, exId) {
  const R = UI.review, w = R && S.workouts[R.wid]; if (!w) return;
  const a = reviewAnswer(w, R.q, o, more); let said = '';
  if (a.act) {
    const r = applyReviewAct(w, a, exId);
    if (r) { if (r.tid) save('templates', r.tid); if (r.save) r.save.forEach(([c, id]) => save(c, id)); said = r.text; undoName(r.text); }
    else { delete a.act; resolveAnswers(w); }
  }
  if (typeof arAfterReview === 'function') arAfterReview(w); // Phase 5B: the next session follows the answer
  save('workouts', w.id);
  if (said) { toast(said, 3500); R.said = true; }
  if (a.cause === 'logging') { reviewEnd(false, true); A.editWorkout(w.id); toast('Fix the numbers, then Save'); return; }
  reviewNext();
}
// The sitting is over: every question answered or skipped (closed = false), or the sheet was dismissed.
function reviewEnd(dismissed, silent) {
  const R = UI.review; if (!R) return; UI.review = null;
  if (R.layer && R.layer.isConnected && !dismissed) { R.layer._onClose = null; R.layer.remove(); }
  const w = S.workouts[R.wid]; if (!w || !w.review) return;
  reviewClose(w); saveQuiet('workouts', w.id);
  reviewCardSync(w.id); if (UI.view === 'workoutDetail' && UI.params.id === w.id && !document.getElementById('rvcard_' + w.id)) render();
  if (!dismissed && !silent && !R.said && (w.review.answers || []).length) toast('Noted');
}
