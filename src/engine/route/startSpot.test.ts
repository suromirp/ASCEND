import { describe, expect, it } from 'vitest';
import type { Place } from '../../models/place';
import { readPlace } from '../../storage/core/migrationsPlaces';
import { placeToSave, sameWithin, savedAt, townOf, type FoundPlace } from './placeSearch';
import { withHomePoint } from './places';
import { WORK_WORDS, inNetherlands, keepChoices, spotToSave, startSpot } from './startSpot';

const address: FoundPlace = { name: 'Bergweg 1', lat: 52, lon: 5, kind: 'address', region: '1234 AB Fopdorp' };
const street: FoundPlace = { name: 'Dalstraat', lat: 52.001, lon: 5, kind: 'street', region: 'Fopdorp' };
const tap = { lat: 52.0008, lon: 5 };
const place = (name: string, lat: number): Place => ({ id: name, name, lat, lon: 5, source: 'map', createdAt: '2026-11-01' });

describe('the spot under the map', () => {
  it('nothing chosen is no spot', () => expect(startSpot({ places: [] })).toBeUndefined());
  it('the address itself, until you tap', () => {
    expect(startSpot({ address, places: [] })).toMatchObject({ found: address, sub: 'Tik op de kaart als je ergens anders begint.' });
  });
  it('a tap is the start, with its street and how far it lies from the address', () => {
    expect(startSpot({ address, tap, street, places: [] })).toMatchObject({ found: { name: 'Dalstraat', lat: 52.0008, lon: 5, exact: true }, sub: '90 m van Bergweg 1' });
    expect(startSpot({ address, tap, places: [] })?.found.name).toBe('Gekozen punt');
  });
  it('a place of yours on that very spot is known; one across the square is not', () => {
    expect(startSpot({ tap, places: [place('Werk', 52.0009)] })).toMatchObject({ known: { name: 'Werk' }, sub: 'Deze plek heb je al als Werk.' });
    expect(startSpot({ tap, places: [place('Werk', 52.0014)] })?.known).toBeUndefined();
  });
});

it('what the screen says and what becomes the start agree: an address near Werk is that address', () => {
  // About 67 m apart.
  const work = place('Werk', 52.0006);
  const shown = startSpot({ address, places: [work] })!;
  expect(shown.known).toBeUndefined();
  expect(savedAt(shown.found, [work], sameWithin(shown.found))).toBeUndefined();
  expect(placeToSave(shown.found, [work], '2027-01-02', 'p2').kind).toBe('new');
  const tapped = startSpot({ tap: { lat: 52, lon: 5 }, places: [work] })!;
  expect(placeToSave(tapped.found, [work], '2027-01-02', 'p2').kind).toBe('new');
  // A summit is wide: the same as a place you kept on it.
  const top: FoundPlace = { name: 'Verzonnen Kop', lat: 52, lon: 5, kind: 'peak' };
  expect(startSpot({ address: top, places: [work] })?.known).toBe(work);
  expect(placeToSave(top, [work], '2027-01-02', 'p2').kind).toBe('same');
});

it('where you live is the town, never your front door', () => {
  expect(townOf({ ...address, lat: 52.00123, lon: 5.01789 })).toEqual({ name: 'Fopdorp', lat: 52, lon: 5.02 });
});

it('Thuis moves with its new address, and loses the old one without', () => {
  const home: Place = { ...place('Thuis', 52), home: true, address: 'Bergweg 1, Fopdorp' };
  expect(withHomePoint([home], { lat: 52.5, lon: 5 }, '2027-01-02', 'map', 'Dalstraat, Fopdorp')?.[0]).toMatchObject({ lat: 52.5, address: 'Dalstraat, Fopdorp' });
  expect(withHomePoint([home], { lat: 52.5, lon: 5 }, '2027-01-02', 'here')?.[0].address).toBeUndefined();
});

describe('keeping the spot', () => {
  const spot = startSpot({ address, tap, street, places: [] })!;
  const save = (name: string, places: Place[] = []) => spotToSave({ spot, name, places, today: '2027-01-02', id: 'p1' });
  it('Werk is offered as long as you have none', () => {
    expect(keepChoices([])).toEqual(['work', 'home', 'name']);
    expect(keepChoices([place('werk', 50)])).toEqual(['home', 'name']);
    expect(keepChoices([place('Work', 50)])).toEqual(['home', 'name']);
    // A new language brings its own word.
    const texts = Object.values(import.meta.glob<Record<string, { work?: string }>>('../../text/startSpot/??.ts', { eager: true }));
    expect(texts.flatMap((t) => Object.values(t)).map((t) => t.work?.toLowerCase()).sort()).toEqual([...WORK_WORDS].sort());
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
  const inside: [number, number][] = [[52, 5], [50.85, 5.69], [51.37, 6.17], [51.44, 3.57], [53.22, 6.57], [52.22, 6.89], [53.18, 5.41], [51.69, 5.3], [52.95, 4.76]];
  // Antwerp, Ghent, Düsseldorf, Aachen, Maaseik, Emden, Nordhorn, Essen, Elten, Selfkant and a mountain.
  const abroad: [number, number][] = [[51.22, 4.4], [51.05, 3.72], [51.23, 6.78], [50.776, 6.084], [51.1, 5.79], [53.37, 7.21], [52.43, 7.07], [51.47, 4.47], [51.86, 6.17], [51.02, 5.93], [47, 9]];
  expect(inside.filter(([lat, lon]) => !inNetherlands({ lat, lon }))).toEqual([]);
  expect(abroad.filter(([lat, lon]) => inNetherlands({ lat, lon }))).toEqual([]);
});
