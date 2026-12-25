import { describe, expect, it } from 'vitest';

// An error that ends only in the console (`.catch((err) => console.error(...))`) is, for the user, a button that does
// nothing. Catch it and say so, for example with `showFailure`. Narrow on purpose: only a catch that does nothing but
// log.
const SOURCES = {
  ...import.meta.glob<string>('../../pages/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('../**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }),
};
const SILENT = /\.catch\(\s*\(?\s*\w*\s*\)?\s*=>\s*console\.error\(/;

describe('no error that ends up only in the console', () => {
  const files = Object.entries(SOURCES).filter(([path]) => !path.endsWith('.test.ts') && !path.endsWith('.test.tsx'));

  it('finds the files', () => {
    expect(files.length).toBeGreaterThan(100);
  });

  it('no .catch((err) => console.error(...)) without a visible notice', () => {
    expect(files.filter(([, src]) => SILENT.test(src)).map(([path]) => path)).toEqual([]);
  });

  it('recognizes the pattern', () => {
    expect(SILENT.test("x.catch((err) => console.error('Ruilen mislukt:', err));")).toBe(true);
    expect(SILENT.test("x.catch((err) => { console.error(err); showFailure('a', 'b'); });")).toBe(false);
  });
});
