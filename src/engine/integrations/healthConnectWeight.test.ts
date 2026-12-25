import { describe, expect, it } from 'vitest';
import { HC_WEIGHT_KEEP_DAYS, mergeHealthWeights, weightEntryFromBody } from './healthConnectWeight';
import { addWeightEntry, currentBodyKg, freshLinkedWeight, weightDue, weightsInUse } from '../body/bodyWeight';
import { applyWeightImport, planWeightImport } from './macrofactorWeight';
import type { BodyMetric, WeightEntry } from '../../models/metrics';

// Made-up weighings, no real person.
const body = (date: string, weightKg?: number, bodyFatPct?: number): BodyMetric => ({
  id: `health-connect:${date}`,
  date,
  source: 'health-connect',
  ...(weightKg !== undefined ? { weightKg } : {}),
  ...(bodyFatPct !== undefined ? { bodyFatPct } : {}),
});
const hc = (date: string, kg: number, fatPct?: number): WeightEntry => ({ date, kg, source: 'health-connect', basis: 'scale', ...(fatPct !== undefined ? { fatPct } : {}) });
const own = (date: string, kg: number): WeightEntry => ({ date, kg, source: 'manual' });
const mf = (date: string, kg: number): WeightEntry => ({ date, kg, source: 'macrofactor', basis: 'trend' });

describe('a weigh-in from Health Connect as weight', () => {
  it('becomes a weigh-in with the source health-connect and the body fat percentage with it', () => {
    expect(weightEntryFromBody(body('2026-11-03', 82.46, 18.24))).toEqual({ date: '2026-11-03', kg: 82.5, source: 'health-connect', basis: 'scale', fatPct: 18.2 });
  });

  it('leaves out a weight outside 30 to 250 kg, and a body fat percentage outside 3 to 60', () => {
    expect(weightEntryFromBody(body('2026-11-03', 29.9))).toBeUndefined();
    expect(weightEntryFromBody(body('2026-11-03', 250.1))).toBeUndefined();
    expect(weightEntryFromBody(body('2026-11-03', 30))?.kg).toBe(30);
    expect(weightEntryFromBody(body('2026-11-03', 250))?.kg).toBe(250);
    expect(weightEntryFromBody(body('2026-11-03', 80, 2.5))).toEqual(hc('2026-11-03', 80));
    expect(weightEntryFromBody(body('2026-11-03', 80, 61))).toEqual(hc('2026-11-03', 80));
    // Only a body fat percentage without a weighing gives no weight.
    expect(weightEntryFromBody(body('2026-11-03', undefined, 18))).toBeUndefined();
    // Another source does not belong here.
    expect(weightEntryFromBody({ ...body('2026-11-03', 80), source: 'garmin' })).toBeUndefined();
  });
});

describe('merging with what is already there', () => {
  it('adds new days, refreshes a day from Health Connect and counts what changed', () => {
    const before = [own('2026-10-20', 84), hc('2026-11-01', 83)];
    const r = mergeHealthWeights(before, [hc('2026-11-01', 82.8), hc('2026-11-03', 82.5)], '2026-11-04');
    expect(r.changed).toBe(2);
    expect(r.entries).toEqual([own('2026-10-20', 84), hc('2026-11-01', 82.8), hc('2026-11-03', 82.5)]);
  });

  it('leaves an own or MacroFactor weight of the same day', () => {
    const before = [own('2026-11-03', 84), mf('2026-11-02', 83.4)];
    const r = mergeHealthWeights(before, [hc('2026-11-02', 82.9), hc('2026-11-03', 82.5)], '2026-11-04');
    expect(r.entries).toEqual([mf('2026-11-02', 83.4), hc('2026-11-02', 82.9), own('2026-11-03', 84), hc('2026-11-03', 82.5)]);
  });

  it('nothing new: nothing changed', () => {
    const before = [hc('2026-11-03', 82.5, 18.2)];
    const r = mergeHealthWeights(before, [hc('2026-11-03', 82.5, 18.2)], '2026-11-04');
    expect(r.changed).toBe(0);
    expect(r.entries).toBe(before);
  });

  it('never removes a day Health Connect no longer gives, except after a year', () => {
    const kept = hc('2026-10-01', 84);
    const r = mergeHealthWeights([hc('2025-10-01', 85), kept, own('2024-01-01', 90)], [], '2026-11-04');
    expect(HC_WEIGHT_KEEP_DAYS).toBe(365);
    expect(r.entries).toEqual([own('2024-01-01', 90), kept]);
    expect(r.changed).toBe(1);
  });
});

