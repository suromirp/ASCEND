// ASCEND — does the existing calendar still fit after a scheduling
// setting changed (daily time budget, "meerdere trainingen op één dag")?
// Fase 2 — production report: changing the pairing preference had no
// visible effect at all. This answers it honestly: a relaxed setting
// changes nothing that's already planned (new planning simply gets the
// extra room); a stricter one can leave days over their new limit, and
// only those overflowing sessions are moved — within their own week, via
// the same Groep C placement search every other move uses, respecting the
// leg-heavy spacing rule. Never removes anything; a session with no valid
// day left stays where it is and is reported, not silently dropped.
//
// The other direction (production feedback: "waarom schuift hij dan niet
// gelijk of geeft hij daar een optie voor?"): when a setting makes room, a
// session in this or next week that sits LATER than the day it was meant
// for (its template's own weekday, or where it was moved from) is offered
// the earliest day back toward it that now has room and keeps the 48-hour
// rule. Only ever proposed, through the same confirm sheet as any other
// change in this or next week.

import type { PlannedSession, SessionTemplate, SessionLog } from '../models/training';
import type { Program } from '../models/program';
import type { DailyTimeBudget, TrainingStrategyProfile, Weekday } from '../models/goalEngineConfig';
import type { PlanChangeItem, PlanChangeProposal } from '../models/planChange';
import { dayHasRoomFor, findHeavyConflict, respectsHeavySpacing } from './scheduler';
import { hasRole } from './templateRoles';
import { committedWeekStartDates } from './planningHorizon';
import { compareRotation, interchangeKey } from './rotationOrder';
import { searchWeeklyPlacement, type PlacementRequest, type WeeklyPlacementResult } from './candidatePlacement';
import { addDays, formatDateNL, formatWeekdayDayMonthNL, weekDates, weekdayLongNL, weekdayShortNL } from '../utils/dates';
import { makeId } from '../utils/id';

export interface ScheduleFitInputs {
  plannedSessions: PlannedSession[];
  templates: SessionTemplate[];
  sessionLogs: SessionLog[];
  program: Program | null | undefined;
  dailyTimeBudget: Partial<Record<Weekday, DailyTimeBudget>> | undefined;
  sameDayPairingPreference: TrainingStrategyProfile['sameDayPairingPreference'];
  asOf: string;
  settingLabel: string; // "Meerdere trainingen op één dag", "Trainingstijd per dag"
  // De rustdag uit Instellingen (1 tot 5, maandag is 1). Een training die van een dag moet verhuizen gaat eerst naar
  // een andere vrije dag, pas daarna naar de rustdag (I-443). Zonder waarde geen voorkeur.
  restDay?: number;
}

export interface ScheduleFitResult {
  proposal: PlanChangeProposal;
  stuck: string[]; // template names that no longer fit anywhere in their week
}

// De rustdagen van een week: de dag van de rustdag-instelling, en elke dag waar een rustrij staat (ook een die ASCEND
// opgaf of die is meegeschoven). Voor de zoekactie is zo'n dag leeg, dus zonder dit weegt hij mee als een gewone vrije dag.
// Een rustrij is een herstelsjabloon (type recovery) zonder de rol plain_walk: de Herstelwandeling wel, een gewone
// Wandeling niet. Een wandeling maakt van een gewone dag geen rustdag (I-445).
export function restDatesOfWeek(weekStart: string, restDay: number | undefined, week: readonly PlannedSession[], templateById: ReadonlyMap<string, SessionTemplate>): Set<string> {
  const dates = new Set<string>();
  if (restDay !== undefined && restDay >= 1 && restDay <= 7) dates.add(weekDates(weekStart)[restDay - 1]);
  for (const s of week) {
    const t = templateById.get(s.templateId);
    if (t?.type === 'recovery' && !hasRole(t, 'plain_walk')) dates.add(s.scheduledDate);
  }
  return dates;
}

