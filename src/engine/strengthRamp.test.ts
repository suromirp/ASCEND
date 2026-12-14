// ASCEND: tests voor de opbouw van een nieuw Krachtblok (I-385, besluit 2026-12-12-opbouw-krachtblok.md).
// Testdata is het standaardprogramma en nagemaakte weken.

import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import { MUSCLE_GROUPS, type MuscleGroup } from '../models/exercise';
import type { ExercisePrescription, SessionLog } from '../models/training';
import type { WeekVolume } from './muscleVolume';
import { weekValue, type Budget } from './muscleBudget';
import { muscleWeekTargets } from './muscleWeekTargets';
import {
  rampEntryFor, rampGrow, rampOn, rampOverviewLine, rampPreview, rampFullLabel, rampSets, rampSlot, rampSlotFactor, rampSlots, rampTrainingCap, rampWeek, rampWorkoutLine,
  trainingGrow, withRampFull,
} from './strengthRamp';
import { setsOf } from './prescribedSets';
import { addDays } from '../utils/dates';
import { currentTrainingSets } from './muscleBudget';
import { overviewView } from './krachtblokWizard';
import type { RampEntry, StrengthSettings } from './strengthSettings';
import { cleanForgePlan } from './strengthSettings';

const budget = (f: (m: MuscleGroup) => number): Budget => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, f(m)])) as Budget;
const only = (sets: Partial<Record<MuscleGroup, number>>): Budget => budget((m) => sets[m] ?? 0);
const week = (weekStart: string, sets: Partial<Record<MuscleGroup, number>>): WeekVolume => ({ weekStart, sets: only(sets), unknownSets: 0 });

// Maandag 7 december 2026 begint het blok; de weken ervoor zijn nagemaakt.
const FROM = '2026-12-07';
const entry = (start: Partial<Record<MuscleGroup, number>>, full: Partial<Record<MuscleGroup, number>>): RampEntry => ({ from: FROM, start, full, at: '2026-12-07T10:00:00.000Z' });

describe('rampGrow: hooguit het percentage of 1 set per week', () => {
  it('stijgt 1 set zolang 20 procent minder dan een set is', () => {
    expect(rampGrow(0, 0.2)).toBe(1);
    expect(rampGrow(3, 0.2)).toBe(4);
    expect(rampGrow(5, 0.2)).toBe(6);
  });
  it('stijgt nooit meer dan het percentage boven 5 sets, afgerond naar beneden', () => {
    expect(rampGrow(10, 0.2)).toBe(12);
    expect(rampGrow(5.4, 0.2)).toBe(6);
    expect(rampGrow(10, 0.1)).toBe(11);
    expect(rampGrow(15, 0.15)).toBe(17);
  });
});

describe('rampEntryFor: start bij het echte volume', () => {
  it('neemt de mediaan van de laatste vier weken met logs en het volle volume van het blok', () => {
    const weeks = [week('2026-11-09', { chest: 2 }), week('2026-11-16', { chest: 4 }), week('2026-11-23', { chest: 6 }), week('2026-11-30', { chest: 4 })];
    const made = rampEntryFor({ weeks, today: '2026-12-08', full: only({ chest: 10, quadriceps: 8 }), at: '2026-12-08T09:00:00.000Z' });
    expect(made).toEqual({ from: FROM, start: { chest: 4, quadriceps: 0 }, full: { chest: 10, quadriceps: 8 }, at: '2026-12-08T09:00:00.000Z', perTraining: {} });
  });
  it('geeft niets als je al op het volle volume zit', () => {
    const weeks = [week('2026-11-30', { chest: 12 })];
    expect(rampEntryFor({ weeks, today: '2026-12-08', full: only({ chest: 10 }), at: '2026-12-08T09:00:00.000Z' })).toBeUndefined();
  });
});

