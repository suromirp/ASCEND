// ASCEND: botst Andere soort (engine/kindChoice.ts) met de week? Geen eigen toets: de meldingen van de weekcontrole
// (engine/weekConcerns.ts, met de ene regel van engine/dayRules.ts erin: ziek, zonder sportschool, rustdag, twee stevige
// dagen, de 48 uur, de dagen rond een test) die er door de nieuwe soort bij komen, en voor een stevige keuze de week
// voor een wedstrijd (engine/adviceShared.ts#raceWeekGuard, gelezen vanaf de dag van de training). Leeg: niets botst,
// de keuze gaat meteen. Anders vraagt het blad eerst, met Liever niet als hoofdknop (zoals RescheduleDialog).
//
// Puur: geen React, geen IndexedDB.

import type { PlannedSession } from '../models/training';
import { mondayOfWeek } from '../utils/dates';
import { weekConcerns } from './weekConcerns';
import type { CheckInput } from './weekValidator';
import { raceWeekGuard } from './adviceShared';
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
  // De wedstrijddagen van de week check (raceDays) gelden als tussendoelen met een racedag; raceWeekGuard leest alleen die dag.
  const raceGoals = (input.raceDays ?? []).map((raceDate) => ({ raceDate })) as unknown as Parameters<typeof raceWeekGuard>[0]['raceGoals'];
  const raceNear = isSteadyKind(toTemplateId)
    && raceWeekGuard({ asOf: session.scheduledDate, plannedSessions: input.sessions.filter((s) => s.id !== sessionId), templates: input.templates, raceGoals });
  return [...new Set([...after, ...(raceNear ? [KIND_RACE_NEAR] : [])])];
}
