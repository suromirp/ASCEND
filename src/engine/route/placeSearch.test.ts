// "Andere plek": the pure rules. All names and points are made up.
import { describe, expect, it } from 'vitest';
import { PLACE_NONE_LINE, PLACE_OFFLINE_LINE, PLACE_SHORT_LINE, PLACE_TIMEOUT_LINE, SAME_PLACE_M, clipName, distanceText, nextPlaceName, placeAddress, rankFound, pointToSave, placeLabel, placeQuery, placeSearchLine, placeToSave, placeWhere, savedAt, searchTerm, PLACE_PRIVACY_LINE, SAME_FOUND_M, type FoundPlace } from './placeSearch';
import { savePlace, readPlaceStore, type PlacesMeta } from '../../storage/route/places';
import { metersBetween } from './routeGeometry';
import type { Place } from '../../models/place';

const found = (name: string, lat: number, lon: number, region?: string, country = 'Nederland'): FoundPlace => ({ name, lat, lon, region, country });
const saved = (id: string, name: string, lat: number, lon: number, home = false): Place => ({ id, name, lat, lon, source: 'search', createdAt: '2026-11-01', ...(home ? { home: true as const } : {}) });

describe('placeQuery and the line', () => {
  it('empty and one letter do not search', () => {
    expect(placeQuery('')).toBe('empty');
    expect(placeQuery('   ')).toBe('empty');
    expect(placeQuery('H')).toBe('short');
    expect(placeQuery(' H ')).toBe('short');
    expect(placeQuery('He')).toBe('ok');
  });
  it('every state has a visible outcome, except nothing typed and matches', () => {
    expect(placeSearchLine({ kind: 'idle' })).toBe('');
    expect(placeSearchLine({ kind: 'short' })).toBe(PLACE_SHORT_LINE);
    expect(placeSearchLine({ kind: 'busy', query: 'Heuveltop' })).toBe('Zoeken naar Heuveltop');
    expect(placeSearchLine({ kind: 'none', query: 'Xyz' })).toBe(PLACE_NONE_LINE);
    expect(placeSearchLine({ kind: 'offline' })).toBe(PLACE_OFFLINE_LINE);
    expect(placeSearchLine({ kind: 'timeout' })).toBe(PLACE_TIMEOUT_LINE);
    expect(placeSearchLine({ kind: 'error', message: 'Storing.' })).toBe('Storing.');
    expect(placeSearchLine({ kind: 'results', query: 'He', results: [] })).toBe('');
  });
  it('no em dashes in the lines', () => {
    for (const l of [PLACE_SHORT_LINE, PLACE_NONE_LINE, PLACE_OFFLINE_LINE, PLACE_TIMEOUT_LINE]) expect(l).not.toMatch(/[–—]/);
  });
  it('region and country under the name, whatever there is', () => {
    expect(placeWhere(found('Heuvelrug', 52, 5, 'Gelderland'))).toBe('Gelderland, Nederland');
    expect(placeWhere({ country: 'België' })).toBe('België');
    expect(placeWhere({})).toBe('');
  });
});

