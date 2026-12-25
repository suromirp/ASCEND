import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { blocks } from './comments.mjs';
import { domainOf, findings, hasDutchPart, isDutch, judge, lowered, mostlyDutch, run } from './conventions.mjs';
import { LAYOUT, misplaced, placeMessage } from './layout.mjs';

const texts = (path, text) => blocks(path, text).map((b) => b.text);
const checks = (text, path = 'src/engine/week/a.ts') => findings(path, text).map((f) => f.check);

describe('comments are read by the parser', () => {
  it('leaves URLs, strings, templates, regular expressions and JSX text alone', () => {
    const code = "const a = 'http://x.nl // het is niet';\nconst b = `/* ${'//'} //`;\nconst c = /\\/\\/ het/g;\nconst d = <a href=\"https://x.nl\">// het is niet</a>;\n";
    expect(texts('src/a.tsx', code)).toEqual([]);
  });

  it('finds line, block and JSX comments and joins lines below each other', () => {
    const code = '// one\n// two\n\n// three\nconst a = <p>{/* four */}</p>; // five\n/** six\n * seven */\n';
    expect(texts('src/a.tsx', code)).toEqual(['// one\n// two', '// three', '/* four */', '// five', '/** six\n * seven */']);
  });

  it('reads CSS and YAML', () => {
    expect(texts('src/a.css', '/* one */\n.a { background: url(http://x.nl/*.png); content: "/* no */"; }\n/* two */')).toEqual(['/* one */', '/* two */']);
    expect(texts('a.yml', "# one\n# two\nname: 'a # b' # three\nurl: https://x.nl/#top\nrun: |\n  echo it's fine # four\n")).toEqual(['# one\n# two', '# three', '# four']);
  });
});

