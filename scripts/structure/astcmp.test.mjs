import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { compare, readNames, run } from './astcmp.mjs';

const diff = (a, b, path = 'src/a.tsx', options) => compare({ path, text: a }, { path, text: b }, options).difference;

describe('astcmp: comments', () => {
  it('sees no change when only comments change', () => {
    expect(diff('// Oud.\nexport const a = 1; // één\n', '/** New. */\nexport const a = 1;\n')).toBeUndefined();
  });

  it('sees a change in code, in a string and in shown text', () => {
    expect(diff('const a = 1;', 'const a = 2;')).toContain('a = 1');
    expect(diff("const a = 'http://x.nl';", "const a = 'http://y.nl';")).toBeDefined();
    expect(diff('const a = <p>Goed zo</p>;', 'const a = <p>Goed</p>;')).toBeDefined();
  });

  it('ignores a JSX comment, on its own line and inside a line', () => {
    expect(diff('const a = (\n  <p>\n    {/* De rij. */}\n    <b />\n  </p>\n);', 'const a = (\n  <p>\n    <b />\n  </p>\n);')).toBeUndefined();
    expect(diff('const a = <p>een {/* x */}twee</p>;', 'const a = <p>een twee</p>;')).toBeUndefined();
  });

  it('sees a space that React would show and that goes with the comment', () => {
    expect(diff('const a = <p>een{/* x */}twee</p>;', 'const a = <p>een twee</p>;')).toBeDefined();
  });
});

describe('astcmp: directives', () => {
  const lint = '// oxlint-disable-next-line no-console -- de reden\nconsole.log(1);\nconsole.log(2);\n';

  it('sees a directive that goes, changes or moves', () => {
    expect(diff(lint, 'console.log(1);\nconsole.log(2);\n')).toContain('gone [oxlint-disable-next-line no-console');
    expect(diff(lint, lint.replace('no-console', 'no-alert'))).toBeDefined();
    expect(diff(lint, 'console.log(1);\n// oxlint-disable-next-line no-console\nconsole.log(2);\n')).toBeDefined();
    expect(diff('// @ts-expect-error old type\na();', 'a();', 'src/a.ts')).toContain('@ts-expect-error');
    expect(diff('const a = /* @__PURE__ */ b();', 'const a = b();')).toBeDefined();
  });

  it('lets the reason behind a directive be reworded', () => {
    expect(diff(lint, lint.replace('de reden', 'the reason'))).toBeUndefined();
  });
});

describe('astcmp: renames', () => {
  const names = readNames('# the wizard\nstand state\nkortsteHerstel MIN_GAP_HOURS\n');

  it('accepts exactly the names on the list', () => {
    const old = 'const kortsteHerstel = 48;\nexport const f = (stand: number) => stand + kortsteHerstel;';
    const renamed = 'const MIN_GAP_HOURS = 48;\nexport const f = (state: number) => state + MIN_GAP_HOURS;';
    expect(diff(old, renamed, 'src/a.ts', { names })).toBeUndefined();
    expect(diff(old, renamed, 'src/a.ts')).toBeDefined();
    expect(diff(old, renamed.replace('state + ', 'other + '), 'src/a.ts', { names })).toBeDefined();
  });

  it('never accepts a changed string', () => {
    expect(diff("const stand = 'stand';", "const state = 'state';", 'src/a.ts', { names })).toBeDefined();
  });

  it('follows a shorthand that keeps its key, and names a key that was renamed', () => {
    const old = { path: 'src/a.ts', text: 'const { stand } = read();\nsave({ stand });' };
    const kept = { path: 'src/a.ts', text: 'const { stand: state } = read();\nsave({ stand: state });' };
    const taken = { path: 'src/a.ts', text: 'const { state } = read();\nsave({ state });' };
    expect(compare(old, kept, { names })).toEqual({ difference: undefined, keys: [] });
    expect(compare(old, taken, { names })).toEqual({ difference: undefined, keys: ['stand to state', 'stand to state'] });
  });

  it('refuses a line that is not a pair', () => {
    expect(() => readNames('stand')).toThrow('oldName newName');
  });
});

