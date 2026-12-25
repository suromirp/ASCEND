import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../../data/exercises';
import {
  mergeDraft,
  draftReplanned,
  resumeDraft,
  activeRow,
  applyReps,
  applyWeight,
  carryChange,
  copyRow,
  dockFieldKey,
  tapClosesDock,
  makeSnap,
  nextLearnedWeight,
  learnedWeightJump,
  plateClosest,
  plateShortText,
  exerciseComplete,
  restBeforeNewExercise,
  exerciseSummary,
  nextField,
  plateChange,
  plateGroups,
  plateHeight,
  plateSentence,
  plateSideText,
  plateTone,
  pressKey,
  removeRow,
  stepNumber,
  takeTarget,
  textToNumber,
  weightStepFor,
} from './forgeInput';
import { plateLoad } from './forgeWorkout/plateLoad';
import type { WorkoutExercise, WorkoutRow } from './forgeWorkout/workoutRow';
import { DEFAULT_PROFILE, type GymProfile } from '../program/strengthSettings/gymProfile';

const row = (id: string, over: Partial<WorkoutRow> = {}): WorkoutRow => ({
  id,
  kind: 'work',
  target: { weightKg: 47.5, repsLow: 11, repsHigh: 13, rir: 2 },
  weightKg: 47.5,
  reps: 12,
  rir: 2,
  done: false,
  ...over,
});

const ex = (slot: string, rows: WorkoutRow[], over: Partial<WorkoutExercise> = {}): WorkoutExercise => ({ slot, exerciseId: slot, name: slot, known: false, rows, restSec: 120, timed: false, ...over });

describe('weightStepFor', () => {
  const p = DEFAULT_PROFILE;
  it('a barbell goes by a pair of the smallest plates', () => {
    expect(weightStepFor(exerciseById('barbell-row'), p, 50)).toBe(2.5);
  });
  it('a dumbbell follows your rack: fine at the bottom, coarser above', () => {
    const db = exerciseById('goblet-squat');
    expect(weightStepFor(db, p, 6)).toBe(p.dumbbells.stepKg);
    expect(weightStepFor(db, p, 20)).toBe(p.dumbbells.thenStepKg);
  });
  it('an own step for the exercise wins', () => {
    expect(weightStepFor(exerciseById('barbell-row'), { ...p, exerciseStepKg: { 'barbell-row': 1 } }, 50)).toBe(1);
  });
  it('an unknown exercise uses the step of the machine', () => {
    expect(weightStepFor(undefined, p, 30)).toBe(p.stackStepKg);
  });
});

describe('stepNumber', () => {
  it('counts up and down and stays within the limits', () => {
    expect(stepNumber(47.5, 1, 2.5, 0, 500)).toBe(50);
    expect(stepNumber(1.25, -1, 2.5, 0, 500)).toBe(0);
    expect(stepNumber(499, 1, 2.5, 0, 500)).toBe(500);
    expect(stepNumber(undefined, 1, 1, 0, 100)).toBe(1);
  });
  it('calculates without rounding errors', () => {
    expect(stepNumber(0.1, 1, 0.2, 0, 10)).toBe(0.3);
  });
});

describe('pressKey', () => {
  const kg = { decimals: 2, fresh: false };
  it('the first digit after a tap replaces the number', () => {
    expect(pressKey('47,5', '3', { decimals: 2, fresh: true })).toBe('3');
    expect(pressKey('47,5', 'back', { decimals: 2, fresh: true })).toBe('');
  });
  it('builds a number with a comma', () => {
    let t = '';
    for (const k of ['4', '7', ',', '5'] as const) t = pressKey(t, k, kg);
    expect(t).toBe('47,5');
    expect(textToNumber(t, 2)).toBe(47.5);
  });
  it('a comma at the start becomes 0,', () => {
    expect(pressKey('', ',', kg)).toBe('0,');
  });
  it('only one comma, at most two decimals and three digits before the comma', () => {
    expect(pressKey('4,5', ',', kg)).toBe('4,5');
    expect(pressKey('4,25', '1', kg)).toBe('4,25');
    expect(pressKey('123', '4', kg)).toBe('123');
  });
  it('reps have no comma', () => {
    expect(pressKey('1', ',', { decimals: 0, fresh: false })).toBe('1');
  });
  it('a zero in front disappears', () => {
    expect(pressKey('0', '5', kg)).toBe('5');
  });
  it('erasing removes the last character', () => {
    expect(pressKey('47,5', 'back', kg)).toBe('47,');
    expect(pressKey('', 'back', kg)).toBe('');
  });
});

