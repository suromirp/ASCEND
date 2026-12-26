// What a longer pause asks of the return: how many short weeks, which runs become easy, and the sentences about both.
// The proposal itself is in reentry.ts. Pure.

import { templateSport } from '../history/sports';
import { isHardRun } from '../planning/scheduler';
import { hasRole, isTestOrRace } from '../planning/templateRoles';
import { bodyText } from '../../text/body';
import { inDutch } from '../../text/language';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { PlanChangeItem } from '../../models/planChange';
import { formatWeekdayDateNL } from '../../utils/dates';
import type { ReentryFirstDay, ReentryWeek } from './reentry';

// The body loses more the longer you are away, so the return follows the pause: one week at three quarters, from two
// weeks on two weeks and from four weeks on three weeks, beginning at half. The steps are a choice, no research.
// Decision: ascend-admin/docs/decisions/2026-12-26-return-by-the-length-of-the-break.md.
const STEPS: readonly { over: number; factors: readonly number[] }[] = [
  { over: 28, factors: [0.5, 0.5, 0.75] },
  { over: 14, factors: [0.5, 0.75] },
];
export const reentrySteps = (pauseDays: number | undefined, chosen: number): number[] =>
  (STEPS.find((s) => (pauseDays ?? 0) > s.over)?.factors ?? [chosen]).map((f) => Math.min(f, chosen));
/** After more days than this without training the first week only has easy runs. */
export const EASY_ONLY_DAYS = 14;

const EASY_RUN_ID = 'tpl_easy_run';

/** A hard run or a test run that becomes an easy run on the same day. */
export interface ReentryEasy {
  sessionId: string;
  name: string;
  date: string;
  // An easy run of the first week that stays as it is. Without this the preparation of a race gives it the hard part
  // that the other run lost.
  stays?: true;
}

// Not skipped, not of a period and without a log. Done is never a flag (sessionStatus.ts).
export function openOn(s: PlannedSession, logged: ReadonlySet<string>): boolean {
  return s.status !== 'skipped' && !logged.has(s.id) && !s.leave;
}

export const byDayOrder = (a: PlannedSession, b: PlannedSession) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order || a.id.localeCompare(b.id);

// A lock of the user, or a row they moved themselves (weekValidator.ts#lockLevel).
export const yours = (s: PlannedSession) => s.lock?.by === 'user' || (s.status === 'moved' && !s.lock);

/** The hard runs of the first week and the test runs up to `end`, with the easy runs of that first week beside them. */
export function reentryEasyRuns(week: Pick<ReentryWeek, 'from' | 'until'>, end: string, sessions: readonly PlannedSession[], logs: readonly SessionLog[], byId: Map<string, SessionTemplate>, firstDay?: ReentryFirstDay): ReentryEasy[] {
  if (!byId.has(EASY_RUN_ID)) return [];
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter((id): id is string => !!id));
  const runs = sessions
    .filter((s) => s.scheduledDate >= week.from && s.scheduledDate <= end && openOn(s, logged) && !yours(s))
    .sort(byDayOrder)
    .flatMap((s) => {
      const t = byId.get(s.templateId);
      if (!t || templateSport(t) !== 'running') return [];
      const first = s.scheduledDate <= week.until;
      const hard = hasRole(t, 'test') || (first && !isTestOrRace(t) && (isHardRun(t) || hasRole(t, 'hard_run')));
      return [{ first, hard, easy: { sessionId: s.id, name: t.name, date: firstDay?.trainingId === s.id ? firstDay.date : s.scheduledDate } }];
    });
  const easesFirst = runs.some((r) => r.first && r.hard);
  return runs.flatMap((r) => (r.hard ? [r.easy] : r.first && easesFirst ? [{ ...r.easy, stays: true as const }] : []));
}

export function reentryEasyItems(easy: readonly ReentryEasy[]): PlanChangeItem[] {
  return easy.map((e) => (e.stays ? { plannedSessionId: e.sessionId, action: 'keep' } : {
    plannedSessionId: e.sessionId, action: 'move', fromDate: e.date, toDate: e.date, templateId: EASY_RUN_ID,
    reason: inDutch(() => bodyText.reentry.easyReason), generatedBy: ['engine/reentryLong.ts', 'REENTRY'],
  }));
}

// The sentences stand between others of the proposal, which is stored in Dutch.

export const stepsSentence = (weeks: readonly ReentryWeek[]): string => inDutch(() => {
  const half = weeks.filter((w) => w.factor <= 0.5).length;
  const until = formatWeekdayDateNL(weeks.reduce((last, w) => (w.until > last ? w.until : last), ''));
  return half === weeks.length ? bodyText.reentry.allHalf(until) : bodyText.reentry.steps(until, half);
});

export const easySentence = (all: readonly ReentryEasy[]): string => inDutch(() => {
  const runs = all.filter((e) => !e.stays).map((e) => bodyText.reentry.runOn(e.name, formatWeekdayDateNL(e.date)));
  const last = runs.pop() ?? '';
  return runs.length === 0 ? bodyText.reentry.becomesEasy(last) : bodyText.reentry.becomeEasy(runs.join(', '), last);
});

/** The same for the small card, where a list of names is too much. */
export const easyShort = (all: readonly ReentryEasy[]): string =>
  (all.filter((e) => !e.stays).length === 1 ? easySentence(all) : inDutch(() => bodyText.reentry.hardBecomeEasy));
