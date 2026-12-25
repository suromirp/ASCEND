// The rules behind the row for a calisthenics step in Forge: the lines of an exercise on a ladder, the rows of a hold
// or of a step you tapped to, the band, and when "Ging het netjes?" is asked. Nothing here changes the planning, a
// template or a log.

import { exerciseById } from '../../../data/exercises';
import { LADDER_PLACE, SKILL_FLOOR_REPS, SKILL_FLOOR_SECONDS, skillLadderById, type SkillLadder, type SkillLadderStep } from '../../../data/skillLadders';
import type { Exercise } from '../../../models/exercise';
import { SET_BANDS, type SetBand, type SetLog } from '../../../models/sessionMeasures';
import { formatNumberNL } from '../../../utils/number';
import type { LadderState } from '../../goals/skillLadder';
import type { RowTarget, WorkoutExercise, WorkoutRow } from '../session/forgeWorkout/workoutRow';
import { isWorkSet } from '../session/workSets';
import { isNum } from '../../../utils/guards';

/** A hold goes in steps of 5 seconds and lasts an hour at most, as in the log. */
export const SECONDS_STEP = 5;
export const MAX_ROW_SECONDS = 3600;
export const secondsBounds = { min: 0, max: MAX_ROW_SECONDS };

interface Place {
  ladder: SkillLadder;
  // Counts from 1.
  step: number;
  at: SkillLadderStep;
}

function placeOf(exercise: Pick<Exercise, 'id'> | undefined): Place | undefined {
  const place = exercise ? LADDER_PLACE.get(exercise.id) : undefined;
  const ladder = place ? skillLadderById(place.id) : undefined;
  const at = ladder?.steps[(place?.step ?? 0) - 1];
  return place && ladder && at ? { ladder, step: place.step, at } : undefined;
}

/** The extra weight a step asks for, otherwise undefined. */
export function addedKgOf(exercise: Pick<Exercise, 'id'> | undefined): number | undefined {
  const at = placeOf(exercise)?.at;
  return at?.test.kind === 'reps' ? at.test.addedKg : undefined;
}

interface LadderStepLink {
  exerciseId: string;
  name: string;
}

export interface LadderLines {
  /** "Stap 4 van 7": the second number is the number of steps of the ladder. */
  step: string;
  /** "Toets: 3 keer 8", "Toets: 3 keer 30 seconden", "Toets: 3 keer 8 met 2,5 kg erbij". */
  test: string;
  /** The explanation of those numbers. */
  explain: string;
  /** The step before and after; step 1 has no lighter one and the last has no harder one. */
  lighter?: LadderStepLink;
  harder?: LadderStepLink;
}

const linkAt = (ladder: SkillLadder, step: number): LadderStepLink | undefined => {
  const id = ladder.steps[step - 1]?.exerciseId;
  const e = id ? exerciseById(id) : undefined;
  return e ? { exerciseId: e.id, name: e.name } : undefined;
};

// Once per exercise, because the ladders are fixed data, so an exercise in Forge is not drawn again with every tap.
const LINES = new Map<string, LadderLines | undefined>();

export function ladderLines(exercise: Pick<Exercise, 'id'> | undefined): LadderLines | undefined {
  if (!exercise) return undefined;
  if (!LINES.has(exercise.id)) LINES.set(exercise.id, makeLines(exercise));
  return LINES.get(exercise.id);
}

function makeLines(exercise: Pick<Exercise, 'id'>): LadderLines | undefined {
  const place = placeOf(exercise);
  if (!place) return undefined;
  const { ladder, step, at } = place;
  const total = ladder.steps.length;
  const t = at.test;
  const test =
    t.kind === 'hold'
      ? `Toets: ${t.sets} keer ${t.seconds} seconden`
      : t.addedKg !== undefined
        ? `Toets: ${t.sets} keer ${t.reps} met ${formatNumberNL(t.addedKg, 2)} kg erbij`
        : `Toets: ${t.sets} keer ${t.reps}`;
  const last = step === total;
  const lighter = step > 1 ? linkAt(ladder, step - 1) : undefined;
  const harder = !last ? linkAt(ladder, step + 1) : undefined;
  return {
    step: `Stap ${step} van ${total}`,
    test,
    explain: last ? 'Dit is de zwaarste stap.' : 'Haal je dat met nette vorm, dan kan de volgende stap.',
    ...(lighter ? { lighter } : {}),
    ...(harder ? { harder } : {}),
  };
}

