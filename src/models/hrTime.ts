// The time per heart rate of a training, stored on the log. It holds no zones: those are applied on reading, so a new
// threshold needs no recalculation. Append-only and derived, tied to the totals it was read for.

export interface HrTime {
  version: 1;
  /** The totals of the log it was read for. */
  wholeKm: number;
  wholeMinutes: number;
  builtAt: string;
  /** [bpm, seconds], rising by bpm, whole beats, each bpm once. */
  bins: [number, number][];
  /** The longest time in seconds one reading could count (a setting). Absent means 10. */
  maxStepSec?: number;
}
