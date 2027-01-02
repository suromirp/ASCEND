// Searches a route: nearby terrain (cached), the router (BRouter, else Valhalla) and the loop
// engine. The whole has a time limit and never throws: loops, offline or timeout. No route is
// saved. Nothing leaves the phone before consent, and then only the rounded place, your current
// position or your fixed point.

import { MetaRepo } from '../core/database';
import { grantTerrainConsent, getNearbyTerrain, getTerrainFailure, refreshNearbyTerrain } from './nearbyTerrain';
import { brouterRoute, phoneFirst } from '../../integrations/brouter';
import { phoneCovers, wakePhoneRoutes } from '../../integrations/phoneRoutes';
import { valhallaRoute } from '../../integrations/valhalla';
import { isOffline, routeWithFallback } from '../../integrations/routing';
import { routeHeights } from '../../integrations/ahnHeights';
import { withTileHeights } from '../../integrations/elevationTiles';
import { proposeRoutes } from '../../engine/route/planner/proposeRoutes';
import { goesOverHill } from '../../engine/route/planner/hillRoute';
import { hillAt } from '../../engine/route/hills';
import { loadOpenHills } from '../../data/openPlaces/load';
import { partialPlans, settleShown } from '../../engine/route/earlyLoop';
import { earlyShow } from './earlyShow';
import type { LoopOptions, RoutePlans } from '../../engine/route/planner/planInput';
import { roundStart } from '../../engine/route/routeTarget';
import type { NearbyTerrain, TerrainFailure, TerrainFeature } from '../../models/nearbyTerrain';
import { otherLoopFailLine, proposeOtherLoop, type OtherLoopChoice, type OtherLoopResult } from '../../engine/route/routeOtherLoop';
import type { AvoidArea, HeightFn, HillKind, HillSpot, RouteAnswer, RouteFn, RoutePoint, RouteProposal, RouteStyle, RouteTarget } from '../../models/route';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';

const CONSENT_KEY = 'routeProposalAsked';
export const PROPOSAL_LIMIT_MS = 30_000;
// Hills and paths get at most a third of the limit, or weak reception left nothing for the
// router. If the map is late the planner searches without it, the request runs on into the
// cache, and "Opnieuw" has it.
const TERRAIN_STEP_LIMIT_MS = 10_000;
// This long before the limit the planner asks nothing more and returns the loops it has.
const ROUTE_FINISH_MS = 1_000;
const HILL_LIST_MS = 2_000;
const hillFromList = async (start: RoutePoint): Promise<HillSpot | undefined> => hillAt((await loadOpenHills()).hills, start);

export async function hasRouteConsent(): Promise<boolean> {
  try {
    return (await MetaRepo.get<string>(CONSENT_KEY)) === 'yes';
  } catch {
    return false;
  }
}

// Consent also covers searching hills: OpenStreetMap gets the rounded place, or with an exact start that point to
// four decimals.
export async function grantRouteConsent(): Promise<void> {
  try {
    await MetaRepo.set(CONSENT_KEY, 'yes');
  } catch {
    // Without storage the app asks again next time.
  }
  await grantTerrainConsent();
}

export type RouteSearch = { kind: 'plans'; plans: RoutePlans } | { kind: 'offline' } | { kind: 'timeout' };

