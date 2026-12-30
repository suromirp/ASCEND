// BRouter, the first source of the route planner: public, without a key or an account, with the height per point in the
// answer. Only points go out (the caller rounded the start), never a name. Never throws. Map data from OpenStreetMap
// (ODbL).

import type { AvoidArea, RouteAnswer, RouteFn, RoutePoint } from '../models/route';
import type { TurnAnswer, TurnHint } from '../models/turnCue';
import { askPhone, reachesEnds } from './phoneRoutes';
import { ROUTE_TIMEOUT_MS, isOffline, parseJson, refusal, requestText, routeGate, type Gate, type HttpAnswer } from './routing';

const BROUTER_URL = 'https://brouter.de/brouter';
/** The hiking profile, which prefers paths and unpaved ways to the road. */
export const BROUTER_PROFILE = 'hiking-mountain';
// The profile knows `consider_noise`, which makes a way dearer the closer it lies to traffic noise: it keeps a run away
// from big roads and motorway junctions.
const BROUTER_PROFILE_PARAMS = '&profile:consider_noise=1';
// What ASCEND calls a big road in the line at a loop.
const BIG_ROAD = /(^|\s)highway=(motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary|secondary_link)(\s|$)/;

// The surface of a stretch from the same WayTags, without an extra request. A `surface` tag wins; without it the kind
// of way decides. Unknown stays unknown, so there is no verdict.
const PAVED = new Set(['asphalt', 'paved', 'concrete', 'concrete:plates', 'concrete:lanes', 'paving_stones', 'sett', 'cobblestone', 'metal', 'wood', 'bricks', 'tartan', 'rubber']);
const UNPAVED = new Set(['unpaved', 'gravel', 'fine_gravel', 'compacted', 'dirt', 'ground', 'earth', 'grass', 'sand', 'mud', 'pebblestone', 'grass_paver', 'rock', 'woodchips', 'clay', 'salt', 'snow', 'ice']);
const PAVED_WAYS = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'pedestrian', 'footway', 'cycleway', 'steps', 'road', 'platform']);
const UNPAVED_WAYS = new Set(['path', 'bridleway', 'track']);

export function surfaceOfTags(tags: string): 'paved' | 'unpaved' | undefined {
  const get = (key: string) => new RegExp(`(?:^|\\s)${key}=(\\S+)`).exec(tags)?.[1]?.replace(/_link$/, '');
  const surface = get('surface');
  if (surface !== undefined) {
    if (PAVED.has(surface)) return 'paved';
    if (UNPAVED.has(surface)) return 'unpaved';
  }
  const highway = get('highway');
  if (highway === 'track') {
    const grade = get('tracktype');
    return grade === 'grade1' ? 'paved' : 'unpaved';
  }
  if (highway === undefined) return undefined;
  if (UNPAVED_WAYS.has(highway)) return 'unpaved';
  return PAVED_WAYS.has(highway) ? 'paved' : undefined;
}

const GRAVEL = /(?:^|\s)(?:surface=(?:gravel|fine_gravel|compacted|pebblestone)|tracktype=grade2)(?=\s|$)/;

// BRouter straightens a via point: when the route passes within 400 m of it anyway (BRouter's default), it does not
// walk the dead end to the point and back. Between only a start and an end it does nothing. Valhalla has no such
// option.
const BROUTER_VIA_PARAMS = '&profile:correctMisplacedViaPoints=1';

const c5 = (v: number) => (Math.round(v * 100_000) / 100_000).toString();

/** `nogos` is lon,lat,radius in metres, separated by |. `quiet` avoids big roads. */
export function brouterUrl(waypoints: RoutePoint[], profile = BROUTER_PROFILE, avoid: AvoidArea[] = [], quiet = true): string {
  const lonlats = waypoints.map((p) => `${c5(p.lon)},${c5(p.lat)}`).join('|');
  const nogos = avoid.length > 0 ? `&nogos=${avoid.map((a) => `${c5(a.lon)},${c5(a.lat)},${Math.round(a.radiusM)}`).join('|')}` : '';
  return `${BROUTER_URL}?lonlats=${lonlats}${nogos}&profile=${profile}${quiet ? BROUTER_PROFILE_PARAMS : ''}${BROUTER_VIA_PARAMS}&alternativeidx=0&format=geojson`;
}

