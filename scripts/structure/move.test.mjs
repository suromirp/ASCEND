import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { move } from './move.mjs';

const root = mkdtempSync(join(tmpdir(), 'move-'));
const write = (path, text) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};
const read = (path) => readFileSync(join(root, path), 'utf8');
afterAll(() => rmSync(root, { recursive: true, force: true }));

write('src/engine/rainLine.ts', "// See engine/rainLine.ts.\nimport { a } from './other';\nimport '../../public/sw.js';\nexport const by = ['engine/rainLine.ts', a];\n");
write('src/engine/rainLine.test.ts', "import { by } from './rainLine';\nvi.mock('./other', () => ({}));\n");
write('src/engine/__snapshots__/rainLine.test.ts.snap', 'snap');
write('public/sw.js', '');
write('src/engine/other.ts', 'export const a = 1;\n');
write('src/pages/Page.tsx', "import { by } from '../engine/rainLine';\nimport raw from '../engine/rainLine.ts?raw';\n// The jsx below.\nexport const P = () => <p>{by}{raw}</p>;\n");
write('src/engine/rainScan.ts', "import type { a } from './other';\nexport { a } from './other';\nexport type B = import('./other').B;\nawait import('./other');\nawait vi.importActual('./other');\nimport.meta.glob('./*.json');\n");
write('.oxlintrc.json', '{ "files": ["src/engine/rainLine.ts"] }\n');
write('src/engine/all.scan.test.ts', "import.meta.glob('./*.ts');\n");
write('docs/architecture/a.md', 'Lives in `src/engine/rainLine.ts#by`.\n');
write('docs/decisions/b.md', 'Lived in `engine/rainLine.ts`.\n');
execFileSync('git', ['init', '-q'], { cwd: root });
execFileSync('git', ['add', '-A'], { cwd: root });

const list = [
  ['src/engine/rainLine.ts', 'src/engine/weather/line.ts'],
  ['src/engine/rainScan.ts', 'src/engine/weather/scan.ts'],
];

describe('move', () => {
  const planned = move(root, list, { dryRun: true });
  const untouched = existsSync(join(root, 'src/engine/rainLine.ts'));
  write('src/engine/broken.ts', "import './nowhere';\n");
  let failure;
  try {
    move(root, list);
  } catch (error) {
    failure = error.message;
  }
  rmSync(join(root, 'src/engine/broken.ts'));
  const stillThere = existsSync(join(root, 'src/engine/rainLine.ts'));
  const result = move(root, list);

  it('plans without touching anything in a dry run', () => {
    expect(untouched).toBe(true);
    expect(planned.changed).toContain('src/engine/weather/line.ts');
  });

  it('fails on a path it cannot resolve, before moving anything', () => {
    expect(failure).toBe("src/engine/broken.ts: cannot resolve './nowhere'");
    expect(stillThere).toBe(true);
  });

  it('reports a glob that loses a moved file', () => {
    expect(result.warnings).toContain("src/engine/all.scan.test.ts: import.meta.glob './*.ts' loses src/engine/weather/line.ts");
  });

  it('rewrites every import form, globs and exception lists', () => {
    const scan = read('src/engine/weather/scan.ts');
    expect(scan.match(/'\.\.\/other'/g)).toHaveLength(5);
    expect(scan).toContain("import.meta.glob('../*.json')");
    expect(read('.oxlintrc.json')).toContain('src/engine/weather/line.ts');
  });

  it('moves the source with its test and snapshot', () => {
    for (const path of ['line.ts', 'line.test.ts', '__snapshots__/line.test.ts.snap']) expect(existsSync(join(root, 'src/engine/weather', path))).toBe(true);
    expect(existsSync(join(root, 'src/engine/rainLine.ts'))).toBe(false);
  });

  it('rewrites imports in the moved files and in their users', () => {
    expect(read('src/engine/weather/line.ts')).toContain("from '../other'");
    expect(read('src/engine/weather/line.ts')).toContain("import '../../../public/sw.js'");
    expect(read('src/engine/weather/line.test.ts')).toContain("from './line'");
    expect(read('src/engine/weather/line.test.ts')).toContain("vi.mock('../other'");
    expect(read('src/pages/Page.tsx')).toContain("from '../engine/weather/line'");
    expect(read('src/pages/Page.tsx')).toContain("from '../engine/weather/line.ts?raw'");
  });

  it('renames comments and docs, never stored strings or decisions', () => {
    expect(read('src/engine/weather/line.ts')).toContain('// See engine/weather/line.ts.');
    expect(read('src/engine/weather/line.ts')).toContain("['engine/rainLine.ts', a]");
    expect(read('docs/architecture/a.md')).toContain('`src/engine/weather/line.ts#by`');
    expect(read('docs/decisions/b.md')).toContain('engine/rainLine.ts');
    expect(result.leftovers).toHaveLength(1);
  });
});
