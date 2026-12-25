// A leg day with made-up numbers. Squat: a top set with 1 in reserve, then two back-off sets of 7 to 9 with 2 in
// reserve. A model without the extra drop after a top set gave 82.5 and 80, too heavy. Deadlift: a top
// set to failure ("7+") of 10 reps, then 85, 82.5 and 80 for 7.

import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { ExercisePrescription, SessionLog, SetTarget } from '../../../models/training';
import type { SetLog } from '../../../models/sessionMeasures';
import { asksReserve, QUICK_RIR, quickRirLabel, reckonAfterTick, type ReckonContext } from './forgeReckon';
import { applyHeavier, suggestHeavier } from './forgeHeavier';
import { planWorkout } from './forgeWorkout/planExercise';
import { tickRow, updateRow } from './forgeWorkout/tickRow';
import type { PlanContext } from './forgeWorkout/planState';
import type { WorkoutExercise, WorkoutRow } from './forgeWorkout/workoutRow';
import { fatigueFactor, FATIGUE_PER_SET, HARD_SET_EXTRA, isHardPair, learnAfterHard, learnFatigue } from '../program/strengthModel/setFatigue';
import { TOP_SET_LADDER, topSetWarmups } from '../program/strengthModel/warmupSets';
import type { SessionInput } from '../program/strengthModel/sessionAnalysis';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import { candidatesFor } from '../program/strengthWeights';
import { exerciseById } from '../../../data/exercises';

const { templates, program } = buildDefaultProgramData();
const BODY = 80;

type Row = [reps: number, weightKg: number, rir: number];
const sets = (rows: Row[], assumed = true): SetLog[] => rows.map(([reps, weightKg, rir]) => ({ reps, weightKg, rir, kind: 'work' as const, ...(assumed ? { rirAssumed: true as const } : {}) }));

function log(id: string, date: string, exercises: [string, string, SetLog[]][]): SessionLog {
  return {
    id, templateId: 'tpl_lower_a', type: 'strength', completedDate: date, completedAt: `${date}T18:30:00.000Z`, variant: 'custom', durationMinutes: 70, source: 'manual',
    strengthData: exercises.map(([exerciseId, exerciseName, s]) => ({ exerciseId, exerciseName, sets: s })),
  };
}

// A made-up history: the week before, with an assumed RIR.
const history = (): SessionLog[] => [
  log('h1', '2026-10-12', [['deadlift', 'Deadlift (Barbell)', sets([[7, 92.5, 0], [7, 85, 2], [7, 82.5, 2], [7, 80, 2]])]]),
  log('h2', '2026-10-19', [
    ['back-squat', 'Back Squat (Barbell)', sets([[4, 95, 1], [7, 85, 2], [7, 82.5, 2]])],
    ['deadlift', 'Deadlift (Barbell)', sets([[9, 90, 0], [7, 82.5, 2], [7, 80, 2], [7, 77.5, 2]])],
  ]),
];

const top = (low: number, high: number, rir: number, failure = false): SetTarget => ({ repsLow: low, repsHigh: high, rir, ...(failure ? { failure: true } : {}) });
const squatSlot: ExercisePrescription = { id: 'sq', exerciseName: 'Barbell Back Squat', sets: 3, reps: '5-7', priority: 'core', setTargets: [top(5, 7, 1), top(7, 9, 2), top(7, 9, 2)] };
const deadliftSlot: ExercisePrescription = { id: 'dl', exerciseName: 'Conventional Deadlift', sets: 4, reps: '7+', priority: 'core', setTargets: [top(7, 7, 0, true), top(7, 9, 2), top(7, 9, 2), top(7, 9, 2)] };

const settings = resolveStrengthSettings(undefined);
const ctx = (over: Partial<PlanContext> = {}): PlanContext => ({ logs: history(), templates, program, bodyKg: BODY, settings, date: '2026-10-26', modelOn: true, ...over });
const reckon: ReckonContext = { profile: settings.profile, workSets: settings.workSets, bodyKg: BODY, maxToFailure: settings.estimateUpTo, stackWeights: settings.stackWeights, on: true };
const work = (e: WorkoutExercise) => e.rows.filter((r) => r.kind === 'work');
const weights = (e: WorkoutExercise) => work(e).map((r) => r.weightKg);

// Ticks a set with what you did, the way the screen does it: `tickRow` and then reckoning.
function tickWith(ex: WorkoutExercise, rowId: string, patch: Partial<WorkoutRow>): WorkoutExercise {
  const withValues = { ...ex, rows: ex.rows.map((r) => (r.id === rowId ? { ...r, ...patch } : r)) };
  return reckonAfterTick(tickRow([withValues], ex.slot, rowId).workout[0], rowId, reckon);
}

