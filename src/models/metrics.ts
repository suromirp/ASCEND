// Domain data is never tied to a service: every measurement has a `source`, no field has the name of a vendor.

import type { MetricSource } from './sessionMeasures';

export interface RecoveryMetric {
  id: string;
  /** ISO date. */
  date: string;
  restingHeartRate?: number;
  hrv?: number;
  sleepScore?: number;
  /** The length of the night in minutes, as the source counted it. */
  sleepMinutes?: number;
  bodyBattery?: number;
  stress?: number;
  source: MetricSource;
}

export interface BodyMetric {
  id: string;
  date: string;
  weightKg?: number;
  bodyFatPct?: number;
  source: MetricSource;
}

export interface NutritionMetric {
  id: string;
  date: string;
  calories?: number;
  proteinG?: number;
  carbsG?: number;
  fatG?: number;
  source: MetricSource;
}

/**
 * A weighing. `kg` is the number the app uses: the trend weight when the source has one, else the scale. `basis` says
 * which, `scaleKg` keeps the scale of that day beside a trend. Older entries lack these.
 */
export interface WeightEntry {
  /** ISO date. */
  date: string;
  kg: number;
  source: MetricSource;
  basis?: 'trend' | 'scale';
  scaleKg?: number;
  /** Fat percentage of that weighing, 3 to 60. */
  fatPct?: number;
}

/**
 * The 1RM of an exercise as another source reports it. The app's own estimate is calculated from the logs and never
 * stored, so neither overwrites the other. `exerciseName` is the name the source writes: it is matched on reading, so
 * a change in the exercise list leaves no stale key.
 */
export interface OneRmReading {
  /** ISO date. */
  date: string;
  kg: number;
}

export interface ExternalOneRm {
  exerciseName: string;
  source: MetricSource;
  /** Oldest first, one per day. */
  points: OneRmReading[];
}
