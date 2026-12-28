// The pure functions of places and routes. All coordinates are made up.
import { describe, expect, it } from 'vitest';
import {
  HOME_PLACE_ID,
  NEAR_PLACE_M,
  PLACE_REACH_DEFAULT_KM,
  SHORT_TRAINING_REACH_KM,
  nearestPlace,
  placeNeed,
  placeReachKm,
  rankSavedRoutes,
  routeRunDates,
  simplifyTrack,
  startChoices,
  suggestPlace,
  trackFacts,
  weatherAtPlace,
  type PlaceNeed,
} from './places';
import { metersBetween } from './routeGeometry';
import type { Place, SavedRoute } from '../../models/place';
import type { RoutePoint } from '../../models/route';

const START: RoutePoint = { lat: 50, lon: 5 };
// A point `km` north of the start.
const north = (km: number): RoutePoint => ({ lat: 50 + km / 111.195, lon: 5 });

const place = (id: string, name: string, at: RoutePoint, home = false): Place => ({ id, name, lat: at.lat, lon: at.lon, source: 'map', createdAt: '2026-01-05', ...(home ? { home: true as const } : {}) });
const route = (id: string, placeId: string, distanceM: number, ascentM: number, extra: Partial<SavedRoute> = {}): SavedRoute => ({
  id, placeId, name: id, source: 'proposal', distanceM, ascentM, points: [START, START], createdAt: '2026-01-05', ...extra,
});
const hills = { id: 'hills_x', roles: ['hills' as const], durationVariants: { full: 60 } };
const easy = { id: 'easy_x', roles: [], durationVariants: { full: 45 } };
const longRun = { id: 'long_x', roles: [], durationVariants: { full: 120 } };

describe('placeNeed', () => {
  it('hill training asks for height, long endurance run asks for long, easy run nothing', () => {
    expect(placeNeed(hills, { distanceKm: 8, ascentM: 180 })).toEqual({ kind: 'ascent', ascentM: 180, distanceKm: 8, minutes: 60 });
    expect(placeNeed(longRun, { distanceKm: 18, ascentM: 0 })).toEqual({ kind: 'long', distanceKm: 18, ascentM: 0, minutes: 120 });
    expect(placeNeed(easy, { distanceKm: 7, ascentM: 0 })).toEqual({ kind: 'none', minutes: 45 });
  });
  it('a target of 100 elevation gain asks for height, without a hill role too', () => {
    expect(placeNeed(easy, { distanceKm: 7, ascentM: 100 }).kind).toBe('ascent');
    expect(placeNeed(easy, { distanceKm: 7, ascentM: 99 }).kind).toBe('none');
  });
  it('training without a duration: no long, and the short limit', () => {
    const none = { id: 'x', durationVariants: { full: 0 } };
    const need = placeNeed(none, { distanceKm: 20, ascentM: 0 });
    expect(need).toEqual({ kind: 'none', minutes: undefined });
    expect(placeReachKm(placeNeed(none, { distanceKm: 8, ascentM: 200 }), 75)).toBe(SHORT_TRAINING_REACH_KM);
    const missing = { id: 'x' } as unknown as typeof none;
    expect(placeNeed(missing, { distanceKm: 8, ascentM: 0 }).kind).toBe('none');
    expect(placeNeed(none, { distanceKm: 20, ascentM: 0 }, 100).kind).toBe('long');
  });
  it('a target that is not a number asks nothing', () => {
    expect(placeNeed(longRun, { distanceKm: 18, ascentM: Number.NaN }).kind).toBe('none');
    expect(placeNeed(hills, { distanceKm: Number.NaN, ascentM: 200 }).kind).toBe('none');
  });
  it('exactly 90 minutes is long', () => {
    expect(placeNeed({ id: 'x', durationVariants: { full: 90 } }, { distanceKm: 14, ascentM: 0 }).kind).toBe('long');
    expect(placeNeed({ id: 'x', durationVariants: { full: 89 } }, { distanceKm: 14, ascentM: 0 }).kind).toBe('none');
  });
});

