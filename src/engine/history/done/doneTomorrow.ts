// What stands on the plan tomorrow and whether your legs are ready for that training. Words only: it moves nothing.
// The screen speaks about tomorrow with one voice: the note of the coach is made to agree here too.

import type { Program } from '../../../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { coreText } from '../../../text/core';
import { doneText as text } from '../../../text/doneScreen';
import { addDays, mondayOfWeek, weekdayLongNL } from '../../../utils/dates';
import { fatigueStatus, fatigueWord, legFatigueOn, type FatiguePurpose, type LegFatigueInputs } from '../../body/legFatigue';
import { painReports } from '../../body/pain';
import { resolveEffectiveStressProfile } from '../../body/stressProfile';
import { comesBackIn } from '../../forge/session/leftOutFacts';
import { findHeavyConflicts, isHardRun, sharedHeavyAxes } from '../../planning/scheduler';
import { makesHeavyLegDay } from '../../planning/strengthStart';
import { plannedMinutesOf } from '../../planning/substitutions';
import { hasRole } from '../../planning/templateRoles';
import { asksCalm, feltHeavy, noteBesideAddedWork } from '../../today/coach';
import { joinNL } from '../../../utils/joinNL';
import { isBodyweightTemplate, sportKind, type SportKind } from '../sportKind';
import { isPlainWalk } from '../sports';

export interface DoneTomorrow {
  title: string;
  /** `added`: what this training left out and comes back in this one, in words. */
  sessions: { id: string; name: string; note: string; added?: string; sport: SportKind; bodyweight: boolean }[];
  /** Absent when something argues against it that has its own place: pain, a note that asks for a calm day, or two
   * heavy trainings for the upper body. Then nothing here says that you can go on. */
  verdict?: { kind: 'go' | 'easy' | 'notFresh' | 'rest'; title: string; text?: string };
}

export interface TomorrowInput {
  log: SessionLog;
  today: string;
  plannedSessions: readonly PlannedSession[];
  templates: readonly SessionTemplate[];
  program: Program | null | undefined;
  legs: LegFatigueInputs;
  /** What the coach says about this training on the same screen. */
  coachNote?: string;
  model?: Parameters<typeof comesBackIn>[1]['model'];
}

type AddedInput = Pick<TomorrowInput, 'log' | 'today' | 'plannedSessions' | 'templates' | 'model'> & { logs: readonly SessionLog[] };

// What the training on this screen left out and now stands in this one, the same test as Forge. Nothing when it waits
// or was taken off again. What an earlier training left there was not added by this screen.
function addedTo(session: PlannedSession, { log, plannedSessions, logs, templates, model }: AddedInput): string | undefined {
  const rows = comesBackIn(session, { sessions: plannedSessions, logs, templates, model }).filter((r) => r.item.fromId === log.id);
  return rows.length === 0 ? undefined : text.tomorrow.added(joinNL(rows.map((r) => r.name)));
}

/** The note of the coach as it may stand on the screen after this training. */
export function doneCoachNote(note: string | undefined, input: AddedInput): string | undefined {
  const { log, today, plannedSessions } = input;
  if (!note || log.completedDate !== today) return note;
  const date = addDays(today, 1);
  const logged = new Set(input.logs.map((l) => l.plannedSessionId));
  const added = plannedSessions.some((s) => s.scheduledDate === date && s.status !== 'skipped' && !logged.has(s.id) && addedTo(s, input) !== undefined);
  return added ? noteBesideAddedWork(note) : note;
}

// What this training asks of the legs. Undefined: an easy one, or one that spares them.
function purposeOf(t: SessionTemplate, place: string | undefined): FatiguePurpose | undefined {
  if (hasRole(t, 'test')) return 'test';
  if (hasRole(t, 'race')) return 'race';
  return isHardRun(t) || makesHeavyLegDay(t, undefined, place) ? 'hard' : undefined;
}

interface Planned { s: PlannedSession; t: SessionTemplate }

// What the planner looks back for a session tomorrow: 72 hours after a hike, a day more after a bigger one than usual.
const LOOK_BACK_DAYS = 2;

interface Before { sessions: PlannedSession[]; logs: SessionLog[]; byId: Map<string, SessionTemplate> }

// Everything you did in the last days on the day you did it, for the spacing rules of the planner. A loose training gets an
// id of its own, so that it counts once.
function doneBefore({ log, today, plannedSessions, templates, legs }: TomorrowInput): Before {
  const all = legs.logs.some((l) => l.id === log.id) ? legs.logs : [...legs.logs, log];
  const logs = all.map((l) => ({ ...l, plannedSessionId: l.plannedSessionId ?? l.id }));
  const rows = new Map(plannedSessions.map((s) => [s.id, s]));
  const sessions = logs
    .filter((l) => l.completedDate <= today && l.completedDate >= addDays(today, -LOOK_BACK_DAYS))
    .map((l): PlannedSession => ({ order: 0, ...rows.get(l.plannedSessionId), id: l.plannedSessionId, templateId: l.templateId, scheduledDate: l.completedDate, weekStartDate: mondayOfWeek(l.completedDate), status: 'planned' }));
  return { sessions, logs, byId: new Map(templates.map((t) => [t.id, t])) };
}

