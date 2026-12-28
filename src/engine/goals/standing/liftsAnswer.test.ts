import { describe, expect, it } from 'vitest';
import type { ExerciseView } from '../../forge/program/strengthHistory';
import { liftFacts } from './liftsAnswer';

// Made up: one exercise as Forge shows it, with the weight you work with per training.
const TODAY = '2027-03-05';
const view = (name: string, days: [string, number][]) => ({
  history: { key: name, name, sessions: [] }, points: days.map(([date, value]) => ({ date, smoothed: value * 1.25, workSets: [] })), line: days.map(([date, value]) => ({ date, value })),
}) as unknown as ExerciseView;

describe('the exercises of Je stand', () => {
  it('sets the weight you work with beside six weeks ago', () => {
    const [bench] = liftFacts([view('Bankdrukken', [['2027-01-10', 60], ['2027-01-21', 62.5], ['2027-02-10', 65], ['2027-03-02', 67.5]])], TODAY);
    expect(bench).toEqual({ name: 'Bankdrukken', sessions: 2, unit: 'kg', now: 67.5, then: 62.5, stuckWeeks: 0 });
  });

  it('leaves out an exercise you no longer do', () => {
    expect(liftFacts([view('Oud', [['2026-12-01', 50], ['2026-12-20', 55]])], TODAY)).toEqual([]);
  });

  it('a new exercise has nothing to compare with', () => {
    expect(liftFacts([view('Nieuw', [['2027-02-20', 40], ['2027-03-01', 42.5]])], TODAY)[0].then).toBeUndefined();
  });

  it('is stuck from the last time it went up, after three more trainings', () => {
    const flat = (days: string[]) => liftFacts([view('Roeien', days.map((d) => [d, 50]))], TODAY)[0].stuckWeeks;
    expect(flat(['2027-01-25', '2027-02-08', '2027-02-22', '2027-03-01'])).toBe(5);
    expect(flat(['2027-02-01', '2027-02-15', '2027-03-01'])).toBe(0);
  });

  it('counts every week it has been stuck, also longer than the six it compares', () => {
    const days = Array.from({ length: 14 }, (_, w) => `2026-${w < 5 ? '11' : '12'}-${String((w < 5 ? 2 : -33) + 7 * w).padStart(2, '0')}`).filter((d) => d < '2026-12-31');
    const more = ['2027-01-11', '2027-01-25', '2027-02-08', '2027-02-22', '2027-03-01'];
    expect(liftFacts([view('Roeien', [...days, ...more].map((d) => [d, 50]))], TODAY)[0].stuckWeeks).toBe(17);
  });

  it('leaves out an exercise where the machine helps, because less is better there', () => {
    expect(liftFacts([view('Optrekken met hulp', [['2027-02-20', -25], ['2027-03-01', -23.5]])], TODAY)).toEqual([]);
  });

  it('an exercise that goes up again after a break is not stuck at its old best', () => {
    const back: [string, number][] = [['2027-01-25', 60], ['2027-02-01', 65], ['2027-02-08', 70], ['2027-02-15', 75], ['2027-02-22', 80], ['2027-03-01', 85]];
    expect(liftFacts([view('Squat', [['2026-03-05', 100], ...back])], TODAY)[0].stuckWeeks).toBe(0);
    // Without a break in it: what you lift beside six weeks ago decides.
    expect(liftFacts([view('Squat', [['2027-01-01', 100], ['2027-01-20', 60], ...back])], TODAY)[0].stuckWeeks).toBe(0);
  });

  it('building up after a short break is no standstill', () => {
    const days: [string, number][] = [['2026-12-28', 90], ['2027-01-04', 95], ['2027-01-07', 100], ['2027-02-01', 60], ['2027-02-08', 65], ['2027-02-15', 70], ['2027-02-22', 75], ['2027-03-01', 80]];
    expect(liftFacts([view('Squat', days)], TODAY)[0].stuckWeeks).toBe(0);
  });

  it('reads nothing after today', () => {
    expect(liftFacts([view('Later', [['2027-03-01', 40], ['2027-03-20', 60]])], TODAY)[0].now).toBe(40);
  });
});
