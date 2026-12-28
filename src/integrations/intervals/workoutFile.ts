// The file intervals.icu makes of a planned workout, to see which beats it turned the percentages into. What the watch
// itself holds cannot be read from here.

import { INTERVALS_BASE_URL, type IntervalsConnection } from './connection';
import { type FetchOptions, getFile } from './request';
import { decodeFit } from '../activityFile/fitDecode';
import type { Beats } from '../../engine/integrations/watchBeats';

// A workout of a hundred steps is a few kilobytes.
const MAX_BYTES = 500_000;

function workoutFileUrl(athleteId: string, eventId: number): string {
  return `${INTERVALS_BASE_URL}/api/v1/athlete/${encodeURIComponent(athleteId)}/events/${encodeURIComponent(String(eventId))}/download.fit`;
}

export function fetchWorkoutFile(connection: IntervalsConnection, eventId: number, options: FetchOptions = {}): Promise<Uint8Array> {
  return getFile(connection, (id) => workoutFileUrl(id, eventId), options, MAX_BYTES);
}

const WORKOUT_STEP = 27;
const TARGET_TYPE = 3;
const TARGET_LOW = 5;
const TARGET_HIGH = 6;
const HEART_RATE = 1;
// The format keeps 0 to 100 for a percentage of the maximum, so beats are stored 100 higher.
const BPM_OFFSET = 100;

/** Per step with a heart rate target the beats, or null when it holds a zone or a percentage. Throws on a bad file. */
export function heartTargetsOf(file: Uint8Array): (Beats | null)[] {
  return decodeFit(file, new Set([WORKOUT_STEP]))
    .filter((m) => m.fields.get(TARGET_TYPE) === HEART_RATE)
    .map((m) => {
      const low = m.fields.get(TARGET_LOW);
      const high = m.fields.get(TARGET_HIGH);
      return typeof low === 'number' && typeof high === 'number' && low > BPM_OFFSET && high > BPM_OFFSET ? [low - BPM_OFFSET, high - BPM_OFFSET] : null;
    });
}
