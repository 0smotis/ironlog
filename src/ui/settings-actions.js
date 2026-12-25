function soundCard() {
  const s = S.settings; const native = typeof wnNative === 'function' && wnNative();
  const tog = (label, k, hint = '') => `<div class="row between"><span>${label}${hint ? `<div class="small muted">${hint}</div>` : ''}</span><button class="btn xs ${s[k] ? 'good' : ''}" onclick="A.set('${k}',${!s[k]})">${s[k] ? 'On' : 'Off'}</button></div>`;
  return `<div class="card stack" style="gap:12px"><div class="eyebrow">Sounds & alerts</div>
    ${tog('Sound', 'sound')}
    <div class="row between"><span>Volume</span><input type="range" id="snd_vol" min="0" max="1" step="0.05" value="${s.soundVolume ?? 0.8}" style="width:160px;accent-color:var(--accent)" onchange="A.setPath('soundVolume',+this.value);playSnd('rest_'+S.settings.restSound,1,true)"></div>
    <div><div class="small" style="margin-bottom:6px">Rest-over sound <span class="muted">· tap to hear it</span></div><div class="chips">${REST_SOUNDS.map(([k, l]) => `<button class="chip ${s.restSound === k ? 'on' : ''}" onclick="A.pickRestSound('${k}')">${l}</button>`).join('')}</div></div>
    ${tog('3-2-1 countdown ticks', 'countdownTicks', 'Ticks in the last three seconds of rest and of timed sets')}
    <div><div class="small" style="margin-bottom:6px">Timed-set lead-in <span class="muted">· get-ready countdown before planks, hangs, holds</span></div><div class="chips">${[[0, 'Off'], [3, '3 s'], [5, '5 s'], [10, '10 s']].map(([v, l]) => `<button class="chip ${(s.holdLeadIn ?? 3) === v ? 'on' : ''}" onclick="A.set('holdLeadIn',${v})">${l}</button>`).join('')}</div></div>
    ${tog('Set-complete click', 'setSound')}
    ${tog('Celebration sounds', 'celebrateSounds', 'PRs, level-ups, achievements, figurines, finishing a workout')}
    ${tog('Vibrate', 'vibrate', 'Phones only')}
    <div><div class="small" style="margin-bottom:6px">Vibration pattern</div><div class="chips">${VIBE_LABELS.map(([k, l]) => `<button class="chip ${s.vibePattern === k ? 'on' : ''}" onclick="A.pickVibe('${k}')">${l}</button>`).join('')}</div></div>
    ${tog('Ring through silent mode', 'alarmStream', 'Android app: plays the rest alarm on the alarm volume, like a clock alarm')}
    ${tog('Show details on lock screen', 'lockDetails', 'Android app: exercise, set and timer visible without unlocking')}
    ${tog('Keep banner from being swiped away', 'pinBanner', 'Android app: the workout banner stays put until you finish or cancel the workout')}
    <button class="btn block" onclick="A.testAlert()">${native ? 'Test lock-screen alert (5 s)' : 'Test rest alert'}</button>
    ${native ? '' : '<div class="small muted">Lock-screen notifications and alarms that ring with the screen off need the IronLog Android app; in a browser the sound plays while the page is open.</div>'}
  </div>`;
}
A.pickRestSound = k => { S.settings.restSound = k; save('settings', 'main'); playSnd('rest_' + k, 1, true); render(); WN.last = ''; wnSync(true); };
A.pickVibe = k => { S.settings.vibePattern = k; save('settings', 'main'); if (k !== 'off') vibe(k); render(); WN.last = ''; wnSync(true); };
A.testAlert = () => {
  primeAudio();
  if (typeof wnNative === 'function' && wnNative()) { wnCall('test', { ...wnSoundOpts(), seconds: 5 }).then(() => toast('Lock your phone — the alert fires in 5 s')).catch(e => toast('Test failed: ' + (e && e.message || e))); return; }
  toast('Rest alert in 5 s'); let n = 5; const t = setInterval(() => { n--; if (n <= 3 && n >= 1) sfx.tick(); if (n <= 0) { clearInterval(t); beep(); } }, 1000);
};
A.set = (k, v) => { S.settings[k] = v; save('settings', 'main'); applyTheme(); render(); if (['workoutNotif', 'sound', 'vibrate', 'countdownTicks', 'alarmStream', 'lockDetails', 'pinBanner'].includes(k)) { WN.last = ''; wnSync(true); } if (k === 'dailyNotif') dailySync(true); };
A.setPath = (p, v) => { const ks = p.split('.'); let o = S.settings; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]]; o[ks[ks.length - 1]] = v; save('settings', 'main'); if (p === 'soundVolume') { WN.last = ''; wnSync(true); } };
A.setPlates = v => { const ps = v.split(/[,\s]+/).map(x => fromDisp(x)).filter(x => x > 0); if (ps.length) { S.settings.plates = ps.sort((a, b) => b - a); save('settings', 'main'); render(); } };
A.exportData = async () => {
  const json = JSON.stringify({ app: 'IronLog', version: 2, exported: new Date().toISOString(), data: S }, null, 1); // v2: includes the schema v2 collections
  let dl = null; try { dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null; } catch (e) { }
  sheet(`<h2>Export</h2><p class="small muted" style="margin:0">Copy this backup somewhere safe, or save it as a file.</p><textarea class="f" style="min-height:160px;font-family:monospace;font-size:11px" readonly id="ex_json">${esc(json)}</textarea><div class="row"><button class="btn block" onclick="navigator.clipboard&&navigator.clipboard.writeText(document.getElementById('ex_json').value).then(()=>toast('Copied'))">Copy</button>${dl ? `<button class="btn primary block" id="ex_dl">Save file</button>` : ''}</div>`);
  if (dl) $('#ex_dl').onclick = () => dl.save({ filename: `ironlog-backup-${dateKey(Date.now())}.json`, data: json }).then(() => toast('Saved')).catch(() => { });
};
A.importData = () => {
  sheet(`<h2>Import</h2><p class="small muted" style="margin:0">Paste an IronLog backup, or choose the file. This replaces everything currently stored.</p><input type="file" accept="application/json,.json" id="im_file" class="f"><textarea class="f" style="min-height:140px;font-family:monospace;font-size:11px" id="im_json" placeholder="{ ... }"></textarea><button class="btn primary block" onclick="A.doImport()">Import</button>`);
  $('#im_file').onchange = e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { $('#im_json').value = r.result; }; r.readAsText(f); };
};
A.doImport = async () => {
  let obj; try { obj = JSON.parse($('#im_json').value); } catch (e) { toast('That is not valid JSON'); return; }
  if (obj && obj.type === 'patch') { closeLayer(); A.previewPatch(obj); return; }
  const data = obj.data || obj; if (!data.workouts && !data.settings) { toast('Not an IronLog backup'); return; }
  if (+obj.version > 2) { toast('This backup is from a newer IronLog. Update the app first.', 5000); return; }
  if (!(await confirmDlg('Replace all data?', 'Everything currently stored will be overwritten by the backup. You can undo this until you close the app.', 'Import', true))) return;
  undoName('Replaced everything with a backup');
  // delete existing docs in db, then write imported
  MAP_COLLS.forEach(c => Object.keys(S[c] || {}).forEach(id => { if (!(data[c] && data[c][id])) dbWrite(c, id, null); }));
  // backup version 1 has no v2 collections: importing it clears them, like everything else; then it is migrated
  mergeState({ ...emptyExt(), ...data }); runMigrate('import');
  save('settings', 'main'); save('profile', 'main'); save('measurements', 'main'); save('active', 'main'); save('progression', 'main'); save('audit', 'main');
  MAP_COLLS.forEach(c => Object.keys(S[c]).forEach(id => save(c, id)));
  arRebuildSave(); // lift states are a cache of the history just loaded
  undoScan();
  closeLayer(); applyTheme(); toast('Imported'); render();
};
