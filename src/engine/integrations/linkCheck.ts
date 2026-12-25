// "Koppeling nakijken": per link between the watch and ASCEND what really came through, from the last days at the
// source. It says only what was seen. ASCEND cannot look on the watch itself, and says so.

import { watchText } from '../../text/watch';
import type { WatchBrand } from './watchBrand';
import type { WatchUse } from './watchUse';

/** Days with a value at the source. `hrvSdnn` is the other formula of HRV, which ASCEND does not read yet. */
export interface WellnessSeen {
  sleep: number;
  restingHeartRate: number;
  hrv: number;
  hrvSdnn: number;
  weight: number;
}

/** What one step of the check found. A failed request says nothing about the link behind it. `why` is ready to show. */
export type Found<T> = { status: 'ok'; value: T } | { status: 'failed'; why?: string };

export interface LastRunSeen {
  day: string;
  /** Seconds since the start of every point, only when the source gave them. The values are absent without a series. */
  timeSec?: readonly number[];
  heartRate?: readonly (number | null)[];
  speedMs?: readonly (number | null)[];
  /** The distance of each lap in metres, when known. */
  laps: Found<readonly { distanceM?: number }[]>;
}

export interface LinkCheckInput {
  brand: WatchBrand;
  use: WatchUse;
  /** What ASCEND sent to the agenda of the source from today on, by its own record; undefined when sending is off. */
  sent?: number;
  sendFailed?: boolean;
  activities: Found<{ count: number; emptyStubs: number }>;
  /** The newest run, or else the newest walk; undefined when there is none. */
  lastRun?: Found<LastRunSeen>;
  wellness: Found<WellnessSeen>;
}

export type LinkRowId = 'send' | 'activities' | 'heartRate' | 'pace' | 'laps' | 'sleep' | 'restingHeartRate' | 'hrv' | 'weight';

export interface LinkRow {
  id: LinkRowId;
  title: string;
  /** 'missing' asks for something; 'off' and 'info' do not. 'sent' is ASCEND's own record: nothing came back yet. */
  state: 'ok' | 'sent' | 'missing' | 'failed' | 'off' | 'info';
  line: string;
}

const KM_LAP_M = 1000;
const KM_LAP_MARGIN_M = 30;

/** Every lap but the last is a kilometre, and the last is no longer: the watch cut by distance and not by the blocks of the workout. */
export function onlyKilometreLaps(laps: readonly { distanceM?: number }[]): boolean {
  const whole = laps.slice(0, -1);
  const last = laps.at(-1)?.distanceM;
  if (last !== undefined && last > KM_LAP_M + KM_LAP_MARGIN_M) return false;
  return whole.length >= 1 && whole.every((l) => l.distanceM !== undefined && Math.abs(l.distanceM - KM_LAP_M) <= KM_LAP_MARGIN_M);
}

/** The usual time between two points that have a value; undefined with fewer than two. */
export function secondsBetween(timeSec: readonly number[], values: readonly (number | null)[]): number | undefined {
  const at = timeSec.filter((_, i) => values[i] !== null && values[i] !== undefined);
  if (at.length < 2) return undefined;
  const steps = at.slice(1).map((t, i) => t - at[i]).sort((a, b) => a - b);
  return Math.max(1, Math.round(steps[Math.floor(steps.length / 2)]));
}

const T = watchText;

function sendRow(input: LinkCheckInput): LinkRow {
  const base = { id: 'send' as const, title: T.check.send };
  if (input.sent === undefined) return { ...base, state: 'off', line: T.check.sendOff };
  if (input.sendFailed) return { ...base, state: 'failed', line: T.check.sendFailed };
  return input.sent > 0 ? { ...base, state: 'sent', line: T.check.sendOk(input.sent) } : { ...base, state: 'info', line: T.check.sendNone };
}

