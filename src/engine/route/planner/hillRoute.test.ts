import { describe, expect, it } from 'vitest';
import type { HillSpot, RouteFn, RoutePoint, RouteProposal, RouteTarget } from '../../../models/route';
import { hillChoiceRows, hillLimit, resolveHillKind } from '../hillChoice';
import { densify } from '../tileHeights';
import { trayFacts } from '../startTray';
import { metersBetween } from '../routeGeometry';
import { firstLoop } from './firstLoop';
import { searchTarget } from '../routeAdjust';
import { stepFits, stepFromShown } from '../loopStep';
import { passesAt, proposeHillRoutes, twoHillRoutes } from './hillRoute';
import { plansWithHill, proposeRoutes } from './proposeRoutes';
import { askedSize, loopSize } from './runTime';

// A made-up hill in the sea, in metres around its top: three ways up of 40 m, the second one steep, and a path around
// the foot. The planner goes straight from point to point.
const TOP = { lat: 54, lon: 4 };
const LAT_M = 1 / 111_195;
const LON_M = LAT_M / Math.cos((54 * Math.PI) / 180);
const HIGH_M = 40;
const at = (x: number, y: number): RoutePoint => ({ lat: TOP.lat + y * LAT_M, lon: TOP.lon + x * LON_M });
const FEET = [at(-600, 0), at(-100, 400), at(500, 450)];
const hill: HillSpot = { top: at(0, 0), feet: FEET };
// From each foot the ground goes up evenly to the top; away from those ways it is flat.
const ground = (p: RoutePoint): number => {
  const foot = FEET.find((f) => {
    const [a, b, c] = [metersBetween(f, p), metersBetween(p, hill.top), metersBetween(f, hill.top)];
    return a + b < c + 2;
  });
  return foot ? HIGH_M * (1 - metersBetween(p, hill.top) / metersBetween(foot, hill.top)) : 0;
};
const calls: RoutePoint[][] = [];
const route: RouteFn = async (points) => {
  calls.push(points);
  return { ok: true, line: { source: 'brouter', points: densify(points).map((p) => ({ lat: p.lat, lon: p.lon, ele: 10 + ground(p) })), height: { source: 'ahn', kind: 'lidar' } } };
};
const target = (over: Partial<RouteTarget> = {}): RouteTarget => ({ distanceKm: 7.5, ascentM: 400, hillRepeats: false, overLimit: 0.03, run: { paceSecKm: 467, flatKm: 9, minutes: 70 }, ...over });
const routes = (t = target(), over: { start?: RoutePoint; hill?: HillSpot; route?: RouteFn } = {}) => proposeHillRoutes({ start: over.start ?? FEET[0], target: t, anchor: true, hill: over.hill ?? hill }, over.route ?? route);

