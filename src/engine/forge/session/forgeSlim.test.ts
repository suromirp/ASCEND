import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import { MUSCLE_GROUPS, type MuscleGroup } from '../../../models/exercise';
import type { ExercisePrescription, SessionLog, SessionTemplate, SetTarget } from '../../../models/training';
import { focusBlock } from '../program/focusAdvice';
import { forgeShown } from './forgeShown';
import { focusPlan } from '../program/focusPlan';
import { aimTargets, blockShape, focusOn, slimBudgetFor, slimMaxima, slimStrategy, slimTargets, weekAimTargets, SESSION_CAP } from './forgeSlim';
import type { Program } from '../../../models/program';
import { PHASE_BASE, PHASE_MOUNTAIN } from '../../planning/programLayout';
import { capLineFor, capRemovedFor, capSlots, prescribedSets, setsOf } from './forgeTimeCap';
import { BUDGET_ADVICE, TARGET_MUSCLES, referenceTargets, sessionValue, trimByBudget, type Budget } from '../muscles/muscleBudget';
import type { ProgramExercise, StoredStrengthProgram } from '../program/strengthProgramStore';
import { normalizeStrengthSettings } from '../program/strengthSettings/strengthSettings';
import type { StrengthSettings } from '../program/strengthSettings/strengthSettingsShape';
import type { FocusLevels } from '../program/strengthSettings/focusLevels';
import { FORGE_CHOICES } from '../../settings/settingsDefs/forge';
import { exercisesForVariant } from '../../planning/substitutions';
import { weekFromRules } from '../program/weekFromRules';

// Made-up data: the default program and a made-up imported program.

const { templates } = buildDefaultProgramData();
const tpl = (id: string): SessionTemplate => templates.find((t) => t.id === id)!;
const upperA = tpl('tpl_upper_a');
const lowerA = tpl('tpl_lower_a');
const DATE = '2026-12-02';
const zero = (): Budget => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, 0])) as Budget;
const SLIM: StrengthSettings = { forgeMode: 'slim' };
const base = { date: DATE, program: null, logs: [] as SessionLog[] };

const coreKeepsTwo = (from: readonly ExercisePrescription[], to: readonly ExercisePrescription[]) => {
  for (const s of from.filter((x) => x.priority === 'core')) {
    const after = to.find((x) => x.id === s.id);
    expect(after, `kern ${s.id} blijft`).toBeDefined();
    expect(prescribedSets(after!)).toBeGreaterThanOrEqual(Math.min(2, prescribedSets(s)));
  }
};

describe('Vast changes nothing', () => {
  for (const t of [upperA, lowerA]) {
    for (const cap of [0, 45, 60] as const) {
      it(`${t.id}, limit ${cap}: without a choice, with Vast and with a goal exactly equal`, () => {
        const before = forgeShown({ ...base, template: t, settings: { forgeCapStrength: cap, forgeCapLegs: cap } });
        for (const strengthModel of [{ forgeMode: 'vast' as const }, { forgeMode: 'vast' as const, strengthAim: 'lopen_bergen' as const, forgePlan: {}, budgetChanges: [] }]) {
          const after = forgeShown({ ...base, template: t, settings: { forgeCapStrength: cap, forgeCapLegs: cap, strengthModel } });
          expect(after).toEqual(before);
          expect(after.capped.byBudget).toBeUndefined();
        }
      });
    }
  }

  it('exercisesForVariant without a budget: the short version leaves out extras, as always', () => {
    expect(exercisesForVariant(upperA, 'short')).toEqual(upperA.exercises!.filter((e) => e.priority !== 'optional'));
    expect(slimBudgetFor({ model: undefined, logs: [], date: DATE })).toBeUndefined();
    expect(slimBudgetFor({ model: { forgeMode: 'vast' }, logs: [], date: DATE })).toBeUndefined();
  });
});

