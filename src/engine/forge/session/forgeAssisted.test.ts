// An assisted exercise: after a weight change the open sets stood at assistance 50 kg with 20 and 16 reps, while the
// prescription asks 11 to 13. Rebuilt with made-up numbers: body weight 80 kg, step 7 kg, and assistance stored as a
// negative weight (assistance 27 is -27).

import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../../data/exercises';
import { applyReps, applyWeight, carryChange } from './forgeInput';
import { appendEvents, deriveChanges } from './forgeLog/forgeLogEvents';
import { linesPerSet } from './forgeLog/forgeLogLines';
import type { ForgeEvent } from '../../../models/forgeLog';
import { cappedReps, reckonAfterTick, reckonWeight, type ReckonContext } from './forgeReckon';
import { tickRow } from './forgeWorkout/tickRow';
import type { WorkoutExercise, WorkoutRow } from './forgeWorkout/workoutRow';
import { REPS_ROOM } from '../program/prescriptionCheck';
import { DEFAULT_PROFILE } from '../program/strengthSettings/gymProfile';
import { loadFromExternal } from '../program/strengthWeights';

const BODY = 80;
const pull = exerciseById('assisted-pull-up')!;
const profile = { ...DEFAULT_PROFILE, stackStepKg: 7 };
const ctx = (workSets: 'equal' | 'descending'): ReckonContext => ({ profile, workSets, bodyKg: BODY, maxToFailure: 20, on: true });
const load = (kg: number) => loadFromExternal(pull, kg, BODY)!;

const first = { repsLow: 11, repsHigh: 11, rir: 0, failure: true };
const mid = { repsLow: 11, repsHigh: 13, rir: 1 };
const last = { repsLow: 11, repsHigh: 13, rir: 2 };
const row = (i: number, kg: number, reps: number, target: WorkoutRow['target'], over: Partial<WorkoutRow> = {}): WorkoutRow => ({ id: `r${i}`, kind: 'work', target, weightKg: kg, reps, forgeReps: reps, done: false, ...over });
const training = (strengthKg = 70): WorkoutExercise => ({
  slot: 's', exerciseId: 'assisted-pull-up', name: 'Optrekken met hulp', known: true, restSec: 120, timed: false, strengthKg, fatiguePerSet: 0.03,
  rows: [row(0, -27, 11, first, { done: true, edited: true }), row(1, -27, 12, mid), row(2, -36, 12, last), row(3, -36, 12, last)],
});

// Puts set 2 at assistance 41 the way the screen does it: `applyWeight`, passing on, reckoning.
function typeSecondSet(ex: WorkoutExercise, kg: number, shift: boolean, c: ReckonContext): WorkoutExercise {
  const changed = applyWeight(ex, 'r1', kg, shift, undefined, -400);
  return reckonWeight(ex, shift ? changed : carryChange(ex, changed, 'r1', 'weightKg'), 'r1', c);
}

// The sets Forge set itself and that are still open.
const forgeOpen = (ex: WorkoutExercise) => ex.rows.filter((r) => !r.done && !r.edited && r.id !== 'r1');
const ceiling = (r: WorkoutRow) => r.target.repsHigh + REPS_ROOM;