describe('a route over the hill you start at', () => {
  it('fills the time of the training, from the start back to the start, and asks the planner once', async () => {
    calls.length = 0;
    const both = (await routes())!;
    expect(calls).toHaveLength(1);
    for (const p of [both.varied, both.steepest]) {
      const share = loopSize(p, target()) / askedSize(target());
      expect(share).toBeGreaterThan(0.9);
      expect(share).toBeLessThanOrEqual(1.031);
      expect(metersBetween(p.points[0], FEET[0])).toBeLessThan(5);
      expect(metersBetween(p.points.at(-1)!, FEET[0])).toBeLessThan(5);
      // Every time up is a real one: the counted climb is the hill that many times, and a bump on the way along the foot.
      expect(p.ascentM).toBeGreaterThan((p.repeats! - 0.3) * HIGH_M);
      expect(p.ascentM).toBeLessThan((p.repeats! + 0.8) * HIGH_M);
      expect(p.hill!.sides.reduce((n, s) => n + s.times, 0)).toBe(p.repeats);
      expect(p.deadEnds).toBeUndefined();
    }
  });
  it('varied uses every side, steepest keeps to the one with the most climb and gives more of it', async () => {
    const { varied, steepest } = (await routes())!;
    expect(varied.hill!.sides).toHaveLength(3);
    // The way up at the start, and from then on the short steep side.
    expect(steepest.hill!.sides.map((s) => s.times)).toEqual([1, steepest.repeats! - 1]);
    expect(steepest.ascentM).toBeGreaterThan(varied.ascentM * 1.05);
    expect(varied.hill!.most).toBe(steepest.ascentM);
    expect(metersBetween(steepest.hill!.sides[1].at, at(-50, 200))).toBeLessThan(15);
  });
  it('never climbs more than the training asks, and drops out when that leaves most of the time empty', async () => {
    const some = (await routes(target({ ascentM: 250 })))!;
    expect(some.steepest.ascentM).toBeLessThanOrEqual(275);
    expect(await routes(target({ ascentM: 60 }))).toBeUndefined();
  });
  it('after Korter or Langer the time counts and not the climb', async () => {
    const t = target({ ascentM: 100, run: { paceSecKm: 467, flatKm: 6, minutes: 70, moved: true } });
    const both = (await routes(t))!;
    expect(loopSize(both.varied, t) / 6000).toBeGreaterThan(0.85);
    expect(both.varied.ascentM).toBeGreaterThan(110);
  });
  it('a start beside the path is where the route begins and ends, never in between', async () => {
    const start = at(-600, 90);
    // The planner begins on the path, as the real one does.
    const snaps: RouteFn = (points, o) => route([FEET[0], ...points.slice(1)].map((p) => (metersBetween(p, start) < 1 ? FEET[0] : p)), o);
    const both = (await routes(target(), { start, route: snaps }))!;
    for (const p of [both.varied, both.steepest]) {
      const here = p.points.flatMap((q, i) => (metersBetween(q, start) < 20 ? [i] : []));
      expect(here).toEqual([0, p.points.length - 1]);
    }
  });
  it('a foot in a stretch you avoid leaves the other ways up', async () => {
    const both = (await proposeHillRoutes({ start: FEET[0], target: target(), anchor: true, hill, avoid: [{ ...FEET[1], radiusM: 120 }] }, route))!;
    expect(both.varied.hill!.sides).toHaveLength(2);
  });
  it('also when it is the nearest foot: the route goes up from the next one; without any foot there is none', async () => {
    const start = at(-900, 0);
    const avoiding = (feet: RoutePoint[]) => proposeHillRoutes({ start, target: target(), anchor: true, hill, avoid: feet.map((f) => ({ ...f, radiusM: 60 })) }, route);
    const both = (await avoiding([FEET[0]]))!;
    expect(both.varied.hill!.sides.length).toBeGreaterThan(0);
    for (const p of [both.varied, both.steepest]) expect(p.points.every((q) => metersBetween(q, FEET[0]) > 60)).toBe(true);
    expect(await avoiding(FEET)).toBeUndefined();
  });
  it('says no most when the number of times up is the limit and not the time', async () => {
    const small: HillSpot = { top: hill.top, feet: [at(-150, 0)] };
    const near: RouteFn = async (points) => ({ ok: true, line: { source: 'brouter', points: densify(points).map((p) => ({ lat: p.lat, lon: p.lon, ele: 20 * (1 - metersBetween(p, hill.top) / 150) })), height: { source: 'ahn', kind: 'lidar' } } });
    const both = (await routes(target({ ascentM: 900, run: { paceSecKm: 467, flatKm: 10, minutes: 78 } }), { start: small.feet[0], hill: small, route: near }))!;
    expect(both.steepest.repeats).toBe(20);
    expect(hillLimit(both.steepest, target({ ascentM: 900 }))).toBeUndefined();
  });
  it('Korter and Langer find a route you notice, on short and long sides', async () => {
    const missed: string[] = [];
    let tried = 0;
    for (const sideM of [200, 400, 600, 900, 1_300]) for (const high of [20, 45]) for (const flatKm of [7, 9, 13]) {
      const feet = [at(-sideM, 0), at(0, sideM * 0.7)];
      const spot: HillSpot = { top: hill.top, feet };
      const up = (p: RoutePoint) => Math.max(0, ...feet.map((f) => { const [a, b, c] = [metersBetween(f, p), metersBetween(p, hill.top), metersBetween(f, hill.top)]; return a + b < c + 2 ? high * (1 - b / c) : 0; }));
      const planner: RouteFn = async (points) => ({ ok: true, line: { source: 'brouter', points: densify(points).map((p) => ({ lat: p.lat, lon: p.lon, ele: 10 + up(p) })), height: { source: 'ahn', kind: 'lidar' } } });
      const training = target({ run: { paceSecKm: 467, flatKm, minutes: Math.round((flatKm * 467) / 60) } });
      const shown = (await routes(training, { start: feet[0], hill: spot, route: planner }))?.varied;
      // At the most times up the app plans there is no longer route.
      if (!shown || shown.repeats === 20) continue;
      for (const dir of ['longer', 'shorter'] as const) {
        tried++;
        const step = stepFromShown(training, 0, dir, shown);
        const t = step.ok ? searchTarget(training, step.deltaKm) : training;
        const found = step.ok ? await routes(t, { start: feet[0], hill: spot, route: planner }) : undefined;
        const from = { sizeM: loopSize(shown, training), trainingM: askedSize(training), target: t, named: 'simple' as const, lean: 'exact' as const, priority: 'ascent' as const };
        if (!found || !stepFits(dir, from, found.varied)) missed.push(`${sideM} m, ${high} m high, ${flatKm} km, ${dir}`);
      }
    }
    expect(tried).toBeGreaterThan(40);
    expect(missed).toEqual([]);
  });
  it('Korter goes on, tap after tap, until two times up are left', async () => {
    const stuck: string[] = [];
    // Twice up a shorter side is no kilometre, and that is no route.
    for (const sideM of [300, 400, 600, 900, 1_300]) for (const flatKm of [7, 9, 13]) {
      const feet = [at(-sideM, 0), at(0, sideM * 0.7)];
      const spot: HillSpot = { top: hill.top, feet };
      const up = (p: RoutePoint) => Math.max(0, ...feet.map((f) => { const [a, b, c] = [metersBetween(f, p), metersBetween(p, hill.top), metersBetween(f, hill.top)]; return a + b < c + 2 ? 33 * (1 - b / c) : 0; }));
      const planner: RouteFn = async (points) => ({ ok: true, line: { source: 'brouter', points: densify(points).map((p) => ({ lat: p.lat, lon: p.lon, ele: 10 + up(p) })), height: { source: 'ahn', kind: 'lidar' } } });
      const training = target({ distanceKm: flatKm - 1.5, run: { paceSecKm: 467, flatKm, minutes: Math.round((flatKm * 467) / 60) } });
      const first = (await routes(training, { start: feet[0], hill: spot, route: planner }))?.varied;
      if (!first) continue;
      let shown: RouteProposal = first;
      let deltaKm = 0;
      while (shown.repeats! > 2) {
        const step = stepFromShown(training, deltaKm, 'shorter', shown);
        if (!step.ok) {
          // No shorter route to ask for: fine for one that is short already, never for a longer one.
          if (shown.distanceM > 2_600) stuck.push(`${sideM} m, ${flatKm} km, refused at ${shown.repeats} times and ${Math.round(shown.distanceM)} m`);
          break;
        }
        const t = searchTarget(training, step.deltaKm);
        const found = await routes(t, { start: feet[0], hill: spot, route: planner });
        const from = { sizeM: loopSize(shown, training), trainingM: askedSize(training), target: t, named: 'simple' as const, lean: 'exact' as const, priority: 'ascent' as const };
        const next = found && [found.varied, found.steepest].find((p) => stepFits('shorter', from, p));
        if (!next) { stuck.push(`${sideM} m, ${flatKm} km, at ${shown.repeats} times`); break; }
        shown = next;
        deltaKm = step.deltaKm;
      }
    }
    expect(stuck).toEqual([]);
  });
  it('one way up gives one route and nothing to choose', async () => {
    const both = (await routes(target(), { hill: { top: hill.top, feet: [FEET[0]] } }))!;
    expect(twoHillRoutes(both)).toBe(false);
    expect(hillChoiceRows({ hill: both }, 'steepest')).toEqual([]);
    expect(both.steepest.repeats).toBeGreaterThan(3);
  });
  it('starts at your own place a little further on, with the way there in the time', async () => {
    const both = (await routes(target(), { start: at(-1000, 0) }))!;
    expect(metersBetween(both.varied.points[0], at(-1000, 0))).toBeLessThan(5);
    expect(loopSize(both.varied, target())).toBeLessThanOrEqual(9000 * 1.031);
  });
  it('is only for a run on time that asks climb and is no hill training', async () => {
    expect(await routes(target({ hillRepeats: true }))).toBeUndefined();
    expect(await routes(target({ ascentM: 0 }))).toBeUndefined();
    expect(await routes(target({ run: undefined, minutes: 180 }))).toBeUndefined();
  });
  it('gives nothing without heights, without an answer and through a stretch you avoid', async () => {
    const bare: RouteFn = async (p) => ({ ok: true, line: { source: 'brouter', points: densify(p).map(({ lat, lon }) => ({ lat, lon })) } });
    expect(await routes(target(), { route: bare })).toBeUndefined();
    expect(await routes(target(), { route: async () => ({ ok: false, reason: 'error' }) })).toBeUndefined();
    expect(await proposeHillRoutes({ start: FEET[0], target: target(), hill, avoid: [{ ...at(-50, 200), radiusM: 60 }] }, route)).toBeUndefined();
  });
});