export interface RouteSearchDeps {
  // Closing the panel stops the search: no more calls go out.
  signal?: AbortSignal;
  route?: RouteFn;
  terrain?: (place: { name: string; lat: number; lon: number }, exact: boolean, needScenery?: boolean) => Promise<NearbyTerrain | undefined>;
  // What was cached when the map does not answer in time.
  cachedTerrain?: (place: { name: string; lat: number; lon: number }, exact: boolean) => Promise<NearbyTerrain | undefined>;
  // Why the map last failed to arrive, from the terrain cache.
  terrainFailure?: (place: { name: string; lat: number; lon: number }, exact: boolean) => Promise<TerrainFailure | undefined>;
  offline?: () => boolean;
  // Whether the phone itself works out routes here (integrations/phoneRoutes.ts), so no internet is needed.
  onPhone?: (start: RoutePoint) => boolean;
  limitMs?: number;
  // The running step for the searching line; text only.
  onStep?: (step: RouteSearchStep) => void;
  // Where hills and paths are searched with a precise start; by default that point.
  terrainAt?: RoutePoint;
  // Areas the loop must avoid.
  avoid?: AvoidArea[];
  // Absent means on.
  avoidBigRoads?: boolean;
  // The point the loop must pass. In memory only.
  via?: RoutePoint;
  // The sides that are done in this search, for "Andere route" (routeOtherLoop.ts).
  seen?: readonly number[];
  // "Simpel" with a priority, and the driving time. In memory only.
  loop?: LoopOptions;
  // Height along a line, by default AHN in the Netherlands and else the tiles of Mapterhorn; null uses the router's
  // height. With an own `route` (tests) no tiles unless given.
  heights?: HeightFn | null;
  // The hill at the start, by default from the list of the whole country; with an own `route` (tests) none unless given.
  hillAt?: (start: RoutePoint) => Promise<HillSpot | undefined>;
  // Which route over the hill shows first.
  hillKind?: HillKind;
  // The loop that comes first: it is heard of as soon as the planner has it (onPartial).
  named?: RouteStyle;
  // You chose that kind yourself, so a route over the hill does not go before it.
  ownKind?: boolean;
  onPartial?: (plans: RoutePlans) => void;
  // After Langer or Korter: only a loop that makes the step may show early.
  accept?: (proposal: RouteProposal) => boolean;
  // What the search knows so far, for the map while you wait: the points it aims for and the hills and paths.
  onSketch?: (sketch: RouteSketch) => void;
}

export type RouteSearchStep = 'terrain' | 'routes';

export interface RouteSketch {
  aim?: RoutePoint[];
  features?: TerrainFeature[];
}

// The search stopped waiting for the map after this many seconds (it may still arrive).
export const gaveUpFailure = (ms: number, now = new Date()): TerrainFailure => ({ at: now.toISOString(), tries: [], gaveUpAfterS: Math.round(ms / 1000) });
// Only a reason from this attempt counts.
export const failureSince = (failure: TerrainFailure | undefined, sinceMs: number): TerrainFailure | undefined =>
  failure && Date.parse(failure.at) >= sinceMs ? failure : undefined;

