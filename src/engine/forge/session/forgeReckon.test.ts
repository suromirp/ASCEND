import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../../data/exercises';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { ExercisePrescription, SessionLog } from '../../../models/training';
import type { SetLog } from '../../../models/sessionMeasures';
import { suggestLighter } from './forgeAdjust';
import { applyReps, applyWeight, carryChange, mergeDraft } from './forgeInput';
import { estimateRepsAt, lighterForEstimate, plannedStrength, raiseOpen, reckonAfterTick, reckonWeight, RECKON_MAX_REPS, strengthFor, undoRaise, wentOtherwise, type ReckonContext } from './forgeReckon';
import { planWorkout } from './forgeWorkout/planExercise';
import { tickRow } from './forgeWorkout/tickRow';
import type { WorkoutExercise, WorkoutRow } from './forgeWorkout/workoutRow';
import { estimateSet, expectedReps } from '../program/strengthModel/setEstimate';
import { prescribe } from '../program/strengthModel/prescribe';
import type { SessionInput } from '../program/strengthModel/sessionAnalysis';
import { loadFromExternal } from '../program/strengthWeights';
import { DEFAULT_PROFILE } from '../program/strengthSettings/gymProfile';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';

// Made-up numbers. Bench press with a 20 kg bar and plates from 1.25 kg.
const ctx = (over: Partial<ReckonContext> = {}): ReckonContext => ({ profile: DEFAULT_PROFILE, workSets: 'descending', bodyKg: 80, maxToFailure: 20, on: true, ...over });

// Strength 90 kg: at 60 kg with 2 in reserve the model expects 30 x (90/60 - 1) - 2 = 13 reps.
const STRENGTH = 90;

function row(i: number, over: Partial<WorkoutRow> = {}): WorkoutRow {
  return { id: `r${i}`, kind: 'work', target: { weightKg: 60, repsLow: 9, repsHigh: 11, rir: 2 }, weightKg: 60, reps: 10, forgeReps: 10, done: false, ...over };
}
const bench = (rows: WorkoutRow[], over: Partial<WorkoutExercise> = {}): WorkoutExercise => ({
  slot: 's', exerciseId: 'bench-press', name: 'Bankdrukken', known: true, rows, restSec: 120, timed: false, strengthKg: STRENGTH, fatiguePerSet: 0.03, ...over,
});
const three = () => [row(0), row(1), row(2)];

// Types a weight in set `rowId` the way the screen does it: `applyWeight`, passing on, then reckoning.
function typeWeight(ex: WorkoutExercise, rowId: string, kg: number, c = ctx()): WorkoutExercise {
  const changed = carryChange(ex, applyWeight(ex, rowId, kg, false), rowId, 'weightKg');
  return reckonWeight(ex, changed, rowId, c);
}

describe('estimating reps at another weight', () => {
  it('weight up gives fewer reps, down more, from the same calculation rule as the prescription', () => {
    const ex = bench(three());
    const up = typeWeight(ex, 'r0', 70);
    const down = typeWeight(ex, 'r0', 50);
    expect(up.rows[0].reps).toBe(expectedReps(STRENGTH, 70, 2));
    // Lighter gives more, but never above the top of the range: 9 to 11 asks at most 11.
    expect(down.rows[0].reps).toBe(Math.min(11, expectedReps(STRENGTH, 50, 2)));
    expect(up.rows[0].reps!).toBeLessThan(10);
    expect(down.rows[0].reps!).toBeGreaterThan(10);
    expect(up.rows[0].repsEstimated).toBe(true);
  });

  it('a later set calculates with the fatigue of the sets before it', () => {
    const ex = bench(three());
    expect(estimateRepsAt(ex, 'r2', 60, ctx())).toBe(expectedReps(STRENGTH * 0.97 ** 2, 60, 2));
    expect(estimateRepsAt(ex, 'r2', 60, ctx({ workSets: 'equal' }))).toBe(expectedReps(STRENGTH, 60, 2));
  });

  it('reps you filled in yourself stay', () => {
    const typed = applyReps(bench(three()), 'r0', 12);
    const after = typeWeight(typed, 'r0', 70);
    expect(after.rows[0].reps).toBe(12);
    expect(after.rows[0].weightKg).toBe(70);
  });

  it('a second weight estimates again, also after a first estimate', () => {
    const once = typeWeight(bench(three()), 'r0', 70);
    const twice = typeWeight(once, 'r0', 65);
    expect(twice.rows[0].reps).toBe(expectedReps(STRENGTH, 65, 2));
  });

  it('a weight that shifts along also gets the estimated reps there', () => {
    const after = typeWeight(bench(three()), 'r0', 70);
    expect(after.rows[1].weightKg).toBe(70);
    expect(after.rows[1].reps).toBe(expectedReps(STRENGTH * 0.97, 70, 2));
    expect(after.rows[1].edited).toBeUndefined();
    expect(after.rows[2].reps).toBe(expectedReps(STRENGTH * 0.97 ** 2, 70, 2));
  });

  it('bounded between 1 and 30, rounded down; with a range at most the top', () => {
    const light = typeWeight(bench(three()), 'r0', 20);
    expect(light.rows[0].reps).toBe(11);
    // An open target has no upper end; there 30 is the limit.
    const open = typeWeight(bench(three().map((r) => ({ ...r, target: { ...r.target, open: true } }))), 'r0', 20);
    expect(open.rows[0].reps).toBe(RECKON_MAX_REPS);
    const heavy = typeWeight(bench(three()), 'r0', 120);
    expect(heavy.rows[0].reps).toBe(1);
  });

  it('without estimated strength nothing happens', () => {
    const ex = bench(three(), { strengthKg: undefined });
    const after = typeWeight(ex, 'r0', 70);
    expect(after.rows[0].reps).toBe(10);
    expect(strengthFor(ex, 'r0', ctx())).toBeUndefined();
  });

  it('not on warm-up sets', () => {
    const warm: WorkoutRow = { id: 'w0', kind: 'warmup', target: { weightKg: 30, repsLow: 8, repsHigh: 8 }, weightKg: 30, reps: 8, done: false, share: 0.5 };
    const ex = bench([warm, ...three()]);
    const after = reckonWeight(ex, applyWeight(ex, 'w0', 40, false), 'w0', ctx());
    expect(after.rows[0].reps).toBe(8);
  });
});

