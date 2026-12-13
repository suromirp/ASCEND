// ASCEND — Integration adapter interface
//
// V1 ships no live integrations. This interface exists so that
// /integrations/garmin.ts and /integrations/healthConnect.ts can be dropped
// in later without touching a single screen or engine function — everything
// downstream (readiness.ts, History, the Ascend dashboard) consumes these
// shapes, never a vendor's API response directly.

import type { RecoveryMetric, BodyMetric, NutritionMetric } from '../models/metrics';
import type { SessionLog } from '../models/training';
import type { ExternalActivity } from '../engine/activityImport';
import type { StreamSet } from '../models/activityDetail';
import type { StoredLap } from '../models/activityStreams';
import type { PublicHoliday } from '../models/publicHoliday';
import type { SourceHeartAnchors } from '../models/sourceAnchors';

export interface DateRange {
  from: string; // ISO date
  to: string; // ISO date
}

// What the source gave minus what became an ExternalActivity, per reason. gave = activities.length + the sum.
export interface SourceDropped {
  // Items the source sent as an empty stub: no start time (e.g. an activity that came from another service).
  noStart: number;
  // Items without id or duration, or marked deleted.
  unusable: number;
  // The same id twice.
  duplicate: number;
  // How many items the source gave in total.
  gave: number;
}

export interface DataSourceAdapter {
  id: string;
  label: string;
  isConnected: () => boolean;
  fetchRecoveryMetrics?: (range: DateRange) => Promise<RecoveryMetric[]>;
  fetchBodyMetrics?: (range: DateRange) => Promise<BodyMetric[]>;
  fetchNutritionMetrics?: (range: DateRange) => Promise<NutritionMetric[]>;
  // Activities a wearable recorded outside the app (e.g. a run started
  // directly on a Garmin watch) surface as SessionLogs with source set to
  // the adapter id, exactly like a manually logged session would.
  fetchActivities?: (range: DateRange) => Promise<SessionLog[]>;
  // The same activities as the general ExternalActivity shape, not yet a log:
  // engine/activityImport.ts turns one into a draft log and proposes the
  // planned session it belongs to, and the user decides on the Today card.
  // This is the route intervals.icu uses (integrations/intervalsIcu.ts).
  fetchExternalActivities?: (range: DateRange) => Promise<ExternalActivity[]>;
  // The same call, with a count of what the source gave but never became an ExternalActivity (so a
  // preview can say why the numbers differ). Optional: an adapter without it just has no count.
  fetchExternalActivitiesCounted?: (range: DateRange) => Promise<{ activities: ExternalActivity[]; dropped: SourceDropped }>;
  // The series of one activity (heart rate, speed, altitude, the running
  // dynamics...) in ASCEND's units, one request. engine/activityDetail.ts turns
  // them into the compact profile that is kept; the series themselves are not.
  fetchActivityStreams?: (activity: Pick<ExternalActivity, 'externalId' | 'kind' | 'streamsAvailable'>) => Promise<StreamSet | undefined>;
  // The laps or intervals of one activity, with their boundaries in seconds since the start
  // (`timeSec` of the series lets an adapter turn indexes into seconds).
  fetchActivityLaps?: (activity: Pick<ExternalActivity, 'externalId'>, timeSec?: readonly number[]) => Promise<StoredLap[]>;
  // De officiële feestdagen van één jaar in één land (ISO 3166-1 alpha-2), alleen die landelijk gelden
  // (integrations/publicHolidays.ts). De vorm draagt de bron in `source`.
  fetchPublicHolidays?: (year: number, country: string) => Promise<PublicHoliday[]>;
  // De drempelhartslag en de maximale hartslag voor hardlopen zoals de bron ze nu heeft (I-424 stap 2). De vorm
  // draagt de bron in `source`; undefined als de bron niet gekoppeld is. Gooit als lezen niet lukt.
  fetchHeartAnchors?: () => Promise<SourceHeartAnchors | undefined>;
}
