// What a run went over: only how much of it was paved and unpaved, never a place. Derived from the track while that is
// in memory, tied to the totals it was made for. The track is never stored.

export interface RunGround {
  version: 1;
  /** The totals of the log it was made for. */
  wholeKm: number;
  wholeMinutes: number;
  builtAt: string;
  /** Shares of the whole run, 0 to 1. What is left over is unknown, such as the stretch around start and finish. */
  paved: number;
  unpaved: number;
}

export const GROUND_ANSWERS = ['road', 'mixed', 'trail'] as const;
/** Your own answer to "Waar liep je?". It goes before the map. */
export type GroundAnswer = (typeof GROUND_ANSWERS)[number];

/** How a run counts for pace at zone 2: only 'road' is compared with each other. */
export type GroundKind = 'road' | 'hills' | 'unknown';
