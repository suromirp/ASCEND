import { describe, it, expect } from 'vitest';
import { computeStrengthReadiness, strengthLevelFor, weeksWorkSaid } from './strengthReadiness';
import type { TrainingGoal } from '../../../models/goals';
import type { SessionLog } from '../../../models/training';

// Goal: squat 100 kg for 5 (an estimated maximum of about 117).
const TODAY = '2026-10-28';
const naming = { the: 'je krachtdoel', your: 'je krachtdoel' };
const goal = (targets: { exercise: string; kg: number; reps: number }[] = [{ exercise: 'Squat', kg: 100, reps: 5 }]): TrainingGoal => ({
  id: 'sterker', name: 'Sterker worden', status: 'active', targetDate: '2027-06-01', createdAt: '2026-01-01T10:00:00Z', updatedAt: '2026-01-01T10:00:00Z',
  kind: 'stronger', details: { strengthTargets: targets }, requirements: [],
} as TrainingGoal);

let n = 0;
interface S { reps: number; weightKg: number; rir?: number; rirAssumed?: boolean; kind?: 'warmup' }
const lift = (date: string, sets: S[], name = 'Squat'): SessionLog => ({
  id: `k${n++}`, templateId: 'tpl_lower', type: 'strength', sport: 'strength', completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full',
  durationMinutes: 60, source: 'manual',
  strengthData: [{ exerciseId: name.toLowerCase(), exerciseName: name, sets: sets.map((s) => ({ rir: 0, ...s })) }],
} as unknown as SessionLog);

