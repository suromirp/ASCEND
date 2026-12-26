// What you did in the past 30 days, as the measure for the lengths of the trainings to come. Pure.

import { START_STAND_INS } from './programLayout';
import { hikeMeasure, type HikeMeasure } from './loggedHikes';
import { runMeasure, type RunLog, type RunMeasure } from '../running/backToRunning';
import { idHasRole } from './templateRoles';
import { addDays } from '../../utils/dates';

/**
 * The longest logged minutes per template in 30 days, set on every refresh. A session in the next two weeks never
 * asks more than 110% of it, because more than that raised the injury rate (Frandsen et al. 2025). A run further on is
 * measured on its own day, with the runs before it done (trainedAhead.ts); other trainings keep their number there.
 */
export interface RecentSessionMaxima {
  asOf: string;
  // The real today, when `asOf` is a day to come: the steps back after a race count from here.
  today?: string;
  minutesByTemplate: Record<string, number>;
  // The long run in the days after a race is at most half that race. The race itself never counts as the longest
  // run.
  afterRace?: { date: string; durationMinutes: number }[];
  // The longest walking and jogging of the beginner's start, under the run whose place it had. The first run after
  // the start grows from what was really done, not from nothing.
  fromStart?: Record<string, number>;
  // Your running as a whole: no run goes further than one step above it.
  run?: RunMeasure;
  // Your hikes, for the weekends of two hiking days.
  hike?: HikeMeasure;
  // What this was read from, for the days before a return.
  from?: { logs: readonly RunLog[]; raceDates?: ReadonlySet<string> };
}

/**
 * `raceDates` are the dates of running goals. A run on such a date is the race too, also when a watch logged it
 * under another template.
 */
export function recentSessionMaxima(
  logs: readonly RunLog[],
  asOf: string,
  raceDates?: ReadonlySet<string>,
): RecentSessionMaxima {
  const from = addDays(asOf, -30);
  const minutesByTemplate: Record<string, number> = {};
  const afterRace: { date: string; durationMinutes: number }[] = [];
  const fromStart: Record<string, number> = {};
  for (const l of logs) {
    if (l.completedDate < from || l.completedDate > asOf || !(l.durationMinutes > 0)) continue;
    // A race was run at race pace, so it is not the longest run to measure the next one against.
    const onRaceDay = !!raceDates?.has(l.completedDate) && l.type !== 'strength' && (l.sport === undefined || l.sport === 'running');
    if (idHasRole(l.templateId, 'race') || onRaceDay) {
      afterRace.push({ date: l.completedDate, durationMinutes: l.durationMinutes });
      continue;
    }
    minutesByTemplate[l.templateId] = Math.max(minutesByTemplate[l.templateId] ?? 0, l.durationMinutes);
    const standInFor = START_STAND_INS[l.templateId];
    if (standInFor) fromStart[standInFor] = Math.max(fromStart[standInFor] ?? 0, l.durationMinutes);
  }
  const run = runMeasure(logs, asOf, raceDates);
  const hike = hikeMeasure(logs, asOf);
  return { asOf, minutesByTemplate, from: { logs, raceDates }, ...(run ? { run } : {}), ...(hike ? { hike } : {}), ...(afterRace.length > 0 ? { afterRace } : {}), ...(Object.keys(fromStart).length > 0 ? { fromStart } : {}) };
}
