import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../../data/exercises';
import type { SessionLog } from '../../../models/training';
import type { SetLog } from '../../../models/sessionMeasures';
import { belowPrescription, confirmedAssumed } from './assumedSets';
import { applyLighter } from './forgeAdjust';
import { mergeDraft, learnedWeightHints } from './forgeInput';
import { QUICK_RIR_HINT, reckonAfterTick, undoRaise } from './forgeReckon';
import { toStrengthData } from './forgeWorkout/workoutLog';
import type { WorkoutExercise, WorkoutRow } from './forgeWorkout/workoutRow';
import { analyseSessions, type SessionInput } from '../program/strengthModel/sessionAnalysis';
import { prescribe } from '../program/strengthModel/prescribe';
import { DEFAULT_PROFILE, type GymProfile } from '../program/strengthSettings/gymProfile';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import { migrateLogSetAsked } from '../../../storage/core/migrations';

// Edge cases of "Afvinken telt als het doel". Made-up numbers: bench press with a 20 kg bar and plates from 1.25 kg.
const bench = exerciseById('bench-press')!;
const ctx = { exercise: bench, maxToFailure: 20 };
const measured = (reps: number, weightKg: number, rir = 2): SetLog => ({ reps, weightKg, rir });
const assumed = (reps: number, weightKg: number, asked: { reps?: number; kg?: number; forgeKg?: number } = {}, rir = 2): SetLog => ({
  reps, weightKg, rir, rirAssumed: true,
  ...(asked.reps !== undefined ? { repsAsked: asked.reps } : {}),
  ...(asked.kg !== undefined ? { weightKgAsked: asked.kg } : {}),
  ...(asked.forgeKg !== undefined ? { forgeKg: asked.forgeKg } : {}),
});
const on = resolveStrengthSettings(undefined);
const row = (i: number, over: Partial<WorkoutRow> = {}): WorkoutRow => ({ id: `r${i}`, kind: 'work', target: { weightKg: 60, repsLow: 9, repsHigh: 11, rir: 2 }, weightKg: 60, reps: 10, forgeReps: 10, done: false, ...over });
const ex = (rows: WorkoutRow[], over: Partial<WorkoutExercise> = {}): WorkoutExercise => ({ slot: 's', exerciseId: 'bench-press', name: 'Bankdrukken', known: true, rows, restSec: 120, timed: false, ...over });

