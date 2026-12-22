/* ===================== IronLog — UI ===================== */
const A = {}; // actions reachable from inline handlers
const TABS = [['home', 'Start', 'home'], ['mobility', 'Mobility', 'stretch'], ['history', 'History', 'clock'], ['exercises', 'Exercises', 'bell'], ['progress', 'Progress', 'chart'], ['settings', 'Settings', 'gear']];
const TAB_ROOT = { home: 'home', workout: 'home', template: 'home', history: 'history', workoutDetail: 'history', exercises: 'exercises', exercise: 'exercises', progress: 'progress', settings: 'settings', figs: 'home', mobility: 'mobility', mobEdit: 'mobility', flow: 'home', iv: 'home' };
// The flow runner belongs to the Mobility tab for a session on its own, to Start for a warm-up or cool-down.
function tabRoot(v) { return v === 'flow' && S.active && workoutKind(S.active) === 'mobility' ? 'mobility' : TAB_ROOT[v] || 'home'; }

function go(view, params = {}, push = true) {
  if (push && UI.view !== view) UI.stack.push({ view: UI.view, params: UI.params, scroll: window.scrollY });
  UI.view = view; UI.params = params; render(); window.scrollTo(0, 0);
}
function back() { const p = UI.stack.pop(); if (p) { UI.view = p.view; UI.params = p.params; render(); window.scrollTo(0, p.scroll || 0); } else go(tabRoot(UI.view), {}, false); }
A.back = back;
A.tab = t => { UI.stack = []; go(t, {}, false); };

function render() {
  const s = $('#screen');
  const V = { figs: vFigs, home: vHome, workout: vWorkout, template: vTemplate, exercises: vExercises, exercise: vExercise, history: vHistory, workoutDetail: vWorkoutDetail, progress: vProgress, settings: vSettings, mobility: vMobility, mobEdit: vMobEdit, flow: vFlow, iv: vIv };
  s.innerHTML = (V[UI.view] || vHome)();
  $('#tabs').innerHTML = TABS.map(([id, label, ic]) => `<button class="tab ${tabRoot(UI.view) === id ? 'on' : ''}" onclick="A.tab('${id}')" aria-label="${label}">${I[ic]}<span>${label}</span></button>`).join('');
  afterRender();
}
function afterRender() { $$('.chartwrap[data-chart]').forEach(wireChart); if (UI.view === 'workout') startClock(); else stopClock(); keepAwake(UI.view === 'workout' || UI.view === 'flow' || UI.view === 'iv'); wbar(); if (UI.view === 'home') homeAfterRender(); if (UI.view === 'flow') flowTick(); if (UI.view === 'iv') ivTick(); }
// Re-renders one block of the screen in place (by its element id), so ticking a goal or paging the calendar doesn't
// rebuild Home and lose the scroll or carousel position (MASTER_PLAN A8). Falls back to a full render.
function renderRegion(id, html) {
  const el = document.getElementById(id); if (!el) { render(); return; }
  const tmp = document.createElement('div'); tmp.innerHTML = String(html).trim();
  const nu = tmp.firstElementChild; if (!nu) { el.remove(); return; }
  el.replaceWith(nu);
  nu.querySelectorAll('.chartwrap[data-chart]').forEach(wireChart);
  if (UI.view === 'home') homeAfterRender();
}
function topbar(title, opts = {}) {
  return `<div class="topbar">${opts.back ? `<button class="iconbtn" onclick="A.back()" aria-label="Back">${I.back}</button>` : ''}<h1>${esc(title)}${opts.sub ? `<div class="sub">${esc(opts.sub)}</div>` : ''}</h1>${undoBtns()}${opts.right || ''}</div>`;
}

