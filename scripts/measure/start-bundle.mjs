// How much JavaScript the start loads (raw and gzip) and what loads on opening; checks that every chunk is in the
// service worker precache and exercise drawings are not.
// Usage: npm run build && node scripts/measure/start-bundle.mjs [dist] [lines]
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const dist = process.argv[2] ?? 'dist';
const top = Number(process.argv[3] ?? 8);
const html = readFileSync(`${dist}/index.html`, 'utf8');
const entry = html.match(/src="[^"]*assets\/([^"]+\.js)"/)[1];

const start = new Set();
function walk(file) {
  if (start.has(file)) return;
  start.add(file);
  const code = readFileSync(`${dist}/assets/${file}`, 'utf8');
  // Static imports only: import{...}from"./x.js" and import"./x.js". import() is lazy and does not count.
  for (const m of code.matchAll(/(?:^|[;\n}])\s*import\s*(?:[^'"()]*?from\s*)?["']\.\/([^"']+\.js)["']/g)) walk(m[1]);
}
walk(entry);
// main.tsx loads the app with import() once it knows the language, so that chunk belongs to the start for everyone.
const appChunk = readdirSync(`${dist}/assets`).find((f) => /^start-[\w-]+\.js$/.test(f));
if (!appChunk || !readFileSync(`${dist}/assets/${entry}`, 'utf8').includes(appChunk)) throw new Error('The entry does not load a start chunk: main.tsx changed, so this measure counts too little.');
walk(appChunk);
if ([...start].some((f) => /^all\.[a-z-]+-/.test(f))) throw new Error('The texts of another language are part of the start for everyone.');

const all = readdirSync(`${dist}/assets`).filter((f) => f.endsWith('.js'));
const sum = { raw: 0, gz: 0, lazyRaw: 0, lazyGz: 0 };
const rows = [];
for (const f of all) {
  const bytes = readFileSync(`${dist}/assets/${f}`);
  const gzip = gzipSync(bytes, { level: 9 }).length;
  if (start.has(f)) {
    sum.raw += bytes.length;
    sum.gz += gzip;
    rows.push([bytes.length, gzip, f]);
  } else {
    sum.lazyRaw += bytes.length;
    sum.lazyGz += gzip;
  }
}
rows.sort((a, b) => b[0] - a[0]);
const kb = (n) => (n / 1024).toFixed(0);
console.log(`start: ${start.size} files, ${kb(sum.raw)} kB raw, ${kb(sum.gz)} kB gzip`);
for (const [raw, gzip, f] of rows.slice(0, top)) console.log(`  ${kb(raw).padStart(6)} kB  ${kb(gzip).padStart(5)} kB gzip  ${f}`);
console.log(`lazy: ${all.length - start.size} files, ${kb(sum.lazyRaw)} kB raw, ${kb(sum.lazyGz)} kB gzip`);

const sw = readFileSync(`${dist}/sw.js`, 'utf8');
const missing = all.filter((f) => !sw.includes(`assets/${f}`));
console.log(`not in the precache: ${missing.length ? missing.join(' ') : 'none'}`);
console.log(`drawings in the precache: ${/url:"exercise-art\//.test(sw) ? 'yes, wrong' : 'no'}`);
if (missing.length || /url:"exercise-art\//.test(sw)) process.exitCode = 1;
