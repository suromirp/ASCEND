// A calibration pair for elevation gain: the watch against the elevation map along the track, counted the same way.
// Append-only and derived, tied to the totals it was made for. The track is never stored, and the gain of a run stays
// that of the watch: this pair is never shown as a number.
import type { HeightSource, LineHeightKind } from './route';

export interface HeightCheck {
  version: 1;
  source: HeightSource;
  kind: LineHeightKind;
  /** Checked with PDOK (the Netherlands only) at the top and the foot of the line. */
  checked?: 'pdok';
  /** The totals of the log the pair was made for. */
  wholeKm: number;
  wholeMinutes: number;
  builtAt: string;
  /** Metres: the gain of the log, and the gain on the map along the track. */
  watchGainM: number;
  modelGainM: number;
  /** Map elevation at every point of `runDetail.line`, so as long as `line.distM`. Absent when the run had no line. */
  line?: (number | null)[];
}
