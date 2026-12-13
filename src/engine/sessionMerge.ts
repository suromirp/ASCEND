// ASCEND: de basis van samenvoegen en bijvullen (I-382 stap 1, docs/beslissingen/2026-12-12-samenvoegen-basis.md).
// Twee optionele velden op de geplande rij: `forgeAdd` op de gastheer, `mergedInto` op de gast. Plan, geen historie:
// geen log wordt geschreven of geraakt. Of een gast echt in zijn gastheer opging is nooit een vlag maar een afleiding,
// hier en nergens anders: wie gemist telt, leest `mergedGuestIds` (of de stand 'merged' van
// engine/sessionStatus.ts#deriveSessionStatus, die dezelfde set meekrijgt). Puur: geen React, geen IndexedDB.
//
// Een samengevoegde gast telt als niet gemist en niet als extra training (besluit, vraag 3): de reeks breekt niet en
// niets telt dubbel; het volume zit in het log van de gastheer. Vervalt de samenvoeging (gastheer overgeslagen, weg,
// of voorbij zonder log), dan leest de gast vanzelf weer als gemist. Niets wordt herschreven.

import type { ForgeAdd, ForgeAddItem, MergedInto, PlannedSession } from '../models/training';
import { mondayOfWeek } from '../utils/dates';
import { isDraftOpen } from './sessionStatus';

const nonEmpty = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const setCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 20;

function validItem(v: unknown): v is ForgeAddItem {
  if (typeof v !== 'object' || v === null) return false;
  const i = v as Record<string, unknown>;
  if ('exerciseId' in i) return nonEmpty(i.exerciseId) && setCount(i.sets) && !('slot' in i);
  if ('plus' in i) return nonEmpty(i.slot) && setCount(i.plus) && !('templateId' in i);
  return nonEmpty(i.slot) && nonEmpty(i.templateId) && setCount(i.sets);
}

// Een bruikbare `forgeAdd`: een bekende soort, een voorstel, een tijdstip, minstens één rij waar het voor is en
// minstens één toevoeging met sets. Bij merge alleen slots van de gast, bij topup alleen sets erbij of een nieuwe oefening.
export function validForgeAdd(v: unknown): v is ForgeAdd {
  if (typeof v !== 'object' || v === null) return false;
  const a = v as Record<string, unknown>;
  if (a.kind !== 'merge' && a.kind !== 'topup') return false;
  if (!nonEmpty(a.proposalId) || !nonEmpty(a.at)) return false;
  if (!Array.isArray(a.from) || a.from.length === 0 || !a.from.every(nonEmpty)) return false;
  if (!Array.isArray(a.add) || a.add.length === 0 || !a.add.every(validItem)) return false;
  const merge = a.kind === 'merge';
  if (!a.add.every((i) => merge === ('templateId' in (i as object)))) return false;
  if (a.keepOnly !== undefined && !(merge && a.keepOnly === 'compound')) return false;
  if (a.minutes !== undefined) {
    const m = a.minutes as Record<string, unknown> | null;
    if (typeof m !== 'object' || m === null || !(typeof m.before === 'number' && m.before >= 0) || !(typeof m.after === 'number' && m.after >= 0)) return false;
  }
  return true;
}

export function validMergedInto(v: unknown): v is MergedInto {
  if (typeof v !== 'object' || v === null) return false;
  const m = v as Record<string, unknown>;
  return nonEmpty(m.hostId) && nonEmpty(m.at) && nonEmpty(m.proposalId);
}

type MergeRow = Pick<PlannedSession, 'id' | 'scheduledDate' | 'status'> & Partial<Pick<PlannedSession, 'forgeAdd' | 'mergedInto'>>;

// De gastheer waar deze gast in opging, als de verwijzing klopt: de gastheer bestaat, is een andere rij, wijst met een
// merge terug naar de gast (zelfde voorstel) en ligt in dezelfde week (besluit, vraag 2). Zegt niets over gedaan.
export function mergeHostOf<T extends MergeRow>(guest: MergeRow, sessions: readonly T[] | ReadonlyMap<string, T>): T | undefined {
  const into = guest.mergedInto;
  if (!validMergedInto(into) || into.hostId === guest.id) return undefined;
  const host = 'get' in sessions ? (sessions as ReadonlyMap<string, T>).get(into.hostId) : (sessions as readonly T[]).find((s) => s.id === into.hostId);
  if (!host || !validForgeAdd(host.forgeAdd)) return undefined;
  const add = host.forgeAdd;
  if (add.kind !== 'merge' || add.proposalId !== into.proposalId || !add.from.includes(guest.id)) return undefined;
  if (mondayOfWeek(host.scheduledDate) !== mondayOfWeek(guest.scheduledDate)) return undefined;
  return host;
}

