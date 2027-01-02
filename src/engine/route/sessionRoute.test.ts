import { describe, expect, it } from 'vitest';
import type { PlannedSession } from '../../models/training';
import type { RoutePoint } from '../../models/route';
import { mergeSessionRoutes, routeOfSession, routesOfSessions, sessionRouteFacts, sessionRouteFrom, sessionRouteLine, withoutSessionRoute, withSessionRoute, sameAsKept } from './sessionRoute';
import { applyPlanChangeItems } from '../planning/proposalEngine';
import { footStartLine } from './planner/proposalText';
import { readSessionRoute } from '../../storage/core/migrationsSessionRoutes';
import { catchUpRows } from '../week/catchUp';
import { weekDiff } from '../week/replanWeek';

// A made-up loop of 2000 points.
const loop = (n = 2000): RoutePoint[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / (n - 1)) * 2 * Math.PI;
    return { lat: 50 + 0.02 * Math.sin(a), lon: 5 + 0.03 * Math.cos(a) + 0.0001 * Math.sin(17 * a), ele: 100 + 40 * Math.sin(3 * a), bigRoad: true, surface: 'paved' };
  });

const session = (id: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId: 'tpl_long_run', scheduledDate: date, weekStartDate: '2026-11-23', status: 'planned', order: 0, ...extra,
});

const route = (id: string) => sessionRouteFrom(id, { style: 'adventure', source: 'brouter', points: loop(), distanceM: 10230, ascentM: 310.4 }, '2026-11-25');

describe('sessionRouteFrom', () => {
  it('thins the track to at most 800 points, only place and elevation', () => {
    const r = route('ps1');
    expect(r.points.length).toBeLessThanOrEqual(800);
    expect(r.points.length).toBeGreaterThan(2);
    expect(r.points.every((p) => Object.keys(p).every((k) => k === 'lat' || k === 'lon' || k === 'ele'))).toBe(true);
    expect(r).toMatchObject({ plannedSessionId: 'ps1', style: 'adventure', source: 'brouter', distanceM: 10230, ascentM: 310, chosenAt: '2026-11-25' });
    expect(r.repeats).toBeUndefined();
  });

  it('names the kind, the km and the metres of climb in the quiet line', () => {
    expect(sessionRouteLine(route('ps1'))).toBe('Route: Rondje, 10,2 km, 310 m');
    expect(sessionRouteLine({ style: 'simple', distanceM: 8600, ascentM: 219 })).toMatch(/220 m$/);
    expect(sessionRouteFacts({ distanceM: 14000, ascentM: 300, repeats: 4 })).toBe('14,0 km, 300 hoogtemeters, 4 keer op en neer');
  });
});

describe('the foot of the slope', () => {
  it('a saved route says the same line as a new loop, also after saving and reading', () => {
    const fresh = { style: 'simple' as const, source: 'brouter' as const, points: loop(), distanceM: 10230, ascentM: 310, footStartM: 1800 };
    const saved = sessionRouteFrom('ps1', fresh, '2026-11-25');
    expect(saved.footStartM).toBe(1800);
    const back = readSessionRoute(JSON.parse(JSON.stringify(saved)))!;
    expect(footStartLine(back)).toBe(footStartLine(fresh));
    expect(footStartLine(back)).toMatch(/^Begint bij de voet van de helling/);
    expect(footStartLine({ footStartM: 20 })).toMatch(/: 1 minuut lopen of 1 minuut rijden\.$/);
    // Without a foot no line, and an older route without the field reads the same.
    expect(footStartLine(route('ps1'))).toBeUndefined();
    expect('footStartM' in readSessionRoute(JSON.parse(JSON.stringify(route('ps1'))))!).toBe(false);
  });
});

