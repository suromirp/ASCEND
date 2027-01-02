// What an empty day is, for its picture and its word. Display only: the planning asks `dayRules`.

import type { IllnessEpisode } from '../../models/illness';
import type { LeavePeriod } from '../../models/leave';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { weekText } from '../../text/week';
import { addDays } from '../../utils/dates';
import { dayRules } from './dayRules';

/** `ill` is a fever or stomach flu you reported, `free` a holiday, a free day or a public holiday, and `rest` any other. */
export type EmptyDayKind = 'ill' | 'free' | 'rest';

export interface EmptyDayFacts {
  today: string;
  leave?: LeavePeriod[];
  illness?: IllnessEpisode[];
  // The names of public holidays on days without a period.
  holidays?: ReadonlyMap<string, string>;
}

/** One reader per list of days, so that the facts are worked out once. */
export function emptyDays({ today, leave, illness, holidays }: EmptyDayFacts): (date: string) => EmptyDayKind {
  const rules = dayRules({ today, leave, illness });
  return (date) => {
    const causes = rules.facts(date).map((f) => f.cause);
    if (causes.includes('ill')) return 'ill';
    return causes.includes('off') || causes.includes('trek') || causes.includes('free') || holidays?.has(date) ? 'free' : 'rest';
  };
}

/** The word and the line of an empty day in Week. `own` is what the week already knows about your rest. */
export function emptyDayWords(date: string, kind: EmptyDayKind, own: { rest: boolean; line: string }, week: { today: string; logged: ReadonlySet<string | undefined>; sessions: readonly PlannedSession[]; templateById: ReadonlyMap<string, SessionTemplate>; holidays?: ReadonlyMap<string, string> }): { title: string; line: string } {
  if (kind === 'ill') return { title: weekText.empty.ill, line: date < week.today ? weekText.empty.nothing : weekText.empty.illLine };
  if (kind === 'free') return { title: weekText.empty.free, line: week.holidays?.get(date) ?? weekText.empty.nothing };
  if (own.rest) return { title: weekText.empty.rest, line: own.line };
  // A training you missed gives nothing to recover from.
  const yesterday = addDays(date, -1);
  const before = week.sessions.some((s) => s.scheduledDate === yesterday && (yesterday >= week.today || week.logged.has(s.id)) && s.status !== 'skipped' && (week.templateById.get(s.templateId)?.type ?? 'recovery') !== 'recovery');
  return { title: weekText.empty.rest, line: before ? weekText.empty.recover : weekText.empty.nothing };
}