describe('nextField', () => {
  const w = [ex('a', [row('a1'), row('a2', { done: true }), row('a3')]), ex('b', [row('b1')]), ex('c', [row('c1', { done: true })])];
  it('from kg to reps of the same set', () => {
    expect(nextField(w, { slot: 'a', rowId: 'a1', field: 'weightKg' })).toEqual({ slot: 'a', rowId: 'a1', field: 'reps' });
  });
  it('from reps to the next open set, skipping a ticked one', () => {
    expect(nextField(w, { slot: 'a', rowId: 'a1', field: 'reps' })).toEqual({ slot: 'a', rowId: 'a3', field: 'weightKg' });
  });
  it('after the last set of an exercise to the next exercise', () => {
    expect(nextField(w, { slot: 'a', rowId: 'a3', field: 'reps' })).toEqual({ slot: 'b', rowId: 'b1', field: 'weightKg' });
  });
  it('at the end of the training there is no next field', () => {
    expect(nextField(w, { slot: 'b', rowId: 'b1', field: 'reps' })).toBeUndefined();
  });
  it('a timed exercise has no fields', () => {
    const t = [ex('a', [row('a1')]), ex('plank', [row('p1')], { timed: true }), ex('z', [row('z1')])];
    expect(nextField(t, { slot: 'a', rowId: 'a1', field: 'reps' })).toEqual({ slot: 'z', rowId: 'z1', field: 'weightKg' });
  });
});

describe('restBeforeNewExercise: does a new exercise come after the rest', () => {
  it('after the last set of an exercise with something still open: yes', () => {
    expect(restBeforeNewExercise([ex('a', [row('a1', { done: true })]), ex('b', [row('b1')])], 'a')).toBe(true);
  });
  it('in the middle of an exercise: no, the next set', () => {
    expect(restBeforeNewExercise([ex('a', [row('a1', { done: true }), row('a2')]), ex('b', [row('b1')])], 'a')).toBe(false);
  });
  it('everything done, or an unknown place: no', () => {
    expect(restBeforeNewExercise([ex('a', [row('a1', { done: true })])], 'a')).toBe(false);
    expect(restBeforeNewExercise([ex('a', [row('a1')])], 'x')).toBe(false);
  });
});

describe('activeRow and exerciseComplete', () => {
  const w = [ex('a', [row('a1', { done: true }), row('a2')]), ex('b', [row('b1'), row('b2')])];
  it('is the first open set', () => {
    expect(activeRow(w)).toEqual({ slot: 'a', rowId: 'a2' });
  });
  it('after a set comes the next open set, also in the next exercise', () => {
    expect(activeRow(w, { slot: 'a', rowId: 'a2' })).toEqual({ slot: 'b', rowId: 'b1' });
  });
  it('wraps around to an earlier open set if there is nothing left further on', () => {
    expect(activeRow([ex('a', [row('a1'), row('a2', { done: true })])], { slot: 'a', rowId: 'a2' })).toEqual({ slot: 'a', rowId: 'a1' });
  });
  it('without an open set there is no active set', () => {
    expect(activeRow([ex('a', [row('a1', { done: true })])])).toBeUndefined();
  });
  it('an exercise is done when every set is ticked', () => {
    expect(exerciseComplete(w[0])).toBe(false);
    expect(exerciseComplete(ex('a', [row('a1', { done: true })]))).toBe(true);
    expect(exerciseComplete(ex('a', []))).toBe(false);
  });
  it('a warm-up set you did not tick does not keep the exercise open', () => {
    expect(exerciseComplete(ex('a', [row('w1', { kind: 'warmup' }), row('a1', { done: true })]))).toBe(true);
    expect(exerciseComplete(ex('a', [row('w1', { kind: 'warmup', done: true }), row('a1')]))).toBe(false);
  });
});