describe('the counts', () => {
  it('knows Dutch from English, also with Dutch app text in quotes', () => {
    expect(isDutch('// De rij staat niet op het scherm.')).toBe(true);
    expect(isDutch('// Alleen bij verschijnen.')).toBe(true);
    expect(isDutch('// The button "Alles verwijderen, dat kan niet terug" asks first.')).toBe(false);
    expect(isDutch("// Shown as 'Nog niet gedaan, dat komt'; it's the owner's own text.")).toBe(false);
    expect(isDutch('// See docs/decisions/2026-10-22-opening-does-not-wait-for-planning.md for the reason.')).toBe(false);
    expect(isDutch('// The setting `zonder-het` stays.')).toBe(false);
    expect(isDutch('// Kilometres per week.')).toBe(false);
    expect(isDutch('// Hoogstens zoveel sets per oefening per training.')).toBe(true);
    expect(isDutch('// Ma Benen A gemist, wo rustig.')).toBe(true);
  });

  it('counts a head over five lines, blank lines and marks left out', () => {
    const head = (n) => `${Array.from({ length: n }, (_, i) => `// Line ${i}`).join('\n')}\n//\nimport a from 'a';\n`;
    expect(checks(head(5))).toEqual([]);
    expect(checks(head(6))).toEqual(['longHeads']);
    expect(checks(`/*\n${'  word\n'.repeat(6)}*/\n.a {}\n`, 'src/a.css')).toEqual(['longHeads']);
    expect(checks(`import a from 'a';\n${head(6).replace(/import.*/, '')}`)).toEqual([]);
  });

  it('counts backlog numbers, dates, dashes, banners and links to research', () => {
    expect(checks('// Asked for in I-173.')).toEqual(['backlogNumbers']);
    expect(checks('// Since 11 November this is 20.')).toEqual(['dates']);
    expect(checks('// Changed on 2026-11-11.')).toEqual(['dates']);
    expect(checks('// Why: 2026-10-22-open-anyway.md. Moved on May 2.')).toEqual(['dates']);
    expect(checks('// Why: 2026-10-22-open-anyway.md. A date such as "2026-10-05".')).toEqual([]);
    expect(checks('// A \u2013 b')).toEqual(['dashes']);
    expect(checks('// ---- topic ------\n// - a list\n// a -- b')).toEqual(['banners']);
    expect(checks('// See docs/research/Slaap.md\n// and docs/vision/Thuis.md')).toEqual(['researchLinks', 'researchLinks']);
    expect(checks('// See ascend-admin/background/research/Slaap.md')).toEqual(['researchLinks']);
  });

  it('counts Dutch names of files and top-level names, not values, locals or topic guides', () => {
    expect(checks("export const laatsteStand = 'x';\nexport const a = () => { const dag = 1; return dag; };")).toEqual(['dutchNames']);
    expect(checks('export {};', 'src/components/week/uitleg/A.tsx')).toEqual(['dutchNames']);
    expect(checks('export {};', 'src/data/knowledge/voeten-blaren.ts')).toEqual([]);
    expect(hasDutchPart('START_STAND_INS')).toBe(false);
    expect(hasDutchPart('KrachtblokSheet')).toBe(true);
    expect(hasDutchPart('standardRest')).toBe(false);
    expect(hasDutchPart('golfWatch')).toBe(false);
  });

  it('counts ! in the source, not in tests', () => {
    expect(checks('export const a = (b?: string) => b!.length !== 1;')).toEqual(['nonNull']);
    expect(checks('export const a = (b?: string) => b!.length;', 'src/engine/week/a.test.ts')).toEqual([]);
  });

  it('counts app text outside the catalogs, not code, classes, types or an id', () => {
    expect(checks("export const title = 'Rust';\nconst a = { note: `Nog ${n} dagen te gaan` };\n")).toEqual(['looseText', 'looseText']);
    expect(checks('const a = <p className="text-xs font-semibold">Vandaag</p>;', 'src/components/week/A.tsx')).toEqual(['looseText']);
    expect(checks("import a from 'een naam van een pad';\ntype A = 'niet nu';\nconst id = 'tpl_easy_run';\nif (a === 'zware regen') console.warn('Dit is niet goed');\nconst css = 'flex min-h-[44px] items-center';")).toEqual([]);
    expect(checks("export const nl = { a: 'Dit is een tekst' };", 'src/text/week/nl.ts')).toEqual([]);
  });

  it('gives every file its domain', () => {
    expect(['src/engine/week/a.ts', 'src/storage/week/a.test.ts', 'src/integrations/x.ts', 'src/pages/settings/A.tsx', 'src/App.tsx', 'src/index.css', 'vite.config.ts', 'scripts/a/b.mjs', 'public/sw.js', '.github/workflows/ci.yml', 'docs/a.md'].map(domainOf)).toEqual([
      'week', 'week', 'integrations', 'pages', 'app', 'app', 'app', 'scripts', 'scripts', 'workflows', undefined,
    ]);
  });
});

