import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import { MUSCLE_GROUPS, type MuscleGroup } from '../../../models/exercise';
import type { ExercisePrescription } from '../../../models/training';
import type { WeekVolume } from './muscleVolume';
import {
  BUDGET_ADVICE,
  TARGET_MUSCLES,
  budgetLine,
  currentLevel,
  fillByBudget,
  focusTargets,
  legsForRunLoad,
  referenceTargets,
  sessionValue,
  slotValue,
  stepTargets,
  trimByBudget,
  setZone,
  returnLost,
  VOLUME_PROFILE,
  weekValue,
  type Budget,
} from './muscleBudget';

const { templates } = buildDefaultProgramData();
const slotsOf = (id: string): ExercisePrescription[] => templates.find((t) => t.id === id)!.exercises!;
const upperA = slotsOf('tpl_upper_a');
const upperB = slotsOf('tpl_upper_b');
const legsA = slotsOf('tpl_lower_a');
const withoutOptional = (slots: readonly ExercisePrescription[]) => slots.filter((s) => s.priority !== 'optional');

const budget = (f: (m: MuscleGroup) => number): Budget => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, f(m)])) as Budget;
const all = (n: number) => budget(() => n);
const plus = (a: Budget, b: Budget) => budget((m) => a[m] + b[m]);
const setsOf = (slots: readonly ExercisePrescription[]) => slots.reduce((n, s) => n + (s.setTargets?.length || s.sets), 0);

describe('slotValue, sessionValue and weekValue', () => {
  it('recalculates paragraph 1: Bovenlichaam A, Bovenlichaam B and Benen A from the standard program', () => {
    expect(weekValue([upperA, upperB, legsA])).toEqual({
      quadriceps: 10,
      hamstrings: 7.75,
      glutes: 11.5,
      calves: 4.5,
      tibialis: 0,
      hip_abductors: 2.25,
      hip_adductors: 3.5,
      lower_back: 3.5,
      core: 4.75,
      chest: 11,
      lats: 14,
      upper_back: 11,
      front_delts: 8.5,
      side_delts: 7.5,
      rear_delts: 6.25,
      biceps: 13,
      triceps: 13,
      forearms: 7.25,
      traps: 3,
    });
  });

  it('without the optional exercises: arms 7, calf 1,5, the rest of upper equal', () => {
    expect(weekValue([withoutOptional(upperA), withoutOptional(upperB), withoutOptional(legsA)])).toEqual({
      quadriceps: 10,
      hamstrings: 7.75,
      glutes: 11.5,
      calves: 1.5,
      tibialis: 0,
      hip_abductors: 2.25,
      hip_adductors: 3.5,
      lower_back: 3.5,
      core: 3.25,
      chest: 11,
      lats: 14,
      upper_back: 11,
      front_delts: 8.5,
      side_delts: 7.5,
      rear_delts: 6.25,
      biceps: 7,
      triceps: 7,
      forearms: 4.25,
      traps: 3,
    });
  });

  it('weekValue is the sum of the sessions', () => {
    expect(weekValue([upperA, legsA])).toEqual(plus(sessionValue(upperA), sessionValue(legsA)));
  });

  it('an unknown exercise gives zeros, balance does not count, setTargets decide the number', () => {
    expect(slotValue({ id: 'x1', exerciseName: 'Iets dat niet bestaat', sets: 4 })).toEqual(all(0));
    expect(slotValue({ id: 'x2', exerciseName: 'Single Leg Stance', sets: 3 })).toEqual(all(0));
    const twoSets = slotValue({ id: 'x3', exerciseName: 'Barbell Bench Press', sets: 4, setTargets: [{ repsLow: 6, repsHigh: 8, rir: 2 }, { repsLow: 6, repsHigh: 8, rir: 2 }] });
    expect(twoSets.chest).toBe(2);
    expect(twoSets.triceps).toBe(1);
  });
});

