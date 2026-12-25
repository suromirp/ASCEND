// Valhalla (the public service of FOSSGIS), the second source of the route planner, without a key or an account. With
// `elevation_interval` the height along the line comes in the same answer. Only points go out, never a name. Never
// throws. Map data from OpenStreetMap (ODbL).

import type { AvoidArea, RouteAnswer, RouteFn, RoutePoint } from '../models/route';
import type { NamedTurn, PathAnswer, PathPoint, TurnHint } from '../models/turnCue';
import { ROUTE_TIMEOUT_MS, parseJson, refusal, requestText } from './routing';

const VALHALLA_HOST = 'https://valhalla1.openstreetmap.de';
const VALHALLA_URL = `${VALHALLA_HOST}/route`;
const ELEVATION_INTERVAL_M = 30;
// Below 1 a footpath is cheaper than the road; the default is 1.
const VALHALLA_WALKWAY_FACTOR = 0.8;

const c5 = (v: number) => Math.round(v * 100_000) / 100_000;
const RAD = Math.PI / 180;

// A circle as a closed octagon of [lon, lat], because Valhalla avoids an area with `exclude_polygons`. The octagon lies
// around the circle (radius divided by cos 22.5 degrees), so that a loop that avoids it always passes the check on the
// circle (engine/route/routeAdjust.ts#crossesArea).
function avoidPolygon(a: AvoidArea): [number, number][] {
  const ring: [number, number][] = [];
  const r = a.radiusM / Math.cos(Math.PI / 8);
  for (let i = 0; i <= 8; i++) {
    const t = ((i % 8) / 8) * 2 * Math.PI;
    const dLat = (r * Math.cos(t)) / 111_195;
    const dLon = (r * Math.sin(t)) / (111_195 * Math.cos(a.lat * RAD));
    ring.push([c5(a.lon + dLon), c5(a.lat + dLat)]);
  }
  return ring;
}

/** `quiet` avoids big roads. */
export function valhallaUrl(waypoints: RoutePoint[], avoid: AvoidArea[] = [], quiet = true): string {
  const body = {
    locations: waypoints.map((p) => ({ lat: c5(p.lat), lon: c5(p.lon) })), costing: 'pedestrian', directions_type: 'none', elevation_interval: ELEVATION_INTERVAL_M,
    // Valhalla has no kind of road to avoid for pedestrians, but it does have a lower price for paths.
    ...(quiet ? { costing_options: { pedestrian: { walkway_factor: VALHALLA_WALKWAY_FACTOR } } } : {}),
    ...(avoid.length > 0 ? { exclude_polygons: avoid.map(avoidPolygon) } : {}),
  };
  return `${VALHALLA_URL}?json=${encodeURIComponent(JSON.stringify(body))}`;
}

