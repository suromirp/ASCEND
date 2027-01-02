import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../../../data/exercises';
import type { SetLog } from '../../../../models/sessionMeasures';
import { analyseSessions, deriveRange, referenceWeight, topSetOf, type SessionInput } from './sessionAnalysis';
import { FATIGUE_MAX, FATIGUE_MIN, FATIGUE_PER_SET, learnFatigue } from './setFatigue';
import { describePlannedSet, formatWeight } from './prescription';
import { estimateSet, expectedReps, sessionStrength } from './setEstimate';
import { lastWeightMismatch, prescribe } from './prescribe';
import { onDumbbellBasis, usedBefore, lastDateBefore } from './readBasis';
import { warmupSets } from './warmupSets';
import { readMacroFactorRows } from '../../../integrations/macrofactorImport';
import { resolveStrengthSettings } from '../strengthSettings/strengthSettings';
import { DEFAULT_PROFILE } from '../strengthSettings/gymProfile';
import { candidatesFor } from '../strengthWeights';

const ex = (id: string) => exerciseById(id)!;
const settings = resolveStrengthSettings(undefined);
const work = (reps: number, weightKg: number, rir?: number): SetLog => ({ reps, weightKg, ...(rir !== undefined ? { rir } : {}) });

describe('estimated strength per set', () => {
  const ctx = { exercise: ex('bench-press') };
  it('calculates Epley with reps plus reps in reserve', () => {
    // 70 kg x 6 with 2 in reserve: 8 to failure, 70 x (1 + 8/30).
    const barbell = { exercise: ex('bench-press') };
    expect(estimateSet(work(6, 70, 2), barbell)!.strengthKg).toBeCloseTo(88.667, 2);
  });
  it('counts only working sets, with RIR, up to 12 reps to failure', () => {
    expect(estimateSet({ ...work(8, 60, 2), kind: 'warmup' }, ctx)).toBeUndefined();
    expect(estimateSet(work(8, 60), ctx)).toBeUndefined();
    expect(estimateSet(work(10, 60, 2), ctx)).toBeDefined();
    expect(estimateSet(work(11, 60, 2), ctx)).toBeUndefined();
    expect(estimateSet(work(0, 60, 2), ctx)).toBeUndefined();
  });
  it('a hold (seconds) and a band set do not count for strength, 1RM or fatigue', () => {
    const pullUp = { exercise: ex('pull-up'), bodyKg: 80 };
    expect(estimateSet(work(8, 0, 2), pullUp)).toBeDefined();
    expect(estimateSet({ ...work(8, 0, 2), band: 'licht' }, pullUp)).toBeUndefined();
    expect(estimateSet({ reps: 1, seconds: 30, rir: 0 }, { exercise: ex('dead-hang'), bodyKg: 80 })).toBeUndefined();
    expect(sessionStrength([{ ...work(8, 0, 2), band: 'zwaar' }], pullUp)).toBeUndefined();
    // A hold between two sets breaks the pair: nothing is learned from it.
    const holds = [{ date: '2026-11-01', sets: [{ reps: 1, seconds: 30, rir: 1 }, { reps: 1, seconds: 25, rir: 0 }] }] as unknown as SessionInput[];
    expect(learnFatigue(holds, { exercise: ex('dead-hang'), bodyKg: 80 }, false).pairs).toBe(0);
  });
  it('RIR 4 and 5 count half, RIR 6 and more do not', () => {
    expect(estimateSet(work(5, 60, 3), ctx)!.weight).toBe(1);
    expect(estimateSet(work(5, 60, 4), ctx)!.weight).toBe(0.5);
    expect(estimateSet(work(5, 60, 5), ctx)!.weight).toBe(0.5);
    expect(estimateSet(work(5, 60, 6), ctx)).toBeUndefined();
  });
  it('counts the bodyweight along for an exercise with a share of bodyweight', () => {
    const row = { exercise: ex('barbell-row'), bodyKg: 80 };
    // The row adds 8% of 80 kg = 6.4 kg.
    expect(estimateSet(work(8, 50, 2), row)!.strengthKg).toBeCloseTo((50 + 6.4) * (1 + 10 / 30), 3);
    // No estimate without a body weight.
    expect(estimateSet(work(8, 50, 2), { exercise: ex('barbell-row') })).toBeUndefined();
  });
  it('with assisted pull-ups subtracts the assistance from the bodyweight', () => {
    const pull = { exercise: ex('assisted-pull-up'), bodyKg: 80 };
    const a = estimateSet(work(8, -30, 2), pull)!;
    expect(a.strengthKg).toBeCloseTo(50 * (1 + 10 / 30), 3);
    // Filled in as a positive number is help too.
    expect(estimateSet(work(8, 30, 2), pull)!.strengthKg).toBeCloseTo(a.strengthKg, 6);
    // More help than body weight: no load.
    expect(estimateSet(work(8, -90, 2), pull)).toBeUndefined();
  });
  it('a weighted pull-up with extra weight adds it on', () => {
    const pull = { exercise: ex('pull-up'), bodyKg: 80 };
    expect(estimateSet(work(5, 10, 1), pull)!.strengthKg).toBeCloseTo(90 * (1 + 6 / 30), 3);
    // A negative extra weight (a band) counts as help.
    expect(estimateSet(work(5, -10, 1), pull)!.strengthKg).toBeCloseTo(70 * (1 + 6 / 30), 3);
  });
});

describe('one number per training', () => {
  const ctx = { exercise: ex('bench-press') };
  it('takes the highest estimate, not an average', () => {
    const v = sessionStrength([work(8, 60, 2), work(7, 60, 2), work(6, 60, 2)], ctx)!;
    expect(v).toBeCloseTo(60 * (1 + 10 / 30), 6);
  });
  it('the heaviest set counts even if it is not the first', () => {
    const v = sessionStrength([work(10, 50, 2), work(6, 60, 1), work(8, 55, 2)], ctx)!;
    expect(v).toBeCloseTo(60 * (1 + 7 / 30), 6);
  });
  it('takes the one if there is only one, and nothing if there is none', () => {
    expect(sessionStrength([work(8, 60, 2), work(8, 60)], ctx)).toBeCloseTo(60 * (1 + 10 / 30), 6);
    expect(sessionStrength([work(8, 60)], ctx)).toBeUndefined();
  });
  it('a set far from failure does not count as long as there is a set with full weight', () => {
    const v = sessionStrength([work(8, 60, 2), work(8, 62, 4)], ctx)!;
    expect(v).toBeCloseTo(60 * (1 + 10 / 30), 6);
  });
  it('without a set with full weight the highest set with half weight counts', () => {
    const v = sessionStrength([work(8, 60, 4), work(8, 62, 5)], { ...ctx, maxToFailure: 20 })!;
    expect(v).toBeCloseTo(62 * (1 + 13 / 30), 6);
  });
});

describe('smoothing', () => {
  const ctx = { exercise: ex('bench-press') };
  // 70 kg x 8 with 2 in reserve is a steady strength of 70 x (1 + 10/30).
  const base = 70 * (1 + 10 / 30);
  const s = (date: string, weight: number, legsTired = false): SessionInput => ({ date, sets: [work(8, weight, 2)], legsTired });
  it('starts at the first training', () => {
    const p = analyseSessions([s('2026-09-01', 70)], ctx);
    expect(p[0].smoothed).toBeCloseTo(base, 6);
    expect(p[0].note).toBe('start');
  });
  it('goes up by a half of the distance', () => {
    const p = analyseSessions([s('2026-09-01', 70), s('2026-09-08', 80)], ctx);
    const target = 80 * (1 + 10 / 30);
    expect(p[1].smoothed).toBeCloseTo(base + 0.5 * (target - base), 6);
    expect(p[1].k).toBe(0.5);
  });
  it('goes down by a quarter', () => {
    const p = analyseSessions([s('2026-09-01', 70), s('2026-09-08', 60)], ctx);
    const target = 60 * (1 + 10 / 30);
    expect(p[1].smoothed).toBeCloseTo(base + 0.25 * (target - base), 6);
  });
  it('two bad days in a row: the second counts by half', () => {
    const p = analyseSessions([s('2026-09-01', 70), s('2026-09-08', 60), s('2026-09-15', 60)], ctx);
    expect(p[1].k).toBe(0.25);
    expect(p[2].k).toBe(0.5);
    expect(p[2].note).toBe('down_twice');
  });
  it('a good day between two bad ones resets the counter', () => {
    const p = analyseSessions([s('2026-09-01', 70), s('2026-09-08', 60), s('2026-09-15', 90), s('2026-09-22', 60)], ctx);
    expect(p[3].k).toBe(0.25);
  });
  it('after heavy legs a bad leg exercise hardly counts (k 0,1)', () => {
    const squat = { exercise: ex('back-squat') };
    const e = 100 * (1 + 10 / 30);
    const p = analyseSessions(
      [
        { date: '2026-09-01', sets: [work(8, 100, 2)] },
        { date: '2026-09-08', sets: [work(8, 80, 2)], legsTired: true },
      ],
      squat,
    );
    expect(p[1].k).toBe(0.1);
    expect(p[1].smoothed).toBeCloseTo(e + 0.1 * (80 * (1 + 10 / 30) - e), 6);
    expect(p[1].legsTired).toBe(true);
  });
  it('tired legs do not count for an exercise without legs', () => {
    const p = analyseSessions([s('2026-09-01', 70), s('2026-09-08', 60, true)], ctx);
    expect(p[1].k).toBe(0.25);
    expect(p[1].legsTired).toBe(false);
  });
  it('tired legs do not count as two bad days in a row', () => {
    const squat = { exercise: ex('back-squat') };
    const p = analyseSessions(
      [
        { date: '2026-09-01', sets: [work(8, 100, 2)] },
        { date: '2026-09-08', sets: [work(8, 80, 2)], legsTired: true },
        { date: '2026-09-15', sets: [work(8, 80, 2)] },
      ],
      squat,
    );
    expect(p[2].k).toBe(0.25);
  });
  it('after a break of more than three weeks it starts again with k 0,7', () => {
    const p = analyseSessions([s('2026-09-01', 70), s('2026-09-23', 60)], ctx);
    expect(p[1].k).toBe(0.7);
    expect(p[1].note).toBe('restart');
    // Exactly three weeks is no pause yet.
    expect(analyseSessions([s('2026-09-01', 70), s('2026-09-22', 60)], ctx)[1].k).toBe(0.25);
  });
  it('a training without a usable set leaves the number as it is', () => {
    const p = analyseSessions([s('2026-09-01', 70), { date: '2026-09-08', sets: [work(8, 70)] }], ctx);
    expect(p[1].smoothed).toBeCloseTo(base, 6);
    expect(p[1].value).toBeUndefined();
  });
  it('a small dip of less than 1% does not count as a bad day', () => {
    const sets = [{ date: '2026-09-01', sets: [work(8, 70, 2)] }, { date: '2026-09-08', sets: [work(8, 69.9, 2)] }, { date: '2026-09-15', sets: [work(8, 69.9, 2)] }];
    expect(analyseSessions(sets, ctx)[2].k).toBe(0.25);
  });
});

