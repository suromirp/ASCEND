// A weight you type yourself, and what Forge then asks and logs. Made-up numbers.

import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { SetLog } from '../../../models/sessionMeasures';
import type { ExercisePrescription, SessionLog } from '../../../models/training';
import { DEFAULT_PROFILE } from '../program/strengthSettings/gymProfile';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import { loadFromExternal } from '../program/strengthWeights';
import { exerciseById } from '../../../data/exercises';
import { confirmedFlags, leftTargetAnswers } from './assumedSets';
import { applyLighter } from './forgeAdjust';
import { calibrate, predictionDeviation } from './forgeCalibration';
import { raiseHeavier, undoRaised, type Raised } from './forgeHeavier';
import { applyReps, applyWeight, carryChange, takeTarget } from './forgeInput';
import { reckonAfterTick, reckonWeight, undoRaise, wentOtherwise, type ReckonContext } from './forgeReckon';
import { planWorkout } from './forgeWorkout/planExercise';
import { tickRow } from './forgeWorkout/tickRow';
import { toStrengthData } from './forgeWorkout/workoutLog';
import type { RowTarget, WorkoutExercise, WorkoutRow } from './forgeWorkout/workoutRow';

const { templates, program } = buildDefaultProgramData();
const model = { profiles: [{ ...DEFAULT_PROFILE, id: 'a', name: 'A', stackStepKg: 5 }], activeProfileId: 'a' };
const settings = resolveStrengthSettings(model);
const ctx: ReckonContext = { bodyKg: 80, profile: settings.profile, workSets: settings.workSets, maxToFailure: settings.estimateUpTo, stackWeights: settings.stackWeights, on: true };

const slot: ExercisePrescription = { id: 'ex1', exerciseName: 'Seated Cable Row', sets: 3, reps: '8-10', priority: 'core', setTargets: [1, 2, 3].map(() => ({ repsLow: 8, repsHigh: 10, rir: 2 })) };
const logOf = (id: string, date: string, sets: SetLog[]): SessionLog => ({ id, templateId: templates[0].id, type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 50, source: 'manual', gymProfileId: 'a', strengthData: [{ exerciseId: 'seated-cable-row', exerciseName: 'Seated Cable Row', sets }] });
const HISTORY = ['2026-10-01', '2026-10-05', '2026-10-09'].map((d, i) => logOf(`h${i}`, d, [1, 2, 3].map(() => ({ reps: 12, weightKg: 30, rir: 2, kind: 'work' as const }))));
const plan = (logs: SessionLog[], date: string): WorkoutExercise => planWorkout([slot], { logs, templates, program, bodyKg: 80, settings, date, modelOn: true })[0];

const work = (ex: WorkoutExercise) => ex.rows.filter((r) => r.kind === 'work');
const idOf = (ex: WorkoutExercise, i: number) => work(ex)[i].id;
const loggedSets = (ex: WorkoutExercise) => toStrengthData([ex])![0].sets.filter((s) => s.kind === 'work');
// As the number pad does it: from the state in which the field was opened, with the change passed on.
function type(ex: WorkoutExercise, i: number, kg: number | undefined, base = ex): WorkoutExercise {
  const id = idOf(ex, i);
  return reckonWeight(base, carryChange(base, applyWeight(base, id, kg, false, undefined, -500), id, 'weightKg'), id, ctx);
}
const tick = (ex: WorkoutExercise, i: number, at = 0): WorkoutExercise => tickRow([ex], ex.slot, idOf(ex, i), Date.parse('2026-10-13T18:00:00Z') + at).workout[0];
const tickAll = (ex: WorkoutExercise): WorkoutExercise => work(ex).reduce((e, _r, i) => tick(e, i, i * 60_000), ex);
const line = (r: WorkoutRow) => `${r.weightKg}x${r.reps} asked ${r.forgeReps}`;

