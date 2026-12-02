// I-255 (e): een plank (tijdoefening) is af te vinken zonder gewicht in te vullen.
import { describe, expect, it } from 'vitest';
import type { ExercisePrescription } from '../models/training';
import { planExercise, planState, tickRow, type PlanContext } from './forgeWorkout';
import { resolveStrengthSettings } from './strengthSettings';

const settings = resolveStrengthSettings(undefined);
const ctx: PlanContext = { logs: [], templates: [], program: null, bodyKg: 75, settings, date: '2026-11-20', modelOn: true };
const slot: ExercisePrescription = { id: 'p', exerciseName: 'Plank', sets: 3, reps: '45s', priority: 'core' };

describe('plank afvinken', () => {
  it('zonder gewicht gaat de rij op af', () => {
    const e = planExercise(slot, ctx, planState(ctx));
    expect(e.timed).toBe(true);
    const row = e.rows.find((r) => r.kind === 'work')!;
    expect(row.weightKg).toBeUndefined();
    const out = tickRow([e], 'p', row.id).workout;
    expect(out[0].rows.find((r) => r.id === row.id)!.done).toBe(true);
  });
});
