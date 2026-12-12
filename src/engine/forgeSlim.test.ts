import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import { MUSCLE_GROUPS, type MuscleGroup } from '../models/exercise';
import type { ExercisePrescription, SessionLog, SessionTemplate, SetTarget } from '../models/training';
import { focusBlock } from './focusAdvice';
import { forgeShown } from './forgeShown';
import { focusPlan } from './focusPlan';
import { aimTargets, blockShape, focusOn, slimBudgetFor, slimMaxima, slimStrategy, slimTargets, weekAimTargets, SESSION_CAP } from './forgeSlim';
import type { Program } from '../models/program';
import { PHASE_BASIS, PHASE_BERG } from './programLayout';
import { capLineFor, capRemovedFor, capSlots, prescribedSets, setsOf } from './forgeTimeCap';
import { BUDGET_ADVICE, TARGET_MUSCLES, referenceTargets, sessionValue, trimByBudget, type Budget } from './muscleBudget';
import type { ProgramExercise, StoredStrengthProgram } from './strengthProgramStore';
import { normalizeStrengthSettings, type StrengthSettings } from './strengthSettings';
import { FORGE_CHOICES } from './settingsDefs/forge';
import { exercisesForVariant } from './substitutions';
import { weekFromRules } from './weekFromRules';

// Forge slim stap 3 (docs/visie forge slim §11 en §14): inkorten op vulgraad binnen je eigen grens, alleen bij Slim.
// Nagemaakte data: het standaardprogramma en een nagemaakt geïmporteerd programma.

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

describe('Vast verandert niets', () => {
  for (const t of [upperA, lowerA]) {
    for (const cap of [0, 45, 60] as const) {
      it(`${t.id}, grens ${cap}: zonder keuze, met Vast en met een doel precies gelijk`, () => {
        const before = forgeShown({ ...base, template: t, settings: { forgeCapStrength: cap, forgeCapLegs: cap } });
        for (const strengthModel of [{ forgeMode: 'vast' as const }, { forgeMode: 'vast' as const, strengthAim: 'lopen_bergen' as const, forgePlan: {}, budgetChanges: [] }]) {
          const after = forgeShown({ ...base, template: t, settings: { forgeCapStrength: cap, forgeCapLegs: cap, strengthModel } });
          expect(after).toEqual(before);
          expect(after.capped.byBudget).toBeUndefined();
        }
      });
    }
  }

  it('exercisesForVariant zonder budget: de korte versie laat extra weg, zoals altijd', () => {
    expect(exercisesForVariant(upperA, 'short')).toEqual(upperA.exercises!.filter((e) => e.priority !== 'optional'));
    expect(slimBudgetFor({ model: undefined, logs: [], date: DATE })).toBeUndefined();
    expect(slimBudgetFor({ model: { forgeMode: 'vast' }, logs: [], date: DATE })).toBeUndefined();
  });
});

