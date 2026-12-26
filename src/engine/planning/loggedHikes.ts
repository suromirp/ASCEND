// The Sunday of a weekend with two hiking days grows from the hike you really did. The plan counts the hikes before it as
// done, and after illness, a holiday or a race they were shorter or not there at all. The step is the one you agreed to
// with the smaller weekends (weekendHikes.ts), measured in your log. Pure.
// Decision: ascend-admin/docs/decisions/2026-12-26-hikes-grow-from-your-log.md.

import { isHikeLog, type RunLog } from '../running/backToRunning';
import { addDays } from '../../utils/dates';
import { FIRST_HIKE, HIKE_DAYS, WEEKEND_STEP } from './weekendHikes';

const LAST_MONTH = 30;
/** Shorter is a stroll or the StairMaster and says nothing about a day in the mountains. Below the shortest hike of a plan. */
const REAL_HIKE = 90;

/** `month`: the longest hike of the past 30 days. `longest`: that of the past eight weeks. */
export interface HikeMeasure {
  month: number;
  longest: number;
}

/** What the plan asks of a weekend with two hiking days. */
export interface HikeWeekend {
  /** The Sunday, or in a light week the heavier Sunday it is a share of. */
  heavy: number;
  light: boolean;
  saturday: boolean;
}

/** Undefined when no real hike was ever logged: then the plan itself is the measure. */
export function hikeMeasure(logs: readonly RunLog[], asOf: string): HikeMeasure | undefined {
  const hikes = logs.filter((l) => l.completedDate <= asOf && l.durationMinutes >= REAL_HIKE && isHikeLog(l));
  if (hikes.length === 0) return undefined;
  const longestIn = (days: number) => Math.max(0, ...hikes.filter((l) => l.completedDate >= addDays(asOf, -days)).map((l) => l.durationMinutes));
  return { month: longestIn(LAST_MONTH), longest: longestIn(HIKE_DAYS) };
}

const floor5 = (minutes: number) => Math.floor(minutes / 5 + 1e-9) * 5;

/**
 * The most minutes your log allows, for a hike the plan gives `planned` minutes. The Saturday and a light week keep their
 * share of the heavy Sunday, and a light week takes no step. A month without a hike gives no step either.
 * Infinity when nothing holds it back, so your own "Meer" stays.
 */
export function loggedHikeLimit(planned: number, week: HikeWeekend, measure: HikeMeasure | undefined): number {
  if (!measure) return Infinity;
  const most = Math.max(FIRST_HIKE, measure.longest, week.light ? 0 : Math.round((measure.month * WEEKEND_STEP) / 5) * 5);
  if (!week.light && !week.saturday) return most;
  return most < week.heavy ? floor5((planned * most) / week.heavy) : Infinity;
}
