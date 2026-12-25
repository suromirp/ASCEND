import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActivityStreamsRepo, wipeAllData } from '../core/database';
import { streamsForLogs } from './testStreams';
import { packStreams } from '../../engine/integrations/streamPack';
import type { SessionLog } from '../../models/training';

// Made up: two tests of 7 km in 40 minutes; only the first has a stored series.
const log = (id: string) => ({ id, completedDate: '2026-11-10', cardioData: { distanceKm: 7, durationMinutes: 40 }, durationMinutes: 40 }) as unknown as SessionLog;
const timeSec = Array.from({ length: 60 }, (_, i) => i * 40);
const set = { timeSec, heartRate: timeSec.map(() => 170) };

describe('reading the series of your tests', () => {
  beforeEach(async () => {
    await wipeAllData();
    await ActivityStreamsRepo.put(packStreams(set, { logId: 'a', externalId: 'bron:a', fetchedAt: '2026-11-10T09:00:00.000Z', wholeKm: 7, wholeMinutes: 40 })!);
  });
  afterEach(() => vi.restoreAllMocks());

  it('everything read: a test without a kept series is also read', async () => {
    const r = await streamsForLogs([log('a'), log('b')]);
    expect(r.complete).toBe(true);
    expect([...r.map.keys()]).toEqual(['a']);
  });

  it('not read in time: not complete, so no proposal', async () => {
    vi.spyOn(ActivityStreamsRepo, 'get').mockImplementation(() => new Promise(() => {}));
    const r = await streamsForLogs([log('a')], 20);
    expect(r.complete).toBe(false);
  });

  it('a series that cannot be read: not complete', async () => {
    vi.spyOn(ActivityStreamsRepo, 'get').mockRejectedValue(new Error('kapot'));
    const r = await streamsForLogs([log('a'), log('b')]);
    expect(r.complete).toBe(false);
    expect(r.map.size).toBe(0);
  });
});
