import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../../data/exercises';
import type { ExercisePrescription, SessionLog } from '../../../models/training';
import type { ExerciseSetLog, SetLog } from '../../../models/sessionMeasures';
import {
  adjustFirstSet,
  CROSS_MAX_TOTAL,
  CROSS_PER_SET,
  CROSS_PER_SET_MAX,
  crossFatigue,
  crossHistory,
  crossLine,
  crossPoints,
  expectedHard,
  hardPlanned,
  hardSetsLogged,
  learnCross,
  normalBefore,
  setsBefore,
} from './forgeCrossFatigue';
import { muscleShare } from './muscleShare';
import { planWorkout, planExercise } from './forgeWorkout/planExercise';
import { planStateBefore, type PlanContext } from './forgeWorkout/planState';
import type { WorkoutExercise } from './forgeWorkout/workoutRow';
import { strengthFor, undoRaise } from './forgeReckon';
import { capSlots } from './forgeTimeCap';
import { DEFAULT_PROFILE } from '../program/strengthSettings/gymProfile';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import { expectedReps } from '../program/strengthModel/setEstimate';

// Made-up numbers.
const bench = exerciseById('bench-press')!;
const fly = exerciseById('pec-deck-fly')!;
const pushdown = exerciseById('triceps-pushdown')!;
const squat = exerciseById('back-squat')!;
const legPress = exerciseById('leg-press')!;

const set = (reps: number, weightKg: number, rir?: number, extra: Partial<SetLog> = {}): SetLog => ({ reps, weightKg, ...(rir !== undefined ? { rir } : {}), ...extra });
const entry = (exerciseId: string, exerciseName: string, sets: SetLog[]): ExerciseSetLog => ({ exerciseId, exerciseName, sets });
const log = (id: string, date: string, data: ExerciseSetLog[]): SessionLog => ({ id, templateId: 'tpl_x', type: 'strength', completedDate: date, completedAt: `${date}T18:00:00Z`, variant: 'full', durationMinutes: 60, source: 'manual', strengthData: data });
const benchSets = () => [set(8, 80, 2), set(8, 80, 2), set(7, 80, 2)];
const flySets = (rir: number | undefined = 2, extra: Partial<SetLog> = {}) => [set(12, 50, rir, extra), set(11, 50, rir, extra), set(10, 50, rir, extra)];
const DATES = ['2026-10-01', '2026-10-04', '2026-10-07', '2026-10-10'];
const TODAY = '2026-10-13';

const slot = (id: string, exerciseName: string, sets: number, reps: string, extra: Partial<ExercisePrescription> = {}): ExercisePrescription => ({ id, exerciseName, sets, reps, priority: 'core', ...extra });
const ctxOf = (logs: SessionLog[], over: Partial<PlanContext> = {}, settings = {}): PlanContext => ({ logs, templates: [], bodyKg: 80, settings: resolveStrengthSettings(settings), date: TODAY, modelOn: true, ...over });
const work = (e: WorkoutExercise) => e.rows.filter((r) => r.kind === 'work');
const plain = (e: WorkoutExercise) => e.rows.map((r) => [r.kind, r.weightKg, r.reps]);

