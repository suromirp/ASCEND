// ASCEND: tests voor het spierbudget (docs/ontwerp/Forge slim ontwerp 2026-12-02.md, bouwstap 1). Testdata is het
// standaardprogramma en nagemaakte weken.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import { MUSCLE_GROUPS, type MuscleGroup } from '../models/exercise';
import type { ExercisePrescription } from '../models/training';
import type { WeekVolume } from './muscleVolume';
import {
  BUDGET_ADVICE,
  budgetLine,
  focusTargets,
  legsForRunLoad,
  sessionValue,
  slotValue,
  startTargets,
  trimByBudget,
  tuneTarget,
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

describe('slotValue, sessionValue en weekValue', () => {
  it('rekent paragraaf 1 na: Bovenlichaam A, Bovenlichaam B en Benen A uit het standaardprogramma', () => {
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

  it('zonder de optionele oefeningen: armen 7, kuit 1,5, de rest van boven gelijk', () => {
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

  it('weekValue is de som van de sessies', () => {
    expect(weekValue([upperA, legsA])).toEqual(plus(sessionValue(upperA), sessionValue(legsA)));
  });

  it('een onbekende oefening geeft nullen, evenwicht telt niet, setTargets beslissen het aantal', () => {
    expect(slotValue({ id: 'x1', exerciseName: 'Iets dat niet bestaat', sets: 4 })).toEqual(all(0));
    expect(slotValue({ id: 'x2', exerciseName: 'Single Leg Stance', sets: 3 })).toEqual(all(0));
    const twoSets = slotValue({ id: 'x3', exerciseName: 'Barbell Bench Press', sets: 4, setTargets: [{ repsLow: 6, repsHigh: 8, rir: 2 }, { repsLow: 6, repsHigh: 8, rir: 2 }] });
    expect(twoSets.chest).toBe(2);
    expect(twoSets.triceps).toBe(1);
  });
});

describe('trimByBudget', () => {
  // Het verhaal van het ontwerp: de armen staan op 7 zonder directe armoefeningen (de rest van de week plus wat
  // Bovenlichaam A zonder curl en pushdown geeft), het doel van armen, borst, lats en bovenrug is groei (10), de rest
  // onderhoud (4). Lats (14) en borst (11) zitten boven hun doel; de armen halen 10 alleen met curl en pushdown.
  const rest = weekValue([withoutOptional(upperB), legsA]);
  const growth: readonly MuscleGroup[] = ['chest', 'lats', 'upper_back', 'biceps', 'triceps'];
  const targets = budget((m) => (growth.includes(m) ? BUDGET_ADVICE.groei : BUDGET_ADVICE.onderhoud));

  it('de armen staan zonder curl en pushdown op 7', () => {
    const week = plus(rest, sessionValue(withoutOptional(upperA)));
    expect(week.biceps).toBe(7);
    expect(week.triceps).toBe(7);
  });

  it('haalt eerst sets bij lats en borst weg zolang die boven hun doel blijven, de curl en pushdown blijven', () => {
    const r = trimByBudget({ slots: upperA, maxSets: 19, targets, weekSoFar: rest });
    expect(r.removed).toEqual([
      { id: 'ex1', sets: 1 },
      { id: 'ex4', sets: 3 },
    ]);
    expect(r.slots.find((s) => s.id === 'ex6')!.sets).toBe(3);
    expect(r.slots.find((s) => s.id === 'ex7')!.sets).toBe(3);
    const week = plus(rest, sessionValue(r.slots));
    expect(week.lats).toBeGreaterThanOrEqual(targets.lats);
    expect(week.chest).toBeGreaterThanOrEqual(targets.chest);
    expect(setsOf(r.slots)).toBe(19);
  });

  it('met 12 werksets: geen spier zakt onder 4, de kern houdt 2 sets, en hij stopt waar niets meer kan', () => {
    const before = plus(rest, sessionValue(upperA));
    const r = trimByBudget({ slots: upperA, maxSets: 12, targets, weekSoFar: rest });
    const after = plus(rest, sessionValue(r.slots));
    for (const m of MUSCLE_GROUPS) expect(after[m]).toBeGreaterThanOrEqual(Math.min(BUDGET_ADVICE.minimum, before[m]));
    for (const core of upperA.filter((s) => s.priority === 'core')) expect(r.slots.find((s) => s.id === core.id)!.sets).toBeGreaterThanOrEqual(2);
    // Monnikskap (3) en onderrug (3,5) zitten al onder 4: roeien, drukken boven het hoofd en lateral raises raken ze
    // en mogen geen set kwijt. Dan blijft hij boven 12.
    expect(setsOf(r.slots)).toBe(13);
    const removed = r.removed.reduce((n, x) => n + x.sets, 0);
    expect(setsOf(upperA) - removed).toBe(setsOf(r.slots));
  });

  it('dezelfde invoer geeft dezelfde uitvoer en de invoer blijft heel', () => {
    const copy = structuredClone(upperA);
    const a = trimByBudget({ slots: upperA, maxSets: 12, targets, weekSoFar: rest });
    const b = trimByBudget({ slots: upperA, maxSets: 12, targets, weekSoFar: rest });
    expect(a).toEqual(b);
    expect(upperA).toEqual(copy);
  });

  it('past de sessie al, dan verandert er niets', () => {
    const r = trimByBudget({ slots: upperA, maxSets: 30, targets, weekSoFar: rest });
    expect(r.slots).toBe(upperA);
    expect(r.removed).toEqual([]);
  });

  it('haalt bij setTargets de laatste set weg', () => {
    const slots: ExercisePrescription[] = [
      { id: 'a', exerciseName: 'Barbell Bench Press', sets: 3, reps: '6-8', priority: 'core', setTargets: [{ repsLow: 6, repsHigh: 8, rir: 2 }, { repsLow: 6, repsHigh: 8, rir: 1 }, { repsLow: 6, repsHigh: 8, rir: 0 }] },
    ];
    const r = trimByBudget({ slots, maxSets: 2, targets: all(0), weekSoFar: all(0) });
    expect(r.slots[0].setTargets!.map((t) => t.rir)).toEqual([2, 1]);
    expect(r.removed).toEqual([{ id: 'a', sets: 1 }]);
  });

  describe('met de oefeningenlijst omgekeerd', () => {
    afterEach(() => {
      vi.doUnmock('../data/exercises');
      vi.resetModules();
    });

    it('verandert er niets', async () => {
      const expected = [12, 17, 19].map((maxSets) => trimByBudget({ slots: upperA, maxSets, targets, weekSoFar: rest }));
      vi.resetModules();
      vi.doMock('../data/exercises', async (importOriginal) => {
        const actual = await importOriginal<typeof import('../data/exercises')>();
        return { ...actual, EXERCISES: [...actual.EXERCISES].reverse() };
      });
      const list = await import('../data/exercises');
      const { EXERCISES } = await vi.importActual<typeof import('../data/exercises')>('../data/exercises');
      expect(list.EXERCISES[0].id).toBe(EXERCISES.at(-1)!.id);
      const reversed = await import('./muscleBudget');
      const got = [12, 17, 19].map((maxSets) => reversed.trimByBudget({ slots: upperA, maxSets, targets, weekSoFar: rest }));
      expect(got).toEqual(expected);
      expect(reversed.weekValue([upperA, upperB, legsA])).toEqual(weekValue([upperA, upperB, legsA]));
    });
  });
});

describe('startTargets', () => {
  const week = (weekStart: string, sets: Partial<Budget>): WeekVolume => ({ weekStart, sets: { ...all(0), ...sets }, unknownSets: 0 });
  const today = '2026-12-02';

  it('zonder logs krijgt elke spier 10', () => {
    expect(startTargets([], today)).toEqual(all(BUDGET_ADVICE.groei));
  });

  it('minder dan vier weken geeft 10 voor een spier die je traint, 0 voor een die je nooit trainde', () => {
    const t = startTargets([week('2026-11-16', { chest: 18 }), week('2026-11-23', { chest: 3 })], today);
    expect(t.chest).toBe(10);
    expect(t.tibialis).toBe(0);
  });

  it('de mediaan van de laatste vier weken, uitschieters worden 6 en 14', () => {
    const weeks = [
      week('2026-10-26', { chest: 30, lats: 1 }),
      week('2026-11-02', { chest: 8, lats: 2, biceps: 9 }),
      week('2026-11-09', { chest: 10, lats: 1, biceps: 11 }),
      week('2026-11-16', { chest: 20, lats: 3, biceps: 12 }),
      week('2026-11-23', { chest: 22, lats: 2, biceps: 10 }),
    ];
    const t = startTargets(weeks, today);
    expect(t.chest).toBe(14);
    expect(t.lats).toBe(6);
    expect(t.biceps).toBe(10.5);
    expect(t.quadriceps).toBe(0);
  });

  it('een week van na today, en de lopende week, tellen niet', () => {
    const base = [week('2026-11-02', { chest: 8 }), week('2026-11-09', { chest: 8 }), week('2026-11-16', { chest: 8 }), week('2026-11-23', { chest: 8 })];
    expect(startTargets([...base, week('2026-11-30', { chest: 40 }), week('2026-12-07', { chest: 40 })], today).chest).toBe(8);
    // Met maar drie volle weken ervoor is het weer 10, wat er ook na today staat.
    expect(startTargets([...base.slice(1), week('2026-11-30', { chest: 8 }), week('2026-12-07', { chest: 8 })], today).chest).toBe(10);
  });
});

describe('focusTargets', () => {
  const base = all(10);
  const always = () => true;

  it('zonder focus verandert niets', () => {
    expect(focusTargets(base, undefined, () => false)).toEqual(base);
    expect(focusTargets(base, [], () => false)).toEqual(base);
  });

  it('focus biceps geeft 15 bij basis 10 en laat de rest staan als het past', () => {
    const t = focusTargets(base, ['biceps'], always);
    expect(t.biceps).toBe(15);
    expect(t).toEqual({ ...base, biceps: 15 });
  });

  it('hoogstens 20, en nooit lager dan het eigen getal', () => {
    expect(focusTargets({ ...base, biceps: 16 }, ['biceps'], always).biceps).toBe(20);
    expect(focusTargets({ ...base, biceps: 0 }, ['biceps'], always).biceps).toBe(15);
  });

  it('past het niet, dan zakken andere spieren naar 4, nooit eronder, en de focus blijft', () => {
    const t = focusTargets({ ...base, tibialis: 0, traps: 3 }, ['biceps'], () => false);
    expect(t.biceps).toBe(15);
    for (const m of MUSCLE_GROUPS) if (m !== 'biceps') expect(t[m]).toBe(m === 'tibialis' ? 0 : m === 'traps' ? 3 : 4);
  });

  it('eerst wat het verst van de focus staat, eerst naar 6', () => {
    // Past zodra de week op 187 of minder komt: 19 spieren op 10 plus 5 focus is 195; de quadriceps (verst weg, eerst
    // in de lijst) en de hamstrings gaan naar 6.
    const fits = (t: Budget) => MUSCLE_GROUPS.reduce((n, m) => n + t[m], 0) <= 187;
    const t = focusTargets(base, ['biceps'], fits);
    expect(t.quadriceps).toBe(6);
    expect(t.hamstrings).toBe(6);
    expect(t.glutes).toBe(10);
    expect(t.chest).toBe(10);
  });
});

describe('legsForRunLoad', () => {
  it('3 beenzware duurdagen zetten quadriceps, hamstrings en bil op hoogstens 6, de rest blijft', () => {
    const t = legsForRunLoad({ ...all(10), hamstrings: 5 }, 3);
    expect(t.quadriceps).toBe(6);
    expect(t.hamstrings).toBe(5);
    expect(t.glutes).toBe(6);
    expect(t.calves).toBe(10);
    expect(t.chest).toBe(10);
  });

  it('met 2 dagen verandert er niets', () => {
    expect(legsForRunLoad(all(10), 2)).toEqual(all(10));
  });
});

describe('tuneTarget', () => {
  it('vooruit en herstel goed: houden', () => {
    expect(tuneTarget({ target: 10, progress: 'vooruit', recovery: 'goed', timeLeft: true })).toEqual({ next: 10, reason: 'houden' });
  });

  it('stil, herstel goed, tijd over: plus 20 procent, afgerond, hoogstens 20', () => {
    expect(tuneTarget({ target: 10, progress: 'stil', recovery: 'goed', timeLeft: true })).toEqual({ next: 12, reason: 'erbij' });
    expect(tuneTarget({ target: 18, progress: 'stil', recovery: 'goed', timeLeft: true })).toEqual({ next: 20, reason: 'erbij' });
    expect(tuneTarget({ target: 20, progress: 'stil', recovery: 'goed', timeLeft: true })).toEqual({ next: 20, reason: 'houden' });
  });

  it('herstel slecht: min 20 procent, nooit onder 4, ook bij vooruitgang', () => {
    expect(tuneTarget({ target: 10, progress: 'vooruit', recovery: 'slecht', timeLeft: true })).toEqual({ next: 8, reason: 'eraf' });
    expect(tuneTarget({ target: 5, progress: 'stil', recovery: 'slecht', timeLeft: false })).toEqual({ next: 4, reason: 'eraf' });
    expect(tuneTarget({ target: 4, progress: 'stil', recovery: 'slecht', timeLeft: false })).toEqual({ next: 4, reason: 'houden' });
  });

  it('tijd te krap: houden, ook als het stil staat; achteruit met goed herstel houdt ook', () => {
    expect(tuneTarget({ target: 10, progress: 'stil', recovery: 'goed', timeLeft: false })).toEqual({ next: 10, reason: 'houden' });
    expect(tuneTarget({ target: 10, progress: 'achteruit', recovery: 'goed', timeLeft: true })).toEqual({ next: 10, reason: 'houden' });
  });
});

describe('budgetLine', () => {
  it('geeft gedaan tegen doel, met het merkje onder het minimum', () => {
    const value = { ...all(0), biceps: 7, calves: 1.5 };
    const targets = { ...all(10), tibialis: 0 };
    expect(budgetLine(value, targets, 'biceps')).toEqual({ done: 7, target: 10, belowMin: false });
    expect(budgetLine(value, targets, 'calves')).toEqual({ done: 1.5, target: 10, belowMin: true });
    expect(budgetLine(value, targets, 'tibialis')).toEqual({ done: 0, target: 0, belowMin: false });
  });
});
