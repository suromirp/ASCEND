// What is known about one activity beyond its totals. No name of a vendor or service appears here: an adapter in
// `integrations/` translates its provider into these shapes.

import type { MetricSource } from './sessionMeasures';

/**
 * Running dynamics, averaged over an activity or a slice of it. A field is absent when the source did not measure it.
 */
export interface RunDynamics {
  stanceTimeMs?: number;
  /** Ground contact time as a share of a full stride, which is two steps. */
  stanceTimePercent?: number;
  /** Share of the contact time on the left foot; 50 is even. */
  stanceBalanceLeftPct?: number;
  verticalOscillationMm?: number;
  verticalRatioPct?: number;
  stepLengthM?: number;
  /** Rate of climb or descent as the device reports it. */
  verticalSpeedMs?: number;
  /** The two figures a running pod adds, only shown: no calculation reads them. */
  legSpringStiffness?: number;
  impactLoadingRate?: number;
}

/** The kinds of series an activity can have, in the app's own words. */
export type StreamKind =
  | 'time'
  | 'distance'
  | 'heartRate'
  | 'speed'
  | 'altitude'
  | 'cadence'
  | 'position'
  | 'power'
  | 'stanceTime'
  | 'stanceBalance'
  | 'verticalOscillation'
  | 'verticalRatio'
  | 'stepLength'
  | 'respiration'
  | 'temperature'
  | 'verticalSpeed'
  // The time between two heartbeats (RR), only from a chest strap. Not aligned to the clock.
  | 'rr';

/** Where the heart rate was measured, as the list of sensors of the recording says it. */
export type HeartSensor = 'strap' | 'wrist';

/**
 * What an adapter hands to engine/history/activityDetail.ts. Every series has the length of `timeSec` and holds null
 * where the source had a gap.
 */
export interface StreamSet {
  /** Seconds since the start, pauses included. */
  timeSec: number[];
  distanceM?: (number | null)[];
  heartRate?: (number | null)[];
  speedMs?: (number | null)[];
  altitudeM?: (number | null)[];
  /** Steps per minute. */
  cadence?: (number | null)[];
  stanceTimeMs?: (number | null)[];
  stanceBalanceLeftPct?: (number | null)[];
  verticalOscillationMm?: (number | null)[];
  verticalRatioPct?: (number | null)[];
  stepLengthM?: (number | null)[];
  /** Running power in watts. */
  powerW?: (number | null)[];
  /** Breaths per minute. */
  respirationRpm?: (number | null)[];
  /** Degrees Celsius at the sensor of the watch. Not the weather. */
  temperatureC?: (number | null)[];
  verticalSpeedMs?: (number | null)[];
  /**
   * Milliseconds between heartbeats as the strap sent them, one per beat, so not aligned to `timeSec`. Kept, but
   * nothing is computed from it.
   */
  rrMs?: number[];
  /** Absent when the source has no list of sensors, or the list does not decide. */
  heartSensor?: HeartSensor;
  start?: { lat: number; lon: number };
  /** The track, needed for the heading per kilometre while a run is processed. Never store it, log it or pack it. */
  position?: { lat: (number | null)[]; lon: (number | null)[] };
}

/** One piece of the activity, in order. All pieces of an activity hold the same amount of moving time. */
export interface DetailSlice {
  /** Moving seconds in this piece. */
  sec: number;
  distanceM: number;
  gainM: number;
  lossM: number;
  heartRate?: number;
  /** Steps per minute. */
  cadence?: number;
  dynamics?: RunDynamics;
}

export interface TerrainStretch {
  kind: 'climb' | 'descent';
  /** Moving seconds from the start of the activity to the start of the stretch. */
  startSec: number;
  sec: number;
  distanceM: number;
  /** Metres gained or lost, always positive. */
  metres: number;
  /** Average gradient in percent, always positive. */
  gradientPct: number;
  heartRate?: number;
  cadence?: number;
  /** The same stretch in thirds: the last against the first says how the legs held (engine/running/runMetrics.ts). */
  thirds?: { metresPerHour: number; heartRate?: number; cadence?: number }[];
}

export interface DetailConditions {
  tempC?: number;
  feelsC?: number;
  windKmh?: number;
  gustKmh?: number;
  humidityPct?: number;
  rainMm?: number;
  /** 'lookup' is found by place and hour, 'manual' is typed in, 'import' came along with the activity. */
  source: 'lookup' | 'manual' | 'import';
}

export interface ActivityDetail {
  version: 1;
  /**
   * Which counter measured the climb; 2 is the hysteresis of engine/route/elevation.ts. Absent on an older log, which
   * was counted with a dead band and comes out lower. Read it through `counterMark`: a higher number comes from a
   * newer app.
   */
  counter?: number;
  source: MetricSource;
  sliceCount: number;
  slices: DetailSlice[];
  stretches: TerrainStretch[];
  conditions?: DetailConditions;
  /** Moving seconds of the whole profile, the sum of the slices. */
  movingSec: number;
  quality: {
    /** Share of the moving time that has a heart rate, 0 to 100. */
    heartRateCoveragePct: number;
    /** Own climb against the climb the source reports; 100 is the same. */
    gainAgreementPct?: number;
    /** Measured with a chest strap, by the best proof there was (engine/history/activityDetail.ts#strapSeen). */
    chestStrapSeen?: boolean;
    /** The list of sensors decided it. Absent: the heartbeats or the balance did, or nothing. */
    heartSensor?: HeartSensor;
  };
}
