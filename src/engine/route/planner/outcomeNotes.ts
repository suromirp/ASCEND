// What a search says besides the loop: missing height, a failure, an old map.

import { routeWayText } from '../../../text/routeWay';
import type { NearbyTerrain } from '../../../models/nearbyTerrain';
import type { RouteProposal, RouteTarget } from '../../../models/route';
import { formatNumberNL } from '../../../utils/number';
import { type TerrainFound, MIN_CLIMB_M, type PlanOutcome, askedAscent, MIN_ASCENT_TARGET_M, type RoutePlans, SHORT_ASCENT } from './planInput';
import { knownHill, unknownHill } from './searchSteps';
import { round10 } from './proposalText';
import { aimWord } from './loopScore';

// The hills on the map, with and without a known height. Undefined without a map.
export function terrainFound(terrain: NearbyTerrain | undefined): TerrainFound | undefined {
  if (!terrain) return undefined;
  const heights = terrain.features.filter(knownHill).map((f) => f.heightM as number);
  const lower = terrain.features.filter((f) => f.kind === 'hill' && f.heightM !== undefined && f.heightM < MIN_CLIMB_M).length;
  const base = { hills: heights.length, unknown: terrain.features.filter(unknownHill).length, lower, radiusM: terrain.radiusM };
  return heights.length > 0 ? { ...base, tallestM: Math.max(...heights) } : base;
}

export const NO_PATH_AT_START = routeWayText.outcome.noPathAtStart;

// A loop with its ascent notice and the number the training asks.
export function notedOutcome(o: PlanOutcome, target: RouteTarget, found?: TerrainFound): PlanOutcome {
  if (!o.ok) return o;
  // Over a hill the route gives the climb that fits in the time, which is no fault of it.
  const notice = o.proposal.hill ? undefined : ascentNotice(o.proposal, target, found);
  // When the training asks ascent, the loop always carries the number.
  const asked = askedAscent(target);
  const asks = asked >= MIN_ASCENT_TARGET_M ? { targetAscentM: asked } : {};
  return notice || asks.targetAscentM !== undefined ? { ok: true, proposal: { ...o.proposal, ...asks, ...(notice ? { notice } : {}) } } : o;
}

// A reversed loop counts the ascent again, so the amber line and the asked number are recomputed
// by the same rule as during the search; a notice that no longer holds disappears.
export function renotedProposal(p: RouteProposal, target: RouteTarget, found?: TerrainFound): RouteProposal {
  const { notice: _notice, targetAscentM: _asked, ...bare } = p;
  const o = notedOutcome({ ok: true, proposal: bare }, target, found);
  return o.ok ? o.proposal : p;
}

// Days the area map is current (as storage/route/nearbyTerrain.ts#TERRAIN_FETCH_DAYS). A map the
// storage marks `stale` is also old.
const MAP_OLD_DAYS = 90;

export function mapAge(terrain: NearbyTerrain | undefined, now: Date): 'none' | 'old' | undefined {
  if (!terrain) return 'none';
  if (terrain.stale) return 'old';
  const at = Date.parse(terrain.fetchedAt);
  return Number.isFinite(at) && now.getTime() - at > MAP_OLD_DAYS * 86_400_000 ? 'old' : undefined;
}

// One line when the area map was missing or old; empty without a loop or with a current map.
// Text only.
export function mapAgeLine(plans: RoutePlans): string {
  if (!plans.map || ![plans.simple, plans.adventure].some((o) => o.ok)) return '';
  return plans.map === 'none'
    ? routeWayText.outcome.mapNone
    : routeWayText.outcome.mapOld;
}

const radiusText = (radiusM: number) => `${formatNumberNL(Math.round(radiusM / 100) / 10, 1)} km`;

// "Geen heuvels" only when the map had none at all: someone living on a hill has slopes below
// them.
function noHillLine(found: TerrainFound): string {
  if (found.lower > 0) return routeWayText.outcome.noneAbove(MIN_CLIMB_M);
  if (found.unknown > 0) return routeWayText.outcome.noneKnown(radiusText(found.radiusM));
  return routeWayText.outcome.noHills(radiusText(found.radiusM));
}

