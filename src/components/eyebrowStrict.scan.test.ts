import { describe, expect, it } from 'vitest';

// Regel 2 (docs/beslissingen/2026-11-29-regel-2-kopjes-per-tab.md): een Eyebrow staat alleen boven een groep, nooit
// in een rij en nooit als label van één waarde; in een rij is het vaste woord gedempte gewone tekst. Een `.map(` die
// een Eyebrow tekent moet dus groepen tekenen: in zijn lichaam staat een lijst (een tweede `.map(`, `<ul>`, `<ol>`
// of een onderdeel dat op List eindigt). En een kopje is nooit amber (regel 4, `<Eyebrow warn>`).
const SOURCES = {
  ...import.meta.glob<string>('../pages/**/*.tsx', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('./**/*.tsx', { query: '?raw', import: 'default', eager: true }),
};

// Het lichaam van elke `.map(` tot zijn sluitende haakje.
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

describe('de Eyebrow streng (regel 2)', () => {
  const files = Object.entries(SOURCES).filter(([p]) => !/\.test\.tsx?$/.test(p));

  it('vindt de bestanden', () => {
    expect(files.some(([p]) => p.endsWith('stand/RunTrendsCard.tsx'))).toBe(true);
    expect(files.length).toBeGreaterThan(200);
  });

  it('geen Eyebrow per rij: een lijst die kopjes tekent, tekent groepen', () => {
    const rows = files.filter(([, src]) => mapBodies(src).some((b) => b.includes('<Eyebrow') && !GROUP.test(b))).map(([p]) => p);
    expect(rows).toEqual([]);
  });

  it('geen amber kopje', () => {
    expect(files.filter(([, src]) => /<Eyebrow\b[^>]*--color-warning/.test(src)).map(([p]) => p)).toEqual([]);
  });
});
