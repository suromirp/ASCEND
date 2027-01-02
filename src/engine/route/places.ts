// Places and saved routes, the pure part: what storage needs first, then what suggestions need.
// Nothing changes the plan.

import { ascentOf, lineLength, metersBetween } from './routeGeometry';
import { climbFact, isNearlyFlat } from './elevation';
import { MIN_ASCENT_TARGET_M } from './planner/planInput';
import { fitsDistance, missScore } from './planner/loopScore';
import { askedSize, loopSize } from './planner/runTime';
import { roundExact, validStartPoint, type RouteStartMode } from './routeStart';
import { hasRole } from '../planning/templateRoles';
import { formatNumberNL } from '../../utils/number';
import { ROUTE_MAX_POINTS, type Place, type PlaceSource, type SavedRoute } from '../../models/place';
import type { RoutePoint, RouteTarget } from '../../models/route';
import type { SessionLog, SessionTemplate } from '../../models/training';

// One fixed id, so migrating or setting the same point twice never gives two "Thuis" places.
export const HOME_PLACE_ID = 'place_home';
const HOME_NAME = 'Thuis';

// A route is a loop when the end lies within this distance of the start.
const LOOP_WITHIN_M = 150;

// "Thuis" or nothing; if two exist by mistake the first counts.
export function homeOf(places: readonly Place[]): Place | undefined {
  return places.find((p) => p.home === true);
}

// "Thuis" from a point: an old fixed point, or your position or a map tap while the loop start
// still sets it. No usable point, no place.
export function homeFromStartPoint(point: unknown, today: string, source: PlaceSource = 'fixed-point', address?: string): Place | undefined {
  const valid = validStartPoint(point);
  if (!valid) return undefined;
  const { lat, lon } = roundExact(valid);
  return { id: HOME_PLACE_ID, name: HOME_NAME, lat, lon, home: true, ...(address ? { address } : {}), source, createdAt: today };
}

// Moves "Thuis": name, tags, source and day stay. Without "Thuis" a new one.
export function withHomePoint(places: readonly Place[], point: RoutePoint, today: string, source: PlaceSource, address?: string): Place[] | undefined {
  const fresh = homeFromStartPoint(point, today, source, address);
  if (!fresh) return undefined;
  const home = homeOf(places);
  if (!home) return [fresh, ...places.filter((p) => p.id !== fresh.id)];
  // The old address does not move along; a new one comes with the new point.
  const { address: _old, ...kept } = home;
  return places.map((p) => (p === home ? { ...kept, lat: fresh.lat, lon: fresh.lon, ...(address ? { address } : {}) } : p));
}

// The point of a place, for the loop start.
export const placePoint = (place: Place): RoutePoint => ({ lat: place.lat, lon: place.lon });

// A route from A to B is allowed and says so in its line.
export function isLoopRoute(route: Pick<SavedRoute, 'points'>): boolean {
  const { points } = route;
  if (points.length < 2) return false;
  return metersBetween(points[0], points[points.length - 1]) <= LOOP_WITHIN_M;
}

// A training asks for climb as a hill training or with a target of at least this much.
const PLACE_ASCENT_NEED_M = 100;
// From this many minutes a training is long and the set reach applies instead of the short one.
const LONG_TRAINING_MIN = 90;
// Straight line reach: 75 km by default, up to unlimited; under 90 minutes or unknown duration
// never beyond 25 km.
export const PLACE_REACH_DEFAULT_KM = 75;
export const SHORT_TRAINING_REACH_KM = 25;
// A saved route is only suggested if it reaches at least this share of what the training asks.
const SUGGEST_SHARE = 0.8;
// And at most this multiple of the asked climb: 900 m does not fit a 300 m training.
const MAX_ASCENT_SHARE = 1.25;
// A route belongs to a place within 300 m of its start.
export const NEAR_PLACE_M = 300;
// Beyond 10 km from home the Briefing shows the weather there.
export const WEATHER_AT_PLACE_KM = 10;

export type PlaceNeed =
  | { kind: 'ascent'; ascentM: number; distanceKm: number; minutes?: number; overLimit?: number; run?: RouteTarget['run'] }
  | { kind: 'long'; distanceKm: number; ascentM: number; minutes: number; overLimit?: number; run?: RouteTarget['run'] }
  | { kind: 'none'; minutes?: number };

