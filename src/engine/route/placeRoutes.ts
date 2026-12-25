// Saving a route at a place and choosing it again. A route is never saved twice, a full place
// (ROUTES_PER_PLACE_MAX) gets none and nothing saved disappears by itself. It plans nothing: a
// route never changes minutes or days, and logs never change.

import type { RoutePoint, RouteProposal } from '../../models/route';
import type { SessionRoute } from '../../models/sessionRoute';
import { PLACE_NAME_MAX, ROUTE_MAX_POINTS, ROUTE_NAME_MAX, type Place, type SavedRoute, type SavedRouteChoice } from '../../models/place';
import { NEAR_PLACE_M, nearestPlace, simplifyTrack, trackFacts } from './places';
import { metersBetween } from './routeGeometry';
import { toSegmentM } from './routeAdjust';
import { roundExact } from './routeStart';
import { ROUTE_STYLE_NAME } from './sessionRoute';
import { formatNumberNL } from '../../utils/number';
import { inDutch } from '../../text/language';

export const ROUTES_PER_PLACE_MAX = 10;
// Nearly the same route: length within 5 percent, climb within 10 percent (or 20 m) and every
// sampled point within 30 m of the other line, both ways.
const SAME_DISTANCE_SHARE = 0.05;
const SAME_ASCENT_SHARE = 0.1;
const SAME_ASCENT_M = 20;
const SAME_LINE_M = 30;
const SAMPLE_POINTS = 40;

const finite = (x: number) => typeof x === 'number' && Number.isFinite(x);

function sample(points: readonly RoutePoint[], n = SAMPLE_POINTS): RoutePoint[] {
  if (points.length <= n) return [...points];
  const out: RoutePoint[] = [];
  for (let i = 0; i < n; i++) out.push(points[Math.round((i * (points.length - 1)) / (n - 1))]);
  return out;
}

function nearLine(p: RoutePoint, line: readonly RoutePoint[]): number {
  if (line.length === 1) return metersBetween(p, line[0]);
  let best = Number.POSITIVE_INFINITY;
  for (let i = 1; i < line.length; i++) best = Math.min(best, toSegmentM(p, line[i - 1], line[i]));
  return best;
}

const covers = (a: readonly RoutePoint[], b: readonly RoutePoint[]) => sample(a).every((p) => nearLine(p, b) <= SAME_LINE_M);

// Also when walked the other way round: same length and climb within margins and lines that
// cover each other.
export function sameRoute(a: Pick<SavedRoute, 'distanceM' | 'ascentM' | 'points'>, b: Pick<SavedRoute, 'distanceM' | 'ascentM' | 'points'>): boolean {
  if (!finite(a.distanceM) || !finite(b.distanceM) || !finite(a.ascentM) || !finite(b.ascentM)) return false;
  if (a.points.length < 2 || b.points.length < 2) return false;
  if (!(Math.abs(a.distanceM - b.distanceM) <= SAME_DISTANCE_SHARE * Math.max(a.distanceM, b.distanceM))) return false;
  if (!(Math.abs(a.ascentM - b.ascentM) <= Math.max(SAME_ASCENT_M, SAME_ASCENT_SHARE * Math.max(a.ascentM, b.ascentM)))) return false;
  return covers(a.points, b.points) && covers(b.points, a.points);
}

const kmText = (m: number) => `${formatNumberNL(Math.round(m / 100) / 10, 1)} km`;

// Kind and distance, at most ROUTE_NAME_MAX characters.
export const routeNameOf = (r: Pick<RouteProposal, 'style' | 'distanceM'>) => inDutch(() => `${ROUTE_STYLE_NAME[r.style]} ${kmText(r.distanceM)}`.slice(0, ROUTE_NAME_MAX));

// For example "240 m omhoog".
export const routeAscentText = (r: Pick<SavedRoute, 'ascentM'>) => `${formatNumberNL(Math.round(r.ascentM / 10) * 10, 0)} m omhoog`;

// For example "8,2 km · 240 m".
export const routeFactsLine = (r: Pick<SavedRoute, 'distanceM' | 'ascentM'>) => `${kmText(r.distanceM)} · ${formatNumberNL(Math.round(r.ascentM / 10) * 10, 0)} m`;

