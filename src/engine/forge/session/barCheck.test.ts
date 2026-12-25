// Made-up numbers: the first warm-up set of the squat logged as 10 kg x 10, with a 20 kg bar.
import { describe, expect, it } from 'vitest';
import { barNote, underBar } from './barCheck';
import { strengthFor, type ReckonContext } from './forgeReckon';
import type { WorkoutExercise, WorkoutRow } from './forgeWorkout/workoutRow';
import { DEFAULT_PROFILE } from '../program/strengthSettings/gymProfile';

const warm = (kg: number | undefined): WorkoutRow => ({ id: 'w0', kind: 'warmup', target: { weightKg: 20, repsLow: 10, repsHigh: 10 }, ...(kg !== undefined ? { weightKg: kg } : {}), reps: 10, done: false });
const work = (id: string, kg: number, over: Partial<WorkoutRow> = {}): WorkoutRow => ({ id, kind: 'work', target: { weightKg: 82.5, repsLow: 5, repsHigh: 7, rir: 1 }, weightKg: kg, reps: 5, forgeReps: 5, done: false, ...over });
const squat = (rows: WorkoutRow[], exerciseId = 'back-squat'): WorkoutExercise => ({ slot: 'sq', exerciseId, name: 'Squat', known: true, rows, restSec: 180, timed: false, strengthKg: 99, fatiguePerSet: 0.03 });

describe('a weight under the empty bar', () => {
  it('10 kg on the back squat with a bar of 20 gets a soft line', () => {
    const ex = squat([warm(10), work('s0', 82.5)]);
    expect(underBar(ex, 'w0', DEFAULT_PROFILE)).toBe(20);
    expect(barNote(ex, 'w0', DEFAULT_PROFILE)).toBe('Lege stang is 20 kg. Klopt 10?');
  });

  it('the bar itself, a heavier weight, an empty field or 0 kg give nothing', () => {
    for (const kg of [20, 22.5, undefined, 0]) expect(barNote(squat([warm(kg), work('s0', 82.5)]), 'w0', DEFAULT_PROFILE)).toBeUndefined();
  });

  it('only for an exercise with a barbell', () => {
    const press = squat([warm(10), work('s0', 100)], 'leg-press');
    expect(barNote(press, 'w0', DEFAULT_PROFILE)).toBeUndefined();
  });

  it('a working set under the bar does not silently count as your strength of today', () => {
    const ctx: ReckonContext = { profile: DEFAULT_PROFILE, workSets: 'descending', bodyKg: 80, maxToFailure: 20, on: true };
    const ex = squat([work('s0', 10, { reps: 12, done: true, rir: 1, rirAssumed: false }), work('s1', 72.5, { target: { weightKg: 65, repsLow: 7, repsHigh: 9, rir: 2 } })]);
    // Without the set below the bar Forge uses the strength of the prescription. The prescription of this set, 65 x
    // 7, implies less: 84.5.
    expect(strengthFor(ex, 's1', ctx)).toBeCloseTo(99 * (1 - 0.03 - 0.06), 6);
  });

  it('the lower limit of the prescription works together with a set under the bar', () => {
    const ctx: ReckonContext = { profile: DEFAULT_PROFILE, workSets: 'descending', bodyKg: 80, maxToFailure: 20, on: true };
    // The prescription of set 2 (82.5 x 7 with 1 in reserve) implies more than the strength of the model (99 minus
    // 6%). The set below the bar does not count, the lower limit does.
    const ex = squat([work('s0', 10, { reps: 12, done: true, rir: 1, rirAssumed: false }), work('s1', 72.5, { target: { weightKg: 82.5, repsLow: 7, repsHigh: 9, rir: 1 } })]);
    expect(strengthFor(ex, 's1', ctx)).toBeCloseTo(82.5 * (1 + 8 / 30), 6);
  });
});
