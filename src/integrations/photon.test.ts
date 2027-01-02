import { describe, expect, it, vi } from 'vitest';
import { mapPhoton, photonKind, photonUrl, searchPhoton } from './photon';

const feature = (name: unknown, key: string, value: string, lon: unknown, lat: unknown, more: Record<string, unknown> = {}) => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [lon, lat] },
  properties: { name, osm_key: key, osm_value: value, ...more },
});
const body = (...features: unknown[]) => ({ type: 'FeatureCollection', features });

describe('photonUrl', () => {
  it('sends only the search word and a count, without language or place', () => {
    const url = new URL(photonUrl('  Verzonnen Kop '));
    expect(url.origin + url.pathname).toBe('https://photon.komoot.io/api/');
    expect([...url.searchParams.keys()].sort()).toEqual(['limit', 'q']);
    expect(url.searchParams.get('q')).toBe('Verzonnen Kop');
    expect(url.searchParams.get('limit')).toBe('8');
  });
});

describe('photonKind', () => {
  it('a peak, nature, a town, a street or a house; everything else does not belong here', () => {
    expect(photonKind('natural', 'peak')).toBe('peak');
    expect(photonKind('natural', 'hill')).toBe('peak');
    expect(photonKind('natural', 'heath')).toBe('nature');
    expect(photonKind('leisure', 'nature_reserve')).toBe('nature');
    expect(photonKind('boundary', 'national_park')).toBe('nature');
    expect(photonKind('place', 'village')).toBe('place');
    expect(photonKind('place', 'house')).toBe('address');
    expect(photonKind('shop', 'bakery')).toBeUndefined();
    expect(photonKind('highway', 'residential')).toBe('street');
    expect(photonKind(undefined, 'peak')).toBeUndefined();
  });
});

describe('mapPhoton', () => {
  it('a peak with name, kind, region and country; the place to five decimals', () => {
    const found = mapPhoton(body(feature('Verzonnen Kop', 'natural', 'peak', 9.5678912, 47.1234567, { state: 'Fantasieland-Noord', country: 'Fantasia' })));
    expect(found).toEqual([{ name: 'Verzonnen Kop', lat: 47.12346, lon: 9.56789, kind: 'peak', region: 'Fantasieland-Noord', country: 'Fantasia' }]);
  });
  it('the region is the state, otherwise the district, and never the name itself', () => {
    const [a, b] = mapPhoton(body(
      feature('Nepveen', 'leisure', 'nature_reserve', 5.5, 52.5, { county: 'Verzinstreek' }),
      feature('Fopdorp', 'place', 'village', 5.6, 52.6, { state: 'Fopdorp', country: 'Fantasia' }),
    ));
    expect(a.region).toBe('Verzinstreek');
    expect(a.country).toBeUndefined();
    expect(b.region).toBeUndefined();
  });
  it('rows without a name, without a place or of another kind drop out', () => {
    const found = mapPhoton(body(
      feature(undefined, 'natural', 'peak', 9.5, 47.1),
      feature('  ', 'natural', 'peak', 9.5, 47.1),
      feature('Bakker Nep', 'shop', 'bakery', 9.5, 47.1),
      feature('Geen plek', 'natural', 'peak', undefined, 47.1),
      feature('Naast de aarde', 'natural', 'peak', 9.5, 147.1),
      feature('Niet eindig', 'natural', 'peak', Number.NaN, 47.1),
      null,
      feature('Blijft', 'natural', 'peak', 9.5, 47.1),
    ));
    expect(found.map((f) => f.name)).toEqual(['Blijft']);
  });
  it('a house has no name of its own: street and number, with postcode and town; also when something else stands there', () => {
    const more = { street: 'Rue Inventée', housenumber: '16', postcode: '1000', city: 'Fopville', country: 'Fantasia' };
    const [house, office] = mapPhoton(body(feature(undefined, 'place', 'house', 4.36, 50.84, more), feature(undefined, 'building', 'office', 4.37, 50.84, { ...more, housenumber: '18' })));
    expect(house).toEqual({ name: 'Rue Inventée 16', lat: 50.84, lon: 4.36, kind: 'address', region: '1000 Fopville', country: 'Fantasia' });
    expect(office.name).toBe('Rue Inventée 18');
  });
  it('nothing found is an empty list; a strange answer throws', () => {
    expect(mapPhoton(body())).toEqual([]);
    expect(() => mapPhoton({})).toThrow();
    expect(() => mapPhoton(null)).toThrow();
  });
});

describe('searchPhoton', () => {
  it('asks the address of photonUrl with the signal and gives the hits', async () => {
    const stop = new AbortController();
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify(body(feature('Verzonnen Kop', 'natural', 'peak', 9.5, 47.1)))));
    const found = await searchPhoton('Verzonnen Kop', { signal: stop.signal, fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(found[0].name).toBe('Verzonnen Kop');
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(photonUrl('Verzonnen Kop'));
    expect(init.signal).toBe(stop.signal);
  });
  it('an error of the service throws', async () => {
    const fetchImpl = (async () => new Response('x', { status: 503 })) as unknown as typeof fetch;
    await expect(searchPhoton('Verzonnen Kop', { fetchImpl })).rejects.toThrow();
  });
});