describe('applyWeight: passing on to next sets', () => {
  const base = ex('a', [row('a1'), row('a2', { weightKg: 45, target: { weightKg: 45, repsLow: 11, repsHigh: 13 } }), row('a3', { weightKg: 42.5 })]);
  it('takes the same difference along to sets you did not touch', () => {
    const r = applyWeight(base, 'a1', 50, true);
    expect(r.rows.map((x) => x.weightKg)).toEqual([50, 47.5, 45]);
  });
  it('leaves a set with rest that you adjusted or ticked yourself', () => {
    const touched = { ...base, rows: [base.rows[0], { ...base.rows[1], edited: true }, { ...base.rows[2], done: true }] };
    expect(applyWeight(touched, 'a1', 50, true).rows.map((x) => x.weightKg)).toEqual([50, 45, 42.5]);
  });
  it('without passing on only that one set changes', () => {
    expect(applyWeight(base, 'a1', 50, false).rows.map((x) => x.weightKg)).toEqual([50, 45, 42.5]);
  });
  it('a set you adjust counts as touched from now on', () => {
    expect(applyWeight(base, 'a1', 50, true).rows[0].edited).toBe(true);
  });
  it('does not pass a warm-up set on to the working sets', () => {
    const w = ex('a', [row('w1', { kind: 'warmup', weightKg: 20 }), row('a1')]);
    expect(applyWeight(w, 'w1', 30, true).rows[1].weightKg).toBe(47.5);
  });
  it('always calculates from the start, so 4 and then 45 gives the same as 45', () => {
    const viaFour = applyWeight(base, 'a1', 45, true);
    expect(viaFour).toEqual(applyWeight(base, 'a1', 45, true));
    const low = applyWeight(base, 'a1', 4, true);
    expect(low.rows[2].weightKg).toBe(0);
    expect(applyWeight(base, 'a1', 45, true).rows[2].weightKg).toBe(40);
  });
  it('an empty field does not change the next sets', () => {
    expect(applyWeight(base, 'a1', undefined, true).rows.map((x) => x.weightKg)).toEqual([undefined, 45, 42.5]);
  });
  it('never rewrites the ticked history: the old values stay in the base', () => {
    applyWeight(base, 'a1', 60, true);
    expect(base.rows[1].weightKg).toBe(45);
  });
});

describe('assistance of a machine stays assistance', () => {
  const help = (id: string, kg: number) => row(id, { weightKg: kg, target: { weightKg: kg, repsLow: 6, repsHigh: 8, rir: 1 } });
  const base = ex('p', [help('p1', -25), help('p2', -25), help('p3', -25)]);
  it('more assistance on set 1 goes along to the next sets, never to 0', () => {
    expect(applyWeight(base, 'p1', -30, true, undefined, -500).rows.map((x) => x.weightKg)).toEqual([-30, -30, -30]);
    expect(applyWeight(base, 'p1', -20, true, undefined, -500).rows.map((x) => x.weightKg)).toEqual([-20, -20, -20]);
  });
  it('an ordinary exercise never drops below 0', () => {
    const plain = ex('q', [row('q1', { weightKg: 5 }), row('q2', { weightKg: 2.5 })]);
    expect(applyWeight(plain, 'q1', 0, true).rows.map((x) => x.weightKg)).toEqual([0, 0]);
  });
});

