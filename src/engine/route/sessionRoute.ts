// The route belonging to one planned training: read, choose, delete and tidy a list, and the
// quiet line for Week and Vandaag. A route never changes the minutes or day of a training.

import { routeWayText } from '../../text/routeWay';
import type { PlannedSession } from '../../models/training';
import type { RouteProposal, RouteStyle, RouteTarget } from '../../models/route';
import type { SessionRoute } from '../../models/sessionRoute';
import { decimalSign } from '../../text/language';
import { simplifyTrack } from './places';
import { roundExact } from './routeStart';
import { climbFact } from './elevation';
import { round10 } from './planner/proposalText';
import { askedAscent, MIN_ASCENT_TARGET_M } from './planner/planInput';
import { ROUTE_MAX_POINTS } from '../../models/place';

// The words of the Route block with a saved route.
export const SAVED_ROUTE_TEXT = routeWayText.saved;

// Read on use, so that a text built inDutch is Dutch.
export const ROUTE_STYLE_NAME: Record<RouteStyle, string> = {
  get simple() {
    return routeWayText.style.simple;
  },
  get adventure() {
    return routeWayText.style.adventure;
  },
};

/** The name of this very route: one over the hill you start at is no "Heen en weer". */
export const routeKindName = (r: { style: RouteStyle; hill?: unknown }): string => (r.hill ? routeWayText.style.hill : ROUTE_STYLE_NAME[r.style]);

// The chosen loop as a saved route: track thinned to at most ROUTE_MAX_POINTS points, position
// and height only.
export function sessionRouteFrom(
  plannedSessionId: string,
  proposal: Pick<RouteProposal, 'style' | 'source' | 'points' | 'distanceM' | 'ascentM' | 'repeats' | 'footStartM' | 'hill'>,
  today: string,
): SessionRoute {
  return {
    plannedSessionId,
    style: proposal.style,
    source: proposal.source,
    distanceM: Math.round(proposal.distanceM),
    ascentM: Math.round(proposal.ascentM),
    ...(proposal.repeats !== undefined && proposal.repeats > 1 ? { repeats: proposal.repeats } : {}),
    ...(proposal.hill ? { hill: { kind: proposal.hill.kind, top: roundExact(proposal.hill.top), sides: proposal.hill.sides.map((s) => ({ at: roundExact(s.at), times: s.times })) } } : {}),
    ...(proposal.footStartM !== undefined && proposal.footStartM > 0 ? { footStartM: Math.round(proposal.footStartM) } : {}),
    // Five decimals (about a metre) and height to a decimetre, as storage reads it.
    points: simplifyTrack(proposal.points, ROUTE_MAX_POINTS).map((p) => ({ ...roundExact(p), ...(p.ele !== undefined ? { ele: Math.round(p.ele * 10) / 10 } : {}) })),
    chosenAt: today,
  };
}

// The catch-up chain back to the original row. With the planned sessions it follows the whole
// chain, else one step; a cycle stops at a repeated id.
function chainIds(session: Pick<PlannedSession, 'id' | 'catchUp'>, sessions?: readonly Pick<PlannedSession, 'id' | 'catchUp'>[]): string[] {
  const byId = new Map((sessions ?? []).map((s) => [s.id, s]));
  const ids = [session.id];
  let next: Pick<PlannedSession, 'id' | 'catchUp'> | undefined = session;
  while (next?.catchUp?.fromId && !ids.includes(next.catchUp.fromId)) {
    ids.push(next.catchUp.fromId);
    next = byId.get(next.catchUp.fromId);
  }
  return ids;
}