// In metres, on a flat plane: right to a metre on the short pieces of a route planner.
function metersApart(a: RoutePoint, b: RoutePoint): number {
  const k = Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot((b.lat - a.lat) * 111_195, (b.lon - a.lon) * 111_195 * k);
}

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/**
 * Undefined when the shape is wrong. The table `messages` says per stretch which kind of way it is (WayTags) and where
 * the stretch ends.
 */
export function mapBrouter(raw: unknown): RoutePoint[] | undefined {
  const features = (raw as { features?: unknown } | null)?.features;
  const feature = Array.isArray(features) ? (features[0] as { geometry?: { coordinates?: unknown }; properties?: { messages?: unknown } } | undefined) : undefined;
  const coords = feature?.geometry?.coordinates;
  if (!Array.isArray(coords)) return undefined;
  const points: RoutePoint[] = [];
  for (const c of coords as unknown[]) {
    if (!Array.isArray(c)) return undefined;
    const lon = num(c[0]);
    const lat = num(c[1]);
    if (lon === undefined || lat === undefined) return undefined;
    const ele = num(c[2]);
    points.push(ele === undefined ? { lat, lon } : { lat, lon, ele });
  }
  if (points.length < 2) return undefined;
  markWays(points, feature?.properties?.messages);
  return points;
}

// The rows of `messages` (after the header) hold the longitude and latitude times a million of the end of a stretch,
// and its kind of way. Every point up to that end belongs to the row. When an end matches no point there is no marking:
// better to say nothing than something wrong.
function markWays(points: RoutePoint[], messages: unknown): void {
  if (!Array.isArray(messages) || messages.length < 2 || !Array.isArray(messages[0])) return;
  const head = messages[0] as unknown[];
  const lonAt = head.indexOf('Longitude');
  const latAt = head.indexOf('Latitude');
  const tagsAt = head.indexOf('WayTags');
  const distAt = head.indexOf('Distance');
  if (lonAt < 0 || latAt < 0 || tagsAt < 0) return;
  const step = (i: number) => metersApart(points[i - 1], points[i]);
  const key = (lon: number, lat: number) => `${Math.round(lon * 1e6)},${Math.round(lat * 1e6)}`;
  const flags: boolean[] = new Array(points.length).fill(false);
  const surfaces: ('paved' | 'unpaved' | undefined)[] = new Array(points.length).fill(undefined);
  const gravels: boolean[] = [];
  let from = 1;
  for (const row of messages.slice(1)) {
    if (!Array.isArray(row)) return;
    const lon = Number(row[lonAt]);
    const lat = Number(row[latAt]);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return;
    const end = `${Math.round(lon)},${Math.round(lat)}`;
    // The end of the row is the point at that place where the length of the row fits too, because a line that crosses
    // itself passes the same place earlier. Without a length in the row it is the first match.
    const want = distAt >= 0 ? Number(row[distAt]) : NaN;
    // A row after the last point: the table does not fit the line, so there is no marking.
    if (from >= points.length) return;
    let to = from;
    let walked = step(from);
    for (;;) {
      if (to >= points.length) return;
      if (key(points[to].lon, points[to].lat) === end && (!Number.isFinite(want) || Math.abs(walked - want) <= Math.max(10, want * 0.05))) break;
      to++;
      if (to < points.length) walked += step(to);
    }
    const big = typeof row[tagsAt] === 'string' && BIG_ROAD.test(row[tagsAt] as string);
    const surface = typeof row[tagsAt] === 'string' ? surfaceOfTags(row[tagsAt] as string) : undefined;
    const gravel = surface === 'unpaved' && GRAVEL.test(row[tagsAt] as string);
    for (let i = from; i <= to; i++) {
      flags[i] = big;
      surfaces[i] = surface;
      gravels[i] = gravel;
    }
    from = to + 1;
  }
  flags.forEach((big, i) => {
    if (big) points[i].bigRoad = true;
    const surface = surfaces[i];
    if (surface) points[i].surface = surface;
    if (gravels[i]) points[i].gravel = true;
  });
}