describe('rampWeek: het weekdoel tijdens de opbouw', () => {
  const e = entry({ chest: 4, quadriceps: 0 }, { chest: 10, quadriceps: 3 });

  it('week 1 is het echte volume, ook onder het minimum van 4', () => {
    const w = rampWeek({ entry: e, weeks: [], date: '2026-12-09', step: 0.2 })!;
    expect(w.week).toBe(1);
    expect(w.targets.chest).toBe(4);
    expect(w.targets.quadriceps).toBe(0);
    expect(w.ratio.chest).toBeCloseTo(0.4);
    // Een spier die niet in het blok zit doet niet mee.
    expect(w.ratio.biceps).toBe(1);
  });

  it('stapt op wat je echt deed, nooit omlaag', () => {
    // Week 1 deed je 4 sets borst: week 2 hooguit 5.
    const done = [week(FROM, { chest: 4, quadriceps: 1 })];
    expect(rampWeek({ entry: e, weeks: done, date: '2026-12-14', step: 0.2 })!.targets.chest).toBe(5);
    // Deed je maar 2: het doel zakt niet onder dat van week 1.
    const less = [week(FROM, { chest: 2 })];
    expect(rampWeek({ entry: e, weeks: less, date: '2026-12-14', step: 0.2 })!.targets.chest).toBe(4);
    // Een week zonder krachtlog: het doel blijft staan.
    expect(rampWeek({ entry: e, weeks: [], date: '2026-12-14', step: 0.2 })!.targets.chest).toBe(4);
  });

  it('nooit boven het volle volume, en klaar als elke spier er is', () => {
    const done = [week(FROM, { chest: 9, quadriceps: 3 })];
    expect(rampWeek({ entry: e, weeks: done, date: '2026-12-14', step: 0.2 })).toBeUndefined();
  });

  it('niets voor het blok begint', () => {
    expect(rampWeek({ entry: e, weeks: [], date: '2026-12-06', step: 0.2 })).toBeUndefined();
  });
});

describe('rampSlotFactor en rampSlot: Forge geeft minder sets, ook bij Vast', () => {
  const { templates } = buildDefaultProgramData();
  const upperA = templates.find((t) => t.id === 'tpl_upper_a')!.exercises!;
  const full = weekValue([upperA]);

  it('de hoofdspier van de oefening bepaalt het deel, en er blijft minstens 1 set', () => {
    const ratio = budget(() => 0.5);
    for (const slot of upperA) {
      const f = rampSlotFactor(slot, ratio);
      expect(f).toBeGreaterThan(0);
      expect(f).toBeLessThanOrEqual(1);
      const out = rampSlot(slot, ratio);
      const sets = (s: ExercisePrescription) => s.setTargets?.length || s.sets;
      expect(sets(out)).toBeGreaterThanOrEqual(1);
      expect(sets(out)).toBeLessThanOrEqual(sets(slot));
    }
    const less = weekValue([upperA.map((s) => rampSlot(s, ratio))]);
    expect(less.chest).toBeLessThan(full.chest);
  });

  it('zonder opbouw (deel 1) verandert er niets', () => {
    const ratio = budget(() => 1);
    for (const slot of upperA) expect(rampSlot(slot, ratio)).toEqual(slot);
  });
});

