// ASCEND: tijd per training, een bovengrens (I-247, testpersonen 1 december). Wie in de start zei "30 minuten per
// training" kreeg lopen van 35 tot 77 minuten en kracht die groeide naar 75: de start vroeg het niet en niets begrensde
// de lengte. De instelling Trainingstijd per dag kiest alleen een dag waar een training past.
//
// Wat het doet. `AppSettings.sessionCap` (30, 45, 60, 75 of 90 minuten; zonder veld geen grens, het advies) is een
// duurregister zoals de rustige instap: `engine/substitutions.ts#resolveEffectiveFullDuration` geeft nooit meer dan de
// grens, dus Week, Vandaag, het voorstel en de planningsronde noemen hetzelfde getal. Een wedstrijd, test of ijktocht is
// een vaste afstand of meting en blijft zoals hij is; een rij met een eigen vaste lengte (PlannedSession.plannedMinutes)
// is jouw keuze en blijft ook. Forge leest dezelfde grens naast zijn eigen keuze (`engine/forgeTimeCap.ts#capForTemplate`).
//
// Kan het doel er niet in, dan zegt het voorstel dat in één zin (`sessionCapLine`); de grens wordt nooit stil opgerekt.
// Hoe de inhoud van een krachttraining bij de tijd past (welke oefeningen, hoeveel sets per golf) hoort bij I-240.
//
// Puur, met een register dat state/planningSync.ts zet en een voorstel via withDurationScope meegeeft.

import type { SessionTemplate } from '../models/training';
import { hasRole } from './templateRoles';

export const SESSION_CAP_OPTIONS = [30, 45, 60, 75, 90] as const;
export type SessionCap = (typeof SESSION_CAP_OPTIONS)[number];

// Alleen een bekende waarde; al het andere is geen grens.
export function parseSessionCap(raw: unknown): SessionCap | undefined {
  return SESSION_CAP_OPTIONS.find((m) => m === raw);
}

// Een wedstrijd, test of ijktocht is geen training die je korter maakt.
export function capsTemplate(template: Pick<SessionTemplate, 'id' | 'roles'>): boolean {
  return !hasRole(template, 'race') && !hasRole(template, 'test') && !hasRole(template, 'calibration');
}

// Het register: 0 is geen grens. Leeg in elke pure test.
let sessionCap = 0;
export function setSessionCap(raw: unknown): void {
  sessionCap = parseSessionCap(raw) ?? 0;
}
export function currentSessionCap(): number {
  return sessionCap;
}

// De lengte met de grens erop.
export function cappedMinutes(minutes: number, template: Pick<SessionTemplate, 'id' | 'roles'>, cap: number = sessionCap): number {
  return cap > 0 && capsTemplate(template) ? Math.min(minutes, cap) : minutes;
}

export interface CapCut {
  name: string;
  // Wat het plan zonder grens zou vragen.
  wanted: number;
}

// De ene eerlijke zin als de grens een training inkort: de training die het meest vraagt. Zonder inkorting niets.
export function sessionCapLine(cap: number, cuts: CapCut[], withGoal: boolean): string | undefined {
  if (!(cap > 0) || cuts.length === 0) return undefined;
  const most = [...cuts].sort((a, b) => b.wanted - a.wanted || a.name.localeCompare(b.name))[0];
  return withGoal
    ? `Je doel vraagt trainingen tot ${most.wanted} minuten (${most.name}); met ${cap} minuten per training blijft het plan daaronder, en dat maakt je doel lastiger te halen.`
    : `Met ${cap} minuten per training blijven je trainingen korter dan het plan ze wil (${most.name} tot ${most.wanted} minuten).`;
}
