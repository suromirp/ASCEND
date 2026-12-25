import { describe, expect, it } from 'vitest';
import type { WeightEntry } from '../../models/metrics';
import { weightCardData } from './weightCard';
import { isWeightRange, signedKg, weighingRowSource, weightChangeLines, weightChartSummary, weightOverview } from './weightOverview';
import { realWeighings, weightLineAt, weightTrend } from './weightTrend';
import { addDays } from '../../utils/dates';

// Made-up weighings.
const w = (date: string, kg: number, source: WeightEntry['source'] = 'health-connect'): WeightEntry => ({ date, kg, source });
const mf = (date: string, trendKg: number, scaleKg?: number): WeightEntry => ({ date, kg: trendKg, source: 'macrofactor', basis: 'trend', ...(scaleKg === undefined ? {} : { scaleKg }) });
const TODAY = '2026-11-09';

describe('realWeighings', () => {
  it('never counts a trend weight from MacroFactor as a weighing, the weighing of that day does count', () => {
    expect(realWeighings([mf('2026-11-01', 70), mf('2026-11-02', 70.1, 71.3), w('2026-11-03', 70.8)])).toEqual([
      { date: '2026-11-02', kg: 71.3 },
      { date: '2026-11-03', kg: 70.8 },
    ]);
  });
});

describe('weightLineAt', () => {
  it('is the weighted average of the real weighings, also with one or two', () => {
    expect(weightLineAt([w('2026-11-05', 71)], '2026-11-05', undefined)).toEqual({ kg: 71, own: true });
    const two = weightLineAt([w('2026-11-05', 71), w('2026-11-06', 72)], '2026-11-06', undefined)!;
    expect(two.kg).toBeGreaterThan(71);
    expect(two.kg).toBeLessThan(72);
  });
  it('on the day of the last weighing equals the trend as soon as there is one', () => {
    const entries = [w('2026-11-02', 70), w('2026-11-05', 71), w('2026-11-09', 72)];
    expect(Math.round(weightLineAt(entries, TODAY, undefined)!.kg * 10) / 10).toBe(weightTrend(entries)?.kg);
  });
  it('does not count a trend weight beside real weighings', () => {
    const entries = [mf('2026-11-04', 80), w('2026-11-05', 71), w('2026-11-06', 71)];
    expect(weightLineAt(entries, '2026-11-06', undefined)).toEqual({ kg: 71, own: true });
  });
  it('puts the trend weight itself on the line when there is no real weighing in the two weeks', () => {
    expect(weightLineAt([mf('2026-11-04', 70.2)], '2026-11-05', undefined)).toEqual({ kg: 70.2, own: false });
    expect(weightLineAt([mf('2026-10-01', 70.2)], '2026-11-05', undefined)).toBeUndefined();
  });
  it('with Gewichtstrend off is the last weighing of the two weeks', () => {
    expect(weightLineAt([w('2026-11-02', 70), w('2026-11-05', 71), w('2026-11-09', 72)], '2026-11-08', false)).toEqual({ kg: 71, own: true });
  });
  it('keeps an outlier out of the line', () => {
    const entries = [w('2026-11-05', 71), w('2026-11-06', 71), w('2026-11-07', 71), w('2026-11-08', 79)];
    expect(weightLineAt(entries, '2026-11-08', undefined)?.kg).toBe(71);
  });
});

describe('the line on the card', () => {
  it('does not make a V of a trend from MacroFactor followed by loose weighings', () => {
    // First the trend weight of MacroFactor with the weighing next to it, then single weighings.
    const entries: WeightEntry[] = [];
    for (let i = 0; i < 30; i++) {
      const date = addDays('2026-10-01', i);
      entries.push(mf(date, 70, i % 2 === 0 ? 70.8 : 69.2));
    }
    for (let i = 0; i < 10; i++) entries.push(w(addDays('2026-10-31', i), i % 2 === 0 ? 70.9 : 69.1));
    const values = weightCardData(entries, undefined, TODAY)!.points.map((p) => p.value);
    expect(values.length).toBeGreaterThanOrEqual(5);
    // Every weekly point stays close to 70: no jump between the source and the own weighings.
    for (const v of values) expect(Math.abs(v - 70)).toBeLessThan(0.5);
  });
});

