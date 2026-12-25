// Which free day serves as your rest this week when a training stands on your fixed rest day. Display only: nothing
// moves and nothing is stored. Without a free day this gives nothing, and the week check (REST-DAY) speaks. This is
// about the days of one week; `restDayRhythm` is about the fixed rest day.

import { isRestTemplate } from '../history/sports';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { LeavePeriod } from '../../models/leave';
import { addDays, mondayOfWeek, weekdayLongNL } from '../../utils/dates';
import { freeDaysOfWeek } from './weekValidator';
import { leaveDays, leaveLabelOn } from './leave';
import { isHardRun, isLegHeavyTemplate } from '../planning/scheduler';
import { hasRole } from '../planning/templateRoles';

export interface RestDayThisWeekInput {
  // Any day of the week.
  anyDay: string;
  // 1 (Monday) to 7 (Sunday).
  restDay?: number;
  sessions: PlannedSession[];
  logs: SessionLog[];
  templateById: Map<string, SessionTemplate>;
  today: string;
  leave?: LeavePeriod[];
}

export interface RestDayThisWeek {
  // The day that is your rest day this week.
  date: string;
  // Your fixed rest day in that week.
  fixedDay: string;
  // For example "je rustdag op maandag is bezet".
  reason: string;
}

// Heavy here is a heavy leg day, a hard run (also a test or race) or a long training.
const isHeavyDay = (t: SessionTemplate) => t.type !== 'recovery' && (isLegHeavyTemplate(t) || isHardRun(t) || hasRole(t, 'long'));

export function restDayThisWeek(input: RestDayThisWeekInput): RestDayThisWeek | null {
  const { restDay, sessions, logs, templateById, today } = input;
  if (!restDay) return null;
  const monday = mondayOfWeek(input.anyDay);
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const fixedDay = week[restDay - 1];
  const free = freeDaysOfWeek(monday, sessions, logs, templateById);
  // The fixed rest day is free, so it simply is the rest day.
  if (free.includes(fixedDay)) return null;
  const isRecovery = (templateId: string) => isRestTemplate(templateById.get(templateId));
  const inWeek = (d: string) => d >= week[0] && d <= week[6];
  // The rest of this week already stands somewhere.
  if (sessions.some((s) => s.status !== 'skipped' && inWeek(s.scheduledDate) && isRecovery(s.templateId))) return null;
  if (logs.some((l) => inWeek(l.completedDate) && isRecovery(l.templateId))) return null;
  // A holiday without training is already rest.
  const leave = leaveDays(input.leave);
  if (free.some((d) => leave.get(d)?.kind === 'off')) return null;
  // An empty day has no row, not even a skipped one, nothing done and no band.
  const empty = free.filter((d) => !sessions.some((s) => s.scheduledDate === d) && !logs.some((l) => l.completedDate === d) && !leaveLabelOn(d, input.leave));
  if (empty.length === 0) return null;
  // What you did counts on the day of doing and what is still to come on its planned day. A missed training does not
  // count.
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  const heavyOn = (d: string) =>
    logs.some((l) => l.completedDate === d && !!templateById.get(l.templateId) && isHeavyDay(templateById.get(l.templateId)!))
    || (d >= today && sessions.some((s) => s.scheduledDate === d && s.status !== 'skipped' && !logged.has(s.id) && !!templateById.get(s.templateId) && isHeavyDay(templateById.get(s.templateId)!)));
  const date = empty.find((d) => !heavyOn(addDays(d, 1))) ?? empty[0];
  return { date, fixedDay, reason: `je rustdag op ${weekdayLongNL(fixedDay)} is bezet` };
}
