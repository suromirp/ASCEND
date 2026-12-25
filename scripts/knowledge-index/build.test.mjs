// Keeps the knowledge index: every document in docs/ has a line in sources.json and each line an existing document, and
// docs/knowledge-index/ equals what the script makes. The decisions are in suromirp/ascend-admin, whose workflow runs the same
// script there on every change; the rules for them are tested here on a made-up repository.
import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { ROOT, build, check, dateOf, documentPaths, cycles, readSources, differences } from './build.mjs';

const B = (name) => `docs/decisions/${name}.md`;
const OLD = B('2026-01-01-voice');
const NEW = B('2026-03-01-voice');
const FIRST = B('2026-01-05-morning-card');
const ADDS = B('2026-01-06-morning-one-tap');
const PARTLY = B('2026-01-10-week-view');
const REPORT = 'ascend-admin/background/research/a report.md';

const folders = [];
afterAll(() => folders.forEach((f) => rmSync(f, { recursive: true, force: true })));

function madeUp(documents, files) {
  const root = mkdtempSync(join(tmpdir(), 'knowledge-index-'));
  folders.push(root);
  const all = { ...files, 'docs/knowledge-index/sources.json': JSON.stringify({ topics: ['forge', 'general'], documents }) };
  for (const [path, content] of Object.entries(all)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}
const entry = (core, more = {}) => ({ topics: ['general'], core, state: 'holds', ...more });
const decision = (title, replaces, status = 'accepted', heading = 'Replaces') => `# ${title}\n\nStatus: ${status}\n\n## ${heading}\n\n${replaces}\n`;

/** A made-up private repository that is right: decisions of every state and a report. */
const decisions = () => madeUp({
  [OLD]: entry('Old voice.', { state: 'replaced', replacedBy: [NEW] }),
  [NEW]: entry('New voice.'),
  [FIRST]: entry('A card in the morning.'),
  [ADDS]: entry('One tap.', { addsTo: [FIRST] }),
  [PARTLY]: entry('Week view. Still holds: the order.', { state: 'partly', replacedBy: [NEW] }),
  [REPORT]: entry('A report.', { state: 'background', topics: ['forge'] }),
}, {
  [OLD]: decision('Voice', 'nothing'),
  [NEW]: decision('New voice', '`2026-01-01-voice.md` and point 2 of `2026-01-10-week-view.md`.'),
  [FIRST]: decision('Morning card', 'nothing'),
  [ADDS]: decision('One tap', 'Point 1 of `2026-01-05-morning-card.md`.'),
  [PARTLY]: decision('Week view', 'nothing'),
  [REPORT.slice('ascend-admin/'.length)]: '# Report\n',
});

/** The made-up sources with one line changed, to see the check notices. */
const withChange = (path, change) => {
  const root = decisions();
  const source = structuredClone(readSources(root));
  change(source.documents[path], source.documents);
  return check(root, source);
};

describe('knowledge index of this repository', () => {
  it('has a line in sources.json for every document in docs/', () => {
    const known = new Set(Object.keys(readSources().documents));
    expect(documentPaths().filter((p) => !known.has(p))).toEqual([]);
  });

  it('has no line that points to a document that does not exist, and every line is complete', () => {
    expect(check()).toEqual([]);
  });

  it('is equal to what the script builds now (otherwise: npm run knowledge-index)', () => {
    expect(differences()).toEqual([]);
  });

  it('holds no decision and no line about a file in the private repository', () => {
    expect(Object.keys(readSources().documents).filter((p) => p.startsWith('ascend-admin/') || p.startsWith('docs/decisions/'))).toEqual([]);
  });

  it('names a topic without anything beyond the fixed documents only in the overview', () => {
    expect(Object.keys(build())).toEqual(['docs/knowledge-index/README.md']);
  });
});

describe('knowledge index of the decisions', () => {
  it('is silent on a repository that is right', () => {
    expect(check(decisions())).toEqual([]);
  });

  it('reports a decision without a line and a line without a decision', () => {
    expect(withChange(FIRST, (_, all) => { delete all[ADDS]; })).toEqual([`No line in sources.json: ${ADDS}`]);
    const gone = B('2026-01-07-gone');
    expect(withChange(FIRST, (e, all) => { all[gone] = e; })).toEqual([`Line points to a document that does not exist: ${gone}`]);
  });

  it('accepts a line for a report only in one of its folders, and there only when the report exists', () => {
    for (const wrong of ['ascend-admin/background/gone.md', 'ascend-admin/coordinator/gone.md', 'docs/research/gone.md', 'ascend-admin/background/research/gone.md']) {
      expect(withChange(REPORT, (e, all) => { all[wrong] = e; })).toEqual([`Line points to a document that does not exist: ${wrong}`]);
    }
  });

  it('links a report where it is and only names it elsewhere', () => {
    const here = Object.values(build(decisions())).join('\n');
    expect(here).toContain('[background/research/a report.md](../../background/research/a%20report.md)');
    const root = madeUp({ [REPORT]: entry('A report.', { state: 'background' }) }, {});
    expect(check(root)).toEqual([]);
    const elsewhere = Object.values(build(root)).join('\n');
    expect(elsewhere).toContain(`\`${REPORT}\``);
    expect(elsewhere).not.toMatch(/\]\([^)]*background/);
  });

  it('names the work brief of the app where the brief itself is not', () => {
    expect(build(decisions())['docs/knowledge-index/forge.md']).toContain('- Work brief: `ascend/docs/work-briefs/forge.md`');
  });

  it('lets replacedBy point to an existing document that is not older', () => {
    expect(dateOf(OLD) < dateOf(NEW)).toBe(true);
    expect(withChange(OLD, (e) => { e.replacedBy = [B('2026-01-01-does-not-exist')]; }).join('\n')).toMatch(/does not point to another existing document/);
    expect(withChange(OLD, (e) => { e.replacedBy = [OLD]; }).join('\n')).toMatch(/does not point to another existing document/);
    expect(withChange(NEW, (e) => { e.state = 'replaced'; e.replacedBy = [OLD]; }).join('\n')).toMatch(/points to an older document/);
    expect(withChange(OLD, (e) => { delete e.replacedBy; }).join('\n')).toMatch(/without "replacedBy"/);
  });

  it('requires, when partly superseded, one sentence about what still holds', () => {
    expect(withChange(PARTLY, (e) => { e.core = 'Week view.'; }).join('\n')).toMatch(/without "Still holds:"/);
    expect(check(decisions())).toEqual([]);
  });

  it('has no cycles in replacedBy', () => {
    expect(cycles({ a: { replacedBy: ['b'] }, b: { replacedBy: ['c'] }, c: { replacedBy: ['a'] } })).toHaveLength(1);
    expect(cycles({ a: { replacedBy: ['b', 'c'] }, b: { replacedBy: ['c'] }, c: {} })).toEqual([]);
    expect(withChange(NEW, (e) => { e.state = 'replaced'; e.replacedBy = [OLD]; }).join('\n')).toMatch(/Cycle in "replacedBy"/);
  });

  it('reports a decision that holds while a later decision says it replaces it', () => {
    const errors = withChange(OLD, (e) => { e.state = 'holds'; delete e.replacedBy; });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/State "holds", but named as replaced by 2026-03-01-voice/);
  });

  it('reports a later decision that is named in "Replaces" and is not in replacedBy or addsTo', () => {
    const errors = withChange(ADDS, (e) => { delete e.addsTo; });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain(FIRST);
  });

  it('reports a file that differs, is missing or is no longer made', () => {
    const root = decisions();
    const made = build(root);
    for (const [path, content] of Object.entries(made)) writeFileSync(join(root, path), content);
    expect(differences(root)).toEqual([]);
    writeFileSync(join(root, 'docs/knowledge-index/forge.md'), 'x');
    rmSync(join(root, 'docs/knowledge-index/general.md'));
    writeFileSync(join(root, 'docs/knowledge-index/week.md'), 'x');
    expect(differences(root)).toEqual([
      'docs/knowledge-index/forge.md differs; run npm run knowledge-index',
      'docs/knowledge-index/general.md is missing; run npm run knowledge-index',
      'docs/knowledge-index/week.md is no longer made; remove it',
    ]);
  });

  it('works on another folder with --root and fails there when the index is behind', () => {
    const root = decisions();
    const run = (...args) => execFileSync('node', [join(ROOT, 'scripts/knowledge-index/build.mjs'), '--root', root, ...args], { encoding: 'utf8', stdio: 'pipe' });
    expect(() => run('--compare')).toThrow(/is missing/);
    run();
    expect(run('--compare')).toContain('No difference');
    expect(() => run(`--root=${root}`)).toThrow(/Unknown or incomplete argument/);
    expect(() => execFileSync('node', [join(ROOT, 'scripts/knowledge-index/build.mjs'), '--root'], { encoding: 'utf8', stdio: 'pipe' })).toThrow(/incomplete argument/);
  });
});

/** A made-up repository with an earlier decision and a later one. */
function withLater(replaces) {
  const earlier = B('2026-01-01-earlier');
  const later = B('2026-02-01-later');
  const root = madeUp({ [earlier]: entry('Earlier.'), [later]: entry('Later.') }, {
    [earlier]: decision('Earlier', 'nothing'),
    [later]: decision('Later', replaces),
  });
  return { root, earlier, later };
}

describe('what the knowledge index reads in a later decision', () => {
  it('reports what "## Replaces" names and is not recorded', () => {
    const { root, earlier } = withLater('Point 2 of `2026-01-01-earlier.md`.');
    const errors = check(root);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain(`named as replaced by 2026-02-01-later: ${earlier}`);
  });

  it('reads "Nothing" as adding to the earlier decision, and "accepted" as the plain status', () => {
    const { root, later } = withLater('Nothing. It adds to `2026-01-01-earlier.md`.');
    expect(check(root)).toEqual([]);
    const index = build(root)['docs/knowledge-index/general.md'];
    expect(index).toContain('Added to by: 2026-02-01-later.');
    expect(index).toContain(`${later.slice('docs/'.length)}): Later.\n`);
  });
});
