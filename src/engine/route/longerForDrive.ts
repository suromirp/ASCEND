// The proposal "Maak hem langer en rijd": when the place rule wanted outdoors and only rule 0
// (too short for the drive) held it back, this planned training can be made longer. Only with
// Akkoord. Pure: today and the moment come in.

import type { PlanChangeProposal } from '../../models/planChange';
import type { PlannedSession, SessionLog } from '../../models/training';
import { keyReason, type PlaceAdvice, type PlaceAdviceSpot } from './placeAdvice';

export type LongerForDriveSetting = 'on' | 'off';
const LONGER_FOR_DRIVE_ADVICE: LongerForDriveSetting = 'on';
export const resolveLongerForDrive = (raw: unknown): LongerForDriveSetting => (raw === 'on' || raw === 'off' ? raw : LONGER_FOR_DRIVE_ADVICE);

// Never more than twice as long: 45 minutes does not become a three hour walk.
const LONGER_MAX_FACTOR = 2;
// At most this many "Liever niet" are remembered; the oldest drops.
export const LONGER_DECLINES_MAX = 200;

export interface LongerForDriveOffer {
  // Fixed per training: after "Liever niet" it does not return for this row, even when moved.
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
  // The length as the Briefing shows it (fixed length of the row, else the full duration).
  minutes: number;
  today: string;
  logs: readonly SessionLog[];
  setting: unknown;
  // The factor of rule 0; with Nooit there is no proposal.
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
  // A logged training never changes.
  if (input.logs.some((l) => l.plannedSessionId === session.id)) return undefined;
  // A training you placed or sized yourself stays your choice: Akkoord would replace your lock.
  if (session.lock?.by === 'user') return undefined;
  if ((input.declined ?? []).includes(session.id)) return undefined;
  const from = Math.round(input.minutes);
  const to = advice.pays.minutes;
  if (!(to > from) || to > LONGER_MAX_FACTOR * from) return undefined;
  return { id: longerOfferId(session.id), sessionId: session.id, date: session.scheduledDate, fromMinutes: from, toMinutes: to, spot: advice.pays.spot, factor: factor ?? 3 };
}

// Same day, fixed length: a 'keep' with plannedMinutes, not a 'move', which would mark it moved.
// Like any accepted proposal the row gets the proposal lock.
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

// The numbers appear once: drive time, distance and current length are already in rule 0's
// sentence, so the paragraph only adds the factor and the way back. A key walk says in one
// sentence why this one is worth the drive.
export function longerForDriveText(offer: LongerForDriveOffer, advice: PlaceAdvice): { line: string; key?: string; sub: string; why: string } {
  const near = advice.kind === 'advice' && advice.state === 'nearer' && advice.spot ? advice.spot.name : undefined;
  const key = advice.kind === 'advice' && advice.key ? keyReason(advice.key) : undefined;
  return {
    line: `Maak hem ${offer.toMinutes} minuten en rijd naar ${offer.spot.name}, dan loont de rit.`,
    ...(key ? { key } : {}),
    sub: `Nu duurt hij ${offer.fromMinutes} minuten. Zonder Akkoord blijft hij zo en train je ${near ? `bij ${near}` : 'thuis'}.`,
    why: `Je stelde in dat de rit loont vanaf ${offer.factor} keer de rijtijd. Akkoord maakt alleen deze training langer, en Ongedaan maken zet hem terug.`,
  };
}

// "Liever niet" ids of planned trainings, append only. Junk drops.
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
