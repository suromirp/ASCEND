import { describe, expect, it } from 'vitest';
import { GOAL_DATE_FAR_MESSAGE, GOAL_DATE_INVALID_MESSAGE, GOAL_DATE_PAST_MESSAGE, goalDateProblem } from './goalDate';

describe('goalDateProblem', () => {
  it('refuses a date in the past', () => {
    expect(goalDateProblem('2025-01-01', '2026-10-22')).toBe(GOAL_DATE_PAST_MESSAGE);
    expect(goalDateProblem('2026-10-21', '2026-10-22')).toBe(GOAL_DATE_PAST_MESSAGE);
  });
  it('allows today and later', () => {
    expect(goalDateProblem('2026-10-22', '2026-10-22')).toBeUndefined();
    expect(goalDateProblem('2027-08-01', '2026-10-22')).toBeUndefined();
  });
  it('allows no date (paused goal)', () => {
    expect(goalDateProblem(undefined, '2026-10-22')).toBeUndefined();
  });
  it('leaves the date the goal already had alone', () => {
    expect(goalDateProblem('2025-01-01', '2026-10-22', '2025-01-01')).toBeUndefined();
    expect(goalDateProblem('2025-02-01', '2026-10-22', '2025-01-01')).toBe(GOAL_DATE_PAST_MESSAGE);
  });
});

describe('goalDateProblem: invalid and unlikely dates', () => {
  it('refuses a partial year while typing', () => {
    expect(goalDateProblem('0002-08-01', '2026-10-22')).toBe(GOAL_DATE_PAST_MESSAGE);
    expect(goalDateProblem('20270-08-01', '2026-10-22')).toBe(GOAL_DATE_INVALID_MESSAGE);
  });
  it('refuses something that is no date', () => {
    expect(goalDateProblem('2027-02-30', '2026-10-22')).toBe(GOAL_DATE_INVALID_MESSAGE);
    expect(goalDateProblem('morgen', '2026-10-22')).toBe(GOAL_DATE_INVALID_MESSAGE);
  });
  it('refuses a date more than five years ahead', () => {
    expect(goalDateProblem('2031-10-23', '2026-10-22')).toBe(GOAL_DATE_FAR_MESSAGE);
    expect(goalDateProblem('2031-10-22', '2026-10-22')).toBeUndefined();
  });
});
