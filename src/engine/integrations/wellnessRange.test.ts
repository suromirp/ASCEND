import { describe, it, expect } from 'vitest';
import { CHUNK_DAYS, KEEP_DAYS, neededFrom, wellnessPlan } from './wellnessRange';
import { baselineValues, todayWellness } from '../body/wellnessCheck';
import type { RecoveryMetric } from '../../models/metrics';
import { addDays } from '../../utils/dates';

const TODAY = '2026-10-25';

describe('which part of the morning numbers is fetched', () => {
  const normal = { from: addDays(TODAY, -28), to: TODAY };

  it('without notes only the ordinary 28 days', () => {
    expect(wellnessPlan({ today: TODAY, mornings: [] })).toEqual({ normal, long: [] });
  });

  it('with a recent note only the few days the 28 days before it still lack', () => {
    expect(wellnessPlan({ today: TODAY, mornings: [addDays(TODAY, -3)] }).long).toEqual([{ from: addDays(TODAY, -31), to: addDays(TODAY, -29) }]);
    expect(wellnessPlan({ today: TODAY, mornings: [addDays(TODAY, -40)] }).long).toHaveLength(1);
  });

  it('with an old note the long stretch behind it, newest part first, adjoining', () => {
    const morning = addDays(TODAY, -200);
    const plan = wellnessPlan({ today: TODAY, mornings: [morning, addDays(TODAY, -10)] });
    expect(plan.normal).toEqual(normal);
    expect(plan.long[0].to).toBe(addDays(normal.from, -1));
    expect(plan.long.at(-1)!.from).toBe(addDays(morning, -28));
    for (let i = 1; i < plan.long.length; i++) expect(plan.long[i].to).toBe(addDays(plan.long[i - 1].from, -1));
    expect(plan.long.every((r) => addDays(r.from, CHUNK_DAYS - 1) >= r.to)).toBe(true);
  });

  it('fetches only what is not covered yet', () => {
    const morning = addDays(TODAY, -200);
    const full = wellnessPlan({ today: TODAY, mornings: [morning] });
    const need = addDays(morning, -28);
    expect(wellnessPlan({ today: TODAY, mornings: [morning], coveredFrom: need }).long).toEqual([]);
    const half = wellnessPlan({ today: TODAY, mornings: [morning], coveredFrom: full.long[0].from });
    expect(half.long).toHaveLength(full.long.length - 1);
    const older = wellnessPlan({ today: TODAY, mornings: [addDays(TODAY, -300)], coveredFrom: need });
    expect(older.long[0].to).toBe(addDays(need, -1));
  });

  it('never goes further back than 400 days', () => {
    expect(neededFrom(TODAY, [addDays(TODAY, -900)])).toBeUndefined();
    expect(neededFrom(TODAY, [addDays(TODAY, -KEEP_DAYS + 5)])).toBe(addDays(TODAY, -KEEP_DAYS));
    const plan = wellnessPlan({ today: TODAY, mornings: [addDays(TODAY, -KEEP_DAYS + 5)] });
    expect(plan.long.at(-1)!.from).toBe(addDays(TODAY, -KEEP_DAYS));
  });
});

describe('what the morning card does with a year of data', () => {
  const year: RecoveryMetric[] = Array.from({ length: KEEP_DAYS }, (_, i) => ({
    id: `m${i}`, date: addDays(TODAY, -i), restingHeartRate: 50 + (i % 3), hrv: 58 + (i % 4), sleepMinutes: 420 + (i % 5) * 5, source: 'import' as const,
  }));
  const recent = year.filter((m) => m.date >= addDays(TODAY, -35));

  it('keeps the window of 28 days: the same morning rules as with 35 days', () => {
    expect(todayWellness(TODAY, year)).toEqual(todayWellness(TODAY, recent));
    const pick = (m: RecoveryMetric) => m.restingHeartRate;
    expect(baselineValues(TODAY, year, pick)).toHaveLength(28);
    expect(baselineValues(TODAY, year, pick).sort()).toEqual(baselineValues(TODAY, recent, pick).sort());
  });
});