describe('assistance 41 in set 2: the open sets stay within the range', () => {
  for (const workSets of ['equal', 'descending'] as const) {
    it(`with the shift of the weight (${workSets}): no more 20 or 25 reps`, () => {
      const after = typeSecondSet(training(), -41, true, ctx(workSets));
      const [three, four] = forgeOpen(after);
      // The weight moved along (36 plus 14 more assistance) and the reps stay at the top of the prescription.
      expect(three.weightKg).toBe(-50);
      expect(three.reps).toBeLessThanOrEqual(13);
      expect(four.reps).toBeLessThanOrEqual(13);
    });
  }

  it('the set you changed yourself also stays within the range', () => {
    const after = typeSecondSet(training(), -41, true, ctx('equal'));
    expect(after.rows[1].reps).toBe(13);
  });

  it('invariant: an open set that Forge adjusts never gets more than the top plus the margin, except open or to failure', () => {
    for (const strengthKg of [50, 60, 70, 85, 100]) for (const workSets of ['equal', 'descending'] as const) for (const shift of [true, false]) for (const kg of [-14, -27, -34, -41, -48, -55]) {
      const after = typeSecondSet(training(strengthKg), kg, shift, ctx(workSets));
      for (const r of forgeOpen(after)) expect(r.reps!, `${strengthKg} ${workSets} ${shift} ${kg}`).toBeLessThanOrEqual(ceiling(r));
    }
    // Open and to failure have no upper end.
    expect(cappedReps(row(9, -27, 11, first), 25)).toBe(25);
    expect(cappedReps(row(9, -27, 11, { repsLow: 11, repsHigh: 11, rir: 1, open: true }), 25)).toBe(25);
    expect(cappedReps(row(9, -27, 11, mid), 25)).toBe(13);
  });

  it('invariant after ticking off: a better set never puts the next set above the top of the range', () => {
    // Strength 60, step 7, set 1 at assistance 28 with 14 or 16 reps and 2 left: no heavier weight fits 11 to 13, so
    // the weight stays. Without the cap the next set would then ask for 14 or 16.
    const c = ctx('equal');
    for (const reps of [14, 16, 20]) {
      const ex = training(60);
      const open = { ...ex, rows: ex.rows.map((r) => (r.id === 'r0' ? { ...r, done: false, edited: false, target: last } : { ...r, weightKg: -28, reps: 12, target: last })) };
      const ticked = tickRow([{ ...open, rows: open.rows.map((r) => (r.id === 'r0' ? { ...r, weightKg: -28, reps, rir: 2, rirAssumed: false } : r)) }], 's', 'r0').workout[0];
      const after = reckonAfterTick(ticked, 'r0', c);
      expect(after.rows[1].reps!, `${reps}`).toBeLessThanOrEqual(13);
    }
  });
});

describe('assistance: heavier is less assistance', () => {
  it('after a better set an open set never goes to more assistance', () => {
    for (const reps of [13, 14, 16]) {
      const ex = training(66);
      const open = { ...ex, rows: ex.rows.map((r) => (r.id === 'r0' ? { ...r, done: false, edited: false } : r)) };
      const ticked = tickRow([{ ...open, rows: open.rows.map((r) => (r.id === 'r0' ? { ...r, reps, rir: 0, rirAssumed: false } : r)) }], 's', 'r0').workout[0];
      const after = reckonAfterTick(ticked, 'r0', ctx('equal'));
      for (const r of after.rows.filter((x) => !x.done)) expect(load(r.weightKg!), `${reps}`).toBeGreaterThanOrEqual(load(ex.rows.find((x) => x.id === r.id)!.weightKg!) - 1e-9);
    }
  });

  it('the history calls assistance 36 to 29 heavier and 29 to 36 lighter', () => {
    const base = { id: 'e', at: 0, exerciseId: 'assisted-pull-up', exercise: 'Optrekken met hulp', rowId: 'r2', set: '3', kind: 'meegerekend' as const, via: '2' };
    const reason = (from: number, to: number) => linesPerSet([{ ...base, from: { kg: from }, to: { kg: to } } as ForgeEvent], { view: 'wijzigingen' })[0].lines[0].reason;
    expect(reason(-36, -29)).toMatch(/^Zwaarder gezet/);
    expect(reason(-29, -36)).toMatch(/^Lichter gezet/);
  });
});

describe('the reasons in the history', () => {
  it('set heavier does not say that a set went easier than planned, because Forge compares with what it asked itself', () => {
    // A set of 10 with 1 left, where 11 to 13 with 2 left was planned, can still be better than what Forge asked
    // after that (8 with 2 left). So the sentence names Forge, not the plan.
    const ev = { id: 'e', at: 0, exerciseId: 'row', exercise: 'Roeien', rowId: 'r3', set: '4', kind: 'meegerekend', via: '3', from: { kg: 30 }, to: { kg: 35 } } as ForgeEvent;
    const reason = linesPerSet([ev], { view: 'wijzigingen' })[0].lines[0].reason;
    expect(reason).toBe('Zwaarder gezet omdat set 3 beter ging dan Forge vroeg.');
    expect(reason).not.toContain('gepland');
  });
});

