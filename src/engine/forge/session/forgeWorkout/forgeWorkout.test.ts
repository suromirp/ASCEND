import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../../data/defaultProgram';
import { EXERCISES, exerciseById } from '../../../../data/exercises';
import { FAMILY_ONLY } from '../../../../data/exerciseFamilies';
import { LADDER_PLACE, SKILL_LADDERS } from '../../../../data/skillLadders';
import type { ExercisePrescription } from '../../../../models/training';
import { MUSCLE_GROUPS } from '../../../../models/exercise';
import { servesMuscle } from '../../muscles/muscleVolume';
import { demoStrengthLogs, demoWeights } from '../../../../test/fixtures/strengthLogs';
import { addRow, removeLastRow, tickAllRows, tickRow, updateRow, warmupWeightFor } from './tickRow';
import { estimatedRest, formatClock, restFor } from './workoutRest';
import { hardestLegRir, toStrengthData } from './workoutLog';
import { legsTiredAt } from '../../program/strengthHistory';
import { legDayLine } from './legDayLine';
import { fatigueWord, legFatigueOn } from '../../../body/legFatigue';
import { nextLoad, plateList, plateLoad, plateSteps } from './plateLoad';
import { parseReps, progress, type WorkoutExercise } from './workoutRow';
import { planWorkout } from './planExercise';
import { previousFor, previousText, targetText } from './rowText';
import { swapGroups, swapOptions, swapScore } from './exerciseSwap';
import type { PlanContext } from './planState';
import { resolveStrengthSettings } from '../../program/strengthSettings/strengthSettings';
import { isWorkSet } from '../workSets';

const { templates, program } = buildDefaultProgramData();
const settings = resolveStrengthSettings(undefined);
const profile = settings.profile;
const logs = demoStrengthLogs();
const BODY = demoWeights[0].kg;

const ctx = (over: Partial<PlanContext> = {}): PlanContext => ({ logs, templates, program, bodyKg: BODY, settings, date: '2026-10-22', modelOn: true, ...over });
const slot = (id: string, exerciseName: string, sets: number, reps: string, extra: Partial<ExercisePrescription> = {}): ExercisePrescription => ({ id, exerciseName, sets, reps, priority: 'core', ...extra });

describe('parseReps', () => {
  it('reads ranges, one number, per leg and time', () => {
    expect(parseReps('6-8')).toEqual({ repsLow: 6, repsHigh: 8 });
    expect(parseReps('10 per been')).toEqual({ repsLow: 10, repsHigh: 10 });
    expect(parseReps('8-10 per been')).toEqual({ repsLow: 8, repsHigh: 10 });
    expect(parseReps('11 tot 13')).toEqual({ repsLow: 11, repsHigh: 13 });
    expect(parseReps('45s')).toEqual({ repsLow: 45, repsHigh: 45, timedSec: 45 });
    expect(parseReps('geen')).toBeUndefined();
  });
});

describe('rusttijd', () => {
  it('heavier and compound longer, small shorter', () => {
    expect(estimatedRest(exerciseById('back-squat'))).toBe(180);
    expect(estimatedRest(exerciseById('back-squat'), 5)).toBe(180);
    expect(estimatedRest(exerciseById('overhead-press'), 10)).toBe(120);
    expect(estimatedRest(exerciseById('leg-press'), 10)).toBe(120);
    expect(estimatedRest(exerciseById('leg-press'), 6)).toBe(150);
    expect(estimatedRest(exerciseById('lateral-raise'))).toBe(90);
    expect(estimatedRest(undefined, 12)).toBe(90);
    expect(estimatedRest(undefined, 6)).toBe(120);
  });
  it('your own rest time per exercise wins', () => {
    expect(restFor('back-squat', exerciseById('back-squat'), 5, { 'back-squat': 240 })).toBe(240);
  });
  it('writes a clock', () => {
    expect(formatClock(150)).toBe('2:30');
    expect(formatClock(59)).toBe('0:59');
    expect(formatClock(-3)).toBe('0:00');
  });
});

