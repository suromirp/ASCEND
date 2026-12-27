// Where a proposed loop starts: "Waar je nu bent" (the device location per search, default),
// "Thuis" (own saved point; stored as 'exact', travels in the backup) or "Ongeveer" (your place
// rounded to two decimals, about a kilometre). With a precise point the OpenStreetMap search is
// also around it. Pure; storage in storage/route/routeStart.ts.

import { routeWayText } from '../../text/routeWay';
import type { RoutePoint } from '../../models/route';

export type RouteStartMode = 'here' | 'exact' | 'approx';

// Never chosen or unknown: "Waar je nu bent".
const ROUTE_START_DEFAULT: RouteStartMode = 'here';
export const resolveRouteStart = (raw: unknown): RouteStartMode => (raw === 'exact' || raw === 'approx' || raw === 'here' ? raw : ROUTE_START_DEFAULT);

// Two finite numbers within the earth's limits; anything else is no point.
export function validStartPoint(raw: unknown): RoutePoint | undefined {
  const p = raw as { lat?: unknown; lon?: unknown } | null | undefined;
  if (!p || typeof p.lat !== 'number' || typeof p.lon !== 'number') return undefined;
  if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon)) return undefined;
  if (Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180) return undefined;
  return { lat: p.lat, lon: p.lon };
}

// A device location coarser than this does not count as start point. A phone outdoors gives 5 to
// 20 m, indoors via wifi up to about 40 m.
export const MAX_START_ACCURACY_M = 50;

// A saved point keeps five decimals (about a metre).
export const roundExact = (p: RoutePoint): RoutePoint => ({ lat: Math.round(p.lat * 1e5) / 1e5, lon: Math.round(p.lon * 1e5) / 1e5 });

export type StartChoice =
  | { kind: 'approx' }
  // The panel asks for the location at each search.
  | { kind: 'here' }
  | { kind: 'exact'; point: RoutePoint }
  // Precise chosen but no saved point yet.
  | { kind: 'needs-point' };

export function chooseStart(mode: RouteStartMode, saved: unknown): StartChoice {
  if (mode === 'here') return { kind: 'here' };
  if (mode !== 'exact') return { kind: 'approx' };
  const point = validStartPoint(saved);
  return point ? { kind: 'exact', point } : { kind: 'needs-point' };
}

// `coarse`: only a coarse location within the limit. `approximate`: Android gave only
// approximate access, so there is no waiting.
export type StartFailure = 'denied' | 'unavailable' | 'timeout' | 'unsupported' | 'coarse' | 'approximate';

// The plain fact, one sentence.
function failureFact(reason: StartFailure): string {
  switch (reason) {
    case 'denied':
      return routeWayText.start.denied;
    case 'timeout':
      return routeWayText.start.timeout;
    case 'coarse':
      return routeWayText.start.coarse;
    case 'approximate':
      return routeWayText.start.approximate;
    default:
      return routeWayText.start.unavailable;
  }
}

// A coarse location rarely improves indoors.
const retryHint = (reason: StartFailure): string => (reason === 'coarse' ? routeWayText.start.retryOutside : routeWayText.start.retry);

export function startFailureReason(reason: StartFailure): string {
  return reason === 'coarse' ? `${failureFact(reason)} ${retryHint(reason)}.` : failureFact(reason);
}

// When the location fails, never fall back silently to Thuis or Ongeveer: Thuis may be thousands
// of kilometres away. The line says why and you choose.
export const askStartLine = (reason: StartFailure, homeOffered: boolean): string =>
  homeOffered ? routeWayText.start.askOtherOrHome(failureFact(reason), retryHint(reason)) : routeWayText.start.askOther(failureFact(reason), retryHint(reason));

// Thuis unreadable and the location failed: the same line without Thuis.
const askStartLineHomeUnread = (reason: StartFailure): string =>
  routeWayText.start.homeUnread(failureFact(reason), retryHint(reason));