describe('astcmp: what looks the same but is not', () => {
  it('sees a line break that ends a statement', () => {
    expect(diff('function f() { if (c) return /* one */ g(); }', 'function f() { if (c) return /* one\n two */ g(); }', 'src/a.ts')).toBeDefined();
    expect(diff('function f() { return g() }', 'function f() { return\ng() }', 'src/a.ts')).toBeDefined();
    expect(diff('a\n++b', 'a++\nb', 'src/a.ts')).toBeDefined();
    expect(diff('const a = b\n(c)', 'const a = b; (c)', 'src/a.ts')).toBeDefined();
  });

  it('refuses a file that does not parse', () => {
    expect(diff('const = 1;', '// x\nconst = 1;', 'src/a.ts')).toContain('does not parse');
  });

  it('compares a path that did not move letter by letter', () => {
    expect(diff("const a = './b/../c';", "const a = './c';", 'src/a.ts')).toBeDefined();
  });

  it('compares the first line of a script', () => {
    expect(diff('#!/usr/bin/env node\nrun();\n', 'run();\n', 'scripts/a.mjs')).toBeDefined();
    expect(diff('#!/usr/bin/env node\nrun();\n', '#!/usr/bin/env bun\nrun();\n', 'scripts/a.mjs')).toBeDefined();
    expect(diff('#!/usr/bin/env node\n// x\nrun();\n', '#!/usr/bin/env node\nrun();\n', 'scripts/a.mjs')).toBeUndefined();
  });

  it('sees a directive that no longer reaches its line', () => {
    const lint = '// oxlint-disable-next-line no-console\nconsole.log(1);\n';
    expect(diff(lint, lint.replace('\n', '\n// Why this is here.\n'))).toBeDefined();
    expect(diff('a(); // oxlint-disable-line x\nb();', 'a();\n// oxlint-disable-line x\nb();')).toBeDefined();
    expect(diff('// @ts-expect-error old\na();', '// Reason: @ts-expect-error old\na();')).toBeDefined();
    expect(diff('/* v8 ignore next */\na();', 'a();')).toContain('v8 ignore next');
  });

  it('refuses a rename onto a name the file already uses', () => {
    const onto = (a, b, list) => diff(a, b, 'src/a.ts', { names: readNames(list) });
    expect(onto('const g = (a, oud) => a + oud;', 'const g = (a, a) => a + a;', 'oud a')).toContain('already');
    expect(onto('f(oud, ouder);', 'f(old, old);', 'oud old\nouder old')).toContain('already');
    expect(onto('f(p.oud + p.nieuw);', 'f(p.nieuw + p.nieuw);', 'oud nieuw')).toContain('already');
    expect(onto('const stand = p.state;', 'const state = p.state;', 'stand state')).toBeUndefined();
    expect(() => readNames('a b\na c')).toThrow('twice');
  });

  it('refuses to turn a component into an HTML element', () => {
    expect(diff('const a = <Oud />;', 'const a = <old />;', 'src/a.tsx', { names: readNames('Oud old') })).toBeDefined();
    expect(diff('const a = <Oud />;', 'const a = <Old />;', 'src/a.tsx', { names: readNames('Oud Old') })).toBeUndefined();
  });
});

describe('astcmp: CSS and YAML', () => {
  it('compares CSS strings and joined selectors literally', () => {
    const css = (a, b) => diff(a, b, 'src/a.css');
    expect(css('.a { content: "a  b"; }', '.a { content: "a b"; }')).toBeDefined();
    expect(css('.a { background: url(a  b); }', '.a { background: url(a b); }')).toBeDefined();
    expect(css('.a/* c */.b {}', '.a .b {}')).toBeDefined();
    expect(css('.a /* c */ .b {}', '.a.b {}')).toBeDefined();
    expect(css('.a /* c */ .b {}', '.a .b {}')).toBeUndefined();
    expect(css('.a {/* c */color: red;/* d */}', '.a {color: red;}')).toBeUndefined();
  });

  it('compares YAML blocks and strings over several lines literally', () => {
    const yaml = (a, b) => diff(a, b, 'a.yml');
    const block = 'a:\n  - run: |\n      echo 1\n\n      # text\n      cat <<X\n      # in\n      X\n    env: 1 # c\n';
    expect(yaml(block, block.replace(' # c', ''))).toBeUndefined();
    expect(yaml(block, block.replace('# text', '# other'))).toBeDefined();
    expect(yaml(block, block.replace('# in', '# out'))).toBeDefined();
    expect(yaml(block, block.replace('1\n\n', '1\n'))).toBeDefined();
    expect(yaml('a: "x\n  # y\n\n  z"\n', 'a: "x\n\n  z"\n')).toBeDefined();
    expect(yaml('a: "x\n\n  z"\n', 'a: "x\n  z"\n')).toBeDefined();
    for (const head of ['- |', '- - |', '? |', '---\n--- |', 'a: !!str >-', '"a: b": |2']) expect(yaml(`${head}\n      # x\n      y\n`, `${head}\n      y\n`)).toBeDefined();
    expect(yaml('a: |\n  x', 'a: |\n  x\n')).toBeDefined();
    expect(yaml('a: x\n\n  z\n', 'a: x\n  z\n')).toBeDefined();
    expect(yaml("a: it's # x\nb: 1\n", "a: it's\n\n# y\nb: 1\n")).toBeUndefined();
  });

  it('compares CSS without comments and spacing', () => {
    expect(diff('/* Oud */\n.a { color: red; }\n', '.a {\n  color: red;\n}\n', 'src/a.css')).toBeUndefined();
    expect(diff('.a { color: red; }', '.a { color: blue; }', 'src/a.css')).toBeDefined();
    expect(diff('.a { content: "/* x */"; }', '.a { content: ""; }', 'src/a.css')).toBeDefined();
  });

  it('compares YAML without comments but keeps the indent', () => {
    const yaml = '# Oud\non:\n  push: # hier\n    branches: ["a#b"]\n';
    expect(diff(yaml, 'on:\n  push:\n    branches: ["a#b"]\n', 'a.yml')).toBeUndefined();
    expect(diff(yaml, 'on:\n  push:\n  branches: ["a#b"]\n', 'a.yml')).toBeDefined();
    expect(diff(yaml, 'on:\n  push:\n    branches: ["a"]\n', 'a.yml')).toBeDefined();
  });
});

