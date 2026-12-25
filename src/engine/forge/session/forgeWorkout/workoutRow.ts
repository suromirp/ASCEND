import { exerciseById } from '../../../../data/exercises';
import type { Exercise } from '../../../../models/exercise';
import type { SetBand, SetKind, SetLog } from '../../../../models/sessionMeasures';
import type { SetAim } from '../../program/strengthModel/setFatigue';

export interface RowTarget {
  weightKg?: number;
  repsLow: number;
  repsHigh: number;
  rir?: number;
  // A hold or a plank: seconds instead of reps.
  timedSec?: number;
  // A hold of a ladder: the seconds asked, which you fill in yourself (`WorkoutRow.seconds`). `timedSec` is only an
  // aim without a field.
  holdSec?: number;
  // A set to failure from repsLow ("9+").
  failure?: boolean;
  // "7+ met 1 over": a set to failure that became an open set with a reserve because there is no spotter.
  open?: boolean;
  // Forge raised the reserve to at least 1, because failure without a spotter is dangerous (`spotter.ts`). Only for
  // the sign at the set; it lives in the draft, not in the log.
  spotter?: boolean;
}

export interface WorkoutRow {
  id: string;
  kind: SetKind;
  target: RowTarget;
  // What you fill in. Prefilled from the target, so ticking is enough.
  weightKg?: number;
  reps?: number;
  rir?: number;
  // How long you held a hold; goes to the log as `SetLog.seconds` with reps 1.
  seconds?: number;
  // The band that helped, only at pull-up and dip.
  band?: SetBand;
  // "Ging het netjes?"; absent is unknown.
  clean?: boolean;
  // The RIR is the aim of the plan, not what you felt: you ticked the set without touching the field, or the setting
  // "Met het doel" filled it in. Typing or choosing a RIR yourself clears it.
  rirAssumed?: boolean;
  done: boolean;
  // When the row was ticked (epoch ms); goes onto the log as `SetLog.at`. Unticking removes it.
  doneAt?: number;
  // The first moment this row was ticked, kept when you untick it and tick it again. Ticking again days later is no
  // new work, so the day "Afronden" proposes does not move. Draft only.
  firstDoneAt?: number;
  // You changed kg or reps yourself, or took the prescription, so a weight you change on an earlier set no longer
  // carries over to this one. Draft only.
  edited?: boolean;
  // The reps Forge last put in this row, to see afterwards whether you did something else than asked. Draft only.
  forgeReps?: number;
  // The weight Forge put in this row after an adjustment during the training. Absent: the weight of the prescription.
  // A weight you type yourself never sets it. Goes onto the log as `SetLog.forgeKg`.
  forgeKg?: number;
  // The reps Forge asked at its own weight (`forgeOwnKg`), kept while you have typed another weight and `forgeReps` is
  // the estimate for that one. Absent: `forgeReps` belongs to the weight of Forge. Draft only.
  planReps?: number;
  // The reps are the estimate of Forge for a weight you typed, so another weight may estimate them again. Typing reps
  // yourself clears it. Draft only.
  repsEstimated?: boolean;
  // A warm-up row: its weight as a share of the first work weight. While you do not touch the row it follows that
  // weight, and an empty row fills in as soon as set 1 gets a weight. Draft only.
  share?: number;
  // A planned warm-up set on a pattern that is already warm (`warmupLater.ts`): muted, and leaving it does not count
  // as missed. Draft only.
  warmAlready?: boolean;
  // The slot of the exercise this set was done in turns with (`superset.ts`); set when you tick it.
  superset?: string;
  // The first work set on a machine without trainings in this gym, or after a new way of loading. It always asks how
  // many reps you had left, and Forge then reckons from the answer. This is not the calibration set of
  // `calibration.ts`, which is an extra set. The log keeps the mark.
  measure?: true;
}