describe('placeReachKm', () => {
  const long: PlaceNeed = { kind: 'long', distanceKm: 18, ascentM: 0, minutes: 120 };
  const short: PlaceNeed = { kind: 'ascent', distanceKm: 8, ascentM: 200, minutes: 60 };
  it('shorter than 90 minutes at most 25 km, from 90 the setting (default 75), Geen grens is unlimited', () => {
    expect(placeReachKm(short)).toBe(25);
    expect(placeReachKm(short, 10)).toBe(10);
    expect(placeReachKm(short, null)).toBe(25);
    expect(placeReachKm(long)).toBe(PLACE_REACH_DEFAULT_KM);
    expect(placeReachKm(long, null)).toBe(Infinity);
    expect(placeReachKm(long, Number.NaN)).toBe(75);
    expect(placeReachKm(long, Infinity)).toBe(Infinity);
  });
  it('89 minutes is short, 90 minutes long', () => {
    expect(placeReachKm({ kind: 'none', minutes: 89 }, 75)).toBe(25);
    expect(placeReachKm({ kind: 'long', distanceKm: 14, ascentM: 0, minutes: 90 }, 75)).toBe(75);
  });
});

describe('routeRunDates', () => {
  it('counts only logs of the planned trainings it was chosen for, every day once', () => {
    const r = route('r', 'p', 8000, 0, { chosenFor: [{ date: '2026-03-02', plannedSessionId: 'ps1' }, { date: '2026-03-09', plannedSessionId: 'ps2' }] });
    const logs = [
      { plannedSessionId: 'ps2', completedDate: '2026-03-10' },
      { plannedSessionId: 'ps1', completedDate: '2026-03-02' },
      { plannedSessionId: 'ps1', completedDate: '2026-03-02' },
      { plannedSessionId: 'other', completedDate: '2026-03-03' },
      { completedDate: '2026-03-04' },
    ];
    expect(routeRunDates(r, logs)).toEqual(['2026-03-02', '2026-03-10']);
    expect(routeRunDates(route('n', 'p', 1, 0), logs)).toEqual([]);
  });
});

describe('rankSavedRoutes', () => {
  const target = { distanceKm: 8, ascentM: 240 };
  it('best fitting at the top, with the sentence', () => {
    const ranked = rankSavedRoutes([route('ver', 'p', 12000, 100), route('goed', 'p', 8100, 240)], target);
    expect(ranked.map((r) => r.route.id)).toEqual(['goed', 'ver']);
    expect(ranked[0].line).toBe('Past: 8,1 km en 240 hoogtemeters. Nog niet gelopen.');
    expect(ranked[1].line).toBe('Wijkt af: 12 km en 100 hoogtemeters. Nog niet gelopen.');
  });
  it('the facts as with a new loop: almost flat under 40 m, except when the training asks for elevation gain', () => {
    const flatTarget = { distanceKm: 8, ascentM: 0 };
    expect(rankSavedRoutes([route('vlak', 'p', 8000, 30)], flatTarget)[0].line).toBe('Past: 8 km, vrijwel vlak. Nog niet gelopen.');
    expect(rankSavedRoutes([route('vlak', 'p', 8000, 8)], flatTarget)[0].line).toBe('Past: 8 km, vrijwel vlak. Nog niet gelopen.');
    expect(rankSavedRoutes([route('heuvel', 'p', 8000, 60)], flatTarget)[0].line).toBe('Past: 8 km en 60 hoogtemeters. Nog niet gelopen.');
    // The training asks ascent: the number is always shown, also when low.
    expect(rankSavedRoutes([route('laag', 'p', 8000, 30)], target)[0].line).toBe('Wijkt af: 8 km en 30 hoogtemeters. Nog niet gelopen.');
    // No usable climb: distance only.
    expect(rankSavedRoutes([route('raar', 'p', 8000, Number.NaN)], flatTarget)[0].line).toBe('Past: 8 km. Nog niet gelopen.');
  });
  it('a tie: the most often walked, then the name', () => {
    const a = route('a', 'p', 8000, 240, { name: 'B-route', chosenFor: [{ date: '2026-03-02', plannedSessionId: 'x' }] });
    const b = route('b', 'p', 8000, 240, { name: 'A-route', chosenFor: [{ date: '2026-03-02', plannedSessionId: 'y' }, { date: '2026-03-09', plannedSessionId: 'z' }] });
    const c = route('c', 'p', 8000, 240, { name: 'C-route' });
    const logs = [{ plannedSessionId: 'x', completedDate: '2026-03-02' }, { plannedSessionId: 'y', completedDate: '2026-03-02' }, { plannedSessionId: 'z', completedDate: '2026-03-09' }];
    expect(rankSavedRoutes([c, a, b], target, logs).map((r) => r.route.id)).toEqual(['b', 'a', 'c']);
    expect(rankSavedRoutes([a, b], target, logs)[0].line).toBe('Past: 8 km en 240 hoogtemeters. Je liep hem 2 keer.');
    // Without logs: by name.
    expect(rankSavedRoutes([c, a, b], target).map((r) => r.route.id)).toEqual(['b', 'a', 'c']);
  });
  it('no routes gives an empty list', () => {
    expect(rankSavedRoutes([], target)).toEqual([]);
  });
});