describe('weightOverview', () => {
  const entries = [w('2026-08-01', 74), w('2026-10-12', 72), w('2026-10-19', 71.6), w('2026-10-26', 71.2), w('2026-11-02', 70.8), w('2026-11-09', 70.4)];

  it('knows the three periods', () => {
    expect(['4w', '3m', '1y'].every(isWeightRange)).toBe(true);
    expect(isWeightRange('2w')).toBe(false);
  });
  it('shows only the weighings of the period, with the place on the time axis', () => {
    const o = weightOverview(entries, '4w', undefined, TODAY);
    expect(o.from).toBe('2026-10-13');
    expect(o.dots.map((d) => d.date)).toEqual(['2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09']);
    expect(o.dots[o.dots.length - 1].x).toBe(1);
    expect(o.dots[0].x).toBeCloseTo(0.25);
    expect(o.rows.map((r) => r.date)).toEqual(['2026-11-09', '2026-11-02', '2026-10-26', '2026-10-19']);
    expect(weightOverview(entries, '1y', undefined, TODAY).dots).toHaveLength(6);
  });
  it('lets the line also read the two weeks before the period', () => {
    const o = weightOverview(entries, '4w', undefined, TODAY);
    // The first point is the average of two weighings a week apart, not the single weighing.
    expect(o.line[0].kg).toBeGreaterThan(71.6);
  });
  it('gives the change over the period and per week', () => {
    const o = weightOverview(entries, '4w', undefined, TODAY);
    expect(o.change?.days).toBe(21);
    expect(o.change?.kg).toBeLessThan(0);
    const lines = weightChangeLines(o)!;
    expect(lines.perWeek).toMatch(/^−0,\d kg per week$/);
    expect(lines.total).toMatch(/^−1,\d kg in 3 weken$/);
  });
  it('names the chosen period when the line fills it', () => {
    const daily = Array.from({ length: 40 }, (_, i) => w(addDays(TODAY, -i), 71 - i * 0.05));
    expect(weightChangeLines(weightOverview(daily, '4w', undefined, TODAY))?.total).toMatch(/ in 4 weken$/);
  });
  it('gives no change with one point or less than a week', () => {
    expect(weightOverview([w('2026-11-09', 70)], '4w', undefined, TODAY).change).toBeUndefined();
    expect(weightOverview([w('2026-11-06', 70), w('2026-11-09', 71)], '4w', undefined, TODAY).change).toBeUndefined();
    expect(weightChangeLines(weightOverview([], '4w', undefined, TODAY))).toBeUndefined();
  });
  it('without per week below two weeks', () => {
    const o = weightOverview([w('2026-10-31', 70), w('2026-11-09', 71)], '4w', undefined, TODAY);
    expect(weightChangeLines(o)).toEqual({ total: '+0,7 kg in 9 dagen' });
  });
  it('puts a trend weight without a weighing in the list, not as a dot', () => {
    const o = weightOverview([mf('2026-11-03', 70.2), mf('2026-11-04', 70.1, 70.9), w('2026-11-05', 70.6, 'manual')], '4w', undefined, TODAY);
    expect(o.dots.map((d) => d.date)).toEqual(['2026-11-04', '2026-11-05']);
    expect(o.rows.map((r) => [r.kg, weighingRowSource(r)])).toEqual([
      [70.6, 'Zelf ingevuld'],
      [70.9, 'MacroFactor'],
      [70.2, 'MacroFactor, trendgewicht'],
    ]);
  });
  it('picks an axis on round kilo\'s around all points', () => {
    const o = weightOverview(entries, '4w', undefined, TODAY);
    const all = [...o.dots, ...o.line].map((p) => p.kg);
    expect(o.minKg).toBeLessThanOrEqual(Math.min(...all));
    expect(o.maxKg).toBeGreaterThanOrEqual(Math.max(...all));
    expect(o.ticks.length).toBeGreaterThanOrEqual(2);
    expect(o.ticks.length).toBeLessThanOrEqual(5);
    const flat = weightOverview([w('2026-11-09', 70)], '4w', undefined, TODAY);
    expect(flat.maxKg).toBeGreaterThan(flat.minKg);
  });
  it('is empty without weighings', () => {
    const o = weightOverview(undefined, '3m', undefined, TODAY);
    expect(o).toMatchObject({ dots: [], line: [], rows: [], ticks: [] });
    expect(weightChartSummary(o)).toBe('Je gewicht, de laatste 3 maanden: nog geen wegingen.');
  });
  it('summarises the chart in a sentence', () => {
    expect(weightChartSummary(weightOverview(entries, '4w', undefined, TODAY))).toMatch(/^Je gewicht, de laatste 4 weken: 4 wegingen, −1,\d kg in 3 weken\.$/);
  });
});

describe('signedKg', () => {
  it('writes a minus sign, a plus or nothing', () => {
    expect(signedKg(-0.44)).toBe('−0,4 kg');
    expect(signedKg(0.31)).toBe('+0,3 kg');
    expect(signedKg(0.04)).toBe('0 kg');
  });
});
