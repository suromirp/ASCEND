// The Sunday of a weekend with two hiking days grows from the hike you really did. The plan counts the hikes before it as
// done, and after illness, a holiday or a race they were shorter or not there at all. The step is the one you agreed to
// with the smaller weekends (weekendHikes.ts), measured in your log. Pure.
// Decision: ascend-admin/docs/decisions/2026-12-26-hikes-grow-from-your-log.md.

import { isHikeLog, type RunLog } from '../running/backToRunning';
import { addDays } from '../../utils/dates';
import { FIRST_HIKE, HIKE_DAYS, WEEKEND_STEP } from './weekendHikes';

const LAST_MONTH = 30;

/** `month`: the longest hike of the past 30 days. `longest`: that of the past eight weeks. */
export interface HikeMeasure {
  month: number;
  longest: number;
}

/** Undefined when no hike was ever logged: then the plan itself is the measure. */
export function hikeMeasure(logs: readonly RunLog[], asOf: string): HikeMeasure | undefined {
  const hikes = logs.filter((l) => l.completedDate <= asOf && l.durationMinutes > 0 && isHikeLog(l));
  if (hikes.length === 0) return undefined;
  const longestIn = (days: number) => Math.max(0, ...hikes.filter((l) => l.completedDate >= addDays(asOf, -days)).map((l) => l.durationMinutes));
  return { month: longestIn(LAST_MONTH), longest: longestIn(HIKE_DAYS) };
}

const floor5 = (minutes: number) => Math.floor(minutes / 5 + 1e-9) * 5;

/**
 * The most minutes of a hike in a weekend of two days. `sunday` is what the plan asks of the Sunday; the Saturday keeps its
 * share of it. A month without a hike gives no step, and a short walk in the log never asks less than the first hike.
 */
export function loggedHikeCap(minutes: number, sunday: number, measure: HikeMeasure | undefined): number {
  if (!measure) return minutes;
  const most = Math.max(FIRST_HIKE, measure.longest, Math.round((measure.month * WEEKEND_STEP) / 5) * 5);
  return most >= sunday ? minutes : Math.min(minutes, minutes === sunday ? most : floor5((minutes * most) / sunday));
}