describe('passed-on weight rounds to what your gym can make', () => {
  const bar = exerciseById('barbell-row')!;
  const p = DEFAULT_PROFILE;
  const base = ex('a', [row('a1', { weightKg: 47.5 }), row('a2', { weightKg: 45 }), row('a3', { weightKg: 42.5 }), row('a4', { weightKg: 40 })], { exerciseId: 'barbell-row', known: true });
  it('a barbell: 45,5 does not give a set with plates that are missing', () => {
    const r = applyWeight(base, 'a1', 45.5, true, makeSnap(bar, p, undefined, 45.5));
    for (const x of r.rows.slice(1)) {
      expect(plateLoad(x.weightKg!, bar, p)!.shortKg).toBe(0);
    }
    expect(r.rows.slice(1).map((x) => x.weightKg)).toEqual([42.5, 40, 37.5]);
  });
  it('what you type in yourself stays as you typed it', () => {
    const r = applyWeight(base, 'a1', 45.5, true, makeSnap(bar, p, undefined, 45.5));
    expect(r.rows[0].weightKg).toBe(45.5);
  });
  it('a machine with steps of 5 rounds to 5', () => {
    const cable = exerciseById('seated-cable-row')!;
    const snap = makeSnap(cable, p, undefined, 41);
    expect(snap(37.4)).toBe(35);
    expect(snap(38)).toBe(40);
  });
  it('a dumbbell rounds to your rack', () => {
    const goblet = exerciseById('goblet-squat')!;
    const snap = makeSnap(goblet, p, undefined, 17);
    expect(snap(17)).toBe(17.5);
  });
  it('without a rounder the difference stays bare (the caller chooses)', () => {
    expect(applyWeight(base, 'a1', 45.5, true).rows[1].weightKg).toBe(43);
  });
  it('the warning names the nearest weight', () => {
    const load = plateLoad(45.5, bar, p)!;
    expect(load.shortKg).toBeGreaterThan(0);
    expect(plateClosest(load)).toBe(45);
    expect(plateShortText(load)).toBe('kan niet precies, dichtstbij 45');
  });
});

describe('takeTarget and applyReps', () => {
  it('a tap on the prescription takes over kg and reps, the RIR stays a hint', () => {
    const w = ex('a', [row('a1', { weightKg: 40, reps: 5, rir: undefined })]);
    const r = takeTarget(w, 'a1').rows[0];
    expect(r).toMatchObject({ weightKg: 47.5, reps: 12, edited: true });
    expect(r.rir).toBeUndefined();
    const mine = ex('a', [row('a1', { weightKg: 40, reps: 5, rir: 0 })]);
    expect(takeTarget(mine, 'a1').rows[0].rir).toBe(0);
  });
  it('a ticked set stays as it was', () => {
    const w = ex('a', [row('a1', { weightKg: 40, done: true })]);
    expect(takeTarget(w, 'a1').rows[0].weightKg).toBe(40);
  });
  it('with a set to failure the lower number is the prescription', () => {
    const w = ex('a', [row('a1', { reps: 3, target: { repsLow: 9, repsHigh: 9, failure: true } })]);
    expect(takeTarget(w, 'a1').rows[0].reps).toBe(9);
  });
  it('adjusting reps marks the set as touched', () => {
    expect(applyReps(ex('a', [row('a1')]), 'a1', 10).rows[0]).toMatchObject({ reps: 10, edited: true });
  });
});

describe('copyRow and removeRow', () => {
  const w = ex('a', [row('a1', { done: true }), row('a2'), row('a3')]);
  it('a copy comes under the set, not ticked', () => {
    const r = copyRow(w, 'a1');
    expect(r.rows).toHaveLength(4);
    expect(r.rows[1]).toMatchObject({ done: false, weightKg: 47.5 });
    expect(r.rows[1].id).not.toBe('a1');
  });
  it('an open set is removed', () => {
    expect(removeRow(w, 'a2').rows.map((x) => x.id)).toEqual(['a1', 'a3']);
  });
  it('a ticked set and the last set stay', () => {
    expect(removeRow(w, 'a1')).toBe(w);
    const one = ex('a', [row('a1')]);
    expect(removeRow(one, 'a1')).toBe(one);
  });
});

describe('exerciseSummary', () => {
  it('names the number of sets and the heaviest', () => {
    const w = ex('a', [row('a1', { done: true, weightKg: 47.5, reps: 12 }), row('a2', { done: true, weightKg: 45, reps: 13 }), row('w', { kind: 'warmup', done: true, weightKg: 20 })]);
    expect(exerciseSummary(w)).toBe('2 sets, zwaarste 47,5 kg × 12');
  });
  it('without weight the reps count', () => {
    expect(exerciseSummary(ex('a', [row('a1', { done: true, weightKg: undefined, reps: 15 })]))).toBe('1 set, 15 herhalingen');
    expect(exerciseSummary(ex('a', [row('a1', { done: true, weightKg: undefined, reps: 1 })]))).toBe('1 set, 1 herhaling');
  });
  it('a timed exercise names only the sets', () => {
    expect(exerciseSummary(ex('a', [row('a1', { done: true })], { timed: true }))).toBe('1 set');
  });
});

