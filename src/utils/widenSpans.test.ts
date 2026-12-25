import { describe, expect, it } from 'vitest';
import { widenSpans } from './widenSpans';

describe('widenSpans (tap target of the year overview)', () => {
  it('makes a narrow box 44 wide at the cost of its neighbours, and the neighbours keep at least 44', () => {
    const out = widenSpans([[8, 120], [120, 158], [158, 282]], 44, 0, 296);
    for (const [a, b] of out) expect(b - a).toBeGreaterThanOrEqual(44);
    expect(out[1][1] - out[1][0]).toBe(44);
    expect(out[0][0]).toBe(0);
    expect(out[2][1]).toBe(296);
    // The spans stay joined.
    expect(out[0][1]).toBe(out[1][0]);
    expect(out[1][1]).toBe(out[2][0]);
  });

  it('a narrow box at the edge takes everything from the one neighbour', () => {
    const out = widenSpans([[8, 30], [30, 282]], 44, 0, 296);
    expect(out[0]).toEqual([0, 44]);
    expect(out[1]).toEqual([44, 296]);
  });

  it('leaves wide boxes as they are, except for the outer boundaries', () => {
    expect(widenSpans([[8, 150], [150, 282]], 44, 0, 296)).toEqual([[0, 150], [150, 296]]);
  });

  it('two narrow boxes beside each other both become 44 wide', () => {
    const out = widenSpans([[8, 28], [28, 48], [48, 282]], 44, 0, 296);
    for (const [a, b] of out) expect(b - a).toBeGreaterThanOrEqual(44);
    expect(out[2][1]).toBe(296);
  });

  it('three narrow boxes in the middle', () => {
    const out = widenSpans([[8, 120], [120, 140], [140, 160], [160, 180], [180, 282]], 44, 0, 296);
    for (const [a, b] of out) expect(b - a).toBeGreaterThanOrEqual(44);
    for (let i = 1; i < out.length; i++) expect(out[i][0]).toBe(out[i - 1][1]);
  });

  it('more boxes than fit: all equally wide', () => {
    const spans = Array.from({ length: 8 }, (_, i): [number, number] => [i * 37, (i + 1) * 37]);
    const out = widenSpans(spans, 44, 0, 296);
    for (const [a, b] of out) expect(b - a).toBeCloseTo(37);
  });
});

