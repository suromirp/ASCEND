import { beforeEach, describe, expect, it } from 'vitest';
import { ActivityStreamsRepo, SessionLogsRepo, wipeAllData } from '../core/database';
import { ensureZone2Pieces, ZONE2_BACKFILL } from './zone2Pieces';
import { addDays } from '../../utils/dates';
import { migrateLogZone2Pieces } from '../core/migrations';
import { packStreams } from '../../engine/integrations/streamPack';
import type { StreamSet } from '../../models/activityDetail';
import type { SessionLog } from '../../models/training';

// Made up: 40 minutes flat at 3 m/s, heart rate 140, one point a second.
function flatRun(): StreamSet {
  const timeSec: number[] = [];
  const distanceM: number[] = [];
  const heartRate: number[] = [];
  const altitudeM: number[] = [];
  for (let t = 0; t < 2400; t++) {
    timeSec.push(t);
    distanceM.push(3 * (t + 1));
    heartRate.push(140 + (t % 3) - 1);
    altitudeM.push(20);
  }
  return { timeSec, distanceM, heartRate, altitudeM };
}

const KM = 7.2;
const MINUTES = 40;
const log = (over: Partial<SessionLog> = {}): SessionLog => ({
  id: 'log_z',
  templateId: 'tpl_easy_run',
  type: 'cardio',
  sport: 'running',
  completedDate: '2026-11-05',
  completedAt: '2026-11-05T08:00:00.000Z',
  variant: 'custom',
  durationMinutes: MINUTES,
  source: 'garmin',
  externalId: 'bron:z',
  cardioData: { durationMinutes: MINUTES, distanceKm: KM, avgHeartRate: 140, environment: 'outdoor', source: 'garmin' },
  ...over,
});

describe('stable stretches on the log', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('puts them once on an older run with a kept series and touches no measured number', async () => {
    await SessionLogsRepo.put(log());
    await ActivityStreamsRepo.put(packStreams(flatRun(), { logId: 'log_z', externalId: 'bron:z', fetchedAt: '2026-11-05T09:00:00.000Z', wholeKm: KM, wholeMinutes: MINUTES })!);
    expect(await ensureZone2Pieces({ today: '2026-11-09' })).toBe(true);
    const after = (await SessionLogsRepo.getAll())[0];
    expect(after.zone2Pieces?.pieces).toHaveLength(1);
    expect({ ...after, zone2Pieces: undefined }).toEqual({ ...log(), zone2Pieces: undefined });
    // A second time: nothing added, nothing overwritten.
    expect(await ensureZone2Pieces({ today: '2026-11-09' })).toBe(false);
    expect((await SessionLogsRepo.getAll())[0].zone2Pieces).toEqual(after.zone2Pieces);
  });

  it('never overwrites an existing field for the same totals', async () => {
    const kept = { version: 1 as const, wholeKm: KM, wholeMinutes: MINUTES, builtAt: 'eerder', pieces: [] };
    await SessionLogsRepo.put(log({ zone2Pieces: kept }));
    await ActivityStreamsRepo.put(packStreams(flatRun(), { logId: 'log_z', externalId: 'bron:z', fetchedAt: '2026-11-05T09:00:00.000Z', wholeKm: KM, wholeMinutes: MINUTES })!);
    expect(await ensureZone2Pieces({ today: '2026-11-09' })).toBe(false);
    expect((await SessionLogsRepo.getAll())[0].zone2Pieces).toEqual(kept);
  });

  it('not on a treadmill and not without a kept series', async () => {
    await SessionLogsRepo.put(log({ cardioData: { durationMinutes: MINUTES, distanceKm: KM, environment: 'treadmill', source: 'garmin' } }));
    await ActivityStreamsRepo.put(packStreams(flatRun(), { logId: 'log_z', externalId: 'bron:z', fetchedAt: '2026-11-05T09:00:00.000Z', wholeKm: KM, wholeMinutes: MINUTES })!);
    expect(await ensureZone2Pieces({ today: '2026-11-09' })).toBe(false);
    await wipeAllData();
    await SessionLogsRepo.put(log());
    expect(await ensureZone2Pieces({ today: '2026-11-09' })).toBe(false);
  });
});

