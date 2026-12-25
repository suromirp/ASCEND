import { describe, expect, it } from 'vitest';
import { applyHeavier, fallBack, heavierStillOpen, heavierText, raiseHeavier, raisedFrom, raisedReason, raisedShown, raisedUndoable, settleAfterRir, settleAfterTick, suggestHeavier, undoRaised, unraiseStep, type Raised } from './forgeHeavier';
import workoutSource from '../../../components/forge/session/forgeWorkout/tickActions.ts?raw';
import { formatNumberNL } from '../../../utils/number';
import { suggestLighter, type AdjustContext } from './forgeAdjust';
import { reckonAfterTick } from './forgeReckon';
import { deriveChanges } from './forgeLog/forgeLogEvents';
import { tickRow, updateRow } from './forgeWorkout/tickRow';
import type { WorkoutExercise, WorkoutRow } from './forgeWorkout/workoutRow';
import { estimateSet, estimateSetAtLeast, expectedReps } from '../program/strengthModel/setEstimate';
import { DEFAULT_PROFILE } from '../program/strengthSettings/gymProfile';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import { exerciseById } from '../../../data/exercises';

// Made-up numbers: a chest press on a machine with steps of 2.5 kg, 6 to 10 reps with 2 in reserve, five sets of 45 x
// 8.
const machine = { ...DEFAULT_PROFILE, stackStepKg: 2.5 };
const ctx = (over: Partial<AdjustContext> = {}): AdjustContext => ({ profile: machine, workSets: 'descending', bodyKg: 80, maxToFailure: 20, ...over });
const target = { weightKg: 45, repsLow: 6, repsHigh: 10, rir: 2 };
const row = (i: number, over: Partial<WorkoutRow> = {}): WorkoutRow => ({ id: `r${i}`, kind: 'work', target, weightKg: 45, reps: 8, forgeReps: 8, forgeKg: 45, done: false, ...over });
const press = (rows: WorkoutRow[] = [0, 1, 2, 3, 4].map((i) => row(i))): WorkoutExercise => ({
  slot: 's', exerciseId: 'machine-chest-press', name: 'Borstpers', known: true, rows, restSec: 120, timed: false, strengthKg: 60, fatiguePerSet: 0.03,
});
const tickWith = (ex: WorkoutExercise, rowId: string, patch: Partial<WorkoutRow>) =>
  tickRow([{ ...ex, rows: ex.rows.map((r) => (r.id === rowId ? { ...r, ...patch } : r)) }], ex.slot, rowId).workout[0];

describe('estimateSetAtLeast: above the limit the limit counts', () => {
  const chest = { exercise: exerciseById('machine-chest-press'), maxToFailure: 20 };
  it('45 x 18 with 3 in reserve is 21 to failure: the shared estimate is silent, this one calculates with 20 and says so', () => {
    expect(estimateSet({ reps: 18, weightKg: 45, rir: 3, kind: 'work' }, chest)).toBeUndefined();
    const e = estimateSetAtLeast({ reps: 18, weightKg: 45, rir: 3, kind: 'work' }, chest)!;
    expect(e.capped).toBe(true);
    expect(e.cap).toBe(20);
    expect(e.strengthKg).toBeCloseTo(75, 5);
  });
  it('below the limit the same as estimateSet', () => {
    const e = estimateSetAtLeast({ reps: 12, weightKg: 45, rir: 2, kind: 'work' }, chest)!;
    expect(e.capped).toBe(false);
    expect(e.strengthKg).toBe(estimateSet({ reps: 12, weightKg: 45, rir: 2, kind: 'work' }, chest)!.strengthKg);
  });
});