/** "via2-position not mapped in existing datafile": there is no path near that point. */
export function unmappedWaypoint(text: string, count: number): number | undefined {
  const m = /(from|to|via(\d+))-position not mapped/.exec(text);
  if (!m) return undefined;
  if (m[1] === 'from') return 0;
  if (m[1] === 'to') return count - 1;
  return Number(m[2]);
}

function readRoute(answer: HttpAnswer, asked: number): RouteAnswer {
  if (answer.status !== 200) {
    if (/not mapped/.test(answer.text)) return { ok: false, reason: 'unmapped', waypoint: unmappedWaypoint(answer.text, asked) };
    return { ok: false, reason: 'error' };
  }
  const points = mapBrouter(parseJson(answer.text));
  return points ? { ok: true, line: { source: 'brouter', points } } : { ok: false, reason: 'error' };
}

export function brouterRoute(options: { fetchImpl?: typeof fetch; timeoutMs?: number; quiet?: boolean } = {}): RouteFn {
  return async (waypoints, routeOptions): Promise<RouteAnswer> => {
    if (waypoints.length < 2) return { ok: false, reason: 'error' };
    const answer = await requestText(brouterUrl(waypoints, BROUTER_PROFILE, routeOptions?.avoid, options.quiet ?? true), options.timeoutMs ?? ROUTE_TIMEOUT_MS, options.fetchImpl ?? fetch, { headers: { Accept: 'application/json' } });
    return typeof answer === 'string' ? { ok: false, reason: answer } : readRoute(answer, waypoints.length);
  };
}

const questionOf = (url: string) => url.slice(url.indexOf('?') + 1);

/**
 * The same route planner on the phone itself, asked before `online`: no waiting between two questions and nobody to
 * spare. Without internet the reason of the phone holds, because that is the one you can do something about.
 */
export function phoneFirst(online: RouteFn, options: { quiet?: boolean; ask?: typeof askPhone } = {}): RouteFn {
  return async (waypoints, routeOptions) => {
    const answer = waypoints.length < 2 ? undefined : await (options.ask ?? askPhone)(questionOf(brouterUrl(waypoints, BROUTER_PROFILE, routeOptions?.avoid, options.quiet ?? true)), waypoints);
    if (answer === undefined) return online(waypoints, routeOptions);
    let own: RouteAnswer = answer === 'timeout' ? { ok: false, reason: 'timeout' } : readRoute(answer, waypoints.length);
    if (own.ok && !reachesEnds(own.line.points, waypoints)) own = { ok: false, reason: 'error' };
    if (own.ok || own.reason === 'unmapped') return own;
    const other = await online(waypoints, routeOptions);
    return !other.ok && other.reason === 'offline' ? own : other;
  };
}

// The numbers of the kinds in `voicehints` (VoiceHint in the source of BRouter). A number that is not here gives no
// cue: better silent than a wrong side.
const HINT_KINDS: Record<number, Pick<TurnHint, 'kind' | 'side'>> = {
  1: { kind: 'straight' },
  2: { kind: 'turn', side: 'left' },
  3: { kind: 'turn', side: 'left' },
  4: { kind: 'turn', side: 'left' },
  5: { kind: 'turn', side: 'right' },
  6: { kind: 'turn', side: 'right' },
  7: { kind: 'turn', side: 'right' },
  8: { kind: 'keep', side: 'left' },
  9: { kind: 'keep', side: 'right' },
  10: { kind: 'around' },
  11: { kind: 'around' },
  13: { kind: 'roundabout' },
  14: { kind: 'roundabout' },
  15: { kind: 'around' },
  17: { kind: 'keep', side: 'left' },
  18: { kind: 'keep', side: 'right' },
};

