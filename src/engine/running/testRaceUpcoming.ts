// The next test run or race, for the leg fatigue card and the proposals. By role, never by template id. Pure.

import type { PlanChangeItem } from '../../models/planChange';
import type { PlannedSession, SessionLog } from '../../models/training';
import { daysBetween } from '../../utils/dates';
import { idHasRole, idIsTestOrRace, type RoleCarrier } from '../planning/templateRoles';

type Templates = Iterable<RoleCarrier> | ReadonlyMap<string, RoleCarrier>;

export type TestOrRaceKind = 'test' | 'race';

/** A race goes first. */
export function testOrRaceKind(templateId: string, templates?: Templates): TestOrRaceKind {
  return idHasRole(templateId, 'race', templates) ? 'race' : 'test';
}

/** Within `withinDays`, not skipped, no log yet. */
export function nextTestOrRace(
  sessions: readonly PlannedSession[],
  logs: readonly Pick<SessionLog, 'plannedSessionId'>[],
  today: string,
  templates?: Templates,
  withinDays = 14,
): { session: PlannedSession; kind: TestOrRaceKind } | undefined {
  const logged = new Set(logs.map((l) => l.plannedSessionId));
  const session = sessions
    .filter((s) => idIsTestOrRace(s.templateId, templates) && s.status !== 'skipped' && !logged.has(s.id) && s.scheduledDate >= today && daysBetween(today, s.scheduledDate) <= withinDays)
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];
  return session ? { session, kind: testOrRaceKind(session.templateId, templates) } : undefined;
}

/** The first test or race a proposal moves, and still is one afterwards: a row that also becomes another training on its
 * new day is no test any more. */
export function movedTestOrRace(changes: readonly PlanChangeItem[], sessions: readonly PlannedSession[], templates?: Templates): { toDate: string; kind: TestOrRaceKind } | undefined {
  for (const c of changes) {
    if (c.action !== 'move' || !c.plannedSessionId) continue;
    const templateId = c.templateId ?? sessions.find((s) => s.id === c.plannedSessionId)?.templateId ?? '';
    if (!idIsTestOrRace(templateId, templates) || changes.some((o) => o.action === 'replace' && o.plannedSessionId === c.plannedSessionId)) continue;
    return c.toDate ? { toDate: c.toDate, kind: testOrRaceKind(templateId, templates) } : undefined;
  }
  return undefined;
}

/** Whether a test or race that does not lapse is on that day, for a proposal preview. */
export function hasTestOrRaceThatDay(entries: readonly { templateId: string; change?: string }[], templates?: Templates): boolean {
  return entries.some((e) => idIsTestOrRace(e.templateId, templates) && e.change !== 'weg' && e.change !== 'vervalt');
}