// Heavier is a separate step: tick, and then a tap on "Zwaarder" when Forge proposes it. Without the tap the weights
// stay.
function tickAndTake(ex: WorkoutExercise, rowId: string, patch: Partial<WorkoutRow>): WorkoutExercise {
  const after = tickWith(ex, rowId, patch);
  const h = suggestHeavier(after, rowId, reckon);
  return h ? applyHeavier(after, h) : after;
}

describe('the drop after a heavy top set', () => {
  it('a top set is 0 or 1 in reserve followed by a set with more in reserve; equal sets are no top set', () => {
    expect(isHardPair({ rir: 1 }, { rir: 2 })).toBe(true);
    expect(isHardPair({ rir: 0, failure: true }, { rir: 2 })).toBe(true);
    expect(isHardPair({ rir: 1 }, { rir: 1 })).toBe(false);
    expect(isHardPair({ rir: 2 }, { rir: 3 })).toBe(false);
    expect(fatigueFactor([{ rir: 1 }, { rir: 2 }, { rir: 2 }], 0, 2, FATIGUE_PER_SET)).toBeCloseTo((1 - FATIGUE_PER_SET - HARD_SET_EXTRA) * (1 - FATIGUE_PER_SET), 9);
    expect(fatigueFactor([{ rir: 2 }, { rir: 2 }, { rir: 2 }], 0, 2, FATIGUE_PER_SET)).toBeCloseTo((1 - FATIGUE_PER_SET) ** 2, 9);
  });

  it('squat: the back-off sets after the top set of 90 kg come to 77,5 and 75 instead of 82,5 and 80', () => {
    const [squat] = planWorkout([squatSlot], ctx());
    expect(weights(squat)).toEqual([90, 77.5, 75]);
  });

  it('squat: the top set of 7 with an assumed 1 in reserve does not make the back-off sets heavier again', () => {
    const [squat] = planWorkout([squatSlot], ctx());
    const t = work(squat)[0];
    const after = tickWith(squat, t.id, { reps: 7 });
    // Set 2 stays 77.5 (with the reps Forge now expects, within 7 to 9) and set 3 stays 75.
    expect(weights(after)).toEqual([90, 77.5, 75]);
    expect(work(after)[1].reps!).toBeGreaterThanOrEqual(7);
    expect(work(after)[1].reps!).toBeLessThanOrEqual(9);
  });

  it('deadlift: after the top set of 10 to failure the back-off sets come to 85, 82,5 and 80, what worked', () => {
    const [dl] = planWorkout([deadliftSlot], ctx());
    expect(work(dl)[0].weightKg).toBe(92.5);
    // Without a tap the lighter back-off sets of the prescription stay.
    expect(weights(tickWith(dl, work(dl)[0].id, { reps: 10 }))).toEqual(weights(dl));
    const after = tickAndTake(dl, work(dl)[0].id, { reps: 10 });
    expect(weights(after)).toEqual([92.5, 85, 82.5, 80]);
    expect(work(after).slice(1).every((r) => r.reps === 7)).toBe(true);
  });

  it('deadlift: if you hit what was asked in the top set, the lighter back-off sets of the prescription stay', () => {
    const [dl] = planWorkout([deadliftSlot], ctx());
    const before = weights(dl);
    const after = tickWith(dl, work(dl)[0].id, {});
    expect(weights(after)).toEqual(before);
  });

  it('deadlift: the next training after 26 oktober, after a top set as strong as then, is not clearly lighter than what worked', () => {
    const third = log('d3', '2026-10-26', [['deadlift', 'Deadlift (Barbell)', sets([[10, 92.5, 0], [7, 85, 2], [7, 82.5, 2], [7, 80, 2]])]]);
    const [dl] = planWorkout([deadliftSlot], ctx({ logs: [...history(), third], date: '2026-11-02' }));
    const first = work(dl)[0];
    // The top set goes up. Beforehand Forge uses the smoothed strength (a good day counts for half), so the back-off
    // sets start lower; the first stays within one step of what worked.
    expect(first.weightKg!).toBeGreaterThan(92.5);
    expect(work(dl)[1].weightKg!).toBeGreaterThanOrEqual(82.5);
    // After an equally strong top set (9 to failure at 95 kg) the back-off sets follow your strength of that day:
    // each at most one step (2.5 kg) below what worked.
    const after = tickAndTake(dl, first.id, { reps: 9 });
    const w = weights(after) as number[];
    [85, 82.5, 80].forEach((kg, i) => expect(w[i + 1]).toBeGreaterThanOrEqual(kg - 2.5));
    expect(w[1]).toBe(85);
  });
});

