// The running settings of intervals.icu: the threshold and maximum it turns percentages into beats with. ASCEND writes
// one thing here, the threshold, and only after "Akkoord" (storage/integrations/watchWorkouts.ts).

import type { IntervalsHrBasis } from '../../engine/integrations/watchHeartRate';
import { INTERVALS_BASE_URL, IntervalsError, MESSAGES, normalizeConnection, type IntervalsConnection } from './connection';
import { type FetchOptions, getJson, writeRequest } from './request';

export function sportSettingsUrl(athleteId: string): string {
  return `${INTERVALS_BASE_URL}/api/v1/athlete/${encodeURIComponent(athleteId)}/sport-settings`;
}

/** The setting that holds "Run", with everything intervals.icu keeps in it. */
export interface RunSetting extends IntervalsHrBasis {
  id?: number;
  /** Another sport than running or walking uses the same threshold, so writing it would change that sport too. */
  shared: boolean;
  /** In beats, as intervals.icu keeps them. */
  hrZones?: number[];
  raw: Record<string, unknown>;
}

const ON_FOOT = /Run$|^Walk$|^Hike$/;

const plainHr = (n: unknown, min: number, max: number): number | undefined =>
  typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max ? Math.round(n) : undefined;

/** A setting for Run alone wins over one that lists more sports. */
export function mapRunSetting(raw: unknown): RunSetting | undefined {
  const list = Array.isArray(raw) ? raw : [];
  const runs = list.filter((x): x is Record<string, unknown> & { types: unknown[] } => !!x && typeof x === 'object' && Array.isArray((x as { types?: unknown }).types) && (x as { types: unknown[] }).types.includes('Run'));
  const pick = runs.find((x) => x.types.length === 1) ?? runs[0];
  if (!pick) return undefined;
  const zones = pick.hr_zones;
  return {
    lthr: plainHr(pick.lthr, 100, 220),
    maxHr: plainHr(pick.max_hr, 120, 230),
    id: typeof pick.id === 'number' && Number.isFinite(pick.id) ? pick.id : undefined,
    shared: pick.types.some((t) => typeof t !== 'string' || !ON_FOOT.test(t)),
    hrZones: Array.isArray(zones) && zones.every((z) => typeof z === 'number') ? (zones as number[]) : undefined,
    raw: pick,
  };
}

/** Throws an IntervalsError; the caller decides what to do without it. */
export async function fetchRunSetting(connection: IntervalsConnection, options: FetchOptions = {}): Promise<RunSetting | undefined> {
  return mapRunSetting(await getJson(connection, sportSettingsUrl, options));
}

/**
 * Writes the threshold and reads it back, because only what intervals.icu holds afterwards counts. The whole setting
 * goes along as it was read, so nothing else in it changes. Without `hrZones` intervals.icu moves its own heart rate
 * zones along with the threshold; with them exactly those come back.
 */
export async function writeRunThreshold(connection: IntervalsConnection, setting: RunSetting, lthr: number | null, options: FetchOptions = {}, hrZones?: number[]): Promise<RunSetting> {
  if (setting.id === undefined) throw new IntervalsError('response', MESSAGES.response);
  const url = `${sportSettingsUrl(normalizeConnection(connection).athleteId)}/${setting.id}?recalcHrZones=${hrZones ? 'false' : 'true'}`;
  await writeRequest(connection, url, 'PUT', { ...setting.raw, lthr, ...(hrZones ? { hr_zones: hrZones } : {}) }, options);
  const after = await fetchRunSetting(connection, options);
  if (!after || after.id !== setting.id || (after.lthr ?? null) !== lthr) throw new IntervalsError('rejected', MESSAGES.rejected);
  return after;
}
