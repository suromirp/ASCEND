import { describe, expect, it } from 'vitest';
import { adjustText, applyLighter, lighterPick, OPEN_ROOM, fitStillOpen, noFitText, refitAfterFill, stillHeavyTip, stillOpen, suggestLighter, suggestOwnWeights, suggestTooBigStep, tooBigStepTip, tooHeavy, type AdjustContext } from './forgeAdjust';
import type { WorkoutExercise, WorkoutRow } from './forgeWorkout/workoutRow';
import { DEFAULT_PROFILE } from '../program/strengthSettings/gymProfile';
import { expectedReps } from '../program/strengthModel/setEstimate';

// Made-up numbers.
const ctx = (over: Partial<AdjustContext> = {}): AdjustContext => ({ profile: DEFAULT_PROFILE, workSets: 'descending', bodyKg: 80, ...over });

function row(i: number, over: Partial<WorkoutRow> = {}, target: Partial<WorkoutRow['target']> = {}): WorkoutRow {
  return { id: `r${i}`, kind: 'work', target: { repsLow: 9, repsHigh: 11, rir: 2, ...target }, done: false, ...over };
}
const exercise = (exerciseId: string, rows: WorkoutRow[]): WorkoutExercise => ({ slot: 's', exerciseId, name: 'Oefening', known: true, rows, restSec: 90, timed: false });

describe('tooHeavy', () => {
  it('reps plus RIR below the bottom plus the asked RIR', () => {
    expect(tooHeavy(row(0, { done: true, weightKg: 60, reps: 8, rir: 2 }))).toBe(true);
    expect(tooHeavy(row(0, { done: true, weightKg: 60, reps: 9, rir: 2 }))).toBe(false);
    // With more in reserve than asked it is not too heavy.
    expect(tooHeavy(row(0, { done: true, weightKg: 60, reps: 8, rir: 3 }))).toBe(false);
    // An assumed RIR is the target, so the reps alone decide.
    expect(tooHeavy(row(0, { done: true, weightKg: 60, reps: 8, rir: 2, rirAssumed: true }))).toBe(true);
    expect(tooHeavy(row(0, { done: true, weightKg: 60, reps: 9, rir: 2, rirAssumed: true }))).toBe(false);
    expect(tooHeavy(row(0, { done: true, weightKg: 60, reps: 8 }))).toBe(false);
    expect(tooHeavy(row(0, { done: false, weightKg: 60, reps: 8, rir: 0 }))).toBe(false);
  });
});

