// Health Connect as a source in the Android app. ASCEND only reads from it, and only what it uses: trainings with their
// distance, sleep, resting heart rate, HRV, weight and body fat. Only this file knows the plugin
// @capgo/capacitor-health; what comes out has the general shapes with `source: 'health-connect'`. `HealthConnectPort`
// is the replaceable layer to the phone. In the browser it says `inApp: false` and does nothing.

import { Capacitor } from '@capacitor/core';
import type { HealthSample, Workout, WorkoutType } from '@capgo/capacitor-health';
import type { DataSourceAdapter, DateRange } from './types';
import type { ExternalActivity, ExternalActivityKind } from '../engine/integrations/activityImport/externalActivity';
import type { BodyMetric, RecoveryMetric } from '../models/metrics';
import type { HealthConnectErrorKind, HealthKind } from '../models/healthConnect';
import { countedSportOfExternalType, type CountedSportId } from '../data/sports';
import { parseISODate, toISODate } from '../utils/dates';
import { withTimeout } from '../utils/withTimeout';

export const HEALTH_CONNECT_ADAPTER_ID = 'health-connect';

export type { HealthConnectErrorKind, HealthKind } from '../models/healthConnect';
export const HEALTH_KINDS: readonly HealthKind[] = ['workouts', 'distance', 'sleep', 'restingHeartRate', 'heartRateVariability', 'weight', 'bodyFat'];
export type HealthSampleKind = Exclude<HealthKind, 'workouts'>;

type HealthAvailability = 'ready' | 'not-installed' | 'needs-update' | 'web';

const MESSAGES: Record<HealthConnectErrorKind, string> = {
  web: 'Health Connect werkt alleen in de Android-app van ASCEND.',
  'not-installed': 'Health Connect staat niet op deze telefoon. Installeer het uit de Play Store en zet het daarna hier aan.',
  'needs-update': 'Health Connect moet eerst worden bijgewerkt in de Play Store.',
  denied: 'Geen toegang meer tot Health Connect. Zet het uit en weer aan om het opnieuw te vragen, of sta het toe in Health Connect zelf.',
  timeout: 'Health Connect gaf niet op tijd antwoord. Straks volgt een nieuwe poging.',
  failed: 'Ophalen uit Health Connect lukte niet. Straks volgt een nieuwe poging.',
};

export class HealthConnectError extends Error {
  readonly kind: HealthConnectErrorKind;
  constructor(kind: HealthConnectErrorKind) {
    super(MESSAGES[kind]);
    this.name = 'HealthConnectError';
    this.kind = kind;
  }
}

/** Whatever went wrong becomes one of the kinds above, with a sentence the user reads. */
export function healthConnectErrorOf(err: unknown): HealthConnectError {
  if (err instanceof HealthConnectError) return err;
  const name = err instanceof Error ? err.name : '';
  const text = err instanceof Error ? err.message : String(err);
  if (name === 'TimeoutError') return new HealthConnectError('timeout');
  if (/security|permission|not granted|toestemming/i.test(text)) return new HealthConnectError('denied');
  return new HealthConnectError('failed');
}

/**
 * "2026-10-20T05:30:00Z" becomes "2026-10-20T07:30:00": the time on the clock of the phone, without a zone, as every
 * activity in ASCEND has it (ExternalActivity.start).
 */