describe('telling plates', () => {
  it('groups per weight, heaviest first', () => {
    expect(plateGroups([2.5, 15, 15])).toEqual([{ kg: 15, count: 2 }, { kg: 2.5, count: 1 }]);
  });
  it('a calm colour per weight from the tokens, an unknown one falls back', () => {
    expect(plateTone(5)).toBe('var(--color-plate-3)');
    expect(plateTone(7)).toBe('var(--color-plate-other)');
    expect(new Set([1.25, 2.5, 5, 10, 15, 20, 25].map(plateTone)).size).toBe(7);
  });
  it('a heavier plate is drawn taller, up to a limit', () => {
    expect(plateHeight(1.25)).toBeLessThan(plateHeight(5));
    expect(plateHeight(5)).toBeLessThan(plateHeight(20));
    expect(plateHeight(25)).toBe(1);
  });
  it('the line per side and the sum', () => {
    expect(plateSideText({ perSide: [15, 2.5] })).toBe('15 + 2,5');
    expect(plateSideText({ perSide: [] })).toBe('alleen de stang');
    expect(plateSentence({ barKg: 20, perSide: [5, 2.5] })).toBe('7,5 kg per kant + stang 20 kg = 35 kg');
    expect(plateSentence({ barKg: 0, perSide: [10] })).toBe('10 kg per kant = 20 kg');
  });
  it('what has to go on or off', () => {
    expect(plateChange({ add: [2.5], remove: [] })).toBe('Erbij 1 × 2,5.');
    expect(plateChange({ add: [2.5, 2.5], remove: [1.25] })).toBe('Erbij 2 × 2,5, eraf 1 × 1,25.');
    expect(plateChange({ add: [], remove: [] })).toBeUndefined();
  });
});

describe('a training from before a name change', () => {
  const old = [ex('ex14', [row('o1')], { name: 'Chest press / bench' }), ex('ex16', [row('o2', { done: true })], { name: 'Row' }), ex('ex17', [row('o3')], { name: 'Pulldown', swappedFrom: 'Pull-up' })];
  const fresh = [ex('ex14', [row('n1')], { name: 'Machine Chest Press' }), ex('ex16', [row('n2')], { name: 'Chest-Supported Dumbbell Row' }), ex('ex17', [row('n3')], { name: 'Assisted Pull-Up' })];
  it('an untouched exercise gets the plan of now, what you did or swapped stays', () => {
    expect(mergeDraft(old, fresh).map((e) => e.name)).toEqual(['Machine Chest Press', 'Row', 'Pulldown']);
  });
  it('a set you added also counts as touched', () => {
    const added = [ex('ex14', [row('o1'), row('o1b')], { name: 'Chest press / bench' })];
    expect(mergeDraft(added, [fresh[0]])[0].name).toBe('Chest press / bench');
  });
  it('a ticked exercise that is no longer in the training stays at the end', () => {
    expect(mergeDraft([...old, ex('ex99', [row('x', { done: true })], { name: 'Oud' })], fresh).map((e) => e.name)).toContain('Oud');
  });
});

