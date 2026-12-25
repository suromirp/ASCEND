import { describe, expect, it } from 'vitest';
import { appendEvents, deriveChanges, FORGE_LOG_MAX, isOpen, MERGE_MS, noFitEvent, setLabel, spotterEvents, underRangeEvent, unseenCount } from './forgeLogEvents';
import { stateText } from './forgeLogText';
import { cleanForgeLog } from './cleanForgeLog';
import type { ForgeEvent } from '../../../../models/forgeLog';
import type { WorkoutExercise, WorkoutRow } from '../forgeWorkout/workoutRow';

const row = (i: number, extra: Partial<WorkoutRow> = {}): WorkoutRow => ({
  id: `bench:s${i}`, kind: 'work', target: { repsLow: 8, repsHigh: 10, rir: 2 }, weightKg: 62.5, reps: 8, done: false, ...extra,
});
const exercise = (rows: WorkoutRow[]): WorkoutExercise => ({ slot: 'bench', exerciseId: 'bench-press', name: 'Barbell Bench Press', known: true, rows, restSec: 120, timed: false });
let n = 0;
const id = () => `ev${++n}`;
const T0 = 1_700_000_000_000;

describe('deriveChanges', () => {
  const before = [exercise([row(0, { done: true }), row(1), row(2)])];

  it('an own adjustment is an event of the kind eigen, with from and to', () => {
    const after = [exercise([row(0, { done: true }), row(1, { weightKg: 60 }), row(2)])];
    const out = deriveChanges(before, after, { kind: 'eigen', edited: { slot: 'bench', rowId: 'bench:s1' } }, T0, id);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ kind: 'eigen', set: '2', from: { kg: 62.5, reps: 8 }, to: { kg: 60, reps: 8 }, exercise: 'Barbell Bench Press' });
  });

  it('what changed along in later working sets has been carried over, with the set it came from', () => {
    const after = [exercise([row(0, { done: true }), row(1, { weightKg: 60 }), row(2, { weightKg: 60 })])];
    const out = deriveChanges(before, after, { kind: 'eigen', edited: { slot: 'bench', rowId: 'bench:s1' } }, T0, id);
    expect(out.map((e) => [e.set, e.kind])).toEqual([['2', 'eigen'], ['3', 'doorgevoerd']]);
    expect(out[1].via).toBe('2');
  });

  it('warm-up sets that shift along by themselves are not an event', () => {
    const w = (kg: number): WorkoutRow => ({ id: 'bench:w0', kind: 'warmup', target: { repsLow: 5, repsHigh: 5 }, weightKg: kg, reps: 5, done: false });
    const b = [exercise([w(30), row(1)])];
    const a = [exercise([w(25), row(1, { weightKg: 50 })])];
    const out = deriveChanges(b, a, { kind: 'eigen', edited: { slot: 'bench', rowId: 'bench:s1' } }, T0, id);
    expect(out.map((e) => e.set)).toEqual(['1']);
  });

  it('Lichter is adjusted', () => {
    const after = [exercise([row(0, { done: true }), row(1, { weightKg: 60 }), row(2, { weightKg: 60 })])];
    const out = deriveChanges(before, after, { kind: 'bijgestuurd' }, T0, id);
    expect(out.map((e) => e.kind)).toEqual(['bijgestuurd', 'bijgestuurd']);
  });

  it('ticking off, a new planning and a swapped exercise are not an event', () => {
    const ticked = [exercise([row(0, { done: true }), row(1, { done: true, rir: 2, rirAssumed: true }), row(2)])];
    expect(deriveChanges(before, ticked, { kind: 'eigen' }, T0, id)).toEqual([]);
    const after = [exercise([row(0, { done: true }), row(1, { weightKg: 60 }), row(2)])];
    expect(deriveChanges(before, after, { kind: 'negeer' }, T0, id)).toEqual([]);
    const swapped = [{ ...after[0], exerciseId: 'incline-bench-press' }];
    expect(deriveChanges(before, swapped, { kind: 'eigen' }, T0, id)).toEqual([]);
  });

  it('nothing changed, nothing logged', () => {
    expect(deriveChanges(before, before, { kind: 'eigen' }, T0, id)).toEqual([]);
  });
});

describe('appendEvents', () => {
  const ev = (at: number, to: ForgeEvent['to'], from: ForgeEvent['from'] = { kg: 62.5, reps: 8 }, kind: ForgeEvent['kind'] = 'eigen'): ForgeEvent => ({ id: id(), at, exerciseId: 'bench-press', exercise: 'Barbell Bench Press', rowId: 'bench:s1', set: '2', kind, from, to });

  it('typing in several steps is one action: start of the first, end of the last', () => {
    const log = appendEvents(appendEvents([], [ev(T0, { kg: 6, reps: 8 })]), [ev(T0 + 2000, { kg: 60, reps: 8 }, { kg: 6, reps: 8 })]);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ at: T0 + 2000, from: { kg: 62.5, reps: 8 }, to: { kg: 60, reps: 8 } });
  });

  it('back to the start removes the event', () => {
    const log = appendEvents(appendEvents([], [ev(T0, { kg: 60, reps: 8 })]), [ev(T0 + 1000, { kg: 62.5, reps: 8 }, { kg: 60, reps: 8 })]);
    expect(log).toEqual([]);
  });

  it('a change long after is a new event', () => {
    const log = appendEvents(appendEvents([], [ev(T0, { kg: 60, reps: 8 })]), [ev(T0 + MERGE_MS + 1, { kg: 57.5, reps: 8 }, { kg: 60, reps: 8 })]);
    expect(log).toHaveLength(2);
  });

  it('adjusting is never merged', () => {
    const a = ev(T0, { kg: 60, reps: 8 }, { kg: 62.5, reps: 8 }, 'bijgestuurd');
    const b = ev(T0 + 1000, { kg: 57.5, reps: 8 }, { kg: 60, reps: 8 }, 'bijgestuurd');
    expect(appendEvents(appendEvents([], [a]), [b])).toHaveLength(2);
  });

  it('keeps at most FORGE_LOG_MAX events, the oldest drop off', () => {
    const many = Array.from({ length: FORGE_LOG_MAX + 5 }, (_, i) => ({ ...ev(T0 + i * 10 * MERGE_MS, { kg: i }), rowId: `r${i}` }));
    const log = appendEvents([], many);
    expect(log).toHaveLength(FORGE_LOG_MAX);
    expect(log[0].rowId).toBe('r5');
  });
});

