// Replays a conflicted `git merge` in a temp folder and checks conflicts.mjs resolves the fixed ones only. The
// commands that make the generated files are small stand-ins.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SOURCES, SNAPSHOT, resolveConflicts, mergeSources } from './conflicts.mjs';

const INDEX = 'docs/knowledge-index/README.md';
const doc = (core) => ({ topics: ['planning'], core, state: 'holds' });
const sources = (docs) => `${JSON.stringify({ explanation: 'u', topics: ['planning'], documents: docs }, null, 1)}\n`;

let dir;
const g = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const write = (path, text) => {
  mkdirSync(join(dir, path, '..'), { recursive: true });
  writeFileSync(join(dir, path), text);
};
const read = (path) => readFileSync(join(dir, path), 'utf8');
const commit = (text) => {
  g('add', '-A');
  g('commit', '-q', '-m', text);
};
const stubs = () => ({
  // The knowledge index counts the documents in sources.json, as the real one makes a file from it.
  indexCmd: ['node', '-e', `const fs=require('fs');const b=JSON.parse(fs.readFileSync('${SOURCES}','utf8'));fs.writeFileSync('${INDEX}','documents: '+Object.keys(b.documents).join(',')+'\\n')`],
  snapshotCmd: ['node', '-e', `require('fs').writeFileSync('${SNAPSHOT}','{"again":true}\\n')`],
});

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'conflicts-'));
  Object.assign(process.env, { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' });
  g('init', '-q', '-b', 'main');
  write(SOURCES, sources({ 'docs/a.md': doc('a'), 'docs/b.md': doc('b') }));
  write(INDEX, 'documents: docs/a.md,docs/b.md\n');
  write(SNAPSHOT, '{"base":1}\n');
  write('src/other.txt', 'base\n');
  commit('base');
  g('checkout', '-q', '-b', 'branch');
  write(SOURCES, sources({ 'docs/a.md': doc('a'), 'docs/b.md': doc('b'), 'docs/c.md': doc('c of the branch') }));
  write(INDEX, 'documents: branch\n');
  write(SNAPSHOT, '{"branch":1}\n');
  commit('branch');
  g('checkout', '-q', 'main');
  write(SOURCES, sources({ 'docs/a.md': doc('a'), 'docs/b.md': doc('b'), 'docs/d.md': doc('d of main') }));
  write(INDEX, 'documents: main\n');
  write(SNAPSHOT, '{"main":1}\n');
  commit('main');
  g('checkout', '-q', 'branch');
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

const merge = () => {
  try {
    g('merge', '--no-commit', '--no-ff', 'main');
  } catch {
    /* The conflict is intended. */
  }
};

describe('resolving conflicts', () => {
  it('really conflicts as text, otherwise this tests nothing', () => {
    merge();
    expect(read(SOURCES)).toContain('<<<<<<<');
  });

  it('keeps both sides of sources.json and rebuilds the index and the snapshot', () => {
    merge();
    const r = resolveConflicts({ root: dir, ...stubs() });
    expect(r.open).toEqual([]);
    expect(r.messages).toEqual([]);
    expect(r.resolved.sort()).toEqual([SOURCES, INDEX, SNAPSHOT].sort());
    const docs = JSON.parse(read(SOURCES)).documents;
    expect(Object.keys(docs)).toEqual(['docs/a.md', 'docs/b.md', 'docs/d.md', 'docs/c.md']);
    expect(docs['docs/c.md'].core).toBe('c of the branch');
    expect(read(SOURCES)).not.toContain('<<<<<<<');
    expect(read(INDEX)).toBe('documents: docs/a.md,docs/b.md,docs/d.md,docs/c.md\n');
    expect(read(SNAPSHOT)).toBe('{"again":true}\n');
    expect(g('diff', '--name-only', '--diff-filter=U')).toBe('');
    g('commit', '-q', '-m', 'merge');
  });

  it('leaves other conflicts untouched and reports them', () => {
    write('src/other.txt', 'branch\n');
    commit('branch touches other');
    g('checkout', '-q', 'main');
    write('src/other.txt', 'main\n');
    commit('main touches other');
    g('checkout', '-q', 'branch');
    merge();
    const r = resolveConflicts({ root: dir, ...stubs() });
    expect(r.open).toEqual(['src/other.txt']);
    expect(r.messages.join('\n')).toContain('src/other.txt');
    expect(read('src/other.txt')).toContain('<<<<<<<');
    expect(r.resolved).toContain(SOURCES);
  });

  it('reports a real conflict in sources.json (same line, different) and leaves the file in place', () => {
    g('checkout', '-q', 'main');
    write(SOURCES, sources({ 'docs/a.md': doc('a of main'), 'docs/b.md': doc('b'), 'docs/d.md': doc('d of main') }));
    commit('main changes a');
    g('checkout', '-q', 'branch');
    write(SOURCES, sources({ 'docs/a.md': doc('a of the branch'), 'docs/b.md': doc('b'), 'docs/c.md': doc('c of the branch') }));
    commit('branch changes a');
    merge();
    const r = resolveConflicts({ root: dir, ...stubs() });
    expect(r.resolved).not.toContain(SOURCES);
    expect(r.open).toContain(SOURCES);
    expect(r.messages.join('\n')).toContain('docs/a.md');
    expect(read(SOURCES)).toContain('<<<<<<<');
  });

  it('reports that no merge is in progress', () => {
    const r = resolveConflicts({ root: dir, ...stubs() });
    expect(r.messages[0]).toMatch(/No merge in progress/);
    expect(existsSync(join(dir, '.git', 'MERGE_HEAD'))).toBe(false);
  });
});

describe('mergeSources', () => {
  it('takes a line that only the branch has, and a line that only main has too', () => {
    const b = { documents: { x: 1 } };
    const r = mergeSources(b, { documents: { x: 1, t: 2 } }, { documents: { x: 1, m: 3 } });
    expect(r.conflicts).toEqual([]);
    expect(Object.keys(JSON.parse(r.text).documents)).toEqual(['x', 'm', 't']);
  });

  it('takes the side that changed something if the other stayed the same', () => {
    const r = mergeSources({ documents: { x: 1 } }, { documents: { x: 2 } }, { documents: { x: 1 } });
    expect(JSON.parse(r.text).documents.x).toBe(2);
  });
});
