// What stands on the plan tomorrow and whether your legs are ready for that training. Words only: it moves nothing.

import type { Program } from '../../../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { coreText } from '../../../text/core';
import { doneText as text } from '../../../text/doneScreen';
import { addDays, mondayOfWeek, weekdayLongNL } from '../../../utils/dates';
import { fatigueStatus, legFatigueOn, type FatiguePurpose, type LegFatigueInputs } from '../../body/legFatigue';
import { painReports } from '../../body/pain';
import { resolveEffectiveStressProfile } from '../../body/stressProfile';
import { findHeavyConflicts, isHardRun, sharedHeavyAxes } from '../../planning/scheduler';
import { makesHeavyLegDay } from '../../planning/strengthStart';
import { plannedMinutesOf } from '../../planning/substitutions';
import { hasRole } from '../../planning/templateRoles';
import { asksCalm, feltHeavy } from '../../today/coach';
import { isBodyweightTemplate, sportKind, type SportKind } from '../sportKind';
import { isPlainWalk } from '../sports';

export interface DoneTomorrow {
  title: string;
  sessions: { id: string; name: string; note: string; sport: SportKind; bodyweight: boolean }[];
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
}

// What this training asks of the legs. Undefined: an easy one, or one that spares them.
function purposeOf(t: SessionTemplate, place: string | undefined): FatiguePurpose | undefined {
  if (hasRole(t, 'test')) return 'test';
  if (hasRole(t, 'race')) return 'race';
  return isHardRun(t) || makesHeavyLegDay(t, undefined, place) ? 'hard' : undefined;
}

interface Planned { s: PlannedSession; t: SessionTemplate }

// The spacing rules of the planner, with this training on today. A clash of the upper body is no matter of the legs, and
// then nothing is said.
function clashOf(log: SessionLog, date: string, { s, t }: Planned, templates: readonly SessionTemplate[]): 'legs' | 'other' | undefined {
  const id = log.plannedSessionId ?? log.id;
  const byId = new Map(templates.map((x) => [x.id, x]));
  const done: PlannedSession = { ...s, id, templateId: log.templateId, scheduledDate: log.completedDate, status: 'planned' };
  const own = byId.get(log.templateId);
  if (!own || findHeavyConflicts(s.id, t, date, [done, s], byId, [{ ...log, plannedSessionId: id }]).length === 0) return undefined;
  const shared = sharedHeavyAxes(own, t);
  return shared.length === 0 || shared.includes('lowerBodyLoad') ? 'legs' : 'other';
}

function verdictOf({ log, templates, program, legs, coachNote }: TomorrowInput, date: string, day: readonly Planned[]): DoneTomorrow['verdict'] {
  const w = text.tomorrow;
  // Any pain on this log has its own note, also when it is small.
  if (painReports(log).length > 0) return undefined;
  const state = legFatigueOn(date, legs);
  if (state.painRecent) return undefined;
  const clashes = day.map((d) => ({ t: d.t, clash: clashOf(log, date, d, templates) }));
  const asks = day.map(({ s, t }) => ({ t, purpose: purposeOf(t, legs.places?.[s.id]) }));
  const tired = asks.find((a) => a.purpose && fatigueStatus(state, a.purpose) !== 'fris') ?? clashes.find((c) => c.clash === 'legs');
  if (tired) return { kind: 'notFresh', title: w.notFresh(tired.t.name) };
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
  const sessions = day.map(({ s, t }) => ({
    id: s.id, name: t.name, sport: sportKind(t), bodyweight: isBodyweightTemplate(t),
    note: t.type === 'strength' ? text.tomorrow.strength : coreText.minutes(plannedMinutesOf(s, t, program)),
  }));
  const verdict = verdictOf(input, date, day);
  return { title, sessions, ...(verdict ? { verdict } : {}) };
}
