// Adjusting a proposed loop, the pure part: other way round (same points backwards, no search),
// longer or shorter (a new search, never below 1 km), avoiding a piece, and the loop in pieces.
// It plans and saves nothing and holds while the sheet is open.

import { routeWayText } from '../../text/routeWay';
import type { AvoidArea, LineHeightKind, RoutePoint, RouteProposal, RouteStyle, RouteTarget } from '../../models/route';
import { hysteresisLine, lineThresholdM } from './elevation';
import { isTimedRun } from './planner/loopBand';
import { askedRunMinutes, minutesText } from './planner/runTime';
import { runRouteText } from '../../text/runRoute';
import { ascentOf, cumulative, metersBetween } from './routeGeometry';
import { formatNumberNL } from '../../utils/number';

// Below a kilometre a loop is no training, so none is searched.
export const MIN_LOOP_KM = 1;
// Longer adds up to half, and for a short training up to 2 km.
const MAX_LONGER_SHARE = 0.5;
const MIN_LONGER_KM = 2;
// At most this many pieces to avoid, because each makes the router request heavier.
export const MAX_AVOID = 3;
// The circle around a piece's middle that the router avoids: a quarter of the piece, within
// these limits.
const AVOID_MIN_M = 60;
export const AVOID_MAX_M = 200;
// This close to the start a piece cannot be avoided, since the loop begins there.
const AVOID_START_M = 100;

const kmText = (km: number) => `${formatNumberNL(Math.round(km * 10) / 10, 1)} km`;

// Half a kilometre steps for a short training, else a whole one.
export const adjustStepKm = (trainingKm: number): number => (trainingKm < 5 ? 0.5 : 1);

// How far "Langer" may go.
export const maxLoopKm = (trainingKm: number): number => Math.round(Math.max(trainingKm * (1 + MAX_LONGER_SHARE), trainingKm + MIN_LONGER_KM) * 10) / 10;

// The goal searched with: the training's goal with the distance adjusted and all other fields
// kept, because the planner sentences read them. The only goal useRouteSearch passes to
// findRoutes. A refused step says why.
export function searchTarget(training: RouteTarget, deltaKm: number): RouteTarget {
  if (!(deltaKm !== 0) || !Number.isFinite(deltaKm)) return training;
  const longer = (km: number) => Math.round((km + deltaKm) * 10) / 10;
  // A run on time moves along with its distance, or the search would keep the old length.
  const run = training.run?.flatKm !== undefined ? { run: { ...training.run, flatKm: longer(training.run.flatKm), moved: true } } : {};
  return { ...training, distanceKm: longer(training.distanceKm), ...run };
}

// `plannedWalk`: the line then says "deze wandeling".
export function stepDistance(trainingKm: number, deltaKm: number, dir: 'longer' | 'shorter', plannedWalk = false, step = adjustStepKm(trainingKm)): { ok: true; deltaKm: number } | { ok: false; line: string } {
  return withinLengths(trainingKm, Math.round((deltaKm + (dir === 'longer' ? step : -step)) * 10) / 10, dir, plannedWalk);
}

/** The length itself against the shortest and longest loop, for a step of any size. */
export function withinLengths(trainingKm: number, next: number, dir: 'longer' | 'shorter', plannedWalk = false): { ok: true; deltaKm: number } | { ok: false; line: string } {
  const total = Math.round((trainingKm + next) * 10) / 10;
  if (dir === 'shorter' && !(total >= MIN_LOOP_KM)) return { ok: false, line: routeWayText.adjust.tooShort(formatNumberNL(MIN_LOOP_KM, 0)) };
  if (dir === 'longer' && !(total <= maxLoopKm(trainingKm))) return { ok: false, line: plannedWalk ? routeWayText.adjust.tooLongWalk(kmText(maxLoopKm(trainingKm))) : routeWayText.adjust.tooLong(kmText(maxLoopKm(trainingKm))) };
  return { ok: true, deltaKm: next };
}

