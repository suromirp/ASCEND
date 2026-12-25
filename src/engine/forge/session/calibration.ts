// The calibration set. An estimate of reps in reserve only holds when it is checked against a real outcome now and
// then, so once in four weeks one main exercise gets an extra set, as far as it goes with good form. With "Vragen" it
// is a proposal with "Akkoord"; with "Automatisch erbij" the set is there when the training opens. It tires, so it
// stays away from trips, tests, races and illness.

import type { PlannedSession, SessionTemplate } from '../../../models/training';
import { addDays, daysBetween, mondayOfWeek } from '../../../utils/dates';
import { isMountainTrip } from '../../history/sportKind';
import { isTestOrRace } from '../../planning/templateRoles';
import type { WorkoutExercise, WorkoutRow } from './forgeWorkout/workoutRow';
import type { ForgeEvent } from '../../../models/forgeLog';
import { setCountEvent } from './forgeLog/forgeLogEvents';
import { rowLabel } from './forgeRows';
import { addRow } from './forgeWorkout/tickRow';
import { exerciseById } from '../../../data/exercises';
import { isCompound } from './warmup';
import type { CalibrationMode } from '../program/strengthSettings/strengthChoices';
import type { IllnessEpisode } from '../../../models/illness';
import type { LeavePeriod } from '../../../models/leave';
import { leaveDays } from '../../week/leave';
import { dayRules, recoveryState, type EasedRange, type RecoveryRange } from '../../week/dayRules';
import { raceDatesOf } from '../../goals/raceWindow';

const CALIBRATION_DAYS = 28;
// As far as it goes with good form, with one rep left.
export const CALIBRATION_RIR = 1;
// Days before a trip, test or race in which the set is not planned.
const LEAD_DAYS = 3;
// Trainings with the exercise that must come first (`WorkoutExercise.trainings`).
const MIN_TRAININGS = 3;

/**
 * `quiet` is an easy week (a calm start, the light week of a wave) or the recovery after a goal; `off` means strength
 * training is switched off.
 */
export type CalibrationBlock = 'ill' | 'away' | 'nogym' | 'quiet' | 'off' | 'eased' | 'pending' | 'recent' | 'trip' | 'test';

export type { CalibrationMode } from '../program/strengthSettings/strengthChoices';

export interface CalibrationInput {
  date: string;
  // The day of the last calibration set.
  lastAt?: string;
  planned: PlannedSession[];
  templates: SessionTemplate[];
  // Covers being ill and the building up after it.
  illness?: IllnessEpisode[];
  leave?: LeavePeriod[];
  // Forge makes this training lighter ("Lichter" with tired legs), which does not go with a set to near failure.
  eased?: boolean;
  quietWeeks?: readonly EasedRange[];
  strengthOff?: boolean;
  // The recovery after a closed goal, up to and including its last day.
  recovery?: readonly RecoveryRange[];
  // Another training is still open as a draft with a calibration set. The four weeks only start at "Afronden", so
  // without this two sets could fall within four weeks.
  pending?: boolean;
}

// The causes of `dayRules.ts` (step `add_set`) in the words of the calibration set.
const BLOCK_OF: Partial<Record<string, CalibrationBlock>> = {
  ill: 'ill', ill_light: 'ill', ramp: 'ill', off: 'away', trek: 'away', nogym: 'nogym', race: 'test', taper: 'test', recovery: 'quiet', eased: 'quiet', strength_off: 'off',
};