export interface WorkoutExercise {
  // The slot in the template (its exercise id): stable through a swap.
  slot: string;
  // The id in our own list, or the slot when the list does not know the name.
  exerciseId: string;
  name: string;
  known: boolean;
  rows: WorkoutRow[];
  // The weights really used on this exercise before today (cables and stacks), so that a proposal in the training
  // rounds to weights the machine has.
  usedKg?: number[];
  // The sentence that says why ("Zelfde gewicht als vorige keer...").
  reason?: string;
  // A warning that stays visible under the name. An older draft lacks this field and has the warning glued before
  // `reason`.
  notice?: string;
  // The sets of the last time, warm-up and work, in order.
  previous?: SetLog[];
  // How many trainings with this exercise came before today; "Hoeveel over?" asks after every set in the first ones.
  // Absent in an old draft: not counted.
  trainings?: number;
  restSec: number;
  // The slot of the other exercise of a superset; that one points back (`superset.ts`).
  superset?: string;
  // The name of the exercise this one replaced, for this training only.
  swappedFrom?: string;
  // The earlier exercise that already warmed this pattern. Absent: an ordinary warm-up set, or none.
  warmFrom?: string;
  // Where the prescription of a machine comes from when that is not only the active gym: an estimate from another gym
  // or converted work.
  gymLine?: string;
  // The slot of that exercise. The row is only muted while that slot still holds a source that counts and at least
  // one of its sets is ticked (`warmNow`).
  warmFromSlot?: string;
  // The swap came from "Stap lichter" or "Stap zwaarder" and not from "Ruilen", so the rows are those of the step
  // itself.
  ladderStep?: boolean;
  timed: boolean;
  // A hold with seconds you fill in; it has no RIR.
  hold?: boolean;
  // Dumbbells are logged as the total of two (the weights are sums of two from the rack).
  dumbbellTotal?: boolean;
  // The share of strength each earlier work set costs the next, as the proposal counted it. The adjusting in the
  // training reads it from here.
  fatiguePerSet?: number;
  // The extra share after a hard top set before a back-off set, as the proposal counted it. Absent in an old draft:
  // the start value.
  fatigueAfterHard?: number;
  // Work sets of the program you removed, with their place, for "Terugzetten".
  dropped?: { row: WorkoutRow; index: number }[];
  // The estimated strength the prescription used for the first work set.
  strengthKg?: number;
  // The step up after the top of the range: the line that says so, the reason without the step, and the work sets as
  // they would have been, for "Terugzetten".
  raise?: { line: string; reason?: string; back: { rowId: string; weightKg?: number; reps: number }[] };
  // You put the step up back. The exercise then counts as touched, so that a reopened draft keeps the weight you put
  // back.
  raiseUndone?: boolean;
}

/** "6-8" is 6 to 8, "10 per been" is 10, "45s" is 45 seconds. */
export function parseReps(text: string): RowTarget | undefined {
  const t = text.toLowerCase();
  const timed = t.match(/(\d+)\s*(s|sec|seconden|seconds)\b/);
  if (timed) {
    const n = Number(timed[1]);
    return { repsLow: n, repsHigh: n, timedSec: n };
  }
  const range = t.match(/(\d+)\s*(?:-|\u2013|tot|to)\s*(\d+)/);
  if (range) {
    const a = Number(range[1]);
    const b = Number(range[2]);
    return { repsLow: Math.min(a, b), repsHigh: Math.max(a, b) };
  }
  const one = t.match(/(\d+)/);
  return one ? { repsLow: Number(one[1]), repsHigh: Number(one[1]) } : undefined;
}

/** The weight Forge itself last put in this row: after an adjustment that one, else the prescription. */
export const forgeOwnKg = (r: WorkoutRow): number | undefined => r.forgeKg ?? r.target.weightKg;

/** Forge writes this in a row itself, so reps kept for an earlier weight of Forge no longer hold. */
export function forgeWrites(r: WorkoutRow, patch: Partial<WorkoutRow>): WorkoutRow {
  const { planReps: _old, ...rest } = r;
  void _old;
  return { ...rest, ...patch };
}

export const midReps = (t: RowTarget) => Math.round((t.repsLow + t.repsHigh) / 2);

/** What each work set of a training asks, in order (the rows of Forge). */
export const workAims = (ex: WorkoutExercise): SetAim[] => ex.rows.filter((r) => r.kind === 'work').map((r) => ({ ...(r.target.rir !== undefined ? { rir: r.target.rir } : {}), ...(r.target.failure ? { failure: true } : {}) }));

export const exerciseOf = (ex: Pick<WorkoutExercise, 'exerciseId' | 'known'>): Exercise | undefined => (ex.known ? exerciseById(ex.exerciseId) : undefined);

export function progress(workout: WorkoutExercise[]): { done: number; total: number } {
  const work = workout.flatMap((e) => e.rows.filter((r) => r.kind === 'work'));
  return { done: work.filter((r) => r.done).length, total: work.length };
}
