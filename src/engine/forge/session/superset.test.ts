import { describe, expect, it } from 'vitest';
import type { ExercisePrescription } from '../../../models/training';
import { normalizeStrengthSettings, resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import { strengthModelKey } from '../program/strengthSettings/strengthModelKey';
import { activeRow, copyRow, restBeforeNewExercise, resumeDraft, type RowRef } from './forgeInput';
import type { PlanContext } from './forgeWorkout/planState';
import { tickAllRows, tickRow, type TickResult } from './forgeWorkout/tickRow';
import { toStrengthData } from './forgeWorkout/workoutLog';
import type { WorkoutExercise } from './forgeWorkout/workoutRow';
import { planExtra, planWithExtras } from './sessionExtras';
import { inPairOrder, pairsOf, partnerOf, supersetChoices, supersetTurn, supersetView, withPairs, type SupersetPair } from './superset';
import { startSuperset, stopSuperset } from './supersetPlan';
import { normalizeSupersets, supersetsFor, withoutSuperset, withSuperset } from './supersetStore';

// A made-up training; row before the press, so that a link has to move something.
const ctx: PlanContext = { logs: [], templates: [], bodyKg: 80, settings: resolveStrengthSettings(undefined), date: '2026-12-01', modelOn: true };
const slot = (id: string, exerciseName: string, sets: number): ExercisePrescription => ({ id, exerciseName, sets, reps: '8-10', priority: 'core' });
const SLOTS = [slot('press', 'Dumbbell Bench Press', 3), slot('curl', 'Dumbbell Curl', 3), slot('row', 'Seated Cable Row', 3)];
const plan = (pairs: readonly SupersetPair[] = [], slots = SLOTS) => planWithExtras(slots, [], ctx, pairs);
const bare = (w: WorkoutExercise[]) => w.map((e) => ({ ...e, rows: e.rows.filter((r) => r.kind === 'work') }));
const get = (w: WorkoutExercise[], s: string) => w.find((e) => e.slot === s)!;
const order = (w: WorkoutExercise[]) => w.map((e) => e.slot);

interface Walk {
  steps: string[];
  end: WorkoutExercise[];
}

// Ticks what is next until nothing is left, as somebody who only follows the app.
function walk(start: WorkoutExercise[], first?: RowRef): Walk {
  let w = start;
  let at = first ?? activeRow(w);
  const steps: string[] = [];
  for (let now = 1000; at && steps.length < 40; now += 1000) {
    const kind = get(w, at.slot).rows.find((r) => r.id === at!.rowId)!.kind;
    const res: TickResult = tickRow(w, at.slot, at.rowId, now);
    w = res.workout;
    steps.push(`${at.slot}${kind === 'warmup' ? ' w' : ''} ${res.straightOn ? 'door' : (res.restSec ?? '-')}`);
    at = activeRow(w, at);
  }
  return { steps, end: w };
}

describe('the turns of a superset', () => {
  it('takes turns, goes straight on after the first and rests after both', () => {
    const w = bare(plan([['press', 'row']]));
    const rest = Math.max(get(w, 'press').restSec, get(w, 'row').restSec);
    const { steps, end } = walk(w);
    expect(steps.slice(0, 5)).toEqual(['press door', `row ${rest}`, 'press door', `row ${rest}`, 'press door']);
    expect(steps[5]).toMatch(/^row \d+$/);
    expect(steps.slice(6).every((s) => s.startsWith('curl'))).toBe(true);
    expect(steps).toHaveLength(9);
    expect(end.every((e) => e.rows.every((r) => r.done))).toBe(true);
  });

  it('the exercise with more sets goes on alone, on either side', () => {
    const more = (a: number, b: number) => walk(bare(plan([['press', 'row']], [slot('press', 'Dumbbell Bench Press', a), slot('row', 'Seated Cable Row', b)]))).steps.map((s) => s.split(' ')[0]);
    expect(more(4, 2)).toEqual(['press', 'row', 'press', 'row', 'press', 'press']);
    expect(more(2, 4)).toEqual(['press', 'row', 'press', 'row', 'row', 'row']);
  });

  it('warms up both before the first work set, and always tells what is next', () => {
    const w = plan([['press', 'row']]);
    const { steps } = walk(w);
    const lastWarm = steps.map((s) => s.includes(' w ')).lastIndexOf(true);
    const firstWork = steps.findIndex((s) => !s.includes(' w '));
    if (lastWarm >= 0) expect(lastWarm).toBeLessThan(firstWork);
    expect(steps.filter((s) => s.startsWith('press') && !s.includes(' w '))).toHaveLength(3);
  });

  it('linked halfway: the one you did not do last goes first', () => {
    const w0 = bare(plan());
    const one = tickRow(w0, 'press', get(w0, 'press').rows[0].id, 500).workout;
    const linked = withPairs(one, [['press', 'row']]);
    expect(supersetTurn(linked, get(linked, 'press'))?.slot).toBe('row');
    const { steps, end } = walk(linked, { slot: 'row', rowId: get(linked, 'row').rows[0].id });
    expect(steps.map((s) => s.split(' ')[0]).slice(0, 5)).toEqual(['row', 'press', 'row', 'press', 'row']);
    // The set from before linking was no superset.
    expect(get(end, 'press').rows[0].superset).toBeUndefined();
    expect(get(end, 'press').rows[1].superset).toBe('row');
  });

  it('starting with the second is fine: the first follows without rest', () => {
    const w = bare(plan([['press', 'row']]));
    const res = tickRow(w, 'row', get(w, 'row').rows[0].id, 1000);
    expect(res.straightOn).toBe(true);
    expect(activeRow(res.workout, { slot: 'row', rowId: get(w, 'row').rows[0].id })?.slot).toBe('press');
  });

  it('a second set in a row of the same exercise is an ordinary set with its own rest', () => {
    const w = bare(plan([['press', 'row']]));
    const a = tickRow(w, 'press', get(w, 'press').rows[0].id, 1000).workout;
    const b = tickRow(a, 'press', get(a, 'press').rows[1].id, 2000);
    expect(b.straightOn).toBeUndefined();
    expect(b.restSec).toBe(get(w, 'press').restSec);
    expect(get(b.workout, 'press').rows[1].superset).toBeUndefined();
    expect(supersetTurn(b.workout, get(b.workout, 'press'))?.slot).toBe('row');
  });

  it('the same turn after a reload, because it follows from the ticked sets', () => {
    const w = bare(plan([['press', 'row']]));
    const after = tickRow(w, 'press', get(w, 'press').rows[0].id, 1000).workout;
    const stored = JSON.parse(JSON.stringify(after)) as WorkoutExercise[];
    const back = withPairs(resumeDraft(stored, false, false, bare(plan(pairsOf(stored)))), pairsOf(stored));
    expect(activeRow(back)).toEqual({ slot: 'row', rowId: get(w, 'row').rows[0].id });
  });

  it('unticking takes the mark off, and no rest starts', () => {
    const w = bare(plan([['press', 'row']]));
    const id = get(w, 'press').rows[0].id;
    const on = tickRow(w, 'press', id, 1000).workout;
    expect(get(on, 'press').rows[0].superset).toBe('row');
    const off = tickRow(on, 'press', id, 2000);
    expect(get(off.workout, 'press').rows[0].superset).toBeUndefined();
    expect(off.restSec).toBeUndefined();
    expect(off.straightOn).toBeUndefined();
  });

  it('the bell for a new exercise stays quiet while the superset still runs', () => {
    let w = bare(plan([['press', 'row']], [slot('press', 'Dumbbell Bench Press', 1), slot('row', 'Seated Cable Row', 2)]));
    w = tickRow(w, 'press', get(w, 'press').rows[0].id, 1000).workout;
    expect(restBeforeNewExercise(w, 'press')).toBe(false);
  });

  it('without a superset nothing changes', () => {
    const w = bare(plan());
    expect(walk(w).steps.map((s) => s.split(' ')[0])).toEqual(['press', 'press', 'press', 'curl', 'curl', 'curl', 'row', 'row', 'row']);
    expect(walk(w).end.flatMap((e) => e.rows).some((r) => 'superset' in r)).toBe(false);
  });
});

describe('making and undoing a superset', () => {
  it('moves the later exercise next to the first, and back to the plan', () => {
    const w = plan();
    const linked = startSuperset(w, ['row', 'press'], plan);
    expect(order(linked)).toEqual(['press', 'row', 'curl']);
    expect(partnerOf(linked, get(linked, 'press'))?.slot).toBe('row');
    const loose = stopSuperset(linked, 'press', SLOTS.map((s) => s.id), plan);
    expect(loose).toEqual(w);
  });

  it('keeps what you did or typed, and your own rest', () => {
    const w0 = plan();
    const row = get(w0, 'row');
    const typed = w0.map((e) => (e.slot === 'row' ? { ...e, restSec: 45, rows: e.rows.map((r) => ({ ...r, weightKg: 33, edited: true })) } : { ...e, restSec: 50 }));
    const linked = startSuperset(typed, ['press', 'row'], plan);
    expect(get(linked, 'row').rows.map((r) => r.weightKg)).toEqual(row.rows.map(() => 33));
    expect([get(linked, 'row').restSec, get(linked, 'press').restSec]).toEqual([45, 50]);
  });

  it('never puts one exercise in two supersets, and drops one that points nowhere', () => {
    const w = withPairs(plan(), [['press', 'row'], ['row', 'curl'], ['curl', 'gone']]);
    expect(pairsOf(w)).toEqual([['press', 'row']]);
    const without = w.filter((e) => e.slot !== 'row');
    expect(partnerOf(without, get(without, 'press'))).toBeUndefined();
    expect(supersetTurn(without, get(without, 'press'))).toBeUndefined();
    expect(inPairOrder(['a', 'b', 'c'], (x) => x, [['c', 'a']])).toEqual(['a', 'c', 'b']);
  });

  it('offers other muscles first, and not what is done or already linked', () => {
    const w = plan([], [...SLOTS, slot('incline', 'Incline Dumbbell Press', 3)]);
    const choices = supersetChoices(w, get(w, 'press'));
    expect(choices.at(-1)).toMatchObject({ ex: { slot: 'incline' }, sameMuscles: true });
    expect(choices[0].sameMuscles).toBe(false);
    const linked = withPairs(w, [['press', 'row']]);
    expect(supersetChoices(linked, get(linked, 'press'))).toEqual([]);
    expect(supersetChoices(linked, get(linked, 'curl')).map((c) => c.ex.slot)).toEqual(['incline']);
    const done = tickAllRows(w, 'curl', 1000).workout;
    expect(supersetChoices(done, get(done, 'press')).map((c) => c.ex.slot)).not.toContain('curl');
  });

  it('works with an exercise you added today', () => {
    const w = [...plan(), planExtra('face-pull', ctx, plan())!];
    const extra = w.at(-1)!.slot;
    const linked = startSuperset(w, ['press', extra], (pairs) => planWithExtras(SLOTS, ['face-pull'], ctx, pairs));
    expect(order(linked)).toEqual(['press', extra, 'curl', 'row']);
  });

  it('swapping, copying a done set, and all sets at once', () => {
    const w = bare(plan([['press', 'row']]));
    const all = tickAllRows(w, 'press', 1000).workout;
    expect(get(all, 'press').rows.map((r) => r.superset)).toEqual(['row', 'row', 'row']);
    const copied = copyRow(get(all, 'press'), get(all, 'press').rows[2].id);
    expect(copied.rows[3]).not.toHaveProperty('superset');
  });

  it('plans the warm-up again for the new order, for the one that moved and the one it passed', () => {
    const slots = [slot('curl', 'Dumbbell Curl', 3), slot('squat', 'Barbell Back Squat', 3), slot('dead', 'Conventional Deadlift', 3)];
    const own = (pairs: readonly SupersetPair[]) => plan(pairs, slots);
    const warm = (w: WorkoutExercise[], s: string) => get(w, s).rows.filter((r) => r.kind === 'warmup').length;
    const loose = own([]);
    const linked = startSuperset(loose, ['curl', 'dead'], own);
    expect(warm(linked, 'dead')).toBeGreaterThan(warm(loose, 'dead'));
    expect(linked).toEqual(own([['curl', 'dead']]));
    expect(stopSuperset(linked, 'dead', slots.map((s) => s.id), own)).toEqual(loose);
  });

  it('the card says who is next, for as long as both have sets', () => {
    const w = bare(plan([['press', 'row']]));
    expect(supersetView(w, get(w, 'press'))).toEqual({ name: get(w, 'row').name, restSec: Math.max(get(w, 'press').restSec, get(w, 'row').restSec), otherNext: false });
    const one = tickRow(w, 'press', get(w, 'press').rows[0].id, 1000).workout;
    expect(supersetView(one, get(one, 'press'))?.otherNext).toBe(true);
    expect(supersetView(one, get(one, 'row'))?.otherNext).toBe(false);
    const done = tickAllRows(w, 'row', 1000).workout;
    expect(supersetView(done, get(done, 'press'))).toBeUndefined();
    expect(supersetView(done, get(done, 'row'))).toBeUndefined();
  });
});

describe('the superset in the log', () => {
  it('names the other exercise on the sets done in turns, and only there', () => {
    const { end } = walk(bare(plan([['press', 'row']], [slot('press', 'Dumbbell Bench Press', 3), slot('row', 'Seated Cable Row', 2)])));
    const data = toStrengthData(end)!;
    const press = data.find((e) => e.exerciseId === get(end, 'press').exerciseId)!;
    expect(press.sets.map((s) => s.superset)).toEqual([get(end, 'row').exerciseId, get(end, 'row').exerciseId, undefined]);
  });

  it('linking without doing the other exercise leaves no mark', () => {
    const w = bare(plan([['press', 'row']]));
    const one = tickRow(w, 'press', get(w, 'press').rows[0].id, 1000).workout;
    expect(toStrengthData(one)!.flatMap((e) => e.sets).some((s) => 'superset' in s)).toBe(false);
  });
});

describe('the remembered supersets', () => {
  it('adds, replaces and forgets per training', () => {
    const a = withSuperset(undefined, 't1', ['press', 'row']);
    const b = withSuperset(a, 't1', ['row', 'curl']);
    expect(supersetsFor(b, 't1')).toEqual([['row', 'curl']]);
    expect(supersetsFor(b, 't2')).toEqual([]);
    expect(withoutSuperset(b, 't1', 'curl').supersets).toBeUndefined();
  });

  it('reads damaged data as none and keeps the good part', () => {
    expect(normalizeSupersets('x')).toBeUndefined();
    expect(normalizeSupersets({ t: [['a', 'a'], ['a'], 3, ['a', 'b'], ['b', 'c']], u: 'no' })).toEqual({ t: [['a', 'b']] });
  });

  it('the settings keep it, and it changes no number of the model', () => {
    expect(normalizeStrengthSettings({ supersets: { t: [['a', 'b']] } })?.supersets).toEqual({ t: [['a', 'b']] });
    expect(strengthModelKey({ supersets: { t: [['a', 'b']] } })).toBe(strengthModelKey({}));
  });
});
