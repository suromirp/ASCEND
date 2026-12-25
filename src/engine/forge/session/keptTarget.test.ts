import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../../data/exercises';
import type { SetLog } from '../../../models/sessionMeasures';
import { leftTargetAnswers, readLeftAsOwn, readSessionsLeftAsOwn } from './assumedSets';
import { predictionDeviation } from './forgeCalibration';
import { crossPoints, hardSetsLogged } from './forgeCrossFatigue';
import { asksReserve } from './forgeReckon';
import type { WorkoutExercise, WorkoutRow } from './forgeWorkout/workoutRow';
import { learnAfterHard, learnFatigue } from '../program/strengthModel/setFatigue';
import { prescribe } from '../program/strengthModel/prescribe';
import type { SessionInput } from '../program/strengthModel/sessionAnalysis';
import { checkModelKey, strengthModelKey } from '../program/strengthSettings/strengthModelKey';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';

// Made-up numbers: bench press with a bar of 20 kg.
const bench = exerciseById('bench-press')!;
const ctx = { exercise: bench, maxToFailure: 20 };
const left = (reps: number, kg: number, asked: { reps: number; kg?: number; forgeKg?: number }, rir = 2): SetLog => ({
  reps, weightKg: kg, rir, rirAssumed: true, repsAsked: asked.reps, rirAsked: rir,
  ...(asked.kg !== undefined ? { weightKgAsked: asked.kg } : {}),
  ...(asked.forgeKg !== undefined ? { forgeKg: asked.forgeKg } : {}),
});
const own = (reps: number, kg: number, rir = 2): SetLog => ({ reps, weightKg: kg, rir });

describe('leftTargetAnswers: which set counts as answer', () => {
  it('fewer reps than asked with the goal left: yes', () => {
    expect(leftTargetAnswers(left(8, 60, { reps: 10, kg: 60 }))).toBe(true);
  });
  it('a heavier weight than Forge last put in the row: yes, lighter with as many reps: no', () => {
    expect(leftTargetAnswers(left(10, 62.5, { reps: 10, kg: 60 }))).toBe(true);
    expect(leftTargetAnswers(left(10, 57.5, { reps: 10, kg: 60 }))).toBe(false);
  });
  it('a weight Forge set itself (forgeKg) is not a touch', () => {
    expect(leftTargetAnswers(left(10, 55, { reps: 10, kg: 60, forgeKg: 55 }))).toBe(false);
  });
  it('kilos, reps and RIR all from Forge: a confirmation, not an answer', () => {
    expect(leftTargetAnswers(left(10, 60, { reps: 10, kg: 60 }))).toBe(false);
  });
  it('more reps than asked stays with rule 4', () => {
    expect(leftTargetAnswers(left(12, 60, { reps: 10, kg: 60 }))).toBe(false);
  });
  it('a log without what Forge asked (old or imported) stays assumed, never guessed', () => {
    const old: SetLog = { reps: 8, weightKg: 60, rir: 2, rirAssumed: true };
    expect(leftTargetAnswers(old)).toBe(false);
  });
  it('without a dot, an own RIR, a warm-up set or a hold: no', () => {
    expect(leftTargetAnswers({ reps: 8, weightKg: 60, repsAsked: 10 })).toBe(false);
    expect(leftTargetAnswers({ ...own(8, 60), repsAsked: 10 })).toBe(false);
    expect(leftTargetAnswers({ ...left(8, 60, { reps: 10, kg: 60 }), kind: 'warmup' })).toBe(false);
    expect(leftTargetAnswers({ ...left(8, 60, { reps: 10, kg: 60 }), seconds: 30 })).toBe(false);
  });
});

describe('reading never changes a log', () => {
  it('off gives back the same list, on gives a copy and leaves the original', () => {
    const sets = [left(8, 60, { reps: 10, kg: 60 }), own(10, 60)];
    const before = JSON.stringify(sets);
    expect(readLeftAsOwn(sets, false)).toBe(sets);
    const read = readLeftAsOwn(sets, true);
    expect(read).not.toBe(sets);
    expect(read[0].rirAssumed).toBeUndefined();
    expect(read[0].rir).toBe(2);
    expect(read[0].repsAsked).toBe(10);
    expect(JSON.stringify(sets)).toBe(before);
    expect(sets[0].rirAssumed).toBe(true);
  });
  it('without a touched set it stays the same list', () => {
    const sessions = [{ date: '2026-09-01', sets: [own(10, 60), left(10, 60, { reps: 10, kg: 60 })] }];
    expect(readSessionsLeftAsOwn(sessions, true)).toBe(sessions);
  });
});

describe('learnFatigue and learnAfterHard', () => {
  const session = (): SessionInput => ({ date: '2026-09-01', sets: [left(9, 60, { reps: 10, kg: 60 }), left(8, 60, { reps: 10, kg: 60 }), left(7, 60, { reps: 10, kg: 60 })] });
  it('a too short set with the goal left counts as pair with the setting on, not with it off', () => {
    expect(learnFatigue([session()], ctx, false).pairs).toBe(0);
    expect(learnFatigue(readSessionsLeftAsOwn([session()], true), ctx, false).pairs).toBe(2);
  });
  it('a heavy top set with the goal left and then a back-off set counts for learnAfterHard', () => {
    const hard: SessionInput = { date: '2026-09-01', sets: [left(8, 60, { reps: 10, kg: 60 }, 1), left(8, 55, { reps: 10, kg: 55 }, 3)] };
    expect(learnAfterHard([hard], ctx, false, 0.03).pairs).toBe(0);
    expect(learnAfterHard(readSessionsLeftAsOwn([hard], true), ctx, false, 0.03).pairs).toBe(1);
  });
  it('a set where everything was from Forge does not count as new measurement in learning', () => {
    const plain: SessionInput = { date: '2026-09-01', sets: [left(10, 60, { reps: 10, kg: 60 }), left(10, 60, { reps: 10, kg: 60 })] };
    expect(learnFatigue(readSessionsLeftAsOwn([plain], true), ctx, false).pairs).toBe(0);
  });
});