describe('a draft and the choice Lichter', () => {
  const draft = (done: boolean) => [ex('a', [row('d1', { weightKg: 80, reps: 8, done })], { name: 'Squat' })];
  const lighter = [ex('a', [row('n1', { weightKg: 70 })], { name: 'Squat' })];
  const normal = [ex('a', [row('n2', { weightKg: 80 })], { name: 'Squat' })];
  it('Lichter chosen after the draft: planned again as long as nothing is ticked', () => {
    expect(resumeDraft(draft(false), false, true, lighter)).toBe(lighter);
    expect(resumeDraft(draft(false), undefined, true, lighter)).toBe(lighter);
  });
  it('Terugzetten after the draft: planned again without Lichter', () => {
    expect(resumeDraft(draft(false), true, false, normal)).toBe(normal);
  });
  it('a ticked set always stays', () => {
    expect(resumeDraft(draft(true), false, true, lighter)[0].rows[0].id).toBe('d1');
    expect(resumeDraft(draft(true), true, false, normal)[0].rows[0].done).toBe(true);
  });
  it('equal choice: what you touched stays as it is', () => {
    const typed = [ex('a', [row('d1', { weightKg: 80, reps: 8, edited: true })], { name: 'Squat' })];
    expect(resumeDraft(typed, true, true, lighter)[0].rows[0].id).toBe('d1');
    expect(resumeDraft(typed, undefined, false, normal)[0].rows[0].id).toBe('d1');
  });
  it('equal choice, nothing touched: the plan of now (a new rule also applies to an opened draft)', () => {
    expect(resumeDraft(draft(false), undefined, false, normal)[0].rows[0].id).toBe('n2');
  });
});

describe('carryChange: carrying changes over to equal sets', () => {
  const three = () => ex('a', [row('a1', { weightKg: 40, reps: 10 }), row('a2', { weightKg: 40, reps: 10 }), row('a3', { weightKg: 40, reps: 10 })]);

  it('a new weight goes to the open sets with the same weight and the same reps', () => {
    const before = three();
    const after = carryChange(before, applyWeight(before, 'a1', 45, false), 'a1', 'weightKg');
    expect(after.rows.map((r) => r.weightKg)).toEqual([45, 45, 45]);
    expect(after.rows.map((r) => r.reps)).toEqual([10, 10, 10]);
    expect(after.rows.map((r) => !!r.edited)).toEqual([true, false, false]);
  });

  it('typing via an empty field: always from the state on opening, then the equal sets go along', () => {
    const base = three();
    let out = base;
    for (const v of [1, undefined, 8]) out = carryChange(base, applyReps(base, 'a1', v), 'a1', 'reps');
    expect(out.rows.map((r) => r.reps)).toEqual([8, 8, 8]);
  });

  it('weight and reps separately: changing only the weight leaves the reps', () => {
    const before = three();
    const after = carryChange(before, applyWeight(before, 'a1', 45, false), 'a1', 'weightKg');
    expect(after.rows[1].reps).toBe(10);
    const reps = carryChange(before, applyReps(before, 'a1', 8), 'a1', 'reps');
    expect(reps.rows.map((r) => r.reps)).toEqual([8, 8, 8]);
    expect(reps.rows.map((r) => r.weightKg)).toEqual([40, 40, 40]);
  });

  it('a set with other weight or other reps, a done one, a self-adjusted one and a warm-up set stay', () => {
    const before = ex('a', [
      row('w', { kind: 'warmup', weightKg: 40, reps: 10 }),
      row('a1', { weightKg: 40, reps: 10 }),
      row('a2', { weightKg: 40, reps: 10, done: true }),
      row('a3', { weightKg: 40, reps: 10, edited: true }),
      row('a4', { weightKg: 42.5, reps: 10 }),
      row('a5', { weightKg: 40, reps: 8 }),
      row('a6', { weightKg: 40, reps: 10 }),
    ]);
    const after = carryChange(before, applyWeight(before, 'a1', 45, false), 'a1', 'weightKg');
    expect(after.rows.map((r) => r.weightKg)).toEqual([40, 45, 40, 40, 42.5, 40, 45]);
  });

  it('sets before the changed set do not follow, the RIR neither', () => {
    const before = ex('a', [row('a1', { weightKg: 40, reps: 10, rir: 3 }), row('a2', { weightKg: 40, reps: 10, rir: 1 }), row('a3', { weightKg: 40, reps: 10 })]);
    const after = carryChange(before, applyReps(before, 'a2', 9), 'a2', 'reps');
    expect(after.rows.map((r) => r.reps)).toEqual([10, 9, 9]);
    expect(after.rows.map((r) => r.rir)).toEqual([3, 1, 2]);
  });

  it('a changed warm-up set carries nothing over, and an empty field neither', () => {
    const before = ex('a', [row('w', { kind: 'warmup', weightKg: 40, reps: 10 }), row('a1', { weightKg: 40, reps: 10 })]);
    expect(carryChange(before, applyReps(before, 'w', 5), 'w', 'reps').rows[1].reps).toBe(10);
    expect(carryChange(before, applyReps(before, 'a1', undefined), 'a1', 'reps')).toEqual(applyReps(before, 'a1', undefined));
  });

  it('a second change of the next set goes on in the same way (no chain reaction back)', () => {
    const first = carryChange(three(), applyReps(three(), 'a1', 8), 'a1', 'reps');
    const second = carryChange(first, applyReps(first, 'a2', 6), 'a2', 'reps');
    expect(second.rows.map((r) => r.reps)).toEqual([8, 6, 6]);
  });

  it('together with Lichter: a set that Lichter made lighter does not follow a change of the old weight', () => {
    const lighter = three();
    lighter.rows[2] = { ...lighter.rows[2], weightKg: 37.5 };
    const after = carryChange(lighter, applyWeight(lighter, 'a1', 45, false), 'a1', 'weightKg');
    expect(after.rows.map((r) => r.weightKg)).toEqual([45, 45, 37.5]);
  });

  it('takeTarget puts the prescribed values only in that set and nothing follows', () => {
    const before = three();
    const taken = takeTarget(before, 'a1');
    expect(taken.rows[1]).toEqual(before.rows[1]);
    // A set changed by passing on is not marked as edited and can still take the prescription.
    const carried = carryChange(before, applyWeight(before, 'a1', 45, false), 'a1', 'weightKg');
    expect(takeTarget(carried, 'a2').rows[1]).toMatchObject({ weightKg: 47.5, edited: true });
  });
});