describe('adjusting the next set after ticking off', () => {
  const tick = (ex: WorkoutExercise, rowId: string, patch: Partial<WorkoutRow>) => {
    const withValues = { ...ex, rows: ex.rows.map((r) => (r.id === rowId ? { ...r, ...patch } : r)) };
    return tickRow([withValues], ex.slot, rowId).workout[0];
  };

  it('ticking off as it was changes nothing', () => {
    const done = tick(bench(three()), 'r0', {});
    expect(wentOtherwise(done.rows[0])).toBe(false);
    expect(reckonAfterTick(done, 'r0', ctx())).toBe(done);
  });

  it('two reps more than asked puts the next set higher', () => {
    // Strength 84: set 1 expects 10 at 60 kg and set 2 (3% less) 8, so the lower end 9. You did 12.
    const ex = bench([row(0), row(1, { reps: 9, forgeReps: 9 }), row(2, { reps: 9, forgeReps: 9 })], { strengthKg: 84 });
    const done = tick(ex, 'r0', { reps: 12 });
    expect(wentOtherwise(done.rows[0])).toBe(true);
    const after = reckonAfterTick(done, 'r0', ctx());
    const next = after.rows[1];
    const before = done.rows[1];
    expect((next.weightKg ?? 0) > (before.weightKg ?? 0) || (next.reps ?? 0) > (before.reps ?? 0)).toBe(true);
    // Within the range, and not marked as changed by you.
    expect(next.reps!).toBeGreaterThanOrEqual(9);
    expect(next.reps!).toBeLessThanOrEqual(11);
    expect(next.edited).toBeUndefined();
    // Only the very next set.
    expect(after.rows[2]).toEqual(done.rows[2]);
  });

  it('0 in reserve while 2 asked puts the next set lower', () => {
    const done = tick(bench(three()), 'r0', { reps: 10, rir: 0, rirAssumed: false });
    const after = reckonAfterTick(done, 'r0', ctx());
    const next = after.rows[1];
    const before = done.rows[1];
    expect((next.weightKg ?? 0) < (before.weightKg ?? 0) || (next.reps ?? 0) < (before.reps ?? 0)).toBe(true);
  });

  it('picks the lighter weight just like Lichter, so that both say the same', () => {
    // 60 x 7 with 1 left: too heavy.
    const done = tick(bench(three()), 'r0', { reps: 7, rir: 1, rirAssumed: false });
    const after = reckonAfterTick(done, 'r0', ctx());
    const lighter = suggestLighter(done, 'r0', ctx())!;
    expect(after.rows[1].weightKg).toBe(lighter.items.find((i) => i.rowId === 'r1')!.weightKg);
    // After that the proposal "Lichter" is only about the set after it.
    expect(suggestLighter(after, 'r0', ctx())?.items.map((i) => i.rowId)).toEqual(['r2']);
  });

  it('a set you adjusted yourself stays', () => {
    const rows = three();
    rows[1] = { ...rows[1], reps: 8, edited: true };
    const done = tick(bench(rows), 'r0', { reps: 13 });
    expect(reckonAfterTick(done, 'r0', ctx())).toBe(done);
  });

  it('not after a warm-up set', () => {
    const warm: WorkoutRow = { id: 'w0', kind: 'warmup', target: { weightKg: 30, repsLow: 8, repsHigh: 8 }, weightKg: 30, reps: 8, done: false };
    const done = tick(bench([warm, ...three()]), 'w0', { reps: 12 });
    expect(reckonAfterTick(done, 'w0', ctx())).toBe(done);
  });

  it('an estimated field after that calculates with the strength of today from that set', () => {
    const done = tick(bench(three()), 'r0', { reps: 10, rir: 0, rirAssumed: false });
    const today = 60 * (1 + 10 / 30);
    expect(strengthFor(done, 'r2', ctx())).toBeCloseTo(today * 0.97 ** 2, 6);
  });
});

