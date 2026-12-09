/* ---------- error reporting: never fail silently ---------- */
const ERRLOG = [];
function reportErr(err, where) {
  try {
    const msg = (err && err.message) || String(err || 'Unknown error');
    const stack = (err && err.stack ? String(err.stack) : '').split('\n').slice(0, 6).join('\n');
    ERRLOG.push({ t: new Date().toISOString(), where: where || '', view: UI.view, msg, stack });
    if (ERRLOG.length > 20) ERRLOG.shift();
    let b = document.getElementById('errpill');
    if (!b) {
      b = document.createElement('button'); b.id = 'errpill';
      b.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top,0px) + 8px);z-index:9999;background:#C92A2A;color:#fff;border:0;border-radius:999px;padding:8px 14px;font:600 13px system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.25);max-width:92vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
      b.onclick = showErrLog; document.body.appendChild(b);
    }
    b.textContent = '⚠ Something broke — tap for details (' + ERRLOG.length + ')';
  } catch (e) { /* never let the reporter itself throw */ }
}
function showErrLog() {
  const txt = ERRLOG.map(e => `[${e.t}] view=${e.view}${e.where ? ' in ' + e.where : ''}\n${e.msg}\n${e.stack}`).join('\n\n');
  const o = document.createElement('div');
  o.style.cssText = 'position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center';
  o.innerHTML = `<div style="background:var(--surface);color:var(--text);width:100%;max-width:640px;max-height:80vh;border-radius:16px 16px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:10px">
    <div style="font:700 16px system-ui,sans-serif">Error details</div>
    <div class="small muted">Screenshot this and send it to Claude. Your logged sets are saved — reloading is safe.</div>
    <textarea readonly style="flex:1;min-height:200px;font:12px ui-monospace,Menlo,monospace;background:var(--surface2);color:var(--text);border:1px solid var(--line);border-radius:10px;padding:10px">${esc(txt)}</textarea>
    <div style="display:flex;gap:10px;justify-content:flex-end">
      <button class="btn ghost" id="err_close">Close</button>
      <button class="btn primary" id="err_reload">Reload app</button></div></div>`;
  o.addEventListener('click', e => { if (e.target === o) o.remove(); });
  document.body.appendChild(o);
  o.querySelector('#err_close').onclick = () => o.remove();
  o.querySelector('#err_reload').onclick = () => location.reload();
}
window.addEventListener('error', e => reportErr(e.error || e.message, e.filename ? 'script' : ''));
window.addEventListener('unhandledrejection', e => reportErr(e.reason, 'async'));

