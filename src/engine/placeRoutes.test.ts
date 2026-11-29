// Een route bij de plek bewaren en weer kiezen (engine/placeRoutes.ts). Alle punten zijn nagemaakt.

import { describe, expect, it } from 'vitest';
import type { Place, SavedRoute } from '../models/place';
import type { RoutePoint } from '../models/route';
import { ROUTES_PER_PLACE_MAX, keepAtPlace, keepWatchTrack, keptLine, watchRouteLine, watchRouteName, routeAscentText, routeFactsLine, routeNameOf, routeShapePath, sameRoute, sessionRouteFromSaved } from './placeRoutes';

const hill: Place = { id: 'place_hill', name: 'Heuveltop', lat: 51.9, lon: 5.9, source: 'map', createdAt: '2026-11-13' };
const DAY = '2026-11-29';
const choice = { date: '2026-11-30', plannedSessionId: 'ps_9' };

// Een vierkante lus van ongeveer 2 km per zijde vanaf (lat, lon), met tussenpunten.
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
  it('ziet dezelfde lus, ook andersom gelopen', () => {
    expect(sameRoute(saved('a'), proposal)).toBe(true);
    expect(sameRoute(saved('a'), { ...proposal, points: [...proposal.points].reverse() })).toBe(true);
  });
  it('houdt de marges van lengte en hoogte aan', () => {
    expect(sameRoute(saved('a'), { ...proposal, distanceM: 8200 * 1.04 })).toBe(true);
    expect(sameRoute(saved('a'), { ...proposal, distanceM: 8200 * 1.07 })).toBe(false);
    expect(sameRoute(saved('a'), { ...proposal, ascentM: 258 })).toBe(true);
    expect(sameRoute(saved('a'), { ...proposal, ascentM: 300 })).toBe(false);
    // Bij weinig hoogte telt 20 m, niet 10 procent.
    expect(sameRoute(saved('a', { ascentM: 30 }), { ...proposal, ascentM: 48 })).toBe(true);
  });
  it('een andere lijn met dezelfde getallen is een andere route', () => {
    expect(sameRoute(saved('a'), { ...proposal, points: square(51.9, 5.9, 0.012) })).toBe(false);
    // Heen en weer langs een stuk van de lus dekt de lus niet.
    expect(sameRoute(saved('a'), { ...proposal, points: proposal.points.slice(0, 12) })).toBe(false);
  });
  it('een NaN of te weinig punten is nooit dezelfde', () => {
    expect(sameRoute(saved('a', { distanceM: Number.NaN }), proposal)).toBe(false);
    expect(sameRoute(saved('a'), { ...proposal, ascentM: Number.NaN })).toBe(false);
    expect(sameRoute(saved('a', { points: [proposal.points[0]] }), proposal)).toBe(false);
  });
});

describe('keepAtPlace', () => {
  const base = { proposal, places: [hill], routes: [] as SavedRoute[], today: DAY, choice, newId: 'route_new' };

  it('een lus die niet bij een plek begint blijft alleen bij de training', () => {
    expect(keepAtPlace({ ...base, places: [] }).kind).toBe('none');
    expect(keepAtPlace({ ...base, proposal: { ...proposal, points: square(52.4, 4.9) } }).kind).toBe('none');
  });
  it('bewaart een nieuwe route bij de plek, met soort en routeplanner', () => {
    const r = keepAtPlace(base);
    expect(r.kind).toBe('new');
    if (r.kind !== 'new') return;
    expect(r.route).toMatchObject({ id: 'route_new', placeId: hill.id, name: 'Rondje 8,2 km', source: 'proposal', style: 'adventure', routeSource: 'brouter', distanceM: 8200, ascentM: 240, createdAt: DAY, chosenFor: [choice] });
  });
  it('dezelfde route krijgt alleen de training erbij, nooit dubbel', () => {
    const old = saved('route_old', { chosenFor: [{ date: '2026-11-21', plannedSessionId: 'ps_1' }, { date: '2026-11-22', plannedSessionId: 'ps_9' }] });
    const r = keepAtPlace({ ...base, routes: [old] });
    expect(r.kind).toBe('same');
    if (r.kind !== 'same') return;
    expect(r.route.id).toBe('route_old');
    expect(r.route.chosenFor).toEqual([{ date: '2026-11-21', plannedSessionId: 'ps_1' }, choice]);
  });
  it('een volle plek krijgt er geen bij en verliest niets', () => {
    const full = Array.from({ length: ROUTES_PER_PLACE_MAX }, (_, i) => saved(`r${i}`, { points: square(51.9, 5.9, 0.005 + i * 0.001), distanceM: 1000 + i }));
    const r = keepAtPlace({ ...base, routes: full });
    expect(r.kind).toBe('full');
  });
  it('routes van een andere plek tellen niet mee', () => {
    const other = Array.from({ length: ROUTES_PER_PLACE_MAX }, (_, i) => saved(`r${i}`, { placeId: 'elders' }));
    expect(keepAtPlace({ ...base, routes: other }).kind).toBe('new');
  });
});