/**
 * The quiet line with the proposal of the ladder, without a button. Only on the exercise at the current step (harder)
 * or at the step above the proposal (lighter); an exercise already at the proposed step gets none.
 */
export function ladderHint(exercise: Pick<Exercise, 'id'> | undefined, state: LadderState | null | undefined): string | undefined {
  const place = placeOf(exercise);
  const proposal = state?.proposal;
  if (!place || !state || !proposal || state.ladderId !== place.ladder.id || place.step === proposal.step) return undefined;
  const name = exerciseById(proposal.exerciseId)?.name;
  if (!name) return undefined;
  if (proposal.kind === 'harder' && state.current === place.step) return `Toets gehaald. Volgende stap: ${name}.`;
  if (proposal.kind === 'lighter' && place.step === proposal.step + 1) return `Drie trainingen onder de onderkant. Lichtere stap: ${name}.`;
  return undefined;
}

/** The band of the last working set of your previous time on this exercise, otherwise none. */
export function lastBand(previous: readonly SetLog[] | undefined): SetBand | undefined {
  const work = (previous ?? []).filter((s) => s && isWorkSet(s));
  const band = work.at(-1)?.band;
  return band !== undefined && (SET_BANDS as readonly string[]).includes(band) ? band : undefined;
}

export interface LadderRowsInput {
  slotId: string;
  exercise: Exercise;
  setCount: number;
  /** The sets of your last training on this exercise (this step). */
  previous?: readonly SetLog[];
  /** The reserve from the plan; a hold has none. */
  rir?: number;
  /** Set the band of your previous time ready ("Band bij optrekken en dip", only with `assist: 'band'`). */
  band: boolean;
}

/**
 * The rows of a hold, or of a step you tapped to. The number of working sets stays; the target comes from the step
 * itself: your last time on that step (a hold at most the test), otherwise the bottom (5 reps, 10 seconds). Reps of
 * another step do not go along. Extra weight: your last time, otherwise `addedKg`.
 */
export function ladderRows(input: LadderRowsInput): { rows: WorkoutRow[]; hold: boolean } {
  const { slotId, exercise, setCount, previous, rir, band } = input;
  const bandNow = band && exercise.assist === 'band' ? lastBand(previous) : undefined;
  // The target comes from sets with the same band as is ready now (without a band: only sets without one).
  const work = (previous ?? []).filter((s) => s && isWorkSet(s) && s.band === bandNow);
  const test = placeOf(exercise)?.at.test;
  const hold = exercise.measure === 'hold';
  const added = addedKgOf(exercise);
  let target: RowTarget;
  let row: Pick<WorkoutRow, 'weightKg' | 'reps' | 'seconds'>;
  if (hold) {
    const done = work.map((s) => s.seconds).filter((n): n is number => isNum(n) && n > 0);
    const top = test?.kind === 'hold' ? test.seconds : MAX_ROW_SECONDS;
    const seconds = done.length > 0 ? Math.min(top, Math.max(...done)) : SKILL_FLOOR_SECONDS;
    target = { repsLow: 1, repsHigh: 1, holdSec: seconds };
    row = { reps: 1, seconds };
  } else {
    const counted = (added !== undefined ? work.filter((s) => isNum(s.weightKg) && s.weightKg >= added) : work).filter((s) => isNum(s.reps) && s.reps > 0);
    let reps = SKILL_FLOOR_REPS;
    let weightKg: number | undefined;
    if (added !== undefined) {
      // Extra weight: the top set of your last time (the heaviest weight, then the most reps), weight and reps of
      // that one set; without such a set the extra weight of the step and the bottom.
      const top = [...counted].sort((a, b) => b.weightKg! - a.weightKg! || b.reps - a.reps)[0];
      weightKg = top ? top.weightKg! : added;
      if (top) reps = top.reps;
    } else if (counted.length > 0) {
      reps = Math.max(...counted.map((s) => s.reps));
    }
    target = { ...(weightKg !== undefined ? { weightKg } : {}), repsLow: reps, repsHigh: reps, ...(rir !== undefined ? { rir } : {}) };
    row = { ...(weightKg !== undefined ? { weightKg } : {}), reps };
  }
  const rows: WorkoutRow[] = Array.from({ length: Math.max(1, setCount) }, (_, i) => ({
    id: `${slotId}:s${i}`,
    kind: 'work',
    target,
    ...row,
    ...(hold ? {} : { forgeReps: row.reps }),
    ...(bandNow ? { band: bandNow } : {}),
    done: false,
  }));
  return { rows, hold };
}

