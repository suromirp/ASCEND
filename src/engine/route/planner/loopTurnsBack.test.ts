// A round loop with dead ends, as a planner gives it where one crossing leads into two streets that end. Made up.

import { expect, it, vi } from 'vitest';
import type { RouteFn, RoutePoint } from '../../../models/route';
import { firstLoop } from './firstLoop';
import { plansWithPriority, proposeRoutes } from './proposeRoutes';
import { deadEnds, lineLength, offsetPoint } from '../routeGeometry';

const START: RoutePoint = { lat: 52.1, lon: 5.9 };
const at = (east: number, north: number) => offsetPoint(offsetPoint(START, 90, east), 0, north);
const path = (...corners: [number, number][]) =>
  corners.flatMap(([e, n], i) => (i === 0 ? [at(e, n)] : Array.from({ length: 50 }, (_, k) => at(corners[i - 1][0] + ((e - corners[i - 1][0]) * (k + 1)) / 50, corners[i - 1][1] + ((n - corners[i - 1][1]) * (k + 1)) / 50))));
// Without its two dead ends of a kilometre each only 2 of 6 km are left.
const SPURS = path([0, 0], [0, 500], [-1000, 500], [0, 500], [700, 1214], [0, 500], [500, 500], [500, 0], [0, 0]);
const ROAD = path([0, 0], [0, -3000]);
const route = (simple: boolean): RouteFn => async (vias) =>
  vias.length > 3 ? { ok: true, line: { source: 'brouter', points: SPURS } } : simple ? { ok: true, line: { source: 'brouter', points: ROAD } } : { ok: false, reason: 'nothing' as never };
const target = { distanceKm: 6, ascentM: 0, hillRepeats: false };

it('never offers it as a loop when out and back is there, also not as the first one on the screen', async () => {
  expect(deadEnds(SPURS)).toHaveLength(2);
  expect(lineLength(SPURS)).toBeCloseTo(6000, -2);
  const onLoop = vi.fn();
  const plans = await proposeRoutes({ start: START, target, onLoop, loop: { priority: 'distance' } }, route(true));
  expect(plans.adventure.ok).toBe(false);
  expect(plans.simple.ok && plans.simple.proposal.distanceM).toBeCloseTo(6000, -2);
  expect(onLoop.mock.calls.filter(([style]) => style === 'adventure')).toEqual([]);
  expect(plansWithPriority(plans, 'ascent', target).adventure.ok).toBe(false);
  expect(plans.simple.ok && firstLoop(plans, 'simple', target)).toBe('simple');
});

it('stays when it has the climb that was asked and out and back has not', async () => {
  const hilly: RouteFn = async (vias) => ({ ok: true, line: { source: 'brouter', points: (vias.length > 3 ? SPURS : ROAD).map((p, i) => ({ ...p, ele: vias.length > 3 ? Math.abs((i % 100) - 50) : 0 })) } });
  const plans = await proposeRoutes({ start: START, target: { ...target, ascentM: 120 } }, hilly);
  expect(plans.adventure.ok && plans.adventure.proposal.deadEnds).toBe(2);
});

it('stays when there is nothing else, and says that it goes there and back', async () => {
  const plans = await proposeRoutes({ start: START, target }, route(false));
  expect(plans.adventure.ok && plans.adventure.proposal.deadEnds).toBe(2);
});
