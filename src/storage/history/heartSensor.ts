// Asks a source where the heart rate of a run was measured.

import type { HeartSensor } from '../../models/activityDetail';
import type { ExternalActivity } from '../../engine/integrations/activityImport/externalActivity';
import type { DataSourceAdapter } from '../../integrations/types';
import { withTimeout } from '../../utils/withTimeout';

// Counted from the start of the whole fetch: the kilometres wait for it, and the screen that waits for those gives up after
// INSIGHT_LIMIT_MS.
export const SENSOR_BY_MS = 5000;

/** `since` is when the fetch began. Without an answer the heartbeats and the balance decide, as for a source that cannot say it. Never throws. */
export async function sensorInTime(adapter: Pick<DataSourceAdapter, 'fetchHeartSensor'>, activity: ExternalActivity, since: number): Promise<HeartSensor | undefined> {
  const left = since + SENSOR_BY_MS - Date.now();
  if (!adapter.fetchHeartSensor || left <= 0) return undefined;
  const stop = new AbortController();
  try {
    return await withTimeout(adapter.fetchHeartSensor(activity, stop.signal), left);
  } catch {
    return undefined;
  } finally {
    stop.abort();
  }
}
