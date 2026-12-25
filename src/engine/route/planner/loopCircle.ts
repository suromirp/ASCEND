import type { TerrainFeature } from '../../../models/nearbyTerrain';
import type { RoutePoint, RouteTarget } from '../../../models/route';
import { insideAny } from '../routeAdjust';
import { metersBetween, offsetPoint } from '../routeGeometry';
import { type Via, NEAR_START_M } from './loopVias';
import { DETOUR, usableHill, knownHill, unknownHill } from './searchSteps';
import { type PlanInput, MIN_ASCENT_TARGET_M } from './planInput';

// Directions without a map, in this order (0 is north).
export const LOOP_DIRECTIONS = [0, 120, 240] as const;
// How far from the circle centre a map path counts for a direction (share of the radius).
const DIRECTION_REACH = 1.35;

// Three points on a circle through the start, centred towards `heading`.
export function loopRing(start: RoutePoint, distanceM: number, heading: number): Via[] {
  const radius = distanceM / (2 * Math.PI * DETOUR);
  const centre = offsetPoint(start, heading, radius);
  return [-90, 0, 90].map((turn) => {
    const angle = (heading + turn + 360) % 360;
    return { ...offsetPoint(centre, angle, radius), hill: false, value: 1, angle, pad: true as const };
  });
}

// Direction order: with a map the one with most paths and hills first (ties keep the fixed
// order).
export function loopDirections(input: Pick<PlanInput, 'start' | 'target' | 'terrain'>): number[] {
  const paths = (input.terrain?.features ?? []).filter((f) => f.kind === 'dirt_path' || (!input.target.flat && usableHill(f)));
  if (paths.length === 0) return [...LOOP_DIRECTIONS];
  const radius = (input.target.distanceKm * 1000) / (2 * Math.PI * DETOUR);
  const count = (heading: number) => {
    const centre = offsetPoint(input.start, heading, radius);
    return paths.filter((f) => metersBetween(centre, f) <= radius * DIRECTION_REACH).length;
  };
  return LOOP_DIRECTIONS.map((heading, order) => ({ heading, order, n: count(heading) }))
    .sort((a, b) => b.n - a.n || a.order - b.order)
    .map((d) => d.heading);
}

// How far the map may move a circle point, as a share of the radius.
export const LOOP_PULL = 0.35;
// The training asks ascent: then a hill pulls before a path.
export const asksAscent = (target: RouteTarget): boolean => target.ascentM >= MIN_ASCENT_TARGET_M && !target.flat;

// The map pulls, it does not decide: each circle point moves to the nearest path or hill within
// LOOP_PULL times the radius (hill first when ascent is asked, only paths when flat). No two
// points take the same feature. Whether a path goes through is left to the router and pruning.
export function pulledRing(ring: Via[], input: Pick<PlanInput, 'start' | 'target' | 'terrain' | 'avoid'>, radius: number): Via[] {
  const flat = !!input.target.flat;
  const features = (input.terrain?.features ?? []).filter((f) => (f.kind === 'dirt_path' || (!flat && usableHill(f))) && metersBetween(input.start, f) >= NEAR_START_M && !insideAny(f, input.avoid));
  if (features.length === 0) return ring;
  const climb = asksAscent(input.target);
  const used: TerrainFeature[] = [];
  return ring.map((v) => {
    const near = features.filter((f) => !used.includes(f) && metersBetween(v, f) <= radius * LOOP_PULL);
    const hills = near.filter(usableHill);
    const pool = climb && hills.length > 0 ? hills : near;
    if (pool.length === 0) return v;
    const pick = [...pool].sort((a, b) => metersBetween(v, a) - metersBetween(v, b) || a.lat - b.lat || a.lon - b.lon)[0];
    used.push(pick);
    return { lat: pick.lat, lon: pick.lon, hill: knownHill(pick), value: knownHill(pick) ? 2 + (pick.heightM as number) / 20 : unknownHill(pick) ? 1.5 : 1, angle: v.angle };
  });
}