// The same points backwards. Distance stays; climb is counted again, since up becomes down.
// "Simpel" goes there and back, so it has no other side.
export const canReverse = (p: Pick<RouteProposal, 'style'>): boolean => p.style === 'adventure';

// Surface belongs to the step ending at a point, so reversing shifts it by one. `bigRoad`
// belongs to both ends and stays.
function reversedPoints(points: readonly RoutePoint[]): RoutePoint[] {
  const n = points.length;
  return [...points].reverse().map((pt, j) => {
    const { surface: _old, ...rest } = pt;
    const surface = j >= 1 ? points[n - j].surface : undefined;
    return surface ? { ...rest, surface } : rest;
  });
}

export function reverseProposal(p: RouteProposal): RouteProposal {
  const points = reversedPoints(p.points);
  const threshold = lineThresholdM(points.map((x) => x.ele), p.height?.kind);
  return { ...p, points, ascentM: ascentOf(points, threshold) };
}

export interface LoopPiece {
  index: number;
  // Where the piece starts and ends, in metres from the start.
  fromM: number;
  toM: number;
  distanceM: number;
  // Added with the hysteresis of the whole loop and split over pieces, so they sum to the loop.
  // Undefined without any height.
  ascentM: number | undefined;
  points: RoutePoint[];
}

// A kilometre up to 10 km, two up to 20 km, beyond that ten pieces.
export function pieceLengthM(totalM: number): number {
  if (totalM <= 10_000) return 1000;
  if (totalM <= 20_000) return 2000;
  return Math.ceil(totalM / 10 / 1000) * 1000;
}

// A point at `meters` along the line, with height when both sides know it.
function pointAt(points: RoutePoint[], cum: number[], meters: number): RoutePoint {
  const i = Math.max(1, cum.findIndex((c) => c >= meters));
  const span = cum[i] - cum[i - 1];
  const t = span > 0 ? (meters - cum[i - 1]) / span : 0;
  const a = points[i - 1];
  const b = points[i];
  const p: RoutePoint = { lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t };
  if (a.ele !== undefined && b.ele !== undefined) p.ele = a.ele + (b.ele - a.ele) * t;
  return p;
}

// A last piece under 30 percent of a piece merges with the previous. `kind` sets the height
// threshold; without it the router's.
export function loopPieces(points: RoutePoint[], kind?: LineHeightKind): LoopPiece[] {
  if (points.length < 2) return [];
  const cum = cumulative(points);
  const total = cum[cum.length - 1];
  if (!(total > 0)) return [];
  const len = pieceLengthM(total);
  const edges: number[] = [0];
  for (let at = len; at < total; at += len) edges.push(at);
  if (edges.length > 1 && total - edges[edges.length - 1] < len * 0.3) edges.pop();
  edges.push(total);
  const ele = points.map((p) => p.ele);
  const known = ele.some((e) => e !== undefined && Number.isFinite(e));
  const line = hysteresisLine(ele, lineThresholdM(ele, kind));
  const pieces: LoopPiece[] = [];
  for (let k = 0; k + 1 < edges.length; k++) {
    const fromM = edges[k];
    const toM = edges[k + 1];
    // A step from i-1 to i belongs to the piece it starts in.
    let up = 0;
    let anyEle = false;
    for (let i = 1; i < points.length; i++) {
      if (cum[i - 1] < fromM || cum[i - 1] >= toM) continue;
      const d = line[i] - line[i - 1];
      if (d > 0) up += d;
      if (ele[i] !== undefined && ele[i - 1] !== undefined) anyEle = true;
    }
    const inner = points.filter((_, i) => cum[i] > fromM && cum[i] < toM);
    pieces.push({
      index: k,
      fromM,
      toM,
      distanceM: toM - fromM,
      ascentM: known && anyEle ? up : undefined,
      points: [pointAt(points, cum, fromM), ...inner, pointAt(points, cum, toM)],
    });
  }
  return pieces;
}

