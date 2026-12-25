// Fills only empty fields of a log that came from the same workout: the `rir` of a set without one, and the warm-up
// sets of an exercise without any. Reps and weights of the working sets must equal those of the file, else the exercise
// stays as it is. Nothing is overwritten or removed, and it happens only on a tap.

import type { SessionLog } from '../../models/training';
import type { ExerciseSetLog, SetLog } from '../../models/sessionMeasures';
import { nameKey, type MacroFactorSet, type MacroFactorWorkout } from './macrofactorImport';
import { isMissingHelp } from './macrofactorSets';
import { isWorkSet } from '../forge/session/workSets';

const sameWeight = (a: number | undefined, b: number | undefined) => (a === undefined || b === undefined ? a === b : Math.abs(a - b) < 1e-9);

function mergeEntry(entry: ExerciseSetLog, fileSets: MacroFactorSet[]): ExerciseSetLog | undefined {
  const fileWork = fileSets.filter((s) => s.kind !== 'warmup');
  const storedWork = entry.sets.filter(isWorkSet);
  if (fileWork.length !== storedWork.length || storedWork.length === 0) return undefined;
  if (!storedWork.every((s, i) => s.reps === fileWork[i].reps && (sameWeight(s.weightKg, fileWork[i].weightKg) || isMissingHelp(s.weightKg, fileWork[i].weightKg)))) return undefined;

  const hasWarmups = entry.sets.some((s) => !isWorkSet(s));
  const fillRir = (stored: SetLog, file: MacroFactorSet): SetLog => {
    let next = stored;
    // A stored set without a weight where the file has a negative one: the help on an assisted machine.
    if (isMissingHelp(next.weightKg, file.weightKg)) next = { ...next, weightKg: file.weightKg };
    if (next.rir === undefined && file.rir !== undefined) next = { ...next, rir: file.rir };
    return next;
  };

  let sets: SetLog[];
  if (hasWarmups) {
    // The stored warm-up sets stay as they are; only the working sets get a RIR.
    let w = 0;
    sets = entry.sets.map((s) => (isWorkSet(s) ? fillRir(s, fileWork[w++]) : s));
  } else {
    let w = 0;
    sets = [];
    for (const file of fileSets) {
      if (file.kind === 'warmup') {
        sets.push({ reps: file.reps, ...(file.weightKg !== undefined ? { weightKg: file.weightKg } : {}), ...(file.rir !== undefined ? { rir: file.rir } : {}), kind: 'warmup' });
      } else {
        sets.push(fillRir(storedWork[w], file));
        w++;
      }
    }
  }
  return JSON.stringify(sets) === JSON.stringify(entry.sets) ? undefined : { ...entry, sets };
}

/** Undefined when there is nothing to add. */
export function enrichStrengthData(log: SessionLog, workout: MacroFactorWorkout): ExerciseSetLog[] | undefined {
  if (!log.strengthData || log.strengthData.length === 0) return undefined;
  const byName = new Map(workout.exercises.map((e) => [nameKey(e.name), e]));
  let changed = false;
  const data = log.strengthData.map((entry) => {
    const file = byName.get(nameKey(entry.exerciseName));
    if (!file) return entry;
    const merged = mergeEntry(entry, file.loggedSets ?? file.sets);
    if (!merged) return entry;
    changed = true;
    return merged;
  });
  return changed ? data : undefined;
}