describe('learning the extra drop from your own sets', () => {
  const squat = { exercise: undefined };
  const session = (date: string, drop: number): SessionInput => {
    // Top set 100 x 5 with 1 left (strength 120), then 2 back-off sets with 2 left that come out `drop` lower.
    const s2 = 120 * (1 - drop);
    return { date, sets: sets([[5, 100, 1], [8, Math.round((s2 / (1 + 10 / 30)) * 100) / 100, 2], [8, Math.round(((s2 * 0.97) / (1 + 10 / 30)) * 100) / 100, 2]], false) };
  };

  it('without pairs after a top set it is 6%', () => {
    expect(learnAfterHard([], squat, false, FATIGUE_PER_SET)).toEqual({ extra: HARD_SET_EXTRA, pairs: 0 });
  });

  it('a large drop after the top set teaches a larger extra, and does not count for the normal drop per set', () => {
    const many = Array.from({ length: 12 }, (_, i) => session(`2026-09-${String(i + 1).padStart(2, '0')}`, 0.15));
    const learned = learnAfterHard(many, squat, false, FATIGUE_PER_SET);
    expect(learned.pairs).toBe(12);
    expect(learned.extra).toBeGreaterThan(0.08);
    // The ordinary drop per set only sees the pairs between back-off sets (3%).
    expect(learnFatigue(many, squat, false).perSet).toBeCloseTo(FATIGUE_PER_SET, 2);
  });

  it('an assumed RIR teaches nothing', () => {
    const assumed = [{ date: '2026-09-01', sets: sets([[5, 100, 1], [8, 70, 2]]) }];
    expect(learnAfterHard(assumed, squat, false, FATIGUE_PER_SET).pairs).toBe(0);
  });
});

describe('warming up for a heavy top set', () => {
  const warm = (e: WorkoutExercise) => e.rows.filter((r) => r.kind === 'warmup');

  it('squat as first exercise: the full ladder', () => {
    const [squat] = planWorkout([squatSlot, deadliftSlot], ctx());
    expect(warm(squat).length).toBeGreaterThanOrEqual(TOP_SET_LADDER);
  });

  it('the deadlift after the squat: two steps around 60 and 80 percent to the heavier top set, no full ladder', () => {
    const [, dl] = planWorkout([squatSlot, deadliftSlot], ctx());
    const w = warm(dl);
    expect(w).toHaveLength(2);
    expect(w[0].weightKg! / 92.5).toBeCloseTo(0.6, 1);
    expect(w[1].weightKg! / 92.5).toBeCloseTo(0.8, 1);
    expect(w.map((r) => r.reps)).toEqual([3, 2]);
  });

  it('cold and without history: the full ladder, 20, 60 and 80 for 105', () => {
    const [dl] = planWorkout([{ ...deadliftSlot, targetWeightKg: 105 }], ctx({ logs: [] }));
    expect(warm(dl).map((r) => r.weightKg)).toEqual([20, 60, 80]);
    expect(warm(dl).map((r) => r.reps)).toEqual([8, 5, 3]);
  });

  it('cold with a light top set of 50 kg: no step from 20 to 25, so two warm-up sets (like MacroFactor)', () => {
    const ex = exerciseById('barbell-row');
    const candidates = candidatesFor(ex, settings.profile, { lastExternalKg: 50, bodyKg: 80 })!;
    const sets = topSetWarmups(settings, ex, candidates, 50, undefined, 80).map((w) => w.weightKg);
    expect(sets).toEqual([20, 37.5]);
  });

  it('in the same pattern already at about the weight of the top set: no warm-up set; lower: only the steps above it', () => {
    const profile = settings.profile;
    const ex = exerciseById('deadlift');
    const candidates = candidatesFor(ex, profile, { lastExternalKg: 100 })!;
    expect(topSetWarmups(settings, ex, candidates, 100, { samePatternKg: 95 })).toEqual([]);
    expect(topSetWarmups(settings, ex, candidates, 100, { samePatternKg: 70 }).map((w) => w.weightKg)).toEqual([80]);
    // Another pattern that was heavier: only the step of 80%.
    expect(topSetWarmups(settings, ex, candidates, 100, { otherPatternKg: 110 }).map((w) => w.weightKg)).toEqual([80]);
  });

  it('a normal first set with 2 in reserve after the squat keeps one feeler set', () => {
    const rdl: ExercisePrescription = { id: 'rdl', exerciseName: 'Conventional Deadlift', sets: 3, reps: '7-9', priority: 'core', setTargets: [top(7, 9, 2), top(7, 9, 2), top(7, 9, 2)] };
    const [, dl] = planWorkout([squatSlot, rdl], ctx());
    expect(warm(dl)).toHaveLength(1);
  });

  it('with Opwarmen off it stays off', () => {
    const off = resolveStrengthSettings({ warmup: 'off' });
    const [, dl] = planWorkout([squatSlot, deadliftSlot], ctx({ settings: off }));
    expect(warm(dl)).toHaveLength(0);
  });
});