// Only a guard in tests: this sentence never appears after a failed location.
export const START_LINE_EXACT = routeWayText.start.exact;
export const START_LINE_TAP = routeWayText.start.tap;
export const START_LINE_NO_HOME = routeWayText.start.noHome;
export const START_LINE_HOME_UNREAD = routeWayText.start.lineHomeUnread;
export const START_LINE_APPROX = routeWayText.start.approx;

// Hills and paths around your current place rounded to three decimals (about 100 m), so the same
// spot reuses the cache and does not ask OpenStreetMap again.
export const roundHere = (p: RoutePoint): RoutePoint => ({ lat: Math.round(p.lat * 1e3) / 1e3, lon: Math.round(p.lon * 1e3) / 1e3 });

// The start chips say where the loop starts; a tap counts for this training only and is not
// saved.

export type StartPick = 'here' | 'home';

export type StartPlan =
  // The location is still being found.
  | { kind: 'locate'; chip: StartPick; line: string }
  | { kind: 'here' | 'home' | 'tap' | 'place'; chip: StartPick; point: RoutePoint; line: string }
  | { kind: 'approx'; chip: StartPick; line: string }
  // The location failed: no search until you choose. `homeOffered`: there is a Thuis to choose.
  | { kind: 'ask'; chip: 'here'; line: string; reason: StartFailure; homeOffered: boolean };

export interface StartPlanInput {
  mode: RouteStartMode;
  // Thuis if any; a broken value counts as none.
  home: unknown;
  // A chip tap for this training.
  picked?: StartPick;
  // "Start hier": a tapped point, for this search.
  tap?: RoutePoint;
  // A saved or searched place for this training.
  place?: RoutePoint;
  // Thuis could not be read: do not guess that there is none.
  homeUnread?: boolean;
  // The one location request of this attempt, if it answered.
  found?: { ok: true; point: RoutePoint } | { ok: false; reason: StartFailure };
}

export function planStart(i: StartPlanInput): StartPlan {
  // Thuis unread: no Thuis and no Thuis chip, and the line says so.
  if (i.homeUnread) return planUnread(i);
  const home = validStartPoint(i.home);
  const picked: StartPick = i.picked === 'home' && home ? 'home' : i.picked === 'here' ? 'here' : i.mode === 'exact' && home ? 'home' : 'here';
  const tap = i.tap ? validStartPoint(i.tap) : undefined;
  if (tap) return { kind: 'tap', chip: picked, point: tap, line: START_LINE_TAP };
  const place = i.place ? validStartPoint(i.place) : undefined;
  if (place) return { kind: 'place', chip: picked, point: place, line: '' };
  if (picked === 'home' && home) return { kind: 'home', chip: 'home', point: home, line: '' };
  // "Ongeveer" sits under the "Waar je nu bent" chip and stays rounded, also after a tap: the
  // precise place never leaves the phone.
  if (i.mode === 'approx') return { kind: 'approx', chip: 'here', line: START_LINE_APPROX };
  if (!i.found) return { kind: 'locate', chip: 'here', line: '' };
  // Thuis chosen in settings but none saved: say so, never silently.
  const noHome = i.mode === 'exact' && !home && i.picked === undefined;
  if (i.found.ok) return { kind: 'here', chip: 'here', point: i.found.point, line: noHome ? START_LINE_NO_HOME : '' };
  // The location failed: ask, never fall back silently.
  return { kind: 'ask', chip: 'here', line: askStartLine(i.found.reason, !!home), reason: i.found.reason, homeOffered: !!home };
}

