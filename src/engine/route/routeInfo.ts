// What shows under the chosen loop without anything leaving the phone: the time back in
// daylight, the elevation profile, the surface and the bail point. Pure: stores and plans
// nothing.

import { routeWayText } from '../../text/routeWay';
import type { RoutePoint, RouteProposal } from '../../models/route';
import { formatNumberNL } from '../../utils/number';
import { isNearlyFlat } from './elevation';
import { cumulative, metersBetween, repeatedShare } from './routeGeometry';
import { sunDay } from './sun';

const pad = (n: number) => String(n).padStart(2, '0');
const clock = (minute: number) => {
  const m = ((Math.round(minute) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
};
const km1 = (m: number) => `${formatNumberNL(Math.round(m / 100) / 10, 1)} km`;

// The daylight line shows from an hour before sunset.
const DARK_MARGIN_MIN = 60;

export interface BackLineInput {
  // Training day and today as YYYY-MM-DD. Only today has a known start (now).
  date: string;
  today: string;
  // Now, in minutes after local midnight.
  nowMin: number;
  durationMin: number | undefined;
  // The place, rounded like the start point that leaves the phone.
  place: { lat: number; lon: number };
  utcOffsetMin: number;
  enabled: boolean;
}

// Only when you are back within an hour of sunset or later. There is no planned start time: the
// start is now, and only today.
export function backLine(i: BackLineInput): string | undefined {
  if (!i.enabled || i.durationMin === undefined || !(i.durationMin > 0) || i.date !== i.today) return undefined;
  const day = sunDay(i.date, i.place.lat, i.place.lon, i.utcOffsetMin);
  if (typeof day === 'string' || day.sunset < day.sunrise) return undefined;
  // Before sunrise it is about the morning, which the lamp in "De avond ervoor" covers.
  if (i.nowMin < day.sunrise) return undefined;
  const back = i.nowMin + i.durationMin;
  if (back < day.sunset - DARK_MARGIN_MIN) return undefined;
  const backAt = clock(Math.round(back / 5) * 5);
  const past = i.nowMin >= day.sunset || back >= day.sunset;
  return routeWayText.backLine(backAt, past, clock(day.sunset));
}

// Steeper than this (8 percent) is amber in the profile.
export const STEEP_GRADE = 0.08;
const PROFILE_WIDTH = 320;
const PROFILE_HEIGHT = 64;
// With less height difference than this a profile would exaggerate a flat loop.
const MIN_RANGE_M = 30;
// One profile segment is at most this long.
const SEGMENT_M = 100;

interface ProfileSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  steep: boolean;
}

export type ElevationProfile =
  | { kind: 'flat'; line: string }
  | { kind: 'profile'; width: number; height: number; segments: ProfileSegment[]; lowM: number; highM: number; steepM: number; line: string };

// Height at distance `at` along the line, between the two points with height around it.
function heightAt(dist: number[], ele: number[], at: number): number {
  let hi = dist.findIndex((d) => d >= at);
  if (hi < 0) hi = dist.length - 1;
  if (hi === 0) return ele[0];
  const lo = hi - 1;
  const span = dist[hi] - dist[lo];
  return span > 0 ? ele[lo] + ((ele[hi] - ele[lo]) * (at - dist[lo])) / span : ele[hi];
}

// Profile from the heights the loop already has, without fetching. Undefined without heights; a
// flat loop gets a line of text instead. Heights are averaged over three steps so that one metre
// of noise does not make a steep segment.
export function elevationProfile(p: Pick<RouteProposal, 'points' | 'ascentM'>): ElevationProfile | undefined {
  const withEle = p.points.map((pt, i) => ({ pt, i })).filter((x) => x.pt.ele !== undefined);
  if (withEle.length < 2 || p.points.length < 2) return undefined;
  const cum = cumulative(p.points as RoutePoint[]);
  const total = cum[cum.length - 1];
  if (!(total > 0)) return undefined;
  if (isNearlyFlat(p.ascentM)) return { kind: 'flat', line: routeWayText.details.flat };
  const dist = withEle.map((x) => cum[x.i]);
  const ele = withEle.map((x) => x.pt.ele as number);
  const n = Math.min(60, Math.max(12, Math.round(total / SEGMENT_M)));
  const raw = Array.from({ length: n + 1 }, (_, k) => heightAt(dist, ele, (total * k) / n));
  const smooth = raw.map((h, k) => (k === 0 || k === n ? h : (raw[k - 1] + h + raw[k + 1]) / 3));
  const lowM = Math.min(...smooth);
  const highM = Math.max(...smooth);
  const range = Math.max(highM - lowM, MIN_RANGE_M);
  const step = total / n;
  const x = (k: number) => (k / n) * PROFILE_WIDTH;
  // A margin above and below keeps the line off the edge of the box.
  const edge = 4;
  const y = (h: number) => PROFILE_HEIGHT - edge - ((h - lowM) / range) * (PROFILE_HEIGHT - 2 * edge);
  const segments: ProfileSegment[] = [];
  let steepM = 0;
  for (let k = 0; k < n; k++) {
    const steep = Math.abs(smooth[k + 1] - smooth[k]) / step > STEEP_GRADE;
    if (steep) steepM += step;
    segments.push({ x1: x(k), y1: y(smooth[k]), x2: x(k + 1), y2: y(smooth[k + 1]), steep });
  }
  const steepNote = steepM >= SEGMENT_M ? routeWayText.details.steep(km1(steepM)) : '';
  const line = routeWayText.details.heights(formatNumberNL(Math.round(lowM), 0), formatNumberNL(Math.round(highM), 0), steepNote);
  return { kind: 'profile', width: PROFILE_WIDTH, height: PROFILE_HEIGHT, segments, lowM, highM, steepM, line };
}

// The share of the loop with a known surface needed before there is a line.
const SURFACE_MIN_KNOWN = 0.8;

// The share that is unpaved, rounded to 5 percent. Undefined when the source says nothing about the surface
// (Valhalla, or too few parts).
export function unpavedShare(points: readonly RoutePoint[]): number | undefined {
  let paved = 0;
  let unpaved = 0;
  let all = 0;
  for (let i = 1; i < points.length; i++) {
    const d = metersBetween(points[i - 1], points[i]);
    all += d;
    const s = points[i].surface;
    if (s === 'paved') paved += d;
    else if (s === 'unpaved') unpaved += d;
  }
  const known = paved + unpaved;
  if (!(all > 0) || known / all < SURFACE_MIN_KNOWN) return undefined;
  return Math.round((unpaved / known) * 20) * 5;
}

export function surfaceLine(points: readonly RoutePoint[]): string | undefined {
  const un = unpavedShare(points);
  if (un === undefined) return undefined;
  if (un <= 0) return routeWayText.details.paved;
  if (un >= 100) return routeWayText.details.unpaved;
  return routeWayText.details.mixed(un, 100 - un);
}

const BAIL_FROM = 0.35;
const BAIL_TO = 0.65;
// A loop that mostly returns over the same path has no bail point: you are already walking back.
const BAIL_MAX_REPEATED = 0.5;
const BAIL_MIN_M = 150;

export interface BailPoint {
  point: RoutePoint;
  // Distance along the loop, and straight back to the start.
  atM: number;
  backM: number;
}

// The point between 35 and 65 percent of the loop that is closest to the start as the crow
// flies. Calculation only.
export function bailPoint(p: Pick<RouteProposal, 'points'> & { repeatedShare?: number }): BailPoint | undefined {
  const pts = p.points;
  if (pts.length < 4 || (p.repeatedShare ?? repeatedShare(pts)) > BAIL_MAX_REPEATED) return undefined;
  const cum = cumulative(pts as RoutePoint[]);
  const total = cum[cum.length - 1];
  if (!(total > 0)) return undefined;
  let best: BailPoint | undefined;
  for (let i = 0; i < pts.length; i++) {
    const share = cum[i] / total;
    if (share < BAIL_FROM || share > BAIL_TO) continue;
    const backM = metersBetween(pts[0], pts[i]);
    if (!best || backM < best.backM) best = { point: pts[i], atM: cum[i], backM };
  }
  return best && best.backM >= BAIL_MIN_M ? best : undefined;
}

// The distance is straight-line: the way back can be longer.
export function bailMark(b: BailPoint | undefined): string | undefined {
  return b ? km1(b.backM) : undefined;
}

export function bailLine(b: BailPoint | undefined): string | undefined {
  return b ? routeWayText.details.bail(km1(b.backM)) : undefined;
}
