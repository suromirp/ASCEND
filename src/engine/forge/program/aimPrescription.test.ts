import { describe, expect, it } from 'vitest';
import { AIM_MAX_SETS, aimPrescription, fixedReps, type RepsKind } from './aimPrescription';
import { parseReps } from '../session/forgeWorkout/workoutRow';

describe('aimPrescription', () => {
  it('Hypertrofie: large 6 to 10, small 10 to 15, calf 12 to 15, at most 5 sets', () => {
    expect(aimPrescription('hypertrofie', 'groot')).toEqual({ reps: '6-10', maxSets: 5 });
    expect(aimPrescription('hypertrofie', 'klein').reps).toBe('10-15');
    expect(aimPrescription('hypertrofie', 'kuit').reps).toBe('12-15');
  });
  it('Maximale kracht: the first large exercise 3 to 6, the other large ones 5 to 8, small 8 to 12', () => {
    expect(aimPrescription('kracht', 'groot', { first: true }).reps).toBe('3-6');
    expect(aimPrescription('kracht', 'groot').reps).toBe('5-8');
    expect(aimPrescription('kracht', 'klein').reps).toBe('8-12');
    expect(aimPrescription('kracht', 'groot', { first: true }).maxSets).toBe(5);
  });
  it('Sterk voor de berg: calf 12 to 20, trunk 10 to 15, the rest 8 to 12', () => {
    expect(aimPrescription('lopen_bergen', 'groot').reps).toBe('8-12');
    expect(aimPrescription('lopen_bergen', 'klein').reps).toBe('8-12');
    expect(aimPrescription('lopen_bergen', 'kuit').reps).toBe('12-20');
    expect(aimPrescription('lopen_bergen', 'romp').reps).toBe('10-15');
  });
  it('Algemene fitheid: everything 8 to 12, at most 3 sets per exercise', () => {
    for (const kind of ['groot', 'klein', 'kuit', 'scheen', 'romp'] as RepsKind[]) expect(aimPrescription('fitheid', kind)).toEqual({ reps: '8-12', maxSets: 3 });
    expect(AIM_MAX_SETS).toEqual({ hypertrofie: 5, kracht: 5, lopen_bergen: 5, fitheid: 3 });
  });
  it('a hold is "45s" with every goal and runs on time', () => {
    for (const aim of ['hypertrofie', 'kracht', 'lopen_bergen', 'fitheid'] as const) {
      expect(aimPrescription(aim, 'houding').reps).toBe('45s');
      expect(parseReps(aimPrescription(aim, 'houding').reps)?.timedSec).toBe(45);
    }
    expect(fixedReps('houding')).toBe('45s');
  });
  it('every range is valid: the first number above zero, the second at least the first', () => {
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
  it('with the setting off: the three texts of now', () => {
    expect(fixedReps('groot')).toBe('6-10');
    expect(fixedReps('klein')).toBe('10-12');
    expect(fixedReps('romp')).toBe('10-12');
    expect(fixedReps('kuit')).toBe('12-15');
    expect(fixedReps('scheen')).toBe('12-15');
  });
});