/** Why the set cannot be there now; undefined means it can. */
export function calibrationBlock(i: CalibrationInput): CalibrationBlock | undefined {
  // The shared day rules come first: while ill or building up the set would tire and would not measure your ordinary
  // strength.
  const v = dayRules({
    today: i.date, illness: i.illness, leave: i.leave, races: raceDatesOf(i.planned, i.templates), strengthOff: i.strengthOff,
    ...recoveryState(i.recovery, i.quietWeeks),
  }).may({ date: i.date, step: 'add_set', template: { id: 'calibration', type: 'strength' } });
  if (!v.ok && BLOCK_OF[v.cause]) return BLOCK_OF[v.cause];
  const days = leaveDays(i.leave);
  if (i.eased) return 'eased';
  if (i.pending) return 'pending';
  if (i.lastAt && Math.abs(daysBetween(i.lastAt, i.date)) < CALIBRATION_DAYS) return 'recent';
  const week = mondayOfWeek(i.date);
  const until = addDays(i.date, LEAD_DAYS);
  const byId = new Map(i.templates.map((t) => [t.id, t]));
  let block: CalibrationBlock | undefined;
  // A trek as a leave period counts as a trip, in the same week or in the days right after.
  for (let n = 0; n < 7 + LEAD_DAYS; n++) {
    const d = n < 7 ? addDays(week, n) : addDays(i.date, n - 7 + 1);
    if (days.get(d)?.kind === 'trek') block = 'trip';
  }
  for (const s of i.planned) {
    if (s.status === 'skipped') continue;
    const inWeek = mondayOfWeek(s.scheduledDate) === week;
    const soon = s.scheduledDate >= i.date && s.scheduledDate <= until;
    if (!inWeek && !soon) continue;
    const t = byId.get(s.templateId);
    if (!t) continue;
    if (isTestOrRace(t)) return 'test';
    if (isMountainTrip(t)) block = 'trip';
  }
  return block;
}

/** The main exercise: the first compound one with outside weight whose work sets are all still open. */
export function calibrationSlot(workout: WorkoutExercise[]): string | undefined {
  for (const ex of workout) {
    // Only once your feeling for this exercise is calibrated: in the first trainings Forge already asks after every
    // set.
    if (!ex.known || (ex.trainings ?? 0) < MIN_TRAININGS) continue;
    const exercise = exerciseById(ex.exerciseId);
    if (!exercise || !isCompound(exercise) || exercise.resistance === 'bodyweight' || exercise.resistance === 'assisted_bodyweight' || exercise.measure === 'hold') continue;
    const work = ex.rows.filter((r) => r.kind === 'work');
    if (work.length === 0 || work.some((r) => r.done)) continue;
    return ex.slot;
  }
  return undefined;
}

/**
 * Gives the last work set, the one "Akkoord" added, the reserve of the calibration set. Weight and reps follow the
 * set before it.
 */
export function withCalibrationTarget(ex: WorkoutExercise): WorkoutExercise {
  const at = ex.rows.map((r) => r.kind).lastIndexOf('work');
  if (at < 0) return ex;
  return { ...ex, rows: ex.rows.map((r, i) => (i === at ? { ...r, target: { ...r.target, rir: CALIBRATION_RIR, failure: false, open: false } } : r)) };
}

// The set of "Automatisch erbij" has a fixed row id. It is an added set, so you can remove it like any other, and a
// draft can recognise it without a new stored field.
const AUTO_ROW = 'aijk';
export function isCalibrationRow(row: Pick<WorkoutRow, 'id'>): boolean {
  return row.id.endsWith(`:${AUTO_ROW}`);
}

/** Returns the exercise and row it was added to; undefined when no exercise fits. */
export function withAutoCalibration(workout: WorkoutExercise[]): { workout: WorkoutExercise[]; slot: string; rowId: string } | undefined {
  const slot = calibrationSlot(workout);
  if (!slot) return undefined;
  const rowId = `${slot}:${AUTO_ROW}`;
  const next = workout.map((ex) => {
    if (ex.slot !== slot) return ex;
    const added = addRow(ex, 'work');
    const rows = added.rows.map((r, n) => (n === added.rows.length - 1 ? { ...r, id: rowId } : r));
    return withCalibrationTarget({ ...added, rows });
  });
  return { workout: next, slot, rowId };
}

/**
 * With "Uit" never, also not in a draft that still had it. With "Automatisch erbij" whenever nothing blocks it. With
 * "Vragen" only after your "Akkoord", so that switching "Lichter" on and off again does not lose the set you
 * accepted.
 */
export function calibrationWanted(mode: CalibrationMode, blocked: boolean, hasRow: boolean): boolean {
  if (mode === 'uit' || blocked) return false;
  return mode === 'automatisch' ? true : hasRow;
}