describe('the hill route among the loops', () => {
  const search = (kind?: 'steepest') => proposeRoutes({ start: FEET[0], target: target(), anchor: true, hill, ...(kind ? { hillKind: kind } : {}), loop: { priority: 'ascent' } }, route);
  it('takes the place of out and back, and both kinds come from one search', async () => {
    const plans = await search();
    expect(plans.simple.ok && plans.simple.proposal.hill?.kind).toBe('varied');
    const other = plansWithHill(plans, 'steepest');
    expect(other.simple.ok && other.simple.proposal.hill?.kind).toBe('steepest');
    expect((await search('steepest')).simple).toEqual(other.simple);
    expect(firstLoop(plans, 'simple', target())).toBe('simple');
  });
  it('is neither amber nor a question: the numbers say what fits', async () => {
    const plans = await search();
    const p = plans.hill!.varied;
    expect(p.notice).toBeUndefined();
    expect(trayFacts(p, target()).climb).toMatchObject({ short: false });
    const limit = hillLimit(p, target())!;
    expect(limit).toMatchObject({ asked: 400, minutes: 70 });
    expect(limit.now).toBeLessThan(limit.most);
    expect(limit.most).toBeLessThan(400);
    expect(hillLimit({ ...p, hill: { ...p.hill!, most: 400 } }, target())).toBeUndefined();
  });
  it('names both with their times up and the climb in tens', async () => {
    const plans = await search();
    const rows = hillChoiceRows(plans, 'varied');
    expect(rows.map((r) => [r.kind, r.picked])).toEqual([['varied', true], ['steepest', false]]);
    expect(rows.every((r) => r.ascentM % 10 === 0 && r.times > 1)).toBe(true);
    expect([resolveHillKind(undefined), resolveHillKind('steepest'), resolveHillKind('x')]).toEqual(['varied', 'steepest', 'varied']);
  });
  it('tells of both before one of them shows early', async () => {
    const heard: string[] = [];
    await proposeRoutes({ start: FEET[0], target: target(), anchor: true, hill, onHill: () => heard.push('both'), onLoop: (_s, p) => heard.push(p.hill?.kind ?? 'other') }, route);
    expect(heard.slice(0, 2)).toEqual(['both', 'varied']);
  });
});

describe('where a line passes its points', () => {
  it('keeps the order on a line that comes back over itself', () => {
    const line = [0, 1, 2, 3, 2, 1, 0, 1, 2].map((x) => at(x * 100, 0));
    expect(passesAt(line, [at(0, 0), at(300, 0), at(100, 0), at(0, 0), at(200, 0)])).toEqual([0, 3, 5, 6, 8]);
  });
});