describe('a: the weight Forge put in the row after an adjustment (forgeKg)', () => {
  it('reckonAfterTick and Lichter set forgeKg; Terugzetten removes it', () => {
    const done = ex([row(0, { done: true, reps: 6, rir: 0 }), row(1), row(2)], { strengthKg: 80 });
    const after = reckonAfterTick(done, 'r0', { profile: DEFAULT_PROFILE, workSets: 'descending', bodyKg: 80, on: true });
    const next = after.rows[1];
    expect(next.weightKg).toBeLessThan(60);
    expect(next.forgeKg).toBe(next.weightKg);
    const lighter = applyLighter(ex([row(0, { done: true }), row(1)]), { fromRowId: 'r0', items: [{ rowId: 'r1', weightKg: 55 }] });
    expect(lighter.rows[1]).toMatchObject({ weightKg: 55, forgeKg: 55 });
    const raised = { ...ex([row(0, { forgeKg: 60 })]), raise: { back: [{ rowId: 'r0', weightKg: 57.5, reps: 10 }] } };
    expect(undoRaise(raised as WorkoutExercise).rows[0].forgeKg).toBeUndefined();
  });

  it('the log gets forgeKg on every working set, but only when it differs from the prescription', () => {
    const rows: WorkoutRow[] = [
      row(0, { done: true, weightKg: 55, forgeKg: 55, rir: 2, rirAssumed: true }),
      row(1, { done: true, weightKg: 60, forgeKg: 60, rir: 2, rirAssumed: true }),
      row(2, { done: true, weightKg: 55, forgeKg: 55, rir: 1 }),
    ];
    const sets = toStrengthData([ex(rows)])![0].sets;
    expect(sets[0]).toMatchObject({ weightKg: 55, weightKgAsked: 60, forgeKg: 55, rirAssumed: true });
    expect(sets[1].forgeKg).toBeUndefined();
    expect(sets[2].forgeKg).toBe(55);
  });

  it('ticked on Forge\'s lighter weight is confirmed, but below the prescription', () => {
    const set = assumed(10, 55, { reps: 10, kg: 60, forgeKg: 55 });
    expect(confirmedAssumed(set, undefined, {})).toBe(true);
    expect(belowPrescription(set, {})).toBe(true);
    // An old log without `forgeKg`: lighter than the prescription is not confirmed.
    expect(confirmedAssumed(assumed(10, 55, { reps: 10, kg: 60 }), undefined, {})).toBe(false);
    // You made it lighter than Forge asked: not confirmed.
    expect(confirmedAssumed(assumed(10, 52.5, { reps: 10, kg: 60, forgeKg: 55 }), undefined, {})).toBe(false);
  });

  it('such a confirmed set does not hold the strength: it counts as measurement', () => {
    const start: SessionInput = { date: '2026-09-01', sets: [measured(10, 60)] };
    const strength0 = 60 * (1 + 12 / 30);
    const lowered: SessionInput = { date: '2026-09-04', sets: [assumed(10, 55, { reps: 10, kg: 60, forgeKg: 55 })] };
    const points = analyseSessions([start, lowered], { ...ctx, confirm: { rangeLow: 9 } });
    expect(points[1].value).toBeCloseTo(55 * (1 + 12 / 30), 6);
    expect(points[1].smoothed!).toBeLessThan(strength0);
    // At the weight of the prescription it does hold the strength.
    const same: SessionInput = { date: '2026-09-04', sets: [assumed(10, 60, { reps: 10, kg: 60 })] };
    expect(analyseSessions([start, same], { ...ctx, confirm: { rangeLow: 9 } })[1].smoothed).toBeCloseTo(strength0, 9);
  });

  it('the migration step: valid forgeKg stays, damaged drops out, an old log stays the same', () => {
    const log = (sets: unknown[]): SessionLog => ({ id: 'x', templateId: 't', type: 'strength', completedDate: '2026-09-01', completedAt: '2026-09-01T18:00:00.000Z', variant: 'custom', durationMinutes: 50, source: 'manual', strengthData: [{ exerciseId: 'bench-press', exerciseName: 'Bankdrukken', sets: sets as SetLog[] }] });
    const old = log([{ reps: 10, weightKg: 60, rir: 2, rirAssumed: true, repsAsked: 10, weightKgAsked: 60 }]);
    expect(migrateLogSetAsked(old)).toBe(old);
    const good = log([{ reps: 10, weightKg: 55, rir: 2, rirAssumed: true, repsAsked: 10, weightKgAsked: 60, forgeKg: 55 }]);
    expect(migrateLogSetAsked(good)).toBe(good);
    const bad = migrateLogSetAsked(log([{ reps: 10, weightKg: 55, rir: 2, rirAssumed: true, weightKgAsked: 60, forgeKg: 'veel' }]));
    expect(bad.strengthData![0].sets[0]).toEqual({ reps: 10, weightKg: 55, rir: 2, rirAssumed: true, weightKgAsked: 60 });
    const loose = log([{ reps: 10, weightKg: 55, rir: 2, forgeKg: 55 }]);
    expect(migrateLogSetAsked(loose)).toBe(loose);
  });
});

describe('b and c: the step up on confirmed sets', () => {
  const plan = { low: 9, high: 11, rir: 2 };
  const input = (sessions: SessionInput[]) => ({ exercise: bench, sessions, date: '2026-09-15', settings: on, plan });
  const first: SessionInput = { date: '2026-09-01', sets: [measured(9, 60), measured(9, 60), measured(9, 60)] };

  it('all working sets as asked at the upper end: one step', () => {
    const all: SessionInput = { date: '2026-09-08', sets: [assumed(11, 60, { reps: 11, kg: 60 }), assumed(11, 60, { reps: 11, kg: 60 }), assumed(11, 60, { reps: 11, kg: 60 })] };
    expect(prescribe(input([first, all]))!.raised?.stepKg).toBe(2.5);
  });
  it('b: a working set that is not confirmed (lighter than asked) holds the step back', () => {
    const one: SessionInput = { date: '2026-09-08', sets: [assumed(11, 60, { reps: 11, kg: 60 }), assumed(11, 60, { reps: 11, kg: 60 }), assumed(11, 57.5, { reps: 11, kg: 60 })] };
    expect(prescribe(input([first, one]))!.raised).toBeUndefined();
  });
  it('b: a measured RIR below the goal in another working set holds the step back', () => {
    const one: SessionInput = { date: '2026-09-08', sets: [assumed(11, 60, { reps: 11, kg: 60 }), assumed(11, 60, { reps: 11, kg: 60 }), measured(11, 60, 1)] };
    expect(prescribe(input([first, one]))!.raised).toBeUndefined();
  });
  it('c: the top set reads the RIR like rule 4: 2 more than asked counts with 1 in reserve, so no step', () => {
    const extra: SessionInput = { date: '2026-09-08', sets: [assumed(11, 60, { reps: 9, kg: 60 }), assumed(11, 60, { reps: 9, kg: 60 }), assumed(11, 60, { reps: 9, kg: 60 })] };
    expect(prescribe(input([first, extra]))!.raised).toBeUndefined();
    // 1 more than asked still counts with 2 in reserve (rounded up).
    const one: SessionInput = { date: '2026-09-08', sets: [assumed(11, 60, { reps: 10, kg: 60 }), assumed(11, 60, { reps: 10, kg: 60 }), assumed(11, 60, { reps: 10, kg: 60 })] };
    expect(prescribe(input([first, one]))!.raised?.stepKg).toBe(2.5);
  });
});

