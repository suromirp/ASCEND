// ASCEND: tests voor Forge week per spier, fase 1 (docs/ontwerp/Forge week per spier 2026-12-03.md, paragraaf 12).
// Testdata is nagemaakt: een week van drie dagen (duwen, trekken, benen) en logs van een bank en een squat.

import { describe, expect, it } from 'vitest';
import { MUSCLE_GROUPS, type MuscleGroup } from '../models/exercise';
import type { ExerciseSetLog, SessionLog } from '../models/training';
import { referenceTargets, type Budget } from './muscleBudget';
import { muscleVolumeForWeek, muscleVolumeOfLog } from './muscleVolume';
import * as W from './muscleWeek';
import { formatSets, monthPerMuscle, weekPerMuscle, type WeekDayIn } from './muscleWeek';

const budget = (p: Partial<Record<MuscleGroup, number>> = {}): Budget => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, p[m] ?? 0])) as Budget;
const targets = referenceTargets();

// 2026-12-07 is een maandag.
const WEEK = '2026-12-07';
const train = (id: string, name: string, done: boolean, p: Partial<Record<MuscleGroup, number>>) => ({ id, name, done, value: budget(p), parts: [{ name: 'Oefening', value: budget(p) }] });
const day = (date: string, strength: WeekDayIn['strength'] = [], other: WeekDayIn['other'] = []): WeekDayIn => ({ date, strength, other });

// Duwen, trekken, benen: een scheve week, kuiten krijgen niets.
const PUSH = { chest: 6, side_delts: 4, triceps: 5, rear_delts: 4 };
const PULL = { lats: 6, upper_back: 6, biceps: 5, rear_delts: 1 };
const LEGS = { quadriceps: 8, hamstrings: 5, glutes: 6, calves: 0 };
const threeDays = (doneAll = false): WeekDayIn[] => [
  day('2026-12-07', [train('s1', 'Duwen', doneAll, PUSH)]),
  day('2026-12-09', [train('s2', 'Trekken', doneAll, PULL)]),
  day('2026-12-11', [train('s3', 'Benen', doneAll, LEGS)]),
];
const run = (week: WeekDayIn[], today: string, extra: Partial<Parameters<typeof weekPerMuscle>[0]> = {}) => weekPerMuscle({ today, weekStart: WEEK, days: week, targets, ...extra });
const rowOf = (view: ReturnType<typeof weekPerMuscle>, m: MuscleGroup) => [...view.groups.flatMap((g) => g.rows), ...view.others].find((r) => r.muscle === m)!;

describe('formatSets', () => {
  it('rondt op halven en schrijft een komma', () => {
    expect(formatSets(6.25)).toBe('6,5');
    expect(formatSets(6)).toBe('6');
    expect(formatSets(0)).toBe('0');
    expect(formatSets(3.5)).toBe('3,5');
  });
});

describe('gepland en gedaan', () => {
  it('gepland telt alleen sessies die nog komen; een gemiste training telt niet', () => {
    const week = [day('2026-12-07', [train('s1', 'Duwen', true, PUSH)]), day('2026-12-08', [train('s0', 'Gemist', false, { lats: 9 })]), day('2026-12-10', [train('s2', 'Trekken', false, PULL)])];
    const view = run(week, '2026-12-09');
    expect(rowOf(view, 'lats').planned).toBe(6);
    expect(rowOf(view, 'chest').done).toBe(6);
    expect(rowOf(view, 'lats').done).toBe(0);
    const missed = view.strip.find((c) => c.date === '2026-12-08')!;
    expect(missed.state).toBe('missed');
    expect(view.next?.id).toBe('s2');
  });

  it('de som van gedaan per dag is per spier gelijk aan muscleVolumeForWeek', () => {
    const bench: ExerciseSetLog = { exerciseId: 'mf_barbell_bench_press', exerciseName: 'Barbell Bench Press', sets: [{ reps: 8, rir: 2 }, { reps: 8, rir: 1 }, { reps: 8, rir: 6 }, { reps: 8, kind: 'warmup', weightKg: 20 }] };
    const squat: ExerciseSetLog = { exerciseId: 'mf_barbell_back_squat', exerciseName: 'Barbell Back Squat', sets: [{ reps: 5, rir: 2 }, { reps: 5, rir: 1 }, { reps: 5 }] };
    const zumba: ExerciseSetLog = { exerciseId: 'x1', exerciseName: 'Zumba', sets: [{ reps: 20 }] };
    const mk = (id: string, date: string, strengthData: ExerciseSetLog[]): SessionLog => ({ id, templateId: 'tpl', type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 60, source: 'manual', strengthData });
    const logs = [mk('a', '2026-12-07', [bench, zumba]), mk('b', '2026-12-10', [squat, bench])];
    const days = logs.map((l) => {
      const one = muscleVolumeOfLog(l);
      return day(l.completedDate, [{ id: l.id, name: 'Training', done: true, value: one.sets, parts: one.parts }]);
    });
    const view = run(days, '2026-12-12');
    const volume = muscleVolumeForWeek(logs, WEEK);
    for (const m of MUSCLE_GROUPS) expect(rowOf(view, m).done).toBeCloseTo(volume.sets[m], 9);
    expect(rowOf(view, 'chest').done).toBeGreaterThan(0);
    expect(muscleVolumeOfLog(logs[0]).unknownSets).toBe(1);
    expect(muscleVolumeOfLog(logs[0]).parts[0].soft).toBe(1);
  });
});

