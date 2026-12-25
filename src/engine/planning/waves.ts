// A wave follows from the start date of the direction and is never stored per week.

import { DIRECTIONS, type DirectionId, type WaveShape } from '../../data/directions';
import { addDays, daysBetween, mondayOfWeek } from '../../utils/dates';
import type { AppSettings } from '../../storage/core/database';

export interface WaveWeek {
  // From 1 to the length of the wave.
  week: number;
  length: number;
  // From 1.
  wave: number;
  // A Monday.
  startsOn: string;
  light: boolean;
}

/** Undefined without a start date, before the start, or for a wave shorter than two weeks. */
export function waveWeek(start: string | undefined, date: string, length: number): WaveWeek | undefined {
  if (!start || length < 2) return undefined;
  const first = mondayOfWeek(start);
  const since = Math.floor(daysBetween(first, mondayOfWeek(date)) / 7);
  if (since < 0) return undefined;
  const week = (since % length) + 1;
  const wave = Math.floor(since / length) + 1;
  return { week, length, wave, startsOn: addDays(first, (wave - 1) * length * 7), light: week === length };
}

// Read defensively: what is missing or invalid becomes the advice.
export const WAVE_LENGTHS = [3, 4, 6] as const;
export const ADVICE_WAVE_LENGTH = 4;
export interface WaveSettings {
  length: number;
  lightWeek: boolean;
  // How many weeks must be reached for a step up.
  review: boolean;
  weeksForStep: number;
}
export function resolveWaveSettings(raw: unknown): WaveSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const length = WAVE_LENGTHS.find((n) => n === r.length) ?? ADVICE_WAVE_LENGTH;
  const step = typeof r.weeksForStep === 'number' && Number.isInteger(r.weeksForStep) && r.weeksForStep >= 1 && r.weeksForStep <= 6 ? r.weeksForStep : DEFAULT_WEEKS_FOR_STEP;
  return { length, lightWeek: r.lightWeek !== false, review: r.review !== false, weeksForStep: Math.min(step, length) };
}

/** Null when the direction has no wave. */
export function waveShapeFor(id: DirectionId, raw: unknown): WaveShape | null {
  const shape = DIRECTIONS[id].wave.value;
  if (!shape) return null;
  const w = resolveWaveSettings(raw);
  return { ...shape, weeks: w.length, lightCut: w.lightWeek ? shape.lightCut : 0 };
}

const ceil5 = (n: number) => Math.ceil(n / 5) * 5;
const round5 = (n: number) => Math.round(n / 5) * 5;

/**
 * `base` holds the minutes of week 1. The build weeks grow by `step`, and the light week is the last build week
 * minus `lightCut`, rounded to 5.
 */
export function waveMinutes(base: number, shape: WaveShape, week: number): number {
  const build = shape.weeks - 1;
  if (week >= shape.weeks) return round5(base * (1 + shape.step) ** (build - 1) * (1 - shape.lightCut));
  return round5(base * (1 + shape.step) ** (Math.max(1, week) - 1));
}

export type WaveVerdict = 'goed' | 'rustig' | 'zwaar';

export interface WaveReview {
  verdict: WaveVerdict;
  weeks: number;
  weeksHit: number;
  averageMinutes: number;
  stepUp: boolean;
}

// The share of the budget from which a week counts as reached.
const HIT_RATIO = 0.9;
// An average above this share is heavy: more than was proposed.
const HEAVY_RATIO = 1.15;
export const DEFAULT_WEEKS_FOR_STEP = 3;

/** Both lists are per week of the wave, in the same order. */
export function waveReview(weekMinutes: readonly number[], budgets: readonly number[], weeksForStep = DEFAULT_WEEKS_FOR_STEP): WaveReview {
  const weeks = Math.min(weekMinutes.length, budgets.length);
  let hit = 0;
  let done = 0;
  let planned = 0;
  for (let i = 0; i < weeks; i++) {
    if (budgets[i] > 0 && weekMinutes[i] >= budgets[i] * HIT_RATIO) hit++;
    done += weekMinutes[i];
    planned += budgets[i];
  }
  const stepUp = hit >= weeksForStep;
  const verdict: WaveVerdict = planned > 0 && done > planned * HEAVY_RATIO ? 'zwaar' : stepUp ? 'goed' : 'rustig';
  return { verdict, weeks, weeksHit: hit, averageMinutes: weeks > 0 ? Math.round(done / weeks) : 0, stepUp };
}

/** A step up after a good wave, otherwise the same level. */
export function nextWaveLevel(base: number, review: WaveReview, shape: WaveShape, ceiling: number): number {
  if (!review.stepUp) return Math.min(base, ceiling);
  return Math.min(ceil5(base * (1 + Math.max(shape.step, 0.05))), ceiling);
}

/** What equals the advice is left out, so a later change of the advice still reaches you. */
export function wavesPatch(next: WaveSettings): AppSettings['waves'] {
  const kept: NonNullable<AppSettings['waves']> = {
    ...(next.length !== ADVICE_WAVE_LENGTH ? { length: next.length as 3 | 6 } : {}),
    ...(next.lightWeek ? {} : { lightWeek: false as const }),
    ...(next.review ? {} : { review: false as const }),
    ...(next.weeksForStep !== DEFAULT_WEEKS_FOR_STEP ? { weeksForStep: next.weeksForStep } : {}),
  };
  return Object.keys(kept).length > 0 ? kept : undefined;
}

