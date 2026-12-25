// Keeps docs/backlog.md of suromirp/ascend-admin, cloned beside this repository: a commit here with "Done: I-<n>" moves
// that item to "Recently live" (idempotent); entries older than two weeks go to the archive. Usage: `npm run backlog:update
// [-- <range>|--dry-run]` (default origin/main~20..); `--check` only looks whether the backlog is right (exit 1 if not).
// Test options: `--commits <json> [{hash, date, message}]`, `--backlog <path>`, `--archive <path>`, `--now <iso>`.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// Older entries have Dutch month names; they are still read.
const DUTCH_MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];

/** All codes from the "Done: I-<n>, I-<n>" lines of a commit message; commits from before the English names say Klaar. */
export function codesFrom(message) {
  const out = [];
  for (const m of String(message).matchAll(/^\s*(?:Done|Klaar):\s*(.+)$/gim)) {
    for (const c of m[1].matchAll(/\bI-(\d+)\b/g)) if (!out.includes(+c[1])) out.push(+c[1]);
  }
  return out;
}

/** A date as "15 November", Amsterdam time. */
export function dayMonth(iso) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', day: 'numeric', month: 'numeric' }).formatToParts(new Date(iso));
  const day = parts.find((d) => d.type === 'day').value;
  const month = parts.find((d) => d.type === 'month').value;
  return `${day} ${MONTHS[Number(month) - 1]}`;
}

