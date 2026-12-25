// A cleared strength milestone. Append-only: a row is never rewritten or removed, also when your weight, figure or
// the steps change. What held then is on the row, so its text stays the same. The planner never reads it.

import type { Figure } from '../engine/settings/figureSettings';

export interface StrengthMilestoneRow {
  /** Unique per milestone and figure: `lift:squat:2|man`, `volhouden:50`, `vooruitgang:back-squat`. */
  id: string;
  /** `lift:<lift>:<step 1-3>`, `volhouden:<count>`, `volhouden:blok` or `vooruitgang:<exercise>`. */
  milestoneId: string;
  /** ISO date of the training that cleared it. */
  clearedDate: string;
  /** The training that cleared it; the notice after "Klaar" only shows rows with that log. */
  sourceSessionLogId: string;
  /** The set that counted. A pull-up has only `reps`, a 'volhouden' row has neither. */
  weightKg?: number;
  reps?: number;
  /** The body weight used, at most 113, only for a step in kilos. */
  bodyKg?: number;
  /**
   * The column of the step, only for a lift milestone. An unknown value of a newer version stays but counts nowhere
   * (`isFigure`).
   */
  figure?: Figure | (string & {});
  /**
   * Only for 'vooruitgang': the exercise (an id from the list or `naam:<name>`), its name in the app and your
   * starting weight, the middle one of your first three trainings.
   */
  exerciseKey?: string;
  exerciseName?: string;
  startKg?: number;
  /**
   * ISO time at which the row was added; older rows lack it. It only orders a milestone and a choice on the same day.
   */
  recordedAt?: string;
  // Fields of a newer version stay when the row is written back.
  [extra: string]: unknown;
}

export const isFigure = (v: unknown): v is Figure => v === 'man' || v === 'vrouw';

/** The shape in storage and in a backup. */
export interface StrengthMilestoneStore {
  rows: StrengthMilestoneRow[];
}