describe('het oordeel', () => {
  it('drie dagen duwen, trekken, benen: Een gat met kuiten; na een kuitheffing Scheef of In balans', () => {
    const view = run(threeDays(), '2026-12-07');
    expect(view.verdict.word).toBe('Een gat');
    expect(view.verdict.line).toBe('Eindigt onder 4 sets: kuiten.');
    expect(view.verdict.warn).toBe(true);
    expect(rowOf(view, 'calves').belowMin).toBe(true);
    const fixed = threeDays();
    fixed[2].strength[0] = train('s3', 'Benen', false, { ...LEGS, calves: 4 });
    const after = run(fixed, '2026-12-07');
    expect(['Scheef', 'In balans']).toContain(after.verdict.word);
    expect(after.verdict.warn).toBe(false);
  });

  it('twee gaten en drie of meer gaten', () => {
    const rest = { ...PULL, ...LEGS, ...PUSH };
    const two = run([day('2026-12-07', [train('s1', 'Alles', false, { ...rest, side_delts: 2, calves: 1 })])], '2026-12-07');
    expect(two.verdict.word).toBe('Gaten');
    expect(two.verdict.line).toMatch(/^Eindigt onder 4 sets: .+ en .+\.$/);
    const many = run([day('2026-12-07', [train('s1', 'Duwen', false, { chest: 6, lats: 1, biceps: 1, quadriceps: 1 })])], '2026-12-07');
    expect(many.verdict.line).toBe(`Eindigt onder 4 sets: ${many.groups.flatMap((g) => g.rows).filter((r) => r.belowMin).length} spieren.`);
  });

  it('Scheef: geen gat, de volste op 1,3 keer en de leegste op 0,7 of minder; In balans: de rest', () => {
    const full = budget();
    for (const m of ['lats', 'upper_back', 'rear_delts', 'chest', 'side_delts', 'biceps', 'triceps', 'quadriceps', 'hamstrings', 'glutes', 'calves'] as const) full[m] = 10;
    full.lats = 14;
    full.chest = 6;
    const skew = run([day('2026-12-07', [{ id: 's1', name: 'Alles', done: true, value: full, parts: [] }])], '2026-12-12');
    expect(skew.verdict.word).toBe('Scheef');
    expect(skew.verdict.line).toBe('Meeste: lats 14 van 10. Minste: borst 6 van 10.');
    const even = { ...full, lats: 10, chest: 10 };
    const balanced = run([day('2026-12-07', [{ id: 's1', name: 'Alles', done: true, value: even, parts: [] }])], '2026-12-12');
    expect(balanced.verdict).toMatchObject({ word: 'In balans', line: 'Elke spier haalt zijn doel.' });
    const lower = { ...even, calves: 5 };
    const fine = run([day('2026-12-07', [{ id: 's1', name: 'Alles', done: true, value: lower, parts: [] }])], '2026-12-12');
    expect(fine.verdict).toMatchObject({ word: 'In balans', line: 'Elke spier eindigt op 4 sets of meer.' });
  });

  it('maandag zonder logs met een vol plan is nooit Gaten alleen omdat er niets gedaan is', () => {
    const full = budget();
    for (const m of ['lats', 'upper_back', 'rear_delts', 'chest', 'side_delts', 'biceps', 'triceps', 'quadriceps', 'hamstrings', 'glutes', 'calves'] as const) full[m] = 10;
    const view = run([day('2026-12-07', [{ id: 's1', name: 'Alles', done: false, value: full, parts: [] }])], '2026-12-07');
    expect(view.verdict.word).not.toBe('Gaten');
    expect(view.verdict.word).not.toBe('Een gat');
    expect(view.verdict).toMatchObject({ word: 'In balans', line: 'Elke spier haalt zijn doel.' });
    expect(view.next?.id).toBe('s1');
    expect(run([day('2026-12-07', [{ id: 's1', name: 'Alles', done: false, value: full, parts: [] }])], '2026-12-07', { fresh: true }).verdict).toMatchObject({ word: 'Nog leeg', line: 'Je plan geeft elke spier 4 sets of meer.' });
    const skipping = run(threeDays(), '2026-12-07');
    expect(skipping.verdict.word).toBe('Een gat');
  });

  it('nieuw plan zonder logs dat een spier overslaat zegt het zonder amber stip bij het woord', () => {
    const view = run([day('2026-12-07', [train('s1', 'Duwen', false, { ...PUSH, lats: 8, upper_back: 8, biceps: 8, quadriceps: 8, hamstrings: 8, glutes: 8 })])], '2026-12-07', { fresh: true });
    expect(view.verdict.word).toBe('Nog leeg');
    expect(view.verdict.warn).toBe(false);
    expect(view.verdict.line).toBe('Je plan slaat over: kuiten.');
    expect(rowOf(view, 'calves').belowMin).toBe(true);
  });

  it('geen plan en geen logs geeft Nog leeg en geen rijen', () => {
    const view = run([], '2026-12-09');
    expect(view.verdict).toMatchObject({ word: 'Nog leeg', line: W.NO_PLAN_LINE });
    expect(view.groups).toEqual([]);
    expect(view.others).toEqual([]);
    expect(view.next).toBeUndefined();
  });

  it('zondagavond: geen krachttraining meer en geen mint', () => {
    const view = run(threeDays(true), '2026-12-13');
    expect(view.noNext).toBe('Geen krachttraining meer deze week.');
    expect(view.next).toBeUndefined();
    expect(view.groups.flatMap((g) => g.rows).flatMap((r) => r.segments).some((s) => s.selected)).toBe(false);
  });
});

