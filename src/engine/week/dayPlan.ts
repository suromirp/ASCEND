// What stands on a day comes from this one derivation. Vandaag, Week and the week strip all read it, so none of them
// keeps a filter of its own. `sessions` counts on the planned day and `strip` on the day of doing; both say the
// difference in words. Nothing here rewrites a log or a planned training.

import { isPlainWalk, isRestTemplate } from '../history/sports';
import type { IllnessEpisode } from '../../models/illness';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { addDays, weekDates } from '../../utils/dates';
import { dayOrder, orderDay, type DayOrderAdvice } from './dayOrder';
import { dayRules } from './dayRules';
import { activeIllness } from '../body/illness';
import { plannedByIdOf } from '../history/logDay';
import { countDayOf } from './weekLogs';
import { plannedOnOtherDay } from './weekRow';

/**
 * What is no row: a rest day that ASCEND gave up, and what a period let go (the holiday or trek explains that one).
 * This is the only filter for it.
 */
export function hiddenFromDay(s: Pick<PlannedSession, 'status' | 'templateId' | 'leave'>, templateById: ReadonlyMap<string, SessionTemplate>): boolean {
  return s.status === 'skipped' && (templateById.get(s.templateId)?.type === 'recovery' || s.leave?.role === 'dropped');
}

/**
 * A planned rest row that was not ticked off is an empty day: no screen shows a row for it, and it takes no place or
 * minutes when you put a training there yourself (`withoutEmptyRest`). A plain walk is something to do and stays.
 */
export function isEmptyRest(s: Pick<PlannedSession, 'id' | 'templateId'>, templateById: ReadonlyMap<string, SessionTemplate>, logged: ReadonlySet<string | undefined>): boolean {
  return isRestTemplate(templateById.get(s.templateId)) && !logged.has(s.id);
}

/** What counts on a day for your own hand: a stored rest row without a log is nothing. */
export function withoutEmptyRest(sessions: readonly PlannedSession[], templateById: ReadonlyMap<string, SessionTemplate>, logs: readonly SessionLog[] = []): PlannedSession[] {
  const logged = new Set(logs.map((l) => l.plannedSessionId));
  return sessions.filter((s) => !isEmptyRest(s, templateById, logged));
}

interface StripEntry {
  session: PlannedSession;
  template: SessionTemplate;
  done: boolean;
  // Done on this day but planned on another: that day, for example "do 19".
  plannedOn?: string;
}

export interface PlanDay {
  date: string;
  sessions: PlannedSession[];
  order?: DayOrderAdvice;
  primary?: PlannedSession;
  rest?: PlannedSession;
  strip: StripEntry[];
  // A plain walk of this day: it is no training and no rest day, and is shown as itself.
  walk?: StripEntry;
  // These count on the day of doing, like the strip. A training of tomorrow that you did today counts today, and its
  // planned day is then a free day. `allDone`: there is a training here and no open mission left.
  allDone: boolean;
  anyDone: boolean;
  // Only for today: open trainings that the illness rule holds back. They stay in Week and in the strip, but "Je dag"
  // does not list them as a training below "Vandaag geen training".
  illHeld: PlannedSession[];
}

export interface WeekPlan {
  days: PlanDay[];
  day(date: string): PlanDay;
}

export interface DayPlanInput {
  weekStart: string;
  // The whole plan and not only the week: the day after Sunday counts, and so does a training of another week that was
  // done in this one.
  sessions: readonly PlannedSession[];
  logs: readonly SessionLog[];
  templateById: Map<string, SessionTemplate>;
  today: string;
  illness?: IllnessEpisode[];
}

const byPlace = (a: PlannedSession, b: PlannedSession) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order;

