/* ---------- toasts / sheets / dialogs ---------- */
// One at a time (they share a spot). toast.last is this task's toast, so an undo step made by the same tap can put its Undo on it (ui/undo.js).
function toast(msg, ms = 2200) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; $$('#toasts .toast').forEach(x => x.remove()); $('#toasts').appendChild(t);
  t._t = setTimeout(() => t.remove(), ms); toast.last = t; setTimeout(() => { if (toast.last === t) toast.last = null; }, 50); return t;
}
function openLayer(html, { center = false, onClose } = {}) {
  const o = document.createElement('div'); o.className = 'overlay' + (center ? ' center' : ''); o.innerHTML = html;
  o.addEventListener('click', e => { if (e.target === o) closeLayer(); });
  o._onClose = onClose; $('#layer').appendChild(o); const f = o.querySelector('[autofocus]'); if (f) setTimeout(() => f.focus(), 50);
  return o;
}
function closeLayer() { const o = $('#layer').lastElementChild; if (o) { if (o._onClose) o._onClose(); o.remove(); } }
A.closeLayer = closeLayer;
/* form-video actions (see exVideoList) */
A.videoSheet = id => { const ex = exById(id); sheet(`<h2>${esc(ex.name)}</h2><div class="small muted" style="margin:-4px 0 6px">Form videos</div><div class="list">${exVideoList(id).map(vidRow).join('')}</div><div class="row" style="gap:8px;margin-top:10px"><button class="btn sm" onclick="A.closeLayer();A.pinVideo('${id}')">${I.link} ${myVideos()[id] ? 'Change my link' : 'Pin my own video'}</button></div>`); };
A.pinVideo = async id => {
  const cur = myVideos()[id] || '';
  const v = await promptDlg('Pin a form video', cur, 'Paste a YouTube link'); if (v === null) return;
  if (!v) { delete myVideos()[id]; save('settings', 'main'); render(); return; }
  let url = v; if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  try { const u = new URL(url); if (!/^https?:$/.test(u.protocol)) throw 0; } catch (e) { toast('That doesn’t look like a link'); return; }
  myVideos()[id] = url; save('settings', 'main'); toast('Video pinned'); render();
};
A.unpinVideo = id => { delete myVideos()[id]; save('settings', 'main'); render(); };
function sheet(html, opts) { return openLayer(`<div class="sheet" role="dialog"><div class="grab"></div>${html}</div>`, opts); }
function modal(html, opts) { return openLayer(`<div class="modal" role="dialog">${html}</div>`, { center: true, ...opts }); }
function confirmDlg(title, body, okLabel = 'Confirm', danger = false) {
  return new Promise(res => {
    const o = modal(`<h2>${esc(title)}</h2><p class="t2" style="margin:0">${esc(body)}</p><div class="row" style="justify-content:flex-end"><button class="btn ghost" id="c_no">Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" id="c_ok">${esc(okLabel)}</button></div>`, { onClose: () => res(false) });
    o.querySelector('#c_no').onclick = () => { o._onClose = null; o.remove(); res(false); };
    o.querySelector('#c_ok').onclick = () => { o._onClose = null; o.remove(); res(true); };
  });
}
function promptDlg(title, value = '', placeholder = '') {
  return new Promise(res => {
    const o = modal(`<h2>${esc(title)}</h2><input class="f" id="p_in" value="${esc(value)}" placeholder="${esc(placeholder)}" autofocus><div class="row" style="justify-content:flex-end"><button class="btn ghost" id="c_no">Cancel</button><button class="btn primary" id="c_ok">Save</button></div>`, { onClose: () => res(null) });
    const done = () => { const v = o.querySelector('#p_in').value.trim(); o._onClose = null; o.remove(); res(v); };
    o.querySelector('#c_no').onclick = () => { o._onClose = null; o.remove(); res(null); };
    o.querySelector('#c_ok').onclick = done; o.querySelector('#p_in').onkeydown = e => { if (e.key === 'Enter') done(); };
  });
}