// Distance to 0.1 km and climb in whole metres.
export function pieceLine(p: LoopPiece): string {
  const from = formatNumberNL(Math.round(p.fromM / 100) / 10, 1);
  const to = formatNumberNL(Math.round(p.toM / 100) / 10, 1);
  const up = p.ascentM === undefined ? routeWayText.adjust.unknownHeight : routeWayText.adjust.up(formatNumberNL(Math.round(p.ascentM), 0));
  return routeWayText.adjust.piece(from, to, kmText(p.distanceM / 1000), up);
}

// Metres from p to segment a-b, flat around p (accurate to a metre at this scale).
export function toSegmentM(p: RoutePoint, a: RoutePoint, b: RoutePoint): number {
  const k = Math.cos((p.lat * Math.PI) / 180);
  const ax = (a.lon - p.lon) * k, ay = a.lat - p.lat;
  const bx = (b.lon - p.lon) * k, by = b.lat - p.lat;
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
  const x = ax + dx * t, y = ay + dy * t;
  return Math.sqrt(x * x + y * y) * 111_195;
}

// A long straight stretch straight through the circle also counts.
export function crossesArea(points: readonly RoutePoint[], area: AvoidArea): boolean {
  if (points.length === 1) return metersBetween(points[0], area) <= area.radiusM;
  for (let i = 1; i < points.length; i++) {
    if (toSegmentM(area, points[i - 1], points[i]) <= area.radiusM) return true;
  }
  return false;
}

export const crossesAny = (points: readonly RoutePoint[], areas: readonly AvoidArea[] | undefined): boolean => (areas ?? []).some((a) => crossesArea(points, a));
export const insideAny = (p: RoutePoint, areas: readonly AvoidArea[] | undefined): boolean => (areas ?? []).some((a) => metersBetween(p, a) <= a.radiusM);

// A tap this close to the loop means that part of it: about a finger at the zoom a loop fills.
const TAP_ON_LOOP_M = 120;
// The stretch around the tap that "Vermijd dit stuk" avoids, in metres on each side.
const AROUND_TAP_M = 300;

// The stretch of the loop around a tapped point; undefined when the tap is not on the loop.
export function pieceAround(points: RoutePoint[], tap: RoutePoint): LoopPiece | undefined {
  if (points.length < 2) return undefined;
  const cum = cumulative(points);
  let best = { away: Infinity, at: 0 };
  for (let i = 1; i < points.length; i++) {
    const away = toSegmentM(tap, points[i - 1], points[i]);
    if (away >= best.away) continue;
    // Where on this step the tap lies nearest, flat around the tap.
    const k = Math.cos((tap.lat * Math.PI) / 180);
    const [ax, ay] = [(points[i - 1].lon - tap.lon) * k, points[i - 1].lat - tap.lat];
    const [dx, dy] = [(points[i].lon - points[i - 1].lon) * k, points[i].lat - points[i - 1].lat];
    const along = dx || dy ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy))) : 0;
    best = { away, at: cum[i - 1] + (cum[i] - cum[i - 1]) * along };
  }
  if (!(best.away <= TAP_ON_LOOP_M)) return undefined;
  const total = cum[cum.length - 1];
  const fromM = Math.max(0, best.at - AROUND_TAP_M);
  const toM = Math.min(total, best.at + AROUND_TAP_M);
  const inner = points.filter((_, i) => cum[i] > fromM && cum[i] < toM);
  return { index: 0, fromM, toM, distanceM: toM - fromM, ascentM: undefined, points: [pointAt(points, cum, fromM), ...inner, pointAt(points, cum, toM)] };
}

