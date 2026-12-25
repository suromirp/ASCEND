// Which fields the form asks for, shared by the training screen and the "Hoe ging het?" sheet.

import { createContext } from 'react';
import type { SessionTemplate, SessionVariant } from '../../../models/training';
import { getModalities, modalitySport } from '../../../data/modalities';
import { isSportEnabled, type EnabledSports } from '../../../engine/history/sports';
import { shortPlaceLabels } from '../../../engine/route/trainingPlace';
import type { LogForm } from './useLogForm';

export const VARIANT_LABEL: Record<SessionVariant, string> = { full: 'Volledig', short: 'Kort', minimum: 'Minimum', custom: 'Aangepast' };

export function placeLabel(template: SessionTemplate): string {
  return template.type === 'recovery' ? 'Wat doe je vandaag?' : 'Waar train je?';
}
export function showsPlace(form: Pick<LogForm, 'shape' | 'values'>, template: SessionTemplate): boolean {
  return form.shape.hasModalities && form.values.guidanceMode === 'ascend_guided' && (getModalities(template.id)?.length ?? 0) > 1;
}

// For a planned training of a past day (that day or today), or a loose training (up to 60 days back).
export function asksDoneOn(form: Pick<LogForm, 'plannedInPast'>, plannedSessionId: string | undefined): boolean {
  return form.plannedInPast || !plannedSessionId;
}

// Pain without a place is no answer: Opslaan is off until there is a place or a no.
export function painWhereMissing(asked: boolean | undefined, value: readonly unknown[]): boolean {
  return asked === true && value.length === 0;
}

// Upper body strength asks it too, because a shoulder that hurts also adjusts the plan.
export function asksPain(template: SessionTemplate): boolean {
  return template.type === 'cardio' || template.type === 'hiking' || template.type === 'strength';
}

// True in the "Hoe ging het?" sheet: Opslaan is the only mint there, so a chosen chip is quiet, and every field is 44
// px high.
export const SheetMode = createContext(false);

// The short questions in the sheet. Nothing in it is required beyond what is already filled in, so no question says
// "(optioneel)".
export const SHORT_TEXT = {
  feel: 'Ten opzichte van normaal',
  rpe: 'Zwaarte, 1 tot 10',
  rpeInfo: 'Hoe zwaar voelde de hele training (RPE)? 1 en 2 is heel rustig, 3 en 4 rustig, 5 en 6 stevig, 8 en 9 hard, 10 alles wat je had.',
  legs: 'Benen bij het inlopen',
} as const;

// The places the sheet shows, as in the Briefing: a locked place or a sport that is off drops out, unless it is
// already chosen. The chip in step 2 and the heading of step 1 both read this.
export function visiblePlaces(template: SessionTemplate, selected: string | undefined, enabledSports?: Partial<EnabledSports>): { key: string; label: string; short: string }[] {
  const places = (getModalities(template.id) ?? []).filter((m) => m.key === selected || (!m.locked && isSportEnabled(modalitySport(m.key), enabledSports)));
  const short = shortPlaceLabels(places.map((m) => m.label));
  return places.map((m, i) => ({ key: m.key, label: m.label, short: short[i] }));
}

// "Buiten" or "Loopband", the same as on the chip in step 2.
export function chosenPlaceLabel(template: SessionTemplate, modalityKey: string | undefined, enabledSports?: Partial<EnabledSports>): string | undefined {
  return visiblePlaces(template, modalityKey, enabledSports).find((p) => p.key === modalityKey)?.short;
}

// Easy running between hard parts only exists with at least two of them. Warming up and cooling down are easy too, but
// lie around the hard part: a test run has nothing in between.
export function restBetweenHard(steps: readonly { intensity: number }[]): boolean {
  const first = steps.findIndex((s) => s.intensity >= 3);
  if (first < 0) return false;
  const last = steps.length - 1 - [...steps].reverse().findIndex((s) => s.intensity >= 3);
  return steps.slice(first, last + 1).some((s) => s.intensity <= 2);
}
