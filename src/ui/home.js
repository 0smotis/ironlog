/* ====================== HOME ====================== */
function vHome() {
  const lv = levelInfo(totalXP()), st = streakInfo();
  const mine = Object.values(S.templates).filter(t => !t.example).sort((a, b) => (b.lastUsed || b.updatedAt || 0) - (a.lastUsed || a.updatedAt || 0));
  const examples = exampleTemplates().filter(t => !S.templates[t.id] && !(S.profile.hiddenEx || []).includes(t.id));
  const folders = [...new Set(mine.map(t => t.folder).filter(Boolean))];
  const tmplCard = t => { const n = t.exercises.length; const names = t.exercises.slice(0, 4).map(x => exById(x.exId).name).join(', ') + (n > 4 ? ` +${n - 4} more` : ''); return `<button class="card stack" style="text-align:left;gap:6px" onclick="A.tmplMenu('${t.id}')"><div class="row between"><div class="title" style="font-weight:600">${esc(t.name)}</div><span class="muted">${I.more}</span></div><div class="small muted" style="line-height:1.35">${esc(names)}</div>${t.lastUsed ? `<div class="small muted">Last: ${relDate(t.lastUsed)}</div>` : ''}</button>`; };
  const hour = new Date().getHours(); const greet = hour < 12 ? 'Morning' : hour < 18 ? 'Afternoon' : 'Evening';
  return `${topbar(`${greet}, ${S.settings.name || 'lifter'}`)}
  <div class="card row" style="gap:14px">
    ${ringHTML(lv)}
    <div class="stack" style="flex:1;gap:4px;min-width:0">
      <div class="row between"><div><b>Level ${lv.level}</b> · ${esc(lv.title)}</div><span class="small muted tnum">${lv.xp.toLocaleString()} XP</span></div>
      <div class="bar"><i style="width:${Math.round(lv.pct * 100)}%"></i></div>
      <div class="small muted">${(lv.next - lv.xp).toLocaleString()} XP to level ${lv.level + 1}</div>
      <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:2px"><span class="pill ${st.alive && st.current ? 'acc' : ''}">${I.flame} ${st.current} wk streak</span><span class="pill ${st.thisWeek >= st.target ? 'good' : ''}">${st.thisWeek}/${st.target} this week</span></div>
    </div>
  </div>
  ${dailyGoalsCard()}
  ${chartCarousel()}
  ${homeCalendar()}
  ${S.active ? `<button class="card accent stack" style="text-align:left;gap:4px" onclick="A.resume()"><div class="eyebrow">Workout in progress</div><div class="row between"><b style="font-size:18px;font-family:var(--display)">${esc(S.active.name)}</b><span class="num">${fmtDur((Date.now() - S.active.start) / 1000)}</span></div><div class="small">${S.active.exercises.length} exercises · tap to resume</div></button>`
      : `<button class="btn primary block" style="min-height:52px;font-size:16px" onclick="A.startEmpty()">${I.plus} Start an empty workout</button>`}
  <button class="card row mobquick" style="gap:12px;text-align:left" onclick="A.openMobility()"><span class="mobplay">${I.stretch}</span><div style="flex:1;min-width:0"><b>Mobility</b><div class="small muted">Express 3–5 min · Standard 10–12 · Deep Recovery 20+</div></div>${I.chev}</button>
  ${figHomeCard()}
  <div class="sechead"><h2>My routines</h2><div class="row" style="gap:12px"><button class="link" onclick="A.importRoutine()">Import</button><button class="link" onclick="A.newFolder()">+ Folder</button><button class="link" onclick="A.newTemplate()">+ Routine</button></div></div>
  ${mine.length ? '' : `<div class="empty">No routines yet. Build one, or save a finished workout as a routine.</div>`}
  ${folders.map(f => `<div class="eyebrow" style="margin-top:2px">${esc(f)}</div><div class="grid2">${mine.filter(t => t.folder === f).map(tmplCard).join('')}</div>`).join('')}
  ${mine.some(t => !t.folder) ? `${folders.length ? '<div class="eyebrow">Unfiled</div>' : ''}<div class="grid2">${mine.filter(t => !t.folder).map(tmplCard).join('')}</div>` : ''}
  ${examples.length ? `<div class="sechead"><h2>Example routines</h2></div><div class="grid2">${examples.map(tmplCard).join('')}</div>` : ''}`;
}
function ringHTML(lv) { const r = 30, c = 2 * Math.PI * r; return `<div class="ring"><svg viewBox="0 0 72 72"><circle cx="36" cy="36" r="${r}" fill="none" stroke="var(--surface2)" stroke-width="6"/><circle cx="36" cy="36" r="${r}" fill="none" stroke="var(--accent)" stroke-width="6" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - lv.pct)}"/></svg><div class="lv"><small>Level</small>${lv.level}</div></div>`; }
A.newFolder = async () => { const n = await promptDlg('New folder', '', 'e.g. Push / Pull / Legs'); if (!n) return; S.profile.folders = [...new Set([...(S.profile.folders || []), n])]; save('profile', 'main'); toast(`Folder "${n}" ready — assign routines to it from their menu`); };
A.tmplMenu = id => {
  const t = S.templates[id] || exampleTemplates().find(x => x.id === id); if (!t) return;
  const isEx = !!t.example && !S.templates[id];
  sheet(`<h2>${esc(t.name)}</h2><div class="stack" style="gap:6px">${t.exercises.map(x => `<div class="row between small"><span>${esc(exById(x.exId).name)}</span><span class="muted">${x.sets.length} sets</span></div>`).join('')}</div>
  <button class="btn primary block" onclick="A.closeLayer();A.startTemplate('${id}')">Start routine</button>
  <div class="menu">
    <button onclick="A.closeLayer();A.editTemplate('${id}')">${I.edit} ${isEx ? 'Copy & edit' : 'Edit routine'}</button>
    <button onclick="A.closeLayer();A.exportRoutine('${id}')">${I.copy} Export / share as text</button>
    ${isEx ? '' : `<button onclick="A.closeLayer();A.dupTemplate('${id}')">${I.copy} Duplicate</button>
    <button onclick="A.closeLayer();A.dailySheet('${id}')">${I.clock} ${t.daily ? 'Daily routine & reminder (on)' : 'Make it a daily, with a reminder'}</button>
    <button onclick="A.closeLayer();A.moveTemplate('${id}')">${I.note} Move to folder</button>
    <button class="danger" onclick="A.closeLayer();A.delTemplate('${id}')">${I.trash} Delete routine</button>`}
  </div>`);
};
A.moveTemplate = async id => { const t = S.templates[id]; const fs = [...new Set([...(S.profile.folders || []), ...Object.values(S.templates).map(x => x.folder).filter(Boolean)])]; sheet(`<h2>Move to folder</h2><div class="menu">${fs.map(f => `<button onclick="A.setFolder('${id}',${JSON.stringify(f).replace(/"/g, '&quot;')})">${I.note} ${esc(f)}</button>`).join('')}<button onclick="A.setFolder('${id}','')">${I.x} No folder</button><button onclick="A.closeLayer();A.newFolderFor('${id}')">${I.plus} New folder…</button></div>`); };
A.setFolder = (id, f) => { S.templates[id].folder = f; save('templates', id); closeLayer(); render(); };
A.newFolderFor = async id => { const n = await promptDlg('New folder'); if (!n) return; S.profile.folders = [...new Set([...(S.profile.folders || []), n])]; save('profile', 'main'); A.setFolder(id, n); };
A.dupTemplate = id => { const t = JSON.parse(JSON.stringify(S.templates[id])); t.id = uid(); t.name += ' (copy)'; t.createdAt = t.updatedAt = Date.now(); delete t.lastUsed; delete t.daily; delete t.remindAt; S.templates[t.id] = t; save('templates', t.id); render(); };
A.delTemplate = async id => { const p = activeProgram(), inPlan = !!(p && (p.templateIds || []).includes(id)); if (await confirmDlg('Delete routine?', `"${S.templates[id].name}" will be removed. Your workout history stays.${inPlan ? ' It is in your weekly plan: those days will show "routine removed" until you re-plan.' : ''}`, 'Delete', true)) { delete S.templates[id]; save('templates', id); render(); } };


