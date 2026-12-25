import { describe, it, expect, beforeEach, vi } from 'vitest';
import { RecoveryMetricsRepo, wipeAllData } from '../core/database';
import { clearConnection, onWatchChange, saveConnection, syncWatchActivities } from '../integrations/externalActivities';
import { archivedMornings, clearArchivedMornings, putBackMornings } from './morningArchive';
import { clearWellness, getRecoveryMetrics } from '../integrations/wellness';
import type { RecoveryMetric } from '../../models/metrics';
import { addDays, todayISO } from '../../utils/dates';

// Made-up data and a made-up fetch.
const KEY = 'nep-sleutel-0000';
const ATHLETE = 'i99999';
const night = () => ({ id: todayISO(), restingHR: 54, hrv: 47, sleepSecs: 25200, sleepScore: 78 });
const fakeFetch = () => vi.fn(async (url: string) => new Response(JSON.stringify(String(url).includes('/wellness') ? [night()] : []), { status: 200 })) as unknown as typeof fetch;
const hand = (): RecoveryMetric => ({ id: 'hand-1', date: addDays(todayISO(), -3), restingHeartRate: 50, source: 'manual' });

describe('the archive of mornings', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('stays after disconnecting, and is only removed when you turn the setting off without a connection', async () => {
    await saveConnection({ athleteId: ATHLETE, apiKey: KEY });
    await syncWatchActivities({ fetchImpl: fakeFetch() });
    await RecoveryMetricsRepo.putAll([hand()]);
    await clearConnection();
    const found = await archivedMornings();
    expect(found).toEqual({ linked: false, list: [expect.objectContaining({ date: todayISO() })] });
    await clearArchivedMornings(found.list);
    expect((await getRecoveryMetrics()).map((r) => r.id)).toEqual(['hand-1']);
  });

  it('with a connection only what is older than 400 days, because the next fetch removes that', async () => {
    const old = addDays(todayISO(), -450);
    await saveConnection({ athleteId: ATHLETE, apiKey: KEY });
    await syncWatchActivities({ fetchImpl: fakeFetch() });
    await RecoveryMetricsRepo.putAll([{ id: `intervals.icu:${old}`, date: old, source: 'import', restingHeartRate: 49 }]);
    const found = await archivedMornings();
    expect(found.linked).toBe(true);
    expect(found.list.map((r) => r.date)).toEqual([old]);
  });

  it('cleans everything at once, with deleteMany, and reports it to Vandaag', async () => {
    const a: RecoveryMetric = { id: `intervals.icu:${todayISO()}`, date: todayISO(), source: 'import', hrv: 47 };
    const b: RecoveryMetric = { id: `intervals.icu:${addDays(todayISO(), -1)}`, date: addDays(todayISO(), -1), source: 'import', hrv: 45 };
    await RecoveryMetricsRepo.putAll([a, b, hand()]);
    const many = vi.spyOn(RecoveryMetricsRepo, 'deleteMany');
    const one = vi.spyOn(RecoveryMetricsRepo, 'delete');
    const listener = vi.fn();
    const stop = onWatchChange(listener);
    await clearArchivedMornings([a, b]);
    stop();
    expect(many).toHaveBeenCalledTimes(1);
    expect(one).not.toHaveBeenCalled();
    expect(listener).toHaveBeenCalledTimes(1);
    many.mockRestore();
    one.mockRestore();
    expect((await getRecoveryMetrics()).map((r) => r.id)).toEqual(['hand-1']);
  });

  it('deleteMany leaves everything in place on an error', async () => {
    const a: RecoveryMetric = { id: `intervals.icu:${todayISO()}`, date: todayISO(), source: 'import', hrv: 47 };
    await RecoveryMetricsRepo.putAll([a, hand()]);
    // An invalid key halfway aborts the whole transaction.
    await expect(RecoveryMetricsRepo.deleteMany([a.id, null as unknown as string])).rejects.toBeTruthy();
    expect((await getRecoveryMetrics()).map((r) => r.id).sort()).toEqual(['hand-1', a.id].sort());
  });

  it('Ongedaan maken puts the cleaned mornings back, exactly as they were, and skips what is already there', async () => {
    const kept: RecoveryMetric = { id: `intervals.icu:${todayISO()}`, date: todayISO(), source: 'import', restingHeartRate: 54, hrv: 47 };
    const newer: RecoveryMetric = { id: `intervals.icu:${addDays(todayISO(), -1)}`, date: addDays(todayISO(), -1), source: 'import', hrv: 40 };
    await RecoveryMetricsRepo.putAll([kept, newer, hand()]);
    const { list } = await archivedMornings();
    await clearArchivedMornings(list.filter((r) => r.id === kept.id));
    expect(await getRecoveryMetrics()).toHaveLength(2);
    await putBackMornings(list);
    const all = await getRecoveryMetrics();
    expect(all.find((r) => r.id === kept.id)).toEqual(kept);
    expect(all.find((r) => r.id === newer.id)).toEqual(newer);
  });

  it('disconnecting once more leaves a bare morning as it is', async () => {
    const bare: RecoveryMetric = { id: `intervals.icu:${todayISO()}`, date: todayISO(), source: 'import', restingHeartRate: 54 };
    await RecoveryMetricsRepo.putAll([bare]);
    const put = vi.spyOn(RecoveryMetricsRepo, 'putAll');
    const del = vi.spyOn(RecoveryMetricsRepo, 'delete');
    await clearWellness();
    expect(put).not.toHaveBeenCalled();
    expect(del).not.toHaveBeenCalled();
    put.mockRestore();
    del.mockRestore();
    expect(await getRecoveryMetrics()).toEqual([bare]);
  });
});
