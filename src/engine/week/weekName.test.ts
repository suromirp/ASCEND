import { describe, expect, it } from 'vitest';
import { newWeekName, weekName } from './weekName';

// A Friday, in the week that holds the change of year.
const TODAY = '2027-01-01';

describe('weekName', () => {
  it('this week, next week and the week after that', () => {
    expect(['2027-01-03', '2027-01-04', '2027-01-10', '2027-01-11'].map((d) => weekName(d, TODAY, 'in'))).toEqual(['deze week', 'volgende week', 'volgende week', 'in de week van ma 11 jan']);
    expect(weekName('2027-01-11', TODAY, 'group')).toBe('Week van ma 11 jan');
  });
  it('names the new week only when the week changes', () => {
    expect(newWeekName('2026-12-31', '2027-01-02', TODAY)).toBeUndefined();
    expect(newWeekName('2026-12-31', '2027-01-10', TODAY)).toBe('volgende week');
  });
});