describe('notices and their resolution', () => {
  const ex = exercise([row(0, { done: true }), row(1), row(2)]);
  const fit = { rowId: 'bench:s1', setNo: 2, weightKg: 62.5, repsLow: 8, repsHigh: 10 };

  it('past-niet says which set and is open until that set is resolved', () => {
    const e = noFitEvent(ex, fit, T0, id())!;
    expect(e).toMatchObject({ kind: 'past-niet', set: '2', fact: 'Geen gewicht van dit toestel past bij 8 tot 10 herhalingen.' });
    expect(isOpen(e, [ex])).toBe(true);
    expect(isOpen(e, [exercise([row(0, { done: true }), row(1, { edited: true }), row(2)])])).toBe(false);
    expect(isOpen(e, [exercise([row(0, { done: true }), row(1, { weightKg: 55 }), row(2)])])).toBe(false);
    expect(isOpen(e, [exercise([row(0, { done: true }), row(1, { done: true }), row(2)])])).toBe(false);
  });

  it('a set below the range is a fact with the range included', () => {
    const e = underRangeEvent(ex, row(0, { done: true, reps: 6, rir: 1 }), T0, id());
    expect(e.kind).toBe('onder');
    expect(e.fact).toBe('Onder het bereik van 8 tot 10 herhalingen met 2 over.');
    expect(stateText(e.to)).toBe('62,5 kg × 6');
  });

  it('the dot counts what Forge did, not what you did yourself, and no resolved notice', () => {
    const own: ForgeEvent = { id: 'a', at: T0 + 10, exerciseId: 'bench-press', exercise: 'x', rowId: 'bench:s1', set: '2', kind: 'eigen' };
    const lighter: ForgeEvent = { ...own, id: 'b', kind: 'bijgestuurd' };
    const nofit = noFitEvent(ex, fit, T0 + 20, 'c')!;
    expect(unseenCount([own], T0, [ex])).toBe(0);
    expect(unseenCount([own, lighter, nofit], T0, [ex])).toBe(2);
    expect(unseenCount([own, lighter, nofit], T0 + 15, [ex])).toBe(1);
    const solved = exercise([row(0, { done: true }), row(1, { edited: true }), row(2)]);
    expect(unseenCount([own, lighter, nofit], T0, [solved])).toBe(1);
  });
});

describe('without spotter in the history', () => {
  it('the spotter sign is already on the set and does not count for the dot', () => {
    const ex = exercise([row(0, { target: { repsLow: 8, repsHigh: 10, rir: 1, spotter: true } })]);
    expect(unseenCount(spotterEvents([ex], T0 + 5, id), T0, [ex])).toBe(0);
  });

  it('one event per exercise with the sets where the reserve went up', () => {
    const ex = exercise([row(0, { target: { repsLow: 8, repsHigh: 10, rir: 1, spotter: true } }), row(1, { target: { repsLow: 8, repsHigh: 10, rir: 1, spotter: true } }), row(2, { target: { repsLow: 8, repsHigh: 10, rir: 2 } })]);
    const out = spotterEvents([ex], T0, id);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ kind: 'spotter', set: '1 tot 2', to: { rir: 1 } });
    expect(setLabel(ex, 'bench:s2')).toBe('3');
  });
  it('without marked sets no event', () => {
    expect(spotterEvents([exercise([row(0)])], T0, id)).toEqual([]);
  });
});

describe('cleanForgeLog', () => {
  const good = { id: 'a', at: T0, exerciseId: 'bench-press', exercise: 'Bench', rowId: 'r1', set: '1', kind: 'eigen', from: { kg: 60, reps: 8 }, to: { kg: 62.5, reps: 8, rir: 2 } };

  it('keeps what is intact and drops the rest', () => {
    const out = cleanForgeLog([good, { ...good, id: 'b', kind: 'raar' }, { ...good, id: 'c', at: 'gisteren' }, null, 7, { ...good, id: 'd', exercise: '' }, { ...good, id: 'a' }]);
    expect(out?.map((e) => e.id)).toEqual(['a']);
  });
  it('cleans the state and sorts by time', () => {
    const out = cleanForgeLog([{ ...good, id: 'z', at: T0 + 5, to: { kg: 'zwaar', reps: 8, rir: 99 } }, good]);
    expect(out?.map((e) => e.id)).toEqual(['a', 'z']);
    expect(out?.[1].to).toEqual({ reps: 8 });
  });
  it('gives nothing back for junk or an empty list', () => {
    expect(cleanForgeLog(undefined)).toBeUndefined();
    expect(cleanForgeLog('x')).toBeUndefined();
    expect(cleanForgeLog([])).toBeUndefined();
    expect(cleanForgeLog([{ nope: 1 }])).toBeUndefined();
  });
});
