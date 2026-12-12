import { describe, expect, it } from 'vitest';
import { AIM_MAX_SETS, aimPrescription, fixedReps, type RepsKind } from './aimPrescription';
import { parseReps } from './forgeWorkout';

// Krachtblok-wizard fase 2, E2.3 en E2.9 (docs/ontwerp/Krachtblok wizard ontwerp en bouwplan 2026-12-05.md, 5.2): per
// doel en soort oefening de herhalingen en het hoogste aantal sets per oefening.

describe('aimPrescription (5.2)', () => {
  it('Hypertrofie: groot 6 tot 10, klein 10 tot 15, kuit 12 tot 15, hoogstens 5 sets', () => {
    expect(aimPrescription('hypertrofie', 'groot')).toEqual({ reps: '6-10', maxSets: 5 });
    expect(aimPrescription('hypertrofie', 'klein').reps).toBe('10-15');
    expect(aimPrescription('hypertrofie', 'kuit').reps).toBe('12-15');
  });
  it('Maximale kracht: de eerste grote oefening 3 tot 6, de andere grote 5 tot 8, klein 8 tot 12', () => {
    expect(aimPrescription('kracht', 'groot', { first: true }).reps).toBe('3-6');
    expect(aimPrescription('kracht', 'groot').reps).toBe('5-8');
    expect(aimPrescription('kracht', 'klein').reps).toBe('8-12');
    expect(aimPrescription('kracht', 'groot', { first: true }).maxSets).toBe(5);
  });
  it('Sterk voor de berg: kuit 12 tot 20, romp 10 tot 15, de rest 8 tot 12', () => {
    expect(aimPrescription('lopen_bergen', 'groot').reps).toBe('8-12');
    expect(aimPrescription('lopen_bergen', 'klein').reps).toBe('8-12');
    expect(aimPrescription('lopen_bergen', 'kuit').reps).toBe('12-20');
    expect(aimPrescription('lopen_bergen', 'romp').reps).toBe('10-15');
  });
  it('Algemene fitheid: alles 8 tot 12, hoogstens 3 sets per oefening', () => {
    for (const kind of ['groot', 'klein', 'kuit', 'scheen', 'romp'] as RepsKind[]) expect(aimPrescription('fitheid', kind)).toEqual({ reps: '8-12', maxSets: 3 });
    expect(AIM_MAX_SETS).toEqual({ hypertrofie: 5, kracht: 5, lopen_bergen: 5, fitheid: 3 });
  });
  it('E2.9: een houding staat bij elk doel als "45s" en loopt op tijd', () => {
    for (const aim of ['hypertrofie', 'kracht', 'lopen_bergen', 'fitheid'] as const) {
      expect(aimPrescription(aim, 'houding').reps).toBe('45s');
      expect(parseReps(aimPrescription(aim, 'houding').reps)?.timedSec).toBe(45);
    }
    expect(fixedReps('houding')).toBe('45s');
  });
  it('elk bereik is geldig: het eerste getal boven nul, het tweede minstens het eerste', () => {
    for (const aim of ['hypertrofie', 'kracht', 'lopen_bergen', 'fitheid'] as const) {
      for (const kind of ['groot', 'klein', 'kuit', 'scheen', 'romp'] as RepsKind[]) {
        for (const first of [false, true]) {
          const t = parseReps(aimPrescription(aim, kind, { first }).reps)!;
          expect(t.repsLow, `${aim} ${kind}`).toBeGreaterThan(0);
          expect(t.repsHigh, `${aim} ${kind}`).toBeGreaterThanOrEqual(t.repsLow);
          expect(t.timedSec).toBeUndefined();
        }
      }
    }
  });
  it('met de instelling uit: de drie teksten van nu', () => {
    expect(fixedReps('groot')).toBe('6-10');
    expect(fixedReps('klein')).toBe('10-12');
    expect(fixedReps('romp')).toBe('10-12');
    expect(fixedReps('kuit')).toBe('12-15');
    expect(fixedReps('scheen')).toBe('12-15');
  });
});