describe('saving without duplicates', () => {
  const ridge = found('Heuvelrug', 52.0, 5.5, 'Gelderland');
  it('a new match becomes a new place with origin search', () => {
    const next = placeToSave(ridge, [], '2026-11-12', 'place_a');
    expect(next).toEqual({ kind: 'new', place: { id: 'place_a', name: 'Heuvelrug', lat: 52, lon: 5.5, source: 'search', createdAt: '2026-11-12' } });
  });
  it('saving the same place twice gives back the saved place', () => {
    const first = placeToSave(ridge, [], '2026-11-12', 'place_a');
    const second = placeToSave(ridge, [first.place], '2026-11-12', 'place_b');
    expect(second).toEqual({ kind: 'same', place: first.place });
  });
  it('within 100 m is the same place, Thuis too; further away is not', () => {
    const home = saved('place_home', 'Thuis', 52.0, 5.5005, true);
    expect(metersBetween(ridge, home)).toBeLessThan(SAME_PLACE_M);
    expect(savedAt(ridge, [home])?.id).toBe('place_home');
    expect(savedAt(found('Heuvelrug', 52.01, 5.5), [home])).toBeUndefined();
  });
  it('a saved place with the same name somewhere else: the region is added, after that a number', () => {
    const other = saved('place_x', 'Heuvelrug', 52.3, 5.9);
    const far = found('Heuvelrug', 52.0, 5.5, 'Gelderland');
    expect(placeLabel(far, [other])).toBe('Heuvelrug, Gelderland');
    expect(placeLabel(far, [other, saved('place_y', 'heuvelrug, gelderland', 51, 4)])).toBe('Heuvelrug, Gelderland 2');
    expect(placeToSave(far, [other], '2026-11-12', 'place_b').place.name).toBe('Heuvelrug, Gelderland');
  });
  it('a long name is cut at a word boundary with an ellipsis (route block)', () => {
    expect(clipName('Uitkijkpunt aan de oostkant van het rivierdal')).toBe('Uitkijkpunt aan de oostkant van het…');
    expect(clipName('Kort')).toBe('Kort');
    expect(clipName('Eenheelerglangwoordzonderspatiesdatnietpastinveertigtekens')).toHaveLength(40);
    expect(clipName('Eenheelerglangwoordzonderspatiesdatnietpastinveertigtekens').endsWith('…')).toBe(true);
  });
  it('a long name stays within 40 characters', () => {
    const long = found('Natuurgebied met een heel erg lange naam die niet past', 52, 5);
    expect(placeLabel(long, []).length).toBeLessThanOrEqual(40);
  });
  it('saving twice through the existing storage gives one place', async () => {
    const data = new Map<string, unknown>();
    const meta: PlacesMeta = { get: async (k) => data.get(k), write: async (puts) => { for (const [k, v] of Object.entries(puts)) data.set(k, v); } };
    for (const id of ['place_a', 'place_b']) {
      const { places } = await readPlaceStore(meta);
      const next = placeToSave(ridge, places, '2026-11-12', id);
      if (next.kind === 'new') expect(await savePlace(next.place, meta)).toBe(true);
    }
    const read = await readPlaceStore(meta);
    expect(read.places.map((p) => p.id)).toEqual(['place_a']);
  });
});