describe('nearestPlace', () => {
  it('the nearest within 300 m, otherwise none; at equal distance the name', () => {
    const near = place('n', 'Bos', north(0.2));
    const far = place('f', 'Ver', north(0.5));
    expect(nearestPlace(START, [far, near])?.id).toBe('n');
    expect(nearestPlace(START, [far])).toBeUndefined();
    expect(nearestPlace(START, [])).toBeUndefined();
    const twinB = place('b', 'Zuid', north(0.1));
    const twinA = place('a', 'Noord', north(0.1));
    expect(nearestPlace(START, [twinB, twinA])?.id).toBe('a');
  });
  it('a point that is not a number gives no place', () => {
    expect(nearestPlace({ lat: Number.NaN, lon: 5 }, [place('n', 'Bos', north(0.2))])).toBeUndefined();
    expect(nearestPlace(START, [place('n', 'Bos', north(0.2))], Number.NaN)).toBeUndefined();
  });
  it('exactly at 300 m counts', () => {
    const edge = place('e', 'Rand', north(NEAR_PLACE_M / 1000));
    const m = metersBetween(START, edge);
    expect(nearestPlace(START, [edge], m)?.id).toBe('e');
    expect(nearestPlace(START, [edge], m - 0.01)).toBeUndefined();
  });
});