describe('doelspieren, meeliften en doel 0', () => {
  it('een meelifter is nooit belowMin en staat in others; tibialis met doel 2 staat bij Benen', () => {
    const view = run([day('2026-12-07', [train('s1', 'Duwen', false, { chest: 6, core: 1, tibialis: 1 })])], '2026-12-07');
    expect(view.others).toHaveLength(8);
    expect(view.others.every((r) => !r.belowMin)).toBe(true);
    expect(view.others.map((r) => r.muscle)).toContain('tibialis');
    expect(rowOf(view, 'core').numberText).toBe('0');
    const withTibialis = weekPerMuscle({ today: '2026-12-07', weekStart: WEEK, days: [day('2026-12-07', [train('s1', 'Duwen', false, { chest: 6, tibialis: 1 })])], targets: { ...targets, tibialis: 2 } });
    const legs = withTibialis.groups.find((g) => g.key === 'benen')!;
    expect(legs.rows.map((r) => r.muscle)).toEqual(['quadriceps', 'hamstrings', 'glutes', 'calves', 'tibialis']);
    expect(withTibialis.others).toHaveLength(7);
    expect(rowOf(withTibialis, 'tibialis').belowMin).toBe(true);
  });

  it('een doelspier met doel 0 is off, telt niet in het oordeel en is nooit belowMin', () => {
    const view = run(threeDays(true), '2026-12-13', { targets: { ...targets, calves: 0 } });
    const calves = rowOf(view, 'calves');
    expect(calves.off).toBe(true);
    expect(calves.belowMin).toBe(false);
    expect(calves.numberText).toBe('');
    expect(view.verdict.word).not.toBe('Een gat');
  });

  it('elke spier op 0 geeft Nog leeg met de eigen regel', () => {
    const view = run(threeDays(), '2026-12-07', { targets: budget() });
    expect(view.verdict).toMatchObject({ word: 'Nog leeg', line: 'Je traint nu geen enkele spier op doel.' });
  });
});

