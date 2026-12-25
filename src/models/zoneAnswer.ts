// Your answer to the old question "Zones bijwerken na een test", from before the threshold adjusted itself, one per test, in a list next to the logs so the log never changes.
// Optional in a backup, so the schema number does not move.

export const MAX_ZONE_ANSWERS = 60;

export interface ZoneAnswer {
  /** The log of the test. */
  logId: string;
  answer: 'accepted' | 'declined';
  /** ISO date of the answer. */
  date: string;
  /** The threshold heart rate before (absent when it was not filled in) and the one of the proposal. */
  lthrFrom?: number;
  lthrTo: number;
}
