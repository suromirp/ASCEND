import { describe, expect, it } from 'vitest';
import { START_BAR_LINE, START_FREE_LINE, startAdvice } from './forgeStartAdvice';
import type { Exercise } from '../../../models/exercise';
import type { WorkoutRow } from './forgeWorkout/workoutRow';

const row = (over: Partial<WorkoutRow> = {}): WorkoutRow => ({ id: 'a', kind: 'work', target: { repsLow: 8, repsHigh: 10 }, done: false, ...over });
const ex = (resistance: string) => ({ resistance }) as unknown as Exercise;
const base = { timed: false, trainings: 0 };

describe('startAdvice', () => {
  it('a barbell without weight: start with the empty bar', () => {
    expect(startAdvice({ ...base, rows: [row()] }, ex('barbell'))).toBe(START_BAR_LINE);
  });
  it('a dumbbell or machine without weight: pick one with which 12 is easy', () => {
    expect(startAdvice({ ...base, rows: [row()] }, ex('dumbbell'))).toBe(START_FREE_LINE);
    expect(startAdvice({ ...base, rows: [row()] }, ex('machine_stack'))).toBe(START_FREE_LINE);
  });
  it('nothing with a weight, an earlier training, bodyweight or a hold', () => {
    expect(startAdvice({ ...base, rows: [row({ weightKg: 20 })] }, ex('barbell'))).toBeUndefined();
    expect(startAdvice({ ...base, trainings: 2, rows: [row()] }, ex('barbell'))).toBeUndefined();
    expect(startAdvice({ ...base, rows: [row()] }, ex('bodyweight'))).toBeUndefined();
    expect(startAdvice({ ...base, hold: true, rows: [row()] }, ex('dumbbell'))).toBeUndefined();
    expect(startAdvice({ ...base, rows: [row()] }, undefined)).toBeUndefined();
  });
  it('no dash characters', () => {
    expect(`${START_BAR_LINE}${START_FREE_LINE}`).not.toMatch(/[–—]/);
  });
});