describe('dockFieldKey: a new tap starts again', () => {
  const at = { slot: 'a', rowId: 'a1', field: 'weightKg' as const };
  it('the same tap gives the same key, a new tap on the same field another', () => {
    expect(dockFieldKey(at, 1)).toBe(dockFieldKey(at, 1));
    expect(dockFieldKey(at, 2)).not.toBe(dockFieldKey(at, 1));
  });
  it('another field gives another key', () => {
    expect(dockFieldKey({ ...at, field: 'reps' }, 1)).not.toBe(dockFieldKey(at, 1));
    expect(dockFieldKey({ ...at, rowId: 'a2' }, 1)).not.toBe(dockFieldKey(at, 1));
  });
});

describe('mergeDraft with a chosen RIR', () => {
  it('keeps a RIR you chose on a set that is not yet ticked', () => {
    const draft = [ex('bench', [row('bench:s0', { rir: 3, rirAssumed: false })])];
    const fresh = [ex('bench', [row('bench:s0')])];
    expect(mergeDraft(draft, fresh)[0].rows[0].rir).toBe(3);
  });
});

describe('tapClosesDock: the number pad closes only on a tap outside the fields', () => {
  const inside = { closest: (sel: string) => (sel === '[data-dock-keep]' ? {} : null) };
  const outside = { closest: () => null };
  it('stays open on a tap on a field or on the pad itself', () => {
    expect(tapClosesDock(inside)).toBe(false);
  });
  it('closes on a tap somewhere else', () => {
    expect(tapClosesDock(outside)).toBe(true);
  });
  it('does not close without a target', () => {
    expect(tapClosesDock(null)).toBe(false);
  });
});

