import { describe, expect, it } from 'vitest';
import { morningRule, MORNING_RULE_QUESTION, TIRED_CHOICES, ruleWord } from './morningRule';
import type { RecoveryMetric } from '../../models/metrics';
import { addDays } from '../../utils/dates';

// Made-up mornings: four weeks with a resting heart rate of 50, an HRV around 60 and 7.5 hours of sleep, then today.
const today = '2026-10-31';
function month(todayValues: Partial<RecoveryMetric>): RecoveryMetric[] {
  const out: RecoveryMetric[] = [];
  for (let i = 28; i >= 1; i--) {
    const date = addDays(today, -i);
    out.push({ id: `intervals.icu:${date}`, date, source: 'import', restingHeartRate: 50, hrv: 60 + (i % 5) - 2, sleepMinutes: 450 });
  }
  out.push({ id: `intervals.icu:${today}`, date: today, source: 'import', ...todayValues });
  return out;
}

describe('the morning rule two of three', () => {
  it('gives every number a one-word judgment against your own usual', () => {
    const r = morningRule(today, month({ restingHeartRate: 54, hrv: 60, sleepMinutes: 455 }))!;
    expect(r.signals.map((s) => s.text)).toEqual(['rusthartslag 4 hoger dan normaal', 'HRV normaal', 'slaap normaal']);
    expect(r.line).toBe('Rusthartslag 4 hoger dan normaal · HRV normaal · slaap normaal');
    expect(r.offCount).toBe(0);
    expect(r.askTired).toBe(false);
  });

  it('one number off is not yet a question', () => {
    const r = morningRule(today, month({ restingHeartRate: 57, hrv: 61, sleepMinutes: 450 }))!;
    expect(r.offCount).toBe(1);
    expect(r.askTired).toBe(false);
  });

  it('two of the three off: the morning asks whether you are tired', () => {
    const r = morningRule(today, month({ restingHeartRate: 56, hrv: 49, sleepMinutes: 440 }))!;
    expect(r.offCount).toBe(2);
    expect(r.askTired).toBe(true);
    expect(MORNING_RULE_QUESTION).toBe('Twee van de drie wijken af. Ben je moe?');
  });

  it('sleep counts off below 6 hours or an hour shorter than normal, with the duration in words', () => {
    const shorter = morningRule(today, month({ restingHeartRate: 50, hrv: 60, sleepMinutes: 380 }))!;
    expect(shorter.signals.find((s) => s.key === 'sleep')).toMatchObject({ off: true, text: 'slaap 1 uur 10 korter dan normaal' });
    const bitShort = morningRule(today, month({ restingHeartRate: 50, hrv: 60, sleepMinutes: 420 }))!;
    expect(bitShort.signals.find((s) => s.key === 'sleep')).toMatchObject({ off: false, verdict: 'korter' });
  });

  it('a night below 6 hours is always called short, with the colour from the same decision', () => {
    // An own average of 5 hours: 5:55 is longer than normal, but under 6 hours.
    const shortSleeper = month({ restingHeartRate: 50, hrv: 60, sleepMinutes: 355 }).map((m) => (m.date === today ? m : { ...m, sleepMinutes: 300 }));
    const above = morningRule(today, shortSleeper)!.signals.find((s) => s.key === 'sleep')!;
    expect(above).toMatchObject({ verdict: 'korter', off: true, text: 'slaap 5 uur 55, korter dan 6 uur' });
    expect(ruleWord(morningRule(today, shortSleeper), 'sleep')).toEqual({ word: 'korter', off: true });
    // Below the average of 7:30 it stays short.
    const below = morningRule(today, month({ restingHeartRate: 50, hrv: 60, sleepMinutes: 355 }))!.signals.find((s) => s.key === 'sleep')!;
    expect(below).toMatchObject({ verdict: 'korter', off: true });
    // A normal night above the average is not off.
    const normalAbove = month({ restingHeartRate: 50, hrv: 60, sleepMinutes: 450 }).map((m) => (m.date === today ? m : { ...m, sleepMinutes: 360 }));
    const long = morningRule(today, normalAbove)!.signals.find((s) => s.key === 'sleep')!;
    expect(long).toMatchObject({ verdict: 'langer', off: false });
    // Word and colour never fall apart: under 6 hours is never "langer" or "normaal".
    for (const sleepMinutes of [200, 300, 355, 359]) {
      for (const base of [300, 360, 450, 540]) {
        const list = month({ restingHeartRate: 50, hrv: 60, sleepMinutes }).map((m) => (m.date === today ? m : { ...m, sleepMinutes: base }));
        expect(morningRule(today, list)!.signals.find((s) => s.key === 'sleep')).toMatchObject({ verdict: 'korter', off: true });
      }
    }
  });

  it('a night you called badly measured does not count for sleep and HRV', () => {
    const r = morningRule(today, month({ restingHeartRate: 56, hrv: 45, sleepMinutes: 200 }), { ignoredNights: new Set([today]) });
    expect(r).toBeUndefined();
    const withExcluded = morningRule(today, month({ restingHeartRate: 56, hrv: 45, sleepMinutes: 200 }), { excludedMornings: new Set([today]) });
    expect(withExcluded).toBeUndefined();
  });

  it('without numbers of today or without a week of own mornings no judgment on heart rate', () => {
    expect(morningRule(today, month({}).slice(0, 28))).toBeUndefined();
    const few: RecoveryMetric[] = [{ id: 'a', date: today, source: 'import', restingHeartRate: 60, hrv: 40, sleepMinutes: 300 }];
    expect(morningRule(today, few)).toBeUndefined();
  });
});

describe('the morning rule on the card', () => {
  it('gives one word per number, with the ones that are off apart', () => {
    const r = morningRule(today, month({ restingHeartRate: 56, hrv: 49, sleepMinutes: 440 }))!;
    expect(ruleWord(r, 'restingHeartRate')).toEqual({ word: 'hoger', off: true });
    expect(ruleWord(r, 'hrv')).toEqual({ word: 'lager', off: true });
    expect(ruleWord(r, 'sleep')).toEqual({ word: 'normaal', off: false });
  });

  it('no word without a rule or without a judgment on that number', () => {
    expect(ruleWord(undefined, 'hrv')).toBeUndefined();
    const r = morningRule(today, month({ restingHeartRate: 56, sleepMinutes: 440 }))!;
    expect(ruleWord(r, 'hrv')).toBeUndefined();
  });

  it('the answer to the question goes to the energy of the morning', () => {
    expect(TIRED_CHOICES).toEqual([['moe', 'Ja'], ['gewoon', 'Nee']]);
  });
});
