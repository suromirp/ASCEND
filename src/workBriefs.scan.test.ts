import { describe, expect, it } from 'vitest';

// A helper starts from the work briefs and architecture pages, so a file, function or test filter there that does
// not exist misleads. A reference is `folder/file.ts#name`; the folder may be cut short from the left while one file
// remains.
const BRIEFS = import.meta.glob<string>('../docs/work-briefs/*.md', { query: '?raw', import: 'default', eager: true });
const PAGES = import.meta.glob<string>(
  ['../docs/architecture/*.md', '!../docs/architecture/code-standard.md', '!../docs/architecture/word-list.md'],
  { query: '?raw', import: 'default', eager: true },
);
const TEXTS = import.meta.glob<string>(
  ['./**/*.{ts,tsx,css}', '../*.config.ts', '../scripts/**/*.mjs', '../android/app/src/main/java/**/*.java'],
  { query: '?raw', import: 'default', eager: true },
);
const OTHERS = import.meta.glob(
  ['./**/*.json', '../*.{json,md}', '../scripts/**/*', '../docs/**/*', '../public/**/*.{json,js,html,md}', '../android/*.txt', '../android/app/src/main/**/*.xml', '../.github/**/*', '../.claude/**/*'],
  { exhaustive: true },
);

const fromRoot = (path: string) => (path.startsWith('./') ? `src/${path.slice(2)}` : path.replace(/^(\.\.\/|\/)/, ''));
const texts = new Map(Object.entries(TEXTS).map(([p, s]) => [fromRoot(p), s]));
const files = new Set([...texts.keys(), ...Object.keys(OTHERS).map(fromRoot)]);
const tests = [...files].filter((p) => /\.test\.(ts|tsx|mjs)$/.test(p));

