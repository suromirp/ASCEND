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
  it('keep is de gelijkspelbreker: bij gelijke vulgraad gaat eerst een set zonder keep (Warden ronde 8)', () => {
    const squat = legsA.find((x) => x.priority === 'core')!;
    const first = { ...squat, sets: 3, setTargets: undefined };
    const second = { ...squat, sets: 3, setTargets: undefined };
    const args = { slots: [first, second], maxSets: 5, targets: referenceTargets(), weekSoFar: all(0) };
    // Zonder keep gaat bij gelijke stand de achterste (I3).
    expect(trimByBudget(args).slots.map((x) => x.sets)).toEqual([3, 2]);
    expect(trimByBudget({ ...args, keep: (x) => x === second }).slots.map((x) => x.sets)).toEqual([2, 3]);
    expect(trimByBudget({ ...args, keep: (x) => x === first }).slots.map((x) => x.sets)).toEqual([3, 2]);
  });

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
      // I-299: elke doelspier die een oefening van de sessie als hoofdspier raakt en op 4 of meer stond, blijft op 4 of
      // meer; stond hij eronder, dan houdt elke oefening met hem als hoofdspier al zijn sets.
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

    it('een spier die al onder zijn minimum zat staat niet in broken, de reden blijft rand_gebroken (I-299)', () => {
      const r = trimByBudget({ slots, maxSets: 2, targets, weekSoFar: all(0) });
      expect(r.slots.map((s) => [s.id, s.sets])).toEqual([['sq', 2]]);
      expect(r.steps.map((s) => s.reason)).toEqual(['rand_gebroken', 'rand_gebroken', 'rand_gebroken']);
      expect(r.broken).toEqual([]);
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
      // fillByBudget kiest een nieuwe oefening op id, niet op de plek in de lijst.
      const fillArgs = { slots: withoutOptional(upperA), maxSets: Infinity, targets: { ...referenceTargets(), calves: 4 }, weekSoFar: rest };
      expect(reversed.fillByBudget(fillArgs)).toEqual(fillByBudget(fillArgs));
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

  it('de stap is nooit kleiner dan 2 sets door afronding (I-299)', () => {
    expect(stepTargets({ ...all(0), chest: 5.4 }, ref).chest).toBe(8);
    expect(stepTargets({ ...all(0), chest: 4.5 }, ref).chest).toBe(7);
    for (let tenth = 40; tenth <= 100; tenth++) {
      const now = tenth / 10;
      const t = stepTargets({ ...all(0), chest: now }, ref).chest;
      expect(Number.isInteger(t)).toBe(true);
      expect(t === 10 || t - now >= 2 - 1e-9).toBe(true);
    }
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

describe('fillByBudget (14.3)', () => {
  // De week zonder armen en zonder extra's: kuit 1,5, zijkant schouder 7,5, achterkant 6,25, armen 7. Werkdoel uit D4.
  const a = withoutOptional(upperA);
  const rest = weekValue([withoutOptional(upperB), withoutOptional(legsA)]);
  const reference = referenceTargets();
  const work = stepTargets(plus(rest, sessionValue(a)), reference);

  it('zonder grens: onder het minimum eerst, dan de laagste vulgraad, hoogstens 3 spieren, nooit op de kern', () => {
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
    // Hoogstens 1 set erbij per bestaande oefening.
    expect(r.added.find((x) => x.id === 'ex5')).toEqual({ id: 'ex5', sets: 1 });
  });

  it('geen tijd over: het overschot betaalt (ruil), alleen als de hoofdspier op zijn richtdoel blijft', () => {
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
    // Een ruil laat nooit stil een oefening verdwijnen: elke oefening houdt minstens 1 set.
    for (const s of a) expect(r.slots.find((x) => x.id === s.id)?.sets ?? 0).toBeGreaterThanOrEqual(1);
  });

  it('een bijwerkoefening van 1 set gaat niet weg voor een ruil, ook niet bij een groot overschot', () => {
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

  it('zonder overschot en zonder tijd blijft het tekort eerlijk staan', () => {
    const r = fillByBudget({ slots: a, maxSets: setsOf(a), targets: work, reference: all(30), weekSoFar: rest });
    expect(r.steps).toEqual([]);
    expect(r.slots).toBe(a);
    expect(r.short).toEqual(['calves', 'side_delts', 'rear_delts']);
  });

  it('het materiaal beslist de nieuwe oefening, en het plafond van 10 per sessie geldt', () => {
    const bodyweight = fillByBudget({ slots: a, maxSets: Infinity, targets: work, reference, weekSoFar: rest, allowed: (e) => e.resistance === 'bodyweight' });
    expect(bodyweight.steps.filter((x) => x.isNew).map((x) => x.id)).toEqual(['budget:bodyweight-calf-raise']);
    // Een sessie die de zijkant van de schouder al 9,5 geeft: geen set lateral raise meer erbij.
    const full: ExercisePrescription[] = [{ id: 'lr', exerciseName: 'Standing Dumbbell Lateral Raise', sets: 4, reps: '12', priority: 'accessory' }, { id: 'ohp', exerciseName: 'Barbell Overhead Press', sets: 5, reps: '6', priority: 'core' }, { id: 'lr2', exerciseName: 'Single Arm Cable Lateral Raise (With Cable In Front Of Body)', sets: 3, reps: '12', priority: 'accessory' }];
    expect(sessionValue(full).side_delts).toBe(9.5);
    const capped = fillByBudget({ slots: full, maxSets: Infinity, targets: { ...all(0), side_delts: 14 }, weekSoFar: all(0) });
    expect(capped.steps).toEqual([]);
    expect(capped.short).toEqual(['side_delts']);
  });

  it('een set erbij herhaalt bij setTargets de laatste set; hoogstens 5 sets', () => {
    const slots: ExercisePrescription[] = [
      { id: 'c', exerciseName: 'Dumbbell Curl', sets: 2, reps: '10', priority: 'accessory', setTargets: [{ repsLow: 10, repsHigh: 12, rir: 2 }, { repsLow: 10, repsHigh: 12, rir: 1 }] },
      { id: 'c5', exerciseName: 'Hammer Curl', sets: 5, reps: '10', priority: 'accessory' },
    ];
    const r = fillByBudget({ slots, maxSets: Infinity, targets: { ...all(0), biceps: 9 }, weekSoFar: all(0), allowed: () => false });
    expect(r.slots[0].setTargets!.map((t) => t.rir)).toEqual([2, 1, 1]);
    expect(r.slots[1].sets).toBe(5);
    expect(r.short).toEqual(['biceps']);
  });

  it('dezelfde invoer geeft dezelfde uitvoer en de invoer blijft heel', () => {
    const copy = structuredClone(a);
    const x = fillByBudget({ slots: a, maxSets: 17, targets: work, reference, weekSoFar: rest });
    expect(fillByBudget({ slots: a, maxSets: 17, targets: work, reference, weekSoFar: rest })).toEqual(x);
    expect(a).toEqual(copy);
  });

  it('alles op doel: er verandert niets', () => {
    const r = fillByBudget({ slots: upperA, maxSets: Infinity, targets: all(0), weekSoFar: rest });
    expect(r).toEqual({ slots: upperA, added: [], removed: [], steps: [], short: [] });
  });
});

// I-392: het volumeprofiel en inkorten op rendement per set (onderzoek Setrendement en volumeprofiel 2026-12-11).
describe('volumeprofiel', () => {
  it('groei: kern tot en met 4, extra tot 10, ruim tot 20, daarboven nauwelijks', () => {
    expect([1, 4, 4.5, 10, 11, 20, 21].map((n) => setZone('groei', n))).toEqual(['kern', 'kern', 'extra', 'extra', 'ruim', 'ruim', 'nauwelijks']);
  });
  it('kracht per hoofdoefening: kern 2, tot 4 extra, vanaf 5 nauwelijks', () => {
    expect([1, 2, 3, 4, 5].map((n) => setZone('kracht', n))).toEqual(['kern', 'kern', 'extra', 'extra', 'nauwelijks']);
  });
  it('de profielgetallen volgen het advies van het budget', () => {
    expect(VOLUME_PROFILE.groei.kern).toBe(BUDGET_ADVICE.minimum);
    expect(VOLUME_PROFILE.groei.extra).toBe(BUDGET_ADVICE.groei);
    expect(VOLUME_PROFILE.groei.ruim).toBe(BUDGET_ADVICE.groeiMax);
    expect(VOLUME_PROFILE.sessie).toBe(BUDGET_ADVICE.sessionCap);
  });
  it('de vijfde set levert minder op dan de eerste', () => {
    expect(returnLost(5, 4)).toBeLessThan(returnLost(1, 0));
  });
});

describe('trimByBudget op rendement (I-392)', () => {
  const triceps = { ...upperA.find((x) => x.id === 'ex6')!, sets: 2, setTargets: undefined };
  const biceps = { ...upperA.find((x) => x.id === 'ex7')!, sets: 2, setTargets: undefined };
  const targets = { ...referenceTargets(), biceps: 20, triceps: 8 };
  const weekSoFar = { ...all(0), biceps: 12, triceps: 5 };
  const args = { slots: [triceps, biceps], maxSets: 3, targets, weekSoFar };

  it('zonder order blijft de oude regel: eerst de spier die naar verhouding het volst zit', () => {
    expect(trimByBudget(args).slots.map((x) => x.sets)).toEqual([1, 2]);
    expect(trimByBudget({ ...args, order: 'vulgraad' }).slots.map((x) => x.sets)).toEqual([1, 2]);
  });

  it('rendement: eerst bij de spier die deze week al het meest krijgt, met de reden meeste', () => {
    const r = trimByBudget({ ...args, order: 'rendement' });
    expect(r.slots.map((x) => x.sets)).toEqual([2, 1]);
    expect(r.steps).toEqual([{ id: 'ex7', reason: 'meeste', muscle: 'biceps' }]);
  });

  it('rendement: overschot gaat eerst, ook als die spier minder sets heeft (Warden I-392)', () => {
    const r = trimByBudget({ slots: [triceps, biceps], maxSets: 3, targets: { ...targets, triceps: 4 }, weekSoFar: { ...all(0), triceps: 6, biceps: 10 }, order: 'rendement' });
    expect(r.slots.map((x) => x.sets)).toEqual([1, 2]);
    expect(r.steps).toEqual([{ id: 'ex6', reason: 'overschot', muscle: 'triceps' }]);
  });

  it('rendement: nooit onder de kern zolang het minimum voorgaat', () => {
    const r = trimByBudget({ slots: [{ ...biceps, sets: 4 }], maxSets: 2, targets, weekSoFar: all(0), whenStuck: 'minimum', order: 'rendement' });
    expect(r.slots.map((x) => x.sets)).toEqual([4]);
    expect(r.over).toBe(2);
  });

  it('rendement: een set zonder doelspier gaat eerst', () => {
    const r = trimByBudget({ slots: [{ ...biceps, sets: 3 }, triceps], maxSets: 4, targets: { ...targets, triceps: 0 }, weekSoFar, order: 'rendement' });
    expect(r.steps[0]).toEqual({ id: 'ex6', reason: 'overschot' });
  });
});