describe('the step up after the top of the range', () => {
  const work = (reps: number, weightKg: number, rir: number): SetLog => ({ reps, weightKg, rir });
  const sessions: SessionInput[] = [
    { date: '2026-09-01', sets: [work(9, 60, 2), work(9, 60, 2), work(9, 60, 2)] },
    { date: '2026-09-08', sets: [work(11, 60, 2), work(11, 60, 2), work(10, 60, 2)] },
  ];
  const input = (reckon: boolean) => ({ exercise: exerciseById('bench-press')!, sessions, date: '2026-09-15', settings: resolveStrengthSettings({ reckon }), plan: { low: 9, high: 11, rir: 2 } });

  it('if you reached the top with the asked RIR, the smallest step heavier is ready, with a line', () => {
    const on = prescribe(input(true))!;
    const off = prescribe(input(false))!;
    expect(off.sets[0].weightKg).toBe(60);
    expect(on.sets[0].weightKg).toBe(62.5);
    expect(on.raised).toEqual({ fromKg: 60, stepKg: 2.5, reps: 11, rir: 2 });
    expect(on.reason).toBe('2,5 kg erbij, je haalde vorige keer 11 met 2 over.');
    expect(off.raised).toBeUndefined();
    expect(off.reason).toBe('Zelfde gewicht als vorige keer, probeer weer 11 te halen.');
  });

  it('not if you did not reach the top', () => {
    const low: SessionInput[] = [sessions[0], { date: '2026-09-08', sets: [work(10, 60, 2), work(10, 60, 2), work(9, 60, 2)] }];
    const p = prescribe({ ...input(true), sessions: low })!;
    expect(p.raised).toBeUndefined();
  });

  it('Terugzetten puts the open sets back at the weight from without the step', () => {
    const rows = [row(0, { weightKg: 62.5, target: { weightKg: 62.5, repsLow: 9, repsHigh: 11, rir: 2 } }), row(1, { weightKg: 62.5, target: { weightKg: 62.5, repsLow: 9, repsHigh: 11, rir: 2 } }), row(2, { weightKg: 60, done: true })];
    const ex = bench(rows, { reason: '2,5 kg erbij, je haalde vorige keer 11 met 2 over.', raise: { line: '2,5 kg erbij, je haalde vorige keer 11 met 2 over.', reason: 'Zelfde gewicht als vorige keer, probeer weer 11 te halen.', back: [{ rowId: 'r0', weightKg: 60, reps: 11 }, { rowId: 'r1', weightKg: 60, reps: 10 }, { rowId: 'r2', weightKg: 57.5, reps: 10 }] } });
    expect(raiseOpen(ex)).toBe(true);
    const back = undoRaise(ex);
    expect(back.rows.map((r) => r.weightKg)).toEqual([60, 60, 60]);
    expect(back.rows[0].reps).toBe(11);
    expect(back.rows[0].target.weightKg).toBe(60);
    expect(back.reason).toBe('Zelfde gewicht als vorige keer, probeer weer 11 te halen.');
    expect(back.raise).toBeUndefined();
    expect(raiseOpen(back)).toBe(false);
  });

  it('a set that Forge adjusted after ticking off is not put back by Terugzetten', () => {
    const rows = [row(0, { done: true }), row(1, { weightKg: 62.5 })];
    const ex = bench(rows, { raise: { line: 'x', back: [{ rowId: 'r0', weightKg: 57.5, reps: 10 }, { rowId: 'r1', weightKg: 60, reps: 10 }] } });
    expect(raiseOpen(ex)).toBe(false);
    expect(undoRaise(ex).rows[1].weightKg).toBe(62.5);
  });
});

describe('setting off', () => {
  it('no estimate at another weight and no adjusting after ticking off', () => {
    const ex = bench(three());
    const changed = applyWeight(ex, 'r0', 70, false);
    expect(reckonWeight(ex, changed, 'r0', ctx({ on: false }))).toBe(changed);
    const done = tickRow([{ ...ex, rows: ex.rows.map((r) => (r.id === 'r0' ? { ...r, reps: 13 } : r)) }], 's', 'r0').workout[0];
    expect(reckonAfterTick(done, 'r0', ctx({ on: false }))).toBe(done);
    expect(reckonAfterTick(done, 'r0', ctx())).not.toBe(done);
  });
});

