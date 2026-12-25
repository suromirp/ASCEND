// REST-BACK: a proposal can let the recovery row on your fixed rest day go to make room. When that day is empty again
// later, ASCEND proposes to put the row back. What you skipped yourself stays yours, and a period puts back its own
// rows. There is no rest day after two days without load, and catching up a missed test or key training on that day
// goes first.

import { isRestTemplate } from '../history/sports';
import { mergedGuestIds, toppedUpIds } from '../history/sessionMerge';
import type { Advice } from '../today/adviceEngine';
import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { IllnessEpisode } from '../../models/illness';
import type { LeavePeriod } from '../../models/leave';
import { addDays, daysBetween, formatDateNL, isoWeekday, mondayOfWeek, weekdayLongNL } from '../../utils/dates';
import { makeId } from '../../utils/id';
import { raceDatesOf } from '../goals/raceWindow';
import { dayRules } from './dayRules';
import { hasRole } from '../planning/templateRoles';
import { isKeyFor, type KeyFocus } from '../planning/keySession';
import { hardRunApart } from '../running/hardRunApart';
import { respectsHeavySpacing } from '../planning/scheduler';
import { caughtUpMap } from './catchUp';
import { restDayThisWeek } from './restDayThisWeek';

export const REST_BACK_RULE = 'REST-BACK';

export interface RestBackInput {
  plannedSessions: PlannedSession[];
  logs: SessionLog[];
  templates: SessionTemplate[];
  today: string;
  // 1 (Monday) to 7 (Sunday).
  restDay?: number;
  // The day of your main goal: nothing on it or after it.
  anchor?: string;
  leave?: LeavePeriod[];
  illnessEpisodes?: IllnessEpisode[];
  // The same focus as for catching up. Without it, the long run or the mountain hike is the key session.
  keyFocus?: KeyFocus;
}

/** The recovery rows that a proposal let go on a fixed rest day that is empty again now. */
export function restDaysToBringBack(input: RestBackInput): PlannedSession[] {
  const { plannedSessions, logs, today, restDay } = input;
  if (!restDay) return [];
  const byId = new Map(input.templates.map((t) => [t.id, t]));
  const isRest = (s: PlannedSession) => isRestTemplate(byId.get(s.templateId));
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  // Every day of a period and every day of illness is left out.
  const rules = dayRules({ today, leave: input.leave, illness: input.illnessEpisodes });
  const out: PlannedSession[] = [];
  const seen = new Set<string>();
  for (const s of plannedSessions) {
    const date = s.scheduledDate;
    if (s.status !== 'skipped' || !isRest(s) || s.lock?.by !== 'proposal' || s.leave || s.catchUp) continue;
    if (date < today || logged.has(s.id) || isoWeekday(date) !== restDay || seen.has(date)) continue;
    if ((input.anchor && date >= input.anchor) || !!rules.leaveDay(date) || rules.ill(date)) continue;
    // Empty again: nothing planned that is not skipped, and nothing done on that day.
    if (plannedSessions.some((o) => o.id !== s.id && o.status !== 'skipped' && o.scheduledDate === date)) continue;
    if (logs.some((l) => l.completedDate === date)) continue;
    // The week already has its rest elsewhere, so not a second one.
    const monday = mondayOfWeek(date);
    if (plannedSessions.some((o) => o.id !== s.id && o.status !== 'skipped' && isRest(o) && mondayOfWeek(o.scheduledDate) === monday)) continue;
    // After two days without load, no rest is needed.
    if (!trainedOn(addDays(date, -1), input, byId) && !trainedOn(addDays(date, -2), input, byId)) continue;
    // A missed test or key training that fits on that day goes first.
    if (catchUpFits(date, s, input, byId)) continue;
    seen.add(date);
    out.push(s);
  }
  return out.sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.id.localeCompare(b.id));
}

// Whether a day had load, with the same choice as `dayLoads`: what is done counts on the day of doing, what is still to
// come on its planned day, and nothing that is missed, skipped or rest.
function trainedOn(day: string, input: RestBackInput, byId: Map<string, SessionTemplate>): boolean {
  const logged = new Set(input.logs.map((l) => l.plannedSessionId).filter(Boolean));
  if (input.logs.some((l) => l.completedDate === day && l.type !== 'recovery')) return true;
  return day >= input.today && input.plannedSessions.some((o) => o.scheduledDate === day && o.status !== 'skipped' && !logged.has(o.id) && !!byId.get(o.templateId) && byId.get(o.templateId)!.type !== 'recovery');
}

