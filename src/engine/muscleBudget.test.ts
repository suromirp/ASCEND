// ASCEND: tests voor het spierbudget (docs/ontwerp/Forge slim ontwerp 2026-12-02.md, bouwstap 1 en paragraaf 14).
// Testdata is het standaardprogramma en nagemaakte weken.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import { MUSCLE_GROUPS, type MuscleGroup } from '../models/exercise';
import type { ExercisePrescription } from '../models/training';
import type { WeekVolume } from './muscleVolume';
import {
  BUDGET_ADVICE,
  TARGET_MUSCLES,
  budgetLine,
  currentLevel,
  focusTargets,
  legsForRunLoad,
  referenceTargets,
  sessionValue,
  slotValue,
  stepTargets,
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
  // De eigenaar zonder directe armen: de rest van de week is Bovenlichaam B zonder extra's plus Benen A, de doelen zijn
  // de richtdoelen (doelspieren 10, meelifters 0). Met curl en pushdown halen de armen 10, zonder 7.
  const rest = weekValue([withoutOptional(upperB), legsA]);
  const targets = referenceTargets();
  const coreKeeps2 = (slots: readonly ExercisePrescription[]) => {
    for (const core of upperA.filter((s) => s.priority === 'core')) expect(slots.find((s) => s.id === core.id)!.sets).toBeGreaterThanOrEqual(2);
  };

  it('de armen staan zonder curl en pushdown op 7', () => {
    const week = plus(rest, sessionValue(withoutOptional(upperA)));
    expect(week.biceps).toBe(7);
    expect(week.triceps).toBe(7);
  });

  it('met 12 werksets haalt hij 12, de kern houdt 2 sets, en geen hoofdspier zakt onder 4', () => {
    for (const whenStuck of ['tijd', 'minimum'] as const) {
      const r = trimByBudget({ slots: upperA, maxSets: 12, targets, weekSoFar: rest, whenStuck });
      expect(setsOf(r.slots)).toBe(12);
      expect(r.over).toBe(0);
      expect(r.broken).toEqual([]);
      coreKeeps2(r.slots);
      const after = plus(rest, sessionValue(r.slots));
      for (const m of TARGET_MUSCLES) if (after[m] < 4) expect(['calves'].includes(m) || upperA.every((s) => slotValue(s)[m] === 0)).toBe(true);
      expect(r.steps).toHaveLength(11);
      expect(r.removed.reduce((n, x) => n + x.sets, 0)).toBe(11);
    }
  });

  it('de eerste set eraf is bankdrukken: de borst blijft op zijn doel, dus de reden is overschot', () => {
    const r = trimByBudget({ slots: upperA, maxSets: 22, targets, weekSoFar: rest });
    expect(r.steps).toEqual([{ id: 'ex1', reason: 'overschot', muscle: 'chest' }]);
  });

  it('met doelen gelijk aan de eigen mediaan gaan de armen niet als eerste', () => {
    // Niemand heeft overschot: elke doelspier staat op wat de volle week geeft, meelifters zonder doel.
    const full = weekValue([upperA, upperB, legsA]);
    const own = budget((m) => (TARGET_MUSCLES.includes(m) ? full[m] : 0));
    const r = trimByBudget({ slots: upperA, maxSets: 20, targets: own, weekSoFar: weekValue([upperB, legsA]) });
    expect(r.steps).toHaveLength(3);
    expect(['ex6', 'ex7']).not.toContain(r.steps[0].id);
    expect(r.steps[0].reason).toBe('volst');
  });

  it('een scheve week haalt eerst bij het overschot weg: de rug', () => {
    // Nagemaakt: rug hoog; borst, triceps, hamstrings, zijkant schouder en kuit laag.
    const skewed = { ...all(0), lats: 12, upper_back: 12, rear_delts: 8, biceps: 4, chest: 3, triceps: 2, hamstrings: 2, side_delts: 0.5, calves: 0, quadriceps: 8, glutes: 8 };
    const r = trimByBudget({ slots: upperA, maxSets: 22, targets, weekSoFar: skewed });
    expect(r.steps).toHaveLength(1);
    expect(['ex2', 'ex4']).toContain(r.steps[0].id);
    expect(r.steps[0].reason).toBe('overschot');
    expect(['lats', 'upper_back']).toContain(r.steps[0].muscle);
  });

  describe('als de grens niet haalbaar is (I6)', () => {
    // Een squat als kern en een kuitheffing; de rest van de week geeft de kuit 2, met deze sessie 5.
    const slots: ExercisePrescription[] = [
      { id: 'sq', exerciseName: 'Barbell Back Squat', sets: 2, reps: '5-8', priority: 'core' },
      { id: 'calf', exerciseName: 'Pin-Loaded Leg Press Calf Raise', sets: 3, reps: '12-15', priority: 'accessory' },
    ];
    const week = { ...all(0), calves: 2 };

    it('trede 1, Minimum gaat voor: stopt op de rand van 4 en meldt hoeveel sets erboven blijven', () => {
      const r = trimByBudget({ slots, maxSets: 2, targets, weekSoFar: week, whenStuck: 'minimum' });
      expect(r.removed).toEqual([{ id: 'calf', sets: 1 }]);
      expect(r.steps).toEqual([{ id: 'calf', reason: 'volst', muscle: 'calves' }]);
      expect(r.broken).toEqual([]);
      expect(r.over).toBe(2);
    });

    it('trede 2, Tijd gaat voor (het advies): breekt de rand en meldt de spier', () => {
      const r = trimByBudget({ slots, maxSets: 2, targets, weekSoFar: week });
      expect(r.slots.map((s) => [s.id, s.sets])).toEqual([['sq', 2]]);
      expect(r.steps.map((s) => s.reason)).toEqual(['volst', 'rand_gebroken', 'rand_gebroken']);
      expect(r.broken).toEqual(['calves']);
      expect(r.over).toBe(0);
    });

    it('trede 3: de kern gaat nooit onder 2 sets, ook niet bij Tijd gaat voor', () => {
      const r = trimByBudget({ slots, maxSets: 1, targets, weekSoFar: week });
      expect(r.slots).toEqual([slots[0]]);
      expect(r.over).toBe(1);
    });
  });

  it('een set die geen doelspier raakt gaat eerst, een meelifter blokkeert nooit', () => {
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

  it('dezelfde invoer geeft dezelfde uitvoer en de invoer blijft heel', () => {
    const copy = structuredClone(upperA);
    const a = trimByBudget({ slots: upperA, maxSets: 12, targets, weekSoFar: rest });
    const b = trimByBudget({ slots: upperA, maxSets: 12, targets, weekSoFar: rest });
    expect(a).toEqual(b);
    expect(upperA).toEqual(copy);
  });

  it('past de sessie al, dan verandert er niets', () => {
    const r = trimByBudget({ slots: upperA, maxSets: 30, targets, weekSoFar: rest });
    expect(r).toEqual({ slots: upperA, removed: [], steps: [], broken: [], over: 0 });
    expect(r.slots).toBe(upperA);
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

describe('currentLevel', () => {
  const week = (weekStart: string, sets: Partial<Budget>): WeekVolume => ({ weekStart, sets: { ...all(0), ...sets }, unknownSets: 0 });
  const today = '2026-12-02';

  it('zonder logs 0 voor elke spier', () => {
    expect(currentLevel([], today)).toEqual(all(0));
  });

  it('de mediaan van de laatste vier weken, zonder begrenzing', () => {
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

  it('minder dan vier weken: de mediaan van wat er is', () => {
    expect(currentLevel([week('2026-11-16', { chest: 18 }), week('2026-11-23', { chest: 3 })], today).chest).toBe(10.5);
  });

  it('een week van na today, en de lopende week, tellen niet', () => {
    const base = [week('2026-11-02', { chest: 8 }), week('2026-11-09', { chest: 8 }), week('2026-11-16', { chest: 8 }), week('2026-11-23', { chest: 8 })];
    expect(currentLevel([...base, week('2026-11-30', { chest: 40 }), week('2026-12-07', { chest: 40 })], today).chest).toBe(8);
  });

  it('weken van voor de laatste vier kalenderweken tellen niet: na een lange pauze begin je bij 0', () => {
    const old = [week('2025-01-06', { chest: 14 }), week('2025-01-13', { chest: 14 }), week('2025-01-20', { chest: 14 }), week('2025-01-27', { chest: 14 })];
    expect(currentLevel(old, today).chest).toBe(0);
    expect(currentLevel([...old, week('2026-11-02', { chest: 6 })], today).chest).toBe(6);
  });
});

describe('referenceTargets', () => {
  it('zonder keuze: 10 voor de 11 doelspieren, 0 voor de 8 meelifters', () => {
    const r = referenceTargets();
    expect(TARGET_MUSCLES).toHaveLength(11);
    for (const m of MUSCLE_GROUPS) expect(r[m]).toBe(TARGET_MUSCLES.includes(m) ? 10 : 0);
  });

  it('een stand of een eigen getal per spier, ook 0 en ook voor een meelifter', () => {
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

  it('omhoog met 2 sets of 20 procent, wat groter is, nooit voorbij het richtdoel', () => {
    const t = stepTargets({ ...all(0), chest: 5, lats: 8.5, biceps: 9 }, ref);
    expect(t.chest).toBe(7);
    expect(t.lats).toBe(10);
    expect(t.biceps).toBe(10);
    // 20 procent is groter dan 2 sets bij een richtdoel van 20.
    expect(stepTargets({ ...all(0), chest: 15 }, { ...ref, chest: 20 }).chest).toBe(18);
  });

  it('onder het minimum in één keer naar 4, een nooit getrainde doelspier ook', () => {
    const t = stepTargets({ ...all(0), calves: 1.5 }, ref);
    expect(t.calves).toBe(4);
    expect(t.side_delts).toBe(4);
    expect(stepTargets({ ...all(0), chest: 3 }, ref).chest).toBe(4);
    expect(stepTargets({ ...all(0), chest: 3.9 }, ref).chest).toBe(4);
  });

  it('boven het richtdoel is het werkdoel het richtdoel; een meelifter blijft 0', () => {
    const t = stepTargets({ ...all(0), lats: 14, traps: 3 }, ref);
    expect(t.lats).toBe(10);
    expect(t.traps).toBe(0);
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
  it('geeft gedaan en gepland tegen doel, met het merkje alleen als ook gepland onder het minimum blijft', () => {
    const done = { ...all(0), biceps: 7, calves: 1.5, side_delts: 2, traps: 0 };
    const planned = { ...all(0), side_delts: 3 };
    const targets = referenceTargets();
    expect(budgetLine(done, targets, 'biceps', planned)).toEqual({ done: 7, planned: 0, target: 10, belowMin: false });
    expect(budgetLine(done, targets, 'calves', planned)).toEqual({ done: 1.5, planned: 0, target: 10, belowMin: true });
    expect(budgetLine(done, targets, 'side_delts', planned)).toEqual({ done: 2, planned: 3, target: 10, belowMin: false });
    expect(budgetLine(done, targets, 'side_delts').belowMin).toBe(true);
    // Een meelifter zonder doel krijgt nooit het merkje.
    expect(budgetLine(done, targets, 'traps', planned)).toEqual({ done: 0, planned: 0, target: 0, belowMin: false });
  });
});