/** The band of your previous time on the open working sets of an exercise that the model planned (Pull-Up, Dip). */
export function withLastBand(rows: WorkoutRow[], previous: readonly SetLog[] | undefined): WorkoutRow[] {
  const band = lastBand(previous);
  return band ? rows.map((r) => (r.kind === 'work' ? { ...r, band } : r)) : rows;
}

export const BAND_LABEL: Record<SetBand, string> = { licht: 'Licht', middel: 'Middel', zwaar: 'Zwaar' };

/** The band the choice shows: that of the first open working set, or of the last one when all are done. */
export function bandOf(ex: Pick<WorkoutExercise, 'rows'>): SetBand | null {
  const work = ex.rows.filter((r) => r.kind === 'work');
  const row = work.find((r) => !r.done) ?? work.at(-1);
  return row?.band ?? null;
}

/** A choice holds for the open working sets; a done set keeps what it had. */
export function withBand(ex: WorkoutExercise, band: SetBand | null): WorkoutExercise {
  return {
    ...ex,
    rows: ex.rows.map((r) => {
      if (r.kind !== 'work' || r.done) return r;
      if (band) return { ...r, band };
      const { band: _gone, ...rest } = r;
      void _gone;
      return rest;
    }),
  };
}

/**
 * After ticking a working set on a ladder step, only when the set reaches the floor (5 reps or 10 seconds) and
 * without a band: below it, or with help, the answer changes nothing about the result.
 */
export function asksClean(ex: WorkoutExercise, rowId: string, exercise: Exercise | undefined): boolean {
  if (!exercise?.ladder) return false;
  const row = ex.rows.find((r) => r.id === rowId);
  if (!row || row.kind !== 'work' || !row.done || row.band !== undefined) return false;
  if (exercise.measure === 'hold') return isNum(row.seconds) && row.seconds >= SKILL_FLOOR_SECONDS;
  return isNum(row.reps) && row.reps >= SKILL_FLOOR_REPS;
}

/** Yes is `clean: true`, no is `clean: false`; no answer leaves it empty. */
export function withClean(ex: WorkoutExercise, rowId: string, clean: boolean | undefined): WorkoutExercise {
  return {
    ...ex,
    rows: ex.rows.map((r) => {
      if (r.id !== rowId) return r;
      if (clean !== undefined) return { ...r, clean };
      const { clean: _gone, ...rest } = r;
      void _gone;
      return rest;
    }),
  };
}

/**
 * "Telt voor Pull-Up With Added Weight." below a working set of Pull-Up or Dip with at least the extra weight of the
 * step above, without a band. The same rule as skillLadder.ts uses when it reads your logs.
 */
export function countsForLine(exercise: Exercise | undefined, row: Pick<WorkoutRow, 'kind' | 'weightKg' | 'band'>): string | undefined {
  const place = placeOf(exercise);
  if (!place || exercise?.resistance !== 'bodyweight' || row.kind !== 'work' || row.band !== undefined) return undefined;
  const next = place.ladder.steps[place.step];
  if (!next || next.test.kind !== 'reps' || next.test.addedKg === undefined) return undefined;
  if (!isNum(row.weightKg) || row.weightKg < next.test.addedKg) return undefined;
  const name = exerciseById(next.exerciseId)?.name;
  return name ? `Telt voor ${name}.` : undefined;
}
