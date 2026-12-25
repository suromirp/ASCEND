// The exercises of the one strength training of a week with three runs. The four main lifts fit in 45 minutes. With the time
// for all of it chest and back get five sets, above the four a week needs.

import type { ExercisePrescription } from '../models/training';
import { wholeBodyText } from '../text/wholeBody';
import { exerciseById } from './exercises';

type Row = [slot: string, exercise: string, sets: number, reps: string, priority: ExercisePrescription['priority'], notes?: string];
const ROWS: Row[] = [
  ['fb1', 'back-squat', 3, '5-8', 'core'],
  ['fb2', 'romanian-deadlift', 3, '8-10', 'core'],
  ['fb3', 'bench-press', 3, '6-8', 'core'],
  ['fb4', 'chest-supported-row', 3, '8-10', 'core', wholeBodyText.otherRow],
  ['fb5', 'bulgarian-split-squat', 2, '8-10', 'accessory'],
  ['fb6', 'lat-pulldown', 2, '10-12', 'accessory'],
  ['fb8', 'incline-dumbbell-press', 2, '8-10', 'accessory'],
  ['fb9', 'leg-press-calf-raise', 3, '12-15', 'optional'],
  ['fb7', 'plank', 2, '45s', 'optional'],
];

export const WHOLE_BODY_EXERCISES: readonly ExercisePrescription[] = ROWS.map(([id, exercise, sets, reps, priority, notes]) => ({
  id, exerciseName: exerciseById(exercise)?.name ?? exercise, sets, reps, priority, ...(notes ? { notes } : {}),
}));
