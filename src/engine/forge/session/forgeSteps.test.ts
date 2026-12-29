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
  it('goes from dumbbell to dumbbell where the rack changes its step, and keeps the step from a weight of your own', () => {
    const own = { ...gear, profile: { ...gear.profile, dumbbells: { startKg: 1, stepKg: 2, upToKg: 10, thenStepKg: 2.5, maxKg: 24 } } };
    const press = { ...ex('Dumbbell Bench Press'), exerciseId: 'dumbbell-bench-press', known: true };
    const rack = [1, 3, 5, 7, 9, 11.5, 14, 16.5, 19];
    for (const from of [9, 19]) expect(stepsAround(press, 'weightKg', from, own)).toEqual(expect.arrayContaining(rack));
    expect(stepsAround(press, 'weightKg', 19, own).filter((kg) => kg > 0 && kg <= 19)).toEqual(rack);
    expect([stepFrom(press, 'weightKg', 8, 1, own), stepFrom(press, 'weightKg', 8, -1, own)]).toEqual([10, 6]);
    expect(stepFrom(press, 'weightKg', 0, 1, own)).toBe(1);
  });
});