describe('planWorkout', () => {
  it('with history: warm-up sets from Forge, then the working sets with the prescription and a reason', () => {
    const [squat] = planWorkout([slot('ex8', 'Barbell Back Squat', 4, '5-8')], ctx());
    expect(squat.exerciseId).toBe('back-squat');
    expect(squat.name).toBe('Barbell Back Squat');
    expect(squat.reason).toBeTruthy();
    const warm = squat.rows.filter((r) => r.kind === 'warmup');
    const work = squat.rows.filter((r) => r.kind === 'work');
    expect(warm.length).toBeGreaterThan(0);
    expect(work).toHaveLength(4);
    // Everything is filled in already, so ticking is enough.
    for (const r of squat.rows) {
      expect(r.weightKg).toBeDefined();
      expect(r.reps).toBeGreaterThan(0);
      expect(r.done).toBe(false);
    }
    // The RIR starts empty; the aim is only there as a hint.
    expect(work[0].rir).toBeUndefined();
    expect(work[0].target.rir).toBeDefined();
    // The warm-up sets are below the first work weight.
    expect(Math.max(...warm.map((r) => r.weightKg!))).toBeLessThan(work[0].weightKg!);
    expect(squat.previous?.length).toBeGreaterThan(0);
    expect(squat.restSec).toBe(180);
  });

  it('without history: the template, with 2 in reserve, no warm-up sets', () => {
    const [ex] = planWorkout([slot('ex5', 'Lateral raises', 3, '12-15')], ctx());
    expect(ex.rows).toHaveLength(3);
    expect(ex.rows.every((r) => r.kind === 'work' && r.target.repsLow === 12 && r.target.repsHigh === 15 && r.rir === undefined && r.target.rir === 2 && r.reps === 14)).toBe(true);
    expect(ex.reason).toBeUndefined();
  });

  it('with Forge off: only the template also with history, but the last time is there', () => {
    const [squat] = planWorkout([slot('ex8', 'Barbell Back Squat', 3, '5-8')], ctx({ modelOn: false }));
    expect(squat.reason).toBeUndefined();
    expect(squat.rows.every((r) => r.kind === 'work')).toBe(true);
    expect(squat.rows[0].weightKg).toBeGreaterThan(0);
    expect(squat.previous?.length).toBeGreaterThan(0);
  });

  it('a timed exercise gets rows without kg and reps', () => {
    const [core] = planWorkout([slot('ex13', 'Core', 3, '45s')], ctx());
    expect(core.timed).toBe(true);
    expect(targetText(core.rows[0])).toBe('45 sec');
  });

  it('an RPE in the template becomes reps in reserve', () => {
    const [ex] = planWorkout([slot('x', 'Onbekende oefening', 2, '8', { rpe: 8 })], ctx());
    expect(ex.known).toBe(false);
    expect(ex.rows[0].target.rir).toBe(2);
    expect(ex.exerciseId).toBe('x');
  });
});

describe('ticking and the rest timer', () => {
  const plan = (): WorkoutExercise[] => planWorkout([slot('ex8', 'Barbell Back Squat', 3, '5-8'), slot('ex5', 'Lateral raises', 1, '12-15')], ctx());

  it('after a warm-up set that is not the last no rest, after the last warm-up set there is', () => {
    const w = plan();
    const warm = w[0].rows.filter((r) => r.kind === 'warmup');
    expect(warm.length).toBeGreaterThanOrEqual(2);
    const first = tickRow(w, 'ex8', warm[0].id);
    expect(first.restSec).toBeUndefined();
    const last = tickRow(first.workout, 'ex8', warm[warm.length - 1].id);
    expect(last.restSec).toBe(90);
  });

  it('after a working set rest, unticking starts nothing', () => {
    const w = plan();
    const row = w[0].rows.find((r) => r.kind === 'work')!;
    const on = tickRow(w, 'ex8', row.id);
    expect(on.restSec).toBe(180);
    expect(on.workout[0].rows.find((r) => r.id === row.id)!.done).toBe(true);
    const off = tickRow(on.workout, 'ex8', row.id);
    expect(off.restSec).toBeUndefined();
  });

  it('the box above the column ticks all sets at once, and off again', () => {
    const w = plan();
    const all = tickAllRows(w, 'ex8');
    expect(all.workout[0].rows.every((r) => r.done && r.reps !== undefined)).toBe(true);
    expect(all.restSec).toBe(180);
    const off = tickAllRows(all.workout, 'ex8');
    expect(off.workout[0].rows.every((r) => !r.done)).toBe(true);
    expect(off.restSec).toBeUndefined();
  });

  it('after the very last set of the training no rest', () => {
    let w = plan();
    for (const ex of w) for (const r of ex.rows.slice(0, -1)) w = tickRow(w, ex.slot, r.id).workout;
    w = tickRow(w, 'ex8', w[0].rows.at(-1)!.id).workout;
    const last = tickRow(w, 'ex5', w[1].rows.at(-1)!.id);
    expect(last.restSec).toBeUndefined();
  });

  it('ticking fills empty fields with the prescription', () => {
    const w = plan();
    const row = w[1].rows[0];
    const cleared = w.map((e) => (e.slot === 'ex5' ? updateRow(e, row.id, { reps: undefined, rir: undefined }) : e));
    const r = tickRow(cleared, 'ex5', row.id).workout[1].rows[0];
    expect(r.reps).toBe(14);
    // Not filled in yourself: the aim, with its mark.
    expect(r.rir).toBe(2);
    expect(r.rirAssumed).toBe(true);
  });

  it('an RIR you filled in yourself is measured, also when it equals the goal', () => {
    const w = plan();
    const row = w[1].rows[0];
    const mine = w.map((e) => (e.slot === 'ex5' ? updateRow(e, row.id, { rir: 2 }) : e));
    const r = tickRow(mine, 'ex5', row.id).workout[1].rows[0];
    expect(r.rir).toBe(2);
    expect(r.rirAssumed).toBeFalsy();
  });

  it('with "Met het doel" the goal is in it and an untouched set keeps the mark', () => {
    const [ex] = planWorkout([slot('ex5', 'Lateral raises', 2, '12-15')], ctx({ settings: resolveStrengthSettings({ rirPrefill: 'target' }) }));
    expect(ex.rows.every((r) => r.rir === 2 && r.rirAssumed === true)).toBe(true);
    const touched = updateRow(ex, ex.rows[0].id, { rir: 1 });
    expect(touched.rows[0]).toMatchObject({ rir: 1, rirAssumed: false });
    const done = tickRow([touched], 'ex5', ex.rows[0].id).workout[0];
    const done2 = tickRow([done], 'ex5', ex.rows[1].id).workout[0];
    expect(toStrengthData([done2])![0].sets).toMatchObject([{ rir: 1 }, { rir: 2, rirAssumed: true }]);
    expect(toStrengthData([done2])![0].sets[0].rirAssumed).toBeUndefined();
  });

  it('progress counts the working sets', () => {
    let w = plan();
    expect(progress(w)).toEqual({ done: 0, total: 4 });
    w = tickRow(w, 'ex5', w[1].rows[0].id).workout;
    // a warm-up set does not count
    w = tickRow(w, 'ex8', w[0].rows[0].id).workout;
    expect(progress(w)).toEqual({ done: 1, total: 4 });
  });
});