// Eerst een andere vrije dag zonder regelbreuk; de rustdag is de uitweg als die er niet is (I-443). `search(false)` laat
// de rustdagen weg, `search(true)` neemt ze mee. Gedeeld door het ontdubbelen en Zoveel keer per week (I-445).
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
  const movable = (s: PlannedSession) => s.status !== 'skipped' && s.scheduledDate >= asOf && !logged.has(s.id);

  const items: PlanChangeItem[] = [];
  const stuck: string[] = [];
  const stuckBySpacing = new Set<string>();
  const restDayNotes: string[] = [];
  const weekStarts = [...new Set(plannedSessions.filter(movable).map((s) => s.weekStartDate))].sort();

  for (const weekStart of weekStarts) {
    let week = plannedSessions.filter((s) => s.weekStartDate === weekStart && s.status !== 'skipped');
    const byDate = new Map<string, PlannedSession[]>();
    for (const s of week) byDate.set(s.scheduledDate, [...(byDate.get(s.scheduledDate) ?? []), s]);

    // Rebuild each day in its existing order; whatever no longer has room
    // under the new setting overflows.
    const overflow: PlannedSession[] = [];
    for (const [date, daySessions] of [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      if (daySessions.length < 2) continue;
      const kept: PlannedSession[] = [];
      for (const s of [...daySessions].sort((a, b) => Number(movable(a)) - Number(movable(b)) || a.order - b.order)) {
        const template = templateById.get(s.templateId);
        if (!template || kept.length === 0 || !movable(s)) { kept.push(s); continue; }
        // De hele week doorgeven, niet alleen deze dag: bij Uit hangt een tweede training af van de vrije dagen elders (I-443).
        if (dayHasRoomFor(date, template, [...kept, ...week.filter((w) => w.scheduledDate !== date)], templateById, program, dailyTimeBudget, sameDayPairingPreference, asOf)) kept.push(s);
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
              // Dezelfde 48 uur als de weekcontrole (LEG-SPACING, ook voor het bovenlichaam): anders zet die na Akkoord
              // nog een training om, buiten het bevestigblad (I-446). Geen dag over: hij blijft staan en komt in `stuck`.
              && respectsHeavySpacing(d, t, [...fixed, ...tentativeSessions], templateById, sessionLogs, s.id),
          );
        };
        return searchWeeklyPlacement(toPlace, fixed, provider, templateById, sessionLogs, new Map());
      };
      const result = searchRestDayLast(restDates, search);
      const newDate = result.status === 'clean' || result.status === 'compromised' ? result.bestFound.placements[0]?.date : undefined;
      // Dagen met ruimte die alleen op de 48 uur afvallen: die noemt het voorstel, zodat de keuze niet stil is.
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
          ? `${tooClose.map((x) => `${weekdayLongNL(x.date)} ligt te dicht op ${nearName(x)} (${weekdayLongNL(x.near.scheduledDate)})`).join(', ')} voor dezelfde spieren, de rustdag is de enige dag die past.`
          : 'er is geen andere dag met ruimte.';
        restDayNotes.push(`${template.name} gaat naar je rustdag (${formatWeekdayDayMonthNL(newDate)}): ${why}`);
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

  // ---- Room freed up: bring sessions back toward their intended day. ----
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
      // Terugtrekken is nooit een noodzaak: een gewone training komt er niet op de rustdag voor terecht.
      const restDates = template.type === 'recovery' ? new Set<string>() : restDatesOfWeek(weekStart, restDay, current.filter((s) => s.weekStartDate === weekStart), templateById);
      const target = weekDates(weekStart).find((d) =>
        d >= asOf && d >= intended && d < session.scheduledDate && !restDates.has(d)
        && dayHasRoomFor(d, template, week, templateById, program, dailyTimeBudget, sameDayPairingPreference, asOf)
        && !findHeavyConflict(session.id, template, d, nearby, templateById, sessionLogs)
        // Never jump ahead of a sibling that comes first (Bovenlichaam A before B).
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
        reason: `Er is nu ruimte op ${weekdayShortNL(target).toLowerCase()} ${formatDateNL(target)}: ${template.name} kan eerder in de week, dichter bij de dag waarvoor hij bedoeld is.`,
        generatedBy: ['engine/scheduleFit.ts#computeScheduleFit'],
      });
      current = current.map((s) => (s.id === session.id ? { ...s, scheduledDate: target } : s));
      pulledBack++;
    }
  }

  const stuckNames = [...new Set(stuck)].join(', ');
  // Geen dag vrij, of alleen dagen te dicht op een zware training voor dezelfde spieren: zeg welke van de twee.
  const stuckWhy = stuck.every((name) => stuckBySpacing.has(name))
    ? 'geen andere dag die past: de vrije dagen liggen te dicht op een zware training voor dezelfde spieren'
    : stuck.some((name) => stuckBySpacing.has(name))
      ? 'geen andere dag die past: geen dag vrij, of te dicht op een zware training voor dezelfde spieren'
      : 'geen andere dag vrij';
  const stuckNote = stuck.length > 0 ? ` Voor ${stuckNames} is in die week ${stuckWhy}, dus die blijft staan waar hij staat. Verplaats hem zelf als je wilt.` : '';
  const restDayNote = restDayNotes.length > 0 ? ` ${restDayNotes.join(' ')}` : '';
  return {
    stuck,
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
          // Ook als alleen het terugtrekken iets verplaatst: wat blijft staan hoort in het voorstel.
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

// Switching a sport off (Settings → Training → Sporten): its future,
// not-yet-logged sessions come off the calendar — only when the user
// chooses "nu toepassen"; "alleen nieuwe planning" leaves them.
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
      reason: `${sportLabel} staat uit in Instellingen, Planning.`,
      generatedBy: ['engine/scheduleFit.ts#computeSportDisableProposal'],
    }));
  return {
    id: makeId('planchange'),
    trigger: 'strategy_changed',
    issue: `${sportLabel} uitgezet`,
    changes: items,
    alternatives: [],
    consequences: items.length > 0 ? `${items.length} geplande ${items.length === 1 ? 'training vervalt' : 'trainingen vervallen'} (${sportLabel.toLowerCase()}). Loggen kan altijd.` : `Er stond niets meer gepland (${sportLabel.toLowerCase()}).`,
    explanation: `${sportLabel} uitgezet in Instellingen, Planning.`,
    createdAt: new Date().toISOString(),
  };
}

// Switching a sport back ON: its sessions from the program's weekly
// pattern return to every upcoming week that doesn't have them — on their
// usual day, only where that day has room under the user's time budget and
// pairing preference. A sport without a fixed weekly day (cycling) has
// nothing to put back; the caller says so.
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
        reason: `${sportLabel} staat weer aan in Instellingen, Planning.`,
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
      explanation: `${sportLabel} aangezet in Instellingen, Planning.`,
      createdAt: new Date().toISOString(),
    },
  };
}