export type KeepAtPlace =
  // The loop does not start at a saved place.
  | { kind: 'none' }
  // The place already has ROUTES_PER_PLACE_MAX routes.
  | { kind: 'full'; place: Place }
  | { kind: 'new'; place: Place; route: SavedRoute }
  // An existing route, with the training added.
  | { kind: 'same'; place: Place; route: SavedRoute };

function withChoice(route: SavedRoute, choice: SavedRouteChoice): SavedRoute {
  const rest = (route.chosenFor ?? []).filter((c) => c.plannedSessionId !== choice.plannedSessionId);
  return { ...route, chosenFor: [...rest, choice] };
}

// What "Bewaar voor deze training" does at the place. `newId` comes from outside: no clock or
// randomness here.
export function keepAtPlace(input: {
  proposal: Pick<RouteProposal, 'style' | 'source' | 'points' | 'distanceM' | 'ascentM'>;
  places: readonly Place[];
  routes: readonly SavedRoute[];
  today: string;
  choice: SavedRouteChoice;
  newId: string;
}): KeepAtPlace {
  const { proposal, places, routes, today, choice, newId } = input;
  const first = proposal.points[0];
  if (!first || proposal.points.length < 2) return { kind: 'none' };
  const place = nearestPlace(first, places, NEAR_PLACE_M);
  if (!place) return { kind: 'none' };
  const points = simplifyTrack(proposal.points, ROUTE_MAX_POINTS).map((p) => ({ ...roundExact(p), ...(p.ele !== undefined && finite(p.ele) ? { ele: Math.round(p.ele * 10) / 10 } : {}) }));
  const candidate = { distanceM: Math.round(proposal.distanceM), ascentM: Math.round(proposal.ascentM), points };
  const own = routes.filter((r) => r.placeId === place.id);
  const same = own.find((r) => sameRoute(r, candidate));
  if (same) return { kind: 'same', place, route: withChoice(same, choice) };
  if (own.length >= ROUTES_PER_PLACE_MAX) return { kind: 'full', place };
  return {
    kind: 'new',
    place,
    route: {
      id: newId,
      placeId: place.id,
      name: routeNameOf(proposal),
      source: 'proposal',
      style: proposal.style,
      routeSource: proposal.source,
      ...candidate,
      createdAt: today,
      chosenFor: [choice],
    },
  };
}

// The track comes from the source only after your tap, goes thinned into the route and is then
// dropped; only the route is stored.

export type WatchKeep = KeepAtPlace | { kind: 'placed'; place: Place; route: SavedRoute };

// "Loop 8,2 km" or "Wandeling 8,2 km", at most ROUTE_NAME_MAX characters.
export const watchRouteName = (walk: boolean, distanceM: number) => inDutch(() => `${walk ? 'Wandeling' : 'Loop'} ${kmText(distanceM)}`.slice(0, ROUTE_NAME_MAX));

// Saves the track of one run. Starting at a saved place it goes there; otherwise nothing, or
// with `newPlace` a new place at the first point. `choice` only when the run belongs to a
// planned training.
export function keepWatchTrack(input: {
  track: readonly RoutePoint[];
  walk: boolean;
  places: readonly Place[];
  routes: readonly SavedRoute[];
  today: string;
  choice?: SavedRouteChoice;
  newId: string;
  newPlace?: { id: string; name: string };
}): WatchKeep {
  const { track, walk, places, routes, today, choice, newId, newPlace } = input;
  const thin = simplifyTrack(track, ROUTE_MAX_POINTS);
  const first = thin[0];
  if (!first || thin.length < 2) return { kind: 'none' };
  const facts = trackFacts(track);
  const points = thin.map((p) => ({ ...roundExact(p), ...(p.ele !== undefined && finite(p.ele) ? { ele: Math.round(p.ele * 10) / 10 } : {}) }));
  const candidate = { distanceM: facts.distanceM, ascentM: facts.ascentM, points };
  const route = (placeId: string): SavedRoute => ({
    id: newId,
    placeId,
    name: watchRouteName(walk, facts.distanceM),
    source: 'watch',
    ...candidate,
    createdAt: today,
    ...(choice ? { chosenFor: [choice] } : {}),
  });
  const place = nearestPlace(first, places, NEAR_PLACE_M);
  if (!place) {
    if (!newPlace) return { kind: 'none' };
    const start = roundExact(first);
    const made: Place = { id: newPlace.id, name: newPlace.name.slice(0, PLACE_NAME_MAX), lat: start.lat, lon: start.lon, source: 'watch', createdAt: today };
    return { kind: 'placed', place: made, route: route(made.id) };
  }
  const own = routes.filter((r) => r.placeId === place.id);
  const same = own.find((r) => sameRoute(r, candidate));
  if (same) return { kind: 'same', place, route: choice ? withChoice(same, choice) : same };
  if (own.length >= ROUTES_PER_PLACE_MAX) return { kind: 'full', place };
  return { kind: 'new', place, route: route(place.id) };
}

