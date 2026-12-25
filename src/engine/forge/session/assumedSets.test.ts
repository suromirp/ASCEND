import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../../data/exercises';
import type { SessionLog } from '../../../models/training';
import type { SetLog } from '../../../models/sessionMeasures';
import { asksReserve } from './forgeReckon';
import { toStrengthData } from './forgeWorkout/workoutLog';
import type { WorkoutExercise, WorkoutRow } from './forgeWorkout/workoutRow';
import { confirmedAssumed, confirmedFlags, confirmedRir } from './assumedSets';
import { analyseSessions, type SessionInput } from '../program/strengthModel/sessionAnalysis';
import { estimateSet, sessionStrength } from '../program/strengthModel/setEstimate';
import { learnAfterHard, learnFatigue } from '../program/strengthModel/setFatigue';
import { prescribe } from '../program/strengthModel/prescribe';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import { migrateLogSetAsked } from '../../../storage/core/migrations';

// Made-up numbers. Bench press with a 20 kg bar and plates from 1.25 kg.
const bench = exerciseById('bench-press')!;
const ctx = { exercise: bench, maxToFailure: 20 };
const measured = (reps: number, weightKg: number, rir = 2): SetLog => ({ reps, weightKg, rir });
const assumed = (reps: number, weightKg: number, asked?: { reps?: number; kg?: number }, rir = 2): SetLog => ({
  reps, weightKg, rir, rirAssumed: true,
  ...(asked?.reps !== undefined ? { repsAsked: asked.reps } : {}),
  ...(asked?.kg !== undefined ? { weightKgAsked: asked.kg } : {}),
});
const on = resolveStrengthSettings(undefined);
const off = resolveStrengthSettings({ assumedCounts: false });

describe('step 1: what an assumed set does now already (setting off)', () => {
  it('estimateSet does not look at rirAssumed: the same estimate as measured', () => {
    expect(estimateSet(assumed(7, 67.5), ctx)!.strengthKg).toBeCloseTo(estimateSet(measured(7, 67.5), ctx)!.strengthKg, 9);
  });
  it('counts in sessionStrength and in the smoothed strength of analyseSessions', () => {
    const sets = [assumed(7, 67.5), assumed(7, 67.5)];
    expect(sessionStrength(sets, ctx)).toBeCloseTo(67.5 * (1 + 9 / 30), 6);
    const points = analyseSessions([{ date: '2026-09-01', sets }], ctx);
    expect(points[0].smoothed).toBeCloseTo(87.75, 6);
  });
  it('does not count in learnFatigue and learnAfterHard', () => {
    const s: SessionInput = { date: '2026-09-01', sets: [assumed(8, 60), assumed(7, 60), assumed(6, 60)] };
    expect(learnFatigue([s], ctx, false).pairs).toBe(0);
    expect(learnAfterHard([s], ctx, false, 0.03).pairs).toBe(0);
  });
  it('gives no step heavier at the top of the range (topReached requires a measured RIR)', () => {
    const sessions: SessionInput[] = [
      { date: '2026-09-01', sets: [assumed(9, 60), assumed(9, 60), assumed(9, 60)] },
      { date: '2026-09-08', sets: [assumed(11, 60), assumed(11, 60), assumed(11, 60)] },
    ];
    const p = prescribe({ exercise: bench, sessions, date: '2026-09-15', settings: off, plan: { low: 9, high: 11, rir: 2 } })!;
    expect(p.raised).toBeUndefined();
  });
});

