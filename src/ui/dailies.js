/* ---------- daily routines: a Home checklist with streaks, plus phone reminders (APK) ---------- */
function dailyRoutines() { return Object.values(S.templates).filter(t => t.daily && !t.example).sort((a, b) => (a.remindAt || '99:99').localeCompare(b.remindAt || '99:99') || a.name.localeCompare(b.name)); }
function dailyDays(t) { const d = new Set(); Object.values(S.workouts).forEach(w => { if (w.end && w.templateId === t.id) d.add(dateKey(w.start)); }); return d; }
function dailyDone(t) { return dailyDays(t).has(dateKey(Date.now())); }
function dailyStreak(t) {
  const days = dailyDays(t); const d = new Date(); d.setHours(12, 0, 0, 0);
  if (!days.has(dateKey(d.getTime()))) d.setDate(d.getDate() - 1);
  let n = 0; while (days.has(dateKey(d.getTime())) && n < 3650) { n++; d.setDate(d.getDate() - 1); } return n;
}
function dailyMinutes(t) { return Math.max(1, Math.round(t.exercises.reduce((a, x) => a + x.sets.length * ((x.restSec ?? 15) + 30), 0) / 60)); }
function fmtClock(hhmm) { const [h, m] = String(hhmm).split(':').map(Number); const d = new Date(); d.setHours(h || 0, m || 0, 0, 0); return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); }
// Today's daily routines are listed in the Daily Goals card on Home (ui/home/dailygoals.js, which replaced dailyCard).
function dailyRoutineRow(t, today) {
  const done = dailyDays(t).has(today), st = dailyStreak(t);
  return `<div class="row" style="gap:10px"><span class="dchk ${done ? 'on' : ''}">${done ? I.check : ''}</span>
      <div style="flex:1;min-width:0"><b>${esc(t.name)}</b><div class="small muted">${t.remindAt ? fmtClock(t.remindAt) + ' · ' : ''}~${dailyMinutes(t)} min · ${st ? `${st}-day streak` : 'start a streak today'}</div></div>
      ${done ? '<span class="pill good">Done</span>' : `<button class="btn sm primary" onclick="A.startTemplate('${t.id}')">Start</button>`}</div>`;
}
A.dailySheet = id => {
  const t = S.templates[id]; if (!t) return;
  sheet(`<h2>Daily routine</h2><p class="small muted" style="margin:0">Dailies show in the Daily goals card on Home, with a streak. In the Android app you also get a reminder at this time, skipped on days you've already done it.</p>
  <div class="row between"><span>Make this a daily</span><button class="btn xs ${t.daily ? 'good' : ''}" id="dl_on" onclick="this.classList.toggle('good');this.textContent=this.classList.contains('good')?'On':'Off'">${t.daily ? 'On' : 'Off'}</button></div>
  <div class="row between"><span>Reminder time<div class="small muted">Clear it for no reminder</div></span><input type="time" class="f" style="width:140px;min-height:36px" id="dl_time" value="${t.remindAt ?? '20:00'}"></div>
  <button class="btn primary block" onclick="A.saveDaily('${id}')">Save</button>`);
};
A.saveDaily = id => {
  const t = S.templates[id]; if (!t) return; const v = $('#dl_time').value;
  t.daily = $('#dl_on').classList.contains('good'); t.remindAt = /^\d{2}:\d{2}$/.test(v) ? v : ''; t.updatedAt = Date.now();
  save('templates', id); closeLayer(); render(); toast(t.daily ? (t.remindAt ? `Daily · reminder at ${fmtClock(t.remindAt)}` : 'Daily · no reminder') : 'No longer a daily');
};
// opened from a reminder notification. Daily goal reminders ('goal_…', archived goals too) just open Home.
A.openDaily = id => { if (S.active) { A.resume(); return; } if (String(id).startsWith('goal_')) { UI.stack = []; go('home', {}, false); return; } if (!S.templates[id]) return; UI.stack = []; go('home', {}, false); A.tmplMenu(id); };

const DN = { last: '', timer: null, off: false };
function dailySync(now) { if (DN.off || !wnNative()) return; clearTimeout(DN.timer); DN.timer = setTimeout(dailyPush, now ? 0 : 500); }
function dailyPush() {
  if (DN.off || !wnNative()) return;
  const reminders = S.settings.dailyNotif ? dailyRoutines().filter(t => t.remindAt).map(t => {
    let lastDone = ''; dailyDays(t).forEach(d => { if (d > lastDone) lastDone = d; });
    return { id: t.id, time: t.remindAt, lastDone, title: `Time for ${t.name}`, text: `About ${dailyMinutes(t)} min · tap to start` };
  }).concat(goalReminders()) : [];
  const key = JSON.stringify(reminders); if (key === DN.last) return; DN.last = key;
  wnCall('setDailyReminders', { reminders }).catch(e => { const m = String(e && e.message || e); if (/not implemented|not available|plugin/i.test(m)) DN.off = true; console.warn('daily reminders', m); });
}
function dailyLaunch() { if (!wnNative() || DN.off) return; wnCall('takeLaunchRoutine').then(r => { if (r && r.id) A.openDaily(r.id); }).catch(() => { }); }
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') return; DN.last = ''; dailySync(true); dailyLaunch(); if (UI.view === 'home' && !$('#layer').lastElementChild) render(); });

