import { describe, it, expect } from 'vitest';
import { resolveDropOnTraining } from './dropOnTraining';

describe('Loslaten on a training', () => {
  it('absent or unknown is the advice: Ruilen', () => {
    expect(resolveDropOnTraining(undefined)).toBe('swap');
    expect(resolveDropOnTraining({})).toBe('swap');
    expect(resolveDropOnTraining({ dropOnTraining: 'iets anders' as never })).toBe('swap');
  });
  it('Samen stays Samen', () => {
    expect(resolveDropOnTraining({ dropOnTraining: 'together' })).toBe('together');
  });
});
