import { describe, expect, it } from 'vitest';
import { loadOpenHills, loadOpenPlaces, type OpenHillRow } from '../../data/openPlaces/load';
import { hillAt } from './hills';
import { metersBetween } from './routeGeometry';

const row = (lat: number, lon: number, feet: [number, number][]): OpenHillRow => [lat * 1e5, lon * 1e5, feet.map(([a, b]) => [a * 1e5, b * 1e5, 500, 30])];
const near = row(52.3, 6.9, [[52.304, 6.9], [52.3, 6.907]]);
const far = row(52.31, 6.9, [[52.312, 6.9]]);

describe('the hill at the start', () => {
  it('takes the nearest foot, which comes first, and nothing further than a kilometre', () => {
    const spot = hillAt([far, near], { lat: 52.3, lon: 6.9075 })!;
    expect(spot.feet.map((f) => f.lon)).toEqual([6.907, 6.9]);
    expect(hillAt([far, near], { lat: 52.3129, lon: 6.9 })!.feet).toHaveLength(1);
    expect(hillAt([far, near], { lat: 52.33, lon: 6.9 })).toBeUndefined();
  });
});

describe('the list of hills', () => {
  it('knows nearly every climb of Trainingsplekken, with a real climb on every way up', async () => {
    const [{ hills }, { places }] = [await loadOpenHills(), await loadOpenPlaces()];
    const climbs = places.filter((p) => p[0] === 0);
    expect(hills.length).toBeGreaterThan(climbs.length * 0.95);
    for (const [lat, lon, feet] of hills) {
      expect(lat > 5_070_000 && lat < 5_360_000 && lon > 330_000 && lon < 725_000).toBe(true);
      expect(feet.length >= 1 && feet.length <= 3).toBe(true);
      for (const [a, b, lengthM, gainM] of feet) {
        expect(gainM).toBeGreaterThanOrEqual(10);
        expect(lengthM).toBeLessThanOrEqual(1000);
        // A path is never shorter than the straight line, give or take the rounding.
        expect(metersBetween({ lat: a / 1e5, lon: b / 1e5 }, { lat: lat / 1e5, lon: lon / 1e5 })).toBeLessThan(lengthM + 5);
      }
    }
  });
});
