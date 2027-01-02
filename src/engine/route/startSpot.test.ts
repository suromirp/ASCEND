import { describe, expect, it } from 'vitest';
import type { Place } from '../../models/place';
import { readPlace } from '../../storage/core/migrationsPlaces';
import type { FoundPlace } from './placeSearch';
import { inNetherlands, keepChoices, spotToSave, startSpot } from './startSpot';

const address: FoundPlace = { name: 'Bergweg 1', lat: 52, lon: 5, kind: 'address', region: '1234 AB Fopdorp' };
const street: FoundPlace = { name: 'Dalstraat', lat: 52.001, lon: 5, kind: 'street', region: 'Fopdorp' };
const tap = { lat: 52.0008, lon: 5 };
const place = (name: string, lat: number): Place => ({ id: name, name, lat, lon: 5, source: 'map', createdAt: '2026-11-01' });

describe('the spot under the map', () => {
  it('nothing chosen is no spot', () => expect(startSpot({ places: [] })).toBeUndefined());
  it('the address itself, until you tap', () => {
    expect(startSpot({ address, places: [] })).toMatchObject({ found: address, exact: false, sub: 'Tik op de kaart als je ergens anders begint.' });
  });
  it('a tap is the start, with its street and how far it lies from the address', () => {
    expect(startSpot({ address, tap, street, places: [] })).toMatchObject({ found: { name: 'Dalstraat', lat: 52.0008, lon: 5 }, exact: true, sub: '90 m van Bergweg 1' });
    expect(startSpot({ address, tap, places: [] })?.found.name).toBe('Gekozen punt');
  });
  it('a place of yours on that very spot is known; one across the square is not', () => {
    expect(startSpot({ tap, places: [place('Werk', 52.0009)] })).toMatchObject({ known: { name: 'Werk' }, sub: 'Deze plek heb je al als Werk.' });
    expect(startSpot({ tap, places: [place('Werk', 52.0014)] })?.known).toBeUndefined();
  });
});

describe('keeping the spot', () => {
  const spot = startSpot({ address, tap, street, places: [] })!;
  const save = (name: string, places: Place[] = []) => spotToSave({ spot, name, places, today: '2027-01-02', id: 'p1' });
  it('Werk is offered as long as you have none', () => {
    expect(keepChoices([])).toEqual(['work', 'home', 'name']);
    expect(keepChoices([place('werk', 50)])).toEqual(['home', 'name']);
  });
  it('the place has your name, the tapped point and its address, and comes back from storage as it was', () => {
    const kept = save('Werk');
    expect(kept).toEqual({ id: 'p1', name: 'Werk', lat: 52.0008, lon: 5, address: 'Dalstraat, Fopdorp', source: 'map', createdAt: '2027-01-02' });
    expect(readPlace(JSON.parse(JSON.stringify(kept)))).toEqual(kept);
  });
  it('a name you already have gets something extra; without a street there is no address', () => {
    expect(save('Werk', [place('Werk', 50)]).name).not.toBe('Werk');
    expect(spotToSave({ spot: startSpot({ tap, places: [] })!, name: 'Werk', places: [], today: '2027-01-02', id: 'p1' }).address).toBeUndefined();
  });
  it('a damaged address never costs the place', () => {
    expect(readPlace({ ...save('Werk'), address: 7 })).toEqual({ ...save('Werk'), address: undefined });
  });
});

it('only a point in the Netherlands is asked for its street', () => {
  expect([inNetherlands({ lat: 52, lon: 5 }), inNetherlands({ lat: 47, lon: 9 })]).toEqual([true, false]);
});