describe('routeOfSession', () => {
  const r = route('ps1');

  it('moving to another day: the route stays', () => {
    const before = [session('ps1', '2026-11-28')];
    const { sessions } = applyPlanChangeItems([{ plannedSessionId: 'ps1', action: 'move', fromDate: '2026-11-28', toDate: '2026-11-29' }], before, () => 'x');
    const moved = sessions.find((s) => s.id === 'ps1')!;
    expect(moved.scheduledDate).toBe('2026-11-29');
    expect(routeOfSession(moved, [r])).toEqual(r);
  });

  it('Ongedaan maken of a move: the old row comes back and keeps the route', () => {
    const was = session('ps1', '2026-11-28');
    const { sessions } = applyPlanChangeItems([{ plannedSessionId: 'ps1', action: 'move', fromDate: '2026-11-28', toDate: '2026-11-29' }], [was], () => 'x');
    expect(sessions[0].scheduledDate).toBe('2026-11-29');
    // Undo writes the row from before the move: the same id.
    expect(routeOfSession(was, [r])).toEqual(r);
  });

  it('swapping: every route goes along with its own training', () => {
    const a = session('psA', '2026-11-26');
    const b = session('psB', '2026-11-28', { templateId: 'tpl_easy_run' });
    const rb = route('psB');
    const { sessions } = applyPlanChangeItems([
      { plannedSessionId: 'psA', action: 'swap', fromDate: '2026-11-26', toDate: '2026-11-28', pairedWithSessionId: 'psB' },
      { plannedSessionId: 'psB', action: 'swap', fromDate: '2026-11-28', toDate: '2026-11-26', pairedWithSessionId: 'psA' },
    ], [a, b], () => 'x');
    const na = sessions.find((s) => s.id === 'psA')!;
    const nb = sessions.find((s) => s.id === 'psB')!;
    expect(na.scheduledDate).toBe('2026-11-28');
    expect(routeOfSession(na, [route('psA'), rb])?.plannedSessionId).toBe('psA');
    expect(routeOfSession(nb, [route('psA'), rb])?.plannedSessionId).toBe('psB');
  });

  it('skipped: no route to see, Toch doen brings it back', () => {
    const skipped = session('ps1', '2026-11-28', { status: 'skipped' });
    expect(routeOfSession(skipped, [r])).toBeUndefined();
    expect(routeOfSession({ ...skipped, status: 'planned' }, [r])).toEqual(r);
    // Tidying keeps the route of a skipped row.
    expect(routesOfSessions([r], [skipped])).toEqual([r]);
  });

  it('catching up: the new row reads the route of the earlier row', () => {
    const old = session('ps1', '2026-11-24');
    const { skipped, added } = catchUpRows(old, '2026-11-27', { by: 'user', at: '2026-11-25T08:00:00Z' }, 'ps2');
    expect(routeOfSession(skipped, [r])).toBeUndefined();
    expect(routeOfSession(added, [r])).toEqual(r);
    // Choosing another route on the new row replaces the old one; deleting removes both.
    const other = { ...route('ps2'), style: 'simple' as const };
    const chosen = withSessionRoute([r], added, other);
    expect(chosen).toHaveLength(1);
    expect(routeOfSession(added, chosen)?.style).toBe('simple');
    expect(withoutSessionRoute(chosen, added)).toEqual([]);
    expect(withoutSessionRoute([r], added)).toEqual([]);
  });

  it('a catch-up of a catch-up shows the route of the original row', () => {
    const first = session('ps1', '2026-11-24');
    const one = catchUpRows(first, '2026-11-26', { by: 'user', at: '2026-11-25T08:00:00Z' }, 'ps2');
    const two = catchUpRows(one.added, '2026-11-28', { by: 'user', at: '2026-11-27T08:00:00Z' }, 'ps3');
    const all = [one.skipped, one.added, two.skipped, two.added];
    // With the list it follows the chain, without only one step.
    expect(routeOfSession(two.added, [r], all)).toEqual(r);
    expect(routeOfSession(two.added, [r])).toBeUndefined();
    // Skipped stays without a route, and choosing on the last replaces the original's.
    expect(routeOfSession(two.skipped, [r], all)).toBeUndefined();
    const other = { ...route('ps3'), style: 'simple' as const };
    const chosen = withSessionRoute([r], two.added, other, all);
    expect(chosen.map((x) => x.plannedSessionId)).toEqual(['ps3']);
    expect(withoutSessionRoute([r], two.added, all)).toEqual([]);
  });

  it('a loop in the data does not trap the chain', () => {
    const a = { ...session('a', '2026-11-24'), catchUp: { fromId: 'b', fromDate: '2026-11-23' } };
    const b = { ...session('b', '2026-11-25'), catchUp: { fromId: 'a', fromDate: '2026-11-24' } };
    expect(routeOfSession(a, [], [a, b])).toBeUndefined();
  });

  it('the week laid out again: the same training on another day keeps its id and so its route', () => {
    const stored = [session('ps1', '2026-11-28')];
    const after = [session('fresh', '2026-11-29')];
    const diff = weekDiff(stored, after, '2026-11-23');
    expect(diff.writes[0].id).toBe('ps1');
    expect(routeOfSession(diff.writes[0], [r])).toEqual(r);
  });

  it('removed by the planning: the route goes too', () => {
    const keep = route('ps2');
    expect(routesOfSessions([r, keep], [session('ps2', '2026-11-29')])).toEqual([keep]);
  });

  it('cleaning up knows the chain of a catch-up: if the earlier row is gone, its route stays for the catch-up', () => {
    const first = session('ps1', '2026-11-24');
    const one = catchUpRows(first, '2026-11-26', { by: 'user', at: '2026-11-25T08:00:00Z' }, 'ps2');
    const gone = route('weg');
    // The old row is gone but the catch-up reads its route, so it stays; a real orphan does not.
    const kept = routesOfSessions([r, gone], [one.added]);
    expect(kept).toEqual([r]);
    expect(routeOfSession(one.added, kept, [one.added])).toEqual(r);
    // A skipped catch-up holds the chain too.
    const skippedCatchUp: PlannedSession = { ...one.added, status: 'skipped' };
    expect(routesOfSessions([r], [skippedCatchUp])).toEqual([r]);
  });

  it('cleaning up keeps exactly what the chain still reaches, also with a catch-up of a catch-up', () => {
    const first = session('ps1', '2026-11-24');
    const one = catchUpRows(first, '2026-11-26', { by: 'user', at: '2026-11-25T08:00:00Z' }, 'ps2');
    const two = catchUpRows(one.added, '2026-11-28', { by: 'user', at: '2026-11-27T08:00:00Z' }, 'ps3');
    // The whole chain still there: the original's route stays.
    expect(routesOfSessions([r], [two.added, one.added])).toEqual([r]);
    // With the middle row gone too the original route is an orphan.
    expect(routesOfSessions([r, route('ps2')], [two.added]).map((x) => x.plannedSessionId)).toEqual(['ps2']);
    // A cycle in the data ends.
    const a = { ...session('a', '2026-11-24'), catchUp: { fromId: 'b', fromDate: '2026-11-23' } };
    expect(routesOfSessions([route('b'), route('c')], [a]).map((x) => x.plannedSessionId)).toEqual(['b']);
  });

  it('the day itself: the same route, without a search', () => {
    const today = session('ps1', '2026-11-25');
    expect(routeOfSession(today, [r])?.points.length).toBe(r.points.length);
  });
});