describe('suggestHeavier: the case of I-384', () => {
  const done = () => tickWith(press(), 'r0', { reps: 18, rir: 3, rirAssumed: false });

  it('45 x 18 with 3 in reserve: all open sets heavier, set 2 at 55 to 57,5 kg, with "minstens"', () => {
    const h = suggestHeavier(done(), 'r0', ctx())!;
    expect(h).toBeDefined();
    expect(h.items.map((i) => i.rowId)).toEqual(['r1', 'r2', 'r3', 'r4']);
    expect(h.items[0].weightKg).toBeGreaterThanOrEqual(55);
    expect(h.items[0].weightKg).toBeLessThanOrEqual(57.5);
    // Strength 75 (the limit), 3% less per set: 55, 55, 52.5 and 50.
    expect(h.items.map((i) => i.weightKg)).toEqual([55, 55, 52.5, 50]);
    for (const i of h.items) {
      expect(i.weightKg).toBeGreaterThan(45);
      expect(i.reps).toBeGreaterThanOrEqual(6);
      expect(i.reps).toBeLessThanOrEqual(10);
    }
    expect(h.atLeast).toBe(20);
    expect(heavierText(h, exerciseById('machine-chest-press'))).toMatch(/^Die set ging veel beter dan gevraagd: minstens 20 herhalingen tot falen\. Volgende sets .* kg\?$/);
  });

  it('with Gelijke sets the same step in every set', () => {
    const h = suggestHeavier(done(), 'r0', ctx({ workSets: 'equal' }))!;
    expect(new Set(h.items.map((i) => i.weightKg)).size).toBe(1);
    // Strength 75 (the limit of 20 reps): 57.5 still gives 7, 60 only 5.
    expect(h.items[0].weightKg).toBe(57.5);
    expect(h.items[0].reps).toBe(expectedReps(75, 57.5, 2));
  });

  it('below the limit no "minstens"', () => {
    const h = suggestHeavier(tickWith(press(), 'r0', { reps: 14, rir: 2, rirAssumed: false }), 'r0', ctx())!;
    expect(h.atLeast).toBeUndefined();
    expect(heavierText(h, exerciseById('machine-chest-press'))).toMatch(/^Die set ging beter dan gevraagd\. Volgende sets? /);
  });

  it('never silent: counting along puts no heavier weight any more, only the reps up to the top', () => {
    const ex = tickWith(press(), 'r0', { reps: 14, rir: 2, rirAssumed: false });
    const after = reckonAfterTick(ex, 'r0', { ...ctx(), on: true });
    expect(after.rows.slice(1).every((r) => r.weightKg === 45)).toBe(true);
    expect(after.rows[1].reps).toBe(10);
  });

  it('nothing after a set as asked, a lesser set or a set you adjusted yourself', () => {
    expect(suggestHeavier(tickWith(press(), 'r0', {}), 'r0', ctx())).toBeUndefined();
    expect(suggestHeavier(tickWith(press(), 'r0', { reps: 5, rir: 1, rirAssumed: false }), 'r0', ctx())).toBeUndefined();
    const edited = press();
    edited.rows[1] = { ...edited.rows[1], edited: true };
    const h = suggestHeavier(tickWith(edited, 'r0', { reps: 18, rir: 3, rirAssumed: false }), 'r0', ctx())!;
    expect(h.items.find((i) => i.rowId === 'r1')).toBeUndefined();
  });

  it('a set that went better is never also too heavy: Lichter and Zwaarder exclude each other', () => {
    expect(suggestLighter(done(), 'r0', ctx())).toBeUndefined();
    const worse = tickWith(press(), 'r0', { reps: 4, rir: 1, rirAssumed: false });
    expect(suggestHeavier(worse, 'r0', ctx())).toBeUndefined();
  });

  it('if no heavier weight exists (Alleen wat je gebruikte, only 45), then no proposal', () => {
    expect(suggestHeavier(done(), 'r0', ctx({ usedKg: [45], stackWeights: 'used_only', profile: DEFAULT_PROFILE }))).toBeUndefined();
  });

  it('Zwaarder puts weight and reps only in open, untouched sets; after that the proposal is gone', () => {
    const ex = done();
    const h = suggestHeavier(ex, 'r0', ctx())!;
    const after = applyHeavier(ex, h);
    expect(after.rows[0]).toBe(ex.rows[0]);
    for (const i of h.items) {
      const r = after.rows.find((x) => x.id === i.rowId)!;
      expect(r.weightKg).toBe(i.weightKg);
      expect(r.forgeKg).toBe(i.weightKg);
      expect(r.reps).toBe(i.reps);
      expect(r.forgeReps).toBe(i.reps);
    }
    expect(heavierStillOpen(after, h)).toBeUndefined();
  });

  it('after every ticked set again: set 2 at 55 as asked gives nothing, set 2 much better gives a new proposal', () => {
    const ex = done();
    const taken = applyHeavier(ex, suggestHeavier(ex, 'r0', ctx())!);
    const asked = tickWith(taken, 'r1', {});
    expect(suggestHeavier(asked, 'r1', ctx())).toBeUndefined();
    const better = tickWith(taken, 'r1', { reps: 14, rir: 2, rirAssumed: false });
    const again = suggestHeavier(better, 'r1', ctx())!;
    expect(again.items.map((i) => i.rowId)).toEqual(['r2', 'r3', 'r4']);
    expect(again.items[0].weightKg).toBeGreaterThan(taken.rows[2].weightKg!);
  });

  it('an assumed RIR counts as the goal: 45 x 18 without own RIR is a proposal too', () => {
    const h = suggestHeavier(tickWith(press(), 'r0', { reps: 18 }), 'r0', ctx());
    expect(h).toBeDefined();
  });

  it('history: the ticked proposal does not touch the done set', () => {
    const ex = done();
    const after = applyHeavier(ex, suggestHeavier(ex, 'r0', ctx())!);
    expect(after.rows[0]).toEqual(ex.rows[0]);
  });
});

