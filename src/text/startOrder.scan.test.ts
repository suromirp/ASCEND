import { describe, expect, it } from 'vitest';
import { DEFAULT_LANGUAGE, LANGUAGES } from './language';

const SOURCES = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.ts', '!../test/**'], { query: '?raw', import: 'default', eager: true });
const files = new Map(Object.entries(SOURCES).map(([p, text]) => [p.startsWith('./') ? `text/${p.slice(2)}` : p.replace('../', ''), text]));

const resolve = (from: string, spec: string) => {
  const parts = from.split('/').slice(0, -1);
  for (const s of spec.split('/')) {
    if (s === '..') parts.pop();
    else if (s !== '.') parts.push(s);
  }
  const base = parts.join('/');
  return [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find((f) => files.has(f));
};

function reached(entry: string): Set<string> {
  const seen = new Set<string>();
  const walk = (file: string | undefined) => {
    if (!file || seen.has(file)) return;
    seen.add(file);
    for (const m of (files.get(file) ?? '').matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from\s*'(\.[^']+)'/gm)) walk(resolve(file, m[1]));
  };
  walk(entry);
  return seen;
}

describe('what loads before the language is known', () => {
  it('is only the start itself, never a text of the app', () => {
    expect([...reached('main.tsx')].sort()).toEqual(['main.tsx', 'text/language.ts', 'text/languageCopy.ts', 'text/loadTexts.ts', 'text/startApp.ts']);
  });

  it('is found by this test: the app itself reaches the Dutch catalogs, and never those of another language', () => {
    const app = reached('start.tsx');
    expect(app.has('text/core/nl.ts')).toBe(true);
    expect([...app].filter((f) => /^text\/(all\.[^/]+|[^/]+\/(?!nl|index)[^/]+)\.ts$/.test(f))).toEqual([]);
  });

  it('the texts of another language are imported by nobody: only the globs of the collectors and loadTexts reach them', () => {
    const codes = LANGUAGES.filter((code) => code !== DEFAULT_LANGUAGE).join('|');
    const direct = [...files].filter(([, text]) => new RegExp(`from '[^']*\\/(?:${codes}|all\\.[a-z-]+)'`).test(text)).map(([f]) => f);
    expect(direct).toEqual([]);
    expect(files.get('text/loadTexts.ts')).toContain("import.meta.glob<Texts>('./all.*.ts'");
  });
});