/** A polyline with six decimals. */
export function decodePolyline6(encoded: string): RoutePoint[] {
  const points: RoutePoint[] = [];
  let i = 0;
  let lat = 0;
  let lon = 0;
  const next = (): number | undefined => {
    let result = 0;
    let shift = 0;
    for (;;) {
      if (i >= encoded.length) return undefined;
      const b = encoded.charCodeAt(i++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
      if (b < 0x20) break;
    }
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (i < encoded.length) {
    const dLat = next();
    const dLon = next();
    if (dLat === undefined || dLon === undefined) break;
    lat += dLat;
    lon += dLon;
    points.push({ lat: lat / 1e6, lon: lon / 1e6 });
  }
  return points;
}

function meters(a: RoutePoint, b: RoutePoint): number {
  const x = (b.lon - a.lon) * RAD * Math.cos(((a.lat + b.lat) / 2) * RAD);
  const y = (b.lat - a.lat) * RAD;
  return Math.sqrt(x * x + y * y) * 6_371_000;
}

/**
 * The heights stand every `interval` metres along the line; each point gets the height at its distance, on a straight
 * line between two readings.
 */
export function spreadElevation(points: RoutePoint[], heights: number[], interval = ELEVATION_INTERVAL_M): RoutePoint[] {
  if (heights.length === 0) return points;
  let along = 0;
  return points.map((p, i) => {
    if (i > 0) along += meters(points[i - 1], p);
    const at = Math.min(heights.length - 1, along / interval);
    const lo = Math.floor(at);
    const hi = Math.min(heights.length - 1, lo + 1);
    return { ...p, ele: heights[lo] + (heights[hi] - heights[lo]) * (at - lo) };
  });
}

/** The other way round of `decodePolyline6`. */
export function encodePolyline6(points: readonly RoutePoint[]): string {
  let out = '';
  const put = (step: number) => {
    let v = step < 0 ? ~(step << 1) : step << 1;
    while (v >= 0x20) {
      out += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
      v >>= 5;
    }
    out += String.fromCharCode(v + 63);
  };
  let lat = 0;
  let lon = 0;
  for (const p of points) {
    const nextLat = Math.round(p.lat * 1e6);
    const nextLon = Math.round(p.lon * 1e6);
    put(nextLat - lat);
    put(nextLon - lon);
    lat = nextLat;
    lon = nextLon;
  }
  return out;
}

/** All legs in a row; undefined when the shape is wrong. */
export function mapValhalla(raw: unknown): RoutePoint[] | undefined {
  const legs = (raw as { trip?: { legs?: unknown } } | null)?.trip?.legs;
  if (!Array.isArray(legs) || legs.length === 0) return undefined;
  const points: RoutePoint[] = [];
  for (const leg of legs as { shape?: unknown; elevation?: unknown }[]) {
    if (typeof leg?.shape !== 'string') return undefined;
    const heights = Array.isArray(leg.elevation) && leg.elevation.every((v) => typeof v === 'number' && Number.isFinite(v)) ? (leg.elevation as number[]) : [];
    const part = spreadElevation(decodePolyline6(leg.shape), heights);
    points.push(...(points.length > 0 ? part.slice(1) : part));
  }
  return points.length >= 2 ? points : undefined;
}

export function valhallaRoute(options: { fetchImpl?: typeof fetch; timeoutMs?: number; quiet?: boolean } = {}): RouteFn {
  return async (waypoints, routeOptions): Promise<RouteAnswer> => {
    if (waypoints.length < 2) return { ok: false, reason: 'error' };
    const answer = await requestText(valhallaUrl(waypoints, routeOptions?.avoid, options.quiet ?? true), options.timeoutMs ?? ROUTE_TIMEOUT_MS, options.fetchImpl ?? fetch, { headers: { Accept: 'application/json' } });
    if (typeof answer === 'string') return { ok: false, reason: answer };
    const raw = parseJson(answer.text);
    if (answer.status !== 200) {
      // 171: no path near a point.
      return { ok: false, reason: (raw as { error_code?: unknown } | undefined)?.error_code === 171 ? 'unmapped' : 'error' };
    }
    const points = mapValhalla(raw);
    return points ? { ok: true, line: { source: 'valhalla', points } } : { ok: false, reason: 'error' };
  };
}

// The kinds of Valhalla that hold a choice of side. A slight turn is named only where the way ahead is not plain, so it
// counts as a fork. Steps, a lift or a way into a building say nothing of a side; their angle does.
const MANEUVER_KINDS: Record<number, Pick<TurnHint, 'kind' | 'side'>> = {
  9: { kind: 'keep', side: 'right' },
  10: { kind: 'turn', side: 'right' },
  11: { kind: 'turn', side: 'right' },
  12: { kind: 'around' },
  13: { kind: 'around' },
  14: { kind: 'turn', side: 'left' },
  15: { kind: 'turn', side: 'left' },
  16: { kind: 'keep', side: 'left' },
  18: { kind: 'keep', side: 'right' },
  19: { kind: 'keep', side: 'left' },
  20: { kind: 'keep', side: 'right' },
  21: { kind: 'keep', side: 'left' },
  23: { kind: 'keep', side: 'right' },
  24: { kind: 'keep', side: 'left' },
  26: { kind: 'roundabout' },
};
const FIRST_WAY_IN = 39;
const LAST_WAY_IN = 43;
const ROUNDABOUT_IN = 26;
const ROUNDABOUT_OUT = 27;

const finite = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
// Left is negative.
const turned = (before: unknown, after: unknown): number => (((finite(after) ?? 0) - (finite(before) ?? 0) + 540) % 360) - 180;

interface Maneuver {
  type?: unknown;
  begin_shape_index?: unknown;
  bearing_before?: unknown;
  bearing_after?: unknown;
  length?: unknown;
}

interface TracedTrip {
  legs?: { maneuvers?: unknown; shape?: unknown }[];
}

/**
 * The turns of an answer with maneuvers; undefined when the shape is wrong. Where Valhalla loses the way it goes on in
 * `alternates`, so the turns of every part count.
 */
export function mapManeuvers(raw: unknown): NamedTurn[] | undefined {
  const { trip, alternates } = (raw ?? {}) as { trip?: TracedTrip; alternates?: { trip?: TracedTrip }[] };
  if (!Array.isArray(trip?.legs)) return undefined;
  const parts = [trip, ...(Array.isArray(alternates) ? alternates.map((a) => a?.trip) : [])];
  const turns: NamedTurn[] = [];
  let partM = 0;
  for (const [part, leg] of parts.flatMap((p) => p?.legs ?? []).entries()) {
    if (!Array.isArray(leg?.maneuvers) || typeof leg.shape !== 'string') return undefined;
    const points = decodePolyline6(leg.shape);
    const maneuvers = leg.maneuvers as (Maneuver | null)[];
    for (const [i, m] of maneuvers.entries()) {
      const type = finite(m?.type);
      const point = points[finite(m?.begin_shape_index) ?? -1];
      if (!m || type === undefined || !point) return undefined;
      const next = maneuvers[i + 1];
      const angle = turned(m.bearing_before, type === ROUNDABOUT_IN && next?.type === ROUNDABOUT_OUT ? next.bearing_after : m.bearing_after);
      const wayIn = type >= FIRST_WAY_IN && type <= LAST_WAY_IN;
      const kind: Pick<TurnHint, 'kind' | 'side'> | undefined = wayIn ? { kind: 'turn', side: angle < 0 ? 'left' : 'right' } : MANEUVER_KINDS[type];
      const lengthM = (finite(m.length) ?? 0) * 1000;
      if (kind) turns.push({ lat: point.lat, lon: point.lon, ...kind, angle, heading: finite(m.bearing_before) ?? 0, lengthM: type === ROUNDABOUT_IN ? lengthM : 0, part, partM });
      partM += lengthM;
    }
  }
  return turns;
}

// Another way counts when it is not right behind you. Also a cycleway or a road that Valhalla keeps walkers off: you see
// it, and so you have a choice.
const BEHIND_DEG = 150;

interface Edge {
  end_heading?: unknown;
  begin_shape_index?: unknown;
  end_shape_index?: unknown;
  end_node?: { intersecting_edges?: { begin_heading?: unknown }[] };
}

/** The points of the paths under a line; undefined when the shape is wrong. */
export function mapPathPoints(raw: unknown): PathPoint[] | undefined {
  const { edges, shape } = (raw ?? {}) as { edges?: unknown; shape?: unknown };
  if (!Array.isArray(edges) || typeof shape !== 'string') return undefined;
  const points = decodePolyline6(shape);
  const found: PathPoint[] = [];
  const all = edges as (Edge | null)[];
  for (const [k, edge] of all.entries()) {
    const begin = finite(edge?.begin_shape_index);
    const end = finite(edge?.end_shape_index);
    if (!edge || begin === undefined || end === undefined || !points[begin] || !points[end]) return undefined;
    const others = edge.end_node?.intersecting_edges;
    // Before and after a gap nothing is told about other ways.
    const lostBefore = begin !== finite(all[k - 1]?.end_shape_index);
    const lostAfter = end !== finite(all[k + 1]?.begin_shape_index);
    const choice = Array.isArray(others) && others.some((o) => Math.abs(turned(edge.end_heading, o.begin_heading)) < BEHIND_DEG);
    for (let i = begin; i <= end; i++) found.push({ lat: points[i].lat, lon: points[i].lon, choice: i === end ? choice || lostAfter : i === begin && lostBefore, joined: i > begin });
  }
  return found;
}

interface AskOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

// The loop itself goes out and is laid on the paths, so there are no points in between that could send it there and
// back. Without a content type of its own the browser asks no permission first, which saves a request.
async function askAlong<T>(what: 'trace_route' | 'trace_attributes', loop: readonly RoutePoint[], more: object, map: (raw: unknown) => T[] | undefined, options: AskOptions): Promise<PathAnswer<T>> {
  if (loop.length < 2) return { ok: false, reason: 'none' };
  const body = JSON.stringify({ encoded_polyline: encodePolyline6(loop), costing: 'pedestrian', shape_match: 'map_snap', ...more });
  const answer = await requestText(`${VALHALLA_HOST}/${what}`, options.timeoutMs ?? ROUTE_TIMEOUT_MS, options.fetchImpl ?? fetch, { method: 'POST', headers: { Accept: 'application/json' }, body });
  if (typeof answer === 'string') return { ok: false, reason: answer === 'offline' ? 'offline' : 'busy' };
  if (answer.status !== 200) return refusal(answer.status);
  const found = map(parseJson(answer.text));
  return found ? { ok: true, found } : { ok: false, reason: 'none' };
}

/** The turns Valhalla names along a loop that is already there. Never throws. */
export const valhallaTurns = (loop: readonly RoutePoint[], options: AskOptions = {}): Promise<PathAnswer<NamedTurn>> => askAlong('trace_route', loop, {}, mapManeuvers, options);

const PATH_FIELDS = ['shape', 'edge.end_heading', 'edge.begin_shape_index', 'edge.end_shape_index', 'node.intersecting_edge.begin_heading'];

/** The paths under that loop, with every place where another way goes on. Never throws. */
export const valhallaPaths = (loop: readonly RoutePoint[], options: AskOptions = {}): Promise<PathAnswer<PathPoint>> => askAlong('trace_attributes', loop, { filters: { action: 'include', attributes: PATH_FIELDS } }, mapPathPoints, options);