// `exactStart` is a real point of the user: the loop starts and ends exactly there, and
// OpenStreetMap searches around it (four decimals, its own cache entry).
export async function findRoutes(place: { lat: number; lon: number }, target: RouteTarget, deps: RouteSearchDeps = {}, exactStart?: RoutePoint): Promise<RouteSearch> {
  const rounded = roundStart(exactStart ?? place);
  const start = exactStart ?? rounded;
  const own = await worksHere(deps, start);
  if (own === 'offline') return { kind: 'offline' };
  const limitMs = deps.limitMs ?? PROPOSAL_LIMIT_MS;
  const budget = searchBudget(limitMs);
  const began = Date.now();
  const guarded = guardedRoute(deps, began, budget.routesUntilMs);
  // The list is on the phone, so this takes no call; without it in time there is simply no route over a hill.
  const hillOf = deps.hillAt ?? (deps.route ? undefined : hillFromList);
  const hill = hillOf && goesOverHill(target) ? await withTimeout(hillOf(start), HILL_LIST_MS).catch(() => undefined) : undefined;
  const early = earlyShow(deps.named, target, deps.onPartial, guarded.stopped, deps.accept, deps.ownKind);
  // The map shows where a call aims before its answer is there.
  const route: RouteFn = (waypoints, options) => {
    if (!guarded.stopped()) deps.onSketch?.({ aim: waypoints });
    return guarded.route(waypoints, options);
  };
  const terrainOf = deps.terrain ?? ((p, exact, needScenery) => refreshNearbyTerrain(p, { exact, ...(needScenery ? { needScenery } : {}) }).catch(() => getNearbyTerrain(p, exact)));
  const cachedOf = deps.cachedTerrain ?? getNearbyTerrain;
  const search = (async (): Promise<RouteSearch> => {
    // Without hills and paths the planner still finds a loop, on points around the start.
    deps.onStep?.('terrain');
    const terrainPlace = { name: '', ...(exactStart ? deps.terrainAt ?? exactStart : rounded) };
    // When the search stopped waiting, the map fetch runs on into the cache.
    let gaveUp = false;
    // The phone answers in a moment, so it does not wait for a newer map than the one kept here: that comes in beside it.
    const kept = own === 'phone' ? await withTimeout(cachedOf(terrainPlace, !!exactStart), budget.cacheMs).catch(() => undefined) : undefined;
    const asked = terrainOf(terrainPlace, !!exactStart);
    if (kept) asked.catch(() => undefined);
    const terrain = kept ?? await withTimeout(asked, budget.terrainMs).catch((err: unknown) => {
      if (err instanceof TimeoutError) gaveUp = true;
      return withTimeout(cachedOf(terrainPlace, !!exactStart), budget.cacheMs).catch(() => undefined);
    });
    if (!guarded.stopped()) {
      deps.onStep?.('routes');
      if (terrain) deps.onSketch?.({ features: terrain.features });
    }
    const found = await proposeRoutes({ start, target, terrain, anchor: !!exactStart, onLoop: early.onLoop, onHill: early.onHill, ...(hill ? { hill, hillKind: deps.hillKind } : {}), ...(deps.avoid && deps.avoid.length > 0 ? { avoid: deps.avoid } : {}), ...(deps.loop ? { loop: deps.loop } : {}) }, route);
    const plans = settleShown(found, early.shown(), target, deps.loop?.ascentLean);
    // Without a map add the reason, so the sheet can say it.
    if (plans.map === 'none') {
      const failure = gaveUp ? gaveUpFailure(budget.terrainMs) : failureSince(await withTimeout((deps.terrainFailure ?? getTerrainFailure)(terrainPlace, !!exactStart), budget.cacheMs).catch(() => undefined), began);
      if (failure) plans.mapFailure = failure;
    }
    const reasons = [plans.simple, plans.adventure].map((o) => (o.ok ? undefined : o.reason));
    if (reasons.every((r) => r === 'offline')) return { kind: 'offline' };
    // No loop at all and out of time: that is the timeout line, with the step.
    if (reasons.every((r) => r === 'timeout')) return { kind: 'timeout' };
    return { kind: 'plans', plans };
  })();
  try {
    return await withTimeout(search, limitMs);
  } catch {
    guarded.stop();
    // Out of time with a loop on the screen: that loop stays.
    const shown = early.shown();
    if (!shown) return { kind: 'timeout' };
    const { more: _more, ...plans } = early.plans() ?? partialPlans(shown.style, shown.proposal);
    const other = shown.style === 'simple' ? 'adventure' : 'simple';
    return { kind: 'plans', plans: { ...plans, [other]: { ok: false, reason: 'timeout' } } };
  } finally {
    early.done();
  }
}

async function worksHere(deps: RouteSearchDeps, start: RoutePoint): Promise<'phone' | 'online' | 'offline'> {
  if (!deps.onPhone) await wakePhoneRoutes();
  if ((deps.onPhone ?? ((at) => phoneCovers([at])))(start)) return 'phone';
  return (deps.offline ?? isOffline)() ? 'offline' : 'online';
}