describe('rounding to the gym profile', () => {
  it('a barbell makes steps of 2,5 kg above the empty bar', () => {
    const c = candidatesFor(ex('back-squat'), settings.profile, { lastExternalKg: 60 })!;
    const w = c.map((x) => x.externalKg);
    expect(w.slice(0, 4)).toEqual([20, 22.5, 25, 27.5]);
    expect(w).toContain(67.5);
    expect(w).not.toContain(21);
  });
  it('picks the light bar if you lift lighter than the heavy bar', () => {
    const c = candidatesFor(ex('back-squat'), settings.profile, { lastExternalKg: 17.5 })!;
    expect(c[0].externalKg).toBe(15);
  });
  it('dumbbells go by 2 kg up to 10 kg and then by 2,5 kg', () => {
    const w = candidatesFor(ex('dumbbell-curl'), settings.profile, {})!.map((x) => x.externalKg);
    expect(w.slice(0, 7)).toEqual([2, 4, 6, 8, 10, 12.5, 15]);
  });
  it('cables and machines go by 5 kg, unless the exercise has its own step', () => {
    expect(candidatesFor(ex('lat-pulldown'), settings.profile, {})!.slice(0, 3).map((x) => x.externalKg)).toEqual([5, 10, 15]);
    const own = { ...settings.profile, exerciseStepKg: { 'lat-pulldown': 2.5 } };
    expect(candidatesFor(ex('lat-pulldown'), own, {})!.slice(0, 3).map((x) => x.externalKg)).toEqual([2.5, 5, 7.5]);
  });
  it('without small plates the barbell jumps further', () => {
    const profile = { ...settings.profile, platesKg: [5, 10, 20] };
    const w = candidatesFor(ex('back-squat'), profile, { lastExternalKg: 60 })!.map((x) => x.externalKg);
    expect(w.slice(0, 3)).toEqual([20, 30, 40]);
  });
});

describe('the prescription', () => {
  const row = ex('barbell-row');
  // A row of 47.5 kg x 9 with 2 in reserve, 3 sets, three weeks in a row.
  const sessions = (weights: number[], reps = 9): SessionInput[] =>
    weights.map((w, i) => ({ date: `2026-09-${String(1 + i * 7).padStart(2, '0')}`, sets: [work(reps, w, 2), work(reps - 1, w - 2.5, 2), work(reps - 1, w - 2.5, 2)] }));

  it('gives nothing without history or without RIR', () => {
    expect(prescribe({ exercise: row, sessions: [], date: '2026-10-01', bodyKg: 80, settings })).toBeUndefined();
    expect(prescribe({ exercise: row, sessions: [{ date: '2026-09-01', sets: [work(10, 40)] }], date: '2026-10-01', bodyKg: 80, settings })).toBeUndefined();
  });
  it('gives nothing for a bodyweight exercise without bodyweight', () => {
    expect(prescribe({ exercise: row, sessions: sessions([45]), date: '2026-10-01', settings })).toBeUndefined();
  });
  it('the worked example from the report: strength 88 kg, range 6 to 8, 2 in reserve gives 67,5 kg', () => {
    // 67.5 x 7 with 2 in reserve gives 67.5 x (1 + 9/30) = 87.75.
    expect(expectedReps(88, 67.5, 2)).toBe(7);
    expect(expectedReps(88, 70, 2)).toBe(5);
    // And as a prescription: 67.5 x 8 with 2 in reserve is a strength of 67.5 x (1 + 10/30) = 90.
    const squat = ex('back-squat');
    const p = prescribe({
      exercise: squat,
      sessions: [{ date: '2026-09-01', sets: [work(8, 67.5, 2), work(8, 67.5, 2), work(8, 67.5, 2)] }],
      date: '2026-09-08',
      settings: resolveStrengthSettings({ workSets: 'equal' }),
    })!;
    expect(p.range).toEqual({ low: 7, high: 9, rir: 2 });
    expect(p.sets[0].weightKg).toBe(67.5);
    expect(describePlannedSet(squat, p.sets[0])).toBe('67,5 kg x 7 tot 9, 2 over');
  });
  it('weight first: picks the heaviest weight that still falls within the range', () => {
    const p = prescribe({ exercise: row, sessions: sessions([45, 45]), date: '2026-09-20', bodyKg: 80, settings })!;
    // The proposed first set reaches the bottom of the range, and nothing heavier does.
    const c = candidatesFor(row, settings.profile, { bodyKg: 80, lastExternalKg: 45 })!;
    const first = p.sets[0];
    const idx = c.findIndex((x) => x.externalKg === first.weightKg);
    expect(expectedReps(p.strengthKg, c[idx].loadKg, 2)).toBeGreaterThanOrEqual(first.repsLow);
    expect(expectedReps(p.strengthKg, c[idx + 1].loadKg, 2)).toBeLessThan(first.repsLow);
  });
  it('reps first: same weight up to the top of the range', () => {
    const rf = resolveStrengthSettings({ progression: 'reps_first' });
    const s: SessionInput[] = [{ date: '2026-09-01', sets: [work(8, 60, 2), work(8, 60, 2), work(7, 60, 2)] }];
    const p = prescribe({ exercise: ex('bench-press'), sessions: s, date: '2026-09-08', settings: rf })!;
    expect(p.sets[0].weightKg).toBe(60);
    expect(p.kind).toBe('same');
    expect(p.reason).toContain('Eerst herhalingen');
    // The weight goes up only when the top is reached.
    const top: SessionInput[] = [{ date: '2026-09-01', sets: [work(8, 60, 2), work(8, 60, 2), work(7, 60, 2)] }, { date: '2026-09-08', sets: [work(9, 60, 2), work(9, 60, 2), work(9, 60, 2)] }];
    const q = prescribe({ exercise: ex('bench-press'), sessions: top, date: '2026-09-15', settings: rf })!;
    expect(q.sets[0].weightKg).toBeGreaterThan(60);
  });
  it('working sets descending: each next set has its own, not higher weight', () => {
    const p = prescribe({ exercise: row, sessions: sessions([47.5, 47.5]), date: '2026-09-20', bodyKg: 80, settings: resolveStrengthSettings({ workSets: 'descending' }) })!;
    for (let i = 1; i < p.sets.length; i++) expect(p.sets[i].weightKg).toBeLessThanOrEqual(p.sets[i - 1].weightKg);
    expect(p.sets[p.sets.length - 1].weightKg).toBeLessThan(p.sets[0].weightKg);
  });
  it('working sets equal: all sets the same', () => {
    const p = prescribe({ exercise: row, sessions: sessions([47.5, 47.5]), date: '2026-09-20', bodyKg: 80, settings: resolveStrengthSettings({ workSets: 'equal' }) })!;
    expect(new Set(p.sets.map((s) => s.weightKg)).size).toBe(1);
  });
  it('the number of sets follows the previous training', () => {
    const p = prescribe({ exercise: row, sessions: sessions([47.5]), date: '2026-09-20', bodyKg: 80, settings })!;
    expect(p.sets).toHaveLength(3);
  });
  it('the fixed 3% gives 47,5, 45, 42,5, 42,5 at 11 to 13 with 2 in reserve', () => {
    // A strength at which 47.5 kg gives just 11 reps with 2 in reserve; for a row 8% of the body weight counts too.
    const lat = ex('chest-supported-row');
    const bodyKg = 0;
    void bodyKg;
    const cable = ex('cable-high-row');
    const needed = 47.5 * (1 + 13 / 30);
    // 47.5 kg x 11 with 2 in reserve is 47.5 x (1 + 13/30).
    const s: SessionInput[] = [{ date: '2026-09-01', sets: [work(11, 47.5, 2), work(11, 47.5, 2), work(11, 47.5, 2), work(11, 47.5, 2)] }];
    const profile = { ...settings.profile, stackStepKg: 2.5 };
    const p = prescribe({ exercise: cable, sessions: s, date: '2026-09-08', settings: { ...settings, profile, estimateUpTo: 15, fatigue: 'fixed' } })!;
    void lat;
    expect(needed).toBeGreaterThan(0);
    expect(p.range).toEqual({ low: 11, high: 13, rir: 2 });
    expect(p.sets.map((x) => x.weightKg)).toEqual([47.5, 45, 42.5, 42.5]);
  });
});

