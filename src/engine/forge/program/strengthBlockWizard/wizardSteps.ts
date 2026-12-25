// The addresses of the page Krachtblok: one screen with a ready proposal and the screen after Akkoord. The calculation
// is in focusPlan.ts, weekFromRules.ts and strengthBlockDraft.ts.

/** The places a caller can ask for. 'nadruk' opens the screen with the emphasis rows open. */
export type WizardStep = 'doel' | 'nadruk' | 'klaar';
export const FIRST_STEP: WizardStep = 'doel';
const WIZARD_BASE = '/forge/krachtblok';

export const stepPath = (step: WizardStep): string => (step === 'doel' ? WIZARD_BASE : step === 'nadruk' ? `${WIZARD_BASE}?open=nadruk` : `${WIZARD_BASE}/klaar`);
