import { describe, expect, it } from 'vitest';
import { restBetweenHard } from './formRules';

describe('easy in between', () => {
  it('not for a test run: warm-up, one hard piece, cool-down', () => {
    expect(restBetweenHard([{ intensity: 2 }, { intensity: 4 }, { intensity: 2 }])).toBe(false);
  });
  it('it does for intervals with rest between the hard pieces', () => {
    expect(restBetweenHard([{ intensity: 2 }, { intensity: 4 }, { intensity: 1 }, { intensity: 4 }, { intensity: 2 }])).toBe(true);
  });
  it('not without a hard piece', () => {
    expect(restBetweenHard([{ intensity: 2 }])).toBe(false);
  });
});