// The router with the time limit: after it or after closing the work behind stops, and just
// before it a running call answers as timed out, so the planner keeps the best loop.
function guardedRoute(deps: RouteSearchDeps, began: number, routesUntilMs: number): { route: RouteFn; stopped: () => boolean; stop: () => void } {
  let over = false;
  const stopped = () => over || deps.signal?.aborted === true;
  const quiet = deps.avoidBigRoads !== false;
  const planner = deps.route ?? phoneFirst(routeWithFallback([brouterRoute({ quiet }), valhallaRoute({ quiet })], undefined, stopped), { quiet });
  // Height from tiles within the same limit; if too late, the router's height.
  const heights = deps.heights === undefined ? (deps.route ? undefined : routeHeights()) : deps.heights ?? undefined;
  // Half a second stays, so the line with the router's height still returns before the limit.
  const inner = heights ? withTileHeights(planner, heights, () => began + routesUntilMs - Date.now() - 500) : planner;
  const route: RouteFn = (waypoints, options) => {
    if (stopped()) return Promise.resolve({ ok: false, reason: 'timeout' });
    const left = began + routesUntilMs - Date.now();
    if (left <= 0) {
      over = true;
      return Promise.resolve({ ok: false, reason: 'timeout' });
    }
    return withTimeout(inner(waypoints, options), left).catch((err: unknown): RouteAnswer => {
      // Only the limit stops the rest; another source error is an error, not a timeout.
      if (!(err instanceof TimeoutError)) return { ok: false, reason: 'error' };
      over = true;
      return { ok: false, reason: 'timeout' };
    });
  };
  return { route, stopped, stop: () => { over = true; } };
}

// One new search for a choice other than "Andersom", with the same sources, rounding and limit
// as findRoutes. Cached terrain first. Never throws, and the current loop stays.
export async function findOtherLoop(
  place: { lat: number; lon: number },
  target: RouteTarget,
  choice: Exclude<OtherLoopChoice, 'reverse'>,
  previous: RouteProposal,
  deps: RouteSearchDeps = {},
  exactStart?: RoutePoint,
): Promise<OtherLoopResult> {
  const rounded = roundStart(exactStart ?? place);
  const start = exactStart ?? rounded;
  if ((await worksHere(deps, start)) === 'offline') return { ok: false, line: otherLoopFailLine('offline') };
  const limitMs = deps.limitMs ?? PROPOSAL_LIMIT_MS;
  const budget = searchBudget(limitMs);
  const guarded = guardedRoute(deps, Date.now(), budget.routesUntilMs);
  const terrainOf = deps.terrain ?? ((p, exact, needScenery) => refreshNearbyTerrain(p, { exact, ...(needScenery ? { needScenery } : {}) }).catch(() => getNearbyTerrain(p, exact)));
  const cachedOf = deps.cachedTerrain ?? getNearbyTerrain;
  const search = (async (): Promise<OtherLoopResult> => {
    const terrainPlace = { name: '', ...(exactStart ? deps.terrainAt ?? exactStart : rounded) };
    // A saved place without water and forest is asked again once, in the same request.
    const needScenery = choice === 'water' || choice === 'wood';
    const cached = await withTimeout(cachedOf(terrainPlace, !!exactStart), budget.cacheMs).catch(() => undefined);
    const terrain = cached && (!needScenery || cached.scenery) ? cached : (await withTimeout(terrainOf(terrainPlace, !!exactStart, needScenery), budget.terrainMs).catch(() => undefined)) ?? cached;
    return proposeOtherLoop({ start, target, terrain, anchor: !!exactStart, ...(deps.avoid && deps.avoid.length > 0 ? { avoid: deps.avoid } : {}) }, guarded.route, choice, previous, deps.via, deps.seen);
  })();
  try {
    return await withTimeout(search.catch((): OtherLoopResult => ({ ok: false, line: otherLoopFailLine('error') })), limitMs);
  } catch {
    guarded.stop();
    return { ok: false, line: otherLoopFailLine('timeout') };
  }
}

// Splits the limit: hills and paths at most a third, the router up to just before the end. With
// small test limits the parts scale.
export function searchBudget(limitMs: number): { terrainMs: number; cacheMs: number; routesUntilMs: number } {
  return {
    terrainMs: Math.min(TERRAIN_STEP_LIMIT_MS, Math.round(limitMs / 3)),
    cacheMs: Math.min(2_000, Math.round(limitMs / 10)),
    routesUntilMs: limitMs - Math.min(ROUTE_FINISH_MS, Math.round(limitMs / 5)),
  };
}
