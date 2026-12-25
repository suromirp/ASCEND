// The fixed "Start bij" chips. Made-up places and names.
import { describe, expect, it } from 'vitest';
import type { Place } from '../../models/place';
import { savedStartChips, startChipKey, startChoices, startTrio } from './places';

const home: Place = { id: 'place_home', name: 'Thuis', lat: 50, lon: 4, home: true, source: 'fixed-point', createdAt: '2026-11-01' };
const ridge: Place = { id: 'p_ridge', name: 'Heuvelkam Oost met een lange naam', lat: 50.2, lon: 4.3, source: 'search', createdAt: '2026-11-05' };
const lake: Place = { id: 'p_lake', name: 'Meerpad', lat: 50.1, lon: 4.1, source: 'map', createdAt: '2026-11-03' };

const trioFor = (setting: 'here' | 'exact' | 'approx', places: Place[], picked?: string, otherLabel?: string) => {
  const choices = startChoices(setting, places, undefined, picked, otherLabel);
  return startTrio(choices.chips, startChipKey(choices.chosen));
};

describe('startTrio: fixed chips with fixed names', () => {
  it('default: Waar je nu bent selected; Thuis as a chip if there is one; Andere plek not selected', () => {
    const trio = trioFor('here', [home, ridge]);
    expect(trio.hereChosen).toBe(true);
    expect(trio.home?.chosen).toBe(false);
    expect(trio.other).toEqual({ chosen: false });
  });
  it('the setting Thuis: the chip Thuis is selected, the other chips keep their name', () => {
    const trio = trioFor('exact', [home, ridge]);
    expect(trio.hereChosen).toBe(false);
    expect(trio.home?.chosen).toBe(true);
    expect(trio.other.chosen).toBe(false);
  });
  it('no Thuis saved: no chip Thuis', () => {
    const trio = trioFor('exact', []);
    expect(trio.hereChosen).toBe(true);
    expect(trio.home).toBeUndefined();
  });
  it('a chosen saved place: Andere plek selected, with the name for the line below', () => {
    expect(trioFor('here', [home, ridge, lake], 'p_lake').other).toEqual({ chosen: true, name: 'Meerpad' });
  });
  it('a searched place that is not saved yet: Andere plek selected, with its name', () => {
    expect(trioFor('here', [home], 'other', 'Dorp aan de rivier').other).toEqual({ chosen: true, name: 'Dorp aan de rivier' });
  });
  it('Ongeveer falls under Waar je nu bent; an unknown key too', () => {
    expect(trioFor('approx', [home]).hereChosen).toBe(true);
    expect(startTrio([{ kind: 'here', label: 'Waar je nu bent' }], 'weg').hereChosen).toBe(true);
  });
});

describe('savedStartChips', () => {
  it('Thuis on top, then the rest with the most recent first; all places, not at most four', () => {
    const many = Array.from({ length: 5 }, (_, i): Place => ({ id: `p${i}`, name: `Plek ${i}`, lat: 50, lon: 4 + i / 100, source: 'search', createdAt: `2026-11-0${i + 1}` }));
    const chips = savedStartChips([...many, home]);
    expect(chips.map((c) => c.label)).toEqual(['Thuis', 'Plek 4', 'Plek 3', 'Plek 2', 'Plek 1', 'Plek 0']);
    expect(chips[0]).toEqual({ kind: 'home', label: 'Thuis', placeId: 'place_home' });
  });
  it('no Thuis saved: only your places; no places: empty', () => {
    expect(savedStartChips([lake, ridge]).map((c) => c.label)).toEqual(['Heuvelkam Oost met een lange naam', 'Meerpad']);
    expect(savedStartChips([])).toEqual([]);
  });
});