describe('adding and removing sets', () => {
  const [ex] = planWorkout([slot('ex8', 'Barbell Back Squat', 3, '5-8')], ctx());
  it('a working set comes at the end as a copy of the last', () => {
    const more = addRow(ex, 'work');
    expect(more.rows).toHaveLength(ex.rows.length + 1);
    const added = more.rows.at(-1)!;
    expect(added.kind).toBe('work');
    expect(added.rir).toBeUndefined();
    expect(added.weightKg).toBe(ex.rows.at(-1)!.weightKg);
    expect(added.done).toBe(false);
  });
  it('a warm-up set comes before the working sets', () => {
    const more = addRow(ex, 'warmup');
    const firstWork = more.rows.findIndex((r) => r.kind === 'work');
    expect(more.rows[firstWork - 1].kind).toBe('warmup');
    expect(more.rows.filter((r) => r.kind === 'warmup')).toHaveLength(ex.rows.filter((r) => r.kind === 'warmup').length + 1);
  });
  it('a warm-up set you add is lighter than the working set, also at 2,5 or 5 kg', () => {
    for (const kg of [1, 2.5, 4, 5, 7.5, 10, 60]) {
      const w = warmupWeightFor(kg);
      expect(w, `${kg} kg`).toBeDefined();
      expect(w!).toBeLessThan(kg);
    }
    expect(warmupWeightFor(2.5)).toBe(1.25);
    expect(warmupWeightFor(60)).toBe(30);
    const light = { ...ex, rows: ex.rows.filter((r) => r.kind === 'work').map((r) => ({ ...r, weightKg: 2.5 })) };
    const more = addRow(light, 'warmup');
    expect(more.rows[0].weightKg).toBeLessThan(2.5);
  });
  it('removing takes the last set that is not done yet', () => {
    const lastId = ex.rows.at(-1)!.id;
    const ticked = { ...ex, rows: ex.rows.map((r) => (r.id === lastId ? { ...r, done: true } : r)) };
    const less = removeLastRow(ticked);
    expect(less.rows.some((r) => r.id === lastId)).toBe(true);
    expect(less.rows).toHaveLength(ex.rows.length - 1);
  });
});

describe('opslaan', () => {
  it('only ticked rows, with kind, kg, reps and RIR', () => {
    let w = planWorkout([slot('ex8', 'Barbell Back Squat', 2, '5-8'), slot('ex13', 'Core', 2, '45s')], ctx());
    expect(toStrengthData(w)).toBeUndefined();
    const warm = w[0].rows.find((r) => r.kind === 'warmup')!;
    let work = w[0].rows.find((r) => r.kind === 'work')!;
    w = tickRow(w, 'ex8', warm.id).workout;
    w = tickRow(w, 'ex8', work.id).workout;
    work = w[0].rows.find((r) => r.id === work.id)!;
    w = tickRow(w, 'ex13', w[1].rows[0].id).workout;
    const data = toStrengthData(w)!;
    expect(data).toHaveLength(1);
    expect(data[0]).toMatchObject({ exerciseId: 'back-squat', exerciseName: 'Barbell Back Squat' });
    expect(data[0].sets).toHaveLength(2);
    expect(data[0].sets[0]).toMatchObject({ kind: 'warmup', weightKg: warm.weightKg, reps: warm.reps });
    expect(data[0].sets[0].rir).toBeUndefined();
    expect(data[0].sets[1]).toMatchObject({ kind: 'work', weightKg: work.weightKg, reps: work.reps, rir: work.rir, rirAssumed: true });
    // The warm-up set does not count as work (`isWorkSet`), the work set does.
    expect(data[0].sets.filter(isWorkSet)).toHaveLength(1);
    expect(hardestLegRir(w)).toBe(work.rir);
  });
});