describe('d: after a break a confirmed set does not hold the strength', () => {
  const start: SessionInput = { date: '2026-08-01', sets: [measured(7, 67.5, 2)] };
  const strength0 = 67.5 * (1 + 9 / 30);
  it('the first training after more than three weeks counts as measurement, also when it is confirmed', () => {
    const back: SessionInput = { date: '2026-09-10', sets: [assumed(7, 62.5, { reps: 7, kg: 62.5 })] };
    const points = analyseSessions([start, back], { ...ctx, confirm: { rangeLow: 6 } });
    expect(points[1].value).toBeCloseTo(62.5 * (1 + 9 / 30), 6);
    expect(points[1].smoothed!).toBeLessThan(strength0);
  });
  it('without a break the same set does hold the strength', () => {
    const soon: SessionInput = { date: '2026-08-08', sets: [assumed(7, 62.5, { reps: 7, kg: 62.5 })] };
    expect(analyseSessions([start, soon], { ...ctx, confirm: { rangeLow: 6 } })[1].smoothed).toBeCloseTo(strength0, 9);
  });
});

describe('e: mergeDraft and an old draft without trainings', () => {
  it('a touched old draft gets the number of trainings of now; an own number stays', () => {
    const fresh = [ex([row(0)], { trainings: 2 })];
    const old = [ex([row(0, { done: true })])];
    expect(mergeDraft(old, fresh)[0].trainings).toBe(2);
    expect(mergeDraft(old, fresh)[0].rows[0].done).toBe(true);
    const own = [ex([row(0, { done: true })], { trainings: 5 })];
    expect(mergeDraft(own, fresh)[0].trainings).toBe(5);
    // Without a number in the new plan the draft stays as it was.
    expect(mergeDraft(old, [ex([row(0)])])[0]).toBe(old[0]);
  });
});

describe('h: Minder and Meer on a machine with positions', () => {
  const machine = exerciseById('leg-extension')!;
  const gym: GymProfile = { ...DEFAULT_PROFILE, id: 'g', name: 'Proefzaal', stackStepKg: 2.5, exerciseStandsKg: { [machine.id]: { kg: [7, 14, 23, 32] } } };
  it('an empty field: Minder says nothing (never to 0 kilo), Meer the first position', () => {
    expect(learnedWeightHints(machine, gym, undefined)).toEqual({ up: 7 });
    expect(learnedWeightHints(machine, gym, 0)).toEqual({ up: 7 });
  });
  it('on the lowest position Minder says nothing; above it both', () => {
    expect(learnedWeightHints(machine, gym, 7)).toEqual({ up: 14 });
    expect(learnedWeightHints(machine, gym, 14)).toEqual({ down: 7, up: 23 });
  });
  it('without positions no hints', () => {
    expect(learnedWeightHints(machine, { ...gym, exerciseStandsKg: undefined }, 14)).toBeUndefined();
    expect(learnedWeightHints(bench, gym, 60)).toBeUndefined();
  });
});

describe('g: the help sentence with the dots', () => {
  it('short, je/jij, without a dash character', () => {
    expect(QUICK_RIR_HINT).toContain('Twijfel je tussen twee, kies het lagere: dan rekent Forge voorzichtig.');
    expect(QUICK_RIR_HINT).not.toMatch(/[\u2013\u2014]/);
  });
});