describe('suggestLighter with a barbell', () => {
  const sets = (): WorkoutRow[] => [
    row(0, { done: true, weightKg: 70, reps: 7, rir: 1 }, { weightKg: 70 }),
    row(1, { weightKg: 70, reps: 9 }, { weightKg: 70 }),
    row(2, { weightKg: 70, reps: 9 }, { weightKg: 70 }),
  ];

  it('proposes a lighter weight per next set, less as fatigue builds up', () => {
    const adj = suggestLighter(exercise('bench-press', sets()), 'r0', ctx())!;
    expect(adj).toBeDefined();
    expect(adj.items.map((i) => i.rowId)).toEqual(['r1', 'r2']);
    expect(adj.items[0].weightKg).toBeLessThan(70);
    expect(adj.items[1].weightKg).toBeLessThanOrEqual(adj.items[0].weightKg);
    // Every proposed weight can be built with the plates of the profile (20 kg bar plus pairs of plates).
    for (const i of adj.items) expect(((i.weightKg - 20) / 2) % 1.25).toBeCloseTo(0, 5);
  });

  it('calculates with the drop of the exercise: a bigger drop gives lighter later sets', () => {
    const base = suggestLighter(exercise('bench-press', sets()), 'r0', ctx())!;
    const tired = suggestLighter({ ...exercise('bench-press', sets()), fatiguePerSet: 0.1 }, 'r0', ctx())!;
    expect(tired.items.at(-1)!.weightKg).toBeLessThan(base.items.at(-1)!.weightKg);
    expect(suggestLighter(exercise('bench-press', sets()), 'r0', ctx({ fatiguePerSet: 0.1 }))!.items.at(-1)!.weightKg).toBe(tired.items.at(-1)!.weightKg);
  });

  it('with equal working sets no extra fatigue', () => {
    const adj = suggestLighter(exercise('bench-press', sets()), 'r0', ctx({ workSets: 'equal' }))!;
    expect(adj.items[0].weightKg).toBe(adj.items[1].weightKg);
  });

  it('nothing for a set that is already done or that you adjusted yourself', () => {
    const rows = sets();
    rows[1] = { ...rows[1], edited: true };
    const adj = suggestLighter(exercise('bench-press', rows), 'r0', ctx())!;
    expect(adj.items.map((i) => i.rowId)).toEqual(['r2']);
    rows[2] = { ...rows[2], done: true };
    expect(suggestLighter(exercise('bench-press', rows), 'r0', ctx())).toBeUndefined();
  });

  it('no proposal if the set was not too heavy', () => {
    const rows = sets();
    rows[0] = { ...rows[0], reps: 10 };
    expect(suggestLighter(exercise('bench-press', rows), 'r0', ctx())).toBeUndefined();
  });

  it('applyLighter puts the weight in open, untouched sets and keeps the reps in the range', () => {
    const rows = sets();
    rows[1] = { ...rows[1], reps: 20 };
    const ex = exercise('bench-press', rows);
    const adj = suggestLighter(ex, 'r0', ctx())!;
    const next = applyLighter(ex, adj);
    expect(next.rows[0]).toEqual(ex.rows[0]);
    expect(next.rows[1].weightKg).toBe(adj.items[0].weightKg);
    expect(next.rows[1].reps).toBe(11);
    expect(next.rows[2].reps).toBe(9);
    // "Liever niet" leaves everything: without `applyLighter` nothing has changed.
    expect(ex.rows[1].weightKg).toBe(70);
  });

  it('applyLighter leaves an open set ("7+") above the bottom', () => {
    const rows = sets().map((r) => ({ ...r, target: { ...r.target, repsLow: 7, repsHigh: 7, open: true } }));
    rows[1] = { ...rows[1], reps: 12 };
    rows[2] = { ...rows[2], reps: 5 };
    const ex = exercise('bench-press', rows);
    const adj = { fromRowId: 'r0', items: [{ rowId: 'r1', weightKg: 60 }, { rowId: 'r2', weightKg: 60 }] };
    const next = applyLighter(ex, adj);
    expect(next.rows[1].reps).toBe(12);
    expect(next.rows[2].reps).toBe(7);
  });

  it('suggestLighter sees the open top of a "7+" set: lighter may give more reps', () => {
    const make = (open: boolean) => sets().map((r) => ({ ...r, target: { ...r.target, repsLow: 7, repsHigh: 7, ...(open ? { open: true } : {}) } }));
    const closed = suggestLighter(exercise('bench-press', make(false)), 'r0', ctx());
    const open = suggestLighter(exercise('bench-press', make(true)), 'r0', ctx());
    expect(open).toBeDefined();
    expect(open!.items.length).toBeGreaterThanOrEqual(closed?.items.length ?? 0);
  });

  it('stillOpen drops done or adjusted sets', () => {
    const ex = exercise('bench-press', sets());
    const adj = suggestLighter(ex, 'r0', ctx())!;
    const later = { ...ex, rows: ex.rows.map((r) => (r.id === 'r1' ? { ...r, done: true } : r)) };
    expect(stillOpen(later, adj)!.items.map((i) => i.rowId)).toEqual(['r2']);
    const all = { ...later, rows: later.rows.map((r) => (r.id === 'r2' ? { ...r, edited: true } : r)) };
    expect(stillOpen(all, adj)).toBeUndefined();
  });

  it('the text names the weight, or the series of weights', () => {
    const text = adjustText({ fromRowId: 'r0', items: [{ rowId: 'r1', weightKg: 62.5 }] }, undefined);
    expect(text).toBe('Die set was zwaarder dan bedoeld. Volgende set 62,5 kg?');
    expect(adjustText({ fromRowId: 'r0', items: [{ rowId: 'r1', weightKg: 62.5 }, { rowId: 'r2', weightKg: 60 }] }, undefined)).toBe('Die set was zwaarder dan bedoeld. Volgende sets 62,5 en 60 kg?');
  });
});

