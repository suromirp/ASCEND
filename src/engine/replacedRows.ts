// ASCEND: trainingen die het plan zelf verving en die nooit gedaan zijn (I-351, I-356). Een voorstel met Akkoord
// of een nieuw krachtblok zette zo'n rij op overgeslagen; in Week stond hij daarna grijs met een kruisje tussen de
// echte trainingen. Besluit van de eigenaar (10 december): die mogen echt weg. De planningsronde haalt ze uit de
// planning (storage/databaseHorizon.ts), net als de tochtdagen van engine/leaveStrays.ts.
//
// Alleen wat aantoonbaar door het plan vervangen is:
// - overgeslagen, zonder log, zonder slot van jou;
// - een aangenomen voorstel (niet afgewezen, niet ongedaan gemaakt) haalde hem weg met een 'remove', en had hij een
//   slot van een voorstel, dan is het dat voorstel;
// - dat voorstel kwam op of voor de dag van de training: toen was hij nog niet gemist. Een voorstel dat een
//   voorbije training opruimt (gemist, niet inhalen) laat hem staan;
// - geen ziekte, pijn of periode (vakantie, tocht, zonder sportschool): dat is jouw situatie, en een periode zet
//   haar rijen terug als je haar weghaalt. Ook geen rij met het merk van een periode of van Minder (die komt terug
//   bij Normaal), en geen test of wedstrijd.
// Al het andere blijft, ook alles wat je zelf oversloeg. Bij twijfel blijft de rij staan.
//
// Puur: geen React, geen IndexedDB.

import type { PlanChangeProposal } from '../models/planChange';
import type { PlannedSession, SessionLog } from '../models/training';
import { idIsTestOrRace, type RoleCarrier } from './templateRoles';
import { localDateOf } from '../utils/dates';

// Voorstellen over jouw situatie: wat die liet vervallen, blijft zichtbaar.
const OWN_SITUATION = new Set<PlanChangeProposal['trigger']>([
  'illness_reported', 'illness_resolved', 'injury_added', 'injury_resolved', 'leave_added', 'leave_removed', 'leave_note',
]);
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export function replacedByPlanRows(
  sessions: readonly PlannedSession[],
  proposals: readonly PlanChangeProposal[],
  logs: readonly SessionLog[],
  templates?: Iterable<RoleCarrier> | ReadonlyMap<string, RoleCarrier>,
): string[] {
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  const reverted = new Set(proposals.map((p) => p.revertsProposalId).filter(Boolean));
  // Per rij: de dagen waarop een aangenomen voorstel hem weghaalde, met het id van dat voorstel.
  const removedBy = new Map<string, { id: string; day: string }[]>();
  for (const p of proposals) {
    if (p.resolution !== 'accepted' || reverted.has(p.id) || OWN_SITUATION.has(p.trigger)) continue;
    const day = localDateOf(p.resolvedAt ?? p.createdAt ?? '');
    if (!ISO_DAY.test(day)) continue;
    for (const c of p.changes ?? []) {
      if (c.action !== 'remove' || !c.plannedSessionId || c.discard || c.leave) continue;
      const list = removedBy.get(c.plannedSessionId) ?? [];
      list.push({ id: p.id, day });
      removedBy.set(c.plannedSessionId, list);
    }
  }
  const out: string[] = [];
  for (const s of sessions) {
    if (s.status !== 'skipped' || logged.has(s.id) || s.leave || s.amount || s.fixed) continue;
    if (s.lock && (s.lock.by !== 'proposal' || !s.lock.proposalId)) continue;
    if (idIsTestOrRace(s.templateId, templates)) continue;
    const by = (removedBy.get(s.id) ?? []).filter((r) => !s.lock || r.id === s.lock.proposalId);
    if (by.some((r) => r.day <= s.scheduledDate)) out.push(s.id);
  }
  return out;
}