// Notice for a loop under SHORT_ASCENT: what the area offers when the map answered, and what
// this loop has, rounded to ten metres. "Dichtbij", not a radius: only the nearest hills get a
// height.
export function ascentNotice(p: Pick<RouteProposal, 'ascentM'>, target: RouteTarget, found?: TerrainFound): string | undefined {
  const asked = askedAscent(target);
  if (asked < MIN_ASCENT_TARGET_M || p.ascentM >= asked * SHORT_ASCENT) return undefined;
  const m = (v: number) => `${formatNumberNL(round10(v), 0)} m`;
  const loop = target.plannedWalk ? routeWayText.outcome.climbsWalk(m(p.ascentM), m(asked)) : routeWayText.outcome.climbsTraining(m(p.ascentM), m(asked));
  if (!found) return loop;
  if (found.hills > 0 && found.tallestM !== undefined) return routeWayText.outcome.highest(formatNumberNL(Math.round(found.tallestM), 0), loop);
  // A walk without a hill nearby also says where to get the metres, in the same line, so there
  // are at most two amber lines.
  return target.minutes !== undefined ? `${noHillLine(found)} ${loop} ${SUBSTITUTE_LINE}` : `${noHillLine(found)} ${loop}`;
}

// The sentence in the block of a loop that did not come. Without a path at the start the top
// line says it already. `target` only picks the word.
export function failureLine(style: RouteProposal['style'], outcome: Extract<PlanOutcome, { ok: false }>, plainFlat: boolean, target?: Pick<RouteTarget, 'plannedWalk' | 'hillRepeats'>): string {
  // Out and back without a hill (no hill training) searched a path, not a hill.
  const flat = plainFlat || target?.hillRepeats === false;
  if (outcome.at === 'start') return routeWayText.outcome.noLoopAtStart;
  if (outcome.farOff) return routeWayText.outcome.noSecond(aimWord(target));
  if (outcome.reason === 'noElevation') return routeWayText.outcome.noElevation;
  if (outcome.reason === 'nothing' || outcome.reason === 'unmapped') return style === 'simple' ? (flat ? routeWayText.outcome.noPath : routeWayText.outcome.noHillFits(aimWord(target))) : routeWayText.outcome.noLoop;
  // With weak signal the search stops just before its limit and shows what it has.
  if (outcome.reason === 'timeout') return routeWayText.outcome.late;
  return routeWayText.outcome.silent;
}

export const SUBSTITUTE_LINE = routeWayText.outcome.substitute;

// What was found nearby in one line, and where else to get the height. Only for a training with
// ascent; no map, no count. Text only.
export function searchLines(plans: RoutePlans, target: RouteTarget): string[] {
  if (plans.notice) return [plans.notice];
  const asked = askedAscent(target);
  if (asked < MIN_ASCENT_TARGET_M) return [];
  const outcomes = [plans.simple, plans.adventure];
  const made = outcomes.flatMap((o) => (o.ok ? [o.proposal] : []));
  // When the route planner did not answer, no count and no substitute.
  if (made.length === 0 && outcomes.some((o) => !o.ok && o.reason !== 'nothing' && o.reason !== 'unmapped')) return [];
  const lines: string[] = [];
  const f = plans.found;
  // When a loop already says what is nearby, do not count again.
  if (f && !made.some((p) => p.notice)) {
    const tallest = f.tallestM === undefined ? undefined : `${formatNumberNL(Math.round(f.tallestM), 0)} m`;
    if (f.hills === 0) lines.push(f.lower > 0 ? noHillLine(f) : f.unknown > 0 ? routeWayText.outcome.unknownNearby : routeWayText.outcome.noneNearby);
    else if (f.hills === 1) lines.push(tallest ? routeWayText.outcome.oneNearby(tallest) : routeWayText.outcome.oneNearbyPlain);
    else lines.push(tallest ? routeWayText.outcome.someNearby(f.hills, tallest) : routeWayText.outcome.someNearbyPlain(f.hills));
  }
  // What the training asks, without repeating a substitute. No stairs or treadmill advice for a
  // walk you plan yourself.
  if (!target.plannedWalk && !made.some((p) => p.hill) && !made.some((p) => p.ascentM >= asked * SHORT_ASCENT) && !made.some((p) => p.notice?.includes(SUBSTITUTE_LINE))) lines.push(SUBSTITUTE_LINE);
  return lines;
}
