/* ---------- persistence ---------- */
// persist: false until the first render has finished (and, in the Android app, webReady has been called).
// Until then save() only notes what changed in `pending`, so a page that crashes on start writes nothing (MASTER_PLAN §3.11).
const store = { db: null, ready: false, queue: {}, lsTimer: null, dbTimers: {}, persist: false, pending: new Map(), persistTimer: null };
const LS_KEY = 'ironlog_v1', LS_EXT_KEY = 'ironlog_ext_v1', LS_PRE_V2_KEY = 'ironlog_pre_v2';
const V1_COLLS = ['settings', 'exercises', 'templates', 'workouts', 'measurements', 'goals', 'profile', 'active'];
const EXT_COLLS = ['dailyGoals', 'dailyLog', 'mobilityRoutines', 'programs', 'liftStates', 'audit', 'progression', 'exPics'];
// Your own exercise pictures are too big for localStorage: on the device they live in IndexedDB (below), in the artifact also in the cloud database.
const LOCAL_SKIP = ['exPics'];
const COLLS = V1_COLLS.concat(EXT_COLLS);
const SINGLETONS = ['settings', 'measurements', 'profile', 'active', 'audit', 'progression'];
const MAP_COLLS = COLLS.filter(c => !SINGLETONS.includes(c));
const EXT_MAPS = EXT_COLLS.filter(c => !SINGLETONS.includes(c));
function emptyExt() { const o = {}; EXT_MAPS.forEach(c => { o[c] = {}; }); o.audit = null; o.progression = defaultProgression(); return o; }
function pickColls(keys) { const o = {}; keys.forEach(k => { o[k] = S[k]; }); return o; }
// v1 collections keep their old key and shape (the previous page can still load them after an updater rollback);
// v2 collections go to their own key.
function writeLocalNow() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(pickColls(V1_COLLS))); } catch (e) { }
  try { localStorage.setItem(LS_EXT_KEY, JSON.stringify(pickColls(EXT_COLLS.filter(c => !LOCAL_SKIP.includes(c))))); } catch (e) { }
}
// ---- IndexedDB for exPics: one record per picture, keyed by its id ----
const PIC_IDB = { name: 'ironlog_pics', store: 'pics', db: null };
function picIdb() {
  if (!PIC_IDB.db) PIC_IDB.db = new Promise((res, rej) => {
    try { const r = indexedDB.open(PIC_IDB.name, 1); r.onupgradeneeded = () => r.result.createObjectStore(PIC_IDB.store); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); }
  });
  return PIC_IDB.db;
}
function picLocalWrite(id, data) {
  if (typeof indexedDB === 'undefined') return;
  picIdb().then(db => { const st = db.transaction(PIC_IDB.store, 'readwrite').objectStore(PIC_IDB.store); if (data === null) st.delete(id); else st.put(JSON.parse(JSON.stringify(data)), id); })
    .catch(e => { console.warn('picture store', e); if (typeof toast === 'function') toast('Could not save the picture on this device'); });
}
function picLocalLoad() {
  if (typeof indexedDB === 'undefined') return Promise.resolve({});
  return picIdb().then(db => new Promise(res => {
    const out = {}, r = db.transaction(PIC_IDB.store).objectStore(PIC_IDB.store).openCursor();
    r.onsuccess = () => { const c = r.result; if (c) { out[c.key] = c.value; c.continue(); } else res(out); };
    r.onerror = () => res(out);
  })).catch(() => ({}));
}
function snapshotLocal() {
  if (!store.persist) return;
  clearTimeout(store.lsTimer);
  store.lsTimer = setTimeout(writeLocalNow, 250);
}
// Called once the page has proved it starts: writes everything save() was asked to keep before then.
function openPersist() {
  if (store.persist) return;
  store.persist = true; clearTimeout(store.persistTimer);
  const pend = [...store.pending.values()]; store.pending.clear();
  if (!pend.length) return;
  snapshotLocal();
  pend.forEach(([c, id]) => dbWrite(c, id, docData(c, id)));
}
// The cloud database hands back read-only (frozen) objects. Copy them into ordinary,
// editable objects before they touch app state, or every edit afterwards fails.
function thaw(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
function mergeState(obj) {
  if (!obj) return;
  if (obj.settings) S.settings = mergeSettings(obj.settings);
  ['exercises', 'templates', 'workouts', 'goals'].forEach(k => { if (obj[k]) S[k] = obj[k]; });
  if (obj.measurements) S.measurements = obj.measurements;
  if (obj.profile) S.profile = { achievements: {}, folders: [], ...obj.profile };
  if ('active' in obj) S.active = obj.active;
  EXT_MAPS.forEach(k => { if (obj[k] && typeof obj[k] === 'object') S[k] = obj[k]; });
  if ('audit' in obj) S.audit = obj.audit || null;
  if (obj.progression) S.progression = { ...defaultProgression(), ...obj.progression };
  derivedReset();
}
function docData(coll, id) {
  if (coll === 'active') return S.active ? S.active : null;
  if (SINGLETONS.includes(coll)) return S[coll] ?? null;
  return (S[coll] || {})[id] ?? null;
}
function dbWrite(coll, id, data) {
  if (LOCAL_SKIP.includes(coll)) picLocalWrite(id, data);
  if (!store.db) return;
  const key = coll + '/' + id;
  const run = () => (data === null ? store.db.doc(key).delete() : store.db.doc(key).set(JSON.parse(JSON.stringify(data)))).catch(e => console.warn('db write', key, e));
  store.queue[key] = (store.queue[key] || Promise.resolve()).then(run);
}
/* save(coll, id) persists one document (or deletes it when data is null). Singleton docs use id 'main'. */
function save(coll, id, opts = {}) {
  if (coll === 'active' && S.active && !opts.keepStamp) S.active.updatedAt = Date.now();
  undoRecord(coll, id); // every change becomes an undo step here (core/undo.js)
  if (coll === 'active' && typeof wnSync === 'function') wnSync();
  if (['templates', 'workouts', 'dailyGoals', 'dailyLog', 'measurements'].includes(coll) && typeof dailySync === 'function') dailySync(); // phone reminders skip what's done
  if (DERIVED_COLLS.includes(coll)) derivedReset();
  const key = coll + '/' + id;
  if (!store.persist) { store.pending.set(key, [coll, id]); return; }
  snapshotLocal();
  const data = docData(coll, id);
  clearTimeout(store.dbTimers[key]); // an older debounced write must not land after this one
  if (opts.debounce) {
    store.dbTimers[key] = setTimeout(() => dbWrite(coll, id, data), opts.debounce);
  } else dbWrite(coll, id, data);
}
async function loadFromDb() {
  const db = store.db; const out = {}; let any = false;
  // all collections are read in parallel; a v2 collection that fails to load is left as it is locally
  const snaps = await Promise.all(COLLS.map(c => {
    const q = db.collection(c).limit(1000).get();
    return EXT_COLLS.includes(c) ? q.catch(e => { console.warn('db read', c, e); return null; }) : q;
  }));
  COLLS.forEach((c, i) => {
    const snap = snaps[i]; if (!snap) return;
    if (!snap.empty) any = true;
    if (SINGLETONS.includes(c)) {
      const d = snap.docs.find(x => x.id === 'main');
      if (d && d.exists) out[c] = thaw(d.data());
      else if (c === 'active') out.active = null;
    } else { out[c] = {}; snap.docs.forEach(d => { if (d.exists) out[c][d.id] = thaw(d.data()); }); }
  });
  if (any) {
    const localActive = S.active, localWorkouts = S.workouts || {};
    out.active = pickActive(localActive, out.active || null, out.workouts || {});
    // keep finished workouts that never reached the cloud (e.g. logged with no signal)
    const unsynced = Object.keys(localWorkouts).filter(id => !(out.workouts || {})[id]);
    if (unsynced.length) { out.workouts = { ...(out.workouts || {}) }; unsynced.forEach(id => { out.workouts[id] = localWorkouts[id]; }); }
    // day logs: merged goal by goal, newest tick wins (MASTER_PLAN X5); days where this device was newer go back up
    // your own pictures added on this device that never reached the cloud go up too
    const localPics = S.exPics || {}, picPush = out.exPics ? Object.keys(localPics).filter(id => !out.exPics[id]) : [];
    if (picPush.length) { out.exPics = { ...out.exPics }; picPush.forEach(id => { out.exPics[id] = localPics[id]; }); }
    let logPush = [];
    if (out.dailyLog) { const m = mergeDailyLogs(S.dailyLog || {}, out.dailyLog); out.dailyLog = m.merged; logPush = m.push; }
    mergeState(out);
    logPush.forEach(k => save('dailyLog', k));
    picPush.forEach(id => save('exPics', id));
    if (S.active && S.active === localActive) save('active', 'main');
    unsynced.forEach(id => save('workouts', id));
    runMigrate('cloud');
  }
  else {
    // first run on this account: push whatever is local into the store
    save('settings', 'main'); save('profile', 'main'); save('measurements', 'main'); if (S.active) save('active', 'main');
    save('progression', 'main'); if (S.audit) save('audit', 'main');
    MAP_COLLS.forEach(c => Object.keys(S[c]).forEach(id => save(c, id)));
  }
}
function pickActive(local, remote, remoteWorkouts) {
  if (!local) return remote;
  if (remoteWorkouts[local.id]) return remote && remote.id !== local.id ? remote : null; // finished on another device
  if (!remote) return local; // never reached the cloud
  const done = a => (a.exercises || []).reduce((n, x) => n + (x.sets || []).filter(z => z.done).length, 0);
  const lu = local.updatedAt || 0, ru = remote.updatedAt || 0;
  if (local.id === remote.id) return lu !== ru ? (lu > ru ? local : remote) : (done(local) >= done(remote) ? local : remote);
  return (lu || local.start) >= (ru || remote.start) ? local : remote;
}
async function initStore() {
  try { const raw = localStorage.getItem(LS_KEY); if (raw) mergeState(JSON.parse(raw)); } catch (e) { }
  try { const raw = localStorage.getItem(LS_EXT_KEY); if (raw) mergeState(JSON.parse(raw)); } catch (e) { }
  runMigrate('local'); // in memory only; what it changed is written once persistence opens
  undoBaseline();
  applyTheme(); render(); wnActions(); wnSync(true); dailySync(true); dailyLaunch(); updReady();
  // Browser: the first render worked, so start saving. Android app: updReady() opens it after webReady (5 s fallback).
  if (!wnNative()) openPersist(); else store.persistTimer = setTimeout(openPersist, 5000);
  try { const lp = await picLocalLoad(); if (Object.keys(lp).length) { S.exPics = { ...lp, ...(S.exPics || {}) }; undoAdopt('exPics'); if (['exercise', 'flow', 'iv'].includes(UI.view)) render(); } } catch (e) { }
  try {
    if (window.claude && typeof window.claude.use === 'function') {
      const db = await window.claude.use('db');
      if (db) { store.db = db; UNDO.on = false; await loadFromDb(); store.ready = true; undoBaseline(); applyTheme(); render(); }
    }
  } catch (e) { console.warn('db init failed', e); reportErr(e, 'cloud sync on startup'); }
  if (!UNDO.on) undoBaseline(); // the cloud load failed half-way
}

