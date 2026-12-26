// What a run may ask after a while without running. More than 10% longer than your longest run of the past 30 days went
// with more overuse injuries (Frandsen 2025). Without a run in those days nothing is left to measure against, and then
// the last thing you did is the start: half of it, short. The half, the 20 and the 45 minutes are choices and no
// research. Decision: ascend-admin/docs/decisions/2026-12-26-return-by-the-length-of-the-break.md. Pure.

import type { SessionLog } from '../../models/training';
import { logSport } from '../history/sports';
import { idHasRole } from '../planning/templateRoles';
import { addDays } from '../../utils/dates';

const RUN_WINDOW_DAYS = 30;
const SHARE_AFTER_A_MONTH = 0.5;
const SHORTEST_START = 20;
const LONGEST_START = 45;
// Hours on your feet in the past month: a run of 45 minutes is no leap then, also when your runs were shorter. A choice too.
const LONG_HIKE = 90;

/** `longest`: the longest run of the past 30 days, of any kind. `start`: the most minutes when those days hold no run. */
export type RunMeasure = { longest: number } | { start: number };

/** As little of a log as the lengths need. One without a kind counts for its own training only. */
export type RunLog = Pick<SessionLog, 'templateId' | 'completedDate' | 'durationMinutes'> & Partial<Pick<SessionLog, 'cardioData' | 'outdoorData' | 'plannedSessionId'>> & { type?: string; sport?: string };

const LONG_RUN_ID = 'tpl_long_run';

/** The sport of a log. The long run is stored as an outing, so an older one that names no sport reads as a hike. */
function sportOf(l: RunLog): ReturnType<typeof logSport> {
  if (l.type === 'strength') return undefined;
  if (idHasRole(l.templateId, 'race')) return 'running';
  const sport = logSport(l as Parameters<typeof logSport>[0]);
  return l.templateId === LONG_RUN_ID && !l.sport && !l.cardioData?.modality && !l.outdoorData?.modality ? 'running' : sport;
}

export const isRunLog = (l: RunLog): boolean => sportOf(l) === 'running';
export const isHikeLog = (l: RunLog): boolean => sportOf(l) === 'hiking';

/**
 * Undefined when no run was ever logged, when the first one is less than a month old, or when the month holds only a race:
 * then the plan itself is the measure. A log that has just begun says little about what you ran before it.
 */
export function runMeasure(logs: readonly RunLog[], asOf: string, raceDates?: ReadonlySet<string>): RunMeasure | undefined {
  const runs = logs.filter((l) => l.completedDate <= asOf && l.durationMinutes > 0 && isRunLog(l));
  const isRace = (l: RunLog) => idHasRole(l.templateId, 'race') || !!raceDates?.has(l.completedDate);
  const longestSince = (from: string) => Math.max(0, ...runs.filter((l) => l.completedDate >= from && !isRace(l)).map((l) => l.durationMinutes));
  const monthAgo = addDays(asOf, -RUN_WINDOW_DAYS);
  if (runs.length === 0) return undefined;
  const hiked = logs.some((l) => l.completedDate >= monthAgo && l.completedDate <= asOf && l.durationMinutes >= LONG_HIKE && sportOf(l) === 'hiking');
  if (hiked || runs.some((l) => l.completedDate >= monthAgo)) {
    if (!runs.some((l) => l.completedDate < monthAgo)) return undefined;
    const longest = Math.max(longestSince(monthAgo), hiked ? LONGEST_START : 0);
    return longest > 0 ? { longest } : undefined;
  }
  const last = runs.reduce((d, l) => (l.completedDate > d ? l.completedDate : d), '');
  const before = longestSince(addDays(last, -RUN_WINDOW_DAYS));
  return before > 0 ? { start: Math.min(LONGEST_START, Math.max(SHORTEST_START, Math.round((before * SHARE_AFTER_A_MONTH) / 5) * 5)) } : undefined;
}