describe('Zelf zetten', () => {
  const done = () => tickWith(press(), 'r0', { reps: 18, rir: 3, rirAssumed: false });

  it('applies the same proposal right away, with the old weight per set and the reason', () => {
    const ex = done();
    const up = raiseHeavier(ex, 'r0', ctx(), undefined)!;
    const asked = suggestHeavier(ex, 'r0', ctx())!;
    expect(up.exercise).toEqual(applyHeavier(ex, asked));
    expect(up.exercise.rows.slice(1).map((r) => r.weightKg)).toEqual([55, 55, 52.5, 50]);
    for (const id of ['r1', 'r2', 'r3', 'r4']) expect(raisedFrom(up.exercise, up.raised, id)).toBe(45);
    expect(raisedFrom(up.exercise, up.raised, 'r0')).toBeUndefined();
    expect(raisedShown(up.exercise, up.raised)).toBe(true);
    expect(raisedReason(up.raised)).toBe('Set 1: 18 met 3 over, gevraagd 6 tot 10. Dat is minstens 20 tot falen.');
  });

  it('history: the ticked set stays as it was', () => {
    const ex = done();
    expect(raiseHeavier(ex, 'r0', ctx(), undefined)!.exercise.rows[0]).toBe(ex.rows[0]);
  });

  it('never a set you adjusted yourself, and never the set already in progress', () => {
    const ex = done();
    const mine = { ...ex, rows: ex.rows.map((r) => (r.id === 'r2' ? { ...r, weightKg: 47.5, edited: true } : r)) };
    const up = raiseHeavier(mine, 'r0', ctx(), undefined, ['r1'])!;
    expect(up.exercise.rows[1]).toBe(mine.rows[1]);
    expect(up.exercise.rows[2]).toBe(mine.rows[2]);
    expect(up.raised.rows.map((rr) => rr.rowId)).toEqual(['r3', 'r4']);
    expect(raiseHeavier(mine, 'r0', ctx(), undefined, ['r1', 'r3', 'r4'])).toBeUndefined();
  });

  it('nothing after a set as asked', () => {
    expect(raiseHeavier(tickWith(press(), 'r0', {}), 'r0', ctx(), undefined)).toBeUndefined();
  });

  it('Ongedaan maken puts all open, untouched sets back as they were before', () => {
    const ex = done();
    const up = raiseHeavier(ex, 'r0', ctx(), undefined)!;
    const typed = { ...up.exercise, rows: up.exercise.rows.map((r) => (r.id === 'r4' ? { ...r, weightKg: 60, edited: true } : r)) };
    const back = undoRaised(typed, up.raised);
    expect(back.rows.slice(1, 4)).toEqual(ex.rows.slice(1, 4));
    // What you typed yourself stays yours.
    expect(back.rows[4].weightKg).toBe(60);
    expect(raisedUndoable(back, up.raised)).toBe(false);
    expect(raisedShown(back, up.raised)).toBe(false);
  });

  it('a heavier set that does not reach the bottom: the rest back to the previous weight, with a short notice', () => {
    const ex = done();
    const up = raiseHeavier(ex, 'r0', ctx(), undefined)!;
    const failed = tickWith(up.exercise, 'r1', { reps: 4, rir: 0, rirAssumed: false });
    const fb = fallBack(failed, up.raised, 'r1', exerciseById('machine-chest-press'))!;
    expect(fb).toBeDefined();
    expect(fb.exercise.rows.slice(2).map((r) => r.weightKg)).toEqual([45, 45, 45]);
    expect(fb.exercise.rows.slice(2)).toEqual(ex.rows.slice(2));
    // The failed set itself stays what you did.
    expect(fb.exercise.rows[1]).toBe(failed.rows[1]);
    expect(fb.text).toBe('Te zwaar. De rest weer op 45 kg.');
    // Only the failed set keeps its arrow: it really went heavier.
    expect(fb.raised!.rows.map((rr) => rr.rowId)).toEqual(['r1']);
  });

  it('within the range is not failed, even if it was less than expected', () => {
    const ex = done();
    const up = raiseHeavier(ex, 'r0', ctx(), undefined)!;
    const ok = tickWith(up.exercise, 'r1', { reps: 6, rir: 1, rirAssumed: false });
    expect(fallBack(ok, up.raised, 'r1', exerciseById('machine-chest-press'))).toBeUndefined();
  });

  it('two steps up: struck through stays the first weight, failing goes to the previous one', () => {
    const ex = done();
    const first = raiseHeavier(ex, 'r0', ctx(), undefined)!;
    const better = tickWith(first.exercise, 'r1', { reps: 14, rir: 2, rirAssumed: false });
    const second = raiseHeavier(better, 'r1', ctx(), first.raised)!;
    const r2 = second.exercise.rows[2].weightKg!;
    expect(r2).toBeGreaterThan(55);
    expect(raisedFrom(second.exercise, second.raised, 'r2')).toBe(45);
    const failed = tickWith(second.exercise, 'r2', { reps: 3, rir: 0, rirAssumed: false });
    const fb = fallBack(failed, second.raised, 'r2', exerciseById('machine-chest-press'))!;
    expect(fb.exercise.rows[3].weightKg).toBe(first.exercise.rows[3].weightKg);
    expect(raisedFrom(fb.exercise, fb.raised, 'r3')).toBe(45);
  });
});