describe('the step limit', () => {
  const bench = ex('bench-press');
  it('the strength the proposal calculates with goes up by at most 5% per training', () => {
    // Strength 80 (60 kg x 8 with 2 in reserve), then a day with 70 kg x 8 with 1 in reserve: the smoothed strength
    // rises by more than 6%, and the proposal counts with 5%.
    const s: SessionInput[] = [
      { date: '2026-09-01', sets: [work(8, 60, 2), work(8, 60, 2), work(8, 60, 2)] },
      { date: '2026-09-08', sets: [work(8, 70, 1), work(8, 70, 1), work(8, 70, 1)] },
    ];
    const p = prescribe({ exercise: bench, sessions: s, date: '2026-09-15', settings })!;
    expect(p.strengthKg).toBeCloseTo(80 * 1.05, 6);
    expect(p.kind).toBe('capped');
    expect(p.reason).toContain('kracht');
    expect(p.reason).toContain('5%');
  });
  it('with the same goal a big jump stays held back', () => {
    // Three weeks with the same target (7 to 9, 2 in reserve); then an outlier from 60 to 75 kg.
    const plan = { low: 7, high: 9, rir: 2 };
    const s: SessionInput[] = [
      { date: '2026-09-01', sets: [work(8, 60, 2), work(8, 60, 2), work(8, 60, 2)] },
      { date: '2026-09-08', sets: [work(8, 60, 2), work(8, 60, 2), work(8, 60, 2)] },
      { date: '2026-09-15', sets: [work(8, 75, 1), work(8, 75, 1), work(8, 75, 1)] },
    ];
    const p = prescribe({ exercise: bench, sessions: s, date: '2026-09-22', settings, plan })!;
    // The strength of 60 x 8 with 2 in reserve is 80; the jump to 75 kg is held at 5%.
    expect(p.strengthKg).toBeCloseTo(84, 6);
    expect(p.sets[0].weightKg).toBeLessThanOrEqual(65);
    expect(p.kind).toBe('capped');
  });
  it('a wave in the range: the weight follows the conversion, even more than 10% up or down', () => {
    const three = (reps: number, kg: number) => [work(reps, kg, 2), work(reps, kg, 2), work(reps, kg, 2)];
    // Week 1: 4 to 6 with 80 kg x 5. Week 2: 7 to 9 with 72.5 kg x 8. Week 3: 2 to 4.
    const week12: SessionInput[] = [
      { date: '2026-09-01', sets: three(5, 80) },
      { date: '2026-09-08', sets: three(8, 72.5) },
    ];
    const lighter = prescribe({ exercise: bench, sessions: week12.slice(0, 1), date: '2026-09-08', settings, plan: { low: 7, high: 9, rir: 2 } })!;
    expect(lighter.sets[0].weightKg).toBeLessThan(80);
    const heavier = prescribe({ exercise: bench, sessions: week12, date: '2026-09-15', settings, plan: { low: 2, high: 4, rir: 2 } })!;
    // 16% heavier than last time, because the target asks for far fewer reps.
    expect(heavier.sets[0].weightKg).toBeGreaterThan(72.5 * 1.15);
    expect(heavier.kind).not.toBe('capped');
  });
  it('from few to many reps the weight may go down more than 10%', () => {
    const s: SessionInput[] = [{ date: '2026-09-01', sets: [work(3, 100, 2), work(3, 100, 2), work(3, 100, 2)] }];
    const p = prescribe({ exercise: bench, sessions: s, date: '2026-09-08', settings, plan: { low: 7, high: 9, rir: 2 } })!;
    expect(p.sets[0].weightKg).toBeLessThanOrEqual(87.5);
    expect(p.kind).not.toBe('capped');
  });
  it('after a better training does not go lighter than last time if you reached the range', () => {
    const s: SessionInput[] = [
      { date: '2026-09-01', sets: [work(8, 60, 2), work(8, 60, 2), work(8, 60, 2)] },
      { date: '2026-09-08', sets: [work(8, 67.5, 2), work(8, 67.5, 2), work(8, 67.5, 2)] },
    ];
    const p = prescribe({ exercise: bench, sessions: s, date: '2026-09-15', settings })!;
    expect(p.sets[0].weightKg).toBeGreaterThanOrEqual(65);
  });
  it('keeps at most 10% up per week', () => {
    const s: SessionInput[] = [
      { date: '2026-09-09', sets: [work(8, 60, 2), work(8, 60, 2), work(8, 60, 2)] },
      { date: '2026-09-12', sets: [work(8, 63, 2), work(8, 63, 2), work(8, 63, 2)] },
      { date: '2026-09-14', sets: [work(8, 70, 2), work(8, 70, 2), work(8, 70, 2)] },
    ];
    const p = prescribe({ exercise: bench, sessions: s, date: '2026-09-15', settings })!;
    // The base of the week is 60 kg, so at most 66, but never forced below what you already did.
    expect(p.sets[0].weightKg).toBeLessThanOrEqual(70);
  });
  it('goes down at most 10% per training', () => {
    const s: SessionInput[] = [
      { date: '2026-09-01', sets: [work(8, 100, 2), work(8, 100, 2), work(8, 100, 2)] },
      { date: '2026-09-04', sets: [work(3, 100, 2), work(3, 100, 2), work(3, 100, 2)] },
      { date: '2026-09-07', sets: [work(2, 100, 2), work(2, 100, 2), work(2, 100, 2)] },
    ];
    const p = prescribe({ exercise: ex('overhead-press'), sessions: s, date: '2026-09-10', settings })!;
    expect(p.sets[0].weightKg).toBeGreaterThanOrEqual(90);
  });
});

describe('widening the range for a coarse step', () => {
  it('extends the range if the step of the machine is too coarse', () => {
    // A cable in steps of 5 kg, target 7 to 9.
    const cable = ex('triceps-pushdown');
    const s: SessionInput[] = [{ date: '2026-09-01', sets: [work(8, 25, 2), work(8, 25, 2), work(8, 25, 2)] }];
    // Strength 25 x (1 + 10/30) = 33.3: with 2 in reserve 25 kg gives 8 reps and 30 kg only 1.
    const p = prescribe({ exercise: cable, sessions: s, date: '2026-09-08', settings })!;
    expect(p.range.low).toBe(7);
    const first = p.sets[0];
    expect(first.repsLow).toBe(7);
    expect(first.repsHigh).toBeGreaterThanOrEqual(9);
  });
  it('with the switch off the range stays and it is about more reps in reserve', () => {
    const cable = ex('triceps-pushdown');
    const off = resolveStrengthSettings({ widenRange: false });
    const s: SessionInput[] = [{ date: '2026-09-01', sets: [work(8, 25, 2), work(8, 25, 2), work(8, 25, 2)] }];
    const p = prescribe({ exercise: cable, sessions: s, date: '2026-09-08', settings: off })!;
    expect(p.sets[0].repsHigh).toBe(9);
    expect(p.widened).toBe(false);
  });
});