describe('Slim within the limit', () => {
  for (const t of [upperA, lowerA]) {
    it(`${t.id}, limit 45: shortens by fill level, the core keeps two sets, the main exercise stays`, () => {
      const fixed = forgeShown({ ...base, template: t, settings: { forgeCapStrength: 45, forgeCapLegs: 45 } });
      const slim = forgeShown({ ...base, template: t, settings: { forgeCapStrength: 45, forgeCapLegs: 45, strengthModel: SLIM } });
      expect(slim.capped.byBudget).toBe(true);
      // The same limit in work sets as "Vast": never more sets than fit in the minutes (the core may stay above it).
      const maxSets = Math.floor(45 / slim.capped.perSet + 1e-9);
      expect(setsOf(slim.capped.slots)).toBeLessThanOrEqual(Math.max(maxSets, setsOf(fixed.capped.slots)));
      coreKeepsTwo(t.exercises!, slim.capped.slots);
      // The main exercise (the first core one) stays.
      expect(slim.capped.slots[0].id).toBe(t.exercises!.find((e) => e.priority === 'core')!.id);
    });

    it(`${t.id}: never a set added and no muscle goes above ${SESSION_CAP} sets in this training`, () => {
      const slim = forgeShown({ ...base, template: t, settings: { forgeCapStrength: 45, forgeCapLegs: 45, strengthModel: SLIM } });
      const before = sessionValue(t.exercises!);
      const after = sessionValue(slim.capped.slots);
      for (const m of MUSCLE_GROUPS) {
        expect(after[m]).toBeLessThanOrEqual(before[m] + 1e-9);
        expect(after[m]).toBeLessThanOrEqual(Math.max(SESSION_CAP, before[m]) + 1e-9);
      }
      for (const s of slim.capped.slots) {
        const was = t.exercises!.find((e) => e.id === s.id)!;
        expect(prescribedSets(s)).toBeLessThanOrEqual(prescribedSets(was));
      }
    });
  }

  it('the minimum per muscle stays if it fits: with the margin nothing breaks, and if it fits that way, that is the advice', () => {
    const targets = referenceTargets();
    let fits = 0;
    for (const t of [upperA, lowerA]) {
      for (const cap of [45, 60, 75]) {
        const args = { slots: t.exercises!, fullMinutes: t.durationVariants.full, cap };
        const advice = capSlots({ ...args, budget: { targets, weekSoFar: zero() } });
        const maxSets = Math.floor(cap / advice.perSet + 1e-9);
        const strict = trimByBudget({ slots: t.exercises!, maxSets, targets, weekSoFar: zero(), whenStuck: 'minimum' });
        expect(strict.broken).toEqual([]);
        const byTime = trimByBudget({ slots: t.exercises!, maxSets, targets, weekSoFar: zero() });
        expect(advice.slots).toEqual(byTime.slots);
        if (strict.over === 0) {
          expect(byTime.broken, `${t.id} ${cap}`).toEqual([]);
          expect(advice.slots).toEqual(strict.slots);
          fits++;
        }
      }
    }
    expect(fits).toBeGreaterThan(0);
  });

  it('with the margin Slim keeps the side of the shoulder (only lateral raise, main muscle) at its minimum', () => {
    const targets = referenceTargets();
    let checked = 0;
    for (const cap of [45, 60]) {
      const args = { slots: upperA.exercises!, fullMinutes: upperA.durationVariants.full, cap };
      const slim = capSlots({ ...args, budget: { targets, weekSoFar: zero(), whenStuck: 'minimum' } });
      expect(sessionValue(slim.slots).side_delts).toBeGreaterThanOrEqual(BUDGET_ADVICE.minimum - 1e-9);
      checked++;
    }
    expect(checked).toBe(2);
  });

  it('a muscle that is already full this week gives in first', () => {
    // The chest already had 12 sets this week and the triceps nothing yet, so chest goes before triceps.
    const weekSoFar = { ...zero(), chest: 12, front_delts: 8 };
    const r = capSlots({ slots: upperA.exercises!, fullMinutes: upperA.durationVariants.full, cap: 45, budget: { targets: referenceTargets(), weekSoFar } });
    const empty = capSlots({ slots: upperA.exercises!, fullMinutes: upperA.durationVariants.full, cap: 45, budget: { targets: referenceTargets(), weekSoFar: zero() } });
    expect(sessionValue(r.slots).chest).toBeLessThan(sessionValue(empty.slots).chest + 1e-9);
    expect(sessionValue(r.slots).triceps).toBeGreaterThanOrEqual(sessionValue(empty.slots).triceps - 1e-9);
  });

  it('without a limit or when it fits Slim does nothing', () => {
    const slim = forgeShown({ ...base, template: upperA, settings: { strengthModel: SLIM } });
    expect(slim.capped.slots).toEqual(slim.all);
    expect(slim.capped.setsRemoved).toBe(0);
    expect(slim.capped.byBudget).toBeUndefined();
  });

  it('deterministic and the planning stays: the same input gives the same, nothing of the input changes', () => {
    const settings = { forgeCapStrength: 45 as const, strengthModel: { ...SLIM, strengthAim: 'kracht' as const } };
    const frozen = JSON.stringify({ upperA, settings });
    const a = forgeShown({ ...base, template: upperA, settings });
    const b = forgeShown({ ...base, template: upperA, settings });
    expect(a).toEqual(b);
    expect(JSON.stringify({ upperA, settings })).toBe(frozen);
  });

  it('the line and the count with the exercise also count the core with Slim', () => {
    // A week in which the back is already full: then the core (rowing) gives up sets too.
    const weekSoFar = { ...zero(), lats: 20, upper_back: 20, biceps: 20, rear_delts: 20 };
    const r = capSlots({ slots: upperA.exercises!, fullMinutes: upperA.durationVariants.full, cap: 30, budget: { targets: referenceTargets(), weekSoFar } });
    const row = r.from.find((s) => s.id === 'ex2')!;
    const rowAfter = r.slots.find((s) => s.id === 'ex2')!;
    expect(prescribedSets(rowAfter)).toBeLessThan(prescribedSets(row));
    const workout = r.slots.map((s) => ({ slot: s.id, rows: Array.from({ length: prescribedSets(s) }, () => ({ kind: 'work' })) }));
    expect(capRemovedFor(r, workout.find((w) => w.slot === 'ex2')!)).toBe(prescribedSets(row) - prescribedSets(rowAfter));
    const line = capLineFor(r, workout)!;
    expect(line).toMatch(/^Ingekort tot ongeveer \d+ minuten/);
    expect(line).not.toContain('bijwerk');
  });
});