describe('learnCross and hard sets', () => {
  it('the first set with the goal left is a data point with the setting on', () => {
    const first: SessionInput & { before?: number } = { date: '2026-09-01', sets: [own(8, 60), own(8, 60)] };
    const second: SessionInput & { before?: number } = { date: '2026-09-08', before: 3, sets: [left(7, 60, { reps: 10, kg: 60 })] };
    expect(crossPoints([first, second], ctx)).toHaveLength(0);
    expect(crossPoints(readSessionsLeftAsOwn([first, second], true), ctx)).toHaveLength(1);
  });
  it('hardSetsLogged counts a touched set with the goal as RIR only with the setting on', () => {
    const sets = [left(8, 60, { reps: 10, kg: 60 }, 1), left(7, 60, { reps: 10, kg: 60 }, 1)];
    expect(hardSetsLogged(sets, true)).toBeUndefined();
    expect(hardSetsLogged(sets, true, true)).toBe(2);
  });
});

describe('Prediction in Hoe goed kent Forge je', () => {
  const asked = (set: SetLog) => ({ set, forgeKg: set.forgeKg ?? set.weightKgAsked });
  it('a too short set with the goal left is a measurement with the setting on', () => {
    const a = asked(left(8, 60, { reps: 10, kg: 60 }));
    expect(predictionDeviation(a)).toBeUndefined();
    expect(predictionDeviation(a, true)).toBe(-2);
  });
  it('a set where everything was from Forge confirms the prediction (deviation 0)', () => {
    const a = asked(left(10, 60, { reps: 10, kg: 60 }));
    expect(predictionDeviation(a, true)).toBe(0);
  });
  it('more reps than asked is no measurement, also not with the setting on', () => {
    expect(predictionDeviation(asked(left(12, 60, { reps: 10, kg: 60 })), true)).toBeUndefined();
  });
  it('a different weight than Forge had is no measurement of the prediction', () => {
    expect(predictionDeviation(asked(left(8, 62.5, { reps: 10, kg: 60 })), true)).toBeUndefined();
  });
  it('a log without what Forge asked stays out of view', () => {
    expect(predictionDeviation(asked({ reps: 8, weightKg: 60, rir: 2, rirAssumed: true, weightKgAsked: 60 }), true)).toBeUndefined();
  });
});

describe('topReached through the prescription', () => {
  const plan = { low: 9, high: 11, rir: 2 };
  it('a top set at the upper end with the goal left on a heavier weight counts as own RIR', () => {
    const sessions: SessionInput[] = [
      { date: '2026-09-01', sets: [own(9, 60), own(9, 60), own(9, 60)] },
      { date: '2026-09-08', sets: [left(11, 60, { reps: 11, kg: 57.5 }), left(11, 60, { reps: 11, kg: 57.5 }), left(11, 60, { reps: 11, kg: 57.5 })] },
    ];
    // `assumedCounts` is off, so that only `leftCounts` makes the difference.
    const withLeft = resolveStrengthSettings({ assumedCounts: false, leftCounts: true });
    const without = resolveStrengthSettings({ assumedCounts: false, leftCounts: false });
    const p = prescribe({ exercise: bench, sessions, date: '2026-09-15', settings: withLeft, plan })!;
    const q = prescribe({ exercise: bench, sessions, date: '2026-09-15', settings: without, plan })!;
    expect(p.raised).toBeDefined();
    expect(q.raised).toBeUndefined();
  });
});

describe('the separate question after a too short set', () => {
  const row = (over: Partial<WorkoutRow> = {}): WorkoutRow => ({ id: 'r0', kind: 'work', target: { weightKg: 60, repsLow: 9, repsHigh: 11, rir: 2 }, weightKg: 60, reps: 8, forgeReps: 10, done: true, rir: 2, rirAssumed: true, ...over });
  const ex = (rows: WorkoutRow[]): WorkoutExercise => ({ slot: 's', exerciseId: 'bench-press', name: 'Bankdrukken', known: true, rows, restSec: 120, timed: false, trainings: 9 });
  it('no longer comes with the setting on, does without it', () => {
    const e = ex([row(), row({ id: 'r1', done: false, reps: 10, rir: undefined, rirAssumed: undefined })]);
    expect(asksReserve(e, 'r0', true, 'twijfel', false)).toBe(true);
    expect(asksReserve(e, 'r0', true, 'twijfel', true)).toBe(false);
  });
  it('with a heavy set it keeps coming', () => {
    const hard = ex([row({ target: { weightKg: 60, repsLow: 6, repsHigh: 8, rir: 0 } })]);
    expect(asksReserve(hard, 'r0', true, 'twijfel', true)).toBe(true);
  });
});

describe('the setting', () => {
  it('on by default; off stays off', () => {
    expect(resolveStrengthSettings(undefined).leftCounts).toBe(true);
    expect(resolveStrengthSettings({ leftCounts: false }).leftCounts).toBe(false);
  });
  it('a switch changes the key of the model, so that the history counts again once', () => {
    expect(strengthModelKey({ leftCounts: false })).not.toBe(strengthModelKey({ leftCounts: true }));
    expect(checkModelKey({ leftCounts: false })).not.toBe(checkModelKey({}));
    expect(checkModelKey({ leftCounts: true })).toBe(checkModelKey({}));
    expect(checkModelKey({})).toBe(checkModelKey({}));
  });
});