describe('nextLearnedWeight: Minder and Meer jump from setting to setting', () => {
  const block = [7, 14, 23, 32];
  it('a block of 7, 14, 23, 32 jumps from setting to setting', () => {
    expect(nextLearnedWeight(block, 14, 1, 2.5)).toBe(23);
    expect(nextLearnedWeight(block, 23, 1, 2.5)).toBe(32);
    expect(nextLearnedWeight(block, 23, -1, 2.5)).toBe(14);
    expect(nextLearnedWeight(block, 14, -1, 2.5)).toBe(7);
  });
  it('from a weight between two settings Meer goes to the next and Minder to the previous', () => {
    expect(nextLearnedWeight(block, 20, 1, 2.5)).toBe(23);
    expect(nextLearnedWeight(block, 20, -1, 2.5)).toBe(14);
  });
  it('above the highest setting Meer adds the last difference', () => {
    expect(nextLearnedWeight(block, 32, 1, 2.5)).toBe(41);
    expect(nextLearnedWeight(block, 41, 1, 2.5)).toBe(50);
  });
  it('below the lowest setting Minder takes off with the first difference, never below 0,25', () => {
    expect(nextLearnedWeight(block, 7, -1, 2.5)).toBe(7);
    expect(nextLearnedWeight([10, 14], 10, -1, 2.5)).toBe(6);
    expect(nextLearnedWeight([10, 14], 6, -1, 2.5)).toBe(6);
    expect(nextLearnedWeight([1, 1.5], 1, -1, 2.5)).toBe(1);
  });
  it('one setting counts with the profile step', () => {
    expect(nextLearnedWeight([20], 20, 1, 5)).toBe(25);
    expect(nextLearnedWeight([20], 20, -1, 5)).toBe(15);
  });
  it('without settings it works with the profile step, and a weight of 0 or assistance stays out of reach', () => {
    expect(nextLearnedWeight([], 20, 1, 2.5)).toBe(22.5);
    expect(nextLearnedWeight([], 1, -1, 2.5)).toBe(0);
    expect(nextLearnedWeight(block, 0, -1, 2.5)).toBe(0);
    expect(nextLearnedWeight(block, 0, 1, 2.5)).toBe(7);
    expect(nextLearnedWeight(block, -10, 1, 2.5)).toBe(-10);
  });
  it('a difference never becomes smaller than half of the profile step', () => {
    expect(nextLearnedWeight([20, 20.5], 20.5, 1, 5)).toBe(23);
  });
});

describe('learnedWeightJump and makeSnap follow the settings of the machine', () => {
  const machine = exerciseById('leg-extension')!;
  const gym = (p: Partial<GymProfile> = {}): GymProfile => ({ ...DEFAULT_PROFILE, id: 'g', name: 'Proefzaal', stackStepKg: 2.5, ...p });
  const met = gym({ exerciseStandsKg: { [machine.id]: { kg: [7, 14, 23, 32] } } });
  it('learnedWeightJump gives the setting the key goes to, and nothing without settings', () => {
    expect(learnedWeightJump(machine, met, 20, 1)).toBe(23);
    expect(learnedWeightJump(machine, met, 20, -1)).toBe(14);
    expect(learnedWeightJump(machine, gym(), 20, 1)).toBeUndefined();
    expect(learnedWeightJump(machine, gym({ exerciseStandsKg: { [machine.id]: { kg: [] } } }), 20, 1)).toBeUndefined();
    expect(learnedWeightJump(exerciseById('back-squat'), met, 20, 1)).toBeUndefined();
  });
  it('with Standen onthouden off an old list or range works as now, and existing settings keep working', () => {
    const old = gym({ exerciseWeightsKg: { [machine.id]: [10, 20] } });
    expect(learnedWeightJump(machine, old, 10, 1)).toBe(20);
    expect(learnedWeightJump(machine, old, 10, 1, false)).toBeUndefined();
    expect(learnedWeightJump(machine, met, 20, 1, false)).toBe(23);
  });
  it('makeSnap rounds to a setting, and to the step without settings', () => {
    expect(makeSnap(machine, met, undefined, 20)(20)).toBe(23);
    expect(makeSnap(machine, met, undefined, 12)(12)).toBe(14);
    expect(makeSnap(machine, gym(), undefined, 21)(21)).toBe(20);
  });
});

describe('draftReplanned', () => {
  const mk = (done: boolean) => [{ rows: [{ done }] }] as unknown as Parameters<typeof draftReplanned>[0];
  it('without a draft it is always new', () => {
    expect(draftReplanned(undefined, false, false)).toBe(true);
  });
  it('plans again only if the state changed and nothing is ticked', () => {
    expect(draftReplanned(mk(false), false, true)).toBe(true);
    expect(draftReplanned(mk(false), undefined, false)).toBe(false);
    expect(draftReplanned(mk(true), false, true)).toBe(false);
  });
});