describe('which weight counts (fixed precedence)', () => {
  it('on the same day filled in yourself or MacroFactor goes before Health Connect', () => {
    expect(currentBodyKg([hc('2026-11-03', 82.5), own('2026-11-03', 84)], undefined, undefined)).toBe(84);
    expect(currentBodyKg([mf('2026-11-03', 83.4), hc('2026-11-03', 82.5)], undefined, undefined)).toBe(83.4);
    expect(weightsInUse([hc('2026-11-03', 82.5), own('2026-11-03', 84)], undefined, undefined)).toHaveLength(1);
  });

  it('with MacroFactor off, Health Connect counts again on that day', () => {
    expect(currentBodyKg([mf('2026-11-03', 83.4), hc('2026-11-03', 82.5)], false, undefined)).toBe(82.5);
  });

  it('a body fat percentage from Health Connect fills in the weigh-in of that day', () => {
    expect(weightsInUse([own('2026-11-03', 84), hc('2026-11-03', 82.5, 18.2)], undefined, undefined)).toEqual([{ ...own('2026-11-03', 84), fatPct: 18.2 }]);
  });

  it('after that the newest day wins, whatever the source', () => {
    expect(currentBodyKg([own('2026-10-20', 84), hc('2026-11-03', 82.5)], undefined, undefined)).toBe(82.5);
  });

  it('the switch Gewicht uit Health Connect: off does not count it, and does not erase it', () => {
    const entries = [own('2026-10-20', 84), hc('2026-11-03', 82.5)];
    expect(currentBodyKg(entries, undefined, false)).toBe(84);
    expect(weightsInUse(entries, undefined, false)).toEqual([own('2026-10-20', 84)]);
    expect(entries).toHaveLength(2);
  });

  it('a weigh-in from Health Connect of the last two weeks: the question on Vandaag stays away', () => {
    const entries = [own('2026-10-01', 84), hc('2026-11-03', 82.5)];
    expect(freshLinkedWeight(entries, undefined, undefined, '2026-11-04')).toEqual(hc('2026-11-03', 82.5));
    expect(freshLinkedWeight(entries, undefined, undefined, '2026-11-17')).toEqual(hc('2026-11-03', 82.5));
    expect(freshLinkedWeight(entries, undefined, undefined, '2026-11-18')).toBeUndefined();
    expect(freshLinkedWeight(entries, undefined, false, '2026-11-04')).toBeUndefined();
    // The reminder itself counts the weighing from Health Connect too.
    expect(weightDue(weightsInUse(entries, undefined, undefined), undefined, '2026-11-04')).toBe(false);
  });

  it('filling in yourself leaves the weigh-in from Health Connect of that day, and replaces your own', () => {
    const entries = addWeightEntry(addWeightEntry([hc('2026-11-03', 82.5)], own('2026-11-03', 84)), own('2026-11-03', 83.8));
    expect(entries).toEqual([hc('2026-11-03', 82.5), own('2026-11-03', 83.8)]);
  });

  it('an export from MacroFactor does not touch the weigh-ins from Health Connect', () => {
    const existing = [hc('2026-11-02', 82.9)];
    const plan = planWeightImport(existing, [{ date: '2026-11-02', trendKg: 83.4 }]);
    expect(plan.conflicts).toEqual([]);
    expect(applyWeightImport(existing, plan)).toEqual([hc('2026-11-02', 82.9), mf('2026-11-02', 83.4)]);
  });
});