describe('a typed weight just above the prescription (I-437)', () => {
  it('the replayed training: 30 x 9 stays 9 reps at 31, for the set and the sets that follow it', () => {
    const ex = plan(HISTORY, '2026-10-13');
    expect(work(ex).map(line)).toEqual(['30x9 asked 9', '30x9 asked 9', '30x9 asked 9']);
    expect(work(type(ex, 0, 31)).map(line)).toEqual(['31x9 asked 9', '31x9 asked 9', '31x9 asked 9']);
  });

  it('the next training does not step up on a rep that Forge added itself', () => {
    const done = tickAll(type(plan(HISTORY, '2026-10-13'), 0, 31));
    const next = plan([...HISTORY, logOf('n', '2026-10-13', loggedSets(done))], '2026-10-17');
    expect(work(next)[0].weightKg).toBe(31);
  });

  it('much heavier still asks fewer, lighter still goes up to the top of the range', () => {
    const ex = plan(HISTORY, '2026-10-13');
    expect(work(type(ex, 0, 35))[0].reps).toBeLessThan(9);
    expect(work(type(ex, 0, 25))[0].reps).toBe(10);
  });

  it('typing 31 after 35 asks no more than the plan either, also when the field was opened again', () => {
    const ex = plan(HISTORY, '2026-10-13');
    expect(work(type(ex, 0, 31, ex))[0].reps).toBe(9);
    expect(work(type(type(ex, 0, 35), 0, 31))[0].reps).toBe(9);
  });

  const made = (target: Partial<RowTarget>, over: Partial<WorkoutExercise> = {}): WorkoutExercise => ({
    slot: 'ex1', exerciseId: 'seated-cable-row', name: 'x', known: true, restSec: 90, timed: false, strengthKg: 60, fatiguePerSet: 0.03, ...over,
    rows: [0, 1].map((i) => ({ id: `r${i}`, kind: 'work' as const, target: { weightKg: 40, repsLow: 8, repsHigh: 10, rir: 2, ...target }, weightKg: target.weightKg ?? 40, reps: 8, forgeReps: 8, done: false })),
  });

  it('holds for an open set and a set to failure', () => {
    for (const t of [{ open: true }, { failure: true, rir: 0 }]) {
      expect(work(type(made(t), 0, 41)).map((r) => r.reps)).toEqual([8, 8]);
      expect(work(type(made(t), 0, 38))[0].reps).toBeGreaterThan(8);
    }
  });

  it('on a machine with assistance less help is heavier, so the higher number is not', () => {
    const load = loadFromExternal(exerciseById('assisted-pull-up'), -30, 80)!;
    const ex = made({ weightKg: -30 }, { exerciseId: 'assisted-pull-up', strengthKg: load * 1.5 });
    expect(work(type(ex, 0, -29))[0].reps).toBe(8);
    expect(work(type(ex, 0, -35))[0].reps).toBe(10);
  });

  it('without Forge reckoning along nothing changes', () => {
    const ex = made({});
    const typed = applyWeight(ex, 'r0', 41, false);
    expect(reckonWeight(ex, typed, 'r0', { ...ctx, on: false })).toBe(typed);
  });
});

describe('back to the weight of Forge (I-437)', () => {
  it('the weight typed back gives the reps of the plan, in the same field and after opening it again', () => {
    const ex = plan(HISTORY, '2026-10-13');
    for (const kg of [25, 31, 35]) {
      for (const base of [ex, type(ex, 0, kg)]) {
        const back = type(type(ex, 0, kg), 0, 30, base);
        for (const r of work(back)) {
          expect(line(r), `${kg}`).toBe('30x9 asked 9');
          expect(r.planReps).toBeUndefined();
        }
      }
    }
  });

  it('an emptied field that is opened again and gets the same weight keeps the reps of the plan', () => {
    const ex = plan(HISTORY, '2026-10-13');
    expect(line(work(type(type(ex, 0, undefined), 0, 30))[0])).toBe('30x9 asked 9');
  });

  it('reps you typed stay yours, but Forge asked what the plan asked', () => {
    const ex = plan(HISTORY, '2026-10-13');
    const mine = applyReps(type(ex, 0, 35), idOf(ex, 0), 7);
    expect(line(work(type(mine, 0, 30))[0])).toBe('30x7 asked 9');
  });

  it('after an adjustment of Forge the weight of Forge is the new one', () => {
    const ex = plan(HISTORY, '2026-10-13');
    const lowered = applyLighter(ex, { fromRowId: idOf(ex, 0), items: [{ rowId: idOf(ex, 1), weightKg: 25 }] } as Parameters<typeof applyLighter>[1]);
    expect(line(work(type(type(lowered, 1, 35), 1, 25))[1])).toBe('25x9 asked 9');
  });
});