function runRows(input: LinkCheckInput): LinkRow[] {
  const titles: [LinkRowId, string][] = [['heartRate', T.check.heartRate], ['pace', T.check.pace], ['laps', T.check.laps]];
  const all = (state: LinkRow['state'], line: string): LinkRow[] => titles.map(([id, title]) => ({ id, title, state, line }));
  if (!input.use.details) return all('off', T.check.off);
  if (input.activities.status === 'failed') return [];
  if (!input.lastRun) return all('info', T.check.noRun);
  if (input.lastRun.status === 'failed') return all('failed', T.check.failed);
  const run = input.lastRun.value;
  const series = (id: 'heartRate' | 'pace', title: string, values: readonly (number | null)[] | undefined, missing: string): LinkRow => {
    if (!values || values.filter((v) => v !== null).length < 2) return { id, title, state: 'missing', line: missing };
    const step = run.timeSec ? secondsBetween(run.timeSec, values) : undefined;
    return { id, title, state: 'ok', line: step === undefined ? T.check.seriesThere : T.check.series(step) };
  };
  const laps = (): LinkRow => {
    const base = { id: 'laps' as const, title: T.check.laps };
    if (run.laps.status === 'failed') return { ...base, state: 'failed', line: T.check.failed };
    const n = run.laps.value.length;
    if (n <= 1) return { ...base, state: 'info', line: T.check.lapsNone };
    // An ordinary run has these laps too, and the check cannot know whether it had blocks.
    if (onlyKilometreLaps(run.laps.value)) return { ...base, state: 'info', line: input.brand === 'apple' ? `${T.check.lapsKm} ${T.check.lapsKmApple}` : T.check.lapsKm };
    return { ...base, state: 'ok', line: T.check.lapsOk(n) };
  };
  return [
    series('heartRate', T.check.heartRate, run.heartRate, T.check.heartRateMissing),
    series('pace', T.check.pace, run.speedMs, T.check.paceMissing),
    laps(),
  ];
}

function wellnessRows(input: LinkCheckInput): LinkRow[] {
  const { use, wellness } = input;
  const row = (id: LinkRowId, title: string, on: boolean, make: (seen: WellnessSeen) => Pick<LinkRow, 'state' | 'line'>): LinkRow => {
    if (!on) return { id, title, state: 'off', line: T.check.off };
    if (wellness.status === 'failed') return { id, title, state: 'failed', line: T.check.failed };
    return { id, title, ...make(wellness.value) };
  };
  const days = (n: number, missing: string) => (n > 0 ? { state: 'ok' as const, line: T.check.days(n) } : { state: 'missing' as const, line: missing });
  const rows = [
    row('sleep', T.check.sleep, use.sleep, (s) => days(s.sleep, T.check.sleepMissing)),
    row('restingHeartRate', T.check.restingHeartRate, use.restingHeartRate, (s) => days(s.restingHeartRate, T.check.restingHeartRateMissing)),
    row('hrv', T.check.hrv, use.hrv, (s) => (s.hrv === 0 && s.hrvSdnn > 0 ? { state: 'info', line: T.check.hrvOther(s.hrvSdnn) } : days(s.hrv, T.check.hrvMissing))),
  ];
  // Weight is never read from here, so its absence is no fault and has no row.
  if (wellness.status === 'ok' && wellness.value.weight > 0) rows.push({ id: 'weight', title: T.check.weight, state: 'info', line: T.check.weightSeen(wellness.value.weight) });
  return rows;
}

const ELSEWHERE: ReadonlySet<LinkRowId> = new Set<LinkRowId>(['activities', 'sleep', 'restingHeartRate', 'hrv']);

/** In the order of the way: to the watch, the training back, what is in it, and the mornings. */
export function linkCheck(input: LinkCheckInput): LinkRow[] {
  const activities = (): LinkRow => {
    const base = { id: 'activities' as const, title: T.check.activities };
    if (!input.use.activities) return { ...base, state: 'off', line: T.check.off };
    if (input.activities.status === 'failed') return { ...base, state: 'failed', line: T.check.failed };
    const { count, emptyStubs } = input.activities.value;
    if (count > 0) return { ...base, state: 'ok', line: T.check.activitiesOk(count) };
    return { ...base, state: 'missing', line: emptyStubs > 0 ? T.check.activitiesStrava : T.check.activitiesMissing };
  };
  const rows = [sendRow(input), activities(), ...(input.use.activities ? runRows(input) : []), ...wellnessRows(input)];
  // With an Android watch the trainings and mornings come through Health Connect, so what is not here is no fault.
  return input.brand === 'android' ? rows.filter((row) => row.line !== T.check.noRun && !(row.state === 'missing' && ELSEWHERE.has(row.id))) : rows;
}
