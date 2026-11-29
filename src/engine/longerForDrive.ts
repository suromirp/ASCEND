// ASCEND: het voorstel Maak hem langer en rijd (I-185). Als de plekregel (engine/placeAdvice.ts) buiten wilde en
// alleen regel 0 de rit tegenhield (de training is te kort voor de rijtijd), stelt de app voor deze ene geplande
// training langer te maken. Een voorstel met Akkoord, nooit stil: zonder Akkoord verandert de planning niet.
// Onderzoek: docs/onderzoek/Echte heuvels of thuis.md, regel 0. Ontwerp: docs/visie/Ontwerp langer en rijd.md.
// Puur en deterministisch: geen React, geen opslag, geen klok (vandaag en het moment komen binnen).
//
// API
//   resolveLongerForDrive(raw): 'on' | 'off'                      de instelling Langer maken voor de rit, advies aan
//   longerForDriveOffer(input): LongerForDriveOffer | undefined    of het voorstel er staat, met de getallen
//   longerForDriveProposal(offer, at, id): PlanChangeProposal      wat Akkoord schrijft (één 'keep' met de nieuwe lengte)
//   longerForDriveText(offer, advice): { line, key?, sub, why }    de teksten
//   parseLongerDeclines(raw): string[] | undefined                 Liever niet, per training (id van de rij)

import type { PlanChangeProposal } from '../models/planChange';
import type { PlannedSession, SessionLog } from '../models/training';
import { keyReason, type PlaceAdvice, type PlaceAdviceSpot } from './placeAdvice';

export type LongerForDriveSetting = 'on' | 'off';
export const LONGER_FOR_DRIVE_ADVICE: LongerForDriveSetting = 'on';
export const resolveLongerForDrive = (raw: unknown): LongerForDriveSetting => (raw === 'on' || raw === 'off' ? raw : LONGER_FOR_DRIVE_ADVICE);

// Nooit meer dan twee keer zo lang: een training van 45 minuten wordt geen tocht van drie uur.
export const LONGER_MAX_FACTOR = 2;
// Zoveel Liever niet onthoudt de app hoogstens; de oudste valt eraf.
export const LONGER_DECLINES_MAX = 200;

export interface LongerForDriveOffer {
  // Vast per training: na Liever niet komt het voor deze rij niet terug, ook niet als hij verschuift.
  id: string;
  sessionId: string;
  date: string;
  fromMinutes: number;
  toMinutes: number;
  spot: PlaceAdviceSpot;
  factor: number;
}

export interface LongerForDriveInput {
  advice: PlaceAdvice | undefined;
  session: PlannedSession | undefined;
  // De lengte zoals de Briefing hem toont (de vaste lengte van de rij, anders de volle duur).
  minutes: number;
  today: string;
  logs: readonly SessionLog[];
  setting: unknown;
  // Wanneer adviseert de app de rit (de factor van regel 0); bij Nooit geen voorstel.
  driveFactor: unknown;
  declined: readonly string[] | undefined;
}

export const longerOfferId = (sessionId: string) => `longer:${sessionId}`;

export function longerForDriveOffer(input: LongerForDriveInput): LongerForDriveOffer | undefined {
  const { advice, session } = input;
  if (resolveLongerForDrive(input.setting) === 'off') return undefined;
  if (!advice || advice.kind !== 'advice' || advice.rule !== '0' || !advice.pays || !session) return undefined;
  const factor = input.driveFactor;
  if (factor !== 2 && factor !== 3 && factor !== 4 && factor !== undefined) return undefined;
  if (session.status === 'skipped' || session.scheduledDate < input.today) return undefined;
  // Historie: een gelogde training verandert nooit.
  if (input.logs.some((l) => l.plannedSessionId === session.id)) return undefined;
  // Een training die jij zelf neerzette of op lengte zette, blijft jouw keuze: Akkoord zou jouw slot vervangen.
  if (session.lock?.by === 'user') return undefined;
  if ((input.declined ?? []).includes(session.id)) return undefined;
  const from = Math.round(input.minutes);
  const to = advice.pays.minutes;
  if (!(to > from) || to > LONGER_MAX_FACTOR * from) return undefined;
  return { id: longerOfferId(session.id), sessionId: session.id, date: session.scheduledDate, fromMinutes: from, toMinutes: to, spot: advice.pays.spot, factor: factor ?? 3 };
}

// Akkoord: dezelfde dag, een vaste lengte. Een 'keep' met plannedMinutes, geen 'move': een move zet de status op
// verplaatst. Zoals elk aangenomen voorstel krijgt de rij het slot van het voorstel.
export function longerForDriveProposal(offer: LongerForDriveOffer, at: string, id: string): PlanChangeProposal {
  const reason = `Langer voor de rit naar ${offer.spot.name}: ${offer.fromMinutes} naar ${offer.toMinutes} minuten.`;
  return {
    id,
    trigger: 'place_longer',
    issue: 'Langer voor de rit',
    changes: [{ plannedSessionId: offer.sessionId, action: 'keep', fromDate: offer.date, toDate: offer.date, plannedMinutes: offer.toMinutes, fromMinutes: offer.fromMinutes, toMinutes: offer.toMinutes, reason, generatedBy: ['engine/longerForDrive.ts', 'PLACE-RULE-0'] }],
    alternatives: [],
    consequences: `Hij duurt nu ${offer.toMinutes} minuten.`,
    explanation: reason,
    createdAt: at,
  };
}

// De getallen staan één keer: de rijtijd, Z en de lengte nu staan al in de zin van regel 0 (de reden in Waarom dit
// advies) en in het blok; de alinea erbij noemt alleen wat nieuw is, de factor en de weg terug (I-192). Is de
// training een sleuteltocht, dan zegt het blok in één zin waarom juist deze de rit waard is (regel K, I-193).
export function longerForDriveText(offer: LongerForDriveOffer, advice: PlaceAdvice): { line: string; key?: string; sub: string; why: string } {
  const near = advice.kind === 'advice' && advice.stand === 'nearer' && advice.spot ? advice.spot.name : undefined;
  const key = advice.kind === 'advice' && advice.key ? keyReason(advice.key) : undefined;
  return {
    line: `Maak hem ${offer.toMinutes} minuten en rijd naar ${offer.spot.name}, dan loont de rit.`,
    ...(key ? { key } : {}),
    sub: `Nu duurt hij ${offer.fromMinutes} minuten. Zonder Akkoord blijft hij zo en train je ${near ? `bij ${near}` : 'thuis'}.`,
    why: `Je stelde in dat de rit loont vanaf ${offer.factor} keer de rijtijd. Akkoord maakt alleen deze training langer, en Ongedaan maken zet hem terug.`,
  };
}

// Liever niet: een lijst met id's van geplande trainingen, alleen toevoegen. Rommel valt weg.
export function parseLongerDeclines(raw: unknown): { list: string[] | undefined; skipped: number } {
  if (raw === undefined) return { list: undefined, skipped: 0 };
  if (!Array.isArray(raw)) return { list: undefined, skipped: 1 };
  const seen = new Set<string>();
  let skipped = 0;
  for (const v of raw) {
    if (typeof v !== 'string' || v.length === 0 || v.length > 200) skipped++;
    else seen.add(v);
  }
  return { list: [...seen].slice(-LONGER_DECLINES_MAX), skipped };
}

export const withLongerDecline = (list: readonly string[] | undefined, sessionId: string): string[] =>
  [...(list ?? []).filter((x) => x !== sessionId), sessionId].slice(-LONGER_DECLINES_MAX);