describe('with a coarse step the weight with the smallest expected miss', () => {
  // A cable in steps of 5 kg, target 14 to 16 reps with 2 in reserve.
  const cable = ex('triceps-pushdown');
  const plan = { low: 14, high: 16, rir: 2 };
  const run = (sets: SetLog[], over: object = {}) => prescribe({ exercise: cable, sessions: [{ date: '2026-09-01', sets }], date: '2026-09-08', settings: resolveStrengthSettings(over), plan })!;

  it('picks the heavier side if it is closer to the goal, with a lower bottom for that set', () => {
    // Strength 83.3: 50 kg gives 18 reps (2 above the top), 55 kg gives 13 (1 below the bottom).
    const p = run([work(18, 50, 2), work(18, 50, 2), work(18, 50, 2)]);
    expect(p.kind).toBe('coarse_heavier');
    expect(p.widened).toBe(false);
    expect(p.sets[0].weightKg).toBe(55);
    expect(p.sets[0].repsLow).toBe(13);
    expect(p.sets[0].repsHigh).toBe(16);
    expect(p.reason).toBe('De stap is hier te grof voor 14 tot 16 herhalingen. Met 55 kg haal je er naar verwachting 13, dichter bij je doel dan 50 kg.');
    // The later sets keep the range of the target: the bottom is not lowered there.
    for (const set of p.sets.slice(1)) expect(set.repsLow).toBeGreaterThanOrEqual(13);
  });
  it('compares the misses before rounding: 17,5 above the top against 13 below the bottom picks heavy', () => {
    // Strength 82.5: 50 kg gives 17.5 (1.5 above the top), 55 kg gives 13 (1 below the bottom). Rounded it would be
    // 17 against 13, an equal miss, and then it would stay light.
    const p = run([work(13, 55, 2), work(13, 55, 2), work(13, 55, 2)]);
    expect(p.kind).toBe('coarse_heavier');
    expect(p.sets[0].weightKg).toBe(55);
  });
  it('stays on the light side if that has the smallest miss, and widens the range', () => {
    // Strength 82: 50 kg gives 17.2 (1.2 above the top), 55 kg gives 12.7 (1.3 below the bottom).
    const p = run([work(9, 60, 2), work(9, 60, 2), work(9, 60, 2)]);
    expect(p.kind).toBe('widened');
    expect(p.sets[0].weightKg).toBe(50);
    expect(p.sets[0].repsHigh).toBe(17);
  });
  it('stays on the light side if the heavier one is further off', () => {
    // Strength 78.3: 50 kg gives 14 reps and simply fits; no coarse step.
    const p = run([work(15, 50, 2), work(15, 50, 2), work(15, 50, 2)]);
    expect(p.kind).not.toBe('coarse_heavier');
    expect(p.sets[0].weightKg).toBe(50);
  });
  it('with "Bereik verbreden" off the lighter weight stays and it is about more reps in reserve', () => {
    const p = run([work(18, 50, 2), work(18, 50, 2), work(18, 50, 2)], { widenRange: false });
    expect(p.kind).not.toBe('coarse_heavier');
    expect(p.sets[0].weightKg).toBe(50);
    expect(p.sets[0].repsHigh).toBe(16);
    expect(p.sets[0].rir).toBeGreaterThan(2);
  });
});

describe('fatigue per set, learned per exercise', () => {
  const bench = ex('bench-press');
  const ctx = { exercise: bench };
  // A training with working sets of equal strength that each end `drop` lower.
  const dropping = (date: string, drop: number, n = 4): SessionInput => ({
    date,
    sets: Array.from({ length: n }, () => work(10, 60, 2)).map((s, i) => ({ ...s, reps: 10, weightKg: 60 * (1 - drop) ** i })),
  });

  it('without pairs it is 3% and nothing has been learned', () => {
    expect(learnFatigue([], ctx, false)).toEqual({ perSet: FATIGUE_PER_SET, pairs: 0 });
    expect(learnFatigue([{ date: '2026-09-01', sets: [work(10, 60, 2)] }], ctx, false).pairs).toBe(0);
  });
  it('pulls towards 3% while there are few pairs and follows the exercise with many', () => {
    // Every set 10% lighter with the same reps is 10% less strength per step.
    const few = learnFatigue([dropping('2026-09-01', 0.1, 3)], ctx, false);
    expect(few.pairs).toBe(2);
    expect(few.perSet).toBeCloseTo((2 * 0.1 + 8 * 0.03) / 10, 3);
    const many = learnFatigue(Array.from({ length: 8 }, (_, i) => dropping(`2026-09-0${i + 1}`, 0.1)), ctx, false);
    expect(many.pairs).toBe(24);
    expect(many.perSet).toBeGreaterThan(0.08);
    expect(many.perSet).toBeLessThan(0.1);
  });
  it('keeps the drop between 1% and 12%', () => {
    const lots = (drop: number) => learnFatigue(Array.from({ length: 12 }, (_, i) => dropping(`2026-09-${String(i + 1).padStart(2, '0')}`, drop)), ctx, false).perSet;
    expect(lots(0.3)).toBe(FATIGUE_MAX);
    expect(lots(-0.2)).toBe(FATIGUE_MIN);
  });
  it('the median lets go of an outlier', () => {
    const odd: SessionInput = { date: '2026-09-20', sets: [work(10, 60, 2), work(10, 30, 2), work(10, 60, 2), work(10, 60, 2)] };
    const base = Array.from({ length: 6 }, (_, i) => ({ date: `2026-09-0${i + 1}`, sets: [work(10, 60, 2), work(10, 60, 2), work(10, 60, 2)] }));
    expect(learnFatigue([...base, odd], ctx, false).perSet).toBeLessThan(0.05);
  });
  it('counts no warm-up sets, sets without RIR or sets far from failure', () => {
    const noisy: SessionInput = { date: '2026-09-01', sets: [{ ...work(5, 30, 4), kind: 'warmup' }, work(10, 60, 2), work(10, 40), work(10, 60, 2), work(10, 40, 5), work(10, 60, 2)] };
    expect(learnFatigue([noisy], ctx, false).pairs).toBe(0);
  });
  it('a warm-up set between working sets breaks the pair', () => {
    const between: SessionInput = { date: '2026-09-01', sets: [work(10, 60, 2), { ...work(5, 30, 4), kind: 'warmup' }, work(10, 60, 2)] };
    expect(learnFatigue([between], ctx, false).pairs).toBe(0);
  });
  it('a set with an assumed RIR does not count: then the model would learn back its own prediction', () => {
    const untouched: SessionInput = { date: '2026-09-01', sets: [{ ...work(8, 60, 2), rirAssumed: true }, { ...work(6, 60, 2), rirAssumed: true }, { ...work(6, 60, 2), rirAssumed: true }] };
    expect(learnFatigue([untouched], ctx, true).pairs).toBe(0);
    const mixed: SessionInput = { date: '2026-09-02', sets: [work(10, 60, 2), { ...work(9, 60, 2), rirAssumed: true }, work(9, 60, 2)] };
    expect(learnFatigue([mixed], ctx, true).pairs).toBe(0);
  });
  it('with equal working sets only pairs with the same weight count', () => {
    const mixed: SessionInput = { date: '2026-09-01', sets: [work(10, 60, 2), work(10, 60, 2), work(10, 50, 2), work(10, 50, 2)] };
    expect(learnFatigue([mixed], ctx, true).pairs).toBe(2);
    expect(learnFatigue([mixed], ctx, false).pairs).toBe(3);
  });
  it('the prescription uses the learned drop, and "Vast 3%" the fixed one', () => {
    const sessions = Array.from({ length: 6 }, (_, i) => dropping(`2026-09-0${i + 1}`, 0.1));
    const learned = prescribe({ exercise: bench, sessions, date: '2026-09-10', settings })!;
    const fixed = prescribe({ exercise: bench, sessions, date: '2026-09-10', settings: resolveStrengthSettings({ fatigue: 'fixed' }) })!;
    expect(fixed.fatiguePerSet).toBe(FATIGUE_PER_SET);
    expect(learned.fatiguePerSet).toBeGreaterThan(0.06);
    // A bigger drop gives a lighter last set.
    expect(learned.sets.at(-1)!.weightKg).toBeLessThan(fixed.sets.at(-1)!.weightKg);
  });
});

