import { describe, expect, it } from 'vitest';
import { climbTiles, placesShown } from './climbTiles';
import type { ClimbPlace } from './startPlaces';

const hill = { key: 'h', name: 'Heuvel', fit: { times: 3, ascentM: 130 } } as ClimbPlace;
const offer = { kind: 'offer' as const, from: 300, to: 120, question: '', ways: [] };
const lowered = { kind: 'lowered' as const, from: 300, to: 120, line: '' };
const tiles = (over: Partial<Parameters<typeof climbTiles>[0]> = {}) => climbTiles({ view: offer, short: true, got: 120, asked: 300, places: [hill], pain: false, ...over });

describe('the tiles for a climb the loop cannot give', () => {
  it('says what the loop gives against what is asked, with here, the places and later', () => {
    expect(tiles()).toEqual({ line: { kind: 'short', got: 120, asked: 300 }, here: { chosen: false, from: 300, to: 120 }, places: [hill], later: true });
  });
  it('after Akkoord the same tile is chosen, without later', () => {
    expect(tiles({ view: lowered, short: false, asked: 120 })).toEqual({ line: { kind: 'lowered', from: 300, to: 120 }, here: { chosen: true, from: 300, to: 120 }, places: [], later: false });
    expect(tiles({ view: lowered, got: 60, asked: 120 })).toMatchObject({ line: { kind: 'short', got: 60, asked: 120 }, here: { chosen: true }, places: [hill], later: false });
  });
  it('keeps the places after "Niet nu" and without an open proposal', () => {
    expect(tiles({ view: undefined })).toEqual({ line: { kind: 'short', got: 120, asked: 300 }, places: [hill], later: false });
  });
  it('offers no place with leg pain', () => {
    expect(tiles({ pain: true })?.places).toEqual([]);
    expect(tiles({ pain: true, view: undefined })).toBeUndefined();
  });
  it('is nothing when there is nothing to choose', () => {
    expect(tiles({ short: false })).toBeUndefined();
    expect(tiles({ view: undefined, places: [] })).toBeUndefined();
  });
  it('without a candidate shows only here', () => {
    expect(tiles({ places: [] })).toMatchObject({ here: { chosen: false }, places: [] });
  });
});

describe('the tiles in sight', () => {
  const places = [{ key: 'a' }, { key: 'b' }] as never;
  const short = { line: { kind: 'short' as const, got: 20, asked: 110 }, places, later: true };
  const keys = (p: readonly { key: string }[]) => p.map((c) => c.key);
  it('is one row of two in the half panel: "Hier" and the best place, or two places', () => {
    expect(keys(placesShown({ ...short, here: { chosen: false, from: 110, to: 20 } }, false))).toEqual(['a']);
    expect(keys(placesShown(short, false))).toEqual(['a', 'b']);
  });
  it('gives the row to "Hier" once it is chosen', () => {
    expect(placesShown({ ...short, here: { chosen: true, from: 110, to: 20 } }, false)).toEqual([]);
  });
  it('shows every place in the open panel', () => {
    expect(keys(placesShown({ ...short, here: { chosen: false, from: 110, to: 20 } }, true))).toEqual(['a', 'b']);
  });
});
