import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import { MUSCLE_GROUPS, type MuscleGroup } from '../models/exercise';
import type { ExercisePrescription } from '../models/training';
import { changesFromFill, changesFromTrim, focusNoteLines, reasonLines, reasonSentence, setsText, type ForgeChange } from './forgeReasons';
import { fillByBudget, referenceTargets, sessionValue, stepTargets, trimByBudget, weekValue, type Budget } from './muscleBudget';

// 14.4 en F6: de zinnen uit één plek. Nagemaakte data uit het standaardprogramma.

const { templates } = buildDefaultProgramData();
const slotsOf = (id: string): ExercisePrescription[] => templates.find((t) => t.id === id)!.exercises!;
const withoutOptional = (slots: readonly ExercisePrescription[]) => slots.filter((s) => s.priority !== 'optional');
const budget = (f: (m: MuscleGroup) => number): Budget => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, f(m)])) as Budget;
const plus = (a: Budget, b: Budget) => budget((m) => a[m] + b[m]);

describe('de zinnen uit 14.4', () => {
  it('elk voorbeeld uit het ontwerp, letterlijk', () => {
    expect(reasonSentence({ code: 'overschot', exercise: 'Roeien', from: 4, to: 3, muscle: 'upper_back' })).toBe('Roeien van 4 naar 3 sets: je rug zit deze week boven doel.');
    expect(reasonSentence({ code: 'volst', exercise: 'Curl', from: 3, to: 2, muscle: 'biceps' })).toBe('Curl van 3 naar 2 sets: je biceps houdt het meeste over.');
    expect(reasonSentence({ code: 'tekort', exercise: 'Lateral raise', from: 2, to: 3, muscle: 'side_delts', done: 2, target: 10 })).toBe('Lateral raise van 2 naar 3 sets: je schouder zit op 2 van 10.');
    expect(reasonSentence({ code: 'tekort', exercise: 'Kuitheffing', from: 0, to: 2, muscle: 'calves', done: 0, target: 4, day: 'dinsdag' })).toBe('Kuitheffing erbij op dinsdag, 2 sets: je kuit krijgt nu niets.');
    expect(reasonSentence({ code: 'ruil', exercise: 'Roeien', sets: 1, toExercise: 'Lateral raise', paidMuscle: 'upper_back', muscle: 'side_delts', done: 2, target: 10 })).toBe('Eén set roeien wordt lateral raise: rug boven doel, schouder op 2 van 10.');
    expect(reasonSentence({ code: 'rand_gebroken', minutes: 30, muscle: 'calves', done: 3, target: 4 })).toBe('Ingekort tot 30 minuten: je kuit komt deze week op 3 van 4.');
    expect(reasonSentence({ code: 'grens_niet_haalbaar', sets: 12 })).toBe('Korter dan 12 sets kan niet: elke hoofdoefening houdt 2 sets.');
  });

  it('getallen met een komma, meervoud waar de spier meervoud is, geen gedachtestreepje', () => {
    expect(setsText(2.5)).toBe('2,5');
    expect(setsText(7.25)).toBe('7,3');
    expect(setsText(4)).toBe('4');
    expect(reasonSentence({ code: 'volst', exercise: 'Leg curl', from: 3, to: 2, muscle: 'hamstrings' })).toBe('Leg curl van 3 naar 2 sets: je hamstrings houden het meeste over.');
    expect(reasonSentence({ code: 'volst', exercise: 'Plank', from: 2, to: 1, muscle: undefined })).toBe('Plank van 2 naar 1 set: telt voor geen spier met een doel.');
    const all: ForgeChange[] = [
      { code: 'overschot', exercise: 'A', from: 3, to: 2, muscle: 'chest' },
      { code: 'tekort', exercise: 'B', from: 2, to: 3, muscle: 'calves', done: 2.5, target: 8 },
      { code: 'rand_gebroken', muscle: 'glutes', done: 3.5, target: 4 },
    ];
    for (const c of all) expect(reasonSentence(c)).not.toMatch(/[–—]| - /);
  });

  it('hoogstens 3 zinnen, de grootste, in de volgorde van de training; de rest als Nog N wijzigingen', () => {
    const changes: ForgeChange[] = [
      { code: 'volst', exercise: 'A', from: 3, to: 2, muscle: 'chest' },
      { code: 'volst', exercise: 'B', from: 4, to: 2, muscle: 'lats' },
      { code: 'volst', exercise: 'C', from: 3, to: 2, muscle: 'biceps' },
      { code: 'rand_gebroken', muscle: 'calves', done: 3, target: 4 },
      { code: 'volst', exercise: 'D', from: 3, to: 2, muscle: 'triceps' },
    ];
    const r = reasonLines(changes);
    expect(r.lines).toEqual([
      'A van 3 naar 2 sets: je borst houdt het meeste over.',
      'B van 4 naar 2 sets: je brede rugspier houdt het meeste over.',
      'Ingekort: je kuit komt deze week op 3 van 4.',
    ]);
    expect(r.more).toBe('Nog 2 wijzigingen');
    expect(reasonLines(changes.slice(0, 4)).more).toBe('Nog 1 wijziging');
    expect(reasonLines(changes.slice(0, 3)).more).toBeUndefined();
  });
});