describe('Slim binnen de grens', () => {
  for (const t of [upperA, lowerA]) {
    it(`${t.id}, grens 45: kort in op vulgraad, de kern houdt twee sets, de hoofdoefening blijft`, () => {
      const vast = forgeShown({ ...base, template: t, settings: { forgeCapStrength: 45, forgeCapLegs: 45 } });
      const slim = forgeShown({ ...base, template: t, settings: { forgeCapStrength: 45, forgeCapLegs: 45, strengthModel: SLIM } });
      expect(slim.capped.byBudget).toBe(true);
      // Dezelfde grens in werksets als Vast: nooit meer sets dan in de minuten passen (de kern kan erboven blijven).
      const maxSets = Math.floor(45 / slim.capped.perSet + 1e-9);
      expect(setsOf(slim.capped.slots)).toBeLessThanOrEqual(Math.max(maxSets, setsOf(vast.capped.slots)));
      coreKeepsTwo(t.exercises!, slim.capped.slots);
      // De hoofdoefening (de eerste kern) blijft.
      expect(slim.capped.slots[0].id).toBe(t.exercises!.find((e) => e.priority === 'core')!.id);
    });

    it(`${t.id}: er komt nooit een set bij en geen spier gaat boven ${SESSION_CAP} sets in deze training`, () => {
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

  it('het minimum per spier blijft als het past (I5, I6): met de rand breekt niets, en past het zo, dan is dat het advies', () => {
    const targets = referenceTargets();
    let fits = 0;
    for (const t of [upperA, lowerA]) {
      for (const cap of [45, 60, 75]) {
        const args = { slots: t.exercises!, fullMinutes: t.durationVariants.full, cap };
        const advice = capSlots({ ...args, budget: { targets, weekSoFar: zero() } });
        const maxSets = Math.floor(cap / advice.perSet + 1e-9);
        const strict = trimByBudget({ slots: t.exercises!, maxSets, targets, weekSoFar: zero(), whenStuck: 'minimum' });
        expect(strict.broken).toEqual([]);
        const tijd = trimByBudget({ slots: t.exercises!, maxSets, targets, weekSoFar: zero() });
        expect(advice.slots).toEqual(tijd.slots);
        if (strict.over === 0) {
          expect(tijd.broken, `${t.id} ${cap}`).toEqual([]);
          expect(advice.slots).toEqual(strict.slots);
          fits++;
        }
      }
    }
    expect(fits).toBeGreaterThan(0);
  });

  it('met de rand houdt Slim de zijkant van de schouder (alleen zijwaarts heffen, hoofdspier) op zijn minimum', () => {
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

  it('een spier die deze week al vol zit levert eerst in', () => {
    // De borst kreeg deze week al 12 sets; de triceps nog niets. Slim haalt eerder borst weg dan triceps.
    const weekSoFar = { ...zero(), chest: 12, front_delts: 8 };
    const r = capSlots({ slots: upperA.exercises!, fullMinutes: upperA.durationVariants.full, cap: 45, budget: { targets: referenceTargets(), weekSoFar } });
    const empty = capSlots({ slots: upperA.exercises!, fullMinutes: upperA.durationVariants.full, cap: 45, budget: { targets: referenceTargets(), weekSoFar: zero() } });
    expect(sessionValue(r.slots).chest).toBeLessThan(sessionValue(empty.slots).chest + 1e-9);
    expect(sessionValue(r.slots).triceps).toBeGreaterThanOrEqual(sessionValue(empty.slots).triceps - 1e-9);
  });

  it('zonder grens of als het past doet Slim niets', () => {
    const slim = forgeShown({ ...base, template: upperA, settings: { strengthModel: SLIM } });
    expect(slim.capped.slots).toEqual(slim.all);
    expect(slim.capped.setsRemoved).toBe(0);
    expect(slim.capped.byBudget).toBeUndefined();
  });

  it('deterministisch en de planning blijft: dezelfde invoer geeft hetzelfde, niets van de invoer verandert', () => {
    const settings = { forgeCapStrength: 45 as const, strengthModel: { ...SLIM, strengthAim: 'kracht' as const } };
    const frozen = JSON.stringify({ upperA, settings });
    const a = forgeShown({ ...base, template: upperA, settings });
    const b = forgeShown({ ...base, template: upperA, settings });
    expect(a).toEqual(b);
    expect(JSON.stringify({ upperA, settings })).toBe(frozen);
  });

  it('de regel en de telling bij de oefening tellen bij Slim ook de kern', () => {
    // Een week waarin de rug al vol zit: dan levert ook de kern (roeien) sets in.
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

describe('de korte versie bij Slim', () => {
  it('evenveel werksets als zonder extra, gekozen op vulgraad; de kern houdt twee sets', () => {
    const budget = { targets: referenceTargets(), weekSoFar: zero() };
    const vast = exercisesForVariant(upperA, 'short');
    const slim = exercisesForVariant(upperA, 'short', budget);
    expect(setsOf(slim)).toBe(setsOf(vast));
    coreKeepsTwo(upperA.exercises!, slim);
    // Volledig en minimum blijven zoals ze zijn.
    expect(exercisesForVariant(upperA, 'full', budget)).toBe(upperA.exercises);
    expect(exercisesForVariant(upperA, 'minimum', budget)).toEqual(exercisesForVariant(upperA, 'minimum'));
  });

  it('via forgeShown met de korte versie', () => {
    const slim = forgeShown({ ...base, template: upperA, variant: 'short', settings: { strengthModel: SLIM } });
    expect(setsOf(slim.capped.slots)).toBe(setsOf(exercisesForVariant(upperA, 'short')));
  });
});

describe('het programmapad (forgeSlotsFor, A4)', () => {
  const sets = (n: number): SetTarget[] => Array.from({ length: n }, () => ({ repsLow: 8, repsHigh: 10, rir: 2 }));
  const pe = (name: string, n: number): ProgramExercise => ({ name, sets: sets(n) });
  const program: StoredStrengthProgram = {
    name: 'Nagemaakt',
    startMonday: '2026-11-30',
    cycleCount: 1,
    importedOn: '2026-11-30',
    days: [{ templateId: 'tpl_upper_a', name: 'Boven', cycles: [[pe('Barbell Bench Press', 4), pe('Bent-Over Underhand Grip Barbell Row', 4), pe('Underhand Grip Cable Lat Pulldown', 4), pe('Seated Cable Row', 4), pe('Cable Face Pull', 3), pe('Dumbbell Preacher Curl', 3)]] }],
  };

  it('een geïmporteerd programma wordt bij Slim ook op vulgraad ingekort, bij Vast niet', () => {
    const vast = forgeShown({ ...base, template: upperA, settings: { forgeCapStrength: 45, strengthModel: { program } } });
    const slim = forgeShown({ ...base, template: upperA, settings: { forgeCapStrength: 45, strengthModel: { program, forgeMode: 'slim' } } });
    expect(slim.all.map((s) => s.id)).toEqual(vast.all.map((s) => s.id));
    expect(slim.all[0].id).toMatch(/^mf-/);
    expect(vast.capped.byBudget).toBeUndefined();
    expect(slim.capped.byBudget).toBe(true);
    coreKeepsTwo(slim.all, slim.capped.slots);
    // Rug staat dubbel in dit programma: Slim haalt daar meer weg dan bij de borst.
    const before = sessionValue(slim.all);
    const after = sessionValue(slim.capped.slots);
    expect(before.upper_back - after.upper_back).toBeGreaterThanOrEqual(before.chest - after.chest);
  });

  it('de rest van de week via de planning telt mee (gedaan plus gepland, zonder deze sessie)', () => {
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

describe('het richtdoel per doel', () => {
  const target = (aim: Parameters<typeof slimTargets>[0], m: MuscleGroup) => slimTargets(aim)[m];
  it('hypertrofie is het advies: elke doelspier op groei', () => {
    expect(slimTargets('hypertrofie')).toEqual(referenceTargets());
    expect(slimBudgetFor({ model: SLIM, logs: [], date: DATE })!.targets).toEqual(referenceTargets());
  });
  it('kracht: elke doelspier op kracht', () => {
    for (const m of TARGET_MUSCLES) expect(target('kracht', m)).toBe(BUDGET_ADVICE.kracht);
  });
  it('E1.2 algemene fitheid: elke doelspier 6, hoogstens 10', () => {
    for (const m of TARGET_MUSCLES) {
      expect(target('fitheid', m)).toBe(6);
      expect(slimMaxima('fitheid')[m]).toBe(10);
    }
    expect(target('fitheid', 'core')).toBe(0);
    expect(slimMaxima('fitheid').core).toBe(0);
  });
  it('sterk voor de berg (besluit 2026-12-05): benen 8, kuit 6, borst, brede rug en schouders opzij 6, de rest van het bovenlichaam 4, scheen en romp 2', () => {
    // Was: kuit 8 (nu 6, ontwerp 5.1).
    for (const m of ['quadriceps', 'hamstrings', 'glutes'] as const) expect(target('lopen_bergen', m)).toBe(8);
    expect(target('lopen_bergen', 'calves')).toBe(6);
    // Was: borst, brede rug en schouders opzij 4 (nu 6); schouders achter, biceps en triceps blijven 4.
    for (const m of ['chest', 'lats', 'side_delts'] as const) expect(target('lopen_bergen', m)).toBe(6);
    for (const m of ['rear_delts', 'biceps', 'triceps'] as const) expect(target('lopen_bergen', m)).toBe(4);
    // Nieuw: de romp 2.
    expect(target('lopen_bergen', 'core')).toBe(2);
    expect(target('hypertrofie', 'core')).toBe(0);
    // I-304: bovenrug met voorrang, de bovenkant van onderhoud.
    expect(target('lopen_bergen', 'upper_back')).toBe(6);
    expect(target('lopen_bergen', 'tibialis')).toBe(2);
    expect(target('lopen_bergen', 'lower_back')).toBe(0);
    expect(target('hypertrofie', 'tibialis')).toBe(0);
  });
});

describe('de maxima uit het onderzoek', () => {
  it('sterk voor de berg: benen en kuit 10, rug 15, schouders 9, borst en armen 6, romp en scheen 4; hypertrofie groei tot 20; meelifters 0', () => {
    const run = slimMaxima('lopen_bergen');
    for (const m of ['quadriceps', 'hamstrings', 'glutes', 'calves'] as const) expect(run[m]).toBe(10);
    // Was: alles 6. Nu brede rug en bovenrug 15, schouders opzij en achter 9; borst, biceps en triceps blijven 6.
    for (const m of ['lats', 'upper_back'] as const) expect(run[m]).toBe(15);
    for (const m of ['side_delts', 'rear_delts'] as const) expect(run[m]).toBe(9);
    for (const m of ['chest', 'biceps', 'triceps'] as const) expect(run[m]).toBe(6);
    expect(run.core).toBe(4);
    expect(run.tibialis).toBe(4);
    expect(run.lower_back).toBe(0);
    for (const m of TARGET_MUSCLES) expect(slimMaxima('hypertrofie')[m]).toBe(20);
    expect(slimMaxima('hypertrofie').tibialis).toBe(0);
  });
  it('een doel komt nooit boven zijn maximum, ook niet met focus', () => {
    for (const aim of ['hypertrofie', 'kracht', 'lopen_bergen', 'fitheid'] as const) {
      const t = slimTargets(aim, { focus: [...TARGET_MUSCLES, 'tibialis'] });
      const max = slimMaxima(aim);
      for (const m of TARGET_MUSCLES) expect(t[m], `${aim} ${m}`).toBeLessThanOrEqual(max[m]);
    }
  });
});

describe('focus uit forgePlan (F1)', () => {
  const model = (from: string): StrengthSettings => ({ forgeMode: 'slim', forgePlan: { s1: { focus: { muscles: ['glutes', 'side_delts'], from } } } });
  it('focus geldt pas vanaf de dag van kiezen, en alleen voor de actieve strategie', () => {
    expect(focusOn(model('2026-12-01'), 's1', DATE)).toEqual(['glutes', 'side_delts']);
    expect(focusOn(model('2026-12-05'), 's1', DATE)).toBeUndefined();
    expect(focusOn(model('2026-12-01'), 's2', DATE)).toBeUndefined();
    expect(focusOn(model('2026-12-01'), undefined, DATE)).toBeUndefined();
  });
  it('een klaar blok houdt de focus tot een Akkoord op een nieuwe (focusOn heeft geen einde)', () => {
    // from 2026-12-01 en 8 weken: het blok is klaar vanaf 2027-01-26.
    expect(focusBlock({ focus: { muscles: ['glutes'], from: '2026-12-01' }, date: '2027-02-15' }).state).toBe('klaar');
    expect(focusOn(model('2026-12-01'), 's1', '2027-02-15')).toEqual(['glutes', 'side_delts']);
    expect(focusOn(model('2026-12-01'), 's1', '2027-06-01')).toEqual(['glutes', 'side_delts']);
    // Een lege focus is geen focus.
    expect(focusOn({ forgeMode: 'slim', forgePlan: { s1: { focus: { muscles: [], from: '2026-12-01' } } } }, 's1', DATE)).toBeUndefined();
  });
  it('een meegegeven slim-budget (vastgelegd bij de start) wordt niet opnieuw gelezen', () => {
    const settings = { forgeCapStrength: 45 as const, strengthModel: SLIM };
    const live = forgeShown({ ...base, template: upperA, settings });
    const frozen = forgeShown({ ...base, template: upperA, settings, slim: undefined });
    const vast = forgeShown({ ...base, template: upperA, settings: { forgeCapStrength: 45 } });
    expect(frozen.capped.slots).toEqual(vast.capped.slots);
    expect(live.capped.byBudget).toBeDefined();
    const start = slimBudgetFor({ model: SLIM, logs: [], date: DATE })!;
    const zelfde = forgeShown({ ...base, template: upperA, settings, slim: start });
    expect(zelfde.capped.slots).toEqual(live.capped.slots);
  });
  it('hypertrofie: focusspieren keer 1,5 (15), de rest houdt groei', () => {
    const t = slimBudgetFor({ model: model('2026-12-01'), logs: [], date: DATE, week: { strategyId: 's1' } })!.targets;
    expect(t.glutes).toBe(15);
    expect(t.side_delts).toBe(15);
    expect(t.chest).toBe(BUDGET_ADVICE.groei);
  });
  it('sterk voor de berg: focus op schouders opzij gaat van 6 naar 9 (het maximum), focus op biceps van 4 naar 6 en niet verder', () => {
    // Was: schouders opzij 6 (van 4 naar het maximum 6). Nu 6 keer anderhalf is 9, precies het nieuwe maximum.
    const t = slimTargets('lopen_bergen', { focus: ['side_delts', 'glutes', 'biceps'] });
    expect(t.side_delts).toBe(9);
    // De bewaking van het maximum verhuist naar de biceps: 4 keer anderhalf is 6, het maximum 6.
    expect(t.biceps).toBe(6);
    expect(t.glutes).toBe(10);
  });
  it('zonder strategie-id verandert er niets', () => {
    expect(slimBudgetFor({ model: model('2026-12-01'), logs: [], date: DATE })!.targets).toEqual(referenceTargets());
  });
});

describe('K1: benen naar 6 bij drie of meer beenzware duurdagen', () => {
  const RUN: StrengthSettings = { forgeMode: 'slim', strengthAim: 'lopen_bergen' };
  // Week van maandag 2026-11-30; de krachttraining is woensdag 2 december.
  const week = (ids: string[]) => ids.map((templateId, i) => ({ id: `r${i}`, templateId, scheduledDate: `2026-12-0${3 + i}`, status: 'planned' as const }));
  const legsOf = (t: Budget) => [t.quadriceps, t.hamstrings, t.glutes, t.calves];
  it('drie beenzware duurdagen: quadriceps, hamstrings en bil naar 6, de kuit blijft 6', () => {
    const planned = week(['tpl_hill_intervals', 'tpl_hills_descent', 'tpl_mountain_hike']);
    const b = slimBudgetFor({ model: RUN, logs: [], date: DATE, week: { planned, templates, today: DATE } })!;
    // Was [6, 6, 6, 8]: de kuit staat nu op 6.
    expect(legsOf(b.targets)).toEqual([6, 6, 6, 6]);
  });
  it('twee beenzware dagen en een rustige loop: niets verandert', () => {
    const planned = week(['tpl_hill_intervals', 'tpl_hills_descent', 'tpl_easy_run']);
    const b = slimBudgetFor({ model: RUN, logs: [], date: DATE, week: { planned, templates, today: DATE } })!;
    // Was [8, 8, 8, 8]: de kuit staat nu op 6.
    expect(legsOf(b.targets)).toEqual([8, 8, 8, 6]);
  });
  it('twee op één dag telt als één dag', () => {
    const planned = week(['tpl_hill_intervals', 'tpl_hills_descent', 'tpl_mountain_hike']).map((s, i) => (i === 2 ? { ...s, scheduledDate: '2026-12-03' } : s));
    const b = slimBudgetFor({ model: RUN, logs: [], date: DATE, week: { planned, templates, today: DATE } })!;
    expect(b.targets.quadriceps).toBe(8);
  });
  it('geldt bij elk doel: hypertrofie zakt de benen van 10 naar 6', () => {
    const planned = week(['tpl_hill_intervals', 'tpl_hills_descent', 'tpl_mountain_hike']);
    const b = slimBudgetFor({ model: SLIM, logs: [], date: DATE, week: { planned, templates, today: DATE } })!;
    expect(legsOf(b.targets)).toEqual([6, 6, 6, 10]);
  });
  it('focus op bil wint niet van K1', () => {
    expect(slimTargets('hypertrofie', { focus: ['glutes'], legHeavyDays: 3 }).glutes).toBe(6);
  });
});

describe('Wat eerst weggaat (I-392)', () => {
  it('het advies is rendement en de keuze komt via slimBudgetFor bij het inkorten aan', () => {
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
  it('het advies is tijd; minimum gaat mee naar het inkorten', () => {
    expect(slimBudgetFor({ model: SLIM, logs: [], date: DATE })!.whenStuck).toBe('tijd');
    expect(slimBudgetFor({ model: { forgeMode: 'slim', forgeWhenStuck: 'minimum' }, logs: [], date: DATE })!.whenStuck).toBe('minimum');
  });
});

describe('Krachtblok-wizard: het doel per spier bij Slim en Vast (aimTargets)', () => {
  const levelsModel = (mode: 'slim' | 'vast'): StrengthSettings => ({
    forgeMode: mode,
    strengthAim: 'lopen_bergen',
    forgePlan: { s1: { focus: { muscles: ['lats', 'upper_back', 'rear_delts'], from: '2026-12-01', levels: { rug: 'meer' } } } },
  });
  const block = { days: 4, minutes: 60 };
  it('E1.5: dezelfde doelen bij Vast en Slim', () => {
    for (const aim of ['hypertrofie', 'kracht', 'lopen_bergen', 'fitheid'] as const) {
      expect(aimTargets({ model: { forgeMode: 'vast', strengthAim: aim }, date: DATE }), aim).toEqual(aimTargets({ model: { forgeMode: 'slim', strengthAim: aim }, date: DATE }));
      expect(aimTargets({ model: { forgeMode: 'vast', strengthAim: aim }, date: DATE }), aim).toEqual(slimTargets(aim));
    }
    expect(aimTargets({ model: levelsModel('vast'), date: DATE, strategyId: 's1', block })).toEqual(aimTargets({ model: levelsModel('slim'), date: DATE, strategyId: 's1', block }));
  });
  it('E1.15: een blok met niveaus leest focusPlan, ook in slimBudgetFor', () => {
    const t = aimTargets({ model: levelsModel('slim'), date: DATE, strategyId: 's1', block });
    expect(t).toEqual(focusPlan({ aim: 'lopen_bergen', ...block, levels: { rug: 'meer' } }).targets);
    expect(t.lats).toBe(15);
    expect(slimBudgetFor({ model: levelsModel('slim'), logs: [], date: DATE, week: { strategyId: 's1', block } })!.targets).toEqual(t);
    // Voor de dag van kiezen geldt het niveau nog niet.
    expect(aimTargets({ model: levelsModel('slim'), date: '2026-11-30', strategyId: 's1', block })).toEqual(slimTargets('lopen_bergen'));
  });
  it('E1.15: een blok zonder niveaus geeft dezelfde getallen als voor de wijziging (focusTargets)', () => {
    const old: StrengthSettings = { forgeMode: 'slim', forgePlan: { s1: { focus: { muscles: ['glutes', 'side_delts'], from: '2026-12-01' } } } };
    expect(aimTargets({ model: old, date: DATE, strategyId: 's1' })).toEqual(slimTargets('hypertrofie', { focus: ['glutes', 'side_delts'] }));
    expect(aimTargets({ model: old, date: DATE, strategyId: 's1' }).glutes).toBe(15);
    // Week per spier liet de oude focus altijd weg, en blijft dat doen.
    expect(aimTargets({ model: old, date: DATE, strategyId: 's1', oldFocus: false })).toEqual(referenceTargets());
  });
  it('E1.14: een eigen doel uit budgetChanges gaat voor het niveau', () => {
    const model: StrengthSettings = { ...levelsModel('slim'), budgetChanges: [{ date: '2026-12-02', muscle: 'chest', from: 6, to: 5, reason: 'zelf ingesteld' }] };
    expect(aimTargets({ model, date: DATE, strategyId: 's1', block }).chest).toBe(5);
  });
  it('de vorm van het blok: aantal trainingen en de gemiddelde volle duur', () => {
    const t = [{ id: 'a', durationVariants: { full: 60 } }, { id: 'b', durationVariants: { full: 75 } }, { id: 'c', durationVariants: { full: 45 } }];
    expect(blockShape({ sessionsPerWeek: 2, sessionTemplateIds: ['a', 'b', 'c'] }, t)).toEqual({ days: 2, minutes: 68 });
    expect(blockShape({ sessionsPerWeek: 2, sessionTemplateIds: ['x'] }, t)).toEqual({ days: 2, minutes: 60 });
    expect(blockShape(undefined, t)).toBeUndefined();
  });
});

describe('Krachtblok-wizard E1.1: nieuwe labels, dezelfde opgeslagen waarden', () => {
  it('een oude back-up met uiterlijk heet nu Hypertrofie (spieropbouw) en houdt dezelfde doelen per spier', () => {
    const model = normalizeStrengthSettings({ forgeMode: 'slim', strengthAim: 'uiterlijk' });
    expect(model?.strengthAim).toBe('hypertrofie');
    expect(FORGE_CHOICES.krachtDoel.options.find((o) => o.value === model?.strengthAim)?.label).toBe('Hypertrofie (spieropbouw)');
    expect(aimTargets({ model, date: '2026-12-09' })).toEqual(referenceTargets());
  });

  it('de vier labels horen bij de vier opgeslagen waarden', () => {
    expect(FORGE_CHOICES.krachtDoel.options.map((o) => [o.value, o.label])).toEqual([
      ['hypertrofie', 'Hypertrofie (spieropbouw)'],
      ['kracht', 'Maximale kracht'],
      ['lopen_bergen', 'Sterk voor de berg'],
      ['fitheid', 'Algemene fitheid'],
    ]);
  });
});

const nodeFs = (await import('node:' + 'fs')) as { readFileSync: (url: URL, encoding: string) => string };

describe('Krachtblok-wizard fase 2: één bron voor de week-invoer van aimTargets', () => {
  const t = [{ id: 'a', durationVariants: { full: 60 } }, { id: 'b', durationVariants: { full: 75 } }];
  // Nagemaakt programma: eerst vier weken basis, dan vier weken bergcapaciteit.
  const program = {
    id: 'p', name: 'Test', startDate: '2026-11-02',
    phases: [{ id: PHASE_BASIS, name: 'BASIS', order: 1, weekCount: 4 }, { id: PHASE_BERG, name: 'BERG', order: 2, weekCount: 4 }],
  } as Program;
  it('blockShape laat de gekozen minuten van het blok voorgaan op de duur van de trainingen', () => {
    expect(blockShape({ sessionsPerWeek: 2, sessionTemplateIds: ['a', 'b'], minutesPerSession: 45 }, t)).toEqual({ days: 2, minutes: 45 });
    // Zonder of met een kapotte waarde: de gemiddelde volle duur, zoals voorheen.
    expect(blockShape({ sessionsPerWeek: 2, sessionTemplateIds: ['a', 'b'] }, t)).toEqual({ days: 2, minutes: 68 });
    for (const bad of [0, -60, Number.NaN, 500, '60' as unknown as number]) {
      expect(blockShape({ sessionsPerWeek: 2, sessionTemplateIds: ['a', 'b'], minutesPerSession: bad }, t)).toEqual({ days: 2, minutes: 68 });
    }
  });
  it('blockShape vult de fase van je doel op de dag', () => {
    const s = { sessionsPerWeek: 3, sessionTemplateIds: ['a'] };
    expect(blockShape(s, t, { program, date: '2026-11-04' })?.phaseId).toBe(PHASE_BASIS);
    expect(blockShape(s, t, { program, date: '2026-12-02' })?.phaseId).toBe(PHASE_BERG);
    expect(blockShape(s, t, { program, date: '2027-06-01' })?.phaseId).toBeUndefined();
    expect(blockShape(s, t, { program: null, date: '2026-12-02' })?.phaseId).toBeUndefined();
  });
  it('slimStrategy geeft de fase mee, dus benen op Meer valt in bergcapaciteit af', () => {
    const strategy = { id: 's1', sessionsPerWeek: 3, sessionTemplateIds: ['a', 'b'], minutesPerSession: 75 };
    const shape = slimStrategy(strategy, t, { program, date: DATE });
    expect(shape).toEqual({ strategyId: 's1', block: { days: 3, minutes: 75, phaseId: PHASE_BERG } });
    const model: StrengthSettings = { forgeMode: 'slim', forgePlan: { s1: { focus: { muscles: ['quadriceps', 'hamstrings', 'glutes'], from: '2026-12-01', levels: { benen: 'meer' } } } } };
    expect(aimTargets({ model, date: DATE, ...shape }).quadriceps).toBe(10);
    expect(aimTargets({ model, date: DATE, strategyId: 's1', block: { days: 3, minutes: 75 } }).quadriceps).toBe(15);
  });
  it('weekAimTargets is het doel van slimBudgetFor, met de beenzware dagen uit de planning', () => {
    const model: StrengthSettings = { forgeMode: 'slim', strengthAim: 'lopen_bergen', forgePlan: { s1: { focus: { muscles: ['lats', 'upper_back', 'rear_delts'], from: '2026-12-01', levels: { rug: 'meer' } } } } };
    const planned = ['tpl_hill_intervals', 'tpl_hills_descent', 'tpl_mountain_hike'].map((templateId, i) => ({ id: `r${i}`, templateId, scheduledDate: `2026-12-0${3 + i}`, status: 'planned' as const }));
    const week = { planned, templates, today: DATE, strategyId: 's1', block: { days: 4, minutes: 60 } };
    const targets = weekAimTargets({ model, logs: [], date: DATE, week });
    expect(targets).toEqual(slimBudgetFor({ model, logs: [], date: DATE, week })!.targets);
    // Drie beenzware dagen: de beenregel zet de benen op 6, ook bij Vast (Week per spier).
    expect(targets.quadriceps).toBe(6);
    expect(weekAimTargets({ model: { ...model, forgeMode: 'vast' }, logs: [], date: DATE, week })).toEqual(targets);
  });
  // Fase 2b (docs/beslissingen/2026-12-05-krachtblok-fase-2b-capaciteit.md): de opzet uit splitType gaat mee.
  it('blockShape geeft een bekende opzet uit splitType mee, een onbekende niet', () => {
    expect(blockShape({ sessionsPerWeek: 4, sessionTemplateIds: ['a'], minutesPerSession: 60, splitType: 'upper_lower' }, t)).toEqual({ days: 4, minutes: 60, layout: 'upper_lower' });
    expect(blockShape({ sessionsPerWeek: 4, sessionTemplateIds: ['a'], minutesPerSession: 60, splitType: 'ppl' }, t)).toEqual({ days: 4, minutes: 60 });
  });
  it('voorbeeld 2 uit 3.7: Forge en Week per spier krijgen hetzelfde doel als de week uit de regel', () => {
    const levels = { rug: 'meer', borst: 'meer', armen: 'meer' } as const;
    const model: StrengthSettings = { forgeMode: 'slim', strengthAim: 'hypertrofie', forgePlan: { s1: { focus: { muscles: ['lats'], from: '2026-12-01', levels } } } };
    for (const layout of ['auto', 'upper_lower'] as const) {
      const fromRules = weekFromRules({ days: 4, minutes: 60, aim: 'hypertrofie', levels, layout }).targets;
      expect(aimTargets({ model, date: DATE, strategyId: 's1', block: { days: 4, minutes: 60, layout } }), layout).toEqual(fromRules);
    }
    expect(aimTargets({ model, date: DATE, strategyId: 's1', block: { days: 4, minutes: 60 } }).chest).toBe(15);
    expect(aimTargets({ model, date: DATE, strategyId: 's1', block: { days: 4, minutes: 60, layout: 'upper_lower' } }).chest).toBe(12);
  });
  it('Week per spier, Forge, Vandaag en de uitleg lezen dezelfde bron (scan)', () => {
    const read = (f: string) => nodeFs.readFileSync(new URL(f, import.meta.url), 'utf8');
    const hook = read('../components/forge/useMuscleWeek.ts');
    expect(hook).toContain('weekAimTargets(');
    expect(hook).toContain('slimStrategy(');
    expect(hook).not.toMatch(/[^k]aimTargets\(/);
    for (const file of ['../components/forge/ForgeWorkout.tsx', '../components/TrainingGuideSheet.tsx', '../pages/Today.tsx', '../components/forge/useMuscleWeek.ts']) {
      const text = read(file);
      expect(text, file).not.toMatch(/\bblockShape\(/);
      const calls = text.match(/slimStrategy\([^;]*/g) ?? [];
      expect(calls.length, file).toBeGreaterThan(0);
      for (const call of calls) expect(call, file).toMatch(/program/);
    }
  });
});
