import { describe, expect, it } from 'vitest';
import { OWN_STRENGTH_GUIDE, getTrainingGuide, TRAINING_GUIDES } from './trainingGuide';

describe('getTrainingGuide', () => {
  it('a fixed training keeps its own guide', () => {
    expect(getTrainingGuide('tpl_upper_a', { type: 'strength' })).toBe(TRAINING_GUIDES.tpl_upper_a);
  });
  it('an own strength training gets the reserve guide, also with an id from the wizard', () => {
    expect(getTrainingGuide('tpl_kb_s1_1_0', { type: 'strength' })).toBe(OWN_STRENGTH_GUIDE);
    expect(getTrainingGuide('mijn_eigen', { type: 'strength' })).toBe(OWN_STRENGTH_GUIDE);
  });
  it('an unknown training that is not strength gets nothing made up', () => {
    expect(getTrainingGuide('mijn_eigen', { type: 'cardio' })).toBeUndefined();
    expect(getTrainingGuide('mijn_eigen')).toBeUndefined();
  });
  it('the reserve guide has no dashes and does not mention MacroFactor', () => {
    const text = JSON.stringify(OWN_STRENGTH_GUIDE);
    expect(text).not.toMatch(/[–—]/);
    expect(text).not.toMatch(/MacroFactor/);
  });
});
