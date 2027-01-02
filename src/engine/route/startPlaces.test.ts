import { describe, expect, it } from 'vitest';
import type { TrainingSpot } from '../../data/trainingSpots';
import { START_PLACES_MAX, climbFit, placesWithClimb, startOrigin, startPlaceCards, wayThere } from './startPlaces';

// Made-up places on a line east of a made-up home; a degree of longitude is about 68 km here.
const home = { name: 'Thuis', label: 'Thuis', lat: 52.4, lon: 6.9 };
const spot = (id: string, km: number, over: Partial<TrainingSpot> = {}): TrainingSpot => ({
  id, name: id, place: '', province: '', lat: 52.4, lon: 6.9 + km / 68, coordType: 'gebied', kind: 'Stuwwal', example: '', uses: ['heuvelintervallen', 'duurloop'], access: '', sources: [], ...over,
});
const cards = (spots: TrainingSpot[], over: Partial<Parameters<typeof startPlaceCards>[0]> = {}) => startPlaceCards({ spots, origin: home, templateId: 'tpl_hill_intervals', start: undefined, ...over });

describe('two places of your own close together', () => {
  const near = { lat: 52.4, lon: 6.9 + 0.15 / 68 };
  const own = [{ id: 'w', name: 'Werk', ...near }];
  const away = { name: 'Elders', label: 'Vanaf hier', lat: 52.6, lon: 6.9 };
  const chosen = (start: { lat: number; lon: number }, spots: TrainingSpot[] = []) => startPlaceCards({ spots, origin: away, templateId: 'tpl_hill_intervals', start, home: { ...home, label: 'Thuis' }, own }).filter((c) => c.chosen).map((c) => c.name);
  it('lights the one the route starts at, home or work', () => {
    expect(chosen(home)).toEqual(['Thuis']);
    expect(chosen(near)).toEqual(['Werk']);
  });
  it('an address near home and work is neither: the screen never names another place than where you start', () => {
    const address = { lat: 52.4, lon: 6.9 + 0.07 / 68 };
    const lit = (origin: typeof away | undefined) => startPlaceCards({ spots: [spot('heuvel', 0.2)], origin, hereLabel: 'Vanaf hier', templateId: 'tpl_hill_intervals', start: address, pointed: true, home: { ...home, label: 'Thuis' }, own }).filter((c) => c.chosen);
    expect([lit(away), lit({ ...away, lat: 52.4 }), lit(undefined)]).toEqual([[], [], []]);
  });
  it('a training place beside home does not take its light', () => {
    expect(chosen(home, [spot('heuvel', 0.1)])).toEqual(['Thuis']);
  });
});

describe('without a Thuis, a town or a position', () => {
  const own = [{ id: 'w', name: 'Werk', lat: 52.1, lon: 5.1, address: 'Dorpsstraat 1, Voorbeeld' }];
  it('offers where you are, to ask for, and your own places without a travel time', () => {
    const cards = startPlaceCards({ spots: [], origin: undefined, hereLabel: 'Vanaf hier', templateId: 'run-easy', start: { lat: 52.1, lon: 5.1 }, own });
    expect(cards.map((c) => [c.name, c.locate ?? false, c.chosen, c.travel])).toEqual([['Vanaf hier', true, false, undefined], ['Werk', false, true, undefined]]);
  });
  it('still offers where you are when you kept nothing', () => {
    expect(startPlaceCards({ spots: [], origin: undefined, hereLabel: 'Vanaf hier', templateId: 'run-easy', start: undefined, atHere: true }).map((c) => c.name)).toEqual(['Vanaf hier']);
  });
});

