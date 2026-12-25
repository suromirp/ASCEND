import { describe, expect, it } from 'vitest';
import { adventureKey, candidatePool, rankAdventurePlaces, reliefInGrid, reliefLabel, reliefTileOf, FLAT_BELOW_M, type AdventureCandidate } from './adventurePlaces';
import { tileCoord } from './tileHeights';

// Made-up places.
const c = (name: string, kind: AdventureCandidate['kind'], distanceM: number): AdventureCandidate => ({ name, kind, lat: 52 + distanceM / 1e6, lon: 5, distanceM });

describe('adventurous places', () => {
  it('the pool: nearest first, one per name, without saved names, with a limit', () => {
    const pool = candidatePool([c('Hoge Kop', 'peak', 9000), c('Hoge kop', 'viewpoint', 9100), c('Het Veld', 'reserve', 3000), c('Thuisbos', 'reserve', 1000)], ['thuisbos'], 2);
    expect(pool.map((p) => p.name)).toEqual(['Het Veld', 'Hoge Kop']);
  });

  it('with relief the highest is at the top and flat at the bottom, at most three', () => {
    const pool = [c('A', 'reserve', 1000), c('B', 'peak', 2000), c('C', 'reserve', 3000), c('D', 'ridge', 4000)];
    const reliefs = new Map([[adventureKey(pool[0]), 12], [adventureKey(pool[1]), 84], [adventureKey(pool[2]), 140]]);
    const ranked = rankAdventurePlaces(pool, reliefs, true);
    expect(ranked.map((p) => p.name)).toEqual(['C', 'B', 'D']);
    expect(ranked[0].reliefM).toBe(140);
    expect(reliefLabel(ranked[1])).toBe('ca. 80 m');
    const flat = rankAdventurePlaces(pool.slice(0, 1), reliefs, true)[0];
    expect(flat.flat).toBe(true);
    expect(reliefLabel(flat)).toBe('vlak');
  });

  it('without relief: with elevation gain summit and ridge first, otherwise the area first', () => {
    const pool = [c('Gebied', 'reserve', 1000), c('Top', 'peak', 5000)];
    expect(rankAdventurePlaces(pool, new Map(), true)[0].name).toBe('Top');
    expect(rankAdventurePlaces(pool, new Map(), false)[0].name).toBe('Gebied');
    expect(reliefLabel(rankAdventurePlaces(pool, new Map(), true)[0])).toBeUndefined();
  });

  it('twice the same input gives the same twice', () => {
    const pool = [c('X', 'peak', 1000), c('Y', 'peak', 1000)];
    expect(rankAdventurePlaces(pool, new Map(), true)).toEqual(rankAdventurePlaces([...pool].reverse(), new Map(), true));
  });

  it('relief from one tile: highest minus lowest within the radius, nothing outside the tile', () => {
    const point = { lat: 52.1, lon: 5.3 };
    const key = reliefTileOf(point);
    const size = 64;
    // A slope from west to east: 1 m per pixel.
    const heights = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) heights[y * size + x] = x;
    const relief = reliefInGrid({ size, heights }, key, point, 300)!;
    // The 300 m radius covers part of the tile: a small, positive slope.
    expect(relief).toBeGreaterThan(0);
    expect(relief).toBeLessThan(size);
    // A flat tile is flat.
    expect(reliefInGrid({ size, heights: new Float32Array(size * size).fill(7) }, key, point)).toBe(0);
    // A point in another tile: nothing to measure.
    const far = tileCoord(point.lat, point.lon, key.z);
    expect(far.x - key.x).toBeGreaterThanOrEqual(0);
    expect(reliefInGrid({ size, heights }, { ...key, x: key.x + 5 }, point, 300)).toBeUndefined();
    expect(FLAT_BELOW_M).toBe(30);
  });
});
