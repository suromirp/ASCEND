// One activity out of a file that the user picked. The file is read on this device and not kept.

import type { DataSourceAdapter } from '../types';
import type { HeartSensor } from '../../models/activityDetail';
import { activityFileText } from '../../text/activityFile';
import { activityDate } from '../../engine/integrations/activityImport/externalActivity';
import { ActivityFileError, FILE_ADAPTER_ID, readFitActivity, readFitHeartSensor, type ActivityFile } from './fitActivity';
import { FitFormatError, isFit } from './fitDecode';

/** A day of walking with a point every second is about 5 MB. */
export const MAX_FILE_BYTES = 40_000_000;

const startsWith = (bytes: Uint8Array, ...head: number[]) => head.every((b, i) => bytes[i] === b);

// Some makers hand out the file inside a zip, others packed with gzip.
async function unpacked(bytes: Uint8Array): Promise<Uint8Array> {
  const zip = startsWith(bytes, 0x50, 0x4b, 0x03, 0x04);
  const gzip = startsWith(bytes, 0x1f, 0x8b);
  if (!zip && !gzip) return bytes;
  const { gunzipSync, unzipSync } = await import('fflate');
  try {
    if (gzip) {
      // The last four bytes hold the size after unpacking.
      if (new DataView(bytes.buffer, bytes.byteOffset).getUint32(bytes.length - 4, true) > MAX_FILE_BYTES) throw new ActivityFileError('too-large');
      return gunzipSync(bytes);
    }
    let large = false;
    const files = Object.values(unzipSync(bytes, {
      filter: (f) => {
        if (!/\.fit$/i.test(f.name)) return false;
        if (f.originalSize > MAX_FILE_BYTES) large = true;
        return f.originalSize <= MAX_FILE_BYTES;
      },
    }));
    if (files.length === 0) throw new ActivityFileError(large ? 'too-large' : 'other');
    if (files.length > 1) throw new ActivityFileError('many-files');
    return files[0];
  } catch (err) {
    throw err instanceof ActivityFileError ? err : new ActivityFileError('damaged');
  }
}

/** Throws an ActivityFileError and nothing else. */
export async function readActivityFile(bytes: Uint8Array): Promise<ActivityFile> {
  if (bytes.length > MAX_FILE_BYTES) throw new ActivityFileError('too-large');
  const data = await unpacked(bytes);
  if (!isFit(data)) throw new ActivityFileError('other');
  try {
    return readFitActivity(data);
  } catch (err) {
    if (err instanceof ActivityFileError) throw err;
    throw new ActivityFileError(err instanceof FitFormatError ? err.kind : 'damaged');
  }
}

/** Undefined for another kind of file (.gpx, .tcx) and for a damaged one: the run then counts without this proof. */
export async function readHeartSensor(bytes: Uint8Array): Promise<HeartSensor | undefined> {
  try {
    return readFitHeartSensor(await unpacked(bytes));
  } catch {
    return undefined;
  }
}

/** The series and laps are in memory already, so nothing is asked of a network. */
export function createActivityFileAdapter(file: ActivityFile): DataSourceAdapter {
  const own = (externalId: string) => externalId === file.activity.externalId;
  return {
    id: FILE_ADAPTER_ID,
    label: activityFileText.source,
    isConnected: () => true,
    fetchExternalActivities: async (range) => {
      const day = activityDate(file.activity);
      return day >= range.from && day <= range.to ? [file.activity] : [];
    },
    fetchActivityStreams: async (activity) => (own(activity.externalId) ? file.streams : undefined),
    fetchActivityLaps: async (activity) => (own(activity.externalId) ? file.laps : []),
  };
}
