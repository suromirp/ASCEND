import { describe, it, expect } from 'vitest';
import { migrateWeightEntries } from '../core/migrations';
import type { WeightEntry } from '../../models/metrics';

describe('migrateWeightEntries', () => {
  it('leaves measurements from before the fat percentage untouched', () => {
    const old: WeightEntry[] = [
      { date: '2026-09-01', kg: 73, source: 'manual' },
      { date: '2026-09-02', kg: 72, source: 'macrofactor', basis: 'trend', scaleKg: 71.5 },
    ];
    expect(migrateWeightEntries(old)).toEqual({ entries: old, skipped: 0 });
  });

  it('keeps a valid fat percentage', () => {
    const entries: WeightEntry[] = [{ date: '2026-09-01', kg: 80, source: 'macrofactor', basis: 'scale', fatPct: 18.4 }];
    expect(migrateWeightEntries(entries)).toEqual({ entries, skipped: 0 });
  });

  it('drops an impossible fat percentage and keeps the weight', () => {
    const raw = [
      { date: '2026-09-01', kg: 80, source: 'manual', fatPct: 2 },
      { date: '2026-09-02', kg: 80, source: 'manual', fatPct: 61 },
      { date: '2026-09-03', kg: 80, source: 'manual', fatPct: '18' },
      { date: '2026-09-04', kg: 80, source: 'manual', fatPct: null },
    ] as unknown as WeightEntry[];
    const { entries, skipped } = migrateWeightEntries(raw);
    expect(skipped).toBe(4);
    expect(entries.map((e) => 'fatPct' in e)).toEqual([false, false, false, false]);
    expect(entries.map((e) => e.kg)).toEqual([80, 80, 80, 80]);
  });

  it('a weigh-in from Health Connect sits beside your own weight of that day', () => {
    const entries: WeightEntry[] = [
      { date: '2026-11-03', kg: 70, source: 'manual' },
      { date: '2026-11-03', kg: 68.5, source: 'health-connect', basis: 'scale', fatPct: 18.2 },
    ];
    expect(migrateWeightEntries(entries)).toEqual({ entries, skipped: 0 });
  });

  it('two on the same day and place become one, the last; a weigh-in from Health Connect outside 30 to 250 kg drops', () => {
    const raw: WeightEntry[] = [
      { date: '2026-11-03', kg: 68.5, source: 'health-connect', basis: 'scale' },
      { date: '2026-11-03', kg: 70, source: 'manual' },
      { date: '2026-11-03', kg: 68.7, source: 'health-connect', basis: 'scale' },
      { date: '2026-11-04', kg: 400, source: 'health-connect', basis: 'scale' },
    ];
    expect(migrateWeightEntries(raw)).toEqual({
      entries: [
        { date: '2026-11-03', kg: 68.7, source: 'health-connect', basis: 'scale' },
        { date: '2026-11-03', kg: 70, source: 'manual' },
      ],
      skipped: 2,
    });
  });
});
