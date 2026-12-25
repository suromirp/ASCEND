// What the tab Week puts above and below the days: one box above, in a fixed order of priority, and one list below.
// Display only.

import { weekText } from '../../text/week';
import type { Advice } from '../today/adviceShared';
import type { LeavePeriod } from '../../models/leave';
import { leaveName, describePeriodCompact } from './leave';
import { hoursMinutes } from '../../utils/hoursMinutes';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { deriveSessionStatus, type PauseContext } from '../history/sessionStatus';

/**
 * The one box above the days: Let op first, then a proposal for your rest day, then one for an extra training. What
 * does not get the box waits as a row "Voorstel" below the days, so there are never two cards above the days and a
 * warning never hides behind a row.
 */
export type WeekBox = { kind: 'notice' } | { kind: 'rest' | 'extra'; advice: Advice[] } | null;

export function weekBox(input: { notice: boolean; rest: Advice[]; extra: Advice[] }): { box: WeekBox; waiting: Advice[] } {
  if (input.notice) return { box: { kind: 'notice' }, waiting: [...input.rest, ...input.extra] };
  if (input.rest.length > 0) return { box: { kind: 'rest', advice: input.rest }, waiting: input.extra };
  if (input.extra.length > 0) return { box: { kind: 'extra', advice: input.extra }, waiting: [] };
  return { box: null, waiting: [] };
}

export interface ListRow {
  title: string;
  sub?: string;
}

export function proposalRow(advice: Pick<Advice, 'title'>): ListRow {
  return { title: 'Voorstel', sub: advice.title };
}

/** A rest week or a repeated week. The row opens the sheet with the explanation and the choice. */
export function weekLoadRow(state: { rest: boolean; restSkipped: boolean; repeated: boolean; shifted: boolean }): ListRow | undefined {
  if (state.rest) return state.restSkipped ? { title: 'Rustweek overgeslagen', sub: 'Je traint deze week door' } : { title: 'Rustweek', sub: 'Minder uren, zo is je plan opgebouwd' };
  if (state.repeated) return { title: 'Deze week nog een keer', sub: 'Op het niveau van vorige week' };
  if (state.shifted) return { title: 'Een stap achter', sub: 'Deze week bouwt een stap achter' };
  return undefined;
}

/**
 * The row to the weekly review, named like its sheet. Below it the count and the time, and without time only the
 * count. `doneElsewhere` and `fromElsewhere` come from `elsewhereNotes`. `only` replaces the count when the week
 * held nothing but what was done in another week.
 */
export function weekSoFarRow(input: { current: boolean; done: number; total: number; doneMinutes: number; doneElsewhere?: string; fromElsewhere?: string; only?: string }): ListRow {
  const count = input.total === 0 && input.only ? input.only : [`${input.done} van ${input.total} gedaan`, input.doneElsewhere, input.fromElsewhere].filter(Boolean).join(', ');
  return { title: input.current ? 'Je week tot nu' : 'Je week', sub: input.doneMinutes > 0 ? `${count} · ${hoursMinutes(input.doneMinutes)} uur` : count };
}

/**
 * How many trainings of this week were missed: exactly the rows that Week calls missed, from the same derivation as
 * the weekly review and the catch-up advice. Skipped, lapsed, today and a rest day do not count.
 */
export function missedInWeek(sessions: readonly PlannedSession[], logs: SessionLog[], templateById: ReadonlyMap<string, Pick<SessionTemplate, 'id' | 'type'>>, pause: PauseContext): number {
  return sessions.filter((s) => {
    const t = templateById.get(s.templateId);
    return !!t && t.type !== 'recovery' && deriveSessionStatus(s, logs, false, pause).status === 'missed';
  }).length;
}

export const REPLAN_SUB = 'Zet de rest van je week terug naar het plan';
/**
 * The line below Week opnieuw plannen. Kept short, so the row stays above the tab bar at 360 px. It says "deze
 * week", so the number does not read as a second count next to the catch-up advice.
 */
export function replanSub(missed: number): string {
  return missed > 0
    ? `Deze week ${missed} ${missed === 1 ? 'training' : 'trainingen'} gemist. Niet dubbel doen; zet de rest terug.`
    : REPLAN_SUB;
}
export const REPLAN_BUSY = 'Even rekenen…';
export const REPLAN_FAILED = 'Dat lukte nu niet. Je week staat nog zoals hij was.';

/** The period that runs now or comes first, or "Niets gepland". */
export function leaveRowSub(periods: readonly LeavePeriod[], today: string): string {
  const next = periods.filter((p) => p.endDate >= today).sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
  return next ? `${leaveName(next)} · ${describePeriodCompact(next)}` : 'Niets gepland';
}

/** `dated`: a goal with a day still to come. */
export const seasonRow = (dated: boolean): ListRow => ({ title: weekText.year.title, sub: dated ? weekText.year.toGoal : weekText.year.all });

export function weekSkyLine(phaseLine: string, trainings: number): string {
  return trainings === 0 ? 'Niets gepland deze week.' : phaseLine;
}
