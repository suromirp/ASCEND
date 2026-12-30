import { describe, expect, it } from 'vitest';
import { loadOpenHomes, loadOpenPlaces } from '../../data/openPlaces/load';
import { findHomes, homeAround, openSpots, withOpenSpots } from './openPlaces';
import { filterForTraining, spotsForTraining, straightKm, TRAINING_FILTERS } from './trainingSpots';

const file = await loadOpenPlaces();
const homes = await loadOpenHomes();
const spots = openSpots(file);

describe('open places', () => {
  it('every row is inside the Netherlands, has a name and a town, and its own id', () => {
    expect(new Set(spots.map((s) => s.id)).size).toBe(spots.length);
    for (const s of spots) {
      expect(s.lat).toBeGreaterThan(50.7);
      expect(s.lat).toBeLessThan(53.6);
      expect(s.lon).toBeGreaterThan(3.3);
      expect(s.lon).toBeLessThan(7.3);
      expect(s.name.trim()).not.toBe('');
      expect(s.place).toBeTruthy();
      if (s.kind === 'Klim') expect(s.climbM).toBeGreaterThanOrEqual(10);
      if (s.kind === 'Trap') expect(s.climbM).toBeGreaterThanOrEqual(8);
    }
  });

  it('every filter has a place within 60 km of Groningen, Enschede, Maastricht, Middelburg and Den Haag', () => {
    for (const name of ['Groningen', 'Enschede', 'Maastricht', 'Middelburg', 'Den Haag']) {
      const home = findHomes(homes, name)[0];
      expect(home.name).toBe(name);
      for (const f of TRAINING_FILTERS) expect(straightKm(home, spotsForTraining(spots, home, f)[0]), `${name}, ${f.label}`).toBeLessThan(60);
    }
  });

  it('a test run goes to a track, never to a hill', () => {
    const home = findHomes(homes, 'Enschede')[0];
    expect(spotsForTraining(spots, home, filterForTraining('tpl_test_run'))[0].kind).toBe('Atletiekbaan');
  });

  it('leaves out an open place that your own places already have', () => {
    const hill = spots.find((s) => s.kind === 'Klim')!;
    const mine = { ...hill, id: 'mine' };
    const all = withOpenSpots([mine], [hill, { ...hill, id: 'far', lat: hill.lat + 0.05 }]);
    expect(all.map((s) => s.id)).toEqual(['mine', 'far']);
    const area = { ...mine, climbM: undefined };
    expect(withOpenSpots([area], [hill])).toHaveLength(2);
  });

  it('finds a town without accents and with the large one first', () => {
    expect(findHomes(homes, 'gron')[0].name).toBe('Groningen');
    expect(findHomes(homes, 'x')).toEqual([]);
    expect(homeAround(homes, { lat: 52.41, lon: 6.9 })).toBe('Ootmarsum');
    expect(homeAround(homes, { lat: 46.02, lon: 7.75 })).toBeUndefined();
    for (const name of ['Den Bosch', 's-Hertogen', "'s-Hert"]) expect(findHomes(homes, name)[0]?.name, name).toBe("'s-Hertogenbosch");
    expect(findHomes(homes, "'s-Gravenhage")[0].name).toBe('Den Haag');
    for (const [name] of homes.homes) {
      expect(findHomes(homes, name)[0]?.name, name).toBe(name);
      if (name.includes("'")) expect(findHomes(homes, name.replaceAll("'", '’'))[0]?.name, name).toBe(name);
    }
    expect(findHomes(homes, 'haag').map((h) => h.name)).toContain('Den Haag');
    expect(findHomes(homes, 'gr')[0].name).toBe('Groningen');
  });
});
