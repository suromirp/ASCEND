import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WizardConcept } from '../engine/forge/program/strengthBlockWizard/wizardConcept';
import { CONCEPT_KEY, clearConcept, conceptBase, hasConcept, loadConcept, saveConcept } from './strengthBlockConcept';

function fakeStorage() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
}

const CONCEPT: WizardConcept = { draft: { aim: 'hypertrofie', days: 4, layout: 'auto', minutes: 60, weeks: 8, levels: { rug: 'meer' } }, notes: [] };

describe('the draft of the Krachtblok page', () => {
  beforeEach(() => vi.stubGlobal('sessionStorage', fakeStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it('keeps and returns for the same block', () => {
    saveConcept(CONCEPT, conceptBase('strength_a'));
    expect(loadConcept('strength_a')).toEqual(CONCEPT);
    expect(hasConcept('strength_a')).toBe(true);
  });

  it('a draft of another block no longer applies', () => {
    saveConcept(CONCEPT, conceptBase('strength_a'));
    expect(loadConcept('strength_b')).toBeUndefined();
    expect(loadConcept(conceptBase(undefined))).toBeUndefined();
  });

  it('throwing away clears it, and broken text is no draft', () => {
    saveConcept(CONCEPT, '');
    clearConcept();
    expect(loadConcept('')).toBeUndefined();
    sessionStorage.setItem(CONCEPT_KEY, '{kapot');
    expect(loadConcept('')).toBeUndefined();
  });

  it('works without sessionStorage', () => {
    vi.stubGlobal('sessionStorage', { getItem: () => { throw new Error('geblokkeerd'); }, setItem: () => { throw new Error('geblokkeerd'); }, removeItem: () => { throw new Error('geblokkeerd'); } });
    expect(() => saveConcept(CONCEPT, '')).not.toThrow();
    expect(loadConcept('')).toBeUndefined();
    expect(() => clearConcept()).not.toThrow();
  });
});
