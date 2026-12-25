// The full series and the laps of one activity.

import type { ExternalActivity, ExternalActivityKind } from '../../engine/integrations/activityImport/externalActivity';
import type { StreamKind, StreamSet } from '../../models/activityDetail';
import type { StoredLap, StoredLapSource } from '../../models/activityStreams';
import { INTERVALS_BASE_URL, IntervalsError, MESSAGES, type IntervalsConnection, intervalsActivityId, intervalsUrl } from './connection';
import { type FetchOptions, getJson } from './request';

/** The provider's names of the series, used both to read the list and to ask for them. */
export const STREAM_NAMES: Record<StreamKind, string> = {
  time: 'time',
  distance: 'distance',
  heartRate: 'heartrate',
  speed: 'velocity_smooth',
  altitude: 'altitude',
  cadence: 'cadence',
  position: 'latlng',
  power: 'watts',
  stanceTime: 'stance_time',
  stanceBalance: 'stance_time_balance',
  verticalOscillation: 'vertical_oscillation',
  verticalRatio: 'vertical_ratio',
  stepLength: 'step_length',
  // `respiration` is the name in the provider's own scripts. The names of temperature and vertical speed are not in the
  // OpenAPI description; they are asked for only when the activity lists them in stream_types.
  respiration: 'respiration',
  temperature: 'temp',
  verticalSpeed: 'vertical_speed',
  // The RR intervals of a chest strap, observed under this name. Not aligned to the clock: one number per heartbeat.
  rr: 'hrv',
};

// Series ASCEND computes itself (gradient, standing still) or that are no measurement: not worth listing as "other".
const IGNORED_STREAM_NAMES = new Set(['grade_smooth', 'moving', 'fixed_altitude', 'fixed_watts', 'raw_watts']);

const KIND_OF_STREAM = new Map<string, StreamKind>((Object.entries(STREAM_NAMES) as [StreamKind, string][]).map(([kind, name]) => [name, kind]));

export function streamKindsOf(raw: unknown): StreamKind[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const kinds = new Set<StreamKind>();
  for (const name of raw) {
    const kind = typeof name === 'string' ? KIND_OF_STREAM.get(name) : undefined;
    if (kind) kinds.add(kind);
  }
  return [...kinds];
}

/** Names only, never values. */
export function otherStreamNames(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out = new Set<string>();
  for (const name of raw) {
    if (typeof name !== 'string' || name.length === 0 || name.length > 40 || KIND_OF_STREAM.has(name) || IGNORED_STREAM_NAMES.has(name)) continue;
    out.add(name);
    if (out.size >= 30) break;
  }
  return out.size > 0 ? [...out] : undefined;
}

// The forum gives millimetres, but metres are possible too. Nobody's step is below 30 cm or above 3 m, so the size says
// which it is.
export function stepLengthMetres(n: unknown): number | undefined {
  if (typeof n !== 'number' || !Number.isFinite(n)) return undefined;
  if (n >= 0.3 && n <= 3) return n;
  if (n >= 300 && n <= 3000) return n / 1000;
  return undefined;
}

/** Always with `types`: without it the provider sends every series it has. */
export function streamsUrl(activityId: string, kinds: StreamKind[]): string {
  const types = kinds.map((k) => STREAM_NAMES[k]).join(',');
  return `${INTERVALS_BASE_URL}/api/v1/activity/${encodeURIComponent(activityId)}/streams.json?types=${types}`;
}

/** Only what the activity lists in its own stream_types is ever requested. */
export const WANTED_STREAMS: StreamKind[] = [
  'time', 'distance', 'heartRate', 'speed', 'altitude', 'cadence', 'position', 'power',
  'stanceTime', 'stanceBalance', 'verticalOscillation', 'verticalRatio', 'stepLength',
  'respiration', 'temperature', 'verticalSpeed', 'rr',
];

export function streamsToRequest(available: StreamKind[] | undefined): StreamKind[] {
  if (!available) return [];
  const have = new Set(available);
  return WANTED_STREAMS.filter((k) => have.has(k));
}

const toSeries = (data: unknown, length: number, convert: (v: number) => number | null = (v) => v): (number | null)[] | undefined => {
  if (!Array.isArray(data) || data.length === 0) return undefined;
  const out: (number | null)[] = [];
  for (let i = 0; i < length; i++) {
    const v = data[i];
    out.push(typeof v === 'number' && Number.isFinite(v) ? convert(v) : null);
  }
  return out.some((v) => v !== null) ? out : undefined;
};

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

