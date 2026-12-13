import { describe, expect, it } from 'vitest';
import { cleanSettings } from './backupClean';
import { migrateHeartRateHistory, migrateHeartRateValues } from './migrations';

describe('het verloop van je hartslaggetallen in een back-up (I-423)', () => {
  it('een oudere back-up zonder verloop blijft zoals hij was', () => {
    expect(migrateHeartRateHistory(undefined)).toEqual({ list: undefined, skipped: 0 });
    const skipped = { n: 0 };
    // Zoals een back-up van voor I-423: wel getallen en antwoorden, geen verloop.
    const out = cleanSettings({ heartRate: { lthr: 170, maxHr: 190 }, zoneAnswers: [{ logId: 't1', answer: 'accepted', date: '2026-10-21', lthrFrom: 165, lthrTo: 170 }] }, skipped);
    expect(out).toEqual({ heartRate: { lthr: 170, maxHr: 190 }, zoneAnswers: [{ logId: 't1', answer: 'accepted', date: '2026-10-21', lthrFrom: 165, lthrTo: 170 }] });
    expect(out).not.toHaveProperty('heartRateHistory');
    expect(skipped.n).toBe(0);
  });

  it('een nieuwe back-up komt er heel uit, en kapotte regels vallen weg en tellen', () => {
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
      { field: 'maxHr', value: 190, source: 'intervals.icu', measuredOn: '2026-11-03', changedOn: '2026-11-04' },
    ]);
    // Een back-regel zonder regel om van de stapel te halen wordt een gewone regel met zijn eigen getal.
    expect(out.skipped).toBe(5);
    expect(migrateHeartRateHistory({ x: 1 })).toEqual({ list: undefined, skipped: 1 });
  });

  it('de getallen zelf worden getoetst op de grenzen bij het lezen', () => {
    const skipped = { n: 0 };
    const out = cleanSettings({ heartRate: { lthr: 1700, maxHr: 190, restingHr: 'laag' }, anchorLines: 'ja' }, skipped);
    expect(out).toEqual({ heartRate: { maxHr: 190 } });
    expect(skipped.n).toBe(3);
    expect(migrateHeartRateValues({ lthr: 170, maxHr: 190 }).skipped).toBe(0);
    // Twee getallen die elkaar tegenspreken blijven allebei staan.
    expect(migrateHeartRateValues({ lthr: 190, maxHr: 170 }).value).toEqual({ lthr: 190, maxHr: 170 });
    expect(migrateHeartRateValues(undefined)).toEqual({ value: undefined, skipped: 0 });
  });
});
