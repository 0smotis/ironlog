/* ====================== ROUTINE IMPORT / EXPORT ====================== */
function routineToText(t) {
  return t.name + '\n' + t.exercises.map(x => { const ex = exById(x.exId); const n = x.sets.length; const s0 = x.sets.find(s => s.type !== 'W') || x.sets[0] || {}; let line = `${ex.name} ${n}x${s0.reps || '?'}`; if (s0.weight) line += ` @ ${toDisp(s0.weight)} ${unit()}`; if (x.restSec) line += ` rest ${x.restSec}s`; return line; }).join('\n');
}
A.exportRoutine = id => {
  const t = S.templates[id] || exampleTemplates().find(x => x.id === id); if (!t) return;
  const text = routineToText(t); const json = JSON.stringify({ app: 'IronLog', routine: { name: t.name, folder: t.folder || '', exercises: t.exercises.map(x => ({ exercise: exById(x.exId).name, exId: x.exId, restSec: x.restSec, notes: x.notes || '', ss: x.ss || 0, sets: x.sets })) } }, null, 1);
  sheet(`<h2>Share routine</h2><p class="small muted" style="margin:0">Either format can be pasted into Import on another device.</p><label class="lab">Plain text</label><textarea class="f" readonly id="rt_text" style="min-height:120px">${esc(text)}</textarea><button class="btn block" onclick="navigator.clipboard&&navigator.clipboard.writeText(document.getElementById('rt_text').value).then(()=>toast('Copied'))">Copy text</button><label class="lab">JSON (exact copy incl. set types)</label><textarea class="f" readonly id="rt_json" style="min-height:90px;font-family:monospace;font-size:11px">${esc(json)}</textarea><button class="btn block" onclick="navigator.clipboard&&navigator.clipboard.writeText(document.getElementById('rt_json').value).then(()=>toast('Copied'))">Copy JSON</button>`);
};
const norm = s => s.toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\b(the|a|with|on|w)\b/g, ' ').replace(/s\b/g, '').replace(/\s+/g, ' ').trim();
const EX_ALIAS = { 'bench': 'Bench Press (Barbell)', 'bench press': 'Bench Press (Barbell)', 'flat bench': 'Bench Press (Barbell)', 'squat': 'Squat (Barbell)', 'back squat': 'Squat (Barbell)', 'deadlift': 'Deadlift (Barbell)', 'conventional deadlift': 'Deadlift (Barbell)', 'ohp': 'Overhead Press (Barbell)', 'overhead press': 'Overhead Press (Barbell)', 'military press': 'Overhead Press (Barbell)', 'shoulder press': 'Overhead Press (Dumbbell)', 'rdl': 'Romanian Deadlift (Barbell)', 'romanian deadlift': 'Romanian Deadlift (Barbell)', 'pullups': 'Pull Up', 'pull ups': 'Pull Up', 'pull-ups': 'Pull Up', 'pullup': 'Pull Up', 'chinups': 'Chin Up', 'chin-ups': 'Chin Up', 'chin ups': 'Chin Up', 'pushups': 'Push Up', 'push-ups': 'Push Up', 'pushup': 'Push Up', 'press ups': 'Push Up', 'dips': 'Dip (Chest)', 'dip': 'Dip (Chest)', 'row': 'Bent Over Row (Barbell)', 'barbell row': 'Bent Over Row (Barbell)', 'bb row': 'Bent Over Row (Barbell)', 'db row': 'Single Arm Row (Dumbbell)', 'dumbbell row': 'Single Arm Row (Dumbbell)', 'lat pulldown': 'Lat Pulldown (Cable)', 'pulldown': 'Lat Pulldown (Cable)', 'curls': 'Bicep Curl (Dumbbell)', 'bicep curl': 'Bicep Curl (Dumbbell)', 'db curl': 'Bicep Curl (Dumbbell)', 'barbell curl': 'Bicep Curl (Barbell)', 'lateral raise': 'Lateral Raise (Dumbbell)', 'lat raise': 'Lateral Raise (Dumbbell)', 'side raise': 'Lateral Raise (Dumbbell)', 'tricep pushdown': 'Triceps Pushdown (Cable)', 'pushdown': 'Triceps Pushdown (Cable)', 'tricep extension': 'Overhead Triceps Extension (Cable)', 'leg curl': 'Leg Curl (Lying)', 'hip thrust': 'Hip Thrust (Barbell)', 'calf raise': 'Standing Calf Raise', 'incline bench': 'Incline Bench Press (Barbell)', 'incline press': 'Incline Bench Press (Dumbbell)', 'incline db press': 'Incline Bench Press (Dumbbell)', 'db bench': 'Bench Press (Dumbbell)', 'dumbbell bench': 'Bench Press (Dumbbell)', 'db press': 'Bench Press (Dumbbell)', 'front squat': 'Front Squat (Barbell)', 'lunges': 'Lunge (Dumbbell)', 'lunge': 'Lunge (Dumbbell)', 'shrugs': 'Shrug (Barbell)', 'skullcrushers': 'Skullcrusher (Barbell)', 'skull crushers': 'Skullcrusher (Barbell)', 'hammer curls': 'Hammer Curl (Dumbbell)', 'cable row': 'Seated Cable Row', 'seated row': 'Seated Cable Row', 'face pulls': 'Face Pull', 'leg raises': 'Hanging Leg Raise', 'planks': 'Plank', 'chest fly': 'Chest Fly (Dumbbell)', 'flys': 'Chest Fly (Dumbbell)', 'flyes': 'Chest Fly (Dumbbell)', 'rear delt fly': 'Rear Delt Fly (Dumbbell)', 'pec deck': 'Pec Deck (Machine)', 'hspu': 'Wall Handstand Push Up', 'handstand push up': 'Wall Handstand Push Up', 'handstand pushups': 'Wall Handstand Push Up', 'handstand': 'Freestanding Handstand', 'muscle up': 'Bar Muscle Up', 'muscle-up': 'Bar Muscle Up', 'muscle ups': 'Bar Muscle Up', 'l sit': 'L-Sit', 'lsit': 'L-Sit', 'l-sit hold': 'L-Sit', 'planche': 'Full Planche', 'front lever': 'Full Front Lever', 'back lever': 'Full Back Lever', 'human flag': 'Human Flag', 'flag': 'Human Flag', 'hollow hold': 'Hollow Body Hold', 'hollow body': 'Hollow Body Hold', 'inverted rows': 'Inverted Row', 'australian rows': 'Australian Pull Up', 'bodyweight squats': 'Bodyweight Squat', 'air squats': 'Air Squat', 'pistols': 'Pistol Squat', 'nordics': 'Nordic Curl', 'ab wheel': 'Ab Wheel Rollout', 'burpees': 'Burpee', 'run': 'Running', 'jog': 'Running', 'bike': 'Stationary Bike', 'rowing': 'Rowing Machine', 'rower': 'Rowing Machine' };
const EQUIP_PREF = ['', 'Barbell', 'Dumbbell', 'Bodyweight', 'Cable', 'Machine', 'Rings', 'Parallettes', 'Kettlebell', 'Band'];
function matchExercise(name) {
  const q = name.trim(); if (!q) return null; const lq = q.toLowerCase(); const all = allExercises();
  let hit = all.find(e => e.name.toLowerCase() === lq); if (hit) return { ex: hit, exact: true };
  const nq = norm(q);
  const ak = Object.keys(EX_ALIAS).find(k => norm(k) === nq); if (ak) { hit = all.find(e => e.name === EX_ALIAS[ak]); if (hit) return { ex: hit, exact: true }; }
  const same = all.filter(e => norm(e.name) === nq);
  if (same.length) { same.sort((a, b) => EQUIP_PREF.indexOf(a.name.includes('(') ? a.category : '') - EQUIP_PREF.indexOf(b.name.includes('(') ? b.category : '')); return { ex: same[0], exact: same.length === 1 }; }
  // token overlap score
  const qt = new Set(nq.split(' ').filter(Boolean)); let best = null, bestScore = 0;
  all.forEach(e => { const et = norm(e.name).split(' ').filter(Boolean); let ov = 0; et.forEach(t => { if (qt.has(t)) ov++; }); const score = ov / Math.max(qt.size, et.length) + (e.name.toLowerCase().includes(lq) || lq.includes(norm(e.name)) ? 0.3 : 0) - (EQUIP_PREF.indexOf(e.category) > 3 ? 0.02 : 0); if (score > bestScore) { bestScore = score; best = e; } });
  if (best && bestScore >= 0.6) return { ex: best, exact: false };
  return null;
}
function parseRoutineLine(raw) {
  let line = raw.replace(/^[\-\*•\d]+[\.\)]?\s+/, '').trim(); if (!line) return null;
  let sets = 3, reps = null, weight = null, rest = null;
  const rm = line.match(/rest\s*:?\s*(\d+)\s*(s|sec|secs|seconds|m|min|mins)?/i); if (rm) { rest = +rm[1] * (/^m/i.test(rm[2] || '') ? 60 : 1); line = line.replace(rm[0], ' '); }
  let m = line.match(/(\d+)\s*(?:x|×|\*)\s*(\d+)(?:\s*[-–to]+\s*(\d+))?\s*(?:reps?)?/i);
  if (m) { sets = +m[1]; reps = +m[2]; line = line.replace(m[0], ' '); }
  else { m = line.match(/(\d+)\s*sets?\s*(?:of|x|×)?\s*(\d+)?\s*(?:reps?)?/i); if (m) { sets = +m[1]; if (m[2]) reps = +m[2]; line = line.replace(m[0], ' '); } else { m = line.match(/(\d+)\s*reps?/i); if (m) { reps = +m[1]; line = line.replace(m[0], ' '); } } }
  const wm = line.match(/(?:@|at)?\s*(\d+(?:\.\d+)?)\s*(lbs?|kgs?|kilos?|pounds?)\b/i) || line.match(/@\s*(\d+(?:\.\d+)?)/);
  if (wm) { const v = +wm[1]; const u = (wm[2] || unit()).toLowerCase(); weight = u.startsWith('k') ? v / KG : v; line = line.replace(wm[0], ' '); }
  const name = line.replace(/[:\-–|,]+\s*$/, '').replace(/^[:\-–|,]+/, '').replace(/\s+/g, ' ').trim();
  if (!name) return null;
  return { name, sets: clamp(sets, 1, 20), reps, weight, rest };
}
function parseRoutinesText(text) {
  const blocks = text.replace(/\r/g, '').split(/\n\s*\n/).map(b => b.split('\n').map(l => l.trim()).filter(Boolean)).filter(b => b.length);
  return blocks.map(lines => {
    let name = 'Imported routine'; let folder = '';
    const first = parseRoutineLine(lines[0]);
    const firstLooksLikeExercise = first && (first.reps != null || /\d\s*(x|×)\s*\d/.test(lines[0]) || matchExercise(first.name)?.exact);
    if (!firstLooksLikeExercise) { name = lines.shift().replace(/^#+\s*/, '').replace(/:$/, ''); const fm = name.match(/^(.*?)\s*[\/>\-–]\s*(.+)$/); if (fm && fm[1].length < 24 && /folder|day|week|block/i.test(fm[1])) { folder = fm[1]; name = fm[2]; } }
    const exercises = lines.map(parseRoutineLine).filter(Boolean).map(p => { const m = matchExercise(p.name); return { ...p, match: m ? m.ex : null, exact: m ? m.exact : false }; });
    return { name, folder, exercises };
  }).filter(r => r.exercises.length);
}
function parseRoutinesJSON(text) {
  let obj; try { obj = JSON.parse(text); } catch (e) { return null; }
  const list = obj.routines || (obj.routine ? [obj.routine] : Array.isArray(obj) ? obj : obj.exercises ? [obj] : (obj.data && obj.data.templates) ? Object.values(obj.data.templates) : null);
  if (!list) return null;
  return list.map(r => ({ name: r.name || 'Imported routine', folder: r.folder || '', exercises: (r.exercises || []).map(x => { const nm = x.exercise || x.name || (x.exId ? exById(x.exId).name : ''); const m = (x.exId && (S.exercises[x.exId] || LIB[x.exId])) ? { ex: exById(x.exId), exact: true } : matchExercise(nm); const sets = Array.isArray(x.sets) ? x.sets : []; return { name: nm, sets: sets.length || x.sets || 3, reps: sets[0] ? sets[0].reps : (x.reps ?? null), weight: sets[0] ? sets[0].weight : (x.weight ?? null), rest: x.restSec ?? null, setList: sets.length ? sets : null, notes: x.notes || '', ss: x.ss || 0, match: m ? m.ex : null, exact: m ? m.exact : false }; }) })).filter(r => r.exercises.length);
}
A.importRoutine = () => {
  sheet(`<h2>Import routines</h2><p class="small muted" style="margin:0">Paste one routine per block (blank line between routines). First line is the name, then one exercise per line, e.g. <span class="kbd">Bench Press 4x8 @ 135 lb rest 120s</span>. IronLog JSON exports work too. Exercises I can't match become custom exercises.</p>
  <textarea class="f" id="ir_text" style="min-height:170px" placeholder="Push Day&#10;Bench Press 4x8 @ 135 lb&#10;Overhead Press 3x10&#10;Lateral Raise 3x15 rest 60s&#10;&#10;Pull Day&#10;Pull Up 4x6&#10;Barbell Row 3x8 @ 115"></textarea>
  <input type="file" accept=".txt,.json,text/plain,application/json" id="ir_file" class="f">
  <button class="btn primary block" onclick="A.previewImport()">Preview</button>`);
  $('#ir_file').onchange = e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { $('#ir_text').value = r.result; }; r.readAsText(f); };
};
A.previewImport = () => {
  const text = $('#ir_text').value.trim(); if (!text) { toast('Paste a routine first'); return; }
  const patch = isPatchJSON(text); if (patch) { closeLayer(); A.previewPatch(patch); return; }
  const parsed = (text.startsWith('{') || text.startsWith('[')) ? parseRoutinesJSON(text) : parseRoutinesText(text);
  if (!parsed || !parsed.length) { toast('Could not find any exercises in that text'); return; }
  UI.importPreview = parsed; closeLayer(); renderImportPreview();
};
function renderImportPreview() {
  const parsed = UI.importPreview;
  sheet(`<h2>Review import</h2><p class="small muted" style="margin:0">Tap an exercise to change the match. Unmatched lines are created as new exercises.</p>
  ${parsed.map((r, ri) => `<div class="card stack" style="gap:6px"><input class="f" style="font-weight:600" value="${esc(r.name)}" oninput="UI.importPreview[${ri}].name=this.value" aria-label="Routine name">${r.folder ? `<div class="small muted">Folder: ${esc(r.folder)}</div>` : ''}<div class="list">${r.exercises.map((x, xi) => `<button class="item" onclick="A.importRematch(${ri},${xi})" style="padding:8px 0"><div class="main"><div class="title">${x.match ? esc(x.match.name) : esc(x.name)} ${x.match ? (x.exact ? '' : '<span class="pill">matched</span>') : '<span class="pill acc">new exercise</span>'}</div><div class="sub">${x.match && !x.exact ? `from "${esc(x.name)}" · ` : ''}${x.sets} sets${x.reps ? ` × ${x.reps}` : ''}${x.weight ? ` @ ${fmtW(x.weight)}` : ''}${x.rest ? ` · rest ${x.rest}s` : ''}</div></div>${I.chev}</button>`).join('')}</div></div>`).join('')}
  <button class="btn primary block" onclick="A.commitImport()">Import ${parsed.length} routine${parsed.length > 1 ? 's' : ''}</button>`, { onClose: () => { UI.importPreview = null; } });
}
A.importRematch = (ri, xi) => {
  const x = UI.importPreview[ri].exercises[xi]; const keep = UI.importPreview;
  const o = $('#layer').lastElementChild; if (o) { o._onClose = null; o.remove(); }
  UI.importPreview = keep;
  openPicker({ single: true, title: `Match "${x.name}"`, onPick: ids => { x.match = exById(ids[0]); x.exact = true; renderImportPreview(); } });
  const po = $('#layer').lastElementChild; if (po) po._onClose = () => { if (UI.importPreview) renderImportPreview(); };
};
A.commitImport = () => {
  const parsed = UI.importPreview; if (!parsed) return; let created = 0;
  parsed.forEach(r => {
    const t = { id: uid(), name: r.name.trim() || 'Imported routine', folder: r.folder || '', createdAt: Date.now(), updatedAt: Date.now(), exercises: [] };
    r.exercises.forEach(x => {
      let ex = x.match;
      if (!ex) { ex = { id: 'c_' + uid(), name: x.name, bodyPart: 'Full Body', category: 'Other', type: 'wr', notes: 'Imported — edit muscle group & type', custom: true, createdAt: Date.now() }; S.exercises[ex.id] = ex; save('exercises', ex.id); created++; }
      const sets = x.setList ? x.setList.map(s => ({ type: s.type || 'N', weight: s.weight ?? null, reps: s.reps ?? null })) : Array.from({ length: x.sets }, () => ({ type: 'N', weight: x.weight ?? null, reps: x.reps ?? null }));
      t.exercises.push({ exId: ex.id, notes: x.notes || '', restSec: x.rest ?? S.settings.restDefault, ss: x.ss || 0, sets });
    });
    S.templates[t.id] = t; save('templates', t.id);
  });
  UI.importPreview = null; closeLayer(); checkAchievements(); toast(`Imported ${parsed.length} routine${parsed.length > 1 ? 's' : ''}${created ? ` · ${created} new exercise${created > 1 ? 's' : ''} created` : ''}`); render();
};

