// The overview Gewicht behind the card on Je stand. The line is the trend over real weighings, the dots are the
// weighings themselves. A trend weight from MacroFactor is no weighing, so it gets no dot; the weighing of that day
// (`scaleKg`) does. Nothing is stored here and the planning reads nothing from it.

import type { WeightEntry } from '../../models/metrics';
import { addDays, daysBetween } from '../../utils/dates';
import { formatNumberNL } from '../../utils/number';
import { weightSourceLabel } from './weightCard';
import { realWeighings, weightLineAt } from './weightTrend';

export type WeightRange = '4w' | '3m' | '1y';

export const WEIGHT_RANGE_ADVICE: WeightRange = '4w';

const RANGES: Record<WeightRange, { days: number; words: string }> = {
  '4w': { days: 28, words: '4 weken' },
  '3m': { days: 91, words: '3 maanden' },
  '1y': { days: 365, words: 'een jaar' },
};

export const isWeightRange = (v: unknown): v is WeightRange => v === '4w' || v === '3m' || v === '1y';

interface WeightChartPoint {
  date: string;
  kg: number;
  // Place on the time axis, 0 (start of the period) to 1 (today).
  x: number;
}

interface WeightChange {
  // The end of the line minus its start in the period, to one decimal.
  kg: number;
  // The number of days that difference is about.
  days: number;
  // Only when the line covers at least two weeks.
  perWeekKg?: number;
}

export interface WeighingRow {
  date: string;
  kg: number;
  source: string;
  // A trend weight from the source, not a weighing.
  isSourceTrend: boolean;
}

export interface WeightOverview {
  range: WeightRange;
  from: string;
  to: string;
  dots: WeightChartPoint[];
  line: WeightChartPoint[];
  // The axis: wide around all points, on whole or half kilos.
  minKg: number;
  maxKg: number;
  ticks: number[];
  change?: WeightChange;
  // Newest first.
  rows: WeighingRow[];
}

const round1 = (v: number) => Math.round(v * 10) / 10;

function axis(values: number[]): { minKg: number; maxKg: number; ticks: number[] } {
  if (values.length === 0) return { minKg: 0, maxKg: 1, ticks: [] };
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  // A step that gives a handful of ticks.
  const step = [0.5, 1, 2, 5, 10, 20].find((s) => (hi - lo) / s <= 3) ?? 50;
  let minKg = Math.floor(lo / step) * step;
  let maxKg = Math.ceil(hi / step) * step;
  if (minKg === maxKg) {
    minKg -= step;
    maxKg += step;
  }
  const ticks: number[] = [];
  for (let t = minKg; t <= maxKg + 1e-9; t += step) ticks.push(round1(t));
  return { minKg, maxKg, ticks };
}

// A day with a trend weight shows the weighing when there is one.
const rowOf = (e: WeightEntry): WeighingRow =>
  e.basis === 'trend' && !(typeof e.scaleKg === 'number' && e.scaleKg > 0)
    ? { date: e.date, kg: e.kg, source: e.source, isSourceTrend: true }
    : { date: e.date, kg: e.basis === 'trend' ? (e.scaleKg as number) : e.kg, source: e.source, isSourceTrend: false };

/** `entries` is what bodyWeight.ts#weightsInUse returns. */
export function weightOverview(entries: WeightEntry[] | undefined, range: WeightRange, trendOn: boolean | undefined, today: string): WeightOverview {
  const days = RANGES[range].days;
  const from = addDays(today, -days);
  const inRange = (entries ?? []).filter((e) => e.date > from && e.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  const xOf = (date: string) => 1 - daysBetween(date, today) / days;
  const dots = realWeighings(inRange).map((r) => ({ ...r, x: xOf(r.date) }));
  // A point on every day with a weighing or a trend weight. The line also reads the two weeks before the period, so
  // that it does not start on a single weighing.
  const line: WeightChartPoint[] = [];
  for (const e of inRange) {
    const at = weightLineAt(entries, e.date, trendOn);
    if (at) line.push({ date: e.date, kg: at.kg, x: xOf(e.date) });
  }
  let change: WeightChange | undefined;
  if (line.length >= 2) {
    const first = line[0];
    const last = line[line.length - 1];
    const span = daysBetween(first.date, last.date);
    if (span >= 7) {
      const kg = round1(last.kg - first.kg);
      change = { kg, days: span, ...(span >= 14 ? { perWeekKg: round1((last.kg - first.kg) / (span / 7)) } : {}) };
    }
  }
  return {
    range,
    from: addDays(from, 1),
    to: today,
    dots,
    line,
    ...axis([...dots, ...line].map((p) => p.kg)),
    change,
    rows: inRange.map(rowOf).reverse(),
  };
}

/** With a real minus sign (U+2212), not a hyphen. */
export function signedKg(kg: number): string {
  const r = round1(kg);
  return `${r < 0 ? '−' : r > 0 ? '+' : ''}${formatNumberNL(Math.abs(r), 1)} kg`;
}

// The chosen period when the line nearly fills it, otherwise what there is.
function spanWords(change: WeightChange, range: WeightRange): string {
  if (change.days >= RANGES[range].days * 0.85) return RANGES[range].words;
  if (change.days < 14) return `${change.days} dagen`;
  return `${Math.round(change.days / 7)} weken`;
}

/** The two lines below the chart: the change per week, and the total over the period. */
export function weightChangeLines(o: WeightOverview): { perWeek?: string; total: string } | undefined {
  if (!o.change) return undefined;
  return {
    ...(o.change.perWeekKg !== undefined ? { perWeek: `${signedKg(o.change.perWeekKg)} per week` } : {}),
    total: `${signedKg(o.change.kg)} in ${spanWords(o.change, o.range)}`,
  };
}

export function weighingRowSource(row: WeighingRow): string {
  return `${weightSourceLabel(row.source)}${row.isSourceTrend ? ', trendgewicht' : ''}`;
}

/** The sentence for who cannot see the chart. */
export function weightChartSummary(o: WeightOverview): string {
  const period = `de laatste ${RANGES[o.range].words === 'een jaar' ? '12 maanden' : RANGES[o.range].words}`;
  if (o.line.length === 0) return `Je gewicht, ${period}: nog geen wegingen.`;
  const lines = weightChangeLines(o);
  const count = o.dots.length === 1 ? 'één weging' : `${o.dots.length} wegingen`;
  return `Je gewicht, ${period}: ${count}${lines ? `, ${lines.total}` : ''}.`;
}