// The limit and the time of a running training carry to places; without them nothing.
const limitOf = (target: Pick<RouteTarget, 'overLimit' | 'run'>): Pick<RouteTarget, 'overLimit' | 'run'> => ({
  ...(target.overLimit !== undefined ? { overLimit: target.overLimit } : {}),
  ...(target.run ? { run: target.run } : {}),
});

// A usable number of minutes; zero, negative or not a number is a training without duration.
const knownMinutes = (raw: unknown): number | undefined => (typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : undefined);

// What the training asks of a place: climb, long or nothing. `minutes` is this training's own
// length, else the template. Climb goes before long.
export function placeNeed(template: Pick<SessionTemplate, 'id' | 'roles' | 'durationVariants'>, target: RouteTarget, minutes?: number): PlaceNeed {
  const mins = knownMinutes(minutes) ?? knownMinutes(template.durationVariants?.full);
  // A non-number target asks nothing, so a NaN never reaches a sentence or limit.
  if (!Number.isFinite(target.ascentM) || !Number.isFinite(target.distanceKm)) return { kind: 'none', minutes: mins };
  const ascentM = Math.max(0, target.ascentM);
  if (ascentM >= PLACE_ASCENT_NEED_M || (hasRole(template, 'hills') && ascentM >= MIN_ASCENT_TARGET_M)) {
    return { kind: 'ascent', ascentM, distanceKm: target.distanceKm, minutes: mins, ...limitOf(target) };
  }
  if (mins !== undefined && mins >= LONG_TRAINING_MIN) return { kind: 'long', distanceKm: target.distanceKm, ascentM, minutes: mins, ...limitOf(target) };
  return { kind: 'none', minutes: mins };
}

// How far a suggestion may lie in km. `settingKm` null means no limit; under 90 minutes at most
// 25 km.
export function placeReachKm(need: PlaceNeed, settingKm: number | null = PLACE_REACH_DEFAULT_KM): number {
  const setting = settingKm === null || settingKm === Infinity ? Infinity : Number.isFinite(settingKm) && settingKm > 0 ? settingKm : PLACE_REACH_DEFAULT_KM;
  const long = need.minutes !== undefined && need.minutes >= LONG_TRAINING_MIN;
  return long ? setting : Math.min(setting, SHORT_TRAINING_REACH_KM);
}

// The days a route was walked: a SessionLog at a planned training that chose it. Nothing is
// stored as a flag. Ascending, each day once.
export function routeRunDates(route: Pick<SavedRoute, 'chosenFor'>, logs: readonly Pick<SessionLog, 'plannedSessionId' | 'completedDate'>[]): string[] {
  const ids = new Set((route.chosenFor ?? []).map((c) => c.plannedSessionId));
  if (ids.size === 0) return [];
  const days = new Set<string>();
  for (const log of logs) if (log.plannedSessionId && ids.has(log.plannedSessionId)) days.add(log.completedDate);
  return [...days].sort();
}

const kmText = (meters: number) => `${formatNumberNL(Math.round(meters / 100) / 10, 1)} km`;
const round10 = (m: number) => Math.round(m / 10) * 10;

export interface RankedRoute {
  route: SavedRoute;
  score: number;
  fits: boolean;
  runs: number;
  line: string;
}

// A route fits when distance fits and, if climb is asked, it climbs between SUGGEST_SHARE and
// MAX_ASCENT_SHARE of it. Tested as !(x <= limit), so NaN never fits.
function routeFits(route: SavedRoute, target: RouteTarget): boolean {
  if (!fitsDistance(route, target) || !Number.isFinite(route.distanceM)) return false;
  if (target.ascentM < MIN_ASCENT_TARGET_M) return true;
  return route.ascentM >= target.ascentM * SUGGEST_SHARE && route.ascentM <= target.ascentM * MAX_ASCENT_SHARE;
}