describe('last time', () => {
  it('puts the set of last time in the same place', () => {
    const [ex] = planWorkout([slot('ex8', 'Barbell Back Squat', 3, '5-8')], ctx({ modelOn: false }));
    const prev = previousFor(ex, ex.rows[0]);
    expect(prev).toBeDefined();
    expect(previousText(prev)).toMatch(/kg × \d+$/);
  });
});

describe('schijven', () => {
  it('after warm-up sets you just load the bar: heaviest plates, no stack of small ones', () => {
    const row = exerciseById('bench-press');
    const ex = { slot: 'b', exerciseId: 'bench-press', name: 'Barbell Bench Press', known: true, restSec: 180, timed: false,
      rows: [22.5, 32.5, 45, 62.5].map((kg, i) => ({ id: `r${i}`, kind: (i < 3 ? 'warmup' : 'work') as 'warmup' | 'work', target: { weightKg: kg, repsLow: 8, repsHigh: 8 }, weightKg: kg, reps: 8, done: false })) };
    const steps = plateSteps(ex, profile);
    expect(steps[3]!.perSide).toEqual(plateLoad(62.5, row, profile)!.perSide);
  });

  it('bar 20 and 13,75 per side is 10, 2,5 and 1,25', () => {
    const load = plateLoad(47.5, exerciseById('barbell-row'), profile)!;
    expect(load.barKg).toBe(20);
    expect(load.perSide).toEqual([10, 2.5, 1.25]);
    expect(load.shortKg).toBe(0);
    expect(plateList(load.perSide)).toBe('1 × 10, 1 × 2,5, 1 × 1,25');
  });
  it('from 47,5 to 45 one 1,25 comes off per side, to 42,5 the 2,5 comes off and a 1,25 goes on', () => {
    const row = exerciseById('barbell-row');
    const a = nextLoad(undefined, 47.5, row, profile)!;
    const b = nextLoad(a, 45, row, profile)!;
    expect(b.remove).toEqual([1.25]);
    expect(b.add).toEqual([]);
    const c = nextLoad(b, 42.5, row, profile)!;
    expect(c.remove).toEqual([2.5]);
    expect(c.add).toEqual([1.25]);
    expect(c.perSide).toEqual([10, 1.25]);
  });
  it('a stack keeps the heavy ones inside: from 22,5 to 35 not a 5 on a 1,25', () => {
    const row = exerciseById('barbell-row');
    const a = nextLoad(undefined, 22.5, row, profile)!;
    const b = nextLoad(a, 35, row, profile)!;
    expect(b.perSide).toEqual([5, 2.5]);
    expect(b.remove).toEqual([1.25]);
  });
  it('what the plates cannot make is stated', () => {
    const load = plateLoad(21, exerciseById('back-squat'), profile)!;
    expect(load.perSide).toEqual([]);
    expect(load.shortKg).toBe(0.5);
  });
  it('an impossible or absurd weight calculates at once, also for a whole exercise', () => {
    const squat = exerciseById('back-squat');
    const start = performance.now();
    const odd = plateLoad(61.3, squat, profile)!;
    expect(odd.shortKg).toBeGreaterThan(0);
    expect(odd.shortKg).toBeLessThan(Math.min(...profile.platesKg));
    const huge = plateLoad(2000.5, squat, profile)!;
    expect(huge.perSide.reduce((n, p) => n + p, 0)).toBeLessThanOrEqual(500);
    const [ex] = planWorkout([slot('ex8', 'Barbell Back Squat', 3, '5-8')], ctx());
    plateSteps({ ...ex, rows: ex.rows.map((r) => ({ ...r, weightKg: 999.9 })) }, profile);
    expect(performance.now() - start).toBeLessThan(200);
  });
  it('only for a barbell or a plate-loaded machine', () => {
    expect(plateLoad(40, exerciseById('lat-pulldown'), profile)).toBeUndefined();
    expect(plateLoad(100, exerciseById('leg-press-plates'), profile)!.barKg).toBe(0);
  });
  it('per row in order, with the bar of the first working weight', () => {
    const [ex] = planWorkout([slot('ex8', 'Barbell Back Squat', 3, '5-8')], ctx());
    const steps = plateSteps(ex, profile);
    expect(steps).toHaveLength(ex.rows.length);
    expect(steps.every((s) => s === undefined || s.barKg === steps.find(Boolean)!.barKg)).toBe(true);
  });
});

