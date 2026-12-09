// Builds the shipped page from src/.   node tools/build.mjs [--check]
//
//   www/index.html       the page the Android app downloads (doctype wrapper + body)
//   dist/artifact.html   the same body without the wrapper, for republishing the Claude artifact
//
// Files are joined in the order given by src/manifest.json, byte for byte: no minifying, no transforms.
// CRLF line endings (a Windows checkout) are turned back into LF so the result does not depend on git settings.
// --check builds in memory and compares with www/index.html and www/version.json without writing anything.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');

export function readSrc(rel) {
  const p = join(SRC, rel);
  if (!existsSync(p)) throw new Error(`manifest lists ${rel}, but src/${rel} does not exist`);
  return readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
}

export function manifest() { return JSON.parse(readSrc('manifest.json')); }

export function buildBody(m = manifest()) {
  let out = '';
  for (const block of m.body) {
    if (block.raw) out += readSrc(block.raw);
    else if (block.tag) out += `<${block.tag}>\n` + block.files.map(readSrc).join('') + `</${block.tag}>\n`;
    else throw new Error('manifest block needs "raw" or "tag": ' + JSON.stringify(block));
  }
  return out;
}

export function build() {
  const m = manifest();
  const body = buildBody(m);
  const page = readSrc(m.document.open) + body + readSrc(m.document.close);
  return { page, body };
}

const sha = s => createHash('sha256').update(s).digest('hex');

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { page, body } = build();
  const pageBuf = Buffer.from(page, 'utf8');
  if (process.argv.includes('--check')) {
    const cur = existsSync(join(ROOT, 'www/index.html')) ? readFileSync(join(ROOT, 'www/index.html')) : null;
    const ver = existsSync(join(ROOT, 'www/version.json')) ? JSON.parse(readFileSync(join(ROOT, 'www/version.json'), 'utf8')) : {};
    console.log(`built        ${pageBuf.length} bytes  sha256 ${sha(pageBuf)}`);
    console.log(`www/index    ${cur ? cur.length : '-'} bytes  sha256 ${cur ? sha(cur) : '-'}  ${cur && cur.equals(pageBuf) ? 'IDENTICAL' : 'differs'}`);
    console.log(`version.json ${ver.size ?? '-'} bytes  sha256 ${ver.sha256 ?? '-'}  ${ver.sha256 === sha(pageBuf) ? 'IDENTICAL' : 'differs (run stamp-version after building)'}`);
    process.exit(cur && cur.equals(pageBuf) ? 0 : 1);
  }
  mkdirSync(join(ROOT, 'dist'), { recursive: true });
  writeFileSync(join(ROOT, 'www/index.html'), pageBuf);
  writeFileSync(join(ROOT, 'dist/artifact.html'), body);
  console.log(`www/index.html     ${pageBuf.length} bytes  sha256 ${sha(pageBuf)}`);
  console.log(`dist/artifact.html ${Buffer.byteLength(body)} bytes`);
}
