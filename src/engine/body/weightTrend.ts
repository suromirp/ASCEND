// The trend is a weighted average of the weighings of the last 14 days, because one weighing moves a kilo with water,
// salt and food. A weighing of a week old counts half as much as the newest, and an outlier (more than 3% from the
// median) does not count. A trend weight from MacroFactor is already a trend and is not averaged again. The input is
// what weightsInUse returns: one weight per day, with the switches applied.

import type { WeightEntry } from '../../models/metrics';
import { addDays, daysBetween } from '../../utils/dates';
import { latestWeight, weightsInUse } from './bodyWeight';

const TREND_WINDOW_DAYS = 14;
const TREND_HALF_LIFE_DAYS = 7;
export const TREND_MIN_WEIGHINGS = 3;
const OUTLIER_SHARE = 0.03;

export interface WeightTrend {
  // One decimal.
  kg: number;
  // The number of weighings that count, and how many were left out as outliers.
  readings: number;
  outliers: number;
  // The oldest weighing that counts, and the newest day in the window.
  from: string;
  asOf: string;
  // The newest weighing itself, also when it is an outlier.
  latestKg: number;
}

const weighed = (e: WeightEntry): number | undefined => {
  const v = e.basis === 'trend' ? e.scaleKg : e.kg;
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined;
};

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * One per day, the number on the scale. A day with a trend weight from MacroFactor counts with the weighing of that
 * day (`scaleKg`), or not at all.
 */
export interface Weighing {
  date: string;
  kg: number;
}

export function realWeighings(entries: WeightEntry[] | undefined): Weighing[] {
  return (entries ?? [])
    .flatMap((e) => {
      const kg = weighed(e);
      return kg === undefined ? [] : [{ date: e.date, kg }];
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

// The weighted average over the 14 days up to and including `asOf`. No result when fewer than `min` are left.
function averageUpTo(real: Weighing[], asOf: string, min: number): { kg: number; raw: number; readings: number; outliers: number; from: string } | undefined {
  const anchor = addDays(asOf, -TREND_WINDOW_DAYS);
  const window = real.filter((r) => r.date > anchor && r.date <= asOf);
  if (window.length < min) return undefined;
  let kept = window;
  if (window.length >= TREND_MIN_WEIGHINGS) {
    const mid = median(window.map((r) => r.kg));
    kept = window.filter((r) => Math.abs(r.kg - mid) <= mid * OUTLIER_SHARE);
    // Too few left after the outliers: the trend then has no result, and the line keeps them all.
    if (kept.length < TREND_MIN_WEIGHINGS) {
      if (min >= TREND_MIN_WEIGHINGS) return undefined;
      kept = window;
    }
  }
  let sum = 0;
  let weights = 0;
  for (const r of kept) {
    const w = 0.5 ** (daysBetween(r.date, asOf) / TREND_HALF_LIFE_DAYS);
    sum += w * r.kg;
    weights += w;
  }
  return { kg: Math.round((sum / weights) * 10) / 10, raw: sum / weights, readings: kept.length, outliers: window.length - kept.length, from: kept[0].date };
}

export function weightTrend(entries: WeightEntry[] | undefined): WeightTrend | undefined {
  const latest = latestWeight(entries);
  if (!latest || latest.basis === 'trend') return undefined;
  const avg = averageUpTo(realWeighings(entries), latest.date, TREND_MIN_WEIGHINGS);
  return avg ? { kg: avg.kg, readings: avg.readings, outliers: avg.outliers, from: avg.from, asOf: latest.date, latestKg: latest.kg } : undefined;
}

/**
 * The weight line on one day, for the card on Je stand and the overview Gewicht. It also takes one or two weighings,
 * so that the line does not jump on the day the third comes in. With Gewichtstrend off it is the last weighing in the
 * window. A trend weight from MacroFactor only stands on the line when the window has no real weighing (`own:
 * false`).
 */
export function weightLineAt(entries: WeightEntry[] | undefined, day: string, trendOn: boolean | undefined): { kg: number; own: boolean } | undefined {
  const real = realWeighings(entries);
  if (trendOn === false) {
    const anchor = addDays(day, -TREND_WINDOW_DAYS);
    const last = real.filter((r) => r.date > anchor && r.date <= day).pop();
    if (last) return { kg: last.kg, own: true };
  } else {
    const avg = averageUpTo(real, day, 1);
    // Two decimals: with one the line becomes a staircase.
    if (avg) return { kg: Math.round(avg.raw * 100) / 100, own: true };
  }
  const anchor = addDays(day, -TREND_WINDOW_DAYS);
  const source = latestWeight((entries ?? []).filter((e) => e.basis === 'trend' && e.date > anchor && e.date <= day));
  return source ? { kg: source.kg, own: false } : undefined;
}

/**
 * The large number on the sheet Lichaamsgewicht: the trend, or the newest weighing with the setting off (absent means
 * on) or too few weighings.
 */
export function weightShown(entries: WeightEntry[] | undefined, trendOn: boolean | undefined): { kg: number; latest: WeightEntry; trend?: WeightTrend } | undefined {
  const latest = latestWeight(entries);
  if (!latest) return undefined;
  const trend = trendOn === false ? undefined : weightTrend(entries);
  return trend ? { kg: trend.kg, latest, trend } : { kg: latest.kg, latest };
}

/**
 * The weight ASCEND calculates with: Forge, the pack as a share of body weight and the leg index. "Gewicht bij eigen
 * gewicht" is Trend when absent; with too few weighings it is the last weighing.
 */
export interface LoadWeightSettings {
  weightEntries?: WeightEntry[];
  weightFromMacroFactor?: boolean;
  weightFromHealthConnect?: boolean;
  weightForLoad?: 'trend' | 'latest';
}

export interface LoadWeight {
  kg: number;
  isTrend: boolean;
  // The last weighing itself, also when the trend counts.
  latest: WeightEntry;
}

export function loadWeight(s: LoadWeightSettings): LoadWeight | undefined {
  const used = weightsInUse(s.weightEntries, s.weightFromMacroFactor, s.weightFromHealthConnect);
  const latest = latestWeight(used);
  if (!latest) return undefined;
  const trend = s.weightForLoad === 'latest' ? undefined : weightTrend(used);
  return trend ? { kg: trend.kg, isTrend: true, latest } : { kg: latest.kg, isTrend: false, latest };
}

export function loadBodyKg(s: LoadWeightSettings): number | undefined {
  return loadWeight(s)?.kg;
}
