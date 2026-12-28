// The sets of a strength training, beside the last time you did the same exercise.

import type { SessionLog } from '../../../models/training';
import type { ExerciseSetLog, SetLog } from '../../../models/sessionMeasures';
import type { Exercise } from '../../../models/exercise';
import { exerciseById } from '../../../data/exercises';
import { doneText as text } from '../../../text/doneScreen';
import { effectiveStrengthData } from '../../forge/exercises/exerciseCorrection';
import { effectiveGymProfileId } from '../../forge/exercises/gymCorrection';
import { exerciseKey, fromTotalSource } from '../../forge/program/strengthHistory';
import { formatWeight } from '../../forge/program/strengthModel/prescription';
import { isWorkSet } from '../../forge/session/workSets';
import { slotOf, type AskedDone } from './doneAsked';
import type { DoneSetsRow } from './doneModel';

const workOf = (e: ExerciseSetLog): SetLog[] => e.sets.filter((s) => isWorkSet(s) && s.reps > 0);

// The heaviest set. The weight of an assisted machine is help (strengthWeights.ts), so the least help is the heaviest.
function topWeight(exercise: Exercise | undefined, sets: readonly SetLog[]): { kg: number; load: number } | undefined {
  const helps = exercise?.resistance === 'assisted_bodyweight';
  const all = sets.flatMap((s) => (s.weightKg === undefined ? [] : [{ kg: s.weightKg, load: helps ? -Math.abs(s.weightKg) : s.weightKg }]));
  return all.length > 0 ? all.reduce((a, b) => (b.load > a.load ? b : a)) : undefined;
}

// The load of the last time. A machine in another gym, and a source that logs two dumbbells as one weight, are no last
// time.
function lastLoad(entry: ExerciseSetLog, log: SessionLog, logs: readonly SessionLog[]): number | undefined {
  const { key, exercise } = exerciseKey(entry.exerciseId, entry.exerciseName);
  const gym = effectiveGymProfileId(log);
  const total = fromTotalSource(log, entry.exerciseName);
  const earlier = logs
    .filter((l) => l.id !== log.id && l.type === 'strength' && l.completedAt < log.completedAt)
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  for (const l of earlier) {
    const other = effectiveGymProfileId(l);
    if (gym && other && gym !== other) continue;
    const same = (effectiveStrengthData(l) ?? []).filter((e) => exerciseKey(e.exerciseId, e.exerciseName).key === key && fromTotalSource(l, e.exerciseName) === total);
    const sets = same.flatMap(workOf);
    if (sets.length > 0) return topWeight(exercise, sets)?.load;
  }
  return undefined;
}

// What Forge asked, else the reps you did when they were all the same.
function askedOf(sets: readonly SetLog[]): string | undefined {
  const byForge = sets.some((s) => s.repsAsked !== undefined);
  const of = (s: SetLog) => (byForge ? s.repsAsked : s.reps);
  const reps = of(sets[0]);
  const same = reps !== undefined && sets.every((s) => of(s) === reps && s.seconds === undefined);
  return same ? `${sets.length} × ${reps}` : text.sets.count(sets.length);
}

/** One row per exercise with at least one work set, in the order you did them. With `asked` what you left out
 * stands below, so that the count in the verdict can be seen in the rows. */
export function doneSets(log: SessionLog, logs: readonly SessionLog[], asked?: AskedDone): DoneSetsRow[] {
  const rows = (effectiveStrengthData(log) ?? []).flatMap((e) => {
    const sets = workOf(e);
    if (sets.length === 0) return [];
    const { exercise } = exerciseKey(e.exerciseId, e.exerciseName);
    const wanted = asked?.short.get(slotOf(e) ?? '');
    const top = topWeight(exercise, sets);
    const before = top && lastLoad(e, log, logs);
    return [{
      name: exerciseById(e.exerciseId)?.name ?? e.exerciseName,
      asked: wanted !== undefined ? text.sets.partOf(sets.length, wanted) : askedOf(sets),
      reps: sets.map((s) => (s.seconds !== undefined ? text.sets.seconds(s.seconds) : `${s.reps}`)).join(' · '),
      ...(top !== undefined ? { weight: formatWeight(exercise, top.kg) } : {}),
      heavier: top !== undefined && before !== undefined && top.load > before,
    }];
  });
  return [...rows, ...(asked?.leftOut ?? []).map((e) => ({ name: e.name, asked: text.sets.partOf(0, e.sets), reps: '', heavier: false }))];
}
