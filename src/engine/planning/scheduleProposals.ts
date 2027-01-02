// The proposals that put a planned session on another day, back on the plan, or let it go. The rules between two
// sessions are in the scheduler; nothing here writes to the planning.

import type { PlannedSession, SessionTemplate, SessionLog } from '../../models/training';
import type { Program } from '../../models/program';
import type { DailyTimeBudget, TrainingStrategyProfile, Weekday } from '../../models/goalEngineConfig';
import { addDays, mondayOfWeek, todayISO, weekDates, weekdayOf } from '../../utils/dates';
import { resolveEffectiveFullDuration } from './substitutions';
import { searchWeeklyPlacement, type PlacementRequest, type WeekPlacementCandidate } from './candidatePlacement';
import { hasCountedBudget, isMinutesOff } from '../week/timeBudget';
import { isPlanLeaveDay, isTrekWalk, needsYourLock } from '../week/leave';
import { dayTakes } from '../week/openDays';
import { HEAVY_AXIS_LABEL, sharedHeavyAxes, respectsHeavySpacing, isTestLike, isLooseLogSession, findHeavyConflicts } from './scheduler';

export interface ScheduleChange {
  sessionId: string;
  templateId: string;
  templateName: string;
  fromDate: string;
  toDate: string;
  // A skipped training that comes back. Without this a change to the same date means a skip.
  restore?: boolean;
}

export interface ScheduleProposal {
  changes: ScheduleChange[];
  reason: string;
  resolved: boolean;
  // The candidates for the week that were not chosen. Absent when nothing had to move or none survived.
  alternatives?: WeekPlacementCandidate[];
  // The clash in one short sentence, for a sheet that also gives a reason of its own for the day.
  short?: string;
  // The same for a clash that stays or that pushes another training aside, beside the question about the same training
  // twice in a week. Apart from `short`, which also replaces the reason on a day that asks.
  brief?: string;
  // Asks a question with these two buttons instead of "Akkoord".
  confirm?: { yes: string; no: string };
  // Two trainings that trade days: always exactly two changes, written together or not at all.
  swap?: true;
}

function templateName(templates: Map<string, SessionTemplate>, id: string): string {
  return templates.get(id)?.name ?? id;
}

/**
 * ASCEND_HEURISTIC(TIME-BUDGET-SCHEDULING): whether the day has time left for one more session. The pairing
 * preference goes first and the time budget second. Recovery is not judged here: callers must check the spacing
 * themselves.
 * Without a budget for the weekday no limit is made up: then a day has room only when it is empty.
 */
export function dayHasTime(
  date: string,
  candidateTemplate: SessionTemplate,
  weekSessions: PlannedSession[],
  templateById: Map<string, SessionTemplate>,
  program: Program | null | undefined,
  dailyTimeBudget: Partial<Record<Weekday, DailyTimeBudget>> | undefined,
  sameDayPairingPreference: TrainingStrategyProfile['sameDayPairingPreference'] = 'automatic',
  // Only with the minutes off: a free day before today is no way out any more.
  asOf?: string,
): boolean {
  // You are away then, and the day is empty for that reason.
  if (program?.trekDays?.includes(date)) return false;
  const existing = weekSessions.filter((s) => s.status !== 'skipped' && s.scheduledDate === date);

  if (sameDayPairingPreference === 'never') {
    return existing.length === 0;
  }

  const budget = dailyTimeBudget?.[weekdayOf(date)];
  if (!budget) {
    return existing.length === 0;
  }

  // The minutes are off, so they do not count. A second training is allowed only when the week has no other free
  // training day, and never a third.
  if (isMinutesOff(budget)) {
    if (existing.length === 0) return true;
    if (existing.length >= 2) return false;
    return !weekDates(mondayOfWeek(date)).some((d) =>
      d !== date
      && (asOf === undefined || d >= asOf)
      && dailyTimeBudget?.[weekdayOf(d)] !== undefined
      && !weekSessions.some((s) => s.status !== 'skipped' && s.scheduledDate === d),
    );
  }

  const existingMinutes = existing.reduce((sum, s) => {
    const template = templateById.get(s.templateId);
    return template ? sum + resolveEffectiveFullDuration(template, date, program) : sum;
  }, 0);
  const candidateMinutes = resolveEffectiveFullDuration(candidateTemplate, date, program);
  const totalMinutes = existingMinutes + candidateMinutes;

  if (budget.hardMaximumMinutes !== undefined && totalMinutes > budget.hardMaximumMinutes) {
    return false;
  }

  // 'only_if_useful' stays inside the preferred minutes without the flexible margin, because it means pairing only
  // when there is no better option.
  const ceiling = sameDayPairingPreference === 'only_if_useful' && existing.length > 0
    ? budget.preferredMinutes
    : budget.preferredMinutes + budget.softFlexMinutes;
  return totalMinutes <= ceiling;
}