describe('rampOn: de opbouw van het actieve blok', () => {
  const model = (extra: Partial<StrengthSettings> = {}): StrengthSettings => ({ forgePlan: { blok: { ramp: entry({ chest: 4 }, { chest: 10 }) } }, ...extra });

  it('geldt voor het blok met de opbouw, bij Vast net als bij Slim', () => {
    expect(rampOn({ model: model(), strategyId: 'blok', logs: [], date: '2026-12-09' })?.targets.chest).toBe(4);
    expect(rampOn({ model: model({ forgeMode: 'slim' }), strategyId: 'blok', logs: [], date: '2026-12-09' })?.targets.chest).toBe(4);
    expect(rampOn({ model: model(), strategyId: 'ander', logs: [], date: '2026-12-09' })).toBeUndefined();
  });

  it('de instelling uit: meteen het volle volume', () => {
    expect(rampOn({ model: model({ rampOn: false }), strategyId: 'blok', logs: [], date: '2026-12-09' })).toBeUndefined();
  });

  it('Deze week volle volume geldt alleen die week', () => {
    const tapped = withRampFull(model(), 'blok', '2026-12-10');
    expect(tapped.forgePlan?.blok.rampFull).toEqual([FROM]);
    expect(rampOn({ model: tapped, strategyId: 'blok', logs: [], date: '2026-12-09' })).toBeUndefined();
    expect(rampOn({ model: tapped, strategyId: 'blok', logs: [], date: '2026-12-15' })?.targets.chest).toBe(4);
    // Twee keer tikken schrijft één regel.
    expect(withRampFull(tapped, 'blok', '2026-12-09').forgePlan?.blok.rampFull).toEqual([FROM]);
  });

  it('een lichte of rustig-terug-week gaat voor', () => {
    const light = model();
    light.forgePlan!.blok.lightWeeks = [{ weekStart: FROM, setsFactor: 0.5, from: 'pauze', at: '2026-12-07T10:00:00.000Z' }];
    expect(rampOn({ model: light, strategyId: 'blok', logs: [], date: '2026-12-09' })).toBeUndefined();
  });

  it('een back-up houdt de opbouw en de getikte weken; een kapotte opbouw valt weg', () => {
    const clean = cleanForgePlan({ blok: { ramp: entry({ chest: 4 }, { chest: 10 }), rampFull: [FROM, 'nee'] }, kapot: { ramp: { from: 'gisteren' } } });
    expect(clean?.blok).toEqual({ ramp: entry({ chest: 4 }, { chest: 10 }), rampFull: [FROM] });
    expect(clean?.kapot).toEqual({});
  });

  it('een back-up houdt perTraining; een oudere opbouw zonder het veld leest ongewijzigd in en krijgt het niet', () => {
    const per: RampEntry = { ...entry({ chest: 4 }, { chest: 10 }), perTraining: { start: 7 } };
    expect(cleanForgePlan({ blok: { ramp: per } })?.blok).toEqual({ ramp: per });
    expect(cleanForgePlan({ blok: { ramp: entry({ chest: 4 }, { chest: 10 }) } })?.blok?.ramp).toEqual(entry({ chest: 4 }, { chest: 10 }));
    expect(cleanForgePlan({ blok: { ramp: { ...per, perTraining: { start: -3 } } } })?.blok?.ramp?.perTraining).toEqual({});
    expect(cleanForgePlan({ blok: { ramp: { ...per, perTraining: 'ja' } } })?.blok?.ramp?.perTraining).toBeUndefined();
  });
});

describe('muscleWeekTargets met opbouw: de ene weekdoel-functie', () => {
  it('het doel per spier is hoogstens de opbouw van die week, zonder minimum van 4', () => {
    const plain = muscleWeekTargets({ aim: 'hypertrofie', legHeavyDays: 0 }).targets;
    const ramped = muscleWeekTargets({ aim: 'hypertrofie', legHeavyDays: 0, ramp: { targets: only({ chest: 2 }), ratio: budget((m) => (m === 'chest' ? 0.2 : 1)) } }).targets;
    expect(ramped.chest).toBe(2);
    expect(plain.chest).toBeGreaterThan(2);
    // Een spier zonder opbouw houdt zijn doel.
    expect(ramped.quadriceps).toBe(plain.quadriceps);
  });
});

describe('rampPreview: de regel in het overzicht', () => {
  it('telt het deel van het volle volume en de weken tot het volle volume bij een gelijke opbouw', () => {
    const p = rampPreview(entry({ chest: 5 }, { chest: 10 }), 0.2);
    expect(p.share).toBeCloseTo(0.5);
    // 5, 6, 7, 8, 9, 10: na 5 weken vol.
    expect(p.weeks).toBe(5);
  });
});

