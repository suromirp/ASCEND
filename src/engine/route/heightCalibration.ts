// Calibrates climb against what you ran: on import the height map is laid along the track and
// counted with the same counter as a loop, giving pairs of watch and map. These set the margin
// behind a loop's climb. The loop's number itself does not change, and no goal or plan is
// adjusted.

import type { StreamSet } from '../../models/activityDetail';
import type { HeightCheck } from '../../models/heightCheck';
import type { LineHeight, LineHeightKind, RoutePoint } from '../../models/route';
import type { SessionLog } from '../../models/training';
import { climbAndDescent, lineThresholdM, NEARLY_FLAT_M } from './elevation';
import { alignedPoints } from '../running/detail/track';
import { testTotals } from '../running/bestEffort';
import { median } from '../../utils/stats';
import { isNum } from '../../utils/guards';

// A point every this many metres along the track, fine enough for tiles of 6 m per pixel.
const TRACK_STEP_M = 25;
// Shorter is no calibration point; longer exceeds the tiles (at most 16 per line).
const MIN_TRACK_M = 1_000;
const MAX_TRACK_POINTS = 2_400;
// Own deviation counts from this many pairs; below it the fixed margin applies.
export const CALIBRATION_PAIRS = 5;
// How many recent pairs count.
const PAIRS_KEPT = 20;
// A run that climbs less according to the map says nothing in percent (flat land: noise and
// threshold).
const MIN_PAIR_MODEL_M = NEARLY_FLAT_M;
// Never a narrower margin than the watch itself is good for, never a wider one.
const MIN_MARGIN_SHARE = 0.05;
const MAX_MARGIN_SHARE = 0.3;

// Fixed margin per height kind: lidar the larger of 10 m and 10 percent, a 30 m model the larger
// of 20 m and 20 percent. A loop with the router's height counts as a 30 m model.
const START_MARGIN: Record<LineHeightKind, { share: number; floorM: number }> = {
  lidar: { share: 0.1, floorM: 10 },
  model30: { share: 0.2, floorM: 20 },
};

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

// Points along the track every TRACK_STEP_M metres with their distance from the start. Undefined
// without positions, too short or too long. The track is read here and not stored.
export function trackForHeights(set: StreamSet, stepM = TRACK_STEP_M): { points: RoutePoint[]; distM: number[] } | undefined {
  const pos = set.position;
  if (!pos) return undefined;
  const p = alignedPoints(set).filter((q) => isNum(pos.lat[q.i]) && isNum(pos.lon[q.i]));
  if (p.length < 3) return undefined;
  const total = p[p.length - 1].d - p[0].d;
  if (!(total >= MIN_TRACK_M) || total / stepM > MAX_TRACK_POINTS) return undefined;
  const points: RoutePoint[] = [];
  const distM: number[] = [];
  let k = 0;
  for (let d = p[0].d; d <= p[p.length - 1].d + 1e-6; d += stepM) {
    while (k < p.length - 2 && p[k + 1].d < d) k++;
    const a = p[k];
    const b = p[k + 1];
    const span = b.d - a.d;
    const f = span > 0 ? Math.min(1, Math.max(0, (d - a.d) / span)) : 0;
    const lat = (pos.lat[a.i] as number) + ((pos.lat[b.i] as number) - (pos.lat[a.i] as number)) * f;
    const lon = (pos.lon[a.i] as number) + ((pos.lon[b.i] as number) - (pos.lon[a.i] as number)) * f;
    points.push({ lat, lon });
    distM.push(d - p[0].d);
  }
  return points.length >= 3 ? { points, distM } : undefined;
}

export interface HeightCheckInput {
  // The points with map height, at the same distances as `distM`.
  points: readonly RoutePoint[];
  distM: readonly number[];
  height: LineHeight;
  watchGainM: number;
  wholeKm: number;
  wholeMinutes: number;
  builtAt: string;
  // Distances of the run line (`runDetail.line.distM`), for the map line in the profile.
  lineDistM?: readonly number[];
}

