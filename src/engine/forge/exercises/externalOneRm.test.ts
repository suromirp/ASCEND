import { describe, expect, it } from 'vitest';
import { countNewReadings, externalKey, externalOneRmByKey, latestReading, mergeExternalOneRm } from './externalOneRm';
import type { ExternalOneRm } from '../../../models/metrics';

// Made-up readings only.
const series = (exerciseName: string, rows: [string, number][], source: ExternalOneRm['source'] = 'macrofactor'): ExternalOneRm => ({
  exerciseName,
  source,
  points: rows.map(([date, kg]) => ({ date, kg })),
});

describe('externalKey', () => {
  it('gives the same key as Forge: the id of the exercise, otherwise the neat name', () => {
    expect(externalKey('Back Squat')).toBe('back-squat');
    expect(externalKey('Barbell Back Squat')).toBe('back-squat');
    expect(externalKey('Fantasie Oefening')).toBe('naam:fantasie oefening');
  });
});

describe('mergeExternalOneRm', () => {
  const stored = [series('Back Squat', [['2026-10-05', 100], ['2026-10-12', 101]])];

  it('adds new days, takes over the new value of a day and keeps a day that is only stored', () => {
    const merged = mergeExternalOneRm(stored, [series('Back Squat', [['2026-10-12', 102], ['2026-10-19', 103]])]);
    expect(merged).toHaveLength(1);
    expect(merged[0].points).toEqual([{ date: '2026-10-05', kg: 100 }, { date: '2026-10-12', kg: 102 }, { date: '2026-10-19', kg: 103 }]);
  });

  it('adds a new exercise and keeps an exercise the file does not have', () => {
    const merged = mergeExternalOneRm(stored, [series('Hanging Leg Raise', [['2026-10-12', 40]])]);
    expect(merged.map((s) => s.exerciseName)).toEqual(['Back Squat', 'Hanging Leg Raise']);
  });

  it('sees "Back Squat" and "Barbell Back Squat" as the same exercise, and keeps sources apart', () => {
    const merged = mergeExternalOneRm(stored, [series('Barbell Back Squat', [['2026-10-19', 103]]), series('Back Squat', [['2026-10-19', 90]], 'manual')]);
    expect(merged).toHaveLength(2);
    expect(merged.find((s) => s.source === 'macrofactor')?.points.map((p) => p.date)).toEqual(['2026-10-05', '2026-10-12', '2026-10-19']);
    expect(merged.find((s) => s.source === 'manual')?.points).toEqual([{ date: '2026-10-19', kg: 90 }]);
  });

  it('does not change the stored series and works without a stored series', () => {
    const copy = JSON.parse(JSON.stringify(stored));
    mergeExternalOneRm(stored, [series('Back Squat', [['2026-10-19', 103]])]);
    expect(stored).toEqual(copy);
    expect(mergeExternalOneRm(undefined, stored)).toEqual(stored);
  });
});

describe('countNewReadings', () => {
  const stored = [series('Back Squat', [['2026-10-05', 100], ['2026-10-12', 101]])];
  it('counts only days that were not there yet, and for how many exercises', () => {
    expect(countNewReadings(stored, [series('Back Squat', [['2026-10-12', 105], ['2026-10-19', 103]]), series('Hanging Leg Raise', [['2026-10-12', 40]])])).toEqual({ exercises: 2, added: 2 });
    expect(countNewReadings(stored, [series('Back Squat', [['2026-10-05', 100]])])).toEqual({ exercises: 0, added: 0 });
    expect(countNewReadings(undefined, stored)).toEqual({ exercises: 1, added: 2 });
  });
});

describe('externalOneRmByKey', () => {
  it('gives the series per Forge key, from one source, oldest first', () => {
    const stored = [
      series('Back Squat', [['2026-10-12', 101], ['2026-10-05', 100]]),
      series('Fantasie Oefening', [['2026-10-12', 60]]),
      series('Back Squat', [['2026-10-12', 55]], 'manual'),
    ];
    const byKey = externalOneRmByKey(stored);
    expect(byKey.get('back-squat')).toEqual([{ date: '2026-10-05', kg: 100 }, { date: '2026-10-12', kg: 101 }]);
    expect(byKey.get('naam:fantasie oefening')).toEqual([{ date: '2026-10-12', kg: 60 }]);
    expect(externalOneRmByKey(stored, 'manual').get('back-squat')).toEqual([{ date: '2026-10-12', kg: 55 }]);
    expect(externalOneRmByKey(undefined).size).toBe(0);
  });

  it('latestReading is the last measurement or nothing', () => {
    expect(latestReading([{ date: '2026-10-05', kg: 100 }, { date: '2026-10-12', kg: 101 }])).toEqual({ date: '2026-10-12', kg: 101 });
    expect(latestReading([])).toBeUndefined();
    expect(latestReading(undefined)).toBeUndefined();
  });
});
