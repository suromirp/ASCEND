// Asks the source once what came through, for "Koppeling nakijken". Stores nothing and changes nothing. Every request
// stands on its own: one that fails becomes "not read" on its own row. What is switched off is not asked for.

import { INTERVALS_ADAPTER_ID, IntervalsError } from '../../integrations/intervals/connection';
import { createIntervalsIcuAdapter } from '../../integrations/intervals/adapter';
import type { FetchOptions } from '../../integrations/intervals/request';
import type { DataSourceAdapter } from '../../integrations/types';
import type { ExternalActivity } from '../../engine/integrations/activityImport/externalActivity';
import { linkCheck, type Found, type LastRunSeen, type LinkRow, type WellnessSeen } from '../../engine/integrations/linkCheck';
import type { WatchBrand } from '../../engine/integrations/watchBrand';
import { wellnessWanted } from '../../engine/integrations/watchUse';
import { addDays, todayISO } from '../../utils/dates';
import { withTimeout } from '../../utils/withTimeout';
import { getConnection, getWatchState } from './externalActivities';
import { getWatchWorkoutState } from './watchWorkouts';

const CHECK_DAYS = 14;
/** At most three parts wait after each other, so the whole stays under the limit of the button. */
const PART_LIMIT_MS = 18_000;
const NOTHING_SEEN: WellnessSeen = { sleep: 0, restingHeartRate: 0, hrv: 0, hrvSdnn: 0, weight: 0 };

async function find<T>(work: () => Promise<T>): Promise<Found<T>> {
  try {
    return { status: 'ok', value: await withTimeout(work(), PART_LIMIT_MS) };
  } catch (err) {
    return { status: 'failed', ...(err instanceof IntervalsError ? { why: err.message } : {}) };
  }
}

/** A source that cannot answer counts as a failed request, never as nothing there. */
async function must<T>(answer: Promise<T | undefined> | undefined): Promise<T> {
  const value = await answer;
  if (value === undefined) throw new Error('no answer');
  return value;
}

/** Each request leaves only after the one before it has settled, so none leaves once its part was given up. */
async function readRun(adapter: DataSourceAdapter, run: ExternalActivity): Promise<Found<LastRunSeen>> {
  // Without a list of series the adapter asks nothing, and nothing asked is not the same as nothing there.
  const { streamsAvailable } = run;
  if (!streamsAvailable) return { status: 'failed' };
  const read = await find(async () => ({ streams: await adapter.fetchActivityStreams?.(run) }));
  if (read.status === 'failed') return read;
  const { streams } = read.value;
  const laps = await find(async () => (await adapter.fetchActivityLaps?.(run, streams?.timeSec)) ?? []);
  return {
    status: 'ok',
    value: {
      day: run.start.slice(0, 10),
      timeSec: streamsAvailable.includes('time') ? streams?.timeSec : undefined,
      heartRate: streams?.heartRate,
      speedMs: streams?.speedMs,
      laps: laps.status === 'ok' ? { status: 'ok', value: laps.value.map((l) => ({ distanceM: l.source?.distanceM })) } : laps,
    },
  };
}

function newest(list: readonly ExternalActivity[], kind: ExternalActivity['kind']): ExternalActivity | undefined {
  return list
    .filter((a) => a.kind === kind && a.externalId.startsWith(`${INTERVALS_ADAPTER_ID}:`))
    .reduce<ExternalActivity | undefined>((last, a) => (!last || a.start > last.start ? a : last), undefined);
}

export interface LinkCheckResult {
  rows: LinkRow[];
  /** Why something could not be read, in the words of the source: a refused key, no connection. */
  problem?: string;
}

/** Undefined without a link. Throws only when the storage of this device cannot be read. */
export async function checkWatchLink(options: FetchOptions & { brand: WatchBrand; today?: string }): Promise<LinkCheckResult | undefined> {
  const connection = await getConnection();
  if (!connection) return undefined;
  const { use } = await getWatchState();
  const workouts = await getWatchWorkoutState();
  const today = options.today ?? todayISO();
  const range = { from: addDays(today, -(CHECK_DAYS - 1)), to: addDays(today, 1) };
  const adapter = createIntervalsIcuAdapter(connection, { fetchImpl: options.fetchImpl });

  const [counted, wellness] = await Promise.all([
    use.activities ? find(() => must(adapter.fetchExternalActivitiesCounted?.(range))) : undefined,
    wellnessWanted(use) ? find(() => must(adapter.fetchWellnessSeen?.({ from: range.from, to: today }))) : undefined,
  ]);

  const list = counted?.status === 'ok' ? counted.value.activities : [];
  const run = newest(list, 'run') ?? newest(list, 'hike');
  const lastRun = run && use.details ? await readRun(adapter, run) : undefined;
  const laps = lastRun?.status === 'ok' ? lastRun.value.laps : undefined;
  const problem = [counted, wellness, lastRun, laps].map((f) => (f?.status === 'failed' ? f.why : undefined)).find((why) => why !== undefined);

  const rows = linkCheck({
    brand: options.brand,
    use,
    sent: workouts.enabled ? Object.values(workouts.items).filter((i) => i.date >= today).length : undefined,
    sendFailed: !!workouts.lastError,
    activities: counted?.status === 'ok'
      ? { status: 'ok', value: { count: counted.value.activities.length, emptyStubs: counted.value.dropped.noStart } }
      : { status: 'failed' },
    lastRun,
    wellness: wellness ?? { status: 'ok', value: NOTHING_SEEN },
  });
  return { rows, problem };
}
