// Which run of a test week is the test. A holiday or a catch-up can put a second run in that week, and it stays easy. Pure.

import type { PlannedSession } from '../../models/training';
import { mondayOfWeek } from '../../utils/dates';

/** Gives per date the id of the one test of that week: the test that stands, also one you skipped or moved to another
 * week, or else the earliest run on a day a test may be (`allowed`). */
export function oneTestPerWeek(all: readonly PlannedSession[], decidable: ReadonlySet<string>, testId: string, runIds: readonly string[], allowed: (date: string) => boolean): (date: string) => string | undefined {
  const byWeek = new Map<string, string | undefined>();
  const kept = all.filter((s) => !(s.status === 'skipped' && s.leave?.role === 'dropped'));
  const isTest = (s: PlannedSession) => s.templateId === testId || s.raceEase?.templateId === testId;
  return (date) => {
    const monday = mondayOfWeek(date);
    if (!byWeek.has(monday)) {
      const week = kept.filter((s) => mondayOfWeek(s.scheduledDate) === monday)
        .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order);
      const standing = [...week, ...kept.filter((s) => s.movedFromDate && mondayOfWeek(s.movedFromDate) === monday)].filter(isTest);
      const one = standing.find((s) => !decidable.has(s.id)) ?? standing.find((s) => allowed(s.scheduledDate)) ?? week.find((s) => decidable.has(s.id) && runIds.includes(s.templateId) && allowed(s.scheduledDate));
      byWeek.set(monday, one?.id);
    }
    return byWeek.get(monday);
  };
}
