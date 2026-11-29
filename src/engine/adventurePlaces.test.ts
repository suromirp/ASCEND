import { describe, expect, it } from 'vitest';
import { adventureKey, candidatePool, rankAdventurePlaces, reliefInGrid, reliefLabel, reliefTileOf, FLAT_BELOW_M, type AdventureCandidate } from './adventurePlaces';
import { tileCoord } from './tileHeights';

// Nagemaakte plekken, geen echte.
const c = (name: string, kind: AdventureCandidate['kind'], distanceM: number): AdventureCandidate => ({ name, kind, lat: 52 + distanceM / 1e6, lon: 5, distanceM });

describe('avontuurlijke plekken', () => {
  it('de pool: dichtstbij eerst, één per naam, zonder bewaarde namen, met een grens', () => {
    const pool = candidatePool([c('Hoge Kop', 'peak', 9000), c('Hoge kop', 'viewpoint', 9100), c('Het Veld', 'reserve', 3000), c('Thuisbos', 'reserve', 1000)], ['thuisbos'], 2);
    expect(pool.map((p) => p.name)).toEqual(['Het Veld', 'Hoge Kop']);
  });

  it('met reliëf staat de hoogste bovenaan en vlak onderaan, hoogstens drie', () => {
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

  it('zonder reliëf: bij hoogtemeters eerst top en kam, anders eerst het gebied', () => {
    const pool = [c('Gebied', 'reserve', 1000), c('Top', 'peak', 5000)];
    expect(rankAdventurePlaces(pool, new Map(), true)[0].name).toBe('Top');
    expect(rankAdventurePlaces(pool, new Map(), false)[0].name).toBe('Gebied');
    expect(reliefLabel(rankAdventurePlaces(pool, new Map(), true)[0])).toBeUndefined();
  });

  it('twee keer dezelfde invoer geeft twee keer hetzelfde', () => {
    const pool = [c('X', 'peak', 1000), c('Y', 'peak', 1000)];
    expect(rankAdventurePlaces(pool, new Map(), true)).toEqual(rankAdventurePlaces([...pool].reverse(), new Map(), true));
  });

  it('reliëf uit één tegel: hoogste min laagste binnen de straal, niets buiten de tegel', () => {
    const point = { lat: 52.1, lon: 5.3 };
    const key = reliefTileOf(point);
    const size = 64;
    // Een helling van west naar oost: 1 m per pixel.
    const heights = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) heights[y * size + x] = x;
    const relief = reliefInGrid({ size, heights }, key, point, 300)!;
    // De straal van 300 m beslaat een deel van de tegel: een kleine, positieve helling.
    expect(relief).toBeGreaterThan(0);
    expect(relief).toBeLessThan(size);
    // Een vlakke tegel is vlak.
    expect(reliefInGrid({ size, heights: new Float32Array(size * size).fill(7) }, key, point)).toBe(0);
    // Een punt in een andere tegel: niets te meten.
    const far = tileCoord(point.lat, point.lon, key.z);
    expect(far.x - key.x).toBeGreaterThanOrEqual(0);
    expect(reliefInGrid({ size, heights }, { ...key, x: key.x + 5 }, point, 300)).toBeUndefined();
    expect(FLAT_BELOW_M).toBe(30);
  });
});