describe('suggestPlace', () => {
  const need: PlaceNeed = { kind: 'ascent', ascentM: 250, distanceKm: 8, minutes: 60 };
  const top = place('top', 'Heuveltop', north(14));
  const topRoute = route('t1', 'top', 8200, 240);

  it('a hill training with a suitable place within the limit: one place with its sentence', () => {
    const s = suggestPlace(need, [top], [topRoute], START, 25, { ascentM: 60 });
    expect(s?.place.id).toBe('top');
    expect(s?.route.id).toBe('t1');
    expect(s?.line).toBe('Heuveltop haalt 240 van je 250 hoogtemeters, hier 60. 14 km hemelsbreed.');
  });
  it('long: the route fits', () => {
    const dune = place('d', 'Duinpad', north(9));
    const s = suggestPlace({ kind: 'long', distanceKm: 18, ascentM: 0, minutes: 120 }, [dune], [route('d1', 'd', 18000, 0)], START, 75);
    expect(s?.line).toBe('Je route van 18 km bij Duinpad past. 9 km hemelsbreed.');
  });
  it('no places, no routes or a training that asks nothing: nothing', () => {
    expect(suggestPlace(need, [], [topRoute], START, 25)).toBeUndefined();
    expect(suggestPlace(need, [top], [], START, 25)).toBeUndefined();
    expect(suggestPlace({ kind: 'none', minutes: 45 }, [top], [topRoute], START, 25)).toBeUndefined();
  });
  it('the route reaches less than 80 percent: nothing', () => {
    expect(suggestPlace(need, [top], [route('t2', 'top', 8000, 190)], START, 25)).toBeUndefined();
    expect(suggestPlace(need, [top], [route('t3', 'top', 8000, 200)], START, 25)?.route.id).toBe('t3');
  });
  it('the start point already reaches it itself: nothing, not through a route of a place at the start point either', () => {
    expect(suggestPlace(need, [top], [topRoute], START, 25, { ascentM: 210 })).toBeUndefined();
    const home = place(HOME_PLACE_ID, 'Thuis', START, true);
    expect(suggestPlace(need, [home, top], [topRoute, route('h1', HOME_PLACE_ID, 8000, 220)], START, 25)).toBeUndefined();
    // A too flat route at Thuis counts as what can be done here.
    expect(suggestPlace(need, [home, top], [topRoute, route('h2', HOME_PLACE_ID, 8000, 50)], START, 25)?.line).toBe('Heuveltop haalt 240 van je 250 hoogtemeters, hier 50. 14 km hemelsbreed.');
  });
  it('what is possible here unknown: proposal without here', () => {
    expect(suggestPlace(need, [top], [topRoute], START, 25)?.line).toBe('Heuveltop haalt 240 van je 250 hoogtemeters. 14 km hemelsbreed.');
  });
  it('a place exactly on the limit counts, just past it does not', () => {
    const edge = metersBetween(START, top) / 1000;
    expect(suggestPlace(need, [top], [topRoute], START, edge)?.place.id).toBe('top');
    expect(suggestPlace(need, [top], [topRoute], START, edge - 0.001)).toBeUndefined();
  });
  it('the nearest suitable place first, even when a further one fits better', () => {
    const near = place('near', 'Dichtbij', north(5));
    const s = suggestPlace(need, [top, near], [topRoute, route('n1', 'near', 8800, 210)], START, 25);
    expect(s?.place.id).toBe('near');
  });
  it('a tie between two places at the same distance: the best route, then the name', () => {
    const east = place('e', 'Oost', { lat: 50, lon: 5.1 });
    const west = place('w', 'West', { lat: 50, lon: 4.9 });
    expect(metersBetween(START, east)).toBeCloseTo(metersBetween(START, west), 6);
    const better = suggestPlace(need, [west, east], [route('w1', 'w', 8000, 250), route('e1', 'e', 8000, 220)], START, 25);
    expect(better?.place.id).toBe('w');
    const same = suggestPlace(need, [west, east], [route('w1', 'w', 8000, 250), route('e1', 'e', 8000, 250)], START, 25);
    expect(same?.place.id).toBe('e');
    // Input order changes nothing.
    expect(suggestPlace(need, [east, west], [route('e1', 'e', 8000, 250), route('w1', 'w', 8000, 250)], START, 25)?.place.id).toBe('e');
  });
  it('a route whose distance does not fit does not come into a proposal', () => {
    expect(suggestPlace(need, [top], [route('lang', 'top', 40000, 250)], START, 25)).toBeUndefined();
    const dune = place('d', 'Duinpad', north(9));
    expect(suggestPlace({ kind: 'long', distanceKm: 10, ascentM: 0, minutes: 95 }, [dune], [route('d1', 'd', 30000, 0)], START, 75)).toBeUndefined();
  });
  it('long with elevation gain: a flat route does not fit, even when the distance is right', () => {
    const dune = place('d', 'Duinpad', north(9));
    const need: PlaceNeed = { kind: 'long', distanceKm: 20, ascentM: 80, minutes: 120 };
    expect(suggestPlace(need, [dune], [route('vlak', 'd', 20000, 0)], START, 75)).toBeUndefined();
    expect(rankSavedRoutes([route('vlak', 'd', 20000, 0)], { distanceKm: 20, ascentM: 80 })[0].fits).toBe(false);
    expect(suggestPlace(need, [dune], [route('ok', 'd', 20000, 80)], START, 75)?.route.id).toBe('ok');
  });
  it('far more elevation gain than asked does not fit: 900 for 300', () => {
    const need300: PlaceNeed = { kind: 'ascent', ascentM: 300, distanceKm: 8, minutes: 60 };
    expect(suggestPlace(need300, [top], [route('steil', 'top', 8000, 900)], START, 25)).toBeUndefined();
    expect(suggestPlace(need300, [top], [route('ruim', 'top', 8000, 375)], START, 25)?.route.id).toBe('ruim');
    expect(rankSavedRoutes([route('steil', 'top', 8000, 900)], { distanceKm: 8, ascentM: 300 })[0].line.startsWith('Wijkt af')).toBe(true);
  });
  it('a limit that is not a number gives no proposal', () => {
    expect(suggestPlace(need, [top], [topRoute], START, Number.NaN)).toBeUndefined();
    expect(suggestPlace(need, [top], [topRoute], START, Infinity)?.place.id).toBe('top');
  });
  it('what is possible here counts only as a finite number of at least zero', () => {
    expect(suggestPlace(need, [top], [topRoute], START, 25, { ascentM: Number.NaN })?.line).toBe('Heuveltop haalt 240 van je 250 hoogtemeters. 14 km hemelsbreed.');
    expect(suggestPlace(need, [top], [topRoute], START, 25, { ascentM: -40 })?.line).toBe('Heuveltop haalt 240 van je 250 hoogtemeters. 14 km hemelsbreed.');
    expect(suggestPlace(need, [top], [topRoute], START, 25, { ascentM: 0 })?.line).toBe('Heuveltop haalt 240 van je 250 hoogtemeters, hier 0. 14 km hemelsbreed.');
  });
  it('a route of 40 km at the start point does not block a proposal for 8 km', () => {
    const home = place(HOME_PLACE_ID, 'Thuis', START, true);
    const s = suggestPlace(need, [home, top], [topRoute, route('lang', HOME_PLACE_ID, 40000, 260)], START, 25);
    expect(s?.place.id).toBe('top');
    expect(s?.line).toBe('Heuveltop haalt 240 van je 250 hoogtemeters. 14 km hemelsbreed.');
  });
  it('a route from A to B is allowed', () => {
    const ab = route('ab', 'top', 8000, 240, { points: [north(14), north(18)] });
    expect(suggestPlace(need, [top], [ab], START, 25)?.route.id).toBe('ab');
  });
  it('a place at the start point itself is never proposed', () => {
    const close = place('c', 'Om de hoek', north(0.2));
    expect(suggestPlace(need, [close], [route('c1', 'c', 8000, 250)], START, 25)).toBeUndefined();
  });
});

