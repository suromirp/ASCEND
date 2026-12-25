import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RecoveryMetricsRepo, SessionLogsRepo, wipeAllData } from '../core/database';
import { getWatchState, saveConnection, setWatchUse } from './externalActivities';
import { checkWatchLink } from './linkCheck';

const TODAY = '2026-12-22';
// Made up, in the shape an app beside an Apple Watch gives.
const RUN = { id: 'i9', start_date_local: '2026-12-21T18:00:00', type: 'Run', source: 'UPLOAD', device_name: 'Apple Watch', moving_time: 1200, distance: 3200, stream_types: ['time', 'heartrate', 'velocity_smooth'] };
const STREAMS = [{ type: 'time', data: [0, 5, 10] }, { type: 'heartrate', data: [110, 120, 130] }, { type: 'velocity_smooth', data: [2, 2.5, 2.5] }];
const LAPS = { icu_intervals: [{ start_time: 0, end_time: 300, distance: 700 }, { start_time: 300, end_time: 600, distance: 900 }] };
const DAYS = [{ id: '2026-12-21', sleepSecs: 25200, hrvSDNN: 48, restingHR: 52 }];

function source(over: { fail?: string; status?: number; runs?: object[] } = {}) {
  return vi.fn(async (raw: string) => {
    const url = String(raw);
    if (over.fail && url.includes(over.fail)) return new Response('', { status: over.status ?? 500 });
    const body = url.includes('/wellness') ? DAYS : url.includes('/streams') ? STREAMS : url.includes('/intervals') && url.includes('/activity/') ? LAPS : over.runs ?? [RUN];
    return new Response(JSON.stringify(body), { status: 200 });
  });
}
const check = async (fetchImpl: ReturnType<typeof source>) => Object.fromEntries((await checkWatchLink({ brand: 'apple', today: TODAY, fetchImpl: fetchImpl as unknown as typeof fetch }))!.rows.map((r) => [r.id, r.state]));

describe('checking the link', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('without a link asks nothing', async () => {
    const fetchImpl = source();
    expect(await checkWatchLink({ brand: 'apple', fetchImpl: fetchImpl as unknown as typeof fetch })).toBeUndefined();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('reads a run of an Apple Watch per link and stores nothing', async () => {
    await saveConnection({ athleteId: 'i1', apiKey: 'geheim-0123' });
    const before = await getWatchState();
    expect(await check(source())).toEqual({ send: 'off', activities: 'ok', heartRate: 'ok', pace: 'ok', laps: 'ok', sleep: 'ok', restingHeartRate: 'ok', hrv: 'info' });
    expect(await getWatchState()).toEqual(before);
    expect(await SessionLogsRepo.getAll()).toEqual([]);
    expect(await RecoveryMetricsRepo.getAll()).toEqual([]);
  });

  it('one request that fails leaves the others standing', async () => {
    await saveConnection({ athleteId: 'i1', apiKey: 'geheim-0123' });
    expect(await check(source({ fail: '/wellness' }))).toMatchObject({ activities: 'ok', heartRate: 'ok', sleep: 'failed' });
    expect(await check(source({ fail: '/streams' }))).toMatchObject({ activities: 'ok', heartRate: 'failed', sleep: 'ok' });
    expect(await check(source({ fail: '/activities' }))).toMatchObject({ activities: 'failed', sleep: 'ok' });
  });

  it('a refused key is said as a refused key', async () => {
    await saveConnection({ athleteId: 'i1', apiKey: 'geheim-0123' });
    const result = await checkWatchLink({ brand: 'garmin', today: TODAY, fetchImpl: source({ fail: '/', status: 401 }) as unknown as typeof fetch });
    expect(result?.problem).toContain('herkent je API-sleutel niet');
    expect(JSON.stringify(result)).not.toContain('geheim-0123');
  });

  it('looks at the run and not at the walk after it, and does not judge series it was not told about', async () => {
    await saveConnection({ athleteId: 'i1', apiKey: 'geheim-0123' });
    const walk = { ...RUN, id: 'i10', type: 'Walk', start_date_local: '2026-12-22T09:00:00', stream_types: ['time'] };
    expect(await check(source({ runs: [RUN, walk] }))).toMatchObject({ heartRate: 'ok' });
    expect(await check(source({ runs: [{ ...RUN, stream_types: undefined }] }))).toMatchObject({ activities: 'ok', heartRate: 'failed', laps: 'failed' });
  });

  it('what is off is not asked for', async () => {
    await saveConnection({ athleteId: 'i1', apiKey: 'geheim-0123' });
    await setWatchUse({ activities: false, sleep: false, restingHeartRate: false, hrv: false });
    const fetchImpl = source();
    await check(fetchImpl);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
