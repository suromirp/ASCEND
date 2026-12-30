import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../../data/exercises';
import { addedSlotsFor, canAddExercise, canSwap, swapBlock, sessionPrescription, isAddedSlot, normalizeAddedExercises, withAddedExercise, withoutAddedSlot, workoutWithoutAdded, MAX_ADDED_PER_TEMPLATE, MAX_ADDED_TEMPLATES, type AddedExercises } from './addedExercises';
import type { WorkoutExercise } from './forgeWorkout/workoutRow';
import { forgeSlotsFor } from './forgeSlots';
import { exerciseKey } from '../program/strengthHistory';

describe('added exercises', () => {
  it('reads only known exercises, without duplicates, and ignores junk', () => {
    expect(normalizeAddedExercises(undefined)).toBeUndefined();
    expect(normalizeAddedExercises('ja')).toBeUndefined();
    expect(normalizeAddedExercises({ tpl_x: ['tibialis-raise', 'tibialis-raise', 'bestaat-niet', 4] })).toEqual({ tpl_x: ['tibialis-raise'] });
    expect(normalizeAddedExercises({ tpl_x: 'tibialis-raise' })).toBeUndefined();
  });

  it('adds after Akkoord, once, and at most three per training', () => {
    const ids = ['tpl_x'];
    let m = withAddedExercise<{ addedExercises?: AddedExercises }>({}, 'tpl_x', 'tibialis-raise', ids);
    expect(m.addedExercises).toEqual({ tpl_x: ['tibialis-raise'] });
    expect(withAddedExercise(m, 'tpl_x', 'tibialis-raise', ids)).toBe(m);
    m = withAddedExercise(m, 'tpl_x', 'bodyweight-calf-raise', ids);
    m = withAddedExercise(m, 'tpl_x', 'glute-bridge', ids);
    expect(m.addedExercises!.tpl_x).toHaveLength(MAX_ADDED_PER_TEMPLATE);
    expect(canAddExercise(m, 'tpl_x', ids)).toBe(false);
    expect(withAddedExercise(m, 'tpl_x', 'hip-thrust', ids)).toBe(m);
  });

  it('cleans up additions for templates that no longer exist, and adds nothing to an unknown template', () => {
    const m = withAddedExercise({ addedExercises: { tpl_weg: ['glute-bridge'] } }, 'tpl_x', 'tibialis-raise', ['tpl_x']);
    expect(m.addedExercises).toEqual({ tpl_x: ['tibialis-raise'] });
    const same = { addedExercises: {} };
    expect(withAddedExercise(same, 'tpl_onbekend', 'tibialis-raise', ['tpl_x'])).toBe(same);
  });

  it('with twenty trainings with an addition there is no room for a new training', () => {
    const ids = Array.from({ length: MAX_ADDED_TEMPLATES }, (_, i) => `tpl_${i}`);
    const full = { addedExercises: Object.fromEntries(ids.map((id) => [id, ['tibialis-raise']])) };
    expect(canAddExercise(full, 'tpl_nieuw', [...ids, 'tpl_nieuw'])).toBe(false);
    expect(canAddExercise(full, 'tpl_0', ids)).toBe(true);
    // With one of those templates gone there is room.
    expect(canAddExercise(full, 'tpl_nieuw', [...ids.slice(1), 'tpl_nieuw'])).toBe(true);
  });

  it('an exercise that is already in the training is not added again', () => {
    const model = { addedExercises: { tpl_x: ['tibialis-raise', 'glute-bridge'] } };
    const slots = addedSlotsFor(model, 'tpl_x', [{ id: 'ex1', exerciseName: 'Tibialis Raise', sets: 3, reps: '15', priority: 'core' }]);
    expect(slots.map((s) => s.id)).toEqual(['plus:glute-bridge']);
  });

  it('forgeSlotsFor: the template with the additions behind it, without duplicates', () => {
    const template = { id: 'tpl_x', exercises: [{ id: 'ex1', exerciseName: 'Glute Bridge', sets: 3, reps: '10', priority: 'core' as const }] };
    const slots = forgeSlotsFor(template, { addedExercises: { tpl_x: ['glute-bridge', 'tibialis-raise'] } }, '2026-11-02');
    expect(slots.map((s) => s.id)).toEqual(['ex1', 'plus:tibialis-raise']);
    expect(forgeSlotsFor({ id: 'tpl_y' }, undefined, '2026-11-02')).toEqual([]);
  });

  it('from a running training: only removed if nothing has been ticked off yet', () => {
    const ex = (slot: string, done: boolean): WorkoutExercise => ({ slot, rows: [{ id: `${slot}:s1`, done }, { id: `${slot}:s2`, done: false }] }) as unknown as WorkoutExercise;
    const workout = [ex('ex1', false), ex('plus:tibialis-raise', true)];
    expect(workoutWithoutAdded(workout, 'plus:tibialis-raise')).toBe(workout);
    expect(workoutWithoutAdded([ex('ex1', false), ex('plus:tibialis-raise', false)], 'plus:tibialis-raise').map((e) => e.slot)).toEqual(['ex1']);
    expect(workoutWithoutAdded(workout, 'bestaat-niet')).toBe(workout);
  });

  it('Ruilen after Uit deze training halen: the prescription of the session, never silently nothing', () => {
    const rows = [{ id: 'w', kind: 'warmup', done: true }, { id: 's1', kind: 'work', done: true }, { id: 's2', kind: 'work', done: false }];
    const kept = { slot: 'plus:tibialis-raise', rows } as unknown as WorkoutExercise;
    // The exercise is no longer in the training, but still in the session.
    const p = sessionPrescription([], kept);
    expect(p).toMatchObject({ id: 'plus:tibialis-raise', sets: 2, reps: '15-20', priority: 'accessory' });
    expect(exerciseKey(p!.id, p!.exerciseName).exercise?.id).toBe('tibialis-raise');
    // While it is still there, the prescription of the training holds.
    const slots = addedSlotsFor({ addedExercises: { tpl_x: ['tibialis-raise'] } }, 'tpl_x');
    expect(sessionPrescription(slots, kept)).toBe(slots[0]);
    expect(sessionPrescription([], { slot: 'ex1', rows } as unknown as WorkoutExercise)).toBeUndefined();
    expect(sessionPrescription([], { slot: 'plus:bestaat-niet', rows } as unknown as WorkoutExercise)).toBeUndefined();
  });

  it('Ruilen and Terug naar only without a ticked set, for every exercise', () => {
    const slots = [{ id: 'ex1', exerciseName: 'Bankdrukken', sets: 3, reps: '8', priority: 'core' as const }];
    const open = { slot: 'ex1', rows: [{ id: 'a', kind: 'work', done: false }] } as unknown as WorkoutExercise;
    const ticked = { slot: 'ex1', rows: [{ id: 'a', kind: 'work', done: true }, { id: 'b', kind: 'work', done: false }] } as unknown as WorkoutExercise;
    expect(canSwap(slots, open)).toBe(true);
    expect(canSwap(slots, ticked)).toBe(false);
    expect(canSwap([], { slot: 'plus:tibialis-raise', rows: [{ id: 'a', kind: 'work', done: true }] } as unknown as WorkoutExercise)).toBe(false);
    expect(canSwap([], { slot: 'plus:tibialis-raise', rows: [{ id: 'a', kind: 'work', done: false }] } as unknown as WorkoutExercise)).toBe(true);
    expect(canSwap([], { slot: 'onbekend', rows: [] } as unknown as WorkoutExercise)).toBe(false);
    expect(swapBlock(slots, open)).toBeUndefined();
    expect(swapBlock(slots, ticked)).toBe('ticked');
    expect(swapBlock([], { slot: 'onbekend', rows: [] } as unknown as WorkoutExercise)).toBe('unknown');
  });

  it('becomes a prescription that Forge recognises, after the training', () => {
    const slots = addedSlotsFor({ addedExercises: { tpl_x: ['tibialis-raise'] } }, 'tpl_x');
    expect(slots).toHaveLength(1);
    expect(slots[0]).toMatchObject({ sets: 3, reps: '15-20', priority: 'accessory' });
    expect(exerciseKey(slots[0].id, slots[0].exerciseName).exercise?.id).toBe('tibialis-raise');
    expect(addedSlotsFor({ addedExercises: { tpl_x: ['tibialis-raise'] } }, 'tpl_y')).toEqual([]);
    expect(addedSlotsFor(undefined, 'tpl_x')).toEqual([]);
  });

  it('every added exercise is recognised by name', () => {
    for (const id of ['tibialis-raise', 'bodyweight-calf-raise', 'single-leg-calf-raise', 'glute-bridge', 'hip-thrust']) {
      const [slot] = addedSlotsFor({ addedExercises: { t: [id] } }, 't');
      expect(exerciseKey(slot.id, slot.exerciseName).exercise?.id, id).toBe(exerciseById(id)!.id);
    }
  });

  it('knows which row was added and takes it away again', () => {
    const m = { addedExercises: { tpl_x: ['tibialis-raise'] } };
    expect(isAddedSlot(m, 'tpl_x', 'plus:tibialis-raise')).toBe(true);
    expect(isAddedSlot(m, 'tpl_x', 'ex8')).toBe(false);
    expect(isAddedSlot(m, 'tpl_y', 'plus:tibialis-raise')).toBe(false);
    expect(withoutAddedSlot(m, 'tpl_x', 'plus:tibialis-raise').addedExercises).toBeUndefined();
  });
});