// The same facts as a new loop: below about 40 m "vrijwel vlak" without a number, unless the
// training asks climb.
function routeLine(route: SavedRoute, fits: boolean, runs: number, target: RouteTarget): string {
  const asks = target.ascentM >= MIN_ASCENT_TARGET_M;
  const known = Number.isFinite(route.ascentM);
  const facts = !known
    ? kmText(route.distanceM)
    : `${kmText(route.distanceM)}${!asks && isNearlyFlat(route.ascentM) ? ',' : ' en'} ${climbFact(route.ascentM, asks)}`;
  const ran = runs === 0 ? 'Nog niet gelopen.' : runs === 1 ? 'Je liep hem 1 keer.' : `Je liep hem ${runs} keer.`;
  return `${fits ? 'Past' : 'Wijkt af'}: ${facts}. ${ran}`;
}

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// Saved routes of a place, best fit first: fitting ones, then missScore (lower is better), then
// most walked, name and id.
export function rankSavedRoutes(routes: readonly SavedRoute[], target: RouteTarget, logs: readonly Pick<SessionLog, 'plannedSessionId' | 'completedDate'>[] = []): RankedRoute[] {
  return routes
    .map((route) => {
      const fits = routeFits(route, target);
      const runs = routeRunDates(route, logs).length;
      const raw = missScore(route, target);
      return { route, score: Number.isFinite(raw) ? raw : Infinity, fits, runs, line: routeLine(route, fits, runs, target) };
    })
    .sort((a, b) => (a.fits !== b.fits ? (a.fits ? -1 : 1) : (a.score - b.score || 0) || b.runs - a.runs || byText(a.route.name, b.route.name) || byText(a.route.id, b.route.id)));
}

// The closest place within `withinM` (300 m by default); ties by name, then id.
export function nearestPlace(point: RoutePoint, places: readonly Place[], withinM = NEAR_PLACE_M): Place | undefined {
  let best: { place: Place; m: number } | undefined;
  for (const place of places) {
    const m = metersBetween(point, placePoint(place));
    if (!(m <= withinM)) continue;
    if (!best || m < best.m || (m === best.m && (byText(place.name, best.place.name) || byText(place.id, best.place.id)) < 0)) best = { place, m };
  }
  return best?.place;
}

// What is possible at the current start, when known.
export interface StartCapacity {
  ascentM?: number;
  distanceM?: number;
}

export interface PlaceSuggestion {
  place: Place;
  route: SavedRoute;
  // Straight line from the current start, in metres.
  distanceM: number;
  line: string;
}

const wholeKm = (meters: number) => `${formatNumberNL(Math.max(1, Math.round(meters / 1000)), 0)} km`;

// Only a finite number of at least zero counts as known.
const known = (x: number | undefined): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0;

// How much of the asked a route delivers (0 to above 1), or unknown.
function share(need: Extract<PlaceNeed, { kind: 'ascent' | 'long' }>, value: { ascentM?: number; distanceM?: number }): number | undefined {
  if (need.kind === 'ascent') return known(value.ascentM) && need.ascentM > 0 ? value.ascentM / need.ascentM : undefined;
  const asked = askedSize(need);
  return known(value.distanceM) && asked > 0 ? loopSize({ distanceM: value.distanceM, ascentM: value.ascentM ?? 0 }, need) / asked : undefined;
}