describe('rampOverviewLine', () => {
  it('zegt waar week 1 begint, hoe het stijgt en wanneer het vol is', () => {
    expect(rampOverviewLine({ choice: 'opbouw', share: 0.52, weeks: 5, step: 0.2, blockWeeks: 8 })).toBe(
      'Week 1 begint bij wat je de laatste weken echt deed, ongeveer 50 procent van dit blok. Daarna per week hooguit 20 procent of 1 set erbij, op wat je echt deed. Na ongeveer 5 weken zit je op het volle volume.',
    );
    expect(rampOverviewLine({ choice: 'opbouw', share: 0, weeks: 10, step: 0.1, blockWeeks: 6 })).toContain('na dit blok');
    expect(rampOverviewLine({ choice: 'opbouw', share: 0.01, weeks: 10, step: 0.2, blockWeeks: 8 })).toContain('ongeveer 5 procent van dit blok');
    expect(rampOverviewLine({ choice: 'opbouw', share: 0, weeks: 10, step: 0.2, blockWeeks: 8 })).toContain('telden geen sets');
    expect(rampOverviewLine({ choice: 'vol', share: 0.5, weeks: 5, step: 0.2, blockWeeks: 8 })).toBe('Week 1 is meteen het volle volume van dit blok.');
  });
});

// --- I-430: de opbouw begrenst ook per training ----------------------------------------------------------------------

const logOf = (templateId: string, date: string, sets: number): SessionLog => ({
  id: `log-${templateId}-${date}`, templateId, type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 50,
  strengthData: [{ exerciseId: 'bench_press', exerciseName: 'Bankdrukken', sets: Array.from({ length: sets }, () => ({ reps: 8, weightKg: 60 })) }],
} as unknown as SessionLog);

describe('trainingGrow: hooguit 2 sets of het percentage', () => {
  it('stijgt 2 sets zolang het percentage minder is', () => {
    expect(trainingGrow(0, 0.2)).toBe(2);
    expect(trainingGrow(7, 0.2)).toBe(9);
    expect(trainingGrow(9, 0.2)).toBe(11);
  });
  it('stijgt het percentage als dat meer is, naar beneden afgerond', () => {
    expect(trainingGrow(15, 0.2)).toBe(18);
    expect(trainingGrow(18, 0.2)).toBe(21);
    expect(trainingGrow(15, 0.1)).toBe(17);
  });
});

describe('currentTrainingSets: de mediaan van je werksets per training', () => {
  it('neemt de logs van de laatste vier weken voor deze week en slaat opwarmsets over', () => {
    const warm = logOf('a', '2026-12-01', 6);
    warm.strengthData![0].sets.push({ reps: 10, weightKg: 20, kind: 'warmup' });
    const logs = [logOf('a', '2026-11-10', 9), warm, logOf('a', '2026-11-24', 12), logOf('a', '2026-12-08', 20)];
    // 2026-12-08 hoort bij deze week en telt niet; 2026-11-10 ligt buiten vier weken (maandag 9 november is week 5).
    expect(currentTrainingSets(logs, '2026-12-09')).toBe(9);
  });
  it('geeft niets zonder krachtlog', () => {
    expect(currentTrainingSets([], '2026-12-09')).toBeUndefined();
  });
});

