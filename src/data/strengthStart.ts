// The first weeks of strength for someone who never lifted, per training and per step. Every number is an expert choice
// in line with ACSM for beginners (one to three sets, 8 to 12 repetitions, well short of failure), no measured value.
// The place of an exercise keeps the id of the ordinary training, so that a place that stays the same stays one place.

import type { ExercisePrescription } from '../models/training';
import { strengthStartText } from '../text/strengthStart';
import { wholeBodyText } from '../text/wholeBody';
import { exerciseById } from './exercises';

const { focus, slot } = strengthStartText;

/**
 * 1: machines and your own weight. 2: dumbbells and a third set. 3: the ordinary exercises with fewer sets. After the
 * last step a training is the ordinary one.
 */
export type StrengthStage = 1 | 2 | 3;

/**
 * So many times the same training on step 1, on step 2 before the app asks for step 3, and on step 3. Step 3 only
 * starts after your Akkoord, because it brings the barbell.
 */
export const TIMES_PER_STAGE = 4;

interface StageContent {
  minutes: { full: number; short: number; minimum: number };
  exercises: ExercisePrescription[];
}

export interface StrengthStartTraining {
  focus: string;
  stages: Partial<Record<StrengthStage, StageContent>>;
}

// Three repetitions in reserve.
const EASY = 7;
const FIRST = { full: 35, short: 25, minimum: 15 };
const SECOND = { full: 50, short: 35, minimum: 20 };

type Row = [slot: string, exercise: string, sets: number, reps: string, priority: ExercisePrescription['priority'], notes?: string];
const rows = (list: Row[]): ExercisePrescription[] =>
  list.map(([id, exercise, sets, reps, priority, notes]) => ({ id, exerciseName: exerciseById(exercise)?.name ?? exercise, sets, reps, rpe: EASY, priority, ...(notes ? { notes } : {}) }));

/** Trainings whose steps count for each other, so a change between them never starts the build-up again. */
export const STEP_FAMILY: Readonly<Record<string, readonly string[]>> = {
  tpl_full_body: ['tpl_full_body', 'tpl_lower_a'],
  tpl_lower_a: ['tpl_lower_a', 'tpl_full_body'],
  tpl_upper_a: ['tpl_upper_a', 'tpl_full_body'],
};