// A cable exercise, target 9 to 11 with 2 in reserve, and you did 13.5 kg x 8 with 2 in reserve.
describe('suggestLighter with coarse steps on a machine', () => {
  const rows = (): WorkoutRow[] => [
    row(0, { done: true, weightKg: 13.5, reps: 8, rir: 2 }, { weightKg: 10 }),
    // The weight of the first set was passed on (13.5); the prescription was 10.
    row(1, { weightKg: 13.5, reps: 10 }, { weightKg: 10 }),
    row(2, { weightKg: 13.5, reps: 10 }, { weightKg: 10 }),
  ];

  it('machine with only 10 and 15: no proposal of 10 x 21, the reps stay as they were', () => {
    const machine = { ...DEFAULT_PROFILE, stackStepKg: 5 };
    const ex = exercise('pallof-press', rows());
    const adj = suggestLighter(ex, 'r0', ctx({ profile: machine, usedKg: [10, 15] }));
    expect(adj).toBeUndefined();
    // The reps in the open rows also stay within the range.
    expect(ex.rows.slice(1).every((r) => r.reps! >= 9 && r.reps! <= 11)).toBe(true);
  });

  it('machine with 12,5 too: that weight, because there the reps stay in the range', () => {
    const ex = exercise('pallof-press', rows());
    const adj = suggestLighter(ex, 'r0', ctx({ usedKg: [10, 12.5, 15] }))!;
    expect(adj).toBeDefined();
    expect(adj.items[0]).toEqual({ rowId: 'r1', weightKg: 12.5 });
    // For the second set 12.5 is already too heavy and 10 too light (too many reps), so no proposal there.
    expect(adj.items.find((i) => i.rowId === 'r2')).toBeUndefined();
    const next = applyLighter(ex, adj);
    for (const r of next.rows.slice(1)) {
      expect(r.reps).toBeGreaterThanOrEqual(9);
      expect(r.reps).toBeLessThanOrEqual(11);
    }
    // Never a weight above the one you used.
    for (const i of adj.items) expect(i.weightKg).toBeLessThan(13.5);
  });

  it('Stappen van je profiel: the used weights do not count, so with steps of 5 kg no proposal', () => {
    const machine = { ...DEFAULT_PROFILE, stackStepKg: 5 };
    const ex = exercise('pallof-press', rows());
    expect(suggestLighter(ex, 'r0', ctx({ profile: machine, usedKg: [10, 12.5, 15], stackWeights: 'profile' }))).toBeUndefined();
    expect(suggestLighter(ex, 'r0', ctx({ profile: machine, usedKg: [10, 12.5, 15], stackWeights: 'learned' }))!.items[0].weightKg).toBe(12.5);
  });
});