// Of a roundabout BRouter gives how far you go round it: half round is straight across, a quarter with the traffic is right.
const acrossRing = (round: number): number => (round < 0 ? 180 + round : round - 180);

/** Each row is index, kind, exit, distance, angle. Undefined when the answer has no hints at all. */
export function mapTurnHints(raw: unknown, pointCount: number): TurnHint[] | undefined {
  const features = (raw as { features?: unknown } | null)?.features;
  const rows = Array.isArray(features) ? (features[0] as { properties?: { voicehints?: unknown } } | undefined)?.properties?.voicehints : undefined;
  if (!Array.isArray(rows)) return undefined;
  const hints: TurnHint[] = [];
  for (const row of rows as unknown[]) {
    if (!Array.isArray(row)) return undefined;
    const at = num(row[0]);
    const kind = HINT_KINDS[num(row[1]) ?? 0];
    if (at === undefined || !Number.isInteger(at) || at < 0 || at >= pointCount) return undefined;
    const angle = num(row[4]) ?? 0;
    if (kind) hints.push({ at, ...kind, angle: kind.kind === 'roundabout' ? acrossRing(angle) : angle });
  }
  return hints;
}

/**
 * The turns along points that already lie on a route. Points are followed exactly: a place where the loop turns back
 * must stay, so BRouter may not straighten them.
 */
export function turnsUrl(vias: RoutePoint[], avoid: AvoidArea[] = [], quiet = true): string {
  return `${brouterUrl(vias, BROUTER_PROFILE, avoid, quiet).replace(BROUTER_VIA_PARAMS, '')}&profile:turnInstructionMode=2`;
}

// It stops a request of its own accord when it is crowded, and says so with a 400.
const BROUTER_BUSY = /killed|watchdog|timeout|overload/i;

function readTurns(answer: HttpAnswer): TurnAnswer {
  if (answer.status !== 200) return refusal(answer.status, BROUTER_BUSY.test(answer.text));
  const raw = parseJson(answer.text);
  const points = mapBrouter(raw);
  const hints = points && mapTurnHints(raw, points.length);
  return points && hints ? { ok: true, line: { points, hints } } : { ok: false, reason: 'none' };
}

/**
 * The phone itself first, when it has the data of this place. Never throws. `mayGoOnline` is asked when the phone does not
 * know the way: the question then goes out, through the one gate of the whole app. That happens only here, because a caller
 * that already held the gate would wait for itself. `goesOut` is told just before it does.
 */
export async function brouterTurns(vias: RoutePoint[], options: { fetchImpl?: typeof fetch; timeoutMs?: number; avoid?: AvoidArea[]; quiet?: boolean; mayGoOnline?: () => boolean; goesOut?: () => void; gate?: Gate } = {}): Promise<TurnAnswer> {
  if (vias.length < 2) return { ok: false, reason: 'none' };
  const url = turnsUrl(vias, options.avoid, options.quiet);
  const near = await askPhone(questionOf(url), vias);
  const own = near && near !== 'timeout' ? readTurns(near) : undefined;
  if (own?.ok && reachesEnds(own.line.points, vias)) return own;
  // Without internet nothing goes out, so it takes no turn and counts for nothing.
  const answer = isOffline() ? 'offline' : await (options.gate ?? routeGate)<Awaited<ReturnType<typeof requestText>> | 'left'>(() => {
    options.goesOut?.();
    return requestText(url, options.timeoutMs ?? ROUTE_TIMEOUT_MS, options.fetchImpl ?? fetch, { headers: { Accept: 'application/json' } });
  }, () => (options.mayGoOnline?.() === false ? 'left' : undefined));
  if (answer === 'left') return { ok: false, reason: 'none' };
  // Without internet the answer of the phone holds: there is no way, or it needed too long.
  if (answer === 'offline' && near) return own && !own.ok ? own : { ok: false, reason: near === 'timeout' ? 'busy' : 'none' };
  if (typeof answer === 'string') return { ok: false, reason: answer === 'offline' ? 'offline' : 'busy' };
  return readTurns(answer);
}