// At most one place with its best route, straight line distance and a reason. Only when the
// training asks something, the place lies within `maxKm`, the route fits, and the current start
// stays well below (unknown counts as not enough). Never a place at the start itself. Closest
// first, then best route, name, id.
export function suggestPlace(
  need: PlaceNeed,
  places: readonly Place[],
  routes: readonly SavedRoute[],
  start: RoutePoint,
  maxKm: number,
  here: StartCapacity = {},
  logs: readonly Pick<SessionLog, 'plannedSessionId' | 'completedDate'>[] = [],
): PlaceSuggestion | undefined {
  if (need.kind === 'none' || places.length === 0 || routes.length === 0) return undefined;
  const target: RouteTarget = { distanceKm: need.distanceKm, ascentM: need.ascentM, ...limitOf(need) };
  const atStart = nearestPlace(start, places);
  let hereShare = share(need, here);
  if (atStart) {
    for (const r of routes) {
      if (r.placeId !== atStart.id || !fitsDistance(r, target)) continue;
      const s = share(need, r);
      if (s !== undefined) hereShare = Math.max(hereShare ?? 0, s);
    }
  }
  if (hereShare !== undefined && hereShare >= SUGGEST_SHARE) return undefined;
  const maxM = maxKm * 1000;
  const candidates: { place: Place; route: SavedRoute; distanceM: number; score: number }[] = [];
  for (const place of places) {
    if (atStart && place.id === atStart.id) continue;
    const distanceM = metersBetween(start, placePoint(place));
    // A limit that is not a number means no suggestion.
    if (!(distanceM > NEAR_PLACE_M) || !(distanceM <= maxM)) continue;
    const own = routes.filter((r) => r.placeId === place.id && routeFits(r, target));
    const best = rankSavedRoutes(own, target, logs)[0];
    if (best) candidates.push({ place, route: best.route, distanceM, score: best.score });
  }
  candidates.sort((a, b) => a.distanceM - b.distanceM || a.score - b.score || byText(a.place.name, b.place.name) || byText(a.place.id, b.place.id));
  const pick = candidates[0];
  if (!pick) return undefined;
  return { ...pick, line: suggestLine(need, pick, hereShare) };
}

function suggestLine(need: Extract<PlaceNeed, { kind: 'ascent' | 'long' }>, pick: { place: Place; route: SavedRoute; distanceM: number }, hereShare: number | undefined): string {
  const away = `${wholeKm(pick.distanceM)} hemelsbreed.`;
  if (need.kind === 'ascent') {
    const got = formatNumberNL(round10(pick.route.ascentM), 0);
    const asked = formatNumberNL(round10(need.ascentM), 0);
    const hereText = hereShare === undefined ? '' : `, hier ${formatNumberNL(round10(hereShare * need.ascentM), 0)}`;
    return `${pick.place.name} haalt ${got} van je ${asked} hoogtemeters${hereText}. ${away}`;
  }
  return `Je route van ${kmText(pick.route.distanceM)} bij ${pick.place.name} past. ${away}`;
}

// Whether the weather box shows the weather at the chosen place: beyond 10 km from "Thuis", or
// from the current start without one.
export const weatherAtPlace = (place: RoutePoint, home: RoutePoint): boolean => metersBetween(place, home) > WEATHER_AT_PLACE_KM * 1000;

type StartChipKind = 'here' | 'home' | 'place' | 'other';
export interface StartChip {
  kind: StartChipKind;
  label: string;
  placeId?: string;
}
export interface StartChoices {
  chips: StartChip[];
  chosen: StartChip;
}

const HERE_CHIP: StartChip = { kind: 'here', label: 'Vanaf hier' };
const OTHER_CHIP: StartChip = { kind: 'other', label: 'Andere plek' };

// At most this many start chips.
const START_CHIPS_MAX = 4;

// The start chips, at most four, saved places recent first. A tapped place stays in. The
// selection follows the loop start setting (`exact` is "Thuis", else "Waar je nu bent") unless
// you tapped a chip (`picked`); a suggestion is never selected by itself. `otherLabel` names a
// searched place on "Andere plek".
export function startChoices(setting: RouteStartMode, places: readonly Place[], suggestion?: Pick<PlaceSuggestion, 'place'>, picked?: string, otherLabel?: string): StartChoices {
  const home = homeOf(places);
  const chips: StartChip[] = [HERE_CHIP];
  if (home) chips.push({ kind: 'home', label: home.name, placeId: home.id });
  if (suggestion && suggestion.place.id !== home?.id) chips.push({ kind: 'place', label: suggestion.place.name, placeId: suggestion.place.id });
  const room = START_CHIPS_MAX - chips.length - 1;
  const shown = new Set(chips.map((c) => c.placeId));
  const recent = places
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => !p.home && !shown.has(p.id))
    .sort((a, b) => (a.p.createdAt === b.p.createdAt ? b.i - a.i : a.p.createdAt < b.p.createdAt ? 1 : -1))
    .map(({ p }) => p);
  const keep = recent.slice(0, Math.max(0, room));
  const tappedPlace = recent.find((p) => p.id === picked);
  if (tappedPlace && room > 0 && !keep.includes(tappedPlace)) keep[keep.length - 1] = tappedPlace;
  for (const p of keep) chips.push({ kind: 'place', label: p.name, placeId: p.id });
  chips.push(otherLabel ? { ...OTHER_CHIP, label: otherLabel } : OTHER_CHIP);
  const tapped = picked === undefined ? undefined : chips.find((c) => c.placeId === picked || (c.kind === picked && c.kind !== 'place'));
  const byMode = setting === 'exact' ? chips.find((c) => c.kind === 'home') : undefined;
  return { chips, chosen: tapped ?? byMode ?? HERE_CHIP };
}