describe('rampTrainingCap: de grens per training', () => {
  const base: RampEntry = { ...entry({ chest: 4 }, { chest: 10 }), perTraining: { start: 7 } };

  it('week 1: de mediaan plus de stap', () => {
    expect(rampTrainingCap({ entry: base, week: 1, templateId: 'a', logs: [], date: '2026-12-09', step: 0.2 })).toBe(9);
  });
  it('daarna: wat je de laatste keer in deze training deed, plus de stap', () => {
    const logs = [logOf('a', '2026-12-08', 9), logOf('b', '2026-12-09', 4)];
    expect(rampTrainingCap({ entry: base, week: 2, templateId: 'a', logs, date: '2026-12-15', step: 0.2 })).toBe(11);
    expect(rampTrainingCap({ entry: base, week: 2, templateId: 'b', logs, date: '2026-12-15', step: 0.2 })).toBe(6);
  });
  it('een training zonder log sinds de start valt terug op de start', () => {
    expect(rampTrainingCap({ entry: base, week: 3, templateId: 'c', logs: [logOf('c', '2026-11-30', 20)], date: '2026-12-22', step: 0.2 })).toBe(9);
  });
  it('zonder historie geen grens in week 1; een oudere opbouw zonder perTraining nooit een grens', () => {
    expect(rampTrainingCap({ entry: { ...base, perTraining: {} }, week: 1, templateId: 'a', logs: [], date: '2026-12-09', step: 0.2 })).toBeUndefined();
    const old = entry({ chest: 4 }, { chest: 10 });
    expect(rampTrainingCap({ entry: old, week: 2, templateId: 'a', logs: [logOf('a', '2026-12-08', 9)], date: '2026-12-15', step: 0.2 })).toBeUndefined();
  });
  it('rampOn geeft de grens mee, ook bij Meer, en een oudere opbouw niet', () => {
    const model = (ramp: RampEntry): StrengthSettings => ({ forgePlan: { blok: { ramp } } });
    expect(rampOn({ model: model(base), strategyId: 'blok', logs: [], date: '2026-12-09', templateId: 'a' })?.cap).toBe(9);
    expect(rampOn({ model: model(base), strategyId: 'blok', logs: [], date: '2026-12-09' })?.cap).toBe(9);
    expect(rampOn({ model: model(entry({ chest: 4 }, { chest: 10 })), strategyId: 'blok', logs: [], date: '2026-12-09', templateId: 'a' })?.cap).toBeUndefined();
  });
});

describe('rampSets en rampSlots: de strengste grens wint, nooit onder 1 per oefening', () => {
  const { templates } = buildDefaultProgramData();
  const upperA = templates.find((t) => t.id === 'tpl_upper_a')!.exercises!;
  const ratio = budget(() => 0.7);
  const perMuscle = setsOf(upperA.map((s) => rampSlot(s, ratio)));

  it('zonder grens, of met een ruime grens, verandert er niets', () => {
    expect(rampSets(upperA, ratio, undefined)).toBeUndefined();
    expect(rampSets(upperA, ratio, perMuscle)).toBeUndefined();
    expect(setsOf(rampSlots(upperA, ratio, perMuscle + 5))).toBe(perMuscle);
  });
  it('een strengere grens haalt sets weg, een voor een, tot de grens', () => {
    const cap = perMuscle - 3;
    const out = rampSlots(upperA, ratio, cap);
    expect(setsOf(out)).toBe(cap);
    expect(out).toHaveLength(upperA.length);
    for (const s of out) expect(s.setTargets?.length || s.sets).toBeGreaterThanOrEqual(1);
  });
  it('een grens onder het aantal oefeningen laat 1 set per oefening staan en laat niets wegvallen', () => {
    const out = rampSlots(upperA, ratio, 1);
    expect(out).toHaveLength(upperA.length);
    expect(setsOf(out)).toBe(upperA.length);
  });
  it('Forge en Week per spier: planExercise leest dezelfde sets als rampSlots', () => {
    const sets = rampSets(upperA, ratio, perMuscle - 3)!;
    expect(upperA.map((s) => setsOf([rampSlot(s, ratio, sets[s.id])]))).toEqual(rampSlots(upperA, ratio, perMuscle - 3).map((s) => setsOf([s])));
  });
});