describe('rules 1 and 3: confirmed', () => {
  it('working set, assumed, not lighter, at least the asked reps', () => {
    expect(confirmedAssumed(assumed(7, 67.5, { reps: 7, kg: 67.5 }), undefined, {})).toBe(true);
    expect(confirmedAssumed(assumed(8, 70, { reps: 7, kg: 67.5 }), undefined, {})).toBe(true);
    expect(confirmedAssumed(assumed(6, 67.5, { reps: 7, kg: 67.5 }), undefined, {})).toBe(false);
    expect(confirmedAssumed(assumed(7, 65, { reps: 7, kg: 67.5 }), undefined, {})).toBe(false);
    expect(confirmedAssumed(measured(7, 67.5), undefined, {})).toBe(false);
    expect(confirmedAssumed({ ...assumed(7, 67.5, { reps: 7 }), kind: 'warmup' }, undefined, {})).toBe(false);
  });
  it('old logs without an asked number: at least the bottom of the range', () => {
    expect(confirmedAssumed(assumed(9, 60), undefined, { rangeLow: 9 })).toBe(true);
    expect(confirmedAssumed(assumed(8, 60), undefined, { rangeLow: 9 })).toBe(false);
    // Without a range and without an asked number there is nothing to confirm.
    expect(confirmedAssumed(assumed(9, 60), undefined, {})).toBe(false);
  });
  it('a mistake halfway: if the next set falls 2 or more short, confirmed lapses afterwards', () => {
    const sets = [assumed(8, 60, { reps: 8, kg: 60 }), assumed(6, 60, { reps: 8, kg: 60 }), assumed(8, 60, { reps: 8, kg: 60 })];
    expect(confirmedFlags(sets, {})).toEqual([false, false, true]);
    // One rep short is no sign yet.
    expect(confirmedFlags([assumed(8, 60, { reps: 8 }), assumed(7, 60, { reps: 8 })], {})).toEqual([true, false]);
    // A warm-up set in between does not count as the next set.
    expect(confirmedFlags([assumed(8, 60, { reps: 8 }), { reps: 3, weightKg: 40, kind: 'warmup' }, measured(8, 60)], {})[0]).toBe(true);
  });
  it('rule 4: extra reps count half, the RIR rounded up, not below 0', () => {
    expect(confirmedRir(assumed(7, 67.5, { reps: 7 }), undefined)).toBe(2);
    expect(confirmedRir(assumed(8, 67.5, { reps: 7 }), undefined)).toBe(2);
    expect(confirmedRir(assumed(9, 67.5, { reps: 7 }), undefined)).toBe(1);
    expect(confirmedRir(assumed(14, 67.5, { reps: 7 }), undefined)).toBe(0);
  });
});

describe('rule 4: estimated strength on confirmed sets', () => {
  // Strength 88 kg, target 2 in reserve: Forge asks for 67.5 kg times 7.
  const start: SessionInput = { date: '2026-09-01', sets: [measured(7, 67.5, 2), measured(7, 67.5, 2)] };
  const strength0 = 67.5 * (1 + 9 / 30);
  const ticked = (date: string, reps: number): SessionInput => ({ date, sets: [assumed(reps, 67.5, { reps: 7, kg: 67.5 }), assumed(reps, 67.5, { reps: 7, kg: 67.5 })] });
  const dates = Array.from({ length: 10 }, (_, i) => `2026-09-${String(i + 2).padStart(2, '0')}`);

  it('ten trainings with exactly the asked reps: the strength does not drop and does not rise', () => {
    const sessions = [start, ...dates.map((d) => ticked(d, 7))];
    const points = analyseSessions(sessions, { ...ctx, confirm: { rangeLow: 6 } });
    for (const p of points) expect(p.smoothed).toBeCloseTo(strength0, 9);
  });
  it('the example of 88 kg: 9 instead of 7 counts as 9 with 1 in reserve, 90 kg', () => {
    const sessions: SessionInput[] = [{ date: '2026-09-01', sets: [measured(7, 88 / 1.3, 2)] }, ticked('2026-09-02', 9)];
    const points = analyseSessions(sessions, { ...ctx, confirm: { rangeLow: 6 } });
    expect(points[0].smoothed).toBeCloseTo(88, 0);
    expect(points[1].value).toBeCloseTo(90, 6);
  });
  it('a lesser measured day keeps counting; an unconfirmed assumed set counts as before', () => {
    const lower: SessionInput = { date: '2026-09-02', sets: [assumed(5, 67.5, { reps: 7, kg: 67.5 })] };
    const a = analyseSessions([start, lower], { ...ctx, confirm: { rangeLow: 6 } });
    const b = analyseSessions([start, lower], ctx);
    expect(a[1].smoothed).toBeCloseTo(b[1].smoothed!, 9);
    expect(a[1].smoothed!).toBeLessThan(strength0);
  });
  it('the first set on a new weight: without earlier strength it counts as a measurement', () => {
    const points = analyseSessions([ticked('2026-09-02', 7)], { ...ctx, confirm: { rangeLow: 6 } });
    expect(points[0].smoothed).toBeCloseTo(strength0, 9);
  });
  it('setting off: the rounding drift of now stays', () => {
    const sessions = [{ date: '2026-09-01', sets: [measured(7, 69.2, 2)] }, ...dates.map((d) => ticked(d, 7))];
    const offPoints = analyseSessions(sessions, ctx);
    const onPoints = analyseSessions(sessions, { ...ctx, confirm: { rangeLow: 6 } });
    expect(offPoints.at(-1)!.smoothed!).toBeLessThan(offPoints[0].smoothed!);
    expect(onPoints.at(-1)!.smoothed!).toBeCloseTo(onPoints[0].smoothed!, 9);
  });
});

