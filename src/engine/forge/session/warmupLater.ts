// A warm-up set later in the training that is often needless, such as leg press after squat and deadlift. On a
// pattern that is already warm it stays, but muted and with one sentence why: ticking it counts as a warm-up set,
// leaving it does not count as missed.
// This reads what is ticked and not the planned order (`warmNow`): the source must still be in its slot with a ticked
// set. Swapped for an exercise on the same pattern it still counts, and the sentence names the new one.

import { exerciseById } from '../../../data/exercises';
import type { Exercise } from '../../../models/exercise';
import type { WarmupScope } from '../program/strengthSettings/strengthChoices';
import { isCompound, newWarmState, noteWorked, warmupKind, type WarmKind, type WarmSource, type WarmState } from './warmup';

interface Row {
  kind: string;
  warmAlready?: boolean;
  done: boolean;
}
interface Block {
  slot: string;
  name: string;
  // For a swap on the same pattern; an unknown exercise (`known: false`) has no pattern.
  exerciseId?: string;
  known?: boolean;
  rows: Row[];
  warmFrom?: string;
  warmFromSlot?: string;
}

/**
 * The exercise that already did this warm-up according to the plan. Undefined when the warm-up set is simply needed.
 * `kind` is what Forge chose for this exercise.
 */
export function warmAlready(exercise: Exercise | undefined, kind: WarmKind, state: WarmState): WarmSource | undefined {
  if (!exercise || kind !== 'ramp') return undefined;
  return state.by.get(exercise.pattern);
}

/**
 * The same from the exercises before it, giving the name of the source. An exercise before it without warm-up sets
 * (`warmed: false`) makes nothing warm.
 */
export function warmAlreadyAfter(exercise: Exercise | undefined, before: { exercise: Exercise; name?: string; warmed?: boolean }[], scope: WarmupScope): string | undefined {
  const state = newWarmState();
  for (const b of before) noteWorked(state, b.exercise, b.warmed ?? true, b.name ? { name: b.name } : undefined);
  const kind: WarmKind = scope === 'exercise' && exercise && isCompound(exercise) ? 'full' : warmupKind(exercise, state);
  return warmAlready(exercise, kind, state)?.name;
}

const patternOf = (b: Block) => (b.known !== false && b.exerciseId ? exerciseById(b.exerciseId)?.pattern : undefined);

/**
 * The name of the source as it is done now, or undefined when this is an ordinary warm-up set. A draft without
 * `warmFromSlot` counts as ordinary.
 */
export function warmSourceNow(workout: readonly Block[], ex: Block): string | undefined {
  if (!ex.warmFrom || !ex.warmFromSlot || ex.warmFromSlot === ex.slot) return undefined;
  const source = workout.find((e) => e.slot === ex.warmFromSlot);
  if (!source || !source.rows.some((r) => r.done)) return undefined;
  if (source.name === ex.warmFrom) return source.name;
  const pattern = patternOf(ex);
  return pattern && patternOf(source) === pattern ? source.name : undefined;
}

export function warmNow(workout: readonly Block[], ex: Block): boolean {
  return warmSourceNow(workout, ex) !== undefined;
}

/** The fact first, then when to do it anyway. */
export function warmAlreadyLine(exercise: Pick<Exercise, 'loadsLegs' | 'resistance'> | undefined, from: string): string {
  const part = exercise?.loadsLegs ? 'Je benen zijn' : 'Je bovenlichaam is';
  const machine = exercise?.resistance === 'machine_stack' || exercise?.resistance === 'machine_plates';
  return `${part} warm van de ${from}. Twijfel je over ${machine ? 'de stoel of het gewicht' : 'het gewicht'}, doe hem dan.`;
}

/** `warm` comes from `warmNow`. Forge only sets `warmAlready` when the setting for muting is on. */
export function mutedWarmup(row: Row, warm: boolean): boolean {
  return warm && row.kind === 'warmup' && !!row.warmAlready && !row.done;
}

/** A row you may leave: done, or a muted warm-up set. */
export function leftAlone(row: Row, warm: boolean): boolean {
  return row.done || mutedWarmup(row, warm);
}

/** Something is ticked, and nothing is open except perhaps a muted warm-up set. */
export function allTicked(workout: readonly Block[], ex: Block): boolean {
  const warm = warmNow(workout, ex);
  return ex.rows.some((r) => r.done) && ex.rows.every((r) => leftAlone(r, warm));
}

export function workoutLeftAlone(workout: readonly Block[]): boolean {
  return workout.every((e) => {
    const warm = warmNow(workout, e);
    return e.rows.every((r) => leftAlone(r, warm));
  });
}
