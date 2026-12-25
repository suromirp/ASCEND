// Whether Andere soort clashes with the week. It has no test of its own: it takes the points of the week check that the
// new kind adds, plus the week before a race for a hard choice. An empty list means the choice is applied at once;
// otherwise the sheet asks first, with Liever niet as the main button.

import type { PlannedSession } from '../../models/training';
import { mondayOfWeek } from '../../utils/dates';
import { weekConcerns } from './weekConcerns';
import type { CheckInput } from './weekValidator';
import { raceWeekGuard } from '../today/adviceShared';
import { isSteadyKind, kindRow } from './kindChoice';

export const KIND_RACE_NEAR = 'Je wedstrijd is binnen een week. Daar past liefst niets stevigs meer voor.';

export function kindAsks(input: CheckInput, sessionId: string, toTemplateId: string): string[] {
  const session = input.sessions.find((s) => s.id === sessionId);
  if (!session) return [];
  const weekStart = mondayOfWeek(session.scheduledDate);
  const before = new Set(weekConcerns(input, weekStart).map((c) => c.key));
  const changed: PlannedSession = kindRow(session, toTemplateId, { by: 'user', at: 'voorbeeld' });
  const after = weekConcerns({ ...input, sessions: input.sessions.map((s) => (s.id === sessionId ? changed : s)) }, weekStart)
    .filter((c) => !before.has(c.key) && c.finding.sessionIds.includes(sessionId))
    .map((c) => c.headline);
  const raceGoals = (input.raceDays ?? []).map((raceDate) => ({ raceDate }));
  const raceNear = isSteadyKind(toTemplateId)
    && raceWeekGuard({ asOf: session.scheduledDate, plannedSessions: input.sessions.filter((s) => s.id !== sessionId), templates: input.templates, raceGoals });
  return [...new Set([...after, ...(raceNear ? [KIND_RACE_NEAR] : [])])];
}
