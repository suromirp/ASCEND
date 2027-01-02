// What the short version does to a running training. Made-up trainings.

import { describe, expect, it } from 'vitest';
import type { WorkoutExercise, WorkoutRow } from './forgeWorkout/workoutRow';
import { doesLess, setsNow, shortFromDraft, shortInput, shortVersionOf, withAway, withShortVersion, type ShortVersion } from './shortPlan';
import { viewShort } from './shortVersion';
import { pairsOf } from './superset';

const row = (id: string, over: Partial<WorkoutRow> = {}): WorkoutRow => ({ id, kind: 'work', target: { repsLow: 8, repsHigh: 10, weightKg: 40 }, weightKg: 40, reps: 8, done: false, ...over });
const ex = (slot: string, exerciseId: string, sets: number, over: Partial<WorkoutExercise> = {}): WorkoutExercise => ({
  slot, exerciseId, name: slot, known: true, restSec: 90, timed: false, rows: Array.from({ length: sets }, (_, i) => row(`${slot}:s${i}`)), ...over,
});
const whole = [ex('a', 'dumbbell-bench-press', 4), ex('b', 'lat-pulldown', 4), ex('c', 'dumbbell-curl', 3)];
const cut = (sets: Record<string, number>) => whole.flatMap((e) => (sets[e.slot] === 0 ? [] : [{ ...e, rows: e.rows.slice(0, sets[e.slot] ?? e.rows.length) }]));
const short = (sets: Record<string, number>): ShortVersion => ({ minutes: 15, turns: true, sets, made: [], own: [] });
const ids = (list: readonly WorkoutExercise[]) => list.map((e) => `${e.slot}${e.rows.length}`).join(' ');

describe('the training after the choice', () => {
  it('takes sets and exercises away, and gives them back', () => {
    const sets = { a: 2, c: 0 };
    const less = withShortVersion(whole, cut(sets), short(sets), [], []).workout;
    expect(ids(less)).toBe('a2 b4');
    expect(ids(withShortVersion(less, whole, undefined, [], []).workout)).toBe('a4 b4 c3');
  });

  it('a ticked set never goes, also when it is one of the last', () => {
    const now = [ex('a', 'dumbbell-bench-press', 4, { rows: [row('a:s0'), row('a:s1'), row('a:s2', { done: true }), row('a:s3', { done: true })] }), whole[1], whole[2]];
    const sets = { a: 3 };
    const next = withShortVersion(now, cut(sets), short(sets), [], []).workout;
    expect(next[0].rows.map((r) => r.id)).toEqual(['a:s0', 'a:s2', 'a:s3']);
  });

  it('an exercise with a ticked set stays even when the plan leaves it out', () => {
    const now = [whole[0], whole[1], ex('c', 'dumbbell-curl', 3, { rows: [row('c:s0', { done: true }), row('c:s1')] })];
    expect(ids(withShortVersion(now, cut({ c: 0 }), short({ c: 0 }), [], []).workout)).toBe('a4 b4 c2');
  });

  it('a weight of your own stays, and a set that comes back takes it over', () => {
    const now = [ex('a', 'dumbbell-bench-press', 2, { rows: [row('a:s0', { weightKg: 36, edited: true }), row('a:s1', { weightKg: 36, edited: true })] }), whole[1], whole[2]];
    const next = withShortVersion(now, whole, undefined, [], []).workout;
    expect(next[0].rows.map((r) => r.weightKg)).toEqual([36, 36, 36, 36]);
  });

  it('a set you took away yourself does not come back', () => {
    const now = [ex('a', 'dumbbell-bench-press', 3), whole[1], whole[2]];
    expect(ids(withShortVersion(now, whole, undefined, [], ['a:s3']).workout)).toBe('a3 b4 c3');
  });
});

