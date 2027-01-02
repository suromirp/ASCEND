// Whether the calendar still fits after a scheduling setting changed. A stricter setting moves only the sessions
// that overflow, within their own week, and a session without a valid day stays and is reported, never removed. A
// looser setting may offer a session of this or the next week an earlier day, closer to the day it was meant for.
// Everything here is a proposal.

import type { PlannedSession, SessionTemplate, SessionLog } from '../../models/training';
import type { Program } from '../../models/program';
import type { DailyTimeBudget, TrainingStrategyProfile, Weekday } from '../../models/goalEngineConfig';
import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import { findHeavyConflict, respectsHeavySpacing } from './scheduler';
import { dayHasRoomFor, dayHasTime } from './scheduleProposals';
import { hasRole } from './templateRoles';
import { committedWeekStartDates } from './planningHorizon';
import { compareRotation, interchangeKey } from '../forge/session/rotationOrder';
import { searchWeeklyPlacement, type PlacementRequest, type WeeklyPlacementResult } from './candidatePlacement';
import { addDays, formatDateNL, formatWeekdayDayMonthNL, weekDates, weekdayLongNL, weekdayInTextNL } from '../../utils/dates';
import { makeId } from '../../utils/id';

export interface ScheduleFitInputs {
  plannedSessions: PlannedSession[];
  templates: SessionTemplate[];
  sessionLogs: SessionLog[];
  program: Program | null | undefined;
  dailyTimeBudget: Partial<Record<Weekday, DailyTimeBudget>> | undefined;
  sameDayPairingPreference: TrainingStrategyProfile['sameDayPairingPreference'];
  asOf: string;
  // Shown to the user, such as "Trainingstijd per dag".
  settingLabel: string;
  // The rest day from the settings, 1 to 5 with Monday as 1. Another free day is tried first. Absent means no
  // preference.
  restDay?: number;
}

export interface ScheduleFitResult {
  proposal: PlanChangeProposal;
  // Names of the templates that no longer fit anywhere in their week.
  stuck: string[];
  // Something in the text you have to see before you agree: a training without a day, or one on your rest day.
  warns: boolean;
}

/**
 * The rest days of a week: the day of the setting and every day with a rest row. The search sees such a day as
 * empty, so without this it would weigh it as a normal free day. A plain walk does not make a day a rest day.
 */
export function restDatesOfWeek(weekStart: string, restDay: number | undefined, week: readonly PlannedSession[], templateById: ReadonlyMap<string, SessionTemplate>): Set<string> {
  const dates = new Set<string>();
  if (restDay !== undefined && restDay >= 1 && restDay <= 7) dates.add(weekDates(weekStart)[restDay - 1]);
  for (const s of week) {
    const t = templateById.get(s.templateId);
    if (t?.type === 'recovery' && !hasRole(t, 'plain_walk')) dates.add(s.scheduledDate);
  }
  return dates;
}

/**
 * Another free day first, and the rest day only when there is none without breaking a rule. `search` gets whether
 * the rest days may be used.
 */
export function searchRestDayLast(restDates: ReadonlySet<string>, search: (withRestDay: boolean) => WeeklyPlacementResult): WeeklyPlacementResult {
  const result = search(false);
  if (restDates.size === 0 || result.status === 'clean') return result;
  const withRest = search(true);
  return result.status === 'unplaceable' || result.status === 'search-limited' || withRest.status === 'clean' ? withRest : result;
}

