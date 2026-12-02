import { describe, expect, it } from 'vitest';
import { restBetweenHard } from './formRules';

describe('rustig ertussen', () => {
  it('niet bij een testloop: inlopen, één zwaar stuk, uitlopen', () => {
    expect(restBetweenHard([{ intensity: 2 }, { intensity: 4 }, { intensity: 2 }])).toBe(false);
  });
  it('wel bij intervallen met rust tussen de zware stukken', () => {
    expect(restBetweenHard([{ intensity: 2 }, { intensity: 4 }, { intensity: 1 }, { intensity: 4 }, { intensity: 2 }])).toBe(true);
  });
  it('niet zonder zwaar stuk', () => {
    expect(restBetweenHard([{ intensity: 2 }])).toBe(false);
  });
});