// De gasten waarvan de samenvoeging nu geldt: de gast is voorbij (alleen een gemiste training gaat op in een andere;
// een gast die je naar vandaag of later zette is weer gewoon open, Warden M3), heeft zelf geen log en staat niet op
// overgeslagen; de gastheer
// klopt (mergeHostOf), staat niet op overgeslagen en is gedaan (een log), loopt nog in Forge, of is vandaag of later.
// Een gastheer die voorbij is zonder log laat de samenvoeging vervallen: de gast leest dan weer als gemist.
// `pending`: de gasten waarvan de gastheer nog niet gedaan is (voor de tekst in een latere stap).
export function mergedGuests(
  sessions: readonly MergeRow[],
  loggedIds: ReadonlySet<string | undefined>,
  today: string,
  openDraft?: string,
): { ids: ReadonlySet<string>; pending: ReadonlySet<string> } {
  const ids = new Set<string>();
  const pending = new Set<string>();
  if (!sessions.some((s) => s.mergedInto !== undefined)) return { ids, pending };
  const byId = new Map(sessions.map((s) => [s.id, s]));
  for (const guest of sessions) {
    if (guest.mergedInto === undefined || guest.status === 'skipped' || loggedIds.has(guest.id) || guest.scheduledDate >= today) continue;
    const host = mergeHostOf(guest, byId);
    if (!host || host.status === 'skipped') continue;
    const done = loggedIds.has(host.id);
    if (!done && host.scheduledDate < today && !isDraftOpen(host, openDraft, today)) continue;
    ids.add(guest.id);
    if (!done) pending.add(guest.id);
  }
  return { ids, pending };
}

export function mergedGuestIds(sessions: readonly MergeRow[], loggedIds: ReadonlySet<string | undefined>, today: string, openDraft?: string): ReadonlySet<string> {
  return mergedGuests(sessions, loggedIds, today, openDraft).ids;
}

// Bijvullen (I-387): hoeveel sets een `forgeAdd` soort topup erbij zet, voor de tekst.
export const topUpSetsOf = (add: Pick<ForgeAdd, 'add'>): number => add.add.reduce((n, i) => n + ('plus' in i ? i.plus : i.sets), 0);

// Of een catchUp-verwijzing bruikbaar is: een id en een datum. De ene toets, ook voor engine/catchUp.ts#validCatchUp
// (die leest hem hier, zonder import-kring).
export function validCatchUp(v: unknown): v is { fromId: string; fromDate: string } {
  if (typeof v !== 'object' || v === null) return false;
  const c = v as Record<string, unknown>;
  return typeof c.fromId === 'string' && c.fromId.length > 0 && typeof c.fromDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.fromDate);
}

// De gemiste rijen die ingehaald zijn: een inhaalrij (catchUp.fromId) die niet overgeslagen is. Dezelfde regel als
// engine/catchUp.ts#caughtUpMap.
export function caughtUpFromIds(sessions: readonly (Pick<PlannedSession, 'status'> & Partial<Pick<PlannedSession, 'catchUp'>>)[]): ReadonlySet<string> {
  const out = new Set<string>();
  for (const s of sessions) if (s.status !== 'skipped' && validCatchUp(s.catchUp)) out.add(s.catchUp.fromId);
  return out;
}

type TopUpRow = MergeRow & Partial<Pick<PlannedSession, 'catchUp'>>;

// Bijvullen (I-387): de ene toets of een bijvulling voor een gemiste rij vervallen is. Vervallen als die rij alsnog een
// log kreeg, samengevoegd is, ingehaald is, of weer open is: je zette hem zelf naar vandaag of later (dezelfde
// datumtoets als mergedGuests). Zelf overgeslagen na Akkoord vervalt niet (besluit). toppedUpIds, forgeSlots.ts en
// topUpProposal.ts#topUpNoteFor lezen alleen deze functie.
export function topUpLapsedFor(sessions: readonly TopUpRow[], loggedIds: ReadonlySet<string | undefined>, today: string): (fromId: string) => boolean {
  const merged = mergedGuests(sessions, loggedIds, today).ids;
  const caught = caughtUpFromIds(sessions);
  const byId = new Map(sessions.map((s) => [s.id, s]));
  return (id) => {
    if (loggedIds.has(id) || merged.has(id) || caught.has(id)) return true;
    const row = byId.get(id);
    return !!row && row.status !== 'skipped' && row.scheduledDate >= today;
  };
}

// De gemiste rijen waarvan de sets nu bijgevuld zijn (I-387): een ontvanger met een geldige `forgeAdd` soort topup die
// niet overgeslagen is en gedaan is of nog komt, en een bijvulling die niet vervallen is (topUpLapsedFor). Zo'n rij haal
// je niet ook nog in (catchUp.ts, `pause.toppedUp`): dan telde hij dubbel.
export function toppedUpIds(sessions: readonly TopUpRow[], loggedIds: ReadonlySet<string | undefined>, today: string): ReadonlySet<string> {
  const out = new Set<string>();
  const lapsed = topUpLapsedFor(sessions, loggedIds, today);
  for (const r of sessions) {
    const add = r.forgeAdd;
    if (add?.kind !== 'topup' || !validForgeAdd(add) || r.status === 'skipped') continue;
    if (!loggedIds.has(r.id) && r.scheduledDate < today) continue;
    for (const id of add.from) if (!lapsed(id)) out.add(id);
  }
  return out;
}