describe('missed and extra reps, and tired legs', () => {
  const squat = ex('back-squat');
  const history: SessionInput[] = [
    { date: '2026-09-01', sets: [work(8, 80, 2), work(8, 80, 2), work(8, 80, 2)] },
    { date: '2026-09-08', sets: [work(8, 80, 2), work(8, 80, 2), work(8, 80, 2)] },
  ];
  it('with tired legs the weight stays and the goal is one rep lower', () => {
    const calm = prescribe({ exercise: squat, sessions: history, date: '2026-09-15', settings })!;
    const tired = prescribe({ exercise: squat, sessions: history, date: '2026-09-15', settings, tired: { because: 'een bergtocht gisteren' } })!;
    expect(tired.kind).toBe('tired');
    expect(tired.sets[0].weightKg).toBe(80);
    expect(tired.sets[0].repsLow).toBe(calm.range.low - 1);
    expect(tired.reason).toContain('bergtocht gisteren');
  });
  it('tired legs do nothing for an upper body exercise', () => {
    const p = prescribe({ exercise: ex('bench-press'), sessions: history, date: '2026-09-15', settings, tired: { because: 'een bergtocht gisteren' } })!;
    expect(p.kind).not.toBe('tired');
  });
  it('twice clearly below expectation without fatigue: 5% lighter', () => {
    const s: SessionInput[] = [
      { date: '2026-09-01', sets: [work(10, 80, 2), work(10, 80, 2), work(10, 80, 2)] },
      { date: '2026-09-08', sets: [work(6, 80, 2), work(6, 80, 2), work(6, 80, 2)] },
      { date: '2026-09-15', sets: [work(6, 80, 2), work(6, 80, 2), work(6, 80, 2)] },
    ];
    const p = prescribe({ exercise: ex('bench-press'), sessions: s, date: '2026-09-22', settings })!;
    expect(p.kind).toBe('two_under');
    expect(p.sets[0].weightKg).toBeLessThanOrEqual(76);
    expect(p.sets[0].weightKg).toBeGreaterThanOrEqual(72);
  });
  it('twice below expectation with tired legs is no reason to go lighter', () => {
    const s: SessionInput[] = [
      { date: '2026-09-01', sets: [work(10, 80, 2), work(10, 80, 2), work(10, 80, 2)] },
      { date: '2026-09-08', sets: [work(6, 80, 2), work(6, 80, 2), work(6, 80, 2)], legsTired: true },
      { date: '2026-09-15', sets: [work(6, 80, 2), work(6, 80, 2), work(6, 80, 2)], legsTired: true },
    ];
    const p = prescribe({ exercise: squat, sessions: s, date: '2026-09-22', settings })!;
    expect(p.kind).not.toBe('two_under');
  });
  it('extra reps make next time heavier, within the step limit', () => {
    const s: SessionInput[] = [{ date: '2026-09-01', sets: [work(8, 60, 2), work(8, 60, 2), work(8, 60, 2)] }, { date: '2026-09-08', sets: [work(10, 60, 2), work(10, 60, 2), work(10, 60, 2)] }];
    const p = prescribe({ exercise: ex('bench-press'), sessions: s, date: '2026-09-15', settings })!;
    expect(p.sets[0].weightKg).toBeGreaterThan(60);
    expect(p.sets[0].weightKg).toBeLessThanOrEqual(65);
  });
  it('after a break the sentence says that we start carefully', () => {
    const p = prescribe({ exercise: ex('bench-press'), sessions: history, date: '2026-11-15', settings })!;
    expect(p.kind).toBe('pause');
  });
});

describe('warm-up sets', () => {
  const squat = ex('back-squat');
  const profile = settings.profile;
  const candidates = candidatesFor(squat, profile, { lastExternalKg: 100 })!;
  it('smart: a light set and a set close to the working weight, rounded to plates', () => {
    const w = warmupSets(settings, squat, candidates, 60, 80)!;
    expect(w.map((x) => x.reps)).toEqual([8, 4]);
    expect(w.every((x) => x.weightKg < 60 && x.weightKg >= 20)).toBe(true);
    expect(w[0].weightKg).toBeLessThan(w[1].weightKg);
  });
  it('a heavy working weight (more than three times the empty bar) gets a third, light set', () => {
    expect(warmupSets(settings, squat, candidates, 100, 133)).toHaveLength(3);
    expect(warmupSets(settings, squat, candidates, 60, 80)).toHaveLength(2);
  });
  it('schema: 40, 60 and 80 percent of the first working weight for 5, 5 and 3', () => {
    const w = warmupSets(resolveStrengthSettings({ warmup: 'scheme' }), squat, candidates, 100, 133);
    expect(w).toEqual([{ weightKg: 40, reps: 5 }, { weightKg: 60, reps: 5 }, { weightKg: 80, reps: 3 }]);
  });
  it('a barbell exercise with a small share of bodyweight (barbell row) does get them', () => {
    const row = ex('barbell-row');
    const rowCandidates = candidatesFor(row, profile, { lastExternalKg: 45, bodyKg: 85 })!;
    expect(warmupSets(settings, row, rowCandidates, 45, 70).length).toBeGreaterThan(0);
  });
  it('off: no warm-up sets', () => {
    expect(warmupSets(resolveStrengthSettings({ warmup: 'off' }), squat, candidates, 100, 133)).toEqual([]);
  });
  it('a light weight, an isolation exercise or bodyweight gets none', () => {
    expect(warmupSets(settings, squat, candidates, 30, 42)).toEqual([]);
    const curl = ex('dumbbell-curl');
    expect(warmupSets(settings, curl, candidatesFor(curl, profile, {})!, 14, 20)).toEqual([]);
    const pull = ex('pull-up');
    expect(warmupSets(settings, pull, candidatesFor(pull, profile, { bodyKg: 80 })!, 10, 120)).toEqual([]);
  });
  it('never goes under the empty bar and drops duplicate sets', () => {
    const w = warmupSets(resolveStrengthSettings({ warmup: 'scheme' }), squat, candidates, 45, 60);
    expect(w.every((x) => x.weightKg >= 20)).toBe(true);
    expect(new Set(w.map((x) => x.weightKg)).size).toBe(w.length);
  });
  it('for a second exercise of the same pattern it stays at one feeler set', () => {
    const w = warmupSets(settings, squat, candidates, 100, 133, 'feel');
    expect(w).toEqual([{ weightKg: 65, reps: 5 }]);
  });
});

describe('afleidingen', () => {
  it('the top set is the heaviest working set', () => {
    const top = topSetOf([work(10, 40, 2), { ...work(5, 90), kind: 'warmup' }, work(6, 50, 1), work(5, 50, 0)], { exercise: ex('bench-press') })!;
    expect(top).toMatchObject({ weightKg: 50, reps: 6, rir: 1 });
  });
  it('the range follows the last two trainings and stays within a band', () => {
    const pts = analyseSessions(
      [{ date: '2026-09-01', sets: [work(11, 40, 2), work(12, 40, 2)] }, { date: '2026-09-08', sets: [work(13, 40, 2), work(12, 40, 3)] }],
      { exercise: ex('bench-press') },
    );
    expect(deriveRange(pts)).toEqual({ low: 11, high: 13, rir: 2 });
  });
  it('the reference weight is the weight the estimate can handle at the middle of the range', () => {
    const e = 70 * (1 + 10 / 30);
    const ref = referenceWeight(e, { low: 7, high: 9, rir: 2 }, { exercise: ex('bench-press') })!;
    expect(ref.reps).toBe(8);
    expect(ref.weightKg).toBe(70);
  });
});

describe('assisted pull-ups from a MacroFactor export', () => {
  const pull = ex('assisted-pull-up');
  const rows = (weight: number, date: string) => [
    ['Date', 'Workout', 'Exercise', 'Set Type', 'Weight (kg)', 'Reps', 'RIR', 'Duration'],
    [`${date} 18:00`, 'Boven', 'Machine-Assisted Pull-Up', 'Standard', weight, 8, 2, '50:00'],
    [`${date} 18:05`, 'Boven', 'Machine-Assisted Pull-Up', 'Standard', weight, 8, 2, '50:00'],
  ];
  const sessionFrom = (weight: number, date: string): SessionInput => {
    const w = readMacroFactorRows(rows(weight, date)).workouts[0];
    return { date, sets: (w.exercises[0].loggedSets ?? w.exercises[0].sets).map((s) => ({ reps: s.reps, ...(s.weightKg !== undefined ? { weightKg: s.weightKg } : {}), ...(s.rir !== undefined ? { rir: s.rir } : {}) })) };
  };
  it('keeps a negative weight from the export', () => {
    const w = readMacroFactorRows(rows(-30, '2026-09-01')).workouts[0];
    expect(w.exercises[0].sets.map((s) => s.weightKg)).toEqual([-30, -30]);
    expect(w.exercises[0].top.weightKg).toBe(-30);
  });
  it('calculates from import to prescription with the assistance included', () => {
    const sessions = [sessionFrom(-30, '2026-09-01'), sessionFrom(-30, '2026-09-04')];
    const rx = prescribe({ exercise: pull, sessions, date: '2026-09-08', settings, bodyKg: 80 })!;
    // The load is 80 - 30 = 50 kg, not the full 80 kg without help.
    expect(rx.strengthKg).toBeCloseTo(50 * (1 + 10 / 30), 3);
    expect(rx.sets[0].weightKg).toBeLessThanOrEqual(0);
    expect(rx.sets[0].weightKg).toBeGreaterThanOrEqual(-35);
  });
  it('without a weight on an assisted machine there is no estimate and no proposal', () => {
    const noWeight: SessionInput = { date: '2026-09-01', sets: [{ reps: 8, rir: 2 }, { reps: 8, rir: 2 }] };
    expect(estimateSet({ reps: 8, rir: 2 }, { exercise: pull, bodyKg: 80 })).toBeUndefined();
    expect(prescribe({ exercise: pull, sessions: [noWeight, { ...noWeight, date: '2026-09-04' }], date: '2026-09-08', settings, bodyKg: 80 })).toBeUndefined();
  });
  it('an assistance of 5 kg only appears if that step exists', () => {
    const sessions = [sessionFrom(-30, '2026-09-01'), sessionFrom(-30, '2026-09-04'), sessionFrom(-30, '2026-09-07')];
    const coarse = resolveStrengthSettings({ profiles: [{ ...settings.profile, exerciseStepKg: { 'assisted-pull-up': 10 } }], activeProfileId: settings.profile.id });
    const rx = prescribe({ exercise: pull, sessions, date: '2026-09-10', settings: coarse, bodyKg: 80 })!;
    expect(rx.sets.every((s) => Math.abs(s.weightKg) % 10 === 0)).toBe(true);
    const fine = prescribe({ exercise: pull, sessions, date: '2026-09-10', settings, bodyKg: 80 })!;
    expect(fine.sets.every((s) => Math.abs(s.weightKg) % 5 === 0)).toBe(true);
  });
});

