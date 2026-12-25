// Saving a route with a place and choosing it again. All points are made up.

import { describe, expect, it } from 'vitest';
import type { Place, SavedRoute } from '../../models/place';
import type { RoutePoint } from '../../models/route';
import { ROUTES_PER_PLACE_MAX, keepAtPlace, keepWatchTrack, keptLine, watchRouteLine, watchRouteName, routeAscentText, routeFactsLine, routeNameOf, routeShapePath, sameRoute, sessionRouteFromSaved } from './placeRoutes';

const hill: Place = { id: 'place_hill', name: 'Heuveltop', lat: 51.9, lon: 5.9, source: 'map', createdAt: '2026-11-13' };
const DAY = '2026-11-29';
const choice = { date: '2026-11-30', plannedSessionId: 'ps_9' };

// A square loop of about 2 km a side, with points in between.
function square(lat = 51.9, lon = 5.9, side = 0.018): RoutePoint[] {
  const corners = [[0, 0], [side, 0], [side, side * 1.6], [0, side * 1.6], [0, 0]];
  const out: RoutePoint[] = [];
  for (let i = 1; i < corners.length; i++) {
    for (let k = 0; k < 10; k++) {
      const t = k / 10;
      out.push({ lat: lat + corners[i - 1][0] + (corners[i][0] - corners[i - 1][0]) * t, lon: lon + corners[i - 1][1] + (corners[i][1] - corners[i - 1][1]) * t, ele: 40 + k });
    }
  }
  out.push({ lat, lon, ele: 40 });
  return out;
}

const proposal = { style: 'adventure' as const, source: 'brouter' as const, points: square(), distanceM: 8200, ascentM: 240 };

function saved(id: string, over: Partial<SavedRoute> = {}): SavedRoute {
  return { id, placeId: hill.id, name: 'Rondje 8,2 km', source: 'proposal', style: 'adventure', routeSource: 'brouter', distanceM: 8200, ascentM: 240, points: square(), createdAt: '2026-11-20', ...over };
}

describe('sameRoute', () => {
  it('sees the same loop, walked the other way round too', () => {
    expect(sameRoute(saved('a'), proposal)).toBe(true);
    expect(sameRoute(saved('a'), { ...proposal, points: [...proposal.points].reverse() })).toBe(true);
  });
  it('keeps to the margins of length and height', () => {
    expect(sameRoute(saved('a'), { ...proposal, distanceM: 8200 * 1.04 })).toBe(true);
    expect(sameRoute(saved('a'), { ...proposal, distanceM: 8200 * 1.07 })).toBe(false);
    expect(sameRoute(saved('a'), { ...proposal, ascentM: 258 })).toBe(true);
    expect(sameRoute(saved('a'), { ...proposal, ascentM: 300 })).toBe(false);
    // With little height 20 m counts, not 10 percent.
    expect(sameRoute(saved('a', { ascentM: 30 }), { ...proposal, ascentM: 48 })).toBe(true);
  });
  it('a different line with the same numbers is a different route', () => {
    expect(sameRoute(saved('a'), { ...proposal, points: square(51.9, 5.9, 0.012) })).toBe(false);
    // There and back along part of the loop does not cover it.
    expect(sameRoute(saved('a'), { ...proposal, points: proposal.points.slice(0, 12) })).toBe(false);
  });
  it('a NaN or too few points is never the same', () => {
    expect(sameRoute(saved('a', { distanceM: Number.NaN }), proposal)).toBe(false);
    expect(sameRoute(saved('a'), { ...proposal, ascentM: Number.NaN })).toBe(false);
    expect(sameRoute(saved('a', { points: [proposal.points[0]] }), proposal)).toBe(false);
  });
});

describe('keepAtPlace', () => {
  const base = { proposal, places: [hill], routes: [] as SavedRoute[], today: DAY, choice, newId: 'route_new' };

  it('a loop that does not start at a place stays only with the training', () => {
    expect(keepAtPlace({ ...base, places: [] }).kind).toBe('none');
    expect(keepAtPlace({ ...base, proposal: { ...proposal, points: square(52.4, 4.9) } }).kind).toBe('none');
  });
  it('saves a new route with the place, with type and route planner', () => {
    const r = keepAtPlace(base);
    expect(r.kind).toBe('new');
    if (r.kind !== 'new') return;
    expect(r.route).toMatchObject({ id: 'route_new', placeId: hill.id, name: 'Rondje 8,2 km', source: 'proposal', style: 'adventure', routeSource: 'brouter', distanceM: 8200, ascentM: 240, createdAt: DAY, chosenFor: [choice] });
  });
  it('the same route only gets the training added, never twice', () => {
    const old = saved('route_old', { chosenFor: [{ date: '2026-11-21', plannedSessionId: 'ps_1' }, { date: '2026-11-22', plannedSessionId: 'ps_9' }] });
    const r = keepAtPlace({ ...base, routes: [old] });
    expect(r.kind).toBe('same');
    if (r.kind !== 'same') return;
    expect(r.route.id).toBe('route_old');
    expect(r.route.chosenFor).toEqual([{ date: '2026-11-21', plannedSessionId: 'ps_1' }, choice]);
  });
  it('a full place gets no more and loses nothing', () => {
    const full = Array.from({ length: ROUTES_PER_PLACE_MAX }, (_, i) => saved(`r${i}`, { points: square(51.9, 5.9, 0.005 + i * 0.001), distanceM: 1000 + i }));
    const r = keepAtPlace({ ...base, routes: full });
    expect(r.kind).toBe('full');
  });
  it('routes of another place do not count', () => {
    const other = Array.from({ length: ROUTES_PER_PLACE_MAX }, (_, i) => saved(`r${i}`, { placeId: 'elders' }));
    expect(keepAtPlace({ ...base, routes: other }).kind).toBe('new');
  });
});

