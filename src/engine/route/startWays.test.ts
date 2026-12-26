import { describe, expect, it } from 'vitest';
import { MODALITIES_BY_TEMPLATE, flatWayOf } from '../../data/modalities';
import { placeChoices, type PlaceChoice } from './trainingPlace';
import { startWays, switchWays } from './startWays';

const way = (key: string, label: string, environment: PlaceChoice['environment'], locked = false): PlaceChoice => ({ key, label, roleLabel: '', environment, locked });

describe('startWays', () => {
  const places = [way('out', 'Hardlopen, buiten op een heuvel', 'outdoor'), way('band', 'Hardlopen, loopband op helling', 'treadmill'), way('later', 'Later', 'indoor', true)];

  it('every open way is a segment, the outdoor one the map', () => {
    const w = startWays({ places, chosen: 'out', advised: 'out' });
    expect(w.routeKey).toBe('out');
    expect(w.all.map((t) => [t.key, t.chosen])).toEqual([['out', true], ['band', false]]);
    expect(w.all[1].name).toBe('Loopband');
    expect(w.indoor).toBe(false);
  });

  it('an indoor way chosen: the screen shows no map', () => {
    const w = startWays({ places, chosen: 'band', advised: 'out' });
    expect(w.routeKey).toBe('out');
    expect(w.all[1]).toMatchObject({ chosen: true, advised: false });
    expect(w.indoor).toBe(true);
  });

  it('without a choice the way of the map is chosen', () => {
    expect(startWays({ places, chosen: undefined }).all[0]).toMatchObject({ key: 'out', chosen: true });
  });

  it('nothing to choose: no switch', () => {
    expect(switchWays(startWays({ places: [places[0]], chosen: 'out' }))).toEqual([]);
    expect(switchWays(undefined)).toEqual([]);
  });

  it('every way keeps its own spot, whatever is chosen or advised', () => {
    const three = [way('a', 'Hardlopen, buiten', 'outdoor'), way('band', 'Hardlopen, loopband', 'treadmill'), way('b', 'Hardlopen en wandelen afgewisseld', 'outdoor')];
    for (const chosen of ['a', 'band', 'b', undefined]) {
      for (const advised of ['a', 'band', undefined]) expect(switchWays(startWays({ places: three, chosen, advised })).map((t) => t.key)).toEqual(['a', 'band', 'b']);
    }
  });

  it('with two outdoor ways the chosen one is the map', () => {
    const two = [way('a', 'Wandelen met hoogteverschil, buiten', 'outdoor'), way('b', 'Wandelen op oneffen paden', 'outdoor')];
    expect(startWays({ places: two, chosen: 'b' }).routeKey).toBe('b');
    expect(startWays({ places: two, chosen: undefined, advised: 'b' }).routeKey).toBe('b');
  });

  it('the flat version of a real hill training is outside but not the map', () => {
    const id = Object.keys(MODALITIES_BY_TEMPLATE).find((k) => flatWayOf(k));
    expect(id).toBeDefined();
    if (!id) return;
    const flat = flatWayOf(id)!;
    const w = startWays({ places: placeChoices(id), chosen: flat });
    expect(w.all.find((t) => t.key === flat)).toMatchObject({ chosen: true });
    expect(w.indoor).toBe(false);
    expect(w.routeKey).not.toBe(flat);
  });
});
