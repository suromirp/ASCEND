// ASCEND: een route bij een plek bewaren en weer kiezen (besluit docs/beslissingen/2026-11-29-plekken-routes-bij-de-plek.md,
// ontwerp docs/visie/Ontwerp Plekken rest.md). Puur: geen React, geen opslag, geen netwerk, geen klok.
//
// - keepAtPlace: Bewaar voor deze training bewaart de lus ook bij de plek waar hij begint (binnen NEAR_PLACE_M).
//   Ligt er al bijna dezelfde route (sameRoute), dan krijgt die alleen de training erbij; nooit dubbel. Een plek
//   met ROUTES_PER_PLACE_MAX routes krijgt er geen bij: niets bewaards verdwijnt vanzelf.
// - sessionRouteFromSaved: een bewaarde route als route voor deze ene training (de tik op een voorgestelde plek).
// - keepWatchTrack: Bewaar deze route uit een horlogeloop (I-210), bij de plek waar hij begint of als nieuwe plek.
// - keptLine: de uitkomst in één regel.
// - routeShapePath: de lijnvorm van een route als SVG-pad, zonder kaart en zonder netwerk.
// Plant niets: een route verandert de minuten of de dag van een training nooit. Logs veranderen nooit.

import type { RoutePoint, RouteProposal } from '../models/route';
import type { SessionRoute } from '../models/sessionRoute';
import { PLACE_NAME_MAX, ROUTE_MAX_POINTS, ROUTE_NAME_MAX, type Place, type SavedRoute, type SavedRouteChoice } from '../models/place';
import { NEAR_PLACE_M, nearestPlace, simplifyTrack, trackFacts } from './places';
import { metersBetween } from './routeGeometry';
import { toSegmentM } from './routeAdjust';
import { roundExact } from './routeStart';
import { ROUTE_STYLE_NAME } from './sessionRoute';
import { formatNumberNL } from '../utils/number';

export const ROUTES_PER_PLACE_MAX = 10;
// Bijna dezelfde route: lengte binnen 5 procent, hoogtemeters binnen 10 procent (of 20 m), en elk getoetst punt
// van de ene lijn binnen 30 m van de andere, beide kanten op.
export const SAME_DISTANCE_SHARE = 0.05;
export const SAME_ASCENT_SHARE = 0.1;
export const SAME_ASCENT_M = 20;
export const SAME_LINE_M = 30;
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

// Twee keer dezelfde lus, ook andersom gelopen: zelfde lengte en hoogte binnen de marges, en de lijnen dekken elkaar.
export function sameRoute(a: Pick<SavedRoute, 'distanceM' | 'ascentM' | 'points'>, b: Pick<SavedRoute, 'distanceM' | 'ascentM' | 'points'>): boolean {
  if (!finite(a.distanceM) || !finite(b.distanceM) || !finite(a.ascentM) || !finite(b.ascentM)) return false;
  if (a.points.length < 2 || b.points.length < 2) return false;
  if (!(Math.abs(a.distanceM - b.distanceM) <= SAME_DISTANCE_SHARE * Math.max(a.distanceM, b.distanceM))) return false;
  if (!(Math.abs(a.ascentM - b.ascentM) <= Math.max(SAME_ASCENT_M, SAME_ASCENT_SHARE * Math.max(a.ascentM, b.ascentM)))) return false;
  return covers(a.points, b.points) && covers(b.points, a.points);
}

const kmText = (m: number) => `${formatNumberNL(Math.round(m / 100) / 10, 1)} km`;

// De naam van een route: soort en afstand ("Rondje 8,2 km"); hoogstens ROUTE_NAME_MAX tekens.
export const routeNameOf = (r: Pick<RouteProposal, 'style' | 'distanceM'>) => `${ROUTE_STYLE_NAME[r.style]} ${kmText(r.distanceM)}`.slice(0, ROUTE_NAME_MAX);

// De hoogtemeters van een route, kort: "240 m omhoog".
export const routeAscentText = (r: Pick<SavedRoute, 'ascentM'>) => `${formatNumberNL(Math.round(r.ascentM / 10) * 10, 0)} m omhoog`;

// De getallen van een route in één korte regel: "8,2 km · 240 m".
export const routeFactsLine = (r: Pick<SavedRoute, 'distanceM' | 'ascentM'>) => `${kmText(r.distanceM)} · ${formatNumberNL(Math.round(r.ascentM / 10) * 10, 0)} m`;

export type KeepAtPlace =
  | { kind: 'none' } // de lus begint niet bij een bewaarde plek
  | { kind: 'full'; place: Place } // de plek heeft al ROUTES_PER_PLACE_MAX routes
  | { kind: 'new'; place: Place; route: SavedRoute }
  | { kind: 'same'; place: Place; route: SavedRoute }; // bestaande route, met de training erbij

function withChoice(route: SavedRoute, choice: SavedRouteChoice): SavedRoute {
  const rest = (route.chosenFor ?? []).filter((c) => c.plannedSessionId !== choice.plannedSessionId);
  return { ...route, chosenFor: [...rest, choice] };
}

// Wat Bewaar voor deze training bij de plek doet. `newId` komt van buiten (geen klok of toeval hier).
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

// ---------- Een route uit een horlogeloop (I-210) ----------
// Besluit docs/beslissingen/2026-11-29-route-uit-horlogeloop.md. Het spoor komt pas na jouw tik van de bron, gaat
// hier dun gemaakt de route in en wordt daarna losgelaten: alleen de route wordt bewaard, net als bij een lus.

export type WatchKeep = KeepAtPlace | { kind: 'placed'; place: Place; route: SavedRoute };

// De naam: "Loop 8,2 km" of "Wandeling 8,2 km"; hoogstens ROUTE_NAME_MAX tekens.
export const watchRouteName = (walk: boolean, distanceM: number) => `${walk ? 'Wandeling' : 'Loop'} ${kmText(distanceM)}`.slice(0, ROUTE_NAME_MAX);

// Wat Bewaar deze route doet met het spoor van één loop. Begint hij bij een bewaarde plek, dan komt de route daar
// (dezelfde route twee keer geeft er één). Anders niets, of met `newPlace` (de tik op Bewaar als plek) een nieuwe plek
// op het eerste punt met de route erbij. `choice` alleen als de loop bij een geplande training hoort: dan telt hij mee.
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
  | { kind: 'noTrack' } // de loop heeft geen spoor (loopband, horloge zonder GPS)
  | { kind: 'failed' } // geen netwerk, geen koppeling of te laat
  | { kind: 'notSaved' }; // het spoor kwam, bewaren lukte niet

// De uitkomst in één regel onder de knop.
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

// De uitkomst bij de plek in één regel; niets als de lus niet bij een plek begint.
export function keptLine(result: KeepAtPlace | undefined): string | undefined {
  if (!result) return undefined;
  switch (result.kind) {
    case 'new': return `Ook bewaard bij ${result.place.name}.`;
    case 'same': return `Bij ${result.place.name} lag hij al.`;
    case 'full': return `${result.place.name} heeft al ${ROUTES_PER_PLACE_MAX} routes; deze staat alleen bij de training.`;
    default: return undefined;
  }
}

// Een bewaarde route als route voor deze training. Alleen een route uit een voorstel kan dat: die kent zijn soort
// en de routeplanner die hem vond. Een route uit een horloge of een oude back-up niet.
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

// De lijnvorm van een route in een vak van w bij h (SVG), met `pad` rand; noord boven, lengte geschaald op de
// breedtegraad. Leeg bij minder dan twee punten.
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
