// A first maximum heart rate out of your year of birth, for somebody without a number. It is an estimate for the average
// person, so it is worked out each time and never stored as your number: it only explains your zones in the sheets, and it
// judges no run, counts towards no week and goes to no watch. Any number of your own, of your runs or of your watch replaces it.

import { heartRateProblem } from '../forge/session/inputLimits';
import { heartIsAuto, type HeartModeSettings } from './heartMode';
import type { HeartRateSettings } from './heartRateZones';

// Tanaka, Monahan and Seals 2001 (351 studies): 208 - 0.7 x age. One person differs 10 beats or more from it.
const BASE = 208;
const PER_YEAR = 0.7;
const AGE = { min: 12, max: 100 } as const;

interface Settings extends HeartModeSettings {
  heartRate?: HeartRateSettings;
  birthYear?: unknown;
}

const yearOf = (day: string): number => Number(day.slice(0, 4));

export const birthYears = (today: string): { from: number; to: number } => ({ from: yearOf(today) - AGE.max, to: yearOf(today) - AGE.min });

export function birthYearFits(year: unknown, today: string): year is number {
  const { from, to } = birthYears(today);
  return typeof year === 'number' && Number.isInteger(year) && year >= from && year <= to;
}

/** Undefined with a maximum of your own, with "Zelf ingesteld", without a year, or when it does not fit your threshold. */
export function ageMax(settings: Settings, today: string): number | undefined {
  const hr = settings.heartRate ?? {};
  if (hr.maxHr !== undefined || !heartIsAuto(settings, 'maxHr') || !birthYearFits(settings.birthYear, today)) return undefined;
  const value = Math.round(BASE - PER_YEAR * (yearOf(today) - settings.birthYear));
  return heartRateProblem('maxHr', value, hr) ? undefined : value;
}

/** To show zones with, also without a number. `estimated`: the zones come from your year of birth, so say so beside them. */
export function shownHeartRate(settings: Settings, today: string): { hr: HeartRateSettings | undefined; estimated: boolean } {
  const hr = settings.heartRate;
  const guess = hr?.lthr === undefined ? ageMax(settings, today) : undefined;
  return guess === undefined ? { hr, estimated: false } : { hr: { ...hr, maxHr: guess }, estimated: true };
}