describe('the sentence with a lighter prescription', () => {
  const bench = ex('bench-press');
  const s = (date: string, rows: [number, number, number?][]): SessionInput => ({ date, sets: rows.map(([reps, w, rir]) => work(reps, w, rir)) });
  it('does not say "kracht lager" if the smoothed strength did not drop', () => {
    // Last time below the range of 7 to 9: the strength did rise, the weight was too heavy.
    const sessions = [s('2026-09-01', [[8, 60, 2], [8, 60, 2]]), s('2026-09-05', [[8, 60, 2], [8, 60, 2]]), s('2026-09-08', [[5, 70, 2], [5, 70, 2]])];
    const points = analyseSessions(sessions, { exercise: bench });
    expect(points[2].smoothed!).toBeGreaterThan(points[1].smoothed!);
    const rx = prescribe({ exercise: bench, sessions, date: '2026-09-12', settings })!;
    expect(rx.reason).not.toContain('geschatte kracht is wat lager');
    expect(rx.reason).not.toContain('geschatte kracht is gedaald');
    // Last time 5 reps with a target of 7 to 9: another target than now.
    if (rx.kind === 'down') expect(rx.reason).toContain('Deze keer vraagt het programma 7 tot 9 herhalingen, meer dan vorige keer');
  });
  it('says with the same goal that you were below the range last time', () => {
    // Last time 6 reps with 7 to 9: the same target, just below it.
    const sessions = [s('2026-09-01', [[8, 60, 2], [8, 60, 2]]), s('2026-09-05', [[8, 60, 2], [8, 60, 2]]), s('2026-09-08', [[6, 70, 2], [6, 70, 2]])];
    const rx = prescribe({ exercise: bench, sessions, date: '2026-09-12', settings, plan: { low: 7, high: 9, rir: 2 } })!;
    expect(rx.kind).toBe('down');
    expect(rx.reason).toContain('Vorige keer zat je onder de 7 tot 9 herhalingen');
    expect(rx.reason).not.toContain('Deze keer vraagt');
  });
  it('says with another goal that the programme now asks more, with the range of now', () => {
    // Last time a wave of 4 to 6, now 11 to 13: a lighter weight, and the sentence is about now.
    const sessions = [s('2026-09-01', [[5, 80, 2], [5, 80, 2]]), s('2026-09-05', [[5, 80, 2], [5, 80, 2]]), s('2026-09-08', [[5, 80, 2], [5, 80, 2]])];
    const rx = prescribe({ exercise: bench, sessions, date: '2026-09-12', settings, plan: { low: 11, high: 13, rir: 2 } })!;
    expect(rx.sets[0].weightKg).toBeLessThan(80);
    expect(rx.reason).toBe('Deze keer vraagt het programma 11 tot 13 herhalingen, meer dan vorige keer, dus een lichter gewicht.');
  });
  it('does say it if strength really dropped', () => {
    const sessions = [s('2026-09-01', [[8, 70, 2], [8, 70, 2]]), s('2026-09-05', [[8, 70, 2], [8, 70, 2]]), s('2026-09-08', [[6, 65, 2], [6, 65, 2]])];
    const points = analyseSessions(sessions, { exercise: bench });
    expect(points[2].smoothed!).toBeLessThan(points[1].smoothed!);
    const rx = prescribe({ exercise: bench, sessions, date: '2026-09-12', settings })!;
    if (rx.kind === 'down') expect(rx.reason).toContain('kracht is wat lager');
  });
});

describe('warm-up runs cleanly', () => {
  const bench = ex('bench-press');
  const squat = ex('back-squat');
  const check = (w: { weightKg: number; reps: number }[]) => {
    for (let i = 1; i < w.length; i++) {
      expect(w[i].reps).toBeLessThanOrEqual(w[i - 1].reps);
      expect(w[i].weightKg).toBeGreaterThan(w[i - 1].weightKg);
    }
  };
  it('the reps are never higher than on the set before', () => {
    for (const [e, first, strength] of [[bench, 67.5, 88], [bench, 80, 100], [squat, 140, 180], [squat, 100, 133], [squat, 200, 260]] as const) {
      const c = candidatesFor(e, settings.profile, { lastExternalKg: first })!;
      check(warmupSets(settings, e, c, first, strength));
    }
  });
  it('heavy starts light with 10 reps, then 8 and 4', () => {
    const c = candidatesFor(squat, settings.profile, { lastExternalKg: 140 })!;
    expect(warmupSets(settings, squat, c, 140, 180).map((x) => x.reps)).toEqual([10, 8, 4]);
  });
});

describe('a weight the profile does not know', () => {
  const s = (date: string, w: number): SessionInput => ({ date, sets: [work(10, w, 2), work(10, w, 2)] });
  it('an EZ bar of 12,5 kg with a lightest barbell of 15 gives no proposal', () => {
    const curl = ex('barbell-curl');
    const input = { exercise: curl, sessions: [s('2026-09-01', 12.5), s('2026-09-04', 12.5)], date: '2026-09-08', settings };
    expect(lastWeightMismatch(input)).toBe(true);
    expect(prescribe(input)).toBeUndefined();
  });
  it('a dumbbell that is not in the rack gives no proposal', () => {
    const db = ex('dumbbell-bench-press');
    const input = { exercise: db, sessions: [s('2026-09-01', 23), s('2026-09-04', 23)], date: '2026-09-08', settings };
    expect(lastWeightMismatch(input)).toBe(true);
    expect(prescribe(input)).toBeUndefined();
  });
  it('a cable or machine with another step just keeps giving a proposal', () => {
    const fly = ex('cable-fly');
    const input = { exercise: fly, sessions: [s('2026-09-01', 17.5), s('2026-09-04', 17.5)], date: '2026-09-08', settings };
    expect(lastWeightMismatch(input)).toBe(false);
    expect(prescribe(input)).toBeDefined();
  });
  it('a rounding difference of about 0,1 kg (pounds from an export) still counts as the same weight', () => {
    const db = ex('dumbbell-bench-press');
    const near = { exercise: db, sessions: [s('2026-09-01', 22.55), s('2026-09-04', 22.55)], date: '2026-09-08', settings };
    expect(lastWeightMismatch(near)).toBe(false);
    const far = { exercise: db, sessions: [s('2026-09-01', 22.7), s('2026-09-04', 22.7)], date: '2026-09-08', settings };
    expect(lastWeightMismatch(far)).toBe(true);
  });
  it('a weight that is possible just gives a proposal', () => {
    const db = ex('dumbbell-bench-press');
    const input = { exercise: db, sessions: [s('2026-09-01', 22.5), s('2026-09-04', 22.5)], date: '2026-09-08', settings };
    expect(lastWeightMismatch(input)).toBe(false);
    expect(prescribe(input)).toBeDefined();
  });
});

describe('rounding to the nearest weight is not a step', () => {
  const db = ex('incline-dumbbell-press');
  const s = (date: string, w: number): SessionInput => ({ date, sets: [work(10, w, 2), work(10, w, 2)] });
  const run = (w: number) => prescribe({ exercise: db, sessions: [s('2026-09-01', w), s('2026-09-04', w)], date: '2026-09-08', settings, plan: { low: 8, high: 12, rir: 2 }, nearestOnMismatch: true })!;
  it('24 kg becomes 25 kg and that is not called a step heavier', () => {
    const p = run(24);
    expect(p.sets[0].weightKg).toBe(25);
    expect(p.kind).toBe('same');
    expect(p.reason).not.toContain('stap zwaarder');
    expect(p.notice).toBeDefined();
  });
  it('23 kg becomes 22,5 kg and that is not called a step lighter', () => {
    const p = run(23);
    expect(p.sets[0].weightKg).toBe(22.5);
    expect(p.kind).toBe('same');
    expect(p.reason).not.toContain('lichter');
  });
});

