// Sets you add or remove in a training. The tail of a row id tells where a set comes from: `s` or `w` with a number
// is the program, `a` is added by you and `c` is a copy. A removed work set of the program is kept in `dropped` with
// its place, so that one quiet line can offer "Terugzetten". Only ticked sets reach the log.

import type { WorkoutExercise, WorkoutRow } from './forgeWorkout/workoutRow';

export interface DroppedRow {
  row: WorkoutRow;
  index: number;
}

export function isOwnRow(row: Pick<WorkoutRow, 'id'>): boolean {
  const tail = row.id.slice(row.id.lastIndexOf(':') + 1);
  return /^[ac][0-9a-z]+$/.test(tail);
}

/** The number as the screen shows it: "3" for the third work set, "W1" for the first warm-up set. */
export function rowLabel(ex: Pick<WorkoutExercise, 'rows'>, rowId: string): string {
  const row = ex.rows.find((r) => r.id === rowId);
  if (!row) return '';
  const n = ex.rows.filter((r) => r.kind === row.kind).findIndex((r) => r.id === rowId) + 1;
  return row.kind === 'warmup' ? `W${n}` : String(n);
}

/** Also a ticked one, but never the last row of the exercise. */
export const canRemoveRow = (ex: Pick<WorkoutExercise, 'rows'>, rowId: string): boolean => ex.rows.length > 1 && ex.rows.some((r) => r.id === rowId);

export interface RemoveResult {
  ex: WorkoutExercise;
  removed?: DroppedRow;
  label: string;
}

// Keeps only sound parts, because a draft can be old or damaged.
type Drop = NonNullable<WorkoutExercise['dropped']>[number];
function dropsOf(ex: Pick<WorkoutExercise, 'dropped'>): Drop[] {
  if (!Array.isArray(ex.dropped)) return [];
  return ex.dropped.filter((d): d is Drop => typeof d === 'object' && d !== null && typeof d.index === 'number' && typeof d.row === 'object' && d.row !== null && typeof d.row.id === 'string' && typeof d.row.kind === 'string');
}

/** A work set of the program is kept in `dropped`; a warm-up set or your own set is not. */
export function removeSet(ex: WorkoutExercise, rowId: string): RemoveResult {
  if (!canRemoveRow(ex, rowId)) return { ex, label: '' };
  const index = ex.rows.findIndex((r) => r.id === rowId);
  const row = ex.rows[index];
  const label = rowLabel(ex, rowId);
  const rows = ex.rows.filter((r) => r.id !== rowId);
  const keep = row.kind === 'work' && !isOwnRow(row);
  return {
    ex: { ...ex, rows, ...(keep ? { dropped: [...dropsOf(ex), { row, index }] } : {}) },
    removed: { row, index },
    label,
  };
}

/** At its old place, or at the end when that place is gone. */
export function reinsertRow(ex: WorkoutExercise, removed: DroppedRow): WorkoutExercise {
  if (ex.rows.some((r) => r.id === removed.row.id)) return ex;
  const at = Math.max(0, Math.min(removed.index, ex.rows.length));
  const dropped = dropsOf(ex).filter((d) => d.row.id !== removed.row.id);
  return { ...ex, rows: [...ex.rows.slice(0, at), removed.row, ...ex.rows.slice(at)], ...(dropped.length > 0 ? { dropped } : { dropped: undefined }) };
}

/** "Terugzetten" under the sets: everything you removed from the program comes back. */
export function restoreDropped(ex: WorkoutExercise): WorkoutExercise {
  let out = ex;
  // In reverse order of removal, because each place was right while the later sets were still there.
  for (const d of [...dropsOf(ex)].reverse()) out = reinsertRow(out, d);
  return out;
}

export const droppedCount = (ex: Pick<WorkoutExercise, 'dropped'>): number => dropsOf(ex).length;

export function droppedLine(n: number): string {
  return n === 1 ? '1 set van je programma verwijderd' : `${n} sets van je programma verwijderd`;
}

/** What is left of the program plus what you removed. */
export function programmedWorkSets(ex: WorkoutExercise): number {
  return ex.rows.filter((r) => r.kind === 'work' && !isOwnRow(r)).length + dropsOf(ex).filter((d) => d.row.kind === 'work').length;
}

/** An extra sentence for when the reason names a number of sets that no longer matches what you do. */
export function ownCountSentence(ex: WorkoutExercise): string | undefined {
  if (!ex.reason?.startsWith('Je programma vraagt nu') && !ex.reason?.includes(' Je programma vraagt nu')) return undefined;
  const mine = ex.rows.filter((r) => r.kind === 'work').length;
  return mine === programmedWorkSets(ex) ? undefined : `Jij doet er ${mine}.`;
}

export function reasonWithOwnCount(ex: WorkoutExercise): string | undefined {
  const extra = ownCountSentence(ex);
  return ex.reason && extra ? `${ex.reason} ${extra}` : ex.reason;
}

/**
 * The setting "Vegen om te verwijderen": missing means on, and only a real `false` turns it off. Removing then still
 * works through the set menu.
 */
export function swipeDeleteOn(s: { forgeSwipeDelete?: unknown } | undefined | null): boolean {
  return s?.forgeSwipeDelete !== false;
}
