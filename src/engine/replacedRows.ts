// ASCEND: trainingen die het plan zelf verving en die nooit gedaan zijn (I-351, I-356). Een voorstel met Akkoord
// of een nieuw krachtblok zette zo'n rij op overgeslagen; in Week stond hij daarna grijs met een kruisje tussen de
// echte trainingen. Besluit van de eigenaar (10 december, docs/beslissingen/2026-12-10-vervangen-trainingen-weg.md):
// die mogen echt weg. De planningsronde haalt ze uit de planning (storage/databaseHorizon.ts), met een kopie in
// meta (`replacedRowsArchive`).
//
// Eén definitie van "door het plan weggehaald": die van de telling (engine/weekLogs.ts#planRemovalTriggers en
// #isRemovedByPlan). Elke rij die hier weggaat, telde dus al niet mee in "x van n", de reeks, de terugblik, het
// ritme en Herhaal de week; weghalen verandert geen telling achteraf. Daarbovenop, bij twijfel blijft de rij:
// - overgeslagen, zonder log, zonder slot van jou, nooit een rij van jou die een voorstel liet vervallen
//   (`PlanLock.wasYours`, of een voorstelslot op een verplaatste rij);
// - het laatste aangenomen voorstel dat de rij noemt is een 'remove' (niet ongedaan gemaakt), en had hij een slot
//   van een voorstel, dan is het dat voorstel. Een latere terugzetting of verplaatsing laat hem staan;
// - dat voorstel kwam op of voor de dag van de training: toen was hij nog niet gemist;
// - geen ziekte, pijn of periode, geen merk van een periode of van Minder, geen vaste sport, geen inhaal;
// - geen rij die een regel nog leest: Herstel en elke andere rustrij (REST-BACK, engine/restDayBack.ts), een test of
//   wedstrijd (raceBlock, TEST-RETRY), een sjabloon dat er niet meer is, en de rij met een open concept in Forge.
//
// Puur: geen React, geen IndexedDB.

import type { PlanChangeProposal } from '../models/planChange';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import { idIsTestOrRace } from './templateRoles';
import { isRemovedByPlan, planRemovalTriggers } from './weekLogs';
import { localDateOf } from '../utils/dates';

// Voorstellen over jouw situatie: wat die liet vervallen, blijft zichtbaar.
const OWN_SITUATION = new Set<PlanChangeProposal['trigger']>([
  'illness_reported', 'illness_resolved', 'injury_added', 'injury_resolved', 'leave_added', 'leave_removed', 'leave_note',
]);
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

type TemplateInfo = Pick<SessionTemplate, 'id' | 'type' | 'roles'>;

export interface ReplacedRowsOptions {
  // De geplande training met een open concept in Forge (engine/sessionStatus.ts#openDraftId).
  openDraft?: string;
}

export function replacedByPlanRows(
  sessions: readonly PlannedSession[],
  proposals: readonly PlanChangeProposal[],
  logs: readonly SessionLog[],
  templates: readonly TemplateInfo[],
  options: ReplacedRowsOptions = {},
): string[] {
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  const byId = new Map(templates.map((t) => [t.id, t]));
  const triggers = planRemovalTriggers(proposals);
  const reverted = new Set(proposals.map((p) => p.revertsProposalId).filter(Boolean));
  // Per rij het laatste aangenomen voorstel dat hem noemt, op volgorde van het moment van Akkoord (gelijk: de lijst).
  const accepted = proposals
    .map((p, i) => ({ p, i, at: p.resolvedAt ?? p.createdAt ?? '' }))
    .filter(({ p }) => p.resolution === 'accepted')
    .sort((a, b) => a.at.localeCompare(b.at) || a.i - b.i);
  const last = new Map<string, PlanChangeProposal>();
  for (const { p } of accepted) {
    for (const c of p.changes ?? []) {
      for (const id of [c.plannedSessionId, c.pairedWithSessionId, c.replacesSessionId]) if (id) last.set(id, p);
    }
  }
  const out: string[] = [];
  for (const s of sessions) {
    if (s.status !== 'skipped' || logged.has(s.id) || s.id === options.openDraft) continue;
    if (s.leave || s.amount || s.fixed || s.catchUp) continue;
    if (s.lock && (s.lock.by !== 'proposal' || !s.lock.proposalId || s.lock.wasYours || s.movedFromDate)) continue;
    const template = byId.get(s.templateId);
    if (!template || template.type === 'recovery' || idIsTestOrRace(s.templateId, byId)) continue;
    // De telling zegt al dat hij niet meetelt (engine/weekLogs.ts#leftOutOfCount).
    if (!isRemovedByPlan(triggers.get(s.id))) continue;
    const p = last.get(s.id);
    if (!p || reverted.has(p.id) || OWN_SITUATION.has(p.trigger)) continue;
    if (s.lock && s.lock.proposalId !== p.id) continue;
    const item = (p.changes ?? []).filter((c) => c.plannedSessionId === s.id).at(-1);
    if (!item || item.action !== 'remove' || item.discard || item.leave) continue;
    const day = localDateOf(p.resolvedAt ?? p.createdAt ?? '');
    if (!ISO_DAY.test(day) || day > s.scheduledDate) continue;
    out.push(s.id);
  }
  return out;
}

// De kopie van wat de opruimstap weghaalde, in meta en in de back-up (`replacedRowsArchive`). Alleen bewaard, nooit
// stil teruggezet: Ongedaan maken van de eerste melding zet ze terug, de kopie is leesbare JSON.
export const REPLACED_ROWS_ARCHIVE_KEY = 'replacedRowsArchive';

export interface ReplacedRowsBatch {
  at: string;
  rows: PlannedSession[];
}

// Een lijst uit meta of een back-up: alleen wat te lezen is; een kapotte batch of rij valt weg. Undefined: er was
// nog geen kopie (de eerste opruiming krijgt dan de melding).
export function readReplacedArchive(raw: unknown): ReplacedRowsBatch[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: ReplacedRowsBatch[] = [];
  for (const b of raw as unknown[]) {
    if (!b || typeof b !== 'object') continue;
    const batch = b as { at?: unknown; rows?: unknown };
    if (typeof batch.at !== 'string' || !Array.isArray(batch.rows)) continue;
    const rows = (batch.rows as unknown[]).filter((r): r is PlannedSession => {
      const x = r as Partial<PlannedSession> | null;
      return !!x && typeof x === 'object' && typeof x.id === 'string' && typeof x.templateId === 'string' && typeof x.scheduledDate === 'string';
    });
    if (rows.length > 0) out.push({ at: batch.at, rows });
  }
  return out;
}

// De kopie met deze rijen erbij, elke rij hoogstens één keer (een oude back-up terugzetten brengt ze terug, de
// volgende ronde haalt ze weer weg).
export function withArchived(archive: readonly ReplacedRowsBatch[] | undefined, rows: readonly PlannedSession[], at: string): ReplacedRowsBatch[] {
  const list = [...(archive ?? [])];
  const known = new Set(list.flatMap((b) => b.rows.map((r) => r.id)));
  const fresh = rows.filter((r) => !known.has(r.id));
  return fresh.length > 0 ? [...list, { at, rows: [...fresh] }] : list;
}

// De ene regel in de melding bij de eerste opruiming.
export function replacedNoticeLine(n: number): string {
  return `${n} vervangen ${n === 1 ? 'training' : 'trainingen'} weggehaald`;
}