describe('a last weight your gym cannot make: the sentences fit the weight that is asked', () => {
  const db = ex('incline-dumbbell-press');
  // A rack of 1, 3, 5, 7, 9, 11.5, 14 and so on.
  const profile = { ...DEFAULT_PROFILE, dumbbells: { startKg: 1, stepKg: 2, upToKg: 10, thenStepKg: 2.5, maxKg: 50 } };
  const rack = [1, 3, 5, 7, 9, ...Array.from({ length: 16 }, (_, i) => 11.5 + 2.5 * i)];
  const ask = (kg: number, reps: number, rir: number, over: Parameters<typeof resolveStrengthSettings>[0] = {}) => {
    const sets = [work(reps, kg, rir), work(reps, kg, rir)];
    return prescribe({ exercise: db, sessions: [{ date: '2026-09-01', sets }, { date: '2026-09-04', sets }], date: '2026-09-08', settings: resolveStrengthSettings({ profiles: [profile], activeProfileId: profile.id, ...over }), plan: { low: 10, high: 15, rir: 2 }, nearestOnMismatch: true })!;
  };

  it('more reps than last time asks 7 kg, and no sentence calls another weight the one below it', () => {
    const p = ask(10, 3, 1);
    expect(p.sets[0].weightKg).toBe(7);
    expect(p.notice).toBe('Je vorige gewicht (10 kg) past niet bij je sportschool. Forge vraagt alleen gewichten die je wel hebt. Klopt dat niet? Pas je sportschool aan, in het menu van de oefening of in de instellingen.');
  });

  it('the top reached at 10 kg goes to 11.5, and that is 1.5 kg more and not 2.5', () => {
    const p = ask(10, 15, 2);
    expect(p.sets[0].weightKg).toBe(11.5);
    expect(p.raised).toMatchObject({ fromKg: 10, stepKg: 1.5 });
    expect(p.reason).toBe('1,5 kg erbij, je haalde vorige keer 15 met 2 over.');
  });

  it('the top reached at a weight that rounds up goes to that weight, not one further', () => {
    for (const progression of ['weight_first', 'reps_first'] as const) {
      const p = ask(28, 15, 2, { progression });
      expect(p.sets[0].weightKg, progression).toBe(29);
    }
  });

  it('the nearest weight is not called the same weight', () => {
    const p = ask(16, 11, 2);
    expect(p.sets[0].weightKg).toBe(16.5);
    expect(p.kind).toBe('same');
    expect(p.reason).toBe('Dit gewicht ligt het dichtst bij dat van vorige keer.');
  });

  it('over many weights and reps: heavier is heavier, lighter is lighter, and the notice names only your last weight', () => {
    for (let kg = 4; kg <= 40; kg += 0.5) {
      if (rack.includes(kg)) continue;
      for (const reps of [3, 6, 9, 12, 15, 17]) {
        for (const rir of [0, 1, 2, 3]) {
          const p = ask(kg, reps, rir);
          const now = p.sets[0].weightKg;
          const at = `${kg} kg x ${reps}, ${rir} over: ${now} kg, ${p.reason}`;
          expect(rack, at).toContain(now);
          expect(p.notice!.match(/[\d,]+ kg/g), at).toEqual([`${String(kg).replace('.', ',')} kg`]);
          expect(p.reason, at).not.toMatch(/[Zz]elfde gewicht|blijft gelijk/);
          if (/stap zwaarder|erbij|gewicht gaat rustig omhoog/.test(p.reason)) expect(now, at).toBeGreaterThan(kg);
          if (/stap lichter|iets lichter|5% lichter|gewicht gaat rustig omlaag/.test(p.reason)) expect(now, at).toBeLessThan(kg);
        }
      }
    }
  });
});

describe('tired legs and the goal in reps', () => {
  it('a squat of 100 x 6 with range 6 to 8 may get 5 as goal on tired legs', () => {
    const squat = ex('back-squat');
    const sessions: SessionInput[] = [
      { date: '2026-09-01', sets: [work(6, 100, 2), work(6, 100, 2)] },
      { date: '2026-09-08', sets: [work(6, 100, 2), work(6, 100, 2)] },
    ];
    const p = prescribe({ exercise: squat, sessions, date: '2026-09-15', settings, plan: { low: 6, high: 8, rir: 2 }, tired: { because: 'een bergtocht gisteren' } })!;
    expect(p.kind).toBe('tired');
    expect(p.sets[0].repsLow).toBe(5);
    expect(p.targetReps).toBeLessThan(6);
  });
});

describe('warm-up set with a negative external weight', () => {
  it('is left out instead of the lightest dumbbell', () => {
    const row = ex('barbell-row');
    const cands = candidatesFor(row, settings.profile, { lastExternalKg: 20, bodyKg: 200 })!;
    const w = warmupSets(settings, row, cands, 40, 20, 'full', 200);
    // 40% of a strength of 20 kg is 8 kg, less than the 16 kg of body weight in this row.
    expect(w).toEqual([]);
  });
});

describe('starting lighter after a break', () => {
  const bench = ex('bench-press');
  const three = (reps: number, kg: number) => [work(reps, kg, 2), work(reps, kg, 2), work(reps, kg, 2)];
  const sessions: SessionInput[] = [
    { date: '2026-06-01', sets: three(8, 60) },
    { date: '2026-06-08', sets: three(8, 60) },
  ];
  it('up to and including 28 days the proposal starts at the last level', () => {
    const p = prescribe({ exercise: bench, sessions, date: '2026-07-06', settings })!;
    expect(p.kind).toBe('pause');
    expect(p.reason).toContain('laatste niveau');
    expect(p.strengthKg).toBeCloseTo(80, 6);
  });
  it('after more than 28 days it calculates with 5% less strength and says so', () => {
    const p = prescribe({ exercise: bench, sessions, date: '2026-07-07', settings })!;
    expect(p.kind).toBe('pause');
    expect(p.reason).toBe('Je deed dit meer dan vier weken niet, dus het voorstel begint iets lichter. Na deze training volgt een nieuw voorstel.');
    expect(p.strengthKg).toBeCloseTo(80 * 0.95, 6);
    expect(p.sets[0].weightKg).toBeLessThan(60);
  });
  it('does not say a lighter start when the weight cannot go down', () => {
    const empty: SessionInput[] = [{ date: '2026-06-08', sets: three(8, 20) }];
    const p = prescribe({ exercise: bench, sessions: empty, date: '2026-07-07', settings })!;
    expect(p.sets[0].weightKg).toBe(20);
    expect(p.reason).toContain('wat minder kracht');
  });
  it('with the setting off it stays at the last level', () => {
    const off = resolveStrengthSettings({ lighterAfterBreak: false });
    const p = prescribe({ exercise: bench, sessions, date: '2026-07-07', settings: off })!;
    expect(p.strengthKg).toBeCloseTo(80, 6);
    expect(p.reason).toContain('laatste niveau');
  });
  it('if only this exercise rested while you did do strength training, it is not a break from training', () => {
    const p = prescribe({ exercise: bench, sessions, date: '2026-07-07', settings, lastStrengthDate: '2026-07-03' })!;
    expect(p.strengthKg).toBeCloseTo(80, 6);
    expect(p.reason).toContain('laatste niveau');
    // When the last strength training was also more than four weeks ago, it does get lighter.
    const q = prescribe({ exercise: bench, sessions, date: '2026-07-07', settings, lastStrengthDate: '2026-06-08' })!;
    expect(q.strengthKg).toBeCloseTo(80 * 0.95, 6);
  });
  it('lastDateBefore gives the last day before a date', () => {
    expect(lastDateBefore(['2026-06-01', '2026-07-03', '2026-07-09'], '2026-07-07')).toBe('2026-07-03');
    expect(lastDateBefore(['2026-07-09'], '2026-07-07')).toBeUndefined();
  });
});

