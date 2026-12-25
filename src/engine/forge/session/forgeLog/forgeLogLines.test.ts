import { describe, expect, it } from 'vitest';
import { deriveChanges, setCountEvent, spotterEvents, underRangeEvent } from './forgeLogEvents';
import { forgeLogEmptyText, joinReasons } from './forgeLogText';
import { legendIds, lineMarks, marksFor } from './forgeLogMarks';
import { linesPerSet, resolveForgeLogView } from './forgeLogLines';
import type { ExerciseLines, SetLine, SetMark, SetMarkKind } from './forgeLogShape';
import type { ForgeEvent } from '../../../../models/forgeLog';
import type { WorkoutExercise, WorkoutRow } from '../forgeWorkout/workoutRow';
import type { ExerciseSetLog } from '../../../../models/sessionMeasures';

// A made-up training: a leg press with three work sets and a warm-up set.
const T0 = 1_700_000_000_000;
const row = (id: string, extra: Partial<WorkoutRow> = {}): WorkoutRow => ({
  id, kind: 'work', target: { repsLow: 8, repsHigh: 10, rir: 1 }, weightKg: 80, reps: 10, done: true, ...extra,
});
const exercise = (rows: WorkoutRow[]): WorkoutExercise => ({ slot: 'lp', exerciseId: 'leg-press', name: 'Pin-Loaded Leg Press', known: true, rows, restSec: 120, timed: false });
const ev = (e: Partial<ForgeEvent> & Pick<ForgeEvent, 'kind' | 'rowId' | 'set'>): ForgeEvent => ({ id: `${e.kind}-${e.rowId}-${e.at ?? 0}`, at: T0, exerciseId: 'leg-press', exercise: 'Pin-Loaded Leg Press', ...e });