export const STRENGTH_START: Readonly<Record<string, StrengthStartTraining>> = {
  tpl_lower_a: {
    focus: focus.lowerA,
    stages: {
      1: { minutes: FIRST, exercises: rows([
        ['ex8', 'leg-press', 2, '10-12', 'core'],
        ['ex9', 'glute-bridge', 2, '10-12', 'core'],
        ['ex10', 'seated-leg-curl', 2, '10-12', 'accessory'],
        ['ex11', 'step-up', 2, '8-10 per been', 'accessory', slot.lowStep],
        ['ex13', 'plank', 2, '20s', 'optional'],
      ]) },
      2: { minutes: SECOND, exercises: rows([
        ['ex8', 'goblet-squat', 3, '8-10', 'core'],
        ['ex9', 'dumbbell-rdl', 3, '8-10', 'core'],
        ['ex10', 'seated-leg-curl', 2, '10-12', 'accessory'],
        ['ex11', 'step-up', 2, '8-10 per been', 'accessory'],
        ['ex12', 'leg-press-calf-raise', 2, '12-15', 'optional'],
        ['ex13', 'plank', 2, '30s', 'optional'],
      ]) },
      3: { minutes: SECOND, exercises: rows([
        ['ex8', 'back-squat', 3, '8-10', 'core'],
        ['ex9', 'romanian-deadlift', 3, '8-10', 'core'],
        ['ex10', 'seated-leg-curl', 2, '10-12', 'accessory'],
        ['ex11', 'split-squat', 2, '8-10 per been', 'accessory'],
        ['ex12', 'leg-press-calf-raise', 2, '12-15', 'optional'],
        ['ex13', 'plank', 2, '45s', 'optional'],
      ]) },
    },
  },
  tpl_upper_a: {
    focus: focus.upperA,
    stages: {
      1: { minutes: FIRST, exercises: rows([
        ['ex1', 'machine-chest-press', 2, '10-12', 'core'],
        ['ex2', 'seated-cable-row', 2, '10-12', 'core'],
        ['ex4', 'lat-pulldown', 2, '10-12', 'accessory'],
        ['ex5', 'lateral-raise', 2, '12-15', 'accessory'],
        ['ex7', 'dumbbell-curl', 2, '12-15', 'optional'],
      ]) },
      2: { minutes: SECOND, exercises: rows([
        ['ex1', 'dumbbell-bench-press', 3, '8-10', 'core'],
        ['ex2', 'seated-cable-row', 3, '8-10', 'core'],
        ['ex3', 'dumbbell-shoulder-press', 2, '8-10', 'core'],
        ['ex4', 'lat-pulldown', 2, '10-12', 'accessory'],
        ['ex5', 'lateral-raise', 2, '12-15', 'accessory'],
        ['ex6', 'triceps-pushdown', 2, '12-15', 'optional'],
      ]) },
      3: { minutes: SECOND, exercises: rows([
        ['ex1', 'bench-press', 3, '8-10', 'core'],
        ['ex2', 'barbell-row', 3, '8-10', 'core'],
        ['ex3', 'overhead-press', 2, '8-10', 'core'],
        ['ex4', 'lat-pulldown', 2, '10-12', 'accessory'],
        ['ex5', 'lateral-raise', 2, '12-15', 'accessory'],
        ['ex6', 'triceps-pushdown', 2, '12-15', 'optional'],
      ]) },
    },
  },
  tpl_upper_b: {
    focus: focus.upperB,
    stages: {
      1: { minutes: FIRST, exercises: rows([
        ['ex14', 'machine-chest-press', 2, '10-12', 'core'],
        ['ex16', 'machine-row', 2, '10-12', 'core'],
        ['ex17', 'lat-pulldown', 2, '10-12', 'accessory'],
        ['ex18', 'lateral-raise', 2, '12-15', 'accessory'],
        ['ex20', 'triceps-pushdown', 2, '12-15', 'optional'],
      ]) },
      2: { minutes: SECOND, exercises: rows([
        ['ex14', 'machine-chest-press', 3, '8-10', 'core'],
        ['ex16', 'chest-supported-row', 3, '8-10', 'core'],
        ['ex17', 'lat-pulldown', 2, '10-12', 'accessory'],
        ['ex18', 'lateral-raise', 2, '12-15', 'accessory'],
        ['ex19', 'hammer-curl', 2, '12-15', 'optional'],
        ['ex20', 'triceps-pushdown', 2, '12-15', 'optional'],
      ]) },
      3: { minutes: SECOND, exercises: rows([
        ['ex14', 'machine-chest-press', 3, '8-10', 'core'],
        ['ex15', 'incline-dumbbell-press', 2, '8-10', 'core'],
        ['ex16', 'chest-supported-row', 3, '8-10', 'core'],
        ['ex17', 'assisted-pull-up', 2, '8-10', 'core', slot.orPulldown],
        ['ex18', 'lateral-raise', 2, '12-15', 'accessory'],
        ['ex19', 'hammer-curl', 2, '12-15', 'optional'],
      ]) },
    },
  },
  tpl_lower_b: {
    focus: focus.lowerB,
    stages: {
      1: { minutes: FIRST, exercises: rows([
        ['ex21', 'leg-press', 2, '10-12', 'core'],
        ['ex22', 'step-up', 2, '8-10 per been', 'core', slot.lowStep],
        ['ex23', 'seated-leg-curl', 2, '10-12', 'accessory'],
        ['ex24', 'seated-calf-raise', 2, '12-15', 'accessory'],
        ['ex25', 'side-plank', 2, '15s', 'optional', slot.perSide],
      ]) },
      2: { minutes: SECOND, exercises: rows([
        ['ex21', 'goblet-squat', 3, '8-10', 'core'],
        ['ex22', 'step-up', 3, '8-10 per been', 'core'],
        ['ex23', 'seated-leg-curl', 3, '10-12', 'accessory'],
        ['ex24', 'seated-calf-raise', 2, '12-15', 'accessory'],
        ['ex25', 'side-plank', 2, '30s', 'optional', slot.perSide],
      ]) },
    },
  },
  // The one training of a week with three runs, with the steps of the legs.
  tpl_full_body: {
    focus: wholeBodyText.focus,
    stages: {
      1: { minutes: FIRST, exercises: rows([
        ['fb1', 'leg-press', 2, '10-12', 'core'],
        ['fb2', 'glute-bridge', 2, '10-12', 'core'],
        ['fb3', 'machine-chest-press', 2, '10-12', 'core'],
        ['fb4', 'seated-cable-row', 2, '10-12', 'core'],
        ['fb7', 'plank', 2, '20s', 'optional'],
      ]) },
      2: { minutes: SECOND, exercises: rows([
        ['fb1', 'goblet-squat', 3, '8-10', 'core'],
        ['fb2', 'dumbbell-rdl', 3, '8-10', 'core'],
        ['fb3', 'dumbbell-bench-press', 3, '8-10', 'core'],
        ['fb4', 'seated-cable-row', 3, '8-10', 'core'],
        ['fb7', 'plank', 2, '30s', 'optional'],
      ]) },
      3: { minutes: SECOND, exercises: rows([
        ['fb1', 'back-squat', 3, '8-10', 'core'],
        ['fb2', 'romanian-deadlift', 3, '8-10', 'core'],
        ['fb3', 'bench-press', 3, '8-10', 'core'],
        ['fb4', 'chest-supported-row', 3, '8-10', 'core'],
        ['fb7', 'plank', 2, '45s', 'optional'],
      ]) },
    },
  },
  // For a period without a gym. After step 1 the ordinary one follows by itself: it never needs a weight.
  tpl_bodyweight: {
    focus: focus.ownWeight,
    stages: {
      1: { minutes: { full: 20, short: 15, minimum: 10 }, exercises: rows([
        ['bw1', 'eccentric-squat', 2, '8-10', 'core', slot.slowDown],
        ['bw2', 'glute-bridge', 2, '10-12', 'core'],
        ['bw3', 'incline-push-up', 2, '6-10', 'core', slot.handsUp],
        ['bw4', 'bodyweight-calf-raise', 2, '12-15', 'accessory'],
      ]) },
    },
  },
};