describe('trimByBudget', () => {
  it('keep is the tie breaker: with an equal fill rate a set without keep goes first', () => {
    const squat = legsA.find((x) => x.priority === 'core')!;
    const first = { ...squat, sets: 3, setTargets: undefined };
    const second = { ...squat, sets: 3, setTargets: undefined };
    const args = { slots: [first, second], maxSets: 5, targets: referenceTargets(), weekSoFar: all(0) };
    // Without keep the last one goes when equal.
    expect(trimByBudget(args).slots.map((x) => x.sets)).toEqual([3, 2]);
    expect(trimByBudget({ ...args, keep: (x) => x === second }).slots.map((x) => x.sets)).toEqual([2, 3]);
    expect(trimByBudget({ ...args, keep: (x) => x === first }).slots.map((x) => x.sets)).toEqual([3, 2]);
  });

  // Without direct arm work: the rest of the week is Bovenlichaam B without extras plus Benen A. With curl and
  // pushdown the arms reach 10, without them 7.
  const rest = weekValue([withoutOptional(upperB), legsA]);
  const targets = referenceTargets();
  const coreKeeps2 = (slots: readonly ExercisePrescription[]) => {
    for (const core of upperA.filter((s) => s.priority === 'core')) expect(slots.find((s) => s.id === core.id)!.sets).toBeGreaterThanOrEqual(2);
  };

  it('the arms stand at 7 without curl and pushdown', () => {
    const week = plus(rest, sessionValue(withoutOptional(upperA)));
    expect(week.biceps).toBe(7);
    expect(week.triceps).toBe(7);
  });

  it('with 12 working sets he reaches 12, the core keeps 2 sets, and no main muscle drops below 4', () => {
    for (const whenStuck of ['tijd', 'minimum'] as const) {
      const r = trimByBudget({ slots: upperA, maxSets: 12, targets, weekSoFar: rest, whenStuck });
      expect(setsOf(r.slots)).toBe(12);
      expect(r.over).toBe(0);
      expect(r.broken).toEqual([]);
      coreKeeps2(r.slots);
      // Every target muscle that an exercise of the session has as a main muscle and that stood at 4 or more stays at
      // 4 or more. When it stood below, every exercise with it as a main muscle keeps all its sets.
      const before = plus(rest, sessionValue(upperA));
      const after = plus(rest, sessionValue(r.slots));
      const drives = (s: ExercisePrescription, m: MuscleGroup) => slotValue({ ...s, sets: 1, setTargets: undefined })[m] >= 1;
      const driven = TARGET_MUSCLES.filter((m) => upperA.some((s) => drives(s, m)));
      expect(driven).toEqual(['chest', 'lats', 'upper_back', 'side_delts', 'biceps', 'triceps']);
      for (const m of driven) {
        if (before[m] >= 4) expect(after[m]).toBeGreaterThanOrEqual(4);
        else for (const s of upperA.filter((x) => drives(x, m))) expect(r.slots.find((x) => x.id === s.id)?.sets).toBe(s.sets);
      }
      expect(r.steps).toHaveLength(11);
      expect(r.removed.reduce((n, x) => n + x.sets, 0)).toBe(11);
    }
  });

  it('the first set off is bench press: the chest stays on its goal, so the reason is surplus', () => {
    const r = trimByBudget({ slots: upperA, maxSets: 22, targets, weekSoFar: rest });
    expect(r.steps).toEqual([{ id: 'ex1', reason: 'overschot', muscle: 'chest' }]);
  });

  it('with goals equal to the own median the arms do not go first', () => {
    // Nobody has a surplus: every target muscle stands at what the full week gives.
    const full = weekValue([upperA, upperB, legsA]);
    const own = budget((m) => (TARGET_MUSCLES.includes(m) ? full[m] : 0));
    const r = trimByBudget({ slots: upperA, maxSets: 20, targets: own, weekSoFar: weekValue([upperB, legsA]) });
    expect(r.steps).toHaveLength(3);
    expect(['ex6', 'ex7']).not.toContain(r.steps[0].id);
    expect(r.steps[0].reason).toBe('volst');
  });

  it('a lopsided week first removes from the surplus: the back', () => {
    // The back is high; chest, triceps, hamstrings, side delts and calves are low.
    const skewed = { ...all(0), lats: 12, upper_back: 12, rear_delts: 8, biceps: 4, chest: 3, triceps: 2, hamstrings: 2, side_delts: 0.5, calves: 0, quadriceps: 8, glutes: 8 };
    const r = trimByBudget({ slots: upperA, maxSets: 22, targets, weekSoFar: skewed });
    expect(r.steps).toHaveLength(1);
    expect(['ex2', 'ex4']).toContain(r.steps[0].id);
    expect(r.steps[0].reason).toBe('overschot');
    expect(['lats', 'upper_back']).toContain(r.steps[0].muscle);
  });

  describe('when the limit is not achievable', () => {
    // A squat as core and a calf raise; the rest of the week gives the calf 2, with this session 5.
    const slots: ExercisePrescription[] = [
      { id: 'sq', exerciseName: 'Barbell Back Squat', sets: 2, reps: '5-8', priority: 'core' },
      { id: 'calf', exerciseName: 'Pin-Loaded Leg Press Calf Raise', sets: 3, reps: '12-15', priority: 'accessory' },
    ];
    const week = { ...all(0), calves: 2 };

    it('step 1, Minimum gaat voor: stops at the edge of 4 and reports how many sets stay above', () => {
      const r = trimByBudget({ slots, maxSets: 2, targets, weekSoFar: week, whenStuck: 'minimum' });
      expect(r.removed).toEqual([{ id: 'calf', sets: 1 }]);
      expect(r.steps).toEqual([{ id: 'calf', reason: 'volst', muscle: 'calves' }]);
      expect(r.broken).toEqual([]);
      expect(r.over).toBe(2);
    });

    it('step 2, Tijd gaat voor (the advice): breaks the edge and reports the muscle', () => {
      const r = trimByBudget({ slots, maxSets: 2, targets, weekSoFar: week });
      expect(r.slots.map((s) => [s.id, s.sets])).toEqual([['sq', 2]]);
      expect(r.steps.map((s) => s.reason)).toEqual(['volst', 'rand_gebroken', 'rand_gebroken']);
      expect(r.broken).toEqual(['calves']);
      expect(r.over).toBe(0);
    });

    it('a muscle that was already below its minimum is not in broken, the reason stays rand_gebroken', () => {
      const r = trimByBudget({ slots, maxSets: 2, targets, weekSoFar: all(0) });
      expect(r.slots.map((s) => [s.id, s.sets])).toEqual([['sq', 2]]);
      expect(r.steps.map((s) => s.reason)).toEqual(['rand_gebroken', 'rand_gebroken', 'rand_gebroken']);
      expect(r.broken).toEqual([]);
    });

    it('step 3: the core never goes below 2 sets, not with Tijd gaat voor either', () => {
      const r = trimByBudget({ slots, maxSets: 1, targets, weekSoFar: week });
      expect(r.slots).toEqual([slots[0]]);
      expect(r.over).toBe(1);
    });
  });

  it('a set that touches no target muscle goes first, a helper muscle never blocks', () => {
    const slots: ExercisePrescription[] = [
      { id: 'b', exerciseName: 'Barbell Bench Press', sets: 3, reps: '6-8', priority: 'accessory' },
      { id: 'x', exerciseName: 'Iets dat niet bestaat', sets: 2, reps: '10', priority: 'optional' },
      { id: 'w', exerciseName: 'Dumbbell Shrug', sets: 2, reps: '12', priority: 'optional' },
    ];
    const r = trimByBudget({ slots, maxSets: 5, targets, weekSoFar: all(0) });
    expect(r.steps[0].muscle).toBeUndefined();
    expect(r.steps[0].reason).toBe('overschot');
    expect(r.slots.find((s) => s.id === 'b')!.sets).toBe(3);
  });

  it('the same input gives the same output and the input stays whole', () => {
    const copy = structuredClone(upperA);
    const a = trimByBudget({ slots: upperA, maxSets: 12, targets, weekSoFar: rest });
    const b = trimByBudget({ slots: upperA, maxSets: 12, targets, weekSoFar: rest });
    expect(a).toEqual(b);
    expect(upperA).toEqual(copy);
  });

  it('if the session already fits, nothing changes', () => {
    const r = trimByBudget({ slots: upperA, maxSets: 30, targets, weekSoFar: rest });
    expect(r).toEqual({ slots: upperA, removed: [], steps: [], broken: [], over: 0 });
    expect(r.slots).toBe(upperA);
  });

  it('with setTargets removes the last set', () => {
    const slots: ExercisePrescription[] = [
      { id: 'a', exerciseName: 'Barbell Bench Press', sets: 3, reps: '6-8', priority: 'core', setTargets: [{ repsLow: 6, repsHigh: 8, rir: 2 }, { repsLow: 6, repsHigh: 8, rir: 1 }, { repsLow: 6, repsHigh: 8, rir: 0 }] },
    ];
    const r = trimByBudget({ slots, maxSets: 2, targets: all(0), weekSoFar: all(0) });
    expect(r.slots[0].setTargets!.map((t) => t.rir)).toEqual([2, 1]);
    expect(r.removed).toEqual([{ id: 'a', sets: 1 }]);
  });

  describe('with the exercise list reversed', () => {
    afterEach(() => {
      vi.doUnmock('../../../data/exercises');
      vi.resetModules();
    });

    it('nothing changes', async () => {
      const expected = [12, 17, 19].map((maxSets) => trimByBudget({ slots: upperA, maxSets, targets, weekSoFar: rest }));
      vi.resetModules();
      vi.doMock('../../../data/exercises', async (importOriginal) => {
        const actual = await importOriginal<typeof import('../../../data/exercises')>();
        return { ...actual, EXERCISES: [...actual.EXERCISES].reverse() };
      });
      const list = await import('../../../data/exercises');
      const { EXERCISES } = await vi.importActual<typeof import('../../../data/exercises')>('../../../data/exercises');
      expect(list.EXERCISES[0].id).toBe(EXERCISES.at(-1)!.id);
      const reversed = await import('./muscleBudget');
      const got = [12, 17, 19].map((maxSets) => reversed.trimByBudget({ slots: upperA, maxSets, targets, weekSoFar: rest }));
      expect(got).toEqual(expected);
      expect(reversed.weekValue([upperA, upperB, legsA])).toEqual(weekValue([upperA, upperB, legsA]));
      // fillByBudget picks a new exercise by id, not by its place in the list.
      const fillArgs = { slots: withoutOptional(upperA), maxSets: Infinity, targets: { ...referenceTargets(), calves: 4 }, weekSoFar: rest };
      expect(reversed.fillByBudget(fillArgs)).toEqual(fillByBudget(fillArgs));
    });
  });
});

