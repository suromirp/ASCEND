import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ActivityStreamsRepo, SessionLogsRepo, SettingsRepo, wipeAllData } from '../core/database';
import { hasLeftoverDetail, runClimb } from '../../engine/running/runClimb';
import { getWatchState, saveConnection } from '../integrations/externalActivities';
import { applyAlignments, restoreAlignments } from '../integrations/watchAlign';
import { attachActivityDetail, ensureRunDetail, forgetFailures } from './activityDetail';
import { createActivityFileAdapter, readActivityFile } from '../../integrations/activityFile/fileAdapter';
import type { SessionLog } from '../../models/training';
import { fitRun } from '../../test/fitTestKit';

const DAY = '2026-06-06';
const handLog: SessionLog = {
  id: 'l1', templateId: 'tpl_easy_run', type: 'cardio', sport: 'running', completedDate: DAY, completedAt: `${DAY}T19:00:00.000Z`, variant: 'full', durationMinutes: 35, source: 'manual',
  rpe: 4, notes: 'Rustig', cardioData: { durationMinutes: 35, distanceKm: 5, source: 'manual' },
};
const none = vi.fn(async () => new Response('{}', { status: 500 })) as unknown as typeof fetch;
const stored = async () => (await SessionLogsRepo.getAll())[0];
const attach = async (file: Awaited<ReturnType<typeof readActivityFile>>) =>
  attachActivityDetail(file.activity, { adapter: createActivityFileAdapter(file), fetchImpl: none, weatherFetchImpl: none, today: DAY });

describe('a file on a training typed in by hand', () => {
  beforeEach(async () => {
    await wipeAllData();
    forgetFailures();
    vi.mocked(none).mockClear();
    await SessionLogsRepo.put(handLog);
  });

  it('gives its numbers, kilometres and series, and your own come back', async () => {
    const file = await readActivityFile(fitRun());
    await applyAlignments([{ logId: 'l1', activity: file.activity }]);
    expect(await attach(file)).toBe('attached');
    const log = await stored();
    expect(log).toMatchObject({ durationMinutes: 30, rpe: 4, notes: 'Rustig', externalId: file.activity.externalId, cardioData: { distanceKm: 4.5, avgHeartRate: 140, source: 'import' } });
    expect(log.runDetail?.wholeKm).toBe(4.5);
    expect(log.detail?.slices.length).toBeGreaterThan(0);
    const streams = await ActivityStreamsRepo.get('l1');
    expect(streams?.sampleCount).toBeGreaterThan(1000);
    // The track is never kept.
    expect(JSON.stringify([log, Object.keys(streams!.series)])).not.toMatch(/position|"lat"|"lon"/);

    await restoreAlignments(['l1']);
    // The first proposal of the watch is still open: a file answers nothing there.
    expect(await getWatchState()).toMatchObject({ alignResolved: false, alignDeclined: [file.activity.externalId] });
    const back = await stored();
    expect([hasLeftoverDetail(back), runClimb(back)]).toEqual([true, undefined]);
    expect(back).toMatchObject({ durationMinutes: 35, rpe: 4, cardioData: { durationMinutes: 35, distanceKm: 5 } });
    expect(back.externalId).toBeUndefined();
    expect(back.cardioData?.avgHeartRate).toBeUndefined();
  });

  it('never asks intervals.icu about it, also not later without stored series', async () => {
    await saveConnection({ athleteId: 'i12345', apiKey: 'made-up-key-0123' });
    await SettingsRepo.set({ ...(await SettingsRepo.get()), keepStreams: false });
    const file = await readActivityFile(fitRun());
    await SessionLogsRepo.put({ ...handLog, externalId: file.activity.externalId, source: 'import', durationMinutes: 30, cardioData: { durationMinutes: 30, distanceKm: 4.5, source: 'import' } });
    expect(await ensureRunDetail('l1', { fetchImpl: none, today: DAY })).toBe('no-link');
    expect((await stored()).runDetailTried).toBeUndefined();
    // The same file once more fills in what was missing.
    expect(await attach(file)).toBe('attached');
    expect(await ActivityStreamsRepo.get('l1')).toBeUndefined();
    expect(await ensureRunDetail('l1', { fetchImpl: none, today: DAY })).toBe('ready');
    expect(vi.mocked(none).mock.calls.filter((c) => String(c[0]).includes('intervals.icu'))).toEqual([]);
  });

  it('makes the kilometres again from the stored series, without a connection', async () => {
    const file = await readActivityFile(fitRun());
    await applyAlignments([{ logId: 'l1', activity: file.activity }]);
    await attach(file);
    const { runDetail: _gone, ...rest } = await stored();
    void _gone;
    await SessionLogsRepo.put(rest);
    expect(await ensureRunDetail('l1', { fetchImpl: none, today: DAY })).toBe('added');
    expect((await stored()).runDetail?.wholeKm).toBe(4.5);
  });

  it('has the series before the weather answers, so closing the app loses nothing', async () => {
    const file = await readActivityFile(fitRun());
    await applyAlignments([{ logId: 'l1', activity: file.activity }]);
    let answer = () => undefined as void;
    const slow = vi.fn(() => new Promise<Response>((resolve) => { answer = () => resolve(new Response('{}', { status: 500 })); })) as unknown as typeof fetch;
    const work = attachActivityDetail(file.activity, { adapter: createActivityFileAdapter(file), fetchImpl: slow, weatherFetchImpl: slow, today: DAY });
    await vi.waitFor(() => expect(slow).toHaveBeenCalled());
    expect((await stored()).runDetail).toBeUndefined();
    expect((await ActivityStreamsRepo.get('l1'))?.sampleCount).toBeGreaterThan(1000);
    answer();
    expect(await work).toBe('attached');
  });

  it('makes everything from the stored series when the app closed before the rest was there', async () => {
    const file = await readActivityFile(fitRun());
    await applyAlignments([{ logId: 'l1', activity: file.activity }]);
    await attach(file);
    const { runDetail: _run, detail: _detail, ...rest } = await stored();
    void [_run, _detail];
    await SessionLogsRepo.put(rest);
    expect(await ensureRunDetail('l1', { fetchImpl: none, weatherFetchImpl: none, today: DAY })).toBe('added');
    expect((await stored()).runDetail?.wholeKm).toBe(4.5);
    expect((await stored()).detail?.slices.length).toBeGreaterThan(0);
  });
});