describe('the places beside the route', () => {
  it('shows no place to drive to when you never drive, except the one the route already starts at', () => {
    const spots = [spot('walk', 1), spot('drive', 12), spot('far', 30)];
    expect(cards(spots, { noDrive: true }).map((c) => c.key)).toEqual(['origin', 'walk']);
    const atFar = cards(spots, { noDrive: true, start: { lat: 52.4, lon: 6.9 + 30 / 68 } });
    expect(atFar.map((c) => c.key)).toEqual(['origin', 'walk', 'far']);
    expect(atFar.find((c) => c.key === 'far')?.chosen).toBe(true);
    expect(cards(spots).map((c) => c.key)).toContain('drive');
  });

  it('has no row without a place to count from', () => {
    expect(startPlaceCards({ spots: [spot('a', 10)], origin: undefined, templateId: 'tpl_hill_intervals', start: undefined })).toEqual([]);
  });

  it('starts with where you are, chosen while nothing else is', () => {
    const [first, ...rest] = cards([spot('a', 10)]);
    expect(first).toMatchObject({ key: 'origin', origin: true, chosen: true, advised: false });
    expect(rest.map((c) => c.key)).toEqual(['a']);
  });

  it('puts the star on where you are only when the advice says to stay', () => {
    expect(cards([spot('a', 10)], { advised: 'origin' })[0].advised).toBe(true);
    expect(cards([spot('a', 10)], { advised: 'origin' })[1].advised).toBe(false);
  });

  it('is there for a long run too, with the places that suit it', () => {
    const long = cards([spot('hill', 10, { uses: ['heuvelintervallen'] }), spot('wood', 12, { uses: ['duurloop'] })], { templateId: 'tpl_long_run' });
    expect(long.map((c) => c.key)).toEqual(['origin', 'wood']);
  });

  it('shows near and far, not three places around the corner', () => {
    const row = cards([spot('a', 8), spot('b', 9), spot('c', 10), spot('d', 30), spot('e', 60)]);
    expect(row.map((c) => c.key)).toEqual(['origin', 'a', 'd', 'e']);
    expect(row[3].travel).toMatchObject({ mode: 'drive' });
    expect(row[3].travel!.minutes).toBeGreaterThan(60);
  });

  it('keeps a place nearby that climbs more than the ones before it', () => {
    const row = cards([spot('a', 8, { climbM: 20 }), spot('b', 9, { climbM: 60 }), spot('c', 10, { climbM: 30 }), spot('d', 40, { climbM: 40 })]);
    expect(row.map((c) => c.key)).toEqual(['origin', 'a', 'b', 'd']);
  });

  it('never has more cards than fit beside where you are', () => {
    const many = Array.from({ length: 12 }, (_, i) => spot(`s${i}`, 8 + i * 12));
    expect(cards(many)).toHaveLength(START_PLACES_MAX + 1);
  });

  it('always gives the advised place and the chosen place a card', () => {
    const spots = [spot('a', 8), spot('b', 20), spot('c', 40), spot('d', 60), spot('far', 90)];
    const row = cards(spots, { advised: { lat: 52.4, lon: 6.9 + 90 / 68 }, start: { lat: 52.4, lon: 6.9 + 20 / 68 } });
    expect(row.find((c) => c.key === 'far')).toMatchObject({ advised: true, chosen: false });
    expect(row.find((c) => c.key === 'b')).toMatchObject({ chosen: true });
    expect(row[0]).toMatchObject({ origin: true, chosen: false, advised: false });
    expect(row).toHaveLength(START_PLACES_MAX + 1);
  });

  it('keeps the same row when you choose one of its cards', () => {
    const spots = [spot('a', 8), spot('b', 9), spot('c', 10), spot('d', 30), spot('e', 60)];
    const before = cards(spots).map((c) => c.key);
    const after = cards(spots, { start: { lat: 52.4, lon: 6.9 + 30 / 68 } });
    expect(after.map((c) => c.key)).toEqual(before);
    expect(after.find((c) => c.chosen)?.key).toBe('d');
  });

  it('leaves out a place that is where you are', () => {
    expect(cards([spot('door', 0.1), spot('a', 10)]).map((c) => c.key)).toEqual(['origin', 'a']);
  });

  it('says how you get there by the distance', () => {
    const row = cards([spot('walk', 1.5), spot('near', 15), spot('far', 50)]);
    expect(row.slice(1).map((c) => c.travel?.mode)).toEqual(['walk', 'drive', 'drive']);
    expect(row.slice(1).map((c) => c.travel?.minutes)).toEqual([24, 18, 60]);
  });
});