// In milliseconds, beat after beat. The shape at the source is not documented: a flat list or a list per reading, in
// milliseconds or seconds. Everything is flattened in order; a value that is no heartbeat (below 200 or above 3000 ms)
// is dropped.
const MAX_RR_BEATS = 100_000;
function rrOf(data: unknown): number[] | undefined {
  if (!Array.isArray(data)) return undefined;
  const out: number[] = [];
  const add = (v: unknown) => {
    if (typeof v !== 'number' || !Number.isFinite(v) || out.length >= MAX_RR_BEATS) return;
    const ms = v > 0 && v < 10 ? v * 1000 : v;
    if (ms >= 200 && ms <= 3000) out.push(Math.round(ms));
  };
  for (const item of data) {
    if (Array.isArray(item)) item.forEach(add);
    else add(item);
  }
  return out.length > 0 ? out : undefined;
}

/** Of the position only the first point is kept, rounded to two decimals (about a kilometre), for the weather. */
export function mapIntervalsStreams(raw: unknown, kind: ExternalActivityKind = 'run'): StreamSet | undefined {
  if (!Array.isArray(raw)) throw new IntervalsError('response', MESSAGES.response);
  const byType = new Map<string, { data?: unknown; data2?: unknown }>();
  for (const item of raw) {
    const it = item as { type?: unknown; data?: unknown; data2?: unknown } | null;
    if (it && typeof it.type === 'string' && Array.isArray(it.data)) byType.set(it.type, it);
  }
  const get = (kindName: StreamKind) => byType.get(STREAM_NAMES[kindName]);
  const timeRaw = get('time')?.data as unknown[] | undefined;
  // The RR series has one number per heartbeat, not per reading, so it does not set the length.
  const length = Math.max(0, ...[...byType.entries()].filter(([name]) => name !== STREAM_NAMES.rr).map(([, s]) => (s.data as unknown[]).length));
  if (length === 0) return undefined;
  const timeSec = Array.isArray(timeRaw) && timeRaw.length === length && timeRaw.every((v) => typeof v === 'number' && Number.isFinite(v))
    ? (timeRaw as number[])
    : Array.from({ length }, (_, i) => i);

  const cadenceRaw = toSeries(get('cadence')?.data, length);
  // Per foot on some sources, steps per minute on others (see cadenceOf).
  const cadenceValues = cadenceRaw?.filter((v): v is number => v !== null && v > 0) ?? [];
  const doubled = kind === 'run' && cadenceValues.length > 0 && median(cadenceValues) < 120;

  const set: StreamSet = { timeSec };
  const put = <K extends keyof StreamSet>(key: K, value: StreamSet[K]) => {
    if (value !== undefined) set[key] = value;
  };
  put('distanceM', toSeries(get('distance')?.data, length));
  put('heartRate', toSeries(get('heartRate')?.data, length, (v) => (v > 0 ? v : null)));
  put('speedMs', toSeries(get('speed')?.data, length, (v) => (v >= 0 ? v : null)));
  put('altitudeM', toSeries(get('altitude')?.data, length));
  put('cadence', cadenceRaw?.map((v) => (v === null || v <= 0 ? null : doubled ? v * 2 : v)));
  put('stanceTimeMs', toSeries(get('stanceTime')?.data, length, (v) => (v >= 80 && v <= 600 ? v : null)));
  put('stanceBalanceLeftPct', toSeries(get('stanceBalance')?.data, length, (v) => (v >= 30 && v <= 70 ? v : null)));
  put('verticalOscillationMm', toSeries(get('verticalOscillation')?.data, length, (v) => (v >= 20 && v <= 200 ? v : null)));
  put('verticalRatioPct', toSeries(get('verticalRatio')?.data, length, (v) => (v >= 2 && v <= 20 ? v : null)));
  // Millimetres at the provider, metres from here on (see stepLengthMetres).
  put('stepLengthM', toSeries(get('stepLength')?.data, length, (v) => (v >= 300 && v <= 3000 ? v / 1000 : v >= 0.3 && v <= 3 ? v : null)));
  put('powerW', toSeries(get('power')?.data, length, (v) => (v >= 0 && v <= 2000 ? v : null)));
  put('respirationRpm', toSeries(get('respiration')?.data, length, (v) => (v > 0 && v <= 150 ? v : null)));
  put('temperatureC', toSeries(get('temperature')?.data, length, (v) => (v >= -50 && v <= 80 ? v : null)));
  put('verticalSpeedMs', toSeries(get('verticalSpeed')?.data, length, (v) => (v >= -10 && v <= 10 ? v : null)));
  put('rrMs', rrOf(get('rr')?.data));

  const position = get('position');
  if (position && Array.isArray(position.data) && Array.isArray(position.data2)) {
    for (let i = 0; i < Math.min(position.data.length, position.data2.length); i++) {
      const lat = position.data[i];
      const lon = position.data2[i];
      if (typeof lat === 'number' && typeof lon === 'number' && Number.isFinite(lat) && Number.isFinite(lon) && (lat !== 0 || lon !== 0) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
        set.start = { lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100 };
        break;
      }
    }
    // The whole track stays in memory only while the run is processed (the heading per kilometre, for the wind);
    // nothing stores it.
    const n = Math.min(position.data.length, position.data2.length, length);
    const lat: (number | null)[] = [];
    const lon: (number | null)[] = [];
    for (let i = 0; i < n; i++) {
      const a = position.data[i];
      const b = position.data2[i];
      const ok = typeof a === 'number' && typeof b === 'number' && Number.isFinite(a) && Number.isFinite(b) && (a !== 0 || b !== 0) && Math.abs(a) <= 90 && Math.abs(b) <= 180;
      lat.push(ok ? a : null);
      lon.push(ok ? b : null);
    }
    if (lat.some((v) => v !== null)) set.position = { lat, lon };
  }
  return set;
}