// Made by the build, so not in the repository.
const BUILT = new Set(['dist/sw.js', 'app-versie.json']);
// Every quoted token ending in a file extension; only a path starting with docs/ may hold spaces. `<group>`, `*`
// and `{a,b}` stand for more files and are not references.
const REFERENCE = /`((?:docs\/[^`<>*{}]+|[^\s`<>*{}]+)\.(?:tsx?|css|m?js|json|java|xml|ya?ml|txt|html|md))(?:#([^`]*))?`/g;
// The decisions are in the private repository, which cannot be read here; scripts/knowledge-index/pointers.mjs checks them there.
const DECISION = /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.md$/;
const VITEST = /`(?:CI=true )?npx vitest run ([^`]+)`/g;

const defines = (text: string, name: string) =>
  /^[A-Za-z0-9_]+$/.test(name) && new RegExp(`(?:function|const|let|class|interface|type|enum)\\s+${name}\\b|\\b${name}\\s*[:=(?]`).test(text);

const namesakes = (path: string) => (files.has(path) ? [path] : [...files].filter((p) => p.endsWith(`/${path}`)));

/** What is wrong with the references in a text; empty when each names exactly one existing file. */
function wrongReferences(text: string): string[] {
  const wrong: string[] = [];
  for (const [, path, name] of text.matchAll(REFERENCE)) {
    if (BUILT.has(path) || path.startsWith('ascend-admin/') || DECISION.test(path)) continue;
    const found = namesakes(path);
    if (found.length === 0) wrong.push(`${path} does not exist`);
    else if (found.length > 1) wrong.push(`${path} can be ${found.join(' or ')}`);
    else if (name !== undefined && !defines(texts.get(found[0]) ?? '', name)) wrong.push(`${path}#${name} is not found`);
  }
  return wrong;
}

/** The filters of a `npx vitest run` line, without options. */
const filtersOf = (command: string) => command.split(/\s+/).filter((word) => word && !word.startsWith('-'));

const TARGET = 6000;
const LINE_TARGET = 200;
const CEILING: Record<string, { total: number; line: number }> = {
  'controls-and-motion.md': { total: 7500, line: LINE_TARGET },
  'goals.md': { total: 9100, line: LINE_TARGET },
  'forge.md': { total: 29700, line: LINE_TARGET },
  'history-and-logs.md': { total: 11700, line: LINE_TARGET },
  'integrations-and-data.md': { total: 21600, line: LINE_TARGET },
  'body-and-recovery.md': { total: 9000, line: LINE_TARGET },
  'running-and-tests.md': { total: 16800, line: LINE_TARGET },
  'planning.md': { total: 27000, line: LINE_TARGET },
  'week.md': { total: 15500, line: LINE_TARGET },
};

describe('work briefs', () => {
  const briefs = Object.entries(BRIEFS).filter(([p]) => !p.endsWith('README.md'));

  it('there are briefs', () => {
    expect(briefs.length).toBeGreaterThanOrEqual(9);
  });

  it('every reference names one existing file, and the function behind it exists', () => {
    const wrong = [...briefs, ...Object.entries(PAGES)].flatMap(([file, text]) => wrongReferences(text).map((w) => `${file}: ${w}`));
    expect(wrong).toEqual([]);
  });

  it.each([
    ['a partial path', '`forge/session/gone.ts`', 'forge/session/gone.ts does not exist'],
    ['a name with a hyphen', '`gone-file.mjs`', 'gone-file.mjs does not exist'],
    ['a style sheet', '`gone.css`', 'gone.css does not exist'],
    ['a function', '`engine/week/weekValidator.ts#goneFunction`', 'engine/week/weekValidator.ts#goneFunction is not found'],
    ['a document with a space', '`docs/architecture/gone away.md`', 'docs/architecture/gone away.md does not exist'],
  ])('a wrong reference is refused: %s', (_, text, message) => {
    expect(wrongReferences(text)).toEqual([message]);
  });

  it('a bare name that two files have is refused', () => {
    const names = [...texts.keys()].map((p) => p.split('/').pop() ?? p);
    const twice = names.find((n, i) => names.indexOf(n) !== i);
    if (twice) expect(wrongReferences(`\`${twice}\``)[0]).toContain(' or ');
  });

  // A filter matches anywhere in the path, so a short word quietly selects half the suite.
  it('every test filter selects tests, and a brief never selects more than a quarter of the suite', () => {
    const wrong: string[] = [];
    for (const [file, text] of briefs) {
      const commands = [...text.matchAll(VITEST)].map((m) => filtersOf(m[1]));
      if (commands.length === 0) wrong.push(`${file}: no npx vitest run line`);
      for (const filters of commands) {
        for (const f of filters) if (!tests.some((t) => t.includes(f))) wrong.push(`${file}: ${f} selects no test`);
        const selected = tests.filter((t) => filters.some((f) => t.includes(f))).length;
        if (selected > tests.length / 4) wrong.push(`${file}: ${selected} of ${tests.length} test files`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('every brief has the fixed headings', () => {
    for (const [file, text] of briefs) {
      for (const head of ['## Files', '## Never', '## Traps', '## Testing', '## Read more']) expect(text, `${file} misses ${head}`).toContain(head);
    }
  });

  // Length is counted in characters, not lines: a huge line obeys a line limit and defeats it. The target is TARGET
  // per brief and LINE_TARGET per line. Until then a brief's limit is its size today (CEILING, rounded up to 100): it
  // may not grow, and the limit drops when the brief shrinks.
  it('no brief grows past its ceiling', () => {
    const over: string[] = [];
    for (const [file, text] of briefs) {
      const name = file.split('/').pop() ?? file;
      const ceiling = CEILING[name] ?? { total: TARGET, line: LINE_TARGET };
      const longest = Math.max(...text.split('\n').map((l) => l.length));
      if (text.length > ceiling.total) over.push(`${name}: ${text.length} characters, limit ${ceiling.total}`);
      if (longest > ceiling.line) over.push(`${name}: longest line ${longest} characters, limit ${ceiling.line}`);
    }
    expect(over).toEqual([]);
  });

  it('a ceiling is lowered once its brief is smaller', () => {
    const slack: string[] = [];
    for (const [file, text] of briefs) {
      const name = file.split('/').pop() ?? file;
      const ceiling = CEILING[name];
      if (ceiling && text.length + 100 <= ceiling.total) slack.push(`${name}: ${text.length} characters, ceiling ${ceiling.total}`);
      if (ceiling && ceiling.total <= TARGET && ceiling.line <= LINE_TARGET) slack.push(`${name}: ceiling is at the target, remove its entry`);
    }
    expect(slack).toEqual([]);
  });
});
