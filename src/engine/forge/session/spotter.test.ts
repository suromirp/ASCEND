import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../../data/exercises';
import type { ExercisePrescription } from '../../../models/training';
import { DEFAULT_PROFILE } from '../program/strengthSettings/gymProfile';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import { spotterApplies, spotterSlot } from './spotter';

const slot = (extra: Partial<ExercisePrescription> = {}): ExercisePrescription => ({ id: 'bench', exerciseName: 'Bench Press', sets: 3, reps: '6-8', priority: 'core', ...extra });

describe('which exercises ask for a spotter', () => {
  it('barbell on chest or shoulders yes, machine, cable and dumbbell no', () => {
    for (const id of ['bench-press', 'incline-bench-press', 'back-squat', 'front-squat', 'close-grip-bench-press']) expect(exerciseById(id)?.failureRisk, id).toBe(true);
    for (const id of ['deadlift', 'barbell-row', 'lat-pulldown', 'dumbbell-shoulder-press', 'leg-press']) expect(exerciseById(id)?.failureRisk, id).toBeUndefined();
  });
});

describe('spotterApplies', () => {
  const on = resolveStrengthSettings(undefined);
  it('is on by default for a risky barbell exercise', () => {
    expect(spotterApplies(exerciseById('bench-press'), on)).toBe(true);
    expect(spotterApplies(exerciseById('lat-pulldown'), on)).toBe(false);
    expect(spotterApplies(undefined, on)).toBe(false);
  });
  it('lapses with safety arms in the gym', () => {
    const safe = { ...on, profile: { ...DEFAULT_PROFILE, spotterRack: true } };
    expect(spotterApplies(exerciseById('bench-press'), safe)).toBe(false);
  });
  it('lapses with the setting off', () => {
    expect(spotterApplies(exerciseById('bench-press'), { ...on, noSpotter: false })).toBe(false);
  });
});

describe('spotterSlot', () => {
  it('raises 0 in reserve to 1 and turns "tot het uiterste" into an open set with reserve', () => {
    const out = spotterSlot(slot({ setTargets: [{ repsLow: 7, repsHigh: 9, rir: 2 }, { repsLow: 11, repsHigh: 11, rir: 0, failure: true }] }));
    expect(out?.raised).toEqual([false, true]);
    expect(out?.slot.setTargets?.[0]).toEqual({ repsLow: 7, repsHigh: 9, rir: 2 });
    expect(out?.slot.setTargets?.[1]).toEqual({ repsLow: 11, repsHigh: 11, rir: 1, open: true });
  });
  it('sets an RPE of 10 to 9', () => {
    const out = spotterSlot(slot({ rpe: 10 }));
    expect(out?.slot.rpe).toBe(9);
    expect(out?.raised).toEqual([true, true, true]);
  });
  it('leaves a prescription with 1 or more in reserve untouched', () => {
    expect(spotterSlot(slot({ rpe: 9 }))).toBeUndefined();
    expect(spotterSlot(slot({ rpe: 8 }))).toBeUndefined();
    expect(spotterSlot(slot())).toBeUndefined();
    expect(spotterSlot(slot({ setTargets: [{ repsLow: 7, repsHigh: 9, rir: 1 }] }))).toBeUndefined();
  });
});
