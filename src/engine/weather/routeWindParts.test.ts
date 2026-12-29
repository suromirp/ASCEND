import { describe, expect, it } from 'vitest';
import type { RoutePoint } from '../../models/route';
import { WIND_MIN_KMH } from '../route/routeWind';
import { WIND_SKETCH, routeWindView, windParts, windPerKm } from './routeWindParts';

// A made-up place. One degree of latitude is about 111.2 km, so 0.009 is about one kilometre.
const KM = 0.009;
const north = (km: number, from = 0): RoutePoint[] => Array.from({ length: km * 10 + 1 }, (_, i) => ({ lat: 50 + from * KM + (i * KM) / 10, lon: 4 }));
// Three kilometres north and the same way back.
const outAndBack = [...north(3), ...north(3).reverse().slice(1)];

describe('windPerKm', () => {
  it('calls a kilometre against the wind when you run toward where it comes from', () => {
    expect(windPerKm(north(3), 0)).toEqual(['against', 'against', 'against']);
    expect(windPerKm(north(3), 180)).toEqual(['with', 'with', 'with']);
    expect(windPerKm(north(3), 90)).toEqual(['across', 'across', 'across']);
  });

  it('turns with the route: out against, back with', () => {
    expect(windPerKm(outAndBack, 0)).toEqual(['against', 'against', 'against', 'with', 'with', 'with']);
  });

  it('holds the limit: a slant of 75 degrees is crosswind, 70 degrees is not', () => {
    expect(windPerKm(north(2), 75)).toEqual(['across', 'across']);
    expect(windPerKm(north(2), 70)).toEqual(['against', 'against']);
    expect(windPerKm(north(2), 250)).toEqual(['with', 'with']);
  });

  it('counts a last piece from 300 metres as a kilometre and adds a shorter one to the last', () => {
    const points = (m: number) => Array.from({ length: m / 100 + 1 }, (_, i) => ({ lat: 50 + (i * KM) / 10, lon: 4 }));
    expect(windPerKm(points(2200), 0)).toHaveLength(2);
    expect(windPerKm(points(2400), 0)).toHaveLength(3);
    expect(windPerKm(points(400), 0)).toHaveLength(1);
  });

  it('is empty without a line or without a direction', () => {
    expect(windPerKm([], 0)).toEqual([]);
    expect(windPerKm([{ lat: 50, lon: 4 }], 0)).toEqual([]);
    expect(windPerKm([{ lat: 50, lon: 4 }, { lat: 50, lon: 4 }], 0)).toEqual([]);
    expect(windPerKm(north(2), Number.NaN)).toEqual([]);
  });
});

describe('windParts', () => {
  it('joins neighbours of one kind and leaves crosswind out', () => {
    expect(windParts(['against', 'against', 'across', 'with', 'with', 'with', 'against'])).toEqual([
      { kind: 'against', fromKm: 1, toKm: 2 },
      { kind: 'with', fromKm: 4, toKm: 6 },
      { kind: 'against', fromKm: 7, toKm: 7 },
    ]);
    expect(windParts(['across', 'across'])).toEqual([]);
  });
});

describe('routeWindView', () => {
  const size = [WIND_SKETCH.width, WIND_SKETCH.height] as const;
  it('gives the parts and a sketch that fits its box, with the pieces into the wind apart', () => {
    const v = routeWindView(outAndBack, { fromDeg: 0, kmh: 22.4 }, ...size)!;
    expect(v.kmh).toBe(22);
    expect(v.parts).toEqual([{ kind: 'against', fromKm: 1, toKm: 3 }, { kind: 'with', fromKm: 4, toKm: 6 }]);
    expect(v.sketch.against).toHaveLength(1);
    const numbers = v.sketch.line.match(/-?\d+(\.\d+)?/g)!.map(Number);
    for (let i = 0; i < numbers.length; i += 2) {
      expect(numbers[i]).toBeGreaterThanOrEqual(0);
      expect(numbers[i]).toBeLessThanOrEqual(WIND_SKETCH.width);
      expect(numbers[i + 1]).toBeGreaterThanOrEqual(0);
      expect(numbers[i + 1]).toBeLessThanOrEqual(WIND_SKETCH.height);
    }
    // North is up: the start of a route to the north is at the bottom.
    expect(v.sketch.start.y).toBeGreaterThan(WIND_SKETCH.height / 2);
  });

  it('draws the piece into the wind on a thinned route, where a straight kilometre has no point of its own', () => {
    // Six kilometres north and back as three points, the way a kept route is stored.
    const thin = [{ lat: 50, lon: 4 }, { lat: 50 + 6 * KM, lon: 4 }, { lat: 50, lon: 4 }];
    const v = routeWindView(thin, { fromDeg: 0, kmh: 20 }, ...size)!;
    expect(v.parts).toEqual([{ kind: 'against', fromKm: 1, toKm: 6 }, { kind: 'with', fromKm: 7, toKm: 12 }]);
    expect(v.sketch.against).toHaveLength(1);
    const [x0, y0, x1, y1] = v.sketch.against[0].match(/-?\d+(\.\d+)?/g)!.map(Number);
    expect(x1).toBeCloseTo(x0);
    // From the start at the bottom to the turn at the top.
    expect(y0 - y1).toBeGreaterThan(WIND_SKETCH.height / 2);
    // A loop of four sides where only the second kilometre of a long side runs into the wind still gets its piece.
    const side = [{ lat: 50, lon: 4 }, { lat: 50, lon: 4 + 2 * KM * 1.5557 }, { lat: 50 + 2 * KM, lon: 4 + 2 * KM * 1.5557 }, { lat: 50 + 2 * KM, lon: 4 }, { lat: 50, lon: 4 }];
    const loop = routeWindView(side, { fromDeg: 0, kmh: 20 }, ...size)!;
    expect(loop.sketch.against).toHaveLength(loop.parts.filter((p) => p.kind === 'against').length);
  });

  it('is nothing under the wind that matters, without wind, or when every kilometre is crosswind', () => {
    expect(routeWindView(outAndBack, { fromDeg: 0, kmh: WIND_MIN_KMH - 1 }, ...size)).toBeUndefined();
    expect(routeWindView(outAndBack, undefined, ...size)).toBeUndefined();
    expect(routeWindView(outAndBack, { fromDeg: 90, kmh: 30 }, ...size)).toBeUndefined();
    expect(routeWindView([], { fromDeg: 0, kmh: 30 }, ...size)).toBeUndefined();
  });

  it('skips points without a position', () => {
    const dirty = [...north(2), { lat: Number.NaN, lon: 4 }];
    expect(routeWindView(dirty, { fromDeg: 0, kmh: 30 }, ...size)?.parts).toEqual([{ kind: 'against', fromKm: 1, toKm: 2 }]);
  });
});
