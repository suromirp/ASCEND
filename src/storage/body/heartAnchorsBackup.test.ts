import { describe, expect, it } from 'vitest';
import { cleanSettings } from '../integrations/backupClean/cleanSettings';
import { migrateHeartRateHistory, migrateHeartRateValues } from '../core/migrations';

describe('the history of your heart rate numbers in a back-up', () => {
  it('an older back-up without history stays as it was', () => {
    expect(migrateHeartRateHistory(undefined)).toEqual({ list: undefined, skipped: 0 });
    const skipped = { n: 0 };
    // An older backup: numbers and answers, but no history.
    const out = cleanSettings({ heartRate: { lthr: 170, maxHr: 190 }, zoneAnswers: [{ logId: 't1', answer: 'accepted', date: '2026-10-21', lthrFrom: 165, lthrTo: 170 }] }, skipped);
    expect(out).toEqual({ heartRate: { lthr: 170, maxHr: 190 }, zoneAnswers: [{ logId: 't1', answer: 'accepted', date: '2026-10-21', lthrFrom: 165, lthrTo: 170 }] });
    expect(out).not.toHaveProperty('heartRateHistory');
    expect(skipped.n).toBe(0);
  });

  it('a new back-up comes out whole, and broken rows drop and are counted', () => {
    const rows = [
      { field: 'lthr', value: 170, source: 'zelf', changedOn: '2026-10-01' },
      { field: 'maxHr', value: 190, source: 'intervals.icu', measuredOn: '2026-11-03T08:00:00Z', changedOn: '2026-11-04', back: true },
      { field: 'rust', value: 55, source: 'zelf', changedOn: '2026-10-01' },
      { field: 'lthr', value: 999, source: 'zelf', changedOn: '2026-10-01' },
      { field: 'lthr', value: 170, source: 'garmin', changedOn: '2026-10-01' },
      { field: 'lthr', value: 170, source: 'zelf', changedOn: 'gisteren' },
      'rommel',
    ];
    const out = migrateHeartRateHistory(rows);
    expect(out.list).toEqual([
      { field: 'lthr', value: 170, source: 'zelf', changedOn: '2026-10-01' },
      { field: 'maxHr', value: 190, source: 'intervals.icu', measuredOn: '2026-11-03', changedOn: '2026-11-04', holds: '2026-11-04' },
    ]);
    // A back entry without an entry to take off the stack becomes a normal entry with its own number, and stays your choice.
    expect(out.skipped).toBe(5);
    expect(migrateHeartRateHistory({ x: 1 })).toEqual({ list: undefined, skipped: 1 });
  });

  it('the numbers themselves are checked against the limits on reading', () => {
    const skipped = { n: 0 };
    const out = cleanSettings({ heartRate: { lthr: 1700, maxHr: 190, restingHr: 'laag' }, anchorLines: 'ja' }, skipped);
    expect(out).toEqual({ heartRate: { maxHr: 190 } });
    expect(skipped.n).toBe(3);
    expect(migrateHeartRateValues({ lthr: 170, maxHr: 190 }).skipped).toBe(0);
    // Two numbers that contradict each other both stay.
    expect(migrateHeartRateValues({ lthr: 190, maxHr: 170 }).value).toEqual({ lthr: 190, maxHr: 170 });
    expect(migrateHeartRateValues(undefined)).toEqual({ value: undefined, skipped: 0 });
  });

  it('a lab test survives a back-up: both thresholds, the method and the day; an unknown method costs only itself', () => {
    const skipped = { n: 0 };
    const history = [
      { field: 'lthr', value: 171, source: 'labtest', method: 'modifiedDmax', measuredOn: '2026-12-10', changedOn: '2026-12-13' },
      { field: 'lt1Hr', value: 148, source: 'labtest', measuredOn: '2026-12-10', changedOn: '2026-12-13' },
    ];
    const file = { heartRate: { lthr: 171, lt1Hr: 148 }, heartRateHistory: history };
    expect(cleanSettings(structuredClone(file), skipped)).toEqual(file);
    expect(skipped.n).toBe(0);
    expect(migrateHeartRateHistory([{ ...history[0], method: 'iets' }]).list).toEqual([{ field: 'lthr', value: 171, source: 'labtest', measuredOn: '2026-12-10', changedOn: '2026-12-13' }]);
    expect(migrateHeartRateValues({ lthr: 171, lt1Hr: 'hoog' })).toEqual({ value: { lthr: 171 }, skipped: 1 });
  });
});
