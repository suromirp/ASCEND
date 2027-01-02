import { describe, expect, it } from 'vitest';
import { withPairs } from './superset';
import type { WorkoutExercise, WorkoutRow } from './forgeWorkout/workoutRow';
import { changesExercise, exerciseAfter, exerciseLine, exerciseShares, justDone, lockFields, lockGoal, lockNotice, lockSet, nextFields, nextPicture, openRowOf, setTitle, soonText, soonTitle } from './lockScreen';

// A made-up training.
const row = (id: string, over: Partial<WorkoutRow> = {}): WorkoutRow => ({ id, kind: 'work', target: { weightKg: 60, repsLow: 6, repsHigh: 8, rir: 2 }, weightKg: 60, reps: 7, done: false, ...over });
const ex = (slot: string, exerciseId: string, rows: WorkoutRow[], over: Partial<WorkoutExercise> = {}): WorkoutExercise => ({ slot, exerciseId, name: slot, known: true, rows, restSec: 180, timed: false, ...over });
const warm = row('w', { kind: 'warmup', target: { weightKg: 30, repsLow: 8, repsHigh: 8 }, weightKg: 30, reps: 8 });
const training = () => [ex('bench', 'bench-press', [warm, row('a1'), row('a2')]), ex('row', 'barbell-row', [row('b1'), row('b2')]), ex('curl', 'dumbbell-curl', [row('c1')])];
const ticked = (w: WorkoutExercise[], ids: string[]) => w.map((e) => ({ ...e, rows: e.rows.map((r) => (ids.includes(r.id) ? { ...r, done: true, doneAt: 1000 + ids.indexOf(r.id) } : r)) }));
const set = (r: WorkoutRow, exerciseId = 'bench-press', over: Partial<WorkoutExercise> = {}) => lockSet([ex('x', exerciseId, [r], over)], undefined)!;

describe('the set on the lock screen', () => {
  it('is the one Forge points at, counted among the sets of its kind', () => {
    const w = training();
    expect(setTitle(lockSet(w, undefined)!)).toBe('Warming-up');
    const at = lockSet(w, { slot: 'bench', rowId: 'a2' })!;
    expect(setTitle(at)).toBe('Set 2 van 2');
    expect(soonTitle(at)).toBe('Straks set 2 van 2');
    expect(soonText(at)).toBe('60 kg × 7 met 2 over');
  });
  it('goes on to the next open one when that set is done, and is gone when all are', () => {
    const w = ticked(training(), ['w', 'a1']);
    expect(lockSet(w, { slot: 'bench', rowId: 'a1' })!.row.id).toBe('a2');
    expect(lockSet(ticked(training(), ['w', 'a1', 'a2', 'b1', 'b2', 'c1']), undefined)).toBeUndefined();
  });
  it('shows what the set needs: help of a machine, seconds, or only reps', () => {
    expect(lockFields(set(row('r')))).toEqual([{ field: 'weightKg', what: 'kg', value: 60 }, { field: 'reps', what: 'herhalingen', value: 7 }]);
    const helped = set(row('r', { weightKg: -25 }), 'assisted-pull-up');
    expect(lockFields(helped)[0]).toMatchObject({ what: 'kg hulp', value: -25 });
    expect(soonText(helped)).toBe('25 kg hulp × 7 met 2 over');
    const hold = set(row('r', { target: { repsLow: 1, repsHigh: 1, holdSec: 20 }, weightKg: undefined, reps: undefined, seconds: 25 }), 'l-sit', { hold: true });
    expect(lockFields(hold)).toEqual([{ field: 'seconds', what: 'seconden', value: 25 }]);
    const plank = set(row('r', { target: { repsLow: 45, repsHigh: 45, timedSec: 45 }, weightKg: undefined, reps: undefined }), 'plank', { timed: true });
    expect(lockFields(plank)).toEqual([{ field: 'seconds', what: 'seconden', value: 45, fixed: true }]);
    expect(lockFields(set(row('r', { target: { repsLow: 8, repsHigh: 10 }, weightKg: undefined }), 'push-up')).map((f) => f.field)).toEqual(['reps']);
    expect(lockFields(set(row('r', { target: { repsLow: 8, repsHigh: 10 }, weightKg: undefined })))[0]).toEqual({ field: 'weightKg', what: 'kg', value: undefined });
  });
  it('names the goal, also when it is open at the top', () => {
    expect(lockGoal(set(row('r')))).toEqual({ aim: '6 tot 8', left: '2 over' });
    expect(lockGoal(set(row('r', { target: { repsLow: 9, repsHigh: 9, failure: true, rir: 0 } })))).toEqual({ aim: '9 of meer', left: '0 over' });
    expect(lockGoal(lockSet(training(), undefined)!)).toEqual({ aim: '8', left: undefined });
  });
});