describe('the setting', () => {
  it('Zelf zetten is the default; an old off switch stays Uit, Eerst vragen can be chosen', () => {
    expect(resolveStrengthSettings({}).heavierMode).toBe('zelf');
    expect(resolveStrengthSettings({ adjustHeavier: true }).heavierMode).toBe('zelf');
    expect(resolveStrengthSettings({ adjustHeavier: false })).toMatchObject({ heavierMode: 'uit', adjustHeavier: false });
    expect(resolveStrengthSettings({ heavierMode: 'vragen' })).toMatchObject({ heavierMode: 'vragen', adjustHeavier: true });
  });
});

describe('after ticking off in fixed order (Lookout)', () => {
  const opts = (raised?: Raised) => ({ reckon: { ...ctx(), on: true }, adjust: ctx(), raised, self: true });

  it('a failed heavier set: the rest back, counting along does not touch the rest, and the notice matches the rows', () => {
    const first = settleAfterTick(tickWith(press(), 'r0', { reps: 18, rir: 3, rirAssumed: false }), 'r0', opts());
    expect(first.raisedNow).toBe(true);
    // 55 x 5 with 1 left is below the 6. "Forge rekent mee" alone would put set 3 at 50, and going back would leave
    // it there while the message said 45. In the fixed order everything goes back to 45.
    const failed = tickWith(first.exercise, 'r1', { reps: 5, rir: 1, rirAssumed: false });
    expect(reckonAfterTick(failed, 'r1', { ...ctx(), on: true }).rows[2].weightKg).toBe(50);
    const s = settleAfterTick(failed, 'r1', opts(first.raised));
    expect(s.reckoned).toBe(false);
    expect(s.exercise.rows.slice(2).map((r) => r.weightKg)).toEqual([45, 45, 45]);
    expect(s.exercise.rows.slice(2)).toEqual(press().rows.slice(2));
    expect(s.fellText).toBe('Te zwaar. De rest weer op 45 kg.');
    for (const r of s.exercise.rows.slice(2)) expect(s.fellText).toContain(formatNumberNL(r.weightKg!, 2));
  });

  it('without setting it itself only counting along, as before I-398', () => {
    const ex = tickWith(press(), 'r0', { reps: 18, rir: 3, rirAssumed: false });
    const s = settleAfterTick(ex, 'r0', { ...opts(), self: false });
    expect(s.raisedNow).toBe(false);
    expect(s.exercise).toEqual(reckonAfterTick(ex, 'r0', { ...ctx(), on: true }));
  });
});

describe('the history with Zelf zetten does not say that you chose', () => {
  it('Forge set it after set 1: "Zwaarder gezet", never "je koos Zwaarder"; the ticked set itself is not in it', () => {
    const ex = tickWith(press(), 'r0', { reps: 18, rir: 3, rirAssumed: false });
    const up = settleAfterTick(ex, 'r0', { reckon: { ...ctx(), on: true }, adjust: ctx(), self: true });
    let n = 0;
    const events = deriveChanges([ex], [up.exercise], { kind: 'meegerekend', via: { slot: 's', rowId: 'r0' } }, 1, () => `e${n++}`);
    expect(events.map((e) => e.rowId)).toEqual(['r1', 'r2', 'r3', 'r4']);
  });
  it('ForgeWorkout on setting itself and putting back records the cause as counted along, not adjusted', () => {
    const tickPart = workoutSource.slice(workoutSource.indexOf('const settled = settleAfterTick'), workoutSource.indexOf('const self = { fell'));
    expect(tickPart).toContain("kind: 'meegerekend'");
    expect(tickPart).not.toContain("kind: 'bijgestuurd'");
    const rirPart = workoutSource.slice(workoutSource.indexOf('function chooseQuickRir'), workoutSource.indexOf('function chooseClean'));
    expect(rirPart).not.toContain("kind: 'bijgestuurd'");
  });
});