// A saved place by id, the rest by kind ("Thuis" is 'home').
export const startChipKey = (c: StartChip): string => (c.kind === 'place' && c.placeId ? c.placeId : c.kind);

// Three fixed chips with fixed names and places, so no button moves under your finger. "Andere
// plek" is selected for a saved or searched place that is not "Thuis"; its name is in
// `other.name`.
export interface StartTrio {
  hereChosen: boolean;
  home?: { chip: StartChip; chosen: boolean };
  other: { chosen: boolean; name?: string };
}

export function startTrio(chips: readonly StartChip[], chosen: string): StartTrio {
  const home = chips.find((c) => c.kind === 'home');
  const picked = chosen === 'here' ? undefined : chips.find((c) => startChipKey(c) === chosen);
  const homeChosen = picked?.kind === 'home';
  const otherChosen = picked !== undefined && !homeChosen;
  return {
    hereChosen: picked === undefined,
    ...(home ? { home: { chip: home, chosen: homeChosen } } : {}),
    other: otherChosen ? { chosen: true, name: picked.label } : { chosen: false },
  };
}

// The saved places of the sheet "Andere plek": "Thuis" on top, then recent first, all of them.
export function savedStartChips(places: readonly Place[]): StartChip[] {
  const home = homeOf(places);
  const rest = places
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => !p.home && p.id !== home?.id)
    .sort((a, b) => (a.p.createdAt === b.p.createdAt ? b.i - a.i : a.p.createdAt < b.p.createdAt ? 1 : -1))
    .map(({ p }): StartChip => ({ kind: 'place', label: p.name, placeId: p.id }));
  return home ? [{ kind: 'home', label: home.name, placeId: home.id }, ...rest] : rest;
}

// About five metres of accuracy.
const SIMPLIFY_TOLERANCE_M = 5;

// Distance from p to segment a-b in metres on a flat plane around a, with height when all three
// have it, so a bump on a straight road stays.
function offsetFromSegment(p: RoutePoint, a: RoutePoint, b: RoutePoint): number {
  const k = Math.cos((a.lat * Math.PI) / 180);
  const toXY = (q: RoutePoint) => [(q.lon - a.lon) * 111_320 * k, (q.lat - a.lat) * 110_574] as const;
  const [bx, by] = toXY(b);
  const [px, py] = toXY(p);
  const withEle = Number.isFinite(p.ele) && Number.isFinite(a.ele) && Number.isFinite(b.ele);
  const bz = withEle ? b.ele! - a.ele! : 0;
  const pz = withEle ? p.ele! - a.ele! : 0;
  const len2 = bx * bx + by * by + bz * bz;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / len2));
  return Math.hypot(px - t * bx, py - t * by, pz - t * bz);
}

// The farthest point of a stretch and how far it lies. Ties (whole metres) go to the one nearest
// the middle, or a zigzag only peels the ends.
// A track that comes back along itself (up and down the same hill, twice) lies on the line between its ends, so its
// distance to that line says nothing. There the way back counts: how far a point lies behind the farthest the track
// had come along that line. Without it a second time up the hill would be thinned away.
function worstOf(points: readonly RoutePoint[], from: number, to: number): { at: number; d: number } {
  const mid = (from + to) / 2;
  const along = alongSegment(points[from], points[to]);
  let far = 0;
  let at = -1;
  let d = -1;
  for (let i = from + 1; i < to; i++) {
    const reach = along(points[i]);
    far = Math.max(far, reach);
    const di = Math.max(offsetFromSegment(points[i], points[from], points[to]), far - reach);
    const ri = Math.round(di);
    const rd = Math.round(d);
    if (ri > rd || (ri === rd && Math.abs(i - mid) < Math.abs(at - mid))) {
      d = di;
      at = i;
    }
  }
  return { at, d };
}