describe('currentLevel', () => {
  const week = (weekStart: string, sets: Partial<Budget>): WeekVolume => ({ weekStart, sets: { ...all(0), ...sets }, unknownSets: 0 });
  const today = '2026-12-02';

  it('without logs 0 for every muscle', () => {
    expect(currentLevel([], today)).toEqual(all(0));
  });

  it('the median of the last four weeks, without capping', () => {
    const weeks = [
      week('2026-10-26', { chest: 30, lats: 1 }),
      week('2026-11-02', { chest: 8, lats: 2, biceps: 9 }),
      week('2026-11-09', { chest: 10, lats: 1, biceps: 11 }),
      week('2026-11-16', { chest: 20, lats: 3, biceps: 12 }),
      week('2026-11-23', { chest: 22, lats: 2, biceps: 10 }),
    ];
    const c = currentLevel(weeks, today);
    expect(c.chest).toBe(15);
    expect(c.lats).toBe(2);
    expect(c.biceps).toBe(10.5);
    expect(c.quadriceps).toBe(0);
  });

  it('fewer than four weeks: the median of what there is', () => {
    expect(currentLevel([week('2026-11-16', { chest: 18 }), week('2026-11-23', { chest: 3 })], today).chest).toBe(10.5);
  });

  it('a week after today, and the current week, do not count', () => {
    const base = [week('2026-11-02', { chest: 8 }), week('2026-11-09', { chest: 8 }), week('2026-11-16', { chest: 8 }), week('2026-11-23', { chest: 8 })];
    expect(currentLevel([...base, week('2026-11-30', { chest: 40 }), week('2026-12-07', { chest: 40 })], today).chest).toBe(8);
  });

  it('weeks from before the last four calendar weeks do not count: after a long pause you start at 0', () => {
    const old = [week('2025-01-06', { chest: 14 }), week('2025-01-13', { chest: 14 }), week('2025-01-20', { chest: 14 }), week('2025-01-27', { chest: 14 })];
    expect(currentLevel(old, today).chest).toBe(0);
    expect(currentLevel([...old, week('2026-11-02', { chest: 6 })], today).chest).toBe(6);
  });
});

