// What the messages of a .fit file mean: one activity, its series and its laps, in the shapes every source fills. The
// numbers of the messages and fields come from the public profile of the format.

import type { ExternalActivity } from '../../engine/integrations/activityImport/externalActivity';
import type { HeartSensor, RunDynamics, StreamKind, StreamSet } from '../../models/activityDetail';
import type { StoredLap, StoredLapSource } from '../../models/activityStreams';
import type { SubjectiveFeel } from '../../models/training';
import { countedSportOfExternalType } from '../../data/sports';
import { round } from '../../utils/round';
import { cadenceOf, kindOf } from '../intervals/activities';
import { decodeFit, hasSecondFile, type FitMessage } from './fitDecode';
import { DEVICE_INFO, heartSensorOf } from './fitHeartSensor';

/** 'no-activity': a route, a planned workout or settings. 'many-sports': more than one sport in one file.
 * 'many-files': more than one training in one zip or file. */
export type ActivityFileProblem = 'other' | 'damaged' | 'no-activity' | 'many-sports' | 'many-files' | 'too-large';

export class ActivityFileError extends Error {
  readonly kind: ActivityFileProblem;
  constructor(kind: ActivityFileProblem) {
    super(kind);
    this.name = 'ActivityFileError';
    this.kind = kind;
  }
}

export interface ActivityFile {
  activity: ExternalActivity;
  streams?: StreamSet;
  laps: StoredLap[];
}

export const FILE_ADAPTER_ID = 'file';

const SESSION = 18;
const LAP = 19;
const RECORD = 20;
const ACTIVITY = 34;
const HEARTBEATS = 78;
const TIMESTAMP = 253;

/** Seconds between the start of the Unix clock and that of the format. */
const EPOCH_SEC = 631_065_600;
const END_MARGIN_SEC = 60;
/** Below this a time counts from when the device was switched on: no date to log on. */
const FIRST_REAL_TIME = 0x10000000;

const num = (m: FitMessage, field: number, scale = 1, offset = 0): number | undefined => {
  const raw = m.fields.get(field);
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === 'number' ? value / scale - offset : undefined;
};
const tenths = (n: number | undefined): number | undefined => (n === undefined ? undefined : round(n, 1));
const positive = (n: number | undefined): number | undefined => (n !== undefined && n > 0 ? n : undefined);
const within = (n: number | undefined, min: number, max: number): number | undefined => (n !== undefined && n >= min && n <= max ? n : undefined);

// The type names of data/sports.ts (externalKinds), so that the kinds and the counted sports have one list.
const TYPE_OF_SPORT: Record<number, string> = {
  1: 'Run', 2: 'Ride', 5: 'Swim', 7: 'Soccer', 8: 'Tennis', 11: 'Walk', 12: 'NordicSki', 13: 'AlpineSki', 14: 'Snowboard',
  15: 'Rowing', 16: 'Hike', 17: 'Hike', 21: 'EBikeRide', 30: 'InlineSkate', 31: 'RockClimbing', 33: 'IceSkate',
  35: 'Snowshoe', 37: 'StandUpPaddling', 41: 'Kayaking', 62: 'HighIntensityIntervalTraining',
};
// The second number says more than the sport, whatever the sport is.
const TYPE_OF_SUB_SPORT: Record<number, string> = {
  1: 'Run', 5: 'Ride', 6: 'Ride', 14: 'Rowing', 15: 'Elliptical', 16: 'StairStepper', 20: 'WeightTraining', 27: 'Walk',
  43: 'Yoga', 45: 'Run', 84: 'Pickleball', 85: 'Padel', 94: 'Squash', 95: 'Badminton',
};
const INDOOR_SUB_SPORTS = new Set([1, 5, 6, 27, 45, 58]);
const WALKING = 11;
const TREADMILL = 1;
const TRAIL = 3;

function typeOf(sport: number | undefined, subSport: number | undefined): string {
  if (sport === WALKING && subSport === TREADMILL) return 'Walk';
  return (subSport !== undefined ? TYPE_OF_SUB_SPORT[subSport] : undefined) ?? (sport !== undefined ? TYPE_OF_SPORT[sport] : undefined) ?? 'Workout';
}

