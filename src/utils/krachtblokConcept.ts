// ASCEND: het concept van de Krachtblok-pagina in sessionStorage (docs/ontwerp/Krachtblok wizard ontwerp en bouwplan
// 2026-12-05.md, 2.1). Terug, vooruit en herladen laten niets verdwijnen; er staat niets in de database tot Akkoord.
// Het concept hoort bij het blok waarmee het begon (`base`): is dat blok intussen een ander, dan geldt het niet meer.
// Zonder sessionStorage (privévenster) werkt de pagina gewoon zonder bewaard concept. Dezelfde bewaarplaats als het
// afvinkblad (utils/loggerDraft.ts).

import { parseConcept, type WizardConcept } from '../engine/krachtblokWizard';
import { clearDraft, draftSnapshot, saveDraft } from './loggerDraft';

export const CONCEPT_KEY = 'ascend.krachtblokconcept';

// Het id van het blok waarmee het concept begon; zonder blok een lege tekst.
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
