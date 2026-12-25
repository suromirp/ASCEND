import { describe, expect, it } from 'vitest';
import type { WorkoutExercise, WorkoutRow } from './forgeWorkout/workoutRow';
import { canRemoveRow, droppedCount, droppedLine, isOwnRow, ownCountSentence, programmedWorkSets, reasonWithOwnCount, reinsertRow, removeSet, restoreDropped, rowLabel, swipeDeleteOn } from './forgeRows';

const row = (id: string, kind: 'work' | 'warmup' = 'work', done = false): WorkoutRow => ({ id, kind, target: { repsLow: 8, repsHigh: 10 }, reps: 8, weightKg: 60, done });
const ex = (rows: WorkoutRow[], reason?: string): WorkoutExercise => ({ slot: 'bench', exerciseId: 'bench', name: 'Bankdrukken', known: true, rows, restSec: 90, timed: false, ...(reason ? { reason } : {}) });
const program = () => ex([row('bench:w0', 'warmup'), row('bench:s0'), row('bench:s1'), row('bench:s2')], 'Je programma vraagt nu 3 sets van 8 tot 10 met 2 over.');

describe('isOwnRow', () => {
  it('knows program sets and own sets by their id', () => {
    expect(isOwnRow(row('bench:s0'))).toBe(false);
    expect(isOwnRow(row('bench:w1', 'warmup'))).toBe(false);
    expect(isOwnRow(row('bench:amk3x2'))).toBe(true);
    expect(isOwnRow(row('bench:cmk3x2'))).toBe(true);
  });
});

describe('removeSet', () => {
  it('removes a working set of the program and remembers it with its place', () => {
    const r = removeSet(program(), 'bench:s1');
    expect(r.ex.rows.map((x) => x.id)).toEqual(['bench:w0', 'bench:s0', 'bench:s2']);
    expect(r.ex.dropped).toEqual([{ row: expect.objectContaining({ id: 'bench:s1' }), index: 2 }]);
    expect(r.label).toBe('2');
    expect(droppedCount(r.ex)).toBe(1);
  });
  it('does not remember an own set as removed program', () => {
    const base = ex([row('bench:s0'), row('bench:a1x2')]);
    const r = removeSet(base, 'bench:a1x2');
    expect(r.ex.dropped).toBeUndefined();
    expect(r.ex.rows).toHaveLength(1);
  });
  it('does not remember a warm-up set in the program', () => {
    expect(removeSet(program(), 'bench:w0').ex.dropped).toBeUndefined();
  });
  it('may also remove a ticked set, but never the last row', () => {
    const base = ex([row('bench:s0', 'work', true), row('bench:s1')]);
    expect(canRemoveRow(base, 'bench:s0')).toBe(true);
    expect(removeSet(base, 'bench:s0').ex.rows).toHaveLength(1);
    expect(canRemoveRow(ex([row('bench:s0')]), 'bench:s0')).toBe(false);
    expect(removeSet(ex([row('bench:s0')]), 'bench:s0').ex.rows).toHaveLength(1);
  });
});

describe('terugzetten', () => {
  it('reinsertRow puts the set back in its place and empties the line', () => {
    const r = removeSet(program(), 'bench:s1');
    const back = reinsertRow(r.ex, r.removed!);
    expect(back.rows.map((x) => x.id)).toEqual(['bench:w0', 'bench:s0', 'bench:s1', 'bench:s2']);
    expect(droppedCount(back)).toBe(0);
  });
  it('restoreDropped puts everything back in the old order', () => {
    let e = removeSet(program(), 'bench:s2').ex;
    e = removeSet(e, 'bench:s0').ex;
    expect(droppedCount(e)).toBe(2);
    const back = restoreDropped(e);
    expect(back.rows.map((x) => x.id)).toEqual(['bench:w0', 'bench:s0', 'bench:s1', 'bench:s2']);
    expect(droppedCount(back)).toBe(0);
  });
  it('puts nothing back twice', () => {
    const r = removeSet(program(), 'bench:s1');
    const once = reinsertRow(r.ex, r.removed!);
    expect(reinsertRow(once, r.removed!).rows).toHaveLength(once.rows.length);
  });
});

describe('the line and the sentence', () => {
  it('says how many sets of the program are gone', () => {
    expect(droppedLine(1)).toBe('1 set van je programma verwijderd');
    expect(droppedLine(2)).toBe('2 sets van je programma verwijderd');
  });
  it('counts the sets the program asked for', () => {
    const e = removeSet(program(), 'bench:s1').ex;
    expect(programmedWorkSets(e)).toBe(3);
  });
  it('adds "Jij doet er 2." when there is one set fewer', () => {
    const e = removeSet(program(), 'bench:s1').ex;
    expect(ownCountSentence(e)).toBe('Jij doet er 2.');
    expect(reasonWithOwnCount(e)).toMatch(/over\. Jij doet er 2\.$/);
  });
  it('adds "Jij doet er 4." with an own set added', () => {
    const e = { ...program(), rows: [...program().rows, row('bench:a1x4')] };
    expect(ownCountSentence(e)).toBe('Jij doet er 4.');
  });
  it('says nothing when the number is right or the text is not about sets', () => {
    expect(ownCountSentence(program())).toBeUndefined();
    const other = ex([row('bench:s0'), row('bench:a1x2')], 'Zelfde gewicht als vorige keer.');
    expect(ownCountSentence(other)).toBeUndefined();
  });
  it('numbers working sets and warm-up sets', () => {
    expect(rowLabel(program(), 'bench:w0')).toBe('W1');
    expect(rowLabel(program(), 'bench:s2')).toBe('3');
    expect(rowLabel(program(), 'nergens')).toBe('');
  });
});

describe('restoreDropped after removing twice', () => {
  it('puts the sets back in their own order', () => {
    const start = program();
    const a = removeSet(start, 'bench:s1').ex;
    const b = removeSet(a, 'bench:s2').ex;
    expect(restoreDropped(b).rows.map((r) => r.id)).toEqual(start.rows.map((r) => r.id));
  });
});

describe('swipeDeleteOn', () => {
  it('is on by default and only off with a real false', () => {
    expect(swipeDeleteOn({})).toBe(true);
    expect(swipeDeleteOn(undefined)).toBe(true);
    expect(swipeDeleteOn({ forgeSwipeDelete: false })).toBe(false);
    expect(swipeDeleteOn({ forgeSwipeDelete: 'nee' })).toBe(true);
  });
});