describe('dumbbells as a total', () => {
  const press = ex('dumbbell-bench-press');
  const three = (kg: number, reps = 8, rir = 2) => [work(reps, kg, rir), work(reps, kg, rir), work(reps, kg, rir)];
  const run = (log: SessionInput[], mode?: 'auto' | 'each' | 'total') =>
    prescribe({ exercise: press, sessions: log, date: '2026-09-22', settings: resolveStrengthSettings(mode ? { dumbbellLog: mode } : undefined), plan: { low: 7, high: 9, rir: 2 } });
  const totals: SessionInput[] = [
    { date: '2026-09-01', sets: three(56) },
    { date: '2026-09-08', sets: three(60) },
    { date: '2026-09-15', sets: three(60) },
  ];
  it('automatic: a logbook with totals is read as a total', () => {
    const p = run(totals)!;
    expect(p).toBeDefined();
    expect(p.dumbbellTotal).toBe(true);
    // The sum of two equal dumbbells from the rack: 60 is 2 x 30, in steps of 5.
    expect(p.sets[0].weightKg % 5).toBe(0);
    expect(p.sets[0].weightKg).toBeGreaterThan(50);
    expect(p.kind).not.toBe('widened');
    expect(describePlannedSet(press, p.sets[0], true)).toContain('(2 x ');
  });
  it('automatic: weights logged per dumbbell stay per dumbbell', () => {
    const each: SessionInput[] = [{ date: '2026-09-01', sets: three(27.5) }, { date: '2026-09-08', sets: three(30) }, { date: '2026-09-15', sets: three(30) }];
    const p = run(each)!;
    expect(p.dumbbellTotal).toBeUndefined();
    expect(p.sets[0].weightKg).toBeLessThanOrEqual(35);
  });
  it('"Per dumbbell" never reads a total', () => {
    expect(run(totals, 'each')?.dumbbellTotal).toBeUndefined();
  });
  it('"Totaal van twee" reads every weight as a total, even if it fits under the rack', () => {
    const light: SessionInput[] = [{ date: '2026-09-01', sets: three(20) }, { date: '2026-09-08', sets: three(20) }];
    expect(run(light, 'total')?.dumbbellTotal).toBe(true);
    expect(run(light, 'auto')?.dumbbellTotal).toBeUndefined();
  });
  describe('a source that logs the total of two (MacroFactor)', () => {
    const lateral = ex('lateral-raise');
    const go = (log: SessionInput[], mode?: 'auto' | 'each' | 'total') =>
      prescribe({ exercise: lateral, sessions: log, date: '2026-09-22', settings: resolveStrengthSettings(mode ? { dumbbellLog: mode } : undefined), plan: { low: 10, high: 12, rir: 2 }, nearestOnMismatch: true })!;
    const source = (date: string, kg: number): SessionInput => ({ date, sets: three(kg), totalSource: true });
    const hand = (date: string, kg: number, forgeKg?: number): SessionInput => ({ date, sets: three(kg).map((x) => ({ ...x, ...(forgeKg ? { forgeKg } : {}) })) });

    it('is asked per dumbbell, because that is what you take from the rack', () => {
      const p = go([source('2026-09-01', 20), source('2026-09-08', 20), source('2026-09-15', 20)]);
      const same = go([hand('2026-09-01', 10), hand('2026-09-08', 10), hand('2026-09-15', 10)]);
      expect(p.dumbbellTotal).toBeUndefined();
      expect(p.sets.map((x) => x.weightKg)).toEqual(same.sets.map((x) => x.weightKg));
    });
    it('changing over to Forge halfway is one line, in both orders', () => {
      const all = go([hand('2026-09-01', 10), hand('2026-09-08', 10), hand('2026-09-15', 10)]).sets.map((x) => x.weightKg);
      expect(go([source('2026-09-01', 20), hand('2026-09-08', 10), hand('2026-09-15', 10)]).sets.map((x) => x.weightKg)).toEqual(all);
      expect(go([hand('2026-09-01', 10), hand('2026-09-08', 10), source('2026-09-15', 20)]).sets.map((x) => x.weightKg)).toEqual(all);
    });
    it('a training that followed a total asked by Forge does not double your strength', () => {
      const p = go([source('2026-09-01', 20), source('2026-09-08', 20), hand('2026-09-15', 20, 20)]);
      expect(p.sets[0].weightKg).toBeLessThanOrEqual(12);
      // The same weight without Forge asking for it is your own number, so it stays.
      const typed = [source('2026-09-01', 20), source('2026-09-08', 20), hand('2026-09-15', 20)];
      expect(onDumbbellBasis(lateral, resolveStrengthSettings(undefined), typed)[2].sets).toBe(typed[2].sets);
    });
    it('somebody whose own logs are totals keeps totals', () => {
      const press = ex('dumbbell-bench-press');
      const settings = resolveStrengthSettings(undefined);
      const heavy = settings.profile.dumbbells.maxKg + 10;
      const p = prescribe({ exercise: press, sessions: [source('2026-09-01', heavy), hand('2026-09-08', heavy), hand('2026-09-15', heavy)], date: '2026-09-22', settings, plan: { low: 8, high: 12, rir: 2 }, nearestOnMismatch: true })!;
      expect(p.dumbbellTotal).toBe(true);
      expect(p.sets[0].weightKg).toBeGreaterThan(heavy * 0.8);
    });
    // Made-up lifters who once came from such a source and now type per hand, always near what Forge asked.
    const auto = resolveStrengthSettings(undefined);
    const kgs = (e: typeof lateral, log: SessionInput[]) => onDumbbellBasis(e, auto, log).map((s) => s.sets[0].weightKg);
    const press = ex('dumbbell-bench-press');
    it('a light day does not halve the ordinary trainings after it', () => {
      const own = [20, 12, 20, 20, 20].map((kg, i) => hand(`2026-09-0${i + 2}`, kg, kg));
      expect(kgs(press, [source('2026-09-01', 40), ...own])).toEqual([20, 20, 12, 20, 20, 20]);
    });
    it('a weight per hand far above what Forge asked is your own', () => {
      const own = [4, 6, 6, 6].map((kg, i) => hand(`2026-09-0${i + 2}`, kg, 4));
      expect(kgs(lateral, [source('2026-09-01', 8), ...own])).toEqual([4, 4, 6, 6, 6]);
      expect(kgs(press, [source('2026-09-01', 20), ...[1, 2, 3].map((i) => hand(`2026-09-0${i + 1}`, 20, 10))])).toEqual([10, 20, 20, 20]);
    });
    it('once Forge asks per hand, a heavier training is never halved', () => {
      expect(kgs(press, [source('2026-12-01', 40), hand('2027-01-05', 32, 30)])).toEqual([20, 32]);
    });
    it('half of a total above the rack is still a weight per hand, also when you follow it', () => {
      const heavy = auto.profile.dumbbells.maxKg + 5;
      const log = [source('2026-09-01', 2 * heavy), source('2026-09-05', 2 * heavy), hand('2026-09-09', heavy, heavy)];
      const read = onDumbbellBasis(press, auto, log);
      expect(read.map((s) => s.sets[0].weightKg)).toEqual([heavy, heavy, heavy]);
      expect(onDumbbellBasis(press, auto, read)).toBe(read);
      for (const list of [log, read]) {
        const p = prescribe({ exercise: press, sessions: list, date: '2026-09-22', settings: auto, plan: { low: 8, high: 12, rir: 2 }, nearestOnMismatch: true })!;
        expect(p.dumbbellTotal).toBeUndefined();
      }
    });
    it('a followed total above the rack says nothing about how you log yourself', () => {
      const heavy = auto.profile.dumbbells.maxKg + 10;
      const log = [source('2026-09-01', heavy), hand('2026-09-08', heavy, heavy), hand('2026-09-15', heavy / 2, heavy / 2)];
      expect(kgs(press, log)).toEqual([heavy / 2, heavy / 2, heavy / 2]);
    });
    it('with totals of your own, a total below the rack that followed Forge is not doubled', () => {
      const log = [source('2026-09-01', 46), hand('2026-09-05', 46, 46), hand('2026-09-08', 48, 46), hand('2026-09-11', auto.profile.dumbbells.maxKg + 4)];
      expect(kgs(press, log)).toEqual([46, 46, 48, auto.profile.dumbbells.maxKg + 4]);
    });
    it('your own choice wins, and what goes in does not change', () => {
      const log = [source('2026-09-01', 20), hand('2026-09-08', 10)];
      const before = JSON.stringify(log);
      expect(go(log, 'each').dumbbellTotal).toBeUndefined();
      expect(go(log, 'total').dumbbellTotal).toBe(true);
      go(log);
      expect(JSON.stringify(log)).toBe(before);
    });
  });
  it('an exercise with one dumbbell is never doubled', () => {
    const goblet = ex('goblet-squat');
    const log: SessionInput[] = [{ date: '2026-09-01', sets: three(60) }];
    const p = prescribe({ exercise: goblet, sessions: log, date: '2026-09-08', settings: resolveStrengthSettings({ dumbbellLog: 'total' }), nearestOnMismatch: true });
    expect(p?.dumbbellTotal).toBeUndefined();
  });
  it('the load for the estimate stays what was logged', () => {
    const p = run(totals)!;
    expect(sessionStrength(three(60), { exercise: press })).toBeCloseTo(60 * (1 + 10 / 30), 6);
    expect(p.strengthKg).toBeGreaterThan(70);
  });
  it('without a total a logged total gets stuck on the rack (the old complaint)', () => {
    expect(lastWeightMismatch({ exercise: press, sessions: totals, date: '2026-09-22', settings: resolveStrengthSettings({ dumbbellLog: 'each' }) })).toBe(true);
    expect(lastWeightMismatch({ exercise: press, sessions: totals, date: '2026-09-22', settings })).toBe(false);
  });
  it('the weight is shown with two dumbbells', () => {
    expect(formatWeight(press, 60, true)).toBe('60 kg (2 x 30)');
    expect(formatWeight(press, 60)).toBe('60 kg');
    expect(formatWeight(ex('goblet-squat'), 24, true)).toBe('24 kg');
  });
});

describe('what ASCEND learns about weights is per gym', () => {
  const sets = (kg: number[]): SetLog[] => kg.map((w) => ({ reps: 10, weightKg: w }));
  const sessions: SessionInput[] = [
    { date: '2026-10-01', sets: sets([10, 15]), gymProfileId: 'a' },
    { date: '2026-10-03', sets: sets([22.5, 27.5]), gymProfileId: 'b' },
    { date: '2026-10-05', sets: sets([30]) },
  ];
  const base = resolveStrengthSettings(undefined).profile;
  const withActive = (id: string) =>
    resolveStrengthSettings({ activeProfileId: id, profiles: [{ ...base, id: 'a', name: 'Sportschool A' }, { ...base, id: 'b', name: 'Sportschool B' }] });

  it('counts only the trainings of the active gym, and those without a gym', () => {
    expect(usedBefore({ sessions, date: '2026-10-10', settings: withActive('a') })).toEqual([10, 15, 30]);
    expect(usedBefore({ sessions, date: '2026-10-10', settings: withActive('b') })).toEqual([22.5, 27.5, 30]);
  });
  it('without gym profiles everything counts as before', () => {
    expect(usedBefore({ sessions: sessions.map((s) => ({ ...s, gymProfileId: undefined })), date: '2026-10-10', settings })).toEqual([10, 15, 22.5, 27.5, 30]);
  });
});