describe('beendagen buiten kracht', () => {
  const legDays = (n: number[]): WeekDayIn[] => [
    ...threeDays(true).slice(0, 1),
    ...n.map((load, i) => day(`2026-12-${String(8 + i * 2).padStart(2, '0')}`, [], [{ kind: 'loop', label: 'Lange loop', done: true, legLoad: load as 0 | 0.5 | 1 }])),
  ];

  it('drie beenzware dagen: de strepen van quadriceps, hamstrings en bilspieren op 6, kuiten niet; de noot klopt letterlijk', () => {
    const view = run(legDays([1, 1, 1]), '2026-12-13');
    const legs = view.groups.find((g) => g.key === 'benen')!;
    expect(legs.note).toBe('3 beendagen buiten kracht, benen op onderhoud.');
    expect(legs.rows.map((r) => r.target)).toEqual([6, 6, 6, 10]);
    expect(view.legDays).toBe(3);
  });

  it('2,5 beendagen geeft de noot zonder onderhoud en laat de strepen staan', () => {
    const view = run(legDays([1, 1, 0.5]), '2026-12-13');
    const legs = view.groups.find((g) => g.key === 'benen')!;
    expect(legs.note).toBe('2,5 beendagen buiten kracht');
    expect(legs.rows.map((r) => r.target)).toEqual([10, 10, 10, 10]);
  });

  it('zonder beendagen geen noot, en een sportdag zegt wat hij doet', () => {
    expect(run(threeDays(), '2026-12-07').groups.find((g) => g.key === 'benen')!.note).toBeUndefined();
    const view = run([...threeDays(), day('2026-12-12', [], [{ kind: 'loop', label: 'Lange loop', done: false, legLoad: 1 }])], '2026-12-07');
    expect(view.strip.find((c) => c.date === '2026-12-12')?.other?.line).toBe('Za, lange loop. Telt als beendag, niet als sets.');
    expect(W.otherDayLine('2026-12-10', { kind: 'loop', label: 'Rustige loop', legLoad: 0 })).toBe('Do, rustige loop. Telt niet mee voor je benen.');
    expect(W.otherDayLine('2026-12-13', { kind: 'sport', label: 'Zwemmen', legLoad: 0 })).toBe('Zo, zwemmen. Telt niet als sets.');
  });
});