describe('linesPerSet', () => {
  it('set 3 with own and under is one line, with both reasons in one sentence', () => {
    const rows = [row('w1', { kind: 'warmup', weightKg: 40, reps: 8, rir: undefined }), row('s1'), row('s2'), row('s3', { weightKg: 85, reps: 7, rir: 0 })];
    const ex = exercise(rows);
    const events = [
      ev({ kind: 'eigen', rowId: 's3', set: '3', at: T0, from: { kg: 80, reps: 10 }, to: { kg: 85, reps: 10 } }),
      underRangeEvent(ex, rows[3], T0 + 1000, 'u3'),
    ];
    const out = linesPerSet(events, { workout: [ex], view: 'wijzigingen' });
    expect(out).toHaveLength(1);
    expect(out[0].lines).toHaveLength(1);
    const line = out[0].lines[0];
    expect(line).toMatchObject({ set: '3', kg: 85, reps: 7, rir: 0, changed: true });
    expect(line.reason).toBe('Zelf aangepast en onder het bereik van 8 tot 10 herhalingen met 1 over.');
  });

  it('set 1 that was adjusted before the RIR choice shows the RIR of now: 0', () => {
    const ex = exercise([row('s1', { weightKg: 85, reps: 8, rir: 0 }), row('s2', { done: false })]);
    const events = [ev({ kind: 'eigen', rowId: 's1', set: '1', from: { kg: 80, reps: 10, rir: 1 }, to: { kg: 85, reps: 8, rir: 1 } })];
    const [g] = linesPerSet(events, { workout: [ex], view: 'wijzigingen' });
    expect(g.lines[0]).toMatchObject({ set: '1', kg: 85, reps: 8, rir: 0 });
    expect(g.lines[0].rirAssumed).toBeUndefined();
  });

  it('an assumed RIR comes along as assumed', () => {
    const ex = exercise([row('s1', { rir: 1, rirAssumed: true }), row('s2')]);
    const [g] = linesPerSet([], { workout: [ex], view: 'alle' });
    expect(g.lines[0]).toMatchObject({ rir: 1, rirAssumed: true });
  });

  it('a set that was removed and added again is one line', () => {
    const removed = row('s3');
    const back = row('s3b', { weightKg: 75, reps: 10, rir: 2 });
    const ex = exercise([row('s1'), row('s2'), back]);
    const events = [
      setCountEvent('weggehaald', ex, removed, '3', T0, 'e1'),
      setCountEvent('toegevoegd', ex, back, '3', T0 + 5000, 'e2'),
    ];
    const [g] = linesPerSet(events, { workout: [ex], view: 'wijzigingen' });
    expect(g.lines).toHaveLength(1);
    expect(g.lines[0]).toMatchObject({ set: '3', kg: 75, rir: 2 });
    expect(g.lines[0].removed).toBeUndefined();
    expect(g.lines[0].reason).toBe('Weggehaald en weer toegevoegd.');
  });

  it('a removed set that did not come back stays a line, as removed', () => {
    const ex = exercise([row('s1'), row('s2')]);
    const [g] = linesPerSet([setCountEvent('weggehaald', ex, row('s3'), '3', T0, 'e1')], { workout: [ex], view: 'alle' });
    expect(g.lines.map((l) => l.set)).toEqual(['1', '2', '3']);
    expect(g.lines[2]).toMatchObject({ removed: true, reason: 'Zelf weggehaald.' });
    expect(g.lines[2].heaviest).toBeUndefined();
  });

  it('an old log without RIR fields and with broken sets reads without error', () => {
    const logged = [{ exerciseId: 'leg-press', exerciseName: 'Leg Press', sets: [{ reps: 10, weightKg: 80 }, null, { reps: 9, weightKg: 85, rir: 'x' }] }] as unknown as ExerciseSetLog[];
    const events = [ev({ kind: 'eigen', rowId: 'a', set: '2', from: { kg: 80 }, to: { kg: 85 } })];
    const [g] = linesPerSet(events, { logged, view: 'alle' });
    expect(g.lines.map((l) => l.set)).toEqual(['1', '2']);
    expect(g.lines[1]).toMatchObject({ kg: 85, reps: 9, changed: true, reason: 'Zelf aangepast.' });
    expect(g.lines[1].rir).toBeUndefined();
    expect(g.lines[1].heaviest).toBe(true);
  });

  it('a training without changes: Wijzigingen is empty, Alle sets shows everything', () => {
    const ex = exercise([row('w1', { kind: 'warmup', weightKg: 40, rir: undefined }), row('s1'), row('s2', { weightKg: 85, reps: 8 })]);
    expect(linesPerSet([], { workout: [ex], view: 'wijzigingen' })).toEqual([]);
    const [g] = linesPerSet([], { workout: [ex], view: 'alle' });
    expect(g.lines.map((l) => l.set)).toEqual(['W1', '1', '2']);
    expect(g.lines.every((l) => l.reason === '' && !l.changed)).toBe(true);
    expect(g.lines.find((l) => l.heaviest)?.set).toBe('2');
  });

  it('in the logbook without workout: the logged sets with their numbers and the history with them', () => {
    const logged: ExerciseSetLog[] = [{ exerciseId: 'leg-press', exerciseName: 'Pin-Loaded Leg Press', sets: [
      { reps: 8, weightKg: 40, kind: 'warmup' },
      { reps: 10, weightKg: 80, rir: 1, rirAssumed: true, kind: 'work' },
      { reps: 7, weightKg: 85, rir: 0, kind: 'work' },
    ] }];
    const events = [
      ev({ kind: 'meegerekend', rowId: 's2', set: '2', at: T0, from: { kg: 80, reps: 10 }, to: { kg: 85, reps: 8 } }),
      ev({ kind: 'eigen', rowId: 's2', set: '2', at: T0 + 1000, from: { kg: 85, reps: 8 }, to: { kg: 85, reps: 7 } }),
    ];
    const changes = linesPerSet(events, { logged, view: 'wijzigingen' });
    expect(changes[0].lines).toHaveLength(1);
    expect(changes[0].lines[0]).toMatchObject({ set: '2', kg: 85, reps: 7, rir: 0, heaviest: true });
    expect(changes[0].lines[0].reason).toBe('Zwaarder gezet omdat je vorige set beter ging dan Forge vroeg en zelf aangepast.');
    const all = linesPerSet(events, { logged, view: 'alle' });
    expect(all[0].lines.map((l) => [l.set, l.rirAssumed ?? false])).toEqual([['W1', false], ['1', true], ['2', false]]);
  });

  it('without workout and log (finished without a ticked set): the state comes from the history and is not done', () => {
    const events = [ev({ kind: 'eigen', rowId: 's1', set: '1', from: { kg: 80 }, to: { kg: 82.5, reps: 9, rir: 1 } })];
    const [g] = linesPerSet(events, { view: 'wijzigingen' });
    expect(g.lines[0]).toMatchObject({ set: '1', kg: 82.5, reps: 9, rir: 1, skipped: true, done: false });
  });

  it('after Hoeveel over the ticked set itself gets no counted-along line, the next set does', () => {
    const before = [exercise([row('s1', { weightKg: 80, reps: 10, rir: 2, done: true }), row('s2', { weightKg: 80, reps: 10, done: false })])];
    const after = [exercise([row('s1', { weightKg: 80, reps: 10, rir: 0, done: true }), row('s2', { weightKg: 80, reps: 8, done: false })])];
    const made = deriveChanges(before, after, { kind: 'meegerekend', via: { slot: 'lp', rowId: 's1' } }, T0, () => 'q1');
    expect(made.map((e) => e.set)).toEqual(['2']);
    expect(made[0]).toMatchObject({ kind: 'meegerekend', via: '1' });
  });

  it('the empty state: before the first ticking nothing yet, after that everything according to schema', () => {
    expect(forgeLogEmptyText([exercise([row('s1', { done: false })])])).toBe('Nog niets veranderd.');
    expect(forgeLogEmptyText([exercise([row('s1', { done: true }), row('s2', { done: false })])])).toBe('Geen wijzigingen, alles volgens schema.');
    expect(forgeLogEmptyText(undefined)).toBe('Geen wijzigingen, alles volgens schema.');
  });

  it('the spotter line belongs to every set from the prescription, but is not a change', () => {
    const ex = { ...exercise([row('s1', { target: { repsLow: 5, repsHigh: 5, rir: 1, spotter: true } }), row('s2', { target: { repsLow: 5, repsHigh: 5, rir: 1, spotter: true } })]) };
    const events = spotterEvents([ex], T0, () => 'sp');
    expect(linesPerSet(events, { workout: [ex], view: 'wijzigingen' })).toEqual([]);
    const [g] = linesPerSet(events, { workout: [ex], view: 'alle' });
    expect(g.lines.map((l) => l.reason)).toEqual(['Zonder spotter minstens 1 over.', 'Zonder spotter minstens 1 over.']);
  });

  it('a set that is only in the history does not count as heaviest set', () => {
    const logged: ExerciseSetLog[] = [{ exerciseId: 'leg-press', exerciseName: 'Leg Press', sets: [{ reps: 10, weightKg: 80, kind: 'work' }, { reps: 10, weightKg: 82.5, kind: 'work' }] }];
    const events = [ev({ kind: 'eigen', rowId: 'x', set: '3', from: { kg: 80 }, to: { kg: 100, reps: 5 } })];
    const [g] = linesPerSet(events, { logged, view: 'alle' });
    expect(g.lines.find((l) => l.heaviest)?.set).toBe('2');
  });

  it('removing twice and adding once: one line back, one stays removed', () => {
    const back = row('s3c', { weightKg: 70, rir: 2 });
    const ex = exercise([row('s1'), row('s2'), back]);
    const events = [
      setCountEvent('weggehaald', ex, row('s3'), '3', T0, 'e1'),
      setCountEvent('toegevoegd', ex, row('s3b'), '3', T0 + 1000, 'e2'),
      setCountEvent('weggehaald', ex, row('s3b'), '3', T0 + 2000, 'e3'),
      setCountEvent('toegevoegd', ex, back, '3', T0 + 3000, 'e4'),
    ];
    const [g] = linesPerSet(events, { workout: [ex], view: 'wijzigingen' });
    expect(g.lines.filter((l) => l.set === '3' && !l.removed)).toHaveLength(1);
    expect(g.lines.find((l) => l.key.endsWith('s3c'))).toMatchObject({ kg: 70, reason: 'Weggehaald en weer toegevoegd.' });
  });

  it('an old log without row id links on number; a set that is not in the log is not done', () => {
    const logged: ExerciseSetLog[] = [{ exerciseId: 'leg-press', exerciseName: 'Leg Press', sets: [{ reps: 10, weightKg: 80, kind: 'work' }, { reps: 8, weightKg: 85, kind: 'work' }] }];
    const events = [ev({ kind: 'eigen', rowId: 's3', set: '3', from: { kg: 80 }, to: { kg: 85 } })];
    const [g] = linesPerSet(events, { logged, view: 'wijzigingen' });
    expect(g.lines).toHaveLength(1);
    expect(g.lines[0]).toMatchObject({ set: '3', kg: 85, skipped: true, done: false });
  });

  it('a log with row id links on row: set 1 open, set 2 adjusted, set 3 below the range', () => {
    // Without a row id the reason lands on the wrong set and "Set 3" shows twice.
    const logged: ExerciseSetLog[] = [{ exerciseId: 'leg-press', exerciseName: 'Leg Press', sets: [
      { reps: 10, weightKg: 85, kind: 'work', rowId: 's2' },
      { reps: 6, weightKg: 85, rir: 0, kind: 'work', rowId: 's3' },
    ] }];
    const events = [
      ev({ kind: 'eigen', rowId: 's2', set: '2', at: T0, from: { kg: 80 }, to: { kg: 85 } }),
      ev({ kind: 'onder', rowId: 's3', set: '3', at: T0 + 1000, to: { kg: 85, reps: 6 }, fact: 'Onder het bereik van 8 tot 10 herhalingen.' }),
    ];
    const [g] = linesPerSet(events, { logged, view: 'alle' });
    expect(g.lines.map((l) => [l.set, l.reason])).toEqual([['1', 'Zelf aangepast.'], ['2', 'Onder het bereik van 8 tot 10 herhalingen.']]);
    expect(g.lines.every((l) => !l.skipped)).toBe(true);
  });

  it('an event at a set that was not logged becomes afterwards a dimmed line "niet gedaan"', () => {
    const logged: ExerciseSetLog[] = [{ exerciseId: 'leg-press', exerciseName: 'Leg Press', sets: [{ reps: 10, weightKg: 80, kind: 'work', rowId: 's1' }] }];
    const events = [ev({ kind: 'meegerekend', rowId: 's2', set: '2', from: { kg: 80, reps: 10 }, to: { kg: 85, reps: 8 } })];
    const [g] = linesPerSet(events, { logged, view: 'wijzigingen' });
    expect(g.lines[0]).toMatchObject({ set: '2', kg: 85, skipped: true, done: false });
    expect(g.lines[0].heaviest).toBeUndefined();
  });

  it('a spotter line "1 tot 3" with two logged sets gives no empty third line', () => {
    const logged: ExerciseSetLog[] = [{ exerciseId: 'leg-press', exerciseName: 'Leg Press', sets: [{ reps: 5, weightKg: 100, kind: 'work', rowId: 's1' }, { reps: 5, weightKg: 100, kind: 'work', rowId: 's2' }] }];
    const events = [ev({ kind: 'spotter', rowId: 's1', set: '1 tot 3', to: { rir: 1 } })];
    const [g] = linesPerSet(events, { logged, view: 'alle' });
    expect(g.lines.map((l) => l.set)).toEqual(['1', '2']);
    expect(g.lines.every((l) => l.reason === 'Zonder spotter minstens 1 over.')).toBe(true);
  });

  it('the same exercise twice in a log gives two blocks with own keys', () => {
    const one = { exerciseId: 'leg-press', exerciseName: 'Leg Press', sets: [{ reps: 10, weightKg: 80, kind: 'work' as const }] };
    const out = linesPerSet([], { logged: [one, one], view: 'alle' });
    expect(out).toHaveLength(2);
    const keys = out.flatMap((g) => [g.key, ...g.lines.map((l) => l.key)]);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('Alle sets during the training: done sets and sets with a reason, no open sets without a reason', () => {
    const ex = exercise([row('s1'), row('s2', { done: false }), row('s3', { done: false })]);
    const events = [ev({ kind: 'meegerekend', rowId: 's3', set: '3', from: { kg: 80 }, to: { kg: 77.5 } })];
    const [g] = linesPerSet(events, { workout: [ex], view: 'alle' });
    expect(g.lines.map((l) => l.set)).toEqual(['1', '3']);
  });

  it('counted along names the set that was the cause, if the event knows it', () => {
    const before = [exercise([row('s1', { weightKg: 80, reps: 10, done: true }), row('s2', { weightKg: 77.5, done: false }), row('s3', { weightKg: 80, done: false })])];
    const after = [exercise([row('s1', { weightKg: 80, reps: 10, done: true }), row('s2', { weightKg: 77.5, done: false }), row('s3', { weightKg: 75, done: false })])];
    const [made] = deriveChanges(before, after, { kind: 'meegerekend', via: { slot: 'lp', rowId: 's1' } }, T0, () => 'm1');
    expect(made).toMatchObject({ kind: 'meegerekend', set: '3', via: '1' });
    const [g] = linesPerSet([made], { workout: after, view: 'wijzigingen' });
    expect(g.lines[0].reason).toBe('Lichter gezet omdat set 1 zwaarder ging dan Forge vroeg.');
    const reps = { ...made, id: 'm2', from: { kg: 75, reps: 10 }, to: { kg: 75, reps: 8 } };
    expect(linesPerSet([reps], { workout: after, view: 'wijzigingen' })[0].lines[0].reason).toBe('Herhalingen aangepast aan set 1.');
  });

  it('Lookout: set 4 (72,5 kg × 6) that Forge adjusted but was not ticked, shows afterwards as not done', () => {
    const logged: ExerciseSetLog[] = [{ exerciseId: 'leg-press', exerciseName: 'Leg Press', sets: [
      { reps: 6, weightKg: 80, rir: 0, kind: 'work', rowId: 's1' },
      { reps: 6, weightKg: 75, rir: 1, kind: 'work', rowId: 's2' },
      { reps: 6, weightKg: 72.5, rir: 1, kind: 'work', rowId: 's3' },
    ] }];
    const events = [ev({ kind: 'meegerekend', rowId: 's4', set: '4', via: '3', from: { kg: 75, reps: 8 }, to: { kg: 72.5, reps: 6 } })];
    const [g] = linesPerSet(events, { logged, view: 'alle' });
    const four = g.lines.find((l) => l.set === '4')!;
    expect(four).toMatchObject({ kg: 72.5, reps: 6, skipped: true, done: false });
    expect(four.heaviest).toBeUndefined();
    expect(g.lines.find((l) => l.heaviest)?.set).toBe('1');
  });

  it('the same reason twice appears once', () => {
    expect(joinReasons(['zelf aangepast', 'zelf aangepast'])).toBe('Zelf aangepast.');
    expect(joinReasons(['a', 'b', 'c'])).toBe('A, b en c.');
    expect(joinReasons([])).toBe('');
  });

  it('Verloop shows: Wijzigingen is the advice, something odd too', () => {
    expect(resolveForgeLogView(undefined)).toBe('wijzigingen');
    expect(resolveForgeLogView({ forgeLogView: 'alle' })).toBe('alle');
    expect(resolveForgeLogView({ forgeLogView: 3 })).toBe('wijzigingen');
  });
});

describe('marks', () => {
  const m = (kind: SetMarkKind, via?: string): SetMark => (via ? { kind, via } : { kind });

  it('marksFor: fixed order and deduplicated', () => {
    const events = [
      ev({ kind: 'onder', rowId: 'a', set: '1', at: 1 }),
      ev({ kind: 'eigen', rowId: 'a', set: '1', at: 2 }),
      ev({ kind: 'eigen', rowId: 'a', set: '1', at: 3 }),
      ev({ kind: 'bijgestuurd', rowId: 'a', set: '1', at: 4 }),
      ev({ kind: 'meegerekend', rowId: 'a', set: '1', at: 5 }),
      ev({ kind: 'spotter', rowId: 'a', set: '1', at: 6 }),
      ev({ kind: 'past-niet', rowId: 'a', set: '1', at: 7 }),
    ];
    expect(marksFor(events, false).map((x) => x.kind)).toEqual(['eigen', 'forge', 'let-op', 'spotter']);
    expect(marksFor([], false)).toEqual([]);
  });

  it('marksFor: carried over keeps via, also if a later event adds to it', () => {
    expect(marksFor([ev({ kind: 'doorgevoerd', rowId: 'a', set: '2', via: '1' })], false)).toEqual([m('doorgevoerd', '1')]);
    expect(marksFor([ev({ kind: 'doorgevoerd', rowId: 'a', set: '2', at: 1 }), ev({ kind: 'doorgevoerd', rowId: 'a', set: '2', via: '1', at: 2 })], false)).toEqual([m('doorgevoerd', '1')]);
    expect(marksFor([ev({ kind: 'doorgevoerd', rowId: 'a', set: '2' })], false)).toEqual([m('doorgevoerd')]);
  });

  it('marksFor: removed without return stays removed; come back gets only added', () => {
    const gone = ev({ kind: 'weggehaald', rowId: 'a', set: '3', at: 1 });
    const added = ev({ kind: 'toegevoegd', rowId: 'b', set: '3', at: 2 });
    expect(marksFor([gone], false)).toEqual([m('weggehaald')]);
    expect(marksFor([gone, added], true)).toEqual([m('toegevoegd')]);
    expect(marksFor([gone], true)).toEqual([m('toegevoegd')]);
  });

  it('linesPerSet: removed and come back has only added, reason stays filled', () => {
    const removed = row('s3');
    const back = row('s3b');
    const ex = exercise([row('s1'), row('s2'), back]);
    const events = [setCountEvent('weggehaald', ex, removed, '3', T0, 'e1'), setCountEvent('toegevoegd', ex, back, '3', T0 + 5000, 'e2')];
    const [g] = linesPerSet(events, { workout: [ex], view: 'wijzigingen' });
    expect(g.lines[0].marks).toEqual([m('toegevoegd')]);
    expect(g.lines[0].reason).not.toBe('');
  });

  it('lineMarks: heaviest and not done come from the line, in order', () => {
    const base = { marks: [m('eigen'), m('let-op')] };
    expect(lineMarks({ ...base, heaviest: true, done: true }).map((x) => x.id)).toEqual(['zwaarste', 'let-op', 'eigen']);
    expect(lineMarks({ ...base, done: false }).map((x) => x.id)).toEqual(['let-op', 'eigen', 'niet-gedaan']);
    expect(lineMarks({ marks: [m('doorgevoerd', '2')], done: true })).toEqual([{ id: 'doorgevoerd', via: '2' }]);
  });

  it('lineMarks: a removed set is never not done', () => {
    expect(lineMarks({ marks: [m('weggehaald')], removed: true, done: false }).map((x) => x.id)).toEqual(['weggehaald']);
  });

  it('legendIds: only signs that occur, rir only with a visible RIR', () => {
    const line = (extra: Partial<SetLine>): SetLine => ({ key: 'k', set: '1', warmup: false, changed: false, reason: '', marks: [], ...extra });
    const g = (lines: SetLine[]): ExerciseLines => ({ key: 'x', exerciseId: 'x', exercise: 'X', lines });
    expect(legendIds([g([line({})])])).toEqual([]);
    expect(legendIds([g([line({ marks: [m('eigen')], rir: 2 }), line({ heaviest: true, done: false })])])).toEqual(['zwaarste', 'eigen', 'niet-gedaan', 'rir']);
    expect(legendIds([g([line({ marks: [m('weggehaald')], removed: true, rir: 1 })])])).toEqual(['weggehaald']);
  });

  it('an open past-niet keeps the let-op sign and the open flag', () => {
    const ex = exercise([row('s1', { done: false }), row('s2')]);
    const [g] = linesPerSet([ev({ kind: 'past-niet', rowId: 's1', set: '1', fact: 'Geen gewicht van dit toestel past.' })], { workout: [ex], view: 'alle' });
    const l = g.lines.find((x) => x.set === '1')!;
    expect(l.open).toBe(true);
    expect(lineMarks(l).map((x) => x.id)).toContain('let-op');
    expect(l.reason).not.toBe('');
  });
});