describe('Hoeveel over? after a step on an assumed RIR', () => {
  it('takes back the step of that set, except sets that are in progress or that you touched', () => {
    const ex = tickWith(press(), 'r0', { reps: 18 });
    const up = raiseHeavier(ex, 'r0', ctx(), undefined)!;
    const typed = { ...up.exercise, rows: up.exercise.rows.map((r) => (r.id === 'r4' ? { ...r, weightKg: 60, edited: true } : r)) };
    const back = unraiseStep(typed, up.raised, 'r0', ['r1'])!;
    expect(back.exercise.rows[1].weightKg).toBe(55);
    expect(back.exercise.rows.slice(2, 4)).toEqual(ex.rows.slice(2, 4));
    expect(back.exercise.rows[4].weightKg).toBe(60);
    expect(['r1', 'r2', 'r3', 'r4'].filter((id) => raisedFrom(back.exercise, back.raised, id) !== undefined)).toEqual(['r1']);
    // A step from another set does not touch this one.
    expect(unraiseStep(typed, up.raised, 'r1')).toBeUndefined();
  });
});

describe('the whole chain as ForgeWorkout calls it (Lookout repeat)', () => {
  const o = (raised?: Raised) => ({ reckon: { ...ctx(), on: true }, adjust: ctx(), raised, self: true });
  // Tick (`tickRow`), then `settleAfterTick`, then "Hoeveel over?" (`settleAfterRir`): the same order as `tick` and
  // `chooseQuickRir` on the screen.
  function run(start: WorkoutExercise = press()) {
    let ex = start;
    let raised: Raised | undefined;
    const tick = (id: string, patch: Partial<WorkoutRow>) => {
      const s = settleAfterTick(tickWith(ex, id, patch), id, o(raised));
      ex = s.exercise;
      if (s.raisedChanged) raised = s.raised;
      return s;
    };
    const rir = (id: string, n: number) => {
      const s = settleAfterRir(ex, id, n, o(raised));
      ex = s.exercise;
      if (s.raisedChanged) raised = s.raised;
      return s;
    };
    return { tick, rir, get ex() { return ex; }, get raised() { return raised; } };
  }

  it('Lookout: bench 60 x 12, 3 in reserve; set 2 at 67,5 x 3 and then 0 in reserve: notice and rows both say 60', () => {
    const bt = { weightKg: 60, repsLow: 6, repsHigh: 10, rir: 2 };
    const brow = (i: number): WorkoutRow => ({ id: `r${i}`, kind: 'work', target: bt, weightKg: 60, reps: 8, forgeReps: 8, forgeKg: 60, done: false });
    const bench: WorkoutExercise = { slot: 's', exerciseId: 'bench-press', name: 'Bankdrukken', known: true, rows: [0, 1, 2, 3].map(brow), restSec: 180, timed: false, strengthKg: 78, fatiguePerSet: 0.03 };
    const c = run(bench);
    c.tick('r0', { reps: 12 });
    c.rir('r0', 3);
    expect(c.ex.rows[1].weightKg).toBe(67.5);
    const fell = c.tick('r1', { reps: 3 });
    expect(fell.fellText).toBe('Te zwaar. De rest weer op 60 kg.');
    // Reckoning again after "Hoeveel over?" would put set 3 at 55 once more.
    expect(reckonAfterTick(updateRow(c.ex, 'r1', { rir: 0 }), 'r1', { ...ctx(), on: true }).rows[2].weightKg).toBe(55);
    const after = c.rir('r1', 0);
    expect(after.reckoned).toBe(false);
    expect(c.ex.rows[1].rir).toBe(0);
    expect(c.ex.rows.slice(2).map((r) => r.weightKg)).toEqual([60, 60]);
    expect(c.ex.rows.slice(2)).toEqual(bench.rows.slice(2));
  });

  it('without a failed set Hoeveel over? just counts along, and 0 in reserve on set 1 takes the step back', () => {
    const c = run();
    c.tick('r0', { reps: 12 });
    const before = c.ex.rows[2].weightKg;
    const s = c.rir('r0', 0);
    expect(s.undone || !c.raised).toBe(true);
    expect(c.ex.rows[2].weightKg).toBeLessThanOrEqual(before!);
  });
});
