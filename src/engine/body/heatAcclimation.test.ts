import { describe, it, expect } from 'vitest';
import { HEAT_ACCLIMATION_DAYS, heatAcclimationLine, isSummerDeparture } from './heatAcclimation';

describe('getting used to heat for a summer trek', () => {
  it('knows summer as June up to and including September', () => {
    expect(isSummerDeparture('2027-06-01')).toBe(true);
    expect(isSummerDeparture('2027-08-01')).toBe(true);
    expect(isSummerDeparture('2027-09-30')).toBe(true);
    expect(isSummerDeparture('2027-05-31')).toBe(false);
    expect(isSummerDeparture('2027-10-01')).toBe(false);
  });

  it('is there only in the last three weeks before a departure in summer', () => {
    expect(HEAT_ACCLIMATION_DAYS).toBe(21);
    expect(heatAcclimationLine('2027-08-01', '2027-07-10')).toBeUndefined();
    expect(heatAcclimationLine('2027-08-01', '2027-07-11')).toContain('je lichaam helpen wennen');
    expect(heatAcclimationLine('2027-08-01', '2027-07-31')).toBeDefined();
    // Not on the day itself or after it.
    expect(heatAcclimationLine('2027-08-01', '2027-08-01')).toBeUndefined();
    expect(heatAcclimationLine('2027-08-01', '2027-08-03')).toBeUndefined();
    // Not for a departure in autumn.
    expect(heatAcclimationLine('2027-10-10', '2027-10-01')).toBeUndefined();
  });

  it('stands still if the setting is off or there is no departure date', () => {
    expect(heatAcclimationLine('2027-08-01', '2027-07-20', false)).toBeUndefined();
    expect(heatAcclimationLine(undefined, '2027-07-20')).toBeUndefined();
  });

  it('says can help, never prevents', () => {
    const line = heatAcclimationLine('2027-08-01', '2027-07-20')!;
    expect(line).not.toMatch(/voorkom/i);
    expect(line).not.toMatch(/[\u2013\u2014]/);
  });
});
