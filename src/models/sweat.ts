// Your own sweat loss at one training, in a list next to the logs because a log is never rewritten. One measurement
// per log; a weighed one ('weighed') always goes before an estimate of the watch ('watch').

export type SweatActivity = 'run' | 'walk';

export interface SweatEntry {
  id: string;
  /** The training the measurement belongs to, and its date. */
  logId: string;
  date: string;
  activity: SweatActivity;
  /** The duration of the training when you filled this in, in minutes. */
  durationMinutes: number;
  /** Your weight before and after in kg, after urinating and in the same clothes both times. */
  weightBeforeKg?: number;
  weightAfterKg?: number;
  /**
   * What you drank and urinated on the way, in millilitres. Urine is taken off the loss: that weight did not go
   * through sweat.
   */
  drankMl?: number;
  peeMl?: number;
  /** The estimate of the watch in millilitres, copied by hand: intervals.icu has no field for it. */
  watchMl?: number;
  /** Degrees Celsius during the training, from the weather of the log or filled in by you. */
  tempC?: number;
  updatedAt: string;
}

/**
 * Your weight before a training, one per day, kept until the log of that day exists. Once that training has a
 * SweatEntry this weight is taken over and no longer counts.
 */
export interface SweatPre {
  date: string;
  weightKg: number;
  updatedAt: string;
}