describe('ruilen', () => {
  it('same muscles, the movement first, never itself', () => {
    const options = swapOptions(exerciseById('barbell-row'), profile);
    expect(options.length).toBeGreaterThan(2);
    expect(options.map((e) => e.id)).not.toContain('barbell-row');
    expect(options[0].pattern).toBe('pull_horizontal');
    for (const e of options) expect(e.primary.some((m) => ['lats', 'upper_back'].includes(m))).toBe(true);
  });
  it('without a barbell in your gym no barbell exercise, and nothing already in the training', () => {
    const options = swapOptions(exerciseById('dumbbell-row'), { ...profile, barsKg: [] }, ['seated-cable-row']);
    expect(options.every((e) => e.resistance !== 'barbell')).toBe(true);
    expect(options.map((e) => e.id)).not.toContain('seated-cable-row');
  });
  it('an exercise the list does not know has no swap options', () => {
    expect(swapOptions(undefined, profile)).toEqual([]);
  });
  it("with equal score in the group Zelfde spier, anders an exercise that serves a muscle with too few sets goes first, never above a better one", () => {
    const serves = (e: { primary: string[]; secondary: string[] }) => [...e.primary, ...e.secondary].includes('calves');
    for (const id of ['bulgarian-split-squat', 'walking-lunge', 'goblet-squat', 'step-down', 'back-squat', 'leg-press']) {
      const current = exerciseById(id)!;
      const plain = swapGroups(current, profile, [], 50).other;
      const preferred = swapGroups(current, profile, [], 50, ['calves']).other;
      // The same choices, only in another order.
      expect([...preferred].map((e) => e.id).sort()).toEqual(plain.map((e) => e.id).sort());
      for (let i = 1; i < preferred.length; i++) {
        const a = preferred[i - 1];
        const b = preferred[i];
        expect(swapScore(current, a)).toBeGreaterThanOrEqual(swapScore(current, b));
        if (swapScore(current, a) === swapScore(current, b)) expect(serves(a) || !serves(b)).toBe(true);
      }
    }
    // In at least one case the order really changes. With the glutes, because the calves only help lightly here
    // (0.25) and so do not count as served.
    const changed = ['bulgarian-split-squat', 'walking-lunge', 'goblet-squat', 'step-down', 'back-squat', 'leg-press'].some((id) => {
      const current = exerciseById(id)!;
      return swapGroups(current, profile, [], 50).other.map((e) => e.id).join() !== swapGroups(current, profile, [], 50, ['glutes']).other.map((e) => e.id).join();
    });
    expect(changed).toBe(true);
  });
  it('Barbell Bench Press: Dumbbell Bench Press is the first real substitute and Dips is not in that group', () => {
    const g = swapGroups(exerciseById('bench-press'), profile);
    expect(g.same[0].exercise.id).toBe('dumbbell-bench-press');
    expect(g.same[0].reason).toBe('Zelfde beweging en spieren, met dumbbells.');
    expect(g.same.map((s) => s.exercise.id)).not.toContain('dip');
    expect(g.same.map((s) => s.exercise.id)).not.toContain('push-up');
    // The incline presses share chest, front delts and triceps with the same weights, so they fill the short list
    // before dips and push-ups. In the full list those are there.
    expect(swapGroups(exerciseById('bench-press'), profile, [], 50).other.map((e) => e.id)).toEqual(expect.arrayContaining(['dip', 'push-up']));
    expect(swapOptions(exerciseById('bench-press'), profile).slice(0, g.same.length).map((e) => e.id)).toEqual(g.same.map((s) => s.exercise.id));
  });
  it('Barbell Bench Press: the short list also offers incline bench press and close grip', () => {
    const g = swapGroups(exerciseById('bench-press'), profile);
    const ids = [...g.same.map((s) => s.exercise.id), ...g.other.map((e) => e.id)];
    expect(ids).toEqual(expect.arrayContaining(['incline-bench-press', 'close-grip-bench-press']));
    expect(g.same.find((s) => s.exercise.id === 'close-grip-bench-press')?.reason).toBe('Zelfde beweging en spieren, met een smalle greep.');
  });
  it('Dips only has its own variants of the ladder as real substitute', () => {
    const g = swapGroups(exerciseById('dip'), profile);
    expect(g.same.map((s) => s.exercise.id)).toEqual(['negative-dip', 'weighted-dip']);
    expect(g.other.length).toBeGreaterThan(0);
  });
  it('a ladder step from FAMILY_ONLY is never in Zelfde spier, anders', () => {
    for (const ex of EXERCISES) {
      for (const e of swapGroups(ex, profile, [], 50).other) expect(FAMILY_ONLY.has(e.id), `${ex.id}: ${e.id}`).toBe(false);
    }
    expect(swapGroups(exerciseById('push-up'), profile).same[0].exercise.id).toBe('incline-push-up');
  });
  it('Hack Squat is a real substitute of the back squat; with the rack occupied no barbell exercise without a bar', () => {
    expect(swapGroups(exerciseById('back-squat'), profile).same.map((s) => s.exercise.id)).toContain('hack-squat');
    const g = swapGroups(exerciseById('back-squat'), { ...profile, barsKg: [] });
    expect([...g.same.map((s) => s.exercise), ...g.other].every((e) => e.resistance !== 'barbell')).toBe(true);
  });
  it('every real substitute has a reason and no dash character', () => {
    for (const ex of EXERCISES) {
      for (const s of swapGroups(ex, profile, [], 50).same) {
        expect(s.reason).toMatch(/^Zelfde beweging en spieren/);
        expect(s.reason).not.toMatch(/[–—]/);
      }
    }
  });
  it('an exercise without a family falls back to the old list: no real substitutes, the rest by swapScore', () => {
    const { family: _family, ...bare } = exerciseById('bench-press')!;
    const g = swapGroups(bare, profile, [], 50);
    expect(g.same).toEqual([]);
    for (let i = 1; i < g.other.length; i++) expect(swapScore(bare, g.other[i - 1])).toBeGreaterThanOrEqual(swapScore(bare, g.other[i]));
    expect(g.other.map((e) => e.id)).toContain('dumbbell-bench-press');
  });
  it('every exercise has a family, and every family shares a muscle each member serves (weight at least 0,5)', () => {
    expect(EXERCISES.filter((e) => !e.family).map((e) => e.id)).toEqual([]);
    const byFamily = new Map<string, typeof EXERCISES>();
    for (const e of EXERCISES) byFamily.set(e.family!, [...(byFamily.get(e.family!) ?? []), e]);
    for (const [family, members] of byFamily) {
      const shared = MUSCLE_GROUPS.filter((m) => members.every((x) => servesMuscle(x, m) || (x.primary.length + x.secondary.length === 0 && (x.light ?? []).includes(m))));
      expect(shared.length, family).toBeGreaterThan(0);
    }
  });
});

