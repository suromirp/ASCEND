// The words in Forge and in the runs: ordinary words, or jargon for who chooses it. Only what you see changes. The
// text `RPE 3-4` in the templates must stay, because `weekReview.ts` and `coach.ts` read it.

import type { MissingData } from '../program/strengthHistory';

export type ForgeWords = 'plain' | 'jargon';
export const FORGE_WORDS_ADVICE: ForgeWords = 'plain';
export const FORGE_WORDS: ForgeWords[] = ['plain', 'jargon'];

export function resolveForgeWords(raw: unknown): ForgeWords {
  return raw === 'jargon' ? 'jargon' : FORGE_WORDS_ADVICE;
}

export interface ForgeLabels {
  // The heads above the sets and what a screen reader says.
  plan: string;
  reps: string;
  repsSpoken: string;
  over: string;
  // The effort of the whole training, on the sheet "Hoe ging het".
  effort: string;
}

export function forgeLabels(mode: ForgeWords): ForgeLabels {
  return mode === 'jargon'
    ? { plan: 'Voorschrift', reps: 'Herh.', repsSpoken: 'Herhalingen', over: 'RIR', effort: 'Zwaarte (RPE)' }
    : { plan: 'Plan', reps: 'Herh.', repsSpoken: 'Herhalingen', over: 'Over', effort: 'Zwaarte' };
}

export const CALM_WORDS = 'rustig, je kunt hele zinnen praten';

/**
 * Replaces "RPE 3-4" (also "RPE 3-4/10") in a text you see. Other values (5-6, 8-9) stay, because no fixed phrase for
 * them is known to everyone.
 */
export function effortWords(text: string, mode: ForgeWords): string {
  if (mode === 'jargon') return text;
  return text.replace(/RPE 3(?:-| tot )4(?:\/10)?/g, CALM_WORDS);
}

// For the notice at sets from an older import.
const REFILL_END = '. Ze komen uit een oudere import.';
export function refillText(missing: MissingData, mode: ForgeWords): string {
  const over = mode === 'jargon' ? 'herhalingen in reserve (RIR)' : 'wat je over had';
  if (missing === 'rir') return `Deze sets staan hier nog zonder ${over}${REFILL_END}`;
  if (missing === 'help') return `Deze sets staan hier nog zonder de hulp van het apparaat${REFILL_END}`;
  return `Deze sets staan hier nog zonder ${over} en zonder de hulp van het apparaat${REFILL_END}`;
}

/** What a set needs, for the explanation above the empty state of Forge. */
export function emptyForgeNeed(mode: ForgeWords): string {
  return mode === 'jargon' ? 'de herhalingen in reserve (RIR)' : 'wat je over had';
}
