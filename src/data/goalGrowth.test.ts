import { describe, it, expect } from 'vitest';
import { GOAL_GROWTH, LIMIT_MARGINS, STRENGTH_GROWTH, growthPer, resolveGrowthChoice, resolveLimitMargin } from './goalGrowth';

describe('the growth numbers and the choices about them', () => {
  it('every number lies in its band, and careful is the bottom', () => {
    for (const rate of [...Object.values(GOAL_GROWTH), ...Object.values(STRENGTH_GROWTH)]) {
      expect(rate.low).toBeGreaterThan(0);
      expect(rate.low).toBeLessThan(rate.weekly);
      expect(rate.weekly).toBeLessThan(rate.high);
      expect(growthPer(rate, 'careful')).toBe(rate.low);
      expect(growthPer(rate, 'average')).toBe(rate.weekly);
      expect(growthPer(rate)).toBe(rate.weekly);
    }
  });

  it('running is the middle of 0,3 to 0,8% and the source says so honestly', () => {
    expect(GOAL_GROWTH.run.weekly).toBeCloseTo((0.003 + 0.008) / 2, 6);
    expect(GOAL_GROWTH.run.source).toContain('niet uit één studie');
  });

  it('an unknown value falls back to the advice', () => {
    expect(resolveGrowthChoice(undefined)).toBe('average');
    expect(resolveGrowthChoice('wild')).toBe('average');
    expect(resolveGrowthChoice('careful')).toBe('careful');
    expect(resolveLimitMargin(undefined)).toBe('ten');
    expect(resolveLimitMargin(7)).toBe('ten');
    expect(resolveLimitMargin('five')).toBe('five');
    expect(resolveLimitMargin('none')).toBe('none');
    expect(LIMIT_MARGINS).toEqual({ ten: 0.1, five: 0.05, none: 0 });
  });
});
