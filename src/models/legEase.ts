// What you chose on a day with tired legs. A list next to the logs: it never changes the training or the log.
// Optional in a backup, so the schema number does not move.

export const MAX_LEG_EASE_DAYS = 60;

export type LegEaseChoice = 'lichter' | 'liever-niet';
export type LegEaseReason = 'spierpijn' | 'flink' | 'harde-loop' | 'index';

export interface LegEaseDay {
  /** The day of the training. */
  date: string;
  plannedSessionId: string;
  choice: LegEaseChoice;
  reasons: LegEaseReason[];
  /** The leg index when you chose. */
  index: number;
  /** ISO time of the choice. */
  at: string;
}