describe('weatherAtPlace', () => {
  it('further than 10 km', () => {
    expect(weatherAtPlace(north(11), START)).toBe(true);
    expect(weatherAtPlace(north(9), START)).toBe(false);
  });
});

describe('startChoices', () => {
  const home = place(HOME_PLACE_ID, 'Thuis', START, true);
  const top = place('top', 'Heuveltop', north(14));
  it('chips and the choice follow Startpunt van je route', () => {
    const c = startChoices('exact', [home, top], { place: top });
    expect(c.chips.map((x) => x.label)).toEqual(['Vanaf hier', 'Thuis', 'Heuveltop', 'Andere plek']);
    expect(c.chosen.kind).toBe('home');
    expect(startChoices('here', [home], undefined).chosen.kind).toBe('here');
    expect(startChoices('approx', [home], undefined).chosen.kind).toBe('here');
  });
  it('no places: Vanaf hier and Andere plek, with Thuis as setting too', () => {
    const c = startChoices('exact', [], undefined);
    expect(c.chips.map((x) => x.kind)).toEqual(['here', 'other']);
    expect(c.chosen.kind).toBe('here');
  });
  it('a tap for this training goes first, a proposal is never chosen by itself', () => {
    expect(startChoices('here', [home, top], { place: top }).chosen.kind).toBe('here');
    expect(startChoices('here', [home, top], { place: top }, 'top').chosen.placeId).toBe('top');
    expect(startChoices('here', [home, top], { place: top }, 'gone').chosen.kind).toBe('here');
  });
});