describe('keptLine', () => {
  it('says in one line what happened', () => {
    expect(keptLine(undefined)).toBeUndefined();
    expect(keptLine({ kind: 'none' })).toBeUndefined();
    expect(keptLine({ kind: 'new', place: hill, route: saved('a') })).toBe('Ook bewaard bij Heuveltop.');
    expect(keptLine({ kind: 'same', place: hill, route: saved('a') })).toBe('Bij Heuveltop lag hij al.');
    expect(keptLine({ kind: 'full', place: hill })).toBe(`Heuveltop heeft al ${ROUTES_PER_PLACE_MAX} routes; deze staat alleen bij de training.`);
  });
});

describe('sessionRouteFromSaved', () => {
  it('turns a saved route into the route of this training', () => {
    expect(sessionRouteFromSaved(saved('a'), 'ps_9', DAY)).toMatchObject({ plannedSessionId: 'ps_9', style: 'adventure', source: 'brouter', distanceM: 8200, ascentM: 240, chosenAt: DAY });
  });
  it('not without a type or route planner (an old back-up, a watch)', () => {
    expect(sessionRouteFromSaved(saved('a', { routeSource: undefined }), 'ps_9', DAY)).toBeUndefined();
    expect(sessionRouteFromSaved(saved('a', { style: undefined }), 'ps_9', DAY)).toBeUndefined();
  });
});

describe('texts and line shape', () => {
  it('name and numbers', () => {
    expect(routeNameOf({ style: 'simple', distanceM: 5049 })).toBe('Heen en weer 5 km');
    expect(routeAscentText({ ascentM: 237 })).toBe('240 m omhoog');
    expect(routeFactsLine({ distanceM: 8200, ascentM: 237 })).toBe('8,2 km · 240 m');
  });
  it('the line shape stays inside the box', () => {
    const d = routeShapePath(square(), 56, 40);
    expect(d.startsWith('M')).toBe(true);
    const nums = d.replace(/[ML]/g, ' ').trim().split(/\s+/).map(Number);
    for (let i = 0; i < nums.length; i += 2) {
      expect(nums[i]).toBeGreaterThanOrEqual(0);
      expect(nums[i]).toBeLessThanOrEqual(56);
      expect(nums[i + 1]).toBeGreaterThanOrEqual(0);
      expect(nums[i + 1]).toBeLessThanOrEqual(40);
    }
    expect(routeShapePath([{ lat: 51.9, lon: 5.9 }], 56, 40)).toBe('');
    expect(routeShapePath([{ lat: Number.NaN, lon: 5.9 }, { lat: 51.9, lon: 5.9 }], 56, 40)).toBe('');
  });
});

describe('an old route without a route planner', () => {
  it('never gets a tap row: there is no route to make for the training', () => {
    const old = saved('oud', { routeSource: undefined });
    expect(sessionRouteFromSaved(old, 'ps_1', DAY)).toBeUndefined();
  });
});

describe('keepWatchTrack: a route from a watch run', () => {
  const base = { track: square(), walk: false, places: [hill], routes: [] as SavedRoute[], today: DAY, newId: 'route_w' };
  it('with the place where it begins, as source watch, with the distance from the track itself', () => {
    const out = keepWatchTrack({ ...base, choice });
    expect(out.kind).toBe('new');
    if (out.kind !== 'new') return;
    expect(out.route).toMatchObject({ placeId: hill.id, source: 'watch', chosenFor: [choice] });
    expect(out.route.style).toBeUndefined();
    expect(out.route.routeSource).toBeUndefined();
    expect(out.route.name).toBe(watchRouteName(false, out.route.distanceM));
  });
  it('without a planned training no choice; a walk is called that', () => {
    const out = keepWatchTrack({ ...base, walk: true });
    expect(out.kind === 'new' && out.route.chosenFor).toBeUndefined();
    expect(out.kind === 'new' && out.route.name.startsWith('Wandeling ')).toBe(true);
  });
  it('the same loop, a full place, no place and Bewaar als plek', () => {
    const first = keepWatchTrack(base) as { route: SavedRoute };
    expect(keepWatchTrack({ ...base, routes: [saved('a', { distanceM: first.route.distanceM, ascentM: first.route.ascentM })] }).kind).toBe('same');
    const full = Array.from({ length: ROUTES_PER_PLACE_MAX }, (_, i) => saved(`r${i}`, { distanceM: 1000 + i * 500 }));
    expect(keepWatchTrack({ ...base, routes: full }).kind).toBe('full');
    expect(keepWatchTrack({ ...base, places: [] }).kind).toBe('none');
    const placed = keepWatchTrack({ ...base, places: [], newPlace: { id: 'place_w', name: 'Start van je loop' } });
    expect(placed.kind).toBe('placed');
    if (placed.kind === 'placed') expect(placed.place).toMatchObject({ id: 'place_w', source: 'watch', lat: 51.9, lon: 5.9 });
    expect(keepWatchTrack({ ...base, track: [square()[0]] }).kind).toBe('none');
  });
  it('every outcome has a line', () => {
    for (const kind of ['none', 'noTrack', 'failed', 'notSaved'] as const) expect(watchRouteLine({ kind })).not.toBe('');
    expect(watchRouteLine({ kind: 'full', place: hill })).toBe(`Heuveltop heeft al ${ROUTES_PER_PLACE_MAX} routes. Wis er eerst een bij Je plekken.`);
  });
});