// Map height at a distance, on a straight line between the two surrounding points.
function eleAt(points: readonly RoutePoint[], distM: readonly number[], m: number): number | undefined {
  if (points.length === 0) return undefined;
  let lo = 0;
  let hi = distM.length - 1;
  if (m <= distM[0]) return points[0].ele;
  if (m >= distM[hi]) return points[hi].ele;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (distM[mid] <= m) lo = mid;
    else hi = mid;
  }
  const a = points[lo].ele;
  const b = points[hi].ele;
  if (!isNum(a) || !isNum(b)) return isNum(a) ? a : isNum(b) ? b : undefined;
  const span = distM[hi] - distM[lo];
  return span > 0 ? a + ((b - a) * (m - distM[lo])) / span : a;
}

// The pair for one run. Undefined when the map gave no usable height or the watch had no number.
export function heightCheckFrom(input: HeightCheckInput): HeightCheck | undefined {
  const ele = input.points.map((p) => p.ele);
  if (ele.filter(isNum).length < ele.length * 0.9 || !isNum(input.watchGainM) || input.watchGainM < 0) return undefined;
  const modelGainM = Math.round(climbAndDescent(ele, lineThresholdM(ele, input.height.kind)).ascentM);
  const check: HeightCheck = {
    version: 1,
    source: input.height.source,
    kind: input.height.kind,
    ...(input.height.checked ? { checked: input.height.checked } : {}),
    wholeKm: input.wholeKm,
    wholeMinutes: input.wholeMinutes,
    builtAt: input.builtAt,
    watchGainM: Math.round(input.watchGainM),
    modelGainM,
  };
  if (input.lineDistM && input.lineDistM.length >= 2) {
    check.line = input.lineDistM.map((m) => {
      const v = eleAt(input.points, input.distM, m);
      return isNum(v) ? round(v, 1) : null;
    });
  }
  return check;
}

// Made for other totals (a correction at the source), so it no longer applies.
export function isStaleHeightCheck(c: Pick<HeightCheck, 'wholeKm' | 'wholeMinutes'>, km: number, minutes: number): boolean {
  return Math.abs(c.wholeKm - km) > 0.05 || Math.abs(c.wholeMinutes - minutes) > 0.5;
}

// Reads a stored pair from storage or a backup. A damaged pair is undefined and drops whole.
export function readHeightCheck(raw: unknown): HeightCheck | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const r = raw as Record<string, unknown>;
  if (r.version !== 1 || r.source !== 'mapterhorn' || (r.kind !== 'lidar' && r.kind !== 'model30')) return undefined;
  if (!isNum(r.wholeKm) || !isNum(r.wholeMinutes) || typeof r.builtAt !== 'string' || r.builtAt.length > 40) return undefined;
  if (!isNum(r.watchGainM) || !isNum(r.modelGainM) || r.watchGainM < 0 || r.modelGainM < 0 || r.watchGainM > 20_000 || r.modelGainM > 20_000) return undefined;
  const out: HeightCheck = { version: 1, source: 'mapterhorn', kind: r.kind, wholeKm: r.wholeKm, wholeMinutes: r.wholeMinutes, builtAt: r.builtAt, watchGainM: r.watchGainM, modelGainM: r.modelGainM };
  if (r.checked === 'pdok') out.checked = 'pdok';
  if (r.line !== undefined) {
    // 400 is well above the points of a run line (LINE_POINTS); if that grows, so must this.
    if (!Array.isArray(r.line) || r.line.length < 2 || r.line.length > 400 || !r.line.every((v) => v === null || isNum(v))) return undefined;
    out.line = r.line as (number | null)[];
  }
  return out;
}

export interface HeightPair {
  kind: LineHeightKind;
  // Watch divided by map.
  ratio: number;
  date: string;
}