describe('muscles and hard sets', () => {
  it('a shared main muscle counts 1, only an assisting muscle a half, otherwise nothing', () => {
    expect(muscleShare(squat, legPress)).toBe(1);
    expect(muscleShare(fly, bench)).toBe(1);
    expect(muscleShare(pushdown, bench)).toBe(0.5);
    expect(muscleShare(bench, pushdown)).toBe(0);
    expect(muscleShare(undefined, bench)).toBe(0);
    // An exercise without muscles needs an id of its own, because a known id reads the frozen list in
    // `loadMuscles.ts`.
    expect(muscleShare(bench, { ...bench, id: 'eigen-oefening', primary: [] })).toBe(0);
  });

  it('counts an own RIR up to and including 3, never a warm-up set, and does not know without RIR', () => {
    expect(hardSetsLogged([set(5, 40, undefined, { kind: 'warmup' }), set(8, 80, 3), set(8, 80, 4), set(6, 80, 0)], true)).toBe(2);
    expect(hardSetsLogged([set(8, 80, 2), set(8, 80)], true)).toBeUndefined();
  });

  it('a ticked set counts only if it is confirmed; an old log without asked number is unknown', () => {
    const asked = { rirAssumed: true as const, repsAsked: 8, weightKgAsked: 80 };
    expect(hardSetsLogged([set(8, 80, 2, asked), set(8, 80, 2, asked)], true)).toBe(2);
    expect(hardSetsLogged([set(8, 80, 2, asked)], false)).toBeUndefined();
    expect(hardSetsLogged([set(8, 80, 2, { rirAssumed: true })], true)).toBeUndefined();
    // Fewer than asked: not confirmed, so unknown.
    expect(hardSetsLogged([set(6, 80, 2, asked)], true)).toBeUndefined();
  });

  it('the prescription: to failure or at most 3 in reserve counts, a hold does not', () => {
    const r = (rir?: number, extra = {}) => ({ kind: 'work', target: { ...(rir !== undefined ? { rir } : {}), ...extra } });
    expect(hardPlanned([r(2), r(3), r(4), r(undefined), r(4, { failure: true }), r(1, { timedSec: 45 }), { kind: 'warmup', target: {} }])).toBe(4);
  });

  it('setsBefore: without muscle data nothing, an unknown set on the same muscles makes it unknown', () => {
    expect(setsBefore(bench, [{ exercise: fly, hard: 3 }, { exercise: pushdown, hard: 2 }, { exercise: squat, hard: 4 }])).toBe(4);
    expect(setsBefore(undefined, [{ exercise: fly, hard: 3 }])).toBeUndefined();
    expect(setsBefore(bench, [{ exercise: fly, hard: undefined }])).toBeUndefined();
    expect(setsBefore(bench, [{ exercise: squat, hard: undefined }])).toBe(0);
  });

  it('per log in the order of the log, also a log without strength data', () => {
    const logs = [log('a', DATES[0], [entry('pec-deck-fly', 'Pec Deck Fly', flySets()), entry('bench-press', 'Barbell Bench Press', benchSets())]), { ...log('b', DATES[1], []), strengthData: undefined }];
    const h = crossHistory(logs, true);
    expect(h.get('a')?.get('pec-deck-fly')).toBe(0);
    expect(h.get('a')?.get('bench-press')).toBe(3);
    expect(h.has('b')).toBe(false);
  });
});

