import { describe, expect, it } from 'vitest';
import { archiveToClear, isBackupOnly, morningsForBackup, morningsToPutBack, planRetire, resolveMorningBackup } from './morningBackup';
import type { RecoveryMetric } from '../../models/metrics';

const m = (date: string, extra: Partial<RecoveryMetric> = {}): RecoveryMetric => ({ id: `intervals.icu:${date}`, date, source: 'import', ...extra });

describe('morning numbers in the back-up', () => {
  it('is on by default, off only if you turn it off', () => {
    expect(resolveMorningBackup(undefined)).toBe(true);
    expect(resolveMorningBackup({})).toBe(true);
    expect(resolveMorningBackup({ morningInBackup: false })).toBe(false);
  });

  it('takes only date, resting heart rate, HRV, sleep duration and sleep score', () => {
    const out = morningsForBackup([m('2026-10-20', { restingHeartRate: 52, hrv: 61.5, sleepMinutes: 430, sleepScore: 81, bodyBattery: 70, stress: 20 })]);
    expect(out).toEqual([{ id: 'intervals.icu:2026-10-20', date: '2026-10-20', source: 'import', restingHeartRate: 52, hrv: 61.5, sleepMinutes: 430, sleepScore: 81 }]);
  });

  it('leaves out a morning without one of the four numbers and sorts by date', () => {
    const out = morningsForBackup([m('2026-10-21', { hrv: 50 }), m('2026-10-19', { bodyBattery: 40 }), m('2026-10-20', { sleepMinutes: 400 })]);
    expect(out.map((r) => r.date)).toEqual(['2026-10-20', '2026-10-21']);
  });
});

describe('a morning that leaves the cache (retire)', () => {
  it('recognises a morning that already has only the back-up fields', () => {
    expect(isBackupOnly(m('2026-10-20', { restingHeartRate: 52, hrv: 61 }))).toBe(true);
    expect(isBackupOnly(m('2026-10-20', { restingHeartRate: 52, bodyBattery: 70 }))).toBe(false);
    expect(isBackupOnly(m('2026-10-20', { restingHeartRate: 52, stress: undefined }))).toBe(true);
  });

  it('skips a morning that already has only the back-up fields, and writes nothing twice', () => {
    const plan = planRetire([m('2026-10-20', { restingHeartRate: 52 }), m('2026-10-21', { hrv: 50, bodyBattery: 40 })], true);
    expect(plan.remove).toEqual([]);
    expect(plan.put).toEqual([{ id: 'intervals.icu:2026-10-21', date: '2026-10-21', source: 'import', hrv: 50 }]);
  });

  it('removes a morning without one of the four numbers completely', () => {
    const plan = planRetire([m('2026-10-19', { bodyBattery: 40 })], true);
    expect(plan).toEqual({ remove: ['intervals.icu:2026-10-19'], put: [] });
  });

  it('removes everything if the mornings do not go into the back-up, also what was already bare', () => {
    const plan = planRetire([m('2026-10-20', { restingHeartRate: 52 }), m('2026-10-21', { hrv: 50, bodyBattery: 40 })], false);
    expect(plan).toEqual({ remove: ['intervals.icu:2026-10-20', 'intervals.icu:2026-10-21'], put: [] });
  });

  it('cleaning up a second time does nothing more', () => {
    const first = planRetire([m('2026-10-21', { hrv: 50, bodyBattery: 40 })], true);
    expect(planRetire(first.put, true)).toEqual({ remove: [], put: [] });
  });
});

describe('what turning off cleans up', () => {
  const hand: RecoveryMetric = { id: 'hand-1', date: '2025-01-18', source: 'manual', restingHeartRate: 50 };
  const old = m('2025-09-26', { restingHeartRate: 49 });
  const edge = m('2025-09-27', { hrv: 51 });
  const records = [m('2026-10-20', { restingHeartRate: 52 }), hand, m('2026-10-21', { hrv: 50 }), old, edge];
  const today = '2026-11-01';

  it('without a connection: all fetched mornings, never what you filled in yourself', () => {
    expect(archiveToClear(records, { connected: false, fetchedPrefix: 'intervals.icu:', today }).map((r) => r.id)).toEqual([
      'intervals.icu:2026-10-20', 'intervals.icu:2026-10-21', 'intervals.icu:2025-09-26', 'intervals.icu:2025-09-27',
    ]);
  });

  it('with a connection: only what is older than 400 days, because that goes away at the next fetch', () => {
    // `edge` is exactly 400 days before `today` and stays, as in syncWellness.
    expect(archiveToClear(records, { connected: true, fetchedPrefix: 'intervals.icu:', today }).map((r) => r.id)).toEqual(['intervals.icu:2025-09-26']);
  });

  it('a morning without a source from an old file is never included: it was not fetched', () => {
    const fromFile: RecoveryMetric[] = [
      { id: 'import:2025-01-10', date: '2025-01-10', source: 'import', hrv: 66 },
      { id: 'import:2026-10-20', date: '2026-10-20', source: 'import', restingHeartRate: 58 },
    ];
    const all = [...records, ...fromFile];
    for (const connected of [false, true]) {
      expect(archiveToClear(all, { connected, fetchedPrefix: 'intervals.icu:', today })).toEqual(archiveToClear(records, { connected, fetchedPrefix: 'intervals.icu:', today }));
    }
  });

  it('with a connection and nothing old: nothing', () => {
    expect(archiveToClear([m('2026-10-20', { hrv: 50 })], { connected: true, fetchedPrefix: 'intervals.icu:', today })).toEqual([]);
  });

  it('Ongedaan maken only puts back what is not there now', () => {
    const removed = [m('2026-10-20', { restingHeartRate: 52 }), m('2026-10-21', { hrv: 50 })];
    const now = [m('2026-10-21', { hrv: 55 })];
    expect(morningsToPutBack(removed, now).map((r) => r.id)).toEqual(['intervals.icu:2026-10-20']);
  });
});