describe('referenceTargets', () => {
  it('without a choice: 10 for the 11 target muscles, 0 for the 8 helper muscles', () => {
    const r = referenceTargets();
    expect(TARGET_MUSCLES).toHaveLength(11);
    for (const m of MUSCLE_GROUPS) expect(r[m]).toBe(TARGET_MUSCLES.includes(m) ? 10 : 0);
  });

  it('a position or an own number per muscle, also 0 and also for a helper muscle', () => {
    const r = referenceTargets({ chest: 'onderhoud', lats: 'kracht', calves: 0, tibialis: 2 });
    expect(r.chest).toBe(4);
    expect(r.lats).toBe(BUDGET_ADVICE.kracht);
    expect(r.calves).toBe(0);
    expect(r.tibialis).toBe(2);
    expect(r.biceps).toBe(10);
  });
});

describe('stepTargets', () => {
  const ref = referenceTargets();

  it('up by 2 sets or 20 percent, whichever is larger, never past the aim', () => {
    const t = stepTargets({ ...all(0), chest: 5, lats: 8.5, biceps: 9 }, ref);
    expect(t.chest).toBe(7);
    expect(t.lats).toBe(10);
    expect(t.biceps).toBe(10);
    // 20 percent is more than 2 sets at a target of 20.
    expect(stepTargets({ ...all(0), chest: 15 }, { ...ref, chest: 20 }).chest).toBe(18);
  });

  it('the step is never smaller than 2 sets through rounding', () => {
    expect(stepTargets({ ...all(0), chest: 5.4 }, ref).chest).toBe(8);
    expect(stepTargets({ ...all(0), chest: 4.5 }, ref).chest).toBe(7);
    for (let tenth = 40; tenth <= 100; tenth++) {
      const now = tenth / 10;
      const t = stepTargets({ ...all(0), chest: now }, ref).chest;
      expect(Number.isInteger(t)).toBe(true);
      expect(t === 10 || t - now >= 2 - 1e-9).toBe(true);
    }
  });

  it('below the minimum in one go to 4, a never trained target muscle too', () => {
    const t = stepTargets({ ...all(0), calves: 1.5 }, ref);
    expect(t.calves).toBe(4);
    expect(t.side_delts).toBe(4);
    expect(stepTargets({ ...all(0), chest: 3 }, ref).chest).toBe(4);
    expect(stepTargets({ ...all(0), chest: 3.9 }, ref).chest).toBe(4);
  });

  it('above the aim the working goal is the aim; a helper muscle stays 0', () => {
    const t = stepTargets({ ...all(0), lats: 14, traps: 3 }, ref);
    expect(t.lats).toBe(10);
    expect(t.traps).toBe(0);
  });
});