describe('normal, learning and the factor', () => {
  it('normal is the median of the last known ones, with at least three', () => {
    expect(normalBefore([3, undefined, 3])).toBeUndefined();
    expect(normalBefore([0, 3, undefined, 3, 4])).toBe(3);
    expect(normalBefore([9, 9, 9, 0, 0, 0, 0, 0, 0])).toBe(0);
  });

  it('learning: too little or always the same number is the start value', () => {
    expect(learnCross([{ before: 0, drop: 0 }, { before: 3, drop: 0.1 }]).perSet).toBe(CROSS_PER_SET);
    expect(learnCross(Array.from({ length: 8 }, () => ({ before: 3, drop: 0.05 }))).perSet).toBe(CROSS_PER_SET);
  });

  it('learning: the slope, pulled to 2% and between 0 and 5%', () => {
    const pts = (slope: number) => Array.from({ length: 8 }, (_, i) => ({ before: i % 2 === 0 ? 0 : 4, drop: 0.01 + (i % 2 === 0 ? 0 : 4 * slope) }));
    const mild = learnCross(pts(0.03));
    expect(mild.perSet).toBeCloseTo((8 * 0.03 + 8 * CROSS_PER_SET) / 16, 9);
    expect(learnCross(pts(0.2)).perSet).toBe(CROSS_PER_SET_MAX);
    expect(learnCross(pts(-0.1)).perSet).toBe(0);
  });

  it('measuring points from your own trainings: only a first set with an own RIR, never a ticked one', () => {
    const days = Array.from({ length: 10 }, (_, i) => `2026-09-${String(i + 1).padStart(2, '0')}`);
    // In turn first (0 before it) and after 2 hard sets: then 3 reps fewer at 80 kg, over 3% per set.
    const sessions = days.map((date, i) => ({ date, before: i % 2 === 0 ? 0 : 2, sets: [set(i % 2 === 0 ? 8 : 5, 80, 2), set(7, 80, 2)] }));
    const pts = crossPoints(sessions, { exercise: bench, maxToFailure: 20 });
    expect(pts).toHaveLength(9);
    const learned = learnCross(pts);
    expect(learned.trainings).toBe(9);
    expect(learned.perSet).toBeGreaterThan(CROSS_PER_SET);
    expect(learned.perSet).toBeLessThanOrEqual(CROSS_PER_SET_MAX);
    const assumed = sessions.map((x) => ({ ...x, sets: [{ ...x.sets[0], rirAssumed: true as const }, x.sets[1]] }));
    expect(crossPoints(assumed, { exercise: bench, maxToFailure: 20 })).toHaveLength(0);
    const unknown = sessions.map((x) => ({ ...x, before: undefined }));
    expect(crossPoints(unknown, { exercise: bench, maxToFailure: 20 })).toHaveLength(0);
  });

  it('today counts what you logged at the earlier exercise, at most the prescription', () => {
    expect(expectedHard(3, [])).toBe(3);
    expect(expectedHard(3, [undefined, undefined])).toBe(3);
    expect(expectedHard(3, [0, 0, 0])).toBe(0);
    expect(expectedHard(3, [2, 2, 3])).toBe(2);
    expect(expectedHard(1, [3, 3, 3])).toBe(1);
  });

  it('a dead zone: less than one whole hard set more does nothing', () => {
    expect(crossFatigue(3.5, 3, CROSS_PER_SET)).toBeUndefined();
    expect(crossFatigue(4, 3, CROSS_PER_SET)?.factor).toBeCloseTo(0.98, 9);
  });

  it('only the difference counts, only downward, at most 10%', () => {
    expect(crossFatigue(3, 3, CROSS_PER_SET)).toBeUndefined();
    expect(crossFatigue(1, 3, CROSS_PER_SET)).toBeUndefined();
    expect(crossFatigue(5, 3, CROSS_PER_SET)?.factor).toBeCloseTo(0.96, 9);
    expect(crossFatigue(20, 0, CROSS_PER_SET)?.factor).toBeCloseTo(1 - CROSS_MAX_TOTAL, 9);
    expect(crossFatigue(undefined, 0, CROSS_PER_SET)).toBeUndefined();
    expect(crossFatigue(5, undefined, CROSS_PER_SET)).toBeUndefined();
  });

  it('the line: the dry fact first, je/jij, without dashes', () => {
    const c = crossFatigue(3, 1, CROSS_PER_SET)!;
    expect(crossLine(c, { lighter: true, fewerReps: 0 })).toBe('2 harde sets meer voor dezelfde spieren ervoor dan normaal, dus je eerste set iets lichter.');
    expect(crossLine(crossFatigue(1.5, 0.5, CROSS_PER_SET)!, { lighter: false, fewerReps: 1 })).toBe('1 harde set meer voor dezelfde spieren ervoor dan normaal, dus je eerste set een herhaling minder.');
    expect(crossLine(crossFatigue(1.5, 0, CROSS_PER_SET)!, { lighter: false, fewerReps: 2 })).toMatch(/^1,5 harde sets meer .* 2 herhalingen minder\.$/);
    expect(crossLine(c, { lighter: true, fewerReps: 0 })).not.toMatch(/[–—]/);
  });
});

describe('adjusting the first set', () => {
  const loadOf = (kg: number) => kg;
  const cands = [70, 72.5, 75, 77.5, 80, 82.5].map((k) => ({ externalKg: k, loadKg: k }));
  const strength = 80 * (1 + 10 / 30);

  it('if you still reach the bottom, only fewer reps', () => {
    const made = adjustFirstSet({ weightKg: 80, reps: 8, target: { repsLow: 5, repsHigh: 8, rir: 2 } }, strength, 0.96, loadOf, cands);
    expect(made).toEqual({ weightKg: 80, reps: expectedReps(strength * 0.96, 80, 2) });
    expect(made!.reps).toBeLessThan(8);
  });

  it('otherwise the heaviest lighter weight with which you reach the bottom', () => {
    const made = adjustFirstSet({ weightKg: 80, reps: 8, target: { repsLow: 7, repsHigh: 9, rir: 2 } }, strength, 0.94, loadOf, cands)!;
    expect(made.weightKg).toBeLessThan(80);
    expect(expectedReps(strength * 0.94, made.weightKg, 2)).toBeGreaterThanOrEqual(7);
    expect(expectedReps(strength * 0.94, made.weightKg + 2.5, 2)).toBeLessThan(7);
  });

  it('never heavier or more, and nothing for to failure or a hold', () => {
    expect(adjustFirstSet({ weightKg: 80, reps: 6, target: { repsLow: 6, repsHigh: 8, rir: 2 } }, strength, 0.99, loadOf, cands)).toBeUndefined();
    expect(adjustFirstSet({ weightKg: 80, reps: 8, target: { repsLow: 8, repsHigh: 8, rir: 0, failure: true } }, strength, 0.9, loadOf, cands)).toBeUndefined();
    expect(adjustFirstSet({ weightKg: 80, reps: 8, target: { repsLow: 8, repsHigh: 10, rir: 2, timedSec: 45 } }, strength, 0.9, loadOf, cands)).toBeUndefined();
    expect(adjustFirstSet({ weightKg: 80, reps: 8, target: { repsLow: 6, repsHigh: 8, rir: 2 } }, strength, 1, loadOf, cands)).toBeUndefined();
  });

  it('no lighter weight that fits: the bottom at this weight', () => {
    expect(adjustFirstSet({ weightKg: 80, reps: 8, target: { repsLow: 7, repsHigh: 9, rir: 2 } }, strength, 0.9, loadOf, [{ externalKg: 80, loadKg: 80 }])).toEqual({ weightKg: 80, reps: 7 });
  });
});

