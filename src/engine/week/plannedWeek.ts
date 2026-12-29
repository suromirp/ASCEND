// The trainings of a planned week that count, in one place: the weekly review, Ritme on Stand and the screen after a
// training all say "x van y" about this list.

import type { IllnessEpisode } from '../../models/illness';
import type { LeavePeriod } from '../../models/leave';
import type { PlanChangeProposal } from '../../models/planChange';
import type { Program } from '../../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { addDays } from '../../utils/dates';
import { raceDatesOf } from '../goals/raceWindow';
import { caughtUpMap } from './catchUp';
import { countsAsTraining, leftOutOfCount } from './weekLogs';

/** What decides whether a training of the plan counts, besides the plan and the logs themselves. */
export interface WeekCountContext {
  program: Program | null | undefined;
  planChangeLog: readonly PlanChangeProposal[];
  illnessEpisodes: IllnessEpisode[] | undefined;
  leavePeriods: LeavePeriod[] | undefined;
  /** The planned session with an unfinished draft in Forge. */
  openDraft: string | undefined;
}

export interface WeekCountInput extends WeekCountContext {
  plannedSessions: readonly PlannedSession[];
  logs: readonly SessionLog[];
  templates: readonly SessionTemplate[];
  asOf: string;
}

/**
 * Whether a training counts in "x van y". One you skipped, or let go after missing it, counts as planned and not done,
 * or it would say "4 van 4" while two were skipped. Not counted: rest, what ASCEND took out while rearranging the plan,
 * days you were ill or away, days before the program started, a training of the taper that was not done after the race,
 * and the old row of a missed training that you moved to later, because the new row does.
 */
export function trainingCounter({ plannedSessions, logs, templates, program, planChangeLog, illnessEpisodes, leavePeriods, openDraft, asOf }: WeekCountInput): (s: PlannedSession) => boolean {
  const byId = new Map(templates.map((t) => [t.id, t]));
  const loggedIds = new Set(logs.map((l) => l.plannedSessionId));
  const leftOut = leftOutOfCount(plannedSessions, planChangeLog, illnessEpisodes, asOf, program?.startDate, { periods: leavePeriods, templates: byId, loggedIds, races: raceDatesOf(plannedSessions, byId), openDraft });
  const movedOn = caughtUpMap(plannedSessions);
  return (s) => countsAsTraining(s, byId.get(s.templateId), leftOut) && !(s.status === 'skipped' && movedOn.has(s.id));
}

/** The trainings planned in the week from `weekStart` that count, and how many of them have a log, whenever it was. */
export function plannedWeekCount(input: WeekCountInput, weekStart: string): { week: PlannedSession[]; done: number } {
  const counts = trainingCounter(input);
  const weekEnd = addDays(weekStart, 6);
  const week = input.plannedSessions.filter((s) => s.scheduledDate >= weekStart && s.scheduledDate <= weekEnd && counts(s));
  const logged = new Set(input.logs.map((l) => l.plannedSessionId));
  return { week, done: week.filter((s) => logged.has(s.id)).length };
}
