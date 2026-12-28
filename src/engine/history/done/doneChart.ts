// The course of a run or hike over its distance, as fractions the screen can draw at any size.

import type { RunDetail, RunLine } from '../../../models/runDetail';
import { doneText as text } from '../../../text/doneScreen';
import { guideText } from '../../../text/guide';
import { isNum } from '../../../utils/guards';
import { formatNumberNL } from '../../../utils/number';
import { paceText } from '../completionSummary';
import type { DoneChart, Point } from './doneModel';

// Beats kept free under the lowest and above the highest value.
const HEART_ROOM = 4;
// The pace fills at least this much around its middle, so that an even run looks even.
const PACE_SPREAD = 0.2;
// The height fills its strip only from this much difference; a flat run stays low.
const MIN_HEIGHT_M = 25;
// The start and the end of the pace are the mean over this share of the run.
const EDGE_SHARE = 0.1;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const round = (v: number) => Math.round(v * 1000) / 1000;
const quantile = (xs: readonly number[], q: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(q * xs.length))];

// The middle of three, so that one odd point does not colour the line.
const calm = (xs: readonly (number | null)[], i: number): number | null => {
  const v = xs[i];
  const around = [xs[i - 1], v, xs[i + 1]].filter(isNum);
  return isNum(v) && around.length === 3 ? around.sort((a, b) => a - b)[1] : v;
};

export interface ChartInput {
  rd: Pick<RunDetail, 'line' | 'totalM'>;
  /** The target zone and its beats. Absent: the line has one colour. */
  zone?: { zone: number; bpm: [number, number] };
  /** In blocks above the zone is no warning: hard is what they are for. */
  warnAbove: boolean;
  /** Names the pace at both ends; not for blocks or a hike. */
  paceEnds: boolean;
  shade?: { fromM: number; toM: number };
}

function heartOf(line: RunLine, x: (i: number) => number, { zone, warnAbove }: Pick<ChartInput, 'zone' | 'warnAbove'>): Pick<DoneChart, 'hr' | 'band'> {
  const known = line.hr.filter(isNum);
  if (known.length < 2) return { hr: [] };
  const low = Math.min(...known, ...(zone ? [zone.bpm[0]] : [])) - HEART_ROOM;
  const high = Math.max(...known, ...(zone ? [zone.bpm[1]] : [])) + HEART_ROOM;
  const y = (v: number) => round((v - low) / (high - low));
  const toneOf = (v: number) => (!zone ? 'in' : v > zone.bpm[1] ? (warnAbove ? 'above' : 'in') : v < zone.bpm[0] ? 'below' : 'in');
  const hr: DoneChart['hr'] = [];
  let open = false;
  for (let i = 0; i < line.n; i++) {
    const v = line.hr[i];
    if (!isNum(v)) { open = false; continue; }
    const tone = toneOf(calm(line.hr, i) ?? v);
    const point: Point = [x(i), y(v)];
    const piece = hr.at(-1);
    if (open && piece?.tone === tone) piece.points.push(point);
    else {
      // The next colour begins where the last one ended, so the line has no hole.
      const joined = open && piece ? [piece.points[piece.points.length - 1], point] : [point];
      hr.push({ tone, points: joined });
    }
    open = true;
  }
  return { hr, ...(zone ? { band: { zone: zone.zone, from: y(zone.bpm[0]), to: y(zone.bpm[1]) } } : {}) };
}

function paceOf(line: RunLine, x: (i: number) => number, ends: boolean): Pick<DoneChart, 'pace' | 'paceStart' | 'paceEnd'> {
  // Drawn as speed: higher is faster, and standing still does not shoot off the chart.
  const speeds = line.paceSecKm.map((p) => (isNum(p) && p > 0 ? 1000 / p : null));
  const known = speeds.filter(isNum);
  if (known.length < 2) return { pace: [] };
  const middle = quantile(known, 0.5);
  const low = Math.min(quantile(known, 0.03), middle * (1 - PACE_SPREAD));
  const high = Math.max(quantile(known, 0.97), middle * (1 + PACE_SPREAD));
  const y = (v: number) => round(clamp((v - low) / (high - low)));
  const pace: Point[][] = [];
  speeds.forEach((v, i) => {
    if (!isNum(v)) return;
    if (i === 0 || !isNum(speeds[i - 1])) pace.push([]);
    pace[pace.length - 1].push([x(i), y(calm(speeds, i) ?? v)]);
  });
  if (!ends) return { pace };
  const n = Math.max(2, Math.round(speeds.length * EDGE_SHARE));
  const edge = (part: readonly (number | null)[]) => {
    const own = part.filter(isNum);
    if (own.length === 0) return undefined;
    // Every point covers the same distance, so the mean pace is the mean of the seconds per km.
    const sec = own.reduce((sum, v) => sum + 1000 / v, 0) / own.length;
    return { sec, at: y(1000 / sec) };
  };
  const start = edge(speeds.slice(0, n));
  const end = edge(speeds.slice(-n));
  return {
    pace,
    ...(start ? { paceStart: { text: text.chart.paceStart(paceText(start.sec)), at: start.at } } : {}),
    ...(end ? { paceEnd: { text: paceText(end.sec), at: end.at } } : {}),
  };
}

function heightOf(line: RunLine, x: (i: number) => number): Point[] {
  const known = line.altitudeM.filter(isNum);
  if (known.length < 2) return [];
  const low = Math.min(...known);
  const room = Math.max(MIN_HEIGHT_M, Math.max(...known) - low);
  return line.altitudeM.flatMap((v, i) => (isNum(v) ? [[x(i), round((v - low) / room)] as Point] : []));
}

/** Undefined when the line has nothing to draw. */
export function doneChart(input: ChartInput): DoneChart | undefined {
  const { line } = input.rd;
  const total = line.distM[line.n - 1];
  if (!(total > 0)) return undefined;
  const x = (i: number) => round(line.distM[i] / total);
  const heart = heartOf(line, x, input);
  const pace = paceOf(line, x, input.paceEnds);
  const height = heightOf(line, x);
  if (heart.hr.length === 0 && pace.pace.length === 0) return undefined;
  const km = formatNumberNL(total / 1000, 1);
  const names = [heart.hr.length > 0 && text.chart.heart, pace.pace.length > 0 && text.chart.pace, height.length > 0 && text.chart.height].filter((s): s is string => !!s);
  return {
    ...heart,
    ...pace,
    height,
    axis: [guideText.start, guideText.km(formatNumberNL(total / 2000, 1)), guideText.km(km)],
    ...(input.shade ? { shade: { from: round(clamp(input.shade.fromM / total)), to: round(clamp(input.shade.toM / total)) } } : {}),
    label: text.chart.label(km, names.join(', ')),
  };
}