/** Whether the planning may put this training there: a day you train on, with time left. */
export function dayHasRoomFor(...args: Parameters<typeof dayHasTime>): boolean {
  return dayTakes(args[0], args[1]) && dayHasTime(...args);
}

const closeTo = (name: string) => `Dicht op ${name}, liefst 48 uur ertussen.`;

/**
 * Moves a session and shifts the heavy sessions it then clashes with, within the same week. Only a proposal:
 * nothing changes here. Without a budget the search uses empty days only.
 */
export function proposeMove(
  weekSessions: PlannedSession[],
  templates: SessionTemplate[],
  sessionId: string,
  targetDate: string,
  recentLogs: SessionLog[] = [],
  program?: Program | null,
  dailyTimeBudget?: Partial<Record<Weekday, DailyTimeBudget>>,
  sameDayPairingPreference?: TrainingStrategyProfile['sameDayPairingPreference'],
  // Days before this are history: nothing is moved onto them, and what lies there or is logged stays.
  asOf: string = todayISO(),
): ScheduleProposal {
  const templateMap = new Map(templates.map((t) => [t.id, t]));
  const session = weekSessions.find((s) => s.id === sessionId);
  if (!session) return { changes: [], reason: 'Sessie niet gevonden.', resolved: false };

  const changes: ScheduleChange[] = [
    {
      sessionId: session.id,
      templateId: session.templateId,
      templateName: templateName(templateMap, session.templateId),
      fromDate: session.scheduledDate,
      toDate: targetDate,
    },
  ];

  const simulated = weekSessions.map((s) => (s.id === sessionId ? { ...s, scheduledDate: targetDate } : s));

  const movedTemplate = templateMap.get(session.templateId);
  if (!movedTemplate) return { changes, reason: 'Geen conflicten gevonden.', resolved: true };
  // Every clash around the new day, because the session can land between two others.
  // A walk of a trek stays on its day. On the trek and the light days around it the question of that day already says so.
  const conflicts = findHeavyConflicts(sessionId, movedTemplate, targetDate, simulated, templateMap, recentLogs).filter((c) => !isTrekWalk(c) || !needsYourLock(targetDate, true));
  if (conflicts.length === 0) {
    return { changes, reason: 'Geen conflicten gevonden.', resolved: true };
  }

  const musclesWith = (other: PlannedSession) => {
    const t = templateMap.get(other.templateId);
    return t ? sharedHeavyAxes(movedTemplate, t).map((axis) => HEAVY_AXIS_LABEL[axis]).join(' en ') : '';
  };

  const history = conflicts.find((c) => c.scheduledDate < asOf || isLooseLogSession(c.id) || recentLogs.some((l) => l.plannedSessionId === c.id));
  if (history) {
    // "Al geweest" only when the day has passed: a training of today or later can already be logged.
    const past = history.scheduledDate < asOf;
    const name = templateName(templateMap, history.templateId);
    return {
      changes,
      reason: `Let op: dit valt dicht op ${name}, ook zwaar voor ${musclesWith(history)}. ${past ? 'Die is al geweest' : 'Die heb je al gedaan'}, dus die blijft staan. Liefst ongeveer 48 uur ertussen.`,
      short: closeTo(name),
      resolved: false,
    };
  }

  const walk = conflicts.find(isTrekWalk);
  if (walk) return { changes, reason: closeTo(templateName(templateMap, walk.templateId)), resolved: false };

  // The 48 hours are a hard filter, checked against the week as it will look, including every session that already
  // shifted.
  const monday = mondayOfWeek(targetDate);
  let working = simulated;
  let compromisedNote: string | undefined;
  let alternatives: WeekPlacementCandidate[] | undefined;
  for (const conflicting of conflicts) {
    const conflictingTemplate = templateMap.get(conflicting.templateId);
    if (!conflictingTemplate) return { changes, reason: unresolvedReason(conflicting), brief: closeTo(templateName(templateMap, conflicting.templateId)), resolved: false };
    const fixed = working.filter((s) => s.id !== conflicting.id);
    const hardValidDatesProvider = (template: SessionTemplate, tentativePlacements: { sessionOrDraft: string; date: string }[]) => {
      const tentativeAsSessions: PlannedSession[] = tentativePlacements.map((p, i) => ({
        id: p.sessionOrDraft,
        templateId: template.id,
        scheduledDate: p.date,
        weekStartDate: monday,
        status: 'planned' as const,
        order: 1000 + i,
      }));
      const context = [...fixed, ...tentativeAsSessions];
      return weekDates(monday).filter(
        (d) =>
          d !== conflicting.scheduledDate &&
          d >= asOf &&
          // You chose the day of the training you move. What shifts along never lands on your holiday.
          !isPlanLeaveDay(d) &&
          dayHasRoomFor(d, template, context, templateMap, program, dailyTimeBudget, sameDayPairingPreference, asOf) &&
          respectsHeavySpacing(d, template, context, templateMap, recentLogs, conflicting.id),
      );
    };
    const toPlace: PlacementRequest[] = [{ template: conflictingTemplate, source: 'cascade', sessionId: conflicting.id }];
    const result = searchWeeklyPlacement(toPlace, fixed, hardValidDatesProvider, templateMap, recentLogs, new Map());
    const newSpot = result.status === 'clean' || result.status === 'compromised' ? result.bestFound.placements[0]?.date : undefined;
    if (!newSpot) return { changes, reason: unresolvedReason(conflicting), brief: closeTo(templateName(templateMap, conflicting.templateId)), resolved: false };
    if (result.status === 'compromised') compromisedNote ??= result.compromisedReason;
    if (result.status === 'clean' || result.status === 'compromised') alternatives ??= result.alternatives;
    changes.push({
      sessionId: conflicting.id,
      templateId: conflicting.templateId,
      templateName: templateName(templateMap, conflicting.templateId),
      fromDate: conflicting.scheduledDate,
      toDate: newSpot,
    });
    working = working.map((s) => (s.id === conflicting.id ? { ...s, scheduledDate: newSpot } : s));
  }

  const names = conflicts.map((c) => templateName(templateMap, c.templateId)).join(' en ');
  const reason = compromisedNote
    ? `Let op: ${compromisedNote} ${names} ${conflicts.length === 1 ? 'schuift' : 'schuiven'} op naar de minst slechte optie.`
    : `Zware training voor ${musclesWith(conflicts[0])} hoort ongeveer 48 uur uit elkaar te liggen: ${names} ${conflicts.length === 1 ? 'schuift' : 'schuiven'} op.`;
  // What moves is the last sentence of that reason.
  const brief = compromisedNote ? reason.slice(reason.lastIndexOf(names)) : undefined;
  return { changes, reason, ...(brief ? { brief } : {}), resolved: true, alternatives };

  function unresolvedReason(conflicting: PlannedSession): string {
    const keys = Object.keys(dailyTimeBudget ?? {});
    const advice = keys.length === 0
      ? 'Zonder ingestelde trainingstijd staat er hoogstens één training per dag; stel bij Instellingen, Mijn week, Trainingstijd per dag in hoeveel tijd je hebt, dan mogen er twee op een dag.'
      : !hasCountedBudget(dailyTimeBudget)
        ? 'Trainingstijd per dag staat uit: een tweede training op een dag mag alleen als er geen andere vrije dag in de week is. Verplaats hem zelf of zet de trainingstijd weer aan.'
        : 'Geef een dag meer tijd bij Instellingen, Mijn week, Trainingstijd per dag, of verplaats hem zelf.';
    return `Let op: ${templateName(templateMap, conflicting.templateId)} valt nu binnen de hersteltijd van een andere zware sessie voor ${musclesWith(conflicting)} (ongeveer 48 uur). Deze week is er geen dag met genoeg trainingstijd over om hem heen te schuiven. ${advice}`;
  }
}