// A circle around the middle of the piece, or why it cannot.
export function avoidPiece(piece: LoopPiece, start: RoutePoint, avoided: readonly AvoidArea[]): { ok: true; area: AvoidArea } | { ok: false; line: string } {
  if (avoided.length >= MAX_AVOID) return { ok: false, line: routeWayText.adjust.maxAvoid(MAX_AVOID) };
  const cum = cumulative(piece.points);
  const mid = pointAt(piece.points, cum, cum[cum.length - 1] / 2);
  const radiusM = Math.round(Math.max(AVOID_MIN_M, Math.min(AVOID_MAX_M, piece.distanceM / 4)));
  if (metersBetween(mid, start) <= radiusM + AVOID_START_M) return { ok: false, line: routeWayText.adjust.atStart };
  return { ok: true, area: { lat: mid.lat, lon: mid.lon, radiusM } };
}

export interface LoopAdjust {
  deltaKm: number;
  avoid: AvoidArea[];
  reversed: RouteStyle[];
  // The kind that comes first in the search with this key: the one that really became longer or shorter, or that you were
  // changing. Only for a run on time.
  lead?: { key: string; style: RouteStyle };
}

export const NO_ADJUST: LoopAdjust = { deltaKm: 0, avoid: [], reversed: [] };
export const isAdjusted = (a: LoopAdjust): boolean => a.deltaKm !== 0 || a.avoid.length > 0 || a.reversed.length > 0;

// What is adjusted now, in one line; empty if nothing.
export function adjustSummary(a: LoopAdjust, training: RouteTarget, style: RouteStyle | undefined): string {
  const parts: string[] = [];
  // A run on time says the time: its steps count from the loop you saw, so longer than that can be shorter than the training.
  if (a.deltaKm !== 0 && isTimedRun(training)) parts.push(runRouteText.searchedFor(minutesText(askedRunMinutes(searchTarget(training, a.deltaKm)) ?? 0)));
  else if (a.deltaKm !== 0) parts.push(routeWayText.adjust[a.deltaKm > 0 ? 'longer' : 'shorter'](kmText(training.distanceKm + a.deltaKm)));
  if (style && a.reversed.includes(style)) parts.push(routeWayText.adjust.otherWay);
  // A stretch you avoided is said in a sentence of its own.
  const avoided = a.avoid.length > 0 ? routeWayText.adjust.avoided(a.avoid.length) : '';
  const rest = parts.length > 0 ? routeWayText.adjust.summary(parts.join(', ')) : '';
  return [rest, avoided].filter(Boolean).join(' ');
}

export type AdjustAction = 'longer' | 'shorter' | 'avoid';

// The line when adjusting failed and the loop stays.
export function adjustFailLine(action: AdjustAction, kind: 'offline' | 'timeout' | 'failed'): string {
  if (kind === 'offline') return routeWayText.adjust.offline;
  if (kind === 'timeout') return routeWayText.adjust.late;
  if (action === 'avoid') return routeWayText.adjust.noWayAround;
  return action === 'longer' ? routeWayText.adjust.noLonger : routeWayText.adjust.noShorter;
}

// A loop under MIN_LOOP_KM after adjusting counts as failed.
export const tooTiny = (p: Pick<RouteProposal, 'distanceM'>): boolean => !(p.distanceM >= MIN_LOOP_KM * 1000);

// Key of an adjustment state for the search key.
export const adjustKey = (a: LoopAdjust): string => `${a.deltaKm}|${a.avoid.map((x) => `${x.lat.toFixed(5)},${x.lon.toFixed(5)},${x.radiusM}`).join(';')}`;

// A finished adjustment stays (the new loop arrived) or everything returns to before, with the
// reason: offline, late or no loop.
export function settleAdjust(
  action: AdjustAction,
  style: RouteStyle | undefined,
  search: { kind: 'offline' | 'timeout' } | { kind: 'plans'; plans: Record<RouteStyle, { ok: boolean }> },
): { keep: true } | { keep: false; line: string } {
  if (search.kind !== 'plans') return { keep: false, line: adjustFailLine(action, search.kind) };
  const fine = style ? search.plans[style].ok : search.plans.simple.ok || search.plans.adventure.ok;
  return fine ? { keep: true } : { keep: false, line: adjustFailLine(action, 'failed') };
}
