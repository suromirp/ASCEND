// Sleep, resting heart rate and HRV per day.

import type { DateRange } from '../types';
import type { WellnessSeen } from '../../engine/integrations/linkCheck';
import type { RecoveryMetric } from '../../models/metrics';
import { INTERVALS_BASE_URL, INTERVALS_ADAPTER_ID, IntervalsError, MESSAGES, type IntervalsConnection } from './connection';
import { type FetchOptions, getJson } from './request';

export function wellnessUrl(athleteId: string, range: DateRange): string {
  const query = new URLSearchParams({ oldest: range.from, newest: range.to });
  return `${INTERVALS_BASE_URL}/api/v1/athlete/${encodeURIComponent(athleteId)}/wellness.json?${query.toString()}`;
}

// `id` is the local day ("2026-10-22"). A field is absent when nothing filled it: the Garmin synchronisation for
// wellness is a switch in intervals.icu itself.
interface IntervalsWellness {
  id?: string;
  restingHR?: number;
  hrv?: number;
  // The other formula, which an Apple Watch gives. Only counted (countIntervalsWellness), never used as `hrv`.
  hrvSDNN?: number;
  weight?: number;
  sleepSecs?: number;
  sleepScore?: number;
}

// A value outside what a body can do is a glitch of the source, not a night: it is dropped on its own and the rest of
// the day stays.
function within(n: unknown, min: number, max: number): number | undefined {
  return typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max ? n : undefined;
}

export function mapIntervalsWellnessRecord(raw: IntervalsWellness): RecoveryMetric | undefined {
  if (!raw || typeof raw.id !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.id)) return undefined;
  const restingHeartRate = within(raw.restingHR, 25, 150);
  const hrv = within(raw.hrv, 1, 400);
  const sleepScore = within(raw.sleepScore, 0, 100);
  const sleepSecs = within(raw.sleepSecs, 600, 20 * 3600);
  if (restingHeartRate === undefined && hrv === undefined && sleepScore === undefined && sleepSecs === undefined) return undefined;
  const metric: RecoveryMetric = {
    id: `${INTERVALS_ADAPTER_ID}:${raw.id}`,
    date: raw.id,
    // The record does not say who measured it (a watch, or a value typed in at intervals.icu), so it is "import", not
    // "garmin".
    source: 'import',
  };
  if (restingHeartRate !== undefined) metric.restingHeartRate = Math.round(restingHeartRate);
  if (hrv !== undefined) metric.hrv = Math.round(hrv * 10) / 10;
  if (sleepScore !== undefined) metric.sleepScore = Math.round(sleepScore);
  if (sleepSecs !== undefined) metric.sleepMinutes = Math.round(sleepSecs / 60);
  return metric;
}

export function mapIntervalsWellness(raw: unknown): RecoveryMetric[] {
  if (!Array.isArray(raw)) throw new IntervalsError('response', MESSAGES.response);
  const byDate = new Map<string, RecoveryMetric>();
  for (const item of raw) {
    const mapped = mapIntervalsWellnessRecord(item as IntervalsWellness);
    if (mapped) byDate.set(mapped.date, mapped);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export async function fetchIntervalsWellness(
  connection: IntervalsConnection,
  range: DateRange,
  options: FetchOptions = {},
): Promise<RecoveryMetric[]> {
  return mapIntervalsWellness(await getJson(connection, (id) => wellnessUrl(id, range), options));
}

/** How many days have a value the app could read, per kind. Only for "Koppeling nakijken". */
function countIntervalsWellness(raw: unknown): WellnessSeen {
  if (!Array.isArray(raw)) throw new IntervalsError('response', MESSAGES.response);
  const seen: WellnessSeen = { sleep: 0, restingHeartRate: 0, hrv: 0, hrvSdnn: 0, weight: 0 };
  for (const item of raw as (IntervalsWellness | null)[]) {
    if (!item || typeof item !== 'object') continue;
    const day = mapIntervalsWellnessRecord(item);
    if (day?.sleepMinutes !== undefined) seen.sleep++;
    if (day?.restingHeartRate !== undefined) seen.restingHeartRate++;
    if (day?.hrv !== undefined) seen.hrv++;
    if (within(item.hrvSDNN, 1, 400) !== undefined) seen.hrvSdnn++;
    if (within(item.weight, 25, 300) !== undefined) seen.weight++;
  }
  return seen;
}

export async function fetchIntervalsWellnessSeen(connection: IntervalsConnection, range: DateRange, options: FetchOptions = {}): Promise<WellnessSeen> {
  return countIntervalsWellness(await getJson(connection, (id) => wellnessUrl(id, range), options));
}