describe('the legs', () => {
  it('after a mountain hike the line says what your legs are tired from', () => {
    expect(legDayLine('2026-10-15', { logs, templates, program, bodyKg: BODY })).toContain('bergtocht gisteren');
    // The first strength training shows no bare index, but a reason stays.
    expect(legDayLine('2026-10-15', { logs, templates, program, bodyKg: BODY, noIndex: true })).toContain('bergtocht gisteren');
    expect(legDayLine('2026-09-17', { logs: [], templates, program, bodyKg: BODY, noIndex: true })).toBeUndefined();
  });
  it('otherwise the leg index in words', () => {
    expect(legDayLine('2026-09-17', { logs: [], templates, program, bodyKg: BODY })).toBe('Beenindex 0, fris.');
  });
});

describe('Lichter with tired legs', () => {
  const squat = () => slot('ex8', 'Barbell Back Squat', 4, '5-8', { rpe: 8 });
  const workRows = (ex: WorkoutExercise) => ex.rows.filter((r) => r.kind === 'work');

  it('without a choice nothing changes in the planning', () => {
    const a = planWorkout([squat()], ctx());
    const b = planWorkout([squat()], ctx({ ease: undefined }));
    expect(b).toEqual(a);
    expect(workRows(a[0])).toHaveLength(4);
  });

  it('with Lichter: one set fewer, a lower or equal weight and the reason below', () => {
    const normal = planWorkout([squat()], ctx())[0];
    const eased = planWorkout([squat()], ctx({ ease: { how: 'standaard', because: 'spierpijn' } }))[0];
    expect(workRows(eased)).toHaveLength(3);
    expect(workRows(eased)[0].weightKg!).toBeLessThanOrEqual(workRows(normal)[0].weightKg!);
    expect(workRows(eased)[0].target.rir).toBeGreaterThanOrEqual(3);
    expect(eased.reason).toContain('Lichter door spierpijn: zeker 3 herhalingen over.');
  });

  it('only weight keeps all sets', () => {
    const eased = planWorkout([squat()], ctx({ ease: { how: 'alleen-gewicht', because: 'spierpijn' } }))[0];
    expect(workRows(eased)).toHaveLength(4);
  });

  it('upper body stays as prescribed, also with Lichter', () => {
    const raise = slot('ex5', 'Lateral raises', 3, '12-15');
    expect(planWorkout([raise], ctx({ ease: { how: 'standaard', because: 'spierpijn' } }))).toEqual(planWorkout([raise], ctx()));
  });

  it('an exercise that drops out is no longer there', () => {
    const extra = slot('ex9', 'Walking Lunge', 3, '10', { priority: 'optional' });
    const out = planWorkout([squat(), extra], ctx({ ease: { how: 'standaard', because: 'spierpijn' } }));
    expect(out.map((e) => e.slot)).toEqual(['ex8']);
  });

  it('with muscle soreness the legs are tired and the weight stays equal', () => {
    const sore = { injuries: [{ id: 'n1', date: '2026-10-22', bodyPart: 'Quadriceps links', severity: 'licht' as const, kind: 'spierpijn' as const }], checkIns: [] };
    const tired = planWorkout([squat()], ctx({ sore }))[0];
    expect(tired.reason).toContain('spierpijn');
  });
});

