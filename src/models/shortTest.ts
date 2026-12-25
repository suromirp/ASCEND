// Your answer to "Elke week een korte test", next to the logs so they never change. Optional in a backup, so the
// schema number does not move.

export interface ShortTestSeries {
  answer: 'accepted' | 'declined';
  /** ISO date of the answer; with 'accepted' the first day of the series. */
  date: string;
  /** The fixed test pace in seconds per km, only with 'accepted'. */
  paceSecKm?: number;
}