export function weekPlan(input: DayPlanInput): WeekPlan {
  const { weekStart, logs, templateById, today } = input;
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  const all = input.sessions.filter((s) => !hiddenFromDay(s, templateById) && !isEmptyRest(s, templateById, logged));
  const dayOf = countDayOf(logs, plannedByIdOf(input.sessions));
  const onDate = new Map<string, PlannedSession[]>();
  for (const s of all) onDate.set(s.scheduledDate, [...(onDate.get(s.scheduledDate) ?? []), s]);
  const planned = (date: string) => [...(onDate.get(date) ?? [])].sort(byPlace);

  const illness = activeIllness(input.illness);
  const illRules = illness ? dayRules({ today, illness: input.illness }) : undefined;
  const isRest = (s: PlannedSession) => templateById.get(s.templateId)?.type === 'recovery';
  const isWalk = (s: PlannedSession) => { const t = templateById.get(s.templateId); return !!t && isPlainWalk(t); };

  // First the rows per day, also around the week for what enters the strip, and then the strip.
  const ordered = new Map<string, { sessions: PlannedSession[]; order?: DayOrderAdvice }>();
  const orderedOn = (date: string) => {
    const was = ordered.get(date);
    if (was) return was;
    const rows = planned(date);
    // The next day comes from the whole plan, also after Sunday, for the rule about a hard day tomorrow.
    const order = dayOrder(rows.filter((s) => !logged.has(s.id)), input.sessions.filter((s) => s.scheduledDate === addDays(date, 1)), templateById);
    const out = { sessions: orderDay(rows, order), order };
    ordered.set(date, out);
    return out;
  };

  const buildDay = (date: string): PlanDay => {
    const { sessions, order } = orderedOn(date);
    // Only today gets the illness rule: the illness of today says nothing about another day.
    const allowed = (s: PlannedSession) => {
      if (!illRules || date !== today) return true;
      const t = templateById.get(s.templateId);
      return !!t && illRules.ok({ date, step: 'do', template: t });
    };
    const primary = sessions.find((s) => !isRest(s) && !logged.has(s.id) && s.status !== 'skipped' && allowed(s));
    const rest = primary ? undefined : sessions.find((s) => isRest(s) && s.status !== 'skipped' && !logged.has(s.id));
    const illHeld = sessions.filter((s) => !isRest(s) && !logged.has(s.id) && s.status !== 'skipped' && !allowed(s));

    // First the rows of this day that were done here or are still open, then what was planned elsewhere and done here.
    const own = sessions.filter((s) => dayOf(s) === date);
    const incoming = all.filter((s) => s.scheduledDate !== date && dayOf(s) === date).sort(byPlace);
    const candidates = [...own, ...incoming];
    const strip = candidates.flatMap((s): StripEntry[] => {
      const template = templateById.get(s.templateId);
      if (!template || template.type === 'recovery' || s.status === 'skipped') return [];
      const plannedOn = plannedOnOtherDay(s, date);
      return [{ session: s, template, done: logged.has(s.id), ...(plannedOn ? { plannedOn } : {}) }];
    });
    const walk = candidates.flatMap((s): StripEntry[] => {
      const template = templateById.get(s.templateId);
      return template && isPlainWalk(template) && s.status !== 'skipped' ? [{ session: s, template, done: logged.has(s.id) }] : [];
    })[0];
    // A walk that was done is the day's mission done; a ticked recovery day is not.
    const allDone = candidates.some((s) => !isRest(s) || (isWalk(s) && logged.has(s.id))) && !primary;
    const anyDone = candidates.some((s) => logged.has(s.id));
    return { date, sessions, order, primary, rest, strip, ...(walk ? { walk } : {}), allDone, anyDone, illHeld };
  };

  const days = weekDates(weekStart).map(buildDay);
  const byDate = new Map(days.map((d) => [d.date, d]));
  return {
    days,
    // A day outside the week, such as the Monday after it, is worked out the same way.
    day: (date) => {
      const was = byDate.get(date);
      if (was) return was;
      const out = buildDay(date);
      byDate.set(date, out);
      return out;
    },
  };
}

/** The second line of a rest day in Week without a training. */
export const REST_ROW_QUIET = 'bewust herstel';