// How far a point has come along the line from a to b, in metres on the same flat plane; behind a is below zero. A
// line without length gives zero for every point.
function alongSegment(a: RoutePoint, b: RoutePoint): (p: RoutePoint) => number {
  const k = Math.cos((a.lat * Math.PI) / 180);
  const bx = (b.lon - a.lon) * 111_320 * k;
  const by = (b.lat - a.lat) * 110_574;
  const len = Math.hypot(bx, by);
  return (p) => (len === 0 ? 0 : ((p.lon - a.lon) * 111_320 * k * bx + (p.lat - a.lat) * 110_574 * by) / len);
}

interface Piece {
  from: number;
  to: number;
  at: number;
  d: number;
}

// A small heap: largest deviation on top. Ties go to the longest piece, then the first, or a
// zigzag keeps all points at the start.
const above = (a: Piece, b: Piece) => {
  const da = Math.round(a.d);
  const db = Math.round(b.d);
  if (da !== db) return da > db;
  const span = a.to - a.from - (b.to - b.from);
  return span !== 0 ? span > 0 : a.from < b.from;
};
function push(heap: Piece[], piece: Piece) {
  heap.push(piece);
  let i = heap.length - 1;
  while (i > 0) {
    const up = (i - 1) >> 1;
    if (!above(heap[i], heap[up])) break;
    [heap[i], heap[up]] = [heap[up], heap[i]];
    i = up;
  }
}
function pop(heap: Piece[]): Piece {
  const top = heap[0];
  const last = heap.pop()!;
  if (heap.length > 0) {
    heap[0] = last;
    let i = 0;
    for (;;) {
      const l = 2 * i + 1;
      const r = l + 1;
      let m = i;
      if (l < heap.length && above(heap[l], heap[m])) m = l;
      if (r < heap.length && above(heap[r], heap[m])) m = r;
      if (m === i) break;
      [heap[i], heap[m]] = [heap[m], heap[i]];
      i = m;
    }
  }
  return top;
}

// Thins a track: Douglas-Peucker splitting the largest deviation first, until all lie within
// about five metres or `maxPoints` is reached. Ends stay. Invalid points drop, a non-number
// height means none. The input is unchanged.
export function simplifyTrack(points: readonly RoutePoint[], maxPoints = ROUTE_MAX_POINTS): RoutePoint[] {
  const max = Number.isFinite(maxPoints) ? Math.max(2, Math.floor(maxPoints)) : ROUTE_MAX_POINTS;
  const clean = points
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon))
    .map((p): RoutePoint => (Number.isFinite(p.ele) ? { lat: p.lat, lon: p.lon, ele: p.ele } : { lat: p.lat, lon: p.lon }));
  if (clean.length <= 2) return clean;
  const keep = new Array<boolean>(clean.length).fill(false);
  keep[0] = true;
  keep[clean.length - 1] = true;
  let count = 2;
  const heap: Piece[] = [];
  const add = (from: number, to: number) => {
    if (to - from < 2) return;
    const { at, d } = worstOf(clean, from, to);
    if (at !== -1 && d > SIMPLIFY_TOLERANCE_M) push(heap, { from, to, at, d });
  };
  add(0, clean.length - 1);
  while (heap.length > 0 && count < max) {
    const piece = pop(heap);
    keep[piece.at] = true;
    count++;
    add(piece.from, piece.at);
    add(piece.at, piece.to);
  }
  return clean.filter((_, i) => keep[i]);
}

export interface TrackFacts {
  distanceM: number;
  ascentM: number;
  loop: boolean;
}

// Distance, climb (same counter as loops) and whether it is a loop. Invalid points drop, a
// non-number height means none.
export function trackFacts(points: readonly RoutePoint[]): TrackFacts {
  const list = points
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon))
    .map((p): RoutePoint => (Number.isFinite(p.ele) ? { lat: p.lat, lon: p.lon, ele: p.ele } : { lat: p.lat, lon: p.lon }));
  return { distanceM: Math.round(lineLength(list)), ascentM: Math.round(ascentOf(list)), loop: isLoopRoute({ points: list }) };
}