describe('focusTargets', () => {
  const base = all(10);
  const always = () => true;

  it('without a focus nothing changes', () => {
    expect(focusTargets(base, undefined, () => false)).toEqual(base);
    expect(focusTargets(base, [], () => false)).toEqual(base);
  });

  it('focus biceps gives 15 with base 10 and leaves the rest when it fits', () => {
    const t = focusTargets(base, ['biceps'], always);
    expect(t.biceps).toBe(15);
    expect(t).toEqual({ ...base, biceps: 15 });
  });

  it('at most 20, and never lower than the own number', () => {
    expect(focusTargets({ ...base, biceps: 16 }, ['biceps'], always).biceps).toBe(20);
    expect(focusTargets({ ...base, biceps: 0 }, ['biceps'], always).biceps).toBe(15);
  });

  it('if it does not fit, other muscles drop to 4, never below, and the focus stays', () => {
    const t = focusTargets({ ...base, tibialis: 0, traps: 3 }, ['biceps'], () => false);
    expect(t.biceps).toBe(15);
    for (const m of MUSCLE_GROUPS) if (m !== 'biceps') expect(t[m]).toBe(m === 'tibialis' ? 0 : m === 'traps' ? 3 : 4);
  });

  it('first what is furthest from the focus, first to 6', () => {
    // It fits once the week is at 187 or less: 19 muscles at 10 plus 5 of focus is 195, so the quadriceps (furthest
    // away and first in the list) and the hamstrings go to 6.
    const fits = (t: Budget) => MUSCLE_GROUPS.reduce((n, m) => n + t[m], 0) <= 187;
    const t = focusTargets(base, ['biceps'], fits);
    expect(t.quadriceps).toBe(6);
    expect(t.hamstrings).toBe(6);
    expect(t.glutes).toBe(10);
    expect(t.chest).toBe(10);
  });
});