describe('simplifyTrack and trackFacts', () => {
  // A zigzag of 3000 points with height, far more than 800.
  const zigzag: RoutePoint[] = Array.from({ length: 3000 }, (_, i) => ({ lat: 50 + i * 0.0001, lon: 5 + (i % 2) * 0.0003, ele: 100 + (i % 50) }));
  it('at most 800 points, start and end stay, and twice the same', () => {
    const out = simplifyTrack(zigzag);
    expect(out.length).toBeLessThanOrEqual(800);
    expect(out[0]).toEqual(zigzag[0]);
    expect(out[out.length - 1]).toEqual(zigzag[2999]);
    expect(simplifyTrack(zigzag)).toEqual(out);
    expect(simplifyTrack(zigzag, 100).length).toBeLessThanOrEqual(100);
    expect(simplifyTrack(zigzag, Number.NaN).length).toBeLessThanOrEqual(800);
    const copy = JSON.parse(JSON.stringify(zigzag));
    simplifyTrack(zigzag);
    expect(zigzag).toEqual(copy);
  });
  it('a straight line becomes two points; a bend of more than 5 m stays', () => {
    const straight = Array.from({ length: 50 }, (_, i) => ({ lat: 50 + i * 0.0001, lon: 5 }));
    expect(simplifyTrack(straight)).toHaveLength(2);
    const bend = [{ lat: 50, lon: 5 }, { lat: 50.001, lon: 5.0002 }, { lat: 50.002, lon: 5 }];
    expect(simplifyTrack(bend)).toHaveLength(3);
  });
  it('a bump of 10 m in a straight road stays in the elevation gain', () => {
    const road = [{ lat: 50, lon: 5, ele: 10 }, { lat: 50.001, lon: 5, ele: 20 }, { lat: 50.002, lon: 5, ele: 10 }];
    expect(simplifyTrack(road)).toHaveLength(3);
  });
  it('20.000 zigzag points stay 800 points, spread over the whole track', () => {
    const big: RoutePoint[] = Array.from({ length: 20000 }, (_, i) => ({ lat: 50 + i * 0.00001, lon: 5 + (i % 2) * 0.0003 }));
    const out = simplifyTrack(big);
    expect(out).toHaveLength(800);
    expect(out[0]).toEqual(big[0]);
    expect(out[799]).toEqual(big[19999]);
    // No gap of more than a quarter of the track.
    let gap = 0;
    for (let i = 1; i < out.length; i++) gap = Math.max(gap, out[i].lat - out[i - 1].lat);
    expect(gap).toBeLessThan((big[19999].lat - big[0].lat) / 4);
  });
  it('up and down the same hill three times stays three times: the way back is not thinned away', () => {
    // 100 points up a straight slope of about 550 m and the same points down, three times over.
    const up: RoutePoint[] = Array.from({ length: 100 }, (_, i) => ({ lat: 50 + i * 0.00005, lon: 5, ele: 100 + i * 0.5 }));
    const once = [...up, ...up.slice(0, -1).reverse()];
    const track = [...once, ...once.slice(1), ...once.slice(1)];
    const whole = trackFacts(track);
    const kept = trackFacts(simplifyTrack(track));
    expect(Math.abs(kept.distanceM - whole.distanceM)).toBeLessThanOrEqual(10);
    expect(kept.ascentM).toBe(whole.ascentM);
    // Top, bottom, top, bottom, top, bottom and the start: seven points say it all.
    expect(simplifyTrack(track)).toHaveLength(7);
  });
  it('a loop with a stretch there and back keeps that stretch', () => {
    const out: RoutePoint[] = Array.from({ length: 40 }, (_, i) => ({ lat: 50 + i * 0.0001, lon: 5 }));
    const side: RoutePoint[] = Array.from({ length: 20 }, (_, i) => ({ lat: 50.0039, lon: 5 + (i + 1) * 0.0001 }));
    const track = [...out, ...side, ...side.slice(0, -1).reverse(), ...out.slice().reverse()];
    const whole = trackFacts(track);
    expect(Math.abs(trackFacts(simplifyTrack(track)).distanceM - whole.distanceM)).toBeLessThanOrEqual(10);
  });
  it('an elevation that is not a number counts as no elevation', () => {
    const track: RoutePoint[] = Array.from({ length: 5000 }, (_, i) => ({ lat: 50 + i * 0.0001, lon: 5 + (i % 2) * 0.0003, ele: 100 }));
    track[0] = { ...track[0], ele: Number.NaN };
    const out = simplifyTrack(track);
    expect(out.length).toBe(800);
    expect('ele' in out[0]).toBe(false);
  });
  it('trackFacts skips a point that is not a number', () => {
    const loop = [{ lat: 50, lon: 5, ele: 100 }, { lat: Number.NaN, lon: 5 }, { lat: 50.01, lon: 5, ele: 160 }, { lat: 50.0005, lon: 5, ele: Number.NaN }];
    const facts = trackFacts(loop);
    expect(Number.isFinite(facts.distanceM)).toBe(true);
    expect(facts).toEqual({ distanceM: 2168, ascentM: 60, loop: true });
  });
  it('empty and one point', () => {
    expect(simplifyTrack([])).toEqual([]);
    expect(simplifyTrack([START])).toEqual([START]);
    expect(trackFacts([])).toEqual({ distanceM: 0, ascentM: 0, loop: false });
    expect(trackFacts([START])).toEqual({ distanceM: 0, ascentM: 0, loop: false });
  });
  it('distance, elevation gain and loop or not; a route from A to B is no loop', () => {
    const loop = [{ lat: 50, lon: 5, ele: 100 }, { lat: 50.01, lon: 5, ele: 160 }, { lat: 50.0005, lon: 5, ele: 100 }];
    expect(trackFacts(loop)).toEqual({ distanceM: 2168, ascentM: 60, loop: true });
    expect(trackFacts([{ lat: 50, lon: 5 }, { lat: 50.01, lon: 5 }]).loop).toBe(false);
  });
});

