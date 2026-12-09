/* ---------- units & formatting ---------- */
const KG = 0.45359237;
const unit = () => S.settings.units;
function toDisp(lbs) { if (lbs == null || lbs === '') return ''; const v = unit() === 'kg' ? lbs * KG : lbs; return +(Math.round(v * 100) / 100).toFixed(2).replace(/\.?0+$/, ''); }
function fromDisp(v) { if (v === '' || v == null || isNaN(+v)) return null; return unit() === 'kg' ? +v / KG : +v; }
function fmtW(lbs, withUnit = true) { if (lbs == null) return '—'; return toDisp(lbs) + (withUnit ? ' ' + unit() : ''); }
function fmtVol(lbs) { const v = unit() === 'kg' ? lbs * KG : lbs; return v >= 10000 ? (v / 1000).toFixed(1) + 'k' : Math.round(v).toLocaleString(); }
function fmtDur(sec) { sec = Math.max(0, Math.round(sec)); const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`; }
function fmtDurShort(sec) { const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60); return h ? `${h}h ${m}m` : `${m}m`; }
function fmtDate(t, opt) { return new Date(t).toLocaleDateString(undefined, opt || { weekday: 'short', month: 'short', day: 'numeric' }); }
function fmtTime(t) { return new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); }
function relDate(t) { const d = new Date(t), n = new Date(); const dd = Math.floor((startOfDay(n) - startOfDay(d)) / DAY); if (dd === 0) return 'Today'; if (dd === 1) return 'Yesterday'; if (dd < 7) return d.toLocaleDateString(undefined, { weekday: 'long' }); return fmtDate(t, { month: 'short', day: 'numeric', year: d.getFullYear() !== n.getFullYear() ? 'numeric' : undefined }); }
function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); }
function startOfWeek(t) { const d = new Date(t); d.setHours(0, 0, 0, 0); const ws = S.settings.weekStart; const diff = (d.getDay() - ws + 7) % 7; d.setDate(d.getDate() - diff); return d.getTime(); }
function dateKey(t) { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function setDisp(set, ex) {
  const t = ex.type;
  if (t === 'dur') return fmtDur(set.reps || 0);
  if (t === 'dd') return `${set.weight || 0} mi · ${fmtDur(set.reps || 0)}`;
  if (t === 'reps') return `${set.reps || 0} reps`;
  if (t === 'bw') return `${set.reps || 0} reps`;
  if (t === 'bww') return `+${toDisp(set.weight || 0)} × ${set.reps || 0}`;
  if (t === 'abw') return `−${toDisp(set.weight || 0)} × ${set.reps || 0}`;
  return `${toDisp(set.weight || 0)} × ${set.reps || 0}`;
}

