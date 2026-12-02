import { describe, expect, it } from 'vitest';
import { START_BAR_LINE, START_FREE_LINE, startAdvice } from './forgeStartAdvice';
import type { Exercise } from '../models/exercise';
import type { WorkoutRow } from './forgeWorkout';

const row = (over: Partial<WorkoutRow> = {}): WorkoutRow => ({ id: 'a', kind: 'work', target: { repsLow: 8, repsHigh: 10 }, done: false, ...over });
const ex = (resistance: string) => ({ resistance }) as unknown as Exercise;
const base = { timed: false, trainings: 0 };

describe('startAdvice (I-254)', () => {
  it('een stang zonder gewicht: begin met de lege stang', () => {
    expect(startAdvice({ ...base, rows: [row()] }, ex('barbell'))).toBe(START_BAR_LINE);
  });
  it('een dumbbell of toestel zonder gewicht: kies er een waarmee 12 makkelijk gaat', () => {
    expect(startAdvice({ ...base, rows: [row()] }, ex('dumbbell'))).toBe(START_FREE_LINE);
    expect(startAdvice({ ...base, rows: [row()] }, ex('machine_stack'))).toBe(START_FREE_LINE);
  });
  it('niets met een gewicht, een eerdere training, eigen gewicht of een houding', () => {
    expect(startAdvice({ ...base, rows: [row({ weightKg: 20 })] }, ex('barbell'))).toBeUndefined();
    expect(startAdvice({ ...base, trainings: 2, rows: [row()] }, ex('barbell'))).toBeUndefined();
    expect(startAdvice({ ...base, rows: [row()] }, ex('bodyweight'))).toBeUndefined();
    expect(startAdvice({ ...base, hold: true, rows: [row()] }, ex('dumbbell'))).toBeUndefined();
    expect(startAdvice({ ...base, rows: [row()] }, undefined)).toBeUndefined();
  });
  it('geen gedachtestreepjes', () => {
    expect(`${START_BAR_LINE}${START_FREE_LINE}`).not.toMatch(/[–—]/);
  });
});