describe('legsForRunLoad', () => {
  it('3 leg-heavy endurance days set quadriceps, hamstrings and glutes to at most 6, the rest stays', () => {
    const t = legsForRunLoad({ ...all(10), hamstrings: 5 }, 3);
    expect(t.quadriceps).toBe(6);
    expect(t.hamstrings).toBe(5);
    expect(t.glutes).toBe(6);
    expect(t.calves).toBe(10);
    expect(t.chest).toBe(10);
  });

  it('with 2 days nothing changes', () => {
    expect(legsForRunLoad(all(10), 2)).toEqual(all(10));
  });
});

describe('budgetLine', () => {
  it('gives done and planned against goal, with the tag only when planned also stays below the minimum', () => {
    const done = { ...all(0), biceps: 7, calves: 1.5, side_delts: 2, traps: 0 };
    const planned = { ...all(0), side_delts: 3 };
    const targets = referenceTargets();
    expect(budgetLine(done, targets, 'biceps', planned)).toEqual({ done: 7, planned: 0, target: 10, belowMin: false });
    expect(budgetLine(done, targets, 'calves', planned)).toEqual({ done: 1.5, planned: 0, target: 10, belowMin: true });
    expect(budgetLine(done, targets, 'side_delts', planned)).toEqual({ done: 2, planned: 3, target: 10, belowMin: false });
    expect(budgetLine(done, targets, 'side_delts').belowMin).toBe(true);
    // A helper without a target never gets the mark.
    expect(budgetLine(done, targets, 'traps', planned)).toEqual({ done: 0, planned: 0, target: 0, belowMin: false });
  });
});