describe('second source: address with a comma, type and duplicates', () => {
  const top: FoundPlace = { name: 'Verzonnen Kop', lat: 47.1, lon: 9.5, kind: 'peak', region: 'Fantasieland-Noord', country: 'Fantasia' };
  it('the whole text goes along, also what stands after a comma; commas at the ends say nothing', () => {
    expect(searchTerm('Bergweg 1, 1234 AB Fopdorp')).toBe('Bergweg 1, 1234 AB Fopdorp');
    expect(searchTerm('  Bergweg   1,  ')).toBe('Bergweg 1');
    expect(placeQuery(' , ')).toBe('empty');
    expect(placeQuery('V,')).toBe('short');
    expect(placeQuery('Ve')).toBe('ok');
  });
  it('the line under a match: type, region, country, whatever there is', () => {
    expect(placeWhere(top)).toBe('Top, Fantasieland-Noord, Fantasia');
    expect(placeWhere({ kind: 'nature', country: 'Fantasia' })).toBe('Natuurgebied, Fantasia');
    expect(placeWhere({ kind: 'place' })).toBe('Plaats');
    expect(placeWhere({ region: 'Gelderland', country: 'Nederland' })).toBe('Gelderland, Nederland');
  });
  it('the same place from both sources is there once, the first source wins', () => {
    const first: FoundPlace = { name: 'Verzonnen Kop', lat: 47.1, lon: 9.5, kind: 'peak', country: 'Fantasia' };
    const near: FoundPlace = { ...top, lat: 47.1015 };
    expect(metersBetween(first, near)).toBeLessThan(SAME_FOUND_M);
    const far: FoundPlace = { ...top, lat: 47.11 };
    expect(metersBetween(first, far)).toBeGreaterThan(SAME_FOUND_M);
    expect(rankFound('Verzonnen Kop', [first, near, far])).toEqual([first, far]);
  });
  it('a duplicate within the second source drops out', () => {
    expect(rankFound('Verzonnen', [top, { ...top, name: 'Verzonnen Kop (punt)' }])).toEqual([top]);
  });
  it('neighbours on one street are two addresses, a street and a summit of one name two places', () => {
    const one: FoundPlace = { name: 'Bergweg 1', lat: 52, lon: 5, kind: 'address', region: '1234 AB Fopdorp' };
    const three: FoundPlace = { ...one, name: 'Bergweg 3', lat: 52.0001 };
    expect(rankFound('Bergweg', [one, three, { ...one, region: 'Fopdorp' }])).toEqual([one, three]);
    const street: FoundPlace = { name: 'Verzonnen Kop', lat: 47.1, lon: 9.5, kind: 'street', region: 'Fopdorp' };
    expect(rankFound('Verzonnen Kop', [street, top])).toEqual([top, street]);
  });
  it('what holds every word you typed comes first, half a town and a postcode with a space included', () => {
    const asked: FoundPlace = { name: 'Bergweg 1', lat: 52, lon: 5, kind: 'address', region: '1234 AB Fopdorp' };
    const other: FoundPlace = { name: 'Bergweg 1', lat: 53, lon: 6, kind: 'address', region: '9876 ZX Nepveen' };
    for (const term of ['Bergweg 1 fop', 'Bergweg 1, 1234AB Fopdorp', '1234 ab 1']) expect(rankFound(term, [other, asked])[0]).toBe(asked);
  });
  it('the exact name before a longer one; after a typing mistake the order of the service stays', () => {
    const long: FoundPlace = { name: 'Fopdorp aan Zee', lat: 52, lon: 5, kind: 'place' };
    const exact: FoundPlace = { name: 'Fopdorp', lat: 53, lon: 6, kind: 'place' };
    expect(rankFound('fopdorp', [long, exact])).toEqual([exact, long]);
    expect(rankFound('foppdorp', [long, exact])).toEqual([long, exact]);
  });
  it('the address in the field leaves the postcode out; the distance in metres, then kilometres', () => {
    expect(placeAddress({ name: 'Bergweg 1', region: '1234 AB Fopdorp' })).toBe('Bergweg 1, Fopdorp');
    expect(placeAddress({ name: 'Fopdorp' })).toBe('Fopdorp');
    expect(distanceText({ lat: 52, lon: 5 }, { lat: 52.0008, lon: 5 })).toBe('90 m');
    expect(distanceText({ lat: 52, lon: 5 }, { lat: 52.0108, lon: 5 })).toBe('1,2 km');
  });
  it('a street or an address needs no word for its kind', () => {
    expect(placeWhere({ kind: 'address', region: '1234 AB Fopdorp' })).toBe('1234 AB Fopdorp');
  });
  it('the privacy sentence names both services; the error sentences name no service', () => {
    expect(PLACE_PRIVACY_LINE).toMatch(/PDOK.*Photon/);
    expect(PLACE_NONE_LINE).toContain('Wijs het aan op de kaart');
    expect(PLACE_OFFLINE_LINE).toBe('Geen verbinding. Controleer je internet en probeer het later opnieuw.');
  });
});

describe('keeping a point of your own', () => {
  const thuis = saved('place_home', 'Thuis', 52, 5.5, true);
  const name = (n: number) => `Plek ${n}`;
  it('fills in the next free number, counting Thuis', () => {
    expect(nextPlaceName([], name)).toBe('Plek 1');
    expect(nextPlaceName([thuis], name)).toBe('Plek 2');
    expect(nextPlaceName([thuis, saved('a', 'Plek 3', 52.1, 5.5)], name)).toBe('Plek 4');
  });
  it('makes a place where you are and leaves Thuis alone', () => {
    const next = pointToSave({ lat: 52.123456, lon: 5.5 }, 'Plek 2', 'here', [thuis], '2026-11-12', 'place_b');
    expect(next).toEqual({ kind: 'new', place: { id: 'place_b', name: 'Plek 2', lat: 52.12346, lon: 5.5, source: 'here', createdAt: '2026-11-12' } });
  });
  it('keeps the place that is already there', () => {
    expect(pointToSave({ lat: 52.0001, lon: 5.5 }, 'Plek 2', 'map', [thuis], '2026-11-12', 'place_b')).toEqual({ kind: 'same', place: thuis });
  });
});