describe('rule 5: the step heavier on confirmed sets', () => {
  const plan = { low: 9, high: 11, rir: 2 };
  const input = (sessions: SessionInput[], settings = on) => ({ exercise: bench, sessions, date: '2026-09-15', settings, plan });

  it('all working sets at the top: the smallest step heavier, with only the reps in the line', () => {
    const sessions: SessionInput[] = [
      { date: '2026-09-01', sets: [measured(9, 60), measured(9, 60), measured(9, 60)] },
      { date: '2026-09-08', sets: [assumed(11, 60, { reps: 10, kg: 60 }), assumed(11, 60, { reps: 10, kg: 60 }), assumed(11, 60, { reps: 10, kg: 60 })] },
    ];
    const p = prescribe(input(sessions))!;
    expect(p.raised).toEqual({ fromKg: 60, stepKg: 2.5, reps: 11 });
    expect(p.reason).toBe('2,5 kg erbij, je haalde vorige keer 11.');
    // Setting off: no step.
    expect(prescribe(input(sessions, off))!.raised).toBeUndefined();
  });
  it('only the top set at the top: only after two trainings in a row', () => {
    const once: SessionInput[] = [
      { date: '2026-09-01', sets: [measured(10, 60), measured(10, 60), measured(9, 60)] },
      { date: '2026-09-08', sets: [assumed(11, 60, { reps: 10, kg: 60 }), assumed(10, 60, { reps: 10, kg: 60 }), assumed(9, 60, { reps: 9, kg: 60 })] },
    ];
    expect(prescribe(input(once))!.raised).toBeUndefined();
    const twice: SessionInput[] = [
      { date: '2026-08-25', sets: [measured(9, 60), measured(9, 60), measured(9, 60)] },
      { date: '2026-09-01', sets: [assumed(11, 60, { reps: 10, kg: 60 }), assumed(10, 60, { reps: 10, kg: 60 }), assumed(9, 60, { reps: 9, kg: 60 })] },
      once[1],
    ];
    const plain = prescribe(input(twice, off))!;
    expect(plain.sets[0].weightKg).toBe(60);
    expect(prescribe(input(twice))!.raised?.stepKg).toBe(2.5);
  });
  it('lighter than prescribed does not count as confirmed, so no step', () => {
    const sessions: SessionInput[] = [
      { date: '2026-09-01', sets: [measured(9, 60), measured(9, 60), measured(9, 60)] },
      { date: '2026-09-08', sets: [assumed(11, 60, { reps: 10, kg: 62.5 }), assumed(11, 60, { reps: 10, kg: 62.5 }), assumed(11, 60, { reps: 9, kg: 62.5 })] },
    ];
    expect(prescribe(input(sessions))!.raised).toBeUndefined();
  });
  it('old logs without an asked number also count on reading, with the bottom of the range', () => {
    const sessions: SessionInput[] = [
      { date: '2026-09-01', sets: [assumed(10, 60), assumed(10, 60), assumed(10, 60)] },
      { date: '2026-09-08', sets: [assumed(11, 60), assumed(11, 60), assumed(11, 60)] },
    ];
    // Range 10 to 11: 11 is 1 above the lower end, which counts with 2 in reserve, so a step.
    expect(prescribe({ ...input(sessions), plan: { low: 10, high: 11, rir: 2 } })!.raised?.stepKg).toBe(2.5);
    // Range 9 to 11: 11 is 2 above the lower end, which counts with 1 in reserve, and the step reads the same: no
    // step.
    expect(prescribe(input(sessions))!.raised).toBeUndefined();
    // The log itself does not change.
    expect(sessions[1].sets[0]).toEqual({ reps: 11, weightKg: 60, rir: 2, rirAssumed: true });
  });
  it('learning fatigue stays without confirmed sets (rule 6)', () => {
    const s: SessionInput = { date: '2026-09-01', sets: [assumed(10, 60, { reps: 10, kg: 60 }), assumed(9, 60, { reps: 9, kg: 60 })] };
    expect(learnFatigue([s], { ...ctx, confirm: {} }, false).pairs).toBe(0);
  });
});