describe('the line on a leg day with a run earlier today', () => {
  const testRun = { id: 'tr', templateId: 'tpl_test_run', type: 'cardio' as const, completedDate: '2026-09-17', completedAt: '2026-09-17T09:00:00', variant: 'full' as const, durationMinutes: 25, rpe: 9, source: 'manual' as const };
  it('names this morning\'s test run and counts it', () => {
    const line = legDayLine('2026-09-17', { logs: [testRun], templates, program, bodyKg: BODY });
    expect(line).toMatch(/^Je testloop van vanochtend telt nog mee\. Beenindex \d+, /);
  });
  it('with muscle soreness it is in the line', () => {
    const sore = { injuries: [{ id: 'n1', date: '2026-09-17', bodyPart: 'Kuit rechts', severity: 'licht' as const, kind: 'spierpijn' as const }], checkIns: [] };
    expect(legDayLine('2026-09-17', { logs: [], templates, program, bodyKg: BODY, sore })).toBe('Je benen zijn nog moe van spierpijn. Zelfde gewicht, een herhaling minder is normaal.');
  });
});

describe('one word about your legs', () => {
  const run = (date: string, durationMinutes: number, extra: object = {}) => ({ id: `r${date}`, templateId: 'tpl_long_run', type: 'cardio' as const, sport: 'running' as const, completedDate: date, completedAt: `${date}T09:00:00`, variant: 'full' as const, durationMinutes, rpe: 4, source: 'manual' as const, ...extra });
  const DAY = '2026-09-17';
  const wordOf = (logs: ReturnType<typeof run>[]) => fatigueWord(legFatigueOn(DAY, { logs, plannedSessions: [], templates, today: DAY, bodyKg: BODY, program }).index).word;

  it('a long easy run two days ago: Je stand says fresh, so Forge does not say tired', () => {
    const logs = [run('2026-09-15', 95)];
    expect(wordOf(logs)).toBe('Fris');
    expect(legDayLine(DAY, { logs, templates, program, bodyKg: BODY })).toBe('Je benen zijn fris, maar een lange duurloop eergisteren telt nog mee. Een herhaling minder is normaal.');
  });
  it('a long run with a lot of descent yesterday: both say tired', () => {
    const logs = [run('2026-09-16', 180, { rpe: 8, outdoorData: { durationMinutes: 180, distanceKm: 20, elevationGainM: 900, elevationLossM: 900, source: 'manual' } })];
    expect(wordOf(logs)).not.toBe('Fris');
    expect(legDayLine(DAY, { logs, templates, program, bodyKg: BODY })).toMatch(/^Je benen zijn nog moe van een lange duurloop gisteren\./);
  });
  it('a run of today is not in the index yet, so the legs are not called fresh', () => {
    expect(legDayLine(DAY, { logs: [run(DAY, 95)], templates, program, bodyKg: BODY })).toMatch(/^Je benen zijn nog moe van een lange duurloop eerder vandaag\./);
  });
  it('nor with an older long run before it in the list', () => {
    expect(legDayLine(DAY, { logs: [run('2026-09-15', 95), run(DAY, 95)], templates, program, bodyKg: BODY })).toMatch(/^Je benen zijn nog moe van/);
  });
  it('pain in the legs or soreness you reported: never called fresh', () => {
    const line = (logs: ReturnType<typeof run>[], sore?: Parameters<typeof legDayLine>[1]['sore']) => legDayLine(DAY, { logs, templates, program, bodyKg: BODY, sore });
    const note = (kind: 'pijn' | 'spierpijn') => ({ injuries: [{ id: 'n1', date: '2026-09-16', bodyPart: 'Kuit rechts', severity: 'licht' as const, kind }], checkIns: [] });
    const neutral = 'Een lange duurloop eergisteren telt nog mee. Een herhaling minder is normaal.';
    expect(line([run('2026-09-15', 95, { painReports: [{ area: 'Knie', score: 6 }] })])).toBe(neutral);
    expect(line([run('2026-09-15', 95)], note('pijn'))).toBe(neutral);
    const today = { ...run(DAY, 45), templateId: 'tpl_upper_a', type: 'strength' as never, sport: undefined as never, painReports: [{ area: 'Knie', score: 6 }] };
    expect(line([run('2026-09-15', 95), today])).toBe(neutral);
    expect(line([run('2026-09-15', 95)], note('spierpijn'))).toBe('Je meldde spierpijn in je benen. Een herhaling minder is normaal.');
  });
  it('a training of tomorrow done today: the run of today is of today, and the legs are not called fresh', () => {
    const logs = [run(DAY, 95)];
    const deps = { logs, templates, program, bodyKg: BODY, today: DAY };
    expect(legDayLine('2026-09-18', deps)).toMatch(/^Je benen zijn nog moe van een lange duurloop eerder vandaag\./);
    expect(legsTiredAt('2026-09-18', undefined, deps)).toEqual({ because: 'een lange duurloop eerder vandaag' });
  });
  it('a training of tomorrow done today still knows the soreness of yesterday', () => {
    const sore = { injuries: [{ id: 'n1', date: '2026-09-16', bodyPart: 'Kuit rechts', severity: 'licht' as const, kind: 'spierpijn' as const }], checkIns: [] };
    expect(legDayLine('2026-09-18', { logs: [run('2026-09-16', 95)], templates, program, bodyKg: BODY, sore, today: DAY })).toMatch(/^Je meldde spierpijn in je benen\./);
  });
  it('soreness of yesterday is said as what you reported', () => {
    const sore = { injuries: [{ id: 'n1', date: '2026-09-16', bodyPart: 'Kuit rechts', severity: 'licht' as const, kind: 'spierpijn' as const }], checkIns: [] };
    expect(legDayLine(DAY, { logs: [], templates, program, bodyKg: BODY, sore })).toBe('Je meldde spierpijn in je benen. Een herhaling minder is normaal.');
  });
});

