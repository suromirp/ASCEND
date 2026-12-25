// What a superset says about your strength. With different muscles you do as many reps as always; with the same
// muscles clearly fewer (Zhang and colleagues, Sports Medicine 2025). So only there a lower number says little about
// your strength. It is a reading: the log never changes.

import { exerciseById } from '../../../data/exercises';
import type { Exercise } from '../../../models/exercise';
import type { SessionLog } from '../../../models/training';
import type { SetLog } from '../../../models/sessionMeasures';
import { effectiveStrengthData } from '../exercises/exerciseCorrection';
import { shareMuscles } from './muscleShare';
import { isWorkSet } from './workSets';

/** The exercise a set was done in turns with, after "Dit was eigenlijk" when you corrected that one. */
function partnerExercise(log: Pick<SessionLog, 'strengthData' | 'exerciseCorrections'>, exerciseId: string): Exercise | undefined {
  const at = (log.strengthData ?? []).findIndex((e) => e.exerciseId === exerciseId);
  return exerciseById(effectiveStrengthData(log)?.[at]?.exerciseId ?? exerciseId);
}

/** Whether this set was done in turns with an exercise for the same muscles. */
export function tiredByPartner(log: Pick<SessionLog, 'strengthData' | 'exerciseCorrections'>, exercise: Exercise | undefined, set: SetLog): boolean {
  return typeof set.superset === 'string' && isWorkSet(set) && shareMuscles(partnerExercise(log, set.superset), exercise);
}
