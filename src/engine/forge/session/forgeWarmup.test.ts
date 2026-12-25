import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import { exerciseById } from '../../../data/exercises';
import type { ExercisePrescription } from '../../../models/training';
import { demoStrengthLogs, demoWeights } from '../../../test/fixtures/strengthLogs';
import { applyWeight, makeLight, makeSnap } from './forgeInput';
import { planExercise, planWorkout } from './forgeWorkout/planExercise';
import { planState, planStateBefore, type PlanContext } from './forgeWorkout/planState';
import { previousText, targetText } from './forgeWorkout/rowText';
import { REST_AFTER_RAMP, REST_AFTER_WARMUP } from './forgeWorkout/workoutRest';
import { tickAllRows, tickRow } from './forgeWorkout/tickRow';
import type { WorkoutExercise } from './forgeWorkout/workoutRow';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';

const { templates, program } = buildDefaultProgramData();
const settings = resolveStrengthSettings(undefined);
const logs = demoStrengthLogs();
const BODY = demoWeights[0].kg;
const ctx = (over: Partial<PlanContext> = {}): PlanContext => ({ logs, templates, program, bodyKg: BODY, settings, date: '2026-10-22', modelOn: true, ...over });
const slot = (id: string, exerciseName: string, sets: number, reps: string, extra: Partial<ExercisePrescription> = {}): ExercisePrescription => ({ id, exerciseName, sets, reps, priority: 'core', ...extra });
const warmRows = (e: WorkoutExercise) => e.rows.filter((r) => r.kind === 'warmup');

describe('warming up in a training', () => {
  it('squat gets the build-up, leg press after it at most one set, RDL after it one feeler set', () => {
    const [squat, press, rdl] = planWorkout([slot('a', 'Barbell Back Squat', 3, '5-8'), slot('b', 'Pin-Loaded Leg Press', 3, '10-12'), slot('c', 'Barbell Romanian Deadlift', 3, '8-10')], ctx());
    expect(warmRows(squat).length).toBeGreaterThanOrEqual(2);
    expect(warmRows(press).length).toBeLessThanOrEqual(1);
    expect(warmRows(rdl)).toHaveLength(1);
    expect(warmRows(rdl)[0].target.repsLow).toBe(5);
  });

  it('bench press gets the build-up, row and pulldown after it one set, a fly nothing', () => {
    const [bench, pull, fly] = planWorkout([slot('a', 'Barbell Bench Press', 3, '6-8'), slot('b', 'Seated Cable Row', 3, '10-12'), slot('c', 'Pec Deck Fly', 3, '12-15')], ctx());
    expect(warmRows(bench).length).toBeGreaterThanOrEqual(2);
    expect(warmRows(pull).length).toBeLessThanOrEqual(1);
    expect(warmRows(fly)).toHaveLength(0);
  });

  it('a leg curl never gets a warm-up set, also not as first', () => {
    const [curl] = planWorkout([slot('a', 'Seated Hamstring Curl', 3, '10-12', { targetWeightKg: 40 })], ctx({ logs: [] }));
    expect(warmRows(curl)).toHaveLength(0);
  });

  it('without history but with a working weight: 50% for 8 and 80% for 3, below the working weight', () => {
    const [squat] = planWorkout([slot('a', 'Barbell Back Squat', 3, '5-8', { targetWeightKg: 100 })], ctx({ logs: [] }));
    expect(warmRows(squat).map((r) => [r.weightKg, r.reps])).toEqual([[50, 8], [80, 3]]);
    expect(squat.rows.filter((r) => r.kind === 'work')[0].weightKg).toBe(100);
  });

  it('without history and without weight: empty warm-up rows that fill as soon as set 1 has a weight', () => {
    const [bench] = planWorkout([slot('a', 'Barbell Bench Press', 3, '6-8')], ctx({ logs: [] }));
    const warm = warmRows(bench);
    expect(warm).toHaveLength(2);
    expect(warm.every((r) => r.weightKg === undefined && r.share !== undefined)).toBe(true);
    const e = exerciseById('bench-press');
    const first = bench.rows.find((r) => r.kind === 'work')!;
    const filled = applyWeight(bench, first.id, 80, false, makeSnap(e, settings.profile, BODY, 80), 0, makeLight(e, settings.profile));
    expect(warmRows(filled).map((r) => r.weightKg)).toEqual([40, 65]);
    // A weight that is too light makes the empty rows go away again.
    const light = applyWeight(bench, first.id, 25, false, makeSnap(e, settings.profile, BODY, 25), 0, makeLight(e, settings.profile));
    expect(warmRows(light)).toHaveLength(0);
  });

  it('warm-up sets follow the first working weight as long as you do not touch them', () => {
    const [squat] = planWorkout([slot('a', 'Barbell Back Squat', 3, '5-8', { targetWeightKg: 100 })], ctx({ logs: [] }));
    const e = exerciseById('back-squat');
    const first = squat.rows.find((r) => r.kind === 'work')!;
    const moved = applyWeight(squat, first.id, 120, false, makeSnap(e, settings.profile, BODY, 120), 0, makeLight(e, settings.profile));
    expect(warmRows(moved).map((r) => r.weightKg)).toEqual([60, 95]);
    // A warm-up set you changed yourself stays.
    const w0 = warmRows(squat)[0];
    const touched = applyWeight(squat, w0.id, 45, false, makeSnap(e, settings.profile, BODY, 45));
    const after = applyWeight(touched, first.id, 120, false, makeSnap(e, settings.profile, BODY, 120), 0, makeLight(e, settings.profile));
    expect(warmRows(after)[0].weightKg).toBe(45);
    expect(warmRows(after)[1].weightKg).toBe(95);
  });

  it('a weight outside the profile: a sentence on the workout screen and the nearest weight', () => {
    const odd = [{ ...logs[0], id: 'odd', completedDate: '2026-10-10', strengthData: [{ exerciseId: 'incline-dumbbell-press', exerciseName: '45° Incline Dumbbell Press', sets: [9, 9, 9].map((reps) => ({ reps, weightKg: 24, rir: 2, kind: 'work' as const })) }] }];
    const [press] = planWorkout([slot('a', '45° Incline Dumbbell Press', 3, '8-10')], ctx({ logs: odd }));
    // The warning has its own field and is not glued before the reason.
    expect(press.notice).toMatch(/past niet bij je sportschool/);
    expect(press.reason ?? '').not.toMatch(/past niet bij je sportschool/);
    expect(press.rows.filter((r) => r.kind === 'work')[0].weightKg).toBeGreaterThan(0);
  });
});

