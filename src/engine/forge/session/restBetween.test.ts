import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../../data/exercises';
import { estimatedRest, restAfterLast, restFor, type RestRule } from './forgeWorkout/workoutRest';
import { tickRow } from './forgeWorkout/tickRow';
import type { WorkoutExercise, WorkoutRow } from './forgeWorkout/workoutRow';

// Rest between sets and before a new exercise, with made-up data.

const row = (id: string, over: Partial<WorkoutRow> = {}): WorkoutRow => ({
  id,
  kind: 'work',
  target: { weightKg: 50, repsLow: 5, repsHigh: 5, rir: 2 },
  weightKg: 50,
  reps: 5,
  rir: 2,
  done: false,
  ...over,
});
const ex = (slot: string, exerciseId: string, rows: WorkoutRow[], restSec: number, over: Partial<WorkoutExercise> = {}): WorkoutExercise => ({
  slot,
  exerciseId,
  name: slot,
  known: true,
  rows,
  restSec,
  timed: false,
  ...over,
});
const rule = (over: Partial<RestRule> = {}): RestRule => ({ length: 'advice', switchTo: 'next', own: {}, ...over });

describe('Korter, Advies and Langer', () => {
  it('Advies is the usual estimate', () => {
    expect(estimatedRest(exerciseById('back-squat'), 5, 'advice')).toBe(180);
    expect(estimatedRest(exerciseById('back-squat'), 5)).toBe(180);
  });
  it('Korter is about a quarter less, never under 1:00 and not under 2:00 for a heavy barbell exercise', () => {
    expect(estimatedRest(exerciseById('back-squat'), 5, 'shorter')).toBe(135);
    expect(estimatedRest(exerciseById('overhead-press'), 10, 'shorter')).toBe(120);
    expect(estimatedRest(exerciseById('lateral-raise'), 12, 'shorter')).toBe(75);
    expect(estimatedRest(exerciseById('plank'), undefined, 'shorter')).toBeGreaterThanOrEqual(60);
    expect(estimatedRest(exerciseById('lateral-raise'), 12, 'shorter')).toBeGreaterThanOrEqual(60);
  });
  it('Langer is about a quarter more', () => {
    expect(estimatedRest(exerciseById('back-squat'), 5, 'longer')).toBe(225);
    expect(estimatedRest(exerciseById('lateral-raise'), 12, 'longer')).toBe(120);
  });
  it('your own rest per exercise goes first, also with Korter and Langer', () => {
    expect(restFor('back-squat', exerciseById('back-squat'), 5, { 'back-squat': 240 }, 'shorter')).toBe(240);
    expect(restFor('back-squat', exerciseById('back-squat'), 5, { 'back-squat': 90 }, 'longer')).toBe(90);
  });
});

describe('heavy calf sets', () => {
  it('8 reps or fewer get 1:30, lighter calf sets 1:00', () => {
    expect(estimatedRest(exerciseById('standing-calf-raise'), 8)).toBe(90);
    expect(estimatedRest(exerciseById('standing-calf-raise'), 6)).toBe(90);
    expect(estimatedRest(exerciseById('standing-calf-raise'), 12)).toBe(60);
    expect(estimatedRest(exerciseById('standing-calf-raise'))).toBe(60);
  });
});

