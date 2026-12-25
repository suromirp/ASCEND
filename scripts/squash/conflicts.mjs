// Resolves the fixed conflicts during a running `git merge origin/main` (npm run squash:conflicts): sources.json
// (both sides), the settings snapshot and the knowledge index (main, then regenerated). Other conflicts stay and
// are reported. Never commits. Exit 0: none left. Exit 1: some left, or no merge running.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const SOURCES = 'docs/knowledge-index/sources.json';
export const SNAPSHOT = 'src/engine/settings/__snapshots__/settings-snapshot.json';
const INDEX_FOLDER = 'docs/knowledge-index/';

const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Three-way merge of sources.json as JSON, not text: the text clashes because both sides end mid-entry, the JSON is
 * whole. `main` keeps its order, `own` is the branch. A key both sides changed differently is a real conflict.
 * Returns { text, conflicts }.
 */
export function mergeSources(base, own, main) {
  const conflicts = [];
  const threeWay = (path, b, e, m) => {
    if (equal(e, m)) return m;
    if (equal(b, e)) return m;
    if (equal(b, m)) return e;
    conflicts.push(path);
    return m;
  };
  const out = {};
  const keys = [...Object.keys(main), ...Object.keys(own).filter((k) => !(k in main))];
  for (const k of keys) {
    if (k !== 'documents') {
      if (k in own || k in main) out[k] = threeWay(k, base[k], own[k], main[k]);
      continue;
    }
    const b = base.documents ?? {};
    const e = own.documents ?? {};
    const m = main.documents ?? {};
    const docs = {};
    for (const p of [...Object.keys(m), ...Object.keys(e).filter((x) => !(x in m))]) {
      const inOwn = p in e;
      const inMain = p in m;
      const inBase = p in b;
      if (inOwn && inMain) docs[p] = threeWay(p, b[p], e[p], m[p]);
      else if (inMain) {
        // Only main has it: new on main, or the branch removed it.
        if (!inBase) docs[p] = m[p];
        else if (!equal(b[p], m[p])) conflicts.push(p);
      } else if (!inBase) docs[p] = e[p];
      else if (!equal(b[p], e[p])) conflicts.push(p);
    }
    out.documents = docs;
  }
  return { text: `${JSON.stringify(out, null, 1)}\n`, conflicts };
}

const git = (root, ...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
const version = (root, stage, path) => {
  try {
    return JSON.parse(git(root, 'show', `:${stage}:${path}`));
  } catch {
    return {};
  }
};

function run(root, cmd, messages) {
  const [prog, ...args] = cmd;
  const r = spawnSync(prog, args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], shell: false });
  if (r.status !== 0) {
    messages.push(`Command failed (${cmd.join(' ')}): ${(r.stderr || r.stdout || '').trim().split('\n').slice(-5).join(' | ')}`);
    return false;
  }
  return true;
}

/**
 * Walks the open conflicts. Options: root, indexCmd and snapshotCmd (argument lists, for the test).
 * Returns { resolved, open, messages }.
 */
export function resolveConflicts({ root = process.cwd(), indexCmd = ['npm', 'run', '--silent', 'knowledge-index'], snapshotCmd = ['npx', 'vitest', 'run', 'src/engine/settings/settingsSnapshot.test.ts', '-u'] } = {}) {
  const messages = [];
  if (!existsSync(join(root, '.git', 'MERGE_HEAD')) && !tryGit(root, 'rev-parse', '-q', '--verify', 'MERGE_HEAD')) {
    return { resolved: [], open: [], messages: ['No merge in progress: run `git merge origin/main` first.'] };
  }
  const conflicted = () => git(root, 'diff', '--name-only', '--diff-filter=U').split('\n').filter(Boolean);
  const first = conflicted();
  const resolved = [];
  const isIndex = (p) => p.startsWith(INDEX_FOLDER) && p !== SOURCES && p.endsWith('.md');
  let indexNeeded = false;

  if (first.includes(SOURCES)) {
    const { text, conflicts } = mergeSources(version(root, 1, SOURCES), version(root, 2, SOURCES), version(root, 3, SOURCES));
    if (conflicts.length) {
      messages.push(`${SOURCES}: both sides changed the same line differently (${conflicts.join(', ')}); choose yourself.`);
    } else {
      writeFileSync(join(root, SOURCES), text);
      git(root, 'add', SOURCES);
      resolved.push(SOURCES);
      indexNeeded = true;
    }
  }

  const index = first.filter(isIndex);
  if (index.length) {
    for (const p of index) git(root, 'checkout', '--theirs', '--', p);
    indexNeeded = true;
  }
  const sourcesOpen = first.includes(SOURCES) && !resolved.includes(SOURCES);
  if (indexNeeded && !sourcesOpen) {
    if (run(root, indexCmd, messages)) {
      git(root, 'add', INDEX_FOLDER);
      resolved.push(...index);
    }
  } else if (index.length) {
    messages.push('Knowledge index files wait for sources.json: resolve that first, then run again.');
  }

  if (first.includes(SNAPSHOT)) {
    git(root, 'checkout', '--theirs', '--', SNAPSHOT);
    if (run(root, snapshotCmd, messages)) {
      git(root, 'add', SNAPSHOT);
      resolved.push(SNAPSHOT);
    }
  }

  const open = conflicted();
  for (const p of open.filter((x) => ![SOURCES, SNAPSHOT].includes(x) && !isIndex(x))) messages.push(`Not for this script, resolve yourself: ${p}`);
  return { resolved, open, messages };
}

function tryGit(root, ...args) {
  try {
    git(root, ...args);
    return true;
  } catch {
    return false;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { resolved, open, messages } = resolveConflicts();
  for (const p of resolved) console.log(`Resolved: ${p}`);
  for (const m of messages) console.log(m);
  if (open.length) console.log(`Still open (${open.length}): ${open.join(', ')}`);
  else if (!messages.length) console.log('No more conflicts. Finish the merge with `git commit`.');
  process.exit(open.length || messages.length ? 1 : 0);
}