describe('schaal en gekozen training', () => {
  it('de schaal is minstens 14, even en nooit kleiner dan het hoogste getal', () => {
    expect(W.scaleOf(3)).toBe(14);
    expect(W.scaleOf(14.2)).toBe(16);
    expect(W.scaleOf(17)).toBe(18);
    const view = run(threeDays(true), '2026-12-13');
    expect(view.scale).toBeGreaterThanOrEqual(14);
    expect(view.scale % 2).toBe(0);
    const big = run([day('2026-12-07', [train('s1', 'Veel', true, { lats: 27 })])], '2026-12-13');
    expect(big.scale).toBe(28);
    expect(big.scale).toBeGreaterThanOrEqual(rowOf(big, 'lats').done);
  });

  it('de gekozen training is standaard de eerstvolgende; met een gedane training is dat stuk done en selected', () => {
    const week = [day('2026-12-07', [train('s1', 'Duwen', true, PUSH)]), day('2026-12-09', [train('s2', 'Trekken', false, PULL)]), day('2026-12-11', [train('s3', 'Benen', false, LEGS)])];
    const standard = run(week, '2026-12-08');
    expect(standard.next).toMatchObject({ id: 's2', dayLabel: 'Wo', name: 'Trekken' });
    expect(rowOf(standard, 'lats').segments).toEqual([{ kind: 'planned', value: 6, selected: true }]);
    expect(rowOf(standard, 'quadriceps').segments).toEqual([{ kind: 'planned', value: 8, selected: false }]);
    const chosen = run(week, '2026-12-08', { selectedId: 's1' });
    expect(chosen.next).toMatchObject({ id: 's1', line: 'Gaf vooral borst en triceps.' });
    expect(rowOf(chosen, 'chest').segments).toEqual([{ kind: 'done', value: 6, selected: true }]);
  });

  it('stukken van dezelfde soort die niet gekozen zijn worden één stuk', () => {
    const week = [day('2026-12-07', [train('s1', 'A', true, { lats: 3 })]), day('2026-12-08', [train('s2', 'B', true, { lats: 2 })]), day('2026-12-10', [train('s3', 'C', false, { lats: 2 })]), day('2026-12-11', [train('s4', 'D', false, { lats: 3 })])];
    expect(rowOf(run(week, '2026-12-09', { selectedId: 's3' }), 'lats').segments).toEqual([
      { kind: 'done', value: 5, selected: false },
      { kind: 'planned', value: 2, selected: true },
      { kind: 'planned', value: 3, selected: false },
    ]);
  });

  it('de regel noemt hoogstens twee spieren, of dicht het gat', () => {
    const week = [day('2026-12-07', [train('s1', 'Bovenlichaam B', false, { lats: 6, biceps: 4, chest: 1, upper_back: 3 })])];
    expect(run(week, '2026-12-07').next?.line).toMatch(/^Dicht het gat bij |^Vooral lats en /);
    const closing = [day('2026-12-07', [train('s1', 'Duwen', true, { chest: 6, side_delts: 4, triceps: 5, rear_delts: 4, lats: 6, upper_back: 6, biceps: 5, quadriceps: 8, hamstrings: 5, glutes: 6, calves: 2 })]), day('2026-12-09', [train('s2', 'Kuit', false, { calves: 2 })])];
    expect(run(closing, '2026-12-08').next?.line).toBe('Dicht het gat bij kuiten.');
  });

  it('een spier die alleen door deze training boven 4 komt, dicht geen gat: dan "Vooral"', () => {
    const base = { chest: 6, triceps: 5, lats: 6, upper_back: 6, biceps: 5, quadriceps: 8, hamstrings: 5, glutes: 6, rear_delts: 4 };
    // Delts zij staat op 0 en blijft onder 4; kuiten komen alleen uit deze training.
    const week = [day('2026-12-07', [train('s1', 'Basis', true, base)]), day('2026-12-09', [train('s2', 'Kuit', false, { calves: 4 })])];
    expect(run(week, '2026-12-08').next?.line).toBe('Vooral kuiten.');
  });

  it('een groep zonder gedane of geplande oefening zegt "Niet in je programma." en geeft geen gat', () => {
    const noArms = { chest: 6, side_delts: 4, rear_delts: 4, lats: 6, upper_back: 6, quadriceps: 8, hamstrings: 5, glutes: 6, calves: 4 };
    const view = run([day('2026-12-07', [train('s1', 'Zonder armen', true, noArms)])], '2026-12-08');
    const arms = view.groups.find((g) => g.key === 'armen')!;
    expect(arms.note).toBe(W.NOT_IN_PROGRAM_LINE);
    expect(arms.rows.every((r) => !r.belowMin)).toBe(true);
    expect(view.verdict.firstMuscle === 'biceps' || view.verdict.firstMuscle === 'triceps').toBe(false);
    expect(run(threeDays(true), '2026-12-12').groups.find((g) => g.key === 'armen')!.note).toBeUndefined();
  });

  it('een gemiste training heeft een eigen regel en geen mint', () => {
    const week = [day('2026-12-07', [train('s1', 'Duwen', true, PUSH)]), day('2026-12-08', [train('s0', 'Gemist', false, { glutes: 6 })]), day('2026-12-10', [train('s2', 'Trekken', false, PULL)])];
    const view = run(week, '2026-12-09', { selectedId: 's0' });
    expect(view.next).toMatchObject({ id: 's0', line: 'Gemist. Telt niet mee.', missed: true });
    expect(rowOf(view, 'glutes').segments.some((x) => x.selected)).toBe(false);
    expect(run(week, '2026-12-09').next?.missed).toBeUndefined();
  });

  it('een naam van een oefening staat er zoals hij is, en een onbekende oefening wordt genoemd', () => {
    const week = [day('2026-12-07', [{ id: 's1', name: 'Trekken', done: true, value: budget({ lats: 4 }), parts: [{ name: 'EZ-bar curl', value: budget({ lats: 4 }), perSet: budget({ lats: 1 }) }] }])];
    expect(rowOf(run(week, '2026-12-12'), 'lats').days[0].line).toBe('Ma: EZ-bar curl 4.');
    expect(W.unknownLine(10, 'Zumba')).toBe('10 sets van Zumba tellen niet mee: onbekende oefening.');
    expect(W.unknownLine(1, 'Zumba')).toBe('1 set van Zumba telt niet mee: onbekende oefening.');
    expect(run(week, '2026-12-12', { unknownSets: 2, unknownName: 'Zumba' }).unknownName).toBe('Zumba');
  });
});

