// Knowledge index of the documents (docs/knowledge-index/README.md). Usage: node scripts/knowledge-index/build.mjs
// [--compare] [--root <folder>] (exit 0 equal, 1 differ or error). Source is sources.json, kept by hand, since decisions
// are never rewritten; status and "Replaces" are read from the decision. The decisions and reports are in
// suromirp/ascend-admin, with the same folders: `--root` there. Deterministic: sorted, no date of today.
import { readFileSync, writeFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, resolve, dirname, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const INDEX = 'docs/knowledge-index';
const SOURCES = `${INDEX}/sources.json`;
const OUTSIDE = ['docs/app-map/', `${INDEX}/`];
const PICTURE = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg']);
const STATES = ['holds', 'partly', 'replaced', 'outdated', 'background'];
const ADMIN = 'ascend-admin/';
// A report in the private repository: linked and checked there, only named elsewhere.
const EXTERNAL = /^ascend-admin\/background\/(?:research|vision|design|audit|maintenance|texts)\/[^/].*$/;
const WITHOUT_BRIEF = { 'way-of-working': 'How work on ASCEND is done: roles, gates, costs and the open work.', general: 'What belongs to no work brief or is about the whole app.' };

// What still holds of a partly replaced decision follows this marker.
const STILL_HOLDS = / Still holds: \S/;

/** Whether this root is the private repository, which holds the reports. */
const holdsReports = (root) => existsSync(join(root, 'background'));

const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** Every document in docs/ that should have a line in sources.json, sorted. */
export function documentPaths(root = ROOT) {
  const out = [];
  const walk = (folder) => {
    for (const name of readdirSync(join(root, folder))) {
      const path = `${folder}/${name}`;
      if (statSync(join(root, path)).isDirectory()) walk(path);
      else if (!OUTSIDE.some((b) => path.startsWith(b)) && !PICTURE.has(extname(name).toLowerCase())) out.push(path);
    }
  };
  walk('docs');
  return out.sort(compare);
}

export function readSources(root = ROOT) {
  return JSON.parse(readFileSync(join(root, SOURCES), 'utf8'));
}

/** What is wrong between sources.json and docs/. An empty list is good. The work briefs are always those of the app. */
export function check(root = ROOT, source = readSources(root), app = ROOT) {
  const errors = [];
  const paths = documentPaths(root);
  const known = new Set(Object.keys(source.documents));
  for (const p of paths) if (!known.has(p)) errors.push(`No line in sources.json: ${p}`);
  const existing = new Set([...paths, ...[...known].filter((p) => EXTERNAL.test(p) && (!holdsReports(root) || existsSync(join(root, p.slice(ADMIN.length)))))]);
  for (const [p, e] of Object.entries(source.documents)) {
    if (!existing.has(p)) errors.push(`Line points to a document that does not exist: ${p}`);
    if (!Array.isArray(e.topics) || e.topics.length === 0) errors.push(`No topic: ${p}`);
    for (const o of e.topics ?? []) if (!source.topics.includes(o)) errors.push(`Unknown topic "${o}": ${p}`);
    if (!e.core || /[–—]/.test(e.core)) errors.push(`Core is missing or has a dash character: ${p}`);
    if (!STATES.includes(e.state)) errors.push(`Unknown state "${e.state}": ${p}`);
    if (e.state === 'outdated' && !e.why) errors.push(`Outdated without "why": ${p}`);
    const overtaken = e.state === 'replaced' || e.state === 'partly';
    if (overtaken && !(Array.isArray(e.replacedBy) && e.replacedBy.length)) errors.push(`State "${e.state}" without "replacedBy": ${p}`);
    if (!overtaken && e.replacedBy) errors.push(`"replacedBy" with state "${e.state}": ${p}`);
    if (e.state === 'partly' && !STILL_HOLDS.test(e.core ?? '')) errors.push(`Partly replaced without "Still holds:" in the core: ${p}`);
    for (const d of e.replacedBy ?? []) {
      if (d === p || !existing.has(d)) errors.push(`"replacedBy" does not point to another existing document: ${p} to ${d}`);
      else if (dateOf(d) && dateOf(p) && dateOf(d) < dateOf(p)) errors.push(`"replacedBy" points to an older document: ${p} to ${d}`);
    }
    for (const d of e.addsTo ?? []) if (d === p || !existing.has(d)) errors.push(`"addsTo" does not point to another existing document: ${p} to ${d}`);
  }
  errors.push(...cycles(source.documents));
  // A later decision says in "Replaces" that it replaces (part of) this one, but here it is still "holds".
  const decisions = readDecisions(root, paths.filter((p) => known.has(p)));
  for (const [target, g] of touchedBy(source, decisions)) {
    const e = source.documents[target];
    const loose = g.partlyReplaced.filter((n) => !(e.replacedBy ?? []).includes(n));
    if (e.state === 'holds' && loose.length) {
      errors.push(`State "holds", but named as replaced by ${loose.map(nameOf).sort(compare).join(', ')}: ${target} (set the state to partly or replaced, or add it to "addsTo" of the later decision)`);
    } else if (loose.length) {
      errors.push(`Named under "Replaces" of ${loose.map(nameOf).sort(compare).join(', ')}, but that is not in "replacedBy": ${target} (add it there, or to "addsTo" of the later decision)`);
    }
  }
  for (const o of source.topics) {
    if (!(o in WITHOUT_BRIEF) && !existsSync(join(app, `docs/work-briefs/${o}.md`))) errors.push(`No work brief for topic ${o}`);
  }
  return errors;
}

const section = (text, heading) => {
  const m = text.match(new RegExp(`^## ${heading}[^\\n]*\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm'));
  return m ? m[1].replace(/\s+/g, ' ').trim() : '';
};

/** Title, status and what the decision says it replaces or adds, from the decision itself. */
function readDecision(root, path) {
  const text = readFileSync(join(root, path), 'utf8');
  const title = (text.match(/^# (.+)$/m)?.[1] ?? path).trim();
  const status = (text.match(/^Status:\s*(.+)$/m)?.[1] ?? '').trim().replace(/\.$/, '');
  const replaces = section(text, 'Replaces');
  const named = [...new Set(replaces.match(/\d{4}-\d{2}-\d{2}-[a-z0-9-]+(?=\.md)/g) ?? [])];
  return { title, status, kind: /^nothing\b/i.test(replaces) ? 'added' : 'partlyReplaced', named };
}

/** The date in the file name (YYYY-MM-DD), or empty. */
export const dateOf = (path) => path.split('/').pop().match(/^(\d{4}-\d{2}-\d{2})/)?.[1] ?? '';

/** Cycles in replacedBy (A by B and B by A). An empty list is good. */
export function cycles(docs) {
  const errors = [];
  const color = new Map();
  const walk = (p, trail) => {
    color.set(p, 1);
    for (const d of docs[p]?.replacedBy ?? []) {
      if (color.get(d) === 1) errors.push(`Cycle in "replacedBy": ${[...trail.slice(trail.indexOf(d)), d].map(nameOf).join(' to ')}`);
      else if (!color.has(d) && docs[d]) walk(d, [...trail, d]);
    }
    color.set(p, 2);
  };
  for (const p of Object.keys(docs).sort(compare)) if (!color.has(p)) walk(p, [p]);
  return errors;
}

function readDecisions(root, paths) {
  const decisions = new Map();
  for (const p of paths) if (isDecision(p) && existsSync(join(root, p))) decisions.set(p, readDecision(root, p));
  return decisions;
}

/** Which later decision names an earlier one in "Replaces": partly replaced or extended. */
function touchedBy(source, decisions) {
  const touched = new Map();
  for (const [p, b] of decisions) {
    const adds = new Set(source.documents[p].addsTo ?? []);
    for (const g of b.named) {
      const target = `docs/decisions/${g}.md`;
      if (target === p || !decisions.has(target)) continue;
      if (!touched.has(target)) touched.set(target, { partlyReplaced: [], added: [] });
      touched.get(target)[adds.has(target) ? 'added' : b.kind].push(p);
    }
  }
  return touched;
}

const nameOf = (path) => path.split('/').pop().replace(/\.(md|txt)$/, '');
const isDecision = (path) => /^docs\/decisions\/\d{4}-/.test(path);
const titleCase = (o) => o[0].toUpperCase() + o.slice(1).replaceAll('-', ' ');

/** The index files as { path: content }. */
export function build(root = ROOT) {
  const source = readSources(root);
  const paths = Object.keys(source.documents).sort(compare);
  const reportsHere = holdsReports(root);
  const link = (path, text) => {
    if (!EXTERNAL.test(path)) return `[${text}](${encodeURI(`../${path.slice('docs/'.length)}`)})`;
    return reportsHere ? `[${path.slice(ADMIN.length)}](${encodeURI(`../../${path.slice(ADMIN.length)}`)})` : `\`${path}\``;
  };
  const briefLink = (o) => {
    const path = `docs/work-briefs/${o}.md`;
    return existsSync(join(root, path)) ? link(path, path.slice('docs/'.length)) : `\`ascend/${path}\``;
  };
  const decisions = readDecisions(root, paths);
  const touched = touchedBy(source, decisions);
  const replacedBy = (e) => e.replacedBy.map((d) => link(d, nameOf(d))).join(', ');

  const isGone = (p) => {
    const e = source.documents[p];
    const s = decisions.get(p)?.status.toLowerCase() ?? '';
    return e.state === 'replaced' || e.state === 'outdated' || /^(replaced|superseded|withdrawn)/.test(s);
  };
  const decisionLine = (p) => {
    const b = decisions.get(p);
    const e = source.documents[p];
    let r = `- ${nameOf(p).slice(0, 10)} ${link(p, b.title)}: ${e.core}`;
    if (!/^accepted$/i.test(b.status)) r += ` Status: ${b.status || 'unknown'}.`;
    if (e.state === 'partly') r += ` Partly replaced by: ${replacedBy(e)}.`;
    const addedBy = (touched.get(p)?.added ?? []).filter((a) => !(e.replacedBy ?? []).includes(a));
    if (addedBy.length) r += ` Added to by: ${addedBy.map(nameOf).sort(compare).join(', ')}.`;
    return r;
  };
  const docLine = (p) => `- ${link(p, p.slice('docs/'.length))}: ${source.documents[p].core}`;
  const goneLine = (p) => {
    const e = source.documents[p];
    const b = decisions.get(p);
    const reason = e.state === 'replaced' ? `Replaced by ${replacedBy(e)}.`
      : e.state === 'outdated' ? `Outdated: ${e.why}`
      : `Status in the decision: ${b.status}.`;
    return `- ${link(p, b ? b.title : p.slice('docs/'.length))}: ${e.core} ${reason}`;
  };

  const counts = { holds: 0, partly: 0, replaced: 0, outdated: 0, background: 0 };
  for (const p of paths) counts[source.documents[p].state] += 1;

  const files = {};
  const notes = 'Not in the index: `docs/app-map/` (the text map of the app, `npm run app-map`), this folder and pictures.';
  const overview = paths.some(isDecision) ? [
    '# Knowledge index',
    '',
    'Per topic it says where everything is: the work brief, the fixed documents, and a file of its own with the decisions',
    'that hold, the decisions that are partly replaced, the research, the designs and what is replaced or outdated.',
    '',
    'This file and the files per topic are made with `npm run knowledge-index -- --root <this folder>` in ascend; do not edit',
    'them by hand. The source is `docs/knowledge-index/sources.json`: per document the topic, the core in one sentence and the',
    'state. A decision is never rewritten, so that a later decision replaces all or part of it is written only there, in',
    '`replacedBy`. A new document in `docs/` gets a line in `sources.json`; when it replaces an older decision, that one',
    'gets the state `partly` or `replaced`. Then make the index again, or the check fails.',
    '',
    `State of the ${paths.length} documents: ${counts.holds} hold, ${counts.partly} partly replaced, ${counts.replaced} replaced, ${counts.outdated} outdated, ${counts.background} background.`,
    notes,
    'An older decision may name a report from `background/` under `docs/`; a path that starts with `ascend/` or a folder of',
    'the app (`src/`, `scripts/`, `docs/architecture/`, `docs/work-briefs/`) is in suromirp/ascend.',
    '',
    'How to read it: what holds is the rule of now. Of a partly replaced decision only what follows "Still holds"',
    'counts; the rest is in the later decision named beside it. Background is research, a design or a report that a',
    'decision leans on. Replaced and outdated are at the bottom of each topic and are only there for the history.',
    '',
  ] : [
    '# Knowledge index',
    '',
    'Read this first. Per topic it says where the work brief and the fixed documents are; the rules that hold are in there.',
    'The decisions with their reasons, the research and the reports are in the private repository suromirp/ascend-admin, with',
    'an index of the same kind there: `ascend-admin/docs/knowledge-index/README.md`.',
    '',
    'Made with `npm run knowledge-index`; do not edit it by hand. A new document in `docs/` gets a line in',
    '`docs/knowledge-index/sources.json` with the topic, the core in one sentence and the state. Then run `npm run knowledge-index`,',
    'or `scripts/knowledge-index/build.test.mjs` fails.',
    '',
    notes,
    '',
  ];

  for (const o of source.topics) {
    const own = paths.filter((p) => source.documents[p].topics.includes(o));
    const alive = own.filter((p) => !isGone(p));
    const fixed = alive.filter((p) => !isDecision(p) && source.documents[p].state === 'holds');
    const all = alive.filter(isDecision).sort((a, b) => compare(b, a));
    const holding = all.filter((p) => source.documents[p].state !== 'partly');
    const partly = all.filter((p) => source.documents[p].state === 'partly');
    const background = alive.filter((p) => !isDecision(p) && source.documents[p].state === 'background');
    const old = own.filter(isGone);
    const brief = o in WITHOUT_BRIEF ? null : `docs/work-briefs/${o}.md`;

    overview.push(`## ${titleCase(o)}`, '');
    overview.push(brief ? `- Work brief: ${briefLink(o)}` : `- No work brief. ${WITHOUT_BRIEF[o]}`);
    for (const p of fixed) if (p !== brief) overview.push(docLine(p));
    if (own.length === fixed.length) {
      overview.push('');
      continue;
    }
    overview.push(`- Everything on this topic: [${o}.md](${o}.md) (decisions that hold: ${holding.length}, partly replaced: ${partly.length}, research, designs and reports: ${background.length}, replaced or outdated: ${old.length}).`, '');

    const sheet = [`# Knowledge index: ${titleCase(o).toLowerCase()}`, '', 'Made with `npm run knowledge-index`. The overview is in [README.md](README.md).', ''];
    sheet.push('## Start here', '');
    sheet.push(brief ? `- Work brief: ${briefLink(o)}` : `- No work brief. ${WITHOUT_BRIEF[o]}`);
    for (const p of fixed) if (p !== brief) sheet.push(docLine(p));
    sheet.push('', '## Decisions that hold', '', 'Newest first. A decision names the later decisions that add to it.', '');
    sheet.push(...(holding.length ? holding.map(decisionLine) : ['None.']));
    sheet.push('', '## Partly replaced', '', 'Newest first. Of these decisions only what follows "Still holds" counts; read the later decision for the rest.', '');
    sheet.push(...(partly.length ? partly.map(decisionLine) : ['None.']));
    sheet.push('', '## Research, designs and reports', '');
    sheet.push(...(background.length ? background.map(docLine) : ['None.']));
    sheet.push('', '## Replaced or outdated', '');
    sheet.push(...(old.length ? old.map(goneLine) : ['None.']));
    files[`${INDEX}/${o}.md`] = `${sheet.join('\n')}\n`;
  }
  files[`${INDEX}/README.md`] = `${overview.join('\n')}`;
  return files;
}

/** The differences between what is there and what the script makes now. An empty list is good. */
export function differences(root = ROOT) {
  const out = [];
  const made = build(root);
  for (const [path, content] of Object.entries(made)) {
    const current = existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : null;
    if (current !== content) out.push(`${path} ${current === null ? 'is missing' : 'differs'}; run npm run knowledge-index`);
  }
  for (const name of readdirSync(join(root, INDEX))) {
    if (name.endsWith('.md') && !(`${INDEX}/${name}` in made)) out.push(`${INDEX}/${name} is no longer made; remove it`);
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const at = process.argv.indexOf('--root');
  const wrong = process.argv.slice(2).filter((a, i, all) => a !== '--compare' && a !== '--root' && all[i - 1] !== '--root');
  if (wrong.length || (at >= 0 && !process.argv[at + 1])) {
    console.error(`Unknown or incomplete argument: ${wrong.join(' ') || '--root'}. Usage: build.mjs [--compare] [--root <folder>]`);
    process.exit(1);
  }
  const root = at < 0 ? ROOT : resolve(process.argv[at + 1]);
  const errors = check(root);
  if (errors.length) {
    for (const f of errors) console.error(f);
    process.exit(1);
  }
  if (process.argv.includes('--compare')) {
    const v = differences(root);
    for (const r of v) console.error(r);
    if (!v.length) console.log('No difference with docs/knowledge-index/.');
    process.exit(v.length ? 1 : 0);
  }
  const files = build(root);
  for (const [path, content] of Object.entries(files)) writeFileSync(join(root, path), content);
  console.log(`${Object.keys(files).length} files made in docs/knowledge-index/.`);
}
