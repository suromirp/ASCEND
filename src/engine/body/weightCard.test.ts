import { describe, expect, it } from 'vitest';
import type { WeightEntry } from '../../models/metrics';
import type { SessionLog } from '../../models/training';
import { logbookWeeks, weighingsInRange, weightCardData, weightCardOn, weightSourceLabel } from './weightCard';

const w = (date: string, kg: number, source: WeightEntry['source'] = 'manual'): WeightEntry => ({ date, kg, source });
const log = (id: string, completedDate: string): SessionLog => ({ id, completedDate, completedAt: `${completedDate}T08:00:00Z`, durationMinutes: 30 } as SessionLog);

describe('weightCardOn', () => {
  it('is on as soon as there is a weighing, unless false', () => {
    expect(weightCardOn(undefined, [w('2026-11-01', 80)])).toBe(true);
    expect(weightCardOn(true, [w('2026-11-01', 80)])).toBe(true);
    expect(weightCardOn(false, [w('2026-11-01', 80)])).toBe(false);
    expect(weightCardOn(undefined, [])).toBe(false);
    expect(weightCardOn(undefined, undefined)).toBe(false);
  });
});

describe('weightCardData', () => {
  it('gives nothing without weighings', () => {
    expect(weightCardData([], undefined, '2026-11-09')).toBeUndefined();
  });
  it('with one weighing that is the large value, without a line', () => {
    const d = weightCardData([w('2026-11-08', 70.6)], undefined, '2026-11-09')!;
    expect(d).toMatchObject({ kg: 70.6, isTrend: false, latest: { kg: 70.6, date: '2026-11-08', source: 'manual' } });
    expect(d.points).toHaveLength(1);
  });
  it('with enough weighings the trend is large and the last weighing small', () => {
    const entries = [w('2026-11-02', 70), w('2026-11-05', 71), w('2026-11-09', 72)];
    const d = weightCardData(entries, undefined, '2026-11-09')!;
    expect(d.isTrend).toBe(true);
    expect(d.kg).not.toBe(72);
    expect(d.latest.kg).toBe(72);
  });
  it('with Gewichtstrend off the last weighing is large', () => {
    const entries = [w('2026-11-02', 70), w('2026-11-05', 71), w('2026-11-09', 72)];
    expect(weightCardData(entries, false, '2026-11-09')).toMatchObject({ kg: 72, isTrend: false });
  });
  it('makes at most one point per week and skips weeks without a recent weighing', () => {
    const entries = [w('2026-09-01', 90), w('2026-10-20', 71), w('2026-11-09', 70)];
    const d = weightCardData(entries, false, '2026-11-09')!;
    expect(d.points.map((p) => p.label)).toEqual(['2026-10-26', '2026-11-02', '2026-11-09']);
    expect(d.points.map((p) => p.value)).toEqual([71, 71, 70]);
  });
});

describe('weighingsInRange and logbookWeeks', () => {
  it('picks the weighings of the month, newest first', () => {
    const r = weighingsInRange([w('2026-10-31', 1), w('2026-11-02', 2), w('2026-11-20', 3)], '2026-11-01', '2026-11-30');
    expect(r.map((e) => e.date)).toEqual(['2026-11-20', '2026-11-02']);
  });
  it('puts a weighing between the trainings, the training first on the same day', () => {
    const weeks = logbookWeeks([log('a', '2026-11-03'), log('b', '2026-11-05')], [w('2026-11-05', 80), w('2026-11-04', 81)]);
    expect(weeks).toHaveLength(1);
    expect(weeks[0].items.map((i) => (i.kind === 'log' ? i.log.id : `w${i.entry.date.slice(-2)}`))).toEqual(['b', 'w05', 'w04', 'a']);
  });
  it('shows a week with only a weighing', () => {
    const weeks = logbookWeeks([log('a', '2026-11-03')], [w('2026-11-12', 80)]);
    expect(weeks.map((x) => x.weekStart)).toEqual(['2026-11-09', '2026-11-02']);
  });
});

describe('weightSourceLabel', () => {
  it('names the source in ordinary words', () => {
    expect(weightSourceLabel('manual')).toBe('Zelf ingevuld');
    expect(weightSourceLabel('macrofactor')).toBe('MacroFactor');
    expect(weightSourceLabel('health-connect')).toBe('Health Connect');
  });
});
