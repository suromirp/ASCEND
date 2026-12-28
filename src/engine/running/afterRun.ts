// "Hoe ging het?" after a training the watch ticked off: a row in "Je dag" opens a sheet with the same
// questions as filling in by hand. What the watch knows is shown, not asked. Plans nothing.

import type { SessionLog } from '../../models/training';
import { coreText } from '../../text/core';
import { pendingQuestions, type AutoLogged, type AutoQuestion } from '../core/autoTick';
import { formatNumberNL } from '../../utils/number';

/** Setting "Vragen na je loop". */
export type AfterRunQuestions = 'short' | 'all';
export const AFTER_RUN_QUESTIONS_DEFAULT: AfterRunQuestions = 'short';

/** Reads defensively: a backup can come from an older or damaged version. */
export function resolveAfterRunQuestions(raw: unknown): AfterRunQuestions {
  return raw === 'all' || raw === 'short' ? raw : AFTER_RUN_QUESTIONS_DEFAULT;
}

/** What the sheet asks or offers. `sweat`: weight afterwards, `trim`: cut the activity, `strava`: the text for Strava. */
export type AfterRunField = 'feel' | 'pain' | 'rpe' | 'sweat' | 'trim' | 'strava';

// Effort stays in the short form: without it the load uses the effort of the plan
// (engine/goals/standing.ts#weeklyLoad), so an easy run that felt hard counts as easy.
const FIRST: readonly AfterRunField[] = ['feel', 'pain', 'rpe'];
const MORE: readonly AfterRunField[] = ['sweat', 'trim', 'strava'];

/** The fields in step 1 and behind "Meer". With "Alles" there is no "Meer". */
export function afterRunSteps(mode: AfterRunQuestions): { first: AfterRunField[]; more: AfterRunField[] } {
  return mode === 'all' ? { first: [...FIRST, ...MORE], more: [] } : { first: [...FIRST], more: [...MORE] };
}

// Only what exists for this log, so the row "Meer" promises nothing that is not there.
export type AfterRunHas = Record<AfterRunField, boolean>;
export function availableFields(fields: readonly AfterRunField[], has: AfterRunHas): AfterRunField[] {
  return fields.filter((f) => has[f]);
}

/** The same rules as filling in by hand: a rest day has no feel, pain or effort, and pain is asked only
 * for running, walking, cycling and heavy legs. */
export function afterRunHas(input: { templateType: string | undefined; pain: boolean; sweat: boolean; trim: boolean; strava: boolean }): AfterRunHas {
  const rest = input.templateType === 'recovery';
  return { feel: !rest, pain: !rest && input.pain, rpe: !rest, sweat: input.sweat, trim: input.trim, strava: input.strava };
}

const MORE_WORD: Partial<Record<AfterRunField, string>> = { sweat: 'gewicht na', trim: 'inkorten', strava: 'tekst voor Strava' };

/** The line under the row "Meer". */
export function afterRunMoreLine(fields: readonly AfterRunField[]): string {
  const line = fields.map((f) => MORE_WORD[f]).filter(Boolean).join(', ');
  return line.charAt(0).toUpperCase() + line.slice(1);
}

export function afterRunTitle(templateName: string | undefined): string {
  return templateName ? `${templateName} is afgevinkt` : 'Training afgevinkt';
}

/** What the watch log knows, on one line. Under 1 m the climb is left out. */
export function afterRunFacts(log: Pick<SessionLog, 'durationMinutes' | 'cardioData' | 'outdoorData' | 'completedDate'>, dayLabel: (iso: string) => string): string {
  const metric = log.cardioData ?? log.outdoorData;
  const parts = [`${Math.round(log.durationMinutes)} min`];
  if (metric?.distanceKm) parts.push(`${formatNumberNL(metric.distanceKm, 1)} km`);
  if (metric?.elevationGainM && metric.elevationGainM >= 1) parts.push(`+${formatNumberNL(metric.elevationGainM, 0)} m`);
  parts.push(dayLabel(log.completedDate));
  return parts.join(', ');
}

/** Without an answer and without a weight the button says "Klaar". */
export function afterRunSaveLabel(answered: boolean): 'Opslaan' | 'Klaar' {
  return answered ? 'Opslaan' : 'Klaar';
}

/** The row names what you already said, so it does not ask that again as if nothing was answered. */
export function afterRunRowLabel(log: Pick<SessionLog, 'subjectiveFeel'>): string {
  return log.subjectiveFeel ? coreText.feelGiven(coreText.feel[log.subjectiveFeel]) : AFTER_RUN_TEXT.row;
}

/** The training the row "Hoe ging het?" names is not listed a second time in "Je dag". */
export function withoutAskedTraining<T extends { id: string }>(sessions: T[], askedPlannedId: string | undefined): T[] {
  return askedPlannedId ? sessions.filter((s) => s.id !== askedPlannedId) : sessions;
}

/** The newest open question. Without a connection, or with watch trainings off, there is none. */
export function openAfterRunQuestion(state: { use: { activities: boolean }; autoLogged: AutoLogged[] } | null | undefined, logs: SessionLog[], now: Date = new Date()): AutoQuestion | undefined {
  if (!state?.use.activities) return undefined;
  return pendingQuestions(state.autoLogged, logs, now)[0];
}

// Time limit for "Opslaan" and "Klopt niet".
const AFTER_RUN_LIMIT_MS = 10_000;

/** After `limitMs`, `onSlow` reports that it takes long; the result is still that of the action.
 * A failure (storage refuses) is false, so the sheet stays open with the answer. */
export async function attemptWithin(action: () => Promise<void>, onSlow: () => void, limitMs = AFTER_RUN_LIMIT_MS): Promise<boolean> {
  const timer = setTimeout(onSlow, limitMs);
  try {
    await action();
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export const AFTER_RUN_TEXT = {
  row: 'Hoe ging het?',
  more: 'Meer',
  reject: 'Klopt niet',
  later: 'Niet nu',
  trim: 'Inkorten',
  watchRpe: 'Zo stond het op je horloge.',
  info: [
    'Vanzelf gekoppeld: je horloge had precies één activiteit die bij de geplande training van die dag paste.',
    'Klopt niet haalt de afvinking weer weg. Dan kies je zelf bij welke training dit hoort.',
  ],
  slow: 'Opslaan duurt lang. Je antwoord blijft staan.',
  failed: 'Opslaan lukte niet. Je antwoord blijft staan; probeer het opnieuw.',
  rejectFailed: 'Weghalen lukte niet. Probeer het opnieuw.',
} as const;
