import { describe, expect, it } from 'vitest';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import type { WorkoutExercise } from './forgeWorkout/workoutRow';
import { stepFrom, stepsAround } from './forgeSteps';

const gear = resolveStrengthSettings(undefined);
const ex = (exerciseName: string) => ({ slot: 'a', name: exerciseName, rows: [] }) as unknown as WorkoutExercise;

describe('the numbers on a wheel', () => {
  it('runs from little to much, once each, with the number of now on it', () => {
    const reps = stepsAround(ex('x'), 'reps', 7, gear);
    expect(reps[0]).toBe(0);
    expect(reps).toEqual([...new Set(reps)].sort((a, b) => a - b));
    expect(reps).toContain(7);
  });
  it('gives the same numbers as less and more', () => {
    const kg = stepsAround(ex('x'), 'weightKg', 41, gear);
    const i = kg.indexOf(41);
    expect(kg[i + 1]).toBe(stepFrom(ex('x'), 'weightKg', 41, 1, gear));
    expect(kg[i - 1]).toBe(stepFrom(ex('x'), 'weightKg', 41, -1, gear));
  });
  it('goes in steps of five for seconds', () => {
    const s = stepsAround(ex('x'), 'seconds', 30, gear);
    expect(s.slice(s.indexOf(30), s.indexOf(30) + 3)).toEqual([30, 35, 40]);
  });
});