describe('the step up in a training', () => {
  const { templates, program } = buildDefaultProgramData();
  const log = (id: string, date: string, reps: number): SessionLog => ({
    id, templateId: 'tpl_upper_a', type: 'strength', completedDate: date, completedAt: `${date}T18:30:00.000Z`, variant: 'custom', durationMinutes: 50, source: 'manual',
    strengthData: [{ exerciseId: 'bench-press', exerciseName: 'Bench Press (Barbell)', sets: [{ reps, weightKg: 60, rir: 2 }, { reps, weightKg: 60, rir: 2 }, { reps, weightKg: 60, rir: 2 }] }],
  });
  const logs = [log('a', '2026-09-01', 9), log('b', '2026-09-08', 11)];
  const slot: ExercisePrescription = { id: 'bp', exerciseName: 'Bench Press (Barbell)', sets: 3, reps: '9-11', rpe: 8, priority: 'core' };
  const plan = (reckon: boolean) => planWorkout([slot], { logs, templates, program, bodyKg: 80, settings: resolveStrengthSettings({ reckon, warmup: 'off' }), date: '2026-09-15', modelOn: true })[0];

  it('is ready with the line, and Terugzetten gives the training from without the step', () => {
    const on = plan(true);
    const off = plan(false);
    expect(on.raise?.line).toBe('2,5 kg erbij, je haalde vorige keer 11 met 2 over.');
    expect(on.rows.find((r) => r.kind === 'work')!.weightKg).toBe(62.5);
    expect(off.raise).toBeUndefined();
    const back = undoRaise(on);
    const work = (e: WorkoutExercise) => e.rows.filter((r) => r.kind === 'work').map((r) => [r.weightKg, r.reps]);
    expect(work(back)).toEqual(work(off));
    expect(back.reason).toBe(off.reason);
  });
});