describe('program: the prefilled rep', () => {
  it('is not above what the model expects and stays within the range', () => {
    const targets = [1, 2, 3, 4].map(() => ({ repsLow: 4, repsHigh: 6, rir: 1 }));
    const [squat] = planWorkout([slot('a', 'Barbell Back Squat', 4, '4-6', { setTargets: targets })], ctx());
    for (const r of squat.rows.filter((x) => x.kind === 'work')) {
      expect(r.reps).toBeGreaterThanOrEqual(4);
      expect(r.reps).toBeLessThanOrEqual(5);
    }
  });
});

describe('rest after the warm-up', () => {
  const plan = (): WorkoutExercise[] => planWorkout([slot('a', 'Barbell Back Squat', 3, '5-8'), slot('b', 'Pin-Loaded Leg Press', 3, '10-12')], ctx());

  it('after the last warm-up set of a build-up 90 seconds, not the full rest', () => {
    const w = plan();
    const warm = warmRows(w[0]);
    const done = tickRow(w, 'a', warm[warm.length - 1].id);
    expect(done.restSec).toBe(REST_AFTER_WARMUP);
    expect(w[0].restSec).toBeGreaterThan(REST_AFTER_WARMUP);
  });

  it('after a single ramp-up set 60 seconds', () => {
    const w = plan();
    const warm = warmRows(w[1]);
    if (warm.length === 1) expect(tickRow(w, 'b', warm[0].id).restSec).toBe(REST_AFTER_RAMP);
  });

  it('after a working set the full rest', () => {
    const w = plan();
    const work = w[0].rows.find((r) => r.kind === 'work')!;
    expect(tickRow(w, 'a', work.id).restSec).toBe(w[0].restSec);
  });
});

describe('ticking without weight', () => {
  it('a working set without weight takes the weight of the set before', () => {
    const [bench] = planWorkout([slot('a', 'Barbell Bench Press', 3, '6-8')], ctx({ logs: [] }));
    const rows = bench.rows.filter((r) => r.kind === 'work');
    const withFirst = { ...bench, rows: bench.rows.map((r) => (r.id === rows[0].id ? { ...r, weightKg: 60 } : r)) };
    const out = tickRow([withFirst], 'a', rows[1].id).workout[0];
    expect(out.rows.find((r) => r.id === rows[1].id)!.weightKg).toBe(60);
    const all = tickAllRows([withFirst], 'a').workout[0];
    expect(all.rows.filter((r) => r.kind === 'work').every((r) => r.weightKg === 60)).toBe(true);
  });

  it('a weight on set 1 also goes to later sets that are still empty', () => {
    const [bench] = planWorkout([slot('a', 'Barbell Bench Press', 3, '6-8')], ctx({ logs: [] }));
    const e = exerciseById('bench-press');
    const first = bench.rows.find((r) => r.kind === 'work')!;
    const out = applyWeight(bench, first.id, 60, true, makeSnap(e, settings.profile, BODY, 60), 0, makeLight(e, settings.profile));
    expect(out.rows.filter((r) => r.kind === 'work').map((r) => r.weightKg)).toEqual([60, 60, 60]);
    const off = applyWeight(bench, first.id, 60, false, makeSnap(e, settings.profile, BODY, 60), 0, makeLight(e, settings.profile));
    expect(off.rows.filter((r) => r.kind === 'work').map((r) => r.weightKg)).toEqual([60, undefined, undefined]);
  });
});

