// What was done in a week, counted in one place for Week and the weekly review. A week counts what you did on the day
// of doing, with or without a plan, and a rest day is no training. A loose training is a log without a planned training
// in the planning, and stands in Week as a done row on its day. The time above Week is what is done plus the planned
// minutes of what is still open.

import { mergedGuestIds } from '../history/sessionMerge';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { addDays } from '../../utils/dates';
import type { IllnessEpisode } from '../../models/illness';
import type { PlanChangeProposal } from '../../models/planChange';
import type { LeavePeriod } from '../../models/leave';
import { logDay, plannedByIdOf, type PlannedById } from '../history/logDay';
import { isDraftOpen, isPausedFor, pauseRules, type TemplateLookup } from '../history/sessionStatus';

type TemplateTypes = Map<string, Pick<SessionTemplate, 'type'>>;

/**
 * The one definition of what counts as a training in "2 van 5 gedaan". A rest day does not count. A skipped
 * training counts as planned and not done, or it would say "4 van 4" while two were skipped. `leftOut` is what
 * ASCEND itself took out of the planning, or a day you were ill.
 */
export function countsAsTraining(session: Pick<PlannedSession, 'id'>, template: Pick<SessionTemplate, 'type'> | undefined, leftOut?: (id: string) => boolean): boolean {
  if (template?.type === 'recovery') return false;
  return !leftOut?.(session.id);
}

/**
 * The logs of a week by the day they were done, without rest days. With `plannedById`, a log counts on the day of
 * its planned training (`logDay`), for Week.
 */
export function weekLogsOf(logs: SessionLog[], templateById: TemplateTypes, weekStart: string, plannedById?: PlannedById): SessionLog[] {
  const weekEnd = addDays(weekStart, 6);
  const dayOf = (l: SessionLog) => (plannedById ? logDay(l, plannedById) : l.completedDate);
  return logs.filter((l) => dayOf(l) >= weekStart && dayOf(l) <= weekEnd && templateById.get(l.templateId)?.type !== 'recovery');
}

/** The minutes done in a week, the same sum as the weekly review. */
export function weekDoneMinutes(logs: SessionLog[], templateById: TemplateTypes, weekStart: string, plannedById?: PlannedById): number {
  return weekLogsOf(logs, templateById, weekStart, plannedById).reduce((n, l) => n + (l.durationMinutes || 0), 0);
}

/**
 * The loose trainings of a week, by day and time. A rest day is in it too: it was done, even though it does not
 * count.
 */
export function looseLogsOfWeek(logs: SessionLog[], plannedSessions: Pick<PlannedSession, 'id'>[], weekStart: string): SessionLog[] {
  const weekEnd = addDays(weekStart, 6);
  const planned = new Set(plannedSessions.map((s) => s.id));
  return logs
    .filter((l) => l.completedDate >= weekStart && l.completedDate <= weekEnd && (!l.plannedSessionId || !planned.has(l.plannedSessionId)))
    .sort((a, b) => a.completedDate.localeCompare(b.completedDate) || a.completedAt.localeCompare(b.completedAt));
}

/**
 * What the plan took away: per row the trigger of the last accepted proposal that removed it. What you skipped or
 * missed (`session_skipped`, `session_missed`) was not taken away by the plan and counts as not done. The trigger
 * is text, because a proposal from an advice may carry the word of that advice.
 */
export function planRemovalTriggers(planChangeLog: readonly PlanChangeProposal[]): Map<string, string> {
  const removedBy = new Map<string, string>();
  for (const p of planChangeLog) {
    if (p.resolution !== 'accepted') continue;
    for (const c of p.changes ?? []) if (c.action === 'remove' && c.plannedSessionId) removedBy.set(c.plannedSessionId, p.trigger);
  }
  return removedBy;
}

export function isRemovedByPlan(trigger: string | undefined): boolean {
  return !!trigger && trigger !== 'session_skipped' && trigger !== 'session_missed';
}

/**
 * What does not count as a training, for `countsAsTraining`: a day you were ill, a training that ASCEND itself took
 * out of the planning, and with `programStart` a session from before the start of the program. What you skipped, or
 * let go after missing it, does count.
 */
