import { describe, expect, it } from 'vitest';

// An Eyebrow is only above a group, never in a row and never as the label of one value. So a `.map(` that draws an
// Eyebrow has to draw groups: its body holds a list (a second `.map(`, `<ul>`, `<ol>` or a component whose name ends
// in List).
const SOURCES = {
  ...import.meta.glob<string>('../../pages/**/*.tsx', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('../**/*.tsx', { query: '?raw', import: 'default', eager: true }),
};

// The body of every `.map(` up to its closing bracket.
function mapBodies(src: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/\.map\(/g)) {
    let i = m.index! + 5;
    let depth = 1;
    while (i < src.length && depth > 0) {
      if (src[i] === '(') depth++;
      else if (src[i] === ')') depth--;
      i++;
    }
    out.push(src.slice(m.index! + 5, i));
  }
  return out;
}
const GROUP = /\.map\(|<ul\b|<ol\b|List\b/;

describe('the Eyebrow strict (rule 2)', () => {
  const files = Object.entries(SOURCES).filter(([p]) => !/\.test\.tsx?$/.test(p));

  it('finds the files', () => {
    expect(files.some(([p]) => p.endsWith('standing/RunTrendsCard.tsx'))).toBe(true);
    expect(files.length).toBeGreaterThan(200);
  });

  it('no Eyebrow per row: a list that draws headings, draws groups', () => {
    const rows = files.filter(([, src]) => mapBodies(src).some((b) => b.includes('<Eyebrow') && !GROUP.test(b))).map(([p]) => p);
    expect(rows).toEqual([]);
  });

  it('no amber heading', () => {
    expect(files.filter(([, src]) => /<Eyebrow\b[^>]*--color-warning/.test(src)).map(([p]) => p)).toEqual([]);
  });
});