describe('from the review', () => {
  const tickWith = (ex: WorkoutExercise, rowId: string, patch: Partial<WorkoutRow>) =>
    tickRow([{ ...ex, rows: ex.rows.map((r) => (r.id === rowId ? { ...r, ...patch } : r)) }], ex.slot, rowId).workout[0];

  it('Terugzetten stays after reloading: mergeDraft with a fresh plan keeps the weight put back', () => {
    const { templates, program } = buildDefaultProgramData();
    const log = (id: string, date: string, reps: number): SessionLog => ({
      id, templateId: 'tpl_upper_a', type: 'strength', completedDate: date, completedAt: `${date}T18:30:00.000Z`, variant: 'custom', durationMinutes: 50, source: 'manual',
      strengthData: [{ exerciseId: 'bench-press', exerciseName: 'Bench Press (Barbell)', sets: [{ reps, weightKg: 60, rir: 2 }, { reps, weightKg: 60, rir: 2 }, { reps, weightKg: 60, rir: 2 }] }],
    });
    const slot: ExercisePrescription = { id: 'bp', exerciseName: 'Bench Press (Barbell)', sets: 3, reps: '9-11', rpe: 8, priority: 'core' };
    const fresh = () => planWorkout([slot], { logs: [log('a', '2026-09-01', 9), log('b', '2026-09-08', 11)], templates, program, bodyKg: 80, settings: resolveStrengthSettings({ warmup: 'off' }), date: '2026-09-15', modelOn: true });
    const back = undoRaise(fresh()[0]);
    expect(back.raiseUndone).toBe(true);
    const [merged] = mergeDraft([back], fresh());
    expect(merged.rows.find((r) => r.kind === 'work')!.weightKg).toBe(60);
    expect(merged.raise).toBeUndefined();
  });

  describe('a machine with assistance: less assistance is heavier', () => {
    const pull = exerciseById('assisted-pull-up')!;
    const load = (kg: number) => loadFromExternal(pull, kg, 80)!;
    const target = { weightKg: -30, repsLow: 9, repsHigh: 11, rir: 2 };
    const r = (i: number, over: Partial<WorkoutRow> = {}): WorkoutRow => ({ id: `r${i}`, kind: 'work', target, weightKg: -30, reps: 10, forgeReps: 10, done: false, ...over });
    // The strength at which -30 kg just gives 10 reps with 2 in reserve.
    const strengthKg = load(-30) * (1 + 12 / 30);
    const assisted = () => ({ ...bench([r(0), r(1, { reps: 9, forgeReps: 9 })], { strengthKg }), exerciseId: 'assisted-pull-up', name: 'Optrekken met hulp' });

    it('after a better set: heavier or more, never more assistance', () => {
      const done = tickWith(assisted(), 'r0', { reps: 14 });
      const after = reckonAfterTick(done, 'r0', ctx());
      expect(after).not.toBe(done);
      const next = after.rows[1];
      expect(load(next.weightKg!) > load(-30) || next.reps! > 9).toBe(true);
      expect(load(next.weightKg!)).toBeGreaterThanOrEqual(load(-30));
    });

    it('after a lesser set: more assistance or less, never heavier', () => {
      const done = tickWith(assisted(), 'r0', { reps: 10, rir: 0, rirAssumed: false });
      const after = reckonAfterTick(done, 'r0', ctx());
      expect(after).not.toBe(done);
      const next = after.rows[1];
      expect(load(next.weightKg!)).toBeLessThan(load(-30));
      expect(next.weightKg!).toBeLessThan(-30);
      expect(next.reps!).toBeGreaterThanOrEqual(9);
    });
  });

  it('a step heavier only on a measured RIR (with Afvinken telt als het doel off)', () => {
    const work = (reps: number, rirAssumed = false): SetLog => ({ reps, weightKg: 60, rir: 2, ...(rirAssumed ? { rirAssumed: true } : {}) });
    const sessions = (assumed: boolean): SessionInput[] => [
      { date: '2026-09-01', sets: [work(9), work(9), work(9)] },
      { date: '2026-09-08', sets: [work(11, assumed), work(11, assumed), work(11, assumed)] },
    ];
    const input = (assumed: boolean, assumedCounts = false) => ({ exercise: exerciseById('bench-press')!, sessions: sessions(assumed), date: '2026-09-15', settings: resolveStrengthSettings({ assumedCounts }), plan: { low: 9, high: 11, rir: 2 } });
    expect(prescribe(input(false))!.raised).toBeDefined();
    const p = prescribe(input(true))!;
    expect(p.raised).toBeUndefined();
    expect(p.reason).not.toContain('over.');
    // On (the advice), an old log without an asked number: 11 against the lower end 9 counts with 1 in reserve, and
    // the step up reads the same, so no step.
    expect(prescribe(input(true, true))!.raised).toBeUndefined();
    // When Forge asked 11 and you got 11 in every work set there is a step, without "met 2 over".
    const asked = input(true, true);
    asked.sessions[1].sets = asked.sessions[1].sets.map((s) => ({ ...s, repsAsked: 11, weightKgAsked: 60 }));
    const confirmed = prescribe(asked)!;
    expect(confirmed.raised).toBeDefined();
    expect(confirmed.reason).not.toContain('over.');
  });

  it('if no weight fits and you do not reach the bottom, the next set stays (dumbbells, coarse step)', () => {
    // Lateral raise, 12 to 15 with 2 in reserve, 10 kg. A set of 6 to failure: 8 kg gives 11, 6 kg lands far above
    // the range.
    const t = { weightKg: 10, repsLow: 12, repsHigh: 15, rir: 2 };
    const rows: WorkoutRow[] = [0, 1].map((i) => ({ id: `r${i}`, kind: 'work', target: t, weightKg: 10, reps: 13, forgeReps: 13, done: false }));
    const ex: WorkoutExercise = { slot: 's', exerciseId: 'lateral-raise', name: 'Zijwaartse heffing', known: true, rows, restSec: 60, timed: false, strengthKg: 16, fatiguePerSet: 0.03 };
    const done = tickWith(ex, 'r0', { reps: 6, rir: 0, rirAssumed: false });
    expect(estimateSet({ reps: 6, weightKg: 10, rir: 0, kind: 'work' }, { exercise: exerciseById('lateral-raise') })).toBeDefined();
    expect(suggestLighter(done, 'r0', ctx())).toBeUndefined();
    const after = reckonAfterTick(done, 'r0', ctx());
    expect(after).toBe(done);
    expect(after.rows[1].reps).toBe(13);
  });
});

describe('to failure: after a heavy set the weight drops one step', () => {
  it('52,5 x 7 to failure at a goal of 9+: the next set becomes 47,5 kg, not 45 (like MacroFactor)', () => {
    const fail = (i: number, over: Partial<WorkoutRow> = {}): WorkoutRow => ({ id: `r${i}`, kind: 'work', target: { weightKg: 50, repsLow: 9, repsHigh: 9, rir: 0, open: true }, weightKg: 50, reps: 9, forgeReps: 9, done: false, ...over });
    const ex: WorkoutExercise = { slot: 's', exerciseId: 'barbell-row', name: 'Barbell Row', known: true, rows: [fail(0), fail(1), fail(2)], restSec: 120, timed: false, fatiguePerSet: 0.05 };
    const done = { ...ex, rows: ex.rows.map((r) => (r.id === 'r0' ? { ...r, weightKg: 52.5, reps: 7, rir: 0, done: true, edited: true } : r)) };
    const after = reckonAfterTick(done, 'r0', ctx());
    const next = after.rows[1];
    expect(next.weightKg).toBe(47.5);
    expect(next.reps).toBe(8);
  });
});