export function computeScheduleFit(inputs: ScheduleFitInputs): ScheduleFitResult {
  const { plannedSessions, templates, sessionLogs, program, dailyTimeBudget, sameDayPairingPreference, asOf, settingLabel, restDay } = inputs;
  const templateById = new Map(templates.map((t) => [t.id, t]));
  const logged = new Set(sessionLogs.map((l) => l.plannedSessionId).filter(Boolean));
  // What you put on its day yourself stays there; the other training of that day gives way.
  const movable = (s: PlannedSession) => s.status !== 'skipped' && s.scheduledDate >= asOf && !logged.has(s.id) && s.lock?.by !== 'user';

  const items: PlanChangeItem[] = [];
  const stuck: string[] = [];
  const stuckBySpacing = new Set<string>();
  const restDayNotes: string[] = [];
  const weekStarts = [...new Set(plannedSessions.filter(movable).map((s) => s.weekStartDate))].sort();

  for (const weekStart of weekStarts) {
    let week = plannedSessions.filter((s) => s.weekStartDate === weekStart && s.status !== 'skipped');
    const byDate = new Map<string, PlannedSession[]>();
    for (const s of week) byDate.set(s.scheduledDate, [...(byDate.get(s.scheduledDate) ?? []), s]);

    // Rebuilds each day in its existing order; what no longer has room overflows.
    const overflow: PlannedSession[] = [];
    for (const [date, daySessions] of [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      if (daySessions.length < 2) continue;
      const kept: PlannedSession[] = [];
      for (const s of [...daySessions].sort((a, b) => Number(movable(a)) - Number(movable(b)) || a.order - b.order)) {
        const template = templateById.get(s.templateId);
        if (!template || kept.length === 0 || !movable(s)) { kept.push(s); continue; }
        // Passes the whole week, because with minutes off a second training depends on free days elsewhere in the
        // week.
        if (dayHasTime(date, template, [...kept, ...week.filter((w) => w.scheduledDate !== date)], templateById, program, dailyTimeBudget, sameDayPairingPreference, asOf)) kept.push(s);
        else overflow.push(s);
      }
    }

    for (const s of overflow) {
      const template = templateById.get(s.templateId);
      if (!template) continue;
      const fixed = week.filter((w) => w.id !== s.id);
      const toPlace: PlacementRequest[] = [{ template, source: 'cascade', sessionId: s.id }];
      const restDates = restDatesOfWeek(weekStart, restDay, plannedSessions.filter((p) => p.weekStartDate === weekStart), templateById);
      const search = (withRestDay: boolean) => {
        const provider = (t: SessionTemplate, tentative: { sessionOrDraft: string; date: string }[]) => {
          const tentativeSessions: PlannedSession[] = tentative.map((p, i) => ({ id: p.sessionOrDraft, templateId: t.id, scheduledDate: p.date, weekStartDate: weekStart, status: 'planned' as const, order: 1000 + i }));
          return weekDates(weekStart).filter(
            (d) => d >= asOf && d !== s.scheduledDate && (withRestDay || !restDates.has(d))
              && dayHasRoomFor(d, t, [...fixed, ...tentativeSessions], templateById, program, dailyTimeBudget, sameDayPairingPreference, asOf)
              // The same 48 hours as the week check, also for the upper body. Otherwise that check moves another
              // training after "Akkoord", outside what the sheet showed.
              && respectsHeavySpacing(d, t, [...fixed, ...tentativeSessions], templateById, sessionLogs, s.id),
          );
        };
        return searchWeeklyPlacement(toPlace, fixed, provider, templateById, sessionLogs, new Map());
      };
      const result = searchRestDayLast(restDates, search);
      const newDate = result.status === 'clean' || result.status === 'compromised' ? result.bestFound.placements[0]?.date : undefined;
      // Days with room that fail only on the 48 hours: the proposal names them, so the choice is not silent.
      const tooClose = weekDates(weekStart)
        .filter((d) => d >= asOf && d !== s.scheduledDate && d !== newDate && !restDates.has(d) && dayHasRoomFor(d, template, fixed, templateById, program, dailyTimeBudget, sameDayPairingPreference, asOf))
        .map((d) => ({ date: d, near: findHeavyConflict(s.id, template, d, fixed, templateById, sessionLogs) }))
        .filter((x): x is { date: string; near: PlannedSession } => !!x.near);
      if (!newDate) {
        stuck.push(template.name);
        if (tooClose.length > 0) stuckBySpacing.add(template.name);
        continue;
      }
      if (restDates.has(newDate)) {
        const nearName = (x: { near: PlannedSession }) => templateById.get(x.near.templateId)?.name ?? 'een andere training';
        const why = tooClose.length > 0
          ? `${tooClose.map((x) => `${weekdayLongNL(x.date)} ligt te dicht op ${nearName(x)} (${weekdayLongNL(x.near.scheduledDate)})`).join(', ')} voor dezelfde spieren, je lege dag is de enige dag die past.`
          : 'er is geen andere dag met ruimte.';
        restDayNotes.push(`${template.name} gaat naar je lege dag (${formatWeekdayDayMonthNL(newDate)}): ${why}`);
      }
      items.push({
        plannedSessionId: s.id,
        action: 'move',
        fromDate: s.scheduledDate,
        toDate: newDate,
        reason: `Past niet meer op dezelfde dag met de nieuwe instelling "${settingLabel}".`,
        generatedBy: ['engine/scheduleFit.ts#computeScheduleFit'],
      });
      week = week.map((w) => (w.id === s.id ? { ...w, scheduledDate: newDate } : w));
    }
  }

  // When a setting makes room, sessions go back toward the day they were meant for.
  let current = plannedSessions.map((s) => {
    const moved = items.find((i) => i.plannedSessionId === s.id);
    return moved?.toDate ? { ...s, scheduledDate: moved.toDate } : s;
  });
  const overflowIds = new Set(items.map((i) => i.plannedSessionId));
  let pulledBack = 0;
  for (const weekStart of committedWeekStartDates(asOf)) {
    const candidates = current
      .filter((s) => s.weekStartDate === weekStart && movable(s) && !overflowIds.has(s.id))
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order);
    for (const candidate of candidates) {
      const session = current.find((s) => s.id === candidate.id)!;
      const template = templateById.get(session.templateId);
      if (!template) continue;
      const defaultDate = template.defaultDayOfWeek ? addDays(weekStart, template.defaultDayOfWeek - 1) : undefined;
      const intended = [defaultDate, session.movedFromDate].filter((d): d is string => !!d && weekDates(weekStart).includes(d)).sort()[0];
      if (!intended || intended >= session.scheduledDate) continue;
      const week = current.filter((s) => s.weekStartDate === weekStart && s.status !== 'skipped' && s.id !== session.id);
      const nearby = current.filter((s) => s.status !== 'skipped' && s.id !== session.id);
      // Pulling back is never necessary, so a normal training does not take the rest day for it.
      const restDates = template.type === 'recovery' ? new Set<string>() : restDatesOfWeek(weekStart, restDay, current.filter((s) => s.weekStartDate === weekStart), templateById);
      const target = weekDates(weekStart).find((d) =>
        d >= asOf && d >= intended && d < session.scheduledDate && !restDates.has(d)
        && dayHasRoomFor(d, template, week, templateById, program, dailyTimeBudget, sameDayPairingPreference, asOf)
        && !findHeavyConflict(session.id, template, d, nearby, templateById, sessionLogs)
        // Never ahead of a sibling that comes first: "Bovenlichaam A" stays before B.
        && !week.some((o) => {
          const ot = templateById.get(o.templateId);
          return ot && interchangeKey(ot) === interchangeKey(template) && compareRotation(ot, template) < 0 && o.scheduledDate >= d;
        }),
      );
      if (!target) continue;
      items.push({
        plannedSessionId: session.id,
        action: 'move',
        fromDate: session.scheduledDate,
        toDate: target,
        reason: `Er is nu ruimte op ${weekdayInTextNL(target)} ${formatDateNL(target)}: ${template.name} kan eerder in de week, dichter bij de dag waarvoor hij bedoeld is.`,
        generatedBy: ['engine/scheduleFit.ts#computeScheduleFit'],
      });
      current = current.map((s) => (s.id === session.id ? { ...s, scheduledDate: target } : s));
      pulledBack++;
    }
  }

  const stuckNames = [...new Set(stuck)].join(', ');
  // Says which of the two it is: no free day, or only days too close to a heavy training for the same muscles.
  const stuckWhy = stuck.every((name) => stuckBySpacing.has(name))
    ? 'geen andere dag die past: de vrije dagen liggen te dicht op een zware training voor dezelfde spieren'
    : stuck.some((name) => stuckBySpacing.has(name))
      ? 'geen andere dag die past: geen dag vrij, of te dicht op een zware training voor dezelfde spieren'
      : 'geen andere dag vrij';
  const stuckNote = stuck.length > 0 ? ` Voor ${stuckNames} is in die week ${stuckWhy}, dus die blijft staan waar hij staat. Verplaats hem zelf als je wilt.` : '';
  const restDayNote = restDayNotes.length > 0 ? ` ${restDayNotes.join(' ')}` : '';
  return {
    stuck,
    warns: stuck.length > 0 || restDayNotes.length > 0,
    proposal: {
      id: makeId('planchange'),
      trigger: 'availability_changed',
      issue: `Instelling gewijzigd: ${settingLabel}`,
      changes: items,
      alternatives: [],
      consequences: items.length > 0
        ? [
          items.length > pulledBack ? `Sessies die niet meer samen op een dag passen, schuiven binnen hun eigen week op.${restDayNote}` : '',
          pulledBack > 0 ? `Er is ruimte vrijgekomen: ${pulledBack === 1 ? 'een sessie kan' : `${pulledBack} sessies kunnen`} eerder in de week, dichter bij de bedoelde dag.` : '',
          // Also when only a pull back moves something, because what stays belongs in the proposal.
          stuckNote.trim(),
        ].filter(Boolean).join(' ')
        : stuck.length > 0
          ? `Nieuwe planning gebruikt de nieuwe instelling.${stuckNote}`
          : 'Je huidige planning past al binnen de nieuwe instelling. Nieuwe planning gebruikt hem vanaf nu.',
      explanation: `Gewijzigd in Instellingen: ${settingLabel}.`,
      createdAt: new Date().toISOString(),
    },
  };
}

