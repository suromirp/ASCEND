import { describe, expect, it } from 'vitest';
import type { WeightEntry } from '../../models/metrics';
import { weightsInUse } from './bodyWeight';
import { TREND_MIN_WEIGHINGS, weightShown, weightTrend } from './weightTrend';

// Made-up weighings.
const hc = (date: string, kg: number): WeightEntry => ({ date, kg, source: 'health-connect', basis: 'scale' });

describe('weightTrend', () => {
  it('gives nothing without weighings', () => {
    expect(weightTrend(undefined)).toBeUndefined();
    expect(weightTrend([])).toBeUndefined();
  });

  it('gives nothing with one weighing, and the number that counts is then the weighing itself', () => {
    expect(weightTrend([hc('2026-11-03', 79.1)])).toBeUndefined();
    expect(weightShown([hc('2026-11-03', 79.1)], true)).toEqual({ kg: 79.1, latest: hc('2026-11-03', 79.1) });
  });

  it(`asks for at least ${TREND_MIN_WEIGHINGS} weighings in the last two weeks`, () => {
    expect(weightTrend([hc('2026-11-02', 79), hc('2026-11-03', 79.4)])).toBeUndefined();
    expect(weightTrend([hc('2026-11-01', 79), hc('2026-11-02', 79.2), hc('2026-11-03', 79.4)])).toMatchObject({ readings: 3, asOf: '2026-11-03', latestKg: 79.4 });
  });

  it('weighs recent weighings heavier and rounds to one decimal', () => {
    // 80 kg today and yesterday, 78 kg a week earlier (half the weight), within 3% of each other.
    const t = weightTrend([hc('2026-10-28', 78), hc('2026-11-03', 80), hc('2026-11-04', 80)]);
    // (80 + 80 * 0.906 + 78 * 0.5) / (1 + 0.906 + 0.5) = 79.58
    expect(t?.kg).toBe(79.6);
    expect(t?.outliers).toBe(0);
  });

  it('is calmer than the daily fluctuation', () => {
    const days = ['2026-10-25', '2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02', '2026-11-03'];
    const kgs = [78.2, 79.0, 78.0, 78.9, 78.1, 78.8, 78.3, 79.1, 78.2, 79.1];
    const t = weightTrend(days.map((d, i) => hc(d, kgs[i])));
    expect(t?.kg).toBeGreaterThan(78.4);
    expect(t?.kg).toBeLessThan(78.8);
    expect(t?.latestKg).toBe(79.1);
    expect(t?.readings).toBe(10);
  });

  it('looks only at the last 14 days; after a gap it falls back to the newest weighing', () => {
    const old = [hc('2026-10-01', 82), hc('2026-10-02', 82), hc('2026-10-03', 82)];
    expect(weightTrend([...old, hc('2026-11-03', 79)])).toBeUndefined();
    expect(weightShown([...old, hc('2026-11-03', 79)], true)?.kg).toBe(79);
    // A gap within the window is fine: three weighings spread over two weeks.
    expect(weightTrend([hc('2026-10-21', 79), hc('2026-10-28', 79), hc('2026-11-03', 79)])).toMatchObject({ kg: 79, readings: 3, from: '2026-10-21' });
    // 14 days before the newest lies just outside it.
    expect(weightTrend([hc('2026-10-20', 79), hc('2026-10-28', 79), hc('2026-11-03', 79)])).toBeUndefined();
  });

  it('leaves out an outlier and counts it', () => {
    const t = weightTrend([hc('2026-10-30', 79), hc('2026-10-31', 79.2), hc('2026-11-01', 88), hc('2026-11-02', 79.1), hc('2026-11-03', 79)]);
    expect(t).toMatchObject({ readings: 4, outliers: 1 });
    expect(t?.kg).toBeCloseTo(79.1, 1);
  });

  it('an outlier as the newest weighing does not count, but stays the last weighing', () => {
    const t = weightTrend([hc('2026-10-31', 79), hc('2026-11-01', 79.2), hc('2026-11-02', 79.1), hc('2026-11-03', 70)]);
    expect(t).toMatchObject({ latestKg: 70, outliers: 1, readings: 3 });
    expect(t?.kg).toBeCloseTo(79.1, 1);
  });

  it('does not calculate the trend weight of MacroFactor down once more', () => {
    const mf: WeightEntry[] = [
      { date: '2026-11-01', kg: 79, source: 'macrofactor', basis: 'trend', scaleKg: 79.5 },
      { date: '2026-11-02', kg: 79, source: 'macrofactor', basis: 'trend', scaleKg: 78.7 },
      { date: '2026-11-03', kg: 79, source: 'macrofactor', basis: 'trend', scaleKg: 79.3 },
    ];
    expect(weightTrend(mf)).toBeUndefined();
    expect(weightShown(mf, true)?.kg).toBe(79);
    // When the newest is a weighing, a trend day counts with the weighing of that day.
    const t = weightTrend([...mf, hc('2026-11-04', 79.1)]);
    expect(t?.readings).toBe(4);
    expect(t?.kg).toBeGreaterThan(78.9);
    expect(t?.kg).toBeLessThan(79.4);
  });

  it('weighings from several sources on one day count as one, through weightsInUse', () => {
    const stored: WeightEntry[] = [
      hc('2026-11-01', 79),
      hc('2026-11-02', 79.2),
      hc('2026-11-03', 90),
      { date: '2026-11-03', kg: 79.1, source: 'manual' },
    ];
    const inUse = weightsInUse(stored, undefined, undefined);
    expect(inUse).toHaveLength(3);
    const t = weightTrend(inUse);
    expect(t).toMatchObject({ readings: 3, outliers: 0, latestKg: 79.1 });
    // With Health Connect off there are too few weighings.
    expect(weightTrend(weightsInUse(stored, undefined, false))).toBeUndefined();
  });

  it('ignores a broken number', () => {
    expect(weightTrend([hc('2026-11-01', 79), hc('2026-11-02', Number.NaN), hc('2026-11-03', 79)])).toBeUndefined();
  });
});

describe('weightShown', () => {
  const week = [hc('2026-10-30', 78.5), hc('2026-10-31', 78.3), hc('2026-11-01', 78.4), hc('2026-11-02', 78.2), hc('2026-11-03', 79.1)];

  it('gives the trend when it is on and there are enough weighings', () => {
    const s = weightShown(week, true);
    expect(s?.trend).toBeDefined();
    expect(s?.kg).toBe(s?.trend?.kg);
    expect(s?.latest.kg).toBe(79.1);
    // Absent means on, the advice.
    expect(weightShown(week, undefined)?.trend).toBeDefined();
  });

  it('gives the last weighing when the trend is off', () => {
    expect(weightShown(week, false)).toEqual({ kg: 79.1, latest: hc('2026-11-03', 79.1) });
  });

  it('gives nothing without a weight', () => {
    expect(weightShown([], true)).toBeUndefined();
  });
});