// A missed test or key training in the seven days before `date` that fits on `date`, with 48 hours between heavy leg
// days and no hard run next to it. Missed means past without a log, or skipped by you. What a proposal or a period let
// go does not count.
function catchUpFits(date: string, rest: PlannedSession, input: RestBackInput, byId: Map<string, SessionTemplate>): boolean {
  const logged = new Set(input.logs.map((l) => l.plannedSessionId).filter(Boolean));
  const caughtUp = caughtUpMap(input.plannedSessions);
  // The training or its sets already come back through a merge or top-up, so it is not caught up as well.
  const merged = mergedGuestIds(input.plannedSessions, logged, input.today);
  const toppedUp = toppedUpIds(input.plannedSessions, logged, input.today);
  const rules = dayRules({ today: input.today, illness: input.illnessEpisodes, races: raceDatesOf(input.plannedSessions, byId) });
  const around = input.plannedSessions.filter((o) => o.id !== rest.id && o.status !== 'skipped' && (o.scheduledDate >= input.today || logged.has(o.id)));
  return input.plannedSessions.some((m) => {
    const t = byId.get(m.templateId);
    if (!t || !(hasRole(t, 'test') || isKeyFor(t, input.keyFocus))) return false;
    if (m.scheduledDate >= date || m.scheduledDate < addDays(date, -7) || logged.has(m.id) || caughtUp.has(m.id) || merged.has(m.id) || toppedUp.has(m.id) || m.leave || m.catchUp) return false;
    if (rules.ill(m.scheduledDate)) return false;
    // From the taper of a race that has been, so it lapsed and there is nothing to catch up.
    if (rules.taperDone(m.scheduledDate)) return false;
    const missed = m.status === 'skipped' ? m.lock?.by === 'user' : m.scheduledDate < input.today;
    if (!missed) return false;
    // The same training done within two days without a link is not missed.
    if (input.logs.some((l) => !l.plannedSessionId && l.templateId === m.templateId && Math.abs(daysBetween(l.completedDate, m.scheduledDate)) <= 2)) return false;
    if (!respectsHeavySpacing(date, t, around.filter((o) => o.id !== m.id), byId, input.logs, m.id)) return false;
    return hasRole(t, 'test') || hardRunApart(date, m, t, { plannedSessions: around, logs: input.logs, asOf: input.today }, byId);
  });
}

// For a name in the middle of a sentence: "Herstelwandeling" becomes "herstelwandeling".
const inSentence = (name: string) => `${name.charAt(0).toLowerCase()}${name.slice(1)}`;

/**
 * Akkoord puts the same row back on its day, planned and without a lock. That is an 'add' that names the skipped
 * row. Liever niet holds per row.
 */
export function restBackAdvice(input: RestBackInput & { on?: boolean }): Advice[] {
  if (input.on === false) return [];
  const byId = new Map(input.templates.map((t) => [t.id, t]));
  return restDaysToBringBack(input).map((s) => {
    const date = s.scheduledDate;
    const weekday = weekdayLongNL(date);
    const Weekday = `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}`;
    // The title and the item name the same row, because the list in the proposal shows that name too.
    const name = inSentence(byId.get(s.templateId)?.name ?? 'Herstel');
    const title = `Je ${name} op ${weekday} kan terug`;
    const lead = `${Weekday} ${formatDateNL(date)} staat weer leeg. Zet je hem terug?`;
    const effect = `Met Akkoord staat de ${name} weer op ${weekday} ${formatDateNL(date)}, zoals je week hem had. Met Liever niet blijft de dag leeg en krijg je er geen vraag meer over.`;
    const why = `Een eerder voorstel liet de ${name} op je vaste rustdag vervallen om plek te maken. Wat daar kwam, staat nu ergens anders, en je trainde de dagen ervoor, dus de dag is weer leeg. Een vaste rustdag in de week kan helpen om fris aan je volgende training te beginnen. Hij komt niet stil terug: alleen jij beslist.`;
    const item: PlanChangeItem = {
      plannedSessionId: s.id, action: 'add', toDate: date,
      newSessionDraft: { templateId: s.templateId, scheduledDate: date, weekStartDate: mondayOfWeek(date) },
      reason: `De dag is weer leeg: je ${name} komt terug.`, generatedBy: ['engine/restDayBack.ts', REST_BACK_RULE],
    };
    const proposal: PlanChangeProposal = {
      id: makeId('planchange'), trigger: 'session_skipped', issue: title, changes: [item], alternatives: [],
      consequences: `De ${name} staat weer op ${weekday} ${formatDateNL(date)}.`, explanation: why, createdAt: new Date().toISOString(),
    };
    return { id: `restback:${s.id}`, trigger: 'plan_update', ruleId: REST_BACK_RULE, title, effect, lead, brief: `${Weekday} ${formatDateNL(date)} staat leeg`, why, priority: 2, proposal };
  });
}

/**
 * An empty day in Week is "Rustdag" on your fixed rest day and otherwise "Vrij". When the rest of that week already
 * stands on another day, the empty fixed rest day is "Vrij" too, so Week does not show rest twice. When the fixed
 * rest day is taken, the day that serves as your rest is "Rustdag deze week"; that needs `extra`. Display only.
 */
export function emptyDayText(
  date: string,
  restDay: number | undefined,
  sessions: PlannedSession[] = [],
  templateById: Map<string, SessionTemplate> = new Map(),
  extra?: { logs: SessionLog[]; today: string; leave?: LeavePeriod[] },
): { rest: boolean; title: string; line: string } {
  const monday = mondayOfWeek(date);
  const restElsewhere = sessions.some((o) => o.status !== 'skipped' && o.scheduledDate !== date && mondayOfWeek(o.scheduledDate) === monday && isRestTemplate(templateById.get(o.templateId)));
  if (restDay && isoWeekday(date) === restDay && !restElsewhere) return { rest: true, title: 'Rustdag', line: 'je vaste rustdag' };
  const thisWeek = extra ? restDayThisWeek({ anyDay: date, restDay, sessions, logs: extra.logs, templateById, today: extra.today, leave: extra.leave }) : null;
  return thisWeek?.date === date
    ? { rest: true, title: 'Rustdag deze week', line: thisWeek.reason }
    : { rest: false, title: 'Vrij', line: 'niets gepland' };
}