/** Takes the coming sessions of a sport off the calendar. Only for when the user asks to apply it now. */
export function computeSportDisableProposal(
  isSessionOfSport: (s: PlannedSession) => boolean,
  sportLabel: string,
  plannedSessions: PlannedSession[],
  sessionLogs: SessionLog[],
  asOf: string,
): PlanChangeProposal {
  const logged = new Set(sessionLogs.map((l) => l.plannedSessionId).filter(Boolean));
  const items: PlanChangeItem[] = plannedSessions
    .filter((s) => s.status !== 'skipped' && s.scheduledDate >= asOf && !logged.has(s.id) && isSessionOfSport(s))
    .map((s) => ({
      plannedSessionId: s.id,
      action: 'remove' as const,
      reason: `${sportLabel} staat uit in Instellingen, Mijn week.`,
      generatedBy: ['engine/scheduleFit.ts#computeSportDisableProposal'],
    }));
  return {
    id: makeId('planchange'),
    trigger: 'strategy_changed',
    issue: `${sportLabel} uitgezet`,
    changes: items,
    alternatives: [],
    consequences: items.length > 0 ? `${items.length} geplande ${items.length === 1 ? 'training vervalt' : 'trainingen vervallen'} (${sportLabel.toLowerCase()}). Loggen kan altijd.` : `Er stond niets meer gepland (${sportLabel.toLowerCase()}).`,
    explanation: `${sportLabel} uitgezet in Instellingen, Mijn week.`,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Puts the sessions of a sport back on their usual day, only where that day has room. A sport without a fixed day
 * has nothing to put back, and the caller must say so.
 */
export function computeSportEnableProposal(
  sportTemplates: SessionTemplate[],
  sportLabel: string,
  plannedSessions: PlannedSession[],
  allTemplates: SessionTemplate[],
  program: Program | null | undefined,
  dailyTimeBudget: Partial<Record<Weekday, DailyTimeBudget>> | undefined,
  sameDayPairingPreference: TrainingStrategyProfile['sameDayPairingPreference'],
  asOf: string,
): { proposal: PlanChangeProposal; noRoom: number } {
  const templateById = new Map(allTemplates.map((t) => [t.id, t]));
  const patterned = sportTemplates.filter((t) => t.defaultDayOfWeek);
  const weekStarts = [...new Set(plannedSessions.filter((s) => s.scheduledDate >= asOf).map((s) => s.weekStartDate))].sort();
  const items: PlanChangeItem[] = [];
  let noRoom = 0;
  for (const weekStart of weekStarts) {
    const week = plannedSessions.filter((s) => s.weekStartDate === weekStart && s.status !== 'skipped');
    const added: PlannedSession[] = [];
    for (const t of patterned) {
      if (week.some((s) => s.templateId === t.id)) continue;
      const date = weekDates(weekStart)[(t.defaultDayOfWeek as number) - 1];
      if (date < asOf) continue;
      if (!dayHasRoomFor(date, t, [...week, ...added], templateById, program, dailyTimeBudget, sameDayPairingPreference, asOf)) {
        noRoom += 1;
        continue;
      }
      added.push({ id: `draft:${weekStart}:${t.id}`, templateId: t.id, scheduledDate: date, weekStartDate: weekStart, status: 'planned', order: 99 });
      items.push({
        action: 'add',
        newSessionDraft: { templateId: t.id, scheduledDate: date, weekStartDate: weekStart },
        reason: `${sportLabel} staat weer aan in Instellingen, Mijn week.`,
        generatedBy: ['engine/scheduleFit.ts#computeSportEnableProposal'],
      });
    }
  }
  const noRoomNote = noRoom > 0 ? ` In ${noRoom} ${noRoom === 1 ? 'week' : 'weken'} zat die dag al vol, daar is niets toegevoegd.` : '';
  return {
    noRoom,
    proposal: {
      id: makeId('planchange'),
      trigger: 'strategy_changed',
      issue: `${sportLabel} weer aangezet`,
      changes: items,
      alternatives: [],
      consequences: items.length > 0
        ? `${sportLabel} komt terug op de vaste dagen in de komende weken.${noRoomNote}`
        : noRoom > 0
          ? `Er is niets toegevoegd: op die dag staat al een andere sessie en er is geen ruimte voor een tweede. Kies een andere dag, of geef die dag meer tijd bij Trainingstijd per dag.`
          : `Er hoeft niets bij: ${sportLabel.toLowerCase()} staat al op de planning.`,
      explanation: `${sportLabel} aangezet in Instellingen, Mijn week.`,
      createdAt: new Date().toISOString(),
    },
  };
}
