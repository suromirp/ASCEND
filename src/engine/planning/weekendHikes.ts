// The weekends of two hiking days before a trek, for somebody who already trains. In the written plan the Sunday jumps
// to four hours and a whole Saturday comes on top. Here the Sunday grows from the longest hike before it, and the
// Saturday is a part of it. Only with `Program.weekendStep`, so a plan from before that keeps its weekends until your
// "Akkoord". A beginner has smaller steps of their own (beginnerHikes.ts).
// Decision: ascend-admin/docs/decisions/2026-12-23-smaller-step-to-the-hiking-weekend.md. Pure.

import type { Program } from '../../models/program';
import type { SessionLog } from '../../models/training';
import { MOUNTAIN_HIKE_LADDER } from '../../data/hikeLadder';
import { HIKE_METRES_PER_MINUTE } from '../../data/trekLadder';
import { addDays, daysBetween } from '../../utils/dates';
import { logSport } from '../history/sports';

export type WeekendStep = NonNullable<Program['weekendStep']>;

/** A hike of longer ago no longer says what your legs are used to; the same window as the meters of a trek. */
export const HIKE_DAYS = 56;
// Derived: between the 10% of a run and the 65% of the written plan. A hike at an easy pace loads less than a run.
export const WEEKEND_STEP = 1.2;
export const FIRST_HIKE = MOUNTAIN_HIKE_LADDER[0].targetMinutes;
const LONGEST_HIKE = Math.max(...MOUNTAIN_HIKE_LADDER.map((s) => s.targetMinutes));
const METRES_STEP = 50;

const round5 = (minutes: number) => Math.round(minutes / 5) * 5;

/** The longest hike you logged lately, in minutes and km. Undefined without one. */
export function longestHike(logs: readonly SessionLog[], today: string): { minutes: number; km: number } | undefined {
  const hikes = logs.filter((l) => l.completedDate >= addDays(today, -HIKE_DAYS) && l.completedDate <= today && l.durationMinutes > 0 && l.type !== 'strength' && l.type !== 'recovery' && logSport(l) === 'hiking');
  return hikes.length === 0 ? undefined : { minutes: Math.max(...hikes.map((l) => l.durationMinutes)), km: Math.max(...hikes.map((l) => (l.outdoorData ?? l.cardioData)?.distanceKm ?? 0)) };
}

/** `said`: the longest hike as you gave it at the start, for the hikes the app does not know. */
export const weekendStepFor = (logs: readonly SessionLog[], today: string, monday: string, said = 0): WeekendStep => ({ from: monday, longest: Math.max(said, longestHike(logs, today)?.minutes ?? 0) });

/** Undefined for anything a back-up damaged. */
export function readWeekendStep(program: Pick<Program, 'weekendStep'> | null | undefined): WeekendStep | undefined {
  const raw: unknown = program?.weekendStep;
  if (typeof raw !== 'object' || raw === null) return undefined;
  const { from, longest } = raw as Record<string, unknown>;
  if (typeof from !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(from) || Number.isNaN(Date.parse(from))) return undefined;
  return typeof longest === 'number' && Number.isFinite(longest) && longest >= 0 ? { from, longest } : undefined;
}

/** What you did before you agreed counts for the weeks right after it. */
export const knownHike = (mark: WeekendStep, monday: string): number => (Math.abs(daysBetween(mark.from, monday)) <= HIKE_DAYS ? mark.longest : 0);

/** What the written plan asks of the long hike in one week. */
export interface WrittenHike {
  monday: string;
  // 'single' is a week with one hike, 'weekend' one with two.
  kind: 'single' | 'weekend' | 'taper';
  light: boolean;
  repeated: boolean;
  minutes: number;
  metres: number;
}

export interface SmallerHike {
  minutes: number;
  metres: number;
  /** In a light week or the taper: the heavier hike this one is a share of. */
  shareOf?: number;
}

/**
 * The hikes from the first weekend on, by Monday. `step` is one step of 110%, the pace of the single hikes before it.
 */
export function weekendHikes(weeks: readonly WrittenHike[], mark: WeekendStep, step: (minutes: number) => number): Map<string, SmallerHike> {
  const out = new Map<string, SmallerHike>();
  let level = 0;
  let last: SmallerHike | undefined;
  for (const w of weeks) {
    if (w.kind === 'single') {
      if (!w.light && !w.repeated) level = Math.max(level, Math.min(w.minutes, level === 0 ? w.minutes : step(level)));
      continue;
    }
    if (w.repeated && last) {
      out.set(w.monday, last);
      continue;
    }
    const before = Math.max(level, knownHike(mark, w.monday));
    const shareOf = w.light || w.kind === 'taper' ? Math.max(before, FIRST_HIKE) : undefined;
    let minutes: number;
    if (shareOf) minutes = Math.min(w.minutes, round5((shareOf * w.minutes) / LONGEST_HIKE));
    else {
      // Never less than the first hike of the plan: a short walk in the log must not ask less than no log at all.
      minutes = Math.min(w.minutes, Math.max(FIRST_HIKE, round5(before * WEEKEND_STEP)));
      level = Math.max(level, minutes);
    }
    last = { minutes, metres: Math.min(w.metres, Math.floor((minutes * HIKE_METRES_PER_MINUTE.value) / METRES_STEP + 1e-9) * METRES_STEP), ...(shareOf ? { shareOf } : {}) };
    out.set(w.monday, last);
  }
  return out;
}
