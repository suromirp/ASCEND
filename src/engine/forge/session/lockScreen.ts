// What Forge shows above the lock screen and in its live notification: the set that is next, the set you just did and
// a line per exercise. It only reads the training; ticking and changing go through the same functions as the table.

import { forgeLockText } from '../../../text/forgeLock';
import { formatNumberNL } from '../../../utils/number';
import { kgLabel } from '../../../utils/kg';
import { addedKgOf } from '../program/forgeLadder';
import { activeRow, exerciseComplete, type FieldName, type RowRef } from './forgeInput';
import { quickRirLabel } from './forgeReckon';
import { exerciseOf, midReps, progress, type RowTarget, type WorkoutExercise, type WorkoutRow } from './forgeWorkout/workoutRow';
import { leftAlone, warmNow } from './warmupLater';

export interface LockSet {
  ex: WorkoutExercise;
  row: WorkoutRow;
  /** Its place among the sets of the same kind. */
  n: number;
  of: number;
}

const at = (ex: WorkoutExercise, row: WorkoutRow): LockSet => {
  const same = ex.rows.filter((r) => r.kind === row.kind);
  return { ex, row, n: same.indexOf(row) + 1, of: same.length };
};

/** The set to do now: the chosen one while it is open, else the next one. Undefined when everything is done. */
export function lockSet(workout: WorkoutExercise[], active: RowRef | undefined): LockSet | undefined {
  const find = (ref: RowRef | undefined) => {
    const ex = workout.find((e) => e.slot === ref?.slot);
    const row = ex?.rows.find((r) => r.id === ref?.rowId);
    return ex && row && !row.done ? at(ex, row) : undefined;
  };
  return find(active) ?? find(activeRow(workout, active));
}

/** The first open set of an exercise you choose yourself, because a machine is busy for example. */
export function openRowOf(workout: WorkoutExercise[], slot: string): RowRef | undefined {
  const ex = workout.find((e) => e.slot === slot);
  if (!ex || exerciseComplete(ex)) return undefined;
  const warm = warmNow(workout, ex);
  const row = ex.rows.find((r) => !leftAlone(r, warm));
  return row && { slot, rowId: row.id };
}

function lastTicked(workout: readonly WorkoutExercise[]): LockSet | undefined {
  let last: LockSet | undefined;
  for (const ex of workout) for (const row of ex.rows) if (row.done && (row.doneAt ?? 0) >= (last?.row.doneAt ?? 0)) last = at(ex, row);
  return last;
}

/** Whether the next set belongs to another exercise than the set you did, so its name has to stand there. */
export const changesExercise = (workout: readonly WorkoutExercise[], next: LockSet): boolean => {
  const last = lastTicked(workout);
  return !!last && last.ex.slot !== next.ex.slot;
};

/** The set you ticked last, when "Hoeveel had je over?" fits it: a work set counted in reps. */
export function justDone(workout: readonly WorkoutExercise[]): LockSet | undefined {
  const last = lastTicked(workout);
  if (!last || last.row.kind !== 'work' || last.ex.timed || last.ex.hold || last.row.target.timedSec !== undefined) return undefined;
  return last;
}

/** The exercise after this one, else an earlier one that is still open. */
export function exerciseAfter(workout: readonly WorkoutExercise[], slot: string | undefined): WorkoutExercise | undefined {
  const i = workout.findIndex((e) => e.slot === slot);
  return [...workout.slice(i + 1), ...workout.slice(0, Math.max(0, i))].find((e) => !exerciseComplete(e));
}

export const setTitle = ({ row, n, of }: LockSet): string => (row.kind === 'warmup' ? forgeLockText.warmup(n, of) : forgeLockText.set(n, of));
export const soonTitle = ({ row, n, of }: LockSet): string => (row.kind === 'warmup' ? forgeLockText.soonWarmup : forgeLockText.soonSet(n, of));

interface LockField {
  field: FieldName;
  what: string;
  /** As it is stored, so the help of a machine is negative. Undefined while it is empty. */
  value: number | undefined;
  /** The program only counts the seconds, so there is nothing to change. */
  fixed?: boolean;
}

const kgOf = (row: WorkoutRow) => row.weightKg ?? row.target.weightKg;
const secondsOf = (row: WorkoutRow) => row.target.timedSec ?? row.seconds ?? row.target.holdSec;
const repsOf = (row: WorkoutRow) => row.reps ?? midReps(row.target);

/** The reps or seconds on the screen, also when the field is still empty: less and more go on from there. */
export const shownNumber = ({ row }: LockSet, field: FieldName): number | undefined => (field === 'reps' ? repsOf(row) : field === 'seconds' ? secondsOf(row) : undefined);

/** The large numbers of a set. Your own weight without anything added has no kilos. */
export function lockFields({ ex, row }: LockSet): LockField[] {
  const exercise = exerciseOf(ex);
  const kg = kgOf(row);
  const out: LockField[] = [];
  if (kg !== undefined || (exercise?.resistance !== 'bodyweight' && !ex.timed && !ex.hold)) {
    const what = exercise?.resistance === 'assisted_bodyweight' ? forgeLockText.help : addedKgOf(exercise) !== undefined ? forgeLockText.added : forgeLockText.kg;
    out.push({ field: 'weightKg', what, value: kg });
  }
  const sec = secondsOf(row);
  if (sec !== undefined || ex.hold) out.push({ field: 'seconds', what: forgeLockText.seconds, value: sec, ...(row.target.timedSec !== undefined ? { fixed: true } : {}) });
  else out.push({ field: 'reps', what: forgeLockText.reps, value: repsOf(row) });
  return out;
}