/**
 * "Toch doen": puts a skipped training back on its own day, with the same proposal as a move when it clashes. A day
 * that has passed cannot come back.
 */
export function proposeBackOnPlan(
  weekSessions: PlannedSession[],
  templates: SessionTemplate[],
  sessionId: string,
  recentLogs: SessionLog[] = [],
  program?: Program | null,
  dailyTimeBudget?: Partial<Record<Weekday, DailyTimeBudget>>,
  sameDayPairingPreference?: TrainingStrategyProfile['sameDayPairingPreference'],
  asOf: string = todayISO(),
): ScheduleProposal {
  const session = weekSessions.find((s) => s.id === sessionId);
  if (!session || session.status !== 'skipped') return { changes: [], reason: 'Sessie niet gevonden.', resolved: false };
  if (session.scheduledDate < asOf) return { changes: [], reason: 'Die dag is al voorbij. Kies een dag die nog komt.', resolved: false };
  const back = weekSessions.map((s) => (s.id === sessionId ? { ...s, status: 'planned' as const } : s));
  const move = proposeMove(back, templates, sessionId, session.scheduledDate, recentLogs, program, dailyTimeBudget, sameDayPairingPreference, asOf);
  const [first, ...rest] = move.changes;
  if (!first) return move;
  const name = first.templateName;
  return {
    ...move,
    changes: [{ ...first, restore: true }, ...rest],
    reason: rest.length === 0 && move.resolved ? `${name} staat weer op de planning.` : move.reason,
  };
}