describe('to failure on a machine with big steps', () => {
  it('assistance 27 x 10 to failure, block in steps of 7: set 3 does not jump to 35 kg assistance and 13 reps', () => {
    const t = { weightKg: 28, repsLow: 9, repsHigh: 9, rir: 0, open: true };
    const rows: WorkoutRow[] = [
      { id: 'r0', kind: 'work', target: { ...t, weightKg: 21 }, weightKg: 23, reps: 11, rir: 0, done: true, edited: true },
      { id: 'r1', kind: 'work', target: t, weightKg: 27, reps: 10, forgeReps: 11, rir: 0, done: true, edited: true },
      { id: 'r2', kind: 'work', target: t, weightKg: 27, reps: 8, forgeReps: 8, done: false },
      { id: 'r3', kind: 'work', target: { ...t, weightKg: 35 }, weightKg: 35, reps: 9, forgeReps: 9, done: false },
    ];
    const ex: WorkoutExercise = { slot: 's', exerciseId: 'assisted-pull-up', name: 'Pull-Up', known: true, rows, restSec: 120, timed: false, fatiguePerSet: 0.08 };
    const c = ctx({ profile: { ...DEFAULT_PROFILE, stackStepKg: 7 }, bodyKg: 80 });
    const next = reckonAfterTick(ex, 'r1', c).rows[2];
    expect(next.weightKg).toBeLessThan(35);
    expect(next.reps).toBe(6);
    expect(next.reps!).toBeLessThanOrEqual(11);
  });
});

// Made-up numbers.
describe('prescription and re-estimate read the same strength', () => {
  const profile = { ...DEFAULT_PROFILE, stackStepKg: 2.5 };
  const c = (over: Partial<ReckonContext> = {}): ReckonContext => ({ profile, workSets: 'descending', bodyKg: 80, maxToFailure: 20, on: true, ...over });
  const top = { weightKg: 70, repsLow: 6, repsHigh: 10, rir: 2 };
  const back = { weightKg: 45, repsLow: 6, repsHigh: 10, rir: 2 };
  const warm = (i: number, kg: number, reps: number): WorkoutRow => ({ id: `w${i}`, kind: 'warmup', target: { weightKg: kg, repsLow: reps, repsHigh: reps }, weightKg: kg, reps, done: true });
  const work = (i: number, t: WorkoutRow['target'], reps: number): WorkoutRow => ({ id: `r${i}`, kind: 'work', target: t, weightKg: t.weightKg, reps, forgeReps: reps, done: false });
  // The prescription holds 70 x 8 (last time 70 x 8 with 2 left), while the average strength is lower (58.8).
  const press = (): WorkoutExercise => ({
    slot: 's', exerciseId: 'machine-chest-press', name: 'Borstpers', known: true, restSec: 120, timed: false, strengthKg: 58.8, fatiguePerSet: 0.03,
    rows: [warm(0, 25, 10), warm(1, 39, 4), work(0, top, 8), work(1, back, 8), work(2, back, 8), work(3, back, 8)],
  });
  const type = (ex: WorkoutExercise, kg: number) => reckonWeight(ex, carryChange(ex, applyWeight(ex, 'r0', kg, false), 'r0', 'weightKg'), 'r0', c());

  it('the prescription itself says: at 70 you reach the bottom (6) with 2 in reserve, so strength 88,7', () => {
    expect(plannedStrength(press(), 'r0', c())).toBeCloseTo(70 * (1 + 8 / 30), 5);
  });

  it('the re-estimate at the weight of the prescription fits in the range, not 0 or 1', () => {
    expect(estimateRepsAt(press(), 'r0', 70, c())!).toBeGreaterThanOrEqual(6);
  });

  it('a small step of 3 kg does not let the reps jump from 8 to 1', () => {
    const after = type(press(), 73);
    expect(after.rows.find((r) => r.id === 'r0')!.reps).toBe(expectedReps(70 * (1 + 8 / 30), 73, 2));
    expect(after.rows.find((r) => r.id === 'r0')!.reps!).toBeGreaterThanOrEqual(4);
    // The sets after it stay what they were: 45 kg did not change.
    expect(after.rows.find((r) => r.id === 'r1')!.reps).toBe(8);
  });

  it('a set of today that went differently goes before the prescription: no lower limit from the table', () => {
    const ex = press();
    const done = { ...ex, rows: ex.rows.map((r) => (r.id === 'r0' ? { ...r, done: true, reps: 3, rir: 0, rirAssumed: false, weightKg: 70 } : { ...r, target: r.id === 'r1' ? { ...top } : r.target, weightKg: r.id === 'r1' ? 70 : r.weightKg })) };
    // The strength of 70 x 3 to failure (77), minus 3% for the next set, and not the 88.7 of the prescription of set
    // 2.
    expect(strengthFor(done, 'r1', c())!).toBeLessThan(80);
  });

  it('without a weight in the prescription or with time the lower limit falls away', () => {
    const ex = press();
    const noKg = { ...ex, rows: ex.rows.map((r) => (r.id === 'r0' ? { ...r, target: { repsLow: 6, repsHigh: 10, rir: 2 } } : r)) };
    expect(plannedStrength(noKg, 'r0', c())).toBeUndefined();
    expect(strengthFor(noKg, 'r0', c())).toBe(58.8);
  });
});

