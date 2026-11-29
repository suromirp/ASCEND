// ASCEND: de sleuteltocht (I-186). Een wandeling die de plekregel (engine/placeAdvice.ts) voor de buitenklok laat
// gaan: hij is de rit waard omdat je daar je spullen en je lijf onder echte omstandigheden test, niet om de
// afdaling alleen. Onderzoek: docs/onderzoek/Echte heuvels of thuis.md, regel C punt 2 (generale repetitie, de
// eerste keer met het tochtgewicht). Puur en deterministisch: geen React, geen klok, bewaart niets en plant niets.
//
// API
//   keyHikeOf(input: KeyHikeInput): KeyHike | undefined
//     - { kind: 'rehearsal' }: de generale repetitie. De langste geplande wandeling van 8 weken tot 10 dagen voor
//       de tocht, minstens REHEARSAL_MIN_MINUTES, en in dat venster nog niet langer gelogd. Bij gelijke lengte de
//       eerste. Zonder planning (plannedSessions en templates) geen generale repetitie.
//     - { kind: 'firstPack', packKg, tripPackKg }: de eerste keer met het tochtgewicht. De rugzak van deze
//       training is minstens het rugzakdoel van je programma, geen log droeg dat al, en geen eerdere geplande
//       wandeling vanaf vandaag vraagt het ook.
//   Gaan ze allebei op, dan telt de generale repetitie.
//
// Wat niet telt: een back-to-back weekend en de mijlpalen (schoenen, rugzak, stokken) uit het onderzoek; die
// herkent de regel nog niet.

import type { Program } from '../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import { daysBetween } from '../utils/dates';
import { progressionTarget } from './programLayout';
import { plannedMinutesOf } from './substitutions';
import { walkKind } from './routeTarget';
import { templateSport } from './sports';

// Het venster van de generale repetitie: van 8 weken tot 10 dagen voor de tocht (regel D, fase "8 tot 2 weken";
// de laatste 10 dagen geen nieuwe of grotere afdaling).
export const REHEARSAL_FROM_DAYS = 56;
export const REHEARSAL_UNTIL_DAYS = 10;
// Een generale repetitie is ongeveer een tochtdag: korter dan drie uur telt niet (praktijkregel).
export const REHEARSAL_MIN_MINUTES = 180;

export type KeyHike = { kind: 'rehearsal' } | { kind: 'firstPack'; packKg: number; tripPackKg: number };

export interface KeyHikeInput {
  template: SessionTemplate;
  date: string;
  today: string;
  // De lengte van deze training in minuten, zoals de Briefing hem toont.
  minutes: number;
  // De eerste dag van de tocht; zonder tocht geen generale repetitie.
  tripDate?: string;
  // Het programma: de rugzakladder en het rugzakdoel (Program.packTargetKg). Zonder geen eerste keer met het
  // tochtgewicht.
  program?: Program | null;
  logs?: readonly SessionLog[];
  sessionId?: string;
  plannedSessions?: readonly PlannedSession[];
  templates?: readonly SessionTemplate[];
}

const isWalk = (t: SessionTemplate) => walkKind(t) === 'walk' || (templateSport(t) === 'hiking' && t.type !== 'recovery');

// De rugzak van een geplande wandeling: de ladder van het programma, anders het sjabloon.
function packOf(t: SessionTemplate, date: string, program: Program | null | undefined): number {
  return progressionTarget(t, program ?? undefined, date)?.step.backpackKg ?? t.outdoorTarget?.backpackWeightKg ?? 0;
}

const logPack = (l: SessionLog) => l.outdoorData?.backpackWeightKg ?? 0;

// De andere geplande wandelingen die nog kunnen: niet overgeslagen, niet gelogd, vanaf vandaag.
function openWalks(input: KeyHikeInput): { p: PlannedSession; t: SessionTemplate }[] {
  const done = new Set((input.logs ?? []).map((l) => l.plannedSessionId).filter(Boolean));
  const out: { p: PlannedSession; t: SessionTemplate }[] = [];
  for (const p of input.plannedSessions ?? []) {
    if (p.id === input.sessionId || p.status === 'skipped' || done.has(p.id) || p.scheduledDate < input.today) continue;
    const t = input.templates?.find((x) => x.id === p.templateId);
    if (t && isWalk(t)) out.push({ p, t });
  }
  return out;
}

const before = (a: { date: string; id: string }, b: { date: string; id: string }) => a.date < b.date || (a.date === b.date && a.id < b.id);

function isRehearsal(input: KeyHikeInput): boolean {
  // Zonder planning weet de regel niet of dit de langste is: dan geen generale repetitie.
  if (!input.tripDate || !input.plannedSessions || !input.templates) return false;
  const inWindow = (date: string) => {
    const d = daysBetween(date, input.tripDate as string);
    return d > REHEARSAL_UNTIL_DAYS && d <= REHEARSAL_FROM_DAYS;
  };
  const minutes = Math.round(input.minutes);
  if (!inWindow(input.date) || minutes < REHEARSAL_MIN_MINUTES) return false;
  const own = { date: input.date, id: input.sessionId ?? '' };
  for (const { p, t } of openWalks(input)) {
    if (!inWindow(p.scheduledDate)) continue;
    const m = Math.round(plannedMinutesOf(p, t, input.program));
    if (m > minutes || (m === minutes && before({ date: p.scheduledDate, id: p.id }, own))) return false;
  }
  // Al een wandeling van die lengte gelogd in het venster: de repetitie is geweest.
  for (const l of input.logs ?? []) {
    if (l.plannedSessionId && l.plannedSessionId === input.sessionId) continue;
    const t = input.templates?.find((x) => x.id === l.templateId);
    if ((t ? isWalk(t) : l.type === 'hiking') && inWindow(l.completedDate) && l.completedDate < input.date && l.durationMinutes >= minutes) return false;
  }
  return true;
}

function firstPack(input: KeyHikeInput): KeyHike | undefined {
  const trip = input.program?.packTargetKg;
  if (!trip || !Number.isFinite(trip) || trip <= 0) return undefined;
  const packKg = packOf(input.template, input.date, input.program);
  if (packKg < trip) return undefined;
  if ((input.logs ?? []).some((l) => l.completedDate < input.date && logPack(l) >= trip)) return undefined;
  const own = { date: input.date, id: input.sessionId ?? '' };
  for (const { p, t } of openWalks(input)) {
    if (before({ date: p.scheduledDate, id: p.id }, own) && packOf(t, p.scheduledDate, input.program) >= trip) return undefined;
  }
  return { kind: 'firstPack', packKg, tripPackKg: trip };
}

export function keyHikeOf(input: KeyHikeInput): KeyHike | undefined {
  if (!isWalk(input.template)) return undefined;
  if (isRehearsal(input)) return { kind: 'rehearsal' };
  return firstPack(input);
}