describe('the short version with Slim', () => {
  it('as many working sets as without extras, chosen by fill level; the core keeps two sets', () => {
    const budget = { targets: referenceTargets(), weekSoFar: zero() };
    const fixed = exercisesForVariant(upperA, 'short');
    const slim = exercisesForVariant(upperA, 'short', budget);
    expect(setsOf(slim)).toBe(setsOf(fixed));
    coreKeepsTwo(upperA.exercises!, slim);
    // Full and minimum stay as they are.
    expect(exercisesForVariant(upperA, 'full', budget)).toBe(upperA.exercises);
    expect(exercisesForVariant(upperA, 'minimum', budget)).toEqual(exercisesForVariant(upperA, 'minimum'));
  });

  it('through forgeShown with the short version', () => {
    const slim = forgeShown({ ...base, template: upperA, variant: 'short', settings: { strengthModel: SLIM } });
    expect(setsOf(slim.capped.slots)).toBe(setsOf(exercisesForVariant(upperA, 'short')));
  });
});

describe('the program path (forgeSlotsFor)', () => {
  const sets = (n: number): SetTarget[] => Array.from({ length: n }, () => ({ repsLow: 8, repsHigh: 10, rir: 2 }));
  const pe = (name: string, n: number): ProgramExercise => ({ name, sets: sets(n) });
  const program: StoredStrengthProgram = {
    name: 'Nagemaakt',
    startMonday: '2026-11-30',
    cycleCount: 1,
    importedOn: '2026-11-30',
    days: [{ templateId: 'tpl_upper_a', name: 'Boven', cycles: [[pe('Barbell Bench Press', 4), pe('Bent-Over Underhand Grip Barbell Row', 4), pe('Underhand Grip Cable Lat Pulldown', 4), pe('Seated Cable Row', 4), pe('Cable Face Pull', 3), pe('Dumbbell Preacher Curl', 3)]] }],
  };

  it('an imported program is also shortened by fill level with Slim, not with Vast', () => {
    const fixed = forgeShown({ ...base, template: upperA, settings: { forgeCapStrength: 45, strengthModel: { program } } });
    const slim = forgeShown({ ...base, template: upperA, settings: { forgeCapStrength: 45, strengthModel: { program, forgeMode: 'slim' } } });
    expect(slim.all.map((s) => s.id)).toEqual(fixed.all.map((s) => s.id));
    expect(slim.all[0].id).toMatch(/^mf-/);
    expect(fixed.capped.byBudget).toBeUndefined();
    expect(slim.capped.byBudget).toBe(true);
    coreKeepsTwo(slim.all, slim.capped.slots);
    // The back is in this program twice, so more goes there than at the chest.
    const before = sessionValue(slim.all);
    const after = sessionValue(slim.capped.slots);
    expect(before.upper_back - after.upper_back).toBeGreaterThanOrEqual(before.chest - after.chest);
  });

  it('the rest of the week through the planning counts (done plus planned, without this session)', () => {
    const planned = [
      { id: 'p1', templateId: 'tpl_upper_a', scheduledDate: DATE, status: 'planned' as const },
      { id: 'p2', templateId: 'tpl_upper_b', scheduledDate: '2026-12-04', status: 'planned' as const },
    ];
    const b = slimBudgetFor({ model: SLIM, logs: [], date: DATE, week: { plannedSessionId: 'p1', planned, templates, today: DATE } })!;
    expect(b.weekSoFar.lats).toBeGreaterThan(0);
    const alone = slimBudgetFor({ model: SLIM, logs: [], date: DATE })!;
    expect(alone.weekSoFar.lats).toBe(0);
  });
});

