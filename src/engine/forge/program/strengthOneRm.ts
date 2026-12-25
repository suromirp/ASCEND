// The estimated 1RM per training, for the chart on Forge. It is the smoothed estimate that sessionAnalysis.ts already
// makes and that the proposals count with, so the numbers on Forge agree everywhere.

import { addDays } from '../../../utils/dates';
import type { SessionPoint } from './strengthModel/sessionAnalysis';

export interface OneRmPoint {
  date: string;
  kg: number;
}

const ONE_RM_WINDOW_DAYS = 28;

/** One point per training that has an estimate, oldest first. */
export function oneRmSeries(points: SessionPoint[]): OneRmPoint[] {
  const out: OneRmPoint[] = [];
  for (const p of points) if (p.smoothed !== undefined) out.push({ date: p.date, kg: p.smoothed });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * The change over the last four weeks: the last point against the last point that is at least four weeks older.
 * Without such a point there is nothing to compare.
 */
export function oneRmChange(series: OneRmPoint[]): { deltaKg: number; fromDate: string } | undefined {
  if (series.length < 3) return undefined;
  const last = series[series.length - 1];
  const limit = addDays(last.date, -ONE_RM_WINDOW_DAYS);
  let base: OneRmPoint | undefined;
  for (const p of series) if (p.date <= limit) base = p;
  if (!base) return undefined;
  return { deltaKg: Math.round((last.kg - base.kg) * 10) / 10, fromDate: base.date };
}