describe('a set that Forge estimates below the bottom becomes lighter', () => {
  // The prescription of set 4 is 55; the 56 of set 2 was passed on to set 4 (56 x 2).
  const t = { weightKg: 55, repsLow: 6, repsHigh: 10, rir: 2 };
  const r = (i: number, kg: number, reps: number, over: Partial<WorkoutRow> = {}): WorkoutRow => ({ id: `r${i}`, kind: 'work', target: t, weightKg: kg, reps, forgeReps: reps, done: false, ...over });
  const asked = { rir: 2, rirAssumed: true };
  // Set 1 is 60 x 9, set 2 put at 56 by hand, set 3 put at 52 by hand (ticked as Forge estimated it), set 4 stands at
  // 56 x 2.
  const pulldown = (over: Partial<WorkoutExercise> = {}, last: Partial<WorkoutRow> = {}): WorkoutExercise => ({
    slot: 's', exerciseId: 'lat-pulldown', name: 'Lat pulldown', known: true, restSec: 90, timed: false, strengthKg: 73, fatiguePerSet: 0.03, usedKg: [60, 56, 52],
    rows: [r(0, 60, 9, { done: true, ...asked }), r(1, 56, 7, { done: true, edited: true, ...asked }), r(2, 52, 6, { done: true, edited: true, ...asked }), r(3, 56, 2, last)],
    ...over,
  });
  const c = (stackWeights: 'used_only' | 'learned' | 'profile', over: Partial<ReckonContext> = {}): ReckonContext => ({ profile: { ...DEFAULT_PROFILE, stackStepKg: 3.5 }, workSets: 'descending', bodyKg: 80, maxToFailure: 20, on: true, stackWeights, usedKg: [60, 56, 52], ...over });

  for (const stackWeights of ['used_only', 'learned', 'profile'] as const) {
    it(`after a set as it stood set 4 drops to a lighter weight in the range (${stackWeights})`, () => {
      const ex = pulldown();
      expect(wentOtherwise(ex.rows[2])).toBe(false);
      const after = reckonAfterTick(ex, 'r2', c(stackWeights));
      const four = after.rows[3];
      expect(four.weightKg!).toBeLessThan(56);
      expect(four.reps!).toBeGreaterThanOrEqual(6);
      expect(four.reps!).toBeLessThanOrEqual(10);
      expect(four.forgeKg).toBe(four.weightKg);
      expect(four.edited).toBeUndefined();
      // The sets before it stay as they were.
      expect(after.rows.slice(0, 3)).toEqual(ex.rows.slice(0, 3));
    });
  }

  it('a set you adjusted yourself stays', () => {
    const ex = pulldown({}, { edited: true });
    expect(reckonAfterTick(ex, 'r2', c('used_only'))).toBe(ex);
  });

  it('if no lighter weight fits, the set stays and lighterForEstimate says nothing', () => {
    const ex = pulldown({ usedKg: [56, 60] }, {});
    const only = c('used_only', { usedKg: [56, 60] });
    const stuck = { ...ex, rows: ex.rows.map((x) => (x.id === 'r2' ? { ...x, weightKg: 56 } : x)) };
    expect(reckonAfterTick(stuck, 'r2', only)).toBe(stuck);
    expect(lighterForEstimate(stuck, 'r3', only)).toBeUndefined();
  });

  it('a set within the range does not change after a set as it stood', () => {
    const ex = pulldown({}, { weightKg: 52, reps: 7, forgeReps: 7 });
    expect(reckonAfterTick(ex, 'r2', c('used_only'))).toBe(ex);
  });

  it('lighterForEstimate gives the lighter weight as data for the screen, also for a set you put yourself', () => {
    const own = pulldown({}, { edited: true, repsEstimated: true });
    const lighter = lighterForEstimate(own, 'r3', c('used_only'))!;
    expect(lighter.rowId).toBe('r3');
    expect(lighter.weightKg).toBeLessThan(56);
    expect(lighter.reps).toBeGreaterThanOrEqual(6);
    // Reps you typed are yours: no proposal.
    expect(lighterForEstimate(pulldown({}, { edited: true, reps: 3 }), 'r3', c('used_only'))).toBeUndefined();
    // A ticked set has no proposal any more.
    expect(lighterForEstimate(own, 'r2', c('used_only'))).toBeUndefined();
    // Without "Forge rekent mee" nothing.
    expect(lighterForEstimate(own, 'r3', c('used_only', { on: false }))).toBeUndefined();
  });
});