describe('Sterker worden with a target weight', () => {
  it('counts 90 kg for 5 against 100 kg for 5 as a gap in weeks, advanced with a short history', () => {
    const r = computeStrengthReadiness(goal(), [lift('2026-10-20', [{ reps: 5, weightKg: 90 }])], TODAY, { naming })!;
    const m = r.meters.find((x) => x.key === 'krachttrend')!;
    expect(m.text).toBe('Squat nog 10 kg voor 5 herhalingen');
    // ln(116.7 / 105) / ln(1.0025) is about 42 weeks: 10 / 52 = 19%.
    expect(Math.round(m.share * 100)).toBe(19);
    expect(r.derivedNote).toContain('gevorderd');
    expect(r.derivedNote).toMatch(/ongeveer 4\d weken/);
  });

  it('picks the level from the length of the history, never beginner', () => {
    expect(strengthLevelFor(0)).toBe('gevorderd');
    expect(strengthLevelFor(729)).toBe('gevorderd');
    expect(strengthLevelFor(731)).toBe('ervaren');
  });

  it('is full when the goal is reached', () => {
    const r = computeStrengthReadiness(goal(), [lift('2026-10-20', [{ reps: 5, weightKg: 100 }])], TODAY, { naming })!;
    const m = r.meters.find((x) => x.key === 'krachttrend')!;
    expect(m.share).toBe(1);
    expect(m.text).toBe('Squat: gehaald');
  });

  it('says "gehaald" only when the meter is full, and otherwise honestly how small the gap is', () => {
    for (let kg = 90; kg <= 102; kg += 0.25) {
      const r = computeStrengthReadiness(goal(), [lift('2026-10-20', [{ reps: 5, weightKg: kg }])], TODAY, { naming })!;
      const m = r.meters.find((x) => x.key === 'krachttrend')!;
      expect(m.text.includes('gehaald')).toBe(m.share === 1);
    }
    const near = computeStrengthReadiness(goal(), [lift('2026-10-20', [{ reps: 5, weightKg: 99.9 }])], TODAY, { naming })!;
    const m = near.meters.find((x) => x.key === 'krachttrend')!;
    expect(m.share).toBeLessThan(1);
    expect(m.text).toBe('Squat nog minder dan een halve kilo voor 5 herhalingen');
  });

  it('says weeks in the singular and "minder dan een week" where that is right', () => {
    expect(weeksWorkSaid(0.3)).toBe('minder dan een week werk');
    expect(weeksWorkSaid(1.2)).toBe('ongeveer 1 week werk');
    expect(weeksWorkSaid(6.4)).toBe('ongeveer 6 weken werk');
    const near = computeStrengthReadiness(goal(), [lift('2026-10-20', [{ reps: 5, weightKg: 99.9 }])], TODAY, { naming })!;
    expect(near.derivedNote).toContain('minder dan een week werk');
  });

  it('cautious growth gives a lower meter, and Gelijk makes the meters weigh equally', () => {
    const logs = [lift('2026-10-20', [{ reps: 5, weightKg: 90 }])];
    const average = computeStrengthReadiness(goal(), logs, TODAY, { naming })!;
    const careful = computeStrengthReadiness(goal(), logs, TODAY, { naming, growth: 'careful' })!;
    expect(careful.meters.find((x) => x.key === 'krachttrend')!.share).toBeLessThan(average.meters.find((x) => x.key === 'krachttrend')!.share);
    const equal = computeStrengthReadiness(goal(), logs, TODAY, { naming, weighting: 'equal' })!;
    expect(equal.percent).toBeDefined();
  });

  it('takes the experienced level with more than two years of history on that exercise', () => {
    const logs = [lift('2024-06-01', [{ reps: 5, weightKg: 80 }]), lift('2026-10-20', [{ reps: 5, weightKg: 90 }])];
    const r = computeStrengthReadiness(goal(), logs, TODAY, { naming })!;
    expect(r.derivedNote).toContain('ervaren');
    expect(Math.round(r.meters[0].share * 100)).toBe(9);
  });

  it('counts no warm-up set, no assumed RIR and no set far from failure', () => {
    const logs = [lift('2026-10-20', [{ reps: 5, weightKg: 140, kind: 'warmup' }, { reps: 5, weightKg: 120, rirAssumed: true }, { reps: 5, weightKg: 120, rir: 5 }, { reps: 5, weightKg: 90 }])];
    const r = computeStrengthReadiness(goal(), logs, TODAY, { naming })!;
    expect(r.meters[0].text).toBe('Squat nog 10 kg voor 5 herhalingen');
  });

  it('looks only at the last four weeks and at the right exercise', () => {
    const logs = [lift('2026-08-01', [{ reps: 5, weightKg: 100 }]), lift('2026-10-20', [{ reps: 5, weightKg: 60 }], 'Bankdrukken')];
    const r = computeStrengthReadiness(goal(), logs, TODAY, { naming })!;
    expect(r.meters.some((m) => m.key === 'krachttrend')).toBe(false);
    expect(r.missing.some((m) => m.key === 'krachttrend')).toBe(true);
  });

  it('also counts a log under an alias or under the id of the exercise', () => {
    const g = goal([{ exercise: 'Barbell Back Squat', kg: 100, reps: 5 }]);
    const viaAlias = computeStrengthReadiness(g, [lift('2026-10-20', [{ reps: 5, weightKg: 90 }], 'Back Squat')], TODAY, { naming })!;
    expect(viaAlias.meters.find((x) => x.key === 'krachttrend')?.text).toBe('Barbell Back Squat nog 10 kg voor 5 herhalingen');
    const viaId = computeStrengthReadiness(g, [lift('2026-10-20', [{ reps: 5, weightKg: 90 }], 'back-squat')], TODAY, { naming })!;
    expect(viaId.meters.some((x) => x.key === 'krachttrend')).toBe(true);
    // An old stored goal with an id also counts for a log with the name.
    const stored = goal([{ exercise: 'back-squat', kg: 100, reps: 5 }]);
    expect(computeStrengthReadiness(stored, [lift('2026-10-20', [{ reps: 5, weightKg: 90 }], 'Barbell Back Squat')], TODAY, { naming })!.meters.some((x) => x.key === 'krachttrend')).toBe(true);
  });

  it('averages several exercises and names one per item', () => {
    const g = goal([{ exercise: 'Squat', kg: 100, reps: 5 }, { exercise: 'Bankdrukken', kg: 80, reps: 5 }]);
    const logs = [lift('2026-10-20', [{ reps: 5, weightKg: 90 }]), lift('2026-10-21', [{ reps: 5, weightKg: 80 }], 'Bankdrukken')];
    const r = computeStrengthReadiness(g, logs, TODAY, { naming })!;
    const m = r.meters.find((x) => x.key === 'krachttrend')!;
    expect(m.text).toBe('Squat nog 10 kg voor 5 herhalingen, Bankdrukken: gehaald');
    expect(Math.round(m.share * 100)).toBe(60);
  });

  it('without a target weight the meter stays missing, and there is no "je max is"', () => {
    const r = computeStrengthReadiness(goal([]), [lift('2026-10-20', [{ reps: 5, weightKg: 90 }])], TODAY, { naming })!;
    expect(r.meters.some((m) => m.key === 'krachttrend')).toBe(false);
    const all = JSON.stringify(r).toLowerCase();
    expect(all).not.toContain('je max is');
    expect(all).not.toMatch(/[–—]/);
  });
});
