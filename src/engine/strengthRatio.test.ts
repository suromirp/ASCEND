import { describe, expect, it } from 'vitest';
import { RATIO_WINDOW_DAYS, strengthPoints, strengthRatio } from './strengthRatio';

const p = (date: string, strengthKg: number) => ({ date, strengthKg });

describe('strengthRatio (gedeeld model I-383 en I-236)', () => {
  it('geen getal zonder genoeg paren', () => {
    expect(strengthRatio([], [p('2026-12-01', 80)])).toBeUndefined();
    expect(strengthRatio([p('2026-12-01', 100)], [p('2026-12-02', 80)])).toBeUndefined();
  });

  it('de mediaan van de paren binnen het venster', () => {
    const from = [p('2026-11-01', 100), p('2026-11-08', 100), p('2026-11-15', 110)];
    const to = [p('2026-11-03', 80), p('2026-11-10', 85), p('2026-11-16', 88)];
    const r = strengthRatio(from, to)!;
    expect(r.pairs).toBe(3);
    expect(r.ratio).toBeCloseTo(0.8, 5);
  });

  it('paren verder dan het venster tellen niet', () => {
    const from = [p('2026-01-01', 100), p('2026-01-02', 100)];
    expect(RATIO_WINDOW_DAYS).toBe(28);
    expect(strengthRatio(from, [p('2026-03-15', 80), p('2026-03-20', 80)])).toBeUndefined();
  });

  it('een onzinnige verhouding is geen meting', () => {
    const from = [p('2026-11-01', 100), p('2026-11-08', 100)];
    expect(strengthRatio(from, [p('2026-11-02', 10), p('2026-11-09', 10)])).toBeUndefined();
  });

  it('kracht per training uit de sets, zonder schatting valt een training weg', () => {
    const pts = strengthPoints(
      [
        { date: '2026-11-01', sets: [{ reps: 10, weightKg: 50, rir: 2 }] },
        { date: '2026-11-02', sets: [{ reps: 10, weightKg: 50 }] },
      ],
      {},
    );
    expect(pts).toHaveLength(1);
    expect(pts[0].strengthKg).toBeCloseTo(50 * (1 + 12 / 30), 5);
  });
});