describe('the lower limit of the prescription (plannedStrength)', () => {
  const c = (over: Partial<ReckonContext> = {}): ReckonContext => ({ profile: DEFAULT_PROFILE, workSets: 'descending', bodyKg: 80, maxToFailure: 20, on: true, ...over });
  const one = (exerciseId: string, rowOver: Partial<WorkoutRow>, exOver: Partial<WorkoutExercise> = {}): WorkoutExercise => ({
    slot: 's', exerciseId, name: 'x', known: true, restSec: 90, timed: false, strengthKg: 50, fatiguePerSet: 0.03,
    rows: [{ id: 'r0', kind: 'work', target: { weightKg: 40, repsLow: 6, repsHigh: 10, rir: 2 }, weightKg: 40, reps: 8, forgeReps: 8, done: false, ...rowOver }], ...exOver,
  });

  it('an ordinary prescription: the lower limit changes nothing, with Aflopend and Gelijke sets, in every set', () => {
    for (const workSets of ['descending', 'equal'] as const) {
      const ex = bench(three());
      ex.rows.forEach((r, i) => {
        expect(strengthFor(ex, r.id, c({ workSets })), `${workSets} set ${i}`).toBeCloseTo(workSets === 'equal' ? STRENGTH : STRENGTH * 0.97 ** i, 9);
      });
    }
  });

  it('with a ticked set that went differently that set stays leading', () => {
    const ex = bench(three());
    const done = { ...ex, rows: ex.rows.map((r) => (r.id === 'r0' ? { ...r, done: true, reps: 6, rir: 0, rirAssumed: false } : r)) };
    const today = 60 * (1 + 6 / 30);
    expect(strengthFor(done, 'r1', c())).toBeCloseTo(today * 0.97, 6);
  });

  it('a machine with assistance, dumbbells and bodyweight calculate the load from the weight of the prescription', () => {
    const assisted = one('assisted-pull-up', { target: { weightKg: -27, repsLow: 6, repsHigh: 8, rir: 2 }, weightKg: -27 });
    const l1 = loadFromExternal(exerciseById('assisted-pull-up'), -27, 80)!;
    expect(plannedStrength(assisted, 'r0', c())).toBeCloseTo(l1 * (1 + 8 / 30), 6);
    const dumb = one('dumbbell-bench-press', {});
    const l2 = loadFromExternal(exerciseById('dumbbell-bench-press'), 40, 80)!;
    expect(plannedStrength(dumb, 'r0', c())).toBeCloseTo(l2 * (1 + 8 / 30), 6);
    const own = one('pull-up', { target: { weightKg: 0, repsLow: 6, repsHigh: 8, rir: 2 }, weightKg: 0 });
    const l3 = loadFromExternal(exerciseById('pull-up'), 0, 80)!;
    expect(plannedStrength(own, 'r0', c())).toBeCloseTo(l3 * (1 + 8 / 30), 6);
  });

  it('to failure reads 0 in reserve, an open goal the bottom with the advice', () => {
    const failure = one('bench-press', { target: { weightKg: 60, repsLow: 8, repsHigh: 8, rir: 0, failure: true } });
    expect(plannedStrength(failure, 'r0', c())).toBeCloseTo(60 * (1 + 8 / 30), 6);
    const open = one('bench-press', { target: { weightKg: 60, repsLow: 9, repsHigh: 9, open: true } });
    expect(plannedStrength(open, 'r0', c())).toBeCloseTo(60 * (1 + (9 + 2) / 30), 6);
  });

  it('no lower limit without weight, on time, with a band, in a warm-up set or in an unknown row', () => {
    expect(plannedStrength(one('bench-press', { target: { repsLow: 6, repsHigh: 10, rir: 2 } }), 'r0', c())).toBeUndefined();
    expect(plannedStrength(one('bench-press', { target: { weightKg: 40, repsLow: 6, repsHigh: 10, rir: 2, timedSec: 30 } }), 'r0', c())).toBeUndefined();
    expect(plannedStrength(one('pull-up', { band: 'licht' }), 'r0', c())).toBeUndefined();
    expect(plannedStrength(one('bench-press', { kind: 'warmup' }), 'r0', c())).toBeUndefined();
    expect(plannedStrength(one('bench-press', {}), 'nergens', c())).toBeUndefined();
  });

  it('after a set as asked a set that shifted along stays within the range, with Aflopend and Gelijke sets', () => {
    for (const workSets of ['descending', 'equal'] as const) {
      const ex = bench([row(0, { done: true, rir: 2, rirAssumed: true }), row(1), row(2)]);
      expect(reckonAfterTick(ex, 'r0', c({ workSets })), workSets).toBe(ex);
    }
  });
});
