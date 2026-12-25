// Puts all app texts flat in one document, per screen, with where they are in the code. Source: the text map and
// src/data/settingsHelp.ts, without Forge.
// Usage: node scripts/app-map/flat-texts.mjs <output file>
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const MAP = path.join(ROOT, 'docs', 'app-map');
if (!process.argv[2]) {
  console.error('Usage: node scripts/app-map/flat-texts.mjs <output file>');
  process.exit(1);
}
const OUT = path.resolve(process.argv[2]);
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');

const FORGE = /(^|\/)(components\/forge\/(session|program|muscles|exercises)\/|engine\/forge\/[a-z]+\/forge|strengthModel)/;
// These sit in forge/ but their texts belong in the document.
const NOT_FORGE = /\/(DailyStretchCard|ExerciseArtButton|ExerciseArtSheet|ExerciseCorrectionSheet|ExerciseGuide|ExerciseLogger|GymCorrectionSheet|MountainMuscleNotice|MuscleFigure|StrengthDoneElsewhere|StretchList|StretchMenuButton|WarmupRow|WarmupSheet|useExerciseArtPrefetch|useForgeWords|useFreeRotation|useMountainMuscleProposal|useTopUpOffer)\.tsx?$/;
const isForge = (p) => FORGE.test(p) && !NOT_FORGE.test(p);
function sourceFiles(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) sourceFiles(p, out);
    else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\./.test(e.name) && !isForge(rel(p).slice(4))) out.push(p);
  }
  return out;
}
const sources = sourceFiles(path.join(ROOT, 'src')).map((p) => ({ name: rel(p), lines: fs.readFileSync(p, 'utf8').split('\n') }));

function find(text) {
  const attempt = (s, prefix) => {
    for (const f of sources) {
      const i = f.lines.findIndex((r) => r.includes(s));
      if (i >= 0) return `${prefix}${f.name}:${i + 1}`;
    }
    return null;
  };
  const smooth = text.replace(/’/g, '’');
  let r = attempt(smooth, '');
  if (r) return r;
  const piece = smooth.split(/[0-9]+/).sort((a, b) => b.length - a.length)[0].trim();
  if (piece.length >= 10 && (r = attempt(piece, '~'))) return r;
  const head = smooth.slice(0, 14);
  if (head.length >= 14 && (r = attempt(head, '~'))) return r;
  return null;
}

const cache = new Map();
const place = (t) => (cache.has(t) ? cache.get(t) : (cache.set(t, find(t)), cache.get(t)));

// A line of the map becomes one or more texts.
function textsOf(line) {
  const out = [];
  const m = line.match(/^\[(button|link|field|label): (.*?)\](?: \(aria: (.*)\))?$/);
  if (m) {
    out.push({ kind: m[1], text: m[2] });
    if (m[3]) out.push({ kind: 'aria', text: m[3] });
    return out;
  }
  if (/^(#+ )/.test(line)) return [{ kind: 'heading', text: line.replace(/^#+ /, '') }];
  if (/^---|^Address:|^$|^# /.test(line)) return [];
  return [{ kind: 'text', text: line }];
}

const files = fs.readdirSync(MAP).filter((f) => f.endsWith('.md') && f !== 'README.md').sort();
const parts = [];
let total = 0;
let withoutPlace = 0;
for (const f of files) {
  const lines = fs.readFileSync(path.join(MAP, f), 'utf8').split('\n');
  const title = lines[0].replace(/^# /, '');
  const address = (lines.find((r) => r.startsWith('Address:')) || '').match(/`(.*?)`/)?.[1] || '';
  const out = [`## ${title}`, '', `Screen \`${f.replace(/\.md$/, '')}\`${address ? `, address \`${address}\`` : ''}.`, ''];
  for (const line of lines) {
    for (const t of textsOf(line.trim())) {
      total++;
      const p = place(t.text);
      if (!p) withoutPlace++;
      const label = t.kind === 'text' || t.kind === 'heading' ? '' : `${t.kind}: `;
      out.push(`- ${label}${t.text} (${p ?? 'not found, comes from the engine or is put together'})`);
    }
  }
  parts.push(out.join('\n'));
}

// The help behind the info button, per group in engine/settings/settingsDefs/help/<group>.ts, by id.
const helpFolder = path.join(ROOT, 'src', 'engine', 'settings', 'settingsDefs', 'help');
const helpOut = ['## Help behind the i in the settings', '', 'Source `src/engine/settings/settingsDefs/help/`, per group, by the id of the setting. Per id: title, the sentence in front and the points. The Forge help is not here.', ''];
const skipped = [];
// A group that is split into a folder of its own (help/forge/) is read with it.
for (const file of fs.readdirSync(helpFolder, { recursive: true }).filter((f) => f.endsWith('.ts')).sort()) {
  const source = `src/engine/settings/settingsDefs/help/${file}`;
  const helpLines = fs.readFileSync(path.join(helpFolder, file), 'utf8').split('\n');
  let key = null;
  for (let i = 0; i < helpLines.length; i++) {
    const r = helpLines[i];
    const k = r.match(/^  '?([\w-]+)'?: \{$/);
    if (k) {
      key = k[1];
      if (/^forge/.test(key) || file.startsWith('forge')) skipped.push(key);
      else helpOut.push(`### ${key} (${source}:${i + 1})`);
      continue;
    }
    if (!key || /^forge/.test(key) || file.startsWith('forge')) continue;
    let m;
    if ((m = r.match(/^\s+title: '(.*)',$/))) { helpOut.push(`- title: ${m[1].replace(/\\'/g, "'")} (:${i + 1})`); total++; }
    else if ((m = r.match(/^\s+lead: '(.*)',$/))) { helpOut.push(`- lead: ${m[1].replace(/\\'/g, "'")} (:${i + 1})`); total++; }
    else if ((m = r.match(/head: '(.*?)', text: '(.*)' \},?$/))) { helpOut.push(`- ${m[1]}: ${m[2].replace(/\\'/g, "'")} (:${i + 1})`); total++; }
  }
}
if (skipped.length) helpOut.push('', `Left out (Forge): ${skipped.join(', ')}.`);

const heading = [
  '# All texts of ASCEND, flat',
  '',
  'Made with `node scripts/app-map/flat-texts.mjs <file>` from the text map (`docs/app-map/`, made-up data, clock 31 October 2026) and `src/engine/settings/settingsDefs/help/`. Run it again after a change of the map.',
  '',
  'How to read it: per screen the texts in the order of the map, with the file and the line of the text in brackets. A `~` in front means that only a part of the text was found (a number or name is filled in). "Not found" is a text that comes from the engine or is put together from pieces. A button with several texts run together is taken from the map that way. A heading has nothing in front; buttons, links, fields and labels have their kind in front; `aria` is the name for screen readers.',
  '',
  'Left out: the Forge tab and all Forge help, and texts that only appear in states the map does not show (for example the messages of a link that failed). That last one is a gap in the map, not a choice.',
  '',
  `Lines: ${total}, of which ${withoutPlace} without a place found in the code.`,
  '',
].join('\n');

fs.writeFileSync(OUT, `${heading}\n${parts.join('\n\n')}\n\n${helpOut.join('\n')}\n`);
console.log(`${rel(OUT)}: ${total} lines, ${withoutPlace} without a place`);
