import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { ExercisePrescription } from '../../../models/training';
import { demoStrengthLogs, demoWeights } from '../../../test/fixtures/strengthLogs';
import { planWorkout } from './forgeWorkout/planExercise';
import { tickRow, updateRow } from './forgeWorkout/tickRow';
import { toStrengthData } from './forgeWorkout/workoutLog';
import type { PlanContext } from './forgeWorkout/planState';
import type { WorkoutExercise } from './forgeWorkout/workoutRow';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';

const { templates, program } = buildDefaultProgramData();
const settings = resolveStrengthSettings(undefined);
const profile = settings.profile;
const logs = demoStrengthLogs();
const BODY = demoWeights[0].kg;

const ctx = (over: Partial<PlanContext> = {}): PlanContext => ({ logs, templates, program, bodyKg: BODY, settings, date: '2026-10-22', modelOn: true, ...over });
const slot = (id: string, exerciseName: string, sets: number, reps: string, extra: Partial<ExercisePrescription> = {}): ExercisePrescription => ({ id, exerciseName, sets, reps, priority: 'core', ...extra });

describe('without a spotter in the prescription', () => {
  const failing = (id: string, name: string) => slot(id, name, 3, '6-8', { rpe: 10 });
  const rirs = (ex: WorkoutExercise) => ex.rows.filter((r) => r.kind === 'work').map((r) => r.target.rir);

  it('prescribes at least 1 in reserve for bench press with a barbell and marks the sets', () => {
    const [ex] = planWorkout([failing('bench-press', 'Barbell Bench Press')], ctx());
    expect(rirs(ex).every((r) => r !== undefined && r >= 1)).toBe(true);
    expect(ex.rows.filter((r) => r.kind === 'work').every((r) => r.target.spotter)).toBe(true);
  });

  it('leaves a machine with 0 in reserve as it is', () => {
    const [ex] = planWorkout([failing('lat-pulldown', 'Cable Lat Pulldown')], ctx());
    expect(rirs(ex).every((r) => r === 0)).toBe(true);
    expect(ex.rows.some((r) => r.target.spotter)).toBe(false);
  });

  it('with safety arms in the gym it may be 0', () => {
    const safe = { ...settings, profile: { ...profile, spotterRack: true } };
    const [ex] = planWorkout([failing('bench-press', 'Barbell Bench Press')], ctx({ settings: safe }));
    expect(rirs(ex).every((r) => r === 0)).toBe(true);
    expect(ex.rows.some((r) => r.target.spotter)).toBe(false);
  });

  it('with the setting off it may also be 0', () => {
    const [ex] = planWorkout([failing('bench-press', 'Barbell Bench Press')], ctx({ settings: { ...settings, noSpotter: false } }));
    expect(rirs(ex).every((r) => r === 0)).toBe(true);
  });

  it('a set that already has 2 in reserve gets no mark', () => {
    const [ex] = planWorkout([slot('bench-press', 'Barbell Bench Press', 3, '6-8', { rpe: 8 })], ctx());
    expect(ex.rows.some((r) => r.target.spotter)).toBe(false);
  });

  it('blocks nothing: a 0 you filled in yourself stays 0 in the log', () => {
    const [ex] = planWorkout([failing('bench-press', 'Barbell Bench Press')], ctx());
    const first = ex.rows.find((r) => r.kind === 'work')!;
    const typed = updateRow(ex, first.id, { rir: 0 });
    const ticked = tickRow([typed], typed.slot, first.id).workout;
    const data = toStrengthData(ticked)!;
    expect(data[0].sets[0].rir).toBe(0);
    expect(data[0].sets[0].rirAssumed).toBeUndefined();
  });
});