describe('mergeSessionRoutes', () => {
  it('the file wins for the same training, the rest of the device stays; without a field everything stays', () => {
    const device = [route('ps1'), route('ps2')];
    const file = [{ ...route('ps2'), style: 'simple' as const }];
    const merged = mergeSessionRoutes(device, file);
    expect(merged.map((r) => [r.plannedSessionId, r.style])).toEqual([['ps1', 'adventure'], ['ps2', 'simple']]);
    expect(mergeSessionRoutes(device, undefined)).toEqual(device);
  });
});

describe('the climb of a saved route', () => {
  const route = { distanceM: 5000, ascentM: 32 };
  it('uses the words of the proposal for a nearly flat loop', () => {
    expect(sessionRouteFacts(route)).toBe('5,0 km, vrijwel vlak');
    expect(sessionRouteFacts(route, { distanceKm: 5, ascentM: 0 })).toBe('5,0 km, vrijwel vlak');
  });
  it('shows the number, rounded like the proposal, when the training asks climb', () => {
    expect(sessionRouteFacts(route, { distanceKm: 5, ascentM: 200 })).toBe('5,0 km, 30 hoogtemeters');
    expect(sessionRouteFacts({ distanceM: 5000, ascentM: 312 })).toBe('5,0 km, 310 hoogtemeters');
  });
});

describe('a found loop against the kept one', () => {
  const kept = { style: 'adventure' as const, distanceM: 6400, ascentM: 40 };

  it('is the same when kind, length and climb are, as they were rounded when it was kept', () => {
    expect(sameAsKept({ style: 'adventure', distanceM: 6400.4, ascentM: 39.6 }, kept)).toBe(true);
  });

  it('is another one with another kind, length or climb', () => {
    expect(sameAsKept({ ...kept, style: 'simple' }, kept)).toBe(false);
    expect(sameAsKept({ ...kept, distanceM: 6500 }, kept)).toBe(false);
    expect(sameAsKept({ ...kept, ascentM: 60 }, kept)).toBe(false);
  });
});
