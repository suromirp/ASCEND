// The recording as the watch made it. intervals.icu names no heart rate sensor, but the file does. It is read and dropped.

import type { ExternalActivity } from '../../engine/integrations/activityImport/externalActivity';
import type { HeartSensor } from '../../models/activityDetail';
import { readHeartSensor } from '../activityFile/fileAdapter';
import { INTERVALS_BASE_URL, type IntervalsConnection, intervalsActivityId } from './connection';
import { type FetchOptions, getFile } from './request';

// A day with a point every second is about 5 MB; a run is a tenth of that.
const MAX_BYTES = 8_000_000;

/** Undefined when the file does not say, and for an activity that is not of intervals.icu. Throws when the request fails. */
export async function fetchOriginalHeartSensor(connection: IntervalsConnection, activity: Pick<ExternalActivity, 'externalId'>, options: FetchOptions = {}): Promise<HeartSensor | undefined> {
  const id = intervalsActivityId(activity.externalId);
  if (!id) return undefined;
  return readHeartSensor(await getFile(connection, () => `${INTERVALS_BASE_URL}/api/v1/activity/${encodeURIComponent(id)}/file`, options, MAX_BYTES));
}