describe('the target per goal', () => {
  const target = (aim: Parameters<typeof slimTargets>[0], m: MuscleGroup) => slimTargets(aim)[m];
  it('hypertrophy is the advice: every target muscle on growth', () => {
    expect(slimTargets('hypertrofie')).toEqual(referenceTargets());
    expect(slimBudgetFor({ model: SLIM, logs: [], date: DATE })!.targets).toEqual(referenceTargets());
  });
  it('strength: every target muscle on strength', () => {
    for (const m of TARGET_MUSCLES) expect(target('kracht', m)).toBe(BUDGET_ADVICE.kracht);
  });
  it('general fitness: every target muscle 6, at most 10', () => {
    for (const m of TARGET_MUSCLES) {
      expect(target('fitheid', m)).toBe(6);
      expect(slimMaxima('fitheid')[m]).toBe(10);
    }
    expect(target('fitheid', 'core')).toBe(0);
    expect(slimMaxima('fitheid').core).toBe(0);
  });
  it('strong for the mountain: legs 8, calf 6, chest, lats and side shoulders 6, the rest of the upper body 4, shin and trunk 2', () => {
    for (const m of ['quadriceps', 'hamstrings', 'glutes'] as const) expect(target('lopen_bergen', m)).toBe(8);
    expect(target('lopen_bergen', 'calves')).toBe(6);
    for (const m of ['chest', 'lats', 'side_delts'] as const) expect(target('lopen_bergen', m)).toBe(6);
    for (const m of ['rear_delts', 'biceps', 'triceps'] as const) expect(target('lopen_bergen', m)).toBe(4);
    expect(target('lopen_bergen', 'core')).toBe(2);
    expect(target('hypertrofie', 'core')).toBe(0);
    expect(target('lopen_bergen', 'upper_back')).toBe(6);
    expect(target('lopen_bergen', 'tibialis')).toBe(2);
    expect(target('lopen_bergen', 'lower_back')).toBe(0);
    expect(target('hypertrofie', 'tibialis')).toBe(0);
  });
});

describe('the maxima from the research', () => {
  it('strong for the mountain: legs and calf 10, back 15, shoulders 9, chest and arms 6, trunk and shin 4; hypertrophy growth up to 20; helpers 0', () => {
    const run = slimMaxima('lopen_bergen');
    for (const m of ['quadriceps', 'hamstrings', 'glutes', 'calves'] as const) expect(run[m]).toBe(10);
    for (const m of ['lats', 'upper_back'] as const) expect(run[m]).toBe(15);
    for (const m of ['side_delts', 'rear_delts'] as const) expect(run[m]).toBe(9);
    for (const m of ['chest', 'biceps', 'triceps'] as const) expect(run[m]).toBe(6);
    expect(run.core).toBe(4);
    expect(run.tibialis).toBe(4);
    expect(run.lower_back).toBe(0);
    for (const m of TARGET_MUSCLES) expect(slimMaxima('hypertrofie')[m]).toBe(20);
    expect(slimMaxima('hypertrofie').tibialis).toBe(0);
  });
  it('a goal never goes above its maximum, also not with focus', () => {
    for (const aim of ['hypertrofie', 'kracht', 'lopen_bergen', 'fitheid'] as const) {
      const t = slimTargets(aim, { focus: [...TARGET_MUSCLES, 'tibialis'] });
      const max = slimMaxima(aim);
      for (const m of TARGET_MUSCLES) expect(t[m], `${aim} ${m}`).toBeLessThanOrEqual(max[m]);
    }
  });
});

