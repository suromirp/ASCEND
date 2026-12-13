import { describe, expect, it } from 'vitest';
import { OWN_STRENGTH_GUIDE, getTrainingGuide, TRAINING_GUIDES } from './trainingGuide';

describe('getTrainingGuide (I-366)', () => {
  it('een vaste training houdt zijn eigen gids', () => {
    expect(getTrainingGuide('tpl_upper_a', { type: 'strength' })).toBe(TRAINING_GUIDES.tpl_upper_a);
  });
  it('een eigen krachttraining krijgt de reservegids, ook met een id uit de wizard', () => {
    expect(getTrainingGuide('tpl_kb_s1_1_0', { type: 'strength' })).toBe(OWN_STRENGTH_GUIDE);
    expect(getTrainingGuide('mijn_eigen', { type: 'strength' })).toBe(OWN_STRENGTH_GUIDE);
  });
  it('een onbekende training die geen kracht is krijgt niets verzonnen', () => {
    expect(getTrainingGuide('mijn_eigen', { type: 'cardio' })).toBeUndefined();
    expect(getTrainingGuide('mijn_eigen')).toBeUndefined();
  });
  it('de reservegids heeft geen gedachtestreepjes en noemt MacroFactor niet', () => {
    const text = JSON.stringify(OWN_STRENGTH_GUIDE);
    expect(text).not.toMatch(/[–—]/);
    expect(text).not.toMatch(/MacroFactor/);
  });
});
