// The shape every external source fills. Engine and screens read these general shapes with a `source`, never the answer
// of a vendor, so that a source can be added without touching them.

import type { RecoveryMetric, BodyMetric, NutritionMetric } from '../models/metrics';
import type { SessionLog } from '../models/training';
import type { ExternalActivity } from '../engine/integrations/activityImport/externalActivity';
import type { WellnessSeen } from '../engine/integrations/linkCheck';
import type { HeartSensor, StreamSet } from '../models/activityDetail';
import type { StoredLap } from '../models/activityStreams';
import type { PublicHoliday } from '../models/publicHoliday';
import type { SourceHeartAnchors } from '../models/sourceAnchors';

export interface DateRange {
  /** ISO date. */
  from: string;
  /** ISO date. */
  to: string;
}

/** What the source gave minus what became an ExternalActivity, per reason: gave = activities.length + the sum. */
export interface SourceDropped {
  /** An empty stub without a start time, for example an activity that came from another service. */
  noStart: number;
  /** Without an id or a duration, or marked deleted. */
  unusable: number;
  /** The same id twice. */
  duplicate: number;
  gave: number;
}

export interface DataSourceAdapter {
  id: string;
  label: string;
  isConnected: () => boolean;
  fetchRecoveryMetrics?: (range: DateRange) => Promise<RecoveryMetric[]>;
  /** Per kind on how many days the source has a value, also for kinds that ASCEND does not use yet. */
  fetchWellnessSeen?: (range: DateRange) => Promise<WellnessSeen | undefined>;
  fetchBodyMetrics?: (range: DateRange) => Promise<BodyMetric[]>;
  fetchNutritionMetrics?: (range: DateRange) => Promise<NutritionMetric[]>;
  // Activities as finished SessionLogs, with `source` set to the adapter id.
  fetchActivities?: (range: DateRange) => Promise<SessionLog[]>;
  /**
   * Not a log yet: engine/integrations/activityImport/ turns one into a draft and proposes the planned session it
   * belongs to.
   */
  fetchExternalActivities?: (range: DateRange) => Promise<ExternalActivity[]>;
  /**
   * With a count of what never became an ExternalActivity, so that a preview can say why the numbers differ. An adapter
   * without it has no count.
   */
  fetchExternalActivitiesCounted?: (range: DateRange) => Promise<{ activities: ExternalActivity[]; dropped: SourceDropped }>;
  /** The series of one activity in ASCEND's units, in one request. Undefined when it has none. */
  fetchActivityStreams?: (activity: Pick<ExternalActivity, 'externalId' | 'kind' | 'streamsAvailable'>) => Promise<StreamSet | undefined>;
  /**
   * With their boundaries in seconds since the start; `timeSec` of the series lets an adapter turn indexes into
   * seconds.
   */
  fetchActivityLaps?: (activity: Pick<ExternalActivity, 'externalId'>, timeSec?: readonly number[]) => Promise<StoredLap[]>;
  /** Where the heart rate was measured, from the recording itself. Undefined when it does not say. */
  fetchHeartSensor?: (activity: Pick<ExternalActivity, 'externalId'>, signal?: AbortSignal) => Promise<HeartSensor | undefined>;
  /** Of one year in one country (ISO 3166-1 alpha-2), only the ones that hold nationwide. */
  fetchPublicHolidays?: (year: number, country: string) => Promise<PublicHoliday[]>;
  /** For running, as the source holds them now. Undefined when the source is not linked; throws when reading fails. */
  fetchHeartAnchors?: () => Promise<SourceHeartAnchors | undefined>;
}
