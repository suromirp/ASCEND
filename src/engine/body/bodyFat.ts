// A scale measures fat with a weak current: one reading swings with fluid, food and time of day and can be a few
// percentage points off. So the average of the last 7 readings is compared with about 4 weeks earlier, never one day.
// Lean mass uses the weight of the same weighing (`scaleKg`), because the percentage comes from it.

import type { WeightEntry } from '../../models/metrics';
import { addDays } from '../../utils/dates';

const MIN_FAT_PCT = 3;
const MAX_FAT_PCT = 60;

const WINDOW_DAYS = 28;
const PER_AVERAGE = 7;
// Readings from 3 to 8 weeks before the newest, because a scale is not used every day.
const EARLIER_FROM_DAYS = 21;
const EARLIER_TO_DAYS = 56;
const MIN_PREVIOUS = 2;

export function isPlausibleFatPct(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= MIN_FAT_PCT && value <= MAX_FAT_PCT;
}

export function hasBodyFat(entries: WeightEntry[] | undefined): boolean {
  return (entries ?? []).some((e) => isPlausibleFatPct(e.fatPct));
}

export interface BodyFatTrend {
  // The date of the newest reading.
  asOf: string;
  // Number of readings in the current average.
  readings: number;
  pct: number;
  previousPct?: number;
  deltaPct?: number;
  leanKg?: number;
  previousLeanKg?: number;
  leanDeltaKg?: number;
}

interface Reading {
  date: string;
  pct: number;
  leanKg?: number;
}

function mean(values: number[]): number | undefined {
  return values.length === 0 ? undefined : values.reduce((a, b) => a + b, 0) / values.length;
}

function average(readings: Reading[]): { pct: number; leanKg?: number } {
  const lean = readings.flatMap((r) => (r.leanKg === undefined ? [] : [r.leanKg]));
  return { pct: mean(readings.map((r) => r.pct)) as number, leanKg: mean(lean) };
}

export function bodyFatTrend(entries: WeightEntry[] | undefined): BodyFatTrend | undefined {
  const all: Reading[] = (entries ?? [])
    .filter((e) => isPlausibleFatPct(e.fatPct))
    .map((e) => {
      const weighed = e.scaleKg ?? e.kg;
      return { date: e.date, pct: e.fatPct as number, leanKg: weighed > 0 ? weighed * (1 - (e.fatPct as number) / 100) : undefined };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  if (all.length === 0) return undefined;
  const asOf = all[all.length - 1].date;

  const anchor = addDays(asOf, -WINDOW_DAYS);
  const current = all.filter((r) => r.date > anchor).slice(-PER_AVERAGE);
  const now = average(current);

  // Never a reading that is also in the average of now.
  const firstNow = current[0]?.date ?? asOf;
  const earlier = all
    .filter((r) => r.date <= addDays(asOf, -EARLIER_FROM_DAYS) && r.date > addDays(asOf, -EARLIER_TO_DAYS) && r.date < firstNow)
    .slice(-PER_AVERAGE);
  const trend: BodyFatTrend = { asOf, readings: current.length, pct: now.pct };
  if (now.leanKg !== undefined) trend.leanKg = now.leanKg;
  if (earlier.length >= MIN_PREVIOUS) {
    const before = average(earlier);
    trend.previousPct = before.pct;
    trend.deltaPct = now.pct - before.pct;
    if (now.leanKg !== undefined && before.leanKg !== undefined) {
      trend.previousLeanKg = before.leanKg;
      trend.leanDeltaKg = now.leanKg - before.leanKg;
    }
  }
  return trend;
}

// Always one decimal with a comma: "18,0".
function one(value: number): string {
  return (Math.round(value * 10) / 10).toFixed(1).replace('.', ',');
}

function difference(delta: number, unit: string): string {
  const rounded = Math.round(Math.abs(delta) * 10) / 10;
  if (rounded === 0) return 'ongeveer gelijk aan een maand eerder';
  return `${one(rounded)}${unit} ${delta < 0 ? 'lager' : 'hoger'} dan een maand eerder`;
}

/** Lean mass only with a comparison: without one it says little. */
export function bodyFatLines(t: BodyFatTrend): { fat: string; lean?: string } {
  const fat = `Vet ${one(t.pct)}%, ${t.deltaPct === undefined ? 'nog geen vergelijking met een maand eerder' : difference(t.deltaPct, '')}`;
  const lean = t.leanKg !== undefined && t.leanDeltaKg !== undefined ? `Vetvrije massa ${one(t.leanKg)} kg, ${difference(t.leanDeltaKg, ' kg')}` : undefined;
  return { fat, lean };
}
