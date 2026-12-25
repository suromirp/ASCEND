// What a run says per kilometre and per lap, kept on the log and small enough to open without the series. Derived and
// added once, tied to the totals it was read for: a correction at the source makes it stale and it is read again. It
// never touches the measured numbers.

/** One kilometre, or the shorter piece at the end (`partial`). */
export interface RunKm {
  /** Counts from 1. */
  index: number;
  /** Metres from the first distance reading of the run. */
  startM: number;
  endM: number;
  distanceM: number;
  /** Moving seconds: a pause of more than 20 seconds does not count. */
  sec: number;
  /** Seconds of pauses longer than 20 seconds. */
  pauseSec?: number;
  /** Seconds per kilometre over the moving seconds. */
  paceSecKm: number;
  /** Pace corrected for the slope, only with 10 metres of climb or descent in the kilometre. */
  gapSecKm?: number;
  hrAvg?: number;
  hrMax?: number;
  cadence?: number;
  stepLengthM?: number;
  oscillationMm?: number;
  verticalRatioPct?: number;
  stanceTimeMs?: number;
  stanceBalanceLeftPct?: number;
  powerW?: number;
  respirationRpm?: number;
  /** Absent when the run has no altitude. */
  gainM?: number;
  lossM?: number;
  /** Headwind at chest height in km/h; negative is a tailwind. Only with weather. */
  headwindKmh?: number;
  /** Shorter than a kilometre. */
  partial?: boolean;
}

/** A lap of the watch or an interval of the source, worked out again from the series. */
export interface RunLap {
  index: number;
  startSec: number;
  endSec: number;
  startM: number;
  endM: number;
  distanceM: number;
  sec: number;
  kind?: 'work' | 'recovery';
  label?: string;
  paceSecKm?: number;
  gapSecKm?: number;
  hrAvg?: number;
  hrMax?: number;
  /** Beats the heart rate fell in the first minute after the lap. */
  hrDropFirstMinute?: number;
  cadence?: number;
  stepLengthM?: number;
  powerW?: number;
  /** Absent when the run has no altitude. */
  gainM?: number;
  lossM?: number;
}

/**
 * The reduced line for the charts, about 150 points over the distance. Every array has `n` entries, null where there
 * was no reading.
 */
export interface RunLine {
  n: number;
  distM: number[];
  /** Seconds since the start of the run. */
  timeSec: number[];
  paceSecKm: (number | null)[];
  hr: (number | null)[];
  altitudeM: (number | null)[];
  cadence?: (number | null)[];
  stepLengthM?: (number | null)[];
  stanceTimeMs?: (number | null)[];
  oscillationMm?: (number | null)[];
  powerW?: (number | null)[];
}

export interface RunDetail {
  version: 1;
  /**
   * Which counter measured the climb per km; 2 is the hysteresis of engine/route/elevation.ts. Absent on an older
   * log, which was counted with a dead band and comes out lower. Read it through `counterMark`: a higher number comes
   * from a newer app.
   */
  counter?: number;
  /** The totals of the log it was read for. */
  wholeKm: number;
  wholeMinutes: number;
  builtAt: string;
  /** Metres according to the series. */
  totalM: number;
  movingSec: number;
  /** Seconds in pauses longer than 20 seconds. */
  pauseSec: number;
  kms: RunKm[];
  laps?: RunLap[];
  line: RunLine;
  /**
   * The best 5 km, in metres from the start. `kms` are its own five kilometres: it rarely starts on a kilometre mark
   * of the run.
   */
  bestFive?: { startM: number; endM: number; startSec: number; sec: number; kms: RunKm[] };
  /** The wind per kilometre was worked out, because the weather was there. */
  windKnown?: boolean;
}
