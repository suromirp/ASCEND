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
// - geen ziekte, pijn of periode, geen merk van een periode of van Minder, geen vaste sport, geen inhaal (behalve
//   de keten van een inhaal die het plan aan beide kanten verving, I-374, onderaan in de functie);
// - geen rij die een regel nog leest: Herstel en elke andere rustrij (REST-BACK, engine/restDayBack.ts), een test of
//   wedstrijd (raceBlock, TEST-RETRY), een sjabloon dat er niet meer is, en de rij met een open concept in Forge.
//
// Puur: geen React, geen IndexedDB.

import type { PlanChangeProposal } from '../models/planChange';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import { idIsTestOrRace } from './templateRoles';
import { validCatchUp } from './catchUp';
import { isRemovedByPlan, planRemovalTriggers } from './weekLogs';
import { localDateOf } from '../utils/dates';

// Voorstellen over jouw situatie: wat die liet vervallen, blijft zichtbaar.
const OWN_SITUATION = new Set<PlanChangeProposal['trigger']>([
  'illness_reported', 'illness_resolved', 'injury_added', 'injury_resolved', 'leave_added', 'leave_removed', 'leave_note',
]);
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

type TemplateInfo = Pick<SessionTemplate, 'id' | 'type' | 'roles'>;

// Het moment van Akkoord van een voorstel.
const atOf = (p: PlanChangeProposal): string => p.resolvedAt ?? p.createdAt ?? '';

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
    .map((p, i) => ({ p, i, at: atOf(p) }))
    .filter(({ p }) => p.resolution === 'accepted')
    .sort((a, b) => a.at.localeCompare(b.at) || a.i - b.i);
  const last = new Map<string, PlanChangeProposal>();
  for (const { p } of accepted) {
    for (const c of p.changes ?? []) {
      for (const id of [c.plannedSessionId, c.pairedWithSessionId, c.replacesSessionId]) if (id) last.set(id, p);
    }
  }
  // Een overgeslagen rij zonder log die geen regel meer leest.
  const plainSkipped = (s: PlannedSession): boolean => {
    if (s.status !== 'skipped' || logged.has(s.id) || s.id === options.openDraft) return false;
    if (s.leave || s.amount || s.fixed) return false;
    const template = byId.get(s.templateId);
    return !!template && template.type !== 'recovery' && !idIsTestOrRace(s.templateId, byId);
  };
  // Het voorstel dat de rij door het plan weghaalde: het laatste aangenomen voorstel dat hem noemt, een 'remove'.
  const removedBy = (s: PlannedSession): PlanChangeProposal | undefined => {
    // De telling zegt al dat hij niet meetelt (engine/weekLogs.ts#leftOutOfCount).
    if (!isRemovedByPlan(triggers.get(s.id))) return undefined;
    const p = last.get(s.id);
    if (!p || reverted.has(p.id) || OWN_SITUATION.has(p.trigger)) return undefined;
    const item = (p.changes ?? []).filter((c) => c.plannedSessionId === s.id).at(-1);
    if (!item || item.action !== 'remove' || item.discard || item.leave) return undefined;
    const day = localDateOf(atOf(p));
    if (!ISO_DAY.test(day) || day > s.scheduledDate) return undefined;
    return p;
  };
  const out: string[] = [];
  for (const s of sessions) {
    if (!plainSkipped(s) || s.catchUp) continue;
    if (s.lock && (s.lock.by !== 'proposal' || !s.lock.proposalId || s.lock.wasYours || s.movedFromDate)) continue;
    const p = removedBy(s);
    if (!p || (s.lock && s.lock.proposalId !== p.id)) continue;
    out.push(s.id);
  }
  // De keten van een inhaal (I-374, docs/beslissingen/2026-12-10-vervangen-trainingen-weg-aanvulling.md): de bronrij
  // die het plan al weghaalde, kreeg daarna jouw slot van de inhaal, en een volgend voorstel haalde de inhaalrij weg.
  // Beide gaan, alleen samen. Het slot op beide is dat ene moment van de inhaal (storage/catchUpApply.ts schrijft
  // beide rijen met hetzelfde slot): later dan het voorstel op de bronrij, eerder dan dat op de inhaalrij. Zo blijft
  // wat je zelf oversloeg, en wat Ongedaan maken van de opruiming terugzette (dat slot is nieuwer dan beide).
  const rowById = new Map(sessions.map((s) => [s.id, s]));
  // Hoeveel rijen naar een bronrij wijzen: wijst er nog een, dan blijft de bronrij, anders wordt die andere een wees
  // en toont Week hem weer (engine/catchUp.ts#droppedCatchUps).
  const pointers = new Map<string, number>();
  for (const c of sessions) if (validCatchUp(c.catchUp)) pointers.set(c.catchUp.fromId, (pointers.get(c.catchUp.fromId) ?? 0) + 1);
  for (const c of sessions) {
    if (!validCatchUp(c.catchUp) || !plainSkipped(c)) continue;
    if (pointers.get(c.catchUp.fromId) !== 1) continue;
    const s = rowById.get(c.catchUp.fromId);
    if (!s || s.catchUp || !plainSkipped(s)) continue;
    if (c.lock?.by !== 'user' || s.lock?.by !== 'user' || c.lock.at !== s.lock.at) continue;
    const pc = removedBy(c);
    const ps = removedBy(s);
    if (!pc || !ps) continue;
    const at = Date.parse(c.lock.at);
    if (!(Date.parse(atOf(ps)) < at && at < Date.parse(atOf(pc)))) continue;
    for (const id of [s.id, c.id]) if (!out.includes(id)) out.push(id);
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