describe('a tap on the plan after a typed weight (I-437)', () => {
  it('asks the reps of the plan, so the set counts as done as asked', () => {
    for (const kg of [31, 35]) {
      const ex = plan(HISTORY, '2026-10-13');
      const id = idOf(ex, 0);
      const taken = takeTarget(type(ex, 0, kg), id);
      expect(line(work(taken)[0]), `${kg}`).toBe('30x9 asked 9');
      const done = tick(taken, 0);
      expect(wentOtherwise(work(done)[0])).toBe(false);
      const sets = loggedSets(done);
      expect(confirmedFlags(sets, { rangeLow: 8 })).toEqual([true]);
      expect(sets.map(leftTargetAnswers)).toEqual([false]);
      expect(predictionDeviation({ set: sets[0], forgeKg: 30 }, true)).toBe(0);
      const cal = calibrate({ logs: [logOf('n', '2026-10-13', sets)], today: '2026-10-17', bodyKg: 80, minSets: 1, leftCounts: true });
      expect(cal.adjust).toMatchObject({ sets: 1, adjusted: 0 });
      expect(cal.prediction).toMatchObject({ sets: 1, hit: 1 });
    }
  });

  it('does not make Forge lower the next set', () => {
    const ex = plan(HISTORY, '2026-10-13');
    const done = tick(takeTarget(type(ex, 0, 31), idOf(ex, 0)), 0);
    expect(reckonAfterTick(done, idOf(ex, 0), ctx)).toBe(done);
  });

  it('also undoes the reps of an adjustment of Forge, together with its weight', () => {
    const ex = plan(HISTORY, '2026-10-13');
    const rows = ex.rows.map((r) => (r.id === idOf(ex, 0) ? { ...r, weightKg: 25, forgeKg: 25, reps: 10, forgeReps: 10 } : r));
    expect(line(work(takeTarget({ ...ex, rows }, idOf(ex, 0)))[0])).toBe('30x9 asked 9');
  });
});

describe('the reps of the plan and what Forge changes itself (I-437)', () => {
  const planReps = (ex: WorkoutExercise) => work(ex).map((r) => r.planReps);

  it('a weight Forge puts there drops them, and Ongedaan maken puts them back', () => {
    const ex = type(plan(HISTORY, '2026-10-13'), 0, 25);
    expect(planReps(ex)).toEqual([9, 9, 9]);
    const strong = { ...ex, rows: ex.rows.map((r) => (r.id === idOf(ex, 0) ? { ...r, done: true, reps: 20, rir: 2, rirAssumed: false } : r)) };
    const up = raiseHeavier(strong, idOf(ex, 0), ctx, undefined as Raised | undefined)!;
    expect(work(up.exercise)[1].weightKg).toBeGreaterThan(25);
    expect(planReps(up.exercise).slice(1)).toEqual([undefined, undefined]);
    const undone = undoRaised(up.exercise, up.raised);
    expect(planReps(undone)).toEqual([9, 9, 9]);
    expect(work(undone).slice(1).map(line)).toEqual(work(strong).slice(1).map(line));
  });

  it('reckoning along after a tick and Lichter drop them too', () => {
    const ex = type(plan(HISTORY, '2026-10-13'), 0, 35);
    const heavy = { ...ex, rows: ex.rows.map((r) => (r.id === idOf(ex, 0) ? { ...r, done: true, reps: 3, rir: 0, rirAssumed: false } : r)) };
    const after = reckonAfterTick(heavy, idOf(ex, 0), { ...ctx, profile: { ...ctx.profile, stackStepKg: 2.5 } });
    expect(work(after)[1].forgeKg).toBeDefined();
    expect(planReps(after)[1]).toBeUndefined();
    const lighter = applyLighter(heavy, { fromRowId: idOf(ex, 0), items: [{ rowId: idOf(ex, 1), weightKg: 25 }] } as Parameters<typeof applyLighter>[1]);
    expect(planReps(lighter)[1]).toBeUndefined();
    // Lichter lifts the reps into the range; that number is then what Forge asks.
    expect(line(work(lighter)[1])).toBe('25x8 asked 8');
  });

  it('Terugzetten of the step up gives the reps from without the step, and nothing of before', () => {
    const ex = plan(HISTORY, '2026-10-13');
    const id = idOf(ex, 0);
    const back = undoRaise({ ...ex, rows: ex.rows.map((r) => ({ ...r, planReps: 4 })), raise: { line: '', back: [{ rowId: id, weightKg: 25, reps: 10 }] } });
    expect(line(work(back)[0])).toBe('25x10 asked 10');
    expect(work(back)[0].planReps).toBeUndefined();
  });

  it('a draft from before this field still reckons', () => {
    const ex = plan(HISTORY, '2026-10-13');
    const old = { ...ex, rows: ex.rows.map((r) => (r.kind === 'work' ? { ...r, weightKg: 31, reps: 10, forgeReps: 10, edited: true, repsEstimated: true } : r)) };
    expect(work(type(old, 0, 35))[0].reps).toBeLessThan(9);
    expect(line(work(takeTarget(old, idOf(old, 0)))[0])).toBe('30x9 asked 9');
  });

  it('set 1 as planned stays confirmed when set 2 was typed much heavier', () => {
    const ex = tickAll(type(plan(HISTORY, '2026-10-13'), 1, 35));
    expect(confirmedFlags(loggedSets(ex), { rangeLow: 8 })[0]).toBe(true);
  });
});

