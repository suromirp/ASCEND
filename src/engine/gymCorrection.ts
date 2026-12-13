// ASCEND: "Sportschool wijzigen", de sportschool van een krachtlog die achteraf een andere bleek (I-415, de zevende
// uitzondering op append-only, docs/beslissingen/2026-12-13-sportschool-van-een-log-corrigeren.md). Puur: geen React,
// geen opslag.
//
// De correctie is een laag over het log: `gymProfileId` blijft zoals het was. Elke berekening die per sportschool telt
// (voorschrift, kolom Vorige, toestelgewichten, kalibratie) leest de sportschool van een log via
// `effectiveGymProfileId`. Zonder geldige correctie geeft die precies `log.gymProfileId` terug, zodat met één
// sportschool, of zonder correctie, niets verandert.
//
// Een correctie geldt alleen als de vingerafdruk klopt: `gymProfileId` van het log is nog wat `wasGymProfileId` zegt
// (afwezig telt mee). Daarna wordt ze zonder fout genegeerd en blijft ze terug te zetten.
//
// Alleen de sportschool verandert. De sets, de gewichten en het verloop (`forgeLog`, met een meetset of startschatting
// van die dag) blijven zoals ze waren: het log zegt wat er echt gebeurde, de laag zegt waar het telt.

import type { GymCorrection, SessionLog } from '../models/training';

type Corrected = Pick<SessionLog, 'gymProfileId' | 'gymCorrection'>;

const MAX_GYM_ID = 60;
export const isGymId = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '' && v.length <= MAX_GYM_ID;

// Geldt deze correctie nog op dit log: vingerafdruk klopt, de nieuwe sportschool is een naam en een andere dan er stond.
function valid(log: Corrected): GymCorrection | undefined {
  const c = log.gymCorrection;
  if (!c || !isGymId(c.nowGymProfileId) || c.nowGymProfileId === c.wasGymProfileId) return undefined;
  if (c.wasGymProfileId !== log.gymProfileId) return undefined;
  return c;
}

// De sportschool van een log zoals hij geldt. Zonder geldige correctie: gewoon `gymProfileId`.
export function effectiveGymProfileId(log: Corrected): string | undefined {
  return valid(log)?.nowGymProfileId ?? log.gymProfileId;
}

// Het veld voor een sessie-invoer van het voorschrift: de sportschool zoals hij geldt, of niets.
export function gymField(log: Corrected): { gymProfileId?: string } {
  const id = effectiveGymProfileId(log);
  return id ? { gymProfileId: id } : {};
}

export interface ShownGym {
  correction: GymCorrection;
  // Wat het log zei (afwezig: de sportschool was niet bekend) en wat nu geldt.
  wasId: string | undefined;
  nowId: string;
}

// Wat het blad toont: de geldige correctie, of niets.
export function shownGymCorrection(log: Corrected): ShownGym | undefined {
  const c = valid(log);
  return c ? { correction: c, wasId: c.wasGymProfileId, nowId: c.nowGymProfileId } : undefined;
}

// Een correctie die in het log staat maar niet meer geldt (het log is intussen veranderd): het blad toont haar met
// "Geldt niet meer" en Terugzetten.
export function staleGymCorrection(log: Corrected): GymCorrection | undefined {
  return log.gymCorrection && !valid(log) ? log.gymCorrection : undefined;
}

// Een krachtlog kan een sportschool hebben: er staan oefeningen met sets in.
export const canHaveGym = (log: Pick<SessionLog, 'strengthData'>): boolean => Array.isArray(log.strengthData) && log.strengthData.length > 0;

// De sportschool van een log wijzigen. Een eerdere correctie gaat eruit (opnieuw wijzigen is terugzetten plus nieuw: de
// vingerafdruk is altijd het log zoals het is). Terug naar wat het log zelf zegt is geen correctie: gebruik dan
// undoGymCorrection. Geeft undefined als het niet kan (geen krachtlog, geen naam, niets veranderd).
export function correctGym(log: SessionLog, nowGymProfileId: string, at: string): SessionLog | undefined {
  if (!canHaveGym(log) || !isGymId(nowGymProfileId) || nowGymProfileId === log.gymProfileId) return undefined;
  const gymCorrection: GymCorrection = { ...(log.gymProfileId !== undefined ? { wasGymProfileId: log.gymProfileId } : {}), nowGymProfileId, at };
  return { ...log, gymCorrection };
}

// Terugzetten: haalt precies deze correctie weg (dit moment), niets anders. Zonder correctie blijft het veld weg,
// zoals bij een log dat er nooit een had. Geeft undefined als die correctie er niet (meer) staat.
export function undoGymCorrection(log: SessionLog, at: string): SessionLog | undefined {
  if (!log.gymCorrection || log.gymCorrection.at !== at) return undefined;
  const next: SessionLog = { ...log };
  delete next.gymCorrection;
  return next;
}

// Het log zonder correctie, voor wat bewust rauw leest en toch logs van buiten krijgt.
export function withoutGymCorrection<T extends Pick<SessionLog, 'gymCorrection'>>(log: T): T {
  if (!log || !('gymCorrection' in log)) return log;
  const next = { ...log };
  delete next.gymCorrection;
  return next;
}
