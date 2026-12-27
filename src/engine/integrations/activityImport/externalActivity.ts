// An activity from outside. No field name of a vendor occurs here.

import type { SubjectiveFeel } from '../../../models/training';
import type { MetricSource } from '../../../models/sessionMeasures';
import type { CountedSportId } from '../../../data/sports';
import type { RunDynamics, StreamKind } from '../../../models/activityDetail';

export type ExternalActivityKind = 'run' | 'hike' | 'ride' | 'strength' | 'other';

/**
 * Distances and heights in metres, times in seconds. An optional number is absent when the source did not measure it.
 */
export interface ExternalActivity {
  /** Unique per provider, for example "intervals.icu:i123". Becomes SessionLog.externalId. */
  externalId: string;
  /** What measured it (the watch), not which service passed it on. */
  source: MetricSource;
  /** Local start, "2026-10-18T08:12:03", without a time zone: the day on the watch. */
  start: string;
  kind: ExternalActivityKind;
  name?: string;
  durationSec: number;
  /**
   * From start to end with the pauses, when the source gives it separately: durationSec of intervals.icu is the moving
   * time. Used only to recognise one training from two sources (engine/integrations/sourcePrecedence.ts); a log does
   * not keep it.
   */
  elapsedSec?: number;
  distanceM?: number;
  elevationGainM?: number;
  elevationLossM?: number;
  avgHeartRate?: number;
  maxHeartRate?: number;
  /** Steps or pedal turns per minute. */
  avgCadence?: number;
  /** 1 to 10, when it was filled in on the watch. */
  rpe?: number;
  feel?: SubjectiveFeel;
  /** The source called this run a trail run. */
  trail?: true;
  /** On a treadmill or trainer any climbing is an estimate, not altitude. */
  treadmill: boolean;
  /** Comes with the activity itself, without an extra request. */
  dynamics?: RunDynamics;
  /** Only these series are ever asked for. */
  streamsAvailable?: StreamKind[];
  /**
   * Names, never values, of series that ASCEND does not know, so that it stays visible what else there is. At most 30.
   */
  otherStreams?: string[];
  /**
   * A sport that ASCEND does not plan but that can count. The adapter fills it from its own type names; kind stays
   * 'other'.
   */
  countedSport?: CountedSportId;
  /**
   * The type at the source of a sport ASCEND does not know, so that you can say how it counts. Only with kind 'other'
   * and without countedSport.
   */
  otherType?: string;
}

export function activityDate(activity: Pick<ExternalActivity, 'start'>): string {
  return activity.start.slice(0, 10);
}

/**
 * A yoga class has no place in the training types and is never offered. A counted sport passes here, but gives a
 * proposal only once you chose that it counts, because only then its derived template exists.
 */
export function isImportable(activity: ExternalActivity): boolean {
  return (activity.kind !== 'other' || !!activity.countedSport || !!activity.otherType) && activity.durationSec > 0;
}