describe('van de rekenkern naar zinnen', () => {
  const upperA = slotsOf('tpl_upper_a');
  const rest = weekValue([withoutOptional(slotsOf('tpl_upper_b')), withoutOptional(slotsOf('tpl_lower_a'))]);
  const targets = referenceTargets();

  it('inkorten: één wijziging per oefening, de sets kloppen met removed', () => {
    const result = trimByBudget({ slots: upperA, maxSets: 12, targets, weekSoFar: rest });
    const changes = changesFromTrim({ before: upperA, result, targets, weekSoFar: rest, maxSets: 12, minutes: 45 });
    const perExercise = changes.filter((c) => c.code === 'overschot' || c.code === 'volst');
    expect(perExercise.length).toBe(result.removed.length);
    for (const c of perExercise) if (c.code === 'overschot' || c.code === 'volst') expect(c.from).toBeGreaterThan(c.to);
    expect(reasonLines(changes).lines.length).toBeLessThanOrEqual(3);
  });

  it('inkorten tot het niet kan: rand gebroken en de grens die niet haalbaar is staan erin', () => {
    const result = trimByBudget({ slots: upperA, maxSets: 4, targets, weekSoFar: budget(() => 0), whenStuck: 'tijd' });
    const changes = changesFromTrim({ before: upperA, result, targets, weekSoFar: budget(() => 0), maxSets: 4, minutes: 20 });
    expect(result.over).toBeGreaterThan(0);
    expect(changes.at(-1)).toEqual({ code: 'grens_niet_haalbaar', sets: 4 });
    // De grens en de gebroken randen gaan voor in de 3 zinnen.
    expect(reasonLines(changes).lines).toContain('Korter dan 4 sets kan niet: elke hoofdoefening houdt 2 sets.');
  });

  it('aanvullen en ruilen: elke zin noemt gedaan tegen doel, een ruil noemt wie betaalt', () => {
    const a = withoutOptional(upperA);
    const work = stepTargets(plus(rest, sessionValue(a)), targets);
    const free = fillByBudget({ slots: a, maxSets: Infinity, targets: work, reference: targets, weekSoFar: rest });
    const lines = changesFromFill({ before: a, result: free, targets: work, weekSoFar: rest, day: 'dinsdag' }).map(reasonSentence);
    expect(lines.length).toBeGreaterThan(0);
    for (const l of lines) expect(l).toMatch(/: je .+ (zit|zitten|krijgt|krijgen) /);
    const swap = fillByBudget({ slots: a, maxSets: a.reduce((n, s) => n + s.sets, 0), targets: work, reference: targets, weekSoFar: rest });
    expect(swap.steps.every((s) => s.reason === 'ruil' && (s.paidBy?.length ?? 0) === s.sets)).toBe(true);
    const swapLines = changesFromFill({ before: a, result: swap, targets: work, weekSoFar: rest }).map(reasonSentence);
    expect(swapLines.length).toBeGreaterThan(0);
    for (const l of swapLines) expect(l).toMatch(/^(Eén set|\d+ sets) .+ (wordt|worden) .+: .+ boven doel, .+ op [\d,]+ van [\d,]+\.$/);
  });
});

describe('F6: wat Forge zegt over de rest van de week', () => {
  it('focus benen: de looptijden, of niet in deze fase', () => {
    expect(focusNoteLines({ group: 'benen', legsAllowed: true })).toEqual([
      'Harde loop minstens 48 uur na de beendag, 72 uur na een nieuwe oefening.',
      'Lange loop niet op de dag na de beendag.',
      'Hoogstens één intervaltraining per week zolang deze focus loopt.',
    ]);
    expect(focusNoteLines({ group: 'benen', legsAllowed: false })).toEqual(['Focus op benen past niet in deze fase: kies hem in basis of opbouw.']);
  });
  it('bovenlijf of armen: lopen blijft; naast zwemmen of padel één zin over schouders', () => {
    expect(focusNoteLines({ group: 'rug' })).toEqual(['Je lopen blijft zoals het is.']);
    expect(focusNoteLines({ group: 'armen', sports: ['padel'] })).toEqual(['Je lopen blijft zoals het is.', 'Naast padel krijgen je schouders veel: bij pijn een set minder.']);
    expect(focusNoteLines({ group: 'borst', sports: ['swimming'] })).toEqual(['Je lopen blijft zoals het is.']);
  });
});
