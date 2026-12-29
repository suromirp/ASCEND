// Less and more for a number of a set: one step, and the row of numbers you can swipe through on the lock screen. Both
// follow the machine, the dumbbells and the plates of your gym.

import { dumbbellWeights } from '../exercises/gymProfileEdit';
import { profileFor } from '../program/strengthWeights';
import { SECONDS_STEP, secondsBounds } from '../program/forgeLadder';
import type { ResolvedStrengthSettings } from '../program/strengthSettings/strengthSettingsShape';
import { learnedWeightJump, REPS_STEP, repsBounds, stepNumber, weightBounds, weightStepFor, type FieldName } from './forgeInput';
import { exerciseOf, type WorkoutExercise } from './forgeWorkout/workoutRow';

type Gear = Pick<ResolvedStrengthSettings, 'profile' | 'learnStands'>;

/** The number after one step, as it is stored: the help of a machine is negative there, and more is more help. */
export function stepFrom(ex: WorkoutExercise, field: FieldName, current: number | undefined, direction: 1 | -1, gear: Gear): number {
  if (field === 'seconds') return stepNumber(current, direction, SECONDS_STEP, secondsBounds.min, secondsBounds.max);
  if (field === 'reps') return stepNumber(current, direction, REPS_STEP, repsBounds.min, repsBounds.max);
  const exercise = exerciseOf(ex);
  const profile = profileFor(gear.profile, ex.dumbbellTotal);
  const { min, max } = weightBounds(exercise);
  const step = weightStepFor(exercise, profile, current);
  if (exercise?.resistance === 'assisted_bodyweight') return -stepNumber(Math.abs(current ?? 0), direction, step, 0, max);
  // On a dumbbell of the rack the next one is a dumbbell of the rack too: a fixed step says 11 between 9 and 11.5. A
  // weight you typed that is not in it keeps the step, so you go on from your own number.
  const rack = exercise?.resistance === 'dumbbell' && !profile.exerciseStepKg?.[exercise.id] ? dumbbellWeights(profile.dumbbells) : [];
  const on = current === undefined ? -1 : rack.indexOf(current);
  if (direction === 1 && rack.length > 0 && Math.abs(current ?? 0) < rack[0]) return rack[0];
  if (on >= 0 && rack[on + direction] !== undefined) return rack[on + direction];
  // A machine with stops: less and more jump to the stop before and after.
  const jump = learnedWeightJump(exercise, profile, current ?? 0, direction, gear.learnStands);
  return jump === undefined ? stepNumber(current, direction, step, min, max) : Math.min(max, Math.max(min, jump));
}

// Far enough for any flick; the row starts again around a number outside it.
const EACH_WAY = 80;

/** Every number that less and more reach from here, from little to much. */
export function stepsAround(ex: WorkoutExercise, field: FieldName, current: number, gear: Gear): number[] {
  const walk = (direction: 1 | -1) => {
    const out: number[] = [];
    for (let at = current; out.length < EACH_WAY;) {
      const next = stepFrom(ex, field, at, direction, gear);
      if (Math.abs(next - at) < 0.001) break;
      out.push(next);
      at = next;
    }
    return out;
  };
  return [...walk(-1).reverse(), current, ...walk(1)];
}