export function leftOutOfCount(
  plannedSessions: readonly (Pick<PlannedSession, 'id' | 'scheduledDate' | 'status' | 'catchUp'> & Partial<Pick<PlannedSession, 'templateId' | 'leave' | 'forgeAdd' | 'mergedInto'>>)[],
  planChangeLog: readonly PlanChangeProposal[],
  illnessEpisodes: IllnessEpisode[] | undefined,
  asOf: string,
  programStart: string | undefined,
  // A holiday or trek you reported, or without a gym what needs the gym (`isAwayFor`, with `templates`): what stood
  // there and was not done does not count as missed. A run or walk without a gym counts as usual. What you did there
  // counts as done, also on a day you were ill, so `loggedIds` is required: without it, such a training would silently
  // drop out of the count. `races` holds the race days: a training of the taper that was not done does not count as
  // missed after the race. `openDraft` is the planned session with an unfinished draft in Forge: it counts as neither
  // missed nor done until it is finished or deleted. `templates` is required together with periods.
  away: { loggedIds: ReadonlySet<string | undefined>; races?: readonly string[]; openDraft?: string } & ({ periods?: undefined; templates?: TemplateLookup } | { periods: LeavePeriod[] | undefined; templates: TemplateLookup }),
): (id: string) => boolean {
  const removedBy = planRemovalTriggers(planChangeLog);
  const byId = new Map(plannedSessions.map((s) => [s.id, s]));
  // The old row of a missed training that you moved to later does not count, because the new row does.
  const movedOn = new Set<string>();
  for (const s of plannedSessions) if (s.catchUp?.fromId && s.status !== 'skipped') movedOn.add(s.catchUp.fromId);
  // Ill, away and the taper: the one rule for the count, in `dayRules`.
  const rules = pauseRules({ leave: away.periods, illness: illnessEpisodes, races: away.races }, asOf);
  // A missed training that merged into another training of the week (`sessionMerge`) counts as neither missed nor
  // extra, so the ring, the weekly review and the streak count nothing twice.
  const merged = mergedGuestIds(plannedSessions, away.loggedIds, asOf, away.openDraft);
  return (id) => {
    const s = byId.get(id);
    if (!s) return false;
    if (programStart && s.scheduledDate < programStart) return true;
    if (merged.has(id)) return true;
    if (!away.loggedIds.has(s.id) && isPausedFor({ scheduledDate: s.scheduledDate, templateId: s.templateId ?? '' }, { templates: away.templates }, asOf, rules)) return true;
    // What a period dropped does not count.
    if (s.status === 'skipped' && s.leave?.role === 'dropped') return true;
    if (!away.loggedIds.has(s.id) && isDraftOpen(s, away.openDraft, asOf)) return true;
    if (s.status !== 'skipped') return false;
    if (movedOn.has(id)) return true;
    return isRemovedByPlan(removedBy.get(id));
  };
}

/**
 * The day a training counts on: the day of its log, and the earliest one when it has more logs. Without a log the
 * planned day. With `plannedById` this is the day from `logDay`, the same day as that of the minutes. No log and no
 * planned training is rewritten.
 */
export function countDayOf(logs: readonly SessionLog[], plannedById?: PlannedById): (s: Pick<PlannedSession, 'id' | 'scheduledDate'>) => string {
  const first = new Map<string, string>();
  for (const l of logs) {
    if (!l.plannedSessionId) continue;
    const day = plannedById ? logDay(l, plannedById) : l.completedDate;
    const was = first.get(l.plannedSessionId);
    if (was === undefined || day < was) first.set(l.plannedSessionId, day);
  }
  return (s) => first.get(s.id) ?? s.scheduledDate;
}

/**
 * What the day of doing changes in "2 van 5" for a week: `out` are the done trainings that were planned in this
 * week and done in another, `in` the ones of another week that were done in this one. `counts` says which planned
 * training counts.
 */
export function weekExecutionShift<S extends Pick<PlannedSession, 'id' | 'scheduledDate'>>(plannedSessions: readonly S[], logs: readonly SessionLog[], weekStart: string, counts: (s: S) => boolean, plannedById?: PlannedById): { out: S[]; in: S[] } {
  const weekEnd = addDays(weekStart, 6);
  const inWeek = (d: string) => d >= weekStart && d <= weekEnd;
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  const dayOf = countDayOf(logs, plannedById);
  const out: S[] = [];
  const into: S[] = [];
  for (const s of plannedSessions) {
    if (!logged.has(s.id) || !counts(s)) continue;
    const planned = inWeek(s.scheduledDate);
    const done = inWeek(dayOf(s));
    if (planned && !done) out.push(s);
    if (!planned && done) into.push(s);
  }
  return { out, in: into };
}

/**
 * The week strip per day: a done training stands on the day of doing and any other on its planned day. `sessions`
 * is the whole plan, so a training of another week that was done this week is there too. An imported log that runs
 * past midnight counts on its planned day, like the minutes.
 */
export function stripSessionsByDay<S extends Pick<PlannedSession, 'id' | 'scheduledDate'>>(sessions: readonly S[], logs: readonly SessionLog[], weekStart: string): Map<string, S[]> {
  const dayOf = countDayOf(logs, plannedByIdOf(sessions));
  const weekEnd = addDays(weekStart, 6);
  const out = new Map<string, S[]>();
  for (const s of sessions) {
    const day = dayOf(s);
    if (day < weekStart || day > weekEnd) continue;
    out.set(day, [...(out.get(day) ?? []), s]);
  }
  return out;
}
