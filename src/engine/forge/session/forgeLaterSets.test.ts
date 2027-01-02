import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../../data/exercises';
import { laterReps } from './forgeWorkout/laterSets';
import { addRow } from './forgeWorkout/tickRow';
import type { WorkoutExercise } from './forgeWorkout/workoutRow';

// Made-up numbers.
const press = exerciseById('leg-press')!;
const target = { repsLow: 9, repsHigh: 14, rir: 2 };
const set = (weightKg: number, reps: number, over: object = {}) => ({ weightKg, reps, target: { ...target, ...over } });
const ask = (first: ReturnType<typeof set>, later: ReturnType<typeof set>) => laterReps(first, later, press, 80, undefined, 2);

describe('the reps of a later set beside the first', () => {
  it('asks no more at the same weight', () => {
    expect(ask(set(60, 10), set(60, 12))).toBe(10);
  });

  it('asks fewer at a heavier weight and may ask more at a lighter one', () => {
    expect(ask(set(60, 12), set(63, 12))).toBeLessThan(12);
    expect(ask(set(60, 10), set(50, 12))).toBe(12);
  });

  it('never raises what the set already asks', () => {
    expect(ask(set(60, 13), set(60, 11))).toBe(11);
  });

  it('does not push a set below the range when the first set is within it', () => {
    expect(ask(set(60, 9), set(70, 12))).toBe(9);
  });

  it('follows a first set that is below the range', () => {
    expect(ask(set(60, 8), set(60, 12))).toBe(8);
  });

  it('leaves a set to failure alone', () => {
    expect(ask(set(60, 10), set(60, 12, { failure: true }))).toBe(12);
  });
});

describe('a set added after Forge changed the weight', () => {
  it('keeps that the weight is from Forge, so ticking it teaches nothing', () => {
    const ex = { slot: 's', rows: [{ id: 'a', kind: 'work', target: { weightKg: 50, repsLow: 8, repsHigh: 10 }, weightKg: 45, forgeKg: 45, done: true }] } as unknown as WorkoutExercise;
    expect(addRow(ex, 'work').rows[1]).toMatchObject({ weightKg: 45, forgeKg: 45 });
  });
});