describe('suggestOwnWeights: no weight fits', () => {
  // A made-up cable with only heavy weights in this gym.
  const heavyOnly = { ...DEFAULT_PROFILE, exerciseWeightsKg: { 'cable-fly': [40, 45] } };
  const sets = (): WorkoutRow[] => [
    row(0, { done: true, weightKg: 40, reps: 5, rir: 0 }, { weightKg: 40 }),
    row(1, { weightKg: 40, reps: 9 }, { weightKg: 40 }),
  ];

  it('asks for the weights if even the lightest weight does not reach the range', () => {
    const ex = exercise('cable-fly', sets());
    expect(suggestLighter(ex, 'r0', ctx({ profile: heavyOnly }))).toBeUndefined();
    const fit = suggestOwnWeights(ex, 'r0', ctx({ profile: heavyOnly }))!;
    expect(fit).toMatchObject({ fromRowId: 'r0', repsLow: 9, repsHigh: 11, lightestKg: 40 });
    expect(fit.expectedReps).toBeLessThan(9);
    // The line says which set it is.
    expect(fit).toMatchObject({ rowId: 'r1', setNo: 2, weightKg: 40 });
    expect(noFitText(fit)).toBe('Set 2: geen gewicht van dit toestel past bij 9 tot 11 herhalingen. Gewichten van dit toestel invullen?');
    expect(noFitText(fit, true)).toBe('Set 2: geen gewicht van dit toestel past bij 9 tot 11 herhalingen. Gewichten van dit toestel aanpassen?');
    expect(noFitText({ ...fit, setNo: undefined })).toBe('Geen gewicht van dit toestel past bij 9 tot 11 herhalingen. Gewichten van dit toestel invullen?');
  });
  it('the notice disappears as soon as that set is resolved', () => {
    const ex = exercise('cable-fly', sets());
    const fit = suggestOwnWeights(ex, 'r0', ctx({ profile: heavyOnly }))!;
    expect(fitStillOpen(ex, fit)).toBe(true);
    const edited = { ...ex, rows: ex.rows.map((r) => (r.id === 'r1' ? { ...r, edited: true } : r)) };
    expect(fitStillOpen(edited, fit)).toBe(false);
    const changed = { ...ex, rows: ex.rows.map((r) => (r.id === 'r1' ? { ...r, weightKg: 35 } : r)) };
    expect(fitStillOpen(changed, fit)).toBe(false);
    const done = { ...ex, rows: ex.rows.map((r) => (r.id === 'r1' ? { ...r, done: true } : r)) };
    expect(fitStillOpen(done, fit)).toBe(false);
    expect(fitStillOpen({ ...ex, rows: ex.rows.filter((r) => r.id !== 'r1') }, fit)).toBe(false);
    expect(fitStillOpen(ex, { rowId: undefined })).toBe(true);
  });
  it('says one number if the range is one number', () => {
    expect(noFitText({ fromRowId: 'r0', repsLow: 10, repsHigh: 10, lightestKg: 40, expectedReps: 6 })).toContain('bij 10 herhalingen');
  });
  it('the quiet tip after filling in names the lightest weight and what you reach with it', () => {
    expect(stillHeavyTip({ fromRowId: 'r0', repsLow: 10, repsHigh: 12, lightestKg: 35, expectedReps: 8 })).toBe('Ook 35 kg is nog te zwaar, naar verwachting 8 herhalingen.');
    expect(stillHeavyTip({ fromRowId: 'r0', repsLow: 10, repsHigh: 12, lightestKg: 32.5, expectedReps: 1 })).toBe('Ook 32,5 kg is nog te zwaar, naar verwachting 1 herhaling.');
    expect(stillHeavyTip({ fromRowId: 'r0', repsLow: 10, repsHigh: 12, lightestKg: 40, expectedReps: 0 })).toBe('Ook 40 kg is nog te zwaar voor deze set.');
  });
  it('asks nothing if there is a lighter weight or if the set was not too heavy', () => {
    const ex = exercise('cable-fly', sets());
    expect(suggestOwnWeights(ex, 'r0', ctx())).toBeUndefined();
    const fine = exercise('cable-fly', [{ ...sets()[0], reps: 10, rir: 2 }, sets()[1]]);
    expect(suggestOwnWeights(fine, 'r0', ctx({ profile: heavyOnly }))).toBeUndefined();
  });
  it('asks nothing with a barbell', () => {
    expect(suggestOwnWeights(exercise('bench-press', sets()), 'r0', ctx({ profile: heavyOnly }))).toBeUndefined();
  });
  it('after filling in lighter weights the Lichter proposal does come', () => {
    const ex = exercise('cable-fly', sets());
    const filled = { ...DEFAULT_PROFILE, exerciseWeightsKg: { 'cable-fly': [10, 20, 30, 32.5, 35, 40] } };
    expect(suggestLighter(ex, 'r0', ctx({ profile: filled }))).toBeDefined();
  });
});

describe('suggestLighter with an in-between weight', () => {
  const sets = (): WorkoutRow[] => [
    row(0, { done: true, weightKg: 45, reps: 5, rir: 0 }, { weightKg: 45 }),
    row(1, { weightKg: 45, reps: 9 }, { weightKg: 45 }),
  ];
  it('picks a weight with in-between weight if that gives the smallest expected miss', () => {
    const blockOnly = { ...DEFAULT_PROFILE, exerciseWeightsKg: { 'cable-fly': [30, 45] } };
    const withAddOn = { ...blockOnly, addOnKg: [2.5, 5] };
    const ex = exercise('cable-fly', sets());
    // Without a weight in between 30 kg is too large a step, so no proposal.
    expect(suggestLighter(ex, 'r0', ctx({ profile: blockOnly }))).toBeUndefined();
    const finer = suggestLighter(ex, 'r0', ctx({ profile: withAddOn }))!.items[0].weightKg!;
    expect(finer).toBeGreaterThan(30);
    expect(finer).toBeLessThan(45);
    expect([32.5, 35, 37.5, 40, 42.5]).toContain(finer);
  });
});