describe('focus from forgePlan', () => {
  const model = (from: string): StrengthSettings => ({ forgeMode: 'slim', forgePlan: { s1: { focus: { muscles: ['glutes', 'side_delts'], from } } } });
  it('focus only applies from the day of choosing, and only for the active strategy', () => {
    expect(focusOn(model('2026-12-01'), 's1', DATE)).toEqual(['glutes', 'side_delts']);
    expect(focusOn(model('2026-12-05'), 's1', DATE)).toBeUndefined();
    expect(focusOn(model('2026-12-01'), 's2', DATE)).toBeUndefined();
    expect(focusOn(model('2026-12-01'), undefined, DATE)).toBeUndefined();
  });
  it('a finished block keeps the focus until an Akkoord on a new one (focusOn has no end)', () => {
    // The block lasts 8 weeks, so it is done from the day after those.
    expect(focusBlock({ focus: { muscles: ['glutes'], from: '2026-12-01' }, date: '2027-02-15' }).state).toBe('klaar');
    expect(focusOn(model('2026-12-01'), 's1', '2027-02-15')).toEqual(['glutes', 'side_delts']);
    expect(focusOn(model('2026-12-01'), 's1', '2027-06-01')).toEqual(['glutes', 'side_delts']);
    // An empty focus is no focus.
    expect(focusOn({ forgeMode: 'slim', forgePlan: { s1: { focus: { muscles: [], from: '2026-12-01' } } } }, 's1', DATE)).toBeUndefined();
  });
  it('a passed slim budget (recorded at the start) is not read again', () => {
    const settings = { forgeCapStrength: 45 as const, strengthModel: SLIM };
    const live = forgeShown({ ...base, template: upperA, settings });
    const frozen = forgeShown({ ...base, template: upperA, settings, slim: undefined });
    const fixed = forgeShown({ ...base, template: upperA, settings: { forgeCapStrength: 45 } });
    expect(frozen.capped.slots).toEqual(fixed.capped.slots);
    expect(live.capped.byBudget).toBeDefined();
    const start = slimBudgetFor({ model: SLIM, logs: [], date: DATE })!;
    const same = forgeShown({ ...base, template: upperA, settings, slim: start });
    expect(same.capped.slots).toEqual(live.capped.slots);
  });
  it('hypertrophy: focus muscles times 1,5 (15), the rest keeps growth', () => {
    const t = slimBudgetFor({ model: model('2026-12-01'), logs: [], date: DATE, week: { strategyId: 's1' } })!.targets;
    expect(t.glutes).toBe(15);
    expect(t.side_delts).toBe(15);
    expect(t.chest).toBe(BUDGET_ADVICE.groei);
  });
  it('strong for the mountain: focus on side shoulders goes from 6 to 9 (the maximum), focus on biceps from 4 to 6 and no further', () => {
    // 6 times one and a half is 9, exactly the maximum.
    const t = slimTargets('lopen_bergen', { focus: ['side_delts', 'glutes', 'biceps'] });
    expect(t.side_delts).toBe(9);
    // 4 times one and a half is 6, exactly the maximum.
    expect(t.biceps).toBe(6);
    expect(t.glutes).toBe(10);
  });
  it('without a strategy id nothing changes', () => {
    expect(slimBudgetFor({ model: model('2026-12-01'), logs: [], date: DATE })!.targets).toEqual(referenceTargets());
  });
});

describe('K1: legs to 6 with three or more leg-heavy endurance days', () => {
  const RUN: StrengthSettings = { forgeMode: 'slim', strengthAim: 'lopen_bergen' };
  // The strength training is on the Wednesday of the week.
  const week = (ids: string[]) => ids.map((templateId, i) => ({ id: `r${i}`, templateId, scheduledDate: `2026-12-0${3 + i}`, status: 'planned' as const }));
  const legsOf = (t: Budget) => [t.quadriceps, t.hamstrings, t.glutes, t.calves];
  it('three leg-heavy endurance days: quadriceps, hamstrings and glutes to 6, the calf stays 6', () => {
    const planned = week(['tpl_hill_intervals', 'tpl_hills_descent', 'tpl_mountain_hike']);
    const b = slimBudgetFor({ model: RUN, logs: [], date: DATE, week: { planned, templates, today: DATE } })!;
    expect(legsOf(b.targets)).toEqual([6, 6, 6, 6]);
  });
  it('two leg-heavy days and an easy run: nothing changes', () => {
    const planned = week(['tpl_hill_intervals', 'tpl_hills_descent', 'tpl_easy_run']);
    const b = slimBudgetFor({ model: RUN, logs: [], date: DATE, week: { planned, templates, today: DATE } })!;
    expect(legsOf(b.targets)).toEqual([8, 8, 8, 6]);
  });
  it('two on one day counts as one day', () => {
    const planned = week(['tpl_hill_intervals', 'tpl_hills_descent', 'tpl_mountain_hike']).map((s, i) => (i === 2 ? { ...s, scheduledDate: '2026-12-03' } : s));
    const b = slimBudgetFor({ model: RUN, logs: [], date: DATE, week: { planned, templates, today: DATE } })!;
    expect(b.targets.quadriceps).toBe(8);
  });
  it('applies to every goal: hypertrophy drops the legs from 10 to 6', () => {
    const planned = week(['tpl_hill_intervals', 'tpl_hills_descent', 'tpl_mountain_hike']);
    const b = slimBudgetFor({ model: SLIM, logs: [], date: DATE, week: { planned, templates, today: DATE } })!;
    expect(legsOf(b.targets)).toEqual([6, 6, 6, 10]);
  });
  it('focus on glutes does not win over K1', () => {
    expect(slimTargets('hypertrofie', { focus: ['glutes'], legHeavyDays: 3 }).glutes).toBe(6);
  });
});

describe('Wat eerst weggaat', () => {
  it('the advice is return and the choice reaches the shortening through slimBudgetFor', () => {
    expect(slimBudgetFor({ model: SLIM, logs: [], date: DATE })!.order).toBe('rendement');
    expect(slimBudgetFor({ model: { forgeMode: 'slim', forgeTrimOrder: 'vulgraad' }, logs: [], date: DATE })!.order).toBe('vulgraad');
    const upperA = buildDefaultProgramData().templates.find((t) => t.id === 'tpl_upper_a')!.exercises!;
    const triceps = { ...upperA.find((x) => x.id === 'ex6')!, sets: 2, setTargets: undefined };
    const biceps = { ...upperA.find((x) => x.id === 'ex7')!, sets: 2, setTargets: undefined };
    const zero = Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, 0])) as Budget;
    const base = { targets: { ...referenceTargets(), biceps: 20, triceps: 8 }, weekSoFar: { ...zero, biceps: 12, triceps: 5 } };
    const cut = (order: 'rendement' | 'vulgraad') => capSlots({ slots: [triceps, biceps], fullMinutes: 0, minutesPerSet: 3, cap: 9, budget: { ...base, order } }).slots.map((x) => x.sets);
    expect(cut('rendement')).toEqual([2, 1]);
    expect(cut('vulgraad')).toEqual([1, 2]);
  });
});

