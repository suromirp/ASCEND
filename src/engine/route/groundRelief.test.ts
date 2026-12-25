import { describe, expect, it } from 'vitest';
import { loadGroundRelief } from '../../data/openPlaces/load';
import { groundReliefAt } from './groundRelief';

const file = await loadGroundRelief();

describe('groundReliefAt', () => {
  it('reads runs, single letters and dots', () => {
    const small = { west: 5, north: 52, dLon: 1, dLat: 1, rows: ['2.A3Gb', '6A'] };
    expect([4, 5, 6, 7, 8, 10, 11, 12].map((lon) => groundReliefAt(small, { lat: 52, lon }))).toEqual([undefined, undefined, undefined, 0, 30, 30, 135, undefined]);
    expect(groundReliefAt(small, { lat: 53, lon: 7 })).toBeUndefined();
    expect(groundReliefAt(small, { lat: 50, lon: 7 })).toBeUndefined();
  });

  it('every row has the same number of points', () => {
    for (const row of file.rows) expect([...row.matchAll(/(\d*)[A-Za-z.]/g)].reduce((n, [, count]) => n + Number(count || 1), 0)).toBe(532);
  });

  it('a flat forest is flat, a hill is a hill, and abroad nothing is known', () => {
    // Forest in Drenthe, where the tiles show 30 m; a hill in Zuid-Limburg; the Black Forest.
    expect(groundReliefAt(file, { lat: 52.91, lon: 6.47 })).toBeLessThan(15);
    expect(groundReliefAt(file, { lat: 50.845, lon: 5.88 })).toBeGreaterThan(80);
    expect(groundReliefAt(file, { lat: 47.87, lon: 8.0 })).toBeUndefined();
  });
});