describe('suggestTooBigStep: the lighter weight is too big a step', () => {
  // A made-up cable with nothing between 10 and 40: 10 kg gives far too many reps.
  const gap = { ...DEFAULT_PROFILE, exerciseWeightsKg: { 'cable-fly': [10, 40, 45] } };
  const sets = (): WorkoutRow[] => [
    row(0, { done: true, weightKg: 40, reps: 5, rir: 0 }, { weightKg: 40 }),
    row(1, { weightKg: 40, reps: 9 }, { weightKg: 40 }),
  ];

  it('gives the step and the expected reps if suggestLighter and suggestOwnWeights are silent', () => {
    const ex = exercise('cable-fly', sets());
    expect(suggestLighter(ex, 'r0', ctx({ profile: gap }))).toBeUndefined();
    expect(suggestOwnWeights(ex, 'r0', ctx({ profile: gap }))).toBeUndefined();
    const step = suggestTooBigStep(ex, 'r0', ctx({ profile: gap }))!;
    expect(step).toMatchObject({ fromRowId: 'r0', stepKg: 10 });
    expect(step.expectedReps).toBeGreaterThan(11);
    expect(step).toMatchObject({ rowId: 'r1', setNo: 2 });
    expect(tooBigStepTip(step)).toBe(step.expectedReps > 30 ? 'Set 2: 10 kg is een te grote stap: veel te veel herhalingen.' : `Set 2: 10 kg is een te grote stap: naar verwachting ${step.expectedReps} herhalingen.`);
  });
  it('calculates with the same fatigue per set as the adjusting', () => {
    const ex = exercise('cable-fly', sets());
    const calm = suggestTooBigStep(ex, 'r0', ctx({ profile: gap, fatiguePerSet: 0.03 }))!;
    const tired = suggestTooBigStep(ex, 'r0', ctx({ profile: gap, fatiguePerSet: 0.2 }))!;
    expect(tired.expectedReps).toBeLessThan(calm.expectedReps);
    const equal = suggestTooBigStep(ex, 'r0', ctx({ profile: gap, workSets: 'equal' }))!;
    expect(equal.expectedReps).toBeGreaterThanOrEqual(calm.expectedReps);
  });
  it('is silent if there is a proposal, if no weight fits, or if the set was not too heavy', () => {
    const ex = exercise('cable-fly', sets());
    const fine = { ...DEFAULT_PROFILE, exerciseWeightsKg: { 'cable-fly': [10, 20, 30, 32.5, 35, 40] } };
    expect(suggestTooBigStep(ex, 'r0', ctx({ profile: fine }))).toBeUndefined();
    const heavyOnly = { ...DEFAULT_PROFILE, exerciseWeightsKg: { 'cable-fly': [40, 45] } };
    expect(suggestTooBigStep(ex, 'r0', ctx({ profile: heavyOnly }))).toBeUndefined();
    const ok = exercise('cable-fly', [{ ...sets()[0], reps: 10, rir: 2 }, sets()[1]]);
    expect(suggestTooBigStep(ok, 'r0', ctx({ profile: gap }))).toBeUndefined();
  });
  it('the text says rep in the singular at one', () => {
    expect(tooBigStepTip({ fromRowId: 'r0', stepKg: 32.5, expectedReps: 1 })).toBe('32,5 kg is een te grote stap: naar verwachting 1 herhaling.');
    expect(tooBigStepTip({ fromRowId: 'r0', stepKg: 35, expectedReps: 16 })).toBe('35 kg is een te grote stap: naar verwachting 16 herhalingen.');
    expect(tooBigStepTip({ fromRowId: 'r0', stepKg: 10, expectedReps: 128 })).toBe('10 kg is een te grote stap: veel te veel herhalingen.');
  });
});

