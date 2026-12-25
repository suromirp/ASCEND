import type { Exercise } from '../../../../models/exercise';
import type { SetLog } from '../../../../models/sessionMeasures';
import { formatNumberNL } from '../../../../utils/number';
import { formatWeight } from '../../program/strengthModel/prescription';
import { isWorkSet } from '../workSets';
import type { RowTarget, WorkoutRow, WorkoutExercise } from './workoutRow';

export const kgText = (n: number) => formatNumberNL(n, 2);

/** "11-13", "8", or "9+" for a set to failure and for an open set with a reserve. */
export function repsText(t: RowTarget): string {
  return t.failure || t.open ? `${t.repsLow}+` : t.repsLow === t.repsHigh ? `${t.repsLow}` : `${t.repsLow}-${t.repsHigh}`;
}

/**
 * The prescription of a set in two parts, so that the screen can break the line between weight and reps and never
 * inside "8-10". A set without a weight has no lead.
 */
export function targetParts(row: WorkoutRow, exercise?: Exercise): { lead: string; reps: string } {
  const t = row.target;
  if (t.timedSec !== undefined) return { lead: '', reps: `${t.timedSec} sec` };
  if (t.holdSec !== undefined) return t.weightKg !== undefined ? { lead: `${weightText(t.weightKg, exercise)} ×`, reps: `${t.holdSec} sec` } : { lead: '', reps: `${t.holdSec} sec` };
  const reps = repsText(t);
  return t.weightKg !== undefined ? { lead: `${weightText(t.weightKg, exercise)} ×`, reps } : { lead: '', reps: `${reps} herh.` };
}

/** Help on an assisted machine reads as "hulp 30 kg × 9-11", not as "-30 kg". */
export function targetText(row: WorkoutRow, exercise?: Exercise): string {
  const { lead, reps } = targetParts(row, exercise);
  return lead ? `${lead} ${reps}` : reps;
}

/**
 * What the round button "Over" shows: "F" for a set to failure while the value is 0, else the number, with 5 and up
 * as "5+".
 */
export function overFace(row: WorkoutRow, value: number): string {
  if (row.target.failure && value === 0) return 'F';
  return value >= 5 ? '5+' : String(value);
}

const weightText = (kg: number, exercise?: Exercise): string => (exercise?.resistance === 'assisted_bodyweight' ? formatWeight(exercise, kg) : `${kgText(kg)} kg`);

/** The set of last time at the same place: the n-th warm-up for a warm-up row, the n-th work set for a work row. */
export function previousFor(ex: WorkoutExercise, row: WorkoutRow): SetLog | undefined {
  if (!ex.previous) return undefined;
  const sameKind = ex.rows.filter((r) => r.kind === row.kind);
  const n = sameKind.indexOf(row);
  const prev = ex.previous.filter((s) => (row.kind === 'warmup' ? !isWorkSet(s) : isWorkSet(s)));
  return prev[n];
}

export function previousText(set: SetLog | undefined, exercise?: Exercise): string | undefined {
  if (!set) return undefined;
  if (typeof set.seconds === 'number') return set.weightKg !== undefined ? `${weightText(set.weightKg, exercise)} × ${set.seconds} sec` : `${set.seconds} sec`;
  return set.weightKg !== undefined ? `${weightText(set.weightKg, exercise)} × ${set.reps}` : `${set.reps} herh.`;
}
