import { describe, expect, it } from 'vitest';
import { buildActivityDetail } from '../history/activityDetail';
import { ELEVATION_COUNTER } from '../route/elevation';
import { buildRunDetail } from './detail/buildRunDetail';
import { trimLog, undoTrim } from '../history/trimLog';
import { kmPieces } from './zone2Pieces';
import { ZONE2_RULES as R } from './zone2Rules';
import { runLog } from '../../test/fixtures/runLogs';
import { makeStreams } from '../../test/fixtures/runStreams';
import { migrateLogDetail, migrateLogRunDetail } from '../../storage/core/migrations';
import type { RunDetail, RunKm } from '../../models/runDetail';
import type { SessionLog } from '../../models/training';

// The counter mark on a log (2026-11-12-climbing-counter-on-log.md). Made up series only.

const spec = { minutes: 40, pace: 330, hr: 145, seed: 3 };
const streams = makeStreams(spec);

describe('the mark of the counter on a new log', () => {
  it('is on a new profile and on new kilometres', () => {
    expect(ELEVATION_COUNTER).toBe(2);
    expect(buildActivityDetail(streams, { source: 'garmin' })!.counter).toBe(2);
    expect(buildRunDetail(streams, { logKm: 7.3, logMinutes: 40, builtAt: '2026-11-12T10:00:00.000Z' })!.counter).toBe(2);
  });

  it('comes on kilometres that are recalculated after a change at the source', () => {
    // The same path as storage/history/activityDetail.ts: other totals, so build again.
    const again = buildRunDetail(streams, { logKm: 7.1, logMinutes: 39, builtAt: '2026-11-13T10:00:00.000Z' })!;
    expect(again.counter).toBe(2);
  });

  it('comes on the profile after shortening, and the old profile comes back without a mark', () => {
    const log = runLog({ id: 'cut', date: '2026-10-10', spec });
    // A log from before the counter: the profile has no mark.
    const { counter: _c, ...oldDetail } = log.detail!;
    void _c;
    const old: SessionLog = { ...log, detail: oldDetail };
    const cut = trimLog(old, streams, 120, 2000, new Date('2026-11-12T10:00:00.000Z'))!;
    expect(cut.detail!.counter).toBe(2);
    expect(cut.trim!.original.detail).toEqual(oldDetail);
    const back = undoTrim(cut);
    expect(back.detail).toEqual(oldDetail);
    expect('counter' in back.detail!).toBe(false);
  });
});

describe('flat near zone 2: the limit belongs to the count', () => {
  const km = (i: number, over: Partial<RunKm> = {}): RunKm => ({ index: i + 1, startM: i * 1000, endM: (i + 1) * 1000, distanceM: 1000, sec: 330, paceSecKm: 330, gapSecKm: 320, hrAvg: 140, gainM: 0, lossM: 0, ...over }) as RunKm;
  // Six km with 7 m up and 7 m down each: above the old limit of 5, below the new one of 10.
  const kms = [0, 1, 2, 3, 4, 5].map((i) => km(i, { gainM: 7, lossM: 7 }));

  it('has the two limits', () => {
    expect(R.flatMetresPerKm).toBe(5);
    expect(R.flatMetresPerKmCounted).toBe(10);
  });

  it('an old log (without mark) counts with 5 m: 7 m per km is not flat, the corrected pace applies', () => {
    const pieces = kmPieces({ kms });
    expect(pieces).toHaveLength(1);
    expect(pieces[0].flat).toBe(false);
    expect(pieces[0].paceSecKm).toBe(320);
  });

  it('a new log (mark 2) counts with 10 m: 7 m per km is flat, the real pace applies', () => {
    const pieces = kmPieces({ kms, counter: 2 });
    expect(pieces).toHaveLength(1);
    expect(pieces[0].flat).toBe(true);
    expect(pieces[0].paceSecKm).toBe(330);
  });

  it('a new log with 10 m or more per km is not flat with the new limit either', () => {
    const steep = kms.map((k) => ({ ...k, gainM: 10, lossM: 10 }));
    expect(kmPieces({ kms: steep, counter: 2 })[0].flat).toBe(false);
  });

  it('a mark the app does not know gets the strictest limit (5 m), like a log without mark', () => {
    const odd = { kms, counter: 7 } as unknown as Pick<RunDetail, 'kms' | 'counter'>;
    expect(kmPieces(odd)[0].flat).toBe(false);
  });
});

describe('the mark in a backup: there and back', () => {
  const fresh = runLog({ id: 'new', date: '2026-11-12', spec });
  const rd = buildRunDetail(streams, { logKm: 7.3, logMinutes: 40, builtAt: '2026-11-12T10:00:00.000Z' })!;
  const read = (log: SessionLog): SessionLog => migrateLogRunDetail(migrateLogDetail(JSON.parse(JSON.stringify(log)) as SessionLog));

  it('a new log keeps the mark on profile and kilometres', () => {
    const back = read({ ...fresh, runDetail: rd });
    expect(back.detail).toEqual(fresh.detail);
    expect(back.detail!.counter).toBe(2);
    expect(back.runDetail).toEqual(rd);
    expect(back.runDetail!.counter).toBe(2);
  });

  it('an old backup without mark stays importable and gets none', () => {
    const { counter: _a, ...oldDetail } = fresh.detail!;
    const { counter: _b, ...oldRd } = rd;
    void _a;
    void _b;
    const back = read({ ...fresh, detail: oldDetail, runDetail: oldRd });
    expect(back.detail).toEqual(oldDetail);
    expect('counter' in back.detail!).toBe(false);
    expect(back.runDetail).toEqual(oldRd);
    expect('counter' in back.runDetail!).toBe(false);
  });

  it('a mark in the profile that is not 2 is not kept; the rest of the profile is', () => {
    const odd = { ...fresh, detail: { ...fresh.detail!, counter: 'x' } } as unknown as SessionLog;
    const back = read(odd);
    expect(back.detail!.slices).toEqual(fresh.detail!.slices);
    expect('counter' in back.detail!).toBe(false);
  });
});
