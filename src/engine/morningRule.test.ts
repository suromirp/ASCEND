import { describe, expect, it } from 'vitest';
import { morningRule, MORNING_RULE_QUESTION, TIRED_CHOICES, ruleWord } from './morningRule';
import type { RecoveryMetric } from '../models/metrics';
import { addDays } from '../utils/dates';

// Nagemaakte ochtenden: vier weken met rusthartslag 50, HRV rond 60 en 7 uur 30 slaap, daarna vandaag.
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

describe('de ochtendregel twee van drie', () => {
  it('geeft elk getal een woord oordeel tegen je eigen gewone', () => {
    const r = morningRule(today, month({ restingHeartRate: 54, hrv: 60, sleepMinutes: 455 }))!;
    expect(r.signals.map((s) => s.text)).toEqual(['rusthartslag 4 hoger dan normaal', 'HRV normaal', 'slaap normaal']);
    expect(r.line).toBe('Rusthartslag 4 hoger dan normaal · HRV normaal · slaap normaal');
    expect(r.offCount).toBe(0);
    expect(r.askTired).toBe(false);
  });

  it('een afwijkend getal is nog geen vraag', () => {
    const r = morningRule(today, month({ restingHeartRate: 57, hrv: 61, sleepMinutes: 450 }))!;
    expect(r.offCount).toBe(1);
    expect(r.askTired).toBe(false);
  });

  it('twee van de drie afwijkend: de ochtend vraagt of je moe bent', () => {
    const r = morningRule(today, month({ restingHeartRate: 56, hrv: 49, sleepMinutes: 440 }))!;
    expect(r.offCount).toBe(2);
    expect(r.askTired).toBe(true);
    expect(MORNING_RULE_QUESTION).toBe('Twee van de drie wijken af. Ben je moe?');
  });

  it('slaap telt af onder 6 uur of een uur korter dan normaal, met de duur in woorden', () => {
    const shorter = morningRule(today, month({ restingHeartRate: 50, hrv: 60, sleepMinutes: 380 }))!;
    expect(shorter.signals.find((s) => s.key === 'sleep')).toMatchObject({ off: true, text: 'slaap 1 uur 10 korter dan normaal' });
    const bitShort = morningRule(today, month({ restingHeartRate: 50, hrv: 60, sleepMinutes: 420 }))!;
    expect(bitShort.signals.find((s) => s.key === 'sleep')).toMatchObject({ off: false, verdict: 'korter' });
  });

  it('een nacht onder 6 uur heet altijd kort, met kleur uit dezelfde beslissing (I-269)', () => {
    // Een eigen gemiddelde van 5 uur: 5:55 is langer dan normaal, maar onder de 6 uur.
    const shortSleeper = month({ restingHeartRate: 50, hrv: 60, sleepMinutes: 355 }).map((m) => (m.date === today ? m : { ...m, sleepMinutes: 300 }));
    const above = morningRule(today, shortSleeper)!.signals.find((s) => s.key === 'sleep')!;
    expect(above).toMatchObject({ verdict: 'korter', off: true, text: 'slaap 5 uur 55, korter dan 6 uur' });
    expect(ruleWord(morningRule(today, shortSleeper), 'sleep')).toEqual({ word: 'korter', off: true });
    // Onder het gemiddelde van 7:30 blijft het kort.
    const below = morningRule(today, month({ restingHeartRate: 50, hrv: 60, sleepMinutes: 355 }))!.signals.find((s) => s.key === 'sleep')!;
    expect(below).toMatchObject({ verdict: 'korter', off: true });
    // Een gewone nacht boven het gemiddelde is niet afwijkend.
    const normalAbove = month({ restingHeartRate: 50, hrv: 60, sleepMinutes: 450 }).map((m) => (m.date === today ? m : { ...m, sleepMinutes: 360 }));
    const long = morningRule(today, normalAbove)!.signals.find((s) => s.key === 'sleep')!;
    expect(long).toMatchObject({ verdict: 'langer', off: false });
    // Woord en kleur vallen nooit uit elkaar: onder 6 uur is nooit "langer" of "normaal".
    for (const sleepMinutes of [200, 300, 355, 359]) {
      for (const base of [300, 360, 450, 540]) {
        const list = month({ restingHeartRate: 50, hrv: 60, sleepMinutes }).map((m) => (m.date === today ? m : { ...m, sleepMinutes: base }));
        expect(morningRule(today, list)!.signals.find((s) => s.key === 'sleep')).toMatchObject({ verdict: 'korter', off: true });
      }
    }
  });

  it('een nacht die je niet goed gemeten noemde telt niet voor slaap en HRV', () => {
    const r = morningRule(today, month({ restingHeartRate: 56, hrv: 45, sleepMinutes: 200 }), { ignoredNights: new Set([today]) });
    expect(r).toBeUndefined();
    const withExcluded = morningRule(today, month({ restingHeartRate: 56, hrv: 45, sleepMinutes: 200 }), { excludedMornings: new Set([today]) });
    expect(withExcluded).toBeUndefined();
  });

  it('zonder getallen van vandaag of zonder een week eigen ochtenden geen oordeel over hartslag', () => {
    expect(morningRule(today, month({}).slice(0, 28))).toBeUndefined();
    const few: RecoveryMetric[] = [{ id: 'a', date: today, source: 'import', restingHeartRate: 60, hrv: 40, sleepMinutes: 300 }];
    expect(morningRule(today, few)).toBeUndefined();
  });
});

describe('de ochtendregel op de kaart', () => {
  it('geeft per getal één woord, met afwijkend apart', () => {
    const r = morningRule(today, month({ restingHeartRate: 56, hrv: 49, sleepMinutes: 440 }))!;
    expect(ruleWord(r, 'restingHeartRate')).toEqual({ word: 'hoger', off: true });
    expect(ruleWord(r, 'hrv')).toEqual({ word: 'lager', off: true });
    expect(ruleWord(r, 'sleep')).toEqual({ word: 'normaal', off: false });
  });

  it('zonder regel of zonder oordeel over dat getal geen woord', () => {
    expect(ruleWord(undefined, 'hrv')).toBeUndefined();
    const r = morningRule(today, month({ restingHeartRate: 56, sleepMinutes: 440 }))!;
    expect(ruleWord(r, 'hrv')).toBeUndefined();
  });

  it('het antwoord op de vraag gaat naar de energie van de ochtend', () => {
    expect(TIRED_CHOICES).toEqual([['moe', 'Ja'], ['gewoon', 'Nee']]);
  });
});