describe('ladder steps in Ruilen', () => {
  const profile = { barsKg: [20] } as unknown as Parameters<typeof swapGroups>[1];
  it('a ladder step is only a real substitute for someone on the same ladder', () => {
    const ids = (from: string) => swapGroups(exerciseById(from), profile, [], 50).same.map((s) => s.exercise.id);
    expect(ids('pull-up')).toContain('weighted-pull-up');
    for (const from of ['chin-up', 'assisted-pull-up', 'lat-pulldown']) expect(ids(from)).not.toContain('weighted-pull-up');
  });
});

describe('the other calisthenics ladders in Ruilen', () => {
  const NEW_IDS = SKILL_LADDERS.filter((l) => !['push-up', 'pull-up', 'dip'].includes(l.id)).flatMap((l) => l.steps.map((s) => s.exerciseId));
  it('every new step has a family, is in FAMILY_ONLY and follows from its place on the ladder', () => {
    expect(NEW_IDS).toHaveLength(23);
    for (const id of NEW_IDS) {
      const e = exerciseById(id)!;
      expect(e.family, id).toBeTruthy();
      expect(FAMILY_ONLY.has(id), id).toBe(true);
      expect(e.ladder, id).toEqual(LADDER_PLACE.get(id));
    }
  });
  it('the single leg squat only offers its own steps as real substitute, and no other exercise offers them', () => {
    const same = (id: string) => swapGroups(exerciseById(id), profile).same.map((s) => s.exercise.id);
    expect(same('pistol-squat').sort()).toEqual(['assisted-pistol-squat', 'box-pistol-squat', 'skater-squat']);
    expect(same('l-sit').sort()).toEqual(['one-leg-l-sit', 'tuck-l-sit']);
    for (const id of ['back-squat', 'bulgarian-split-squat', 'push-up', 'dip', 'pull-up', 'overhead-press', 'hanging-leg-raise']) {
      for (const g of [swapGroups(exerciseById(id), profile)]) {
        const ids = [...g.same.map((s) => s.exercise.id), ...g.other.map((e) => e.id)];
        for (const n of NEW_IDS) expect(ids, `${id} biedt ${n}`).not.toContain(n);
      }
    }
  });
  it('a hold or reps: the exercise knows it itself, per side only for the single leg squat', () => {
    for (const id of NEW_IDS) {
      const e = exerciseById(id)!;
      const hold = /hold|l-sit|lever/.test(id);
      expect(e.measure === 'hold', id).toBe(hold);
      expect(e.perSide === true, id).toBe(/pistol|skater/.test(id));
    }
  });
});

describe('swapScore without primary', () => {
  it('counts a shared calf once for the seated calf raise, not also as helper', () => {
    const seated = exerciseById('seated-calf-raise')!;
    expect(seated.primary).toEqual([]);
    // 1 main muscle times 3, no helper, same pattern 4, same leg load 1.
    expect(swapScore(seated, seated)).toBe(3 + 4 + 1);
  });
});