describe('back at an earlier weight, and your own reps (I-512)', () => {
  // Reps that drift apart at another weight, because every next set is a bit more tired.
  const bench: WorkoutExercise = {
    slot: 'ex1', exerciseId: 'bench-press', name: 'x', known: true, restSec: 90, timed: false, strengthKg: 78, fatiguePerSet: 0.03,
    rows: [0, 1, 2].map((i) => ({ id: `r${i}`, kind: 'work' as const, target: { weightKg: 60, repsLow: 6, repsHigh: 8, rir: 2 }, weightKg: 60, reps: 7, forgeReps: 7, done: false })),
  };
  const planned = ['60x7 asked 7', '60x7 asked 7', '60x7 asked 7'];

  it('every set that went along comes back, however often you change your mind', () => {
    let ex = bench;
    for (const kg of [62.5, 65, 50]) {
      ex = type(ex, 0, kg);
      expect(work(ex).map((r) => r.weightKg), `${kg}`).toEqual([kg, kg, kg]);
      expect(work(type(ex, 0, 60)).map(line), `${kg}`).toEqual(planned);
    }
    expect(new Set(work(type(bench, 0, 65)).map((r) => r.reps)).size).toBeGreaterThan(1);
  });

  it('a set you changed yourself in between stays yours', () => {
    const ex = type(type(type(bench, 0, 62.5), 2, 50), 0, 60);
    expect(work(ex).map((r) => r.weightKg)).toEqual([60, 60, 50]);
  });

  it('your own reps stay, but what Forge asks follows the weight', () => {
    const light = applyReps(type(bench, 0, 50), 'r0', 9);
    expect(work(light)[0]).toMatchObject({ reps: 9, planReps: 7 });
    const heavy = work(type(light, 0, 62.5))[0];
    expect(heavy.reps).toBe(9);
    expect(heavy.forgeReps).toBeLessThanOrEqual(7);
    expect(line(work(type(type(light, 0, 62.5), 0, 60))[0])).toBe('60x9 asked 7');
  });

  it('a tap on the plan fills in what Forge asks, not the middle of the range', () => {
    const low = { ...bench, rows: bench.rows.map((r) => ({ ...r, reps: 6, forgeReps: 6 })) };
    expect(line(work(takeTarget(type(low, 0, 65), 'r0'))[0])).toBe('60x6 asked 6');
    expect(line(work(takeTarget(low, 'r0'))[0])).toBe('60x6 asked 6');
  });
});