describe('the first card is always where you are', () => {
  const label = 'Vanaf hier';
  const thuis = { lat: 1, lon: 2 };
  it('is your position when the phone gave one, with a house mark at Thuis', () => {
    expect(startOrigin({ home: thuis, here: { lat: 3, lon: 4 }, label })).toEqual({ name: label, label, lat: 3, lon: 4 });
    expect(startOrigin({ home: thuis, here: { lat: 1.001, lon: 2 }, label })).toMatchObject({ label, lat: 1.001, home: true });
  });
  it('is still there without a position, counting from Thuis or the town, and asks on a tap', () => {
    expect(startOrigin({ home: thuis, town: { lat: 5, lon: 6 }, label })).toEqual({ name: label, label, lat: 1, lon: 2, locate: true });
    expect(startOrigin({ town: { lat: 5, lon: 6 }, label })).toMatchObject({ lat: 5, locate: true });
    expect(startOrigin({ label })).toBeUndefined();
  });
  it('never asks with "Ongeveer": the town is where you are', () => {
    expect(startOrigin({ home: thuis, town: { lat: 5, lon: 6 }, approx: true, label })).toEqual({ name: label, label, lat: 5, lon: 6 });
  });
});

describe('Thuis when you are somewhere else', () => {
  const here = { name: 'Vanaf hier', label: 'Vanaf hier', lat: 52.4, lon: 6.9 };
  const away = { lat: 52.4, lon: 6.9 + 20 / 68, label: 'Thuis' };
  it('is a card of its own with the way there, and the route starts where you are', () => {
    const row = startPlaceCards({ spots: [spot('a', 10)], origin: here, home: away, templateId: 'tpl_hill_intervals', start: { lat: 52.4, lon: 6.9 } });
    expect(row.map((c) => c.key)).toEqual(['origin', 'home', 'a']);
    expect(row[0]).toMatchObject({ chosen: true, origin: true });
    expect(row[0].home).toBeUndefined();
    expect(row[1]).toMatchObject({ name: 'Thuis', home: true, origin: false, chosen: false, travel: { mode: 'drive' } });
  });
  it('is lit when the route starts there, and then the way there is offered', () => {
    const row = startPlaceCards({ spots: [spot('a', 10)], origin: here, home: away, templateId: 'tpl_hill_intervals', start: { lat: away.lat, lon: away.lon } });
    expect(row.find((c) => c.chosen)?.key).toBe('home');
    expect(wayThere(row, { lat: 52.4, lon: 6.9 })?.mode).toBe('drive');
  });
  it('comes after where you are when the phone gave no position yet, without a way there', () => {
    const unknown = { ...here, home: false, locate: true };
    const row = startPlaceCards({ spots: [spot('a', 10)], origin: unknown, home: { lat: 52.4, lon: 6.9, label: 'Thuis' }, atHere: false, templateId: 'tpl_hill_intervals', start: { lat: 52.4, lon: 6.9 } });
    expect(row.map((c) => c.key)).toEqual(['origin', 'home', 'a']);
    expect(row[0]).toMatchObject({ locate: true, chosen: false });
    expect(row[1]).toMatchObject({ home: true, chosen: true });
    expect(row[1].travel).toBeUndefined();
  });
  it('lights where you are while the phone is asked or refused, never Thuis', () => {
    const unknown = { ...here, locate: true };
    const row = startPlaceCards({ spots: [spot('a', 10)], origin: unknown, home: { lat: 52.4, lon: 6.9, label: 'Thuis' }, atHere: true, templateId: 'tpl_hill_intervals', start: { lat: 52.4, lon: 6.9 } });
    expect(row.filter((c) => c.chosen).map((c) => c.key)).toEqual(['origin']);
  });
  it('has no second card when you are at home', () => {
    const row = startPlaceCards({ spots: [spot('a', 10)], origin: { ...here, home: true }, home: { lat: 52.4, lon: 6.9, label: 'Thuis' }, templateId: 'tpl_hill_intervals', start: undefined });
    expect(row.map((c) => c.key)).toEqual(['origin', 'a']);
  });
});