export type WatchRouteOutcome =
  | WatchKeep
  // The run has no track (treadmill, watch without GPS).
  | { kind: 'noTrack' }
  // No network, no link or too late.
  | { kind: 'failed' }
  // The track arrived but saving failed.
  | { kind: 'notSaved' };

// The outcome in one line under the button.
export function watchRouteLine(outcome: WatchRouteOutcome | undefined): string {
  if (!outcome) return '';
  switch (outcome.kind) {
    case 'new': return `Bewaard bij ${outcome.place.name}.`;
    case 'same': return `Deze route staat al bij ${outcome.place.name}.`;
    case 'placed': return `Bewaard als plek ${outcome.place.name}, met de route. De naam pas je aan bij Je plekken.`;
    case 'full': return `${outcome.place.name} heeft al ${ROUTES_PER_PLACE_MAX} routes. Wis er eerst een bij Je plekken.`;
    case 'none': return 'Bij de start van deze loop ligt geen plek van je. Bewaar hem als plek, dan komt de route erbij.';
    case 'noTrack': return 'Deze loop heeft geen spoor.';
    case 'failed': return 'Het spoor kwam niet binnen. Probeer het later nog eens.';
    case 'notSaved': return 'Bewaren lukte niet. Probeer het zo nog eens.';
  }
}

// The outcome at the place in one line; nothing when the loop does not start at a place.
export function keptLine(result: KeepAtPlace | undefined): string | undefined {
  if (!result) return undefined;
  switch (result.kind) {
    case 'new': return `Ook bewaard bij ${result.place.name}.`;
    case 'same': return `Bij ${result.place.name} lag hij al.`;
    case 'full': return `${result.place.name} heeft al ${ROUTES_PER_PLACE_MAX} routes; deze staat alleen bij de training.`;
    default: return undefined;
  }
}

// Only a route from a proposal can serve a training, because it knows its kind and router. A
// route from a watch or old backup cannot.
export function sessionRouteFromSaved(route: SavedRoute, plannedSessionId: string, today: string): SessionRoute | undefined {
  if (!route.style || !route.routeSource) return undefined;
  return {
    plannedSessionId,
    style: route.style,
    source: route.routeSource,
    distanceM: route.distanceM,
    ascentM: route.ascentM,
    points: route.points.map((p) => ({ ...p })),
    chosenAt: today,
  };
}

// The line shape in a w by h SVG box with `pad` margin, north up, longitude scaled by latitude.
// Empty below two points.
export function routeShapePath(points: readonly RoutePoint[], w: number, h: number, pad = 4): string {
  const pts = sample(points, 120).filter((p) => finite(p.lat) && finite(p.lon));
  if (pts.length < 2) return '';
  const k = Math.cos((pts[0].lat * Math.PI) / 180);
  const xs = pts.map((p) => p.lon * k);
  const ys = pts.map((p) => -p.lat);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const span = Math.max(maxX - minX, maxY - minY, 1e-9);
  const scale = Math.min((w - 2 * pad) / Math.max(maxX - minX, span * 0.05), (h - 2 * pad) / Math.max(maxY - minY, span * 0.05));
  const ox = (w - (maxX - minX) * scale) / 2;
  const oy = (h - (maxY - minY) * scale) / 2;
  return xs.map((x, i) => `${i === 0 ? 'M' : 'L'}${(ox + (x - minX) * scale).toFixed(1)} ${(oy + (ys[i] - minY) * scale).toFixed(1)}`).join(' ');
}