// A made-up split squat with two dumbbells and body weight (80 kg), and a rack with only 2 and 30 kg per dumbbell.
// Logged per hand or as a total it is the same load, so the same tip, with the step in the same measure as the log.
describe('two dumbbells with bodyweight: the tip calculates in the same measure as the adjusting', () => {
  const rack = { ...DEFAULT_PROFILE, dumbbells: { startKg: 2, stepKg: 28, upToKg: 30, thenStepKg: 28, maxKg: 30 } };
  const rowsAt = (kg: number): WorkoutRow[] => [row(0, { done: true, weightKg: kg, reps: 4, rir: 0 }, { weightKg: kg }), row(1, { weightKg: kg, reps: 9 }, { weightKg: kg })];
  it('per hand 30 and as a total 60 give the same expected reps', () => {
    const perHand = { ...exercise('bulgarian-split-squat', rowsAt(30)), dumbbellTotal: false };
    const total = { ...exercise('bulgarian-split-squat', rowsAt(60)), dumbbellTotal: true };
    const c = ctx({ profile: rack });
    expect(suggestLighter(perHand, 'r0', c)).toBeUndefined();
    expect(suggestLighter(total, 'r0', c)).toBeUndefined();
    const a = suggestTooBigStep(perHand, 'r0', c)!;
    const b = suggestTooBigStep(total, 'r0', c)!;
    expect(a.expectedReps).toBe(b.expectedReps);
    expect(a.stepKg).toBe(2);
    expect(b.stepKg).toBe(4);
  });
});

describe('lighterPick with an open goal (11+)', () => {
  const target = { repsLow: 11, repsHigh: 11, rir: 0, open: true } as WorkoutRow['target'];
  const cands = [1, 2, 3, 4, 5].map((kg) => ({ externalKg: kg, loadKg: kg }));
  it('never picks a weight that asks far more than the bottom (no 3 kg x 25)', () => {
    for (let strength = 5; strength <= 9; strength += 0.25) {
      const c = lighterPick(strength, cands, target, 0, 5);
      if (c) expect(expectedReps(strength, c.loadKg, 0)).toBeLessThanOrEqual(11 + OPEN_ROOM);
    }
  });
});

describe('refitAfterFill: after filling in the weights of a machine', () => {
  const sets = (): WorkoutRow[] => [
    row(0, { done: true, weightKg: 40, reps: 5, rir: 0 }, { weightKg: 40 }),
    row(1, { weightKg: 40, reps: 9 }, { weightKg: 40 }),
  ];
  const fit = { fromRowId: 'r0', repsLow: 9, repsHigh: 11, lightestKg: 40, expectedReps: 6 };

  it('gives a new Lichter proposal if a lighter weight now fits', () => {
    const ex = exercise('bench-press', [
      row(0, { done: true, weightKg: 70, reps: 7, rir: 1 }, { weightKg: 70 }),
      row(1, { weightKg: 70, reps: 9 }, { weightKg: 70 }),
    ]);
    const result = refitAfterFill(ex, fit, ctx());
    expect(result).toEqual({ lighter: suggestLighter(ex, 'r0', ctx()) });
    expect(result).toHaveProperty('lighter.items');
  });
  it('gives the quiet line if still nothing fits', () => {
    const ex = exercise('cable-fly', sets());
    const profile = { ...DEFAULT_PROFILE, exerciseWeightsKg: { 'cable-fly': [40, 45] } };
    const still = suggestOwnWeights(ex, 'r0', ctx({ profile }))!;
    expect(refitAfterFill(ex, fit, ctx({ profile }))).toEqual({ tip: { text: stillHeavyTip(still), rowId: 'r1', weightKg: 40 } });
  });
  it('gives the quiet line if the lighter weight is too big a step', () => {
    const ex = exercise('cable-fly', sets());
    const profile = { ...DEFAULT_PROFILE, exerciseWeightsKg: { 'cable-fly': [10, 40, 45] } };
    const big = suggestTooBigStep(ex, 'r0', ctx({ profile }))!;
    expect(refitAfterFill(ex, fit, ctx({ profile }))).toEqual({ tip: { text: tooBigStepTip(big), rowId: 'r1', weightKg: big.weightKg } });
  });
  it('says nothing if there is nothing to say', () => {
    const ex = exercise('cable-fly', [row(0, { done: true, weightKg: 40, reps: 10, rir: 2 }, { weightKg: 40 }), row(1, { weightKg: 40, reps: 10 }, { weightKg: 40 })]);
    expect(refitAfterFill(ex, fit, ctx())).toBeUndefined();
  });
});
