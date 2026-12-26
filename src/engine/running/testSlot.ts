// Which run of a test week is the test. A holiday or a catch-up can put a second run in that week, and it stays easy. Pure.

import type { PlannedSession, SessionTemplate } from '../../models/training';
import { daysBetween, mondayOfWeek } from '../../utils/dates';
import { idHasRole } from '../planning/templateRoles';

const HARD_RUNS: ReadonlySet<string> = new Set(['tpl_tempo_run', 'tpl_test_run', 'tpl_intervals', 'tpl_hill_intervals', 'tpl_hills_descent']);

/** Whether a test on this day is run on tired legs: one or two days after a long training, or the day after a hard run. */
export function tiredLegsOn(date: string, rows: readonly PlannedSession[], byId: Map<string, SessionTemplate>): boolean {
  return rows.some((s) => {
    const before = daysBetween(s.scheduledDate, date);
    return s.status !== 'skipped' && ((before === 1 || before === 2) && idHasRole(s.templateId, 'long', byId) || before === 1 && HARD_RUNS.has(s.templateId));
  });
}

/** The hard run of the week as a second place for the test: `isHard` says which rows, `tired` on which days a test comes
 * right after a long or hard run, `clear` on which it leaves the long run and the leg day their rest. */
export interface SecondSlot { isHard: (s: PlannedSession) => boolean; tired: (date: string) => boolean; clear: (date: string) => boolean }

/** Gives per date the id of the one test of that week: the test that stands, also one you skipped or moved to another
 * week, or else the earliest run on a day a test may be (`allowed`). Is that a day on tired legs, then the hard run of the
 * week becomes the test when its day is better. A test that stands never changes place by itself. */
export function oneTestPerWeek(all: readonly PlannedSession[], decidable: ReadonlySet<string>, testId: string, runIds: readonly string[], allowed: (date: string) => boolean, second?: SecondSlot): (date: string) => string | undefined {
  const byWeek = new Map<string, string | undefined>();
  const kept = all.filter((s) => !(s.status === 'skipped' && s.leave?.role === 'dropped'));
  const isTest = (s: PlannedSession) => s.templateId === testId || s.raceEase?.templateId === testId;
  return (date) => {
    const monday = mondayOfWeek(date);
    if (!byWeek.has(monday)) {
      const week = kept.filter((s) => mondayOfWeek(s.scheduledDate) === monday)
        .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order);
      const standing = [...week, ...kept.filter((s) => s.movedFromDate && mondayOfWeek(s.movedFromDate) === monday)].filter(isTest);
      const may = (s: PlannedSession) => decidable.has(s.id) && allowed(s.scheduledDate);
      const first = week.find((s) => may(s) && runIds.includes(s.templateId));
      const better = first && second?.tired(first.scheduledDate) ? week.find((s) => may(s) && second.isHard(s) && !second.tired(s.scheduledDate) && second.clear(s.scheduledDate)) : undefined;
      const one = standing.find((s) => !decidable.has(s.id)) ?? standing.find((s) => allowed(s.scheduledDate)) ?? better ?? first;
      byWeek.set(monday, one?.id);
    }
    return byWeek.get(monday);
  };
}
