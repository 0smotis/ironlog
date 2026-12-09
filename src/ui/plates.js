/* ---- plate calculator ---- */
A.plateCalc = () => {
  const bar = S.settings.barWeight;
  const calc = () => { const w = fromDisp($('#pc_w').value) || 0; const b = fromDisp($('#pc_bar').value) || 0; const plates = S.settings.plates.slice().sort((a, b) => b - a); let side = (w - b) / 2; const out = []; plates.forEach(p => { const n = Math.floor(side / p + 1e-9); if (n > 0) { out.push([p, n]); side -= n * p; } }); const el = $('#pc_out'); el.innerHTML = w < b ? '<div class="muted">Enter a weight above the bar weight.</div>' : `<div class="row" style="flex-wrap:wrap;gap:6px">${out.map(([p, n]) => `<span class="pill acc" style="font-size:14px;padding:6px 10px">${toDisp(p)} × ${n}</span>`).join('') || '<span class="muted">Just the bar</span>'}</div><div class="small muted" style="margin-top:6px">Per side${side > 0.01 ? ` · ${toDisp(side)} ${unit()} left over (no plate small enough)` : ''}</div>`; };
  const o = sheet(`<h2>Plate calculator</h2><div class="grid2"><div class="field"><label class="lab">Target weight (${unit()})</label><input class="f" type="number" inputmode="decimal" id="pc_w" autofocus></div><div class="field"><label class="lab">Bar (${unit()})</label><input class="f" type="number" inputmode="decimal" id="pc_bar" value="${toDisp(bar)}"></div></div><div id="pc_out"></div><div class="small muted">Available plates: ${S.settings.plates.map(toDisp).join(', ')} ${unit()} (change in Settings)</div>`);
  o.querySelector('#pc_w').oninput = calc; o.querySelector('#pc_bar').oninput = calc;
};