describe('startChoices with saved places (Andere plek)', () => {
  const home = place(HOME_PLACE_ID, 'Thuis', START, true);
  const at = (id: string, day: string): Place => ({ ...place(id, `Plek ${id}`, north(5)), createdAt: day });
  const a = at('a', '2026-11-01');
  const b = at('b', '2026-11-05');
  const c = at('c', '2026-11-09');
  it('at most four chips: the most recent places between Thuis and Andere plek', () => {
    const ch = startChoices('here', [home, a, b, c]);
    expect(ch.chips.map((x) => x.placeId ?? x.kind)).toEqual(['here', HOME_PLACE_ID, 'c', 'other']);
    expect(startChoices('here', [a, b, c]).chips.map((x) => x.placeId ?? x.kind)).toEqual(['here', 'c', 'b', 'other']);
  });
  it('a tapped older place stays and is selected', () => {
    const ch = startChoices('here', [home, a, b, c], undefined, 'a');
    expect(ch.chips.map((x) => x.placeId ?? x.kind)).toEqual(['here', HOME_PLACE_ID, 'a', 'other']);
    expect(ch.chosen.placeId).toBe('a');
  });
  it('a searched place is shown with its name on Andere plek', () => {
    const ch = startChoices('here', [home], undefined, 'other', 'Heuvelrug');
    expect(ch.chips.map((x) => x.label)).toEqual(['Vanaf hier', 'Thuis', 'Heuvelrug']);
    expect(ch.chosen.kind).toBe('other');
  });
});
