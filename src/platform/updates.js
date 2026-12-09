/* ---------- app updates (Android app): new versions of this page arrive from GitHub on their own ---------- */
const UPD = { info: null };
function flushLocal() { if (!store.persist) return; clearTimeout(store.lsTimer); writeLocalNow(); }
document.addEventListener('pause', flushLocal); // Capacitor: app going to the background (an update may switch in)
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushLocal(); });
function updReady() {
  if (!wnNative()) return;
  // saving starts only after the updater has been told this page works (a page that never gets here is rolled back untouched)
  wnCall('webReady').then(r => { if (r && r.updated) setTimeout(() => toast(`IronLog updated${r.notes ? ' — ' + r.notes : ''}`, 6000), 800); }).catch(() => { }).then(() => openPersist());
  updInfo();
}
function updInfo() { if (!wnNative()) return Promise.resolve(); return wnCall('webInfo').then(r => { UPD.info = r; if (UI.view === 'settings' && !$('#layer').lastElementChild) render(); }).catch(() => { }); }
function fmtWebVer(v) { v = String(v || ''); return v.length >= 12 ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)} ${v.slice(8, 10)}:${v.slice(10, 12)} UTC` : (v || '—'); }
function updateCard() {
  if (typeof wnNative !== 'function' || !wnNative()) return '';
  const i = UPD.info || {};
  return `<div class="card stack" style="gap:10px"><div class="eyebrow">App updates</div>
    <div class="small muted">New versions download from GitHub by themselves and switch in the next time IronLog goes to the background — nothing to tap. Changes to the Android app itself (notifications, permissions, icon) come through Obtainium.</div>
    <div class="small">Page version <b>${esc(fmtWebVer(i.running))}</b>${i.staged ? ` · <span class="pill good">${esc(fmtWebVer(i.staged))} downloaded</span>` : ''}<div class="muted">App ${esc(i.app || '')}${i.lastCheck ? ` · last checked ${fmtDate(i.lastCheck, { month: 'short', day: 'numeric' })} ${fmtTime(i.lastCheck)}` : ''}</div></div>
    ${i.lastError ? `<div class="small" style="color:var(--warn)">${esc(i.lastError)}</div>` : ''}
    <div class="field"><label class="lab" for="gh_token">GitHub access token ${i.hasToken ? '<span class="pill good">saved</span>' : '<span class="pill acc">needed for updates</span>'}</label>
      <div class="row"><input class="f" id="gh_token" type="password" autocomplete="off" spellcheck="false" placeholder="${i.hasToken ? 'Paste a new token to replace it' : 'github_pat_…'}"><button class="btn sm" onclick="A.saveToken()">Save</button></div>
      <div class="small muted" style="margin-top:4px">Read-only token for the private ironlog repo. Stays on this phone only.</div></div>
    <div class="row"><button class="btn block" onclick="A.checkUpdate()">Check now</button>${i.staged ? '<button class="btn primary block" onclick="A.applyUpdate()">Update now</button>' : ''}</div></div>`;
}
A.saveToken = () => {
  const t = ($('#gh_token').value || '').trim();
  if (t && !/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(t)) { toast("That doesn't look like a GitHub token — it should start with github_pat_"); return; }
  wnCall('setToken', { token: t }).then(() => { toast(t ? 'Token saved — checking for updates' : 'Token removed'); if (t) A.checkUpdate(); else updInfo(); }).catch(e => toast('Could not save: ' + (e && e.message || e)));
};
A.checkUpdate = () => {
  toast('Checking GitHub…');
  wnCall('checkUpdate').then(r => {
    if (r.status === 'ready') toast('Update downloaded — tap Update now, or it switches in next time you leave the app');
    else if (r.status === 'none') toast("You're on the latest version");
    else if (r.status === 'busy') toast('Already checking — try again in a moment');
    else toast("Couldn't check for updates: " + (r.message || 'no connection'), 5000);
    updInfo();
  }).catch(e => toast("Couldn't check for updates: " + (e && e.message || e), 5000));
};
A.applyUpdate = async () => {
  if (RT.end > Date.now()) { toast('Finish or skip your rest first — the update reloads the app'); return; }
  if (!(await confirmDlg('Update now?', 'IronLog reloads with the new version. Your workout in progress and all your data stay as they are.', 'Update'))) return;
  flushLocal(); wnCall('applyUpdate').catch(e => toast('Update failed: ' + (e && e.message || e)));
};