function planUnread(i: StartPlanInput): StartPlan {
  const tap = i.tap ? validStartPoint(i.tap) : undefined;
  if (tap) return { kind: 'tap', chip: 'here', point: tap, line: START_LINE_TAP };
  const place = i.place ? validStartPoint(i.place) : undefined;
  if (place) return { kind: 'place', chip: 'here', point: place, line: '' };
  if (i.mode === 'approx') return { kind: 'approx', chip: 'here', line: START_LINE_APPROX };
  if (!i.found) return { kind: 'locate', chip: 'here', line: START_LINE_HOME_UNREAD };
  if (i.found.ok) return { kind: 'here', chip: 'here', point: i.found.point, line: START_LINE_HOME_UNREAD };
  return { kind: 'ask', chip: 'here', line: askStartLineHomeUnread(i.found.reason), reason: i.found.reason, homeOffered: false };
}

// Searching needs a start point: not while locating, not while asking.
export const startReady = (plan: StartPlan | undefined): boolean => plan !== undefined && plan.kind !== 'locate' && plan.kind !== 'ask';

// What the route direction takes from a plan: ready, the question, the line under the chips, and
// whether the locate step shows (only while locating or with a fresh location).
export interface StartView {
  ready: boolean;
  ask: { line: string; homeOffered: boolean; reason?: StartFailure } | undefined;
  line: string;
  hereMode: boolean;
}
export function startView(plan: StartPlan | undefined): StartView {
  const ask = plan?.kind === 'ask' ? { line: plan.line, homeOffered: plan.homeOffered, reason: plan.reason } : undefined;
  return {
    ready: startReady(plan),
    ask,
    // The reason is in the question box, not repeated under the chips.
    line: ask ? '' : plan?.line ?? '',
    hereMode: plan?.kind === 'locate' || plan?.kind === 'here',
  };
}

// May search: not closing, allowed, consented, ready, needed and with a place.
export const maySearch = (i: { closing: boolean; enabled: boolean; asked: boolean; ready: boolean; searchNeeded: boolean; hasPlace: boolean }): boolean =>
  !i.closing && i.enabled && i.asked && i.ready && i.searchNeeded && i.hasPlace;

// Ask for the location only on `locate`, at most once per attempt.
export const locateNow = (kind: StartPlan['kind'] | undefined, askedFor: number | undefined, attempt: number): boolean => kind === 'locate' && askedFor !== attempt;

// An answer counts only for the attempt that asked.
export const locateAnswerCounts = (askedFor: number | undefined, answerFor: number): boolean => askedFor === answerFor;

// The map without loops: when the location fails the map still shows; a tap drops the ring and
// "Start hier" searches from there. The map centre is never a start point. Order: this attempt's
// last coarse location (three decimals), Thuis, the weather place (two decimals), else an
// overview.
export const ASK_MAP_HINT = routeWayText.start.askMap;
const ASK_MAP_OVERVIEW = routeWayText.start.askOverview;

export type AskMapCenter = { kind: 'device' | 'home' | 'town'; point: RoutePoint; line: string } | { kind: 'overview'; line: string };

export function askMapCenter(i: { rough?: unknown; home?: unknown; town?: unknown }): AskMapCenter {
  const rough = validStartPoint(i.rough);
  if (rough) return { kind: 'device', point: roundHere(rough), line: ASK_MAP_HINT };
  const home = validStartPoint(i.home);
  // Thuis rounded too (about 100 m), or the centre of the view is your door.
  if (home) return { kind: 'home', point: roundHere(home), line: ASK_MAP_HINT };
  const town = validStartPoint(i.town);
  if (town) return { kind: 'town', point: { lat: Math.round(town.lat * 100) / 100, lon: Math.round(town.lon * 100) / 100 }, line: ASK_MAP_HINT };
  return { kind: 'overview', line: ASK_MAP_OVERVIEW };
}

// The middle of the map while the position is read or asked and no start exists yet: the asked centre when there is
// one, else Thuis rounded (about 100 m, never the door itself), else the town.
export const waitMapCenter = (i: { ask?: AskMapCenter; home?: RoutePoint; town?: RoutePoint }): RoutePoint | undefined =>
  (i.ask && i.ask.kind !== 'overview' ? i.ask.point : undefined) ?? (i.home ? roundHere(i.home) : undefined) ?? i.town;