describe('rule 2: in doubt, then Hoeveel over?', () => {
  const row = (i: number, over: Partial<WorkoutRow> = {}): WorkoutRow => ({ id: `r${i}`, kind: 'work', target: { weightKg: 60, repsLow: 9, repsHigh: 11, rir: 2 }, weightKg: 60, reps: 10, forgeReps: 10, rir: 2, rirAssumed: true, done: true, ...over });
  const ex = (rows: WorkoutRow[], over: Partial<WorkoutExercise> = {}): WorkoutExercise => ({ slot: 's', exerciseId: 'bench-press', name: 'Bankdrukken', known: true, rows, restSec: 120, timed: false, trainings: 5, previous: [measured(10, 60)], ...over });
  const four = (mid: Partial<WorkoutRow> = {}) => [row(0), row(1, mid), row(2), row(3)];

  it('an ordinary middle set: no question, also with doubt on', () => {
    expect(asksReserve(ex(four()), 'r1', true)).toBe(false);
  });
  it('less than asked, or 2 above the top', () => {
    expect(asksReserve(ex(four({ reps: 9 })), 'r1', true)).toBe(true);
    expect(asksReserve(ex(four({ reps: 13 })), 'r1', true)).toBe(true);
    expect(asksReserve(ex(four({ reps: 12 })), 'r1', true)).toBe(false);
  });
  it('the first set on a heavier weight than last time, not the set after it', () => {
    const rows = [row(0), row(1, { weightKg: 62.5 }), row(2, { weightKg: 62.5 }), row(3)];
    expect(asksReserve(ex(rows), 'r1', true)).toBe(true);
    expect(asksReserve(ex(rows), 'r2', true)).toBe(false);
  });
  it('an exercise with fewer than three trainings: every working set', () => {
    expect(asksReserve(ex(four(), { trainings: 2 }), 'r1', true)).toBe(true);
    expect(asksReserve(ex(four(), { trainings: 3 }), 'r1', true)).toBe(false);
  });
  // "Vaker vragen" always asks at least what the advice asks, also with "Afvinken telt als het doel" off.
  it('mode Vaker vragen: the first and the last set, and everything the advice asks', () => {
    expect(['r0', 'r1', 'r2', 'r3'].map((id) => asksReserve(ex(four()), id, false, 'vaker'))).toEqual([true, false, false, true]);
    const e = ex(four({ reps: 5 }), { trainings: 0 });
    expect(['r0', 'r1', 'r2', 'r3'].map((id) => asksReserve(e, id, false, 'vaker'))).toEqual([true, true, true, true]);
    expect(asksReserve(ex(four({ reps: 8 })), 'r1', false, 'vaker')).toBe(true);
    for (const doubt of [false, true]) for (const rows of [four(), four({ reps: 8 }), four({ reps: 11 }), four({ reps: 13 })]) for (const id of ['r0', 'r1', 'r2', 'r3']) {
      if (asksReserve(ex(rows), id, doubt)) expect(asksReserve(ex(rows), id, doubt, 'vaker')).toBe(true);
    }
  });
  it('advice with Afvinken telt als het doel off: asks at the first working set that reaches the top, so that the step heavier can come', () => {
    const top = [row(0, { reps: 11 }), row(1, { reps: 11 }), row(2), row(3)];
    expect(['r0', 'r1', 'r2', 'r3'].map((id) => asksReserve(ex(top), id, false))).toEqual([true, false, false, false]);
    const later = [row(0), row(1, { reps: 11 }), row(2, { reps: 11 }), row(3)];
    expect(['r0', 'r1', 'r2', 'r3'].map((id) => asksReserve(ex(later), id, false))).toEqual([false, true, false, false]);
    // With "Afvinken telt als het doel" on, a confirmed set counts (under a stricter rule: all sets at the top, or
    // twice in a row), so no question.
    expect(asksReserve(ex(top), 'r0', true)).toBe(false);
  });
  it('advice: first and last set on schema give no question', () => {
    expect(['r0', 'r1', 'r2', 'r3'].map((id) => asksReserve(ex(four()), id))).toEqual([false, false, false, false]);
  });
  it('advice: a hard set (1 in reserve or to failure) does give a question, also without Afvinken telt als het doel', () => {
    const hard = [row(0, { target: { weightKg: 60, repsLow: 9, repsHigh: 11, rir: 1 }, rir: 1 }), row(1), row(2), row(3, { target: { weightKg: 60, repsLow: 9, repsHigh: 11, rir: 0, failure: true }, rir: 0 })];
    expect(['r0', 'r1', 'r2', 'r3'].map((id) => asksReserve(ex(hard), id))).toEqual([true, false, false, true]);
  });
  it('advice: less than asked or well above the range asks on every set, also without Afvinken telt als het doel', () => {
    expect(asksReserve(ex(four({ reps: 8 })), 'r1')).toBe(true);
    expect(asksReserve(ex([row(0), row(1), row(2), row(3, { reps: 13 })]), 'r3')).toBe(true);
  });
  it('advice: a set with an own RIR or not yet ticked gives no question', () => {
    expect(asksReserve(ex(four({ reps: 8, rirAssumed: false })), 'r1')).toBe(false);
    expect(asksReserve(ex(four({ reps: 8, done: false })), 'r1')).toBe(false);
  });
});