describe('monthPerMuscle', () => {
  const weekVol = (weekStart: string, p: Partial<Record<MuscleGroup, number>>) => ({ weekStart, sets: budget(p), unknownSets: 0 });
  const four = ['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30'];
  const base = { lats: 13, chest: 10, side_delts: 10, rear_delts: 10, upper_back: 10, biceps: 10, triceps: 10, quadriceps: 10, hamstrings: 10, glutes: 10, calves: 10 };

  it('vier weken opgeteld tegen vier keer het weekdoel', () => {
    const view = monthPerMuscle({ today: '2026-12-07', weeks: four.map((w) => weekVol(w, base)), targets });
    expect(rowOf(view, 'lats').numberText).toBe('52 / 40');
    expect(rowOf(view, 'lats').target).toBe(40);
    expect(view.monthNote).toBeUndefined();
    expect(view.monthWeeks).toHaveLength(4);
    expect(view.monthWeeks![0].label).toBe('Wk 46');
    expect(view.next).toBeUndefined();
  });

  it('een gat is een spier onder 16', () => {
    const view = monthPerMuscle({ today: '2026-12-07', weeks: four.map((w) => weekVol(w, { ...base, calves: 3 })), targets });
    expect(rowOf(view, 'calves').belowMin).toBe(true);
    expect(view.verdict).toMatchObject({ word: 'Een gat', line: 'Onder 16 sets: kuiten.' });
  });

  it('een lichte week telt voor de helft van het doel', () => {
    const view = monthPerMuscle({ today: '2026-12-07', weeks: four.map((w) => weekVol(w, base)), targets, lightWeeks: [four[0]] });
    expect(rowOf(view, 'chest').target).toBe(35);
  });

  it('minder dan vier weken: de som van wat er is en de regel erbij', () => {
    const view = monthPerMuscle({ today: '2026-12-07', weeks: four.slice(2).map((w) => weekVol(w, base)), targets });
    expect(view.monthNote).toBe('Over 2 weken, nog geen 4.');
    expect(rowOf(view, 'chest').numberText).toBe('20 / 20');
  });
});

describe('de zinnen', () => {
  it('geen zin bevat een gedachtestreepje, "minimum" of "genoeg"', () => {
    const views = [
      run(threeDays(), '2026-12-07'),
      run(threeDays(true), '2026-12-13'),
      run([], '2026-12-09'),
      run([...threeDays(), day('2026-12-12', [], [{ kind: 'sport', label: 'Zwemmen', done: false, legLoad: 0 }])], '2026-12-08'),
      monthPerMuscle({ today: '2026-12-07', weeks: [{ weekStart: '2026-11-30', sets: budget({ lats: 4 }), unknownSets: 2 }], targets }),
    ];
    const texts = [
      ...views.flatMap((v) => [v.verdict.line, v.next?.line ?? '', v.noNext ?? '', v.monthNote ?? '', ...v.strip.map((c) => c.other?.line ?? ''), ...v.groups.flatMap((g) => [g.note ?? '', ...g.rows.flatMap((r) => [r.ariaLabel, r.totalsLine, r.softLine ?? '', ...r.days.map((d) => d.line)])])]),
      W.NO_PLAN_LINE, W.NO_TARGETS_LINE, W.rampEmptyLine(1), W.NO_MONTH_LINE, W.NO_NEXT_LINE, W.unknownLine(4), W.unknownLine(1), W.softSetsLine(3), W.monthShortLine(1),
      W.planLine([]), W.planLine(['calves']), W.closeGapLine('calves'), W.mostlyLine(['lats', 'biceps']), W.gaveLine(['chest']), W.legNote(2.5) ?? '',
    ];
    for (const t of texts) {
      expect(t).not.toMatch(/[–—]/);
      expect(t.toLowerCase()).not.toContain('minimum');
      expect(t.toLowerCase()).not.toContain('genoeg');
    }
    expect(W.gapLine(['calves', 'side_delts'])).toBe('Eindigt onder 4 sets: kuiten en delts zij.');
    expect(W.gapLine(['calves', 'side_delts', 'chest'])).toBe('Eindigt onder 4 sets: 3 spieren.');
    expect(W.unknownLine(4)).toBe('4 sets van een onbekende oefening tellen niet mee.');
    expect(W.softSetsLine(3)).toBe('3 sets telden niet: meer dan 3 over.');
  });

  it('de open rij: per dag een regel met helper en de getallen', () => {
    const week = [day('2026-12-07', [{ id: 's1', name: 'Trekken', done: true, value: budget({ lats: 6 }), parts: [{ name: 'Roeien', value: budget({ lats: 4 }), perSet: budget({ lats: 1 }) }, { name: 'Pulldown', value: budget({ lats: 2 }), perSet: budget({ lats: 0.5 }), soft: 2 }] }])];
    const lats = rowOf(run(week, '2026-12-12'), 'lats');
    expect(lats.days[0].line).toBe('Ma: Oefening 4, Oefening 2 (helper).'.replace(/Oefening 4/, 'Roeien 4').replace(/Oefening 2/, 'Pulldown 2'));
    expect(lats.totalsLine).toBe('Gedaan 6, gepland 0, doel 10.');
    expect(lats.softLine).toBe('2 sets telden niet: meer dan 3 over.');
    expect(lats.ariaLabel).toBe('Lats: 6 gedaan, 0 gepland, doel 10. Toon per dag.');
  });
});