describe('astcmp: on a repository', () => {
  const root = mkdtempSync(join(tmpdir(), 'astcmp-'));
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...a], { cwd: root, encoding: 'utf8' });
  const commit = (files, branch) => {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    git('add', '-A');
    git('commit', '-qm', branch);
    git('branch', branch);
  };
  const result = (...args) => {
    const lines = [];
    const add = (l) => lines.push(l);
    return { code: run(root, args, { log: add, warn: add, error: add }), out: lines.join('\n') };
  };
  const long = 'export const one = 1;\nexport const two = 2;\nexport const three = 3;\n';
  git('init', '-q');
  commit({ 'src/rain.ts': `// Regen.\n${long}`, 'src/use.ts': "import { one } from './rain';\nexport const a = one;\n", 'scripts/x.mjs': '// Oud\nrun();\n', 'a.md': 'a' }, 'start');
  commit({ 'src/rain.ts': long, 'scripts/x.mjs': '// New\nrun();\n', 'a.md': 'b' }, 'comments');
  git('mv', 'src/rain.ts', 'src/wet.ts');
  commit({ 'src/use.ts': "import { one } from './wet';\nexport const a = one;\n" }, 'moved');
  commit({ 'src/use.ts': "import { two } from './wet';\nexport const a = two;\n" }, 'changed');
  commit({ 'src/new.ts': 'export {};\n', 'src/use.ts': "// x\nimport { two } from './wet';\nexport const a = two;\n" }, 'added');

  it('passes a commit with only comments, scripts included', () => {
    expect(result('start', 'comments')).toEqual({
      code: 0,
      out: expect.stringMatching(/^Comparing \w{10} with \w{10}\.\n2 files compared, 2 the same, 0 different, 0 not proven, 1 text file \(\.md\) left out\.$/),
    });
  });

  it('refuses to compare with HEAD while there is uncommitted work', () => {
    writeFileSync(join(root, 'src/loose.ts'), 'export {};\n');
    expect(result('start')).toMatchObject({ code: 1, out: expect.stringContaining('not committed') });
    expect(result('start', 'comments').code).toBe(0);
    rmSync(join(root, 'src/loose.ts'));
    expect(result('start').out).not.toContain('not committed');
  });

  it('follows a file to its new name', () => {
    expect(result('comments', 'moved')).toMatchObject({ code: 0, out: expect.stringContaining('2 the same') });
  });

  it('fails on a change and on a file without a counterpart', () => {
    expect(result('moved', 'changed')).toMatchObject({ code: 1, out: expect.stringContaining('DIFFERENT  src/use.ts') });
    expect(result('changed', 'added')).toMatchObject({ code: 1, out: expect.stringContaining('NOT PROVEN  src/new.ts: added') });
  });

  it('fails on a file it cannot compare, a new mode, and a test that stops being one', () => {
    commit({ 'index.html': '<title>a</title>\n', 'src/a.json': '{}\n', 'src/b.test.ts': long }, 'other');
    commit({ 'index.html': '<title>b</title>\n', 'src/a.json': '{"a":1}\n', 'src/use.ts': "// y\nimport { two } from './wet';\nexport const a = two;\n" }, 'data');
    expect(result('other', 'data')).toMatchObject({ code: 1, out: expect.stringMatching(/NOT PROVEN {2}index.html[\s\S]*NOT PROVEN {2}src\/a.json/) });
    git('update-index', '--chmod=+x', 'scripts/x.mjs');
    git('commit', '-qm', 'mode');
    expect(result('data', 'HEAD')).toMatchObject({ code: 1, out: expect.stringContaining('NOT PROVEN  scripts/x.mjs: its mode') });
    git('reset', '-q', '--hard', 'data');
    git('mv', 'src/b.test.ts', 'src/b.ts');
    git('commit', '-qm', 'test');
    expect(result('data', 'HEAD')).toMatchObject({ code: 1, out: expect.stringContaining('NOT PROVEN  src/b.ts: renamed') });
    git('reset', '-q', '--hard', 'data');
  });

  it('fails when it compared nothing or does not know the branch', () => {
    expect(result('start', 'start')).toMatchObject({ code: 1, out: expect.stringContaining('this proves nothing') });
    expect(result('nowhere')).toMatchObject({ code: 1, out: expect.stringContaining('No branch or commit "nowhere"') });
    expect(result().code).toBe(1);
  });
});
