import { describe, expect, it } from 'vitest';
import { MODALITIES_BY_TEMPLATE, flatWayOf } from '../../data/modalities';
import { placeChoices, type PlaceChoice } from './trainingPlace';
import { startWays } from './startWays';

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