/** The number as you read it. */
export const lockNumber = (value: number): string => formatNumberNL(Math.abs(value), 2);

const aimText = (t: RowTarget): string => {
  const sec = t.timedSec ?? t.holdSec;
  if (sec !== undefined) return forgeLockText.sec(sec);
  return t.failure || t.open ? forgeLockText.orMore(t.repsLow) : forgeLockText.range(t.repsLow, t.repsHigh);
};
const leftText = (row: WorkoutRow): string | undefined => (row.kind === 'work' && row.target.rir !== undefined ? forgeLockText.left(quickRirLabel(row.target.rir)) : undefined);

/** "6 tot 8" and "2 over". */
export const lockGoal = ({ row }: LockSet): { aim: string; left?: string } => ({ aim: aimText(row.target), left: leftText(row) });

/** "60 kg × 7". */
function loadText({ ex, row }: LockSet): string {
  const kg = kgOf(row);
  const sec = secondsOf(row);
  const amount = sec !== undefined ? forgeLockText.sec(sec) : String(repsOf(row));
  if (kg === undefined || (kg === 0 && exerciseOf(ex)?.resistance !== 'assisted_bodyweight')) return sec !== undefined ? amount : `${amount} ${forgeLockText.reps}`;
  const weight = kgLabel(Math.abs(kg), 2);
  return `${exerciseOf(ex)?.resistance === 'assisted_bodyweight' ? forgeLockText.kgHelp(weight) : weight} × ${amount}`;
}

/** "60 kg × 7 met 2 over". */
export function soonText(set: LockSet): string {
  const left = leftText(set.row);
  return `${loadText(set)}${left ? ` ${forgeLockText.withLeft} ${left}` : ''}`;
}

// More dots than this nobody counts at a glance.
const MOST_DOTS = 20;

/** The next set as a picture: a round per set of its kind, and a dot per rep with open ones for what you keep. */
export function nextPicture({ ex, row }: LockSet): { rounds: { id: string; is: 'done' | 'next' | 'open' }[]; dots?: { reps: number; left: number }; left?: string } {
  const rounds = ex.rows.filter((r) => r.kind === row.kind).map((r) => ({ id: r.id, is: r === row ? ('next' as const) : r.done ? ('done' as const) : ('open' as const) }));
  const reps = secondsOf(row) === undefined && !ex.hold ? repsOf(row) : undefined;
  const left = leftText(row);
  if (reps === undefined || left === undefined) return { rounds, ...(left ? { left } : {}) };
  const over = Math.min(5, Math.round(Math.max(0, row.target.rir ?? 0)));
  return { rounds, left, ...(reps + over <= MOST_DOTS ? { dots: { reps, left: over } } : {}) };
}

/** The numbers of the next set that say something: your own weight with nothing added is no number. */
export const nextFields = (set: LockSet): (LockField & { value: number })[] => lockFields(set).flatMap((f) => (f.value === undefined || (f.field === 'weightKg' && f.value === 0) ? [] : [{ ...f, value: f.value }]));

/** The line under an exercise in "Je training". */
export function exerciseLine(ex: WorkoutExercise, now: LockSet | undefined): string {
  if (now?.ex.slot === ex.slot) return [forgeLockText.now, now.row.kind === 'work' ? forgeLockText.setShort(now.n) : forgeLockText.warmup(1, 1).toLowerCase(), loadText(now)].join(' · ');
  if (exerciseComplete(ex)) return forgeLockText.ready;
  const work = ex.rows.filter((r) => r.kind === 'work');
  const rows = work.length > 0 ? work : ex.rows;
  return rows.length > 0 ? forgeLockText.sets(rows.length, aimText((rows.find((r) => !r.done) ?? rows[0]).target)) : '';
}

/** A dot per work set. */
export const setDots = (ex: WorkoutExercise): boolean[] => ex.rows.filter((r) => r.kind === 'work').map((r) => r.done);

/** How much of each exercise is done, from 0 to 1. */
export const exerciseShares = (workout: readonly WorkoutExercise[]): number[] => workout.map((ex) => {
  const { done, total } = progress([ex]);
  return total > 0 ? done / total : 0;
});

export interface LockNotice {
  title: string;
  text: string;
  /** For the status bar, at most seven characters: "2/4". */
  chip?: string;
  /** While you rest and after it: when it ends or ended, and what the notification says before and after that. */
  rest?: { endsAt: number; title: string; over: string };
  /** Work sets per exercise, for the line. */
  parts: { done: number; total: number }[];
}

/** The live notification: your set, or your rest with the set that comes after it. */
export function lockNotice(workout: WorkoutExercise[], active: RowRef | undefined, restEndsAt: number | undefined): LockNotice {
  const parts = workout.map((ex) => progress([ex])).filter((p) => p.total > 0);
  const set = lockSet(workout, active);
  if (!set) return { title: forgeLockText.notice.ready, text: forgeLockText.notice.readyText, parts };
  const text = `${setTitle(set)} · ${loadText(set)}`;
  return { title: set.ex.name, text, chip: `${set.n}/${set.of}`, ...(restEndsAt !== undefined ? { rest: { endsAt: restEndsAt, title: forgeLockText.rest, over: forgeLockText.restOver } } : {}), parts };
}
