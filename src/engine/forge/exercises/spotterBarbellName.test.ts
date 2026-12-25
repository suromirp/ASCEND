import { describe, expect, it } from 'vitest';
import { matchExercise } from './exerciseMatch';
import { exerciseById } from '../../../data/exercises';

// A MacroFactor name has to lead to an exercise that is risky at failure, or "Zonder spotter" does not work for it.
describe('without a spotter recognises the names of MacroFactor', () => {
  it.each(['Barbell Bench Press', 'Bench Press (Barbell)', 'Barbell Back Squat', 'Incline Barbell Bench Press'])('%s', (name) => {
    const id = matchExercise(name);
    expect(id, name).toBeDefined();
    expect(exerciseById(id!)?.failureRisk, name).toBe(true);
  });
});