describe('the log: what Forge asked, on every working set from Forge', () => {
  it('toStrengthData writes repsAsked and weightKgAsked next to rirAssumed', () => {
    const rows: WorkoutRow[] = [
      { id: 'a', kind: 'work', target: { weightKg: 60, repsLow: 9, repsHigh: 11, rir: 2 }, weightKg: 60, reps: 10, forgeReps: 10, rir: 2, rirAssumed: true, done: true },
      { id: 'b', kind: 'work', target: { weightKg: 60, repsLow: 9, repsHigh: 11, rir: 2 }, weightKg: 60, reps: 9, forgeReps: 10, rir: 1, rirAssumed: false, done: true },
    ];
    const data = toStrengthData([{ slot: 's', exerciseId: 'bench-press', name: 'Bankdrukken', known: true, rows, restSec: 120, timed: false }])!;
    expect(data[0].sets[0]).toMatchObject({ reps: 10, rirAssumed: true, repsAsked: 10, weightKgAsked: 60 });
    // Also stored for a set with its own RIR ("Hoe goed kent Forge je"), but then without `rirAssumed`.
    expect(data[0].sets[1]).toMatchObject({ repsAsked: 10, weightKgAsked: 60, rirAsked: 2 });
    expect(data[0].sets[1].rirAssumed).toBeUndefined();
  });
  it('the migration step keeps valid fields, drops a damaged field and leaves old logs', () => {
    const log = (sets: unknown[]): SessionLog => ({ id: 'x', templateId: 't', type: 'strength', completedDate: '2026-09-01', completedAt: '2026-09-01T18:00:00.000Z', variant: 'custom', durationMinutes: 50, source: 'manual', strengthData: [{ exerciseId: 'bench-press', exerciseName: 'Bankdrukken', sets: sets as SetLog[] }] });
    const old = log([{ reps: 10, weightKg: 60, rir: 2, rirAssumed: true }]);
    expect(migrateLogSetAsked(old)).toBe(old);
    const good = log([{ reps: 10, weightKg: 60, rir: 2, rirAssumed: true, repsAsked: 10, weightKgAsked: 60 }]);
    expect(migrateLogSetAsked(good)).toBe(good);
    const bad = migrateLogSetAsked(log([{ reps: 10, weightKg: 60, rir: 2, rirAssumed: true, repsAsked: 'tien', weightKgAsked: 60 }]));
    expect(bad.strengthData![0].sets[0]).toEqual({ reps: 10, weightKg: 60, rir: 2, rirAssumed: true, weightKgAsked: 60 });
    const loose = log([{ reps: 10, weightKg: 60, rir: 2, repsAsked: 10, rirAsked: 2 }]);
    expect(migrateLogSetAsked(loose)).toBe(loose);
    const badRir = migrateLogSetAsked(log([{ reps: 10, weightKg: 60, rir: 2, repsAsked: 10, rirAsked: 'twee' }]));
    expect(badRir.strengthData![0].sets[0]).toEqual({ reps: 10, weightKg: 60, rir: 2, repsAsked: 10 });
  });
});

describe('rule 3 stays the same with a next set with own RIR that also carries repsAsked', () => {
  it('then reads the range, not the asked number', () => {
    const first: SetLog = { reps: 10, weightKg: 60, rir: 2, rirAssumed: true, repsAsked: 10, weightKgAsked: 60, kind: 'work' };
    const next: SetLog = { reps: 8, weightKg: 60, rir: 2, repsAsked: 10, weightKgAsked: 60, rirAsked: 2, kind: 'work' };
    expect(confirmedAssumed(first, next, { rangeLow: 8 })).toBe(true);
  });
});
