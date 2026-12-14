// ASCEND: het einde van een plan zonder einddag (I-449).
//
// Zonder einddag (geen hoofddoel met een dag, engine/programLayout.ts#planEndDay) rolt het plan: het programma
// loopt een vast aantal weken voor vandaag uit (layoutPhasesWithoutGoal, layoutWaves) en de planningsronde vult
// elke week die erbij komt met het weekschema. Rijen voorbij dat einde maakt de ronde nooit zelf. Staan ze er toch,
// dan bleven ze van een doel dat er niet meer is (een gearchiveerde tocht: elke zondag een Bergtocht tot de oude
// tochtdag). Die gaan eraf, maar alleen in een voorstel en bij zijn Akkoord (storage/databaseHorizon.ts,
// `releaseAnchors`), nooit stil. Een wedstrijd met een eigen blok houdt zijn weken: alles tot en met de laatste
// wedstrijd blijft.
//
// Pure: no React, no IndexedDB.

import type { PlannedSession } from '../models/training';
import { addDays } from '../utils/dates';

// De eerste dag waarop rijen van het systeem van een rollend plan niet meer horen: het einde van het programma, of
// de dag na de laatste wedstrijd met een blok als die later valt.
export function rollingCutoff(programEnd: string, raceDates: readonly string[]): string {
  const lastRace = [...raceDates].sort().pop();
  const afterRace = lastRace ? addDays(lastRace, 1) : undefined;
  return afterRace && afterRace > programEnd ? afterRace : programEnd;
}

// De open rijen van het systeem op of na `cutoff`. `mayGo` zegt wie het systeem weg mag halen
// (weekValidator.ts#lockLevel); een wandeling van een periode van jou (`leave`) hoort bij die periode.
export function rowsPastRollingEnd(
  sessions: readonly PlannedSession[],
  cutoff: string,
  opts: { open: (s: PlannedSession) => boolean; mayGo: (s: PlannedSession) => boolean },
): PlannedSession[] {
  return sessions.filter((s) => s.scheduledDate >= cutoff && opts.open(s) && !s.leave && opts.mayGo(s));
}