describe('in the prescription of Forge', () => {
  // Normal: bench press first. Today: three hard sets of pec deck before it.
  const benchFirst = DATES.map((d, i) => log(`l${i}`, d, [entry('bench-press', 'Barbell Bench Press', benchSets())]));
  const flyThenBench = DATES.map((d, i) => log(`l${i}`, d, [entry('pec-deck-fly', 'Pec Deck Fly', flySets()), entry('bench-press', 'Barbell Bench Press', benchSets())]));
  const today = [slot('a', 'Pec Deck Fly', 3, '10-12'), slot('b', 'Barbell Bench Press', 3, '6-8')];

  it('more hard sets before it than normal: the first set lighter, with the reason on the row', () => {
    const off = planWorkout(today, ctxOf(benchFirst, {}, { crossFatigue: false }))[1];
    const on = planWorkout(today, ctxOf(benchFirst))[1];
    expect(work(on)[0].weightKg!).toBeLessThan(work(off)[0].weightKg!);
    expect(work(on)[0].target.weightKg).toBe(work(on)[0].weightKg);
    expect(work(on)[0].forgeReps).toBe(work(on)[0].reps);
    expect(on.reason).toMatch(/^3 harde sets meer voor dezelfde spieren ervoor dan normaal, dus je eerste set iets lichter\./);
    expect(off.reason ?? '').not.toMatch(/dezelfde spieren/);
    // A later set is never heavier than the first.
    for (const r of work(on)) expect(r.weightKg!).toBeLessThanOrEqual(work(on)[0].weightKg!);
    // During the training Forge uses the adjusted strength: 3 sets more, 2% per set.
    expect(on.strengthKg!).toBeCloseTo(off.strengthKg! * (1 - 3 * CROSS_PER_SET), 6);
    const ctx = { profile: DEFAULT_PROFILE, workSets: 'descending' as const, bodyKg: 80, on: true };
    expect(strengthFor(on, work(on)[0].id, ctx)).toBeCloseTo(on.strengthKg!, 6);
  });

  it('a first set made lighter is not called the same weight or a step heavier beside it', () => {
    const on = planWorkout(today, ctxOf(benchFirst))[1];
    expect(on.reason).not.toMatch(/[Zz]elfde gewicht|zwaarder|erbij/);
  });

  it('on tired legs a first set made lighter does not say the weight stays equal', () => {
    const logs = DATES.map((d, i) => log(`l${i}`, d, [entry('back-squat', 'Barbell Back Squat', [set(6, 80, 0), set(6, 80, 0)])]));
    const slots = [slot('a', 'Leg Extension', 3, '10-12'), slot('b', 'Barbell Back Squat', 2, '8-12')];
    const on = planWorkout(slots, ctxOf(logs, { sore: { injuries: [], checkIns: [{ date: TODAY, legs: 'spierpijn' }] } }))[1];
    expect(work(on)[0].weightKg!).toBeLessThan(80);
    expect(on.reason).toMatch(/je eerste set iets lichter/);
    expect(on.reason).not.toMatch(/blijft gelijk/);
  });

  it('a step up that this fatigue takes away again is not announced as one', () => {
    const on = planWorkout([today[0], slot('b', 'Barbell Bench Press', 3, '7-8')], ctxOf(benchFirst))[1];
    const last = Math.max(...benchSets().map((s) => s.weightKg ?? 0));
    expect(work(on)[0].weightKg!).toBeLessThanOrEqual(last);
    expect(on.raise!.line).toMatch(/je eerste set iets lichter/);
    expect(on.raise!.line).not.toMatch(/erbij/);
  });

  it('no later set asks more reps than the first at the same weight, also with a program and after Terugzetten', () => {
    const program = { setTargets: Array.from({ length: 3 }, () => ({ repsLow: 6, repsHigh: 10, rir: 2 })) };
    const cases = [today[1], slot('b', 'Barbell Bench Press', 3, '6-10', program), slot('b', 'Barbell Bench Press', 3, '7-8')];
    for (const s of cases) {
      const on = planWorkout([today[0], s], ctxOf(benchFirst))[1];
      for (const ex of on.raise ? [on, undoRaise(on)] : [on]) {
        const [first, ...later] = work(ex);
        for (const r of later) if (r.weightKg! >= first.weightKg!) expect(r.reps!).toBeLessThanOrEqual(first.reps!);
      }
    }
  });

  it('the same order as always: difference zero, nothing adjusted', () => {
    const off = planWorkout(today, ctxOf(flyThenBench, {}, { crossFatigue: false }));
    const on = planWorkout(today, ctxOf(flyThenBench));
    expect(on.map(plain)).toEqual(off.map(plain));
    expect(on[1].reason).toBe(off[1].reason);
    expect(on[1].strengthKg).toBe(off[1].strengthKg);
  });

  it('the same order with logged RIR 4 or one set fewer on the earlier exercise: nothing adjusted', () => {
    for (const sets of [flySets(4), flySets().slice(0, 2)]) {
      const history = DATES.map((d, i) => log(`l${i}`, d, [entry('pec-deck-fly', 'Pec Deck Fly', sets), entry('bench-press', 'Barbell Bench Press', benchSets())]));
      const on = planWorkout(today, ctxOf(history));
      const off = planWorkout(today, ctxOf(history, {}, { crossFatigue: false }));
      expect(on.map(plain)).toEqual(off.map(plain));
      expect(on[1].reason).toBe(off[1].reason);
      expect(on[1].strengthKg).toBe(off[1].strengthKg);
    }
  });

  it('Terugzetten after a step up keeps the adjustment: later sets not heavier, the sentence stays', () => {
    // Range 7 to 8: last time 8 with 2 left is the top, so "Forge rekent mee" takes a step up.
    const raised = [today[0], slot('b', 'Barbell Bench Press', 3, '7-8')];
    const on = planWorkout(raised, ctxOf(benchFirst))[1];
    expect(on.raise).toBeDefined();
    expect(on.reason).toMatch(/^3 harde sets meer/);
    const back = undoRaise(on);
    const w = work(back);
    for (const r of w) expect(r.weightKg!).toBeLessThanOrEqual(w[0].weightKg!);
    expect(back.reason).toMatch(/dezelfde spieren ervoor dan normaal/);
    const backOff = undoRaise(planWorkout(raised, ctxOf(benchFirst, {}, { crossFatigue: false }))[1]);
    expect(w[0].weightKg!).toBeLessThan(work(backOff)[0].weightKg!);
  });

  it('nothing to do on the first set (to failure): the strength stays the same too, no silent adjustment', () => {
    const failing = [today[0], slot('b', 'Barbell Bench Press', 3, '6-8', { setTargets: [{ repsLow: 6, repsHigh: 8, rir: 0, failure: true }, { repsLow: 6, repsHigh: 8, rir: 2 }, { repsLow: 6, repsHigh: 8, rir: 2 }] })];
    const on = planWorkout(failing, ctxOf(benchFirst, {}, { noSpotter: false }))[1];
    const off = planWorkout(failing, ctxOf(benchFirst, {}, { noSpotter: false, crossFatigue: false }))[1];
    expect(on.strengthKg).toBe(off.strengthKg);
    expect(on.reason).toBe(off.reason);
  });

  it('fewer hard sets before it than normal: never heavier', () => {
    const on = planWorkout([slot('b', 'Barbell Bench Press', 3, '6-8')], ctxOf(flyThenBench));
    const off = planWorkout([slot('b', 'Barbell Bench Press', 3, '6-8')], ctxOf(flyThenBench, {}, { crossFatigue: false }));
    expect(on.map(plain)).toEqual(off.map(plain));
  });

  it('too few trainings: say nothing', () => {
    const two = benchFirst.slice(0, 2);
    const on = planWorkout(today, ctxOf(two));
    const off = planWorkout(today, ctxOf(two, {}, { crossFatigue: false }));
    expect(on.map(plain)).toEqual(off.map(plain));
    expect(on[1].reason).toBe(off[1].reason);
  });

  it('an old back-up without RIR or without asked number on the earlier exercise: unknown, nothing adjusted', () => {
    for (const sets of [flySets(undefined), flySets(2, { rirAssumed: true })]) {
      const old = DATES.map((d, i) => log(`l${i}`, d, [entry('pec-deck-fly', 'Pec Deck Fly', sets), entry('bench-press', 'Barbell Bench Press', benchSets())]));
      const on = planWorkout([slot('b', 'Barbell Bench Press', 3, '6-8')], ctxOf(old));
      const off = planWorkout([slot('b', 'Barbell Bench Press', 3, '6-8')], ctxOf(old, {}, { crossFatigue: false }));
      expect(on.map(plain)).toEqual(off.map(plain));
    }
  });

  it('an exercise without muscle data: nothing adjusted', () => {
    const odd = DATES.map((d, i) => log(`l${i}`, d, [entry('x', 'Mysterie Duwer', benchSets())]));
    const plan = [slot('a', 'Pec Deck Fly', 3, '10-12'), slot('x', 'Mysterie Duwer', 3, '6-8')];
    const on = planWorkout(plan, ctxOf(odd));
    const off = planWorkout(plan, ctxOf(odd, {}, { crossFatigue: false }));
    expect(on.map(plain)).toEqual(off.map(plain));
    expect(on[1].reason).toBe(off[1].reason);
  });

  it('off, or without the model: exactly as before', () => {
    const off = planWorkout(today, ctxOf(benchFirst, {}, { crossFatigue: false }));
    expect(off[1].reason ?? '').not.toMatch(/dezelfde spieren/);
    const noModel = planWorkout(today, ctxOf(benchFirst, { modelOn: false }));
    expect(noModel[1].reason).toBeUndefined();
  });

  it('Vast instead of Geleerd: the same 2% per set', () => {
    const fixed = planWorkout(today, ctxOf(benchFirst, {}, { fatigue: 'fixed' }))[1];
    const off = planWorkout(today, ctxOf(benchFirst, {}, { crossFatigue: false }))[1];
    expect(fixed.strengthKg!).toBeCloseTo(off.strengthKg! * (1 - 3 * CROSS_PER_SET), 6);
  });

  it('swapping in the middle of the training counts the exercises before it', () => {
    const ctx = ctxOf(benchFirst);
    const workout = planWorkout(today, ctx);
    const state = planStateBefore(ctx, workout, 'b');
    const swapped = planExercise(today[1], ctx, state, bench);
    expect(swapped.reason).toMatch(/^3 harde sets meer voor dezelfde spieren/);
  });

  it('the time limit: a dropped exercise does not count', () => {
    const withExtra = [{ ...today[0], priority: 'optional' as const }, today[1]];
    const capped = capSlots({ slots: withExtra, fullMinutes: 60, cap: 1 });
    expect(capped.slots.map((s) => s.id)).toEqual(['b']);
    const on = planWorkout(capped.slots, ctxOf(benchFirst));
    const off = planWorkout(capped.slots, ctxOf(benchFirst, {}, { crossFatigue: false }));
    expect(on.map(plain)).toEqual(off.map(plain));
    // One set off the extra exercise counts as one set fewer.
    const trimmed = [{ ...withExtra[0], sets: 2 }, today[1]];
    expect(planWorkout(trimmed, ctxOf(benchFirst))[1].reason).toMatch(/^2 harde sets meer/);
  });

  it('Lichter keeps working: the line of Lichter is first, the adjustment after it', () => {
    const legFirst = DATES.map((d, i) => log(`l${i}`, d, [entry('leg-press', 'Pin-Loaded Leg Press', [set(10, 120, 2), set(10, 120, 2), set(9, 120, 2)])]));
    const plan = [slot('a', 'Barbell Back Squat', 3, '6-8', { targetWeightKg: 80 }), slot('b', 'Pin-Loaded Leg Press', 3, '8-10')];
    const eased = planWorkout(plan, ctxOf(legFirst, { ease: { how: 'standaard', because: 'spierpijn' } }));
    const easedOff = planWorkout(plan, ctxOf(legFirst, { ease: { how: 'standaard', because: 'spierpijn' } }, { crossFatigue: false }));
    expect(eased[1].reason).toMatch(/^Lichter door spierpijn.*dezelfde spieren ervoor dan normaal/);
    expect(easedOff[1].reason).toMatch(/^Lichter door spierpijn/);
    expect(work(eased[1])[0].weightKg!).toBeLessThanOrEqual(work(easedOff[1])[0].weightKg!);
    expect(work(eased[1]).length).toBe(work(easedOff[1]).length);
  });
});