describe('a start that is neither where you are nor a place', () => {
  it('lights no card, and the first card can be tapped to go back', () => {
    const row = cards([spot('a', 10)], { start: { lat: 52.45, lon: 6.9 }, advised: 'origin' });
    expect(row.some((c) => c.chosen)).toBe(false);
    expect(row[0].advised).toBe(false);
  });

  it('lights the nearest of two places close together', () => {
    const row = cards([spot('a', 10), spot('b', 10.2)], { start: { lat: 52.4, lon: 6.9 + 10.2 / 68 } });
    expect(row.find((c) => c.chosen)?.key).toBe('b');
  });
});

describe('the way there', () => {
  const at = { lat: 52.4, lon: 6.9 + 30 / 68 };
  const row = () => cards([spot('a', 8), spot('d', 30)], { start: at });

  it('hands only the destination and the way of travel to the maps app', () => {
    expect(wayThere(row(), undefined)).toEqual({ mode: 'drive', url: `https://www.google.com/maps/dir/?api=1&destination=${at.lat},${at.lon}&travelmode=driving` });
    const close = cards([spot('w', 1.5)], { start: { lat: 52.4, lon: 6.9 + 1.5 / 68 } });
    expect(wayThere(close, undefined)?.url).toContain('travelmode=walking');
  });

  it('is gone when you are already there, and when the route starts where you are', () => {
    expect(wayThere(row(), at)).toBeUndefined();
    expect(wayThere(row(), { lat: 52.4, lon: 6.9 })).toBeDefined();
    expect(wayThere(cards([spot('a', 8)]), undefined)).toBeUndefined();
  });
});

describe('a place you kept', () => {
  const own = [{ id: 'place_2', name: 'Plek 2', lat: 52.4, lon: 6.9 + 5 / 68 }];
  const thuis = { lat: 52.4, lon: 6.9 + 20 / 68, label: 'Thuis' };
  it('comes right after Thuis, before the suggested places, under its own name', () => {
    const row = cards([spot('a', 10)], { home: thuis, own });
    expect(row.map((c) => c.name)).toEqual(['Thuis', 'Thuis', 'Plek 2', 'a']);
    expect(row[2]).toMatchObject({ placeId: 'place_2', chosen: false, travel: { mode: 'drive' } });
  });
  it('is lit when the route starts there', () => {
    const row = cards([spot('a', 10)], { own, start: { lat: own[0].lat, lon: own[0].lon } });
    expect(row.filter((c) => c.chosen).map((c) => c.key)).toEqual(['place_2']);
  });
  it('has no way there when you are standing at it', () => {
    const row = cards([spot('a', 10)], { own: [{ ...own[0], lon: 6.9 }] });
    expect(row.find((c) => c.key === 'place_2')?.travel).toBeUndefined();
  });
  it('takes the place of a suggestion at the same spot', () => {
    expect(cards([spot('same', 5), spot('a', 10)], { own }).map((c) => c.key)).toEqual(['origin', 'place_2', 'a']);
  });
});