/** The short title of an item: without brackets, up to the first colon or sentence, at most 100 characters. */
export function titleOf(text) {
  let t = text.replace(/`/g, '');
  let previous;
  do { previous = t; t = t.replace(/\s*\([^()]*\)/g, ''); } while (t !== previous);
  const cuts = [t.indexOf(': ', 6), t.indexOf('. ', 6)].filter((i) => i > 0);
  if (cuts.length) t = t.slice(0, Math.min(...cuts));
  t = t.trim().replace(/[.,;:]+$/, '');
  if (t.length > 100) t = t.slice(0, 100).replace(/\s+\S*$/, '') + '…';
  return t;
}

/** The lists with open items: first what the owner asked, then helper findings. */
const LISTS = ['## Inbox', '## Later (findings'];

const indent = (line) => line.length - line.trimStart().length;

/**
 * Moves the items named by commits (oldest first) from Inbox or Later to "Recently live". Returns the new text, what
 * moved and which codes are not in the Inbox.
 */
export function updateBacklog(text, commits) {
  const lines = text.split('\n');
  const moved = [];
  const skipped = [];
  for (const c of commits) {
    for (const code of codesFrom(c.message)) {
      const re = new RegExp(`^(\\s*)- \\[I-${code}\\]\\s+(.*)$`);
      let i = -1;
      let end = -1;
      for (const list of LISTS) {
        const heading = lines.findIndex((r) => r.startsWith(list));
        if (heading < 0) { if (list === LISTS[0]) throw new Error(`No heading "${list}" in the backlog.`); continue; }
        let e = lines.findIndex((r, n) => n > heading && r.startsWith('## '));
        if (e < 0) e = lines.length;
        const found = lines.findIndex((r, n) => n > heading && n < e && re.test(r));
        if (found >= 0) { i = found; end = e; break; }
      }
      if (i < 0) { skipped.push({ code, hash: c.hash }); continue; }
      const m = lines[i].match(re);
      let until = i + 1;
      while (until < end && lines[until].trim() !== '' && indent(lines[until]) > m[1].length) until += 1;
      lines.splice(i, until - i);
      const live = lines.findIndex((r) => r.startsWith('## Recently live'));
      if (live < 0) throw new Error('No heading "## Recently live" in the backlog.');
      const entry = `- [I-${code}] ${titleOf(m[2])} (${dayMonth(c.date)}, ${c.hash.slice(0, 7)})`;
      lines.splice(live + 1, 0, entry);
      moved.push({ code, hash: c.hash.slice(0, 7), line: entry });
    }
  }
  return { text: lines.join('\n'), moved, skipped };
}

const ARCHIVE_HEAD = '## Recently live archive';
const ARCHIVE_INTRO = [
  '# Backlog archive',
  '',
  'Points that went live more than two weeks ago, moved out of `docs/backlog.md` (list "Recently live") by `npm run backlog:update`. History only: nothing here is open.',
  '',
  ARCHIVE_HEAD,
];

/** Date of an entry: the last "13 December" in the line, placed in the year of `now` (or the year before when it lies ahead). */
function entryDate(line, now) {
  const all = [...line.matchAll(new RegExp(`\\b(\\d{1,2}) (${[...MONTHS, ...DUTCH_MONTHS].join('|')})\\b`, 'gi'))];
  if (!all.length) return null;
  const [, day, month] = all[all.length - 1];
  const index = [MONTHS, DUTCH_MONTHS].map((list) => list.findIndex((m) => m.toLowerCase() === month.toLowerCase())).find((i) => i >= 0);
  const { year, month: nowMonth } = amsterdamDay(now);
  return Date.UTC(index + 1 > nowMonth ? year - 1 : year, index, Number(day));
}

function amsterdamDay(date) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(date);
  const part = (t) => Number(parts.find((d) => d.type === t).value);
  return { year: part('year'), month: part('month'), day: part('day') };
}

/**
 * Moves everything in "Recently live" that is older than `days` days (or has no date) to the archive text, newest first
 * as it already stands. Entries newer than that stay. Idempotent. Returns the new backlog, the new archive and the count.
 */
export function archive(text, archiveText, now, days = 14) {
  const lines = text.split('\n');
  const head = lines.findIndex((r) => r.startsWith('## Recently live'));
  if (head < 0) throw new Error('No heading "## Recently live" in the backlog.');
  let end = lines.findIndex((r, n) => n > head && r.startsWith('## '));
  if (end < 0) end = lines.length;
  const keep = [];
  const moved = [];
  const day = amsterdamDay(now);
  const today = Date.UTC(day.year, day.month - 1, day.day);
  let blockKeeps = false;
  for (const line of lines.slice(head + 1, end)) {
    if (line.trim() === '') { keep.push(line); continue; }
    if (indent(line) === 0) {
      const at = line.startsWith('- ') ? entryDate(line, now) : null;
      blockKeeps = at !== null && today - at <= days * 86400000;
    }
    (blockKeeps ? keep : moved).push(line);
  }
  if (!moved.length) return { text, archive: archiveText, moved: 0 };
  lines.splice(head + 1, end - head - 1, ...keep);
  const base = archiveText && archiveText.trim() ? archiveText.replace(/\n+$/, '').split('\n') : [...ARCHIVE_INTRO];
  const at = base.findIndex((r) => r.startsWith(ARCHIVE_HEAD));
  base.splice(at + 1, 0, ...moved);
  return { text: lines.join('\n'), archive: base.join('\n') + '\n', moved: moved.length };
}

const block = (text, heading) => {
  const lines = text.split('\n');
  const from = lines.findIndex((r) => r.startsWith(heading));
  if (from < 0) return null;
  const until = lines.findIndex((r, i) => i > from && r.startsWith('## '));
  return lines.slice(from + 1, until < 0 ? undefined : until);
};

/**
 * What is wrong in the real backlog and its archive. An empty list is good. The last checks run the script itself, so a
 * renamed heading does not leave it with nothing to work on.
 */
export function checkBacklog(text, archiveText) {
  const missing = [...LISTS, '## Recently live'].filter((h) => !block(text, h));
  if (missing.length) return missing.map((h) => `No heading "${h}" in the backlog.`);
  const errors = [];
  const [inbox, later] = LISTS.map((h) => block(text, h));
  for (const [name, list] of [['Inbox', inbox], ['Later', later]]) {
    const items = list.filter((r) => r.trimStart().startsWith('- '));
    if (!items.length) errors.push(`${name} has no items.`);
    for (const r of items) if (!/^\s*- \[I-\d+\] /.test(r)) errors.push(`${name}: no code [I-n]: ${r.trim().slice(0, 80)}`);
    if (name !== 'Later') continue;
    for (const r of items) if (!/^\s*- \[I-\d+\] \(\d{1,2} [a-z]+/.test(r)) errors.push(`Later: no date: ${r.trim().slice(0, 80)}`);
  }
  if (text.indexOf(LISTS[1]) < text.indexOf(LISTS[0])) errors.push('Later comes before the Inbox.');
  const all = [...`${text}\n${archiveText}`.matchAll(/^\s*- \[I-(\d+)\] /gm)].map((m) => Number(m[1]));
  for (const c of new Set(all.filter((code, i) => all.indexOf(code) !== i))) errors.push(`Code used twice: I-${c}`);
  const highest = Number(inbox.find((r) => r.startsWith('Highest code: I-'))?.match(/I-(\d+)/)[1] ?? NaN);
  if (highest !== Math.max(...all)) errors.push(`"Highest code" at the top of the Inbox should be I-${Math.max(...all)}.`);
  for (const [name, list] of [['Inbox', inbox], ['Later', later]]) {
    const code = Number(list.join('\n').match(/^- \[I-(\d+)\] /m)?.[1] ?? NaN);
    const r = updateBacklog(text, [{ hash: 'fffffff6666666', date: '2026-12-22T09:00:00Z', message: `Done: I-${code}` }]);
    if (!block(r.text, '## Recently live')[0].includes(`[I-${code}]`)) errors.push(`A point from ${name} does not move to Recently live.`);
  }
  if (!archiveText.startsWith('# Backlog archive') || !archiveText.includes(`\n${ARCHIVE_HEAD}\n`)) errors.push('The archive has lost a heading.');
  if (!archive(text, archiveText, new Date('2099-06-01T10:00:00Z')).moved) errors.push('Nothing under Recently live can be archived.');
  return errors;
}

/** Commits of a range, oldest first. */
export function readCommits(range) {
  const out = execFileSync('git', ['log', '--reverse', '--format=%H%x1f%aI%x1f%B%x1e', range], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return out.split('\x1e').map((s) => s.replace(/^\n+/, '')).filter(Boolean).map((s) => {
    const [hash, date, ...rest] = s.split('\x1f');
    return { hash, date, message: rest.join('\x1f') };
  });
}

function main(argv) {
  let range = 'origin/main~20..origin/main';
  let dryRun = false;
  let commitsFile = null;
  let checkOnly = false;
  let path = join(ROOT, '..', 'ascend-admin', 'docs', 'backlog.md');
  let archivePath = join(ROOT, '..', 'ascend-admin', 'docs', 'backlog-archive.md');
  let now = new Date();
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--dry-run') dryRun = true;
    else if (argv[i] === '--check') checkOnly = true;
    else if (argv[i] === '--commits') commitsFile = argv[++i];
    else if (argv[i] === '--backlog') path = argv[++i];
    else if (argv[i] === '--archive') archivePath = argv[++i];
    else if (argv[i] === '--now') now = new Date(argv[++i]);
    else range = argv[i];
  }
  if (!existsSync(path)) throw new Error(`No backlog at ${path}: clone suromirp/ascend-admin beside this repository, or give --backlog and --archive.`);
  if (checkOnly) {
    const errors = checkBacklog(readFileSync(path, 'utf8'), readFileSync(archivePath, 'utf8'));
    for (const e of errors) console.error(e);
    if (!errors.length) console.log('The backlog is right.');
    process.exitCode = errors.length ? 1 : 0;
    return;
  }
  const commits = commitsFile ? JSON.parse(readFileSync(commitsFile, 'utf8')) : readCommits(range);
  const currentText = readFileSync(path, 'utf8');
  const r = updateBacklog(currentText, commits);
  console.log(`${commits.length} commits read${commitsFile ? '' : ` (${range})`}.`);
  for (const v of r.moved) console.log(`${dryRun ? 'Would move' : 'Moved'}: I-${v.code} (${v.hash})`);
  for (const o of r.skipped) console.log(`Skipped: I-${o.code} (${o.hash.slice(0, 7)}) is not in the Inbox or Later, already moved or unknown.`);
  if (!r.moved.length) console.log('Nothing to move.');
  const oldArchive = existsSync(archivePath) ? readFileSync(archivePath, 'utf8') : '';
  const a = archive(r.text, oldArchive, now);
  if (a.moved) console.log(`${dryRun ? 'Would archive' : 'Archived'}: ${a.moved} lines from Recently live (older than two weeks).`);
  if (!dryRun && a.text !== currentText) writeFileSync(path, a.text);
  if (!dryRun && a.archive !== oldArchive) writeFileSync(archivePath, a.archive);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
