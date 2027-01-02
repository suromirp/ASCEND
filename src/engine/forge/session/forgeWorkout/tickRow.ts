import type { SetKind } from '../../../../models/sessionMeasures';
import { DEFAULT_RIR } from '../../program/strengthModel/sessionAnalysis';
import { allTicked, leftAlone, warmNow, workoutLeftAlone } from '../warmupLater';
import { MAX_ROW_SECONDS } from '../../program/forgeLadder';
import { midReps, type WorkoutRow, type WorkoutExercise } from './workoutRow';
import { supersetRest, turnMark, turnMarkAt } from '../superset';
import { REST_AFTER_WARMUP, REST_AFTER_RAMP, restAfterLast, type RestRule } from './workoutRest';

/** The most a row can hold: a typo like 2000 kg becomes 500. */
export const MAX_ROW_KG = 500;
export const MAX_ROW_REPS = 100;

export function updateRow(ex: WorkoutExercise, rowId: string, patch: Partial<Pick<WorkoutRow, 'weightKg' | 'reps' | 'rir' | 'seconds'>>): WorkoutExercise {
  const clean = { ...patch };
  if (clean.seconds !== undefined) clean.seconds = Math.min(MAX_ROW_SECONDS, Math.max(0, Math.round(clean.seconds)));
  // Negative is the help of an assisted machine; the screen keeps other exercises at 0 or more.
  if (clean.weightKg !== undefined) clean.weightKg = Math.min(MAX_ROW_KG, Math.max(-MAX_ROW_KG, clean.weightKg));
  if (clean.reps !== undefined) clean.reps = Math.min(MAX_ROW_REPS, Math.max(0, Math.round(clean.reps)));
  // A RIR you give yourself is measured; one you clear is empty again.
  const mine = 'rir' in clean;
  return { ...ex, rows: ex.rows.map((r) => (r.id === rowId ? { ...r, ...clean, ...(mine ? { rirAssumed: false } : {}) } : r)) };
}

export interface TickResult {
  workout: WorkoutExercise[];
  // Start the rest timer for this many seconds.
  restSec?: number;
  // In a superset: straight on to the other exercise, so a rest that still runs is over.
  straightOn?: true;
}

// A ticked row takes what is still empty from its target. A work set without any weight takes the weight of the set
// before it (`carryKg`), because reps without a weight would count for nothing.
function fillTicked(row: WorkoutRow, carryKg: number | undefined, now: number): WorkoutRow {
  return {
    ...row,
    done: true,
    doneAt: now,
    ...(row.weightKg === undefined && row.target.weightKg !== undefined ? { weightKg: row.target.weightKg } : row.weightKg === undefined && row.kind === 'work' && carryKg !== undefined ? { weightKg: carryKg } : {}),
    ...(row.reps === undefined ? { reps: row.target.timedSec ?? midReps(row.target) } : {}),
    // A hold ticked without seconds takes the prescription, as with reps.
    ...(row.target.holdSec !== undefined && row.seconds === undefined ? { seconds: row.target.holdSec } : {}),
    // A RIR left empty is filled with the aim and marked as not measured.
    ...(row.rir === undefined && row.kind === 'work' && row.target.rir !== undefined ? { rir: row.target.rir, rirAssumed: true } : {}),
  };
}

// An unticked row loses its time, but remembers when it was first ticked.
function unticked(row: WorkoutRow): WorkoutRow {
  const { doneAt, firstDoneAt, superset: _turn, ...rest } = row;
  void _turn;
  const first = earliest(firstDoneAt, doneAt);
  return { ...rest, done: false, ...(first !== undefined ? { firstDoneAt: first } : {}) };
}

