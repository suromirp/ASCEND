import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../../data/exercises';
import type { ExercisePrescription, SessionLog } from '../../../models/training';
import type { SetLog } from '../../../models/sessionMeasures';
import { writtenThatDay } from '../exercises/gymDevice';
import { DEFAULT_PROFILE, hostBaseKg, type GymProfile } from '../program/strengthSettings/gymProfile';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import { applyWeight, carryChange } from './forgeInput';
import { reckonWeight, type ReckonContext } from './forgeReckon';
import { planWorkout } from './forgeWorkout/planExercise';
import type { PlanContext } from './forgeWorkout/planState';
import { leftOnMachine, plateLoad, plateSteps } from './forgeWorkout/plateLoad';
import type { WorkoutExercise, WorkoutRow } from './forgeWorkout/workoutRow';

// Made-up numbers.
const TODAY = '2026-10-13';
const set = (reps: number, weightKg: number, rir?: number): SetLog => ({ reps, weightKg, ...(rir !== undefined ? { rir } : {}) });
const log = (date: string, id: string, name: string, sets: SetLog[]): SessionLog => ({ id: `l_${date}_${id}`, templateId: 'tpl_x', type: 'strength', completedDate: date, completedAt: `${date}T18:00:00Z`, variant: 'full', durationMinutes: 60, source: 'manual', strengthData: [{ exerciseId: id, exerciseName: name, sets }] });
const ctxOf = (logs: SessionLog[], over: Partial<PlanContext> = {}): PlanContext => ({ logs, templates: [], bodyKg: 80, settings: resolveStrengthSettings({}), date: TODAY, modelOn: true, ...over });
const press = (extra: Partial<ExercisePrescription> = {}): ExercisePrescription => ({ id: 'a', exerciseName: 'Leg Press', sets: 3, reps: '8-10', priority: 'core', ...extra });
const first = (ex: WorkoutExercise) => ex.rows.find((r) => r.kind === 'work')!;

describe('a lighter weight typed over what Forge asks', () => {
  it('never asks fewer reps than the set did at the heavier weight', () => {
    const row = (i: number): WorkoutRow => ({ id: `r${i}`, kind: 'work', target: { weightKg: 60, repsLow: 9, repsHigh: 15, rir: 2 }, weightKg: 60, reps: 13, forgeReps: 13, done: false });
    // Strength at which the estimate at 55 kg lies below the 13 reps that stand there.
    const ex: WorkoutExercise = { slot: 's', exerciseId: 'bench-press', name: 'Bench', known: true, rows: [row(0), row(1)], restSec: 120, timed: false, strengthKg: 72, fatiguePerSet: 0.03 };
    const ctx: ReckonContext = { profile: DEFAULT_PROFILE, workSets: 'descending', bodyKg: 80, maxToFailure: 20, on: true };
    const after = reckonWeight(ex, carryChange(ex, applyWeight(ex, 'r0', 55, false), 'r0', 'weightKg'), 'r0', ctx);
    expect(after.rows[0].reps).toBe(13);
    expect(after.rows[1].reps!).toBeGreaterThanOrEqual(13);
  });
});

describe('a lighter weight after a set that went worse', () => {
  it('follows the estimate of today and not the plan of before', () => {
    const row = (i: number, over: Partial<WorkoutRow> = {}): WorkoutRow => ({ id: `r${i}`, kind: 'work', target: { weightKg: 60, repsLow: 8, repsHigh: 12, rir: 2 }, weightKg: 60, reps: 10, forgeReps: 10, done: false, ...over });
    const ex: WorkoutExercise = { slot: 's', exerciseId: 'bench-press', name: 'Bench', known: true, rows: [row(0, { done: true, reps: 5, rir: 0 }), row(1)], restSec: 120, timed: false, strengthKg: 72, fatiguePerSet: 0.03 };
    const ctx: ReckonContext = { profile: DEFAULT_PROFILE, workSets: 'descending', bodyKg: 80, maxToFailure: 20, on: true };
    const after = reckonWeight(ex, applyWeight(ex, 'r1', 57.5, false), 'r1', ctx);
    expect(after.rows[1].reps!).toBeLessThan(10);
  });
});