describe('keptLine', () => {
  it('zegt in één regel wat er gebeurde', () => {
    expect(keptLine(undefined)).toBeUndefined();
    expect(keptLine({ kind: 'none' })).toBeUndefined();
    expect(keptLine({ kind: 'new', place: hill, route: saved('a') })).toBe('Ook bewaard bij Heuveltop.');
    expect(keptLine({ kind: 'same', place: hill, route: saved('a') })).toBe('Bij Heuveltop lag hij al.');
    expect(keptLine({ kind: 'full', place: hill })).toBe(`Heuveltop heeft al ${ROUTES_PER_PLACE_MAX} routes; deze staat alleen bij de training.`);
  });
});

describe('sessionRouteFromSaved', () => {
  it('maakt van een bewaarde route de route van deze training', () => {
    expect(sessionRouteFromSaved(saved('a'), 'ps_9', DAY)).toMatchObject({ plannedSessionId: 'ps_9', style: 'adventure', source: 'brouter', distanceM: 8200, ascentM: 240, chosenAt: DAY });
  });
  it('niet zonder soort of routeplanner (een oude back-up, een horloge)', () => {
    expect(sessionRouteFromSaved(saved('a', { routeSource: undefined }), 'ps_9', DAY)).toBeUndefined();
    expect(sessionRouteFromSaved(saved('a', { style: undefined }), 'ps_9', DAY)).toBeUndefined();
  });
});

describe('teksten en lijnvorm', () => {
  it('naam en getallen', () => {
    expect(routeNameOf({ style: 'simple', distanceM: 5049 })).toBe('Heen en weer 5 km');
    expect(routeAscentText({ ascentM: 237 })).toBe('240 m omhoog');
    expect(routeFactsLine({ distanceM: 8200, ascentM: 237 })).toBe('8,2 km · 240 m');
  });
  it('de lijnvorm blijft binnen het vak', () => {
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

describe('een oude route zonder routeplanner', () => {
  it('krijgt nooit een tikrij: er is geen route voor de training van te maken', () => {
    const old = saved('oud', { routeSource: undefined });
    expect(sessionRouteFromSaved(old, 'ps_1', DAY)).toBeUndefined();
  });
});

describe('keepWatchTrack: een route uit een horlogeloop (I-210)', () => {
  const base = { track: square(), walk: false, places: [hill], routes: [] as SavedRoute[], today: DAY, newId: 'route_w' };
  it('bij de plek waar hij begint, als bron horloge, met de afstand uit het spoor zelf', () => {
    const out = keepWatchTrack({ ...base, choice });
    expect(out.kind).toBe('new');
    if (out.kind !== 'new') return;
    expect(out.route).toMatchObject({ placeId: hill.id, source: 'watch', chosenFor: [choice] });
    expect(out.route.style).toBeUndefined();
    expect(out.route.routeSource).toBeUndefined();
    expect(out.route.name).toBe(watchRouteName(false, out.route.distanceM));
  });
  it('zonder geplande training geen keuze; een wandeling heet zo', () => {
    const out = keepWatchTrack({ ...base, walk: true });
    expect(out.kind === 'new' && out.route.chosenFor).toBeUndefined();
    expect(out.kind === 'new' && out.route.name.startsWith('Wandeling ')).toBe(true);
  });
  it('dezelfde lus, een volle plek, geen plek en Bewaar als plek', () => {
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
  it('elke uitkomst heeft een regel', () => {
    for (const kind of ['none', 'noTrack', 'failed', 'notSaved'] as const) expect(watchRouteLine({ kind })).not.toBe('');
    expect(watchRouteLine({ kind: 'full', place: hill })).toBe(`Heuveltop heeft al ${ROUTES_PER_PLACE_MAX} routes. Wis er eerst een bij Je plekken.`);
  });
});