describe('what was yours comes back', () => {
  it('a number you typed in a set that left, and in an exercise that left', () => {
    const typed = [
      { ...whole[0], rows: whole[0].rows.map((r, i) => (i === 3 ? { ...r, weightKg: 55, edited: true } : r)) }, whole[1],
      { ...whole[2], rows: whole[2].rows.map((r, i) => (i === 0 ? { ...r, weightKg: 12, edited: true } : r)) },
    ];
    const sets = { a: 2, c: 0 };
    const less = withShortVersion(typed, cut(sets), short(sets), [], []);
    expect(ids(less.workout)).toBe('a2 b4');
    const back = withShortVersion(withAway(less.workout, less.away), whole, undefined, [], []);
    expect(ids(back.workout)).toBe('a4 b4 c3');
    expect(back.workout[0].rows[3].weightKg).toBe(55);
    expect(back.workout[2].rows[0].weightKg).toBe(12);
    expect(back.away).toEqual([]);
  });

  it('a set you added in the short version counts when you open it again, and is not added twice', () => {
    const sets = { a: 2 };
    const now = [{ ...whole[0], rows: [...whole[0].rows.slice(0, 2), row('a:a1')] }, whole[1], whole[2]];
    const input = shortInput(whole, now, 2.7, short(sets));
    expect(setsNow(input, now)).toEqual({ a: 3, b: 4, c: 3 });
    expect(input.exercises[0].full).toBe(5);
    // Akkoord without a change.
    expect(ids(withShortVersion(now, cut({ a: 3 }), short({ a: 3 }), [], []).workout)).toBe('a3 b4 c3');
    expect(ids(withShortVersion(now, whole, undefined, [], []).workout)).toBe('a5 b4 c3');
  });
});

describe('what it starts from and what is kept', () => {
  it('your own superset comes back with the whole training, one it made does not', () => {
    const now = [{ ...whole[0], superset: 'b' }, { ...whole[1], superset: 'a' }, whole[2]];
    const made: ShortVersion = { ...short({ c: 2 }), made: [['a', 'b']] };
    expect(shortInput(whole, now, 2.7, made).own).toEqual([]);
    expect(shortInput(whole, now, 2.7).own).toEqual([['a', 'b']]);
    // One of the two is not there today: it is remembered.
    expect(shortInput(whole, [whole[0], whole[2]], 2.7, { ...short({ b: 0 }), own: [['a', 'b']] }).own).toEqual([['a', 'b']]);
  });

  it('the whole training without turns is no short version', () => {
    const input = shortInput(whole, whole, 2.7);
    const all = { a: 4, b: 4, c: 3 };
    const choice = { minutes: 60, turns: true };
    expect(shortVersionOf(input, choice, all, viewShort(input, all, choice))).toBeUndefined();
    const less = shortVersionOf(input, choice, { ...all, c: 0 }, viewShort(input, { ...all, c: 0 }, choice));
    expect(less?.sets).toEqual({ c: 0 });
    expect(doesLess(less)).toBe(true);
    // In turns, but nothing less: the log counts it as the whole training.
    const tight = { minutes: 30, turns: true };
    const turns = shortVersionOf(input, tight, all, viewShort(input, all, tight));
    expect(turns?.made.length).toBeGreaterThan(0);
    expect(doesLess(turns)).toBe(false);
  });

  it('a set you added yourself counts as part of the whole', () => {
    const now = [{ ...whole[0], rows: [...whole[0].rows, row('a:a1')] }, whole[1], whole[2]];
    expect(shortInput(whole, now, 2.7).exercises[0].full).toBe(5);
  });

  it('reads only a usable draft', () => {
    expect(shortFromDraft(undefined)).toBeUndefined();
    expect(shortFromDraft({ minutes: 'x', sets: {} })).toBeUndefined();
    expect(shortFromDraft({ minutes: 30, sets: { a: 2, b: 'x' }, made: [['a', 'b'], 3] })).toEqual({ minutes: 30, turns: true, sets: { a: 2 }, made: [['a', 'b']], own: [] });
  });

  it('puts the pairs in the training', () => {
    expect(pairsOf(withShortVersion(whole, whole, undefined, [['a', 'c']], []).workout)).toEqual([['a', 'c']]);
  });
});