/** The four weeks only start again when the training is finished with this set ticked. */
export function calibrationDone(workout: WorkoutExercise[]): boolean {
  return workout.some((ex) => ex.rows.some((r) => r.done && r.kind === 'work' && isCalibrationRow(r)));
}

/** Shown in the course of the training: who added the set. */
export const CALIBRATION_AUTO_FACT = 'Forge zette deze ijkset erbij (IJkset: Automatisch erbij).';

/** Shown there after "Akkoord" on the card. */
export const CALIBRATION_ACCEPT_FACT = 'Je nam de ijkset aan (Akkoord op de kaart).';

export const CALIBRATION_AUTO_LINE = 'IJkset, eens per vier weken: de laatste set zo ver als netjes gaat, met nog één over. Wil je hem niet, haal hem weg.';

/** Reads the rows of a stored draft, so it checks their shape. */
export function hasCalibrationRow(workout: readonly Pick<WorkoutExercise, 'rows'>[] | undefined): boolean {
  return (workout ?? []).some((ex) => Array.isArray(ex.rows) && ex.rows.some((r) => typeof r?.id === 'string' && isCalibrationRow(r)));
}

/** You removed the set yourself in this training, so it does not come back. */
export function calibrationRemoved(log: readonly ForgeEvent[]): boolean {
  return log.some((e) => e.kind === 'weggehaald' && typeof e.rowId === 'string' && isCalibrationRow({ id: e.rowId }));
}

/**
 * Puts the set in a rebuilt training or leaves it out, and keeps the course of the training equal to that. A ticked
 * calibration set always stays, one you removed never comes back, and a line "toegevoegd" goes when its set is gone.
 */
export function syncAutoCalibration(workout: WorkoutExercise[], log: ForgeEvent[], want: boolean, at: number, newId: () => string, fact: string = CALIBRATION_AUTO_FACT): { workout: WorkoutExercise[]; log: ForgeEvent[] } {
  let next = workout;
  if (!want || calibrationRemoved(log)) {
    next = workout.map((ex) => (ex.rows.some((r) => isCalibrationRow(r) && !r.done) ? { ...ex, rows: ex.rows.filter((r) => !(isCalibrationRow(r) && !r.done)) } : ex));
  } else if (!hasCalibrationRow(workout)) {
    next = withAutoCalibration(workout)?.workout ?? workout;
  }
  const rowIds = new Set(next.flatMap((ex) => ex.rows.filter(isCalibrationRow).map((r) => r.id)));
  const added = (e: ForgeEvent) => e.kind === 'toegevoegd' && typeof e.rowId === 'string' && isCalibrationRow({ id: e.rowId });
  let nextLog = log.filter((e) => !added(e) || rowIds.has(e.rowId!));
  for (const ex of next) {
    const row = ex.rows.find(isCalibrationRow);
    if (row && !nextLog.some((e) => added(e) && e.rowId === row.id)) {
      nextLog = [...nextLog, { ...setCountEvent('toegevoegd', ex, row, rowLabel(ex, row.id), at, newId()), fact }];
    }
  }
  return { workout: next, log: nextLog };
}

/**
 * Used on opening, on switching "Lichter" and on a reopened draft. `accepted` is your "Akkoord" on the card, a fact
 * of this training. The rows alone do not tell it: "Lichter" takes the set out, and switching it off must put the set
 * back.
 */
export function syncCalibrationFor(workout: WorkoutExercise[], log: ForgeEvent[], i: { mode: CalibrationMode; blocked: boolean; accepted: boolean; readOnly?: boolean }, at: number, newId: () => string): { workout: WorkoutExercise[]; log: ForgeEvent[] } {
  const want = !i.readOnly && calibrationWanted(i.mode, i.blocked, i.accepted || hasCalibrationRow(workout));
  return syncAutoCalibration(workout, log, want, at, newId, i.mode === 'vragen' ? CALIBRATION_ACCEPT_FACT : CALIBRATION_AUTO_FACT);
}