describe('rest at a new exercise', () => {
  const squat = (done: boolean) => ex('a', 'back-squat', [row('a1', { done })], 180);
  const lat = ex('b', 'lateral-raise', [row('b1')], 90);
  const press = ex('c', 'leg-press', [row('c1')], 120);

  it('a next set of the same exercise keeps the rest of the exercise', () => {
    const w = [ex('a', 'back-squat', [row('a1', { done: true }), row('a2')], 180), lat];
    expect(restAfterLast(w, w[0], rule())).toBe(180);
  });
  it('other muscles: a short changeover rest, at most the working rest of the next', () => {
    expect(restAfterLast([squat(true), lat], squat(true), rule())).toBe(90);
    const lightFirst = ex('a', 'lateral-raise', [row('a1', { done: true })], 90);
    const next = ex('b', 'barbell-row', [row('b1')], 180);
    expect(restAfterLast([lightFirst, next], lightFirst, rule())).toBe(60);
    const small = ex('b', 'standing-calf-raise', [row('b1')], 60);
    expect(restAfterLast([squat(true), small], squat(true), rule())).toBe(60);
  });
  it('the same muscles: the working rest of the next exercise', () => {
    expect(restAfterLast([squat(true), press], squat(true), rule())).toBe(120);
  });
  it('the same muscles with warm-up sets coming: at most the rest after warming up', () => {
    const warm = ex('c', 'leg-press', [row('w1', { kind: 'warmup' }), row('c1')], 150);
    expect(restAfterLast([squat(true), warm], squat(true), rule())).toBe(90);
  });
  it('Zoals de vorige oefening: the rest of the exercise you just finished', () => {
    expect(restAfterLast([squat(true), lat], squat(true), rule({ switchTo: 'previous' }))).toBe(180);
  });
  it('Geen timer: nothing after the last set of an exercise, but between sets there is', () => {
    expect(restAfterLast([squat(true), lat], squat(true), rule({ switchTo: 'none' }))).toBeUndefined();
    const w = [ex('a', 'back-squat', [row('a1', { done: true }), row('a2')], 180), lat];
    expect(restAfterLast(w, w[0], rule({ switchTo: 'none' }))).toBe(180);
  });
  it('your own rest goes first: first that of the next exercise, then that of the previous', () => {
    expect(restAfterLast([squat(true), lat], squat(true), rule({ own: { 'lateral-raise': 45, 'back-squat': 200 } }))).toBe(45);
    expect(restAfterLast([squat(true), lat], squat(true), rule({ own: { 'back-squat': 200 } }))).toBe(200);
  });
  it('Korter also shortens the changeover rest, not under 1:00', () => {
    expect(restAfterLast([squat(true), lat], squat(true), rule({ length: 'shorter' }))).toBe(75);
    const lightFirst = ex('a', 'lateral-raise', [row('a1', { done: true })], 90);
    const next = ex('b', 'barbell-row', [row('b1')], 180);
    expect(restAfterLast([lightFirst, next], lightFirst, rule({ length: 'shorter' }))).toBe(60);
  });
  it('Korter, Advies and Langer give the same changeover rest class (heavy or light)', () => {
    const iso = ex('a', 'lateral-raise', [row('a1', { done: true })], 90);
    const comp = ex('a', 'leg-press', [row('a1', { done: true })], 120);
    const next = ex('b', 'barbell-row', [row('b1')], 300);
    const at = (e: WorkoutExercise, length: RestRule['length'], rs: number) => restAfterLast([{ ...e, restSec: rs }, next], { ...e, restSec: rs }, rule({ length }));
    // Isolation stays light (1:00) and compound stays heavy (1:30), also when `restSec` is already scaled.
    expect(at(iso, 'advice', 90)).toBe(60);
    expect(at(iso, 'longer', 120)).toBe(75);
    expect(at(comp, 'advice', 120)).toBe(90);
    expect(at(comp, 'shorter', 90)).toBe(75);
  });
  it('an earlier skipped, still open exercise counts as next', () => {
    const skipped = ex('a', 'lateral-raise', [row('a1')], 90);
    const done = ex('b', 'back-squat', [row('b1', { done: true })], 180);
    expect(restAfterLast([skipped, done], done, rule())).toBe(90);
    expect(restAfterLast([skipped, done], done, rule({ switchTo: 'none' }))).toBeUndefined();
  });
  it('the last exercise of the training gives no rest of this kind', () => {
    expect(restAfterLast([squat(true)], squat(true), rule({ switchTo: 'none' }))).toBe(180);
  });
});

describe('ticking with the rule', () => {
  it('without a rule tickRow behaves as always', () => {
    const w = [ex('a', 'back-squat', [row('a1')], 180), ex('b', 'lateral-raise', [row('b1')], 90)];
    expect(tickRow(w, 'a', 'a1').restSec).toBe(180);
  });
  it('with the rule the rest after the last set follows the next exercise', () => {
    const w = [ex('a', 'back-squat', [row('a1')], 180), ex('b', 'lateral-raise', [row('b1')], 90)];
    expect(tickRow(w, 'a', 'a1', 0, rule()).restSec).toBe(90);
    expect(tickRow(w, 'a', 'a1', 0, rule({ switchTo: 'none' })).restSec).toBeUndefined();
  });
});