// 0 very weak, 50 normal, 100 very strong.
function feelOfFile(feel: number | undefined): SubjectiveFeel | undefined {
  if (feel === undefined || feel > 100) return undefined;
  return feel > 50 ? 'better' : feel === 50 ? 'normal' : 'worse';
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * The clock on the wrist, without a time zone. A file that gives no difference with UTC, or none at all, gets the time
 * zone of the phone: some makers write the UTC time twice.
 */
function localStart(startSec: number, activity: FitMessage | undefined): string {
  const local = activity && num(activity, 5);
  const utc = activity && num(activity, TIMESTAMP);
  const quarters = local !== undefined && utc !== undefined ? Math.round((local - utc) / 900) : 0;
  const ms = (startSec + EPOCH_SEC) * 1000;
  if (quarters !== 0 && Math.abs(quarters) <= 14 * 4) return new Date(ms + quarters * 900_000).toISOString().slice(0, 19);
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function dynamicsOf(session: FitMessage): RunDynamics | undefined {
  const out: RunDynamics = {};
  const put = (key: keyof RunDynamics, value: number | undefined, decimals = 0) => {
    if (value !== undefined) out[key] = round(value, decimals);
  };
  put('stanceTimeMs', within(num(session, 91, 10), 80, 600));
  put('stanceTimePercent', within(num(session, 90, 100), 5, 80), 1);
  put('stanceBalanceLeftPct', within(num(session, 133, 100), 30, 70), 1);
  put('verticalOscillationMm', within(num(session, 89, 10), 20, 200));
  put('verticalRatioPct', within(num(session, 132, 100), 2, 20), 1);
  put('stepLengthM', within(num(session, 134, 10_000), 0.3, 3), 2);
  return Object.keys(out).length > 0 ? out : undefined;
}

type Reader = (m: FitMessage) => number | undefined;
type SeriesKey = Exclude<keyof StreamSet, 'timeSec' | 'rrMs' | 'heartSensor' | 'start' | 'position'>;

// The same limits as the series of the other sources: a value no body can do is a gap.
const SERIES: Record<SeriesKey, { kind: StreamKind; read: Reader }> = {
  distanceM: { kind: 'distance', read: (m) => num(m, 5, 100) },
  heartRate: { kind: 'heartRate', read: (m) => positive(num(m, 3)) },
  speedMs: { kind: 'speed', read: (m) => num(m, 73, 1000) ?? num(m, 6, 1000) },
  altitudeM: { kind: 'altitude', read: (m) => tenths(num(m, 78, 5, 500) ?? num(m, 2, 5, 500)) },
  cadence: { kind: 'cadence', read: (m) => {
    const whole = positive(num(m, 4));
    return whole === undefined ? undefined : whole + (num(m, 53, 128) ?? 0);
  } },
  powerW: { kind: 'power', read: (m) => within(num(m, 7), 0, 2000) },
  stanceTimeMs: { kind: 'stanceTime', read: (m) => within(num(m, 41, 10), 80, 600) },
  stanceBalanceLeftPct: { kind: 'stanceBalance', read: (m) => within(num(m, 84, 100), 30, 70) },
  verticalOscillationMm: { kind: 'verticalOscillation', read: (m) => within(num(m, 39, 10), 20, 200) },
  verticalRatioPct: { kind: 'verticalRatio', read: (m) => within(num(m, 83, 100), 2, 20) },
  stepLengthM: { kind: 'stepLength', read: (m) => within(num(m, 85, 10_000), 0.3, 3) },
  respirationRpm: { kind: 'respiration', read: (m) => within(num(m, 108, 100) ?? num(m, 99), 1, 150) },
  temperatureC: { kind: 'temperature', read: (m) => within(num(m, 13), -50, 80) },
  verticalSpeedMs: { kind: 'verticalSpeed', read: (m) => within(num(m, 32, 1000), -10, 10) },
};

const DEGREES = 180 / 2 ** 31;

function placeOf(m: FitMessage): { lat: number; lon: number } | undefined {
  const lat = num(m, 0);
  const lon = num(m, 1);
  if (lat === undefined || lon === undefined || (lat === 0 && lon === 0)) return undefined;
  return { lat: lat * DEGREES, lon: lon * DEGREES };
}

const median = (values: number[]): number => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** The longest row of times that never goes back, as positions. One wrong time, or a few in a row, falls outside it. */
function steadyTimes(times: readonly number[]): number[] {
  // Per length the position with the earliest end, and per position the one before it.
  const ends: number[] = [];
  const before: number[] = [];
  for (const [i, time] of times.entries()) {
    let low = 0;
    let high = ends.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (times[ends[mid]] <= time) low = mid + 1;
      else high = mid;
    }
    before.push(low > 0 ? ends[low - 1] : -1);
    ends[low] = i;
  }
  const row: number[] = [];
  for (let i = ends.at(-1) ?? -1; i >= 0; i = before[i]) row.push(i);
  return row.reverse();
}

// Messages of the same second belong together: some makers write the heart rate and the place apart.
function bySecond(records: readonly FitMessage[], startSec: number, untilSec: number): { at: number; messages: FitMessage[] }[] {
  const points: { at: number; messages: FitMessage[] }[] = [];
  const timed = records.map((m) => ({ m, at: (num(m, TIMESTAMP) ?? NaN) - startSec })).filter((r) => r.at >= 0 && r.at <= untilSec - startSec);
  for (const i of steadyTimes(timed.map((r) => r.at))) {
    const { m, at } = timed[i];
    const last = points.at(-1);
    if (last && at === last.at) last.messages.push(m);
    else points.push({ at, messages: [m] });
  }
  return points;
}

function streamsOf(messages: readonly FitMessage[], startSec: number, untilSec: number, run: boolean): { set: StreamSet; kinds: StreamKind[] } | undefined {
  const points = bySecond(messages.filter((m) => m.num === RECORD), startSec, untilSec);
  if (points.length === 0) return undefined;
  const set: StreamSet = { timeSec: points.map((p) => p.at) };
  const kinds: StreamKind[] = ['time'];
  const lastOf = <T>(p: { messages: FitMessage[] }, read: (m: FitMessage) => T | undefined): T | null => {
    for (let i = p.messages.length - 1; i >= 0; i--) {
      const value = read(p.messages[i]);
      if (value !== undefined) return value;
    }
    return null;
  };
  for (const [key, { kind, read }] of Object.entries(SERIES) as [SeriesKey, { kind: StreamKind; read: Reader }][]) {
    const values = points.map((p) => lastOf(p, read));
    if (values.every((v) => v === null)) continue;
    set[key] = values;
    kinds.push(kind);
  }
  // Per foot in most files, steps per minute in some: a runner is never below 120 steps per minute.
  const cadence = set.cadence ?? [];
  const steps = cadence.filter((v): v is number => v !== null);
  if (run && steps.length > 0 && median(steps) < 120) set.cadence = cadence.map((v) => (v === null ? null : v * 2));

  const places = points.map((p) => lastOf(p, placeOf));
  const first = places.find((p) => p !== null);
  if (first) {
    set.start = { lat: round(first.lat, 2), lon: round(first.lon, 2) };
    set.position = { lat: places.map((p) => p?.lat ?? null), lon: places.map((p) => p?.lon ?? null) };
    kinds.push('position');
  }
  const beats = messages.filter((m) => m.num === HEARTBEATS).flatMap((m) => m.fields.get(0) ?? []).filter((v): v is number => v !== null && v >= 200 && v <= 3000);
  if (beats.length > 0) {
    set.rrMs = beats;
    kinds.push('rr');
  }
  return { set, kinds };
}

const LAP_KIND: Record<number, StoredLap['kind']> = { 0: 'work', 1: 'recovery', 4: 'recovery', 5: 'work' };

function lapsOf(messages: readonly FitMessage[], startSec: number, run: boolean): StoredLap[] {
  const laps = messages.filter((m) => m.num === LAP);
  // Every lap of a run without blocks says "active". Only next to a rest does that mean an interval.
  const blocks = laps.some((m) => LAP_KIND[num(m, 23) ?? -1] === 'recovery');
  const out: StoredLap[] = [];
  for (const m of laps) {
    const from = num(m, 2);
    const elapsed = num(m, 7, 1000);
    if (from === undefined || elapsed === undefined || elapsed <= 0 || from < startSec) continue;
    const source: StoredLapSource = {};
    const put = (key: keyof StoredLapSource, value: number | undefined, decimals: number) => {
      if (value !== undefined) source[key] = round(value, decimals);
    };
    put('distanceM', num(m, 9, 100), 1);
    put('movingSec', num(m, 8, 1000), 0);
    put('avgSpeedMs', num(m, 110, 1000) ?? num(m, 13, 1000), 3);
    put('avgHeartRate', positive(num(m, 15)), 1);
    put('maxHeartRate', positive(num(m, 16)), 0);
    put('avgCadence', cadenceOf(run ? 'run' : 'other', num(m, 17)), 1);
    put('avgStepLengthM', within(num(m, 120, 10_000), 0.3, 3), 3);
    put('gainM', num(m, 21), 1);
    const kind = blocks ? LAP_KIND[num(m, 23) ?? -1] : undefined;
    out.push({ startSec: from - startSec, endSec: from - startSec + elapsed, ...(kind ? { kind } : {}), ...(Object.keys(source).length > 0 ? { source } : {}) });
  }
  return out;
}

const present = (series: (number | null)[] | undefined): number[] => series?.filter((v): v is number => v !== null) ?? [];

/** Only the sensor of the heart rate, without reading the series. Throws a FitFormatError. */
export function readFitHeartSensor(bytes: Uint8Array): HeartSensor | undefined {
  const messages = decodeFit(bytes, new Set([SESSION, DEVICE_INFO]));
  const starts = messages.filter((m) => m.num === SESSION).map((m) => num(m, 2));
  // Several sports in one file: the list belongs to no single one of them.
  return starts.length === 1 && starts[0] !== undefined ? heartSensorOf(messages, starts[0]) : undefined;
}

/** Throws an ActivityFileError or a FitFormatError. */
export function readFitActivity(bytes: Uint8Array): ActivityFile {
  const messages = decodeFit(bytes, new Set([SESSION, LAP, RECORD, ACTIVITY, HEARTBEATS, DEVICE_INFO]));
  if (hasSecondFile(bytes)) throw new ActivityFileError('many-files');
  const sessions = messages.filter((m) => m.num === SESSION);
  if (sessions.length > 1) throw new ActivityFileError('many-sports');
  const session = sessions[0];
  // Records without a summary: the device stopped before it wrote the end.
  if (!session) throw new ActivityFileError(messages.some((m) => m.num === RECORD) ? 'damaged' : 'no-activity');

  const startSec = num(session, 2);
  const elapsedSec = positive(num(session, 7, 1000));
  const durationSec = positive(num(session, 8, 1000)) ?? elapsedSec;
  if (startSec === undefined || startSec < FIRST_REAL_TIME || durationSec === undefined) throw new ActivityFileError('damaged');

  const subSport = num(session, 6);
  const type = typeOf(num(session, 5), subSport);
  const kind = kindOf(type);
  const run = kind === 'run';
  const countedSport = countedSportOfExternalType(type);
  const ends = [elapsedSec && startSec + elapsedSec, num(session, TIMESTAMP)].filter((v): v is number => v !== undefined && v > startSec);
  const read = streamsOf(messages, startSec, ends.length > 0 ? Math.max(...ends) + END_MARGIN_SEC : Infinity, run);
  const heartRates = present(read?.set.heartRate);
  const sensor = heartSensorOf(messages, startSec);
  if (read && sensor && heartRates.length > 0) read.set.heartSensor = sensor;
  const rpe = positive(num(session, 193, 10));
  const start = localStart(startSec, messages.find((m) => m.num === ACTIVITY));
  const cadence = positive(num(session, 18));

  const optional: Partial<ExternalActivity> = {
    elapsedSec: elapsedSec !== undefined && elapsedSec > durationSec ? elapsedSec : undefined,
    distanceM: positive(num(session, 9, 100)) ?? positive(present(read?.set.distanceM).at(-1)),
    elevationGainM: num(session, 22),
    elevationLossM: num(session, 23),
    avgHeartRate: positive(num(session, 16)) ?? (heartRates.length > 0 ? Math.round(heartRates.reduce((a, b) => a + b, 0) / heartRates.length) : undefined),
    maxHeartRate: positive(num(session, 17)) ?? (heartRates.length > 0 ? heartRates.reduce((a, b) => Math.max(a, b)) : undefined),
    avgCadence: kind === 'strength' || cadence === undefined ? undefined : cadenceOf(kind, cadence + (num(session, 92, 128) ?? 0)),
    rpe: rpe !== undefined && rpe <= 10 ? rpe : undefined,
    feel: feelOfFile(num(session, 192)),
    dynamics: run || kind === 'hike' ? dynamicsOf(session) : undefined,
    streamsAvailable: kind === 'strength' ? undefined : read?.kinds,
    countedSport: kind === 'other' ? countedSport : undefined,
    otherType: kind === 'other' && !countedSport ? type : undefined,
  };
  return {
    activity: {
      // The start is the key: the same training gives the same id, whichever app wrote the file.
      externalId: `${FILE_ADAPTER_ID}:${start}`,
      source: 'import',
      start,
      kind,
      durationSec,
      ...(run && subSport === TRAIL ? { trail: true as const } : {}),
      treadmill: kind !== 'strength' && subSport !== undefined && INDOOR_SUB_SPORTS.has(subSport),
      ...(Object.fromEntries(Object.entries(optional).filter(([, v]) => v !== undefined)) as Partial<ExternalActivity>),
    },
    streams: read?.set,
    laps: lapsOf(messages, startSec, run),
  };
}
