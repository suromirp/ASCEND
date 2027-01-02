// The full series of one activity, packed as binary numbers and kept on this device only. They have a store of their
// own (`activityStreams`), so loading the logs stays fast and a series can go without a log losing anything.

import type { HeartSensor } from './activityDetail';

/** The series that are kept. 'position' is left out on purpose: the track is never stored. */
export type StreamKindStored =
  | 'time'
  | 'distance'
  | 'heartRate'
  | 'speed'
  | 'altitude'
  | 'cadence'
  | 'power'
  | 'stanceTime'
  | 'stanceBalance'
  | 'verticalOscillation'
  | 'verticalRatio'
  | 'stepLength'
  | 'respiration'
  | 'temperature'
  | 'verticalSpeed';

export type PackType = 'u8' | 'u16' | 'i16' | 'u32' | 'f32';

/** The value is raw * scale. */
export interface StoredSeries {
  type: PackType;
  scale: number;
  /** The raw number that stands for "no reading"; NaN for a float. */
  missing: number;
  data: ArrayBuffer;
}

/**
 * A lap or interval of the source, with what the source computed for comparison. The app shows its own numbers from
 * the series.
 */
export interface StoredLap {
  /** Seconds since the start, as in the series. */
  startSec: number;
  endSec: number;
  kind?: 'work' | 'recovery';
  label?: string;
  groupId?: string;
  source?: StoredLapSource;
}

/** Only finite numbers; a field is absent when the source did not give it. */
export interface StoredLapSource {
  distanceM?: number;
  movingSec?: number;
  avgSpeedMs?: number;
  gapMs?: number;
  avgHeartRate?: number;
  maxHeartRate?: number;
  avgCadence?: number;
  avgWatts?: number;
  avgStepLengthM?: number;
  gainM?: number;
  decouplingPct?: number;
  avgRespiration?: number;
  avgTempC?: number;
  zone?: number;
  intensity?: number;
  /** The weather the source worked out; intervals.icu gives it to supporters only. */
  headwindPct?: number;
  tailwindPct?: number;
  avgWindMs?: number;
}

export interface ActivityStreams {
  /** The key of the store: the id of the log the series belong to. */
  logId: string;
  externalId: string;
  version: 1;
  fetchedAt: string;
  /** The totals of the log the series were read for: when the source corrects them, the series are stale. */
  wholeKm: number;
  wholeMinutes: number;
  sampleCount: number;
  series: Partial<Record<StreamKindStored, StoredSeries>>;
  /** Per kilometre, worked out while the track is still in memory. */
  headwindKmh?: (number | null)[];
  laps?: StoredLap[];
  /** The names, not the values, of series the source has and the app does not know. */
  unknownKinds?: string[];
  /**
   * Milliseconds between heartbeats, one per beat and not aligned to `time`, as unsigned 16-bit numbers. An older
   * backup has none.
   */
  rrMs?: ArrayBuffer;
  /** An older backup has none. */
  heartSensor?: HeartSensor;
}

/** The same, as it travels in a backup file: the binary data as base64. */
export interface SerializedSeries {
  type: PackType;
  scale: number;
  missing: number | null;
  data: string;
}

export interface SerializedActivityStreams extends Omit<ActivityStreams, 'series' | 'rrMs'> {
  series: Partial<Record<StreamKindStored, SerializedSeries>>;
  /** base64 of the 16-bit numbers. */
  rrMs?: string;
}

/** Which series the deflated bytes hold; the bytes follow the fixed order of the kinds. */
export interface DeflatedSeries {
  type: PackType;
  scale: number;
  /** Written as whole hundredths, because every sample comes back exactly from those. */
  form?: 'hundredths';
}

/** The series of one run in a backup from schema 8 on (engine/integrations/streamDeflate.ts). */
export interface DeflatedActivityStreams extends Omit<ActivityStreams, 'series' | 'rrMs'> {
  series: Partial<Record<StreamKindStored, DeflatedSeries>>;
  /** How many heartbeats follow after the series. */
  beats?: number;
  /** CRC-32 over the original bytes. */
  check: number;
  /** base64. */
  deflated: string;
}
