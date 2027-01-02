// Asks a source where the heart rate of a run was measured.

import type { HeartSensor } from '../../models/activityDetail';
import type { ExternalActivity } from '../../engine/integrations/activityImport/externalActivity';
import type { DataSourceAdapter } from '../../integrations/types';
import { withTimeout } from '../../utils/withTimeout';

// The recording is larger than the series, and the details wait for it.
const SENSOR_LIMIT_MS = 10_000;

/** Without an answer the heartbeats and the balance decide, as for a source that cannot say it. Never throws. */
export async function sensorInTime(adapter: Pick<DataSourceAdapter, 'fetchHeartSensor'>, activity: ExternalActivity): Promise<HeartSensor | undefined> {
  if (!adapter.fetchHeartSensor) return undefined;
  try {
    return await withTimeout(adapter.fetchHeartSensor(activity), SENSOR_LIMIT_MS);
  } catch {
    return undefined;
  }
}