// Usable pairs, newest first: not trimmed, for the current totals and with enough climb on the
// map.
export function heightPairs(logs: readonly Pick<SessionLog, 'heightCheck' | 'trim' | 'completedDate' | 'durationMinutes' | 'cardioData' | 'outdoorData'>[]): HeightPair[] {
  const out: HeightPair[] = [];
  for (const log of logs) {
    const c = log.heightCheck;
    if (!c || log.trim) continue;
    const { km, minutes } = testTotals(log);
    if (isStaleHeightCheck(c, km, minutes)) continue;
    if (c.modelGainM < MIN_PAIR_MODEL_M) continue;
    out.push({ kind: c.kind, ratio: c.watchGainM / c.modelGainM, date: log.completedDate });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date)).slice(0, PAIRS_KEPT);
}

export interface AscentMargin {
  // Plus or minus this many metres, rounded to 5.
  marginM: number;
  // How many pairs exist for this height kind (the route sheet dots show at most
  // CALIBRATION_PAIRS).
  pairs: number;
}

const round5 = (v: number) => Math.round(v / 5) * 5;

// How far your watch deviates by your own pairs: the bias (median of watch over map, minus 1)
// plus the spread (median distance to that median). Clamped.
export function learnedShare(ratios: readonly number[]): number | undefined {
  if (ratios.length < CALIBRATION_PAIRS) return undefined;
  const mid = median([...ratios]);
  if (!isNum(mid)) return undefined;
  const spread = median(ratios.map((r) => Math.abs(r - mid)));
  return Math.min(MAX_MARGIN_SHARE, Math.max(MIN_MARGIN_SHARE, Math.abs(mid - 1) + spread));
}

// The margin on a loop's climb. `kind` is the height kind (without it the router, a 30 m model,
// and no own calibration because pairs were made with tiles). No margin when nearly flat. Own
// deviation blends in from five pairs, fully at ten.
export function ascentMargin(ascentM: number, kind: LineHeightKind | undefined, pairs: readonly HeightPair[]): AscentMargin | undefined {
  if (!isNum(ascentM) || ascentM < NEARLY_FLAT_M) return undefined;
  const start = START_MARGIN[kind ?? 'model30'];
  const mine = kind ? pairs.filter((p) => p.kind === kind) : [];
  const learned = learnedShare(mine.map((p) => p.ratio));
  const weight = learned === undefined ? 0 : Math.min(1, (mine.length - CALIBRATION_PAIRS + 1) / (CALIBRATION_PAIRS + 1));
  const share = learned === undefined ? start.share : (1 - weight) * start.share + weight * learned;
  const marginM = Math.max(start.floorM, round5(Math.max(MIN_MARGIN_SHARE, share) * ascentM));
  return { marginM, pairs: mine.length };
}

// Map height at the points of the shown line, shifted to start where the watch does, so you see
// where the map climbs more or less. Undefined when off, without a pair, a pair for other totals
// or too few points. `stored` are the distances the pair was made on.
export function profileMapLine(
  log: Pick<SessionLog, 'heightCheck' | 'cardioData' | 'outdoorData' | 'durationMinutes' | 'trim'>,
  stored: readonly number[] | undefined,
  shown: { distM: readonly number[]; altitudeM: readonly (number | null)[] },
  mode: 'on' | 'noMargin' | 'off',
): (number | null)[] | undefined {
  if (log.trim) return undefined;
  const c = log.heightCheck;
  if (mode === 'off' || !c?.line || !stored || stored.length !== c.line.length) return undefined;
  const { km, minutes } = testTotals(log);
  if (isStaleHeightCheck(c, km, minutes)) return undefined;
  const pts: RoutePoint[] = c.line.map((ele) => ({ lat: 0, lon: 0, ...(isNum(ele) ? { ele } : {}) }));
  const raw = shown.distM.map((m) => eleAt(pts, stored, m));
  const first = raw.findIndex((v, i) => isNum(v) && isNum(shown.altitudeM[i]));
  if (first < 0 || raw.filter(isNum).length < raw.length * 0.8) return undefined;
  const shift = (shown.altitudeM[first] as number) - (raw[first] as number);
  return raw.map((v) => (isNum(v) ? round(v + shift, 1) : null));
}