describe('the ceilings', () => {
  const none = Object.fromEntries(Object.keys(lowered({}, {}, new Set())).map((k) => [k, 0]));

  it('fails above the ceiling, below it, and when it was raised', () => {
    expect(judge('week', { ...none, dates: 3 }, { dates: 3 }, { dates: 3 })).toEqual([]);
    expect(judge('week', { ...none, dates: 4 }, { dates: 3 }, undefined)[0]).toMatch(/^TOO MANY/);
    expect(judge('week', { ...none, dates: 2 }, { dates: 3 }, undefined)[0]).toContain('lower the ceiling to 2');
    expect(judge('week', { ...none, dates: 4 }, { dates: 4 }, { dates: 3 })[0]).toMatch(/^RAISED/);
    expect(judge('week', { ...none, dates: 1 }, { dates: 1 }, {})[0]).toMatch(/^RAISED/);
  });

  it('does not compare a check that main does not have yet', () => {
    expect(judge('week', { ...none, dates: 1 }, { dates: 1 }, {}, new Set(['dates']))).toEqual([]);
  });

  it('only writes a lower number, or one that was never set', () => {
    expect(lowered({ ...none, dates: 9, dashes: 1 }, { dates: 3, dashes: 4 }, new Set(Object.keys(none)))).toMatchObject({ dates: 3, dashes: 1 });
    expect(lowered({ ...none, dates: 9 }, {}, new Set())).toMatchObject({ dates: 9 });
  });

  describe('on a repository', () => {
    const root = mkdtempSync(join(tmpdir(), 'conventions-'));
    afterAll(() => rmSync(root, { recursive: true, force: true }));
    const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...a], { cwd: root });
    const write = (path, text) => {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    };
    const result = (...args) => {
      const lines = [];
      const add = (l) => lines.push(l);
      return { code: run(root, args, { log: add, warn: add, error: add }), out: lines.join('\n') };
    };
    const ceiling = 'scripts/structure/ceilings/week.json';

    it('goes from the first count to zero, and never back up', () => {
      git('init', '-q');
      write('src/engine/week/a.ts', '// Dit is niet goed.\nexport {};\n// En dit ook niet.\n');
      git('add', '-A');
      git('commit', '-qm', 'a');
      git('update-ref', 'refs/remotes/origin/main', 'HEAD');
      expect(result().out).toContain('No ceilings on origin/main yet');
      expect(result().code).toBe(1);
      expect(result('--write').code).toBe(0);
      git('add', '-A');
      git('commit', '-qm', 'b');
      git('update-ref', 'refs/remotes/origin/main', 'HEAD');
      expect(result('week').code).toBe(0);

      write('src/engine/week/b.ts', '// Dit is er nog niet.\n');
      expect(result('--write')).toMatchObject({ code: 1, out: expect.stringContaining('TOO MANY') });
      write(ceiling, readFileSync(join(root, ceiling), 'utf8').replace('"dutchComments": 2', '"dutchComments": 3'));
      expect(result()).toMatchObject({ code: 1, out: expect.stringContaining('RAISED') });
      expect(result('--low-is-warning').code).toBe(1);
      write(ceiling, '{');
      expect(() => result()).toThrow(`${ceiling} is not valid JSON`);
      writeFileSync(join(root, ceiling), '{"dates":"many"}');
      expect(() => result()).toThrow('"dates" is not a whole number');
      git('checkout', '-q', '--', '.');
      rmSync(join(root, 'src/engine/week/b.ts'));

      write('src/engine/week/a.ts', '// This is fine.\nexport {};\n');
      expect(result()).toMatchObject({ code: 1, out: expect.stringContaining('lower the ceiling to 0') });
      expect(result('--low-is-warning')).toMatchObject({ code: 0, out: expect.stringContaining('WARNING  TOO LOW') });
      expect(result('--write').code).toBe(0);
      expect(existsSync(join(root, ceiling))).toBe(false);
      expect(result('nowhere')).toMatchObject({ code: 1, out: expect.stringContaining('Unknown domain') });
    });
  });
});

describe('what has a place in the public repository', () => {
  const root = join(import.meta.dirname, '..', '..');
  const present = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 }).split('\0').filter(Boolean);

  it('passes the present tree', () => {
    expect(present.length).toBeGreaterThan(100);
    expect(misplaced(present)).toEqual([]);
  });

  it('refuses an unknown docs folder, a handover in the coordinator folder and an unknown root file', () => {
    expect(misplaced(['docs/plans/a.md', 'docs/plans/b.md', '.claude/coordinator/handover.md', 'notes.md'])).toEqual([
      '.claude/coordinator/handover.md',
      'docs/plans',
      'notes.md',
    ]);
  });

  it('refuses a decision or the backlog that comes back', () => {
    expect(misplaced(['docs/decisions/2026-01-01-a.md', 'docs/backlog.md', 'docs/backlog-archive.md'])).toEqual(['docs/backlog-archive.md', 'docs/backlog.md', 'docs/decisions']);
  });

  it('says where the refused entry belongs', () => {
    expect(placeMessage('notes.md')).toContain('suromirp/ascend-admin');
    expect(placeMessage('notes.md')).toContain('scripts/structure/layout.mjs');
  });

  it('gives every listed entry a reason', () => {
    const reasons = Object.values(LAYOUT).flatMap((folder) => Object.values(folder));
    for (const why of reasons) expect(why.length).toBeGreaterThan(5);
  });
});

describe('documents in Dutch', () => {
  it('names a document with mostly Dutch lines and leaves an English one with quoted app text', () => {
    expect(mostlyDutch('# De sleutel\n\nDoe dit op je eigen computer, niet op een laptop van je werk.\nDaarna staat het bestand in de map.\n')).toBe(true);
    expect(mostlyDutch('# The key\n\nThe button "Niet nu, dat komt nog" closes the sheet.\nRun this on your own computer.\n')).toBe(false);
  });
});
