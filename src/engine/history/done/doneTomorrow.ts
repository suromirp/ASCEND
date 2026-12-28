// What stands on the plan tomorrow and whether your legs are ready for that training. Words only: it moves nothing.

import type { Program } from '../../../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { coreText } from '../../../text/core';
import { doneText as text } from '../../../text/doneScreen';
import { addDays, mondayOfWeek, weekdayLongNL } from '../../../utils/dates';
import { fatigueStatus, legFatigueOn, type FatiguePurpose, type LegFatigueInputs } from '../../body/legFatigue';
import { hasSignificantPain } from '../../body/pain';
import { resolveEffectiveStressProfile } from '../../body/stressProfile';
import { isHardRun } from '../../planning/scheduler';
import { makesHeavyLegDay } from '../../planning/strengthStart';
import { plannedMinutesOf } from '../../planning/substitutions';
import { hasRole } from '../../planning/templateRoles';
import { isBodyweightTemplate, sportKind, type SportKind } from '../sportKind';
import { isPlainWalk } from '../sports';

export interface DoneTomorrow {
  title: string;
  sessions: { id: string; name: string; note: string; sport: SportKind; bodyweight: boolean }[];
  /** Absent with recent pain: then nothing here says that you can go on. */
  verdict?: { kind: 'go' | 'easy' | 'notFresh' | 'rest'; title: string; text?: string };
}

export interface TomorrowInput {
  log: SessionLog;
  today: string;
  plannedSessions: readonly PlannedSession[];
  templates: readonly SessionTemplate[];
  program: Program | null | undefined;
  legs: LegFatigueInputs;
}

// What this training asks of the legs. Undefined: an easy one, or one that spares them.
function purposeOf(t: SessionTemplate, place: string | undefined): FatiguePurpose | undefined {
  if (hasRole(t, 'test')) return 'test';
  if (hasRole(t, 'race')) return 'race';
  return isHardRun(t) || makesHeavyLegDay(t, undefined, place) ? 'hard' : undefined;
}

function verdictOf(date: string, day: readonly { s: PlannedSession; t: SessionTemplate }[], legs: LegFatigueInputs): DoneTomorrow['verdict'] {
  const w = text.tomorrow;
  const state = legFatigueOn(date, legs);
  if (state.painRecent) return undefined;
  const asks = day.map(({ s, t }) => ({ t, purpose: purposeOf(t, legs.places?.[s.id]) }));
  const tired = asks.find((a) => a.purpose && fatigueStatus(state, a.purpose) !== 'fris');
  if (tired) return { kind: 'notFresh', title: w.notFresh(tired.t.name) };
  // The limit of a hard training: under it the legs are fresh enough for an easy one too.
  const onLegs = day.some(({ t }) => resolveEffectiveStressProfile(t).lowerBodyLoad !== 'none');
  return onLegs && fatigueStatus(state, 'hard') !== 'fris' ? { kind: 'easy', title: w.easy } : { kind: 'go', title: w.go };
}

/** Only for a training of today. */
export function doneTomorrow({ log, today, plannedSessions, templates, program, legs }: TomorrowInput): DoneTomorrow | undefined {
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
  const verdict = hasSignificantPain(log) ? undefined : verdictOf(date, day, legs);
  return { title, sessions, ...(verdict ? { verdict } : {}) };
}
