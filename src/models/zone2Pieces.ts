// The stable, flat pieces of a run that "tempo bij zone 2" reads. They hold no zones: those are applied on reading,
// so a new threshold needs no recalculation. Append-only and derived, tied to the totals they were read for.

export interface Zone2Piece {
  /** 'stream' is the series per second, 'km' a rough reading from the kilometres. */
  from: 'stream' | 'km';
  /** Seconds since the start of the run, pauses included. */
  startSec: number;
  endSec: number;
  /** Moving seconds and metres in the piece. */
  sec: number;
  distanceM: number;
  /** Median of the smoothed heart rate; from kilometres the average per km, weighted by distance. */
  hr: number;
  /** Seconds per km, corrected to flat unless `flat` is true: then it is the real pace. */
  paceSecKm: number;
  flat: boolean;
  /** Average slope from start to end in percent; positive is uphill. */
  gradePct: number;
}

export interface Zone2Pieces {
  version: 1;
  /** The totals of the log the pieces were read for. */
  wholeKm: number;
  wholeMinutes: number;
  builtAt: string;
  /** Empty means: read, no piece found. The series is then not read again. */
  pieces: Zone2Piece[];
}