// A clash of the upper body is no matter of the legs, and then nothing is said.
function clashOf(date: string, { s, t }: Planned, { sessions, logs, byId }: Before): 'legs' | 'other' | undefined {
  const clashes = findHeavyConflicts(s.id, t, date, [...sessions, s], byId, logs);
  if (clashes.length === 0) return undefined;
  const onLegs = clashes.some((c) => {
    const other = byId.get(c.templateId);
    const shared = other ? sharedHeavyAxes(other, t) : [];
    return shared.length === 0 || shared.includes('lowerBodyLoad');
  });
  return onLegs ? 'legs' : 'other';
}

function verdictOf(input: TomorrowInput, date: string, day: readonly Planned[]): DoneTomorrow['verdict'] {
  const { log, templates, program, legs, coachNote } = input;
  const w = text.tomorrow;
  // Any pain on this log has its own note, also when it is small.
  if (painReports(log).length > 0) return undefined;
  const state = legFatigueOn(date, legs);
  if (state.painRecent) return undefined;
  const before = doneBefore(input);
  const clashes = day.map((d) => ({ t: d.t, clash: clashOf(date, d, before) }));
  const asks = day.map(({ s, t }) => ({ t, purpose: purposeOf(t, legs.places?.[s.id]) }));
  // Je stand calls these same legs fresh as long as the index does. Then the reason is the race, which asks more, or the
  // short time between the two.
  const calledFresh = fatigueWord(state.index).level === 0;
  const notReady = asks.find((a) => a.purpose && fatigueStatus(state, a.purpose) !== 'fris');
  if (notReady) return { kind: 'notFresh', title: calledFresh ? w.raceNotFresh : w.notFresh, text: w.standsThen(notReady.t.name) };
  const close = clashes.find((c) => c.clash === 'legs');
  if (close) return { kind: 'notFresh', title: calledFresh ? w.shortRest : w.notFresh, text: w.standsThen(close.t.name) };
  if (coachNote && asksCalm(coachNote)) return undefined;
  if (feltHeavy(log, templates.find((t) => t.id === log.templateId), program)) return { kind: 'easy', title: w.easy };
  // The limit of a hard training: under it the legs are fresh enough for an easy one too.
  const onLegs = day.some(({ t }) => resolveEffectiveStressProfile(t).lowerBodyLoad !== 'none');
  if (onLegs && fatigueStatus(state, 'hard') !== 'fris') return { kind: 'easy', title: w.easy };
  return clashes.some((c) => c.clash) ? undefined : { kind: 'go', title: w.go };
}

/** Only for a training of today. */
export function doneTomorrow(input: TomorrowInput): DoneTomorrow | undefined {
  const { log, today, plannedSessions, templates, program, legs } = input;
  if (log.completedDate !== today) return undefined;
  const date = addDays(today, 1);
  const byId = new Map(templates.map((t) => [t.id, t]));
  const logged = new Set(legs.logs.map((l) => l.plannedSessionId));
  const ahead = plannedSessions
    .filter((s) => s.scheduledDate >= date && mondayOfWeek(s.scheduledDate) === mondayOfWeek(date) && s.status !== 'skipped' && !logged.has(s.id))
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order)
    .flatMap((s) => {
      const t = byId.get(s.templateId);
      return !t || (t.type === 'recovery' && !isPlainWalk(t)) ? [] : [{ s, t }];
    });
  const day = ahead.filter(({ s }) => s.scheduledDate === date);
  const title = text.tomorrow.title(weekdayLongNL(date));
  if (day.length === 0) {
    const next = ahead[0];
    return { title, sessions: [], verdict: { kind: 'rest', title: text.tomorrow.rest, ...(next ? { text: text.tomorrow.next(next.t.name, weekdayLongNL(next.s.scheduledDate)) } : {}) } };
  }
  const sessions = day.map(({ s, t }) => {
    const added = addedTo(s, { ...input, logs: legs.logs });
    return {
      id: s.id, name: t.name, sport: sportKind(t), bodyweight: isBodyweightTemplate(t),
      note: t.type === 'strength' ? text.tomorrow.strength : coreText.minutes(plannedMinutesOf(s, t, program)),
      ...(added ? { added } : {}),
    };
  });
  const found = verdictOf(input, date, day);
  // Beside work that was just added nothing says to just go on or to take it easy. Legs that are not fresh stay said.
  const verdict = sessions.some((s) => s.added) && found?.kind !== 'notFresh' ? undefined : found;
  return { title, sessions, ...(verdict ? { verdict } : {}) };
}
