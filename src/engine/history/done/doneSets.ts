// The sets of a strength training, beside the last time you did the same exercise.

import type { SessionLog } from '../../../models/training';
import type { ExerciseSetLog, SetLog } from '../../../models/sessionMeasures';
import { exerciseById } from '../../../data/exercises';
import { doneText as text } from '../../../text/doneScreen';
import { effectiveStrengthData } from '../../forge/exercises/exerciseCorrection';
import { effectiveGymProfileId } from '../../forge/exercises/gymCorrection';
import { formatWeight } from '../../forge/program/strengthModel/prescription';
import { isWorkSet } from '../../forge/session/workSets';
import type { DoneSetsRow } from './doneModel';

const workOf = (e: ExerciseSetLog): SetLog[] => e.sets.filter((s) => isWorkSet(s) && s.reps > 0);

function topWeight(sets: readonly SetLog[]): number | undefined {
  const weights = sets.map((s) => s.weightKg).filter((w): w is number => w !== undefined);
  return weights.length > 0 ? Math.max(...weights) : undefined;
}

// The weight of a machine says nothing in another gym, so that log is no last time.
function lastTop(exerciseId: string, log: SessionLog, logs: readonly SessionLog[]): number | undefined {
  const gym = effectiveGymProfileId(log);
  const earlier = logs
    .filter((l) => l.id !== log.id && l.type === 'strength' && l.completedAt < log.completedAt)
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  for (const l of earlier) {
    const other = effectiveGymProfileId(l);
    if (gym && other && gym !== other) continue;
    const sets = (effectiveStrengthData(l) ?? []).filter((e) => e.exerciseId === exerciseId).flatMap(workOf);
    if (sets.length > 0) return topWeight(sets);
  }
  return undefined;
}

function askedOf(sets: readonly SetLog[]): string | undefined {
  const reps = sets[0].repsAsked;
  const same = reps !== undefined && sets.every((s) => s.repsAsked === reps && s.seconds === undefined);
  return same ? `${sets.length} × ${reps}` : text.sets.count(sets.length);
}

/** One row per exercise with at least one work set, in the order you did them. */
export function doneSets(log: SessionLog, logs: readonly SessionLog[]): DoneSetsRow[] {
  return (effectiveStrengthData(log) ?? []).flatMap((e) => {
    const sets = workOf(e);
    if (sets.length === 0) return [];
    const exercise = exerciseById(e.exerciseId);
    const top = topWeight(sets);
    const before = top === undefined ? undefined : lastTop(e.exerciseId, log, logs);
    return [{
      name: exercise?.name ?? e.exerciseName,
      asked: askedOf(sets),
      reps: sets.map((s) => (s.seconds !== undefined ? text.sets.seconds(s.seconds) : `${s.reps}`)).join(' · '),
      ...(top !== undefined ? { weight: formatWeight(exercise, top) } : {}),
      heavier: top !== undefined && before !== undefined && top > before,
    }];
  });
}