describe('Forge recalculates with an assumed RIR', () => {
  const row = (date: string, rows: SetLog[]) => log(`r-${date}`, date, [['seated-cable-row', 'Seated Cable Row', rows]]);

  it('a top set to failure 3 or more above the upper end of "8+" moves the top set one step heavier, with a line without "over"', () => {
    const slot: ExercisePrescription = { id: 'cr', exerciseName: 'Seated Cable Row', sets: 3, reps: '8+', priority: 'core', setTargets: [top(8, 8, 0, true), top(8, 10, 2), top(8, 10, 2)] };
    const logs = [row('2026-10-19', sets([[11, 50, 0], [9, 45, 2], [9, 45, 2]]))];
    const [ex] = planWorkout([slot], ctx({ logs }));
    expect(work(ex)[0].weightKg).toBe(55);
    expect(ex.raise?.line).toBe('5 kg erbij, je haalde vorige keer 11.');
    expect(ex.raise?.back[0].weightKg).toBe(50);
    // With "Forge rekent mee" off it stays 50.
    const [off] = planWorkout([slot], ctx({ logs, settings: resolveStrengthSettings({ reckon: false }) }));
    expect(work(off)[0].weightKg).toBe(50);
    expect(off.raise).toBeUndefined();
  });

  it('2 above the upper end with an assumed RIR is not yet a step', () => {
    const slot: ExercisePrescription = { id: 'cr', exerciseName: 'Seated Cable Row', sets: 3, reps: '8+', priority: 'core', setTargets: [top(8, 8, 0, true), top(8, 10, 2), top(8, 10, 2)] };
    const logs = [row('2026-10-19', sets([[10, 50, 0], [9, 45, 2], [9, 45, 2]]))];
    const [ex] = planWorkout([slot], ctx({ logs }));
    expect(work(ex)[0].weightKg).toBe(50);
    expect(ex.raise).toBeUndefined();
  });

  it('without a program: 13 at 8 to 10 with an assumed RIR gives the step, with "je haalde vorige keer 13."', () => {
    const slot: ExercisePrescription = { id: 'cr', exerciseName: 'Seated Cable Row', sets: 3, reps: '8-10', priority: 'core' };
    const logs = [row('2026-10-12', sets([[10, 50, 2]], false)), row('2026-10-19', sets([[13, 50, 2], [10, 50, 2], [10, 50, 2]]))];
    const [ex] = planWorkout([slot], ctx({ logs }));
    expect(work(ex)[0].weightKg).toBe(55);
    expect(ex.raise?.line).toBe('5 kg erbij, je haalde vorige keer 13.');
  });
});

describe('Hoeveel over? after ticking', () => {
  it('mode Vaker vragen: after the top set and the last set, not after a set in between or a set with an own RIR', () => {
    const [dl] = planWorkout([deadliftSlot], ctx());
    const ids = work(dl).map((r) => r.id);
    // A known exercise (five trainings): in the first three "Vaker vragen" asks after every set, like the advice.
    const done = { ...dl, trainings: 5, rows: dl.rows.map((r) => (r.kind === 'work' ? { ...r, done: true } : r)) };
    expect(ids.map((id) => asksReserve({ ...done, trainings: 1 }, id, false, 'vaker'))).toEqual([true, true, true, true]);
    expect(ids.map((id) => asksReserve(done, id, false, 'vaker'))).toEqual([true, false, false, true]);
    // Not ticked yet: no question.
    expect(asksReserve(dl, ids[0], false, 'vaker')).toBe(false);
    // Chosen by yourself: no question any more.
    const chosen = { ...done, rows: done.rows.map((r) => (r.id === ids[0] ? { ...r, rir: 1, rirAssumed: false } : r)) };
    expect(asksReserve(chosen, ids[0], false, 'vaker')).toBe(false);
    expect(QUICK_RIR.map(quickRirLabel)).toEqual(['0', '1', '2', '3', '4', '5+']);
  });

  it('a chosen RIR after the top set adjusts the back-off sets: 1 in reserve at 10 to failure is better than asked', () => {
    const [dl] = planWorkout([deadliftSlot], ctx());
    const t = work(dl)[0];
    const ticked = tickRow([{ ...dl, rows: dl.rows.map((r) => (r.id === t.id ? { ...r, reps: 10 } : r)) }], dl.slot, t.id).workout[0];
    const chosen = reckonAfterTick(updateRow(ticked, t.id, { rir: 1 }), t.id, reckon);
    expect(work(chosen)[0].rirAssumed).toBe(false);
    // With the chosen RIR Forge proposes heavier back-off sets, and a tap sets them.
    const h = suggestHeavier(chosen, t.id, reckon)!;
    expect(h).toBeDefined();
    expect(work(applyHeavier(chosen, h))[1].weightKg!).toBeGreaterThanOrEqual(85);
  });
});