// E5.5 (Krachtblok-wizard fase 5): in een lichte week de helft van de doelen en de regel, zodat de week niet als tekort
// kleurt; zonder lichte week niets anders.
describe('Week per spier in een lichte week', () => {
  const half = (p: Record<string, number>) => Object.fromEntries(Object.entries(p).map(([m, v]) => [m, Math.ceil(v / 2)]));
  const lightWeek: WeekDayIn[] = [
    day('2026-12-07', [train('s1', 'Duwen', true, half(PUSH))]),
    day('2026-12-09', [train('s2', 'Trekken', true, half(PULL))]),
    day('2026-12-11', [train('s3', 'Benen', true, half(LEGS))]),
  ];

  it('de doelen gaan met de factor omlaag en de regel staat er', () => {
    const normal = run(lightWeek, '2026-12-13');
    const light = run(lightWeek, '2026-12-13', { lightFactor: 0.5 });
    expect(rowOf(light, 'chest').target).toBeCloseTo(rowOf(normal, 'chest').target / 2);
    expect(light.lightNote).toBe('Lichte week. De doelen zijn deze week lager.');
    expect(normal.lightNote).toBeUndefined();
    // Fase 6: in een week van Rustig terug een eigen regel, met dezelfde lagere doelen.
    const restart = run(lightWeek, '2026-12-13', { lightFactor: 0.5, lightRestart: true });
    expect(restart.lightNote).toBe('Rustig terug. De doelen zijn deze week lager.');
    expect(rowOf(restart, 'chest').target).toBeCloseTo(rowOf(light, 'chest').target);
    const gaps = (v: ReturnType<typeof weekPerMuscle>) => v.groups.flatMap((g) => g.rows).filter((r) => r.belowMin).length;
    expect(gaps(light)).toBeLessThan(gaps(normal));
  });

  it('zonder factor of met een ongeldige factor hetzelfde als altijd', () => {
    expect(run(threeDays(), '2026-12-09', { lightFactor: 1 })).toEqual(run(threeDays(), '2026-12-09'));
    expect(run(threeDays(), '2026-12-09', { lightFactor: undefined })).toEqual(run(threeDays(), '2026-12-09'));
  });
});

describe('I-430: een week zonder doelen tijdens de opbouw', () => {
  it('zegt wat de opbouw doet, niet dat je geen enkele spier op doel traint', () => {
    const zero = budget();
    expect(run(threeDays(), '2026-12-07', { targets: zero }).verdict.line).toBe(W.NO_TARGETS_LINE);
    expect(run(threeDays(), '2026-12-07', { targets: zero, rampWeek: 1 }).verdict.line).toBe('Opbouw, week 1. Je doelen beginnen bij wat je de laatste vier weken deed en groeien elke week.');
    const month = monthPerMuscle({ today: '2026-12-07', weeks: [{ weekStart: '2026-11-30', sets: budget({ lats: 4 }), unknownSets: 0 }], targets: zero, rampWeek: 2 });
    expect(month.verdict.line).toBe(W.rampEmptyLine(2));
  });
});