describe('opbouw per training op het standaardprogramma: nooit een verdubbeling', () => {
  const { templates } = buildDefaultProgramData();
  const trainings = ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b'].map((id) => templates.find((t) => t.id === id)!).filter((t) => !!t.exercises);
  const full = weekValue(trainings.map((t) => t.exercises!));

  for (const fraction of [0, 0.3, 0.5]) {
    it(`vanaf ${Math.round(fraction * 100)} procent van het volle blok groeit elke training per week hooguit 2 sets of 20 procent`, () => {
      const startSets = trainings.map((t) => Math.round(setsOf(t.exercises!) * fraction));
      const trainingStart = startSets.reduce((a, b) => a + b, 0) / startSets.length;
      const volume = (f: number) => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, full[m] * f])) as Partial<Record<MuscleGroup, number>>;
      const e = rampEntryFor({ weeks: fraction > 0 ? [week('2026-11-30', volume(fraction))] : [], today: '2026-12-08', full, at: '2026-12-08T09:00:00.000Z', ...(trainingStart > 0 ? { trainingStart } : {}) })!;
      const logs: SessionLog[] = [];
      const weeks: WeekVolume[] = [];
      const done = new Map<string, number>();
      let reached = false;
      for (let w = 1; w <= 12 && !reached; w++) {
        const monday = addDays(FROM, 7 * (w - 1));
        const date = addDays(monday, 2);
        const wk = rampWeek({ entry: e, weeks, date, step: 0.2 });
        if (!wk) { reached = true; break; }
        const madeSlots = trainings.map((t) => {
          const cap = rampTrainingCap({ entry: e, week: w, templateId: t.id, logs, date, step: 0.2 });
          const slots = rampSlots(t.exercises!, wk.ratio, cap);
          const sets = setsOf(slots);
          const before = done.get(t.id) ?? (w === 1 ? trainingStart : undefined);
          if (cap !== undefined) expect(sets).toBeLessThanOrEqual(Math.max(cap, t.exercises!.length));
          if (before !== undefined && before > 0) expect(sets).toBeLessThanOrEqual(Math.max(trainingGrow(before, 0.2), t.exercises!.length));
          done.set(t.id, sets);
          logs.push(logOf(t.id, date, sets));
          return slots;
        });
        weeks.push({ weekStart: monday, sets: weekValue(madeSlots), unknownSets: 0 });
      }
      expect(reached).toBe(true);
    });
  }
});

describe('het overzicht van de wizard telt week 1 met dezelfde functie als Forge', () => {
  const { templates } = buildDefaultProgramData();
  const three = ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b'].map((id) => templates.find((t) => t.id === id)!).filter((t) => !!t.exercises);

  it('week 1 per training is setsOf(rampSlots) met de grens uit rampTrainingCap', () => {
    const full = weekValue(three.map((t) => t.exercises!));
    const e = rampEntryFor({ weeks: [week('2026-11-30', Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, full[m] * 0.3])))], today: '2026-12-08', full, at: '2026-12-08T09:00:00.000Z', trainingStart: 6 })!;
    const w1 = rampWeek({ entry: e, weeks: [], date: '2026-12-08', step: 0.2 })!;
    const cap = rampTrainingCap({ entry: e, week: w1.week, logs: [], date: '2026-12-08', step: 0.2 });
    expect(cap).toBe(8);
    const view = overviewView({ templates: three, ratio: w1.ratio, ...(cap !== undefined ? { cap } : {}) });
    view.trainings.forEach((t, i) => {
      const expected = setsOf(rampSlots(three[i].exercises!, w1.ratio, cap));
      expect(t.week1Sets ?? t.sets).toBe(expected);
    });
  });
});

describe('de regel boven de training noemt getallen', () => {
  it('met sets en het volle blok, en de knop noemt het volle aantal', () => {
    expect(rampWorkoutLine(3, 13, 23)).toBe('Opbouw, week 3. 13 sets, het volle blok is 23.');
    expect(rampWorkoutLine(1, 1, 23)).toBe('Opbouw, week 1. 1 set, het volle blok is 23.');
    expect(rampFullLabel(23)).toBe('Deze week volle volume: 23 sets');
    expect(rampFullLabel()).toBe('Deze week volle volume');
  });
});