describe('fillByBudget', () => {
  // The week without arms and extras: calves 1.5, side delts 7.5, rear delts 6.25, arms 7.
  const a = withoutOptional(upperA);
  const rest = weekValue([withoutOptional(upperB), withoutOptional(legsA)]);
  const reference = referenceTargets();
  const work = stepTargets(plus(rest, sessionValue(a)), reference);

  it('without a limit: below the minimum first, then the lowest fill rate, at most 3 muscles, never on the core', () => {
    const r = fillByBudget({ slots: a, maxSets: Infinity, targets: work, reference, weekSoFar: rest });
    expect(r.steps).toEqual([
      { id: 'budget:bodyweight-calf-raise', muscle: 'calves', reason: 'onder_minimum', sets: 2, isNew: true },
      { id: 'budget:bodyweight-calf-raise', muscle: 'calves', reason: 'onder_minimum', sets: 1, isNew: false },
      { id: 'budget:face-pull', muscle: 'rear_delts', reason: 'tekort', sets: 2, isNew: true },
      { id: 'ex5', muscle: 'side_delts', reason: 'tekort', sets: 1, isNew: false },
      { id: 'budget:single-arm-cable-lateral-raise', muscle: 'side_delts', reason: 'tekort', sets: 2, isNew: true },
    ]);
    expect(new Set(r.steps.map((x) => x.muscle)).size).toBeLessThanOrEqual(3);
    for (const core of a.filter((x) => x.priority === 'core')) expect(r.slots.find((x) => x.id === core.id)!.sets).toBe(core.sets);
    expect(r.removed).toEqual([]);
    expect(r.short).toEqual([]);
    const after = plus(rest, sessionValue(r.slots));
    for (const m of ['calves', 'side_delts', 'rear_delts'] as const) expect(after[m]).toBeGreaterThanOrEqual(work[m]);
    expect(r.added.find((x) => x.id === 'ex5')).toEqual({ id: 'ex5', sets: 1 });
  });

  it('no time left: the surplus pays (swap), only when the main muscle stays on its aim', () => {
    const r = fillByBudget({ slots: a, maxSets: setsOf(a), targets: work, reference, weekSoFar: rest });
    expect(setsOf(r.slots)).toBe(setsOf(a));
    expect(r.steps.every((x) => x.reason === 'ruil')).toBe(true);
    expect(r.removed.length).toBeGreaterThan(0);
    const after = plus(rest, sessionValue(r.slots));
    for (const x of r.removed) {
      const slot = a.find((s) => s.id === x.id)!;
      const one = slotValue({ ...slot, sets: 1, setTargets: undefined });
      for (const m of TARGET_MUSCLES) if (one[m] >= 1) expect(after[m]).toBeGreaterThanOrEqual(reference[m]);
    }
    for (const core of a.filter((x) => x.priority === 'core')) expect(r.slots.find((x) => x.id === core.id)!.sets).toBeGreaterThanOrEqual(2);
    // A swap never makes an exercise disappear in silence.
    for (const s of a) expect(r.slots.find((x) => x.id === s.id)?.sets ?? 0).toBeGreaterThanOrEqual(1);
  });

  it('an accessory exercise of 1 set does not go for a swap, not even with a large surplus', () => {
    const slots: ExercisePrescription[] = [
      { id: 'k', exerciseName: 'Barbell Bench Press', sets: 2, reps: '5-8', priority: 'core' },
      { id: 'b', exerciseName: 'Underhand Grip Cable Lat Pulldown', sets: 1, reps: '8-10', priority: 'accessory' },
    ];
    const big = { ...rest, lats: 40, upper_back: 40, chest: 40 };
    const r = fillByBudget({ slots, maxSets: setsOf(slots), targets: stepTargets(plus(big, sessionValue(slots)), reference), reference, weekSoFar: big });
    expect(slotValue(slots[1]).lats).toBe(1);
    expect(r.removed).toEqual([]);
    expect(r.slots.find((x) => x.id === 'b')!.sets).toBe(1);
    expect(r.short.length).toBeGreaterThan(0);
  });

  it('without surplus and without time the shortage honestly stays', () => {
    const r = fillByBudget({ slots: a, maxSets: setsOf(a), targets: work, reference: all(30), weekSoFar: rest });
    expect(r.steps).toEqual([]);
    expect(r.slots).toBe(a);
    expect(r.short).toEqual(['calves', 'side_delts', 'rear_delts']);
  });

  it('the material decides the new exercise, and the ceiling of 10 per session applies', () => {
    const bodyweight = fillByBudget({ slots: a, maxSets: Infinity, targets: work, reference, weekSoFar: rest, allowed: (e) => e.resistance === 'bodyweight' });
    expect(bodyweight.steps.filter((x) => x.isNew).map((x) => x.id)).toEqual(['budget:bodyweight-calf-raise']);
    // A session that already gives the side delts 9.5: no further set of lateral raise.
    const full: ExercisePrescription[] = [{ id: 'lr', exerciseName: 'Standing Dumbbell Lateral Raise', sets: 4, reps: '12', priority: 'accessory' }, { id: 'ohp', exerciseName: 'Barbell Overhead Press', sets: 5, reps: '6', priority: 'core' }, { id: 'lr2', exerciseName: 'Single Arm Cable Lateral Raise (With Cable In Front Of Body)', sets: 3, reps: '12', priority: 'accessory' }];
    expect(sessionValue(full).side_delts).toBe(9.5);
    const capped = fillByBudget({ slots: full, maxSets: Infinity, targets: { ...all(0), side_delts: 14 }, weekSoFar: all(0) });
    expect(capped.steps).toEqual([]);
    expect(capped.short).toEqual(['side_delts']);
  });

  it('a set more repeats with setTargets the last set; at most 5 sets', () => {
    const slots: ExercisePrescription[] = [
      { id: 'c', exerciseName: 'Dumbbell Curl', sets: 2, reps: '10', priority: 'accessory', setTargets: [{ repsLow: 10, repsHigh: 12, rir: 2 }, { repsLow: 10, repsHigh: 12, rir: 1 }] },
      { id: 'c5', exerciseName: 'Hammer Curl', sets: 5, reps: '10', priority: 'accessory' },
    ];
    const r = fillByBudget({ slots, maxSets: Infinity, targets: { ...all(0), biceps: 9 }, weekSoFar: all(0), allowed: () => false });
    expect(r.slots[0].setTargets!.map((t) => t.rir)).toEqual([2, 1, 1]);
    expect(r.slots[1].sets).toBe(5);
    expect(r.short).toEqual(['biceps']);
  });

  it('the same input gives the same output and the input stays whole', () => {
    const copy = structuredClone(a);
    const x = fillByBudget({ slots: a, maxSets: 17, targets: work, reference, weekSoFar: rest });
    expect(fillByBudget({ slots: a, maxSets: 17, targets: work, reference, weekSoFar: rest })).toEqual(x);
    expect(a).toEqual(copy);
  });

  it('everything on goal: nothing changes', () => {
    const r = fillByBudget({ slots: upperA, maxSets: Infinity, targets: all(0), weekSoFar: rest });
    expect(r).toEqual({ slots: upperA, added: [], removed: [], steps: [], short: [] });
  });
});