describe('a sentence that names reps', () => {
  const logs = [log('2026-10-06', 'leg-press', 'Leg Press', [set(9, 80, 2), set(9, 80, 2), set(9, 80, 2)])];
  it('leaves the number out when a light week asks another one', () => {
    const [usual] = planWorkout([press()], ctxOf(logs));
    expect(usual.reason).toMatch(/probeer/);
    const [light] = planWorkout([press()], ctxOf(logs, { light: { rirExtra: 2, setsFactor: 0.6 } as PlanContext['light'] }));
    expect(first(light).reps).toBeLessThan(first(usual).reps!);
    expect(light.reason).toBe('Zelfde gewicht als vorige keer.');
  });
});

describe('a step up beside a program whose first set is to failure', () => {
  const targets = [{ repsLow: 6, repsHigh: 8, rir: 0, failure: true }, { repsLow: 8, repsHigh: 10, rir: 2 }];
  const logs = [log('2026-10-06', 'leg-press', 'Leg Press', [set(10, 80, 2), set(10, 80, 2)])];
  it('offers no step back when the weight comes from the program and not from the step', () => {
    const [plain] = planWorkout([press({ sets: 2 })], ctxOf(logs));
    expect(plain.raise?.line).toMatch(/erbij/);
    const [ex] = planWorkout([press({ sets: 2, setTargets: targets })], ctxOf(logs));
    expect(ex.raise).toBeUndefined();
  });
});

describe('a calf raise on the hack squat', () => {
  const profile: GymProfile = { ...DEFAULT_PROFILE, exerciseMachine: { 'hack-squat': [{ since: '2026-09-01', baseKg: 20 }] } };
  const calf = exerciseById('calf-raise-plates')!;

  it('offers the own weight of the machine, without changing a training by itself', () => {
    expect(hostBaseKg(profile, 'calf-raise-plates')).toBe(20);
    expect(plateLoad(60, calf, profile)?.perSide).toEqual([25, 5]);
    const own: GymProfile = { ...profile, exerciseMachine: { ...profile.exerciseMachine, 'calf-raise-plates': [{ since: '2026-09-02' }] } };
    expect(hostBaseKg(own, 'calf-raise-plates')).toBeUndefined();
  });

  it('counts the own weight of both sides when the machine has it per side', () => {
    const perSide: GymProfile = { ...profile, exerciseMachine: { 'hack-squat': [{ since: '2026-09-01', baseKg: 10, loading: 'per_side' }] } };
    expect(hostBaseKg(perSide, 'calf-raise-plates')).toBe(20);
  });

  it('goes on from the plates the hack squat left', () => {
    const row = (id: string, kg: number, done: boolean): WorkoutRow => ({ id, kind: 'work', target: { repsLow: 8, repsHigh: 10 }, weightKg: kg, reps: 8, done });
    const ex = (slot: string, exerciseId: string, rows: WorkoutRow[]): WorkoutExercise => ({ slot, exerciseId, name: slot, known: true, rows, restSec: 90, timed: false });
    const workout = [ex('a', 'hack-squat', [row('a0', 100, true)]), ex('b', 'calf-raise-plates', [row('b0', 60, false)])];
    const left = leftOnMachine(workout, workout[1], profile);
    expect(left?.perSide).toEqual([25, 15]);
    expect(plateSteps(workout[1], profile, left)[0]).toMatchObject({ add: [5], remove: [15] });
    // Nothing ticked before: nothing is on the machine yet.
    const fresh = [ex('a', 'hack-squat', [row('a0', 100, false)]), workout[1]];
    expect(leftOnMachine(fresh, fresh[1], profile)).toBeUndefined();
  });
});

describe('the day a way of loading is held', () => {
  const logs = [log(TODAY, 'hack-squat', 'Hack Squat', [set(8, 40)])];
  it('is the day of a saved training with the exercise, in this gym or without one', () => {
    expect(writtenThatDay(logs, 'hack-squat', TODAY, 'home')).toBe(true);
    expect(writtenThatDay(logs, 'hack-squat', '2026-10-14', 'home')).toBe(false);
    expect(writtenThatDay(logs, 'leg-press', TODAY, 'home')).toBe(false);
    expect(writtenThatDay([{ ...logs[0], gymProfileId: 'other' }], 'hack-squat', TODAY, 'home')).toBe(false);
  });
});