describe('Als het niet past', () => {
  it('the advice is time; minimum goes along to the shortening', () => {
    expect(slimBudgetFor({ model: SLIM, logs: [], date: DATE })!.whenStuck).toBe('tijd');
    expect(slimBudgetFor({ model: { forgeMode: 'slim', forgeWhenStuck: 'minimum' }, logs: [], date: DATE })!.whenStuck).toBe('minimum');
  });
});

describe('Strength block wizard: the goal per muscle with Slim and Vast (aimTargets)', () => {
  const levelsModel = (mode: 'slim' | 'vast'): StrengthSettings => ({
    forgeMode: mode,
    strengthAim: 'lopen_bergen',
    forgePlan: { s1: { focus: { muscles: ['lats', 'upper_back', 'rear_delts'], from: '2026-12-01', levels: { rug: 'meer' } } } },
  });
  const block = { days: 4, minutes: 60 };
  it('the same goals with Vast and Slim', () => {
    for (const aim of ['hypertrofie', 'kracht', 'lopen_bergen', 'fitheid'] as const) {
      expect(aimTargets({ model: { forgeMode: 'vast', strengthAim: aim }, date: DATE }), aim).toEqual(aimTargets({ model: { forgeMode: 'slim', strengthAim: aim }, date: DATE }));
      expect(aimTargets({ model: { forgeMode: 'vast', strengthAim: aim }, date: DATE }), aim).toEqual(slimTargets(aim));
    }
    expect(aimTargets({ model: levelsModel('vast'), date: DATE, strategyId: 's1', block })).toEqual(aimTargets({ model: levelsModel('slim'), date: DATE, strategyId: 's1', block }));
  });
  it('a block with levels reads focusPlan, also in slimBudgetFor', () => {
    const t = aimTargets({ model: levelsModel('slim'), date: DATE, strategyId: 's1', block });
    expect(t).toEqual(focusPlan({ aim: 'lopen_bergen', ...block, levels: { rug: 'meer' } }).targets);
    expect(t.lats).toBe(15);
    expect(slimBudgetFor({ model: levelsModel('slim'), logs: [], date: DATE, week: { strategyId: 's1', block } })!.targets).toEqual(t);
    // Before the day of choosing the level does not hold yet.
    expect(aimTargets({ model: levelsModel('slim'), date: '2026-11-30', strategyId: 's1', block })).toEqual(slimTargets('lopen_bergen'));
  });
  it('chest on Meer with the mountain goal counts only when the block was agreed on that way', () => {
    const chest = (aim?: 'hypertrofie' | 'lopen_bergen', levels: FocusLevels = { borst: 'meer', rug: 'meer', schouders: 'meer' }): StrengthSettings => ({
      forgeMode: 'slim', strengthAim: 'lopen_bergen', forgePlan: { s1: { focus: { muscles: ['chest'], from: '2026-12-01', levels, ...(aim ? { aim } : {}) } } },
    });
    for (const shape of [{ days: 3, minutes: 60 }, { days: 4, minutes: 75 }]) {
      const targets = (model: StrengthSettings) => aimTargets({ model, date: DATE, strategyId: 's1', block: shape });
      // Goal changed in the settings, or a block from before: exactly what it was with the chest on Normaal.
      expect(targets(chest('hypertrofie')).chest).toBe(6);
      expect(targets(chest())).toEqual(targets(chest(undefined, { rug: 'meer', schouders: 'meer' })));
      expect(targets(chest('lopen_bergen', { borst: 'meer' })).chest).toBe(9);
    }
  });
  it('a block without levels gives the same numbers as before the change (focusTargets)', () => {
    const old: StrengthSettings = { forgeMode: 'slim', forgePlan: { s1: { focus: { muscles: ['glutes', 'side_delts'], from: '2026-12-01' } } } };
    expect(aimTargets({ model: old, date: DATE, strategyId: 's1' })).toEqual(slimTargets('hypertrofie', { focus: ['glutes', 'side_delts'] }));
    expect(aimTargets({ model: old, date: DATE, strategyId: 's1' }).glutes).toBe(15);
    // "Week per spier" always left out the old focus and still does.
    expect(aimTargets({ model: old, date: DATE, strategyId: 's1', oldFocus: false })).toEqual(referenceTargets());
  });
  it('an own goal from budgetChanges goes before the level', () => {
    const model: StrengthSettings = { ...levelsModel('slim'), budgetChanges: [{ date: '2026-12-02', muscle: 'chest', from: 6, to: 5, reason: 'zelf ingesteld' }] };
    expect(aimTargets({ model, date: DATE, strategyId: 's1', block }).chest).toBe(5);
  });
  it('the shape of the block: number of trainings and the average full duration', () => {
    const t = [{ id: 'a', durationVariants: { full: 60 } }, { id: 'b', durationVariants: { full: 75 } }, { id: 'c', durationVariants: { full: 45 } }];
    expect(blockShape({ sessionsPerWeek: 2, sessionTemplateIds: ['a', 'b', 'c'] }, t)).toEqual({ days: 2, minutes: 68 });
    expect(blockShape({ sessionsPerWeek: 2, sessionTemplateIds: ['x'] }, t)).toEqual({ days: 2, minutes: 60 });
    expect(blockShape(undefined, t)).toBeUndefined();
  });
});