function finiteMs(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

export function earliest(a: unknown, b: unknown): number | undefined {
  const xs = [finiteMs(a), finiteMs(b)].filter((v): v is number => v !== undefined);
  return xs.length > 0 ? Math.min(...xs) : undefined;
}

// In a superset the row remembers which exercise it was done in turns with.
const inTurn = (row: WorkoutRow, slot: string | undefined): WorkoutRow => (slot ? { ...row, superset: slot } : row);

// Without a rule the rest of the exercise itself holds.
function restResult(next: WorkoutExercise[], ex: WorkoutExercise, rule: RestRule | undefined): TickResult {
  const restSec = rule ? restAfterLast(next, ex, rule) : ex.restSec;
  return restSec ? { workout: next, restSec } : { workout: next };
}

export function tickAllRows(workout: WorkoutExercise[], slot: string, now: number = Date.now(), rule?: RestRule): TickResult {
  const ex = workout.find((e) => e.slot === slot);
  if (!ex || ex.rows.length === 0) return { workout };
  // Ticking everything skips a muted warm-up set, because that one may be left.
  const untick = allTicked(workout, ex);
  const warm = warmNow(workout, ex);
  let carry: number | undefined;
  const next = workout.map((e) =>
    e.slot === slot
      ? {
          ...e,
          rows: e.rows.map((r) => {
            const out = untick ? (r.done ? unticked(r) : r) : leftAlone(r, warm) || r.done ? r : inTurn(fillTicked(r, carry, now), turnMarkAt(workout, ex, r));
            if (r.kind === 'work' && out.weightKg !== undefined) carry = out.weightKg;
            return out;
          }),
        }
      : e,
  );
  if (untick) return { workout: next };
  const allDone = workoutLeftAlone(next);
  return allDone ? { workout: next } : restResult(next, ex, rule);
}

export function tickRow(workout: WorkoutExercise[], slot: string, rowId: string, now: number = Date.now(), rule?: RestRule): TickResult {
  const ex = workout.find((e) => e.slot === slot);
  const row = ex?.rows.find((r) => r.id === rowId);
  if (!ex || !row) return { workout };
  const done = !row.done;
  const index = ex.rows.indexOf(row);
  const before = ex.rows.slice(0, index).reverse().find((r) => r.kind === 'work' && r.weightKg !== undefined)?.weightKg;
  const filled: WorkoutRow = done ? inTurn(fillTicked(row, before, now), turnMark(workout, ex, row)) : unticked(row);
  const next = workout.map((e) => (e.slot === slot ? { ...e, rows: e.rows.map((r) => (r.id === rowId ? filled : r)) } : e));
  if (!done) return { workout: next };
  const superset = supersetRest(next, slot, filled);
  if (superset === 0) return { workout: next, straightOn: true };
  if (superset !== undefined) return { workout: next, restSec: superset };
  const lastWarmup = row.kind === 'warmup' && !ex.rows.slice(index + 1).some((r) => r.kind === 'warmup');
  const allDone = workoutLeftAlone(next);
  const rest = (row.kind === 'work' || lastWarmup) && !allDone;
  if (!rest) return { workout: next };
  if (row.kind === 'work') return restResult(next, ex, rule);
  const single = ex.rows.filter((r) => r.kind === 'warmup').length === 1;
  return { workout: next, restSec: Math.min(ex.restSec, single ? REST_AFTER_RAMP : REST_AFTER_WARMUP) };
}

/**
 * Half of the first work set, in steps of 2.5 kg. With a very light weight that would round up to the work set
 * itself, so then the plain half in quarter kilos holds. A warm-up set is always lighter.
 */
export function warmupWeightFor(workKg: number): number | undefined {
  const w = Math.round((workKg * 0.5) / 2.5) * 2.5;
  if (w > 0 && w < workKg * 0.92) return w;
  const half = Math.round(workKg * 0.5 * 4) / 4;
  return half > 0 && half < workKg ? half : undefined;
}

export function addRow(ex: WorkoutExercise, kind: SetKind): WorkoutExercise {
  const n = ex.rows.length;
  const id = `${ex.slot}:a${Date.now().toString(36)}${n}`;
  if (kind === 'work') {
    const lastWork = [...ex.rows].reverse().find((r) => r.kind === 'work');
    const target = lastWork?.target ?? { repsLow: 8, repsHigh: 10, rir: DEFAULT_RIR };
    const row: WorkoutRow = { id, kind, target, ...(lastWork?.weightKg !== undefined ? { weightKg: lastWork.weightKg } : {}), ...(lastWork?.forgeKg !== undefined ? { forgeKg: lastWork.forgeKg } : {}), reps: lastWork?.reps ?? midReps(target), ...(lastWork?.seconds !== undefined ? { seconds: lastWork.seconds } : {}), ...(lastWork?.band !== undefined ? { band: lastWork.band } : {}), done: false };
    return { ...ex, rows: [...ex.rows, row] };
  }
  const firstWork = ex.rows.find((r) => r.kind === 'work');
  const weight = firstWork?.weightKg !== undefined ? warmupWeightFor(firstWork.weightKg) : undefined;
  const row: WorkoutRow = { id, kind, target: { ...(weight !== undefined ? { weightKg: weight } : {}), repsLow: 8, repsHigh: 8 }, ...(weight !== undefined ? { weightKg: weight } : {}), reps: 8, done: false };
  const at = ex.rows.findIndex((r) => r.kind === 'work');
  const rows = at < 0 ? [...ex.rows, row] : [...ex.rows.slice(0, at), row, ...ex.rows.slice(at)];
  return { ...ex, rows };
}

/** The last row that is not ticked yet goes; a ticked row stays, because you did it. */
export function removeLastRow(ex: WorkoutExercise): WorkoutExercise {
  const index = ex.rows.map((r) => !r.done).lastIndexOf(true);
  if (index < 0 || ex.rows.length <= 1) return ex;
  return { ...ex, rows: ex.rows.filter((_, i) => i !== index) };
}