// This training's route: by its own id, else that of the row it catches up (pass `sessions` for
// a longer chain). A skipped training shows none; doing it anyway brings it back.
export function routeOfSession(
  session: Pick<PlannedSession, 'id' | 'status' | 'catchUp'>,
  routes: readonly SessionRoute[],
  sessions?: readonly Pick<PlannedSession, 'id' | 'catchUp'>[],
): SessionRoute | undefined {
  if (session.status === 'skipped') return undefined;
  for (const id of chainIds(session, sessions)) {
    const found = routes.find((r) => r.plannedSessionId === id);
    if (found) return found;
  }
  return undefined;
}

// The ids belonging to this training.
const idsOf = (session: Pick<PlannedSession, 'id' | 'catchUp'>, sessions?: readonly Pick<PlannedSession, 'id' | 'catchUp'>[]): Set<string> =>
  new Set(chainIds(session, sessions));

// Choosing a route removes the old ones of this training and its chain and stores on its own id.
export function withSessionRoute(routes: readonly SessionRoute[], session: Pick<PlannedSession, 'id' | 'catchUp'>, route: SessionRoute, sessions?: readonly Pick<PlannedSession, 'id' | 'catchUp'>[]): SessionRoute[] {
  const ids = idsOf(session, sessions);
  return [...routes.filter((r) => !ids.has(r.plannedSessionId)), { ...route, plannedSessionId: session.id }];
}

export function withoutSessionRoute(routes: readonly SessionRoute[], session: Pick<PlannedSession, 'id' | 'catchUp'>, sessions?: readonly Pick<PlannedSession, 'id' | 'catchUp'>[]): SessionRoute[] {
  const ids = idsOf(session, sessions);
  return routes.filter((r) => !ids.has(r.plannedSessionId));
}

// Only routes of trainings that still exist. A skipped row still exists, and a catch-up keeps
// the route of the row it reads, even if that row is gone.
export function routesOfSessions(routes: readonly SessionRoute[], sessions: readonly Pick<PlannedSession, 'id' | 'catchUp'>[]): SessionRoute[] {
  const ids = new Set(sessions.flatMap((s) => chainIds(s, sessions)));
  return routes.filter((r) => ids.has(r.plannedSessionId));
}

// On import the file's routes win per training; the rest of the device stays.
export function mergeSessionRoutes(device: readonly SessionRoute[], incoming: readonly SessionRoute[] | undefined): SessionRoute[] {
  if (!incoming) return [...device];
  const ids = new Set(incoming.map((r) => r.plannedSessionId));
  return [...device.filter((r) => !ids.has(r.plannedSessionId)), ...incoming];
}

const km = (m: number): string => (Math.round(m / 100) / 10).toFixed(1).replace('.', decimalSign());

// The quiet line in Week and on Vandaag, with the climb in tens as on the route screen.
export function sessionRouteLine(route: Pick<SessionRoute, 'style' | 'hill' | 'distanceM' | 'ascentM'>): string {
  return `Route: ${routeKindName(route)}, ${km(route.distanceM)} km, ${round10(route.ascentM)} m`;
}

// The numbers in the Route block of the Briefing. `target` is what the training asks now.
export function sessionRouteFacts(route: Pick<SessionRoute, 'distanceM' | 'ascentM' | 'repeats' | 'hill'>, target?: RouteTarget): string {
  const asks = !!target && askedAscent(target) >= MIN_ASCENT_TARGET_M;
  const base = `${km(route.distanceM)} km, ${climbFact(route.ascentM, asks)}`;
  return route.repeats && route.repeats > 1 ? `${base}, ${(route.hill ? routeWayText.upTimes : routeWayText.upAndDown)(route.repeats)}` : base;
}

// A found loop that is the kept one again: then "Andere route" has to show something else.
export function sameAsKept(proposal: Pick<RouteProposal, 'style' | 'distanceM' | 'ascentM'>, kept: Pick<SessionRoute, 'style' | 'distanceM' | 'ascentM'>): boolean {
  return proposal.style === kept.style && Math.abs(proposal.distanceM - kept.distanceM) < 1 && Math.abs(proposal.ascentM - kept.ascentM) < 1;
}