describe('Strength block wizard: new labels, the same stored values', () => {
  it('an old back-up with uiterlijk is now called Hypertrofie (spieropbouw) and keeps the same goals per muscle', () => {
    const model = normalizeStrengthSettings({ forgeMode: 'slim', strengthAim: 'uiterlijk' });
    expect(model?.strengthAim).toBe('hypertrofie');
    expect(FORGE_CHOICES.krachtDoel.options.find((o) => o.value === model?.strengthAim)?.label).toBe('Hypertrofie (spieropbouw)');
    expect(aimTargets({ model, date: '2026-12-09' })).toEqual(referenceTargets());
  });

  it('the four labels belong to the four stored values', () => {
    expect(FORGE_CHOICES.krachtDoel.options.map((o) => [o.value, o.label])).toEqual([
      ['hypertrofie', 'Hypertrofie (spieropbouw)'],
      ['kracht', 'Maximale kracht'],
      ['lopen_bergen', 'Sterk voor de berg'],
      ['fitheid', 'Algemene fitheid'],
    ]);
  });
});

const nodeFs = (await import('node:' + 'fs')) as { readFileSync: (url: URL, encoding: string) => string };

describe('Strength block wizard phase 2: one source for the week input of aimTargets', () => {
  const t = [{ id: 'a', durationVariants: { full: 60 } }, { id: 'b', durationVariants: { full: 75 } }];
  // A made-up program: four weeks of base, then four weeks of mountain capacity.
  const program = {
    id: 'p', name: 'Test', startDate: '2026-11-02',
    phases: [{ id: PHASE_BASE, name: 'BASIS', order: 1, weekCount: 4 }, { id: PHASE_MOUNTAIN, name: 'BERG', order: 2, weekCount: 4 }],
  } as Program;
  it('blockShape lets the chosen minutes of the block go before the duration of the trainings', () => {
    expect(blockShape({ sessionsPerWeek: 2, sessionTemplateIds: ['a', 'b'], minutesPerSession: 45 }, t)).toEqual({ days: 2, minutes: 45 });
    // Without a value or with a broken one: the average full duration.
    expect(blockShape({ sessionsPerWeek: 2, sessionTemplateIds: ['a', 'b'] }, t)).toEqual({ days: 2, minutes: 68 });
    for (const bad of [0, -60, Number.NaN, 500, '60' as unknown as number]) {
      expect(blockShape({ sessionsPerWeek: 2, sessionTemplateIds: ['a', 'b'], minutesPerSession: bad }, t)).toEqual({ days: 2, minutes: 68 });
    }
  });
  it('blockShape fills in the phase of your goal on the day', () => {
    const s = { sessionsPerWeek: 3, sessionTemplateIds: ['a'] };
    expect(blockShape(s, t, { program, date: '2026-11-04' })?.phaseId).toBe(PHASE_BASE);
    expect(blockShape(s, t, { program, date: '2026-12-02' })?.phaseId).toBe(PHASE_MOUNTAIN);
    expect(blockShape(s, t, { program, date: '2027-06-01' })?.phaseId).toBeUndefined();
    expect(blockShape(s, t, { program: null, date: '2026-12-02' })?.phaseId).toBeUndefined();
  });
  it('slimStrategy passes the phase along, so legs on Meer drops in mountain capacity', () => {
    const strategy = { id: 's1', sessionsPerWeek: 3, sessionTemplateIds: ['a', 'b'], minutesPerSession: 75 };
    const shape = slimStrategy(strategy, t, { program, date: DATE });
    expect(shape).toEqual({ strategyId: 's1', block: { days: 3, minutes: 75, phaseId: PHASE_MOUNTAIN }, program });
    const model: StrengthSettings = { forgeMode: 'slim', forgePlan: { s1: { focus: { muscles: ['quadriceps', 'hamstrings', 'glutes'], from: '2026-12-01', levels: { benen: 'meer' } } } } };
    expect(aimTargets({ model, date: DATE, ...shape }).quadriceps).toBe(10);
    expect(aimTargets({ model, date: DATE, strategyId: 's1', block: { days: 3, minutes: 75 } }).quadriceps).toBe(15);
  });
  it('weekAimTargets is the goal of slimBudgetFor, with the leg-heavy days from the planning', () => {
    const model: StrengthSettings = { forgeMode: 'slim', strengthAim: 'lopen_bergen', forgePlan: { s1: { focus: { muscles: ['lats', 'upper_back', 'rear_delts'], from: '2026-12-01', levels: { rug: 'meer' } } } } };
    const planned = ['tpl_hill_intervals', 'tpl_hills_descent', 'tpl_mountain_hike'].map((templateId, i) => ({ id: `r${i}`, templateId, scheduledDate: `2026-12-0${3 + i}`, status: 'planned' as const }));
    const week = { planned, templates, today: DATE, strategyId: 's1', block: { days: 4, minutes: 60 } };
    const targets = weekAimTargets({ model, logs: [], date: DATE, week });
    expect(targets).toEqual(slimBudgetFor({ model, logs: [], date: DATE, week })!.targets);
    // Three heavy leg days: the leg rule puts the legs at 6, also with "Vast".
    expect(targets.quadriceps).toBe(6);
    expect(weekAimTargets({ model: { ...model, forgeMode: 'vast' }, logs: [], date: DATE, week })).toEqual(targets);
  });
  it('blockShape passes a known setup from splitType along, not an unknown one', () => {
    expect(blockShape({ sessionsPerWeek: 4, sessionTemplateIds: ['a'], minutesPerSession: 60, splitType: 'upper_lower' }, t)).toEqual({ days: 4, minutes: 60, layout: 'upper_lower' });
    expect(blockShape({ sessionsPerWeek: 4, sessionTemplateIds: ['a'], minutesPerSession: 60, splitType: 'ppl' }, t)).toEqual({ days: 4, minutes: 60 });
  });
  it('example 2 from 3.7: Forge and Week per spier get the same goal as the week from the line', () => {
    const levels = { rug: 'meer', borst: 'meer', armen: 'meer' } as const;
    const model: StrengthSettings = { forgeMode: 'slim', strengthAim: 'hypertrofie', forgePlan: { s1: { focus: { muscles: ['lats'], from: '2026-12-01', levels } } } };
    for (const layout of ['auto', 'upper_lower'] as const) {
      const fromRules = weekFromRules({ days: 4, minutes: 60, aim: 'hypertrofie', levels, layout }).targets;
      expect(aimTargets({ model, date: DATE, strategyId: 's1', block: { days: 4, minutes: 60, layout } }), layout).toEqual(fromRules);
    }
    expect(aimTargets({ model, date: DATE, strategyId: 's1', block: { days: 4, minutes: 60 } }).chest).toBe(15);
    expect(aimTargets({ model, date: DATE, strategyId: 's1', block: { days: 4, minutes: 60, layout: 'upper_lower' } }).chest).toBe(12);
  });
  it('Week per spier, Forge, Vandaag and the help read the same source (scan)', () => {
    const read = (f: string) => nodeFs.readFileSync(new URL(f, import.meta.url), 'utf8');
    const parts = Object.entries(import.meta.glob<string>('../../../components/forge/session/forgeWorkout/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }));
    expect(parts.length).toBeGreaterThan(5);
    const today = Object.entries(import.meta.glob<string>(['../../../pages/Today*.tsx', '../../../components/today/useToday*.ts'], { query: '?raw', import: 'default', eager: true }));
    expect(today.length).toBeGreaterThanOrEqual(4);
    for (const [file, text] of [...parts, ...today]) expect(text, file).not.toMatch(/\bblockShape\(/);
    const hook = read('../../../components/forge/muscles/useMuscleWeek.ts');
    expect(hook).toContain('weekAimTargets(');
    expect(hook).toContain('slimStrategy(');
    expect(hook).not.toMatch(/[^k]aimTargets\(/);
    for (const file of ['../../../components/forge/session/forgeWorkout/ForgeWorkout.tsx', '../../../components/today/TrainingGuideSheet.tsx', '../../../pages/Today.tsx', '../../../components/forge/muscles/useMuscleWeek.ts']) {
      const text = read(file);
      expect(text, file).not.toMatch(/\bblockShape\(/);
      const calls = text.match(/slimStrategy\([^;]*/g) ?? [];
      expect(calls.length, file).toBeGreaterThan(0);
      for (const call of calls) expect(call, file).toMatch(/program/);
    }
  });
});