describe('the limit on opening', () => {
  beforeEach(async () => {
    await wipeAllData();
  });
  const TODAY = '2026-11-09';
  // A short series per log is enough: "no piece" is a result that is added too.
  const short = (): StreamSet => {
    const set = flatRun();
    return { timeSec: set.timeSec.slice(0, 120), distanceM: set.distanceM!.slice(0, 120), heartRate: set.heartRate!.slice(0, 120), altitudeM: set.altitudeM!.slice(0, 120) };
  };
  async function many(n: number, firstDate = '2026-11-08') {
    for (let i = 0; i < n; i++) {
      const id = `log_${String(i).padStart(2, '0')}`;
      await SessionLogsRepo.put(log({ id, externalId: `bron:${id}`, completedDate: addDays(firstDate, -i) }));
      await ActivityStreamsRepo.put(packStreams(short(), { logId: id, externalId: `bron:${id}`, fetchedAt: '2026-11-08T09:00:00.000Z', wholeKm: KM, wholeMinutes: MINUTES })!);
    }
  }
  const withPieces = async () => (await SessionLogsRepo.getAll()).filter((l) => l.zone2Pieces).map((l) => l.id).sort();

  it('stops after the maximum number of runs, newest first; the rest follows at the next opening', async () => {
    await many(25);
    expect(await ensureZone2Pieces({ today: TODAY })).toBe(true);
    const first = await withPieces();
    expect(first).toHaveLength(ZONE2_BACKFILL.maxLogs);
    expect(first).toContain('log_00');
    expect(first).not.toContain('log_24');
    await ensureZone2Pieces({ today: TODAY });
    expect(await withPieces()).toHaveLength(25);
  });

  it('stops when the time is up', async () => {
    await many(5);
    let t = 0;
    await ensureZone2Pieces({ today: TODAY, now: () => (t += 2000) });
    // Start at 2000: the first may (4000 minus 2000 within 3 s), the second no more.
    expect((await withPieces()).length).toBeLessThan(5);
    expect((await withPieces()).length).toBeGreaterThanOrEqual(1);
  });

  it('only the window of 12 weeks that the trend reads', async () => {
    await many(1, '2026-07-01');
    expect(await ensureZone2Pieces({ today: TODAY })).toBe(false);
    expect(await withPieces()).toEqual([]);
  });

  it('a series that cannot be read gets a fingerprint and is not calculated again', async () => {
    await SessionLogsRepo.put(log());
    const packed = packStreams(flatRun(), { logId: 'log_z', externalId: 'bron:z', fetchedAt: '2026-11-05T09:00:00.000Z', wholeKm: KM, wholeMinutes: MINUTES })!;
    await ActivityStreamsRepo.put({ ...packed, series: {} });
    expect(await ensureZone2Pieces({ today: TODAY })).toBe(false);
    const after = (await SessionLogsRepo.getAll())[0];
    expect(after.zone2PiecesTried).toBe('7.20|40.00');
    expect(after.zone2Pieces).toBeUndefined();
  });
});

describe('migrateLogZone2Pieces', () => {
  const pieces = { version: 1, wholeKm: KM, wholeMinutes: MINUTES, builtAt: '2026-11-05T09:00:00.000Z', pieces: [{ from: 'stream', startSec: 600, endSec: 2400, sec: 1800, distanceM: 5400, hr: 140, paceSecKm: 333.3, flat: true, gradePct: 0 }] };

  it('leaves a log from before the stretches as it was', () => {
    expect(migrateLogZone2Pieces(log())).toEqual(log());
  });

  it('keeps a whole field and drops a damaged field, with the rest of the log', () => {
    expect(migrateLogZone2Pieces({ ...log(), zone2Pieces: pieces } as SessionLog).zone2Pieces).toEqual(pieces);
    const damaged = migrateLogZone2Pieces({ ...log(), zone2Pieces: { ...pieces, pieces: [{ ...pieces.pieces[0], hr: -1 }] } } as unknown as SessionLog);
    expect('zone2Pieces' in damaged).toBe(false);
    expect(damaged).toEqual(log());
    expect(migrateLogZone2Pieces({ ...log(), zone2PiecesTried: 42 } as unknown as SessionLog)).toEqual(log());
    expect(migrateLogZone2Pieces(log({ zone2PiecesTried: '7.20|40.00' })).zone2PiecesTried).toBe('7.20|40.00');
  });
});
