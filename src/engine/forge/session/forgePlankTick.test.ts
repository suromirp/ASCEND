// A plank (a timed exercise) can be ticked without filling in a weight.
import { describe, expect, it } from 'vitest';
import type { ExercisePrescription } from '../../../models/training';
import { planExercise } from './forgeWorkout/planExercise';
import { planState, type PlanContext } from './forgeWorkout/planState';
import { tickRow } from './forgeWorkout/tickRow';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';

const settings = resolveStrengthSettings(undefined);
const ctx: PlanContext = { logs: [], templates: [], program: null, bodyKg: 75, settings, date: '2026-11-20', modelOn: true };
const slot: ExercisePrescription = { id: 'p', exerciseName: 'Plank', sets: 3, reps: '45s', priority: 'core' };

describe('ticking off a plank', () => {
  it('without weight the row is checked off', () => {
    const e = planExercise(slot, ctx, planState(ctx));
    expect(e.timed).toBe(true);
    const row = e.rows.find((r) => r.kind === 'work')!;
    expect(row.weightKg).toBeUndefined();
    const out = tickRow([e], 'p', row.id).workout;
    expect(out[0].rows.find((r) => r.id === row.id)!.done).toBe(true);
  });
});