describe('the next set as a picture', () => {
  it('has a round per set of its kind and a dot per rep', () => {
    const w = ticked(training(), ['w', 'a1']);
    const next = nextPicture(lockSet(w, undefined)!);
    expect(next).toEqual({ rounds: [{ id: 'a1', is: 'done' }, { id: 'a2', is: 'next' }], dots: { reps: 7, left: 2 }, left: '2 over' });
    expect(nextPicture(lockSet(training(), undefined)!)).toEqual({ rounds: [{ id: 'w', is: 'next' }] });
  });
  it('keeps the words and drops the dots where nobody can count them', () => {
    expect(nextPicture(set(row('r', { reps: 18 }))).dots).toEqual({ reps: 18, left: 2 });
    expect(nextPicture(set(row('r', { reps: 19 })))).toMatchObject({ left: '2 over' });
    expect(nextPicture(set(row('r', { reps: 19 }))).dots).toBeUndefined();
  });
  it('leaves out a weight that is empty or nothing, and draws at most five open dots', () => {
    expect(nextFields(set(row('r'))).map((f) => f.field)).toEqual(['weightKg', 'reps']);
    expect(nextFields(set(row('r', { weightKg: 0 }))).map((f) => f.field)).toEqual(['reps']);
    expect(nextPicture(set(row('r', { target: { repsLow: 6, repsHigh: 8, rir: 7 } })))).toMatchObject({ left: '5+ over', dots: { left: 5 } });
  });
  it('has no dots for a hold, which counts seconds', () => {
    expect(nextPicture(set(row('r', { target: { repsLow: 1, repsHigh: 1, holdSec: 20, rir: 2 }, seconds: 20, reps: undefined }), 'l-sit', { hold: true })).dots).toBeUndefined();
  });
  it('names the exercise only when it is another one than you just did', () => {
    const named = (ids: string[]) => { const w = ticked(training(), ids); return changesExercise(w, lockSet(w, undefined)!); };
    expect(named([])).toBe(false);
    expect(named(['w'])).toBe(false);
    expect(named(['w', 'a1'])).toBe(false);
    expect(named(['w', 'a1', 'a2'])).toBe(true);
  });
});

describe('"Hoeveel had je over?"', () => {
  it('is about the set you ticked last, and only a work set in reps', () => {
    expect(justDone(training())).toBeUndefined();
    expect(justDone(ticked(training(), ['w']))).toBeUndefined();
    expect(justDone(ticked(training(), ['w', 'b1', 'a1']))?.row.id).toBe('a1');
    expect(justDone([ex('h', 'l-sit', [row('h1', { done: true, doneAt: 5 })], { hold: true })])).toBeUndefined();
  });
});

describe('"Je training"', () => {
  it('has a line per exercise', () => {
    const w = ticked(training(), ['w', 'a1', 'c1']);
    const now = lockSet(w, { slot: 'bench', rowId: 'a2' });
    expect(w.map((e) => exerciseLine(e, now))).toEqual(['nu · set 2 · 60 kg × 7', '2 sets van 6 tot 8', 'klaar']);
    expect(exerciseShares(w)).toEqual([0.5, 0, 1]);
  });
  it('takes the first open set of an exercise you choose, and none of one that is done', () => {
    const w = ticked(training(), ['b1', 'c1']);
    expect(openRowOf(w, 'row')).toEqual({ slot: 'row', rowId: 'b2' });
    expect(openRowOf(w, 'curl')).toBeUndefined();
    const pair = withPairs(training(), [['bench', 'row']]);
    expect(openRowOf(pair, 'row')).toEqual({ slot: 'row', rowId: 'b1' });
  });
  it('shows what comes next, and goes back to what you skipped', () => {
    const w = ticked(training(), ['c1']);
    expect(exerciseAfter(w, 'bench')?.slot).toBe('row');
    expect(exerciseAfter(w, 'row')?.slot).toBe('bench');
    expect(exerciseAfter(ticked(training(), ['a1', 'a2', 'c1']), 'row')).toBeUndefined();
  });
});

describe('the live notification', () => {
  it('says your set, and during the rest the set that comes after it', () => {
    const w = ticked(training(), ['w', 'a1']);
    const parts = [{ done: 1, total: 2 }, { done: 0, total: 2 }, { done: 0, total: 1 }];
    const text = 'Set 2 van 2 · 60 kg × 7';
    expect(lockNotice(w, undefined, undefined)).toEqual({ title: 'bench', text, chip: '2/2', parts });
    expect(lockNotice(w, undefined, 5000)).toEqual({ title: 'bench', text, chip: '2/2', parts, rest: { endsAt: 5000, title: 'Rust', over: 'Rust voorbij' } });
  });
  it('says so when all sets are done', () => {
    expect(lockNotice(ticked(training(), ['w', 'a1', 'a2', 'b1', 'b2', 'c1']), undefined, 5000)).toMatchObject({ title: 'Al je sets zijn gedaan', text: 'Open ASCEND om af te ronden.' });
  });
});