describe('ruilen', () => {
  it('starts with the muscles the exercises before already warmed', () => {
    const w = planWorkout([slot('a', 'Barbell Bench Press', 3, '6-8'), slot('b', 'Barbell Overhead Press', 3, '8-10')], ctx());
    const state = planStateBefore(ctx(), w, 'b');
    expect(state.warm.regions.has('upper')).toBe(true);
    const first = planStateBefore(ctx(), w, 'a');
    expect(first.warm.regions.size).toBe(0);
  });
});

describe('texts with assistance', () => {
  it('"hulp 30 kg" instead of "-30 kg"', () => {
    const pull = exerciseById('assisted-pull-up');
    const row = { id: 'r', kind: 'work' as const, target: { weightKg: -30, repsLow: 9, repsHigh: 11 }, done: false };
    expect(targetText(row, pull)).toBe('hulp 30 kg × 9-11');
    expect(previousText({ reps: 9, weightKg: -30 }, pull)).toBe('hulp 30 kg × 9');
    expect(targetText({ ...row, target: { weightKg: 47.5, repsLow: 8, repsHigh: 10 } }, exerciseById('bench-press'))).toBe('47,5 kg × 8-10');
  });
});

describe('warming up: additions from the review', () => {
  it('a lighter working weight also clears filled warm-up rows you did not touch', () => {
    const [squat] = planWorkout([slot('a', 'Barbell Back Squat', 3, '5-8', { targetWeightKg: 100 })], ctx({ logs: [] }));
    expect(warmRows(squat).length).toBeGreaterThan(0);
    const e = exerciseById('back-squat');
    const first = squat.rows.find((r) => r.kind === 'work')!;
    const light = applyWeight(squat, first.id, 25, false, makeSnap(e, settings.profile, BODY, 25), 0, makeLight(e, settings.profile));
    expect(warmRows(light)).toHaveLength(0);
  });

  it('a warm-up row that comes out at 92% or more of the working weight drops out', () => {
    const [squat] = planWorkout([slot('a', 'Barbell Back Squat', 3, '5-8', { targetWeightKg: 100 })], ctx({ logs: [] }));
    const first = squat.rows.find((r) => r.kind === 'work')!;
    const rows = squat.rows.map((r) => (r.kind === 'warmup' && r.id.endsWith('w1') ? { ...r, share: 0.99 } : r));
    const out = applyWeight({ ...squat, rows }, first.id, 100, false, (kg) => kg);
    expect(warmRows(out)).toHaveLength(1);
  });

  it('a swapped exercise does not take over the range of the template', () => {
    const c = ctx();
    const s = slot('a', 'Barbell Back Squat', 3, '5-8');
    const swapped = planExercise(s, c, planState(c), exerciseById('leg-press'));
    const work = swapped.rows.filter((r) => r.kind === 'work');
    expect(work.some((r) => r.target.repsLow === 5 && r.target.repsHigh === 8)).toBe(false);
    const own = planExercise(s, c, planState(c));
    expect(own.rows.filter((r) => r.kind === 'work')[0].target.repsLow).toBeGreaterThanOrEqual(5);
  });

  it('a heavy squat after a bodyweight hip thrust still gets the full build-up', () => {
    const [bridge, squat] = planWorkout([slot('a', 'Glute Bridge', 3, '12-15'), slot('b', 'Barbell Back Squat', 3, '5-8', { targetWeightKg: 100 })], ctx({ logs: [] }));
    expect(warmRows(bridge)).toHaveLength(0);
    expect(warmRows(squat).length).toBeGreaterThanOrEqual(2);
  });

  it('Per spiergroep is the default; Per oefening gives every compound exercise the full build-up', () => {
    const slots = [slot('a', 'Barbell Back Squat', 3, '5-8', { targetWeightKg: 100 }), slot('b', 'Barbell Romanian Deadlift', 3, '8-10', { targetWeightKg: 100 })];
    const group = planWorkout(slots, ctx({ logs: [] }));
    expect(warmRows(group[1])).toHaveLength(1);
    const each = planWorkout(slots, ctx({ logs: [], settings: resolveStrengthSettings({ warmupScope: 'exercise' }) }));
    expect(warmRows(each[1]).length).toBeGreaterThanOrEqual(2);
  });
});
