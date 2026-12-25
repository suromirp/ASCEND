import { describe, expect, it } from 'vitest';
import { durationNeedsCheck, durationTooShort, entryAmount, entryMinutes, heartRateProblem, LONG_SESSION_MIN, longDurationText, SHORT_DURATION_TEXT } from './inputLimits';

describe('duur', () => {
  it('empty, 0 and negative mean no duration', () => {
    expect(entryMinutes('')).toBe(0);
    expect(entryMinutes(undefined)).toBe(0);
    expect(entryMinutes(0)).toBe(0);
    expect(entryMinutes(-5)).toBe(0);
    expect(entryMinutes(Number.NaN)).toBe(0);
  });
  it('a normal duration stays', () => {
    expect(entryMinutes(45)).toBe(45);
    expect(entryMinutes(44.6)).toBe(45);
  });
  it('above the limit asks "Klopt dit?"', () => {
    expect(durationNeedsCheck(LONG_SESSION_MIN)).toBe(false);
    expect(durationNeedsCheck(LONG_SESSION_MIN + 1)).toBe(true);
    expect(durationNeedsCheck(999)).toBe(true);
  });
  it('says in hours what is there', () => {
    expect(longDurationText(999)).toBe('999 min is 16 uur en 39 min');
    expect(longDurationText(720)).toBe('720 min is 12 uur');
  });
});

describe('hartslag', () => {
  it('refuses nonsense with a message', () => {
    expect(heartRateProblem('lthr', 0, {})).toMatch(/tussen 100 en 220/);
    expect(heartRateProblem('maxHr', 300, {})).toMatch(/tussen 120 en 230/);
    expect(heartRateProblem('restingHr', 250, {})).toMatch(/tussen 30 en 110/);
  });
  it('allows normal values and clearing', () => {
    expect(heartRateProblem('lthr', 168, { maxHr: 190, restingHr: 52 })).toBeUndefined();
    expect(heartRateProblem('lthr', undefined, { maxHr: 190 })).toBeUndefined();
  });
  it('resting heart rate belongs below the maximum and the threshold', () => {
    expect(heartRateProblem('restingHr', 105, { lthr: 100 })).toMatch(/lager/);
    expect(heartRateProblem('lthr', 100, { restingHr: 105 })).toMatch(/lager/);
    expect(heartRateProblem('restingHr', 60, { lthr: 100, maxHr: 130 })).toBeUndefined();
  });
  it('the threshold cannot be above the maximum', () => {
    expect(heartRateProblem('lthr', 200, { maxHr: 190 })).toMatch(/niet hoger/);
  });
});

describe('point B: limits for duration and distance', () => {
  it('under 1 minute is too short', () => {
    expect(durationTooShort('')).toBe(true);
    expect(durationTooShort(-5)).toBe(true);
    expect(durationTooShort(0)).toBe(true);
    expect(durationTooShort(1)).toBe(false);
    expect(SHORT_DURATION_TEXT).toBe('Vul een duur in van minstens 1 minuut.');
  });
  it('0 or negative is no distance', () => {
    expect(entryAmount(0)).toBeUndefined();
    expect(entryAmount(-2)).toBeUndefined();
    expect(entryAmount('')).toBeUndefined();
    expect(entryAmount(5.2)).toBe(5.2);
  });
});