describe('a place that gives more climb', () => {
  // A long run of 70 minutes at 7:47 per kilometre: nine kilometres on the flat.
  const target = { distanceKm: 7.5, ascentM: 300, hillRepeats: false, run: { paceSecKm: 467, flatKm: 9, minutes: 70 } };
  const long = (lengthM: number): Partial<TrainingSpot> => ({ climbs: [{ name: '', lengthM, gainM: 1, gradePct: 1, surface: 'onverhard' }] });
  const rowOf = (spots: TrainingSpot[], over: Partial<Parameters<typeof startPlaceCards>[0]> = {}) => cards(spots, { templateId: 'tpl_long_run', ...over });
  const offered = (spots: TrainingSpot[], o: { askedM?: number; gotM?: number; limit?: number | 'free' } = {}) =>
    placesWithClimb({ cards: rowOf(spots), askedM: o.askedM ?? 300, gotM: o.gotM ?? 40, target, driveLimitMin: o.limit === 'free' ? undefined : o.limit ?? 30 }).map((c) => (c.fit ? `${c.key} ${c.fit.times} ${c.fit.ascentM}` : `${c.key} ?`));

  it('counts how often you go up within the time and not for all the climb asked', () => {
    // 690 m and 33 m up: 1.38 km and 165 m of climbing time, so five times fit and not the ten of 300 m.
    expect(climbFit(33, 690, 300, target)).toEqual({ times: 5, ascentM: 165 });
    expect(climbFit(60, 300, 120, target)).toEqual({ times: 2, ascentM: 120 });
    // Not even once: such a hill is no offer.
    expect(climbFit(320, 8000, 300, target).times).toBe(0);
  });
  it('puts the most climb first, not the hill that needs the fewest times for what does not fit', () => {
    const row = [spot('high', 8, { climbM: 70, ...long(2500) }), spot('steep', 3, { climbM: 40, ...long(400) })];
    expect(offered(row)).toEqual(['steep 8 320', 'high 1 70']);
  });
  it('offers no place that gives hardly more than the loop here', () => {
    const row = [spot('a', 3, { climbM: 33, ...long(690) })];
    expect([offered(row, { gotM: 165 }), offered(row, { gotM: 140 }), offered(row, { gotM: 120 })]).toEqual([[], [], ['a 5 165']]);
  });
  it('a hill without a known length stands last and has no number', () => {
    expect(offered([spot('unknown', 2, { climbM: 90 }), spot('a', 3, { climbM: 33, ...long(690) })])).toEqual(['a 5 165', 'unknown ?']);
  });
  it('orders an equal climb by the times up, then the way there, and a walk before a drive', () => {
    expect(offered([spot('farther', 16, { climbM: 60, ...long(900) }), spot('nearer', 4, { climbM: 60, ...long(900) })])).toEqual(['nearer 4 240', 'farther 4 240']);
    const row = rowOf([spot('afoot', 2, { climbM: 60, ...long(900) }), spot('wheels', 3, { climbM: 60, ...long(900) })]);
    const by = (key: string) => row.find((c) => c.key === key)!;
    const both = [{ ...by('wheels'), travel: { mode: 'drive' as const, minutes: 8, roadKm: 4 } }, { ...by('afoot'), travel: { mode: 'walk' as const, minutes: 25, roadKm: 2 } }];
    expect(placesWithClimb({ cards: both, askedM: 300, gotM: 0, target, driveLimitMin: 30 }).map((c) => c.key)).toEqual(['afoot', 'wheels']);
  });
  it('asks a real hill of 30 m or more and no stairs', () => {
    expect(offered([spot('low', 4, { climbM: 29, ...long(300) }), spot('stairs', 6, { climbM: 60, stairs: true, ...long(300) })])).toEqual([]);
  });
  it('keeps to the drive limit, and to walking distance when you never drive', () => {
    const row = [spot('walk', 1, { climbM: 40, ...long(500) }), spot('far', 30, { climbM: 90, ...long(900) })];
    expect(offered(row)).toEqual(['walk 7 280']);
    expect(offered(row, { limit: 'free' })).toEqual(['far 4 360', 'walk 7 280']);
    expect(offered(row, { limit: 0 })).toEqual(['walk 7 280']);
  });
  it('offers only what stands in the row, not the place you start at, and without a star', () => {
    const at = { lat: 52.4, lon: 6.9 + 12 / 68 };
    const row = rowOf([spot('here', 12, { climbM: 60 }), spot('other', 16, { climbM: 40, ...long(500) })], { start: at, advised: { lat: 52.4, lon: 6.9 + 16 / 68 } });
    const got = placesWithClimb({ cards: row, askedM: 300, gotM: 40, target, driveLimitMin: 30 });
    expect(got.map((c) => [c.key, c.advised])).toEqual([['other', false]]);
  });
});
