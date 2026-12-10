// Runs the Node tests.   node tools/test.mjs [--baseline path/to/previous/www/index.html]
//
// The core, data and domain files (plus the exercise-art data they read) are loaded, in manifest order, into a
// fresh vm context with no DOM, the same way the browser runs them: one script, so 'use strict' and the shared
// top-level scope behave as in the page. Each test gets its own context.
//
// Tests live in tests/*.test.mjs and export default (t) => { t.test('name', ctx => { ... }) }.
// A real backup can go in tests/fixtures/private/*.json (git-ignored): the migration tests run on each one.
// --baseline also loads the engine of a previous page (e.g. the last release) to compare totals old vs new.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { manifest, readSrc } from './build.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE = /^(core|data|domain)\//;

function engineSource() {
  const m = manifest(), parts = [];
  m.body.filter(b => b.tag === 'script').forEach(b => b.files.forEach(f => { if (f === 'assets/exercise-art.js' || f === 'assets/exercise-photos.js' || ENGINE.test(f)) parts.push(readSrc(f)); }));
  return parts.join('');
}
// The app script of a built page, cut down to the same sections (by the section comments it carries).
function baselineSource(file) {
  const html = readFileSync(file, 'utf8');
  const scripts = [...html.matchAll(/<script>\n([\s\S]*?)<\/script>/g)].map(x => x[1]);
  const art = scripts.find(s => s.includes('const WG_ART')), app = scripts.find(s => s.includes('IronLog — data & engine'));
  const engine = app.slice(0, app.indexOf('/* ---------- theme ---------- */'));
  return art + engine;
}

function makeContext(script) {
  const timers = [];
  const ls = new Map();
  const ctx = {
    console, timers,
    setTimeout: (fn, ms = 0) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => { }, setInterval: () => 0, clearInterval: () => { },
    localStorage: { getItem: k => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => ls.set(k, String(v)), removeItem: k => ls.delete(k), _map: ls },
    navigator: {},
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  script.runInContext(ctx);
  ctx.run = code => vm.runInContext(code, ctx);
  ctx.flushTimers = () => { let guard = 0; while (timers.length && guard++ < 1000) timers.shift().fn(); };
  // data handed in from Node is copied into the context's own realm, as JSON
  ctx.load = (name, value) => { ctx.__in = JSON.stringify(value); vm.runInContext(`var ${name} = JSON.parse(__in)`, ctx); };
  ctx.get = code => { const s = vm.runInContext(`JSON.stringify(${code})`, ctx); return s === undefined ? undefined : JSON.parse(s); };
  return ctx;
}

const args = process.argv.slice(2);
const baselineArg = args.includes('--baseline') ? args[args.indexOf('--baseline') + 1] : null;
const engine = new vm.Script(engineSource(), { filename: 'engine.js' });
const baseline = baselineArg ? new vm.Script(baselineSource(baselineArg), { filename: 'baseline-engine.js' }) : null;

const fixturesDir = join(ROOT, 'tests/fixtures');
const privateDir = join(fixturesDir, 'private');
const fixtures = {
  json: name => JSON.parse(readFileSync(join(fixturesDir, name), 'utf8')),
  private: () => existsSync(privateDir) ? readdirSync(privateDir).filter(f => f.endsWith('.json')).map(f => ({ name: f, data: JSON.parse(readFileSync(join(privateDir, f), 'utf8')) })) : [],
};

const tests = [];
const t = {
  test: (name, fn) => tests.push({ name, fn }),
  fresh: () => makeContext(engine),
  baseline: () => (baseline ? makeContext(baseline) : null),
  assert, fixtures, root: ROOT,
};
const files = readdirSync(join(ROOT, 'tests')).filter(f => f.endsWith('.test.mjs')).sort();
for (const f of files) (await import(pathToFileURL(join(ROOT, 'tests', f)).href)).default(t);

let failed = 0;
for (const { name, fn } of tests) {
  try { await fn(t.fresh(), t); console.log('  ok   ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + String(e && e.stack || e).split('\n').slice(0, 6).join('\n       ')); }
}
console.log(`\n${tests.length - failed} passed, ${failed} failed${baseline ? '' : '  (old-vs-new comparison skipped: pass --baseline <old www/index.html>)'}`);
process.exit(failed ? 1 : 0);
