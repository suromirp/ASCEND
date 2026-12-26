import { describe, expect, it } from 'vitest';
import { MODALITIES_BY_TEMPLATE, flatWayOf } from '../../data/modalities';
import { placeChoices, type PlaceChoice } from './trainingPlace';
import { startWays, whereTiles } from './startWays';

const way = (key: string, label: string, environment: PlaceChoice['environment'], locked = false): PlaceChoice => ({ key, label, roleLabel: '', environment, locked });

describe('startWays', () => {
  const places = [way('out', 'Hardlopen, buiten op een heuvel', 'outdoor'), way('band', 'Hardlopen, loopband op helling', 'treadmill'), way('later', 'Later', 'indoor', true)];

  it('the outdoor way is the map, every other way is a tile', () => {
    const w = startWays({ places, chosen: 'out', advised: 'out' });
    expect(w.routeKey).toBe('out');
    expect(w.tiles.map((t) => [t.key, t.name, t.kind, t.chosen])).toEqual([['band', 'Loopband', 'indoor', false]]);
    expect(w.indoor).toBe(false);
  });

  it('an indoor way chosen: its tile is chosen and the screen shows no map', () => {
    const w = startWays({ places, chosen: 'band', advised: 'out' });
    expect(w.routeKey).toBe('out');
    expect(w.tiles[0]).toMatchObject({ key: 'band', chosen: true, advised: false });
    expect(w.indoor).toBe(true);
  });

  it('without place cards the way of the map is a tile, so there is a way back outside', () => {
    const indoors = startWays({ places, chosen: 'band' });
    expect(whereTiles(indoors, 0)).toMatchObject({ show: true, tiles: [{ key: 'out', chosen: false }, { key: 'band', chosen: true }] });
    const outside = startWays({ places, chosen: undefined });
    expect(whereTiles(outside, 0).tiles[0]).toMatchObject({ key: 'out', chosen: true });
  });

  it('with place cards they stand for the way of the map; one other way is enough for a row', () => {
    const w = startWays({ places, chosen: 'out' });
    expect(whereTiles(w, 1)).toMatchObject({ show: true, tiles: [{ key: 'band' }] });
    expect(whereTiles(w, 3).tiles.map((t) => t.key)).toEqual(['band']);
  });

  it('nothing to choose: no row', () => {
    expect(whereTiles(startWays({ places: [places[0]], chosen: 'out' }), 1).show).toBe(false);
    expect(whereTiles(undefined, 1).show).toBe(false);
    expect(whereTiles(undefined, 2).show).toBe(true);
  });

  it('two ways outdoors: the chosen one stays in the row as a chosen tile', () => {
    const two = [way('a', 'Wandelen met hoogteverschil, buiten', 'outdoor'), way('b', 'Wandelen op oneffen paden', 'outdoor')];
    expect(whereTiles(startWays({ places: two, chosen: 'b' }), 2).tiles.map((t) => [t.key, t.chosen])).toEqual([['a', false], ['b', true]]);
  });

  it('the tiles keep one order, the advice first, whatever is chosen', () => {
    const three = [way('a', 'Hardlopen, buiten', 'outdoor'), way('band', 'Hardlopen, loopband', 'treadmill'), way('b', 'Hardlopen en wandelen afgewisseld', 'outdoor')];
    const order = (chosen: string | undefined) => whereTiles(startWays({ places: three, chosen, advised: 'a' }), 3).tiles.map((t) => t.key);
    expect(order('a')).toEqual(['a', 'band', 'b']);
    expect(order('b')).toEqual(['a', 'band', 'b']);
    expect(order('band')).toEqual(['a', 'band', 'b']);
    expect(order(undefined)).toEqual(['a', 'band', 'b']);
    // Another advice comes first; the rest keeps the order of the list.
    expect(whereTiles(startWays({ places: three, chosen: 'a', advised: 'band' }), 3).tiles.map((t) => t.key)).toEqual(['band', 'a', 'b']);
  });

  it('a locked way is never a tile', () => {
    expect(startWays({ places, chosen: 'out' }).tiles.some((t) => t.key === 'later')).toBe(false);
  });

  it('with two outdoor ways the chosen one is the map and the other a tile', () => {
    const two = [way('a', 'Wandelen met hoogteverschil, buiten', 'outdoor'), way('b', 'Wandelen op oneffen paden', 'outdoor')];
    expect(startWays({ places: two, chosen: 'b' })).toMatchObject({ routeKey: 'b', tiles: [{ key: 'a', kind: 'outdoor' }] });
    expect(startWays({ places: two, chosen: undefined, advised: 'b' }).routeKey).toBe('b');
  });

  it('the flat version of a real hill training is a tile of its own, outside but not the map', () => {
    const id = Object.keys(MODALITIES_BY_TEMPLATE).find((k) => flatWayOf(k));
    expect(id).toBeDefined();
    if (!id) return;
    const flat = flatWayOf(id)!;
    const w = startWays({ places: placeChoices(id), chosen: flat });
    expect(w.tiles.find((t) => t.key === flat)).toMatchObject({ kind: 'flat', chosen: true });
    expect(w.indoor).toBe(false);
    expect(w.routeKey).not.toBe(flat);
  });
});
