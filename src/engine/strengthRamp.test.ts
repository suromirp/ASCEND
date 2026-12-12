// ASCEND: tests voor de opbouw van een nieuw Krachtblok (I-385, besluit 2026-12-12-opbouw-krachtblok.md).
// Testdata is het standaardprogramma en nagemaakte weken.

import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import { MUSCLE_GROUPS, type MuscleGroup } from '../models/exercise';
import type { ExercisePrescription } from '../models/training';
import type { WeekVolume } from './muscleVolume';
import { weekValue, type Budget } from './muscleBudget';
import { muscleWeekTargets } from './muscleWeekTargets';
import {
  rampEntryFor, rampGrow, rampOn, rampOverviewLine, rampPreview, rampSlot, rampSlotFactor, rampWeek, withRampFull,
} from './strengthRamp';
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
    expect(made).toEqual({ from: FROM, start: { chest: 4, quadriceps: 0 }, full: { chest: 10, quadriceps: 8 }, at: '2026-12-08T09:00:00.000Z' });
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