// With "Wijzigingen doorvoeren" at "Gelijke sets" (`carryMode` equal) a set only moves along when it was exactly
// equal. With sets 3 and 4 different (assistance 36 and 43) and both put at assistance 50 by hand, each is the set
// you changed, and each got the raw estimate: 20 and 16 at 11 to 13.
describe('assistance 50 in two sets that you change one by one, with Gelijke sets', () => {
  const differing = (strengthKg: number): WorkoutExercise => {
    const ex = training(strengthKg);
    return { ...ex, rows: ex.rows.map((r) => (r.id === 'r3' ? { ...r, weightKg: -43 } : r)) };
  };
  const typeSet = (ex: WorkoutExercise, rowId: string, kg: number, c: ReckonContext) => {
    const changed = applyWeight(ex, rowId, kg, false, undefined, -400);
    return reckonWeight(ex, carryChange(ex, changed, rowId, 'weightKg'), rowId, c);
  };

  for (const workSets of ['equal', 'descending'] as const) {
    it(`the set you set lighter yourself gets at most the top of the range (${workSets})`, () => {
      for (const strengthKg of [50, 60, 70, 85]) {
        let ex = typeSet(differing(strengthKg), 'r2', -50, ctx(workSets));
        ex = typeSet(ex, 'r3', -50, ctx(workSets));
        const [three, four] = [ex.rows[2], ex.rows[3]];
        expect(three.weightKg).toBe(-50);
        expect(four.weightKg).toBe(-50);
        expect(three.reps!, `${strengthKg}`).toBeLessThanOrEqual(13);
        expect(four.reps!, `${strengthKg}`).toBeLessThanOrEqual(13);
      }
    });
  }

  it('heavier than the range the set you changed still shows what you expect, below the bottom', () => {
    const ex = typeSet(differing(60), 'r2', -6, ctx('equal'));
    expect(ex.rows[2].reps!).toBeLessThan(11);
  });
});

describe('the reason in the history matches what changed', () => {
  const c = ctx('equal');
  let n = 0;
  const id = () => `fe${n++}`;
  const typeKg = (ex: WorkoutExercise, rowId: string, kg: number) => reckonWeight(ex, carryChange(ex, applyWeight(ex, rowId, kg, false, undefined, -400), rowId, 'weightKg'), rowId, c);
  const reasons = (log: ForgeEvent[]) => linesPerSet(log, { view: 'wijzigingen' })[0].lines.map((l) => `${l.set}: ${l.reason}`);

  it('only the weight changed: you the weight, Forge the reps', () => {
    const before = training(70);
    const after = typeKg(before, 'r2', -50);
    const log = deriveChanges([before], [after], { kind: 'eigen', edited: { slot: 's', rowId: 'r2' } }, 1000, id);
    // Set 3 put at assistance 50 by hand, set 4 moved along (equal weight and reps). In both Forge set the reps.
    expect(reasons(log)).toEqual(['3: Gewicht zelf aangepast, herhalingen door Forge meegerekend.', '4: Doorgevoerd vanuit set 3, herhalingen door Forge meegerekend.']);
  });

  it('reps you type yourself are called adjusted by you', () => {
    const before = training(70);
    const after = carryChange(before, applyReps(before, 'r2', 10), 'r2', 'reps');
    const log = deriveChanges([before], [after], { kind: 'eigen', edited: { slot: 's', rowId: 'r2' } }, 1000, id);
    expect(reasons(log)[0]).toBe('3: Zelf aangepast.');
  });

  it('first the weight and then yourself the reps, within a minute: the last step counts', () => {
    const start = training(70);
    const kg = typeKg(start, 'r2', -50);
    const cause = { kind: 'eigen' as const, edited: { slot: 's', rowId: 'r2' } };
    let log = appendEvents([], deriveChanges([start], [kg], cause, 1000, id));
    const typed = applyReps(kg, 'r2', 11);
    log = appendEvents(log, deriveChanges([kg], [typed], cause, 2000, id));
    expect(reasons(log)).toContain('3: Zelf aangepast.');
    expect(reasons(log)).toContain('4: Doorgevoerd vanuit set 3, herhalingen door Forge meegerekend.');
  });

  it('like the screen with Gelijke sets: your typed reps shift along and are then yours in set 4 too', () => {
    const start = training(70);
    const kg = typeKg(start, 'r2', -50);
    const cause = { kind: 'eigen' as const, edited: { slot: 's', rowId: 'r2' } };
    let log = appendEvents([], deriveChanges([start], [kg], cause, 1000, id));
    const typed = carryChange(kg, applyReps(kg, 'r2', 11), 'r2', 'reps');
    log = appendEvents(log, deriveChanges([kg], [typed], cause, 2000, id));
    expect(reasons(log)).toContain('3: Zelf aangepast.');
    expect(reasons(log)).toContain('4: Doorgevoerd vanuit set 3.');
  });
});
