// The draft of the page "Krachtblok" in sessionStorage; nothing is in the database until Akkoord. The draft belongs
// to the block it started with (`base`) and no longer holds when that is another one. Without sessionStorage the page
// works without a draft.

import { parseConcept, type WizardConcept } from '../engine/forge/program/strengthBlockWizard/wizardConcept';
import { clearDraft, draftSnapshot, saveDraft } from './loggerDraft';

export const CONCEPT_KEY = 'ascend.krachtblokconcept';

/** The id of the block the draft started with; without a block an empty text. */
export const conceptBase = (strategyId: string | undefined): string => strategyId ?? '';

export function saveConcept(concept: WizardConcept, base: string): void {
  saveDraft(CONCEPT_KEY, { base, concept });
}

export function loadConcept(base: string): WizardConcept | undefined {
  const raw = draftSnapshot(CONCEPT_KEY);
  if (!raw) return undefined;
  try {
    const stored = JSON.parse(raw) as { base?: unknown; concept?: unknown } | null;
    if (!stored || typeof stored !== 'object' || stored.base !== base) return undefined;
    return parseConcept(JSON.stringify(stored.concept));
  } catch {
    return undefined;
  }
}

export const hasConcept = (base: string): boolean => loadConcept(base) !== undefined;

export function clearConcept(): void {
  clearDraft(CONCEPT_KEY);
}