export function skipSession(session: PlannedSession): PlannedSession {
  return { ...session, status: 'skipped' };
}

/**
 * A skip is a change to the same date, so it goes through the same confirmation as a move instead of happening
 * silently.
 */
export function proposeSkip(session: PlannedSession, templates: SessionTemplate[]): ScheduleProposal {
  const templateMap = new Map(templates.map((t) => [t.id, t]));
  return {
    changes: [{
      sessionId: session.id,
      templateId: session.templateId,
      templateName: templateName(templateMap, session.templateId),
      fromDate: session.scheduledDate,
      toDate: session.scheduledDate,
    }],
    reason: 'De rest van je week blijft staan.',
    resolved: true,
  };
}

// What "Geen tijd vandaag" may do. `isOpen` says which days you train and `stays` which rows may not move. `window:
// 'week'` also tries the earlier days from `asOf`, for a week that is still to come.
// A day next to a test is never chosen. When no day works the session becomes a visible skip.
export interface NoTimeOptions {
  isOpen?: (date: string) => boolean;
  stays?: (session: PlannedSession) => boolean;
  window?: 'later' | 'week';
  asOf?: string;
}

export function proposeNoTimeToday(
  weekSessions: PlannedSession[],
  templates: SessionTemplate[],
  todayDate: string,
  recentLogs: SessionLog[] = [],
  program?: Program | null,
  dailyTimeBudget?: Partial<Record<Weekday, DailyTimeBudget>>,
  sameDayPairingPreference?: TrainingStrategyProfile['sameDayPairingPreference'],
  options: NoTimeOptions = {},
): ScheduleProposal[] {
  const templateById = new Map(templates.map((t) => [t.id, t]));
  const isOpen = options.isOpen ?? (() => true);
  const stays = options.stays ?? (() => false);
  const stayingIds = new Set(weekSessions.filter(stays).map((s) => s.id));
  const todaysSessions = weekSessions.filter((s) => s.scheduledDate === todayDate && s.status !== 'skipped' && !stayingIds.has(s.id));
  const proposals: ScheduleProposal[] = [];
  let working = weekSessions;
  const monday = mondayOfWeek(todayDate);
  const later = weekDates(monday).filter((d) => d > todayDate);
  const earlier = options.window === 'week' ? weekDates(monday).filter((d) => d < todayDate && d >= (options.asOf ?? todayDate)).reverse() : [];
  // From tomorrow, because without time today nothing may shift onto today either. With earlier days it starts at
  // `asOf`, and the check below keeps everything off the closed day.
  const cascadeFrom = earlier.length > 0 ? (options.asOf ?? addDays(todayDate, 1)) : addDays(todayDate, 1);

  for (const session of todaysSessions) {
    const candidateTemplate = templateById.get(session.templateId);
    const hasRoom = (d: string) => !candidateTemplate || dayHasRoomFor(d, candidateTemplate, working, templateById, program, dailyTimeBudget, sameDayPairingPreference, todayDate);
    const nearTest = (d: string) => {
      if (!candidateTemplate) return false;
      const moved = working.map((s) => (s.id === session.id ? { ...s, scheduledDate: d } : s));
      return findHeavyConflicts(session.id, candidateTemplate, d, moved, templateById, recentLogs).some((c) => {
        const t = templateById.get(c.templateId);
        return !!t && isTestLike(t);
      });
    };
    const tryDay = (d: string): ScheduleProposal | undefined => {
      const proposal = proposeMove(working, templates, session.id, d, recentLogs, program, dailyTimeBudget, sameDayPairingPreference, cascadeFrom);
      const fits = proposal.changes.every((c) => c.toDate !== todayDate && isOpen(c.toDate) && (c.sessionId === session.id || !stayingIds.has(c.sessionId)));
      return fits ? proposal : undefined;
    };
    // No fallback to a day next to a test: the spacing rules refuse such a day anyway.
    const candidates = [...later, ...earlier].filter((d) => hasRoom(d) && isOpen(d) && !nearTest(d));
    let chosen: ScheduleProposal | undefined;
    for (const d of candidates) {
      chosen = tryDay(d);
      if (chosen) break;
    }
    if (chosen) {
      const changes = chosen.changes;
      proposals.push(chosen);
      working = working.map((s) => {
        const change = changes.find((c) => c.sessionId === s.id);
        return change ? { ...s, scheduledDate: change.toDate } : s;
      });
    } else {
      proposals.push({
        changes: [{ sessionId: session.id, templateId: session.templateId, templateName: templateName(templateById, session.templateId), fromDate: todayDate, toDate: todayDate }],
        reason: 'Geen vrije dag meer deze week, sessie wordt overgeslagen.',
        resolved: false,
      });
    }
  }
  return proposals;
}