/** In one request. Undefined when the activity has none of the series ASCEND uses. */
export async function fetchIntervalsStreams(
  connection: IntervalsConnection,
  activity: Pick<ExternalActivity, 'externalId' | 'kind' | 'streamsAvailable'>,
  options: FetchOptions = {},
): Promise<StreamSet | undefined> {
  const id = intervalsActivityId(activity.externalId);
  const kinds = streamsToRequest(activity.streamsAvailable);
  if (!id || kinds.length === 0) return undefined;
  return mapIntervalsStreams(await getJson(connection, () => streamsUrl(id, kinds), options), activity.kind);
}

const MAX_LAPS = 200;

/**
 * start_time and end_time are seconds since the start; when they are missing, the indexes into the series are read
 * through `timeSec`. What the source worked out is kept for comparison only: ASCEND shows its own numbers from the
 * series.
 */
export function mapIntervalsLaps(raw: unknown, timeSec?: readonly number[]): StoredLap[] {
  const list = (raw as { icu_intervals?: unknown } | null)?.icu_intervals;
  if (!Array.isArray(list)) return [];
  const out: StoredLap[] = [];
  for (const item of list) {
    if (typeof item !== 'object' || item === null) continue;
    const it = item as Record<string, unknown>;
    const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
    let startSec = num(it.start_time);
    let endSec = num(it.end_time);
    if ((startSec === undefined || endSec === undefined) && timeSec) {
      const a = num(it.start_index);
      const b = num(it.end_index);
      if (a !== undefined && b !== undefined && timeSec[a] !== undefined && timeSec[Math.min(b, timeSec.length - 1)] !== undefined) {
        startSec = timeSec[a];
        endSec = timeSec[Math.min(b, timeSec.length - 1)];
      }
    }
    if (startSec === undefined || endSec === undefined || endSec <= startSec) continue;
    const lap: StoredLap = { startSec, endSec };
    if (it.type === 'WORK') lap.kind = 'work';
    else if (it.type === 'RECOVERY') lap.kind = 'recovery';
    if (typeof it.label === 'string' && it.label.trim() !== '') lap.label = it.label.trim().slice(0, 60);
    if (it.group_id !== undefined && it.group_id !== null && String(it.group_id) !== '') lap.groupId = String(it.group_id).slice(0, 40);
    const source: StoredLapSource = {};
    const put = <K extends keyof StoredLapSource>(key: K, value: number | undefined, decimals = 2) => {
      if (value !== undefined) source[key] = (Math.round(value * 10 ** decimals) / 10 ** decimals) as StoredLapSource[K];
    };
    put('distanceM', num(it.distance), 1);
    put('movingSec', num(it.moving_time), 0);
    put('avgSpeedMs', num(it.average_speed), 3);
    put('gapMs', num(it.gap), 3);
    put('avgHeartRate', num(it.average_heartrate), 1);
    put('maxHeartRate', num(it.max_heartrate), 0);
    put('avgCadence', num(it.average_cadence), 1);
    put('avgWatts', num(it.average_watts), 0);
    put('avgStepLengthM', stepLengthMetres(it.average_stride ?? it.average_step_length), 3);
    put('gainM', num(it.total_elevation_gain), 1);
    put('decouplingPct', num(it.decoupling), 1);
    put('avgRespiration', num(it.average_respiration), 1);
    put('avgTempC', num(it.average_temp), 1);
    put('zone', num(it.zone), 0);
    put('intensity', num(it.intensity), 1);
    put('headwindPct', num(it.headwind_percent), 1);
    put('tailwindPct', num(it.tailwind_percent), 1);
    put('avgWindMs', num(it.average_wind_speed), 1);
    if (Object.keys(source).length > 0) lap.source = source;
    out.push(lap);
    if (out.length >= MAX_LAPS) break;
  }
  return out.sort((a, b) => a.startSec - b.startSec);
}

/** In one request. Empty when the activity has none; throws an IntervalsError. */
export async function fetchIntervalsLaps(
  connection: IntervalsConnection,
  activity: Pick<ExternalActivity, 'externalId'>,
  timeSec: readonly number[] | undefined,
  options: FetchOptions = {},
): Promise<StoredLap[]> {
  const id = intervalsActivityId(activity.externalId);
  if (!id) return [];
  return mapIntervalsLaps(await getJson(connection, () => intervalsUrl(id), options), timeSec);
}
