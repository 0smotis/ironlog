import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { build, manifest } from '../tools/build.mjs';

export default t => {
  const { assert } = t;

  t.test('build: deterministic, and the artifact body is the page without its wrapper', () => {
    const a = build(), b = build();
    assert.equal(a.page, b.page);
    assert.ok(a.page.startsWith('<!doctype html>')); assert.ok(a.page.endsWith('</body></html>\n'));
    assert.ok(a.page.includes(a.body)); assert.ok(!a.body.includes('<!doctype'));
    assert.equal((a.page.match(/<script>\n/g) || []).length, 3);
  });

  t.test('build: every file in src/ is in the manifest, once', () => {
    const src = join(t.root, 'src'), seen = [];
    const walk = d => readdirSync(d).forEach(f => { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else seen.push(relative(src, p).split('\\').join('/')); });
    walk(src);
    const m = manifest(), listed = [m.document.open, m.document.close, ...m.body.flatMap(b => b.raw ? [b.raw] : b.files)];
    assert.equal(new Set(listed).size, listed.length, 'a file is listed twice');
    assert.deepEqual(seen.filter(f => f !== 'manifest.json').sort(), listed.slice().sort());
  });

  t.test('build: no function is declared twice in the app script', () => {
    const app = build().page.split('<script>\n')[3];
    const names = [...app.matchAll(/^function\s+([A-Za-z0-9_$]+)\s*\(/gm)].map(m => m[1]);
    const dup = names.filter((n, i) => names.indexOf(n) !== i);
    assert.deepEqual(dup, []);
  });
};