export function localStart(iso: string): string | undefined {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return undefined;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${toISODate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

// Swimming, football and yoga become the fixed type names that data/sports.ts knows.
interface KindOf {
  kind: ExternalActivityKind;
  treadmill?: boolean;
  shared?: string;
}
const WORKOUT_KIND: Partial<Record<WorkoutType, KindOf>> = {
  running: { kind: 'run' },
  trackAndField: { kind: 'run' },
  runningTreadmill: { kind: 'run', treadmill: true },
  hiking: { kind: 'hike' },
  walking: { kind: 'hike' },
  snowshoeing: { kind: 'hike' },
  cycling: { kind: 'ride' },
  handCycling: { kind: 'ride' },
  bikingStationary: { kind: 'ride', treadmill: true },
  strengthTraining: { kind: 'strength' },
  traditionalStrengthTraining: { kind: 'strength' },
  functionalStrengthTraining: { kind: 'strength' },
  weightlifting: { kind: 'strength' },
  calisthenics: { kind: 'strength' },
  swimming: { kind: 'other', shared: 'Swim' },
  swimmingPool: { kind: 'other', shared: 'Swim' },
  swimmingOpenWater: { kind: 'other', shared: 'OpenWaterSwim' },
  soccer: { kind: 'other', shared: 'Soccer' },
  yoga: { kind: 'other', shared: 'Yoga' },
};

const MAX_DISTANCE_M = 300_000;
const positive = (n: unknown): number | undefined => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : undefined);
const timeOf = (iso: string): number => new Date(iso).getTime();

/**
 * The distances of the same source that fall inside the training. Another source at the same time (the phone in a
 * pocket) does not count, otherwise it counts twice.
 */
export function distanceOf(w: Pick<Workout, 'startDate' | 'endDate' | 'sourceId'>, samples: readonly HealthSample[]): number | undefined {
  if (!w.sourceId) return undefined;
  const from = timeOf(w.startDate);
  const to = timeOf(w.endDate);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return undefined;
  let total = 0;
  for (const s of samples) {
    if (s.dataType !== 'distance' || s.sourceId !== w.sourceId) continue;
    const a = timeOf(s.startDate);
    const b = timeOf(s.endDate);
    if (a >= from - 60_000 && b <= to + 60_000) total += positive(s.value) ?? 0;
  }
  return total > 0 ? total : undefined;
}

export function mapHealthWorkout(w: Workout, distances: readonly HealthSample[] = []): ExternalActivity | undefined {
  const start = localStart(w.startDate);
  const durationSec = positive(w.duration);
  if (!start || durationSec === undefined) return undefined;
  const known = WORKOUT_KIND[w.workoutType];
  const kind = known?.kind ?? 'other';
  const countedSport: CountedSportId | undefined = known?.shared ? countedSportOfExternalType(known.shared) : undefined;
  // The plugin's `totalDistance` adds up all sources and comes only with the permission for active calories, which
  // ASCEND does not ask for. So it is only the fallback.
  const distance = distanceOf(w, distances) ?? positive(w.totalDistance);
  return {
    externalId: `${HEALTH_CONNECT_ADAPTER_ID}:${w.platformId || w.startDate}`,
    source: 'health-connect',
    start,
    kind,
    durationSec: Math.round(durationSec),
    ...(kind !== 'strength' && distance !== undefined && distance <= MAX_DISTANCE_M ? { distanceM: Math.round(distance) } : {}),
    treadmill: known?.treadmill === true,
    ...(kind === 'other' && countedSport ? { countedSport } : {}),
    // A kind ASCEND does not know: its name, so that the user can say how it counts (engine/history/customSport.ts).
    ...(kind === 'other' && !countedSport && !known && w.workoutType !== 'other' ? { otherType: w.workoutType.slice(0, 60) } : {}),
  };
}

// The same limits as mapIntervalsWellnessRecord: a number outside what a body can do is a fault of the source, not a
// night.
const within = (n: unknown, min: number, max: number): number | undefined => (typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max ? n : undefined);

function asleepMinutes(s: HealthSample): number {
  if (s.stages && s.stages.length > 0) return s.stages.filter((st) => st.stage !== 'awake' && st.stage !== 'inBed').reduce((sum, st) => sum + (positive(st.durationMinutes) ?? 0), 0);
  return positive(s.value) ?? 0;
}

const dayOf = (iso: string): string | undefined => localStart(iso)?.slice(0, 10);

/**
 * One morning per day. Sleep belongs to the day of waking up, and of the nights that end on that day the longest counts
 * (an afternoon nap is no night). Of resting heart rate and HRV the last reading of the day counts.
 */
export function mapHealthRecovery(input: Partial<Record<'sleep' | 'restingHeartRate' | 'heartRateVariability', readonly HealthSample[]>>): RecoveryMetric[] {
  const byDate = new Map<string, RecoveryMetric>();
  const day = (date: string) => {
    let m = byDate.get(date);
    if (!m) byDate.set(date, (m = { id: `${HEALTH_CONNECT_ADAPTER_ID}:${date}`, date, source: 'health-connect' }));
    return m;
  };
  for (const s of input.sleep ?? []) {
    const date = dayOf(s.endDate);
    const minutes = within(Math.round(asleepMinutes(s)), 10, 20 * 60);
    if (!date || minutes === undefined) continue;
    const m = day(date);
    if ((m.sleepMinutes ?? 0) < minutes) m.sleepMinutes = minutes;
  }
  const latest = (list: readonly HealthSample[] | undefined, min: number, max: number, put: (m: RecoveryMetric, v: number) => void) => {
    const seen = new Map<string, number>();
    for (const s of [...(list ?? [])].sort((a, b) => timeOf(a.startDate) - timeOf(b.startDate))) {
      const date = dayOf(s.startDate);
      const v = within(s.value, min, max);
      if (date && v !== undefined) seen.set(date, v);
    }
    for (const [date, v] of seen) put(day(date), v);
  };
  latest(input.restingHeartRate, 25, 150, (m, v) => (m.restingHeartRate = Math.round(v)));
  latest(input.heartRateVariability, 1, 400, (m, v) => (m.hrv = Math.round(v * 10) / 10));
  return [...byDate.values()].filter((m) => Object.keys(m).length > 3).sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * One weight per day: the first weighing, because in the morning before breakfast is the steady measurement, and a
 * second app that passes the same weighing on later then does not count. Body fat too is the first of the day, and
 * without a weighing it gives nothing. Limits: 30 to 250 kg and 3 to 60 percent; outside them it is a fault of the
 * source.
 */
export function mapHealthBody(input: Partial<Record<'weight' | 'bodyFat', readonly HealthSample[]>>): BodyMetric[] {
  const first = (list: readonly HealthSample[] | undefined, min: number, max: number) => {
    const seen = new Map<string, number>();
    for (const s of [...(list ?? [])].sort((a, b) => timeOf(a.startDate) - timeOf(b.startDate))) {
      const date = dayOf(s.startDate);
      const v = within(s.value, min, max);
      if (date && v !== undefined && !seen.has(date)) seen.set(date, v);
    }
    return seen;
  };
  const kg = first(input.weight, 30, 250);
  const fat = first(input.bodyFat, 3, 60);
  return [...kg]
    .map(([date, weightKg]) => {
      const bodyFatPct = fat.get(date);
      return { id: `${HEALTH_CONNECT_ADAPTER_ID}:${date}`, date, source: 'health-connect' as const, weightKg, ...(bodyFatPct !== undefined ? { bodyFatPct } : {}) };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * A range of days (`to` excluded, as with intervals.icu) as two moments: midnight to midnight, but never later than
 * now.
 */
export function rangeBounds(range: DateRange, now: Date): { from: string; to: string } {
  const from = parseISODate(range.from);
  const end = parseISODate(range.to);
  return { from: from.toISOString(), to: (end.getTime() < now.getTime() ? end : now).toISOString() };
}

export interface HealthConnectPort {
  /** Health Connect exists only in the Android app. */
  readonly inApp: boolean;
  availability(): Promise<HealthAvailability>;
  /** What ASCEND may read now, without asking. */
  granted(): Promise<HealthKind[]>;
  /** Opens the permission screen of Health Connect; gives back what is allowed after it. */
  request(): Promise<HealthKind[]>;
  workouts(from: string, to: string): Promise<Workout[]>;
  samples(kind: HealthSampleKind, from: string, to: string): Promise<HealthSample[]>;
  /** The screen of Health Connect itself, for whoever no longer gets the question. */
  openSettings(): Promise<void>;
}

// Time limits for a question to the phone. The permission screen lasts as long as the user stays in it, so that one is
// longer.
const CHECK_MS = 6_000;
const READ_MS = 15_000;
const ASK_MS = 120_000;
const MAX_ROWS = 2_000;

const browserHealthPort: HealthConnectPort = {
  inApp: false,
  availability: async () => 'web',
  granted: async () => [],
  request: async () => [],
  workouts: async () => {
    throw new HealthConnectError('web');
  },
  samples: async () => {
    throw new HealthConnectError('web');
  },
  openSettings: async () => undefined,
};

type Plugin = (typeof import('@capgo/capacitor-health'))['Health'];
type PluginModule = typeof import('@capgo/capacitor-health');

const grantedOf = (status: { readAuthorized?: string[] } | undefined): HealthKind[] => HEALTH_KINDS.filter((k) => status?.readAuthorized?.includes(k));

function androidHealthPort(): HealthConnectPort {
  // Loaded only when needed: the web build never opens the plugin. The promise carries the module, not the plugin: a
  // Capacitor plugin is a proxy that gives a method for every name, `then` included, and a promise fulfilled with it
  // waits forever.
  let loaded: Promise<PluginModule> | undefined;
  const load = () => (loaded ??= import('@capgo/capacitor-health')).then((m) => ({ plugin: m.Health }));
  const call = async <T>(ms: number, run: (p: Plugin) => Promise<T>): Promise<T> => {
    try {
      return await withTimeout(load().then(({ plugin }) => run(plugin)), ms);
    } catch (err) {
      throw healthConnectErrorOf(err);
    }
  };
  const read = { read: [...HEALTH_KINDS], write: [] };
  return {
    inApp: true,
    async availability() {
      try {
        const r = await withTimeout(load().then(({ plugin }) => plugin.isAvailable()), CHECK_MS);
        if (r.available) return 'ready';
        return /update/i.test(r.reason ?? '') ? 'needs-update' : 'not-installed';
      } catch {
        // An app without the plugin (an older APK) or a phone that does not answer.
        return 'not-installed';
      }
    },
    granted: () => call(CHECK_MS, async (p) => grantedOf(await p.checkAuthorization(read))),
    request: () => call(ASK_MS, async (p) => grantedOf(await p.requestAuthorization(read))),
    workouts: (from, to) => call(READ_MS, async (p) => (await p.queryWorkouts({ startDate: from, endDate: to, limit: MAX_ROWS, ascending: true })).workouts ?? []),
    samples: (kind, from, to) => call(READ_MS, async (p) => (await p.readSamples({ dataType: kind, startDate: from, endDate: to, limit: MAX_ROWS, ascending: true })).samples ?? []),
    openSettings: () => call(CHECK_MS, (p) => p.openHealthConnectSettings()),
  };
}

let current: HealthConnectPort | undefined;

export function healthConnectPort(): HealthConnectPort {
  current ??= Capacitor.getPlatform() === 'android' ? androidHealthPort() : browserHealthPort;
  return current;
}

// For tests: a made-up port, or undefined for the real one.
export function setHealthConnectPort(port: HealthConnectPort | undefined): void {
  current = port;
}

/** Gives ExternalActivity, never a log: it becomes one only through the card on Vandaag, as with intervals.icu. */
export function createHealthConnectAdapter(port: HealthConnectPort, options: { now?: () => Date } = {}): DataSourceAdapter {
  const now = options.now ?? (() => new Date());
  const allowed = async (): Promise<Set<HealthKind>> => {
    if (!port.inApp) throw new HealthConnectError('web');
    return new Set(await port.granted());
  };
  return {
    id: HEALTH_CONNECT_ADAPTER_ID,
    label: 'Health Connect',
    isConnected: () => port.inApp,
    fetchExternalActivities: async (range) => {
      const ok = await allowed();
      if (!ok.has('workouts')) return [];
      const at = now();
      const { from, to } = rangeBounds(range, at);
      const workouts = await port.workouts(from, to);
      const distances = ok.has('distance') && workouts.length > 0 ? await port.samples('distance', from, to) : [];
      const seen = new Set<string>();
      const out: ExternalActivity[] = [];
      for (const w of workouts) {
        // A training that still runs or ends in the future is not over yet.
        if (!(timeOf(w.endDate) <= at.getTime())) continue;
        const a = mapHealthWorkout(w, distances);
        if (!a || seen.has(a.externalId)) continue;
        seen.add(a.externalId);
        out.push(a);
      }
      return out;
    },
    fetchRecoveryMetrics: async (range) => {
      const ok = await allowed();
      const at = now();
      const { from, to } = rangeBounds(range, at);
      // A night that ends on the first day began the evening before.
      const sleepFrom = new Date(new Date(from).getTime() - 12 * 3600_000).toISOString();
      const input: Partial<Record<'sleep' | 'restingHeartRate' | 'heartRateVariability', HealthSample[]>> = {};
      if (ok.has('sleep')) input.sleep = await port.samples('sleep', sleepFrom, to);
      if (ok.has('restingHeartRate')) input.restingHeartRate = await port.samples('restingHeartRate', from, to);
      if (ok.has('heartRateVariability')) input.heartRateVariability = await port.samples('heartRateVariability', from, to);
      return mapHealthRecovery(input).filter((m) => m.date >= range.from && m.date < range.to);
    },
    // Without the permission for weight this gives nothing, body fat neither.
    fetchBodyMetrics: async (range) => {
      const ok = await allowed();
      if (!ok.has('weight')) return [];
      const { from, to } = rangeBounds(range, now());
      const weight = await port.samples('weight', from, to);
      const bodyFat = ok.has('bodyFat') && weight.length > 0 ? await port.samples('bodyFat', from, to) : [];
      return mapHealthBody({ weight, bodyFat }).filter((m) => m.date >= range.from && m.date < range.to);
    },
  };
}