describe('volumeprofiel', () => {
  it('growth: core up to 4, extra up to 10, ample up to 20, hardly above that', () => {
    expect([1, 4, 4.5, 10, 11, 20, 21].map((n) => setZone('groei', n))).toEqual(['kern', 'kern', 'extra', 'extra', 'ruim', 'ruim', 'nauwelijks']);
  });
  it('strength per main exercise: core 2, up to 4 extra, hardly from 5', () => {
    expect([1, 2, 3, 4, 5].map((n) => setZone('kracht', n))).toEqual(['kern', 'kern', 'extra', 'extra', 'nauwelijks']);
  });
  it('the profile numbers follow the advice of the budget', () => {
    expect(VOLUME_PROFILE.groei.kern).toBe(BUDGET_ADVICE.minimum);
    expect(VOLUME_PROFILE.groei.extra).toBe(BUDGET_ADVICE.groei);
    expect(VOLUME_PROFILE.groei.ruim).toBe(BUDGET_ADVICE.groeiMax);
    expect(VOLUME_PROFILE.sessie).toBe(BUDGET_ADVICE.sessionCap);
  });
  it('the fifth set yields less than the first', () => {
    expect(returnLost(5, 4)).toBeLessThan(returnLost(1, 0));
  });
});

describe('trimByBudget on return', () => {
  const triceps = { ...upperA.find((x) => x.id === 'ex6')!, sets: 2, setTargets: undefined };
  const biceps = { ...upperA.find((x) => x.id === 'ex7')!, sets: 2, setTargets: undefined };
  const targets = { ...referenceTargets(), biceps: 20, triceps: 8 };
  const weekSoFar = { ...all(0), biceps: 12, triceps: 5 };
  const args = { slots: [triceps, biceps], maxSets: 3, targets, weekSoFar };

  it('without order the old rule stays: first the muscle that is relatively fullest', () => {
    expect(trimByBudget(args).slots.map((x) => x.sets)).toEqual([1, 2]);
    expect(trimByBudget({ ...args, order: 'vulgraad' }).slots.map((x) => x.sets)).toEqual([1, 2]);
  });

  it('return: first from the muscle that already gets the most this week, with the reason meeste', () => {
    const r = trimByBudget({ ...args, order: 'rendement' });
    expect(r.slots.map((x) => x.sets)).toEqual([2, 1]);
    expect(r.steps).toEqual([{ id: 'ex7', reason: 'meeste', muscle: 'biceps' }]);
  });

  it('return: surplus goes first, also when that muscle has fewer sets', () => {
    const r = trimByBudget({ slots: [triceps, biceps], maxSets: 3, targets: { ...targets, triceps: 4 }, weekSoFar: { ...all(0), triceps: 6, biceps: 10 }, order: 'rendement' });
    expect(r.slots.map((x) => x.sets)).toEqual([1, 2]);
    expect(r.steps).toEqual([{ id: 'ex6', reason: 'overschot', muscle: 'triceps' }]);
  });

  it('return: never below the core as long as the minimum goes first', () => {
    const r = trimByBudget({ slots: [{ ...biceps, sets: 4 }], maxSets: 2, targets, weekSoFar: all(0), whenStuck: 'minimum', order: 'rendement' });
    expect(r.slots.map((x) => x.sets)).toEqual([4]);
    expect(r.over).toBe(2);
  });

  it('return: a set without a target muscle goes first', () => {
    const r = trimByBudget({ slots: [{ ...biceps, sets: 3 }, triceps], maxSets: 4, targets: { ...targets, triceps: 0 }, weekSoFar, order: 'rendement' });
    expect(r.steps[0]).toEqual({ id: 'ex6', reason: 'overschot' });
  });
});
